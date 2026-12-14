import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { cardNameOf } from '../../../../engine/card-utils'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'

/**
 * 横征（界董卓）：从指定角色「区域」拿一张。
 *
 * 与「反馈」同一套按钮：手牌只报数量（随机取），装备与判定区逐张可点。
 * 手牌是暗信息，界面给不出牌面，所以手牌走 `__random_hand__` 由引擎随机取。
 */
export function RespondSkillAreaPickBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding
        && dock.pendingResponse?.type === ResponseType.SKILL_AREA_PICK)) return null
    const ctx = pendingCtx(dock.pendingResponse)
    const src = dock.gameState.generals[ctx.dongzhuo_hengzheng_targetIndex ?? -1]
    if (!src) return null
    const skillName = String(ctx.skillName ?? '横征')
    return (
        <>
            <span className="skill-confirm-label">{skillName}：获得【{ctx.description ?? '对方'}】中的一张牌</span>
            {(src.handCount ?? 0) > 0 && (
                <button className="btn btn-secondary" onClick={() => {
                    emit.respond({ cardId: '__random_hand__' })
                }}>手牌(随机{src.handCount ?? '?'}张)</button>
            )}
            {src.equip?.weapon && (
                <button className="btn btn-skill" onClick={() => emit.respond({ cardId: src.equip.weapon!.id })}>武器</button>
            )}
            {src.equip?.armor && (
                <button className="btn btn-skill" onClick={() => emit.respond({ cardId: src.equip.armor!.id })}>防具</button>
            )}
            {src.equip?.plus_horse && (
                <button className="btn btn-skill" onClick={() => emit.respond({ cardId: src.equip.plus_horse!.id })}>+1马</button>
            )}
            {src.equip?.minus_horse && (
                <button className="btn btn-skill" onClick={() => emit.respond({ cardId: src.equip.minus_horse!.id })}>-1马</button>
            )}
            {src.equip?.treasure && (
                <button className="btn btn-skill" onClick={() => emit.respond({ cardId: src.equip.treasure!.id })}>宝物</button>
            )}
            {(src.judgeZone ?? []).map((c: any) => (
                <button key={c.id} className="btn btn-skill"
                    onClick={() => emit.respond({ cardId: c.id })}>
                    判定区·{cardNameOf(c.name)}
                </button>
            ))}
        </>
    )
}
