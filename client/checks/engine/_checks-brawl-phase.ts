
import { dealDamage, handleRespond, handleUseCard, handleUseSkill, negateWindowTimeout, chainGeneral, discardRandomHandCardOf, processAutoExecutePending, syncCardState } from '../../src/engine/game-actions'
import { CardSuit, TurnPhase, BasicCardName, ResponseType, CardCategory, EquipSlot, TrickCardName, Card, TrickType, EquipmentCardName } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById, getGeneralName } from '../../src/engine/generals'
import { extraJudgeSuit, noteJudgeFinishedHooks } from '../../src/engine/game-actions/judge-extra-hooks'
import { maybeWeiguanZhongyun } from '../../src/engine/game-actions/zu-zhuge-misc-skills'
import { chizhangBlocksCard } from '../../src/engine/game-actions/legal-gates'
import { runCardUsedHooks } from '../../src/engine/game-actions/card-used-hooks'
import { maybeLutanKuquStart, maybeXunshuangBanjiPrep, maybeXunshuangQingliAll } from '../../src/engine/game-actions/zu-xun-lu-skills'
import { maybeYangciQieyiStart, maybeYangciJiandzhiEnd, maybeYangbiaoJiannanStart, maybeYangbiaoJiannanCheck, maybeYangbiaoYichiEnd, applyYangbiaoYichiWin } from '../../src/engine/game-actions/wang-yang-zu-skills'
import { noteExpansionCardUsed } from '../../src/engine/game-actions/expansion-cards'
import { fenshiExtraAllowed } from '../../src/engine/game-actions/fenshi-predicates'
import { findJudgeIntervenor, judgeInterveneSkillName } from '../../src/engine/turn-judge-phase'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import '../../src/engine/game-actions/skill-core'
import { liaohuaPhasesAdjacent, maybeLiaohuaDangxian, maybeLiaohuaFuxiEnd, maybeLiaohuaFuxiPrep } from '../../src/engine/game-actions/liaohua-skills'
import '../../src/engine/game-actions/damage'
import { markPlayedBasic, flipGeneral } from '../../src/engine/game-actions/respond-tail'
import { maybeLechenEmpowerExtraTrick, maybeLechenPoruiEnd } from '../../src/engine/game-actions/lechen-zhanghu-skills'
import { lechenGonghuEmpowered, zhanghuTongyuanEmpowered } from '../../src/engine/game-actions/lechen-zhanghu-state'
import { slashMaxTargets } from '../../src/engine/game-actions/card-play'
import { recoverHp, currentRound, changeMaxHp, luansuoSuitActive, syncLuansuoReleasedSuits } from '../../src/engine/game-actions/base'
import { maybeGanfurenZhijieActionStart, maybeGanfurenZhijiePhaseEnd } from '../../src/engine/game-actions/ganfuren-skills'
import { triggerDingfurenFudaoStart } from '../../src/engine/game-actions/brawl-state-skills'
import { maybeHulieYitouActionStart, triggerHulieChuanyuRoundStart, triggerHulieChuanyuRoundEnd, maybeXuwenMohuaTurnEnd, maybeWenpinSpJintangTurnEnd } from '../../src/engine/game-actions/brawl-phase-skills'
import { handleDiscard } from '../../src/engine/turn-discard-phase'
import { cardUseInfo } from '../../src/engine/legal-actions'
import { maybePangtongShenFengliao, notifyLejiuCuijinNullified } from '../../src/engine/game-actions/brawl-card-skills'
import { maybePangtongShenLuansuoTurnStart } from '../../src/engine/game-actions/brawl-phase-skills'
import { resolvePangtongShenKunyu } from '../../src/engine/game-actions/brawl-damage-skills'
import { maybeXushiFuzhuEnd } from '../../src/engine/game-actions/brawl-phase-skills'
import { maybeXushiWenguaGive } from '../../src/engine/game-actions/brawl-hand-skills'

