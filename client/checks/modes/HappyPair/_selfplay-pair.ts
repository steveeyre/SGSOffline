/**
 * 欢乐成双自对弈入口。
 *
 *   node scripts/run-engine-checks.mjs checks/modes/HappyPair/_selfplay-pair.ts [局数] [oddity]
 */
import { Faction } from 'sgsoffline-shared'
import { runPairSelfPlay } from '../../../src/modes/HappyPair/selfplay-pair'
import { check, finishChecks } from '../../harness'

const games = Number(process.argv[2] ?? 5)
const oddityMode = process.argv[3] === 'oddity'
let warmWins = 0
let coolWins = 0
let maxSteps = 0

for (let i = 0; i < games; i++) {
    const humanFaction = i % 2 === 0 ? Faction.COOL : Faction.WARM
    const seed = 7000 + i
    const result = runPairSelfPlay(seed, humanFaction, { maxSteps: 60000, oddityMode })
    maxSteps = Math.max(maxSteps, result.steps)
    check(`game ${i} seed=${seed} 未卡死`, result.ok, `steps=${result.steps}`)
    if (!result.ok) continue
    if (result.winner === Faction.WARM) warmWins++
    else if (result.winner === Faction.COOL) coolWins++
    console.log(`       winner=${result.winner} steps=${result.steps} rounds=${result.state.roundState.roundNumber} logLines=${result.state.log.length}`)
}

console.log(`\nsummary: games=${games} oddity=${oddityMode} warmWins=${warmWins} coolWins=${coolWins} maxSteps=${maxSteps}`)
finishChecks('欢乐成双自对弈')
