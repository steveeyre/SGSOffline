/**
 * 爬塔模式页面：开局、地图、节点交互与战斗接管。
 *
 * 规则不在这里。开局与节点结算走 roguelike-run，战斗走 roguelike-battle 的
 * 交互式会话，本页只负责把状态画出来、把点击翻译成调用。
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getGeneralById, getSkillDefById } from '../../engine/generals'
import { cardFullName } from '../../engine/card-utils'
import { exitLocalMatch, startLocalRoguelikeBattle } from '../../engine/local-dispatch'
import { GENERAL_IMAGE } from '../../data/generalImages'
import {
    attachSkillToAny,
    battleSpecFor,
    cardLabel,
    clearPending,
    deployFromBench,
    enterNode,
    mainGeneralCandidates,
    maxHpOf,
    nextChoices,
    pendingChoice,
    resolvePending,
    startingHpOf,
    TACTICS,
    type BattleSpec,
    type Difficulty,
    type RunState,
} from './roguelike-run'
import { LAYERS_PER_ACT, nodeById, TRACKS, type MapNode, type NodeKind } from './roguelike-map'
import {
    clearRun,
    loadRun,
    newRun,
    openBattle,
    saveRun,
    settleBattle,
} from './roguelike-session'
import type { BattleResult } from './roguelike-battle'
import './RoguelikePage.css'

const NOTICE_KEY = 'sgsoffline.roguelikeNotice'

const NODE_LABEL: Record<NodeKind, string> = {
    battle: '战斗',
    elite: '精英',
    boss: '首领',
    event: '事件',
    shop: '商店',
    camp: '营地',
    chest: '宝箱',
}

/** 节点图标：用描边 SVG，不用字符充当图标 */
function NodeIcon({ kind }: { kind: NodeKind }) {
    const common = {
        width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const,
        'aria-hidden': true, focusable: false,
    }
    switch (kind) {
        case 'battle':
            return <svg {...common}><path d="M4 20 20 4M15 4h5v5" /><path d="M4 4l16 16" opacity=".35" /></svg>
        case 'elite':
            return <svg {...common}><path d="M12 3.5 14.6 9l6 .9-4.4 4.2 1.1 6-5.3-3-5.3 3 1.1-6L3.4 9.9 9.4 9z" /></svg>
        case 'boss':
            return <svg {...common}><path d="M3 17h18M5 17 3 9l5 3 4-6 4 6 5-3-2 8" /></svg>
        case 'event':
            return <svg {...common}><path d="M9.1 9.2a3 3 0 1 1 4.3 2.7c-.9.5-1.4 1.2-1.4 2.3" /><path d="M12 17.6v.4" /></svg>
        case 'shop':
            return <svg {...common}><path d="M4 8h16l-1.4 9a2 2 0 0 1-2 1.7H7.4a2 2 0 0 1-2-1.7z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg>
        case 'camp':
            return <svg {...common}><path d="M4 20V9.5L12 4l8 5.5V20" /><path d="M9.5 20v-5.5h5V20" /></svg>
        case 'chest':
            return <svg {...common}><path d="M4 10.5h16V19H4z" /><path d="M4 10.5 6 6h12l2 4.5M12 10.5V19" /></svg>
    }
}

/** 弹窗焦点：打开时移入、Tab 循环、关闭后归还；Esc 仅在可放弃时生效 */
function useDialogFocus(open: boolean, onEscape?: () => void) {
    const ref = useRef<HTMLDivElement>(null)
    const escapeRef = useRef(onEscape)
    escapeRef.current = onEscape
    useEffect(() => {
        if (!open) return
        const el = ref.current
        if (!el) return
        const previous = document.activeElement as HTMLElement | null
        const focusables = () => [...el.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        )]
        focusables()[0]?.focus()
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && escapeRef.current) {
                event.preventDefault()
                escapeRef.current()
                return
            }
            if (event.key !== 'Tab') return
            const list = focusables()
            if (list.length === 0) return
            const head = list[0]
            const tail = list[list.length - 1]
            if (event.shiftKey && document.activeElement === head) {
                event.preventDefault()
                tail.focus()
            } else if (!event.shiftKey && document.activeElement === tail) {
                event.preventDefault()
                head.focus()
            }
        }
        document.addEventListener('keydown', onKey)
        return () => {
            document.removeEventListener('keydown', onKey)
            previous?.focus?.()
        }
    }, [open])
    return ref
}

