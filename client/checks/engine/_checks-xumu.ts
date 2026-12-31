/**
 * 技能实现：徐母（嚣獚 / 舌耕 / ☆挑衅 / ☆严教）。
 *
 * buildMatch 的第一个参数落在 3–5 号位；本片把徐母放在 3 号位。
 *
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-xumu.ts
 */
import { BasicCardName, CardSuit, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { card, check, buildMatch as build, finishChecks } from '../harness'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { SHEGENG, XIAOHUANG, YANJIAO, maybeShegengAfterDamage } from '../../src/engine/game-actions/xumu-skills'

const dodge = (id: string, suit: CardSuit = CardSuit.CLUB, value = 2) =>
    card(id, BasicCardName.DODGE, suit, value)

console.log('[徐母]')

// ── ①：定义与池成员 ────────────────────────────────────────
{
    const def = getGeneralById('xumu')
    check('徐母：3 血、魏势力、女性', def?.maxHp === 3 && def?.kingdom === 'wei' && def?.gender === 'female',
        `${def?.maxHp}/${def?.kingdom}/${def?.gender}`)
    check('徐母：嚣獚 / 舌耕 / 挑衅 / 严教 四个技能',
        ['xumu_xiaohuang', 'xumu_shegeng', 'tiaoxin', 'xumu_yanjiao']
            .every(id => def?.skills.some(s => s.id === id)),
        def?.skills.map(s => s.id))
    check('徐母在乱斗池', BRAWL_POOL_IDS.includes('xumu'))
}

// ── ②：嚣獚只对「手牌数 > 体力值」的其他角色 ─────────────────
{
    const s = build(['xumu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4201)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.turnSerial = 3
    const xm = s.generals[3]
    s.generals[0].hand = [dodge('a1'), dodge('a2'), dodge('a3')]
    s.generals[0].hp = 4                          // 3 张 ≤ 4 → 不合格
    s.generals[1].hand = [dodge('b1'), dodge('b2'), dodge('b3'), dodge('b4')]
    s.generals[1].hp = 3                          // 4 > 3 → 合格
    const use = handleUseSkill(s, xm.playerId, { skillId: XIAOHUANG } as any)
    const ask = s.pendingResponseQueue[0]
    check('嚣獚：只把手牌多于体力的角色列进候选',
        !use && ask?.type === ResponseType.SKILL_CHOOSE_TARGET
        && ((ask?.context as any)?.candidateIndices ?? []).includes(1)
        && !((ask?.context as any)?.candidateIndices ?? []).includes(0),
        use ?? (ask?.context as any)?.candidateIndices)
    handleRespond(s, xm.playerId, { targetIndices: [1] } as any)
    const tx = s.pendingResponseQueue[0]
    check('嚣獚：结算成挑衅询问（复用挑衅的响应端）',
        tx?.type === ResponseType.SKILL_TIAOXIN_RESPONSE && (tx?.context as any)?.jiangwei_tiaoxin_userIndex === 3,
        tx?.type)
    check('嚣獚：下一次严教多亮一张', xm.xumuRevealExtra === 1, xm.xumuRevealExtra)
    check('嚣獚：本回合记入已发动', xm.xiaohuangTurn === 3, xm.xiaohuangTurn)
}

// ── ③：嚣獚本回合第二次被拒 ─────────────────────────────────
{
    const s = build(['xumu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4202)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.turnSerial = 3
    const xm = s.generals[3]
    xm.xiaohuangTurn = 3
    s.generals[1].hand = [dodge('c1'), dodge('c2'), dodge('c3'), dodge('c4')]
    s.generals[1].hp = 3
    const use = handleUseSkill(s, xm.playerId, { skillId: XIAOHUANG } as any)
    check('嚣獚：同回合第二次被拒', !!use, use)
}

// ── ④：舌耕（受伤后可对除来源外的人发动严教）──────────────────
{
    const s = build(['xumu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4203)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.turnSerial = 3
    s.deck = Array.from({ length: 8 }, (_, i) => dodge(`dk-${i}`, CardSuit.HEART, (i % 9) + 1))
    const xm = s.generals[3]
    maybeShegengAfterDamage(s, xm, 4)
    const use = handleUseSkill(s, xm.playerId, { skillId: SHEGENG } as any)
    const ask = s.pendingResponseQueue[0]
    check('舌耕：受伤后可发动且排除伤害来源',
        !use && ((ask?.context as any)?.candidateIndices ?? []).includes(5)
        && !((ask?.context as any)?.candidateIndices ?? []).includes(4),
        use ?? (ask?.context as any)?.candidateIndices)
}

// ── ⑤：严教能等分时两组各归一方 ──────────────────────────────
{
    const s = build(['xumu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4204)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.turnSerial = 3
    // 牌堆顶 4 张：2 / 2 / 3 / 3 → 可等分为 {2,3} 与 {2,3}
    s.deck = [
        dodge('y1', CardSuit.HEART, 2),
        dodge('y2', CardSuit.DIAMOND, 2),
        dodge('y3', CardSuit.CLUB, 3),
        dodge('y4', CardSuit.SPADE, 3),
        ...Array.from({ length: 6 }, (_, i) => dodge(`y5-${i}`, CardSuit.HEART, 1)),
    ]
    const xm = s.generals[3]
    const target = s.generals[5]
    xm.hand = []
    target.hand = []
    const use = handleUseSkill(s, xm.playerId, { skillId: YANJIAO } as any)
    check('严教：出牌阶段弹选人框', !use && s.pendingResponseQueue[0]?.type === ResponseType.SKILL_CHOOSE_TARGET, use)
    handleRespond(s, xm.playerId, { targetIndices: [5] } as any)
    const arrange = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_GUANXING_ARRANGE)
    check('严教：亮牌后由目标角色在人工窗口分牌',
        !!arrange && arrange.targetGeneralIndex === 5
        && ((arrange.context as any).guanxingCards ?? []).length === 4,
        arrange?.targetGeneralIndex)
    // 点数和不等（2 vs 3）：拒绝，仍停在分牌窗口
    handleRespond(s, target.playerId, { action: 'guanxing', topCardIds: ['y1'], bottomCardIds: ['y3'] } as any)
    check('严教：两组点数和不等时被拒', s.pendingResponseQueue.includes(arrange!), s.pendingResponseQueue.length)
    // 2+3 = 2+3：徐母拿 {y1,y3}，目标拿 {y2,y4}
    handleRespond(s, target.playerId, { action: 'guanxing', topCardIds: ['y1', 'y3'], bottomCardIds: ['y2', 'y4'] } as any)
    check('严教：等分后两边各得两张',
        xm.hand.map(c => c.id).sort().join(',') === 'y1,y3' && target.hand.map(c => c.id).sort().join(',') === 'y2,y4',
        `${xm.hand.map(c => c.id)}/${target.hand.map(c => c.id)}`)
    check('严教：两边点数和相等',
        xm.hand.reduce((n, c) => n + c.value, 0) === target.hand.reduce((n, c) => n + c.value, 0),
        `${xm.hand.map(c => c.value)} vs ${target.hand.map(c => c.value)}`)
    check('严教：没有未分组牌时不扣手牌上限', (xm.handLimitPenalty ?? 0) === 0, xm.handLimitPenalty)
}

// ── ⑥：严教无法等分 → 全部进弃牌堆 + 手牌上限 -1 ─────────────
{
    const s = build(['xumu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4205)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.turnSerial = 3
    // 1 / 2 / 4 / 6 = 13（奇数）→ 无解
    s.deck = [
        dodge('n1', CardSuit.HEART, 1),
        dodge('n2', CardSuit.DIAMOND, 2),
        dodge('n3', CardSuit.CLUB, 4),
        dodge('n4', CardSuit.SPADE, 6),
        ...Array.from({ length: 6 }, (_, i) => dodge(`n5-${i}`, CardSuit.HEART, 1)),
    ]
    const xm = s.generals[3]
    const target = s.generals[5]
    xm.hand = []
    handleUseSkill(s, xm.playerId, { skillId: YANJIAO } as any)
    handleRespond(s, xm.playerId, { targetIndices: [5] } as any)
    const arrange = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_GUANXING_ARRANGE)
    check('严教：无法等分时窗口标记 hasSplit=false', (arrange?.context as any)?.yanjiao_hasSplit === false,
        (arrange?.context as any)?.yanjiao_hasSplit)
    handleRespond(s, target.playerId, { action: 'guanxing', topCardIds: [], bottomCardIds: [] } as any)
    check('严教：无法等分时四张都进弃牌堆',
        ['n1', 'n2', 'n3', 'n4'].every(id => s.discard.some(c => c.id === id)),
        s.discard.map(c => c.id))
    check('严教：未分组多于一张 → 本回合手牌上限 -1',
        (xm.handLimitPenalty ?? 0) === 1, xm.handLimitPenalty)
    check('严教：徐母没有拿到牌', xm.hand.length === 0, xm.hand.length)
}

// ── ⑦：舌耕分牌后徐母拿到的牌更多 → 下一次挑衅额外弃一张 ──────
{
    const s = build(['xumu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4206)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.turnSerial = 3
    // 1 / 1 / 1 / 3 = 6：徐母拿三张 1（3 张），目标拿 3（1 张），点数相等但徐母牌更多
    s.deck = [
        dodge('g1', CardSuit.HEART, 1),
        dodge('g2', CardSuit.DIAMOND, 1),
        dodge('g3', CardSuit.CLUB, 1),
        dodge('g4', CardSuit.SPADE, 3),
        ...Array.from({ length: 4 }, (_, i) => dodge(`g5-${i}`, CardSuit.HEART, 1)),
    ]
    const xm = s.generals[3]
    const target = s.generals[5]
    xm.hand = []
    target.hand = []
    maybeShegengAfterDamage(s, xm, 4)
    handleUseSkill(s, xm.playerId, { skillId: SHEGENG } as any)
    handleRespond(s, xm.playerId, { targetIndices: [5] } as any)
    handleRespond(s, target.playerId, { action: 'guanxing', topCardIds: ['g1', 'g2', 'g3'], bottomCardIds: ['g4'] } as any)
    check('舌耕：徐母分得牌更多 → 下一次挑衅额外弃一张',
        (xm.xumuTiaoxinDiscard ?? 0) === 1 && xm.hand.length === 3 && target.hand.length === 1,
        `discard=${xm.xumuTiaoxinDiscard} hand=${xm.hand.length}/${target.hand.length}`)
}

finishChecks('徐母检查')
