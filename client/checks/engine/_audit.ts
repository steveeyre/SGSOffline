/**
 * 无头审计入口：读取 spec.json，批量自对弈 / 成对 A/B / 反事实重放，结果写 JSONL。
 *
 * 用法：
 *   node scripts/run-engine-checks.mjs checks/engine/_audit.ts <spec.json>
 *   node scripts/run-engine-checks.mjs checks/engine/_audit.ts --swing --games 20 [--patch FILE]
 *   node scripts/run-engine-checks.mjs checks/engine/_audit.ts --fingerprint --games 20 --dump|--against FILE
 * 该文件只在 Node 下运行，浏览器端不引用。
 */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Faction, GamePhase, type GameState } from 'sgsoffline-shared'
import { runSelfPlayGame, type SelfPlayResult } from '../../src/engine/selfplay'
import { getGeneralById, type GeneralPoolVersion } from '../../src/engine/generals'
import { localDeployGenerals } from '../../src/engine/local-match'
import {
    featureTable, finishAuditGame, forcedAppliedCount, interventionHitCount, startAudit, startAuditGame, stopAudit,
    type AuditIntervention,
} from '../../src/engine/ai-audit'
import { THRESHOLD_DEFAULTS, THRESHOLD_NAMES, loadPatchBank, resetVariantStats, variantStats, type PatchBank, type PatchSet } from '../../src/engine/ai-variant'

type AuditMode = 'describe' | 'selfplay' | 'ab' | 'counterfactual' | 'fingerprint'
type FactionMode = 'warm' | 'cool' | 'alternate'

export interface AuditSpec {
    runId: string
    mode: AuditMode
    outDir: string
    seeds?: number[]
    games?: number
    startSeed?: number
    maxSteps?: number
    /** 自对弈使用的武将池，默认乱斗池 */
    poolVersion?: GeneralPoolVersion
    faction?: FactionMode
    patchBank?: PatchBank | null
    patchId?: string
    /** A/B 批量座位：一次进程内把处理组与对照组都跑完，避免每轮重启一批子进程 */
    abSeats?: Array<{ label: string; bank: PatchBank | null; variantFaction?: Faction | null }>
    intervention?: AuditIntervention | null
    /** 批量反事实：一次进程内对每个种子依次跑多个干预，避免每簇重启一批子进程 */
    interventions?: Array<{ id: string; intervention: AuditIntervention }>
    record?: boolean
    playStride?: number
    maxDecisionsPerGame?: number
}

function readSpec(path: string): AuditSpec {
    const spec = JSON.parse(readFileSync(path, 'utf8')) as AuditSpec
    if (!spec.mode) throw new Error('spec.mode 缺失')
    if (spec.mode !== 'describe' && !spec.outDir) throw new Error('spec.outDir 缺失')
    return spec
}

function seedsOf(spec: AuditSpec): number[] {
    if (spec.seeds?.length) return spec.seeds
    const count = spec.games ?? 20
    const start = spec.startSeed ?? 1000
    return Array.from({ length: count }, (_, i) => start + i)
}

function factionFor(spec: AuditSpec, index: number): Faction {
    const mode = spec.faction ?? 'alternate'
    if (mode === 'warm') return Faction.WARM
    if (mode === 'cool') return Faction.COOL
    return index % 2 === 0 ? Faction.WARM : Faction.COOL
}

function appendJsonl(path: string, value: unknown): void {
    appendFileSync(path, `${JSON.stringify(value)}\n`)
}

function fingerprint(result: SelfPlayResult): string {
    return [result.ok, result.winner ?? '-', result.steps, result.state.log.length, result.state.deck.length].join('|')
}

// ─────────────────────────────────────────────────────────────
// 双座位对调胜率差（--swing）
//
// 同一批种子每种跑两局：补丁一次套在暖方、一次套在冷方。
// 两局里都只有一方携带补丁，对调后先手优势与座位偏差相互抵消，
// 于是「补丁方胜率 vs 50%」就是这次改动相对基线 AI 的净强弱。
// ─────────────────────────────────────────────────────────────

interface SwingOptions {
    games: number
    startSeed: number
    patch: PatchSet
    poolVersion?: GeneralPoolVersion
    maxSteps?: number
    outDir?: string
    /** 双方固定同一名武将，用于单项技能策略的成对比较 */
    forceGeneral?: string
    forceSeat?: 'commander' | 'flank'
}

