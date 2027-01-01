import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能实现：SP荀彧（迴策 / 异合 / 赍志）、族荀彧（定安 / 抚宁 / 蹈节）、SP陆逊（谄谀 / 从风）。
 *
 * 依赖方向：本文件只用 base / damage 的既有出口，不 import index.ts；
 * 「体力值变化」由 base 的 registerHpChangeHook 回调进来，base 不反向依赖本文件。
 * 迴策的拼点续接写在 pindian.ts（拼点结算只在那里），异合与赍志写在 damage / dying 的结算点上。
 *
 * 族荀彧的【蹈节】是宗族技，复用 game-actions/index.ts 里已有的 maybeDaojie（按 `_daojie` 后缀识别），
 * 本文件不重复实现。
 */
import { Card, CardCategory, CardSuit, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { equipCardsOf, hasSkill, indexOfGeneral, recoverHp, registerHpChangeHook } from './base'
import { dealDamage, drawForGeneral, removeCardFromHandOrEquip } from './damage'
import { pindianStart } from './pindian'
import { pushPickOwnCardAsk, takePickedCardIds } from './pick-card-ask'
import { askPickCard } from './skill-primitives'

const isRed = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND

// ═════════════════════════════════════════════════════════════
// 迴策（SP荀彧）——两次拼点的续接写在 pindian.ts
// ═════════════════════════════════════════════════════════════

/**
 * 迴策：出牌阶段限一次，依次与两名不同的角色拼点，赢的角色各对另一次拼点中没赢的角色造成 1 点伤害。
 * 两次拼点各消耗一张手牌，所以要求至少两张手牌；对手都要有手牌。
 */
const runHuice: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'xunyu_sp_huice')) return { error: '你没有此技能' }
    if (general.skillsUsedThisTurn.includes('xunyu_sp_huice')) return { error: '本回合已使用过此技能' }
    const picks = (data.targetIndices ?? []).filter((i, k, arr) => arr.indexOf(i) === k)
    const foes = picks.map(i => state.generals[i]).filter((g): g is GeneralInstance => !!g?.alive && g !== general)
    if (foes.length !== 2) return { error: '请选择两名不同的其他角色' }
    if (general.hand.length < 2) return { error: '需要至少两张手牌才能拼点两次' }
    if (foes.some(g => g.hand.length === 0)) return { error: '拼点双方都需要有手牌' }
    general.skillsUsedThisTurn.push('xunyu_sp_huice')
    addLog(state, `【${getGeneralName(general)}】发动【迴策】，依次与【${getGeneralName(foes[0])}】【${getGeneralName(foes[1])}】拼点`)
    pindianStart(state, general, foes[0], 'xunyu_sp_huice', '迴策',
        { huiceOpp2Index: indexOfGeneral(state, foes[1]) })
    return
}
registerSkillHandler('xunyu_sp_huice', runHuice)

// ═════════════════════════════════════════════════════════════
// 定安（族荀彧）
// ═════════════════════════════════════════════════════════════

/** 定安：牌名每回合第二次被使用后触发；由 index.ts 的用牌结算钩子调用 */
export function maybeDinganNameUsed(state: GameState, card: Card, targetIndices: number[]): void {
    const owner = state.generals.find(g => g.alive && hasSkill(g, 'xunyu_zu_dingan'))
    if (!owner || !card?.name) return
    const turn = state.turnSerial ?? 0
    const rec = state.cardNameUses?.turn === turn ? state.cardNameUses : { turn, counts: {} as Record<string, number> }
    const key = String(card.name)
    rec.counts[key] = (rec.counts[key] ?? 0) + 1
    state.cardNameUses = rec
    if (rec.counts[key] !== 2) return
    // 本回合已有角色进入过濒死状态 → 本回合不再发动
    if (state.dyingTurnSerial === turn) return
    const selfIdx = indexOfGeneral(state, owner)
    const drew = owner.dinganDrewTurn === turn ? (owner.xunyu_zu_dingan_drewIndices ?? []) : []
    if (drew.includes(selfIdx)) {
        // 自己本回合已经摸过，直接结算后续的伤害 / 弃牌
        askDinganFollowUp(state, owner)
        return
    }
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== selfIdx
            && !targetIndices.includes(idx) && !drew.includes(idx))
        .map(({ idx }) => idx)
    if (candidates.length === 0) {
        askDinganFollowUp(state, owner)
        return
    }
    addLog(state, `【${getGeneralName(owner)}】可发动【定安】（${cardDisplaySafe(card)}每回合第二次被使用）`)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'xunyu_zu_dingan',
            skillName: '定安',
            description: '选择一名非目标角色，你与其各摸一张牌',
            candidateIndices: candidates,
            xunyu_zu_dingan_drewIndices: drew,
        },
    })
}

