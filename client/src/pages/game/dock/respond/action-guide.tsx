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
    // 弃牌阶段的「需弃 / 已选 / 还需弃」已收在手牌工具行的胶囊里，不再重复一句
    // 出牌阶段的选牌 / 选目标同样是常规操作：按钮与目标高亮本身就是引导
    return null
}