import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGameStore } from '../store/gameStore'
import { getResumeInfo, resumeLocalMatch, startLocalFourHotseatMatch, startLocalFourMatch, startLocalHotseatMatch, startLocalLandlordHotseatMatch, startLocalLandlordMatch, startLocalMatch, startLocalPairHotseatMatch, startLocalPairMatch, type ResumeInfo } from '../engine/local-dispatch'
import type { LandlordSide } from '../modes/FightTheLandlord/landlord-match'
import { DIFFICULTY_DESC, type Difficulty } from '../modes/Roguelike/roguelike-run'
import { getDeckPreference, setDeckPreference, type DeckType } from '../engine/cards'
import { getGeneralPool, getPoolPreference, setPoolPreference, type GeneralPoolVersion } from '../engine/generals'
import { downloadMatchLogs, listMatchLogs } from '../engine/match-log'
import { getSettings, saveSettings } from '../engine/settings'
import { GamePhase, GameMode, Faction, type SkillLimitRule } from 'sgsoffline-shared'
import { startTdSession } from '../modes/TowerDefense/td-session'
import { TD_DIFFICULTY_LABEL, TD_DIFFICULTY_STACK } from '../modes/TowerDefense/td-tables'
import './LobbyPage.css'

const MODE_KEY = 'sgsoffline.gameMode'
const ODDITY_KEY = 'sgsoffline.oddityMode'
const SKILL_LIMIT_KEY = 'sgsoffline.skillLimitRule'
const WEAPON_ENHANCE_KEY = 'sgsoffline.weaponEnhance'

/** 四种对局模式的展示信息：卡片与一句话规则共用一份 */
const MODE_CARDS: { mode: GameMode; name: string; meta: string; desc: string }[] = [
    { mode: GameMode.DOUDIZHU, name: '斗地主', meta: '1v2', desc: '一名地主对两名农民，先出完手牌者胜' },
    { mode: GameMode.HUANLE_SHUANG, name: '欢乐成双', meta: '2v2', desc: '冷方与暖方各执两席，击杀对方全员' },
    { mode: GameMode.FOUR_VS_FOUR, name: '4v4', meta: '4v4', desc: '四人一队互相明牌，主将阵亡即败' },
    { mode: GameMode.CLASSIC, name: '统率三军', meta: '3v3', desc: '主帅与前锋编队，逐位调度到终局' },
]

function getModePreference(): GameMode {
    try {
        const stored = typeof localStorage !== 'undefined' ? localStorage.getItem(MODE_KEY) : null
        if (stored === GameMode.DOUDIZHU || stored === GameMode.HUANLE_SHUANG || stored === GameMode.FOUR_VS_FOUR || stored === GameMode.CLASSIC) {
            return stored
        }
    } catch {
        /* ignore */
    }
    // 无记忆时默认第一项
    return GameMode.DOUDIZHU
}

function setModePreference(mode: GameMode): void {
    try {
        if (typeof localStorage !== 'undefined') localStorage.setItem(MODE_KEY, mode)
    } catch {
        /* ignore */
    }
}

function getOddityPreference(): boolean {
    try {
        return typeof localStorage !== 'undefined' && localStorage.getItem(ODDITY_KEY) === 'on'
    } catch {
        return false
    }
}

function setOddityPreference(on: boolean): void {
    try {
        if (typeof localStorage !== 'undefined') localStorage.setItem(ODDITY_KEY, on ? 'on' : 'off')
    } catch {
        /* ignore */
    }
}

function getSkillLimitPreference(): SkillLimitRule {
    try {
        const stored = typeof localStorage !== 'undefined' ? localStorage.getItem(SKILL_LIMIT_KEY) : null
        // 无记忆时开关默认关闭，即不限次数
        return stored === 'limited' ? 'limited' : 'unlimited'
    } catch {
        return 'unlimited'
    }
}

