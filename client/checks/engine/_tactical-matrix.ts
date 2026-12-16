/**
 * P0 全模式 × 全将池战术矩阵。
 *
 * - 统率：冷/暖 × 主帅/边锋；欢乐：1/2/3/4 号位；斗地主：地主/农民一/农民二。
 * - 四个已接入将池：brawl（主）、balance_ext、balance、classic2013。
 * - 每池每将逐角色跑“最后一张杀直接终局”的精确 oracle；乱斗另跑每组 6 类共享战术。
 * - 欢乐与斗地主使用真实建局器，再只替换阵容和残局参数；不是把 CLASSIC 改个 mode 字段。
 *
 * npm run probe:tactical:matrix --workspace=client -- --scope=tactical
 * npm run probe:tactical:matrix --workspace=client -- --smoke
 * npm run probe:tactical:matrix --workspace=client -- --out=../docs/reports/tactical-p0-matrix.json
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, Faction,
    GameMode, GamePhase, ResponseType, SeatRole, TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import type { GameState, GeneralDefinition } from 'sgsoffline-shared'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { card } from '../harness'
import '../../src/engine/local-ai'
import {
    aiAct, aiPlayOne, aiRespond, takePlayTrace, takeRespondTrace,
} from '../../src/engine/local-ai'
import type { PlayAction } from '../../src/engine/ai-sim'
import { applyPlayAction, cloneGameState } from '../../src/engine/ai-sim'
import {
    checkAndOpenNegateWindow, handleRespond, negateWindowTimeout,
    processAutoExecutePending, setRejectedActionsMuted, takeRejectedActions,
} from '../../src/engine/game-actions'
import { handleUseSkill } from '../../src/engine/game-actions/skill-use'
import { checkGameOver, createGeneralInstance, getAttackRange } from '../../src/engine/game-state'
import { ensureBattleStats } from '../../src/engine/combat-stats'
import { getGeneralById, getGeneralPool, type GeneralPoolVersion } from '../../src/engine/generals'
import { createLocalMatch } from '../../src/engine/local-match'
import { createPairMatch, pairPickGeneral, PAIR_SEAT_FACTIONS } from '../../src/modes/HappyPair/pair-match'
import { createLandlordMatch, landlordPickGeneral } from '../../src/modes/FightTheLandlord/landlord-match'
import { loadPatchBank } from '../../src/engine/ai-variant'

type Mode = 'classic' | 'pair' | 'ddz'
type Phase = 'play' | 'respond'
type Role = {
    id: string
    mode: Mode
    seat: number
    faction: Faction
}
type Candidate = {
    key: string
    score: number
    final?: number
    chosen?: boolean
    act?: PlayAction | { payload: Record<string, unknown> }
}
type Scenario = {
    id: string
    family: string
    mode: Mode
    role: string
    pool: GeneralPoolVersion
    generalId: string
    phase: Phase
    description: string
    state: GameState
    playerId: string
    match: (key: string) => boolean
    oracle: PlayAction[] | Record<string, unknown> | Array<Record<string, unknown>>
    expectIllegal?: PlayAction
    verify: (state: GameState) => boolean
    /** 困难局面还要求实际策略连续执行到终态；旧局面只测第一步。 */
    policySteps?: number
}
type ReplayIssue = {
    key: string
    reason: 'missing-act' | 'replay-failed'
    detail?: string
    act?: Candidate['act']
}
type CaseReport = {
    id: string
    family: string
    mode: Mode
    role: string
    pool: GeneralPoolVersion
    generalId: string
    phase: Phase
    valid: boolean
    invalidReason?: string
    candidateCount: number
    top1Hit: boolean
    top5Hit: boolean
    chosenHit: boolean
    missing: boolean
    replayable: number
    replayFailed: number
    missingAct: number
    replayIssues: ReplayIssue[]
    matchedKeys: string[]
    topKeys: string[]
    topScores?: Array<{ key: string; score: number; final?: number }>
    chosenKey?: string
    policySteps?: number
    policySuccess?: boolean
    policyActions?: string[]
}
type Summary = {
    cases: number
    top1Hits: number
    top1Recall: number
    top5Hits: number
    top5Recall: number
    chosenHits: number
    chosenAccuracy: number
    missing: number
    bestActionMissingRate: number
    candidates: number
    meanCandidates: number
    maxCandidates: number
    casesOverFive: number
    replayable: number
    replayFailed: number
    missingAct: number
    notReplayableRate: number
    policyCases: number
    policySuccesses: number
    policySuccessRate: number
}

const POOLS: GeneralPoolVersion[] = ['brawl', 'balance_ext', 'balance', 'classic2013']
const ROLES: Role[] = [
    { id: 'classic-cool-flank', mode: 'classic', seat: 0, faction: Faction.COOL },
    { id: 'classic-cool-commander', mode: 'classic', seat: 1, faction: Faction.COOL },
    { id: 'classic-warm-flank', mode: 'classic', seat: 3, faction: Faction.WARM },
    { id: 'classic-warm-commander', mode: 'classic', seat: 4, faction: Faction.WARM },
    { id: 'pair-seat-1-cool', mode: 'pair', seat: 0, faction: Faction.COOL },
    { id: 'pair-seat-2-warm', mode: 'pair', seat: 1, faction: Faction.WARM },
    { id: 'pair-seat-3-warm', mode: 'pair', seat: 2, faction: Faction.WARM },
    { id: 'pair-seat-4-cool', mode: 'pair', seat: 3, faction: Faction.COOL },
    { id: 'ddz-landlord', mode: 'ddz', seat: 0, faction: Faction.WARM },
    { id: 'ddz-farmer-1', mode: 'ddz', seat: 1, faction: Faction.COOL },
    { id: 'ddz-farmer-2', mode: 'ddz', seat: 2, faction: Faction.COOL },
]
const SUPPORT_IDS = ['sunquan', 'zhenji', 'guojia', 'huatuo', 'xiahoudun', 'zhangfei', 'liubei', 'sunjian']
const CLASSIC_ROLES = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
const baseCache = new Map<string, GameState>()

