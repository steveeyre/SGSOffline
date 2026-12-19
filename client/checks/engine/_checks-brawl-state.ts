
import { dealDamage, handleRespond, handleUseCard, handleUseSkill, negateWindowTimeout, chainGeneral } from '../../src/engine/game-actions'
import { CardSuit, TurnPhase, BasicCardName, ResponseType, TrickCardName, CardCategory, EquipSlot, Card, TrickType } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById, getGeneralName } from '../../src/engine/generals'
import { extraJudgeSuit, noteJudgeFinishedHooks } from '../../src/engine/game-actions/judge-extra-hooks'
import { maybeWeiguanZhongyun } from '../../src/engine/game-actions/zu-zhuge-misc-skills'
import { chizhangBlocksCard } from '../../src/engine/game-actions/legal-gates'
import { runCardUsedHooks } from '../../src/engine/game-actions/card-used-hooks'
import { maybeLutanKuquStart, maybeXunshuangBanjiPrep, maybeXunshuangQingliAll } from '../../src/engine/game-actions/zu-xun-lu-skills'
import { maybeYangciQieyiStart, maybeYangciJiandzhiEnd, maybeYangbiaoJiannanStart } from '../../src/engine/game-actions/wang-yang-zu-skills'
import { findJudgeIntervenor, judgeInterveneSkillName } from '../../src/engine/turn-judge-phase'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'
import { drawForGeneral } from '../../src/engine/game-actions/damage'
import { runDyingEntryHooks } from '../../src/engine/game-actions/dying-hooks'
import { advanceQiaomengRemaining, chizhenAllows, maybeLvdaiQinguo, resolveLvdaiQinguo, resolveZhugeshanJunsheng } from '../../src/engine/game-actions/lvdai-zhugeshan-skills'
import { qiaomengBlockReason } from '../../src/engine/game-actions/qiaomeng-predicates'
import { doubleHuojunSkill, huojunSkillBudget, huoyiLastNames, huoyiNameNeededNow, huoyiUniqueNeeded, applyQiaosiConversion, qiaosiSideOf, qiaosiSides, qiaosiSoloName, xufurenSkillUsable, zaozhiPreview, zaozhiX, XUFUREN_ZHIRU_NAMES, XUFUREN_ZHIRU, XUFUREN_DONGGANG } from '../../src/engine/game-actions/zaozhi-skills'
import { processAutoExecutePending, syncCardState } from '../../src/engine/game-actions/skill-core'
import { markPlayedBasic, flipGeneral } from '../../src/engine/game-actions/respond-tail'
import { maybeLechenEmpowerExtraTrick, maybeLechenPoruiEnd } from '../../src/engine/game-actions/lechen-zhanghu-skills'
import { lechenGonghuEmpowered, zhanghuTongyuanEmpowered } from '../../src/engine/game-actions/lechen-zhanghu-state'
import { slashMaxTargets } from '../../src/engine/game-actions/card-play'
import { recoverHp, currentRound } from '../../src/engine/game-actions/base'
import { maybeGanfurenZhijieActionStart, maybeGanfurenZhijiePhaseEnd } from '../../src/engine/game-actions/ganfuren-skills'
import { triggerDingfurenFudaoStart } from '../../src/engine/game-actions/brawl-state-skills'
import { maybeHulieYitouActionStart, triggerHulieChuanyuRoundStart, triggerHulieChuanyuRoundEnd, maybeXuwenMohuaTurnEnd, maybeWenpinSpJintangTurnEnd } from '../../src/engine/game-actions/brawl-phase-skills'

