import {
    Faction,
    GameMode,
    GamePhase,
    GameState,
    Player,
    ResponseType,
    SeatRole,
    SkillLimitRule,
    TurnPhase,
} from 'sgsoffline-shared'
import { createDeck, shuffleDeck } from '../../engine/cards'
import { deckMetaFromDeck } from '../../engine/deck-meta'
import { drawCards } from '../../engine/deck'
import { addLog, createGeneralInstance } from '../../engine/game-state'
import { applyLordSkillModeRule, grantWeidiLordSkills } from '../../engine/lord-skill-rules'
import { initGameActions } from '../../engine/game-actions/lifecycle'
import { getGeneralById, type GeneralPoolVersion } from '../../engine/generals'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID, HUMAN2_PLAYER_ID } from '../../engine/local-match'
import { newRandomSeed, setRandomSeed } from '../../engine/rng'
import { resetSkillUses } from '../../engine/skill-limit'
import { advanceFourAiDraft, createFourDraft, fourDraftLogSummary, fourRoleOfSeat, FOUR_DEFAULT_POOL } from './four-draft'
import { fourSeatsOf } from './four-formations'

export const FOUR_SEAT_COUNT = 8

export function fourSeatsOfFaction(seatFactions: readonly Faction[], faction: Faction): number[] {
    return fourSeatsOf(seatFactions, faction)
}

/** 创建 4v4 单机对局：本地玩家与 PC 各控制一方 4 名角色 */
export function createFourMatch(
    humanFaction: Faction,
    seed: number = newRandomSeed(),
    autoDraft = true,
    skillLimitRule?: SkillLimitRule,
    weaponEnhance?: boolean,
    hotseat = false,
    poolVersion: GeneralPoolVersion = FOUR_DEFAULT_POOL,
): GameState {
    initGameActions()
    setRandomSeed(seed)
    const humanSide = hotseat ? Faction.WARM : humanFaction
    const aiFaction = humanSide === Faction.WARM ? Faction.COOL : Faction.WARM
    const human: Player = hotseat
        ? { id: HUMAN_PLAYER_ID, nickname: '暖方', faction: Faction.WARM }
        : { id: HUMAN_PLAYER_ID, nickname: '我', faction: humanFaction }
    const opponent: Player = hotseat
        ? { id: HUMAN2_PLAYER_ID, nickname: '冷方', faction: Faction.COOL }
        : { id: AI_PLAYER_ID, nickname: 'AI', faction: aiFaction }
    const draft = createFourDraft(poolVersion)
    const state: GameState = {
        variant: 'standard',
        phase: GamePhase.GENERAL_PICK,
        mode: GameMode.FOUR_VS_FOUR,
        poolVersion,
        skillLimitRule,
        weaponEnhance,
        fourHumanSide: humanSide,
        fourDraft: draft,
        players: { [human.id]: human, [opponent.id]: opponent },
        factionPlayerIds: {
            [Faction.WARM]: humanSide === Faction.WARM ? HUMAN_PLAYER_ID : AI_PLAYER_ID,
            [Faction.COOL]: humanSide === Faction.COOL ? HUMAN_PLAYER_ID : (hotseat ? HUMAN2_PLAYER_ID : AI_PLAYER_ID),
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
    addLog(state, fourDraftLogSummary(draft))
    if (autoDraft && !hotseat) advanceFourAiDraft(state, humanSide, () => setupFourPlay(state))
    return state
}

/** 禁选与布阵完成 → 落座、发牌，并等待 7/8 号位置换手牌 */
export function setupFourPlay(state: GameState): void {
    const draft = state.fourDraft
    if (!draft || (state.phase !== GamePhase.GENERAL_PICK && state.phase !== GamePhase.DEPLOY)) return
    if (draft.deployLog.length < 5 || draft.deploy.some((id) => !id)) return

    state.generals = draft.deploy.map((id, seat) => {
        const def = getGeneralById(id!)!
        const faction = draft.seatFactions[seat]
        const playerId = state.factionPlayerIds[faction]
        const general = createGeneralInstance(def, playerId, faction, fourRoleOfSeat(draft, seat))
        applyLordSkillModeRule(general, GameMode.FOUR_VS_FOUR)
        if (general.seatRole === SeatRole.FOUR_LORD) {
            general.maxHp += 1
            general.hp += 1
            addLog(state, `【${def.name}】作为${faction === Faction.WARM ? '暖' : '冷'}方主公，体力上限与体力 +1`)
        }
        return general
    })

    grantWeidiLordSkills(state)

    const deck = createDeck('tongshuai161', state.weaponEnhance === true)
    state.deckMeta = { size: deck.length, counts: { ...deckMetaFromDeck(deck).counts } }
    state.deck = shuffleDeck(deck)

    // 全员 4 张起始手牌；8 号位额外 +1
    state.generals.forEach((general, seat) => {
        general.hand = drawCards(state, seat === 7 ? 5 : 4)
    })
    addLog(state, '【8 号位】初始手牌 +1')

    state.phase = GamePhase.PLAYING
    state.turnPhase = TurnPhase.TURN_START
    state.roundState = { roundNumber: 1, firstMover: draft.seatFactions[0], currentActionStep: 0 }
    state.currentActionUnit = undefined
    state.activeGeneralIndex = 0
    state.activePlayerFaction = draft.seatFactions[0]
    state.attackUsedThisTurn = 0
    state.generals.forEach((g) => resetSkillUses(g))

    // 7 号位（下标 6）、8 号位（下标 7）各可置换一次手牌
    state.pendingResponseQueue.push({
        type: ResponseType.FOUR_MULLIGAN,
        targetGeneralIndex: 6,
        context: { description: '7 号位可置换一次起始手牌' },
    })
    state.pendingResponseQueue.push({
        type: ResponseType.FOUR_MULLIGAN,
        targetGeneralIndex: 7,
        context: { description: '8 号位可置换一次起始手牌' },
    })
    state.fourSetupResume = true
    addLog(state, '等待 7 号位与 8 号位置换起始手牌')
}

export { advanceFourAiDraft, fourDraftLogSummary }
