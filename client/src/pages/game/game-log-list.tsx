import type { ComponentProps, MouseEvent, ReactNode } from 'react'
import type { LogEntry } from 'sgsoffline-shared'
import { LogRow } from './log-row'
import { PlayFeedList } from './play-feed'

export type LogFilter = 'all' | 'brief' | 'ally' | 'enemy'

type HintTip = (text: string) => {
    onMouseEnter: (e: MouseEvent) => void
    onMouseMove: (e: MouseEvent) => void
    onMouseLeave: () => void
}

type GameLogListProps = {
    sideTab: 'feed' | 'log'
    logFilter: LogFilter
    onLogFilterChange: (filter: LogFilter) => void
    filteredLog: LogEntry[]
    visibleLogCount: number
    logCount: number
    showAllLog: boolean
    onToggleShowAll: () => void
    recentLimit: number
    onLogRowClick: (entry: LogEntry) => void
    playFeed: ComponentProps<typeof PlayFeedList>['items']
    generals: ComponentProps<typeof PlayFeedList>['generals']
    myFaction: ComponentProps<typeof PlayFeedList>['myFaction']
    onLocateSeatFromFeed: ComponentProps<typeof PlayFeedList>['onLocateSeat']
    reviewNotice: string
    rogueBrief: ReactNode
    hintTip: HintTip
}

/** 右侧栏正文：日志筛选条 / 最近行动列表 / 复盘提示 / 爬塔简报 / 日志行 */
export function GameLogList({
    sideTab,
    logFilter,
    onLogFilterChange,
    filteredLog,
    visibleLogCount,
    logCount,
    showAllLog,
    onToggleShowAll,
    recentLimit,
    onLogRowClick,
    playFeed,
    generals,
    myFaction,
    onLocateSeatFromFeed,
    reviewNotice,
    rogueBrief,
    hintTip,
}: GameLogListProps) {
    return (
        <>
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
                            onClick={() => onLogFilterChange(key)}
                        >
                            {label}
                        </button>
                    ))}
                    <span className="log-filter-count" {...hintTip('当前筛选下的条数 / 已载入条数')}>
                        {filteredLog.length}/{visibleLogCount}
                    </span>
                </div>
            )}
            {sideTab === 'feed' && (
                <PlayFeedList items={playFeed} generals={generals} myFaction={myFaction} onLocateSeat={onLocateSeatFromFeed} />
            )}
            {reviewNotice && <div className="review-notice">{reviewNotice}</div>}
            {rogueBrief}
            {sideTab === 'log' && (
                <div className="action-log">
                    {filteredLog.length === 0 && (
                        <div className="log-empty">
                            {logFilter === 'brief' ? '暂无日志' : logFilter === 'ally' ? '当前没有我方相关日志' : logFilter === 'enemy' ? '当前没有敌方相关日志' : '暂无日志'}
                        </div>
                    )}
                    {[...filteredLog].reverse().map((entry, i) => (
                        <LogRow key={entry.seq ?? `idx-${i}`} entry={entry} onClick={onLogRowClick} />
                    ))}
                    {logCount > recentLimit && (logFilter === 'all' || logFilter === 'brief') && (
                        <button className="btn btn-secondary log-expand-btn" onClick={onToggleShowAll}>
                            {showAllLog ? `收起，只看最近 ${recentLimit} 条` : `展开更早的日志（共 ${logCount} 条）`}
                        </button>
                    )}
                </div>
            )}
        </>
    )
}