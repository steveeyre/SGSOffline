
import { dealDamage, handleRespond, handleUseCard, handleUseSkill, negateWindowTimeout, processAutoExecutePending, syncCardState } from '../../src/engine/game-actions'
import { CardSuit, TurnPhase, BasicCardName, ResponseType, TrickCardName, CardCategory, EquipSlot, Card, EquipmentCardName } from 'sgsoffline-shared'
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
import { doubleHuojunSkill, huojunSkillBudget, huoyiLastNames, huoyiNameNeededNow, huoyiUniqueNeeded, applyQiaosiConversion, qiaosiSideOf, qiaosiSides, qiaosiSoloName, xufurenSkillUsable, zaozhiPreview, zaozhiX, XUFUREN_ZHIRU_NAMES, XUFUREN_ZHIRU, XUFUREN_DONGGANG } from '../../src/engine/game-actions/zaozhi-skills'
import '../../src/engine/game-actions/skill-core'
import '../../src/engine/game-actions/damage'
import { markPlayedBasic } from '../../src/engine/game-actions/respond-tail'
import { maybeLechenEmpowerExtraTrick, maybeLechenPoruiEnd } from '../../src/engine/game-actions/lechen-zhanghu-skills'
import { lechenGonghuEmpowered, zhanghuTongyuanEmpowered } from '../../src/engine/game-actions/lechen-zhanghu-state'
import { slashMaxTargets } from '../../src/engine/game-actions/card-play'
import { recoverHp } from '../../src/engine/game-actions/base'
import { maybeGanfurenZhijieActionStart, maybeGanfurenZhijiePhaseEnd } from '../../src/engine/game-actions/ganfuren-skills'
import { maybeXushiFuzhuEnd } from '../../src/engine/game-actions/brawl-phase-skills'
import { maybeDongheFuxuTurnEnd, maybeXushiWenguaGive } from '../../src/engine/game-actions/brawl-hand-skills'

