import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { cardNameOf } from '../../../../engine/card-utils'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。 反馈 / 利驭：选来源的牌 */
export function RespondSkillFankuiPickBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_FANKUI_PICK)) return null
    const ctx = pendingCtx(dock.pendingResponse)
    const src = dock.gameState.generals[ctx.sourceGeneralIndex ?? -1]
    const lvbu_liyu_triggered = !!ctx.lvbu_liyu_triggered
    return (
    <>
        <span className="skill-confirm-label">{lvbu_liyu_triggered ? '利驭' : '反馈'}：选择获取来源的一张牌</span>
        {src && (src.handCount ?? 0) > 0 && (
            <button className="btn btn-secondary" onClick={() => {
                // 随机选一张手牌ID（客户端不知道具体哪张）
                emit.respond({ cardId: '__random_hand__' })
            }}>手牌(随机{src.handCount ?? '?'}张)</button>
        )}
        {src?.equip?.weapon && (
            <button className="btn btn-skill" onClick={() => emit.respond({ cardId: src.equip.weapon!.id })}>武器</button>
        )}
        {src?.equip?.armor && (
            <button className="btn btn-skill" onClick={() => emit.respond({ cardId: src.equip.armor!.id })}>防具</button>
        )}
        {src?.equip?.plus_horse && (
            <button className="btn btn-skill" onClick={() => emit.respond({ cardId: src.equip.plus_horse!.id })}>+1马</button>
        )}
        {src?.equip?.minus_horse && (
            <button className="btn btn-skill" onClick={() => emit.respond({ cardId: src.equip.minus_horse!.id })}>-1马</button>
        )}
        {lvbu_liyu_triggered && (src?.judgeZone ?? []).map((c: any) => (
            <button key={c.id} className="btn btn-skill"
                onClick={() => emit.respond({ cardId: c.id })}>
                判定区·{cardNameOf(c.name)}
            </button>
        ))}
    </>
    )
}