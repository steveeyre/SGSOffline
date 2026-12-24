/**
 * 「报 bug」现场包：把发现问题的那一步前后的完整现场打包成一个 JSON 文件，
 * 交给 `npm run bug -- <文件>` 在 Node 里原样复现，不再靠文字描述局面。
 *
 * 记录什么、怎么用：
 * - 每次动作结算完（local-dispatch 的 recordMatchAction 之后）在内存里留一份快照：
 *   裁剪过日志的 `GameState` 克隆 + `SessionContext`（随机游标、AI 明牌记忆、牌堆顶记忆等
 *   挂在模块上的状态，`exportSessionContext` 一并收齐）。只留最近 MAX_SNAPSHOTS 步，
 *   不写 localStorage，不参与断点续局。
 * - 导出时以「点中的那条日志所属的操作步」为焦点：`before` 取上一步之后的快照，
 *   也就是该步执行前的完整局面；`after` 取该步执行后的快照。在 Node 里对 `before`
 *   `importSessionContext` 之后重放该步，结算日志应与 `actions[k].logs` 逐条一致。
 * - 快照失败只告警，绝不影响对局本身。
 */
import type { Card, GameState, LogEntry } from 'sgsoffline-shared'
import { getGeneralById } from './generals'
import { cardFullName } from './card-utils'
import { exportCurrentMatchLog, type DecisionRecord, type MatchLogAction, type MatchLogRecord } from './match-log'
import { exportSessionContext, type SessionContext } from './session-context'

export const BUG_BUNDLE_KIND = 'sgsoffline-bug'
export const BUG_BUNDLE_VERSION = 1

/** 内存里最多留多少步的快照（实测每步约 35KB，80 步约 3MB） */
const MAX_SNAPSHOTS = 80
/** 快照里保留的日志尾部条数（完整日志由 bug 包的 logs 与 actions 提供） */
const SNAPSHOT_LOG_TAIL = 120
/** bug 包里携带的本局操作记录条数上限 */
const BUNDLE_ACTION_TAIL = 80
/** bug 包里携带的决策记录条数上限 */
const BUNDLE_DECISION_TAIL = 40
/** bug 包里携带的完整日志：焦点步之前的条数 / 之后的条数 */
const BUNDLE_LOGS_BEFORE = 80
const BUNDLE_LOGS_AFTER = 60

interface StepSnapshot {
    /** 该步结算后的 matchLog.actions.length */
    seq: number
    at: number
    /** 这一步是谁操作的（重放时按人 / 按 AI 走不同入口） */
    actorPlayerId: string
    state: GameState
    context: SessionContext
}

let snapshots: StepSnapshot[] = []

/** 一步结算后的状态克隆：日志只留尾部，其余原样（与断点续局同一条 JSON 往返路径） */
function cloneStateForSnapshot(state: GameState): GameState {
    return JSON.parse(JSON.stringify({ ...state, log: state.log.slice(-SNAPSHOT_LOG_TAIL) })) as GameState
}

/**
 * 一步结算完（matchLog.actions 已追加）后调用：留一份该步执行后的完整现场。
 * 新开一局 / 读档后操作序号会回退，发现回退就丢掉旧快照。
 */
export function captureBugStep(state: GameState, actorPlayerId: string): void {
    const seq = exportCurrentMatchLog()?.actions.length ?? 0
    if (seq <= 0) return
    const last = snapshots[snapshots.length - 1]
    if (last && seq < last.seq) snapshots = []
    if (last && seq === last.seq) return
    try {
        snapshots.push({
            seq,
            at: Date.now(),
            actorPlayerId,
            state: cloneStateForSnapshot(state),
            context: exportSessionContext(state),
        })
        if (snapshots.length > MAX_SNAPSHOTS) snapshots.splice(0, snapshots.length - MAX_SNAPSHOTS)
    } catch (err) {
        // 快照只是诊断辅助，序列化失败时不能把对局带崩
        console.warn('[bug-report] 现场快照失败，已跳过', err)
    }
}

/** 换局 / 测试用：清空快照 */
export function resetBugSnapshots(): void {
    snapshots = []
}

/** 当前快照覆盖的操作步范围（空表示还没有快照） */
export function bugSnapshotRange(): { from: number; to: number } | null {
    if (snapshots.length === 0) return null
    return { from: snapshots[0].seq, to: snapshots[snapshots.length - 1].seq }
}

/** 界面上点中的那条日志：只用它来定位「哪一步」 */
export interface BugAnchor {
    actionSeq?: number
    logSeq?: number
}