function setSkillLimitPreference(rule: SkillLimitRule): void {
    try {
        if (typeof localStorage !== 'undefined') localStorage.setItem(SKILL_LIMIT_KEY, rule)
    } catch {
        /* ignore */
    }
}

function getWeaponEnhancePreference(): boolean {
    try {
        return typeof localStorage !== 'undefined' && localStorage.getItem(WEAPON_ENHANCE_KEY) === 'on'
    } catch {
        return false
    }
}

function setWeaponEnhancePreference(on: boolean): void {
    try {
        if (typeof localStorage !== 'undefined') localStorage.setItem(WEAPON_ENHANCE_KEY, on ? 'on' : 'off')
    } catch {
        /* ignore */
    }
}

/** 单机对局里“我”选哪一方；随机由开始按钮现场决定 */
type LocalSide = 'random' | 'cool' | 'warm' | 'hotseat' | 'landlord' | 'farmers'

/** 开局设置开关：开启为朱红，关闭为灰色 */
function ToggleSwitch({ on, onChange, label, disabled }: {
    on: boolean
    onChange: (on: boolean) => void
    label: string
    /** 置灰但仍显示当前状态（例如武将池强制 161 张时） */
    disabled?: boolean
}) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label={label}
            disabled={disabled}
            className={`toggle-switch${on ? ' on' : ''}${disabled ? ' disabled' : ''}`}
            onClick={() => { if (!disabled) onChange(!on) }}
        >
            <span className="toggle-thumb" />
        </button>
    )
}

