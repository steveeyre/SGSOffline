import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
import { contextCanDecline } from '../../../../engine/ask-policy'
/** 从 GamePage 的 action-dock 搬出。 忠勇（周仓）：交牌 */
export function RespondSkillZhongyongGiveBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_ZHONGYONG_GIVE)) return null
    const zy = pendingCtx(dock.pendingResponse)
    const hasTarget = dock.selectedTargets.length > 0
    return (
    <>
        <span className="skill-confirm-label">
            {zy.zhoucang_zhongyong_allCards
                ? '忠勇：点击一名本回合未因此获得牌的角色，将此牌与抵消牌一并交出其'
                : '忠勇：点击一名其他角色，然后选择交给其的牌'}
        </span>
        {zy.zhoucang_zhongyong_allCards && (
            <button className="btn btn-skill" disabled={!hasTarget}
                onClick={() => emit.respond({ action: 'confirm', targetIndex: dock.selectedTargets[0] })}>
                交出其牌{zy.attackCardLabel ? `（${zy.attackCardLabel}）` : ''}
            </button>
        )}
        {!zy.zhoucang_zhongyong_allCards && zy.attackCardId && (
            <button className="btn btn-skill" disabled={!hasTarget}
                onClick={() => emit.respond({ action: 'give_slash', targetIndex: dock.selectedTargets[0] })}>
                交【杀】{zy.attackCardLabel ? `（${zy.attackCardLabel}）` : ''}
            </button>
        )}
        {!zy.zhoucang_zhongyong_allCards && (zy.dodgeCardIds?.length ?? 0) > 0 && (
            <button className="btn btn-skill" disabled={!hasTarget}
                onClick={() => emit.respond({ action: 'give_dodge', targetIndex: dock.selectedTargets[0] })}>
                交【闪】{zy.dodgeCardLabel ? `（${zy.dodgeCardLabel}）` : ''}
            </button>
        )}
        {contextCanDecline(zy) && (
            <button className="btn" onClick={() => dock.handleRespond(undefined, { action: 'decline' })}>放弃</button>
        )}
    </>
    )
}