import type { DockCtx } from '../context'
/** 从 GamePage 的 action-dock 搬出。 行动引导：用一句话回答「现在该我做什么」，不再让人从一堆按钮里猜 */
export function ActionGuideBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (dock.gameState.negateWindow) return <span className="action-guide">无懈可击结算中…</span>
    if (dock.myPendingResponse && dock.pendingResponse) {
    // 已经切到响应武将时不再提示操作步骤：手牌加「出牌响应 / 放弃响应」本身就够明确
    return dock.isViewingResponding
        ? null
        : <span className="action-guide">轮到你响应：先点上方按钮切换到响应武将</span>
    }
    if (dock.needChooseUnit) return <span className="action-guide">选择本回合先行动的武将</span>
    // 技能激活时的「是否发动【X】」由 PlayDockBlock 紧贴「确定 / 取消」渲染，
    // 这里再说一遍就是同一句话出现两次
    if (dock.activeSkillId) return null
    if (dock.isDiscardPhase && dock.isMyTurn && dock.isViewingActive) {
    return (
        <span className="action-guide">
            {dock.discardNeed === 0
                ? '弃牌阶段：已无需弃牌，点「结束弃牌阶段」继续'
                : `弃牌阶段：还需弃 ${Math.max(0, dock.discardNeed - dock.selectedCardIds.length)} 张`}
        </span>
    )
    }
    // 出牌阶段的「轮到你：② 点选目标 … → ③ 点『出牌』」不再渲染：
    // 那是一条动作说明，不是状态信息，下方「出牌 / 结束出牌」按钮本身就是引导
    // （作者要求：这种常规提示不必显示）。这里只留带状态的提示（差几张、谁先行动、无懈结算中）。
    return null
}