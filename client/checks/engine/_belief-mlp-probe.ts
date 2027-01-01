/**
 * 探针：小样本验证「公开信息 → 敌方手牌关键牌后验」是否能被小型非线性模型改进。
 *
 * 每个出牌决策前的快照，对每名敌方存活有手牌角色采一行：
 *   特征 = seatBelief 10 维 + 阵营/回合公开量 6 维
 *   标签 = 该敌人当时实际手牌是否含【桃】
 * 基线 = 现有 seatBelief(state, observer, idx).pPeach
 *
 * 只用于判断方向；不接生产。
 */
import { Faction } from 'sgsoffline-shared'
import { readFileSync, writeFileSync } from 'node:fs'
import { enemyTeamPeachChance, seatBelief } from '../../src/engine/ai-belief'
import { isPeachCard } from '../../src/engine/card-utils'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { accuracy, fitLogistic, logLoss, splitByGame } from './value-fit'

interface Sample { x: number[]; y: number; seed: number; pBase: number }

const games = Number(process.argv.find((x) => /^\d+$/.test(x)) ?? 120)
const outPath = process.argv.find((x) => x.startsWith('--out='))?.slice(6) ?? '.batch/belief-probe-samples.json'
const loadPath = process.argv.find((x) => x.startsWith('--load='))?.slice(7)
const fromSeed = Number(process.argv.find((x) => x.startsWith('--from='))?.slice(7) ?? 6000)

const samples: Sample[] = []
let skippedGames = 0
let snapshotsSeen = 0
if (loadPath) {
    samples.push(...JSON.parse(readFileSync(loadPath, 'utf8')) as Sample[])
    console.log(`载入样本：${loadPath}，${samples.length} 行`)
} else {
    loadPatchBank({
        warm: { id: 'belief-probe', rules: [], experiments: { macro_pimc: false, play_rollout: false, value_prior: false, respond_rollout: false, negate_rollout: false } },
        cool: { id: 'belief-probe', rules: [], experiments: { macro_pimc: false, play_rollout: false, value_prior: false, respond_rollout: false, negate_rollout: false } },
    })
    for (let i = 0; i < games; i++) {
        const seed = fromSeed + i
        const humanFaction = i % 2 === 0 ? Faction.WARM : Faction.COOL
        let pending: Array<{ x: number[]; y: number; pBase: number }> = []
        const result = runSelfPlayGame(seed, humanFaction, {
            maxSteps: 60000,
            onSnapshot: (state) => {
                snapshotsSeen++
                pending = []
                const actor = state.generals[state.activeGeneralIndex]
                if (!actor) return
                const observerId = actor.playerId
                const actorFaction = state.activePlayerFaction
                const teamPeach = enemyTeamPeachChance(state, observerId)
                let enemyHands = 0
                for (const g of state.generals) if (g.alive && g.faction !== actorFaction) enemyHands += g.hand.length
                for (let idx = 0; idx < state.generals.length; idx++) {
                    const enemy = state.generals[idx]
                    if (!enemy.alive || enemy.faction === actorFaction || enemy.hand.length === 0) continue
                    const belief = seatBelief(state, observerId, idx)
                    const x = [
                        belief.handSize, belief.unknown, belief.knownRatio,
                        belief.pSlash, belief.pDodge, belief.pPeach, belief.pNegate, belief.pWine,
                        belief.expectedPeach, belief.knownPeach ? 1 : 0,
                        teamPeach, enemyHands, actor.hand.length, state.deck?.length ?? 0,
                        enemy.hp ?? 0, actor.hp ?? 0,
                    ]
                    const y = enemy.hand.some(isPeachCard) ? 1 : 0
                    pending.push({ x, y, pBase: belief.pPeach })
                }
            },
            onDecision: (trace) => {
                if (!trace.play || pending.length === 0) return
                for (const p of pending) samples.push({ ...p, seed })
                pending = []
            },
        })
        if (!result.ok || !result.winner) skippedGames++
        if ((i + 1) % 20 === 0) console.log(`游戏 ${i + 1}/${games}，样本 ${samples.length}，快照 ${snapshotsSeen}，跳过 ${skippedGames}`)
    }
    writeFileSync(outPath, JSON.stringify(samples))
}

