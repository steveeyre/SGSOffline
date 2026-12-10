/**
 * 技能实现。
 *
 * 与 huanjie-skills.ts 同构：主动技走技能注册表，触发型技能由
 * index.ts / damage.ts / turn-* 调用本文件导出的 maybe* 函数。
 */
import {
    BasicCardName, Card, CardCategory, GameState, GeneralInstance,
    ResponseType, TrickCardName,
} from 'sgsoffline-shared'
import { addLog, getAttackRange, isSlashLikeCard } from '../game-state'
import { cardFullName, isRedCard } from '../card-utils'
import { cardNameLength } from '../card-name-length'
import { getGeneralName } from '../generals'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { currentPhaseKey, detachCardFromHandOrEquip, equipCardsOf, hasCardInArea, hasSkill, indexOfGeneral, recoverHp, wineUsableThisTurn } from './base'
import { askSkill, drawForGeneral, loseHp } from './damage'

export interface LiujinliupeiSkillDeps {
    handleBasicCard: (...args: any[]) => any
    handleTrickCard: (...args: any[]) => any
    useVirtualSlash: (...args: any[]) => any
}

let deps: LiujinliupeiSkillDeps

export function initLiujinliupeiSkills(d: LiujinliupeiSkillDeps): void {
    deps = d
}

const ctxOf = (pending: unknown): Record<string, any> =>
    (pending as { context: Record<string, any> }).context

const isRed = isRedCard

const draw = (state: GameState, general: GeneralInstance, n: number): number => {
    const drawn = drawForGeneral(state, general, n)
    general.hand.push(...drawn)
    return drawn.length
}

const otherAlive = (state: GameState, self: GeneralInstance, pred?: (g: GeneralInstance) => boolean): GeneralInstance[] =>
    state.generals.filter(g => g.alive && g !== self && (!pred || pred(g)))

const cheapestCards = (general: GeneralInstance, count: number): Card[] =>
    [...general.hand].sort((a, b) => (a.value ?? 0) - (b.value ?? 0)).slice(0, count)

// ─────────────────────────────────────────────────────────────
// 谋关羽 · 威临 / 夺首
// ─────────────────────────────────────────────────────────────

/** 威临（谋关羽）：一张牌当任意【杀】或【酒】，并令目标同色手牌本回合视为【杀】 */
const runGuanyuMouWeilin: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'guanyu_mou_weilin')) return { error: '你没有此技能' }
    if (general.skillsUsedThisTurn.includes('guanyu_mou_weilin')) return { error: '本回合已发动过【威临】' }
    if (general.hand.length === 0) return { error: '你没有手牌可用' }
    const cardId = (data.cardIds ?? [])[0] ?? general.hand[0].id
    const card = general.hand.find(c => c.id === cardId)
    if (!card) return { error: '手牌中找不到此牌' }
    const asWine = (data as { action?: string }).action === 'wine'
    const idx = general.hand.indexOf(card)
    general.skillsUsedThisTurn.push('guanyu_mou_weilin')
    const color: 'red' | 'black' = isRed(card) ? 'red' : 'black'
    if (asWine) {
        addLog(state, `【${getGeneralName(general)}】【威临】将${cardFullName(card)}当【酒】使用`)
        return deps.handleBasicCard(state, general, { ...card, name: BasicCardName.WINE, category: CardCategory.BASIC }, idx, [general])
    }
    const targetIdx = (data.targetIndices ?? [])[0]
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    addLog(state, `【${getGeneralName(general)}】【威临】将${cardFullName(card)}当【杀】对【${getGeneralName(target)}】使用`)
    const result = deps.handleBasicCard(state, general,
        { ...card, name: BasicCardName.ATTACK, category: CardCategory.BASIC }, idx, [target])
    target.weilinColor = color
    addLog(state, `【${getGeneralName(target)}】手牌中${color === 'red' ? '红色' : '黑色'}牌本回合视为【杀】`)
    return result
}
registerSkillHandler('guanyu_mou_weilin', runGuanyuMouWeilin)

