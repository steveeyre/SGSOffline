/**
 * 推进边界检查：证明「局面 + 上下文」序列化往返之后，AI 决策与本地完全一致。
 *
 * 这是 P1（把 AI 搬进 Worker）的前置闸门：
 * - 往返用 `structuredClone`，与 `postMessage` 的拷贝语义一致；
 * - 每一步都往返一次，而不是只在开局往返——模块级 WeakMap（明牌记忆、翦灭色等）
 *   一旦漏带，后面的决策就会变，整局哈希必然对不上；
 * - 对照组是同一循环不走往返的版本，两边同种子、同代码，只差一个「搬过去再搬回来」。
 *
 *   node scripts/run-engine-checks.mjs checks/engine/_advance-check.ts
 */
import { Faction, GamePhase, GameState } from 'sgsoffline-shared'
import { createLocalMatch } from '../../src/engine/local-match'
import { runSelfPlayStep } from '../../src/engine/selfplay-step'
import { checkGameOver } from '../../src/engine/game-state'
import { resumeStalledTurn } from '../../src/engine/turn-manager'
import { advanceOnce } from '../../src/engine/advance'
import { handleStepRequest } from '../../src/engine/match-worker'
import { exportSessionContext, importSessionContext } from '../../src/engine/session-context'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { check, finishChecks } from '../harness'
import { stateHash } from './_state-hash'

// 往返等价是「同代码两遍跑」的对比，与棋力无关，关掉搜索以便在 CI 内跑完。
// 本文件单独一个进程执行（run-engine-checks 每次只跑一个入口），不会污染其他分片。
loadPatchBank({
    warm: { id: 'advance-check', rules: [], experiments: { macro_pimc: false, play_rollout: false, value_prior: false, respond_rollout: false, negate_rollout: false } },
    cool: { id: 'advance-check', rules: [], experiments: { macro_pimc: false, play_rollout: false, value_prior: false, respond_rollout: false, negate_rollout: false } },
})

interface PlayResult {
    hash: string
    steps: number
    winner: Faction | undefined
    stuck: boolean
}

/**
 * 跑完一局。`transport` 为真时，每一步都在克隆体上推进，再按推进后的上下文回灌，
 * 模拟「状态发到 Worker、算完再回来」的全过程。
 */
function playGame(seed: number, transport: boolean, maxSteps = 4000): PlayResult {
    const state = createLocalMatch(Faction.WARM, seed, false, 'brawl')
    let steps = 0
    let stuck = false
    for (; steps < maxSteps; steps++) {
        if (state.phase === GamePhase.GAME_OVER) break
        if (state.phase === GamePhase.PLAYING && checkGameOver(state).over) break
        if (transport) {
            const context = exportSessionContext(state)
            const moved = structuredClone(state)
            importSessionContext(moved, context)
            const step = runSelfPlayStep(moved, { withPrior: false })
            // 推进结果写回原对象；上下文以推进后的克隆体为准，避免 WeakMap 留在旧对象上
            Object.assign(state, moved)
            importSessionContext(state, exportSessionContext(moved))
            if (step.outcome === 'stuck' && !resumeStalledTurn(state)) { stuck = true; break }
            continue
        }
        const step = runSelfPlayStep(state, { withPrior: false })
        if (step.outcome === 'stuck' && !resumeStalledTurn(state)) { stuck = true; break }
    }
    return { hash: stateHash(state, checkGameOver(state).winnerFaction, steps), steps, winner: checkGameOver(state).winnerFaction, stuck }
}

// ── 1. 单步推进：不依赖 store，也能把整局推起来 ──────────────
// 人类座位由 runSelfPlayStep 代打，AI 座位一律走 advanceOnce。
// 若 advanceOnce 抽错了，这里会推进不动或直接抛错。
{
    const state = createLocalMatch(Faction.COOL, 1000, false, 'brawl')
    let moved = 0
    let steps = 0
    for (; steps < 1500; steps++) {
        if (state.phase === GamePhase.GAME_OVER) break
        if (advanceOnce(state, { humanPlayerId: HUMAN_PLAYER_ID, aiPlayerId: AI_PLAYER_ID, hotseat: false })) { moved++; continue }
        if (state.phase === GamePhase.PLAYING && checkGameOver(state).over) break
        const step = runSelfPlayStep(state, { withPrior: false })
        if (step.outcome === 'stuck' && !resumeStalledTurn(state)) break
    }
    check('advanceOnce 能承担 AI 座位的推进', moved >= 20, `AI 推进 ${moved} 次 / 共 ${steps} 步 / 阶段 ${state.phase}`)
}

