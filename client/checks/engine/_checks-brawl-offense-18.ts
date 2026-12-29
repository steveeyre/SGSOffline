/**
 * 乱斗池非族系第四十一批（星张辽 / SP关平 / 成济）
 * 覆盖：威风目标只给敌人、阴面偷牌目标；龙吟确认只帮己方且红杀/黑杀条件、弃牌先避关键再同色；
 * 透髓素材先避防御牌、按目标手牌多置底、手牌紧张时不硬丢。
 */
import {
    BasicCardName, CardCategory, CardSuit, EQUIP_SLOT_ORDER, EquipmentCardName, EquipSlot,
    Faction, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { aiAct } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks, findPending } from '../harness'

console.log('[乱斗池非族系第四十一批（星张辽/SP关平/成济）]')

function prep(aiIds: string[], enemyIds: string[], seed: number) {
    const s = build(enemyIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.log = []
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.equip = {} as any; g.judgeZone = []
        g.chained = false; g.usedLimitedSkills = []; g.acquiredSkills = []
        g.kingdomOverride = undefined
        g.skillsUsedThisTurn = []
    }
    return s
}

// ── 星张辽·威风：阳面只给敌方目标加伤、阴面偷牌目标 ──
{
    const s = prep(['zhangliao_xing', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99701)
    const pEnemy: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhangliao_xing_weifeng', zhangliao_xing_weifeng_yang: true,
        zhangliao_xing_weifeng_targets: [1, 3],
        options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 0, pEnemy)
    check('威风 AI：伤害牌目标中有敌人时确认加伤', pEnemy.action === 'confirm', pEnemy)

    const pAllyOnly: any = {}
    s.generals[1].hand = [card('wf-a1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhangliao_xing_weifeng', zhangliao_xing_weifeng_yang: true,
        zhangliao_xing_weifeng_targets: [1],
        options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 0, pAllyOnly)
    check('威风 AI：目标里没有敌人时不误给队友挂加伤', pAllyOnly.action === 'decline', pAllyOnly)

    const pYang: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'zhangliao_xing_weifeng', candidateIndices: [1, 3, 4, 5], multi: true,
    } as any, 0, pYang)
    check('威风·阳 目标 AI：只给敌方目标挂下次伤害+1（多选全选敌人）',
        Array.isArray(pYang.targetIndices) && pYang.targetIndices.join(',') === '3,4,5',
        pYang)

    s.generals[3].hand = [card('wf-e1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[3].equip = {} as any
    s.generals[4].hand = [
        card('wf-e2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('wf-e3', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    const pGain: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'zhangliao_xing_weifeng_gain', candidateIndices: [1, 3, 4, 5],
    } as any, 0, pGain)
    check('威风·阴 目标 AI：优先偷敌方牌最少的目标（更易拿到关键牌）',
        pGain.targetIndex === 3, pGain)

    const pGainDecline: any = {}
    const sAlly = prep(['zhangliao_xing', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99702)
    sAlly.generals[1].hand = [card('wf-a2', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    respondChooseTarget(sAlly, AI_PLAYER_ID, {
        skillId: 'zhangliao_xing_weifeng_gain', candidateIndices: [1],
    } as any, 0, pGainDecline)
    check('威风·阴 目标 AI：不会把队友当作偷牌对象', pGainDecline.action === 'decline', pGainDecline)
}

// ── SP关平·龙吟：确认条件与弃牌取舍 ──
{
    const s = prep(['guanping_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99703)
    const gp = s.generals[0]
    gp.hand = [
        card('ly-k1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ly-k2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    const pRed: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'guanping_sp_longyin', guanping_sp_longyin_red: true,
        guanping_sp_longyin_color: 'red', guanping_sp_longyin_userIndex: 0,
        options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 0, pRed)
    check('龙吟 AI：红色【杀】可回合结束摸牌，有非关键牌可弃时确认', pRed.action === 'confirm', pRed)

    const pKeyOnly: any = {}
    gp.hand = [
        card('ly-k3', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ly-k4', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'guanping_sp_longyin', guanping_sp_longyin_red: true,
        guanping_sp_longyin_color: 'red', guanping_sp_longyin_userIndex: 0,
        options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 0, pKeyOnly)
    check('龙吟 AI：手里只剩闪/桃等关键防御牌时不弃牌发动', pKeyOnly.action === 'decline', pKeyOnly)

    const pEnemy: any = {}
    gp.hand = [
        card('ly-k5', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('ly-k6', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ]
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'guanping_sp_longyin', guanping_sp_longyin_red: true,
        guanping_sp_longyin_color: 'red', guanping_sp_longyin_userIndex: 3,
        options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 0, pEnemy)
    check('龙吟 AI：不会帮敌方【杀】减次数（不确认）', pEnemy.action === 'decline', pEnemy)

    // 黑杀：当前回合的己方角色手里还有后续【杀】才值得补次数
    s.activeGeneralIndex = 1
    s.activePlayerFaction = Faction.COOL
    s.attackUsedThisTurn = 1
    s.generals[1].hand = [card('ly-k7', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    const pBlack: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'guanping_sp_longyin', guanping_sp_longyin_red: false,
        guanping_sp_longyin_color: 'black', guanping_sp_longyin_userIndex: 1,
        options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 0, pBlack)
    check('龙吟 AI：黑色【杀】且使用者本回合还有下一张杀可出时确认',
        pBlack.action === 'confirm', pBlack)

    s.generals[1].hand = [card('ly-k8', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const pBlackNo: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'guanping_sp_longyin', guanping_sp_longyin_red: false,
        guanping_sp_longyin_color: 'black', guanping_sp_longyin_userIndex: 1,
        options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 0, pBlackNo)
    check('龙吟 AI：黑色【杀】但使用者没有后续杀时不白弃牌', pBlackNo.action === 'decline', pBlackNo)

    const sPick = prep(['guanping_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99704)
    const gp2 = sPick.generals[0]
    gp2.hand = [
        card('ly-p1', TrickCardName.IRON_CHAIN, CardSuit.CLUB, 6, CardCategory.TRICK, { trickType: 'instant' }),
        card('ly-p2', BasicCardName.ATTACK, CardSuit.HEART, 7),
    ]
    const pPick: any = {}
    respondSkillPickCard(sPick, AI_PLAYER_ID, {
        skillId: 'guanping_sp_longyin_discard', guanping_sp_longyin_color: 'red',
        candidateCardIds: gp2.hand.map((c) => c.id),
    } as any, 0, pPick)
    check('龙吟选牌 AI：同色牌优先于低价值异色牌（红杀弃红牌让使用者摸牌）',
        Array.isArray(pPick.cardIds) && pPick.cardIds[0] === 'ly-p2', pPick)

    gp2.hand = [
        card('ly-p3', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ly-p4', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    const pPickKey: any = {}
    respondSkillPickCard(sPick, AI_PLAYER_ID, {
        skillId: 'guanping_sp_longyin_discard', guanping_sp_longyin_color: 'red',
        candidateCardIds: gp2.hand.map((c) => c.id),
    } as any, 0, pPickKey)
    check('龙吟选牌 AI：同色闪也先避开，弃非关键牌', pPickKey.cardIds?.[0] === 'ly-p4', pPickKey)
}

// ── 成济·透髓：素材避开桃/闪/无懈，按目标手牌量置底 ──
{
    const s = prep(['chengji', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99705)
    const cj = s.generals[0]
    for (const slot of EQUIP_SLOT_ORDER) {
        cj.equip[slot] = card(`cj-eq-${slot}`, EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
            CardCategory.EQUIPMENT, { equipSlot: slot })
    }
    const tsA = card('ts-safe-a', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    const tsB = card('ts-safe-b', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    cj.hand = [tsA, tsB]
    const tsFoeHand = () => [
        card('ts-t1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('ts-t2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    for (const idx of [3, 4, 5]) s.generals[idx].hand = tsFoeHand()
    s.deck = Array.from({ length: 6 }, (_, i) => card(`ts-d${i}`, BasicCardName.DODGE, CardSuit.HEART, 3))
    aiAct(s, AI_PLAYER_ID)
    const tsLogText = s.log.map((e: any) => typeof e === 'string' ? e : JSON.stringify(e)).join('\n')
    check('透髓 AI：目标手牌有 2 张时置底 2 张冗余牌（需要 2 张闪）',
        tsLogText.includes('透髓') && tsLogText.includes('需要2张【闪】'),
        `hand=${JSON.stringify(cj.hand.map((c) => c.id))} log=${tsLogText.slice(-600)}`)

    const s2 = prep(['chengji', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99706)
    const cj2 = s2.generals[0]
    cj2.hand = [
        card('ts-k1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ts-k2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s2.generals[5].hand = []
    s2.deck = Array.from({ length: 6 }, (_, i) => card(`ts2-d${i}`, BasicCardName.DODGE, CardSuit.HEART, 3))
    aiAct(s2, AI_PLAYER_ID)
    const ts2Log = s2.log.map((e: any) => typeof e === 'string' ? e : JSON.stringify(e)).join('\n')
    check('透髓 AI：手里只有闪/桃等防御牌时不拿它们当置底素材',
        !ts2Log.includes('透髓') && cj2.hand.length === 2,
        `log=${ts2Log.slice(-200)} hand=${cj2.hand.map((c) => c.name)}`)
}

finishChecks('乱斗池第四十一批')