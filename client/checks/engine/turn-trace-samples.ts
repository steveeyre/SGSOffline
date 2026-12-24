/**
 * 回合级价值样本：从 selfplay:review 的逐动作轨迹（traces/seed-*.jsonl）按回合聚合。
 *
 * 为什么单独一份：单步决策的胜负标签约 1/40 的信用分配，被定牌世界方差淹没（F-398/F-400）；
 * 回合级把同一回合的若干出牌决策压成一条样本（特征取均值，标签仍是该方最终是否获胜）。
 * 本模块只做纯解析与聚合，训练/拟合在 `_turn-value-train.ts`，断言在 `_value-checks.ts`。
 *
 * 新轨迹带 `turnSerial` 直接用；旧轨迹没有该列，按连续同 `(round, activeIndex, faction)`
 * 的片段归为同一回合（同一回合的决策在文件里必然连续）。
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

export interface RawSnapshotGeneral {
    index?: number
    faction?: string
    hp?: number
    maxHp?: number
    alive?: boolean
    hand?: string[]
    equip?: string[]
}

export interface RawSnapshot {
    activeIndex?: number
    generals?: RawSnapshotGeneral[]
}

export interface RawTurnLine {
    step?: number
    round?: number
    faction?: string
    activeIndex?: number
    turnSerial?: number
    prior?: number[]
    actionPrior?: number[]
    targetPrior?: number[]
    snapshot?: RawSnapshot
    kind?: string
    seed?: number
    winner?: string | null
    ok?: boolean
}

export interface TurnValueRow {
    x: number[]
    y: number
    seed: number
    turnIndex: number
}

export interface TurnValueSample {
    x: number[]
    y: number
    seed: number
    rows: number
    turnSerial?: number
    actionX?: number[]
    targetX?: number[]
    /**
     * 整回合结果特征（8 维，从本回合第一帧快照到下一回合第一帧快照）：
     * 己/敌 血量比例差、手牌差、装备差、存活差。下一行动者摸牌阶段的 2 张摸牌已扣除，
     * 所以它近似「这一回合打完，双方盘面净变化」，而不是某一手的动作先验。
     */
    turnOutcomeX?: number[]
}

export interface TurnTraceGame {
    file: string
    seed: number
    winner: string | null
    rows: TurnValueRow[]
    turns: TurnValueSample[]
    /** 有 prior 的决策行数 */
    decisions: number
    withoutResult: boolean
}

export interface PredictionMetrics {
    n: number
    logLoss: number
    accuracy: number
    brier: number
    /** 5 等宽分箱的期望校准误差 */
    ece: number
}

const finiteVector = (value: unknown): value is number[] =>
    Array.isArray(value) && value.length > 0 && value.every((v) => typeof v === 'number' && Number.isFinite(v))

const meanVector = (rows: number[][]): number[] => {
    const dim = rows[0]?.length ?? 0
    const out = new Array<number>(dim).fill(0)
    let count = 0
    for (const row of rows) {
        if (row.length !== dim) continue
        for (let i = 0; i < dim; i++) out[i] += row[i]
        count++
    }
    return count > 0 ? out.map((v) => v / count) : out
}

function snapshotTotals(snapshot: RawSnapshot, faction: string) {
    let selfHp = 0, selfMaxHp = 0, foeHp = 0, foeMaxHp = 0
    let selfHand = 0, foeHand = 0, selfEquip = 0, foeEquip = 0
    let selfAlive = 0, foeAlive = 0
    const handsByIndex = new Map<number, number>()
    for (const g of snapshot.generals ?? []) {
        const alive = g.alive !== false
        const hp = g.hp ?? 0
        const maxHp = g.maxHp ?? 0
        const hand = g.hand?.length ?? 0
        const equip = g.equip?.length ?? 0
        if (typeof g.index === 'number') handsByIndex.set(g.index, hand)
        if (g.faction === faction) {
            selfHp += hp; selfMaxHp += maxHp; selfHand += hand; selfEquip += equip
            if (alive) selfAlive++
        } else {
            foeHp += hp; foeMaxHp += maxHp; foeHand += hand; foeEquip += equip
            if (alive) foeAlive++
        }
    }
    return { selfHp, selfMaxHp, foeHp, foeMaxHp, selfHand, foeHand, selfEquip, foeEquip, selfAlive, foeAlive, handsByIndex }
}

