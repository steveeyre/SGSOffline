/**
 * 阶段 C：从自对弈轨迹蒸馏线性价值先验。
 *
 * 采集每个出牌决策前的公开局面特征，标签是该决策方最终是否获胜，
 * 用逻辑回归拟合权重，打印可直接粘回 ai-value.ts 的 JSON。
 *
 * 三种口径：
 *   node scripts/run-engine-checks.mjs checks/engine/_value-train.ts [局数]
 *       —— 现场跑自对弈，边跑边采（慢，但不需要先有轨迹），标签是整局胜负
 *   node scripts/run-engine-checks.mjs checks/engine/_value-train.ts --traces=.batch/review-x/traces
 *       —— 直接吃 selfplay:review 已经写出的 traces/seed-*.jsonl（同一批对局既复盘又训练）
 *   ... --action ：18 维（12 局面 + 6 动作）。必须和 12 维基线在**同一批行**上比，
 *       否则「多了 6 维更差」可能只是样本换了。门禁：holdout log-loss 相对 12 维改善 ≥ 2%。
 *   ... --dense ：换标签（`value-dense-label.ts`），不换特征：标签从「整局谁赢」变成
 *       「这步之后 12 个决策里我的牌面是否变好」。两个模型各自用自己的标签训练、在同一批
 *       holdout 局上比**整局胜负预测准确率**——只看「标签更好学」会得出偏向稠密标签的结论。
 *
 * 切分一律按「局」做（一局的全部决策只落在一侧），否则同一局的相邻决策会同时进训练与验收。
 */
import { Faction } from 'sgsoffline-shared'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import {
    ACTION_FEATURES, ACTION_WEIGHTS, NON_NEGATIVE_VALUE_DIMS, VALUE_FEATURES, VALUE_WEIGHTS, valueFeatures,
} from '../../src/engine/ai-value'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { DENSE_HORIZON, denseLabels } from './value-dense-label'
import { accuracy, fitLogistic, logLoss, splitByGame, type FitSample } from './value-fit'
import { collectTraceGames, type TraceRow } from './value-trace-samples'

const argv = process.argv.slice(2)
const traceArg = argv
    .filter((item) => item.startsWith('--traces='))
    .map((item) => item.slice('--traces='.length))
    .pop()
const ACTION_MODE = argv.includes('--action')
const DENSE_MODE = argv.includes('--dense')
const FAST = argv.includes('--fast')
const games = Number(argv.find((item) => !item.startsWith('--')) ?? 200)
const VALUE_DIM = VALUE_FEATURES.length

if (FAST) {
    // 与 _value-calibrate / arena 同一套开关：完整搜索单局 2 分钟起，凑样本量必须关搜索
    const experiments = {
        macro_pimc: false, play_rollout: false, value_prior: false,
        respond_rollout: false, negate_rollout: false,
    }
    const errors = loadPatchBank({
        warm: { id: 'value-train-fast', rules: [], experiments },
        cool: { id: 'value-train-fast', rules: [], experiments },
    })
    if (errors.length > 0) {
        console.error('快速模式补丁校验失败：')
        for (const error of errors) console.error(`  - ${error}`)
        process.exit(2)
    }
}

type Sample = FitSample

/** 一局：行序保留，胜负已知；稠密标签与按局切分都要它 */
interface GameTrace {
    rows: TraceRow[]
    winner: string | null
}

function collectLive(count: number): GameTrace[] {
    const out: GameTrace[] = []
    let skipped = 0
    for (let i = 0; i < count; i++) {
        const seed = 5000 + i
        const humanFaction = i % 2 === 0 ? Faction.WARM : Faction.COOL
        const rows: TraceRow[] = []
        const result = runSelfPlayGame(seed, humanFaction, {
            maxSteps: 60000,
            // 现场采样只采标签，动作特征另走 --traces 轨迹（那里才有 actionPrior 列）
            onDecision: (trace) => {
                if (trace.play && trace.prior) {
                    rows.push({ x: trace.prior, action: trace.actionPrior, faction: trace.faction })
                }
            },
        })
        if (!result.ok || !result.winner) {
            skipped++
            continue
        }
        out.push({ rows, winner: result.winner })
        if ((i + 1) % 20 === 0) {
            console.log(`自对弈 ${i + 1}/${count} 局，样本 ${out.reduce((s, g) => s + g.rows.length, 0)}，跳过 ${skipped}`)
        }
    }
    return out
}

