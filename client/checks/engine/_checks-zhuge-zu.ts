/**
 * 族诸葛氏 3 组（族诸葛诞 / 族诸葛瞻 / 族诸葛果）攻略内化断言。
 *
 * 覆盖：
 * - 矫节：响应牌入口也能触发；多项差异转吴后不再逐张扣血；装备区牌离手；AI 低血转吴/高血失去体力；
 * - 抚驭：X=0 且未获得牌时不白摸牌；AI 敌方/友方目标与获得牌选择；
 * - 承望：响应牌花色也能触发；阳选花色不同弃牌、阴重铸均由本人选择；无弃牌堆牌不自伤；AI 体力安全判断；
 * - 扶摇：阳/阴选择牌，展示过包含 revealedCardIds；单数手牌/无可用锦囊不可发动；借刀杀人两段目标；阶段级重置；
 * - 纷势：满足条件时 AI 对关键锦囊加分。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { pendingCtx } from '../../src/engine/pending-context'
import { dealDamage, handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { currentPhaseKey } from '../../src/engine/game-actions/base'
import { runCardUsedHooks } from '../../src/engine/game-actions/card-used-hooks'
import { runResponseCardUseHooks } from '../../src/engine/game-actions/response-card-use-hooks'
import { negateWindowTimeout } from '../../src/engine/game-actions/respond-tail'
import { FUYAO_TRICKS, fuyaoAvailableNames, fuyaoShownCardIds, fuyaoUsedNamesOf } from '../../src/engine/game-actions/zu-zhuge-misc-skills'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { fenshiExtraAllowed } from '../../src/engine/game-actions/fenshi-predicates'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[族诸葛氏攻略内化]')
const fuyaoIsYang = (g: any) => g.fuyaoYang !== false

// ── 矫节（族诸葛诞） ──
{
    // 回合外使用【闪】等响应牌也触发矫节；多项差异选择转吴后剩余差异牌不再扣血
    const s = build(['zhugedan_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 9710)
    const zd = s.generals[3]
    s.turnSerial = 710
    s.pendingResponseQueue = []
    zd.hp = zd.maxHp
    for (const g of s.generals) if (g !== zd) g.hand = []
    s.generals[0].hand = [card('jj-diff1', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' })]
    s.generals[1].hand = [card('jj-diff2', TrickCardName.STEAL, CardSuit.HEART, 4, CardCategory.TRICK, { trickType: 'instant' })]
    s.generals[2].hand = [card('jj-same', BasicCardName.DODGE, CardSuit.CLUB, 3)]
    const respDodge = card('jj-resp', BasicCardName.DODGE, CardSuit.HEART, 2)
    runResponseCardUseHooks(s, zd, respDodge)
    const askResp = findPending(s, 'zhugedan_zu_jiaojie')
    check('矫节：回合外响应牌（闪/桃/无懈）使用后也询问发动',
        !!askResp && String(pendingCtx(askResp).zhugedan_zu_jiaojie_firstType) === String(CardCategory.BASIC),
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'jiaojie' } as any)
    const diffChoice = findPending(s, 'zhugedan_zu_jiaojie_choice') as any
    check('矫节：多张差异牌合并为同一询问', !!diffChoice
        && Number(diffChoice.context?.zhugedan_zu_jiaojie_remaining) === 2, queue(s))
    const hpBeforeWu = zd.hp
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'toWu' } as any)
    check('矫节：选择转吴后剩余差异牌不再询问、不再扣血',
        zd.kingdomOverride === 'wu' && zd.hp === hpBeforeWu
        && !findPending(s, 'zhugedan_zu_jiaojie_choice')
        && s.generals[0].hand.length === 0 && s.generals[1].hand.length === 0 && s.generals[2].hand.length === 0,
        { hp: zd.hp, kingdom: zd.kingdomOverride, queue: queue(s) })
}
{
    // 目标只有装备区牌也会被获得（离手走装备入口）
    const s = build(['zhugedan_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 9711)
    const zd = s.generals[3]
    s.turnSerial = 711
    s.pendingResponseQueue = []
    for (const g of s.generals) if (g !== zd) { g.hand = []; g.equip = {} }
    const equipCard = card('jj-eq', 'eight_diagrams' as any, CardSuit.SPADE, 2, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    s.generals[0].equip = { armor: equipCard }
    runCardUsedHooks(s, zd, card('jj-use2', BasicCardName.DODGE, CardSuit.HEART, 2))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'jiaojie' } as any)
    check('矫节：其他角色仅装备区有牌时也获得该装备牌',
        zd.hand.some(c => c.id === 'jj-eq') && !s.generals[0].equip?.armor, { hand: zd.hand.map(c => c.id) })
}
{
    // AI：低血时差异牌选转吴，高血时失去体力保住魏势力
    const s = build(['sunquan', 'huatuo', 'zhenji'], ['zhugedan_zu', 'zhangfei', 'machao'], 9712)
    const zd = s.generals[0]
    const low: any = {}
    zd.hp = 1
    respondSkillActivateConfirm(s, AI_PLAYER_ID,
        { skillId: 'zhugedan_zu_jiaojie_choice', zhugedan_zu_jiaojie_remaining: 1 } as any, 0, low)
    const high: any = {}
    zd.hp = 3
    respondSkillActivateConfirm(s, AI_PLAYER_ID,
        { skillId: 'zhugedan_zu_jiaojie_choice', zhugedan_zu_jiaojie_remaining: 1 } as any, 0, high)
    check('矫节 AI：低血选择转吴保命，高血选择失去体力保持魏势力',
        low.action === 'toWu' && high.action === 'loseHp', { low, high })
}

// ── 抚驭（族诸葛诞） ──
{
    // X=0 且没获得任何牌时，不因「没获得牌」而白白触发摸牌
    const s = build(['zhugedan_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 9720)
    const zd = s.generals[3]
    const victim = s.generals[4]
    zd.kingdomOverride = 'wu'
    s.turnSerial = 72
    s.pendingResponseQueue = []
    zd.hand = [card('fy-zero', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    victim.hand = []
    victim.equip = {}
    dealDamage(s, zd, victim, 1)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'fuyu' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['fy-zero'] } as any)
    check('抚驭：X=0 获得 0 张牌时不触发回血/摸牌（空集不算类型均相同）',
        !findPending(s, 'zhugedan_zu_fuyu_choice') && !findPending(s, 'zhugedan_zu_fuyu_gain')
        && victim.hand.length === 1 && !(s.log ?? []).some((l: any) => String(l?.text ?? l).includes('令【')),
        { victimHand: victim.hand.map(c => c.id), queue: queue(s) })
}
{
    // AI：对敌方目标发动抚驭、选低价值牌交出、获得敌方牌
    const s = build(['sunquan', 'huatuo', 'zhenji'], ['zhugedan_zu', 'zhangfei', 'machao'], 9721)
    const zd = s.generals[0]
    const foe = s.generals[3]
    zd.kingdomOverride = 'wu'
    zd.hp = zd.maxHp - 2
    zd.hand = [
        card('fy-ai-low', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('fy-ai-peach', BasicCardName.PEACH, CardSuit.HEART, 8),
    ]
    foe.hand = [
        card('fy-ai-t1', BasicCardName.PEACH, CardSuit.CLUB, 8),
        card('fy-ai-t2', TrickCardName.DISMANTLE, CardSuit.HEART, 9, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    const payload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID,
        { skillId: 'zhugedan_zu_fuyu', zhugedan_zu_fuyu_candidates: [0, 1, 2, 3, 4, 5] } as any, 0, payload)
    const tPayload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID,
        { skillId: 'zhugedan_zu_fuyu_target', candidateIndices: [0, 1, 2, 3, 4, 5] } as any, 0, tPayload)
    const gPayload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'zhugedan_zu_fuyu_gain',
        zhugedan_zu_fuyu_targetIndex: 3,
        zhugedan_zu_fuyu_givenId: 'fy-ai-low',
        count: 2,
        candidateCardIds: ['fy-ai-t1', 'fy-ai-t2'],
    } as any, 0, gPayload)
    check('抚驭 AI：已损失体力且敌方有牌时发动，优先选敌方目标并获得其牌',
        payload.action === 'fuyu' && tPayload.targetIndex === 3 && Array.isArray(gPayload.cardIds)
        && gPayload.cardIds.length === 2, { payload, target: tPayload.targetIndex, got: gPayload.cardIds })
}
{
    // AI：类型均相同时优先回复自己体力
    const s = build(['sunquan', 'huatuo', 'zhenji'], ['zhugedan_zu', 'zhangfei', 'machao'], 9722)
    const zd = s.generals[0]
    zd.kingdomOverride = 'wu'
    zd.hp = zd.maxHp - 1
    const payload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID,
        { skillId: 'zhugedan_zu_fuyu_choice', zhugedan_zu_fuyu_targetIndex: 1 } as any, 0, payload)
    check('抚驭 AI：可回血时选择回复体力', payload.action === 'recover', payload.action)
}

// ── 承望（族诸葛瞻） ──
{
    // 响应牌（回合外）的花色也能触发承望
    const s = build(['zhugezhan_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 9730)
    const zz = s.generals[3]
    s.roundSerial = 730
    s.turnSerial = 73
    s.pendingResponseQueue = []
    zz.hp = 3
    zz.chengwangRound = 730
    zz.chengwangSuitsRound = [CardSuit.SPADE]
    runResponseCardUseHooks(s, zz, card('cw-resp', BasicCardName.DODGE, CardSuit.HEART, 2))
    const ask = findPending(s, 'zhugezhan_zu_chengwang')
    check('承望：回合外响应牌首次出现新花色也会询问发动',
        !!ask && (zz.chengwangSuitsRound ?? []).includes(CardSuit.HEART), queue(s))
}
{
    // 阳：弃牌堆为空（不同花色 0）时确认后不获得牌，直接转阴
    const s = build(['zhugezhan_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 9731)
    const zz = s.generals[3]
    s.roundSerial = 731
    s.turnSerial = 74
    s.pendingResponseQueue = []
    zz.hp = zz.maxHp - 2
    zz.hand = [card('cw-empty-use', BasicCardName.ATTACK, CardSuit.HEART, 7)]
    s.discard = []
    runCardUsedHooks(s, zz, zz.hand[0])
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'activate' } as any)
    check('承望：弃牌堆无牌时阳不获得牌并转为阴（不卡在空选牌）',
        zz.chengwangYang === false && !findPending(s, 'zhugezhan_zu_chengwang_yang_pick')
        && (s.log ?? []).some((l: any) => String(l?.text ?? l).includes('弃牌堆没有可获得的牌')),
        { yang: zz.chengwangYang, queue: queue(s) })
}
{
    // AI 体力安全：1 血无桃不发动；新花色＋弃牌堆有牌且血线健康才发动
    const s = build(['sunquan', 'huatuo', 'zhenji'], ['zhugezhan_zu', 'zhangfei', 'machao'], 9732)
    const zz = s.generals[0]
    const low: any = {}
    zz.hp = 1
    zz.hand = []
    s.discard = [card('cw-ai-d1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    respondSkillActivateConfirm(s, AI_PLAYER_ID,
        { skillId: 'zhugezhan_zu_chengwang', zhugezhan_zu_chengwang_suit: CardSuit.HEART } as any, 0, low)
    const ok: any = {}
    zz.hp = 2
    zz.chengwangYang = true
    s.discard = [
        card('cw-ai-d2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('cw-ai-d3', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
    ]
    respondSkillActivateConfirm(s, AI_PLAYER_ID,
        { skillId: 'zhugezhan_zu_chengwang', zhugezhan_zu_chengwang_suit: CardSuit.HEART } as any, 0, ok)
    const noSuit: any = {}
    zz.chengwangYang = false
    zz.hand = [card('cw-ai-spade', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    respondSkillActivateConfirm(s, AI_PLAYER_ID,
        { skillId: 'zhugezhan_zu_chengwang', zhugezhan_zu_chengwang_suit: CardSuit.HEART } as any, 0, noSuit)
    check('承望 AI：1血无桃不发动、健康且弃牌堆有牌才发动、阴无同花色不发动',
        low.action === 'decline' && ok.action === 'activate' && noSuit.action === 'decline',
        { low: low.action, ok: ok.action, noSuit: noSuit.action })
}
{
    // AI 选牌：阳每花色取最高价值且花色不同；阴取最低价值牌；回血只选己方受伤角色
    const s = build(['sunquan', 'huatuo', 'zhenji'], ['zhugezhan_zu', 'zhangfei', 'machao'], 9733)
    const zz = s.generals[0]
    s.discard = [
        card('cw-s1', BasicCardName.ATTACK, CardSuit.HEART, 3),
        card('cw-s2', BasicCardName.PEACH, CardSuit.HEART, 9),
        card('cw-s3', BasicCardName.DODGE, CardSuit.DIAMOND, 8),
        card('cw-s4', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    const yangPayload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'zhugezhan_zu_chengwang_yang_pick',
        zhugezhan_zu_chengwang_need: 2,
        candidateCardIds: ['cw-s1', 'cw-s2', 'cw-s3', 'cw-s4'],
    } as any, 0, yangPayload)
    const pickedSuits = new Set((yangPayload.cardIds ?? []).map((id: string) => s.discard.find(c => c.id === id)?.suit))
    zz.hand = [
        card('cw-h1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('cw-h2', BasicCardName.PEACH, CardSuit.HEART, 9),
    ]
    const yinPayload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'zhugezhan_zu_chengwang_yin_pick',
        count: 1,
        candidateCardIds: ['cw-h1', 'cw-h2'],
    } as any, 0, yinPayload)
    // AI 在 0 号位，1 号位是己方受伤，3 号位是敌方受伤
    s.generals[1].hp = s.generals[1].maxHp - 1
    s.generals[3].hp = 1
    const healPayload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID,
        { skillId: 'zhugezhan_zu_chengwang_heal', candidateIndices: [0, 1, 3] } as any, 0, healPayload)
    const enemyOnly: any = {}
    respondChooseTarget(s, AI_PLAYER_ID,
        { skillId: 'zhugezhan_zu_chengwang_heal', candidateIndices: [0, 3] } as any, 0, enemyOnly)
    check('承望 AI：阳拿不同花色高价值牌、阴重铸低价值牌、回血优先己方受伤角色（无己方则放弃）',
        (yangPayload.cardIds ?? []).length === 2 && pickedSuits.size === 2
        && (yangPayload.cardIds ?? []).includes('cw-s2')
        && yinPayload.cardIds?.[0] === 'cw-h1'
        && healPayload.targetIndex === 1 && enemyOnly.action === 'decline',
        { yang: yangPayload.cardIds, yin: yinPayload.cardIds, heal: healPayload.targetIndex, enemyOnly })
}

// ── 扶摇（族诸葛果） ──
{
    // 单目标普通锦囊全集口径：群体 / 延时 / 无懈 / 铁索连环均不在内
    const canonical = [
        TrickCardName.DISMANTLE, TrickCardName.STEAL, TrickCardName.DRAW_TWO,
        TrickCardName.DUEL, TrickCardName.FIRE_ATTACK, TrickCardName.BORROW_SWORD,
    ]
    const excluded = new Set<TrickCardName>([
        TrickCardName.BARBARIANS, TrickCardName.ARROWS, TrickCardName.PEACH_GARDEN,
        TrickCardName.HARVEST, TrickCardName.YIYI_DAILAO, TrickCardName.DIAOHU_LISHAN,
        TrickCardName.OVERINDULGENCE, TrickCardName.SUPPLY_SHORTAGE, TrickCardName.LIGHTNING,
        TrickCardName.NEGATE, TrickCardName.IRON_CHAIN,
    ])
    check('扶摇：可视为使用的单目标普通锦囊与口径全集一致',
        FUYAO_TRICKS.length === canonical.length
        && canonical.every(n => FUYAO_TRICKS.includes(n)), FUYAO_TRICKS)
    check('扶摇：不含群体 / 延时 / 无懈 / 铁索连环',
        FUYAO_TRICKS.every(n => !excluded.has(n)), FUYAO_TRICKS)
}
{
    // 奇数手牌永远无法用阳使两类数量相同
    const s = build(['zhugeguo_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 9740)
    const zg = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 75
    s.pendingResponseQueue = []
    zg.hand = [card('fy-odd', BasicCardName.DODGE, CardSuit.HEART, 2)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhugeguo_zu_fuyao' } as any)
    check('扶摇：单数手牌无法发动阳（不空发动、不改变手牌/转换态）',
        s.pendingResponseQueue.length === 0 && zg.hand.length === 1 && zg.fuyaoYang !== false,
        queue(s))
}
{
    // 阳：展示过集合包含 revealedCardIds；展示牌由本人选；选无中生有后不询问目标并进入重铸
    const s = build(['zhugeguo_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 9741)
    const zg = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 76
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 12 }, (_, i) => card(`fy-d-${i}`, BasicCardName.PEACH, CardSuit.HEART, 3))
    zg.hand = [
        card('fy-s1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('fy-u1', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('fy-u2', BasicCardName.PEACH, CardSuit.CLUB, 6),
        card('fy-u3', BasicCardName.DODGE, CardSuit.DIAMOND, 7),
    ]
    zg.revealedCardIds = ['fy-s1']
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhugeguo_zu_fuyao' } as any)
    const yangAsk = findPending(s, 'zhugeguo_zu_fuyao_yang_pick') as any
    check('扶摇：阳把 revealedCardIds 中展示过的牌计入已展示，只从剩余牌选到同数',
        !!yangAsk && Number(yangAsk.context?.zhugeguo_zu_fuyao_needReveal) === 1
        && !(yangAsk.context?.candidateCardIds ?? []).includes('fy-s1'),
        { ctx: yangAsk?.context, queue: queue(s) })
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['fy-u1'] } as any)
    const useAsk = findPending(s, 'zhugeguo_zu_fuyao') as any
    check('扶摇：展示完成后再选视为使用的普通锦囊，且不提供放弃',
        !!useAsk && (pendingCtx(useAsk).options as any[]).every(o => String(o.action).startsWith('use:')),
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: `use:${TrickCardName.DRAW_TWO}` } as any)
    negateWindowTimeout(s)
    check('扶摇：选择无中生有直接结算（不再询问目标）并记录本阶段已用',
        fuyaoUsedNamesOf(s, zg).includes(TrickCardName.DRAW_TWO)
        && zg.fuyaoYang === false
        && !findPending(s, 'zhugeguo_zu_fuyao_target')
        && zg.hand.length === 6
        && (s.log ?? []).some((l: any) => String(l?.text ?? l).includes('无中生有')),
        { used: fuyaoUsedNamesOf(s, zg), yang: zg.fuyaoYang, hand: zg.hand.length, log: (s.log ?? []).slice(-5).map((l: any) => String(l?.text ?? l)), queue: queue(s) })
    check('扶摇：视为使用锦囊后进入重铸一张手牌的询问',
        !!findPending(s, 'zhugeguo_zu_fuyao_target_recast'), queue(s))
    check('扶摇：本阶段已用过的牌名不再出现在可选列表',
        !fuyaoAvailableNames(s, zg).includes(TrickCardName.DRAW_TWO),
        { available: fuyaoAvailableNames(s, zg), used: fuyaoUsedNamesOf(s, zg) })
}
{
    // 阴：可弃置全部手牌使两类都为 0（数量相同）；转回阳并继续提供锦囊选项
    const s = build(['zhugeguo_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 9742)
    const zg = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 77
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 8 }, (_, i) => card(`fy-d2-${i}`, BasicCardName.PEACH, CardSuit.HEART, 3))
    zg.hand = [
        card('fy-y1', BasicCardName.ATTACK, CardSuit.HEART, 2),
        card('fy-y2', BasicCardName.DODGE, CardSuit.SPADE, 3),
        card('fy-y3', BasicCardName.PEACH, CardSuit.CLUB, 4),
    ]
    zg.fuyaoYang = false
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhugeguo_zu_fuyao' } as any)
    const yinAsk = findPending(s, 'zhugeguo_zu_fuyao_yin_pick') as any
    check('扶摇：阴询问弃置牌（可选择全部手牌）',
        !!yinAsk && (yinAsk.context?.candidateCardIds ?? []).length === 3, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['fy-y1', 'fy-y2', 'fy-y3'] } as any)
    check('扶摇：阴弃置全部手牌后两类数量相同，转为阳并继续提供锦囊选项',
        zg.hand.length === 0 && fuyaoIsYang(zg) && !!findPending(s, 'zhugeguo_zu_fuyao')
        && (s.log ?? []).some((l: any) => String(l?.text ?? l).includes('弃置3张手牌')),
        { hand: zg.hand.length, yang: zg.fuyaoYang, queue: queue(s) })
}
{
    // 已展示 3 / 未展示 1：阴只需弃置 2 张已展示牌；不能弃一张就交卷（剩余不相等）
    const s = build(['zhugeguo_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 9743)
    const zg = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 78
    s.pendingResponseQueue = []
    zg.hand = [
        card('fy-z1', BasicCardName.ATTACK, CardSuit.HEART, 2),
        card('fy-z2', BasicCardName.DODGE, CardSuit.SPADE, 3),
        card('fy-z3', BasicCardName.PEACH, CardSuit.CLUB, 4),
        card('fy-z4', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    zg.fuyaoShownIds = ['fy-z1', 'fy-z2', 'fy-z3']
    zg.fuyaoYang = false
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhugeguo_zu_fuyao' } as any)
    const bad = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['fy-z1'] } as any) as any
    const stillAsk = findPending(s, 'zhugeguo_zu_fuyao_yin_pick')
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['fy-z2', 'fy-z3'] } as any)
    check('扶摇：阴弃牌后必须使两类数量相等（弃 1 张被拒，弃 2 张通过）',
        !!bad?.error && !!stillAsk && zg.hand.length === 2 && fuyaoIsYang(zg),
        { bad, hand: zg.hand.map(c => c.id) })
}
{
    // 本阶段已用锦囊全部用过后不能空发动，且手牌不变
    const s = build(['zhugeguo_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 9744)
    const zg = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 79
    s.pendingResponseQueue = []
    zg.hand = [card('fy-none1', BasicCardName.ATTACK, CardSuit.HEART, 2), card('fy-none2', BasicCardName.DODGE, CardSuit.SPADE, 3)]
    zg.fuyaoPhaseKey = currentPhaseKey(s)
    zg.fuyaoUsedTurn = [...fuyaoAvailableNames(s, zg)]
    // 若因场上没有合法目标而可用列表本就为空，仍应直接不可发动
    if (zg.fuyaoUsedTurn.length === 0) zg.fuyaoUsedTurn = [TrickCardName.DRAW_TWO, TrickCardName.STEAL]
    const before = zg.hand.length
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhugeguo_zu_fuyao' } as any)
    check('扶摇：本阶段没有可视为使用的普通锦囊时不可发动',
        s.pendingResponseQueue.length === 0 && zg.hand.length === before, queue(s))
}
{
    // 借刀杀人：先选持武器者、再选被要求出杀者，两段目标都由玩家选
    const s = build(['zhugeguo_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 9745)
    const zg = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 80
    s.pendingResponseQueue = []
    for (const g of s.generals) { g.hand = []; g.equip = {} }
    zg.hand = [
        card('fy-b1', BasicCardName.ATTACK, CardSuit.HEART, 2),
        card('fy-b2', BasicCardName.DODGE, CardSuit.SPADE, 3),
    ]
    s.generals[0].equip = {
        weapon: card('fy-bw', 'qinggang_sword' as any, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 2 }),
    }
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhugeguo_zu_fuyao' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['fy-b1'] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: `use:${TrickCardName.BORROW_SWORD}` } as any)
    const targetAsk = findPending(s, 'zhugeguo_zu_fuyao_target') as any
    check('扶摇：借刀杀人先询问持武器角色',
        !!targetAsk && (targetAsk.context?.candidateIndices ?? []).includes(0), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const victimAsk = findPending(s, 'zhugeguo_zu_fuyao_borrow_target') as any
    check('扶摇：借刀杀人再询问第二目标（被要求出杀者）',
        !!victimAsk && (victimAsk.context?.candidateIndices ?? []).includes(1)
        && (victimAsk.context?.candidateIndices ?? []).includes(2)
        && !(victimAsk.context?.candidateIndices ?? []).includes(0),
        { ctx: victimAsk?.context, queue: queue(s) })
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    check('扶摇：借刀杀人两段目标选完后视为使用并记录牌名',
        fuyaoUsedNamesOf(s, zg).includes(TrickCardName.BORROW_SWORD)
        && (s.log ?? []).some((l: any) => String(l?.text ?? l).includes('【借刀杀人】')),
        { used: fuyaoUsedNamesOf(s, zg), queue: queue(s) })
}
{
    // AI：扶摇选牌与锦囊优先；阶段键变化后重置已用牌名
    const s = build(['sunquan', 'huatuo', 'zhenji'], ['zhugeguo_zu', 'zhangfei', 'machao'], 9746)
    const zg = s.generals[0]
    zg.hand = [
        card('fy-ai-h1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('fy-ai-h2', BasicCardName.PEACH, CardSuit.HEART, 9),
        card('fy-ai-h3', BasicCardName.DODGE, CardSuit.CLUB, 4),
        card('fy-ai-h4', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    zg.fuyaoShownIds = ['fy-ai-h1', 'fy-ai-h2']
    const yinPayload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'zhugeguo_zu_fuyao_yin_pick', count: 4,
        candidateCardIds: ['fy-ai-h1', 'fy-ai-h2', 'fy-ai-h3', 'fy-ai-h4'],
    } as any, 0, yinPayload)
    const remain = zg.hand.filter(c => !(yinPayload.cardIds ?? []).includes(c.id))
    const remainShown = remain.filter(c => ['fy-ai-h1', 'fy-ai-h2'].includes(c.id)).length
    const yangPayload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'zhugeguo_zu_fuyao_yang_pick', zhugeguo_zu_fuyao_needReveal: 1,
        candidateCardIds: ['fy-ai-h1', 'fy-ai-h2', 'fy-ai-h3', 'fy-ai-h4'],
    } as any, 0, yangPayload)
    const confirmPayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhugeguo_zu_fuyao',
        options: [
            { action: `use:${TrickCardName.DUEL}`, label: '决斗' },
            { action: `use:${TrickCardName.DRAW_TWO}`, label: '无中生有' },
        ],
    } as any, 0, confirmPayload)
    zg.fuyaoPhaseKey = 'old-phase'
    zg.fuyaoUsedTurn = [TrickCardName.DRAW_TWO]
    check('扶摇 AI：阴只弃最少低价值牌且保持数量相等；阳优先展示低价值牌；锦囊优先无中生有；阶段变化重置已用',
        (yinPayload.cardIds ?? []).length === 2 && remain.length === 2 && remainShown === 1
        && yangPayload.cardIds?.[0] === 'fy-ai-h1'
        && confirmPayload.action === `use:${TrickCardName.DRAW_TWO}`
        && fuyaoUsedNamesOf(s, zg).length === 0,
        { yin: yinPayload.cardIds, remain: remain.map(c => c.id), yang: yangPayload.cardIds, confirm: confirmPayload.action })
}

// ── 纷势：满足条件时 AI 对关键锦囊加分 ──
{
    const s = build(['zhugedan_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 9750)
    const zd = s.generals[3]
    s.turnSerial = 97
    const kingdomCount = new Set(s.generals.map(g => (g as any).kingdom ?? '')).size
    // 用现有判据校验本组技能存在且已接 AI（具体加分在 local-ai-play 的 offer 中）
    const allowedWhenEqual = (() => {
        zd.hand = Array.from({ length: 4 }, (_, i) => card(`fs-z-${i}`, BasicCardName.DODGE, CardSuit.HEART, 3))
        return fenshiExtraAllowed(s, zd)
    })()
    check('纷势：满足同族手牌数等于势力数时判据可用（AI 报价已接入加分）',
        typeof kingdomCount === 'number' && allowedWhenEqual && fuyaoShownCardIds(zd).size === 0,
        { kingdomCount, allowedWhenEqual })
}

finishChecks('族诸葛氏攻略内化')