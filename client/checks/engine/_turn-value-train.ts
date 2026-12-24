/**
 * 回合级价值基线：把 selfplay:review 轨迹按回合聚合后，训练一个线性模型，
 * 在按局切分的 holdout 上与「同批数据的单步线性模型」比较 log-loss / 校准。
 *
 * 用法：
 *   npm run train:turn -- --traces=.batch/review-7001b/traces
 *   npm run train:turn                      # 自动扫 .batch/<批次>/traces
 *   npm run train:turn -- --traces=dirA,dirB --json --out=.batch/turn-value-baseline.json
 *
 * 这是 P2 数据管线的基线：先回答「回合级样本在 holdout 上是否比单步样本更好学」，
 * 再决定是否换非线性模型；不回写任何权重、不改决策。
 */
import { writeFileSync } from 'node:fs'
import {
    collectTurnTraceGames, defaultTraceTargets, metricsOf, type TurnTraceGame,
} from './turn-trace-samples'
import { accuracy, fitLogistic, logLoss, type FitSample } from './value-fit'
import { fitGbdt, predictGbdt } from './value-nonlinear'
import { VALUE_FEATURES } from '../../src/engine/ai-value'

function sigmoid(z: number): number {
    return 1 / (1 + Math.exp(-z))
}

function dot(weights: number[], x: number[]): number {
    let sum = 0
    for (let i = 0; i < x.length; i++) sum += (weights[i] ?? 0) * x[i]
    return sum
}

function metricOfRows(rows: FitSample[], weights: number[]) {
    const predictions = rows.map((row) => sigmoid(dot(weights, row.x)))
    return metricsOf(predictions, rows.map((row) => row.y))
}

const argv = process.argv.slice(2)
const traceArg = argv.find((item) => item.startsWith('--traces='))
const explicitTargets = traceArg
    ? traceArg.slice('--traces='.length).split(',').map((item) => item.trim()).filter(Boolean)
    : []
const targets = explicitTargets.length > 0 ? explicitTargets : defaultTraceTargets()
const json = argv.includes('--json')
const nonlinear = argv.includes('--nonlinear')
const turnOutcome = argv.includes('--turn-outcome')
const treesArg = argv.find((item) => item.startsWith('--trees='))
const depthArg = argv.find((item) => item.startsWith('--depth='))
const gbdtTrees = treesArg ? Number(treesArg.slice('--trees='.length)) : 48
const gbdtDepth = depthArg ? Number(depthArg.slice('--depth='.length)) : 3
const outArg = argv.find((item) => item.startsWith('--out='))
const outPath = outArg ? outArg.slice('--out='.length) : undefined

if (targets.length === 0) {
    console.error('没有找到轨迹目录（先跑 selfplay:review 生成 traces/，或传 --traces=<dir>）')
    process.exit(2)
}

const allGames: TurnTraceGame[] = collectTurnTraceGames(targets)
const games = allGames.filter((game) => game.winner && game.rows.length > 0)
const withoutResult = allGames.filter((game) => game.withoutResult).length
const rowSamples = games.flatMap((game) => game.rows)
const turnSamples = games.flatMap((game) => game.turns)
if (rowSamples.length === 0 || turnSamples.length === 0) {
    console.error(`轨迹里没有可用样本：${allGames.length} 个文件，${withoutResult} 个没有终局标签`)
    process.exit(2)
}
const dim = rowSamples[0].x.length
const gameBySeed = new Map(games.map((game) => [game.seed, game]))