const DIFFICULTY_DESC: Record<Difficulty, string> = {
    1: '敌人初始手牌 +1',
    2: '追加：敌方摸牌阶段 +1',
    3: '追加：敌全体体力上限 +1',
    4: '追加：精英与首领多一个随机战法',
    5: '追加：狂暴阈值提前 1 轮',
    6: '追加：首领战封印我方一个技能',
}

function nameOf(id: string): string {
    return getGeneralById(id)?.name ?? id
}

function hpValues(run: RunState, id: string): { cur: number; max: number } {
    const max = maxHpOf(run, id)
    const cur = Math.min(run.teamHp[id] ?? startingHpOf(run, id), max)
    return { cur, max }
}

/** 胜利条件的人话描述（战前简报用） */
function victoryText(v: BattleSpec['victory']): string {
    switch (v.kind) {
        case 'survive': return `坚守至第 ${v.rounds ?? 6} 个己方轮次`
        case 'guard': return `护卫目标存活至第 ${v.rounds ?? 5} 个己方轮次`
        case 'tieUp': return `连续 ${v.streak ?? 2} 个敌方行动轮未对我方造成伤害，或在敌方判定区放 2 张延时锦囊`
        case 'decapitate': return '斩将：击破敌方体力上限最高的角色'
        default: return '击破敌方全体'
    }
}

function nodeState(run: RunState, node: MapNode): 'option' | 'done' | 'locked' {
    if (run.current === node.id) return 'done'
    if (nextChoices(run).some(n => n.id === node.id)) return 'option'
    return 'locked'
}

/** 地图连线：past 为从当前节点出发的边，open 为迈向可选项的边 */
interface MapLink {
    key: string
    x1: number
    y1: number
    x2: number
    y2: number
    state: 'past' | 'open' | 'idle'
}

