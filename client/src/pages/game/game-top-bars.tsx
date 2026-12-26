import type { MouseEvent } from 'react'
import type { GameStateClientView } from 'sgsoffline-shared'
import { getTdSession, isTdBattleActive, tdBattleBarInfo } from '../../modes/TowerDefense/td-session'
import { GENERAL_NAMES } from './display-parts'

type HintTip = (text: string) => {
    onMouseEnter: (e: MouseEvent) => void
    onMouseMove: (e: MouseEvent) => void
    onMouseLeave: () => void
}

type GameTopBarsProps = {
    generals: GameStateClientView['generals']
    roundNumber?: number
    phaseLabel: string
    activeGeneralId?: string
    isMyTurn: boolean
    deckCount: number
    discardCount: number
    delayedPindianPairs: GameStateClientView['delayedPindianPairs']
    onOpenPoolStats: () => void
    onOpenDiscard: () => void
    hintTip: HintTip
}

/** 牌桌顶部只读信息条：塔防战斗进度 / 对局状态条 / 记牌·弃牌·延时拼点快捷入口 */
export function GameTopBars({
    generals,
    roundNumber,
    phaseLabel,
    activeGeneralId,
    isMyTurn,
    deckCount,
    discardCount,
    delayedPindianPairs,
    onOpenPoolStats,
    onOpenDiscard,
    hintTip,
}: GameTopBarsProps) {
    return (
        <>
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
            {!isTdBattleActive() && (
                <div className="table-statusbar" {...hintTip('对局状态：轮次 · 当前阶段 · 当前行动者 · 牌堆余牌')}>
                    <span className="tsb-item tsb-round">第 <b>{Math.max(1, roundNumber ?? 1)}</b> 轮</span>
                    <span className="tsb-sep" aria-hidden="true" />
                    <span className="tsb-item tsb-phase">{phaseLabel}</span>
                    <span className="tsb-sep" aria-hidden="true" />
                    <span className={`tsb-item tsb-actor${isMyTurn ? ' mine' : ''}`}>
                        <i className="tsb-dot" aria-hidden="true" />
                        {activeGeneralId
                            ? `${GENERAL_NAMES[activeGeneralId] ?? activeGeneralId}${isMyTurn ? '（你）' : ''}`
                            : '等待行动'}
                    </span>
                    <span className="tsb-sep" aria-hidden="true" />
                    <span className="tsb-item table-chip-deck">牌堆 <b>{deckCount}</b></span>
                </div>
            )}
            <div className="table-chips">
                <div className="table-chip click" role="button" tabIndex={0}
                    {...hintTip('查看公开信息下的剩余关键牌')}
                    onClick={onOpenPoolStats}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onOpenPoolStats() }}>
                    记牌
                </div>
                <div className="table-chip click table-chip-discard" role="button" tabIndex={0}
                    {...hintTip('点击查看弃牌堆')}
                    onClick={onOpenDiscard}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onOpenDiscard() }}>
                    弃牌<b>{discardCount}</b>
                </div>
                {(delayedPindianPairs?.length ?? 0) > 0 && (
                    <div className="table-chip table-chip-pindian" {...hintTip(`延时拼点：${(delayedPindianPairs ?? []).map((p) => {
                        const a = GENERAL_NAMES[generals[p.initiatorIndex]?.generalId ?? ''] ?? '该角色'
                        const b = GENERAL_NAMES[generals[p.opponentIndex]?.generalId ?? ''] ?? '该角色'
                        return `【${p.skillName}】${a} 对 ${b}`
                    }).join('、')}（拼点牌已扣置，待【技能】公开）`)}>
                        扣置拼点<b>{delayedPindianPairs?.length ?? 0}</b>
                    </div>
                )}
            </div>
        </>
    )
}