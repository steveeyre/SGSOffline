import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGameStore } from '../store/gameStore'
import { BattleSideStats, Faction, GameMode, SeatRole, isSpireVariant } from 'sgsoffline-shared'
import { exitLocalMatch, getLocalSeed, getLocalState, isLocalMatchActive, rematchLocalMatch } from '../engine/local-dispatch'
import { getLastResult } from '../engine/match-result'
import { getGeneralById } from '../engine/generals'
import { GENERAL_IMAGE } from '../data/generalImages'
import { ensureBattleStats } from '../engine/combat-stats'
import { finishGeneralMetrics } from '../engine/general-metrics'
import { getTdSession, isTdBattleActive } from '../modes/TowerDefense/td-session'
import { playResultSfx } from '../audio/sfx'
import { playWinVoice } from '../audio/voice'
import './GameOverPage.css'

/** 统计表格里按数值展示的行（skillUsesByName 这类明细字段不参与） */
type StatRowKey = 'skillUses' | 'assists' | 'selfDraws' | 'damageDealt' | 'damageToEnemy' | 'kills' | 'damageTaken' | 'healing'

const STAT_ROWS: Array<{ key: StatRowKey; label: string; hint?: string }> = [
    { key: 'skillUses', label: '技能发动', hint: '技能实际发动的次数' },
    { key: 'assists', label: '补牌', hint: '交给队友的牌，或让队友从牌堆获得的牌' },
    { key: 'selfDraws', label: '过牌', hint: '因己方武将能力从牌堆过的未知牌（观星挑出的也算）；不含摸牌阶段保底2张，也不含无中生有、五谷、铁索连环重铸这类牌本身的效果' },
    { key: 'damageDealt', label: '总伤害', hint: '对全场造成的伤害总量' },
    { key: 'damageToEnemy', label: '对敌伤害', hint: '对敌方阵营造成的伤害' },
    { key: 'kills', label: '击杀', hint: '直接击杀的敌方角色数' },
    { key: 'damageTaken', label: '承伤', hint: '己方承受的伤害总量' },
    { key: 'healing', label: '回复', hint: '己方实际回复的体力' },
]

