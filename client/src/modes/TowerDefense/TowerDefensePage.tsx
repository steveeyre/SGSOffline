/**
 * 塔防页面：难度 / 种子 → 10 环地图 → 四层部署板 → 单层战斗（交给 GamePage）→ 下一轮 / 下一环。
 *
 * 规则不在本文件：战场推进在 td-battle，单局推进在 td-run，卡池与术法在 td-pool / td-spells。
 * 本页只负责把状态摆出来、把玩家操作转成上面三层的调用。
 */
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { startLocalRoguelikeBattle } from '../../engine/local-dispatch'
import { getGeneralById } from '../../engine/generals'
import {
    applyFloorResult,
    cOf,
    deployGeneral,
    endDeployPhase,
    finishOpeningDeploy,
    deployPhase,
    endRound,
    raidPhase,
    sOf,
    type TdFieldState,
} from './td-battle'
import {
    advanceStation,
    beginChest,
    branchStations,
    chooseBranch,
    chooseChest,
    currentBattleKind,
    currentStation,
    draftCandidates,
    draftFinished,
    pickDraftGeneral,
    ringReadyForBattle,
    takeEventGold,
    takeEventReward,
    useCamp,
    type TdRun,
} from './td-run'
import {
    buyShopGood,
    leaveShop,
    openShop,
    shopKeyOf,
    shopOptions,
    shopSlotSold,
    type TdShopBuyRequest,
    type TdShopGood,
} from './td-shop'
import {
    clearTdSession,
    closeRingBattle,
    floorsToFight,
    getTdSession,
    loadTdSession,
    markTdBattleActive,
    openRingBattle,
    recordFloorBattle,
    saveTdSession,
    startTdSession,
    type TdSession,
} from './td-session'
import { beginTdLayerBattle } from './td-layer-runner'
import { playResultSfx, playSfx } from '../../audio/sfx'
import { castSpell } from './td-spells'
import { assignTactic, attachEquipment, attachSkill, playExtraHand } from './td-pool'
import { EVENT_CATEGORY_LABEL } from './td-map'
import type { TdShopItem } from './td-map'
import { equipmentLabel } from './td-cards'
import { TACTICS } from '../Roguelike/roguelike-run'
import { TD_DEPLOY_FLOORS, TD_FLOOR_LABEL, type TdCard, type TdFloor } from './td-types'
import { GENERAL_IMAGE } from '../../data/generalImages'
import { GOLD_BY_BATTLE, TD_DIFFICULTY_LABEL, TD_DIFFICULTY_STACK } from './td-tables'
import './TowerDefensePage.css'

const BATTLE_KIND_LABEL = { normal: '普通', elite: '精英', boss: '首领' } as const

/** 四种补给站点的插画（public/td，低饱和厚涂小图，用于站点头部） */
const STATION_ART: Record<string, string> = {
    event: '/td/td-event-sm.png',
    camp: '/td/td-camp-sm.png',
    chest: '/td/td-chest-sm.png',
    shop: '/td/td-shop-sm.png',
}

/** 同一批站点的线性小图标（分支预览用 24px，厚涂图缩到这么小会糊） */
const STATION_ICON: Record<string, string> = {
    event: '/td/icons/campfire.svg',
    camp: '/td/icons/camp.svg',
    chest: '/td/icons/chest.svg',
    shop: '/td/icons/shop.svg',
}

/** 站点一句话说明：地图页每站只有标题会显得空，补一行"这里能得到什么" */
const STATION_DESC: Record<string, string> = {
    event: '补给事件：领取金币，或领取本次公开的构筑资源（术法 / 装备 / 战法 / 额外手牌）',
    camp: '整备营帐：回复帅旗耐久，或招募一名武将',
    chest: '开箱三选一，取一张技能卡进卡池',
    shop: '军市：买卡、删卡、升级或加费',
}

/** 卡种标签：非武将卡没有立绘，靠"类别 + 效果"把卡面填满 */
const CARD_KIND_LABEL: Record<string, string> = {
    general: '武将',
    spell: '术法',
    tactic: '战法',
    skill: '技能',
    equipment: '装备',
    extraHand: '顺手',
}

/**
 * 界面图标：game-icons.net（CC BY 3.0，作者 Lorc / Delapouite / Skoll），
 * 下载后用脚本统一染成金色 #e6c483 存进 public/td/icons。
 * 这里只做"计量与功能"图标；场景插画仍用 public/td 的厚涂图。
 */
