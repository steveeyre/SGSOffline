/**
 * 逐武将的自对弈计量（欢乐成双 / 统率三军的武将标签校准用）。
 *
 * 口径与 `docs/design/data-position-score.md` 的十维能力向量对齐：
 *   - 自己手牌的净增，回合内计 A（`inNet`），回合外计 R（`outNet`）；
 *   - 给队友的牌 / 令队友摸的牌只计 G（`assist`），不计入自己的 A/R；
 *   - 获得敌方牌同时计入自己的 A/R 与 C（控制）；
 *   - 摸 N 弃 N、交换手牌这类净 0 转换不计。
 *
 * 实现方式：在 `syncCardState` 的入口做一次「动作前后牌区差集」，
 * 只对变化的部分分类，不逐技能挂钩；伤害/回复/击杀走 `combat-stats` 的统一入口。
 * 牌堆来源依赖 `combat-stats` 的摸牌归属（摸牌阶段保底 2 张与牌本身效果会被排除）。
 */
import type { GameState, GeneralInstance } from 'sgsoffline-shared'
import { TurnPhase } from 'sgsoffline-shared'
import { peekDeckDrawInfo } from './combat-stats'

export interface GeneralMetric {
    seat: number
    generalId: string
    name: string
    faction: string
    /** 自身技能/装备从牌堆获得的牌（已排除摸牌阶段保底 2 张与牌本身效果） */
    selfDrawIn: number
    selfDrawOut: number
    /** 令队友摸牌（归因给当时行动的角色） */
    assistIn: number
    assistOut: number
    /** 从弃牌堆取回 / 从武将牌上收回 */
    recoverIn: number
    recoverOut: number
    /** 从敌方牌区获得 */
    takeIn: number
    takeOut: number
    /** 交给队友 */
    giveAllyIn: number
    giveAllyOut: number
    /** 交给敌方 */
    giveEnemy: number
    /** 被敌方拿走 */
    lostToEnemyIn: number
    lostToEnemyOut: number
    /** 控制：从敌方获得牌 + 由本将弃置的敌方牌（日志补充） */
    controlIn: number
    controlOut: number
    /** 使用/弃置进弃牌堆的牌数（行动量，不参与牌差） */
    spentIn: number
    spentOut: number
    /** 弃牌阶段被迫弃掉的牌（冲减当月牌差） */
    discardIn: number
    discardOut: number
    /** 主动/被动技能发动次数（日志结构化字段） */
    skillUses: number
    skillNames: Record<string, number>
    /** 造成的伤害（含对队友，正常为 0） */
    damageIn: number
    damageOut: number
    damageToEnemyIn: number
    damageToEnemyOut: number
    kills: number
    damageTakenIn: number
    damageTakenOut: number
    /** 自身回复的体力 / 为队友回复的体力（后者归因给当时行动的角色） */
    healingSelfIn: number
    healingSelfOut: number
    healingAllyIn: number
    healingAllyOut: number
    /** 自己行动的回合数 */
    ownTurns: number
    survived: boolean
    hpAtEnd: number
    maxHp: number
}

interface Snapshot {
    areas: Map<number, Set<string>>
    discard: Set<string>
    deck: Set<string>
    pile: Map<string, number>
}

interface MetricState {
    ledgers: GeneralMetric[]
    snapshot: Snapshot | null
    lastTurnSerial: number | null
    /** 已经按日志结算过一次技能计数，避免重复扫 */
    logScanned: number
}

const metrics = new WeakMap<GameState, MetricState>()
/** 弃牌阶段被迫弃掉的张数：由 handleDiscard 标记，下一次牌区同步时冲减牌差 */
const pendingDiscard = new WeakMap<GameState, Map<number, number>>()