const SWING_USAGE = [
    '用法：node <bundle> --swing [--games N] [--start-seed S] [--patch FILE] [--pool V（默认 brawl）] [--max-steps N] [--out DIR]',
    '  --games      种子数（每种子跑 2 局，默认 3；初筛够用，定论再显式加大）',
    '  --patch      补丁文件（PatchSet，或只含一侧的 PatchBank）；不给则跑基线对称性校验',
    '  --out        写出 swing.json 明细的目录',
    '  --force-general  双方固定同一名武将（如 ganning），用于单项技能 A/B',
    '  --force-seat     该武将的位置：commander 或 flank（默认 flank）',
].join('\n')

function readPatchFile(path: string): PatchSet {
    const raw = JSON.parse(readFileSync(path, 'utf8')) as PatchSet | PatchBank
    if ('rules' in raw) return raw as PatchSet
    const bank = raw as PatchBank
    const sides = [bank.warm, bank.cool].filter((side): side is PatchSet => !!side)
    if (sides.length !== 1) {
        throw new Error('补丁文件必须只含一侧（warm 或 cool）：两侧都带时对调后分不清谁是处理组')
    }
    return sides[0]
}

function parseSwingArgs(argv: string[]): SwingOptions {
    const opts: SwingOptions = { games: 3, startSeed: 1000, poolVersion: 'brawl', patch: { id: 'baseline', rules: [] } }
    for (let i = 1; i < argv.length; i++) {
        const token = argv[i]
        const eq = token.indexOf('=')
        const key = eq >= 0 ? token.slice(0, eq) : token
        const inline = eq >= 0 ? token.slice(eq + 1) : undefined
        const next = (): string => {
            if (inline !== undefined) return inline
            const value = argv[++i]
            if (value === undefined) throw new Error(`${key} 缺少取值`)
            return value
        }
        if (key === '--games') opts.games = Number(next())
        else if (key === '--start-seed') opts.startSeed = Number(next())
        else if (key === '--patch') opts.patch = readPatchFile(next())
        else if (key === '--pool') opts.poolVersion = next() as GeneralPoolVersion
        else if (key === '--max-steps') opts.maxSteps = Number(next())
        else if (key === '--out') opts.outDir = next()
        else if (key === '--force-general') opts.forceGeneral = next()
        else if (key === '--force-seat') opts.forceSeat = next() as 'commander' | 'flank'
        else throw new Error(`未知参数：${key}`)
    }
    if (!Number.isInteger(opts.games) || opts.games <= 0) throw new Error('--games 需为正整数')
    if (opts.forceSeat && opts.forceSeat !== 'commander' && opts.forceSeat !== 'flank') {
        throw new Error('--force-seat 只能是 commander 或 flank')
    }
    if (opts.forceGeneral && !getGeneralById(opts.forceGeneral)) {
        throw new Error(`找不到武将：${opts.forceGeneral}`)
    }
    return opts
}

/**
 * 双方使用完全相同的一套阵容，并把目标武将固定在指定座位。
 * 随机选将会把单项技能改动的样本稀释到 1/4 以下，强制模式才能直接看技能本身。
 */
function forcedSetup(generalId: string, seat: 'commander' | 'flank'): (state: GameState) => void {
    return (state) => {
        const target = getGeneralById(generalId)
        const fillers = ['liubei', 'zhangfei', 'zhenji', 'sunquan']
            .filter((id) => id !== generalId)
            .slice(0, 2)
            .map((id) => getGeneralById(id))
        const picked = [target, ...fillers].filter((g): g is NonNullable<typeof g> => !!g)
        if (!target || picked.length !== 3) throw new Error(`强制阵容缺少武将：${generalId}`)
        const order = seat === 'commander'
            ? [generalId, picked[1].id, picked[2].id]
            : [picked[1].id, generalId, picked[2].id]
        state.pickState!.warmPicked = [...picked]
        state.pickState!.coolPicked = [...picked]
        state.phase = GamePhase.DEPLOY
        state.deployState = { warmDeployed: false, coolDeployed: false }
        localDeployGenerals(state, Faction.WARM, order[0], order[1], order[2])
        localDeployGenerals(state, Faction.COOL, order[0], order[1], order[2])
    }
}

/**
 * 标准正态下 P(|Z| > z)。用 Abramowitz-Stegun 7.1.26 近似 erf，
 * 绝对误差 1.5e-7 —— 判定 p 是否小于 0.05 完全够用。
 */
