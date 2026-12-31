/**
 * 出牌阶段的 AI 决策轨迹记录：候选、目标评分与最近一次出牌轨迹。
 */
import { aiState } from './local-ai-state'
import { type PlanKind } from './ai-policy'
import { decideUnregisteredSkill } from './ai-skill'
import { type MacroRepFunnel } from './ai-pimc'
import { ismcts } from './ai-ismcts'
import type { DraftScore } from './ai-draft'
import type { PlayAction } from './ai-sim'
import { respondSkillActivateConfirm } from './ai-respond-branches'

export interface PlayTrace {
    plan: string
    /** 本次出牌围绕的最高优先级目标；没有明确目标时为 null */
    objective?: {
        kind: string
        targetIndex: number
        reason: string
        sequence: string[]
    } | null
    /** 观测：本回合所有敌方目标的基础评分（含 hp）。候选集没有「同动作不同目标」的备选，目标选择只能靠它复盘 */
    targetScores?: Array<{ index: number; score: number; hp: number }>
    candidates: Array<{
        key: string
        score: number
        gain?: number
        risk?: number
        strategic?: number
        final?: number
        chosen?: boolean
        /**
         * 候选对应的可执行动作。`run` 是闭包、出局后无法复制，重放只能靠这个结构；
         * 缺它时离线工具只能看到「选了哪条」，没法在同一局面上把其它候选真的跑一遍。
         * 由 offer 的 act / 第 5 参 PlayAction / replayAct 填充；replayAct 只补轨迹，不扩大搜索候选。
         */
        act?: PlayAction
        /**
         * 候选归属的宏线（`PlanKind`）。技能动作也有，是 `probe:turn-dp` 按宏线改判的依据；
         * 不填时探针只能靠手写牌名映射，等于漏掉所有技能。
         */
        plans?: PlanKind[]
    }>
    /** 本次宏动作 PIMC 的预算与耗时；未进入搜索时为 null（耗时仅观测，不参与决策） */
    search?: {
        tier: string
        reps: number
        plies: number
        /** 粗筛阶段每条线的采样数；与 samples 相同表示未分段 */
        probe: number
        /** 深筛保留的线数；0 表示全部线跑满 */
        focus: number
        samples: number
        evaluated: number
        steps: number
        cloneCount: number
        cloneMs: number
        elapsedMs: number
        /** 规则先验第一名；用于判断搜索有没有改写 */
        baseKey: string
        /** 搜索分第一名 */
        bestKey: string
        /** 搜索后准备执行的候选 */
        chosenKey: string
        /** 搜索是否真的改写了规则首选 */
        swapped: boolean
        /** 规则首选是否进了搜索结果集；false 时搜索没有改写基准 */
        baseAdmitted?: boolean
        /** 第一名与第二名的搜索分差 */
        margin: number
        /** 代表选择的漏斗计数：判断 spread=12 与 perMacro=2 是否真的在筛东西 */
        funnel?: MacroRepFunnel
        /** 序贯采样提前停止：实际停在第几个世界与计划数；未停为 null */
        sequential?: { stoppedAt: number; planned: number } | null
        /** 搜索算法：PIMC（默认）或 ISMCTS 原型 */
        algorithm?: 'pimc' | 'ismcts'
        /** 对手响应节点的展开情况；未开启时为 null */
        expectimax?: { branches: number; model: string; nodes: number } | null
        /** ISMCTS 的迭代与树规模；未走 ISMCTS 时为 null */
        ismcts?: { iterations: number; simulated: number; nodes: number; maxDepth: number } | null
        /** 每条被搜索的宏线代表的先验、推演中位数与最终分 */
        details: Array<{
            macro: string
            key: string
            prior: number
            median: number | null
            /** 中位数标准误（`medianStandardError`，MAD 估计）；样本不足 4 时为 Infinity */
            se?: number | null
            score: number
            samples: number
            chosen: boolean
        }>
    } | null
}

export interface SkillTrace {
    skillId: string
    options: string[]
    chosen: string
    /**
     * 该询问是否自带引擎给出的选项表。带 options 的询问会被 `pickSkillOptionRaw` 的 default 分支
     * 按语义打分（见 ai-skill-option.ts 的 decideUnregisteredSkill），不带 options 的才落到
     * `respondSkillActivateConfirm` 的默认 decline。区分这两类，才能知道「无专属分支」里有多少是真放弃。
     */
    hasOptions: boolean
}

/**
 * 响应阶段的关键决策快照。只记录闪/桃/无懈/拼点/改判这类会直接影响
 * 血量与资源的询问，供自对弈统计与回归定位“响应期变笨”。
 */
export interface RespondTrace {
    pendingType: string
    targetIndex: number
    /** 当前选择；没有动作即放弃 */
    chosen: string
    /**
     * 候选。`act.payload` 是「选它时要发给引擎的那一份 payload」——缺了它就离线重放不了，
     * 只能看 AI 选了哪条、没法把另外几条真的执行一遍。
     * 目前只补了求桃（`peach_save_ask`）：应答期 2645 个决策里只有这一类是「几乎靠猜」
     * （前两名分差 <10 的占 88%，无懈 9%、闪/杀 0%），其余按需再补。
     */
    candidates: Array<{
        key: string
        score: number
        note?: string
        act?: { payload: Record<string, unknown> }
    }>
    meta: Record<string, unknown>
    /** 无懈窗口里的无懈取值，供失误分类复核 */
    negateValue?: number
    /** 响应期前瞻的预算与结论；未进入搜索时为空（耗时仅观测，不参与决策） */
    search?: RespondSearch | null
}

/**
 * 响应/无懈窗口的前瞻遥测。窗口里只有「当前动作」与「放弃」两个候选，
 * 所以 reps 恒为 2；字段名与 PlayTrace.search 对齐，便于同一套统计聚合。
 */
export interface RespondSearch {
    window: 'respond' | 'negate'
    reps: number
    plies: number
    samples: number
    evaluated: number
    elapsedMs: number
    /** 规则层原本的选择 */
    baseKey: string
    /** 推演后实际执行的选择 */
    chosenKey: string
    /** 推演是否推翻了规则层选择 */
    swapped: boolean
    margin: number
    /** `respond_blend` 打开时的改写门槛（叶分）；未开时为空 */
    need?: number
    /** 当前动作与放弃的推演中位数；用于复核「差一点就改」的决策 */
    baseValue: number | null
    altValue: number | null
    /** 无懈窗口：规则层的最高分与无懈取值，供失误分类复核 */
    ruleTop?: number
    negateValue?: number
}

export interface DiscardTrace {
    /** 需要弃掉的张数（手牌上限溢出量）；为 0 时不记录 */
    excess: number
    handBefore: number
    handLimit: number
    /** 每张手牌的保留价值；chosen 表示最终被弃掉 */
    candidates: Array<{ id: string; name: string; keep: number; chosen: boolean }>
}

export interface DraftTrace {
    phase: 'pick' | 'deploy'
    candidates: Array<{ id: string; score: number; chosen?: boolean }>
    chosenId: string
    /**
     * 抓将阶段的逐候选评分拆解（只用于审计，不参与决策）。
     * 用 Record 而不是 `DraftScore`：`ai-draft` 依赖 `local-ai`，反向 import 会成环。
     */
    pickParts?: Array<{ id: string; parts: Record<string, number> }>
}


/** 取走最近一次出牌决策的候选与选择（供对局日志记录） */
export function takePlayTrace(): PlayTrace | null {
    const trace = aiState.lastPlayTrace
    aiState.lastPlayTrace = null
    return trace
}
