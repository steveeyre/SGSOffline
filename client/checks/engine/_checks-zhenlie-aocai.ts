/**
 * 本轮修复断言：
 *   - 王异【贞烈】可响应【铁索连环】；
 *   - 界诸葛恪【傲才】唤起牌堆顶面板，选择【闪】后按原响应链结算；
 *   - 觉醒技日志带 awaken 标记（界面据此播觉醒动画）。
 */
import {
    BasicCardName, CardCategory, CardSuit, GamePhase, ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { handleRespond, handleUseCard, negateWindowTimeout } from '../../src/engine/game-actions'
import { pendingCtx } from '../../src/engine/pending-context'
import { inferLogMeta } from '../../src/engine/log-meta'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[贞烈 / 傲才 / 觉醒日志]')

// ── ①：地主对王异使用【铁索连环】应询问【贞烈】
{
    const s: any = build(['wangyi', 'zhenji', 'guojia'], ['caocao', 'liubei', 'sunquan'])
    const attacker = s.generals[2]
    const wangyi = s.generals[3]
    s.activeGeneralIndex = 2
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) =>
        card(`deck${i}`, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 1))
    const chain = card('iron', TrickCardName.IRON_CHAIN, CardSuit.SPADE, 6, CardCategory.TRICK, { trickType: 'instant' })
    attacker.hand = [chain]
    wangyi.hand = [card('wy-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const res = handleUseCard(s, attacker.playerId, { cardId: 'iron', targetIndices: [3] } as any)
    negateWindowTimeout(s)
    const zhenlie = findPending(s, 'wangyi_zhenlie')
    check('贞烈：成为【铁索连环】目标后询问是否发动【贞烈】',
        !!zhenlie, s.pendingResponseQueue.map((p: any) => p.type + '/' + (pendingCtx(p).skillId ?? '')))
}

// ── ②：界诸葛恪【傲才】唤起面板，可看四张并选择一张【闪】
{
    const s: any = build(['zhugeke_jie', 'zhenji', 'guojia'], ['caocao', 'liubei', 'sunquan'])
    const attacker = s.generals[2]
    const zk = s.generals[3]
    s.activeGeneralIndex = 2
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = [
        card('top1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('top2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('top3', BasicCardName.PEACH, CardSuit.DIAMOND, 3),
        card('top4', BasicCardName.DODGE, CardSuit.CLUB, 8),
        card('top5', BasicCardName.ATTACK, CardSuit.CLUB, 9),
    ]
    zk.hand = []
    const slash = card('slash', BasicCardName.ATTACK, CardSuit.SPADE, 10)
    attacker.hand = [slash]
    handleUseCard(s, attacker.playerId, { cardId: 'slash', targetIndices: [3] } as any)
    negateWindowTimeout(s)
    check('傲才：先进入出闪询问', s.pendingResponseQueue[0]?.type === ResponseType.DODGE,
        s.pendingResponseQueue.map((p: any) => p.type))

    const hpBefore = zk.hp
    handleRespond(s, zk.playerId, { action: 'aocai' } as any)
    const panel = s.pendingResponseQueue[0]
    check('傲才：唤起牌堆顶查看面板（无手牌界版看四张）',
        panel?.type === ResponseType.SKILL_GUANXING_ARRANGE
            && pendingCtx(panel).mode === 'aocai'
            && (pendingCtx(panel).guanxingCards ?? []).length === 4
            && (pendingCtx(panel).zhugeke_aocai_usableIds ?? []).join(',') === 'top2,top4',
        { type: panel?.type, ctx: pendingCtx(panel) })
    const deckLenBefore = s.deck.length

    handleRespond(s, zk.playerId, { action: 'aocai_pick', cardId: 'top2' } as any)
    check('傲才：选中的【闪】离开牌堆进入弃牌堆',
        !s.deck.some((c: any) => c.id === 'top2')
            && s.deck.length === deckLenBefore - 1
            && s.discard.some((c: any) => c.id === 'top2'),
        { deck: s.deck.map((c: any) => c.id), discard: s.discard.map((c: any) => c.id) })
    check('傲才：选择【闪】后完成防御，不受伤',
        zk.hp === hpBefore
            && !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE),
        { hp: zk.hp, queue: s.pendingResponseQueue.map((p: any) => p.type) })
}

// ── ③：放弃选择时回到原出闪询问，且不重复消耗【傲才】
{
    const s: any = build(['zhugeke_jie', 'zhenji', 'guojia'], ['caocao', 'liubei', 'sunquan'])
    const attacker = s.generals[2]
    const zk = s.generals[3]
    s.activeGeneralIndex = 2
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 5 }, (_, i) =>
        card(`d${i}`, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 1))
    zk.hand = []
    attacker.hand = [card('slash2', BasicCardName.ATTACK, CardSuit.SPADE, 10)]
    handleUseCard(s, attacker.playerId, { cardId: 'slash2', targetIndices: [3] } as any)
    negateWindowTimeout(s)
    handleRespond(s, zk.playerId, { action: 'aocai' } as any)
    handleRespond(s, zk.playerId, { action: 'aocai_pick' } as any)
    check('傲才：不选牌时回到原出闪询问',
        s.pendingResponseQueue[0]?.type === ResponseType.DODGE
            && pendingCtx(s.pendingResponseQueue[0]).zhugeke_aocai_tried === true,
        { type: s.pendingResponseQueue[0]?.type, ctx: pendingCtx(s.pendingResponseQueue[0]) })
}

// ── ④：觉醒技日志推断带 awaken 标记
{
    const s: any = build(['liushan_jie', 'zhenji', 'guojia'], ['caocao', 'liubei', 'sunquan'])
    const meta = inferLogMeta(s, '【界刘禅】发动【若愚】觉醒！体力上限+1，回复1点体力，获得【激将】')
    check('觉醒日志：带 awaken 标记并归为技能演出',
        meta?.flags?.includes('awaken') === true && meta?.visual === 'skill' && meta?.skillName === '若愚',
        meta)
}

finishChecks('本轮修复检查全部通过')