function collectTraces(target: string): GameTrace[] {
    const gamesOut = collectTraceGames(target)
    const rows = gamesOut.reduce((s, g) => s + g.parsed.rows.length, 0)
    const withoutAction = gamesOut.reduce((s, g) => s + g.parsed.withoutAction, 0)
    const withoutResult = gamesOut.filter((g) => g.parsed.withoutResult).length
    console.log(`轨迹采样：${gamesOut.length} 个文件，决策行 ${rows}，缺动作特征 ${withoutAction} 行，` +
        `无终局标签 ${withoutResult} 个文件`)
    return gamesOut
        .filter((g) => g.parsed.winner)
        .map((g) => ({ rows: g.parsed.rows, winner: g.parsed.winner }))
}

/** 按局切分：偶数局训练、奇数局验收 */
function split(gamesIn: GameTrace[]): { train: GameTrace[]; holdout: GameTrace[] } {
    const train: GameTrace[] = []
    const holdout: GameTrace[] = []
    gamesIn.forEach((game, index) => (index % 2 === 0 ? train : holdout).push(game))
    return { train, holdout }
}

/**
 * 现场采样（带 seed 的扁平行），只给 `--holdout` 用。
 *
 * 为什么不用 `collectLive` 的 `trace.prior`：那份 prior 由 `selfplay-step` 在**行动前**算，
 * 但它先按 WARM 算一次、只有「人类没动、AI 动了」的分支才改算成 COOL。
 * 人类坐冷色时，冷色的每一步都带着暖色视角的特征却挂着冷色标签——按局看是系统性错标，
 * 按行看是噪声。这里在 `onSnapshot`（动作前局面）当场把两方视角都算出来，按行动方取，
 * 视角与标签必定一致。
 */
interface LiveSample extends FitSample {
    seed: number
}

function collectLiveSamples(count: number): LiveSample[] {
    const out: LiveSample[] = []
    for (let i = 0; i < count; i++) {
        const seed = 5000 + i
        const humanFaction = i % 2 === 0 ? Faction.WARM : Faction.COOL
        let snap: { warm: number[]; cool: number[] } | null = null
        const rows: Array<{ x: number[]; faction: string }> = []
        const result = runSelfPlayGame(seed, humanFaction, {
            maxSteps: 60000,
            onSnapshot: (state) => {
                snap = {
                    warm: valueFeatures(state, Faction.WARM),
                    cool: valueFeatures(state, Faction.COOL),
                }
            },
            onDecision: (trace) => {
                if (!trace.play || !snap) return
                const faction = String(trace.faction ?? '')
                const x = faction === String(Faction.WARM) ? snap.warm : snap.cool
                rows.push({ x, faction })
            },
        })
        if (!result.ok || !result.winner) continue
        for (const row of rows) {
            out.push({ seed, x: row.x, y: row.faction === String(result.winner) ? 1 : 0 })
        }
    }
    return out
}

/** 整局胜负 -> (x, y) 样本 */
function outcomeSamples(gamesIn: GameTrace[]): Sample[] {
    const samples: Sample[] = []
    for (const game of gamesIn) {
        for (const row of game.rows) {
            if (!row.faction) continue
            samples.push({ x: row.x, y: row.faction === game.winner ? 1 : 0 })
        }
    }
    return samples
}

/** 稠密标签 -> (x, y) 样本；末尾不足前视窗口的行丢掉 */
function denseSamples(gamesIn: GameTrace[]): { samples: Sample[]; dropped: number; ties: number } {
    const samples: Sample[] = []
    let dropped = 0
    let ties = 0
    for (const game of gamesIn) {
        const labeled = denseLabels(game.rows.map((row) => row.x), VALUE_FEATURES, DENSE_HORIZON)
        dropped += labeled.dropped
        ties += labeled.ties
        game.rows.forEach((row, index) => {
            const y = labeled.labels[index]
            if (y === null || y === undefined) return
            samples.push({ x: row.x, y })
        })
    }
    return { samples, dropped, ties }
}

/**
 * 桥接指标：模型能不能判断这一局谁赢。
 * 每条决策算一个「我方胜率」，按行动方分两堆取均值，均值高的一方判为胜者。
 * 两个模型（胜负标签 / 稠密标签）都在同一批 holdout 局上用这个口径比，才谈得上公平。
 */
