/**
 * 预算基准：在真实出牌快照上按四条路径各跑一次决策，报告决策耗时与搜索耗时的
 * p50 / p95 / max，并核对每个决策是否落在 5s（简单）/ 15s（复杂）口径内。
 *
 *   node scripts/run-engine-checks.mjs checks/engine/_budget-bench.ts [--runs=3] [--picks=6]
 *
 * 四条路径：
 *   normal   生产默认配置（宏观搜索开、其余实验关），血量抬满避开斩杀窗口
 *   critical 同上但不抬血，让斩杀线/主帅受威胁的复杂档真正触发
 *   top-k    macro_rep_topk：同一宏线保留多个目标，候选与分支更多
 *   deep     macro_pimc_deep + opponent_expectimax：深档节点数会越过 15 秒，
 *            因此叠上响应节点的预算收口，验证“深档也被节点上限兜住”
 *
 * 决策一律按固定节点数搜索，耗时只做观测，不参与任何决策。
 */
import { Faction, GameState } from 'sgsoffline-shared'
import { aiAct, takePlayTrace } from '../../src/engine/local-ai'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { loadPatchBank, type ExperimentName, type PatchBank } from '../../src/engine/ai-variant'
import {
    DECISION_CLASS_MS, DECISION_NODE_CAP, DECISION_CLASS_LABELS, decisionClassOf,
    type DecisionClass, type MacroBudgetTier,
} from '../../src/engine/ai-pimc'

interface Config {
    name: string
    /** 该路径叠的实验开关；没给的走生产默认 */
    experiments?: Partial<Record<ExperimentName, boolean>>
    /** 抬满血：避开斩杀线，观察常规档 */
    raiseHp?: boolean
    /** 把敌方压到 1 血：强制触发斩杀窗口，观察复杂档 */
    killWindow?: boolean
    /** 这条路径最多测几个决策（深档很慢） */
    picks?: number
}

const CONFIGS: Config[] = [
    { name: 'normal', raiseHp: true },
    { name: 'critical', killWindow: true },
    { name: 'top-k', raiseHp: true, experiments: { macro_rep_topk: true } },
    { name: 'deep', experiments: { macro_pimc_deep: true, opponent_expectimax: true }, picks: 1 },
]

const runsArg = process.argv.find((arg) => arg.startsWith('--runs='))
const runs = runsArg ? Number(runsArg.slice('--runs='.length)) : 3
const picksArg = process.argv.find((arg) => arg.startsWith('--picks='))
const defaultPicks = picksArg ? Number(picksArg.slice('--picks='.length)) : 6

function bankOf(config: Config): PatchBank | null {
    if (!config.experiments) return null
    const patch = { id: `bench-${config.name}`, rules: [], experiments: config.experiments }
    return { warm: patch, cool: patch }
}

function offSearch(): void {
    const experiments: Partial<Record<ExperimentName, boolean>> = {
        macro_pimc: false, play_rollout: false, value_prior: false,
        respond_rollout: false, negate_rollout: false,
    }
    const patch = { id: 'bench-off', rules: [], experiments }
    loadPatchBank({ warm: patch, cool: patch })
}

function percentile(values: readonly number[], q: number): number {
    if (values.length === 0) return NaN
    const sorted = [...values].sort((a, b) => a - b)
    const at = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))
    return sorted[at]
}

interface Sample {
    decisionMs: number
    searchMs: number
    tier: DecisionClass
    nodes: number | null
}

