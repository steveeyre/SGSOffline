/**
 * 血战到底：8 席双阵营建局、布阵落座与开局。
 * 冷色 1–4 号位（下标 0–3），暖色 5–8 号位（下标 4–7）；无主公位、无阵型。
 */
import {
    Faction,
    GameMode,
    GamePhase,
    GameState,
    Player,
    SeatRole,
    SkillLimitRule,
    TurnPhase,
    type BloodyBattleState,
} from 'sgsoffline-shared'
import { createDeck, shuffleDeck } from '../../engine/cards'
import { deckMetaFromDeck } from '../../engine/deck-meta'
import { drawCards } from '../../engine/deck'
import { addLog, createGeneralInstance } from '../../engine/game-state'
import { applyLordSkillModeRule } from '../../engine/lord-skill-rules'
import { initGameActions } from '../../engine/game-actions/lifecycle'
import { getGeneralById, type GeneralPoolVersion } from '../../engine/generals'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID, HUMAN2_PLAYER_ID } from '../../engine/local-match'
import { newRandomSeed, setRandomSeed } from '../../engine/rng'
import { resetSkillUses } from '../../engine/skill-limit'
import {
    advanceBloodyAiDraft,
    bloodyDeployRevealed,
    bloodyDraftLogSummary,
    bloodyDraftStage,
    createBloodyDraft,
    BLOODY_DEFAULT_POOL,
    BLOODY_SEAT_FACTIONS,
} from './bloody-draft'
import { runBloodyStartOfGame } from './bloody-start'
import { triggerRoundStartHooks } from '../../engine/round-hooks'

export const BLOODY_SEAT_COUNT = 8

export function bloodySeatOfSideSlot(side: Faction, slot: number): number {
    return (side === Faction.COOL ? 0 : 4) + slot
}

export function createBloodyMatch(
    humanFaction: Faction,
    seed: number = newRandomSeed(),
    autoDraft = true,
    skillLimitRule?: SkillLimitRule,
    weaponEnhance?: boolean,
    hotseat = false,
    poolVersion: GeneralPoolVersion = BLOODY_DEFAULT_POOL,
): GameState {
    initGameActions()
    setRandomSeed(seed)
    const humanSide = hotseat ? Faction.WARM : humanFaction
    const aiFaction = humanSide === Faction.WARM ? Faction.COOL : Faction.WARM
    const human: Player = hotseat
        ? { id: HUMAN_PLAYER_ID, nickname: '暖色', faction: Faction.WARM }
        : { id: HUMAN_PLAYER_ID, nickname: '我', faction: humanFaction }
    const opponent: Player = hotseat
        ? { id: HUMAN2_PLAYER_ID, nickname: '冷色', faction: Faction.COOL }
        : { id: AI_PLAYER_ID, nickname: 'AI', faction: aiFaction }
    // 血战座位：1–4 号位冷色（下标 0–3），5–8 号位暖色（下标 4–7）；冷色 1 号位即下标 0
    const warmPlayerId = hotseat
        ? HUMAN_PLAYER_ID
        : (humanSide === Faction.WARM ? HUMAN_PLAYER_ID : AI_PLAYER_ID)
    const coolPlayerId = hotseat
        ? HUMAN2_PLAYER_ID
        : (humanSide === Faction.COOL ? HUMAN_PLAYER_ID : AI_PLAYER_ID)
    const draft = createBloodyDraft(poolVersion)
    const state: GameState = {
        variant: 'standard',
        phase: GamePhase.GENERAL_PICK,
        mode: GameMode.BLOODY_BATTLE,
        poolVersion,
        skillLimitRule,
        weaponEnhance,
        bloodyHumanSide: humanSide,
        bloodyDraft: draft,
        players: { [human.id]: human, [opponent.id]: opponent },
        factionPlayerIds: {
            [Faction.WARM]: warmPlayerId,
            [Faction.COOL]: coolPlayerId,
        },
        generals: [],
        deck: [],
        discard: [],
        turnPhase: TurnPhase.TURN_START,
        activePlayerFaction: Faction.COOL,
        activeGeneralIndex: -1,
        attackUsedThisTurn: 0,
        pendingResponseQueue: [],
        roundState: { roundNumber: 0, firstMover: Faction.COOL, currentActionStep: 0 },
        log: [],
    }
    addLog(state, `随机种子 ${seed}（出现异常时可用此种子复现本局）`)
    addLog(state, bloodyDraftLogSummary(draft))
    if (autoDraft && !hotseat) advanceBloodyAiDraft(state, humanSide, () => setupBloodyPlay(state))
    return state
}

/** 双方布阵亮出 → 8 席落座、各摸 4 张起始手牌、补跑开局技能，等待冷色先选行动角色 */
export function setupBloodyPlay(state: GameState): void {
    const draft = state.bloodyDraft
    if (!draft) return
    if (state.phase !== GamePhase.GENERAL_PICK && state.phase !== GamePhase.DEPLOY) return
    if (bloodyDraftStage(draft) !== 'done' || !bloodyDeployRevealed(draft)) return

    state.generals = Array.from({ length: BLOODY_SEAT_COUNT }, (_, seat) => {
        const faction = BLOODY_SEAT_FACTIONS[seat]
        const slot = seat % 4
        const id = draft.deploy[faction][slot]
        const def = getGeneralById(id)
        if (!def) throw new Error(`血战到底布阵武将不存在：${id}`)
        const playerId = state.factionPlayerIds[faction]
        const general = createGeneralInstance(def, playerId, faction, SeatRole.BLOODY_FIGHTER)
        applyLordSkillModeRule(general, GameMode.BLOODY_BATTLE)
        return general
    })

    const deck = createDeck('tongshuai161', state.weaponEnhance === true)
    state.deckMeta = { size: deck.length, counts: { ...deckMetaFromDeck(deck).counts } }
    state.deck = shuffleDeck(deck)

    // 8 席各 4 张起始手牌；血战没有 8 号位额外加牌与 7/8 号位置换
    for (const general of state.generals) {
        general.hand = drawCards(state, 4)
    }

    const reserves: Record<Faction, string[]> = {
        [Faction.WARM]: draft.picked[Faction.WARM].filter((id) => !draft.deploy[Faction.WARM].includes(id)),
        [Faction.COOL]: draft.picked[Faction.COOL].filter((id) => !draft.deploy[Faction.COOL].includes(id)),
    }
    const bloodyBattle: BloodyBattleState = {
        reserves,
        deaths: { [Faction.WARM]: 0, [Faction.COOL]: 0 },
        actedSeats: [],
        waitingActorSide: Faction.COOL,
    }
    state.bloodyBattle = bloodyBattle

    state.phase = GamePhase.PLAYING
    state.turnPhase = TurnPhase.TURN_START
    state.roundState = { roundNumber: 1, firstMover: Faction.COOL, currentActionStep: 0 }
    state.roundSerial = 0
    state.currentActionUnit = undefined
    state.activeGeneralIndex = -1
    state.activePlayerFaction = Faction.COOL
    state.attackUsedThisTurn = 0
    state.slashUsedThisTurn = 0
    for (const general of state.generals) resetSkillUses(general)

    addLog(state, '双方布阵已亮出，8 名武将落座，各获得 4 张起始手牌')
    runBloodyStartOfGame(state)
    // 第 1 行动轮也要触发「每轮开始时」钩子（与统率三军开局 startNewRound 一致）
    triggerRoundStartHooks(state)
}

export { advanceBloodyAiDraft, bloodyDraftLogSummary }