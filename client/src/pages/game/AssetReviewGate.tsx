import { lazy, Suspense, useEffect, useState } from 'react'

const AssetReviewOverlay = lazy(() =>
    import('./AssetReviewOverlay').then((m) => ({ default: m.AssetReviewOverlay }))
)

function initialRequested(): boolean {
    // 默认隐藏：只有地址栏显式带 ?review=1 / ?assetReview=1 才自动展开。
    // 不再读 sessionStorage —— 一旦按过 F9，旧逻辑会让以后每次开局都自动弹出评审面板。
    try {
        const q = new URLSearchParams(window.location.search)
        return q.get('review') === '1' || q.get('assetReview') === '1'
    } catch {
        return false
    }
}

/**
 * 素材评审浮层按需加载：默认不进对局主包、也不自动显示，按 F9 或带 `?review=1` 时才拉取。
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