export default function RoguelikePage() {
    const navigate = useNavigate()
    const [run, setRun] = useState<RunState | null>(null)
    const [difficulty, setDifficulty] = useState<Difficulty>(1)
    const [seed] = useState(() => Date.now() % 1_000_000)
    const [notice, setNotice] = useState('')
    const [tick, setTick] = useState(0)
    // 升级弹窗的二级选择：先选牌，再选升级形态
    const [upgradeCard, setUpgradeCard] = useState<string | null>(null)
    // 开战前的敌方简报：战法 / 装备 / 胜利条件都对玩家明示
    const [preBattle, setPreBattle] = useState<{ nodeId: string; spec: BattleSpec } | null>(null)
    // 预备席上阵：阵容满员时先选一名武将下场
    const [deploying, setDeploying] = useState<string | null>(null)
    const battleRef = useRef<{ nodeId: string } | null>(null)
    const refresh = () => setTick(t => t + 1)

    const candidates = useMemo(() => mainGeneralCandidates(seed), [seed])

    useEffect(() => {
        const saved = loadRun()
        if (saved) setRun(saved)
        // 战斗结算的提示要跨过 /game 页面的跳转，暂存在 sessionStorage
        try {
            const pending = sessionStorage.getItem(NOTICE_KEY)
            if (pending) {
                sessionStorage.removeItem(NOTICE_KEY)
                setNotice(pending)
            }
        } catch {
            // 隐私模式下拿不到 sessionStorage，结算日志仍在 run.log 里
        }
    }, [])

    const startRun = (mainId: string) => {
        const fresh = newRun(seed, difficulty, mainId)
        setRun(fresh)
        saveRun(fresh)
        setNotice(`难度 ${difficulty}，主将【${nameOf(mainId)}】`)
        refresh()
    }

    const restart = () => {
        clearRun()
        exitLocalMatch()
        setRun(null)
        setNotice('')
        refresh()
    }

    const finishBattle = (result: BattleResult) => {
        const current = run
        const nodeId = battleRef.current?.nodeId
        battleRef.current = null
        if (!current || !nodeId) return
        settleBattle(current, nodeId, result)
        saveRun(current)
        const text = result.outcome === 'win'
            ? `战斗胜利：${result.reason}（${result.ownRounds} 轮，击破 ${result.broken}）`
            : `战斗失败：${result.reason}`
        try {
            sessionStorage.setItem(NOTICE_KEY, text)
        } catch {
            // 存不下就靠 run.log
        }
        navigate('/roguelike', { replace: true })
    }

    const startBattle = (nodeId: string, spec: BattleSpec) => {
        if (!run) return
        const session = openBattle(run, spec, (run.seed ^ (run.nodesCleared * 7919)) >>> 0)
        battleRef.current = { nodeId }
        setPreBattle(null)
        startLocalRoguelikeBattle(session, finishBattle)
        navigate('/game')
    }

    const pickNode = (node: MapNode) => {
        if (!run || nodeState(run, node) !== 'option') return
        const res = enterNode(run, node.id)
        refresh()
        if (res.kind === 'resolved') {
            saveRun(run)
            setNotice(res.text)
            return
        }
        // 战斗中不落盘：刷新页面就当这场没打，回到上一个节点重选
        setPreBattle({ nodeId: node.id, spec: res.spec })
    }

    // 难度 6：选完要封印的技能后才真正开战
    const startPendingBattle = () => {
        if (!run?.pendingBattle) return
        const node = nodeById(run.actMap, run.pendingBattle)
        const nodeId = run.pendingBattle
        run.pendingBattle = undefined
        if (!node) return
        const spec = battleSpecFor(run, node)
        saveRun(run)
        startBattle(nodeId, spec)
    }

    const choose = (index: number) => {
        if (!run) return
        const text = resolvePending(run, index)
        setUpgradeCard(null)
        setNotice(text)
        saveRun(run)
        refresh()
        if (run.pendingBattle) startPendingBattle()
    }

    const cancelTrim = () => {
        if (!run) return
        clearPending(run)
        setUpgradeCard(null)
        setNotice('放弃本次改造')
        saveRun(run)
        refresh()
    }

    const leaveShop = () => {
        if (!run) return
        clearPending(run)
        setUpgradeCard(null)
        setNotice('离开商店')
        saveRun(run)
        refresh()
    }

    // ── 地图连线 ──
    // 节点固定在三条轨道上，连线两端取自节点的实际位置。滚动时 SVG 与内容一起平移，
    // 所以只在节点集合或布局尺寸变化时重算。
    const layersRef = useRef<HTMLDivElement>(null)
    const [links, setLinks] = useState<MapLink[]>([])
    const [canvas, setCanvas] = useState({ w: 0, h: 0 })

    useLayoutEffect(() => {
        const box = layersRef.current
        if (!box || !run) return
        const measure = () => {
            const base = box.getBoundingClientRect()
            const pos = new Map<string, { x: number; top: number; bottom: number }>()
            for (const el of box.querySelectorAll<HTMLElement>('[data-node-id]')) {
                const id = el.dataset.nodeId
                if (!id) continue
                const rect = el.getBoundingClientRect()
                const top = rect.top - base.top + box.scrollTop
                pos.set(id, {
                    x: rect.left - base.left + box.scrollLeft + rect.width / 2,
                    top,
                    bottom: top + rect.height,
                })
            }
            const reachable = new Set(nextChoices(run).map(n => n.id))
            const next: MapLink[] = []
            for (const layer of run.actMap.layers) {
                for (const node of layer) {
                    const from = pos.get(node.id)
                    if (!from) continue
                    for (const id of node.next) {
                        const to = pos.get(id)
                        if (!to) continue
                        next.push({
                            key: `${node.id}>${id}`,
                            x1: from.x, y1: from.bottom, x2: to.x, y2: to.top,
                            state: node.id === run.current ? 'past'
                                : reachable.has(node.id) || reachable.has(id) ? 'open' : 'idle',
                        })
                    }
                }
            }
            setLinks(next)
            setCanvas({ w: box.clientWidth, h: box.scrollHeight })
        }
        measure()
        const observer = new ResizeObserver(measure)
        observer.observe(box)
        return () => observer.disconnect()
    }, [run, tick])

    const pending = run ? pendingChoice(run) : undefined
    const dismissable = pending && (pending.kind === 'shop'
        || pending.kind === 'deckRemove' || pending.kind === 'deckUpgrade' || pending.kind === 'deckAdd')
    const pendingRef = useDialogFocus(
        !!pending,
        pending && dismissable ? (pending.kind === 'shop' ? leaveShop : cancelTrim) : undefined,
    )
    const preBattleRef = useDialogFocus(!!preBattle)
    const deployRef = useDialogFocus(!!deploying && !pending)

    // ── 开局 ──
    if (!run) {
        return (
            <div className="rl-page">
                <div className="rl-topbar">
                    <button className="btn btn-secondary" onClick={() => navigate('/')}>返回首页</button>
                    <span className="rl-title">爬塔模式</span>
                    <span className="rl-meta">种子 {seed}</span>
                </div>
                <div className="rl-open">
                    <div className="rl-open-block">
                        <div className="rl-block-title">难度（累积生效）</div>
                        <div className="rl-difficulties">
                            {([1, 2, 3, 4, 5, 6] as Difficulty[]).map(d => (
                                <button
                                    key={d}
                                    className={`btn ${difficulty === d ? 'btn-primary' : 'btn-secondary'}`}
                                    onClick={() => setDifficulty(d)}
                                >
                                    难度 {d}
                                </button>
                            ))}
                        </div>
                        <div className="rl-difficulty-desc">{DIFFICULTY_DESC[difficulty]}</div>
                    </div>
                    <div className="rl-open-block">
                        <div className="rl-block-title">主将三选一</div>
                        <div className="rl-candidates">
                            {candidates.map(id => {
                                const def = getGeneralById(id)
                                return (
                                    <div key={id} className="rl-candidate" onClick={() => startRun(id)}>
                                        <div className="rl-portrait">
                                            {GENERAL_IMAGE[id]
                                                ? <img src={GENERAL_IMAGE[id]} alt={nameOf(id)} loading="lazy" decoding="async" />
                                                : <span>{nameOf(id)[0]}</span>}
                                        </div>
                                        <div className="rl-candidate-name">{nameOf(id)}</div>
                                        <div className="rl-candidate-hp">{'♥'.repeat(Math.max(1, def?.maxHp ?? 4))}</div>
                                        <div className="rl-candidate-skills">
                                            {(def?.skills ?? []).map(s => s.name).join(' / ')}
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                        <div className="rl-tip">初始牌堆 52 张，双方共用；没有开局装备与额外手牌。</div>
                    </div>
                </div>
            </div>
        )
    }

    // ── 通关 ──
    // 第三幕首领胜利还会附带一次技能三选一，先把选择走完再进结算页
    if (run.cleared && !pendingChoice(run)) {
        return (
            <div className="rl-page">
                <div className="rl-topbar">
                    <span className="rl-title">本局通关</span>
                </div>
                <div className="rl-defeat">
                    <div className="rl-victory-title">三幕已破</div>
                    <div className="rl-defeat-meta">
                        难度 {run.difficulty} · {run.battlesWon} 场战斗 · 牌堆 {run.deck.length} 张 · 战法 {run.tactics.length} 个
                    </div>
                    <div className="rl-actions">
                        <button className="btn btn-primary" onClick={restart}>再来一局</button>
                        <button className="btn btn-secondary" onClick={() => navigate('/')}>返回首页</button>
                    </div>
                </div>
            </div>
        )
    }

    // ── 失败 ──
    if (run.defeated) {
        return (
            <div className="rl-page">
                <div className="rl-topbar">
                    <span className="rl-title">本局结束</span>
                </div>
                <div className="rl-defeat">
                    <div className="rl-defeat-title">队伍覆灭</div>
                    <div className="rl-defeat-meta">
                        第 {run.act} 幕 · 通关 {run.nodesCleared} 节点 · 胜 {run.battlesWon} 场
                    </div>
                    <div className="rl-actions">
                        <button className="btn btn-primary" onClick={restart}>再来一局</button>
                        <button className="btn btn-secondary" onClick={() => navigate('/')}>返回首页</button>
                    </div>
                </div>
            </div>
        )
    }

    const choices = nextChoices(run)
    const map = run.actMap

    return (
        <div className="rl-page" data-tick={tick}>
            <div className="rl-topbar">
                <button className="btn btn-secondary" onClick={() => { saveRun(run); navigate('/') }}>存档并离开</button>
                <span className="rl-title">第 {run.act} 幕</span>
                <span className="rl-stats">
                    <span className="rl-stat"><b>{run.gold}</b><span>金币</span></span>
                    <span className="rl-stat"><b>{run.deck.length}</b><span>牌堆</span></span>
                    <span className="rl-stat"><b>{run.battlesWon}</b><span>胜场</span></span>
                    <span className="rl-stat" title="我方全员各行动一次算一轮，从这一轮起敌方每轮获得一层〖狂暴〗">
                        <b>{run.frenzyThreshold}</b><span>狂暴起始轮</span>
                    </span>
                    <span className="rl-stat"><b>{run.difficulty}</b><span>难度</span></span>
                </span>
            </div>

            <div className="rl-body">
                <div className="rl-map">
                    <div className="rl-map-head">路径（沿连线选择下一站）</div>
                    <div className="rl-layers" ref={layersRef}>
                        <svg
                            className="rl-links"
                            width={canvas.w}
                            height={canvas.h}
                            aria-hidden="true"
                            focusable="false"
                        >
                            {links.map(link => (
                                <path
                                    key={link.key}
                                    className={`rl-link ${link.state}`}
                                    d={`M${link.x1} ${link.y1} C${link.x1} ${link.y1 + 16} ${link.x2} ${link.y2 - 16} ${link.x2} ${link.y2}`}
                                />
                            ))}
                        </svg>
                        {[...map.layers].reverse().map((layer, ri) => {
                            const layerNo = LAYERS_PER_ACT - ri
                            return (
                                <div key={layerNo} className="rl-layer">
                                    <span className="rl-layer-no">{layerNo}</span>
                                    <div className="rl-nodes">
                                        {layer.map(node => {
                                            const st = nodeState(run, node)
                                            // 旧存档的节点没有轨道号，退回按序号排布
                                            const col = Math.min(TRACKS, (node.col ?? node.index % TRACKS) + 1)
                                            return (
                                                <button
                                                    key={node.id}
                                                    data-node-id={node.id}
                                                    className={`rl-node ${st} kind-${node.kind}`}
                                                    style={{ gridColumn: col }}
                                                    disabled={st !== 'option'}
                                                    onClick={() => pickNode(node)}
                                                    aria-current={st === 'done' ? 'step' : undefined}
                                                    aria-label={`${NODE_LABEL[node.kind]}，第 ${node.layer} 层${st === 'option' ? '，可选' : st === 'done' ? '，已完成' : '，不可达'}`}
                                                    title={`${NODE_LABEL[node.kind]}（第 ${node.layer} 层）`}
                                                >
                                                    <span className="rl-node-icon"><NodeIcon kind={node.kind} /></span>
                                                    <span className="rl-node-kind">{NODE_LABEL[node.kind]}</span>
                                                </button>
                                            )
                                        })}
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </div>

                <div className="rl-side">
                    <div className="rl-panel">
                        <div className="rl-panel-title">队伍</div>
                        {run.roster.map(id => {
                            const { cur, max } = hpValues(run, id)
                            const pct = max > 0 ? Math.round((cur / max) * 100) : 0
                            return (
                                <div key={id} className="rl-member">
                                    <span className="rl-member-name">{nameOf(id)}</span>
                                    <span className="rl-member-hp">{cur}/{max}</span>
                                    <span className="rl-hpbar" role="img" aria-label={`体力 ${cur}/${max}`}>
                                        <span style={{ width: `${pct}%` }} />
                                    </span>
                                    <span className="rl-member-skills">
                                        {(run.generalSkills[id] ?? []).map(s => getSkillDefById(s)?.name ?? s).join(' / ') || '—'}
                                    </span>
                                </div>
                            )
                        })}
                        <div className="rl-slots">上阵 {run.roster.length}/{run.maxSlots}</div>
                        {run.bench.length > 0 && (
                            <div className="rl-bench">
                                <div className="rl-bench-head">
                                    <span>预备席 {run.bench.length}</span>
                                    <span className="rl-empty">
                                        {run.roster.length < run.maxSlots ? '点击上阵' : '名额已满，上阵需替换一人'}
                                    </span>
                                </div>
                                {run.bench.map(id => {
                                    const { cur, max } = hpValues(run, id)
                                    const full = run.roster.length >= run.maxSlots
                                    return (
                                        <button
                                            key={id}
                                            className="rl-bench-item"
                                            onClick={() => {
                                                if (full) {
                                                    setDeploying(id)
                                                    return
                                                }
                                                setNotice(deployFromBench(run, id))
                                                saveRun(run)
                                                refresh()
                                            }}
                                        >
                                            <span className="rl-bench-name">{nameOf(id)}</span>
                                            <span className="rl-bench-hp">{cur}/{max}</span>
                                            <span className="rl-bench-act">{full ? '替换…' : '上阵'}</span>
                                        </button>
                                    )
                                })}
                            </div>
                        )}
                        {run.skillPackage.length > 0 && (
                            <div className="rl-chips">
                                <span className="rl-empty">技能包裹：</span>
                                {run.skillPackage.map((sid, i) => (
                                    <button
                                        key={`${sid}-${i}`}
                                        className="rl-chip"
                                        title="点击装给第一个有空位的武将"
                                        onClick={() => {
                                            setNotice(attachSkillToAny(run, sid))
                                            saveRun(run)
                                            refresh()
                                        }}
                                    >
                                        {getSkillDefById(sid)?.name ?? sid}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="rl-panel">
                        <div className="rl-panel-title">战法（{run.tactics.length}）</div>
                        <div className="rl-chips">
                            {run.tactics.length === 0
                                ? <span className="rl-empty">暂无</span>
                                : run.tactics.map(t => {
                                    const def = TACTICS.find(x => x.label === t)
                                    return (
                                        <span
                                            key={t}
                                            className="rl-chip"
                                            data-rarity={def?.rarity ?? 'common'}
                                            title={def?.desc}
                                        >
                                            {t}
                                        </span>
                                    )
                                })}
                        </div>
                    </div>

                    <div className="rl-panel">
                        <div className="rl-panel-title">消耗品</div>
                        <div className="rl-chips">
                            {[...run.equipment, ...run.extraHand].length === 0
                                ? <span className="rl-empty">暂无</span>
                                : [...run.equipment, ...run.extraHand].map((c, i) => (
                                    <span key={`${c.key}-${i}`} className="rl-chip">
                                        {c.label} ×{c.charges}
                                    </span>
                                ))}
                        </div>
                    </div>

                    <div className="rl-panel rl-log">
                        <div className="rl-panel-title">日志</div>
                        {notice && <div className="rl-notice" role="status" aria-live="polite">{notice}</div>}
                        {run.log.slice(-8).reverse().map((line, i) => (
                            <div key={`${i}-${line}`} className="rl-log-line">{line}</div>
                        ))}
                    </div>
                </div>
            </div>

            {deploying && !pending && (
                <div className="rl-overlay">
                    <div
                        className="rl-modal"
                        ref={deployRef}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="rl-deploy-title"
                    >
                        <h2 className="rl-modal-title" id="rl-deploy-title">
                            让【{nameOf(deploying)}】替换谁？
                        </h2>
                        {run.roster.length <= 1
                            ? <div className="rl-tip">只有主将一名上阵，主将不能下场。</div>
                            : (
                                <div className="rl-options">
                                    {run.roster.slice(1).map(id => (
                                        <button
                                            key={id}
                                            className="rl-option"
                                            onClick={() => {
                                                setNotice(deployFromBench(run, deploying, id))
                                                setDeploying(null)
                                                saveRun(run)
                                                refresh()
                                            }}
                                        >
                                            <span className="rl-option-name">{nameOf(id)}</span>
                                            <span className="rl-option-desc">下场回到预备席，体力与技能保留</span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        <div className="rl-modal-actions">
                            <button className="btn btn-secondary" onClick={() => setDeploying(null)}>取消</button>
                        </div>
                    </div>
                </div>
            )}

            {pending && (
                <div className="rl-overlay">
                    <div
                        className="rl-modal"
                        ref={pendingRef}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="rl-pending-title"
                    >
                        <h2 className="rl-modal-title" id="rl-pending-title">{pending.label}</h2>
                        {pending.kind === 'tactic' && (
                            <div className="rl-options">
                                {pending.options.map((label, i) => {
                                    const t = TACTICS.find(x => x.label === label)
                                    return (
                                        <button key={label} className="rl-option" onClick={() => choose(i)}>
                                            <span className="rl-option-name">{label}</span>
                                            <span className="rl-option-desc">{t?.desc ?? ''}</span>
                                        </button>
                                    )
                                })}
                            </div>
                        )}
                        {pending.kind === 'skill' && (
                            <div className="rl-options">
                                {pending.options.map((id, i) => {
                                    const skill = getSkillDefById(id)
                                    return (
                                        <button key={id} className="rl-option" onClick={() => choose(i)}>
                                            <span className="rl-option-name">{skill?.name ?? id}</span>
                                            <span className="rl-option-desc">{skill?.description ?? '额外技能'}</span>
                                        </button>
                                    )
                                })}
                            </div>
                        )}
                        {pending.kind === 'seal' && (
                            <div className="rl-options">
                                {pending.options.map((opt, i) => (
                                    <button
                                        key={`${opt.generalId}-${opt.skillId}`}
                                        className="rl-option"
                                        onClick={() => choose(i)}
                                    >
                                        <span className="rl-option-name">{opt.generalName}·{opt.skillName}</span>
                                        <span className="rl-option-desc">本场首领战不可用</span>
                                    </button>
                                ))}
                            </div>
                        )}
                        {pending.kind === 'camp' && (
                            <div className="rl-options">
                                <button className="rl-option" onClick={() => choose(0)}>
                                    <span className="rl-option-name">回复体力</span>
                                    <span className="rl-option-desc">全队回复 2 点，不超过上限</span>
                                </button>
                                <button className="rl-option" onClick={() => choose(1)}>
                                    <span className="rl-option-name">两次牌堆精简</span>
                                    <span className="rl-option-desc">依次删牌或升级两次；第二次可以选另一种改造</span>
                                </button>
                            </div>
                        )}
                        {pending.kind === 'shop' && (
                            <>
                                <div className="rl-options">
                                    {pending.items.map((item, i) => (
                                        <button
                                            key={item.key}
                                            className="rl-option"
                                            disabled={run.gold < item.price}
                                            onClick={() => choose(i)}
                                        >
                                            <span className="rl-option-name">{item.label}</span>
                                            <span className="rl-option-price">{item.price} 金币</span>
                                        </button>
                                    ))}
                                    {pending.items.length === 0 && <div className="rl-empty">商品已售罄</div>}
                                </div>
                                <div className="rl-modal-actions">
                                    <button className="btn btn-primary" onClick={leaveShop}>离开商店</button>
                                </div>
                            </>
                        )}
                        {pending.kind === 'deckRemove' && (
                            <>
                                <div className="rl-tip">共用牌堆 {run.deck.length} 张；删掉一张后双方都少摸到它。</div>
                                <div className="rl-deck-list">
                                    {pending.cards.map((card, i) => (
                                        <button key={card.id} className="rl-deck-card" onClick={() => choose(i)}>
                                            {cardLabel(card)}
                                        </button>
                                    ))}
                                </div>
                                <div className="rl-modal-actions">
                                    <button className="btn btn-secondary" onClick={cancelTrim}>放弃</button>
                                </div>
                            </>
                        )}
                        {pending.kind === 'deckUpgrade' && (() => {
                            const selected = upgradeCard && pending.entries.some(e => e.cardId === upgradeCard)
                                ? upgradeCard
                                : null
                            const cardIds = [...new Set(pending.entries.map(e => e.cardId))]
                            return selected ? (
                                <>
                                    <button className="btn btn-secondary" onClick={() => setUpgradeCard(null)}>返回选牌</button>
                                    <div className="rl-deck-list">
                                        {pending.entries.map((entry, i) => entry.cardId === selected && (
                                            <button
                                                key={`${entry.cardId}-${entry.upgrade}`}
                                                className="rl-deck-card"
                                                onClick={() => choose(i)}
                                            >
                                                {entry.cardLabel} → {entry.upgrade}
                                            </button>
                                        ))}
                                    </div>
                                    <div className="rl-modal-actions">
                                        <button className="btn btn-secondary" onClick={cancelTrim}>放弃</button>
                                    </div>
                                </>
                            ) : (
                                <>
                                    <div className="rl-tip">先选一张牌，再选它的升级形态。升级后的牌双方都可能摸到。</div>
                                    <div className="rl-deck-list">
                                        {cardIds.map(cardId => {
                                            const list = pending.entries.filter(e => e.cardId === cardId)
                                            return (
                                                <button key={cardId} className="rl-deck-card" onClick={() => setUpgradeCard(cardId)}>
                                                    {list[0].cardLabel}
                                                    <span className="rl-deck-sub">{list.map(e => e.upgrade).join(' / ')}</span>
                                                </button>
                                            )
                                        })}
                                    </div>
                                    <div className="rl-modal-actions">
                                        <button className="btn btn-secondary" onClick={cancelTrim}>放弃</button>
                                    </div>
                                </>
                            )
                        })()}
                        {pending.kind === 'deckAdd' && (
                            <>
                                <div className="rl-tip">加入的牌进入公共牌堆，双方都可能摸到。</div>
                                <div className="rl-deck-list">
                                    {pending.pool.map((item, i) => (
                                        <button key={item.key} className="rl-deck-card" onClick={() => choose(i)}>
                                            {item.label}
                                        </button>
                                    ))}
                                </div>
                                <div className="rl-modal-actions">
                                    <button className="btn btn-secondary" onClick={cancelTrim}>放弃</button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}

            {preBattle && (
                <div className="rl-overlay">
                    <div
                        className="rl-modal rl-brief-modal"
                        ref={preBattleRef}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="rl-prebattle-title"
                    >
                        <h2 className="rl-modal-title" id="rl-prebattle-title">{preBattle.spec.label}</h2>
                        {preBattle.spec.env && <p className="rl-brief-env">{preBattle.spec.env}</p>}
                        <dl className="rl-brief">
                            <div>
                                <dt>敌方</dt>
                                <dd>{preBattle.spec.enemies.map(nameOf).join('、')}</dd>
                            </div>
                            <div>
                                <dt>敌方战法</dt>
                                <dd>{preBattle.spec.enemyTactics?.length
                                    ? preBattle.spec.enemyTactics.join('、')
                                    : '无'}</dd>
                            </div>
                            <div>
                                <dt>敌方装备</dt>
                                <dd>{preBattle.spec.enemyEquip?.length
                                    ? preBattle.spec.enemyEquip.map(e => cardFullName(e.card)).join('、')
                                    : '无'}</dd>
                            </div>
                            <div>
                                <dt>胜利条件</dt>
                                <dd>{victoryText(preBattle.spec.victory)}</dd>
                            </div>
                            <div>
                                <dt>上阵</dt>
                                <dd>{(preBattle.spec.deploy ?? run.roster).map(nameOf).join('、')}</dd>
                            </div>
                        </dl>
                        <p className="rl-tip">敌人手牌与意图不可见；技能、战法、装备已全部列出。</p>
                        <div className="rl-modal-actions">
                            <button
                                className="btn btn-primary"
                                onClick={() => startBattle(preBattle.nodeId, preBattle.spec)}
                            >
                                开战
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {!pending && !preBattle && choices.length > 0 && (
                <div className="rl-hint" role="status" aria-live="polite">
                    第 {choices[0].layer} 层：点击地图上的高亮节点继续
                </div>
            )}
        </div>
    )
}
