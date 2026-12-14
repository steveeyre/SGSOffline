import type { DockCtx } from '../context'
import { ResponseType } from 'sgsoffline-shared'
import { BoardTargetBar, boardTargetPromptOf } from '../board-target'
/** 通用选目标（谦雅 / 旋风 / 弘援）：候选卡直接在牌桌上点亮，点卡即选 */
export function RespondSkillChooseTargetBlock({ ctx: page }: { ctx: DockCtx }) {
    if (!(page.myPendingResponse && page.isViewingResponding && page.pendingResponse?.type === ResponseType.SKILL_CHOOSE_TARGET)) return null
    const prompt = boardTargetPromptOf(page)
    return prompt ? <BoardTargetBar prompt={prompt} /> : null
}
