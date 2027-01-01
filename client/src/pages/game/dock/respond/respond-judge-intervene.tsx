import type { DockCtx } from '../context'
import { type Card, ResponseType } from 'sgsoffline-shared'
import { GENERAL_NAMES } from '../../display-parts'
import { pendingCtx } from '../../../../engine/pending-context'
import { contextCanDecline } from '../../../../engine/ask-policy'
import { CardPickFace, CardPickPanel } from '../../panels/card-pick-panel'

const HUANSHI_SLOT_TAG: Record<string, string> = {
    weapon: '武器', armor: '防具', plus_horse: '+1马', minus_horse: '-1马', treasure: '宝物',
}

/** 缓释 / 鬼道：修改判定牌。缓释的候选牌（诸葛瑾的手牌与装备）铺在中央牌面面板；鬼道仍点自己的手牌 */
export function RespondJudgeInterveneBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.JUDGE_INTERVENE)) return null
    const responderView = dock.gameState.generals[dock.pendingResponse.targetGeneralIndex]
    const ivCtx = pendingCtx(dock.pendingResponse)
    const canDecline = contextCanDecline(ivCtx)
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
                {canDecline && (
                    <button className="btn" onClick={() => dock.handleRespond(undefined)}>不发动</button>
                )}
            </>
        )
    }
    const ownerName = huanshiOwner ? (GENERAL_NAMES[huanshiOwner.generalId] ?? huanshiOwner.generalId) : ''
    const ownerEquips: { slot: string; card: Card }[] = huanshiOwner
        ? Object.entries(huanshiOwner.equip ?? {}).flatMap(([slot, c]) => (c ? [{ slot, card: c as Card }] : []))
        : []
    return (
        <>
            <span className="skill-confirm-label">
                {isHuanshi
                    ? `缓释：从【${ownerName}】的手牌或装备区中选择一张替换判定牌`
                    : isZhangjiao
                        ? '鬼道：选一张黑色牌替换判定牌（手牌或装备区）'
                        : '修改判定：选一张手牌替换'}
            </span>
            {isHuanshi ? (
                <CardPickPanel title="缓释：选择一张牌替换判定牌" hint={`来自【${ownerName}】`}>
                    {(huanshiOwner?.hand ?? []).map((card: Card) => (
                        <CardPickFace key={card.id} card={card} tag="手牌"
                            onClick={() => dock.handleRespond(card.id)} />
                    ))}
                    {ownerEquips.map(({ slot, card }) => (
                        <CardPickFace key={card.id} card={card} tag={HUANSHI_SLOT_TAG[slot] ?? '装备'}
                            onClick={() => dock.handleRespond(card.id)} />
                    ))}
                </CardPickPanel>
            ) : (
                <button className="btn btn-skill" disabled={dock.selectedCardIds.length === 0}
                    onClick={() => dock.handleRespond(dock.selectedCardIds[0])}>替换判定牌</button>
            )}
            {canDecline && (
                <button className="btn" onClick={() => dock.handleRespond(undefined)}>放弃</button>
            )}
        </>
    )
}