const TD_ICON = {
    ring: '/td/icons/keep.svg',
    difficulty: '/td/icons/target.svg',
    round: '/td/icons/campfire.svg',
    phase: '/td/icons/swords.svg',
    gold: '/td/icons/coin.svg',
    pool: '/td/icons/scroll.svg',
    win: '/td/icons/trophy.svg',
    lost: '/td/icons/ruin.svg',
} as const

/** 四层战场各自的地形图标 */
const FLOOR_ICON: Record<TdFloor, string> = {
    upper: '/td/icons/hillfort.svg',
    middle: '/td/icons/rampart.svg',
    lower: '/td/icons/gate.svg',
    flag: '/td/icons/keep.svg',
}

/** 战场从上往下的显示顺序：帅旗是最终防线，画在最上方，敌军自下往上推 */
const FLOOR_VIEW_ORDER: readonly TdFloor[] = ['flag', 'upper', 'middle', 'lower']

const FLAG_ART = '/td/td-flag-sm.png'

/** 单位 / 卡面的武将立绘；没有素材时退回首字 */
function Portrait({ id, name, className }: { id: string; name: string; className: string }) {
    const src = GENERAL_IMAGE[id]
    return src
        ? <img className={className} src={src} alt={name} />
        : <span className={`${className} td-portrait-fallback`}>{name.slice(0, 1)}</span>
}

/** 难度逐级追加的修正（累积生效，与 td-tables.tdDifficultyModifiers 同源） */
const DIFFICULTY_LABEL = TD_DIFFICULTY_LABEL
const DIFFICULTY_STACK = TD_DIFFICULTY_STACK