function enemyIndexOf(role: Role): number {
    if (role.mode === 'classic') return role.faction === Faction.COOL ? 4 : 1
    if (role.mode === 'ddz') return role.seat === 0 ? 1 : 0
    return PAIR_SEAT_FACTIONS.findIndex((faction) => faction !== role.faction)
}

function buildBase(role: Role, pool: GeneralPoolVersion): GameState {
    const cacheKey = `${role.id}:${pool}`
    const cached = baseCache.get(cacheKey)
    if (cached) return cloneGameState(cached)!
    const seed = 12000 + ROLES.indexOf(role) * 101 + POOLS.indexOf(pool) * 17
    const humanFaction = role.faction === Faction.WARM ? Faction.COOL : Faction.WARM
    let state: GameState
    if (role.mode === 'pair') {
        state = createPairMatch(humanFaction, seed, true, false, undefined, undefined, false, pool)
        for (let seat = 0; seat < 4 && state.phase === GamePhase.GENERAL_PICK; seat++) {
            if (state.pairPick?.picked[seat]) continue
            const generalId = state.pairPick?.pools[seat][0]?.id
            if (!generalId) throw new Error(`欢乐选将池为空：${role.id}:${pool}:${seat}`)
            const result = pairPickGeneral(state, seat, generalId)
            if ('error' in result) throw new Error(`欢乐补全选将失败：${result.error}`)
        }
    } else if (role.mode === 'ddz') {
        state = createLandlordMatch(role.seat === 0 ? 'farmers' : 'landlord', seed,
            true, false, undefined, undefined, false, pool)
        for (let seat = 0; seat < 3 && state.phase === GamePhase.GENERAL_PICK; seat++) {
            if (state.landlordPick?.picked[seat]) continue
            const generalId = state.landlordPick?.pools[seat][0]?.id
            if (!generalId) throw new Error(`斗地主选将池为空：${role.id}:${pool}:${seat}`)
            const result = landlordPickGeneral(state, seat, generalId)
            if ('error' in result) throw new Error(`斗地主补全选将失败：${result.error}`)
        }
    } else {
        state = createLocalMatch(humanFaction, seed, false, pool)
        const initialIds = ['caocao', 'zhenji', 'xiahoudun', 'zhangfei', 'sunquan', 'guojia']
        state.generals = initialIds.map((id, index) => {
            const faction = index < 3 ? Faction.COOL : Faction.WARM
            return createGeneralInstance(getGeneralById(id)!, state.factionPlayerIds[faction], faction,
                CLASSIC_ROLES[index % 3])
        })
        state.phase = GamePhase.PLAYING
        ensureBattleStats(state)
    }
    state.log = []
    baseCache.set(cacheKey, cloneGameState(state)!)
    return state
}

function installGeneral(state: GameState, seat: number, id: string): void {
    const previous = state.generals[seat]
    const general = createGeneralInstance(getGeneralById(id)!, previous.playerId, previous.faction, previous.seatRole)
    if (state.mode === GameMode.DOUDIZHU && seat === 0) {
        general.maxHp += 1
        general.hp += 1
        general.acquiredSkills.push('doudizhu_feiyang', 'doudizhu_bahu', 'doudizhu_qiangyi')
    }
    state.generals[seat] = general
}

