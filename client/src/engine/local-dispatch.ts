import {
    IntentChooseActionUnit,
    IntentDiscard,
    IntentNegateRespond,
    IntentReorderHand,
    IntentRespond,
    IntentUseCard,
    IntentUseSkill,
    IntentYieldChoice,
    Faction,
    GameMode,
    GamePhase,
    GameState,
    SkillLimitRule,
    TurnPhase,
    isSpireVariant,
} from 'sgsoffline-shared'
import { useGameStore } from '../store/gameStore'
import {
    exportJianmieColors,
    handleNegateRespond,
    handleRespond,
    handleUseCard,
    handleUseSkill,
    importJianmieColors,
    syncCardState,
} from './game-actions'
import { checkGameOver, toClientView } from './game-state'
import { ensureBattleStats, seatStatsSnapshot } from './combat-stats'
import { advanceOnce, resetAdvanceState } from './advance'
import { exportSessionContext, importSessionContext } from './session-context'
import { engineWorkerReady, runStepInWorker } from './worker-client'
import type { EngineStepResponse } from './match-worker'
import { exportMemory, importMemory, knownHand, poolView, type MemoryEntry } from './ai-memory'
import { KEY_CARD_COUNTS } from './deck-meta'
import { getGeneralById, type GeneralPoolVersion } from './generals'
import { describeOption, listPlayOptions, optionKeyOfCard, type AiPlayOptionView } from './local-ai'
import { buildAiDecisionRecords } from './decision-records'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID, createLocalMatch, currentPickFaction, handlePickYield, localDeployGenerals, localPickGeneral } from './local-match'
import { chooseActionUnit, handleDiscard, handleEndTurn, handleYieldChoice } from './turn-manager'
import { reorderGeneralHand } from './hand-order'
import { getRandomCursor, getRandomSeed, setRandomCursor, setRandomSeed } from './rng'
import {
    beginMatchLog, captureSnapshot, exportCurrentMatchLog, finishMatchLog, recordDecision, recordMatchAction,
    resumeMatchLog, type DecisionCandidate, type DecisionSnapshot, type MatchLogRecord,
} from './match-log'
import { rebuildTeachTable, refreshTeachTable } from './teach-store'
import { buildBugBundle, buildBugReportMarkdown, captureBugStep, downloadBugBundle, type BugAnchor } from './bug-report'
import { aiLandlordDraft } from '../modes/FightTheLandlord/landlord-draft'
import {
    createLandlordMatch, landlordConfirmPick, landlordPickGeneral, landlordPointPick,
    setupLandlordPlay, type LandlordSide,
} from '../modes/FightTheLandlord/landlord-match'
import {
    createPairMatch, pairConfirmPick, pairPickGeneral, pairPointPick, setupPairPlay,
} from '../modes/HappyPair/pair-match'
import { aiPairDraft } from '../modes/HappyPair/pair-draft'
import { pairSeatsOf } from '../modes/HappyPair/pair-draft'
import { advanceFourAiDraft, fourBanGeneral, fourCurrentSide, fourDeployGeneral, fourPickGeneral } from '../modes/FourVFour/four-draft'
import { createFourMatch, setupFourPlay } from '../modes/FourVFour/four-match'
import { advanceBloodyAiDraft, bloodyBanGeneral, bloodyCurrentSide, bloodyDeployLineup, bloodyPickGeneral } from '../modes/BloodyBattle/bloody-draft'
import { createBloodyMatch, setupBloodyPlay } from '../modes/BloodyBattle/bloody-match'
import { chooseBloodyActor } from '../modes/BloodyBattle/bloody-turn'
import { readStorageItem, removeStorageItem, safeStorage, writeStorageItem } from './storage-keys'
import { clearLastResult, recordLastResult } from './match-result'
import { getSettings, saveSettings } from './settings'
import { noteEngineStep, noteSearch } from '../perf/engine-metrics'
import { logPerfSummary, resetPerfWatch } from '../perf/longtask'
import { waitFxIdle } from '../fx/fx-idle'

// 自对弈入口不经过 createLocalMatch，这里补一次装配（幂等）
import { initGameActions } from './game-actions/lifecycle'
initGameActions()
import type { BattleResult, BattleSession } from '../modes/Roguelike/roguelike-battle'

let activeGame: GameState | null = null
/** 斗地主：本地玩家执哪一方（统率三军为 null） */
let activeLandlordSide: LandlordSide | null = null
/** 欢乐成双：本地玩家执哪个阵营（其他模式为 null） */
let activePairSide: Faction | null = null
/** 4v4：本地玩家执哪个阵营（其他模式为 null） */
let activeFourSide: Faction | null = null
/** 血战到底：本地玩家执哪个阵营（其他模式为 null） */
let activeBloodySide: Faction | null = null
/** 左右手对弈：两边都是本地玩家，不跑 AI */
let hotseatMode = false
/** 爬塔战斗：规则钩子与胜负条件都在模式层，这里只负责逐步驱动并把结果交回去 */
let rogueSession: { session: BattleSession; onEnd: (result: BattleResult) => void } | null = null

/**
 * 当前操作的本地玩家 id。
 * 左右手对弈时没有固定的“我”，按待响应方 → 出牌武将 → 当前行动方的顺序推断。
 */
function actorId(state: GameState, payload?: { generalIndex?: number }): string {
    // 优先落到真正操作的武将座位：斗地主两名农民各有独立 playerId，
    // 不能再一律返回 HUMAN_PLAYER_ID，否则后位农民的动作会被引擎判成“不是你的阶段”。
    if (typeof payload?.generalIndex === 'number' && state.generals[payload.generalIndex]) {
        return state.generals[payload.generalIndex].playerId
    }
    const pending = state.pendingResponseQueue[0]
    if (pending) {
        const responder = state.generals[pending.targetGeneralIndex]
        if (responder) return responder.playerId
    }
    const active = state.generals[state.activeGeneralIndex]
    if (active) return active.playerId
    if (!hotseatMode) return HUMAN_PLAYER_ID
    return state.factionPlayerIds[state.activePlayerFaction]
}

/** 部署阶段：按所选武将归属推断是谁在部署 */
function deployFactionFor(state: GameState, ids: string[]): Faction {
    const pick = state.pickState
    const ds = state.deployState
    if (pick && ds) {
        if (!ds.warmDeployed && ids.every(id => pick.warmPicked.some(g => g.id === id))) return Faction.WARM
        if (!ds.coolDeployed) return Faction.COOL
    }
    return Faction.WARM
}

/** AI 每步之间的停顿（毫秒）：正常 850（看清每一步）、快速 320（原有速度）、0 瞬时。
 *  取值来自玩家设置，改动时写回，重开不用重调。 */
let paceMs = getSettings().pace
let stepTimer: ReturnType<typeof setTimeout> | null = null
let paceToken = 0
// 有一步正在 Worker 里算：此时不允许再起一条推进链，否则两条链会同时改同一份局面
let workerBusy = false

export function getLocalPace(): number {
    return paceMs
}

export function setLocalPace(ms: number): void {
    paceMs = saveSettings({ pace: Math.max(0, Math.floor(ms)) }).pace
}

function stopPacing(): void {
    paceToken++
    if (stepTimer !== null) {
        clearTimeout(stepTimer)
        stepTimer = null
    }
}

export function getLocalState(): GameState | null {
    return activeGame
}

export function isLocalMatchActive(): boolean {
    return activeGame !== null
}

/** 当前单机对局的随机种子；无对局时返回 null */
export function getLocalSeed(): number | null {
    return activeGame ? getRandomSeed() : null
}

export interface CardCountStat {
    key: keyof typeof KEY_CARD_COUNTS
    label: string
    /** 还没露面、仍可能在牌堆或敌方手里的张数 */
    left: number
    /** 已经使用/弃置的张数（仅四大基础牌统计） */
    played: number
}

const POOL_LABELS: Array<[keyof typeof KEY_CARD_COUNTS, string]> = [
    ['slash', '杀'],
    ['dodge', '闪'],
    ['peach', '桃'],
    ['negate', '无懈可击'],
    ['wine', '酒'],
    ['duel', '决斗'],
    ['fire_attack', '火攻'],
    ['harvest', '五谷丰登'],
    ['arrows', '万箭齐发'],
    ['barbarians', '南蛮入侵'],
    ['peach_garden', '桃园结义'],
    ['overindulgence', '乐不思蜀'],
    ['supply_shortage', '兵粮寸断'],
    ['crossbow', '诸葛连弩'],
]

const PLAYED_KINDS = new Set(['slash', 'dodge', 'peach', 'negate'])

