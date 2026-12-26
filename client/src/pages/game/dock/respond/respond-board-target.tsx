import { ResponseType } from 'sgsoffline-shared'
import type { DockCtx } from '../context'
import { BoardTargetBar, boardTargetPromptOf } from '../board-target'

/**
 * 只做「点武将卡选目标」的询问统一走这里：除奇策等选牌面板外，
 * 各技能只是 ResponseType 不同，提示文案由 board-target.tsx 按类型统一给出。
 */
const BOARD_TARGET_TYPES = new Set<ResponseType>([
    ResponseType.SKILL_CHOOSE_TARGET, // respond-skill-choose-target（原）
    ResponseType.SKILL_DIANHU_TARGET, // respond-skill-dianhu-target（原）
    ResponseType.SKILL_GANGLIE_TARGET, // respond-skill-ganglie-target（原）
    ResponseType.SKILL_LEIJI_TARGET, // respond-skill-leiji-target（原）
    ResponseType.SKILL_LIULI_REDIRECT, // respond-skill-liuli-redirect（原）
    ResponseType.SKILL_LUANWU_EXTRA_SLASH, // respond-skill-luanwu-extra-slash（原）
    ResponseType.SKILL_LUANWU_PICK_TARGET, // respond-skill-luanwu-pick-target（原）
    ResponseType.SKILL_QIZHI_TARGET, // respond-skill-qizhi-target（原）
    ResponseType.SKILL_SHENSU_TARGET, // respond-skill-shensu-target（原）
    ResponseType.SKILL_SHUOMENG_TARGET, // respond-skill-shuomeng-target（原）
    ResponseType.SKILL_TIANXIANG_CHOOSE, // respond-skill-tianxiang-choose（原）
])

export function RespondBoardTargetBlock({ ctx: page }: { ctx: DockCtx }) {
    if (!(page.myPendingResponse && page.isViewingResponding
        && page.pendingResponse && BOARD_TARGET_TYPES.has(page.pendingResponse.type))) return null
    const prompt = boardTargetPromptOf(page)
    return prompt ? <BoardTargetBar prompt={prompt} /> : null
}