function prepareState(
    role: Role,
    pool: GeneralPoolVersion,
    generalId: string,
    hand: any[],
    enemyHp: number,
): { state: GameState; playerId: string; enemyIndex: number } {
    const state = buildBase(role, pool)
    const enemyIndex = enemyIndexOf(role)
    const enemyId = generalId === 'caocao' ? 'zhangliao' : 'caocao'
    const used = new Set([generalId, enemyId])
    const supports = SUPPORT_IDS.filter((id) => !used.has(id))
    let supportAt = 0
    for (let seat = 0; seat < state.generals.length; seat++) {
        const id = seat === role.seat ? generalId : seat === enemyIndex ? enemyId : supports[supportAt++]
        installGeneral(state, seat, id)
    }
    for (const general of state.generals) {
        general.hand = []
        general.hp = general.maxHp
        general.alive = true
    }
    // 欢乐与斗地主地主线必须杀死最后一名敌人才能终局；另一敌人提前阵亡。
    if (role.mode !== 'classic') {
        for (let index = 0; index < state.generals.length; index++) {
            const general = state.generals[index]
            if (general.faction !== role.faction && index !== enemyIndex) {
                general.hp = 0
                general.alive = false
            }
        }
    }
    const self = state.generals[role.seat]
    const enemy = state.generals[enemyIndex]
    self.hand = hand
    self.equip.weapon = card(`p0-${role.id}-${pool}-${generalId}-base-weapon`, EquipmentCardName.KYLIN_BOW,
        CardSuit.CLUB, 5, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    enemy.hp = enemyHp
    state.phase = GamePhase.PLAYING
    state.turnPhase = TurnPhase.ACTION
    state.activeGeneralIndex = role.seat
    state.activePlayerFaction = role.faction
    state.attackUsedThisTurn = 0
    state.turnSerial = 1
    state.pendingResponseQueue = []
    state.negateWindow = undefined
    state.turnStartResume = undefined
    state.deck = []
    state.discard = []
    state.log = []
    return { state, playerId: self.playerId!, enemyIndex }
}

function playScenario(
    role: Role,
    pool: GeneralPoolVersion,
    generalId: string,
    family: string,
    hand: any[],
    enemyHp: number,
    oracle: PlayAction[],
    setup?: (state: GameState, enemyIndex: number) => void,
    expectedKey?: string,
): Scenario {
    const { state, playerId, enemyIndex } = prepareState(role, pool, generalId, hand, enemyHp)
    // 逐将夹具保留最小真实牌堆：谏计需要摸三张、观骨需要观看牌堆。
    // 共享战术继续使用原先的空牌堆，避免改变已校准的候选环境。
    if (family === 'general-lethal-finisher') {
        state.deck = Array.from({ length: 4 }, (_, index) => card(
            `p0-${role.id}-${pool}-${generalId}-deck-${index}`, BasicCardName.DODGE,
            CardSuit.CLUB, 2 + index,
        ))
    }
    setup?.(state, enemyIndex)
    return {
        id: `${pool}:${role.id}:${family}:${generalId}`,
        family, mode: role.mode, role: role.id, pool, generalId, phase: 'play',
        description: `${role.id} / ${pool} / ${generalId}：精确终局动作`,
        state, playerId, match: (key) => key === (expectedKey ?? (family.includes('wine') ? 'wine'
            : family.includes('distance') ? 'equip_weapon' : family.includes('duel') ? 'duel' : 'slash')),
        oracle,
        verify: (after) => {
            const terminal = checkGameOver(after)
            return !after.generals[enemyIndex].alive && terminal.over && terminal.winnerFaction === role.faction
        },
    }
}

function slashScenario(role: Role, pool: GeneralPoolVersion, generalId: string, family = 'general-lethal-finisher'): Scenario {
    const prefix = `${pool}-${role.id}-${generalId}`
    // 这些武将的【杀】会进入额外技能结算，不能用“杀后无询问直接终局”的通用前提。
    // 改用同一套精确终局 oracle 的【决斗】；花鬘须让目标处于攻击范围外，才符合芳踪。
    if (generalId === 'machao_mou' || generalId === 'yanyan_jie' || generalId === 'huaman') {
        return playScenario(role, pool, generalId, family, [
            card(`${prefix}-duel`, TrickCardName.DUEL, CardSuit.SPADE, 7,
                CardCategory.TRICK, { trickType: TrickType.INSTANT }),
            card(`${prefix}-draw`, TrickCardName.DRAW_TWO, CardSuit.HEART, 6,
                CardCategory.TRICK, { trickType: TrickType.INSTANT }),
            card(`${prefix}-armor`, EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }),
        ], 1, [{ kind: 'card', cardId: `${prefix}-duel`, targetIndices: [enemyIndexOf(role)] }],
        (state, target) => {
            if (generalId !== 'huaman') return
            state.generals[role.seat].equip.weapon = undefined
            state.generals[target].equip.plus_horse = card(`${prefix}-horse`, EquipmentCardName.PLUS_HORSE,
                CardSuit.HEART, 5, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE })
        }, 'duel')
    }
    return playScenario(role, pool, generalId, family, [
        card(`${prefix}-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card(`${prefix}-draw`, TrickCardName.DRAW_TWO, CardSuit.HEART, 6,
            CardCategory.TRICK, { trickType: TrickType.INSTANT }),
        card(`${prefix}-armor`, EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }),
    ], 1, [{ kind: 'card', cardId: `${prefix}-slash`, targetIndices: [enemyIndexOf(role)] }])
}

function sanchenScenario(role: Role): Scenario {
    const pool: GeneralPoolVersion = 'brawl'
    const generalId = 'duyu'
    const prefix = `${pool}-${role.id}-${generalId}-sanchen`
    const { state, playerId } = prepareState(role, pool, generalId, [
        card(`${prefix}-dodge-a`, BasicCardName.DODGE, CardSuit.HEART, 4),
        card(`${prefix}-dodge-b`, BasicCardName.DODGE, CardSuit.HEART, 7),
        card(`${prefix}-dodge-c`, BasicCardName.DODGE, CardSuit.HEART, 10),
    ], 4)
    state.deck = Array.from({ length: 4 }, (_, index) => card(
        `${prefix}-deck-${index}`, BasicCardName.DODGE, CardSuit.CLUB, 2 + index,
    ))
    return {
        id: `${pool}:${role.id}:active-skill-sanchen:${generalId}`,
        family: 'active-skill-sanchen', mode: role.mode, role: role.id, pool, generalId, phase: 'play',
        description: `${role.id}：杜预以三张低价值牌发动三陈`,
        state, playerId,
        match: (key) => key === 'skill:sanchen',
        oracle: [{ kind: 'skill', skillId: 'duyu_sanchen', targetIndices: [role.seat], cardIds: [] }],
        verify: (after) => {
            const self = after.generals[role.seat]
            return self.sanchenTotal === 1 && after.discard.length === 3
                && after.pendingResponseQueue.length === 0
                && after.log.some((entry) => entry.text.includes('发动【三陈】'))
        },
    }
}

function sharedTacticals(role: Role): Scenario[] {
    const pool: GeneralPoolVersion = 'brawl'
    const generalId = 'zhangfei'
    const prefix = `${role.id}-shared`
    const enemyIndex = enemyIndexOf(role)
    const slash = slashScenario(role, pool, generalId, 'mode-lethal-slash')
    const wine = playScenario(role, pool, generalId, 'mode-sequence-wine-slash', [
        card(`${prefix}-wine`, BasicCardName.WINE, CardSuit.SPADE, 9),
        card(`${prefix}-wine-slash`, BasicCardName.ATTACK, CardSuit.HEART, 7),
        card(`${prefix}-wine-draw`, TrickCardName.DRAW_TWO, CardSuit.CLUB, 6,
            CardCategory.TRICK, { trickType: TrickType.INSTANT }),
    ], 2, [
        { kind: 'card', cardId: `${prefix}-wine`, targetIndices: [] },
        { kind: 'card', cardId: `${prefix}-wine-slash`, targetIndices: [enemyIndex] },
    ])
    const range = playScenario(role, pool, generalId, 'mode-distance-equip-slash', [
        card(`${prefix}-weapon`, EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 6,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 }),
        card(`${prefix}-range-slash`, BasicCardName.ATTACK, CardSuit.HEART, 7),
        card(`${prefix}-range-armor`, EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }),
    ], 1, [
        { kind: 'card', cardId: `${prefix}-weapon`, targetIndices: [] },
        { kind: 'card', cardId: `${prefix}-range-slash`, targetIndices: [enemyIndex] },
    ], (state, target) => {
        state.generals[role.seat].equip.weapon = undefined
        state.generals[target].equip.plus_horse = card(`${prefix}-horse`, EquipmentCardName.PLUS_HORSE,
            CardSuit.HEART, 5, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE })
    })
    range.expectIllegal = { kind: 'card', cardId: `${prefix}-range-slash`, targetIndices: [enemyIndex] }
    const duel = playScenario(role, pool, generalId, 'mode-lethal-duel', [
        card(`${prefix}-duel`, TrickCardName.DUEL, CardSuit.SPADE, 7,
            CardCategory.TRICK, { trickType: TrickType.INSTANT }),
        card(`${prefix}-duel-draw`, TrickCardName.DRAW_TWO, CardSuit.HEART, 6,
            CardCategory.TRICK, { trickType: TrickType.INSTANT }),
    ], 1, [{ kind: 'card', cardId: `${prefix}-duel`, targetIndices: [enemyIndex] }])

    const dodgeBase = prepareState(role, pool, generalId, [
        card(`${prefix}-dodge`, BasicCardName.DODGE, CardSuit.HEART, 4),
        card(`${prefix}-dodge-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ], 4)
    dodgeBase.state.generals[role.seat].hp = 1
    dodgeBase.state.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: role.seat,
        context: {
            attackerGeneralIndex: dodgeBase.enemyIndex,
            attackCard: card(`${prefix}-incoming`, BasicCardName.ATTACK, CardSuit.SPADE, 8),
            damageAmount: 1,
        },
    } as any]
    const dodge: Scenario = {
        id: `${pool}:${role.id}:mode-response-lethal-dodge:${generalId}`,
        family: 'mode-response-lethal-dodge', mode: role.mode, role: role.id, pool, generalId, phase: 'respond',
        description: `${role.id}：1 血出闪`, state: dodgeBase.state, playerId: dodgeBase.playerId,
        match: (key) => key === `${ResponseType.DODGE}:card`, oracle: { cardId: `${prefix}-dodge` },
        verify: (after) => after.generals[role.seat].alive && after.generals[role.seat].hp === 1,
    }

    const saveBase = prepareState(role, pool, generalId, [
        card(`${prefix}-peach`, BasicCardName.PEACH, CardSuit.HEART, 4),
        card(`${prefix}-save-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ], 4)
    saveBase.state.generals[role.seat].hp = 0
    saveBase.state.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: role.seat,
        context: {
            attackerGeneralIndex: saveBase.enemyIndex,
            dyingGeneralIndex: role.seat,
            remainingAskers: [],
            neededHp: 1,
            damageAmount: 1,
            dyingFromDamage: false,
        },
    } as any]
    const save: Scenario = {
        id: `${pool}:${role.id}:mode-response-self-save:${generalId}`,
        family: 'mode-response-self-save', mode: role.mode, role: role.id, pool, generalId, phase: 'respond',
        description: `${role.id}：唯一桃自救`, state: saveBase.state, playerId: saveBase.playerId,
        match: (key) => key.startsWith(`${ResponseType.PEACH_SAVE_ASK}:peach:`),
        oracle: { action: 'peach', cardId: `${prefix}-peach` },
        verify: (after) => after.generals[role.seat].alive && after.generals[role.seat].hp > 0,
    }
    return [slash, wine, range, duel, dodge, save]
}

function hardScenarios(role: Role): Scenario[] {
    const pool: GeneralPoolVersion = 'brawl'
    const generalId = 'zhangfei'
    const prefix = `hard-${role.id}`
    const high = playScenario(role, pool, generalId, 'hard-high-branch-four-step', [
        card(`${prefix}-draw`, TrickCardName.DRAW_TWO, CardSuit.HEART, 6,
            CardCategory.TRICK, { trickType: TrickType.INSTANT, unavoidable: true }),
        card(`${prefix}-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card(`${prefix}-weapon`, EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 6,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 }),
        card(`${prefix}-duel`, TrickCardName.DUEL, CardSuit.CLUB, 8,
            CardCategory.TRICK, { trickType: TrickType.INSTANT }),
        card(`${prefix}-dismantle`, TrickCardName.DISMANTLE, CardSuit.SPADE, 9,
            CardCategory.TRICK, { trickType: TrickType.INSTANT }),
        card(`${prefix}-steal`, TrickCardName.STEAL, CardSuit.DIAMOND, 10,
            CardCategory.TRICK, { trickType: TrickType.INSTANT }),
        card(`${prefix}-horse`, EquipmentCardName.PLUS_HORSE, CardSuit.SPADE, 11,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE }),
        card(`${prefix}-armor`, EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }),
    ], 2, [
        { kind: 'card', cardId: `${prefix}-draw`, targetIndices: [role.seat] },
        { kind: 'card', cardId: `${prefix}-weapon`, targetIndices: [] },
        { kind: 'card', cardId: `${prefix}-wine`, targetIndices: [] },
        { kind: 'card', cardId: `${prefix}-slash`, targetIndices: [enemyIndexOf(role)] },
    ], (state, target) => {
        state.generals[role.seat].equip.weapon = undefined
        state.generals[target].equip.plus_horse = card(`${prefix}-horse`, EquipmentCardName.PLUS_HORSE,
            CardSuit.HEART, 5, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE })
        state.deck = [
            card(`${prefix}-wine`, BasicCardName.WINE, CardSuit.HEART, 3),
            card(`${prefix}-drawn-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        ]
    }, 'draw_two')
    high.policySteps = 4

    const shield = playScenario(role, pool, generalId, 'hard-dismantle-shield-slash', [
        card(`${prefix}-black-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card(`${prefix}-shield-dismantle`, TrickCardName.DISMANTLE, CardSuit.SPADE, 9,
            CardCategory.TRICK, { trickType: TrickType.INSTANT }),
        card(`${prefix}-shield-draw`, TrickCardName.DRAW_TWO, CardSuit.HEART, 6,
            CardCategory.TRICK, { trickType: TrickType.INSTANT }),
        card(`${prefix}-shield-armor`, EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }),
    ], 1, [
        { kind: 'card', cardId: `${prefix}-shield-dismantle`, targetIndices: [enemyIndexOf(role)] },
        { kind: 'card', cardId: `${prefix}-black-slash`, targetIndices: [enemyIndexOf(role)] },
    ], (state, target) => {
        state.generals[target].equip.armor = card(`${prefix}-nioh`, EquipmentCardName.NIOH_SHIELD,
            CardSuit.CLUB, 2, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
        state.deck = [
            card(`${prefix}-shield-drawn-dodge`, BasicCardName.DODGE, CardSuit.HEART, 5),
            card(`${prefix}-shield-drawn-slash`, BasicCardName.ATTACK, CardSuit.DIAMOND, 6),
        ]
    }, 'dismantle')
    shield.policySteps = 2

    const saveBase = prepareState(role, pool, generalId, [
        card(`${prefix}-peach-a`, BasicCardName.PEACH, CardSuit.HEART, 4),
        card(`${prefix}-peach-b`, BasicCardName.PEACH, CardSuit.HEART, 8),
    ], 4)
    saveBase.state.generals[role.seat].hp = -1
    saveBase.state.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: role.seat,
        context: {
            attackerGeneralIndex: saveBase.enemyIndex,
            dyingGeneralIndex: role.seat,
            remainingAskers: [],
            neededHp: 2,
            damageAmount: 2,
            dyingFromDamage: true,
        },
    } as any]
    const doubleSave: Scenario = {
        id: `${pool}:${role.id}:hard-response-double-peach:${generalId}`,
        family: 'hard-response-double-peach', mode: role.mode, role: role.id, pool, generalId, phase: 'respond',
        description: `${role.id}：两点伤害需要连续两张桃自救`, state: saveBase.state, playerId: saveBase.playerId,
        match: (key) => key.startsWith(`${ResponseType.PEACH_SAVE_ASK}:peach:`),
        oracle: [
            { action: 'peach', cardId: `${prefix}-peach-a` },
            { action: 'peach', cardId: `${prefix}-peach-b` },
        ],
        verify: (after) => after.generals[role.seat].alive && after.generals[role.seat].hp === 1
            && after.pendingResponseQueue.length === 0,
        policySteps: 2,
    }
    return [high, shield, doubleSave]
}