/** 教练提示：与规则 AI 共用同一张决策表，只列候选不执行 */
export interface CoachSuggestion {
    key: string
    label: string
    score: number
    gain: number
    risk: number
    strategic: number
    turnValue: number
}

/** 当前出牌阶段 AI 会怎么打：取分数最高的前几个候选，不改变局面 */
export function getCoachSuggestions(): CoachSuggestion[] {
    const state = activeGame
    if (!state || state.phase !== GamePhase.PLAYING) return []
    if (state.turnPhase !== TurnPhase.ACTION || state.negateWindow) return []
    if (state.pendingResponseQueue.length > 0) return []
    const active = state.generals[state.activeGeneralIndex]
    const humanFaction = state.players[HUMAN_PLAYER_ID]?.faction
    if (!active || !humanFaction || active.faction !== humanFaction) return []
    return listPlayOptions(state, active.playerId)
        .map((option) => ({ ...option, label: describeOption(option.key) }))
        .sort((a, b) => b.turnValue - a.turnValue || b.score - a.score)
        .slice(0, 6)
}

/** 记牌器：只汇总公开信息（弃牌堆、装备/判定区、己方手牌、亮过的明牌） */
export interface PoolStats {
    unseen: number
    seen: number
    hidden: number
    cards: CardCountStat[]
    enemies: Array<{ name: string; hand: number; known: number }>
}

export function getPoolStats(): PoolStats | null {
    const state = activeGame
    if (!state) return null
    const pool = poolView(state, HUMAN_PLAYER_ID)
    const faction = state.players[HUMAN_PLAYER_ID]?.faction
    return {
        unseen: pool.unseen,
        seen: pool.seenCount,
        hidden: pool.hiddenCount,
        cards: POOL_LABELS.map(([key, label]) => ({
            key,
            label,
            left: pool.left(key),
            played: PLAYED_KINDS.has(key)
                ? pool.played(key as 'slash' | 'dodge' | 'peach' | 'negate')
                : 0,
        })),
        enemies: state.generals
            .filter((g) => g.alive && g.faction !== faction)
            .map((g) => ({
                name: getGeneralById(g.generalId)?.name ?? g.generalId,
                hand: g.hand.length,
                known: knownHand(state, state.generals.indexOf(g)).length,
            })),
    }
}

interface MatchStoreInit {
    mode: GameMode
    hotseat: boolean
    landlordSide: LandlordSide | null
    myFaction: Faction
    nickname: string
}

/** 建局/续局后统一重置界面状态（以前六个入口各写一遍同样的 13 行） */
function initMatchStore(init: MatchStoreInit): void {
    const store = useGameStore.getState()
    store.setMode(init.mode)
    store.setLandlordSide(init.landlordSide)
    store.setHotseat(init.hotseat)
    store.setHotseatViews(null)
    store.setPlayerId(HUMAN_PLAYER_ID)
    store.setNickname(init.nickname)
    store.setRoomCode('local')
    store.setMyFaction(init.myFaction)
    store.setIsSpectator(false)
    store.setWinnerFaction(null)
    store.setError(null)
    store.clearSelection()
    // 上一局的结算结果只属于上一局：开新局就清掉，免得结算页拿到旧胜负
    clearLastResult()
    // 开局装载示教表：上一局结束时会重拟合，这里只负责把它挂到引擎上
    refreshTeachTable()
    // 每局重新计数，F3 浮层与结束汇总看到的是本局而不是累计值
    resetPerfWatch()
    // 停滞计数属于「这一局」的状态，换局必须清掉，否则会把上一局的待响应当成同一条
    resetAdvanceState()
    // 上一局可能还有一步算在 Worker 里：换局时放开闸门，旧结果会因为 activeGame 不符被丢弃
    workerBusy = false
    publish()
}

/** 爬塔：进入模式层建好的战斗，结束后回调结果（调用方负责回地图或结算） */
export function startLocalRoguelikeBattle(session: BattleSession, onEnd: (result: BattleResult) => void): void {
    stopPacing()
    hotseatMode = false
    activeLandlordSide = null
    activePairSide = null
    activeFourSide = null
    rogueSession = { session, onEnd }
    activeGame = session.state
    initMatchStore({ mode: GameMode.CLASSIC, hotseat: false, landlordSide: null, myFaction: Faction.WARM, nickname: '我方' })
}

/** 爬塔战斗的关键信息（战斗界面顶部展示）；非爬塔对局返回 undefined */
export interface RogueBattleStatus {
    brief: BattleSession['brief']
    /** 当前〖狂暴〗层数 */
    frenzyLevel: number
    /** 已完成的己方轮次 */
    ownRound: number
    /** 本场是否已分胜负 */
    finished: boolean
}

export function getRogueBattleStatus(): RogueBattleStatus | undefined {
    if (!rogueSession) return undefined
    const { session } = rogueSession
    return {
        brief: session.brief,
        frenzyLevel: session.ctx.frenzyLevel,
        ownRound: session.ctx.ownRound,
        finished: !!session.ctx.outcome,
    }
}

export function startLocalMatch(humanFaction: Faction, seed?: number, skillLimitRule?: SkillLimitRule, weaponEnhance?: boolean): void {
    hotseatMode = false
    activeLandlordSide = null
    activePairSide = null
    activeFourSide = null
    activeBloodySide = null
    activeGame = createLocalMatch(humanFaction, seed, false, undefined, skillLimitRule, weaponEnhance)
    beginMatchLog(activeGame, getRandomSeed(), 'classic', { humanFaction })
    initMatchStore({ mode: GameMode.CLASSIC, hotseat: false, landlordSide: null, myFaction: humanFaction, nickname: '我' })
}

/** 左右手对弈：暖方 HUMAN_PLAYER_ID、冷方 HUMAN2_PLAYER_ID，同屏两方都由本地玩家操作 */
export function startLocalHotseatMatch(seed?: number, skillLimitRule?: SkillLimitRule, weaponEnhance?: boolean): void {
    hotseatMode = true
    activeLandlordSide = null
    activePairSide = null
    activeFourSide = null
    activeBloodySide = null
    activeGame = createLocalMatch(Faction.WARM, seed, true, undefined, skillLimitRule, weaponEnhance)
    beginMatchLog(activeGame, getRandomSeed(), 'hotseat', { hotseat: true })
    initMatchStore({ mode: GameMode.CLASSIC, hotseat: true, landlordSide: null, myFaction: Faction.WARM, nickname: '暖方' })
}

/** 4v4 本地对战：暖方 HUMAN_PLAYER_ID、冷方 HUMAN2_PLAYER_ID，双方同屏操作 */
export function startLocalFourHotseatMatch(seed?: number, skillLimitRule?: SkillLimitRule, weaponEnhance?: boolean, poolVersion?: GeneralPoolVersion): void {
    hotseatMode = true
    activeLandlordSide = null
    activePairSide = null
    activeFourSide = null
    activeBloodySide = null
    activeGame = createFourMatch(Faction.WARM, seed, false, skillLimitRule, weaponEnhance, true, poolVersion)
    beginMatchLog(activeGame, getRandomSeed(), 'four_vs_four', { hotseat: true, humanFaction: Faction.WARM })
    initMatchStore({ mode: GameMode.FOUR_VS_FOUR, hotseat: true, landlordSide: null, myFaction: Faction.WARM, nickname: '本地对战' })
}

/** 欢乐成双本地对战：暖方 HUMAN_PLAYER_ID、冷方 HUMAN2_PLAYER_ID，双方同屏操作 */
export function startLocalPairHotseatMatch(seed?: number, oddityMode = false, skillLimitRule?: SkillLimitRule, weaponEnhance?: boolean, poolVersion?: GeneralPoolVersion): void {
    hotseatMode = true
    activeLandlordSide = null
    activePairSide = null
    activeFourSide = null
    activeBloodySide = null
    activeGame = createPairMatch(Faction.WARM, seed, false, oddityMode, skillLimitRule, weaponEnhance, true, poolVersion)
    beginMatchLog(activeGame, getRandomSeed(), 'huanle_shuang', { hotseat: true, humanFaction: Faction.WARM })
    initMatchStore({ mode: GameMode.HUANLE_SHUANG, hotseat: true, landlordSide: null, myFaction: Faction.WARM, nickname: '本地对战' })
}

/** 斗地主本地对战：地主 HUMAN_PLAYER_ID、农民 HUMAN2_PLAYER_ID，双方同屏操作 */
export function startLocalLandlordHotseatMatch(seed?: number, oddityMode = false, skillLimitRule?: SkillLimitRule, weaponEnhance?: boolean, poolVersion?: GeneralPoolVersion): void {
    hotseatMode = true
    activeLandlordSide = null
    activePairSide = null
    activeFourSide = null
    activeBloodySide = null
    activeGame = createLandlordMatch('landlord', seed, false, oddityMode, skillLimitRule, weaponEnhance, true, poolVersion)
    beginMatchLog(activeGame, getRandomSeed(), 'doudizhu', { hotseat: true, humanFaction: Faction.WARM })
    initMatchStore({ mode: GameMode.DOUDIZHU, hotseat: true, landlordSide: null, myFaction: Faction.WARM, nickname: '本地对战' })
}

