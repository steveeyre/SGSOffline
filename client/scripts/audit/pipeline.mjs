#!/usr/bin/env node
/**
 * 规则式 PC 的复盘流水线。
 *
 *   run      批量自对弈产局（固定种子、决策点录制）
 *   screen   统计筛选 5%-10% 高嫌疑决策点并聚簇
 *   ab       旧 PC vs 新 PC 成对成座位自对弈，统计胜率与显著性
 *   adopt / observe / reject   按验证结论写入知识库
 *   report   汇总报告
 *
 * 原 review / apply 两个子命令（反事实重放 → 本地 Ollama 出规则假设 → 生成补丁）
 * 已于 2026-12-09 删除：那条链在干净 clone 上默认不可用，且假设生成已被
 * `selfplay:review` + `_mistakes.ts` 的确定性复盘取代（见 docs/archive/log/2026-12-08-git-history-audit.md §5.2）。
 */
import { cpus } from 'node:os'
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import {
    auditRoot, branchStamp, ensureDirs, patchesRoot,
    readJson, readJsonl, repoRoot, runEngineBatch, runsRoot, writeJson,
} from './engine.mjs'
import { screenRun, printScreening } from './screen.mjs'
import { fmtPct, pairedComparison, verdictOf } from './stats.mjs'
import {
    KB_FILES, loadBudget, loadRuleSites, patchCost, readKnowledge, readNegatives, readObservations,
    pushRecord,
} from './kb.mjs'

const COMMANDS = ['run', 'screen', 'ab', 'adopt', 'observe', 'reject', 'report', 'status']
// 与 batch-selfplay.mjs 同源。武将池名会一路透传到 getGeneralPool()，
// 而那里对未知值静默回落到经典池——不在这里拦住，`--pool luoshu` 这类
// 已废弃的池名会安静地跑成 2013 池，整批产局作废。
const POOLS = new Set(['classic2013', 'balance', 'balance_ext', 'brawl'])

function parseFlags(argv) {
    const flags = {}
    for (let i = 0; i < argv.length; i++) {
        const token = argv[i]
        if (!token.startsWith('--')) continue
        const key = token.slice(2)
        const next = argv[i + 1]
        if (next === undefined || next.startsWith('--')) flags[key] = true
        else {
            flags[key] = next
            i++
        }
    }
    return flags
}

function num(value, fallback) {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : fallback
}

function fail(message) {
    console.error(`错误：${message}`)
    process.exit(2)
}

function resolveRunDir(flags) {
    const name = flags.run
    if (!name) fail('需要 --run <runId|目录>')
    const direct = resolve(name)
    if (name.includes('/') || name.includes('\\')) return direct
    return join(runsRoot, name)
}

function latestDirWith(root, marker) {
    const candidates = readdirSync(root, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => join(root, entry.name))
        .filter((dir) => existsSync(join(dir, marker)))
    if (!candidates.length) return null
    return candidates.sort((a, b) => (a < b ? -1 : 1)).at(-1)
}

function sanitize(value) {
    return String(value).replace(/[^a-zA-Z0-9_.-]/g, '-').slice(0, 80)
}

async function commandRun(flags) {
    const games = num(flags.games, 200)
    const workers = Math.max(1, num(flags.workers, Math.min(4, cpus().length)))
    const startSeed = num(flags.seed, 1000)
    const runId = typeof flags.run === 'string' ? flags.run : `run-${branchStamp()}`
    const runDir = join(runsRoot, runId)
    const seeds = Array.from({ length: games }, (_, index) => startSeed + index)
    const spec = {
        runId,
        mode: 'selfplay',
        faction: 'alternate',
        record: true,
        playStride: num(flags.stride, 8),
        maxDecisionsPerGame: num(flags['max-decisions'], 400),
        maxSteps: 60000,
        poolVersion: typeof flags.pool === 'string' ? flags.pool : 'brawl',
    }
    console.log(`产出 ${games} 局（种子 ${startSeed}..${startSeed + games - 1}，${workers} 进程）→ ${runDir}`)
    const summary = await runEngineBatch({ runDir, spec, seeds, workers, stage: 'run' })
    const meta = {
        runId,
        createdAt: new Date().toISOString(),
        runDir,
        config: { games, workers, startSeed, ...spec },
        seeds,
        summary,
    }
    writeJson(join(runDir, 'run.json'), meta)
    console.log(`\n完成：${summary.games} 局，暖方 ${summary.warmWins} / 冷方 ${summary.coolWins} / 无胜者 ${summary.draws}，卡死 ${summary.failures}`)
    if (summary.failures > Math.max(1, summary.games * 0.02)) {
        console.error('卡死比例超过 2%，先修引擎再复盘。')
        process.exitCode = 1
    }
}

