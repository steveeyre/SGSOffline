import { useEffect, useRef, useState } from 'react'
import type { GameStateClientView, GeneralClientView, LogEntry } from 'sgsoffline-shared'
import type { FxHandle, LineTone } from '../../fx/FxLayer'
import { centerIn } from '../../fx/measure'
import type { Pt } from '../../fx/measure'
import { cardNameOf } from '../../engine/card-utils'
import { getSkillDefById } from '../../engine/generals'
import type { SfxKind } from '../../audio/sfx'

/** 出牌 / 受伤 特效：给武将面板加指向或命中动画 */
export type PlayFxState = {
    kind: 'hit' | 'pointer'
    target: number
    from?: number
    card?: string
    key: number
}

/** 按牌名判断引导线配色：杀/决斗红，装备蓝，其余锦囊紫 */
function lineToneOf(cardName: string): LineTone {
    const t = cardName.replace(/[【】\s]/g, '')
    if (t.includes('杀') || t.includes('决斗')) return 'slash'
    if (/[刀剑弓斧矛扇甲马]/.test(t)) return 'equip'
    return 'trick'
}

/** 一次事件批内复用测量结果：同一武将只量一次，避免反复读取布局 */
function makePointCache(fxRoot: HTMLDivElement) {
    const scope = fxRoot.closest('.game-main')
    const cache = new Map<number, Pt | null>()
    return (i: number): Pt | null => {
        if (cache.has(i)) return cache.get(i) ?? null
        const point = scope
            ? centerIn(scope.querySelector(`[data-general-index="${i}"]`), fxRoot)
            : null
        cache.set(i, point)
        return point
    }
}