// ── 2. 跨线程往返：整局哈希必须与本地一致 ────────────────────
for (const seed of [1000, 1001]) {
    const local = playGame(seed, false)
    const remote = playGame(seed, true)
    check(
        `seed=${seed} 往返后终局一致`,
        local.hash === remote.hash && local.steps === remote.steps && !remote.stuck,
        `本地 ${local.steps} 步 ${local.hash.slice(0, 12)} ｜ 往返 ${remote.steps} 步 ${remote.hash.slice(0, 12)}`,
    )
}

// ── 3. Worker 侧跑的一步：能序列化、能回灌、与本地同一口径 ────
// `handleStepRequest` 就是 Worker 监听器调的那个函数，这里在 Node 里直接跑它，
// 验证"局面发过去、结果发回来"这条链路本身没有丢东西。
{
    const state = createLocalMatch(Faction.COOL, 1002, false, 'brawl')
    let guard = 0
    while (state.phase !== GamePhase.PLAYING && guard++ < 300) runSelfPlayStep(state, { withPrior: false })
    let advancedCount = 0
    let sawDecisions = false
    let hashStable = true
    let recordsSerializable = true
    let lastError = ''
    for (let i = 0; i < 240 && state.phase !== GamePhase.GAME_OVER; i++) {
        const res = handleStepRequest({
            token: i + 1,
            state: structuredClone(state),
            context: exportSessionContext(state),
            humanPlayerId: HUMAN_PLAYER_ID,
            aiPlayerId: AI_PLAYER_ID,
            hotseat: false,
        })
        if (!res.ok || !res.state || !res.context) {
            lastError = res.error ?? '回包不完整'
            break
        }
        if (res.advanced) {
            advancedCount++
            if (res.decisions.length > 0) {
                sawDecisions = true
                recordsSerializable &&= JSON.stringify(JSON.parse(JSON.stringify(res.decisions)))
                    === JSON.stringify(res.decisions)
            }
            // postMessage 会再拷一次：局面若含类实例/函数，这里哈希就会变
            hashStable &&= stateHash(structuredClone(res.state), undefined, 0) === stateHash(res.state, undefined, 0)
            Object.assign(state, res.state)
            importSessionContext(state, res.context)
            continue
        }
        // 这一步不属于 AI（人类座位/待响应）：本地代打一步，让局面继续往前走
        const step = runSelfPlayStep(state, { withPrior: false })
        if (step.outcome === 'stuck' && !resumeStalledTurn(state)) break
    }
    check('Worker 侧能连续推进 AI 座位', advancedCount >= 10, `推进 ${advancedCount} 次${lastError ? `｜${lastError}` : ''}`)
    check('Worker 侧产生了决策记录', sawDecisions)
    check('Worker 回包往返后局面不变', hashStable)
    check('Worker 回包的决策记录可序列化', recordsSerializable)
}

// ── 4. 终局发生在单步自动结算内部时不能被误报成套死 ────────────
// seed 5663：步首 processAutoExecutePending 结算伤害导致主帅阵亡、phase 切到 GAME_OVER；
// 随后 aiAct 因 phase 不为 PLAYING 返回 false，旧口径把这一拍返回 stuck。
{
    const state = createLocalMatch(Faction.WARM, 1003, false, 'brawl')
    state.phase = GamePhase.GAME_OVER
    const step = runSelfPlayStep(state, { withPrior: false })
    check('GAME_OVER 局面推进返回 continue 而不是 stuck', step.outcome === 'continue', `outcome=${step.outcome}`)
}

finishChecks('推进边界')