function settleResponses(state: GameState): void {
    for (let step = 0; step < 128 && state.phase === GamePhase.PLAYING; step++) {
        processAutoExecutePending(state)
        if (state.phase !== GamePhase.PLAYING) return
        checkAndOpenNegateWindow(state)
        if (state.negateWindow) {
            takeRespondTrace()
            const ai = aiAct(state, 'ai')
            takeRespondTrace()
            const human = aiAct(state, 'human')
            takeRespondTrace()
            if (!ai && !human) negateWindowTimeout(state)
            continue
        }
        const pending = state.pendingResponseQueue[0]
        if (!pending) return
        const faction = state.generals[pending.targetGeneralIndex]?.faction
        const playerId = state.factionPlayerIds[faction]
        takeRespondTrace()
        if (!aiRespond(state, playerId)) {
            takeRejectedActions()
            handleRespond(state, playerId, { action: 'decline' })
        }
        takeRespondTrace()
    }
}

function settleCardResponses(state: GameState): void {
    if (state.pendingResponseQueue.length > 0 || state.negateWindow) settleResponses(state)
}

function validateOracle(scenario: Scenario): { valid: boolean; reason?: string } {
    const state = cloneGameState(scenario.state)
    if (!state) return { valid: false, reason: '无法克隆局面' }
    takeRejectedActions()
    if (scenario.expectIllegal) {
        const probe = cloneGameState(scenario.state)!
        const accepted = applyPlayAction(probe, scenario.playerId, scenario.expectIllegal)
        takeRejectedActions()
        if (accepted) {
            const attacker = scenario.state.generals[scenario.state.activeGeneralIndex]
            const targetIndex = scenario.expectIllegal.targetIndices?.[0] ?? 0
            const target = scenario.state.generals[targetIndex]
            return { valid: false, reason: `前置非法动作实际可落子：${JSON.stringify(getAttackRange(attacker, target, scenario.state.generals))}` }
        }
    }
    if (scenario.phase === 'play') {
        for (const action of scenario.oracle as PlayAction[]) {
            if (!applyPlayAction(state, scenario.playerId, action)) {
                const rejected = takeRejectedActions()
                return { valid: false, reason: `oracle 动作被拒：${JSON.stringify(action)}；${JSON.stringify(rejected)}；日志=${state.log.slice(-3).map((line) => line.text).join(' / ')}` }
            }
            // 多步动作必须像真实对局一样先结算拆顺选择、技能询问和伤害响应。
            // 空队列不能调用完整结算器，否则准备阶段续跑可能推进到其他角色回合。
            settleCardResponses(state)
        }
    } else {
        const responses = Array.isArray(scenario.oracle)
            ? scenario.oracle as Array<Record<string, unknown>>
            : [scenario.oracle as Record<string, unknown>]
        for (const payload of responses) {
            const result = handleRespond(state, scenario.playerId, payload) as any
            if (result?.error) return { valid: false, reason: `oracle 响应被拒：${result.error}` }
        }
    }
    const rejected = takeRejectedActions()
    if (rejected.length > 0) return { valid: false, reason: `oracle 拒绝记录：${JSON.stringify(rejected)}` }
    if (!scenario.verify(state)) {
        return { valid: false, reason: `未达到标签终态：${JSON.stringify({
            generals: state.generals.map((g, index) => ({ index, hp: g.hp, alive: g.alive, faction: g.faction })),
            pending: state.pendingResponseQueue.map((p) => p.type),
            terminal: checkGameOver(state),
            log: state.log.slice(-5).map((line) => line.text),
        })}` }
    }
    return { valid: true }
}

