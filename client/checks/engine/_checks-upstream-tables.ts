/**
 * 上游 AI 参考表（QSanguosha Lua 抽取）的形状检查。
 *
 * 这张表**不参与决策**：`ai-upstream-tables.ts` 文件头已写明「尚未接入决策逻辑」。
 * 它存在的意义是将来校准出牌/留牌权重时的对照底表，所以这里只锁「数据没坏」：
 * 表结构齐全、取值是有限非负数、武器射程在引擎的合法区间内。
 * 若哪天有人真把它接进 `ai-policy`，这份检查会先提醒改这里的边界。
 */
import { UPSTREAM_AI_TABLES } from '../../src/engine/ai-upstream-tables'
import { check, finishChecks } from '../harness'

console.log('[上游参考表]')
{
    const tables = UPSTREAM_AI_TABLES as unknown as Record<string, Record<string, number>>
    const required = ['ai_use_priority', 'ai_use_value', 'ai_keep_value', 'weapon_range']
    const missing = required.filter((name) => !tables[name])
    check('四张表齐全', missing.length === 0, missing.join(','))

    const empty = required.filter((name) => Object.keys(tables[name] ?? {}).length === 0)
    check('没有空表', empty.length === 0, empty.join(','))

    const badValues: string[] = []
    for (const [table, rows] of Object.entries(tables)) {
        for (const [card, value] of Object.entries(rows ?? {})) {
            if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 20) {
                badValues.push(`${table}.${card}=${value}`)
            }
        }
    }
    check('取值都是 0–20 的有限数', badValues.length === 0, badValues.slice(0, 8).join(','))

    const ranges = Object.values(tables.weapon_range ?? {})
    check('武器射程在 1–5', ranges.length > 0 && ranges.every((v) => v >= 1 && v <= 5),
        ranges.join(','))

    // 核心牌必须在三张价值表里至少出现一次，否则这张对照表就失去意义
    const valueTables = ['ai_use_priority', 'ai_use_value', 'ai_keep_value']
    const coreCards = ['attack', 'dodge', 'peach', 'duel', 'steal', 'dismantle']
    const missingCore = coreCards.filter((card) =>
        !valueTables.some((t) => tables[t]?.[card] !== undefined))
    check('核心牌至少出现在一张价值表里', missingCore.length === 0, missingCore.join(','))
}

finishChecks('上游参考表检查')