function blankLedger(general: GeneralInstance, seat: number): GeneralMetric {
    return {
        seat,
        generalId: general.generalId,
        name: general.generalId,
        faction: general.faction,
        selfDrawIn: 0, selfDrawOut: 0,
        assistIn: 0, assistOut: 0,
        recoverIn: 0, recoverOut: 0,
        takeIn: 0, takeOut: 0,
        giveAllyIn: 0, giveAllyOut: 0,
        giveEnemy: 0,
        lostToEnemyIn: 0, lostToEnemyOut: 0,
        controlIn: 0, controlOut: 0,
        spentIn: 0, spentOut: 0,
        discardIn: 0, discardOut: 0,
        skillUses: 0,
        skillNames: {},
        damageIn: 0, damageOut: 0,
        damageToEnemyIn: 0, damageToEnemyOut: 0,
        kills: 0,
        damageTakenIn: 0, damageTakenOut: 0,
        healingSelfIn: 0, healingSelfOut: 0,
        healingAllyIn: 0, healingAllyOut: 0,
        ownTurns: 0,
        survived: false,
        hpAtEnd: 0,
        maxHp: general.maxHp,
    }
}

function areaIds(general: GeneralInstance): Set<string> {
    const ids = new Set<string>(general.hand.map((card) => card.id))
    for (const card of Object.values(general.equip ?? {})) {
        if (card) ids.add((card as { id: string }).id)
    }
    return ids
}

function snapshotOf(state: GameState): Snapshot {
    const areas = new Map<number, Set<string>>()
    state.generals.forEach((general, index) => areas.set(index, areaIds(general)))
    const pile = new Map<string, number>()
    state.generals.forEach((general, index) => {
        for (const card of general.generalPile ?? []) pile.set(card.id, index)
    })
    return {
        areas,
        discard: new Set(state.discard.map((card) => card.id)),
        deck: new Set(state.deck.map((card) => card.id)),
        pile,
    }
}

function ownerIn(snapshot: Snapshot, id: string): number {
    for (const [index, ids] of snapshot.areas) {
        if (ids.has(id)) return index
    }
    return -1
}

function ensure(state: GameState): MetricState {
    let entry = metrics.get(state)
    if (!entry) {
        entry = {
            ledgers: state.generals.map((general, index) => blankLedger(general, index)),
            snapshot: null,
            lastTurnSerial: null,
            logScanned: 0,
        }
        metrics.set(state, entry)
    }
    return entry
}

/** 开局（发完初始手牌、结算完“游戏开始时”技能）调用：把当前牌区记为基线 */
export function resetGeneralMetrics(state: GameState): void {
    const entry = ensure(state)
    entry.ledgers = state.generals.map((general, index) => blankLedger(general, index))
    entry.snapshot = snapshotOf(state)
    entry.lastTurnSerial = state.turnSerial ?? null
    entry.logScanned = 0
}

/** 按日志结构化字段补算技能发动次数（只读 meta，不解析文案） */
function scanSkills(state: GameState, entry: MetricState): void {
    for (let i = entry.logScanned; i < state.log.length; i++) {
        const meta = state.log[i]?.meta
        if (!meta?.skillName || meta.actorSeat === undefined) continue
        // 明细行（【角色】【技能】…）只是同一次发动的结算过程，不重复计数
        if (meta.skillDetail) continue
        const ledger = entry.ledgers[meta.actorSeat]
        if (!ledger) continue
        ledger.skillUses += 1
        ledger.skillNames[meta.skillName] = (ledger.skillNames[meta.skillName] ?? 0) + 1
    }
    entry.logScanned = state.log.length
}

/** 弃牌阶段开始弃牌时调用：标记“这些牌是被迫弃掉的”，与出牌消耗区分 */
export function noteDiscardPhaseCards(state: GameState, general: GeneralInstance, count: number): void {
    if (count <= 0) return
    const seat = state.generals.indexOf(general)
    if (seat < 0) return
    let map = pendingDiscard.get(state)
    if (!map) {
        map = new Map()
        pendingDiscard.set(state, map)
    }
    map.set(seat, (map.get(seat) ?? 0) + count)
}

