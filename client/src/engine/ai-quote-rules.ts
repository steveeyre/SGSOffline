/**
 * 主动技「报价」与技能面板「选项」共用的口径。
 *
 * 为什么单独成文件：引擎把「发动技能 → 面板放弃」当成一次成功动作，AI 若反复报价
 * 同一技能又每次都放弃，局面不变、步数照涨，整局会卡到上限（`_checks-xunshu-zu` 的
 * 反侧/相赴断言就是从这类卡死里倒推出来的）。因此报价条件必须与选项评分一致，
 * 两边都引用这里的函数，测试也直接断言同一函数。
 */
import { TrickCardName } from 'sgsoffline-shared'
import type { Card, GeneralInstance } from 'sgsoffline-shared'
import { keepValue } from './ai-keep-context'
import { isDodgeCard, isPeachCard } from './card-utils'
import { getHandLimit } from './game-state'

/** 反侧（昌豨）三项用法的收益分：洞烛先机（场牌成本） / 桃园结义 / 出其不意 */
export function fanceScores(
    active: GeneralInstance,
    woundedAllies: number,
    enemies: GeneralInstance[],
    handLimit: number,
    candleField?: Card | null,
): { candle: number; peach: number; chuyi: number } {
    const half = Math.ceil(active.hand.length / 2)
    const cost = [...active.hand].sort((a, b) => keepValue(a) - keepValue(b))
        .slice(0, half).reduce((sum, c) => sum + keepValue(c), 0)
    // 洞烛先机只消耗一张场牌（装备/判定区），卜算 2 再摸 2；按牌本身保留价值折价。
    const candle = candleField ? Math.max(0, 62 - keepValue(candleField) * 0.6) : 0
    // half > 0 是引擎（changxi-skills 的 options）里的同名条件：手牌为空时
    // 「将 0 张手牌当桃园结义」不可选，报价必须同步，否则报价成功但引擎无用法（seed 2004）。
    const peach = active.hp >= active.maxHp && woundedAllies > 0 && half > 0
        ? woundedAllies * 30 - cost * 0.55
        : 0
    const full = active.hand.length === handLimit && active.hand.length >= 2
    const chuyi = full && enemies.length > 0
        ? (enemies.some((g) => g.hp <= 2) ? 80 : 45) - cost * 0.7
        : 0
    return { candle, peach, chuyi }
}

/** 反侧（昌豨）的报价分：<=0 时不得报价，否则会与选项分支的放弃构成空转 */
export function fanceQuoteScore(
    active: GeneralInstance,
    woundedAllies: number,
    enemies: GeneralInstance[],
    handLimit: number,
    candleField?: Card | null,
): number {
    const { candle, peach, chuyi } = fanceScores(active, woundedAllies, enemies, handLimit, candleField)
    return Math.max(candle, peach, chuyi)
}

/**
 * 相赴（刘兰芝）本次会落到哪一项：1 杀 / 2 酒 / 3 闪 / 4 桃。
 * d = 自己手牌数 − 目标手牌数；交换一张后 d' 决定牌名。
 */
export function xiangfuItemOf(d: number): number {
    const d1 = d > 0 ? d - 2 : d < 0 ? d + 2 : 0
    if (d1 === d) return 4
    if (d1 === 0) return 2
    if (d1 === -d) return 3
    return 1
}

/** 相赴的项是否值得（【闪】只是记录；【桃】只在自己带伤时有用） */
export function xiangfuItemWanted(item: number, wounded: boolean): boolean {
    return item === 1 || item === 2 || (item === 4 && wounded)
}

/** 相赴换来的基本牌现在能不能兑现：手里已有【杀】就不必再换【杀】，没【杀】换【酒】也接不上。 */
export function xiangfuItemUsable(
    item: number,
    hasSlash: boolean,
    canAttack: boolean,
    hasFoe: boolean,
    wounded: boolean,
): boolean {
    if (item === 4) return wounded
    if (item === 2) return canAttack && hasSlash && hasFoe
    if (item === 1) return canAttack && !hasSlash && hasFoe
    return false
}

export interface JuezhiPlan {
    /** 交出的两张牌：应答侧原样照交，保证点数与报价时算的是同一档 */
    cardIds: string[]
    /** 换到的那一档点数 */
    value: number
    /** 这一笔的净值（口径见 planJuezhi） */
    gain: number
}

/**
 * 爵制值得做的最低净值。弃2得1 天生少一张牌，净值不到 25（≈四分之一张【杀】）
 * 就不值得开这个面板：报价了又放弃会让 AI 在同一位置上空转。
 */
export const JUEZHI_MIN_GAIN = 25

/** 一张手牌位的价值：按废牌线算——弃2得1 相当于花掉一个牌位，只有刚超上限时这个成本才归零 */
const JUEZHI_SLOT_VALUE = 60

/**
 * 爵制（裴秀）该交哪两张、值不值得做：弃至少两张，按「点数之和 mod 13（0 记作 13）」
 * 从牌堆取一张该点数的牌。
 *
 * 为什么必须一处算：点数决定换到哪一档，报价侧若按 A、应答侧临场按代价表挑 B，
 * 算出来的点数就落空（引擎日志「牌堆中没有点数为X的牌」），两张牌白扔。
 * 取牌口径与引擎结算一致：牌堆里**第一张**该点数的牌，不是最好的那张。
 *
 * 净值口径：`换进来的牌 − 这次真正失去的东西`。
 * - 手牌已经超上限：本来就要在弃牌阶段扔掉几张，爵制一次吃掉两张、退回一张，
 *   等于「扔掉较差的那张、把较好的那张升级成牌堆里的牌」，损失就是较好的那张 `max(a,b)`；
 * - 没超上限：平白少一张牌，损失是两张牌减去一个牌位（60≈废牌线，牌位不会空着）。
 * 两种口径都不许「为了换牌把两张好牌一起交掉」——这正是旧条件没管、只看废牌数量时漏掉的。
 */
export function planJuezhi(general: GeneralInstance, deck: Card[], pool?: Card[]): JuezhiPlan | null {
    const raw = (pool ?? general.hand).filter((c) => (c.value ?? 0) > 0)
    // 攻略口径：爵制弃牌不能丢【闪】【桃】【无懈】这类防御关键牌；安全牌不足两张就不换
    const safe = raw.filter((c) => !isDodgeCard(c) && !isPeachCard(c) && c.name !== TrickCardName.NEGATE)
    const cards = safe.length >= 2 ? safe : []
    if (cards.length < 2) return null
    const overLimit = (pool ?? general.hand).length > getHandLimit(general)
    // 只在前 8 张最便宜的牌里搜：更贵的牌当弃牌成本，任何组合都补不回来
    const cheap = [...cards].sort((a, b) => keepValue(a) - keepValue(b)).slice(0, 8)
    let best: JuezhiPlan | null = null
    for (let i = 0; i < cheap.length; i++) {
        for (let j = i + 1; j < cheap.length; j++) {
            const sum = cheap[i].value + cheap[j].value
            const x = sum % 13 === 0 ? 13 : sum % 13
            const taken = deck.find((c) => c.value === x)
            if (!taken) continue
            const a = keepValue(cheap[i])
            const b = keepValue(cheap[j])
            const lost = overLimit ? Math.max(a, b) : a + b - JUEZHI_SLOT_VALUE
            const gain = keepValue(taken) - lost
            if (gain > (best?.gain ?? Number.NEGATIVE_INFINITY)) {
                best = { cardIds: [cheap[i].id, cheap[j].id], value: x, gain }
            }
        }
    }
    return best
}
