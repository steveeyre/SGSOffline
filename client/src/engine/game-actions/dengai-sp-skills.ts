/**
 * SP 邓艾（第三十二批，2026-12-16）。6 体力 · 魏 · 男。
 *
 * 军屯（锁定技）：当你一回合失去共至少 X 张牌后（X 为你体力上限与额定摸牌数之差，
 *   X 须为正），你将额定摸牌数调整为 X，体力上限 +1，本回合不能使用牌。
 *   额定摸牌数 = 摸牌阶段摸牌数（未调整过按默认 2 计，调整后持久保留到下一回合）。
 *
 * 口径：
 *   - 失去牌只计手牌与装备区（判定区不计）；自己打出 / 使用的牌离区也计入。
 *   - 累计按回合号刷新，本回合至多触发一次；触发后当前体力不变，只加体力上限。
 *   - 未决口径（见 CHANGELOG F-504）：新摸牌数按文本示例取 X（上限 − 旧摸牌数）；
 *     若设计为玩家自选档位，在触发处换成数值询问即可，阈值 / 封牌逻辑不变。
 */
import { GameState, GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { cardAreaIds } from './responses/shared'

export const JUNTUN = 'dengai_sp_juntun'

/** 军屯基线：上一次结算时各角色手牌 + 装备区的牌 id 集合 */
const juntunBaseline = new WeakMap<GameState, Map<number, Set<string>>>()

/** 额定摸牌数：未调整过按 2 计 */
export function juntunBaseDraw(general: GeneralInstance): number {
    return general.juntunDrawCount ?? 2
}

/** 军屯阈值 X = 体力上限 − 额定摸牌数（X 须为正，否则不触发） */
export function juntunThreshold(general: GeneralInstance): number {
    return general.maxHp - juntunBaseDraw(general)
}

/** 军屯的「本回合不能使用牌」是否仍在生效 */
export function juntunBlocks(state: GameState, general: GeneralInstance): boolean {
    return general.juntunBlockedTurn !== undefined && general.juntunBlockedTurn === state.turnSerial
}

export function initDengaiSpSkills(_deps?: unknown): void {
    // 本包无需注入依赖
}

/**
 * 军屯：每次牌区结算后比对快照，累计本回合失去的手牌 / 装备牌；达到阈值即触发一次。
 * 由 `syncCardState`（skill-core）在牌区变化后调用。
 */
export function maybeJuntun(state: GameState): void {
    const needed = state.generals.some(g => g.alive && hasSkill(g, JUNTUN))
    if (!needed) {
        juntunBaseline.delete(state)
        return
    }
    const turn = state.turnSerial ?? 0
    const cur = new Map<number, Set<string>>()
    state.generals.forEach((g, i) => cur.set(i, cardAreaIds(g)))
    const prev = juntunBaseline.get(state)
    juntunBaseline.set(state, cur)
    if (!prev) return

    state.generals.forEach((g, i) => {
        if (!g.alive || !hasSkill(g, JUNTUN)) return
        let before = prev.get(i)
        const after = cur.get(i)
        if (!after) return

        // 回合号变化：重置本回合累计，本轮不再与上一回合的快照做差集
        if (g.juntunTurn !== undefined && g.juntunTurn !== turn) {
            g.juntunLostCount = 0
            g.juntunTriggeredTurn = undefined
            before = undefined
        }
        g.juntunTurn = turn
        if (before) {
            const lostDelta = [...before].filter(id => !after.has(id)).length
            if (lostDelta > 0) g.juntunLostCount = (g.juntunLostCount ?? 0) + lostDelta
        }

        if (g.juntunTriggeredTurn === turn) return
        const x = juntunThreshold(g)
        if (x <= 0) return
        if ((g.juntunLostCount ?? 0) < x) return

        g.juntunTriggeredTurn = turn
        g.juntunDrawCount = x
        g.maxHp += 1
        g.juntunBlockedTurn = turn
        addLog(state, `【${getGeneralName(g)}】【军屯】本回合已失去 ${g.juntunLostCount} 张牌，额定摸牌数调整为 ${x}，体力上限 +1，本回合不能使用牌`)
    })
}
