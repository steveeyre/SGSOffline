import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
import { AmountStepper } from '../amount-stepper'
/** 决讨：选择失去的“决”数 */
export function RespondSkillQianlongJueBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_QIANLONG_JUE)) return null
    const maxJue = pendingCtx(dock.pendingResponse).caomao_sp_juetao_jueMax as number ?? 1
    const options = Array.from({ length: Math.max(1, maxJue) }, (_, i) => {
        const amount = i + 1
        return { action: String(amount), amount, label: `失去${amount}个“决”（摸${Math.floor(amount / 2)}张）` }
    })
    return (
    <>
        <span className="skill-confirm-label">决讨：选择失去的“决”数</span>
        <AmountStepper options={options} onConfirm={(opt) => emit.respond({ amount: opt.amount })} />
    </>
    )
}