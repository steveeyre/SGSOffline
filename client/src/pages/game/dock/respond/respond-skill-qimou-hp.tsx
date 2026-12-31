import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
import { AmountStepper } from '../amount-stepper'
/** 奇谋：选择失去的体力数 */
export function RespondSkillQimouHpBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_QIMOU_HP)) return null
    const maxLoss = pendingCtx(dock.pendingResponse).weiyan_qimou_maxHpLoss as number ?? 1
    const options = Array.from({ length: Math.max(1, maxLoss) }, (_, i) => {
        const amount = i + 1
        return { action: String(amount), amount, label: `失去${amount}点（距离-${amount}，杀上限+${amount}）` }
    })
    return (
    <>
        <span className="skill-confirm-label">奇谋：选择失去的体力数</span>
        <AmountStepper options={options} onConfirm={(opt) => emit.respond({ amount: opt.amount })} />
    </>
    )
}