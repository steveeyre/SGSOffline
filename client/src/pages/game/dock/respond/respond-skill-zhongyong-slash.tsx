import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { pendingCtx } from '../../../../engine/pending-context'
import { contextCanDecline } from '../../../../engine/ask-policy'
/** 从 GamePage 的 action-dock 搬出。 忠勇：受牌者视为使用【杀】 */
export function RespondSkillZhongyongSlashBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_ZHONGYONG_SLASH)) return null
    const zy = pendingCtx(dock.pendingResponse)
    return (
    <>
    <span className="skill-confirm-label">
        {zy.zhoucang_zhongyong_noRange
            ? '忠勇：选一张【杀】并点击任意一名其他角色（无距离限制且伤害+1）'
            : '忠勇：选一张【杀】并点击攻击范围内的目标'}
    </span>
    <button className="btn btn-skill" disabled={dock.selectedCardIds.length === 0 || dock.selectedTargets.length === 0}
        onClick={() => dock.handleRespond(dock.selectedCardIds[0], { action: 'slash', targetIndex: dock.selectedTargets[0] })}>
        使用【杀】
    </button>
    {contextCanDecline(zy) && (
        <button className="btn" onClick={() => dock.handleRespond(undefined, { action: 'decline' })}>放弃</button>
    )}
    </>
    )
}