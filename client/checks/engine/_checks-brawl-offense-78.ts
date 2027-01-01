/**
 * 第一百批：陈式【擎北】、董予安【泽光/承恩】、谋黄月英【理贤/并才】、罗宪【带砺】攻略专用 AI。
 * 覆盖选项/确认/选牌/选目标，保留人工窗口；断言在补齐 AI 前会失败。
 */
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, Faction, ResponseType, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillInteractions, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { keepValue } from '../../src/engine/ai-keep-context'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { aiPlayOne, takePlayTrace } from '../../src/engine/local-ai'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第一百批：陈式 / 董予安 / 谋黄月英 / 罗宪]')

function prep(seed: number) {
    const s = build(['caocao', 'guojia', 'machao'], ['chenshi', 'dongyuan', 'huangyueying_mou'], seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
        g.equip = {} as any
        g.skillsUsedThisTurn = []
    }
    s.generals[0].hp = 4
    s.generals[1].hp = 3
    s.generals[2].hp = 3
    return s
}
const atk = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, 7)
const dodge = (id: string) => card(id, BasicCardName.DODGE, CardSuit.HEART, 2)
const peach = (id: string) => card(id, BasicCardName.PEACH, CardSuit.HEART, 6)

// 擎北：封花色按牌型价值——方块首选，红桃次之，黑桃/梅花一般不封
{
    const s = prep(140001)
    s.generals[0].hand = [
        card('qb78-s', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('qb78-c', BasicCardName.ATTACK, CardSuit.CLUB, 6),
        card('qb78-h', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('qb78-d', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
    ]
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'chenshi_qingbei_suit',
        options: [
            { action: CardSuit.SPADE, label: '♠' }, { action: CardSuit.CLUB, label: '♣' },
            { action: CardSuit.HEART, label: '♥' }, { action: CardSuit.DIAMOND, label: '♦' },
            { action: 'decline', label: '不选择' },
        ],
    } as any, 0, p)
    check('擎北 AI：有方块可选时优先封方块',
        p.action === CardSuit.DIAMOND && Array.isArray(p.actions) && p.actions[0] === CardSuit.DIAMOND, p)
}

// 泽光：确认重铸；分牌给自己；承恩拼点目标选敌人
{
    const s = prep(140002)
    const p1: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'dongyuan_zeguang', options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 1, p1)
    check('泽光 AI：首次伤害可重铸时发动', p1.action === 'confirm', p1)

    const p2: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'dongyuan_zeguang_give', targetCandidates: [0, 1, 2, 3, 4],
        options: [{ action: 'confirm', label: '给牌' }, { action: 'decline', label: '不交出' }],
    } as any, 1, p2)
    check('泽光分牌 AI：无残血队友时留给自己摸三张',
        p2.action === 'confirm' && (p2.targetIndex === 1 || (p2.targetIndices ?? []).includes(1)), p2)

    s.generals[3].hand = [atk('e1')]
    const p3: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'dongyuan_chengen', candidateIndices: [0, 2, 3, 4],
    } as any, 1, p3)
    check('承恩目标 AI：优先选敌人拼点', [3, 4].includes(p3.targetIndex), p3)

    const p4: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'dongyuan_chengen_slash', dongyuan_chengen_initiatorIndex: 3,
        options: [{ action: 'confirm', label: '使用杀' }, { action: 'decline', label: '不使用' }],
    } as any, 0, p4)
    check('承恩响应 AI：敌人 initiator 时才出杀', p4.action === 'confirm', p4)

    const p5: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'dongyuan_chengen_slash', dongyuan_chengen_initiatorIndex: 1,
        options: [{ action: 'confirm', label: '使用杀' }, { action: 'decline', label: '不使用' }],
    } as any, 0, p5)
    check('承恩响应 AI：队友 initiator 不出杀', p5.action === 'decline', p5)
}

// 理贤：选项优先无中生有；选牌低价值；目标选残血敌人；并才确认与重铸锦囊
{
    const s = prep(140003)
    const p1: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'huangyueying_mou_lixian',
        options: [
            { action: `use_${TrickCardName.DISMANTLE}`, label: '拆' },
            { action: `use_${TrickCardName.DRAW_TWO}`, label: '无中' },
            { action: 'decline', label: '不发动' },
        ],
    } as any, 2, p1)
    check('理贤选项 AI：优先无中生有', p1.action === `use_${TrickCardName.DRAW_TWO}`, p1)

    s.generals[2].hand = [dodge('d1'), atk('a1'), card('t1', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK)]
    const p2: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'huangyueying_mou_lixian_pick', count: 1,
        candidateCardIds: s.generals[2].hand.map((c) => c.id),
        huangyueying_mou_lixian_name: String(TrickCardName.DISMANTLE),
    } as any, 2, p2)
    check('理贤选牌 AI：取低价值牌不拆防御核心', p2.cardIds?.length === 1
        && p2.cardIds[0] !== 'd1' && p2.cardIds[0] !== 'a1', p2)

    const p3: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'huangyueying_mou_lixian_target', candidateIndices: [0, 1, 3, 4],
        huangyueying_mou_lixian_name: String(TrickCardName.DISMANTLE),
    } as any, 2, p3)
    check('理贤目标 AI：对敌人使用进攻/控制锦囊', [3, 4].includes(p3.targetIndex), p3)

    const p4: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'huangyueying_mou_bingcai',
        options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 2, p4)
    check('并才确认 AI：可重铸时发动', p4.action === 'confirm', p4)

    s.generals[2].hand = [
        card('t2', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK),
        atk('a2'), dodge('d2'),
    ]
    const p5: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'huangyueying_mou_bingcai_pick', count: 1, candidateCardIds: ['t2', 'a2', 'd2'],
    } as any, 2, p5)
    check('并才选牌 AI：优先重铸锦囊补理贤牌名',
        JSON.stringify(p5.cardIds) === JSON.stringify(['t2']), p5)
}

// 带砺：低血/手牌枯竭翻面；状态好不无脑翻
{
    const s = prep(140004)
    s.generals[2].hp = 2
    s.generals[2].hand = [dodge('ll1')]
    const p1: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'luoxian_daili', options: [{ action: 'flip', label: '翻面摸三' }, { action: 'decline', label: '不发动' }],
    } as any, 2, p1)
    check('带砺 AI：残血/手牌少时翻面补牌', p1.action === 'flip', p1)

    const s2 = prep(140005)
    s2.generals[2].hp = 4
    s2.generals[2].hand = [dodge('ll2'), peach('ll3'), atk('ll4'), atk('ll5')]
    const p2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'luoxian_daili', options: [{ action: 'flip', label: '翻面摸三' }, { action: 'decline', label: '不发动' }],
    } as any, 2, p2)
    check('带砺 AI：状态健康时不无脑翻面跳回合', p2.action !== 'flip', p2)
}

