/**
 * 乱斗池非族系第四十批（陆抗 / 势魏延 / 界许褚）
 * 覆盖：恪守致命/斩杀才发动、不拆关键牌、筑围增益只给己方；
 * 壮誓选项取舍、选牌只弃废牌、饮战拆牌选高价值与目标偏好；
 * 裸衣无空栏不白开、按牌堆顶实际亮牌决定是否发动。
 */
import {
    BasicCardName, CardCategory, CardSuit, EQUIP_SLOT_ORDER, EquipmentCardName, EquipSlot,
    Faction, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { slashTargetValue } from '../../src/engine/ai-respond-helpers'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { finishJudgePhaseAndContinue } from '../../src/engine/turn-manager'
import { buildMatch as build, card, check, finishChecks, findPending } from '../harness'

console.log('[乱斗池非族系第四十批（陆抗/势魏延/界许褚）]')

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

// ── 陆抗·恪守：致命/斩杀才发动，且必须凑得出同色对 ──
{
    const s = prep(['lukang', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99601)
    s.generals[0].hp = 1
    s.generals[0].hand = [
        card('ks-a', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('ks-b', BasicCardName.ATTACK, CardSuit.DIAMOND, 8),
    ]
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'lukang_keshou', lukang_keshou_side: 'def', lukang_keshou_amount: 1,
        lukang_keshou_attackerIndex: 3, lukang_keshou_targetIndex: 0,
        options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 0, p)
    check('恪守 AI：致命伤害时弃两张同色手牌减伤', p.action === 'confirm'
        && Array.isArray(p.cardIds) && p.cardIds.length === 2, p)

    const pSmall: any = {}
    s.generals[0].hp = 3
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'lukang_keshou', lukang_keshou_side: 'def', lukang_keshou_amount: 1,
        lukang_keshou_attackerIndex: 3, lukang_keshou_targetIndex: 0,
        options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 0, pSmall)
    check('恪守 AI：普通 1 点小伤不硬拆同色对换减伤', pSmall.action === 'decline', pSmall)

    const pDiff: any = {}
    s.generals[0].hp = 1
    s.generals[0].hand = [
        card('ks-c', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('ks-d', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ]
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'lukang_keshou', lukang_keshou_side: 'def', lukang_keshou_amount: 1,
        lukang_keshou_attackerIndex: 3, lukang_keshou_targetIndex: 0,
        options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 0, pDiff)
    check('恪守 AI：凑不出同色对时不发动（不硬拆）', pDiff.action === 'decline', pDiff)

    const pAtk: any = {}
    s.generals[0].hp = 3
    s.generals[3].hp = 2
    s.generals[0].hand = [
        card('ks-e', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('ks-f', BasicCardName.ATTACK, CardSuit.HEART, 8),
    ]
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'lukang_keshou', lukang_keshou_side: 'atk', lukang_keshou_amount: 1,
        lukang_keshou_attackerIndex: 0, lukang_keshou_targetIndex: 3,
        options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 0, pAtk)
    check('恪守 AI：造成伤害可斩杀残血敌人（+1 后致命）时发动', pAtk.action === 'confirm'
        && Array.isArray(pAtk.cardIds) && pAtk.cardIds.length === 2, pAtk)

    const pAtkNo: any = {}
    s.generals[3].hp = 4
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'lukang_keshou', lukang_keshou_side: 'atk', lukang_keshou_amount: 1,
        lukang_keshou_attackerIndex: 0, lukang_keshou_targetIndex: 3,
        options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 0, pAtkNo)
    check('恪守 AI：伤害加一后仍不能斩杀（目标 4 血）时不发动', pAtkNo.action === 'decline', pAtkNo)

    // 致命伤害但唯一同色对含桃：仍可发动保命（不能因为“不拆关键牌”反而送命）
    const pKey: any = {}
    s.generals[0].hp = 1
    s.generals[0].hand = [
        card('ks-g', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('ks-h', BasicCardName.ATTACK, CardSuit.HEART, 4),
    ]
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'lukang_keshou', lukang_keshou_side: 'def', lukang_keshou_amount: 1,
        lukang_keshou_attackerIndex: 3, lukang_keshou_targetIndex: 0,
        options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 0, pKey)
    check('恪守 AI：致命时同色对含桃也宁可弃牌保命', pKey.action === 'confirm', pKey)
}

// ── 陆抗·筑围：获得判定牌即可；后续上限增益只给己方当前回合角色 ──
{
    const s = prep(['lukang', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99602)
    const pGain: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'lukang_zhuwei', lukang_zhuwei_cardId: 'zw-card',
        options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 0, pGain)
    check('筑围 AI：获得自己判定牌纯收益，确认', pGain.action === 'confirm', pGain)

    const pAllyBuff: any = {}
    s.activeGeneralIndex = 1
    s.activePlayerFaction = Faction.COOL
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'lukang_zhuwei_buff',
        options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 0, pAllyBuff)
    check('筑围增益 AI：当前回合角色是己方队友时确认加杀上限/手牌上限',
        pAllyBuff.action === 'confirm', pAllyBuff)

    const pEnemyBuff: any = {}
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'lukang_zhuwei_buff',
        options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 0, pEnemyBuff)
    check('筑围增益 AI：当前回合角色是敌方时放弃帮对手', pEnemyBuff.action === 'decline', pEnemyBuff)
}