function twoSidedP(z: number): number {
    const x = Math.abs(z) / Math.SQRT2
    const t = 1 / (1 + 0.3275911 * x)
    const poly = ((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592
    const erf = 1 - poly * t * Math.exp(-x * x)
    return Math.max(0, Math.min(1, 1 - erf))
}

interface SwingTally {
    wins: number
    losses: number
    draws: number
}

const emptyTally = (): SwingTally => ({ wins: 0, losses: 0, draws: 0 })

function tallyLine(label: string, tally: SwingTally): string {
    const n = tally.wins + tally.losses
    if (n === 0) return `${label.padEnd(12)} 无有效对局（${tally.draws} 平）`
    const rate = tally.wins / n
    const se = Math.sqrt((rate * (1 - rate)) / n)
    const z = (rate - 0.5) / Math.sqrt(0.25 / n)
    const pct = (v: number) => `${(Math.max(0, Math.min(1, v)) * 100).toFixed(1)}%`
    return `${label.padEnd(12)} ${tally.wins}胜 ${tally.losses}负 ${tally.draws}平  ` +
        `胜率 ${pct(rate)}  95%CI [${pct(rate - 1.96 * se)}, ${pct(rate + 1.96 * se)}]  ` +
        `z=${z.toFixed(2)} p=${twoSidedP(z).toFixed(3)}`
}

function runSwing(opts: SwingOptions): void {
    const patch = opts.patch
    const seeds = Array.from({ length: opts.games }, (_, i) => opts.startSeed + i)
    const total = emptyTally()
    const bySeat: Record<'warm' | 'cool', SwingTally> = { warm: emptyTally(), cool: emptyTally() }
    const fires = { rules: {} as Record<string, number>, thresholds: {} as Record<string, number> }
    const rows: Array<Record<string, unknown>> = []
    let failures = 0
    const startedAt = Date.now()
    const setup = opts.forceGeneral
        ? forcedSetup(opts.forceGeneral, opts.forceSeat ?? 'flank')
        : undefined

    for (const seed of seeds) {
        for (const side of ['warm', 'cool'] as const) {
            const bank: PatchBank = side === 'warm'
                ? { warm: patch, cool: null }
                : { warm: null, cool: patch }
            const errors = loadPatchBank(bank)
            if (errors.length) {
                console.error('补丁校验失败：')
                for (const error of errors) console.error(`  - ${error}`)
                process.exit(2)
            }
            startAudit({ runId: 'swing', record: false, intervention: null })
            const result = runSelfPlayGame(seed, Faction.WARM, {
                maxSteps: opts.maxSteps,
                poolVersion: opts.poolVersion,
                setup,
            })
            const winner = result.winner ?? null
            finishAuditGame({ winner, steps: result.steps, ok: result.ok })
            if (!result.ok) failures++

            const stats = variantStats()
            for (const kind of ['rules', 'thresholds'] as const) {
                for (const [key, value] of Object.entries(stats[kind] ?? {})) {
                    fires[kind][key] = (fires[kind][key] ?? 0) + value
                }
            }

            const variantFaction = side === 'warm' ? Faction.WARM : Faction.COOL
            const outcome = winner === null ? 'draw' : winner === variantFaction ? 'win' : 'loss'
            for (const tally of [total, bySeat[side]]) {
                if (outcome === 'win') tally.wins++
                else if (outcome === 'loss') tally.losses++
                else tally.draws++
            }
            rows.push({ seed, side, winner, outcome, steps: result.steps, ok: result.ok, variantStats: stats })
            process.stdout.write(
                `seed ${seed} 补丁在${side === 'warm' ? '暖' : '冷'}方 → ${outcome}（winner=${winner ?? '-'}）\n`,
            )
        }
    }

    const n = total.wins + total.losses
    const rate = n > 0 ? total.wins / n : 0.5
    const z = n > 0 ? (rate - 0.5) / Math.sqrt(0.25 / n) : 0
    const pValue = twoSidedP(z)
    const fireCount = Object.values(fires.rules).reduce((a, b) => a + b, 0)
        + Object.values(fires.thresholds).reduce((a, b) => a + b, 0)
    const isBaselineCheck = patch.rules.length === 0 && fireCount === 0

    console.log('')
    console.log(`补丁：${patch.id}${patch.note ? `（${patch.note}）` : ''}`)
    if (opts.forceGeneral) {
        console.log(`强制武将：${getGeneralById(opts.forceGeneral)?.name ?? opts.forceGeneral}（${opts.forceSeat ?? 'flank'}）`)
    }
    console.log(`种子：${seeds[0]}..${seeds[seeds.length - 1]}，每种子 2 局，共 ${seeds.length * 2} 局，耗时 ${Date.now() - startedAt}ms`)
    console.log(tallyLine('合计', total))
    console.log(tallyLine('  补丁在暖方', bySeat.warm))
    console.log(tallyLine('  补丁在冷方', bySeat.cool))
    if (fires.rules && Object.keys(fires.rules).length > 0) console.log(`命中 rules：${JSON.stringify(fires.rules)}`)
    if (fires.thresholds && Object.keys(fires.thresholds).length > 0) console.log(`命中 thresholds：${JSON.stringify(fires.thresholds)}`)

    let verdict: string
    if (n === 0 || failures > 0) {
        verdict = '无法判定（有对局未正常结束）'
    } else if (isBaselineCheck) {
        // 空补丁两侧完全对称，胜率应当贴着 50%：跑偏说明种子或座位本身有系统偏差
        verdict = pValue < 0.05
            ? '基线不对称！空补丁下胜率显著偏离 50%，说明种子或座位存在系统偏差，先查这个'
            : '基线对称性正常（空补丁下无显著偏离，可作为对照组）'
    } else if (fireCount === 0) {
        verdict = '无法判定：补丁在整批对局里一次都没命中，胜率差说明不了任何问题'
    } else {
        verdict = pValue < 0.05
            ? (rate > 0.5 ? `显著更强（+${((rate - 0.5) * 100).toFixed(1)} 个百分点）` : `显著更弱（${((rate - 0.5) * 100).toFixed(1)} 个百分点）`)
            : '无显著差异（样本不足以区分，加大 --games 再试）'
    }
    console.log(`判定：${verdict}`)

    if (opts.outDir) {
        mkdirSync(opts.outDir, { recursive: true })
        const outPath = join(opts.outDir, 'swing.json')
        writeFileSync(outPath, JSON.stringify({
            patch: patch.id, note: patch.note ?? null, seeds, games: seeds.length * 2,
            total, bySeat, fires, failures, winRate: rate, z, p: pValue, verdict, rows,
        }, null, 2))
        console.log(`明细已写入 ${outPath}`)
    }
    if (failures > 0) process.exitCode = 1
}

// ─────────────────────────────────────────────────────────────
// 跨版本指纹对比（--fingerprint）
//
// 重构是否等价，聚合胜负数看不出来（它只说明「变了」，不说明「哪一局、哪一步变了」）。
// 这里把每局的 winner/steps/日志文本逐条记下来，换个版本再跑一遍逐种子比对：
// 第一处不一致的种子和日志行就是分歧点。
//
// 用法：
//   node <bundle> --fingerprint --games 20 --dump before.json     # 改动前留快照
//   （改代码）
//   node <bundle> --fingerprint --games 20 --against before.json  # 改动后比对
// ─────────────────────────────────────────────────────────────

interface FingerprintOptions {
    games: number
    startSeed: number
    poolVersion?: GeneralPoolVersion
    maxSteps?: number
    dumpPath?: string
    againstPath?: string
}

const FINGERPRINT_USAGE = [
    '用法：node <bundle> --fingerprint [--games N] [--start-seed S] [--pool V] [--max-steps N] [--dump FILE] [--against FILE]',
    '  --dump     把本版本的逐局指纹写成快照',
    '  --against  与快照逐局比对，第一处不一致的地方会指出具体日志行',
].join('\n')

interface GameFingerprint {
    seed: number
    ok: boolean
    winner: string | null
    steps: number
    rounds: number
    logLines: number
    logHash: string
    log: string[]
}

interface FingerprintSnapshot {
    games: number
    startSeed: number
    poolVersion: string | null
    items: GameFingerprint[]
}

function fnv1a(text: string): string {
    let hash = 0x811c9dc5
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i)
        hash = Math.imul(hash, 0x01000193) >>> 0
    }
    return hash.toString(16).padStart(8, '0')
}