function gameAccuracy(gamesIn: GameTrace[], weights: number[]): { hits: number; total: number } {
    let hits = 0
    let total = 0
    for (const game of gamesIn) {
        const sum: Record<string, { s: number; n: number }> = {}
        for (const row of game.rows) {
            if (!row.faction) continue
            const p = 1 / (1 + Math.exp(-row.x.reduce((acc, value, index) => acc + (weights[index] ?? 0) * value, 0)))
            const slot = (sum[row.faction] ??= { s: 0, n: 0 })
            slot.s += p
            slot.n += 1
        }
        const mean = (faction: string) => (sum[faction]?.n ? sum[faction].s / sum[faction].n : 0)
        const warmMean = mean('warm')
        const coolMean = mean('cool')
        const guess = warmMean >= coolMean ? 'warm' : 'cool'
        total += 1
        if (guess === game.winner) hits += 1
    }
    return { hits, total }
}

function report(samples: Sample[], weights: number[]): void {
    console.log(`准确率 ${(accuracy(samples, weights) * 100).toFixed(2)}%，` +
        `logloss ${logLoss(samples, weights).toFixed(4)}`)
    const names = ACTION_MODE ? [...VALUE_FEATURES, ...ACTION_FEATURES] : [...VALUE_FEATURES]
    const means = new Array<number>(names.length).fill(0)
    for (const sample of samples) {
        for (let k = 0; k < names.length; k++) means[k] += sample.x[k]
    }
    console.log('特征均值：' + names.map((name, k) =>
        `${name}=${(means[k] / samples.length).toFixed(3)}`).join(' '))
    console.log('--- WEIGHTS JSON ---')
    console.log(JSON.stringify(weights.map((w) => Number(w.toFixed(4)))))
}

const allGames = traceArg ? collectTraces(traceArg) : collectLive(games)

if (DENSE_MODE) {
    const { train, holdout } = split(allGames)
    const trainDense = denseSamples(train)
    const holdoutSamples = holdout.map((game) => game).length
    console.log('')
    console.log(`稠密标签（前视 ${DENSE_HORIZON} 个决策）：train ${trainDense.samples.length} 行 / ` +
        `holdout ${holdoutSamples} 局，末尾丢弃 ${trainDense.dropped} 行、持平 ${trainDense.ties} 行`)
    if (trainDense.samples.length < 200 || holdout.length < 8) {
        console.log('结论：样本不足，稠密标签先不用。加大 --games / 轨迹批次再试。')
        process.exit(0)
    }
    const denseWeights = fitLogistic(trainDense.samples, {
        init: [...VALUE_WEIGHTS],
        nonNegative: NON_NEGATIVE_VALUE_DIMS,
    })
    const baseRate = trainDense.samples.reduce((s, sample) => s + sample.y, 0) / trainDense.samples.length
    const constant = logLoss(trainDense.samples, [Math.log(baseRate / (1 - baseRate)), ...new Array(VALUE_DIM - 1).fill(0)])
    console.log(`稠密标签：常数基线 logloss ${constant.toFixed(4)}，拟合后 ` +
        `${logLoss(trainDense.samples, denseWeights).toFixed(4)}（训练集）`)
    report(trainDense.samples, denseWeights)

    // 桥接：同一批 holdout 局，两个模型都比「猜这局谁赢」
    const holdoutOutcome = outcomeSamples(holdout)
    const outcomeWeights = fitLogistic(outcomeSamples(train), {
        init: [...VALUE_WEIGHTS],
        nonNegative: NON_NEGATIVE_VALUE_DIMS,
    })
    const outcomeScore = gameAccuracy(holdout, outcomeWeights)
    const denseScore = gameAccuracy(holdout, denseWeights)
    console.log('')
    console.log(`桥接（holdout ${holdout.length} 局，中位口径：逐局判胜负）`)
    console.log(`  胜负标签模型 ${outcomeScore.hits}/${outcomeScore.total}` +
        ` (${(outcomeScore.hits / Math.max(1, outcomeScore.total) * 100).toFixed(1)}%)，` +
        `holdout logloss ${logLoss(holdoutOutcome, outcomeWeights).toFixed(4)}`)
    console.log(`  稠密标签模型 ${denseScore.hits}/${denseScore.total}` +
        ` (${(denseScore.hits / Math.max(1, denseScore.total) * 100).toFixed(1)}%)，` +
        `holdout logloss ${logLoss(holdoutOutcome, denseWeights).toFixed(4)}`)
    if (denseScore.hits <= outcomeScore.hits) {
        console.log('结论：稠密标签在「判整局胜负」上不如胜负标签，不替换权重（继续保持现值）。')
        process.exit(0)
    }
    console.log('结论：稠密标签桥接更好 —— 可作为下一轮 value_prior 的候选权重，需再过 `--arena` 才算数。')
    process.exit(0)
}