// ── 势魏延·壮誓：选项取舍与选牌 AI ──
{
    const s = prep(['weiyan_shi', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99603)
    const w = s.generals[0]
    w.hand = [
        card('zs-1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zs-2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('zs-3', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    const pEx: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'weiyan_shi_zhuangshi_discard',
        options: [{ action: 'execute' }, { action: 'decline' }],
    } as any, 0, pEx)
    check('壮誓弃牌选项 AI：手牌≥3 且有两张以上非桃闪无懈废牌才弃牌换强中',
        pEx.action === 'execute', pEx)

    w.hand = [
        card('zs-4', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zs-5', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zs-6', TrickCardName.NEGATE, CardSuit.SPADE, 11, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    const pNo: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'weiyan_shi_zhuangshi_discard',
        options: [{ action: 'execute' }, { action: 'decline' }],
    } as any, 0, pNo)
    check('壮誓弃牌选项 AI：全是桃/闪/无懈时保留防御牌不弃', pNo.action === 'decline', pNo)

    w.hp = 3
    w.hand = [
        card('zs-7', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zs-8', TrickCardName.DUEL, CardSuit.CLUB, 9, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    const pHp: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'weiyan_shi_zhuangshi_hp',
        options: [{ action: 'lose1' }, { action: 'lose0' }],
    } as any, 0, pHp)
    check('壮誓掉血选项 AI：手里有两张进攻牌（需补出杀次数）且血线≥3 时掉 1 血',
        pHp.action === 'lose1', pHp)

    w.hp = 3
    w.hand = [card('zs-9', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const pHpNo: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'weiyan_shi_zhuangshi_hp',
        options: [{ action: 'lose1' }, { action: 'lose0' }],
    } as any, 0, pHpNo)
    check('壮誓掉血选项 AI：只有一张进攻牌（无多次杀需求）时不掉血', pHpNo.action === 'lose0', pHpNo)

    w.hand = [
        card('zs-10', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zs-11', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zs-12', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zs-13', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ]
    const pPick: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'weiyan_shi_zhuangshi_cards',
        candidateCardIds: w.hand.map((c) => c.id),
    } as any, 0, pPick)
    const picked = (pPick.cardIds ?? []).map((id: string) => w.hand.find((c) => c.id === id)?.name)
    check('壮誓选牌 AI：只弃非桃/闪/无懈的废牌，保留桃和闪',
        Array.isArray(pPick.cardIds) && pPick.cardIds.length >= 1
        && !pPick.cardIds.includes('zs-11') && !pPick.cardIds.includes('zs-12')
        && picked.every((n: any) => n === BasicCardName.ATTACK), pPick)

    w.hand = [
        card('zs-14', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zs-15', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    const pPickNo: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'weiyan_shi_zhuangshi_cards',
        candidateCardIds: w.hand.map((c) => c.id),
    } as any, 0, pPickNo)
    check('壮誓选牌 AI：候选只剩桃/闪时放弃弃牌', pPickNo.action === 'decline', pPickNo)
}

// ── 势魏延·饮战：拆牌选高价值、杀目标偏好血/牌不少自己的敌人 ──
{
    const s = prep(['weiyan_shi', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99604)
    const tgt = s.generals[3]
    const low = card('yz-low', BasicCardName.DODGE, CardSuit.HEART, 2)
    const high = card('yz-high', BasicCardName.PEACH, CardSuit.HEART, 3)
    tgt.hand = [low, high]
    tgt.equip = {} as any
    const p: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'weiyan_shi_yinzhan_discard', weiyan_shi_yinzhan_targetIndex: 3,
        candidateCardIds: [low.id, high.id],
    } as any, 0, p)
    check('饮战拆牌 AI：优先拿目标保留价值最高的牌（不再误选最便宜的牌）',
        Array.isArray(p.cardIds) && p.cardIds[0] === high.id, p)

    const src = s.generals[0]
    src.hp = 4
    const enemy = s.generals[3]
    enemy.hp = 4
    enemy.hand = [card('yz-h1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('yz-h2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    enemy.equip = {} as any
    src.hand = [card('yz-s1', BasicCardName.ATTACK, CardSuit.CLUB, 8)]
    const fewCards = slashTargetValue(s, enemy)
    src.hand = [
        card('yz-s1', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('yz-s2', BasicCardName.ATTACK, CardSuit.CLUB, 9),
        card('yz-s3', BasicCardName.ATTACK, CardSuit.SPADE, 10),
        card('yz-s4', BasicCardName.ATTACK, CardSuit.SPADE, 11),
    ]
    const manyCards = slashTargetValue(s, enemy)
    check('饮战目标 AI：自己牌数≤目标时优先选择该目标（牌数超过目标后偏好下降）',
        fewCards > manyCards + 6, `few=${fewCards} many=${manyCards}`)

    // 自己体力≤目标：加伤/乘势偏好（目标 3 血：自己 2 血触发，自己满 4 血不触发）
    src.hand = [card('yz-s1', BasicCardName.ATTACK, CardSuit.CLUB, 8)]
    enemy.hand = [card('yz-h1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    enemy.hp = 3
    src.hp = 2
    const lowHp = slashTargetValue(s, enemy)
    src.hp = 4
    const fullHp = slashTargetValue(s, enemy)
    check('饮战目标 AI：自己体力≤目标时优先选择该目标（残血乘势回血）',
        lowHp > fullHp + 6, `low=${lowHp} full=${fullHp}`)
}

// ── 界许褚·裸衣：无空栏不白开、按实际亮牌决定是否发动 ──
{
    const s = prep(['caocao', 'zhenji', 'guojia'], ['xuchu_jie', 'sunquan', 'huatuo'], 99605)
    const xc = s.generals[3]
    for (const slot of EQUIP_SLOT_ORDER) {
        xc.equip[slot] = card(`ly-eq-${slot}`, EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
            CardCategory.EQUIPMENT, { equipSlot: slot })
    }
    s.deck = [
        card('ly-d1', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('ly-d2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('ly-d3', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('ly-d4', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.DRAW
    finishJudgePhaseAndContinue(s, xc, false, false)
    check('裸衣：空白装备栏 X=0 时不弹发动确认，正常摸两张牌',
        !findPending(s, 'xuchu_jie_luoyi') && xc.hand.length === 2,
        `pending=${s.pendingResponseQueue.map((p: any) => p.context?.skillId)} hand=${xc.hand.length}`)
}

{
    const s = prep(['xuchu_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99606)
    const xc = s.generals[0]
    xc.equip = {} as any
    xc.equip[EquipSlot.WEAPON] = card('ly-w', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    xc.equip[EquipSlot.ARMOR] = card('ly-a', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    xc.hand = [card('ly-h', BasicCardName.ATTACK, CardSuit.CLUB, 7)]
    s.deck = [
        card('ly-t1', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('ly-t2', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('ly-t3', BasicCardName.ATTACK, CardSuit.SPADE, 10),
    ]
    const pYes: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'xuchu_jie_luoyi',
        options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 0, pYes)
    check('裸衣 AI：亮牌里能拿到至少两张且有攻击牌、可打到敌人时发动', pYes.action === 'confirm', pYes)

    s.deck = [
        card('ly-t4', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ly-t5', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('ly-t6', TrickCardName.NEGATE, CardSuit.SPADE, 11, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    xc.hand = [card('ly-h2', BasicCardName.DODGE, CardSuit.HEART, 4)]
    const pNo: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'xuchu_jie_luoyi',
        options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 0, pNo)
    check('裸衣 AI：亮牌全是废牌且手里没有杀/决斗时，不发动、正常摸牌', pNo.action === 'decline', pNo)

    s.deck = [
        card('ly-t7', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('ly-t8', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.ARMOR }),
        card('ly-t9', TrickCardName.NEGATE, CardSuit.SPADE, 11, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    xc.hand = [card('ly-h3', BasicCardName.ATTACK, CardSuit.CLUB, 7)]
    const pFew: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'xuchu_jie_luoyi',
        options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 0, pFew)
    check('裸衣 AI：亮牌里实际只能拿到 1 张时，不如正常摸 2 张', pFew.action === 'decline', pFew)

    for (const slot of EQUIP_SLOT_ORDER) {
        xc.equip[slot] = card(`ly-full-${slot}`, EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
            CardCategory.EQUIPMENT, { equipSlot: slot })
    }
    s.deck = [
        card('ly-t10', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('ly-t11', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ]
    xc.hand = [card('ly-h4', BasicCardName.ATTACK, CardSuit.CLUB, 7)]
    const pZero: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'xuchu_jie_luoyi',
        options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 0, pZero)
    check('裸衣 AI：空白装备栏为 0 时不发动', pZero.action === 'decline', pZero)
}

finishChecks('乱斗池第四十批')