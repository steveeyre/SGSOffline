/**
 * 摸牌事件的钩子（技能实现：雄望 / 倾鼎；第二十八段：寸目 / 展骥）。
 *
 * 用途：
 *  - 在真正摸牌之前调整张数（倾鼎的“多执行一次 / 取消之”）；
 *  - 摸牌结束后记录“这次摸了几张”（雄望统计“摸两张牌”的次数）；
 *  - 决定这次从哪里摸（寸目：从牌堆底摸）；
 *  - 摸牌（含获得牌记账）之后追加一次独立摸牌（展骥）。
 *
 * 挂在 `drawForGeneral` 这一个入口上；不走这个入口的摸牌（个别技能直接
 * 操作 state.deck）不会被统计，属已知边界。
 */
import type { Card, GameState, GeneralInstance } from 'sgsoffline-shared'

export type DrawAmountHook = (state: GameState, general: GeneralInstance, count: number) => number
export type DrawDoneHook = (state: GameState, general: GeneralInstance, count: number) => void
export type DrawGainedHook = (state: GameState, general: GeneralInstance, count: number, drawn: Card[]) => void
export type DrawSourceHook = (state: GameState, general: GeneralInstance) => boolean
export type DrawExtraHook = (state: GameState, general: GeneralInstance, drawn: Card[]) => void

const amountHooks: DrawAmountHook[] = []
const doneHooks: DrawDoneHook[] = []
const gainedHooks: DrawGainedHook[] = []
const sourceHooks: DrawSourceHook[] = []
const extraHooks: DrawExtraHook[] = []

export function registerDrawAmountHook(hook: DrawAmountHook): () => void {
    amountHooks.push(hook)
    return () => {
        const i = amountHooks.indexOf(hook)
        if (i >= 0) amountHooks.splice(i, 1)
    }
}

export function registerDrawDoneHook(hook: DrawDoneHook): () => void {
    doneHooks.push(hook)
    return () => {
        const i = doneHooks.indexOf(hook)
        if (i >= 0) doneHooks.splice(i, 1)
    }
}

/** 摸牌前：按顺序让各技能改写张数 */
export function runDrawAmountHooks(state: GameState, general: GeneralInstance, count: number): number {
    let n = count
    for (const hook of [...amountHooks]) n = hook(state, general, n)
    return Math.max(0, n)
}

/** 摸牌后：记录实际摸到的张数 */
export function runDrawDoneHooks(state: GameState, general: GeneralInstance, count: number): void {
    for (const hook of [...doneHooks]) hook(state, general, count)
}

/**
 * 「获得牌后」钩子（清俭等）：与 `runDrawDoneHooks` 分开一条表，因为 `drawForGeneral` 里
 * 两者之间有「本回合获得牌数累加」，落点顺序不同；用一条表会在累加之前跑。
 */
export function registerDrawGainedHook(hook: DrawGainedHook): () => void {
    gainedHooks.push(hook)
    return () => {
        const i = gainedHooks.indexOf(hook)
        if (i >= 0) gainedHooks.splice(i, 1)
    }
}

export function runDrawGainedHooks(state: GameState, general: GeneralInstance, count: number, drawn: Card[]): void {
    for (const hook of [...gainedHooks]) hook(state, general, count, drawn)
}

/**
 * 摸牌来源钩子（寸目）：任一钩子返回 true 表示这次从牌堆底摸。
 * 单独成表而不并进 `amountHooks`，因为「张数」和「方向」是两个独立语义，
 * 合并会让后来者只能二选一。
 */
export function registerDrawSourceHook(hook: DrawSourceHook): () => void {
    sourceHooks.push(hook)
    return () => {
        const i = sourceHooks.indexOf(hook)
        if (i >= 0) sourceHooks.splice(i, 1)
    }
}

export function runDrawSourceHooks(state: GameState, general: GeneralInstance): boolean {
    for (const hook of [...sourceHooks]) if (hook(state, general)) return true
    return false
}

/**
 * 摸牌后追加钩子（展骥）：在「获得牌计数」之后、泽烈之前跑。
 * 回调里自己做追加摸牌与记账，核心不猜它摸几张。
 */
export function registerDrawExtraHook(hook: DrawExtraHook): () => void {
    extraHooks.push(hook)
    return () => {
        const i = extraHooks.indexOf(hook)
        if (i >= 0) extraHooks.splice(i, 1)
    }
}

export function runDrawExtraHooks(state: GameState, general: GeneralInstance, drawn: Card[]): void {
    for (const hook of [...extraHooks]) hook(state, general, drawn)
}