export default function LobbyPage() {
    const navigate = useNavigate()
    const { gameState, error, setError } = useGameStore()

    const [deckType, setDeckType] = useState<DeckType>(() => getDeckPreference())
    const [poolVersion, setPoolVersion] = useState<GeneralPoolVersion>(() => getPoolPreference())
    const [mode, setMode] = useState<GameMode>(() => getModePreference())
    const [seedText, setSeedText] = useState('')
    /** 爬塔难度弹窗：进入前先选难度，可带种子 */
    const [rogueOpen, setRogueOpen] = useState(false)
    const [rogueDifficulty, setRogueDifficulty] = useState<Difficulty>(1)
    const [rogueSeed, setRogueSeed] = useState('')
    const [rogueSeedError, setRogueSeedError] = useState('')
    const [side, setSide] = useState<LocalSide>('random')
    /** 斗地主 / 欢乐成双的奇技模式：选将时额外从乱斗池抽 3 个技能 */
    const [oddity, setOddity] = useState<boolean>(() => getOddityPreference())
    /** 开局技能规则：同一武将技能/武器效果每回合至多发动五次，或不受限制 */
    const [skillLimitRule, setSkillLimitRule] = useState<SkillLimitRule>(() => getSkillLimitPreference())
    /** 加强版武器、宝物、毒：开启后七件武器按加强版规则结算，五张宝物与两张【毒】才会进入牌堆（统率 163 张） */
    const [weaponEnhance, setWeaponEnhance] = useState<boolean>(() => getWeaponEnhancePreference())
    const [muted, setMuted] = useState<boolean>(() => getSettings().muted)
    /** 高级设置默认收起：首屏只留模式、阵营、种子与开始 */
    const [advOpen, setAdvOpen] = useState(false)
    // 塔防：点了大厅入口先开难度对话框，确认后才建局并跳转
    const [tdDialogOpen, setTdDialogOpen] = useState(false)
    const [tdDifficulty, setTdDifficulty] = useState(0)
    const [tdSeedText, setTdSeedText] = useState('')
    // 进大厅时读一次未打完的对局；没有存档时不显示入口
    const [resumeInfo] = useState<ResumeInfo | null>(() => getResumeInfo())

    // 斗地主 / 欢乐成双固定「标准+军争」牌堆，不开放牌堆开关；
    // 统率三军里平衡版 / 平衡扩展版 / 乱斗版含军争牌技能，只能配 161 张（军争）牌堆
    const poolForces156 = mode === GameMode.CLASSIC && poolVersion !== 'classic2013'
    const deckLocked = mode !== GameMode.CLASSIC || poolForces156
    const effectiveDeck: DeckType = deckLocked ? 'tongshuai161' : deckType

    // 已存下的偏好若与武将池冲突（例如上次选了乱斗版 + 108 张），进页面就纠正
    useEffect(() => {
        if (!poolForces156 || deckType === 'tongshuai161') return
        setDeckType('tongshuai161')
        setDeckPreference('tongshuai161')
    }, [poolForces156, deckType])

    useEffect(() => {
        if (!gameState) return
        if (gameState.phase === GamePhase.GENERAL_PICK || gameState.phase === GamePhase.DEPLOY) {
            navigate('/pick')
        } else if (gameState.phase === GamePhase.PLAYING) {
            navigate('/game')
        }
    }, [gameState?.phase])

    useEffect(() => () => setError(null), [])

    useEffect(() => {
        if (!rogueOpen) return
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setRogueOpen(false)
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [rogueOpen])

    function selectMode(next: GameMode) {
        setMode(next)
        setModePreference(next)
        setSide('random')
    }

    function selectOddity(on: boolean) {
        setOddity(on)
        setOddityPreference(on)
    }

    function selectDeck(t: DeckType) {
        setDeckType(t)
        setDeckPreference(t)
    }

    function selectPool(v: GeneralPoolVersion) {
        setPoolVersion(v)
        setPoolPreference(v)
        // 平衡版 / 平衡扩展版 / 乱斗版只能配 161 张牌堆
        if (v !== 'classic2013') {
            setDeckType('tongshuai161')
            setDeckPreference('tongshuai161')
        }
    }

    function selectSkillLimitRule(rule: SkillLimitRule) {
        setSkillLimitRule(rule)
        setSkillLimitPreference(rule)
    }

    function selectWeaponEnhance(on: boolean) {
        setWeaponEnhance(on)
        setWeaponEnhancePreference(on)
    }

    function parseSeed(): number | undefined | null {
        const raw = seedText.trim()
        if (raw !== '' && !/^\d{1,10}$/.test(raw)) {
            setError('种子必须是 0~4294967295 之间的整数')
            return null
        }
        setDeckPreference(effectiveDeck)
        setPoolPreference(poolVersion)
        return raw === '' ? undefined : Number(raw) % 4294967296
    }

    function resumeLabel(info: ResumeInfo): string {
        const modeName = info.mode === GameMode.DOUDIZHU ? '斗地主'
            : info.mode === GameMode.HUANLE_SHUANG ? '欢乐成双'
                : info.mode === GameMode.FOUR_VS_FOUR ? '4v4'
                    : '统率三军'
        const stage = info.phase === GamePhase.PLAYING
            ? `第 ${info.round} 回合`
            : info.phase === GamePhase.DEPLOY ? '部署中' : '选将中'
        return `${modeName}${info.hotseat ? '（本地对战）' : ''} · ${stage}`
    }

    function openRoguelikeSetup() {
        setRogueSeed('')
        setRogueSeedError('')
        setError(null)
        setRogueOpen(true)
    }

    function enterRoguelike() {
        const raw = rogueSeed.trim()
        if (raw !== '' && (!/^\d{1,10}$/.test(raw) || Number(raw) > 4294967295)) {
            setRogueSeedError('种子必须是 0~4294967295 之间的整数')
            return
        }
        setRogueSeedError('')
        const query = new URLSearchParams({ difficulty: String(rogueDifficulty) })
        if (raw !== '') query.set('seed', String(Number(raw)))
        setRogueOpen(false)
        navigate(`/roguelike?${query.toString()}`)
    }

    function handleStart() {
        const seed = parseSeed()
        if (seed === null) return
        if (side === 'hotseat') {
            if (mode === GameMode.DOUDIZHU) {
                startLocalLandlordHotseatMatch(seed, oddity, skillLimitRule, weaponEnhance, poolVersion)
                return
            }
            if (mode === GameMode.HUANLE_SHUANG) {
                startLocalPairHotseatMatch(seed, oddity, skillLimitRule, weaponEnhance, poolVersion)
                return
            }
            if (mode === GameMode.FOUR_VS_FOUR) {
                startLocalFourHotseatMatch(seed, skillLimitRule, weaponEnhance, poolVersion)
                return
            }
            startLocalHotseatMatch(seed, skillLimitRule, weaponEnhance)
            return
        }
        if (mode === GameMode.DOUDIZHU) {
            const landlordSide: LandlordSide = side === 'landlord' || side === 'farmers'
                ? side
                : (Math.random() < 0.5 ? 'landlord' : 'farmers')
            startLocalLandlordMatch(landlordSide, seed, oddity, skillLimitRule, weaponEnhance, poolVersion)
            return
        }
        if (mode === GameMode.HUANLE_SHUANG) {
            const faction = side === 'cool' ? Faction.COOL
                : side === 'warm' ? Faction.WARM
                    : (Math.random() < 0.5 ? Faction.COOL : Faction.WARM)
            startLocalPairMatch(faction, seed, oddity, skillLimitRule, weaponEnhance, poolVersion)
            return
        }
        if (mode === GameMode.FOUR_VS_FOUR) {
            const faction = side === 'cool' ? Faction.COOL
                : side === 'warm' ? Faction.WARM
                    : (Math.random() < 0.5 ? Faction.COOL : Faction.WARM)
            startLocalFourMatch(faction, seed, skillLimitRule, weaponEnhance, poolVersion)
            return
        }
        const faction = side === 'cool' ? Faction.COOL
            : side === 'warm' ? Faction.WARM
                : (Math.random() < 0.5 ? Faction.COOL : Faction.WARM)
        startLocalMatch(faction, seed, skillLimitRule, weaponEnhance)
    }

    /** 塔防：在弹窗里选完难度与种子就直接建局，跳到塔防页从选将开始 */
    function startTowerDefense() {
        const seed = Number(tdSeedText) || (Date.now() % 1_000_000)
        startTdSession(seed, tdDifficulty)
        setTdDialogOpen(false)
        navigate('/tower-defense')
    }

    const sideList: { value: LocalSide; label: string }[] = mode === GameMode.DOUDIZHU
        ? [
            { value: 'random', label: '随机' },
            { value: 'landlord', label: '执地主' },
            { value: 'farmers', label: '执农民' },
            { value: 'hotseat', label: '本地对战' },
        ]
        : mode === GameMode.HUANLE_SHUANG
            ? [
                { value: 'random', label: '随机' },
                { value: 'cool', label: '执冷 1·4 号位' },
                { value: 'warm', label: '执暖 2·3 号位' },
                { value: 'hotseat', label: '本地对战' },
            ]
            : mode === GameMode.FOUR_VS_FOUR
                ? [
                    { value: 'random', label: '随机' },
                    { value: 'cool', label: '执冷' },
                    { value: 'warm', label: '执暖' },
                    { value: 'hotseat', label: '本地对战' },
                ]
                : [
                { value: 'random', label: '随机' },
                { value: 'cool', label: '执冷' },
                { value: 'warm', label: '执暖' },
                { value: 'hotseat', label: '本地对战' },
            ]

    return (
        <div className="lobby-page">
            <div className="lobby-bg" />
            <div className="lobby-container">
                <header className="lobby-header">
                    <div className="lobby-brand">
                        <h1 className="page-title">三国杀</h1>
                        <p className="lobby-subtitle">单机版 · 纸本朱墨</p>
                    </div>
                    {resumeInfo && (
                        <button
                            className="lobby-resume"
                            title="接着打上次没打完的对局：局面、随机序列与对局日志都原样恢复"
                            onClick={() => { resumeLocalMatch() }}
                        >
                            <span className="lobby-resume-label">继续上次</span>
                            <span className="lobby-resume-value">{resumeLabel(resumeInfo)}</span>
                            <span className="lobby-resume-arrow" aria-hidden>→</span>
                        </button>
                    )}
                </header>

                {error && (
                    <div className="error-toast" onClick={() => setError(null)}>{error}</div>
                )}

                {/* 模式卡即模式选择：点一下切换，再按「开始」确认 */}
                <div className="lobby-mode-grid">
                    {MODE_CARDS.map((card) => (
                        <button
                            key={card.mode}
                            className={`lobby-mode-card${mode === card.mode ? ' is-active' : ''}`}
                            aria-pressed={mode === card.mode}
                            onClick={() => selectMode(card.mode)}
                        >
                            <span className="lobby-mode-meta">{card.meta}</span>
                            <span className="lobby-mode-name">{card.name}</span>
                            <span className="lobby-mode-desc">{card.desc}</span>
                        </button>
                    ))}
                </div>

                <div className="lobby-aside-grid">
                    <button
                        className="lobby-aside"
                        title="单局制：选难度与主将，三幕地图逐层推进；进度自动保存"
                        onClick={openRoguelikeSetup}
                    >
                        <span className="lobby-aside-name">爬塔</span>
                        <span className="lobby-aside-arrow" aria-hidden>→</span>
                    </button>
                    <button
                        className="lobby-aside"
                        title="10 环、四层战场：部署武将牵制上行敌人，守住 10 点帅旗耐久"
                        onClick={() => { setTdSeedText(''); setTdDifficulty(0); setTdDialogOpen(true) }}
                    >
                        <span className="lobby-aside-name">塔防</span>
                        <span className="lobby-aside-arrow" aria-hidden>→</span>
                    </button>
                </div>

                <div className="lobby-quick">
                    <div className="lobby-sides" role="group" aria-label="阵营">
                        {sideList.map((item) => (
                            <button
                                key={item.value}
                                className={`lobby-pill${side === item.value ? ' is-active' : ''}`}
                                aria-pressed={side === item.value}
                                onClick={() => setSide(item.value)}
                            >{item.label}</button>
                        ))}
                    </div>
                    <label className="lobby-seed">
                        <span className="lobby-seed-label">种子</span>
                        <input
                            className="input lobby-seed-input"
                            placeholder="留空随机"
                            title="留空则随机；填入结算页的种子可复现对局"
                            value={seedText}
                            onChange={(e) => setSeedText(e.target.value.replace(/[^0-9]/g, ''))}
                            maxLength={10}
                            inputMode="numeric"
                            onKeyDown={(e) => { if (e.key === 'Enter') handleStart() }}
                        />
                    </label>
                </div>

                <div className="lobby-cta">
                    <button className="lobby-start" onClick={handleStart}>
                        <span className="lobby-start-text">开 始</span>
                        <span className="lobby-start-sub">
                            {MODE_CARDS.find((c) => c.mode === mode)?.name}
                            {side === 'random' ? ' · 随机阵营' : side === 'hotseat' ? ' · 本地对战' : ''}
                        </span>
                    </button>
                    <div className="lobby-links">
                        <button className="lobby-link" onClick={() => navigate('/review')}>复盘与统计</button>
                        <button
                            className="lobby-link"
                            title="导出本机保存的对局日志"
                            onClick={() => downloadMatchLogs()}
                        >导出对局日志（{listMatchLogs().length}）</button>
                    </div>
                </div>

                <section className={`lobby-adv${advOpen ? ' is-open' : ''}`}>
                    <button
                        className="lobby-adv-toggle"
                        aria-expanded={advOpen}
                        onClick={() => setAdvOpen((v) => !v)}
                    >
                        <span>高级设置</span>
                        <span className="lobby-adv-summary">
                            {getGeneralPool(poolVersion).length} 将 · {effectiveDeck === 'tongshuai161' ? (weaponEnhance ? '163 张' : '156 张') : '108 张'}
                            {skillLimitRule === 'limited' ? ' · 限次' : ''}
                            {weaponEnhance ? ' · 加强版武器+宝物+毒' : ''}
                            {muted ? ' · 静音' : ''}
                        </span>
                        <span className="lobby-adv-chevron" aria-hidden>{advOpen ? '收起' : '展开'}</span>
                    </button>

                    {advOpen && (
                        <div className="lobby-adv-panel">
                            {/* 三种模式共用同一份武将池选择：斗地主 / 欢乐成双决定发池与点将范围 */}
                            <div className="lobby-adv-block">
                                <span className="lobby-adv-title">武将池</span>
                                <div className="lobby-adv-options">
                                    <button
                                        className={`lobby-pill${poolVersion === 'brawl' ? ' is-active' : ''}`}
                                        onClick={() => selectPool('brawl')}
                                    >乱斗版（{getGeneralPool('brawl').length} 将）</button>
                                    <button
                                        className={`lobby-pill${poolVersion === 'balance_ext' ? ' is-active' : ''}`}
                                        onClick={() => selectPool('balance_ext')}
                                    >平衡扩展（{getGeneralPool('balance_ext').length} 将）</button>
                                    <button
                                        className={`lobby-pill${poolVersion === 'balance' ? ' is-active' : ''}`}
                                        onClick={() => selectPool('balance')}
                                    >平衡版（{getGeneralPool('balance').length} 将）</button>
                                    <button
                                        className={`lobby-pill${poolVersion === 'classic2013' ? ' is-active' : ''}`}
                                        onClick={() => selectPool('classic2013')}
                                    >2013 版（32 将）</button>
                                </div>
                            </div>

                            <div className="lobby-switch-grid">
                                {/* 开关固定两列：斗地主 / 欢乐成双是奇技、限次、武器、音效，
                                    统率三军没有奇技模式，换成军争篇占第一排 */}
                                {(mode === GameMode.DOUDIZHU || mode === GameMode.HUANLE_SHUANG) && (
                                    <div className="lobby-switch-row">
                                        <span className="lobby-switch-title">奇技模式</span>
                                        <ToggleSwitch on={oddity} onChange={selectOddity} label="奇技模式" />
                                    </div>
                                )}

                                <div className="lobby-switch-row">
                                    <span className="lobby-switch-title">技能 / 武器每回合限五次</span>
                                    <ToggleSwitch
                                        on={skillLimitRule === 'limited'}
                                        onChange={(on) => selectSkillLimitRule(on ? 'limited' : 'unlimited')}
                                        label="技能 / 武器每回合限五次"
                                    />
                                </div>

                                {mode === GameMode.CLASSIC && (
                                    <div className="lobby-switch-row">
                                        <span className="lobby-switch-title"
                                            title={poolForces156
                                                ? '当前武将池含军争牌技能，只能使用 163 张（军争）牌堆'
                                                : '开启为 163 张军争牌堆，关闭为 108 张标准牌堆'}>
                                            军争篇
                                        </span>
                                        <ToggleSwitch
                                            on={effectiveDeck === 'tongshuai161'}
                                            onChange={(on) => selectDeck(on ? 'tongshuai161' : 'standard108')}
                                            label="军争篇"
                                            disabled={poolForces156}
                                        />
                                    </div>
                                )}

                                <div className="lobby-switch-row">
                                    <span className="lobby-switch-title">加强版武器、宝物、毒</span>
                                    <ToggleSwitch on={weaponEnhance} onChange={selectWeaponEnhance} label="加强版武器、宝物、毒" />
                                </div>

                                <div className="lobby-switch-row">
                                    <span className="lobby-switch-title">音效与语音</span>
                                    <ToggleSwitch
                                        on={!muted}
                                        onChange={(on) => setMuted(saveSettings({ muted: !on }).muted)}
                                        label="音效与语音"
                                    />
                                </div>
                            </div>
                        </div>
                    )}
                </section>
            </div>

            {rogueOpen && (
                <div className="lobby-modal-mask" onClick={() => setRogueOpen(false)}>
                    <div className="lobby-modal" role="dialog" aria-modal="true" aria-labelledby="rogue-modal-title"
                        onClick={e => e.stopPropagation()}>
                        <h3 id="rogue-modal-title">爬塔模式 · 3 幕</h3>
                        <p className="lobby-modal-sub">
                            单局制：选难度与主将，逐层推进三幕地图；进度自动保存。
                        </p>
                        <div className="lobby-modal-difficulty">
                            {([0, 1, 2, 3, 4, 5, 6] as Difficulty[]).map(d => (
                                <button
                                    key={d}
                                    className={`lobby-diff-btn ${rogueDifficulty === d ? 'active' : ''}`}
                                    onClick={() => setRogueDifficulty(d)}
                                    autoFocus={d === rogueDifficulty}
                                >
                                    <b>难度 {d}</b>
                                </button>
                            ))}
                        </div>
                        <p className="lobby-modal-hint">难度累积生效：{DIFFICULTY_DESC[rogueDifficulty]}</p>
                        <label className="lobby-modal-seed">
                            种子
                            <input
                                className="input"
                                placeholder="留空则随机"
                                value={rogueSeed}
                                onChange={e => {
                                    setRogueSeed(e.target.value.replace(/[^0-9]/g, ''))
                                    setRogueSeedError('')
                                }}
                                maxLength={10}
                                inputMode="numeric"
                                onKeyDown={e => { if (e.key === 'Enter') enterRoguelike() }}
                            />
                        </label>
                        <p className="lobby-modal-hint">种子会写入本局日志，并显示在爬塔顶栏，方便复现。</p>
                        {rogueSeedError && <p className="lobby-modal-error" role="alert">{rogueSeedError}</p>}
                        <div className="lobby-modal-actions">
                            <button className="btn btn-secondary" onClick={() => setRogueOpen(false)}>取消</button>
                            <button className="btn btn-primary" onClick={enterRoguelike}>进入爬塔</button>
                        </div>
                    </div>
                </div>
            )}

            {tdDialogOpen && (
                <div className="lobby-modal-mask" onClick={() => setTdDialogOpen(false)}>
                    <div className="lobby-modal" onClick={e => e.stopPropagation()}>
                        <h3>塔防模式 · 10 环</h3>
                        <p className="lobby-modal-sub">四层战场（下 / 中 / 上 / 帅旗）：部署武将牵制上行敌人，守住 10 点帅旗耐久。</p>
                        <div className="lobby-modal-difficulty">
                            {[0, 1, 2, 3, 4, 5].map(d => (
                                <button
                                    key={d}
                                    className={`lobby-diff-btn ${tdDifficulty === d ? 'active' : ''}`}
                                    onClick={() => setTdDifficulty(d)}
                                >
                                    <b>{d} · {TD_DIFFICULTY_LABEL[d]}</b>
                                </button>
                            ))}
                        </div>
                        <p className="lobby-modal-hint">难度累积生效：{TD_DIFFICULTY_STACK[tdDifficulty]}</p>
                        <label className="lobby-modal-seed">
                            种子
                            <input
                                className="input"
                                placeholder="留空则随机"
                                value={tdSeedText}
                                onChange={e => setTdSeedText(e.target.value.replace(/[^0-9]/g, ''))}
                                maxLength={10}
                                inputMode="numeric"
                                onKeyDown={e => { if (e.key === 'Enter') startTowerDefense() }}
                            />
                        </label>
                        <div className="lobby-modal-actions">
                            <button className="btn btn-secondary" onClick={() => setTdDialogOpen(false)}>取消</button>
                            <button className="btn btn-primary" onClick={startTowerDefense}>
                                开始第 1 环
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
