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

/** 面板里的一张明置牌：点牌面即选中，下方小字标明部位（手牌 / 武器 / 判定区……）；disabled 时压暗且不响应点击 */
export function CardPickFace({ card, tag, selected = false, disabled = false, readOnly = false, onClick, onTooltipEnter, onTooltipMove, onTooltipLeave }: {
    card: Card
    tag?: string
    selected?: boolean
    /** 不可选（同花色已被占 / 已达选取上限）：压暗、不响应点击与回车 */
    disabled?: boolean
    /** 只读展示（观看手牌）：可看牌面与悬停提示，但不可点选 */
    readOnly?: boolean
    onClick?: () => void
    onTooltipEnter?: (e: React.MouseEvent) => void
    onTooltipMove?: (e: React.MouseEvent) => void
    onTooltipLeave?: () => void
}) {
    const interactive = !disabled && !readOnly
    const activate = () => { if (interactive) onClick?.() }
    return (
        <div className={`cardpick-item ${selected ? 'selected' : ''} ${disabled ? 'disabled' : ''} ${readOnly ? 'read-only' : ''}`}
            role={readOnly ? undefined : 'button'}
            tabIndex={interactive ? 0 : -1}
            aria-pressed={readOnly ? undefined : selected}
            aria-disabled={disabled || readOnly || undefined}
            onClick={readOnly ? undefined : activate}
            onKeyDown={(e) => {
                if (!interactive) return
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    activate()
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

/** 面板里一张背面朝上的暗牌（分敌：展示手牌但看不到牌面）：牌背可点，可多选 */
export function CardPickHiddenFace({ no, tag, selected = false, disabled = false, onClick }: {
    /** 序号（第几张，从 1 起） */
    no: number
    tag?: string
    selected?: boolean
    disabled?: boolean
    onClick: () => void
}) {
    const activate = () => { if (!disabled) onClick() }
    return (
        <div className={`cardpick-item ${selected ? 'selected' : ''} ${disabled ? 'disabled' : ''}`} role="button"
            tabIndex={disabled ? -1 : 0}
            aria-pressed={selected}
            aria-label={`第 ${no} 张${selected ? '（已选）' : ''}`}
            aria-disabled={disabled || undefined}
            onClick={activate}
            onKeyDown={(e) => {
                if (disabled) return
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    activate()
                }
            }}>
            <span className="cardpick-back cardpick-back-single" aria-hidden="true" />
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