export default function TowerDefensePage() {
    const navigate = useNavigate()
    const [, setTick] = useState(0)
    const refresh = () => setTick(t => t + 1)

    const [seedText, setSeedText] = useState(() => String(Date.now() % 1_000_000))
    const [difficulty, setDifficulty] = useState(0)

    useEffect(() => {
        loadTdSession()
        markTdBattleActive(false)
        refresh()
    }, [])

    const session = getTdSession()
    const run = session?.run
    const field = session?.field ?? null

    const begin = () => {
        const seed = Number(seedText) || 0
        startTdSession(seed, difficulty)
        playSfx('click')
        refresh()
    }

    /** 开打某一层：建局交给 GamePage，打完回写后再决定下一层还是收轮 */
    const startFloorBattle = (floor: TdFloor) => {
        if (!session?.field) return
        const state = session.field
        state.phase = 'battle'
        saveTdSession()
        const allies = state.units.filter(u => !u.enemy && u.floor === floor && u.hp > 0)
        const enemies = state.units.filter(u => u.enemy && u.floor === floor && u.hp > 0)
        if (allies.length === 0 || enemies.length === 0) return

        // 战前快照：战斗记录要写"进去时几打几、几星"，回来时战场已经变了
        const snapshot = {
            ring: state.ring,
            round: state.round,
            floor,
            floorLabel: TD_FLOOR_LABEL[floor],
            allies: allies.length,
            stars: enemies.reduce((sum, u) => sum + u.star, 0),
            flagHp: state.flagHp,
        }

        const handoff = beginTdLayerBattle({
            deck: state.publicDeck,
            allies,
            enemies,
            seed: state.seed + state.round * 100 + TD_DEPLOY_FLOORS.indexOf(floor),
            label: `${state.ring} 环 · 第 ${state.round} 轮 · ${TD_FLOOR_LABEL[floor]}`,
            difficulty: run?.difficulty ?? state.difficulty,
            kind: run ? currentBattleKind(run) : 'normal',
            tactics: state.tactics[floor] ?? [],
        })

        startLocalRoguelikeBattle(handoff.session, result => {
            if (!session.field) return
            const out = handoff.settle(result)
            session.field.publicDeck = out.deck
            applyFloorResult(session.field, floor, out)
            recordFloorBattle(session, {
                ...snapshot,
                cleared: session.field.units.every(u => !(u.enemy && u.floor === floor && u.hp > 0)),
                flagHp: session.field.flagHp,
            })
            playSfx(snapshot.flagHp > session.field.flagHp ? 'damage' : 'heal')
            if (session.field.phase === 'failed' || session.field.flagHp <= 0) {
                session.pendingFloors = []
                closeRingBattle(session)
                playResultSfx('lose')
                refresh()
                return
            }
            saveTdSession()
            continueBattlePhase(session.pendingFloors.filter(f => f !== floor))
        })
        markTdBattleActive(true)
        navigate('/game')
    }

    /** 战斗阶段推进：还有层就接着打，全部打完就收轮 */
    const continueBattlePhase = (remaining: TdFloor[]) => {
        if (!session?.field) return
        if (session.field.phase === 'failed' || session.field.flagHp <= 0) {
            session.pendingFloors = []
            closeRingBattle(session)
            playResultSfx('lose')
            refresh()
            return
        }
        session.pendingFloors = remaining
        saveTdSession()
        if (remaining.length > 0) {
            startFloorBattle(remaining[0])
            return
        }
        finishRound()
    }

    const finishRound = () => {
        if (!session?.field) return
        const state = session.field
        const flagBefore = state.flagHp
        endRound(state)
        if (state.phase === 'cleared' || state.phase === 'failed') {
            const lost = state.phase === 'failed' || state.flagHp <= 0
            closeRingBattle(session)
            playResultSfx(lost ? 'lose' : 'win')
            refresh()
            return
        }
        // 下一轮：敌袭 → 部署（玩家操作）
        raidPhase(state)
        if ((state.phase as string) === 'failed' || state.flagHp <= 0) {
            closeRingBattle(session)
            playResultSfx('lose')
            refresh()
            return
        }
        deployPhase(state)
        playSfx(flagBefore > state.flagHp ? 'damage' : 'tick')
        saveTdSession()
        refresh()
    }

    /** 结束开场部署：第 1 轮敌袭 → 第 1 轮正常部署（玩家操作）；开场手牌已在部署阶段打出 */
    const finishOpeningPhase = () => {
        if (!session?.field) return
        const state = session.field
        if (!state.opening) return
        const flagBefore = state.flagHp
        finishOpeningDeploy(state)
        raidPhase(state)
        if ((state.phase as string) === 'failed' || state.flagHp <= 0) {
            closeRingBattle(session)
            playResultSfx('lose')
            refresh()
            return
        }
        deployPhase(state)
        playSfx(flagBefore > state.flagHp ? 'damage' : 'tick')
        saveTdSession()
        refresh()
    }

    const beginRoundBattle = () => {
        if (!session?.field || session.field.opening) return
        endDeployPhase(session.field)
        const floors = floorsToFight(session.field)
        session.pendingFloors = floors
        saveTdSession()
        if (floors.length === 0) {
            finishRound()
            refresh()
            return
        }
        startFloorBattle(floors[0])
    }

    const enterRing = () => {
        if (!session) return
        openRingBattle(session)
        playSfx('tick')
        saveTdSession()
        refresh()
    }

    // ── 开局 ────────────────────────────────────────────
    if (!run) {
        return (
            <div className="td-page td-setup">
                <img src={FLAG_ART} alt="" className="td-setup-flag" />
                <h1>塔防模式</h1>
                <p className="td-hint">10 环，每环两层分支；四层战场自上而下为帅旗 / 上 / 中 / 下。敌方星级之和压过我方牵制值时，敌军向上推开一层，推到帅旗就扣耐久。</p>
                <label>
                    种子
                    <input value={seedText} onChange={e => setSeedText(e.target.value)} />
                </label>
                <label>
                    难度
                    <select value={difficulty} onChange={e => setDifficulty(Number(e.target.value))}>
                        {[0, 1, 2, 3, 4, 5].map(d => <option key={d} value={d}>{d} · {DIFFICULTY_LABEL[d]}</option>)}
                    </select>
                </label>
                <p className="td-hint td-difficulty-hint">难度累积生效：{DIFFICULTY_STACK[difficulty]}</p>
                <button className="td-primary" onClick={begin}>开始</button>
                <button onClick={() => navigate('/')}>返回大厅</button>
            </div>
        )
    }

    const battleKind = currentBattleKind(run)

    // ── 开局三选一 ──────────────────────────────────────
    if (!draftFinished(run)) {
        const picked = run.draft?.picks.length ?? 0
        return (
            <div className="td-page td-setup">
                <h1>随机 3 主将选 1（第 {picked + 1}/3 次）</h1>
                <p className="td-hint">第一次选出的武将为主将：体力上限 +1、费用 0、每轮战斗开始必定在手牌。</p>
                <section className="td-branches">
                    {draftCandidates(run).map(id => (
                        <button
                            key={id}
                            className="td-branch"
                            onClick={() => {
                                pickDraftGeneral(run, id)
                                playSfx('draw')
                                saveTdSession()
                                refresh()
                            }}
                        >
                            <Portrait id={id} name={generalName(id)} className="td-branch-portrait" />
                            <b>{generalName(id)}</b>
                            <span>1★</span>
                        </button>
                    ))}
                </section>
            </div>
        )
    }

    // ── 战场 ────────────────────────────────────────────
    if (field) {
        const unitsOf = (floor: TdFloor, enemy: boolean) =>
            field.units.filter(u => u.floor === floor && u.enemy === enemy && u.hp > 0)

        return (
            <div className="td-page">
                <header className="td-topbar">
                    <span>
                        <img src={TD_ICON.ring} alt="" className="td-ico" />
                        第 <b>{run.ring}</b> 环 · <b>{BATTLE_KIND_LABEL[battleKind]}</b>
                    </span>
                    <span>
                        <img src={TD_ICON.difficulty} alt="" className="td-ico" />
                        难度 <b>{run.difficulty}</b>
                    </span>
                    <span>
                        <img src={TD_ICON.round} alt="" className="td-ico" />
                        第 <b>{field.round}</b> 轮
                    </span>
                    <span>
                        <img src={TD_ICON.phase} alt="" className="td-ico" />
                        阶段 <b>{field.opening ? '开场部署' : phaseLabel(field.phase)}</b>
                    </span>
                    <span className="td-flag-hp">
                        <img src={FLAG_ART} alt="" className="td-flag-mini" />
                        帅旗 <b>{field.flagHp}/10</b>
                    </span>
                    <span>费用 <b>{field.fee}</b></span>
                    <span className="td-stat-gold">
                        <img src={TD_ICON.gold} alt="" className="td-ico" />
                        金币 <b>{run.gold}</b>
                    </span>
                </header>

                <section className="td-floors">
                    {FLOOR_VIEW_ORDER.map(floor => (
                        <div className={`td-floor td-floor-${floor}`} key={floor}>
                            <div className="td-floor-head">
                                <b>
                                    <img src={FLOOR_ICON[floor]} alt="" className="td-floor-icon" />
                                    {TD_FLOOR_LABEL[floor]}
                                </b>
                                <span className="td-floor-metric" title="敌方星级之和 / 我方牵制值之和；牵制高于敌方星级即压制本层">
                                    敌 <b>★{sOf(field, floor)}</b> · 牵制 <b>{cOf(field, floor)}</b>
                                </span>
                            </div>
                            <div className="td-units">
                                {unitsOf(floor, false).length + unitsOf(floor, true).length === 0 && (
                                    <span className="td-floor-empty">
                                        {floor === 'flag' ? '帅旗所在：敌兵突入即扣耐久' : '空层，可部署武将阻拦'}
                                    </span>
                                )}
                                {unitsOf(floor, false).map(u => (
                                    <span className="td-unit ally" key={u.uid}>
                                        <Portrait id={u.generalId} name={u.name} className="td-unit-portrait" />
                                        <span className="td-unit-text">
                                            {u.name} {'★'.repeat(u.star)} {u.hp}/{u.maxHp} · 牵制 {u.contention}
                                            {(u.skillIds.length + u.tacticKeys.length + (u.equips?.length ?? 0)) > 0 && (
                                                <small className="td-unit-extra">
                                                    技能 {u.skillIds.length} · 战法 {u.tacticKeys.length} · 装备 {u.equips?.length ?? 0}
                                                </small>
                                            )}
                                        </span>
                                    </span>
                                ))}
                                {unitsOf(floor, true).map(u => (
                                    <span className="td-unit enemy" key={u.uid}>
                                        <Portrait id={u.generalId} name={u.name} className="td-unit-portrait" />
                                        <span className="td-unit-text">
                                            {u.name} {'★'.repeat(u.star)} {u.hp}/{u.maxHp}
                                            {(u.tacticKeys.length > 0 || u.equipName) && (
                                                <small className="td-unit-extra">
                                                    {[
                                                        ...u.tacticKeys.map(k => TACTICS.find(t => t.key === k)?.label ?? k),
                                                        ...(u.equipName ? [equipmentLabel(u.equipName)] : []),
                                                    ].join(' · ')}
                                                </small>
                                            )}
                                        </span>
                                    </span>
                                ))}
                            </div>
                        </div>
                    ))}
                </section>

                <section className="td-hand">
                    {field.hand.map(card => (
                        <div className={`td-card td-card-${card.kind}`} key={card.id}>
                            <span className="td-cost" title={`费用 ${card.cost}`}>{card.cost}</span>
                            <span className="td-card-kind">{CARD_KIND_LABEL[card.kind] ?? card.kind}</span>
                            {card.kind === 'general' && (
                                <Portrait id={card.generalId} name={card.name} className="td-card-portrait" />
                            )}
                            <b>{card.name}</b>
                            {'text' in card && card.text ? (
                                <small className="td-card-text">{card.text}</small>
                            ) : null}
                            {card.kind === 'general' ? (
                                <div className="td-card-actions">
                                    {TD_DEPLOY_FLOORS.map(floor => (
                                        <button
                                            key={floor}
                                            onClick={() => {
                                                const res = deployGeneral(field, card.id, floor)
                                                if (!res.ok && res.error) field.log.push(`${card.name}：${res.error}`)
                                                playSfx(res.ok ? 'play' : 'click')
                                                saveTdSession()
                                                refresh()
                                            }}
                                        >
                                            {TD_FLOOR_LABEL[floor]}
                                        </button>
                                    ))}
                                </div>
                            ) : (
                                <div className="td-card-actions">
                                    {cardTargetButtons(field, card, () => { saveTdSession(); refresh() })}
                                </div>
                            )}
                        </div>
                    ))}
                    {field.hand.length === 0 && <span className="td-hint">本轮手牌已打完</span>}
                </section>

                {field.phase === 'deploy' && (
                    <button className="td-primary" onClick={() => { field.opening ? finishOpeningPhase() : beginRoundBattle(); refresh() }}>
                        {field.opening ? '结束开场部署' : '结束部署并开打'}
                    </button>
                )}
                {field.phase === 'battle' && (
                    <button className="td-primary" onClick={() => { continueBattlePhase(session!.pendingFloors); refresh() }}>
                        继续战斗
                    </button>
                )}

                <div className="td-log">
                    {field.log.slice(-8).map((line, i) => <span key={i}>{line}</span>)}
                </div>
                {field.log.length > 8 && (
                    <details className="td-log-more">
                        <summary>完整日志（共 {field.log.length} 条）</summary>
                        <div className="td-log td-log-full">
                            {field.log.map((line, i) => <span key={i}>{line}</span>)}
                        </div>
                    </details>
                )}
                <BattleRecords session={session!} />
            </div>
        )
    }

    // ── 地图 ────────────────────────────────────────────
    const stations = branchStations(run)
    return (
        <div className="td-page">
            <header className="td-topbar">
                <span>
                    <img src={TD_ICON.ring} alt="" className="td-ico" />
                    第 <b>{run.ring}</b> 环 · <b>{BATTLE_KIND_LABEL[battleKind]}</b>
                </span>
                <span className="td-flag-hp">
                    <img src={FLAG_ART} alt="" className="td-flag-mini" />
                    帅旗 <b>{run.flagHp}/10</b>
                </span>
                <span className="td-stat-gold">
                    <img src={TD_ICON.gold} alt="" className="td-ico" />
                    金币 <b>{run.gold}</b>
                </span>
                <span>
                    <img src={TD_ICON.pool} alt="" className="td-ico" />
                    卡池 <b>{run.pool.length}</b> 张
                </span>
            </header>

            {/* 10 环进度：把"走到哪一环"画出来，否则地图页只有两个分支卡片、下面是空的 */}
            <section className="td-progress" aria-label="环进度">
                {Array.from({ length: 10 }, (_, i) => i + 1).map(n => {
                    const state = n < run.ring
                        ? 'done'
                        : n > run.ring
                            ? 'todo'
                            : run.over
                                ? (run.won ? 'done' : 'lost')
                                : 'now'
                    return (
                        <span key={n} className={`td-ring ${state}`} title={`第 ${n} 环`}>
                            <b>{n}</b>
                        </span>
                    )
                })}
            </section>

            <div className="td-map-body">
            <div className="td-map-main">
            {run.branch === null ? (
                <section className="td-branches">
                    {([0, 1] as const).map(i => (
                        <button
                            key={i}
                            className="td-branch"
                            onClick={() => { chooseBranch(run, i); playSfx('click'); saveTdSession(); refresh() }}
                        >
                            <b>分支 {i === 0 ? 'A' : 'B'}</b>
                            {run.map[run.ring - 1].branches[i].stations.map((s, j) => (
                                <span className="td-station-mini" key={j}>
                                    <img src={STATION_ICON[s.kind]} alt="" className="td-station-icon" />
                                    {stationLabel(s)}
                                </span>
                            ))}
                        </button>
                    ))}
                </section>
            ) : (
                <section className="td-stations">
                    {stations.map((s, j) => (
                        <div className={`td-station ${j < run.stationIndex ? 'done' : ''} ${j === run.stationIndex ? 'now' : ''}`} key={j}>
                            <i className="td-station-no">{j < run.stationIndex ? '✓' : j + 1}</i>
                            <b className="td-station-head">
                                <img src={STATION_ART[s.kind]} alt="" className="td-station-art" />
                                <span className="td-station-title">
                                    <span>{stationLabel(s)}</span>
                                    <small>{STATION_DESC[s.kind]}</small>
                                </span>
                            </b>
                            {j === run.stationIndex ? (
                                s.kind === 'event' ? (
                                    <>
                                        <button onClick={() => { takeEventGold(run); advanceStation(run); playSfx('draw'); saveTdSession(); refresh() }}>
                                            领取金币
                                        </button>
                                        {s.category && (
                                            <button onClick={() => { takeEventReward(run, s.category!); advanceStation(run); playSfx('draw'); saveTdSession(); refresh() }}>
                                                领取{EVENT_CATEGORY_LABEL[s.category]}
                                            </button>
                                        )}
                                    </>
                                ) : s.kind === 'camp' ? (
                                    <>
                                        <button onClick={() => { useCamp(run, 'repair'); advanceStation(run); playSfx('heal'); saveTdSession(); refresh() }}>
                                            回复帅旗 3 点
                                        </button>
                                        <button onClick={() => { useCamp(run, 'recruit'); advanceStation(run); playSfx('draw'); saveTdSession(); refresh() }}>
                                            普通招募
                                        </button>
                                    </>
                                ) : s.kind === 'chest' ? (
                                    run.chest && run.chest.length > 0 ? (
                                        <div className="td-chest">
                                            {run.chest.map(c => (
                                                <button
                                                    key={c.id}
                                                    className="td-chest-choice"
                                                    onClick={() => {
                                                        const res = chooseChest(run, c.id)
                                                        if (!res.ok && res.error) run.log.push(`宝箱：${res.error}`)
                                                        else advanceStation(run)
                                                        playSfx(res.ok ? 'skill' : 'click')
                                                        saveTdSession()
                                                        refresh()
                                                    }}
                                                >
                                                    <b>{c.name}</b>
                                                    <span>技能 · 费 {c.cost} · 原属 {generalName(c.generalId)}</span>
                                                    <small>{c.text}</small>
                                                </button>
                                            ))}
                                        </div>
                                    ) : (
                                        <button onClick={() => { beginChest(run); playSfx('draw'); saveTdSession(); refresh() }}>
                                            打开宝箱（技能三选一）
                                        </button>
                                    )
                                ) : (
                                    shopStation(run, s.shop ?? [], () => { saveTdSession(); refresh() })
                                )
                            ) : null}
                        </div>
                    ))}
                    {ringReadyForBattle(run) && (
                        <button className="td-primary" onClick={() => { enterRing(); refresh() }}>
                            进入第 {run.ring} 环战斗
                        </button>
                    )}
                </section>
            )}
            </div>

            {/* 战况栏：地图页原本只有两张卡片，右边空着；把难度、本环收益、帅旗、卡池摊开 */}
            <aside className="td-brief">
                <div className="td-brief-title">
                    <img src={TD_ICON.difficulty} alt="" className="td-ico" />
                    本局战况
                </div>

                <div className="td-brief-row">
                    <span>难度</span>
                    <b>{TD_DIFFICULTY_LABEL[Math.max(0, Math.min(5, run.difficulty))]}</b>
                </div>
                <div className="td-brief-row">
                    <span>本环类型</span>
                    <b>{BATTLE_KIND_LABEL[battleKind]}</b>
                </div>
                <div className="td-brief-row">
                    <span>清空奖励</span>
                    <b className="td-stat-gold">{GOLD_BY_BATTLE[battleKind]} 金币</b>
                </div>
                <div className="td-brief-row">
                    <span>环内层数</span>
                    <b>{TD_DEPLOY_FLOORS.length} 层 + 帅旗</b>
                </div>
                {run.flagHp <= 3 && (
                    <div className="td-brief-warn">帅旗耐久告急，优先选能回血的营地</div>
                )}

                <div className="td-brief-sub">帅旗耐久</div>
                <div className="td-flagbar">
                    {Array.from({ length: 10 }, (_, i) => (
                        <i key={i} className={i < run.flagHp ? 'on' : 'off'} />
                    ))}
                </div>

                <div className="td-brief-sub">卡池 {run.pool.length} 张</div>
                <div className="td-pool-grid">
                    {run.pool.slice(0, 15).map(card => (
                        <div className="td-pool-item" key={card.id} title={`${card.name} · 费 ${card.cost}`}>
                            {card.kind === 'general'
                                ? <Portrait id={card.generalId} name={card.name} className="td-pool-mini" />
                                : <span className={`td-pool-chip ${card.kind}`}>{card.name.slice(0, 1)}</span>}
                            <span>{card.name}</span>
                        </div>
                    ))}
                </div>
            </aside>
            </div>

            {run.over && (
                <section className={`td-result ${run.won ? 'won' : 'lost'}`}>
                    <img src={run.won ? TD_ICON.win : TD_ICON.lost} alt="" className="td-result-flag" />
                    <h2>{run.won ? '通关' : '帅旗失守'}</h2>
                    <button onClick={() => { clearTdSession(); playSfx('click'); refresh() }}>重开一局</button>
                </section>
            )}

            <div className="td-log">
                {run.log.slice(-8).map((line, i) => <span key={i}>{line}</span>)}
            </div>
            {run.log.length > 8 && (
                <details className="td-log-more">
                    <summary>完整日志（共 {run.log.length} 条）</summary>
                    <div className="td-log td-log-full">
                        {run.log.map((line, i) => <span key={i}>{line}</span>)}
                    </div>
                </details>
            )}
            {session && <BattleRecords session={session} />}
        </div>
    )
}