/**
 * 一整回合的盘面结果特征（8 维）。after 通常是下一回合第一帧——它已经包含下一行动者的
 * 摸牌阶段，所以把下一行动者的手牌扣 2 张，近似还原「本回合结束后」的手牌数。
 */
export function turnOutcomeFeatures(
    before: RawSnapshot, after: RawSnapshot, faction: string, nextActiveIndex?: number,
): number[] | undefined {
    const a = snapshotTotals(before, faction)
    const b = snapshotTotals(after, faction)
    if (a.selfMaxHp <= 0 || a.foeMaxHp <= 0 || b.selfMaxHp <= 0 || b.foeMaxHp <= 0) return undefined
    let nextHandAdjust = 0
    if (typeof nextActiveIndex === 'number') {
        const nextHand = b.handsByIndex.get(nextActiveIndex)
        if (nextHand !== undefined) nextHandAdjust = Math.min(2, nextHand)
    }
    const nextIsSelf = (after.generals ?? []).find((g) => g.index === nextActiveIndex)?.faction === faction
    const selfHandAfter = b.selfHand - (nextIsSelf ? nextHandAdjust : 0)
    const foeHandAfter = b.foeHand - (nextIsSelf ? 0 : nextHandAdjust)
    return [
        b.selfHp / b.selfMaxHp - a.selfHp / a.selfMaxHp,
        b.foeHp / b.foeMaxHp - a.foeHp / a.foeMaxHp,
        (selfHandAfter - a.selfHand) / 4,
        (foeHandAfter - a.foeHand) / 4,
        (b.selfEquip - a.selfEquip) / 2,
        (b.foeEquip - a.foeEquip) / 2,
        b.selfAlive - a.selfAlive,
        b.foeAlive - a.foeAlive,
    ]
}

/** 解析一份轨迹文本；seed 仅用于结果行缺失 seed 字段时兜底 */
export function parseTurnTraceText(text: string, fallbackSeed: number, file = ''): TurnTraceGame {
    let winner: string | null | undefined
    let seed = fallbackSeed
    const decisions: RawTurnLine[] = []
    for (const line of text.split('\n')) {
        if (!line.trim()) continue
        let parsed: RawTurnLine
        try {
            parsed = JSON.parse(line) as RawTurnLine
        } catch {
            continue
        }
        if (parsed.kind === 'result') {
            winner = parsed.ok === false ? null : (parsed.winner ?? null)
            if (typeof parsed.seed === 'number') seed = parsed.seed
            continue
        }
        if (!finiteVector(parsed.prior)) continue
        if (!parsed.faction) continue
        decisions.push(parsed)
    }
    if (!winner) {
        return {
            file, seed, winner: null, rows: [], turns: [],
            decisions: decisions.length, withoutResult: decisions.length > 0,
        }
    }

    interface Group {
        key: string; faction: string; turnSerial?: number; rows: RawTurnLine[]
        firstSnapshot?: RawSnapshot; lastSnapshot?: RawSnapshot
    }
    const groups: Group[] = []
    let current: Group | null = null
    for (const row of decisions) {
        const turnSerial = typeof row.turnSerial === 'number' ? row.turnSerial : undefined
        const key = turnSerial !== undefined
            ? `turn:${turnSerial}`
            : `legacy:${row.round ?? -1}:${row.activeIndex ?? -1}:${row.faction}`
        if (!current || current.key !== key) {
            current = { key, faction: row.faction!, turnSerial, rows: [] }
            groups.push(current)
        }
        current.rows.push(row)
        if (row.snapshot?.generals?.length) {
            if (!current.firstSnapshot) current.firstSnapshot = row.snapshot
            current.lastSnapshot = row.snapshot
        }
    }

    const turns: TurnValueSample[] = []
    const rows: TurnValueRow[] = []
    for (let groupIndex = 0; groupIndex < groups.length; groupIndex++) {
        const group = groups[groupIndex]
        const x = meanVector(group.rows.map((row) => row.prior!))
        const actions = group.rows
            .map((row) => row.actionPrior)
            .filter((action): action is number[] => finiteVector(action))
        const actionX = actions.length > 0 ? meanVector(actions) : undefined
        const targets = group.rows
            .map((row) => row.targetPrior)
            .filter((target): target is number[] => finiteVector(target))
        const targetX = targets.length > 0 ? meanVector(targets) : undefined
        const next = groups[groupIndex + 1]
        const after = next?.firstSnapshot ?? group.lastSnapshot
        const before = group.firstSnapshot
        const turnOutcomeX = before && after && before !== after
            ? turnOutcomeFeatures(before, after, group.faction, next ? next.rows[0]?.activeIndex : undefined)
            : undefined
        const turnIndex = turns.length
        const y = group.faction === winner ? 1 : 0
        turns.push({
            x, y, seed, rows: group.rows.length,
            ...(group.turnSerial !== undefined ? { turnSerial: group.turnSerial } : {}),
            ...(actionX ? { actionX } : {}),
            ...(targetX ? { targetX } : {}),
            ...(turnOutcomeX ? { turnOutcomeX } : {}),
        })
        for (const row of group.rows) {
            rows.push({ x: row.prior!, y, seed, turnIndex })
        }
    }
    return {
        file, seed, winner, rows, turns,
        decisions: decisions.length, withoutResult: false,
    }
}

