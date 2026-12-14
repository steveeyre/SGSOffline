import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。 独锋：失去体力或废除装备栏 */
export function RespondSkillDufengChoiceBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_DUFENG_CHOICE)) return null
    const slots = (pendingCtx(dock.pendingResponse).candidateSlots as string[]) ?? []
    const slotNames: Record<string, string> = {
    weapon: '武器栏', armor: '防具栏', plus_horse: '+1马栏', minus_horse: '-1马栏',
    }
    return (
    <>
        <span className="skill-confirm-label">独锋：选择至少一项</span>
        <button className="btn btn-danger"
            onClick={() => dock.handleRespond(undefined, { action: 'loseHp' })}>失去1点体力</button>
        {slots.map(s => (
            <button key={s} className="btn btn-skill"
                onClick={() => dock.handleRespond(undefined, { action: 'abolish', slot: s })}>
                废除{slotNames[s] ?? s}
            </button>
        ))}
        {slots.length > 0 && (
            <button className="btn btn-danger"
                onClick={() => dock.handleRespond(undefined, { action: 'both', slot: slots[0] })}>
                两项都执行（废除{slotNames[slots[0]] ?? slots[0]}并失去1点体力）
            </button>
        )}
    </>
    )
}