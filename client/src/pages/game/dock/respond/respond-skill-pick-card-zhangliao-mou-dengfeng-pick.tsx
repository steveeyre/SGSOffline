import type { DockCtx } from '../context'
import { type Card, ResponseType } from 'sgsoffline-shared'
import { GENERAL_NAMES } from '../../display-parts'
import { pendingCtx } from '../../../../engine/pending-context'
import { contextCanDecline } from '../../../../engine/ask-policy'
import { CardPickFace, CardPickPanel } from '../../panels/card-pick-panel'

const DENG_FENG_SLOT_TAG: Record<string, string> = {
    weapon: '武器', armor: '防具', plus_horse: '+1马', minus_horse: '-1马', treasure: '宝物',
}

/** 登锋（谋张辽）：选择目标装备区里至多两张牌——牌面铺在中央面板，可多选，确认/放弃在底栏 */
export function RespondSkillPickCardZhangliaoMouDengfengPickBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_PICK_CARD && pendingCtx(dock.pendingResponse).skillId === 'zhangliao_mou_dengfeng_pick')) return null
    const dctx = pendingCtx(dock.pendingResponse)
    const dTargetIdx = dctx.zhangliao_mou_dengfeng_targetIndex as number | undefined
    const dTarget = dTargetIdx === undefined ? undefined : dock.gameState.generals[dTargetIdx]
    const ids = (dctx.candidateCardIds ?? []) as string[]
    const choices = (dTarget ? (Object.values(dTarget.equip ?? {}).filter(Boolean) as Card[]) : [])
        .filter(c => ids.includes(c.id))
    const slotTagOf = (card: Card): string | undefined => {
        const hit = Object.entries(dTarget?.equip ?? {}).find(([, c]) => (c as Card | undefined)?.id === card.id)
        return hit ? DENG_FENG_SLOT_TAG[hit[0]] : undefined
    }
    const max = Math.max(1, Number(dctx.count ?? 1))
    const toggle = (id: string) => dock.setDengfengPicked(prev => prev.includes(id)
        ? prev.filter(x => x !== id)
        : (prev.length >= max ? prev : [...prev, id]))
    const targetName = dTarget ? (GENERAL_NAMES[dTarget.generalId] ?? dTarget.generalId) : '?'
    return (
        <>
            <span className="skill-confirm-label">
                登锋：选择【{targetName}】装备区里至多 {max} 张牌，令其获得之（已选 {dock.dengfengPicked.length} 张）
            </span>
            <button className="btn btn-skill" disabled={dock.dengfengPicked.length === 0}
                onClick={() => {
                    dock.handleRespond(undefined, { cardIds: dock.dengfengPicked.slice(0, max) })
                    dock.setDengfengPicked([])
                }}>确认</button>
            {contextCanDecline(dctx) && (
                <button className="btn" onClick={() => {
                    dock.setDengfengPicked([])
                    dock.handleRespond(undefined, { action: 'decline' })
                }}>放弃</button>
            )}
            <CardPickPanel title={`登锋：选择【${targetName}】装备区里的牌`}
                hint={`至多 ${max} 张 · 已选 ${dock.dengfengPicked.length}`}>
                {choices.map((card: Card) => (
                    <CardPickFace key={card.id} card={card} tag={slotTagOf(card)}
                        selected={dock.dengfengPicked.includes(card.id)}
                        onClick={() => toggle(card.id)} />
                ))}
            </CardPickPanel>
        </>
    )
}