/**
 * 统一牌面选择面板：凡是要「从若干张牌里点一张」的询问都浮这块面板，
 * 不再退回文本按钮（过河拆桥 / 顺手牵羊选目标的牌、五谷丰登选牌、观看或挑选他人手牌与装备）。
 *
 * 用 `createPortal` 挂到 `document.body`：底栏行动坞带 `transform` / `backdrop-filter`，
 * 会给 `position: fixed` 的后代生成包含块，原地渲染会被压成行动坞那么大。
 * 面板不加全屏遮罩：下方手牌区与底栏的「确认 / 放弃」仍要看得见、点得到。
 */
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Card } from 'sgsoffline-shared'
import { PlayingCard } from '../display-parts'

export function CardPickPanel({ title, hint, children }: {
    /** 面板标题：这次在选什么 */
    title: string
    /** 标题旁的补充（目标是谁、剩几张之类） */
    hint?: string
    children: ReactNode
}) {
    return createPortal(
        <div className="cardpick-layer">
            <div className="cardpick-panel" role="dialog" aria-label={title}>
                <div className="cardpick-head">
                    <span className="cardpick-title">{title}</span>
                    {hint && <span className="cardpick-hint">{hint}</span>}
                </div>
                <div className="cardpick-grid">{children}</div>
            </div>
        </div>,
        document.body,
    )
}

/** 面板里的一张明置牌：点牌面即选中，下方小字标明部位（手牌 / 武器 / 判定区……） */
export function CardPickFace({ card, tag, selected = false, onClick, onTooltipEnter, onTooltipMove, onTooltipLeave }: {
    card: Card
    tag?: string
    selected?: boolean
    onClick: () => void
    onTooltipEnter?: (e: React.MouseEvent) => void
    onTooltipMove?: (e: React.MouseEvent) => void
    onTooltipLeave?: () => void
}) {
    return (
        <div className={`cardpick-item ${selected ? 'selected' : ''}`} role="button" tabIndex={0}
            aria-pressed={selected}
            onClick={onClick}
            onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onClick()
                }
            }}>
            <PlayingCard card={card} selected={selected}
                onTooltipEnter={onTooltipEnter}
                onTooltipMove={onTooltipMove}
                onTooltipLeave={onTooltipLeave}
            />
            {tag && <span className="cardpick-tag">{tag}</span>}
        </div>
    )
}

/** 面板里的一摞暗置牌（敌方手牌）：张数可见、牌面不可见，点这摞即按规则随机取一张 */
export function CardPickBacks({ count, tag, onClick }: {
    count: number
    tag?: string
    onClick: () => void
}) {
    const shown = Math.max(1, Math.min(count, 5))
    return (
        <div className="cardpick-item" role="button" tabIndex={0} aria-label={tag ?? `手牌 ×${count}`}
            onClick={onClick}
            onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onClick()
                }
            }}>
            <span className="cardpick-back-stack" aria-hidden="true">
                {Array.from({ length: shown }).map((_, i) => <span key={i} className="cardpick-back" />)}
            </span>
            <span className="cardpick-back-count">{tag ?? `手牌 ×${count}`}</span>
        </div>
    )
}