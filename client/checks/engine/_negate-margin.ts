/**
 * 无懈决策的「翻转余量」探针（P5 模型层的前置测量）。
 *
 * 问题：P5 想靠「把静态乘子换成逐轮更新的分布」把无懈/斩杀判定的翻转点前移。
 * 但这条路只在**决策确实落在门槛附近**时才有意义：若所有无懈窗口的取值都离
 * `NEGATE_THRESHOLD` 很远，那么改模型、改概率都推不动任何一次选择——与 P3/P6 的
 * 「入口本身很窄」是同一类天花板。F-382 的 30→45 扫描分叉率只有 2.5% 就是这个信号，
 * 这里把它量成「余量分布」，而不是靠一次补丁的胜率去反推。
 *
 * 口径：
 *   - 只统计 `window === 'negate'` 的响应决策（无懈窗口：当前动作 vs 放弃）；
 *   - 余量 = `negateValue - NEGATE_THRESHOLD`，负数表示规则层本就不会打；
 *   - `|余量| ≤ band` 的占比就是「模型改动最多能改动的决策比例」上界。
 *
 * 用法：
 *   node scripts/run-engine-checks.mjs checks/engine/_negate-margin.ts --games=100 --band=10
 */
import { Faction } from 'sgsoffline-shared'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { NEGATE_THRESHOLD } from '../../src/engine/ai-policy'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { writeFileSync } from 'node:fs'

function arg(name: string, fallback?: string): string | undefined {
    const prefix = `--${name}=`
    const hit = process.argv.find((token) => token.startsWith(prefix))
    if (hit) return hit.slice(prefix.length)
    return fallback
}

// 与 _general-probe 同一套快档开关：不关搜索的话单局要分钟级，40 局跑不完。
const experiments = {
    macro_pimc: false, play_rollout: false, value_prior: false,
    respond_rollout: false, negate_rollout: false,
    // `--experiments=negate_posterior` 用来比对「模型改动后余量带内的取值有没有真的移动」
    ...Object.fromEntries((arg('experiments') ?? '').split(',')
        .map((name) => name.trim()).filter(Boolean).map((name) => [name, true])),
}
const patchErrors = loadPatchBank({
    warm: { id: 'negate-margin', rules: [], experiments },
    cool: { id: 'negate-margin', rules: [], experiments },
})
if (patchErrors.length > 0) {
    console.error('快档补丁校验失败：', patchErrors.join('; '))
    process.exit(2)
}

const GAMES = Math.max(1, Number(arg('games', '50')) || 50)
const BAND = Math.max(1, Number(arg('band', '10')) || 10)
const START = Number(arg('start-seed', '8000')) || 8000

const values: number[] = []
const records: Array<{ seed: number; step: number; value: number; chosen: string }> = []
let negated = 0
let windows = 0
let stuck = 0

for (let i = 0; i < GAMES; i++) {
    const seed = START + i
    const result = runSelfPlayGame(seed, i % 2 === 0 ? Faction.WARM : Faction.COOL, {
        maxSteps: 8000,
        poolVersion: 'brawl',
        onDecision: (decision) => {
            const respond = decision.respond
            if (!respond || respond.pendingType !== 'negate') return
            // 取值挂在 meta.negateValue（顶层 negateValue 字段只给部分旧窗口用）
            const value = (respond.meta?.negateValue ?? respond.negateValue) as number | undefined
            if (typeof value !== 'number') return
            windows++
            values.push(value)
            records.push({ seed, step: decision.step, value, chosen: respond.chosen })
            if (respond.chosen.startsWith('negate:play')) negated++
        },
    })
    if (!result.ok) stuck++
}

values.sort((a, b) => a - b)
const pct = (q: number): number => values[Math.min(values.length - 1, Math.floor(values.length * q))] ?? 0
const mean = values.reduce((a, b) => a + b, 0) / Math.max(1, values.length)
const within = values.filter((v) => Math.abs(v - NEGATE_THRESHOLD) <= BAND).length
const below = values.filter((v) => v < NEGATE_THRESHOLD - BAND).length
const above = values.filter((v) => v > NEGATE_THRESHOLD + BAND).length

console.log(`局数 ${GAMES} 卡死 ${stuck} 无懈窗口 ${windows} 实际无懈 ${negated}`)
console.log(`门槛 NEGATE_THRESHOLD=${NEGATE_THRESHOLD} 取样 ${values.length}`)
if (values.length > 0) {
    console.log(`取值 mean=${mean.toFixed(1)} p10=${pct(0.1)} p50=${pct(0.5)} p90=${pct(0.9)}`)
    console.log(`余量带 ±${BAND}：${within} 个（${(within / values.length * 100).toFixed(1)}%）`
        + ` 明显不打 ${below}（${(below / values.length * 100).toFixed(1)}%）`
        + ` 明显打 ${above}（${(above / values.length * 100).toFixed(1)}%）`)
    console.log(`结论：模型改动对无懈决策的影响上限 = 余量带内占比 ${(within / values.length * 100).toFixed(1)}%`
        + (within / values.length < 0.05 ? '（<5%，按 F-383 纪律这一支直接丢掉）' : '（≥5%，值得上成对 A/B）'))
}

const jsonPath = arg('json')
if (jsonPath) {
    writeFileSync(jsonPath, JSON.stringify(records))
    console.log(`JSON 已写出：${jsonPath}`)
}
