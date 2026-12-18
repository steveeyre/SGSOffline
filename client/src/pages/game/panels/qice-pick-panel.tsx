/**
 * 奇策 / 天妒 / 妙弦 / 并驱 的「选一张普通锦囊」悬浮面板。
 *
 * 原来把十来个锦囊按钮直接塞进行动坞工具行，横排挤爆、前后被截断。
 * 现在复用统一的 `CardPickPanel` 浮层（不遮挡手牌与确认栏），每张锦囊展示
 * 真实牌面插画 + 名称，悬停有牌面说明，点选即回调 action。
 */
import { useState, type MouseEvent as ReactMouseEvent } from 'react'
import { cardImageOf } from '../../../data/cardImages'
import { cardNameOf } from '../../../engine/card-utils'
import { cardTooltipContent } from '../../../components/Tooltip'
import type { CardTooltipContent } from '../dock/context'
import { CardPickPanel } from './card-pick-panel'

export interface QicePickOption {
    action: string
    label: string
}

export interface QicePickTooltipHandlers {
    onEnter: (e: ReactMouseEvent, content: CardTooltipContent) => void
    onMove: (e: ReactMouseEvent) => void
    onLeave: () => void
}

function QiceOptionTile({ action, label, onPick, tooltip }: {
    action: string
    label: string
    onPick: () => void
    tooltip: QicePickTooltipHandlers
}) {
    const [failed, setFailed] = useState(false)
    const art = failed ? undefined : cardImageOf(action)
    return (
        <button type="button" className="cardpick-item qice-option"
            onClick={onPick}
            onMouseEnter={(e) => {
                const c = cardTooltipContent(action)
                if (c) tooltip.onEnter(e, c)
            }}
            onMouseMove={tooltip.onMove}
            onMouseLeave={tooltip.onLeave}>
            <span className="qice-option-face">
                {art
                    ? <img src={art} alt="" loading="lazy" decoding="async" draggable={false}
                        onError={() => setFailed(true)} />
                    : <span className="qice-option-fallback">{cardNameOf(action)}</span>}
            </span>
            <span className="cardpick-tag">{label}</span>
        </button>
    )
}

export function QicePickPanel({ title, hint, options, onPick, tooltip }: {
    title: string
    hint?: string
    options: QicePickOption[]
    onPick: (action: string) => void
    tooltip: QicePickTooltipHandlers
}) {
    return (
        <CardPickPanel title={title} hint={hint}>
            {options.map(({ action, label }) => (
                <QiceOptionTile key={action} action={action} label={label}
                    onPick={() => onPick(action)} tooltip={tooltip} />
            ))}
        </CardPickPanel>
    )
}