function cardDisplaySafe(card: Card): string {
    return cardFullName(card)
}

/** 定安的第二段：伤害 / 弃置同名牌，对象为手牌最多的其他角色 */
function askDinganFollowUp(state: GameState, owner: GeneralInstance): void {
    if (!owner.alive) return
    const others = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && g !== owner)
    if (others.length === 0) return
    const maxHand = Math.max(...others.map(({ g }) => g.hand.length))
    const victim = others.find(({ g }) => g.hand.length === maxHand)
    if (!victim) return
    const options = [{ action: 'damage', label: `对【${getGeneralName(victim.g)}】造成1点伤害` }]
    if (victim.g.hand.length > 0) {
        options.push({ action: 'discard', label: `令【${getGeneralName(victim.g)}】弃置手牌中最多的同名牌` })
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'xunyu_zu_dingan_2',
            skillName: '定安',
            description: '对手牌最多的其他角色造成1点伤害，或令其弃置手牌中最多的同名牌',
            options,
            xunyu_zu_dingan_targetIndex: victim.idx,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xunyu_zu_dingan', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'xunyu_zu_dingan')
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const turn = state.turnSerial ?? 0
    const selfIdx = indexOfGeneral(state, general)
    const drawnIdx = general.dinganDrewTurn === turn ? [...(general.xunyu_zu_dingan_drewIndices ?? [])] : []
    if (!drawnIdx.includes(selfIdx)) {
        drawnIdx.push(selfIdx)
        const drawn = drawForGeneral(state, general, 1)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【定安】摸${drawn.length}张牌`)
    }
    const partnerIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const partner = partnerIdx !== undefined ? state.generals[partnerIdx] : undefined
    const candidates = ctx.candidateIndices ?? []
    if (partner?.alive && partner !== general && (candidates.length === 0 || candidates.includes(partnerIdx!))) {
        drawnIdx.push(partnerIdx!)
        const drawn = drawForGeneral(state, partner, 1)
        partner.hand.push(...drawn)
        addLog(state, `【${getGeneralName(partner)}】【定安】摸${drawn.length}张牌`)
    }
    general.xunyu_zu_dingan_drewIndices = drawnIdx.filter((i, k, arr) => arr.indexOf(i) === k)
    general.dinganDrewTurn = turn
    askDinganFollowUp(state, general)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xunyu_zu_dingan_2', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'xunyu_zu_dingan')
    state.pendingResponseQueue.shift()
    const victim = state.generals[ctx.xunyu_zu_dingan_targetIndex ?? -1]
    if (!victim?.alive) return
    const action = (data.action as string | undefined) ?? 'decline'
    if (action === 'damage') {
        addLog(state, `【${getGeneralName(general)}】【定安】对【${getGeneralName(victim)}】造成1点伤害`)
        dealDamage(state, general, victim, 1)
        return
    }
    if (action === 'discard') {
        // 手牌中最多的同名牌
        const counts = new Map<string, number>()
        for (const c of victim.hand) counts.set(String(c.name), (counts.get(String(c.name)) ?? 0) + 1)
        let bestName: string | undefined
        let bestCount = 0
        for (const [name, n] of counts) {
            if (n > bestCount) { bestName = name; bestCount = n }
        }
        if (!bestName) return
        const dropped = victim.hand.filter(c => String(c.name) === bestName)
        for (const c of dropped) {
            const i = victim.hand.indexOf(c)
            if (i >= 0) victim.hand.splice(i, 1)
            enterDiscardPile(state, c)
        }
        addLog(state, `【${getGeneralName(general)}】【定安】令【${getGeneralName(victim)}】弃置${dropped.length}张${cardDisplaySafe(dropped[0])}`)
    }
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 抚宁（族荀彧）
// ═════════════════════════════════════════════════════════════

registerHpChangeHook((state, general, before, after) => {
    if (before === after) return
    maybeFuning(state, general)
})

/** 抚宁：每轮体力值首次变化后，可将至少 X 张牌交给一名角色（X 为已损失体力值） */
function maybeFuning(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'xunyu_zu_funing')) return
    const round = state.roundSerial ?? 0
    if (general.funingRound === round) return
    // 「每轮你的体力值首次变化后」：首次变化即消耗本轮机会；即使当时已满血或手牌不足，
    // 本轮后续再变化也不再触发（不能等后面摸到牌再补发）。
    general.funingRound = round
    const lost = general.maxHp - general.hp
    if (lost <= 0) return
    if (general.hand.length < lost) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'xunyu_zu_funing',
            skillName: '抚宁',
            description: `将至少${lost}张牌交给一名角色`,
            options: [
                { action: 'confirm', label: `将至少${lost}张牌交给一名角色` },
                { action: 'decline', label: '不发动' },
            ],
            xunyu_zu_funing_min: lost,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xunyu_zu_funing', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'xunyu_zu_funing')
    state.pendingResponseQueue.shift()
    if (data.action !== 'confirm') return
    const min = ctx.xunyu_zu_funing_min ?? 0
    if (!general.alive || min <= 0 || general.hand.length < min) return
    const candidates = state.generals.map((g, idx) => ({ g, idx })).filter(({ g }) => g.alive).map(({ idx }) => idx)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'xunyu_zu_funing_target',
            skillName: '抚宁',
            description: `选择一名角色收下至少${min}张牌`,
            candidateIndices: candidates,
            xunyu_zu_funing_min: min,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xunyu_zu_funing_target', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'xunyu_zu_funing')
    state.pendingResponseQueue.shift()
    const min = ctx.xunyu_zu_funing_min ?? 0
    const pickIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const recipient = pickIdx !== undefined ? state.generals[pickIdx] : undefined
    if (!recipient?.alive) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'xunyu_zu_funing_pick',
            skillName: '抚宁',
            description: `选择至少${min}张手牌交给【${getGeneralName(recipient)}】`,
            count: general.hand.length,
            minCount: min,
            mode: 'discard',
            candidateCardIds: general.hand.map(c => c.id),
            xunyu_zu_funing_min: min,
            xunyu_zu_funing_recipientIndex: pickIdx,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'xunyu_zu_funing_pick', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'xunyu_zu_funing')
    state.pendingResponseQueue.shift()
    const min = ctx.xunyu_zu_funing_min ?? 0
    const recipient = state.generals[ctx.xunyu_zu_funing_recipientIndex ?? -1]
    if (!recipient?.alive || !general.alive) return
    const ids = (data.cardIds ?? []).filter(id => general.hand.some(c => c.id === id))
    const uniq = ids.filter((id, k, arr) => arr.indexOf(id) === k)
    if (uniq.length < min) return
    const given: Card[] = []
    for (const id of uniq) {
        const i = general.hand.findIndex(c => c.id === id)
        if (i < 0) continue
        const card = general.hand.splice(i, 1)[0]
        recipient.hand.push(card)
        given.push(card)
    }
    if (given.length === 0) return
    addLog(state, `【${getGeneralName(general)}】【抚宁】将${given.map(cardDisplaySafe).join('、')}交给【${getGeneralName(recipient)}】`)
    // 颜色均相同 → 回复1点体力
    if (given.every(isRed) || given.every(c => !isRed(c))) {
        const healed = recoverHp(state, general, 1)
        addLog(state, `【${getGeneralName(general)}】【抚宁】交出的牌颜色均相同，回复${healed}点体力`)
    }
    // 数量大于本回合受到过伤害的角色数 → 手牌调整至体力上限
    const damagedCount = state.generals.filter(g => g.alive && (g.damageTakenThisTurn ?? 0) > 0).length
    if (given.length > damagedCount) {
        while (general.hand.length < general.maxHp) {
            const drawn = drawForGeneral(state, general, 1)
            if (drawn.length === 0) break
            general.hand.push(...drawn)
        }
        // 超出手牌上限的弃哪几张由本人挑（原来自动弃最便宜的）
        const fuDrop = general.hand.length - general.maxHp
        if (fuDrop > 0 && pushPickOwnCardAsk(state, general, {
            skillId: 'xunyu_funing_discard',
            skillName: '抚宁',
            description: `【抚宁】手牌调整至${general.maxHp}张：选择${fuDrop}张手牌弃置`,
            count: fuDrop,
            allowEquip: false,
        })) {
            addLog(state, `【${getGeneralName(general)}】【抚宁】交出的牌多于本回合受伤角色数（${given.length}>${damagedCount}），选择${fuDrop}张手牌弃置`)
            return
        }
        addLog(state, `【${getGeneralName(general)}】【抚宁】交出的牌多于本回合受伤角色数（${given.length}>${damagedCount}），手牌调整至${general.maxHp}张`)
    }
}) as ResponseHandler)

// 抚宁的「弃至体力上限」落地：牌由本人自选
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'xunyu_funing_discard', ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data, false)
    if ('error' in picked) return picked
    state.pendingResponseQueue.shift()
    const moved: Card[] = []
    for (const id of picked.ids) {
        const at = general.hand.findIndex((c) => c.id === id)
        if (at < 0) continue
        moved.push(...general.hand.splice(at, 1))
    }
    enterDiscardPile(state, ...moved)
    addLog(state, `【${getGeneralName(general)}】【抚宁】弃置${moved.map(c => cardFullName(c)).join('、')}，手牌调整至${general.maxHp}张`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 谄谀（SP陆逊）
// ═════════════════════════════════════════════════════════════

const runChanju = (state: GameState, general: GeneralInstance, data: { targetIndices?: number[] }) => {
    if (!hasSkill(general, 'luxun_sp_chanju')) return { error: '你没有此技能' }
    if (general.skillsUsedThisTurn.includes('luxun_sp_chanju')) return { error: '本回合已使用过此技能' }
    const target = state.generals[(data.targetIndices ?? [])[0] ?? -1]
    if (!target || !target.alive || target === general) return { error: '请选择一名其他角色' }
    if (general.hand.length === 0) return { error: '你没有手牌可以拼点' }
    general.skillsUsedThisTurn.push('luxun_sp_chanju')
    // 其摸体力值张牌
    const drawn = drawForGeneral(state, target, Math.max(0, target.hp))
    target.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】发动【谄谀】，【${getGeneralName(target)}】摸${drawn.length}张牌`)
    if (target.hand.length === 0) return
    // 各自点数最小的手牌拼点（没有选择权，直接取最小点数的牌）
    const minCard = (g: GeneralInstance) => [...g.hand].sort((a, b) => (a.value ?? 0) - (b.value ?? 0))[0]
    const own = minCard(general)
    const opp = minCard(target)
    const take = (g: GeneralInstance, card: Card) => {
        const i = g.hand.findIndex(c => c.id === card.id)
        if (i >= 0) g.hand.splice(i, 1)
        enterDiscardPile(state, card)
    }
    take(general, own)
    take(target, opp)
    const ownVal = own.value ?? 0
    const oppVal = opp.value ?? 0
    addLog(state, `【谄谀】拼点：${getGeneralName(general)}（${ownVal}）对【${getGeneralName(target)}】（${oppVal}）`)
    // 拼点只有「赢 / 没赢」两种结果：点数相同视为发起人没赢，即目标赢
    const winner = ownVal > oppVal ? general : target
    const loser = winner === general ? target : general
    // 展示手牌：赢的角色可交换双方一种颜色或类别的所有手牌
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, winner),
        context: {
            skillId: 'luxun_sp_chanju',
            skillName: '谄谀',
            description: '与对方交换一种颜色或类别的所有手牌',
            options: [
                { action: 'red', label: '交换双方所有红色手牌' },
                { action: 'black', label: '交换双方所有黑色手牌' },
                { action: 'basic', label: '交换双方所有基本牌' },
                { action: 'trick', label: '交换双方所有锦囊牌' },
                { action: 'equip', label: '交换双方所有装备牌' },
                { action: 'decline', label: '不交换' },
            ],
            luxun_sp_chanju_winnerIndex: indexOfGeneral(state, winner),
            luxun_sp_chanju_loserIndex: indexOfGeneral(state, loser),
        },
    })
    return
}
registerSkillHandler('luxun_sp_chanju', runChanju)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'luxun_sp_chanju', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'luxun_sp_chanju')
    state.pendingResponseQueue.shift()
    const action = data.action as string | undefined
    if (!action || action === 'decline') return
    const w = state.generals[ctx.luxun_sp_chanju_winnerIndex ?? -1]
    const l = state.generals[ctx.luxun_sp_chanju_loserIndex ?? -1]
    if (!w?.alive || !l?.alive) return
    const pred = (c: Card) => {
        if (action === 'red') return isRed(c)
        if (action === 'black') return !isRed(c)
        if (action === 'basic') return c.category === CardCategory.BASIC
        if (action === 'trick') return c.category === CardCategory.TRICK
        if (action === 'equip') return c.category === CardCategory.EQUIPMENT
        return false
    }
    const move = (from: GeneralInstance, to: GeneralInstance) => {
        const cards = from.hand.filter(pred)
        for (const c of cards) {
            const i = from.hand.indexOf(c)
            if (i >= 0) from.hand.splice(i, 1)
            to.hand.push(c)
        }
        return cards
    }
    const toLoser = move(w, l)
    const toWinner = move(l, w)
    const label = action === 'red' ? '红色' : action === 'black' ? '黑色'
        : action === 'basic' ? '基本牌' : action === 'trick' ? '锦囊牌' : '装备牌'
    addLog(state, `【${getGeneralName(w)}】【谄谀】交换双方所有${label}手牌（${toLoser.length} ⇄ ${toWinner.length}）`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 从风（SP陆逊）
// ═════════════════════════════════════════════════════════════

/**
 * 从风：当你使用牌指定目标、或成为牌的目标后触发。
 * 转换技：①与使用者各摸一张牌；②弃置使用者两张牌。发动后切换形态。
 * 由 index.ts 的指定目标钩子调用（user 是这张牌的使用者）。
 */
export function maybeCongfeng(state: GameState, user: GeneralInstance, card: Card,
    targets: GeneralInstance[]): void {
    if (targets.length === 0) return
    if (card.category === CardCategory.EQUIPMENT) return
    const owners: GeneralInstance[] = []
    if (hasSkill(user, 'luxun_sp_congfeng')) owners.push(user)
    for (const t of targets) {
        if (t !== user && t.alive && hasSkill(t, 'luxun_sp_congfeng') && !owners.includes(t)) owners.push(t)
    }
    if (owners.length === 0) return
    const userIdx = indexOfGeneral(state, user)
    for (const owner of [...owners].reverse()) {
        const yang = owner.luxun_sp_congfeng_yang !== false
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: 'luxun_sp_congfeng',
                skillName: '从风',
                description: yang
                    ? `（①）你与${owner === user ? '自己' : getGeneralName(user)}各摸一张牌`
                    : `（②）弃置${owner === user ? '你' : getGeneralName(user)}两张牌`,
                options: [
                    { action: 'confirm', label: yang ? '发动①：与使用者各摸一张牌' : '发动②：弃置使用者两张牌' },
                    { action: 'decline', label: '不发动' },
                ],
                luxun_sp_congfeng_yang: yang,
                luxun_sp_congfeng_userId: userIdx,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【从风】${yang ? '①' : '②'}`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'luxun_sp_congfeng', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'luxun_sp_congfeng')
    state.pendingResponseQueue.shift()
    if (data.action !== 'confirm' || !general.alive) return
    const yang = ctx.luxun_sp_congfeng_yang !== false
    const user = state.generals[ctx.luxun_sp_congfeng_userId ?? -1]
    general.luxun_sp_congfeng_yang = !yang
    if (yang) {
        const selfDrawn = drawForGeneral(state, general, 1)
        general.hand.push(...selfDrawn)
        if (user?.alive && user !== general) {
            const userDrawn = drawForGeneral(state, user, 1)
            user.hand.push(...userDrawn)
            addLog(state, `【${getGeneralName(general)}】【从风】与【${getGeneralName(user)}】各摸一张牌`)
        } else {
            const extra = drawForGeneral(state, general, 1)
            general.hand.push(...extra)
            addLog(state, `【${getGeneralName(general)}】【从风】摸两张牌`)
        }
        return
    }
    if (!user?.alive) return
    const pool = [...user.hand, ...equipCardsOf(user)]
    if (pool.length === 0) return
    const need = Math.min(2, pool.length)
    // 弃置使用者哪两张牌由从风拥有者自己选，不再按价值代选
    askPickCard(state, general, 'luxun_sp_congfeng_pick', '从风',
        `选择弃置【${getGeneralName(user)}】${need}张牌`, {
            count: need,
            mode: 'congfeng',
            candidateCardIds: pool.map(c => c.id),
            extra: { allowEquip: true, minCount: need, mandatory: true, luxun_sp_congfeng_userId: ctx.luxun_sp_congfeng_userId },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'luxun_sp_congfeng_pick', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'luxun_sp_congfeng')
    const user = state.generals[ctx.luxun_sp_congfeng_userId ?? -1]
    if (!user?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    const pool = new Set([...user.hand, ...equipCardsOf(user)].map(c => c.id))
    const raw = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    const ids = [...new Set(raw)]
    const need = Math.min(2, pool.size)
    if (ids.length !== need) return { error: `请选择弃置${need}张牌` }
    if (!ids.every(id => pool.has(id))) return { error: '只能选择使用者区域里的牌' }
    state.pendingResponseQueue.shift()
    let dropped = 0
    for (const id of ids) {
        const removed = removeCardFromHandOrEquip(state, user, id)
        if (removed && typeof removed === 'object' && 'error' in removed) continue
        dropped += 1
    }
    addLog(state, `【${getGeneralName(general)}】【从风】弃置【${getGeneralName(user)}】${dropped}张牌`)
}) as ResponseHandler)