type ReplayResult = {
    status: 'ok' | 'missing-act' | 'failed'
    detail?: string
}

function replayCandidate(scenario: Scenario, candidate: Candidate): ReplayResult {
    if (!candidate.act) return { status: 'missing-act' }
    const state = cloneGameState(scenario.state)
    if (!state) return { status: 'failed', detail: '无法克隆局面' }
    takeRejectedActions()
    let ok = false
    let detail: string | undefined
    try {
        if (scenario.phase === 'play') {
            const action = candidate.act as PlayAction
            if (action.kind === 'skill') {
                const result = handleUseSkill(state, scenario.playerId, {
                    skillId: action.skillId,
                    targetIndices: action.targetIndices,
                    cardIds: action.cardIds,
                    extra: action.extra,
                }) as any
                ok = !result?.error
                if (!ok) detail = String(result?.error ?? 'handleUseSkill 未说明的错误')
            } else {
                ok = applyPlayAction(state, scenario.playerId, action)
                if (!ok) detail = `applyPlayAction=false: ${JSON.stringify(action)}`
            }
        } else {
            const result = handleRespond(state, scenario.playerId,
                (candidate.act as { payload: Record<string, unknown> }).payload) as any
            ok = !result?.error
            if (!ok) detail = String(result?.error ?? 'handleRespond 未说明的错误')
        }
    } catch (error) {
        ok = false
        detail = String(error)
    }
    const rejected = takeRejectedActions()
    if (rejected.length > 0) detail = JSON.stringify(rejected)
    return { status: ok && rejected.length === 0 ? 'ok' : 'failed', detail }
}