function summarize(label: string, samples: readonly Sample[]): void {
    if (samples.length === 0) {
        console.log(`  ${label}：没有进入搜索的决策`)
        return
    }
    const decision = samples.map((s) => s.decisionMs)
    const search = samples.map((s) => s.searchMs)
    const p = (values: number[], q: number) => Math.round(percentile(values, q))
    console.log(`  ${label}：${samples.length} 次搜索  ` +
        `决策 p50=${p(decision, 0.5)}ms p95=${p(decision, 0.95)}ms max=${Math.round(Math.max(...decision))}ms  ` +
        `搜索 p50=${p(search, 0.5)}ms p95=${p(search, 0.95)}ms max=${Math.round(Math.max(...search))}ms`)
    for (const cls of ['simple', 'complex'] as DecisionClass[]) {
        const part = samples.filter((s) => s.tier === cls)
        if (part.length === 0) continue
        const cap = DECISION_CLASS_MS[cls]
        const over = part.filter((s) => s.decisionMs > cap)
        const nodes = part.map((s) => s.nodes).filter((n): n is number => n !== null)
        console.log(`    ${DECISION_CLASS_LABELS[cls]}（≤${cap / 1000}s）：${part.length} 次  ` +
            `p50=${Math.round(percentile(part.map((s) => s.decisionMs), 0.5))}ms ` +
            `p95=${Math.round(percentile(part.map((s) => s.decisionMs), 0.95))}ms ` +
            `max=${Math.round(Math.max(...part.map((s) => s.decisionMs)))}ms  ` +
            `超时 ${over.length} 次  ` +
            (nodes.length > 0 ? `节点上限 ${DECISION_NODE_CAP[cls]}，实测最大 ${Math.max(...nodes)}` : '节点数未记录'))
    }
}

interface Playable {
    snap: GameState
    /** 该决策的规则候选数；候选太少的快照不会进入宏动作搜索 */
    options: number
}

const playable: Playable[] = []
for (let i = 0; i < runs; i++) {
    const seed = 900 + i
    offSearch()
    const snaps: GameState[] = []
    const generated = runSelfPlayGame(seed, Faction.WARM, {
        maxSteps: 600,
        onSnapshot: (state) => { snaps.push(structuredClone(state)) },
    })
    let found = 0
    for (const snap of snaps) {
        const clone = structuredClone(snap)
        const playerId = clone.generals[clone.activeGeneralIndex]?.playerId
        if (!playerId) continue
        aiAct(clone, playerId)
        const trace = takePlayTrace()
        if (!trace) continue
        found++
        playable.push({ snap, options: trace.candidates.length })
    }
    console.log(`快照：seed=${seed} ok=${generated.ok} steps=${generated.steps} 采集=${snaps.length} 可出牌=${found}`)
}
loadPatchBank(null)

if (playable.length === 0) {
    console.log('没有采集到可出牌的决策快照，无法标定预算')
    process.exit(1)
}

// 候选太少的决策进不了宏动作搜索（reps < 2），只取候选足够多的快照；
// 再从中均匀抽样，避免老是测到残局末尾那几步
const rich = playable.filter((item) => item.options >= 3)
const pool = rich.length >= 12 ? rich : playable
const evenSpacing = (count: number): Playable[] => {
    if (count >= pool.length) return [...pool]
    const step = pool.length / count
    return Array.from({ length: count }, (_, i) => pool[Math.floor(i * step)])
}

const all: Sample[] = []
for (const config of CONFIGS) {
    const limit = config.picks ?? defaultPicks
    loadPatchBank(bankOf(config))
    const samples: Sample[] = []
    let skipped = 0
    for (const item of evenSpacing(Math.min(pool.length, Math.max(limit * 4, limit)))) {
        if (samples.length >= limit) break
        const state = structuredClone(item.snap)
        if (config.raiseHp) state.generals.forEach((g) => { if (g.alive) g.hp = g.maxHp })
        if (config.killWindow) {
            const own = state.generals[state.activeGeneralIndex]?.faction
            state.generals.forEach((g) => { if (g.alive && g.faction !== own) g.hp = 1 })
        }
        const active = state.generals[state.activeGeneralIndex]
        if (!active) continue
        const started = Date.now()
        const acted = aiAct(state, active.playerId)
        const decisionMs = Date.now() - started
        const trace = takePlayTrace()
        if (!acted || !trace?.search) {
            // 被规则层提前拦掉、或候选不足两条宏线：不算一次搜索，继续往下抽样
            skipped++
            continue
        }
        samples.push({
            decisionMs,
            searchMs: trace.search.elapsedMs,
            tier: decisionClassOf(trace.search.tier as MacroBudgetTier),
            nodes: trace.search.expectimax?.nodes ?? null,
        })
    }
    console.log(`[${config.name}]（跳过 ${skipped} 个未进入搜索的决策）`)
    summarize(config.name, samples)
    all.push(...samples)
}
loadPatchBank(null)

console.log('[全部路径合计]')
summarize('合计', all)