/** 每个动作结算后由 `syncCardState` 调用一次 */
export function syncGeneralMetrics(state: GameState, activeIdx: number = state.activeGeneralIndex): void {
    const entry = ensure(state)
    if (!entry.snapshot) {
        entry.snapshot = snapshotOf(state)
        entry.lastTurnSerial = state.turnSerial ?? null
        scanSkills(state, entry)
        return
    }

    // 回合计数：turnSerial 每次换人行动只增一次
    const serial = state.turnSerial ?? null
    if (serial !== null && serial !== entry.lastTurnSerial) {
        entry.lastTurnSerial = serial
        const active = state.generals[state.activeGeneralIndex]
        if (active && entry.ledgers[state.activeGeneralIndex]) entry.ledgers[state.activeGeneralIndex].ownTurns += 1
    }

    const prev = entry.snapshot
    const cur = snapshotOf(state)
    entry.snapshot = cur
    scanSkills(state, entry)

    const active = activeIdx >= 0 ? state.generals[activeIdx] : undefined
    const activeFaction = active?.faction

    for (let seat = 0; seat < state.generals.length; seat++) {
        const ledger = entry.ledgers[seat]
        if (!ledger) continue
        const ownTurn = activeIdx === seat
        const before = prev.areas.get(seat) ?? new Set<string>()
        const after = cur.areas.get(seat) ?? new Set<string>()

        for (const id of after) {
            if (before.has(id)) continue
            const from = ownerIn(prev, id)
            if (from >= 0 && from !== seat) {
                const fromGeneral = state.generals[from]
                const ally = fromGeneral && fromGeneral.faction === state.generals[seat].faction
                if (ally) {
                    // 给队友的牌只计 G（配合供给），不计自己的 A/R
                    const giver = entry.ledgers[from]
                    if (giver) {
                        if (activeIdx === from) giver.giveAllyIn += 1
                        else giver.giveAllyOut += 1
                    }
                } else {
                    if (ownTurn) { ledger.takeIn += 1; ledger.controlIn += 1 } else { ledger.takeOut += 1; ledger.controlOut += 1 }
                    const loser = entry.ledgers[from]
                    if (loser) {
                        if (activeIdx === from) loser.lostToEnemyIn += 1
                        else loser.lostToEnemyOut += 1
                    }
                }
                continue
            }
            if (prev.pile.has(id)) continue
            if (prev.discard.has(id)) {
                if (ownTurn) ledger.recoverIn += 1
                else ledger.recoverOut += 1
                continue
            }
            if (prev.deck.has(id)) {
                const info = peekDeckDrawInfo(state, id)
                // 摸牌阶段保底 2 张、牌本身效果（无中生有/五谷丰登）不算牌差
                if (info?.base || info?.cause === 'card') continue
                if (activeIdx >= 0 && activeIdx !== seat && activeFaction === state.generals[seat].faction) {
                    // 队友技能令其摸牌：计入发起者的配合供给，而不是被摸者的回合内牌差
                    const helper = entry.ledgers[activeIdx]
                    if (helper) {
                        if (state.activeGeneralIndex === activeIdx) helper.assistIn += 1
                        else helper.assistOut += 1
                    }
                } else if (ownTurn) {
                    ledger.selfDrawIn += 1
                } else {
                    ledger.selfDrawOut += 1
                }
                continue
            }
            // 未知来源：虚拟牌/新建牌，不计牌差
        }

        for (const id of before) {
            if (after.has(id)) continue
            if (ownerIn(cur, id) >= 0) continue // 转给他人：由接收方的 added 分支记账
            if (cur.deck.has(id)) continue // 放回牌堆（观星等），不计净损失
            if (cur.pile.has(id)) continue // 置于武将牌上，暂不计
            if (cur.discard.has(id)) {
                // 弃牌阶段被迫弃掉的牌算真正的牌差损失；出牌阶段把牌打进弃牌堆是“把牌换成效果”
                const pending = pendingDiscard.get(state)
                const remaining = pending?.get(seat) ?? 0
                if (remaining > 0) {
                    pending?.set(seat, remaining - 1)
                    if (ownTurn) ledger.discardIn += 1
                    else ledger.discardOut += 1
                } else if (state.turnPhase === TurnPhase.DISCARD) {
                    if (ownTurn) ledger.discardIn += 1
                    else ledger.discardOut += 1
                } else if (ownTurn) {
                    ledger.spentIn += 1
                } else {
                    ledger.spentOut += 1
                }
                continue
            }
            // 移出游戏：不计
        }
    }
}

