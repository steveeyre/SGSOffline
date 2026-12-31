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
import { DECK_SIZE, DECK_BLACK_RATIO, DECK_SUIT_RATIO } from './deck-meta'
import { TENDENCY_CLAMP, TENDENCY_RULES, ROLE_TENDENCY, ROLE_TAG_SHARE, SURPLUS_BOOST, DODGE_ALIAS_RULES } from './hand-tendency'
import { ATTRIBUTE_SLASH_BONUS, DUPLICATE_EQUIP_PENALTY, SPEND_RATE, USE_VALUE_DEFAULT } from './ai-keep'
import {
    TEACH_COMPLEX_GAP, TEACH_COMPLEX_MIN_OPTIONS, TEACH_GAIN, TEACH_MAX_DELTA,
    TEACH_MIN_SAMPLES, TEACH_PRIOR, TEACH_TEMPERATURE,
} from './ai-teach'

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

        { name: 'deck.black_ratio', value: DECK_BLACK_RATIO, min: 0.3, max: 0.7, owner: 'deck-meta.ts',
            note: '全牌堆黑牌占比；用来反推未知牌池里还剩多少黑牌（倾国/看破的花色推断基准）' },
        { name: 'deck.suit_ratio', value: DECK_SUIT_RATIO, min: 0.2, max: 0.3, owner: 'deck-meta.ts',
            note: '全牌堆单花色占比（四色均分）；反推未知牌池花色密度，供乐/兵解除与八卦判定折算' },

        { name: 'keep.attribute_slash_bonus', value: ATTRIBUTE_SLASH_BONUS, min: 0, max: 20, owner: 'ai-keep.ts',
            note: '火杀/雷杀相对普通杀的保留值加成（破藤甲、铁索传导）' },
        { name: 'keep.duplicate_equip_penalty', value: DUPLICATE_EQUIP_PENALTY, min: 0, max: 40, owner: 'ai-keep.ts',
            note: '同一装备栏已穿着同级或更强装备时，手里这件下调多少' },
        { name: 'keep.spend_rate', value: SPEND_RATE, min: 0.02, max: 0.6, owner: 'ai-keep.ts',
            note: '机会成本系数：出牌的代价 = (保留值 − 使用值) × 该系数' },
        { name: 'keep.use_value_default', value: USE_VALUE_DEFAULT, min: 0, max: 100, owner: 'ai-keep.ts',
            note: '未登记牌名（爬塔专属锦囊等）的默认使用值' },

        { name: 'teach.max_delta', value: TEACH_MAX_DELTA, min: 0, max: 30, owner: 'ai-teach.ts',
            note: '示教层对单个候选的最大补分：超过它就从「校正」变成「改写策略」' },
        { name: 'teach.min_samples', value: TEACH_MIN_SAMPLES, min: 1, max: 50, owner: 'ai-teach.ts',
            note: '一个 (武将, 局面桶, 动作键) 格至少要有多少样本才产出补分' },
        { name: 'teach.prior', value: TEACH_PRIOR, min: 0, max: 20, owner: 'ai-teach.ts',
            note: '贝叶斯收缩伪计数：样本越少，补分越贴近 0' },
        { name: 'teach.temperature', value: TEACH_TEMPERATURE, min: 5, max: 100, owner: 'ai-teach.ts',
            note: '规则分 → 选择概率的 softmax 温度，用来算「规则 AI 本来会怎么选」' },
        { name: 'teach.gain', value: TEACH_GAIN, min: 10, max: 200, owner: 'ai-teach.ts',
            note: '选择率残差 → 补分的放大系数' },
        { name: 'teach.complex_gap', value: TEACH_COMPLEX_GAP, min: 0, max: 60, owner: 'ai-teach.ts',
            note: '复杂局面的前二名分差上限：领先更多说明规则 AI 已经确定，不需要示教' },
        { name: 'teach.complex_min_options', value: TEACH_COMPLEX_MIN_OPTIONS, min: 2, max: 8,
            owner: 'ai-teach.ts', note: '复杂局面至少要有几个过门槛候选' },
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
    // 类型基线：每个流派的每条权重也登记。技能规则是「个案」，基线是「大盘」，
    // 两者越界都会把对手手牌估计推歪，所以同样要求可查。
    for (const [category, weight] of Object.entries(ROLE_TENDENCY)) {
        for (const [kind, value] of Object.entries(weight)) {
            entries.push({
                name: `role.${category}.${kind}`,
                value: value ?? 1,
                min: 0.9,
                max: 1.3,
                owner: 'hand-tendency.ts',
                note: `${category} 类武将对 ${kind} 的默认乘子（技能规则在其上叠加）`,
            })
        }
    }
    entries.push({
        name: 'role.tag_share', value: ROLE_TAG_SHARE, min: 0, max: 1, owner: 'hand-tendency.ts',
        note: '副标签按主分类权重的比例计入：0.4 表示只当「第二特性」打折后生效',
    })
    // 弃牌阶段超量弃置的抬高系数：弃桃/弃无懈能把他“仍有这类牌”的权重抬多少
    for (const [surplus, boosts] of Object.entries(SURPLUS_BOOST)) {
        for (const [kind, boost] of Object.entries(boosts)) {
            entries.push({
                name: `surplus.${surplus}.${kind}`,
                value: boost ?? 0,
                min: 0,
                max: 1,
                owner: 'hand-tendency.ts',
                note: `弃牌阶段弃掉 ${surplus} 时，对 ${kind} 权重的抬高`,
            })
        }
    }
    // 替代牌（倾国黑牌、龙胆杀）的“愿意当闪打掉”比例：1 = 必闪，0 = 完全当普通资源
    for (const rule of DODGE_ALIAS_RULES) {
        entries.push({
            name: `alias.${rule.skills[0]}.willingness`,
            value: rule.willingness,
            min: 0,
            max: 1,
            owner: 'hand-tendency.ts',
            note: rule.note,
        })
    }
    // 价值先验的每个特征单独登记：权重是拟合出来的，越界（尤其是符号翻转）必须能被单独打红。
    // 量纲随特征归一并随拟合放大（同一 logit 可有多个等价缩放），所以区间只拦数量级错误，
    // 不按 ±1 收紧：2026-12-08 的重拟合在留出集上就把 hp_ratio_diff 推到了 2.6。
    VALUE_FEATURES.forEach((feature, index) => {
        entries.push({
            name: `value.weight.${feature}`,
            value: VALUE_WEIGHTS[index],
            min: -4,
            max: 4,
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
