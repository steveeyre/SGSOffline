import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { pendingCtx } from '../engine/pending-context'
import { useNavigate } from 'react-router-dom'
import { useGameStore } from '../store/gameStore'
import {
    Faction,
    TurnPhase,
    ActionUnitType,
    SeatRole,
    GeneralClientView,
    Card,
    CardSuit,
    CardCategory,
    BasicCardName,
    TrickCardName,
    ResponseType,
    GameStateClientView,
    GeneralInstance,
    EquipmentCardName,
    LogEntry,
    isSpireVariant,
} from 'sgsoffline-shared'
import { emit } from '../actions'
import { getSettings, saveSettings } from '../engine/settings'
import { GENERAL_IMAGE } from '../data/generalImages'
import { useTooltip, generalTooltipById, cardTooltipContent, TooltipBubble } from '../components/Tooltip'
import { getAttackRange, getHandLimit } from '../engine/game-state'
import { conversionTag } from '../engine/conversion-skill'
import { logReviewId } from '../engine/match-log'
import { clearReviewQueue, copyText, getReviewQueue, pruneReviewQueue, pushReviewId } from '../engine/review'
import { cardNameOf, suitSymbol, valueName } from '../engine/card-utils'
import { cardNameLength } from '../engine/card-name-length'
import { getGeneralById } from '../engine/generals'
import { TACTICS } from '../modes/Roguelike/roguelike-run'
import { getTdSession, isTdBattleActive, tdBattleBarInfo } from '../modes/TowerDefense/td-session'
import { exitLocalMatch, getCoachSuggestions, getLocalPace, getLocalState, getPoolStats, getRogueBattleStatus, isLocalMatchActive, setLocalPace, type CoachSuggestion, type PoolStats } from '../engine/local-dispatch'
import { cardUseInfo, usableCardIds } from '../engine/legal-actions'
import { generalHasSkill, skillBlockedReason } from '../engine/skill-state'
import { currentPhaseKey } from '../engine/game-actions/base'
import { negateAlertText } from '../engine/negate-alert'
import { pairBoardSeats } from '../modes/HappyPair/pair-match'
import './GamePage.css'
import './GamePagePair.css'
import '../fx/fx.css'
import { FxLayer, type FxHandle } from '../fx/FxLayer'
import { fxEnabled, play } from '../fx/track'
import { EASE } from '../fx/ease'
import { centerIn } from '../fx/measure'
import { playSfx, type SfxKind } from '../audio/sfx'
import { LINE_TONE_COLOR, lineToneOf } from './game/card-tones'
import { oppRowOrder } from './game/board-rows'
import { GENERAL_NAMES, GeneralPanel, PlayingCard, equipTooltipContent, highlightLogText } from './game/display-parts'
import { ACTIVE_SKILLS_FOR, acquiredSkillDefs } from './game/skill-buttons'
import { respondPromptAllowed } from './game/respond-prompt'
import { usePlayFx, type HandFlight } from './game/use-play-fx'
import { useHandCardAnims, useHpFloatAnims, useSeatDrawAnims } from './game/use-board-anims'
import { useVoice } from './game/use-voice'


/** 爬塔战法名 → 效果描述；敌我共用同一套战法表 */
function tacticTip(label: string): string {
    return TACTICS.find(t => t.label === label)?.desc ?? label
}

/** 只需要一名目标、且目标唯一时可以自动选中的牌（借刀杀人是两段目标，不在此列） */
const SINGLE_TARGET_CARD_NAMES: string[] = [
    BasicCardName.ATTACK, BasicCardName.FIRE_SLASH, BasicCardName.THUNDER_SLASH,
    TrickCardName.DISMANTLE, TrickCardName.STEAL, TrickCardName.DUEL,
    TrickCardName.FIRE_ATTACK, TrickCardName.OVERINDULGENCE, TrickCardName.SUPPLY_SHORTAGE,
]

/** 日志面板默认渲染的最近条数；更早的日志展开后仍可查看，避免长局丢失前半段 */
const LOG_RECENT_LIMIT = 200

/** 阶段横幅文案：只在阶段真正切换时掠一次 */
const PHASE_BANNER_LABEL: Record<string, string> = {
    [TurnPhase.TURN_START]: '回合开始',
    [TurnPhase.JUDGE]: '判定阶段',
    [TurnPhase.DRAW]: '摸牌阶段',
    [TurnPhase.ACTION]: '出牌阶段',
    [TurnPhase.DISCARD]: '弃牌阶段',
    [TurnPhase.TURN_END]: '回合结束',
}

/** 分屏里没轮到选牌的一方读到的空选中集：保持引用稳定，避免多渲染 */
const NO_CARD_IDS: string[] = []
const NO_TARGETS: number[] = []

/** 键盘操作上下文：渲染期刷新，监听器只注册一次 */
type KeyCtx = {
    canPlay: boolean
    canEnd: boolean
    cards: string[]
    select: (id: string) => void
    play: () => void
    end: () => void
    cancel: () => void
}


type GamePageProps = {
    /** 左右手对弈时由外层传入本方视角 */
    view?: GameStateClientView
    faction?: Faction
}

