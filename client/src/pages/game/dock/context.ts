/**
 * action-dock 各响应块的**统一入参**。
 *
 * 为什么是「一个大对象」而不是每块一组 props：这 50 多个块读的是**同一屏的同一份状态**
 * （当前询问、选牌、选目标、技能激活、本地临时选择），它们不是独立业务单元，
 * 而是一张「响应阶段 → 界面上该出现哪几个按钮」的分发表。给每块单独设计 props 只会
 * 得到 50 份互相漂移的签名；共用一份 ctx，改一处口径才会一起变。
 *
 * 约定（新加块请照此）：
 * - 块**只读** ctx，不改 ctx 里的任何状态；写操作一律走 `handle*` / `set*` 回调。
 * - 块自己返回 null 表示「当前不适用」，注册表按顺序渲染，不要靠页面里的 `{cond && ...}` 包。
 * - 块内不要 `useState`；确实需要临时选择的，先用 ctx 里的 `set*`（见 `yinghunTarget` 一族，
 *   它们的重置点在页面，等这几块补齐后再考虑搬进块内）。
 */
import type {
    Dispatch,
    MouseEvent as ReactMouseEvent,
    SetStateAction,
} from 'react'
import type { Card, Faction, GameStateClientView, GeneralClientView, PendingResponse } from 'sgsoffline-shared'
import type { pendingCtx } from '../../../engine/pending-context'
import type { SkillDef } from '../skill-buttons'

/** 牌面悬浮提示的内容结构（`cardTooltipContent` 的返回） */
export type CardTooltipContent = { title: string; items: { name: string; desc: string }[] }

/** `pendingCtx(pendingResponse)` 的返回类型：所有 `PendingContext` 字段的只读视图 */
export type PendingCtxView = ReturnType<typeof pendingCtx>

export interface DockCtx {
    // ── 局面 ──
    gameState: GameStateClientView
    /** 场上全部武将（`gameState.generals` 的短别名，块里读得最多） */
    generals: GeneralClientView[]
    myFaction: Faction | null
    isDdz: boolean
    isPair: boolean
    isFour: boolean
    rogueMode: boolean
    isMyTurn: boolean
    isActionPhase: boolean
    isDiscardPhase: boolean
    /** 当前视角武将（可能就是响应者本人，也可能是别人） */
    displayGeneral: GeneralClientView | null
    /** 行动者（当前回合主角） */
    activeGeneral: GeneralClientView | undefined
    activeGeneralIndex: number
    isViewingActive: boolean
    isViewingResponding: boolean
    /** 统率三军第一回合要先选行动单元 */
    needChooseUnit: boolean

    // ── 当前询问 ──
    pendingResponse: PendingResponse | null | undefined
    myPendingResponse: boolean
    hasPendingOptions: boolean
    /** 界面上该提示谁的“间”——借刀杀人/奸灭这类第三方提示 */
    jianmiePromptOwner: string | null | undefined

    // ── 选牌与选目标 ──
    selectedCardIds: string[]
    selectedTargets: number[]
    selectedCard: Card | undefined
    toggleTargetSelection: (index: number) => void
    clearSelection: () => void
    setSelection: (patch: { selectedCardIds?: string[]; selectedTargets?: number[] }) => void
    /** 英魂：额外选中的装备栏位 */
    selectedEquipSlots: string[]
    setSelectedEquipSlots: Dispatch<SetStateAction<string[]>>
    /** 砍头/鹰扬这类「这次选择只在本块内有效」的临时值 */
    yinghunTarget: number | null
    setYinghunTarget: Dispatch<SetStateAction<number | null>>
    jinjinPicked: string[]
    setJinjinPicked: Dispatch<SetStateAction<string[]>>
    dengfengPicked: string[]
    setDengfengPicked: Dispatch<SetStateAction<string[]>>
    zongxuanPicked: string[]
    setZongxuanPicked: Dispatch<SetStateAction<string[]>>
    /** 弃牌堆（`gameState.discard` 的短别名：纵玄/竭逐从这里挑牌） */
    discardPile: Card[]

    // ── 出牌阶段：技能激活、牌面派生 ──
    activeSkillId: string | null
    activeSkillDefs: SkillDef[]
    isAoeCard: boolean
    aoeDirection: 'clockwise' | 'counterclockwise'
    setAoeDirection: Dispatch<SetStateAction<'clockwise' | 'counterclockwise'>>
    aoeDirectionLabels: { clockwise: string; counterclockwise: string } | null
    isIronChainSelected: boolean
    ironChainTargetReady: boolean
    discardNeed: number
    setViewingGeneralIdx: Dispatch<SetStateAction<number | null>>

    // ── 技能激活确认（SKILL_ACTIVATE_CONFIRM）──
    activationCtx: PendingCtxView | null
    activationCardSelect: boolean
    activationTargetSelect: boolean
    activationMinCards: number
    activationMaxCards: number
    activationMinTargets: number
    activationMaxTargets: number
    activationTargetCandidates: number[] | null

    // ── 回调 ──
    handleUseCard: () => void
    handleEndTurn: () => void
    handleDiscard: () => void
    handleRecast: () => void
    handleHuomoUse: (as: 'attack' | 'peach' | 'wine') => void
    handleJieyongUse: () => void
    handleWeimuUse: () => void
    handleConfirmSkill: () => void
    handleCancelSkill: () => void
    handleRespond: (cardId?: string, extra?: Record<string, unknown>) => void

    // ── 响应期的选目标 / 悬停提示 ──
    /** 当前询问要不要先点一名角色（`targetSelectOnRespond`） */
    respondTargetSelect: boolean
    tooltipEnter: (e: ReactMouseEvent, content: CardTooltipContent) => void
    tooltipMove: (e: ReactMouseEvent) => void
    tooltipLeave: () => void
}

