/**
 * 乱斗池非族系第三十二批·菜刀/多刀主题（魏延 / 星文丑 / 文钦）
 * 攻略规则见 docs/handbook/annotations/groups/{weiyan,wenchou_xing,wenqin}.json。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { respondChooseTarget, respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { aiRespond } from '../../src/engine/local-ai'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[乱斗池非族系第三十二批·菜刀/多刀主题（魏延/星文丑/文钦）]')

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
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
        g.chained = false; g.usedLimitedSkills = []; g.acquiredSkills = []
        g.qimouDistanceReduce = 0; g.qimouSlashBonus = 0
        g.kuangaoJoinTurn = undefined; g.kuangaoSkipTurn = undefined
        g.kuangaoExtraAllowed = undefined
        g.awakened = false
    }
    s.pindian = undefined
    return s
}

function deckCards(n: number, prefix: string) {
    const out: any[] = []
    for (let i = 0; i < n; i++) out.push(card(`${prefix}-${i}`, BasicCardName.ATTACK, CardSuit.CLUB, (i % 13) + 1))
    return out
}

// ── 魏延·狂骨：通常摸牌找输出；仅濒死线或摸牌会溢出时回血 ──
{
    const s = prep(['weiyan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9601)
    const wy = s.generals[0]
    wy.hp = 3; wy.maxHp = 4
    wy.hand = [
        card('wy-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('wy-b', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ] as any
    s.deck = deckCards(2, 'wy-deck') as any
    s.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_KUANGGU_CHOICE,
        targetGeneralIndex: 0,
        context: { targetIndex: 0, skillId: 'weiyan_kuanggu' },
    } as any)
    aiRespond(s, AI_PLAYER_ID)
    check('狂骨 AI：受伤但手牌不溢出时优先摸牌找输出（而非一受伤就回血）',
        wy.hp === 3 && wy.hand.length === 3,
        { hp: wy.hp, hand: wy.hand.length })
}

{
    const s = prep(['weiyan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9602)
    const wy = s.generals[0]
    wy.hp = 3; wy.maxHp = 4
    wy.hand = [
        card('wy-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('wy-b', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('wy-c', BasicCardName.DODGE, CardSuit.HEART, 2),
    ] as any
    s.deck = deckCards(2, 'wy-deck2') as any
    s.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_KUANGGU_CHOICE,
        targetGeneralIndex: 0,
        context: { targetIndex: 0, skillId: 'weiyan_kuanggu' },
    } as any)
    aiRespond(s, AI_PLAYER_ID)
    check('狂骨 AI：摸牌会溢出手牌上限（3手牌/3体力）时改为回血',
        wy.hp === 4 && wy.hand.length === 3,
        { hp: wy.hp, hand: wy.hand.length })
}

{
    const s = prep(['weiyan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9603)
    const wy = s.generals[0]
    wy.hp = 1; wy.maxHp = 4
    wy.hand = [card('wy-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as any
    s.deck = deckCards(2, 'wy-deck3') as any
    s.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_KUANGGU_CHOICE,
        targetGeneralIndex: 0,
        context: { targetIndex: 0, skillId: 'weiyan_kuanggu' },
    } as any)
    aiRespond(s, AI_PLAYER_ID)
    check('狂骨 AI：1 血濒死线时回血保命',
        wy.hp === 2 && wy.hand.length === 1,
        { hp: wy.hp, hand: wy.hand.length })
}

// ── 魏延·奇谋：没有输出牌不无脑自爆 ──
{
    const s = prep(['weiyan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9604)
    const wy = s.generals[0]
    wy.hp = 4; wy.maxHp = 4
    wy.hand = [card('wy-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)] as any
    s.deck = deckCards(4, 'wy-deck4') as any
    const played = aiPlayOne(s, AI_PLAYER_ID)
    check('奇谋 AI：手里没有输出牌时不发动（不无牌无脑自爆）',
        !wy.usedLimitedSkills.includes('weiyan_qimou') && played === false,
        { played, limited: wy.usedLimitedSkills, hp: wy.hp })
}

// ── 魏延·奇谋：按集火目标距离定 X（距离 2 只失去 1 点；两输出才多失去） ──
{
    const s = prep(['weiyan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9605)
    s.generals[3].alive = false
    s.generals[5].alive = false
    const wy = s.generals[0]
    wy.hp = 4; wy.maxHp = 4
    wy.hand = [card('wy-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as any
    s.generals[4].hand = [card('wy-e', BasicCardName.ATTACK, CardSuit.CLUB, 5)] as any
    s.deck = deckCards(4, 'wy-deck5') as any
    s.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_QIMOU_HP,
        targetGeneralIndex: 0,
        context: { skillId: 'weiyan_qimou', weiyan_qimou_maxHpLoss: 4 },
    } as any)
    aiRespond(s, AI_PLAYER_ID)
    check('奇谋 AI：距离 2 的单输出局只失去 1 点体力（X=距离-1），不会一律失 2 点',
        wy.hp === 3 && wy.qimouDistanceReduce === 1 && wy.qimouSlashBonus === 1,
        { hp: wy.hp, reduce: wy.qimouDistanceReduce, bonus: wy.qimouSlashBonus })
}

{
    const s = prep(['weiyan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9606)
    s.generals[3].alive = false
    s.generals[5].alive = false
    const wy = s.generals[0]
    wy.hp = 4; wy.maxHp = 4
    wy.hand = [
        card('wy-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('wy-s2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ] as any
    s.generals[4].hand = [card('wy-e', BasicCardName.ATTACK, CardSuit.CLUB, 5)] as any
    s.deck = deckCards(4, 'wy-deck6') as any
    s.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_QIMOU_HP,
        targetGeneralIndex: 0,
        context: { skillId: 'weiyan_qimou', weiyan_qimou_maxHpLoss: 4 },
    } as any)
    aiRespond(s, AI_PLAYER_ID)
    check('奇谋 AI：两张输出牌 + 距离 2 时多失去 1 点（X=2）换额外杀次数与过牌',
        wy.hp === 2 && wy.qimouDistanceReduce === 2 && wy.qimouSlashBonus === 2,
        { hp: wy.hp, reduce: wy.qimouDistanceReduce, bonus: wy.qimouSlashBonus })
}

{
    const s = prep(['weiyan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9607)
    const wy = s.generals[0]
    wy.hp = 2; wy.maxHp = 4
    wy.hand = [
        card('wy-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('wy-s2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ] as any
    s.generals[4].hand = [card('wy-e', BasicCardName.ATTACK, CardSuit.CLUB, 5)] as any
    s.deck = deckCards(4, 'wy-deck7') as any
    s.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_QIMOU_HP,
        targetGeneralIndex: 0,
        context: { skillId: 'weiyan_qimou', weiyan_qimou_maxHpLoss: 2 },
    } as any)
    aiRespond(s, AI_PLAYER_ID)
    check('奇谋 AI：安全线至少留 1 血（2 血时最多失去 1 点）',
        wy.hp === 1 && wy.qimouDistanceReduce === 1,
        { hp: wy.hp, reduce: wy.qimouDistanceReduce })
}

// ── 星文丑·连战：集火单一脆弱目标额外结算一次 ──
{
    const s = prep(['wenchou_xing', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9608)
    const wc = s.generals[0]
    wc.hand = [card('lz-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as any
    s.generals[3].hp = 4
    s.generals[3].hand = [] // 空手：脆目标
    s.generals[4].hand = [
        card('e-1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('e-2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ] as any
    s.generals[5].hand = [
        card('e-3', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('e-4', BasicCardName.DODGE, CardSuit.HEART, 5),
    ] as any
    const payload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'wenchou_xing_lianzhan',
        wenchou_xing_lianzhan_card_id: 'lz-atk',
        wenchou_xing_lianzhan_base_target: 3,
    } as any, 0, payload)
    check('连战 AI：集火空手脆目标时选「额外结算一次」',
        payload.action === 'resolve', payload)
}

// ── 星文丑·连战：需要压两名敌人时分叉给第二个敌人 ──
{
    const s = prep(['wenchou_xing', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9609)
    const wc = s.generals[0]
    wc.hand = [card('lz-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as any
    s.generals[3].hp = 4
    s.generals[3].hand = [
        card('e-1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('e-2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ] as any
    s.generals[4].hand = [
        card('e-3', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('e-4', BasicCardName.DODGE, CardSuit.HEART, 5),
    ] as any
    s.generals[5].hp = 2
    s.generals[5].hand = [
        card('e-5', BasicCardName.DODGE, CardSuit.HEART, 6),
        card('e-6', BasicCardName.DODGE, CardSuit.HEART, 7),
    ] as any
    const payload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'wenchou_xing_lianzhan',
        wenchou_xing_lianzhan_card_id: 'lz-atk',
        wenchou_xing_lianzhan_base_target: 3,
    } as any, 0, payload)
    check('连战 AI：基础目标血线尚可且另有残血敌人时，分叉选第二名敌人（target:5）',
        payload.action === 'target:5', payload)
}

// ── 星文丑·连战：目标手牌多、可能全落空时别硬开 ──
{
    const s = prep(['wenchou_xing', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9610)
    const wc = s.generals[0]
    wc.hand = [card('lz-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as any
    for (const idx of [3, 4, 5]) {
        s.generals[idx].hp = 4
        s.generals[idx].hand = [
            card(`e-${idx}-1`, BasicCardName.DODGE, CardSuit.HEART, 2),
            card(`e-${idx}-2`, BasicCardName.DODGE, CardSuit.HEART, 3),
            card(`e-${idx}-3`, BasicCardName.DODGE, CardSuit.HEART, 4),
        ] as any
    }
    const payload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'wenchou_xing_lianzhan',
        wenchou_xing_lianzhan_card_id: 'lz-atk',
        wenchou_xing_lianzhan_base_target: 3,
    } as any, 0, payload)
    check('连战 AI：敌方手牌都多、自己无闪时选择不发动（避免全落空被反打同名牌）',
        payload.action === 'decline', payload)
}

// ── 文钦·犷骜：成为他人【杀】的额外目标——偶数手牌才确认（摸牌 + 令目标无效） ──
{
    const s = prep(['wenqin', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9611)
    const wq = s.generals[0]
    wq.hand = [
        card('wq-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('wq-b', BasicCardName.DODGE, CardSuit.HEART, 2),
    ] as any
    const evenPayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'wenqin_kuangao_join' } as any, 0, evenPayload)
    check('犷骜加入 AI：手牌偶数时确认成为额外目标（能摸牌并令自己/队友目标无效）',
        evenPayload.action === 'confirm', evenPayload)

    wq.hand = [card('wq-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as any
    const oddPayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'wenqin_kuangao_join' } as any, 0, oddPayload)
    check('犷骜加入 AI：手牌奇数时放弃（不能摸牌/无效化，白挨一刀）',
        oddPayload.action === 'decline', oddPayload)
}

// ── 文钦·犷骜：令目标无效——只挑己方（自己/队友） ──
{
    const s = prep(['wenqin', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9612)
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'wenqin_kuangao_invalid', candidateIndices: [0, 1, 3],
    } as any, 0, payload)
    check('犷骜无效 AI：只令己方目标无效（含自己与队友），不取消对敌人的伤害',
        JSON.stringify(payload.targetIndices) === JSON.stringify([0, 1]), payload)
}

// ── 文钦·偕举：优先让己方（自己/队友）出杀，不选敌人白嫖 ──
{
    const s = prep(['wenqin', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9613)
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'wenqin_xieju', candidateIndices: [0, 1, 3, 4],
    } as any, 0, payload)
    check('偕举 AI：选择己方角色（自己/队友）视为出【杀】，不选敌方让敌人白嫖出杀',
        JSON.stringify(payload.targetIndices) === JSON.stringify([0, 1]), payload)
}

// ── 文钦·偕举：每张虚拟【杀】挑敌方残血目标 ──
{
    const s = prep(['wenqin', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9614)
    s.generals[3].hp = 4
    s.generals[4].hp = 2
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'wenqin_xieju_slash', candidateIndices: [0, 1, 3, 4],
        wenqin_xieju_owner_index: 0,
    } as any, 1, payload)
    check('偕举出杀 AI：为出杀者选敌方最残血的目标（敌方 4 号 2 血，而非己方或满血敌人）',
        payload.targetIndex === 4, payload)
}

finishChecks('乱斗池非族系第三十二批·菜刀/多刀主题（魏延/星文丑/文钦）')