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
import { dirname, join } from 'node:path'
import { arenaVerdict } from './arena-verdict'
import { buildArenaRecord } from './arena-record'
import { eloOf, pairedSummary, segmentPaired, twoSidedP, wilson, type SwingRow } from './arena-stats'
import { forcedLineup } from '../harness'
import { Faction, GamePhase, type GameState } from 'sgsoffline-shared'
import { runSelfPlayGame, type SelfPlayResult } from '../../src/engine/selfplay'
import { getGeneralById, type GeneralPoolVersion } from '../../src/engine/generals'
import { localDeployGenerals } from '../../src/engine/local-match'
import {
    featureTable, finishAuditGame, forcedAppliedCount, interventionHitCount, startAudit, startAuditGame, stopAudit,
    type AuditIntervention,
} from '../../src/engine/ai-audit'
import { THRESHOLD_DEFAULTS, THRESHOLD_NAMES, loadPatchBank, resetVariantStats, variantStats, type ExperimentName, type PatchBank, type PatchSet } from '../../src/engine/ai-variant'
import { installTeachTableFromEnv } from './_teach-env'
import { VALUE_WEIGHTS, setCandidateValueWeights } from '../../src/engine/ai-value'

// 成对 A/B 里示教表全局装载，靠 teach_values 补丁只给处理组生效
installTeachTableFromEnv()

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
    /** 关闭推演类搜索（与 selfplay:bug / --fast 同一套开关），用于大批量跑样本 */
    fast?: boolean
    /** 只做基线对称性判定：不看补丁命中数，胜率必须贴着 50% */
    calibrate?: boolean
    /** 叶评估的候选权重（P6 回灌守门的 A/B 入口）：只挂给跑补丁的那一方 */
    candidateWeights?: readonly number[] | null
    /** 两侧装同一份补丁（配合 candidateWeights 用）：差别只剩候选权重 */
    samePatch?: boolean
    /** 记录标签，写进历史流水，用来区分不同检查点 */
    label?: string
    /** 追加一行检查点记录到该文件；不给则默认 .batch/arena-history.jsonl */
    recordPath?: string
    /** 预注册的假设/预期方向，原样写进流水，避免事后改口径 */
    hypothesis?: string
}

