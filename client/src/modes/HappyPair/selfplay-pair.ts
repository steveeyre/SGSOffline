import { type Faction, GamePhase, GameState } from 'sgsoffline-shared'
import { runSelfPlayLoop, type SelfPlayDecision, type SelfPlayLoopResult } from '../../engine/selfplay-loop'
import { pickBestForPool } from './pair-draft'
import { createPairMatch, pairPickGeneral, setupPairPlay } from './pair-match'
import type { GeneralPoolVersion } from '../../engine/generals'

export type PairSelfPlayResult = SelfPlayLoopResult
export type PairSelfPlayTrace = SelfPlayDecision

export interface PairSelfPlayOptions {
    maxSteps?: number
    oddityMode?: boolean
    poolVersion?: GeneralPoolVersion
    onDecision?: (trace: PairSelfPlayTrace) => void
    /** 决策前快照：离线秩审计使用，不影响对局推进。 */
    onSnapshot?: (state: GameState) => void
}

/** 让人类席位也按 AI 的思路选将，使自对弈能完整跑完 */
function finishDraft(state: GameState): void {
    for (let guard = 0; guard < 6 && state.phase === GamePhase.GENERAL_PICK; guard++) {
        const pick = state.pairPick
        if (!pick) return
        const seat = pick.picked.findIndex((id) => id === null)
        if (seat < 0) {
            setupPairPlay(state)
            return
        }
        const allyPicked = pick.picked
            .map((id, i) => (id ? pick.pools[i].find((g) => g.id === id) : undefined))
            .filter((g): g is NonNullable<typeof g> => !!g)
        const def = pickBestForPool(pick.pools[seat], allyPicked)
        pairPickGeneral(state, seat, def.id)
    }
}

function dump(state: GameState, steps: number, seed: number): void {
    console.log('--- STUCK (pair) ---')
    console.log('seed', seed, 'steps', steps, 'phase', state.phase, 'turnPhase', state.turnPhase)
    console.log('round', JSON.stringify(state.roundState), 'active', state.activeGeneralIndex, 'faction', state.activePlayerFaction)
    console.log('pending', state.pendingResponseQueue[0]
        ? `${state.pendingResponseQueue[0].type}@${state.pendingResponseQueue[0].targetGeneralIndex} ${JSON.stringify(state.pendingResponseQueue[0].context ?? {})}`
        : 'none')
    console.log('generals', state.generals
        .map((g, i) => `${i}:${g.generalId}/${g.faction}/hp${g.hp}/${g.hand.length}手`)
        .join(' | '))
    console.log('log tail:')
    for (const line of state.log.slice(-40).map((l) => l.text)) console.log('  ', line)
}

/** 用固定种子跑一局欢乐成双全 AI 对局 */
export function runPairSelfPlay(
    seed: number,
    humanFaction: Faction,
    options: PairSelfPlayOptions = {},
): PairSelfPlayResult {
    const state = createPairMatch(humanFaction, seed, true, options.oddityMode ?? false,
        undefined, undefined, false, options.poolVersion)
    finishDraft(state)
    return runSelfPlayLoop(seed, state, {
        maxSteps: options.maxSteps,
        step: { resumeBeforeNegate: true, withPrior: true, onBeforeAct: options.onSnapshot },
        onDecision: options.onDecision,
        onStuck: (stuck, steps) => dump(stuck, steps, seed),
    })
}
