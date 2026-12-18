import type { DockCtx } from '../context'
import { type Card, ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
import { cardNameOf } from '../../../../engine/card-utils'
import { pendingCtx } from '../../../../engine/pending-context'
import { GENERAL_NAMES } from '../../display-parts'
import { CardPickBacks, CardPickFace, CardPickPanel } from '../../panels/card-pick-panel'

/**
 * 反馈 / 利驭：选来源区域里的一张牌——候选铺在中央牌面面板里。
 * 手牌（同阵营明置逐张可点 / 敌方暗置一摞随机取）、装备区、利驭时连同判定区。
 */
export function RespondSkillFankuiPickBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.SKILL_FANKUI_PICK)) return null
    const ctx = pendingCtx(dock.pendingResponse)
    const src = dock.gameState.generals[ctx.sourceGeneralIndex ?? -1]
    const lvbu_liyu_triggered = !!ctx.lvbu_liyu_triggered
    const skillName = lvbu_liyu_triggered ? '利驭' : '反馈'
    const srcName = src ? (GENERAL_NAMES[src.generalId] ?? src.generalId) : '目标'
    const equip = src?.equip
    const faces: { key: string; card: Card; tag: string }[] = []
    if (equip?.weapon) faces.push({ key: 'weapon', card: equip.weapon, tag: '武器' })
    if (equip?.armor) faces.push({ key: 'armor', card: equip.armor, tag: '防具' })
    if (equip?.plus_horse) faces.push({ key: 'plus_horse', card: equip.plus_horse, tag: '+1马' })
    if (equip?.minus_horse) faces.push({ key: 'minus_horse', card: equip.minus_horse, tag: '-1马' })
    if (equip?.treasure) faces.push({ key: 'treasure', card: equip.treasure, tag: '宝物' })
    if (lvbu_liyu_triggered) {
        for (const jc of src?.judgeZone ?? []) {
            faces.push({ key: `judge-${jc.id}`, card: jc, tag: `判定区·${cardNameOf(jc.name)}` })
        }
    }
    const handLen = Math.max(src?.hand?.length ?? 0, src?.handCount ?? 0)
    const visibleHand = src && src.faction === dock.myFaction ? (src.hand ?? []) : []
    return (
        <CardPickPanel title={`${skillName}：获得【${srcName}】的一张牌`}>
            {visibleHand.map((card) => (
                <CardPickFace key={card.id} card={card} tag="手牌"
                    onClick={() => emit.respond({ cardId: card.id })} />
            ))}
            {visibleHand.length === 0 && handLen > 0 && (
                <CardPickBacks count={handLen} tag={`手牌 ×${handLen}（随机）`}
                    onClick={() => emit.respond({ cardId: '__random_hand__' })} />
            )}
            {faces.map(({ key, card, tag }) => (
                <CardPickFace key={key} card={card} tag={tag}
                    onClick={() => emit.respond({ cardId: card.id })} />
            ))}
        </CardPickPanel>
    )
}