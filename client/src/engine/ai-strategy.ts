/**
 * 战略层：集火目标与对手意图分析。
 * 只用公开信息（座位、体力、手牌数、公开日志），不读敌方手牌内容。
 */
import { GameState, SeatRole, type LogMeta } from 'sgsoffline-shared'
import { getGeneralById } from './generals'
import { inferLogMeta } from './log-meta'
import { archetypeOf } from './general-archetypes'
import { tauntScore, tauntVector } from './ai-taunt'
import { enemyRankScore } from './ai-policy'
import { experimentOn, noteExperiment } from './ai-variant'
import { isLordRole } from './lord-role'

export type GeneralView = GameState['generals'][number]

/** 只看最近这么多个「出手 / 受伤」事件：结算明细再多也不会把样本挤掉 */
const STRATEGY_EVENT_WINDOW = 48
/** 回看条目上限，长局不至于每回合全表扫描 */
const STRATEGY_SCAN_LIMIT = 400

function nameOf(g: GeneralView): string {
    return getGeneralById(g.generalId)?.name ?? g.generalId
}

export interface StrategyView {
    /** 本回合集火目标（敌方座位），-1 表示无目标 */
    focusIndex: number
    /** 我方每个座位被针对的程度 */
    pressure: number[]
    /** 被针对最狠的我方座位，-1 表示没有明显针对 */
    pressureIndex: number
    /** 对手的核心角色（体力 + 手牌 + 定位） */
    enemyCarryIndex: number
    /** 对手在攒牌：手牌普遍偏多且近期几乎不出牌 */
    enemySaving: boolean
    /**
     * 本回合我方已对每个敌方座位出手的次数（按座位下标索引）。
     * 暖二连 / 冷四连的接力账本：第二个出手的人据此判断「队友这一波已经在打谁」，
     * 而不是把上个回合的投入算成本回合的进度。
     */
    teamCommitment: number[]
}