const SWING_USAGE = [
    '用法：node <bundle> --swing [--games N] [--start-seed S] [--patch FILE] [--pool V（默认 brawl）] [--max-steps N] [--out DIR]',
    '        node <bundle> --arena [--games N] [--patch FILE] [--label NAME] [--record FILE]   # 大批量成对 A/B（自动 --fast）',
    '  --games      种子数（每种子跑 2 局，默认 3；初筛够用，定论再显式加大）',
    '  --patch      补丁文件（PatchSet，或只含一侧的 PatchBank）；不给则跑基线对称性校验',
    '  --out        写出 swing.json 明细的目录',
    '  --fast       关闭推演类搜索，只算规则分；大批量样本必须开，否则单局数十秒起',
    '  --arena      竞技场模式：等价于 --fast + 默认 30 种子 + 记录 Elo 到 .batch/arena-history.jsonl',
    '  --label      检查点标签（写进历史流水，如 p2-value-net）',
    '  --record     历史流水路径，追加一行 JSON；默认 .batch/arena-history.jsonl',
    '  --hypothesis 预注册假设（如「预期更强：某规则生效」），原样写进流水与 swing.json',
    '  --calibrate  基线对称性校验：空补丁下胜率应贴着 50%，跑偏说明种子/座位有系统偏差',
    '  --force-general  双方固定同一名武将（如 ganning），用于单项技能 A/B',
    '  --force-seat     该武将的位置：commander 或 flank（默认 flank）',
    '  --value-weights  叶评估候选权重文件（12 维数组）：只挂给跑补丁的那一方，配合 --same-patch 测权重本身',
    '  --same-patch     两侧装同一份补丁，处理组与对照组的差别只剩候选权重',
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

/** 候选叶评估权重：接受裸数组，或 `_value-train` 输出的 `{ weights: [...] }`；长度必须与 VALUE_WEIGHTS 一致 */
function readWeightsFile(path: string): readonly number[] {
    const raw = JSON.parse(readFileSync(path, 'utf8')) as number[] | { weights?: number[] }
    const weights = Array.isArray(raw) ? raw : raw.weights
    if (!Array.isArray(weights) || weights.length === 0) throw new Error('权重文件里没有数组')
    if (weights.some((w) => typeof w !== 'number' || !Number.isFinite(w))) {
        throw new Error('权重必须全是有限数字')
    }
    if (weights.length !== VALUE_WEIGHTS.length) {
        throw new Error(`权重维度不符：文件 ${weights.length} 维，模型 ${VALUE_WEIGHTS.length} 维`)
    }
    return weights
}

function parseSwingArgs(argv: string[]): SwingOptions {
    const opts: SwingOptions = { games: 3, startSeed: 1000, poolVersion: 'brawl', patch: { id: 'baseline', rules: [] } }
    let arena = false
    let gamesGiven = false
    // argv 里带着模式 token（--swing / --arena），循环必须从 0 开始，否则会把它整个跳过
    for (let i = 0; i < argv.length; i++) {
        const token = argv[i]
        if (token === '--swing' || token === '--arena') {
            if (token === '--arena') { arena = true; opts.fast = true }
            continue
        }
        const eq = token.indexOf('=')
        const key = eq >= 0 ? token.slice(0, eq) : token
        const inline = eq >= 0 ? token.slice(eq + 1) : undefined
        const next = (): string => {
            if (inline !== undefined) return inline
            const value = argv[++i]
            if (value === undefined) throw new Error(`${key} 缺少取值`)
            return value
        }
        if (key === '--games') { opts.games = Number(next()); gamesGiven = true }
        else if (key === '--start-seed') opts.startSeed = Number(next())
        else if (key === '--patch') opts.patch = readPatchFile(next())
        else if (key === '--pool') opts.poolVersion = next() as GeneralPoolVersion
        else if (key === '--max-steps') opts.maxSteps = Number(next())
        else if (key === '--out') opts.outDir = next()
        else if (key === '--force-general') opts.forceGeneral = next()
        else if (key === '--force-seat') opts.forceSeat = next() as 'commander' | 'flank'
        else if (key === '--fast') opts.fast = true
        else if (key === '--arena') { arena = true; opts.fast = true }
        else if (key === '--calibrate') opts.calibrate = true
        else if (key === '--value-weights') opts.candidateWeights = readWeightsFile(next())
        else if (key === '--same-patch') opts.samePatch = true
        else if (key === '--label') opts.label = next()
        else if (key === '--record') opts.recordPath = next()
        else if (key === '--hypothesis') opts.hypothesis = next()
        else throw new Error(`未知参数：${key}`)
    }
    // 竞技场默认 30 个种子（60 局）：足够把 ±13pp 的区间压到 ±6pp 以内做方向判定
    if (arena && !gamesGiven) opts.games = 30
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
        const lineup = forcedLineup(generalId, seat)
        state.pickState!.warmPicked = lineup.warm.map((id) => getGeneralById(id)!)
        state.pickState!.coolPicked = lineup.cool.map((id) => getGeneralById(id)!)
        state.phase = GamePhase.DEPLOY
        state.deployState = { warmDeployed: false, coolDeployed: false }
        localDeployGenerals(state, Faction.WARM, lineup.warm[0], lineup.warm[1], lineup.warm[2])
        localDeployGenerals(state, Faction.COOL, lineup.cool[0], lineup.cool[1], lineup.cool[2])
    }
}

/**
 * 标准正态下 P(|Z| > z)。用 Abramowitz-Stegun 7.1.26 近似 erf，
 * 绝对误差 1.5e-7 —— 判定 p 是否小于 0.05 完全够用。
 */
interface SwingTally {
    wins: number
    losses: number
    draws: number
}

const emptyTally = (): SwingTally => ({ wins: 0, losses: 0, draws: 0 })

