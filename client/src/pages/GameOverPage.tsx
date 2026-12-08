import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGameStore } from '../store/gameStore'
import { BattleSideStats, Faction, GameMode, SeatRole, isSpireVariant } from 'sgsoffline-shared'
import { exitLocalMatch, getLocalSeed, getLocalState, isLocalMatchActive, rematchLocalMatch } from '../engine/local-dispatch'
import { ensureBattleStats } from '../engine/combat-stats'
import { getTdSession, isTdBattleActive } from '../modes/TowerDefense/td-session'
import { playResultSfx } from '../audio/sfx'
import { playWinVoice } from '../audio/voice'
import './GameOverPage.css'

/** 统计表格里按数值展示的行（skillUsesByName 这类明细字段不参与） */
type StatRowKey = 'skillUses' | 'assists' | 'selfDraws' | 'damageDealt' | 'damageToEnemy' | 'kills' | 'damageTaken' | 'healing'

const STAT_ROWS: Array<{ key: StatRowKey; label: string; hint?: string }> = [
    { key: 'skillUses', label: '技能发动', hint: '技能实际发动的次数' },
    { key: 'assists', label: '补牌', hint: '交给队友的牌，或让队友从牌堆获得的牌' },
    { key: 'selfDraws', label: '过牌', hint: '自身因技能从牌堆获得的牌（不含摸牌阶段保底2张）' },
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

export default function GameOverPage() {
    const navigate = useNavigate()
    const { myFaction, winnerFaction, mode, hotseat } = useGameStore()
    const [copied, setCopied] = useState(false)
    const seed = getLocalSeed()
    // 刷新结算页后引擎侧已无对局，再战按钮无处可依，只留返回大厅
    const matchAlive = isLocalMatchActive()

    const isWin = winnerFaction != null && winnerFaction === myFaction

    // 结算音只播一次；StrictMode 下 effect 会跑两遍，用 ref 挡住第二次
    const resultSfxPlayed = useRef(false)
    useEffect(() => {
        if (winnerFaction == null || resultSfxPlayed.current) return
        resultSfxPlayed.current = true
        playResultSfx(isWin ? 'win' : 'lose')
        if (!isWin) return
        // 胜利台词：胜方主将优先，其次第一名存活武将（一局只播一句，和 QS 结算一致）
        const winners = (getLocalState()?.generals ?? []).filter((g) => g.faction === winnerFaction)
        const speaker = winners.find((g) => g.seatRole === SeatRole.COMMANDER && g.alive)
            ?? winners.find((g) => g.alive)
            ?? winners[0]
        if (speaker) playWinVoice(speaker.generalId)
    }, [isWin, winnerFaction])

    const statsState = getLocalState()
    // 爬塔战斗结束后也走这张结算页；房间 id 是战斗模式最可靠的标记
    const rogueMode = isSpireVariant(statsState?.variant)
    const stats = statsState ? ensureBattleStats(statsState) : null
    const myStats = stats && myFaction ? (myFaction === Faction.WARM ? stats.warm : stats.cool) : null
    const foeStats = stats && myFaction ? (myFaction === Faction.WARM ? stats.cool : stats.warm) : null
    const mySkills = myStats ? sideSkills(myStats) : []
    const foeSkills = foeStats ? sideSkills(foeStats) : []

    async function copySeed(): Promise<void> {
        if (seed === null) return
        try {
            await navigator.clipboard.writeText(String(seed))
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
        } catch {
            window.prompt('复制本局种子', String(seed))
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
                color: isWin ? 'var(--color-gold-light)' : 'var(--color-red)',
            }}>
                {isWin ? '🎉 胜利！' : '💀 败北'}
            </div>
            {isWin && (
                // 「傲视群雄」是 QS 结算素材里的金字横幅，胜利时才压上来；败北不给
                <div className="gameover-banner" aria-hidden="true">
                    <img src="/image/animate/mobile_effects/mvp/mvp.png" alt="" draggable={false} />
                </div>
            )}
            <div className="gameover-subtitle">
                {rogueMode
                    ? `${winnerFaction === Faction.WARM ? '我方' : '敌方'}获得胜利`
                    : mode === GameMode.DOUDIZHU
                        ? `${winnerFaction === Faction.WARM ? '地主' : '农民'}获得胜利`
                        : mode === GameMode.HUANLE_SHUANG
                            ? `${winnerFaction === Faction.WARM ? '暖色方' : '冷色方'}获得胜利（对方全员阵亡）`
                            : `${winnerFaction === Faction.WARM ? '暖色方' : '冷色方'}获得胜利`}
            </div>
            <div className="gameover-side">
                {rogueMode ? '爬塔战斗' : hotseat ? '本地对战' : `你执${mySideLabel()}`}
            </div>

            {myStats && foeStats && (
                <div className="battle-stats">
                    <div className="battle-stats-title">本局统计</div>
                    <table className="battle-stats-table">
                        <thead>
                            <tr>
                                <th className="stat-label">项目</th>
                                <th className={isWin ? 'mine win' : 'mine'}>{mySideLabel()}</th>
                                <th>{foeSideLabel()}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {STAT_ROWS.map((row) => (
                                <tr key={row.key}>
                                    <td className="stat-label" title={row.hint}>{row.label}</td>
                                    <td className={`stat-value ${isWin ? 'win' : ''}`}>{myStats[row.key]}</td>
                                    <td className="stat-value foe">{foeStats[row.key]}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    {(mySkills.length > 0 || foeSkills.length > 0) && (
                        // 技能明细左右分栏：两列各自的榜并排，高度只取较长的一侧，
                        // 不再是「双方技能合一张表、每行一个技能」那样把表格拉长一倍
                        <div className="battle-skills">
                            <div className="battle-skills-col">
                                <div className="battle-skills-head">{mySideLabel()}</div>
                                {mySkills.length === 0 && <div className="battle-skills-empty">未发动技能</div>}
                                {mySkills.map((skill) => (
                                    <div className="battle-skills-row" key={`mine-${skill.name}`}
                                        title={`${skill.name}发动 ${skill.count} 次`}>
                                        <span className="battle-skills-name">{skill.name}</span>
                                        <span className="battle-skills-count mine">{skill.count}</span>
                                    </div>
                                ))}
                            </div>
                            <div className="battle-skills-col foe">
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
                    <button className="btn btn-secondary" onClick={copySeed}>{copied ? '已复制' : '复制种子'}</button>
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
