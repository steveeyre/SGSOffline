import {
    Faction,
    GamePhase,
    GameState,
    SeatRole,
    type FourDraftState,
    type FourPickRecord,
    type GeneralDefinition,
    type GeneralPoolVersion,
} from 'sgsoffline-shared'
import { addLog } from '../../engine/game-state'
import { getGeneralById, getGeneralPool } from '../../engine/generals'
import { draftScore } from '../../engine/local-ai'
import { randomInt, shuffleInPlace } from '../../engine/rng'
import { fourLordSeatOf, fourSeatsOf, fourSlotOfSeat, getFourFormation, randomFourFormation, randomFourLordSeats } from './four-formations'

export const FOUR_DEFAULT_POOL: GeneralPoolVersion = 'brawl'
export const FOUR_CANDIDATE_COUNT = 24
/** 4v4 模式专属武将：不进乱斗池，只在 4v4 选将池出现 */
export const FOUR_EXCLUSIVE_GENERAL_IDS: readonly string[] = ['dongzhao_sp']

function expandBlocks(blocks: number[], first: Faction): Faction[] {
    const result: Faction[] = []
    let side = first
    for (const count of blocks) {
        for (let i = 0; i < count; i++) result.push(side)
        side = side === Faction.WARM ? Faction.COOL : Faction.WARM
    }
    return result
}

/** 禁将顺序：暖冷交替 6 步，每方 3 禁 */
export const FOUR_BAN_SEQUENCE: Faction[] = expandBlocks([1, 1, 1, 1, 1, 1], Faction.WARM)
/** 选将顺序：1-2-2-2-2-2-2-2-2-1，共 18 步，每方 9 将 */
export const FOUR_PICK_SEQUENCE: Faction[] = expandBlocks([1, 2, 2, 2, 2, 2, 2, 2, 2, 1], Faction.WARM)
/** 布阵顺序：1-2-2-2-1，共 5 步，每方 4 席 */
export const FOUR_DEPLOY_SEQUENCE: Faction[] = expandBlocks([1, 2, 2, 2, 1], Faction.WARM)

export function getFourGeneralPool(version: GeneralPoolVersion = FOUR_DEFAULT_POOL): GeneralDefinition[] {
    const base = getGeneralPool(version)
    const ids = new Set(base.map((g) => g.id))
    const exclusive = FOUR_EXCLUSIVE_GENERAL_IDS
        .filter((id) => !ids.has(id))
        .map((id) => getGeneralById(id))
        .filter((g): g is GeneralDefinition => g !== undefined)
    return [...base, ...exclusive]
}

export function createFourDraft(version: GeneralPoolVersion = FOUR_DEFAULT_POOL): FourDraftState {
    const formation = randomFourFormation()
    const seatFactions = [...formation.seatFactions]
    const candidates = shuffleInPlace([...getFourGeneralPool(version)])
        .slice(0, FOUR_CANDIDATE_COUNT)
        .map((g) => g.id)
    return {
        formationId: formation.id,
        seatFactions,
        lordSeats: randomFourLordSeats(seatFactions),
        phase: 'ban',
        candidates,
        banned: [],
        picks: [],
        deploy: Array(8).fill(null),
        deployLog: [],
    }
}

export function isFourDraftDone(draft: FourDraftState): boolean {
    return draft.deployLog.length >= FOUR_DEPLOY_SEQUENCE.length
}

/** 当前行动阵营与阶段；已全部完成时返回 null */
export function fourDraftTurn(draft: FourDraftState): { phase: FourDraftState['phase']; side: Faction; index: number } | null {
    if (draft.phase === 'ban') {
        if (draft.banned.length >= FOUR_BAN_SEQUENCE.length) return null
        return {
            phase: 'ban',
            side: FOUR_BAN_SEQUENCE[draft.banned.length],
            index: draft.banned.length,
        }
    }
    if (draft.phase === 'pick') {
        if (draft.picks.length >= FOUR_PICK_SEQUENCE.length) return null
        return {
            phase: 'pick',
            side: FOUR_PICK_SEQUENCE[draft.picks.length],
            index: draft.picks.length,
        }
    }
    if (draft.deployLog.length >= FOUR_DEPLOY_SEQUENCE.length) return null
    return {
        phase: 'deploy',
        side: FOUR_DEPLOY_SEQUENCE[draft.deployLog.length],
        index: draft.deployLog.length,
    }
}

export function fourCurrentSide(draft: FourDraftState): Faction | undefined {
    return fourDraftTurn(draft)?.side
}

/** 当前阵营在本块里还要连续行动几次（用于界面展示 1-2-2 等） */
export function fourTurnBlockRemaining(draft: FourDraftState): number {
    const turn = fourDraftTurn(draft)
    if (!turn) return 0
    const seq = turn.phase === 'ban' ? FOUR_BAN_SEQUENCE
        : turn.phase === 'pick' ? FOUR_PICK_SEQUENCE
            : FOUR_DEPLOY_SEQUENCE
    let remaining = 0
    for (let i = turn.index; i < seq.length && seq[i] === turn.side; i++) remaining++
    return remaining
}

