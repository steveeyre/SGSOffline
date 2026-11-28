import { createHash } from 'node:crypto'
import { Faction } from 'sgsoffline-shared'
import { takeRejectedActions } from '../../src/engine/game-actions'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { stateHash } from './_state-hash'

const games = Number(process.argv[2] ?? 5)
// 性能预算只看搜索之外的规则计算；宏动作 PIMC 默认开启，单局约数十秒，
// 用 --fast 关掉搜索以保持性能基线可比较。
const fast = process.argv.includes('--fast')
if (fast) {
    const experiments = {
        macro_pimc: false, play_rollout: false, value_prior: false,
        respond_rollout: false, negate_rollout: false,
    }
    loadPatchBank({
        warm: { id: 'selfplay-fast', rules: [], experiments },
        cool: { id: 'selfplay-fast', rules: [], experiments },
    })
}
/**
 * 每局允许的被拒绝动作数。被拒绝 = AI 试图做规则不允许的操作，本身就该是 0；
 * fast 路径 20 局实测 0 次（2026-11-17），因此零容忍。完整搜索路径单局数分钟、
 * 常规验证跑不够样本，仍留 1 次预算，避免把未采样到的分叉当成回归。
 */
const REJECT_BUDGET_PER_GAME = fast ? 0 : 1

let warmWins = 0
let coolWins = 0
let failures = 0
let maxSteps = 0
let rejected = 0
const rejectedSamples = new Set<string>()
/** 逐局终局哈希：胜负分布会拖，但同代码同 seed 的哈希必须一致，回归就看它 */
const hashes: string[] = []

for (let i = 0; i < games; i++) {
    const humanFaction = i % 2 === 0 ? Faction.WARM : Faction.COOL
    const seed = 1000 + i
    takeRejectedActions()
    const result = runSelfPlayGame(seed, humanFaction, { poolVersion: 'brawl' })
    const rejects = takeRejectedActions()
    rejected += rejects.length
    for (const r of rejects) rejectedSamples.add(`${r.action}：${r.reason}`)
    maxSteps = Math.max(maxSteps, result.steps)
    const hash = stateHash(result.state, result.winner, result.steps)
    hashes.push(hash)
    if (!result.ok) {
        failures++
        console.log(`game ${i} seed=${seed} STUCK with human=${humanFaction} after ${result.steps} steps hash=${hash}`)
    } else {
        if (result.winner === Faction.WARM) warmWins++
        else if (result.winner === Faction.COOL) coolWins++
        console.log(`game ${i} seed=${seed} ok winner=${result.winner} steps=${result.steps} rounds=${result.state.roundState.roundNumber} logLines=${result.state.log.length} rejected=${rejects.length} hash=${hash}`)
    }
}

const hashAgg = createHash('sha1').update(hashes.join(',')).digest('hex').slice(0, 16)

console.log(`\nsummary: games=${games} warmWins=${warmWins} coolWins=${coolWins} failures=${failures} maxSteps=${maxSteps} rejected=${rejected} hashAgg=${hashAgg}`)

if (rejectedSamples.size > 0) {
    console.log('拒绝样本（AI 以为能打、引擎不认）：')
    for (const sample of [...rejectedSamples].slice(0, 12)) console.log('  ', sample)
}

const budget = games * REJECT_BUDGET_PER_GAME
if (rejected > budget) {
    console.error(`拒绝率回归：${rejected} 次 > 预算 ${budget} 次（${REJECT_BUDGET_PER_GAME}/局）`)
    process.exit(1)
}
