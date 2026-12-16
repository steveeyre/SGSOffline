/**
 * 冻结陪练的「绝对基准」入口。
 *
 * 这个文件会被 `scripts/freeze-opponent.mjs` 一起复制进 `.batch/opponents/<版本>/`，
 * 复制之后它里面的 `../../src/engine/*` 指向的是**那一份冻结快照**，不是当前代码。
 * 于是同一个入口可以在任何版本上跑：种子固定，产出必须逐字相同。
 *
 * 为什么需要它：竞技场是自己打自己，双方同一套代码，胜率永远是 50%，
 * 只能回答"这次改动相对上次是好是坏"，回答不了"现在到底有多强"。
 * 有了冻结快照 + 固定种子，就有了一把不会跟着代码漂移的尺子：
 *   - 在冻结版上跑一遍，结果存成 `baseline.jsonl`（版本指纹 + 每局结局 + 动作哈希）；
 *   - 以后每批改动都可以在**同一批种子**上重跑当前版，和这份文件逐项对照。
 *
 * 注意：它跑的是"快照自己打自己"，不是"快照 vs 当前版"。
 * 真正对打需要让两套引擎在同一个状态机上互相承认对方的动作（新版本会加新技能，
 * 旧引擎不认识那些动作），那要一条跨进程决策桥，还没做。
 *
 * 用法（在 client 根目录）：
 *   node scripts/run-engine-checks.mjs .batch/opponents/<版本>/checks/opponent/_baseline.ts
 * 参数：SGS_BASELINE_GAMES（默认 10）、SGS_BASELINE_SEED（默认 7000）
 */
import { createHash } from 'node:crypto'
import { Faction } from 'sgsoffline-shared'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { BRAWL_POOL_IDS } from '../../src/engine/generals'

const games = Number(process.env.SGS_BASELINE_GAMES ?? 10)
const startSeed = Number(process.env.SGS_BASELINE_SEED ?? 7000)

// 与竞技场 `--fast` 完全一致：关掉推演类搜索，只算规则分。
// 不是为了快，而是**可复现**：搜索路径里有采样，跨进程/跨版本的样本契约没法保证。
const FAST_OFF = {
    macro_pimc: false, play_rollout: false, value_prior: false,
    respond_rollout: false, negate_rollout: false,
} as any
const errors = loadPatchBank({
    warm: { id: 'frozen-warm', rules: [], experiments: FAST_OFF },
    cool: { id: 'frozen-cool', rules: [], experiments: FAST_OFF },
})
if (errors.length) {
    console.error('补丁校验失败：', errors)
    process.exit(2)
}

const rows: Array<Record<string, unknown>> = []
const hash = createHash('sha256')
let warm = 0
let cool = 0
let draws = 0
let steps = 0
let decisions = 0
for (let i = 0; i < games; i += 1) {
    const seed = startSeed + i
    const faction = i % 2 === 0 ? Faction.WARM : Faction.COOL
    const result: any = runSelfPlayGame(seed, faction, { maxSteps: 4000, onDecision: () => { decisions += 1 } })
    const winner = result?.winner ?? 'draw'
    if (winner === 'warm') warm += 1
    else if (winner === 'cool') cool += 1
    else draws += 1
    steps += result?.steps ?? 0
    const row = {
        seed,
        faction,
        winner,
        steps: result?.steps ?? 0,
        logLines: (result?.state?.log ?? []).length,
        // 局面日志逐条累加后的哈希：胜负步数一样、过程不一样的局也能分辨出来
        hash: createHash('sha256')
            .update((result?.state?.log ?? []).map((l: any) => String(l?.text ?? l)).join('\n'))
            .digest('hex').slice(0, 16),
    }
    hash.update(`${seed}:${winner}:${row.steps}:${row.hash}\n`)
    rows.push(row)
}

const summary = {
    games,
    startSeed,
    warm,
    cool,
    draws,
    avgSteps: Math.round(steps / games),
    decisions,
    // 快照的"长相"：两份快照武将池对不上时，对打出来的胜率没法解释
    brawlPool: BRAWL_POOL_IDS.length,
    fingerprint: hash.digest('hex').slice(0, 16),
}
console.log(JSON.stringify({ summary, rows }, null, 2))