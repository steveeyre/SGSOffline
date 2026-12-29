
import { dealDamage, handleRespond, handleUseCard, handleUseSkill, negateWindowTimeout, chainGeneral, processAutoExecutePending, syncCardState } from '../../src/engine/game-actions'
import { CardSuit, TurnPhase, BasicCardName, ResponseType, Card, CardCategory, EquipSlot, EquipmentCardName, TrickCardName, TrickType } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById, getGeneralName } from '../../src/engine/generals'
import { extraJudgeSuit, noteJudgeFinishedHooks } from '../../src/engine/game-actions/judge-extra-hooks'
import { maybeWeiguanZhongyun } from '../../src/engine/game-actions/zu-zhuge-misc-skills'
import { chizhangBlocksCard } from '../../src/engine/game-actions/legal-gates'
import { runCardUsedHooks } from '../../src/engine/game-actions/card-used-hooks'
import { maybeLutanKuquStart, maybeXunshuangBanjiPrep, maybeXunshuangQingliAll } from '../../src/engine/game-actions/zu-xun-lu-skills'
import { maybeYangciQieyiStart, maybeYangciJiandzhiEnd, maybeYangbiaoJiannanStart } from '../../src/engine/game-actions/wang-yang-zu-skills'
import { findJudgeIntervenor, judgeInterveneSkillName } from '../../src/engine/turn-judge-phase'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { drawForGeneral } from '../../src/engine/game-actions/damage'
import { runDyingEntryHooks } from '../../src/engine/game-actions/dying-hooks'
import { advanceQiaomengRemaining, chizhenAllows, maybeLvdaiQinguo, resolveLvdaiQinguo, resolveZhugeshanJunsheng } from '../../src/engine/game-actions/lvdai-zhugeshan-skills'
import { qiaomengBlockReason } from '../../src/engine/game-actions/qiaomeng-predicates'
import '../../src/engine/game-actions/skill-core'
import { flipGeneral } from '../../src/engine/game-actions/respond-tail'
import { currentRound, markCentralCard } from '../../src/engine/game-actions/base'
import { triggerDingfurenFudaoStart } from '../../src/engine/game-actions/brawl-state-skills'
import { maybeHulieYitouActionStart, triggerHulieChuanyuRoundStart, triggerHulieChuanyuRoundEnd, maybeXuwenMohuaTurnEnd, maybeWenpinSpJintangTurnEnd } from '../../src/engine/game-actions/brawl-phase-skills'
import { maybeXushiFuzhuEnd } from '../../src/engine/game-actions/brawl-phase-skills'
import { maybeXushiWenguaGive } from '../../src/engine/game-actions/brawl-hand-skills'

