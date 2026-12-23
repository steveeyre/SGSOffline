import { useEffect } from 'react'
import { announceOverlayOpen } from './overlay'

/** 页面内的确认请求：替代 window.confirm，风格与纸签弹窗一致 */
export interface ConfirmRequest {
    title: string
    message: string
    confirmLabel?: string
    onConfirm: () => void
}

/**
 * 统一确认弹窗：沿用弃牌堆弹窗的纸签面板 + 取消 / 确定。
 * 原来三处用 window.confirm 系统弹窗，跟页面的水墨面板完全是两张皮；
 * Esc 与点遮罩都算取消（与页面里其它弹窗一致）。
 */
export function ConfirmDialog({ request, onCancel }: { request: ConfirmRequest | null; onCancel: () => void }) {
    useEffect(() => {
        if (!request) return
        announceOverlayOpen()
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return
            e.preventDefault()
            onCancel()
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [request, onCancel])

    if (!request) return null
    return (
        <div className="discard-modal-backdrop" onClick={onCancel}>
            <div className="discard-modal confirm-dialog" role="alertdialog" aria-modal="true"
                aria-label={request.title} onClick={(ev) => ev.stopPropagation()}>
                <div className="discard-modal-header">
                    <span>{request.title}</span>
                </div>
                <div className="confirm-message">{request.message}</div>
                <div className="confirm-actions">
                    <button type="button" className="btn btn-secondary" onClick={onCancel}>取消</button>
                    <button type="button" className="btn btn-primary" onClick={() => {
                        const run = request.onConfirm
                        onCancel()
                        run()
                    }}>{request.confirmLabel ?? '确定'}</button>
                </div>
            </div>
        </div>
    )
}