/** 单方技能明细：只列真正发动过的，按次数降序 */
function sideSkills(stats: BattleSideStats) {
    return Object.entries(stats.skillUsesByName)
        .filter(([, n]) => n > 0)
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

/* ── 结算 MVP 素材（评审结论：保留）─────────────────────────────
   红绸带 8 帧、徽章 12 帧、卡牌金光 8 帧，以及「傲视群雄」称号单帧。
   逐帧播放用 rAF 直接换 background-image，不触发 React 反复渲染。 */
const MVP_ASSET_BASE = '/image/animate/mobile_effects/mvp'
const mvpFrames = (prefix: string, count: number) =>
    Array.from({ length: count }, (_, i) => `${MVP_ASSET_BASE}/${prefix}${i}.png`)
const MVP_RANK_FRAMES = mvpFrames('rank', 12)
const MVP_RIBBON_FRAMES = mvpFrames('ribbon', 8)
const MVP_LIGHT_FRAMES = mvpFrames('light', 8)
const MVP_TITLE_SRC = `${MVP_ASSET_BASE}/mvp.png`

function MvpSprite({
    frames, fps, loop, className,
}: {
    frames: string[]
    fps: number
    loop?: boolean
    className: string
}) {
    const ref = useRef<HTMLSpanElement>(null)
    useEffect(() => {
        let raf = 0
        let cancelled = false
        let start = 0
        const apply = (idx: number) => {
            if (ref.current) ref.current.style.backgroundImage = `url("${frames[idx]}")`
        }
        // 先让浏览器把每一帧都读进来，逐帧换图时才不会闪白
        frames.forEach((src) => { const img = new Image(); img.src = src })
        const reduced = typeof window !== 'undefined'
            && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        if (reduced) {
            apply(loop ? 0 : frames.length - 1)
            return
        }
        apply(0)
        const step = (now: number) => {
            if (cancelled) return
            if (!start) start = now
            const raw = Math.floor((now - start) / (1000 / fps))
            if (!loop && raw >= frames.length) {
                apply(frames.length - 1)
                return
            }
            apply(loop ? raw % frames.length : raw)
            raf = requestAnimationFrame(step)
        }
        raf = requestAnimationFrame(step)
        return () => {
            cancelled = true
            cancelAnimationFrame(raf)
        }
    }, [frames, fps, loop])
    return <span ref={ref} className={`mvp-sprite ${className}`} aria-hidden="true" />
}

export default function GameOverPage() {
    const navigate = useNavigate()
    const store = useGameStore()
    // 刷新后引擎与 store 都是空的（都是内存态）：胜负、我方阵营、本局统计全部从终局存档兜底。
    // 不兜底时 myFaction / winnerFaction 皆为 null，isWin 恒为 false——赢的一局刷新就显示「败北」。
    const saved = getLastResult()
    const myFaction = store.myFaction ?? saved?.myFaction ?? null
    const winnerFaction = store.winnerFaction ?? saved?.winnerFaction ?? null
    const mode = store.mode ?? saved?.mode
    const hotseat = store.hotseat || saved?.hotseat === true
    const [copied, setCopied] = useState(false)
    const [copyFailed, setCopyFailed] = useState(false)
    const seed = getLocalSeed() ?? saved?.seed ?? null
    // 刷新结算页后引擎侧已无对局，再战按钮无处可依，只留返回大厅
    const matchAlive = isLocalMatchActive()
    const statsState = getLocalState() ?? saved?.state ?? null

    // 本地对战（热座）里两个座位都由同一台机器上的人轮流操作，没有「你」这一侧：
    // 此时不谈胜负归属，标题只报"对局结束"，谁赢交给统计表里的「胜」标记
    const isWin = !hotseat && winnerFaction != null && winnerFaction === myFaction
    // 阵营身份不再用文字声明（"你执农民"），改用统计表里的列色 + 「你」标
    const mySide: 'warm' | 'cool' = myFaction === Faction.COOL ? 'cool' : 'warm'
    const foeSide: 'warm' | 'cool' = mySide === 'warm' ? 'cool' : 'warm'
    const showYou = !hotseat && myFaction != null
    const sideFaction = (side: 'warm' | 'cool') => (side === 'warm' ? Faction.WARM : Faction.COOL)
    const myWon = winnerFaction != null && winnerFaction === sideFaction(mySide)
    const foeWon = winnerFaction != null && winnerFaction === sideFaction(foeSide)

    // 结算音只播一次；StrictMode 下 effect 会跑两遍，用 ref 挡住第二次
    const resultSfxPlayed = useRef(false)
    useEffect(() => {
        if (winnerFaction == null || resultSfxPlayed.current) return
        resultSfxPlayed.current = true
        playResultSfx(isWin ? 'win' : 'lose')
        if (!isWin) return
        // 胜利台词：胜方主将优先，其次第一名存活武将（一局只播一句，和 QS 结算一致）
        const winners = (statsState?.generals ?? []).filter((g) => g.faction === winnerFaction)
        const lordRole = (statsState?.mode ?? mode) === GameMode.FOUR_VS_FOUR
            ? SeatRole.FOUR_LORD
            : (statsState?.mode ?? mode) === GameMode.BLOODY_BATTLE
                ? undefined
                : SeatRole.COMMANDER
        const speaker = winners.find((g) => g.seatRole === lordRole && g.alive)
            ?? winners.find((g) => g.alive)
            ?? winners[0]
        if (speaker) playWinVoice(speaker.generalId)
    }, [isWin, winnerFaction])

    // 爬塔战斗结束后也走这张结算页；房间 id 是战斗模式最可靠的标记
    const rogueMode = isSpireVariant(statsState?.variant)
    const stats = statsState ? ensureBattleStats(statsState) : null
    const myStats = stats && myFaction ? (myFaction === Faction.WARM ? stats.warm : stats.cool) : null
    const foeStats = stats && myFaction ? (myFaction === Faction.WARM ? stats.cool : stats.warm) : null
    const mySkills = myStats ? sideSkills(myStats) : []
    const foeSkills = foeStats ? sideSkills(foeStats) : []

    // 本局高光武将：按座位个人数据评分取最高者（斗地主两名农民各有独立战绩，不能按存活顺序取第一个）
    const bySeat = stats?.bySeat
    const scoreSeat = (s: { kills: number; damageToEnemy: number; healing: number; assists: number; selfDraws: number; skillUses: number }) =>
        5 + s.kills * 1.5 + s.damageToEnemy * 0.25 + s.healing * 0.2 + (s.assists + s.selfDraws) * 0.1 + s.skillUses * 0.05
    const mvpGeneral = (() => {
        if (!statsState || !myFaction || hotseat) return null
        const lordRole = statsState.mode === GameMode.FOUR_VS_FOUR
            ? SeatRole.FOUR_LORD
            : statsState.mode === GameMode.BLOODY_BATTLE
                ? undefined
                : SeatRole.COMMANDER
        const mine = statsState.generals
            .map((g, seat) => ({ g, seat }))
            .filter(({ g }) => g.faction === myFaction)
        if (mine.length === 0) return null
        if (bySeat) {
            return [...mine].sort((a, b) => {
                const sa = bySeat[a.seat] ? scoreSeat(bySeat[a.seat]) : 0
                const sb = bySeat[b.seat] ? scoreSeat(bySeat[b.seat]) : 0
                if (sb !== sa) return sb - sa
                const lord = (x: typeof a) => x.g.seatRole === lordRole ? 1 : 0
                if (lord(b) !== lord(a)) return lord(b) - lord(a)
                return Number(b.g.alive) - Number(a.g.alive) || a.seat - b.seat
            })[0].g
        }
        return mine.find(({ g }) => g.seatRole === lordRole && g.alive)?.g
            ?? mine.find(({ g }) => g.alive)?.g
            ?? mine[0]?.g
            ?? null
    })()
    const mvpDef = mvpGeneral ? getGeneralById(mvpGeneral.generalId) : undefined
    const mvpSeat = statsState && mvpGeneral ? statsState.generals.indexOf(mvpGeneral) : -1
    const mvpPersonal = statsState && mvpSeat >= 0 && bySeat
        ? bySeat[mvpSeat]
        : (mvpSeat >= 0 && statsState ? (() => {
            const m = finishGeneralMetrics(statsState).find((x) => x.seat === mvpSeat)
            return m ? {
                seat: m.seat,
                kills: m.kills,
                damageToEnemy: m.damageToEnemyIn + m.damageToEnemyOut,
                healing: m.healingSelfIn + m.healingSelfOut + m.healingAllyIn + m.healingAllyOut,
                assists: m.assistIn + m.assistOut,
                selfDraws: m.selfDrawIn + m.selfDrawOut,
                skillUses: m.skillUses,
            } : undefined
        })() : undefined)
    const mvpStats = mvpPersonal ?? myStats
    const mvpScore = mvpStats ? scoreSeat(mvpStats) : 0
    const mvpChips = mvpStats
        ? [
            { label: '击杀', value: mvpStats.kills },
            { label: '对敌伤害', value: mvpStats.damageToEnemy },
            { label: '回复', value: mvpStats.healing },
            { label: '补牌', value: mvpStats.assists },
            { label: '技能发动机', value: mvpStats.skillUses },
        ]
        : []

    async function copySeed(): Promise<void> {
        if (seed === null) return
        try {
            await navigator.clipboard.writeText(String(seed))
            setCopied(true)
            setCopyFailed(false)
            setTimeout(() => setCopied(false), 1500)
        } catch {
            // 剪贴板不可用时不再弹 window.prompt：种子本来就印在按钮左侧，提示手动选中即可
            setCopyFailed(true)
            setTimeout(() => setCopyFailed(false), 3000)
        }
    }

    function startRematch(opts: { seed?: number; swapSide?: boolean } = {}): void {
        rematchLocalMatch(opts)
        navigate('/pick')
    }

    // 塔防的单层战斗同样走 roguelike 房间，但结算后要回塔防页而不是爬塔页
    const towerDefenseMode = rogueMode && (isTdBattleActive() || Boolean(getTdSession()?.field))

    function continueRogue(): void {
        exitLocalMatch()
        navigate(towerDefenseMode ? '/tower-defense' : '/roguelike', { replace: true })
    }

    function mySideLabel(): string {
        if (rogueMode) return '我方'
        if (mode === GameMode.DOUDIZHU) return myFaction === Faction.WARM ? '地主' : '农民'
        return myFaction === Faction.COOL ? '冷色方' : '暖色方'
    }

    function foeSideLabel(): string {
        if (rogueMode) return '敌方'
        if (mode === GameMode.DOUDIZHU) return myFaction === Faction.WARM ? '农民' : '地主'
        return myFaction === Faction.WARM ? '冷色方' : '暖色方'
    }

    return (
        <div className="gameover-page">
            <div className="page-title gameover-title" style={{
                color: hotseat
                    ? 'var(--color-gold-light)'
                    : isWin ? 'var(--color-gold-light)' : 'var(--color-red)',
            }}>
                {hotseat ? '对局结束' : isWin ? '胜利' : '败北'}
            </div>

            {mvpGeneral && mvpDef && myStats && (
                <div className={`gameover-mvp ${myWon ? 'win' : 'lose'}`}>
                    {/* 评审保留素材：红绸带托住「傲视群雄」书法称号 */}
                    <div className="mvp-award">
                        <MvpSprite frames={MVP_RIBBON_FRAMES} fps={12} loop className="mvp-award-ribbon" />
                        <img className="mvp-award-title" src={MVP_TITLE_SRC} alt="傲视群雄"
                            draggable={false} decoding="async" />
                    </div>
                    <div className="mvp-body">
                        <div className="mvp-portrait-wrap">
                            {/* 评审保留素材：卡牌金光围住原画，徽章在右上角展开后常驻 */}
                            <MvpSprite frames={MVP_LIGHT_FRAMES} fps={10} loop className="mvp-portrait-light" />
                            <div className="mvp-portrait">
                                {GENERAL_IMAGE[mvpGeneral.generalId]
                                    ? <img
                                        src={GENERAL_IMAGE[mvpGeneral.generalId]}
                                        alt={mvpDef.name}
                                        className="mvp-portrait-img"
                                        loading="lazy"
                                        decoding="async"
                                        onError={(e) => { e.currentTarget.style.display = 'none' }}
                                    />
                                    : <span className="mvp-portrait-fallback">{mvpDef.name[0]}</span>}
                                <span className="mvp-portrait-tag">{myWon ? '本局高光' : '本方核心'}</span>
                            </div>
                            <MvpSprite frames={MVP_RANK_FRAMES} fps={24} className="mvp-rank-badge" />
                        </div>
                        <div className="mvp-info">
                            <div className="mvp-eyebrow">{mySideLabel()} · 本局高光武将</div>
                            <div className="mvp-name-row">
                                <span className="mvp-name">{mvpDef.name}</span>
                                <span className="mvp-score" title="综合评分 = 5 + 击杀×1.5 + 对敌伤害×0.25 + 回复×0.2 + 补牌/过牌×0.1 + 技能发动×0.05">
                                    综合评分 <b>{mvpScore.toFixed(1)}</b>
                                </span>
                            </div>
                            <div className="mvp-chips">
                                {mvpChips.map((chip) => (
                                    <span key={chip.label} className="mvp-chip">
                                        <i>{chip.label}</i>
                                        <b>{chip.value}</b>
                                    </span>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {myStats && foeStats && (
                <div className="battle-stats">
                    <div className="battle-stats-title">本局统计</div>
                    <table className="battle-stats-table">
                        <thead>
                            <tr>
                                <th className="stat-label">项目</th>
                                {/* 阵营身份就写在表头：本侧用阵营色 + 「你」标 + 整列淡色底，对方只留一个压暗的同款色标。
                                    这样"我是哪一边""对面是哪一边"从第一眼就有答案，不需要另起一行写字说明。 */}
                                <th className={`side-head side-${mySide}${showYou ? ' col-mine' : ''}`}>
                                    <span className="side-name">{mySideLabel()}</span>
                                    {showYou && <span className="side-tag side-tag-you">你</span>}
                                    {hotseat && myWon && <span className="side-tag side-tag-win">胜</span>}
                                </th>
                                <th className={`side-head side-${foeSide}`}>
                                    <span className="side-name">{foeSideLabel()}</span>
                                    {hotseat && foeWon && <span className="side-tag side-tag-win">胜</span>}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {STAT_ROWS.map((row) => (
                                <tr key={row.key}>
                                    <td className="stat-label" title={row.hint}>{row.label}</td>
                                    <td className={`stat-value side-${mySide}${showYou ? ' col-mine' : ''}`}>{myStats[row.key]}</td>
                                    <td className={`stat-value foe side-${foeSide}`}>{foeStats[row.key]}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    {(mySkills.length > 0 || foeSkills.length > 0) && (
                        // 技能明细左右分栏：两列各自的榜并排，高度只取较长的一侧，
                        // 不再是「双方技能合一张表、每行一个技能」那样把表格拉长一倍
                        <div className="battle-skills">
                            <div className={`battle-skills-col side-${mySide}${showYou ? ' col-mine' : ''}`}>
                                <div className="battle-skills-head">
                                    <span className="side-name">{mySideLabel()}</span>
                                    {showYou && <span className="side-tag side-tag-you">你</span>}
                                </div>
                                {mySkills.length === 0 && <div className="battle-skills-empty">未发动技能</div>}
                                {mySkills.map((skill) => (
                                    <div className="battle-skills-row" key={`mine-${skill.name}`}
                                        title={`${skill.name}发动 ${skill.count} 次`}>
                                        <span className="battle-skills-name">{skill.name}</span>
                                        <span className="battle-skills-count mine">{skill.count}</span>
                                    </div>
                                ))}
                            </div>
                            <div className={`battle-skills-col foe side-${foeSide}`}>
                                <div className="battle-skills-head">{foeSideLabel()}</div>
                                {foeSkills.length === 0 && <div className="battle-skills-empty">未发动技能</div>}
                                {foeSkills.map((skill) => (
                                    <div className="battle-skills-row" key={`foe-${skill.name}`}
                                        title={`${skill.name}发动 ${skill.count} 次`}>
                                        <span className="battle-skills-name">{skill.name}</span>
                                        <span className="battle-skills-count">{skill.count}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {!rogueMode && seed !== null && (
                <div className="gameover-seed">
                    <span>本局种子：{seed}</span>
                    <button className="btn btn-secondary" onClick={copySeed}>{copied ? '已复制' : copyFailed ? '请手动复制左侧种子' : '复制种子'}</button>
                </div>
            )}
            <div className="gameover-actions">
                {rogueMode ? (
                    <button className="btn btn-primary" onClick={continueRogue}>继续</button>
                ) : (
                    <>
                        {matchAlive && (
                            <button className="btn btn-primary" onClick={() => startRematch()}>再战一局</button>
                        )}
                        {matchAlive && !hotseat && (
                            // 换边沿用本局种子：同一副牌序、只交换冷暖方，胜负差别才归因到座位
                            <button className="btn btn-secondary"
                                title={seed !== null ? `换边并沿用种子 ${seed}` : '换边再战'}
                                onClick={() => startRematch({ swapSide: true, seed: seed ?? undefined })}>换边再战</button>
                        )}
                        {matchAlive && seed !== null && (
                            <button className="btn btn-secondary" title="用本局种子重开，过程与结果与本局完全相同"
                                onClick={() => startRematch({ seed })}>同种子复现</button>
                        )}
                        <button className="btn btn-secondary" onClick={() => {
                            if (isLocalMatchActive()) exitLocalMatch()
                            navigate('/')
                        }}>
                            返回大厅
                        </button>
                    </>
                )}
            </div>
        </div>
    )
}
