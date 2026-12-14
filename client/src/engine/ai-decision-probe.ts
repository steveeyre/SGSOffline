/**
 * 决策 A/B 的候选挑选：从一次出牌轨迹里取出「值得在离线局面上重跑一遍」的候选。
 *
 * 拆成独立模块的原因：`checks/engine/_decision-ab.ts` 是带顶层入口逻辑的 CLI，
 * 检查文件一旦 import 它就会把整局重放跑起来；把纯函数放在这里，断言与 CLI 才能共用一份口径。
 *
 * 口径三条：
 * 1. 只收带 `act` 的候选——`run` 是闭包，出局后无法复制，没有 act 就没法重放；
 * 2. 被选中的那条一定进表，否则「差在哪」无从比较；
 * 3. 总有一条 PASS，因为「该不该过牌」是错手最多的一类，不能只比较两个出牌动作。
 */
import type { PlayAction } from './ai-sim'
import type { PlayTrace } from './local-ai-play'

export interface DecisionProbe {
    key: string
    /** 空表示 PASS：不落子，直接推进 */
    act?: PlayAction
    ruleScore: number
    chosen: boolean
}

export function pickProbes(trace: PlayTrace, limit: number): DecisionProbe[] {
    const ranked = trace.candidates
        .map((candidate) => ({
            key: candidate.key,
            act: candidate.act,
            ruleScore: candidate.final ?? candidate.score,
            chosen: candidate.chosen === true,
        }))
        .filter((candidate) => candidate.act !== undefined)
        .sort((a, b) => b.ruleScore - a.ruleScore)

    // limit 含 PASS，所以出牌候选只取 limit-1 条
    const pool: DecisionProbe[] = ranked.slice(0, Math.max(0, limit - 1))
    const chosen = ranked.find((candidate) => candidate.chosen)
    if (chosen && !pool.includes(chosen)) pool.push(chosen)
    pool.push({ key: 'PASS', ruleScore: 0, chosen: false })
    return pool
}

/**
 * 规则分最高的候选不是被选中的那条——扫描模式用它挑「值得单独重跑」的点。
 *
 * 按对象而非 key 比较：同一回合里多把武器都报 `equip_weapon`，
 * 用字符串键会把「三把武器里选了第二把」误判成「没有分歧」。
 *
 * 只覆盖「规则层自相矛盾」这一类分歧（计划加成 / 斩杀加权把低分候选顶了上来）。
 * 「规则层一致地选错」扫不到，那需要把整局每个决策点都做一遍 A/B，成本高一个量级。
 */
export function ruleDisagreement(trace: PlayTrace): DecisionProbe | null {
    const ranked = trace.candidates
        .filter((candidate) => candidate.act !== undefined)
        .sort((a, b) => (b.final ?? b.score) - (a.final ?? a.score))
    const top = ranked[0]
    const chosen = trace.candidates.find((candidate) => candidate.chosen === true)
    // 被选中的候选没有可执行动作时必须放弃比较：它会被上面的 filter 剔出 ranked，
    // 于是「次高分」被迫顶成 top，判出来的「规则分最高却没被选中」全是假分歧。
    // 覆盖率没补齐之前，这一层给出的是假阳性——只能记成「不可比较」。
    if (!top || !chosen || chosen.act === undefined || top === chosen) return null
    return { key: top.key, act: top.act, ruleScore: top.final ?? top.score, chosen: false }
}
