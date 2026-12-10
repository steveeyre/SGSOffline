/**
 * 技能实现：徐母（嚣獚 / 舌耕，派生技 ☆挑衅 / ☆严教）。
 *
 * 口径与差异（与 generals.ts 的文本一一对应）：
 *
 * 嚣獚：出牌阶段限一次，或徐母造成伤害后，可对一名「手牌数 > 体力值」的其他角色发动挑衅。
 *   挑衅直接复用引擎已有的 `SKILL_TIAOXIN_RESPONSE` 询问（目标出【杀】或令徐母弃其一张牌）。
 *   【差异】文本「若其因此使用【杀】，你下一次严教额外亮出一张牌」——响应端没有回传给发起者的通道，
 *   因此落成「发动嚣獚即令下一次严教多亮 1 张」（`xumuRevealExtra`），结算时才清零。
 *
 * 舌耕：受到伤害后，可对除伤害来源外的一名其他角色发动严教；若因此获得的牌更多，
 *   下一次挑衅额外弃一张（`xumuTiaoxinDiscard`，由嚣獚结算时读取）。
 *
 * 严教（`xumu_yanjiao`，出牌阶段限一次）：选一名其他角色，亮出牌堆顶若干张（4 + 嚣獚加的额外数），
 *   自动按点数和找等分方案，两组牌分给徐母与目标；找不到等分则全部进弃牌堆且徐母本回合手牌上限 -1。
 *   【差异】文本为「令该角色将这些牌分成点数之和相等的两组」——引擎没有「让对手分牌」的交互入口，
 *   这里改成引擎自动等分（有解即分，无解即弃）。
 */
import {
    Card,
    GameState,
    GeneralInstance,
    ResponseType,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getActiveGeneral, getAttackRange } from '../game-state'
import { drawCards } from '../deck'
import { getGeneralName } from '../generals'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { indexOfGeneral, hasSkill } from './base'
import { registerDamageHook } from './damage'

export const XIAOHUANG = 'xumu_xiaohuang'
export const SHEGENG = 'xumu_shegeng'
export const YANJIAO = 'xumu_yanjiao'

interface XumuDeps {
    askChooseTarget: (
        state: GameState,
        general: GeneralInstance,
        skillId: string,
        skillName: string,
        description: string,
        candidateIndices: number[],
        extra?: Record<string, unknown>,
    ) => void
}

let deps: XumuDeps

export function initXumuSkills(injected: XumuDeps): void {
    deps = injected
}

// ═════════════════════════════════════
// 嚣獚
// ═════════════════════════════════════

registerSkillHandler(XIAOHUANG, (state, general) => {
    if (state.turnPhase !== TurnPhase.ACTION || getActiveGeneral(state) !== general) {
        return { error: '只能在你的出牌阶段发动' }
    }
    if (general.xiaohuangTurn === state.turnSerial) return { error: '本回合已经发动过【嚣獚】' }
    const cands = state.generals
        .map((g, i) => (i !== indexOfGeneral(state, general) && g.alive && g.hand.length > g.hp ? i : -1))
        .filter(i => i >= 0)
    if (cands.length === 0) return { error: '没有手牌数大于体力值的其他角色' }
    deps.askChooseTarget(state, general, `${XIAOHUANG}_target`, '嚣獚', '选择发动挑衅的目标', cands)
    return
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${XIAOHUANG}_target`, ((state, general, pending, data) => {
    const ctx = (pending.context ?? {}) as Record<string, unknown>
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0] ?? ctx.targetIndex
    state.pendingResponseQueue.shift()
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!target?.alive) return
    general.xiaohuangTurn = state.turnSerial
    startTiaoxin(state, general, target)
}) as ResponseHandler)

/** 把挑衅的询问塞进响应队列（复用引擎已有的 TIAOXIN 响应端） */
function startTiaoxin(state: GameState, general: GeneralInstance, target: GeneralInstance): void {
    general.xumuRevealExtra = (general.xumuRevealExtra ?? 0) + 1
    // 挑衅的合法性：目标只有在「攻击范围覆盖发起者」时才出得起【杀】，否则只能令发起者弃牌。
    // 原先这里写死 true，远距离目标被问出【杀】→ 用牌阶段判「距离太远」被整条拒掉。
    const canSlash = getAttackRange(target, general, state.generals).inRange
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_TIAOXIN_RESPONSE,
        targetGeneralIndex: state.generals.indexOf(target),
        context: {
            jiangwei_tiaoxin_userIndex: state.generals.indexOf(general),
            jiangwei_tiaoxin_canSlash: canSlash,
            tiaoxinExtraDiscard: general.xumuTiaoxinDiscard ?? 0,
            tiaoxinSkillName: '嚣獚',
        },
    })
    addLog(state, `【${getGeneralName(general)}】【嚣獚】对【${getGeneralName(target)}】发动挑衅`)
}

// ═════════════════════════════════════
// 舌耕
// ═════════════════════════════════════

registerSkillHandler(SHEGENG, (state, general) => {
    if (general.shegengPendingTurn === undefined) return { error: '本回合你未受到伤害' }
    const src = general.shegengSourceIndex
    const cands = state.generals
        .map((g, i) => (g.alive && i !== indexOfGeneral(state, general) && i !== src ? i : -1))
        .filter(i => i >= 0)
    if (cands.length === 0) return { error: '没有可发动严教的目标' }
    deps.askChooseTarget(state, general, `${SHEGENG}_target`, '舌耕', '选择严教的目标', cands)
    return
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${SHEGENG}_target`, ((state, general, pending, data) => {
    const ctx = (pending.context ?? {}) as Record<string, unknown>
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0] ?? ctx.targetIndex
    state.pendingResponseQueue.shift()
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!target?.alive) return
    general.shegengPendingTurn = undefined
    const gained = runYanjiao(state, general, target)
    if (gained > Math.max(1, target.hand.length - gained)) {
        general.xumuTiaoxinDiscard = (general.xumuTiaoxinDiscard ?? 0) + 1
        addLog(state, `【${getGeneralName(general)}】【舌耕】获得的牌更多，下一次挑衅额外弃置一张`)
    }
}) as ResponseHandler)