const seedFromFile = (file: string): number => {
    const hit = /seed-(\d+)/.exec(file)
    return hit ? Number(hit[1]) : 0
}

function expandTargets(targets: readonly string[]): string[] {
    const files: string[] = []
    for (const target of targets) {
        let stat
        try { stat = statSync(target) } catch { continue }
        if (stat.isDirectory()) {
            const names = readdirSync(target).filter((name) => name.endsWith('.jsonl')).sort()
            for (const name of names) files.push(join(target, name))
        } else {
            files.push(target)
        }
    }
    return files
}

/** 默认找 `.batch/<批次>/traces` 下所有轨迹目录（`selfplay:review` 的默认落点） */
export function defaultTraceTargets(batchRoot = '.batch'): string[] {
    const out: string[] = []
    let names: string[] = []
    try { names = readdirSync(batchRoot).sort() } catch { return out }
    for (const name of names) {
        const traces = join(batchRoot, name, 'traces')
        try {
            if (statSync(traces).isDirectory()) out.push(traces)
        } catch {
            // 该批次没有 traces
        }
    }
    return out
}

export function collectTurnTraceGames(targets: readonly string[], batchRoot = '.batch'): TurnTraceGame[] {
    const expanded = targets.length > 0 ? targets : defaultTraceTargets(batchRoot)
    return expandTargets(expanded).map((file) => {
        const text = readFileSync(file, 'utf8')
        return parseTurnTraceText(text, seedFromFile(file), file)
    })
}

/** 预测质量：log-loss / 准确率 / Brier / 5 箱 ECE；空输入返回 NaN */
export function metricsOf(predictions: readonly number[], labels: readonly number[]): PredictionMetrics {
    const n = Math.min(predictions.length, labels.length)
    if (n === 0) return { n: 0, logLoss: Number.NaN, accuracy: Number.NaN, brier: Number.NaN, ece: Number.NaN }
    let loss = 0
    let correct = 0
    let brier = 0
    const bins = Array.from({ length: 5 }, () => ({ p: 0, y: 0, n: 0 }))
    for (let i = 0; i < n; i++) {
        const p = Math.min(1 - 1e-9, Math.max(1e-9, predictions[i]))
        const y = labels[i] === 1 ? 1 : 0
        loss += y === 1 ? -Math.log(p) : -Math.log(1 - p)
        if ((p >= 0.5 ? 1 : 0) === y) correct++
        brier += (p - y) ** 2
        const bin = Math.min(4, Math.floor(p * 5))
        bins[bin].p += p
        bins[bin].y += y
        bins[bin].n++
    }
    let ece = 0
    for (const bin of bins) {
        if (bin.n === 0) continue
        ece += (bin.n / n) * Math.abs(bin.p / bin.n - bin.y / bin.n)
    }
    return { n, logLoss: loss / n, accuracy: correct / n, brier: brier / n, ece }
}