export interface BugBundle {
    kind: typeof BUG_BUNDLE_KIND
    version: typeof BUG_BUNDLE_VERSION
    createdAt: number
    match: {
        id: string
        mode: string
        seed: number | null
        startedAt: number
        endedAt?: number
        winner?: string
        humanFaction?: string
        hotseat?: boolean
        generals: MatchLogRecord['generals']
    }
    focus: {
        /** 焦点操作步（1 起）；定位不到时为最近一步 */
        actionSeq: number | null
        /** 点中的日志序号（仅供对照） */
        logSeq: number | null
        /** before 是否就是该步执行前的那一刻（快照窗口内为 true） */
        exactBefore: boolean
        /** 本局操作总步数 */
        totalActions: number
        /** 当前快照覆盖的操作步范围 */
        snapshotRange: { from: number; to: number } | null
    }
    /** 焦点步执行前的局面；快照已滚出窗口时缺省。actorPlayerId 是焦点步的操作者 */
    before: { state: GameState; context: SessionContext; actorPlayerId: string } | null
    /** 焦点步执行后的局面（用来和重放结果比对） */
    after: { state: GameState } | null
    actions: MatchLogAction[]
    decisions: DecisionRecord[]
    logs: LogEntry[]
    logTotal: number
}

function findSnapshot(seq: number): StepSnapshot | null {
    for (let i = snapshots.length - 1; i >= 0; i--) {
        if (snapshots[i].seq === seq) return snapshots[i]
    }
    return null
}

/** 焦点步前后的完整日志窗口（含 meta / actionSeq） */
function logsAround(state: GameState, focusSeq: number): LogEntry[] {
    const log = state.log
    let first = -1
    let last = -1
    for (let i = 0; i < log.length; i++) {
        if (log[i].actionSeq === focusSeq) {
            if (first < 0) first = i
            last = i
        }
    }
    const start = first >= 0 ? Math.max(0, first - BUNDLE_LOGS_BEFORE) : Math.max(0, log.length - (BUNDLE_LOGS_BEFORE + BUNDLE_LOGS_AFTER))
    const end = first >= 0 ? Math.min(log.length, last + 1 + BUNDLE_LOGS_AFTER) : log.length
    return log.slice(start, end)
}

/**
 * 拼出 bug 包（不下载、不写盘，纯函数，便于检查里直接验证）。
 * anchor 指向的步已经滚出快照窗口时仍会导出，只是 before 为空、exactBefore=false。
 */
export function buildBugBundle(state: GameState, matchLog: MatchLogRecord | null, anchor?: BugAnchor | null): BugBundle | null {
    if (!matchLog) return null
    const totalActions = matchLog.actions.length
    const latestSeq = snapshots.length > 0 ? snapshots[snapshots.length - 1].seq : null
    const anchored = typeof anchor?.actionSeq === 'number' && anchor.actionSeq >= 1 && anchor.actionSeq <= totalActions
        ? anchor.actionSeq
        : null
    const focusSeq = anchored ?? latestSeq
    const beforeShot = focusSeq !== null ? findSnapshot(focusSeq - 1) : null
    const afterShot = focusSeq !== null ? findSnapshot(focusSeq) : null
    // 对局记录里的阵容要等第一个决策才补齐；还没补上（或本局没记决策）时以当前局面为准
    const generals = matchLog.generals.length > 0
        ? matchLog.generals
        : state.generals.map((g, seat) => ({
            seat,
            id: g.generalId,
            name: getGeneralById(g.generalId)?.name ?? g.generalId,
            faction: g.faction,
            role: g.seatRole ?? '',
        }))

    return {
        kind: BUG_BUNDLE_KIND,
        version: BUG_BUNDLE_VERSION,
        createdAt: Date.now(),
        match: {
            id: matchLog.id,
            mode: matchLog.mode,
            seed: matchLog.seed,
            startedAt: matchLog.startedAt,
            endedAt: matchLog.endedAt,
            winner: matchLog.winner,
            humanFaction: matchLog.humanFaction,
            hotseat: matchLog.hotseat,
            generals,
        },
        focus: {
            actionSeq: focusSeq,
            logSeq: typeof anchor?.logSeq === 'number' ? anchor.logSeq : null,
            exactBefore: !!beforeShot && !!focusSeq && beforeShot.seq === focusSeq - 1,
            totalActions,
            snapshotRange: bugSnapshotRange(),
        },
        before: beforeShot
            ? {
                state: beforeShot.state,
                context: beforeShot.context,
                // 操作者是焦点步（不是上一步）的人：记在 afterShot 上
                actorPlayerId: afterShot?.actorPlayerId ?? '',
            }
            : null,
        after: afterShot ? { state: afterShot.state } : null,
        actions: matchLog.actions.slice(-BUNDLE_ACTION_TAIL),
        decisions: (matchLog.decisions ?? []).slice(-BUNDLE_DECISION_TAIL),
        logs: focusSeq !== null ? logsAround(state, focusSeq) : state.log.slice(-(BUNDLE_LOGS_BEFORE + BUNDLE_LOGS_AFTER)),
        logTotal: state.log.length,
    }
}