// ═════════════════════════════════════
// 严教
// ═════════════════════════════════════

registerSkillHandler(YANJIAO, (state, general) => {
    if (state.turnPhase !== TurnPhase.ACTION || getActiveGeneral(state) !== general) {
        return { error: '只能在你的出牌阶段发动' }
    }
    if (general.yanjiaoTurn === state.turnSerial) return { error: '本回合已经发动过【严教】' }
    const cands = state.generals
        .map((g, i) => (i !== indexOfGeneral(state, general) && g.alive ? i : -1))
        .filter(i => i >= 0)
    if (cands.length === 0) return { error: '没有其他角色' }
    deps.askChooseTarget(state, general, `${YANJIAO}_target`, '严教', '选择严教的目标', cands)
    return
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${YANJIAO}_target`, ((state, general, pending, data) => {
    const ctx = (pending.context ?? {}) as Record<string, unknown>
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0] ?? ctx.targetIndex
    state.pendingResponseQueue.shift()
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!target?.alive) return
    general.yanjiaoTurn = state.turnSerial
    runYanjiao(state, general, target)
}) as ResponseHandler)

/** 亮牌 → 等分 → 分配；返回徐母实际拿到的张数 */
function runYanjiao(state: GameState, general: GeneralInstance, target: GeneralInstance): number {
    const extra = general.xumuRevealExtra ?? 0
    general.xumuRevealExtra = 0
    const revealCount = 4 + extra
    const revealed: Card[] = drawCards(state, revealCount).map((c: Card) => ({ ...c }))
    addLog(state, `【${getGeneralName(general)}】【严教】亮出 ${revealed.length} 张牌`)
    const total = revealed.reduce((sum, c) => sum + (c.value ?? 0), 0)
    const subset = findEqualSplit(revealed, total)
    if (!subset) {
        state.discard.push(...revealed)
        general.handLimitPenalty = (general.handLimitPenalty ?? 0) + 1
        addLog(state, `【${getGeneralName(general)}】【严教】无法等分，全部置入弃牌堆，本回合手牌上限 -1`)
        return 0
    }
    const rest = revealed.filter(c => !subset.includes(c))
    general.hand.push(...subset)
    target.hand.push(...rest)
    addLog(state, `【${getGeneralName(general)}】【严教】等分为 ${subset.length} / ${rest.length} 两张，各得一组`)
    return subset.length
}

/** 暴力枚举 2^n 个子集，找和相等的一组；找不到返回 null */
function findEqualSplit(cards: Card[], total: number): Card[] | null {
    if (cards.length === 0 || total % 2 !== 0) return null
    const half = total / 2
    const n = cards.length
    for (let mask = 1; mask < (1 << n) - 1; mask++) {
        let sum = 0
        const picked: Card[] = []
        for (let i = 0; i < n; i++) {
            if (mask & (1 << i)) {
                sum += cards[i].value ?? 0
                picked.push(cards[i])
            }
        }
        if (sum === half) return picked
    }
    return null
}

// ═════════════════════════════════════
// 受伤后：舌耕可发动
// ═════════════════════════════════════

export function maybeShegengAfterDamage(state: GameState, general: GeneralInstance, sourceIndex?: number): void {
    general.shegengPendingTurn = state.turnSerial
    general.shegengSourceIndex = sourceIndex
    addLog(state, `【${getGeneralName(general)}】受到伤害，可发动【舌耕】`)
}

// 徐母以外的人受伤也会经过这个钩子，所以只认「有舌耕且是承受伤害者」的角色
// 注意：damageHooks 的返回值就是「改写后的伤害值」，必须把原值原样返回。
registerDamageHook((state, attacker, target, amount) => {
    if (!target.alive || !hasSkill(target, SHEGENG)) return amount
    maybeShegengAfterDamage(state, target, attacker ? indexOfGeneral(state, attacker) : undefined)
    return amount
})



