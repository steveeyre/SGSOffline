/**
 * P5c：叶节点评估的离线校准对比（只读，不改生产默认）。
 * 在快速自对弈的真实局面上，把「旧结构叶分」与「valueLogit 胜率模型」都当作 WARM 胜率预测，
 * 与整局最终胜负比较 Brier / log-loss / AUC，判断重做叶子评估是否值得进入搜索实验。
 */
import { Faction, type GameState } from 'sgsoffline-shared'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { loadPatchBank, type ExperimentName } from '../../src/engine/ai-variant'
import { leafScore, logistic, scoreToWinProb, valueLogit, winProbToScore } from '../../src/engine/ai-value'
import { keepValue } from '../../src/engine/ai-keep-context'
import { equipCardValue } from '../../src/engine/local-ai'
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

function arg(name: string, fallback: string): string {
    const hit = process.argv.find((x) => x === `--${name}` || x.startsWith(`--${name}=`))
    if (!hit) return fallback
    if (hit.includes('=')) return hit.slice(hit.indexOf('=') + 1)
    const i = process.argv.indexOf(hit)
    return process.argv[i + 1] ?? fallback
}
const startSeed = Number(arg('start-seed', '1000'))
const games = Number(arg('games', '30'))
const steps = arg('steps', '20,40,60,80,100,120,140,160,180,200').split(',').map(Number)
const skip = new Set(arg('skip-seeds', '1011').split(',').map(Number).filter(Number.isFinite))
const outPath = arg('out', '../docs/reports/tactical-p5c-leaf-calibration.json')

const FAST_OFF: Partial<Record<ExperimentName, boolean>> = {
    macro_pimc: false, macro_pimc_deep: false, play_rollout: false, value_prior: false,
    respond_rollout: false, negate_rollout: false, peach_rollout: false,
    kill_expectimax: false, opponent_expectimax: false, ismcts_root: false, macro_sequential: false,
}
loadPatchBank({
    warm: { id: 'p5c-leaf', rules: [], experiments: FAST_OFF },
    cool: { id: 'p5c-leaf', rules: [], experiments: FAST_OFF },
})

interface Obs { seed: number; step: number; y: number; oldP: number; oldFeatP: number; valueP: number; oldScore: number; valueLogit: number }
const obs: Obs[] = []
const seedList = Array.from({ length: games }, (_, i) => startSeed + i).filter((s) => !skip.has(s))
for (const seed of seedList) {
    let n = 0
    let winner: Faction | undefined
    const picked: Array<{ step: number; state: GameState }> = []
    const result = runSelfPlayGame(seed, Faction.WARM, {
        maxSteps: 20000,
        onSnapshot: (s) => {
            n += 1
            if (steps.includes(n)) {
                const clone = JSON.parse(JSON.stringify(s)) as GameState
                picked.push({ step: n, state: clone })
            }
        },
    })
    winner = result.winner
    if (!winner) continue
    const y = winner === Faction.WARM ? 1 : 0
    for (const { step, state } of picked) {
        const oldScore = leafScore(state, Faction.WARM, { keepValue, equipValue: equipCardValue })
        const oldFeatScore = leafScore(state, Faction.WARM, { keepValue, equipValue: equipCardValue }, { endgame: true, tempo: true })
        const z = valueLogit(state, Faction.WARM)
        obs.push({
            seed, step, y,
            oldP: scoreToWinProb(oldScore),
            oldFeatP: scoreToWinProb(oldFeatScore),
            valueP: logistic(z),
            oldScore, valueLogit: z,
        })
    }
}
const clamp = (p: number) => Math.max(1e-6, Math.min(1 - 1e-6, p))
const brier = (pick: (o: Obs) => number) => obs.reduce((s, o) => s + (pick(o) - o.y) ** 2, 0) / Math.max(1, obs.length)
const logloss = (pick: (o: Obs) => number) => obs.reduce((s, o) => {
    const p = clamp(pick(o))
    return s - (o.y ? Math.log(p) : Math.log(1 - p))
}, 0) / Math.max(1, obs.length)
const acc = (pick: (o: Obs) => number) => obs.filter((o) => (pick(o) >= 0.5) === (o.y === 1)).length / Math.max(1, obs.length)
function auc(pick: (o: Obs) => number): number {
    const pos = obs.filter((o) => o.y === 1).map(pick)
    const neg = obs.filter((o) => o.y === 0).map(pick)
    if (!pos.length || !neg.length) return Number.NaN
    let wins = 0
    for (const p of pos) for (const q of neg) wins += p > q ? 1 : p === q ? 0.5 : 0
    return wins / (pos.length * neg.length)
}
function summarize(pick: (o: Obs) => number) {
    return { brier: brier(pick), logLoss: logloss(pick), accuracy: acc(pick), auc: auc(pick) }
}
const report = {
    schema: 'tactical-p5c-leaf-calibration/v1',
    phase: 'P5c',
    description: '旧结构叶分 vs valueLogit 胜率模型在真实局面的离线校准对比',
    seeds: seedList.length,
    observations: obs.length,
    steps,
    oldLeaf: summarize((o) => o.oldP),
    oldLeafFeatures: summarize((o) => o.oldFeatP),
    valueModel: summarize((o) => o.valueP),
    note: 'leaf_score = 400*logit; value_model = valueLogit 默认权重',
}
console.log(`观测=${obs.length}（${seedList.length} 局）`)
console.log(`旧叶分    Brier=${report.oldLeaf.brier.toFixed(4)} logLoss=${report.oldLeaf.logLoss.toFixed(4)} ACC=${(report.oldLeaf.accuracy * 100).toFixed(1)}% AUC=${report.oldLeaf.auc.toFixed(3)}`)
console.log(`旧叶+特征 Brier=${report.oldLeafFeatures.brier.toFixed(4)} logLoss=${report.oldLeafFeatures.logLoss.toFixed(4)} ACC=${(report.oldLeafFeatures.accuracy * 100).toFixed(1)}% AUC=${report.oldLeafFeatures.auc.toFixed(3)}`)
console.log(`价值模型  Brier=${report.valueModel.brier.toFixed(4)} logLoss=${report.valueModel.logLoss.toFixed(4)} ACC=${(report.valueModel.accuracy * 100).toFixed(1)}% AUC=${report.valueModel.auc.toFixed(3)}`)
if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true })
    writeFileSync(outPath, JSON.stringify(report, null, 2))
    console.log(`写入 ${outPath}`)
}