import { GamePhase, GameState } from 'sgsoffline-shared'
import { runSelfPlayLoop, type SelfPlayDecision, type SelfPlayLoopResult } from '../../engine/selfplay-loop'
import { aiLandlordDraft } from './landlord-draft'
import { createLandlordMatch, landlordPickGeneral, type LandlordSide } from './landlord-match'
import type { GeneralPoolVersion } from '../../engine/generals'

export interface DdzSelfPlayResult extends SelfPlayLoopResult {
    side: LandlordSide
}

export type DdzSelfPlayTrace = SelfPlayDecision

export interface DdzSelfPlayOptions {
    maxSteps?: number
    oddityMode?: boolean
    poolVersion?: GeneralPoolVersion
    onDecision?: (trace: DdzSelfPlayTrace) => void
    /** 决策前快照：离线秩审计使用，不影响对局推进。 */
    onSnapshot?: (state: GameState) => void
}

/** 让人类席位也按 AI 的思路选将，使自对弈能完整跑完 */
function finishDraft(state: GameState): void {
    for (let i = 0; i < 3; i++) {
        const pick = state.landlordPick
        if (!pick) return
        const seat = pick.picked.findIndex((id) => id === null)
        if (seat < 0) break
        aiLandlordDraft(state)
        if (state.landlordPick!.picked[seat] === null) {
            const def = state.landlordPick!.pools[seat][0]
            landlordPickGeneral(state, seat, def.id)
        }
    }
}

/** 用固定种子跑一局斗地主全 AI 对局；side 只决定人类席位，双方都由 AI 决策 */
export function runDdzSelfPlay(
    side: LandlordSide,
    seed: number,
    options: DdzSelfPlayOptions = {},
): DdzSelfPlayResult {
    const state = createLandlordMatch(side, seed, true, options.oddityMode ?? false,
        undefined, undefined, false, options.poolVersion)
    finishDraft(state)
    const result = runSelfPlayLoop(seed, state, {
        maxSteps: options.maxSteps,
        step: { resumeBeforeNegate: true, withPrior: true, onBeforeAct: options.onSnapshot },
        onDecision: options.onDecision,
    })
    return { ...result, side }
}
