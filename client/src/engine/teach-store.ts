/**
 * 示教表的落盘与装载。
 *
 * 数据来源只有本机对局日志（`sgsoffline.matchLogs.v1`）里的**玩家出牌决策**：
 * 每一手都带当时的局面快照、规则 AI 报出的候选与分数、玩家实际选中的动作。
 * 每局结束把整批日志重新拟合一次，结果写进 `sgsoffline.teachTable.v1`；
 * 下一局开局时读回并交给 `ai-teach` 的模块级表，引擎不直接碰 localStorage。
 *
 * 为什么不增量更新：日志本身会滚动保留最近 100 局，全量重拟合与「累计样本」
 * 等价，还能顺带清掉过期样本，不需要维护两套计数。
 */
import { fitTeachTable, parseTeachTable, setActiveTeachTable, teachCellCount, teachSampleOfDecision, type TeachSample, type TeachTable } from './ai-teach'
import { listMatchLogs, type MatchLogRecord } from './match-log'
import { readStorageItem, removeStorageItem, safeStorage, writeStorageItem } from './storage-keys'

export const TEACH_STORAGE_KEY = 'sgsoffline.teachTable.v1'

/** 从对局日志抽出示教样本：只认人类方的出牌决策，热座对局不计入 */
export function teachSamplesFromLogs(records: readonly MatchLogRecord[]): TeachSample[] {
    const out: TeachSample[] = []
    for (const record of records) {
        for (const decision of record.decisions ?? []) {
            const sample = teachSampleOfDecision(decision)
            if (sample) out.push(sample)
        }
    }
    return out
}

export function fitTeachTableFromLogs(records: readonly MatchLogRecord[]): TeachTable {
    return fitTeachTable(teachSamplesFromLogs(records))
}

export function saveTeachTable(table: TeachTable): boolean {
    const store = safeStorage()
    if (!store) return false
    return writeStorageItem(store, TEACH_STORAGE_KEY, JSON.stringify(table))
}

export function loadTeachTable(): TeachTable | null {
    const store = safeStorage()
    if (!store) return null
    return parseTeachTable(readStorageItem(store, TEACH_STORAGE_KEY))
}

/** 开局装载：把持久化的表挂到引擎上；没有表时清空，避免上一局的残留影响新局 */
export function refreshTeachTable(): TeachTable | null {
    const table = loadTeachTable()
    setActiveTeachTable(table)
    return table
}

/** 结算后重建：日志已经落盘，重新拟合并覆盖旧表。拟合失败不能影响结算流程 */
export function rebuildTeachTable(): TeachTable | null {
    try {
        const table = fitTeachTableFromLogs(listMatchLogs())
        const hasCells = teachCellCount(table) > 0
        setActiveTeachTable(hasCells ? table : null)
        if (hasCells) saveTeachTable(table)
        else clearTeachTable()
        return hasCells ? table : null
    } catch (err) {
        console.warn('[teach] 示教表重建失败，保留原有表', err)
        return null
    }
}

/** 清空示教表：内存与本地缓存一起清，下一局按日志重新拟合 */
export function clearTeachTable(): void {
    setActiveTeachTable(null)
    const store = safeStorage()
    if (store) removeStorageItem(store, TEACH_STORAGE_KEY)
}

export interface TeachStatus {
    samples: number
    cells: number
    generals: string[]
}

export function teachStatus(table: TeachTable | null = loadTeachTable()): TeachStatus | null {
    if (!table) return null
    return {
        samples: table.samples,
        cells: teachCellCount(table),
        generals: Object.keys(table.generals),
    }
}

/** 复盘页/大厅用的一行摘要；没有数据时给出可执行的提示 */
export function teachStatusLine(): string {
    const status = teachStatus()
    if (!status) return '示教：还没有可用样本（打完一局后自动重建）'
    return `示教：${status.samples} 手样本 / ${status.cells} 个修正格 / ${status.generals.length} 名武将`
}
