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
import type { LogEntry } from 'sgsoffline-shared'
import { logReviewId } from '../../engine/match-log'
import { highlightLogText } from './display-parts'

interface LogRowProps {
    entry: LogEntry
    onClick: (entry: LogEntry) => void
}

export const LogRow = memo(function LogRow({ entry, onClick }: LogRowProps): ReactElement {
    const reviewId: string | null = logReviewId(entry)
    const body: ReactNode = highlightLogText(entry.text)
    return (
        <div
            className="log-entry log-entry-clickable"
            title={reviewId ?? '这条日志没有本机复盘 ID'}
            onClick={() => onClick(entry)}
        >
            {body}
        </div>
    )
})