function parseFingerprintArgs(argv: string[]): FingerprintOptions {
    const opts: FingerprintOptions = { games: 20, startSeed: 1000, poolVersion: 'brawl' }
    for (let i = 1; i < argv.length; i++) {
        const token = argv[i]
        const eq = token.indexOf('=')
        const key = eq >= 0 ? token.slice(0, eq) : token
        const inline = eq >= 0 ? token.slice(eq + 1) : undefined
        const next = (): string => {
            if (inline !== undefined) return inline
            const value = argv[++i]
            if (value === undefined) throw new Error(`${key} 缺少取值`)
            return value
        }
        if (key === '--games') opts.games = Number(next())
        else if (key === '--start-seed') opts.startSeed = Number(next())
        else if (key === '--pool') opts.poolVersion = next() as GeneralPoolVersion
        else if (key === '--max-steps') opts.maxSteps = Number(next())
        else if (key === '--dump') opts.dumpPath = next()
        else if (key === '--against') opts.againstPath = next()
        else throw new Error(`未知参数：${key}`)
    }
    if (!Number.isInteger(opts.games) || opts.games <= 0) throw new Error('--games 需为正整数')
    if (opts.dumpPath && opts.againstPath) throw new Error('--dump 与 --against 只能选一个')
    return opts
}