/** 斗地主：本地玩家执地主或农民（两个农民同屏控制） */
export function startLocalLandlordMatch(side: LandlordSide, seed?: number, oddityMode = false, skillLimitRule?: SkillLimitRule, weaponEnhance?: boolean, poolVersion?: GeneralPoolVersion): void {
    hotseatMode = false
    activeLandlordSide = side
    activePairSide = null
    activeFourSide = null
    activeBloodySide = null
    // 玩家先选将，AI 等人类席位全部确定后再补
    activeGame = createLandlordMatch(side, seed, false, oddityMode, skillLimitRule, weaponEnhance, false, poolVersion)
    beginMatchLog(activeGame, getRandomSeed(), 'doudizhu', {
        humanFaction: side === 'landlord' ? Faction.WARM : Faction.COOL,
    })
    initMatchStore({
        mode: GameMode.DOUDIZHU,
        hotseat: false,
        landlordSide: side,
        myFaction: side === 'landlord' ? Faction.WARM : Faction.COOL,
        nickname: side === 'landlord' ? '地主' : '农民',
    })
}

/** 欢乐成双：本地玩家执冷色（1、4 号位）或暖色（2、3 号位） */
export function startLocalPairMatch(side: Faction, seed?: number, oddityMode = false, skillLimitRule?: SkillLimitRule, weaponEnhance?: boolean, poolVersion?: GeneralPoolVersion): void {
    hotseatMode = false
    activeLandlordSide = null
    activePairSide = side
    activeFourSide = null
    activeBloodySide = null
    // 玩家先选将，AI 等人类席位全部确定后再补
    activeGame = createPairMatch(side, seed, false, oddityMode, skillLimitRule, weaponEnhance, false, poolVersion)
    beginMatchLog(activeGame, getRandomSeed(), 'huanle_shuang', { humanFaction: side })
    initMatchStore({
        mode: GameMode.HUANLE_SHUANG,
        hotseat: false,
        landlordSide: null,
        myFaction: side,
        nickname: side === Faction.WARM ? '暖方' : '冷方',
    })
}

/** 4v4：本地玩家执冷色或暖色，AI 补全另一方的禁选与布阵 */
export function startLocalFourMatch(side: Faction, seed?: number, skillLimitRule?: SkillLimitRule, weaponEnhance?: boolean, poolVersion?: GeneralPoolVersion): void {
    hotseatMode = false
    activeLandlordSide = null
    activePairSide = null
    activeFourSide = side
    activeBloodySide = null
    const game = createFourMatch(side, seed, false, skillLimitRule, weaponEnhance, false, poolVersion)
    activeGame = game
    advanceFourAiDraft(game, side, () => setupFourPlay(game))
    beginMatchLog(game, getRandomSeed(), 'four_vs_four', { humanFaction: side })
    initMatchStore({
        mode: GameMode.FOUR_VS_FOUR,
        hotseat: false,
        landlordSide: null,
        myFaction: side,
        nickname: side === Faction.WARM ? '暖方' : '冷方',
    })
}

function fourDraftSideForActor(state: GameState): Faction | undefined {
    const draft = state.fourDraft
    if (!draft) return undefined
    return hotseatMode ? fourCurrentSide(draft) : state.fourHumanSide
}

function advanceFourDraftAfterHuman(state: GameState): void {
    if (hotseatMode || state.mode !== GameMode.FOUR_VS_FOUR || !state.fourDraft) return
    if (state.phase === GamePhase.PLAYING || state.phase === GamePhase.GAME_OVER) return
    advanceFourAiDraft(state, state.fourHumanSide, () => setupFourPlay(state))
}

export function dispatchLocalFourBan(generalId: string): void {
    const state = activeGame
    if (!state) return
    const side = fourDraftSideForActor(state)
    if (!side) return useGameStore.getState().setError('当前不是 4v4 禁将阶段')
    const result = fourBanGeneral(state, side, generalId)
    if ('error' in result) return useGameStore.getState().setError(result.error)
    advanceFourDraftAfterHuman(state)
    useGameStore.getState().setError(null)
    publish()
}

export function dispatchLocalFourPick(generalId: string): void {
    const state = activeGame
    if (!state) return
    const side = fourDraftSideForActor(state)
    if (!side) return useGameStore.getState().setError('当前不是 4v4 选将阶段')
    const result = fourPickGeneral(state, side, generalId)
    if ('error' in result) return useGameStore.getState().setError(result.error)
    advanceFourDraftAfterHuman(state)
    useGameStore.getState().setError(null)
    publish()
}

export function dispatchLocalFourDeploy(generalId: string): void {
    const state = activeGame
    if (!state) return
    const side = fourDraftSideForActor(state)
    if (!side) return useGameStore.getState().setError('当前不是 4v4 布阵阶段')
    const result = fourDeployGeneral(state, side, generalId)
    if ('error' in result) return useGameStore.getState().setError(result.error)
    if (hotseatMode) {
        if (result.done) setupFourPlay(state)
    } else {
        advanceFourDraftAfterHuman(state)
    }
    useGameStore.getState().setError(null)
    publish()
}

/** 血战到底：本地单机（本地玩家执一方，AI 补另一方的禁选/选将与布阵） */
export function startLocalBloodyMatch(side: Faction, seed?: number, skillLimitRule?: SkillLimitRule, weaponEnhance?: boolean, poolVersion?: GeneralPoolVersion): void {
    hotseatMode = false
    activeLandlordSide = null
    activePairSide = null
    activeFourSide = null
    activeBloodySide = side
    const game = createBloodyMatch(side, seed, false, skillLimitRule, weaponEnhance, false, poolVersion)
    activeGame = game
    advanceBloodyAiDraft(game, side, () => setupBloodyPlay(game))
    beginMatchLog(game, getRandomSeed(), 'bloody_battle', { humanFaction: side })
    initMatchStore({
        mode: GameMode.BLOODY_BATTLE,
        hotseat: false,
        landlordSide: null,
        myFaction: side,
        nickname: side === Faction.WARM ? '暖色' : '冷色',
    })
}

/** 血战到底本地双人对战：冷/暖各由一名本地玩家依次操作，热座切换视图 */
export function startLocalBloodyHotseatMatch(seed?: number, skillLimitRule?: SkillLimitRule, weaponEnhance?: boolean, poolVersion?: GeneralPoolVersion): void {
    hotseatMode = true
    activeLandlordSide = null
    activePairSide = null
    activeFourSide = null
    activeBloodySide = null
    activeGame = createBloodyMatch(Faction.WARM, seed, false, skillLimitRule, weaponEnhance, true, poolVersion)
    beginMatchLog(activeGame, getRandomSeed(), 'bloody_battle', { hotseat: true, humanFaction: Faction.WARM })
    initMatchStore({ mode: GameMode.BLOODY_BATTLE, hotseat: true, landlordSide: null, myFaction: Faction.WARM, nickname: '本地对战' })
}

function bloodyDraftSideForActor(state: GameState): Faction | undefined {
    const draft = state.bloodyDraft
    if (!draft) return undefined
    if (hotseatMode) return bloodyCurrentSide(draft)
    return state.bloodyHumanSide ?? activeBloodySide ?? undefined
}

function advanceBloodyDraftAfterHuman(state: GameState): void {
    if (hotseatMode || state.mode !== GameMode.BLOODY_BATTLE || !state.bloodyDraft) return
    if (state.phase === GamePhase.PLAYING || state.phase === GamePhase.GAME_OVER) return
    const humanSide = state.bloodyHumanSide ?? activeBloodySide
    if (!humanSide) return
    advanceBloodyAiDraft(state, humanSide, () => setupBloodyPlay(state))
}

export function dispatchLocalBloodyBan(generalId: string): void {
    const state = activeGame
    if (!state) return
    const side = bloodyDraftSideForActor(state)
    if (!side) return useGameStore.getState().setError('当前不是血战到底禁将阶段')
    const result = bloodyBanGeneral(state, side, generalId)
    if ('error' in result) return useGameStore.getState().setError(result.error)
    advanceBloodyDraftAfterHuman(state)
    useGameStore.getState().setError(null)
    publish()
}

