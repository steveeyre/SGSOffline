/**
 * 通用「拒绝（decline）零副作用」快照 diff 检查器。
 *
 * 为什么单独抽出来：confirm handler 漏判 `data.action === 'decline'` 时，
 * 往往只动了几个业务字段（守御：弃牌；藏拙：记牌名），用「手写字段比对」很容易漏，
 * 而且每个技能都要重写一遍。这里统一把整份 GameState 展平成 `路径 → JSON` 快照：
 *   - 只排除纯日志/询问队列这类声明式基础设施字段（IGNORE_TOP）；
 *   - 其余任何字段从 A 变成 B 都会被 diff 抓出来；
 *   - 允许调用方传 `allow` 白名单（路径前缀或正则），显式登记「这个技能拒绝后本来就要动」的字段。
 *
 * 懒初始化（缺失 → 0 / false / [] / {}）沿用 _decline-lib 的口径，不算副作用。
 */
import { handleRespond } from '../../src/engine/game-actions'

/** 顶层不参与 diff 的字段：日志与询问队列本身会随「点了一次按钮」正常变化 */
const IGNORE_TOP = new Set([
    'log', 'logEntries', 'logSeq', 'pendingResponseQueue', 'generals',
])

/** 每名武将里不参与 diff 的静态字段（身份信息，不会因拒绝而变） */
const IGNORE_GENERAL = new Set(['skills', 'generalId', 'faction', 'seatRole', 'playerId'])

export type StateSnapshot = Record<string, string>

const serial = (v: unknown): string => {
    try {
        const s = JSON.stringify(v)
        return s === undefined ? '(undefined)' : s
    } catch {
        return String(v)
    }
}

/** 把整份 GameState 展平成可比较的 `路径 → 序列化值` 表 */
export function captureStateSnapshot(state: any): StateSnapshot {
    const out: StateSnapshot = {}
    for (const k of Object.keys(state)) {
        if (IGNORE_TOP.has(k)) continue
        const v = state[k]
        if (typeof v === 'function' || v === undefined) continue
        out[`state.${k}`] = serial(v)
    }
    ;(state.generals ?? []).forEach((g: any, i: number) => {
        if (!g) return
        for (const k of Object.keys(g)) {
            if (IGNORE_GENERAL.has(k)) continue
            const v = g[k]
            if (typeof v === 'function' || v === undefined) continue
            out[`g${i}.${k}`] = serial(v)
        }
    })
    return out
}

const NOISE = /\(无\) → (0|false|\[\]|\{\}|'')$/

/** 比对两份快照：返回所有真正的变化（带旧值 → 新值） */
export function diffStateSnapshots(before: StateSnapshot, after: StateSnapshot): string[] {
    const keys = new Set([...Object.keys(before), ...Object.keys(after)])
    const changed: string[] = []
    for (const k of keys) {
        if (before[k] === after[k]) continue
        const line = `${k}: ${before[k] ?? '(无)'} → ${after[k] ?? '(无)'}`
        if (NOISE.test(line)) continue
        changed.push(line)
    }
    changed.sort()
    return changed
}

export interface DeclineDiffOptions {
    /** 白名单：允许变化的路径前缀字符串，或匹配整条变更行的正则 */
    allow?: Array<string | RegExp>
}

export interface DeclineDiffResult {
    changed: string[]
    allowed: string[]
}

const isAllowed = (line: string, allow: NonNullable<DeclineDiffOptions['allow']>): boolean =>
    allow.some((rule) => (typeof rule === 'string' ? line.startsWith(rule) : rule.test(line)))

/**
 * 对当前 pendingResponseQueue 顶部的询问点一次「不发动」，并对整份状态做快照 diff。
 * 返回 `changed` 是未列入白名单的副作用；空数组表示这次拒绝零副作用。
 */
export function declineWithSnapshot(state: any, playerId: string, options: DeclineDiffOptions = {}): DeclineDiffResult {
    const before = captureStateSnapshot(state)
    handleRespond(state, playerId, { action: 'decline' } as any)
    const after = captureStateSnapshot(state)
    const all = diffStateSnapshots(before, after)
    const allow = options.allow ?? []
    return {
        changed: all.filter((line) => !isAllowed(line, allow)),
        allowed: all.filter((line) => isAllowed(line, allow)),
    }
}