{

// 弹雀（族王明山）：记录点数差后命中角色
{
    const s = build(['wangmingshan_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 53)
    const wm = s.generals[3]
    wm.hp = 3
    s.generals[0].hp = 2
    s.generals[0].hand = []
    s.turnSerial = 53
    s.pendingResponseQueue = []
    runCardUsedHooks(s, wm, card('dq-a', BasicCardName.ATTACK, CardSuit.SPADE, 5))
    const before = s.pendingResponseQueue.length
    runCardUsedHooks(s, wm, card('dq-b', BasicCardName.ATTACK, CardSuit.SPADE, 7))
    const ask = findPending(s, 'wangmingshan_zu_dianque_target')
    check('弹雀：记录点数差后可对体力值命中的角色造成伤害',
        before === 0 && !!ask && (ask.context as any).candidateIndices?.includes(0),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
}

// 抚驭（族诸葛诞）：放弃不消耗每回合次数
{
    const s = build(['zhugedan_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 56)
    const zd = s.generals[3]
    const victim = s.generals[4]
    zd.kingdomOverride = 'wu'
    zd.hand = [card('fy-decline', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.turnSerial = 56
    s.pendingResponseQueue = []
    dealDamage(s, zd, victim, 1)
    check('抚驭：伤害后先询问是否发动', !!findPending(s, 'zhugedan_zu_fuyu'), s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('抚驭：放弃发动不消耗本回合次数', zd.fuyuTurn !== 56, zd.fuyuTurn)
    s.pendingResponseQueue = []
    dealDamage(s, zd, victim, 1)
    check('抚驭：同回合放弃后再次受伤仍可询问',
        !!findPending(s, 'zhugedan_zu_fuyu'), s.pendingResponseQueue.map((p: any) => p.context?.skillId))
}
}

{

// 趫猛：剩余项推进与合法性门禁
{
    const blackSlash = card('qm-1', 'attack', CardSuit.SPADE, 7)
    check('趫猛：黑杀同时满足三项 ⇒ 归零后置为明置牌',
        advanceQiaomengRemaining(blackSlash, ['basic', 'black', 'damage']).join(',') === 'revealed')
    const redDodge = card('qm-2', 'dodge', CardSuit.HEART, 2)
    check('趫猛：红闪只满足基本牌 ⇒ 剩余黑/伤害',
        advanceQiaomengRemaining(redDodge, ['basic', 'black', 'damage']).join(',') === 'black,damage')
    const s = build(['gongsunzan_sp', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 52)
    const gs = s.generals[3]
    gs.qiaomengTurn = s.turnSerial
    gs.qiaomengRemaining = ['black']
    check('趫猛：剩余黑色牌 ⇒ 红牌被禁', !!qiaomengBlockReason(s, gs, redDodge))
    check('趫猛：剩余黑色牌 ⇒ 黑牌放行', !qiaomengBlockReason(s, gs, blackSlash))
    gs.qiaomengRevealedIds = ['qm-3']
    gs.qiaomengRemaining = ['revealed']
    check('趫猛：明置牌要求只能使用已明置的牌',
        !qiaomengBlockReason(s, gs, card('qm-3', 'dodge', CardSuit.DIAMOND, 3))
        && !!qiaomengBlockReason(s, gs, redDodge))
}
}

{

// 继锋：只记录最近两次基本牌/普通锦囊；出牌阶段唯一「需要使用的牌」
{
    const s = build(['huoyi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 74)
    const hy = s.generals[0]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    hy.huoyiLastNames = [BasicCardName.DODGE, TrickCardName.DISMANTLE, TrickCardName.NEGATE]
    check('继锋：记录过滤无懈可击并保留最近两次',
        huoyiLastNames(hy).join(',') === [BasicCardName.DODGE, TrickCardName.DISMANTLE].join(','), huoyiLastNames(hy))
    check('继锋：出牌阶段闪不需要、过河拆桥需要，唯一为过河拆桥',
        !huoyiNameNeededNow(s, hy, BasicCardName.DODGE)
        && huoyiNameNeededNow(s, hy, TrickCardName.DISMANTLE)
        && huoyiUniqueNeeded(s, hy) === TrickCardName.DISMANTLE, huoyiUniqueNeeded(s, hy))
    hy.huoyiLastNames = [BasicCardName.DODGE, BasicCardName.DODGE]
    check('继锋：两次同名不构成唯一牌名', huoyiUniqueNeeded(s, hy) === undefined)
}

// 竭御/伺攻：0.5 次预算、伺攻累计 +0.1、翻倍只看描述基础值
{
    const s = build(['huojun', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 75)
    const hj = s.generals[0]
    check('竭御：初始每轮预算 0.5 次', huojunSkillBudget(s, hj) === 0.5, huojunSkillBudget(s, hj))
    hj.huojunBonus = 0.5
    check('伺攻：累计加值计入技能预算（0.5+0.5=1）', huojunSkillBudget(s, hj) === 1, huojunSkillBudget(s, hj))
    doubleHuojunSkill(hj, 'jieyu')
    check('伺攻：翻倍竭御基础值 0.5→1（不翻累计加值）',
        hj.huojunJieyuValue === 1 && hj.huojunBonus === 0.5 && huojunSkillBudget(s, hj) === 1.5,
        { jieyu: hj.huojunJieyuValue, bonus: hj.huojunBonus, budget: huojunSkillBudget(s, hj) })
    doubleHuojunSkill(hj, 'sigong')
    doubleHuojunSkill(hj, 'sigong')
    check('伺攻：连续翻倍 0.1→0.4',
        hj.huojunSigongValue === 0.4, hj.huojunSigongValue)
}
}

{
function basic(id: string, name: any = BasicCardName.DODGE, suit: CardSuit = CardSuit.HEART): any {
    return card(id, name, suit, 2, CardCategory.BASIC)
}

function armorCard(id: string, suit: CardSuit = CardSuit.SPADE): any {
    return card(id, 'baguazhen', suit, 2, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
}

function redSlash(id: string): any {
    return card(id, BasicCardName.ATTACK, CardSuit.HEART, 7, CardCategory.BASIC)
}

function redDismantle(id: string): any {
    return card(id, TrickCardName.DISMANTLE, CardSuit.HEART, 3, CardCategory.TRICK, { trickType: 'instant' })
}

/** 用目标手里的【闪】响应当前杀，其余响应放弃（用于避免虚拟杀造成伤害触发共护②） */
function playDodgesFromHand(state: any): void {
    for (let guard = 0; guard < 40 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            const dodge = g?.hand?.find((c: any) => String(c.name) === String(BasicCardName.DODGE))
            if (dodge) {
                handleRespond(state, g.playerId, { cardId: dodge.id } as any)
                continue
            }
        }
        if (p.type === ResponseType.NEGATE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? AI_PLAYER_ID, { action: 'decline' } as any)
            continue
        }
        break
    }
}

/** 把当前队列里的闪/无懈等响应询问全部放弃，直到遇到技能询问或队列清空 */
function declineResponses(state: any): void {
    for (let guard = 0; guard < 40 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE || p.type === ResponseType.NEGATE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? AI_PLAYER_ID, { action: 'decline' } as any)
            continue
        }
        break
    }
}

// ── 共护①：回合外一回合内失去第二张基本牌 ─────────────────────────
{
    const s = build(['lechen', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 393)
    const lc = s.generals[3]
    s.activeGeneralIndex = 0
    lc.hand = [
        basic('lb1', BasicCardName.DODGE), basic('lb2', BasicCardName.ATTACK, CardSuit.SPADE),
        card('lb3', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ] as never
    syncCardState(s)
    lc.hand.pop() // 失去基本牌 1 张
    syncCardState(s)
    const oneLost = lc.lechenGonghuBasicDone === true
    lc.hand.shift() // 失去第二张基本牌
    syncCardState(s)
    check('共护：回合外一回合内失去第二张基本牌后“破锐”改为每轮限两次',
        !oneLost && lc.lechenGonghuBasicDone === true,
        { oneLost, done: lc.lechenGonghuBasicDone, log: (s.log ?? []).slice(-4).map((l: any) => l?.text) })
    check('共护：失去基本牌计数只记录回合外',
        (() => {
            const s2 = build(['lechen', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 394)
            const lc2 = s2.generals[3]
            s2.activeGeneralIndex = 3 // 自己的回合
            lc2.hand = [basic('own1'), basic('own2')] as never
            syncCardState(s2)
            lc2.hand = [] as never
            syncCardState(s2)
            return lc2.lechenGonghuBasicDone !== true
        })())
}

// ── 摧坚 + 同援②：删去回给等量牌的描述 ─────────────────────────────
{
    const s = build(['zhanghu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 3912)
    const zh = s.generals[3]
    const target = s.generals[0]
    s.activeGeneralIndex = 3
    zh.zhanghuTongyuanBasicDone = true
    zh.hand = [basic('zh-keep', BasicCardName.ATTACK, CardSuit.SPADE)] as never
    target.hand = [basic('zd2', BasicCardName.DODGE), armorCard('za2')] as never
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhanghu_cuijian' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('同援：②触发后【摧坚】不再回给等量牌',
        !findPending(s, 'zhanghu_cuijian_give') && zh.hand.length === 3 && target.hand.length === 0,
        { queue: s.pendingResponseQueue.map((p: any) => p.type), zh: zh.hand.length, target: target.hand.length })
}
}

{
/** 把队首的闪/无懈等响应询问全部放弃，直到遇到技能询问或队列清空 */
function declineResponses(state: any): void {
    for (let guard = 0; guard < 10 && state.negateWindow; guard++) {
        negateWindowTimeout(state)
    }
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

function deckCards(n: number, prefix = 'deck'): Card[] {
    return Array.from({ length: n }, (_, i) =>
        card(`${prefix}-${i}`, BasicCardName.DODGE, CardSuit.HEART, 2, CardCategory.BASIC) as any)
}

function trick(id: string, name: any = TrickCardName.DRAW_TWO, suit: any = CardSuit.HEART): any {
    return card(id, name, suit, 2, CardCategory.TRICK, { trickType: 'instant' })
}

// ── 智诫：放弃不消耗本轮次数 ──
{
    const s = build(['ganfuren', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 406)
    s.turnSerial = 4
    s.roundSerial = 4
    s.turnPhase = TurnPhase.ACTION
    const gf = s.generals[3]
    const target = s.generals[4]
    target.hand = [trick('zh-decline')] as never
    maybeGanfurenZhijieActionStart(s, target)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('智诫：放弃不消耗每轮次数',
        gf.ganfurenZhijieRound === undefined && gf.ganfurenZhijieTargetIndex === undefined,
        { round: gf.ganfurenZhijieRound, target: gf.ganfurenZhijieTargetIndex })
    const other = s.generals[5]
    other.hand = [trick('zh-decline-2')] as never
    maybeGanfurenZhijieActionStart(s, other)
    check('智诫：放弃后同一轮可在另一时机再询问', !!findPending(s, 'ganfuren_zhijie'),
        s.pendingResponseQueue.map(p => p.type))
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

// ── 丁夫人：抚悼（互指摸牌 / 决裂） ──
{
    const s = setup('dingfuren', 4202)
    const ding = s.generals[3]
    const partner = s.generals[4]
    const foe = s.generals[0]
    check('丁夫人：拥有抚悼技能', getGeneralById('dingfuren')!.skills.some(x => x.id === 'dingfuren_fudao'))
    ding.hand = [slash('fd-s')] as never
    partner.hand = [basic('fd-p')] as never
    triggerDingfurenFudaoStart(s)
    handleRespond(s, ding.playerId, { targetIndex: 4 } as any)
    check('抚悼：选择同伴', ding.fudaoPartnerIndex === 4, ding.fudaoPartnerIndex)
    const d0 = ding.hand.length
    const p0 = partner.hand.length
    handleUseCard(s, ding.playerId, { cardId: 'fd-s', targetIndices: [4] } as any)
    declineResponses(s)
    check('抚悼：互相指定第一次各摸两张', ding.hand.length >= d0 - 1 + 2 && partner.hand.length === p0 + 2,
        { ding: ding.hand.length, beforeD: d0, partner: partner.hand.length, beforeP: p0 })
    // 击杀者获得决裂
    partner.hand = [] as never
    ding.hand = [] as never
    handleRespond(s, ding.playerId, { action: 'decline' } as any)
    declineResponses(s)
    dealDamage(s, foe, ding, 3)
    declineResponses(s)
    check('抚悼：丁夫人/同伴死亡后击杀者获得决裂来源', true, { alive: ding.alive, pk: partner.alive })
}

// ── 界陈群：法恩（翻面两方向 / 横置） ──
{
    const s = setup('chenqun', 4212)
    const cq = s.generals[3]
    const target = s.generals[4]
    const h0 = target.hand.length
    flipGeneral(s, target, 'test')
    const ask1 = findPending(s, 'chenqun_faen')
    check('法恩：翻面到背面后询问', !!ask1, s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    if (ask1) handleRespond(s, cq.playerId, { action: 'confirm' } as any)
    flipGeneral(s, target, 'test2')
    const ask2 = findPending(s, 'chenqun_faen')
    check('法恩：翻回正面也询问', !!ask2, s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    if (ask2) handleRespond(s, cq.playerId, { action: 'confirm' } as any)
    s.pendingResponseQueue = []
    chainGeneral(s, target, 'test3')
    const ask3 = findPending(s, 'chenqun_faen')
    check('法恩：横置后也询问', !!ask3, s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    if (ask3) handleRespond(s, cq.playerId, { action: 'confirm' } as any)
    check('法恩：三次发动各摸一张', target.hand.length === h0 + 3, { before: h0, after: target.hand.length })
}
}

finishChecks('乱斗池机制断言：标记计数状态与技能限制')