/** 本局打过的单层战斗：环 / 轮 / 层 / 战前几打几星 / 是否清空 / 打完帅旗耐久 */
function BattleRecords({ session }: { session: TdSession }) {
    const rows = session.records.slice(-12)
    if (rows.length === 0) return null
    return (
        <details className="td-history">
            <summary>战斗记录（本局 {session.records.length} 场，显示最近 {rows.length} 场）</summary>
            <div className="td-history-list">
                {rows.map((r, i) => (
                    <div className={`td-history-row ${r.cleared ? 'ok' : 'bad'}`} key={`${r.ring}-${r.round}-${r.floor}-${i}`}>
                        <span>{r.ring} 环 · 第 {r.round} 轮 · {r.floorLabel}</span>
                        <span>{r.allies} 打 {r.stars} 星</span>
                        <span>{r.cleared ? '清空' : '未清空'}</span>
                        <span>帅旗 {r.flagHp}</span>
                    </div>
                ))}
            </div>
        </details>
    )
}

function generalName(id: string): string {
    return getGeneralById(id)?.name ?? id
}

/**
 * 非武将卡的可用操作：按卡种给出"选层 / 选单位"按钮。
 *
 * 术法的合法目标由 `castSpell` 校验；这里只负责把可选对象摆出来，
 * 失败原因直接写进战场日志，不弹窗。
 */