export function fourBannedBy(draft: FourDraftState, side: Faction): string[] {
    return draft.banned.filter((_, i) => FOUR_BAN_SEQUENCE[i] === side)
}

export function fourPickedRecordsBy(draft: FourDraftState, side: Faction): FourPickRecord[] {
    return draft.picks.filter((record) => record.faction === side)
}

export function fourPickedBy(draft: FourDraftState, side: Faction): string[] {
    return fourPickedRecordsBy(draft, side).map((record) => record.generalId)
}

/** 布阵时当前方应填的最小未填座位号（下标） */
export function fourNextDeploySeat(draft: FourDraftState, side: Faction): number | undefined {
    return fourSeatsOf(draft.seatFactions, side).find((seat) => draft.deploy[seat] === null)
}

export function fourGeneralInPlay(draft: FourDraftState, generalId: string): boolean {
    return draft.deploy.some((id) => id === generalId)
}

function validGeneralId(draft: FourDraftState, generalId: string): boolean {
    return draft.candidates.includes(generalId) && !!getGeneralById(generalId)
}

export function fourBanGeneral(state: GameState, side: Faction, generalId: string): { error: string } | { done: boolean } {
    const draft = state.fourDraft
    if (!draft || state.phase !== GamePhase.GENERAL_PICK) return { error: '不在 4v4 禁选阶段' }
    const turn = fourDraftTurn(draft)
    if (!turn || turn.phase !== 'ban') return { error: '当前不在禁将阶段' }
    if (turn.side !== side) return { error: '还没到该阵营禁将' }
    if (!validGeneralId(draft, generalId)) return { error: '武将不在候选池中' }
    if (draft.banned.includes(generalId)) return { error: '该武将已被禁用' }
    draft.banned.push(generalId)
    const name = getGeneralById(generalId)?.name ?? generalId
    addLog(state, `【${side === Faction.WARM ? '暖方' : '冷方'}】禁用武将【${name}】`)
    if (draft.banned.length >= FOUR_BAN_SEQUENCE.length) draft.phase = 'pick'
    return { done: false }
}

export function fourPickGeneral(state: GameState, side: Faction, generalId: string): { error: string } | { done: boolean } {
    const draft = state.fourDraft
    if (!draft || state.phase !== GamePhase.GENERAL_PICK) return { error: '不在 4v4 选将阶段' }
    const turn = fourDraftTurn(draft)
    if (!turn || turn.phase !== 'pick') return { error: '当前不在选将阶段' }
    if (turn.side !== side) return { error: '还没到该阵营选将' }
    if (!validGeneralId(draft, generalId)) return { error: '武将不在候选池中' }
    if (draft.banned.includes(generalId)) return { error: '该武将已被禁用' }
    if (draft.picks.some((record) => record.generalId === generalId)) return { error: '武将已被选走' }
    draft.picks.push({ faction: side, generalId })
    const name = getGeneralById(generalId)?.name ?? generalId
    addLog(state, `【${side === Faction.WARM ? '暖方' : '冷方'}】选定武将【${name}】`)
    if (draft.picks.length >= FOUR_PICK_SEQUENCE.length) {
        draft.phase = 'deploy'
        draft.deploy = Array(8).fill(null)
        state.phase = GamePhase.DEPLOY
    }
    return { done: false }
}

export function fourDeployGeneral(
    state: GameState,
    side: Faction,
    generalId: string,
): { error: string } | { done: boolean; seat: number } {
    const draft = state.fourDraft
    if (!draft || (state.phase !== GamePhase.DEPLOY && state.phase !== GamePhase.GENERAL_PICK)) {
        return { error: '不在 4v4 布阵阶段' }
    }
    const turn = fourDraftTurn(draft)
    if (!turn || turn.phase !== 'deploy') return { error: '当前不在布阵阶段' }
    if (turn.side !== side) return { error: '还没到该阵营布阵' }
    if (!validGeneralId(draft, generalId) || draft.banned.includes(generalId)) return { error: '武将不在候选池中' }
    if (!fourPickedBy(draft, side).includes(generalId)) return { error: '只能选择本方已选武将' }
    if (fourGeneralInPlay(draft, generalId)) return { error: '该武将已经上阵' }
    const seat = fourNextDeploySeat(draft, side)
    if (seat === undefined) return { error: '本方已无待布阵座位' }
    draft.deploy[seat] = generalId
    draft.deployLog.push({ faction: side, seat, generalId })
    const name = getGeneralById(generalId)?.name ?? generalId
    const lord = draft.lordSeats.includes(seat) ? '（主公）' : ''
    addLog(state, `【${side === Faction.WARM ? '暖方' : '冷方'}】【${seat + 1} 号位${lord}】布阵武将【${name}】`)
    return { done: isFourDraftDone(draft), seat }
}

