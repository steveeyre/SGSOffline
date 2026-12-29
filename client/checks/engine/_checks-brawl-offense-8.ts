/**
 * 乱斗池非族系第三十一批·菜刀/多刀主题（裴秀 / 牵招 / 界太史慈）
 * 攻略规则见 docs/handbook/annotations/groups/{peixiu,qianzhao,taishici_jie}.json。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, Faction, ResponseType, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { planJuezhi } from '../../src/engine/ai-quote-rules'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[乱斗池非族系第三十一批·菜刀/多刀主题（裴秀/牵招/界太史慈）]')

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
        g.xingtuLastPoint = undefined; g.xingtuFreeCardId = undefined
        g.weifuTurn = undefined; g.weifuCategory = undefined
        g.kuansaiTurn = undefined
        g.extraSlashCount = 0; g.extraSlashTargets = 0; g.slashNoRangeTurn = false
    }
    s.pindian = undefined
    return s
}

// ── 裴秀·行图：出牌顺序沿点数链走，约数牌优先（摸一张） ──
{
    const s = prep(['peixiu', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9901)
    const px = s.generals[0]
    px.xingtuLastPoint = 12
    px.hand = [
        card('px-slash7', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('px-slash3', BasicCardName.ATTACK, CardSuit.CLUB, 3),
    ] as any
    const played = aiPlayOne(s, AI_PLAYER_ID)
    const remains = px.hand.map(c => c.id).join(',')
    check('行图 AI：上一张点数为12时，优先打约数牌【杀】3（而非先打点数7）以触发摸牌',
        played === true && remains === 'px-slash7',
        { played, remains })
}

// ── 裴秀·爵制：不能为换牌丢掉【闪】【桃】等防御关键牌 ──
{
    const s = prep(['peixiu', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9902)
    const px = s.generals[0]
    px.hp = 3; px.maxHp = 3
    s.deck = [card('px-deck13', BasicCardName.PEACH, CardSuit.HEART, 1)] as any
    // 点数和能对上牌堆的只有 闪6 + 桃7 = 13；安全牌只剩 1 张【杀】1，不足两张
    const pool = [
        card('px-atk', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('px-dodge', BasicCardName.DODGE, CardSuit.HEART, 6),
        card('px-peach', BasicCardName.PEACH, CardSuit.HEART, 7),
    ]
    // 牌堆里放一张点数为 13 的无懈，确保旧逻辑会为高价值牌选中 闪6+桃7
    s.deck = [card('px-deck13', TrickCardName.NEGATE, CardSuit.SPADE, 13, CardCategory.TRICK)] as any
    const payload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'peixiu_juezhi', count: 0, minCount: 0,
        candidateCardIds: ['px-atk', 'px-dodge', 'px-peach'],
    } as any, 0, payload)
    check('爵制 AI：安全牌不足两张时宁可放弃，不把【闪】【桃】当弃牌代价交出去',
        payload.action === 'decline' && !payload.cardIds,
        payload)
    // 直接验证 planJuezhi 口径：仅闪/桃时返回 null（不构成弃牌方案）
    const pjPool = [pool[1], pool[2]]
    check('爵制 planJuezhi 口径：仅闪/桃时不可构成弃牌方案',
        planJuezhi(px, s.deck, pjPool) === null, { pjPool: pjPool.length })
}

// ── 牵招·威抚：弃牌优先与本次判定牌同类别（补摸一张）且最不值钱 ──
{
    const s = prep(['qianzhao', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9903)
    // 只留一个攻击范围外的敌人（座位4 距离2），并给其藤甲挡住普通【杀】，避免 AI 直接出【杀】
    s.generals[3].alive = false
    s.generals[5].alive = false
    s.generals[4].equip = {
        ...s.generals[4].equip,
        armor: card('qz-vine', EquipmentCardName.VINE, CardSuit.SPADE, 2, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }),
    } as any
    const qz = s.generals[0]
    qz.hand = [
        card('qz-atk', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('qz-trick', TrickCardName.DISMANTLE, CardSuit.CLUB, 4, CardCategory.TRICK),
        card('qz-dodge', BasicCardName.DODGE, CardSuit.HEART, 9),
    ] as any
    s.deck = [
        card('qz-judge', TrickCardName.DISMANTLE, CardSuit.SPADE, 8, CardCategory.TRICK),
        card('qz-draw', BasicCardName.ATTACK, CardSuit.HEART, 2),
    ] as any
    const played = aiPlayOne(s, AI_PLAYER_ID)
    const discarded = s.discard.map((c: any) => c.id)
    const remains = qz.hand.map((c: any) => c.id)
    check('威抚 AI：弃牌优先选与本次判定牌同类别的小牌（锦囊），保留【杀】与【闪】',
        played === true && discarded.includes('qz-trick') && !discarded.includes('qz-atk')
            && remains.includes('qz-atk') && remains.includes('qz-dodge'),
        { played, discarded, remains })
}

// ── 牵招·款塞：AI 确认发动、多目标任选、目标二选一、交牌选最差 ──
{
    const s = prep(['qianzhao', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9904)
    const qz = s.generals[0]
    qz.hp = 4; qz.maxHp = 4
    s.generals[1].hand = []
    s.generals[3].hand = [card('ks-e1', BasicCardName.DODGE, CardSuit.HEART, 3), card('ks-e2', BasicCardName.PEACH, CardSuit.HEART, 4)] as any
    s.generals[4].hand = [card('ks-e3', BasicCardName.ATTACK, CardSuit.SPADE, 5)] as any
    const ownerCtx: any = {
        skillId: 'qianzhao_kuansai', qianzhao_kuansai_stage: 'owner',
        qianzhao_kuansai_ownerIndex: 0, qianzhao_kuansai_targetIndex: 3,
        qianzhao_kuansai_candidates: [1, 3, 4],
    }
    const ownerPayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, ownerCtx, 0, ownerPayload)
    check('款塞 AI：有目标手里有牌时发动', ownerPayload.action === 'confirm', ownerPayload)

    const decayState = prep(['qianzhao', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9905)
    const decayPayload: any = {}
    respondSkillActivateConfirm(decayState, AI_PLAYER_ID, {
        skillId: 'qianzhao_kuansai', qianzhao_kuansai_stage: 'owner',
        qianzhao_kuansai_ownerIndex: 0, qianzhao_kuansai_targetIndex: 3,
        qianzhao_kuansai_candidates: [1, 3, 4],
    } as any, 0, decayPayload)
    check('款塞 AI：全体目标空手且自己满血时放弃（无牌可收也无血可回）',
        decayPayload.action === 'decline', decayPayload)

    const fullPick: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'qianzhao_kuansai_target', qianzhao_kuansai_ownerIndex: 0,
        candidateIndices: [1, 3, 4],
    } as any, 0, fullPick)
    check('款塞选目标 AI：自己满血时挑手牌最多的目标拿牌（敌方3号两张手牌）',
        fullPick.targetIndex === 3, fullPick)

    qz.hp = 2
    const hurtPick: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'qianzhao_kuansai_target', qianzhao_kuansai_ownerIndex: 0,
        candidateIndices: [1, 3, 4],
    } as any, 0, hurtPick)
    check('款塞选目标 AI：自己受伤时优先挑队友（会选回血），而不是挑敌方被塞废牌',
        hurtPick.targetIndex === 1, hurtPick)
}
{
    const s = prep(['qianzhao', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9906)
    const qz = s.generals[0]
    qz.hp = 3; qz.maxHp = 4
    const enemyPid = s.generals[3].playerId
    s.generals[3].hand = [
        card('ks-g-peach', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('ks-g-dodge', BasicCardName.DODGE, CardSuit.HEART, 6),
        card('ks-g-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ] as any
    const foePayload: any = {}
    respondSkillActivateConfirm(s, enemyPid, {
        skillId: 'qianzhao_kuansai', qianzhao_kuansai_stage: 'target',
        qianzhao_kuansai_ownerIndex: 0,
    } as any, 3, foePayload)
    check('款塞目标 AI：敌方目标有手牌时选择交牌而不是让牵招回血',
        foePayload.action === 'give', foePayload)

    const givePayload: any = {}
    respondSkillPickCard(s, enemyPid, {
        skillId: 'qianzhao_kuansai_give', qianzhao_kuansai_ownerIndex: 0,
        candidateCardIds: ['ks-g-peach', 'ks-g-dodge', 'ks-g-atk'],
    } as any, 3, givePayload)
    check('款塞交牌 AI：交出最不值钱的【杀】，不交【闪】【桃】',
        givePayload.cardIds?.length === 1 && givePayload.cardIds[0] === 'ks-g-atk', givePayload)

    s.generals[3].hand = []
    const emptyFoePayload: any = {}
    respondSkillActivateConfirm(s, enemyPid, {
        skillId: 'qianzhao_kuansai', qianzhao_kuansai_stage: 'target',
        qianzhao_kuansai_ownerIndex: 0,
    } as any, 3, emptyFoePayload)
    check('款塞目标 AI：敌方空手且牵招受伤时被迫选择回血（无牌可交）',
        emptyFoePayload.action === 'heal', emptyFoePayload)

    // 多目标选目标窗口：牵招确认发动后进入 SKILL_CHOOSE_TARGET，选完再进入目标确认
    const flow = prep(['qianzhao', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9907)
    flow.generals[0].hand = [card('f1', BasicCardName.ATTACK, CardSuit.SPADE, 2)] as any
    flow.generals[3].hand = [card('f2', BasicCardName.ATTACK, CardSuit.HEART, 3)] as any
    flow.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0,
        context: {
            skillId: 'qianzhao_kuansai', qianzhao_kuansai_stage: 'owner',
            qianzhao_kuansai_ownerIndex: 0, qianzhao_kuansai_targetIndex: 3,
            qianzhao_kuansai_candidates: [1, 3],
        },
    } as any]
    handleRespond(flow, AI_PLAYER_ID, { action: 'confirm' } as any)
    const afterConfirm = flow.pendingResponseQueue[0] as any
    const chooseOk = afterConfirm?.type === ResponseType.SKILL_CHOOSE_TARGET
        && afterConfirm?.context?.skillId === 'qianzhao_kuansai_target'
        && (afterConfirm?.context?.candidateIndices ?? []).join(',') === '1,3'
    handleRespond(flow, AI_PLAYER_ID, { targetIndex: 3 } as any)
    const afterPick = flow.pendingResponseQueue[0] as any
    check('款塞交互：多目标时牵招先选目标，再进入目标角色的交牌/回血确认',
        chooseOk && afterPick?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
            && afterPick?.targetGeneralIndex === 3
            && afterPick?.context?.qianzhao_kuansai_stage === 'target',
        { chooseOk, afterPickType: afterPick?.type, target: afterPick?.targetGeneralIndex, stage: afterPick?.context?.qianzhao_kuansai_stage })
}

// ── 界太史慈·天义 / 酣战 ──
{
    const s = prep(['taishici_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9908)
    const ts = s.generals[0]
    s.generals[3].hand = [card('ty-e1', BasicCardName.ATTACK, CardSuit.SPADE, 1), card('ty-e2', BasicCardName.DODGE, CardSuit.HEART, 2)] as any
    ts.hand = [
        card('ts-dodge', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('ts-peach', BasicCardName.PEACH, CardSuit.HEART, 6),
    ] as any
    const played = aiPlayOne(s, AI_PLAYER_ID)
    check('天义 AI：手里没有【杀】时不拼点（拼赢也无杀可出，拼输还白送一张牌）',
        played === false && !ts.skillsUsedThisTurn.includes('taishici_tianyi') && !s.pindian,
        { played, used: ts.skillsUsedThisTurn, pindian: s.pindian?.skillId })
}
{
    const s = prep(['taishici_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9909)
    const ts = s.generals[0]
    // 敌方4是主帅但手牌最多；敌方3只有1张手牌 → 应找手牌最少的3拼点
    s.generals[3].hand = [card('ty-h1', BasicCardName.ATTACK, CardSuit.SPADE, 1)] as any
    s.generals[4].hand = [
        card('ty-h2a', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('ty-h2b', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('ty-h2c', BasicCardName.PEACH, CardSuit.HEART, 4),
    ] as any
    s.generals[5].hand = [
        card('ty-h3a', BasicCardName.ATTACK, CardSuit.CLUB, 5),
        card('ty-h3b', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
    ] as any
    ts.hand = [
        card('ts-slash', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('ts-extra', BasicCardName.DODGE, CardSuit.DIAMOND, 8),
    ] as any
    const played = aiPlayOne(s, AI_PLAYER_ID)
    check('天义 AI：先拼点再出杀，并优先找手牌最少的敌人（3号）拼点',
        played === true && s.pindian?.skillId === 'taishici_tianyi' && s.pindian?.opponentIndex === 3,
        { played, pindian: s.pindian?.skillId, opp: s.pindian?.opponentIndex })
}
{
    const s = prep(['taishici_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9910)
    const ts = s.generals[0]
    ts.hand = [
        card('ty-only-slash', BasicCardName.ATTACK, CardSuit.SPADE, 13),
        card('ty-junk', TrickCardName.DISMANTLE, CardSuit.CLUB, 2, CardCategory.TRICK),
        card('ty-dodge', BasicCardName.DODGE, CardSuit.HEART, 10),
    ] as any
    s.pindian = {
        initiatorIndex: 0, opponentIndex: 3, skillId: 'taishici_tianyi', skillName: '天义',
        stage: 'initiator', extra: {},
    } as any
    const payload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'pindian_pick', mode: 'pindian', count: 1,
        candidateCardIds: ['ty-only-slash', 'ty-junk', 'ty-dodge'],
    } as any, 0, payload)
    check('天义拼点 AI：只有一张【杀】时留着输出，不拿唯一【杀】去拼（改出大点废牌）',
        payload.cardIds?.length === 1 && payload.cardIds[0] === 'ty-junk', payload)
}
{
    const s = prep(['taishici_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9911)
    const ts = s.generals[0]
    ts.hand = [
        card('ty-s4', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('ty-s12', BasicCardName.ATTACK, CardSuit.SPADE, 12),
        card('ty-t13', TrickCardName.DISMANTLE, CardSuit.DIAMOND, 13, CardCategory.TRICK),
    ] as any
    s.pindian = {
        initiatorIndex: 0, opponentIndex: 3, skillId: 'taishici_tianyi', skillName: '天义',
        stage: 'initiator', extra: {},
    } as any
    const payload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'pindian_pick', mode: 'pindian', count: 1,
        candidateCardIds: ['ty-s4', 'ty-s12', 'ty-t13'],
    } as any, 0, payload)
    check('天义拼点 AI：有两张【杀】时用点数最大的【杀】拼点（酣战②可回收最大杀，赢面更大）',
        payload.cardIds?.length === 1 && payload.cardIds[0] === 'ty-s12', payload)
}
{
    const s = prep(['taishici_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9912)
    s.pindian = {
        initiatorIndex: 0, opponentIndex: 3, skillId: 'taishici_tianyi', skillName: '天义',
        stage: 'initiator', extra: {},
    } as any
    s.generals[3].hand = [card('hz-one', BasicCardName.ATTACK, CardSuit.SPADE, 5)] as any
    const onePayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'taishici_hanzhan' } as any, 0, onePayload)
    s.generals[3].hand.push(card('hz-two', BasicCardName.DODGE, CardSuit.HEART, 6) as any)
    const twoPayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'taishici_hanzhan' } as any, 0, twoPayload)
    s.pindian = {
        initiatorIndex: 0, opponentIndex: 1, skillId: 'taishici_tianyi', skillName: '天义',
        stage: 'initiator', extra: {},
    } as any
    s.generals[1].hand = [
        card('hz-a1', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('hz-a2', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('hz-a3', BasicCardName.ATTACK, CardSuit.HEART, 3),
    ] as any
    const allyPayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'taishici_hanzhan' } as any, 0, allyPayload)
    check('酣战① AI：敌方手牌≥2才随机拆牌；敌方仅1张无收益、对队友不发动',
        onePayload.action === 'decline' && twoPayload.action === 'confirm' && allyPayload.action === 'decline',
        { one: onePayload.action, two: twoPayload.action, ally: allyPayload.action })
}
{
    const s = prep(['taishici_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9913)
    const ts = s.generals[0]
    // 天义已赢：本回合【杀】无距离限制且目标数+1
    ts.extraSlashCount = 1; ts.extraSlashTargets = 1; ts.slashNoRangeTurn = true
    ts.hand = [card('ty-win-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8)] as any
    const played = aiPlayOne(s, AI_PLAYER_ID)
    const dodgeTargets = s.pendingResponseQueue
        .filter((p: any) => p.type === ResponseType.DODGE)
        .map((p: any) => p.targetGeneralIndex)
    check('天义已赢 AI：无距离【杀】能打到攻击范围外的远位敌人（4号），且目标数+1铺两个目标',
        played === true && dodgeTargets.includes(4) && dodgeTargets.length === 2,
        { played, dodgeTargets })
}

finishChecks('乱斗池非族系第三十一批·菜刀/多刀主题（裴秀/牵招/界太史慈）')