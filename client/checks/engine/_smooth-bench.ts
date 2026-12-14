/**
 * 流畅度基准：在生产配置（搜索全开）下跑一局自对弈，逐步骤计时，
 * 输出「主线程被同步占用」的分布与搜索占比。
 *
 *   node scripts/run-engine-checks.mjs checks/engine/_smooth-bench.ts --steps=60
 *
 * 与 `_budget-bench.ts` 的分工：
 * - `_budget-bench` 在真实出牌快照上比四条搜索路径的耗时，回答「这条路径多贵」；
 * - 本脚本回答「玩家实际会卡多久」：一步就是渲染线程上的一次同步占用，
 *   因为 AI 搜索现在直接跑在渲染线程里。`budget:perf` 跑的是 `--fast`（关搜索），
 *   抓不到这类回归，所以需要这一条。
 *
 * 只观测，不参与决策；末行 `SMOOTH {…}` 是给 `scripts/check-smooth.mjs` 解析的契约。
 */
import { Faction, GamePhase, GameState } from 'sgsoffline-shared'
import { createLocalMatch } from '../../src/engine/local-match'
import { runSelfPlayStep } from '../../src/engine/selfplay-step'
import { checkGameOver, toClientView } from '../../src/engine/game-state'
import { takePlayTrace } from '../../src/engine/local-ai'

const stepsArg = process.argv.find((arg) => arg.startsWith('--steps='))
const maxSteps = stepsArg ? Number(stepsArg.slice('--steps='.length)) : 60
const seedArg = process.argv.find((arg) => arg.startsWith('--seed='))
const seed = seedArg ? Number(seedArg.slice('--seed='.length)) : 1000

if (!Number.isInteger(maxSteps) || maxSteps <= 0) {
    console.error('--steps 需为正整数')
    process.exit(2)
}

function percentile(sorted: number[], q: number): number {
    if (sorted.length === 0) return 0
    const at = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))
    return sorted[at]
}

const state: GameState = createLocalMatch(Faction.WARM, seed, false, 'brawl')
const stepMs: number[] = []
const searchMs: number[] = []
const viewMs: number[] = []
let steps = 0
let beats = 0
let lastLog = state.log.length
const startedAt = performance.now()

for (let i = 0; i < maxSteps; i++) {
    if (state.phase === GamePhase.PLAYING && checkGameOver(state).over) break
    if (state.phase === GamePhase.GAME_OVER) break

    const t0 = performance.now()
    const step = runSelfPlayStep(state, { withPrior: false })
    const dt = performance.now() - t0

    const trace = takePlayTrace()
    if (trace?.search) searchMs.push(trace.search.elapsedMs)

    const v0 = performance.now()
    toClientView(state, 'human')
    viewMs.push(performance.now() - v0)

    if (state.log.length > lastLog) {
        beats++
        lastLog = state.log.length
    }
    if (step.outcome === 'stuck') break
    stepMs.push(dt)
    steps++
}

const wallMs = performance.now() - startedAt
const sorted = [...stepMs].sort((a, b) => a - b)
const slow = sorted.filter((ms) => ms > 100)
const sortedSearch = [...searchMs].sort((a, b) => a - b)
const sortedView = [...viewMs].sort((a, b) => a - b)
const over = (ms: number): number => stepMs.filter((d) => d > ms).length
const sum = stepMs.reduce((a, b) => a + b, 0)
const searchSum = searchMs.reduce((a, b) => a + b, 0)

const report = {
    seed,
    steps,
    beats,
    wallMs: Math.round(wallMs),
    engineMs: Math.round(sum),
    engineShare: wallMs > 0 ? Math.round((sum / wallMs) * 100) : 0,
    decisionP50: Math.round(percentile(sorted, 0.5)),
    decisionP90: Math.round(percentile(sorted, 0.9)),
    decisionP95: Math.round(percentile(sorted, 0.95)),
    decisionMax: Math.round(sorted.length > 0 ? sorted[sorted.length - 1] : 0),
    /** 只看"会让人感觉卡"的那部分步（>100ms）的中位数：全步 p50 会被大量规则步稀释 */
    slowSteps: slow.length,
    slowP50: Math.round(percentile(slow, 0.5)),
    slowMax: Math.round(slow.length > 0 ? slow[slow.length - 1] : 0),
    blocked16: over(16),
    blocked100: over(100),
    blocked500: over(500),
    blocked1000: over(1000),
    blocked3000: over(3000),
    searches: searchMs.length,
    searchMs: Math.round(searchSum),
    searchP50: Math.round(percentile(sortedSearch, 0.5)),
    searchMax: Math.round(sortedSearch.length > 0 ? sortedSearch[sortedSearch.length - 1] : 0),
    viewP50Ms: Math.round(percentile(sortedView, 0.5) * 100) / 100,
    stateBytes: JSON.stringify(state).length,
}

console.log(`\n[流畅度] seed=${report.seed} 步=${report.steps} 可见节拍=${report.beats} 墙钟=${(wallMs / 1000).toFixed(1)}s`)
console.log(`  同步占用：p50=${report.decisionP50}ms p90=${report.decisionP90}ms p95=${report.decisionP95}ms `
    + `max=${report.decisionMax}ms 合计=${(report.engineMs / 1000).toFixed(1)}s（占墙钟 ${report.engineShare}%）`)
console.log(`  超过 16ms：${report.blocked16} 步  超 100ms：${report.blocked100}  `
    + `超 500ms：${report.blocked500}  超 1s：${report.blocked1000}  超 3s：${report.blocked3000}`)
console.log(`  慢步（>100ms）${report.slowSteps} 步：p50=${report.slowP50}ms max=${report.slowMax}ms`)
console.log(`  搜索：${report.searches} 次 合计=${(report.searchMs / 1000).toFixed(1)}s `
    + `p50=${report.searchP50}ms max=${report.searchMax}ms`)
console.log(`  视图：toClientView p50=${report.viewP50Ms}ms  局面体积=${(report.stateBytes / 1024).toFixed(0)}KB`)

if (report.searches === 0) {
    console.error('本批次没有进入任何宏动作搜索：度量口径失效（搜索被关掉或种子不合适），不作为基准')
    process.exit(1)
}

console.log(`SMOOTH ${JSON.stringify(report)}`)
