/**
 * 主动技「报价」与技能面板「选项」共用的口径。
 *
 * 为什么单独成文件：引擎把「发动技能 → 面板放弃」当成一次成功动作，AI 若反复报价
 * 同一技能又每次都放弃，局面不变、步数照涨，整局会卡到上限（`_checks-xunshu-zu` 的
 * 灼然/相赴断言就是从这类卡死里倒推出来的）。因此报价条件必须与选项评分一致，
 * 两边都引用这里的函数，测试也直接断言同一函数。
 */
import type { GeneralInstance } from 'sgsoffline-shared'
import { keepValue } from './ai-keep-context'

/** 灼然（荀粲）两项用法的收益分：桃园结义 / 出其不意 */
export function zhuoranScores(
    active: GeneralInstance,
    woundedAllies: number,
    enemies: GeneralInstance[],
    handLimit: number,
): { peach: number; chuyi: number } {
    const half = Math.ceil(active.hand.length / 2)
    const cost = [...active.hand].sort((a, b) => keepValue(a) - keepValue(b))
        .slice(0, half).reduce((sum, c) => sum + keepValue(c), 0)
    // half > 0 是引擎（xuncan-skills 的 options）里的同名条件：手牌为空时
    // 「将 0 张手牌当桃园结义」不可选，报价必须同步，否则报价成功但引擎无用法（seed 2004）。
    const peach = active.hp >= active.maxHp && woundedAllies > 0 && half > 0
        ? woundedAllies * 30 - cost * 0.55
        : 0
    const full = active.hand.length === handLimit && active.hand.length >= 2
    const chuyi = full && enemies.length > 0
        ? (enemies.some((g) => g.hp <= 2) ? 80 : 45) - cost * 0.7
        : 0
    return { peach, chuyi }
}

/** 灼然（荀粲）的报价分：<=0 时不得报价，否则会与选项分支的放弃构成空转 */
export function zhuoranQuoteScore(
    active: GeneralInstance,
    woundedAllies: number,
    enemies: GeneralInstance[],
    handLimit: number,
): number {
    const { peach, chuyi } = zhuoranScores(active, woundedAllies, enemies, handLimit)
    return Math.max(peach, chuyi)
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
