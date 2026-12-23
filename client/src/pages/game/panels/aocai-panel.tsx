/**
 * 傲才面板：与观星同款的浮层，展示牌堆顶翻开的牌。
 * 可用的【闪】高亮可选，其余牌压暗仅作展示；玩家选一张出闪或选择不出。
 */
import { useState } from 'react'
import { createPortal } from 'react-dom'
import type { Card } from 'sgsoffline-shared'
import type { PendingContext } from '../../../engine/pending-context'
import { cardNameOf, suitSymbol, valueName } from '../../../engine/card-utils'
import { PlayingCard } from '../display-parts'

export type AocaiPanelProps = {
    ctx: PendingContext
    onChoose: (cardId: string | null) => void
}

export function AocaiPanel({ ctx, onChoose }: AocaiPanelProps) {
    const cards = (ctx.guanxingCards ?? []) as Card[]
    const usableIds = new Set((ctx.zhugeke_aocai_usableIds ?? []) as string[])
    const [selected, setSelected] = useState<string | null>(null)
    const [offset, setOffset] = useState({ x: 0, y: 0 })

    const hasUsable = cards.some(c => usableIds.has(c.id))
    const cardText = (c: Card) => `${suitSymbol(c.suit)}${valueName(c.value)} ${cardNameOf(c.name)}${usableIds.has(c.id) ? '（可作【闪】）' : ''}`

    return createPortal(
        <div className="arrange-overlay">
            <div className="arrange-board"
                style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}>
                <div className="arrange-title"
                    title="按住标题可拖动面板"
                    onMouseDown={(e) => {
                        const startX = e.clientX
                        const startY = e.clientY
                        const base = { ...offset }
                        const onMove = (ev: MouseEvent) => setOffset({
                            x: base.x + ev.clientX - startX,
                            y: base.y + ev.clientY - startY,
                        })
                        const onUp = () => {
                            document.removeEventListener('mousemove', onMove)
                            document.removeEventListener('mouseup', onUp)
                        }
                        document.addEventListener('mousemove', onMove)
                        document.addEventListener('mouseup', onUp)
                    }}>
                    傲才 — 观看牌堆顶 {cards.length} 张牌（按住标题可移动面板）
                </div>
                <div className="arrange-col top" style={{ width: 'min(760px, 86vw)' }}>
                    <div className="arrange-col-head">
                        点击一张可用的【闪】打出{hasUsable ? '' : '（本次没有可用的【闪】）'}
                    </div>
                    <div className="arrange-card-row">
                        {cards.map((c) => {
                            const usable = usableIds.has(c.id)
                            const isSelected = selected === c.id
                            return (
                                <div key={c.id}
                                    className={`arrange-card ${isSelected ? 'selected' : ''}`}
                                    title={`${cardText(c)}${usable ? '' : '（不可用）'}`}
                                    style={{ opacity: usable ? 1 : 0.42 }}>
                                    {usable && (
                                        <div className="arrange-card-face"
                                            onClick={() => setSelected(c.id)}>
                                            <PlayingCard card={c} selected={isSelected} />
                                        </div>
                                    )}
                                    {!usable && (
                                        <div className="arrange-card-face">
                                            <PlayingCard card={c} selected={false} />
                                        </div>
                                    )}
                                </div>
                            )
                        })}
                        {cards.length === 0 && (
                            <div className="arrange-drop-hint">牌堆顶没有牌</div>
                        )}
                    </div>
                </div>
                <div className="arrange-foot">
                    <span className="arrange-hint">
                        {selected ? `已选择：${cardText(cards.find(c => c.id === selected) ?? cards[0])}` : '请选择一张可用的【闪】'}
                    </span>
                    <button className="btn btn-skill" disabled={!selected}
                        onClick={() => {
                            const id = selected
                            setSelected(null)
                            onChoose(id)
                        }}>
                        打出【闪】
                    </button>
                    <button className="btn" onClick={() => {
                        setSelected(null)
                        onChoose(null)
                    }}>
                        不出【闪】
                    </button>
                </div>
            </div>
        </div>,
        document.body,
    )
}