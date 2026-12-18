/**
 * 观星 / 罪论：独立图层排列牌堆顶/底（拖拽排序）。
 *
 * 从 `GamePage` 里整块搬来：原先它和 4 个 `useState`（顶/底两列、拖动中的牌、面板偏移）
 * 一起长在 5000 行的组件里，命名与职责都不显眼。搬出来后自成一个组件，
 * 只对外暴露「排好了 → `onConfirm(top, bottom)`」，状态不再挂在牌桌组件上。
 *
 * 两个历史坑保留在注释里，别顺手改掉：
 * - 浮层必须 `createPortal` 到 `document.body`：面板原本挂在 `.action-btns.action-dock` 里，
 *   而行动坞带 `transform` / `backdrop-filter`，会给 `position: fixed` 的后代生成包含块，
 *   浮层被压成行动坞那么大。
 * - 初始化（把牌全放进「顶」列）用 `setTimeout(…, 0)` 而不是渲染中直接 setState。
 */
import { useState } from 'react'
import { createPortal } from 'react-dom'
import type { Card } from 'sgsoffline-shared'
import type { PendingContext } from '../../../engine/pending-context'
import { cardNameOf, suitSymbol, valueName } from '../../../engine/card-utils'
import { PlayingCard } from '../display-parts'

type Column = 'top' | 'bottom'

export type ArrangePanelProps = {
    /** 询问上下文：`guanxingCards` 是要排的牌，`mode` 区分观星 / 罪论，`*Label` 覆盖列标题 */
    ctx: PendingContext
    onConfirm: (topCardIds: string[], bottomCardIds: string[]) => void
}

export function ArrangePanel({ ctx, onConfirm }: ArrangePanelProps) {
    const allCards = (ctx.guanxingCards ?? []) as Card[]
    const allCardIds = allCards.map((c) => c.id)
    const isQianlong = ctx.mode === 'qianlong'
    const qianlongMax = isQianlong ? Math.max(0, Number(ctx.caomao_qianlong_max ?? 0)) : 0
    // 潜龙默认全部留在牌堆底，由玩家主动把要获得的牌点到左栏；其余排列仍可拖动调整顺序
    const initialTop = () => (isQianlong ? [] : allCardIds)
    const initialBottom = () => (isQianlong ? [...allCardIds] : [])
    const [top, setTop] = useState<string[]>(initialTop)
    const [bottom, setBottom] = useState<string[]>(initialBottom)
    const [dragId, setDragId] = useState<string | null>(null)
    const [offset, setOffset] = useState({ x: 0, y: 0 })

    // 换了一轮询问（或者手上还留着上一轮的旧 ID）时重置，由玩家自己分牌
    const assigned = [...top, ...bottom]
    const hasStaleIds = assigned.length > 0 && !assigned.every((id) => allCardIds.includes(id))
    if (hasStaleIds || (assigned.length === 0 && allCards.length > 0)) {
        setTimeout(() => {
            setTop(initialTop())
            setBottom(initialBottom())
        }, 0)
    }

    const cardText = (id: string): string => {
        const c = allCards.find((x) => x.id === id)
        if (!c) return id
        return `${suitSymbol(c.suit)}${valueName(c.value)} ${cardNameOf(c.name)}`
    }

    const moveCard = (id: string, target: Column, index: number) => {
        const fromIdx = (target === 'top' ? top : bottom).indexOf(id)
        const nextTop = top.filter((x) => x !== id)
        const nextBottom = bottom.filter((x) => x !== id)
        const list = target === 'top' ? nextTop : nextBottom
        let at = index
        if (fromIdx !== -1 && fromIdx < index) at -= 1
        at = Math.max(0, Math.min(at, list.length))
        list.splice(at, 0, id)
        setTop(nextTop)
        setBottom(nextBottom)
    }

    const dropOn = (target: Column) => ({
        onDragOver: (e: React.DragEvent) => e.preventDefault(),
        onDrop: (e: React.DragEvent) => {
            e.preventDefault()
            if (dragId) moveCard(dragId, target, target === 'top' ? top.length : bottom.length)
            setDragId(null)
        },
    })

    const total = top.length + bottom.length
    const allPlaced = total === allCards.length && allCards.length > 0
    const limitOk = !isQianlong || top.length <= qianlongMax
    const canConfirm = allPlaced && limitOk
    const topLabel = (ctx.guanxingTopLabel as string | undefined)
        ?? (isQianlong ? `获得（至多${qianlongMax}张）` : '牌堆顶（先摸到）')
    const bottomLabel = (ctx.guanxingBottomLabel as string | undefined)
        ?? (isQianlong ? '置于牌堆底（可拖动排序）' : '牌堆底')
    const title = ctx.mode === 'zuilun'
        ? '罪论 — 排列观看的牌'
        : isQianlong
            ? '潜龙 — 选择获得的牌并排列牌堆底'
            : '观星 — 排列牌堆顶/底'

    const column = (target: Column, label: string) => {
        const list = target === 'top' ? top : bottom
        const other: Column = target === 'top' ? 'bottom' : 'top'
        const otherLabel = target === 'top' ? '牌堆底' : '牌堆顶'
        return (
            <div className={`arrange-col ${target}`} {...dropOn(target)}>
                <div className="arrange-col-head">{label}</div>
                <div className="arrange-card-row">
                    {list.map((id, idx) => {
                        const c = allCards.find((x) => x.id === id)
                        return (
                            <div key={id} draggable
                                className={`arrange-card ${dragId === id ? 'dragging' : ''}`}
                                title={`${cardText(id)}（拖动排序，点击牌面移到${otherLabel}）`}
                                onDragStart={() => setDragId(id)}
                                onDragEnd={() => setDragId(null)}
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={(e) => {
                                    e.preventDefault()
                                    e.stopPropagation()
                                    if (dragId) moveCard(dragId, target, idx)
                                    setDragId(null)
                                }}>
                                <span className="arrange-card-index">{idx + 1}</span>
                                {c && (
                                    <div className="arrange-card-face"
                                        onClick={() => moveCard(id, other, other === 'bottom' ? bottom.length : top.length)}>
                                        <PlayingCard card={c} selected={false} />
                                    </div>
                                )}
                            </div>
                        )
                    })}
                    {list.length === 0 && (
                        <div className="arrange-drop-hint">
                            {target === 'top'
                                ? (isQianlong ? '点击或拖到此处即获得' : '拖到这里即置于牌堆顶')
                                : (isQianlong ? '拖动调整顺序，靠左先摸到' : '拖到这里即置于牌堆底')}
                        </div>
                    )}
                </div>
            </div>
        )
    }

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
                    {title}（拖动排序，按住标题可移动面板）
                </div>
                <div className="arrange-cols">
                    {column('top', topLabel)}
                    {column('bottom', bottomLabel)}
                </div>
                <div className="arrange-foot">
                    {isQianlong && (
                        <span className="arrange-hint">
                            {top.length > qianlongMax
                                ? `至多获得 ${qianlongMax} 张，请把多余的牌移回牌堆底`
                                : `已选择获得 ${top.length} / 至多 ${qianlongMax} 张`}
                        </span>
                    )}
                    <button className="btn btn-skill" disabled={!canConfirm}
                        onClick={() => {
                            onConfirm(top, bottom)
                            setTop([])
                            setBottom([])
                        }}>
                        确认排列
                    </button>
                </div>
            </div>
        </div>,
        document.body,
    )
}
