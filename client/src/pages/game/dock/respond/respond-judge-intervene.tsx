import type { DockCtx } from '../context'
import { Card, ResponseType } from 'sgsoffline-shared'
import { GENERAL_NAMES } from '../../display-parts'
import { cardNameOf, suitSymbol, valueName } from '../../../../engine/card-utils'
import { pendingCtx } from '../../../../engine/pending-context'
/** 从 GamePage 的 action-dock 搬出。  */
export function RespondJudgeInterveneBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.JUDGE_INTERVENE)) return null
    const responderView = dock.gameState.generals[dock.pendingResponse.targetGeneralIndex]
    const zhugejin_huanshi_ownerIndex = pendingCtx(dock.pendingResponse).zhugejin_huanshi_ownerIndex as number | undefined
    const huanshiOwner = zhugejin_huanshi_ownerIndex !== undefined
    ? dock.gameState.generals[zhugejin_huanshi_ownerIndex] : undefined
    const isZhangjiao = responderView?.generalId === 'zhangjiao'
    const isHuanshi = !!huanshiOwner
    const zhugejin_huanshi_stage = pendingCtx(dock.pendingResponse).zhugejin_huanshi_stage as string | undefined
    if (isHuanshi && zhugejin_huanshi_stage === 'ask') {
    // 缓释第一步：诸葛瑾决定是否发动，牌由判定者挑
    return (
        <>
            <span className="skill-confirm-label">
                缓释：是否发动？发动后由判定者从你的手牌或装备区中选择一张替换判定牌
            </span>
            <button className="btn btn-skill"
                onClick={() => dock.handleRespond(undefined, { action: 'activate' })}>发动</button>
            <button className="btn" onClick={() => dock.handleRespond(undefined)}>不发动</button>
        </>
    )
    }
    return (
    <>
        <span className="skill-confirm-label">
            {isHuanshi
                ? `缓释：从【${GENERAL_NAMES[huanshiOwner.generalId] ?? huanshiOwner.generalId}】的手牌或装备区中选择一张替换判定牌`
                : isZhangjiao
                    ? '鬼道：选一张黑色牌替换判定牌（手牌或装备区）'
                    : '修改判定：选一张手牌替换'}
        </span>
        {isHuanshi ? (
            <div className="trick-pick-grid">
                {[
                    ...(huanshiOwner.hand ?? []),
                    ...Object.values(huanshiOwner.equip ?? {}).filter((c): c is Card => !!c),
                ].map((card: Card) => (
                    <button key={card.id} className="btn btn-skill"
                        onClick={() => dock.handleRespond(card.id)}>
                        {valueName(card.value)}{suitSymbol(card.suit)} {cardNameOf(card.name)}
                    </button>
                ))}
            </div>
        ) : (
            <button className="btn btn-skill" disabled={dock.selectedCardIds.length === 0}
                onClick={() => dock.handleRespond(dock.selectedCardIds[0])}>替换判定牌</button>
        )}
        <button className="btn" onClick={() => dock.handleRespond(undefined)}>放弃</button>
    </>
    )
}