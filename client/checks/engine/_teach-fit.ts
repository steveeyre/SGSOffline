/**
 * 从导出的对局日志里拟合示教表（命令行复算）。
 *
 * 用法：
 *   npm run teach:fit -- --logs=<导出的 matchlogs.json> [--out=.batch/teach-table.json] [--top=20]
 *
 * 输入就是大厅「导出对局日志」下载的那份 JSON（数组，或 { records: [...] }）。
 * 只有「人类方、出牌阶段、有候选与选中项」的决策会进入拟合；旧版日志没有这层记录，
 * 会被单列为「玩家出牌 0」并在输出里说明——这是记录侧改造之前的历史数据，不能事后补出候选。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fitTeachTable, teachCellCount, teachRows, type TeachTable } from '../../src/engine/ai-teach'
import { teachSamplesFromLogs } from '../../src/engine/teach-store'
import type { MatchLogRecord } from '../../src/engine/match-log'

function arg(name: string, fallback?: string): string | undefined {
    const prefix = `--${name}=`
    const hit = process.argv.find((token) => token.startsWith(prefix))
    if (hit) return hit.slice(prefix.length)
    const bare = process.argv.indexOf(`--${name}`)
    if (bare >= 0 && process.argv[bare + 1] && !process.argv[bare + 1].startsWith('--')) {
        return process.argv[bare + 1]
    }
    return fallback
}

const logsPath = arg('logs')
if (!logsPath) {
    console.error('缺少 --logs=<对局日志 JSON>')
    process.exit(2)
}
const inputPath = resolve(process.cwd(), logsPath)
if (!existsSync(inputPath)) {
    console.error(`找不到日志文件：${inputPath}`)
    process.exit(2)
}
const outPath = resolve(process.cwd(), arg('out') ?? '.batch/teach-table.json')
const top = Number(arg('top') ?? 20)

interface LogFile {
    records?: MatchLogRecord[]
}

let parsed: MatchLogRecord[] | LogFile
try {
    parsed = JSON.parse(readFileSync(inputPath, 'utf8'))
} catch (error) {
    console.error(`日志不是合法 JSON：${(error as Error).message}`)
    process.exit(2)
}
const records: MatchLogRecord[] = Array.isArray(parsed) ? parsed : (parsed.records ?? [])
if (records.length === 0) {
    console.error('日志里没有任何对局记录')
    process.exit(1)
}

let playDecisions = 0
let humanPlayDecisions = 0
for (const record of records) {
    for (const decision of record.decisions ?? []) {
        if (decision.kind !== 'play') continue
        playDecisions++
        if (decision.source === 'human' && decision.side === 'human') humanPlayDecisions++
    }
}

const samples = teachSamplesFromLogs(records)
const usable = samples.filter((sample) => sample.chosen
    && new Set(sample.keys).size >= 2
    && sample.keys.includes(sample.chosen))
const unmatched = samples.length - usable.length
const table = fitTeachTable(samples)
const rows = teachRows(table)

mkdirSync(dirname(outPath), { recursive: true })
writeFileSync(outPath, JSON.stringify(table, null, 2), 'utf8')

console.log('示教拟合')
console.log(`  日志：${records.length} 局，出牌决策 ${playDecisions}，其中玩家出牌 ${humanPlayDecisions}`)
console.log(`  可比较样本：${usable.length}（参与拟合 ${table.samples}）`)
console.log(`  未匹配样本：${unmatched}（转化出牌或候选键未登记，不计入）`)
console.log(`  补分格：${teachCellCount(table)}（武将 ${Object.keys(table.generals).length} 名 + 全局兜底）`)
if (humanPlayDecisions === 0) {
    console.log('  说明：这份日志里没有「玩家出牌决策」记录（旧版日志只存操作，不存候选与选中项）。')
    console.log('        升级后打的局会写入 source=human 的出牌决策，下一局结束自动重建示教表。')
}

if (rows.length > 0) {
    console.log(`\n  修正最大的 ${Math.min(top, rows.length)} 格（delta = 规则分补分，正=更该打）`)
    for (const row of rows.slice(0, top)) {
        const sign = row.delta > 0 ? '+' : ''
        console.log(`   ${row.generalId.padEnd(22)} ${row.bucket.padEnd(18)} ${row.key.padEnd(16)} `
            + `${sign}${row.delta}  n=${row.n}  选择率 ${(row.rate * 100).toFixed(0)}% / 预期 ${(row.expected * 100).toFixed(0)}%`)
    }
}

console.log(`\n  输出：${outPath}`)
console.log('  提示：A/B 时用 SGSOFFLINE_TEACH_TABLE 指向该文件，并给对照组套 teach_values=false 的控制补丁。')

function summaryTable(value: TeachTable): void {
    // 只打印各武将的格子数，便于判断样本是否集中在同一名武将
    for (const [generalId, buckets] of Object.entries(value.generals)) {
        const cells = Object.values(buckets).reduce((sum, entry) => sum + Object.keys(entry).length, 0)
        console.log(`   ${generalId}: ${cells}`)
    }
}
if (rows.length > 0) {
    console.log('\n  按武将分布：')
    summaryTable(table)
}
