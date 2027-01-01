/**
 * 探针：敌方阵营「至少一张桃」的概率校准。
 * 与单座位 probe 相同采集口径，但每个快照只采一行（目标 = 行动者的整个敌方阵营）。
 */
import { Faction } from 'sgsoffline-shared'
import { readFileSync, writeFileSync } from 'node:fs'
import { enemyTeamPeachChance, seatBelief } from '../../src/engine/ai-belief'
import { isPeachCard } from '../../src/engine/card-utils'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { fitLogistic, splitByGame } from './value-fit'

interface Sample { x: number[]; y: number; seed: number; pBase: number }
const games = Number(process.argv.find((x) => /^\d+$/.test(x)) ?? 100)
const outPath = process.argv.find((x) => x.startsWith('--out='))?.slice(6) ?? '.batch/belief-team-samples.json'
const loadPath = process.argv.find((x) => x.startsWith('--load='))?.slice(7)
const fromSeed = Number(process.argv.find((x) => x.startsWith('--from='))?.slice(7) ?? 6500)
const samples: Sample[] = []
if (loadPath) {
    samples.push(...JSON.parse(readFileSync(loadPath, 'utf8')) as Sample[])
    console.log(`载入 ${loadPath} n=${samples.length}`)
} else {
    loadPatchBank({
        warm: { id: 'belief-team-probe', rules: [], experiments: { macro_pimc: false, play_rollout: false, value_prior: false, respond_rollout: false, negate_rollout: false } },
        cool: { id: 'belief-team-probe', rules: [], experiments: { macro_pimc: false, play_rollout: false, value_prior: false, respond_rollout: false, negate_rollout: false } },
    })
    for (let i = 0; i < games; i++) {
        const seed = fromSeed + i
        const humanFaction = i % 2 === 0 ? Faction.WARM : Faction.COOL
        let pending: { x: number[]; y: number; pBase: number } | null = null
        const result = runSelfPlayGame(seed, humanFaction, {
            maxSteps: 60000,
            onSnapshot: (state) => {
                pending = null
                const actor = state.generals[state.activeGeneralIndex]
                if (!actor) return
                const observerId = actor.playerId
                const actorFaction = state.activePlayerFaction
                let enemyHands = 0, enemyUnknown = 0, members = 0, knownTeamPeach = 0, hasPeach = 0
                for (let idx = 0; idx < state.generals.length; idx++) {
                    const enemy = state.generals[idx]
                    if (!enemy.alive || enemy.faction === actorFaction || enemy.hand.length === 0) continue
                    members++
                    enemyHands += enemy.hand.length
                    const b = seatBelief(state, observerId, idx)
                    enemyUnknown += b.unknown
                    if (b.knownPeach) knownTeamPeach = 1
                    if (enemy.hand.some(isPeachCard)) hasPeach = 1
                }
                if (members === 0) return
                pending = {
                    x: [enemyTeamPeachChance(state, observerId), knownTeamPeach, enemyHands, enemyUnknown, members, actor.hand.length, state.deck?.length ?? 0, actor.hp ?? 0],
                    y: hasPeach,
                    pBase: enemyTeamPeachChance(state, observerId),
                }
            },
            onDecision: (trace) => {
                if (!trace.play || !pending) return
                samples.push({ ...pending, seed })
                pending = null
            },
        })
        if (!result.ok || !result.winner) { /* 仍保留已采样本 */ }
        if ((i + 1) % 20 === 0) console.log(`游戏 ${i + 1}/${games}，样本 ${samples.length}`)
    }
    writeFileSync(outPath, JSON.stringify(samples))
}
const n = samples.length
const rate = samples.reduce((s, r) => s + r.y, 0) / n
const baseLL = samples.reduce((s, r) => { const p = Math.min(1 - 1e-6, Math.max(1e-6, r.pBase)); return s - (r.y ? Math.log(p) : Math.log(1 - p)) }, 0) / n
const baseBR = samples.reduce((s, r) => s + (r.pBase - r.y) ** 2, 0) / n
const baseAcc = samples.reduce((s, r) => s + ((r.pBase >= 0.5 ? 1 : 0) === r.y ? 1 : 0), 0) / n
console.log(`样本 ${n}，正例率 ${(rate * 100).toFixed(1)}%；基线 ll=${baseLL.toFixed(4)} brier=${baseBR.toFixed(4)} acc=${(baseAcc * 100).toFixed(1)}%`)
const { train, holdout } = splitByGame(samples)
const dim = samples[0].x.length
const mean = new Array<number>(dim).fill(0)
for (const r of train) for (let j = 0; j < dim; j++) mean[j] += r.x[j]
for (let j = 0; j < dim; j++) mean[j] /= train.length
const std = new Array<number>(dim).fill(0)
for (const r of train) for (let j = 0; j < dim; j++) std[j] += (r.x[j] - mean[j]) ** 2
for (let j = 0; j < dim; j++) std[j] = Math.sqrt(std[j] / train.length) || 1
const norm = (r: Sample): Sample => ({ ...r, x: r.x.map((v, j) => Math.max(-4, Math.min(4, (v - mean[j]) / std[j]))) })
const nTrain = train.map(norm)
const nHold = holdout.map(norm)
const w = fitLogistic(nTrain, { init: new Array<number>(dim).fill(0) })
const evalSet = (rows: Sample[], weights: number[]) => {
    const pred = rows.map((r) => 1 / (1 + Math.exp(-r.x.reduce((s, v, j) => s + (weights[j] ?? 0) * v, 0))))
    return {
        ll: rows.reduce((s, r, i) => s - (r.y ? Math.log(Math.max(1e-6, pred[i])) : Math.log(Math.max(1e-6, 1 - pred[i]))), 0) / rows.length,
        br: rows.reduce((s, r, i) => s + (pred[i] - r.y) ** 2, 0) / rows.length,
        acc: rows.reduce((s, r, i) => s + ((pred[i] >= 0.5 ? 1 : 0) === r.y ? 1 : 0), 0) / rows.length,
    }
}
const m = evalSet(nHold, w)
const hBaseLL = holdout.reduce((s, r) => { const p = Math.min(1 - 1e-6, Math.max(1e-6, r.pBase)); return s - (r.y ? Math.log(p) : Math.log(1 - p)) }, 0) / holdout.length
const hBaseBR = holdout.reduce((s, r) => s + (r.pBase - r.y) ** 2, 0) / holdout.length
const hBaseAcc = holdout.reduce((s, r) => s + ((r.pBase >= 0.5 ? 1 : 0) === r.y ? 1 : 0), 0) / holdout.length
console.log(`holdout 基线 ll=${hBaseLL.toFixed(4)} brier=${hBaseBR.toFixed(4)} acc=${(hBaseAcc * 100).toFixed(1)}%`)
console.log(`holdout 模型 ll=${m.ll.toFixed(4)} brier=${m.br.toFixed(4)} acc=${(m.acc * 100).toFixed(1)}%`)
console.log('PORT_TEAM=' + JSON.stringify({
    names: ['teamPeach', 'knownTeamPeach', 'enemyHands', 'enemyUnknown', 'members', 'actorHand', 'deck', 'actorHp'],
    mean: mean.map((v) => Number(v.toFixed(6))),
    std: std.map((v) => Number(v.toFixed(6))),
    weights: w.map((v) => Number(v.toFixed(6))),
}))
const bins = [0, 0.2, 0.4, 0.6, 0.8, 1.00001]
for (let b = 0; b + 1 < bins.length; b++) {
    const inBin = samples.filter((r) => r.pBase >= bins[b] && r.pBase < bins[b + 1])
    if (inBin.length === 0) continue
    console.log(`桶 [${bins[b].toFixed(1)},${bins[b + 1].toFixed(1)}) n=${inBin.length} meanP=${(inBin.reduce((s, r) => s + r.pBase, 0) / inBin.length).toFixed(3)} actual=${(inBin.reduce((s, r) => s + r.y, 0) / inBin.length).toFixed(3)}`)
}