function cardTargetButtons(field: TdFieldState, card: TdCard, done: () => void) {
    const floors = TD_DEPLOY_FLOORS
    const allies = field.units.filter(u => !u.enemy && u.hp > 0)
    const anyUnit = field.units.filter(u => u.hp > 0)
    const act = (run: () => { ok: boolean; error?: string }) => {
        const res = run()
        if (!res.ok && res.error) field.log.push(`${card.name}：${res.error}`)
        playSfx(res.ok ? (card.kind === 'skill' ? 'skill' : 'play') : 'click')
        done()
    }

    if (card.kind === 'spell') {
        const target = card.target
        if (target === 'none') {
            return <button onClick={() => act(() => castSpell(field, { cardId: card.id }))}>打出</button>
        }
        if (target === 'wave') {
            return <button onClick={() => act(() => castSpell(field, { cardId: card.id }))}>推迟下一波</button>
        }
        if (target === 'floor') {
            return floors.map(floor => (
                <button key={floor} onClick={() => act(() => castSpell(field, { cardId: card.id, floor }))}>
                    {TD_FLOOR_LABEL[floor]}
                </button>
            ))
        }
        // 「撤防+」按整层选择：让本层所有我方武将一起移动
        if (target === 'allyUnit' && card.effect.type === 'move' && card.effect.maxTargets === 'all') {
            return floors.map(floor => (
                <button key={floor} onClick={() => act(() => castSpell(field, { cardId: card.id, floor }))}>
                    {TD_FLOOR_LABEL[floor]}全体
                </button>
            ))
        }
        const units = card.target === 'allyUnit' ? allies : anyUnit
        return units.map(u => (
            <button key={u.uid} onClick={() => act(() => castSpell(field, { cardId: card.id, unitUid: u.uid }))}>
                {u.name}
            </button>
        ))
    }
    if (card.kind === 'tactic') {
        return floors.map(floor => (
            <button key={floor} onClick={() => act(() => assignTactic(field, card.id, floor))}>
                {TD_FLOOR_LABEL[floor]}
            </button>
        ))
    }
    // 技能 / 装备 / 额外手牌：都要指定一名场上己方武将
    const apply = card.kind === 'skill'
        ? (uid: string) => attachSkill(field, card.id, uid)
        : card.kind === 'equipment'
            ? (uid: string) => attachEquipment(field, card.id, uid)
            : (uid: string) => playExtraHand(field, card.id, uid)
    return allies.map(u => (
        <button key={u.uid} onClick={() => act(() => { const r = apply(u.uid); return 'ok' in r ? r : { ok: false } })}>
            {u.name}
        </button>
    ))
}

