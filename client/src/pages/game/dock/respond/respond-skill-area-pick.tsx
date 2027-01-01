import type { DockCtx } from '../context'
import { type Card, ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
import { cardNameOf } from '../../../../engine/card-utils'
import { pendingCtx } from '../../../../engine/pending-context'
import { contextCanDecline } from '../../../../engine/ask-policy'
import { GENERAL_NAMES } from '../../display-parts'
import { CardPickBacks, CardPickFace, CardPickPanel } from '../../panels/card-pick-panel'

/**
 * 横征（界董卓）：从指定角色「区域」获得一张牌——候选铺在中央牌面面板里。
 * 同阵营手牌逐张可点；敌方手牌暗置，只给一摞牌背（点它随机取一张）。
 */
export function RespondSkillAreaPickBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding
        && dock.pendingResponse?.type === ResponseType.SKILL_AREA_PICK)) return null
    const ctx = pendingCtx(dock.pendingResponse)
    const src = dock.gameState.generals[Number(ctx.areaPickTargetIndex ?? ctx.dongzhuo_hengzheng_targetIndex ?? -1)]
    if (!src) return null
    const skillName = String(ctx.skillName ?? '横征')
    const targetName = GENERAL_NAMES[src.generalId] ?? src.generalId ?? '对方'
    const equip = src.equip
    const zdArea = typeof ctx.yanbaihu_zhidao_area === 'string' ? ctx.yanbaihu_zhidao_area : undefined
    const zdCandidates = zdArea && Array.isArray(ctx.yanbaihu_zhidao_candidateIds)
        ? new Set(ctx.yanbaihu_zhidao_candidateIds as string[])
        : undefined
    const allow = (id: string | undefined): boolean => !zdCandidates || (!!id && zdCandidates.has(id))
    const faces: { key: string; card: Card; tag: string }[] = []
    if (equip?.weapon) faces.push({ key: 'weapon', card: equip.weapon, tag: '武器' })
    if (equip?.armor) faces.push({ key: 'armor', card: equip.armor, tag: '防具' })
    if (equip?.plus_horse) faces.push({ key: 'plus_horse', card: equip.plus_horse, tag: '+1马' })
    if (equip?.minus_horse) faces.push({ key: 'minus_horse', card: equip.minus_horse, tag: '-1马' })
    if (equip?.treasure) faces.push({ key: 'treasure', card: equip.treasure, tag: '宝物' })
    for (const jc of src.judgeZone ?? []) {
        faces.push({ key: `judge-${jc.id}`, card: jc, tag: `判定区·${cardNameOf(jc.name)}` })
    }
    const zoneFaces = zdArea
        ? faces.filter(({ key, card }) => (zdArea === 'judge' ? key.startsWith('judge-') : zdArea === 'equip' ? !key.startsWith('judge-') : false) && allow(card.id))
        : faces
    const rawHand = src.hand ?? []
    const visibleHand = src.faction === dock.myFaction
        ? (zdArea && zdArea !== 'hand' ? [] : rawHand.filter(card => allow(card.id)))
        : []
    const handLen = zdArea && zdArea !== 'hand'
        ? 0
        : (visibleHand.length > 0 ? visibleHand.length : (zdCandidates ? zdCandidates.size : Math.max(rawHand.length, src.handCount ?? 0)))
    const isDiscard = ctx.areaPickAction === 'discard'
    const title = typeof ctx.description === 'string' && (zdArea || isDiscard)
        ? `${skillName}：${ctx.description}`
        : isDiscard ? `${skillName}：弃置【${targetName}】的一张牌` : `${skillName}：获得【${targetName}】的一张牌`
    return (
        <CardPickPanel title={title}>
            {visibleHand.map((card) => (
                <CardPickFace key={card.id} card={card} tag="手牌"
                    onClick={() => emit.respond({ cardId: card.id })} />
            ))}
            {visibleHand.length === 0 && handLen > 0 && (
                <CardPickBacks count={handLen} tag={`手牌 ×${handLen}（随机）`}
                    onClick={() => emit.respond({ cardId: '__random_hand__' })} />
            )}
            {zoneFaces.map(({ key, card, tag }) => (
                <CardPickFace key={key} card={card} tag={tag}
                    onClick={() => emit.respond({ cardId: card.id })} />
            ))}
            {contextCanDecline(ctx) && (ctx.areaPickAllowDecline === true || ctx.skillId === 'zhugedan_shan_cuibing_pick') && (
                <button className="btn" onClick={() => emit.respond({ action: 'decline' })}>放弃</button>
            )}
        </CardPickPanel>
    )
}