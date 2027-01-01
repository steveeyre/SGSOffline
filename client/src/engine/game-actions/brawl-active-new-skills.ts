import { enterDiscardPile } from './card-loss-hooks'
/**
 * 乱斗池 · 出牌阶段主动技 / 转化技。
 * 技能文本以 generals.ts 为准。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, EquipSlot, GameState, GeneralInstance,
    ResponseType, TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getActiveGeneral, getAttackRange } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName, isSlashName } from '../card-utils'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { skillPendingCtx } from '../pending-context'
import { engineDeps } from './generals-shared'
import { askChooseTarget, askSkill, dealDamage, currentPhaseKey, drawToHand, virtualCardRegistry } from './damage'
import { registerDyingEntryHook } from './dying-hooks'
import { askPickCard } from './skill-primitives'
import { clearCentralMark, discardCardsOf, getCentralCards, hasSkill, indexOfGeneral, markCentralCard, recoverHp } from './base'
import { flipGeneral } from './respond'
import { ensureDeck } from '../deck'
import { registerSkillUseCase } from './use-case-registry'
import { noteSkillUsesReset } from '../rule-reconciler'
import { isExTrickName } from '../cards'

const LINGLIE_SHOUHU = 'linglie_shouhu'
const ZHANGRANG_TAOLUAN = 'zhangrang_taoluan'
const ZHANGRANG_XING_LINGSE = 'zhangrang_xing_lingse'
const DUYU_SP_JIANGUO = 'duyu_sp_jianguo'
const GONGSUNDU_ANLIAO = 'gongsundu_anliao'
const LIUYONG_ZHUNING = 'liuyong_zhuning'
const XUELINGYUN_ANZHI = 'xuelingyun_anzhi'
const XUNXU_BOQIA = 'xunxu_boqia'
const RENWAN_JUANJI = 'renwan_juanji'

function othersAlive(state: GameState, self: GeneralInstance): GeneralInstance[] {
    return state.generals.filter(g => g.alive && g !== self)
}

function removeHandCard(general: GeneralInstance, id: string): { card: Card; idx: number } | undefined {
    const idx = general.hand.findIndex(c => c.id === id)
    if (idx < 0) return undefined
    const [card] = general.hand.splice(idx, 1)
    return { card, idx }
}

function isRedSuit(suit: string): boolean {
    return suit === CardSuit.HEART || suit === CardSuit.DIAMOND
}

function categoryOfName(name: string): CardCategory {
    if ((Object.values(BasicCardName) as string[]).includes(name)) return CardCategory.BASIC
    return CardCategory.TRICK
}

function trickTypeOfName(name: string): TrickType {
    if (name === TrickCardName.OVERINDULGENCE || name === TrickCardName.SUPPLY_SHORTAGE
        || name === TrickCardName.LIGHTNING) return TrickType.DELAYED
    return TrickType.INSTANT
}

function isDamageTrickName(name: string): boolean {
    return name === TrickCardName.DUEL || name === TrickCardName.BARBARIANS
        || name === TrickCardName.ARROWS || name === TrickCardName.FIRE_ATTACK
}

export function isNonDamageNormalTrickName(name: string): boolean {
    if (!(Object.values(TrickCardName) as string[]).includes(name)) return false
    if (isExTrickName(name)) return false
    return trickTypeOfName(name) === TrickType.INSTANT && !isDamageTrickName(name)
}

export function canBeTaoluanName(name: string): boolean {
    if ((Object.values(BasicCardName) as string[]).includes(name)) return true
    if (isExTrickName(name)) return false
    return (Object.values(TrickCardName) as string[]).includes(name) && trickTypeOfName(name) === TrickType.INSTANT
}

// ═════════════════════════════════════════════════════════════
// 凌烈 · 狩虎
// ═════════════════════════════════════════════════════════════

export function useCaseLinglieShouhu(a: {
    state: GameState
    general: GeneralInstance
    targets: GeneralInstance[]
}): { error: string } | void {
    const { state, general, targets } = a
    if (!hasSkill(general, LINGLIE_SHOUHU)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    const phaseKey = currentPhaseKey(state)
    if (general.linglieShouhuPhaseKey === phaseKey) return { error: '本阶段已发动过【狩虎】' }
    const target = targets[0]
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    const targetIdx = indexOfGeneral(state, target)
    const ownerIndex = indexOfGeneral(state, general)
    const res = engineDeps().useVirtualSlash(state, general, targetIdx, {
        label: '【狩虎】',
        noLimit: true,
        onCreated: (vc: Card) => {
            ;(vc as unknown as { __linglieShouhuOwner?: number }).__linglieShouhuOwner = ownerIndex
        },
    })
    if (res && 'error' in res) return res
    general.linglieShouhuPhaseKey = phaseKey
    const turn = state.turnSerial ?? 0
    general.linglieShouhuDistTargets = [
        ...(general.linglieShouhuDistTargets ?? []).filter(d => d.turn === turn && d.idx !== targetIdx),
        { idx: targetIdx, turn },
    ]
    // 记下使用后（含对目标 +1 距离）当前攻击范围外的角色，含刚打过的目标：
    // 目标随后借凝准 +1 攻击范围重新进入范围时，狩虎视为未发动过
    general.linglieShouhuOutRange = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general
            && !getAttackRange(general, g, state.generals).inRange)
        .map(({ i }) => i)
}

// 狩虎：若目标因此进入濒死状态，凌烈摸体力上限数张牌（因此获得的牌使用时无次数限制）
// 必须挂在濒死入口：伤害尾段要等濒死结束才跑，救活后 target.hp>0 会漏发，阵亡后又过迟
registerDyingEntryHook(30, ({ state, dying, damageCardId }) => {
    if (!damageCardId) return false
    const card = virtualCardRegistry.get(damageCardId) as unknown as {
        __linglieShouhuOwner?: number
        __linglieShouhuTriggered?: boolean
    } | undefined
    const ownerIdx = card?.__linglieShouhuOwner
    if (ownerIdx === undefined || !card || card.__linglieShouhuTriggered) return false
    card.__linglieShouhuTriggered = true
    const owner = state.generals[ownerIdx]
    if (!owner?.alive || !hasSkill(owner, LINGLIE_SHOUHU)) return false
    if (!dying || dying.hp > 0) return false
    const drawn = drawToHand(state, owner, owner.maxHp)
    for (const c of drawn) c.linglieFreeUse = true
    addLog(state, `【${getGeneralName(owner)}】【狩虎】目标进入濒死，摸${drawn.length}张牌`)
    return false
})
registerSkillUseCase(LINGLIE_SHOUHU, useCaseLinglieShouhu)

// ═════════════════════════════════════════════════════════════
// 张让 · 滔乱
// ═════════════════════════════════════════════════════════════

const ASK_TAOLUAN_AFTER = 'zhangrang_taoluan_after'
const ASK_TAOLUAN_GIVE = 'zhangrang_taoluan_give'

function taoluanGiveCandidates(user: GeneralInstance, category: CardCategory): string[] {
    return user.hand.filter(c => c.category !== category).map(c => c.id)
}

registerSkillHandler(ZHANGRANG_TAOLUAN, (state, general, data) => {
    if (!hasSkill(general, ZHANGRANG_TAOLUAN)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    const turn = state.turnSerial ?? 0
    if (general.zhangrangTaoluanDisabledTurn === turn) return { error: '本回合“滔乱”已失效' }
    const id = (data.cardIds ?? [])[0]
    if (!id) return { error: '请选择一张牌' }
    const extra = (data.extra ?? {}) as Record<string, unknown>
    let name = String(extra.taoluanName ?? extra.declareName ?? '')
    if (!name) name = isSlashName(String(data.extra?.taoluanName ?? '')) ? String(extra.taoluanName) : BasicCardName.ATTACK
    if (!canBeTaoluanName(name)) return { error: '只能声明基本牌或普通锦囊牌' }
    const category = categoryOfName(name)
    const removed = removeHandCard(general, id)
    if (!removed) return { error: '请选择一张手牌' }
    const { card: orig } = removed
    const suitKey = `${turn}:${orig.suit}`
    if ((general.zhangrangTaoluanNames ?? []).includes(name)) {
        general.hand.push(orig)
        return { error: '本局已声明过此牌名' }
    }
    if ((general.zhangrangTaoluanSuitTurnKeys ?? []).includes(suitKey)) {
        general.hand.push(orig)
        return { error: '本回合已以此花色发动过【滔乱】' }
    }
    const vc: Card = {
        id: `zhangrang_taoluan_${state.log.length}_${orig.id}`,
        name: name as BasicCardName | TrickCardName,
        category,
        suit: orig.suit,
        value: orig.value,
        virtual: true,
    }
    if (category === CardCategory.TRICK) vc.trickType = trickTypeOfName(name)
    general.hand.push(vc)
    const vIdx = general.hand.length - 1
    const targets = (data.targetIndices ?? []).map(i => state.generals[i]).filter(g => g?.alive)
    const res = engineDeps().dispatchCardUse(state, general, vc, vIdx, targets)
    if (res && 'error' in res) {
        const vi = general.hand.findIndex(c => c.id === vc.id)
        if (vi >= 0) general.hand.splice(vi, 1)
        general.hand.push(orig)
        return res
    }
    const vi = general.hand.findIndex(c => c.id === vc.id)
    if (vi >= 0) general.hand.splice(vi, 1)
    discardCardsOf(state, general, [orig])
    general.zhangrangTaoluanNames = [...(general.zhangrangTaoluanNames ?? []), name]
    general.zhangrangTaoluanSuitTurnKeys = [...(general.zhangrangTaoluanSuitTurnKeys ?? []), suitKey]
    addLog(state, `【${getGeneralName(general)}】【滔乱】将${cardFullName(orig)}当作【${name}】使用`)

    const chosen = extra.taoluanTargetIndex !== undefined
        ? state.generals[Number(extra.taoluanTargetIndex)]
        : othersAlive(state, general)[0]
    if (!chosen?.alive) return
    const tIdx = indexOfGeneral(state, chosen)
    askSkill(state, chosen, ASK_TAOLUAN_AFTER, '滔乱',
        `【${getGeneralName(general)}】发动【滔乱】：选择一项（交出与其声明类别不同的一张牌，或令本回合“滔乱”失效并使其于回合结束时失去1点体力）`,
        {
            options: [
                { action: 'give', label: '交出一张不同类别的牌' },
                { action: 'disable', label: '令“滔乱”本回合失效' },
            ],
            zhangrang_taoluan_owner: indexOfGeneral(state, general),
            zhangrang_taoluan_category: String(category),
        },
        true,
    )
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_TAOLUAN_AFTER, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHANGRANG_TAOLUAN)
    const owner = state.generals[ctx.zhangrang_taoluan_owner ?? -1]
    const action = String((data as { action?: string }).action ?? '')
    if (!owner?.alive) { state.pendingResponseQueue.shift(); return }
    if (action === 'disable') {
        state.pendingResponseQueue.shift()
        owner.zhangrangTaoluanDisabledTurn = state.turnSerial ?? 0
        owner.zhangrangTaoluanEndLoseHp = true
        addLog(state, `【${getGeneralName(general)}】令本回合“滔乱”失效`)
        return
    }
    const category = String(ctx.zhangrang_taoluan_category ?? '') as CardCategory
    const cands = taoluanGiveCandidates(general, category)
    if (cands.length === 0) {
        state.pendingResponseQueue.shift()
        owner.zhangrangTaoluanDisabledTurn = state.turnSerial ?? 0
        owner.zhangrangTaoluanEndLoseHp = true
        addLog(state, `【${getGeneralName(general)}】没有可交出的不同类别牌，“滔乱”失效`)
        return
    }
    state.pendingResponseQueue.shift()
    askPickCard(state, general, ASK_TAOLUAN_GIVE, '滔乱', `交给【${getGeneralName(owner)}】一张与声明类别不同的牌`, {
        count: 1,
        mode: 'zhangrang_taoluan_give',
        candidateCardIds: cands,
        extra: {
            zhangrang_taoluan_owner: indexOfGeneral(state, owner),
        },
        immediate: true,
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_TAOLUAN_GIVE, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHANGRANG_TAOLUAN)
    const owner = state.generals[ctx.zhangrang_taoluan_owner ?? -1]
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : [])
    const card = ids[0] ? general.hand.find(c => c.id === ids[0]) : undefined
    if (!card) return { error: '请选择一张手牌' }
    state.pendingResponseQueue.shift()
    if (!owner?.alive) return
    const idx = general.hand.findIndex(c => c.id === card.id)
    general.hand.splice(idx, 1)
    owner.hand.push(card)
    addLog(state, `【${getGeneralName(general)}】将${cardFullName(card)}交给【${getGeneralName(owner)}】`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 星张让 · 令色
// ═════════════════════════════════════════════════════════════

export function useCaseZhangrangXingLingse(a: {
    state: GameState
    general: GeneralInstance
    targets: GeneralInstance[]
    cardIds: string[]
}): { error: string } | void {
    const { state, general, targets, cardIds } = a
    if (!hasSkill(general, ZHANGRANG_XING_LINGSE)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    const phaseKey = currentPhaseKey(state)
    if (general.zhangrangXingLingsePhaseKey === phaseKey) return { error: '本阶段已发动过【令色】' }
    const target = targets[0]
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    const cid = cardIds[0]
    const removed = cid ? removeHandCard(general, cid) : undefined
    if (!removed) return { error: '请选择一张手牌' }
    const given = removed.card
    target.hand.push(given)
    addLog(state, `【${getGeneralName(general)}】【令色】交给【${getGeneralName(target)}】${cardFullName(given)}`)
    // 随机获得该角色与此牌类型相同的两张牌（手牌 + 装备区）
    const same: Card[] = [
        ...target.hand.filter(c => c.category === given.category),
        ...Object.values(target.equip).filter((c): c is Card => !!c && c.category === given.category),
    ]
    const beforeHp = general.hp
    general.zhangrangXingLingsePhaseKey = phaseKey
    if (same.length >= 2) {
        for (let n = 0; n < 2; n++) {
            const pickIdx = Math.floor(Math.random() * same.length)
            const [picked] = same.splice(pickIdx, 1)
            const hi = target.hand.findIndex(c => c.id === picked.id)
            if (hi >= 0) { target.hand.splice(hi, 1); general.hand.push(picked); continue }
            for (const slot of Object.values(EquipSlot)) {
                if (target.equip[slot]?.id === picked.id) {
                    delete target.equip[slot]
                    general.hand.push(picked)
                    break
                }
            }
        }
        addLog(state, `【${getGeneralName(general)}】【令色】随机获得【${getGeneralName(target)}】两张同类型牌`)
        return
    }
    addLog(state, `【${getGeneralName(general)}】【令色】不足两张，视为【${getGeneralName(target)}】对其使用【杀】`)
    const res = engineDeps().useVirtualSlash(state, target, indexOfGeneral(state, general), { label: '【令色】' })
    if (res && 'error' in res) addLog(state, `【令色】${res.error}`)
    else if (general.hp < beforeHp || !general.alive) general.zhangrangXingLingsePhaseKey = undefined
}

registerSkillUseCase(ZHANGRANG_XING_LINGSE, useCaseZhangrangXingLingse)

// ═════════════════════════════════════════════════════════════
// SP杜预 · 谏国
// ═════════════════════════════════════════════════════════════

registerSkillHandler(DUYU_SP_JIANGUO, (state, general, data) => {
    if (!hasSkill(general, DUYU_SP_JIANGUO)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    const extra = (data.extra ?? {}) as Record<string, unknown>
    const mode = String(extra.jianguoMode ?? extra.mode ?? 'draw')
    if (mode !== 'draw' && mode !== 'discard') return { error: '请选择摸一张牌或弃置一张牌' }
    const target = data.targetIndices?.[0] !== undefined ? state.generals[data.targetIndices[0]] : undefined
    if (!target?.alive) return { error: '请选择一名角色' }
    const phaseKey = currentPhaseKey(state)
    const key = `${phaseKey}:${mode}`
    if ((general.duyuSpJianguoPhaseKeys ?? []).includes(key)) return { error: '本阶段此选项已发动过【谏国】' }
    general.duyuSpJianguoPhaseKeys = [...(general.duyuSpJianguoPhaseKeys ?? []), key]
    if (mode === 'draw') {
        drawToHand(state, target, 1)
        const n = Math.floor(target.hand.length / 2)
        if (n > 0) {
            const discarded = target.hand.splice(0, n)
            discardCardsOf(state, target, discarded)
        }
        addLog(state, `【${getGeneralName(general)}】【谏国】令【${getGeneralName(target)}】摸一张牌并弃置一半手牌（${n}张）`)
    } else {
        if (target.hand.length > 0) {
            const discarded = target.hand.splice(0, 1)
            discardCardsOf(state, target, discarded)
        }
        const n = Math.ceil(target.hand.length / 2)
        drawToHand(state, target, n)
        addLog(state, `【${getGeneralName(general)}】【谏国】令【${getGeneralName(target)}】弃置一张牌并摸${n}张牌`)
    }
})

// ═════════════════════════════════════════════════════════════
// 公孙度 · 安辽
// ═════════════════════════════════════════════════════════════

function allyCount(state: GameState, general: GeneralInstance): number {
    return state.generals.filter(g => g.alive && g.faction === general.faction).length
}

export function useCaseGongsunduAnliao(a: {
    state: GameState
    general: GeneralInstance
    targets: GeneralInstance[]
    cardIds: string[]
}): { error: string } | void {
    const { state, general, targets, cardIds } = a
    if (!hasSkill(general, GONGSUNDU_ANLIAO)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    const turn = state.turnSerial ?? 0
    if (general.gongsunduAnliaoTurn !== turn) {
        general.gongsunduAnliaoTurn = turn
        general.gongsunduAnliaoCount = 0
    }
    const limit = allyCount(state, general)
    if ((general.gongsunduAnliaoCount ?? 0) >= limit) return { error: '本阶段发动次数已达己方角色数' }
    const target = targets[0]
    if (!target?.alive) return { error: '请选择一名角色' }
    const id = cardIds[0]
    if (!id) return { error: '请选择一张牌' }
    const hi = target.hand.findIndex(c => c.id === id)
    let card: Card | undefined
    if (hi >= 0) {
        ;[card] = target.hand.splice(hi, 1)
    } else {
        for (const slot of Object.values(EquipSlot)) {
            if (target.equip[slot]?.id === id) {
                card = target.equip[slot]
                delete target.equip[slot]
                break
            }
        }
    }
    if (!card) return { error: '请选择目标区域里的一张牌' }
    general.gongsunduAnliaoCount = (general.gongsunduAnliaoCount ?? 0) + 1
    discardCardsOf(state, target, [card])
    drawToHand(state, target, 1)
    addLog(state, `【${getGeneralName(general)}】【安辽】重铸【${getGeneralName(target)}】的${cardFullName(card)}`)
}

registerSkillUseCase(GONGSUNDU_ANLIAO, useCaseGongsunduAnliao)

// ═════════════════════════════════════════════════════════════
// 刘永 · 诛佞
// ═════════════════════════════════════════════════════════════

registerSkillHandler(LIUYONG_ZHUNING, (state, general, data) => {
    if (!hasSkill(general, LIUYONG_ZHUNING)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    const phaseKey = currentPhaseKey(state)
    const used = general.liuyongZhuningPhaseKeys ?? []
    if (used.includes(phaseKey)) return { error: '本阶段发动【诛佞】次数已用完' }
    const target = data.targetIndices?.[0] !== undefined ? state.generals[data.targetIndices[0]] : undefined
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    const ids = data.cardIds ?? []
    if (ids.length === 0) return { error: '请至少交给其一张手牌' }
    const toGive = ids.map(id => general.hand.find(c => c.id === id)).filter((c): c is Card => !!c)
    if (toGive.length !== ids.length) return { error: '选择的牌不在手牌中' }
    for (const c of toGive) {
        general.hand.splice(general.hand.findIndex(x => x.id === c.id), 1)
        c.liuyongXi = true
        target.hand.push(c)
    }
    general.liuyongZhuningPhaseKeys = [...used, phaseKey]
    addLog(state, `【${getGeneralName(general)}】【诛佞】交给【${getGeneralName(target)}】${toGive.length}张“隙”牌`)
    const extra = (data.extra ?? {}) as Record<string, unknown>
    const useKind = String(extra.zhuningUse ?? 'slash')
    if (useKind === 'none') return
    const beforeDealt = general.damageDealtThisTurn ?? 0
    let harmTarget = target
    if (data.targetIndices && data.targetIndices[1] !== undefined) {
        const t2 = state.generals[data.targetIndices[1]]
        if (t2?.alive) harmTarget = t2
    }
    if (useKind === 'trick') {
        const trickName = String(extra.zhuningTrick ?? TrickCardName.DUEL)
        const tIdx = indexOfGeneral(state, harmTarget)
        const ok = isDamageTrickName(trickName) ? trickName as TrickCardName : TrickCardName.DUEL
        engineDeps().executeVirtualTrick(state, general, ok, CardSuit.NONE, 1, [tIdx], false)
    } else {
        const res = engineDeps().useVirtualSlash(state, general, indexOfGeneral(state, harmTarget), {
            label: '【诛佞】', noLimit: true, noRange: extra.zhuningNoRange === true,
        })
        if (res && 'error' in res) addLog(state, `【诛佞】${res.error}`)
    }
    if ((general.damageDealtThisTurn ?? 0) <= beforeDealt) {
        const remaining = [...(general.liuyongZhuningPhaseKeys ?? [])]
        const idx = remaining.lastIndexOf(phaseKey)
        if (idx >= 0) remaining.splice(idx, 1)
        general.liuyongZhuningPhaseKeys = remaining
        noteSkillUsesReset(state, general, LIUYONG_ZHUNING)
        addLog(state, `【${getGeneralName(general)}】的【诛佞】未造成伤害，此技能视为未发动过`)
    }
})

// ═════════════════════════════════════════════════════════════
// 薛灵芸 · 暗织（出牌阶段部分）
// ═════════════════════════════════════════════════════════════

const ASK_ANZHI_BLACK_TARGET = 'xuelingyun_anzhi_black_target'

export function performXuelingyunAnzhi(state: GameState, general: GeneralInstance): { error: string } | void {
    const turn = state.turnSerial ?? 0
    if (general.xuelingyunAnzhiDisabledTurn === turn) return { error: '本回合【暗织】已失效' }
    const phaseKey = currentPhaseKey(state)
    if (general.xuelingyunAnzhiPhaseKey === phaseKey) return { error: '本阶段已发动过【暗织】' }
    general.xuelingyunAnzhiPhaseKey = phaseKey
    if (!ensureDeck(state)) return
    const top = state.deck.shift()!
    enterDiscardPile(state, top)
    markCentralCard(state, top)
    addLog(state, `【${getGeneralName(general)}】【暗织】判定：${cardFullName(top)}`)
    if (isRedSuit(top.suit)) {
        general.xuelingyunXialeiCount = 0
        addLog(state, `【${getGeneralName(general)}】【暗织】判定为红色，重置【霞泪】次数`)
        return
    }
    general.xuelingyunAnzhiDisabledTurn = turn
    const active = getActiveGeneral(state)
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, general) && (!active || i !== indexOfGeneral(state, active)))
        .map(({ i }) => i)
    if (cands.length === 0) return
    askChooseTarget(state, general, ASK_ANZHI_BLACK_TARGET, '暗织',
        '选择一名角色（当前回合角色除外），其获得本回合进入弃牌堆的两张牌', cands, {
            xuelingyun_anzhi_owner: indexOfGeneral(state, general),
        })
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_ANZHI_BLACK_TARGET, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, XUELINGYUN_ANZHI)
    const owner = state.generals[ctx.xuelingyun_anzhi_owner ?? -1] ?? general
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    if (!target?.alive) return { error: '请选择一名角色' }
    state.pendingResponseQueue.shift()
    // 取本回合进入中央区的牌（刚判定的黑色牌也在中央区，末尾优先）
    const central = getCentralCards(state)
    const picks: Card[] = []
    for (let i = central.length - 1; i >= 0 && picks.length < 2; i--) {
        const c = central[i]
        if (c.id === '') continue
        picks.push(c)
    }
    for (const c of picks) {
        const di = state.discard.findIndex(x => x.id === c.id)
        if (di >= 0) state.discard.splice(di, 1)
        clearCentralMark(c)
        target.hand.push(c)
    }
    addLog(state, `【${getGeneralName(owner)}】【暗织】令【${getGeneralName(target)}】获得${picks.length}张本回合进入弃牌堆的牌`)
}) as ResponseHandler)

export function useCaseXuelingyunAnzhi(a: {
    state: GameState
    general: GeneralInstance
}): { error: string } | void {
    const { state, general } = a
    if (!hasSkill(general, XUELINGYUN_ANZHI)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    return performXuelingyunAnzhi(state, general)
}

registerSkillUseCase(XUELINGYUN_ANZHI, useCaseXuelingyunAnzhi)

// ═════════════════════════════════════════════════════════════
// 荀勖 · 博洽
// ═════════════════════════════════════════════════════════════

registerSkillHandler(XUNXU_BOQIA, (state, general, data) => {
    if (!hasSkill(general, XUNXU_BOQIA)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    const turn = state.turnSerial ?? 0
    if (general.xunxuBoqiaBannedTurn === turn) return { error: '本回合已不能再发动【博洽】' }
    const extra = (data.extra ?? {}) as Record<string, unknown>
    const name = String(extra.boqiaName ?? extra.declareName ?? BasicCardName.ATTACK)
    const allowedBasic = Object.values(BasicCardName) as string[]
    const ok = allowedBasic.includes(name) || isNonDamageNormalTrickName(name)
    if (!ok) return { error: '只能声明基本牌或非伤害普通锦囊牌' }
    if (general.xunxuBoqiaTurn !== turn) {
        general.xunxuBoqiaTurn = turn
        general.xunxuBoqiaNames = []
    }
    if ((general.xunxuBoqiaNames ?? []).includes(name)) return { error: '本回合已以此牌名发动过【博洽】' }
    const ids = data.cardIds ?? []
    if (ids.length !== 3) return { error: '请选择三张牌' }
    const cards = ids.map(id => general.hand.find(c => c.id === id)).filter((c): c is Card => !!c)
    if (cards.length !== 3 || new Set(ids).size !== 3) return { error: '请选择三张不同的手牌' }
    const allSuitsDifferent = new Set(cards.map(c => c.suit)).size === 3
    const allCategoriesDifferent = new Set(cards.map(c => c.category)).size === 3
    for (const c of cards) general.hand.splice(general.hand.findIndex(x => x.id === c.id), 1)
    const category = categoryOfName(name)
    const vc: Card = {
        id: `xunxu_boqia_${state.log.length}_${cards[0].id}`,
        name: name as BasicCardName | TrickCardName,
        category,
        suit: cards[0].suit,
        value: cards[0].value,
        virtual: true,
    }
    if (category === CardCategory.TRICK) vc.trickType = trickTypeOfName(name)
    general.hand.push(vc)
    const vIdx = general.hand.length - 1
    const targets = (data.targetIndices ?? []).map(i => state.generals[i]).filter(g => g?.alive)
    const res = engineDeps().dispatchCardUse(state, general, vc, vIdx, targets)
    if (res && 'error' in res) {
        const vi = general.hand.findIndex(c => c.id === vc.id)
        if (vi >= 0) general.hand.splice(vi, 1)
        general.hand.push(...cards)
        return res
    }
    const vi = general.hand.findIndex(c => c.id === vc.id)
    if (vi >= 0) general.hand.splice(vi, 1)
    discardCardsOf(state, general, cards)
    general.xunxuBoqiaNames = [...(general.xunxuBoqiaNames ?? []), name]
    addLog(state, `【${getGeneralName(general)}】【博洽】将三张牌当作【${name}】使用`)
    if (allSuitsDifferent || allCategoriesDifferent) {
        const chosenIdx = data.targetIndices && data.targetIndices.length > 1
            ? data.targetIndices[data.targetIndices.length - 1]
            : indexOfGeneral(state, general)
        const target = state.generals[chosenIdx]
        if (target?.alive) {
            while (target.hand.length < target.maxHp) drawToHand(state, target, 1)
            if (target.hand.length > target.maxHp) {
                const over = target.hand.splice(target.maxHp)
                discardCardsOf(state, target, over)
            }
            addLog(state, `【${getGeneralName(general)}】【博洽】令【${getGeneralName(target)}】将手牌调整至体力上限（${target.maxHp}）`)
        }
    } else {
        general.xunxuBoqiaBannedTurn = turn
        addLog(state, `【${getGeneralName(general)}】的【博洽】三张牌不满足花色或类别均不同，本回合不能再发动`)
    }
})

// ═════════════════════════════════════════════════════════════
// 任婉 · 狷急
// ═════════════════════════════════════════════════════════════

registerSkillHandler(RENWAN_JUANJI, (state, general, data) => {
    if (!hasSkill(general, RENWAN_JUANJI)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    const extra = (data.extra ?? {}) as Record<string, unknown>
    const mode = String(extra.juanjiMode ?? extra.mode ?? '1')
    if (!['1', '2', '3'].includes(mode)) return { error: '请选择一项' }
    const turn = state.turnSerial ?? 0
    const phaseKey = currentPhaseKey(state)
    const resetNeeded = general.renwanJuanjiTurn !== turn || general.renwanJuanjiPhaseKey !== phaseKey
    const used = resetNeeded ? [] : (general.renwanJuanjiUsed ?? [])
    const stackKey = `${phaseKey}:${mode}`
    if (used.includes(stackKey)) return { error: '本阶段此项已发动过【狷急】' }
    const x = (resetNeeded ? 0 : (general.renwanJuanjiCount ?? 0)) + 1
    const targets = (data.targetIndices ?? []).map(i => state.generals[i]).filter(g => g?.alive)
    if (mode === '1') {
        const target = targets[0]
        if (!target || target === general) return { error: '请选择一名其他角色' }
        recoverHp(state, general, x)
        recoverHp(state, target, x)
        dealDamage(state, general, general, x, undefined, { fromSkill: 'renwan_juanji' } as any)
        dealDamage(state, general, target, x, undefined, { fromSkill: 'renwan_juanji' } as any)
        addLog(state, `【${getGeneralName(general)}】【狷急】与【${getGeneralName(target)}】各回复${x}点体力，然后各受到${x}点伤害`)
    } else if (mode === '2') {
        const victims = othersAlive(state, general).slice(0, x)
        for (const v of victims) {
            if (v.hand.length > 0) {
                const removed = v.hand.splice(0, 1)
                discardCardsOf(state, v, removed)
            } else {
                const slot = Object.values(EquipSlot).find(s => v.equip[s])
                if (slot && v.equip[slot]) {
                    const old = v.equip[slot]!
                    delete v.equip[slot]
                    discardCardsOf(state, v, [old])
                }
            }
        }
        flipGeneral(state, general, '狷急')
        addLog(state, `【${getGeneralName(general)}】【狷急】弃置至多${x}名其他角色的牌，然后翻面`)
    } else {
        const drawn = drawToHand(state, general, x)
        const discardN = Math.min(x, general.hand.length)
        if (discardN > 0) {
            const removed = general.hand.splice(0, discardN)
            discardCardsOf(state, general, removed)
        }
        addLog(state, `【${getGeneralName(general)}】【狷急】摸${drawn.length}张牌，然后弃置${discardN}张牌`)
    }
    general.renwanJuanjiTurn = turn
    general.renwanJuanjiPhaseKey = phaseKey
    general.renwanJuanjiCount = x
    general.renwanJuanjiUsed = [...used, stackKey]
})

// ═════════════════════════════════════════════════════════════
// SP薛灵芸 · 巧织
// ═════════════════════════════════════════════════════════════

const XUELINGYUN_SP_QIAOZHI = 'xuelingyun_sp_qiaozhi'
const ASK_QIAOZHI_PICK = 'xuelingyun_sp_qiaozhi_pick'

function xuelingyunSpOwnsCard(general: GeneralInstance, id: string | undefined): boolean {
    if (!id) return false
    if (general.hand.some(c => c.id === id)) return true
    if (Object.values(general.equip).some(c => c?.id === id)) return true
    return (general.judgeZone ?? []).some(c => c.id === id)
}

export function useCaseXuelingyunSpQiaozhi(a: {
    state: GameState
    general: GeneralInstance
    cardIds: string[]
    extra?: Record<string, unknown>
}): { error: string } | void {
    const { state, general, cardIds, extra } = a
    if (!hasSkill(general, XUELINGYUN_SP_QIAOZHI)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if (xuelingyunSpOwnsCard(general, general.xuelingyunSpQiaozhiGainedId)) {
        return { error: '【巧织】已失效，直到你失去以此法获得的牌' }
    }
    const id = cardIds[0] ?? String(extra?.qiaozhiDiscardCardId ?? '')
    if (!id) return { error: '请选择一张牌弃置' }
    let removed: Card | undefined
    const hi = general.hand.findIndex(c => c.id === id)
    if (hi >= 0) {
        ;[removed] = general.hand.splice(hi, 1)
    } else {
        const slot = Object.values(EquipSlot).find(s => general.equip[s]?.id === id)
        if (slot) {
            removed = general.equip[slot]!
            delete general.equip[slot]
        } else {
            const ji = (general.judgeZone ?? []).findIndex(c => c.id === id)
            if (ji >= 0) removed = general.judgeZone.splice(ji, 1)[0]
        }
    }
    if (!removed) return { error: '请选择一张区域里的牌弃置' }
    discardCardsOf(state, general, [removed])
    addLog(state, `【${getGeneralName(general)}】【巧织】弃置${cardFullName(removed)}`)

    if (state.deck.length === 0) ensureDeck(state)
    let top: Card[] = state.deck.slice(0, 2)
    if (top.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【巧织】牌堆无牌可亮出`)
        return
    }
    if (top.length === 1) {
        top = state.deck.splice(0, 1)
        general.hand.push(top[0])
        general.xuelingyunSpQiaozhiGainedId = top[0].id
        addLog(state, `【${getGeneralName(general)}】【巧织】亮出牌堆顶1张牌并获得${cardFullName(top[0])}`)
        return
    }
    askPickCard(state, general, ASK_QIAOZHI_PICK, '巧织',
        `亮出牌堆顶${top.map(cardFullName).join('、')}，选择获得其中一张`,
        {
            count: 1,
            mode: 'xuelingyun_sp_qiaozhi',
            candidateCardIds: top.map(c => c.id),
            extra: {
                xuelingyun_sp_qiaozhi_owner: indexOfGeneral(state, general),
                xuelingyun_sp_qiaozhi_top_ids: top.map(c => c.id),
            },
            immediate: true,
        })
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_QIAOZHI_PICK, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, XUELINGYUN_SP_QIAOZHI)
    const owner = state.generals[ctx.xuelingyun_sp_qiaozhi_owner ?? -1] ?? general
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : [])
    const pickId = ids[0]
    const topIds = ctx.xuelingyun_sp_qiaozhi_top_ids ?? []
    if (!pickId || !topIds.includes(pickId)) return { error: '请从亮出的牌中选择一张' }
    state.pendingResponseQueue.shift()
    if (!owner?.alive) return
    const picked: Card[] = []
    const rest: Card[] = []
    for (const id of topIds) {
        const idx = state.deck.findIndex(c => c.id === id)
        if (idx < 0) continue
        const [card] = state.deck.splice(idx, 1)
        if (id === pickId) picked.push(card)
        else rest.push(card)
    }
    for (const card of picked) owner.hand.push(card)
    for (const card of rest.reverse()) state.deck.unshift(card)
    if (picked.length > 0) {
        owner.xuelingyunSpQiaozhiGainedId = picked[0].id
        addLog(state, `【${getGeneralName(owner)}】【巧织】获得${cardFullName(picked[0])}，此技能失效直到失去此牌`)
    }
}) as ResponseHandler)
registerSkillUseCase(XUELINGYUN_SP_QIAOZHI, useCaseXuelingyunSpQiaozhi)