export default function GamePage({ view, faction }: GamePageProps = {}) {
    const {
        gameState: storeGameState, myFaction: storeFaction, isSpectator,
        selectedCardIds: storeCardIds, selectedTargets: storeTargets,
        selectionOwner: storeSelectionOwner,
        toggleCardSelection: storeToggleCard, toggleTargetSelection: storeToggleTarget,
        clearSelection: storeClearSelection,
        error, setError,
    } = useGameStore()
    const gameState = view ?? storeGameState
    const myFaction = faction ?? storeFaction
    // 左右手对弈两块分屏共用一份 store：选牌/选目标按归属方隔离，
    // 否则一方点牌时对方那块屏也会跟着高亮，确认按钮也跟着亮
    const side = view ? myFaction ?? undefined : undefined
    const ownsSelection = !side || !storeSelectionOwner || storeSelectionOwner === side
    const selectedCardIds = ownsSelection ? storeCardIds : NO_CARD_IDS
    const selectedTargets = ownsSelection ? storeTargets : NO_TARGETS
    const toggleCardSelection = (cardId: string) => storeToggleCard(cardId, side)
    const toggleTargetSelection = (index: number) => storeToggleTarget(index, side)
    const clearSelection = () => storeClearSelection(side)
    function setSelection(patch: { selectedCardIds?: string[]; selectedTargets?: number[] }) {
        useGameStore.setState(side ? { ...patch, selectionOwner: side } : patch)
    }
    /** 读当前归属方的选中集：对方分屏选中的牌不算自己的 */
    function readSelection(): { cards: string[]; targets: number[] } {
        const state = useGameStore.getState()
        if (side && state.selectionOwner && state.selectionOwner !== side) {
            return { cards: NO_CARD_IDS, targets: NO_TARGETS }
        }
        return { cards: state.selectedCardIds, targets: state.selectedTargets }
    }
    const navigate = useNavigate()
    const [guanxingTop, setGuanxingTop] = useState<string[]>([])
    const [guanxingBottom, setGuanxingBottom] = useState<string[]>([])
    // 技能激活状态：点击技能按钮后进入激活模式，选牌/选目标后点确认发送
    const [activeSkillId, setActiveSkillId] = useState<string | null>(null)
    /** 手牌多到只能用清单视图时，允许临时切回牌面（拖动出牌仍需要牌面） */
    const [handForceCardRow, setHandForceCardRow] = useState(false)
    // 观星/罪论排列时正在拖动的牌
    const [arrangeDragId, setArrangeDragId] = useState<string | null>(null)
    // 观星/罪论面板整体位置（按住标题可拖动，避免挡住场上信息）
    const [arrangeOffset, setArrangeOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 })
    // 英魂弃牌：用于选择装备区的装备一起弃
    const [selectedEquipSlots, setSelectedEquipSlots] = useState<string[]>([])
    // 承启当无懈：正在为哪名角色挑代价牌（代价由玩家自己选）
    const [negateChengqiPick, setNegateChengqiPick] = useState<{ idx: number; ids: string[] } | null>(null)
    // 气泡提示
    const { tooltip, onEnter: tooltipEnter, onMove: tooltipMove, onLeave: tooltipLeave } = useTooltip(1500)
    // AI 演算节奏：正常 / 快速 / 瞬时
    const [pace, setPace] = useState(getLocalPace())
    // 静音开关（含背景音乐），持久化在设置里
    const [muted, setMuted] = useState(() => getSettings().muted)

    // 手牌区宽度：按张数算负间距，牌面尺寸保持不变
    const handRef = useRef<HTMLDivElement | null>(null)
    const [handWidth, setHandWidth] = useState(0)
    useLayoutEffect(() => {
        const el = handRef.current
        if (!el) return
        const update = () => setHandWidth(el.clientWidth)
        update()
        const ro = new ResizeObserver(update)
        ro.observe(el)
        return () => ro.disconnect()
    }, [])
    // 动效层：飞行牌 / 引导线 / 飘字
    const fxRef = useRef<FxHandle | null>(null)
    // 自己出手的那张手牌：出手瞬间量好坐标与克隆件，飞牌才能从手牌位置起飞
    const handFlyRef = useRef<HandFlight | null>(null)
    function captureHandFlight(cardId: string): void {
        const root = fxRef.current?.root()
        const el = handRef.current?.querySelector<HTMLElement>(`.playing-card[data-card-id="${cardId}"]`)
        if (!root || !el) return
        const from = centerIn(el, root)
        if (!from) return
        const rect = el.getBoundingClientRect()
        handFlyRef.current = {
            from,
            card: el.cloneNode(true) as HTMLElement,
            cardRect: { width: rect.width, height: rect.height },
            at: Date.now(),
        }
    }

    /** 弃牌归位：手牌飞向弃牌小框，错峰 70ms 免得叠成一坨 */
    function flyDiscardedCards(cardIds: string[]): void {
        const root = fxRef.current?.root()
        const pile = root?.closest('.game-main')?.querySelector('.table-chip-discard')
        const to = centerIn(pile, root)
        if (!root || !to) return
        cardIds.forEach((id, i) => {
            const el = handRef.current?.querySelector<HTMLElement>(`.playing-card[data-card-id="${id}"]`)
            const from = centerIn(el, root)
            if (!el || !from) return
            const rect = el.getBoundingClientRect()
            void fxRef.current?.flyCard({
                from, to, label: '', card: el.cloneNode(true) as HTMLElement,
                cardRect: { width: rect.width, height: rect.height }, delay: i * 70,
            })
        })
    }
    // 整理手牌：点一次只重排一次，牌序记在 handOrder 里，之后不再自动排序
    const [handSortMode, setHandSortMode] = useState<'default' | 'type' | 'suit'>('default')
    const [handOrder, setHandOrder] = useState<string[]>([])
    // 日志面板默认只渲染最近若干条，超长对局里前面的日志可手动展开
    const [showAllLog, setShowAllLog] = useState(false)

    // 复盘：点日志复制 ID，并攒成本机清单，之后一次性粘给分析脚本
    const [reviewNotice, setReviewNotice] = useState('')
    const [reviewCount, setReviewCount] = useState(() => getReviewQueue().length)
    const reviewNoticeTimer = useRef<number | null>(null)
    useEffect(() => () => {
        if (reviewNoticeTimer.current !== null) window.clearTimeout(reviewNoticeTimer.current)
    }, [])
    // 复盘清单只服务当前这局：换局后旧 ID 不能再带进来
    const reviewMatchId = gameState?.matchId
    useEffect(() => {
        if (!reviewMatchId) return
        setReviewCount(pruneReviewQueue(reviewMatchId).length)
    }, [reviewMatchId])

    function notifyReview(text: string) {
        setReviewNotice(text)
        if (reviewNoticeTimer.current !== null) window.clearTimeout(reviewNoticeTimer.current)
        reviewNoticeTimer.current = window.setTimeout(() => setReviewNotice(''), 2800)
    }

    async function handleLogClick(entry: LogEntry) {
        const id = logReviewId(entry)
        if (!id) {
            notifyReview('这条日志没有复盘 ID（在线对局不落在本机记录）')
            return
        }
        setReviewCount(pushReviewId(id).length)
        notifyReview(await copyText(id) ? `已复制 ${id}` : `剪贴板不可用，请手动记录 ${id}`)
    }

    async function handleCopyReviewQueue() {
        const ids = getReviewQueue().map((m) => m.id)
        if (ids.length === 0) {
            notifyReview('复盘清单为空：点击任意日志即可收集')
            return
        }
        notifyReview(await copyText(ids.join('\n')) ? `已复制 ${ids.length} 条复盘 ID` : '剪贴板不可用')
    }

    function handleClearReviewQueue() {
        if (getReviewQueue().length === 0) return
        if (!window.confirm('清空复盘清单？（不影响已导出的对局日志）')) return
        clearReviewQueue()
        setReviewCount(0)
        notifyReview('复盘清单已清空')
    }

    // 非法操作提示：对局中直接显示，几秒后自动消失
    useEffect(() => {
        if (!error) return
        const timer = setTimeout(() => setError(null), 3000)
        return () => clearTimeout(timer)
    }, [error, setError])

    if (!gameState) return null

    const { generals, turnPhase, activePlayerFaction, activeGeneralIndex, pendingResponse, log, roundState, attackUsedThisTurn } = gameState
    const isDdz = gameState.mode === 'doudizhu'
    const isPair = gameState.mode === 'huanle_shuang'
    // 模式判定以对局状态为准：刷新 / 会话丢失时 getRogueBattleStatus() 会返回 undefined，
    // 不能因此退回统率三军的行动单元面板。
    const rogueMode = isSpireVariant(gameState.variant)

    // 统率三军暖色方在 generals 数组中是 暖B→暖主→暖A，需要反转为 暖A→暖主→暖B 以形成环形座次；
    // 爬塔的 allyIds 是 主将→队友 的顺序，不适用这套环形反转。
    const myRaw = generals.filter((g) => g.faction === myFaction)
    const oppRaw = generals.filter((g) => g.faction !== myFaction)
    // 欢乐成双固定座次（逆时针）：1、4 号位在上排，2、3 号位在下排。
    // 己方是冷色（上排）时把己方行整体移到上方，保证 1 号位始终在左上角。
    const pairRows = isPair && myFaction ? pairBoardSeats(myFaction) : null
    const myGenerals = pairRows
        ? pairRows.mySeats.map((i) => generals[i]).filter((g): g is GeneralClientView => !!g)
        : myFaction === Faction.WARM && !rogueMode ? [...myRaw].reverse() : myRaw
    const oppGenerals = pairRows
        ? pairRows.oppSeats.map((i) => generals[i]).filter((g): g is GeneralClientView => !!g)
        // 斗地主与爬塔：我方在下方时，首先行动的二号位应在右上（见 board-rows.ts）
        : oppRowOrder(oppRaw, gameState.mode, gameState.variant, myFaction)
    const mineOnTop = !!pairRows?.mineOnTop

    const isMyTurn = !isSpectator && activePlayerFaction === myFaction
    const activeGeneral = generals[activeGeneralIndex]
    // 出牌阶段可点的技能：武将本身的技能 + 因其他武将获得的技能（地主强易、灵雎焚心所得等）
    const activeSkillDefs = activeGeneral
        ? [...ACTIVE_SKILLS_FOR(activeGeneral.generalId), ...acquiredSkillDefs(activeGeneral)]
            .filter((s) => !(activeGeneral.lostSkills ?? []).includes(s.id))
            // 主帅技只有主帅位能发动（激将），边锋位不给按钮
            .filter((s) => !(s.commanderOnly && activeGeneral.seatRole !== SeatRole.COMMANDER))
        : []
    const isActionPhase = turnPhase === TurnPhase.ACTION
    const isDiscardPhase = turnPhase === TurnPhase.DISCARD
    // 无懈可击窗口打开时，响应提示让位给无懈面板：此时点选牌/出闪都会被引擎回
    // 「等待无懈可击结算」，而这块面板比无懈面板层级更高，会把无懈按钮整块压住。
    const myPendingResponse = respondPromptAllowed({
        isSpectator,
        negateWindowOpen: !!gameState.negateWindow,
        pendingIsMine: !!pendingResponse
            && generals[pendingResponse.targetGeneralIndex]?.faction === myFaction,
    })

    const canInteractWithHand = !isSpectator && (isActionPhase || isDiscardPhase || myPendingResponse) &&
        (activeGeneral?.faction === myFaction || !!myPendingResponse)

    // AI 思考提示：本地对局轮到对方、且不是瞬时节奏时给个动静
    const aiThinking = !isSpectator && !isMyTurn && !myPendingResponse
        && (isActionPhase || isDiscardPhase) && getLocalPace() > 0 && isLocalMatchActive()

    // 爬塔战斗的关键信息（非爬塔对局为 undefined，不影响其他模式）
    const rogue = getRogueBattleStatus()
    // 战斗内查看：战法详情 / 公有牌堆（只读弹层，不改变对局状态）
    const [rogueDeckOpen, setRogueDeckOpen] = useState(false)
    const [rogueTacticsOpen, setRogueTacticsOpen] = useState(false)

    // 是否需要选择行动单元（3v3 座次制）：step=0（先手选）或 step=2（后手选）或 step=4/5（剩余边锋选顺序），且轮到我方
    // 让先选择期间不显示；爬塔没有主帅/边锋与行动单元，按座次逐个行动，始终不显示这套面板。
    const needChooseUnit = !isPair && !rogueMode && roundState &&
        !roundState.waitingForYield &&
        (roundState.currentActionStep === 0 || roundState.currentActionStep === 2 ||
            roundState.currentActionStep === 4 || roundState.currentActionStep === 5) &&
        isMyTurn && activeGeneralIndex === -1

    // 查看哪个武将的手牌（点击己方武将切换）
    // 优先级：手动选择 > 需要响应的武将 > 当前行动武将
    const [viewingGeneralIdx, setViewingGeneralIdx] = useState<number | null>(null)
    // 当 activeGeneralIndex 变化时，重置手动选择的查看目标
    const prevActiveIdx = useRef(activeGeneralIndex)
    useEffect(() => {
        if (prevActiveIdx.current !== activeGeneralIndex) {
            setViewingGeneralIdx(null)
            prevActiveIdx.current = activeGeneralIndex
        }
    }, [activeGeneralIndex])
    const respondingIdx = myPendingResponse ? pendingResponse!.targetGeneralIndex : null

    // 出现待响应时自动切换到响应武将，避免正在查看其它武将时看不到操作按钮
    useEffect(() => {
        if (respondingIdx !== null) setViewingGeneralIdx(respondingIdx)
    }, [pendingResponse, respondingIdx])

    // 换了一个待响应（类型/技能/响应者）就清掉上一轮选中的牌，避免残留他人手牌导致确认被引擎拒绝
    const prevPromptKey = useRef('')
    useEffect(() => {
        const prompt = pendingResponse
        const key = prompt
            ? `${prompt.type}:${pendingCtx(prompt).skillId ?? ''}:${prompt.targetGeneralIndex}`
            : ''
        if (key === prevPromptKey.current) return
        prevPromptKey.current = key
        if (ownsSelection && useGameStore.getState().selectedCardIds.length > 0) {
            setSelection({ selectedCardIds: [] })
        }
        // 成为【杀】的目标时，自动预选一张手牌【闪】：仍由玩家点「出牌响应」确认，
        // 也可以改选其它【闪】或直接放弃。此【杀】不能被响应时不预选，避免给了必然被拒的选择。
        if (!prompt || !ownsSelection || !myPendingResponse) return
        if (prompt.type !== ResponseType.DODGE || pendingCtx(prompt).unavoidable) return
        const responder = generals[prompt.targetGeneralIndex]
        const dodge = responder?.hand?.find(c => c.name === BasicCardName.DODGE)
        if (dodge) setSelection({ selectedCardIds: [dodge.id] })
    }, [pendingResponse])

    // 回合外没有手动查看目标时，不要跟着敌方行动者走（那会显示敌方手牌并遮住己方手牌）；
    // 默认落回己方第一个存活武将，点击其它己方武将仍可切换查看。
    const ownFallbackIdx = generals.findIndex(g => g.faction === myFaction && g.alive)
    const displayGeneralIdx = viewingGeneralIdx ?? respondingIdx
        ?? (activeGeneral?.faction === myFaction ? activeGeneralIndex : ownFallbackIdx)
    const visibleLog = showAllLog || log.length <= LOG_RECENT_LIMIT ? log : log.slice(-LOG_RECENT_LIMIT)
    const displayGeneral = displayGeneralIdx >= 0 ? generals[displayGeneralIdx] : null
    const isViewingActive = displayGeneralIdx === activeGeneralIndex
    const isViewingResponding = respondingIdx !== null && displayGeneralIdx === respondingIdx
    const isViewingMyGeneral = displayGeneral?.faction === myFaction

    // 手牌展示顺序：整理手牌时拍下的牌序快照，新摸到的牌排在已整理部分之后
    const sortedHandCards = (() => {
        const hand = displayGeneral?.hand ?? []
        if (handOrder.length === 0) return hand
        const rank = new Map(handOrder.map((id, i) => [id, i]))
        return [...hand].sort((a, b) => {
            const ra = rank.get(a.id)
            const rb = rank.get(b.id)
            if (ra === undefined && rb === undefined) return 0
            if (ra === undefined) return 1
            if (rb === undefined) return -1
            return ra - rb
        })
    })()
    // 可交互：正在查看活动武将或响应武将
    const canSelectCards = (isViewingActive || isViewingResponding) && canInteractWithHand
    // 压暗只表示「当前选牌不收这张」；别人的回合（canSelectCards=false）手牌照常展示，不降透明度
    const handCardDimmed = (card: Card) => canSelectCards
        && activeSkillId === 'chengong_mingce'
        && !isMingceCard(card)

    // 手牌一多就压缩间距而不是缩牌面：牌面尺寸固定，逐步叠压直到放得下；
    // 压到牌面读不全时打开左侧窄条信息列，压到窄条也放不下时改显紧凑清单
    const handCardMetrics = (() => {
        const n = sortedHandCards.length
        // 牌面随手牌区宽度放大：76×108 是 1080~1440 宽下的基准，宽屏最多放大到 1.45 倍
        const scale = Math.max(1, Math.min(1.45, (handWidth || 900) / 1150))
        const cardW = Math.round(76 * scale)
        const cardH = Math.round(108 * scale)
        const step = cardW + 6
        const available = Math.max(cardW, (handWidth || 900) - 24)
        // 窄条列宽 ≈ 牌面 1.4em（牌高 / 10.8）：叠压最多压到刚好露全窄条，再压就只能看清单
        const edgeW = Math.round(cardH * 0.13)
        const maxOverlap = cardW - edgeW
        const needOverlap = n > 1 ? (n * step - available) / (n - 1) : 0
        const overlap = needOverlap > 0 ? Math.min(maxOverlap, needOverlap) : 8
        const visibleW = n > 1 ? cardW - overlap : cardW
        return {
            style: {
                '--card-w': `${cardW}px`,
                '--card-h': `${cardH}px`,
                '--card-overlap': `${Math.round(overlap)}px`,
                minHeight: `${cardH + 10}px`,
            } as React.CSSProperties,
            /** 每张牌露出的宽度不足六成时，中间的竖排牌名已被盖住，改画左侧窄条信息列 */
            edge: n > 1 && visibleW < cardW * 0.62,
            /** 叠压开始盖住牌面自带的牌名：顶部让出一条纸带，改显我们自己写的横排牌名 */
            band: n > 1 && visibleW < cardW * 0.84,
            /** 压到极限仍放不下：窄条也会被盖住，改用紧凑清单视图 */
            listMode: n > 1 && needOverlap > maxOverlap,
        }
    })()
    const useHandListView = handCardMetrics.listMode && !handForceCardRow

    // 弃牌阶段还需弃置的张数：手牌数 - 当前手牌上限。
    // 上限不能写成体力值——结营（+2）、巨贾、绝境、劫营这些加值都在 getHandLimit 里，
    // 用体力算会把「其实不用弃」的局面提示成还需弃几张。
    const discardNeed = displayGeneral && isDiscardPhase && isMyTurn
        ? Math.max(0, (displayGeneral.hand?.length ?? 0) - getHandLimit(displayGeneral as unknown as GeneralInstance))
        : 0

    // 当前情境下手牌最多能选中几张：出牌阶段单选，弃牌阶段最多弃到阈值，技能/响应按需放宽
    const handSelectionLimit = (() => {
        // 响应优先：出牌阶段也可能弹出响应（如贯石斧需弃2张牌）
        if (myPendingResponse && pendingResponse) {
            const ctx = pendingCtx(pendingResponse)
            if (pendingResponse.type === ResponseType.SKILL_ACTIVATE_CONFIRM && ctx?.skillId === 'equip_stone_axe') return 2
            if (pendingResponse.type === ResponseType.SKILL_GANGLIE_CHOICE) return 2
            if (pendingResponse.type === ResponseType.SKILL_YIJI_DISTRIBUTE) return Math.max(1, ctx?.remaining ?? 1)
            if (pendingResponse.type === ResponseType.SKILL_YINGHUN_DISCARD) return Math.max(1, ctx?.discardCount ?? 1)
            if (pendingResponse.type === ResponseType.SKILL_MIJI_GIVE) {
                return ctx?.phase === 'cards' ? Math.max(1, ctx?.count ?? 1) : 0
            }
            if (pendingResponse.type === ResponseType.SKILL_JINQU_DISCARD) {
                return Math.max(1, ctx?.discardCount ?? 1)
            }
            // 技能发动时要求先选牌（巧变/箜声等）：按询问声明的上限放开
            if (pendingResponse.type === ResponseType.SKILL_ACTIVATE_CONFIRM && ctx?.cardSelectOnActivate) {
                return Math.max(1, Number(ctx.maxCards) || 1)
            }
            // 技能选牌/交牌：按上下文给的上限放开多选（下书展示、逆固弃牌、献图交牌等）
            if (pendingResponse.type === ResponseType.SKILL_PICK_CARD
                || pendingResponse.type === ResponseType.SKILL_GIVE_CARDS) {
                const limit = Number(ctx?.count ?? 1)
                return Number.isFinite(limit) && limit > 0 ? Math.max(1, limit) : Infinity
            }
            // 义烈（周处）：求桃时可以把两张同色手牌当【桃】，因此放开到 2 张
            if (pendingResponse.type === ResponseType.PEACH_SAVE_ASK) {
                const respOwner = gameState.generals[pendingResponse.targetGeneralIndex]
                const hasYilie = !!respOwner
                    && (getGeneralById(respOwner.generalId)?.skills.some(s => s.id === 'zhouchu_yilie') ?? false)
                if (hasYilie) return 2
            }
        }
        // 弃牌阶段：一次能选到本轮需弃的张数（引擎既接受整批，也接受分几次弃）。
        // 兜底的 `return 1` 是给“出牌阶段单选”用的，落在弃牌阶段就会一点第二张就被挡住。
        if (isDiscardPhase && isMyTurn && !activeSkillId) return Math.max(1, discardNeed)
        if (isActionPhase) {
            if (!activeSkillId) return 1
            if (activeSkillId === 'sunquan_zhiheng' || activeSkillId === 'sunquan_jing_zhiheng'
                || activeSkillId === 'simayi_shen_zhiheng' || activeSkillId === 'liubei_rende'
                || activeSkillId === 'liubei_jie_rende') return Infinity
            if (activeSkillId === 'zhugeke_duwu' || activeSkillId === 'zumao_yinbing') return Infinity
            if (activeSkillId === 'chengji_tousui') return Infinity
            if (activeSkillId === 'xunyou_qice' || activeSkillId === 'xunyou_zu_qice') return 0
            // 忠义（关羽）：先选若干己方角色，再交等量张牌，手牌与目标两侧都放开
            if (activeSkillId === 'guanyu_zhongyi') return Infinity
            if (activeSkillId === 'zhongyao_zu_chengqi') return Infinity
            if (activeSkillId === 'sunshangxiang_jieyin' || activeSkillId === 'equip_zhangba_spear'
                || activeSkillId === 'guyong_shenxing' || activeSkillId === 'guyong_jie_shenxing') return 2
            if (activeSkillId === 'zhouchu_yilie') return 2
            if (activeSkillId === 'tianfeng_shi_ganggeng') return Infinity
            if (activeSkillId === 'xuhuang_xing_zhiyan') return Infinity
            if (activeSkillId === 'duyu_sanchen') return 0
            return 1
        }
        return 1
    })()

    // 明策：只能交给装备牌或【杀】
    const isMingceCard = (card: Card): boolean =>
        card.category === CardCategory.EQUIPMENT
        || card.name === BasicCardName.ATTACK
        || card.name === BasicCardName.FIRE_SLASH
        || card.name === BasicCardName.THUNDER_SLASH

    /**
     * 整理手牌：点一次只做一次顺序调换（快照），之后保持该顺序，不会持续重排。
     * 顺序循环：类别 → 花色 → 恢复原序
     */
    function arrangeHand() {
        const hand = displayGeneral?.hand ?? []
        const next: 'default' | 'type' | 'suit' =
            handSortMode === 'default' ? 'type' : handSortMode === 'type' ? 'suit' : 'default'
        setHandSortMode(next)
        if (next === 'default') {
            setHandOrder([])
            return
        }
        const catRank = (c: Card) => c.category === CardCategory.BASIC ? 0 : c.category === CardCategory.TRICK ? 1 : 2
        const suitRank = (s: CardSuit) => s === CardSuit.SPADE ? 0 : s === CardSuit.HEART ? 1 : s === CardSuit.CLUB ? 2 : 3
        const sorted = [...hand].sort((a, b) => next === 'suit'
            ? (suitRank(a.suit) - suitRank(b.suit)) || (a.value - b.value)
            : (catRank(a) - catRank(b)) || (suitRank(a.suit) - suitRank(b.suit)) || (a.value - b.value))
        setHandOrder(sorted.map(c => c.id))
    }

    function handleCardClick(cardId: string) {
        // 拖拽结束后的 click 不再当作“点选”
        if (dragMoved.current) {
            dragMoved.current = false
            return
        }
        if (!canSelectCards) {
            setError(!canInteractWithHand
                ? '现在轮不到你操作这张手牌'
                : '先点选正在行动（或需要响应）的武将，再点它的手牌')
            return
        }
        if (activeSkillId === 'chengong_mingce') {
            const card = displayGeneral?.hand?.find(c => c.id === cardId)
            if (!card || !isMingceCard(card)) return
        }
        // 逆固：花色不能重复，重复花色直接忽略，避免多选后引擎静默少弃
        {
            const pickCtx = pendingCtx(pendingResponse)
            const hand = displayGeneral?.hand ?? []
            if (myPendingResponse && pendingResponse?.type === ResponseType.SKILL_PICK_CARD
                && pickCtx?.skillId === 'sunchen_shi_nigu' && !selectedCardIds.includes(cardId)) {
                const card = hand.find(c => c.id === cardId)
                const suits = selectedCardIds
                    .map(id => hand.find(c => c.id === id)?.suit)
                    .filter(Boolean)
                if (card && suits.includes(card.suit)) return
            }
        }
        if (selectedCardIds.includes(cardId)) {
            toggleCardSelection(cardId)
            return
        }
        if (selectedCardIds.length >= handSelectionLimit) {
            // 出牌阶段是单选：点另一张牌直接替换，避免残留上一张的选择
            if (handSelectionLimit === 1 && isActionPhase) {
                setSelection({ selectedCardIds: [cardId] })
            }
            return
        }
        toggleCardSelection(cardId)
    }

    function handleChooseUnit(unit: ActionUnitType) {
        emit.chooseActionUnit({ unit })
    }

    // ── AOE 方向选择 ──
    const [aoeDirection, setAoeDirection] = useState<'clockwise' | 'counterclockwise'>('counterclockwise')
    const [xuanhuoPicked, setXuanhuoPicked] = useState<string[]>([])
    const [dengfengPicked, setDengfengPicked] = useState<string[]>([])
    const [zongxuanPicked, setZongxuanPicked] = useState<string[]>([])
    const [jinjinPicked, setJinjinPicked] = useState<string[]>([])
    // 英魂：先选角色，再选“摸X弃1 / 摸1弃X”
    const [yinghunTarget, setYinghunTarget] = useState<number | null>(null)
    const [showDiscard, setShowDiscard] = useState(false)
    // 记牌器：只汇总公开信息，打开时才向引擎取一次
    const [showPool, setShowPool] = useState(false)
    const [poolStats, setPoolStats] = useState<PoolStats | null>(null)

    function openPoolStats(): void {
        setPoolStats(getPoolStats())
        setShowPool(true)
    }

    // 教练提示：拿规则 AI 的候选评分，只读不执行
    const [showCoach, setShowCoach] = useState(false)
    const [coachTips, setCoachTips] = useState<CoachSuggestion[]>([])

    function openCoach(): void {
        setCoachTips(getCoachSuggestions())
        setShowCoach(true)
    }
    const discardPile = gameState.discard ?? []

    // 音效：左右手对弈只让暖方播，瞬时节奏下静音
    const sfx = (kind: SfxKind) => {
        if (view && faction !== Faction.WARM) return
        if (getLocalPace() <= 0) return
        playSfx(kind)
    }

    // 中央提示：刚刚打出的牌名
    const [playBanner, setPlayBanner] = useState<{ name: string; key: number } | null>(null)
    // 阶段切换横幅：摸牌 / 出牌 / 弃牌各掠一次墨，轮到自己时补一行「你的回合」
    const [phaseBanner, setPhaseBanner] = useState<{ label: string; sub: string; key: number } | null>(null)
    const lastPhaseMark = useRef('')
    useEffect(() => {
        const mark = `${gameState.turnSerial ?? 0}:${activeGeneralIndex}:${turnPhase}`
        if (lastPhaseMark.current === mark) return
        const first = lastPhaseMark.current === ''
        lastPhaseMark.current = mark
        // 首帧不弹（刷新中局时一进来就闪一下很吵），动效关闭也不弹
        if (first || !fxEnabled()) return
        const label = PHASE_BANNER_LABEL[turnPhase]
        if (!label) return
        const sub = isMyTurn
            ? '你的回合'
            : GENERAL_NAMES[generals[activeGeneralIndex]?.generalId ?? ''] ?? ''
        setPhaseBanner({ label, sub, key: Date.now() })
        const timer = window.setTimeout(() => setPhaseBanner(null), 760)
        return () => window.clearTimeout(timer)
    }, [turnPhase, activeGeneralIndex, gameState.turnSerial])
    // 键盘：Esc 取消、空格出牌/结束、数字选牌
    const keyCtx = useRef<KeyCtx | null>(null)
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const el = e.target as HTMLElement | null
            if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
            if (document.querySelector('.discard-modal-backdrop, .arrange-overlay')) return
            const c = keyCtx.current
            if (!c) return
            if (e.key === 'Escape') {
                e.preventDefault()
                c.cancel()
                return
            }
            if (e.key === ' ' || e.key === 'Enter') {
                // 焦点在按钮上时交给浏览器，避免双触发
                if (document.activeElement instanceof HTMLButtonElement) return
                if (!c.canPlay && !c.canEnd) return
                e.preventDefault()
                if (c.canPlay) c.play()
                else c.end()
                return
            }
            if (/^[0-9]$/.test(e.key)) {
                const idx = e.key === '0' ? 9 : Number(e.key) - 1
                const id = c.cards[idx]
                if (id) {
                    e.preventDefault()
                    c.select(id)
                }
            }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [])

    // 每次渲染刷新键盘上下文，避免监听器闭包拿到旧的选牌状态
    keyCtx.current = {
        canPlay: !myPendingResponse && selectedCardIds.length > 0
            && (isDiscardPhase || (isActionPhase && !activeSkillId && isMyTurn)),
        canEnd: isActionPhase && isMyTurn && !activeSkillId && !myPendingResponse && selectedCardIds.length === 0,
        cards: canSelectCards ? sortedHandCards.map((c) => c.id) : [],
        select: handleCardClick,
        play: isDiscardPhase ? handleDiscard : handleUseCard,
        end: handleEndTurn,
        cancel: () => {
            setActiveSkillId(null)
            clearSelection()
        },
    }

    const fx = usePlayFx({
        fxRef, gameState, generals, log, sfx, setPlayBanner,
        handOrigin: handFlyRef, mySeat: activeGeneralIndex,
    })

    useHandCardAnims({ handRef, fxRef, sortedHandCards, handWidth, displayGeneralIdx, isViewingMyGeneral, sfx })
    // 对手/队友摸牌、弃牌：牌在牌堆/弃牌堆与武将之间飞一趟 + 手牌数变化提示
    // （自己那副手牌由上面的 FLIP 与弃牌按钮负责）
    useSeatDrawAnims({
        fxRef, generals, sfx,
        skipSeat: isViewingMyGeneral ? displayGeneralIdx : -1,
        discardPhase: turnPhase === TurnPhase.DISCARD,
    })
    useHpFloatAnims({ fxRef, generals, sfx })
    useVoice({ gameState, generals, log })

    // 检查当前选中的牌是否为AOE（斗地主/欢乐成双座次固定，不需要选结算方向）
    const selectedCard = displayGeneral?.hand?.find(c => c.id === selectedCardIds[0])
    // 技能发动中选中的牌（仁德要给出的牌、制衡要弃的牌等）不是“要使用”，不问 AOE 结算方向
    const isAoeCard = !isDdz && !activeSkillId && !!selectedCard
        && ['barbarians', 'arrows', 'peach_garden', 'harvest'].includes(selectedCard.name)

    // 顺手牵羊 / 兵粮寸断只能指定距离 1 以内的其他角色（奇才无视距离限制）
    const canTargetWithSelectedCard = (idx: number, card: Card | undefined = selectedCard): boolean => {
        const needsNear = card?.name === TrickCardName.STEAL
            || card?.name === TrickCardName.SUPPLY_SHORTAGE
        if (!needsNear || !activeGeneral) return true
        const target = generals[idx]
        if (!target || !target.alive || target === activeGeneral) return false
        const hasQicai = getGeneralById(activeGeneral.generalId)?.skills
            .some(s => s.id === 'huangyueying_qicai') ?? false
        if (hasQicai) return true
        // 客户端视图字段（alive/equip/generalId）足以计算距离
        return getAttackRange(activeGeneral, target, generals).distance <= 1
    }

    // 杀 / 顺手牵羊 / 兵粮寸断：自动选中的唯一目标。
    // 只有一名敌人时优先锁敌人（给自己人上杀几乎没有意义），否则只在只有一个合法目标时选中
    const autoTargetIndexFor = (card: Card | undefined): number | null => {
        if (!card || !activeGeneral) return null
        const isSlash = card.name === BasicCardName.ATTACK
            || card.name === BasicCardName.FIRE_SLASH
            || card.name === BasicCardName.THUNDER_SLASH
        const isNearTrick = card.name === TrickCardName.STEAL || card.name === TrickCardName.SUPPLY_SHORTAGE
        if (!isSlash && !isNearTrick) return null
        const candidates = generals
            .map((_, i) => i)
            .filter(i => !!generals[i]?.alive && i !== activeGeneralIndex && canTargetWithSelectedCard(i))
            .filter(i => !isSlash
                || getAttackRange(activeGeneral, generals[i], generals).inRange)
        const foes = candidates.filter(i => generals[i].faction !== myFaction)
        if (foes.length === 1) return foes[0]
        return candidates.length === 1 ? candidates[0] : null
    }

    // 铁索连环必须指定 1-2 名角色，不能空目标使用
    const isIronChainSelected = selectedCard?.name === TrickCardName.IRON_CHAIN
    const ironChainTargetReady = !isIronChainSelected || selectedTargets.length > 0
    const cardOwnerHasSkill = (id: string) =>
        (getGeneralById(displayGeneral?.generalId ?? '')?.skills.some(s => s.id === id) ?? false)
        || (displayGeneral?.acquiredSkills?.includes(id) ?? false)
    /** 某张牌最多可指定的目标数：杀受武器/技能加成，其余单目标牌固定 1 */
    function maxTargetsForCard(card: Card | undefined): number {
        if (!card) return Infinity
        const isSlash = card.name === BasicCardName.ATTACK
            || card.name === BasicCardName.FIRE_SLASH
            || card.name === BasicCardName.THUNDER_SLASH
        if (!isSlash) return SINGLE_TARGET_CARD_NAMES.includes(card.name as string) ? 1 : Infinity
        if (!displayGeneral) return 1
        let max = 1
        if (displayGeneral.equip.weapon?.name === EquipmentCardName.FANGTIAN_HALBERD
            && (displayGeneral.hand?.length ?? 0) === 1) max = 3
        if (cardOwnerHasSkill('dingfeng_duanbing')) max = Math.max(max, 2)
        if ((cardOwnerHasSkill('chengpu_lihuo') || cardOwnerHasSkill('chengpu_jie_lihuo'))
            && card.nature === 'fire') max = Math.max(max, 2)
        return max + (displayGeneral.extraSlashTargets ?? 0)
    }
    // 【杀】在方天画戟/短兵/神击/疠火/天义等加成下可指定多个目标，其余单目标牌始终只有一个
    const selectedCardMaxTargets = maxTargetsForCard(selectedCard)
    // 单目标牌再点一名角色时替换原目标，而不是追加
    const singleTargetCardSelected = !!selectedCard && SINGLE_TARGET_CARD_NAMES.includes(selectedCard.name as string)
        && selectedCardMaxTargets <= 1
    // 技能发动询问中先选目标（如突袭）：由引擎在询问上声明 targetSelectOnActivate
    const activationCtx = myPendingResponse && pendingResponse?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        ? pendingCtx(pendingResponse) : null
    const activationTargetSelect = !!activationCtx?.targetSelectOnActivate
    const activationMaxTargets = activationTargetSelect ? Math.max(1, Number(activationCtx.maxTargets) || 1) : Infinity
    const activationMinTargets = activationTargetSelect ? Math.max(0, Number(activationCtx.minTargets) || 0) : 0
    const activationTargetCandidates = activationTargetSelect
        ? (activationCtx?.targetCandidates as number[] | undefined) ?? null
        : null
    const activationCardSelect = !!activationCtx?.cardSelectOnActivate
    const activationMinCards = activationCardSelect ? Math.max(0, Number(activationCtx.minCards) || 0) : 0
    const activationMaxCards = activationCardSelect ? Math.max(1, Number(activationCtx.maxCards) || 1) : 1
    // 响应类询问里先选目标（乱武出杀）：由引擎在询问上声明 targetSelectOnRespond
    const respondCtx = myPendingResponse && pendingResponse ? pendingCtx(pendingResponse) : null
    const respondTargetSelect = !!respondCtx?.targetSelectOnRespond
    const respondTargetCandidates = respondTargetSelect
        ? (respondCtx?.targetCandidates ?? null)
        : null
    // 需要选两名角色的主动技能：目标数由技能自己定，不能套用“单目标牌再点就替换”的规则
    const activeSkillMaxTargets = activeSkillId === 'liuxie_mizhao' || activeSkillId === 'diaochan_lijian'
        || activeSkillId === 'xizheng_wenkan' || activeSkillId === 'wuguotai_jie_ganlu'
        ? 2 : undefined
    const toggleTarget = (i: number) => {
        if (activationTargetCandidates && !activationTargetCandidates.includes(i)) {
            setError('该角色不在本次技能的可选目标内')
            return
        }
        // 忠义（关羽）：只能点己方存活角色，数量不限（每名角色各放一张“忠义”牌）
        if (activeSkillId === 'guanyu_zhongyi') {
            const targetView = generals[i]
            if (!targetView?.alive || targetView.faction !== myFaction) {
                setError('【忠义】只能放置在己方角色的武将牌上')
                return
            }
            toggleTargetSelection(i)
            return
        }
        if (!canTargetWithSelectedCard(i)) {
            const dist = activeGeneral
                ? getAttackRange(activeGeneral, generals[i], generals).distance
                : 0
            setError(`【${cardNameOf(selectedCard?.name ?? '')}】只能指定距离 1 以内的角色，到这里距离是 ${dist}`)
            return
        }
        // 自动选中的唯一合法目标不能单击取消（仍需点「确认」出牌）
        if (selectedTargets.includes(i) && autoTargetIndexFor(selectedCard) === i) return
        if (isIronChainSelected && !selectedTargets.includes(i) && selectedTargets.length >= 2) {
            setError('铁索连环最多指定 2 名角色')
            return
        }
        // 密诏/离间：选满后点第三个角色时替换最早选中的那个，而不是悄悄清空已选目标
        if (activeSkillMaxTargets !== undefined && !selectedTargets.includes(i)) {
            if (selectedTargets.length >= activeSkillMaxTargets) {
                setSelection({ selectedTargets: [...selectedTargets.slice(1), i] })
                return
            }
            toggleTargetSelection(i)
            return
        }
        if (!selectedTargets.includes(i)) {
            if (singleTargetCardSelected) {
                setSelection({ selectedTargets: [i] })
                return
            }
            if (activationTargetSelect && selectedTargets.length >= activationMaxTargets) {
                if (activationMaxTargets === 1) {
                    setSelection({ selectedTargets: [i] })
                }
                return
            }
            if (selectedCardMaxTargets !== Infinity && selectedTargets.length >= selectedCardMaxTargets) {
                setError(`这张牌最多只能指定 ${selectedCardMaxTargets} 个目标`)
                return
            }
        }
        toggleTargetSelection(i)
    }

    // 拖拽出牌状态：
    // dragMoved 用来吞掉拖拽结束后浏览器补发的 click；
    // dragActiveRef 让拖拽期间跳过“单目标自动锁定”，否则松手会误出牌。
    const dragMoved = useRef(false)
    const dragActiveRef = useRef(false)
    // 拖拽视觉状态只在开始/结束各更新一次；悬停高亮交给 CSS，避免逐帧重渲染
    const [dragVisual, setDragVisual] = useState<{ cardId: string; allowed: number[] } | null>(null)

    // 单目标牌：合法目标只剩一个（或只剩一个敌人）时直接选中，省掉一次点击
    useEffect(() => {
        if (dragActiveRef.current) return
        if (!isActionPhase || !isMyTurn || activeSkillId || myPendingResponse) return
        if (selectedCardIds.length !== 1 || selectedTargets.length > 0) return
        if (!activeGeneral) return
        const card = displayGeneral?.hand?.find(c => c.id === selectedCardIds[0])
        const auto = autoTargetIndexFor(card)
        if (auto !== null) setSelection({ selectedTargets: [auto] })
    }, [selectedCardIds, selectedTargets.length, activeSkillId, isActionPhase, isMyTurn, myPendingResponse])

    // 忠勇（周仓）：点击角色选择交牌对象 / 出杀目标
    const handlePendingTargetPick = (i: number): boolean => {
        if (!myPendingResponse || !pendingResponse) return false
        const type = pendingResponse.type
        // 乱武出杀：距离最近有多人时先点目标再确认，省掉确认后的二次提问
        if (type === ResponseType.SKILL_LUANWU_RESPONSE) {
            if (!respondTargetSelect) return false
            if (!generals[i]?.alive) return true
            if (respondTargetCandidates && !respondTargetCandidates.includes(i)) return true
            setSelection({ selectedTargets: [i] })
            return true
        }
        // 赈赡（界全琮）：在需要基本牌的响应中点击手牌更少的角色作为交换对象
        if (type === ResponseType.DODGE || type === ResponseType.AOE_DODGE
            || type === ResponseType.ATTACK_DUEL || type === ResponseType.AOE_ATTACK
            || type === ResponseType.PEACH_SAVE_ASK) {
            const responder = generals[pendingResponse.targetGeneralIndex]
            const hasZhenshan = getGeneralById(responder?.generalId ?? '')?.skills
                .some(s => s.id === 'quancong_zhenshan') ?? false
            if (!hasZhenshan) return false
            if (i === pendingResponse.targetGeneralIndex) return true
            const pick = generals[i]
            if (!pick?.alive) return true
            if ((pick.handCount ?? 0) >= (responder?.handCount ?? 0)) return true
            setSelection({ selectedTargets: [i] })
            return true
        }
        if (type !== ResponseType.SKILL_ZHONGYONG_GIVE && type !== ResponseType.SKILL_ZHONGYONG_SLASH) return false
        if (i === pendingResponse.targetGeneralIndex) return true
        if (!generals[i]?.alive) return true
        if (type === ResponseType.SKILL_ZHONGYONG_SLASH) {
            const candidates = pendingCtx(pendingResponse).candidateIndices as number[] | undefined
            if (candidates && !candidates.includes(i)) return true
        }
        setSelection({ selectedTargets: [i] })
        return true
    }

    // 计算AOE方向标签：使用相邻武将名称
    const aoeDirectionLabels = (() => {
        if (isPair || isDdz || rogueMode || !isAoeCard || activeGeneralIndex < 0) return null
        const alive = generals.filter(g => g.alive)
        const caster = generals[activeGeneralIndex]
        if (!caster) return null
        const casterAliveIdx = alive.indexOf(caster)
        if (casterAliveIdx === -1 || alive.length <= 1) return null
        const n = alive.length
        // 座次表按逆时针排列：逆时针 = 下标递增，顺时针 = 下标递减
        const ccwFirst = alive[(casterAliveIdx + 1) % n]
        const cwFirst = alive[(casterAliveIdx - 1 + n) % n]
        return {
            clockwise: GENERAL_NAMES[cwFirst.generalId] ?? cwFirst.generalId,
            counterclockwise: GENERAL_NAMES[ccwFirst.generalId] ?? ccwFirst.generalId,
        }
    })()

    // 默认方向：增益牌（桃园/五谷）让己方先结算，伤害牌让敌方先结算
    useEffect(() => {
        if (isPair || isDdz || rogueMode || !isAoeCard || !selectedCard || activeGeneralIndex < 0) return
        const allyFirst = selectedCard.name === 'peach_garden' || selectedCard.name === 'harvest'
        const alive = generals.filter(g => g.alive)
        const caster = generals[activeGeneralIndex]
        const casterAliveIdx = alive.indexOf(caster)
        if (casterAliveIdx === -1 || alive.length <= 1) return
        const nextIsAlly = alive[(casterAliveIdx + 1) % alive.length].faction === caster.faction
        setAoeDirection(nextIsAlly === allyFirst ? 'counterclockwise' : 'clockwise')
    }, [selectedCard?.id])

    function handleUseCard() {
        if (selectedCardIds.length === 0) return
        // 只有统率三军询问群体锦囊方向；欢乐成双 / 斗地主 / 爬塔固定逆时针
        let extra: any = isAoeCard
            ? { direction: isPair || isDdz || rogueMode ? 'counterclockwise' : aoeDirection }
            : undefined
        // 武圣模式：通知服务端红色牌当杀
        if (activeSkillId === 'guanyu_wusheng') {
            extra = { ...extra, wusheng: true }
        }
        // 疠火模式（界程普）：通知服务端此【杀】改为火【杀】
        if (activeSkillId === 'chengpu_jie_lihuo') {
            extra = { ...extra, lihuo: true }
        }
        // 龙怒（神刘备）为锁定技，由服务端按形态自动转化，无需额外标记
        captureHandFlight(selectedCardIds[0])
        emit.useCard({ cardId: selectedCardIds[0], targetIndices: selectedTargets, extra })
        clearSelection()
        setActiveSkillId(null)
    }

    function handleRecast() {
        if (selectedCard?.name !== TrickCardName.IRON_CHAIN) return
        captureHandFlight(selectedCard.id)
        emit.useCard({ cardId: selectedCard.id, targetIndices: [], extra: { recast: true } })
        clearSelection()
    }

    // 帷幕（SP贾诩）：黑色非锦囊牌当【借刀杀人】使用
    function handleWeimuUse() {
        if (!selectedCard) return
        const targets = selectedTargets.filter(i => i !== activeGeneralIndex && generals[i]?.alive)
        if (targets.length !== 2) return
        captureHandFlight(selectedCard.id)
        emit.useCard({ cardId: selectedCard.id, targetIndices: targets, extra: { weimu: true } })
        clearSelection()
    }

    // 活墨（钟繇）：黑色非基本牌置于牌堆顶，视为使用一张基本牌
    function handleHuomoUse(as: 'attack' | 'peach' | 'wine') {
        if (!selectedCard) return
        const targetIndices = as === 'attack' ? selectedTargets : [activeGeneralIndex]
        captureHandFlight(selectedCard.id)
        emit.useCard({ cardId: selectedCard.id, targetIndices, extra: { huomo: as } })
        clearSelection()
    }

    function handleConfirmSkill() {
        if (!activeSkillId) return
        emit.useSkill({
            skillId: activeSkillId,
            targetIndices: selectedTargets,
            cardIds: selectedCardIds.length > 0 ? selectedCardIds : undefined,
        })
        clearSelection()
        setActiveSkillId(null)
    }

    function handleCancelSkill() {
        setActiveSkillId(null)
        clearSelection()
    }

    // ── 拖拽出牌（参考无名杀）：按住手牌拖出，扫过目标即选中，松手自动确认 ──
    const DRAG_SVG_NS = 'http://www.w3.org/2000/svg'
    /** 群体锦囊的结算方向另有按钮，拖拽时要读到最新值，不能用在 pointerdown 时捕获的旧闭包 */
    const aoeDirectionRef = useRef(aoeDirection)
    aoeDirectionRef.current = aoeDirection
    type DragPoint = { x: number; y: number }
    type DragMark = { group: SVGGElement }
    const dragState = useRef<{
        card: Card
        mode: 'play' | 'aoe' | 'discard'
        startX: number
        startY: number
        active: boolean
        ghost: HTMLDivElement | null
        overlay: SVGSVGElement | null
        cursorPath: SVGPathElement | null
        marks: Map<number, DragMark>
        points: Map<number, DragPoint>
        origin: DragPoint
        source: HTMLElement
        hoverIdx: number | null
        overHand: boolean
        overZone: boolean
        overDiscard: boolean
        ghostX: number
        ghostY: number
        tilt: number
        zone: HTMLDivElement | null
        cleanup: () => void
    } | null>(null)

    const isAoeCardName = (name: string) =>
        ['barbarians', 'arrows', 'peach_garden', 'harvest'].includes(name)

    /** 出牌阶段是否能用这张牌、以及它要求哪些目标；统一问引擎，界面不另存规则 */
    function dragInfoFor(card: Card) {
        if (!isActionPhase || !isMyTurn || activeSkillId || myPendingResponse) return null
        if (!activeGeneral || displayGeneral !== activeGeneral) return null
        const state = getLocalState()
        const engineActive = state?.generals[state.activeGeneralIndex]
        if (!state || !engineActive) return null
        const info = cardUseInfo(state, engineActive.playerId, card.id)
        return info.usable ? info : null
    }

    /** 起点到终点的弧线：控制点沿法线抬高一点（越远弧越高，但有上限），返回路径与末端切线角度 */
    function dragArc(from: DragPoint, to: DragPoint, bend = 0.1) {
        const dx = to.x - from.x
        const dy = to.y - from.y
        const dist = Math.hypot(dx, dy) || 1
        const lift = Math.min(46, dist * bend)
        const cx = from.x + dx * 0.5 - dy / dist * lift
        const cy = from.y + dy * 0.5 + dx / dist * lift
        return {
            d: `M ${from.x} ${from.y} Q ${cx} ${cy} ${to.x} ${to.y}`,
            angle: (Math.atan2(to.y - cy, to.x - cx) * 180) / Math.PI,
        }
    }

    const dragCenterOf = (el: Element): DragPoint => {
        const r = el.getBoundingClientRect()
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    }

    const dragHitRect = (el: Element | null, x: number, y: number): boolean => {
        if (!el) return false
        const r = el.getBoundingClientRect()
        return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
    }

    function startCardDrag(e: React.PointerEvent<HTMLDivElement>, card: Card): void {
        if (e.button !== 0 || !canSelectCards) return
        // 技能激活 / 响应阶段仍走点选，拖拽只负责出牌与弃牌
        const discardMode = isDiscardPhase && isMyTurn && discardNeed > 0
        const info = discardMode ? null : dragInfoFor(card)
        if (!info && !discardMode) return
        const source = e.currentTarget
        const rect = source.getBoundingClientRect()
        // 分屏（欢乐成双）里两副牌桌各有一套 .general-panel / .hand-area，查询必须锁在当前这桌
        const scope: HTMLElement = source.closest('.game-page') ?? document.body
        const aoe = !!info && isAoeCardName(card.name)
        const mode: 'play' | 'aoe' | 'discard' = discardMode ? 'discard' : aoe ? 'aoe' : 'play'
        // 群体锦囊没有逐个点选的目标，但可以让所有存活者一起亮起来
        const aliveIdx = generals.map((g, i) => (g.alive ? i : -1)).filter((i) => i >= 0)
        // 拖拽期间不会发生其他出牌，合法目标固定：开局算一次即可
        const allowed = !info
            ? []
            : aoe
                ? aliveIdx
                : info.targets.length === 0
                    ? [activeGeneralIndex]
                    : info.targets.slice()
        const allowedSet = new Set(allowed)
        const mayPickTarget = mode === 'play' && (info?.targets.length ?? 0) > 0
        let maxTargets = maxTargetsForCard(card)
        if (card.name === TrickCardName.IRON_CHAIN) maxTargets = Math.min(maxTargets, 2)
        const toneColor = LINE_TONE_COLOR[lineToneOf(card.name)]
        const state = {
            card,
            mode,
            startX: e.clientX,
            startY: e.clientY,
            active: false,
            ghost: null as HTMLDivElement | null,
            overlay: null as SVGSVGElement | null,
            cursorPath: null as SVGPathElement | null,
            marks: new Map<number, DragMark>(),
            points: new Map<number, DragPoint>(),
            origin: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
            source,
            hoverIdx: null as number | null,
            overHand: false,
            overZone: false,
            overDiscard: false,
            ghostX: rect.left + rect.width / 2,
            ghostY: rect.top + rect.height / 2,
            tilt: 0,
            zone: null as HTMLDivElement | null,
            cleanup: () => {},
        }
        let rafId = 0
        let pendingX: number | null = null
        let pendingY: number | null = null
        let lastX = e.clientX
        let lastT = performance.now()
        let tiltTimer = 0

        const placeGhost = (x: number, y: number, tilt: number, snap: DragPoint | null) => {
            if (!state.ghost) return
            const gx = snap ? x + (snap.x - x) * 0.22 : x
            const gy = snap ? y + (snap.y - y) * 0.22 : y
            state.ghostX = gx
            state.ghostY = gy
            state.tilt = tilt
            state.ghost.style.transform =
                `translate3d(${gx}px, ${gy}px, 0) translate(-50%, -54%) rotate(${tilt}deg) scale(1.06)`
        }

        const drawCursor = (x: number, y: number) => {
            if (!state.cursorPath) return
            state.cursorPath.setAttribute('d', dragArc(state.origin, { x, y }, 0.13).d)
        }

        /** 已扫选目标：实线 + 箭头 + 顺序徽标（多目标牌才有编号） */
        const drawTargetMark = (idx: number, order: number) => {
            if (!state.overlay) return
            const panel = scope.querySelector<HTMLElement>(`.general-panel[data-general-index="${idx}"]`)
            if (!panel) return
            const to = dragCenterOf(panel)
            const { d, angle } = dragArc(state.origin, to)
            const group = document.createElementNS(DRAG_SVG_NS, 'g')
            group.classList.add('card-drag-mark')
            const path = document.createElementNS(DRAG_SVG_NS, 'path')
            path.setAttribute('d', d)
            path.classList.add('card-drag-line', 'target')
            path.style.stroke = toneColor
            const arrow = document.createElementNS(DRAG_SVG_NS, 'polygon')
            arrow.setAttribute('points', '0,0 -9,-3.6 -6.4,0 -9,3.6')
            arrow.setAttribute('transform', `translate(${to.x} ${to.y}) rotate(${angle})`)
            arrow.classList.add('card-drag-arrow')
            arrow.style.fill = toneColor
            group.append(path, arrow)
            if (maxTargets > 1) {
                const badge = document.createElementNS(DRAG_SVG_NS, 'text')
                badge.setAttribute('x', String(to.x))
                badge.setAttribute('y', String(to.y - 34))
                badge.setAttribute('text-anchor', 'middle')
                badge.classList.add('card-drag-badge')
                badge.style.fill = toneColor
                badge.textContent = String(order)
                group.append(badge)
            }
            state.overlay.appendChild(group)
            state.marks.set(idx, { group })
            state.points.set(idx, to)
        }

        /** 重新按当前选择绘制：单目标牌替换目标、多目标牌追加，都在这里收口 */
        const rebuildMarks = () => {
            state.marks.forEach((mark) => mark.group.remove())
            state.marks.clear()
            state.points.clear()
            if (!mayPickTarget) return
            readSelection().targets.forEach((idx, i) => drawTargetMark(idx, i + 1))
        }

        /** 扫过目标时追加选择；满员时单目标牌替换，多目标牌忽略 */
        const selectTarget = (idx: number): boolean => {
            if (!mayPickTarget || !allowedSet.has(idx)) return false
            const current = readSelection().targets
            if (!current.includes(idx)) {
                if (current.length >= maxTargets) {
                    if (maxTargets === 1) setSelection({ selectedTargets: [idx] })
                } else {
                    setSelection({ selectedTargets: [...current, idx] })
                }
            }
            return readSelection().targets.includes(idx)
        }

        /** 无目标牌与群体锦囊的投放区：贴在自家手牌上方，省得非要精确拖到自己头像上 */
        const ensureZone = (label: string) => {
            const hand = scope.querySelector('.hand-area')
            const zone = document.createElement('div')
            zone.className = `card-drop-zone${mode === 'aoe' ? ' aoe' : ''}`
            zone.textContent = label
            document.body.appendChild(zone)
            if (hand) {
                const hr = hand.getBoundingClientRect()
                zone.style.left = `${hr.left + hr.width / 2}px`
                zone.style.top = `${hr.top - 104}px`
            }
            state.zone = zone
        }

        const activate = (x: number, y: number) => {
            state.active = true
            dragMoved.current = true
            dragActiveRef.current = true
            tooltipLeave()
            setDragVisual({ cardId: card.id, allowed })
            // 出牌时目标只来自扫选，先清掉点选残留；弃牌阶段不能动已有的多选
            if (mode !== 'discard') {
                setSelection({ selectedCardIds: [card.id], selectedTargets: [] })
            }

            const ghost = source.cloneNode(true) as HTMLDivElement
            ghost.classList.add('card-drag-ghost')
            ghost.classList.remove('selected', 'dimmed', 'hover', 'dragging-source')
            // 克隆件离开了手牌容器，尺寸相关的 CSS 变量（--card-h）与宽度都会丢，
            // 不补回来的话幽灵牌会按默认 108px 渲染，比例和字都被压扁
            const ghostRect = source.getBoundingClientRect()
            ghost.style.width = `${ghostRect.width}px`
            ghost.style.height = `${ghostRect.height}px`
            ghost.style.flex = 'none'
            ghost.style.setProperty('--card-h', `${ghostRect.height}px`)
            document.body.appendChild(ghost)
            state.ghost = ghost
            placeGhost(x, y, 0, null)

            const overlay = document.createElementNS(DRAG_SVG_NS, 'svg')
            overlay.classList.add('card-drag-lines')
            const cursorPath = document.createElementNS(DRAG_SVG_NS, 'path')
            cursorPath.classList.add('card-drag-line', 'cursor')
            cursorPath.style.stroke = toneColor
            overlay.appendChild(cursorPath)
            document.body.appendChild(overlay)
            state.overlay = overlay
            state.cursorPath = cursorPath
            drawCursor(x, y)

            if (mode === 'discard') {
                document.body.classList.add('discard-drag')
            } else if (mode === 'aoe') {
                ensureZone('松手出牌 · 群体锦囊')
            } else if (info && info.targets.length === 0) {
                ensureZone('松手使用')
            }

            document.body.classList.add('card-dragging')
        }

        const processPoint = (x: number, y: number) => {
            if (!state.active) {
                if (Math.hypot(x - state.startX, y - state.startY) < 8) return
                activate(x, y)
            }
            // 先读布局再写样式，避免每次移动都触发强制同步布局
            const el = document.elementFromPoint(x, y)
            const overHand = !!el?.closest('.hand-area')
            const overZone = dragHitRect(state.zone, x, y)
            const chip = scope.querySelector<HTMLElement>('.table-chip-discard')
            const overDiscard = mode === 'discard' && dragHitRect(chip, x, y)
            const panel = el?.closest<HTMLElement>('.general-panel')
            const idx = panel ? Number(panel.dataset.generalIndex) : NaN
            const valid = mode !== 'discard' && Number.isInteger(idx) && allowedSet.has(idx)
            const snap = valid ? dragCenterOf(panel!) : null

            state.overHand = overHand
            state.overZone = overZone
            state.overDiscard = overDiscard
            const prevHover = state.hoverIdx
            state.hoverIdx = valid ? idx : null
            // 单目标牌扫到不在合法目标里的武将（范围外/不可选）就撤掉已扫目标：
            // 否则从手牌拖向够不到的敌人时，牌会按途中扫过的唯一合法目标（常是队友）结算。
            if (mode !== 'discard' && maxTargets <= 1 && panel && !valid
                && readSelection().targets.length > 0) {
                setSelection({ selectedTargets: [] })
                rebuildMarks()
            }

            // 跟手：横向速度决定倾斜角，停手 160ms 回正
            const now = performance.now()
            const dt = Math.max(8, now - lastT)
            const tilt = Math.max(-11, Math.min(11, ((x - lastX) / dt) * 2.2))
            lastX = x
            lastT = now
            placeGhost(x, y, tilt, snap)
            drawCursor(x, y)
            if (tiltTimer) window.clearTimeout(tiltTimer)
            tiltTimer = window.setTimeout(() => {
                tiltTimer = 0
                placeGhost(state.ghostX, state.ghostY, 0, null)
            }, 160)

            // 扫到新的合法目标：一声轻响 + 光带锁定
            if (valid && prevHover !== idx) sfx('tick')

            if (overHand) {
                if (readSelection().targets.length > 0) setSelection({ selectedTargets: [] })
                rebuildMarks()
                return
            }
            // 扫过即选中：多目标牌可以连续扫，单目标牌自动替换
            if (valid && selectTarget(idx)) rebuildMarks()
        }

        const cancelPending = () => {
            if (rafId) cancelAnimationFrame(rafId)
            rafId = 0
            pendingX = null
            pendingY = null
            if (tiltTimer) window.clearTimeout(tiltTimer)
            tiltTimer = 0
        }

        // 每帧最多做一次命中检测，高回报率鼠标也不会堆积
        const flushMove = () => {
            rafId = 0
            if (pendingX === null || pendingY === null) return
            const x = pendingX
            const y = pendingY
            pendingX = null
            pendingY = null
            if (!dragState.current) return
            processPoint(x, y)
        }

        const onMove = (ev: PointerEvent) => {
            ev.preventDefault()
            pendingX = ev.clientX
            pendingY = ev.clientY
            if (!rafId) rafId = requestAnimationFrame(flushMove)
        }

        const stop = () => {
            cancelPending()
            window.removeEventListener('pointermove', onMove)
            window.removeEventListener('pointerup', onUp)
            window.removeEventListener('pointercancel', onCancel)
            window.removeEventListener('contextmenu', onContextMenu)
            window.removeEventListener('keydown', onKeyDown)
        }

        const teardown = () => {
            cancelPending()
            setDragVisual(null)
            document.body.classList.remove('card-dragging', 'discard-drag')
            state.ghost?.remove()
            state.overlay?.remove()
            state.zone?.remove()
            state.ghost = null
            state.overlay = null
            state.cursorPath = null
            state.zone = null
            state.marks.clear()
            state.points.clear()
            state.active = false
            dragActiveRef.current = false
            dragState.current = null
        }

        // finish 里要把幽灵牌从 teardown 手里摘出来，才好做飞行动画
        let detachedGhost: HTMLDivElement | null = null
        let fromX = 0
        let fromY = 0
        let fromTilt = 0

        /** 幽灵牌收尾：成功时飞向目标缩小淡出，取消时弹回手牌位 */
        const flyGhost = (to: DragPoint | null, endOpacity: number) => {
            const ghost = detachedGhost
            if (!ghost) return
            if (!to) {
                ghost.remove()
                return
            }
            const from = `translate3d(${fromX}px, ${fromY}px, 0) translate(-50%, -54%) rotate(${fromTilt}deg) scale(1.06)`
            const dest = `translate3d(${to.x}px, ${to.y}px, 0) translate(-50%, -54%) rotate(0deg) scale(${endOpacity <= 0.5 ? 0.6 : 0.86})`
            void play(ghost, [{ transform: from, opacity: 1 }, { transform: dest, opacity: endOpacity }],
                { ms: 250, ease: EASE.out, fill: 'forwards' }).then(() => ghost.remove())
        }

        const finish = (ev: PointerEvent | null, cancelled: boolean) => {
            // 松手前把最后一帧的位置补处理掉，避免丢目标或漏判手牌区
            if (!cancelled && ev) processPoint(ev.clientX, ev.clientY)
            cancelPending()
            const wasActive = state.active
            const hoverIdx = state.hoverIdx
            const droppedOnHand = state.overHand
            const droppedOnZone = state.overZone
            const droppedOnDiscard = state.overDiscard
            const targets = readSelection().targets
            // 松手位置的武将：够不到 / 不在本张牌合法目标里，就不能沿用之前扫过的目标
            const dropEl = ev ? document.elementFromPoint(ev.clientX, ev.clientY) : null
            const dropPanel = dropEl?.closest<HTMLElement>('.general-panel')
            const dropIdx = dropPanel ? Number(dropPanel.dataset.generalIndex) : NaN
            const droppedOnIllegalGeneral = mode !== 'discard'
                && Number.isInteger(dropIdx) && !allowedSet.has(dropIdx)
            const firstPoint = targets.length > 0
                ? state.points.get(targets[targets.length - 1]) ?? null
                : hoverIdx !== null ? state.points.get(hoverIdx) ?? null : null
            const zonePoint = state.zone ? dragCenterOf(state.zone) : null
            const discardPoint = mode === 'discard'
                ? dragCenterOf(scope.querySelector<HTMLElement>('.table-chip-discard') ?? document.body)
                : null

            detachedGhost = state.ghost
            state.ghost = null
            fromX = state.ghostX
            fromY = state.ghostY
            fromTilt = state.tilt
            stop()
            teardown()
            if (!wasActive) {
                detachedGhost?.remove()
                return
            }
            // 拖拽结束后浏览器仍会补发一次 click，交给 handleCardClick 吞掉
            setTimeout(() => { dragMoved.current = false }, 0)

            if (cancelled || droppedOnHand) {
                // 弃牌阶段的取消不能连带清掉已勾选的其他牌
                if (mode !== 'discard') clearSelection()
                flyGhost(state.origin, 0.8)
                return
            }
            // 拖到攻击范围外 / 不合法的武将身上松手：当作取消，不能把牌打给
            // 拖动途中扫过的唯一合法目标（常见是队友）。否则想杀够不到的敌人会误伤队友。
            if (droppedOnIllegalGeneral) {
                clearSelection()
                flyGhost(state.origin, 0.8)
                return
            }
            if (mode === 'discard') {
                if (droppedOnDiscard) {
                    flyDiscardedCards([card.id])
                    emit.discard({ cardIds: [card.id] })
                    clearSelection()
                    flyGhost(discardPoint, 0.4)
                } else {
                    clearSelection()
                    flyGhost(state.origin, 0.8)
                }
                return
            }
            if (mode === 'aoe') {
                // 群体锦囊不收目标，只确认「要打出去」；方向沿用操作条上的选择
                if (droppedOnZone || hoverIdx !== null) {
                    captureHandFlight(card.id)
                    emit.useCard({
                        cardId: card.id,
                        targetIndices: [],
                        extra: { direction: isPair || isDdz || rogueMode ? 'counterclockwise' : aoeDirectionRef.current },
                    })
                    clearSelection()
                    flyGhost(zonePoint ?? firstPoint, 0.4)
                } else {
                    flyGhost(state.origin, 0.8)
                }
                return
            }
            if (info && info.targets.length === 0) {
                // 无目标牌：拖到投放区或自己头像即使用
                if (droppedOnZone || hoverIdx === activeGeneralIndex) {
                    captureHandFlight(card.id)
                    emit.useCard({ cardId: card.id, targetIndices: [] })
                    clearSelection()
                    flyGhost(zonePoint ?? firstPoint, 0.4)
                } else {
                    flyGhost(state.origin, 0.8)
                }
                return
            }
            if (targets.length === 0) {
                // 没扫到合法目标：保留选牌，回到“点目标 + 出牌”流程
                flyGhost(state.origin, 0.8)
                return
            }
            captureHandFlight(card.id)
            emit.useCard({ cardId: card.id, targetIndices: targets })
            clearSelection()
            flyGhost(firstPoint, 0.4)
        }

        const cancelDrag = () => finish(null, true)
        const onUp = (ev: PointerEvent) => finish(ev, ev.button !== 0)
        const onCancel = () => finish(null, true)
        const onContextMenu = (ev: MouseEvent) => {
            ev.preventDefault()
            cancelDrag()
        }
        const onKeyDown = (ev: KeyboardEvent) => {
            if (ev.key !== 'Escape') return
            ev.preventDefault()
            cancelDrag()
        }

        window.addEventListener('pointermove', onMove)
        window.addEventListener('pointerup', onUp)
        window.addEventListener('pointercancel', onCancel)
        window.addEventListener('contextmenu', onContextMenu)
        window.addEventListener('keydown', onKeyDown)
        state.cleanup = stop
        dragState.current = state
    }

    useEffect(() => () => {
        dragState.current?.cleanup()
        dragState.current?.ghost?.remove()
        dragState.current?.overlay?.remove()
        dragState.current?.zone?.remove()
        dragActiveRef.current = false
        document.body.classList.remove('card-dragging', 'discard-drag')
    }, [])

    // 出牌阶段手上还有能主动使用的牌时，结束出牌先二次确认，避免误点直接跳过。
    // 可用性统一问引擎，不再在界面里维护第二份「哪些牌能打」的规则表。
    function hasUsableCardInAction(): boolean {
        if (!isActionPhase) return false
        const state = getLocalState()
        const engineActive = state?.generals[state.activeGeneralIndex]
        if (!state || !engineActive) return false
        return usableCardIds(state, engineActive.playerId).length > 0
    }

    function handleEndTurn() {
        if (hasUsableCardInAction()
            && !window.confirm('手上还有可以使用的牌，确定结束出牌吗？')) return
        emit.endTurn()
    }

    function handleDiscard() {
        if (selectedCardIds.length === 0) return
        flyDiscardedCards(selectedCardIds)
        emit.discard({ cardIds: selectedCardIds })
        clearSelection()
    }

    function handleRespond(cardId?: string, extra?: Record<string, unknown>) {
        if (cardId) captureHandFlight(cardId)
        emit.respond({ cardId, ...extra })
        clearSelection()
    }

    // 翦灭：双方各选颜色是发动后必做的选择，不是“是否发动”，且不能把对方的选择写进提示
    const jianmiePromptOwner = (() => {
        const ctx = pendingCtx(pendingResponse)
        if (!ctx || (ctx.skillId !== 'zhangchunhua_jianmie' && ctx.skillId !== 'zhangchunhua_jianmie_opp')) return null
        const idx = ctx.skillId === 'zhangchunhua_jianmie'
            ? pendingResponse!.targetGeneralIndex
            : (ctx.zhangchunhua_jianmie_ownerIndex as number)
        const owner = generals[idx]
        return GENERAL_NAMES[owner?.generalId ?? ''] ?? '界张春华'
    })()

    // 需要玩家从若干选项里挑一个的询问（翦灭选色等）：选项不跟随视角，切视角也要能点
    const pendingOptions = pendingCtx(pendingResponse).options as { action: string; label: string }[] | undefined
    const hasPendingOptions = !!pendingOptions?.length

    return (
        <>
        <div className={isPair ? 'game-page layout-pair' : 'game-page'}>
          <div className={`game-main${mineOnTop ? ' pair-mine-top' : ''}`}>
            {/* 塔防单层战斗的顶部信息条：只读单局会话的战场快照，不复制一份塔防界面 */}
            {(() => {
                if (!isTdBattleActive()) return null
                const info = tdBattleBarInfo(getTdSession())
                if (!info) return null
                return (
                    <div className="td-battle-bar">
                        <b className="td-battle-tag">塔防</b>
                        <span title="难度 0–5，累积生效">难度 {info.difficulty}</span>
                        <span title="帅旗耐久归零则整场失败">帅旗 {info.flagHp}/{info.flagMax}</span>
                        <span title={`共 ${info.ringTotal} 环`}>第 {info.ring}/{info.ringTotal} 环</span>
                        <span title="本环第几轮">第 {info.round} 轮</span>
                        {info.floor && info.floorLabel && (
                            <span title="S：本层敌方上行值之和；C：本层我方牵制值之和（只按武将推导）；S < C 表示已成牵制">
                                {info.floorLabel} S {info.s} / C {info.c}{info.contained ? ' · 牵制' : ''}
                            </span>
                        )}
                        <span title="本轮部署剩余费用（含结转）">费用 {info.fee}</span>
                    </div>
                )
            })()}
            {/* 牌堆 / 弃牌堆 / 记牌：牌桌右上角小框（不再显示身份与阶段，它会压住上方武将的装备区） */}
            <div className="table-chips">
                <div className="table-chip table-chip-deck">牌堆<b>{gameState.deckCount}</b></div>
                <div className="table-chip click" role="button" tabIndex={0}
                    title="查看公开信息下的剩余关键牌"
                    onClick={openPoolStats}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') openPoolStats() }}>
                    记牌
                </div>
                <div className="table-chip click table-chip-discard" role="button" tabIndex={0}
                    title="点击查看弃牌堆"
                    onClick={() => setShowDiscard(true)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setShowDiscard(true) }}>
                    弃牌<b>{discardPile.length}</b>
                </div>
            </div>
            {/* 对手武将区 */}
            <div className="generals-row opp-row">
                {oppGenerals.map((g) => {
                    const idx = generals.indexOf(g)
                    const isYiji = myPendingResponse && pendingResponse?.type === ResponseType.SKILL_YIJI_DISTRIBUTE
                    const isLeijiPick = myPendingResponse && pendingResponse?.type === ResponseType.SKILL_LEIJI_TARGET
                    const isSingleSelectSkill = isYiji || isLeijiPick
                        || activeSkillId === 'liubei_rende' || activeSkillId === 'liubei_jie_rende'
                    return (
                        <GeneralPanel
                            key={g.generalId} general={g} index={idx}
                            isActive={idx === activeGeneralIndex}
                            isTarget={selectedTargets.includes(idx)}
                            isDragAllowed={!!dragVisual?.allowed.includes(idx)}
                            showSeatRole={!isPair && !rogueMode}
                            fx={fx ? (fx.target === idx ? fx.kind : (fx.from === idx ? 'cast' : null)) : null}
                            onSelect={isSingleSelectSkill
                                ? (i) => { if (handlePendingTargetPick(i)) return; if (canTargetWithSelectedCard(i)) setSelection({ selectedTargets: [i] }) }
                                : (i) => { if (handlePendingTargetPick(i)) return; toggleTarget(i) }
                            }
                            onTooltipEnter={(e) => { const c = generalTooltipById(g.generalId, g.acquiredSkills, g); if (c) tooltipEnter(e, c) }}
                            onEquipTooltip={(e, card) => tooltipEnter(e, equipTooltipContent(card))}
                            onTooltipMove={tooltipMove}
                            onTooltipLeave={tooltipLeave}
                        />
                    )
                })}
            </div>

            {/* 中央区域 */}
            <div className="game-center ask-overlay">

                {/* 让先选择（仅冷色方、仅第1大回合前） */}
                {!isPair && !rogueMode && roundState?.waitingForYield && myFaction === Faction.COOL && (
                    <div className="action-unit-choice">
                        <div className="action-choice-label" style={{ color: '#ffd700' }}>
                            请选择：先手 或 让先
                        </div>
                        <button className="btn btn-secondary" onClick={() => emit.yieldChoice({ yield: false })}>
                            先手（我方先行动）
                        </button>
                        <button className="btn btn-primary" onClick={() => emit.yieldChoice({ yield: true })}>
                            让先（对方先行动）
                        </button>
                    </div>
                )}
                {!isPair && !rogueMode && roundState?.waitingForYield && myFaction === Faction.WARM && (
                    <div className="action-unit-choice">
                        <div className="action-choice-label">等待冷色方选择先手/让先...</div>
                    </div>
                )}

                {needChooseUnit && (() => {
                    const step = roundState?.currentActionStep ?? 0
                    const isFlankOrderOnly = step === 4 || step === 5
                    // 第1大回合先手方只能选主帅
                    const isFirstMover = roundState?.firstMover === myFaction
                    const isRound1 = roundState?.roundNumber === 1
                    const canChooseFlanks = !(isRound1 && isFirstMover) || isFlankOrderOnly
                    // 只有存活且本大回合尚未行动的单元才会真正开始回合；
                    // 按此过滤，避免点到已阵亡/已行动的武将后没有任何反应
                    const commanderReady = generals.some(
                        (g) => g.faction === myFaction && g.seatRole === SeatRole.COMMANDER && g.alive && !g.hasActed)
                    const myFlanks = generals
                        .map((g, i) => ({ g, i }))
                        .filter(({ g }) => g.faction === myFaction && g.seatRole !== SeatRole.COMMANDER && g.alive && !g.hasActed)
                    const canPickCommander = !isFlankOrderOnly && commanderReady
                    const canPickFlanks = canChooseFlanks && myFlanks.length > 0
                    return (
                        <div className="action-unit-choice">
                            <div className="action-choice-label">
                                第 {roundState?.roundNumber} 大回合 · {isFlankOrderOnly ? '选择边锋行动顺序' : '选择行动单元'}
                                {isRound1 && isFirstMover && !isFlankOrderOnly && <span style={{ color: '#ff6b6b', fontSize: '12px', marginLeft: '8px' }}>（先手方第1回合只能选主帅）</span>}
                            </div>
                            {canPickCommander && (
                                <button className="btn btn-primary" onClick={() => emit.chooseActionUnit({ unit: ActionUnitType.COMMANDER })}>主帅先动</button>
                            )}
                            {canPickFlanks && (
                                myFlanks.length === 1 ? (
                                    <button className="btn btn-secondary" onClick={() => emit.chooseActionUnit({ unit: ActionUnitType.FLANKS })}>边锋先动</button>
                                ) : (
                                    <>
                                        {!isFlankOrderOnly && <div className="action-choice-sub">边锋先动（选先手）：</div>}
                                        {myFlanks.map(({ g, i }) => (
                                            <button key={i} className="btn btn-secondary"
                                                onClick={() => {
                                                    const order = [i, ...myFlanks.filter(f => f.i !== i).map(f => f.i)]
                                                    emit.chooseActionUnit({ unit: ActionUnitType.FLANKS, flankOrder: order })
                                                }}>
                                                {GENERAL_NAMES[g.generalId] ?? g.generalId} 先动
                                            </button>
                                        ))}
                                    </>
                                )
                            )}
                            {!canPickCommander && !canPickFlanks && (
                                // 没有可选单元时也必须给一个能推进的按钮：缺人的那一侧交给引擎改选另一单元
                                <button className="btn btn-secondary"
                                    onClick={() => emit.chooseActionUnit({
                                        unit: commanderReady ? ActionUnitType.COMMANDER : ActionUnitType.FLANKS,
                                    })}>
                                    继续
                                </button>
                            )}
                        </div>
                    )
                })()}

                {/* ── 无懈可击面板 ── */}
                {gameState.negateWindow && (() => {
                    const nw = gameState.negateWindow!
                    const trickName = cardNameOf(nw.trickCardName)
                    // 找出己方有无懈可击的武将（看破黑牌 / 龙魂♠ 可转化）
                    const hasSkillOf = (g: typeof generals[number], id: string) =>
                        (getGeneralById(g.generalId)?.skills.some(s => s.id === id) ?? false)
                            || (g.acquiredSkills?.includes(id) ?? false)
                    const convertCardsOf = (g: typeof generals[number]) => {
                        const cards = g.hand ?? []
                        const out: { card: typeof cards[number]; label: string }[] = []
                        for (const c of cards) {
                            if (c.name === TrickCardName.NEGATE) continue
                            if (hasSkillOf(g, 'wolong_kanpo') && (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)) {
                                out.push({ card: c, label: '看破' })
                            } else if (hasSkillOf(g, 'zhaoyun_shen_longhun') && c.suit === CardSuit.SPADE) {
                                out.push({ card: c, label: '龙魂' })
                            }
                        }
                        return out
                    }
                    // 穷途（闪张郃）：群势力、本回合未发动时可不打实体牌，视为使用【无懈可击】
                    const canQiongtu = (g: typeof generals[number]) =>
                        g.kingdom === 'qun' && !g.qiongtuUsed
                        && (getGeneralById(g.generalId)?.skills.some(s => s.id === 'zhanghe_shan_qiongtu') ?? false)
                    // 承启（族钟繇）：至少两张手牌、字数之和能凑到【无懈可击】的 4 字
                    const canChengqi = (g: typeof generals[number]) =>
                        hasSkillOf(g, 'zhongyao_zu_chengqi') && (g.hand ?? []).length >= 2
                        && (g.hand ?? [])
                            .map(c => cardNameLength(c))
                            .sort((a, b) => b - a)
                            .slice(0, 2)
                            .reduce((sum, n) => sum + n, 0) >= 4
                    // 盟谟（SP鲁肃）：把手牌弃至与一名其他角色等量，视为【无懈可击】并与其换区。
                    // 目标是「手牌数不多于你」的其他存活角色，所以这里要连目标一起给出来。
                    const mengmoPartners = (g: typeof generals[number], idx: number) => {
                        if (!hasSkillOf(g, 'lusu_sp_mengmo')) return [] as number[]
                        const myHand = (g.hand ?? []).length
                        if (myHand === 0) return [] as number[]
                        return generals
                            .map((o, j) => (o.alive && j !== idx && (o.hand ?? []).length <= myHand ? j : -1))
                            .filter(j => j >= 0)
                    }
                    const myNegateGenerals = generals
                        .map((g, idx) => ({ g, idx }))
                        .filter(({ g, idx }) =>
                            g.faction === myFaction &&
                            g.alive &&
                            // 侻失（彭羕）：你不能使用【无懈可击】
                            !hasSkillOf(g, 'pengyang_tuishi') &&
                            ((g.hand ?? []).some(c => c.name === TrickCardName.NEGATE)
                                || convertCardsOf(g).length > 0 || canQiongtu(g) || canChengqi(g)
                                || mengmoPartners(g, idx).length > 0
                                || (hasSkillOf(g, 'caoren_mou_jushou')
                                    && Object.values(g.equip ?? {}).some(Boolean)))
                        )

                    return (
                        <div className={`negate-window-panel ${nw.isCurrentlyNegated ? 'negate-critical' : ''}`}>
                            <div className="negate-header">
                                {nw.isCurrentlyNegated
                                    ? `🛡 【${trickName}】→ ${nw.trickTargetName}（已被无懈）`
                                    : `⚡ 【${trickName}】→ ${nw.trickTargetName}`
                                }
                            </div>
                            {nw.isCurrentlyNegated && myNegateGenerals.length > 0 && (
                                <div className="negate-alert">
                                    {negateAlertText(
                                        nw,
                                        generals.map(g => ({
                                            generalId: g.generalId,
                                            faction: g.faction,
                                            name: GENERAL_NAMES[g.generalId] ?? g.generalId,
                                        })),
                                        myFaction,
                                    )}
                                </div>
                            )}
                            <div className="negate-sub">
                                {nw.isCurrentlyNegated ? '是否反制无懈？' : '是否使用无懈可击？'}
                            </div>
                            {!nw.anyoneHasNegate && (
                                <div className="negate-countdown">无人持有无懈可击，3秒后自动结算...</div>
                            )}
                            {myNegateGenerals.length > 0 && (
                                <div className="negate-actions">
                                    {myNegateGenerals.map(({ g, idx }) => {
                                        const name = GENERAL_NAMES[g.generalId] ?? g.generalId
                                        const negateCards = [
                                            ...(g.hand ?? []).filter(c => c.name === TrickCardName.NEGATE)
                                                .map(card => ({ card, label: '无懈' })),
                                            ...convertCardsOf(g),
                                        ]
                                        // 承启：代价牌由玩家自己选（至少两张、字数和 ≥ 4），确认后才发出响应
                                        const chengqiPickedIds = negateChengqiPick?.idx === idx
                                            ? (g.hand ?? [])
                                                .filter(c => negateChengqiPick.ids.includes(c.id))
                                                .map(c => c.id)
                                            : []
                                        const chengqiSum = (g.hand ?? [])
                                            .filter(c => chengqiPickedIds.includes(c.id))
                                            .reduce((sum, c) => sum + cardNameLength(c), 0)
                                        const chengqiButton = canChengqi(g) ? (
                                            negateChengqiPick?.idx === idx ? (
                                                <div key={`${idx}-chengqi-pick`} className="negate-chengqi-pick">
                                                    <div className="negate-chengqi-hint">
                                                        选至少两张手牌当【无懈可击】（字数和需 ≥ 4）
                                                    </div>
                                                    <div className="negate-chengqi-cards">
                                                        {(g.hand ?? []).map(c => {
                                                            const picked = chengqiPickedIds.includes(c.id)
                                                            return (
                                                                <button key={c.id}
                                                                    className={`btn btn-skill ${picked ? 'selected' : ''}`}
                                                                    onClick={() => setNegateChengqiPick({
                                                                        idx,
                                                                        ids: picked
                                                                            ? negateChengqiPick.ids.filter(id => id !== c.id)
                                                                            : [...negateChengqiPick.ids, c.id],
                                                                    })}>
                                                                    {suitSymbol(c.suit)}{valueName(c.value)}{cardNameOf(c.name)}
                                                                </button>
                                                            )
                                                        })}
                                                    </div>
                                                    <div className="negate-chengqi-hint">
                                                        已选 {chengqiPickedIds.length} 张，字数和 {chengqiSum}
                                                        {chengqiSum === 4 ? '（等于 4，可触发承启摸牌）' : '（需 ≥ 4）'}
                                                    </div>
                                                    <button className="btn btn-primary"
                                                        disabled={chengqiPickedIds.length < 2 || chengqiSum < 4}
                                                        onClick={() => {
                                                            emit.negateRespond({
                                                                generalIndex: idx,
                                                                skillId: 'zhongyao_zu_chengqi',
                                                                cardIds: chengqiPickedIds,
                                                            })
                                                            setNegateChengqiPick(null)
                                                        }}>
                                                        确认承启
                                                    </button>
                                                    <button className="btn btn-secondary"
                                                        onClick={() => setNegateChengqiPick(null)}>取消</button>
                                                </div>
                                            ) : (
                                                <button key={`${idx}-chengqi`} className="btn btn-skill"
                                                    onClick={() => setNegateChengqiPick({ idx, ids: [] })}>
                                                    {name} - 承启（选牌当无懈）
                                                </button>
                                            )
                                        ) : null
                                        const jushouEquips = hasSkillOf(g, 'caoren_mou_jushou')
                                            ? Object.values(g.equip ?? {}).filter(Boolean) as Card[]
                                            : []
                                        const jushouButtons = jushouEquips.map(card => (
                                            <button key={`${idx}-jushou-${card.id}`} className="btn btn-skill"
                                                onClick={() => emit.negateRespond({
                                                    generalIndex: idx,
                                                    skillId: 'caoren_mou_jushou',
                                                    cardId: card.id,
                                                })}>
                                                {name} - 据守（{cardNameOf(card.name)}当无懈）
                                            </button>
                                        ))
                                        const qiongtuButton = canQiongtu(g) ? (
                                            <button key={`${idx}-qiongtu`} className="btn btn-skill"
                                                onClick={() => emit.negateRespond({
                                                    generalIndex: idx,
                                                    skillId: 'zhanghe_shan_qiongtu',
                                                })}>
                                                {name} - 穷途（视为无懈并摸一张）
                                            </button>
                                        ) : null
                                        const mengmoButtons = mengmoPartners(g, idx).map(partnerIdx => {
                                            const partner = generals[partnerIdx]
                                            const partnerName = GENERAL_NAMES[partner.generalId] ?? partner.generalId
                                            return (
                                                <button key={`${idx}-mengmo-${partnerIdx}`} className="btn btn-skill"
                                                    onClick={() => emit.negateRespond({
                                                        generalIndex: idx,
                                                        skillId: 'lusu_sp_mengmo',
                                                        targetIndex: partnerIdx,
                                                    })}>
                                                    {name} - 盟谟（与{partnerName}换手牌与装备）
                                                </button>
                                            )
                                        })
                                        if (negateCards.length === 1) {
                                            return [
                                                qiongtuButton,
                                                chengqiButton,
                                                ...mengmoButtons,
                                                ...jushouButtons,
                                                <button key={idx} className="btn btn-skill"
                                                    onClick={() => emit.negateRespond({
                                                        cardId: negateCards[0].card.id,
                                                        generalIndex: idx,
                                                    })}>
                                                    {name} - 使用无懈可击
                                                </button>,
                                            ]
                                        }
                                        // 多张无懈可击：显示每张牌
                                        return [
                                            qiongtuButton,
                                            chengqiButton,
                                            ...mengmoButtons,
                                            ...jushouButtons,
                                            ...negateCards.map(({ card, label }) => (
                                                <button key={card.id} className="btn btn-skill"
                                                    onClick={() => emit.negateRespond({
                                                        cardId: card.id,
                                                        generalIndex: idx,
                                                    })}>
                                                    {name} - {suitSymbol(card.suit)}{valueName(card.value)}{label === '无懈' ? '无懈' : `无懈（${label}）`}
                                                </button>
                                            )),
                                        ]
                                    })}
                                    <button className="btn btn-secondary"
                                        onClick={() => emit.negateRespond({ generalIndex: myNegateGenerals[0].idx })}>
                                        全部放弃
                                    </button>
                                </div>
                            )}
                            {myNegateGenerals.length === 0 && nw.anyoneHasNegate && (
                                <div className="negate-countdown">等待对方决定...</div>
                            )}
                        </div>
                    )
                })()}

                {pendingResponse && (() => {
                    const who = generals[pendingResponse.targetGeneralIndex]
                    const isMe = who?.faction === myFaction
                    const whoName = isMe ? '你' : (GENERAL_NAMES[who?.generalId ?? ''] ?? '对方')
                    const ctx = pendingCtx(pendingResponse)

                    const descMap: Record<string, string> = {
                        [ResponseType.PEACH_SAVE_ASK]: `⚠️ 濒死！等待${whoName}救援`,
                        [ResponseType.DODGE]: `等待${whoName}出【闪】`,
                        [ResponseType.ATTACK_DUEL]: `等待${whoName}出【杀】（决斗）`,
                        [ResponseType.JUDGE_INTERVENE]: `等待${whoName}修改判定牌（鬼才/缓释/鬼道）`,
                        [ResponseType.SKILL_ACTIVATE_CONFIRM]: jianmiePromptOwner
                            ? `【${jianmiePromptOwner}】发动技能【翦灭】`
                            : `${whoName}：是否发动【${ctx?.skillName ?? '技能'}】`,
                        [ResponseType.SKILL_FANJIAN_SUIT]: `等待${whoName}猜花色（反间）`,
                        [ResponseType.SKILL_GANGLIE_CHOICE]: `等待${whoName}选择（刚烈）`,
                        [ResponseType.SKILL_GANGLIE_TARGET]: `等待${whoName}选择刚烈的判定对象`,
                        [ResponseType.SKILL_FANJIAN_CHOICE]: `等待${whoName}选择（反间）`,
                        [ResponseType.SKILL_QIANXI_PICK]: `等待${whoName}弃牌并选择目标（潜袭）`,
                        [ResponseType.SKILL_DIANHU_TARGET]: `等待${whoName}选择点虎目标`,
                        [ResponseType.SKILL_QICE_PICK]: `等待${whoName}选择奇策锦囊`,
                        [ResponseType.SKILL_YIJI_DISTRIBUTE]: `等待${whoName}分配遗计牌`,
                        [ResponseType.SKILL_TIAOXIN_RESPONSE]: `等待${whoName}出杀（挑衅）`,
                        [ResponseType.SKILL_LUANWU_RESPONSE]: `等待${whoName}出杀或放弃（乱武）`,
                        [ResponseType.SKILL_LUANWU_PICK_TARGET]: `等待${whoName}选择杀的目标（乱武）`,
                        [ResponseType.SKILL_LUANWU_EXTRA_SLASH]: `${whoName}：乱武 — 视为使用一张无距离限制的【杀】`,
                        [ResponseType.HARVEST_PICK]: `等待${whoName}从五谷丰登中选牌`,
                        [ResponseType.AOE_DODGE]: `等待${whoName}出闪（万箭齐发）`,
                        [ResponseType.AOE_ATTACK]: `等待${whoName}出杀（南蛮入侵）`,
                        [ResponseType.EQUIP_DOUBLE_SWORDS_CHOICE]: `${whoName}：弃1手牌或让对方摸1牌（雌雄双股剑）`,
                        [ResponseType.EQUIP_KYLIN_BOW_CHOICE]: `${whoName}：选择弃目标哪匹马（麒麟弓）`,
                        [ResponseType.EQUIP_ICE_SWORD_PICK]: `${whoName}：选择弃目标的牌（寒冰剑）`,

                        [ResponseType.TRICK_TARGET_CARD_PICK]: `${whoName}：${pendingCtx(pendingResponse).trickType === 'xuanbei'
                            ? '选择令其当【杀】对你使用的牌（选备）'
                            : `${pendingCtx(pendingResponse).label ? `【${pendingCtx(pendingResponse).label}】` : ''}选择${pendingCtx(pendingResponse).trickType === 'dismantle' ? '弃' : '拿'}目标的哪张牌`}`,
                        [ResponseType.BORROW_SWORD_RESPONSE]: `${whoName}：出杀或交出武器（借刀杀人）`,
                        [ResponseType.SKILL_TUXI_CHOOSE]: `${whoName}：选择至多2名角色获取手牌（突袭）`,
                        [ResponseType.SKILL_SHENSU_TARGET]: `${whoName}：选择神速杀的目标`,
                        [ResponseType.SKILL_SHENSU_EQUIP]: `${whoName}：选择弃哪件装备（神速二）`,
                        [ResponseType.SKILL_FANKUI_PICK]: `${whoName}：选择获取伤害来源的一张牌（反馈）`,
                        [ResponseType.SKILL_GUANXING_ARRANGE]: `${whoName}：观星 — 排列牌堆顶/底`,
                        [ResponseType.SKILL_YINGHUN_CHOOSE]: `${whoName}：英魂 — 选一名角色和模式`,
                        [ResponseType.SKILL_TIANXIANG_CHOOSE]: `${whoName}：天香 — 选择转移伤害的目标`,
                        [ResponseType.SKILL_TIANXIANG_OPTION]: `${whoName}：天香 — 选择后续效果`,
                        [ResponseType.SKILL_KUANGGU_CHOICE]: `${whoName}：狂骨 — 回复体力或摸牌`,
                        [ResponseType.SKILL_QIMOU_HP]: `${whoName}：奇谋 — 选择失去的体力数`,
                        [ResponseType.SKILL_QIANLONG_JUE]: `${whoName}：潜龙 — 选择失去的“决”数`,
                        [ResponseType.SKILL_LIULI_REDIRECT]: `${whoName}：流离 — 选择杀的转移目标`,
                        [ResponseType.SKILL_YINGHUN_DISCARD]: `${whoName}：英魂 — 弃${pendingCtx(pendingResponse).discardCount ?? 1}张牌（手牌/装备）`,
                        [ResponseType.SKILL_LEIJI_TARGET]: `${whoName}：雷击 — 选择令哪名角色判定（可放弃）`,
                        [ResponseType.SKILL_ZHONGYONG_GIVE]: `${whoName}：忠勇 — 选择一名角色交出牌`,
                        [ResponseType.SKILL_ZHONGYONG_SLASH]: `${whoName}：忠勇 — 可选择一张【杀】指定目标`,
                        [ResponseType.SKILL_SHUOMENG_TARGET]: `${whoName}：说盟 — 选择拼点对象`,
                        [ResponseType.SKILL_SHUOMENG_CARD]: `${whoName}：说盟 — 选择拼点用的手牌`,
                        [ResponseType.SKILL_MIJI_GIVE]: `${whoName}：秘计 — 选择交牌对象与手牌`,
                        [ResponseType.SKILL_QIZHI_TARGET]: `${whoName}：奇制 — 选择弃置谁的一张牌`,
                        [ResponseType.SKILL_DUFENG_CHOICE]: `${whoName}：独锋 — 失去体力或废除装备栏`,
                        [ResponseType.SKILL_JINQU_DISCARD]: `${whoName}：进趋 — 选择弃置的手牌`,
                        [ResponseType.SKILL_CHOOSE_TARGET]: `${whoName}：选择技能目标`,
                        [ResponseType.SKILL_GIVE_CARDS]: `${whoName}：选择要交给对方的牌`,
                        [ResponseType.SKILL_PICK_CARD]: `${whoName}：选择一张牌`,
                        [ResponseType.LANDLORD_REWARD]: `${whoName}：${isPair ? '同阵营阵亡补偿' : '阵亡奖励'} — 摸两张牌或回复1点体力`,
                    }
                    const desc = descMap[pendingResponse.type] ?? `等待${whoName}响应`

                    return (
                        <div className={`pending-response-banner ${pendingResponse.type === ResponseType.PEACH_SAVE_ASK ? 'dying-alert' : ''}`}>
                            {desc}
                        </div>
                    )
                })()}

            </div>

            {/* 己方武将区 */}
            <div className="generals-row my-row">
                {myGenerals.map((g) => {
                    const idx = generals.indexOf(g)
                    const isViewing = idx === displayGeneralIdx
                    // 遗计/雷击等需要选目标的响应期间，点击己方武将也选为目标
                    const needTargetPick = myPendingResponse && (
                        pendingResponse?.type === ResponseType.SKILL_YIJI_DISTRIBUTE
                        || pendingResponse?.type === ResponseType.SKILL_LEIJI_TARGET
                        || pendingResponse?.type === ResponseType.SKILL_ZHONGYONG_GIVE
                        || pendingResponse?.type === ResponseType.SKILL_ZHONGYONG_SLASH
                    )
                    // 出牌阶段或技能发动前选目标时：己方武将也可被选为目标
                    const needMyTarget = (isActionPhase && isMyTurn) || activationTargetSelect
                    const peekNames = (g.hand ?? []).map((c) => cardNameOf(c.name))
                    return (
                        <div className="mine-unit" key={g.generalId}>
                            {peekNames.length > 0 && (
                                <div className="hand-peek" title={peekNames.join('、')}>
                                    {peekNames.slice(0, 4).map((n, ni) => <span key={ni}>{n}</span>)}
                                    {peekNames.length > 4 && <span className="more">…</span>}
                                </div>
                            )}
                            <GeneralPanel
                                key={g.generalId} general={g} index={idx}
                            isActive={idx === activeGeneralIndex}
                            isTarget={selectedTargets.includes(idx)}
                            isDragAllowed={!!dragVisual?.allowed.includes(idx)}
                            showSeatRole={!isPair && !rogueMode}
                            fx={fx ? (fx.target === idx ? fx.kind : (fx.from === idx ? 'cast' : null)) : null}
                            onSelect={(needTargetPick)
                                ? (i) => {
                                    if (handlePendingTargetPick(i)) return
                                    // 遗计：不能选自己（有"保留"按钮），且单选模式
                                    // 雷击：可选任意存活角色（含自己），单选模式
                                    if (pendingResponse!.type !== ResponseType.SKILL_LEIJI_TARGET
                                        && i === pendingResponse!.targetGeneralIndex) return
                                    setSelection({ selectedTargets: [i] })
                                }
                                : (i) => {
                                    if (needMyTarget) {
                                        // 已选牌、激活技能或技能询问前选目标时，点击己方武将 = 选为目标
                                        if (selectedCardIds.length > 0 || activeSkillId || activationTargetSelect) {
                                            if (!canTargetWithSelectedCard(i)) return
                                            // 仁德等单选技能：替换而非追加
                                            if (activeSkillId === 'liubei_rende' || activeSkillId === 'liubei_jie_rende') {
                                                setSelection({ selectedTargets: [i] })
                                            } else {
                                                toggleTarget(i)
                                            }
                                        } else {
                                            // 未选牌时，点击己方武将 = 切换查看手牌
                                            setViewingGeneralIdx(i === activeGeneralIndex ? null : i)
                                        }
                                    } else {
                                        setViewingGeneralIdx(i === viewingGeneralIdx ? null : i)
                                    }
                                }}
                            isViewing={isViewing}
                            onTooltipEnter={(e) => { const c = generalTooltipById(g.generalId, g.acquiredSkills, g); if (c) tooltipEnter(e, c) }}
                            onEquipTooltip={(e, card) => tooltipEnter(e, equipTooltipContent(card))}
                            onTooltipMove={tooltipMove}
                            onTooltipLeave={tooltipLeave}
                            />
                        </div>
                    )
                })}

            </div>

            {/* 底边带：视角武将 | 手牌 */}
            <div className="hand-area">
                <div className="view-card">
                    {displayGeneral ? (() => {
                        const roleLabel = isDdz
                            ? (displayGeneral.faction === Faction.WARM ? '地主' : '农民')
                            : isPair
                                ? (displayGeneral.faction === Faction.WARM ? '暖色方' : '冷色方')
                                : rogueMode
                                    ? (displayGeneral.faction === Faction.WARM ? '我方上阵' : '敌方')
                                    : (displayGeneral.seatRole === SeatRole.COMMANDER ? '主将' : '前锋')
                        const vName = GENERAL_NAMES[displayGeneral.generalId] ?? displayGeneral.generalId
                        const vImg = GENERAL_IMAGE[displayGeneral.generalId]
                        const isActing = displayGeneral === activeGeneral
                        return (
                            <>
                                <div className="view-label">当前视角</div>
                                <div className="view-main">
                                    <div className={`view-face ${isActing ? 'acting' : ''}`}>
                                        {vImg
                                            ? <img src={vImg} alt={vName} onError={(e) => { e.currentTarget.style.display = 'none' }} />
                                            : <span>{vName[0]}</span>}
                                    </div>
                                    <div className="view-info">
                                        <div className="view-name">{vName}</div>
                                        <div className="view-sub">{roleLabel}{isActing ? ' · 行动中' : ''}</div>
                                        <div className="view-stats">体力 <b>{displayGeneral.hp}/{displayGeneral.maxHp}</b>
                                            {(displayGeneral.armorPoints ?? 0) > 0 && <> · 护甲 <b>{displayGeneral.armorPoints}</b></>}
                                        </div>
                                    </div>
                                </div>
                            </>
                        )
                    })() : <div className="view-label">当前视角</div>}

                    {/* 主动技能（视角武将下方） */}
                    {isActionPhase && isMyTurn && isViewingActive && !gameState.pendingResponse && !gameState.negateWindow && !activeSkillId && activeGeneral && (
                        <div className="view-skills">
                            {activeSkillDefs
                                .filter(skill => !skill.requireAcquired
                                    || (activeGeneral.acquiredSkills ?? []).includes(skill.id))
                                .map(skill => {
                                    const usedIds = skill.usedWith ? [skill.id, ...skill.usedWith] : [skill.id]
                                    const useCount = activeGeneral.skillsUsedThisTurn?.filter(id => usedIds.includes(id)).length ?? 0
                                    const maxUses = skill.id === 'dianwei_jie_qiangxi' ? 2
                                        : skill.id === 'wenyang_zhuifeng' ? 2
                                        : skill.id === 'zhuran_danshou' ? 4
                                            : skill.id === 'zhonghui_paiyi' ? 2
                                                : (skill.id === 'cenhun_jishe' || skill.id === 'xiahoushi_yanyu'
                                                    || skill.id === 'huanggai_kurou') ? 99 : 1
                                    // 技能“本回合/本轮失效/次数用完”统一走引擎判定（椎锋、峻攻、挟术、崩坏、镇胆、三陈…）
                                    const blockedReason = (() => {
                                        const st = getLocalState()
                                        if (!st) return undefined
                                        const eng = st.generals[activeGeneralIndex]
                                        if (!eng || !generalHasSkill(eng, skill.id)) return undefined
                                        return skillBlockedReason(eng, skill.id, {
                                            turnSerial: st.turnSerial,
                                            roundNumber: st.roundState?.roundNumber ?? 0,
                                            state: st,
                                            phaseKey: currentPhaseKey(st),
                                        })
                                    })()
                                    const usedThisTurn = skill.id === 'zhonghui_paiyi'
                                        ? (activeGeneral.paiyiUsesPhase ?? 0) >= (activeGeneral.paiyiLimitPhase ?? 1)
                                        : useCount >= maxUses
                                    const usedLimited = skill.id === 'doudizhu_qiangyi'
                                        // 强易按目标各限一次：所有其他角色都发过（或都没手牌）才变灰
                                        ? !gameState.generals.some(g => g.alive && g !== activeGeneral
                                            && (g.hand?.length ?? g.handCount ?? 0) > 0
                                            && !(activeGeneral.qiangyiUsedSeats ?? []).includes(gameState.generals.indexOf(g)))
                                        : activeGeneral.usedLimitedSkills?.includes(skill.id)
                                    const levelLocked = skill.jzLevel !== undefined
                                        && (activeGeneral.jiaozhaoUpgrade ?? 0) < skill.jzLevel
                                    const usedThisRound = skill.roundField !== undefined
                                        && activeGeneral[skill.roundField] !== undefined
                                        && activeGeneral[skill.roundField] === gameState.roundState?.roundNumber
                                    const noYinbingCards = skill.id === 'zumao_yinbing'
                                        && !(activeGeneral.hand ?? []).some(c => c.category !== CardCategory.BASIC)
                                        && !Object.values(activeGeneral.equip).some(c => !!c && c.category !== CardCategory.BASIC)
                                    const isDisabled = !!(usedThisTurn || usedLimited || levelLocked || usedThisRound || blockedReason || noYinbingCards)
                                    return (
                                        <button
                                            key={skill.id}
                                            className={`btn btn-skill ${isDisabled ? 'btn-disabled' : ''}`}
                                            disabled={isDisabled}
                                            onClick={() => {
                                                clearSelection()
                                                // 经典黄盖【苦肉】不选牌不选目标，点了直接结算，不进「激活中」确认模式
                                                if (skill.id === 'huanggai_kurou') {
                                                    emit.useSkill({ skillId: skill.id })
                                                    return
                                                }
                                                setActiveSkillId(skill.id)
                                            }}
                                            title={`${skill.desc}${isDisabled ? `（${usedLimited ? '限定技已使用'
                                                : blockedReason ?? (levelLocked ? `需“矫诏”修改至第${skill.jzLevel}层`
                                                    : usedThisRound ? (rogueMode ? '本回合已使用' : '本大回合已使用')
                                                        : usedThisTurn ? '本回合已使用'
                                                            : noYinbingCards ? '没有可置于武将牌上的非基本牌'
                                                                : '本回合已使用')}）` : ''}`}
                                        >
                                            {skill.name}{conversionTag(activeGeneral, skill.id)}{blockedReason ? '·失效' : (usedThisTurn || usedThisRound ? '·已用' : (useCount > 0 ? `·${useCount}/${maxUses}` : ''))}
                                        </button>
                                    )
                                })}
                            {activeGeneral.equip.weapon?.name === 'zhangba_spear' && (
                                <button
                                    className="btn btn-skill"
                                    onClick={() => {
                                        clearSelection()
                                        setActiveSkillId('equip_zhangba_spear')
                                    }}
                                    title="选2张手牌+1个目标，弃牌当杀使用"
                                >
                                    丈八蛇矛
                                </button>
                            )}
                        </div>
                    )}

                    {/* 响应期技能（视角武将下方）：赈赡这类只在“需要使用基本牌”时可发的技能 */}
                    {myPendingResponse && isViewingResponding && !gameState.negateWindow && displayGeneral && (() => {
                        const hasZhenshan = (getGeneralById(displayGeneral.generalId)?.skills
                            .some(s => s.id === 'quancong_zhenshan') ?? false)
                            || (displayGeneral.acquiredSkills ?? []).includes('quancong_zhenshan')
                        const needsBasic = pendingResponse?.type === ResponseType.DODGE
                            || pendingResponse?.type === ResponseType.AOE_DODGE
                            || pendingResponse?.type === ResponseType.ATTACK_DUEL
                            || pendingResponse?.type === ResponseType.AOE_ATTACK
                            || pendingResponse?.type === ResponseType.PEACH_SAVE_ASK
                        if (!hasZhenshan || !needsBasic) return null
                        const zsTarget = selectedTargets[0]
                        const zsReady = typeof zsTarget === 'number'
                        return (
                            <div className="view-skills">
                                <button className="btn btn-skill" disabled={!zsReady}
                                    title="与一名手牌数少于你的角色交换手牌，视为使用或打出所需的基本牌"
                                    onClick={() => handleRespond(undefined, { action: 'zhenshan', targetIndex: zsTarget })}>
                                    赈赡{zsReady ? '' : '（先点选一名手牌少于你的角色）'}
                                </button>
                            </div>
                        )
                    })()}
                </div>

                <div className="hand-main">
                    <div className="hand-tools">
                        <button className="btn btn-tool"
                            title="点一次整理一次：按类别 → 按花色 → 恢复原序（之后保持这个顺序，不会自动重排）"
                            onClick={arrangeHand}>
                            整理手牌{handSortMode === 'type' ? '·类别' : handSortMode === 'suit' ? '·花色' : ''}
                        </button>
                        {handCardMetrics.listMode && (
                            <button className="btn btn-tool"
                                title="手牌太多，牌面已压到只剩一条边：在清单视图与牌面视图之间切换（清单里点牌一样能出牌/弃牌）"
                                onClick={() => setHandForceCardRow(v => !v)}>
                                {handForceCardRow ? '清单视图' : '牌面视图'}
                            </button>
                        )}
                        {displayGeneral && (
                            <span className="hand-owner-label">
                                {GENERAL_NAMES[displayGeneral.generalId] ?? displayGeneral.generalId} 的手牌 · {(displayGeneral.hand ?? []).length} 张
                            </span>
                        )}
                    </div>
                <div className={`hand-cards ${handCardMetrics.edge ? 'show-edge' : ''} ${handCardMetrics.band ? 'show-band' : ''} ${useHandListView ? 'list-mode' : ''}`}
                    ref={handRef} style={handCardMetrics.style}>
                    {displayGeneral && isViewingMyGeneral ? (
                        <>
                            {useHandListView ? (
                                /* 手牌多到窄条信息列也放不下：紧凑清单兜底（不常驻，仅此时出现） */
                                <div className="hand-chip-grid">
                                    {sortedHandCards.map((card) => {
                                        const chipRed = card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
                                        const chipDisabled = !canSelectCards
                                            || (activeSkillId === 'chengong_mingce' && !isMingceCard(card))
                                        return (
                                            <button key={card.id} type="button"
                                                className={`hand-chip ${chipRed ? 'red' : 'black'} ${selectedCardIds.includes(card.id) ? 'selected' : ''} ${handCardDimmed(card) ? 'dimmed' : ''} ${(displayGeneral.revealedCards ?? []).some((rc) => rc.id === card.id) ? 'revealed' : ''}`}
                                                title={(displayGeneral.revealedCards ?? []).some((rc) => rc.id === card.id) ? '已明置：对所有角色可见' : undefined}
                                                disabled={chipDisabled}
                                                onClick={() => handleCardClick(card.id)}
                                                onMouseEnter={(e) => { const c = cardTooltipContent(card.name); if (c) tooltipEnter(e, c) }}
                                                onMouseMove={tooltipMove}
                                                onMouseLeave={tooltipLeave}>
                                                <b>{valueName(card.value)}{suitSymbol(card.suit)}</b>
                                                <span>{cardNameOf(card.name)}</span>
                                            </button>
                                        )
                                    })}
                                </div>
                            ) : (
                            (sortedHandCards).map((card) => (
                                <PlayingCard
                                    key={card.id} card={card}
                                    selected={selectedCardIds.includes(card.id)}
                                    dragging={dragVisual?.cardId === card.id}
                                    onClick={() => handleCardClick(card.id)}
                                    onPointerDown={(e) => startCardDrag(e, card)}
                                    dimmed={handCardDimmed(card)}
                                    revealed={(displayGeneral.revealedCards ?? []).some((rc) => rc.id === card.id)}
                                    onTooltipEnter={(e) => { const c = cardTooltipContent(card.name); if (c) tooltipEnter(e, c) }}
                                    onTooltipMove={tooltipMove}
                                    onTooltipLeave={tooltipLeave}
                                />
                            ))
                            )}
                            {/* 技能激活或特定响应时显示可选装备牌 */}
                            {(() => {
                                // 定义哪些主动技能可以用装备牌
                                const equipSkillFilter: Record<string, (card: Card) => boolean> = {
                                    'ganning_qixi': (c) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB,
                                    'diaochan_lijian': () => true,
                                    'xuhuang_duanliang': (c) => (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB),
                                    'xuhuang_jie_duanliang': (c) => (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB),
                                    'daqiao_guose': (c) => c.suit === CardSuit.DIAMOND,
                                    'sunquan_zhiheng': () => true,
                                    'sunquan_jing_zhiheng': () => true,
                                    'simayi_shen_zhiheng': () => true,
                                    'huanggai_kurou': () => true,
                                    'huanggai_jie_kurou': () => true,
                                    'jushou_jie_jianying': () => true,
                                    'equip_zhangba_spear': () => true,
                                }
                                let filter: ((card: Card) => boolean) | null = null
                                if (activeSkillId) {
                                    filter = equipSkillFilter[activeSkillId] ?? null
                                } else if (myPendingResponse && isViewingResponding && pendingResponse) {
                                    // 响应阶段：急救(红色牌)、缓释/鬼才(任意牌)、贯石斧(任意牌)
                                    if (pendingResponse.type === ResponseType.PEACH_SAVE_ASK) {
                                        // 急救(红色牌) + 救主(任意牌)
                                        const responder = gameState.generals[pendingResponse.targetGeneralIndex]
                                        const hasJiuzhu = responder?.generalId === 'zhaoyun_jing'
                                        const hasJijiu = responder?.generalId === 'huatuo'
                                        if (hasJiuzhu) {
                                            filter = () => true // 救主可以弃任意牌
                                        } else if (hasJijiu) {
                                            filter = (c) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
                                        }
                                    } else if (pendingResponse.type === ResponseType.JUDGE_INTERVENE) {
                                        // 缓释（诸葛瑾）可用任意牌（含装备区）；鬼道（张角）只能用黑色牌
                                        const responder = gameState.generals[pendingResponse.targetGeneralIndex]
                                        if (pendingCtx(pendingResponse).zhugejin_huanshi_ownerIndex !== undefined) filter = () => true
                                        else if (responder?.generalId === 'zhangjiao') {
                                            filter = (c) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB
                                        }
                                    } else if (pendingResponse.type === ResponseType.SKILL_ACTIVATE_CONFIRM
                                        && pendingCtx(pendingResponse).skillId === 'equip_stone_axe') {
                                        filter = () => true
                                    } else if (pendingResponse.type === ResponseType.SKILL_GIVE_CARDS
                                        && pendingCtx(pendingResponse).allowEquip) {
                                        // 谦雅（孙乾）：任意张牌，装备区也可交出去
                                        filter = () => true
                                    } else if (pendingResponse.type === ResponseType.DODGE) {
                                        // 动虚（族陈泰·阳）：从自己装备区选一张牌移到其他角色装备区
                                        const dxResponder = gameState.generals[pendingResponse.targetGeneralIndex]
                                        if (dxResponder?.generalId === 'chentai_zu'
                                            && dxResponder.dongxuYang !== false) filter = () => true
                                    }
                                }
                                if (!filter || !displayGeneral) return null
                                const f = filter
                                const equipCards: Card[] = []
                                for (const slot of ['weapon', 'armor', 'plus_horse', 'minus_horse'] as const) {
                                    const card = displayGeneral.equip[slot]
                                    if (card && f(card)) equipCards.push(card)
                                }
                                if (equipCards.length === 0) return null
                                return (
                                    <div className="equip-select-row">
                                        <span className="equip-select-label">装备区：</span>
                                        {equipCards.map(card => (
                                            <PlayingCard
                                                key={card.id} card={card}
                                                selected={selectedCardIds.includes(card.id)}
                                                dragging={dragVisual?.cardId === card.id}
                                                onClick={() => handleCardClick(card.id)}
                                                onPointerDown={(e) => startCardDrag(e, card)}
                                            />
                                        ))}
                                    </div>
                                )
                            })()}
                        </>
                    ) : null}
                </div>
                </div>
            </div>

            {/* 询问 / 操作条（手牌区上方，无内容时透明） */}
                <div className="action-btns action-dock">
                    {/* 行动引导：用一句话回答「现在该我做什么」，不再让人从一堆按钮里猜 */}
                    {(() => {
                        if (gameState.negateWindow) return <span className="action-guide">无懈可击结算中…</span>
                        if (myPendingResponse && pendingResponse) {
                            // 已经切到响应武将时不再提示操作步骤：手牌加「出牌响应 / 放弃响应」本身就够明确
                            return isViewingResponding
                                ? null
                                : <span className="action-guide">轮到你响应：先点上方按钮切换到响应武将</span>
                        }
                        if (needChooseUnit) return <span className="action-guide">选择本回合先行动的武将</span>
                        if (activeSkillId) {
                            const skillName = activeSkillDefs.find(s => s.id === activeSkillId)?.name ?? activeSkillId
                            return <span className="action-guide">【{skillName}】激活中：选牌/选目标后点「确认发动」，Esc 取消</span>
                        }
                        if (isDiscardPhase && isMyTurn && isViewingActive) {
                            return (
                                <span className="action-guide">
                                    {discardNeed === 0
                                        ? '弃牌阶段：已无需弃牌，点「结束弃牌阶段」继续'
                                        : `弃牌阶段：还需弃 ${Math.max(0, discardNeed - selectedCardIds.length)} 张`}
                                </span>
                            )
                        }
                        if (isActionPhase && isMyTurn && isViewingActive) {
                            return (
                                <span className="action-guide">
                                    {selectedCardIds.length === 0
                                        ? '轮到你了：① 点一张手牌，或按住手牌拖向目标'
                                        : selectedTargets.length === 0
                                            ? '轮到你了：② 点选目标（可选）→ ③ 点「出牌」；拖过目标松手也能直接出牌'
                                            : '轮到你了：③ 点「出牌」；拖拽扫过目标松手可直接出牌'}
                                </span>
                            )
                        }
                        return null
                    })()}
                    {isActionPhase && isMyTurn && isViewingActive && !gameState.pendingResponse && !gameState.negateWindow && (() => {
                        // toggle模式技能：激活后仍用"出牌"按钮，不显示"确认发动"
                        const TOGGLE_SKILLS = ['guanyu_wusheng', 'chengpu_jie_lihuo']
                        const isToggleSkillActive = activeSkillId && TOGGLE_SKILLS.includes(activeSkillId)
                        const isNonToggleSkillActive = activeSkillId && !isToggleSkillActive
                        return (
                        <>
                            <button className="btn btn-primary btn-play-cta"
                                disabled={selectedCardIds.length === 0 || !!isNonToggleSkillActive || !ironChainTargetReady}
                                title={isNonToggleSkillActive ? '技能已激活：请点「确认发动」'
                                    : !ironChainTargetReady ? '铁索连环需先指定 1-2 名角色'
                                        : selectedCardIds.length === 0 ? '先点选一张手牌' : '出牌（空格）'}
                                onClick={handleUseCard}>出牌</button>
                            {isIronChainSelected && (
                                <span className="action-hint">
                                    {ironChainTargetReady
                                        ? `已选 ${selectedTargets.length} 名角色（最多 2 名）`
                                        : '请先选择 1-2 名角色'}
                                </span>
                            )}
                            {/* AOE方向选择：显示相邻武将名表示方向 */}
                            {!isPair && !isDdz && !rogueMode && isAoeCard && aoeDirectionLabels && (
                                <>
                                    <button className={`btn ${aoeDirection === 'clockwise' ? 'btn-skill aoe-dir-active' : 'btn-secondary aoe-dir-idle'}`}
                                        onClick={() => setAoeDirection('clockwise')}>
                                        {aoeDirection === 'clockwise' ? '✔ ' : ''}→ {aoeDirectionLabels.clockwise}方向
                                    </button>
                                    <button className={`btn ${aoeDirection === 'counterclockwise' ? 'btn-skill aoe-dir-active' : 'btn-secondary aoe-dir-idle'}`}
                                        onClick={() => setAoeDirection('counterclockwise')}>
                                        {aoeDirection === 'counterclockwise' ? '✔ ' : ''}→ {aoeDirectionLabels.counterclockwise}方向
                                    </button>
                                </>
                            )}
                            {!isNonToggleSkillActive && <button className="btn" title="结束出牌（空格）" onClick={handleEndTurn}>结束出牌</button>}
                            {selectedCard?.name === TrickCardName.IRON_CHAIN && !isNonToggleSkillActive && (
                                <>
                                    <button className="btn btn-skill" onClick={handleRecast}>重铸</button>
                                    <span className="action-hint">弃此牌摸一张；也可指定 1-2 名角色横置/重置</span>
                                </>
                            )}
                            {/* 活墨（钟繇）：黑色非基本牌当基本牌使用 */}
                            {selectedCard && activeGeneral && !isNonToggleSkillActive && (() => {
                                const skills = getGeneralById(activeGeneral.generalId)?.skills ?? []
                                if (!skills.some(s => s.id === 'zhongyao_huomo')) return null
                                const isBlack = selectedCard.suit === CardSuit.SPADE || selectedCard.suit === CardSuit.CLUB
                                if (!isBlack || selectedCard.category === CardCategory.BASIC) return null
                                const slashTarget = selectedTargets.find(i => i !== activeGeneralIndex && generals[i]?.alive)
                                return (
                                    <>
                                        <button className="btn btn-skill" disabled={slashTarget === undefined}
                                            onClick={() => handleHuomoUse('attack')}>活墨·杀</button>
                                        <button className="btn btn-skill" disabled={activeGeneral.hp >= activeGeneral.maxHp}
                                            onClick={() => handleHuomoUse('peach')}>活墨·桃</button>
                                        <button className="btn btn-skill" disabled={activeGeneral.wineDrunk}
                                            onClick={() => handleHuomoUse('wine')}>活墨·酒</button>
                                    </>
                                )
                            })()}
                            {/* 帷幕（SP贾诩）：黑色非锦囊牌当【借刀杀人】使用 */}
                            {selectedCard && activeGeneral && !isNonToggleSkillActive && (() => {
                                const skills = getGeneralById(activeGeneral.generalId)?.skills ?? []
                                if (!skills.some(s => s.id === 'jiaxu_sp_weimu')) return null
                                const isBlack = selectedCard.suit === CardSuit.SPADE || selectedCard.suit === CardSuit.CLUB
                                if (!isBlack || selectedCard.category === CardCategory.TRICK) return null
                                const wmTargets = selectedTargets.filter(i => i !== activeGeneralIndex && generals[i]?.alive)
                                return (
                                    <button className="btn btn-skill" disabled={wmTargets.length !== 2}
                                        title="先点持武器者，再点其攻击范围内的另一名角色"
                                        onClick={() => handleWeimuUse()}>帷幕·借刀杀人</button>
                                )
                            })()}
                            {/* toggle模式技能激活中：显示高亮标签和取消 */}
                            {isToggleSkillActive && (() => {
                                const skillDef = activeSkillDefs.find(s => s.id === activeSkillId) ?? null
                                return (
                                    <>
                                        <span style={{ color: '#ffd700', fontWeight: 'bold', fontSize: '12px' }}>
                                            {skillDef?.name ?? activeSkillId} 模式
                                        </span>
                                        <button className="btn btn-secondary" onClick={handleCancelSkill}>取消{skillDef?.name}</button>
                                    </>
                                )
                            })()}
                            {/* 非toggle技能激活中：显示确认/取消按钮 */}
                            {isNonToggleSkillActive && (() => {
                                const skillDef = activeSkillDefs.find(s => s.id === activeSkillId) ?? null
                                const equipSkillNames: Record<string, string> = { equip_zhangba_spear: '丈八蛇矛' }
                                const displayName = skillDef?.name ?? equipSkillNames[activeSkillId!] ?? activeSkillId
                                const skillHint = activeSkillId === 'equip_zhangba_spear'
                                    ? '（选2张手牌+1个目标）'
                                    : activeSkillId === 'bulianshi_anxu'
                                        ? '（依次点选两名其他角色）'
                                    : activeSkillId === 'huanggai_jie_kurou'
                                        ? '（选1张手牌或装备牌弃置）'
                                    : activeSkillId === 'chengong_mingce'
                                        ? '（选1张装备牌/杀 → 选受牌者 → 可选1名其攻击范围内的杀目标，按此顺序点选，共2个目标）'
                                        : activeSkillId === 'tianchou_shandao'
                                            ? '（点选任意名有牌的角色，可多选；确认后各取一张牌置顶）'
                                        : activeSkillId === 'gaolan_jungong'
                                            ? '（确认后选择弃牌或失去体力，并选【杀】的目标）'
                                        : activeSkillId === 'cuiyan_zundi'
                                            ? '（选1张手牌 → 可选1名角色，不选则为自己）'
                                        : activeSkillId === 'lukai_xuanzhu'
                                            ? '（选1张手牌/装备牌置于武将牌上 → 再选视为使用的牌；【杀】或锦囊还需再选目标）'
                                        : activeSkillId === 'xizheng_wenkan'
                                            ? '（点选至多两名体力值不同的其他角色，可多选）'
                                        : activeSkillId === 'wuguotai_jie_ganlu'
                                            ? '（点选两名角色交换装备区；差值大于已损体力时弃两张手牌）'
                                        : activeSkillId === 'zhuran_mou_jielu'
                                            ? '（点选一名已横置且有牌的角色：重置并弃其一张牌）'
                                        : activeSkillId === 'liufeng_qinling'
                                            ? '（选1张牌 → 选1名目标）'
                                        : activeSkillId === 'diaochan_jie_lihun'
                                            ? '（选1张牌 → 选1名男性角色；出牌阶段结束时交还其体力值张牌）'
                                        : activeSkillId === 'jushou_jie_jianying'
                                            ? '（选1张牌 → 选基本牌 → 若为【杀】再选目标）'
                                        : activeSkillId === 'zhouchu_yilie'
                                            ? '（选2张同色手牌；当【杀】需先点选目标）'
                                        : activeSkillId === 'yanghu_chongxin'
                                            ? '（先选1张自己的手牌，再点选一名有手牌的其他角色）'
                                        : activeSkillId === 'tianfeng_shi_ganggeng'
                                            ? '（选至少2张手牌，再点选一名其他角色）'
                                        : activeSkillId === 'duyu_sanchen'
                                            ? '（点选一名角色；弃牌类别均不同时可再用一次）'
                                        : activeSkillId === 'duyu_pozhou'
                                            ? '（选1张手牌，再点选一名有手牌的其他角色）'
                                        : activeSkillId === 'xuhuang_xing_zhiyan'
                                            ? '（点选要交出的手牌与一名其他角色；不点角色则补牌至体力上限）'
                                        : activeSkillId === 'xushu_jianyan'
                                            ? '（确认后选择类别或颜色，再选一名男性角色）'
                                        : ''
                                // 新武将的确认条件：牌数与目标数由技能自己校验
                                const skillNeeds = (() => {
                                    const hand = displayGeneral?.hand ?? []
                                    const sel = selectedCardIds
                                        .map(id => hand.find(c => c.id === id))
                                        .filter((c): c is Card => !!c)
                                    const isRed = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
                                    switch (activeSkillId) {
                                        case 'zhouchu_yilie':
                                            return sel.length === 2 && isRed(sel[0]) === isRed(sel[1])
                                                ? '' : '义烈需选2张颜色相同的手牌'
                                        case 'yanghu_chongxin':
                                            return sel.length === 1 && selectedTargets.length === 1
                                                ? '' : '先选1张自己的手牌，再点选一名有手牌的其他角色'
                                        case 'tianfeng_shi_ganggeng':
                                            return sel.length >= 2 && selectedTargets.length === 1
                                                ? '' : '刚鲠需选至少2张手牌并点选一名其他角色'
                                        case 'duyu_sanchen':
                                            return selectedTargets.length === 1 ? '' : '三陈需点选一名角色'
                                        case 'duyu_pozhou':
                                            return sel.length === 1 && selectedTargets.length === 1
                                                ? '' : '破竹需选1张手牌并点选一名有手牌的其他角色'
                                        case 'lukai_xuanzhu':
                                            return selectedCardIds.length === 1 ? '' : '玄注需先选1张手牌'
                                        case 'xizheng_wenkan':
                                            return selectedTargets.length >= 1 && selectedTargets.length <= 2
                                                ? '' : '文灿需点选1至2名其他角色'
                                        case 'wuguotai_jie_ganlu':
                                            return selectedTargets.length === 2
                                                ? '' : '甘露需点选两名角色（可含自己）'
                                        case 'zhuran_mou_jielu':
                                            return selectedTargets.length === 1
                                                ? '' : '截路需点选一名已横置且有牌的角色'
                                        default:
                                            return ''
                                    }
                                })()
                                return (
                                    <>
                                        <span style={{ color: '#ffd700', fontWeight: 'bold', marginRight: '8px' }}>
                                            {displayName} 激活中{skillHint}
                                        </span>
                                        <button className="btn btn-skill"
                                            disabled={!!skillNeeds
                                                || (activeSkillId === 'huanggai_jie_kurou'
                                                    && selectedCardIds.length !== 1)
                                                || (activeSkillId === 'jushou_jie_jianying'
                                                    && selectedCardIds.length !== 1)}
                                            title={skillNeeds
                                                ? skillNeeds
                                                : activeSkillId === 'huanggai_jie_kurou'
                                                    && selectedCardIds.length !== 1
                                                    ? '界苦肉需先选 1 张手牌或装备牌'
                                                    : activeSkillId === 'jushou_jie_jianying'
                                                        && selectedCardIds.length !== 1
                                                        ? '渐营需先选 1 张手牌或装备牌'
                                                        : '确认发动该技能'}
                                            onClick={handleConfirmSkill}>确认发动</button>
                                        <button className="btn btn-secondary" onClick={handleCancelSkill}>取消</button>
                                    </>
                                )
                            })()}
                        </>
                        )
                    })()}
                    {isDiscardPhase && isMyTurn && isViewingActive && !gameState.pendingResponse && !gameState.negateWindow && (
                        <>
                            <span className="action-hint">
                                需弃 {discardNeed} 张 · 已选 {selectedCardIds.length} 张（可分批弃置）
                            </span>
                            {discardNeed === 0 ? (
                                // 已弃够（含「弃【杀】触发屯田判定」这类中途询问回来后）必须留出口，
                                // 否则只剩一个永远禁用的「弃置所选」，玩家会卡在弃牌阶段出不去
                                <button className="btn btn-primary"
                                    title="手牌已不超过上限，结束弃牌阶段"
                                    onClick={() => emit.discard({ cardIds: [] })}>
                                    结束弃牌阶段
                                </button>
                            ) : (
                                <button className="btn btn-primary"
                                    disabled={selectedCardIds.length === 0 || selectedCardIds.length > discardNeed}
                                    title={selectedCardIds.length === 0 ? '先选要弃置的牌'
                                        : selectedCardIds.length > discardNeed ? `最多只能弃 ${discardNeed} 张` : '弃置所选（空格）'}
                                    onClick={handleDiscard}>
                                    弃置所选
                                </button>
                            )}
                        </>
                    )}
                    {/* 有待响应但不在查看响应武将时，提示点击切换 */}
                    {myPendingResponse && !isViewingResponding && (() => {
                        const rg = generals[pendingResponse!.targetGeneralIndex]
                        const rgName = rg ? (GENERAL_NAMES[rg.generalId] ?? rg.generalId) : '武将'
                        return (
                            <button className="btn btn-danger" onClick={() => setViewingGeneralIdx(pendingResponse!.targetGeneralIndex)}>
                                点击查看 {rgName} 的待操作
                            </button>
                        )
                    })()}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.PEACH_SAVE_ASK && (() => {
                        const responder = generals[pendingResponse.targetGeneralIndex]
                        const dyingIdx = pendingCtx(pendingResponse).dyingGeneralIndex
                        const dying = typeof dyingIdx === 'number' ? generals[dyingIdx] : null
                        const cardCount = (responder?.hand?.length ?? 0)
                            + Object.values(responder?.equip ?? {}).filter(Boolean).length
                        const canJiuzhu = !!responder && responder.generalId === 'zhaoyun_jing'
                            && responder !== dying
                            && responder.hp > 1
                            && cardCount > 0
                            && responder.faction === dying?.faction
                        const canJijiu = !!responder
                            && (getGeneralById(responder.generalId)?.skills.some(s => s.id === 'huatuo_jijiu') ?? false)
                        const canXuanzhu = !!responder
                            && (getGeneralById(responder.generalId)?.skills.some(s => s.id === 'lukai_xuanzhu') ?? false)
                            && responder.xuanzhuYang !== false && !responder.xuanzhuUsed
                        const canLingshu = !!responder
                            && (getGeneralById(responder.generalId)?.skills.some(s => s.id === 'chunyuqiong_mou_lingshu') ?? false)
                            && (responder.damageDealtThisTurn ?? 0) === 0 && (responder.damageTakenThisTurn ?? 0) === 0
                            && (responder.hand ?? []).some(c => c.category !== 'basic')
                        const chunCount = responder?.generalPile?.length ?? 0
                        // 界程普：移去 X 张（X 为本轮以此法使用【酒】的次数），原版固定 1 张
                        const chunCost = Math.max(1, responder?.chunlaoCost ?? 0)
                        const canChunlao = !!responder
                            && (responder.generalId === 'chengpu' || responder.generalId === 'chengpu_jie')
                            && chunCount > 0 && chunCount >= chunCost
                        return (
                            <>
                                <button className="btn btn-danger" disabled={selectedCardIds.length === 0}
                                    onClick={() => handleRespond(selectedCardIds[0], { action: 'peach' })}>
                                    {responder === dying ? '使用桃/酒' : '使用桃'}
                                </button>
                                {canJiuzhu && (
                                    <button className="btn btn-skill"
                                        onClick={() => handleRespond(selectedCardIds[0] || undefined, { action: 'jiuzhu' })}>救主</button>
                                )}
                                {canJijiu && (
                                    <button className="btn btn-skill" disabled={selectedCardIds.length === 0}
                                        onClick={() => handleRespond(selectedCardIds[0], { action: 'jijiu' })}>急救</button>
                                )}
                                {canJijiu && responder && Object.entries(responder.equip)
                                    .filter(([, c]) => !!c && (c.suit === 'heart' || c.suit === 'diamond'))
                                    .map(([slot, c]) => (
                                        <button key={slot} className="btn btn-skill"
                                            onClick={() => handleRespond((c).id, { action: 'jijiu' })}>
                                            急救·装备
                                        </button>
                                    ))}
                                {canXuanzhu && (
                                    <button className="btn btn-skill" disabled={selectedCardIds.length === 0}
                                        title="置一张牌于武将牌上，视为使用【桃】"
                                        onClick={() => handleRespond(selectedCardIds[0], { action: 'lukai_xuanzhu' })}>
                                        玄注（置牌当桃）
                                    </button>
                                )}
                                {canLingshu && (
                                    <button className="btn btn-skill" disabled={selectedCardIds.length === 0}
                                        title="本回合未造成或受到伤害：将一张非基本牌当【桃】使用"
                                        onClick={() => handleRespond(selectedCardIds[0], { action: 'lingshu' })}>
                                        领戍（非基本牌当桃）
                                    </button>
                                )}
                                {canChunlao && (
                                    <button className="btn btn-skill"
                                        onClick={() => handleRespond(undefined, { action: 'chunlao' })}>
                                        醇醪（移去{chunCost}张“醇”）
                                    </button>
                                )}
                                {!!responder && (getGeneralById(responder.generalId)?.skills
                                    .some(s => s.id === 'pengyang_xiaofan') ?? false)
                                    && responder.xiaofanDisabledTurn !== gameState.turnSerial && (
                                        <button className="btn btn-skill"
                                            title="观看牌堆底，取一张可用的【桃】/【酒】"
                                            onClick={() => handleRespond(undefined, { action: 'xiaofan' })}>
                                            嚣翻（观看牌堆底取桃）
                                        </button>
                                    )}
                                {!!responder && getGeneralById(responder.generalId)?.skills
                                    .some(s => s.id === 'quancong_zhenshan') && (
                                        <button className="btn btn-skill" disabled={selectedTargets.length === 0}
                                            onClick={() => handleRespond(undefined, { action: 'zhenshan', targetIndex: selectedTargets[0] })}>
                                            赈赡（先点选一名手牌少于你的角色）
                                        </button>
                                    )}
                                {!!responder && getGeneralById(responder.generalId)?.skills
                                    .some(s => s.id === 'zhouchu_yilie') && (() => {
                                        const hand = responder.hand ?? []
                                        const sel = selectedCardIds
                                            .map(id => hand.find(c => c.id === id))
                                            .filter((c): c is Card => !!c)
                                        const red = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
                                        const ready = sel.length === 2 && red(sel[0]) === red(sel[1])
                                        return (
                                            <button className="btn btn-skill" disabled={!ready}
                                                title="先选2张颜色相同的手牌"
                                                onClick={() => handleRespond(undefined, { action: 'yilie', cardIds: selectedCardIds })}>
                                                义烈（2张同色牌当桃）
                                            </button>
                                        )
                                    })()}
                                {!!responder && (getGeneralById(responder.generalId)?.skills
                                    .some(s => s.id === 'zhuran_mou_zhenyu') ?? false)
                                    && responder.zhenyuDisabled !== true
                                    && gameState.generals.some(g => g.alive && !g.chained) && (
                                        <button className="btn btn-skill"
                                            title="横置一名未被横置的角色，视为使用一张【桃】"
                                            onClick={() => handleRespond(undefined, { action: 'zhenyu_peach' })}>
                                            镇御（横置角色视为使用桃）
                                        </button>
                                    )}
                                <button className="btn" onClick={() => handleRespond(undefined)}>跳过</button>
                                <button className="btn" onClick={() => handleRespond(undefined, { action: 'skip_all' })}>全部跳过</button>
                            </>
                        )
                    })()}
                    {/* 选项不跟随视角（切视角也要能点）；无懈窗口期间该询问会被引擎拒绝，先藏起来避免点空 */}
                    {myPendingResponse && (isViewingResponding || hasPendingOptions) && !gameState.negateWindow
                        && pendingResponse?.type === ResponseType.SKILL_ACTIVATE_CONFIRM && (
                        <>
                            <span className="skill-confirm-label">
                                {pendingCtx(pendingResponse).skillId === 'jiangwei_zhiji_choice'
                                    ? '【志继】选择：'
                                    : jianmiePromptOwner
                                        ? `【${jianmiePromptOwner}】发动技能【翦灭】`
                                        : `发动【${pendingCtx(pendingResponse).skillName}】？`}
                                {pendingCtx(pendingResponse).description && ` ${pendingCtx(pendingResponse).description}`}
                            </span>
                            {(pendingCtx(pendingResponse).options as { action: string; label: string }[] | undefined)?.length ? (
                                <>
                                    {activationCardSelect && (
                                        <span className="skill-confirm-label">
                                            先点选要交出的手牌（数量与所选项相同，已选 {selectedCardIds.length} 张）
                                        </span>
                                    )}
                                    {(pendingCtx(pendingResponse).options as { action: string; label: string }[])
                                        .map((opt) => {
                                            // 义烈：当【杀】需要在发动时已经点选攻击范围内的目标
                                            const needShaTarget = pendingCtx(pendingResponse).skillId === 'zhouchu_yilie_pick'
                                                && opt.action === 'sha'
                                            const ylTargetIdx = (pendingCtx(pendingResponse).zhouchu_yilie_targetIndices ?? [])[0]
                                            const ylTarget = typeof ylTargetIdx === 'number' ? generals[ylTargetIdx] : undefined
                                            const ylOwner = generals[pendingResponse.targetGeneralIndex]
                                            const ylShaReady = !!ylTarget?.alive && !!ylOwner
                                                && getAttackRange(ylOwner, ylTarget, generals).inRange
                                            return (
                                                <button key={opt.action} className="btn btn-skill"
                                                    disabled={needShaTarget && !ylShaReady}
                                                    title={needShaTarget && !ylShaReady ? '当【杀】需要先点选攻击范围内的目标' : undefined}
                                                    onClick={() => handleRespond(undefined, {
                                                        action: opt.action,
                                                        generalIndex: pendingResponse.targetGeneralIndex,
                                                        ...(activationCardSelect && selectedCardIds.length > 0
                                                            ? { cardIds: selectedCardIds }
                                                            : {}),
                                                    })}>
                                                    {opt.label}
                                                </button>
                                            )
                                        })}
                                    {!(pendingCtx(pendingResponse).mandatory) && (
                                        <button className="btn"
                                            onClick={() => handleRespond(undefined, {
                                                action: 'decline',
                                                generalIndex: pendingResponse.targetGeneralIndex,
                                            })}>放弃</button>
                                    )}
                                </>
                            ) : pendingCtx(pendingResponse).skillId === 'pangtong_lianhuan' ? (() => {
                                const lhCandidates = (pendingCtx(pendingResponse).candidateIndices as number[]) ?? []
                                return (
                                    <>
                                        <span className="skill-confirm-label">
                                            连环：点选要增加的目标（已选 {selectedTargets.length}）
                                        </span>
                                        {lhCandidates.map((idx: number) => {
                                            const lhName = generals[idx]
                                                ? (GENERAL_NAMES[generals[idx].generalId] ?? generals[idx].generalId)
                                                : `角色${idx}`
                                            const lhPicked = selectedTargets.includes(idx)
                                            return (
                                                <button key={idx} className={`btn btn-skill ${lhPicked ? 'selected' : ''}`}
                                                    onClick={() => toggleTargetSelection(idx)}>{lhName}</button>
                                            )
                                        })}
                                        <button className="btn btn-skill" disabled={selectedTargets.length === 0}
                                            onClick={() => handleRespond(undefined, {
                                                action: 'confirm', targetIndices: selectedTargets,
                                            })}>确认增加</button>
                                        <button className="btn"
                                            onClick={() => handleRespond(undefined, { action: 'decline' })}>不增加</button>
                                    </>
                                )
                            })() : pendingCtx(pendingResponse).skillId === 'jiangwei_zhiji_choice' ? (
                                <>
                                    <button className="btn btn-skill"
                                        onClick={() => handleRespond(undefined, { action: 'heal' })}>回复体力</button>
                                    <button className="btn btn-skill"
                                        onClick={() => handleRespond(undefined, { action: 'draw' })}>摸2张牌</button>
                                </>
                            ) : pendingCtx(pendingResponse).skillId === 'sunjian_yinghun' ? (
                                <>
                                    <button className="btn btn-skill"
                                        onClick={() => handleRespond(undefined, { action: 'confirm' })}>模式A（摸X弃1）</button>
                                    <button className="btn btn-skill"
                                        onClick={() => handleRespond(undefined, { action: 'modeB' })}>模式B（摸1弃X）</button>
                                    <button className="btn"
                                        onClick={() => handleRespond(undefined, { action: 'decline' })}>放弃</button>
                                </>
                            ) : pendingCtx(pendingResponse).skillId === 'wangyi_miji_give' ? (
                                <>
                                    <button className="btn btn-skill"
                                        onClick={() => handleRespond(undefined, { action: 'confirm' })}>交给队友</button>
                                    <button className="btn"
                                        onClick={() => handleRespond(undefined, { action: 'decline' })}>不交</button>
                                </>
                            ) : pendingCtx(pendingResponse).skillId === 'sp_sunshangxiang_liangzhu' ? (
                                <>
                                    <button className="btn btn-skill"
                                        onClick={() => handleRespond(undefined, { action: 'confirm' })}>自己摸1张</button>
                                    <button className="btn btn-skill"
                                        onClick={() => handleRespond(undefined, { action: 'target' })}>令其摸2张</button>
                                    <button className="btn"
                                        onClick={() => handleRespond(undefined, { action: 'decline' })}>放弃</button>
                                </>
                            ) : pendingCtx(pendingResponse).skillId === 'zhugejin_jie_hongyuan' ? (
                                <>
                                    <button className="btn btn-skill"
                                        onClick={() => handleRespond(undefined, { action: 'confirm' })}>发动</button>
                                    <button className="btn"
                                        onClick={() => handleRespond(undefined, { action: 'decline' })}>放弃</button>
                                </>
                            ) : pendingCtx(pendingResponse).skillId === 'equip_stone_axe' ? (
                                <>
                                    <button className="btn btn-skill" disabled={selectedCardIds.length < 2}
                                        onClick={() => emit.respond({ action: 'confirm', cardIds: selectedCardIds.slice(0, 2) })}>
                                        弃{selectedCardIds.length}/2张牌发动
                                    </button>
                                    <button className="btn"
                                        onClick={() => handleRespond(undefined, { action: 'decline' })}>放弃</button>
                                </>
                            ) : pendingCtx(pendingResponse).skillId === 'equip_green_dragon' ? (
                                <>
                                    <button className="btn btn-skill" disabled={selectedCardIds.length === 0}
                                        onClick={() => handleRespond(selectedCardIds[0], { action: 'confirm' })}>
                                        选杀牌追杀
                                    </button>
                                    <button className="btn"
                                        onClick={() => handleRespond(undefined, { action: 'decline' })}>放弃</button>
                                </>
                            ) : pendingCtx(pendingResponse).skillId === 'daqiao_liuli' ? (
                                <>
                                    <button className="btn btn-skill" disabled={selectedCardIds.length === 0}
                                        onClick={() => handleRespond(selectedCardIds[0], { action: 'confirm' })}>
                                        弃牌发动流离
                                    </button>
                                    <button className="btn"
                                        onClick={() => handleRespond(undefined, { action: 'decline' })}>放弃</button>
                                </>
                            ) : pendingCtx(pendingResponse).skillId === 'xiaoqiao_tianxiang' ? (() => {
                                // 天香：点选♥手牌，并可同时点选伤害转移目标
                                const selfIdx = pendingResponse.targetGeneralIndex
                                const txTargets = selectedTargets.filter(i => i !== selfIdx)
                                return (
                                    <>
                                        <span className="skill-confirm-label">
                                            点选一张♥手牌，可同时点选伤害转移目标（已选 {txTargets.length}/1）
                                        </span>
                                        <button className="btn btn-skill" disabled={selectedCardIds.length === 0}
                                            onClick={() => handleRespond(selectedCardIds[0], {
                                                action: 'confirm',
                                                ...(txTargets.length > 0 ? { targetIndices: txTargets.slice(0, 1) } : {}),
                                            })}>
                                            选♥牌发动天香
                                        </button>
                                        <button className="btn"
                                            onClick={() => handleRespond(undefined, { action: 'decline' })}>放弃</button>
                                    </>
                                )
                            })() : pendingCtx(pendingResponse).skillId === 'chengong_mingce' ? (() => {
                                const mingceCtx = pendingCtx(pendingResponse)
                                const slashTargetIdx = mingceCtx.chengong_mingce_slashTargetIndex
                                const slashTarget = typeof slashTargetIdx === 'number' && slashTargetIdx >= 0
                                    ? generals[slashTargetIdx] : null
                                return (
                                    <>
                                        {slashTarget && (
                                            <button className="btn btn-skill"
                                                onClick={() => handleRespond(undefined, { action: 'mingce_slash' })}>
                                                视为对{GENERAL_NAMES[slashTarget.generalId] ?? slashTarget.generalId}使用【杀】
                                            </button>
                                        )}
                                        <button className="btn btn-skill"
                                            onClick={() => handleRespond(undefined, { action: 'mingce_draw' })}>
                                            摸一张牌
                                        </button>
                                    </>
                                )
                            })() : pendingCtx(pendingResponse).skillId === 'fuwan_moukui' ? (() => {
                                const moukuiCtx = pendingCtx(pendingResponse)
                                const mkTargetIdx = moukuiCtx.fuwan_moukui_targetIndex
                                const mkTarget = typeof mkTargetIdx === 'number' ? generals[mkTargetIdx] : null
                                const mkHasCard = !!mkTarget && (
                                    (mkTarget.handCount ?? 0) > 0
                                    || !!mkTarget.equip.weapon || !!mkTarget.equip.armor
                                    || !!mkTarget.equip.plus_horse || !!mkTarget.equip.minus_horse
                                )
                                return (
                                    <>
                                        <button className="btn btn-skill"
                                            onClick={() => handleRespond(undefined, { action: 'moukui_draw' })}>
                                            摸一张牌
                                        </button>
                                        <button className="btn btn-skill" disabled={!mkHasCard}
                                            onClick={() => handleRespond(undefined, { action: 'moukui_discard' })}>
                                            弃目标一张牌{mkTarget ? `（${GENERAL_NAMES[mkTarget.generalId] ?? mkTarget.generalId}）` : ''}
                                        </button>
                                        <button className="btn"
                                            onClick={() => handleRespond(undefined, { action: 'decline' })}>放弃</button>
                                    </>
                                )
                            })() : activationTargetSelect || activationCardSelect ? (() => {
                                // 引擎在这条询问上声明了可提前选择的目标/手牌：选好后点“发动”一次提交
                                const skillLabel = (activationCtx?.skillName as string | undefined) ?? ''
                                const pickedTargets = activationTargetCandidates
                                    ? selectedTargets.filter((i) => activationTargetCandidates.includes(i))
                                    : selectedTargets
                                const enoughTargets = !activationTargetSelect || pickedTargets.length >= activationMinTargets
                                const enoughCards = !activationCardSelect || selectedCardIds.length >= activationMinCards
                                return (
                                    <>
                                        <span className="skill-confirm-label">
                                            {activationTargetSelect && `点击角色选择目标（${activationMinTargets}~${activationMaxTargets === Infinity ? '不限' : activationMaxTargets}名，已选${pickedTargets.length}名）`}
                                            {activationTargetSelect && activationCardSelect && '，'}
                                            {activationCardSelect && `选择手牌（${activationMinCards}~${activationMaxCards}张，已选${selectedCardIds.length}张）`}
                                        </span>
                                        <button className="btn btn-skill" disabled={!enoughTargets || !enoughCards}
                                            onClick={() => handleRespond(undefined, {
                                                action: 'confirm',
                                                ...(activationTargetSelect ? { targetIndices: pickedTargets } : {}),
                                                ...(activationCardSelect && selectedCardIds.length > 0 ? { cardIds: selectedCardIds } : {}),
                                            })}>发动{skillLabel}</button>
                                        <button className="btn"
                                            onClick={() => handleRespond(undefined, { action: 'decline' })}>放弃</button>
                                    </>
                                )
                            })() : (
                                <>
                                    <button className="btn btn-skill"
                                        onClick={() => handleRespond(undefined, { action: 'confirm' })}>发动</button>
                                    <button className="btn"
                                        onClick={() => handleRespond(undefined, { action: 'decline' })}>放弃</button>
                                </>
                            )}
                        </>
                    )}
                    {/* 火攻：目标展示手牌 → 使用者弃同花色牌（缺了这块，人类响应时没有任何按钮可点） */}
                    {myPendingResponse && pendingResponse?.type === ResponseType.FIRE_ATTACK_SHOW && (() => {
                        const faCtx = pendingCtx(pendingResponse)
                        const hand = generals[pendingResponse.targetGeneralIndex]?.hand ?? []
                        const shownCard = faCtx.shownCard as Card | undefined
                        const isShow = faCtx.stage === 'show'
                        const picked = selectedCardIds.length === 1
                            ? hand.find((c) => c.id === selectedCardIds[0])
                            : undefined
                        // 展示阶段任意手牌都行；弃置阶段只能弃与展示牌同花色的手牌
                        const pickedOk = !!picked && (isShow || picked.suit === shownCard?.suit)
                        return (
                            <>
                                <span className="skill-confirm-label">
                                    {isShow
                                        ? '火攻：点击一张手牌后点“展示”'
                                        : `火攻：点击一张${shownCard ? suitSymbol(shownCard.suit) : ''}同花色手牌后点“弃置”，对目标造成1点火焰伤害`}
                                </span>
                                <button className="btn btn-skill" disabled={!pickedOk}
                                    onClick={() => { if (picked) handleRespond(picked.id) }}>
                                    {isShow ? '展示' : '弃置'}
                                    {picked && pickedOk ? ` ${suitSymbol(picked.suit)}${valueName(picked.value)}【${cardNameOf(picked.name)}】` : '所选手牌'}
                                </button>
                                {!isShow && (
                                    <button className="btn" onClick={() => handleRespond(undefined)}>放弃</button>
                                )}
                            </>
                        )
                    })()}
                    {/* 忠勇（周仓）：交牌 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_ZHONGYONG_GIVE && (() => {
                        const zy = pendingCtx(pendingResponse)
                        const hasTarget = selectedTargets.length > 0
                        return (
                            <>
                                <span className="skill-confirm-label">
                                    {zy.zhoucang_zhongyong_allCards
                                        ? '忠勇：点击一名其他角色，将【杀】与【闪】一并交给其'
                                        : '忠勇：点击一名其他角色，然后选择交给其的牌'}
                                </span>
                                {zy.zhoucang_zhongyong_allCards && (
                                    <button className="btn btn-skill" disabled={!hasTarget}
                                        onClick={() => emit.respond({ action: 'confirm', targetIndex: selectedTargets[0] })}>
                                        交出其牌{zy.attackCardLabel ? `（${zy.attackCardLabel}）` : ''}
                                    </button>
                                )}
                                {!zy.zhoucang_zhongyong_allCards && zy.attackCardId && (
                                    <button className="btn btn-skill" disabled={!hasTarget}
                                        onClick={() => emit.respond({ action: 'give_slash', targetIndex: selectedTargets[0] })}>
                                        交【杀】{zy.attackCardLabel ? `（${zy.attackCardLabel}）` : ''}
                                    </button>
                                )}
                                {!zy.zhoucang_zhongyong_allCards && (zy.dodgeCardIds?.length ?? 0) > 0 && (
                                    <button className="btn btn-skill" disabled={!hasTarget}
                                        onClick={() => emit.respond({ action: 'give_dodge', targetIndex: selectedTargets[0] })}>
                                        交【闪】{zy.dodgeCardLabel ? `（${zy.dodgeCardLabel}）` : ''}
                                    </button>
                                )}
                                <button className="btn" onClick={() => handleRespond(undefined, { action: 'decline' })}>放弃</button>
                            </>
                        )
                    })()}
                    {/* 忠勇：受牌者视为使用【杀】 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_ZHONGYONG_SLASH && (
                        <>
                            <span className="skill-confirm-label">
                                忠勇：选一张【杀】并点击攻击范围内的目标
                            </span>
                            <button className="btn btn-skill" disabled={selectedCardIds.length === 0 || selectedTargets.length === 0}
                                onClick={() => handleRespond(selectedCardIds[0], { action: 'slash', targetIndex: selectedTargets[0] })}>
                                使用【杀】
                            </button>
                            <button className="btn" onClick={() => handleRespond(undefined, { action: 'decline' })}>放弃</button>
                        </>
                    )}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.JUDGE_INTERVENE && (() => {
                        const responderView = gameState.generals[pendingResponse.targetGeneralIndex]
                        const zhugejin_huanshi_ownerIndex = pendingCtx(pendingResponse).zhugejin_huanshi_ownerIndex as number | undefined
                        const huanshiOwner = zhugejin_huanshi_ownerIndex !== undefined
                            ? gameState.generals[zhugejin_huanshi_ownerIndex] : undefined
                        const isZhangjiao = responderView?.generalId === 'zhangjiao'
                        const isHuanshi = !!huanshiOwner
                        const zhugejin_huanshi_stage = pendingCtx(pendingResponse).zhugejin_huanshi_stage as string | undefined
                        if (isHuanshi && zhugejin_huanshi_stage === 'ask') {
                            // 缓释第一步：诸葛瑾决定是否发动，牌由判定者挑
                            return (
                                <>
                                    <span className="skill-confirm-label">
                                        缓释：是否发动？发动后由判定者从你的手牌或装备区中选择一张替换判定牌
                                    </span>
                                    <button className="btn btn-skill"
                                        onClick={() => handleRespond(undefined, { action: 'activate' })}>发动</button>
                                    <button className="btn" onClick={() => handleRespond(undefined)}>不发动</button>
                                </>
                            )
                        }
                        return (
                            <>
                                <span className="skill-confirm-label">
                                    {isHuanshi
                                        ? `缓释：从【${GENERAL_NAMES[huanshiOwner.generalId] ?? huanshiOwner.generalId}】的手牌或装备区中选择一张替换判定牌`
                                        : isZhangjiao
                                            ? '鬼道：选一张黑色牌替换判定牌（手牌或装备区）'
                                            : '修改判定：选一张手牌替换'}
                                </span>
                                {isHuanshi ? (
                                    <div className="trick-pick-grid">
                                        {[
                                            ...(huanshiOwner.hand ?? []),
                                            ...Object.values(huanshiOwner.equip ?? {}).filter((c): c is Card => !!c),
                                        ].map((card: Card) => (
                                            <button key={card.id} className="btn btn-skill"
                                                onClick={() => handleRespond(card.id)}>
                                                {valueName(card.value)}{suitSymbol(card.suit)} {cardNameOf(card.name)}
                                            </button>
                                        ))}
                                    </div>
                                ) : (
                                    <button className="btn btn-skill" disabled={selectedCardIds.length === 0}
                                        onClick={() => handleRespond(selectedCardIds[0])}>替换判定牌</button>
                                )}
                                <button className="btn" onClick={() => handleRespond(undefined)}>放弃</button>
                            </>
                        )
                    })()}
                    {/* 雷击（张角）：选判定目标 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_LEIJI_TARGET && (
                        <>
                            <span className="skill-confirm-label">
                                雷击：点击一名其他角色作为判定者；♠造成2点雷电伤害，♣回复1点体力并造成1点雷电伤害
                            </span>
                            {selectedTargets.length > 0 && (
                                <button className="btn btn-skill"
                                    onClick={() => handleRespond(undefined, { targetIndex: selectedTargets[0] })}>
                                    确认雷击（{GENERAL_NAMES[generals[selectedTargets[0]]?.generalId ?? ''] ?? `角色${selectedTargets[0]}`}）
                                </button>
                            )}
                            <button className="btn"
                                onClick={() => handleRespond(undefined, { action: 'decline' })}>放弃</button>
                        </>
                    )}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_FANJIAN_SUIT && (
                        <>
                            <span className="skill-confirm-label">猜花色：</span>
                            <button className="btn btn-suit suit-spade" onClick={() => handleRespond(undefined, { suit: 'spade' })}>♠</button>
                            <button className="btn btn-suit suit-heart" onClick={() => handleRespond(undefined, { suit: 'heart' })}>♥</button>
                            <button className="btn btn-suit suit-club" onClick={() => handleRespond(undefined, { suit: 'club' })}>♣</button>
                            <button className="btn btn-suit suit-diamond" onClick={() => handleRespond(undefined, { suit: 'diamond' })}>♦</button>
                        </>
                    )}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_QICE_PICK && (() => {
                        // 妙弦②（阮瑀）复用奇策面板；借刀需要两个目标，这版面板只支持单目标，暂不开放
                        const isMiaoxian = pendingCtx(pendingResponse).skillId === 'ruanyu_miaoxian'
                        const qiceOptions: [string, string][] = [
                            ['draw_two', '无中生有'], ['duel', '决斗'], ['dismantle', '过河拆桥'],
                            ['steal', '顺手牵羊'], ['barbarians', '南蛮入侵'], ['arrows', '万箭齐发'],
                            ['peach_garden', '桃园结义'], ['harvest', '五谷丰登'], ['borrow_sword', '借刀杀人'],
                            ['fire_attack', '火攻'], ['iron_chain', '铁索连环'],
                        ]
                        const shown = isMiaoxian ? qiceOptions.filter(([action]) => action !== 'borrow_sword') : qiceOptions
                        return (
                            <>
                                <span className="skill-confirm-label">
                                    {isMiaoxian ? '妙弦：选择视为使用的普通锦囊：' : '奇策：选择视为使用的普通锦囊：'}
                                </span>
                                {shown.map(([action, label]) => (
                                    <button key={action} className="btn btn-skill"
                                        onClick={() => handleRespond(undefined, { action })}>{label}</button>
                                ))}
                            </>
                        )
                    })()}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_GANGLIE_CHOICE && (
                        <>
                            <span className="skill-confirm-label">刚烈发动，选择：</span>
                            <button className="btn btn-skill" disabled={selectedCardIds.length < 2}
                                onClick={() => handleRespond(undefined, { action: 'discard', cardIds: selectedCardIds.slice(0, 2) })}>
                                弃2张牌
                            </button>
                            <button className="btn btn-danger"
                                onClick={() => handleRespond(undefined, { action: 'damage' })}>受1伤</button>
                        </>
                    )}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_FANJIAN_CHOICE && (() => {
                        const fjSuit = pendingCtx(pendingResponse).zhouyu_fanjian_suit
                        const fjTarget = generals[pendingResponse.targetGeneralIndex]
                        const fjCount = fjTarget?.hand?.filter(c => c.suit === fjSuit).length ?? 0
                        return (
                            <>
                                <span className="skill-confirm-label">
                                    反间：弃置所有{(fjSuit === 'heart' || fjSuit === 'diamond') ? '红桃/方块' : '黑桃/梅花'}
                                    同花色手牌（当前{fjCount}张，至少两张），或失去1点体力：
                                </span>
                                <button className="btn btn-skill" disabled={fjCount < 2}
                                    onClick={() => handleRespond(undefined, { action: 'discard' })}>
                                    展示并弃同花色牌
                                </button>
                                <button className="btn btn-danger"
                                    onClick={() => handleRespond(undefined, { action: 'loseHp' })}>失去1点体力</button>
                            </>
                        )
                    })()}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_GANGLIE_TARGET && (
                        <>
                            <span className="skill-confirm-label">刚烈：选择一名敌方角色判定：</span>
                            {((pendingCtx(pendingResponse).candidateIndices as number[]) ?? []).map((idx: number) => (
                                <button key={idx} className="btn btn-skill"
                                    onClick={() => handleRespond(undefined, { targetIndex: idx })}>
                                    {generals[idx] ? (GENERAL_NAMES[generals[idx].generalId] ?? generals[idx].generalId) : `角色${idx}`}
                                </button>
                            ))}
                            <button className="btn" onClick={() => handleRespond(undefined, { action: 'decline' })}>放弃</button>
                        </>
                    )}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_DIANHU_TARGET && (
                        <>
                            <span className="skill-confirm-label">点虎：选择一名敌方角色获得“筹进”：</span>
                            {((pendingCtx(pendingResponse).candidateIndices as number[]) ?? []).map((idx: number) => (
                                <button key={idx} className="btn btn-skill"
                                    onClick={() => handleRespond(undefined, { targetIndex: idx })}>
                                    {generals[idx] ? (GENERAL_NAMES[generals[idx].generalId] ?? generals[idx].generalId) : `角色${idx}`}
                                </button>
                            ))}
                        </>
                    )}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_SHUOMENG_TARGET && (
                        <>
                            <span className="skill-confirm-label">说盟：选择拼点对象</span>
                            {((pendingCtx(pendingResponse).candidateIndices as number[]) ?? []).map((idx: number) => (
                                <button key={idx} className="btn btn-skill"
                                    onClick={() => handleRespond(undefined, { targetIndex: idx })}>
                                    {generals[idx] ? (GENERAL_NAMES[generals[idx].generalId] ?? generals[idx].generalId) : `角色${idx}`}
                                </button>
                            ))}
                            <button className="btn" onClick={() => handleRespond(undefined, { action: 'decline' })}>放弃</button>
                        </>
                    )}
                    {/* 说盟：选择拼点手牌 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_SHUOMENG_CARD && (
                        <>
                            <span className="skill-confirm-label">说盟：选择一张手牌拼点（点击手牌后确认）</span>
                            <button className="btn btn-skill" disabled={selectedCardIds.length === 0}
                                onClick={() => handleRespond(selectedCardIds[0])}>确认拼点</button>
                        </>
                    )}
                    {/* 秘计：选交牌对象 → 选牌 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_MIJI_GIVE && (() => {
                        const mctx = pendingCtx(pendingResponse)
                        if (mctx?.phase === 'target') {
                            return (
                                <>
                                    <span className="skill-confirm-label">秘计：选择将 {mctx.count} 张手牌交给谁</span>
                                    {((mctx.candidateIndices as number[]) ?? []).map((idx: number) => (
                                        <button key={idx} className="btn btn-skill"
                                            onClick={() => handleRespond(undefined, { targetIndex: idx })}>
                                            {generals[idx] ? (GENERAL_NAMES[generals[idx].generalId] ?? generals[idx].generalId) : `角色${idx}`}
                                        </button>
                                    ))}
                                    <button className="btn" onClick={() => handleRespond(undefined, { action: 'decline' })}>放弃</button>
                                </>
                            )
                        }
                        const count = Math.max(0, mctx?.count ?? 0)
                        const receiver = mctx?.receiverIndex !== undefined ? generals[mctx.receiverIndex] : undefined
                        const receiverName = receiver ? (GENERAL_NAMES[receiver.generalId] ?? receiver.generalId) : '目标'
                        return (
                            <>
                                <span className="skill-confirm-label">
                                    秘计：选择 {count} 张手牌交给【{receiverName}】（已选 {selectedCardIds.length}/{count}）
                                </span>
                                <button className="btn btn-skill" disabled={selectedCardIds.length !== count}
                                    onClick={() => handleRespond(undefined, { cardIds: selectedCardIds })}>确认交牌</button>
                                <button className="btn" onClick={() => handleRespond(undefined, { action: 'decline' })}>放弃</button>
                            </>
                        )
                    })()}
                    {/* 奇制：选择弃牌目标 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_QIZHI_TARGET && (() => {
                        const candidates = (pendingCtx(pendingResponse).candidateIndices as number[]) ?? []
                        return (
                            <>
                                <span className="skill-confirm-label">奇制：选择弃置谁的一张牌</span>
                                {candidates.map((idx: number) => (
                                    <button key={idx} className="btn btn-skill"
                                        onClick={() => handleRespond(undefined, { targetIndex: idx })}>
                                        {generals[idx] ? (GENERAL_NAMES[generals[idx].generalId] ?? generals[idx].generalId) : `角色${idx}`}
                                    </button>
                                ))}
                                <button className="btn" onClick={() => handleRespond(undefined, { action: 'decline' })}>放弃</button>
                            </>
                        )
                    })()}
                    {/* 进趋：选择弃置的手牌 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_JINQU_DISCARD && (() => {
                        const count = Math.max(0, pendingCtx(pendingResponse).discardCount ?? 0)
                        return (
                            <>
                                <span className="skill-confirm-label">
                                    进趋：选择 {count} 张手牌弃置（已选 {selectedCardIds.length}/{count}）
                                </span>
                                <button className="btn btn-skill" disabled={selectedCardIds.length !== count}
                                    onClick={() => handleRespond(undefined, { cardIds: selectedCardIds })}>确认弃牌</button>
                            </>
                        )
                    })()}
                    {/* 独锋：失去体力或废除装备栏 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_DUFENG_CHOICE && (() => {
                        const slots = (pendingCtx(pendingResponse).candidateSlots as string[]) ?? []
                        const slotNames: Record<string, string> = {
                            weapon: '武器栏', armor: '防具栏', plus_horse: '+1马栏', minus_horse: '-1马栏',
                        }
                        return (
                            <>
                                <span className="skill-confirm-label">独锋：选择至少一项</span>
                                <button className="btn btn-danger"
                                    onClick={() => handleRespond(undefined, { action: 'loseHp' })}>失去1点体力</button>
                                {slots.map(s => (
                                    <button key={s} className="btn btn-skill"
                                        onClick={() => handleRespond(undefined, { action: 'abolish', slot: s })}>
                                        废除{slotNames[s] ?? s}
                                    </button>
                                ))}
                                {slots.length > 0 && (
                                    <button className="btn btn-danger"
                                        onClick={() => handleRespond(undefined, { action: 'both', slot: slots[0] })}>
                                        两项都执行（废除{slotNames[slots[0]] ?? slots[0]}并失去1点体力）
                                    </button>
                                )}
                            </>
                        )
                    })()}
                    {/* 通用：技能选择目标（谦雅 / 旋风 / 弘援） */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_CHOOSE_TARGET && (() => {
                        const ctx = pendingCtx(pendingResponse)
                        const candidates = (ctx?.candidateIndices as number[]) ?? []
                        const multi = !!ctx?.multi
                        // 上一次询问选过的目标不跨询问复用：只认本次候选里的下标，
                        // 否则面板一打开就带着旧选择（弘援会直接显示“已选 2/2”）
                        const picked = selectedTargets.filter((i) => candidates.includes(i))
                        return (
                            <>
                                <span className="skill-confirm-label">
                                    {ctx?.skillName}：{ctx?.description ?? '选择目标'}
                                </span>
                                {candidates.map((idx: number) => {
                                    const name = generals[idx]
                                        ? (GENERAL_NAMES[generals[idx].generalId] ?? generals[idx].generalId)
                                        : `角色${idx}`
                                    const isPicked = picked.includes(idx)
                                    return (
                                        <button key={idx} className={`btn btn-skill ${isPicked ? 'selected' : ''}`}
                                            onClick={() => {
                                                if (!multi) {
                                                    emit.respond({ targetIndex: idx })
                                                    clearSelection()
                                                    return
                                                }
                                                toggleTargetSelection(idx)
                                            }}>
                                            {name}
                                        </button>
                                    )
                                })}
                                {multi && (() => {
                                    const maxPicks = Math.max(1, Number(ctx?.maxPicks ?? 2))
                                    return (
                                        <button className="btn btn-skill"
                                            disabled={picked.length === 0 || picked.length > maxPicks}
                                            onClick={() => {
                                                emit.respond({ targetIndices: picked.slice(0, maxPicks) })
                                                clearSelection()
                                            }}>
                                            确认（已选 {picked.length}/{maxPicks}）
                                        </button>
                                    )
                                })()}
                                {!ctx?.mandatory && (
                                    <button className="btn"
                                        onClick={() => handleRespond(undefined, { action: 'decline' })}>放弃</button>
                                )}
                            </>
                        )
                    })()}
                    {/* 通用：选择交给指定角色的手牌 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_GIVE_CARDS && (() => {
                        const gctx = pendingCtx(pendingResponse)
                        const receiver = gctx?.toIndex !== undefined ? generals[gctx.toIndex] : undefined
                        const receiverName = receiver
                            ? (GENERAL_NAMES[receiver.generalId] ?? receiver.generalId)
                            : '目标'
                        const need = Math.max(0, gctx?.count ?? 0)
                        return (
                            <>
                                <span className="skill-confirm-label">
                                    {gctx?.skillName}：选择{need > 0 ? ` ${need} ` : '任意'}张牌交给【{receiverName}】（已选 {selectedCardIds.length}）
                                </span>
                                <button className="btn btn-skill"
                                    disabled={selectedCardIds.length === 0 || (need > 0 && selectedCardIds.length !== need)}
                                    onClick={() => handleRespond(undefined, { cardIds: selectedCardIds })}>确认交牌</button>
                                {!gctx?.mandatory && (
                                    <button className="btn"
                                        onClick={() => handleRespond(undefined, { action: 'decline' })}>放弃</button>
                                )}
                            </>
                        )
                    })()}
                    {/* 通用：选择自己的一张牌 */}
                    {/* 纵玄（界虞翻）：把因弃置进入弃牌堆的牌置于牌堆顶 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_PICK_CARD
                        && ['yufan_zongxuan', 'yufan_jie_zongxuan'].includes(pendingCtx(pendingResponse).skillId ?? '') && (() => {
                        const ids: string[] = pendingCtx(pendingResponse).candidateCardIds ?? []
                        const choices = discardPile.filter((c: Card) => ids.includes(c.id))
                        const toggle = (id: string) => setZongxuanPicked((prev) => prev.includes(id)
                            ? prev.filter((x) => x !== id)
                            : [...prev, id])
                        return (
                            <>
                                <span className="skill-confirm-label">
                                    纵玄：选择置于牌堆顶的牌（已选 {zongxuanPicked.length} 张）
                                </span>
                                {choices.map((card: Card) => (
                                    <button key={card.id}
                                        className={`btn ${zongxuanPicked.includes(card.id) ? 'btn-skill' : 'btn-secondary'}`}
                                        style={{ margin: '2px', fontSize: '12px' }}
                                        onClick={() => toggle(card.id)}>
                                        {valueName(card.value)}{suitSymbol(card.suit)} {cardNameOf(card.name)}
                                    </button>
                                ))}
                                <button className="btn btn-skill" disabled={zongxuanPicked.length === 0}
                                    onClick={() => {
                                        handleRespond(undefined, { cardIds: zongxuanPicked })
                                        setZongxuanPicked([])
                                    }}>
                                    置于牌堆顶
                                </button>
                                <button className="btn" onClick={() => {
                                    setZongxuanPicked([])
                                    handleRespond(undefined, { action: 'decline' })
                                }}>放弃</button>
                            </>
                        )
                    })()}
                    {/* 竭逐（朱绩）：弃置数量由「全场唯一手牌数」决定，弃哪几张由玩家选 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_PICK_CARD
                        && pendingCtx(pendingResponse).skillId === 'zhuji_jiezhu' && (() => {
                        const count = Math.max(0, Number(pendingCtx(pendingResponse).count ?? 0))
                        return (
                            <>
                                <span className="skill-confirm-label">
                                    竭逐：选择 {count} 张手牌弃置（已选 {selectedCardIds.length}/{count}）
                                </span>
                                <button className="btn btn-skill" disabled={selectedCardIds.length !== count}
                                    onClick={() => {
                                        handleRespond(undefined, { cardIds: selectedCardIds })
                                        clearSelection()
                                    }}>
                                    确认弃牌
                                </button>
                            </>
                        )
                    })()}
                    {/* 金烬（谋戏志才）：从本回合弃牌堆移出不同花色的牌 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_PICK_CARD
                        && pendingCtx(pendingResponse).skillId === 'xizhicai_mou_jinjin_pick' && (() => {
                        const jctx = pendingCtx(pendingResponse)
                        const ids: string[] = jctx.candidateCardIds ?? []
                        const choices = discardPile.filter((c: Card) => ids.includes(c.id))
                        const maxPicks = Math.max(1, Number(jctx.maxPicks ?? 1))
                        const selectedCards = choices.filter((c: Card) => jinjinPicked.includes(c.id))
                        const toggle = (card: Card) => setJinjinPicked((prev) => {
                            if (prev.includes(card.id)) return prev.filter((x) => x !== card.id)
                            if (prev.length >= maxPicks) return prev
                            const chosen = choices.filter((c: Card) => prev.includes(c.id))
                            if (chosen.some((c: Card) => c.suit === card.suit)) return prev
                            return [...prev, card.id]
                        })
                        return (
                            <>
                                <span className="skill-confirm-label">
                                    金烬：移出本回合弃牌堆中不同花色的牌
                                    {jctx.xizhicai_mou_jinjin_name ? `（视为【${jctx.xizhicai_mou_jinjin_name}】）` : ''}
                                    （已选 {jinjinPicked.length}/{maxPicks} 张）
                                </span>
                                {choices.map((card: Card) => {
                                    const selected = jinjinPicked.includes(card.id)
                                    const suitTaken = !selected
                                        && selectedCards.some((c: Card) => c.suit === card.suit)
                                    return (
                                        <button key={card.id}
                                            className={`btn ${selected ? 'btn-skill' : 'btn-secondary'}`}
                                            style={{ margin: '2px', fontSize: '12px' }}
                                            disabled={suitTaken || (!selected && jinjinPicked.length >= maxPicks)}
                                            onClick={() => toggle(card)}>
                                            {valueName(card.value)}{suitSymbol(card.suit)} {cardNameOf(card.name)}
                                        </button>
                                    )
                                })}
                                <button className="btn btn-skill" disabled={jinjinPicked.length === 0}
                                    onClick={() => {
                                        handleRespond(undefined, { cardIds: jinjinPicked })
                                        setJinjinPicked([])
                                    }}>
                                    移出并视为使用
                                </button>
                                <button className="btn" onClick={() => {
                                    setJinjinPicked([])
                                    handleRespond(undefined, { action: 'decline' })
                                }}>放弃</button>
                            </>
                        )
                    })()}
                    {/* 眩惑（法正）：同阵营手牌可见，直接挑选获得的牌 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_PICK_CARD
                        && pendingCtx(pendingResponse).skillId === 'fazheng_xuanhuo_gain' && (() => {
                        const ctx = pendingCtx(pendingResponse)
                        const from = generals[ctx.xuanhuoFromIndex as number]
                        const ids: string[] = ctx.candidateCardIds ?? []
                        const fromCards = [
                            ...(from?.hand ?? []),
                            ...Object.values(from?.equip ?? {}).filter(Boolean),
                        ] as Card[]
                        const visible = fromCards.filter((c) => ids.includes(c.id))
                        const need = Math.max(1, ctx.count ?? 1)
                        const toggle = (id: string) => setXuanhuoPicked((prev) => prev.includes(id)
                            ? prev.filter((x) => x !== id)
                            : (prev.length >= need ? prev : [...prev, id]))
                        return (
                            <>
                                <span className="skill-confirm-label">
                                    眩惑：从【{from ? (GENERAL_NAMES[from.generalId] ?? from.generalId) : '?'}】处选择至多 {need} 张牌获得（已选 {xuanhuoPicked.length} 张）
                                </span>
                                {visible.map((card: Card) => (
                                    <button key={card.id}
                                        className={`btn ${xuanhuoPicked.includes(card.id) ? 'btn-skill' : 'btn-secondary'}`}
                                        style={{ margin: '2px', fontSize: '12px' }}
                                        onClick={() => toggle(card.id)}>
                                        {valueName(card.value)}{suitSymbol(card.suit)} {cardNameOf(card.name)}
                                    </button>
                                ))}
                                <button className="btn btn-skill" disabled={xuanhuoPicked.length === 0}
                                    onClick={() => {
                                        handleRespond(undefined, { cardIds: xuanhuoPicked.slice(0, need) })
                                        setXuanhuoPicked([])
                                    }}>
                                    确认获得
                                </button>
                                <button className="btn" onClick={() => {
                                    setXuanhuoPicked([])
                                    handleRespond(undefined, { action: 'decline' })
                                }}>放弃</button>
                            </>
                        )
                    })()}
                    {/* 铁骑（谋马超）：双黑时「你获得其一张牌」由马超挑，候选在目标手里 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_PICK_CARD
                        && pendingCtx(pendingResponse).skillId === 'machao_mou_tieqi_gain' && (() => {
                        const ctx = pendingCtx(pendingResponse)
                        const victim = generals[ctx.machao_mou_tieqi_victimIndex as number]
                        const ids: string[] = ctx.candidateCardIds ?? []
                        const choices = (victim?.hand ?? []).filter((c: Card) => ids.includes(c.id))
                        return (
                            <>
                                <span className="skill-confirm-label">
                                    铁骑：选择【{victim ? (GENERAL_NAMES[victim.generalId] ?? victim.generalId) : '?'}】的一张手牌获得
                                </span>
                                {choices.map((card: Card) => (
                                    <button key={card.id} className="btn btn-skill"
                                        style={{ margin: '2px', fontSize: '12px' }}
                                        onClick={() => handleRespond(undefined, { cardIds: [card.id] })}>
                                        {valueName(card.value)}{suitSymbol(card.suit)} {cardNameOf(card.name)}
                                    </button>
                                ))}
                            </>
                        )
                    })()}
                    {/* 强识（界张松）：观看手牌后展示其中一张 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_PICK_CARD
                        && pendingCtx(pendingResponse).skillId === 'zhangsong_qiangshi' && (() => {
                        const ctx = pendingCtx(pendingResponse)
                        const victim = generals[ctx.zhangsong_qiangshi_victimIndex as number]
                        const ids: string[] = ctx.candidateCardIds ?? []
                        const shownCards = (victim?.hand ?? []).filter((c: Card) => ids.includes(c.id))
                        return (
                            <>
                                <span className="skill-confirm-label">
                                    强识：观看【{victim ? (GENERAL_NAMES[victim.generalId] ?? victim.generalId) : '?'}】的手牌，选择其中一张展示
                                </span>
                                {shownCards.map((card: Card) => (
                                    <button key={card.id} className="btn btn-skill"
                                        style={{ margin: '2px', fontSize: '12px' }}
                                        onClick={() => handleRespond(undefined, { cardIds: [card.id] })}>
                                        {valueName(card.value)}{suitSymbol(card.suit)} {cardNameOf(card.name)}
                                    </button>
                                ))}
                            </>
                        )
                    })()}
                    {/* 登锋（谋张辽）：选择目标装备区里至多两张牌，令其获得之 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_PICK_CARD
                        && pendingCtx(pendingResponse).skillId === 'zhangliao_mou_dengfeng_pick' && (() => {
                        const dctx = pendingCtx(pendingResponse)
                        const dTargetIdx = dctx.dengfengTargetIndex as number | undefined
                        const dTarget = dTargetIdx === undefined ? undefined : gameState.generals[dTargetIdx]
                        const ids = (dctx.candidateCardIds ?? []) as string[]
                        const choices = (dTarget ? (Object.values(dTarget.equip ?? {}).filter(Boolean) as Card[]) : [])
                            .filter(c => ids.includes(c.id))
                        const max = Math.max(1, Number(dctx.count ?? 1))
                        const toggle = (id: string) => setDengfengPicked(prev => prev.includes(id)
                            ? prev.filter(x => x !== id)
                            : (prev.length >= max ? prev : [...prev, id]))
                        return (
                            <>
                                <span className="skill-confirm-label">
                                    登锋：选择【{dTarget ? (GENERAL_NAMES[dTarget.generalId] ?? dTarget.generalId) : '?'}】装备区里至多 {max} 张牌，令其获得之（已选 {dengfengPicked.length} 张）
                                </span>
                                {choices.map((card: Card) => (
                                    <button key={card.id}
                                        className={`btn ${dengfengPicked.includes(card.id) ? 'btn-skill' : 'btn-secondary'}`}
                                        style={{ margin: '2px', fontSize: '12px' }}
                                        onClick={() => toggle(card.id)}>
                                        {cardNameOf(card.name)}
                                    </button>
                                ))}
                                <button className="btn btn-skill" disabled={dengfengPicked.length === 0}
                                    onClick={() => {
                                        handleRespond(undefined, { cardIds: dengfengPicked.slice(0, max) })
                                        setDengfengPicked([])
                                    }}>确认</button>
                                <button className="btn" onClick={() => {
                                    setDengfengPicked([])
                                    handleRespond(undefined, { action: 'decline' })
                                }}>放弃</button>
                            </>
                        )
                    })()}
                    {/* 分敌（闪朱儁）：展示目标手牌，以背面朝上的悬浮窗呈现，点选后确认 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_PICK_CARD
                        && pendingCtx(pendingResponse).skillId === 'zhujun_shan_fendi_pick' && (() => {
                        const fctx = pendingCtx(pendingResponse)
                        const fIdx = fctx.zhujun_shan_fendi_targetIndex as number | undefined
                        const fTarget = fIdx === undefined ? undefined : gameState.generals[fIdx]
                        const fIds = (fctx.candidateCardIds ?? []) as string[]
                        const fMax = Math.max(1, Math.min(Number(fctx.count ?? 1), fIds.length))
                        const fPicked = selectedCardIds.filter(id => fIds.includes(id))
                        const fName = fTarget ? (GENERAL_NAMES[fTarget.generalId] ?? fTarget.generalId) : '目标'
                        const toggle = (id: string) => setSelection({
                            selectedCardIds: fPicked.includes(id)
                                ? fPicked.filter(x => x !== id)
                                : (fPicked.length >= fMax ? fPicked : [...fPicked, id]),
                        })
                        // 面板挂在行动坞里会被 backdrop-filter 压成行动坞大小，浮层挂到 body
                        return createPortal(
                            <div className="arrange-overlay">
                                <div className="arrange-board fendi-board">
                                    <div className="arrange-title">
                                        分敌：展示【{fName}】的手牌（背面朝上，已选 {fPicked.length}/{fMax}）
                                    </div>
                                    <div className="fendi-cards">
                                        {fIds.map((id, idx) => (
                                            <button key={id}
                                                className={`fendi-card ${fPicked.includes(id) ? 'picked' : ''}`}
                                                title="点选这张（背面朝上，看不到牌面）"
                                                onClick={() => toggle(id)}>
                                                <span className="fendi-card-mark">杀</span>
                                                <span className="fendi-card-no">{idx + 1}</span>
                                            </button>
                                        ))}
                                    </div>
                                    <div className="fendi-foot">
                                        <button className="btn btn-secondary"
                                            onClick={() => {
                                                setSelection({ selectedCardIds: [] })
                                                emit.respond({ action: 'decline' })
                                            }}>不展示</button>
                                        <button className="btn btn-skill" disabled={fPicked.length === 0}
                                            onClick={() => {
                                                emit.respond({ cardIds: fPicked.slice(0, fMax) })
                                                setSelection({ selectedCardIds: [] })
                                            }}>确认展示</button>
                                    </div>
                                </div>
                            </div>,
                            document.body,
                        )
                    })()}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_PICK_CARD
                        && pendingCtx(pendingResponse).skillId !== 'fazheng_xuanhuo_gain'
                        && pendingCtx(pendingResponse).skillId !== 'xizhicai_mou_jinjin_pick'
                        && pendingCtx(pendingResponse).skillId !== 'zhangsong_qiangshi'
                        && pendingCtx(pendingResponse).skillId !== 'zhangliao_mou_dengfeng_pick'
                        && pendingCtx(pendingResponse).skillId !== 'machao_mou_tieqi_gain'
                        && pendingCtx(pendingResponse).skillId !== 'zhujun_shan_fendi_pick'
                        && !['yufan_zongxuan', 'yufan_jie_zongxuan'].includes(pendingCtx(pendingResponse).skillId ?? '') && (() => {
                        const pctx = pendingCtx(pendingResponse)
                        const need = Math.max(1, pctx?.count ?? 1)
                        const minNeed = Math.max(1, Math.min(need, Number(pctx?.minCount ?? 1)))
                        const candidates: string[] = pctx?.candidateCardIds ?? []
                        const picker = gameState.generals[pendingResponse.targetGeneralIndex]
                        const equipSlots = ['weapon', 'armor', 'plus_horse', 'minus_horse'] as const
                        const equipChoices = pctx?.allowEquip
                            ? equipSlots.map(slot => ({ slot, card: picker?.equip?.[slot] })).filter(e => !!e.card)
                            : []
                        const equipPickedIds = equipChoices
                            .filter(e => selectedEquipSlots.includes(e.slot))
                            .map(e => e.card!.id)
                        const picked = [
                            ...(candidates.length > 0
                                ? selectedCardIds.filter((id: string) => candidates.includes(id))
                                : selectedCardIds),
                            ...equipPickedIds,
                        ]
                        const countOk = pctx?.exactCount
                            ? picked.length === need
                            : picked.length >= minNeed && picked.length <= need
                        return (
                            <>
                                <span className="skill-confirm-label">
                                    {pctx?.skillName}：{pctx?.description ?? '选择一张牌'}
                                    {(pctx?.exactCount || minNeed > 1)
                                        ? `（${pctx?.exactCount ? `需选 ${need} 张` : `至少 ${minNeed} 张，至多 ${need} 张`}，已选 ${picked.length}）`
                                        : (need > 1
                                            ? `（至多 ${need} 张，已选 ${picked.length}）`
                                            : (candidates.length > 0 && !pctx?.allowEquip ? '（点击手牌后确认）' : '（点击手牌或装备后确认）'))}
                                </span>
                                {equipChoices.map(({ slot, card }) => (
                                    <button key={slot}
                                        className={`btn ${selectedEquipSlots.includes(slot) ? 'btn-skill' : 'btn-secondary'}`}
                                        onClick={() => setSelectedEquipSlots(prev =>
                                            prev.includes(slot) ? prev.filter(s => s !== slot) : [...prev, slot])}>
                                        装备：{cardNameOf(card!.name)}
                                    </button>
                                ))}
                                <button className="btn btn-skill" disabled={!countOk}
                                    onClick={() => {
                                        handleRespond(undefined, { cardIds: picked.slice(0, need) })
                                        setSelectedEquipSlots([])
                                    }}>确认</button>
                                <button className="btn"
                                    onClick={() => handleRespond(undefined, { action: 'decline' })}>放弃</button>
                            </>
                        )
                    })()}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_QIANXI_PICK && (() => {
                        return (
                            <>
                                <span className="skill-confirm-label">
                                    潜袭：选择1张手牌展示（已选{selectedCardIds.length}张）
                                </span>
                                <button className="btn btn-skill" disabled={selectedCardIds.length !== 1}
                                    onClick={() => handleRespond(undefined, { cardIds: selectedCardIds.slice(0, 1) })}>展示</button>
                                <button className="btn" onClick={() => handleRespond(undefined, { cardId: 'decline' })}>放弃</button>
                            </>
                        )
                    })()}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_YIJI_DISTRIBUTE && (() => {
                        const remaining = pendingCtx(pendingResponse).remaining ?? 0
                        const guojia_yiji_cardIds = pendingCtx(pendingResponse).guojia_yiji_cardIds as string[] ?? []
                        // 界郭嘉遗计是「至多两张手牌」，任意手牌都能给；经典郭嘉只能给刚观看的两张
                        const anyHand = pendingCtx(pendingResponse).guojia_yiji_anyHand === true
                        const validSelected = anyHand
                            ? selectedCardIds
                            : selectedCardIds.filter(id => guojia_yiji_cardIds.includes(id))
                        return (
                            <>
                                <span className="skill-confirm-label">
                                    遗计：选择手牌分给一名角色（剩余{remaining}张，已选{validSelected.length}张）
                                </span>
                                <button className="btn btn-skill"
                                    disabled={validSelected.length === 0 || validSelected.length > remaining
                                        || selectedTargets.length === 0}
                                    onClick={() => emit.respond({
                                        cardIds: validSelected,
                                        targetIndex: selectedTargets[0],
                                    })}>
                                    分配{validSelected.length}张给选定角色
                                </button>
                                <button className="btn"
                                    onClick={() => handleRespond(undefined)}>跳过（保留剩余牌）</button>
                            </>
                        )
                    })()}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_LUANWU_PICK_TARGET && (
                        <>
                            <span className="skill-confirm-label">选择杀的目标：</span>
                            {(pendingCtx(pendingResponse).candidateIndices as number[] || []).map((idx: number) => (
                                <button key={idx} className="btn btn-skill"
                                    onClick={() => handleRespond(undefined, { targetIndex: idx })}>
                                    {generals[idx] ? (GENERAL_NAMES[generals[idx].generalId] ?? generals[idx].generalId) : `角色${idx}`}
                                </button>
                            ))}
                        </>
                    )}
                    {/* 乱武②（界贾诩）：结算结束后视为使用一张无距离限制的【杀】 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_LUANWU_EXTRA_SLASH && (
                        <>
                            <span className="skill-confirm-label">乱武：视为使用一张无距离限制的【杀】，选择目标</span>
                            {(pendingCtx(pendingResponse).candidateIndices as number[] || []).map((idx: number) => (
                                <button key={idx} className="btn btn-skill"
                                    onClick={() => handleRespond(undefined, { targetIndex: idx })}>
                                    {generals[idx] ? (GENERAL_NAMES[generals[idx].generalId] ?? generals[idx].generalId) : `角色${idx}`}
                                </button>
                            ))}
                            <button className="btn btn-secondary"
                                onClick={() => handleRespond(undefined, { action: 'decline' })}>
                                放弃
                            </button>
                        </>
                    )}
                    {/* 五谷丰登选牌 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.HARVEST_PICK && (
                        <>
                            <span className="skill-confirm-label">从五谷丰登中选一张牌：</span>
                            <div className="harvest-pool">
                                {(gameState.harvestPool ?? []).map(card => (
                                    <PlayingCard key={card.id} card={card} selected={false}
                                        onClick={() => handleRespond(card.id)}
                                        onTooltipEnter={(e) => { const c = cardTooltipContent(card.name); if (c) tooltipEnter(e, c) }}
                                        onTooltipMove={tooltipMove}
                                        onTooltipLeave={tooltipLeave}
                                    />
                                ))}
                            </div>
                        </>
                    )}
                    {/* 无懈可击已迁移到独立面板 */}
                    {/* 借刀杀人：出杀或交武器 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.BORROW_SWORD_RESPONSE && (
                        <>
                            <span className="skill-confirm-label">借刀杀人：出杀或交出武器</span>
                            <button className="btn btn-skill" disabled={selectedCardIds.length === 0}
                                onClick={() => handleRespond(selectedCardIds[0])}>
                                出杀
                            </button>
                            {(() => {
                                const bg = generals[pendingResponse.targetGeneralIndex]
                                const hasXf = (getGeneralById(bg?.generalId ?? '')?.skills
                                    .some(s => s.id === 'pengyang_xiaofan') ?? false)
                                    && bg?.xiaofanDisabledTurn !== gameState.turnSerial
                                if (!hasXf) return null
                                return (
                                    <button className="btn btn-skill"
                                        title="观看牌堆底，取一张可用的【杀】"
                                        onClick={() => handleRespond(undefined, { action: 'xiaofan' })}>
                                        嚣翻（观看牌堆底取杀）
                                    </button>
                                )
                            })()}
                            <button className="btn btn-secondary"
                                onClick={() => handleRespond(undefined)}>
                                交出武器
                            </button>
                        </>
                    )}
                    {/* 突袭：选角色 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_TUXI_CHOOSE && (() => {
                        const remaining = pendingCtx(pendingResponse).remainingPicks ?? 2
                        return (
                            <>
                                <span className="skill-confirm-label">
                                    突袭：选择至多{remaining}名有手牌的角色（已选{selectedTargets.length}名）
                                </span>
                                {selectedTargets.length > 0 && (
                                    <button className="btn btn-skill"
                                        onClick={() => emit.respond({ targetIndices: selectedTargets })}>
                                        确认突袭（{selectedTargets.length}名）
                                    </button>
                                )}
                                <button className="btn" onClick={() => handleRespond(undefined)}>结束突袭</button>
                            </>
                        )
                    })()}
                    {/* 神速：选目标 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_SHENSU_TARGET && (
                        <>
                            <span className="skill-confirm-label">神速：选择杀的目标（点击角色区域）</span>
                            {selectedTargets.length > 0 && (
                                <button className="btn btn-skill"
                                    onClick={() => emit.respond({ targetIndex: selectedTargets[0] })}>
                                    确认
                                </button>
                            )}
                        </>
                    )}
                    {/* 神速二：选弃装备 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_SHENSU_EQUIP && (() => {
                        const myGen = gameState.generals[pendingResponse.targetGeneralIndex]
                        return (
                            <>
                                <span className="skill-confirm-label">神速二：选择弃一张装备牌（已装备或手牌）</span>
                                {myGen?.equip?.weapon && (
                                    <button className="btn btn-skill" onClick={() => emit.respond({ action: 'weapon' })}>武器</button>
                                )}
                                {myGen?.equip?.armor && (
                                    <button className="btn btn-skill" onClick={() => emit.respond({ action: 'armor' })}>防具</button>
                                )}
                                {myGen?.equip?.plus_horse && (
                                    <button className="btn btn-skill" onClick={() => emit.respond({ action: 'plus_horse' })}>+1马</button>
                                )}
                                {myGen?.equip?.minus_horse && (
                                    <button className="btn btn-skill" onClick={() => emit.respond({ action: 'minus_horse' })}>-1马</button>
                                )}
                                <button className="btn btn-secondary"
                                    disabled={selectedCardIds.length === 0}
                                    onClick={() => emit.respond({ cardId: selectedCardIds[0] })}>
                                    弃选中的手牌装备
                                </button>
                            </>
                        )
                    })()}
                    {/* 英魂弃牌：选手牌/装备 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_YINGHUN_DISCARD && (() => {
                        const ctx = pendingCtx(pendingResponse)
                        const discardCount = ctx.discardCount ?? 1
                        const myGen = gameState.generals[pendingResponse.targetGeneralIndex]
                        const totalSelected = selectedCardIds.length + selectedEquipSlots.length
                        const toggleEquip = (slot: string) => {
                            setSelectedEquipSlots(prev =>
                                prev.includes(slot) ? prev.filter(s => s !== slot) : [...prev, slot]
                            )
                        }
                        return (
                            <>
                                <span className="skill-confirm-label">英魂弃牌：选{discardCount}张（已选{totalSelected}）</span>
                                {myGen?.equip?.weapon && (
                                    <button className={`btn ${selectedEquipSlots.includes('weapon') ? 'btn-skill' : 'btn-secondary'}`}
                                        onClick={() => toggleEquip('weapon')}>武器</button>
                                )}
                                {myGen?.equip?.armor && (
                                    <button className={`btn ${selectedEquipSlots.includes('armor') ? 'btn-skill' : 'btn-secondary'}`}
                                        onClick={() => toggleEquip('armor')}>防具</button>
                                )}
                                {myGen?.equip?.plus_horse && (
                                    <button className={`btn ${selectedEquipSlots.includes('plus_horse') ? 'btn-skill' : 'btn-secondary'}`}
                                        onClick={() => toggleEquip('plus_horse')}>+1马</button>
                                )}
                                {myGen?.equip?.minus_horse && (
                                    <button className={`btn ${selectedEquipSlots.includes('minus_horse') ? 'btn-skill' : 'btn-secondary'}`}
                                        onClick={() => toggleEquip('minus_horse')}>-1马</button>
                                )}
                                <button className="btn btn-skill" disabled={totalSelected !== discardCount}
                                    onClick={() => {
                                        emit.respond({ cardIds: selectedCardIds, equipSlots: selectedEquipSlots })
                                        setSelectedEquipSlots([])
                                    }}>
                                    确认弃牌
                                </button>
                            </>
                        )
                    })()}
                    {/* 反馈 / 利驭：选来源的牌 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_FANKUI_PICK && (() => {
                        const ctx = pendingCtx(pendingResponse)
                        const src = gameState.generals[ctx.sourceGeneralIndex ?? -1]
                        const lvbu_liyu_triggered = !!ctx.lvbu_liyu_triggered
                        return (
                            <>
                                <span className="skill-confirm-label">{lvbu_liyu_triggered ? '利驭' : '反馈'}：选择获取来源的一张牌</span>
                                {src && (src.handCount ?? 0) > 0 && (
                                    <button className="btn btn-secondary" onClick={() => {
                                        // 随机选一张手牌ID（客户端不知道具体哪张）
                                        emit.respond({ cardId: '__random_hand__' })
                                    }}>手牌(随机{src.handCount ?? '?'}张)</button>
                                )}
                                {src?.equip?.weapon && (
                                    <button className="btn btn-skill" onClick={() => emit.respond({ cardId: src.equip.weapon!.id })}>武器</button>
                                )}
                                {src?.equip?.armor && (
                                    <button className="btn btn-skill" onClick={() => emit.respond({ cardId: src.equip.armor!.id })}>防具</button>
                                )}
                                {src?.equip?.plus_horse && (
                                    <button className="btn btn-skill" onClick={() => emit.respond({ cardId: src.equip.plus_horse!.id })}>+1马</button>
                                )}
                                {src?.equip?.minus_horse && (
                                    <button className="btn btn-skill" onClick={() => emit.respond({ cardId: src.equip.minus_horse!.id })}>-1马</button>
                                )}
                                {lvbu_liyu_triggered && (src?.judgeZone ?? []).map((c: any) => (
                                    <button key={c.id} className="btn btn-skill"
                                        onClick={() => emit.respond({ cardId: c.id })}>
                                        判定区·{cardNameOf(c.name)}
                                    </button>
                                ))}
                            </>
                        )
                    })()}
                    {/* 尚义：观看目标手牌并选一张获得 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_SHANGYI_PICK && (() => {
                        const ctx = pendingCtx(pendingResponse)
                        const cards = ctx.jiangqin_shangyi_cards ?? []
                        return (
                            <>
                                <span className="skill-confirm-label">尚义：选择获得目标的一张手牌</span>
                                {cards.map((c) => (
                                    <button key={c.id} className="btn btn-skill"
                                        onClick={() => emit.respond({ cardId: c.id })}>
                                        {cardNameOf(c.name)}
                                    </button>
                                ))}
                            </>
                        )
                    })()}
                    {/* 观星/罪论：独立图层排列牌堆顶/底，拖拽调整顺序 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_GUANXING_ARRANGE && (() => {
                        const ctx = pendingCtx(pendingResponse)
                        const allCards = ctx.guanxingCards ?? []
                        const allCardIds = allCards.map((c) => c.id)
                        // 初始化：如果 guanxingTop/Bottom 为空或包含上一轮的旧 ID，重新初始化
                        const allAssigned = [...guanxingTop, ...guanxingBottom]
                        const hasStaleIds = allAssigned.length > 0 && !allAssigned.every(id => allCardIds.includes(id))
                        if (hasStaleIds || (allAssigned.length === 0 && allCards.length > 0)) {
                            // 延迟设置以避免渲染中 setState
                            setTimeout(() => {
                                setGuanxingTop(allCardIds)
                                setGuanxingBottom([])
                            }, 0)
                        }
                        const cardText = (id: string) => {
                            const c = allCards.find((x: any) => x.id === id)
                            if (!c) return id
                            return `${suitSymbol(c.suit)}${valueName(c.value)} ${cardNameOf(c.name)}`
                        }
                        const moveCard = (id: string, target: 'top' | 'bottom', index: number) => {
                            const fromIdx = (target === 'top' ? guanxingTop : guanxingBottom).indexOf(id)
                            const top = guanxingTop.filter(x => x !== id)
                            const bottom = guanxingBottom.filter(x => x !== id)
                            const list = target === 'top' ? top : bottom
                            let at = index
                            if (fromIdx !== -1 && fromIdx < index) at -= 1
                            at = Math.max(0, Math.min(at, list.length))
                            list.splice(at, 0, id)
                            setGuanxingTop(top)
                            setGuanxingBottom(bottom)
                        }
                        const dropOn = (target: 'top' | 'bottom') => ({
                            onDragOver: (e: React.DragEvent) => e.preventDefault(),
                            onDrop: (e: React.DragEvent) => {
                                e.preventDefault()
                                if (arrangeDragId) {
                                    moveCard(arrangeDragId, target, target === 'top' ? guanxingTop.length : guanxingBottom.length)
                                }
                                setArrangeDragId(null)
                            },
                        })
                        const total = guanxingTop.length + guanxingBottom.length
                        const allPlaced = total === allCards.length && allCards.length > 0
                        const topLabel = (ctx.guanxingTopLabel as string | undefined) ?? '牌堆顶（先摸到）'
                        const bottomLabel = (ctx.guanxingBottomLabel as string | undefined) ?? '牌堆底'
                        const title = ctx.mode === 'zuilun' ? '罪论 — 排列观看的牌' : '观星 — 排列牌堆顶/底'
                        const column = (target: 'top' | 'bottom', label: string) => {
                            const list = target === 'top' ? guanxingTop : guanxingBottom
                            return (
                                <div className={`arrange-col ${target}`} {...dropOn(target)}>
                                    <div className="arrange-col-head">{label}</div>
                                    {list.map((id, idx) => (
                                        <div key={id} draggable
                                            className={`arrange-card ${arrangeDragId === id ? 'dragging' : ''}`}
                                            onDragStart={() => setArrangeDragId(id)}
                                            onDragEnd={() => setArrangeDragId(null)}
                                            onDragOver={(e) => e.preventDefault()}
                                            onDrop={(e) => {
                                                e.preventDefault()
                                                e.stopPropagation()
                                                if (arrangeDragId) moveCard(arrangeDragId, target, idx)
                                                setArrangeDragId(null)
                                            }}>
                                            <span className="arrange-card-index">{idx + 1}</span>
                                            <span className="arrange-card-text">{cardText(id)}</span>
                                            <button className="btn btn-secondary" style={{ fontSize: '12px', padding: '3px 9px' }}
                                                onClick={() => moveCard(id, target === 'top' ? 'bottom' : 'top',
                                                    target === 'top' ? guanxingBottom.length : guanxingTop.length)}>
                                                {target === 'top' ? '→底' : '→顶'}
                                            </button>
                                        </div>
                                    ))}
                                    {list.length === 0 && (
                                        <div className="arrange-drop-hint">
                                            {target === 'top' ? '拖到这里即置于牌堆顶' : '拖到这里即置于牌堆底'}
                                        </div>
                                    )}
                                </div>
                            )
                        }
                        // 面板原本挂在行动坞（.action-btns.action-dock）里，而行动坞带 transform / backdrop-filter，
                        // 会给 position:fixed 的后代生成包含块，浮层被压成行动坞那么大；挂到 body 才能拿到整屏尺寸
                        return createPortal(
                            <div className="arrange-overlay">
                                <div className="arrange-board"
                                    style={{ transform: `translate(${arrangeOffset.x}px, ${arrangeOffset.y}px)` }}>
                                    <div className="arrange-title"
                                        title="按住标题可拖动面板"
                                        onMouseDown={(e) => {
                                            const startX = e.clientX
                                            const startY = e.clientY
                                            const base = { ...arrangeOffset }
                                            const onMove = (ev: MouseEvent) => setArrangeOffset({
                                                x: base.x + ev.clientX - startX,
                                                y: base.y + ev.clientY - startY,
                                            })
                                            const onUp = () => {
                                                document.removeEventListener('mousemove', onMove)
                                                document.removeEventListener('mouseup', onUp)
                                            }
                                            document.addEventListener('mousemove', onMove)
                                            document.addEventListener('mouseup', onUp)
                                        }}>
                                        {title}（拖动排序，按住标题可移动面板）
                                    </div>
                                    <div className="arrange-cols">
                                        {column('top', topLabel)}
                                        {column('bottom', bottomLabel)}
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '14px' }}>
                                        <button className="btn btn-skill" disabled={!allPlaced}
                                            onClick={() => {
                                                emit.respond({ topCardIds: guanxingTop, bottomCardIds: guanxingBottom })
                                                setGuanxingTop([])
                                                setGuanxingBottom([])
                                            }}>
                                            确认排列
                                        </button>
                                    </div>
                                </div>
                            </div>,
                            document.body,
                        )
                    })()}
                    {/* 英魂：选目标+模式 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_YINGHUN_CHOOSE && (() => {
                        const ctx = pendingCtx(pendingResponse)
                        const lostHp = ctx.lostHp || 1
                        const others = generals.filter((g, idx) => g.alive && idx !== pendingResponse.targetGeneralIndex)
                        const picked = yinghunTarget !== null ? generals[yinghunTarget] : undefined
                        const pickedName = picked ? (GENERAL_NAMES[picked.generalId] ?? picked.generalId) : ''
                        const finish = (action: 'modeA' | 'modeB' | 'skip', targetIndex?: number) => {
                            setYinghunTarget(null)
                            emit.respond({ action, ...(targetIndex !== undefined ? { targetIndex } : {}) })
                        }
                        return (
                            <div style={{ background: 'rgba(0,0,0,0.85)', padding: '12px', borderRadius: '8px', marginBottom: '8px' }}>
                                <div style={{ fontWeight: 'bold', marginBottom: '8px', color: '#ffd700' }}>
                                    英魂 — 已损失体力 X={lostHp}
                                </div>
                                {yinghunTarget === null ? (
                                    <>
                                        <div style={{ color: '#eee', marginBottom: '6px', fontSize: '12px' }}>
                                            第一步：选择一名其他角色
                                        </div>
                                        {others.map(g => {
                                            const gIdx = generals.indexOf(g)
                                            return (
                                                <button key={gIdx} className="btn btn-skill"
                                                    style={{ margin: '2px', fontSize: '12px' }}
                                                    onClick={() => setYinghunTarget(gIdx)}>
                                                    {GENERAL_NAMES[g.generalId] ?? g.generalId}
                                                </button>
                                            )
                                        })}
                                    </>
                                ) : (
                                    <>
                                        <div style={{ color: '#eee', marginBottom: '6px', fontSize: '12px' }}>
                                            第二步：选择【{pickedName}】执行的效果
                                        </div>
                                        <button className="btn btn-skill" style={{ margin: '2px', fontSize: '12px' }}
                                            onClick={() => finish('modeA', yinghunTarget)}>
                                            令其摸{lostHp}张，然后弃1张
                                        </button>
                                        <button className="btn btn-secondary" style={{ margin: '2px', fontSize: '12px' }}
                                            onClick={() => finish('modeB', yinghunTarget)}>
                                            令其摸1张，然后弃{lostHp}张
                                        </button>
                                        <button className="btn" style={{ margin: '2px', fontSize: '12px' }}
                                            onClick={() => setYinghunTarget(null)}>返回</button>
                                    </>
                                )}
                                <button className="btn" style={{ marginTop: '6px' }}
                                    onClick={() => finish('skip')}>放弃</button>
                            </div>
                        )
                    })()}
                    {/* 天香：选转移目标 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_TIANXIANG_CHOOSE && (() => {
                        const others = generals.filter((g, idx) => g.alive && idx !== pendingResponse.targetGeneralIndex)
                        return (
                            <div style={{ background: 'rgba(0,0,0,0.85)', padding: '12px', borderRadius: '8px', marginBottom: '8px' }}>
                                <div style={{ fontWeight: 'bold', marginBottom: '8px', color: '#ff69b4' }}>天香 — 选择转移伤害的目标</div>
                                {others.map(g => {
                                    const gIdx = generals.indexOf(g)
                                    return (
                                        <button key={gIdx} className="btn btn-skill" style={{ margin: '2px', fontSize: '12px' }}
                                            onClick={() => emit.respond({ targetIndex: gIdx })}>
                                            {GENERAL_NAMES[g.generalId] ?? g.generalId}
                                        </button>
                                    )
                                })}
                            </div>
                        )
                    })()}
                    {/* 天香：选择后续效果 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_TIANXIANG_OPTION && (() => {
                        const ctx = pendingCtx(pendingResponse)
                        const chosen = generals[ctx.chosenIndex as number]
                        const chosenName = chosen ? (GENERAL_NAMES[chosen.generalId] ?? chosen.generalId) : '目标'
                        return (
                            <div style={{ background: 'rgba(0,0,0,0.85)', padding: '12px', borderRadius: '8px', marginBottom: '8px' }}>
                                <div style={{ fontWeight: 'bold', marginBottom: '8px', color: '#ff69b4' }}>天香 — 对{chosenName}选择后续效果</div>
                                <button className="btn btn-skill" style={{ margin: '2px', fontSize: '12px' }}
                                    onClick={() => emit.respond({ action: 'damage' })}>
                                    受到伤害来源的1点伤害，然后摸X张牌
                                </button>
                                <button className="btn btn-skill" style={{ margin: '2px', fontSize: '12px' }}
                                    onClick={() => emit.respond({ action: 'lose' })}>
                                    失去1点体力，然后获得该牌
                                </button>
                            </div>
                        )
                    })()}
                    {/* 狂骨：回复体力或摸牌 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_KUANGGU_CHOICE && (
                        <div style={{ background: 'rgba(0,0,0,0.85)', padding: '12px', borderRadius: '8px', marginBottom: '8px' }}>
                            <div style={{ fontWeight: 'bold', marginBottom: '8px', color: '#7fffd4' }}>狂骨 — 选择一项</div>
                            <button className="btn btn-skill" style={{ margin: '2px', fontSize: '12px' }}
                                onClick={() => emit.respond({ action: 'heal' })}>回复1点体力</button>
                            <button className="btn btn-skill" style={{ margin: '2px', fontSize: '12px' }}
                                onClick={() => emit.respond({ action: 'draw' })}>摸一张牌</button>
                            <button className="btn" style={{ margin: '2px', fontSize: '12px' }}
                                onClick={() => emit.respond({ action: 'decline' })}>放弃</button>
                        </div>
                    )}
                    {/* 奇谋：选择失去的体力数 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_QIMOU_HP && (() => {
                        const maxLoss = pendingCtx(pendingResponse).maxHpLoss as number ?? 1
                        return (
                            <div style={{ background: 'rgba(0,0,0,0.85)', padding: '12px', borderRadius: '8px', marginBottom: '8px' }}>
                                <div style={{ fontWeight: 'bold', marginBottom: '8px', color: '#ffa07a' }}>奇谋 — 选择失去的体力数</div>
                                {Array.from({ length: maxLoss }, (_, i) => i + 1).map(x => (
                                    <button key={x} className="btn btn-skill" style={{ margin: '2px', fontSize: '12px' }}
                                        onClick={() => emit.respond({ amount: x })}>
                                        失去{x}点（距离-{x}，杀上限+{x}）
                                    </button>
                                ))}
                            </div>
                        )
                    })()}
                    {/* 潜龙③：选择失去的“决”数 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_QIANLONG_JUE && (() => {
                        const maxJue = pendingCtx(pendingResponse).caomao_qianlong_jueMax as number ?? 1
                        return (
                            <div style={{ background: 'rgba(0,0,0,0.85)', padding: '12px', borderRadius: '8px', marginBottom: '8px' }}>
                                <div style={{ fontWeight: 'bold', marginBottom: '8px', color: '#ffa07a' }}>潜龙 — 选择失去的“决”数</div>
                                {Array.from({ length: maxJue }, (_, i) => i + 1).map(x => (
                                    <button key={x} className="btn btn-skill" style={{ margin: '2px', fontSize: '12px' }}
                                        onClick={() => emit.respond({ amount: x })}>
                                        失去{x}个（摸{Math.floor(x / 2)}张）
                                    </button>
                                ))}
                            </div>
                        )
                    })()}
                    {/* 流离：选转移目标 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.SKILL_LIULI_REDIRECT && (() => {
                        const ctx = pendingCtx(pendingResponse)
                        const candidateIndices = ctx.candidateIndices as number[] || []
                        return (
                            <div style={{ background: 'rgba(0,0,0,0.85)', padding: '12px', borderRadius: '8px', marginBottom: '8px' }}>
                                <div style={{ fontWeight: 'bold', marginBottom: '8px', color: '#87ceeb' }}>流离 — 选择杀的转移目标</div>
                                {candidateIndices.map((idx: number) => {
                                    const g = generals[idx]
                                    if (!g) return null
                                    return (
                                        <button key={idx} className="btn btn-skill" style={{ margin: '2px', fontSize: '12px' }}
                                            onClick={() => emit.respond({ targetIndex: idx })}>
                                            {GENERAL_NAMES[g.generalId] ?? g.generalId}
                                        </button>
                                    )
                                })}
                            </div>
                        )
                    })()}
                    {/* 过河拆桥/顺手牵羊：选目标的牌 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.TRICK_TARGET_CARD_PICK && (() => {
                        const ctx = pendingCtx(pendingResponse)
                        const pickTarget = gameState.generals[ctx.targetIndex ?? -1]
                        const isXuanbei = ctx.trickType === 'xuanbei'
                        const trickLabel = isXuanbei ? '选备' : (ctx.label as string | undefined)
                            ?? (ctx.trickType === 'dismantle' ? '过河拆桥' : '顺手牵羊')
                        const actionLabel = ctx.trickType === 'dismantle' ? '弃' : '拿'
                        // 敌方手牌不可见时 hand 是空数组（不是 null），必须回落到 handCount
                        const handLen = Math.max(pickTarget?.hand?.length ?? 0, pickTarget?.handCount ?? 0)
                        return (
                            <>
                                <span className="skill-confirm-label">{isXuanbei
                                    ? `${trickLabel}：选择令其当【杀】对你使用的牌`
                                    : `${trickLabel}：选择${actionLabel}目标的哪张牌`}</span>
                                <div className="trick-pick-grid">
                                    {pickTarget && handLen > 0 && (
                                        pickTarget.faction === myFaction ? (
                                            (pickTarget.hand ?? []).map((card: Card) => (
                                                <button key={card.id} className="btn btn-skill"
                                                    onClick={() => emit.respond({ action: 'hand', cardId: card.id })}>
                                                    {valueName(card.value)}{suitSymbol(card.suit)} {cardNameOf(card.name)}
                                                </button>
                                            ))
                                        ) : (
                                            <button className="btn btn-secondary"
                                                onClick={() => emit.respond({ action: 'hand' })}>
                                                手牌(随机)
                                            </button>
                                        )
                                    )}
                                    {pickTarget?.equip?.weapon && (
                                        <button className="btn btn-skill"
                                            onClick={() => emit.respond({ action: 'weapon' })}>
                                            武器：{cardNameOf(pickTarget.equip.weapon.name)}
                                        </button>
                                    )}
                                    {pickTarget?.equip?.armor && (
                                        <button className="btn btn-skill"
                                            onClick={() => emit.respond({ action: 'armor' })}>
                                            防具：{cardNameOf(pickTarget.equip.armor.name)}
                                        </button>
                                    )}
                                    {pickTarget?.equip?.plus_horse && (
                                        <button className="btn btn-skill"
                                            onClick={() => emit.respond({ action: 'plus_horse' })}>
                                            +1马
                                        </button>
                                    )}
                                    {pickTarget?.equip?.minus_horse && (
                                        <button className="btn btn-skill"
                                            onClick={() => emit.respond({ action: 'minus_horse' })}>
                                            -1马
                                        </button>
                                    )}
                                    {pickTarget?.judgeZone && pickTarget.judgeZone.length > 0 && pickTarget.judgeZone.map((jc: any) => (
                                        <button key={jc.id} className="btn btn-secondary"
                                            onClick={() => emit.respond({ action: 'judge', cardId: jc.id })}>
                                            判定区：{jc.name === 'overindulgence' ? '乐不思蜀' : jc.name === 'lightning' ? '闪电' : '兵粮寸断'}
                                        </button>
                                    ))}
                                </div>
                            </>
                        )
                    })()}
                    {/* 雌雄双股剑：目标选弃牌或让对方摸牌 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.EQUIP_DOUBLE_SWORDS_CHOICE && (
                        <>
                            <span className="skill-confirm-label">雌雄双股剑：弃1张手牌或让对方摸1张牌</span>
                            <button className="btn btn-skill" disabled={selectedCardIds.length === 0}
                                onClick={() => emit.respond({ cardId: selectedCardIds[0], action: 'discard' })}>
                                弃1手牌
                            </button>
                            <button className="btn btn-secondary"
                                onClick={() => emit.respond({ action: 'draw' })}>
                                让对方摸1牌
                            </button>
                        </>
                    )}
                    {/* 麒麟弓：选择弃哪匹马 / 加强版任意装备 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.EQUIP_KYLIN_BOW_CHOICE && (() => {
                        const kbCtx = pendingCtx(pendingResponse)
                        const kbTarget = gameState.generals[kbCtx.targetIndex ?? -1]
                        if (kbCtx.anyEquip) {
                            const slots: Array<[string, string, any]> = [
                                ['weapon', '武器', kbTarget?.equip?.weapon],
                                ['armor', '防具', kbTarget?.equip?.armor],
                                ['plus_horse', '+1马', kbTarget?.equip?.plus_horse],
                                ['minus_horse', '-1马', kbTarget?.equip?.minus_horse],
                            ]
                            return (
                                <>
                                    <span className="skill-confirm-label">麒麟弓：选择弃目标装备区的一张牌</span>
                                    {slots.filter(([, , c]) => c).map(([action, label, c]) => (
                                        <button key={action} className="btn btn-skill"
                                            onClick={() => emit.respond({ action })}>
                                            {label}：{cardNameOf(c.name)}
                                        </button>
                                    ))}
                                </>
                            )
                        }
                        return (
                            <>
                                <span className="skill-confirm-label">麒麟弓：选择弃目标哪匹马</span>
                                <button className="btn btn-skill"
                                    onClick={() => emit.respond({ action: 'plus' })}>
                                    弃+1马
                                </button>
                                <button className="btn btn-skill"
                                    onClick={() => emit.respond({ action: 'minus' })}>
                                    弃-1马
                                </button>
                            </>
                        )
                    })()}
                    {/* 寒冰剑：选择弃目标的牌 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.EQUIP_ICE_SWORD_PICK && (() => {
                        const iceCtx = pendingCtx(pendingResponse)
                        const iceTarget = gameState.generals[iceCtx.iceTargetIndex ?? -1]
                        const remaining = iceCtx.remainingPicks ?? 0
                        const iceTargetName = iceTarget ? (GENERAL_NAMES[iceTarget.generalId] ?? iceTarget.generalId) : '目标'
                        return (
                            <>
                                <span className="skill-confirm-label">
                                    寒冰剑：选择弃【{iceTargetName}】的牌（剩余{remaining}次）
                                </span>
                                {(iceTarget?.handCount > 0 || (iceTarget?.hand && iceTarget.hand.length > 0)) && (
                                    <button className="btn btn-skill"
                                        onClick={() => emit.respond({ action: 'hand' })}>
                                        手牌（随机）
                                    </button>
                                )}
                                {iceTarget?.equip?.weapon && (
                                    <button className="btn btn-skill"
                                        onClick={() => emit.respond({ action: 'weapon' })}>
                                        武器：{cardNameOf(iceTarget.equip.weapon.name)}
                                    </button>
                                )}
                                {iceTarget?.equip?.armor && (
                                    <button className="btn btn-skill"
                                        onClick={() => emit.respond({ action: 'armor' })}>
                                        防具：{cardNameOf(iceTarget.equip.armor.name)}
                                    </button>
                                )}
                                {iceTarget?.equip?.plus_horse && (
                                    <button className="btn btn-skill"
                                        onClick={() => emit.respond({ action: 'plus_horse' })}>
                                        +1马：{cardNameOf(iceTarget.equip.plus_horse.name)}
                                    </button>
                                )}
                                {iceTarget?.equip?.minus_horse && (
                                    <button className="btn btn-skill"
                                        onClick={() => emit.respond({ action: 'minus_horse' })}>
                                        -1马：{cardNameOf(iceTarget.equip.minus_horse.name)}
                                    </button>
                                )}
                            </>
                        )
                    })()}
                    {/* 斗地主：存活农民的阵亡奖励二选一 */}
                    {myPendingResponse && isViewingResponding && pendingResponse?.type === ResponseType.LANDLORD_REWARD && (
                        <>
                            <span className="skill-confirm-label">{isPair ? '同阵营阵亡补偿：选择一项' : '农民阵亡奖励：选择一项'}</span>
                            <button className="btn btn-skill"
                                onClick={() => handleRespond(undefined, { action: 'draw' })}>摸两张牌</button>
                            <button className="btn btn-skill"
                                onClick={() => handleRespond(undefined, { action: 'recover' })}>回复1点体力</button>
                        </>
                    )}
                    {/* 通用响应：出牌/放弃（排除所有专属类型） */}
                    {myPendingResponse
                        && isViewingResponding
                        && pendingResponse?.type !== ResponseType.PEACH_SAVE_ASK
                        && pendingResponse?.type !== ResponseType.SKILL_ACTIVATE_CONFIRM
                        && pendingResponse?.type !== ResponseType.JUDGE_INTERVENE
                        && pendingResponse?.type !== ResponseType.SKILL_LUANWU_PICK_TARGET
                        && pendingResponse?.type !== ResponseType.SKILL_LUANWU_EXTRA_SLASH
                        && pendingResponse?.type !== ResponseType.SKILL_FANJIAN_SUIT
                        && pendingResponse?.type !== ResponseType.SKILL_GANGLIE_CHOICE
                        && pendingResponse?.type !== ResponseType.SKILL_GANGLIE_TARGET
                        && pendingResponse?.type !== ResponseType.SKILL_FANJIAN_CHOICE
                        && pendingResponse?.type !== ResponseType.SKILL_QIANXI_PICK
                        && pendingResponse?.type !== ResponseType.SKILL_DIANHU_TARGET
                        && pendingResponse?.type !== ResponseType.SKILL_QICE_PICK
                        && pendingResponse?.type !== ResponseType.SKILL_YIJI_DISTRIBUTE
                        && pendingResponse?.type !== ResponseType.HARVEST_PICK
                        && pendingResponse?.type !== ResponseType.EQUIP_DOUBLE_SWORDS_CHOICE
                        && pendingResponse?.type !== ResponseType.EQUIP_KYLIN_BOW_CHOICE
                        && pendingResponse?.type !== ResponseType.EQUIP_ICE_SWORD_PICK
                        && pendingResponse?.type !== ResponseType.FIRE_ATTACK_SHOW

                        && pendingResponse?.type !== ResponseType.TRICK_TARGET_CARD_PICK
                        && pendingResponse?.type !== ResponseType.BORROW_SWORD_RESPONSE
                        && pendingResponse?.type !== ResponseType.SKILL_TUXI_CHOOSE
                        && pendingResponse?.type !== ResponseType.SKILL_SHENSU_TARGET
                        && pendingResponse?.type !== ResponseType.SKILL_SHENSU_EQUIP
                        && pendingResponse?.type !== ResponseType.SKILL_FANKUI_PICK
                        && pendingResponse?.type !== ResponseType.SKILL_GUANXING_ARRANGE
                        && pendingResponse?.type !== ResponseType.SKILL_YINGHUN_CHOOSE
                        && pendingResponse?.type !== ResponseType.SKILL_TIANXIANG_CHOOSE
                        && pendingResponse?.type !== ResponseType.SKILL_TIANXIANG_OPTION
                        && pendingResponse?.type !== ResponseType.SKILL_KUANGGU_CHOICE
                        && pendingResponse?.type !== ResponseType.SKILL_QIMOU_HP
                        && pendingResponse?.type !== ResponseType.SKILL_QIANLONG_JUE
                        && pendingResponse?.type !== ResponseType.SKILL_LIULI_REDIRECT
                        && pendingResponse?.type !== ResponseType.SKILL_YINGHUN_DISCARD
                        && pendingResponse?.type !== ResponseType.SKILL_LEIJI_TARGET
                        && pendingResponse?.type !== ResponseType.SKILL_ZHONGYONG_GIVE
                        && pendingResponse?.type !== ResponseType.SKILL_ZHONGYONG_SLASH
                        && pendingResponse?.type !== ResponseType.SKILL_SHUOMENG_TARGET
                        && pendingResponse?.type !== ResponseType.SKILL_SHUOMENG_CARD
                        && pendingResponse?.type !== ResponseType.SKILL_MIJI_GIVE
                        && pendingResponse?.type !== ResponseType.SKILL_QIZHI_TARGET
                        && pendingResponse?.type !== ResponseType.SKILL_DUFENG_CHOICE
                        && pendingResponse?.type !== ResponseType.SKILL_JINQU_DISCARD
                        && pendingResponse?.type !== ResponseType.SKILL_CHOOSE_TARGET
                        && pendingResponse?.type !== ResponseType.SKILL_GIVE_CARDS
                        && pendingResponse?.type !== ResponseType.SKILL_PICK_CARD
                        && pendingResponse?.type !== ResponseType.LANDLORD_REWARD && (
                            <>
                                {/* 八卦阵按钮 + 倾国按钮：在 DODGE / AOE_DODGE 响应中 */}
                                {(pendingResponse?.type === ResponseType.DODGE || pendingResponse?.type === ResponseType.AOE_DODGE) && (() => {
                                    const rGeneral = gameState.generals[pendingResponse.targetGeneralIndex]
                                    const baguaCtx = pendingCtx(pendingResponse)
                                    // 一张【杀】要两张【闪】时，判红后（dodgesReceived+1）还能再判；判黑则本次需求不能再判
                                    const baguaUsed = !!baguaCtx.eightTrigramsUsed
                                        && (baguaCtx.eightTrigramsJudgedFor ?? -1) === (baguaCtx.dodgesReceived ?? 0)
                                    const hasBazhen = !!rGeneral && !rGeneral.equip?.armor
                                        && (getGeneralById(rGeneral.generalId)?.skills.some(s => s.id === 'wolong_bazhen') ?? false)
                                    const hasEightTrigrams = (rGeneral?.equip?.armor?.name === 'eight_trigrams' || hasBazhen) && !baguaUsed
                                    const hasQingguo = rGeneral?.generalId === 'zhenji'
                                    const hasAocai = (rGeneral?.generalId === 'zhugeke'
                                        || rGeneral?.generalId === 'zhugeke_jie')
                                        && gameState.activeGeneralIndex !== pendingResponse.targetGeneralIndex
                                    const hasHuomo = rGeneral?.generalId === 'zhongyao'
                                    const hasXuanzhu = (getGeneralById(rGeneral?.generalId ?? '')?.skills
                                        .some(s => s.id === 'lukai_xuanzhu') ?? false)
                                        && rGeneral?.xuanzhuYang !== false && !rGeneral?.xuanzhuUsed
                                        && !(pendingResponse?.type === ResponseType.DODGE
                                            && !!pendingCtx(pendingResponse).unavoidable)
                                    const hasShifei = rGeneral?.generalId === 'guotu_jie'
                                        && !pendingCtx(pendingResponse).shifeiTried
                                    const hasZhenyu = (getGeneralById(rGeneral?.generalId ?? '')?.skills
                                        .some(s => s.id === 'zhuran_mou_zhenyu') ?? false)
                                        && rGeneral?.zhenyuDisabled !== true
                                        && gameState.generals.some(g => g.alive && !g.chained)
                                    const hasWeijing = getGeneralById(rGeneral?.generalId ?? '')?.skills
                                        .some(s => s.id === 'luzhi_weijing') ?? false
                                    const hasXianwan = getGeneralById(rGeneral?.generalId ?? '')?.skills
                                        .some(s => s.id === 'yangyan_xianwan') ?? false
                                    const hasXiaofan = (getGeneralById(rGeneral?.generalId ?? '')?.skills
                                        .some(s => s.id === 'pengyang_xiaofan') ?? false)
                                        && rGeneral?.xiaofanDisabledTurn !== gameState.turnSerial
                                    const xiaofanBlocked = pendingResponse?.type === ResponseType.DODGE
                                        && !!pendingCtx(pendingResponse).unavoidable
                                    const hasLonghun = getGeneralById(rGeneral?.generalId ?? '')?.skills
                                        .some(s => s.id === 'zhaoyun_shen_longhun') ?? false
                                    return (
                                        <>
                                            {hasHuomo && (
                                                <button className="btn btn-skill"
                                                    disabled={selectedCardIds.length === 0}
                                                    onClick={() => emit.respond({ action: 'huomo', cardId: selectedCardIds[0] })}>
                                                    活墨（黑非基本牌当闪）
                                                </button>
                                            )}
                                            {hasXuanzhu && (
                                                <button className="btn btn-skill"
                                                    disabled={selectedCardIds.length === 0}
                                                    title="置一张牌于武将牌上，视为使用【闪】"
                                                    onClick={() => emit.respond({ action: 'lukai_xuanzhu', cardId: selectedCardIds[0] })}>
                                                    玄注（置牌当闪）
                                                </button>
                                            )}
                                            {hasShifei && (
                                                <button className="btn btn-skill"
                                                    onClick={() => emit.respond({ action: 'shifei' })}>
                                                    饰非（视为使用闪）
                                                </button>
                                            )}
                                            {hasZhenyu && (
                                                <button className="btn btn-skill"
                                                    onClick={() => emit.respond({ action: 'zhenyu_dodge' })}>
                                                    镇御（横置角色视为使用闪）
                                                </button>
                                            )}
                                            {hasEightTrigrams && (
                                                <button className="btn btn-skill"
                                                    onClick={() => emit.respond({ action: 'eight_trigrams' })}>
                                                    八卦阵判定
                                                </button>
                                            )}
                                            {hasWeijing && (
                                                <button className="btn btn-skill"
                                                    disabled={rGeneral.weijingRound !== undefined
                                                        && rGeneral.weijingRound === gameState.roundState?.roundNumber}
                                                    onClick={() => emit.respond({ action: 'weijing_dodge' })}>
                                                    卫境（视为使用闪）
                                                </button>
                                            )}
                                            {rGeneral?.generalId === 'chunyuqiong_mou' && (
                                                <button className="btn btn-skill"
                                                    disabled={selectedCardIds.length === 0}
                                                    title="选择一张非基本手牌，当作【闪】打出"
                                                    onClick={() => emit.respond({ action: 'lingshu_dodge', cardId: selectedCardIds[0] })}>
                                                    领戍（非基本牌当闪）
                                                </button>
                                            )}
                                            {rGeneral?.generalId === 'chentai_zu' && (() => {
                                                const dxYang = rGeneral.dongxuYang !== false
                                                const dxEquipIds = Object.values(rGeneral.equip ?? {})
                                                    .filter((c): c is Card => !!c).map((c) => c.id)
                                                const dxCard = selectedCardIds.find((id) => dxEquipIds.includes(id))
                                                const ready = !dxYang || (!!dxCard && selectedTargets.length > 0)
                                                return (
                                                    <button className="btn btn-skill"
                                                        disabled={!ready}
                                                        title={dxYang
                                                            ? (dxEquipIds.length === 0
                                                                ? '阳：装备区里没有牌'
                                                                : '先点选装备区的一张牌与一名其他角色，再执行：移装备后视为使用【闪】')
                                                            : '将手牌摸至攻击范围，然后视为使用【闪】'}
                                                        onClick={() => emit.respond({
                                                            action: 'dongxu_dodge',
                                                            cardId: dxYang ? dxCard : undefined,
                                                            targetIndex: dxYang ? selectedTargets[0] : undefined,
                                                        })}>
                                                        动虚（视为使用闪）
                                                    </button>
                                                )
                                            })()}
                                            {hasXianwan && !rGeneral?.chained && (
                                                <button className="btn btn-skill"
                                                    onClick={() => emit.respond({ action: 'xianwan_dodge' })}>
                                                    娴婉（横置武将牌视为使用闪）
                                                </button>
                                            )}
                                            {hasXiaofan && (
                                                <button className="btn btn-skill" disabled={xiaofanBlocked}
                                                    title={xiaofanBlocked ? '此【杀】不能被响应' : '观看牌堆底，取一张可用的【闪】'}
                                                    onClick={() => emit.respond({ action: 'xiaofan' })}>
                                                    嚣翻（观看牌堆底取闪）
                                                </button>
                                            )}
                                            {hasQingguo && (
                                                <span style={{ color: '#a0d0ff', fontWeight: 'bold', fontSize: '12px' }}>
                                                    倾国：黑色手牌可当闪
                                                </span>
                                            )}
                                            {hasLonghun && (
                                                <span style={{ color: '#e0c060', fontWeight: 'bold', fontSize: '12px' }}>
                                                    龙魂：♣手牌可当闪
                                                </span>
                                            )}
                                            {hasAocai && (
                                                <button className="btn btn-skill"
                                                    onClick={() => emit.respond({ action: 'aocai' })}>
                                                    傲才（看牌堆顶两张{rGeneral?.generalId === 'zhugeke_jie' ? '，无手牌四张' : ''}）
                                                </button>
                                            )}
                                            {(() => {
                                                const hasYilie = getGeneralById(rGeneral?.generalId ?? '')?.skills
                                                    .some(s => s.id === 'zhouchu_yilie') ?? false
                                                if (!hasYilie) return null
                                                const hand = rGeneral?.hand ?? []
                                                const sel = selectedCardIds
                                                    .map(id => hand.find(c => c.id === id))
                                                    .filter((c): c is Card => !!c)
                                                const red = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
                                                const ready = sel.length === 2 && red(sel[0]) === red(sel[1])
                                                return (
                                                    <button className="btn btn-skill" disabled={!ready}
                                                        title="先选2张颜色相同的手牌"
                                                        onClick={() => emit.respond({ action: 'yilie', cardIds: selectedCardIds })}>
                                                        义烈（2张同色牌当闪）
                                                    </button>
                                                )
                                            })()}
                                        </>
                                    )
                                })()}
                                {/* 赈赡（界全琮）：交换手牌视为使用所需基本牌 */}
                                {(pendingResponse?.type === ResponseType.DODGE || pendingResponse?.type === ResponseType.AOE_DODGE
                                    || pendingResponse?.type === ResponseType.ATTACK_DUEL || pendingResponse?.type === ResponseType.AOE_ATTACK) && (() => {
                                    const zsGen = generals[pendingResponse.targetGeneralIndex]
                                    const zsSkill = getGeneralById(zsGen?.generalId ?? '')?.skills
                                        .some(s => s.id === 'quancong_zhenshan') ?? false
                                    if (!zsSkill) return null
                                    return (
                                        <button className="btn btn-skill" disabled={selectedTargets.length === 0}
                                            onClick={() => handleRespond(undefined, { action: 'zhenshan', targetIndex: selectedTargets[0] })}>
                                            赈赡（先点选一名手牌少于你的角色）
                                        </button>
                                    )
                                })()}
                                {/* 乘变（SP刘备）：把一张手牌当【杀】打出（各有次数上限，超限由服务端拒绝） */}
                                {pendingResponse?.type === ResponseType.ATTACK_DUEL && (() => {
                                    const cbGen = generals[pendingResponse.targetGeneralIndex]
                                    const cbHas = (getGeneralById(cbGen?.generalId ?? '')?.skills ?? [])
                                        .some(s => s.id === 'liubei_sp_chengbian')
                                        || (cbGen?.acquiredSkills ?? []).includes('liubei_sp_chengbian')
                                    if (!cbHas) return null
                                    const cbReady = selectedCardIds.length === 1
                                    return (
                                        <button className="btn btn-skill" disabled={!cbReady}
                                            title="把选中的一张手牌当【杀】打出（乘变）"
                                            onClick={() => handleRespond(undefined, { action: 'liubei_sp_chengbian_active', cardId: selectedCardIds[0] })}>
                                            乘变{cbReady ? '' : '（先点选一张手牌）'}
                                        </button>
                                    )
                                })()}
                                {/* 卫境（鲁芝）/ 娴婉（杨艳）：决斗 / 南蛮万箭入口，视为使用【杀】 */}
                                {(pendingResponse?.type === ResponseType.ATTACK_DUEL || pendingResponse?.type === ResponseType.AOE_ATTACK) && (() => {
                                    const wjGen = generals[pendingResponse.targetGeneralIndex]
                                    const wjSkill = getGeneralById(wjGen?.generalId ?? '')?.skills
                                        .some(s => s.id === 'luzhi_weijing') ?? false
                                    const xwReady = (getGeneralById(wjGen?.generalId ?? '')?.skills
                                        .some(s => s.id === 'yangyan_xianwan') ?? false) && !!wjGen?.chained
                                    const xfReady = (getGeneralById(wjGen?.generalId ?? '')?.skills
                                        .some(s => s.id === 'pengyang_xiaofan') ?? false)
                                        && wjGen?.xiaofanDisabledTurn !== gameState.turnSerial
                                    const xzReady = (getGeneralById(wjGen?.generalId ?? '')?.skills
                                        .some(s => s.id === 'lukai_xuanzhu') ?? false)
                                        && wjGen?.xuanzhuYang !== false && !wjGen?.xuanzhuUsed
                                    const lsReady = (getGeneralById(wjGen?.generalId ?? '')?.skills
                                        .some(s => s.id === 'chunyuqiong_mou_lingshu') ?? false)
                                        && (wjGen?.damageDealtThisTurn ?? 0) === 0
                                        && (wjGen?.damageTakenThisTurn ?? 0) === 0
                                    const zyReady = (getGeneralById(wjGen?.generalId ?? '')?.skills
                                        .some(s => s.id === 'zhuran_mou_zhenyu') ?? false)
                                        && wjGen?.zhenyuDisabled !== true
                                        && gameState.generals.some(g => g.alive && !g.chained)
                                    if (!wjSkill && !xwReady && !xfReady && !xzReady && !lsReady && !zyReady) return null
                                    const wjUsed = wjGen?.weijingRound !== undefined
                                        && wjGen.weijingRound === gameState.roundState?.roundNumber
                                    return (
                                        <>
                                            {wjSkill && (
                                                <button className="btn btn-skill" disabled={wjUsed}
                                                    onClick={() => handleRespond(undefined, { action: 'weijing_slash' })}>
                                                    卫境（视为使用【杀】）
                                                </button>
                                            )}
                                            {xwReady && (
                                                <button className="btn btn-skill"
                                                    onClick={() => handleRespond(undefined, { action: 'xianwan_slash' })}>
                                                    娴婉（重置武将牌视为使用【杀】）
                                                </button>
                                            )}
                                            {xfReady && (
                                                <button className="btn btn-skill"
                                                    title="观看牌堆底，取一张可用的【杀】"
                                                    onClick={() => handleRespond(undefined, { action: 'xiaofan' })}>
                                                    嚣翻（观看牌堆底取杀）
                                                </button>
                                            )}
                                            {xzReady && (
                                                <button className="btn btn-skill"
                                                    disabled={selectedCardIds.length === 0}
                                                    title="置一张牌于武将牌上，视为使用【杀】"
                                                    onClick={() => handleRespond(selectedCardIds[0], { action: 'lukai_xuanzhu' })}>
                                                    玄注（置牌当杀）
                                                </button>
                                            )}
                                            {lsReady && (
                                                <button className="btn btn-skill"
                                                    disabled={selectedCardIds.length === 0}
                                                    title="本回合未造成或受到伤害：将一张非基本牌当【杀】打出"
                                                    onClick={() => handleRespond(selectedCardIds[0], { action: 'lingshu_slash' })}>
                                                    领戍（非基本牌当杀）
                                                </button>
                                            )}
                                            {zyReady && (
                                                <button className="btn btn-skill"
                                                    onClick={() => handleRespond(undefined, { action: 'zhenyu_slash' })}>
                                                    镇御（横置角色视为使用杀）
                                                </button>
                                            )}
                                        </>
                                    )
                                })()}
                                {/* 义烈（周处）：决斗 / 南蛮万箭入口，两张同色手牌当【杀】 */}
                                {(pendingResponse?.type === ResponseType.ATTACK_DUEL || pendingResponse?.type === ResponseType.AOE_ATTACK) && (() => {
                                    const ylGen = generals[pendingResponse.targetGeneralIndex]
                                    const hasYilie = getGeneralById(ylGen?.generalId ?? '')?.skills
                                        .some(s => s.id === 'zhouchu_yilie') ?? false
                                    if (!hasYilie) return null
                                    const hand = ylGen?.hand ?? []
                                    const sel = selectedCardIds
                                        .map(id => hand.find(c => c.id === id))
                                        .filter((c): c is Card => !!c)
                                    const red = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
                                    const ready = sel.length === 2 && red(sel[0]) === red(sel[1])
                                    return (
                                        <button className="btn btn-skill" disabled={!ready}
                                            title="先选2张颜色相同的手牌"
                                            onClick={() => handleRespond(undefined, { action: 'yilie', cardIds: selectedCardIds })}>
                                            义烈（2张同色牌当杀）
                                        </button>
                                    )
                                })()}
                                {respondTargetSelect && (
                                    <span className="skill-confirm-label">
                                        乱武：先点选一名距离最近的角色（已选{selectedTargets.length}名），再选一张【杀】确认
                                    </span>
                                )}
                                <button className="btn btn-secondary"
                                    disabled={selectedCardIds.length === 0
                                        || (respondTargetSelect && selectedTargets.length === 0)}
                                    onClick={() => handleRespond(selectedCardIds[0],
                                        respondTargetSelect && selectedTargets.length > 0
                                            ? { targetIndex: selectedTargets[0] }
                                            : undefined)}>出牌响应</button>
                                <button className="btn" onClick={() => handleRespond(undefined)}>放弃响应</button>
                            </>
                        )}
                </div>
          </div>
          {/* 右侧日志面板 */}
          <div className="game-log-sidebar">
            <div className="game-log-sidebar-header">
                <span>{isSpectator ? '👁 观战中' : '游戏日志'}</span>
                <div style={{ display: 'flex', gap: 6 }}>
                    <button className="btn-surrender" title="让规则 AI 评一下这一手"
                        onClick={openCoach}>
                        教练
                    </button>
                    {!isSpectator && (
                        <button className="btn-surrender" title="正常：放慢 AI 的行动，方便看清每一步；快速：当前速度"
                            onClick={() => {
                                const next = pace >= 500 ? 320 : 700
                                setLocalPace(next)
                                setPace(next)
                            }}>
                            节奏：{pace >= 500 ? '正常' : '快速'}
                        </button>
                    )}
                    {!isSpectator && (
                        <button className="btn-surrender" title="开关全部音效"
                            onClick={() => {
                                const next = saveSettings({ muted: !muted })
                                setMuted(next.muted)
                            }}>
                            音效：{muted ? '关' : '开'}
                        </button>
                    )}
                    <button className="btn-surrender" title="点击日志复制复盘 ID；Shift+点击清空清单"
                        onClick={(ev) => { if (ev.shiftKey) handleClearReviewQueue(); else void handleCopyReviewQueue() }}>
                        复盘 {reviewCount}
                    </button>
                    {!isSpectator && (
                        <button className="btn-surrender" onClick={() => {
                            if (window.confirm('返回模式选择？（本局进度不会保留）')) {
                                exitLocalMatch()
                                navigate('/')
                            }
                        }}>新开一局</button>
                    )}
                </div>
            </div>
            {reviewNotice && <div className="review-notice">{reviewNotice}</div>}
            {rogue && (
                <details className="rogue-brief" open>
                    <summary>
                        <span className="rb-title">{rogue.brief.label}</span>
                        <span className="rb-tac">
                            敌方战法：{rogue.brief.enemyTactics.length
                                ? rogue.brief.enemyTactics.map((label, i) => (
                                    <span
                                        key={label}
                                        className="rb-tac-name"
                                        title={`${label}：${tacticTip(label)}`}
                                    >
                                        {label}{i < rogue.brief.enemyTactics.length - 1 ? '、' : ''}
                                    </span>
                                ))
                                : '无'}
                        </span>
                        <span className="rb-meta">
                            己方第 {rogue.ownRound + 1} 轮 · 狂暴自第 {rogue.brief.frenzyThreshold} 轮
                            {rogue.frenzyLevel > 0 ? ` ·〖狂暴〗×${rogue.frenzyLevel}` : ''}
                        </span>
                    </summary>
                    <div className="rb-body">
                        {rogue.brief.env && (
                            <div className="rb-line"><b>环境</b><span>{rogue.brief.env}</span></div>
                        )}
                        <div className="rb-line">
                            <b>轮次</b>
                            <span>我方全员各行动一次算一轮，阵亡与休整中的角色不计入</span>
                        </div>
                        <div className="rb-line"><b>胜利条件</b><span>{rogue.brief.victory}</span></div>
                        <div className="rb-line">
                            <b>敌方装备</b>
                            <span>{rogue.brief.enemyEquip.length ? rogue.brief.enemyEquip.join('、') : '无'}</span>
                        </div>
                        <div className="rb-line">
                            <b>我方战法</b>
                            <span>
                                {rogue.brief.allyTactics.length
                                    ? rogue.brief.allyTactics.map((label, i) => (
                                        <span
                                            key={label}
                                            className="rb-tac-name"
                                            title={`${label}：${tacticTip(label)}`}
                                        >
                                            {label}{i < rogue.brief.allyTactics.length - 1 ? '、' : ''}
                                        </span>
                                    ))
                                    : '无'}
                                {rogue.brief.allyTactics.length > 0 && (
                                    <button
                                        type="button"
                                        className="rb-link"
                                        onClick={() => setRogueTacticsOpen(true)}
                                    >
                                        查看详情
                                    </button>
                                )}
                            </span>
                        </div>
                        <div className="rb-line">
                            <b>公有牌堆</b>
                            <span>
                                {rogue.brief.publicDeck
                                    ? `共 ${rogue.brief.publicDeck.reduce((n, e) => n + e.count, 0)} 张`
                                    : '暂无牌堆信息'}
                                {rogue.brief.publicDeck && (
                                    <button
                                        type="button"
                                        className="rb-link"
                                        onClick={() => setRogueDeckOpen(true)}
                                    >
                                        查看牌堆
                                    </button>
                                )}
                            </span>
                        </div>
                        {!rogue.brief.restEnabled && (
                            <div className="rb-line"><b>阵亡</b><span>本战无休整，阵亡即离场</span></div>
                        )}
                    </div>
                </details>
            )}
            {(rogueDeckOpen || rogueTacticsOpen) && rogue && createPortal(
                <div
                    className="rogue-info-overlay"
                    onClick={() => {
                        setRogueDeckOpen(false)
                        setRogueTacticsOpen(false)
                    }}
                >
                    <div
                        className="rogue-info-modal"
                        role="dialog"
                        aria-modal="true"
                        onClick={e => e.stopPropagation()}
                    >
                        {rogueDeckOpen && (
                            <>
                                <h3>公有牌堆</h3>
                                <div className="rogue-info-tip">
                                    双方共用同一副牌堆；战斗内只显示构成，不显示洗牌后的顺序。
                                </div>
                                {rogue.brief.publicDeck?.length ? (
                                    <ul className="rogue-info-list">
                                        {rogue.brief.publicDeck.map(entry => (
                                            <li key={entry.label}>
                                                <span>{entry.label}</span>
                                                <b>×{entry.count}</b>
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <div className="rogue-info-tip">暂无牌堆信息。</div>
                                )}
                            </>
                        )}
                        {rogueTacticsOpen && (
                            <>
                                <h3>我方战法</h3>
                                {rogue.brief.allyTacticDetails?.length ? (
                                    <ul className="rogue-info-list rogue-tactic-list">
                                        {rogue.brief.allyTacticDetails.map(t => (
                                            <li key={t.label}>
                                                <div className="rogue-tactic-head">
                                                    <b>{t.label}</b>
                                                    <span className="rogue-tactic-tag" data-category={t.category}>
                                                        {t.category}
                                                    </span>
                                                    <span className="rogue-tactic-rarity">
                                                        {t.rarity === 'rare' ? '稀有' : '普通'}
                                                    </span>
                                                </div>
                                                <p>{t.description || '暂无说明'}</p>
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <ul className="rogue-info-list">
                                        {(rogue.brief.allyTactics ?? []).map(label => (
                                            <li key={label}><span>{label}</span></li>
                                        ))}
                                    </ul>
                                )}
                                <div className="rogue-info-tip">战法在本局内一直生效。</div>
                            </>
                        )}
                        <div className="rogue-info-actions">
                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={() => {
                                    setRogueDeckOpen(false)
                                    setRogueTacticsOpen(false)
                                }}
                            >
                                关闭
                            </button>
                        </div>
                    </div>
                </div>,
                document.body,
            )}
            <div className="action-log">
                {[...visibleLog].reverse().map((entry, i) => (
                    <div key={i} className="log-entry log-entry-clickable"
                        title={logReviewId(entry) ?? '这条日志没有本机复盘 ID'}
                        onClick={() => void handleLogClick(entry)}>
                        {highlightLogText(entry.text)}
                    </div>
                ))}
                {log.length > LOG_RECENT_LIMIT && (
                    <button className="btn btn-secondary log-expand-btn" onClick={() => setShowAllLog(v => !v)}>
                        {showAllLog ? `收起，只看最近 ${LOG_RECENT_LIMIT} 条` : `展开更早的日志（共 ${log.length} 条）`}
                    </button>
                )}
            </div>
          </div>
            {aiThinking && (
                <div className="ai-thinking" title="对方正在决策">
                    <span className="dot" />对方思考中
                </div>
            )}
            {playBanner && <div className="play-banner" key={playBanner.key}>{playBanner.name}</div>}
            {phaseBanner && (
                <div className="phase-banner" key={phaseBanner.key}>
                    <b>{phaseBanner.label}</b>
                    {phaseBanner.sub && <span>{phaseBanner.sub}</span>}
                </div>
            )}
            {fx && fx.kind === 'hit' && fx.target >= 0 && generals[fx.target]?.faction === myFaction && (
                <div className="fx-self-hit" key={`self-hit-${fx.key}`} aria-hidden="true" />
            )}
            <FxLayer ref={fxRef} />
        </div>
        {showCoach && (
            <div className="discard-modal-backdrop" onClick={() => setShowCoach(false)}>
                <div className="discard-modal" onClick={(ev) => ev.stopPropagation()}>
                    <div className="discard-modal-header">
                        <span>教练建议（与规则 AI 共用评分表）</span>
                        <button className="btn" onClick={() => setShowCoach(false)}>关闭</button>
                    </div>
                    <div className="discard-modal-list">
                        {coachTips.length === 0 && (
                            <div className="discard-empty">当前不是你的出牌阶段，或没有可用的动作</div>
                        )}
                        {coachTips.map((tip, i) => (
                            <div key={tip.key} className="discard-modal-card" style={{ textAlign: 'left' }}>
                                <span className="dmc-name">
                                    {i + 1}. {tip.label} · {tip.turnValue} 分
                                    <span style={{ color: 'var(--color-text-dim)' }}>
                                        （收益 {tip.gain} / 风险 {tip.risk} / 战略 {tip.strategic}）
                                    </span>
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        )}
        {showPool && poolStats && (
            <div className="discard-modal-backdrop" onClick={() => setShowPool(false)}>
                <div className="discard-modal" onClick={(ev) => ev.stopPropagation()}>
                    <div className="discard-modal-header">
                        <span>记牌器 · 未露面 {poolStats.unseen} 张</span>
                        <button className="btn" onClick={() => setShowPool(false)}>关闭</button>
                    </div>
                    <div className="discard-modal-list">
                        {poolStats.cards.map((c) => (
                            <div key={c.key} className="discard-modal-card"
                                title={`${c.label}：尚未露面 ${c.left} 张${c.played > 0 ? `，已使用/弃置 ${c.played} 张` : ''}`}>
                                <span className="dmc-name">【{c.label}】剩 {c.left}{c.played > 0 ? ` · 出 ${c.played}` : ''}</span>
                            </div>
                        ))}
                    </div>
                    <div className="discard-modal-header">
                        <span>敌方手牌（只公开牌数）</span>
                    </div>
                    <div className="discard-modal-list">
                        {poolStats.enemies.length === 0 && <div className="discard-empty">无存活敌人</div>}
                        {poolStats.enemies.map((e) => (
                            <div key={e.name} className="discard-modal-card">
                                <span className="dmc-name">{e.name}：{e.hand} 张（明牌 {e.known}）</span>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        )}
        {showDiscard && (
            <div className="discard-modal-backdrop" onClick={() => setShowDiscard(false)}>
                <div className="discard-modal" onClick={(ev) => ev.stopPropagation()}>
                    <div className="discard-modal-header">
                        <span>弃牌堆（{discardPile.length} 张）</span>
                        <button className="btn" onClick={() => setShowDiscard(false)}>关闭</button>
                    </div>
                    <div className="discard-modal-list">
                        {discardPile.length === 0 && <div className="discard-empty">暂无弃牌</div>}
                        {(() => {
                            // 按牌名归类：同一张牌只占一格，显示【杀】×9 这样的数量
                            const groups = new Map<string, { name: string; count: number }>()
                            const ordered: { name: string; count: number }[] = []
                            for (const c of discardPile) {
                                const hit = groups.get(c.name)
                                if (hit) { hit.count += 1; continue }
                                const fresh = { name: c.name, count: 1 }
                                groups.set(c.name, fresh)
                                ordered.push(fresh)
                            }
                            ordered.sort((a, b) => b.count - a.count)
                            return ordered.map((g) => (
                                <div key={g.name} className="discard-modal-card" title={`【${cardNameOf(g.name)}】${g.count} 张`}>
                                    <span className="dmc-name">【{cardNameOf(g.name)}】×{g.count}</span>
                                </div>
                            ))
                        })()}
                    </div>
                </div>
            </div>
        )}
        {error && (
            <div className="error-toast game-error-toast" onClick={() => setError(null)}>{error}</div>
        )}
        <TooltipBubble tooltip={tooltip} />
        </>
    )
}




