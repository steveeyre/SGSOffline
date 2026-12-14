import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { BoardTargetBar, boardTargetPromptOf } from '../board-target'
/** 刚烈（界夏侯惇）：点武将卡选判定者（提示与规则统一在 board-target.tsx） */
export function RespondSkillGanglieTargetBlock({ ctx: page }: { ctx: DockCtx }) {
    if (!(page.myPendingResponse && page.isViewingResponding && page.pendingResponse?.type === ResponseType.SKILL_GANGLIE_TARGET)) return null
    const prompt = boardTargetPromptOf(page)
    return prompt ? <BoardTargetBar prompt={prompt} /> : null
}
