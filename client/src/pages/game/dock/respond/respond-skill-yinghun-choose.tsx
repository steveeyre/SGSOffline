import type { DockCtx } from '../context'
import { GENERAL_NAMES } from '../../display-parts'
import { ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
import { contextCanDecline } from '../../../../engine/ask-policy'
import { BoardTargetBar, boardTargetPromptOf } from '../board-target'
/** 英魂（孙坚）：第一步在牌桌上点武将卡选目标（见 board-target），第二步在这里选执行哪项 */
export function RespondSkillYinghunChooseBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_YINGHUN_CHOOSE)) return null
    const ctx = pendingCtx(dock.pendingResponse!)
    // X 可以是 0（界孙坚满血）：`|| 1` 会把「摸0弃1」显示成「摸1弃1」
    const lostHp = ctx.sunjian_yinghun_lostHp ?? 0
    const finish = (action: 'modeA' | 'modeB' | 'skip', targetIndex?: number) => {
        dock.setYinghunTarget(null)
        emit.respond({ action, ...(targetIndex !== undefined ? { targetIndex } : {}) })
    }
    if (dock.yinghunTarget === null) {
        const prompt = boardTargetPromptOf(dock)
        return prompt ? <BoardTargetBar prompt={prompt} /> : null
    }
    const picked = dock.generals[dock.yinghunTarget]
    const pickedName = picked ? (GENERAL_NAMES[picked.generalId] ?? picked.generalId) : ''
    return (
    <>
        <span className="skill-confirm-label">英魂（已损失体力 X={lostHp}）：对【{pickedName}】选择效果</span>
        <button className="btn btn-skill" onClick={() => finish('modeA', dock.yinghunTarget ?? undefined)}>
            令其摸{lostHp}张，然后弃1张
        </button>
        <button className="btn btn-skill" onClick={() => finish('modeB', dock.yinghunTarget ?? undefined)}>
            令其摸1张，然后弃{lostHp}张
        </button>
        <button className="btn" onClick={() => dock.setYinghunTarget(null)}>重选目标</button>
        {contextCanDecline(ctx) && (
            <button className="btn" onClick={() => finish('skip')}>放弃</button>
        )}
    </>
    )
}