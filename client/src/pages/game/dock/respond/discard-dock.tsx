import type { DockCtx } from '../context'
import { emit } from '../../../../actions'
import { hintProps } from '../hint-props'
import { KeyHint } from '../../key-hint'
/** 从 GamePage 的 action-dock 搬出。  */
export function DiscardDockBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.isDiscardPhase && dock.isMyTurn && dock.isViewingActive && !dock.gameState.pendingResponse && !dock.gameState.negateWindow)) return null
    const canDiscard = dock.selectedCardIds.length > 0 && dock.selectedCardIds.length <= dock.discardNeed
    const discardReady = dock.discardNeed > 0 && dock.selectedCardIds.length >= dock.discardNeed
    return (
    <>
    {dock.discardNeed === 0 ? (
        // 已弃够（含「弃【杀】触发屯田判定」这类中途询问回来后）必须留出口，
        // 否则只剩一个永远禁用的「弃置所选」，玩家会卡在弃牌阶段出不去
        <button className="btn btn-primary"
            {...hintProps(dock, '手牌已不超过上限，结束弃牌阶段')}
            onClick={() => emit.discard({ cardIds: [] })}>
            结束弃牌阶段
        </button>
    ) : (
        <button className={`btn btn-primary btn-dock-primary${discardReady ? ' discard-ready' : canDiscard ? ' discard-pending' : ''}`}
            disabled={!canDiscard}
            {...hintProps(dock, dock.selectedCardIds.length === 0 ? '先选要弃置的牌'
                : dock.selectedCardIds.length > dock.discardNeed ? `最多只能弃 ${dock.discardNeed} 张` : undefined)}
            onClick={dock.handleDiscard}>
            {discardReady ? '确认弃牌' : '弃置所选'}{canDiscard && <KeyHint keys="空格" />}
        </button>
    )}
    </>
    )
}