/**
 * 第四十四批：SP貂蝉秘会/死志、谋郭嘉天妒/遗计、界荀彧驱虎/节命的攻略口径与 AI 内化。
 */
import {
    BasicCardName, CardCategory, CardSuit, Faction, ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import {
    respondChooseTarget, respondSkillActivateConfirm, respondSkillInteractions, respondSkillPickCard,
} from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第四十四批：SP貂蝉 / 谋郭嘉 / 界荀彧]')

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

// ── SP貂蝉·秘会：敌方拿敌方的弃牌，队友拿我给剩的摸牌/出牌/弃牌；目标优先队友、无队友选最强敌人 ──
{
    const s = prep(['diaochan_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99401)
    const pEnemy: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'diaochan_sp_mihui', diaochan_sp_mihui_partnerIndex: 3,
        options: [
            { action: 'take:draw,action,discard', label: '你：摸牌/出牌/弃牌' },
            { action: 'take:draw,action,end', label: '你：摸牌/出牌/结束' },
            { action: 'take:prep,judge,end', label: '你：准备/判定/结束' },
        ],
    } as any, 0, pEnemy)
    check('秘会选阶段 AI：选男性敌人时自己拿摸牌/出牌/结束，把弃牌留给敌人',
        pEnemy.action === 'take:draw,action,end', pEnemy)

    const pAlly: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'diaochan_sp_mihui', diaochan_sp_mihui_partnerIndex: 1,
        options: [
            { action: 'take:draw,action,end', label: '你：摸牌/出牌/结束' },
            { action: 'take:prep,judge,end', label: '你：准备/判定/结束' },
        ],
    } as any, 0, pAlly)
    check('秘会选阶段 AI：选男性队友时把摸牌/出牌交给队友补牌输出',
        pAlly.action === 'take:prep,judge,end', pAlly)

    // 秘密会目标：有男性队友时选队友（哪怕敌方手牌更多）
    s.generals[1].hand = [card('mh-a1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[3].hand = [card('mh-e1', BasicCardName.ATTACK, CardSuit.SPADE, 7), card('mh-e2', BasicCardName.DODGE, CardSuit.HEART, 2), card('mh-e3', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const pT1: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, { skillId: 'diaochan_sp_mihui', candidateIndices: [1, 3, 4] } as any, 0, pT1)
    check('秘会选目标 AI：优先选择男性队友（不因敌方牌多就选敌人）', pT1.targetIndex === 1, pT1)

    // 没有男性队友时选敌方手牌最多的（削弱强敌行动节奏）
    const sNoAlly = prep(['diaochan_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99402)
    sNoAlly.generals[3].hand = [card('mh-weak', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    sNoAlly.generals[4].hand = [card('mh-strong1', BasicCardName.ATTACK, CardSuit.SPADE, 7), card('mh-strong2', BasicCardName.DODGE, CardSuit.HEART, 2), card('mh-strong3', BasicCardName.PEACH, CardSuit.HEART, 3), card('mh-strong4', BasicCardName.ATTACK, CardSuit.CLUB, 8)]
    const pT2: any = {}
    respondChooseTarget(sNoAlly, AI_PLAYER_ID, { skillId: 'diaochan_sp_mihui', candidateIndices: [3, 4] } as any, 0, pT2)
    check('秘会选目标 AI：没有男性队友时选择手牌最多的男性敌人',
        pT2.targetIndex === 4, pT2)
}

// ── SP貂蝉·死志：低血/手牌差放弃；拼点优先红色大点 ──
{
    const s = prep(['diaochan_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99403)
    const dc = s.generals[0]
    dc.hp = 2
    dc.hand = [card('sz-red-k', BasicCardName.ATTACK, CardSuit.HEART, 13), card('sz-low', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    const pOk: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'diaochan_sp_sizhi' } as any, 0, pOk)
    check('死志确认 AI：2 血且有红色大点时发动（有终止重复的把握）', pOk.action === 'confirm', pOk)

    dc.hp = 1
    const pLowHp: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'diaochan_sp_sizhi' } as any, 0, pLowHp)
    check('死志确认 AI：1 血时不主动发动（避免结束阶段扣血濒死）', pLowHp.action === 'decline', pLowHp)

    dc.hp = 2
    dc.hand = [card('sz-bad', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    const pBadHand: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'diaochan_sp_sizhi' } as any, 0, pBadHand)
    check('死志确认 AI：2 血但手牌只有一张小点黑牌时放弃（手牌差容易连续没赢）',
        pBadHand.action === 'decline', pBadHand)

    // 拼点选牌：红色大点优先，即便黑牌点数相同
    dc.hand = [
        card('sz-red-k', BasicCardName.ATTACK, CardSuit.HEART, 13),
        card('sz-low', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('sz-black-k', BasicCardName.ATTACK, CardSuit.SPADE, 13),
    ]
    s.pindian = { skillId: 'diaochan_sp_sizhi', initiatorIndex: 0, opponentIndex: 3 } as any
    const pPin: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'pindian', mode: 'pindian', count: 1,
        candidateCardIds: ['sz-red-k', 'sz-low', 'sz-black-k'],
    } as any, 0, pPin)
    check('死志拼点 AI：优先拿红色大点牌（赢且红牌可立即终止重复流程）',
        Array.isArray(pPin.cardIds) && pPin.cardIds[0] === 'sz-red-k', pPin)
}

// ── 谋郭嘉·天妒：阳面不凑保命牌、阴面低血不硬判；锦囊按攻略优先级；遗计自留防御牌 ──
{
    const s = prep(['guojia_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99404)
    const gj = s.generals[0]
    gj.tianduYang = true
    gj.hand = [
        card('td-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('td-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('td-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    const pYang3: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'guojia_mou_tiandu' } as any, 0, pYang3)
    check('天妒确认 AI：阳面只有一张非保命牌时不发动（不把桃/闪当素材）',
        pYang3.action !== 'confirm', pYang3)

    gj.hand = [
        card('td-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('td-s2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('td-peach2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    const pYang2: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'guojia_mou_tiandu' } as any, 0, pYang2)
    check('天妒确认 AI：阳面至少两张非保命牌时发动', pYang2.action === 'confirm', pYang2)

    gj.tianduYang = false
    gj.tianduDiscardedSuits = [String(CardSuit.HEART)]
    gj.hp = 1
    gj.hand = [card('td-yin-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const pYinLow: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'guojia_mou_tiandu' } as any, 0, pYinLow)
    check('天妒确认 AI：阴面 1 血且已有自伤花色时放弃判定',
        pYinLow.action !== 'confirm', pYinLow)

    gj.hp = 2
    const pYinOk: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'guojia_mou_tiandu' } as any, 0, pYinOk)
    check('天妒确认 AI：阴面 2 血时发动判定（拿判定牌）', pYinOk.action === 'confirm', pYinOk)

    // 阳面弃牌：优先不拿桃/闪/无懈
    gj.tianduYang = true
    gj.hand = [
        card('td-p1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('td-d1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('td-x1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('td-x2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ]
    const pCost: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'guojia_mou_tiandu', count: 2,
        candidateCardIds: ['td-p1', 'td-d1', 'td-x1', 'td-x2'],
    } as any, 0, pCost)
    check('天妒选牌 AI：弃牌素材避开桃/闪，优先两张普通【杀】',
        Array.isArray(pCost.cardIds) && pCost.cardIds.includes('td-x1')
        && pCost.cardIds.includes('td-x2') && !pCost.cardIds.includes('td-p1')
        && !pCost.cardIds.includes('td-d1'), pCost)

    // 天妒阳·视为使用的锦囊：有可偷敌人时优先顺手牵羊
    s.generals[3].hand = [card('td-enemy', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const pTrick: any = {}
    respondSkillInteractions(s, AI_PLAYER_ID, {
        type: ResponseType.SKILL_QICE_PICK, targetGeneralIndex: 0,
    } as any, { skillId: 'guojia_mou_tiandu', tianduYang: true } as any, 0, pTrick, [], {})
    check('天妒锦囊 AI：敌方有牌可选时优先视为使用【顺手牵羊】',
        pTrick.action === 'steal', pTrick)

    // 选目标：顺手/过河优先牌最多的敌人而不是残血空手敌人
    s.generals[4].hand = [
        card('td-e4-1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('td-e4-2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('td-e4-3', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.generals[3].hp = 1; s.generals[3].hand = []
    const pTgt2: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'guojia_mou_tiandu_use', guojia_mou_tiandu_trick: 'steal',
        candidateIndices: [3, 4],
    } as any, 0, pTgt2)
    check('天妒选目标 AI：顺手牵羊/过河拆桥优先手牌装备最多的敌人',
        pTgt2.targetIndex === 4, { after: pTgt2 })
}

// ── 谋郭嘉·遗计：濒死/受伤分牌时自己至少留一张防御牌 ──
{
    const s = prep(['guojia_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99405)
    const gj = s.generals[0]
    const peach = card('yj-peach', BasicCardName.PEACH, CardSuit.HEART, 3)
    const slash = card('yj-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    gj.hand = [peach, slash]
    s.generals[1].hand = []
    const p: any = {}
    respondSkillInteractions(s, AI_PLAYER_ID, {
        type: ResponseType.SKILL_YIJI_DISTRIBUTE, targetGeneralIndex: 0,
    } as any, {
        guojia_yiji_cardIds: [peach.id, slash.id], remaining: 2, guojia_yiji_anyHand: true,
    } as any, 0, p, [], {})
    check('遗计分牌 AI：谋郭嘉自己至少留一张防御牌（桃不下发），只把【杀】交给队友',
        Array.isArray(p.cardIds) && p.cardIds.includes(slash.id) && !p.cardIds.includes(peach.id),
        p)
}

// ── 界荀彧·驱虎：拼点用大点非防御牌；节命选项目标可给手牌超多敌人弃牌 ──
{
    const s = prep(['xunyu', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99406)
    s.generals[0].hand = [
        card('qh-peach-k', BasicCardName.PEACH, CardSuit.HEART, 13),
        card('qh-slash-5', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    s.pindian = { skillId: 'xunyu_quhu_skill', initiatorIndex: 0, opponentIndex: 3 } as any
    const pPin: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'pindian', mode: 'pindian', count: 1,
        candidateCardIds: ['qh-peach-k', 'qh-slash-5'],
    } as any, 0, pPin)
    check('驱虎拼点 AI：避开桃/闪/无懈，用大点普通牌拼点求胜',
        Array.isArray(pPin.cardIds) && pPin.cardIds[0] === 'qh-slash-5', pPin)

    // 节命选项：队友手牌满、敌方手牌 8（上限 3）时选选项1弃敌人牌
    const sJm = prep(['xunyu', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99407)
    const xy = sJm.generals[0]
    xy.hand = [
        card('qh-peach-k', BasicCardName.PEACH, CardSuit.HEART, 13),
        card('qh-slash-5', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    sJm.generals[3].hand = Array.from({ length: 12 }, (_, i) =>
        card(`jm-enemy-${i}`, BasicCardName.ATTACK, CardSuit.SPADE, 7))
    const pOpt: any = {}
    respondSkillActivateConfirm(sJm, AI_PLAYER_ID, {
        skillId: 'xunyu_jieming',
        xunyu_jieming_candidates: [0, 1, 2, 3, 4, 5],
        options: [
            { action: 'mode1', label: '选项1：摸X张，然后弃至X张' },
            { action: 'mode2', label: '选项2：摸两张，然后可能摸一张' },
        ],
    } as any, 0, pOpt)
    check('节命选项 AI：敌方手牌超多时选选项1强制其弃到体力上限',
        pOpt.action === 'mode1', pOpt)

    const pTgt: any = {}
    respondChooseTarget(sJm, AI_PLAYER_ID, {
        skillId: 'xunyu_jieming', xunyu_jieming_mode: 1,
        candidateIndices: [0, 1, 2, 3, 4, 5],
    } as any, 0, pTgt)
    check('节命选目标 AI：选项1能把牌超多的敌人作为目标（弃到上限）',
        pTgt.targetIndex === 3, pTgt)
}

finishChecks('第四十四批')