export function usePlayFx({
    fxRef, gameState, generals, log, sfx, setPlayBanner,
}: {
    fxRef: { current: FxHandle | null }
    gameState: GameStateClientView
    generals: GeneralClientView[]
    log: LogEntry[]
    sfx: (kind: SfxKind) => void
    setPlayBanner: (banner: { name: string; key: number }) => void
}): PlayFxState | null {
    const [fx, setFx] = useState<PlayFxState | null>(null)
    const lastLogKey = useRef('')
    // 结构化事件：引擎直接告知谁对谁做了什么，优先于日志解析
    const lastFxSeq = useRef(0)
    const fxHandled = useRef(false)
    // 连斩：同一回合内同一击杀者再次击杀时提示「连斩」，特效不再升级
    const killTurn = useRef<{ turn: number; actors: Set<number> } | null>(null)

    // 表现层：从施法者面板画一条引导线到目标，并让一张牌飞过去
    const castVisual = (fromIdx: number, target: number, name: string, tone: LineTone, pointAt: (i: number) => Pt | null) => {
        const fxRoot = fxRef.current?.root()
        if (!fxRoot || fromIdx < 0) return
        const from = pointAt(fromIdx)
        if (!from) return
        const to = target >= 0 ? pointAt(target) : centerIn(fxRoot, fxRoot)
        if (!to) return
        // 一整组（线 + 飞牌 + 标签）交给调度器：并发封顶，追不上就丢
        fxRef.current?.cast({ from, to, tone, label: name })
    }

    useEffect(() => {
        const list = gameState.fx ?? []
        const fresh = list.filter((e) => e.seq > lastFxSeq.current)
        if (fresh.length === 0) return
        lastFxSeq.current = list[list.length - 1].seq
        fxHandled.current = true
        const fxRoot = fxRef.current?.root()
        const panelPoint = fxRoot ? makePointCache(fxRoot) : () => null

        // 同一批事件中若目标已被 3 点以上伤害击毙，无双与击杀合并为一次特效
        const dyingTargets = new Set<number>()
        const heavyHits = new Set<number>()
        for (const e of fresh) {
            if (e.kind === 'damage' && (e.amount ?? 0) >= 3) {
                for (const t of e.targets ?? []) heavyHits.add(t)
            } else if (e.kind === 'death') {
                for (const t of e.targets ?? []) dyingTargets.add(t)
            }
        }

        for (const e of fresh) {
            const targets = (e.targets ?? []).filter((t) => t >= 0)
            const target = targets[0] ?? -1
            if (e.kind === 'damage' && (e.amount ?? 0) >= 3) {
                const at = target >= 0 ? panelPoint(target) : null
                if (!at || dyingTargets.has(target)) continue
                void fxRef.current?.killStrike({
                    from: e.actor !== undefined ? panelPoint(e.actor) : null,
                    at,
                    label: '无双',
                    tone: 'wushuang',
                })
                setFx({ kind: 'hit', target, from: e.actor, key: Date.now() })
                sfx('damage')
                continue
            }
            if (e.kind === 'death') {
                const at = target >= 0 ? panelPoint(target) : null
                if (!at) continue
                const killer = e.actor !== undefined ? generals[e.actor] : undefined
                const victim = target >= 0 ? generals[target] : undefined
                const enemyKill = !!killer && !!victim && killer.faction !== victim.faction
                const now = Date.now()
                let label = '阵亡'
                if (enemyKill) {
                    const actor = e.actor!
                    const turn = gameState.turnSerial ?? 0
                    if (!killTurn.current || killTurn.current.turn !== turn) {
                        killTurn.current = { turn, actors: new Set() }
                    }
                    const actors = killTurn.current.actors
                    label = actors.has(actor) ? '连斩' : '击杀'
                    actors.add(actor)
                }
                const wushuang = heavyHits.has(target)
                void fxRef.current?.killStrike({
                    from: enemyKill ? panelPoint(e.actor!) : null,
                    at,
                    label: wushuang ? `无双 · ${label}` : label,
                    tone: wushuang ? 'wushuang' : 'kill',
                })
                setFx({ kind: 'hit', target, from: e.actor, key: now })
                sfx('damage')
                continue
            }
            if (e.kind === 'damage') {
                const at = target >= 0 ? panelPoint(target) : null
                if (at) void fxRef.current?.hit(at, 'damage')
                continue
            }
            if (e.actor === undefined) continue
            if (e.kind === 'use' && e.cardName) {
                const name = cardNameOf(e.cardName)
                // 【无懈可击】单独走一套：冷青光带 + 飞牌，反制无懈时界面再放全屏闪白与「反制」大字
                if (name === '无懈可击') {
                    const from = panelPoint(e.actor)
                    const to = target >= 0 ? panelPoint(target) : (fxRoot ? centerIn(fxRoot, fxRoot) : null)
                    if (from && to) {
                        void fxRef.current?.negateCast({ from, to, counter: e.counter === true })
                    }
                    sfx('skill')
                    setPlayBanner({ name: e.counter ? '反制 · 无懈可击' : name, key: Date.now() })
                    continue
                }
                castVisual(e.actor, target, name, lineToneOf(e.cardName), panelPoint)
                sfx('play')
                setPlayBanner({ name, key: Date.now() })
            } else if (e.kind === 'skill' && e.skillName) {
                const name = getSkillDefById(e.skillName)?.name ?? e.skillName
                castVisual(e.actor, target, name, 'skill', panelPoint)
                sfx('skill')
            }
        }
    }, [gameState.fx])

    useEffect(() => {
        const latest = log[log.length - 1]
        // 日志只保留最近 50 条，用时间戳+文本判断是否有新条目
        const logKey = latest ? `${latest.timestamp}|${latest.text}` : ''
        if (!latest || logKey === lastLogKey.current) return
        lastLogKey.current = logKey
        // 同一动作已由结构化事件播放过，不再重复处理
        if (fxHandled.current) {
            fxHandled.current = false
            return
        }
        // 日志只负责补充结构化动效；语义信息由写入边界生成的 meta 提供
        const meta = latest.meta
        if (!meta) return
        const logRoot = fxRef.current?.root()
        const logPoint = logRoot ? makePointCache(logRoot) : () => null
        if (meta.visual === 'use' && meta.actorSeat !== undefined && meta.cardName) {
            const target = meta.targetSeats?.[0] ?? -1
            setFx({ kind: 'pointer', target, from: meta.actorSeat, card: meta.cardName, key: Date.now() })
            castVisual(meta.actorSeat, target, meta.cardName, lineToneOf(meta.cardName), logPoint)
            sfx('play')
            setPlayBanner({ name: meta.cardName, key: Date.now() })
            return
        }
        if (meta.visual === 'skill' && meta.actorSeat !== undefined && meta.skillName) {
            const target = meta.targetSeats?.[0] ?? -1
            setFx({ kind: 'pointer', target, from: meta.actorSeat, card: meta.skillName, key: Date.now() })
            castVisual(meta.actorSeat, target, meta.skillName, 'skill', logPoint)
            sfx('skill')
            return
        }
        if (meta.visual === 'damage') {
            const target = meta.targetSeats?.[0] ?? -1
            if (target >= 0) {
                setFx({ kind: 'hit', target, key: Date.now() })
                sfx('damage')
            }
        }
    }, [log])

    useEffect(() => {
        if (!fx) return
        const timer = setTimeout(() => setFx(null), 900)
        return () => clearTimeout(timer)
    }, [fx?.key])

    return fx
}
