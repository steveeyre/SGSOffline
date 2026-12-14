import type { DockCtx } from '../context'
import { GENERAL_NAMES } from '../../display-parts'
/** 从 GamePage 的 action-dock 搬出。 有待响应但不在查看响应武将时，提示点击切换 */
export function RespondWaitingHintBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && !dock.isViewingResponding)) return null
    const rg = dock.generals[dock.pendingResponse!.targetGeneralIndex]
    const rgName = rg ? (GENERAL_NAMES[rg.generalId] ?? rg.generalId) : '武将'
    return (
    <button className="btn btn-danger" onClick={() => dock.setViewingGeneralIdx(dock.pendingResponse!.targetGeneralIndex)}>
        点击查看 {rgName} 的待操作
    </button>
    )
}