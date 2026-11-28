/**
 * 引擎数值配置的单一读取点。
 *
 * 数值本身仍定义在各自模块里（公式留在使用处，不把常量和公式拆成两处），
 * 但每个「可调参数」必须在这里登记：名称、当前值、合法区间、定义它的模块。
 * 登记表就是 schema：`validateAiConfig()` 在检查里跑一遍，越界、重名、
 * 特征与权重长度不一致都会立刻报出来，不用等自对弈跑偏再回溯。
 *
 * 新增数值时先登记再使用；登记范围是「影响决策方向或量纲的参数」，
 * 单纯的结构常量（如 MACRO_KINDS 的顺序）不在此列。
 */
import { NEGATE_THRESHOLD, PASS_SCORE, PLAN_BONUS } from './ai-policy'
import { LEAF_SCALE, VALUE_FEATURES, VALUE_WEIGHTS } from './ai-value'
import {
    DECISION_NODE_CAP, EXPECTIMAX_BRANCHES, MACRO_CLAMP, MACRO_MARGIN,
    MACRO_REP_SPREAD, MACRO_SEQUENTIAL_FLOOR, MACRO_UNIT,
} from './ai-pimc'
import { DECK_SIZE } from './deck-meta'
import { TENDENCY_CLAMP, TENDENCY_RULES } from './hand-tendency'

export interface AiConfigEntry {
    /** 唯一名，形如 `模块.参数` */
    name: string
    value: number
    min: number
    max: number
    /** 定义该数值的模块，改值时先看这里 */
    owner: string
    note?: string
}

/**
 * 全部可调参数的登记表。
 * 区间给的是「物理上说得通」的宽区间，不是调参建议区间：
 * 它的作用是拦下量级错误（少写一个 0、正负颠倒），不限制具体策略取舍。
 */
export function aiConfigEntries(): AiConfigEntry[] {
    const entries: AiConfigEntry[] = [
        { name: 'policy.pass_score', value: PASS_SCORE, min: 5, max: 60, owner: 'ai-policy.ts',
            note: '出牌阶段的门槛分：低于它的候选一律不出' },
        { name: 'policy.negate_threshold', value: NEGATE_THRESHOLD, min: 10, max: 90, owner: 'ai-policy.ts',
            note: '无懈价值门槛，高于它才考虑打出' },
        { name: 'policy.plan_bonus', value: PLAN_BONUS, min: 0, max: 20, owner: 'ai-policy.ts',
            note: '同计划的后续动作加权' },
        { name: 'value.leaf_scale', value: LEAF_SCALE, min: 100, max: 2000, owner: 'ai-value.ts',
            note: '叶分 → logit 的折算：400 叶分 ≈ 1 个 logit' },

        { name: 'macro.unit', value: MACRO_UNIT, min: 1, max: 100, owner: 'ai-pimc.ts',
            note: '推演值 → 规则分的折算系数（10 叶分 = 1 规则分）' },
        { name: 'macro.clamp', value: MACRO_CLAMP, min: 1, max: 200, owner: 'ai-pimc.ts',
            note: '单条推演最多抬/压多少规则分；必须等于 leaf_scale / (2 × unit)' },
        { name: 'macro.margin', value: MACRO_MARGIN, min: 0, max: 100, owner: 'ai-pimc.ts',
            note: '宏动作要领先次优多少才改判' },
        { name: 'macro.rep_spread', value: MACRO_REP_SPREAD, min: 0, max: 100, owner: 'ai-pimc.ts',
            note: '代表动作之间的最小分差' },
        { name: 'macro.sequential_floor', value: MACRO_SEQUENTIAL_FLOOR, min: 0, max: 100, owner: 'ai-pimc.ts',
            note: '顺序推演的停机下限' },

        { name: 'search.expectimax_branches', value: EXPECTIMAX_BRANCHES, min: 1, max: 8, owner: 'ai-pimc.ts',
            note: '对手响应节点每层展开的分支数' },
        { name: 'search.node_cap.simple', value: DECISION_NODE_CAP.simple, min: 100, max: 100000,
            owner: 'ai-pimc.ts', note: '常规决策的节点上限' },
        { name: 'search.node_cap.complex', value: DECISION_NODE_CAP.complex, min: 100, max: 100000,
            owner: 'ai-pimc.ts', note: '关键决策的节点上限' },

        { name: 'deck.size', value: DECK_SIZE, min: 104, max: 208, owner: 'deck-meta.ts',
            note: '牌堆总张数，推断用的超几何分母' },

        { name: 'tendency.clamp.min', value: TENDENCY_CLAMP.min, min: 0.1, max: 1, owner: 'hand-tendency.ts',
            note: '留牌倾向合成后的下限；必须 > 0，负值会让估计反向' },
        { name: 'tendency.clamp.max', value: TENDENCY_CLAMP.max, min: 1, max: 3, owner: 'hand-tendency.ts',
            note: '留牌倾向合成后的上限，避免某一类被抬到必留' },
    ]
    // 留牌倾向的每条规则权重也登记：新增规则时不用改这里，改数值时越界会被打红
    for (const rule of TENDENCY_RULES) {
        for (const [kind, weight] of Object.entries(rule.weight)) {
            entries.push({
                name: `tendency.${rule.skills[0]}.${kind}`,
                value: weight ?? 1,
                min: 0.5,
                max: 2,
                owner: 'hand-tendency.ts',
                note: `命中 ${rule.skills[0]} 时对 ${kind} 的乘子`,
            })
        }
    }
    // 价值先验的每个特征单独登记：权重是拟合出来的，越界（尤其是符号翻转）必须能被单独打红
    VALUE_FEATURES.forEach((feature, index) => {
        entries.push({
            name: `value.weight.${feature}`,
            value: VALUE_WEIGHTS[index],
            min: -1,
            max: 1,
            owner: 'ai-value.ts',
        })
    })
    return entries
}

/** 校验登记表；返回错误列表，空数组表示配置自洽 */
export function validateAiConfig(entries: AiConfigEntry[] = aiConfigEntries()): string[] {
    const errors: string[] = []
    const seen = new Set<string>()
    for (const entry of entries) {
        if (seen.has(entry.name)) errors.push(`配置重名：${entry.name}`)
        seen.add(entry.name)
        if (!Number.isFinite(entry.value)) {
            errors.push(`${entry.name} 不是有限数：${entry.value}`)
            continue
        }
        if (entry.min > entry.max) {
            errors.push(`${entry.name} 的区间非法：[${entry.min}, ${entry.max}]`)
            continue
        }
        if (entry.value < entry.min || entry.value > entry.max) {
            errors.push(`${entry.name} = ${entry.value} 越界 [${entry.min}, ${entry.max}]（定义于 ${entry.owner}）`)
        }
    }
    if (VALUE_FEATURES.length !== VALUE_WEIGHTS.length) {
        errors.push(`价值特征与权重长度不一致：${VALUE_FEATURES.length} vs ${VALUE_WEIGHTS.length}`)
    }
    return errors
}
