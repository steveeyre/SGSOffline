/**
 * 血战到底：禁将（暖先手 1-1-1-1-1-1）、选将（暖先手 1-2-2-2-2-2-2-2-2-1）、
 * 双方同时布阵（各一次提交 4 席，亮出前互相不可见）的纯逻辑。
 */
import {
    Faction,
    GamePhase,
    GameState,
    type BloodyDraftClientView,
    type BloodyDraftState,
    type GeneralDefinition,
    type GeneralPoolVersion,
} from 'sgsoffline-shared'
import { addLog } from '../../engine/game-state'
import { getGeneralById, getGeneralPool } from '../../engine/generals'
import { draftScore } from '../../engine/local-ai'
import { randomInt, shuffleInPlace } from '../../engine/rng'

export const BLOODY_DEFAULT_POOL: GeneralPoolVersion = 'brawl'
export const BLOODY_CANDIDATE_COUNT = 24
export const BLOODY_SEATS_PER_SIDE = 4
export const BLOODY_PICKS_PER_SIDE = 9
export const BLOODY_LOSS_DEATHS = 6
/** 血战座位阵营：1–4 号位（下标 0–3）冷色，5–8 号位（下标 4–7）暖色 */
export const BLOODY_SEAT_FACTIONS: readonly Faction[] = [
    Faction.COOL, Faction.COOL, Faction.COOL, Faction.COOL,
    Faction.WARM, Faction.WARM, Faction.WARM, Faction.WARM,
]

function expandBlocks(blocks: number[], first: Faction): Faction[] {
    const result: Faction[] = []
    let side = first
    for (const count of blocks) {
        for (let i = 0; i < count; i++) result.push(side)
        side = side === Faction.WARM ? Faction.COOL : Faction.WARM
    }
    return result
}

/** 禁将顺序：暖先手，1-1-1-1-1-1（每方 3 禁） */
export const BLOODY_BAN_SEQUENCE: Faction[] = expandBlocks([1, 1, 1, 1, 1, 1], Faction.WARM)
/** 选将顺序：暖先手，1-2-2-2-2-2-2-2-2-1（每方 9 将） */
export const BLOODY_PICK_SEQUENCE: Faction[] = expandBlocks([1, 2, 2, 2, 2, 2, 2, 2, 2, 1], Faction.WARM)

export type BloodyDraftStage = 'ban' | 'pick' | 'deploy' | 'done'

export function bloodyDraftStage(draft: Pick<BloodyDraftState, 'banCursor' | 'pickCursor' | 'deployReady'>): BloodyDraftStage {
    if (draft.banCursor < BLOODY_BAN_SEQUENCE.length) return 'ban'
    if (draft.pickCursor < BLOODY_PICK_SEQUENCE.length) return 'pick'
    if (draft.deployReady[Faction.WARM] && draft.deployReady[Faction.COOL]) return 'done'
    return 'deploy'
}

export function createBloodyDraft(version: GeneralPoolVersion = BLOODY_DEFAULT_POOL): BloodyDraftState {
    const candidates = shuffleInPlace([...getGeneralPool(version)])
        .slice(0, BLOODY_CANDIDATE_COUNT)
        .map((g) => g.id)
    return {
        candidates,
        banned: [],
        banCursor: 0,
        picked: { [Faction.WARM]: [], [Faction.COOL]: [] },
        pickCursor: 0,
        deploy: { [Faction.WARM]: [], [Faction.COOL]: [] },
        deployReady: { [Faction.WARM]: false, [Faction.COOL]: false },
    }
}

export function bloodyCurrentSide(draft: Pick<BloodyDraftState, 'banCursor' | 'pickCursor' | 'deployReady'>): Faction | undefined {
    const stage = bloodyDraftStage(draft)
    if (stage === 'ban') return BLOODY_BAN_SEQUENCE[draft.banCursor]
    if (stage === 'pick') return BLOODY_PICK_SEQUENCE[draft.pickCursor]
    return undefined
}