/** bug 包下载文件名：一眼能看出对局与步骤 */
export function bugBundleFileName(bundle: BugBundle): string {
    const a = bundle.focus.actionSeq
    return `sgsoffline-bug-${bundle.match.id}${a !== null ? `-a${a}` : ''}.json`
}

const PHASE_LABEL: Record<string, string> = {
    turn_start: '回合开始',
    judge: '判定阶段',
    draw: '摸牌阶段',
    action: '出牌阶段',
    discard: '弃牌阶段',
    turn_end: '回合结束',
}

/**
 * 界面「报bug」复制出去的 Markdown 报告：用户一句话描述 + 种子与对局上下文 + 焦点附近日志。
 * 纯文本、可直接粘进对话；不含几万字的完整现场 JSON（离线复现仍可用原来的现场包）。
 */
export function buildBugReportMarkdown(bundle: BugBundle, state: GameState, description: string): string {
    const lines: string[] = []
    const active = state.generals[state.activeGeneralIndex]
    const activeName = active ? (getGeneralById(active.generalId)?.name ?? active.generalId) : '—'
    const focusSeq = bundle.focus.actionSeq
    lines.push('# 报 bug')
    lines.push('')
    lines.push('## 用户描述')
    lines.push(description.trim() || '（未填写）')
    lines.push('')
    lines.push('## 种子与对局信息')
    lines.push(`- 随机种子：${bundle.match.seed ?? '未知'}`)
    lines.push(`- 对局 ID：${bundle.match.id}`)
    lines.push(`- 模式：${bundle.match.mode}${bundle.match.hotseat ? '（本地对战）' : ''}`)
    lines.push(`- 焦点步骤：${focusSeq !== null ? `a${focusSeq}` : '无'}${bundle.focus.logSeq !== null ? `（日志 #${bundle.focus.logSeq}）` : ''} / 共 ${bundle.focus.totalActions} 步`)
    lines.push(`- 当前局面：第 ${state.roundSerial ?? 0} 轮 · 第 ${state.turnSerial ?? 0} 回合 · ${PHASE_LABEL[state.turnPhase] ?? state.turnPhase} · 行动者【${activeName}】`)
    lines.push(`- 生成时间：${new Date(bundle.createdAt).toLocaleString('zh-CN')}`)
    lines.push('')
    lines.push('## 对局上下文')
    lines.push('')
    lines.push('| 座位 | 武将 | 阵营 | 身份 | 体力 | 手牌 | 装备 | 判定区 |')
    lines.push('|---|---|---|---|---|---|---|---|')
    state.generals.forEach((g, seat) => {
        const info = bundle.match.generals.find((x) => x.seat === seat)
        const name = info?.name ?? getGeneralById(g.generalId)?.name ?? g.generalId
        const role = info?.role || g.seatRole || ''
        const cards = (list: Card[]) => (list.length > 0 ? list.map((c) => cardFullName(c)).join('、') : '—')
        const hand = cards(g.hand)
        const equip = cards(Object.values(g.equip).filter((c): c is Card => !!c))
        const judge = cards(g.judgeZone)
        lines.push(`| ${seat} | ${name} | ${g.faction} | ${role} | ${g.hp}/${g.maxHp}${g.alive ? '' : '（阵亡）'} | ${hand} | ${equip} | ${judge} |`)
    })
    const pending = (state.pendingResponseQueue ?? []).map((p) => p.type)
    const negate = state.negateWindow ? `当前无懈窗口：${state.negateWindow.trickCardName ?? ''}` : ''
    if (pending.length > 0 || negate) {
        lines.push('')
        lines.push(`- 等待响应：${pending.length > 0 ? pending.join('、') : '无'}${negate ? `；${negate}` : ''}`)
    }
    lines.push('')
    const focusAction = focusSeq !== null ? bundle.actions.find((a) => a.seq === focusSeq) : undefined
    if (focusAction) {
        lines.push('## 焦点步骤')
        lines.push(`- a${focusAction.seq} · ${focusAction.actor} · ${focusAction.kind} · 阶段 ${focusAction.phase} · 来源 ${focusAction.side}`)
        for (const l of focusAction.logs) lines.push(`- ${l}`)
        lines.push('')
    }
    lines.push('## 焦点附近日志')
    lines.push('```text')
    for (const e of bundle.logs) {
        const tag = e.actionSeq !== undefined ? `a${e.actionSeq}` : 'l'
        lines.push(`[${e.seq}/${tag}] ${e.text}`)
    }
    lines.push('```')
    return lines.join('\n')
}

/** 浏览器端：把 bug 包下载为 JSON 文件，返回文件名；无 document 时返回 null */
export function downloadBugBundle(bundle: BugBundle): string | null {
    if (typeof document === 'undefined') return null
    const filename = bugBundleFileName(bundle)
    const blob = new Blob([JSON.stringify(bundle)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
    return filename
}