import { enterDiscardPile } from './card-loss-hooks'
/**
 * 装备牌确认分支：青龙偃月刀 / 寒冰剑 / 贯石斧 / 雌雄双股剑 / 朱雀羽扇 / 麒麟弓。
 */

import { Card, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { clearEquipSlot, findCardInHandOrEquip, triggerXiaoji } from './base'
import { chainGeneral, dealDamage, removeCardFromHandOrEquip } from './damage'
import { wanshaSpAllowsSlash } from './jiaxu-sp-skills'
import { isCardUsableAsAttack, noteSlashTargetResolved, slashDamageOpts } from './card-play'
import { ConfirmCaseArgs, calcKillDamage } from './respond'

export function confirmCaseEquipGreenDragon({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 青龙偃月刀追杀：玩家选择一张杀牌
    const gdCtx = ctx
    const killTargetIdx = gdCtx.targetIndex as number
    const killTarget = state.generals[killTargetIdx]
    if (!killTarget?.alive) return { error: '目标不存在' }

    // 使用玩家选择的杀牌
    if (!data.cardId) return { error: '请选择一张杀牌' }
    const killIdx = targetGeneral.hand.findIndex(c => c.id === data.cardId)
    if (killIdx < 0) return { error: '手牌中找不到此牌' }
    const killCard = targetGeneral.hand[killIdx]
    if (!isCardUsableAsAttack(targetGeneral, killCard) && !wanshaSpAllowsSlash(state, targetGeneral, killCard)) return { error: '此牌不能当杀使用' }
    targetGeneral.hand.splice(killIdx, 1)
    enterDiscardPile(state, killCard)

    addLog(state, `【${name}】发动【青龙偃月刀】对【${getGeneralName(killTarget)}】追杀`)
    state.pendingResponseQueue.unshift({
        type: ResponseType.DODGE,
        targetGeneralIndex: killTargetIdx,
        context: {
            attackerGeneralIndex: state.generals.indexOf(targetGeneral),
            attackCard: killCard,
            requiredDodges: 1,
            dodgesReceived: 0,
        },
    })
    return
}

export function confirmCaseEquipIceSword({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 寒冰剑：弃目标2张牌，不造成伤害 → 推交互选牌
    const isCtx = ctx
    const iceTarget = state.generals[isCtx.targetIndex as number]
    if (!iceTarget) return { error: '目标不存在' }

    state.pendingResponseQueue.unshift({
        type: ResponseType.EQUIP_ICE_SWORD_PICK,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            iceTargetIndex: isCtx.targetIndex as number,
            remainingPicks: 2,
        },
    })
    addLog(state, `【${name}】发动【寒冰剑】，请选择弃【${getGeneralName(iceTarget)}】的牌`)
    noteSlashTargetResolved(state, isCtx.attackCard)
    return
}

export function confirmCaseEquipStoneAxe({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 贯石斧：弃2张牌（手牌或装备，不含贯石斧自身），使杀仍然命中
    const saCtx = ctx
    const saTarget = state.generals[saCtx.targetIndex as number]
    if (!saTarget?.alive) return { error: '目标不存在' }

    const cardIds = data.cardIds as string[] | undefined
    if (!cardIds || cardIds.length !== 2) return { error: '请选择2张牌弃置' }

    // 不能弃贯石斧自身
    const axeId = targetGeneral.equip.weapon?.id
    if (cardIds.includes(axeId!)) return { error: '不能弃置正在使用的贯石斧' }

    // 验证牌存在
    for (const cid of cardIds) {
        const card = findCardInHandOrEquip(targetGeneral, cid)
        if (!card) return { error: '找不到选择的牌' }
    }
    // 逐张弃牌
    for (const cid of cardIds) {
        removeCardFromHandOrEquip(state, targetGeneral, cid)
    }

    const axeDiscarded = cardIds.map(cid => state.discard.find(c => c.id === cid)).filter(Boolean) as Card[]
    addLog(state, `【${name}】发动【贯石斧】弃${axeDiscarded.map(c => cardFullName(c)).join('、')}，【杀】仍然命中`)

    // 造成伤害
    const killDamage = calcKillDamage(state, targetGeneral, saTarget)
    dealDamage(state, targetGeneral, saTarget, killDamage, saCtx.attackCard?.id, slashDamageOpts(targetGeneral, saCtx.attackCard, state.weaponEnhance === true, state))
    noteSlashTargetResolved(state, saCtx.attackCard)
    return
}

export function confirmCaseEquipDoubleSwords({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 雌雄双股剑：令目标选择弃1牌或让攻击者摸1牌
    const dsCtx = ctx
    const dsTargetIdx = dsCtx.targetIndex as number
    const dsTarget = state.generals[dsTargetIdx]
    if (!dsTarget?.alive) return { error: '目标不存在' }

    state.pendingResponseQueue.unshift({
        type: ResponseType.EQUIP_DOUBLE_SWORDS_CHOICE,
        targetGeneralIndex: dsTargetIdx,
        context: {
            attackerGeneralIndex: state.generals.indexOf(targetGeneral),
        },
    })
    addLog(state, `【${name}】发动【雌雄双股剑】`)
    return
}

export function confirmCaseEquipZhuqueChain({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 朱雀羽扇（加强）：令目标横置
    const zqTarget = state.generals[ctx.zhuqueTargetIndex as number]
    if (zqTarget?.alive && !zqTarget.chained) {
        chainGeneral(state, zqTarget, '朱雀羽扇')
    }
    return
}

export function confirmCaseEquipKylinBow({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 麒麟弓：两匹马 / 加强版任意装备：推选择
    const kbCtx = ctx
    const kbTargetIdx = kbCtx.targetIndex as number
    const kbTarget = state.generals[kbTargetIdx]
    if (!kbTarget?.alive) {
        // 目标已死，直接造伤：询问里的 killDamage 只是预览，这里按当前局面重算
        const killDamage = calcKillDamage(state, targetGeneral, kbTarget, kbCtx.attackCard)
        dealDamage(state, targetGeneral, kbTarget, killDamage, kbCtx.attackCard?.id, slashDamageOpts(targetGeneral, kbCtx.attackCard, state.weaponEnhance === true, state))
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.EQUIP_KYLIN_BOW_CHOICE,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            targetIndex: kbTargetIdx,
            attackCard: kbCtx.attackCard,
            anyEquip: kbCtx.anyEquip === true,
            equipSlots: kbCtx.equipSlots,
        },
    })
    return
}

export function confirmCaseEquipKylinBowAuto({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 麒麟弓（只有一匹马）：自动弃那匹马
    const kaCtx = ctx
    const kaTargetIdx = kaCtx.targetIndex as number
    const kaTarget = state.generals[kaTargetIdx]
    if (!kaTarget?.alive) {
        // 目标已经离场：没有马可弃，也不能再对他结算伤害
        return
    }
    const equip_kylin_bow_auto_horseType = kaCtx.equip_kylin_bow_auto_horseType as 'plus' | 'minus'
    const slot = equip_kylin_bow_auto_horseType === 'plus' ? 'plus_horse' : 'minus_horse'
    const horseCard = kaTarget.equip[slot as keyof typeof kaTarget.equip]
    if (horseCard) {
        clearEquipSlot(state, kaTarget, slot as keyof typeof kaTarget.equip)
        enterDiscardPile(state, horseCard)
        triggerXiaoji(state, kaTarget)
        addLog(state, `【${name}】发动【麒麟弓】弃了【${getGeneralName(kaTarget)}】的坐骑${cardFullName(horseCard)}`)
    }
    // 询问里的 killDamage 只是预览：伤害在弃马后按当前局面重算，保证只消耗一次加成
    const killDamage = calcKillDamage(state, targetGeneral, kaTarget, kaCtx.attackCard)
    dealDamage(state, targetGeneral, kaTarget, killDamage, kaCtx.attackCard?.id, slashDamageOpts(targetGeneral, kaCtx.attackCard, state.weaponEnhance === true, state))
    noteSlashTargetResolved(state, kaCtx.attackCard)
    return
}
