/**
 * AI 策略增强 AD：普通【闪】响应取「最便宜」，而不是按手牌顺序。
 *
 * 旧 `pickDodge` 的普通闪分支用 `pool.find` 取第一张可出的闪；两张普通闪保留底价相同
 * （keepBaseOf 都是 dodge 90）时，排序退化成手牌顺序。现改为按 `normalDodgeCost` 升序：
 * 越不值得保留、越该先出的闪代价分越低。花色/点数口径沿用 ai-keep.keepTieBreak 的既有
 * 保留偏好（红桃 > 方片 > 黑桃 > 梅花；高点数留作拼点/判定），不另造权重。
 *
 * 归属源码：client/src/engine/ai-respond-helpers.ts（pickDodge / normalDodgeCost）
 */
import { BasicCardName, CardCategory, CardSuit } from 'sgsoffline-shared'
import { buildMatch as build, card, check, finishChecks } from '../harness'
import { fendiDodgeLimit, normalDodgeCost, pickDodge } from '../../src/engine/ai-respond-helpers'

const prep = (seed: number) => {
    // 0/1/2 暖方（人类方），3/4/5 冷方；victim 固定取 0 号
    const s = build(['caocao', 'sunquan', 'huatuo'], ['zhenji', 'guojia', 'machao'], seed)
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = [] }
    return s
}

const dodge = (id: string, suit: CardSuit, value: number) =>
    card(id, BasicCardName.DODGE, suit, value)

console.log('[策略增强 AD：普通闪代价分排序]')

{
    // ① 花色：红桃闪保留权重最高（急救/武圣等红色出口），先出黑桃闪。
    const s = prep(9701)
    s.generals[0].hand = [dodge('ad-heart', CardSuit.HEART, 7), dodge('ad-spade', CardSuit.SPADE, 3)]
    check('花色：红桃闪优先留，先出黑桃闪',
        pickDodge(s, 0) === 'ad-spade', pickDodge(s, 0))
}

{
    // ① 花色：方片保留权重高于黑桃，同池时黑桃更便宜，即便黑桃点数更高也先出黑桃。
    const s = prep(9702)
    s.generals[0].hand = [dodge('ad-diamond', CardSuit.DIAMOND, 9), dodge('ad-spade2', CardSuit.SPADE, 3)]
    check('花色：黑桃比方片更便宜（花色优先于点数）',
        pickDodge(s, 0) === 'ad-spade2', pickDodge(s, 0))
}

{
    // ① 花色：红桃 vs 方片，先出方片闪。
    const s = prep(9703)
    s.generals[0].hand = [dodge('ad-heart2', CardSuit.HEART, 3), dodge('ad-diamond2', CardSuit.DIAMOND, 9)]
    check('花色：红桃闪留着，先出方片闪',
        pickDodge(s, 0) === 'ad-diamond2', pickDodge(s, 0))
}

{
    // ② 同花色：高点数留作拼点/判定，低点数先出。
    const s = prep(9704)
    s.generals[0].hand = [dodge('ad-spade-high', CardSuit.SPADE, 9), dodge('ad-spade-low', CardSuit.SPADE, 3)]
    check('点数：同花色低点数优先出，高点数留',
        pickDodge(s, 0) === 'ad-spade-low', pickDodge(s, 0))
}

{
    // ② 同花色红桃同样：低点数先出。
    const s = prep(9705)
    s.generals[0].hand = [dodge('ad-heart-low', CardSuit.HEART, 4), dodge('ad-heart-high', CardSuit.HEART, 11)]
    check('点数：红桃同花色也是低点数先出',
        pickDodge(s, 0) === 'ad-heart-low', pickDodge(s, 0))
}