/**
 * 关闭推演类搜索的开关组，与 `_batch-game.ts` 的 `--fast` / `selfplay:bug` 完全一致。
 * 竞技场必须开它：完整搜索单局 40–240 秒，凑不出 200 局的有效样本。
 */
const FAST_OFF: Partial<Record<ExperimentName, boolean>> = {
    macro_pimc: false, play_rollout: false, value_prior: false,
    respond_rollout: false, negate_rollout: false,
}

/** Wilson 区间与 Elo 换算在 `arena-stats.ts`（并行合并必须与单进程共用同一份实现） */
function eloText(rate: number, low: number, high: number): string {
    return `Elo ${eloOf(rate) >= 0 ? '+' : ''}${eloOf(rate).toFixed(0)}` +
        `（95%CI ${eloOf(low).toFixed(0)}～${eloOf(high) >= 0 ? '+' : ''}${eloOf(high).toFixed(0)}）`
}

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

/** 配对口径的合计行：置信区间与 p 以种子为单位（两臂同种子相关，不能按 2N 独立局算） */
function pairedLine(paired: {
    seeds: number; decided: number; wins: number; losses: number; draws: number
    rate: number; low: number; high: number; z: number; p: number
    sweptWin: number; sweptLoss: number; split: number; idle: number
}): string {
    const pct = (v: number) => `${(Math.max(0, Math.min(1, v)) * 100).toFixed(1)}%`
    if (paired.decided === 0) return '配对：无有效对局'
    return `配对：${paired.seeds} 个有效种子（整对赢 ${paired.sweptWin} / 整对输 ${paired.sweptLoss} / 一胜一负 ${paired.split}` +
        `${paired.idle > 0 ? ` / 无有效局 ${paired.idle}` : ''}）  ` +
        `${paired.wins}胜 ${paired.losses}负 ${paired.draws}平  胜率 ${pct(paired.rate)}  ` +
        `95%CI（配对）[${pct(paired.low)}, ${pct(paired.high)}]  z=${paired.z.toFixed(2)} p=${paired.p.toFixed(3)}`
}

function segmentText(segments: ReturnType<typeof segmentPaired>): string {
    return segments.map((seg) => {
        const pct = (v: number) => `${(Math.max(0, Math.min(1, v)) * 100).toFixed(1)}%`
        return `种子 ${seg.from}–${seg.to}：${pct(seg.rate)} [${pct(seg.low)}–${pct(seg.high)}]`
    }).join('　|　')
}

