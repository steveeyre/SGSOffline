import { useCallback, useState, useEffect, useLayoutEffect, useRef } from 'react'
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
import { PAUSE_FAST, PAUSE_NORMAL, getSettings, saveSettings } from '../engine/settings'
import { useTooltip, generalTooltipById, cardTooltipContent, TooltipBubble } from '../components/Tooltip'
import { ConfirmDialog, type ConfirmRequest } from '../components/ConfirmDialog'
import { getAttackRange, getHandLimit } from '../engine/game-state'
import { logReviewId } from '../engine/match-log'
import { clearReviewQueue, copyText, getReviewQueue, pruneReviewQueue, pushReviewId } from '../engine/review'
import { cardNameOf, suitSymbol, valueName } from '../engine/card-utils'
import { getGeneralById } from '../engine/generals'
import { TACTICS } from '../modes/Roguelike/roguelike-run'
import { getTdSession, isTdBattleActive, tdBattleBarInfo } from '../modes/TowerDefense/td-session'
import { buildLocalBugReportMarkdown, exitLocalMatch, getCoachSuggestions, getLocalPace, getLocalState, getPoolStats, getRogueBattleStatus, isLocalMatchActive, setLocalPace, type CoachSuggestion, type PoolStats } from '../engine/local-dispatch'
import { cardUseInfo, usableCardIds } from '../engine/legal-actions'
import { pairBoardSeats } from '../modes/HappyPair/pair-match'
import './GamePage.css'
import './GamePagePair.css'
import '../fx/fx.css'
import { FxLayer, type FxHandle } from '../fx/FxLayer'
import { fxEnabled, play } from '../fx/track'
import { GENERAL_IMAGE } from '../data/generalImages'
import { EASE } from '../fx/ease'
import { centerIn } from '../fx/measure'
import { playSfx, type SfxKind } from '../audio/sfx'
import { LINE_TONE_COLOR, lineToneOf } from './game/card-tones'
import { oppRowOrder } from './game/board-rows'
import { GENERAL_NAMES, GeneralPanel, PlayingCard, equipTooltipContent } from './game/display-parts'
import { LogRow, condenseLogEntries, isMyFactionLogEntry, isEnemyLogEntry } from './game/log-row'
import { noteRender } from '../perf/render-count'
import { ACTIVE_SKILLS_FOR, acquiredSkillDefs, panelSkillDefsOf, rennengSkillDefsFor, huangtianSkillDefsFor } from './game/skill-buttons'
import { respondPromptAllowed } from './game/respond-prompt'
import { discardNeedOf, equipSelectFilterOf, handCardMetricsOf, handSelectionLimitOf, sortHandCards } from './game/selectors'
import { ArrangePanel } from './game/panels/arrange-panel'
import { NegatePanel } from './game/panels/negate-panel'
import { HandArea } from './game/hand-area'
import { pendingResponseDescOf } from './game/respond-desc'
import { ViewSkillRow, ZhenshanRow } from './game/view-skill-row'
import { ViewCard, roleLabelOf } from './game/view-card'
import { EquipDock } from './game/equip-dock'
import { ActionDock } from './game/dock/action-dock'
import { AskBand } from './game/ask-band'
import { PlayFeedList, usePlayFeed } from './game/play-feed'
import { boardTargetPromptOf } from './game/dock/board-target'
import type { DockCtx } from './game/dock/context'
import { ActionUnitPanel } from './game/panels/action-unit-panel'
import { usePlayFx, type HandFlight } from './game/use-play-fx'
import { useHandCardAnims, useHpFloatAnims, useSeatDrawAnims } from './game/use-board-anims'
import { useVoice } from './game/use-voice'
import { AssetReviewOverlay } from './game/AssetReviewOverlay'
import BloodyGamePanels from './game/BloodyGamePanels'
import './game/BloodyGamePanels.css'
import { generalHasSkillMaybe, generalIdHasSkill } from '../engine/skill-state'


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
// 只渲染最近这么多条：每行都要做文本高亮，200 条在每步重渲时是纯浪费
const LOG_RECENT_LIMIT = 80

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
    // 逐字段订阅：原来 `useGameStore()` 整店订阅，选牌/报错/观战标记任何一处变化
    // 都会把整个对局页重渲一遍。局面本身一步一变是必然的，但没有理由被这些一起拖着。
    const storeGameState = useGameStore((s) => s.gameState)
    const storeFaction = useGameStore((s) => s.myFaction)
    const isSpectator = useGameStore((s) => s.isSpectator)
    const storeCardIds = useGameStore((s) => s.selectedCardIds)
    const storeTargets = useGameStore((s) => s.selectedTargets)
    const storeSelectionOwner = useGameStore((s) => s.selectionOwner)
    const storeToggleCard = useGameStore((s) => s.toggleCardSelection)
    const storeToggleTarget = useGameStore((s) => s.toggleTargetSelection)
    const storeClearSelection = useGameStore((s) => s.clearSelection)
    const error = useGameStore((s) => s.error)
    const setError = useGameStore((s) => s.setError)
    // 观测：本局整页重渲了多少次（F3 浮层显示）。放 effect 里 = 只统计提交成功的渲染
    useEffect(() => { noteRender() })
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
    // 技能激活状态：点击技能按钮后进入激活模式，选牌/选目标后点确认发送
    const [activeSkillId, setActiveSkillId] = useState<string | null>(null)
    /** 手牌多到只能用清单视图时，允许临时切回牌面（拖动出牌仍需要牌面） */
    const [handForceCardRow, setHandForceCardRow] = useState(false)
    // 英魂弃牌：用于选择装备区的装备一起弃
    const [selectedEquipSlots, setSelectedEquipSlots] = useState<string[]>([])
    // 气泡提示
    const { tooltip, onEnter: tooltipEnter, onMove: tooltipMove, onLeave: tooltipLeave } = useTooltip(1500)
    /** 给按钮 / 小标签挂自绘悬停说明：与牌面、武将卡共用同一个 TooltipBubble，不再写原生 title */
    const hintTip = (text: string) => ({
        onMouseEnter: (e: React.MouseEvent) => tooltipEnter(e, { title: '', items: [{ name: '', desc: text }] }),
        onMouseMove: tooltipMove,
        onMouseLeave: tooltipLeave,
    })
    // AI 演算节奏：正常 / 快速 / 瞬时
    const [pace, setPace] = useState(getLocalPace())
    // 静音开关（含背景音乐），持久化在设置里
    const [muted, setMuted] = useState(() => getSettings().muted)
    const [voiceMuted, setVoiceMuted] = useState(() => getSettings().voiceMuted)
    const [boardRoomy, setBoardRoomy] = useState(() => getSettings().boardRoomy)
    const [voiceVolume, setVoiceVolume] = useState(() => getSettings().voiceVolume)
    // 右侧栏「菜单」：除「新开一局」外的功能都收在里面
    const [menuOpen, setMenuOpen] = useState(false)
    // 菜单内的「语音与音效」子面板（音效 / 语音 / 语音量合并成一项）
    const [avPanelOpen, setAvPanelOpen] = useState(false)
    const menuRef = useRef<HTMLDivElement | null>(null)
    useEffect(() => {
        if (!menuOpen) return
        const onDocDown = (e: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false)
        }
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false) }
        document.addEventListener('mousedown', onDocDown)
        document.addEventListener('keydown', onKey)
        return () => {
            document.removeEventListener('mousedown', onDocDown)
            document.removeEventListener('keydown', onKey)
        }
    }, [menuOpen])

    // 手牌区宽度：按张数算负间距，牌面尺寸保持不变
    const handRef = useRef<HTMLDivElement | null>(null)
    const [handWidth, setHandWidth] = useState(0)
    const [handHeight, setHandHeight] = useState(0)
    useLayoutEffect(() => {
        const el = handRef.current
        if (!el) return
        const update = () => {
            setHandWidth(el.clientWidth)
            setHandHeight(el.clientHeight)
        }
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
    const [handSortMode, setHandSortMode] = useState<'default' | 'type' | 'suit' | 'rank'>('default')
    const [handOrder, setHandOrder] = useState<string[]>([])
    // 日志面板默认只渲染最近若干条，超长对局里前面的日志可手动展开
    const [showAllLog, setShowAllLog] = useState(false)
    // 日志降噪：按事件类型筛选 + 折叠整个日志流（主视角卡仍常驻右栏底部）
    const [logFilter, setLogFilter] = useState<'all' | 'brief' | 'ally' | 'enemy'>('all')
    // 右侧栏主视图：常驻出牌动态；游戏日志作为备用标签页
    const [sideTab, setSideTab] = useState<'feed' | 'log'>('feed')
    const playFeed = usePlayFeed(
        gameState?.fx,
        gameState?.matchId,
        gameState?.fx && gameState.fx.length > 0 ? gameState.fx[gameState.fx.length - 1].seq : 0,
    )

    // 复盘：点日志复制 ID，并攒成本机清单，之后一次性粘给分析脚本
    const [reviewNotice, setReviewNotice] = useState('')
    const [reviewCount, setReviewCount] = useState(() => getReviewQueue().length)
    // 报 bug：点中的日志所在的操作步（报 bug 以它为准；没点过就是最近一步）
    const [bugAnchor, setBugAnchor] = useState<LogEntry | null>(null)
    // 报 bug：先让用户填一句描述，再把描述 + 种子 + 对局上下文复制为 Markdown
    const [bugDialogOpen, setBugDialogOpen] = useState(false)
    const [bugDescription, setBugDescription] = useState('')
    // 报 bug 弹窗：Esc 关闭
    useEffect(() => {
        if (!bugDialogOpen) return
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setBugDialogOpen(false) }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [bugDialogOpen])
    const [confirmRequest, setConfirmRequest] = useState<ConfirmRequest | null>(null)
    const reviewNoticeTimer = useRef<number | null>(null)
    useEffect(() => () => {
        if (reviewNoticeTimer.current !== null) window.clearTimeout(reviewNoticeTimer.current)
    }, [])
    // 复盘清单只服务当前这局：换局后旧 ID 不能再带进来
    const reviewMatchId = gameState?.matchId
    useEffect(() => {
        if (!reviewMatchId) return
        setReviewCount(pruneReviewQueue(reviewMatchId).length)
        setBugAnchor(null)
    }, [reviewMatchId])

    function notifyReview(text: string) {
        setReviewNotice(text)
        if (reviewNoticeTimer.current !== null) window.clearTimeout(reviewNoticeTimer.current)
        reviewNoticeTimer.current = window.setTimeout(() => setReviewNotice(''), 2800)
    }

    async function handleLogClick(entry: LogEntry) {
        setBugAnchor(entry)
        const id = logReviewId(entry)
        if (!id) {
            notifyReview('这条日志没有复盘 ID（在线对局不落在本机记录）')
            return
        }
        setReviewCount(pushReviewId(id).length)
        notifyReview(await copyText(id) ? `已复制 ${id}` : `剪贴板不可用，请手动记录 ${id}`)
    }

    // 报 bug：把「用户描述 + 种子 + 对局上下文 + 焦点附近日志」拼成 Markdown 复制到剪贴板
    async function handleCopyBugReport() {
        const anchor = bugAnchor ? { actionSeq: bugAnchor.actionSeq, logSeq: bugAnchor.seq } : null
        const report = buildLocalBugReportMarkdown(anchor, bugDescription)
        if (!report) {
            notifyReview('没有可导出的对局现场（本局还没有操作记录）')
            return
        }
        setBugDialogOpen(false)
        notifyReview(await copyText(report)
            ? '已复制 bug 报告（描述 + 种子 + 对局上下文），直接粘贴到对话里即可'
            : '剪贴板不可用，请重试或手动反馈')
    }

    // 日志行的点击回调用稳定引用包一层：函数每渲染都新建，直接传给 `memo(LogRow)`
    // 会让每行每次都被"更新"，`memo` 形同虚设。
    const logClickRef = useRef(handleLogClick)
    logClickRef.current = handleLogClick
    const handleLogRowClick = useCallback((entry: LogEntry) => { void logClickRef.current(entry) }, [])

    async function handleCopyReviewQueue() {        const ids = getReviewQueue().map((m) => m.id)
        if (ids.length === 0) {
            notifyReview('复盘清单为空：点击任意日志即可收集')
            return
        }
        notifyReview(await copyText(ids.join('\n')) ? `已复制 ${ids.length} 条复盘 ID` : '剪贴板不可用')
    }

    function handleClearReviewQueue() {
        if (getReviewQueue().length === 0) return
        setConfirmRequest({
            title: '清空复盘清单',
            message: '清空复盘清单？（不影响已导出的对局日志）',
            confirmLabel: '清空',
            onConfirm: () => {
                clearReviewQueue()
                setReviewCount(0)
                notifyReview('复盘清单已清空')
            },
        })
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
    const isBloody = gameState.mode === 'bloody_battle'
    const isFour = gameState.mode === 'four_vs_four' || isBloody
    // 模式判定以对局状态为准：刷新 / 会话丢失时 getRogueBattleStatus() 会返回 undefined，
    // 不能因此退回统率三军的行动单元面板。
    const rogueMode = isSpireVariant(gameState.variant)
    // 座位角标写什么由模式决定：只有统率三军有「主帅 / 前锋」这层身份，
    // 斗地主与欢乐成双只分阵营，写「帅 / 锋」是错的（那是统率的词）；4v4 另标座位号与主公。
    const seatBadge: 'role' | 'faction' | 'none' | 'four' | 'ddz' = rogueMode ? 'none'
        : isFour ? 'four'
            : isDdz ? 'ddz'
                : isPair ? 'faction' : 'role'
    // 身份文案统一给座位角标和阵亡印章用：斗地主写地主/农民，不再只写暖/冷
    // 身份文案统一给座位角标和阵亡印章用：文案表只在 view-card 的 roleLabelOf 维护一份；
    // 爬塔不标身份（座位角标也是 none）。
    const identityLabelOf = (g: GeneralClientView): string | undefined =>
        rogueMode ? undefined : roleLabelOf(g, { isDdz, isPair, isFour, rogueMode })

    // 统率三军暖色方在 generals 数组中是 暖B→暖主→暖A，需要反转为 暖A→暖主→暖B 以形成环形座次；
    // 爬塔的 allyIds 是 主将→队友 的顺序，不适用这套环形反转。
    const myRaw = generals.filter((g) => g.faction === myFaction)
    const oppRaw = generals.filter((g) => g.faction !== myFaction)
    // 欢乐成双固定座次（逆时针）：1、4 号位在上排，2、3 号位在下排。
    // 己方是冷色（上排）时把己方行整体移到上方，保证 1 号位始终在左上角。
    const pairRows = isPair && myFaction ? pairBoardSeats(myFaction) : null
    const myGenerals = pairRows
        ? pairRows.mySeats.map((i) => generals[i]).filter((g): g is GeneralClientView => !!g)
        : isFour ? myRaw
            : myFaction === Faction.WARM && !rogueMode ? [...myRaw].reverse() : myRaw
    const oppGenerals = pairRows
        ? pairRows.oppSeats.map((i) => generals[i]).filter((g): g is GeneralClientView => !!g)
        : isFour ? oppRaw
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
            .filter((s) => !(s.commanderOnly && activeGeneral.seatRole !== SeatRole.COMMANDER && activeGeneral.seatRole !== SeatRole.FOUR_LORD))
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
    // 行动中 / 思考中：默认写「行动中」，深度搜索导致较长时间没有新动静时才改写成「思考中」
    const [slowThinking, setSlowThinking] = useState(false)
    useEffect(() => {
        if (!aiThinking) {
            setSlowThinking(false)
            return
        }
        setSlowThinking(false)
        const timer = window.setTimeout(() => setSlowThinking(true), 600)
        return () => window.clearTimeout(timer)
    }, [aiThinking, gameState])

    // 爬塔战斗的关键信息（非爬塔对局为 undefined，不影响其他模式）
    const rogue = getRogueBattleStatus()
    // 战斗内查看：战法详情 / 公有牌堆（只读弹层，不改变对局状态）
    const [rogueDeckOpen, setRogueDeckOpen] = useState(false)
    const [rogueTacticsOpen, setRogueTacticsOpen] = useState(false)

    // 是否需要选择行动单元（3v3 座次制）：step=0（先手选）或 step=2（后手选）或 step=4/5（剩余边锋选顺序），且轮到我方
    // 让先选择期间不显示；爬塔没有主帅/边锋与行动单元，按座次逐个行动，始终不显示这套面板。
    const needChooseUnit = !isPair && !isFour && !rogueMode && roundState &&
        !roundState.waitingForYield &&
        (roundState.currentActionStep === 0 || roundState.currentActionStep === 2 ||
            roundState.currentActionStep === 4 || roundState.currentActionStep === 5) &&
        isMyTurn && activeGeneralIndex === -1

    // 查看哪个武将的手牌（点击己方武将切换）
    // 优先级：手动选择 > 需要响应的武将 > 当前行动武将
    const [viewingGeneralIdx, setViewingGeneralIdx] = useState<number | null>(null)
    const [feedPingSeat, setFeedPingSeat] = useState<number | null>(null)
    const feedPingTimerRef = useRef<number | null>(null)
    const locateSeatFromFeed = useCallback((seat: number) => {
        if (seat < 0 || !generals[seat]) return
        setFeedPingSeat(seat)
        if (feedPingTimerRef.current !== null) window.clearTimeout(feedPingTimerRef.current)
        feedPingTimerRef.current = window.setTimeout(() => setFeedPingSeat(null), 1400)
    }, [generals])
    useEffect(() => () => {
        if (feedPingTimerRef.current !== null) window.clearTimeout(feedPingTimerRef.current)
    }, [])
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
    const filteredLog = logFilter === 'brief'
        ? condenseLogEntries(visibleLog)
        : visibleLog.filter((entry) => {
            if (logFilter === 'ally') return isMyFactionLogEntry(entry, generals, myFaction)
            if (logFilter === 'enemy') return isEnemyLogEntry(entry, generals, myFaction)
            return true
        })
    const displayGeneral = displayGeneralIdx >= 0 ? generals[displayGeneralIdx] : null
    const isViewingActive = displayGeneralIdx === activeGeneralIndex
    const isViewingResponding = respondingIdx !== null && displayGeneralIdx === respondingIdx
    const isViewingMyGeneral = displayGeneral?.faction === myFaction

    // 视角卡上的技能：主动技画成按钮（点不了就灰），锁定 / 觉醒 / 限定 / 被动画成带角标的标签。
    // 「武将只要拥有技能就显示」——所以技能行不再只在出牌阶段出现，回合外也照常列出来。
    const viewSkillDefs = displayGeneral
        ? [...ACTIVE_SKILLS_FOR(displayGeneral.generalId), ...acquiredSkillDefs(displayGeneral),
            ...rennengSkillDefsFor(generals, displayGeneralIdx), ...huangtianSkillDefsFor(generals, displayGeneralIdx)]
            .filter((s) => !(displayGeneral.lostSkills ?? []).includes(s.id))
            .filter((s) => !(s.commanderOnly && displayGeneral.seatRole !== SeatRole.COMMANDER && displayGeneral.seatRole !== SeatRole.FOUR_LORD))
        : []
    const viewSkillTags = displayGeneral ? panelSkillDefsOf(displayGeneral) : []

    // 手牌展示顺序：整理手牌时拍下的牌序快照，新摸到的牌排在已整理部分之后
    const sortedHandCards = sortHandCards(displayGeneral?.hand ?? [], handOrder)
    // 可交互：正在查看活动武将或响应武将；酒色还允许点女性角色的装备栏（那张牌能当【酒】）
    const isViewingJiuseEquipSource = activeSkillId === 'dongzhuo_jiuse'
        && displayGeneralIdx >= 0
        && displayGeneralIdx !== activeGeneralIndex
        && getGeneralById(displayGeneral?.generalId ?? '')?.gender === 'female'
    const canSelectCards = (isViewingActive || isViewingResponding || isViewingJiuseEquipSource)
        && canInteractWithHand
    // 出牌阶段（未进技能/响应）可直接使用的牌集合：可用性统一问引擎
    const canDimUnplayable = isActionPhase && isMyTurn && isViewingActive && !activeSkillId
        && !gameState.pendingResponse && !gameState.negateWindow
    const playableCardIdSet = (() => {
        if (!canDimUnplayable) return null
        const st = getLocalState()
        const engActive = st?.generals[st.activeGeneralIndex]
        if (!st || !engActive) return null
        const ids = usableCardIds(st, engActive.playerId)
        return ids.length > 0 ? new Set(ids) : null
    })()
    // 当前是否有可把牌转化的主动技能（武圣 / 龙胆之类）：用于区分「可转化」与彻底不可用
    const hasConversionSkill = activeSkillDefs.some((s) => /当【|视为|可当/.test(s.desc ?? ''))
    const handCardVisual = (card: Card): 'usable' | 'unusable' | 'convertible' | undefined => {
        if (selectedCardIds.includes(card.id)) return undefined
        if (activeSkillId) return handCardDimmed(card) ? 'unusable' : 'usable'
        if (!playableCardIdSet) return undefined
        if (playableCardIdSet.has(card.id)) return 'usable'
        return hasConversionSkill ? 'convertible' : 'unusable'
    }
    // 压暗只表示「当前选牌不收这张」（技能限牌名等场景）；出牌阶段「不可用牌」统一交给
    // cardVisual（card-visual-unusable）分级，不能再叠加 .dimmed 的双重压暗。
    const handCardDimmed = (card: Card) => {
        if (canSelectCards
            && (activeSkillId === 'chengong_mingce' || activeSkillId === 'chengong_jie_mingce')
            && !isMingceCard(card)) return true
        return false
    }

    // 手牌一多就压缩间距而不是缩牌面：牌面尺寸固定，逐步叠压直到放得下；
    // 压到牌面读不全时打开左侧窄条信息列，压到窄条也放不下时改显紧凑清单
    const handCardMetrics = handCardMetricsOf(sortedHandCards.length, handWidth, handHeight)
    const useHandListView = handCardMetrics.listMode && !handForceCardRow

    // 弃牌阶段还需弃置的张数：手牌数 - 当前手牌上限。
    // 上限不能写成体力值——结营（+2）、巨贾、绝境、劫营这些加值都在 getHandLimit 里，
    // 用体力算会把「其实不用弃」的局面提示成还需弃几张。
    const discardNeed = discardNeedOf(
        displayGeneral as unknown as GeneralInstance | undefined, isDiscardPhase, isMyTurn)

    // 右下角主视角卡的小字「手牌数/手牌上限」：上限与上面弃牌提示同源，不能直接写体力值。
    // 观战/看不到手牌时没有 hand 数组，退回「上限=体力值」——getHandLimit 要逐张滤手牌，给不出数组会抛。
    const viewHandLimit = displayGeneral && Array.isArray(displayGeneral.hand)
        ? getHandLimit(displayGeneral as unknown as GeneralInstance)
        : (displayGeneral?.hp ?? 0)

    // 装备栏能不能点：判定规则全在 selectors.equipSelectFilterOf，这里只取一次给左下角的栏
    const equipSelectFilter = equipSelectFilterOf({
        activeSkillId,
        isResponding: !!(myPendingResponse && isViewingResponding),
        pendingResponse,
        responders: gameState.generals,
        viewingGender: displayGeneral ? getGeneralById(displayGeneral.generalId)?.gender : undefined,
    })

    // 当前情境下手牌最多能选中几张：出牌阶段单选，弃牌阶段最多弃到阈值，技能/响应按需放宽
    const handSelectionLimit = handSelectionLimitOf({
        myPendingResponse,
        pendingResponse,
        respondingGeneralId: respondingIdx === null ? undefined : generals[respondingIdx]?.generalId,
        isActionPhase,
        isDiscardPhase,
        isMyTurn,
        activeSkillId,
        discardNeed,
    })


    // 明策：只能交给装备牌或【杀】
    const isMingceCard = (card: Card): boolean =>
        card.category === CardCategory.EQUIPMENT
        || card.name === BasicCardName.ATTACK
        || card.name === BasicCardName.FIRE_SLASH
        || card.name === BasicCardName.THUNDER_SLASH

    /**
     * 整理手牌：点一次只做一次顺序调换（快照），之后保持该顺序，不会持续重排。
     * 顺序循环：类别 → 花色 → 点数 → 恢复原序
     */
    function arrangeHand() {
        const hand = displayGeneral?.hand ?? []
        const next: 'default' | 'type' | 'suit' | 'rank' =
            handSortMode === 'default' ? 'type'
                : handSortMode === 'type' ? 'suit'
                    : handSortMode === 'suit' ? 'rank' : 'default'
        setHandSortMode(next)
        if (next === 'default') {
            setHandOrder([])
            return
        }
        const catRank = (c: Card) => c.category === CardCategory.BASIC ? 0 : c.category === CardCategory.TRICK ? 1 : 2
        const suitRank = (s: CardSuit) => s === CardSuit.SPADE ? 0 : s === CardSuit.HEART ? 1 : s === CardSuit.CLUB ? 2 : 3
        const sorted = [...hand].sort((a, b) => next === 'suit'
            ? (suitRank(a.suit) - suitRank(b.suit)) || (a.value - b.value)
            : next === 'rank'
                ? (b.value - a.value) || (suitRank(a.suit) - suitRank(b.suit))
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
        if (activeSkillId === 'chengong_mingce' || activeSkillId === 'chengong_jie_mingce') {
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
    const [playBanner, setPlayBanner] = useState<{ name: string; key: number; actor?: number; variant?: 'center' | 'ticker' } | null>(null)
    // 出牌播报只停留一拍，过时清掉 DOM，别让旧播报和后续弹窗/提示叠在一起
    useEffect(() => {
        if (!playBanner) return
        const key = playBanner.key
        const timer = window.setTimeout(() => {
            setPlayBanner((prev) => (prev && prev.key === key ? null : prev))
        }, 1700)
        return () => window.clearTimeout(timer)
    }, [playBanner?.key])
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
        // 卷軸展開：新的回合开始（评审保留动效）
        if (turnPhase === TurnPhase.TURN_START) {
            fxRef.current?.inkClip({ key: 'scrollOpen' })
        }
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
        const targetView = generals[idx] as any
        // 调虎离山 / 问计（已离场）：不能成为牌的目标
        if (card?.name === TrickCardName.DIAOHU_LISHAN) {
            if (!targetView || !targetView.alive || targetView === activeGeneral) return false
            if (targetView.wenjiShadow || targetView.diaohuShadow) return false
            if (targetView.jianEImmuneThisTurn) return false
            const isBlack = card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB
            const weimu = isBlack && ['jiaxu_weimu', 'jiaxu_jie_weimu', 'jiaxu_sp_weimu']
                .some(id => generalHasSkillMaybe(targetView, id))
            return !weimu
        }
        const needsNear = card?.name === TrickCardName.STEAL
            || card?.name === TrickCardName.SUPPLY_SHORTAGE
        if (!needsNear || !activeGeneral) return true
        const target = generals[idx]
        if (!target || !target.alive || target === activeGeneral) return false
        const hasQicai =generalIdHasSkill(activeGeneral.generalId, 'huangyueying_qicai')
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

    /**
     * 距离受限的牌（【杀】/【顺手牵羊】/【兵粮寸断】）选在手里时，打不到 / 够不着的角色半透明化。
     * 只做「能不能指定」的视觉反馈，不显示距离或攻击范围的数值。
     */
    const distanceDimOf = (idx: number): boolean => {
        if (!isActionPhase || !isMyTurn || activeSkillId || myPendingResponse || gameState.negateWindow) return false
        if (!selectedCard || !activeGeneral) return false
        const target = generals[idx]
        if (!target || !target.alive || idx === activeGeneralIndex) return false
        const isSlash = selectedCard.name === BasicCardName.ATTACK
            || selectedCard.name === BasicCardName.FIRE_SLASH
            || selectedCard.name === BasicCardName.THUNDER_SLASH
        if (isSlash) return !getAttackRange(activeGeneral, target, generals).inRange
        if (selectedCard.name === TrickCardName.STEAL || selectedCard.name === TrickCardName.SUPPLY_SHORTAGE) {
            return !canTargetWithSelectedCard(idx)
        }
        return false
    }

    /** 引擎口径的「唯一合法目标」：只对单目标牌生效，选中牌即锁上目标，但仍需点「出牌」 */
    const soleLegalTargetFor = (card: Card | undefined): number | null => {
        if (!card || !activeGeneral || displayGeneral !== activeGeneral) return null
        // 群体锦囊没有目标可选；借刀杀人（两段目标）/铁索（1-2 人）都不算「唯一目标」
        if (isAoeCardName(card.name)) return null
        if (card.name === TrickCardName.BORROW_SWORD || card.name === TrickCardName.IRON_CHAIN) return null
        // 只有【杀】可能因武器/技能合法指定多人；其余牌的 targets 由引擎给出，唯一即锁
        const isSlash = card.name === BasicCardName.ATTACK
            || card.name === BasicCardName.FIRE_SLASH
            || card.name === BasicCardName.THUNDER_SLASH
        if (isSlash && maxTargetsForCard(card) > 1) return null
        const state = getLocalState()
        const engineActive = state?.generals[state.activeGeneralIndex]
        if (!state || !engineActive || state.activeGeneralIndex !== activeGeneralIndex) return null
        const info = cardUseInfo(state, engineActive.playerId, card.id)
        if (!info.usable || info.targets.length !== 1) return null
        return info.targets[0]
    }

    // 铁索连环 / 调虎离山必须指定 1-2 名角色，不能空目标使用
    const isIronChainSelected = selectedCard?.name === TrickCardName.IRON_CHAIN
    const isDiaohuSelected = selectedCard?.name === TrickCardName.DIAOHU_LISHAN
    const ironChainTargetReady = !(isIronChainSelected || isDiaohuSelected) || selectedTargets.length > 0
    const cardOwnerHasSkill = (id: string) => generalHasSkillMaybe(displayGeneral, id)
    /** 某张牌最多可指定的目标数：杀受武器/技能加成，其余单目标牌固定 1 */
    function maxTargetsForCard(card: Card | undefined): number {
        if (!card) return Infinity
        // 调虎离山与铁索连环一样最多指定 2 名角色
        if (card.name === TrickCardName.DIAOHU_LISHAN) return 2
        if (card.name === TrickCardName.IRON_CHAIN) return Infinity
        const isSlash = card.name === BasicCardName.ATTACK
            || card.name === BasicCardName.FIRE_SLASH
            || card.name === BasicCardName.THUNDER_SLASH
        if (!isSlash) return SINGLE_TARGET_CARD_NAMES.includes(card.name as string) ? 1 : Infinity
        if (!displayGeneral) return 1
        let max = 1
        if (displayGeneral.equip.weapon?.name === EquipmentCardName.FANGTIAN_HALBERD) {
            const fangtianReady = gameState?.weaponEnhance === true
                ? generals.filter(g => g.alive && g.faction === displayGeneral.faction).length
                    < generals.filter(g => g.alive && g.faction !== displayGeneral.faction).length
                : (displayGeneral.hand?.length ?? 0) === 1
            if (fangtianReady) max = 3
        }
        if (cardOwnerHasSkill('dingfeng_duanbing')) max = Math.max(max, 2)
        if (cardOwnerHasSkill('chengpu_lihuo')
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
        || activeSkillId === 'lusu_jie_dimeng'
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
        // 群体锦囊目标由引擎内部展开，不通过点选添加
        if (selectedCard && isAoeCardName(selectedCard.name)) return
        if (!canTargetWithSelectedCard(i)) {
            if (selectedCard?.name === TrickCardName.DIAOHU_LISHAN) {
                const tv = generals[i] as any
                if (i === activeGeneralIndex) setError('【调虎离山】不能对自己使用')
                else if (!tv?.alive) setError('【调虎离山】的目标须为存活角色')
                else setError('【调虎离山】不能指定该角色')
            } else {
                // 距离 / 攻击范围只在卡面上以半透明表达，不在报错里报数值
                setError(`【${cardNameOf(selectedCard?.name ?? '')}】够不到该角色`)
            }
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
        const auto = autoTargetIndexFor(card) ?? soleLegalTargetFor(card)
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
            const hasZhenshan =generalIdHasSkill(responder?.generalId ?? '', 'quancong_zhenshan')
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
        if (isPair || isDdz || isFour || rogueMode || !isAoeCard || activeGeneralIndex < 0) return null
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
        if (isPair || isDdz || isFour || rogueMode || !isAoeCard || !selectedCard || activeGeneralIndex < 0) return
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
            ? { direction: isPair || isDdz || isFour || rogueMode ? 'counterclockwise' : aoeDirection }
            : undefined
        // 武圣模式：通知服务端红色牌当杀
        if (activeSkillId === 'guanyu_wusheng') {
            extra = { ...extra, wusheng: true }
        }
        // 义继模式（SP关平）：通知服务端红色牌当杀
        if (activeSkillId === 'guanping_sp_yiji') {
            extra = { ...extra, yiji: true }
        }
        // 疠火模式（程普）：通知服务端此【杀】改为火【杀】
        if (activeSkillId === 'chengpu_lihuo') {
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

    // 竭勇（界关平）：手牌中最后一张红色牌当【杀】使用
    function handleJieyongUse() {
        if (!selectedCard) return
        captureHandFlight(selectedCard.id)
        emit.useCard({ cardId: selectedCard.id, targetIndices: selectedTargets, extra: { jieyong: true } })
        clearSelection()
    }

    function handleConfirmSkill() {        if (!activeSkillId) return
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
        ['barbarians', 'arrows', 'peach_garden', 'harvest', 'yiyi_dailao'].includes(name)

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
        if (card.name === TrickCardName.IRON_CHAIN || card.name === TrickCardName.DIAOHU_LISHAN) {
            maxTargets = Math.min(maxTargets, 2)
        }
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
                        extra: { direction: isPair || isDdz || isFour || rogueMode ? 'counterclockwise' : aoeDirectionRef.current },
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
        const picked = selectedCardIds.length + selectedTargets.length
        if (hasUsableCardInAction() || picked > 0) {
            setConfirmRequest({
                title: '结束出牌',
                message: picked > 0
                    ? `还有已选中的牌 / 目标（${picked} 项），确定结束出牌吗？`
                    : '手上还有可以使用的牌，确定结束出牌吗？',
                confirmLabel: '结束出牌',
                onConfirm: () => emit.endTurn(),
            })
            return
        }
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

    // 操作坞的统一入参：一次打包，别让 59 个响应块各自设计 props（见 game/dock/context.ts 的约定）
    const dockCtx: DockCtx = {
        gameState, generals, myFaction, isDdz, isPair, isFour, rogueMode,
        needChooseUnit,
        isMyTurn, isActionPhase, isDiscardPhase,
        displayGeneral, activeGeneral, activeGeneralIndex, isViewingActive, isViewingResponding,
        pendingResponse, myPendingResponse, hasPendingOptions, jianmiePromptOwner,
        selectedCardIds, selectedTargets, selectedCard, discardPile, toggleTargetSelection, clearSelection, setSelection,
        selectedEquipSlots, setSelectedEquipSlots,
        yinghunTarget, setYinghunTarget, jinjinPicked, setJinjinPicked,
        dengfengPicked, setDengfengPicked, zongxuanPicked, setZongxuanPicked,
        activeSkillId, activeSkillDefs,
        isAoeCard, aoeDirection, setAoeDirection, aoeDirectionLabels,
        isIronChainSelected, ironChainTargetReady, discardNeed, setViewingGeneralIdx,
        activationCtx, activationCardSelect, activationTargetSelect,
        activationMinCards, activationMaxCards, activationMinTargets, activationMaxTargets, activationTargetCandidates,
        handleUseCard, handleEndTurn, handleDiscard, handleRecast, handleHuomoUse, handleWeimuUse, handleJieyongUse,
        handleConfirmSkill, handleCancelSkill, handleRespond,
        respondTargetSelect, tooltipEnter, tooltipMove, tooltipLeave,
    }

    /* 选目标/选武将不再在询问条里列按钮：坞里只留一句提示，候选卡直接在牌桌上点亮，点卡即选 */
    const boardPrompt = boardTargetPromptOf(dockCtx)
    const boardPick = (i: number): boolean => {
        if (!boardPrompt) return false
        if (boardPrompt.candidates.includes(i)) boardPrompt.pick(i)
        return true
    }
    const isBoardCandidate = (i: number): boolean => !!boardPrompt && boardPrompt.candidates.includes(i)

    return (
        <>
        <div className={`game-page${isPair || isFour ? ' layout-pair' : ''}${boardRoomy ? ' board-roomy' : ''}`}>
          <div className={`game-main${mineOnTop ? ' pair-mine-top' : ''}`}>
            {/* 塔防单层战斗的顶部信息条：只读单局会话的战场快照，不复制一份塔防界面 */}
            {(() => {
                if (!isTdBattleActive()) return null
                const info = tdBattleBarInfo(getTdSession())
                if (!info) return null
                return (
                    <div className="td-battle-bar">
                        <b className="td-battle-tag">塔防</b>
                        <span {...hintTip('难度 0–5，累积生效')}>难度 {info.difficulty}</span>
                        <span {...hintTip('帅旗耐久归零则整场失败')}>帅旗 {info.flagHp}/{info.flagMax}</span>
                        <span {...hintTip(`共 ${info.ringTotal} 环`)}>第 {info.ring}/{info.ringTotal} 环</span>
                        <span {...hintTip('本环第几轮')}>第 {info.round} 轮</span>
                        {info.floor && info.floorLabel && (
                            <span {...hintTip('S：本层敌方上行值之和；C：本层我方牵制值之和（只按武将推导）；S < C 表示已成牵制')}>
                                {info.floorLabel} S {info.s} / C {info.c}{info.contained ? ' · 牵制' : ''}
                            </span>
                        )}
                        <span {...hintTip('本轮部署剩余费用（含结转）')}>费用 {info.fee}</span>
                    </div>
                )
            })()}
            {/* 顶部对局状态条：轮次 / 当前阶段 / 当前行动者 / 牌堆余牌 集中在一行（塔防有自己顶部信息条，不重复挂） */}
            {!isTdBattleActive() && (() => {
                const activeName = activeGeneral
                    ? (GENERAL_NAMES[activeGeneral.generalId] ?? activeGeneral.generalId)
                    : ''
                return (
                    <div className="table-statusbar" {...hintTip('对局状态：轮次 · 当前阶段 · 当前行动者 · 牌堆余牌')}>
                        <span className="tsb-item tsb-round">第 <b>{Math.max(1, roundState?.roundNumber ?? 1)}</b> 轮</span>
                        <span className="tsb-sep" aria-hidden="true" />
                        <span className="tsb-item tsb-phase">{PHASE_BANNER_LABEL[turnPhase] ?? '—'}</span>
                        <span className="tsb-sep" aria-hidden="true" />
                        <span className={`tsb-item tsb-actor${isMyTurn ? ' mine' : ''}`}>
                            <i className="tsb-dot" aria-hidden="true" />
                            {activeGeneral
                                ? `${activeName}${isMyTurn ? '（你）' : ''}`
                                : '等待行动'}
                        </span>
                        <span className="tsb-sep" aria-hidden="true" />
                        <span className="tsb-item table-chip-deck">牌堆 <b>{gameState.deckCount}</b></span>
                    </div>
                )
            })()}
            <div className="table-chips">
                <div className="table-chip click" role="button" tabIndex={0}
                    {...hintTip('查看公开信息下的剩余关键牌')}
                    onClick={openPoolStats}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') openPoolStats() }}>
                    记牌
                </div>
                <div className="table-chip click table-chip-discard" role="button" tabIndex={0}
                    {...hintTip('点击查看弃牌堆')}
                    onClick={() => setShowDiscard(true)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setShowDiscard(true) }}>
                    弃牌<b>{discardPile.length}</b>
                </div>
                {(gameState.delayedPindianPairs?.length ?? 0) > 0 && (
                    <div className="table-chip table-chip-pindian" {...hintTip(`延时拼点：${(gameState.delayedPindianPairs ?? []).map((p) => {
                        const a = GENERAL_NAMES[generals[p.initiatorIndex]?.generalId ?? ''] ?? '该角色'
                        const b = GENERAL_NAMES[generals[p.opponentIndex]?.generalId ?? ''] ?? '该角色'
                        return `【${p.skillName}】${a} 对 ${b}`
                    }).join('、')}（拼点牌已扣置，待【技能】公开）`)}>
                        扣置拼点<b>{gameState.delayedPindianPairs?.length ?? 0}</b>
                    </div>
                )}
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
                            thinking={aiThinking && slowThinking}
                            isTarget={selectedTargets.includes(idx)}
                            isDragAllowed={!!dragVisual?.allowed.includes(idx)}
                            seatBadge={seatBadge}
                            identityLabel={identityLabelOf(g)}
                            ping={feedPingSeat === idx}
                            fx={fx ? (fx.target === idx ? fx.kind : (fx.from === idx ? 'cast' : null)) : null}
                            isCandidate={isBoardCandidate(idx)}
                            isUnreachable={distanceDimOf(idx)}
                            targetOrder={selectedTargets.includes(idx) ? selectedTargets.indexOf(idx) + 1 : undefined}
                            onRightClick={selectedTargets.includes(idx) ? () => { toggleTargetSelection(idx); sfx('tick') } : undefined}
                            onSelect={isSingleSelectSkill
                                ? (i) => { if (boardPick(i)) return; if (handlePendingTargetPick(i)) return; if (canTargetWithSelectedCard(i)) setSelection({ selectedTargets: [i] }) }
                                : (i) => { if (boardPick(i)) return; if (handlePendingTargetPick(i)) return; toggleTarget(i) }
                            }
                            onTooltipEnter={(e) => { const c = generalTooltipById(g.generalId, g.acquiredSkills, g); if (c) tooltipEnter(e, c) }}
                            onEquipTooltip={(e, card) => tooltipEnter(e, equipTooltipContent(card))}
                            onTextTooltip={(e, text) => tooltipEnter(e, { title: '', items: [{ name: '', desc: text }] })}
                            onTooltipMove={tooltipMove}
                            onTooltipLeave={tooltipLeave}
                        />
                    )
                })}
            </div>

            {/* 中央区域 */}
            <div className="game-center ask-overlay">

                {/* 让先选择（仅冷色方、仅第1大回合前） */}
                {!isPair && !isFour && !rogueMode && roundState?.waitingForYield && myFaction === Faction.COOL && (
                    <div className="action-unit-choice">
                        <div className="action-choice-label action-choice-warn">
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
                {!isPair && !isFour && !rogueMode && roundState?.waitingForYield && myFaction === Faction.WARM && (
                    <div className="action-unit-choice">
                        <div className="action-choice-label">等待冷色方选择先手/让先...</div>
                    </div>
                )}

                {needChooseUnit && (
                    <ActionUnitPanel
                        roundState={roundState}
                        generals={generals}
                        myFaction={myFaction}
                        onChoose={(choice) => emit.chooseActionUnit(choice)}
                    />
                )}

                {/* ── 无懈可击面板 ── */}
                {gameState.negateWindow && (
                    <NegatePanel
                        window={gameState.negateWindow}
                        generals={generals}
                        myFaction={myFaction}
                        onRespond={(payload) => emit.negateRespond(payload)}
                    />
                )}

                {pendingResponse && (
                    <div className={`pending-response-banner ${pendingResponse.type === ResponseType.PEACH_SAVE_ASK ? 'dying-alert' : ''}`}>
                        {pendingResponseDescOf({ pendingResponse, generals, myFaction, isPair, jianmiePromptOwner })}
                    </div>
                )}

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
                    return (
                        <div className="mine-unit" key={g.generalId}>
                            {/* 手牌摞由 GeneralPanel 自己画在卡左侧，这里不再重复一块 */}
                            <GeneralPanel
                                key={g.generalId} general={g} index={idx}
                            isActive={idx === activeGeneralIndex}
                            thinking={aiThinking && slowThinking}
                            isTarget={selectedTargets.includes(idx)}
                            isDragAllowed={!!dragVisual?.allowed.includes(idx)}
                            seatBadge={seatBadge}
                            identityLabel={identityLabelOf(g)}
                            ping={feedPingSeat === idx}
                            /* 己方席位的装备照画：斗地主一个人看左下栏就够，但统率三军 / 欢乐成双
                               这类团队模式要一眼看全友方三名武将的装备，座位卡上不能省 */
                            fx={fx ? (fx.target === idx ? fx.kind : (fx.from === idx ? 'cast' : null)) : null}
                            isCandidate={isBoardCandidate(idx)}
                            isUnreachable={distanceDimOf(idx)}
                            targetOrder={selectedTargets.includes(idx) ? selectedTargets.indexOf(idx) + 1 : undefined}
                            onRightClick={selectedTargets.includes(idx) ? () => { toggleTargetSelection(idx); sfx('tick') } : undefined}
                            onSelect={(needTargetPick)
                                ? (i) => {
                                    if (boardPick(i)) return
                                    if (handlePendingTargetPick(i)) return
                                    // 遗计：不能选自己（有"保留"按钮），且单选模式
                                    // 雷击：可选任意存活角色（含自己），单选模式
                                    if (pendingResponse!.type !== ResponseType.SKILL_LEIJI_TARGET
                                        && i === pendingResponse!.targetGeneralIndex) return
                                    setSelection({ selectedTargets: [i] })
                                }
                                : (i) => {
                                    if (boardPick(i)) return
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
                            onTextTooltip={(e, text) => tooltipEnter(e, { title: '', items: [{ name: '', desc: text }] })}
                            onTooltipMove={tooltipMove}
                            onTooltipLeave={tooltipLeave}
                            />
                        </div>
                    )
                })}

            </div>

            {/* 底边带：装备栏（左下） | 手牌 | 主视角（右下）。
                三块的位置由 CSS 的 order 决定，不靠 DOM 顺序——飞牌动画按 .hand-area 里的坐标算，
                大段搬动 DOM 容易让起飞点算错。 */}
            <div className="hand-area">
                {/* 左下角装备栏：画当前视角武将的四件装备。技能/响应允许拿装备区的牌时，
                    这一栏的牌自己亮起来、直接点选，走的是和手牌同一条选牌通道 */}
                <EquipDock
                    general={displayGeneral}
                    selectable={canSelectCards ? equipSelectFilter : null}
                    selectedIds={selectedCardIds}
                    onClickCard={handleCardClick}
                    onEquipTooltip={(e, card) => tooltipEnter(e, equipTooltipContent(card))}
                    onTooltipMove={tooltipMove}
                    onTooltipLeave={tooltipLeave}
                />
                <HandArea
                    general={displayGeneral}
                    visible={isViewingMyGeneral}
                    cards={sortedHandCards}
                    metrics={handCardMetrics}
                    listMode={useHandListView}
                    forceCardRow={handForceCardRow}
                    onToggleForceCardRow={() => setHandForceCardRow(v => !v)}
                    onArrange={arrangeHand}
                    sortMode={handSortMode}
                    handRef={handRef}
                    selectable={canSelectCards}
                    activeSkillId={activeSkillId}
                    isMingceCard={isMingceCard}
                    selectedIds={selectedCardIds}
                    dimmed={handCardDimmed}
                    cardVisual={handCardVisual}
                    handLimit={viewHandLimit}
                    discardNeed={isDiscardPhase && isMyTurn ? discardNeed : 0}
                    discardStage={isDiscardPhase && isMyTurn && discardNeed > 0}
                    onClickCard={handleCardClick}
                    draggingCardId={dragVisual?.cardId}
                    onDragStart={startCardDrag}
                    tooltip={{ onEnter: tooltipEnter, onMove: tooltipMove, onLeave: tooltipLeave }}
                    /* 询问 / 操作条：不再浮在牌桌上方，而是和「整理手牌」并排——
                       它原来吸在 bottom:190px，会压住下排武将卡的装备栏 */
                    dock={(
                        <>
                            {/* 询问操作带：当前在等什么 + 已选牌/目标计数，紧贴按钮左侧 */}
                            <AskBand ctx={dockCtx} onRemoveTarget={(idx) => {
                                        toggleTargetSelection(idx)
                                        sfx('tick')
                                    }} />
                            <div className="action-btns action-dock">
                                {/* 行动引导：用一句话回答「现在该我做什么」，不再让人从一堆按钮里猜 */}
                                {/* 出牌按钮 / 技能询问面板 / 兜底响应：全在登记表里，见 game/dock/action-dock.tsx */}
                                <ActionDock ctx={dockCtx} />
                            </div>
                        </>
                    )}
                />
            </div>

          </div>
          {/* 右侧日志面板 */}
          <div className="game-log-sidebar">
            <div className="game-log-sidebar-header">
                <span className={isSpectator ? 'log-sidebar-title log-sidebar-title-spectator' : 'log-sidebar-title'}>
                    {isSpectator ? '观战中' : sideTab === 'feed' ? '牌局动态' : '游戏日志'}
                </span>
                <div className="log-side-tabs" role="tablist" aria-label="右侧栏视图">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={sideTab === 'feed'}
                        className={`log-side-tab${sideTab === 'feed' ? ' active' : ''}`}
                        onClick={() => setSideTab('feed')}
                    >
                        最近行动
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={sideTab === 'log'}
                        className={`log-side-tab${sideTab === 'log' ? ' active' : ''}`}
                        onClick={() => setSideTab('log')}
                    >
                        日志
                    </button>
                </div>
                <div className="log-sidebar-tools" ref={menuRef}>
                    <button className="log-sidebar-btn" aria-haspopup="menu" aria-expanded={menuOpen}
                        {...hintTip('教练 / 节奏 / 语音与音效 / 留白 / 报bug / 复盘')}
                        onClick={() => setMenuOpen((v) => !v)}>
                        菜单{menuOpen ? ' ▴' : ' ▾'}
                    </button>
                    {!isSpectator && (
                        <button className="log-sidebar-btn" {...hintTip('返回模式选择')} onClick={() => {
                            setConfirmRequest({
                                title: '新开一局',
                                message: '返回模式选择？（本局进度不会保留）',
                                confirmLabel: '返回',
                                onConfirm: () => {
                                    exitLocalMatch()
                                    navigate('/')
                                },
                            })
                        }}>
                            <img className="log-sidebar-btn-icon" src="/ui/sgsol/table/game__gamewindow/skill_window_close.png" alt="" aria-hidden="true" draggable={false} />
                            新开一局
                        </button>
                    )}
                    {menuOpen && (
                        <div className="log-sidebar-menu" role="menu">
                            <button className="log-menu-item" role="menuitem"
                                {...hintTip('让规则 AI 评一下这一手')}
                                onClick={() => { setMenuOpen(false); openCoach() }}>
                                <span>教练</span>
                                <span className="log-menu-sub">评估这一手</span>
                            </button>
                            {!isSpectator && (
                                <button className="log-menu-item" role="menuitem"
                                    {...hintTip('正常：动画播完就走（下限 300ms）；快速：下限 160ms')}
                                    onClick={() => {
                                        const next = pace >= PAUSE_NORMAL ? PAUSE_FAST : PAUSE_NORMAL
                                        setLocalPace(next)
                                        setPace(next)
                                        setMenuOpen(false)
                                    }}>
                                    <span>节奏</span>
                                    <span className="log-menu-sub">{pace >= PAUSE_NORMAL ? '正常' : '快速'}</span>
                                </button>
                            )}
                            {!isSpectator && (
                                <div className="log-menu-group">
                                    <button className="log-menu-item" role="menuitem" aria-expanded={avPanelOpen}
                                        {...hintTip('音效 / 语音 / 语音量合并在这里调整')}
                                        onClick={() => setAvPanelOpen((v) => !v)}>
                                        <span>语音与音效</span>
                                        <span className="log-menu-sub">
                                            {muted ? '全部静音' : voiceMuted ? '音效开 · 语音关' : `音效开 · 语音${voiceVolume === 0.6 ? '低' : voiceVolume === 0.8 ? '中' : '高'}`}
                                            {avPanelOpen ? ' ▴' : ' ▾'}
                                        </span>
                                    </button>
                                    {avPanelOpen && (
                                        <div className="log-menu-subpanel">
                                            <button className="log-menu-subitem"
                                                {...hintTip('开关全部音效（含背景音乐与语音）')}
                                                onClick={() => {
                                                    const next = saveSettings({ muted: !muted })
                                                    setMuted(next.muted)
                                                }}>
                                                <span>音效</span><b>{muted ? '关' : '开'}</b>
                                            </button>
                                            <button className="log-menu-subitem"
                                                {...hintTip('只开关武将语音台词（技能 / 出牌 / 阵亡 / 胜利），音效不受影响')}
                                                onClick={() => {
                                                    const next = saveSettings({ voiceMuted: !voiceMuted })
                                                    setVoiceMuted(next.voiceMuted)
                                                }}>
                                                <span>语音</span><b>{(muted || voiceMuted) ? '关' : '开'}</b>
                                            </button>
                                            {!muted && !voiceMuted && (
                                                <button className="log-menu-subitem"
                                                    {...hintTip('武将台词音量（低 / 中 / 高），与音效音量相互独立')}
                                                    onClick={() => {
                                                        const next = saveSettings({ voiceVolume: voiceVolume === 1 ? 0.6 : voiceVolume === 0.6 ? 0.8 : 1 })
                                                        setVoiceVolume(next.voiceVolume)
                                                    }}>
                                                    <span>语音量</span><b>{voiceVolume === 0.6 ? '低' : voiceVolume === 0.8 ? '中' : '高'}</b>
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}
                            {!isSpectator && (
                                <button className="log-menu-item" role="menuitem"
                                    {...hintTip('牌桌留白：放宽武将行间距与中央出牌区留白，减少贴边拥挤')}
                                    onClick={() => {
                                        const next = saveSettings({ boardRoomy: !boardRoomy })
                                        setBoardRoomy(next.boardRoomy)
                                        setMenuOpen(false)
                                    }}>
                                    <span>留白</span>
                                    <span className="log-menu-sub">{boardRoomy ? '宽松' : '标准'}</span>
                                </button>
                            )}
                            {!isSpectator && (
                                <button className="log-menu-item" role="menuitem"
                                    {...hintTip('导出点中日志所在步骤的现场包（没点过则取最近一步），用于离线复现 bug')}
                                    onClick={() => { setMenuOpen(false); setBugDialogOpen(true) }}>
                                    <span>报bug</span>
                                    {bugAnchor?.actionSeq !== undefined && <span className="log-menu-sub">a{bugAnchor.actionSeq}</span>}
                                </button>
                            )}
                            <button className="log-menu-item" role="menuitem"
                                {...hintTip('点击日志复制复盘 ID；Shift+点击清空清单')}
                                onClick={(ev) => {
                                    setMenuOpen(false)
                                    if (ev.shiftKey) handleClearReviewQueue(); else void handleCopyReviewQueue()
                                }}>
                                <span>复盘</span>
                                <span className="log-menu-sub">{reviewCount}</span>
                            </button>
                        </div>
                    )}
                </div>
            </div>
            {/* 日志降噪条：按事件类型着色 + 筛选（全部 / 精简 / 我方 / 敌方） */}
            {sideTab === 'log' && (
            <div className="log-filter-row" role="tablist" aria-label="日志筛选">
                {([
                    ['all', '全部'],
                    ['brief', '精简'],
                    ['ally', '我方'],
                    ['enemy', '敌方'],
                ] as const).map(([key, label]) => (
                    <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={logFilter === key}
                        className={`log-filter-btn${logFilter === key ? ' active' : ''}`}
                        {...hintTip(key === 'brief'
                            ? '精简显示：同一张牌 / 同一个技能 / 同一段结算产生的连续条目合并成一条，不丢信息'
                            : key === 'ally'
                                ? '只看发起者或目标里有己方阵营的日志'
                                : key === 'enemy'
                                    ? '只看发起者或目标里有敌方阵营的日志'
                                    : '显示全部日志')}
                        onClick={() => setLogFilter(key)}
                    >
                        {label}
                    </button>
                ))}
                <span className="log-filter-count" {...hintTip('当前筛选下的条数 / 已载入条数')}>
                    {filteredLog.length}/{visibleLog.length}
                </span>
            </div>
            )}
            {sideTab === 'feed' && (
                <PlayFeedList items={playFeed} generals={generals} myFaction={myFaction} onLocateSeat={locateSeatFromFeed} />
            )}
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
                                        {...hintTip(`${label}：${tacticTip(label)}`)}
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
                                            {...hintTip(`${label}：${tacticTip(label)}`)}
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
            {sideTab === 'log' && (
                <div className="action-log">
                    {filteredLog.length === 0 && (
                        <div className="log-empty">
                            {logFilter === 'brief' ? '暂无日志' : logFilter === 'ally' ? '当前没有我方相关日志' : logFilter === 'enemy' ? '当前没有敌方相关日志' : '暂无日志'}
                        </div>
                    )}
                    {[...filteredLog].reverse().map((entry, i) => (
                        <LogRow key={entry.seq ?? `idx-${i}`} entry={entry} onClick={handleLogRowClick} />
                    ))}
                    {log.length > LOG_RECENT_LIMIT && (logFilter === 'all' || logFilter === 'brief') && (
                        <button className="btn btn-secondary log-expand-btn" onClick={() => setShowAllLog(v => !v)}>
                            {showAllLog ? `收起，只看最近 ${LOG_RECENT_LIMIT} 条` : `展开更早的日志（共 ${log.length} 条）`}
                        </button>
                    )}
                </div>
            )}

                {/* 主视角：跟游戏日志同一列，钉在右栏底部——三国杀 OL 就是「日志在上、武将在下」。
                    立绘、竖排勾玉、「手牌数/上限」、技能行都在这一块里，底边带只剩装备栏与手牌。 */}
                <div className="view-card">
                    <ViewCard
                        general={displayGeneral}
                        activeGeneral={activeGeneral}
                        isDdz={isDdz}
                        isPair={isPair}
                        isFour={isFour}
                        rogueMode={rogueMode}
                        handLimit={viewHandLimit}
                    >

                        {/* 技能行：主动技是按钮（不能点就灰），其余技能是带类型角标的标签 */}
                        {displayGeneral && (
                            <ViewSkillRow
                                skills={viewSkillDefs}
                                tags={viewSkillTags}
                                interactive={isActionPhase && isMyTurn && isViewingActive
                                    && !gameState.pendingResponse && !gameState.negateWindow && !activeSkillId
                                    && !!activeGeneral}
                                general={displayGeneral}
                                generalIndex={displayGeneralIdx}
                                gameState={gameState}
                                rogueMode={rogueMode}
                                activatingSkillId={activeSkillId}
                                onSkillClick={(skill) => {
                                    clearSelection()
                                    // 经典黄盖【苦肉】不选牌不选目标，点了直接结算，不进「激活中」确认模式
                                    if (skill.id === 'huanggai_kurou') {
                                        emit.useSkill({ skillId: skill.id })
                                        return
                                    }
                                    setActiveSkillId(skill.id)
                                }}
                                onZhangbaClick={() => {
                                    clearSelection()
                                    setActiveSkillId('equip_zhangba_spear')
                                }}
                                onMuniuClick={() => {
                                    clearSelection()
                                    setActiveSkillId('equip_muniu_liuma')
                                }}
                            />
                        )}

                        {/* 响应期技能（主视角下方）：赈赡这类只在“需要使用基本牌”时可发的技能 */}
                        {myPendingResponse && isViewingResponding && !gameState.negateWindow && displayGeneral && (
                            <ZhenshanRow
                                general={displayGeneral}
                                pendingResponse={pendingResponse}
                                targetIndex={selectedTargets[0]}
                                onUse={(targetIndex) => handleRespond(undefined, { action: 'zhenshan', targetIndex })}
                            />
                        )}
                    </ViewCard>
                </div>
          </div>
            {playBanner && (() => {
                const actor = playBanner.actor !== undefined ? generals[playBanner.actor] : undefined
                const actorDef = actor ? getGeneralById(actor.generalId) : undefined
                const portrait = actor ? GENERAL_IMAGE[actor.generalId] : undefined
                return (
                    <div className={`play-banner ${playBanner.variant === 'ticker' ? 'ticker' : ''}`} key={playBanner.key}>
                        <div className="play-banner-inner">
                            {portrait && (
                                <img className="play-banner-portrait" src={portrait} alt="" draggable={false} />
                            )}
                            <div className="play-banner-text">
                                {actorDef && <span className="play-banner-actor">{actorDef.name}</span>}
                                <span className="play-banner-card">{playBanner.name}</span>
                            </div>
                        </div>
                    </div>
                )
            })()}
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
                        <button className="discard-modal-close" aria-label="关闭" title="关闭" onClick={() => setShowCoach(false)}>
                            <img src="/ui/sgsol/table/game__gamewindow/skill_win_close.png" alt="" draggable={false} />
                        </button>
                    </div>
                    <div className="discard-modal-list">
                        {coachTips.length === 0 && (
                            <div className="discard-empty">当前不是你的出牌阶段，或没有可用的动作</div>
                        )}
                        {coachTips.map((tip, i) => (
                            <div key={tip.key} className="discard-modal-card discard-modal-card-tip">
                                <span className="dmc-name">
                                    {i + 1}. {tip.label} · {tip.turnValue} 分
                                    <span className="dmc-sub">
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
                        <button className="discard-modal-close" aria-label="关闭" title="关闭" onClick={() => setShowPool(false)}>
                            <img src="/ui/sgsol/table/game__gamewindow/skill_win_close.png" alt="" draggable={false} />
                        </button>
                    </div>
                    <div className="discard-modal-list">
                        {poolStats.cards.map((c) => (
                            <div key={c.key} className="discard-modal-card"
                                {...hintTip(`${c.label}：尚未露面 ${c.left} 张${c.played > 0 ? `，已使用/弃置 ${c.played} 张` : ''}`)}>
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
                        <button className="discard-modal-close" aria-label="关闭" title="关闭" onClick={() => setShowDiscard(false)}>
                            <img src="/ui/sgsol/table/game__gamewindow/skill_win_close.png" alt="" draggable={false} />
                        </button>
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
                                <div key={g.name} className="discard-modal-card" {...hintTip(`【${cardNameOf(g.name)}】${g.count} 张`)}>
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
        <ConfirmDialog request={confirmRequest} onCancel={() => setConfirmRequest(null)} />
        {bugDialogOpen && (
            <div className="discard-modal-backdrop" onClick={() => setBugDialogOpen(false)}>
                <div className="discard-modal bug-report-dialog" role="dialog" aria-modal="true" aria-label="报bug"
                    onClick={(ev) => ev.stopPropagation()}>
                    <div className="discard-modal-header">
                        <span>报bug</span>
                    </div>
                    <div className="bug-report-hint">
                        用一句话描述哪里不对（例如「应该先 X 后 Y」或「XX 技能应该发动」）。会连同随机种子与对局上下文复制为 Markdown，直接粘贴到对话里即可。
                    </div>
                    <textarea
                        className="bug-report-input"
                        autoFocus
                        rows={3}
                        value={bugDescription}
                        placeholder="这里输入问题描述…"
                        onChange={(ev) => setBugDescription(ev.target.value)}
                        onKeyDown={(ev) => {
                            if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) {
                                ev.preventDefault()
                                void handleCopyBugReport()
                            }
                        }}
                    />
                    <div className="confirm-actions">
                        <button type="button" className="btn btn-secondary" onClick={() => setBugDialogOpen(false)}>取消</button>
                        <button type="button" className="btn btn-primary" onClick={() => { void handleCopyBugReport() }}>复制 Markdown</button>
                    </div>
                </div>
            </div>
        )}
        {isBloody && <BloodyGamePanels faction={myFaction ?? undefined} view={gameState} />}
        <TooltipBubble tooltip={tooltip} />
        <AssetReviewOverlay />
        </>
    )
}





