/**
 * 预算标定：先用关闭搜索的自对弈生成真实出牌快照，再在快照上测一次决策的
 * 耗时与搜索规模。
 *
 *   node scripts/run-engine-checks.mjs checks/engine/_budget-bench.ts [--runs=3]
 *
 * 只用固定种子与固定节点数，不按墙钟裁剪搜索；耗时仅用于把节点数校准到
 * “常规约 5 秒、关键约 10 秒”，不参与任何决策。
 */
import { Faction, GameState } from 'sgs3v3-shared'
import { aiAct, takePlayTrace } from '../../src/engine/local-ai'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { loadPatchBank } from '../../src/engine/ai-variant'

const runsArg = process.argv.find((arg) => arg.startsWith('--runs='))
const runs = runsArg ? Number(runsArg.slice('--runs='.length)) : 3
const normalMode = process.argv.includes('--normal')

function offSearch() {
    const experiments = {
        macro_pimc: false, play_rollout: false, value_prior: false,
        respond_rollout: false, negate_rollout: false,
    }
    loadPatchBank({
        warm: { id: 'bench-off', rules: [], experiments },
        cool: { id: 'bench-off', rules: [], experiments },
    })
}

console.log(`[预算标定：真实出牌快照${normalMode ? '（常规档）' : ''}]`)
for (let i = 0; i < runs; i++) {
    const seed = 900 + i
    offSearch()
    const snaps: GameState[] = []
    const generated = runSelfPlayGame(seed, Faction.WARM, {
        maxSteps: 600,
        onSnapshot: (state) => { snaps.push(structuredClone(state)) },
    })
    if (snaps.length === 0) {
        console.log(`  seed=${seed} 没有采集到出牌快照（ok=${generated.ok} steps=${generated.steps}）`)
        continue
    }
    const playable: GameState[] = []
    for (const snap of snaps) {
        const clone = structuredClone(snap)
        const playerId = clone.generals[clone.activeGeneralIndex]?.playerId
        if (!playerId) continue
        aiAct(clone, playerId)
        if (takePlayTrace()) playable.push(snap)
    }
    if (playable.length === 0) {
        console.log(`  seed=${seed} 快照里没有出牌决策（ok=${generated.ok} steps=${generated.steps} snapshots=${snaps.length}）`)
        continue
    }
    const picks = playable.slice(-6)
    for (const pick of picks) {
        const state = structuredClone(pick)
        // --normal：把血量抬满，避开斩杀线/主帅受威胁，观察常规档预算
        if (normalMode) state.generals.forEach((g) => { if (g.alive) g.hp = g.maxHp })
        const active = state.generals[state.activeGeneralIndex]
        loadPatchBank(null)
        const started = Date.now()
        const acted = aiAct(state, active.playerId)
        const elapsed = Date.now() - started
        const trace = takePlayTrace()
        console.log(`  seed=${seed} round=${state.roundState?.roundNumber} acted=${acted} ` +
            `elapsed=${elapsed}ms candidates=${trace?.candidates.length ?? 0} ` +
            `search=${JSON.stringify(trace?.search ?? null)}`)
        console.log(`    hands=${state.generals.map((g) => g.hand.length).join(',')} ` +
            `hp=${state.generals.map((g) => g.hp).join(',')} deck=${state.deck.length}`)
    }
}
loadPatchBank(null)