function gameFingerprintOf(seed: number, result: SelfPlayResult): GameFingerprint {
    const log = result.state.log.map((entry) => entry.text)
    return {
        seed,
        ok: result.ok,
        winner: result.winner ?? null,
        steps: result.steps,
        rounds: result.state.roundState?.roundNumber ?? 0,
        logLines: log.length,
        logHash: fnv1a(log.join('\n')),
        log,
    }
}

/** 首个不同的日志行；返回 -1 表示日志完全一致 */
function firstLogDivergence(a: string[], b: string[]): number {
    const n = Math.min(a.length, b.length)
    for (let i = 0; i < n; i++) if (a[i] !== b[i]) return i
    return a.length === b.length ? -1 : n
}

function describeMismatch(current: GameFingerprint, base: GameFingerprint): string[] {
    const lines: string[] = []
    const scalars: Array<[string, unknown, unknown]> = [
        ['ok', current.ok, base.ok],
        ['winner', current.winner, base.winner],
        ['steps', current.steps, base.steps],
        ['rounds', current.rounds, base.rounds],
        ['logLines', current.logLines, base.logLines],
    ]
    for (const [field, cur, old] of scalars) {
        if (cur !== old) lines.push(`  字段 ${field}：现 ${String(cur)} / 快照 ${String(old)}`)
    }
    const at = firstLogDivergence(current.log, base.log)
    if (at >= 0) {
        lines.push(`  首个分歧日志行 #${at + 1}`)
        lines.push(`    快照：${base.log[at] ?? '（无）'}`)
        lines.push(`    现在：${current.log[at] ?? '（无）'}`)
        // 分歧点前一条通常能看出是哪个动作之后走岔的
        if (at > 0) lines.push(`    上一条（一致）：${base.log[at - 1]}`)
    }
    return lines
}

function runFingerprint(opts: FingerprintOptions): void {
    loadPatchBank(null)
    const seeds = Array.from({ length: opts.games }, (_, i) => opts.startSeed + i)
    const items: GameFingerprint[] = []
    const startedAt = Date.now()
    for (const seed of seeds) {
        startAudit({ runId: 'fingerprint', record: false, intervention: null })
        const result = runSelfPlayGame(seed, Faction.WARM, { maxSteps: opts.maxSteps, poolVersion: opts.poolVersion })
        finishAuditGame({ winner: result.winner ?? null, steps: result.steps, ok: result.ok })
        const fp = gameFingerprintOf(seed, result)
        items.push(fp)
        process.stdout.write(
            `seed ${seed} ${fp.winner ?? '-'} steps=${fp.steps} rounds=${fp.rounds} log=${fp.logLines} hash=${fp.logHash}\n`,
        )
    }

    const snapshot: FingerprintSnapshot = {
        games: opts.games,
        startSeed: opts.startSeed,
        poolVersion: opts.poolVersion ?? null,
        items,
    }

    if (opts.dumpPath) {
        writeFileSync(opts.dumpPath, JSON.stringify(snapshot), 'utf8')
        console.log(`\n快照已写入 ${opts.dumpPath}（${items.length} 局，耗时 ${Date.now() - startedAt}ms）`)
        return
    }

    if (!opts.againstPath) {
        console.log(`\n未给 --dump/--against：仅输出指纹（${items.length} 局，耗时 ${Date.now() - startedAt}ms）`)
        return
    }

    const base = JSON.parse(readFileSync(opts.againstPath, 'utf8')) as FingerprintSnapshot
    if (base.games !== opts.games || base.startSeed !== opts.startSeed) {
        console.log(`\n警告：快照是 ${base.games} 局 @${base.startSeed}，本次是 ${opts.games} 局 @${opts.startSeed}，按种子交集比对`)
    }
    if ((base.poolVersion ?? null) !== (opts.poolVersion ?? null)) {
        console.log(`注意：武将池不同（快照 ${base.poolVersion ?? '默认'} / 现在 ${opts.poolVersion ?? '默认'}）`)
    }

    const baseBySeed = new Map(base.items.map((item) => [item.seed, item]))
    const diverged: number[] = []
    const missing: number[] = []
    for (const current of items) {
        const old = baseBySeed.get(current.seed)
        if (!old) { missing.push(current.seed); continue }
        if (old.logHash === current.logHash && old.steps === current.steps && old.winner === current.winner) continue
        diverged.push(current.seed)
        console.log(`\nseed ${current.seed} 分歧`)
        for (const line of describeMismatch(current, old)) console.log(line)
    }

    const compared = items.length - missing.length
    console.log('')
    if (compared === 0) {
        console.log('没有可比对的种子（快照与本次种子范围不相交）')
        process.exitCode = 1
        return
    }
    if (missing.length > 0) console.log(`快照里缺少这些种子，未比对：${missing.join(', ')}`)
    if (diverged.length === 0) {
        console.log(`等价：${compared} 局逐局一致（winner / steps / 日志全文哈希全同），耗时 ${Date.now() - startedAt}ms`)
        return
    }
    console.log(`不一致：${diverged.length}/${compared} 局有差异（种子 ${diverged.slice(0, 20).join(', ')}${diverged.length > 20 ? ' …' : ''}）`)
    process.exitCode = 1
}