function runSwing(opts: SwingOptions): void {
    const patch = opts.patch
    // 快速模式两侧都关掉推演：对照方也关，否则「处理组弱」可能只是因为对照组多算了搜索
    const candidatePatch: PatchSet = opts.fast
        ? { ...patch, experiments: { ...FAST_OFF, ...patch.experiments } }
        : patch
    const controlPatch: PatchSet | null = opts.fast
        ? { id: `${patch.id}-control`, rules: [], experiments: { ...FAST_OFF } }
        : null
    const seeds = Array.from({ length: opts.games }, (_, i) => opts.startSeed + i)
    const total = emptyTally()
    const bySeat: Record<'warm' | 'cool', SwingTally> = { warm: emptyTally(), cool: emptyTally() }
    const fires = { rules: {} as Record<string, number>, thresholds: {} as Record<string, number> }
    const rows: Array<Record<string, unknown>> = []
    let failures = 0
    let stepsSum = 0
    const startedAt = Date.now()
    const setup = opts.forceGeneral
        ? forcedSetup(opts.forceGeneral, opts.forceSeat ?? 'flank')
        : undefined

    for (const seed of seeds) {
        for (const side of ['warm', 'cool'] as const) {
            // --same-patch：两侧装同一份补丁，把「处理组 vs 对照组」的差别全部交给候选权重。
            // 叶评估权重只在 value_prior 开、窗口放大的情况下才有发言权，而这些开关本身也是按阵营装的；
            // 若不这样做，测出来的就是「value_prior 开 vs 关」，权重好坏被开关盖住（identity 对照会分叉）。
            const bank: PatchBank = opts.samePatch
                ? { warm: candidatePatch, cool: candidatePatch }
                : side === 'warm'
                    ? { warm: candidatePatch, cool: controlPatch }
                    : { warm: controlPatch, cool: candidatePatch }
            const errors = loadPatchBank(bank)
            if (errors.length) {
                console.error('补丁校验失败：')
                for (const error of errors) console.error(`  - ${error}`)
                process.exit(2)
            }
            // 候选权重只挂给「跑补丁」的那一方：另一侧必须保持默认权重，否则两臂差别被抹平
            if (opts.candidateWeights) {
                const variantFactionName = side === 'warm' ? Faction.WARM : Faction.COOL
                const controlFactionName = side === 'warm' ? Faction.COOL : Faction.WARM
                setCandidateValueWeights(variantFactionName, opts.candidateWeights)
                setCandidateValueWeights(controlFactionName, null)
            }
            startAudit({ runId: 'swing', record: false, intervention: null })
            const result = runSelfPlayGame(seed, Faction.WARM, {
                maxSteps: opts.maxSteps,
                poolVersion: opts.poolVersion,
                setup,
            })
            const winner = result.winner ?? null
            stepsSum += result.steps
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

    const swingRows = rows as unknown as SwingRow[]
    const paired = pairedSummary(swingRows)
    const segments = segmentPaired(swingRows, 2)
    const n = paired.decided
    // 分叉率：同一个种子在「补丁在暖方」与「补丁在冷方」两臂里结果是否不同。
    // 胜率只回答「改了会不会更强」，分叉率回答「这次改动有没有可能被量出来」——
    // 命中上百万次但分叉 0.9% 的改动，跑再多的局也是在测噪声（见 docs/design/ai-strength-roadmap.md）。
    const winnersBySeed = new Map<number, Set<string>>()
    for (const row of rows as Array<{ seed: number; winner: string | null }>) {
        const key = row.winner ?? 'draw'
        const seen = winnersBySeed.get(row.seed) ?? new Set<string>()
        seen.add(key)
        winnersBySeed.set(row.seed, seen)
    }
    const diverged = [...winnersBySeed.values()].filter((set) => set.size > 1).length
    const divergence = winnersBySeed.size > 0 ? diverged / winnersBySeed.size : 0
    const rate = paired.rate
    const z = paired.z
    const pValue = paired.p
    const interval = { low: paired.low, high: paired.high }
    const intervalWilson = wilson(total.wins, paired.decided)
    // 只认「处理组补丁自己」的命中：默认开启的代码开关（keep_* / gift_*）两侧都会记，
    // 算进来会让「补丁没生效」被误报成「生效了但无差异」
    const expectedKeys = new Set<string>([
        ...patch.rules.map((rule) => (rule.type === 'threshold' ? rule.name : rule.id)),
        ...Object.keys(patch.experiments ?? {}).map((name) => `exp:${name}`),
    ])
    const FAST_KEYS = new Set(Object.keys(FAST_OFF).map((name) => `exp:${name}`))
    const EXPLICIT_KEYS = new Set(Object.keys(patch.experiments ?? {}).map((name) => `exp:${name}`))
    const candidateHits = Object.entries(fires.rules)
        .filter(([key]) => expectedKeys.has(key))
        // 快速模式的开关两侧都会记；只有处理组**显式**写进补丁的开关才算它的命中
        .filter(([key]) => !(opts.fast && FAST_KEYS.has(key)) || EXPLICIT_KEYS.has(key))
        .reduce((sum, [, value]) => sum + value, 0)
        + Object.entries(fires.thresholds)
            .filter(([key]) => expectedKeys.has(key))
            .reduce((sum, [, value]) => sum + value, 0)
    const hasPatchContent = patch.rules.length > 0 || Object.keys(patch.experiments ?? {}).length > 0
    const verdictResult = arenaVerdict({
        decided: n, failures, hasPatchContent, calibrate: opts.calibrate,
        candidateHits, winRate: rate, pValue,
    })
    // 只有「真的没写任何补丁内容」才算基线校验；开关补丁没命中属于「没测到」，不能当零点
    const isBaselineCheck = verdictResult.kind === 'baseline'
    const verdict = verdictResult.text

    console.log('')
    console.log(`补丁：${patch.id}${patch.note ? `（${patch.note}）` : ''}${opts.label ? ` ［${opts.label}］` : ''}`)
    if (opts.forceGeneral) {
        console.log(`强制武将：${getGeneralById(opts.forceGeneral)?.name ?? opts.forceGeneral}（${opts.forceSeat ?? 'flank'}）`)
    }
    console.log(`种子：${seeds[0]}..${seeds[seeds.length - 1]}，每种子 2 局，共 ${seeds.length * 2} 局，` +
        `搜索 ${opts.fast ? 'off' : 'full'}，耗时 ${((Date.now() - startedAt) / 1000).toFixed(1)}s` +
        `（${((Date.now() - startedAt) / Math.max(1, seeds.length * 2) / 1000).toFixed(2)}s/局）`)
    console.log(tallyLine('合计', total))
    console.log(pairedLine(paired))
    if (segments.length > 1) console.log(`分段：${segmentText(segments)}（仅看稳定性，不作结论）`)
    console.log(tallyLine('  补丁在暖方', bySeat.warm))
    console.log(tallyLine('  补丁在冷方', bySeat.cool))
    if (n > 0) console.log(`强弱：${eloText(rate, interval.low, interval.high)}`)
    console.log(`步数：平均 ${(stepsSum / Math.max(1, seeds.length * 2)).toFixed(0)}`)
    console.log(`分叉率：${diverged} / ${winnersBySeed.size} 个种子两臂结果不同 = ${(divergence * 100).toFixed(1)}%（<5% 说明这次改动翻不动胜负，胜率读不出来）`)
    if (fires.rules && Object.keys(fires.rules).length > 0) console.log(`命中 rules：${JSON.stringify(fires.rules)}`)
    if (fires.thresholds && Object.keys(fires.thresholds).length > 0) console.log(`命中 thresholds：${JSON.stringify(fires.thresholds)}`)

    console.log(`判定：${verdict}`)

    if (opts.outDir) {
        mkdirSync(opts.outDir, { recursive: true })
        const outPath = join(opts.outDir, 'swing.json')
        writeFileSync(outPath, JSON.stringify({
            patch: patch.id, note: patch.note ?? null, seeds, games: seeds.length * 2,
            fast: !!opts.fast, label: opts.label ?? null,
            total, bySeat, fires, failures, winRate: rate, z, p: pValue, verdict, rows,
            divergence, diverged, interval, ciWilson: intervalWilson, paired, segments,
            hypothesis: opts.hypothesis ?? null, elo: eloOf(rate),
        }, null, 2))
        console.log(`明细已写入 ${outPath}`)
    }

    // 检查点流水：每次竞技场结果追加一行，用来画「Elo 阶梯」而不是靠翻历史输出。
    // 对称性校验也记一行（kind=calibrate），它就是阶梯的零点
    {
        const recordPath = opts.recordPath ?? '.batch/arena-history.jsonl'
        mkdirSync(dirname(recordPath), { recursive: true })
        appendFileSync(recordPath, `${JSON.stringify(buildArenaRecord({
            at: new Date().toISOString(),
            label: opts.label ?? patch.id,
            patchId: patch.id,
            fast: !!opts.fast,
            seeds: [seeds[0], seeds[seeds.length - 1]],
            games: seeds.length * 2,
            wins: total.wins, losses: total.losses, draws: total.draws,
            winRate: rate, ci: [interval.low, interval.high],
            elo: eloOf(rate), pValue, verdict: verdictResult,
            paired, segments, hypothesis: opts.hypothesis,
        }))}\n`)
        console.log(`检查点已记入 ${recordPath}`)
    }
    if (failures > 0) process.exitCode = 1
    // 「没测到」必须显性失败：否则一次没生效的实验会被当成「无差异」悄悄过审
    else if (verdictResult.kind === 'no-hits') process.exitCode = 2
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
    if (first === '--swing' || first === '--arena') {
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
