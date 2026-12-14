import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { BoardTargetBar, boardTargetPromptOf } from '../board-target'
/** 乱武：点武将卡选【杀】的目标（提示与规则统一在 board-target.tsx） */
export function RespondSkillLuanwuPickTargetBlock({ ctx: page }: { ctx: DockCtx }) {
    if (!(page.myPendingResponse && page.isViewingResponding && page.pendingResponse?.type === ResponseType.SKILL_LUANWU_PICK_TARGET)) return null
    const prompt = boardTargetPromptOf(page)
    return prompt ? <BoardTargetBar prompt={prompt} /> : null
}
