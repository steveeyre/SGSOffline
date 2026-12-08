/**
 * 「轮到我响应」提示（操作坞里那一条）的显示门禁。
 *
 * pendingResponse 队首的询问——五谷丰登选牌、南蛮/万箭的出闪或出杀——在无懈可击窗口
 * 打开期间还没轮到玩家：引擎 `handleRespondImpl` 第一步就回「等待无懈可击结算」。
 * 所以那套面板这时画出来只是死面板；更糟的是它（`.action-btns.action-dock`，z-index 36）
 * 比无懈面板（`.game-center.ask-overlay`，z-index 35）更高，会从下方整块压住
 * 「是否使用无懈可击」的按钮：无懈点不到、选牌也发不出去，回合直接卡住。
 *
 * 结论：无懈窗口打开期间只允许无懈面板交互，其它响应提示一律让位。
 */
export function respondPromptAllowed(opts: {
    /** 观战视角不参与任何响应 */
    isSpectator: boolean
    /** 无懈可击窗口是否打开 */
    negateWindowOpen: boolean
    /** 待响应的角色是否属于本方 */
    pendingIsMine: boolean
}): boolean {
    return !opts.isSpectator && !opts.negateWindowOpen && opts.pendingIsMine
}
