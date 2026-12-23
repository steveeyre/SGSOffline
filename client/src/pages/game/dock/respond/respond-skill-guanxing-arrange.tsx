import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { pendingCtx } from '../../../../engine/pending-context'
import { ArrangePanel } from '../../panels/arrange-panel'
import { AocaiPanel } from '../../panels/aocai-panel'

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
    const pctx = pendingCtx(dock.pendingResponse)
    if (pctx.mode === 'aocai') {
        return <AocaiPanel
            ctx={pctx}
            onChoose={(cardId) => dock.handleRespond(undefined, {
                action: 'aocai_pick',
                ...(cardId ? { cardId } : {}),
            })}
        />
    }
    return (
        <ArrangePanel
            ctx={pctx}
            onConfirm={(top, bottom) => dock.handleRespond(undefined, {
                action: 'guanxing',
                topCardIds: top,
                bottomCardIds: bottom,
            })}
        />
    )
}