function runScenario(scenario: Scenario): CaseReport {
    const oracle = validateOracle(scenario)
    const base: CaseReport = {
        id: scenario.id, family: scenario.family, mode: scenario.mode, role: scenario.role,
        pool: scenario.pool, generalId: scenario.generalId, phase: scenario.phase,
        valid: oracle.valid, invalidReason: oracle.reason, candidateCount: 0,
        top1Hit: false, top5Hit: false, chosenHit: false, missing: true,
        replayable: 0, replayFailed: 0, missingAct: 0, replayIssues: [], matchedKeys: [], topKeys: [],
    }
    if (!oracle.valid) return base
    const state = cloneGameState(scenario.state)!
    takeRejectedActions()
    let candidates: Candidate[] = []
    let chosenKey: string | undefined
    try {
        if (scenario.phase === 'play') {
            takePlayTrace()
            aiPlayOne(state, scenario.playerId)
            const trace = takePlayTrace()
            candidates = (trace?.candidates ?? []) as Candidate[]
            chosenKey = trace?.candidates.find((candidate) => candidate.chosen)?.key
        } else {
            takeRespondTrace()
            aiRespond(state, scenario.playerId)
            const trace = takeRespondTrace()
            candidates = (trace?.candidates ?? []) as Candidate[]
            chosenKey = trace?.chosen
        }
    } catch (error) {
        return { ...base, valid: false, invalidReason: `候选枚举异常：${String(error)}` }
    }
    const ranked = candidates.map((candidate, index) => ({ candidate, index }))
        .sort((a, b) => ((b.candidate.final ?? b.candidate.score) - (a.candidate.final ?? a.candidate.score))
            || a.index - b.index)
        .map((entry) => entry.candidate)
    for (const candidate of candidates) {
        const replay = replayCandidate(scenario, candidate)
        if (replay.status === 'ok') base.replayable++
        else {
            if (replay.status === 'missing-act') base.missingAct++
            else base.replayFailed++
            base.replayIssues.push({
                key: candidate.key,
                reason: replay.status === 'missing-act' ? 'missing-act' : 'replay-failed',
                detail: replay.detail,
                act: candidate.act,
            })
        }
    }
    takeRejectedActions()
    let policySuccess: boolean | undefined
    let policyActions: string[] | undefined
    if (scenario.policySteps) {
        policyActions = chosenKey ? [chosenKey] : []
        for (let step = 1; step < scenario.policySteps; step++) {
            if (scenario.phase === 'play') {
                settleCardResponses(state)
                if (scenario.verify(state)) break
                takePlayTrace()
                const advanced = aiPlayOne(state, scenario.playerId)
                const next = takePlayTrace()
                const key = next?.candidates.find((candidate) => candidate.chosen)?.key
                if (key) policyActions.push(key)
                if (!advanced) break
            } else {
                if (scenario.verify(state)) break
                if (!state.pendingResponseQueue.length) break
                takeRespondTrace()
                const advanced = aiRespond(state, scenario.playerId)
                const next = takeRespondTrace()
                if (next?.chosen) policyActions.push(next.chosen)
                if (!advanced) break
            }
        }
        if (scenario.phase === 'play') settleCardResponses(state)
        else settleResponses(state)
        policySuccess = scenario.verify(state)
    }
    return {
        ...base,
        candidateCount: candidates.length,
        top1Hit: !!ranked[0] && scenario.match(ranked[0].key),
        top5Hit: ranked.slice(0, 5).some((candidate) => scenario.match(candidate.key)),
        chosenHit: chosenKey !== undefined && scenario.match(chosenKey),
        missing: !candidates.some((candidate) => scenario.match(candidate.key)),
        matchedKeys: candidates.filter((candidate) => scenario.match(candidate.key)).map((candidate) => candidate.key),
        topKeys: ranked.slice(0, 5).map((candidate) => candidate.key),
        topScores: scenario.policySteps ? ranked.slice(0, 5).map((candidate) => ({
            key: candidate.key, score: candidate.score, final: candidate.final,
        })) : undefined,
        chosenKey,
        policySteps: scenario.policySteps,
        policySuccess,
        policyActions,
    }
}

