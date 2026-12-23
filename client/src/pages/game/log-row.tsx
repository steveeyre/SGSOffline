/**
 * 日志行：抽成独立组件只为了一件事——`memo` 生效。
 *
 * 原来日志行在 `GamePage` 里内联渲染，整页每重渲一次就要把最近 200 条
 * 重新做一遍文本高亮（正则切分 + 生成富文本节点）。抽出来之后，
 * 追加新日志时旧行 props 不变，React 直接跳过，只有新进来的那一两行要算。
 *
 * 点击回调由调用方传稳定引用（`useCallback`），否则 `memo` 每次都会被新函数戳穿。
 */
import { memo, type ReactElement, type ReactNode } from 'react'
import type { Faction, GeneralClientView, LogEntry } from 'sgsoffline-shared'
import { logReviewId } from '../../engine/match-log'
import { highlightLogText } from './display-parts'

export type LogTone = 'damage' | 'heal' | 'judge' | 'skill' | 'use' | 'system'

/** 日志着色：按结构化事件优先，缺 meta 时退回关键字（伤害/回复/判定/技能） */
export function logToneOf(entry: LogEntry): LogTone {
    const text = entry.text
    const visual = entry.meta?.visual
    if (visual === 'damage' || /伤害|濒死|阵亡|失去体力|体力流失/.test(text)) return 'damage'
    if (/回复/.test(text)) return 'heal'
    if (/判定/.test(text)) return 'judge'
    if (visual === 'skill') return 'skill'
    if (visual === 'use') return 'use'
    return 'system'
}

/** 「关键事件」：伤害 / 阵亡 / 觉醒 / 判定 / 无懈 / 拼点 / 技能发动，日常摸弃与阶段提示不进这个筛选 */
export function isKeyLogEntry(entry: LogEntry): boolean {
    const meta = entry.meta
    if ((meta?.flags?.length ?? 0) > 0) return true
    if (meta?.visual === 'damage' || meta?.visual === 'skill') return true
    return /伤害|濒死|阵亡|觉醒|判定|无懈|拼点|失去体力|体力流失/.test(entry.text)
}

/** 「我方」：发起者或目标里有己方阵营的座位 */
export function isMyFactionLogEntry(
    entry: LogEntry,
    generals: GeneralClientView[],
    myFaction: Faction | null,
): boolean {
    if (!myFaction) return true
    const seats = [
        ...(entry.meta?.actorSeat !== undefined ? [entry.meta.actorSeat] : []),
        ...(entry.meta?.targetSeats ?? []),
    ]
    if (seats.length > 0) return seats.some((s) => generals[s]?.faction === myFaction)
    return false
}

interface LogRowProps {
    entry: LogEntry
    onClick: (entry: LogEntry) => void
}

export const LogRow = memo(function LogRow({ entry, onClick }: LogRowProps): ReactElement {
    const reviewId: string | null = logReviewId(entry)
    const body: ReactNode = highlightLogText(entry.text)
    const tone = logToneOf(entry)
    return (
        <div
            className={`log-entry log-entry-clickable log-tone-${tone}`}
            title={reviewId ?? '这条日志没有本机复盘 ID'}
            onClick={() => onClick(entry)}
        >
            {body}
        </div>
    )
})