/**
 * 浮层互斥：任何弹窗 / 弹出面板打开时广播一次，让悬停提示等轻浮层立刻收起，
 * 避免「提示气泡压在确认框 / 点将弹窗上」的层叠打架。
 */
export const OVERLAY_OPEN_EVENT = 'sgsoffline:overlay-open'

export function announceOverlayOpen(): void {
    if (typeof window === 'undefined') return
    window.dispatchEvent(new Event(OVERLAY_OPEN_EVENT))
}