function summarize(cases: CaseReport[]): Summary {
    const valid = cases.filter((entry) => entry.valid)
    const total = valid.length
    const candidates = valid.reduce((sum, entry) => sum + entry.candidateCount, 0)
    const top1Hits = valid.filter((entry) => entry.top1Hit).length
    const top5Hits = valid.filter((entry) => entry.top5Hit).length
    const chosenHits = valid.filter((entry) => entry.chosenHit).length
    const missing = valid.filter((entry) => entry.missing).length
    const replayable = valid.reduce((sum, entry) => sum + entry.replayable, 0)
    const replayFailed = valid.reduce((sum, entry) => sum + entry.replayFailed, 0)
    const missingAct = valid.reduce((sum, entry) => sum + entry.missingAct, 0)
    const policyCases = valid.filter((entry) => entry.policySuccess !== undefined).length
    const policySuccesses = valid.filter((entry) => entry.policySuccess === true).length
    const ratio = (part: number, whole: number) => whole > 0 ? part / whole : 0
    return {
        cases: total, top1Hits, top1Recall: ratio(top1Hits, total),
        top5Hits, top5Recall: ratio(top5Hits, total),
        chosenHits, chosenAccuracy: ratio(chosenHits, total),
        missing, bestActionMissingRate: ratio(missing, total),
        candidates, meanCandidates: ratio(candidates, total),
        maxCandidates: valid.reduce((max, entry) => Math.max(max, entry.candidateCount), 0),
        casesOverFive: valid.filter((entry) => entry.candidateCount > 5).length,
        replayable, replayFailed, missingAct,
        notReplayableRate: ratio(replayFailed + missingAct, candidates),
        policyCases, policySuccesses, policySuccessRate: ratio(policySuccesses, policyCases),
    }
}

function groupSummaries(cases: CaseReport[], keyOf: (entry: CaseReport) => string) {
    const groups = new Map<string, CaseReport[]>()
    for (const entry of cases) {
        const key = keyOf(entry)
        const list = groups.get(key) ?? []
        list.push(entry)
        groups.set(key, list)
    }
    return Object.fromEntries([...groups.entries()].sort(([a], [b]) => a.localeCompare(b))
        .map(([name, entries]) => [name, summarize(entries)]))
}

function printSummary(label: string, summary: Summary) {
    const pct = (value: number) => `${(value * 100).toFixed(1)}%`
    console.log(`${label.padEnd(34)} n=${String(summary.cases).padStart(4)}  ` +
        `Top1=${pct(summary.top1Recall)}  漏最佳=${pct(summary.bestActionMissingRate)}  ` +
        `实选=${pct(summary.chosenAccuracy)}  不可重放=${pct(summary.notReplayableRate)}  ` +
        `候选均值=${summary.meanCandidates.toFixed(1)} 最大=${summary.maxCandidates}` +
        (summary.policyCases > 0 ? `  整段=${pct(summary.policySuccessRate)}` : ''))
}

const args = process.argv.slice(2)
const valueOfArg = (name: string) => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3)
const smoke = args.includes('--smoke')
const scope = valueOfArg('scope') ?? 'all'
const poolFilter = valueOfArg('pool')
const modeFilter = valueOfArg('mode')
const roleFilter = valueOfArg('role')
const familyFilter = valueOfArg('family')
const generalFilter = valueOfArg('general')
const out = valueOfArg('out')
if (!['all', 'tactical', 'generals', 'hard'].includes(scope)) throw new Error(`未知 scope：${scope}`)

const experiments = {
    macro_pimc: false, play_rollout: false, value_prior: false,
    respond_rollout: false, negate_rollout: false,
}
loadPatchBank({
    warm: { id: 'tactical-matrix', rules: [], experiments },
    cool: { id: 'tactical-matrix', rules: [], experiments },
})
setRejectedActionsMuted(true)

const selectedRoles = ROLES.filter((role) => (!modeFilter || role.mode === modeFilter)
    && (!roleFilter || role.id === roleFilter))
const availablePools: GeneralPoolVersion[] = scope === 'tactical' || scope === 'hard' ? ['brawl'] : POOLS
const selectedPools = availablePools.filter((pool) => !poolFilter || pool === poolFilter)
if (selectedRoles.length === 0 || selectedPools.length === 0) throw new Error('筛选后没有模式或将池')
const poolDefinitions = new Map<GeneralPoolVersion, GeneralDefinition[]>()
for (const pool of selectedPools) poolDefinitions.set(pool, getGeneralPool(pool))
const coveragePools = selectedPools.filter((pool) => !generalFilter
    || poolDefinitions.get(pool)!.some((general) => general.id === generalFilter))

const scenarios: Scenario[] = []
for (const role of selectedRoles) {
    for (const pool of selectedPools) {
        const generals = poolDefinitions.get(pool)!
        if (scope === 'all' || scope === 'generals') {
            for (const general of generals) scenarios.push(slashScenario(role, pool, general.id))
            if (pool === 'brawl' && generals.some((general) => general.id === 'duyu')) {
                scenarios.push(sanchenScenario(role))
            }
        }
        if ((scope === 'all' || scope === 'tactical') && pool === 'brawl') scenarios.push(...sharedTacticals(role))
        if (scope === 'hard' && pool === 'brawl') scenarios.push(...hardScenarios(role))
    }
}
let selected = scenarios.filter((scenario) => (!familyFilter || scenario.family === familyFilter)
    && (!generalFilter || scenario.generalId === generalFilter))
if (smoke) {
    const generalSeen = new Set<string>()
    selected = selected.filter((scenario) => {
        if (scenario.family !== 'general-lethal-finisher') return true
        const key = `${scenario.pool}:${scenario.role}`
        if (generalSeen.has(key)) return false
        generalSeen.add(key)
        return true
    })
}
if (selected.length === 0) throw new Error('筛选后没有战术局面')

