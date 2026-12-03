import { Fragment, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGameStore } from '../store/gameStore'
import { BattleSideStats, Faction, GameMode } from 'sgsoffline-shared'
import { exitLocalMatch, getLocalSeed, getLocalState, isLocalMatchActive, rematchLocalMatch } from '../engine/local-dispatch'
import { ensureBattleStats } from '../engine/combat-stats'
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

/** 「技能发动」明细：合并双方发动过的技能，按总次数排序 */
function skillBreakdown(my: BattleSideStats, foe: BattleSideStats) {
    const names = new Set([...Object.keys(my.skillUsesByName), ...Object.keys(foe.skillUsesByName)])
    return [...names]
        .map((name) => ({
            name,
            mine: my.skillUsesByName[name] ?? 0,
            foe: foe.skillUsesByName[name] ?? 0,
        }))
        .sort((a, b) => (b.mine + b.foe) - (a.mine + a.foe) || a.name.localeCompare(b.name))
}

export default function GameOverPage() {
    const navigate = useNavigate()
    const { myFaction, winnerFaction, mode, hotseat } = useGameStore()
    const [copied, setCopied] = useState(false)
    const seed = getLocalSeed()
    // 刷新结算页后引擎侧已无对局，再战按钮无处可依，只留返回大厅
    const matchAlive = isLocalMatchActive()

    const isWin = winnerFaction != null && winnerFaction === myFaction

    const statsState = getLocalState()
    const stats = statsState ? ensureBattleStats(statsState) : null
    const myStats = stats && myFaction ? (myFaction === Faction.WARM ? stats.warm : stats.cool) : null
    const foeStats = stats && myFaction ? (myFaction === Faction.WARM ? stats.cool : stats.warm) : null
    const skills = myStats && foeStats ? skillBreakdown(myStats, foeStats) : []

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

    function mySideLabel(): string {
        if (mode === GameMode.DOUDIZHU) return myFaction === Faction.WARM ? '地主' : '农民'
        return myFaction === Faction.COOL ? '冷色方' : '暖色方'
    }

    function foeSideLabel(): string {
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
            <div className="gameover-subtitle">
                {mode === GameMode.DOUDIZHU
                    ? `${winnerFaction === Faction.WARM ? '地主' : '农民'}获得胜利`
                    : mode === GameMode.HUANLE_SHUANG
                        ? `${winnerFaction === Faction.WARM ? '暖色方' : '冷色方'}获得胜利（对方全员阵亡）`
                        : `${winnerFaction === Faction.WARM ? '暖色方' : '冷色方'}获得胜利`}
            </div>
            <div className="gameover-side">
                {hotseat ? '本地对战' : `你执${mySideLabel()}`}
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
                                <Fragment key={row.key}>
                                    <tr>
                                        <td className="stat-label" title={row.hint}>{row.label}</td>
                                        <td className={`stat-value ${isWin ? 'win' : ''}`}>{myStats[row.key]}</td>
                                        <td className="stat-value foe">{foeStats[row.key]}</td>
                                    </tr>
                                    {row.key === 'skillUses' && skills.map((skill) => (
                                        <tr key={`skill-${skill.name}`} className="stat-skill-row">
                                            <td className="stat-label" title={`${skill.name}发动次数`}>{skill.name}</td>
                                            <td className="stat-value">{skill.mine}</td>
                                            <td className="stat-value foe">{skill.foe}</td>
                                        </tr>
                                    ))}
                                </Fragment>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {seed !== null && (
                <div className="gameover-seed">
                    <span>本局种子：{seed}</span>
                    <button className="btn btn-secondary" onClick={copySeed}>{copied ? '已复制' : '复制种子'}</button>
                </div>
            )}
            <div className="gameover-actions">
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
            </div>
        </div>
    )
}
