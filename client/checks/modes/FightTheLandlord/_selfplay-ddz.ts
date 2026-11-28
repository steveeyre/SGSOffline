/**
 * 斗地主自对弈入口，地主与农民分开统计。
 *
 *   node scripts/run-engine-checks.mjs checks/modes/FightTheLandlord/_selfplay-ddz.ts [局数] [oddity]
 */
import { Faction } from 'sgsoffline-shared'
import { runDdzSelfPlay } from '../../../src/modes/FightTheLandlord/selfplay-ddz'
import { check, finishChecks } from '../../harness'

const games = Number(process.argv[2] ?? 20)
const oddityMode = process.argv[3] === 'oddity'

for (const side of ['landlord', 'farmers'] as const) {
    let wins = 0
    let maxSteps = 0
    for (let i = 0; i < games; i++) {
        const seed = 8000 + i
        const result = runDdzSelfPlay(side, seed, { maxSteps: 60000, oddityMode })
        maxSteps = Math.max(maxSteps, result.steps)
        check(`${side} seed=${seed} 未卡死`, result.ok, `steps=${result.steps}`)
        if (!result.ok) continue
        const won = side === 'landlord' ? result.winner === Faction.WARM : result.winner === Faction.COOL
        if (won) wins++
        console.log(`       winner=${result.winner} steps=${result.steps} rounds=${result.state.roundState.roundNumber}`)
    }
    const rate = games > 0 ? ((wins / games) * 100).toFixed(1) : '0.0'
    console.log(`\nsummary ${side} oddity=${oddityMode}: ${wins}/${games} 胜 (${rate}%) maxSteps=${maxSteps}`)
}

finishChecks('斗地主自对弈')
