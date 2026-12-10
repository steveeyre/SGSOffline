/**
 * 皇甫嵩：焰靖 / 奋钺。
 *
 * 焰靖——准备阶段，指定一名其他角色，造成 1 点火焰伤害，然后跳过本回合下 X 个阶段、
 *   跳过其下回合第 X 个阶段（X 为其体力值）。
 *   「下 X 个阶段」按剩余五个阶段（判定 → 摸牌 → 出牌 → 弃牌 → 结束）逐项跳过，
 *   X 取伤害结算后的体力值，超过 5 按 5 计；自身与目标两笔都由 `yanjingPhaseSkips`
 *   在 turn-manager 的阶段衔接处统一消费。
 *   【差异】跳过判定阶段沿用引擎 `skipJudge` 口径：判定区的延时锦囊不结算、留在原处。
 *
 * 奋钺——转换技，每回合结束时，若本回合皇甫嵩受到过伤害、或有角色受到过属性伤害，
 *   可以阳（摸两张牌）/ 阴（使用一张牌）。发动后切换形态，放弃发动不切换。
 */
import { Card, GameState, GeneralInstance, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { askChooseTarget, askSkill, dealDamage, drawForGeneral } from './damage'
import { askPickCard } from './skill-primitives'
import { hasSkill } from './base'
import {
    FENYUE,
    YANJING,
    othersAlive,
    resolveUseHandCardTarget,
    useHandCard,
} from './generals-shared'

const PHASE_NAMES = ['判定', '摸牌', '出牌', '弃牌', '结束']

/** 准备阶段：询问焰靖；返回 true 表示已挂起询问，调用方应 return */
export function maybeYanjingPrep(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, YANJING)) return false
    const cands = othersAlive(state, general).map((g) => state.generals.indexOf(g))
    if (cands.length === 0) return false
    // 「你可以指定」：先问是否发动。跳过的是自己的阶段（X 取目标伤害后的体力值），
    // 不先问就等于替玩家强付代价——AI 会每回合把自己的摸牌/出牌阶段跳掉。
    askSkill(state, general, YANJING, '焰靖',
        '对一名其他角色造成1点火焰伤害，然后跳过本回合下X个阶段、其下回合第X个阶段（X为其体力值）',
        {
            yanjingCands: cands,
            options: [{ action: 'yanjing', label: '发动【焰靖】' }],
        })
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, YANJING, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'yanjing') return
    const cands = ((ctx as any).yanjingCands as number[] | undefined) ?? []
    if (cands.length === 0) return
    askChooseTarget(state, general, `${YANJING}_target`, '焰靖',
        '对一名其他角色造成1点火焰伤害，然后跳过本回合下X个阶段、其下回合第X个阶段（X为其体力值）', cands)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${YANJING}_target`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cands = ((ctx as any).candidateIndices as number[] | undefined) ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的其他角色' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    addLog(state, `【${getGeneralName(general)}】发动【焰靖】，对【${getGeneralName(target)}】造成1点火焰伤害`)
    dealDamage(state, general, target, 1, undefined, { nature: 'fire' })
    const x = Math.max(0, Math.min(5, target.hp))
    general.yanjingSelfSkip = x
    general.yanjingSelfSkipTurn = state.turnSerial ?? 0
    if (x > 0 && target.alive) {
        target.yanjingSkipAt = x
        target.yanjingSkipSetTurn = state.turnSerial ?? 0
        addLog(state, `【${getGeneralName(general)}】【焰靖】跳过本回合下${x}个阶段；【${getGeneralName(target)}】下回合跳过第${x}个阶段（${PHASE_NAMES[x - 1]}）`)
    } else {
        addLog(state, `【${getGeneralName(general)}】【焰靖】X为0，不跳过任何阶段`)
    }
}) as ResponseHandler)

/**
 * 焰靖的阶段跳过：由 turn-manager 的 `continueTurnFromJudge` 统一调用一次。
 * 目标那笔只在「设定之后的下一次回合」生效，自身那笔只在本回合生效。
 */
export function yanjingPhaseSkips(
    state: GameState,
    general: GeneralInstance,
): { judge: boolean; draw: boolean; action: boolean } {
    const out = { judge: false, draw: false, action: false }
    if (general.yanjingSkipAt !== undefined && general.yanjingSkipSetTurn !== undefined
        && (state.turnSerial ?? 0) > general.yanjingSkipSetTurn) {
        const at = general.yanjingSkipAt
        general.yanjingSkipAt = undefined
        general.yanjingSkipSetTurn = undefined
        if (at >= 1) out.judge = true
        if (at >= 2) out.draw = true
        if (at >= 3) out.action = true
        if (at >= 4) general.skipDiscardPhase = true
        if (at >= 5) general.skipEndPhaseThisTurn = true
        addLog(state, `【${getGeneralName(general)}】【焰靖】下回合跳过第${at}个阶段（${PHASE_NAMES[at - 1]}）`)
    }
    if (general.yanjingSelfSkipTurn === state.turnSerial && (general.yanjingSelfSkip ?? 0) > 0) {
        const n = general.yanjingSelfSkip!
        general.yanjingSelfSkip = 0
        general.yanjingSelfSkipTurn = undefined
        if (n >= 1) out.judge = true
        if (n >= 2) out.draw = true
        if (n >= 3) out.action = true
        if (n >= 4) general.skipDiscardPhase = true
        if (n >= 5) general.skipEndPhaseThisTurn = true
        addLog(state, `【${getGeneralName(general)}】【焰靖】跳过本回合下${n}个阶段`)
    }
    return out
}

/** 每回合结束时（runEndPhaseSkills 开头调用） */
export function maybeFenyueTurnEnd(state: GameState): void {
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, FENYUE)) continue
        if (g.fenyueAskedTurn === state.turnSerial) continue
        const tookDamage = (g.damageTakenThisTurn ?? 0) > 0
        const elemental = state.elementalDamageTurn === state.turnSerial
        if (!tookDamage && !elemental) continue
        const yang = g.fenyueYang !== false
        if (!yang && g.hand.length === 0) continue
        const what = tookDamage && elemental ? '本回合你受到过伤害，且场上有角色受到过属性伤害'
            : tookDamage ? '本回合你受到过伤害' : '本回合有角色受到过属性伤害'
        g.fenyueAskedTurn = state.turnSerial
        askSkill(state, g, FENYUE, '奋钺',
            `（${yang ? '阳' : '阴'}）${what}：${yang ? '摸两张牌' : '使用一张牌'}？`,
            {
                fenyueForm: yang ? 'yang' : 'yin',
                options: [{ action: 'fenyue', label: yang ? '摸两张牌' : '使用一张牌' }],
            },
            false)
        addLog(state, `【${getGeneralName(g)}】可发动【奋钺】（${yang ? '阳' : '阴'}）`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, FENYUE, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'fenyue') return
    const yang = (ctx as any).fenyueForm === 'yang'
    if (yang) {
        const drawn = drawForGeneral(state, general, 2)
        general.hand.push(...drawn)
        general.fenyueYang = false
        addLog(state, `【${getGeneralName(general)}】【奋钺】（阳）摸${drawn.length}张牌，转为阴`)
        return
    }
    if (general.hand.length === 0) return
    askPickCard(state, general, `${FENYUE}_pick`, '奋钺', '选择一张手牌使用', {
        count: 1,
        mode: 'use',
        candidateCardIds: general.hand.map((c) => c.id),
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${FENYUE}_pick`, ((state, general, pending, data) => {
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    if (ids.length !== 1) return { error: '请选择一张手牌' }
    const card = general.hand.find((c) => c.id === ids[0])
    if (!card) return { error: '手牌中没有这张牌' }
    state.pendingResponseQueue.shift()
    general.fenyueYang = true
    addLog(state, `【${getGeneralName(general)}】【奋钺】（阴）使用${cardFullName(card)}，转为阳`)
    useHandCard(state, general, card, FENYUE, '奋钺')
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${FENYUE}_target`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cands = ((ctx as any).candidateIndices as number[] | undefined) ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择合法目标' }
    state.pendingResponseQueue.shift()
    resolveUseHandCardTarget(state, general, ctx as Record<string, unknown>, idx)
}) as ResponseHandler)

/** 供界面 / 检查引用：当前形态名 */
export function fenyueForm(general: GeneralInstance): string {
    return general.fenyueYang === false ? '阴' : '阳'
}

/** 未被引用的占位导出（TurnPhase / Card 仅用于类型收敛） */
export type HuangfusongSkillCard = Card
export const YANJING_TURN_PHASE = TurnPhase.TURN_START