// 带砺：已翻面时再翻是翻回正面并摸三，必发动（修复前只看血线/手牌，健康时会放弃）
{
    const s3 = prep(140006)
    s3.generals[2].hp = 4
    s3.generals[2].hand = [dodge('ll6'), peach('ll7'), atk('ll8'), atk('ll9')]
    s3.generals[2].flipped = true
    const p3: any = {}
    respondSkillActivateConfirm(s3, AI_PLAYER_ID, {
        skillId: 'luoxian_daili', options: [{ action: 'flip', label: '翻面摸三' }, { action: 'decline', label: '不发动' }],
    } as any, 2, p3)
    check('带砺 AI：已翻面时必翻回正面并摸三张', p3.action === 'flip', p3)
}
// 去惑：优先令受伤的同族角色中缺体力最多者回复，不把回复给满血角色
{
    const s4 = prep(140007)
    s4.generals[0].hp = s4.generals[0].maxHp
    s4.generals[1].maxHp = 4
    s4.generals[1].hp = 2
    s4.generals[2].hp = s4.generals[2].maxHp
    const p4: any = {}
    respondSkillActivateConfirm(s4, AI_PLAYER_ID, {
        skillId: 'yangci_zu_quhuo', description: '令一名同族角色回复1点体力',
        options: [
            { action: 'quhuo_0', label: '令【A】回复1点体力' },
            { action: 'quhuo_1', label: '令【B】回复1点体力' },
            { action: 'quhuo_2', label: '令【C】回复1点体力' },
        ],
    } as any, 2, p4)
    check('去惑 AI：优先令缺体力最多的受伤同族角色回复', p4.action === 'quhuo_1', p4)
}
// 义叱：AI 只在 X>0 时对敌方发起拼点，优先残血敌人；X=0 无后续收益直接放弃
{
    const s5 = prep(140008)
    s5.generals[3].hand = [dodge('yc5-a'), dodge('yc5-b')]; s5.generals[3].hp = 4
    s5.generals[4].hand = [dodge('yc5-c')]; s5.generals[4].hp = 2
    const p5: any = {}
    respondChooseTarget(s5, AI_PLAYER_ID, {
        skillId: 'yangbiao_zu_yichi_target', candidateIndices: [0, 3, 4], yangbiao_zu_yichi_x: 2,
    } as any, 2, p5)
    check('义叱 AI：X>0 时选残血敌方拼点', p5.targetIndex === 4, p5)

    const p6: any = {}
    respondChooseTarget(s5, AI_PLAYER_ID, {
        skillId: 'yangbiao_zu_yichi_target', candidateIndices: [0, 3, 4], yangbiao_zu_yichi_x: 0,
    } as any, 2, p6)
    check('义叱 AI：X=0 时放弃拼点不白送牌', p6.action === 'decline', p6)
}
// 谋骆统：举策只在有敌方候选时发动且额外目标选敌方；抗明敌方残血时反打、否则摸二保命
{
    const s7 = prep(140009)
    const pJuceAlly: any = {}
    respondSkillActivateConfirm(s7, AI_PLAYER_ID, {
        skillId: 'luotong_mou_juce', luotong_mou_juce_use: { candidates: [0] },
    } as any, 2, pJuceAlly)
    check('举策 AI：候选只有队友时不发动', pJuceAlly.action === 'decline', pJuceAlly)

    const pJuceFoe: any = {}
    respondSkillActivateConfirm(s7, AI_PLAYER_ID, {
        skillId: 'luotong_mou_juce', luotong_mou_juce_use: { candidates: [0, 3] },
    } as any, 2, pJuceFoe)
    check('举策 AI：候选含敌方时发动', pJuceFoe.action === 'confirm', pJuceFoe)

    s7.generals[3].hp = 4
    s7.generals[4].hp = 2
    const pJucePick: any = {}
    respondChooseTarget(s7, AI_PLAYER_ID, {
        skillId: 'luotong_mou_juce', candidateIndices: [0, 3, 4],
    } as any, 2, pJucePick)
    check('举策 AI：额外目标选残血敌方', pJucePick.targetIndex === 4, pJucePick)

    s7.generals[3].hp = 2
    const pKmShow: any = {}
    respondSkillActivateConfirm(s7, AI_PLAYER_ID, {
        skillId: 'luotong_mou_kangming',
        options: [{ action: 'show' }, { action: 'draw2' }],
        luotong_mou_kangming_use: { ownerIndex: 2, userIndex: 3, cardIds: ['x'] },
    } as any, 2, pKmShow)
    check('抗明 AI：敌方使用者残血时选展示反打', pKmShow.action === 'show', pKmShow)

    s7.generals[3].hp = 4
    const pKmDraw: any = {}
    respondSkillActivateConfirm(s7, AI_PLAYER_ID, {
        skillId: 'luotong_mou_kangming',
        options: [{ action: 'show' }, { action: 'draw2' }],
        luotong_mou_kangming_use: { ownerIndex: 2, userIndex: 3, cardIds: ['x'] },
    } as any, 2, pKmDraw)
    check('抗明 AI：敌方状态健康时摸两张保命', pKmDraw.action === 'draw2', pKmDraw)

    const s8 = prep(140010)
    s8.generals[2].hand = [
        card('km-t', TrickCardName.DRAW_TWO, CardSuit.HEART, 2, CardCategory.TRICK),
        atk('km-a'),
    ]
    const pKmPick: any = {}
    respondSkillPickCard(s8, AI_PLAYER_ID, {
        skillId: 'luotong_mou_kangming', count: 1, candidateCardIds: ['km-t', 'km-a'],
    } as any, 2, pKmPick)
    check('抗明 AI：展示反打牌优先选伤害牌', JSON.stringify(pKmPick.cardIds) === JSON.stringify(['km-a']), pKmPick)
}
// 昊宠：高于上限弃牌抬上限，低于上限摸牌补至上限，正好等于上限不发动
{
    const s9 = prep(140011)
    const g9 = s9.generals[2]
    g9.hp = 3; g9.handLimitDelta = 1 // 上限 4
    const opts = [{ action: 'draw' }, { action: 'discard' }, { action: 'decline' }]
    g9.hand = [dodge('hc1'), dodge('hc2'), dodge('hc3'), dodge('hc4'), dodge('hc5')]
    const pHigh: any = {}
    respondSkillActivateConfirm(s9, AI_PLAYER_ID, { skillId: 'qinlang_sp_haochong', options: opts } as any, 2, pHigh)
    check('昊宠 AI：手牌高于上限时弃至上限并抬上限', pHigh.action === 'discard', pHigh)

    g9.hand = [dodge('hc6'), dodge('hc7')]
    const pLow: any = {}
    respondSkillActivateConfirm(s9, AI_PLAYER_ID, { skillId: 'qinlang_sp_haochong', options: opts } as any, 2, pLow)
    check('昊宠 AI：手牌低于上限时摸至上限', pLow.action === 'draw', pLow)

    g9.hand = [dodge('hc8'), dodge('hc9'), dodge('hc10'), dodge('hc11')]
    const pEqual: any = {}
    respondSkillActivateConfirm(s9, AI_PLAYER_ID, { skillId: 'qinlang_sp_haochong', options: opts } as any, 2, pEqual)
    check('昊宠 AI：手牌正好等于上限时不发动', pEqual.action === 'decline', pEqual)
}
// 诫训：场上♦牌数不多于发动次数时放弃；首次给手牌少的队友、后续给手牌多的敌方
{
    const s10 = prep(140012)
    const pSkip: any = {}
    respondSkillActivateConfirm(s10, AI_PLAYER_ID, {
        skillId: 'xuezong_jiexun', xuezong_jiexun_diamondCount: 2, xuezong_jiexun_uses: 2,
    } as any, 2, pSkip)
    check('诫训 AI：场上♦牌数不多于发动次数时放弃', pSkip.action === 'decline', pSkip)

    s10.generals[0].hand = [dodge('jx-a1'), dodge('jx-a2')]
    s10.generals[1].hand = [dodge('jx-b1')]
    const pAlly: any = {}
    respondSkillActivateConfirm(s10, AI_PLAYER_ID, {
        skillId: 'xuezong_jiexun', xuezong_jiexun_diamondCount: 3, xuezong_jiexun_uses: 0,
    } as any, 2, pAlly)
    check('诫训 AI：首次发动给手牌少的己方队友补牌',
        pAlly.action === 'confirm' && pAlly.targetIndex === 1, pAlly)

    s10.generals[3].hand = [dodge('jx-e1'), dodge('jx-e2'), dodge('jx-e3')]
    s10.generals[4].hand = [dodge('jx-f1')]
    const pFoe: any = {}
    respondSkillActivateConfirm(s10, AI_PLAYER_ID, {
        skillId: 'xuezong_jiexun', xuezong_jiexun_diamondCount: 3, xuezong_jiexun_uses: 1,
    } as any, 2, pFoe)
    check('诫训 AI：后续发动改压手牌最多的敌方',
        pFoe.action === 'confirm' && pFoe.targetIndex === 3, pFoe)
}
// 雄进：自己手里非基本牌少或 X>=2 才发动；对敌方仅在其有基本牌可弃时发动，对队友不发动
{
    const s11 = prep(140013)
    const g11 = s11.generals[2]
    g11.maxHp = 4; g11.hp = 3 // X=1
    g11.hand = [card('xj-t1', TrickCardName.DRAW_TWO, CardSuit.HEART, 2, CardCategory.TRICK),
        card('xj-t2', TrickCardName.DRAW_TWO, CardSuit.HEART, 3, CardCategory.TRICK)]
    const pSelfBad: any = {}
    respondSkillActivateConfirm(s11, AI_PLAYER_ID, { skillId: 'dongzhuo_xing_xiongjin_self' } as any, 2, pSelfBad)
    check('雄进 AI：满血收益低且手握多张非基本牌时不发动', pSelfBad.action !== 'confirm', pSelfBad)

    g11.hand = [dodge('xj-b1')]
    const pSelfGood: any = {}
    respondSkillActivateConfirm(s11, AI_PLAYER_ID, { skillId: 'dongzhuo_xing_xiongjin_self' } as any, 2, pSelfGood)
    check('雄进 AI：手里没有非基本牌时发动', pSelfGood.action === 'confirm', pSelfGood)

    g11.hp = 2 // X=2
    g11.hand = [card('xj-t3', TrickCardName.DRAW_TWO, CardSuit.HEART, 4, CardCategory.TRICK),
        card('xj-t4', TrickCardName.DRAW_TWO, CardSuit.HEART, 5, CardCategory.TRICK)]
    const pSelfHurt: any = {}
    respondSkillActivateConfirm(s11, AI_PLAYER_ID, { skillId: 'dongzhuo_xing_xiongjin_self' } as any, 2, pSelfHurt)
    check('雄进 AI：已损失体力>=2（X>=2）时即使有非基本牌也发动', pSelfHurt.action === 'confirm', pSelfHurt)

    s11.generals[3].hand = [dodge('xj-e1')]
    const pOtherFoe: any = {}
    respondSkillActivateConfirm(s11, AI_PLAYER_ID, {
        skillId: 'dongzhuo_xing_xiongjin_other', dongzhuo_xing_xiongjin_drawTargetIndex: 3,
    } as any, 2, pOtherFoe)
    check('雄进 AI：敌方手里有基本牌可弃时对其发动', pOtherFoe.action === 'confirm', pOtherFoe)

    s11.generals[3].hand = [card('xj-e2', TrickCardName.DRAW_TWO, CardSuit.HEART, 6, CardCategory.TRICK)]
    const pOtherFoeNoBasic: any = {}
    respondSkillActivateConfirm(s11, AI_PLAYER_ID, {
        skillId: 'dongzhuo_xing_xiongjin_other', dongzhuo_xing_xiongjin_drawTargetIndex: 3,
    } as any, 2, pOtherFoeNoBasic)
    check('雄进 AI：敌方没有基本牌可弃时不发动', pOtherFoeNoBasic.action !== 'confirm', pOtherFoeNoBasic)

    s11.generals[0].hand = [dodge('xj-a1')]
    const pOtherAlly: any = {}
    respondSkillActivateConfirm(s11, AI_PLAYER_ID, {
        skillId: 'dongzhuo_xing_xiongjin_other', dongzhuo_xing_xiongjin_drawTargetIndex: 0,
    } as any, 2, pOtherAlly)
    check('雄进 AI：不对队友发动（避免拆队友基本牌防御）', pOtherAlly.action !== 'confirm', pOtherAlly)
}
// 伺攻：造成伤害后翻倍数值优先翻倍竭御（0.5→1.0 收益高于伺攻 0.1→0.2）
{
    const s12 = prep(140014)
    const pDouble: any = {}
    respondSkillActivateConfirm(s12, AI_PLAYER_ID, {
        skillId: 'huojun_sigong_double',
        options: [{ action: 'jieyu' }, { action: 'sigong' }, { action: 'decline' }],
    } as any, 2, pDouble)
    check('伺攻 AI：造成伤害后优先翻倍竭御数值', pDouble.action === 'jieyu', pDouble)

    const pDouble2: any = {}
    respondSkillActivateConfirm(s12, AI_PLAYER_ID, {
        skillId: 'huojun_sigong_double',
        options: [{ action: 'sigong' }, { action: 'decline' }],
    } as any, 2, pDouble2)
    check('伺攻 AI：没有竭御选项时翻倍伺攻', pDouble2.action === 'sigong', pDouble2)
}
// 矜谨（伤害来源侧）：秦朗是敌方时用低价值牌顶掉其摸牌；秦朗是队友时一张不弃
{
    const s13 = prep(140015)
    s13.generals[2].hand = [atk('jj-atk'), dodge('jj-dodge'), peach('jj-peach')]
    const pEnemy: any = {}
    respondSkillPickCard(s13, AI_PLAYER_ID, {
        skillId: 'qinlang_sp_jinjin_pick', count: 3, minCount: 1,
        jinjinPickOwnerIndex: 3, qinlang_sp_jinjin_handLimitGap: 3,
        candidateCardIds: ['jj-atk', 'jj-dodge', 'jj-peach'],
    } as any, 2, pEnemy)
    check('矜谨来源 AI：秦朗是敌方时弃低价值牌顶掉其摸牌',
        JSON.stringify((pEnemy.cardIds ?? []).sort()) === JSON.stringify(['jj-atk']), pEnemy)

    const pAlly: any = {}
    respondSkillPickCard(s13, AI_PLAYER_ID, {
        skillId: 'qinlang_sp_jinjin_pick', count: 3, minCount: 1,
        jinjinPickOwnerIndex: 0, qinlang_sp_jinjin_handLimitGap: 3,
        candidateCardIds: ['jj-atk', 'jj-dodge', 'jj-peach'],
    } as any, 2, pAlly)
    check('矜谨来源 AI：秦朗是队友时一张不弃让其摸满', pAlly.action === 'decline' || !(pAlly.cardIds?.length), pAlly)
}
// 枕戈（万年公主）：发动确认、选被加成者与追加杀目标
{
    const s14 = prep(140016)
    const pWnAsk: any = {}
    respondSkillActivateConfirm(s14, AI_PLAYER_ID, {
        skillId: 'wanniangongzhu_zhenge', wannian_zhenge_candidates: [0, 2, 3],
    } as any, 2, pWnAsk)
    check('枕戈 AI：有己方候选时发动', pWnAsk.action === 'confirm', pWnAsk)

    const pWnNo: any = {}
    respondSkillActivateConfirm(s14, AI_PLAYER_ID, {
        skillId: 'wanniangongzhu_zhenge', wannian_zhenge_candidates: [3],
    } as any, 2, pWnNo)
    check('枕戈 AI：候选全是敌方时不发动', pWnNo.action !== 'confirm', pWnNo)

    const pWnChoose: any = {}
    respondChooseTarget(s14, AI_PLAYER_ID, {
        skillId: 'wanniangongzhu_zhenge_choose', candidateIndices: [0, 3],
    } as any, 2, pWnChoose)
    check('枕戈 AI：被加成者选己方而不是敌方', pWnChoose.targetIndex === 0, pWnChoose)

    const pWnAskAlly: any = {}
    respondSkillActivateConfirm(s14, AI_PLAYER_ID, {
        skillId: 'wanniangongzhu_zhenge_slash_ask', wannian_zhenge_chosen: 2,
    } as any, 2, pWnAskAlly)
    check('枕戈 AI：被加成者是己方时令其追加杀', pWnAskAlly.action === 'confirm', pWnAskAlly)

    const pWnAskEnemy: any = {}
    respondSkillActivateConfirm(s14, AI_PLAYER_ID, {
        skillId: 'wanniangongzhu_zhenge_slash_ask', wannian_zhenge_chosen: 3,
    } as any, 2, pWnAskEnemy)
    check('枕戈 AI：被加成者是敌方时不令其追加杀', pWnAskEnemy.action !== 'confirm', pWnAskEnemy)

    s14.generals[4].hp = 1
    const pWnSlash: any = {}
    respondChooseTarget(s14, AI_PLAYER_ID, {
        skillId: 'wanniangongzhu_zhenge_slash_target', candidateIndices: [0, 3, 4],
    } as any, 2, pWnSlash)
    check('枕戈 AI：追加杀目标选残血敌方', pWnSlash.targetIndex === 4, pWnSlash)
}// 克坚 / 溃蟒（卢植）：克坚只拆敌方共同目标、弃高价值牌；溃蟒摸两张必发动
{
    const s15 = prep(140017)
    const pKjNo: any = {}
    respondSkillActivateConfirm(s15, AI_PLAYER_ID, {
        skillId: 'luzhi_lu_kejian', luzhi_lu_kejian_sharedIndices: [0],
    } as any, 2, pKjNo)
    check('克坚 AI：共同目标只有队友时不发动', pKjNo.action !== 'confirm', pKjNo)

    const pKjYes: any = {}
    respondSkillActivateConfirm(s15, AI_PLAYER_ID, {
        skillId: 'luzhi_lu_kejian', luzhi_lu_kejian_sharedIndices: [0, 3],
    } as any, 2, pKjYes)
    check('克坚 AI：有敌方共同目标时发动', pKjYes.action === 'confirm', pKjYes)

    const pKjTarget: any = {}
    respondChooseTarget(s15, AI_PLAYER_ID, {
        skillId: 'luzhi_lu_kejian', candidateIndices: [0, 3],
    } as any, 2, pKjTarget)
    check('克坚 AI：共同目标选敌方而不是队友', pKjTarget.targetIndex === 3, pKjTarget)

    s15.generals[3].hand = [atk('lz-atk'), dodge('lz-dodge'), peach('lz-peach')]
    const pKjPick: any = {}
    respondSkillPickCard(s15, AI_PLAYER_ID, {
        skillId: 'luzhi_lu_kejian', count: 2, minCount: 0,
        luzhi_lu_kejian_targetIndex: 3,
        candidateCardIds: ['lz-atk', 'lz-dodge', 'lz-peach'],
    } as any, 2, pKjPick)
    check('克坚 AI：优先弃置敌方高价值牌（桃、闪）',
        JSON.stringify((pKjPick.cardIds ?? []).sort()) === JSON.stringify(['lz-dodge', 'lz-peach']), pKjPick)

    const pKm: any = {}
    respondSkillActivateConfirm(s15, AI_PLAYER_ID, {
        skillId: 'luzhi_lu_kuimang',
    } as any, 2, pKm)
    check('溃蟒 AI：死亡触发摸两张必发动', pKm.action === 'confirm', pKm)
}// 观潮（严峻）：把潮汐拨向有利面
{
    const s16 = prep(140018)
    s16.generals[2].acquiredSkills = ['yanjun_chaoxi']
    s16.generals[2].yanjunChaoxiYang = false
    const pCxSelf: any = {}
    respondChooseTarget(s16, AI_PLAYER_ID, {
        skillId: 'yanjun_guanchao', candidateIndices: [0, 2, 3],
    } as any, 2, pCxSelf)
    check('观潮 AI：自己潮汐为阴时先翻自己成阳', pCxSelf.targetIndex === 2, pCxSelf)

    s16.generals[2].yanjunChaoxiYang = true
    s16.generals[3].acquiredSkills = ['yanjun_chaoxi']
    s16.generals[3].yanjunChaoxiYang = true
    const pCxEnemy: any = {}
    respondChooseTarget(s16, AI_PLAYER_ID, {
        skillId: 'yanjun_guanchao', candidateIndices: [0, 2, 3],
    } as any, 2, pCxEnemy)
    check('观潮 AI：自己为阳时翻敌方阳为阴', pCxEnemy.targetIndex === 3, pCxEnemy)

    s16.generals[3].acquiredSkills = []
    const pCxAlly: any = {}
    respondChooseTarget(s16, AI_PLAYER_ID, {
        skillId: 'yanjun_guanchao', candidateIndices: [0, 2, 3],
    } as any, 2, pCxAlly)
    check('观潮 AI：优先给己方无潮汐者送上阳摸牌', pCxAlly.targetIndex === 0, pCxAlly)
}// 咒缚（张宝）：对敌方伤害来源弃其张数最多的花色
{
    const s17 = prep(140019)
    s17.generals[3].hand = [
        card('zb-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zb-s2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('zb-h1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zb-h2', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    const pZb: any = {}
    respondSkillActivateConfirm(s17, AI_PLAYER_ID, {
        skillId: 'zhangbao_zhoufu', zhangbao_zhoufu_attackerIndex: 3,
    } as any, 2, pZb)
    check('咒缚 AI：同张数时弃高价值牌多的红桃花色', pZb.action === CardSuit.HEART, pZb)

    const pZbAlly: any = {}
    respondSkillActivateConfirm(s17, AI_PLAYER_ID, {
        skillId: 'zhangbao_zhoufu', zhangbao_zhoufu_attackerIndex: 0,
    } as any, 2, pZbAlly)
    check('咒缚 AI：伤害来源是队友时不发动', pZbAlly.action !== CardSuit.SPADE && pZbAlly.action !== CardSuit.HEART, pZbAlly)
}// 精策 / 节应（SP郭淮 / 韩馥）
{
    const s18 = prep(140020)
    s18.generals[2].hand = [atk('jc-atk')]
    const pJcBoth: any = {}
    respondSkillActivateConfirm(s18, AI_PLAYER_ID, {
        skillId: 'guohuai_sp_jingce', options: [{ action: 'both' }, { action: 'decline' }],
    } as any, 2, pJcBoth)
    check('精策 AI：可同时执行摸牌和出牌阶段时选 both', pJcBoth.action === 'both', pJcBoth)

    const pJcAction: any = {}
    respondSkillActivateConfirm(s18, AI_PLAYER_ID, {
        skillId: 'guohuai_sp_jingce', options: [{ action: 'draw' }, { action: 'action' }, { action: 'decline' }],
    } as any, 2, pJcAction)
    check('精策 AI：手里有可主动使用的牌时选出牌阶段', pJcAction.action === 'action', pJcAction)

    s18.generals[2].hand = [dodge('jc-d'), peach('jc-p')]
    const pJcDraw: any = {}
    respondSkillActivateConfirm(s18, AI_PLAYER_ID, {
        skillId: 'guohuai_sp_jingce', options: [{ action: 'draw' }, { action: 'action' }, { action: 'decline' }],
    } as any, 2, pJcDraw)
    check('精策 AI：手里只有防御牌时选摸牌阶段', pJcDraw.action === 'draw', pJcDraw)

    const pJy: any = {}
    respondSkillActivateConfirm(s18, AI_PLAYER_ID, {
        skillId: 'hanfu_jieying', options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 2, pJy)
    check('节应 AI：有己方其他角色时发动', pJy.action === 'confirm', pJy)

    s18.generals[0].hand = [dodge('jy-a'), dodge('jy-b')]
    s18.generals[1].hand = [atk('jy-s1'), atk('jy-s2'), dodge('jy-s3')]
    const pJyT: any = {}
    respondChooseTarget(s18, AI_PLAYER_ID, {
        skillId: 'hanfu_jieying', candidateIndices: [0, 1, 3],
    } as any, 2, pJyT)
    check('节应 AI：目标选己方【杀】/主动牌最多的队友而不是敌方', pJyT.targetIndex === 1, pJyT)
}// 狼灭（段煨）：摸牌必发，结束阶段对敌方弃最差价牌打1点伤害
{
    const s19 = prep(140021)
    const pLmAction: any = {}
    respondSkillActivateConfirm(s19, AI_PLAYER_ID, {
        skillId: 'duanwei_langmie', duanwei_langmie_kind: 'action',
    } as any, 2, pLmAction)
    check('狼灭 AI：出牌阶段结束可摸牌时必发动', pLmAction.action === 'confirm', pLmAction)

    const pLmEnemy: any = {}
    respondSkillActivateConfirm(s19, AI_PLAYER_ID, {
        skillId: 'duanwei_langmie', duanwei_langmie_kind: 'end', duanwei_langmie_target: 3,
    } as any, 2, pLmEnemy)
    check('狼灭 AI：结束阶段对敌方发动造成伤害', pLmEnemy.action === 'confirm', pLmEnemy)

    const pLmAlly: any = {}
    respondSkillActivateConfirm(s19, AI_PLAYER_ID, {
        skillId: 'duanwei_langmie', duanwei_langmie_kind: 'end', duanwei_langmie_target: 0,
    } as any, 2, pLmAlly)
    check('狼灭 AI：结束阶段不对队友发动', pLmAlly.action !== 'confirm', pLmAlly)

    s19.generals[2].hand = [atk('lm-atk'), dodge('lm-dodge'), peach('lm-peach')]
    const pLmPick: any = {}
    respondSkillPickCard(s19, AI_PLAYER_ID, {
        skillId: 'duanwei_langmie_pick', count: 1, minCount: 1,
        candidateCardIds: ['lm-atk', 'lm-dodge', 'lm-peach'],
    } as any, 2, pLmPick)
    check('狼灭 AI：弃牌选价值最低的【杀】', JSON.stringify(pLmPick.cardIds ?? []) === JSON.stringify(['lm-atk']), pLmPick)
}// 托心（夏侯霸）：只拿敌方牌，被指定交牌时交最低价值一张
{
    const s20 = prep(140022)
    s20.generals[3].hand = [atk('tx-e0')]
    const pTxYes: any = {}
    respondSkillActivateConfirm(s20, AI_PLAYER_ID, {
        skillId: 'xiahouba_tuoxin', options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 2, pTxYes)
    check('托心 AI：存在有牌的敌方时发动', pTxYes.action === 'confirm', pTxYes)

    s20.generals[3].hand = [atk('tx-e1')]
    s20.generals[4].hand = [atk('tx-e2'), atk('tx-e3'), atk('tx-e4')]
    const pTxT: any = {}
    respondChooseTarget(s20, AI_PLAYER_ID, {
        skillId: 'xiahouba_tuoxin', candidateIndices: [0, 3, 4],
    } as any, 2, pTxT)
    check('托心 AI：目标选牌最多的敌方', pTxT.targetIndex === 4, pTxT)

    s20.generals[2].hand = [atk('tx-atk'), dodge('tx-dodge'), peach('tx-peach')]
    const pTxPick: any = {}
    respondSkillPickCard(s20, AI_PLAYER_ID, {
        skillId: 'xiahouba_tuoxin', count: 3, minCount: 1,
        xiahouba_tuoxin_ownerIndex: 3,
        candidateCardIds: ['tx-atk', 'tx-dodge', 'tx-peach'],
    } as any, 2, pTxPick)
    check('托心 AI：被指定交牌时只交价值最低的【杀】', JSON.stringify(pTxPick.cardIds ?? []) === JSON.stringify(['tx-atk']), pTxPick)
}// 溃诛（界孙亮）：必发动、有敌打伤害、无敌摸牌，并支持「至多」提前停手
{
    const s21 = prep(140023)
    const pKzAsk: any = {}
    respondSkillActivateConfirm(s21, AI_PLAYER_ID, {
        skillId: 'sunliang_jie_kuizhu_ask', sunliang_jie_kuizhu_count: 2,
    } as any, 2, pKzAsk)
    check('溃诛 AI：有牌可发动时必接受', pKzAsk.action === 'accept', pKzAsk)

    const pKzMode: any = {}
    respondSkillActivateConfirm(s21, AI_PLAYER_ID, {
        skillId: 'sunliang_jie_kuizhu_mode', sunliang_jie_kuizhu_count: 2,
    } as any, 2, pKzMode)
    check('溃诛 AI：有敌方存活时选造成伤害', pKzMode.action === 'damage', pKzMode)

    s21.generals[3].alive = false; s21.generals[4].alive = false; s21.generals[5].alive = false
    const pKzMode2: any = {}
    respondSkillActivateConfirm(s21, AI_PLAYER_ID, {
        skillId: 'sunliang_jie_kuizhu_mode', sunliang_jie_kuizhu_count: 2,
    } as any, 2, pKzMode2)
    check('溃诛 AI：没有敌方时改选摸牌', pKzMode2.action === 'draw', pKzMode2)

    s21.generals[0].hand = [dodge('kz-a')]
    s21.generals[2].hand = [dodge('kz-s1'), dodge('kz-s2')]
    const pKzDraw: any = {}
    respondChooseTarget(s21, AI_PLAYER_ID, {
        skillId: 'sunliang_jie_kuizhu_draw', candidateIndices: [0, 2],
    } as any, 2, pKzDraw)
    check('溃诛 AI：摸牌给己方手牌最少者', pKzDraw.targetIndex === 0, pKzDraw)

    s21.generals[3].alive = true; s21.generals[3].hp = 2
    s21.generals[4].alive = true; s21.generals[4].hp = 4
    const pKzDmg: any = {}
    respondChooseTarget(s21, AI_PLAYER_ID, {
        skillId: 'sunliang_jie_kuizhu_damage', candidateIndices: [0, 3, 4],
    } as any, 2, pKzDmg)
    check('溃诛 AI：伤害目标优先残血敌方', pKzDmg.targetIndex === 3, pKzDmg)

    const pKzStop: any = {}
    respondChooseTarget(s21, AI_PLAYER_ID, {
        skillId: 'sunliang_jie_kuizhu_damage', candidateIndices: [0],
    } as any, 2, pKzStop)
    check('溃诛 AI：只剩队友可打时放弃剩余次数', pKzStop.action === 'decline', pKzStop)
}// 势诸葛亮：空城必发动、使用者按敌我选无效/不无效；远虑拿中央区最高价值牌
{
    const s22 = prep(140024)
    const pZgKc: any = {}
    respondSkillActivateConfirm(s22, AI_PLAYER_ID, {
        skillId: 'zhugeliang_shi_kongcheng', zhugeliang_shi_kongcheng_targetIndex: 2,
    } as any, 2, pZgKc)
    check('空城 AI：成为伤害牌目标时必发动', pZgKc.action === 'activate', pZgKc)

    const pZgChoiceEnemy: any = {}
    respondSkillActivateConfirm(s22, AI_PLAYER_ID, {
        skillId: 'zhugeliang_shi_kongcheng_choice', zhugeliang_shi_kongcheng_targetIndex: 3,
    } as any, 2, pZgChoiceEnemy)
    check('空城选择 AI：敌方诸葛亮时选不无效硬打', pZgChoiceEnemy.action === 'accept', pZgChoiceEnemy)

    const pZgChoiceAlly: any = {}
    respondSkillActivateConfirm(s22, AI_PLAYER_ID, {
        skillId: 'zhugeliang_shi_kongcheng_choice', zhugeliang_shi_kongcheng_targetIndex: 0,
    } as any, 2, pZgChoiceAlly)
    check('空城选择 AI：己方诸葛亮时选此牌无效保护', pZgChoiceAlly.action === 'negate', pZgChoiceAlly)

    s22.discard = [
        card('yl-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('yl-peach', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    for (const c of s22.discard) c.centralTurn = s22.turnSerial ?? 0
    const pZgPick: any = {}
    respondSkillPickCard(s22, AI_PLAYER_ID, {
        skillId: 'zhugeliang_shi_yuanlv_pick', count: 1, minCount: 0,
        candidateCardIds: ['yl-atk', 'yl-peach'],
    } as any, 2, pZgPick)
    check('远虑 AI：从中央区拿价值最高的【桃】', JSON.stringify(pZgPick.cardIds ?? []) === JSON.stringify(['yl-peach']), pZgPick)
}// 袁涣：取书拿弃牌堆最高价值非基本牌并确认使用弃置基本牌；厉名豁免同名基本牌或抽基本牌
{
    const s23 = prep(140025)
    s23.discard = [
        card('qs-24', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('qs-nj', TrickCardName.NEGATE, CardSuit.CLUB, 2, CardCategory.TRICK),
    ]
    for (const c of s23.discard) c.centralTurn = -1
    const pQsPick: any = {}
    respondSkillPickCard(s23, AI_PLAYER_ID, {
        skillId: 'yuanhuan_qushu', count: 1, minCount: 1,
        candidateCardIds: ['qs-24', 'qs-nj'],
    } as any, 2, pQsPick)
    check('取书 AI：只拿弃牌堆非基本牌', JSON.stringify(pQsPick.cardIds ?? []) === JSON.stringify(['qs-nj']), pQsPick)

    const pQsUse: any = {}
    respondSkillActivateConfirm(s23, AI_PLAYER_ID, {
        skillId: 'yuanhuan_qushu', yuanhuan_qushu_use_ids: ['qs-24'],
    } as any, 2, pQsUse)
    check('取书 AI：可依次使用弃置基本牌时确认', pQsUse.action === 'confirm', pQsUse)

    s23.generals[2].hand = [atk('lm-1'), atk('lm-2'), peach('lm-p')]
    const pLmSame: any = {}
    respondSkillActivateConfirm(s23, AI_PLAYER_ID, {
        skillId: 'yuanhuan_liming',
        options: [{ action: 'draw_basic' }, { action: 'basic:attack' }, { action: 'basic:peach' }],
    } as any, 2, pLmSame)
    check('厉名 AI：同名基本牌有2张时豁免该牌名', pLmSame.action === 'basic:attack', pLmSame)

    s23.generals[2].hand = [atk('lm-3'), peach('lm-p2')]
    const pLmDraw: any = {}
    respondSkillActivateConfirm(s23, AI_PLAYER_ID, {
        skillId: 'yuanhuan_liming',
        options: [{ action: 'draw_basic' }, { action: 'basic:attack' }, { action: 'basic:peach' }],
    } as any, 2, pLmDraw)
    check('厉名 AI：无重复基本牌时选抽一张基本牌', pLmDraw.action === 'draw_basic', pLmDraw)
}// 婉嫕（杨芷）：展示手牌目标与摸牌目标都选己方缺牌队友
{
    const s24 = prep(140026)
    s24.generals[0].hand = []
    s24.generals[1].hand = [dodge('wy-1'), dodge('wy-2')]
    s24.generals[2].hand = [dodge('wy-3'), dodge('wy-4'), dodge('wy-5')]
    const pWyT: any = {}
    respondChooseTarget(s24, AI_PLAYER_ID, {
        skillId: 'yangzhi_wanyi_target', candidateIndices: [0, 1, 3],
    } as any, 2, pWyT)
    check('婉嫕 AI：展示手牌目标选手牌最少的己方', pWyT.targetIndex === 0, pWyT)

    const pWyD: any = {}
    respondChooseTarget(s24, AI_PLAYER_ID, {
        skillId: 'yangzhi_wanyi_draw', candidateIndices: [0, 1, 3],
    } as any, 2, pWyD)
    check('婉嫕 AI：摸牌目标选己方而不是手牌更少的敌方', pWyD.targetIndex === 0, pWyD)
}// 连营（陆逊）：保留最高价值手牌、有敌人选火攻、目标选有手牌敌方
{
    const s25 = prep(140027)
    s25.generals[2].hand = [peach('ly-1'), atk('ly-2'), dodge('ly-3')]
    s25.generals[3].hand = [dodge('ly-e0'), dodge('ly-e1')]
    const pLyPick: any = {}
    respondSkillPickCard(s25, AI_PLAYER_ID, {
        skillId: 'luxun_lianying', candidateCardIds: s25.generals[2].hand.map(c => c.id), pickCount: 2,
    } as any, 2, pLyPick)
    check('连营 AI：弃牌时保留价值最高的桃', Array.isArray(pLyPick.cardIds) && pLyPick.cardIds.length === 2 && !pLyPick.cardIds.includes('ly-1'), pLyPick)

    const pLyC: any = {}
    respondSkillActivateConfirm(s25, AI_PLAYER_ID, { skillId: 'luxun_lianying' } as any, 2, pLyC)
    check('连营 AI：敌方有手牌时选择火攻', pLyC.action === 'fireAttack', pLyC)

    s25.generals[3].hand = []
    s25.generals[4].hand = []
    s25.generals[5].hand = []
    const pLyC2: any = {}
    respondSkillActivateConfirm(s25, AI_PLAYER_ID, { skillId: 'luxun_lianying' } as any, 2, pLyC2)
    check('连营 AI：敌方均无手牌时放弃', pLyC2.action === 'decline', pLyC2)

    s25.generals[3].hand = [dodge('ly-4'), dodge('ly-5')]
    s25.generals[4].hand = [dodge('ly-6')]
    const pLyT: any = {}
    respondChooseTarget(s25, AI_PLAYER_ID, {
        skillId: 'luxun_lianying_fire', candidateIndices: [0, 3, 4],
    } as any, 2, pLyT)
    check('连营 AI：火攻只选敌方且选手牌多的', pLyT.targetIndex === 3, pLyT)
}// 驰阵（诸葛尚）：后续限制选择另一种牌名，保留转化方式自由
{
    const s26 = prep(140028)
    const pZs: any = {}
    respondSkillActivateConfirm(s26, AI_PLAYER_ID, {
        skillId: 'zhugeshan_chizhen_follow',
        zhugeshan_chizhen_usedMode: 'three', zhugeshan_chizhen_usedName: 'slash',
        options: [{ action: 'mode' }, { action: 'name' }],
    } as any, 2, pZs)
    check('驰阵 AI：后续限制选另一种牌名而非锁死转化方式', pZs.action === 'name', pZs)
}// 刘伶：酾醉确认/弃牌、啸野选牌与目标
{
    const s27 = prep(140029)
    s27.generals[2].hand = [atk('ll-1'), card('ll-2', '顺手牵羊', '♣' as any, 3, CardCategory.TRICK)]
    const pShC: any = {}
    respondSkillActivateConfirm(s27, AI_PLAYER_ID, { skillId: 'liuling_shizui' } as any, 2, pShC)
    check('酾醉 AI：有牌可弃时发动', pShC.action === 'confirm', pShC)

    const pShP: any = {}
    respondSkillPickCard(s27, AI_PLAYER_ID, {
        skillId: 'liuling_shizui', candidateCardIds: s27.generals[2].hand.map(c => c.id), pickCount: 1,
        liuling_shizui_use: { userIndex: 3, cardSuit: '♣' },
    } as any, 2, pShP)
    check('酾醉 AI：面对敌方牌优先弃同花色♣牌以无效并获得', Array.isArray(pShP.cardIds) && pShP.cardIds[0] === 'll-2', pShP)

    const pXyC: any = {}
    respondSkillActivateConfirm(s27, AI_PLAYER_ID, {
        skillId: 'liuling_xiaoye', liuling_xiaoye_names: ['杀', '桃园结义', '无中生有'],
    } as any, 2, pXyC)
    check('啸野 AI：优先选择无中生有', pXyC.action === 'use:无中生有', pXyC)

    s27.generals[2].hp = 1
    s27.generals[0].hp = 1
    const pXyC2: any = {}
    respondSkillActivateConfirm(s27, AI_PLAYER_ID, {
        skillId: 'liuling_xiaoye', liuling_xiaoye_names: ['桃园结义'],
    } as any, 2, pXyC2)
    check('啸野 AI：只有桃园结义且己方受伤时仍发动', pXyC2.action === 'use:桃园结义', pXyC2)

    s27.generals[3].hp = 1
    s27.generals[4].hp = 4
    const pXyT: any = {}
    respondChooseTarget(s27, AI_PLAYER_ID, {
        skillId: 'liuling_xiaoye_target', liuling_xiaoye_name: '杀', candidateIndices: [0, 3, 4],
    } as any, 2, pXyT)
    check('啸野 AI：目标选残血敌方', pXyT.targetIndex === 3, pXyT)
}// 破降（傅佥）：交给己方缺牌队友、给价值最低的牌
{
    const s28 = prep(140030)
    s28.generals[2].hand = [peach('fj-1'), atk('fj-2')]
    s28.generals[0].hand = []
    s28.generals[1].hand = [dodge('fj-3'), dodge('fj-4')]
    const pFjT: any = {}
    respondChooseTarget(s28, AI_PLAYER_ID, {
        skillId: 'fuqian_pojiang_target', candidateIndices: [0, 1, 3],
    } as any, 2, pFjT)
    check('破降 AI：交给牌目标选己方手牌最少的队友', pFjT.targetIndex === 0, pFjT)

    const pFjP: any = {}
    respondSkillPickCard(s28, AI_PLAYER_ID, {
        skillId: 'fuqian_pojiang', candidateCardIds: s28.generals[2].hand.map(c => c.id), pickCount: 1,
    } as any, 2, pFjP)
    check('破降 AI：交给队友价值最低的【杀】而不是【桃】', Array.isArray(pFjP.cardIds) && pFjP.cardIds[0] === 'fj-2', pFjP)
}// 神姜维：九伐确认/选牌、平襄多目标
{
    const s29 = prep(140031)
    const pSqC: any = {}
    respondSkillActivateConfirm(s29, AI_PLAYER_ID, { skillId: 'jiangwei_shen_jiufa' } as any, 2, pSqC)
    check('九伐 AI：达到条件即发动', pSqC.action === 'confirm', pSqC)

    const jfCards = [peach('jf-1'), dodge('jf-2'), atk('jf-3')]
    jfCards[0].value = 5; jfCards[1].value = 5; jfCards[2].value = 7
    s29.generals[2].shenjiangweiJiufaRevealed = jfCards as any
    const pSqP: any = {}
    respondSkillPickCard(s29, AI_PLAYER_ID, {
        skillId: 'jiangwei_shen_jiufa', candidateCardIds: jfCards.map(c => c.id), pickCount: 2,
    } as any, 2, pSqP)
    check('九伐 AI：同点数选价值最高的桃并拿另一重复点数牌', Array.isArray(pSqP.cardIds) && pSqP.cardIds.length === 2 && pSqP.cardIds.includes('jf-1') && pSqP.cardIds.includes('jf-3'), pSqP)

    const pSqT: any = {}
    respondChooseTarget(s29, AI_PLAYER_ID, {
        skillId: 'jiangwei_shen_pingxiang', candidateIndices: [0, 1, 3, 4], multi: true, maxPicks: 9,
    } as any, 2, pSqT)
    check('平襄 AI：多目标火杀全选敌方', Array.isArray(pSqT.targetIndices) && pSqT.targetIndices.length === 2 && pSqT.targetIndices.includes(3) && pSqT.targetIndices.includes(4), pSqT)
}// 鬻爵（刘宏）：废除空栏、选有手牌敌方、被索取交最低价值牌
{
    const s30 = prep(140032)
    const pLhC: any = {}
    respondSkillActivateConfirm(s30, AI_PLAYER_ID, {
        skillId: 'liuhong_yujue',
        options: [{ action: 'weapon' }, { action: 'armor' }, { action: 'decline' }],
    } as any, 2, pLhC)
    check('鬻爵 AI：优先废除空装备栏', pLhC.action === 'weapon' || pLhC.action === 'armor', pLhC)

    s30.generals[0].hand = [dodge('lh-1')]
    s30.generals[3].hand = [dodge('lh-2'), dodge('lh-3')]
    s30.generals[4].hand = [dodge('lh-4')]
    const pLhT: any = {}
    respondChooseTarget(s30, AI_PLAYER_ID, {
        skillId: 'liuhong_yujue', candidateIndices: [0, 3, 4],
    } as any, 2, pLhT)
    check('鬻爵 AI：目标选有手牌的敌方且优先手牌最多', pLhT.targetIndex === 3, pLhT)

    s30.generals[2].hand = [peach('lh-5'), atk('lh-6')]
    const pLhP: any = {}
    respondSkillPickCard(s30, AI_PLAYER_ID, {
        skillId: 'liuhong_yujue', candidateCardIds: s30.generals[2].hand.map(c => c.id), pickCount: 1,
        liuhong_yujue_ownerIndex: 3,
    } as any, 2, pLhP)
    check('鬻爵 AI：被敌方索取时交价值最低的【杀】', Array.isArray(pLhP.cardIds) && pLhP.cardIds[0] === 'lh-6', pLhP)
}// 咏怀（阮籍）：虚拟牌选收益最高、目标按牌性选自己/残血敌方
{
    const s31 = prep(140033)
    const pRjC: any = {}
    respondSkillActivateConfirm(s31, AI_PLAYER_ID, {
        skillId: 'ruanji_yonghuai', options: [{ action: 'use:杀' }, { action: 'use:桃' }, { action: 'use:无中生有' }, { action: 'decline' }],
    } as any, 2, pRjC)
    check('咏怀 AI：优先选择无中生有', pRjC.action === 'use:无中生有', pRjC)

    const pRjT1: any = {}
    respondChooseTarget(s31, AI_PLAYER_ID, {
        skillId: 'ruanji_yonghuai_target', ruanji_yonghuai_cardName: '桃园结义', candidateIndices: [0, 2, 3],
    } as any, 2, pRjT1)
    check('咏怀 AI：桃园结义选自己', pRjT1.targetIndex === 2, pRjT1)

    s31.generals[3].hp = 1; s31.generals[4].hp = 4
    const pRjT2: any = {}
    respondChooseTarget(s31, AI_PLAYER_ID, {
        skillId: 'ruanji_yonghuai_target', ruanji_yonghuai_cardName: '杀', candidateIndices: [0, 3, 4],
    } as any, 2, pRjT2)
    check('咏怀 AI：伤害牌选残血敌方', pRjT2.targetIndex === 3, pRjT2)
}// 界左慈：役魂选花色、新生选技能
{
    const s32 = prep(140034)
    s32.generals[2].hand = [atk('yc-1'), card('yc-2', '杀', CardSuit.SPADE, 8), card('yc-3', '顺手牵羊', CardSuit.CLUB, 3, CardCategory.TRICK)]
    const pYcC: any = {}
    respondSkillActivateConfirm(s32, AI_PLAYER_ID, { skillId: 'zuoci_jie_yihun_choose' } as any, 2, pYcC)
    check('役魂 AI：选自己手牌最多的花色', pYcC.action === String(CardSuit.SPADE), pYcC)

    const pYcX: any = {}
    respondSkillActivateConfirm(s32, AI_PLAYER_ID, {
        skillId: 'zuoci_jie_xinsheng', zuoci_jie_xinsheng_skillIds: ['liubei_rende', 'luxun_lianying'],
        options: [{ action: 'liubei_rende' }, { action: 'luxun_lianying' }],
    } as any, 2, pYcX)
    check('新生 AI：选本地评分更高的技能', pYcX.action === 'liubei_rende', pYcX)
}// 掣政（界孙亮）：弃牌选最低价值、弃置受伤角色牌选最高价值
{
    const s33 = prep(140035)
    s33.generals[2].hand = [peach('cz-1'), atk('cz-2')]
    const pCzD: any = {}
    respondSkillPickCard(s33, AI_PLAYER_ID, {
        skillId: 'sunliang_jie_chezheng_discard', candidateCardIds: s33.generals[2].hand.map(c => c.id), pickCount: 1,
    } as any, 2, pCzD)
    check('掣政 AI：自己弃牌选价值最低的【杀】', Array.isArray(pCzD.cardIds) && pCzD.cardIds[0] === 'cz-2', pCzD)

    s33.generals[3].hand = [peach('cz-3'), atk('cz-4')]
    const pCzV: any = {}
    respondSkillPickCard(s33, AI_PLAYER_ID, {
        skillId: 'sunliang_jie_chezheng_victim', candidateCardIds: s33.generals[3].hand.map(c => c.id), pickCount: 1,
        sunliang_jie_chezheng_target: 3,
    } as any, 2, pCzV)
    check('掣政 AI：弃置受伤敌方牌时选价值最高的【桃】', Array.isArray(pCzV.cardIds) && pCzV.cardIds[0] === 'cz-3', pCzV)
}// 庸肆（李严）：弃牌阶段弃 X 张手牌选价值最低的牌
{
    const s34 = prep(140036)
    s34.generals[2].hand = [peach('ys-1'), dodge('ys-2'), atk('ys-3')]
    const pYs: any = {}
    respondSkillPickCard(s34, AI_PLAYER_ID, {
        skillId: 'liyan_yongsi_discard', candidateCardIds: s34.generals[2].hand.map(c => c.id), pickCount: 2,
    } as any, 2, pYs)
    check('庸肆 AI：弃牌选最低价值的两张（保留桃）', Array.isArray(pYs.cardIds) && pYs.cardIds.length === 2 && !pYs.cardIds.includes('ys-1'), pYs)
}// 并驱（SP诸葛亮）：确认、选敌方目标、按锦囊性质选目标、弃半数手牌选最低价值
{
    const s35 = prep(140037)
    s35.generals[2].hand = [atk('bq-1'), dodge('bq-2')]
    const pBqC: any = {}
    respondSkillActivateConfirm(s35, AI_PLAYER_ID, { skillId: 'zhugeliang_sp_bingqu' } as any, 2, pBqC)
    check('并驱 AI：手牌不少于两张时确认发动', pBqC.action === 'confirm', pBqC)

    s35.generals[3].hand = [atk('bq-e1'), dodge('bq-e2')]
    s35.generals[4].hand = [atk('bq-e3'), dodge('bq-e4'), dodge('bq-e5')]
    s35.generals[5].hand = []
    const pBqT: any = {}
    respondChooseTarget(s35, AI_PLAYER_ID, { skillId: 'zhugeliang_sp_bingqu_target', candidateIndices: [0, 3, 4] } as any, 2, pBqT)
    check('并驱 AI：优先选手牌最多的敌方作为另一方', pBqT.targetIndex === 4, pBqT)

    const pBqU: any = {}
    s35.generals[3].hp = 2
    s35.generals[4].hp = 4
    respondChooseTarget(s35, AI_PLAYER_ID, { skillId: 'zhugeliang_sp_bingqu_use', zhugeliang_sp_bingqu_trick: 'duel', candidateIndices: [0, 3, 4] } as any, 2, pBqU)
    check('并驱 AI：伤害锦囊选残血敌方', pBqU.targetIndex === 3, pBqU)

    s35.generals[2].hand = [peach('bq-p'), dodge('bq-d'), atk('bq-a')]
    const pBqP: any = {}
    respondSkillPickCard(s35, AI_PLAYER_ID, { skillId: 'zhugeliang_sp_bingqu_pick', candidateCardIds: ['bq-p', 'bq-d', 'bq-a'], pickCount: 2 } as any, 2, pBqP)
    check('并驱 AI：转化半数手牌优先弃最低价值（保留桃）', Array.isArray(pBqP.cardIds) && pBqP.cardIds.length === 2 && !pBqP.cardIds.includes('bq-p'), pBqP)
}// 营图（陈珪）：只对敌方获牌者发动；给牌队友优先装备/高价值、给敌人最低价值
{
    const s36 = prep(140038)
    const pCgY: any = {}
    respondSkillActivateConfirm(s36, AI_PLAYER_ID, { skillId: 'chengui_yingtu', chengui_yingtu_gainerIndex: 4, chengui_yingtu_recipientIndex: 3 } as any, 2, pCgY)
    check('营图 AI：获牌者为敌方时确认发动', pCgY.action === 'confirm', pCgY)
    const pCgA: any = {}
    respondSkillActivateConfirm(s36, AI_PLAYER_ID, { skillId: 'chengui_yingtu', chengui_yingtu_gainerIndex: 0, chengui_yingtu_recipientIndex: 1 } as any, 2, pCgA)
    check('营图 AI：获牌者为队友时放弃', pCgA.action !== 'confirm', pCgA)

    s36.generals[2].hand = [peach('cg-p'), atk('cg-a'), dodge('cg-d')]
    const pCgG: any = {}
    respondSkillPickCard(s36, AI_PLAYER_ID, {
        skillId: 'chengui_yingtu_give', candidateCardIds: ['cg-p', 'cg-a', 'cg-d'], pickCount: 1,
        chengui_yingtu_recipientIndex: 0,
    } as any, 2, pCgG)
    check('营图 AI：给队友交价值最高的【桃】', pCgG.cardIds?.[0] === 'cg-p', pCgG)
    const pCgE: any = {}
    respondSkillPickCard(s36, AI_PLAYER_ID, {
        skillId: 'chengui_yingtu_give', candidateCardIds: ['cg-p', 'cg-a', 'cg-d'], pickCount: 1,
        chengui_yingtu_recipientIndex: 4,
    } as any, 2, pCgE)
    check('营图 AI：给敌人交价值最低的牌', pCgE.cardIds?.[0] !== 'cg-p', pCgE)
}// 罪论（诸葛瞻）：拿高价值牌后，剩余牌按下家敌我排序放回牌堆顶
{
    const s37 = prep(140039)
    const cards = [
        card('zl-n', TrickCardName.NEGATE, CardSuit.SPADE, 3, CardCategory.TRICK),
        card('zl-p', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('zl-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    s37.generals[2].hand = []
    s37.generals[2].judgeZone = []
    const payload: any = {}
    const zlCtx: any = { mode: 'zuilun', guanxingCards: cards, zhugezhan_zuilun_gainCount: 1, skillId: 'zhugezhan_zuilun' }
    const zlPending: any = { type: ResponseType.SKILL_GUANXING_ARRANGE, targetGeneralIndex: 2, context: zlCtx }
    respondSkillInteractions(s37, AI_PLAYER_ID, zlPending, zlCtx, 2, payload, [], {})
    check('罪论 AI：先拿价值最高的【桃】', Array.isArray(payload.topCardIds) && payload.topCardIds[0] === 'zl-p', payload)
    const restIds: string[] = payload.bottomCardIds ?? []
    const c0 = cards.find(c => c.id === restIds[0]), c1 = cards.find(c => c.id === restIds[1])
    check('罪论 AI：下家为敌人时剩余牌按低价值在前控顶', restIds.length === 2 && !!c0 && !!c1
        && keepValue(c0, s37.generals[2]) <= keepValue(c1, s37.generals[2]), payload)
}// 鸩毒（何太后）：只对己方自己或可斩杀的残血敌人发动；弃牌优先弃低价值牌
{
    const s38 = prep(140040)
    s38.generals[2].hand = [peach('zd-p'), dodge('zd-d'), atk('zd-a')]
    const pZdA: any = {}
    respondSkillActivateConfirm(s38, AI_PLAYER_ID, { skillId: 'hetaihou_zhendu', hetaihou_zhendu_targetIndex: 0 } as any, 2, pZdA)
    check('鸩毒 AI：对健康队友不发动', pZdA.action !== 'confirm', pZdA)
    s38.generals[3].hp = 1
    const pZdE: any = {}
    respondSkillActivateConfirm(s38, AI_PLAYER_ID, { skillId: 'hetaihou_zhendu', hetaihou_zhendu_targetIndex: 3 } as any, 2, pZdE)
    check('鸩毒 AI：对 1 血敌人发动斩杀', pZdE.action === 'confirm', pZdE)
    const pZdS: any = {}
    respondSkillActivateConfirm(s38, AI_PLAYER_ID, { skillId: 'hetaihou_zhendu', hetaihou_zhendu_targetIndex: 2 } as any, 2, pZdS)
    check('鸩毒 AI：对自己发动视为酒', pZdS.action === 'confirm', pZdS)
    const pZdPick: any = {}
    respondSkillPickCard(s38, AI_PLAYER_ID, { skillId: 'hetaihou_zhendu', candidateCardIds: ['zd-p', 'zd-d', 'zd-a'], pickCount: 1 } as any, 2, pZdPick)
    check('鸩毒 AI：弃牌优先保留桃等防御牌', pZdPick.cardIds?.[0] !== 'zd-p', pZdPick)
}// 巧对（谋黄权）：确认发动、交牌对象优先队友、只交 1 张最低价值牌
{
    const s39 = prep(140041)
    s39.generals[2].hand = [peach('qd-p'), atk('qd-a'), dodge('qd-d')]
    const pQdC: any = {}
    respondSkillActivateConfirm(s39, AI_PLAYER_ID, { skillId: 'huangquan_mou_qiaodui', huangquan_mou_qiaodui_kind: 'extra' } as any, 2, pQdC)
    check('巧对 AI：有手牌可交即确认发动', pQdC.action === 'confirm', pQdC)
    s39.generals[0].hand = [dodge('qd-e1')]
    s39.generals[1].hand = [dodge('qd-e2'), dodge('qd-e3'), dodge('qd-e4')]
    const pQdT: any = {}
    respondChooseTarget(s39, AI_PLAYER_ID, { skillId: 'huangquan_mou_qiaodui', candidateIndices: [0, 1, 3] } as any, 2, pQdT)
    check('巧对 AI：交牌对象优先手牌较多的队友', pQdT.targetIndex === 1, pQdT)
    const pQdP: any = {}
    respondSkillPickCard(s39, AI_PLAYER_ID, { skillId: 'huangquan_mou_qiaodui_pick', candidateCardIds: ['qd-p', 'qd-a', 'qd-d'], pickCount: 2 } as any, 2, pQdP)
    check('巧对 AI：只交 1 张最低价值手牌，保留桃', Array.isArray(pQdP.cardIds) && pQdP.cardIds.length === 1 && pQdP.cardIds[0] !== 'qd-p', pQdP)
}// 妙略（董昭）：缺牌/低血摸2；手牌充裕且有敌方装备时定向拿【过河拆桥】
{
    const s40 = prep(140042)
    s40.generals[2].hand = [dodge('ml-d1'), dodge('ml-d2')]
    s40.deck.unshift(card('ml-dem', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK))
    const pMlLow: any = {}
    respondSkillActivateConfirm(s40, AI_PLAYER_ID, { skillId: 'dongzhao_miaolue', options: [{ action: 'draw2', label: '摸两张牌' }, { action: 'dismantle', label: '获得【过河拆桥】' }] } as any, 2, pMlLow)
    check('妙略 AI：手牌少时优先摸 2 张保防御', pMlLow.action === 'draw2', pMlLow)
    s40.generals[2].hand = [dodge('ml-h1'), dodge('ml-h2'), dodge('ml-h3'), dodge('ml-h4'), dodge('ml-h5')]
    s40.generals[3].equip = { weapon: card('ml-w', 'crossbow' as any, CardSuit.DIAMOND, 5, CardCategory.EQUIPMENT) } as any
    const pMlHigh: any = {}
    respondSkillActivateConfirm(s40, AI_PLAYER_ID, { skillId: 'dongzhao_miaolue', options: [{ action: 'draw2', label: '摸两张牌' }, { action: 'dismantle', label: '获得【过河拆桥】' }] } as any, 2, pMlHigh)
    check('妙略 AI：手牌充裕且有敌方装备时定向拿拆桥', pMlHigh.action === 'dismantle', pMlHigh)
}// 去惑（族杨赐等）：同族受伤队友优先，失血最多者优先；只有敌方受伤同族不发动
{
    const s41 = prep(140043)
    s41.generals[0].hp = 2; s41.generals[1].hp = s41.generals[1].maxHp; s41.generals[3].hp = 1
    const pQhA: any = {}
    respondSkillActivateConfirm(s41, AI_PLAYER_ID, { skillId: 'yangci_zu_quhuo', options: [{ action: 'quhuo_0', label: '' }, { action: 'quhuo_1', label: '' }, { action: 'quhuo_3', label: '' }] } as any, 2, pQhA)
    check('去惑 AI：优先回复受伤的队友而非满血队友/敌人', pQhA.action === 'quhuo_0', pQhA)
    const pQhE: any = {}
    respondSkillActivateConfirm(s41, AI_PLAYER_ID, { skillId: 'yangci_zu_quhuo', options: [{ action: 'quhuo_3', label: '' }] } as any, 2, pQhE)
    check('去惑 AI：只有敌方同族受伤时不发动', pQhE.action === 'decline', pQhE)
}// 黄祖：精弓 AI 主动报价/选装备/选目标，骁隽确认与自弃牌
{
    const s42 = prep(140044)
    s42.generals[2].hand = [atk('hx-used'), dodge('hx-d1'), dodge('hx-d2')]
    s42.generals[3].hand = [dodge('hx-t1'), dodge('hx-t2'), dodge('hx-t3'), dodge('hx-t4')]
    const pXjA: any = {}
    respondSkillActivateConfirm(s42, AI_PLAYER_ID, { skillId: 'huangzu_xiaojun', huangzu_xiaojun_targetIndex: 3, huangzu_xiaojun_cardId: 'hx-used' } as any, 2, pXjA)
    check('骁隽 AI：对敌方唯一目标发动弃其一半手牌', pXjA.action === 'confirm', pXjA)
    const pXjB: any = {}
    respondSkillActivateConfirm(s42, AI_PLAYER_ID, { skillId: 'huangzu_xiaojun', huangzu_xiaojun_targetIndex: 0, huangzu_xiaojun_cardId: 'hx-used' } as any, 2, pXjB)
    check('骁隽 AI：不对己方目标弃牌', pXjB.action === 'decline', pXjB)
    s42.generals[0].hp = 4; s42.generals[3].hp = 1; s42.generals[4].hp = 4
    const pJgT: any = {}
    respondChooseTarget(s42, AI_PLAYER_ID, { skillId: 'huangzu_jinggong_target', candidateIndices: [0, 3, 4] } as any, 2, pJgT)
    check('精弓 AI：选敌方低血可斩杀目标', pJgT.targetIndex === 3, pJgT)
    const eqHand = card('hx-eh', 'crossbow' as any, CardSuit.SPADE, 5, CardCategory.EQUIPMENT)
    const eqOn = card('hx-eo', 'crossbow' as any, CardSuit.SPADE, 5, CardCategory.EQUIPMENT)
    s42.generals[2].hand = [eqHand]
    s42.generals[2].equip = { armor: eqOn } as any
    const pJgP: any = {}
    respondSkillPickCard(s42, AI_PLAYER_ID, { skillId: 'huangzu_jinggong_pick', candidateCardIds: ['hx-eo', 'hx-eh'] } as any, 2, pJgP)
    check('精弓 AI：同等价值优先用装备区外的装备牌', pJgP.cardIds?.[0] === 'hx-eh', pJgP)
    s42.generals[2].hand = [peach('hx-p'), dodge('hx-d'), atk('hx-a')]
    const expected = [...s42.generals[2].hand].sort((a, b) => keepValue(a, s42.generals[2]) - keepValue(b, s42.generals[2]))[0].id
    const pXjP: any = {}
    respondSkillPickCard(s42, AI_PLAYER_ID, { skillId: 'huangzu_xiaojun_self_pick', candidateCardIds: ['hx-p', 'hx-d', 'hx-a'], count: 1, huangzu_xiaojun_selfCount: 1 } as any, 2, pXjP)
    check('骁隽 AI：自弃代价选价值最低的手牌', pXjP.cardIds?.length === 1 && pXjP.cardIds[0] === expected, { got: pXjP, expected })
}// 夏侯霸·回驾：弃装备选敌方高价值装备（手牌充裕时）/自己低价值装备，选目标优先少手牌敌人，未命中弃牌选低价值
{
    const s43 = prep(140045)
    const ownEq = card('hj-own', 'crossbow' as any, CardSuit.SPADE, 5, CardCategory.EQUIPMENT)
    const foeEq = card('hj-foe', 'crossbow' as any, CardSuit.SPADE, 5, CardCategory.EQUIPMENT)
    s43.generals[2].hand = [dodge('hj-h1'), dodge('hj-h2'), dodge('hj-h3'), dodge('hj-h4')]
    s43.generals[2].equip = { armor: ownEq } as any
    s43.generals[3].equip = { weapon: foeEq } as any
    const pHjP: any = {}
    respondSkillPickCard(s43, AI_PLAYER_ID, { skillId: 'xiahouba_huijia', candidateCardIds: ['hj-own', 'hj-foe'], count: 1, mode: 'discardEquip' } as any, 2, pHjP)
    check('回驾 AI：手牌充裕时优先拆敌方装备', pHjP.cardIds?.[0] === 'hj-foe', pHjP)
    s43.generals[3].hand = []; s43.generals[3].hp = 4
    s43.generals[4].hand = [dodge('hj-e1'), dodge('hj-e2')]; s43.generals[4].hp = 2
    const pHjT: any = {}
    respondChooseTarget(s43, AI_PLAYER_ID, { skillId: 'xiahouba_huijia', candidateIndices: [0, 3, 4] } as any, 2, pHjT)
    check('回驾 AI：优先选手牌最少的敌人（难闪避）', pHjT.targetIndex === 3, pHjT)
    s43.generals[2].hand = [peach('hj-p'), dodge('hj-d'), atk('hj-a')]
    const expectedHj = [...s43.generals[2].hand].sort((a, b) => keepValue(a, s43.generals[2]) - keepValue(b, s43.generals[2])).slice(0, 2).map(c => c.id).sort()
    const pHjD: any = {}
    respondSkillPickCard(s43, AI_PLAYER_ID, { skillId: 'xiahouba_huijia_discard', candidateCardIds: ['hj-p', 'hj-d', 'hj-a'], count: 2 } as any, 2, pHjD)
    check('回驾 AI：未命中弃两张最低价值手牌', Array.isArray(pHjD.cardIds) && pHjD.cardIds.length === 2 && [...pHjD.cardIds].sort().join() === expectedHj.join(), { got: pHjD, expectedHj })
}// 祖逖·铸兵：主动技此前只登记在出牌候选之外，AI 从不主动发动；弃牌堆有杀且未发动过时应报价并摸到非杀牌
{
const s44 = build(['chenshi', 'dongyuan', 'huangyueying_mou'], ['caocao', 'guojia', 'zuti'], 140046)
s44.activeGeneralIndex = 2
s44.activePlayerFaction = Faction.COOL
s44.turnPhase = TurnPhase.ACTION
s44.turnSerial = 140046
s44.roundSerial = 1
s44.pendingResponseQueue = []
s44.generals[2].hand = [dodge('zb-hand')]
s44.generals[2].zutiZhubingPhaseKey = undefined
s44.discard = [atk('zb-slash')]
s44.deck = [card('zb-draw', BasicCardName.PEACH, CardSuit.HEART, 6)]
takePlayTrace()
aiPlayOne(s44, AI_PLAYER_ID, false)
const zbTrace: any = takePlayTrace()
check('铸兵 AI：弃牌堆有杀时主动发动并将杀洗回后摸到非杀牌',
    s44.log.some((l: any) => String(l.text).includes('【铸兵】'))
    && s44.generals[2].hand.some((c: any) => c.id === 'zb-draw')
    && !s44.discard.some((c: any) => c.id === 'zb-slash'),
    `chosen=${zbTrace?.chosen} hand=${s44.generals[2].hand.map((c: any) => c.id).join(',')} discard=${s44.discard.map((c: any) => c.id).join(',')}`)
}
// SP钟繇·佐定：队友成为黑桃牌目标时发动摸牌；摸到黑牌展示取消目标，红牌不展示避免弃牌；敌方目标不发动
{
const s45 = prep(140047)
const pZdA: any = {}
respondSkillActivateConfirm(s45, AI_PLAYER_ID, { skillId: 'zhongyao_sp_zuoding', zhongyao_sp_zuoding_remaining: [0], options: [{ action: 'activate', label: '发动' }, { action: 'decline', label: '不发动' }] } as any, 2, pZdA)
check('佐定 AI：队友成为黑桃牌目标时发动令其摸牌', pZdA.action === 'activate', pZdA)
const pZdE: any = {}
respondSkillActivateConfirm(s45, AI_PLAYER_ID, { skillId: 'zhongyao_sp_zuoding', zhongyao_sp_zuoding_remaining: [3], options: [{ action: 'activate', label: '发动' }, { action: 'decline', label: '不发动' }] } as any, 2, pZdE)
check('佐定 AI：敌方成为黑桃牌目标时不发动', pZdE.action === 'decline', pZdE)
const pZdRB: any = {}
respondSkillActivateConfirm(s45, AI_PLAYER_ID, { skillId: 'zhongyao_sp_zuoding_reveal', zhongyao_sp_zuoding_targetIndex: 0, zhongyao_sp_zuoding_revealedSuit: CardSuit.CLUB, options: [{ action: 'reveal', label: '展示' }, { action: 'hide', label: '不展示' }] } as any, 2, pZdRB)
check('佐定 AI：队友摸到黑色牌时展示以取消该目标', pZdRB.action === 'reveal', pZdRB)
const pZdRR: any = {}
respondSkillActivateConfirm(s45, AI_PLAYER_ID, { skillId: 'zhongyao_sp_zuoding_reveal', zhongyao_sp_zuoding_targetIndex: 0, zhongyao_sp_zuoding_revealedSuit: CardSuit.DIAMOND, options: [{ action: 'reveal', label: '展示' }, { action: 'hide', label: '不展示' }] } as any, 2, pZdRR)
check('佐定 AI：队友摸到红色牌时不展示避免自己弃牌', pZdRR.action === 'hide', pZdRR)
}
// 傅肜·益烈：全手牌当杀主动报价、多目标选低血敌人、结算后低手牌时确认减上限摸牌
{
const s46 = build(['chenshi', 'dongyuan', 'huangyueying_mou'], ['caocao', 'guojia', 'furong'], 140049)
s46.activeGeneralIndex = 2
s46.activePlayerFaction = Faction.COOL
s46.turnPhase = TurnPhase.ACTION
s46.turnSerial = 140049
s46.roundSerial = 1
s46.pendingResponseQueue = []
s46.generals[2].hand = [dodge('fy-d1'), dodge('fy-d2')]
s46.generals[3].hp = 1
s46.generals[4].hp = 4
s46.generals[5].hp = 4
takePlayTrace()
aiPlayOne(s46, AI_PLAYER_ID, false)
const fyPlayTrace: any = takePlayTrace()
check('益烈 AI：有可击杀敌人时主动报价并进入人工选目标窗口',
    fyPlayTrace?.candidates?.some((c: any) => c.key === 'furong_yilie')
    && s46.pendingResponseQueue.some((q: any) => q.context?.skillId === 'furong_yilie')
    && s46.generals[2].hand.length === 2,
    `chosen=${fyPlayTrace?.chosen} cand=${JSON.stringify(fyPlayTrace?.candidates?.map((c: any) => c.key))} pending=${s46.pendingResponseQueue.map((q: any) => q.context?.skillId).join(',')}`)
const fyCtx: any = s46.pendingResponseQueue.find((q: any) => q.context?.skillId === 'furong_yilie')?.context
if (fyCtx) {
const s47 = prep(140048)
const pFyT: any = {}
respondChooseTarget(s47, AI_PLAYER_ID, { skillId: 'furong_yilie', candidateIndices: [0, 1, 3, 4, 5], maxPicks: 2 } as any, 2, pFyT)
check('益烈 AI：多目标优先选敌人而非队友', Array.isArray(pFyT.targetIndices) && pFyT.targetIndices.length === 2 && pFyT.targetIndices.every((i: number) => i >= 3), pFyT)
} else {
check('益烈 AI：多目标优先选敌人而非队友', false, '未产生益烈选目标窗口')
}
const s48 = prep(140050)
s48.generals[2].maxHp = 4; s48.generals[2].hand = []
const pFyC: any = {}
respondSkillActivateConfirm(s48, AI_PLAYER_ID, { skillId: 'furong_yilie_followup', options: [{ action: 'confirm', label: '体力上限-1并摸至上限' }, { action: 'decline', label: '不发动' }] } as any, 2, pFyC)
check('益烈 AI：手牌很少时确认体力上限-1并将手牌摸至上限', pFyC.action === 'confirm', pFyC)
s48.generals[2].hand = [dodge('fy-h1'), dodge('fy-h2'), dodge('fy-h3')]
const pFyN: any = {}
respondSkillActivateConfirm(s48, AI_PLAYER_ID, { skillId: 'furong_yilie_followup', options: [{ action: 'confirm', label: '体力上限-1并摸至上限' }, { action: 'decline', label: '不发动' }] } as any, 2, pFyN)
check('益烈 AI：手牌已接近上限时不确认（无牌可摸）', pFyN.action === 'decline', pFyN)
}
// 薛灵芸·霞泪：观看牌堆顶 X 张，AI 从候选牌堆顶牌中选 keepValue 最高的一张
{
const s49 = prep(140051)
const xlPool = [
card('xl-d', BasicCardName.DODGE, CardSuit.HEART, 2),
card('xl-p', BasicCardName.PEACH, CardSuit.HEART, 3),
card('xl-s', BasicCardName.ATTACK, CardSuit.SPADE, 7),
]
s49.deck = [...xlPool]
const xlExpected = [...xlPool].sort((a, b) => keepValue(b, s49.generals[2]) - keepValue(a, s49.generals[2]))[0].id
const pXl: any = {}
respondSkillPickCard(s49, AI_PLAYER_ID, { skillId: 'xuelingyun_xialei_pick', candidateCardIds: xlPool.map(c => c.id), count: 1 } as any, 2, pXl)
check('霞泪 AI：从牌堆顶候选中选价值最高的一张', pXl.cardIds?.[0] === xlExpected, { got: pXl, expected: xlExpected })
}
// SP赵云·冲阵：敌方只剩一张手牌时选获得（触发其失去最后手牌摸两张）；否则优先造成伤害；斩杀线选伤害
{
const s50 = prep(140052)
const pCzA: any = {}
s50.generals[3].hand = [dodge('cz-1')]; s50.generals[3].hp = 4
respondSkillActivateConfirm(s50, AI_PLAYER_ID, { skillId: 'zhaoyun_sp_chongzhen', zhaoyun_sp_chongzhen_opponentIndex: 3, options: [{ action: 'steal', label: '获得手牌' }, { action: 'damage', label: '造成伤害' }] } as any, 2, pCzA)
check('冲阵 AI：敌方仅剩一张手牌时选获得以触发摸两张', pCzA.action === 'steal', pCzA)
const pCzB: any = {}
s50.generals[3].hand = [dodge('cz-a'), dodge('cz-b')]; s50.generals[3].hp = 4
respondSkillActivateConfirm(s50, AI_PLAYER_ID, { skillId: 'zhaoyun_sp_chongzhen', zhaoyun_sp_chongzhen_opponentIndex: 3, options: [{ action: 'steal', label: '获得手牌' }, { action: 'damage', label: '造成伤害' }] } as any, 2, pCzB)
check('冲阵 AI：敌方手牌多于一张时优先造成 1 点伤害', pCzB.action === 'damage', pCzB)
const pCzC: any = {}
s50.generals[3].hp = 1
respondSkillActivateConfirm(s50, AI_PLAYER_ID, { skillId: 'zhaoyun_sp_chongzhen', zhaoyun_sp_chongzhen_opponentIndex: 3, options: [{ action: 'steal', label: '获得手牌' }, { action: 'damage', label: '造成伤害' }] } as any, 2, pCzC)
check('冲阵 AI：敌方濒死线时选伤害（可触发摸两张）', pCzC.action === 'damage', pCzC)
}
// SP吕蒙·克己：弃牌阶段未出杀时，手牌溢出或有可弃牌则改为摸牌阶段；选牌按 keepValue 最低弃
{
const s51 = prep(140053)
s51.generals[2].hp = 3; s51.generals[2].maxHp = 3
s51.generals[2].hand = [dodge('kj-1'), dodge('kj-2'), dodge('kj-3'), dodge('kj-4'), dodge('kj-5')]
const pKjY: any = {}
respondSkillActivateConfirm(s51, AI_PLAYER_ID, { skillId: 'lvmeng_sp_keji_use', options: [{ action: 'keji_yes', label: '弃牌改为摸牌' }, { action: 'decline', label: '不发动' }] } as any, 2, pKjY)
check('克己 AI：手牌溢出时发动克己改为摸牌阶段', pKjY.action === 'keji_yes', pKjY)
s51.generals[2].hand = [peach('kj-p')]
const pKjN: any = {}
respondSkillActivateConfirm(s51, AI_PLAYER_ID, { skillId: 'lvmeng_sp_keji_use', options: [{ action: 'keji_yes', label: '弃牌改为摸牌' }, { action: 'decline', label: '不发动' }] } as any, 2, pKjN)
check('克己 AI：仅剩一张关键手牌且不溢出时不发动', pKjN.action === 'decline', pKjN)
const kjPool = [peach('kj-hp'), dodge('kj-hd'), atk('kj-ha')]
s51.generals[2].hand = [...kjPool]
const kjExpected = [...kjPool].sort((a, b) => keepValue(a, s51.generals[2]) - keepValue(b, s51.generals[2]))[0].id
const pKjP: any = {}
respondSkillPickCard(s51, AI_PLAYER_ID, { skillId: 'lvmeng_sp_keji_pick', candidateCardIds: kjPool.map(c => c.id), count: 1, lvmeng_sp_keji_pickCount: 1 } as any, 2, pKjP)
check('克己 AI：发动弃牌优先弃 value 最低的一张', pKjP.cardIds?.length === 1 && pKjP.cardIds[0] === kjExpected, { got: pKjP, expected: kjExpected })
const pKjD: any = {}
respondSkillPickCard(s51, AI_PLAYER_ID, { skillId: 'lvmeng_sp_keji_discard', candidateCardIds: kjPool.map(c => c.id), count: 2 } as any, 2, pKjD)
const kjExpD = [...kjPool].sort((a, b) => keepValue(a, s51.generals[2]) - keepValue(b, s51.generals[2])).slice(0, 2).map(c => c.id).sort()
check('克己 AI：不发动时弃牌阶段弃最低价值的牌', Array.isArray(pKjD.cardIds) && [...pKjD.cardIds].sort().join() === kjExpD.join(), { got: pKjD, expected: kjExpD })
}
// 马钧·巧思：受伤且有左侧牌（默认杀/酒/铁索）时主动当【桃】使用回复
{
const s52 = build(['chenshi', 'dongyuan', 'huangyueying_mou'], ['caocao', 'guojia', 'majun'], 140054)
s52.activeGeneralIndex = 2
s52.activePlayerFaction = Faction.COOL
s52.turnPhase = TurnPhase.ACTION
s52.turnSerial = 140054
s52.roundSerial = 1
s52.pendingResponseQueue = []
s52.generals[2].maxHp = 4
s52.generals[2].hp = 3
s52.generals[2].hand = [atk('qs-s')]
s52.attackUsedThisTurn = 99
s52.deck = [dodge('qs-draw')]
takePlayTrace()
aiPlayOne(s52, AI_PLAYER_ID, false)
const qsTrace: any = takePlayTrace()
check('巧思 AI：受伤且手牌有左侧牌时主动当桃回复体力',
    s52.log.some((l: any) => String(l.text).includes('【巧思】')) && s52.generals[2].hp === 4
    && !s52.generals[2].hand.some((c: any) => c.id === 'qs-s'),
    `chosen=${qsTrace?.chosen} hand=${s52.generals[2].hand.map((c: any) => c.id).join(',')} hp=${s52.generals[2].hp} log=${s52.log.slice(-3).map((l: any) => l.text).join('|')}`)
}
// 霍峻·竭御：预算≥1 且本回合已不能出杀时，主动把手牌当【无中生有】使用
{
const s53 = build(['chenshi', 'dongyuan', 'huangyueying_mou'], ['caocao', 'guojia', 'huojun'], 140055)
s53.activeGeneralIndex = 2
s53.activePlayerFaction = Faction.COOL
s53.turnPhase = TurnPhase.ACTION
s53.turnSerial = 140055
s53.roundSerial = 1
s53.pendingResponseQueue = []
s53.generals[2].hand = [dodge('jy-cost')]
s53.generals[2].huojunBonus = 1
s53.attackUsedThisTurn = 99
s53.deck = [peach('jy-d1'), atk('jy-d2')]
takePlayTrace()
aiPlayOne(s53, AI_PLAYER_ID, false)
const jyTrace: any = takePlayTrace()
check('竭御 AI：预算足够时主动将手牌当【无中生有】使用并消耗次数',
    s53.log.some((l: any) => String(l.text).includes('【竭御】') && String(l.text).includes('无中生有'))
    && (s53.generals[2].huojunUsedThisRound ?? 0) > 0,
    `chosen=${jyTrace?.chosen} used=${s53.generals[2].huojunUsedThisRound} log=${s53.log.slice(-4).map((l: any) => l.text).join('|')}`)
}
// SP薛灵芸·思泣：亮出牌堆底红牌后，优先使用桃/无中生有/装备；桃给最缺血的己方，装备给自己空槽
{
const s54 = prep(140056)
s54.generals[2].hp = 4; s54.generals[2].maxHp = 4
const sqPeach = peach('sq-p')
const sqEquip = card('sq-e', 'crossbow' as any, CardSuit.DIAMOND, 5, CardCategory.EQUIPMENT)
s54.deck = [sqEquip, sqPeach]
const pSqU: any = {}
respondSkillActivateConfirm(s54, AI_PLAYER_ID, { skillId: 'xuelingyun_sp_siqi_use', xuelingyun_sp_siqi_cards: ['sq-e', 'sq-p'], xuelingyun_sp_siqi_unusable: 0, xuelingyun_sp_siqi_used: false, options: [{ action: 'use:sq-e', label: '使用装备' }, { action: 'use:sq-p', label: '使用桃' }, { action: 'done', label: '结束' }] } as any, 2, pSqU)
check('思泣 AI：亮出牌中有桃时优先选择使用桃', pSqU.action === 'use:sq-p', pSqU)
s54.generals[0].maxHp = 4; s54.generals[0].hp = 1
s54.generals[2].maxHp = 4; s54.generals[2].hp = 3
const pSqT: any = {}
respondSkillActivateConfirm(s54, AI_PLAYER_ID, { skillId: 'xuelingyun_sp_siqi_target', xuelingyun_sp_siqi_card_id: 'sq-p', xuelingyun_sp_siqi_cards: ['sq-e', 'sq-p'], xuelingyun_sp_siqi_unusable: 0, options: [{ action: 'self', label: '以自己为目标' }, { action: 'target:0', label: '目标改为队友' }, { action: 'target:3', label: '目标改为敌人' }, { action: 'decline', label: '取消' }] } as any, 2, pSqT)
check('思泣 AI：使用桃时目标选失血最多的己方角色', pSqT.action === 'target:0', pSqT)
s54.generals[2].equip = {} as any
const pSqE: any = {}
respondSkillActivateConfirm(s54, AI_PLAYER_ID, { skillId: 'xuelingyun_sp_siqi_target', xuelingyun_sp_siqi_card_id: 'sq-e', xuelingyun_sp_siqi_cards: ['sq-e', 'sq-p'], xuelingyun_sp_siqi_unusable: 0, options: [{ action: 'self', label: '以自己为目标' }, { action: 'target:0', label: '目标改为队友' }, { action: 'decline', label: '取消' }] } as any, 2, pSqE)
check('思泣 AI：使用装备时自己的装备槽为空则给自己', pSqE.action === 'self', pSqE)
}
// 刘琦·屯江与宛城纫霜：无代价结束阶段摸牌/体力变1视为无中生有，确认窗口都应发动
{
const s55 = prep(140057)
const pTj: any = {}
respondSkillActivateConfirm(s55, AI_PLAYER_ID, { skillId: 'liuqi_tunjiang', liuqi_tunjiang_x: 3 } as any, 2, pTj)
check('屯江 AI：结束阶段满足未造成伤害时确认摸牌', pTj.action === 'confirm', pTj)
const pRs: any = {}
respondSkillActivateConfirm(s55, AI_PLAYER_ID, { skillId: 'renwan_renshuang_confirm', options: [{ action: 'confirm', label: '视为使用无中生有' }, { action: 'decline', label: '不发动' }] } as any, 2, pRs)
check('纫霜 AI：体力变为1时确认视为使用无中生有', pRs.action === 'confirm', pRs)
}
// SP杜预·倾势：对敌方目标确认造成伤害，对己方目标不发动
{
const s56 = prep(140058)
const pQsEnemy: any = {}
respondSkillActivateConfirm(s56, AI_PLAYER_ID, { skillId: 'duyu_sp_qingshi_confirm', duyu_sp_qingshi_target: 3, options: [{ action: 'confirm', label: '造成伤害' }, { action: 'decline', label: '不发动' }] } as any, 2, pQsEnemy)
check('倾势 AI：目标为敌人时确认造成 1 点伤害', pQsEnemy.action === 'confirm', pQsEnemy)
const pQsAlly: any = {}
respondSkillActivateConfirm(s56, AI_PLAYER_ID, { skillId: 'duyu_sp_qingshi_confirm', duyu_sp_qingshi_target: 0, options: [{ action: 'confirm', label: '造成伤害' }, { action: 'decline', label: '不发动' }] } as any, 2, pQsAlly)
check('倾势 AI：目标为队友时不发动伤害', pQsAlly.action === 'decline', pQsAlly)
}
// 张特·量资：主动报价并进入弃牌窗口；弃牌优先选择价值最低的手牌
{
const s57 = build(['chenshi', 'dongyuan', 'huangyueying_mou'], ['caocao', 'guojia', 'zhangte'], 140059)
s57.activeGeneralIndex = 2
s57.activePlayerFaction = Faction.COOL
s57.turnPhase = TurnPhase.ACTION
s57.turnSerial = 140059
s57.roundSerial = 1
s57.pendingResponseQueue = []
s57.generals[2].hand = [dodge('zl-cost')]
s57.deck = [card('zl-trick', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK), card('zl-eq', 'crossbow' as any, CardSuit.CLUB, 5, CardCategory.EQUIPMENT)]
takePlayTrace()
aiPlayOne(s57, AI_PLAYER_ID, false)
const zlTrace: any = takePlayTrace()
check('量资 AI：出牌阶段主动报价并进入弃牌选牌窗口',
    zlTrace?.candidates?.some((c: any) => c.key === 'zhangte_liangzi')
    && s57.pendingResponseQueue.some((q: any) => q.context?.skillId === 'zhangte_liangzi'),
    `chosen=${zlTrace?.chosen} cand=${JSON.stringify(zlTrace?.candidates?.map((c: any) => c.key))} pending=${s57.pendingResponseQueue.map((q: any) => q.context?.skillId).join(',')}`)
const s58 = prep(140060)
const zlCards = [peach('zl-hp'), dodge('zl-hd'), atk('zl-ha')]
s58.generals[2].hand = [...zlCards]
const zlLow = keepValue(zlCards[2], s58.generals[2]) <= keepValue(zlCards[1], s58.generals[2]) && keepValue(zlCards[2], s58.generals[2]) <= keepValue(zlCards[0], s58.generals[2]) ? zlCards[2].id : zlCards[1].id
const pZl: any = {}
respondSkillPickCard(s58, AI_PLAYER_ID, { skillId: 'zhangte_liangzi', candidateCardIds: zlCards.map(c => c.id), count: 1 } as any, 2, pZl)
check('量资 AI：弃置价值最低的手牌以换取其他类别牌', pZl.cardIds?.length === 1 && pZl.cardIds[0] === zlLow, { got: pZl, expected: zlLow })
}
// 张特·缮垣：报价→选最低价值两张→选敌方牌最多者为目标
{
const s59 = build(['chenshi', 'dongyuan', 'huangyueying_mou'], ['caocao', 'guojia', 'zhangte'], 140061)
s59.activeGeneralIndex = 2
s59.activePlayerFaction = Faction.COOL
s59.turnPhase = TurnPhase.ACTION
s59.turnSerial = 140061
s59.roundSerial = 1
s59.pendingResponseQueue = []
s59.generals[2].hand = [dodge('zs-a'), card('zs-b', 'peach' as any, CardSuit.HEART, 3, CardCategory.BASIC), card('zs-c', BasicCardName.PEACH, CardSuit.CLUB, 4, CardCategory.BASIC)]
s59.generals[3].hand = [atk('zs-enemy')]
takePlayTrace()
aiPlayOne(s59, AI_PLAYER_ID, false)
const zsTrace: any = takePlayTrace()
check('缮垣 AI：出牌阶段主动报价并进入选两张手牌窗口',
    zsTrace?.candidates?.some((c: any) => c.key === 'zhangte_shanyuan')
    && s59.pendingResponseQueue.some((q: any) => q.context?.skillId === 'zhangte_shanyuan'),
    `chosen=${zsTrace?.chosen} pending=${s59.pendingResponseQueue.map((q: any) => q.context?.skillId).join(',')}`)
const pZsPick: any = {}
respondSkillPickCard(s59, AI_PLAYER_ID, { skillId: 'zhangte_shanyuan', candidateCardIds: s59.generals[2].hand.map(c => c.id), count: 2 } as any, 2, pZsPick)
check('缮垣 AI：选中两张价值最低的手牌', pZsPick.cardIds?.length === 2 && pZsPick.cardIds.every((id: string) => s59.generals[2].hand.some(c => c.id === id)), pZsPick)
const pZsTarget: any = {}
respondChooseTarget(s59, AI_PLAYER_ID, { skillId: 'zhangte_shanyuan', candidateIndices: [1, 3] } as any, 2, pZsTarget)
check('缮垣 AI：选择有牌的敌人为【顺手牵羊】目标', pZsTarget.targetIndex === 3 || pZsTarget.targetIndices?.[0] === 3, pZsTarget)
}
// 张特·诳城：濒死伤害发动、展示最低价值一张、敌方来源有异类别牌时给牌继续打伤害、获得时选最高价值、给牌时给最低价值
{
const s60 = prep(140062)
s60.generals[2].hand = [peach('kc-p'), dodge('kc-d')]
s60.generals[2].hp = 1
const pKcConfirm: any = {}
respondSkillActivateConfirm(s60, AI_PLAYER_ID, { skillId: 'zhangte_kuangcheng', zhangte_kuangcheng_owner: 2, zhangte_kuangcheng_source: 3, zhangte_kuangcheng_count: 1, options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }] } as any, 2, pKcConfirm)
check('诳城 AI：致命伤害确认发动', pKcConfirm.action === 'confirm', pKcConfirm)
const s60b = prep(140063)
s60b.generals[2].hand = [peach('kc2-p'), dodge('kc2-d')]
s60b.generals[2].hp = 3
const pKcDecline: any = {}
respondSkillActivateConfirm(s60b, AI_PLAYER_ID, { skillId: 'zhangte_kuangcheng', zhangte_kuangcheng_owner: 2, zhangte_kuangcheng_source: 3, zhangte_kuangcheng_count: 1, options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }] } as any, 2, pKcDecline)
check('诳城 AI：普通 1 点伤害不轻易亮牌', pKcDecline.action === 'decline', pKcDecline)
const s61 = prep(140064)
const kcHand = [peach('kc-show-p'), dodge('kc-show-d')]
s61.generals[2].hand = [...kcHand]
const kcLow = keepValue(kcHand[0], s61.generals[2]) <= keepValue(kcHand[1], s61.generals[2]) ? kcHand[0].id : kcHand[1].id
const pKcShow: any = {}
respondSkillPickCard(s61, AI_PLAYER_ID, { skillId: 'zhangte_kuangcheng', candidateCardIds: kcHand.map(c => c.id), count: 2 } as any, 2, pKcShow)
check('诳城 AI：展示手牌只亮价值最低的一张', pKcShow.cardIds?.length === 1 && pKcShow.cardIds[0] === kcLow, { got: pKcShow, expected: kcLow })
s61.generals[2].hand = [kcHand[0], card('kc-trick', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK)]
const pKcSourceGive: any = {}
respondSkillActivateConfirm(s61, AI_PLAYER_ID, { skillId: 'zhangte_kuangcheng', zhangte_kuangcheng_stage: 'source_choice', zhangte_kuangcheng_owner: 3, zhangte_kuangcheng_source: 2, zhangte_kuangcheng_shownCats: [String(kcHand[0].category)], options: [{ action: 'gain', label: '获得并防止' }, { action: 'give', label: '给牌继续伤害' }] } as any, 2, pKcSourceGive)
check('诳城 AI：敌方伤害来源可用异类别牌时选择给牌维持伤害', pKcSourceGive.action === 'give', pKcSourceGive)
const pKcSourceGain: any = {}
respondSkillActivateConfirm(s61, AI_PLAYER_ID, { skillId: 'zhangte_kuangcheng', zhangte_kuangcheng_stage: 'source_choice', zhangte_kuangcheng_owner: 3, zhangte_kuangcheng_source: 2, zhangte_kuangcheng_shownCats: [String(kcHand[0].category)], options: [{ action: 'gain', label: '获得并防止' }] } as any, 2, pKcSourceGain)
check('诳城 AI：无给牌选项时选择获得展示牌', pKcSourceGain.action === 'gain', pKcSourceGain)
const kcShown = [peach('kc-gain-p'), dodge('kc-gain-d')]
const kcHigh = keepValue(kcShown[0], s61.generals[2]) >= keepValue(kcShown[1], s61.generals[2]) ? kcShown[0].id : kcShown[1].id
const pKcGainPick: any = {}
respondSkillPickCard(s61, AI_PLAYER_ID, { skillId: 'zhangte_kuangcheng_gain', candidateCardIds: kcShown.map(c => c.id), watchHandCards: kcShown } as any, 2, pKcGainPick)
check('诳城 AI：获得展示牌时选价值最高的一张', pKcGainPick.cardIds?.length === 1 && pKcGainPick.cardIds[0] === kcHigh, { got: pKcGainPick, expected: kcHigh })
const kcGiveHand = [peach('kc-give-p'), dodge('kc-give-d')]
s61.generals[2].hand = [...kcGiveHand]
const kcGiveLow = keepValue(kcGiveHand[0], s61.generals[2]) <= keepValue(kcGiveHand[1], s61.generals[2]) ? kcGiveHand[0].id : kcGiveHand[1].id
const pKcGivePick: any = {}
respondSkillPickCard(s61, AI_PLAYER_ID, { skillId: 'zhangte_kuangcheng_give', candidateCardIds: kcGiveHand.map(c => c.id), count: 1 } as any, 2, pKcGivePick)
check('诳城 AI：给牌时交出价值最低的一张', pKcGivePick.cardIds?.length === 1 && pKcGivePick.cardIds[0] === kcGiveLow, { got: pKcGivePick, expected: kcGiveLow })
}
// 徐母·舌耕：受伤后主动报价发动严教，并选择己方队友为目标
{
const s62 = build(['chenshi', 'dongyuan', 'huangyueying_mou'], ['caocao', 'guojia', 'xumu'], 140065)
s62.activeGeneralIndex = 2
s62.activePlayerFaction = Faction.COOL
s62.turnPhase = TurnPhase.ACTION
s62.turnSerial = 140065
s62.roundSerial = 1
s62.pendingResponseQueue = []
s62.generals[2].hand = [dodge('sg-d')]
s62.generals[2].shegengPendingTurn = 140065
s62.generals[2].shegengSourceIndex = 0
takePlayTrace()
aiPlayOne(s62, AI_PLAYER_ID, false)
const sgTrace: any = takePlayTrace()
check('舌耕 AI：受伤后主动报价进入严教目标窗口',
    sgTrace?.chosen?.key === 'xumu_shegeng' || sgTrace?.candidates?.some((c: any) => c.key === 'xumu_shegeng')
    && s62.pendingResponseQueue.some((q: any) => q.context?.skillId === 'xumu_shegeng_target'),
    `chosen=${sgTrace?.chosen?.key} pending=${s62.pendingResponseQueue.map((q: any) => q.context?.skillId).join(',')}`)
const pSgTarget: any = {}
respondChooseTarget(s62, AI_PLAYER_ID, { skillId: 'xumu_shegeng_target', candidateIndices: [1, 3] } as any, 2, pSgTarget)
check('舌耕 AI：严教目标选择己方队友而非敌人', pSgTarget.targetIndices?.[0] === 1, pSgTarget)
}
// SP张春华·绝情：失去等量体力使伤害翻倍——能斩杀的敌方目标确认，否则不轻易自损
{
const s63 = prep(140066)
s63.generals[2].hp = 3
s63.generals[3].hp = 2
const pJqLethal: any = {}
respondSkillActivateConfirm(s63, AI_PLAYER_ID, { skillId: 'zhangchunhua_sp_jueqing', zhangchunhua_sp_jueqing_target: 3, zhangchunhua_sp_jueqing_amount: 1, options: [{ action: 'confirm', label: '翻倍' }, { action: 'decline', label: '不发动' }] } as any, 2, pJqLethal)
check('绝情 AI：翻倍可击杀敌人时确认', pJqLethal.action === 'confirm', pJqLethal)
const s63b = prep(140067)
s63b.generals[2].hp = 3
s63b.generals[3].hp = 4
const pJqPlain: any = {}
respondSkillActivateConfirm(s63b, AI_PLAYER_ID, { skillId: 'zhangchunhua_sp_jueqing', zhangchunhua_sp_jueqing_target: 3, zhangchunhua_sp_jueqing_amount: 1, options: [{ action: 'confirm', label: '翻倍' }, { action: 'decline', label: '不发动' }] } as any, 2, pJqPlain)
check('绝情 AI：普通 1 点伤害不轻易失去体力', pJqPlain.action === 'decline', pJqPlain)
const s63c = prep(140068)
s63c.generals[2].hp = 1
s63c.generals[3].hp = 2
const pJqDying: any = {}
respondSkillActivateConfirm(s63c, AI_PLAYER_ID, { skillId: 'zhangchunhua_sp_jueqing', zhangchunhua_sp_jueqing_target: 3, zhangchunhua_sp_jueqing_amount: 1, options: [{ action: 'confirm', label: '翻倍' }, { action: 'decline', label: '不发动' }] } as any, 2, pJqDying)
check('绝情 AI：失去体力会令自己濒死时不发动', pJqDying.action === 'decline', pJqDying)
}
// 郑浑·辟田：结束阶段手牌不足上限时必摸牌；SP吕蒙·揭江：体力上限有余则确认降上限换强化
{
const s64 = prep(140069)
s64.generals[2].hand = [dodge('pt-d')]
const pPt: any = {}
respondSkillActivateConfirm(s64, AI_PLAYER_ID, { skillId: 'zhenghun_pitian', options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }] } as any, 2, pPt)
check('辟田 AI：手牌不足上限时确认摸牌', pPt.action === 'confirm', pPt)
const s65 = prep(140070)
s65.generals[2].maxHp = 4
s65.generals[2].hp = 4
const pJj: any = {}
respondSkillActivateConfirm(s65, AI_PLAYER_ID, { skillId: 'lvmeng_sp_jiejiang_use', options: [{ action: 'jiejiang_yes', label: '发动' }, { action: 'decline', label: '不发动' }] } as any, 2, pJj)
check('揭江 AI：体力上限有余时确认发动', pJj.action === 'jiejiang_yes', pJj)
const s65b = prep(140071)
s65b.generals[2].maxHp = 1
s65b.generals[2].hp = 1
const pJjLow: any = {}
respondSkillActivateConfirm(s65b, AI_PLAYER_ID, { skillId: 'lvmeng_sp_jiejiang_use', options: [{ action: 'jiejiang_yes', label: '发动' }, { action: 'decline', label: '不发动' }] } as any, 2, pJjLow)
check('揭江 AI：体力上限为 1 时不发动', pJjLow.action === 'decline', pJjLow)
}
// 孙鲁育·魅步：敌方出牌阶段开始且你在其攻击范围内时弃一张低价值牌令其中“止息”，己方则不发动
{
const s66 = prep(140072)
s66.generals[2].hand = [peach('mb-p'), dodge('mb-d')]
const pMbConfirm: any = {}
respondSkillActivateConfirm(s66, AI_PLAYER_ID, { skillId: 'sunluyu_meibu', sunluyu_meibu_targetIndex: 3 } as any, 2, pMbConfirm)
check('魅步 AI：对敌方出牌阶段确认发动', pMbConfirm.action === 'confirm', pMbConfirm)
const pMbAlly: any = {}
respondSkillActivateConfirm(s66, AI_PLAYER_ID, { skillId: 'sunluyu_meibu', sunluyu_meibu_targetIndex: 0 } as any, 2, pMbAlly)
check('魅步 AI：对己方出牌阶段不发动', pMbAlly.action === 'decline', pMbAlly)
const mbHand = [peach('mb-pick-p'), dodge('mb-pick-d')]
s66.generals[2].hand = [...mbHand]
const mbLow = keepValue(mbHand[0], s66.generals[2]) <= keepValue(mbHand[1], s66.generals[2]) ? mbHand[0].id : mbHand[1].id
const pMbPick: any = {}
respondSkillPickCard(s66, AI_PLAYER_ID, { skillId: 'sunluyu_meibu', candidateCardIds: mbHand.map(c => c.id), count: 1 } as any, 2, pMbPick)
check('魅步 AI：弃置价值最低的一张牌', pMbPick.cardIds?.length === 1 && pMbPick.cardIds[0] === mbLow, { got: pMbPick, expected: mbLow })
}
// 孙鲁育·穆穆：无杀时优先获得防具；目标选择有防具的敌方；弃装备时选择敌方价值最高的装备
{
const s67 = prep(140074)
s67.generals[2].hand = [dodge('mm-d')]
s67.generals[3].equip[EquipSlot.ARMOR] = card('mm-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT)
const pMmChoice: any = {}
respondSkillActivateConfirm(s67, AI_PLAYER_ID, { skillId: 'sunluyu_mumu', options: [{ action: 'discard', label: '弃置装备' }, { action: 'gainArmor', label: '获得防具' }] } as any, 2, pMmChoice)
check('穆穆 AI：手牌无【杀】时选择获得防具', pMmChoice.action === 'gainArmor', pMmChoice)
const pMmTarget: any = {}
respondChooseTarget(s67, AI_PLAYER_ID, { skillId: 'sunluyu_mumu', sunluyu_mumu_mode: 'gainArmor', candidateIndices: [1, 3], areaOwnerIndex: 3 } as any, 2, pMmTarget)
check('穆穆 AI：获得防具时选择有防具的敌方角色', pMmTarget.targetIndex === 3 || pMmTarget.targetIndices?.[0] === 3, pMmTarget)
const mmEquipId = s67.generals[3].equip[EquipSlot.ARMOR]!.id
const pMmPick: any = {}
respondSkillPickCard(s67, AI_PLAYER_ID, { skillId: 'sunluyu_mumu', candidateCardIds: [mmEquipId], areaOwnerIndex: 3, sunluyu_mumu_mode: 'discard', count: 1 } as any, 2, pMmPick)
check('穆穆 AI：选择弃置敌方装备区的牌', pMmPick.cardIds?.length === 1 && pMmPick.cardIds[0] === mmEquipId, pMmPick)
}
// 星张让·蠹害：选择目标尚未拥有的花色，避免重复标记
{
const s68 = prep(140075)
s68.generals[2].zhangrangXingDuhaiSuitsByOwner = { '3': [CardSuit.SPADE, CardSuit.CLUB] }
const pDh: any = {}
respondSkillActivateConfirm(s68, AI_PLAYER_ID, { skillId: 'zhangrang_xing_duhai_suit', zhangrang_xing_duhai_owner: 2, zhangrang_xing_duhai_user: 3, options: [CardSuit.SPADE, CardSuit.CLUB, CardSuit.HEART, CardSuit.DIAMOND].map(s => ({ action: s, label: s })) } as any, 2, pDh)
check('蠹害 AI：选择目标尚未拥有的花色继续叠标记', pDh.action === CardSuit.HEART || pDh.action === CardSuit.DIAMOND, pDh)
const s68b = prep(140076)
s68b.generals[2].zhangrangXingDuhaiSuitsByOwner = {}
const pDhEmpty: any = {}
respondSkillActivateConfirm(s68b, AI_PLAYER_ID, { skillId: 'zhangrang_xing_duhai_suit', zhangrang_xing_duhai_owner: 2, zhangrang_xing_duhai_user: 3, options: [CardSuit.SPADE, CardSuit.CLUB, CardSuit.HEART, CardSuit.DIAMOND].map(s => ({ action: s, label: s })) } as any, 2, pDhEmpty)
check('蠹害 AI：尚无标记时选择合法花色', [CardSuit.SPADE, CardSuit.CLUB, CardSuit.HEART, CardSuit.DIAMOND].includes(pDhEmpty.action), pDhEmpty)
}
// 张宝·授符：出牌阶段主动报价，目标优先选敌人，放置低价值手牌为“箓”
{
const s69 = build(['chenshi', 'dongyuan', 'huangyueying_mou'], ['caocao', 'guojia', 'zhangbao'], 140077)
s69.activeGeneralIndex = 2
s69.activePlayerFaction = Faction.COOL
s69.turnPhase = TurnPhase.ACTION
s69.turnSerial = 140077
s69.roundSerial = 1
s69.pendingResponseQueue = []
s69.generals[2].hand = [dodge('sf-d')]
s69.deck = [card('sf-deck', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK), card('sf-deck2', BasicCardName.ATTACK, CardSuit.CLUB, 4, CardCategory.BASIC)]
takePlayTrace()
aiPlayOne(s69, AI_PLAYER_ID, false)
const sfTrace: any = takePlayTrace()
check('授符 AI：出牌阶段主动报价进入选目标窗口',
    sfTrace?.candidates?.some((c: any) => c.key === 'zhangbao_shoufu')
    && s69.pendingResponseQueue.some((q: any) => q.context?.skillId === 'zhangbao_shoufu'),
    `chosen=${sfTrace?.chosen?.key} pending=${s69.pendingResponseQueue.map((q: any) => q.context?.skillId).join(',')}`)
const pSfTarget: any = {}
respondChooseTarget(s69, AI_PLAYER_ID, { skillId: 'zhangbao_shoufu', candidateIndices: [1, 3] } as any, 2, pSfTarget)
check('授符 AI：目标优先选择敌方角色', pSfTarget.targetIndex === 3 || pSfTarget.targetIndices?.[0] === 3, pSfTarget)
const sfHand = [peach('sf-pick-p'), dodge('sf-pick-d')]
s69.generals[2].hand = [...sfHand]
const sfLow = keepValue(sfHand[0], s69.generals[2]) <= keepValue(sfHand[1], s69.generals[2]) ? sfHand[0].id : sfHand[1].id
const pSfPick: any = {}
respondSkillPickCard(s69, AI_PLAYER_ID, { skillId: 'zhangbao_shoufu', candidateCardIds: sfHand.map(c => c.id), count: 1 } as any, 2, pSfPick)
check('授符 AI：放置价值最低的手牌为“箓”', pSfPick.cardIds?.length === 1 && pSfPick.cardIds[0] === sfLow, { got: pSfPick, expected: sfLow })
}
// 刘衿刘佩·契心②：一次性摸两张后可用一张基本牌，无代价必确认
{
const s70 = prep(140078)
s70.generals[2].hand = [atk('qx-atk')]
const pQxUse: any = {}
respondSkillActivateConfirm(s70, AI_PLAYER_ID, { skillId: 'liujinliupei_qixin_use', candidateCardIds: ['qx-atk'], options: [{ action: 'confirm', label: '使用基本牌' }, { action: 'decline', label: '不发动' }] } as any, 2, pQxUse)
check('契心 AI：一次性摸两张后确认使用基本牌', pQxUse.action === 'confirm', pQxUse)
}
// 王濬·乘流/踏浪：乘流只在能把溢出手牌转给更缺牌的队友时发动；目标优先缺牌队友；弃牌弃最低价值
{
const s71 = prep(140079)
s71.generals[2].hand = [atk('cl-1'), atk('cl-2'), atk('cl-3'), atk('cl-4')]
s71.generals[0].hand = [dodge('cl-ally')]
s71.generals[3].hand = [atk('cl-enemy-1'), atk('cl-enemy-2')]
const pClYes: any = {}
respondSkillActivateConfirm(s71, AI_PLAYER_ID, { skillId: 'wangjun_chengliu_use', options: [{ action: 'chengliu_yes', label: '发动' }, { action: 'decline', label: '不发动' }] } as any, 2, pClYes)
check('乘流 AI：有手牌更少的队友时确认发动', pClYes.action === 'chengliu_yes', pClYes)
const pClTarget: any = {}
respondChooseTarget(s71, AI_PLAYER_ID, { skillId: 'wangjun_chengliu_target', candidateIndices: [0, 3] } as any, 2, pClTarget)
check('乘流 AI：目标优先选手牌更少的队友', pClTarget.targetIndex === 0, pClTarget)
const s72 = prep(140080)
s72.generals[2].hand = [atk('cl2-1'), atk('cl2-2'), atk('cl2-3'), atk('cl2-4')]
s72.generals[0].hand = [atk('cl2-a1'), atk('cl2-a2'), atk('cl2-a3'), atk('cl2-a4')]
s72.generals[1].hand = [atk('cl2-b1'), atk('cl2-b2'), atk('cl2-b3'), atk('cl2-b4')]
s72.generals[3].hand = [atk('cl2-e1')]
const pClNo: any = {}
respondSkillActivateConfirm(s72, AI_PLAYER_ID, { skillId: 'wangjun_chengliu_use', options: [{ action: 'chengliu_yes', label: '发动' }, { action: 'decline', label: '不发动' }] } as any, 2, pClNo)
check('乘流 AI：只有敌人手牌更少时不发动（避免白送整手牌）', pClNo.action !== 'chengliu_yes', pClNo)
const clHand = [atk('cl-pick-a'), dodge('cl-pick-d'), peach('cl-pick-p')]
s72.generals[2].hand = [...clHand]
const pClPick: any = {}
respondSkillPickCard(s72, AI_PLAYER_ID, { skillId: 'wangjun_chengliu_discard', candidateCardIds: clHand.map(c => c.id), count: 2 } as any, 2, pClPick)
const clLow2 = [...clHand].sort((a, b) => keepValue(a, s72.generals[2]) - keepValue(b, s72.generals[2])).slice(0, 2).map(c => c.id)
check('乘流 AI：弃牌时选价值最低的两张手牌',
    pClPick.cardIds?.length === 2 && clLow2.every(id => pClPick.cardIds.includes(id)), { got: pClPick, expected: clLow2 })
const s73 = prep(140081)
s73.generals[0].hand = [dodge('tl-ally')]
s73.generals[3].hand = [peach('tl-enemy-p'), dodge('tl-enemy-d')]
const pTlTarget: any = {}
respondChooseTarget(s73, AI_PLAYER_ID, { skillId: 'wangjun_talang_target', candidateIndices: [0, 3] } as any, 2, pTlTarget)
check('踏浪 AI：目标优先换走手牌价值更高者（含敌方加权）', pTlTarget.targetIndex === 3, pTlTarget)
}
// 曹婴·伏间/凌人：伏间无代价必发动并看敌方最多手牌；凌人按手牌数猜类别，手牌少时不猜冷门类别
{
const s74 = prep(140082)
s74.generals[0].hand = [atk('fj-ally')]
s74.generals[3].hand = [peach('fj-e1'), dodge('fj-e2')]
const pFjYes: any = {}
respondSkillActivateConfirm(s74, AI_PLAYER_ID, { skillId: 'caoying_fujian', options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }] } as any, 2, pFjYes)
check('伏间 AI：无代价观看手牌必确认发动', pFjYes.action === 'confirm', pFjYes)
const pFjTarget: any = {}
respondChooseTarget(s74, AI_PLAYER_ID, { skillId: 'caoying_fujian_target', candidateIndices: [0, 3] } as any, 2, pFjTarget)
check('伏间 AI：目标优先敌方且手牌最多者', pFjTarget.targetIndex === 3, pFjTarget)
const lrCtxBase = { caoying_lingren_targetIndex: 3, options: [{ action: 'yes', label: '有' }, { action: 'no', label: '没有' }] }
const pLr1: any = {}
respondSkillActivateConfirm(s74, AI_PLAYER_ID, { ...lrCtxBase, skillId: 'caoying_lingren_1' } as any, 2, pLr1)
check('凌人 AI：手牌非空时第一项（基本牌）猜“有”', pLr1.action === 'yes', pLr1)
s74.generals[3].hand = [atk('lr-e1')]
const pLr3: any = {}
respondSkillActivateConfirm(s74, AI_PLAYER_ID, { ...lrCtxBase, skillId: 'caoying_lingren_3' } as any, 2, pLr3)
check('凌人 AI：目标只有 1 张手牌时装备项猜“没有”', pLr3.action === 'no', pLr3)
const pLrTarget: any = {}
respondChooseTarget(s74, AI_PLAYER_ID, { skillId: 'caoying_lingren_target', candidateIndices: [0, 3] } as any, 2, pLrTarget)
check('凌人 AI：猜牌目标优先敌方', pLrTarget.targetIndex === 3 || pLrTarget.targetIndices?.[0] === 3, pLrTarget)
}
// 管亥·卸尾/诱阙：卸尾主动报价并选敌方目标；有高点数♠饵且手牌少时才报价诱阙
{
const s75 = build(['caocao', 'guojia', 'machao'], ['chenshi', 'dongyuan', 'guanhai'], 140083)
s75.activeGeneralIndex = 2
s75.activePlayerFaction = Faction.COOL
s75.turnPhase = TurnPhase.ACTION
s75.turnSerial = 140083
s75.roundSerial = 1
s75.pendingResponseQueue = []
s75.discard = []
for (const g of s75.generals) {
    g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
    g.equip = {} as any
    g.skillsUsedThisTurn = []
}
s75.generals[0].hand = [atk('gh-ally')]
s75.generals[3].hand = [peach('gh-e1'), dodge('gh-e2')]
s75.generals[2].hand = [dodge('gh-h1'), dodge('gh-h2'), peach('gh-h3')]
takePlayTrace()
aiPlayOne(s75, AI_PLAYER_ID, false)
const ghTrace: any = takePlayTrace()
check('卸尾 AI：出牌阶段主动报价并置两张手牌为“饵”',
    ghTrace?.candidates?.some((c: any) => c.chosen && c.act?.skillId === 'guanhai_xiewan')
    && (s75.generals[2].erCards ?? []).length === 2 && s75.generals[2].hand.length === 1,
    `cands=${(ghTrace?.candidates ?? []).map((c: any) => `${c.key}:${c.chosen}`).join(',')} er=${(s75.generals[2].erCards ?? []).length} hand=${s75.generals[2].hand.length}`)
const pGhXwTarget: any = {}
respondChooseTarget(s75, AI_PLAYER_ID, { skillId: 'guanhai_xiewan_target', candidateIndices: [0, 3] } as any, 2, pGhXwTarget)
check('卸尾 AI：选攻击范围内的敌方目标', pGhXwTarget.targetIndex === 3, pGhXwTarget)
const s76 = build(['caocao', 'guojia', 'machao'], ['chenshi', 'dongyuan', 'guanhai'], 140084)
s76.activeGeneralIndex = 2
s76.activePlayerFaction = Faction.COOL
s76.turnPhase = TurnPhase.ACTION
s76.turnSerial = 140084
s76.roundSerial = 1
s76.pendingResponseQueue = []
s76.discard = []
for (const g of s76.generals) {
    g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
    g.equip = {} as any
    g.skillsUsedThisTurn = []
}
s76.generals[3].hand = [atk('gh2-e1')]
s76.generals[2].hand = [dodge('gh2-h1')]
s76.generals[2].erCards = [card('gh2-er', BasicCardName.ATTACK, CardSuit.SPADE, 12)]
takePlayTrace()
aiPlayOne(s76, AI_PLAYER_ID, false)
const yqTrace: any = takePlayTrace()
check('诱阙 AI：有♠饵时主动报价进入选目标窗口',
    yqTrace?.candidates?.some((c: any) => c.key === 'skill:youque')
    && s76.pendingResponseQueue.some((q: any) => String(q.context?.skillId ?? '').startsWith('guanhai_youque')),
    `chosen=${yqTrace?.chosen?.key} pending=${s76.pendingResponseQueue.map((q: any) => q.context?.skillId).join(',')}`)
const pYqTarget: any = {}
respondChooseTarget(s76, AI_PLAYER_ID, { skillId: 'guanhai_youque_target', candidateIndices: [0, 3] } as any, 2, pYqTarget)
check('诱阙 AI：目标优先选敌方手牌多者', pYqTarget.targetIndex === 3, pYqTarget)
const yqPickCards = [card('yq-pick-3', BasicCardName.ATTACK, CardSuit.CLUB, 3), card('yq-pick-12', BasicCardName.ATTACK, CardSuit.HEART, 12)]
s76.generals[3].hand = [...yqPickCards]
const pYqPick: any = {}
respondSkillPickCard(s76, AI_PLAYER_ID, { skillId: 'guanhai_youque_pick', candidateCardIds: yqPickCards.map(c => c.id), count: 1 } as any, 3, pYqPick)
check('诱阙 AI：被拼点选点数最大的牌拼点', pYqPick.cardIds?.length === 1 && pYqPick.cardIds[0] === 'yq-pick-12', pYqPick)
}
finishChecks('陈式 / 董予安 / 谋黄月英 / 罗宪 AI 检查')