const samples = ACTION_MODE
    ? allGames.flatMap((game) => game.rows
        .filter((row) => row.action && row.action.length === ACTION_FEATURES.length && row.faction)
        .map((row) => ({ x: [...row.x, ...(row.action ?? [])], y: row.faction === game.winner ? 1 : 0 })))
    : outcomeSamples(allGames)

if (samples.length === 0) {
    console.error('没有可用样本')
    process.exit(1)
}

if (!ACTION_MODE) {
    // --holdout：34 维（含公开信息扩展包）与 15 维基线在**同一批 holdout 局**上比 log-loss。
    // 不加这个开关时只做全量拟合并打印权重，看不到「多了 19 维到底值不值」。
    if (argv.includes('--holdout')) {
        // 分层按局切分：按 seed 分组、按胜负各取一半。按奇偶切会和「人类坐哪边」串线
        // （collectLive 里 humanFaction = i % 2），训练集与验收集的阵营分布因此不重叠。
        const foldArg = argv.find((item) => item.startsWith('--folds='))
        const FOLDS = Math.max(1, Number(foldArg?.slice('--folds='.length) ?? 1) || 1)
        const cacheArg = argv.find((item) => item.startsWith('--cache='))
        const cachePath = cacheArg?.slice('--cache='.length)
        let live: LiveSample[]
        if (cachePath && existsSync(cachePath)) {
            live = JSON.parse(readFileSync(cachePath, 'utf8')) as LiveSample[]
            console.log(`复用样本 ${cachePath}（${live.length} 行）`)
        } else {
            live = collectLiveSamples(games)
            if (cachePath && live.length > 0) {
                writeFileSync(cachePath, JSON.stringify(live.map((row) => ({
                    seed: row.seed, y: row.y, x: row.x.map((v) => Number(v.toFixed(4))),
                }))))
            }
        }
        if (live.length === 0) {
            console.log('结论：没有采到样本。')
            process.exit(0)
        }
        const BASE_DIM = 15
        const pick = (rows: LiveSample[], dim: number): Sample[] =>
            rows.filter((row) => row.x.length === VALUE_DIM).map((row) => ({ x: row.x.slice(0, dim), y: row.y }))
        if (FOLDS > 1) {
            // 反复切分：一次 2.26% 可能只是切法运气，按局分层轮换 holdout 取均值再看
            const seeds = [...new Set(live.map((row) => row.seed))].sort((a, b) => a - b)
            const outcomeOf = new Map<number, number>()
            for (const row of live) outcomeOf.set(row.seed, row.y)
            const buckets = new Map<number, number[]>()
            for (const seed of seeds) {
                const key = outcomeOf.get(seed) ?? 0
                const list = buckets.get(key) ?? []
                list.push(seed)
                buckets.set(key, list)
            }
            const foldOf = new Map<number, number>()
            for (const list of buckets.values()) {
                list.forEach((seed, index) => foldOf.set(seed, index % FOLDS))
            }
            const gains: number[] = []
            const baseLosses: number[] = []
            for (let fold = 0; fold < FOLDS; fold++) {
                const trainRows = live.filter((row) => foldOf.get(row.seed) !== fold)
                const holdRows = live.filter((row) => foldOf.get(row.seed) === fold)
                if (holdRows.length < 200) continue
                const fit15 = fitLogistic(pick(trainRows, BASE_DIM), {
                    init: VALUE_WEIGHTS.slice(0, BASE_DIM),
                    nonNegative: NON_NEGATIVE_VALUE_DIMS.filter((i) => i < BASE_DIM),
                })
                const fitFull = fitLogistic(pick(trainRows, VALUE_DIM), {
                    init: [...VALUE_WEIGHTS], nonNegative: NON_NEGATIVE_VALUE_DIMS,
                })
                const h15 = logLoss(pick(holdRows, BASE_DIM), fit15)
                const hFull = logLoss(pick(holdRows, VALUE_DIM), fitFull)
                const base = logLoss(pick(holdRows, BASE_DIM), VALUE_WEIGHTS.slice(0, BASE_DIM))
                baseLosses.push(base)
                gains.push((h15 - hFull) / h15)
                console.log(`  折 ${fold + 1}/${FOLDS}：holdout ${holdRows.length} 行，` +
                    `现值 ${base.toFixed(4)} / 15 维 ${h15.toFixed(4)} / 34 维 ${hFull.toFixed(4)}，` +
                    `扩展包 ${((h15 - hFull) / h15 * 100).toFixed(2)}%`)
            }
            const avg = gains.reduce((s, g) => s + g, 0) / Math.max(1, gains.length)
            const spread = Math.sqrt(gains.reduce((s, g) => s + (g - avg) ** 2, 0) / Math.max(1, gains.length - 1))
            const se = spread / Math.sqrt(Math.max(1, gains.length))
            console.log(`平均值：扩展包相对 15 维 ${(avg * 100).toFixed(2)}%` +
                `（折间 sd ${(spread * 100).toFixed(2)}%，均值标准误 ${(se * 100).toFixed(2)}%）`)
            const positive = gains.filter((g) => g > 0).length
            console.log(avg - 1.96 * se > 0 && avg >= 0.02
                ? `结论：${FOLDS} 折均值 ${(avg * 100).toFixed(2)}% 稳定为正 —— 记为候选权重，下一步是成对 A/B。`
                : `结论：${FOLDS} 折均值 ${(avg * 100).toFixed(2)}%（${positive}/${gains.length} 折为正）不足以稳定过 2% 门 —— 权重保持全 0。`)
            process.exit(0)
        }
        const sliced = splitByGame(live)
        const train15 = pick(sliced.train, BASE_DIM)
        const hold15Rows = pick(sliced.holdout, BASE_DIM)
        const trainFull = pick(sliced.train, VALUE_DIM)
        const holdFullRows = pick(sliced.holdout, VALUE_DIM)
        const trainGames = new Set(sliced.train.map((row) => row.seed)).size
        const holdGames = new Set(sliced.holdout.map((row) => row.seed)).size
        console.log(`holdout 切分：train ${trainGames} 局 / holdout ${holdGames} 局，` +
            `行数 ${trainFull.length} / ${holdFullRows.length}`)
        if (trainFull.length < 400 || holdFullRows.length < 200) {
            console.log('结论：样本不足（train ≥400、holdout ≥200 行），先加大 --games。')
            process.exit(0)
        }
        const baseWeights = VALUE_WEIGHTS.slice(0, BASE_DIM)
        const fit15 = fitLogistic(train15, { init: [...baseWeights], nonNegative: NON_NEGATIVE_VALUE_DIMS.filter((i) => i < BASE_DIM) })
        const fitFull = fitLogistic(trainFull, { init: [...VALUE_WEIGHTS], nonNegative: NON_NEGATIVE_VALUE_DIMS })
        const holdBase = logLoss(hold15Rows, baseWeights)
        const holdCal15 = logLoss(hold15Rows, fit15)
        const holdCalFull = logLoss(holdFullRows, fitFull)
        if (argv.includes('--debug')) {
            const yMean = (rows: Sample[]) => rows.reduce((s, r) => s + r.y, 0) / Math.max(1, rows.length)
            const acc = (rows: Sample[], w: readonly number[]) => rows.filter((r) =>
                (r.x.reduce((s, v, i) => s + v * (w[i] ?? 0), 0) > 0 ? 1 : 0) === r.y).length / Math.max(1, rows.length)
            console.log(`  [debug] y 均值 train=${yMean(trainFull).toFixed(3)} holdout=${yMean(holdFullRows).toFixed(3)}`
                + `  现值准确率 train=${(acc(trainFull, VALUE_WEIGHTS) * 100).toFixed(1)}%`
                + ` holdout=${(acc(holdFullRows, VALUE_WEIGHTS) * 100).toFixed(1)}%`)
        }
        console.log(`  现值 15 维权重：holdout log-loss ${holdBase.toFixed(4)}`)
        console.log(`  15 维重拟合  ：holdout log-loss ${holdCal15.toFixed(4)}` +
            `（相对现值 ${((holdBase - holdCal15) / holdBase * 100).toFixed(2)}%）`)
        console.log(`  34 维重拟合  ：holdout log-loss ${holdCalFull.toFixed(4)}` +
            `（相对现值 ${((holdBase - holdCalFull) / holdBase * 100).toFixed(2)}%，` +
            `相对 15 维 ${((holdCal15 - holdCalFull) / holdCal15 * 100).toFixed(2)}%）`)
        const gain = (holdCal15 - holdCalFull) / holdCal15
        console.log(gain >= 0.02
            ? `结论：扩展包过门（相对 15 维 ${(gain * 100).toFixed(2)}% ≥ 2%）—— 记为候选权重，还要过成对 A/B。`
            : `结论：扩展包未过门（相对 15 维 ${(gain * 100).toFixed(2)}% < 2%）—— 权重保持全 0。`)
        console.log('--- 34 维 WEIGHTS JSON ---')
        console.log(JSON.stringify(fitFull.map((w) => Number(w.toFixed(4)))))
        process.exit(0)
    }
    // 12 维口径：全量拟合并打印，供人工判断是否替换 VALUE_WEIGHTS
    const weights = fitLogistic(samples, {
        init: [...VALUE_WEIGHTS],
        nonNegative: NON_NEGATIVE_VALUE_DIMS,
    })
    report(samples, weights)
    process.exit(0)
}