function phaseLabel(phase: TdFieldState['phase']): string {    return { raid: '敌袭', deploy: '部署', battle: '战斗', cleared: '本环清空', failed: '帅旗失守' }[phase]
}

function cardKindLabel(kind: string): string {
    return { spell: '术法', skill: '技能', tactic: '战法', equipment: '装备', extraHand: '额外手牌' }[kind] ?? kind
}

function stationLabel(s: ReturnType<typeof currentStation>): string {
    if (!s) return ''
    if (s.kind === 'event') return `事件 · ${s.category ? EVENT_CATEGORY_LABEL[s.category] : ''}`
    return { chest: '宝箱（技能三选一）', camp: '营地（回耐久 / 招募）', shop: '商店' }[s.kind]
}

/** 技能 / 战法用原文，其余商品补一句用途说明 */
function goodNote(good: TdShopGood | null): string | null {
    if (!good) return null
    if (good.kind === 'skill' || good.kind === 'tactic') return good.text
    if (good.kind === 'equipment') return '装备牌：购得后进入军团卡池，部署阶段 1 费挂到一名我方武将装备区'
    if (good.kind === 'extraHand') return '购得后进入军团卡池，部署阶段 1 费交给一名我方武将作为临时手牌'
    return '购得后进入军团卡池，可部署上阵'
}

