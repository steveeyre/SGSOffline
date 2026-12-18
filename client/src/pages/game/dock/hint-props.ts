import type { MouseEvent } from 'react'
import type { DockCtx } from './context'

/**
 * 给底栏按钮 / 提示块挂「自绘悬停说明」：与牌面、武将卡共用页面同一个 TooltipBubble，
 * 取代原生 title（系统气泡要等约一秒，样式也和纸本界面不是一套）。
 * 用法：<button {...hintProps(dock, '说明')}>…</button>；text 为空时返回空对象。
 */
export function hintProps(
    dock: Pick<DockCtx, 'tooltipEnter' | 'tooltipMove' | 'tooltipLeave'>,
    text: string | undefined | null,
) {
    if (!text) return {}
    return {
        onMouseEnter: (e: MouseEvent) => dock.tooltipEnter(e, { title: '', items: [{ name: '', desc: text }] }),
        onMouseMove: dock.tooltipMove,
        onMouseLeave: dock.tooltipLeave,
    }
}