const positives = samples.filter((s) => s.y === 1).length
console.log(`样本总数 ${samples.length}，正例 ${positives}（${(positives / Math.max(1, samples.length) * 100).toFixed(1)}%），跳过局 ${skippedGames}`)
if (samples.length === 0) process.exit(0)

const baseAcc = samples.reduce((s, r) => s + ((r.pBase >= 0.5 ? 1 : 0) === r.y ? 1 : 0), 0) / samples.length
const baseLoss = samples.reduce((s, r) => {
    const p = Math.min(1 - 1e-6, Math.max(1e-6, r.pBase))
    return s - (r.y ? Math.log(p) : Math.log(1 - p))
}, 0) / samples.length
const baseBrier = samples.reduce((s, r) => s + (r.pBase - r.y) ** 2, 0) / samples.length
console.log(`基线 pPeach：acc=${(baseAcc * 100).toFixed(1)}% logloss=${baseLoss.toFixed(4)} brier=${baseBrier.toFixed(4)}`)

const { train, holdout } = splitByGame(samples)
const mean = new Array<number>(samples[0].x.length).fill(0)
for (const r of train) for (let j = 0; j < mean.length; j++) mean[j] += r.x[j]
for (let j = 0; j < mean.length; j++) mean[j] /= Math.max(1, train.length)
const std = new Array<number>(mean.length).fill(0)
for (const r of train) for (let j = 0; j < mean.length; j++) std[j] += (r.x[j] - mean[j]) ** 2
for (let j = 0; j < mean.length; j++) std[j] = Math.sqrt(std[j] / Math.max(1, train.length)) || 1
const norm = (r: Sample): Sample => ({ ...r, x: r.x.map((v, j) => Math.max(-4, Math.min(4, (v - mean[j]) / std[j]))) })
const nTrain = train.map(norm)
const nHold = holdout.map(norm)
const weights = fitLogistic(nTrain, { init: new Array<number>(mean.length).fill(0) })
const dim = samples[0].x.length
const w = weights
const z = (x: number[]) => x.reduce((s, v, j) => s + (w[j] ?? 0) * v, 0)
const trainLoss = nTrain.reduce((s, r) => {
    const p = 1 / (1 + Math.exp(-z(r.x)))
    return s - (r.y ? Math.log(Math.max(1e-6, p)) : Math.log(Math.max(1e-6, 1 - p)))
}, 0) / nTrain.length
const holdLoss = nHold.reduce((s, r) => {
    const p = 1 / (1 + Math.exp(-z(r.x)))
    return s - (r.y ? Math.log(Math.max(1e-6, p)) : Math.log(Math.max(1e-6, 1 - p)))
}, 0) / nHold.length
const holdBrier = nHold.reduce((s, r) => {
    const p = 1 / (1 + Math.exp(-z(r.x)))
    return s + (p - r.y) ** 2
}, 0) / nHold.length
const holdAcc = nHold.reduce((s, r) => {
    const p = 1 / (1 + Math.exp(-z(r.x)))
    return s + ((p >= 0.5 ? 1 : 0) === r.y ? 1 : 0)
}, 0) / nHold.length
const holdBaseLoss = holdout.reduce((s, r) => {
    const p = Math.min(1 - 1e-6, Math.max(1e-6, r.pBase))
    return s - (r.y ? Math.log(p) : Math.log(1 - p))
}, 0) / nHold.length
const holdBaseBrier = holdout.reduce((s, r) => s + (r.pBase - r.y) ** 2, 0) / holdout.length
const holdBaseAcc = holdout.reduce((s, r) => s + ((r.pBase >= 0.5 ? 1 : 0) === r.y ? 1 : 0), 0) / holdout.length
console.log(`线性模型（按局切分 train=${nTrain.length} holdout=${nHold.length}，weights=${weights.length}/${dim}）：train ll=${trainLoss.toFixed(4)}，holdout ll=${holdLoss.toFixed(4)} brier=${holdBrier.toFixed(4)} acc=${(holdAcc * 100).toFixed(1)}%`)
console.log(`holdout 基线 pPeach：ll=${holdBaseLoss.toFixed(4)} brier=${holdBaseBrier.toFixed(4)} acc=${(holdBaseAcc * 100).toFixed(1)}%`)
const names = ['handSize', 'unknown', 'knownRatio', 'pSlash', 'pDodge', 'pPeach', 'pNegate', 'pWine', 'expectedPeach', 'knownPeach', 'teamPeach', 'enemyHands', 'actorHand', 'deck', 'enemyHp', 'actorHp']
console.log('标准化权重（按绝对值降序）：')
names.map((name, j) => ({ name, w: weights[j] ?? 0 })).sort((a, b) => Math.abs(b.w) - Math.abs(a.w)).forEach(({ name, w }) => {
    console.log(`  ${name.padEnd(14)} ${w >= 0 ? '+' : ''}${w.toFixed(4)}`)
})
function evalSubset(label: string, indices: number[]): void {
    const project = (rows: Sample[]) => rows.map((r) => ({ ...r, x: indices.map((i) => r.x[i]) }))
    const tr = project(nTrain)
    const ho = project(nHold)
    const w = fitLogistic(tr, { init: new Array<number>(indices.length).fill(0) })
    const pred = ho.map((r) => 1 / (1 + Math.exp(-r.x.reduce((s, v, j) => s + (w[j] ?? 0) * v, 0))))
    const ll = ho.reduce((s, r, i) => s - (r.y ? Math.log(Math.max(1e-6, pred[i])) : Math.log(Math.max(1e-6, 1 - pred[i]))), 0) / ho.length
    const br = ho.reduce((s, r, i) => s + (pred[i] - r.y) ** 2, 0) / ho.length
    const ac = ho.reduce((s, r, i) => s + ((pred[i] >= 0.5 ? 1 : 0) === r.y ? 1 : 0), 0) / ho.length
    console.log(`子集 ${label.padEnd(22)} ll=${ll.toFixed(4)} brier=${br.toFixed(4)} acc=${(ac * 100).toFixed(1)}% w=${w.map((v) => v.toFixed(2)).join(',')}`)
}
evalSubset('pPeach', [5])
evalSubset('pPeach+knownPeach', [5, 9])
evalSubset('seat 10', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
evalSubset('pPeach+team', [5, 9, 10, 11, 12, 13, 14, 15])
evalSubset('all 16', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15])
{
    const indices = [5, 9, 10, 11, 12, 13, 14, 15]
    const tr = nTrain.map((r) => ({ ...r, x: indices.map((i) => r.x[i]) }))
    const w = fitLogistic(tr, { init: new Array<number>(indices.length).fill(0) })
    console.log('PORT_MODEL=' + JSON.stringify({
        names: indices.map((i) => names[i]),
        mean: indices.map((i) => Number(mean[i].toFixed(6))),
        std: indices.map((i) => Number(std[i].toFixed(6))),
        weights: w.map((v) => Number(v.toFixed(6))),
    }))
}
const bins = [0, 0.2, 0.4, 0.6, 0.8, 1.00001]
for (let b = 0; b + 1 < bins.length; b++) {
    const inBin = samples.filter((r) => r.pBase >= bins[b] && r.pBase < bins[b + 1])
    if (inBin.length === 0) continue
    const meanP = inBin.reduce((s, r) => s + r.pBase, 0) / inBin.length
    const rate = inBin.reduce((s, r) => s + r.y, 0) / inBin.length
    console.log(`校准桶 [${bins[b].toFixed(1)},${bins[b + 1].toFixed(1)}) n=${inBin.length} meanP=${meanP.toFixed(3)} actual=${rate.toFixed(3)}`)
}