{

{
    const s = build(['xunshuang_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 59)
    const xs = s.generals[3]
    xs.hand = [card('bj-h', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.turnSerial = 59
    s.pendingResponseQueue = []
    maybeXunshuangBanjiPrep(s, xs)
    check('佯疾：准备阶段可使用一张牌',
        !!findPending(s, 'xunshuang_zu_banji'), s.pendingResponseQueue.map((p: any) => p.context?.skillId))
}

{
    const s = build(['xunshuang_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 60)
    const xs = s.generals[3]
    xs.hp = xs.maxHp - 2
    xs.hand = []
    s.turnSerial = 60
    s.deck = Array.from({ length: 5 }, (_, i) => card(`ql-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 1))
    maybeXunshuangQingliAll(s)
    check('清励：回合结束摸至已损失体力值（至多5）', xs.hand.length === 2, xs.hand.length)
}

{
    const s = build(['yangbiao_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 61)
    const yb = s.generals[3]
    s.deck = [card('jn-1', BasicCardName.ATTACK, CardSuit.HEART, 2), card('jn-2', BasicCardName.DODGE, CardSuit.SPADE, 3)]
    s.turnSerial = 61
    s.pendingResponseQueue = []
    maybeYangbiaoJiannanStart(s, yb)
    check('间难：出牌阶段开始时询问摸两张牌',
        !!findPending(s, 'yangbiao_zu_jiannan_start'), s.pendingResponseQueue.map((p: any) => p.context?.skillId))
}

{
    const s = build(['yangci_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 62)
    const yc = s.generals[3]
    s.deck = [
        card('qy-1', BasicCardName.ATTACK, CardSuit.HEART, 2),
        card('qy-2', BasicCardName.DODGE, CardSuit.SPADE, 3),
        card('qy-3', BasicCardName.PEACH, CardSuit.CLUB, 4),
    ]
    s.turnSerial = 62
    maybeYangciQieyiStart(s, yc)
    check('切议：出牌阶段开始时观看牌堆顶两张牌', (yc.qieyiViewed ?? []).length === 2, yc.qieyiViewed)
}

{
    const s = build(['yangci_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 63)
    const yc = s.generals[3]
    s.deck = [card('jz-1', BasicCardName.ATTACK, CardSuit.HEART, 2)]
    s.turnSerial = 63
    yc.qieyiTriggersTurn = 1
    yc.qieyiSuitsTurn = [CardSuit.HEART]
    maybeYangciJiandzhiEnd(s, yc)
    if (findPending(s, 'yangci_zu_jiandzhi_give')) {
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
    }
    check('谏直：结束阶段按切议次数判定并分配同花色牌',
        yc.hand.some(c => c.id === 'jz-1') && s.log.some(l => l.text.includes('谏直')),
        { hand: yc.hand.map(c => c.id), tail: s.log.slice(-4).map(l => l.text) })
}
}

{

// 当先：相邻判定与选项
{
    check('当先：相邻阶段判定',
        liaohuaPhasesAdjacent('judge', 'draw')
        && liaohuaPhasesAdjacent('draw', 'action')
        && liaohuaPhasesAdjacent('action', 'discard')
        && !liaohuaPhasesAdjacent('judge', 'action')
        && !liaohuaPhasesAdjacent('draw', 'discard'))

    const s = build(['liaohua', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 81)
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    const lh = s.generals[3]
    const queued = maybeLiaohuaDangxian(s, lh)
    const ask = findPending(s, 'liaohua_dangxian')
    const opts = ((ask?.context as any)?.options ?? []) as { action: string }[]
    check('当先：回合开始弹出 6 种阶段组合且为锁定技无放弃项',
        queued && !!ask && opts.length === 6 && !opts.some(o => o.action === 'decline'),
        opts.map(o => o.action))
}

// 当先：相邻失去 1 点体力，非相邻不失去；所选阶段进入计划
{
    const s = build(['liaohua', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 82)
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    const lh = s.generals[3]
    lh.hp = 4
    maybeLiaohuaDangxian(s, lh)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'pair:draw:action' } as any)
    check('当先：相邻组合失去 1 点体力并进入出牌阶段',
        lh.hp === 3 && (s.turnPhase as TurnPhase) === TurnPhase.ACTION
        && lh.duduanPlan?.order.join(',') === 'draw,action',
        { hp: lh.hp, phase: s.turnPhase, plan: lh.duduanPlan })
}

{
    const s = build(['liaohua', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 83)
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    const lh = s.generals[3]
    lh.hp = 4
    maybeLiaohuaDangxian(s, lh)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'pair:judge:action' } as any)
    check('当先：非相邻组合不失去体力并进入出牌阶段',
        lh.hp === 4 && (s.turnPhase as TurnPhase) === TurnPhase.ACTION
        && lh.duduanPlan?.order.join(',') === 'judge,action',
        { hp: lh.hp, phase: s.turnPhase, plan: lh.duduanPlan })
}

// 伏枥：准备阶段交换【闪】，牌少者获得决斗询问；拒绝决斗后继续走到当先
{
    const s = build(['liaohua', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 84)
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    const lh = s.generals[3]
    const target = s.generals[0]
    lh.hand = [
        card('lx-1', 'dodge', CardSuit.HEART, 2),
        card('lx-2', 'dodge', CardSuit.DIAMOND, 2),
        card('lx-3', 'attack', CardSuit.SPADE, 7),
    ] as never
    target.hand = [
        card('lx-4', 'dodge', CardSuit.CLUB, 2),
        card('lx-5', 'attack', CardSuit.SPADE, 8),
    ] as never
    check('伏枥：准备阶段可发动并给出目标选项', maybeLiaohuaFuxiPrep(s, lh) && !!findPending(s, 'liaohua_fuxi_prep'))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 't:0' } as any)
    check('伏枥：准备阶段交换全部【闪】后牌少者（廖化）获得决斗询问',
        lh.hand.length === 2 && target.hand.length === 3
        && lh.hand.filter(c => String(c.name) === BasicCardName.DODGE).length === 1
        && target.hand.filter(c => String(c.name) === BasicCardName.DODGE).length === 2
        && !!findPending(s, 'liaohua_fuxi_duel'),
        { lh: lh.hand.map(c => c.name), target: target.hand.map(c => c.name) })
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    processAutoExecutePending(s)
    check('伏枥：拒绝决斗后继续触发当先',
        !findPending(s, 'liaohua_fuxi_duel') && !!findPending(s, 'liaohua_dangxian'))
}

// 伏枥：结束阶段交换【杀】，回应结束后继续回合收尾
{
    const s = build(['liaohua', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 86)
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const lh = s.generals[3]
    const target = s.generals[0]
    lh.hand = [
        card('ls-1', 'attack', CardSuit.SPADE, 7),
        card('ls-2', 'attack', CardSuit.CLUB, 8),
        card('ls-3', 'dodge', CardSuit.HEART, 2),
    ] as never
    target.hand = [
        card('ls-4', 'attack', CardSuit.DIAMOND, 9),
        card('ls-5', 'dodge', CardSuit.HEART, 3),
        card('ls-6', 'dodge', CardSuit.DIAMOND, 4),
    ] as never
    const serialBefore = s.turnSerial
    check('伏枥：结束阶段可发动并给出目标选项', maybeLiaohuaFuxiEnd(s, lh) && !!findPending(s, 'liaohua_fuxi_end'))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 't:0' } as any)
    check('伏枥：结束阶段交换全部【杀】后牌少者（廖化）获得决斗询问',
        lh.hand.length === 2 && target.hand.length === 4
        && lh.hand.filter(c => String(c.name) === BasicCardName.ATTACK).length === 1
        && target.hand.filter(c => String(c.name) === BasicCardName.ATTACK).length === 2
        && !!findPending(s, 'liaohua_fuxi_duel'),
        { lh: lh.hand.map(c => c.name), target: target.hand.map(c => c.name) })
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    processAutoExecutePending(s)
    check('伏枥：结束阶段回应后继续收尾并推进回合',
        s.turnSerial !== serialBefore || s.activeGeneralIndex !== 3,
        { serial: s.turnSerial, active: s.activeGeneralIndex })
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

// ── 破锐：其他角色的结束阶段、目标排除自己与结束角色 ────────────────
{
    const s = build(['lechen', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 391)
    s.turnSerial = 0
    const lc = s.generals[3]
    s.activeGeneralIndex = 0
    lc.hand = [basic('lp-cost', BasicCardName.DODGE, CardSuit.HEART), basic('lp-give1'), basic('lp-give2')] as never
    const ended = s.generals[0]
    const target = s.generals[1]
    const other = s.generals[2]
    target.hand = [
        basic('td1', BasicCardName.DODGE, CardSuit.HEART), basic('td2', BasicCardName.DODGE, CardSuit.DIAMOND),
        basic('td3', BasicCardName.DODGE, CardSuit.CLUB),
    ] as never
    ended.cardLossTurn = 0; ended.cardLossCount = 3   // 结束角色本身不进入候选
    target.cardLossTurn = 0; target.cardLossCount = 2 // 合法目标
    other.cardLossTurn = 0; other.cardLossCount = 0
    maybeLechenPoruiEnd(s, ended)
    const ask = findPending(s, 'lechen_porui')
    const cands = ((ask?.context as any)?.lechen_porui_candidates ?? []) as number[]
    check('破锐：其他角色结束阶段询问且仅列出失去过牌的第三名角色',
        !!ask && cands.join(',') === '1',
        { asks: s.pendingResponseQueue.length, cands })
    check('破锐：其他角色结束阶段先确认再选弃牌',
        !!ask && !findPending(s, 'lechen_empower_extra'))

    handleRespond(s, HUMAN_PLAYER_ID, { action: 'activate' } as any)
    const cost = findPending(s, 'lechen_porui_cost')
    check('破锐：发动后进入弃置一张牌的选牌', !!cost, s.pendingResponseQueue.map((p: any) => p.type))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['lp-cost'], cardId: 'lp-cost' } as any)
    const pick = findPending(s, 'lechen_porui_target')
    check('破锐：弃牌后进入选择失去过牌的另一名角色', !!pick, s.pendingResponseQueue.map((p: any) => p.type))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    playDodgesFromHand(s)
    check('破锐：X=2 时视为使用 3 张【杀】', target.hp === 4 && target.hand.length === 0, { hp: target.hp, hand: target.hand.length })
    const give = findPending(s, 'lechen_porui_give')
    const giveIds = (lc.hand.map(c => c.id))
    check('破锐：全部【杀】结算后进入交给其 X 张手牌的选牌',
        !!give && lc.hand.length === 2,
        { pending: s.pendingResponseQueue.map((p: any) => p.type), hand: lc.hand.map(c => c.name) })
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: giveIds, cardId: giveIds[0] } as any)
    check('破锐：交给其 2 张手牌后目标获得对应牌',
        lc.hand.length === 0 && target.hand.length === 2,
        { lc: lc.hand.length, target: target.hand.length })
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

// ── 智诫：出牌阶段开始询问、展示、每轮限一次 ──
{
    const s = build(['ganfuren', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 401)
    s.turnSerial = 1
    s.roundSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.deck = deckCards(30)
    const gf = s.generals[3]
    const target = s.generals[4]
    const shownCard = trick('gft-show')
    target.hand = [shownCard] as never
    const pending = maybeGanfurenZhijieActionStart(s, target)
    void pending
    const ask = findPending(s, 'ganfuren_zhijie')
    check('智诫：出牌阶段开始时询问发动', !!ask, s.pendingResponseQueue.map(p => p.type))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const showPending = findPending(s, 'ganfuren_zhijie_show')
    check('智诫：弹出目标自选展示窗口', !!showPending, s.pendingResponseQueue.map(p => p.type))
    handleRespond(s, target.playerId, { cardIds: ['gft-show'] } as any)
    check('智诫：目标所选手牌被展示并记录',
        target.revealedCardIds?.includes('gft-show') === true
            && gf.ganfurenZhijieTargetIndex === 4
            && gf.ganfurenZhijieCategory === CardCategory.TRICK
            && typeof gf.ganfurenZhijiePhaseKey === 'string',
        { revealed: target.revealedCardIds, cat: gf.ganfurenZhijieCategory })
    // 同一轮再开一个出牌阶段（另一角色）：每轮限一次，不再询问
    const other = s.generals[5]
    other.hand = [trick('gft-other')] as never
    maybeGanfurenZhijieActionStart(s, other)
    check('智诫：每轮限一次', !findPending(s, 'ganfuren_zhijie')
        && gf.ganfurenZhijieRound === 1,
        { pending: s.pendingResponseQueue.length, round: gf.ganfurenZhijieRound })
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

// ── 胡烈：传舆（交牌为舆 / 舆用后传递 / 轮末弃舆） ──
{
    const s = setup('hulie', 4206)
    const hu = s.generals[3]
    const rec = s.generals[4]
    check('胡烈：拥有传舆技能', getGeneralById('hulie')!.skills.some(x => x.id === 'hulie_chuanyu'))
    hu.hand = [slash('cy-card')] as never
    triggerHulieChuanyuRoundStart(s)
    handleRespond(s, hu.playerId, { action: 'confirm' } as any)
    handleRespond(s, hu.playerId, { cardIds: ['cy-card'] } as any)
    handleRespond(s, hu.playerId, { targetIndex: 4 } as any)
    check('传舆：交出牌成为舆', rec.hand.some((c: any) => c.id === 'cy-card') && (rec.hand.find((c: any) => c.id === 'cy-card') as any).__hulieYu === true,
        { hh: hu.hand.map((c: any) => c.id), rh: rec.hand.map((c: any) => c.id) })
    const movedCard = rec.hand.find((c: any) => c.id === 'cy-card')!
    // 让获得者使用这张“舆”
    s.activeGeneralIndex = 4
    rec.hand = [movedCard, basic('cy-filler')] as never
    handleUseCard(s, rec.playerId, { cardId: 'cy-card', targetIndices: [5] } as any)
    declineResponses(s)
    const moveAsk = findPending(s, 'hulie_chuanyu_move')
    check('传舆：舆因使用进入弃牌堆后询问传递', !!moveAsk, s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    if (moveAsk) {
        handleRespond(s, hu.playerId, { action: 'confirm' } as any)
        const cands = (findPending(s, 'hulie_chuanyu_target')?.context as any)?.candidateIndices ?? []
        check('传舆：候选排除本轮已获得过舆的角色', !cands.includes(4) && cands.includes(5), cands)
        handleRespond(s, hu.playerId, { targetIndex: 5 } as any)
        check('传舆：舆交给本轮未获得过的角色', s.generals[5].hand.some((c: any) => c.id === 'cy-card'), { g5: s.generals[5].hand.map((c: any) => c.id), discard: s.discard.map((c: any) => c.id).slice(-3), log: s.log.slice(-3).map((l: any) => l.text) })
    }
    triggerHulieChuanyuRoundEnd(s)
    const endAsk = findPending(s, 'hulie_chuanyu_end')
    check('传舆：轮末询问令获得者依次使用【杀】', !!endAsk, s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    if (endAsk) {
        handleRespond(s, hu.playerId, { action: 'confirm' } as any)
        handleRespond(s, hu.playerId, { targetIndex: 0 } as any)
        declineResponses(s)
    }
    const yuLeft = s.generals.flatMap((g: any) => [...g.hand, ...Object.values(g.equip ?? {}).filter(Boolean)]).filter((c: any) => c.__hulieYu);
    check('传舆：轮末弃置所有舆', yuLeft.length === 0, yuLeft.map((c: any) => c.id))
}

// ── 胡烈：倚投 ──
{
    const s = setup('hulie', 4207)
    const hu = s.generals[3]
    const active = s.generals[4]
    hu.hand = [basic('yt-a'), basic('yt-b')] as never
    active.hand = [basic('yt-a1'), basic('yt-a2'), basic('yt-a3'), basic('yt-a4')] as never
    s.activeGeneralIndex = 4
    maybeHulieYitouActionStart(s, active)
    const ask = findPending(s, 'hulie_yitou')
    check('倚投：其他角色手牌最多时询问', !!ask, s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    handleRespond(s, hu.playerId, { action: 'confirm' } as any)
    check('倚投：所有手牌交给该角色', hu.hand.length === 0 && active.hand.length === 6 && active.hulieYitouOwner === 3,
        { hu: hu.hand.length, act: active.hand.length })
    const h0 = hu.hand.length
    dealDamage(s, active, s.generals[0], 1)
    check('倚投：该角色造成伤害后胡烈摸一张牌', hu.hand.length === h0 + 1, { before: h0, after: hu.hand.length })
}

// ── 徐妏：摹画 ──
{
    const s = setup('xuwen', 4209)
    const xw = s.generals[3]
    const actor = s.generals[0]
    s.activeGeneralIndex = 0
    actor.hand = [slash('mh-s')] as never
    handleUseCard(s, actor.playerId, { cardId: 'mh-s', targetIndices: [1] } as any)
    declineResponses(s)
    check('摹画：记录其他角色出牌阶段用牌', (actor.xuwenMohuaCards?.length ?? 0) === 1,
        actor.xuwenMohuaCards)
    s.pendingResponseQueue = []
    maybeXuwenMohuaTurnEnd(s, actor)
    const ask = findPending(s, 'xuwen_mohua')
    check('摹画：其他角色回合结束时询问', !!ask, s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    handleRespond(s, xw.playerId, { action: 'confirm' } as any)
    declineResponses(s)
    check('摹画：每轮限一次并记录本轮已发动', xw.xuwenMohuaRound === currentRound(s),
        { round: xw.xuwenMohuaRound, cur: currentRound(s) })
}

// ── SP文聘：金汤 ──
{
    const s = setup('wenpin_sp', 4211)
    const wp = s.generals[3]
    wp.hand = [basic('jt-1'), basic('jt-2'), basic('jt-3'), basic('jt-4')] as never
    const h0 = wp.hand.length
    maybeWenpinSpJintangTurnEnd(s, s.generals[0])
    check('金汤：两项均达成摸两张', wp.hand.length === h0 + 2, { before: h0, after: wp.hand.length })
}
}

{
function basic(id: string, name: any = BasicCardName.PEACH, suit: CardSuit = CardSuit.HEART): any {
    return card(id, name, suit, 3, CardCategory.BASIC)
}

function slash(id: string, suit: CardSuit = CardSuit.SPADE, name: any = BasicCardName.ATTACK): any {
    return card(id, name, suit, 7, CardCategory.BASIC)
}

function duel(id: string, suit: CardSuit = CardSuit.SPADE): any {
    return card(id, TrickCardName.DUEL, suit, 7, CardCategory.TRICK, { trickType: 'instant' })
}

function dodge(id: string, suit: CardSuit = CardSuit.HEART): any {
    return basic(id, BasicCardName.DODGE, suit)
}

function deckCards(n: number, prefix = 'deck'): Card[] {
    return Array.from({ length: n }, (_, i) => basic(`${prefix}-${i}`, BasicCardName.PEACH, CardSuit.DIAMOND) as Card)
}

function setup(stateGenerals: any, seed: number): any {
    const s = stateGenerals
    s.turnSerial = 1
    s.roundSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    s.deck = deckCards(80)
    return s
}

function declineDodge(state: any): void {
    for (let guard = 0; guard < 10 && state.negateWindow; guard++) negateWindowTimeout(state)
    for (let guard = 0; guard < 20 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? '', { action: 'decline' } as any)
            continue
        }
        break
    }
}

// ── 神庞统：鸾锁 ──
{
    const s = setup(build(['pangtong_shen', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 4301), 4301)
    const pt = s.generals[3]
    const sun = s.generals[4]
    s.activeGeneralIndex = 4
    maybePangtongShenLuansuoTurnStart(s, pt)
    check('鸾锁：回合开始记录本回合生效', pt.luanSuoActiveTurn === 1 && (pt.luanSuoReleasedSuits ?? []).length === 0,
        { turn: pt.luanSuoActiveTurn, released: pt.luanSuoReleasedSuits })
    sun.hand = [basic('ls-heart', BasicCardName.PEACH, CardSuit.HEART)] as never
    const info = cardUseInfo(s, sun.playerId, 'ls-heart')
    check('鸾锁：手牌视为【铁索连环】可选全场目标', info.usable && info.targets.includes(0) && info.targets.includes(3) && info.targets.length === 6,
        info)
    handleUseCard(s, sun.playerId, { cardId: 'ls-heart', targetIndices: [0, 3] } as any)
    for (let i = 0; i < 6 && s.negateWindow; i++) negateWindowTimeout(s)
    check('鸾锁：视为【铁索连环】使用并横置目标', s.generals[0].chained === true && s.generals[3].chained === true,
        { pt: s.generals[3].chained, zf: s.generals[0].chained, log: s.log.slice(-3).map((x: any) => x.text ?? x) })
    syncLuansuoReleasedSuits(s)
    check('鸾锁：同花色牌进入弃牌堆后该花色不再视为铁索连环', luansuoSuitActive(s, CardSuit.HEART) === false
        && luansuoSuitActive(s, CardSuit.SPADE) === true,
    { released: pt.luanSuoReleasedSuits, heart: luansuoSuitActive(s, CardSuit.HEART), spade: luansuoSuitActive(s, CardSuit.SPADE) })
}

{
    const s = setup(build(['pangtong_shen', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 4302), 4302)
    const pt = s.generals[3]
    const sun = s.generals[4]
    s.activeGeneralIndex = 4
    maybePangtongShenLuansuoTurnStart(s, pt)
    sun.hand = [
        basic('ld-1', BasicCardName.PEACH, CardSuit.HEART), basic('ld-2', BasicCardName.PEACH, CardSuit.HEART),
        basic('ld-3', BasicCardName.PEACH, CardSuit.HEART), basic('ld-4', BasicCardName.PEACH, CardSuit.HEART),
        basic('ld-5', BasicCardName.PEACH, CardSuit.HEART),
    ] as never
    s.turnPhase = TurnPhase.DISCARD
    check('鸾锁：随机弃置手牌也被阻止', discardRandomHandCardOf(s, s.generals[0], sun) === undefined)
    handleDiscard(s, sun.playerId, ['ld-1', 'ld-2'])
    check('鸾锁：不能弃置手牌，弃牌阶段无法弃牌', sun.hand.length === 5, sun.hand.length)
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

// ── ④：徐氏·伏诛：男性结束阶段、牌堆数条件与依次用杀 ────────
{
    const s = baseSetup(['xushi', 'diaochan', 'sunquan'], 9403, 4)
    const xushi = s.generals[3]
    const female = s.generals[4]
    const male = s.generals[5]
    s.deck = Array.from({ length: 31 }, (_, i) => basic(`big-${i}`)) as never
    maybeXushiFuzhuEnd(s, male)
    check('伏诛：牌堆数大于体力十倍时不询问',
        !s.pendingResponseQueue.some((p: any) => (p.context as any)?.skillId === 'xushi_fuzhu'), queue(s))
    s.deck = Array.from({ length: 30 }, (_, i) => basic(`ok-${i}`)) as never
    maybeXushiFuzhuEnd(s, female)
    check('伏诛：女性角色结束阶段不触发',
        !s.pendingResponseQueue.some((p: any) => (p.context as any)?.skillId === 'xushi_fuzhu'), queue(s))
    maybeXushiFuzhuEnd(s, male)
    check('伏诛：男性结束阶段且牌堆数达标时询问',
        !!findPending(s, 'xushi_fuzhu'), queue(s))
}

// ── ⑤：徐氏·伏诛：依次使用所有【杀】，至多游戏人数，然后洗牌 ──
{
    const s = baseSetup(['xushi', 'diaochan', 'sunquan'], 9404, 5)
    const xushi = s.generals[3]
    const male = s.generals[5]
    xushi.hp = 3
    s.deck = [
        basic('s1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        basic('s2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        basic('s3', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        basic('s4', BasicCardName.ATTACK, CardSuit.HEART, 10),
        basic('s5', BasicCardName.ATTACK, CardSuit.DIAMOND, 11),
        basic('s6', BasicCardName.ATTACK, CardSuit.SPADE, 12),
        basic('s7', BasicCardName.ATTACK, CardSuit.CLUB, 13),
        basic('other', BasicCardName.PEACH, CardSuit.HEART, 3),
    ] as never
    male.hand = Array.from({ length: 7 }, (_, i) => basic(`dodge-${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 2)) as never
    maybeXushiFuzhuEnd(s, male)
    handleRespond(s, xushi.playerId, { action: 'confirm' } as any)
    let guard = 0
    while (s.pendingResponseQueue.length > 0 && guard++ < 40) {
        const p: any = s.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE) {
            const dodges = male.hand.filter((c: any) => c.name === BasicCardName.DODGE)
            if (dodges.length === 0) {
                handleRespond(s, male.playerId, { action: 'decline' } as any)
            } else {
                handleRespond(s, male.playerId, { cardId: dodges[0].id } as any)
            }
        } else if (p.context?.autoExecute) {
            processAutoExecutePending(s)
        } else {
            break
        }
    }
    check('伏诛：依次使用的【杀】至多为游戏人数（6人局最多6张）',
        (s.log ?? []).filter((l: any) => /【伏诛】对【.*】使用.*【杀】/.test(String(l?.text ?? l))).length === 6,
        (s.log ?? []).map((l: any) => String(l?.text ?? l)).filter((t: string) => t.includes('伏诛')))
    check('伏诛：结算后洗牌，未被使用的【杀】仍留在牌堆',
        s.deck.length === 2 && s.deck.some((c: any) => c.id === 'other') && s.deck.some((c: any) => c.id === 's7')
            && (s.log ?? []).some((l: any) => String(l?.text ?? l).includes('【伏诛】洗牌')),
        { deck: s.deck.map((c: any) => c.id), log: (s.log ?? []).slice(-6) })
}
}

// ── 第三十五批 pending 条款补断（中流 / 去惑 / 间难 / 义叱 / 蹈节 / 矫节 / 纷势 / 承望） ──

// 中流（族王昶 / 族王明山）：使用的牌不来自同族手牌 ⇒ 武将牌上的技能视为未发动过
{
    const runZhongliu = (gid: string, seed: number) => {
        const s = build([gid, 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], seed)
        const g = s.generals[3]
        s.turnSerial = seed
        g.skillsUsedThisTurn = ['some_skill']
        g.dianqueTurn = seed
        g.shengmoRound = 1
        g.kaijiTargetsRound = { '0': 1 }
        noteExpansionCardUsed(s, g, card('zl-1', BasicCardName.ATTACK, CardSuit.SPADE, 7), [], undefined, false, true)
        const keptOnClan = (g.skillsUsedThisTurn ?? []).includes('some_skill')
        noteExpansionCardUsed(s, g, card('zl-2', BasicCardName.ATTACK, CardSuit.SPADE, 8), [], undefined, false, false)
        return keptOnClan && (g.skillsUsedThisTurn ?? []).length === 0 && g.dianqueTurn === undefined
            && g.shengmoRound === undefined && g.kaijiTargetsRound?.['0'] === 1
            && (s.log ?? []).some((l: any) => String(l?.text ?? l).includes('【中流】'))
    }
    const wc = runZhongliu('wangchang_zu', 611)
    const wms = runZhongliu('wangmingshan_zu', 612)
    check('中流：族王昶使用的牌不来自同族手牌 ⇒ 武将牌上的技能视为未发动过', wc, wc)
    check('中流：族王明山使用的牌不来自同族手牌 ⇒ 武将牌上的技能视为未发动过', wms, wms)
}

// 佯疾（族荀爽）：未造成伤害时可将一张牌当【乐不思蜀】对当前回合角色使用
{
    const s = build(['xunshuang_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 655)
    const xs = s.generals[3]
    s.turnSerial = 655
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    xs.hand = [
        card('bj-draw', TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK, { trickType: 'instant' }),
        card('bj-le', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
    ]
    s.deck = Array.from({ length: 6 }, (_, i) => card(`bjd-${i}`, BasicCardName.PEACH, CardSuit.CLUB, 4))
    maybeXunshuangBanjiPrep(s, xs)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['bj-draw'] } as any)
    negateWindowTimeout(s)
    const leAsk = findPending(s, 'xunshuang_zu_banji_le')
    check('佯疾：使用的牌未造成伤害后可当【乐不思蜀】使用', !!leAsk, queue(s))
    if (leAsk) {
        s.pendingResponseQueue = [leAsk, ...s.pendingResponseQueue.filter((p: any) => p !== leAsk)]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        s.pendingResponseQueue = s.pendingResponseQueue.filter((p: any) => p.context?.skillId === 'xunshuang_zu_banji_le_pick')
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['bj-le'] } as any)
        check('佯疾：将一张牌当【乐不思蜀】置于当前回合角色判定区且原牌进弃牌堆',
            xs.judgeZone.some((c: any) => c.name === TrickCardName.OVERINDULGENCE)
            && s.discard.some((c: any) => c.id === 'bj-le') && !xs.hand.some((c: any) => c.id === 'bj-le'),
            { queue: queue(s), judge: xs.judgeZone.map((c: any) => c.name), discard: s.discard.map((c: any) => c.id), hand: xs.hand.map((c: any) => c.id) })
    }
}

// 去惑（族杨赐 / 族杨彪）：每回合第一次不因使用/打出/弃置失去手牌中的【酒】或装备牌后，令同族回复1点体力
{
    const runQuhuo = (gid: string, sid: string, seed: number) => {
        const s = build([gid, 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], seed)
        const g = s.generals[3]
        s.turnSerial = seed
        g.hp = g.maxHp - 1
        g.hand = [card('qh-wine', BasicCardName.WINE, CardSuit.SPADE, 9)]
        s.pendingResponseQueue = []
        syncCardState(s)
        g.hand = []
        syncCardState(s)
        const ask = findPending(s, sid)
        if (!ask) return false
        s.pendingResponseQueue = [ask]
        const hpBefore = g.hp
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'quhuo_3' } as any)
        return g.hp === hpBefore + 1 && g.quhuoTurn === seed
            && (s.log ?? []).some((l: any) => String(l?.text ?? l).includes('【去惑】'))
    }
    const yc = runQuhuo('yangci_zu', 'yangci_zu_quhuo', 621)
    const yb = runQuhuo('yangbiao_zu', 'yangbiao_zu_quhuo', 622)
    check('去惑：族杨赐失去【酒】后询问同族并令其回复1点体力', yc, yc)
    check('去惑：族杨彪失去【酒】后询问同族并令其回复1点体力', yb, yb)
}

// 间难（族杨彪）：摸两张记为“间难”牌；阶段内角色失去所有间难牌后询问执行一项（每回合每项限一次）
{
    const s = build(['yangbiao_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 651)
    const yb = s.generals[3]
    s.turnSerial = 651
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = [
        card('jn-a', BasicCardName.ATTACK, CardSuit.HEART, 2),
        card('jn-b', BasicCardName.DODGE, CardSuit.SPADE, 3),
        card('jn-c', BasicCardName.PEACH, CardSuit.CLUB, 4),
        card('jn-d', BasicCardName.PEACH, CardSuit.CLUB, 5),
        card('jn-e', BasicCardName.PEACH, CardSuit.CLUB, 6),
    ]
    maybeYangbiaoJiannanStart(s, yb)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('间难：出牌阶段开始摸两张牌并记为“间难”牌',
        yb.hand.length === 2 && (yb.jiannanCardIds ?? []).length === 2 && yb.jiannanCountTurn === 1,
        { hand: yb.hand.map(c => c.id), ids: yb.jiannanCardIds, count: yb.jiannanCountTurn })
    yb.hand = []
    syncCardState(s)
    const ask = findPending(s, 'yangbiao_zu_jiannan_trigger')
    check('间难：一名角色失去所有“间难”牌后询问执行一项',
        !!ask && ((ask as any).context?.options ?? []).length === 4, queue(s))
    if (ask) {
        s.pendingResponseQueue = [ask]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'jn2' } as any)
        if (findPending(s, 'yangbiao_zu_jiannan_target')) {
            handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
        }
        check('间难：选「摸两张牌」→ 当前回合角色摸两张、该项记入本回合已选',
            yb.hand.length === 2 && (yb.jiannanOptionsTurn ?? []).includes(2),
            { hand: yb.hand.length, opts: yb.jiannanOptionsTurn })
        if (typeof yb.jiannanActivePhaseKey === 'string') {
            yb.jiannanActivePhaseKey = yb.jiannanActivePhaseKey.replace(/\|done$/, '')
        }
        s.pendingResponseQueue = []
        maybeYangbiaoJiannanCheck(s)
        const again = findPending(s, 'yangbiao_zu_jiannan_trigger')
        const actions = ((again as any)?.context?.options ?? []).map((o: any) => o.action)
        check('间难：每回合每个选项限一次（已选过的项不再出现）',
            !!again && actions.length === 3 && !actions.includes('jn2'), actions)
    }
}

// 义叱（族杨彪）：结束阶段拼点；赢 ⇒ 没赢的角色依次执行“间难”前 X 个选项
{
    const s = build(['yangbiao_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 641)
    const yb = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 641
    yb.jiannanCountTurn = 2
    yb.hand = [card('yc-a', BasicCardName.ATTACK, CardSuit.SPADE, 13)]
    foe.hand = [card('yc-b', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.pendingResponseQueue = []
    maybeYangbiaoYichiEnd(s, yb)
    const ycAsk = findPending(s, 'yangbiao_zu_yichi_target')
    check('义叱：结束阶段先给出人工确认/选目标窗口，不自动发起拼点',
        !!ycAsk && !s.pindian, { queue: queue(s), pindian: s.pindian })
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    check('义叱：选择目标后发起拼点（X 取本回合间难次数）',
        s.pindian?.skillId === 'yangbiao_zu_yichi' && s.pindian?.extra?.yangbiaoYichiX === 2, s.pindian)
    s.pindian = undefined
    s.pendingResponseQueue = []

    const s2 = build(['yangbiao_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 642)
    const yb2 = s2.generals[3]
    const foe2 = s2.generals[0]
    foe2.hand = [
        card('yi-1', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('yi-2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('yi-3', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    s2.deck = Array.from({ length: 4 }, (_, i) => card(`yid-${i}`, BasicCardName.PEACH, CardSuit.CLUB, 6))
    applyYangbiaoYichiWin(s2, yb2, foe2, 2)
    check('义叱：拼点赢后没赢的角色依次执行前 X 个间难选项（弃2再摸2）',
        foe2.hand.length === 3 && s2.discard.filter(c => /^yi-\d/.test(c.id)).length === 2
        && foe2.hand.filter(c => String(c.id).startsWith('yid-')).length === 2,
        { hand: foe2.hand.map(c => c.id), discard: s2.discard.map(c => c.id) })
}

// 蹈节（族荀爽 / 族荀粲）：每回合第一次使用非伤害普通锦囊后询问失去1点体力或一个锁定技
{
    const runDaojie = (gid: string, sid: string, seed: number) => {
        const s = build([gid, 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], seed)
        const g = s.generals[3]
        s.turnSerial = seed
        s.activeGeneralIndex = 3
        s.pendingResponseQueue = []
        g.hand = [card('dj-a', TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK, { trickType: 'instant' })]
        s.deck = Array.from({ length: 10 }, (_, i) => card(`djd-${seed}-${i}`, BasicCardName.PEACH, CardSuit.CLUB, 3))
        handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dj-a', targetIndices: [] } as any)
        negateWindowTimeout(s)
        const ask = findPending(s, sid)
        if (!ask) return false
        s.pendingResponseQueue = [ask]
        const mandatory = (ask as any).context?.mandatory === true
        const hpBefore = g.hp
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'loseHp' } as any)
        return mandatory && g.hp === hpBefore - 1 && g.daojieTurn === seed && g.hand.some(c => c.id === 'dj-a')
    }
    const xs = runDaojie('xunshuang_zu', 'xunshuang_zu_daojie', 631)
    const xc = runDaojie('xuncan_zu', 'xuncan_zu_daojie', 632)
    check('蹈节：族荀爽使用非伤害普通锦囊后询问失去体力并收回此牌', xs, xs)
    check('蹈节：族荀粲使用非伤害普通锦囊后询问失去体力并收回此牌', xc, xc)
}

// 矫节（族诸葛诞）：魏势力技，当你使用牌后，你可以获得其他角色各一张牌；
// 每有一张获得牌与本回合首张牌类型不同，你便失去1点体力或变更势力至吴。
{
    const s = build(['zhugedan_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 661)
    const zd = s.generals[3]
    s.turnSerial = 661
    s.pendingResponseQueue = []
    const first = card('jj-use', BasicCardName.DODGE, CardSuit.HEART, 2)
    zd.hand = [first]
    const sameType = s.generals[0]
    const diffType = s.generals[1]
    for (const idx of [2, 4, 5]) s.generals[idx].hand = []
    sameType.hand = [card('jj-o1', BasicCardName.DODGE, CardSuit.CLUB, 3)]
    diffType.hand = [card('jj-o2', TrickCardName.DISMANTLE, CardSuit.SPADE, 4, CardCategory.TRICK, { trickType: 'instant' })]
    // 文本「你可以获得」：先放弃，不拿牌
    runCardUsedHooks(s, zd, first)
    let jjAsk = findPending(s, 'zhugedan_zu_jiaojie')
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('矫节：使用牌后可选择不发动（放弃则不获得牌）',
        !!jjAsk && sameType.hand.length === 1 && diffType.hand.length === 1 && zd.hand.length === 1 && zd.hp === zd.maxHp,
        { ask: !!jjAsk, same: sameType.hand.length, diff: diffType.hand.length, hp: zd.hp })
    // 发动：获得其他角色各一张牌；拿到类型不同的牌 → 询问失去1点体力或变更势力至吴
    runCardUsedHooks(s, zd, first)
    jjAsk = findPending(s, 'zhugedan_zu_jiaojie')
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'jiaojie' } as any)
    const jjChoice = findPending(s, 'zhugedan_zu_jiaojie_choice')
    check('矫节：发动后获得其他角色各一张牌并询问类型不同牌的处理',
        !!jjAsk && sameType.hand.length === 0 && diffType.hand.length === 0 && zd.hand.length === 3 && !!jjChoice,
        { zd: zd.hand.map(c => c.id), choice: !!jjChoice, queue: queue(s) })
    const hpBeforeWu = zd.hp
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'toWu' } as any)
    check('矫节：选择变更势力至吴 ⇒ 不失去体力',
        zd.kingdomOverride === 'wu' && zd.hp === hpBeforeWu,
        { kingdom: zd.kingdomOverride, hp: zd.hp })
    // 已变更势力至吴后：不再是魏势力，用牌不发动
    sameType.hand = [card('jj-o3', BasicCardName.DODGE, CardSuit.CLUB, 5)]
    s.pendingResponseQueue = []
    runCardUsedHooks(s, zd, first)
    check('矫节：变更势力至吴后不再发动（魏势力技）',
        !findPending(s, 'zhugedan_zu_jiaojie') && sameType.hand.length === 1, queue(s))
}
// 矫节②：文本无「每回合限一次」——同回合再次使用牌仍会询问；选择失去1点体力
{
    const s = build(['zhugedan_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 662)
    const zd = s.generals[3]
    s.turnSerial = 662
    s.pendingResponseQueue = []
    const first = card('jj2-use', BasicCardName.DODGE, CardSuit.HEART, 2)
    zd.hand = [first]
    for (const idx of [2, 4, 5]) s.generals[idx].hand = []
    s.generals[0].hand = [card('jj2-o1', BasicCardName.DODGE, CardSuit.CLUB, 3)]
    s.generals[1].hand = []
    runCardUsedHooks(s, zd, first)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'jiaojie' } as any)
    check('矫节：获得牌与首张牌类型相同时不询问失去体力/变更势力',
        zd.hand.length === 2 && zd.hp === zd.maxHp && zd.kingdomOverride === undefined
        && !findPending(s, 'zhugedan_zu_jiaojie_choice'),
        { hand: zd.hand.length, hp: zd.hp, queue: queue(s) })
    s.generals[0].hand = [card('jj2-o2', TrickCardName.DISMANTLE, CardSuit.SPADE, 4, CardCategory.TRICK, { trickType: 'instant' })]
    runCardUsedHooks(s, zd, first)
    const askAgain = findPending(s, 'zhugedan_zu_jiaojie')
    check('矫节：文本无每回合限一次 ⇒ 同回合再次使用牌仍可发动', !!askAgain, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'jiaojie' } as any)
    const choice2 = findPending(s, 'zhugedan_zu_jiaojie_choice')
    const hpBeforeLose = zd.hp
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'loseHp' } as any)
    check('矫节：选择失去1点体力 ⇒ 体力-1、势力仍为魏',
        !!choice2 && zd.hp === hpBeforeLose - 1 && zd.kingdomOverride === undefined,
        { hp: zd.hp, kingdom: zd.kingdomOverride, choice: !!choice2 })
}

// 纷势（族诸葛诞 / 族诸葛瞻 / 族诸葛果）：同族手牌数等于势力数（按势力，不是阵营）时锦囊额外结算一次，每回合限一次
{
    const s = build(['zhugedan_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 671)
    const zd = s.generals[3]
    s.turnSerial = 671
    const kingdomCount = new Set(s.generals.map(g => getGeneralById(g.generalId)?.kingdom)).size
    const factionCount = new Set(s.generals.map((g: any) => g.faction)).size
    zd.hand = Array.from({ length: kingdomCount }, (_, i) => card(`fs-h-${i}`, BasicCardName.DODGE, CardSuit.HEART, 3))
    check('纷势：同族手牌数等于势力数时锦囊可额外结算（按势力不按阵营）',
        kingdomCount !== factionCount && fenshiExtraAllowed(s, zd),
        { kingdomCount, factionCount })
    zd.hand = zd.hand.slice(0, factionCount)
    check('纷势：同族手牌数只等于阵营数（不等于势力数）时不可额外结算', !fenshiExtraAllowed(s, zd), factionCount)
    zd.hand = Array.from({ length: kingdomCount }, (_, i) => card(`fs-h2-${i}`, BasicCardName.DODGE, CardSuit.HEART, 3))
    zd.fenshiTurn = 671
    check('纷势：每回合限一次', !fenshiExtraAllowed(s, zd), zd.fenshiTurn)

    const s2 = build(['zhugedan_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 672)
    const zd2 = s2.generals[3]
    s2.turnSerial = 672
    s2.activeGeneralIndex = 3
    s2.turnPhase = TurnPhase.ACTION
    s2.pendingResponseQueue = []
    zd2.hand = [
        card('fs-draw', TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK, { trickType: 'instant' }),
        card('fs-x1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('fs-x2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('fs-x3', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('fs-x4', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    s2.deck = Array.from({ length: 10 }, (_, i) => card(`fsd-${i}`, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(s2, HUMAN_PLAYER_ID, { cardId: 'fs-draw', targetIndices: [] } as any)
    for (let i = 0; i < 4; i += 1) negateWindowTimeout(s2)
    const fsLogs = (s2.log ?? []).map((l: any) => String(l?.text ?? l))
    check('纷势：使用普通锦囊时额外结算并记本回合已发动（无中生有摸 2+2=4 张）',
        zd2.fenshiTurn === 672 && zd2.hand.length === 8 && s2.negateWindow === undefined
        && fsLogs.filter(t => t.includes('【无中生有】摸了 2 张牌')).length === 2
        && fsLogs.some(t => t.includes('【纷势】：无中生有额外结算一次'))
        && s2.discard.filter((c: any) => c.id === 'fs-draw').length === 1,
        { hand: zd2.hand.length, fenshiTurn: zd2.fenshiTurn, discard: s2.discard.map((c: any) => c.id), log: fsLogs.slice(-8) })
}

// 承望（族诸葛瞻）：首次使用一个花色的牌后询问是否自伤，阳/阴效果改为本人选择
{
    const s = build(['zhugezhan_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 681)
    const zz = s.generals[3]
    s.turnSerial = 681
    s.roundSerial = 681
    s.pendingResponseQueue = []
    zz.hp = zz.maxHp - 2
    for (const g of s.generals) if (g !== zz) g.hand = []
    zz.hand = [card('cw-use', BasicCardName.ATTACK, CardSuit.HEART, 7)]
    s.deck = [
        card('cw-draw', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('cw-draw2', BasicCardName.PEACH, CardSuit.HEART, 7),
    ]
    s.discard = [
        card('cw-d1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('cw-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        card('cw-d3', BasicCardName.PEACH, CardSuit.CLUB, 4),
        card('cw-d4', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    runCardUsedHooks(s, zz, zz.hand[0])
    const cwAsk = findPending(s, 'zhugezhan_zu_chengwang')
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'activate' } as any)
    const cwPick = findPending(s, 'zhugezhan_zu_chengwang_yang_pick') as any
    check('承望：阳 · 首次使用花色后询问是否自伤并从弃牌堆选花色不同的牌',
        !!cwAsk && zz.hp === zz.maxHp - 3 && !!cwPick
        && (cwPick.context?.candidateCardIds ?? []).length === 4,
        { hp: zz.hp, queue: queue(s) })
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['cw-d1', 'cw-d2', 'cw-d3', 'cw-d4'] } as any)
    check('承望：阳选择4张花色不同的弃牌后获得并转为阴',
        zz.chengwangYang === false && zz.hand.length === 5
        && zz.hand.filter(c => String(c.id).startsWith('cw-d')).length === 4
        && (s.log ?? []).some((l: any) => String(l?.text ?? l).includes('【承望】从弃牌堆获得4张花色不同的牌')),
        { yang: zz.chengwangYang, hand: zz.hand.map(c => c.id) })
    check('承望：手牌数变为全场最多时进入回复体力询问',
        !!findPending(s, 'zhugezhan_zu_chengwang_heal'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
    check('承望：选择自己回复1点体力', zz.hp === zz.maxHp - 2, { hp: zz.hp })
    // 同花色再次使用不触发
    const hpSame = zz.hp
    runCardUsedHooks(s, zz, card('cw-same', BasicCardName.ATTACK, CardSuit.HEART, 9))
    check('承望：同一花色再次使用不触发', zz.hp === hpSame && zz.chengwangYang === false, { hp: zz.hp, yang: zz.chengwangYang })
    // 另一花色 → 阴：询问确认后重铸同花色牌，转换回阳
    runCardUsedHooks(s, zz, card('cw-spade', BasicCardName.ATTACK, CardSuit.SPADE, 10))
    check('承望：另一花色先询问是否发动', !!findPending(s, 'zhugezhan_zu_chengwang'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'activate' } as any)
    const cwYinPick = findPending(s, 'zhugezhan_zu_chengwang_yin_pick') as any
    check('承望：阴 · 询问重铸同花色手牌', !!cwYinPick
        && (cwYinPick.context?.candidateCardIds ?? []).length === 1, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['cw-d4'] } as any)
    check('承望：阴重铸后转换回阳',
        zz.chengwangYang === true
        && (s.log ?? []).some((l: any) => String(l?.text ?? l).includes('【承望】重铸1张')),
        { yang: zz.chengwangYang, hand: zz.hand.map(c => c.id) })
    // 清掉可能触发的回血询问并保留状态
    while (findPending(s, 'zhugezhan_zu_chengwang_heal')) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    }
    // 文本「每轮」：同一轮内换到他人回合（turnSerial 变、roundSerial 不变）同花色不重复触发
    const logLenBefore = (s.log ?? []).length
    s.turnSerial = 700
    const hpSameRound = zz.hp
    runCardUsedHooks(s, zz, card('cw-spade-same-round', BasicCardName.ATTACK, CardSuit.SPADE, 11))
    check('承望：每轮每种花色一次（同轮换回合不重置）',
        zz.hp === hpSameRound && zz.chengwangYang === true
        && !findPending(s, 'zhugezhan_zu_chengwang')
        && !(s.log ?? []).slice(logLenBefore).some((l: any) => String(l?.text ?? l).includes('【承望】')),
        { hp: zz.hp, yang: zz.chengwangYang, log: (s.log ?? []).slice(logLenBefore).map((l: any) => String(l?.text ?? l)) })
    // 进入下一轮（roundSerial 变化）：同花色重新询问
    s.roundSerial = 682
    s.turnSerial = 701
    runCardUsedHooks(s, zz, card('cw-spade-next-round', BasicCardName.ATTACK, CardSuit.SPADE, 12))
    const nextRoundAsk = findPending(s, 'zhugezhan_zu_chengwang')
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('承望：进入下一轮后同花色重新询问', !!nextRoundAsk && zz.chengwangYang === true,
        { yang: zz.chengwangYang, queue: queue(s) })
}

// 间难：「失去最后的手牌」必须是阶段内从有手牌变成空手牌；阶段开始就空手的不触发
{
    const s = build(['yangbiao_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 652)
    const yb = s.generals[3]
    const emptySeat = s.generals[0]
    s.turnSerial = 652
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []
    s.deck = [
        card('jn2-a', BasicCardName.ATTACK, CardSuit.HEART, 2),
        card('jn2-b', BasicCardName.DODGE, CardSuit.SPADE, 3),
    ]
    maybeYangbiaoJiannanStart(s, yb)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    s.pendingResponseQueue = []
    maybeYangbiaoJiannanCheck(s)
    check('间难：阶段开始就空手的角色不算失去最后手牌',
        !findPending(s, 'yangbiao_zu_jiannan_trigger'), queue(s))
    // 空手角色摸到牌后重新纳入观察，再失去最后一张才算事件
    emptySeat.hand = [card('jn2-x', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    maybeYangbiaoJiannanCheck(s)
    emptySeat.hand = []
    maybeYangbiaoJiannanCheck(s)
    check('间难：先摸到牌再失去最后手牌后触发询问',
        !!findPending(s, 'yangbiao_zu_jiannan_trigger'), queue(s))
}
// 义叱：取消选目标不发起拼点、不消耗手牌
{
    const s = build(['yangbiao_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 643)
    const yb = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 643
    yb.jiannanCountTurn = 2
    yb.hand = [card('yc-c', BasicCardName.ATTACK, CardSuit.SPADE, 12)]
    foe.hand = [card('yc-d', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.pendingResponseQueue = []
    s.pindian = undefined
    maybeYangbiaoYichiEnd(s, yb)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('义叱：取消选目标不发起拼点且保留手牌',
        !s.pindian && yb.hand.length === 1 && !findPending(s, 'yangbiao_zu_yichi_target'), { pindian: s.pindian, queue: queue(s) })
}
finishChecks('乱斗池机制断言：回合阶段与轮次触发')