// 按局切分：必须按「局」而不是按行切（同一局既有赢家阵营的行也有输家阵营的行）。
// 与 splitByGame 同口径按胜负分层：同一胜负的局按种子排序后交替分配，让两侧基准率对齐。
const trainGames: TurnTraceGame[] = []
const holdoutGames: TurnTraceGame[] = []
for (const winner of [...new Set(games.map((game) => game.winner))].sort()) {
    games
        .filter((game) => game.winner === winner)
        .sort((a, b) => a.seed - b.seed)
        .forEach((game, index) => (index % 2 === 0 ? trainGames : holdoutGames).push(game))
}
const rowTrain = trainGames.flatMap((game) => game.rows)
const rowHoldout = holdoutGames.flatMap((game) => game.rows)
const turnTrain = trainGames.flatMap((game) => game.turns)
const turnHoldout = holdoutGames.flatMap((game) => game.turns)
const rowWeights = fitLogistic(rowTrain, { l2: 1e-3, maxRounds: 400 })
const turnWeights = fitLogistic(turnTrain, { l2: 1e-3, maxRounds: 400 })
const baseRate = rowTrain.reduce((sum, row) => sum + row.y, 0) / Math.max(1, rowTrain.length)

// 同一批 holdout 行上比较：单步模型逐行预测；回合模型用所属回合的特征预测，再展开到行
const holdoutRowPredictions = rowHoldout.map((row) => sigmoid(dot(rowWeights, row.x)))
const holdoutTurnPredictions = rowHoldout.map((row) => {
    const game = gameBySeed.get(row.seed)
    const turn = game?.turns[row.turnIndex]
    return turn ? sigmoid(dot(turnWeights, turn.x)) : 0.5
})
const holdoutLabels = rowHoldout.map((row) => row.y)
const rowRowMetrics = metricsOf(holdoutRowPredictions, holdoutLabels)
const turnRowMetrics = metricsOf(holdoutTurnPredictions, holdoutLabels)
const constantMetrics = metricsOf(holdoutLabels.map(() => baseRate), holdoutLabels)

const turnTurnMetrics = metricsOf(
    turnHoldout.map((sample) => sigmoid(dot(turnWeights, sample.x))),
    turnHoldout.map((sample) => sample.y),
)

// 按局看差值的符号：逐局平均 logloss（单步模型 vs 回合模型预测展开到行）
const perGame: Array<{ seed: number; rows: number; rowModel: number; turnModel: number; delta: number }> = []
for (const game of [...holdoutGames].sort((a, b) => a.seed - b.seed)) {
    let rowSum = 0
    let turnSum = 0
    let count = 0
    for (const row of game.rows) {
        const pRow = sigmoid(dot(rowWeights, row.x))
        const turn = game.turns[row.turnIndex]
        const pTurn = turn ? sigmoid(dot(turnWeights, turn.x)) : 0.5
        rowSum += row.y === 1 ? -Math.log(Math.max(1e-9, pRow)) : -Math.log(Math.max(1e-9, 1 - pRow))
        turnSum += row.y === 1 ? -Math.log(Math.max(1e-9, pTurn)) : -Math.log(Math.max(1e-9, 1 - pTurn))
        count++
    }
    if (count > 0) {
        perGame.push({
            seed: game.seed, rows: count,
            rowModel: rowSum / count, turnModel: turnSum / count,
            delta: (turnSum - rowSum) / count,
        })
    }
}
const turnWins = perGame.filter((game) => game.delta < 0).length
const turnLosses = perGame.filter((game) => game.delta > 0).length
const meanDelta = perGame.length > 0 ? perGame.reduce((sum, game) => sum + game.delta, 0) / perGame.length : 0