{
    // ③ 同分（同花色同点数）：代价分相等，按 card.id 兜底，结果确定。
    const a = dodge('ad-tie-b', CardSuit.CLUB, 5)
    const b = dodge('ad-tie-a', CardSuit.CLUB, 5)
    check('同分：两张闪代价分相等', normalDodgeCost(a) === normalDodgeCost(b),
        `${normalDodgeCost(a)} / ${normalDodgeCost(b)}`)
    const s = prep(9706)
    s.generals[0].hand = [a, b]
    check('同分：按 id 字典序兜底，不依赖手牌顺序',
        pickDodge(s, 0) === 'ad-tie-a', pickDodge(s, 0))
}

{
    // ④ 旧过滤回归：分敌展示期间只能从展示过的牌里挑。
    const s = prep(9707)
    const victim = s.generals[0]
    const zhujun = s.generals[3]
    victim.hand = [dodge('ad-fd-hidden', CardSuit.HEART, 5), dodge('ad-fd-shown', CardSuit.DIAMOND, 7)]
    ;(zhujun as any).fendiSlashId = 'ad-fd-atk'
    ;(zhujun as any).zhujun_shan_fendi_targetIndex = 0
    ;(zhujun as any).fendiCardIds = ['ad-fd-shown']
    check('分敌：只出展示过的那张闪',
        pickDodge(s, 0, fendiDodgeLimit(s, 0, 'ad-fd-atk')) === 'ad-fd-shown',
        pickDodge(s, 0, fendiDodgeLimit(s, 0, 'ad-fd-atk')))
}

{
    // ④ 旧过滤回归：鸱张封锁红色，红桃闪被跳过，改出黑桃闪。
    const s = prep(9708)
    const victim = s.generals[0]
    s.turnSerial = 9
    victim.hand = [dodge('ad-cz-red', CardSuit.HEART, 2), dodge('ad-cz-black', CardSuit.SPADE, 8)]
    s.chizhangBan = { cardId: 'ad-cz-atk', userIndex: 3, colors: ['red'], turn: 9 }
    check('鸱张：跳过被同色封锁的红闪，改出黑闪',
        pickDodge(s, 0, undefined, 'ad-cz-atk') === 'ad-cz-black', pickDodge(s, 0, undefined, 'ad-cz-atk'))
}

{
    // ④ 旧过滤回归：复难单牌封禁，被封的闪跳过，改出另一张。
    const s = prep(9709)
    const victim = s.generals[0]
    s.turnSerial = 12
    const sealed = dodge('ad-fn-sealed', CardSuit.HEART, 2)
    const other = dodge('ad-fn-other', CardSuit.DIAMOND, 6)
    victim.hand = [sealed, other]
    victim.funanSealedTurn = s.turnSerial
    victim.funanSealedCards = [sealed.id]
    check('复难：跳过被单牌封禁的闪', pickDodge(s, 0) === other.id, pickDodge(s, 0))
}

{
    // ④ 旧过滤回归：雄乱整手封锁，不报任何手牌闪。
    const s = prep(9710)
    const victim = s.generals[0]
    s.turnSerial = 12
    victim.hand = [dodge('ad-xl-a', CardSuit.HEART, 2), dodge('ad-xl-b', CardSuit.DIAMOND, 6)]
    victim.handForbiddenTurn = s.turnSerial
    check('雄乱：整手封锁时不报手牌闪', pickDodge(s, 0) === undefined, pickDodge(s, 0))
}

{
    // ④ 旧过滤回归：龙胆转化闪——手里没有普通闪时，杀仍可按既有口径当闪打出。
    const s = build(['zhaoyun_jing', 'sunquan', 'huatuo'], ['zhenji', 'guojia', 'machao'], 9711)
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = [] }
    const actor = s.generals[0]
    actor.hand = [
        card('ad-ld-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('ad-ld-slash2', BasicCardName.ATTACK, CardSuit.CLUB, 9),
    ]
    check('龙胆：无普通闪时杀当闪（转化分支不受普通闪排序改动影响）',
        !!pickDodge(s, 0), pickDodge(s, 0))
}

finishChecks('AI 策略增强 AD')
