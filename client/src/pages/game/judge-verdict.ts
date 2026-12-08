/**
 * 判定结果的好坏：只覆盖「技能文本把判定规则写死」的那几类。
 *
 * 引擎没有结构化的判定结果字段，日志里也只有「判定：♠7」这种牌面，
 * 所以这里按技能名 + 花色点数做一张小表。**表里没有的一律返回 undefined**，
 * 宁可不出勾叉，也不给一个错判——判读错比不动效更伤。
 *
 * good / bad 一律以**判定者本人**的得失为准：
 * 八卦阵判红（视为出闪）是 good，乐不思蜀判♥（乐被弃掉、能出牌了）也是 good。
 */

export type JudgeVerdict = 'good' | 'bad'

const RED = new Set(['♥', '♦'])
const BLACK = new Set(['♠', '♣'])

type Rule = (suit: string, value: string) => JudgeVerdict

/** 点数转数值：闪电只对 2–9 生效，A/J/Q/K/10 都不炸 */
function valueNumber(value: string): number {
    if (value === 'A') return 1
    if (value === 'J') return 11
    if (value === 'Q') return 12
    if (value === 'K') return 13
    return Number(value)
}

const RULES: Record<string, Rule> = {
    // 红色视为出闪；黑色判定失败
    八卦阵: (suit) => (RED.has(suit) ? 'good' : 'bad'),
    // 黑色出手牌继续、红色停止；停在判定者视角是没拿到牌
    洛神: (suit) => (BLACK.has(suit) ? 'good' : 'bad'),
    // 非♥ 让对方挨罚，♥ 无效
    刚烈: (suit) => (suit === '♥' ? 'bad' : 'good'),
    // 红色：目标不能出闪
    铁骑: (suit) => (RED.has(suit) ? 'good' : 'bad'),
    // 定品判红要翻面，判黑才正常
    定品: (suit) => (RED.has(suit) ? 'bad' : 'good'),
    // ♠ 两点伤害、♥ 回血并造成伤害，其余无效果
    雷击: (suit) => (suit === '♠' || suit === '♥' ? 'good' : 'bad'),

    // ── 延时锦囊：判定结果是「这张牌留不留」，对判定者不利就是没赢 ──
    乐不思蜀: (suit) => (suit === '♥' ? 'good' : 'bad'),
    兵粮寸断: (suit) => (suit === '♣' ? 'good' : 'bad'),
    // ♠2–9 挨 3 点雷电，其余移到下家
    闪电: (suit, value) => {
        const n = valueNumber(value)
        return suit === '♠' && n >= 2 && n <= 9 ? 'bad' : 'good'
    },
}

/** 表里覆盖到的判定来源：给检查用，确认每个键都是引擎里真实存在的名字 */
export const JUDGE_RULE_NAMES: string[] = Object.keys(RULES)

/** 判定者是谁：`【A】的【兵粮寸断】判定` 里 A 是被贴牌的人，闪电同理 */
export function judgeVerdict(judgeName: string | undefined, suit: string, value: string): JudgeVerdict | undefined {
    if (!judgeName) return undefined
    const rule = RULES[judgeName]
    return rule ? rule(suit, value) : undefined
}

/** 延时锦囊的判定要在牌桌正中补一句「赢 / 没赢」，技能判定只出勾叉 */
export function isDelayedJudge(judgeName: string | undefined): boolean {
    return judgeName === '乐不思蜀' || judgeName === '兵粮寸断' || judgeName === '闪电'
}
