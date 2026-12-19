
import { dealDamage, handleRespond, handleUseCard, handleUseSkill, negateWindowTimeout, chainGeneral, discardRandomHandCardOf, processAutoExecutePending, syncCardState } from '../../src/engine/game-actions'
import { CardSuit, TurnPhase, BasicCardName, ResponseType, CardCategory, EquipSlot, TrickCardName, Card, TrickType, EquipmentCardName } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById, getGeneralName } from '../../src/engine/generals'
import { extraJudgeSuit, noteJudgeFinishedHooks } from '../../src/engine/game-actions/judge-extra-hooks'
import { maybeWeiguanZhongyun } from '../../src/engine/game-actions/zu-zhuge-misc-skills'
import { chizhangBlocksCard } from '../../src/engine/game-actions/legal-gates'
import { runCardUsedHooks } from '../../src/engine/game-actions/card-used-hooks'
import { maybeLutanKuquStart, maybeXunshuangBanjiPrep, maybeXunshuangQingliAll } from '../../src/engine/game-actions/zu-xun-lu-skills'
import { maybeYangciQieyiStart, maybeYangciJiandzhiEnd, maybeYangbiaoJiannanStart } from '../../src/engine/game-actions/wang-yang-zu-skills'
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
    check('智诫：展示其一张手牌并记录',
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

finishChecks('乱斗池机制断言：回合阶段与轮次触发')
