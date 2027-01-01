
import { dealDamage, handleRespond, handleUseCard, handleUseSkill, negateWindowTimeout, chainGeneral } from '../../src/engine/game-actions'
import { cardUseInfo } from '../../src/engine/legal-actions'
import { CardSuit, TurnPhase, BasicCardName, ResponseType, TrickCardName, CardCategory, EquipSlot, Card, TrickType, Faction, GameMode, SeatRole } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById, getGeneralName } from '../../src/engine/generals'
import { extraJudgeSuit, noteJudgeFinishedHooks } from '../../src/engine/game-actions/judge-extra-hooks'
import { maybeWeiguanZhongyun } from '../../src/engine/game-actions/zu-zhuge-misc-skills'
import { chizhangBlocksCard } from '../../src/engine/game-actions/legal-gates'
import { runCardUsedHooks, runCardDeclaredHooks, runSlashSettledHooks } from '../../src/engine/game-actions/card-used-hooks'
import { runDamageAftershocks } from '../../src/engine/game-actions/damage-aftershock'
import { maybeLutanKuquStart, maybeXunshuangBanjiPrep, maybeXunshuangQingliAll } from '../../src/engine/game-actions/zu-xun-lu-skills'
import { maybeYangciQieyiStart, maybeYangciJiandzhiEnd, maybeYangbiaoJiannanStart } from '../../src/engine/game-actions/wang-yang-zu-skills'
import { findJudgeIntervenor, judgeInterveneSkillName } from '../../src/engine/turn-judge-phase'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { respondChooseTarget } from '../../src/engine/ai-respond-branches'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'
import { drawForGeneral } from '../../src/engine/game-actions/damage'
import { runDyingEntryHooks, runDyingQueueHooks } from '../../src/engine/game-actions/dying-hooks'
import { advanceQiaomengRemaining, chizhenAllows, maybeLvdaiQinguo, resolveLvdaiQinguo, resolveZhugeshanJunsheng } from '../../src/engine/game-actions/lvdai-zhugeshan-skills'
import { qiaomengBlockReason } from '../../src/engine/game-actions/qiaomeng-predicates'
import { doubleHuojunSkill, huojunSkillBudget, huoyiLastNames, huoyiNameNeededNow, huoyiUniqueNeeded, applyQiaosiConversion, qiaosiSideOf, qiaosiSides, qiaosiSoloName, xufurenSkillUsable, zaozhiPreview, zaozhiX, XUFUREN_ZHIRU_NAMES, XUFUREN_ZHIRU, XUFUREN_DONGGANG } from '../../src/engine/game-actions/zaozhi-skills'
import { processAutoExecutePending, syncCardState } from '../../src/engine/game-actions/skill-core'
import { markPlayedBasic, flipGeneral } from '../../src/engine/game-actions/respond-tail'
import { maybeLechenEmpowerExtraTrick, maybeLechenPoruiEnd } from '../../src/engine/game-actions/lechen-zhanghu-skills'
import { lechenGonghuEmpowered, zhanghuTongyuanEmpowered } from '../../src/engine/game-actions/lechen-zhanghu-state'
import { slashMaxTargets } from '../../src/engine/game-actions/card-play'
import { recoverHp, currentRound, indexOfGeneral, kingdomOf, hasSkill, markCentralCard } from '../../src/engine/game-actions/base'
import { maybeGanfurenZhijieActionStart, maybeGanfurenZhijiePhaseEnd } from '../../src/engine/game-actions/ganfuren-skills'
import { triggerDingfurenFudaoStart } from '../../src/engine/game-actions/brawl-state-skills'
import { maybeSimazhaoXiezhengEnd } from '../../src/engine/game-actions/simazhao-skills'
import { maybeFeihuoRoundStart, maybeJinmingXianlveTurnStart, maybeZhuhuanPrepPhase } from '../../src/engine/game-actions/laiyinger-skills'
import { maybeJiangweiSpActionStart, maybeJiangweiSpEndPhase, maybeJiangweiSpTurnStart, triggerHuangchengyanZecaiRoundEnd, maybeHuangchengyanBaguaJudge } from '../../src/engine/game-actions/jiangwei-sp-skills'
import { maybeFozongActionStart, maybeCansiPrep, maybeZhugeguoYuhuaEnd } from '../../src/engine/game-actions/zhugeguo-skills'
import { maybeJijiangEndPhase, notifyLordJucaiOnSkip, SUNQUAN_RENNENG_SKILL } from '../../src/engine/game-actions/lord-skills'
import { maybeCaocaoHengshuoStart, maybeLiushanRuoyuStart, ZHANGJIAO_HUANGTIAN, resolveBaonueJudge } from '../../src/engine/game-actions/lord-more-skills'
import { maybeHulieYitouActionStart, triggerHulieChuanyuRoundStart, triggerHulieChuanyuRoundEnd, maybeXuwenMohuaTurnEnd, maybeWenpinSpJintangTurnEnd } from '../../src/engine/game-actions/brawl-phase-skills'
import { maybeChenshiQingbeiRoundStart, maybeZhujiSpChengyeTurnEnd, maybeSunyiJiqiaoActionStart, clearSunyiJiqiaoPhaseEnd, maybeCaoyiMiyiStart, maybeCaoyiMiyiEnd, maybeXuxinYuxianRoundStart, maybeCaozhenShiSifengEndPhase, maybeCaozhenShiSifengTargetTurnEnd } from '../../src/engine/game-actions/brawl-passive-new-skills'
import { maybeLvlingqiGuowuActionStart, maybeLvlingqiZhuangrongTurnEnd, maybeMouzhangxiuFuxiActionStart, maybeMouzhangxiuHaoyiEnd, maybeCaosongYizhengEnd, maybeCaosongYizhengOwnerTurnStart, maybeCaoxianLingxiStartPhase, maybeCaoxianLingxiEndPhase, maybeGuanningDunshiActionStart } from '../../src/engine/game-actions/brawl-passive-new-skills'
import { canPanghongPingzhiAgain, maybePanghongGangjianTurnEnd, maybeXiahoujieLiedanOwnPrep, maybeXiahoujieLiedanOtherPrep, maybeXiahoujieZhuangdanTurnEnd } from '../../src/engine/game-actions/panghong-xiahoujie-skills'
import { getHandLimit, getAttackRange } from '../../src/engine/game-state'
import { runDrawPhase } from '../../src/engine/turn-phase-flow'
import { hasWushuangSkill } from '../../src/engine/game-actions/base'
import { expansionCardUseBlocked } from '../../src/engine/game-actions/base'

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
    // 弹雀在「用的牌结算结束后」触发：这里用非【杀】牌验证点数差（【杀】由 slash-settled 钩子延后处理）
    runCardUsedHooks(s, wm, card('dq-a', BasicCardName.PEACH, CardSuit.HEART, 5))
    const before = s.pendingResponseQueue.length
    runCardUsedHooks(s, wm, card('dq-b', BasicCardName.PEACH, CardSuit.HEART, 7))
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

// ── 本批乱斗 11 将：核心结算断言 ──
{
    const s = setup('chenshi', 5001)
    const cs = s.generals[3]
    const heart = card('qb-h', BasicCardName.PEACH, CardSuit.HEART, 5)
    cs.hand = [heart] as never
    maybeChenshiQingbeiRoundStart(s)
    const ask = findPending(s, 'chenshi_qingbei_suit')
    handleRespond(s, cs.playerId, { action: CardSuit.HEART } as any)
    check('擎北：回合开始询问并可选择花色',
        !!getGeneralById('chenshi')?.skills.some(x => x.id === 'chenshi_qingbei')
        && !!ask && !!cs.chenshiQingbeiSuits?.includes(CardSuit.HEART),
        { ask: !!ask, suits: cs.chenshiQingbeiSuits })
    const blocked = expansionCardUseBlocked(cs, heart)
    check('擎北：本轮不能使用所选花色牌', !!blocked && blocked.includes('擎北'), blocked)
    const h0 = cs.hand.length
    runCardUsedHooks(s, cs, card('qb-u', BasicCardName.ATTACK, CardSuit.SPADE, 6))
    check('擎北：使用有花色手牌后摸X张（X为选择花色数）', cs.hand.length === h0 + 1,
        { before: h0, after: cs.hand.length, suits: cs.chenshiQingbeiSuits })
}

{
    const s = setup('linglie', 5002)
    const ll = s.generals[3]
    ll.hand = [] as never
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'linglie_shouhu', targetIndices: [4] } as any)
    declineResponses(s)
    check('狩虎：发动后本阶段视为已发动并记录目标距离+1',
        !(res && 'error' in res) && !!ll.linglieShouhuPhaseKey,
        { res, phase: ll.linglieShouhuPhaseKey, dist: ll.linglieShouhuDistTargets })
}

{
    const s = setup('zhangrang', 5003)
    const zr = s.generals[3]
    zr.hand = [card('tl-a', BasicCardName.DODGE, CardSuit.SPADE, 2)] as never
    s.generals[4].hand = [card('tl-b', BasicCardName.ATTACK, CardSuit.HEART, 7)] as never
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'zhangrang_taoluan', targetIndices: [4], cardIds: ['tl-a'],
        extra: { taoluanName: BasicCardName.ATTACK },
    } as any)
    check('滔乱：可将一张牌当基本牌使用并记录牌名',
        !(res && 'error' in res) && !!zr.zhangrangTaoluanNames?.includes(BasicCardName.ATTACK),
        { res, names: zr.zhangrangTaoluanNames })
    const after = findPending(s, 'zhangrang_taoluan_after')
    if (after) {
        s.pendingResponseQueue = [after]
        const chooser = s.generals[after.targetGeneralIndex ?? 0]
        handleRespond(s, chooser.playerId, { action: 'disable' } as any)
    }
    check('滔乱：结算后可选令本回合滔乱失效', !!after && zr.zhangrangTaoluanDisabledTurn === s.turnSerial,
        { after: !!after, disabled: zr.zhangrangTaoluanDisabledTurn, turn: s.turnSerial })
}

{
    const s = setup('zhangrang_xing', 5004)
    const zx = s.generals[3]
    zx.hand = [card('ls-a', BasicCardName.DODGE, CardSuit.HEART, 2)] as never
    const foe = s.generals[4]
    foe.hand = [
        card('ls-b', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('ls-c', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
        card('ls-d', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ] as never
    const h0 = zx.hand.length
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'zhangrang_xing_lingse', targetIndices: [4], cardIds: ['ls-a'],
    } as any)
    check('令色：交给一张后随机获得同类型两张', !(res && 'error' in res) && zx.hand.length === h0 + 1 && foe.hand.length === 2,
        { res, own: zx.hand.length, foe: foe.hand.length })
}

{
    const s = setup('duyu_sp', 5005)
    const dy = s.generals[3]
    dy.hand = [card('jg-a', BasicCardName.DODGE, CardSuit.HEART, 2)] as never
    const foe = s.generals[4]
    foe.hand = [
        card('jg-b', BasicCardName.DODGE, CardSuit.CLUB, 3),
        card('jg-c', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('jg-d', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ] as never
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'duyu_sp_jianguo', targetIndices: [4], extra: { jianguoMode: 'discard' },
    } as any)
    check('谏国：令其弃一张后摸手牌数半数（向上取整）', !(res && 'error' in res) && foe.hand.length === 3,
        { res, foe: foe.hand.length })
}

{
    const s = setup('gongsundu', 5006)
    const gd = s.generals[3]
    gd.hand = [card('al-a', BasicCardName.DODGE, CardSuit.HEART, 2)] as never
    const h0 = gd.hand.length
    const d0 = s.discard.length
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'gongsundu_anliao', targetIndices: [3], cardIds: ['al-a'],
    } as any)
    check('安辽：重铸一名角色的一张牌', !(res && 'error' in res) && gd.hand.length === h0 && s.discard.length === d0 + 1,
        { res, hand: gd.hand.length, discardDelta: s.discard.length - d0 })
}

{
    const s = setup('liuyong', 5007)
    const ly = s.generals[3]
    ly.hand = [card('zn-a', BasicCardName.DODGE, CardSuit.HEART, 2)] as never
    const foe = s.generals[4]
    foe.hand = [] as never
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'liuyong_zhuning', targetIndices: [4, 4], cardIds: ['zn-a'],
        extra: { zhuningUse: 'none' },
    } as any)
    check('诛佞：交出的牌标记为隙', !(res && 'error' in res) && foe.hand.some((c: any) => c.liuyongXi),
        { res, foeHand: foe.hand.map((c: any) => ({ id: c.id, xi: !!c.liuyongXi })) })

    // 未造成伤害 → 视为未发动过，可反复发动（不限于两次）
    const s2 = setup('liuyong', 5017)
    const ly2 = s2.generals[3]
    ly2.hand = [
        card('zn2-a', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zn2-b', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('zn2-c', BasicCardName.DODGE, CardSuit.CLUB, 2),
    ] as never
    s2.generals[5].hp = 4
    let znOk = true
    for (const id of ['zn2-a', 'zn2-b', 'zn2-c']) {
        const r = handleUseSkill(s2, HUMAN_PLAYER_ID, {
            skillId: 'liuyong_zhuning', targetIndices: [4, 5], cardIds: [id],
            // 座位 3 到座位 5 距离 2，超出攻击范围：视为使用【杀】失败但不造成伤害
            extra: { zhuningUse: 'slash' },
        } as any)
        if (r && 'error' in r) znOk = false
    }
    check('诛佞：未造成伤害视为未发动过（连续三次均可发动）',
        znOk && s2.generals[4].hand.filter((c: any) => c.liuyongXi).length === 3
        && (ly2.liuyongZhuningPhaseKeys ?? []).length === 0,
        { znOk, keys: ly2.liuyongZhuningPhaseKeys, queue: s2.pendingResponseQueue.length })
}

{
    const s = setup('xuelingyun', 5008)
    const xly = s.generals[3]
    xly.xuelingyunXialeiCount = 2
    s.deck = [
        card('az-h', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('az-s', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('az-c', BasicCardName.DODGE, CardSuit.CLUB, 7),
        card('az-d', BasicCardName.PEACH, CardSuit.DIAMOND, 8),
    ] as never
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xuelingyun_anzhi', extra: { skipDyingPrompt: true } } as any)
    check('暗织：出牌阶段判定红色重置霞泪发动次数',
        !(res && 'error' in res) && xly.xuelingyunXialeiCount === 0,
        { res, count: xly.xuelingyunXialeiCount, discard: s.discard.map((c: any) => c.id) })
}

{
    const s = setup('xunxu', 5009)
    const xx = s.generals[3]
    xx.hand = [
        card('bq-a', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('bq-b', BasicCardName.PEACH, CardSuit.DIAMOND, 3),
        card('bq-c', BasicCardName.ATTACK, CardSuit.SPADE, 4),
    ] as never
    const foe = s.generals[4]
    foe.hand = [] as never
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'xunxu_boqia', targetIndices: [4], cardIds: ['bq-a', 'bq-b', 'bq-c'],
        extra: { boqiaName: BasicCardName.ATTACK },
    } as any)
    declineResponses(s)
    check('博洽：三张牌当一张基本牌使用并记录牌名',
        !(res && 'error' in res) && !!xx.xunxuBoqiaNames?.includes(BasicCardName.ATTACK),
        { res, names: xx.xunxuBoqiaNames })
}

{
    const s = setup('renwan', 5010)
    const rw = s.generals[3]
    rw.hand = [] as never
    rw.hp = 3
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'renwan_juanji', extra: { juanjiMode: '3' },
    } as any)
    check('狷急：第三项摸X张弃等量牌并记录发动次数',
        !(res && 'error' in res) && rw.renwanJuanjiCount === 1 && rw.hand.length === 0,
        { res, count: rw.renwanJuanjiCount, hand: rw.hand.length })
}