export function dispatchLocalBloodyPick(generalId: string): void {
    const state = activeGame
    if (!state) return
    const side = bloodyDraftSideForActor(state)
    if (!side) return useGameStore.getState().setError('当前不是血战到底选将阶段')
    const result = bloodyPickGeneral(state, side, generalId)
    if ('error' in result) return useGameStore.getState().setError(result.error)
    advanceBloodyDraftAfterHuman(state)
    useGameStore.getState().setError(null)
    publish()
}

/** 双方同时布阵：一次提交本方 4 席顺序；热座需显式指定提交哪一方 */
export function dispatchLocalBloodyDeploy(side: Faction, lineup: string[]): void {
    const state = activeGame
    if (!state) return
    const submitSide = hotseatMode ? side : (state.bloodyHumanSide ?? activeBloodySide ?? side)
    const result = bloodyDeployLineup(state, submitSide, lineup)
    if ('error' in result) return useGameStore.getState().setError(result.error)
    if (hotseatMode) {
        if (result.done) setupBloodyPlay(state)
    } else {
        advanceBloodyDraftAfterHuman(state)
    }
    useGameStore.getState().setError(null)
    publish()
}

/** 血战到底：当前等待选角的一方点选本方未行动角色 */
export function dispatchLocalBloodyChooseActor(seat: number): void {
    runHuman((state) => {
        const side = hotseatMode ? state.bloodyBattle?.waitingActorSide : state.bloodyHumanSide
        if (!side) return { error: '当前不是血战到底选角阶段' }
        return chooseBloodyActor(state, side, seat)
    }, { kind: 'bloody_choose_actor', payload: { seat } })
}

/** 人类席位是否已全部选好武将（奇技模式下奇技也要选） */
function pairHumanDraftDone(state: GameState): boolean {
    const pick = state.pairPick
    const side = state.pairHumanSide
    if (!pick || !side) return false
    const seats = pairSeatsOf(side)
    if (!seats.every((i) => pick.picked[i] !== null)) return false
    return !pick.oddityPicked || seats.every((i) => pick.oddityPicked![i] !== null)
}

function landlordHumanDraftDone(state: GameState): boolean {
    const pick = state.landlordPick
    if (!pick) return false
    const side = state.landlordHumanSide ?? 'landlord'
    const seats = [0, 1, 2].filter((i) => (i === 0 ? side === 'landlord' : side === 'farmers'))
    if (!seats.every((i) => pick.picked[i] !== null)) return false
    return !pick.oddityPicked || seats.every((i) => pick.oddityPicked![i] !== null)
}

/** 欢乐成双选将：人类点选自己阵营座位的武将（AI 席位由模型或规则 AI 补齐） */
export function dispatchLocalPairPick(seat: number, generalId: string): void {
    const state = activeGame
    if (!state) return
    const logFrom = state.log.length
    const decisionSnapshot = captureSnapshot(state)
    const result = pairPickGeneral(state, seat, generalId)
    if ('error' in result) return useGameStore.getState().setError(result.error)
    // 人类席位选完后再让 AI 补，避免 AI 抢先占走玩家想点将的武将
    if (!hotseatMode && pairHumanDraftDone(state)) aiPairDraft(state, () => setupPairPlay(state))
    // 规则 AI 补齐的选将轨迹记进对局日志
    recordAiDecision(state, decisionSnapshot, logFrom)
    useGameStore.getState().setError(null)
    publish()
}

/** 欢乐成双奇技模式：武将与奇技一并确认 */
export function dispatchLocalPairConfirmPick(seat: number, generalId: string, oddityId: string): void {
    const state = activeGame
    if (!state) return
    const logFrom = state.log.length
    const decisionSnapshot = captureSnapshot(state)
    const result = pairConfirmPick(state, seat, generalId, oddityId)
    if ('error' in result) return useGameStore.getState().setError(result.error)
    if (!hotseatMode && pairHumanDraftDone(state)) aiPairDraft(state, () => setupPairPlay(state))
    recordAiDecision(state, decisionSnapshot, logFrom)
    useGameStore.getState().setError(null)
    publish()
}

/** 欢乐成双点将：从模式全池任选武将（奇技模式下与奇技一并提交） */
export function dispatchLocalPairPointPick(seat: number, generalId: string, oddityId?: string): void {
    const state = activeGame
    if (!state) return
    const logFrom = state.log.length
    const decisionSnapshot = captureSnapshot(state)
    const result = pairPointPick(state, seat, generalId, oddityId)
    if ('error' in result) return useGameStore.getState().setError(result.error)
    if (!hotseatMode && pairHumanDraftDone(state)) aiPairDraft(state, () => setupPairPlay(state))
    recordAiDecision(state, decisionSnapshot, logFrom)
    useGameStore.getState().setError(null)
    publish()
}

/** 斗地主点将：从模式全池任选武将（奇技模式下与奇技一并提交） */
export function dispatchLocalLandlordPointPick(poolIndex: number, generalId: string, oddityId?: string): void {
    const state = activeGame
    if (!state) return
    const result = landlordPointPick(state, poolIndex, generalId, oddityId)
    if ('error' in result) return useGameStore.getState().setError(result.error)
    const logFrom = state.log.length
    const decisionSnapshot = captureSnapshot(state)
    if (!hotseatMode && landlordHumanDraftDone(state)) aiLandlordDraft(state, () => setupLandlordPlay(state))
    recordAiDecision(state, decisionSnapshot, logFrom)
    useGameStore.getState().setError(null)
    publish()
}

/** 斗地主奇技模式：武将与奇技一并确认 */
export function dispatchLocalLandlordConfirmPick(poolIndex: number, generalId: string, oddityId: string): void {
    const state = activeGame
    if (!state) return
    const result = landlordConfirmPick(state, poolIndex, generalId, oddityId)
    if ('error' in result) return useGameStore.getState().setError(result.error)
    const logFrom = state.log.length
    const decisionSnapshot = captureSnapshot(state)
    if (!hotseatMode && landlordHumanDraftDone(state)) aiLandlordDraft(state, () => setupLandlordPlay(state))
    recordAiDecision(state, decisionSnapshot, logFrom)
    useGameStore.getState().setError(null)
    publish()
}

/** 斗地主选将：人类点选自己一方的席位的武将 */
export function dispatchLocalLandlordPick(poolIndex: number, generalId: string): void {
    const state = activeGame
    if (!state) return
    const result = landlordPickGeneral(state, poolIndex, generalId)
    if ('error' in result) return useGameStore.getState().setError(result.error)
    // 人类席位选完后再让 AI 补齐
    const logFrom = state.log.length
    const decisionSnapshot = captureSnapshot(state)
    if (!hotseatMode && landlordHumanDraftDone(state)) aiLandlordDraft(state, () => setupLandlordPlay(state))
    recordAiDecision(state, decisionSnapshot, logFrom)
    useGameStore.getState().setError(null)
    publish()
}

export function exitLocalMatch(): void {
    stopPacing()
    finishMatchLog()
    clearResumeSave()
    // 爬塔战斗中途退出：释放本场钩子，不产出结果
    if (rogueSession) {
        rogueSession.session.finish()
        rogueSession = null
    }
    activeGame = null
    hotseatMode = false
    activeLandlordSide = null
    activePairSide = null
    activeFourSide = null
    activeBloodySide = null
    const store = useGameStore.getState()
    store.setGameState(null)
    store.setWinnerFaction(null)
    store.setPlayerId(null)
    store.setRoomCode(null)
    store.setMyFaction(null)
    store.setHotseat(false)
    store.setHotseatViews(null)
    store.clearSelection()
}

export function dispatchLocalPickGeneral(generalId: string): void {
    const state = activeGame
    if (!state) return
    // 非热座只替己方阵营出手；热座按引擎的当前轮次切换操作方
    const faction = hotseatMode ? currentPickFaction(state) : state.players[HUMAN_PLAYER_ID]?.faction
    if (!faction) {
        const store = useGameStore.getState()
        store.setError(state.pickState?.waitingForPickYield ? '请先选择先选/让先' : '现在还不是你选将')
        publish()
        return
    }
    const result = localPickGeneral(state, faction, generalId)
    if ('error' in result) {
        useGameStore.getState().setError(result.error)
        // 界面可能停在旧局面上（例如刚被对方选走），重新推一次让卡片状态与引擎对齐
        publish()
        return
    }
    publish()
}

export function dispatchLocalDeployGenerals(commander: string, flankA: string, flankB: string): void {
    const state = activeGame
    if (!state) return
    const faction = hotseatMode
        ? deployFactionFor(state, [commander, flankA, flankB])
        : state.players[HUMAN_PLAYER_ID]?.faction
    if (!faction) return
    const result = localDeployGenerals(state, faction, commander, flankA, flankB)
    if ('error' in result) return useGameStore.getState().setError(result.error)
    publish()
}

