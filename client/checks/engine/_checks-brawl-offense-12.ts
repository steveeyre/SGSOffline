/**
 * 乱斗池非族系第三十五批·人海/多点主题（SP张飞 / 星张郃 / 张曼成）
 * 攻略规则见 docs/handbook/annotations/groups/{zhangfei_sp,zhanghe_xing,zhangmancheng}.json。
 * 覆盖：暴喝/螽集人工选牌窗口、虚势目标唯一、知略无牌不空耗次数、
 * 运行期 AI 确认与选牌/选目标策略。
 */
import { BasicCardName, CardSuit, EquipSlot, Faction, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { keepValue } from '../../src/engine/ai-keep-context'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

function deckCards(n: number, prefix: string) {
    return Array.from({ length: n }, (_, i) => card(prefix + '-' + i, BasicCardName.ATTACK, CardSuit.CLUB, 2 + (i % 9)))
}

console.log('[乱斗池非族系第三十五批·人海/多点主题（SP张飞/星张郃/张曼成）]')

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

// ── SP张飞·暴喝：确认后弹人工选两张牌窗口，不再自动洗牌弃牌 ──
{
    const s = prep(['zhangfei_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9901)
    const zf = s.generals[0]
    const sh = { ...card('bh-shadow', BasicCardName.SHADOW, CardSuit.SPADE, 1), isShadow: true }
    zf.hand = [
        sh,
        card('bh-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('bh-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
    ] as any
    s.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        playerId: AI_PLAYER_ID,
        context: {
            skillId: 'zhangfei_sp_baohe_confirm',
            zhangfei_sp_baohe_actor: 0,
            zhangfei_sp_baohe_targets: [],
        },
    } as any)
    const res = handleRespond(s, AI_PLAYER_ID, { action: 'yes' } as any)
    const ask = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'zhangfei_sp_baohe_pick') as any
    check('暴喝：确认后必须弹出人工选两张牌窗口，且尚未自动弃牌（修复前会直接 shift 弃两张）',
        !res && !!ask && ask.context?.count === 2 && ask.context?.minCount === 2 && zf.hand.length === 3,
        JSON.stringify({ res, ask: ask?.context, hand: zf.hand.map(c => c.id) }))
    const picked = handleRespond(s, AI_PLAYER_ID, { cardIds: ['bh-shadow', 'bh-atk'] } as any)
    check('暴喝：按所选的两张牌弃置，保留未被选择的桃',
        !picked && zf.hand.length === 1 && zf.hand[0].id === 'bh-peach'
        && JSON.stringify(s.log).includes('【暴喝】弃置'),
        JSON.stringify({ picked, hand: zf.hand.map(c => c.id), log: s.log.map(String).slice(-3) }))
}

// ── SP张飞·暴喝 AI：敌方多目标或残血/少手牌目标才确认 ──
{
    const s = prep(['zhangfei_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9902)
    const zf = s.generals[0]
    zf.hand = [card('bh-a1', BasicCardName.ATTACK, CardSuit.SPADE, 7), card('bh-a2', BasicCardName.ATTACK, CardSuit.SPADE, 8)] as any
    const ctx = (targets: number[]) => ({
        skillId: 'zhangfei_sp_baohe_confirm', zhangfei_sp_baohe_actor: 0, zhangfei_sp_baohe_targets: targets,
    } as any)
    const multi: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, ctx([3, 4]), 0, multi)
    check('暴喝 AI：范围内有两名敌方目标时确认发动', multi.action === 'yes', multi)
    s.generals[3].hp = 4; s.generals[3].hand = deckCards(3, 'bh-e3') as any
    const healthy: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, ctx([3]), 0, healthy)
    check('暴喝 AI：仅一名健康且手牌充足的敌方目标时放弃', healthy.action !== 'yes', healthy)
    s.generals[3].hp = 1
    const low: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, ctx([3]), 0, low)
    check('暴喝 AI：目标残血时确认发动', low.action === 'yes', low)
}