{

// 抚驭（族诸葛诞）：造成伤害后的交牌、选目标、获得牌都由本人手选，不再由引擎代选
{
    const s = build(['zhugedan_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 47)
    const zd = s.generals[3]
    const victim = s.generals[4]
    zd.kingdomOverride = 'wu'
    zd.hp = zd.maxHp - 1
    zd.hand = [
        card('fy1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('fy2', BasicCardName.DODGE, CardSuit.HEART, 6),
    ]
    victim.hand = [card('fy-t', BasicCardName.PEACH, CardSuit.CLUB, 7)]
    s.turnSerial = 70
    s.pendingResponseQueue = []
    dealDamage(s, zd, victim, 1)
    check('抚驭：伤害后询问是否发动（不是引擎直接代选交牌）',
        !!findPending(s, 'zhugedan_zu_fuyu'), s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'fuyu' } as any)
    check('抚驭：交给哪名角色由族诸葛诞自己选',
        !!findPending(s, 'zhugedan_zu_fuyu_target'), s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    const givePick = findPending(s, 'zhugedan_zu_fuyu_give') as any
    check('抚驭：交出哪张牌由族诸葛诞自己选（不是 lowValueCard）',
        !!givePick && (givePick.context?.candidateCardIds ?? []).includes('fy1')
        && (givePick.context?.candidateCardIds ?? []).includes('fy2'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['fy1'] } as any)
    const gainPick = findPending(s, 'zhugedan_zu_fuyu_gain') as any
    check('抚驭：获得其哪X张牌由族诸葛诞自己选（不是引擎代选）',
        !!gainPick && (gainPick.context?.candidateCardIds ?? []).length === 2,
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['fy-t'] } as any)
    check('抚驭：类型均相同时由本人选择回复体力或令其摸牌',
        !!findPending(s, 'zhugedan_zu_fuyu_choice')
        && zd.hand.some(c => c.id === 'fy-t') && victim.hand.some(c => c.id === 'fy1'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
}

// 断鞅（黄祖）：造成伤害后重铸哪至多两张牌由黄祖自己选，不再由 lowValueCard 代挑
{
    const s = build(['huangzu_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 49)
    const hz = s.generals[3]
    const victim = s.generals[4]
    hz.hand = []
    victim.hand = [
        card('dy-1', BasicCardName.PEACH, CardSuit.HEART, 9),
        card('dy-2', BasicCardName.ATTACK, CardSuit.SPADE, 2),
    ]
    s.deck = [
        card('dy-d1', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('dy-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
        card('dy-d3', BasicCardName.PEACH, CardSuit.CLUB, 6),
        card('dy-d4', BasicCardName.PEACH, CardSuit.CLUB, 7),
        card('dy-d5', BasicCardName.PEACH, CardSuit.CLUB, 8),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: 3,
        context: {
            skillId: 'huangzu_shi_duanyang_pick',
            skillName: '断鞅',
            candidateCardIds: ['dy-1', 'dy-2'],
            huangzu_shi_duanyang_victimIndex: 4,
        },
    } as any]
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['dy-2'] } as any)
    check('断鞅：重铸哪张牌由黄祖本人选（不是 lowValueCard），选完摸四张',
        victim.hand.some(c => c.id === 'dy-1') && !victim.hand.some(c => c.id === 'dy-2')
        && s.discard.some(c => c.id === 'dy-2') && hz.hand.length === 4,
        { victim: victim.hand.map(c => c.id), hz: hz.hand.length, discard: s.discard.map(c => c.id) })
}
}

{

// 积粟：X 为点数大于手牌数的武将牌上牌数；预览模拟置牌+摸至X后 X 是否增加
{
    const s = build(['zaozhi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 71)
    const zz = s.generals[0]
    zz.hand = [card('js-1', 'dodge', CardSuit.HEART, 2), card('js-2', 'dodge', CardSuit.DIAMOND, 2)] as never
    zz.generalPile = [
        card('js-3', 'attack', CardSuit.SPADE, 5), card('js-4', 'dodge', CardSuit.CLUB, 1), card('js-5', 'peach', CardSuit.HEART, 7),
    ] as never
    check('积粟：X 只数点数大于手牌数的武将牌上牌（5/7 共 2 张）', zaozhiX(zz) === 2, zaozhiX(zz))
    const pv = zaozhiPreview(zz, card('js-6', 'attack', CardSuit.SPADE, 3))
    check('积粟：置牌后摸 2 张、X 未增加则允许', pv.xBefore === 2 && pv.drawCount === 2 && pv.xAfterDraw === 2 && pv.allowed,
        pv)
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

// ── 破锐：X 至多为 5 ───────────────────────────────────────────────
{
    const s = build(['lechen', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 392)
    s.turnSerial = 0
    const lc = s.generals[3]
    s.activeGeneralIndex = 0
    lc.hand = [basic('lp-cost'), basic('g1'), basic('g2'), basic('g3'), basic('g4'), basic('g5'),
        card('g6', BasicCardName.ATTACK, CardSuit.SPADE, 7), card('g7', BasicCardName.ATTACK, CardSuit.CLUB, 7)] as never
    const ended = s.generals[0]
    const target = s.generals[1]
    target.maxHp = 10; target.hp = 10
    target.hand = [] as never
    target.cardLossTurn = 0; target.cardLossCount = 7
    maybeLechenPoruiEnd(s, ended)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'activate' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['lp-cost'], cardId: 'lp-cost' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    declineResponses(s)
    check('破锐：X 至多为 5，视为使用 6 张【杀】',
        target.hp === 4 && !findPending(s, 'lechen_porui_give')
            && (s.log ?? []).some((l: any) => String(l?.text ?? l).includes('已删去交牌描述')),
        { hp: target.hp, pending: s.pendingResponseQueue.map((p: any) => p.type), log: (s.log ?? []).slice(-5).map((l: any) => l?.text) })
}

// ── 张虎 · 摧坚：收取所有【闪】与防具牌，再回给等量手牌 ──────────────
{
    const s = build(['zhanghu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 3910)
    const zh = s.generals[3]
    const target = s.generals[0]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    zh.hand = [basic('zh1', BasicCardName.ATTACK, CardSuit.SPADE), basic('zh2', BasicCardName.DODGE)] as never
    target.hand = [basic('zdodge', BasicCardName.DODGE), armorCard('zarmor-hand'),
        card('znormal', BasicCardName.ATTACK, CardSuit.CLUB, 8)] as never
    target.equip = { armor: armorCard('zarmor-equip') } as any
    const useRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhanghu_cuijian' } as any)
    const pick = findPending(s, 'zhanghu_cuijian_target')
    check('摧坚：出牌阶段限一次，可选择一名有手牌的角色',
        (!useRes || !('error' in (useRes as any))) && !!pick,
        { useRes, queue: s.pendingResponseQueue.map((p: any) => p.type) })
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('摧坚：其将所有【闪】和防具牌交给你',
        zh.hand.length === 5 && target.hand.length === 1
            && zh.hand.some(c => c.id === 'zdodge') && zh.hand.some(c => c.id === 'zarmor-hand')
            && zh.hand.some(c => c.id === 'zarmor-equip'),
        { zh: zh.hand.map(c => c.id), target: target.hand.map(c => c.id) })
    const give = findPending(s, 'zhanghu_cuijian_give')
    const giveIds = zh.hand.slice(0, 3).map(c => c.id)
    check('摧坚：然后交给其等量的牌', !!give && giveIds.length === 3)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: giveIds, cardId: giveIds[0] } as any)
    check('摧坚：回给 3 张后双方手牌数回到等量',
        target.hand.length === 4 && zh.hand.length === 2,
        { target: target.hand.length, zh: zh.hand.length })
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhanghu_cuijian' } as any)
    check('摧坚：本出牌阶段再次发动被拒绝',
        !!again && 'error' in (again as any) && !findPending(s, 'zhanghu_cuijian_target'),
        again)
}

// ── 摧坚 + 同援①：目标无【闪】时摸两张牌 ────────────────────────────
{
    const s = build(['zhanghu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 3911)
    const zh = s.generals[3]
    s.activeGeneralIndex = 3
    zh.zhanghuTongyuanTrickDone = true
    zh.hand = [] as never
    s.generals[0].hand = [basic('no-dodge', BasicCardName.DODGE)]
    s.generals[0].hand = [card('no-dodge-attack', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as never
    s.deck = [basic('top1', BasicCardName.DODGE), basic('top2', BasicCardName.DODGE)] as never
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhanghu_cuijian' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('同援：①触发后【摧坚】对没有【闪】的目标摸两张牌',
        zh.hand.length === 2, zh.hand.map(c => c.id))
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

// ── 智诫：使用同类别牌后摸一弃X，阶段结束比较获得与弃置 ──
{
    const s = build(['ganfuren', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 402)
    s.turnSerial = 2
    s.roundSerial = 2
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 4
    s.deck = deckCards(40)
    const gf = s.generals[3]
    const target = s.generals[4]
    const t1 = trick('zh-t1')
    const t2 = trick('zh-t2')
    target.hand = [t1, t2] as never
    maybeGanfurenZhijieActionStart(s, target)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const showPending = findPending(s, 'ganfuren_zhijie_show')
    check('智诫：弹出目标自选展示窗口', !!showPending, s.pendingResponseQueue.map(p => p.type))
    handleRespond(s, target.playerId, { cardIds: [t1.id] } as any)
    const handBefore = target.hand.length
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: t1.id } as any)
    declineResponses(s)
    // 第 1 张同类别：X=0，智诫摸 1（无中生有本身另外摸 2）
    check('智诫：第 1 张同类牌 X=0 只摸牌不弃牌',
        gf.ganfurenZhijieGainCount === 1
            && gf.ganfurenZhijieDiscardCount === 0
            && !findPending(s, 'ganfuren_zhijie_discard')
            && target.hand.length === handBefore - 1 + 2 + 1,
        { gain: gf.ganfurenZhijieGainCount, disc: gf.ganfurenZhijieDiscardCount, hand: target.hand.length })
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: t2.id } as any)
    declineResponses(s)
    const discardAsk = findPending(s, 'ganfuren_zhijie_discard')
    check('智诫：第 2 张同类牌 X=1 询问弃置一张',
        !!discardAsk && gf.ganfurenZhijieGainCount === 2 && gf.ganfurenZhijieDiscardCount === 0,
        { gain: gf.ganfurenZhijieGainCount, pending: s.pendingResponseQueue.map(p => p.type) })
    const handBeforeDiscard = target.hand.map(c => c.id)
    const pickId = target.hand[target.hand.length - 1]!.id
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [pickId] } as any)
    check('智诫：弃置后记账实际张数',
        gf.ganfurenZhijieDiscardCount === 1
            && target.hand.length === handBeforeDiscard.length - 1,
        { disc: gf.ganfurenZhijieDiscardCount, hand: target.hand.length, pending: s.pendingResponseQueue.map(p => p.type) })
    const gfBefore = gf.hand.length
    const tgtBefore = target.hand.length
    maybeGanfurenZhijiePhaseEnd(s, target)
    check('智诫：阶段结束获得 2 > 弃置 1，你与其各摸一张',
        gf.hand.length === gfBefore + 1
            && target.hand.length === tgtBefore + 1
            && gf.ganfurenZhijieTargetIndex === undefined,
        { gf: gf.hand.length - gfBefore, tgt: target.hand.length - tgtBefore })
}

// ── 智诫：获得不大于弃置时不摸牌 ──
{
    const s = build(['ganfuren', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 403)
    s.turnSerial = 3
    s.turnPhase = TurnPhase.ACTION
    s.deck = deckCards(10)
    const gf = s.generals[3]
    const target = s.generals[4]
    gf.ganfurenZhijieTargetIndex = 4
    gf.ganfurenZhijiePhaseKey = `${3}:${TurnPhase.ACTION}:0`
    gf.ganfurenZhijieGainCount = 1
    gf.ganfurenZhijieDiscardCount = 2
    const gfBefore = gf.hand.length
    maybeGanfurenZhijiePhaseEnd(s, target)
    check('智诫：获得不大于弃置时不摸牌',
        gf.hand.length === gfBefore && gf.ganfurenZhijieTargetIndex === undefined,
        { gf: gf.hand.length - gfBefore })
}

// ── 淑慎：一次获得至少两张牌后令其他角色回复1点体力 ──
{
    const s = build(['ganfuren', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 405)
    s.turnSerial = 20
    s.deck = deckCards(10)
    const gf = s.generals[3]
    const ally = s.generals[4]
    ally.hp = 2
    ally.hand = [] as never
    gf.hand = [] as never
    syncCardState(s)
    // 先只获得 1 张：不触发
    gf.hand.push(trick('sh-one'))
    syncCardState(s)
    check('淑慎：一次获得 1 张不触发', !findPending(s, 'ganfuren_shushen'))
    // 再一次获得 2 张：触发
    gf.hand.push(trick('sh-two-a'), trick('sh-two-b'))
    syncCardState(s)
    const ask = findPending(s, 'ganfuren_shushen')
    check('淑慎：一次获得至少两张牌后询问发动',
        !!ask && (ask.context as any).ganfuren_shushen_kind === 'gain',
        { pending: s.pendingResponseQueue.map(p => p.type), ctx: ask?.context })
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    check('淑慎：令一名其他角色回复1点体力',
        ally.hp === 3 && gf.ganfurenShushenGainTurn === 20,
        { allyHp: ally.hp, gainTurn: gf.ganfurenShushenGainTurn })
    // 同一回合再获得 2 张：每回合限一次，不再询问
    gf.hand.push(trick('sh-three-a'), trick('sh-three-b'))
    syncCardState(s)
    check('淑慎：获得分支每回合限一次',
        !findPending(s, 'ganfuren_shushen'),
        s.pendingResponseQueue.map(p => p.type))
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

// ── ②：徐氏·问卦：他角色交牌，置顶后双方从底部摸 ───────────
{
    const s = baseSetup(['xushi', 'huatuo', 'sunquan'], 9401, 4)
    const xushi = s.generals[3]
    const giver = s.generals[4]
    xushi.hand = [] as never
    giver.hand = [basic('g-dodge', BasicCardName.DODGE, CardSuit.HEART)] as never
    s.deck = [card('deck-a', BasicCardName.ATTACK, CardSuit.SPADE, 7, CardCategory.BASIC),
        card('deck-b', BasicCardName.PEACH, CardSuit.HEART, 3, CardCategory.BASIC)] as never
    maybeXushiWenguaGive(s, giver)
    const ask = findPending(s, 'xushi_wengua')
    check('问卦：任一角色的出牌阶段可询问交牌',
        !!ask && ask.type === ResponseType.SKILL_ACTIVATE_CONFIRM && ask.targetGeneralIndex === 4, queue(s))
    handleRespond(s, giver.playerId, { action: 'confirm' } as any)
    const pick = findPending(s, 'xushi_wengua_give')
    check('问卦：交牌者自选一张牌（可为装备）',
        !!pick && pick.type === ResponseType.SKILL_PICK_CARD && pick.targetGeneralIndex === 4, queue(s))
    handleRespond(s, giver.playerId, { cardId: 'g-dodge' } as any)
    const place = findPending(s, 'xushi_wengua_place')
    check('问卦：徐氏选择置顶或置底',
        !!place && place.targetGeneralIndex === 3 && ((place.context as any).options ?? []).length === 2, queue(s))
    handleRespond(s, xushi.playerId, { action: 'top' } as any)
    check('问卦：置顶后双方各从牌堆底摸一张，牌留在牌堆顶',
        s.deck[0]?.id === 'g-dodge'
            && xushi.hand.some((c: any) => c.id === 'deck-b')
            && giver.hand.some((c: any) => c.id === 'deck-a')
            && !giver.hand.some((c: any) => c.id === 'g-dodge'),
        { deck: s.deck.map((c: any) => c.id), xh: xushi.hand.map((c: any) => c.id), gh: giver.hand.map((c: any) => c.id) })
    maybeXushiWenguaGive(s, giver)
    check('问卦：同一角色同一出牌阶段限一次',
        !s.pendingResponseQueue.some((p: any) => (p.context as any)?.skillId === 'xushi_wengua'), queue(s))
}

// ── ③：徐氏·问卦：徐氏本人发动只摸一张；置底后从顶摸 ───────
{
    const s = baseSetup(['xushi', 'huatuo', 'sunquan'], 9402, 3)
    const xushi = s.generals[3]
    xushi.hand = [basic('self-dodge')] as never
    s.deck = [card('d1', BasicCardName.ATTACK, CardSuit.SPADE, 7, CardCategory.BASIC),
        card('d2', BasicCardName.PEACH, CardSuit.HEART, 3, CardCategory.BASIC)] as never
    maybeXushiWenguaGive(s, xushi)
    handleRespond(s, xushi.playerId, { action: 'confirm' } as any)
    handleRespond(s, xushi.playerId, { cardId: 'self-dodge' } as any)
    handleRespond(s, xushi.playerId, { action: 'bottom' } as any)
    check('问卦：徐氏本人交牌置底后从顶摸一张，仅摸一张',
        s.deck[s.deck.length - 1]?.id === 'self-dodge'
            && xushi.hand.length === 1 && xushi.hand[0].id === 'd1',
        { deck: s.deck.map((c: any) => c.id), hand: xushi.hand.map((c: any) => c.id) })
}

// ── ⑫：SP朱治·奉贽：其他角色手牌数增加触发二选一，弃两张牌 ──
{
    const s = baseSetup(['zhuzhi_sp', 'huatuo', 'sunquan'], 9413, 3)
    const sp = s.generals[3]
    const target = s.generals[4]
    sp.hand = [] as never
    target.hand = [] as never
    s.turnSerial = 30
    syncCardState(s)
    target.hand.push(basic('e1'), basic('e2')) as never
    syncCardState(s)
    const ask = findPending(s, 'zhuzhi_sp_fengzhi')
    check('奉贽：其他角色手牌数增加后由SP朱治选择一项',
        !!ask && ask.type === ResponseType.SKILL_ACTIVATE_CONFIRM && ask.targetGeneralIndex === 3
            && ((ask.context as any).options ?? []).length === 2,
        { queue: queue(s), ctx: ask?.context })
    handleRespond(s, sp.playerId, { action: 'discard' } as any)
    const pick = findPending(s, 'zhuzhi_sp_fengzhi_discard')
    check('奉贽：选第二项令其弃置两张牌（由该角色自选）',
        !!pick && pick.type === ResponseType.SKILL_PICK_CARD && pick.targetGeneralIndex === 4
            && (pick.context as any).count === 2,
        { queue: queue(s), ctx: pick?.context })
    handleRespond(s, target.playerId, { cardIds: ['e1', 'e2'] } as any)
    check('奉贽：该角色弃置两张牌',
        target.hand.length === 0 && ['e1', 'e2'].every((id) => s.discard.some((c: any) => c.id === id)),
        { hand: target.hand.map((c: any) => c.id), discard: s.discard.map((c: any) => c.id).slice(-3) })
    syncCardState(s)
    target.hand.push(basic('e3')) as never
    syncCardState(s)
    check('奉贽：同一回合同一角色限一次',
        !s.pendingResponseQueue.some((p: any) => String((p.context as any)?.skillId ?? '').startsWith('zhuzhi_sp_fengzhi')),
        queue(s))
}

// ── ⑬：SP朱治·奉贽：不足两张只提供第一项；下一回合可再触发 ──
{
    const s = baseSetup(['zhuzhi_sp', 'huatuo', 'sunquan'], 9414, 3)
    const sp = s.generals[3]
    const target = s.generals[4]
    sp.hand = [] as never
    target.hand = [] as never
    s.turnSerial = 31
    syncCardState(s)
    target.hand.push(basic('e1')) as never
    syncCardState(s)
    const ask = findPending(s, 'zhuzhi_sp_fengzhi')
    const opts = ((ask?.context as any)?.options ?? []) as Array<{ action: string }>
    check('奉贽：其只有一张牌时只提供「交给你一张牌」',
        !!ask && opts.length === 1 && opts[0].action === 'take', { queue: queue(s), opts })
    handleRespond(s, sp.playerId, { action: 'take' } as any)
    const pick = findPending(s, 'zhuzhi_sp_fengzhi_take')
    check('奉贽：选第一项后由该角色自选交给SP朱治的牌',
        !!pick && pick.type === ResponseType.SKILL_PICK_CARD && pick.targetGeneralIndex === 4, queue(s))
    handleRespond(s, target.playerId, { cardId: 'e1' } as any)
    check('奉贽：其将一张牌交给SP朱治',
        sp.hand.some((c: any) => c.id === 'e1') && !target.hand.some((c: any) => c.id === 'e1'),
        { sp: sp.hand.map((c: any) => c.id), target: target.hand.map((c: any) => c.id) })
    syncCardState(s)
    s.turnSerial = 32
    target.hand.push(basic('e2')) as never
    syncCardState(s)
    check('奉贽：下一回合可再次对同一角色触发', !!findPending(s, 'zhuzhi_sp_fengzhi'), queue(s))
}

// ── ⑭：SP朱治·奉贽：自己手牌增加、或手牌数不变（仅换牌）不触发 ──
{
    const s = baseSetup(['zhuzhi_sp', 'huatuo', 'sunquan'], 9415, 3)
    const sp = s.generals[3]
    const target = s.generals[4]
    sp.hand = [] as never
    target.hand = [basic('old')] as never
    s.turnSerial = 33
    syncCardState(s)
    sp.hand.push(basic('self-new')) as never
    syncCardState(s)
    check('奉贽：SP朱治自己的手牌数增加不触发',
        !s.pendingResponseQueue.some((p: any) => String((p.context as any)?.skillId ?? '').startsWith('zhuzhi_sp_fengzhi')),
        queue(s))
    syncCardState(s)
    target.hand = [basic('new')] as never
    syncCardState(s)
    check('奉贽：手牌数不变（仅换牌）不触发',
        !s.pendingResponseQueue.some((p: any) => String((p.context as any)?.skillId ?? '').startsWith('zhuzhi_sp_fengzhi')),
        queue(s))
}

// ── ⑭b：SP朱治·奉贽：「你的回合内」限一次——其他角色回合不触发，回到自己回合可触发 ──
{
    const s = baseSetup(['zhuzhi_sp', 'huatuo', 'sunquan'], 9416, 4)
    const sp = s.generals[3]
    const target = s.generals[4]
    sp.hand = [] as never
    target.hand = [] as never
    syncCardState(s)
    target.hand.push(basic('other-turn')) as never
    syncCardState(s)
    check('奉贽：非SP朱治的回合内其他角色手牌数增加不触发',
        !s.pendingResponseQueue.some((p: any) => String((p.context as any)?.skillId ?? '').startsWith('zhuzhi_sp_fengzhi')),
        queue(s))
    s.activeGeneralIndex = 3
    s.turnSerial = 34
    syncCardState(s)
    target.hand.push(basic('own-turn')) as never
    syncCardState(s)
    check('奉贽：轮到SP朱治自己的回合，其他角色手牌数增加可触发',
        !!findPending(s, 'zhuzhi_sp_fengzhi'), queue(s))
}

// ── ⑮：仓慈·抑挫：于摸牌阶段外获得牌后因此超过仓慈，选第二项获得其一张牌 ──
{
    const s = baseSetup(['cangci', 'huatuo', 'sunquan'], 9420, 4)
    const cc = s.generals[3]
    const tg = s.generals[4]
    cc.hand = [basic('cc1')] as never
    tg.hand = [basic('tg1')] as never
    s.turnSerial = 40
    syncCardState(s)
    tg.hand.push(basic('tg2')) as never
    syncCardState(s)
    const ask = findPending(s, 'cangci_yicuo')
    check('抑挫：其他角色于摸牌阶段外获得牌后手牌数因此超过仓慈，可询问发动',
        !!ask && ask.type === ResponseType.SKILL_ACTIVATE_CONFIRM && ask.targetGeneralIndex === 3, queue(s))
    handleRespond(s, cc.playerId, { action: 'take' } as any)
    const pick = findPending(s, 'cangci_yicuo_take')
    check('抑挫：选第二项后由仓慈选择获得其一张牌',
        !!pick && pick.type === ResponseType.SKILL_PICK_CARD && pick.targetGeneralIndex === 3, queue(s))
    handleRespond(s, cc.playerId, { cardId: 'tg1' } as any)
    check('抑挫：仓慈获得其一张牌且本回合已发动',
        cc.hand.some((c: any) => c.id === 'tg1') && !tg.hand.some((c: any) => c.id === 'tg1')
            && cc.cangciYicuoTurn === 40,
        { cc: cc.hand.map((c: any) => c.id), tg: tg.hand.map((c: any) => c.id), turn: cc.cangciYicuoTurn })
    // 同回合再次满足条件：每回合限一次
    cc.hand = [basic('cc2'), basic('cc3'), basic('cc4')] as never
    syncCardState(s)
    tg.hand = [basic('tg3')] as never
    syncCardState(s)
    tg.hand.push(basic('tg4'), basic('tg5'), basic('tg6')) as never
    syncCardState(s)
    check('抑挫：每回合限一次（同回合再次超过不再询问）', !findPending(s, 'cangci_yicuo'), queue(s))
    // 下一回合重置
    s.turnSerial = 41
    cc.hand = [basic('cc5'), basic('cc6')] as never
    tg.hand = [basic('tg7')] as never
    syncCardState(s)
    tg.hand.push(basic('tg8'), basic('tg9')) as never
    syncCardState(s)
    check('抑挫：下一回合可再次发动', !!findPending(s, 'cangci_yicuo'), queue(s))
}

// ── ⑯：仓慈·抑挫：选第一项弃置一张牌，令其弃置两张牌；弃置后本回合计数 ──
{
    const s = baseSetup(['cangci', 'huatuo', 'sunquan'], 9421, 4)
    const cc = s.generals[3]
    const tg = s.generals[4]
    cc.hand = [basic('d-cc1'), basic('d-cc2')] as never
    tg.hand = [basic('d-tg1'), basic('d-tg2')] as never
    s.turnSerial = 42
    syncCardState(s)
    tg.hand.push(basic('d-tg3')) as never
    syncCardState(s)
    const ask = findPending(s, 'cangci_yicuo')
    check('抑挫：手牌数超过时提供弃牌选项', !!ask, queue(s))
    handleRespond(s, cc.playerId, { action: 'discard' } as any)
    const selfPick = findPending(s, 'cangci_yicuo_discard')
    check('抑挫：选第一项后仓慈先弃置自己一张牌',
        !!selfPick && selfPick.type === ResponseType.SKILL_PICK_CARD && selfPick.targetGeneralIndex === 3, queue(s))
    handleRespond(s, cc.playerId, { cardId: 'd-cc1' } as any)
    const victimPick = findPending(s, 'cangci_yicuo_victim')
    check('抑挫：仓慈弃牌后令该角色弃置两张牌',
        !!victimPick && victimPick.targetGeneralIndex === 4 && ((victimPick.context as any).count === 2), queue(s))
    handleRespond(s, tg.playerId, { cardIds: ['d-tg2', 'd-tg3'] } as any)
    const discardIds = s.discard.map((c: any) => c.id)
    check('抑挫：仓慈弃一张、该角色弃两张',
        cc.hand.length === 1 && tg.hand.length === 1
            && discardIds.includes('d-cc1') && discardIds.includes('d-tg2') && discardIds.includes('d-tg3'),
        { cc: cc.hand.map((c: any) => c.id), tg: tg.hand.map((c: any) => c.id), discardIds })
}

// ── ⑰：仓慈·抑挫：触发条件边界（摸牌阶段内 / 未因此超过 / 自己获得 / 放弃不占限次） ──
{
    const s = baseSetup(['cangci', 'huatuo', 'sunquan'], 9422, 4)
    const cc = s.generals[3]
    const tg = s.generals[4]
    cc.hand = [] as never
    tg.hand = [] as never
    s.turnSerial = 43
    s.turnPhase = TurnPhase.DRAW
    syncCardState(s)
    tg.hand.push(basic('dp1')) as never
    syncCardState(s)
    check('抑挫：摸牌阶段内获得牌不触发', !findPending(s, 'cangci_yicuo'), queue(s))
    s.turnPhase = TurnPhase.ACTION
    cc.hand = [basic('nm1')] as never
    tg.hand = [basic('nm2'), basic('nm3'), basic('nm4')] as never
    syncCardState(s)
    s.pendingResponseQueue = []
    tg.hand.push(basic('nm5')) as never
    syncCardState(s)
    check('抑挫：获得前已大于仓慈（非因此超过）不触发', !findPending(s, 'cangci_yicuo'), queue(s))
    // 仓慈自己获得牌不触发
    cc.hand = [basic('own1')] as never
    tg.hand = [] as never
    syncCardState(s)
    s.pendingResponseQueue = []
    cc.hand.push(basic('own2')) as never
    syncCardState(s)
    check('抑挫：仓慈自己获得牌不触发', !findPending(s, 'cangci_yicuo'), queue(s))
    // 放弃不占限次：下次满足条件仍可询问
    cc.hand = [basic('keep1')] as never
    tg.hand = [basic('keep2')] as never
    syncCardState(s)
    tg.hand.push(basic('keep3')) as never
    syncCardState(s)
    check('抑挫：满足条件给出询问', !!findPending(s, 'cangci_yicuo'), queue(s))
    handleRespond(s, cc.playerId, { action: 'decline' } as any)
    check('抑挫：不发动不占本回合限次', cc.cangciYicuoTurn === undefined, cc.cangciYicuoTurn)
    cc.hand = [basic('keep4')] as never
    tg.hand = [basic('keep5')] as never
    syncCardState(s)
    tg.hand.push(basic('keep6')) as never
    syncCardState(s)
    check('抑挫：放弃后同回合再次满足可再询问', !!findPending(s, 'cangci_yicuo'), queue(s))
}

// ── ⑱：董和·抑盈：其他角色于摸牌阶段外一次获得不少于三张牌后二选一 ──
{
    const s = baseSetup(['donghe', 'huatuo', 'sunquan'], 9430, 4)
    const dh = s.generals[3]
    const tg = s.generals[4]
    dh.hand = [basic('y-dh')] as never
    tg.hand = [] as never
    s.turnSerial = 50
    syncCardState(s)
    tg.hand.push(basic('y1'), basic('y2')) as never
    syncCardState(s)
    check('抑盈：一次获得两张牌不触发', !findPending(s, 'donghe_yiying'), queue(s))
}
{
    const s = baseSetup(['donghe', 'huatuo', 'sunquan'], 9436, 4)
    const dh = s.generals[3]
    const tg = s.generals[4]
    dh.hand = [basic('y-dh')] as never
    tg.hand = [] as never
    s.turnSerial = 56
    syncCardState(s)
    tg.hand.push(basic('y1'), basic('y2'), basic('y3')) as never
    syncCardState(s)
    const ask = findPending(s, 'donghe_yiying')
    const opts = ((ask?.context as any)?.options ?? []) as Array<{ action: string }>
    check('抑盈：于摸牌阶段外获得三张牌后锁定技询问董和二选一',
        !!ask && ask.targetGeneralIndex === 3 && opts.map((o) => o.action).join(',') === 'tax,adjust',
        { queue: queue(s), opts })
    handleRespond(s, dh.playerId, { action: 'tax' } as any)
    check('抑盈：选第一项后该角色本回合用牌须弃手牌否则无效',
        tg.dongheYiyingTaxTurn === 56 && tg.dongheYiyingTaxOwner === 3,
        { turn: tg.dongheYiyingTaxTurn, owner: tg.dongheYiyingTaxOwner })
}

// ── ⑲：董和·抑盈：选项一用牌须弃一张手牌（不能用正在使用的牌），弃后正常结算 ──
{
    const s = baseSetup(['donghe', 'huatuo', 'sunquan'], 9431, 4)
    const dh = s.generals[3]
    const tg = s.generals[4]
    dh.hand = [] as never
    tg.hand = [] as never
    s.deck = [basic('deck-a'), basic('deck-b'), basic('deck-c')] as never
    s.turnSerial = 51
    syncCardState(s)
    tg.hand.push(basic('t1'), basic('t2'), basic('t3')) as never
    syncCardState(s)
    handleRespond(s, dh.playerId, { action: 'tax' } as any)
    s.activeGeneralIndex = 4
    s.turnPhase = TurnPhase.ACTION
    const sl = basic('tax-slash', BasicCardName.ATTACK, CardSuit.SPADE) as any
    tg.hand.push(sl) as never
    handleUseCard(s, tg.playerId, { cardId: 'tax-slash', targetIndices: [3] } as any)
    const pick = findPending(s, 'donghe_yiying_discard')
    const cands = ((pick?.context as any)?.candidateCardIds ?? []) as string[]
    check('抑盈：使用牌后须弃置一张其他手牌（不含正在使用的牌）',
        !!pick && pick.targetGeneralIndex === 4 && cands.includes('t1') && !cands.includes('tax-slash'), cands)
    handleRespond(s, tg.playerId, { cardId: 't1' } as any)
    check('抑盈：弃置手牌后此牌继续结算（进入杀的目标响应）',
        !tg.hand.some((c: any) => c.id === 'tax-slash') && !tg.hand.some((c: any) => c.id === 't1')
            && s.discard.some((c: any) => c.id === 't1')
            && s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE),
        { hand: tg.hand.map((c: any) => c.id), queue: queue(s) })
}

// ── ⑳：董和·抑盈：选项一无其他手牌可弃时此牌无效 ──
{
    const s = baseSetup(['donghe', 'huatuo', 'sunquan'], 9432, 4)
    const dh = s.generals[3]
    const tg = s.generals[4]
    dh.hand = [] as never
    tg.hand = [] as never
    s.turnSerial = 52
    syncCardState(s)
    tg.hand.push(basic('z1'), basic('z2'), basic('z3')) as never
    syncCardState(s)
    handleRespond(s, dh.playerId, { action: 'tax' } as any)
    s.activeGeneralIndex = 4
    s.turnPhase = TurnPhase.ACTION
    tg.hand = [basic('z-slash', BasicCardName.ATTACK, CardSuit.SPADE)] as never
    handleUseCard(s, tg.playerId, { cardId: 'z-slash', targetIndices: [3] } as any)
    check('抑盈：无其他手牌可弃时此牌无效（不产生目标响应）',
        !findPending(s, 'donghe_yiying_discard')
            && !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE)
            && tg.hand.length === 0 && s.discard.some((c: any) => c.id === 'z-slash'),
        { queue: queue(s), hand: tg.hand.length, discard: s.discard.map((c: any) => c.id) })
}

// ── ㉑：董和·抑盈：选项二手牌调整至体力上限（不足补摸 / 超出弃置） ──
{
    const s = baseSetup(['donghe', 'liubei', 'sunquan'], 9433, 4)
    const dh = s.generals[3]
    const lb = s.generals[4]
    dh.hand = [] as never
    lb.hand = [] as never
    s.deck = [basic('adj-d1'), basic('adj-d2'), basic('adj-d3')] as never
    s.turnSerial = 53
    syncCardState(s)
    lb.hand.push(basic('a1'), basic('a2'), basic('a3')) as never
    syncCardState(s)
    handleRespond(s, dh.playerId, { action: 'adjust' } as any)
    check('抑盈：手牌不足体力上限时补摸至体力上限',
        lb.hand.length === lb.maxHp && lb.maxHp === 4, { hand: lb.hand.length, maxHp: lb.maxHp })
}
{
    const s = baseSetup(['donghe', 'liubei', 'sunquan'], 9434, 4)
    const dh = s.generals[3]
    const lb = s.generals[4]
    dh.hand = [] as never
    lb.hand = [basic('b1'), basic('b2'), basic('b3'), basic('b4')] as never
    s.turnSerial = 54
    syncCardState(s)
    lb.hand.push(basic('b5'), basic('b6'), basic('b7')) as never
    syncCardState(s)
    handleRespond(s, dh.playerId, { action: 'adjust' } as any)
    const pick = findPending(s, 'donghe_yiying_adjust')
    check('抑盈：手牌超出体力上限时令其弃置至体力上限',
        !!pick && pick.targetGeneralIndex === 4 && (pick.context as any).count === 3, queue(s))
    handleRespond(s, lb.playerId, { cardIds: ['b1', 'b2', 'b3'] } as any)
    check('抑盈：调整后手牌数等于体力上限',
        lb.hand.length === 4 && ['b4', 'b5', 'b6', 'b7'].every((id) => lb.hand.some((c: any) => c.id === id)),
        lb.hand.map((c: any) => c.id))
}
{
    const s = baseSetup(['donghe', 'huatuo', 'sunquan'], 9435, 4)
    const dh = s.generals[3]
    const tg = s.generals[4]
    dh.hand = [] as never
    tg.hand = [] as never
    s.turnSerial = 55
    s.turnPhase = TurnPhase.DRAW
    syncCardState(s)
    tg.hand.push(basic('dr1'), basic('dr2'), basic('dr3')) as never
    syncCardState(s)
    check('抑盈：摸牌阶段内获得三张牌不触发', !findPending(s, 'donghe_yiying'), queue(s))
    s.turnPhase = TurnPhase.ACTION
    dh.hand.push(basic('self1'), basic('self2'), basic('self3')) as never
    syncCardState(s)
    check('抑盈：董和自己获得牌不触发', !findPending(s, 'donghe_yiying'), queue(s))
}

// ── ㉒：董和·抚恤：回合结束且其未于摸牌阶段外获得牌，各摸两张并可交给其一张牌 ──
{
    const s = baseSetup(['donghe', 'liubei', 'sunquan'], 9440, 4)
    const dh = s.generals[3]
    const lb = s.generals[4]
    dh.hand = [basic('fx-dh1'), basic('fx-dh2')] as never
    lb.hand = [] as never
    s.deck = [basic('fxd1'), basic('fxd2'), basic('fxd3'), basic('fxd4'), basic('fxd5'), basic('fxd6')] as never
    s.turnSerial = 60
    lb.gainedOutsideDrawTurn = undefined
    maybeDongheFuxuTurnEnd(s, lb)
    const ask = findPending(s, 'donghe_fuxu')
    check('抚恤：一名角色的回合结束时若其未于摸牌阶段外获得牌，可询问董和发动',
        !!ask && ask.type === ResponseType.SKILL_ACTIVATE_CONFIRM && ask.targetGeneralIndex === 3, queue(s))
    handleRespond(s, dh.playerId, { action: 'confirm' } as any)
    check('抚恤：董和与其各摸两张牌',
        dh.hand.length === 4 && lb.hand.length === 2, { dh: dh.hand.length, lb: lb.hand.length })
    const giveAsk = s.pendingResponseQueue.find((p: any) =>
        (p.context as any)?.skillId === 'donghe_fuxu' && (p.context as any)?.donghe_fuxu_stage === 'give')
    check('抚恤：摸牌后可以交给其一张牌', !!giveAsk, queue(s))
    handleRespond(s, dh.playerId, { action: 'confirm' } as any)
    const givePick = findPending(s, 'donghe_fuxu_give')
    check('抚恤：交给其一张牌由董和自选', !!givePick && givePick.targetGeneralIndex === 3, queue(s))
    handleRespond(s, dh.playerId, { cardId: 'fx-dh1' } as any)
    check('抚恤：其获得董和交来的一张牌',
        lb.hand.some((c: any) => c.id === 'fx-dh1') && !dh.hand.some((c: any) => c.id === 'fx-dh1'),
        { dh: dh.hand.map((c: any) => c.id), lb: lb.hand.map((c: any) => c.id) })
}

// ── ㉓：董和·抚恤：条件与自回合 / 不发动 / 不交牌 ──
{
    const s = baseSetup(['donghe', 'liubei', 'sunquan'], 9441, 4)
    const dh = s.generals[3]
    const lb = s.generals[4]
    dh.hand = [] as never
    lb.hand = [] as never
    s.turnSerial = 61
    syncCardState(s)
    lb.hand.push(basic('g1')) as never
    syncCardState(s)
    maybeDongheFuxuTurnEnd(s, lb)
    check('抚恤：其本回合于摸牌阶段外获得过牌则不触发', !findPending(s, 'donghe_fuxu'), queue(s))
}
{
    const s = baseSetup(['donghe', 'liubei', 'sunquan'], 9442, 4)
    const dh = s.generals[3]
    const lb = s.generals[4]
    dh.hand = [] as never
    lb.hand = [] as never
    s.turnSerial = 62
    s.turnPhase = TurnPhase.DRAW
    syncCardState(s)
    lb.hand.push(basic('d1')) as never
    syncCardState(s)
    s.turnPhase = TurnPhase.ACTION
    maybeDongheFuxuTurnEnd(s, lb)
    check('抚恤：仅摸牌阶段内获得牌不影响触发', !!findPending(s, 'donghe_fuxu'), queue(s))
    handleRespond(s, dh.playerId, { action: 'decline' } as any)
    check('抚恤：不发动则不摸牌', dh.hand.length === 0 && lb.hand.length === 1, { dh: dh.hand.length, lb: lb.hand.length })
}
{
    const s = baseSetup(['donghe', 'liubei', 'sunquan'], 9443, 3)
    const dh = s.generals[3]
    const lb = s.generals[4]
    dh.hand = [basic('s1'), basic('s2')] as never
    lb.hand = [] as never
    s.deck = [basic('sd1'), basic('sd2'), basic('sd3'), basic('sd4'), basic('sd5'), basic('sd6')] as never
    s.turnSerial = 63
    dh.gainedOutsideDrawTurn = undefined
    maybeDongheFuxuTurnEnd(s, dh)
    const ask = findPending(s, 'donghe_fuxu')
    check('抚恤：董和自己回合结束时也可发动', !!ask && ask.targetGeneralIndex === 3, queue(s))
    handleRespond(s, dh.playerId, { action: 'confirm' } as any)
    check('抚恤：自己回合结束时“与其各摸两张”合计摸四张且不再问交牌',
        dh.hand.length === 6
            && !s.pendingResponseQueue.some((p: any) => (p.context as any)?.skillId === 'donghe_fuxu'),
        { hand: dh.hand.length, queue: queue(s) })
}
}

// ── 势程普·督佐：不因此技能获得牌后令一名角色从牌堆/弃牌堆获得火【杀】 ──
{
    const s = build(['chengpu_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 9423)
    s.pendingResponseQueue = []
    s.turnSerial = 23
    s.activeGeneralIndex = 3
    const cp = s.generals[3]
    const target = s.generals[4]
    cp.hand = [] as never
    target.hand = [] as never
    s.discard = []
    s.deck = [card('dz-fire', BasicCardName.FIRE_SLASH, CardSuit.DIAMOND, 5, CardCategory.BASIC)] as never
    syncCardState(s)
    cp.hand.push(card('dz-gain', BasicCardName.DODGE, CardSuit.HEART, 2, CardCategory.BASIC)) as never
    syncCardState(s)
    check('督佐：不因此技能获得牌后询问发动', !!findPending(s, 'chengpu_shi_duzuo'), queue(s))
    handleRespond(s, cp.playerId, { action: 'confirm' } as any)
    check('督佐：确认后选择一名角色', !!findPending(s, 'chengpu_shi_duzuo_target'), queue(s))
    handleRespond(s, cp.playerId, { targetIndex: 4 } as any)
    check('督佐：目标从牌堆获得一张火【杀】',
        target.hand.some((c: any) => c.id === 'dz-fire') && !s.deck.some((c: any) => c.id === 'dz-fire')
            && s.log.some((l: any) => String(l.text ?? l).includes('督佐')),
        { target: target.hand.map((c: any) => c.id), deck: s.deck.map((c: any) => c.id) })
}

// ── 势程普·督佐：弃牌堆来源；自己因本技能获得火【杀】不再触发 ──
{
    const s = build(['chengpu_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 9424)
    s.pendingResponseQueue = []
    s.turnSerial = 24
    s.activeGeneralIndex = 3
    const cp = s.generals[3]
    cp.hand = [] as never
    s.deck = []
    s.discard = [card('dz-fire2', BasicCardName.FIRE_SLASH, CardSuit.DIAMOND, 6, CardCategory.BASIC)] as never
    syncCardState(s)
    cp.hand.push(card('dz-gain2', BasicCardName.DODGE, CardSuit.HEART, 3, CardCategory.BASIC)) as never
    syncCardState(s)
    handleRespond(s, cp.playerId, { action: 'confirm' } as any)
    handleRespond(s, cp.playerId, { targetIndex: 3 } as any)
    check('督佐：自己从弃牌堆获得一张火【杀】',
        cp.hand.some((c: any) => c.id === 'dz-fire2') && s.discard.length === 0,
        { hand: cp.hand.map((c: any) => c.id), discard: s.discard.map((c: any) => c.id) })
    syncCardState(s)
    check('督佐：不因此技能获得牌才触发（自己因督佐获得火【杀】不再触发）',
        !findPending(s, 'chengpu_shi_duzuo'), queue(s))
}
{
    const s = build(['chengpu_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 9425)
    s.pendingResponseQueue = []
    s.turnSerial = 25
    s.activeGeneralIndex = 3
    const cp = s.generals[3]
    cp.hand = [] as never
    s.deck = [card('dz-no-fire', BasicCardName.DODGE, CardSuit.HEART, 4, CardCategory.BASIC)] as never
    s.discard = []
    syncCardState(s)
    cp.hand.push(card('dz-gain3', BasicCardName.PEACH, CardSuit.HEART, 5, CardCategory.BASIC)) as never
    syncCardState(s)
    check('督佐：牌堆与弃牌堆均无火【杀】时不询问', !findPending(s, 'chengpu_shi_duzuo'), queue(s))
}

finishChecks('乱斗池机制断言：手牌摸弃交牌与手牌数变化')