// ── AI 禁选 / 布阵 ─────────────────────────────────────────────────────

function pickedDefs(draft: FourDraftState, side: Faction): GeneralDefinition[] {
    return fourPickedBy(draft, side)
        .map((id) => getGeneralById(id))
        .filter((g): g is GeneralDefinition => !!g)
}

function availableCandidates(draft: FourDraftState): GeneralDefinition[] {
    const taken = new Set([...draft.banned, ...draft.picks.map((p) => p.generalId)])
    return draft.candidates
        .filter((id) => !taken.has(id))
        .map((id) => getGeneralById(id))
        .filter((g): g is GeneralDefinition => !!g)
}

function bestDraftChoice(
    pool: GeneralDefinition[],
    ally: GeneralDefinition[],
    rival: GeneralDefinition[],
    side: Faction,
    slot?: ReturnType<typeof fourSlotOfSeat>,
): GeneralDefinition | undefined {
    if (pool.length === 0) return undefined
    let best = pool[0]
    let bestScore = -Infinity
    for (const def of pool) {
        const ctx = slot ? { faction: side, pickStep: 0, slot } : { faction: side, pickStep: 0 }
        const score = draftScore(def, ally, rival, ctx).total
        if (score > bestScore) {
            bestScore = score
            best = def
        }
    }
    return best
}

function aiFourDraftStep(state: GameState, side: Faction): { error: string } | void {
    const draft = state.fourDraft
    if (!draft) return { error: '没有 4v4 草稿状态' }
    const turn = fourDraftTurn(draft)
    if (!turn || turn.side !== side) return { error: '还没到该阵营行动' }
    const other = side === Faction.WARM ? Faction.COOL : Faction.WARM
    if (turn.phase === 'ban') {
        const def = bestDraftChoice(availableCandidates(draft), [], [], side)
        if (!def) return { error: '没有可禁武将' }
        const res = fourBanGeneral(state, side, def.id)
        return 'error' in res ? res : undefined
    }
    if (turn.phase === 'pick') {
        const def = bestDraftChoice(availableCandidates(draft), pickedDefs(draft, side), pickedDefs(draft, other), side)
        if (!def) return { error: '没有可选武将' }
        const res = fourPickGeneral(state, side, def.id)
        return 'error' in res ? res : undefined
    }
    const seat = fourNextDeploySeat(draft, side)
    if (seat === undefined) return { error: '没有待布阵座位' }
    const deployed = new Set(draft.deploy.filter((id): id is string => !!id))
    const pool = pickedDefs(draft, side).filter((g) => !deployed.has(g.id))
    const slot = fourSlotOfSeat(draft.seatFactions, draft.lordSeats, seat)
    const def = bestDraftChoice(pool, [], [], side, slot)
    if (!def) return { error: '本方没有可布阵武将' }
    const res = fourDeployGeneral(state, side, def.id)
    return 'error' in res ? res : undefined
}

/**
 * 规则 AI 连续执行 4v4 草稿动作，直到轮到 stopSide（人类方）或全部完成。
 * stopSide 为空表示双方都由 AI 行动（自对弈 / 测试）。
 */
export function advanceFourAiDraft(
    state: GameState,
    stopSide?: Faction | null,
    onDone?: () => void,
): boolean {
    const draft = state.fourDraft
    if (!draft) return false
    let acted = false
    for (let guard = 0; guard < 64; guard++) {
        const turn = fourDraftTurn(draft)
        if (!turn) {
            onDone?.()
            return acted
        }
        if (stopSide && turn.side === stopSide) return acted
        const res = aiFourDraftStep(state, turn.side)
        if (res && 'error' in res) return acted
        acted = true
    }
    return acted
}

export function fourPointBanIds(draft: FourDraftState): string[] {
    return [...draft.banned]
}

export function fourDraftLogSummary(draft: FourDraftState): string {
    const formation = getFourFormation(draft.formationId)
    const warmLord = fourLordSeatOf(draft.lordSeats, draft.seatFactions, Faction.WARM)
    const coolLord = fourLordSeatOf(draft.lordSeats, draft.seatFactions, Faction.COOL)
    return `4v4 阵型【${formation.name}】，暖方主公 ${(warmLord ?? -1) + 1} 号位，冷方主公 ${(coolLord ?? -1) + 1} 号位`
}

export function fourRoleOfSeat(draft: FourDraftState, seat: number): SeatRole {
    return draft.lordSeats.includes(seat) ? SeatRole.FOUR_LORD : SeatRole.FLANK_A
}

export function fourSideOfSeat(seatFactions: readonly Faction[], seat: number): Faction {
    return seatFactions[seat] ?? Faction.WARM
}
