/**
 * 规则对账审计：不开对局，批量跑快档自对弈，用 `rule-reconciler.ts` 对账「技能文本里的硬条款」。
 *
 * 对账四类（计数来自 noteSkillUsed 真正发动钩子，作用域取实时状态；宁少勿误报）：
 *   1. 限次：文本写「每回合 / 每轮 / 每阶段（出牌阶段）限 N 次」，同一作用域内发动次数 > N；
 *   2. 限定技：整局游戏发动 > 1 次；
 *   3. 阶段时机：语义解析技能描述里的阶段约束（A 类阶段开头/条件句/阶段内触发、B 类 ①② 多段逐段并集、
 *      阶段边界紧邻，非阶段替代项与无约束段跳过），实际发动时 state.turnPhase 应在允许集合内；
 *   4. 摸牌数值：文本写死「摸N张牌」，日志里该技能同句却写摸了 M 张（M≠N，且有静态口径保护）。
 *
 * 用法：
 *   npm run audit:rules -- --from=2200 --count=40
 *   npm run audit:rules -- --seeds=2218,2219 --verbose
 *   npm run audit:rules -- --from=2200 --count=200 --full     # 开搜索（慢），默认快档
 *
 * 产物（默认 `.batch/rule-audit-<时间戳>/`）：summary.txt / violations.jsonl
 * 退出码：0 = 没有违例；1 = 有违例（或游戏异常）；2 = 参数错误。
 *
 * 和 `SGS_INVARIANT_MONITOR=1 npm run selfplay:bug` 的关系：同一个对账器也挂在
 * `assertStateInvariants` 里，那边遇到第一条违例就抛错并由 failing.jsonl 记录；
 * 这里不抛错、跑完整局收集全部疑点，适合日常「盘查」。
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { Faction } from 'sgsoffline-shared'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { checkRuleReconcile } from '../../src/engine/rule-reconciler'
import { addSkillUseListener } from '../../src/engine/combat-stats'
import { BRAWL_POOL_IDS, GENERALS } from '../../src/engine/generals'
import type { GeneralPoolVersion } from '../../src/engine/generals'

function readArg(name: string): string | undefined {
    const argv = process.argv.slice(2)
    const eq = argv.find((x) => x.startsWith(`--${name}=`))
    if (eq) return eq.slice(name.length + 3)
    const at = argv.indexOf(`--${name}`)
    if (at >= 0 && argv[at + 1] !== undefined && !argv[at + 1].startsWith('--')) return argv[at + 1]
    return undefined
}
const hasFlag = (name: string): boolean => process.argv.includes(`--${name}`)

if (hasFlag('help')) {
    console.log([
        '规则对账审计（限次 / 限定技 / 阶段时机 / 摸牌数值）：',
        '  --from=N        起始种子（默认 2200）',
        '  --count=N       种子数（默认 20）',
        '  --seeds=a,b,c   指定种子列表，优先于 --from/--count',
        '  --max-steps=N   单局最大步数（默认 8000）',
        '  --pool=V        武将池（默认 brawl）',
        '  --full          开搜索（慢），默认快档',
        '  --out=DIR       产物目录（默认 .batch/rule-audit-<时间戳>）',
        '  --verbose       逐条打印违例',
        '  --coverage      追加「乱斗池技能发动/提及覆盖率」，列出自对弈中一次都没出现的技能（检测器 D 候选清单）',
        '  --no-write      不写产物目录',
    ].join('\n'))
    process.exit(0)
}

const POOLS: GeneralPoolVersion[] = ['classic2013', 'balance', 'balance_ext', 'brawl']
const pool = (readArg('pool') ?? 'brawl') as GeneralPoolVersion
if (!POOLS.includes(pool)) {
    console.error(`未知武将池：${pool}（可选：${POOLS.join(' / ')}）`)
    process.exit(2)
}
const from = Number(readArg('from') ?? '2200')
const count = Number(readArg('count') ?? '20')
const seedsArg = readArg('seeds')
const seeds = seedsArg
    ? seedsArg.split(',').map((s) => Number(s.trim())).filter((n) => Number.isInteger(n) && n >= 0)
    : Array.from({ length: count }, (_, i) => from + i)
const maxSteps = Number(readArg('max-steps') ?? '8000')
const full = hasFlag('full')
const verbose = hasFlag('verbose')
const noWrite = hasFlag('no-write')
if (seeds.length === 0 || !Number.isInteger(maxSteps) || maxSteps <= 0) {
    console.error('参数有误：需要至少一个合法种子，且 --max-steps 为正整数')
    process.exit(2)
}

if (!full) {
    const experiments = {
        macro_pimc: false, play_rollout: false, value_prior: false,
        respond_rollout: false, negate_rollout: false,
    }
    const errors = loadPatchBank({
        warm: { id: 'rule-audit-fast', rules: [], experiments },
        cool: { id: 'rule-audit-fast', rules: [], experiments },
    })
    if (errors.length > 0) {
        console.error('快速模式补丁校验失败：')
        for (const error of errors) console.error(`  - ${error}`)
        process.exit(2)
    }
}

interface Hit {
    seed: number
    step: number
    name: string
    message: string
}

const hits: Hit[] = []
const gameRows: Array<{ seed: number; ok: boolean; steps: number; error?: string }> = []

// ── --coverage：乱斗池技能「自对弈中是否出现过」的覆盖统计（检测器 D 的候选清单）──
// 口径：noteSkillUsed 真发动钩子（按 武将id/技能名 归类）+ 日志里出现「【技能名】」也算提及（纯响应型技能不走钩子）。
const coverage = hasFlag('coverage')
const firedByName = new Map<string, number>()
const mentionedByName = new Map<string, number>()
const appearedGenerals = new Set<string>()
if (coverage) {
    addSkillUseListener((_state, actor, skillName) => {
        const key = `${actor.generalId}/${skillName}`
        firedByName.set(key, (firedByName.get(key) ?? 0) + 1)
    })
}
let logCursor = 0

for (const seed of seeds) {
    let steps = 0
    logCursor = 0
    try {
        const result = runSelfPlayGame(seed, Faction.WARM, {
            maxSteps,
            poolVersion: pool,
            onStep: (state, info) => {
                steps = info.step + 1
                for (const v of checkRuleReconcile(state)) {
                    hits.push({ seed, step: info.step, name: v.name, message: v.message })
                    if (verbose) console.log(`  [违例] seed=${seed} step=${info.step} ${v.name}: ${v.message}`)
                }
                if (coverage) {
                    for (const g of state.generals ?? []) if (g?.generalId) appearedGenerals.add(g.generalId)
                    const logs = state.log ?? []
                    for (let i = logCursor; i < logs.length; i++) {
                        for (const m of String(logs[i]?.text ?? '').matchAll(/【([^】]{1,8})】/g)) {
                            mentionedByName.set(m[1], (mentionedByName.get(m[1]) ?? 0) + 1)
                        }
                    }
                    logCursor = logs.length
                }
            },
        })
        gameRows.push({ seed, ok: result.ok, steps: result.steps })
        process.stdout.write(result.ok ? '.' : 's')
    } catch (error) {
        const message = (error as Error)?.message ?? String(error)
        gameRows.push({ seed, ok: false, steps, error: message.slice(0, 300) })
        process.stdout.write('E')
    }
}
console.log('')

const okCount = gameRows.filter((g) => g.ok).length
const stuckCount = gameRows.filter((g) => !g.ok && !g.error).length
const errorCount = gameRows.filter((g) => g.error).length
const avgSteps = Math.round(gameRows.reduce((sum, g) => sum + g.steps, 0) / Math.max(1, gameRows.length))

const bySkill = new Map<string, Hit[]>()
for (const hit of hits) {
    const key = hit.message.replace(/^【[^】]*】\([^)]*\)\s*/, '').split('：')[0] ?? hit.name
    const list = bySkill.get(key) ?? []
    list.push(hit)
    bySkill.set(key, list)
}