let nonlinearReport: Record<string, unknown> | undefined
if (nonlinear) {
    const linearTrainLogits = turnTrain.map((sample) => dot(turnWeights, sample.x))
    const model = fitGbdt(turnTrain, { trees: gbdtTrees, depth: gbdtDepth, learningRate: 0.08, minLeaf: 40, thresholds: 6, initLogits: linearTrainLogits })
    const turnPreds = turnHoldout.map((sample) => predictGbdt(model, sample.x, dot(turnWeights, sample.x)))
    const rowPreds = rowHoldout.map((row) => {
        const turn = gameBySeed.get(row.seed)?.turns[row.turnIndex]
        return turn ? predictGbdt(model, turn.x, dot(turnWeights, turn.x)) : 0.5
    })
    const extraOf = (sample: (typeof turnTrain)[number]) => [...(sample.actionX ?? []), ...(sample.targetX ?? [])]
    const hasExtra = (sample: (typeof turnTrain)[number]) => !!(sample.actionX?.length || sample.targetX?.length)
    const actionTurnsTrain = turnTrain.filter(hasExtra)
    const actionTurnsHoldout = turnHoldout.filter(hasExtra)
    const actionModel = actionTurnsTrain.length > 50
        ? fitGbdt(
            actionTurnsTrain.map((sample) => ({ x: [...sample.x, ...extraOf(sample)], y: sample.y })),
            { trees: gbdtTrees, depth: gbdtDepth, learningRate: 0.08, minLeaf: 40, thresholds: 6, initLogits: actionTurnsTrain.map((sample) => dot(turnWeights, sample.x)) },
        )
        : null
    const actionTurnPreds = actionModel
        ? actionTurnsHoldout.map((sample) => predictGbdt(actionModel, [...sample.x, ...extraOf(sample)], dot(turnWeights, sample.x)))
        : []
    const actionBasePreds = actionTurnsHoldout.map((sample) => predictGbdt(model, sample.x, dot(turnWeights, sample.x)))
    const topGains = model.featureGains
        .map((gain, index) => ({ name: VALUE_FEATURES[index] ?? String(index), gain }))
        .sort((a, b) => b.gain - a.gain)
        .slice(0, 8)
    nonlinearReport = {
        config: { trees: gbdtTrees, depth: gbdtDepth, learningRate: 0.08, minLeaf: 40, thresholds: 6, init: 'linear' },
        onTurnLevel: metricsOf(turnPreds, turnHoldout.map((sample) => sample.y)),
        onRowLevel: metricsOf(rowPreds, holdoutLabels),
        actionAugmented: actionModel
            ? {
                turns: actionTurnsHoldout.length,
                withTarget: actionTurnsHoldout.filter((sample) => !!sample.targetX?.length).length,
                baseOnSubset: metricsOf(actionBasePreds, actionTurnsHoldout.map((sample) => sample.y)),
                onTurnLevel: metricsOf(actionTurnPreds, actionTurnsHoldout.map((sample) => sample.y)),
            }
            : null,
        topGains,
    }
}

let turnOutcomeReport: Record<string, unknown> | undefined
if (turnOutcome) {
    const hasOutcome = (sample: (typeof turnTrain)[number]) =>
        Array.isArray(sample.turnOutcomeX) && sample.turnOutcomeX.length === 8
    const outcomeTrain = turnTrain.filter(hasOutcome)
    const outcomeHoldout = turnHoldout.filter(hasOutcome)
    const basePreds = outcomeHoldout.map((sample) => sigmoid(dot(turnWeights, sample.x)))
    const baseMetrics = metricsOf(basePreds, outcomeHoldout.map((sample) => sample.y))
    const withOutcome = (sample: (typeof turnTrain)[number]) => ({
        x: [...sample.x, ...(sample.turnOutcomeX ?? [])], y: sample.y,
    })
    const deltaTrain = outcomeTrain.map(withOutcome)
    const deltaHoldout = outcomeHoldout.map(withOutcome)
    const deltaFit = deltaTrain.length > 20
        ? fitLogistic(deltaTrain, {
            l2: 1e-3, maxRounds: 400,
            init: [...turnWeights, ...new Array(8).fill(0)],
        })
        : null
    const deltaLinearPreds = deltaFit
        ? deltaHoldout.map((row) => sigmoid(dot(deltaFit, row.x)))
        : []
    const linearMetrics = deltaFit ? metricsOf(deltaLinearPreds, outcomeHoldout.map((sample) => sample.y)) : null
    let gbdtMetrics: ReturnType<typeof metricsOf> | null = null
    if (deltaFit && deltaTrain.length > 50) {
        const model = fitGbdt(deltaTrain, {
            trees: gbdtTrees, depth: gbdtDepth, learningRate: 0.08, minLeaf: 40, thresholds: 6,
            initLogits: deltaTrain.map((row) => dot(deltaFit, row.x)),
        })
        gbdtMetrics = metricsOf(
            deltaHoldout.map((row) => predictGbdt(model, row.x, dot(deltaFit, row.x))),
            outcomeHoldout.map((sample) => sample.y),
        )
    }
    const improvement = linearMetrics ? (baseMetrics.logLoss - linearMetrics.logLoss) / baseMetrics.logLoss : null
    turnOutcomeReport = {
        available: { train: outcomeTrain.length, holdout: outcomeHoldout.length, total: turnTrain.length + turnHoldout.length },
        base: baseMetrics,
        linear: linearMetrics ? {
            ...linearMetrics,
            weights: deltaFit ? deltaFit.slice(turnWeights.length) : [],
        } : null,
        gbdt: gbdtMetrics,
        relativeLogLossImprovement: improvement,
        gate: { requiredRelativeImprovement: 0.02, pass: improvement !== null && improvement >= 0.02 },
    }
}