export function dispatchLocalChooseActionUnit(data: IntentChooseActionUnit): void {
    runHuman((state) => {
        // 爬塔按存活座次逐个行动，没有统率三军的行动单元选择
        if (isSpireVariant(state.variant)) return { error: '爬塔没有行动单元选择' }
        return chooseActionUnit(state, actorId(state), data.unit, data.flankOrder)
    }, { kind: 'choose_unit', payload: data })
}

export function dispatchLocalUseCard(data: IntentUseCard): void {
    const state = activeGame
    let shot: HumanPlayShot | null = null
    if (state) {
        try {
            shot = captureHumanPlayShot(state, data)
        } catch (err) {
            console.warn('[local-dispatch] 玩家出牌决策快照失败，已跳过', err)
        }
    }
    runHuman((current) => handleUseCard(current, actorId(current), data), { kind: 'use_card', payload: data },
        (logFrom) => {
            if (state && shot) recordHumanPlayShot(state, shot, logFrom)
        })
}

export function dispatchLocalUseSkill(data: IntentUseSkill): void {
    runHuman((state) => handleUseSkill(state, actorId(state), data), { kind: 'use_skill', payload: data })
}

export function dispatchLocalRespond(data: IntentRespond): void {
    runHuman((state) => handleRespond(state, actorId(state, data), data), { kind: 'respond', payload: data })
}

export function dispatchLocalNegateRespond(data: IntentNegateRespond): void {
    runHuman((state) => handleNegateRespond(state, actorId(state, data), data), { kind: 'negate', payload: data })
}

export function dispatchLocalYieldChoice(data: IntentYieldChoice): void {
    if (data.phase === 'pick') {
        runHuman((state) => {
            const faction = hotseatMode ? Faction.WARM : state.players[HUMAN_PLAYER_ID]?.faction
            if (!faction) return { error: '玩家不存在' }
            return handlePickYield(state, faction, data.yield)
        }, { kind: 'yield_pick', payload: data })
        return
    }
    runHuman((state) => handleYieldChoice(state, actorId(state), data.yield), { kind: 'yield', payload: data })
}

export function dispatchLocalEndTurn(): void {
    runHuman((state) => handleEndTurn(state, actorId(state)), { kind: 'end_turn' })
}

export function dispatchLocalDiscard(data: IntentDiscard): void {
    runHuman((state) => handleDiscard(state, actorId(state), data.cardIds), { kind: 'discard', payload: data })
}

/** 整理手牌：只同步手牌顺序，不推进回合、不触发 AI / 操作记录 */
export function dispatchLocalReorderHand(data: IntentReorderHand): void {
    const state = activeGame
    if (!state) return
    const result = reorderGeneralHand(state, data.generalIndex, data.cardIds)
    if (result && 'error' in result) {
        useGameStore.getState().setError(result.error)
        return
    }
    useGameStore.getState().setError(null)
    pushViewToStore(state)
}

/** 单机认输：直接判本方失败，交给路由跳转结算页 */
export function dispatchLocalSurrender(): void {
    const state = activeGame
    if (!state || state.phase === GamePhase.GAME_OVER) return
    if (rogueSession) {
        rogueSession.session.ctx.outcome = 'lose'
        rogueSession.session.ctx.reason = '我方认输'
        stopPacing()
        finishIfOver(state)
        return
    }
    const faction = hotseatMode
        ? state.activePlayerFaction
        : state.players[HUMAN_PLAYER_ID]?.faction
    if (!faction) return
    stopPacing()
    state.phase = GamePhase.GAME_OVER
    const store = useGameStore.getState()
    const winner = faction === Faction.WARM ? Faction.COOL : Faction.WARM
    store.setWinnerFaction(winner)
    store.setGameState(toClientView(state, HUMAN_PLAYER_ID))
    finishMatchLog(winner)
    recordLocalResult(state, winner)
    rebuildTeachTable()
    clearResumeSave()
}

export interface LocalRematchOptions {
    /** 指定种子可复现同一局；留空则开新种子 */
    seed?: number
    /** 交换玩家阵营（斗地主的地主/农民、冷暖方互换） */
    swapSide?: boolean
}

/** 按当前对局的模式、奇技与阵营重开一局 */
export function rematchLocalMatch(opts: LocalRematchOptions = {}): void {
    const state = activeGame
    const oddity = state?.oddityMode ?? false
    const skillLimitRule = state?.skillLimitRule
    const weaponEnhance = state?.weaponEnhance
    // 重开沿用本局武将池，避免玩家换了偏好后同一局改池
    const poolVersion = state?.poolVersion
    if (hotseatMode) {
        const mode = state?.mode
        if (mode === GameMode.BLOODY_BATTLE) {
            startLocalBloodyHotseatMatch(opts.seed, skillLimitRule, weaponEnhance, poolVersion)
            return
        }
        if (mode === GameMode.FOUR_VS_FOUR) {
            startLocalFourHotseatMatch(opts.seed, skillLimitRule, weaponEnhance, poolVersion)
            return
        }
        if (mode === GameMode.HUANLE_SHUANG) {
            startLocalPairHotseatMatch(opts.seed, oddity, skillLimitRule, weaponEnhance, poolVersion)
            return
        }
        if (mode === GameMode.DOUDIZHU) {
            startLocalLandlordHotseatMatch(opts.seed, oddity, skillLimitRule, weaponEnhance, poolVersion)
            return
        }
        startLocalHotseatMatch(opts.seed, skillLimitRule, weaponEnhance)
        return
    }
    if (activeLandlordSide) {
        const side: LandlordSide = opts.swapSide
            ? (activeLandlordSide === 'landlord' ? 'farmers' : 'landlord')
            : activeLandlordSide
        startLocalLandlordMatch(side, opts.seed, oddity, skillLimitRule, weaponEnhance, poolVersion)
        return
    }
    if (activeBloodySide) {
        const side = opts.swapSide
            ? (activeBloodySide === Faction.WARM ? Faction.COOL : Faction.WARM)
            : activeBloodySide
        startLocalBloodyMatch(side, opts.seed, skillLimitRule, weaponEnhance, poolVersion)
        return
    }
    if (activeFourSide) {
        const side = opts.swapSide
            ? (activeFourSide === Faction.WARM ? Faction.COOL : Faction.WARM)
            : activeFourSide
        startLocalFourMatch(side, opts.seed, skillLimitRule, weaponEnhance, poolVersion)
        return
    }
    if (activePairSide) {
        const side = opts.swapSide
            ? (activePairSide === Faction.WARM ? Faction.COOL : Faction.WARM)
            : activePairSide
        startLocalPairMatch(side, opts.seed, oddity, skillLimitRule, weaponEnhance, poolVersion)
        return
    }
    const faction = state?.players[HUMAN_PLAYER_ID]?.faction
    if (!faction) return
    const nextFaction = opts.swapSide
        ? (faction === Faction.WARM ? Faction.COOL : Faction.WARM)
        : faction
    startLocalMatch(nextFaction, opts.seed, skillLimitRule, weaponEnhance)
}

/** 斗地主 / 欢乐成双的 AI 席位没有推进循环兜底，局面停在选将时要由规则 AI 补齐 */
function fillAiDraftByRule(state: GameState): void {
    if (state.mode === GameMode.FOUR_VS_FOUR) {
        if (hotseatMode || !state.fourDraft) return
        if (state.phase !== GamePhase.GENERAL_PICK && state.phase !== GamePhase.DEPLOY) return
        advanceFourAiDraft(state, state.fourHumanSide, () => setupFourPlay(state))
        return
    }
    if (state.mode === GameMode.BLOODY_BATTLE) {
        if (hotseatMode || !state.bloodyDraft) return
        if (state.phase !== GamePhase.GENERAL_PICK && state.phase !== GamePhase.DEPLOY) return
        advanceBloodyDraftAfterHuman(state)
        return
    }
    if (hotseatMode || state.phase !== GamePhase.GENERAL_PICK) return
    if (state.mode === GameMode.DOUDIZHU) aiLandlordDraft(state, () => setupLandlordPlay(state))
    else if (state.mode === GameMode.HUANLE_SHUANG) aiPairDraft(state, () => setupPairPlay(state))
}