const lines: string[] = []
lines.push(`规则对账审计：种子 ${seeds[0]}–${seeds[seeds.length - 1]}（${seeds.length} 局，${full ? '完整搜索' : '快档'}，池 ${pool}）`)
lines.push(`结果：通过 ${okCount} / 卡死 ${stuckCount} / 报错 ${errorCount}，平均 ${avgSteps} 步/局`)
lines.push(`对账违例：${hits.length} 条`)
for (const [key, list] of [...bySkill.entries()].sort((a, b) => b[1].length - a[1].length)) {
    lines.push(`- ${key} ×${list.length}：seed=${list[0].seed} step=${list[0].step} ${list[0].name}`)
    lines.push(`    复跑：node scripts/run-engine-checks.mjs checks/engine/_rule-audit.ts --seeds=${list[0].seed} --verbose`)
}
for (const row of gameRows) {
    if (row.error) lines.push(`  异常 seed=${row.seed}：${row.error}`)
}
if (coverage) {
    const poolIds = pool === 'brawl' ? new Set(BRAWL_POOL_IDS) : undefined
    const rows: Array<{ key: string; gid: string; name: string; sid: string; type: string; fired: number; mention: number }> = []
    for (const g of GENERALS) {
        if (poolIds && !poolIds.has(g.id)) continue
        for (const s of g.skills ?? []) {
            if (!s.name) continue
            rows.push({
                key: `${g.id}/${s.name}`, gid: g.id, name: s.name, sid: s.id, type: String(s.type),
                fired: firedByName.get(`${g.id}/${s.name}`) ?? 0,
                mention: mentionedByName.get(s.name) ?? 0,
            })
        }
    }
    const seen = rows.filter((r) => r.fired > 0 || r.mention > 0)
    const appearedRows = rows.filter((r) => appearedGenerals.has(r.gid))
    const silent = appearedRows.filter((r) => r.fired === 0 && r.mention === 0)
    const poolSize = rows.length
    lines.push('')
    lines.push(`技能覆盖（${seeds.length} 局）：池内技能 ${poolSize} 个 · 出场武将 ${appearedGenerals.size} 个（其技能 ${appearedRows.length} 个） · 出现 ${seen.length} 个（发动 ${rows.filter((r) => r.fired > 0).length}）`)
    lines.push(`出场武将中零出现的技能 ${silent.length} 个（自对弈中既未 noteSkillUsed、日志也从未出现「【技能名】」，检测器 D 优先逐条核对）：`)
    for (const r of silent) lines.push(`  - ${r.gid} / ${r.name} (${r.sid}) [${r.type}]`)
}
const summary = lines.join('\n')
console.log(summary)

if (!noWrite) {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-')
    const outDir = resolve(readArg('out') ?? join('.batch', `rule-audit-${stamp}`))
    mkdirSync(outDir, { recursive: true })
    writeFileSync(join(outDir, 'summary.txt'), `${summary}\n`)
    writeFileSync(join(outDir, 'violations.jsonl'), hits.map((h) => JSON.stringify(h)).join('\n') + (hits.length ? '\n' : ''))
    console.log(`产物：${outDir}`)
}

process.exitCode = hits.length > 0 || errorCount > 0 ? 1 : 0