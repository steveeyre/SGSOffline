/**
 * 乱斗池第四十三批（2026-12-18）：神庞统（鸾锁 / 凤燎 / 鹍浴）、乐就（催进）。
 *
 * 文本以 generals.ts 为准。
 */
import {
    BasicCardName,
    Card,
    CardCategory,
    CardSuit,
    GameState,
    GeneralInstance,
    PendingResponse,
    ResponseType,
    TrickCardName,
    TrickType,
} from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName, isSlashName } from '../card-utils'
import { randomInt } from '../rng'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { pendingCtx } from '../pending-context'
import { registerCardUseInterceptHook } from './card-use-intercept'
import { registerDamageModifyHook } from './damage-modify-hooks'
import { registerDamagePreventedHook } from './damage-prevented-hooks'
import { registerNegateCanceledHook, registerSlashDodgedHook } from '../rule-hooks'
import { engineDeps } from './generals-shared'
import { dealDamage, drawForGeneral, virtualCardRegistry } from './damage'
import {
    detachCardFromHandOrEquip,
    discardCardsOf,
    hasSkill,
    indexOfGeneral,
    luansuoCardAsIronChain,
} from './base'

const PANGTONG_LUANSUO = 'pangtong_shen_luansuo'
const PANGTONG_FENGLIAO = 'pangtong_shen_fengliao'
const PANGTONG_KUNYU = 'pangtong_shen_kunyu'
const LEJIU_CUIJIN = 'lejiu_cuijin'
const ASK_LEJIU_CUIJIN_PICK = 'lejiu_cuijin_pick'

function handAndEquipCards(g: GeneralInstance): Card[] {
    return [...g.hand, ...Object.values(g.equip).filter((c): c is Card => !!c)]
}

// ═════════════════════════════════════════════════════════════
// 神庞统
// ═════════════════════════════════════════════════════════════

/** 鸾锁：回合开始时记录本回合生效，并给弃牌堆做基线快照 */
export function maybePangtongShenLuansuoTurnStart(state: GameState, general: GeneralInstance): void {
    if (!general?.alive || !hasSkill(general, PANGTONG_LUANSUO)) return
    const turn = state.turnSerial ?? 0
    general.luanSuoActiveTurn = turn
    general.luanSuoDiscardSeen = state.discard.map(c => c.id)
    general.luanSuoReleasedSuits = []
    addLog(state, `【${getGeneralName(general)}】发动【鸾锁】：本回合所有角色不能弃置手牌，手牌视为【铁索连环】`)
}

/** 凤燎：使用牌指定唯一目标后，阳令其摸一张 / 阴造成1点火焰伤害（转换技） */
export function maybePangtongShenFengliao(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    if (!user?.alive || !hasSkill(user, PANGTONG_FENGLIAO)) return
    if (card.category === CardCategory.EQUIPMENT) return
    if (targets.length !== 1) return
    const target = targets[0]
    if (!target?.alive) return
    const yang = user.pangtongShenFengliaoYang !== false
    user.pangtongShenFengliaoYang = !yang
    if (yang) {
        const drawn = drawForGeneral(state, target, 1)
        target.hand.push(...drawn)
        addLog(state, `【${getGeneralName(user)}】【凤燎】阳：令【${getGeneralName(target)}】摸一张牌`)
    } else {
        addLog(state, `【${getGeneralName(user)}】【凤燎】阴：对【${getGeneralName(target)}】造成1点火焰伤害`)
        dealDamage(state, user, target, 1, undefined, { nature: 'fire' })
    }
}

function isFireDamageCard(c: Card): boolean {
    if (String(c.name) === String(TrickCardName.FIRE_ATTACK)) return true
    if (String(c.name) === String(BasicCardName.FIRE_SLASH)) return true
    if (String(c.name) === String(BasicCardName.ATTACK) && c.nature === 'fire') return true
    return false
}

