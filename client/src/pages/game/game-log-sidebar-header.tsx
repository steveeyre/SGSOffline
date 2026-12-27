import type { Dispatch, MouseEvent, RefObject, SetStateAction } from 'react'
import { PAUSE_FAST, PAUSE_NORMAL, saveSettings } from '../../engine/settings'
import { setLocalPace } from '../../engine/local-dispatch'

type HintTip = (text: string) => {
    onMouseEnter: (e: MouseEvent) => void
    onMouseMove: (e: MouseEvent) => void
    onMouseLeave: () => void
}

type GameLogSidebarHeaderProps = {
    isSpectator: boolean
    sideTab: 'feed' | 'log'
    setSideTab: Dispatch<SetStateAction<'feed' | 'log'>>
    menuOpen: boolean
    setMenuOpen: Dispatch<SetStateAction<boolean>>
    avPanelOpen: boolean
    setAvPanelOpen: Dispatch<SetStateAction<boolean>>
    menuRef: RefObject<HTMLDivElement>
    hintTip: HintTip
    pace: number
    setPace: Dispatch<SetStateAction<number>>
    muted: boolean
    setMuted: Dispatch<SetStateAction<boolean>>
    voiceMuted: boolean
    setVoiceMuted: Dispatch<SetStateAction<boolean>>
    voiceVolume: number
    setVoiceVolume: Dispatch<SetStateAction<number>>
    boardRoomy: boolean
    setBoardRoomy: Dispatch<SetStateAction<boolean>>
    bugActionSeq?: number
    reviewCount: number
    onOpenCoach: () => void
    onNewGame: () => void
    onOpenBug: () => void
    onCopyReview: () => void
    onClearReview: () => void
}

