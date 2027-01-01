/**
 * 第四十三批：陆凯玄注 / 谋吕布利驭 / 界马岱潜袭的攻略口径与 AI 内化。
 */
import {
    BasicCardName, CardCategory, CardSuit, Faction, ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import {
    respondSkillActivateConfirm, respondSkillInteractions, respondSkillPickCard,
} from '../../src/engine/ai-respond-branches'
import { handleRespond } from '../../src/engine/game-actions'
import { rememberCards } from '../../src/engine/ai-memory'
import { dealDamage } from '../../src/engine/game-actions/damage'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks, findPending } from '../harness'

console.log('[第四十三批：陆凯 / 谋吕布 / 界马岱]')

function prep(aiIds: string[], enemyIds: string[], seed: number) {
    const s = build(enemyIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.deck = []
    s.log = []
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.equip = {} as any; g.judgeZone = []
        g.chained = false; g.usedLimitedSkills = []; g.acquiredSkills = []
        g.generalPile = []
    }
    return s
}

// ── 陆凯·玄注：AI 优先置装备牌（移去所有玄注摸等量），没有装备才丢最没用手牌 ──
{
    const s = prep(['lukai', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99301)
    const lk = s.generals[0]
    const handLow = card('lk-hand-low', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const equip = card('lk-equip', 'crossbow', CardSuit.CLUB, 13, CardCategory.EQUIPMENT, { equipSlot: 'weapon' })
    lk.hand = [handLow]
    lk.equip = { weapon: equip } as any
    const pZx: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'lukai_xuanzhu_place', count: 1, candidateCardIds: [handLow.id, equip.id],
    } as any, 0, pZx)
    check('玄注选牌 AI：装备区有牌时优先置装备牌（可移去所有玄注摸等量）',
        Array.isArray(pZx.cardIds) && pZx.cardIds[0] === equip.id, pZx)

    lk.equip = {} as any
    const pZx2: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'lukai_xuanzhu_place', count: 1, candidateCardIds: [handLow.id],
    } as any, 0, pZx2)
    check('玄注选牌 AI：没有装备牌时置最没用的手牌',
        Array.isArray(pZx2.cardIds) && pZx2.cardIds[0] === handLow.id, pZx2)

    // 主动报价：手里没手牌但装备区有牌时也能发动玄注（置装备牌移去玄注摸牌）
    const sEquipOnly = prep(['lukai', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99305)
    const lkE = sEquipOnly.generals[0]
    lkE.hand = []
    lkE.equip = { weapon: card('lk-eq-only', 'crossbow', CardSuit.CLUB, 13, CardCategory.EQUIPMENT, { equipSlot: 'weapon' }) } as any
    sEquipOnly.generals[3].hand = [card('lk-eq-enemy', BasicCardName.DODGE, CardSuit.HEART, 2)]
    sEquipOnly.generals[1].faction = Faction.WARM
    aiPlayOne(sEquipOnly, AI_PLAYER_ID)
    check('玄注报价：手牌为 0 但装备区有牌时仍会报价发动玄注',
        !!findPending(sEquipOnly, 'lukai_xuanzhu_place'),
        sEquipOnly.pendingResponseQueue.map((p: any) => p.context?.skillId ?? p.type))
}