const payload = {
    schema: 1, kind: 'turn-value-baseline',
    targets, files: allGames.length, games: games.length, withoutResult,
    rows: rowSamples.length, turns: turnSamples.length, dim,
    train: { rows: rowTrain.length, turns: turnTrain.length, games: trainGames.length },
    holdout: { rows: rowHoldout.length, turns: turnHoldout.length, games: holdoutGames.length },
    baseRate, weights: { row: rowWeights, turn: turnWeights },
    metrics: {
        constant: constantMetrics,
        rowModel: { onRowLevel: rowRowMetrics, onTurnLevel: metricOfRows(turnHoldout, turnWeights) },
        turnModel: { onRowLevel: turnRowMetrics, onTurnLevel: turnTurnMetrics },
        deltaLogLossRowLevel: turnRowMetrics.logLoss - rowRowMetrics.logLoss,
        ...(nonlinearReport ? { nonlinear: nonlinearReport } : {}),
        ...(turnOutcomeReport ? { turnOutcome: turnOutcomeReport } : {}),
    },
    perGame: {
        games: perGame.length, turnModelWins: turnWins, turnModelLosses: turnLosses,
        meanDeltaLogLoss: meanDelta,
    },
    holdoutLogLossRowModelFit: logLoss(rowHoldout, rowWeights),
    holdoutLogLossTurnModelFit: logLoss(turnHoldout, turnWeights),
    holdoutAccuracyRowModelFit: accuracy(rowHoldout, rowWeights),
}