async function commandScreen(flags) {
    const runDir = resolveRunDir(flags)
    const screening = screenRun(runDir, {
        ratio: num(flags.ratio, 0.07),
        maxSelect: num(flags.max, 20000),
        maxClusters: num(flags.clusters, 8),
        maxExamples: num(flags.examples, 6),
    })
    printScreening(screening)
    const actual = screening.population.decisions ? screening.population.selected / screening.population.decisions : 0
    if (actual < 0.05) {
        console.warn(`\n注意：实际只筛到 ${(actual * 100).toFixed(2)}%，低于目标 5%-10%。可调大 --ratio 或 --max（当前上限 ${num(flags.max, 20000)}）。`)
    }
    console.log(`\n已写入 ${join(runDir, 'screening.json')}`)
}


async function commandAb(flags) {
    let patch
    let label
    if (typeof flags.veto === 'string') {
        label = `veto-${sanitize(flags.veto)}`
        patch = {
            id: `${label}-${branchStamp()}`,
            note: `规则价值量化：停用 ${flags.veto}`,
            rules: [{ id: 'v1', type: 'veto', target: flags.veto }],
            meta: { kind: 'veto-control', triggerText: '恒真', currentBehavior: `使用 ${flags.veto}`, suggestedBehavior: '不使用', confidence: 'high', evidence: [] },
        }
    } else {
        if (typeof flags.patch !== 'string') fail('需要 --patch <patchId> 或 --veto <ruleId>')
        const path = join(patchesRoot, `${flags.patch}.json`)
        patch = readJson(path, null)
        if (!patch) fail(`找不到补丁 ${path}`)
        label = sanitize(flags.patch)
    }
    const games = num(flags.games, 500)
    const workers = Math.max(1, num(flags.workers, Math.min(4, cpus().length)))
    const startSeed = num(flags.seed, 1000)
    const seeds = Array.from({ length: games }, (_, index) => startSeed + index)
    const abId = typeof flags.run === 'string' ? flags.run : `ab-${label}-${branchStamp()}`
    const abDir = join(runsRoot, abId)

    // 处理组与对照组放在同一批座位里跑：每种子 4 局，但只启动一轮子进程
    const seats = [
        { label: 'treat', bank: { warm: patch, cool: null }, variantFaction: 'warm', side: 'treat', focus: 'warm' },
        { label: 'treat-swapped', bank: { warm: null, cool: patch }, variantFaction: 'cool', side: 'treat', focus: 'cool' },
        { label: 'control', bank: { warm: null, cool: null }, variantFaction: null, side: 'control', focus: 'warm' },
        { label: 'control-swapped', bank: { warm: null, cool: null }, variantFaction: null, side: 'control', focus: 'cool' },
    ]
    console.log(`A/B：${patch.id}　${games} 个种子 × ${seats.length} 座位（处理 + 对照同批，${workers} 进程）`)
    const summary = await runEngineBatch({
        runDir: abDir,
        spec: {
            runId: abId, mode: 'ab', patchId: patch.id,
            abSeats: seats.map(({ side, focus, ...rest }) => rest),
            maxSteps: 60000,
            poolVersion: typeof flags.pool === 'string' ? flags.pool : 'brawl',
        },
        seeds,
        workers,
        stage: 'ab',
    })

    const rows = readJsonl(join(abDir, 'ab-ab.jsonl'))
    if (!rows.length) fail('A/B 批次没有产出结果')
    const sideOf = new Map(seats.map((seat) => [seat.label, seat]))
    const treatBySeed = new Map()
    const controlBySeed = new Map()
    for (const row of rows) {
        const seat = sideOf.get(row.label)
        if (!seat) continue
        const won = row.winner === seat.focus ? 1 : 0
        const bag = seat.side === 'treat' ? treatBySeed : controlBySeed
        bag.set(row.seed, (bag.get(row.seed) ?? 0) + won)
    }
    const comparison = pairedComparison(treatBySeed, controlBySeed)
    const sumStats = (bag) => Object.values(bag ?? {}).reduce((sum, value) => sum + value, 0)
    const totalFires = sumStats(summary.variantStats?.rules) + sumStats(summary.variantStats?.thresholds)
    const verdict = totalFires === 0 ? 'inconclusive' : verdictOf(comparison)
    const failures = summary.failures
    const draws = summary.draws
    const report = {
        abId,
        patchId: patch.id,
        patch,
        createdAt: new Date().toISOString(),
        config: { games, seeds: seeds.length, startSeed, workers, seats: seats.map((seat) => seat.label) },
        comparison,
        variantStats: summary.variantStats ?? { rules: {}, thresholds: {} },
        fires: totalFires,
        failures,
        draws,
        verdict,
        minGain: 0.02,
        alpha: 0.05,
    }
    writeJson(join(abDir, 'ab-report.json'), report)

    console.log('\n结果')
    console.log(`  处理方胜率 ${fmtPct(comparison.treatRate)}（${comparison.treatWins}/${comparison.games}）`)
    console.log(`  对照方胜率 ${fmtPct(comparison.ctrlRate)}（${comparison.ctrlWins}/${comparison.games}）`)
    console.log(`  差值 ${comparison.diff >= 0 ? '+' : ''}${(comparison.diff * 100).toFixed(2)}%　95% CI [${(comparison.ci[0] * 100).toFixed(2)}%, ${(comparison.ci[1] * 100).toFixed(2)}%]`)
    console.log(`  McNemar 失配 b/c = ${comparison.discordant.b}/${comparison.discordant.c}　p = ${comparison.pValue.toFixed(4)}`)
    console.log(`  卡死 ${failures}，无胜者 ${draws}`)
    console.log(`  补丁生效次数 ${totalFires}${totalFires === 0 ? '（补丁一次都没命中，A/B 无诊断意义）' : ''}`)
    console.log(`  结论：${verdict}`)
    console.log(`\n报告：${join(abDir, 'ab-report.json')}`)
    if (totalFires === 0) {
        console.error('补丁从未生效：谓词在该批次里没有命中，或改动没有影响排序。')
    }
    if (failures > Math.max(1, comparison.games * 0.02)) {
        console.error('卡死比例过高，结论不可用。')
        process.exitCode = 1
    }
}

