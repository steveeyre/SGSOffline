import type { HTMLAttributes } from 'react'
import type { Card } from 'sgsoffline-shared'
import { cardNameOf } from '../../engine/card-utils'
import type { CoachSuggestion, PoolStats } from '../../engine/local-dispatch'

type HintTip = (text: string) => HTMLAttributes<HTMLDivElement>

export function CoachModal({ tips, onClose }: { tips: CoachSuggestion[]; onClose: () => void }) {
    return (
        <div className="discard-modal-backdrop" onClick={onClose}>
            <div className="discard-modal" onClick={(ev) => ev.stopPropagation()}>
                <div className="discard-modal-header">
                    <span>教练建议（与规则 AI 共用评分表）</span>
                    <button className="discard-modal-close" aria-label="关闭" title="关闭" onClick={onClose}>
                        <img src="/image/ui/sgsol/table/game__gamewindow/skill_win_close.png" alt="" draggable={false} />
                    </button>
                </div>
                <div className="discard-modal-list">
                    {tips.length === 0 && (
                        <div className="discard-empty">当前不是你的出牌阶段，或没有可用的动作</div>
                    )}
                    {tips.map((tip, i) => (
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
    )
}

export function PoolStatsModal({ stats, onClose, hintTip }: {
    stats: PoolStats
    onClose: () => void
    hintTip: HintTip
}) {
    return (
        <div className="discard-modal-backdrop" onClick={onClose}>
            <div className="discard-modal" onClick={(ev) => ev.stopPropagation()}>
                <div className="discard-modal-header">
                    <span>记牌器 · 未露面 {stats.unseen} 张</span>
                    <button className="discard-modal-close" aria-label="关闭" title="关闭" onClick={onClose}>
                        <img src="/image/ui/sgsol/table/game__gamewindow/skill_win_close.png" alt="" draggable={false} />
                    </button>
                </div>
                <div className="discard-modal-list">
                    {stats.cards.map((c) => (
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
                    {stats.enemies.length === 0 && <div className="discard-empty">无存活敌人</div>}
                    {stats.enemies.map((e) => (
                        <div key={e.name} className="discard-modal-card">
                            <span className="dmc-name">{e.name}：{e.hand} 张（明牌 {e.known}）</span>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    )
}

export function DiscardPileModal({ discardPile, onClose, hintTip }: {
    discardPile: readonly Card[]
    onClose: () => void
    hintTip: HintTip
}) {
    return (
        <div className="discard-modal-backdrop" onClick={onClose}>
            <div className="discard-modal" onClick={(ev) => ev.stopPropagation()}>
                <div className="discard-modal-header">
                    <span>弃牌堆（{discardPile.length} 张）</span>
                    <button className="discard-modal-close" aria-label="关闭" title="关闭" onClick={onClose}>
                        <img src="/image/ui/sgsol/table/game__gamewindow/skill_win_close.png" alt="" draggable={false} />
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
    )
}

export function BugReportDialog({ description, onChange, onClose, onSubmit }: {
    description: string
    onChange: (value: string) => void
    onClose: () => void
    onSubmit: () => void | Promise<void>
}) {
    return (
        <div className="discard-modal-backdrop" onClick={onClose}>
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
                    value={description}
                    placeholder="这里输入问题描述…"
                    onChange={(ev) => onChange(ev.target.value)}
                    onKeyDown={(ev) => {
                        if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) {
                            ev.preventDefault()
                            void onSubmit()
                        }
                    }}
                />
                <div className="confirm-actions">
                    <button type="button" className="btn btn-secondary" onClick={onClose}>取消</button>
                    <button type="button" className="btn btn-primary" onClick={() => { void onSubmit() }}>复制 Markdown</button>
                </div>
            </div>
        </div>
    )
}