/** 夺首①②（谋关羽）：每回合第一张红色牌无距离、第一张基本牌不计次数 */
export function maybeGuanyuMouDuoshouUse(state: GameState, general: GeneralInstance, card: Card): void {
    if (!hasSkill(general, 'guanyu_mou_duoshou')) return
    const turn = state.turnSerial ?? 0
    if (general.duoshouTurn !== turn) {
        general.duoshouTurn = turn
        general.duoshouMask = 0
    }
    let mask = general.duoshouMask ?? 0
    if (isRed(card) && !(mask & 1)) {
        mask |= 1
        card.noRange = true
        addLog(state, `【${getGeneralName(general)}】【夺首】本回合第一张红色牌，无距离限制`)
    }
    if (card.category === CardCategory.BASIC && !(mask & 2)) {
        mask |= 2
        card.noAttackLimit = true
        addLog(state, `【${getGeneralName(general)}】【夺首】本回合第一张基本牌，不计入次数`)
    }
    general.duoshouMask = mask
}

// ─────────────────────────────────────────────────────────────
// SP祝融 · 蛮后 / 探乱
// ───────────────────────────────────────────────────────────────────────

/** 蛮后（SP祝融）：摸至多四张并依次执行前等量项 */
const runZhurongSpManhou: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'zhurong_sp_manhou')) return { error: '你没有此技能' }
    if (general.manhouTurn === state.turnSerial) return { error: '本阶段【蛮后】已发动' }
    // 摸牌张数由前端/AI 通过 extra.count 传入；缺省按体力挑一个安全的默认值
    const raw = Number(data.extra?.count ?? (data as { action?: string }).action)
    const fallback = general.hp >= 2 ? 4 : 2
    const n = Math.max(1, Math.min(4, Number.isFinite(raw) && raw >= 1 ? Math.floor(raw) : fallback))
    general.manhouTurn = state.turnSerial
    const drawn = draw(state, general, n)
    addLog(state, `【${getGeneralName(general)}】【蛮后】摸${drawn}张牌，依次执行前${n}项`)
    general.tanluanLost = true
    addLog(state, `【${getGeneralName(general)}】【蛮后】①失去技能“探乱”`)
    if (n >= 2) {
        const card = cheapestCards(general, 1)[0]
        if (card) {
            const detached = detachCardFromHandOrEquip(state, general, card.id)
            if (!('error' in detached)) {
                state.discard.push(detached)
                detached.discardTurn = state.turnSerial
                addLog(state, `【${getGeneralName(general)}】【蛮后】②弃置${cardFullName(detached)}`)
            }
        }
    }
    if (n >= 3) {
        const victim = otherAlive(state, general, g => hasCardInArea(g))[0]
        const pool = victim ? [...victim.hand, ...equipCardsOf(victim)] : []
        const pick = pool[0]
        if (victim && pick) {
            const detached = detachCardFromHandOrEquip(state, victim, pick.id)
            if (!('error' in detached)) {
                state.discard.push(detached)
                detached.discardTurn = state.turnSerial
                addLog(state, `【${getGeneralName(general)}】【蛮后】③弃置【${getGeneralName(victim)}】的${cardFullName(detached)}`)
            }
        }
    }
    if (n >= 4) {
        loseHp(state, general, 1)
        general.tanluanLost = false
        general.skillsUsedThisTurn = general.skillsUsedThisTurn.filter(id => id !== 'zhurong_sp_tanluan')
        addLog(state, `【${getGeneralName(general)}】【蛮后】④失去1点体力，重新获得未发动过的“探乱”`)
    }
}
registerSkillHandler('zhurong_sp_manhou', runZhurongSpManhou)

/** 探乱（SP祝融）：使用一张本回合因弃置进入弃牌堆且未因此法使用过的牌 */
const runZhurongSpTanluan: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'zhurong_sp_tanluan')) return { error: '你没有此技能' }
    if (general.tanluanLost) return { error: '你已失去【探乱】' }
    if (general.skillsUsedThisTurn.includes('zhurong_sp_tanluan')) return { error: '本阶段【探乱】已发动' }
    const turn = state.turnSerial ?? 0
    if (general.tanluanTurn !== turn) {
        general.tanluanTurn = turn
        general.tanluanUsedIds = []
    }
    const used = general.tanluanUsedIds ?? []
    const cands = state.discard.filter(c => c.discardTurn === turn && !used.includes(c.id)
        && c.name !== TrickCardName.NEGATE)
    const cardId = (data.cardIds ?? [])[0]
    const card = cardId ? cands.find(c => c.id === cardId) : cands[0]
    if (!card) return { error: '本回合没有因弃置进入弃牌堆的牌可用' }
    general.skillsUsedThisTurn.push('zhurong_sp_tanluan')
    general.tanluanUsedIds = [...used, card.id]
    state.discard.splice(state.discard.indexOf(card), 1)
    const targetIdx = (data.targetIndices ?? [])[0]
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    addLog(state, `【${getGeneralName(general)}】【探乱】使用${cardFullName(card)}`)
    if (card.category === CardCategory.EQUIPMENT && card.equipSlot) {
        general.equip[card.equipSlot] = card
        return
    }
    if (card.category === CardCategory.BASIC) {
        return deps.handleBasicCard(state, general, { ...card }, -1, target?.alive ? [target] : [general])
    }
    // 记录这次探乱用的牌：被【无懈可击】抵消时由 maybeZhurongSpTanluanNegated 复位蛮后
    general.tanluanCardId = card.id
    general.tanluanCardTurn = turn
    return deps.handleTrickCard(state, general, { ...card }, -1, target?.alive ? [target] : [], { __fromDiscard: true })
}
registerSkillHandler('zhurong_sp_tanluan', runZhurongSpTanluan)