/** 右侧栏顶部：标题 / 最近行动·日志页签 / 菜单（教练、节奏、语音音效、留白、报bug、复盘、新开一局） */
export function GameLogSidebarHeader({
    isSpectator,
    sideTab,
    setSideTab,
    menuOpen,
    setMenuOpen,
    avPanelOpen,
    setAvPanelOpen,
    menuRef,
    hintTip,
    pace,
    setPace,
    muted,
    setMuted,
    voiceMuted,
    setVoiceMuted,
    voiceVolume,
    setVoiceVolume,
    boardRoomy,
    setBoardRoomy,
    bugActionSeq,
    reviewCount,
    onOpenCoach,
    onNewGame,
    onOpenBug,
    onCopyReview,
    onClearReview,
}: GameLogSidebarHeaderProps) {
    return (
        <div className="game-log-sidebar-header">
            <span className={isSpectator ? 'log-sidebar-title log-sidebar-title-spectator' : 'log-sidebar-title'}>
                {isSpectator ? '观战中' : sideTab === 'feed' ? '牌局动态' : '游戏日志'}
            </span>
            <div className="log-side-tabs" role="tablist" aria-label="右侧栏视图">
                <button
                    type="button"
                    role="tab"
                    aria-selected={sideTab === 'feed'}
                    className={`log-side-tab${sideTab === 'feed' ? ' active' : ''}`}
                    onClick={() => setSideTab('feed')}
                >
                    最近行动
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={sideTab === 'log'}
                    className={`log-side-tab${sideTab === 'log' ? ' active' : ''}`}
                    onClick={() => setSideTab('log')}
                >
                    日志
                </button>
            </div>
            <div className="log-sidebar-tools" ref={menuRef}>
                <button className="log-sidebar-btn" aria-haspopup="menu" aria-expanded={menuOpen}
                    {...hintTip('教练 / 节奏 / 语音与音效 / 留白 / 报bug / 复盘')}
                    onClick={() => setMenuOpen((v) => !v)}>
                    菜单{menuOpen ? ' ▴' : ' ▾'}
                </button>
                {!isSpectator && (
                    <button className="log-sidebar-btn" {...hintTip('返回模式选择')} onClick={onNewGame}>
                        <img className="log-sidebar-btn-icon" src="/image/ui/sgsol/table/game__gamewindow/skill_window_close.png" alt="" aria-hidden="true" draggable={false} />
                        新开一局
                    </button>
                )}
                {menuOpen && (
                    <div className="log-sidebar-menu" role="menu">
                        <button className="log-menu-item" role="menuitem"
                            {...hintTip('让规则 AI 评一下这一手')}
                            onClick={() => { setMenuOpen(false); onOpenCoach() }}>
                            <span>教练</span>
                            <span className="log-menu-sub">评估这一手</span>
                        </button>
                        {!isSpectator && (
                            <button className="log-menu-item" role="menuitem"
                                {...hintTip('正常：动画播完就走（下限 300ms）；快速：下限 160ms')}
                                onClick={() => {
                                    const next = pace >= PAUSE_NORMAL ? PAUSE_FAST : PAUSE_NORMAL
                                    setLocalPace(next)
                                    setPace(next)
                                    setMenuOpen(false)
                                }}>
                                <span>节奏</span>
                                <span className="log-menu-sub">{pace >= PAUSE_NORMAL ? '正常' : '快速'}</span>
                            </button>
                        )}
                        {!isSpectator && (
                            <div className="log-menu-group">
                                <button className="log-menu-item" role="menuitem" aria-expanded={avPanelOpen}
                                    {...hintTip('音效 / 语音 / 语音量合并在这里调整')}
                                    onClick={() => setAvPanelOpen((v) => !v)}>
                                    <span>语音与音效</span>
                                    <span className="log-menu-sub">
                                        {muted ? '全部静音' : voiceMuted ? '音效开 · 语音关' : `音效开 · 语音${voiceVolume === 0.6 ? '低' : voiceVolume === 0.8 ? '中' : '高'}`}
                                        {avPanelOpen ? ' ▴' : ' ▾'}
                                    </span>
                                </button>
                                {avPanelOpen && (
                                    <div className="log-menu-subpanel">
                                        <button className="log-menu-subitem"
                                            {...hintTip('开关全部音效（含背景音乐与语音）')}
                                            onClick={() => {
                                                const next = saveSettings({ muted: !muted })
                                                setMuted(next.muted)
                                            }}>
                                            <span>音效</span><b>{muted ? '关' : '开'}</b>
                                        </button>
                                        <button className="log-menu-subitem"
                                            {...hintTip('只开关武将语音台词（技能 / 出牌 / 阵亡 / 胜利），音效不受影响')}
                                            onClick={() => {
                                                const next = saveSettings({ voiceMuted: !voiceMuted })
                                                setVoiceMuted(next.voiceMuted)
                                            }}>
                                            <span>语音</span><b>{(muted || voiceMuted) ? '关' : '开'}</b>
                                        </button>
                                        {!muted && !voiceMuted && (
                                            <button className="log-menu-subitem"
                                                {...hintTip('武将台词音量（低 / 中 / 高），与音效音量相互独立')}
                                                onClick={() => {
                                                    const next = saveSettings({ voiceVolume: voiceVolume === 1 ? 0.6 : voiceVolume === 0.6 ? 0.8 : 1 })
                                                    setVoiceVolume(next.voiceVolume)
                                                }}>
                                                <span>语音量</span><b>{voiceVolume === 0.6 ? '低' : voiceVolume === 0.8 ? '中' : '高'}</b>
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                        {!isSpectator && (
                            <button className="log-menu-item" role="menuitem"
                                {...hintTip('牌桌留白：放宽武将行间距与中央出牌区留白，减少贴边拥挤')}
                                onClick={() => {
                                    const next = saveSettings({ boardRoomy: !boardRoomy })
                                    setBoardRoomy(next.boardRoomy)
                                    setMenuOpen(false)
                                }}>
                                <span>留白</span>
                                <span className="log-menu-sub">{boardRoomy ? '宽松' : '标准'}</span>
                            </button>
                        )}
                        {!isSpectator && (
                            <button className="log-menu-item" role="menuitem"
                                {...hintTip('导出点中日志所在步骤的现场包（没点过则取最近一步），用于离线复现 bug')}
                                onClick={() => { setMenuOpen(false); onOpenBug() }}>
                                <span>报bug</span>
                                {bugActionSeq !== undefined && <span className="log-menu-sub">a{bugActionSeq}</span>}
                            </button>
                        )}
                        <button className="log-menu-item" role="menuitem"
                            {...hintTip('点击日志复制复盘 ID；Shift+点击清空清单')}
                            onClick={(ev) => {
                                setMenuOpen(false)
                                if (ev.shiftKey) onClearReview(); else onCopyReview()
                            }}>
                            <span>复盘</span>
                            <span className="log-menu-sub">{reviewCount}</span>
                        </button>
                    </div>
                )}
            </div>
        </div>
    )
}