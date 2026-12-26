import { lazy, Suspense, useEffect, useState } from 'react'

const AssetReviewOverlay = lazy(() =>
    import('./AssetReviewOverlay').then((m) => ({ default: m.AssetReviewOverlay }))
)

const SESSION_FLAG = 'sgs-asset-review'

function initialRequested(): boolean {
    try {
        const q = new URLSearchParams(window.location.search)
        return q.get('review') === '1' || q.get('assetReview') === '1'
            || window.sessionStorage.getItem(SESSION_FLAG) === '1'
    } catch {
        return false
    }
}

/**
 * 素材评审浮层按需加载：默认不进对局主包，按 F9 或带 `?review=1` / 会话标记时才拉取。
 * 挂载后 F9 的开关仍由浮层自己处理。
 */
export function AssetReviewGate() {
    const [state, setState] = useState(() => {
        const mounted = initialRequested()
        return { mounted, open: mounted }
    })

    useEffect(() => {
        if (state.mounted) return
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'F9') return
            e.preventDefault()
            try { window.sessionStorage.setItem(SESSION_FLAG, '1') } catch { /* 无痕模式等 */ }
            setState({ mounted: true, open: true })
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [state.mounted])

    if (!state.mounted) return null
    return (
        <Suspense fallback={null}>
            <AssetReviewOverlay defaultOpen={state.open} />
        </Suspense>
    )
}