/** 探乱命中其他角色后“蛮后”视为未发动过（探乱造成的伤害在使用之后结算） */
export function maybeZhurongSpTanluanHit(state: GameState, attacker: GeneralInstance | null, target: GeneralInstance): void {
    if (!attacker || attacker === target || !attacker.alive) return
    if (!hasSkill(attacker, 'zhurong_sp_tanluan')) return
    if (!attacker.skillsUsedThisTurn.includes('zhurong_sp_tanluan')) return
    if (attacker.tanluanHitTurn === state.turnSerial) return
    attacker.tanluanHitTurn = state.turnSerial
    attacker.manhouTurn = undefined
    addLog(state, `【${getGeneralName(attacker)}】【探乱】对其他角色造成伤害，“蛮后”视为未发动过`)
}

/**
 * 探乱使用的牌被【无懈可击】抵消：文本里“被抵消”与“造成伤害”同属复位条件。
 * 只认本回合、本次探乱记录的那张牌，避免同回合其他锦囊被无懈时误判。
 */
export function maybeZhurongSpTanluanNegated(state: GameState, userIndex: number, cardId?: string): void {
    const user = state.generals[userIndex]
    if (!user?.alive || !hasSkill(user, 'zhurong_sp_tanluan')) return
    if (!user.tanluanCardId) return
    if (user.tanluanCardTurn !== (state.turnSerial ?? 0)) {
        user.tanluanCardId = undefined
        user.tanluanCardTurn = undefined
        return
    }
    if (cardId && user.tanluanCardId !== cardId) return
    user.tanluanCardId = undefined
    user.tanluanCardTurn = undefined
    if (user.manhouTurn === undefined) return
    user.manhouTurn = undefined
    addLog(state, `【${getGeneralName(user)}】【探乱】使用的牌被【无懈可击】抵消，“蛮后”视为未发动过`)
}

// ─────────────────────────────────────────────────────────────
// 刘衿刘佩 · 契心 / 纠思
// ─────────────────────────────────────────────────────────────

/** 契心（刘衿刘佩）：不因此技能使用基本牌后，可摸两张 */
export function maybeLiujinQixinUse(state: GameState, general: GeneralInstance, card: Card): void {
    if (!hasSkill(general, 'liujinliupei_qixin')) return
    if (card.category !== CardCategory.BASIC) return
    // 契心②自己使用的那张基本牌不算“不因此技能”
    if (general.qixinCardUsing) return
    const turn = state.turnSerial ?? 0
    if (general.qixinTurn !== turn) {
        general.qixinTurn = turn
        general.qixinUses = 0
    }
    if ((general.qixinUses ?? 0) >= 2) return
    if (state.pendingResponseQueue.some(p => ctxOf(p).skillId === 'liujinliupei_qixin')) return
    general.qixinUses = (general.qixinUses ?? 0) + 1
    askSkill(state, general, 'liujinliupei_qixin', '契心', '摸两张牌', {}, false)
    addLog(state, `【${getGeneralName(general)}】可发动【契心】`)
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'liujinliupei_qixin', ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const n = draw(state, general, 2)
    addLog(state, `【${getGeneralName(general)}】【契心】摸${n}张牌`)
}) as ResponseHandler)

