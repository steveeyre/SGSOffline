/**
 * 留赞：奋音 / 力激。
 *
 * 奋音——锁定技，留赞的回合内，每种花色的牌本回合第一次进入弃牌堆时摸一张。
 *   引擎没有「牌进入弃牌堆」的统一钩子，判定点取三处：弃置批次钩子、用牌结算钩子、
 *   以及技能自身的弃牌结算（都调 `maybeFenyinDraw`），用 `turnDiscardBaseline` 的增量找
 *   本回合新进弃牌堆的牌，同一花色只结算一次（`fenyinSuits`）。
 *
 * 力激——出牌阶段限 X 次：X = 本回合进入弃牌堆的牌数 / 8 向下取整
 *   （本回合开始时存活角色数小于 5 时改为 / 4）。弃一张牌，对一名其他角色造成 1 点伤害。
 */
import { GameState, GeneralInstance, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { registerCardUsedHook } from './card-used-hooks'
import { registerDiscardBatchHook, currentPhaseKey, discardCardsOf, hasSkill } from './base'
import { askChooseTarget, dealDamage, drawForGeneral } from './damage'
import { askPickCard } from './skill-primitives'
import { FENYIN, LIJI, cardsDiscardedThisTurn, othersAlive } from './generals-shared'

/** 奋音的结算点：扫本回合新进弃牌堆的牌，每种花色只结算一次 */
export function maybeFenyinDraw(state: GameState): void {
    const active = state.generals[state.activeGeneralIndex]
    if (!active?.alive || !hasSkill(active, FENYIN)) return
    if (state.turnPhase === TurnPhase.TURN_START) return
    if (active.fenyinTurn !== state.turnSerial) {
        active.fenyinTurn = state.turnSerial
        active.fenyinSuits = []
    }
    const seen = new Set(active.fenyinSuits ?? [])
    for (const card of cardsDiscardedThisTurn(state)) seen.add(card.suit)
    const known = new Set(active.fenyinSuits ?? [])
    const gained = [...seen].filter((suit) => !known.has(suit)).length
    if (gained === 0) {
        active.fenyinSuits = [...seen]
        return
    }
    active.fenyinSuits = [...seen]
    const drawn = drawForGeneral(state, active, gained)
    active.hand.push(...drawn)
    addLog(state, `【${getGeneralName(active)}】【奋音】本回合新出现${gained}种花色进入弃牌堆，摸${drawn.length}张牌`)
}

registerDiscardBatchHook((state) => { maybeFenyinDraw(state) })
registerCardUsedHook((state) => { maybeFenyinDraw(state) })

registerSkillHandler(LIJI, ((state, general) => {
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    const phaseKey = currentPhaseKey(state)
    if (general.lijiPhaseKey !== phaseKey) {
        general.lijiPhaseKey = phaseKey
        general.lijiCount = 0
    }
    const divisor = (state.aliveCountAtTurnStart ?? 6) < 5 ? 4 : 8
    const limit = Math.floor(cardsDiscardedThisTurn(state).length / divisor)
    if ((general.lijiCount ?? 0) >= limit) {
        return { error: `本阶段【力激】已发动${general.lijiCount ?? 0}次（上限${limit}）` }
    }
    if (general.hand.length === 0) return { error: '你没有手牌' }
    if (othersAlive(state, general).length === 0) return { error: '没有其他角色' }
    askPickCard(state, general, `${LIJI}_pick`, '力激', '弃置一张牌', {
        count: 1,
        mode: 'discard',
        candidateCardIds: general.hand.map((c) => c.id),
        extra: { lijiLimit: limit },
    })
}) as SkillHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${LIJI}_pick`, ((state, general, pending, data) => {
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    if (ids.length !== 1) return { error: '请选择一张牌' }
    const cardIdx = general.hand.findIndex((c) => c.id === ids[0])
    if (cardIdx < 0) return { error: '手牌中没有这张牌' }
    state.pendingResponseQueue.shift()
    const card = general.hand.splice(cardIdx, 1)[0]
    discardCardsOf(state, general, [card])
    general.lijiCount = (general.lijiCount ?? 0) + 1
    const cands = othersAlive(state, general).map((g) => state.generals.indexOf(g))
    if (cands.length === 0) return
    askChooseTarget(state, general, `${LIJI}_target`, '力激', '对一名其他角色造成1点伤害', cands)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${LIJI}_target`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cands = ((ctx as any).candidateIndices as number[] | undefined) ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的其他角色' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive) return
    addLog(state, `【${getGeneralName(general)}】【力激】对【${getGeneralName(target)}】造成1点伤害（本阶段第${general.lijiCount ?? 0}次）`)
    dealDamage(state, general, target, 1)
}) as ResponseHandler)

/** 回合开始时清零留赞的技能记录 */
export function resetFenyinTurn(general: GeneralInstance): void {
    general.fenyinTurn = undefined
    general.fenyinSuits = []
    general.lijiPhaseKey = undefined
    general.lijiCount = 0
}