// ── SP张飞·暴喝 AI 选牌：优先影与低价值牌，保桃 ──
{
    const s = prep(['zhangfei_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9903)
    const zf = s.generals[0]
    zf.hand = [
        { ...card('bh-ai-sh', BasicCardName.SHADOW, CardSuit.SPADE, 1), isShadow: true },
        card('bh-ai-atk', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('bh-ai-peach', BasicCardName.PEACH, CardSuit.HEART, 2),
    ] as any
    const payload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'zhangfei_sp_baohe_pick', count: 2, minCount: 2,
        candidateCardIds: ['bh-ai-peach', 'bh-ai-atk', 'bh-ai-sh'],
        zhangfei_sp_baohe_actor: 0,
    } as any, 0, payload)
    check('暴喝 AI 选牌：选影和低价值杀，不弃桃',
        Array.isArray(payload.cardIds) && payload.cardIds.includes('bh-ai-sh')
        && payload.cardIds.includes('bh-ai-atk') && !payload.cardIds.includes('bh-ai-peach'),
        payload)
}

// ── SP张飞·虚势：同一目标不能重复上交两张 ──
{
    const s = prep(['zhangfei_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9904)
    const zf = s.generals[0]
    zf.hand = [
        card('xs1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('xs2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ] as any
    const res = handleUseSkill(s, AI_PLAYER_ID, {
        skillId: 'zhangfei_sp_xushi', cardIds: ['xs1', 'xs2'], targetIndices: [1, 1],
    } as any)
    check('虚势：同一角色重复作为目标被拒绝且不产生影（修复前可重复给牌）',
        !!res && 'error' in res && zf.hand.length === 2 && zf.hand.filter(c => c.isShadow).length === 0,
        JSON.stringify(res))
}

// ── SP张飞·虚势 AI：只有不可用的影时仍会交给缺牌队友造影 ──
{
    const s = prep(['zhangfei_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9905)
    const zf = s.generals[0]
    zf.hand = [
        { ...card('xs-ai-s1', BasicCardName.SHADOW, CardSuit.SPADE, 1), isShadow: true },
        { ...card('xs-ai-s2', BasicCardName.SHADOW, CardSuit.SPADE, 2), isShadow: true },
    ] as any
    const played = aiPlayOne(s, AI_PLAYER_ID)
    check('虚势 AI：手牌只有影时交给空手队友并摸至两倍数量的影',
        played === true && s.generals[1].hand.length === 1 && zf.hand.length === 3,
        JSON.stringify({ played, allyHand: s.generals[1].hand.length, selfHand: zf.hand.length }))
}

// ── 星张郃·知略：场上没有可移牌时不消耗本阶段“移动”次数 ──
{
    const s = prep(['zhanghe_xing', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9906)
    const zh = s.generals[0]
    zh.hand = [card('zl-h', BasicCardName.DODGE, CardSuit.HEART, 2)] as any
    const res = handleUseSkill(s, AI_PLAYER_ID, { skillId: 'zhanghe_xing_zhilue', extra: { mode: 'move' } } as any)
    check('知略：没有合法场上牌时返回错误且不标记移动已用（修复前会空耗次数）',
        !!res && 'error' in res && !(zh.zhilueUsed ?? []).includes('move'),
        JSON.stringify({ res, used: zh.zhilueUsed }))
}

// ── 星张郃·知略 AI 选牌：己方/自己判定区的乐优先于拆敌方装备 ──
{
    const s = prep(['zhanghe_xing', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9907)
    const zh = s.generals[0]
    zh.hand = [card('zl-ai-h', BasicCardName.DODGE, CardSuit.HEART, 2)] as any
    s.generals[1].judgeZone = [card('zl-le', 'le_bu', CardSuit.SPADE, 6, 'trick' as any)] as any
    s.generals[3].equip[EquipSlot.ARMOR] = card('zl-armor', 'bagua', CardSuit.SPADE, 2, 'equip' as any)
    const payload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'zhanghe_xing_zhilue_pick', candidateCardIds: ['zl-armor', 'zl-le'],
        zhanghe_xing_zhilue_cardOwners: { 'zl-armor': 3, 'zl-le': 1 },
    } as any, 0, payload)
    check('知略 AI 选牌：优先搬走己方判定区的乐不思蜀，而不是先拆敌方装备',
        Array.isArray(payload.cardIds) && payload.cardIds[0] === 'zl-le',
        payload)
}

// ── 星张郃·知略 AI 去向：搬己方判定牌贴敌方核心，而不是放回自己 ──
{
    const s = prep(['zhanghe_xing', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9908)
    s.generals[1].judgeZone = [card('zl-le2', 'le_bu', CardSuit.SPADE, 6, 'trick' as any)] as any
    s.generals[3].hand = deckCards(3, 'zl-e3') as any
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'zhanghe_xing_zhilue_target', candidateIndices: [0, 3],
        zhanghe_xing_zhilue_moveSource: 1, zhanghe_xing_zhilue_moveCardId: 'zl-le2',
    } as any, 0, payload)
    check('知略 AI 去向：把己方判定区的乐不思蜀移给敌方核心（3号），不放回自己',
        payload.targetIndex === 3, payload)
}

// ── 星张郃·知略 AI 杀目标：同血线优先手牌更少的敌方 ──
{
    const s = prep(['zhanghe_xing', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9909)
    s.generals[3].hp = 2; s.generals[3].hand = deckCards(3, 'zl-t3') as any
    s.generals[4].hp = 2; s.generals[4].hand = deckCards(1, 'zl-t4') as any
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'zhanghe_xing_zhilue_target', candidateIndices: [3, 4], zhanghe_xing_zhilue_slash: true,
    } as any, 0, payload)
    check('知略 AI 杀目标：同血线优先手牌更少的敌方（4号）',
        payload.targetIndex === 4, payload)
}

// ── 张曼成·螽集：确认后弹人工选牌弃置窗口，不自动按价值弃 ──
{
    const s = prep(['zhangmancheng', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9910)
    const zm = s.generals[0]
    zm.hp = 4; zm.maxHp = 4
    zm.hand = [
        card('zj-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zj-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zj-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ] as any
    s.deck = [card('zj-draw', BasicCardName.ATTACK, CardSuit.CLUB, 8)] as any
    s.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        playerId: AI_PLAYER_ID,
        context: { skillId: 'zhangmancheng_zhongji_ask', targetGeneralIndex: 0 },
    } as any)
    const res = handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
    const ask = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'zhangmancheng_zhongji_pick') as any
    check('螽集：确认后先摸牌并弹出人工选牌弃置窗口，尚未自动弃牌（修复前直接 sortLow 弃一张）',
        !res && !!ask && ask.context?.count === 1 && ask.context?.minCount === 1 && zm.hand.length === 4,
        JSON.stringify({ res, ask: ask?.context, hand: zm.hand.map(c => c.id) }))
    const picked = handleRespond(s, AI_PLAYER_ID, { cardIds: ['zj-peach'] } as any)
    check('螽集：按所选弃置指定牌（可弃任意牌而非自动低价值）',
        !picked && s.discard.some(c => c.id === 'zj-peach') && zm.hand.length === 3 && !zm.hand.some(c => c.id === 'zj-peach'),
        JSON.stringify({ picked, hand: zm.hand.map(c => c.id), discard: s.discard.map(c => c.id) }))
}

// ── 张曼成·螽集 AI：摸牌净收益高于本回合弃牌数才确认 ──
{
    const s = prep(['zhangmancheng', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9911)
    const zm = s.generals[0]
    zm.hp = 4; zm.maxHp = 4
    zm.hand = [card('zj-ai-1', BasicCardName.DODGE, CardSuit.HEART, 2), card('zj-ai-2', BasicCardName.DODGE, CardSuit.HEART, 3)] as any
    zm.zhangmanchengZhongjiTurn = s.turnSerial
    zm.zhangmanchengZhongjiCount = 0
    const first: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'zhangmancheng_zhongji_ask', targetGeneralIndex: 0 } as any, 0, first)
    check('螽集 AI：首次可摸2弃1（净赚1张）时确认', first.action === 'confirm', first)
    zm.zhangmanchengZhongjiCount = 2
    const third: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'zhangmancheng_zhongji_ask', targetGeneralIndex: 0 } as any, 0, third)
    check('螽集 AI：同回合第三次仅摸2却要弃3张时放弃', third.action !== 'confirm', third)
}

// ── 张曼成·螽集 AI 选牌：选保留价值最低的牌弃置 ──
{
    const s = prep(['zhangmancheng', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9912)
    const zm = s.generals[0]
    const c1 = card('zj-p1', BasicCardName.PEACH, CardSuit.HEART, 3)
    const c2 = card('zj-p2', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const c3 = card('zj-p3', BasicCardName.DODGE, CardSuit.HEART, 2)
    zm.hand = [c1, c2, c3] as any
    const expected = [...zm.hand].sort((a, b) => keepValue(a, zm) - keepValue(b, zm))[0].id
    const payload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'zhangmancheng_zhongji_pick', count: 1,
        candidateCardIds: zm.hand.map(c => c.id), zhangmancheng_zhongji_dumpN: 1,
    } as any, 0, payload)
    check('螽集 AI 选牌：弃置保留价值最低的那张',
        Array.isArray(payload.cardIds) && payload.cardIds[0] === expected,
        JSON.stringify({ payload, expected }))
}

// ── 张曼成·掠城 AI：只选残血/少手牌敌方；无杀不空放技能 ──
{
    const s = prep(['zhangmancheng', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9913)
    const zm = s.generals[0]
    zm.hand = [card('lc-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)] as any
    const played = aiPlayOne(s, AI_PLAYER_ID)
    check('掠城 AI：手里没有杀时不空放掠城（修复前候选不检查杀）',
        played === false && zm.luechengTarget === undefined,
        JSON.stringify({ played, target: zm.luechengTarget }))

    const s2 = prep(['zhangmancheng', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9914)
    s2.generals[3].hp = 4; s2.generals[3].hand = deckCards(1, 'lc-e3') as any
    s2.generals[4].hp = 1; s2.generals[4].hand = deckCards(2, 'lc-e4') as any
    const payload: any = {}
    respondChooseTarget(s2, AI_PLAYER_ID, {
        skillId: 'zhangmancheng_luecheng_target', candidateIndices: [3, 4], targetGeneralIndex: 0,
    } as any, 0, payload)
    check('掠城 AI 目标：优先残血敌方（4号1血），而非按座位先选满血敌人',
        payload.targetIndex === 4, payload)
}

// ── 张曼成·掠城结束反打 AI：敌方目标才用杀，友方目标不用 ──
{
    const s = prep(['zhangmancheng', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9915)
    s.generals[0].hand = [card('lc-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as any
    const foe: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhangmancheng_luecheng_end', zhangmancheng_luecheng_owner: 3,
    } as any, 0, foe)
    const ally: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhangmancheng_luecheng_end', zhangmancheng_luecheng_owner: 1,
    } as any, 0, ally)
    check('掠城结束 AI：敌方张曼成结束时用杀反打，友方张曼成结束时放弃（修复前一律放弃）',
        foe.action === 'use' && ally.action !== 'use', JSON.stringify({ foe, ally }))
}

finishChecks('乱斗池第三十五批')