/**
 * 克隆标定：对自对弈生成的真实局面逐个比较手写深拷贝与 structuredClone，
 * 再在早/中/后期快照上计时。
 *
 *   npm run bench:clone
 *
 * 仅用于验证克隆实现，不参与对局。GameState 新增字段后应重跑，确认没有漏拷。
 */
import { deepStrictEqual } from 'node:assert'
import { Faction, GameState } from 'sgsoffline-shared'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { cloneGameState } from '../../src/engine/local-ai'

function offSearch() {
    loadPatchBank({
        warm: { id: 'clone-bench', rules: [], experiments: {
            macro_pimc: false, play_rollout: false, value_prior: false,
            respond_rollout: false, negate_rollout: false,
        } },
        cool: { id: 'clone-bench', rules: [], experiments: {
            macro_pimc: false, play_rollout: false, value_prior: false,
            respond_rollout: false, negate_rollout: false,
        } },
    })
}

function fastClone<T>(value: T): T {
    return cloneGameState(value as unknown as GameState) as unknown as T
}

function time(fn: () => void, runs: number): number {
    for (let i = 0; i < 2; i++) fn()
    const started = performance.now()
    for (let i = 0; i < runs; i++) fn()
    return (performance.now() - started) / runs
}

function countNodes(value: unknown, seen = new Set<unknown>()): number {
    if (value === null || typeof value !== 'object') return 0
    if (seen.has(value)) return 0
    seen.add(value)
    let n = 1
    if (Array.isArray(value)) {
        for (const item of value) n += countNodes(item, seen)
        return n
    }
    for (const key of Object.keys(value)) n += countNodes((value as Record<string, unknown>)[key], seen)
    return n
}

offSearch()
for (const seed of [900, 901, 902]) {
    const snaps: GameState[] = []
    const result = runSelfPlayGame(seed, Faction.WARM, {
        maxSteps: 600,
        onSnapshot: (state) => { snaps.push(structuredClone(state)) },
    })
    if (snaps.length === 0) {
        console.log(`seed=${seed} 无快照 ok=${result.ok} steps=${result.steps}`)
        continue
    }
    let mismatches = 0
    for (const state of snaps) {
        try {
            deepStrictEqual(fastClone(state), structuredClone(state))
        } catch {
            mismatches++
        }
    }
    console.log(`seed=${seed} snapshots=${snaps.length} mismatches=${mismatches}`)
    if (mismatches > 0) process.exitCode = 1
    const picks = [0.25, 0.5, 0.85].map((p) => snaps[Math.min(snaps.length - 1, Math.floor(snaps.length * p))])
    for (const state of picks) {
        const nodes = countNodes(state)
        const structMs = time(() => structuredClone(state), 40)
        const jsonMs = time(() => JSON.parse(JSON.stringify(state)), 40)
        const fastMs = time(() => fastClone(state), 40)
        console.log(`seed=${seed} round=${state.roundState?.roundNumber} log=${state.log.length} ` +
            `hand=${state.generals.map((g) => g.hand.length).join(',')} deck=${state.deck.length} ` +
            `discard=${state.discard.length} nodes=${nodes}`)
        console.log(`  structured=${structMs.toFixed(2)}ms json=${jsonMs.toFixed(2)}ms fast=${fastMs.toFixed(2)}ms ` +
            `(fast/struct=${(fastMs / structMs).toFixed(2)})`)
    }
}
loadPatchBank(null)
