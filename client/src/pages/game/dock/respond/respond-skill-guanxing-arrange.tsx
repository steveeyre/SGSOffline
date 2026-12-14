import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { pendingCtx } from '../../../../engine/pending-context'
import { ArrangePanel } from '../../panels/arrange-panel'

/**
 * 观星 / 罪论：把牌堆顶若干张分到「顶 / 底」两列。
 *
 * 这一块只剩渲染入口——面板与它的 4 个 `useState` 都在 `panels/arrange-panel.tsx`，
 * 排好后通过 `onConfirm(top, bottom)` 回到 `handleRespond`。
 */
export function RespondSkillGuanxingArrangeBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding
        && dock.pendingResponse?.type === ResponseType.SKILL_GUANXING_ARRANGE)) return null
    return (
        <ArrangePanel
            ctx={pendingCtx(dock.pendingResponse)}
            onConfirm={(top, bottom) => dock.handleRespond(undefined, {
                action: 'guanxing',
                topCardIds: top,
                bottomCardIds: bottom,
            })}
        />
    )
}
