import { useEffect, useLayoutEffect, useRef } from 'react'
import type { Card, GeneralClientView } from 'sgsoffline-shared'
import type { FxHandle } from '../../fx/FxLayer'
import { centerIn } from '../../fx/measure'
import { DUR } from '../../fx/ease'
import { cardNameOf } from '../../engine/card-utils'
import type { SfxKind } from '../../audio/sfx'

/** 手牌位移：已在场上的牌 FLIP 收拢，新摸到的牌从牌堆飞入 */
export function useHandCardAnims({
    handRef, fxRef, sortedHandCards, handWidth, displayGeneralIdx, isViewingMyGeneral, sfx,
}: {
    handRef: { current: HTMLDivElement | null }
    fxRef: { current: FxHandle | null }
    sortedHandCards: Card[]
    handWidth: number
    displayGeneralIdx: number
    isViewingMyGeneral: boolean
    sfx: (kind: SfxKind) => void
}): void {
    const prevHandRects = useRef<Map<string, DOMRect>>(new Map())
    useLayoutEffect(() => {
        const host = handRef.current
        const root = fxRef.current?.root()
        if (!host || !root) return
        const nodes = Array.from(host.querySelectorAll<HTMLElement>('.playing-card'))
        if (nodes.length === 0) {
            prevHandRects.current = new Map()
            return
        }
        const rootRect = root.getBoundingClientRect()
        const next = new Map<string, DOMRect>()
        for (const el of nodes) {
            const id = el.dataset.cardId
            if (id) next.set(id, el.getBoundingClientRect())
        }
        const prev = prevHandRects.current
        const known = prev.size > 0
        const deck = known && isViewingMyGeneral
            ? centerIn(root.closest('.game-main')?.querySelector('.table-chip-deck'), root)
            : null
        let fresh = 0
        next.forEach((rect, id) => {
            const el = nodes.find((n) => n.dataset.cardId === id)
            const before = prev.get(id)
            if (before) {
                const dx = before.left - rect.left
                const dy = before.top - rect.top
                if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
                    el?.animate(
                        [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
                        { duration: 220, easing: 'cubic-bezier(0.33, 1, 0.68, 1)' },
                    )
                }
                return
            }
            if (!known || !deck) return
            const card = sortedHandCards.find((c) => c.id === id)
            const to = {
                x: rect.left - rootRect.left + rect.width / 2,
                y: rect.top - rootRect.top + rect.height / 2,
            }
            const delay = fresh * 60
            el?.animate(
                [{ opacity: 0 }, { opacity: 0 }, { opacity: 1 }],
                { duration: DUR.card + 80, delay, easing: 'linear' },
            )
            void fxRef.current?.flyCard({ from: deck, to, label: card ? cardNameOf(card.name) : '牌', delay, card: el ?? null })
            if (fresh === 0) sfx('draw')
            fresh += 1
        })
        prevHandRects.current = next
    }, [sortedHandCards, handWidth, displayGeneralIdx, isViewingMyGeneral])
}

/**
 * 各座位摸牌：手牌数一涨就从牌堆飞几张过去，并飘一个 +N。
 * 自己正在看的那副手牌交给 FLIP（useHandCardAnims）处理，这里传 skipSeat 跳过，避免两张动画叠在一起。
 */
export function useSeatDrawAnims({
    fxRef, generals, skipSeat, discardPhase, sfx,
}: {
    fxRef: { current: FxHandle | null }
    generals: GeneralClientView[]
    /** 手牌区正在展示的座位（该座位由手牌 FLIP 负责），-1 表示没有 */
    skipSeat: number
    /** 弃牌阶段：手牌数下降基本等于弃牌，飞向弃牌堆；其他阶段的手牌下降是出牌/响应，已有动画 */
    discardPhase: boolean
    sfx: (kind: SfxKind) => void
}): void {
    const prevCounts = useRef<number[] | null>(null)
    useEffect(() => {
        const counts = generals.map((g) => g.handCount ?? 0)
        const before = prevCounts.current
        prevCounts.current = counts
        // 首帧（开局发牌、刷新中局）不做动画
        if (!before || before.length !== counts.length) return
        const root = fxRef.current?.root()
        const scene = root?.closest('.game-main')
        const deck = centerIn(scene?.querySelector('.table-chip-deck'), root)
        const pile = centerIn(scene?.querySelector('.table-chip-discard'), root)
        if (!root || !deck) return
        let spokeDraw = false
        let spokeDiscard = false
        generals.forEach((g, i) => {
            const delta = (g.handCount ?? 0) - (before[i] ?? 0)
            if (delta === 0 || !g.alive || i === skipSeat) return
            const at = centerIn(scene?.querySelector(`[data-general-index="${i}"]`), root)
            if (!at) return
            if (delta > 0) {
                // 一次摸很多张（五谷、爆发摸牌）只飞前 3 张，剩下的用 +N 交代
                for (let k = 0; k < Math.min(delta, 3); k++) {
                    void fxRef.current?.flyCard({ from: deck, to: at, label: '', delay: k * 70 })
                }
                fxRef.current?.floatText({ x: at.x + 62, y: at.y - 30 }, `+${delta}`, 'buff')
                if (!spokeDraw) { sfx('draw'); spokeDraw = true }
                return
            }
            if (!discardPhase || !pile) return
            for (let k = 0; k < Math.min(-delta, 3); k++) {
                void fxRef.current?.flyCard({ from: at, to: pile, label: '', delay: k * 70 })
            }
            fxRef.current?.floatText({ x: at.x + 62, y: at.y - 30 }, `${delta}`, 'damage')
            if (!spokeDiscard) { sfx('tick'); spokeDiscard = true }
        })
    }, [generals, skipSeat, discardPhase])
}

/** 体力增减：在武将面板旁飘出 -1 / +1 */
export function useHpFloatAnims({
    fxRef, generals, sfx,
}: {
    fxRef: { current: FxHandle | null }
    generals: GeneralClientView[]
    sfx: (kind: SfxKind) => void
}): void {
    const prevHpKey = useRef('')
    useLayoutEffect(() => {
        const key = generals.map((g) => `${g.hp}/${g.armorPoints ?? 0}`).join(',')
        const prev = prevHpKey.current
        if (key === prev) return
        prevHpKey.current = key
        if (!prev) return
        const root = fxRef.current?.root()
        if (!root) return
        const scope = root.closest('.game-main')
        const before = prev.split(',')
        generals.forEach((g, i) => {
            const raw = before[i]
            if (!raw) return
            const [hpStr, armorStr] = raw.split('/')
            const hpBefore = Number(hpStr)
            const armorBefore = Number(armorStr)
            const at = centerIn(scope?.querySelector(`[data-general-index="${i}"]`), root)
            if (!at) return
            const point = { x: at.x + 86, y: at.y - 4 }
            if (g.hp < hpBefore) fxRef.current?.floatText(point, `-${hpBefore - g.hp}`, 'damage')
            else if (g.hp > hpBefore) {
                fxRef.current?.floatText(point, `+${g.hp - hpBefore}`, 'heal')
                // 回血环：围着武将面板扩一圈，比只有飘字更容易看出是谁回了血
                fxRef.current?.hit(at, 'heal')
                sfx('heal')
            }
            const armorNow = g.armorPoints ?? 0
            if (armorNow < armorBefore) {
                fxRef.current?.floatText({ x: point.x + 26, y: point.y }, `-${armorBefore - armorNow}`, 'armor')
            }
        })
    }, [generals])
}
