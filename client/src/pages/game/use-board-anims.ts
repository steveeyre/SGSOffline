import { useLayoutEffect, useRef } from 'react'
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
                sfx('heal')
            }
            const armorNow = g.armorPoints ?? 0
            if (armorNow < armorBefore) {
                fxRef.current?.floatText({ x: point.x + 26, y: point.y }, `-${armorBefore - armorNow}`, 'armor')
            }
        })
    }, [generals])
}