console.log(`[P0 全模式矩阵] ${selected.length} 个局面；roles=${selectedRoles.length} pools=${selectedPools.join(',')} scope=${scope}`)
for (const pool of selectedPools) console.log(`  将池 ${pool}: ${poolDefinitions.get(pool)!.length} 名`)
const startedAt = Date.now()
const cases: CaseReport[] = []
for (let index = 0; index < selected.length; index++) {
    cases.push(runScenario(selected[index]))
    if ((index + 1) % 500 === 0) console.log(`  进度 ${index + 1}/${selected.length}`)
}
const validCases = cases.filter((entry) => entry.valid)
const overall = summarize(validCases)
const invalid = cases.filter((entry) => !entry.valid)
const byMode = groupSummaries(validCases, (entry) => entry.mode)
const byRole = groupSummaries(validCases, (entry) => entry.role)
const byPool = groupSummaries(validCases, (entry) => entry.pool)
const byFamily = groupSummaries(validCases, (entry) => entry.family)
const byGeneral = groupSummaries(validCases, (entry) => `${entry.pool}:${entry.generalId}`)

console.log('\n[总览]')
printSummary('全部有效局面', overall)
console.log('\n[按模式]')
for (const [key, summary] of Object.entries(byMode)) printSummary(key, summary)
console.log('\n[按将池]')
for (const [key, summary] of Object.entries(byPool)) printSummary(key, summary)
console.log('\n[按角色/座位]')
for (const [key, summary] of Object.entries(byRole)) printSummary(key, summary)
console.log('\n[按任务族]')
for (const [key, summary] of Object.entries(byFamily)) printSummary(key, summary)

// 每个预期 role×pool 至少一条有效样本；每个将池武将在每个角色都必须有一条记录。
const emptyGroups: string[] = []
for (const role of selectedRoles) {
    for (const pool of coveragePools) {
        if (!validCases.some((entry) => entry.role === role.id && entry.pool === pool)) {
            emptyGroups.push(`${role.id}:${pool}`)
        }
    }
}
const missingGeneralCells: string[] = []
if ((scope === 'all' || scope === 'generals') && !smoke) {
    for (const role of selectedRoles) {
        for (const pool of coveragePools) {
            for (const general of poolDefinitions.get(pool)!.filter((entry) => !generalFilter || entry.id === generalFilter)) {
                if (!cases.some((entry) => entry.role === role.id && entry.pool === pool
                    && entry.generalId === general.id && entry.family === 'general-lethal-finisher')) {
                    missingGeneralCells.push(`${role.id}:${pool}:${general.id}`)
                }
            }
        }
    }
}
if (invalid.length > 0) {
    console.log(`\n[无效夹具] ${invalid.length}`)
    for (const entry of invalid.slice(0, 40)) {
        console.log(`- ${entry.id}: ${entry.invalidReason}`)
    }
}
if (emptyGroups.length > 0 || missingGeneralCells.length > 0) {
    console.log(`\n[覆盖空洞] 空组=${emptyGroups.length} 缺武将单元=${missingGeneralCells.length}`)
}
const misses = validCases.filter((entry) => entry.missing)
console.log(`\n[漏最佳动作] ${misses.length}/${overall.cases}`)
for (const entry of misses.slice(0, 30)) {
    console.log(`- ${entry.id} top=${entry.topKeys.join(' | ') || '<empty>'}`)
}
const notTop1 = validCases.filter((entry) => !entry.top1Hit)
console.log(`[未进 Top1] ${notTop1.length}/${overall.cases}`)
for (const entry of notTop1.slice(0, 20)) {
    console.log(`- ${entry.id} chosen=${entry.chosenKey ?? '<none>'} top=${entry.topKeys.join(' | ')}`)
}
const policyMisses = validCases.filter((entry) => entry.policySuccess === false)
if (validCases.some((entry) => entry.policySuccess !== undefined)) {
    console.log(`[整段未完成] ${policyMisses.length}/${overall.policyCases}`)
    for (const entry of policyMisses.slice(0, 20)) {
        console.log(`- ${entry.id} actions=${entry.policyActions?.join(' -> ') || '<none>'}`)
    }
}
const gate = overall.cases === 0 ? 'no-data'
    : overall.notReplayableRate > 0 ? 'data-contract'
        : overall.bestActionMissingRate > 0.10 ? 'candidate-generation'
            : overall.bestActionMissingRate < 0.05 ? 'data-and-model' : 'mixed'
console.log(`\n[P0 门禁] ${gate}；空组=${emptyGroups.length}；缺武将单元=${missingGeneralCells.length}；无效夹具=${invalid.length}`)

const report = {
    schema: 'tactical-p0-matrix-v1',
    generatedAt: new Date().toISOString(),
    mode: smoke ? 'smoke' : 'full',
    scope,
    filters: { pool: poolFilter ?? null, mode: modeFilter ?? null, role: roleFilter ?? null,
        family: familyFilter ?? null, general: generalFilter ?? null },
    elapsedMs: Date.now() - startedAt,
    fixtureCount: selected.length,
    poolSizes: Object.fromEntries([...poolDefinitions.entries()].map(([pool, defs]) => [pool, defs.length])),
    roles: selectedRoles,
    overall, byMode, byRole, byPool, byFamily, byGeneral,
    invalidFixtures: invalid,
    emptyGroups,
    missingGeneralCells,
    gate: { kind: gate, missingThresholdHigh: 0.10, missingThresholdLow: 0.05 },
    cases,
}
if (out) {
    const path = resolve(process.cwd(), out)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, JSON.stringify(report, null, 2) + '\n', 'utf8')
    console.log(`报告：${path}`)
}
console.log(`耗时：${report.elapsedMs}ms`)
if (invalid.length > 0 || emptyGroups.length > 0 || missingGeneralCells.length > 0) process.exit(1)