/** 当前连续行动块还剩几步（界面展示 1-2-2… 用） */
export function bloodyTurnBlockRemaining(
    draft: Pick<BloodyDraftState, 'banCursor' | 'pickCursor' | 'deployReady'>,
): number {
    const stage = bloodyDraftStage(draft)
    if (stage === 'ban') {
        const side = BLOODY_BAN_SEQUENCE[draft.banCursor]
        let remaining = 0
        for (let i = draft.banCursor; i < BLOODY_BAN_SEQUENCE.length && BLOODY_BAN_SEQUENCE[i] === side; i++) remaining++
        return remaining
    }
    if (stage === 'pick') {
        const side = BLOODY_PICK_SEQUENCE[draft.pickCursor]
        let remaining = 0
        for (let i = draft.pickCursor; i < BLOODY_PICK_SEQUENCE.length && BLOODY_PICK_SEQUENCE[i] === side; i++) remaining++
        return remaining
    }
    return 0
}

export function bloodyBannedBy(draft: Pick<BloodyDraftState, 'banned'>, side: Faction): string[] {
    return draft.banned.filter((_, i) => BLOODY_BAN_SEQUENCE[i] === side)
}

export function bloodyDeployRevealed(draft: Pick<BloodyDraftState, 'deployReady'>): boolean {
    return draft.deployReady[Faction.WARM] && draft.deployReady[Faction.COOL]
}

function validCandidate(draft: BloodyDraftState, generalId: string): boolean {
    return draft.candidates.includes(generalId) && !!getGeneralById(generalId)
}

export function bloodyBanGeneral(
    state: GameState,
    side: Faction,
    generalId: string,
): { error: string } | { done: boolean } {
    const draft = state.bloodyDraft
    if (!draft || state.phase !== GamePhase.GENERAL_PICK) return { error: '不在血战到底禁选阶段' }
    if (bloodyDraftStage(draft) !== 'ban') return { error: '当前不在禁将阶段' }
    if (BLOODY_BAN_SEQUENCE[draft.banCursor] !== side) return { error: '还没到该阵营禁将' }
    if (!validCandidate(draft, generalId)) return { error: '武将不在候选池中' }
    if (draft.banned.includes(generalId)) return { error: '该武将已被禁用' }
    if (draft.picked[Faction.WARM].includes(generalId) || draft.picked[Faction.COOL].includes(generalId)) {
        return { error: '该武将已被选走' }
    }
    draft.banned.push(generalId)
    draft.banCursor += 1
    addLog(state, `【${side === Faction.WARM ? '暖方' : '冷方'}】禁用武将【${getGeneralById(generalId)?.name ?? generalId}】`)
    return { done: bloodyDraftStage(draft) !== 'ban' }
}

export function bloodyPickGeneral(
    state: GameState,
    side: Faction,
    generalId: string,
): { error: string } | { done: boolean } {
    const draft = state.bloodyDraft
    if (!draft || state.phase !== GamePhase.GENERAL_PICK) return { error: '不在血战到底选将阶段' }
    if (bloodyDraftStage(draft) !== 'pick') return { error: '当前不在选将阶段' }
    if (BLOODY_PICK_SEQUENCE[draft.pickCursor] !== side) return { error: '还没到该阵营选将' }
    if (!validCandidate(draft, generalId)) return { error: '武将不在候选池中' }
    if (draft.banned.includes(generalId)) return { error: '该武将已被禁用' }
    if (draft.picked[Faction.WARM].includes(generalId) || draft.picked[Faction.COOL].includes(generalId)) {
        return { error: '武将已被选走' }
    }
    draft.picked[side].push(generalId)
    draft.pickCursor += 1
    addLog(state, `【${side === Faction.WARM ? '暖方' : '冷方'}】选定武将【${getGeneralById(generalId)?.name ?? generalId}】`)
    if (bloodyDraftStage(draft) === 'deploy') {
        state.phase = GamePhase.DEPLOY
        addLog(state, '双方同时布阵：各提交 4 名武将的 1–4 席顺序，双方提交后亮出')
    }
    return { done: bloodyDraftStage(draft) === 'deploy' }
}

