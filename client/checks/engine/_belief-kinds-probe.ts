/**
 * 探针：分别检查四类关键牌（杀/闪/桃/无懈）的 seatBelief 后验是否校准。
 * 输出每个 kind 的基线 vs 逻辑回归 holdout logloss / Brier / acc。
 */
import { Faction } from 'sgsoffline-shared'
import { enemyTeamPeachChance, seatBelief } from '../../src/engine/ai-belief'
import { keyKindOf } from '../../src/engine/deck-meta'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { fitLogistic, splitByGame } from './value-fit'

const kinds = ['slash', 'dodge', 'peach', 'negate'] as const
type Kind = typeof kinds[number]
interface Sample { x: number[]; y: Record<Kind, number>; seed: number; pBase: Record<Kind, number> }
const games = Number(process.argv.find((x) => /^\d+$/.test(x)) ?? 150)
const fromSeed = Number(process.argv.find((x) => x.startsWith('--from='))?.slice(7) ?? 6800)
loadPatchBank({
    warm: { id: 'belief-kinds-probe', rules: [], experiments: { macro_pimc: false, play_rollout: false, value_prior: false, respond_rollout: false, negate_rollout: false } },
    cool: { id: 'belief-kinds-probe', rules: [], experiments: { macro_pimc: false, play_rollout: false, value_prior: false, respond_rollout: false, negate_rollout: false } },
})
const samples: Sample[] = []
for (let i = 0; i < games; i++) {
    const seed = fromSeed + i
    const humanFaction = i % 2 === 0 ? Faction.WARM : Faction.COOL
    let pending: Array<Omit<Sample, 'seed'>> = []
    runSelfPlayGame(seed, humanFaction, {
        maxSteps: 60000,
        onSnapshot: (state) => {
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
                const b = seatBelief(state, observerId, idx)
                const x = [
                    b.handSize, b.unknown, b.knownRatio,
                    b.pSlash, b.pDodge, b.pPeach, b.pNegate, b.pWine,
                    b.expectedPeach, b.knownPeach ? 1 : 0,
                    teamPeach, enemyHands, actor.hand.length, state.deck?.length ?? 0,
                    enemy.hp ?? 0, actor.hp ?? 0,
                ]
                const has = (kind: Kind) => enemy.hand.some((c) => keyKindOf(c.originalName ?? c.name) === kind) ? 1 : 0
                pending.push({
                    x,
                    y: { slash: has('slash'), dodge: has('dodge'), peach: has('peach'), negate: has('negate') },
                    pBase: { slash: b.pSlash, dodge: b.pDodge, peach: b.pPeach, negate: b.pNegate },
                })
            }
        },
        onDecision: (trace) => {
            if (!trace.play || pending.length === 0) return
            for (const p of pending) samples.push({ ...p, seed })
            pending = []
        },
    })
    if ((i + 1) % 30 === 0) console.log(`游戏 ${i + 1}/${games}，样本 ${samples.length}`)
}
const n = samples.length
console.log(`样本 ${n}`)
for (const kind of kinds) {
    const rows = samples.map((s) => ({ x: s.x, y: s.y[kind], seed: s.seed, pBase: s.pBase[kind] }))
    const { train, holdout } = splitByGame(rows)
    const dim = rows[0].x.length
    const mean = new Array<number>(dim).fill(0)
    for (const r of train) for (let j = 0; j < dim; j++) mean[j] += r.x[j]
    for (let j = 0; j < dim; j++) mean[j] /= train.length
    const std = new Array<number>(dim).fill(0)
    for (const r of train) for (let j = 0; j < dim; j++) std[j] += (r.x[j] - mean[j]) ** 2
    for (let j = 0; j < dim; j++) std[j] = Math.sqrt(std[j] / train.length) || 1
    const norm = (r: { x: number[]; y: number; seed: number }) => ({ ...r, x: r.x.map((v, j) => Math.max(-4, Math.min(4, (v - mean[j]) / std[j]))) })
    const nTrain = train.map(norm)
    const nHold = holdout.map(norm)
    const w = fitLogistic(nTrain, { init: new Array<number>(dim).fill(0) })
    const pred = nHold.map((r) => 1 / (1 + Math.exp(-r.x.reduce((s, v, j) => s + (w[j] ?? 0) * v, 0))))
    const metrics = (rowsIn: typeof nHold, ps: number[]) => {
        const ll = rowsIn.reduce((s, r, i) => s - (r.y ? Math.log(Math.max(1e-6, ps[i])) : Math.log(Math.max(1e-6, 1 - ps[i]))), 0) / rowsIn.length
        const br = rowsIn.reduce((s, r, i) => s + (ps[i] - r.y) ** 2, 0) / rowsIn.length
        const ac = rowsIn.reduce((s, r, i) => s + ((ps[i] >= 0.5 ? 1 : 0) === r.y ? 1 : 0), 0) / rowsIn.length
        return { ll, br, ac }
    }
    const basePs = holdout.map((r) => Math.min(1 - 1e-6, Math.max(1e-6, r.pBase)))
    const baseM = metrics(holdout, basePs)
    const modelM = metrics(nHold, pred)
    const rate = rows.reduce((s, r) => s + r.y, 0) / n
    console.log(`${kind.padEnd(6)} pos=${(rate * 100).toFixed(1)}% | 基线 ll=${baseM.ll.toFixed(4)} br=${baseM.br.toFixed(4)} acc=${(baseM.ac * 100).toFixed(1)}% | 模型 ll=${modelM.ll.toFixed(4)} br=${modelM.br.toFixed(4)} acc=${(modelM.ac * 100).toFixed(1)}%`)
    if (kind === 'dodge') {
        const subsets: Record<string, number[]> = {
            seatCore: [0, 1, 2, 4],
            seatPublic: [0, 1, 2, 4, 11, 13, 14],
            seatPublicActor: [0, 1, 2, 4, 11, 12, 13, 14],
            all16: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
        }
        for (const [label, idx] of Object.entries(subsets)) {
            const project = (list: typeof nHold) => list.map((r) => ({ ...r, x: idx.map((i) => r.x[i]) }))
            const tr = project(nTrain)
            const ho = project(nHold)
            const wSub = fitLogistic(tr, { init: new Array<number>(idx.length).fill(0) })
            const ps = ho.map((r) => 1 / (1 + Math.exp(-r.x.reduce((s, v, j) => s + (wSub[j] ?? 0) * v, 0))))
            const m = metrics(ho, ps)
            console.log(`  dodge.${label.padEnd(16)} ll=${m.ll.toFixed(4)} br=${m.br.toFixed(4)} acc=${(m.ac * 100).toFixed(1)}% | idx=${idx.join(',')}`)
            if (label === 'seatPublic') {
                console.log('  PORT_DODGE=' + JSON.stringify({
                    names: ['handSize', 'unknown', 'knownRatio', 'pDodge', 'enemyHands', 'deck', 'enemyHp'],
                    mean: idx.map((i) => Number(mean[i].toFixed(6))),
                    std: idx.map((i) => Number(std[i].toFixed(6))),
                    weights: wSub.map((v) => Number(v.toFixed(6))),
                }))
            }
        }
    }
}