function main(): void {
    const first = process.argv[2]
    if (first === '--fingerprint') {
        try {
            runFingerprint(parseFingerprintArgs(process.argv.slice(2)))
        } catch (error) {
            console.error(error instanceof Error ? error.message : String(error))
            console.error(FINGERPRINT_USAGE)
            process.exit(2)
        }
        return
    }
    if (first === '--swing') {
        try {
            runSwing(parseSwingArgs(process.argv.slice(2)))
        } catch (error) {
            console.error(error instanceof Error ? error.message : String(error))
            console.error(SWING_USAGE)
        console.error(FINGERPRINT_USAGE)
            process.exit(2)
        }
        return
    }
    const specPath = first
    if (!specPath) {
        console.error('用法：node <bundle> <spec.json>')
        console.error(SWING_USAGE)
        process.exit(2)
    }
    const spec = readSpec(specPath)

    if (spec.mode === 'describe') {
        console.log(JSON.stringify({
            features: featureTable(),
            thresholds: THRESHOLD_NAMES.map((name) => ({ name, value: THRESHOLD_DEFAULTS[name] })),
        }, null, 2))
        return
    }

    mkdirSync(spec.outDir, { recursive: true })
    const seeds = seedsOf(spec)
    const startedAt = Date.now()
    const gamesPath = join(spec.outDir, 'games.jsonl')
    const decisionsPath = join(spec.outDir, 'decisions.jsonl')
    const abPath = join(spec.outDir, 'ab.jsonl')
    const cfPath = join(spec.outDir, 'counterfactual.jsonl')
    writeFileSync(gamesPath, '')
    writeFileSync(decisionsPath, '')
    writeFileSync(abPath, '')
    writeFileSync(cfPath, '')

    const patchErrors = loadPatchBank(spec.patchBank ?? null)
    if (patchErrors.length) {
        console.error('补丁校验失败：')
        for (const error of patchErrors) console.error(`  - ${error}`)
        process.exit(2)
    }

    const summary = {
        runId: spec.runId,
        mode: spec.mode,
        patchId: spec.patchId ?? null,
        games: 0,
        warmWins: 0,
        coolWins: 0,
        draws: 0,
        failures: 0,
        variantWins: 0,
        variantLosses: 0,
        variantDraws: 0,
        flips: 0,
        errors: [] as string[],
    }

    if (spec.mode === 'selfplay' || spec.mode === 'ab' || spec.mode === 'counterfactual') {
        const record = spec.mode === 'selfplay' && spec.record !== false
        if (record) {
            startAudit({
                runId: spec.runId,
                record: true,
                playStride: spec.playStride ?? 8,
                maxDecisionsPerGame: spec.maxDecisionsPerGame ?? 400,
                intervention: spec.intervention ?? null,
                sink: (item) => appendJsonl(decisionsPath, item),
            })
        }
    }

    const runOne = (seed: number, gameIndex: number): SelfPlayResult => {
        startAuditGame({ seed, game: gameIndex })
        const result = runSelfPlayGame(seed, Faction.WARM, { maxSteps: spec.maxSteps, poolVersion: spec.poolVersion ?? 'brawl' })
        return result
    }

    if (spec.mode === 'selfplay') {
        for (let i = 0; i < seeds.length; i++) {
            const seed = seeds[i]
            const faction = factionFor(spec, i)
            if (spec.record === false) {
                startAudit({ runId: spec.runId, record: false, intervention: spec.intervention ?? null })
            }
            const result = runOne(seed, i)
            const winner = result.winner ?? null
            const decisions = spec.record === false ? 0 : finishAuditGame({ winner, steps: result.steps, ok: result.ok })
            if (spec.record === false) finishAuditGame({ winner, steps: result.steps, ok: result.ok })
            summary.games++
            if (!result.ok) summary.failures++
            if (winner === Faction.WARM) summary.warmWins++
            else if (winner === Faction.COOL) summary.coolWins++
            else summary.draws++
            appendJsonl(gamesPath, {
                seed, game: i, faction, ok: result.ok, winner, steps: result.steps,
                rounds: result.state.roundState?.roundNumber ?? 0,
                logLines: result.state.log.length,
                decisions,
            })
            process.stdout.write(`game ${i + 1}/${seeds.length} seed=${seed} winner=${winner ?? '-'} steps=${result.steps} decisions=${decisions}\n`)
        }
    }

    let abVariantStats: { rules: Record<string, number>; thresholds: Record<string, number> } | null = null

    if (spec.mode === 'ab') {
        // 同一初始状态跑多局，补丁在暖/冷之间对调，抵消先手与座位偏差。
        // 处理组与对照组可在同一次进程里跑完（abSeats），避免每轮重启一批子进程。
        const base = spec.patchBank ?? {}
        const preset: Array<{ label: string; bank: PatchBank; variantFaction: Faction | null }> = [
            {
                label: 'warm-patched',
                bank: { warm: base.warm ?? null, cool: base.cool ?? null },
                variantFaction: base.warm ? Faction.WARM : base.cool ? Faction.COOL : null,
            },
            {
                label: 'seat-swapped',
                bank: { warm: base.cool ?? null, cool: base.warm ?? null },
                variantFaction: base.warm ? Faction.COOL : base.cool ? Faction.WARM : null,
            },
        ]
        const seats = spec.abSeats
            ? spec.abSeats.map((seat) => ({
                label: seat.label,
                bank: (seat.bank ?? { warm: null, cool: null }) as PatchBank,
                variantFaction: (seat.variantFaction ?? null) as Faction | null,
            }))
            : preset
        let gameIndex = 0
        // 每个座位单独统计补丁命中，混合批次里也能算出处理组专属的 fires
        const aggStats = { rules: {} as Record<string, number>, thresholds: {} as Record<string, number> }
        for (const seed of seeds) {
            for (const seat of seats) {
                loadPatchBank(seat.bank)
                resetVariantStats()
                startAudit({ runId: spec.runId, record: false, intervention: spec.intervention ?? null })
                const result = runOne(seed, gameIndex)
                const winner = result.winner ?? null
                finishAuditGame({ winner, steps: result.steps, ok: result.ok })
                const stats = variantStats()
                for (const side of ['rules', 'thresholds'] as const) {
                    for (const [key, value] of Object.entries(stats[side] ?? {})) {
                        aggStats[side][key] = (aggStats[side][key] ?? 0) + value
                    }
                }
                summary.games++
                if (!result.ok) summary.failures++
                if (winner === Faction.WARM) summary.warmWins++
                else if (winner === Faction.COOL) summary.coolWins++
                else summary.draws++
                if (seat.variantFaction) {
                    if (winner === seat.variantFaction) summary.variantWins++
                    else if (winner) summary.variantLosses++
                    else summary.variantDraws++
                }
                appendJsonl(abPath, {
                    seed, seatGame: gameIndex, label: seat.label,
                    variantFaction: seat.variantFaction, winner, steps: result.steps, ok: result.ok,
                    variantStats: stats,
                })
                gameIndex++
            }
            process.stdout.write(`seed ${seed} done (${seeds.indexOf(seed) + 1}/${seeds.length})\n`)
        }
        abVariantStats = aggStats
    }

    if (spec.mode === 'counterfactual') {
        const batch = spec.interventions ?? []
        if (batch.length) {
            let solved = 0
            for (let i = 0; i < seeds.length; i++) {
                const seed = seeds[i]
                startAudit({ runId: spec.runId, record: false, intervention: null })
                const plain = runOne(seed, i)
                finishAuditGame({ winner: plain.winner ?? null, steps: plain.steps, ok: plain.ok })
                summary.games++
                if (!plain.ok) summary.failures++
                for (const item of batch) {
                    startAudit({ runId: spec.runId, record: false, intervention: item.intervention })
                    const forced = runOne(seed, i)
                    finishAuditGame({ winner: forced.winner ?? null, steps: forced.steps, ok: forced.ok })
                    summary.games++
                    if (!forced.ok) summary.failures++
                    const flipped = (plain.winner ?? null) !== (forced.winner ?? null)
                    if (flipped) summary.flips++
                    const forcedFaction = item.intervention.onlyFaction ?? null
                    appendJsonl(cfPath, {
                        seed,
                        interventionId: item.id,
                        forcedFaction,
                        forcedRule: item.intervention.forceRuleId ?? null,
                        hits: interventionHitCount(),
                        applied: forcedAppliedCount(),
                        plain: { winner: plain.winner ?? null, steps: plain.steps, ok: plain.ok },
                        forced: { winner: forced.winner ?? null, steps: forced.steps, ok: forced.ok },
                        wonPlain: forcedFaction ? plain.winner === forcedFaction : null,
                        wonForced: forcedFaction ? forced.winner === forcedFaction : null,
                        flipped,
                    })
                }
                solved++
                process.stdout.write(`cf ${solved}/${seeds.length} seed=${seed} ${plain.winner ?? '-'} ×${batch.length} 干预\n`)
            }
        } else {
            for (let i = 0; i < seeds.length; i++) {
                const seed = seeds[i]
                startAudit({ runId: spec.runId, record: false, intervention: null })
                const plain = runOne(seed, i)
                finishAuditGame({ winner: plain.winner ?? null, steps: plain.steps, ok: plain.ok })
                startAudit({ runId: spec.runId, record: false, intervention: spec.intervention ?? null })
                const forced = runOne(seed, i)
                finishAuditGame({ winner: forced.winner ?? null, steps: forced.steps, ok: forced.ok })
                summary.games += 2
                if (!plain.ok) summary.failures++
                if (!forced.ok) summary.failures++
                const flipped = (plain.winner ?? null) !== (forced.winner ?? null)
                if (flipped) summary.flips++
                const forcedFaction = spec.intervention?.onlyFaction ?? null
                const forcedApplied = forcedAppliedCount()
                appendJsonl(cfPath, {
                    seed,
                    forcedFaction,
                    forcedRule: spec.intervention?.forceRuleId ?? null,
                    hits: interventionHitCount(),
                    applied: forcedApplied,
                    plain: { winner: plain.winner ?? null, steps: plain.steps, ok: plain.ok },
                    forced: { winner: forced.winner ?? null, steps: forced.steps, ok: forced.ok },
                    wonPlain: forcedFaction ? plain.winner === forcedFaction : null,
                    wonForced: forcedFaction ? forced.winner === forcedFaction : null,
                    flipped,
                })
                process.stdout.write(`cf ${i + 1}/${seeds.length} seed=${seed} ${plain.winner ?? '-'} -> ${forced.winner ?? '-'}\n`)
            }
        }
    }

    if (spec.mode === 'fingerprint') {
        for (const seed of seeds) {
            startAudit({ runId: spec.runId, record: false })
            const a = runOne(seed, 0)
            finishAuditGame({ winner: a.winner ?? null, steps: a.steps, ok: a.ok })
            const b = runOne(seed, 0)
            finishAuditGame({ winner: b.winner ?? null, steps: b.steps, ok: b.ok })
            const same = fingerprint(a) === fingerprint(b)
            summary.games += 2
            if (!same) {
                summary.errors.push(`seed ${seed} 重放不一致：${fingerprint(a)} vs ${fingerprint(b)}`)
            }
            appendJsonl(gamesPath, { seed, kind: 'fingerprint', same, a: fingerprint(a), b: fingerprint(b) })
        }
    }

    stopAudit()
    const elapsedMs = Date.now() - startedAt
    writeFileSync(join(spec.outDir, 'summary.json'), JSON.stringify({
        ...summary,
        variantStats: abVariantStats ?? variantStats(),
        elapsedMs,
    }, null, 2))
    console.log(`summary: mode=${spec.mode} games=${summary.games} warm=${summary.warmWins} cool=${summary.coolWins} draws=${summary.draws} failures=${summary.failures} variantWins=${summary.variantWins} flips=${summary.flips} ms=${elapsedMs}`)
    if (summary.failures > 0 || summary.errors.length > 0) process.exitCode = 1
}

main()