// ── 谋吕布·利驭：有装备才发动（纯手牌会让对面白摸一张），拿牌优先装备区 ──
{
    const s = prep(['caocao', 'zhenji', 'guojia'], ['lvbu_mou', 'sunquan', 'huatuo'], 99302)
    const victim = s.generals[0]
    const equip = card('ly-equip-armor', 'bagua', CardSuit.SPADE, 2, CardCategory.EQUIPMENT, { equipSlot: 'armor' })
    const lowHand = card('ly-hand-low', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const peach = card('ly-hand-peach', BasicCardName.PEACH, CardSuit.HEART, 3)
    victim.hp = 4; victim.maxHp = 4
    victim.hand = [lowHand, peach]
    victim.equip = { armor: equip } as any
    const pConfirm: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'lvbu_mou_liyu', lvbu_liyu_targetIndex: 0, lvbu_mou_liyu_gainCount: 2,
    } as any, 0, pConfirm)
    check('利驭确认 AI：目标有装备区牌时发动（优先拿装备触发决斗）',
        pConfirm.action === 'confirm', pConfirm)

    const pPick1: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'lvbu_mou_liyu_pick', count: 1,
        lvbu_liyu_targetIndex: 0, lvbu_mou_liyu_gainCount: 1,
        candidateCardIds: [lowHand.id, peach.id, equip.id],
    } as any, 0, pPick1)
    check('利驭选牌 AI：拿 1 张时优先拿装备牌（不拿低价值手牌）',
        Array.isArray(pPick1.cardIds) && pPick1.cardIds.includes(equip.id)
        && !pPick1.cardIds.includes(lowHand.id), pPick1)
    const pPick2: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'lvbu_mou_liyu_pick', count: 2,
        lvbu_liyu_targetIndex: 0, lvbu_mou_liyu_gainCount: 2,
        candidateCardIds: [lowHand.id, peach.id, equip.id],
    } as any, 0, pPick2)
    check('利驭选牌 AI：拿多张时先拿装备，再拿价值最高的手牌（桃）',
        Array.isArray(pPick2.cardIds) && pPick2.cardIds.length === 2
        && pPick2.cardIds.includes(equip.id) && pPick2.cardIds.includes(peach.id)
        && !pPick2.cardIds.includes(lowHand.id), pPick2)

    victim.equip = {} as any
    victim.hand = [lowHand, peach]
    const pDecline: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'lvbu_mou_liyu', lvbu_liyu_targetIndex: 0, lvbu_mou_liyu_gainCount: 2,
    } as any, 0, pDecline)
    check('利驭确认 AI：目标没有装备且不能击杀时放弃（不白让对面摸牌）',
        pDecline.action === 'decline', pDecline)
}

