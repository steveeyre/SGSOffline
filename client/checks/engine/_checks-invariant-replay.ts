/**
 * 自动生成：运行时 invariant 违例最小回放（由 scripts/invariant-to-check.mjs 生成，勿手改本清单）。
 * 来源批次：C:/MyProjects/SGSOffline/client/.batch/p3-replay-src
 * 每条只重放到违例发生的步数（maxSteps = step + 1），修复前会抛同一条 invariant，修复后应通过。
 */
import { Faction } from 'sgsoffline-shared'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { InvariantViolationError, setInvariantMonitorEnabled } from '../../src/engine/invariant-monitor'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { check, finishChecks } from '../harness'

console.log('[运行时 invariant 违例最小回放]')

const CASES = [
    { seed: 2011, invariant: 'card-zone-duplicate', step: 90, humanFaction: 'cool', pool: 'brawl', fast: true }, // [invariant:card-zone-duplicate] seed=2011 step=90 牌 id 重复出现在多个牌区：card_21 @ discard / g0.judge
    { seed: 2019, invariant: 'locked-mandatory', step: 33, humanFaction: 'cool', pool: 'brawl', fast: true }, // [invariant:locked-mandatory] seed=2019 step=33 锁定技【蹈节】(xunyu_zu_daojie) 的确认询问没写 mandatory: true（界面会渲染「放弃」）
    { seed: 2121, invariant: 'card-zone-duplicate', step: 69, humanFaction: 'cool', pool: 'brawl', fast: true }, // [invariant:card-zone-duplicate] seed=2121 step=69 牌 id 重复出现在多个牌区：card_134 @ discard / g3.hand
    { seed: 2164, invariant: 'card-zone-duplicate', step: 66, humanFaction: 'warm', pool: 'brawl', fast: true }, // [invariant:card-zone-duplicate] seed=2164 step=66 牌 id 重复出现在多个牌区：card_122 @ discard / g5.hand
    { seed: 2209, invariant: 'locked-mandatory', step: 50, humanFaction: 'cool', pool: 'brawl', fast: true }, // [invariant:locked-mandatory] seed=2209 step=50 锁定技【夺锐】(zhangliao_shen_duorui) 的确认询问没写 mandatory: true（界面会渲染「放弃」）
] as const

setInvariantMonitorEnabled(true)
try {
    for (const c of CASES) {
        if (c.fast) {
            const experiments = { macro_pimc: false, play_rollout: false, value_prior: false, respond_rollout: false, negate_rollout: false }
            loadPatchBank({
                warm: { id: 'batch-fast', rules: [], experiments },
                cool: { id: 'batch-fast', rules: [], experiments },
            })
        }
        let thrown: unknown
        let completed = false
        try {
            runSelfPlayGame(c.seed, c.humanFaction as Faction, {
                maxSteps: c.step + 1,
                poolVersion: c.pool as 'classic2013' | 'balance' | 'balance_ext' | 'brawl',
            })
            completed = true
        } catch (error) {
            thrown = error
        }
        const ok = completed && !(thrown instanceof InvariantViolationError)
        check(`invariant 回放：seed=${c.seed} step=${c.step} 不再触发 ${c.invariant}`, ok,
            thrown instanceof Error ? thrown.message : String(thrown ?? 'completed'))
    }
} finally {
    setInvariantMonitorEnabled(false)
}

finishChecks('运行时 invariant 违例最小回放')
