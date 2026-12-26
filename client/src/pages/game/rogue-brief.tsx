import { createPortal } from 'react-dom'
import type { HTMLAttributes } from 'react'
import { TACTICS } from '../../modes/Roguelike/roguelike-run'
import type { RogueBattleStatus } from '../../engine/local-dispatch'

type HintTip = (text: string) => HTMLAttributes<HTMLDivElement>

/** 爬塔战法名 → 效果描述；敌我共用同一套战法表 */
function tacticTip(label: string): string {
    return TACTICS.find((t) => t.label === label)?.desc ?? label
}

export function RogueBattleBrief({ rogue, deckOpen, tacticsOpen, onDeckOpen, onTacticsOpen, hintTip }: {
    rogue: RogueBattleStatus | undefined
    deckOpen: boolean
    tacticsOpen: boolean
    onDeckOpen: (open: boolean) => void
    onTacticsOpen: (open: boolean) => void
    hintTip: HintTip
}) {
    if (!rogue) return null
    return (
        <>
            <details className="rogue-brief" open>
                <summary>
                    <span className="rb-title">{rogue.brief.label}</span>
                    <span className="rb-tac">
                        敌方战法：{rogue.brief.enemyTactics.length
                            ? rogue.brief.enemyTactics.map((label, i) => (
                                <span
                                    key={label}
                                    className="rb-tac-name"
                                    {...hintTip(`${label}：${tacticTip(label)}`)}
                                >
                                    {label}{i < rogue.brief.enemyTactics.length - 1 ? '、' : ''}
                                </span>
                            ))
                            : '无'}
                    </span>
                    <span className="rb-meta">
                        己方第 {rogue.ownRound + 1} 轮 · 狂暴自第 {rogue.brief.frenzyThreshold} 轮
                        {rogue.frenzyLevel > 0 ? ` ·〖狂暴〗×${rogue.frenzyLevel}` : ''}
                    </span>
                </summary>
                <div className="rb-body">
                    {rogue.brief.env && (
                        <div className="rb-line"><b>环境</b><span>{rogue.brief.env}</span></div>
                    )}
                    <div className="rb-line">
                        <b>轮次</b>
                        <span>我方全员各行动一次算一轮，阵亡与休整中的角色不计入</span>
                    </div>
                    <div className="rb-line"><b>胜利条件</b><span>{rogue.brief.victory}</span></div>
                    <div className="rb-line">
                        <b>敌方装备</b>
                        <span>{rogue.brief.enemyEquip.length ? rogue.brief.enemyEquip.join('、') : '无'}</span>
                    </div>
                    <div className="rb-line">
                        <b>我方战法</b>
                        <span>
                            {rogue.brief.allyTactics.length
                                ? rogue.brief.allyTactics.map((label, i) => (
                                    <span
                                        key={label}
                                        className="rb-tac-name"
                                        {...hintTip(`${label}：${tacticTip(label)}`)}
                                    >
                                        {label}{i < rogue.brief.allyTactics.length - 1 ? '、' : ''}
                                    </span>
                                ))
                                : '无'}
                            {rogue.brief.allyTactics.length > 0 && (
                                <button
                                    type="button"
                                    className="rb-link"
                                    onClick={() => onTacticsOpen(true)}
                                >
                                    查看详情
                                </button>
                            )}
                        </span>
                    </div>
                    <div className="rb-line">
                        <b>公有牌堆</b>
                        <span>
                            {rogue.brief.publicDeck
                                ? `共 ${rogue.brief.publicDeck.reduce((n, e) => n + e.count, 0)} 张`
                                : '暂无牌堆信息'}
                            {rogue.brief.publicDeck && (
                                <button
                                    type="button"
                                    className="rb-link"
                                    onClick={() => onDeckOpen(true)}
                                >
                                    查看牌堆
                                </button>
                            )}
                        </span>
                    </div>
                    {!rogue.brief.restEnabled && (
                        <div className="rb-line"><b>阵亡</b><span>本战无休整，阵亡即离场</span></div>
                    )}
                </div>
            </details>
            {(deckOpen || tacticsOpen) && rogue && createPortal(
                <div
                    className="rogue-info-overlay"
                    onClick={() => {
                        onDeckOpen(false)
                        onTacticsOpen(false)
                    }}
                >
                    <div
                        className="rogue-info-modal"
                        role="dialog"
                        aria-modal="true"
                        onClick={e => e.stopPropagation()}
                    >
                        {deckOpen && (
                            <>
                                <h3>公有牌堆</h3>
                                <div className="rogue-info-tip">
                                    双方共用同一副牌堆；战斗内只显示构成，不显示洗牌后的顺序。
                                </div>
                                {rogue.brief.publicDeck?.length ? (
                                    <ul className="rogue-info-list">
                                        {rogue.brief.publicDeck.map(entry => (
                                            <li key={entry.label}>
                                                <span>{entry.label}</span>
                                                <b>×{entry.count}</b>
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <div className="rogue-info-tip">暂无牌堆信息。</div>
                                )}
                            </>
                        )}
                        {tacticsOpen && (
                            <>
                                <h3>我方战法</h3>
                                {rogue.brief.allyTacticDetails?.length ? (
                                    <ul className="rogue-info-list rogue-tactic-list">
                                        {rogue.brief.allyTacticDetails.map(t => (
                                            <li key={t.label}>
                                                <div className="rogue-tactic-head">
                                                    <b>{t.label}</b>
                                                    <span className="rogue-tactic-tag" data-category={t.category}>
                                                        {t.category}
                                                    </span>
                                                    <span className="rogue-tactic-rarity">
                                                        {t.rarity === 'rare' ? '稀有' : '普通'}
                                                    </span>
                                                </div>
                                                <p>{t.description || '暂无说明'}</p>
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <ul className="rogue-info-list">
                                        {(rogue.brief.allyTactics ?? []).map(label => (
                                            <li key={label}><span>{label}</span></li>
                                        ))}
                                    </ul>
                                )}
                                <div className="rogue-info-tip">战法在本局内一直生效。</div>
                            </>
                        )}
                        <div className="rogue-info-actions">
                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={() => {
                                    onDeckOpen(false)
                                    onTacticsOpen(false)
                                }}
                            >
                                关闭
                            </button>
                        </div>
                    </div>
                </div>,
                document.body,
            )}
        </>
    )
}