/** 契心②（刘衿刘佩）：一次性摸两张牌后，可使用一张基本牌 */
export function maybeLiujinQixinOnDraw(state: GameState, general: GeneralInstance, count: number): void {
    if (count < 2) return
    if (!hasSkill(general, 'liujinliupei_qixin')) return
    const turn = state.turnSerial ?? 0
    if (general.qixinTurn !== turn) {
        general.qixinTurn = turn
        general.qixinUses = 0
    }
    if ((general.qixinUses ?? 0) >= 2) return
    const usable = general.hand.filter(c => qixinCardUsable(state, general, c))
    if (usable.length === 0) return
    if (state.pendingResponseQueue.some(p => ctxOf(p).skillId === 'liujinliupei_qixin_use')) return
    general.qixinUses = (general.qixinUses ?? 0) + 1
    askSkill(state, general, 'liujinliupei_qixin_use', '契心', '使用一张基本牌',
        { candidateCardIds: usable.map(c => c.id) }, false)
    addLog(state, `【${getGeneralName(general)}】【契心】一次性摸${count}张牌，可使用一张基本牌`)
}

/** 契心②可用的基本牌：{闪}不能主动使用，{桃}必须有可回复的体力，{酒}受饮酒次数限制 */
function qixinCardUsable(state: GameState, general: GeneralInstance, card: Card): boolean {
    if (card.category !== CardCategory.BASIC) return false
    if (card.name === BasicCardName.DODGE) return false
    if (card.name === BasicCardName.PEACH) {
        return general.hp < general.maxHp || general.peachToArmor === true
    }
    if (card.name === BasicCardName.WINE) return wineUsableThisTurn(state, general, card)
    return otherAlive(state, general, g => getAttackRange(general, g, state.generals).inRange).length > 0
}

/** 契心②真正使用手牌中的一张基本牌（qixinCardUsing 让这张牌不再触发契心①） */
function useQixinCard(state: GameState, general: GeneralInstance, card: Card, targets: GeneralInstance[]): void {
    const idx = general.hand.indexOf(card)
    if (idx < 0) return
    addLog(state, `【${getGeneralName(general)}】【契心】使用${cardFullName(card)}`)
    general.qixinCardUsing = true
    const res = deps.handleBasicCard(state, general, card, idx, targets)
    general.qixinCardUsing = undefined
    if (res && typeof res === 'object' && 'error' in res) addLog(state, `【契心】${res.error}`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'liujinliupei_qixin_use', ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const usable = general.hand.filter(c => qixinCardUsable(state, general, c))
    if (usable.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'liujinliupei_qixin_pick',
            skillName: '契心',
            description: '选择一张基本牌使用',
            count: 1,
            minCount: 1,
            mode: 'use',
            candidateCardIds: usable.map(c => c.id),
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'liujinliupei_qixin_pick', ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    const chosenId = (data.cardIds ?? [])[0] ?? data.cardId
    const card = chosenId ? general.hand.find(c => c.id === chosenId) : undefined
    if (!card || !qixinCardUsable(state, general, card)) return
    if (isSlashLikeCard(card)) {
        // 【杀】的目标要等牌选定之后再选，候选按此刻的攻击范围核对
        const cands = otherAlive(state, general, g => getAttackRange(general, g, state.generals).inRange)
        if (cands.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'liujinliupei_qixin_target',
                skillName: '契心',
                description: '选择【杀】的目标',
                candidateIndices: cands.map(g => indexOfGeneral(state, g)),
                qixinCardId: card.id,
            },
        })
        return
    }
    useQixinCard(state, general, card, [])
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'liujinliupei_qixin_target', ((state, general, pending, data) => {
    const ctx = ctxOf(pending)
    state.pendingResponseQueue.shift()
    const cardId = ctx.qixinCardId as string | undefined
    const card = cardId ? general.hand.find(c => c.id === cardId) : undefined
    const targetIdx = data.targetIndex as number | undefined
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!card || !target?.alive || target === general) return
    useQixinCard(state, general, card, [target])
}) as ResponseHandler)

