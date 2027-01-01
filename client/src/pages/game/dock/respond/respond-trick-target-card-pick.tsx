import type { DockCtx } from '../context'
import { type Card, ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
import { pendingCtx } from '../../../../engine/pending-context'
import { GENERAL_NAMES } from '../../display-parts'
import { CardPickBacks, CardPickFace, CardPickPanel } from '../../panels/card-pick-panel'

/** 过河拆桥 / 顺手牵羊 / 选备：在中央牌面面板里点目标的哪张牌 */
export function RespondTrickTargetCardPickBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.TRICK_TARGET_CARD_PICK)) return null
    const ctx = pendingCtx(dock.pendingResponse)
    const pickTarget = dock.gameState.generals[ctx.targetIndex ?? -1]
    const isXuanbei = ctx.trickType === 'xuanbei'
    const trickLabel = isXuanbei ? '选备' : (ctx.label as string | undefined)
    ?? (ctx.trickType === 'dismantle' ? '过河拆桥' : '顺手牵羊')
    const actionLabel = ctx.trickType === 'dismantle' ? '弃' : '拿'
    // 敌方手牌不可见时 hand 是空数组（不是 null），必须回落到 handCount
    const handLen = Math.max(pickTarget?.hand?.length ?? 0, pickTarget?.handCount ?? 0)
    const targetName = pickTarget ? (GENERAL_NAMES[pickTarget.generalId] ?? pickTarget.generalId) : ''
    const judgeLabel = (name: string): string =>
        name === 'overindulgence' ? '乐不思蜀' : name === 'lightning' ? '闪电' : '兵粮寸断'
    const equip = pickTarget?.equip
    const faces: { key: string; card: Card; tag: string }[] = []
    if (equip?.weapon) faces.push({ key: 'weapon', card: equip.weapon, tag: '武器' })
    if (equip?.armor) faces.push({ key: 'armor', card: equip.armor, tag: '防具' })
    if (equip?.plus_horse) faces.push({ key: 'plus_horse', card: equip.plus_horse, tag: '+1马' })
    if (equip?.minus_horse) faces.push({ key: 'minus_horse', card: equip.minus_horse, tag: '-1马' })
    // 判定区的牌不属于该角色：文本写「其一张牌」的技能（noJudge）不能选判定区
    for (const jc of ctx.noJudge === true ? [] : (pickTarget?.judgeZone ?? [])) {
        faces.push({ key: `judge-${jc.id}`, card: jc, tag: `判定区·${judgeLabel(jc.name)}` })
    }
    return (
        <CardPickPanel
            title={isXuanbei
                ? `${trickLabel}：选择令其当【杀】对你使用的牌`
                : `${trickLabel}：选择${actionLabel}【${targetName}】的哪张牌`}
        >
            {pickTarget && handLen > 0 && (
                pickTarget.faction === dock.myFaction ? (
                    (pickTarget.hand ?? []).map((card) => (
                        <CardPickFace key={card.id} card={card} tag="手牌"
                            onClick={() => emit.respond({ action: 'hand', cardId: card.id })} />
                    ))
                ) : (
                    <CardPickBacks count={handLen} tag={`手牌 ×${handLen}（随机）`}
                        onClick={() => emit.respond({ action: 'hand' })} />
                )
            )}
            {faces.map(({ key, card, tag }) => (
                <CardPickFace key={key} card={card} tag={tag}
                    onClick={() => emit.respond(key === 'weapon' || key === 'armor' || key === 'plus_horse' || key === 'minus_horse'
                        ? { action: key as 'weapon' | 'armor' | 'plus_horse' | 'minus_horse' }
                        : { action: 'judge', cardId: card.id })} />
            ))}
        </CardPickPanel>
    )
}