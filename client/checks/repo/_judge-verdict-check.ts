/**
 * 判定胜负表（`pages/game/judge-verdict.ts`）的两类保护：
 *
 *  - 键必须是引擎里真实存在的技能名或牌名：写错一个字（兵粮寸段 / 八卦）会让勾叉永远不出，
 *    而且不会报错；
 *  - 极性必须对：这张表把「花色点数 → 对判定者有利/不利」，写反了就是一边倒地错判。
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { GENERALS, GRANTED_SKILL_DEFS } from '../../src/engine/generals'
import { JUDGE_RULE_NAMES, judgeVerdict } from '../../src/pages/game/judge-verdict'
import { check, finishChecks } from '../harness'

const skillNames = new Set<string>()
for (const general of GENERALS) {
    for (const skill of general.skills) skillNames.add(skill.name)
}
for (const skill of GRANTED_SKILL_DEFS) skillNames.add(skill.name)

// 牌名映射在 card-utils 的 CARD_DISPLAY 里（未导出，按源码文本比对即可）
const cardUtils = readFileSync(join(process.cwd(), 'src', 'engine', 'card-utils.ts'), 'utf8')
const unknown = JUDGE_RULE_NAMES
    .filter((name) => !skillNames.has(name) && !cardUtils.includes(`'${name}'`))
check('判定胜负表的键都是真实技能名或牌名', unknown.length === 0, unknown)

const cases: Array<[string, string, string, 'good' | 'bad']> = [
    // 八卦阵：红色视为出闪，黑色判定失败
    ['八卦阵', '♥', 'A', 'good'],
    ['八卦阵', '♠', '7', 'bad'],
    // 乐不思蜀：判♥ 乐被弃掉（能出牌），其余跳过出牌阶段
    ['乐不思蜀', '♥', '3', 'good'],
    ['乐不思蜀', '♦', '3', 'bad'],
    // 兵粮寸断：只有判♣ 能正常摸牌
    ['兵粮寸断', '♣', '5', 'good'],
    ['兵粮寸断', '♠', '5', 'bad'],
    // 闪电：只有 ♠2–9 挨雷，♠A/♠10 与红色都不炸
    ['闪电', '♠', '2', 'bad'],
    ['闪电', '♠', '9', 'bad'],
    ['闪电', '♠', '10', 'good'],
    ['闪电', '♠', 'A', 'good'],
    ['闪电', '♥', 'K', 'good'],
    // 洛神：黑色继续拿牌，红色停下
    ['洛神', '♣', '8', 'good'],
    ['洛神', '♥', '8', 'bad'],
    // 刚烈：非♥ 才有惩罚
    ['刚烈', '♦', '6', 'good'],
    ['刚烈', '♥', '6', 'bad'],
]
const wrong = cases
    .filter(([name, suit, value, expect]) => judgeVerdict(name, suit, value) !== expect)
    .map(([name, suit, value, expect]) => `${name} ${suit}${value} 期望 ${expect} 实得 ${judgeVerdict(name, suit, value) ?? '无'}`)
check('判定胜负的极性正确', wrong.length === 0, wrong)

// 不在表里的判定不给结论：宁可不画勾叉，也不误判
check('未知判定来源不返回结论',
    judgeVerdict('某个不存在的技能', '♥', 'A') === undefined && judgeVerdict(undefined, '♠', '1') === undefined)

finishChecks('判定胜负表检查')