/** 纠思（刘衿刘佩）：每回合限一次，翻面并视为使用一张基本牌 */
const runLiujinJiusi: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'liujinliupei_jiusi')) return { error: '你没有此技能' }
    if (general.jiusiTurn === state.turnSerial) return { error: '本回合已发动过【纠思】' }
    if (general.flipped) return { error: '你已背面朝上' }
    // 翻面与「本回合已发动」的记账必须在【杀】真的成立之后：纠思的【杀】会占配额，
    // 额度用完时 useVirtualSlash 会拒绝，先翻面再被拒会把这张牌白烧掉。
    const prevFlipped = general.flipped
    const prevTurn = general.jiusiTurn
    general.flipped = true
    general.jiusiTurn = state.turnSerial
    const targetIdx = (data.targetIndices ?? [])[0]
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (target?.alive && target !== general) {
        addLog(state, `【${getGeneralName(general)}】【纠思】翻面，视为对【${getGeneralName(target)}】使用一张【杀】`)
        const used = deps.useVirtualSlash(state, general, targetIdx!, { label: '（纠思）' })
        if (used && 'error' in used) {
            general.flipped = prevFlipped
            general.jiusiTurn = prevTurn
            return used
        }
        return used
    }
    recoverHp(state, general, 1)
    addLog(state, `【${getGeneralName(general)}】【纠思】翻面，视为使用一张【桃】`)
}
registerSkillHandler('liujinliupei_jiusi', runLiujinJiusi)

// ─────────────────────────────────────────────────────────────
// 钟毓 · 智对 / 捷思
// ─────────────────────────────────────────────────────────────

/** 智对（钟毓）：与上一张牌（全场共享）的牌名字数与类别均相同则摸两张；均不同则本回合失效 */
export function maybeZhongyuZhidui(state: GameState, general: GeneralInstance, card: Card): void {
    const len = cardNameLength(card)
    const cat = String(card.category ?? '')
    const prevLen = state.lastUsedCardLen
    const prevCat = state.lastUsedCardCategory
    // 任何角色用牌都会刷新“上一张被使用的牌”，钟毓自己用牌时比较的才是真正的上一张
    state.lastUsedCardLen = len
    state.lastUsedCardCategory = cat
    if (!hasSkill(general, 'zhongyu_zhidui')) return
    const turn = state.turnSerial ?? 0
    if (general.zhiduiDisabledTurn === turn) return
    if (prevLen === undefined || prevCat === undefined) return
    if (prevLen === len && prevCat === cat) {
        const n = draw(state, general, 2)
        addLog(state, `【${getGeneralName(general)}】【智对】与上一张牌名字数与类别均相同，摸${n}张牌`)
        return
    }
    if (prevLen !== len && prevCat !== cat) {
        general.zhiduiDisabledTurn = turn
        addLog(state, `【${getGeneralName(general)}】【智对】与上一张牌均不同，本回合失效`)
    }
}

/** 捷思（钟毓）：选 1~5，随机获得该牌名字数的一张牌；新牌名可弃牌提高本阶段上限 */
const runZhongyuJiesi: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'zhongyu_jiesi')) return { error: '你没有此技能' }
    const key = currentPhaseKey(state)
    if (general.jiesiPhaseKey !== key) {
        general.jiesiPhaseKey = key
        general.jiesiUses = 0
        general.jiesiNames = []
        general.jiesiLimit = 1
    }
    const limit = general.jiesiLimit ?? 1
    if ((general.jiesiUses ?? 0) >= limit) return { error: '本阶段【捷思】已达发动上限' }
    const raw = Number(data.extra?.count ?? (data as { action?: string }).action)
    const x = Math.max(1, Math.min(5, Number.isFinite(raw) && raw >= 1 ? Math.floor(raw) : 1))
    const idx = state.deck.findIndex(c => cardNameLength(c) === x)
    if (idx < 0) return { error: `牌堆中没有牌名字数为${x}的牌` }
    const card = state.deck.splice(idx, 1)[0]
    general.hand.push(card)
    general.jiesiUses = (general.jiesiUses ?? 0) + 1
    addLog(state, `【${getGeneralName(general)}】【捷思】随机获得${cardFullName(card)}`)
    const name = String(card.name)
    const names = general.jiesiNames ?? []
    if (!names.includes(name)) {
        general.jiesiNames = [...names, name]
        const dropped: Card[] = []
        for (const c of cheapestCards(general, x)) {
            const detached = detachCardFromHandOrEquip(state, general, c.id)
            if ('error' in detached) continue
            state.discard.push(detached)
            dropped.push(detached)
        }
        general.jiesiLimit = limit + 1
        addLog(state, `【${getGeneralName(general)}】【捷思】本阶段首次获得此牌名，弃置${dropped.length}张牌，发动上限+1`)
    }
}
registerSkillHandler('zhongyu_jiesi', runZhongyuJiesi)

/** 回合结束清理威临标记（在回合收尾统一处理） */
export function clearWeilinMarks(state: GameState): void {
    for (const g of state.generals) {
        if (g.weilinColor) g.weilinColor = undefined
    }
}