export function bloodyDeployLineup(
    state: GameState,
    side: Faction,
    lineup: string[],
): { error: string } | { done: boolean } {
    const draft = state.bloodyDraft
    if (!draft || (state.phase !== GamePhase.DEPLOY && state.phase !== GamePhase.GENERAL_PICK)) {
        return { error: '不在血战到底布阵阶段' }
    }
    if (bloodyDraftStage(draft) !== 'deploy') return { error: '当前不在布阵阶段' }
    if (draft.deployReady[side]) return { error: '本方已经提交布阵' }
    if (lineup.length !== BLOODY_SEATS_PER_SIDE) return { error: '须提交 4 名武将' }
    if (new Set(lineup).size !== lineup.length) return { error: '布阵武将不能重复' }
    const picked = draft.picked[side]
    for (const id of lineup) {
        if (!picked.includes(id)) return { error: '只能选择本方已选的 9 名武将' }
    }
    draft.deploy[side] = [...lineup]
    draft.deployReady[side] = true
    // 先提交方只公开“已提交”，不得把具体 4 席与座位顺序写进对方可见日志；双方齐备后再统一亮出
    addLog(state, `【${side === Faction.WARM ? '暖方' : '冷方'}】已提交布阵，等待对方提交后同时亮出`)
    const done = bloodyDeployRevealed(draft)
    if (done) {
        const sideNames = (s: Faction) => {
            const base = s === Faction.WARM ? 5 : 1
            const names = (draft.deploy[s] ?? []).map((id, i) =>
                `${base + i}号位【${getGeneralById(id ?? '')?.name ?? id ?? ''}】`).join('、')
            return `${s === Faction.WARM ? '暖方' : '冷方'}：${names}`
        }
        addLog(state, `双方布阵亮出（${sideNames(Faction.WARM)}；${sideNames(Faction.COOL)}）`)
    }
    return { done }
}

/** 从 24 名候选里去掉已禁与已选，供 AI 与界面使用 */
export function bloodyAvailableCandidates(draft: BloodyDraftState): GeneralDefinition[] {
    const taken = new Set([
        ...draft.banned,
        ...draft.picked[Faction.WARM],
        ...draft.picked[Faction.COOL],
    ])
    return draft.candidates
        .filter((id) => !taken.has(id))
        .map((id) => getGeneralById(id))
        .filter((g): g is GeneralDefinition => !!g)
}

function pickedDefs(draft: BloodyDraftState, side: Faction): GeneralDefinition[] {
    return draft.picked[side]
        .map((id) => getGeneralById(id))
        .filter((g): g is GeneralDefinition => !!g)
}

function bestDraftChoice(
    pool: GeneralDefinition[],
    ally: GeneralDefinition[],
    rival: GeneralDefinition[],
    side: Faction,
): GeneralDefinition | undefined {
    if (pool.length === 0) return undefined
    let best = pool[0]
    let bestScore = -Infinity
    for (const def of pool) {
        const score = draftScore(def, ally, rival, { faction: side, pickStep: 0 }).total
        if (score > bestScore) {
            bestScore = score
            best = def
        }
    }
    return best
}

