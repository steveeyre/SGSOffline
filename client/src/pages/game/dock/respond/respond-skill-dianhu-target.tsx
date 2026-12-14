import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { BoardTargetBar, boardTargetPromptOf } from '../board-target'
/** 点虎：点武将卡选获得“筹进”的角色（提示与规则统一在 board-target.tsx） */
export function RespondSkillDianhuTargetBlock({ ctx: page }: { ctx: DockCtx }) {
    if (!(page.myPendingResponse && page.isViewingResponding && page.pendingResponse?.type === ResponseType.SKILL_DIANHU_TARGET)) return null
    const prompt = boardTargetPromptOf(page)
    return prompt ? <BoardTargetBar prompt={prompt} /> : null
}