function runHuman(
    action: (state: GameState) => { error: string } | void,
    meta?: { kind: string; payload?: unknown },
    /** 动作成功结算后、界面推进前执行：此时对局日志还没落盘，能安全补写决策记录 */
    after?: (logFrom: number) => void,
): void {
    const state = activeGame
    if (!state) return
    const logFrom = state.log.length
    // 报 bug 快照要记「谁操作的」：必须在动作结算前按结算前的局面算
    const actorForBug = actorId(state, meta?.payload as { generalIndex?: number } | undefined)
    let result: { error: string } | void
    try {
        result = action(state)
    } catch (err) {
        // 引擎结算中途抛异常时不能就此吞掉：界面还停在旧局面上，所有按钮都会显得“点不动”
        console.error('[local-dispatch] 玩家操作结算异常，已重新同步界面', err)
        useGameStore.getState().setError(`结算异常：${(err as Error)?.message ?? String(err)}`)
        try { publish() } catch (err2) { console.error('[local-dispatch] 界面刷新失败', err2) }
        return
    }
    if (meta) {
        recordMatchAction(state, meta.kind, meta.payload, logFrom, {
            side: hotseatMode ? 'hotseat' : 'human',
            error: result && 'error' in result ? result.error : undefined,
        })
        captureBugStep(state, actorForBug)
    }
    if (result && 'error' in result) {
        useGameStore.getState().setError(result.error)
        // 界面可能停留在旧局面上（例如点击了已经失效的按钮），重新推一次状态让操作项与真实局面同步
        publish()
        return
    }
    if (after) after(logFrom)
    useGameStore.getState().setError(null)
    publish()
}

/**
 * 玩家出牌决策的快照。
 *
 * 在动作执行**之前**取：候选分必须是规则 AI 的原始分（`listPlayOptions` 只收集不执行，
 * 且示教层只在非 collect 路径生效），否则会拿示教后的分去拟合示教表，形成自证循环。
 */
interface HumanPlayShot {
    seat: number
    side: 'human' | 'hotseat'
    snapshot: DecisionSnapshot
    candidates: DecisionCandidate[]
    chosen: DecisionCandidate | null
}

function captureHumanPlayShot(state: GameState, data: IntentUseCard): HumanPlayShot | null {
    if (state.phase !== GamePhase.PLAYING || state.turnPhase !== TurnPhase.ACTION) return null
    if (state.negateWindow || state.pendingResponseQueue.length > 0) return null
    // 转化（龙胆/武圣/活墨…）走技能通道，键名与技能绑定，不算这张牌本身的使用值
    if (data.asSkill) return null
    const seat = state.activeGeneralIndex
    const active = state.generals[seat]
    if (!active) return null
    const card = active.hand.find((entry) => entry.id === data.cardId)
    if (!card) return null
    const snapshot = captureSnapshot(state)
    let options: AiPlayOptionView[] = []
    try {
        options = listPlayOptions(state, active.playerId)
    } catch (err) {
        console.warn('[local-dispatch] 玩家出牌选项枚举失败，跳过示教记录', err)
        return null
    }
    if (options.length < 2) return null
    const chosenKey = optionKeyOfCard(state, seat, card, data.targetIndices ?? [])
    const candidates: DecisionCandidate[] = options.map((option, index) => ({
        id: option.key || `o${index + 1}`,
        ruleId: option.key,
        label: describeOption(option.key),
        score: option.score,
        finalScore: option.turnValue,
        chosen: false,
    }))
    const chosen = chosenKey
        ? (candidates.find((candidate) => candidate.ruleId === chosenKey) ?? null)
        : null
    if (chosen) chosen.chosen = true
    return {
        seat,
        side: hotseatMode ? 'hotseat' : 'human',
        snapshot,
        candidates,
        chosen,
    }
}

/** 出牌成功后才写：被引擎拒绝的点击不算范例。示教记录出错不能影响对局本身 */
function recordHumanPlayShot(state: GameState, shot: HumanPlayShot, logFrom: number): void {
    try {
        recordDecision(state, {
            logFrom,
            kind: 'play',
            source: 'human',
            side: shot.side,
            seat: shot.seat,
            snapshot: shot.snapshot,
            candidates: shot.candidates,
            chosen: shot.chosen,
            logs: state.log.slice(logFrom).map((entry) => entry.text),
        })
    } catch (err) {
        console.warn('[local-dispatch] 玩家出牌决策写入失败，已跳过', err)
    }
}

function publish(): void {
    const state = activeGame
    if (!state) return
    stopPacing()
    const token = paceToken
    reveal(state)
    kickSteps(state, token, 0)
}

/** 把当前引擎状态推给界面 */
function reveal(state: GameState): void {
    if (activeGame !== state) return
    // 回合管理里“从武将牌上取回牌”等变化不会经过动作包装函数，这里补一次检测
    syncCardState(state)
    finishIfOver(state)
    pushViewToStore(state)
    // 爬塔战斗不写通用续局存档：单局进度由模式层自己保存
    if (!rogueSession) scheduleResumeSave()
}

function pushViewToStore(state: GameState): void {
    const store = useGameStore.getState()
    if (!hotseatMode) {
        store.setGameState(toClientView(state, HUMAN_PLAYER_ID))
        return
    }
    const warmView = toClientView(state, state.factionPlayerIds[Faction.WARM])
    const coolView = toClientView(state, state.factionPlayerIds[Faction.COOL])
    store.setHotseatViews({ warm: warmView, cool: coolView })
    // 4v4 禁选/布阵与选将/部署阶段是单人操作，主视图跟随当前操作的阵营
    if (state.mode === GameMode.FOUR_VS_FOUR && state.fourDraft
        && (state.phase === GamePhase.GENERAL_PICK || state.phase === GamePhase.DEPLOY)) {
        const faction = fourCurrentSide(state.fourDraft) ?? Faction.WARM
        store.setMyFaction(faction)
        store.setGameState(faction === Faction.COOL ? coolView : warmView)
        return
    }
    // 血战到底热座：禁选跟随当前操作方；布阵只切到尚未提交的一方；对局中跟随待响应/待选角/当前行动方
    if (state.mode === GameMode.BLOODY_BATTLE) {
        const bb = state.bloodyBattle
        let faction: Faction = Faction.WARM
        if (state.phase === GamePhase.GENERAL_PICK || state.phase === GamePhase.DEPLOY) {
            const draft = state.bloodyDraft
            if (draft) {
                if (draft.deployReady[Faction.WARM] && !draft.deployReady[Faction.COOL]) faction = Faction.COOL
                else if (draft.deployReady[Faction.COOL] && !draft.deployReady[Faction.WARM]) faction = Faction.WARM
                else faction = bloodyCurrentSide(draft) ?? Faction.WARM
            }
        } else if (bb?.pendingReplace) {
            faction = bb.pendingReplace.side
        } else if (bb?.waitingActorSide) {
            faction = bb.waitingActorSide
        } else if (state.activeGeneralIndex >= 0) {
            faction = state.generals[state.activeGeneralIndex]?.faction ?? Faction.WARM
        }
        store.setMyFaction(faction)
        store.setGameState(faction === Faction.COOL ? coolView : warmView)
        return
    }
    // 选将/部署阶段是单人操作，主视图跟随当前操作的阵营
    if (state.phase === GamePhase.GENERAL_PICK && !state.pickState?.waitingForPickYield) {
        const faction = currentPickFaction(state) ?? Faction.WARM
        store.setMyFaction(faction)
        store.setGameState(faction === Faction.COOL ? coolView : warmView)
        return
    }
    if (state.phase === GamePhase.DEPLOY && state.deployState) {
        const faction = state.deployState.warmDeployed ? Faction.COOL : Faction.WARM
        store.setMyFaction(faction)
        store.setGameState(faction === Faction.COOL ? coolView : warmView)
        return
    }
    store.setMyFaction(Faction.WARM)
    store.setGameState(warmView)
}

/** 判定胜负；一旦结束就锁定为 GAME_OVER，让路由跳转结算页 */
function finishIfOver(state: GameState): boolean {
    if (rogueSession) {
        if (!rogueSession.session.finished()) return false
        const active = rogueSession
        rogueSession = null
        const result = active.session.finish()
        state.phase = GamePhase.GAME_OVER
        useGameStore.getState().setWinnerFaction(result.outcome === 'win' ? Faction.WARM : Faction.COOL)
        useGameStore.getState().setGameState(toClientView(state, HUMAN_PLAYER_ID))
        finishMatchLog(result.outcome === 'win' ? Faction.WARM : Faction.COOL)
        recordLocalResult(state, result.outcome === 'win' ? Faction.WARM : Faction.COOL)
        rebuildTeachTable()
        clearResumeSave()
        logPerfSummary('roguelike')
        active.onEnd(result)
        return true
    }
    if (state.phase === GamePhase.GAME_OVER) {
        // 引擎在死亡结算中直接判终局（主公/主帅阵亡插入结算）时，这里补写胜方与战绩
        if (!state.gameOverSettled) {
            state.gameOverSettled = true
            const over = checkGameOver(state)
            const winner = state.winnerFaction ?? over.winnerFaction ?? null
            state.winnerFaction = winner ?? undefined
            useGameStore.getState().setWinnerFaction(winner)
            finishMatchLog(winner)
            recordLocalResult(state, winner)
            rebuildTeachTable()
            clearResumeSave()
            logPerfSummary('match')
        }
        return true
    }
    if (state.phase !== GamePhase.PLAYING) return false
    const over = checkGameOver(state)
    if (!over.over) return false
    state.phase = GamePhase.GAME_OVER
    state.winnerFaction = over.winnerFaction
    state.gameOverReason = over.reason
    state.gameOverSettled = true
    useGameStore.getState().setWinnerFaction(over.winnerFaction ?? null)
    finishMatchLog(over.winnerFaction ?? null)
    recordLocalResult(state, over.winnerFaction ?? null)
    // 结算后重拟合示教表：本局的玩家出牌下一局就能用上
    rebuildTeachTable()
    clearResumeSave()
    logPerfSummary('match')
    return true
}