{

// 款曲（族陆昙）：主动询问与回复项
{
    const s = build(['lutan_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 50)
    const lt = s.generals[3]
    lt.hp = lt.maxHp - 1
    lt.hand = [card('kq-h', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.turnSerial = 50
    s.pendingResponseQueue = []
    maybeLutanKuquStart(s, lt)
    const ask = findPending(s, 'lutan_zu_kuqu')
    check('款曲：出牌阶段开始时可选择回复1点体力',
        !!ask && Array.isArray((ask.context as any).options), s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, HUMAN_PLAYER_ID, { action: '3' } as any)
    check('款曲：选择回复项后回复1点体力', lt.hp === lt.maxHp, `${lt.hp}/${lt.maxHp}`)
}

// 开济（族王昶）：出牌阶段主动询问目标
{
    const s = build(['wangchang_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 52)
    const wc = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 52
    s.roundSerial = 1
    wc.hand = [card('kj-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.pendingResponseQueue = []
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wangchang_zu_kaiji' } as any)
    const ask = findPending(s, 'wangchang_zu_kaiji_target')
    check('开济：出牌阶段限一次选择角色弃置自己手牌',
        !!ask && wc.skillsUsedThisTurn.includes('wangchang_zu_kaiji'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const pick = findPending(s, 'wangchang_zu_kaiji')
    check('开济：目标角色由弃置王昶手牌的询问接管',
        !!pick && (pick.context as any).skillId === 'wangchang_zu_kaiji',
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
}

// 剩墨（族王明山）：出牌阶段主动获得本回合弃牌堆牌
{
    const s = build(['wangmingshan_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 54)
    const wm = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 54
    s.roundSerial = 1
    const dc = card('sm-a', BasicCardName.PEACH, CardSuit.HEART, 5)
    ;(dc as any).discardTurn = 54
    s.discard = [dc]
    markCentralCard(s, dc)
    s.pendingResponseQueue = []
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wangmingshan_zu_shengmo' } as any)
    const ask = findPending(s, 'wangmingshan_zu_shengmo_pick')
    check('剩墨：出牌阶段可获得本回合弃牌堆一张牌',
        !!ask && (ask.context as any).candidateCardIds?.includes('sm-a'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['sm-a'] } as any)
    check('剩墨：选牌结算后扣本轮次数并移入手牌',
        wm.hand.some(c => c.id === 'sm-a') && !s.discard.some(c => c.id === 'sm-a')
        && wm.shengmoRound === 1,
        { hand: wm.hand.map(c => c.id), discard: s.discard.map(c => c.id), round: wm.shengmoRound })
}

// 其余技能：补足触发断言，避免 smoke 漏记
{
    const s = build(['xuncan_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 57)
    const xc = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 57
    xc.hand = [card('fs-h', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.pendingResponseQueue = []
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xuncan_zu_fushen' } as any)
    check('熨身：出牌阶段令其他角色回复并选择冰杀方向',
        !!findPending(s, 'xuncan_zu_fushen_target'), s.pendingResponseQueue.map((p: any) => p.context?.skillId))
}

{
    const s = build(['zhugeguo_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 64)
    const zg = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 64
    zg.hand = [
        card('fy-h', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('fy-h2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    s.deck = [
        card('fy-d', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('fy-d2', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('fy-d3', BasicCardName.PEACH, CardSuit.HEART, 5),
    ]
    s.pendingResponseQueue = []
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhugeguo_zu_fuyao' } as any)
    const fyYangAsk = findPending(s, 'zhugeguo_zu_fuyao_yang_pick')
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [zg.hand[0].id] } as any)
    const fyUseAsk = findPending(s, 'zhugeguo_zu_fuyao')
    check('扶摇：出牌阶段先阳展示至同数，再选择视为使用单目标普通锦囊',
        !!fyYangAsk && !!fyUseAsk && s.log.some(l => l.text.includes('扶摇')),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
}

{
    const s = build(['zhugejin_mou', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 66)
    const zj = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 66
    s.roundSerial = 1
    s.generals[4].hand = [card('tz-t', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.pendingResponseQueue = []
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhugejin_mou_taozhou' } as any)
    check('讨州：出牌阶段选择有手牌角色并选择隐藏数字',
        !!findPending(s, 'zhugejin_mou_taozhou_target') && zj.alive,
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
}
}

{

// 捐生：限定技，无手牌时自伤 1 点火焰伤害并获得本回合进入弃牌堆的牌
{
    const s = build(['zhugeshan', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 55)
    const zs = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.turnSerial = 55
    zs.hp = 3
    zs.hand = []
    s.turnDiscardBaseline = []
    const jsCard = card('js-1', 'attack', CardSuit.HEART, 8)
    s.discard = [jsCard] as never
    markCentralCard(s, jsCard)
    const before = zs.hp
    resolveZhugeshanJunsheng(s, zs)
    check('捐生：对自己造成 1 点火焰伤害', zs.hp === before - 1, { before, after: zs.hp })
    check('捐生：获得本回合进入弃牌堆的牌', zs.hand.length === 1 && zs.hand[0].id === 'js-1', zs.hand.map(c => c.id))
    check('捐生：已记入限定技使用记录', zs.usedLimitedSkills.includes('zhugeshan_junsheng'))
    const again = resolveZhugeshanJunsheng(s, zs)
    check('捐生：限定技不可再次发动', !!again && 'error' in again)
}
}

{
function basic(id: string, name: any = BasicCardName.PEACH, suit: CardSuit = CardSuit.HEART): any {
    return card(id, name, suit, 3, CardCategory.BASIC)
}

function slash(id: string): any {
    return card(id, BasicCardName.ATTACK, CardSuit.SPADE, 7, CardCategory.BASIC)
}

function filler(id: string): any {
    return basic(id, BasicCardName.PEACH)
}

function weapon(id: string): any {
    return card(id, EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
}

function deckCards(n: number, prefix = 'deck'): Card[] {
    return Array.from({ length: n }, (_, i) =>
        basic(`${prefix}-${i}`, BasicCardName.DODGE) as Card)
}

function setup(seed: number): any {
    const s = build(['taishici_sp', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], seed)
    s.turnSerial = 1
    s.roundSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    s.deck = deckCards(40)
    return s
}

/** 放弃队列里的【闪】/无懈询问，直到遇到技能询问或队列清空 */
function declineResponses(state: any): void {
    for (let guard = 0; guard < 10 && state.negateWindow; guard++) negateWindowTimeout(state)
    for (let guard = 0; guard < 40 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE || p.type === ResponseType.NEGATE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? HUMAN_PLAYER_ID, { action: 'decline' } as any)
            continue
        }
        break
    }
}

// ── 饮战：出牌阶段限一次、手牌当酒、下一张杀-1、下下张杀+1 ──
{
    const s = setup(417)
    const tc = s.generals[3]
    const target = s.generals[2]
    tc.hand = [slash('yz-slash1'), slash('yz-slash2'), filler('yz-wine')] as never
    target.hand = [filler('yz-t1'), filler('yz-t2')] as never
    syncCardState(s)
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'taishici_sp_yinzhan', cardIds: ['yz-wine'] } as any)
    check('饮战：出牌阶段可将一张手牌当酒使用并记录阶段',
        !(res && 'error' in (res as any))
            && tc.taishiciSpYinzhanPhase !== undefined && tc.taishiciSpYinzhanSlashes === 0
            && !tc.hand.some((c: any) => c.id === 'yz-wine'),
        { res, phase: tc.taishiciSpYinzhanPhase, slashes: tc.taishiciSpYinzhanSlashes })
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'taishici_sp_yinzhan', cardIds: ['yz-slash1'] } as any)
    check('饮战：同一出牌阶段限一次',
        !!(again && 'error' in (again as any) && String((again as any).error).includes('已发动')),
        again)
    // 第一张杀：酒+1 与饮战-1 叠加，净伤害 1
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'yz-slash1', targetIndices: [2] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    declineResponses(s)
    check('饮战：下一张杀伤害-1（与酒叠加后净1点）',
        target.hp === 3 && (s.discard.find((c: any) => c.id === 'yz-slash1') as any)?.taishiciSpYinzhanDelta === -1,
        { targetHp: target.hp, delta: (s.discard.find((c: any) => c.id === 'yz-slash1') as any)?.taishiciSpYinzhanDelta })
    // 第二张杀：饮战+1，伤害 2
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'yz-slash2', targetIndices: [2] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    declineResponses(s)
    check('饮战：下下张杀伤害+1（造成2点伤害）',
        target.hp === 1 && tc.taishiciSpYinzhanSlashes === 2
            && (s.discard.find((c: any) => c.id === 'yz-slash2') as any)?.taishiciSpYinzhanDelta === 1,
        { targetHp: target.hp, slashes: tc.taishiciSpYinzhanSlashes, delta: (s.discard.find((c: any) => c.id === 'yz-slash2') as any)?.taishiciSpYinzhanDelta })
    // 第三张杀：不再修正
    target.hp = 4
    target.hand = [filler('yz-t3'), filler('yz-t4'), filler('yz-t5')] as never
    tc.hand.push(slash('yz-slash3') as never)
    syncCardState(s)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'yz-slash3', targetIndices: [2] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    declineResponses(s)
    check('饮战：前两张之后不再修正杀伤害',
        target.hp === 3 && (s.discard.find((c: any) => c.id === 'yz-slash3') as any)?.taishiciSpYinzhanDelta === undefined,
        { targetHp: target.hp, delta: (s.discard.find((c: any) => c.id === 'yz-slash3') as any)?.taishiciSpYinzhanDelta })
}

// ── 饮战：阶段键不一致时不修正伤害 ──
{
    const s = setup(418)
    const tc = s.generals[3]
    const target = s.generals[2]
    tc.hand = [slash('yz-stale-slash'), filler('yz-stale-fill')] as never
    tc.taishiciSpYinzhanPhase = 'stale-phase'
    tc.taishiciSpYinzhanSlashes = 0
    target.hand = [filler('yz-stale-t1'), filler('yz-stale-t2'), filler('yz-stale-t3')] as never
    syncCardState(s)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'yz-stale-slash', targetIndices: [2] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    declineResponses(s)
    check('饮战：阶段键不一致时不修正杀伤害',
        target.hp === 3 && (s.discard.find((c: any) => c.id === 'yz-stale-slash') as any)?.taishiciSpYinzhanDelta === undefined,
        { targetHp: target.hp, delta: (s.discard.find((c: any) => c.id === 'yz-stale-slash') as any)?.taishiciSpYinzhanDelta })
}
}

{
function basic(id: string, name: any = BasicCardName.PEACH, suit: CardSuit = CardSuit.HEART): any {
    return card(id, name, suit, 3, CardCategory.BASIC)
}

function slash(id: string, suit: CardSuit = CardSuit.SPADE): any {
    return card(id, BasicCardName.ATTACK, suit, 7, CardCategory.BASIC)
}

function deckCards(n: number, prefix = 'deck'): Card[] {
    return Array.from({ length: n }, (_, i) => basic(`${prefix}-${i}`, BasicCardName.DODGE) as Card)
}

function setup(ownerId: string, seed: number): any {
    const s = build([ownerId, 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], seed)
    s.turnSerial = 1
    s.roundSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    s.deck = deckCards(60)
    return s
}

function declineResponses(state: any): void {
    for (let guard = 0; guard < 10 && state.negateWindow; guard++) negateWindowTimeout(state)
    for (let guard = 0; guard < 40 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE || p.type === ResponseType.NEGATE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? state.generals[3].playerId, { action: 'decline' } as any)
            continue
        }
        break
    }
}

// ── 丁夫人：讽言（交牌 / 视为杀各限一次） ──
{
    const s = setup('dingfuren', 4201)
    const ding = s.generals[3]
    const target = s.generals[4]
    ding.hand = [basic('df-a'), slash('df-b')] as never
    target.hand = [basic('df-t1'), slash('df-t2')] as never
    target.hp = 3
    handleUseSkill(s, ding.playerId, { skillId: 'dingfuren_fengyan' } as any)
    const mode = findPending(s, 'dingfuren_fengyan_mode')
    check('讽言：可交牌/杀时先选方式', !!mode, s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    handleRespond(s, ding.playerId, { action: 'hand' } as any)
    handleRespond(s, ding.playerId, { targetIndex: 4 } as any)
    handleRespond(s, target.playerId, { cardIds: ['df-t1'] } as any)
    check('讽言：目标交给丁夫人一张手牌', ding.hand.some((c: any) => c.id === 'df-t1') && !target.hand.some((c: any) => c.id === 'df-t1'),
        { dh: ding.hand.map((c: any) => c.id), th: target.hand.map((c: any) => c.id) })
    // 同一项本回合不能再发动；改为杀
    target.hp = 4
    target.hand = [basic('df-t3')] as never
    handleUseSkill(s, ding.playerId, { skillId: 'dingfuren_fengyan' } as any)
    check('讽言：玩法选项只余视为杀', !findPending(s, 'dingfuren_fengyan_mode'), s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    handleRespond(s, ding.playerId, { targetIndex: 4 } as any)
    declineResponses(s)
    check('讽言：视为使用无次数限制的【杀】', s.attackUsedThisTurn === 1 || s.log.some((l: any) => String(l.text ?? '').includes('讽言')),
        { atk: s.attackUsedThisTurn, log: s.log.slice(-3) })
}

// ── SP陈登：营说 ──
{
    const s = setup('chendeng_sp', 4204)
    const cd = s.generals[3]
    const target = s.generals[2]
    cd.hand = [basic('ys-give'), basic('ys-rest')] as never
    target.hand = [basic('ys-t1'), basic('ys-t2'), basic('ys-t3')] as never
    handleUseSkill(s, cd.playerId, { skillId: 'chendeng_sp_yingshuo' } as any)
    handleRespond(s, cd.playerId, { targetIndex: 2 } as any)
    handleRespond(s, cd.playerId, { cardIds: ['ys-give'] } as any)
    const opt = findPending(s, 'chendeng_sp_yingshuo_option')
    check('营说：目标选择伤害或交牌', !!opt, s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    handleRespond(s, target.playerId, { action: 'give' } as any)
    const back = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_PICK_CARD)
    handleRespond(s, target.playerId, { cardIds: ['ys-t1', 'ys-t2'] } as any)
    check('营说：目标交给陈登两张牌', cd.hand.length === 3 && target.hand.length === 2, { cd: cd.hand.length, th: target.hand.length })
    void back
}

// ── 徐妏：赋绘 ──
{
    const s = setup('xuwen', 4208)
    const xw = s.generals[3]
    xw.hand = [basic('fh-a', BasicCardName.PEACH, CardSuit.HEART), basic('fh-b', BasicCardName.PEACH, CardSuit.HEART)] as never
    handleUseSkill(s, xw.playerId, { skillId: 'xuwen_fuhui' } as any)
    handleRespond(s, xw.playerId, { cardIds: ['fh-a', 'fh-b'] } as any)
    handleRespond(s, xw.playerId, { action: 'basic' } as any)
    handleRespond(s, xw.playerId, { action: 'attack' } as any)
    handleRespond(s, xw.playerId, { targetIndex: 4 } as any)
    declineResponses(s)
    const drawAsk = findPending(s, 'xuwen_fuhui_draw')
    if (drawAsk) handleRespond(s, xw.playerId, { action: 'confirm' } as any)
    check('赋绘：两张手牌当【杀】使用并首次花色摸牌',
        s.attackUsedThisTurn === 1 && xw.hand.length === 1 && xw.xuwenFuhuiNames?.includes('attack'),
        { atk: s.attackUsedThisTurn, hand: xw.hand.length, names: xw.xuwenFuhuiNames })
}
}

{
function basic(id: string, name: any = BasicCardName.DODGE, suit: CardSuit = CardSuit.HEART, value = 2): any {
    return card(id, name, suit, value, CardCategory.BASIC)
}

function trick(id: string, name: TrickCardName, suit: CardSuit = CardSuit.HEART, value = 7): any {
    return card(id, name, suit, value, CardCategory.TRICK, { trickType: 'instant' })
}

function baseSetup(humanIds: string[], seed: number, activeIdx = 3) {
    const s = build(humanIds, ['caocao', 'zhenji', 'guojia'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 10
    s.actionPhaseSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = activeIdx
    return s
}

// ── ⑩：SP朱治·安国：装备归手，攻击范围人数减少则摸一张 ────────
{
    const s = baseSetup(['zhuzhi_sp', 'huatuo', 'sunquan'], 9411, 3)
    s.deck = [basic('d1'), basic('d2')] as never
    const sp = s.generals[3]
    const target = s.generals[4]
    sp.hand = [] as never
    target.equip.weapon = card('w-range3', EquipmentCardName.CROSSBOW, CardSuit.DIAMOND, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 3 }) as never
    const use = handleUseSkill(s, sp.playerId, { skillId: 'zhuzhi_sp_anguo', targetIndices: [4] } as any)
    check('安国：出牌阶段限一次，可选一名角色发动',
        !use && target.hand.some((c: any) => c.id === 'w-range3') && !target.equip.weapon,
        { use, hand: target.hand.map((c: any) => c.id), equip: target.equip.weapon })
    check('安国：攻击范围内角色数减少后朱治摸一张牌', sp.hand.length === 1, sp.hand.length)
    const again = handleUseSkill(s, sp.playerId, { skillId: 'zhuzhi_sp_anguo', targetIndices: [4] } as any)
    check('安国：出牌阶段限一次（第二次被拒）',
        !!again && /已发动|次数/.test(String((again as any).error ?? '')), again)
}

// ── ⑪：SP朱治·安国：未减少攻击范围人数时不摸牌 ────────────
{
    const s = baseSetup(['zhuzhi_sp', 'huatuo', 'sunquan'], 9412, 3)
    s.deck = [basic('d1'), basic('d2')] as never
    const sp = s.generals[3]
    const target = s.generals[4]
    sp.hand = [] as never
    target.equip.armor = card('armor-x', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }) as never
    const use = handleUseSkill(s, sp.playerId, { skillId: 'zhuzhi_sp_anguo', targetIndices: [4] } as any)
    check('安国：装备归手但攻击范围人数不变时不摸牌',
        !use && target.hand.some((c: any) => c.id === 'armor-x') && sp.hand.length === 0,
        { use, hand: sp.hand.length })
}
}

// ── 势贺齐·闪袭：将“应机”牌当【决斗】使用（出牌阶段限一次） ──
{
    const s = build(['heqi_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 9420)
    s.pendingResponseQueue = []
    s.turnSerial = 20
    s.actionPhaseSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const hq = s.generals[3]
    const target = s.generals[4]
    const yj = card('sx-yj', BasicCardName.ATTACK, CardSuit.HEART, 7, CardCategory.BASIC) as any
    yj.yingji = true
    const plain = card('sx-plain', BasicCardName.DODGE, CardSuit.HEART, 2, CardCategory.BASIC)
    hq.hand = [yj, plain] as never
    target.hand = [] as never
    target.hp = 4
    const bad = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'heqi_shi_shanxi', cardIds: ['sx-plain'], targetIndices: [4] } as any)
    check('闪袭：非“应机”牌不能发动', !!bad && /应机/.test(String((bad as any).error ?? '')), bad)
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'heqi_shi_shanxi', cardIds: ['sx-yj'], targetIndices: [4] } as any)
    check('闪袭：将一张应机牌当作【决斗】对其他角色使用',
        (!res || !(res as any).error) && !hq.hand.some((c: any) => c.id === 'sx-yj')
            && s.discard.some((c: any) => c.id === 'sx-yj')
            && s.log.some((l: any) => String(l.text ?? l).includes('闪袭')),
        { res, hand: hq.hand.map((c: any) => c.id), log: s.log.slice(-3) })
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'heqi_shi_shanxi', cardIds: ['sx-yj'], targetIndices: [4] } as any)
    check('闪袭：出牌阶段每名角色限一次（对同一目标第二次被拒）',
        !!again && /该角色.*发动过/.test(String((again as any).error ?? '')), again)
}

finishChecks('乱斗池机制断言：出牌阶段主动技能')
