import type { Card } from 'sgsoffline-shared'
import { CardPickFace, CardPickPanel } from '../../panels/card-pick-panel'

/** 只读展示被“观看”的手牌牌面（不再把牌名塞进提示文字） */
export function WatchHandPanel({ cards, title, hint, tag }: {
    cards: Card[]
    title: string
    hint?: string
    tag?: string
}) {
    if (!cards.length) return null
    return (
        <CardPickPanel title={title} hint={hint}>
            {cards.map((card) => (
                <CardPickFace key={card.id} card={card} tag={tag} readOnly />
            ))}
        </CardPickPanel>
    )
}

/** 嵌在已有多牌面板中的“观看手牌”分组（用于同时展示被观看手牌与手牌区选牌） */
export function WatchHandGroup({ cards, label }: { cards: Card[]; label: string }) {
    if (!cards.length) return null
    return (
        <div className="cardpick-watch-group">
            <div className="cardpick-watch-label">{label}</div>
            <div className="cardpick-watch-cards">
                {cards.map((card) => (
                    <CardPickFace key={card.id} card={card} tag="手牌" readOnly />
                ))}
            </div>
        </div>
    )
}