function latestAbReport() {
    const dir = latestDirWith(runsRoot, 'ab-report.json')
    if (!dir) return null
    return { dir, report: readJson(join(dir, 'ab-report.json'), null) }
}

async function commandKb(action, flags) {
    let report
    if (typeof flags.report === 'string') {
        const dir = resolve(flags.report)
        report = readJson(join(dir, 'ab-report.json'), null)
        if (!report) fail(`找不到 ${join(dir, 'ab-report.json')}`)
    } else {
        const found = latestAbReport()
        if (!found) fail('还没有 A/B 报告，先跑 ab')
        report = found.report
    }
    const sites = loadRuleSites()
    // 判定按当前策略重算，避免旧报告里的结论与规则变化脱节
    const verdict = report.fires === 0 ? 'inconclusive' : verdictOf(report.comparison)
    const record = {
        patchId: report.patchId,
        abId: report.abId,
        verdict,
        diff: report.comparison.diff,
        ci: report.comparison.ci,
        pValue: report.comparison.pValue,
        seeds: report.comparison.seeds,
        games: report.comparison.games,
        fires: report.fires ?? null,
        at: new Date().toISOString(),
        note: report.patch.note ?? null,
        patch: report.patch,
    }
    if (action === 'adopt') {
        if (verdict === 'inconclusive' && !flags.force) {
            console.error('补丁在该批次里一次都没生效，不能采纳。先确认谓词是否命中，或扩大 --games。')
            process.exitCode = 2
            return
        }
        if (verdict !== 'adopt' && !flags.force) {
            console.error(`报告结论是 ${verdict}，不满足采纳条件（Δ≥2% 且 p<0.05 且 CI 不含 0）。加 --force 可强制采纳。`)
            process.exitCode = 2
            return
        }
        pushRecord(KB_FILES.KNOWLEDGE, record)
        const budget = loadBudget(sites)
        const cost = patchCost(report.patch, sites)
        if (cost.added > 0) {
            budget.adoptedNewRules += cost.added
            budget.updatedAt = new Date().toISOString()
            writeJson(KB_FILES.BUDGET, budget)
        }
        console.log(`已采纳 ${report.patchId}（Δ=${fmtPct(report.comparison.diff)}，p=${report.comparison.pValue}）`)
        console.log('源码落地：把 patches/' + report.patchId + '.ts 里的片段按锚点写进 local-ai.ts，再跑 npm run check && npm run check:audit。')
    } else if (action === 'observe') {
        if (verdict === 'inconclusive' && !flags.force) {
            console.error('处理组与对照组逐局结果完全相同，没有可观察的差异；加大 --games 或调整补丁后再试。')
            process.exitCode = 2
            return
        }
        pushRecord(KB_FILES.OBSERVATIONS, record)
        console.log(`已加入观察列表 ${report.patchId}（Δ=${fmtPct(report.comparison.diff)}，p=${report.comparison.pValue}）`)
    } else {
        if (verdict !== 'reject' && !flags.force) {
            console.error(`报告结论是 ${verdict}，不是显著负收益，不能当反例入库。加 --force 可强制记录。`)
            process.exitCode = 2
            return
        }
        pushRecord(KB_FILES.NEGATIVES, { ...record, reason: '显著负收益或已回滚' })
        console.log(`已记入负样本 ${report.patchId}，下一轮提示词会自动排除同类假设。`)
    }
}

