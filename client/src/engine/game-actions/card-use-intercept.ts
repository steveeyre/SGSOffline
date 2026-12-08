/**
 * 用牌拦截钩子（第十三批：会盟 / 雄望）。
 *
 * `dispatchCardUse` 在极早的位置（任何结算与手牌移除之前）跑一遍本钩子；
 * 返回 true 表示这次用牌已被接管——接管方负责另行续跑（通常是用同一张牌
 * 带 `__huimengResume` 之类的标记重新进入 `dispatchCardUse`）。
 *
 * 放在独立模块里是为了让 card-play 与技能包都能引用，而不互相 import。
 */
import type { Card, GameState, GeneralInstance } from 'sgsoffline-shared'

export type CardUseInterceptHook = (
    state: GameState,
    general: GeneralInstance,
    card: Card,
    cardIdx: number,
    targets: GeneralInstance[],
    extra?: Record<string, unknown>,
) => boolean

const hooks: CardUseInterceptHook[] = []

/**
 * 续跑标记的通用形状：任何技能接管这次用牌后，都是带 `__xxxResume: true` 重新进入 `dispatchCardUse`。
 *
 * 早期各技能只认自己的那个键（`__zuodingResume` / `__fuxiaoResume` / `__huimengResume` …），
 * 于是两个钩子会互相把对方再触发一次：佐定放弃 → 带 `__zuodingResume` 续跑 → 伏枭认为这是「新的一次用牌」
 * 又拦一次 → 放弃 → 带 `__fuxiaoResume` 续跑 → 佐定再拦……步数无限（seed 6573）。
 */
const RESUME_FLAG = /^__[A-Za-z0-9_]+Resume$/

function hasResumeFlag(extra?: Record<string, unknown>): boolean {
    if (!extra) return false
    return Object.keys(extra).some((key) => RESUME_FLAG.test(key) && extra[key] === true)
}

export function registerCardUseInterceptHook(hook: CardUseInterceptHook): () => void {
    hooks.push(hook)
    return () => {
        const i = hooks.indexOf(hook)
        if (i >= 0) hooks.splice(i, 1)
    }
}

/**
 * 依次跑拦截钩子；任一返回 true 即视为已接管。
 *
 * 一次用牌（含它的所有续跑）里，每个钩子最多接管一次：续跑带着 `__xxxResume` 回到这里时，
 * 已经问过的钩子会被跳过（记录在 `state.cardUseInterceptAsked`，按牌 id 区分），
 * 同时没问过的钩子仍能正常询问——比如佐定放弃后伏枭照样可以问。
 * 全新的一次用牌（不带续跑标记）会清空这份记录。
 */
export function runCardUseInterceptHooks(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    cardIdx: number,
    targets: GeneralInstance[],
    extra?: Record<string, unknown>,
): boolean {
    const resuming = hasResumeFlag(extra)
    if (!resuming) state.cardUseInterceptAsked = undefined
    const asked = resuming && state.cardUseInterceptAsked?.cardId === card.id
        ? state.cardUseInterceptAsked.hooks
        : []
    for (let i = 0; i < hooks.length; i++) {
        if (asked.includes(i)) continue
        if (hooks[i](state, general, card, cardIdx, targets, extra)) {
            state.cardUseInterceptAsked = { cardId: card.id, hooks: [...asked, i] }
            return true
        }
    }
    return false
}
