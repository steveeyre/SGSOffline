/**
 * 教师（特权信息）逐决策轨迹采集。
 *
 * 打开 `teacher_vision` 后搜索世界不再确定化（牌堆顺序与敌方暗牌保持真实），
 * 每一条出牌决策的 `PlayTrace.search.details` 就是老师对每个候选的 Q。
 * 这里按种子逐局跑自对弈，把老师决策行写成 jsonl，供后续离线蒸馏（先价值标注、再策略蒸馏）。
 *
 * 用法（在 client/ 下）：
 *   node scripts/run-engine-checks.mjs checks/engine/_teacher-trace.ts --from=4000 --count=2 --out=.batch/teacher-4000
 *   npm run teacher:trace -- --from=4000 --count=2
 *
 * 注意：教师档必须开完整搜索（不能加 --fast），单局耗时与 selfplay:review 同量级，
 * 样本量小、时间长；默认只跑 2 局。
 *
 * 产物：
 *   <out>/traces/seed-<seed>.jsonl   每条可比较出牌决策一行（TeacherDecision）+ 末尾 result 行
 *   <out>/summary.txt
 */
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { Faction } from 'sgsoffline-shared'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { loadPatchBank } from '../../src/engine/ai-variant'
import {
    summarizeTeacherDecisions, teacherDecisionOf, type TeacherDecision,
} from '../../src/engine/ai-teacher'
import type { GeneralPoolVersion } from '../../src/engine/generals'

const POOLS: GeneralPoolVersion[] = ['classic2013', 'balance', 'balance_ext', 'brawl']

function readArg(name: string, fallback: string): string {
    const argv = process.argv.slice(2)
    const eq = argv.find((token) => token.startsWith(`--${name}=`))
    if (eq) return eq.slice(name.length + 3)
    const at = argv.indexOf(`--${name}`)
    const next = at >= 0 ? argv[at + 1] : undefined
    return next && !next.startsWith('--') ? next : fallback
}

const from = Number(readArg('from', '0'))
const count = Number(readArg('count', '2'))
const maxSteps = Number(readArg('max-steps', '60000'))
const pool = readArg('pool', 'brawl') as GeneralPoolVersion
const side = readArg('side', 'both')
const outDir = resolve(process.cwd(), readArg('out', join('.batch', `teacher-${from}-${from + Math.max(0, count) - 1}`)))

if (!Number.isInteger(from) || from < 0 || !Number.isInteger(count) || count <= 0) {
    console.error('--from 需为非负整数、--count 需为正整数')
    process.exit(2)
}
if (!POOLS.includes(pool)) {
    console.error(`未知武将池：${pool}（可选：${POOLS.join(' / ')}）`)
    process.exit(2)
}
if (side !== 'both' && side !== 'warm' && side !== 'cool') {
    console.error('--side 只能是 both / warm / cool')
    process.exit(2)
}

const vision = (on: boolean) => (on ? { id: 'teacher-vision', rules: [], experiments: { teacher_vision: true } } : null)
const patchErrors = loadPatchBank({
    warm: vision(side !== 'cool'),
    cool: vision(side !== 'warm'),
})
if (patchErrors.length > 0) {
    console.error('教师补丁校验失败：')
    for (const error of patchErrors) console.error(`  - ${error}`)
    process.exit(2)
}

const traceDir = join(outDir, 'traces')
mkdirSync(traceDir, { recursive: true })

let finished = 0
let failed = 0
let playDecisions = 0
let unlabeled = 0
const all: TeacherDecision[] = []
const seeds: number[] = []

for (let offset = 0; offset < count; offset++) {
    const seed = from + offset
    seeds.push(seed)
    const rows: TeacherDecision[] = []
    let perSeedSkipped = 0
    const result = runSelfPlayGame(seed, Faction.WARM, {
        maxSteps,
        poolVersion: pool,
        onDecision: (trace) => {
            if (!trace.play) return
            playDecisions++
            const row = teacherDecisionOf(trace)
            if (!row) {
                perSeedSkipped++
                return
            }
            rows.push(row)
        },
    })
    const ok = result.ok === true
    if (ok) finished++
    else failed++
    all.push(...rows)
    unlabeled += perSeedSkipped
    const path = join(traceDir, `seed-${seed}.jsonl`)
    const lines = rows.map((row) => JSON.stringify(row))
    lines.push(JSON.stringify({
        kind: 'result',
        seed,
        winner: result.winner ?? null,
        ok,
        steps: result.steps,
    }))
    writeFileSync(path, `${lines.join('\n')}\n`, 'utf8')
    console.log(`seed ${seed}: ${ok ? 'ok' : 'stuck'} steps=${result.steps} 老师决策 ${rows.length}（无搜索/不足两候选跳过 ${perSeedSkipped}）`)
}

const summary = summarizeTeacherDecisions(all)
const lines = [
    '教师轨迹采集（teacher_vision：跳过确定化，牌堆与敌方暗牌可见）',
    `  种子：${seeds[0]}..${seeds[seeds.length - 1]}（${count}）· 池 ${pool} · 视角 ${side}`,
    `  完成 ${finished} / 失败 ${failed}`,
    `  出牌决策 ${playDecisions}，老师决策行 ${all.length}（跳过 ${unlabeled}）`,
    `  可比较（有分差）${summary.comparable}，可产标签（分差 ≥ 门槛）${summary.labeled}，平均分差 ${summary.meanMargin}`,
    `  老师第一名 = 实际执行：${summary.teacherIsChosen} / ${summary.comparable}`,
    `  轨迹目录：${traceDir}`,
]
const text = `${lines.join('\n')}\n`
console.log(`\n${text}`)
writeFileSync(join(outDir, 'summary.txt'), text, 'utf8')