/** 鹍浴②：濒死求桃结束仍未脱离濒死 → 移出一张火属性伤害牌，体力调整至1；返回是否已救回 */
export function resolvePangtongShenKunyu(state: GameState, general: GeneralInstance): boolean {
    if (!general?.alive || general.hp > 0) return false
    if (!hasSkill(general, PANGTONG_KUNYU)) return false
    const pool: Array<{ zone: 'deck' | 'discard'; card: Card }> = []
    for (const c of state.deck) if (isFireDamageCard(c)) pool.push({ zone: 'deck', card: c })
    for (const c of state.discard) if (isFireDamageCard(c)) pool.push({ zone: 'discard', card: c })
    if (pool.length > 0) {
        const pick = pool[randomInt(pool.length)]
        const arr = pick.zone === 'deck' ? state.deck : state.discard
        const i = arr.findIndex(c => c.id === pick.card.id)
        if (i >= 0) arr.splice(i, 1)
        addLog(state, `【${getGeneralName(general)}】【鹍浴】将${cardFullName(pick.card)}永久移出游戏，体力值调整至1点`)
    } else {
        addLog(state, `【${getGeneralName(general)}】【鹍浴】将体力值调整至1点`)
    }
    general.maxHp = 1
    general.hp = 1
    return true
}

// 鸾锁②：手牌视为【铁索连环】——拦截用牌并转为虚拟【铁索连环】 / 重铸
registerCardUseInterceptHook((state, user, card, cardIdx, targets, extra) => {
    if (cardIdx < 0 || user.hand[cardIdx]?.id !== card.id) return false
    if (!luansuoCardAsIronChain(state, card)) return false
    if (String(card.name) === String(TrickCardName.IRON_CHAIN)) return false

    if (extra?.recast === true) {
        user.hand.splice(cardIdx, 1)
        discardCardsOf(state, user, [card])
        const drawn = drawForGeneral(state, user, 1)
        user.hand.push(...drawn)
        addLog(state, `【鸾锁】将${cardFullName(card)}视为【铁索连环】重铸，摸一张牌`)
        return true
    }

    user.hand.splice(cardIdx, 1)
    discardCardsOf(state, user, [card])
    const vc: Card = {
        ...card,
        id: `luansuo_${card.id}`,
        name: TrickCardName.IRON_CHAIN,
        category: CardCategory.TRICK,
        trickType: TrickType.INSTANT,
        virtual: true,
    }
    virtualCardRegistry.set(vc.id, vc)
    const ironTargets = targets && targets.length > 0
        ? targets.filter(t => !!t?.alive)
        : state.generals.filter(g => g.alive)
    const res = engineDeps().dispatchCardUse(state, user, vc, -1, ironTargets)
    if (res && 'error' in res) addLog(state, `【${getGeneralName(user)}】${res.error}`)
    return true
})

// ═════════════════════════════════════════════════════════════
// 乐就：催进
// ═════════════════════════════════════════════════════════════

function isCuijinCard(card: Card): boolean {
    if (isSlashName(String(card.name))) return true
    return String(card.name) === String(TrickCardName.DUEL)
}

function cuijinMarksOf(owner: GeneralInstance) {
    return owner.lejiuCuijinMarks ?? []
}

function ensureCuijinMark(owner: GeneralInstance, cardId: string, userIndex: number, targetIndices: number[]): void {
    const marks = [...cuijinMarksOf(owner)]
    if (marks.some(m => m.cardId === cardId)) return
    marks.push({ cardId, userIndex, targetIndices: [...targetIndices], penalized: [] })
    owner.lejiuCuijinMarks = marks.slice(-30)
}

function resumeCuijinCard(state: GameState, ctx: ReturnType<typeof pendingCtx>, boosted: boolean): void {
    const owner = state.generals[Number(ctx.lejiu_cuijin_ownerIndex ?? -1)]
    const userIndex = Number(ctx.lejiu_cuijin_userIndex ?? -1)
    const user = state.generals[userIndex]
    const cardId = String(ctx.lejiu_cuijin_cardId ?? '')
    const targetIndices = ctx.lejiu_cuijin_targetIndices ?? []
    if (!user?.alive || !cardId) return
    let card = user.hand.find(c => c.id === cardId) ?? virtualCardRegistry.get(cardId)
    if (!card) {
        const snap = ctx.lejiu_cuijin_card
        if (snap) {
            card = { ...snap }
            virtualCardRegistry.set(card.id, card)
        }
    }
    if (!card) return
    if (boosted && owner?.alive) {
        ensureCuijinMark(owner, cardId, userIndex, targetIndices)
        addLog(state, `【${getGeneralName(owner)}】【催进】令此牌对目标角色造成的伤害+1`)
    }
    const targets = targetIndices
        .map(i => state.generals[i])
        .filter((g): g is GeneralInstance => !!g && g.alive)
    const idx = user.hand.findIndex(c => c.id === cardId)
    const resumeExtra: Record<string, unknown> = { ...(ctx.lejiu_cuijin_extra ?? {}), __lejiuResume: true }
    const dispatch = engineDeps().dispatchCardUse as unknown as (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        cardIdx: number,
        targets: GeneralInstance[],
        extra?: Record<string, unknown>,
    ) => { error: string } | void
    const res = dispatch(state, user, card, idx, targets, resumeExtra)
    if (res && 'error' in res) addLog(state, `【${getGeneralName(user)}】${res.error}`)
}