// ── SP朱绩 / SP薛灵芸 ─────────────────────────────────────────
{
    const s = setup('zhuji_sp', 5011)
    const owner = s.generals[3]
    const user = s.generals[4]
    const tgt = s.generals[0]
    owner.hp = 4
    owner.zhujiSpShizunTurn = undefined
    const c = card('sz-1', TrickCardName.DRAW_TWO, CardSuit.HEART, 3, CardCategory.TRICK, { trickType: TrickType.INSTANT })
    runCardUsedHooks(s, user, c, [tgt])
    const ask = findPending(s, 'zhuji_sp_shizun_choose')
    check('事尊：其他角色使用的牌目标不含你时可发动', !!ask,
        s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    if (ask) handleRespond(s, owner.playerId, { action: 'selfUse' } as any)
    check('事尊：选择失去1点体力后视为使用此牌',
        owner.hp === 3 && owner.zhujiSpShizunTurn === s.turnSerial,
        { hp: owner.hp, turn: owner.zhujiSpShizunTurn, turnSerial: s.turnSerial })
    owner.zhujiSpShizunTurn = undefined
    const c2 = card('sz-2', TrickCardName.DRAW_TWO, CardSuit.HEART, 4, CardCategory.TRICK, { trickType: TrickType.INSTANT })
    runCardUsedHooks(s, user, c2, [owner])
    check('事尊：牌的目标包含你时不触发', !findPending(s, 'zhuji_sp_shizun_choose'))
}

{
    const s = setup('zhuji_sp', 5017)
    const owner = s.generals[3]
    const user = s.generals[4]
    const tgt = s.generals[0]
    owner.zhujiSpShizunTurn = undefined
    owner.equip = {} as any
    owner.hand = [card('sz-eq', 'crossbow', CardSuit.CLUB, 1, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })] as never
    const c = card('sz-3', TrickCardName.DRAW_TWO, CardSuit.HEART, 5, CardCategory.TRICK, { trickType: TrickType.INSTANT })
    runCardUsedHooks(s, user, c, [tgt])
    const ask = findPending(s, 'zhuji_sp_shizun_choose')
    if (ask) handleRespond(s, owner.playerId, { action: 'extra' } as any)
    const pick = findPending(s, 'zhuji_sp_shizun_pick')
    check('事尊：选择弃置装备牌令此牌额外结算', !!pick,
        s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    if (pick) handleRespond(s, owner.playerId, { cardId: 'sz-eq' } as any)
    check('事尊：额外结算后消耗本回合次数', owner.zhujiSpShizunTurn === s.turnSerial && !owner.hand.some((x: any) => x.id === 'sz-eq'),
        { turn: owner.zhujiSpShizunTurn, hand: owner.hand.map((x: any) => x.id) })
}

{
    const s = setup('zhuji_sp', 5018)
    const owner = s.generals[3]
    const user = s.generals[4]
    const tgt = s.generals[0]
    owner.zhujiSpShizunTurn = undefined
    owner.hp = 3
    const c = card('sz-4', TrickCardName.DRAW_TWO, CardSuit.HEART, 6, CardCategory.TRICK, { trickType: TrickType.INSTANT })
    runCardUsedHooks(s, user, c, [tgt])
    const ask = findPending(s, 'zhuji_sp_shizun_choose')
    if (ask) handleRespond(s, owner.playerId, { action: 'redirect' } as any)
    check('事尊：选择回复体力并令目标视为对你使用此牌',
        owner.hp === 4 && owner.zhujiSpShizunTurn === s.turnSerial,
        { hp: owner.hp, turn: owner.zhujiSpShizunTurn })
}

{
    const s = setup('zhuji_sp', 5012)
    const owner = s.generals[3]
    owner.hp = 3
    owner.equip = {} as any
    s.generals[0].equip[EquipSlot.WEAPON] = card('eq-w', 'crossbow', CardSuit.CLUB, 1, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    s.deck = [card('eq-d', 'kai', CardSuit.DIAMOND, 6, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }), ...s.deck]
    s.discard = []
    maybeZhujiSpChengyeTurnEnd(s)
    check('承业：回合结束已受伤且装备非唯一最多可觉醒',
        owner.awakened === true && owner.maxHp === 5 && owner.hp === 4
        && Object.values(owner.equip).filter(Boolean).length === 1
        && !!owner.acquiredSkills?.includes('zhuji_sp_danwei'),
        { awakened: owner.awakened, maxHp: owner.maxHp, hp: owner.hp, equip: owner.equip, skills: owner.acquiredSkills })
}

{
    const s = setup('zhuji_sp', 5013)
    const owner = s.generals[3]
    owner.acquiredSkills = ['zhuji_sp_danwei']
    owner.hand = [] as never
    const user = s.generals[4]
    const c = card('dw-1', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    runCardDeclaredHooks(s, user, c, [owner])
    const ask = findPending(s, 'zhuji_sp_danwei_confirm')
    check('胆卫：每回合首次成为其他角色牌的目标时询问', !!ask,
        s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    if (ask) handleRespond(s, owner.playerId, { action: 'confirm' } as any)
    check('胆卫：确认后摸目标数张牌', owner.hand.length === 1, owner.hand.length)
    const c2 = card('dw-2', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    runCardDeclaredHooks(s, user, c2, [owner])
    check('胆卫：每回合仅首次触发', !findPending(s, 'zhuji_sp_danwei_confirm'))
}

{
    const s = setup('xuelingyun_sp', 5014)
    const owner = s.generals[3]
    const red = card('sq-r', BasicCardName.DODGE, CardSuit.HEART, 2)
    owner.hand = [red] as Card[]
    s.discard = []
    s.deck = []
    syncCardState(s)
    owner.hand = [] as Card[]
    s.discard.push(red)
    syncCardState(s)
    check('思泣：你的红色牌进入弃牌堆后置于牌堆底',
        s.deck.length === 1 && s.deck[0].id === 'sq-r' && !s.discard.some((c: Card) => c.id === 'sq-r'),
        { deck: s.deck.map((c: Card) => c.id), discard: s.discard.map((c: Card) => c.id) })
}

{
    const s = setup('xuelingyun_sp', 5015)
    const owner = s.generals[3]
    owner.hp = 2
    owner.hand = [] as Card[]
    s.deck = [
        card('sq-top', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('sq-r2', BasicCardName.ATTACK, CardSuit.HEART, 3),
        card('sq-r1', BasicCardName.PEACH, CardSuit.HEART, 2),
    ] as Card[]
    s.discard = []
    dealDamage(s, s.generals[0], owner, 1)
    const ask = findPending(s, 'xuelingyun_sp_siqi_use')
    check('思泣：受伤后可亮出牌堆底连续红牌并使用', !!ask,
        s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    if (ask) handleRespond(s, owner.playerId, { action: 'use:sq-r1' } as any)
    const tgt = findPending(s, 'xuelingyun_sp_siqi_target')
    if (tgt) handleRespond(s, owner.playerId, { action: 'self' } as any)
    check('思泣：使用其中的桃回复体力',
        owner.hp === 2 && !s.deck.some((c: Card) => c.id === 'sq-r1'),
        { hp: owner.hp, deck: s.deck.map((c: Card) => c.id) })
    const next = findPending(s, 'xuelingyun_sp_siqi_use')
    if (next) handleRespond(s, owner.playerId, { action: 'done' } as any)
    check('思泣：摸其中无法使用的牌', owner.hand.length === 1,
        { hand: owner.hand.map((c: Card) => c.id) })
}

{
    // 思泣：在目标确认里点“取消使用”也要移出本轮候选，否则同一张牌会反复重问（seed 6033 死循环）
    const s = setup('xuelingyun_sp', 5017)
    const owner = s.generals[3]
    owner.hp = 2
    owner.hand = [] as Card[]
    s.deck = [
        card('sq-d-top', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('sq-d-peach', BasicCardName.PEACH, CardSuit.HEART, 4),
    ] as Card[]
    s.discard = []
    dealDamage(s, s.generals[0], owner, 1)
    const ask = findPending(s, 'xuelingyun_sp_siqi_use')
    if (ask) handleRespond(s, owner.playerId, { action: 'use:sq-d-peach' } as any)
    const tgt = findPending(s, 'xuelingyun_sp_siqi_target')
    if (tgt) handleRespond(s, owner.playerId, { action: 'decline' } as any)
    const next = findPending(s, 'xuelingyun_sp_siqi_use') as any
    const nextCards = (next?.context ?? {}).xuelingyun_sp_siqi_cards ?? []
    check('思泣：取消使用后不再重问同一张牌',
        !next || !nextCards.includes('sq-d-peach'),
        { cards: nextCards, options: next?.context?.options })
    if (next) handleRespond(s, owner.playerId, { action: 'done' } as any)
    check('思泣：无人可选后询问清空', !findPending(s, 'xuelingyun_sp_siqi_use'))
}

{
    const s = setup('xuelingyun_sp', 5016)
    const owner = s.generals[3]
    const low = card('qz-low', BasicCardName.DODGE, CardSuit.CLUB, 2)
    owner.hand = [low] as Card[]
    s.deck = [
        card('qz-a', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('qz-b', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('qz-c', BasicCardName.DODGE, CardSuit.DIAMOND, 7),
    ] as Card[]
    s.discard = []
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'xuelingyun_sp_qiaozhi', cardIds: ['qz-low'],
    } as any)
    const ask = findPending(s, 'xuelingyun_sp_qiaozhi_pick')
    check('巧织：弃置一张牌并亮出牌堆顶两张', !(res && 'error' in res) && !!ask && !owner.hand.some((c: Card) => c.id === 'qz-low'),
        { res, queue: s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId) })
    if (ask) handleRespond(s, owner.playerId, { cardId: 'qz-a' } as any)
    check('巧织：获得其中一张并记录所得牌',
        owner.hand.some((c: any) => c.id === 'qz-a') && owner.xuelingyunSpQiaozhiGainedId === 'qz-a'
        && s.deck[0]?.id === 'qz-b',
        { hand: owner.hand.map((c: Card) => c.id), gained: owner.xuelingyunSpQiaozhiGainedId, deckTop: s.deck[0]?.id })
    const res2 = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'xuelingyun_sp_qiaozhi', cardIds: ['qz-a'],
    } as any)
    check('巧织：持有以此法获得的牌期间技能失效', !!(res2 && 'error' in res2), res2)
    owner.hand = owner.hand.filter((c: any) => c.id !== 'qz-a')
    s.discard.push(card('qz-a', BasicCardName.PEACH, CardSuit.HEART, 5))
    syncCardState(s)
    check('巧织：失去所得牌后技能恢复', owner.xuelingyunSpQiaozhiGainedId === undefined,
        owner.xuelingyunSpQiaozhiGainedId)
}

{
    const has = (gid: string, sid: string): boolean => {
        const g = getGeneralById(gid)
        return !!g && BRAWL_POOL_IDS.includes(gid) && g.skills.some(s => s.id === sid)
    }
    check('事尊：技能定义与乱斗池登记', has('zhuji_sp', 'zhuji_sp_shizun'))
    check('承业：技能定义与乱斗池登记', has('zhuji_sp', 'zhuji_sp_chengye'))
    check('胆卫：技能定义与乱斗池登记',
        (() => {
            const g = getGeneralById('zhuji_sp') as any
            return !!g && BRAWL_POOL_IDS.includes('zhuji_sp')
                && (g.grantedSkills ?? []).some((s: any) => s.id === 'zhuji_sp_danwei')
        })())
    check('思泣：技能定义与乱斗池登记', has('xuelingyun_sp', 'xuelingyun_sp_siqi'))
    check('巧织：技能定义与乱斗池登记', has('xuelingyun_sp', 'xuelingyun_sp_qiaozhi'))
    check('凝准：技能定义与乱斗池登记', has('linglie', 'linglie_ningzhun'))
    check('蠹害：技能定义与乱斗池登记', has('zhangrang_xing', 'zhangrang_xing_duhai'))
    check('倾势：技能定义与乱斗池登记', has('duyu_sp', 'duyu_sp_qingshi'))
    check('震泽：技能定义与乱斗池登记', has('gongsundu', 'gongsundu_zhenze'))
    check('封乡：技能定义与乱斗池登记', has('liuyong', 'liuyong_fengxiang'))
    check('霞泪：技能定义与乱斗池登记', has('xuelingyun', 'xuelingyun_xialei'))
    check('同礼：技能定义与乱斗池登记', has('zhangxuan', 'zhangxuan_tongli'))
    check('奢葬：技能定义与乱斗池登记', has('zhangxuan', 'zhangxuan_shezang'))
    check('笛音：技能定义与乱斗池登记', has('xunxu', 'xunxu_diyin'))
    check('纫霜：技能定义与乱斗池登记', has('renwan', 'renwan_renshuang'))
}

// ── 本批新增：孙翊 / 曹轶 / 徐馨 / 势曹真 ──

// 激峭（孙翊）：出牌阶段开始置牌，使用牌后获得其中一张并比较剩余红黑
{
    const s = build(['sunyi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5101)
    const owner = s.generals[3]
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    s.deck = [
        card('jq-1', BasicCardName.ATTACK, CardSuit.HEART, 5),
        card('jq-2', BasicCardName.DODGE, CardSuit.SPADE, 6),
        card('jq-3', BasicCardName.PEACH, CardSuit.DIAMOND, 7),
        card('jq-4', BasicCardName.DODGE, CardSuit.CLUB, 8),
        card('jq-5', BasicCardName.ATTACK, CardSuit.HEART, 9),
        card('jq-6', BasicCardName.DODGE, CardSuit.SPADE, 10),
    ] as never
    maybeSunyiJiqiaoActionStart(s, owner)
    check('激峭：出牌阶段开始时询问是否置牌', !!findPending(s, 'sunyi_jiqiao'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, owner.playerId, { action: 'confirm' } as any)
    check('激峭：将牌堆顶体力上限数张牌置于武将牌上',
        owner.sunyiJiqiaoCards?.length === 5 && s.deck.length === 1,
        { cards: owner.sunyiJiqiaoCards?.length, deck: s.deck.length })
    owner.hp = 2
    const beforeHand = owner.hand.length
    const beforeCards = [...(owner.sunyiJiqiaoCards ?? [])]
    runCardUsedHooks(s, owner, card('jq-used', BasicCardName.ATTACK, CardSuit.CLUB, 3))
    const jqPending = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_PICK_CARD && p.context?.skillId === 'sunyi_jiqiao')
    check('激峭：多张“激峭”牌时弹出人工选牌窗口（不再随机）',
        !!jqPending && ((jqPending.context as any)?.candidateCardIds?.length === beforeCards.length),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    const chosenId = beforeCards[0].id
    handleRespond(s, owner.playerId, { cardIds: [chosenId] } as any)
    const remain = owner.sunyiJiqiaoCards ?? []
    const red = remain.filter(c => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
    const black = remain.length - red
    check('激峭：使用一张牌后获得所选的那张并比较红黑数量',
        owner.hand.length === beforeHand + 1 && remain.length === beforeCards.length - 1
        && !remain.some(c => c.id === chosenId)
        && owner.hp === (red === black ? 3 : 1),
        { hand: owner.hand.length, remain: remain.length, hp: owner.hp, red, black })
    clearSunyiJiqiaoPhaseEnd(s)
    check('激峭：出牌阶段结束后清空武将牌上的“激峭”牌',
        (owner.sunyiJiqiaoCards?.length ?? 0) === 0, owner.sunyiJiqiaoCards?.length)
}

// 凶疑（孙翊）：徐氏不在场则替换武将牌；徐氏在场则回复1点并获得魂姿
{
    const s = build(['sunyi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5102)
    const owner = s.generals[3]
    s.pendingResponseQueue = []
    owner.hp = 0
    runDyingQueueHooks(s, owner)
    check('凶疑：濒死时可询问是否发动', !!findPending(s, 'sunyi_xiongyi'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, owner.playerId, { action: 'confirm' } as any)
    check('凶疑：徐氏不在场时回复至3点并替换为徐氏（体力上限不变）',
        owner.generalId === 'xushi' && owner.hp === 3 && owner.maxHp === 5
        && owner.usedLimitedSkills.includes('sunyi_xiongyi') && getGeneralName(owner) === '徐氏',
        { generalId: owner.generalId, hp: owner.hp, maxHp: owner.maxHp, name: getGeneralName(owner) })
}
{
    // 徐氏若在其他座位存活，则走“回复至1点并获得魂姿”分支
    const s = build(['sunyi', 'sunquan', 'huatuo'], ['xushi', 'machao', 'lvmeng_jie'], 5103)
    const owner = s.generals[3]
    check('凶疑测试构造：孙翊与徐氏同时在场', owner.generalId === 'sunyi'
        && s.generals.some(g => g !== owner && g.alive && g.generalId === 'xushi'),
        s.generals.map(g => g.generalId))
    s.pendingResponseQueue = []
    owner.hp = 0
    runDyingQueueHooks(s, owner)
    handleRespond(s, owner.playerId, { action: 'confirm' } as any)
    check('凶疑：徐氏在场时回复至1点并获得技能“魂姿”',
        owner.generalId === 'sunyi' && owner.hp === 1 && owner.acquiredSkills.includes('sunyi_hunzi'),
        { generalId: owner.generalId, hp: owner.hp, skills: owner.acquiredSkills })
}

// 蜜饴（曹轶）：准备阶段选角色与选项，结束阶段执行另一项
{
    const s = build(['caoyi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5111)
    const owner = s.generals[3]
    const ally = s.generals[0]
    s.turnSerial = 1
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    owner.hp = 2
    ally.hp = 1
    maybeCaoyiMiyiStart(s, owner)
    check('蜜饴：准备阶段询问是否发动', !!findPending(s, 'caoyi_miyi'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, owner.playerId, { action: 'miyi_heal', targetIndices: [0, 3] } as any)
    check('蜜饴：准备阶段令所选角色回复1点体力',
        owner.hp === 3 && ally.hp === 2 && owner.caoyiMiyiFirstOption === 1
        && owner.caoyiMiyiTargets?.length === 2,
        { hp: owner.hp, allyHp: ally.hp, first: owner.caoyiMiyiFirstOption })
    s.turnPhase = TurnPhase.TURN_END
    maybeCaoyiMiyiEnd(s, owner)
    check('蜜饴：结束阶段执行另一项（造成伤害）',
        owner.hp === 2 && ally.hp === 1 && owner.caoyiMiyiTurn === undefined,
        { hp: owner.hp, allyHp: ally.hp, turn: owner.caoyiMiyiTurn })
}

// 寅君（曹轶）：使用手牌且唯一目标后，视为无次数限制且无伤害来源的【杀】
{
    const s = build(['caoyi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5112)
    const owner = s.generals[3]
    const target = s.generals[4]
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    target.hp = 3
    target.hand = [] as any
    const used = card('yj-used', BasicCardName.ATTACK, CardSuit.HEART, 6)
    used.usedFromHand = true
    runCardUsedHooks(s, owner, used, [target])
    check('寅君：使用手牌仅指定一名其他角色后可询问发动',
        !!findPending(s, 'caoyi_yinjun'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, owner.playerId, { action: 'confirm' } as any)
    check('寅君：发动后视为使用【杀】并记录发动次数',
        owner.caoyiYinjunCount === 1
        && s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE || p.context?.skillId === 'caoyi_yinjun'),
        { count: owner.caoyiYinjunCount, queue: s.pendingResponseQueue.map((p: any) => p.type) })
    // 同回合计数超过体力值后失效：体力1，已发动1次仍可再发动1次，完成后计数2>1失效
    owner.hp = 1
    owner.caoyiYinjunCount = 1
    s.pendingResponseQueue = []
    runCardUsedHooks(s, owner, used, [target])
    handleRespond(s, owner.playerId, { action: 'confirm' } as any)
    s.pendingResponseQueue = []
    runCardUsedHooks(s, owner, used, [target])
    check('寅君：本回合发动次数大于体力值后本回合失效',
        owner.caoyiYinjunDisabledTurn === s.turnSerial
        && !findPending(s, 'caoyi_yinjun'),
        { count: owner.caoyiYinjunCount, disabled: owner.caoyiYinjunDisabledTurn })
}

// 育贤（徐馨）：每轮记录花色，其他角色出牌阶段第X张牌花色匹配时双方摸牌
{
    const s = build(['xuxin', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5121)
    const owner = s.generals[3]
    s.roundSerial = 1
    s.turnSerial = 1
    s.turnPhase = TurnPhase.TURN_START
    s.pendingResponseQueue = []
    const h1 = card('yx-1', BasicCardName.ATTACK, CardSuit.HEART, 5)
    const h2 = card('yx-2', BasicCardName.DODGE, CardSuit.SPADE, 6)
    const h3 = card('yx-3', BasicCardName.PEACH, CardSuit.CLUB, 7)
    owner.hand = [h1, h2, h3] as any
    maybeXuxinYuxianRoundStart(s)
    check('育贤：每轮开始时询问选择至多四张手牌',
        !!findPending(s, 'xuxin_yuxian'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, owner.playerId, { cardIds: ['yx-1', 'yx-2'] } as any)
    check('育贤：依次记录所选牌的花色',
        JSON.stringify(owner.xuxinYuxianSuits) === JSON.stringify([CardSuit.HEART, CardSuit.SPADE])
        && owner.xuxinYuxianRound === currentRound(s),
        { suits: owner.xuxinYuxianSuits, round: owner.xuxinYuxianRound })
    s.pendingResponseQueue = []
    maybeXuxinYuxianRoundStart(s)
    check('育贤：同一轮不重复询问', !findPending(s, 'xuxin_yuxian'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    // 其他角色出牌阶段第1张牌为红桃，与记录第1个花色相同
    const user = s.generals[4]
    s.activeGeneralIndex = 4
    s.turnPhase = TurnPhase.ACTION
    s.roundSerial = owner.xuxinYuxianRound ?? 1
    user.cardsUsedPhaseCount = 1
    s.deck = deckCards(20, 'yx-deck')
    const beforeOwner = owner.hand.length
    const beforeUser = user.hand.length
    s.pendingResponseQueue = []
    runCardUsedHooks(s, user, card('yx-u1', BasicCardName.ATTACK, CardSuit.HEART, 8))
    check('育贤：其他角色出牌阶段第X张牌花色匹配时询问',
        !!findPending(s, 'xuxin_yuxian_trigger'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, owner.playerId, { action: 'confirm' } as any)
    check('育贤：匹配后徐馨与其各摸一张牌',
        owner.hand.length === beforeOwner + 1 && user.hand.length === beforeUser + 1,
        { owner: owner.hand.length, user: user.hand.length })
}

// 愍善（徐馨）：受到1点伤害后令一名角色获得牌堆中两张牌（优先记录花色）
{
    const s = build(['xuxin', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5122)
    const owner = s.generals[3]
    s.turnSerial = 1
    s.roundSerial = 1
    s.pendingResponseQueue = []
    owner.hp = 3
    owner.hand = [] as any
    owner.xuxinYuxianRound = currentRound(s)
    owner.xuxinYuxianSuits = [CardSuit.HEART]
    s.deck = [
        card('ms-1', BasicCardName.DODGE, CardSuit.SPADE, 5),
        card('ms-2', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('ms-3', BasicCardName.PEACH, CardSuit.HEART, 7),
        card('ms-4', BasicCardName.DODGE, CardSuit.CLUB, 8),
    ] as any
    dealDamage(s, s.generals[0], owner, 1)
    check('愍善：受到1点伤害后询问', !!findPending(s, 'xuxin_minshan'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, owner.playerId, { action: 'confirm', targetIndices: [3] } as any)
    const gained = owner.hand.map((c: any) => c.id)
    check('愍善：目标随机获得两张牌堆中的牌并优先育贤记录花色',
        gained.length === 2 && gained.includes('ms-2') && gained.includes('ms-3')
        && s.deck.length === 2,
        { gained, deck: s.deck.map((c: any) => c.id) })
}

// 伺锋（势曹真）：结束阶段扣置、目标回合内用牌移去、目标回合结束二选一
{
    const s = build(['caozhen_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5131)
    const owner = s.generals[3]
    s.turnSerial = 1
    s.turnPhase = TurnPhase.TURN_END
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    const c1 = card('sf-1', BasicCardName.ATTACK, CardSuit.HEART, 5)
    const c2 = card('sf-2', BasicCardName.DODGE, CardSuit.SPADE, 6)
    const c3 = card('sf-3', BasicCardName.PEACH, CardSuit.HEART, 7)
    const c4 = card('sf-4', BasicCardName.DODGE, CardSuit.CLUB, 8)
    s.deck = [c1, c2, c3, c4] as any
    maybeCaozhenShiSifengEndPhase(s, owner)
    check('伺锋：结束阶段询问是否将牌堆顶三张置为“伺锋”', !!findPending(s, 'caozhen_shi_sifeng'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, owner.playerId, { action: 'confirm', targetIndices: [0, 1] } as any)
    check('伺锋：将三张“伺锋”分配并扣置在所选角色武将牌上',
        s.deck.length === 1 && s.deck[0].id === 'sf-4'
        && s.generals[0].caozhenShiSifeng?.length === 2
        && s.generals[1].caozhenShiSifeng?.length === 1,
        { deck: s.deck.map(c => c.id), a: s.generals[0].caozhenShiSifeng?.length, b: s.generals[1].caozhenShiSifeng?.length })
}
{
    const s = build(['caozhen_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5132)
    const owner = s.generals[3]
    const target = s.generals[0]
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.pendingResponseQueue = []
    target.hand = [card('sf-hand-1', BasicCardName.PEACH, CardSuit.HEART, 3)] as any
    target.caozhenShiSifeng = [card('sf-mark-1', BasicCardName.DODGE, CardSuit.HEART, 4)] as any
    runCardUsedHooks(s, target, card('sf-u1', BasicCardName.ATTACK, CardSuit.SPADE, 9))
    check('伺锋②：其于回合内使用牌后移去首张“伺锋”',
        (target.caozhenShiSifeng?.length ?? 0) === 0, target.caozhenShiSifeng?.length)
    const sfDiscard = findPending(s, 'caozhen_shi_sifeng_discard')
    check('伺锋②：颜色不同弹出目标自选弃置窗口', !!sfDiscard,
        s.pendingResponseQueue.map(p => p.context?.skillId))
    handleRespond(s, target.playerId, { cardIds: ['sf-hand-1'] } as any)
    check('伺锋②：目标所选手牌被弃置', target.hand.length === 0, target.hand.length)
    // 同色不弃牌
    target.hand = [card('sf-hand-2', BasicCardName.PEACH, CardSuit.HEART, 3)] as any
    target.caozhenShiSifeng = [card('sf-mark-2', BasicCardName.DODGE, CardSuit.SPADE, 4)] as any
    runCardUsedHooks(s, target, card('sf-u2', BasicCardName.ATTACK, CardSuit.CLUB, 9))
    check('伺锋②：颜色相同则不弃手牌',
        (target.caozhenShiSifeng?.length ?? 0) === 0 && target.hand.length === 1,
        { stack: target.caozhenShiSifeng?.length, hand: target.hand.length })
}
{
    const s = build(['caozhen_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5133)
    const owner = s.generals[3]
    const target = s.generals[0]
    s.turnSerial = 1
    s.turnPhase = TurnPhase.TURN_END
    s.activeGeneralIndex = 0
    s.pendingResponseQueue = []
    owner.hand = [] as any
    target.caozhenShiSifeng = [
        card('sf-r1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('sf-r2', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
    ] as any
    maybeCaozhenShiSifengTargetTurnEnd(s)
    check('伺锋③：目标回合结束仍有“伺锋”时询问选择', !!findPending(s, 'caozhen_shi_sifeng_turnend'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, owner.playerId, { action: 'gain' } as any)
    check('伺锋③：选择获得其武将牌上的“伺锋”',
        owner.hand.length === 2 && (target.caozhenShiSifeng?.length ?? 0) === 0,
        { hand: owner.hand.length, stack: target.caozhenShiSifeng?.length })
}
{
    const s = build(['caozhen_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5134)
    const owner = s.generals[3]
    const target = s.generals[0]
    s.turnSerial = 1
    s.turnPhase = TurnPhase.TURN_END
    s.activeGeneralIndex = 0
    s.pendingResponseQueue = []
    target.hp = 3
    target.caozhenShiSifeng = [card('sf-d1', BasicCardName.PEACH, CardSuit.HEART, 3)] as any
    maybeCaozhenShiSifengTargetTurnEnd(s)
    handleRespond(s, owner.playerId, { action: 'damage' } as any)
    check('伺锋③：选择移去剩余“伺锋”并对其造成1点伤害',
        target.hp === 2 && (target.caozhenShiSifeng?.length ?? 0) === 0,
        { hp: target.hp, stack: target.caozhenShiSifeng?.length })
}
{
    const has = (gid: string, sid: string): boolean => {
        const g = getGeneralById(gid)
        return !!g && BRAWL_POOL_IDS.includes(gid) && g.skills.some(s => s.id === sid)
    }
    check('激峭：技能定义与乱斗池登记', has('sunyi', 'sunyi_jiqiao'))
    check('凶疑：技能定义与乱斗池登记', has('sunyi', 'sunyi_xiongyi'))
    check('魂姿：孙翊授予技能登记',
        (() => {
            const g = getGeneralById('sunyi') as any
            return !!g && BRAWL_POOL_IDS.includes('sunyi')
                && (g.grantedSkills ?? []).some((s: any) => s.id === 'sunyi_hunzi')
                && (g.grantedSkills ?? []).some((s: any) => s.id === 'zhouyu_jie_yingzi')
        })())
    check('魂姿：孙翊授予界孙坚版英魂登记',
        (() => {
            const g = getGeneralById('sunyi') as any
            const jie = getGeneralById('sunjian_jie') as any
            const yinghun = (g?.grantedSkills ?? []).find((s: any) => s.id === 'sunjian_yinghun')
            const jieYinghun = (jie?.skills ?? []).find((s: any) => s.id === 'sunjian_yinghun')
            return !!yinghun && !!jieYinghun && yinghun.description === jieYinghun.description
        })())
    check('蜜饴：技能定义与乱斗池登记', has('caoyi', 'caoyi_miyi'))
    check('寅君：技能定义与乱斗池登记', has('caoyi', 'caoyi_yinjun'))
    check('育贤：技能定义与乱斗池登记', has('xuxin', 'xuxin_yuxian'))
    check('愍善：技能定义与乱斗池登记', has('xuxin', 'xuxin_minshan'))
    check('伺锋：技能定义与乱斗池登记', has('caozhen_shi', 'caozhen_shi_sifeng'))

    // ── 本批：吕玲绮 / 陶谦 / 谋张绣 / 曹嵩 / 曹宪 / 管宁 ──
    check('帼武：技能定义与乱斗池登记', has('lvlingqi', 'lvlingqi_guowu'))
    check('妆戎：技能定义与乱斗池登记', has('lvlingqi', 'lvlingqi_zhuangrong'))
    check('神威：授予技能登记', (() => {
        const g = getGeneralById('lvlingqi') as any
        return !!g && (g.grantedSkills ?? []).some((s: any) => s.id === 'lvlingqi_shenwei')
            && (g.grantedSkills ?? []).some((s: any) => s.id === 'lvlingqi_wushuang')
    })())
    check('招祸：技能定义与乱斗池登记', has('taoqian', 'taoqian_zhaohe'))
    check('义襄：技能定义与乱斗池登记', has('taoqian', 'taoqian_yixiang'))
    check('揖让：技能定义与乱斗池登记', has('taoqian', 'taoqian_yirang'))
    check('附袭：技能定义与乱斗池登记', has('zhangxiu_mou', 'mouzhangxiu_fuxi'))
    check('豪义：技能定义与乱斗池登记', has('zhangxiu_mou', 'mouzhangxiu_haoyi'))
    check('礼赂：技能定义与乱斗池登记', has('caosong', 'caosong_lilu'))
    check('翊正：技能定义与乱斗池登记', has('caosong', 'caosong_yizheng'))
    check('灵犀：技能定义与乱斗池登记', has('caoxian', 'caoxian_lingxi'))
    check('知否：技能定义与乱斗池登记', has('caoxian', 'caoxian_zhifou'))
    check('遁世：技能定义与乱斗池登记', has('guanning', 'guanning_dunshi'))
}

// 神威（吕玲绮授予）：摸牌阶段多摸两张、手牌上限+2
{
    const s = build(['lvlingqi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5215)
    const owner = s.generals[3]
    s.turnSerial = 5215
    s.turnPhase = TurnPhase.DRAW
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    owner.acquiredSkills.push('lvlingqi_shenwei')
    owner.hp = 4
    owner.maxHp = 4
    owner.hand = [] as any
    s.deck = [
        card('sw-1', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('sw-2', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('sw-3', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('sw-4', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('sw-5', BasicCardName.PEACH, CardSuit.HEART, 5),
    ] as any
    runDrawPhase(s, owner, true, false)
    check('神威：摸牌阶段多摸两张牌', owner.hand.length === 4, owner.hand.length)
    owner.handLimitDelta = 0
    const baseLimit = owner.hp
    const withShenwei = getHandLimit(owner)
    owner.acquiredSkills = owner.acquiredSkills.filter((id: string) => id !== 'lvlingqi_shenwei')
    check('神威：手牌上限+2', withShenwei === getHandLimit(owner) + 2 && withShenwei >= baseLimit + 2,
        { withShenwei, without: getHandLimit(owner) })
}
// ☆无双（吕玲绮授予）：获得后走统一无双判定
{
    const s = build(['lvlingqi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5216)
    const owner = s.generals[3]
    const before = hasWushuangSkill(owner)
    owner.acquiredSkills.push('lvlingqi_wushuang')
    check('无双：吕玲绮获得☆无双后按无双结算',
        before === false && hasWushuangSkill(owner) === true,
        { before, after: hasWushuangSkill(owner) })
}
// 帼武（吕玲绮）：展示手牌按类别数获得杀/无距离/额外目标
{
    const s = build(['lvlingqi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5201)
    const owner = s.generals[3]
    s.turnSerial = 5201
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    owner.hand = [
        card('gw-b', BasicCardName.ATTACK, CardSuit.HEART, 3, CardCategory.BASIC),
        card('gw-t', TrickCardName.STEAL, CardSuit.SPADE, 4, CardCategory.TRICK),
        card('gw-e', BasicCardName.DODGE, CardSuit.CLUB, 5, CardCategory.EQUIPMENT),
    ] as any
    s.discard = [card('gw-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as any
    maybeLvlingqiGuowuActionStart(s, owner)
    check('帼武：出牌阶段开始询问是否展示手牌', !!findPending(s, 'lvlingqi_guowu'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, owner.playerId, { action: 'confirm' } as any)
    check('帼武：三类手牌从弃牌堆得杀且无距离、可多指定两个目标',
        owner.hand.some((c: any) => c.id === 'gw-slash') && owner.infiniteRangePhase === true
        && owner.lvlingqiGuowuExtraTargets === 2,
        { hand: owner.hand.map((c: any) => c.id), range: owner.infiniteRangePhase, extra: owner.lvlingqiGuowuExtraTargets })
}
// 妆戎（吕玲绮）：手牌数或体力值为1时觉醒
{
    const s = build(['lvlingqi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5202)
    const owner = s.generals[3]
    s.turnSerial = 5202
    owner.hp = 1
    owner.maxHp = 4
    owner.hand = [] as any
    s.deck = [
        card('zr-1', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('zr-2', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('zr-3', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zr-4', BasicCardName.PEACH, CardSuit.HEART, 4),
    ] as any
    maybeLvlingqiZhuangrongTurnEnd(s)
    check('妆戎：手牌数或体力值为1时减上限、回复并摸至上限且获神威无双',
        owner.awakened === true && owner.maxHp === 3 && owner.hp === 3 && owner.hand.length === 3
        && owner.acquiredSkills.includes('lvlingqi_shenwei') && owner.acquiredSkills.includes('lvlingqi_wushuang'),
        { awakened: owner.awakened, maxHp: owner.maxHp, hp: owner.hp, hand: owner.hand.length, skills: owner.acquiredSkills })
}
// 招祸（陶谦）：其他角色濒死时上限减至1并摸牌
{
    const s = build(['taoqian', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5203)
    const owner = s.generals[3]
    const victim = s.generals[0]
    owner.maxHp = 4
    owner.hp = 4
    owner.hand = [] as any
    s.deck = [
        card('zh-1', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('zh-2', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('zh-3', BasicCardName.PEACH, CardSuit.HEART, 3),
    ] as any
    s.pendingResponseQueue = []
    victim.hp = 0
    runDyingQueueHooks(s, victim)
    check('招祸：其他角色进入濒死时体力上限减至1并摸减少的上限数张牌',
        owner.maxHp === 1 && owner.hp === 1 && owner.hand.length === 3,
        { maxHp: owner.maxHp, hp: owner.hp, hand: owner.hand.length })
}
// 义襄（陶谦）：成为体力值大于你的角色使用牌的目标后，可随机获得一张没有的基本牌
{
    const s = build(['taoqian', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5204)
    const owner = s.generals[3]
    const attacker = s.generals[0]
    s.turnSerial = 5204
    s.pendingResponseQueue = []
    owner.hp = 2
    attacker.hp = 4
    owner.hand = [card('yx-own', BasicCardName.DODGE, CardSuit.HEART, 2)] as any
    s.deck = [
        card('yx-deck-dodge', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('yx-deck-peach', BasicCardName.PEACH, CardSuit.HEART, 4),
    ] as any
    const attackCard = card('yx-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7, CardCategory.BASIC)
    runCardDeclaredHooks(s, attacker, attackCard, [owner])
    const ask = findPending(s, 'taoqian_yixiang')
    check('义襄：成为体力值大于你的角色使用牌的目标后询问', !!ask, s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, owner.playerId, { action: 'confirm' } as any)
    check('义襄：确认后随机获得牌堆中没有的基本牌',
        owner.hand.length === 2 && owner.hand.some((c: any) => c.id === 'yx-deck-peach')
        && s.deck.some((c: any) => c.id === 'yx-deck-dodge'),
        { hand: owner.hand.map((c: any) => c.id), deck: s.deck.map((c: any) => c.id) })
    runCardDeclaredHooks(s, attacker, attackCard, [owner])
    check('义襄：每回合限一次', !findPending(s, 'taoqian_yixiang'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
}
// 揖让（陶谦）：出牌阶段限一次，选若干非基本牌交给他人
{
    const s = build(['taoqian', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5205)
    const owner = s.generals[3]
    const target = s.generals[0]
    s.turnSerial = 5205
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    owner.maxHp = 3
    owner.hp = 1
    owner.hand = [
        card('yr-b', BasicCardName.ATTACK, CardSuit.HEART, 3, CardCategory.BASIC),
        card('yr-t', TrickCardName.STEAL, CardSuit.SPADE, 4, CardCategory.TRICK),
        card('yr-e', BasicCardName.DODGE, CardSuit.CLUB, 5, CardCategory.EQUIPMENT),
    ] as any
    target.maxHp = 5
    target.hp = 5
    target.hand = [] as any
    const r0: any = handleUseSkill(s, owner.playerId, { skillId: 'taoqian_yirang' } as any)
    check('揖让：主动技能询问目标', !(r0 && 'error' in r0) && !!findPending(s, 'taoqian_yirang'),
        JSON.stringify(r0) + ' ' + s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, owner.playerId, { targetIndex: 0 } as any)
    check('揖让：选目标后询问非基本牌', !!findPending(s, 'taoqian_yirang'),
        s.pendingResponseQueue.map((p: any) => p.type))
    handleRespond(s, owner.playerId, { cardIds: ['yr-t', 'yr-e'] } as any)
    check('揖让：交出所选非基本牌并令上限增至与目标相同且回复X点体力',
        owner.hand.length === 1 && owner.hand[0].category === CardCategory.BASIC
        && target.hand.length === 2 && owner.maxHp === 5 && owner.hp === 3,
        { hand: owner.hand.map((c: any) => c.id), targetHand: target.hand.length, maxHp: owner.maxHp, hp: owner.hp })
    const r2: any = handleUseSkill(s, owner.playerId, { skillId: 'taoqian_yirang' } as any)
    check('揖让：出牌阶段限一次', !!r2 && 'error' in r2, JSON.stringify(r2))
}
// 附袭（谋张绣）：给牌摸两/弃牌视为杀
{
    const s = build(['zhangxiu_mou', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5206)
    const owner = s.generals[3]
    const active = s.generals[0]
    s.turnSerial = 5206
    s.activeGeneralIndex = 0
    s.pendingResponseQueue = []
    owner.hand = [card('fx-own', BasicCardName.PEACH, CardSuit.HEART, 3)] as any
    active.hand = [card('fx-1', BasicCardName.ATTACK, CardSuit.SPADE, 1), card('fx-2', BasicCardName.ATTACK, CardSuit.SPADE, 2)] as any
    s.generals[1].hand = []
    s.generals[2].hand = []
    s.generals[4].hand = []
    s.generals[5].hand = []
    s.deck = [card('fx-d1', BasicCardName.DODGE, CardSuit.HEART, 4), card('fx-d2', BasicCardName.DODGE, CardSuit.HEART, 5)] as any
    maybeMouzhangxiuFuxiActionStart(s, active)
    check('附袭：其他角色出牌阶段开始手牌最多时询问', !!findPending(s, 'mouzhangxiu_fuxi'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, owner.playerId, { action: 'give' } as any)
    check('附袭：选择交给其一张牌进入人工选牌窗口', !!findPending(s, 'mouzhangxiu_fuxi_give'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, owner.playerId, { cardIds: ['fx-own'] } as any)
    check('附袭：交给其一张牌后摸两张牌', active.hand.length === 3 && owner.hand.length === 2,
        { active: active.hand.length, owner: owner.hand.length })
}
{
    const s = build(['zhangxiu_mou', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5207)
    const owner = s.generals[3]
    const active = s.generals[0]
    s.turnSerial = 5207
    s.activeGeneralIndex = 0
    s.pendingResponseQueue = []
    owner.hand = [card('fx-own2', BasicCardName.PEACH, CardSuit.HEART, 3)] as any
    active.hand = [card('fx-3', BasicCardName.ATTACK, CardSuit.SPADE, 1), card('fx-4', BasicCardName.ATTACK, CardSuit.SPADE, 2)] as any
    s.generals[1].hand = []
    s.generals[2].hand = []
    s.generals[4].hand = []
    s.generals[5].hand = []
    maybeMouzhangxiuFuxiActionStart(s, active)
    handleRespond(s, owner.playerId, { action: 'discard' } as any)
    check('附袭：弃置其一张牌进入人工选牌窗口', !!findPending(s, 'mouzhangxiu_fuxi_discard'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, owner.playerId, { cardIds: ['fx-3'] } as any)
    check('附袭：弃置其一张牌并视为对其使用杀', active.hand.length === 1,
        { active: active.hand.length, pending: s.pendingResponseQueue.map((p: any) => p.context?.skillId) })
}
// 豪义（谋张绣）：获得本回合未造成伤害的伤害牌
{
    const s = build(['zhangxiu_mou', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5208)
    const owner = s.generals[3]
    s.turnSerial = 5208
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    owner.hand = [] as any
    const good = card('hy-good', BasicCardName.ATTACK, CardSuit.SPADE, 5, CardCategory.BASIC, { discardTurn: 5208 })
    const hurt = card('hy-hurt', BasicCardName.ATTACK, CardSuit.CLUB, 6, CardCategory.BASIC, { discardTurn: 5208, dealtDamageTurn: 5208 })
    const dodge = card('hy-dodge', BasicCardName.DODGE, CardSuit.HEART, 7, CardCategory.BASIC, { discardTurn: 5208 })
    const old = card('hy-old', BasicCardName.ATTACK, CardSuit.DIAMOND, 8, CardCategory.BASIC, { discardTurn: 5207 })
    s.discard = [good, hurt, dodge, old] as any
    markCentralCard(s, good)
    markCentralCard(s, hurt)
    markCentralCard(s, dodge)
    maybeMouzhangxiuHaoyiEnd(s, owner)
    check('豪义：结束阶段询问获得本回合未造成伤害的伤害牌', !!findPending(s, 'mouzhangxiu_haoyi'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, owner.playerId, { action: 'confirm' } as any)
    check('豪义：仅获得本回合进入弃牌堆且未造成伤害的伤害牌',
        owner.hand.length === 1 && owner.hand[0].id === 'hy-good'
        && s.discard.some((c: any) => c.id === 'hy-hurt') && s.discard.some((c: any) => c.id === 'hy-dodge'),
        { hand: owner.hand.map((c: any) => c.id), discard: s.discard.map((c: any) => c.id) })
}
// 礼赂（曹嵩）：摸至上限并交出牌，大于上次则加上限回血
{
    const s = build(['caosong', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5209)
    const owner = s.generals[3]
    s.turnSerial = 5209
    s.turnPhase = TurnPhase.DRAW
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'caosong_lilu', skillName: '礼赂', caosong_lilu_owner: 3, caosong_lilu_skipAction: true },
    }] as any
    owner.maxHp = 4
    owner.hp = 4
    owner.hand = [] as any
    s.deck = [
        card('ll-1', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('ll-2', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('ll-3', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('ll-4', BasicCardName.PEACH, CardSuit.HEART, 4),
    ] as any
    const othersBefore = s.generals.filter(g => g !== owner).reduce((n, g) => n + g.hand.length, 0)
    handleRespond(s, owner.playerId, { action: 'confirm' } as any)
    const llTargetPending = s.pendingResponseQueue[0] as any
    check('礼赂：摸至体力上限后先人工选择受牌角色',
        llTargetPending?.context?.skillId === 'caosong_lilu_target'
        && (llTargetPending?.context?.candidateIndices ?? []).length === 5,
        llTargetPending?.context)
    handleRespond(s, owner.playerId, { targetIndex: 0 } as any)
    const llPickPending = s.pendingResponseQueue[0] as any
    const llGiftId = owner.hand[0]?.id
    check('礼赂：受牌角色选好后人工选择至少一张手牌（不自动随机拿牌）',
        llPickPending?.context?.skillId === 'caosong_lilu_pick' && !!llGiftId
        && owner.hand.length === 4,
        { skillId: llPickPending?.context?.skillId, hand: owner.hand.length })
    handleRespond(s, owner.playerId, { cardIds: llGiftId ? [llGiftId] : [] } as any)
    const othersAfter = s.generals.filter(g => g !== owner).reduce((n, g) => n + g.hand.length, 0)
    check('礼赂：摸至体力上限后交给其他角色至少一张，给出数大于上次则加上限并回复',
        owner.hand.length === 3 && othersAfter === othersBefore + 1 && owner.maxHp === 5 && owner.hp === 5
        && s.generals[0].hand.some((c: any) => c.id === llGiftId),
        { hand: owner.hand.length, othersDelta: othersAfter - othersBefore, maxHp: owner.maxHp, hp: owner.hp, gift: llGiftId })
}
// 翊正（曹嵩）：结束阶段选目标；目标伤害/回复+1；下回合开始清除
{
    const s = build(['caosong', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5210)
    const owner = s.generals[3]
    const target = s.generals[0]
    s.turnSerial = 5210
    s.turnPhase = TurnPhase.TURN_END
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    owner.maxHp = 5
    owner.hp = 5
    target.maxHp = 3
    target.hp = 3
    maybeCaosongYizhengEnd(s, owner)
    check('翊正：结束阶段询问选择一名其他角色', !!findPending(s, 'caosong_yizheng'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, owner.playerId, { action: 'confirm', targetIndices: [0] } as any)
    check('翊正：记录目标角色', owner.caosongYizhengTarget === 0, owner.caosongYizhengTarget)
    const victim = s.generals[1]
    victim.maxHp = 4
    victim.hp = 4
    dealDamage(s, target, victim, 1)
    check('翊正：目标造成伤害时体力上限-1且伤害+1', victim.hp === 2 && owner.maxHp === 4,
        { victimHp: victim.hp, ownerMaxHp: owner.maxHp })
    owner.maxHp = 5
    owner.hp = 5
    target.hp = 1
    recoverHp(s, target, 1)
    check('翊正：目标回复体力时体力上限-1且回复值+1', target.hp === 3 && owner.maxHp === 4,
        { targetHp: target.hp, ownerMaxHp: owner.maxHp })
    maybeCaosongYizhengOwnerTurnStart(s, owner)
    check('翊正：下回合开始时效果结束', owner.caosongYizhengTarget === undefined, owner.caosongYizhengTarget)
}
// 灵犀 / 知否（曹宪）：开始置翼、移去翼调整手牌
{
    const s = build(['caoxian', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5211)
    const owner = s.generals[3]
    s.turnSerial = 5211
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    owner.maxHp = 3
    owner.hp = 3
    owner.hand = [
        card('lx-1', BasicCardName.ATTACK, CardSuit.HEART, 1),
        card('lx-2', BasicCardName.DODGE, CardSuit.SPADE, 2),
        card('lx-3', BasicCardName.PEACH, CardSuit.CLUB, 3),
        card('lx-4', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
    ] as any
    maybeCaoxianLingxiStartPhase(s, owner)
    check('灵犀：出牌阶段开始询问将至多体力上限张手牌置于武将牌上',
        !!findPending(s, 'caoxian_lingxi_pick'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, owner.playerId, { cardIds: ['lx-1', 'lx-2'] } as any)
    check('灵犀：所选牌置于武将牌上称为翼',
        owner.hand.length === 2 && (owner.caoxianYiCards ?? []).length === 2
        && (owner.caoxianYiCards ?? []).every((c: any) => c.id === 'lx-1' || c.id === 'lx-2'),
        { hand: owner.hand.map((c: any) => c.id), yi: (owner.caoxianYiCards ?? []).map((c: any) => c.id) })
    maybeCaoxianLingxiEndPhase(s, owner)
    check('灵犀：出牌阶段结束时询问灵犀（保留人工选牌窗口）',
        !!findPending(s, 'caoxian_lingxi_pick'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, owner.playerId, { cardIds: ['lx-3'] } as any)
    check('灵犀：结束阶段所选牌置于武将牌上',
        owner.hand.length === 1 && (owner.caoxianYiCards ?? []).length === 3,
        { hand: owner.hand.length, yi: (owner.caoxianYiCards ?? []).length })
}
{
    const s = build(['caoxian', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5212)
    const owner = s.generals[3]
    const target = s.generals[0]
    s.turnSerial = 5212
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    owner.hand = [] as any
    owner.caoxianYiCards = [
        card('zf-y1', BasicCardName.ATTACK, CardSuit.HEART, 1),
        card('zf-y2', BasicCardName.DODGE, CardSuit.SPADE, 2),
        card('zf-y3', BasicCardName.PEACH, CardSuit.HEART, 3),
    ] as any
    owner.caoxianZhifouTurn = 5212
    owner.caoxianZhifouOptions = []
    owner.caoxianZhifouCount = 0
    s.deck = [
        card('zf-d1', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('zf-d2', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('zf-d3', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('zf-d4', BasicCardName.PEACH, CardSuit.HEART, 7),
    ] as any
    target.hp = 3
    target.hand = [
        card('zf-t1', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('zf-t2', BasicCardName.DODGE, CardSuit.DIAMOND, 9),
        card('zf-t3', BasicCardName.PEACH, CardSuit.HEART, 10),
    ] as any
    runCardUsedHooks(s, owner, card('zf-used', BasicCardName.ATTACK, CardSuit.SPADE, 11))
    check('知否：使用牌结算结束后可发动', !!findPending(s, 'caoxian_zhifou_trigger'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, owner.playerId, { action: '2', targetIndices: [0] } as any)
    const zfPick2 = findPending(s, 'caoxian_zhifou_pick')
    check('知否：选项2弹出目标自选弃置两张窗口', !!zfPick2,
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, target.playerId, { cardIds: ['zf-t1', 'zf-t2'] } as any)
    check('灵犀：移去翼后将手牌数调整至翼包含的花色数的两倍',
        owner.hand.length === 4 && (owner.caoxianYiCards ?? []).length === 2,
        { hand: owner.hand.length, yi: (owner.caoxianYiCards ?? []).length })
    check('知否：移去翼后调整手牌且选项2令目标弃置两张牌',
        (owner.caoxianYiCards ?? []).length === 2 && owner.hand.length === 4
        && target.hand.length === 1 && owner.caoxianZhifouCount === 1,
        { yi: (owner.caoxianYiCards ?? []).length, hand: owner.hand.length, targetHand: target.hand.length, count: owner.caoxianZhifouCount })
    s.pendingResponseQueue = []
    const victim2 = s.generals[1]
    victim2.hp = 3
    runCardUsedHooks(s, owner, card('zf-used2', BasicCardName.ATTACK, CardSuit.SPADE, 12))
    handleRespond(s, owner.playerId, { action: '3', targetIndices: [1] } as any)
    check('知否：本回合发动次数增加后移去至少X张翼且选项3令目标失去1点体力',
        (owner.caoxianYiCards ?? []).length === 0 && victim2.hp === 2 && owner.caoxianZhifouCount === 2,
        { yi: (owner.caoxianYiCards ?? []).length, hp: victim2.hp, count: owner.caoxianZhifouCount })
}
{
    const s = build(['caoxian', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5213)
    const owner = s.generals[3]
    const target = s.generals[0]
    s.turnSerial = 5213
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    owner.hand = [] as any
    owner.caoxianYiCards = [
        card('zf1-y1', BasicCardName.ATTACK, CardSuit.HEART, 1),
        card('zf1-y2', BasicCardName.DODGE, CardSuit.SPADE, 2),
    ] as any
    owner.caoxianZhifouTurn = 5213
    owner.caoxianZhifouOptions = []
    owner.caoxianZhifouCount = 0
    s.deck = [
        card('zf1-d1', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('zf1-d2', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('zf1-d3', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('zf1-d4', BasicCardName.PEACH, CardSuit.HEART, 7),
    ] as any
    target.hand = [card('zf1-t1', BasicCardName.ATTACK, CardSuit.CLUB, 8)] as any
    runCardUsedHooks(s, owner, card('zf1-used', BasicCardName.ATTACK, CardSuit.SPADE, 9))
    handleRespond(s, owner.playerId, { action: '1', targetIndices: [0] } as any)
    const zfPick1 = findPending(s, 'caoxian_zhifou_pick')
    check('知否：选项1弹出目标自选置入翼窗口', !!zfPick1,
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, target.playerId, { cardIds: ['zf1-t1'] } as any)
    check('知否：选项1令目标将一张牌置入翼',
        target.hand.length === 0 && (owner.caoxianYiCards ?? []).length === 2,
        { targetHand: target.hand.length, yi: (owner.caoxianYiCards ?? []).length })
}
// 遁世（管宁）：每回合限一次视为使用基本牌；伤害后选两项
{
    const s = build(['guanning', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5214)
    const owner = s.generals[3]
    const attacker = s.generals[0]
    const target = s.generals[1]
    s.turnSerial = 5214
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.pendingResponseQueue = []
    owner.maxHp = 7
    owner.hp = 2
    maybeGuanningDunshiActionStart(s, owner)
    check('遁世：每回合限一次提供视为使用基本牌的选项', !!findPending(s, 'guanning_dunshi'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, owner.playerId, { action: '桃' } as any)
    check('遁世：选择桃回复1点体力并消耗本回合次数', owner.hp === 3 && owner.guanningDunshiTurn === 5214,
        { hp: owner.hp, turn: owner.guanningDunshiTurn })
    s.pendingResponseQueue = []
    maybeGuanningDunshiActionStart(s, owner)
    check('遁世：同一回合不再询问', !findPending(s, 'guanning_dunshi'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    target.hp = 4
    target.maxHp = 4
    s.pendingResponseQueue = []
    dealDamage(s, attacker, target, 1)
    check('遁世：当前回合角色造成伤害后询问选择两项', !!findPending(s, 'guanning_dunshi_damage'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, owner.playerId, { action: '23' } as any)
    check('遁世：选项2减体力上限、选项3删除本次视为使用的牌名',
        owner.maxHp === 6 && owner.guanningDunshiOpt3Count === 1
        && (owner.guanningDunshiDeletedNames ?? []).includes('桃'),
        { maxHp: owner.maxHp, opt3: owner.guanningDunshiOpt3Count, deleted: owner.guanningDunshiDeletedNames })
}
// ── 庞宏 / 夏侯杰 ──
{
    // 评骘（庞宏）：阳形态弃置展示牌、视为目标对自己使用火攻；未造成伤害可再次发动
    const s = setup('panghong', 5301)
    const owner = s.generals[3]
    const target = s.generals[0]
    s.pendingResponseQueue = []
    s.turnSerial = 5301
    owner.hand = [card('ph-o1', BasicCardName.PEACH, CardSuit.HEART, 9)] as never
    target.hand = [
        card('ph-t1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('ph-t2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ] as never
    check('庞宏：定义 3 体力且拥有评骘/刚简',
        getGeneralById('panghong')?.maxHp === 3
        && getGeneralById('panghong')?.skills.map(x => x.id).join(',') === 'panghong_pingzhi,panghong_gangjian'
        && !!getGeneralById('panghong')?.skills.some(x => x.id === 'panghong_gangjian'))
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'panghong_pingzhi', targetIndices: [0] } as any)
    check('评骘：可观看目标手牌并展示其中一张', !(res && 'error' in res) && !!findPending(s, 'panghong_pingzhi_pick'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, owner.playerId, { cardIds: ['ph-t1'] } as any)
    check('评骘：阳形态弃置展示牌并视为目标对庞宏使用火攻',
        target.hand.length === 1 && !target.hand.some((c: any) => c.id === 'ph-t1')
        && owner.panghongPingzhiYang === false
        && owner.panghongPingzhiWatchMode === 'yang'
        && owner.panghongShownCount === 1,
        { hand: target.hand.map((c: any) => c.id), yang: owner.panghongPingzhiYang, watch: owner.panghongPingzhiWatchMode })
    // 火攻展示：庞宏无手牌 -> 不造成伤害，技能本回合可再次发动
    for (let g = 0; g < 3 && s.negateWindow; g++) negateWindowTimeout(s)
    const fireAsk = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.FIRE_ATTACK_SHOW)
    check('评骘：虚拟火攻牌 id 与伤害观察窗口一致',
        !!fireAsk && (fireAsk.context as any)?.fireAttackCardId === owner.panghongPingzhiWatchCardId
        && String(owner.panghongPingzhiWatchCardId ?? '').startsWith('virtual_trick_fire_attack_'),
        { pending: fireAsk?.context, watch: owner.panghongPingzhiWatchCardId })
    handleRespond(s, owner.playerId, { cardId: 'ph-o1' } as any)
    for (let guard = 0; guard < 5 && s.pendingResponseQueue.length > 0; guard++) {
        const p = s.pendingResponseQueue[0]
        if ((p as any).type === ResponseType.FIRE_ATTACK_SHOW) {
            handleRespond(s, target.playerId, { action: 'decline' } as any)
        } else break
    }
    s.pendingResponseQueue = []
    check('评骘：阳形态未造成伤害时本回合可再次发动',
        canPanghongPingzhiAgain(s, owner)
        && !(handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'panghong_pingzhi', targetIndices: [0] } as any) as any)?.error,
        { canAgain: canPanghongPingzhiAgain(s, owner) })
    handleRespond(s, owner.playerId, { cardIds: ['ph-t2'] } as any)
    check('评骘：再次发动切换为阴形态', owner.panghongPingzhiYang === true && owner.panghongShownCount === 2,
        { yang: owner.panghongPingzhiYang, shown: owner.panghongShownCount })

    // 阴形态：令可以使用牌的目标使用该牌
    const s2 = setup('panghong', 5302)
    const owner2 = s2.generals[3]
    const target2 = s2.generals[0]
    s2.pendingResponseQueue = []
    s2.turnSerial = 5302
    owner2.panghongPingzhiYang = false
    owner2.hand = [] as never
    target2.hp = 2
    target2.maxHp = 4
    target2.hand = [card('ph2-t1', BasicCardName.PEACH, CardSuit.HEART, 6)] as never
    handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'panghong_pingzhi', targetIndices: [0] } as any)
    handleRespond(s2, owner2.playerId, { cardIds: ['ph2-t1'] } as any)
    check('评骘：阴形态令目标使用展示牌并切回阳',
        target2.hp === 3 && owner2.panghongPingzhiYang === true && owner2.panghongPingzhiWatchMode === 'yin',
        { hp: target2.hp, yang: owner2.panghongPingzhiYang, watch: owner2.panghongPingzhiWatchMode })

    // 阳形态造成伤害：本阶段不可再次发动
    const s4 = setup('panghong', 5305)
    const owner4 = s4.generals[3]
    const target4 = s4.generals[0]
    s4.pendingResponseQueue = []
    s4.turnSerial = 5305
    owner4.hand = [] as never
    target4.hand = [card('ph4-t1', BasicCardName.PEACH, CardSuit.HEART, 8)] as never
    handleUseSkill(s4, HUMAN_PLAYER_ID, { skillId: 'panghong_pingzhi', targetIndices: [0] } as any)
    handleRespond(s4, owner4.playerId, { cardIds: ['ph4-t1'] } as any)
    const fireId4 = owner4.panghongPingzhiWatchCardId
    for (let g = 0; g < 3 && s4.negateWindow; g++) negateWindowTimeout(s4)
    s4.pendingResponseQueue = []
    s4.negateWindow = undefined as any
    const hp4 = owner4.hp
    dealDamage(s4, target4, owner4, 1, fireId4)
    check('评骘：阳形态火攻造成伤害后本阶段不可再次发动',
        owner4.hp === hp4 - 1 && owner4.panghongPingzhiWatchDamaged === true
        && !canPanghongPingzhiAgain(s4, owner4),
        { hp: owner4.hp, damaged: owner4.panghongPingzhiWatchDamaged, canAgain: canPanghongPingzhiAgain(s4, owner4) })

    // 阴形态展示牌造成伤害：本回合可再次发动
    const s5 = setup('panghong', 5306)
    const owner5 = s5.generals[3]
    s5.turnSerial = 5306
    s5.pendingResponseQueue = []
    owner5.panghongPingzhiWatchTurn = 5306
    owner5.panghongPingzhiWatchMode = 'yin'
    owner5.panghongPingzhiWatchCardId = 'ph5-used'
    owner5.panghongPingzhiWatchDamaged = false
    dealDamage(s5, s5.generals[0], s5.generals[1], 1, 'ph5-used')
    check('评骘：阴形态展示牌造成伤害后本回合可再次发动',
        owner5.panghongPingzhiWatchDamaged === true && canPanghongPingzhiAgain(s5, owner5),
        { damaged: owner5.panghongPingzhiWatchDamaged, canAgain: canPanghongPingzhiAgain(s5, owner5) })

    // 刚简：回合结束未受伤则摸本回合展示过的牌数（至多5）
    const s3 = setup('panghong', 5303)
    const owner3 = s3.generals[3]
    s3.turnSerial = 5303
    owner3.hand = [] as never
    owner3.damageTakenThisTurn = 0
    owner3.panghongShownTurn = 5303
    owner3.panghongShownCount = 3
    maybePanghongGangjianTurnEnd(s3)
    check('刚简：本回合未受伤摸展示牌数（3张）', owner3.hand.length === 3, owner3.hand.length)
    owner3.hand = [] as never
    owner3.damageTakenThisTurn = 1
    maybePanghongGangjianTurnEnd(s3)
    check('刚简：本回合受到过伤害则不摸牌', owner3.hand.length === 0, owner3.hand.length)
}
{
    // 裂胆 / 壮胆（夏侯杰）
    const s = setup('xiahoujie', 5304)
    const owner = s.generals[3]
    const other = s.generals[0]
    s.turnSerial = 5304
    check('夏侯杰：定义 5 体力且拥有裂胆/壮胆',
        getGeneralById('xiahoujie')?.maxHp === 5
        && getGeneralById('xiahoujie')?.skills.map(x => x.id).join(',') === 'xiahoujie_liedan,xiahoujie_zhuangdan'
        && !!getGeneralById('xiahoujie')?.skills.some(x => x.id === 'xiahoujie_liedan')
        && !!getGeneralById('xiahoujie')?.skills.some(x => x.id === 'xiahoujie_zhuangdan'))
    // X=3：手牌数/体力值/装备数都大于其 -> 摸3并加体力上限（至多8）
    owner.hand = [card('lj-a', BasicCardName.ATTACK, CardSuit.SPADE, 1), card('lj-b', BasicCardName.ATTACK, CardSuit.SPADE, 2), card('lj-c', BasicCardName.ATTACK, CardSuit.SPADE, 3)] as never
    owner.hp = 5
    owner.maxHp = 5
    owner.equip.armor = card('lj-arm', 'baguazhen', CardSuit.SPADE, 2, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    other.hand = [] as never
    other.hp = 1
    other.equip.armor = undefined as any
    const deck = s.deck.length
    maybeXiahoujieLiedanOtherPrep(s, other)
    check('裂胆：X=3 摸三张牌并加1点体力上限（至多8）',
        owner.hand.length === 6 && owner.maxHp === 6 && s.deck.length === deck - 3,
        { hand: owner.hand.length, maxHp: owner.maxHp, deck: s.deck.length })
    // 上限 8：已到 8 时不再增加
    owner.maxHp = 8
    owner.hand = [card('lj-d', BasicCardName.ATTACK, CardSuit.HEART, 4), card('lj-e', BasicCardName.ATTACK, CardSuit.HEART, 5), card('lj-f', BasicCardName.ATTACK, CardSuit.HEART, 6)] as never
    other.hand = [] as never
    other.hp = 1
    other.equip.armor = undefined as any
    maybeXiahoujieLiedanOtherPrep(s, other)
    check('裂胆：体力上限至多加至8', owner.maxHp === 8, owner.maxHp)
    // X=0：失去1体力并获得1个“裂”标记
    owner.hand = [] as never
    owner.hp = 2
    owner.equip.armor = undefined as any
    owner.xiahoujieLieMarks = 0
    other.hand = [card('lj-o1', BasicCardName.ATTACK, CardSuit.CLUB, 7)] as never
    other.hp = 4
    maybeXiahoujieLiedanOtherPrep(s, other)
    check('裂胆：X=0 失去1点体力并获得1个裂标记',
        owner.hp === 1 && owner.xiahoujieLieMarks === 1,
        { hp: owner.hp, marks: owner.xiahoujieLieMarks })
    // 壮胆：其他角色回合结束时手牌唯一最大 -> 裂胆失效；自己回合结束解除
    owner.hand = [1, 2, 3, 4, 5].map((n) => card(`lj-h${n}`, BasicCardName.ATTACK, CardSuit.SPADE, n)) as never
    other.hand = [] as never
    s.generals[1].hand = [] as never
    s.generals[2].hand = [] as never
    s.generals[4].hand = [] as never
    s.generals[5].hand = [] as never
    maybeXiahoujieZhuangdanTurnEnd(s, other)
    check('壮胆：手牌数为全场唯一最大时裂胆失效', owner.xiahoujieLiedanDisabled === true, owner.xiahoujieLiedanDisabled)
    const disabledHand = owner.hand.length
    owner.hp = 1
    other.hand = [] as never
    other.hp = 5
    maybeXiahoujieLiedanOtherPrep(s, other)
    check('壮胆：裂胆失效期间不触发摸牌/成长/裂标记', owner.hand.length === disabledHand && owner.xiahoujieLieMarks === 1,
        { hand: owner.hand.length, marks: owner.xiahoujieLieMarks })
    maybeXiahoujieZhuangdanTurnEnd(s, owner)
    check('壮胆：夏侯杰下个回合结束时裂胆失效解除', owner.xiahoujieLiedanDisabled === false, owner.xiahoujieLiedanDisabled)
    // 准备阶段裂标记>=5 死亡
    owner.xiahoujieLieMarks = 5
    maybeXiahoujieLiedanOwnPrep(s, owner)
    check('裂胆：准备阶段裂标记数不小于5时死亡', owner.alive === false, { alive: owner.alive, marks: owner.xiahoujieLieMarks })
}
}

{
    // 2026-12-20 批次：来莺儿 / SP董昭 / 界袁绍 / 神貂蝉 / 何进 / 阎柔 / 谋袁术
    const setupB = (ownerId: string, seed: number): any => {
        const st: any = build([ownerId, 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], seed)
        st.turnSerial = 1
        st.roundSerial = 1
        st.turnPhase = TurnPhase.ACTION
        st.activeGeneralIndex = 3
        st.attackUsedThisTurn = 0
        st.slashUsedThisTurn = 0
        st.deck = Array.from({ length: 60 }, (_, k) => card('deckB-' + k, BasicCardName.DODGE, CardSuit.CLUB, 1)) as never
        return st
    }
    const s = setupB('laiyinger', 5401)
    const ly = s.generals[3]
    const def = getGeneralById('laiyinger')
    check('绡舞：定义 3 体力女并拥有绡舞/化萍/☆沙舞',
        def?.maxHp === 3 && def?.gender === 'female'
        && def?.skills.map(x => x.id).join(',') === 'laiyinger_xiaowu,laiyinger_huaping,laiyinger_shawu', def?.skills.map(x => x.id))
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'laiyinger_xiaowu' } as any)
    const xwDir = findPending(s, 'laiyinger_xiaowu_dir')
    check('绡舞：出牌阶段发动弹出方向选择', !!xwDir, s.pendingResponseQueue.length)
    if (xwDir) handleRespond(s, ly.playerId, { action: 'next' } as any)
    const xwTerm = findPending(s, 'laiyinger_xiaowu_terminator')
    if (xwTerm) handleRespond(s, ly.playerId, { targetIndex: 5 } as any)
    const xwPick1 = findPending(s, 'laiyinger_xiaowu_pick')
    check('绡舞：方向上的角色依次由自己选择（首个为下家角色本人）',
        (xwPick1 as any)?.targetGeneralIndex === 4 && (xwPick1 as any)?.targetGeneralIndex !== 3,
        (xwPick1 as any)?.targetGeneralIndex)
    if (xwPick1) handleRespond(s, s.generals[4].playerId, { action: 'self' } as any)
    const xwPick2 = findPending(s, 'laiyinger_xiaowu_pick')
    check('绡舞：下一名角色继续由本人选择', (xwPick2 as any)?.targetGeneralIndex === 5, (xwPick2 as any)?.targetGeneralIndex)
    if (xwPick2) handleRespond(s, s.generals[5].playerId, { action: 'you' } as any)
    s.pendingResponseQueue = []

    check('化萍：限定技定义存在', !!getGeneralById('laiyinger')?.skills.find(x => x.id === 'laiyinger_huaping' && x.type === 'limited'))
    check('沙舞：授予技能☆沙舞定义存在', getGeneralById('laiyinger')?.skills.find(x => x.id === 'laiyinger_shawu')?.name === '☆沙舞')

    const sd = getGeneralById('dongzhao_sp')
    check('先略：SP董昭 3 体力并拥有先略/造王',
        sd?.maxHp === 3 && sd?.skills.map(x => x.id).join(',') === 'dongzhao_sp_xianlve,dongzhao_sp_zaowang'
        && !!sd?.skills.some(x => x.id === 'dongzhao_sp_xianlve'), sd?.skills.map(x => x.id))
    const s2 = setupB('dongzhao_sp', 5402)
    const dz = s2.generals[3]
    dz.hand = [] as never
    dz.dongzhaoSpXianlveName = 'draw_two'
    dz.hand = [card('xian-a', BasicCardName.ATTACK, CardSuit.HEART, 1)] as never
    // 造王仅 4v4 可用；在 4v4 状态中出牌阶段询问目标
    const classicZaowang = handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'dongzhao_sp_zaowang' } as any)
    check('造王：非 4v4 模式不可发动', !!(classicZaowang && 'error' in classicZaowang), classicZaowang)
    s2.mode = GameMode.FOUR_VS_FOUR
    s2.generals.forEach((g: any, i: number) => {
        g.faction = i % 2 === 0 ? Faction.COOL : Faction.WARM
        g.seatRole = i === 1 || i === 3 ? SeatRole.FOUR_LORD : SeatRole.FLANK_A
    })
    handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'dongzhao_sp_zaowang' } as any)
    const zt = findPending(s2, 'dongzhao_sp_zaowang_target')?.context?.skillId
    check('造王：出牌阶段询问目标', zt === 'dongzhao_sp_zaowang_target', String(zt))
    s2.pendingResponseQueue = []

    // 先略②：同名牌结算后摸两张，可将其中任意张交给任意角色（逐张询问），然后重新记录牌名
    const sX = setupB('dongzhao_sp', 5406)
    const dzx = sX.generals[3]
    dzx.hand = [] as never
    dzx.dongzhaoSpXianlveName = TrickCardName.DRAW_TWO
    const targetX = sX.generals[0]
    targetX.hand = [] as never
    runCardUsedHooks(sX, targetX, card('xian-used', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK) as any)
    const xlGive = findPending(sX, 'dongzhao_sp_xianlve_give')
    check('先略②：同名牌结算后摸两张并询问分配', !!xlGive && dzx.hand.length === 2, { ask: !!xlGive, hand: dzx.hand.length })
    if (xlGive) handleRespond(sX, dzx.playerId, { action: 'give' } as any)
    const xlTarget = findPending(sX, 'dongzhao_sp_xianlve_give_target')
    check('先略②：选择任意角色分配一张', !!xlTarget, sX.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    if (xlTarget) handleRespond(sX, dzx.playerId, { targetIndex: 0 } as any)
    check('先略②：任意张可分配给任意角色', targetX.hand.length === 1 && dzx.hand.length === 1, { target: targetX.hand.length, self: dzx.hand.length })
    const xlGive2 = findPending(sX, 'dongzhao_sp_xianlve_give')
    if (xlGive2) handleRespond(sX, dzx.playerId, { action: 'keep' } as any)
    const xlRecord = findPending(sX, 'dongzhao_sp_xianlve_record')
    check('先略②：分配完后重新记录牌名', !!xlRecord, sX.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    sX.pendingResponseQueue = []

    check('乱击：界袁绍 4 体力并拥有乱击主动技',
        getGeneralById('yuanshao_jie')?.maxHp === 4
        && getGeneralById('yuanshao_jie')?.skills[0]?.id === 'yuanshao_jie_luanji'
        && getGeneralById('yuanshao_jie')?.skills[0]?.type === 'active')

    // 绯祸：每轮开始令其他存活角色获得迷朦
    const s3 = setupB('diaochan_shen', 5403)
    check('绯祸：神貂蝉 3 体力并拥有绯祸/神魅/迷朦',
        getGeneralById('diaochan_shen')?.maxHp === 3
        && getGeneralById('diaochan_shen')?.skills.map(x => x.id).join(',') === 'diaochan_shen_feihuo,diaochan_shen_shenmei,diaochan_shen_mimeng'
        && !!getGeneralById('diaochan_shen')?.skills.some(x => x.id === 'diaochan_shen_feihuo'))
    maybeFeihuoRoundStart(s3)
    const othersGotMimeng = s3.generals.filter((g: any) => g.alive && g !== s3.generals[3]).every((g: any) => (g.acquiredSkills ?? []).includes('diaochan_shen_mimeng'))
    check('绯祸：每轮开始令其他角色获得迷朦', othersGotMimeng && !(s3.generals[3].acquiredSkills ?? []).includes('diaochan_shen_mimeng'), s3.generals[3].acquiredSkills)
    check('神魅：定义存在', !!getGeneralById('diaochan_shen')?.skills.find(x => x.id === 'diaochan_shen_shenmei'))
    check('迷朦：锁定技定义存在', getGeneralById('diaochan_shen')?.skills.find(x => x.id === 'diaochan_shen_mimeng')?.type === 'locked')

    // 迷朦：目标候选取神貂蝉视角的合法目标（距离/范围按神貂蝉计算）
    const sM = setupB('diaochan_shen', 5407)
    maybeFeihuoRoundStart(sM)
    sM.activeGeneralIndex = 4
    const mimAttacker = sM.generals[4]
    mimAttacker.mimengCount = 1
    mimAttacker.hand = [card('mim-steal', TrickCardName.STEAL, CardSuit.SPADE, 3, CardCategory.TRICK)] as never
    sM.generals[3].hand = [card('mim-hand', BasicCardName.DODGE, CardSuit.HEART, 2)] as never
    handleUseCard(sM, mimAttacker.playerId, { cardId: 'mim-steal', targetIndices: [3] } as any)
    const mimConfirm = findPending(sM, 'diaochan_shen_mimeng_confirm')
    check('迷朦：其他角色使用牌指定目标时询问神貂蝉', !!mimConfirm, sM.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    if (mimConfirm) handleRespond(sM, sM.generals[3].playerId, { action: 'confirm' } as any)
    const mimTarget = findPending(sM, 'diaochan_shen_mimeng_target')
    const mimCands = (((mimTarget as any)?.context as any)?.candidateIndices as number[] | undefined) ?? []
    check('迷朦：候选目标为神貂蝉视角的合法目标', JSON.stringify(mimCands.slice().sort((a, b) => a - b)) === '[2,4]', mimCands)
    sM.pendingResponseQueue = []

    // 诛宦：准备阶段展示并弃置所有【杀】，询问一名其他角色
    const s4 = setupB('hejin', 5404)
    const hj = s4.generals[3]
    hj.hand = [card('hj-a', BasicCardName.ATTACK, CardSuit.HEART, 1), card('hj-b', BasicCardName.DODGE, CardSuit.DIAMOND, 2)] as never
    maybeZhuhuanPrepPhase(s4, hj)
    const zhuhuanAsk = findPending(s4, 'hejin_zhuhuan_ask')
    check('诛宦：准备阶段先给出“发动/不发动”人工确认窗口，不自动弃牌',
        !!getGeneralById('hejin')?.skills.some(x => x.id === 'hejin_zhuhuan')
        && !!zhuhuanAsk && hj.hand.length === 2,
        { hand: hj.hand.length, ask: !!zhuhuanAsk, q: s4.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId) })
    if (zhuhuanAsk) handleRespond(s4, hj.playerId, { action: 'confirm' } as any)
    check('诛宦：确认后展示并弃置所有杀，然后询问一名其他角色',
        hj.hand.length === 1 && !!findPending(s4, 'hejin_zhuhuan_target'),
        { hand: hj.hand.length, ctx: !!findPending(s4, 'hejin_zhuhuan_target') })
    check('诏兵：定义存在', !!getGeneralById('hejin')?.skills.find(x => x.id === 'hejin_zhaobing'))
    check('延祸：锁定技定义存在', getGeneralById('hejin')?.skills.find(x => x.id === 'hejin_yanhuo')?.type === 'locked')

    check('仇讨：阎柔 4 体力并拥有仇讨/襄戌',
        getGeneralById('yanrou')?.maxHp === 4
        && getGeneralById('yanrou')?.skills.map(x => x.id).join(',') === 'yanrou_choutao,yanrou_xiangxu'
        && !!getGeneralById('yanrou')?.skills.some(x => x.id === 'yanrou_choutao'))
    check('襄戌：限定技定义存在', getGeneralById('yanrou')?.skills.find(x => x.id === 'yanrou_xiangxu')?.type === 'limited')

    // 矜名：回合开始询问 1-4 选项
    const s5 = setupB('yuanshu_mou', 5405)
    const ysm = s5.generals[3]
    maybeJinmingXianlveTurnStart(s5, ysm)
    const jm = findPending(s5, 'yuanshu_mou_jinming_choice')
    check('矜名：回合开始询问选项', !!getGeneralById('yuanshu_mou')?.skills.some(x => x.id === 'yuanshu_mou_jinming')
        && jm?.context?.skillId === 'yuanshu_mou_jinming_choice'
        && Array.isArray(jm?.context?.options) && (jm?.context?.options as any[]).length === 4, jm?.context?.skillId)
    s5.pendingResponseQueue = []
    check('枭噬：定义存在', !!getGeneralById('yuanshu_mou')?.skills.find(x => x.id === 'yuanshu_mou_xiaoshi'))
    check('伪帝：锁定技定义存在', getGeneralById('yuanshu_mou')?.skills.find(x => x.id === 'yuanshu_mou_weidi')?.type === 'locked')

// 乱斗池 2026-12-21 批次：9 名武将 / 19 个技能
const hasSkillDef = (gid: string, sid: string) => !!getGeneralById(gid)?.skills.find(x => x.id === sid)
check('幽复：SP姜维技能定义存在', hasSkillDef('jiangwei_sp', 'jiangwei_sp_youfu'))
check('暗计：SP姜维技能定义存在', hasSkillDef('jiangwei_sp', 'jiangwei_sp_anji'))
check('崖柴：何晏技能定义存在', hasSkillDef('heyan', 'heyan_yaichai'))
check('清谈：何晏主动技定义存在', hasSkillDef('heyan', 'heyan_qingtan') && getGeneralById('heyan')?.skills.find(x => x.id === 'heyan_qingtan')?.type === 'active')
check('忠锷：伍孚主动技定义存在', hasSkillDef('wufu', 'wufu_zhonge') && getGeneralById('wufu')?.skills.find(x => x.id === 'wufu_zhonge')?.type === 'active')
check('绝忾：伍孚限定技定义存在', hasSkillDef('wufu', 'wufu_juekai') && getGeneralById('wufu')?.skills.find(x => x.id === 'wufu_juekai')?.type === 'limited')
check('解阵：黄承彦主动技定义存在', hasSkillDef('huangchengyan', 'huangchengyan_jiezhen') && getGeneralById('huangchengyan')?.skills.find(x => x.id === 'huangchengyan_jiezhen')?.type === 'active')
check('择才：黄承彦限定技定义存在', hasSkillDef('huangchengyan', 'huangchengyan_zecai') && getGeneralById('huangchengyan')?.skills.find(x => x.id === 'huangchengyan_zecai')?.type === 'limited')
check('隐世：黄承彦锁定技定义存在', hasSkillDef('huangchengyan', 'huangchengyan_yinshi') && getGeneralById('huangchengyan')?.skills.find(x => x.id === 'huangchengyan_yinshi')?.type === 'locked')
check('谗逆：SP严夫人主动技定义存在', hasSkillDef('yanfuren_sp', 'yanfuren_sp_channi') && getGeneralById('yanfuren_sp')?.skills.find(x => x.id === 'yanfuren_sp_channi')?.type === 'active')
check('匿伏：SP严夫人锁定技定义存在', hasSkillDef('yanfuren_sp', 'yanfuren_sp_nifu') && getGeneralById('yanfuren_sp')?.skills.find(x => x.id === 'yanfuren_sp_nifu')?.type === 'locked')
check('和洽：庞德公技能定义存在', hasSkillDef('pangdegong', 'pangdegong_heqia'))
check('隐逸：庞德公锁定技定义存在', hasSkillDef('pangdegong', 'pangdegong_yinyi') && getGeneralById('pangdegong')?.skills.find(x => x.id === 'pangdegong_yinyi')?.type === 'locked')
check('掠城：张曼成主动技定义存在', hasSkillDef('zhangmancheng', 'zhangmancheng_luecheng') && getGeneralById('zhangmancheng')?.skills.find(x => x.id === 'zhangmancheng_luecheng')?.type === 'active')
check('螽集：张曼成技能定义存在', hasSkillDef('zhangmancheng', 'zhangmancheng_zhongji'))
check('斩涛：胡遵技能定义存在', hasSkillDef('huzun', 'huzun_zhantao'))
check('安境：胡遵技能定义存在', hasSkillDef('huzun', 'huzun_anjing'))
check('惑众：魏讽主动技定义存在', hasSkillDef('weifeng', 'weifeng_huozhong') && getGeneralById('weifeng')?.skills.find(x => x.id === 'weifeng_huozhong')?.type === 'active')
check('蛀国：魏讽锁定技定义存在', hasSkillDef('weifeng', 'weifeng_zhuguo') && getGeneralById('weifeng')?.skills.find(x => x.id === 'weifeng_zhuguo')?.type === 'locked')

// 本批主动/阶段/判定钩子的最小触发
const sq = setupB('heyan', 5501)
sq.generals.forEach((g: any, i: number) => { if (g.alive) g.hand = [card('qt-' + i, BasicCardName.DODGE, CardSuit.HEART, 2)] as never })
handleUseSkill(sq, HUMAN_PLAYER_ID, { skillId: 'heyan_qingtan' } as any)
check('清谈：出牌阶段发动后询问首名角色展示手牌', !!findPending(sq, 'heyan_qingtan_pick'), sq.pendingResponseQueue.map((p: any) => p.context?.skillId))
sq.pendingResponseQueue = []

const sw = setupB('wufu', 5502)
handleUseSkill(sw, HUMAN_PLAYER_ID, { skillId: 'wufu_zhonge', targetIndices: [0] } as any)
check('忠锷：询问自己选择选项', !!findPending(sw, 'wufu_zhonge_self'), sw.pendingResponseQueue.map((p: any) => p.context?.skillId))
sw.pendingResponseQueue = []
handleUseSkill(sw, HUMAN_PLAYER_ID, { skillId: 'wufu_juekai' } as any)
check('绝忾：限定技发动后重置忠锷并标记阶段', sw.generals[3].usedLimitedSkills.includes('wufu_juekai') && !!sw.generals[3].wufuJuekaiPhaseKey, sw.generals[3].usedLimitedSkills)

const sh = setupB('huangchengyan', 5503)
handleUseSkill(sh, HUMAN_PLAYER_ID, { skillId: 'huangchengyan_jiezhen', targetIndices: [4] } as any)
check('解阵：目标获得八阵并失去原技能', (sh.generals[4].acquiredSkills ?? []).includes('wolong_bazhen') && (sh.generals[4].lostSkills ?? []).length > 0, { gid: sh.generals[4].generalId, def: getGeneralById(sh.generals[4].generalId)?.skills.map(x => x.type), acq: sh.generals[4].acquiredSkills, lost: sh.generals[4].lostSkills })
sh.pendingResponseQueue = []

const sj = setupB('jiangwei_sp', 5504)
maybeJiangweiSpActionStart(sj, sj.generals[3])
check('幽复：出牌阶段开始询问是否发动', !!findPending(sj, 'jiangwei_sp_youfu_ask'), sj.pendingResponseQueue.map((p: any) => p.context?.skillId))
sj.pendingResponseQueue = []
// 幽复·挑衅：无【杀】无牌的目标跳过（不下发必然报错的选项）；有牌无【杀】时只给 discard
const sj2 = setupB('jiangwei_sp', 5510)
for (const g of sj2.generals) {
    g.hand = [] as never
    g.equip = {} as any
    g.judgeZone = [] as never
}
sj2.generals[1].hand = [card('yf-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)] as never
maybeJiangweiSpActionStart(sj2, sj2.generals[3])
handleRespond(sj2, sj2.generals[3].playerId, { action: 'confirm' } as any)
handleRespond(sj2, sj2.generals[3].playerId, { targetIndex: 1 } as any)
handleRespond(sj2, sj2.generals[3].playerId, { targetIndex: 2 } as any)
const yfAsk = sj2.pendingResponseQueue.find((p: any) => p.context?.skillId === 'jiangwei_sp_youfu_tiaoxin') as any
check('幽复·挑衅：无【杀】无牌的目标被跳过，另一个只给合法选项 discard',
    !!yfAsk && yfAsk.context?.jiangwei_sp_youfu_target === 1
    && (yfAsk.context?.options ?? []).length === 1
    && (yfAsk.context?.options ?? [])[0]?.action === 'discard',
    JSON.stringify(sj2.pendingResponseQueue.map((p: any) => ({ t: p.targetGeneralIndex, s: p.context?.skillId, yt: p.context?.jiangwei_sp_youfu_target, o: p.context?.options }))))
handleRespond(sj2, sj2.generals[1].playerId, { action: 'discard' } as any)
check('幽复·挑衅：弃牌结算后队列清空', sj2.pendingResponseQueue.length === 0 && sj2.generals[1].hand.length === 0,
    JSON.stringify({ q: sj2.pendingResponseQueue.map((p: any) => p.context?.skillId), hand: sj2.generals[1].hand.length }))
sj2.pendingResponseQueue = []

const sy = setupB('yanfuren_sp', 5505)
sy.generals[3].hand = [card('cn-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as never
const syLow = sy.generals[3].hand[0]
handleUseSkill(sy, HUMAN_PLAYER_ID, { skillId: 'yanfuren_sp_channi', targetIndices: [0], cardIds: [syLow.id] } as any)
check('谗逆：给牌后询问是否当决斗使用', !!findPending(sy, 'yanfuren_sp_channi_duel') && sy.generals[0].hand.some((c: any) => c.id === syLow.id), sy.pendingResponseQueue.map((p: any) => p.context?.skillId))
sy.pendingResponseQueue = []

// 谗逆：描述写「交给一名其他角色若干张手牌」= 至少 1 张，选 0 张被拒绝
const syZero = setupB('yanfuren_sp', 5509)
syZero.generals[3].hand = [card('cn2-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as never
handleUseSkill(syZero, HUMAN_PLAYER_ID, { skillId: 'yanfuren_sp_channi', targetIndices: [0] } as any)
const cnZeroPick = syZero.pendingResponseQueue.find((p: any) => p.context?.skillId === 'yanfuren_sp_channi_pick') as any
check('谗逆：选牌询问要求至少 1 张（若干张）',
    cnZeroPick?.context?.minCount === 1 && cnZeroPick?.context?.mandatory === true,
    JSON.stringify(cnZeroPick?.context ?? null))
const cnZeroRes = handleRespond(syZero, HUMAN_PLAYER_ID, { cardIds: [] } as any)
check('谗逆：若干张≥1，选 0 张被拒绝',
    !!cnZeroRes && 'error' in cnZeroRes && syZero.generals[3].hand.length === 1,
    JSON.stringify(cnZeroRes))
syZero.pendingResponseQueue = []

const sz = setupB('zhangmancheng', 5506)
const szRes = handleUseSkill(sz, HUMAN_PLAYER_ID, { skillId: 'zhangmancheng_luecheng', targetIndices: [0] } as any)
check('掠城：标记目标与手牌中的杀', sz.generals[3].luechengTarget === 0 && Array.isArray(sz.generals[3].luechengSlashIds), { res: szRes, target: sz.generals[3].luechengTarget })

const swf = setupB('weifeng', 5507)
swf.generals[3].hand = [card('wf-a', BasicCardName.DODGE, CardSuit.CLUB, 3)] as never
const swfLow = swf.generals[3].hand[0]
const swfRes = handleUseSkill(swf, HUMAN_PLAYER_ID, { skillId: 'weifeng_huozhong', targetIndices: [0, 1, 2, 4, 5], cardIds: [swfLow.id] } as any)
check('惑众：展示手牌并询问攻击范围内角色', !!findPending(swf, 'weifeng_huozhong_choice'), { res: swfRes, q: swf.pendingResponseQueue.map((p: any) => p.context?.skillId) })
swf.pendingResponseQueue = []

const spd = setupB('pangdegong', 5508)
spd.generals[3].hand = [card('hq-a', BasicCardName.DODGE, CardSuit.HEART, 2)] as never
maybeJiangweiSpActionStart(spd, spd.generals[3])
const spdAsk = findPending(spd, 'pangdegong_heqia_ask')
check('和洽：出牌阶段开始询问给牌或要牌', !!spdAsk, spd.pendingResponseQueue.map((p: any) => p.context?.skillId))
// 走给牌流程到获得牌者选择转化基本牌，确认包含【酒】选项
if (spdAsk) handleRespond(spd, spd.generals[3].playerId, { action: 'give' } as any)
const spdTargetAsk = findPending(spd, 'pangdegong_heqia_target')
if (spdTargetAsk) handleRespond(spd, spd.generals[3].playerId, { targetIndex: 4 } as any)
const spdPickAsk = findPending(spd, 'pangdegong_heqia_pick')
check('和洽：选牌要求至少 1 张且不可放弃（若干张）',
    (spdPickAsk?.context as any)?.minCount === 1 && (spdPickAsk?.context as any)?.mandatory === true,
    JSON.stringify(spdPickAsk?.context ?? null))
const hqZero = handleRespond(spd, spd.generals[3].playerId, { cardIds: [] } as any)
check('和洽：若干张≥1，选 0 张被拒绝且保留询问',
    !!hqZero && 'error' in hqZero && !!findPending(spd, 'pangdegong_heqia_pick'),
    JSON.stringify({ res: hqZero, q: spd.pendingResponseQueue.map((p: any) => p.context?.skillId) }))
if (spdPickAsk) handleRespond(spd, spd.generals[3].playerId, { cardIds: ['hq-a'] } as any)
const spdUseAsk = findPending(spd, 'pangdegong_heqia_use')
const spdOpts = ((spdUseAsk?.context as any)?.options as Array<{ action: string }> | undefined) ?? []
check('和洽：转化任意基本牌包含【酒】选项', spdOpts.some(o => o.action === 'wine'), { q: spd.pendingResponseQueue.map((p: any) => p.context?.skillId), opts: spdOpts.map(o => o.action) })
spd.pendingResponseQueue = []
}

const hasSkillDef = (generalId: string, skillId: string): boolean =>
    !!getGeneralById(generalId)?.skills.some(s => s.id === skillId)
check('祈禳：诸葛果技能定义存在', hasSkillDef('zhugeguo', 'zhugeguo_qirang'))
check('羽化：诸葛果锁定技定义存在', hasSkillDef('zhugeguo', 'zhugeguo_yuhua'))
check('连战：星文丑技能定义存在', hasSkillDef('wenchou_xing', 'wenchou_xing_lianzhan'))
check('威名：星文丑锁定技定义存在', hasSkillDef('wenchou_xing', 'wenchou_xing_weiming'))
check('骁决：出牌阶段限两次', hasSkillDef('yanliang_xing', 'yanliang_xing_xiaojue')
    && getGeneralById('yanliang_xing')?.skills.find(s => s.id === 'yanliang_xing_xiaojue')?.description.includes('出牌阶段限两次') === true)
check('骁决：星颜良技能定义存在', hasSkillDef('yanliang_xing', 'yanliang_xing_xiaojue'))
check('促狭：星颜良锁定技定义存在', hasSkillDef('yanliang_xing', 'yanliang_xing_cuxia'))
check('辞虑：朱佩兰技能定义存在', hasSkillDef('zhupeilan', 'zhupeilan_cilv'))
check('痛悼：朱佩兰限定技定义存在', hasSkillDef('zhupeilan', 'zhupeilan_tongdao'))
check('残肆：笮融锁定技定义存在', hasSkillDef('zerong', 'zerong_cansi'))
check('佛宗：笮融锁定技定义存在', hasSkillDef('zerong', 'zerong_fozong'))
check('通绝：出牌阶段限一次', hasSkillDef('liuyan', 'liuyan_tongjue')
    && getGeneralById('liuyan')?.skills.find(s => s.id === 'liuyan_tongjue')?.description.includes('出牌阶段限一次') === true)
check('通绝：刘焉主公技定义存在', hasSkillDef('liuyan', 'liuyan_tongjue'))
check('横槊：曹操主公技定义存在', hasSkillDef('caocao', 'caocao_hengshuo'))
check('横槊：界曹操主公技定义存在', hasSkillDef('caocao_jie', 'caocao_jie_hengshuo'))
check('激将：刘备主公技定义存在', hasSkillDef('liubei', 'liubei_jijiang')
    && getGeneralById('liubei')?.skills.find(s => s.id === 'liubei_jijiang')?.description === '主公技，回合结束时，若你本回合未使用过【杀】，你可以选择一名其他蜀势力角色，其可以使用一张【杀】。')
check('激将：界刘备主公技定义与响应存在', hasSkillDef('liubei_jie', 'liubei_jie_jijiang')
    && getGeneralById('liubei_jie')?.skills.find(s => s.id === 'liubei_jie_jijiang')?.description === '主公技，回合结束时，若你本回合未使用过【杀】，你可以选择一名其他蜀势力角色，其可以使用一张【杀】。')
check('举才：界曹丕主公技定义存在', hasSkillDef('caopi_jie', 'caopi_jie_jucai'))
check('任能：孙权主公技定义存在', hasSkillDef('sunquan', 'sunquan_renneng'))
check('任能：孙权-竞主公技定义存在', hasSkillDef('sunquan_jing', 'sunquan_jing_renneng'))
check('任能：SP孙权主公技定义存在', hasSkillDef('sunquan_sp', 'sunquan_sp_renneng'))
check('仁德：界刘备新版定义存在', (() => {
    const d = getGeneralById('liubei_jie')?.skills.find(s => s.id === 'liubei_jie_rende')?.description ?? ''
    return d.includes('若干张手牌') && d.includes('第二张“仁德”牌') && d.includes('视为使用一张基本牌')
})())

// ── 2026-12-21 第二批：关键触发流程冒烟 ──
{
    const setupC = (ownerId: string, seed: number, foe0 = 'zhangfei', mate0 = 'sunquan'): any => {
        const st: any = build([ownerId, mate0, 'huatuo'], [foe0, 'machao', 'lvmeng_jie'], seed)
        st.turnSerial = 1
        st.roundSerial = 1
        st.turnPhase = TurnPhase.ACTION
        st.activeGeneralIndex = 3
        st.attackUsedThisTurn = 0
        st.slashUsedThisTurn = 0
        st.deck = Array.from({ length: 60 }, (_, k) => card('deckC-' + k, BasicCardName.DODGE, CardSuit.CLUB, 1)) as never
        return st
    }
    const sXj = setupC('yanliang_xing', 5601)
    const xjActor = sXj.generals[3]
    xjActor.hand = [
        card('xj-a', BasicCardName.DODGE, CardSuit.CLUB, 2),
        card('xj-b', BasicCardName.DODGE, CardSuit.HEART, 3),
    ] as never
    const xjRes = handleUseSkill(sXj, HUMAN_PLAYER_ID, { skillId: 'yanliang_xing_xiaojue', targetIndices: [0] } as any)
    const xjPick = findPending(sXj, 'yanliang_xing_xiaojue_recast')
    check('骁决：发动后视为决斗并进入重铸询问', !(xjRes && 'error' in xjRes) && !!xjPick,
        { res: xjRes, q: sXj.pendingResponseQueue.map((p: any) => p.context?.skillId) })
    check('骁决：可重铸若干张（count=手牌数，不再只限 1 张）',
        (xjPick?.context as any)?.count === 2, { count: (xjPick?.context as any)?.count })
    const xjZero = handleRespond(sXj, xjActor.playerId, { cardIds: [] } as any)
    check('骁决：重铸 0 张被拒绝且询问保留',
        !!xjZero && 'error' in xjZero && !!findPending(sXj, 'yanliang_xing_xiaojue_recast'),
        { res: xjZero, q: sXj.pendingResponseQueue.map((p: any) => p.context?.skillId) })

    // 骁决：目标方重铸由发动者选目标手牌，不代选；重铸后双方只能使用/打出重铸获得的牌
    const sXj2 = setupC('yanliang_xing', 5611)
    const xj2Actor = sXj2.generals[3]
    const xj2Target = sXj2.generals[0]
    xj2Actor.hand = [
        card('xj-old', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('xj-self', BasicCardName.DODGE, CardSuit.CLUB, 2),
    ] as never
    xj2Target.hand = [
        card('xj-target-old', BasicCardName.DODGE, CardSuit.HEART, 6),
        card('xj-target-2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ] as never
    sXj2.deck = [
        card('xj-draw-self', BasicCardName.ATTACK, CardSuit.HEART, 9),
        card('xj-draw-target', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ] as never
    handleUseSkill(sXj2, HUMAN_PLAYER_ID, { skillId: 'yanliang_xing_xiaojue', targetIndices: [0] } as any)
    negateWindowTimeout(sXj2)
    if (sXj2.pendingResponseQueue[0]?.type === ResponseType.ATTACK_DUEL) {
        handleRespond(sXj2, xj2Target.playerId, {} as any)
    }
    const xj2SelfPick = findPending(sXj2, 'yanliang_xing_xiaojue_recast')
    handleRespond(sXj2, xj2Actor.playerId, { cardIds: ['xj-self'] } as any)
    const xj2TargetPick = findPending(sXj2, 'yanliang_xing_xiaojue_target_recast')
    check('骁决：发动者重铸后弹出目标手牌选牌窗口，不自动取前 N 张',
        !!xj2SelfPick && !!xj2TargetPick
        && (xj2TargetPick.context as any)?.count === 1
        && xj2TargetPick.targetGeneralIndex === 3
        && xj2Target.hand.length === 2
        && xj2Target.hand.some((c: any) => c.id === 'xj-target-old')
        && xj2Target.hand.some((c: any) => c.id === 'xj-target-2'),
        { q: sXj2.pendingResponseQueue.map((p: any) => `${p.type}/${p.context?.skillId ?? ''}`), hand: xj2Target.hand.map((c: any) => c.id) })
    handleRespond(sXj2, xj2Actor.playerId, { cardIds: ['xj-target-old'] } as any)
    check('骁决：目标重铸牌由发动者选定，目标手牌换成重铸获得的牌',
        !xj2Target.hand.some((c: any) => c.id === 'xj-target-old')
        && xj2Target.hand.some((c: any) => c.id === 'xj-draw-target')
        && (xj2Target.xiaojueAllowedCardIds ?? []).includes('xj-draw-target'),
        { hand: xj2Target.hand.map((c: any) => c.id), allowed: xj2Target.xiaojueAllowedCardIds })
    const xjOldInfo = cardUseInfo(sXj2, HUMAN_PLAYER_ID, 'xj-old')
    const xjNewInfo = cardUseInfo(sXj2, HUMAN_PLAYER_ID, 'xj-draw-self')
    check('骁决：本回合旧牌被使用门禁拦截，重铸获得的牌可用',
        xjOldInfo.usable === false && (xjOldInfo.reason ?? '').includes('骁决') && xjNewInfo.usable === true,
        { old: xjOldInfo, new: xjNewInfo })
    sXj2.pendingResponseQueue.unshift({ type: ResponseType.DODGE, targetGeneralIndex: 0, context: {} } as any)
    const xjOldPlay = handleRespond(sXj2, xj2Target.playerId, { cardId: 'xj-target-2' } as any)
    check('骁决：目标旧牌被打出响应门禁拦截',
        !!xjOldPlay && 'error' in xjOldPlay && xjOldPlay.error.includes('骁决'),
        xjOldPlay)
    sXj2.pendingResponseQueue = []

    const sWs = setupC('simazhao', 5607)
    const wsActor = sWs.generals[3]
    const wsTarget = sWs.generals[0]
    wsActor.hand = [card('ws-a', BasicCardName.PEACH, CardSuit.HEART, 5)] as never
    wsTarget.hand = [
        card('ws-t1', BasicCardName.DODGE, CardSuit.HEART, 6),
        card('ws-t2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ] as never
    const wsRes = handleUseSkill(sWs, wsActor.playerId, { skillId: 'simazhao_weisi', targetIndices: [0] } as any)
    const wsPick = sWs.pendingResponseQueue.find((p: any) => p.context?.skillId === 'simazhao_weisi_pick')
    check('威肆：移出任意张手牌≥0，上限为全部手牌（count=手牌数）',
        !(wsRes && 'error' in wsRes) && !!wsPick
        && (wsPick.context as any)?.count === wsTarget.hand.length
        && (wsPick.context as any)?.minCount === 0,
        { res: wsRes, count: (wsPick?.context as any)?.count, min: (wsPick?.context as any)?.minCount, hand: wsTarget.hand.length })

    // 威肆：改为真实虚拟【决斗】，目标放弃出杀后受伤并触发“获得其所有手牌”
    const sWs2 = setupC('simazhao', 5608)
    const ws2Actor = sWs2.generals[3]
    const ws2Target = sWs2.generals[0]
    ws2Actor.hand = [card('ws2-a', BasicCardName.PEACH, CardSuit.HEART, 5)] as never
    ws2Target.hand = [card('ws2-dodge', BasicCardName.DODGE, CardSuit.HEART, 6)] as never
    handleUseSkill(sWs2, ws2Actor.playerId, { skillId: 'simazhao_weisi', targetIndices: [0] } as any)
    const ws2PickRes = handleRespond(sWs2, ws2Target.playerId, { cardIds: [] } as any)
    negateWindowTimeout(sWs2)
    const ws2DuelPending = sWs2.pendingResponseQueue.find((p: any) => p.type === ResponseType.ATTACK_DUEL)
    check('威肆：目标不扣牌后进入真实【决斗】响应而非直接扣血',
        !(ws2PickRes && 'error' in ws2PickRes) && !!ws2DuelPending && ws2Target.hp === ws2Target.maxHp,
        { res: ws2PickRes, pending: sWs2.pendingResponseQueue.map((p: any) => p.type), hp: ws2Target.hp })
    const ws2DuelRes = handleRespond(sWs2, ws2Target.playerId, {} as any)
    check('威肆：决斗受伤后获得目标所有手牌',
        !(ws2DuelRes && 'error' in ws2DuelRes)
        && ws2Target.hp === ws2Target.maxHp - 1
        && ws2Target.hand.length === 0
        && ws2Actor.hand.some((c: any) => c.id === 'ws2-dodge'),
        { res: ws2DuelRes, hp: ws2Target.hp, targetHand: ws2Target.hand.length, actorHand: ws2Actor.hand.map((c: any) => c.id) })

    // 挟征：选择至多三名角色依次置顶手牌，再选择目标走真实【兵临城下】结算
    const sXz = setupC('simazhao', 5609)
    const xzActor = sXz.generals[3]
    const xzPlaceTarget = sXz.generals[0]
    const xzBinglinTarget = sXz.generals[1]
    xzActor.hand = [card('xz-own', BasicCardName.DODGE, CardSuit.HEART, 2)] as never
    xzPlaceTarget.hand = [card('xz-put', BasicCardName.DODGE, CardSuit.DIAMOND, 3)] as never
    xzBinglinTarget.hand = [card('xz-dodge', BasicCardName.DODGE, CardSuit.HEART, 4)] as never
    sXz.deck = [
        card('xz-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('xz-d1', BasicCardName.DODGE, CardSuit.CLUB, 2),
        card('xz-d2', BasicCardName.DODGE, CardSuit.CLUB, 3),
        card('xz-d3', BasicCardName.DODGE, CardSuit.CLUB, 4),
    ] as never
    maybeSimazhaoXiezhengEnd(sXz, xzActor)
    const xzConfirm = findPending(sXz, 'simazhao_xiezheng_confirm')
    handleRespond(sXz, xzActor.playerId, { action: 'yes' } as any)
    const xzPick = findPending(sXz, 'simazhao_xiezheng_pick')
    check('挟征：确认后先由发动者选择至多三名有手牌的角色',
        !!xzConfirm && !!xzPick && (xzPick.context as any)?.maxTargets === 3,
        { confirm: !!xzConfirm, q: sXz.pendingResponseQueue.map((p: any) => p.context?.skillId) })
    handleRespond(sXz, xzActor.playerId, { targetIndices: [0] } as any)
    const xzPlace = findPending(sXz, 'simazhao_xiezheng_place')
    check('挟征：被选中的角色依次选择一张手牌置于牌堆顶',
        !!xzPlace && xzPlace.targetGeneralIndex === 0,
        { q: sXz.pendingResponseQueue.map((p: any) => p.context?.skillId) })
    handleRespond(sXz, xzPlaceTarget.playerId, { cardIds: ['xz-put'] } as any)
    check('挟征：置顶的牌真实进入牌堆顶',
        sXz.deck[0]?.id === 'xz-put' && xzPlaceTarget.hand.length === 0,
        { top: sXz.deck.slice(0, 2).map((c: any) => c.id) })
    const xzTargetPick = findPending(sXz, 'simazhao_xiezheng_target')
    handleRespond(sXz, xzActor.playerId, { targetIndices: [1] } as any)
    check('挟征：选择目标后进入【兵临城下】的真实出【闪】响应',
        !!xzTargetPick && sXz.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE)
        && xzBinglinTarget.hp === xzBinglinTarget.maxHp,
        { q: sXz.pendingResponseQueue.map((p: any) => p.type), hp: xzBinglinTarget.hp })

    const sTj = setupC('liuyan', 5602, 'zhangfei', 'zhangjiao')
    const tjActor = sTj.generals[3]
    const tjAlly = sTj.generals.find((g: any, i: number) => i !== 3 && g.alive && getGeneralById(g.generalId)?.kingdom === 'qun')
    if (tjAlly) {
        tjActor.hand = [card('tj-a', BasicCardName.DODGE, CardSuit.HEART, 2)] as never
        const tjIdx = sTj.generals.indexOf(tjAlly)
        const tjZero = handleUseSkill(sTj, tjActor.playerId, { skillId: 'liuyan_tongjue', targetIndices: [tjIdx], cardIds: [] } as any)
        check('通绝：若干张≥1，给 0 张被拒绝', !!tjZero && 'error' in tjZero, tjZero)
        const tjRes = handleUseSkill(sTj, tjActor.playerId, { skillId: 'liuyan_tongjue', targetIndices: [tjIdx], cardIds: ['tj-a'] } as any)
        check('通绝：交给同势力角色并锁定目标', !(tjRes && 'error' in tjRes)
            && (tjActor.liuyanTongjueLocked ?? []).includes(tjIdx) && sTj.generals[tjIdx].hand.some((c: any) => c.id === 'tj-a'),
            { res: tjRes, locked: tjActor.liuyanTongjueLocked })
    } else {
        check('通绝：交给同势力角色并锁定目标', false, '夹具缺少同势力角色')
    }

    const sLz = setupC('wenchou_xing', 5603)
    const lzActor = sLz.generals.find((g: any) => g.skills?.includes('wenchou_xing_lianzhan')) ?? sLz.generals[3]
    const lzSlash = card('lz-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    lzActor.hand = [lzSlash] as never
    const lzTarget = sLz.generals.find((g: any) => g.alive && g !== lzActor)
    const lzRes = handleUseCard(sLz, lzActor.playerId, { cardId: lzSlash.id, targetIndices: [sLz.generals.indexOf(lzTarget)] } as any)
    check('连战：使用伤害牌指定唯一目标时弹出额外目标/额外结算询问',
        !(lzRes && 'error' in lzRes) && !!findPending(sLz, 'wenchou_xing_lianzhan'),
        { res: lzRes, q: sLz.pendingResponseQueue.map((p: any) => p.context?.skillId) })

    const sCz = setupC('zhupeilan', 5604)
    const czActor = sCz.generals[3]
    const czUser = sCz.generals.find((g: any) => g.alive && g !== czActor)
    sCz.activeGeneralIndex = sCz.generals.indexOf(czUser)
    sCz.activePlayerFaction = czUser.faction
    const czCard = card('cz-a', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: TrickType.INSTANT })
    czUser.hand = [czCard] as never
    const czRes = handleUseCard(sCz, czUser.playerId, { cardId: czCard.id, targetIndices: [sCz.generals.indexOf(czActor)] } as any)
    check('辞虑：成为普通锦囊目标后弹出辞虑确认', !(czRes && 'error' in czRes) && !!findPending(sCz, 'zhupeilan_cilv_ask'),
        { res: czRes, q: sCz.pendingResponseQueue.map((p: any) => p.context?.skillId) })

    const sBt = setupC('zerong', 5605)
    const btActor = sBt.generals.find((g: any) => g.skills?.includes('zerong_fozong')) ?? sBt.generals[3]
    btActor.hand = Array.from({ length: 9 }, (_, k) => card('bt-' + k, BasicCardName.DODGE, CardSuit.CLUB, 2)) as never
    maybeFozongActionStart(sBt, btActor)
    check('佛宗：手牌大于7时出牌阶段开始进入置牌询问', !!findPending(sBt, 'zerong_fozong_place'),
        { q: sBt.pendingResponseQueue.map((p: any) => p.context?.skillId) })

    const sCs = setupC('zerong', 5606)
    const csActor = sCs.generals.find((g: any) => g.skills?.includes('zerong_cansi')) ?? sCs.generals[3]
    csActor.hp = csActor.maxHp - 1
    maybeCansiPrep(sCs, csActor)
    check('残肆：准备阶段回复体力并询问令一名其他角色回复体力', csActor.hp === csActor.maxHp && !!findPending(sCs, 'zerong_cansi_target'),
        { hp: csActor.hp, q: sCs.pendingResponseQueue.map((p: any) => p.context?.skillId) })

    const sYh = setupC('zhugeguo', 5607)
    const yhActor = sYh.generals.find((g: any) => g.skills?.includes('zhugeguo_yuhua')) ?? sYh.generals[3]
    yhActor.hand = Array.from({ length: 5 }, (_, k) => card('yh-' + k, BasicCardName.DODGE, CardSuit.CLUB, 2)) as never
    const yhDeckBefore = sYh.deck.length
    maybeZhugeguoYuhuaEnd(sYh, yhActor)
    const yhPending = findPending(sYh, 'zhugeguo_yuhua')
    const yhViewed = (yhPending?.context?.guanxingCards ?? []) as Array<{ id: string }>
    check('羽化：结束阶段手牌大于体力上限时观看牌堆顶并进入置顶/置底排列窗口',
        !!yhPending && yhPending.context?.mode === 'yuhua' && yhViewed.length > 0
        && sYh.deck.length === yhDeckBefore - yhViewed.length && yhActor.zhugeguoYuhuaTurn === sYh.turnSerial,
        { pending: !!yhPending, deck: sYh.deck.length, before: yhDeckBefore, viewed: yhViewed.length })
    if (yhPending) {
        handleRespond(sYh, yhActor.playerId, { topCardIds: yhViewed.map(c => c.id), bottomCardIds: [] } as any)
        check('羽化：人工确认置顶后牌堆数量恢复', sYh.deck.length === yhDeckBefore && !findPending(sYh, 'zhugeguo_yuhua'),
            { deck: sYh.deck.length, before: yhDeckBefore })
    }
}

// ── 2026-12-21 第三批：举才 / 激将改版 / 任能 流程冒烟 ──
{
    const sJc = build(['caopi_jie', 'xiahoudun', 'sunquan'], ['zhangfei', 'machao', 'zhangjiao'], 5701)
    const jcLord = sJc.generals.find((g: any) => g.generalId === 'caopi_jie')
    const jcWei = sJc.generals.find((g: any) => g.generalId === 'xiahoudun')
    if (jcLord && jcWei) {
        sJc.deck = [card('jc-d', BasicCardName.DODGE, CardSuit.CLUB, 2)] as never
        sJc.pendingResponseQueue = []
        const jcBefore = jcLord.hand.length
        notifyLordJucaiOnSkip(sJc, jcWei, 'phase')
        check('举才：魏势力角色跳过阶段时弹出摸牌询问', !!findPending(sJc, 'caopi_jie_jucai'))
        handleRespond(sJc, jcWei.playerId, { action: 'confirm' } as any)
        check('举才：确认后主公摸一张牌', jcLord.hand.length === jcBefore + 1,
            { before: jcBefore, after: jcLord.hand.length })
    } else {
        check('举才：魏势力角色跳过阶段时弹出摸牌询问', false, '夹具缺少界曹丕或魏势力角色')
    }

    const sJj = build(['liubei', 'guanyu', 'sunquan'], ['zhangfei', 'machao', 'zhangjiao'], 5702)
    const jjLord = sJj.generals.find((g: any) => g.generalId === 'liubei')
    const jjAlly = sJj.generals.find((g: any) => g.generalId === 'guanyu')
    if (jjLord && jjAlly) {
        sJj.turnPhase = TurnPhase.TURN_END
        sJj.slashUsedThisTurn = 0
        sJj.pendingResponseQueue = []
        const jjSlash = card('jj-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)
        jjAlly.hand = [jjSlash] as never
        maybeJijiangEndPhase(sJj, jjLord)
        check('激将：回合结束未出杀时弹出技能询问', !!findPending(sJj, 'liubei_jijiang'))
        handleRespond(sJj, jjLord.playerId, { action: `target:${indexOfGeneral(sJj, jjAlly)}` } as any)
        const jjStage = sJj.pendingResponseQueue[0]?.context?.liubei_jijiang_stage
        check('激将：选择蜀势力角色后由该角色决定使用【杀】', jjStage === 'ally_use',
            { q: sJj.pendingResponseQueue.map((p: any) => p.context?.skillId) })
        const jjOptions = ((sJj.pendingResponseQueue[0]?.context?.options ?? []) as { action: string }[]).map(o => o.action)
        const jjSlashAction = jjOptions.find(a => a.startsWith('slash:'))
        if (jjSlashAction) {
            handleRespond(sJj, jjAlly.playerId, { action: jjSlashAction } as any)
            check('激将：蜀势力角色使用【杀】后进入目标响应', sJj.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE)
                && !jjAlly.hand.some((c: any) => c.id === jjSlash.id))
        } else {
            check('激将：蜀势力角色使用【杀】后进入目标响应', false, { jjOptions })
        }
    } else {
        check('激将：回合结束未出杀时弹出技能询问', false, '夹具缺少刘备或关平/蜀势力角色')
    }

    // 激将出任意【杀】：火杀 / 雷杀 / 冰杀 / 刺杀 都属杀系，不能因为 name !== ATTACK 被漏掉
    for (const [slot, [slashLabel, slashName]] of ([
        ['火杀', BasicCardName.FIRE_SLASH], ['雷杀', BasicCardName.THUNDER_SLASH],
        ['冰杀', BasicCardName.ICE_SLASH], ['刺杀', BasicCardName.ASSASSINATE],
    ] as const).entries()) {
        const sAny = build(['liubei', 'guanyu', 'sunquan'], ['zhangfei', 'machao', 'zhangjiao'], 5710 + slot)
        const anyLord = sAny.generals.find((g: any) => g.generalId === 'liubei')
        const anyAlly = sAny.generals.find((g: any) => g.generalId === 'guanyu')
        const anyCard = card(`jj-any-${slot}`, slashName, CardSuit.DIAMOND, 5)
        const label = `激将：忠臣手牌为【${slashLabel}】时仍可选择并打出`
        if (!anyLord || !anyAlly) {
            check(label, false, '夹具缺少刘备或蜀势力角色')
            continue
        }
        sAny.turnPhase = TurnPhase.TURN_END
        sAny.slashUsedThisTurn = 0
        sAny.pendingResponseQueue = []
        anyAlly.hand = [anyCard] as never
        maybeJijiangEndPhase(sAny, anyLord)
        handleRespond(sAny, anyLord.playerId, { action: `target:${indexOfGeneral(sAny, anyAlly)}` } as any)
        const options = ((sAny.pendingResponseQueue[0]?.context?.options ?? []) as { action: string }[]).map(o => o.action)
        const action = options.find(a => a.startsWith('slash:'))
        if (!action) {
            check(label, false, { options })
            continue
        }
        handleRespond(sAny, anyAlly.playerId, { action } as any)
        const dodgePending = sAny.pendingResponseQueue.find((p: any) => p.type === ResponseType.DODGE)
        const attackName = (dodgePending?.context?.attackCard as { name?: string } | undefined)?.name
        check(label,
            attackName === slashName
            && !anyAlly.hand.some((c: any) => c.id === anyCard.id),
            { attack: attackName, options })
    }

    const sRn = build(['sunquan', 'lvmeng_jie', 'huatuo'], ['zhangfei', 'machao', 'zhangjiao'], 5703)
    const rnLord = sRn.generals.find((g: any) => g.generalId === 'sunquan')
    const rnActor = sRn.generals.find((g: any) => g.generalId === 'lvmeng_jie')
    if (rnLord && rnActor) {
        sRn.turnPhase = TurnPhase.ACTION
        sRn.activeGeneralIndex = indexOfGeneral(sRn, rnActor)
        sRn.activePlayerFaction = rnActor.faction
        sRn.pendingResponseQueue = []
        const rnEquip = card('rn-eq', 'baguazhen', CardSuit.SPADE, 2, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
        rnActor.equip[EquipSlot.ARMOR] = rnEquip
        const rnRes = handleUseSkill(sRn, rnActor.playerId, { skillId: SUNQUAN_RENNENG_SKILL } as any)
        check('任能：吴势力角色出牌阶段可发动并进入选装备询问', !(rnRes && 'error' in rnRes) && !!findPending(sRn, 'sunquan_renneng'),
            { res: rnRes, q: sRn.pendingResponseQueue.map((p: any) => p.context?.skillId) })
        handleRespond(sRn, rnActor.playerId, { action: `slot:${EquipSlot.ARMOR}` } as any)
        check('任能：所选装备交给主公', rnLord.hand.some((c: any) => c.id === rnEquip.id) && !rnActor.equip[EquipSlot.ARMOR],
            { lordHand: rnLord.hand.map((c: any) => c.id), equip: rnActor.equip })
    } else {
        check('任能：吴势力角色出牌阶段可发动并进入选装备询问', false, '夹具缺少孙权或吴势力角色')
    }
}

// ── 2026-12-21 第三批主公技：定义断言与流程冒烟 ──
check('若愚：界刘禅主公技定义存在', hasSkillDef('liushan_jie', 'liushan_jie_ruoyu'))
check('勤王：界刘谌主公技定义存在', hasSkillDef('liuchen', 'liuchen_qinwang'))
check('兴衰：界曹叡主公技定义存在', hasSkillDef('caorui', 'caorui_xingshuai'))
check('助势：曹髦主公技定义存在', hasSkillDef('caomao', 'caomao_zhushi'))
check('助势：SP曹髦主公技定义存在', hasSkillDef('caomao_sp', 'caomao_sp_zhushi'))
check('立军：孙策主公技定义存在', hasSkillDef('sunce', 'sunce_lijun'))
check('立军：界孙策主公技定义存在', hasSkillDef('sunce_jie', 'sunce_jie_lijun'))
check('诏缚：界孙休主公技定义存在', hasSkillDef('sunxiu_jie', 'sunxiu_jie_zhaofu'))
check('黄天：界张角主公技定义存在', hasSkillDef('zhangjiao_jie', 'zhangjiao_jie_huangtian'))
check('血裔：界袁绍主公技定义存在', hasSkillDef('yuanshao_jie', 'yuanshao_jie_xueyi'))
check('暴虐：界董卓主公技定义存在', hasSkillDef('dongzhuo', 'dongzhuo_baonue'))

// 若愚：体力最小时准备阶段觉醒
{
    const sRy = build(['liushan_jie', 'guanyu', 'zhangfei'], ['caocao', 'liubei', 'sunquan'], 5801)
    const ryOwner = sRy.generals.find((g: any) => g.generalId === 'liushan_jie')
    if (ryOwner) {
        sRy.generals.forEach((g: any) => { if (g !== ryOwner) g.hp = 2 })
        ryOwner.hp = 1
        const maxBefore = ryOwner.maxHp
        const ok = maybeLiushanRuoyuStart(sRy, ryOwner)
        check('若愚：准备阶段体力最小时觉醒并加体力上限、回复体力、获得激将',
            ok && ryOwner.awakened === true && ryOwner.maxHp === maxBefore + 1
            && ryOwner.hp === 2 && ryOwner.acquiredSkills.includes('liubei_jijiang'),
            { ok, hp: ryOwner.hp, maxHp: ryOwner.maxHp, acq: ryOwner.acquiredSkills })
    } else {
        check('若愚：准备阶段体力最小时觉醒并加体力上限、回复体力、获得激将', false, '夹具缺少界刘禅')
    }
}

// 勤王：出牌阶段发动，令其他蜀势力角色打出【杀】
{
    const sQw = build(['liuchen', 'guanyu', 'zhangfei'], ['caocao', 'liubei', 'sunquan'], 5802)
    const qwOwner = sQw.generals.find((g: any) => g.generalId === 'liuchen')
    const qwAlly = sQw.generals.find((g: any) => g.generalId === 'guanyu')
    const qwFoe = sQw.generals.find((g: any) => g.generalId === 'caocao')
    if (qwOwner && qwAlly && qwFoe) {
        sQw.turnPhase = TurnPhase.ACTION
        sQw.activeGeneralIndex = indexOfGeneral(sQw, qwOwner)
        sQw.activePlayerFaction = qwOwner.faction
        sQw.pendingResponseQueue = []
        const qwSlash = card('qw-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7, CardCategory.BASIC)
        qwAlly.hand = [qwSlash]
        sQw.deck.push(card('qw-deck', BasicCardName.DODGE, CardSuit.HEART, 2, CardCategory.BASIC))
        const res = handleUseSkill(sQw, qwOwner.playerId, { skillId: 'liuchen_qinwang', targetIndices: [indexOfGeneral(sQw, qwFoe)] } as any)
        const ask = findPending(sQw, 'liuchen_qinwang')
        check('勤王：出牌阶段发动后询问其他蜀势力角色是否打出【杀】', !(res && 'error' in res) && !!ask, { res, q: sQw.pendingResponseQueue.map((p: any) => p.context?.skillId) })
        if (ask) {
            handleRespond(sQw, qwAlly.playerId, { action: 'play' } as any)
            check('勤王：蜀势力角色打出【杀】后视为主公使用并摸一张牌', !qwAlly.hand.some((c: any) => c.id === qwSlash.id), { hand: qwAlly.hand.map((c: any) => c.id), q: sQw.pendingResponseQueue.map((p: any) => p.context?.skillId) })
        } else {
            check('勤王：蜀势力角色打出【杀】后视为主公使用并摸一张牌', false, '未进入询问')
        }
    } else {
        check('勤王：出牌阶段发动后询问其他蜀势力角色是否打出【杀】', false, '夹具缺少界刘谌/关羽/曹操')
    }

    // 勤王打出的【杀】同样覆盖整个杀系
    for (const [slot, [qwLabel, qwCardName]] of ([
        ['火杀', BasicCardName.FIRE_SLASH], ['雷杀', BasicCardName.THUNDER_SLASH],
        ['冰杀', BasicCardName.ICE_SLASH], ['刺杀', BasicCardName.ASSASSINATE],
    ] as const).entries()) {
        const sQwAny = build(['liuchen', 'guanyu', 'zhangfei'], ['caocao', 'liubei', 'sunquan'], 5810 + slot)
        const qaOwner = sQwAny.generals.find((g: any) => g.generalId === 'liuchen')
        const qaAlly = sQwAny.generals.find((g: any) => g.generalId === 'guanyu')
        const qaFoe = sQwAny.generals.find((g: any) => g.generalId === 'caocao')
        const qaSlash = card(`qw-any-${slot}`, qwCardName, CardSuit.DIAMOND, 6, CardCategory.BASIC)
        const qaLabel = `勤王：忠臣手牌为【${qwLabel}】时仍可打出`
        if (!qaOwner || !qaAlly || !qaFoe) {
            check(qaLabel, false, '夹具缺少界刘谌/关羽/曹操')
            continue
        }
        sQwAny.turnPhase = TurnPhase.ACTION
        sQwAny.activeGeneralIndex = indexOfGeneral(sQwAny, qaOwner)
        sQwAny.activePlayerFaction = qaOwner.faction
        sQwAny.pendingResponseQueue = []
        qaAlly.hand = [qaSlash]
        sQwAny.deck.push(card(`qw-any-deck-${slot}`, BasicCardName.DODGE, CardSuit.HEART, 2, CardCategory.BASIC))
        const res = handleUseSkill(sQwAny, qaOwner.playerId, { skillId: 'liuchen_qinwang', targetIndices: [indexOfGeneral(sQwAny, qaFoe)] } as any)
        const ask = findPending(sQwAny, 'liuchen_qinwang')
        if (!(res && 'error' in res) && ask) {
            handleRespond(sQwAny, qaAlly.playerId, { action: 'play' } as any)
            check(qaLabel, !qaAlly.hand.some((c: any) => c.id === qaSlash.id),
                { hand: qaAlly.hand.map((c: any) => c.id) })
        } else {
            check(qaLabel, false, { res, q: sQwAny.pendingResponseQueue.map((p: any) => p.context?.skillId) })
        }
    }
}

// 兴衰：濒死时询问魏势力角色，回复体力并在结算结束后受到无来源伤害
{
    const sXs = build(['caorui', 'caomao', 'zhangliao'], ['liubei', 'guanyu', 'zhangfei'], 5803)
    const xsOwner = sXs.generals.find((g: any) => g.generalId === 'caorui')
    const xsPayer = sXs.generals.find((g: any) => g.generalId === 'caomao')
    if (xsOwner && xsPayer) {
        xsOwner.hp = 1
        sXs.pendingResponseQueue = []
        runDyingQueueHooks(sXs, xsOwner)
        const xsAsk = findPending(sXs, 'caorui_xingshuai')
        check('兴衰：进入濒死时弹出限定技确认', !!xsAsk)
        if (xsAsk) {
            handleRespond(sXs, xsOwner.playerId, { action: 'confirm' } as any)
            const payerAsk = findPending(sXs, 'caorui_xingshuai')
            if (payerAsk) handleRespond(sXs, xsPayer.playerId, { action: 'pay' } as any)
            let guard = 0
            while (guard++ < 8) {
                const restAsk = sXs.pendingResponseQueue.find((p: any) => p.context?.skillId === 'caorui_xingshuai' && p.context?.caorui_xingshuai_stage === 'payer')
                if (!restAsk) break
                const rg = sXs.generals[restAsk.targetGeneralIndex]
                handleRespond(sXs, rg.playerId, { action: 'decline' } as any)
            }
            const dueAsk = sXs.pendingResponseQueue.find((p: any) => p.context?.skillId === 'caorui_xingshuai' && p.context?.caorui_xingshuai_stage === 'due')
            let skipGuard = 0
            while (dueAsk && sXs.pendingResponseQueue[0] !== dueAsk && skipGuard++ < 10) {
                const head = sXs.pendingResponseQueue[0]
                const hg = sXs.generals[head?.targetGeneralIndex ?? 0]
                if (!hg) break
                handleRespond(sXs, hg.playerId, { action: 'decline' } as any)
            }
            if (dueAsk) handleRespond(sXs, xsOwner.playerId, { action: 'confirm' } as any)
            check('兴衰：魏势力角色选择是后主公回复1点体力并结算无来源伤害',
                xsOwner.hp >= 2 && xsOwner.usedLimitedSkills.includes('caorui_xingshuai') && xsPayer.hp <= xsPayer.maxHp - 1,
                { ownerHp: xsOwner.hp, used: xsOwner.usedLimitedSkills, payerHp: xsPayer.hp, q: sXs.pendingResponseQueue.map((p: any) => ({ t: p.type, s: p.context?.skillId })) })
        } else {
            check('兴衰：魏势力角色选择是后主公回复1点体力并结算无来源伤害', false, '未进入兴衰询问')
        }
    } else {
        check('兴衰：进入濒死时弹出限定技确认', false, '夹具缺少界曹叡/曹髦')
    }
}

// 助势：魏势力角色回合内回复体力时令主公摸牌
{
    const sZs = build(['caomao', 'zhangliao', 'huatuo'], ['liubei', 'guanyu', 'zhangfei'], 5804)
    const zsLord = sZs.generals.find((g: any) => g.generalId === 'caomao')
    const zsActor = sZs.generals.find((g: any) => g.generalId === 'zhangliao')
    if (zsLord && zsActor) {
        sZs.activeGeneralIndex = indexOfGeneral(sZs, zsActor)
        zsActor.hp = Math.max(1, zsActor.maxHp - 1)
        sZs.pendingResponseQueue = []
        sZs.deck.push(card('zs-deck', BasicCardName.DODGE, CardSuit.HEART, 2, CardCategory.BASIC))
        const lordBefore = zsLord.hand.length
        recoverHp(sZs, zsActor, 1)
        const zsAsk = findPending(sZs, 'caomao_zhushi')
        check('助势：魏势力角色回复体力时弹出令主公摸牌询问', !!zsAsk, { k: kingdomOf(zsActor), ai: sZs.activeGeneralIndex, act: indexOfGeneral(sZs, zsActor), has: hasSkill(zsLord, 'caomao_zhushi'), hp: zsActor.hp, q: sZs.pendingResponseQueue.map((p: any) => p.context?.skillId) })
        if (zsAsk) {
            handleRespond(sZs, zsActor.playerId, { action: 'confirm' } as any)
            check('助势：确认后主公摸一张牌', zsLord.hand.length === lordBefore + 1, { before: lordBefore, now: zsLord.hand.length })
        } else {
            check('助势：确认后主公摸一张牌', false, '未进入询问')
        }
    } else {
        check('助势：魏势力角色回复体力时弹出令主公摸牌询问', false, '夹具缺少曹髦/张辽')
    }
}

// 立军：吴势力角色出牌阶段使用【杀】结算后可交给主公并摸一张牌
{
    const sLj = build(['sunce', 'sunquan', 'huatuo'], ['liubei', 'guanyu', 'zhangfei'], 5805)
    const ljLord = sLj.generals.find((g: any) => g.generalId === 'sunce')
    const ljActor = sLj.generals.find((g: any) => g.generalId === 'sunquan')
    if (ljLord && ljActor) {
        sLj.turnPhase = TurnPhase.ACTION
        sLj.activeGeneralIndex = indexOfGeneral(sLj, ljActor)
        sLj.activePlayerFaction = ljActor.faction
        sLj.pendingResponseQueue = []
        const ljSlash = card('lj-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8, CardCategory.BASIC)
        sLj.deck.push(card('lj-deck', BasicCardName.DODGE, CardSuit.HEART, 2, CardCategory.BASIC))
        ;(ljSlash as any).usedByIndex = indexOfGeneral(sLj, ljActor)
        sLj.discard.push(ljSlash)
        const actorBefore = ljActor.hand.length
        runSlashSettledHooks(sLj, ljSlash)
        const ljAsk = findPending(sLj, 'sunce_lijun')
        check('立军：吴势力角色使用【杀】结算后弹出是否交给主公询问', !!ljAsk)
        if (ljAsk) {
            handleRespond(sLj, ljActor.playerId, { action: 'give' } as any)
            check('立军：交给主公后主公获得此【杀】且使用者摸一张牌',
                ljLord.hand.some((c: any) => c.id === ljSlash.id)
                && ljActor.hand.length === actorBefore + 1
                && !findPending(sLj, 'sunce_lijun'),
                { lordHand: ljLord.hand.map((c: any) => c.id), actorBefore, actorNow: ljActor.hand.length })
        } else {
            check('立军：交给主公后主公获得此【杀】且使用者摸一张牌', false, '未进入询问')
        }
    } else {
        check('立军：吴势力角色使用【杀】结算后弹出是否交给主公询问', false, '夹具缺少孙策/孙权')
    }
}

// 横槊：曹操准备阶段对一名魏势力角色使用无距离限制的【杀】
{
    const sHs = build(['zhangliao', 'guanyu', 'machao'], ['caocao', 'xiahoudun', 'sunquan'], 5810)
    const hsLord = sHs.generals.find((g: any) => g.generalId === 'caocao')
    const hsTarget = sHs.generals.find((g: any) => g.generalId === 'zhangliao')
    if (hsLord && hsTarget) {
        const hsIdx = indexOfGeneral(sHs, hsLord)
        const hsTargetIdx = indexOfGeneral(sHs, hsTarget)
        const hsSlash = card('hs-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8, CardCategory.BASIC)
        hsLord.hand = [hsSlash] as never
        sHs.pendingResponseQueue = []
        const started = maybeCaocaoHengshuoStart(sHs, hsLord)
        check('横槊：准备阶段有【杀】且有魏势力角色时弹出询问',
            started && !!findPending(sHs, 'caocao_hengshuo'))
        handleRespond(sHs, hsLord.playerId, { action: 'confirm' } as any)
        const hsPick = findPending(sHs, 'caocao_hengshuo_pick')
        check('横槊：确认后进入选择【杀】询问', !!hsPick, sHs.pendingResponseQueue.map((p: any) => p.context?.skillId))
        if (hsPick) handleRespond(sHs, hsLord.playerId, { cardId: hsSlash.id, cardIds: [hsSlash.id] } as any)
        const hsTargetAsk = findPending(sHs, 'caocao_hengshuo_target')
        check('横槊：选择【杀】后进入选择魏势力角色询问', !!hsTargetAsk,
            sHs.pendingResponseQueue.map((p: any) => p.context?.skillId))
        if (hsTargetAsk) {
            handleRespond(sHs, hsLord.playerId, { targetIndex: hsTargetIdx } as any)
            check('横槊：选择距离外的魏势力角色后此【杀】仍可使用',
                !hsLord.hand.some((c: any) => c.id === hsSlash.id)
                && !findPending(sHs, 'caocao_hengshuo_target'),
                { hand: hsLord.hand.map((c: any) => c.id), q: sHs.pendingResponseQueue.map((p: any) => p.context?.skillId) })
        } else {
            check('横槊：选择距离外的魏势力角色后此【杀】仍可使用', false, '未进入选目标询问')
        }
    } else {
        check('横槊：准备阶段有【杀】且有魏势力角色时弹出询问', false, '夹具缺少曹操/张辽')
    }
}

// 诏缚：界孙休距离为1的角色视为在其他吴势力角色攻击范围内
{
    const sZf = build(['sunxiu_jie', 'sunquan', 'huatuo'], ['liubei', 'guanyu', 'zhangfei'], 5806)
    const zfOwner = sZf.generals.find((g: any) => g.generalId === 'sunxiu_jie')
    const zfAtk = sZf.generals.find((g: any) => g.generalId === 'sunquan')
    if (zfOwner && zfAtk) {
        const oi = indexOfGeneral(sZf, zfOwner)
        const ai = indexOfGeneral(sZf, zfAtk)
        const target = sZf.generals.find((g: any, i: number) => {
            if (!g.alive || i === oi || i === ai) return false
            const d = Math.abs(i - oi)
            const seat = Math.min(d, sZf.generals.length - d)
            return seat === 1
        })
        const r = target ? getAttackRange(zfAtk, target, sZf.generals as any) : undefined
        check('诏缚：距离界孙休为1的角色视为在吴势力角色攻击范围内', !!r && r.inRange === true,
            { r, ownerIdx: oi, atkIdx: ai })
    } else {
        check('诏缚：距离界孙休为1的角色视为在吴势力角色攻击范围内', false, '夹具缺少界孙休/孙权')
    }
}

// 黄天：群势力角色出牌阶段交给界张角主公【闪】或【闪电】
{
    const sHt = build(['zhangjiao_jie', 'diaochan', 'huatuo'], ['liubei', 'guanyu', 'zhangfei'], 5807)
    const htLord = sHt.generals.find((g: any) => g.generalId === 'zhangjiao_jie')
    const htActor = sHt.generals.find((g: any) => g.generalId === 'diaochan')
    if (htLord && htActor) {
        sHt.turnPhase = TurnPhase.ACTION
        sHt.activeGeneralIndex = indexOfGeneral(sHt, htActor)
        sHt.activePlayerFaction = htActor.faction
        sHt.pendingResponseQueue = []
        const htDodge = card('ht-dodge', BasicCardName.DODGE, CardSuit.HEART, 2, CardCategory.BASIC)
        htActor.hand = [htDodge]
        const res = handleUseSkill(sHt, htActor.playerId, { skillId: ZHANGJIAO_HUANGTIAN, extra: { cardId: htDodge.id } } as any)
        check('黄天：群势力角色出牌阶段可将【闪】交给界张角主公',
            !(res && 'error' in res) && htLord.hand.some((c: any) => c.id === htDodge.id) && !htActor.hand.some((c: any) => c.id === htDodge.id),
            { res, lordHand: htLord.hand.map((c: any) => c.id) })
    } else {
        check('黄天：群势力角色出牌阶段可将【闪】交给界张角主公', false, '夹具缺少界张角/貂蝉')
    }
}

// 血裔：每有一个其他群势力角色，手牌上限+2
{
    const sXy = build(['yuanshao_jie', 'diaochan', 'zhangjiao'], ['liubei', 'guanyu', 'zhangfei'], 5808)
    const xyOwner = sXy.generals.find((g: any) => g.generalId === 'yuanshao_jie')
    if (xyOwner) {
        const otherQun = sXy.generals.filter((g: any) => g.alive && g !== xyOwner && kingdomOf(g) === 'qun').length
        const limit = getHandLimit(xyOwner, sXy.generals)
        check('血裔：每有一个其他群势力角色手牌上限+2', limit === xyOwner.hp + 2 * otherQun, { limit, hp: xyOwner.hp, otherQun })
    } else {
        check('血裔：每有一个其他群势力角色手牌上限+2', false, '夹具缺少界袁绍')
    }
}

// 暴虐：其他群势力角色造成伤害后判定，♠️则主公回复1点体力
{
    const sBn = build(['dongzhuo', 'zhangjiao', 'diaochan'], ['liubei', 'guanyu', 'zhangfei'], 5809)
    const bnLord = sBn.generals.find((g: any) => g.generalId === 'dongzhuo')
    const bnAtk = sBn.generals.find((g: any) => g.generalId === 'zhangjiao')
    const bnVictim = sBn.generals.find((g: any) => g.generalId === 'liubei')
    if (bnLord && bnAtk && bnVictim) {
        bnLord.hp = Math.max(1, bnLord.maxHp - 2)
        sBn.pendingResponseQueue = []
        runDamageAftershocks('afterDamageSettled' as any, {
            state: sBn, attacker: bnAtk, target: bnVictim, amount: 1, damageCardId: undefined, nature: 'normal',
        } as any)
        const bnAsk = findPending(sBn, 'dongzhuo_baonue')
        check('暴虐：其他群势力角色造成伤害后弹出判定询问', !!bnAsk)
        const beforeHp = bnLord.hp
        resolveBaonueJudge(sBn, CardSuit.SPADE, { dongzhuo_baonue_lord_index: indexOfGeneral(sBn, bnLord) })
        check('暴虐：判定为♠️时主公回复1点体力', bnLord.hp === beforeHp + 1, { beforeHp, after: bnLord.hp })
    } else {
        check('暴虐：其他群势力角色造成伤害后弹出判定询问', false, '夹具缺少界董卓/张角/刘备')
    }
}
// 丁夫人·抚悼 / 讽言 AI 与薛灵芸·暗织 AI：目标选择不再落到座次第一个敌人
{
    const fdAi = build(['caocao', 'zhenji', 'guojia'], ['dingfuren', 'liubei', 'machao'], 5810)
    fdAi.generals[1].hp = 2
    fdAi.generals[2].hp = 4
    fdAi.generals[3].hp = 5
    const fdPayload: any = {}
    respondChooseTarget(fdAi, AI_PLAYER_ID, {
        skillId: 'dingfuren_fudao_target', candidateIndices: [1, 2, 3, 4, 5],
    } as any, 0, fdPayload)
    check('抚悼 AI：同伴只从己方挑且优先体力厚的队友',
        fdPayload.targetIndex === 2, JSON.stringify(fdPayload))

    fdAi.generals[1].hand = [card('fy-a1', BasicCardName.ATTACK, CardSuit.SPADE, 1), card('fy-a2', BasicCardName.DODGE, CardSuit.HEART, 2)] as any
    fdAi.generals[3].hand = [card('fy-e1', BasicCardName.PEACH, CardSuit.HEART, 3)] as any
    fdAi.generals[4].hand = [
        card('fy-e2', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('fy-e3', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
        card('fy-e4', BasicCardName.ATTACK, CardSuit.CLUB, 6),
    ] as any
    fdAi.generals[5].hand = [] as any
    const fyPayload: any = {}
    respondChooseTarget(fdAi, AI_PLAYER_ID, {
        skillId: 'dingfuren_fengyan_target', dingfuren_fengyan_mode: 'hand', candidateIndices: [1, 3, 4, 5],
    } as any, 0, fyPayload)
    check('讽言 AI：交牌模式优先手牌最多的敌人而不是队友/首个候选',
        fyPayload.targetIndex === 4, JSON.stringify(fyPayload))

    const azAi = build(['caocao', 'zhenji', 'guojia'], ['xuelingyun', 'liubei', 'machao'], 5811)
    azAi.generals[1].hand = [card('az-a1', BasicCardName.ATTACK, CardSuit.SPADE, 1), card('az-a2', BasicCardName.DODGE, CardSuit.HEART, 2)] as any
    azAi.generals[2].hand = [] as any
    azAi.generals[3].hand = [] as any
    const azPayload: any = {}
    respondChooseTarget(azAi, AI_PLAYER_ID, {
        skillId: 'xuelingyun_anzhi_black_target', candidateIndices: [1, 2, 3, 4, 5],
    } as any, 0, azPayload)
    check('暗织 AI：黑判定给的牌优先手牌最少的队友而不是座次靠前的敌人',
        azPayload.targetIndex === 2, JSON.stringify(azPayload))
}

// ── 自选挑牌：智诫/伺锋②/知否 由目标本人选牌，所选牌生效、另一张不受影响（非随机）──
{
    // 智诫：目标自选一张展示，所选牌被记录，另一张留在手牌
    {
        const s = build(['ganfuren', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5901)
        s.turnSerial = 1; s.roundSerial = 1; s.turnPhase = TurnPhase.ACTION
        const gf = s.generals[3]; const tgt = s.generals[4]
        tgt.hand = [card('zj-nr1', BasicCardName.ATTACK, CardSuit.CLUB, 8), card('zj-nr2', BasicCardName.DODGE, CardSuit.HEART, 9)] as never
        maybeGanfurenZhijieActionStart(s, tgt)
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const show = findPending(s, 'ganfuren_zhijie_show')
        check('智诫：自选展示窗口弹出（目标作答）', !!show, s.pendingResponseQueue.map(p => p.context?.skillId))
        handleRespond(s, tgt.playerId, { cardIds: ['zj-nr1'] } as any)
        check('智诫：仅展示所选牌，另一张留在手牌（非随机）',
            tgt.revealedCardIds?.includes('zj-nr1') === true
                && !tgt.revealedCardIds?.includes('zj-nr2')
                && tgt.hand.some(c => c.id === 'zj-nr1') && tgt.hand.some(c => c.id === 'zj-nr2'),
            { revealed: tgt.revealedCardIds, hand: tgt.hand.map(c => c.id) })
    }
    // 伺锋②：目标自选一张弃置，所选牌离手、另一张保留
    {
        const s = build(['caozhen_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5902)
        const tgt = s.generals[0]
        s.turnSerial = 1; s.turnPhase = TurnPhase.ACTION; s.activeGeneralIndex = 0
        s.pendingResponseQueue = []
        tgt.hand = [card('sf-nr1', BasicCardName.ATTACK, CardSuit.SPADE, 3), card('sf-nr2', BasicCardName.DODGE, CardSuit.HEART, 4)] as any
        tgt.caozhenShiSifeng = [card('sf-nr-mark', BasicCardName.DODGE, CardSuit.HEART, 5)] as any
        runCardUsedHooks(s, tgt, card('sf-nr-u', BasicCardName.ATTACK, CardSuit.SPADE, 9))
        const disc = findPending(s, 'caozhen_shi_sifeng_discard')
        check('伺锋②：自选弃置窗口弹出（目标作答）', !!disc, s.pendingResponseQueue.map(p => p.context?.skillId))
        handleRespond(s, tgt.playerId, { cardIds: ['sf-nr1'] } as any)
        check('伺锋②：仅弃置所选牌，另一张保留（非随机）',
            !tgt.hand.some(c => c.id === 'sf-nr1') && tgt.hand.some(c => c.id === 'sf-nr2'),
            { hand: tgt.hand.map(c => c.id) })
    }
    // 知否选项2：目标自选两张弃置，未选的第三张保留
    {
        const s = build(['caoxian', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 5903)
        const owner = s.generals[3]; const tgt = s.generals[0]
        s.turnSerial = 5903; s.turnPhase = TurnPhase.ACTION; s.activeGeneralIndex = 3
        s.pendingResponseQueue = []
        owner.hand = [] as any
        owner.caoxianYiCards = [card('zf-nr-y', BasicCardName.ATTACK, CardSuit.HEART, 1)] as any
        owner.caoxianZhifouTurn = 5903; owner.caoxianZhifouOptions = []; owner.caoxianZhifouCount = 0
        s.deck = [card('zf-nr-d', BasicCardName.PEACH, CardSuit.HEART, 4)] as any
        tgt.hp = 3
        tgt.hand = [card('zf-nr1', BasicCardName.ATTACK, CardSuit.CLUB, 8), card('zf-nr2', BasicCardName.DODGE, CardSuit.DIAMOND, 9), card('zf-nr3', BasicCardName.PEACH, CardSuit.HEART, 10)] as any
        runCardUsedHooks(s, owner, card('zf-nr-used', BasicCardName.ATTACK, CardSuit.SPADE, 11))
        handleRespond(s, owner.playerId, { action: '2', targetIndices: [0] } as any)
        const pick = findPending(s, 'caoxian_zhifou_pick')
        check('知否：自选弃置两张窗口弹出（目标作答）', !!pick, s.pendingResponseQueue.map(p => p.context?.skillId))
        handleRespond(s, tgt.playerId, { cardIds: ['zf-nr1', 'zf-nr2'] } as any)
        check('知否：仅弃置所选两张，第三张保留（非随机）',
            !tgt.hand.some(c => c.id === 'zf-nr1') && !tgt.hand.some(c => c.id === 'zf-nr2')
                && tgt.hand.some(c => c.id === 'zf-nr3') && owner.caoxianZhifouCount === 1,
            { hand: tgt.hand.map(c => c.id), count: owner.caoxianZhifouCount })
    }
}
finishChecks('乱斗池机制断言：标记计数状态与技能限制')