async function commandReport(flags) {
    const runDir = resolveRunDir(flags)
    const screening = readJson(join(runDir, 'screening.json'), null)
    if (!screening) fail('还没有 screening.json，先跑 screen')
    const runMeta = readJson(join(runDir, 'run.json'), {})
    const negatives = readNegatives()
    const cell = (text) => String(text).replaceAll('|', '\\|')
    const knowledge = readKnowledge()
    const observations = readObservations()
    const lines = [
        `# 复盘报告 ${runMeta.runId ?? ''}`,
        '',
        `- 对局数：${runMeta.summary?.games ?? screening.population.games}`,
        `- 决策点：${screening.population.decisions}，筛选：${screening.population.selected}（${(screening.population.ratio * 100).toFixed(2)}%）`,
        `- 全局败率：${(screening.globalLossRate * 100).toFixed(1)}%`,
        `- 已采纳补丁：${knowledge.adopted.length}　观察中：${observations.items.length}　负样本：${negatives.items.length}`,
        '',
        '## 规则价值可疑度',
        '',
        '| 规则 | 样本 | 败率 | 与全局差 |',
        '| --- | --- | --- | --- |',
        ...screening.ruleStats.slice(0, 15).map((stat) =>
            `| ${cell(stat.ruleId)} | ${stat.n} | ${(stat.lossRate * 100).toFixed(1)}% | ${(stat.delta * 100).toFixed(1)}% |`),
        '',
        '## 高嫌疑错手簇',
        '',
        '| 簇 | 规模 | 败率 | 首选备选 |',
        '| --- | --- | --- | --- |',
        ...screening.clusters.map((cluster) => {
            const alt = cluster.alternatives?.[0]
            return `| ${cell(`${cluster.kind}/${cluster.ruleId}@${cluster.bucket}`)} | ${cluster.size} | ${(cluster.lossShare * 100).toFixed(0)}% | ${alt ? alt.ruleId : '-'} |`
        }),
    ]
    const evidence = readJson(join(runDir, 'evidence.json'), null)
    if (evidence) {
        lines.push('', '## 反事实证据', '', '| 簇 | 改选 | Δ | p | 翻转 |', '| --- | --- | --- | --- | --- |')
        for (const cluster of evidence.clusters) {
            const item = cluster.evidence
            if (!item?.supported) continue
            lines.push(`| ${cell(cluster.key)} | ${item.alternative} | ${(item.delta * 100).toFixed(1)}% | ${item.pValue} | ${item.flips}/${item.seeds} |`)
        }
        for (const cluster of evidence.clusters) {
            const item = cluster.evidence
            if (!item || item.supported) continue
            lines.push(`| ${cell(cluster.key)} | - | 无可用备选：${item.reason} | - | - |`)
        }
    }
    lines.push('', '## 知识库', '')
    for (const item of knowledge.adopted.slice(-8)) {
        lines.push(`- 采纳 ${item.patchId}：Δ=${(item.diff * 100).toFixed(2)}%，p=${item.pValue}，种子 ${item.seeds}`)
    }
    for (const item of observations.items.slice(-8)) {
        lines.push(`- 观察 ${item.patchId}：Δ=${(item.diff * 100).toFixed(2)}%，p=${item.pValue}`)
    }
    for (const item of negatives.items.slice(-8)) {
        lines.push(`- 负样本 ${item.patchId}：Δ=${(item.diff * 100).toFixed(2)}%，p=${item.pValue}`)
    }
    const text = lines.join('\n')
    writeFileSync(join(runDir, 'REPORT.md'), `${text}\n`)
    console.log(text)
    console.log(`\n已写入 ${join(runDir, 'REPORT.md')}`)
}

