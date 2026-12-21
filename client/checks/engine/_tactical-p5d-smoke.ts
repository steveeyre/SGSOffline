/**
 * P5d：`leaf_value_model` 开关冒烟，确认 evaluateRollout 在错误/正确阵营下真的切换叶分。
 * 只跑一个快照、同一世界同一随机游标，对比旧结构叶分与价值模型叶分的推演输出。
 */
import { Faction, type GameState } from 'sgsoffline-shared'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { loadPatchBank, type ExperimentName } from '../../src/engine/ai-variant'
import { withSampledWorld, cloneGameState } from '../../src/engine/ai-sim'
import { knownHand } from '../../src/engine/ai-memory'
import '../../src/engine/local-ai'

const FAST_OFF: Partial<Record<ExperimentName, boolean>> = {
    macro_pimc: false, macro_pimc_deep: false, play_rollout: false, value_prior: false,
    respond_rollout: false, negate_rollout: false, peach_rollout: false,
    kill_expectimax: false, opponent_expectimax: false, ismcts_root: false, macro_sequential: false,
}
loadPatchBank({
    warm: { id: 'p5d-smoke', rules: [], experiments: FAST_OFF },
    cool: { id: 'p5d-smoke', rules: [], experiments: FAST_OFF },
})
let snapshot: GameState | null = null
let step = 0
runSelfPlayGame(1000, Faction.WARM, {
    maxSteps: 20000,
    onSnapshot: (s) => {
        step += 1
        if (step === 60) snapshot = cloneGameState(s)
    },
})
if (!snapshot) throw new Error('未取到快照')
const state: GameState = snapshot
const ownerEntry = Object.entries(state.players as Record<string, { faction: Faction }>)
    .find(([, p]) => p.faction === Faction.WARM)
if (!ownerEntry) throw new Error('未找到 WARM 玩家')
const playerId = ownerEntry[0]
const knownIds = state.generals.map((_, index) =>
    new Set(knownHand(state, index).map((c: any) => c.id)))
const scoreWith = (enabled: boolean): number | null => {
    loadPatchBank({
        warm: { id: 'p5d-smoke', rules: [], experiments: { ...FAST_OFF, leaf_value_model: enabled } },
        cool: { id: 'p5d-smoke', rules: [], experiments: FAST_OFF },
    })
    return withSampledWorld(state, playerId, knownIds, 12345, () => true, { plies: 10, belief: true })
}
const oldScore = scoreWith(false)
const newScore = scoreWith(true)
console.log(`leaf_value_model 旧叶分=${oldScore} 新叶分=${newScore} 是否切换=${oldScore !== newScore}`)
if (oldScore === null || newScore === null || oldScore === newScore) {
    console.error('SMOKE_FAIL')
    process.exit(1)
}
console.log('SMOKE_OK')