/** 催进：当乐就或攻击范围内的角色使用【杀】/【决斗】时询问是否弃一张牌加伤 */
registerCardUseInterceptHook((state, user, card, _cardIdx, targets, extra) => {
    if (!isCuijinCard(card)) return false
    if (!user?.alive) return false
    const owner = state.generals.find(g => g.alive && hasSkill(g, LEJIU_CUIJIN)
        && (g === user || getAttackRange(g, user, state.generals).inRange))
    if (!owner) return false
    if (cuijinMarksOf(owner).some(m => m.cardId === card.id)) return false
    const pool = handAndEquipCards(owner).filter(c => !(owner === user && c.id === card.id))
    if (pool.length === 0) return false
    const ownerIdx = indexOfGeneral(state, owner)
    const userIdx = indexOfGeneral(state, user)
    const targetIndices = targets.map(t => indexOfGeneral(state, t)).filter(i => i >= 0)
    const pending: PendingResponse = {
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: LEJIU_CUIJIN,
            skillName: '催进',
            description: '你可以弃置一张牌，令此牌对目标角色造成的伤害 + 1',
            lejiu_cuijin_ownerIndex: ownerIdx,
            lejiu_cuijin_userIndex: userIdx,
            lejiu_cuijin_cardId: card.id,
            lejiu_cuijin_targetIndices: targetIndices,
            lejiu_cuijin_card: { ...card },
            lejiu_cuijin_extra: extra ? { ...extra } : undefined,
        },
    }
    state.pendingResponseQueue.unshift(pending)
    addLog(state, `【${getGeneralName(owner)}】可发动【催进】`)
    return true
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, LEJIU_CUIJIN, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const action = String(data.action ?? '')
    if (action === 'decline' || !general.alive) {
        state.pendingResponseQueue.shift()
        resumeCuijinCard(state, ctx, false)
        return
    }
    const ownerIdx = Number(ctx.lejiu_cuijin_ownerIndex ?? -1)
    const userIdx = Number(ctx.lejiu_cuijin_userIndex ?? -1)
    const cardId = String(ctx.lejiu_cuijin_cardId ?? '')
    const pool = handAndEquipCards(general).filter(c => !(ownerIdx === userIdx && c.id === cardId))
    if (pool.length === 0) {
        state.pendingResponseQueue.shift()
        resumeCuijinCard(state, ctx, false)
        return
    }
    state.pendingResponseQueue.shift()
    const pick: PendingResponse = {
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: ASK_LEJIU_CUIJIN_PICK,
            skillName: '催进',
            description: '弃置一张牌，令此牌对目标角色造成的伤害 + 1',
            count: 1,
            mode: 'discard',
            candidateCardIds: pool.map(c => c.id),
            lejiu_cuijin_ownerIndex: ownerIdx,
            lejiu_cuijin_userIndex: userIdx,
            lejiu_cuijin_cardId: cardId,
            lejiu_cuijin_targetIndices: ctx.lejiu_cuijin_targetIndices ?? [],
            lejiu_cuijin_card: ctx.lejiu_cuijin_card,
            lejiu_cuijin_extra: ctx.lejiu_cuijin_extra,
        },
    }
    state.pendingResponseQueue.unshift(pick)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_LEJIU_CUIJIN_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids: string[] = Array.isArray(data.cardIds) && data.cardIds.length > 0
        ? data.cardIds
        : data.cardId ? [data.cardId] : []
    if (ids.length !== 1) {
        state.pendingResponseQueue.shift()
        resumeCuijinCard(state, ctx, false)
        return
    }
    const cardId = ids[0]
    const ownerIdx = Number(ctx.lejiu_cuijin_ownerIndex ?? -1)
    const userIdx = Number(ctx.lejiu_cuijin_userIndex ?? -1)
    if (ownerIdx === userIdx && cardId === String(ctx.lejiu_cuijin_cardId ?? '')) {
        return { error: '不能弃置正在使用的牌' }
    }
    const inHand = general.hand.some(c => c.id === cardId)
    const inEquip = Object.values(general.equip).some(c => c?.id === cardId)
    if (!inHand && !inEquip) return { error: '请选择你的牌' }
    const detached = detachCardFromHandOrEquip(state, general, cardId)
    if ('error' in detached) return { error: detached.error }
    state.pendingResponseQueue.shift()
    discardCardsOf(state, general, [detached])
    addLog(state, `【${getGeneralName(general)}】【催进】弃置${cardFullName(detached)}`)
    resumeCuijinCard(state, ctx, true)
}) as ResponseHandler)