// 动作条件口径：必须在同一批行上与 12 维基线对比，多出来的 6 维才有意义
const ACTION_GATE = 0.02
const MIN_HOLDOUT = 80
const { train: actionTrain, holdout: actionHoldout } = split(allGames)
const actionTrainRows = actionTrain.flatMap((game) => game.rows
    .filter((row) => row.action && row.action.length === ACTION_FEATURES.length && row.faction)
    .map((row) => ({ x: [...row.x, ...(row.action ?? [])], y: row.faction === game.winner ? 1 : 0 })))
const actionHoldoutRows = actionHoldout.flatMap((game) => game.rows
    .filter((row) => row.action && row.action.length === ACTION_FEATURES.length && row.faction)
    .map((row) => ({ x: [...row.x, ...(row.action ?? [])], y: row.faction === game.winner ? 1 : 0 })))
if (actionTrainRows.length === 0 || actionHoldoutRows.length < MIN_HOLDOUT) {
    console.log(`结论：样本不足（holdout ${actionHoldoutRows.length} < ${MIN_HOLDOUT}），动作特征保持全 0。`)
    process.exit(0)
}
const baseRows = {
    train: actionTrainRows.map((sample) => ({ x: sample.x.slice(0, VALUE_DIM), y: sample.y })),
    holdout: actionHoldoutRows.map((sample) => ({ x: sample.x.slice(0, VALUE_DIM), y: sample.y })),
}
const baseline = fitLogistic(baseRows.train, {
    init: [...VALUE_WEIGHTS],
    nonNegative: NON_NEGATIVE_VALUE_DIMS,
})
const withAction = fitLogistic(actionTrainRows, {
    init: [...VALUE_WEIGHTS, ...ACTION_WEIGHTS],
    nonNegative: NON_NEGATIVE_VALUE_DIMS,
})
const holdBase = logLoss(baseRows.holdout, baseline)
const holdAction = logLoss(actionHoldoutRows, withAction)
const relative = (holdBase - holdAction) / holdBase
console.log('')
console.log(`样本：train ${actionTrainRows.length} / holdout ${actionHoldoutRows.length}（18 维，动作特征 ${ACTION_FEATURES.join('/')}）`)
console.log(`12 维基线 holdout log-loss ${holdBase.toFixed(4)}（准确率 ${(accuracy(baseRows.holdout, baseline) * 100).toFixed(2)}%）`)
console.log(`18 维拟合 holdout log-loss ${holdAction.toFixed(4)}（准确率 ${(accuracy(actionHoldoutRows, withAction) * 100).toFixed(2)}%）`)
console.log(`相对改善 ${(relative * 100).toFixed(3)}%`)
if (relative < ACTION_GATE) {
    console.log(`结论：改善未达 ${(ACTION_GATE * 100).toFixed(1)}%，ACTION_WEIGHTS 保持全 0（推理行为不变）。`)
    process.exit(0)
}
console.log('--- ACTION_WEIGHTS JSON ---')
console.log(JSON.stringify(withAction.slice(VALUE_DIM).map((w) => Number(w.toFixed(4)))))