function aiBloodyLineup(draft: BloodyDraftState, side: Faction): string[] {
    const other = side === Faction.WARM ? Faction.COOL : Faction.WARM
    const ranked = pickedDefs(draft, side)
        .map((def) => ({
            id: def.id,
            score: draftScore(def, [], pickedDefs(draft, other), { faction: side, pickStep: 0 }).total,
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, BLOODY_SEATS_PER_SIDE)
        .map((x) => x.id)
    // 最强的最前放在本方 1 号位（冷色先手 / 暖色首位），其余按分值顺排
    return ranked
}

function aiBloodyDraftStep(state: GameState, side: Faction): { error: string } | void {
    const draft = state.bloodyDraft
    if (!draft) return { error: '没有血战到底禁选状态' }
    const stage = bloodyDraftStage(draft)
    const other = side === Faction.WARM ? Faction.COOL : Faction.WARM
    if (stage === 'ban') {
        if (BLOODY_BAN_SEQUENCE[draft.banCursor] !== side) return { error: '还没到该阵营禁将' }
        const def = bestDraftChoice(bloodyAvailableCandidates(draft), [], [], side)
        if (!def) return { error: '没有可禁武将' }
        const res = bloodyBanGeneral(state, side, def.id)
        return 'error' in res ? res : undefined
    }
    if (stage === 'pick') {
        if (BLOODY_PICK_SEQUENCE[draft.pickCursor] !== side) return { error: '还没到该阵营选将' }
        const def = bestDraftChoice(bloodyAvailableCandidates(draft), pickedDefs(draft, side), pickedDefs(draft, other), side)
        if (!def) return { error: '没有可选武将' }
        const res = bloodyPickGeneral(state, side, def.id)
        return 'error' in res ? res : undefined
    }
    if (stage === 'deploy' && !draft.deployReady[side]) {
        const lineup = aiBloodyLineup(draft, side)
        if (lineup.length !== BLOODY_SEATS_PER_SIDE) return { error: '本方没有可布阵武将' }
        const res = bloodyDeployLineup(state, side, lineup)
        return 'error' in res ? res : undefined
    }
    return undefined
}

/**
 * 规则 AI 连续执行血战到底禁选/选将/布阵动作：
 * 禁选与选将按顺序推进；布阵阶段 AI 可先提交自己的 4 席，不提前亮给人类，
 * 人类提交后双方齐备再由调用方 setup。stopSide 为空表示双方都由 AI 行动。
 */
export function advanceBloodyAiDraft(
    state: GameState,
    stopSide?: Faction | null,
    onDone?: () => void,
): boolean {
    const draft = state.bloodyDraft
    if (!draft) return false
    let acted = false
    for (let guard = 0; guard < 64; guard++) {
        const stage = bloodyDraftStage(draft)
        if (stage === 'done') {
            onDone?.()
            return acted
        }
        if (stage === 'deploy') {
            // 双方同时布阵：只有非人类方交给 AI；人类方需在界面上一次提交 4 席
            for (const side of [Faction.WARM, Faction.COOL]) {
                if (side === stopSide || draft.deployReady[side]) continue
                const res = aiBloodyDraftStep(state, side)
                if (res && 'error' in res) return acted
                acted = true
            }
            if (bloodyDeployRevealed(draft)) {
                onDone?.()
                return acted
            }
            return acted
        }
        const side = stage === 'ban' ? BLOODY_BAN_SEQUENCE[draft.banCursor] : BLOODY_PICK_SEQUENCE[draft.pickCursor]
        if (stopSide && side === stopSide) return acted
        const res = aiBloodyDraftStep(state, side)
        if (res && 'error' in res) return acted
        acted = true
    }
    return acted
}

/** 把服务端草稿脱敏为当前视角的布阵视图：对方未亮出的布阵不下发 */
export function toBloodyDraftClientView(draft: BloodyDraftState, myFaction: Faction): BloodyDraftClientView {
    const revealed = bloodyDeployRevealed(draft)
    const deploy: Partial<Record<Faction, string[]>> = {}
    if (revealed) {
        deploy[Faction.WARM] = [...draft.deploy[Faction.WARM]]
        deploy[Faction.COOL] = [...draft.deploy[Faction.COOL]]
    } else if (draft.deployReady[myFaction]) {
        deploy[myFaction] = [...draft.deploy[myFaction]]
    }
    return {
        candidates: [...draft.candidates],
        banned: [...draft.banned],
        banCursor: draft.banCursor,
        picked: {
            [Faction.WARM]: [...draft.picked[Faction.WARM]],
            [Faction.COOL]: [...draft.picked[Faction.COOL]],
        },
        pickCursor: draft.pickCursor,
        deployReady: { ...draft.deployReady },
        deploy,
    }
}

export function bloodyDraftLogSummary(draft: BloodyDraftState): string {
    return `血战到底：24 名候选，暖先禁（每方 3）→ 暖先选（每方 9）→ 同时布阵（冷色 1–4 号位 / 暖色 5–8 号位）`
}

/** 测试/夹具用：随机候选池前 24 个（不洗牌） */
export function bloodyDraftCandidatesFromPool(version: GeneralPoolVersion = BLOODY_DEFAULT_POOL): string[] {
    const all = [...getGeneralPool(version)]
    const picked: string[] = []
    while (picked.length < BLOODY_CANDIDATE_COUNT && all.length > 0) {
        picked.push(all.splice(randomInt(all.length), 1)[0].id)
    }
    return picked
}