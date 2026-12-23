import { getLocalPace } from '../engine/local-dispatch'
import { getSettings } from '../engine/settings'
import { noteFxEnd, noteFxStart } from './fx-idle'

let reduced: boolean | null = null

function prefersReducedMotion(): boolean {
    if (reduced === null) {
        reduced = typeof window !== 'undefined'
            && typeof window.matchMedia === 'function'
            && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    }
    return reduced
}

/** pace 为 0（瞬时结算）或系统关闭动效时，一律不出动画；特效本身常开，不再有档位开关 */
export function fxEnabled(): boolean {
    return getLocalPace() > 0 && !prefersReducedMotion()
}

/** 精简动效：用户设置里的节流开关（关震屏 / 全屏层 / 墨尘，并发降 1） */
export function fxLite(): boolean {
    return getSettings().fxLite === true
}

/** 特效档位变更事件：canvas 层的氛围粒子等常驻效果据此即时开/关 */
export const FX_LEVEL_EVENT = 'sgsoffline:fxlevel'

/** 把档位写到根元素上：2 = 完整，1 = 精简（纯 CSS 动效可据此降级） */
export function syncFxLevel(): void {
    if (typeof document === 'undefined') return
    document.documentElement.dataset.fx = fxLite() ? '1' : '2'
    window.dispatchEvent(new CustomEvent(FX_LEVEL_EVENT))
}

function scaled(base: number): number {
    return fxEnabled() ? base : 0
}

type PlayOptions = {
    ms: number
    ease?: string
    delay?: number
    fill?: FillMode
}

/** 播放一段 WAAPI 动画并等待结束；被取消或被跳过都不会抛错 */
export async function play(
    el: Element,
    keyframes: Keyframe[] | PropertyIndexedKeyframes,
    opts: PlayOptions,
): Promise<void> {
    const duration = scaled(opts.ms)
    if (duration <= 0) return
    const anim = el.animate(keyframes, {
        duration,
        delay: opts.delay ? scaled(opts.delay) : 0,
        easing: opts.ease,
        fill: opts.fill ?? 'none',
    })
    // 计入「动效未静默」：节拍据此判断要不要再等一拍
    noteFxStart()
    try {
        await anim.finished
    } catch {
        // 元素被移除或动画被取消
    } finally {
        noteFxEnd()
    }
}

export function wait(base: number): Promise<void> {
    const d = scaled(base)
    if (d <= 0) return Promise.resolve()
    noteFxStart()
    return new Promise<void>((resolve) => window.setTimeout(resolve, d)).finally(noteFxEnd)
}