function commandStatus() {
    const sites = loadRuleSites()
    const budget = loadBudget(sites)
    const knowledge = readKnowledge()
    const observations = readObservations()
    const negatives = readNegatives()
    console.log(`仓库：${repoRoot}`)
    console.log(`数据：${auditRoot}`)
    console.log(`规则锚点：${sites.ruleCount} 条 offer 规则 + ${Object.keys(sites.synthetic).length} 个钩子（${sites.generatedAt}）`)
    console.log(`规则预算：基线 ${budget.baselineRules}，上限 ${budget.cap}，已新增 ${budget.adoptedNewRules}`)
    console.log(`已采纳 ${knowledge.adopted.length}，观察中 ${observations.items.length}，负样本 ${negatives.items.length}`)
    const runs = readdirSync(runsRoot, { withFileTypes: true }).filter((entry) => entry.isDirectory()).length
    console.log(`运行目录：${runs} 个（${runsRoot}）`)
}

function help() {
    console.log(`用法：node scripts/audit/pipeline.mjs <命令> [参数]

  run       --games 200 --workers 4 [--seed 1000] [--stride 8] [--pool brawl|classic2013|balance|balance_ext（默认 brawl）] [--run <id>]
  screen    --run <id> [--ratio 0.07] [--max 20000] [--clusters 8]
  ab        --patch <patchId> | --veto <ruleId> [--games 500] [--workers 4] [--seed 1000]
  adopt     [--report <abDir>] [--force]
  observe   [--report <abDir>]
  reject    [--report <abDir>]
  report    --run <id>
  status

批处理说明：A/B 的处理组与对照组合并到同一批座位里跑完（每种子 4 座位），
胜负按种子成对比较，避免分两批跑引入的时间噪声。

典型流程：
  node scripts/audit/pipeline.mjs run --games 200 --workers 4
  node scripts/audit/pipeline.mjs screen --run <id> --ratio 0.07
  node scripts/audit/pipeline.mjs ab --patch <patchId> --games 500
  node scripts/audit/pipeline.mjs adopt
  node scripts/audit/pipeline.mjs report --run <id>`)
}

async function main() {
    const [command, ...rest] = process.argv.slice(2)
    const flags = parseFlags(rest)
    if (typeof flags.pool === 'string' && !POOLS.has(flags.pool)) {
        fail(`未知武将池 ${flags.pool}（可选：${[...POOLS].join(' / ')}）`)
    }
    if (!command || command === 'help' || command === '--help') {
        help()
        return
    }
    if (!COMMANDS.includes(command)) fail(`未知命令 ${command}`)
    ensureDirs()
    if (command === 'status') return commandStatus()
    if (command === 'run') return commandRun(flags)
    if (command === 'screen') return commandScreen(flags)
    if (command === 'ab') return commandAb(flags)
    if (command === 'adopt' || command === 'observe' || command === 'reject') return commandKb(command, flags)
    if (command === 'report') return commandReport(flags)
}

main().catch((error) => {
    console.error(error.stack ?? error.message)
    process.exit(1)
})
