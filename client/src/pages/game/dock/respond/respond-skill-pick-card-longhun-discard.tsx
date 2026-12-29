import type { DockCtx } from '../context'
import { type Card, ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
import { GENERAL_NAMES } from '../../display-parts'
import { CardPickBacks, CardPickFace, CardPickPanel } from '../../panels/card-pick-panel'

/**
 * 龙魂（神赵云）双牌转化后：由神赵云人工选择弃置当前回合角色的一张牌。
 * - 目标手牌：同阵营/自己可见，逐张明置点选；敌方暗置为一摞牌背，点击牌背即选择“手牌”，由引擎随机取一张。
 * - 目标装备区：武器/防具/坐骑/宝物逐张明置可选。
 */
export function RespondSkillPickCardLonghunDiscardBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding
        && dock.pendingResponse?.type === ResponseType.SKILL_PICK_CARD
        && pendingCtx(dock.pendingResponse).skillId === 'zhaoyun_shen_longhun_discard')) return null
    const pctx = pendingCtx(dock.pendingResponse)
    const target = dock.gameState.generals[Number(pctx.zhaoyun_shen_longhun_discard_targetIndex ?? -1)]
    if (!target) return null
    const targetName = GENERAL_NAMES[target.generalId] ?? target.generalId ?? '当前回合角色'
    const equip = target.equip
    const faces: { key: string; card: Card; tag: string }[] = []
    if (equip?.weapon) faces.push({ key: 'weapon', card: equip.weapon, tag: '武器' })
    if (equip?.armor) faces.push({ key: 'armor', card: equip.armor, tag: '防具' })
    if (equip?.plus_horse) faces.push({ key: 'plus_horse', card: equip.plus_horse, tag: '+1马' })
    if (equip?.minus_horse) faces.push({ key: 'minus_horse', card: equip.minus_horse, tag: '-1马' })
    if (equip?.treasure) faces.push({ key: 'treasure', card: equip.treasure, tag: '宝物' })
    const handLen = Math.max(target.hand?.length ?? 0, target.handCount ?? 0)
    const visibleHand = target.faction === dock.myFaction ? (target.hand ?? []) : []
    const submit = (cardId: string) => emit.respond({ cardIds: [cardId] })
    return (
        <CardPickPanel title={`龙魂：弃置【${targetName}】的一张牌`}>
            {visibleHand.map((card) => (
                <CardPickFace key={card.id} card={card} tag="手牌"
                    onClick={() => submit(card.id)} />
            ))}
            {visibleHand.length === 0 && handLen > 0 && (
                <CardPickBacks count={handLen} tag={`手牌 ×${handLen}（点此弃置一张）`}
                    onClick={() => emit.respond({ action: 'longhun_hand' } as never)} />
            )}
            {faces.map(({ key, card, tag }) => (
                <CardPickFace key={key} card={card} tag={tag}
                    onClick={() => submit(card.id)} />
            ))}
        </CardPickPanel>
    )
}