function seatOf(state: GameState, general: GeneralInstance | null | undefined): number {
    if (!general) return -1
    return state.generals.indexOf(general)
}

/** 实际扣减体力后调用（由 combat-stats.recordDamage 统一转发） */
export function noteGeneralDamage(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    amount: number,
): void {
    if (amount <= 0) return
    const entry = ensure(state)
    const targetSeat = seatOf(state, target)
    const attackerSeat = seatOf(state, attacker)
    const ownFor = (seat: number) => state.activeGeneralIndex === seat
    if (targetSeat >= 0) {
        const ledger = entry.ledgers[targetSeat]
        if (ledger) {
            if (ownFor(targetSeat)) ledger.damageTakenIn += amount
            else ledger.damageTakenOut += amount
        }
    }
    if (!attacker || attackerSeat < 0) return
    const ledger = entry.ledgers[attackerSeat]
    if (!ledger) return
    if (ownFor(attackerSeat)) {
        ledger.damageIn += amount
        if (attacker.faction !== target.faction) ledger.damageToEnemyIn += amount
    } else {
        ledger.damageOut += amount
        if (attacker.faction !== target.faction) ledger.damageToEnemyOut += amount
    }
}

/** 实际回复体力后调用 */
export function noteGeneralHeal(
    state: GameState,
    target: GeneralInstance | null | undefined,
    amount: number,
): void {
    if (!target || amount <= 0) return
    const entry = ensure(state)
    const targetSeat = seatOf(state, target)
    if (targetSeat < 0) return
    const activeIdx = state.activeGeneralIndex
    const active = activeIdx >= 0 ? state.generals[activeIdx] : undefined
    const inOwnTurn = activeIdx === targetSeat
    const byAlly = !!active && activeIdx !== targetSeat && active.faction === target.faction
    if (byAlly) {
        const helper = entry.ledgers[activeIdx]
        if (helper) {
            if (inOwnTurn) helper.healingAllyIn += amount
            else helper.healingAllyOut += amount
        }
        return
    }
    const ledger = entry.ledgers[targetSeat]
    if (!ledger) return
    if (inOwnTurn) ledger.healingSelfIn += amount
    else ledger.healingSelfOut += amount
}

/** 击杀结算后调用 */
export function noteGeneralKill(
    state: GameState,
    killer: GeneralInstance | null,
    target: GeneralInstance,
): void {
    if (!killer || killer === target || killer.faction === target.faction) return
    const entry = ensure(state)
    const seat = seatOf(state, killer)
    if (seat < 0) return
    const ledger = entry.ledgers[seat]
    if (ledger) ledger.kills += 1
}

/** 终局快照：存活、体力、姓名 */
export function finishGeneralMetrics(state: GameState): GeneralMetric[] {
    const entry = ensure(state)
    scanSkills(state, entry)
    state.generals.forEach((general, index) => {
        const ledger = entry.ledgers[index]
        if (!ledger) return
        ledger.generalId = general.generalId
        ledger.faction = general.faction
        ledger.survived = general.alive
        ledger.hpAtEnd = general.hp
        ledger.maxHp = general.maxHp
    })
    return entry.ledgers.map((ledger) => ({ ...ledger, skillNames: { ...ledger.skillNames } }))
}

/** 只读快照，供批量入口落盘 */
export function readGeneralMetrics(state: GameState): GeneralMetric[] {
    const entry = ensure(state)
    return entry.ledgers.map((ledger) => ({ ...ledger, skillNames: { ...ledger.skillNames } }))
}
