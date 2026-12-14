/**
 * 动效静默检测：让「下一步什么时候走」由动画是否播完决定，而不是固定干等。
 *
 * 原来的做法是按事件类型猜一个固定停顿时长（出牌 1300ms、技能 1150ms…），
 * 动画早就播完了还在等；反过来某台机器动画慢一点，又会被截断。
 * 这里改成问浏览器：还有没有在跑的动画？
 *
 * 两个来源都算：
 * 1. 走 `track.play()` 的 WAAPI 动画（自己计数，最准）；
 * 2. `document.getAnimations()` 里的 CSS 动画/过渡（牌面翻转、文字淡出这类）。
 *
 * 只靠前者会漏掉纯 CSS 动效——那类动画被 300ms 的新节拍截断，看起来就像掉帧。
 */
let pending = 0
let lastActivityAt = 0

function now(): number {
    return typeof performance === 'undefined' ? Date.now() : performance.now()
}

export function noteFxStart(): void {
    pending++
    lastActivityAt = now()
}

export function noteFxEnd(): void {
    pending = Math.max(0, pending - 1)
    lastActivityAt = now()
}

/** 浏览器里还在跑的动画数量；没有 DOM（Node 检查）时恒为 0 */
function runningAnimations(): number {
    if (typeof document === 'undefined' || typeof document.getAnimations !== 'function') return 0
    let count = 0
    for (const anim of document.getAnimations()) {
        if (anim.playState === 'running') count++
    }
    return count
}

export function fxIdle(quietMs: number): boolean {
    if (pending > 0) return false
    if (runningAnimations() > 0) return false
    return now() - lastActivityAt >= quietMs
}

/**
 * 等到动效静默。最多等 `maxMs`，到点无论如何返回——动画卡住不能把对局拖住。
 * 用 rAF 轮询而不是监听事件：CSS 动画的开始/结束没有统一的冒泡事件，
 * 而且一帧以内的偏差本来就不需要更精确。
 */
export function waitFxIdle(quietMs: number, maxMs: number): Promise<void> {
    if (maxMs <= 0 || fxIdle(quietMs)) return Promise.resolve()
    const deadline = now() + maxMs
    return new Promise((resolve) => {
        const tick = (): void => {
            if (fxIdle(quietMs) || now() >= deadline) {
                resolve()
                return
            }
            if (typeof requestAnimationFrame === 'function') requestAnimationFrame(tick)
            else setTimeout(tick, 32)
        }
        tick()
    })
}

/** 检查用：清掉计数 */
export function resetFxIdle(): void {
    pending = 0
    lastActivityAt = 0
}