export function analyzeStrategy(state: GameState, playerId: string): StrategyView {
    const faction = state.players[playerId]?.faction
    const seats = state.generals.map((g, index) => ({ g, index }))
    const enemies = seats.filter((e) => e.g.alive && e.g.faction !== faction)
    const allies = seats.filter((e) => e.g.alive && e.g.faction === faction)
    const pressure = seats.map(() => 0)
    const ourHits = new Map<number, number>()
    let enemyPlays = 0

    // 同名的两名武将无法从日志文本判定归属。宁可少算，也不要把 A 的出手算到 B 头上：
    // 错配的集火目标比少一条证据更坏，前者会直接改掉本回合的打法。
    const nameCounts = new Map<string, number>()
    for (const seat of seats) {
        const name = nameOf(seat.g)
        nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1)
    }
    const ambiguousSeat = (index: number | undefined): boolean => {
        if (index === undefined) return true
        const g = state.generals[index]
        return !g || (nameCounts.get(nameOf(g)) ?? 0) > 1
    }

    // 读结构化事件而不是自己解析中文文案：文案改字（“使用了”→“使用”）时
    // 这里不会静默失效，解析口径只有 log-meta 一处。
    // trusted = 这条日志自带座位（引擎写入时就知道了）；只有退回推断的那些，
    // 座位是拿名字反查的，才需要下面的歧义检查。
    const events: Array<{ meta: LogMeta; trusted: boolean }> = []
    const floor = Math.max(0, state.log.length - STRATEGY_SCAN_LIMIT)
    for (let i = state.log.length - 1; i >= floor && events.length < STRATEGY_EVENT_WINDOW; i--) {
        const entry = state.log[i]
        const meta = entry.meta ?? inferLogMeta(state, entry.text)
        if (meta?.visual === 'use' || meta?.visual === 'damage') {
            events.push({ meta, trusted: !!entry.meta })
        }
    }
    events.reverse()
    // 旧日志（在线对局的历史记录）可能没有 round；此时退回旧口径，
    // 不把集火接力一刀切掉。
    const currentRound = state.roundState?.roundNumber
    const hasRoundInfo = events.some((e) => e.meta.round !== undefined)

    for (const { meta, trusted } of events) {
        const usable = (seat: number): boolean => trusted || !ambiguousSeat(seat)
        const sameRound = !hasRoundInfo || (currentRound !== undefined && meta.round === currentRound)
        if (meta.visual === 'damage') {
            // 伤害行不带来源，按“我方挨打”计入压力
            for (const seat of meta.targetSeats ?? []) {
                if (!usable(seat)) continue
                if (state.generals[seat]?.alive && state.generals[seat].faction === faction) {
                    pressure[seat] += 2
                }
            }
            continue
        }
        const actor = meta.actorSeat
        if (actor === undefined) continue
        if (!usable(actor)) continue
        const actorFaction = state.generals[actor].faction
        if (actorFaction === faction) {
            // 集火接力只看本回合：上回合打过的人不算「队友这一波已经在打」。
            // 否则暖二连/冷四连的第二个出手者会把上个回合的投入当成本回合的进度，
            // 一直叠同一个目标而不去补刀。
            if (!sameRound) continue
            for (const seat of meta.targetSeats ?? []) {
                if (!usable(seat)) continue
                if (state.generals[seat]?.faction !== faction) {
                    ourHits.set(seat, (ourHits.get(seat) ?? 0) + 1)
                }
            }
            continue
        }
        enemyPlays += 1
        for (const seat of meta.targetSeats ?? []) {
            if (!usable(seat)) continue
            if (state.generals[seat]?.faction === faction) pressure[seat] += 1
        }
    }

    // 集火：与出牌层共用 enemyRankScore（完整嘲讽值 > 已受伤 > 手牌少 > 卖血将打折）
    const finishFirst = experimentOn(faction, 'focus_finish_first', false)
    const focusScore = (e: { g: GeneralView; index: number }): number =>
        enemyRankScore(e.g, {
            taunt: tauntScore(tauntVector(state, e.g)),
            hits: ourHits.get(e.index) ?? 0,
            finishFirst,
        })
    let focusIndex = -1
    let focusBest = -Infinity
    for (const enemy of enemies) {
        const score = focusScore(enemy)
        if (score > focusBest) {
            focusBest = score
            focusIndex = enemy.index
        }
    }
    if (finishFirst && focusIndex >= 0 && state.generals[focusIndex]?.hp <= 1
        && !isLordRole(state.generals[focusIndex]?.seatRole)) {
        noteExperiment('focus_finish_first')
    }

    // 对手的核心：体力和手牌撑起来的那个；流派按牌差/特殊视为资源核心
    const carryScore = (e: { g: GeneralView; index: number }): number => {
        const category = archetypeOf(e.g.generalId)?.category
        return e.g.hp * 3 + e.g.hand.length * 2 +
            (category === '牌差' || category === '特殊' ? 8 : 0) +
            (isLordRole(e.g.seatRole) ? 4 : 0)
    }
    let enemyCarryIndex = -1
    let carryBest = -Infinity
    for (const enemy of enemies) {
        const score = carryScore(enemy)
        if (score > carryBest) {
            carryBest = score
            enemyCarryIndex = enemy.index
        }
    }

    let pressureIndex = -1
    let pressureBest = 0
    for (const ally of allies) {
        if (pressure[ally.index] > pressureBest) {
            pressureBest = pressure[ally.index]
            pressureIndex = ally.index
        }
    }

    // 对手在攒牌：平均手牌偏多，但近期几乎没出手
    const enemyHandAvg = enemies.length > 0
        ? enemies.reduce((sum, e) => sum + e.g.hand.length, 0) / enemies.length
        : 0
    const enemySaving = enemies.length > 0 && enemyHandAvg >= 2.5 && enemyPlays <= 1

    return {
        focusIndex, pressure, pressureIndex, enemyCarryIndex, enemySaving,
        teamCommitment: seats.map((_, index) => ourHits.get(index) ?? 0),
    }
}