// ── 界马岱·潜袭：有伤害牌才发动；展示伤害牌（红杀优先）让本回合伤害+1 ──
{
    const s = prep(['madai', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99303)
    const md = s.generals[0]
    s.deck = [] // 界马岱是从手牌展示，不依赖牌堆
    md.hand = [
        card('qx-s1', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('qx-s2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('qx-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
    ]
    const pConfirm: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'madai_qianxi', madai_qianxi_candidates: [3, 4],
    } as any, 0, pConfirm)
    check('潜袭确认 AI：手牌有【杀】时即使牌堆为空也发动',
        pConfirm.action === 'confirm', pConfirm)

    const pPick: any = {}
    respondSkillInteractions(s, AI_PLAYER_ID, {
        type: ResponseType.SKILL_QIANXI_PICK, targetGeneralIndex: 0, context: {},
    } as any, {
        candidateCardIds: md.hand.map(c => c.id),
    } as any, 0, pPick, [], {})
    check('潜袭选牌 AI：从候选手牌中挑可造成伤害的牌（红【杀】优先，不因缺 candidateIndices 放弃）',
        Array.isArray(pPick.cardIds) && pPick.cardIds[0] === 'qx-s1', pPick)

    const arrows = card('qx-arrows', TrickCardName.ARROWS, CardSuit.HEART, 1, CardCategory.TRICK)
    md.hand = [card('qx-s3', BasicCardName.ATTACK, CardSuit.SPADE, 8), arrows]
    const pPickAoe: any = {}
    respondSkillInteractions(s, AI_PLAYER_ID, {
        type: ResponseType.SKILL_QIANXI_PICK, targetGeneralIndex: 0, context: {},
    } as any, {
        candidateCardIds: md.hand.map(c => c.id),
    } as any, 0, pPickAoe, [], {})
    check('潜袭选牌 AI：有【万箭齐发】时优先展示 AOE 收益比单【杀】高',
        Array.isArray(pPickAoe.cardIds) && pPickAoe.cardIds[0] === arrows.id, pPickAoe)

    md.hand = [card('qx-d2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = [card('qx-deck', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const pDecline: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'madai_qianxi', madai_qianxi_candidates: [3, 4],
    } as any, 0, pDecline)
    check('潜袭确认 AI：手牌没有伤害牌时放弃（不把潜袭浪费在断杀回合）',
        pDecline.action === 'decline', pDecline)

    // 引擎选牌结算：展示红杀后封距离 1 敌人的红色手牌，并记录 qianxiCardId
    const s2 = prep(['madai', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99304)
    const md2 = s2.generals[0]
    md2.hand = [card('qx-s4', BasicCardName.ATTACK, CardSuit.HEART, 7)]
    s2.pendingResponseQueue = [{
        type: ResponseType.SKILL_QIANXI_PICK, targetGeneralIndex: 0,
        context: { candidateCardIds: ['qx-s4'] },
    }] as any
    handleRespond(s2, AI_PLAYER_ID, { cardIds: ['qx-s4'] } as any)
    check('潜袭结算：展示红牌后距离 1 其他角色被封红色手牌，并记录展示牌 id',
        md2.qianxiCardId === 'qx-s4'
        && s2.generals.some((g, i) => i !== 0 && g.qianxiColor === 'red')
        && s2.generals.filter((g, i) => i !== 0 && s2.generals[i] && g.qianxiColor === 'red').length > 0,
        { qianxiCardId: md2.qianxiCardId, colors: s2.generals.map((g, i) => i === 0 ? '-' : g.qianxiColor) })
}

// ── 潜袭选牌颜色：目标已知手牌以黑杀/锦囊为主时封黑，已知红防御（闪/桃）多时封红 ──
{
    const s3 = prep(['madai', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99307)
    const md3 = s3.generals[0]
    md3.faction = Faction.COOL
    const foe1 = s3.generals[1]
    foe1.faction = Faction.WARM
    const foeBlack = card('qx-foe-black', BasicCardName.ATTACK, CardSuit.SPADE, 5)
    foe1.hand = [foeBlack]
    rememberCards(s3, 1, [foeBlack], 'test')
    md3.hand = [
        card('qx-r-slash', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('qx-b-slash', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ]
    const pPickBlack: any = {}
    respondSkillInteractions(s3, AI_PLAYER_ID, {
        type: ResponseType.SKILL_QIANXI_PICK, targetGeneralIndex: 0, context: {},
    } as any, {
        candidateCardIds: md3.hand.map(c => c.id),
    } as any, 0, pPickBlack, [], {})
    check('潜袭选牌 AI：目标已知黑杀为主时展示黑牌封黑',
        Array.isArray(pPickBlack.cardIds) && pPickBlack.cardIds[0] === 'qx-b-slash', pPickBlack)

    const s4 = prep(['madai', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99308)
    const md4 = s4.generals[0]
    md4.faction = Faction.COOL
    const foe2 = s4.generals[1]
    foe2.faction = Faction.WARM
    const foeDodge = card('qx-foe-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)
    foe2.hand = [foeDodge]
    rememberCards(s4, 1, [foeDodge], 'test')
    md4.hand = [
        card('qx-r2-slash', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('qx-b2-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ]
    const pPickRed: any = {}
    respondSkillInteractions(s4, AI_PLAYER_ID, {
        type: ResponseType.SKILL_QIANXI_PICK, targetGeneralIndex: 0, context: {},
    } as any, {
        candidateCardIds: md4.hand.map(c => c.id),
    } as any, 0, pPickRed, [], {})
    check('潜袭选牌 AI：目标已知留闪（红防御）时展示红牌封红',
        Array.isArray(pPickRed.cardIds) && pPickRed.cardIds[0] === 'qx-r2-slash', pPickRed)
}

// ── 陆凯·玄注：只能在“使用”基本牌时发动，不能用于“打出”（决斗/南蛮/万箭） ──
{
    const sDuel = prep(['lukai', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99306)
    const lkD = sDuel.generals[0]
    lkD.hand = [card('xz-duel', BasicCardName.DODGE, CardSuit.HEART, 2)]
    sDuel.pendingResponseQueue = [{
        type: ResponseType.ATTACK_DUEL, targetGeneralIndex: 0,
        context: { initiatorGeneralIndex: 3, duelTargetIndex: 3, requiredAttacks: 1, attacksReceived: 0 },
    }] as any
    const rDuel: any = handleRespond(sDuel, AI_PLAYER_ID, { action: 'lukai_xuanzhu', cardId: 'xz-duel' } as any)
    check('玄注：决斗要求“打出”【杀】时不能发动玄注',
        !!rDuel && 'error' in rDuel && lkD.hand.some(c => c.id === 'xz-duel')
        && (lkD.generalPile ?? []).length === 0,
        { res: rDuel, hand: lkD.hand.map(c => c.id) })

    const sArrow = prep(['lukai', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99307)
    const lkA = sArrow.generals[0]
    lkA.hand = [card('xz-arrow', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    sArrow.pendingResponseQueue = [{
        type: ResponseType.AOE_DODGE, targetGeneralIndex: 0,
        context: { sourceGeneralIndex: 3, sourceCardId: 'arrow-card', trickCardName: TrickCardName.ARROWS },
    }] as any
    const rArrow: any = handleRespond(sArrow, AI_PLAYER_ID, { action: 'lukai_xuanzhu', cardId: 'xz-arrow' } as any)
    check('玄注：万箭齐发要求“打出”【闪】时不能发动玄注',
        !!rArrow && 'error' in rArrow && lkA.hand.some(c => c.id === 'xz-arrow')
        && (lkA.generalPile ?? []).length === 0,
        { res: rArrow, hand: lkA.hand.map(c => c.id) })
}

// ── 谋吕布·无双②：对方使用/打出过【闪】或【杀】时不再 +1 ──
{
    const s = prep(['lvbu_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99308)
    const lv = s.generals[0]
    const target = s.generals[3]
    lv.hp = 5; lv.maxHp = 5; target.hp = 4; target.maxHp = 4
    // 目标对同一张【杀】已使用过一张【闪】（如无双①需要两张但没凑够）：此次伤害不再 +1
    target.wushuangRespondedKey = 'ws-responded'
    dealDamage(s, lv, target, 1, 'ws-responded', { fromSlash: true })
    check('无双②：对方对同一张【杀】已使用/打出过【闪】时不再 +1 伤害',
        target.hp === 3, { hp: target.hp })

    const s2 = prep(['lvbu_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99309)
    const lv2 = s2.generals[0]
    const t2 = s2.generals[3]
    lv2.hp = 5; lv2.maxHp = 5; t2.hp = 4; t2.maxHp = 4
    dealDamage(s2, lv2, t2, 1, 'ws-unresponded', { fromSlash: true })
    check('无双②：对方未使用/打出【闪】时此【杀】伤害 +1（每回合一次）',
        t2.hp === 2, { hp: t2.hp })

    // 响应链把标记写到目标武将上（未凑够所需闪数时仍记一次已响应）
    const s3 = prep(['lvbu_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99310)
    const lv3 = s3.generals[0]
    const t3 = s3.generals[3]
    const slashCard = card('ws-real-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    t3.hand = [card('ws-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s3.pendingResponseQueue = [{
        type: ResponseType.DODGE, targetGeneralIndex: 3,
        context: {
            attackerGeneralIndex: 0, attackCard: slashCard,
            requiredDodges: 2, dodgesReceived: 0,
        },
    }] as any
    handleRespond(s3, HUMAN_PLAYER_ID, { cardId: 'ws-dodge' } as any)
    check('无双②：目标使用一张【闪】后即记录已响应这张【杀】（即使还差一张闪）',
        t3.wushuangRespondedKey === slashCard.id && lv3.alive,
        { key: t3.wushuangRespondedKey, ls: s3.log.slice(-3) })
}

finishChecks('第四十三批')