/** 给催进加伤：此牌对目标角色造成的伤害 +1（每张牌每名目标一次） */
registerDamageModifyHook('amount', 95, (ctx) => {
    const cardId = ctx.damageCardId
    if (!cardId) return 0
    const targetIdx = ctx.state.generals.indexOf(ctx.target)
    for (const owner of ctx.state.generals) {
        if (!owner.alive || !hasSkill(owner, LEJIU_CUIJIN)) continue
        const mark = cuijinMarksOf(owner).find(m => m.cardId === cardId)
        if (!mark) continue
        if (mark.targetIndices.length > 0 && !mark.targetIndices.includes(targetIdx)) continue
        const key = `lejiu_cuijin_dmg_${cardId}_${targetIdx}`
        if (ctx.staticDone.has(key)) continue
        ctx.staticDone.add(key)
        addLog(ctx.state, `【${getGeneralName(owner)}】【催进】此牌对【${getGeneralName(ctx.target)}】造成的伤害+1`)
        return 1
    }
    return 0
})

/** 催进补偿：每名目标限一次，此牌被无效 / 抵消或伤害被防止 → 乐就摸两张，对使用者造成1点伤害 */
/** 此牌被技能/防具无效或抵消时由核心调用 */
export function notifyLejiuCuijinNullified(state: GameState, cardId: string, targetIdx: number): void {
    notifyCuijinPenalty(state, cardId, targetIdx)
}

function notifyCuijinPenalty(state: GameState, cardId: string, targetIdx: number): void {
    if (!cardId || targetIdx < 0) return
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, LEJIU_CUIJIN)) continue
        const mark = cuijinMarksOf(owner).find(m => m.cardId === cardId)
        if (!mark) continue
        if (mark.targetIndices.length > 0 && !mark.targetIndices.includes(targetIdx)) continue
        if (mark.penalized.includes(targetIdx)) continue
        mark.penalized.push(targetIdx)
        const user = state.generals[mark.userIndex]
        const drawn = drawForGeneral(state, owner, 2)
        owner.hand.push(...drawn)
        addLog(state, `【${getGeneralName(owner)}】【催进】此牌被无效或抵消，${getGeneralName(owner)}摸两张牌并对【${user ? getGeneralName(user) : '使用者'}】造成1点伤害`)
        if (user?.alive) dealDamage(state, owner, user, 1)
        return
    }
}

registerSlashDodgedHook((state, _attacker, target, card) => {
    if (!card) return
    notifyCuijinPenalty(state, card.id, indexOfGeneral(state, target))
})

registerDamagePreventedHook((state, _attacker, target, damageCardId) => {
    if (!damageCardId) return
    notifyCuijinPenalty(state, damageCardId, indexOfGeneral(state, target))
})

registerNegateCanceledHook((state, nw) => {
    if (!nw.trickCardId) return
    notifyCuijinPenalty(state, nw.trickCardId, nw.trickTargetIndex)
})
// —— 通过中立钩子挂回核心结算，避免核心文件直连本技能包 ——
import { registerCardNullifiedHook, registerCardTargetedHook } from '../rule-hooks'
import { registerDyingDeathInterceptHook } from './dying-hooks'

registerCardTargetedHook((state, user, card, targets) => {
    maybePangtongShenFengliao(state, user, card, targets)
})
registerCardNullifiedHook((state, cardId, targetIndex) => {
    notifyLejiuCuijinNullified(state, cardId, targetIndex)
})
registerDyingDeathInterceptHook(30, (state, dying) => resolvePangtongShenKunyu(state, dying))
