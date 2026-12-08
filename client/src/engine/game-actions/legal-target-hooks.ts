/**
 * 目标合法性的技能守卫（空城 / 流转 / 奇才① 这一批）。
 *
 * `legal-actions.ts` 是核心文件，不能直接认武将 id。这里开两张表：
 *
 *  - `target` / `trickTarget`：守卫返回 false 表示「该角色不能被这张牌指定」。
 *    分成两个 stage 是因为两者落点不同：`targetAllowed` 也服务于借刀的双目标校验，
 *    而流转只作用于 `trickTargetAllowed`——把流转塞进 `targetAllowed` 会顺带改掉借刀语义。
 *  - `rangeFree`：返回 true 表示「本回合使用牌不受距离限制」（奇才① 等）。
 *
 * 守卫必须是纯查询：只读状态、不写状态、不弹询问。`legal-actions` 会被候选层与 AI 反复调用。
 */
import type { Card, GameState, GeneralInstance } from 'sgsoffline-shared'

export type LegalTargetStage = 'target' | 'trickTarget'

export type LegalTargetGuard = (
    state: GameState,
    active: GeneralInstance,
    card: Card,
    index: number,
) => boolean

const targetGuards: Record<LegalTargetStage, LegalTargetGuard[]> = {
    target: [],
    trickTarget: [],
}

export function registerLegalTargetGuard(stage: LegalTargetStage, hook: LegalTargetGuard): () => void {
    targetGuards[stage].push(hook)
    return () => {
        const i = targetGuards[stage].indexOf(hook)
        if (i >= 0) targetGuards[stage].splice(i, 1)
    }
}

/** 任一守卫返回 false 即不可指定；没有守卫时放行 */
export function runLegalTargetGuards(
    stage: LegalTargetStage,
    state: GameState,
    active: GeneralInstance,
    card: Card,
    index: number,
): boolean {
    for (const hook of [...targetGuards[stage]]) {
        if (!hook(state, active, card, index)) return false
    }
    return true
}

/** 距离豁免（奇才① 等）：只判「谁在出牌」，不判具体牌——落点是顺手牵羊/兵粮寸断的距离检查 */
export type RangeFreeHook = (state: GameState, active: GeneralInstance, index: number) => boolean

const rangeFreeHooks: RangeFreeHook[] = []

export function registerRangeFreeHook(hook: RangeFreeHook): () => void {
    rangeFreeHooks.push(hook)
    return () => {
        const i = rangeFreeHooks.indexOf(hook)
        if (i >= 0) rangeFreeHooks.splice(i, 1)
    }
}

/** 任一钩子返回 true 即视为无视距离 */
export function runRangeFreeHooks(
    state: GameState,
    active: GeneralInstance,
    index: number,
): boolean {
    for (const hook of [...rangeFreeHooks]) if (hook(state, active, index)) return true
    return false
}