/**
 * 商店站：进入 → 6 个货位 → 离开。
 *
 * 五类商品点一下就买；两个改造货位先选动作（删 / 升级 / 加），再在展开的候选里点目标。
 * 改造按动作计价，所以货位上的 `price` 只是起步价；买不成的原因写进单局日志。
 */
function shopStation(run: TdRun, stock: TdShopItem[], act: () => void) {
    const key = shopKeyOf(run.ring, run.branch, run.stationIndex)
    const shop = run.shop?.key === key ? run.shop : null

    const buy = (req: TdShopBuyRequest) => {
        const res = buyShopGood(run, req)
        if (!res.ok && res.error) run.log.push(`商店：${res.error}`)
        playSfx(res.ok ? 'draw' : 'click')
        act()
    }

    if (!shop) {
        return (
            <button onClick={() => { openShop(run, key, run.ring, stock); playSfx('click'); act() }}>
                进入商店（{stock.length} 个货位）
            </button>
        )
    }

    return (
        <div className="td-shop">
            {shop.slots.map(slot => {
                const sold = shopSlotSold(run, slot.id)
                const note = goodNote(slot.good)
                return (
                    <div className={`td-shop-slot ${sold ? 'sold' : ''}`} key={slot.id}>
                        <div className="td-shop-head">
                            <b>{slot.good ? `${slot.name} · ${slot.good.name}` : slot.name}</b>
                            {sold && <span className="td-shop-sold">已购买</span>}
                        </div>
                        {note && <small>{note}</small>}
                        {!sold && (slot.good ? (
                            <button className="td-shop-buy" onClick={() => buy({ itemId: slot.id })}>
                                购买（{slot.price} 金币）
                            </button>
                        ) : (
                            <div className="td-shop-options">
                                {shopOptions(run, slot.id).map(option => (
                                    <details key={option.action} className="td-shop-option">
                                        <summary>
                                            {option.label}（{option.price} 金币）
                                            {!option.enabled && option.reason ? ` · ${option.reason}` : ''}
                                        </summary>
                                        {option.enabled && (
                                            <div className="td-shop-targets">
                                                {option.targets.map(t => (
                                                    <button
                                                        key={t.key}
                                                        className="td-shop-target"
                                                        onClick={() => buy({
                                                            itemId: slot.id,
                                                            action: option.action,
                                                            targetKey: t.key,
                                                        })}
                                                    >
                                                        <span>{t.label}{t.price !== undefined ? `（${t.price} 金币）` : ''}</span>
                                                        {t.text && <small>{t.text}</small>}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </details>
                                ))}
                            </div>
                        ))}
                    </div>
                )
            })}
            <button className="td-primary" onClick={() => { leaveShop(run); advanceStation(run); act() }}>
                离开商店
            </button>
        </div>
    )
}