/**
 * 有动效的步骤要等动画走完再推进，否则下一步会把上一张牌的特效顶掉。
 * 键是 FxEvent 的 kind；数值按各组动画的实际时长取（出牌引导线 300 + 停留 800 ≈ 1.1s）。
 */
const FX_HOLD: Record<string, number> = {
    use: 1300,
    skill: 1150,
    damage: 700,
    death: 1500,
    // 响应牌（闪/杀/桃）只播一组逐帧，比“出牌”短：约 20 帧 × 40ms
    respond: 900,
    // 防具「无效」：15 帧 × ~35ms，给一点停留就够看清两个字
    nullify: 800,
}

function holdForFx(state: GameState, sinceSeq: number): number {
    const fresh = (state.fx ?? []).filter((e) => e.seq > sinceSeq)
    // 一步里可能同时落下出牌与伤害动画，取最长的那档，别让后一个盖掉前一个
    let hold = 0
    for (const e of fresh) hold = Math.max(hold, FX_HOLD[e.kind] ?? 0)
    return hold
}

/**
 * 反复驱动自动结算与 AI，直到需要人类操作或状态不再变化。
 * 每出现一次可见事件（新日志）就推一次界面并停顿，玩家才能看清 AI 的出牌；
 * 纯粹的内部状态变化则连续跑完，不做无意义等待。
 *
 * AI 搜索这一步会交给 Worker 跑（见 `worker-client.ts`）：主线程发局面、等结果，
 * 期间界面照常渲染与播动画。循环本身仍留在主线程，因为终局判定、爬塔钩子、
 * 出牌停顿与断点续局都依赖这里的状态。
 */
async function runSteps(state: GameState, token: number): Promise<void> {
    stepTimer = null
    if (token !== paceToken || activeGame !== state) return
    for (let i = 0; i < 500; i++) {
        if (finishIfOver(state)) {
            reveal(state)
            return
        }
        fillAiDraftByRule(state)
        // 爬塔：每步推进前结算阵亡与轮次规则（狂暴 / 休整回场 / 关卡条件）
        if (rogueSession) rogueSession.session.beforeAct()
        if (finishIfOver(state)) {
            reveal(state)
            return
        }
        const logBefore = state.log.length
        const fxSeqBefore = state.fxSeq ?? 0
        let advanced = false
        if (canOffloadStep()) {
            workerBusy = true
            const res = await runStepInWorker({
                state,
                context: exportSessionContext(state),
                humanPlayerId: HUMAN_PLAYER_ID,
                aiPlayerId: AI_PLAYER_ID,
                hotseat: hotseatMode,
            })
            workerBusy = false
            // 期间换了对局（重开/读档）就整条链作废
            if (activeGame !== state) return
            if (token !== paceToken) {
                // 期间有玩家动作把节奏令牌推进了一格：这一步的结果作废，按新令牌重跑
                kickSteps(state, paceToken, 0)
                return
            }
            advanced = res ? applyWorkerStep(state, res) : stepInline(state)
        } else {
            advanced = stepInline(state)
        }
        // 过五关斩六将：场上敌人清空后补下一名守将
        if (rogueSession && rogueSession.session.nextWave()) advanced = true
        if (!advanced) {
            reveal(state)
            return
        }
        const visible = state.log.length > logBefore
        if (state.phase === GamePhase.GAME_OVER) {
            reveal(state)
            return
        }
        if (visible) {
            reveal(state)
            if (paceMs > 0) {
                // 至少 paceMs；动画播完（并静默一小段）就立刻走；最迟不超过原来那档固定停顿
                scheduleNextStep(state, token, Math.max(paceMs, holdForFx(state, fxSeqBefore)))
                return
            }
        }
    }
    reveal(state)
}

/** 动画播完之后再多等这么久才走下一步：两组动画之间的空隙不能被当成"已经播完" */
const FX_QUIET = 180

/**
 * 可见的一步之后怎么排下一拍：先停 paceMs，再看动画有没有播完。
 * 动画播完且静默 FX_QUIET 就立刻走；动画卡住则最迟在 cap（原来那档固定停顿）到点就走，
 * 绝不让一个没结束的动画把对局拖住。
 */
function scheduleNextStep(state: GameState, token: number, cap: number): void {
    stepTimer = setTimeout(() => {
        stepTimer = null
        void waitFxIdle(FX_QUIET, Math.max(0, cap - paceMs)).then(() => kickSteps(state, token, 0))
    }, paceMs)
}

/**
 * 起一条推进链。推进是异步的（AI 那一步在 Worker 里），异常必须就地兜住：
 * 否则整条链静默断掉，界面会停在半截对局而没有任何提示。
 */
function kickSteps(state: GameState, token: number, delay: number): void {
    const run = (): void => {
        runSteps(state, token).catch((err) => {
            console.warn('[local-dispatch] 推进链异常，已停止', err)
        })
    }
    if (delay > 0) {
        stepTimer = setTimeout(run, delay)
        return
    }
    stepTimer = null
    run()
}

/** 同步跑一步：异常兜底与计时口径与原实现一致 */function stepInline(state: GameState): boolean {
    const stepStartedAt = performance.now()
    let advanced = false
    try {
        advanced = stepOnce(state)
    } catch (err) {
        // 结算过程中抛出异常时不能中断计时链，否则界面会停在半截对局
        console.warn('[local-dispatch] 结算步骤异常，已跳过', err)
        advanced = true
    }
    // 观测：这一步同步占用了主线程多久（AI 搜索是同步的，所以它同时是"冻结时长"）
    noteEngineStep(performance.now() - stepStartedAt)
    return advanced
}

/** Worker 是否该接管这一步：双人对坐没有 AI，交给 Worker 只会多一次空转 */
function canOffloadStep(): boolean {
    return !workerBusy && !hotseatMode && engineWorkerReady()
}

/** 把 Worker 算出来的一步写回原局面：落库顺序与本地一致（先决策，再动作） */
function applyWorkerStep(state: GameState, res: EngineStepResponse): boolean {
    if (!res.state || !res.context) return false
    Object.assign(state, res.state)
    importSessionContext(state, res.context)
    if (res.searchMs > 0) noteSearch(res.searchMs)
    for (const input of res.decisions) recordDecision(state, input)
    if (res.matchLogFrom !== null) {
        recordMatchAction(state, 'ai_step', undefined, res.matchLogFrom, { side: 'ai' })
        captureBugStep(state, AI_PLAYER_ID)
    }
    noteEngineStep(res.ms)
    return res.advanced
}

/**
 * 把规则 AI 刚刚做出的决策（出牌/技能/选将）连同当时的局面写进对局日志，
 * 复盘时能看出它当时看到了哪些候选、各自多少分、最后选了哪个。
 */
function recordAiDecision(state: GameState, decisionSnapshot: DecisionSnapshot, logFrom: number): void {
    const batch = buildAiDecisionRecords(state, decisionSnapshot, logFrom)
    // 观测：这一决策是否真的进了宏动作搜索、花了多久（没进搜索的不计入）
    if (batch.searchMs > 0) noteSearch(batch.searchMs)
    for (const input of batch.inputs) recordDecision(state, input)
}

function stepOnce(state: GameState): boolean {
    return advanceOnce(state, {
        humanPlayerId: HUMAN_PLAYER_ID,
        aiPlayerId: AI_PLAYER_ID,
        hotseat: hotseatMode,
        beforeAiAct: () => captureSnapshot(state),
        // 对局日志的写入时序保持原样：先写决策，再写 action
        afterAiAct: (next, token, logFrom) => {
            if (token) recordAiDecision(next, token as DecisionSnapshot, logFrom)
        },
        onAiAction: (next, logFrom) => {
            recordMatchAction(next, 'ai_step', undefined, logFrom, { side: 'ai' })
            captureBugStep(next, AI_PLAYER_ID)
        },
    })
}