const render = (value: number, digits = 4) => Number.isFinite(value) ? value.toFixed(digits) : 'NaN'
if (outPath) writeFileSync(outPath, `${JSON.stringify(payload, null, 1)}\n`)
if (json) {
    if (outPath) console.log(`已写入 ${outPath}`)
    else process.stdout.write(`${JSON.stringify(payload)}\n`)
} else {
    console.log(`回合级价值基线：${allGames.length} 个轨迹文件（${games.length} 局有效，${withoutResult} 局无终局）`)
    console.log(`样本：单步行 ${rowSamples.length}，回合 ${turnSamples.length}，特征 ${dim} 维；`
        + `train ${rowTrain.length} 行 / ${turnTrain.length} 回合（${trainGames.length} 局），`
        + `holdout ${rowHoldout.length} 行 / ${turnHoldout.length} 回合（${holdoutGames.length} 局）`)
    console.log(`常数基线：logLoss ${render(constantMetrics.logLoss)}，准确率 ${render(constantMetrics.accuracy)}，ECE ${render(constantMetrics.ece)}`)
    console.log('单步线性（行级 holdout）：'
        + `logLoss ${render(rowRowMetrics.logLoss)}，准确率 ${render(rowRowMetrics.accuracy)}，`
        + `Brier ${render(rowRowMetrics.brier)}，ECE ${render(rowRowMetrics.ece)}`)
    console.log('回合线性（行级 holdout）：'
        + `logLoss ${render(turnRowMetrics.logLoss)}，准确率 ${render(turnRowMetrics.accuracy)}，`
        + `Brier ${render(turnRowMetrics.brier)}，ECE ${render(turnRowMetrics.ece)}`
        + `（回合级 logLoss ${render(turnTurnMetrics.logLoss)} / 准确率 ${render(turnTurnMetrics.accuracy)}）`)
    console.log(`差值（回合 − 单步，行级 logLoss）：${render(turnRowMetrics.logLoss - rowRowMetrics.logLoss, 5)}`
        + `（负值 = 回合模型更好）；逐局：${turnWins} 胜 ${turnLosses} 负，平均 ${render(meanDelta, 5)}`)
    if (turnOutcomeReport) {
        const to = turnOutcomeReport as any
        console.log(`整回合结果特征（可用 ${to.available.train}/${to.available.total} 训练回合，${to.available.holdout} 条 holdout）：`)
        console.log('  同子集回合线性基线：logLoss ' + render(to.base.logLoss) + '，准确率 ' + render(to.base.accuracy) + '，ECE ' + render(to.base.ece))
        if (to.linear) {
            console.log('  + 回合结果特征线性：logLoss ' + render(to.linear.logLoss) + '，准确率 ' + render(to.linear.accuracy) + '，ECE ' + render(to.linear.ece)
                + '，相对改善 ' + (to.relativeLogLossImprovement === null ? 'NaN' : (to.relativeLogLossImprovement * 100).toFixed(2) + '%')
                + '，门禁(≥2%) ' + (to.gate.pass ? '通过' : '未通过'))
            console.log('  回合结果权重：' + (to.linear.weights as number[]).map((w: number) => w.toFixed(3)).join(' / '))
        } else {
            console.log('  可用回合不足，未拟合')
        }
        if (to.gbdt) {
            console.log('  + 回合结果特征 GBDT：logLoss ' + render(to.gbdt.logLoss) + '，准确率 ' + render(to.gbdt.accuracy) + '，ECE ' + render(to.gbdt.ece))
        }
    }
    if (nonlinearReport) {
        const nl = nonlinearReport as any
        console.log('非线性 GBDT（' + JSON.stringify(nl.config) + '）：')
        console.log('  回合级 holdout：' + 'logLoss ' + render(nl.onTurnLevel.logLoss) + '，准确率 ' + render(nl.onTurnLevel.accuracy) + '，ECE ' + render(nl.onTurnLevel.ece))
        console.log('  行级 holdout：' + 'logLoss ' + render(nl.onRowLevel.logLoss) + '，准确率 ' + render(nl.onRowLevel.accuracy) + '，ECE ' + render(nl.onRowLevel.ece))
        if (nl.actionAugmented) {
            console.log('  加动作+目标特征（' + nl.actionAugmented.turns + ' 回合，其中带目标 ' + nl.actionAugmented.withTarget + '）：回合级 logLoss ' + render(nl.actionAugmented.onTurnLevel.logLoss) + '（同子集基线 ' + render(nl.actionAugmented.baseOnSubset.logLoss) + '），准确率 ' + render(nl.actionAugmented.onTurnLevel.accuracy))
        }
        console.log('  增益最高特征：' + nl.topGains.map((g: any) => g.name + '=' + g.gain.toFixed(2)).join(' / '))
    }
    console.log(outPath ? `JSON 已写入 ${outPath}` : '加 --json 可输出完整权重与逐局明细')
}