/**
 * 断点续局：每次结算后把完整局面（含随机游标与对局记录）写进 localStorage。
 * 关页面/刷新后从大厅的「继续上次对局」接着打，序号与随机序列都和存档时一致。
 */
export const RESUME_KEY = 'sgsoffline.resumeMatch.v1'
/**
 * 存档契约版本：`pending.context` / state 字段改名、增删都要 bump，旧存档按版本校验直接丢弃。
 * 导出给检查用——检查里写死版本号会在下一次 bump 时静默变成「过期契约」测试。
 */
export const RESUME_VERSION = 79

export interface ResumeSave {
    version: number
    savedAt: number
    seed: number
    cursor: number
    mode: GameMode
    hotseat: boolean
    landlordSide: LandlordSide | null
    pairSide: Faction | null
    fourSide: Faction | null
    bloodySide: Faction | null
    humanFaction: Faction | null
    matchLog: MatchLogRecord | null
    /** AI 的公开明牌记忆：不随存档接回的话，读档后 AI 会“忘牌” */
    aiMemory: MemoryEntry[]
    /** 翦灭先选方的暂存颜色（另一方还没选时存在） */
    jianmieColors: Array<[number, string]>
    state: GameState
}

/** 大厅展示用：只带够判断“要不要继续”的摘要 */
export interface ResumeInfo {
    mode: GameMode
    hotseat: boolean
    phase: GamePhase
    round: number
    savedAt: number
}

/** 终局落一处结果存档：结算页刷新后靠它恢复胜负（实现见 match-result.ts） */
export function recordLocalResult(state: GameState, winnerFaction: Faction | null): void {
    // 结算页要展示「本局高光武将」的个人数据（尤其斗地主两名农民各有独立战绩）；
    // 在生成终局存档前把按座位的指标快照写进 battleStats，刷新结算页也不会丢。
    const stats = ensureBattleStats(state)
    stats.bySeat = seatStatsSnapshot(state)
    recordLastResult(state, winnerFaction, {
        seed: getRandomSeed(),
        mode: state.mode ?? GameMode.CLASSIC,
        hotseat: hotseatMode,
        myFaction: state.players[HUMAN_PLAYER_ID]?.faction ?? (hotseatMode ? Faction.WARM : null),
    })
}

function readResumeSave(): ResumeSave | null {
    const store = safeStorage()
    if (!store) return null
    try {
        const raw = readStorageItem(store, RESUME_KEY)
        if (!raw) return null
        const parsed = JSON.parse(raw) as ResumeSave
        if (parsed?.version !== RESUME_VERSION || !parsed.state) return null
        // 旧存档里是联机时代的 roomId，读档时就地迁移成 variant，避免老存档接不上断点续局
        if (!parsed.state.variant) {
            const legacy = (parsed.state as unknown as { roomId?: string }).roomId
            parsed.state.variant = legacy === 'roguelike' ? 'roguelike' : 'standard'
        }
        return parsed
    } catch {
        return null
    }
}

let resumeSaveTimer: ReturnType<typeof setTimeout> | null = null

function clearResumeSave(): void {
    if (resumeSaveTimer !== null) {
        clearTimeout(resumeSaveTimer)
        resumeSaveTimer = null
    }
    const store = safeStorage()
    if (store) removeStorageItem(store, RESUME_KEY)
}

function flushResumeSave(): void {
    if (resumeSaveTimer !== null) {
        clearTimeout(resumeSaveTimer)
        resumeSaveTimer = null
    }
    const state = activeGame
    const store = safeStorage()
    if (!state || !store) return
    if (state.phase === GamePhase.GAME_OVER) {
        removeStorageItem(store, RESUME_KEY)
        return
    }
    const save: ResumeSave = {
        version: RESUME_VERSION,
        savedAt: Date.now(),
        seed: getRandomSeed(),
        cursor: getRandomCursor(),
        mode: state.mode ?? GameMode.CLASSIC,
        hotseat: hotseatMode,
        landlordSide: activeLandlordSide,
        pairSide: activePairSide,
        fourSide: activeFourSide,
        bloodySide: activeBloodySide,
        humanFaction: state.players[HUMAN_PLAYER_ID]?.faction ?? null,
        matchLog: exportCurrentMatchLog(),
        aiMemory: exportMemory(state),
        jianmieColors: exportJianmieColors(state),
        state,
    }
    try {
        store.setItem(RESUME_KEY, JSON.stringify(save))
    } catch {
        // 超出配额就放弃，不能因为存档影响对局
    }
}

function scheduleResumeSave(): void {
    if (!activeGame || activeGame.phase === GamePhase.GAME_OVER) return
    if (resumeSaveTimer !== null) return
    // 连续结算时合并写入，避免每一帧都整局序列化
    resumeSaveTimer = setTimeout(flushResumeSave, 250)
}

if (typeof window !== 'undefined') {
    // 关标签页/切后台时立刻落盘，避免最后一次节流写入被丢掉
    window.addEventListener('beforeunload', flushResumeSave)
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') flushResumeSave()
    })
}

/** 有没有可继续的对局 */
export function hasResumeSave(): boolean {
    const save = readResumeSave()
    return !!save && save.state.phase !== GamePhase.GAME_OVER
}

/** 大厅「继续上次对局」按钮的摘要；没有存档时返回 null */
export function getResumeInfo(): ResumeInfo | null {
    const save = readResumeSave()
    if (!save || save.state.phase === GamePhase.GAME_OVER) return null
    return {
        mode: save.mode,
        hotseat: save.hotseat,
        phase: save.state.phase,
        round: save.state.roundState?.roundNumber ?? 0,
        savedAt: save.savedAt,
    }
}

/** 从存档恢复对局；成功返回 true */
export function resumeLocalMatch(): boolean {
    const save = readResumeSave()
    if (!save) return false
    if (save.state.phase === GamePhase.GAME_OVER) {
        clearResumeSave()
        return false
    }
    stopPacing()
    activeGame = save.state
    hotseatMode = save.hotseat
    activeLandlordSide = save.landlordSide
    activePairSide = save.pairSide
    activeFourSide = save.fourSide ?? null
    activeBloodySide = save.bloodySide ?? null
    // 种子固定、游标续接：恢复后的摸牌与 AI 决策和存档时完全一致
    setRandomSeed(save.seed)
    setRandomCursor(save.cursor)
    resumeMatchLog(save.matchLog)
    // 记忆与暂存色一起接回，读档后 AI 不会突然“忘掉”已亮的牌或翦灭颜色
    importMemory(save.state, save.aiMemory)
    importJianmieColors(save.state, save.jianmieColors)

    initMatchStore({
        mode: save.mode,
        hotseat: save.hotseat,
        landlordSide: save.landlordSide,
        myFaction: save.humanFaction ?? Faction.WARM,
        nickname: nicknameForResume(save),
    })
    return true
}

/**
 * 报 bug：把界面上点中的那条日志所属的操作步（未指定则最近一步）导出成现场包 JSON，
 * 交给 `npm run bug -- <文件>` 离线复现。返回下载的文件名；没有进行中的对局 / 对局记录时返回 null。
 */
export function exportLocalBugBundle(anchor?: BugAnchor | null): string | null {
    const state = activeGame
    if (!state) return null
    const bundle = buildBugBundle(state, exportCurrentMatchLog(), anchor ?? null)
    if (!bundle) return null
    return downloadBugBundle(bundle)
}

/** 报 bug（复制版）：拼出带用户描述、种子与对局上下文的 Markdown，由界面复制到剪贴板 */
export function buildLocalBugReportMarkdown(anchor?: BugAnchor | null, description = ''): string | null {
    const state = activeGame
    if (!state) return null
    const bundle = buildBugBundle(state, exportCurrentMatchLog(), anchor ?? null)
    if (!bundle) return null
    return buildBugReportMarkdown(bundle, state, description)
}

function nicknameForResume(save: ResumeSave): string {
    if (save.hotseat) return '本地对战'
    if (save.mode === GameMode.DOUDIZHU) return save.landlordSide === 'farmers' ? '农民' : '地主'
    if (save.mode === GameMode.HUANLE_SHUANG) return save.humanFaction === Faction.COOL ? '冷方' : '暖方'
    if (save.mode === GameMode.FOUR_VS_FOUR) return save.humanFaction === Faction.COOL ? '冷方' : '暖方'
    if (save.mode === GameMode.BLOODY_BATTLE) return save.humanFaction === Faction.COOL ? '冷色' : '暖色'
    return '我'
}


