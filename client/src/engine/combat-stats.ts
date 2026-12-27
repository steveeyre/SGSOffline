import { BattleSideStats, BattleSeatStats, BattleStats, Card, Faction, GameState, GeneralInstance, LogMeta } from 'sgsoffline-shared'
import { finishGeneralMetrics, noteGeneralDamage, noteGeneralHeal, noteGeneralKill } from './general-metrics'

/**
 * 逐座位权威累计：与阵营统计在同一个记录点累加，不靠牌区快照差分，
 * 避免武将一回合内多次摸牌/用牌时座位指标漏记。
 * 只记录与阵营统计同口径的字段；未触碰的字段在生成快照时用 general-metrics 兜底。
 */
type SeatLedger = Partial<Omit<BattleSeatStats, 'seat'>>

/** 座位账本存放在 state.battleStats.seatLedger，随 Worker 克隆/存档一起序列化 */
function seatLedgerOf(state: GameState, general: GeneralInstance | null | undefined): SeatLedger | null {
    if (!general) return null
    const seat = state.generals.indexOf(general)
    if (seat < 0) return null
    const stats = ensureBattleStats(state)
    if (!stats.seatLedger) stats.seatLedger = {}
    let ledger = stats.seatLedger[seat]
    if (!ledger) {
        ledger = {}
        stats.seatLedger[seat] = ledger
    }
    return ledger
}

function addSeat(ledger: SeatLedger | null, key: keyof Omit<BattleSeatStats, 'seat'>, amount: number): void {
    if (!ledger || amount <= 0) return
    ledger[key] = (ledger[key] ?? 0) + amount
}

/** 结算页高光/评分使用的逐座位快照：权威累加 + general-metrics 兜底 */
export function seatStatsSnapshot(state: GameState): Record<number, BattleSeatStats> {
    const out: Record<number, BattleSeatStats> = {}
    for (const m of finishGeneralMetrics(state)) {
        out[m.seat] = {
            seat: m.seat,
            kills: m.kills,
            damageToEnemy: m.damageToEnemyIn + m.damageToEnemyOut,
            healing: m.healingSelfIn + m.healingSelfOut + m.healingAllyIn + m.healingAllyOut,
            assists: m.assistIn + m.assistOut,
            selfDraws: m.selfDrawIn + m.selfDrawOut,
            skillUses: m.skillUses,
        }
    }
    for (const [seatKey, ledger] of Object.entries(ensureBattleStats(state).seatLedger ?? {})) {
        const seat = Number(seatKey)
        const base = out[seat] ?? {
            seat,
            kills: 0,
            damageToEnemy: 0,
            healing: 0,
            assists: 0,
            selfDraws: 0,
            skillUses: 0,
        }
        out[seat] = {
            ...base,
            ...(ledger.kills !== undefined ? { kills: ledger.kills } : {}),
            ...(ledger.damageToEnemy !== undefined ? { damageToEnemy: ledger.damageToEnemy } : {}),
            ...(ledger.healing !== undefined ? { healing: ledger.healing } : {}),
            ...(ledger.assists !== undefined ? { assists: ledger.assists } : {}),
            ...(ledger.selfDraws !== undefined ? { selfDraws: ledger.selfDraws } : {}),
            ...(ledger.skillUses !== undefined ? { skillUses: ledger.skillUses } : {}),
        }
    }
    return out
}

/** 本局战绩累计：赛后结算页读取，结算过程中只累加、不回溯 */
function blankSide(): BattleSideStats {
    return {
        skillUses: 0,
        skillUsesByName: {},
        assists: 0,
        selfDraws: 0,
        damageDealt: 0,
        damageToEnemy: 0,
        kills: 0,
        damageTaken: 0,
        healing: 0,
    }
}

export function ensureBattleStats(state: GameState): BattleStats {
    if (!state.battleStats) {
        state.battleStats = { warm: blankSide(), cool: blankSide() }
    }
    // 旧存档里的战绩没有新版明细字段，读到时补齐
    for (const side of [state.battleStats.warm, state.battleStats.cool]) {
        if (!side.skillUsesByName) side.skillUsesByName = {}
        const legacy = side as BattleSideStats & { draws?: number }
        if (legacy.assists === undefined) legacy.assists = 0
        if (legacy.selfDraws === undefined) legacy.selfDraws = 0
        delete legacy.draws
    }
    return state.battleStats
}

function sideOf(stats: BattleStats, faction: Faction): BattleSideStats {
    return faction === Faction.WARM ? stats.warm : stats.cool
}

/**
 * 不计入「技能发动」的技能。
 *
 * 跋扈是斗地主地主的锁定技，准备阶段必定摸一张牌，每回合都触发；
 * 把它算进发动次数，结算页的「技能发动」会凭空多出十几二十次，
 * 玩家看不出这些数字里哪些是自己的操作。它仍会写进日志，只是不进统计。
 */
const STATS_EXEMPT_SKILLS = new Set(['跋扈'])

/** 实际扣减体力后调用：amount 为生效伤害值 */
export function recordDamage(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    amount: number,
): void {
    if (amount <= 0) return
    const stats = ensureBattleStats(state)
    sideOf(stats, target.faction).damageTaken += amount
    noteGeneralDamage(state, attacker, target, amount)
    if (!attacker) return
    const atkStats = sideOf(stats, attacker.faction)
    atkStats.damageDealt += amount
    if (attacker.faction !== target.faction) {
        atkStats.damageToEnemy += amount
        addSeat(seatLedgerOf(state, attacker), 'damageToEnemy', amount)
    }
}

/** 实际回复体力后调用 */
export function recordHeal(state: GameState, target: GeneralInstance | null | undefined, amount: number): void {
    if (!target || amount <= 0) return
    sideOf(ensureBattleStats(state), target.faction).healing += amount
    const active = state.generals[state.activeGeneralIndex]
    const healer = active && active !== target && active.faction === target.faction ? active : target
    addSeat(seatLedgerOf(state, healer), 'healing', amount)
    noteGeneralHeal(state, target, amount)
}

/** 由其他阵营击杀时给击杀者记一次 */
export function recordKill(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
): void {
    if (!attacker || attacker === target || attacker.faction === target.faction) return
    sideOf(ensureBattleStats(state), attacker.faction).kills += 1
    addSeat(seatLedgerOf(state, attacker), 'kills', 1)
    noteGeneralKill(state, attacker, target)
}

/**
 * 单个（阵营，技能名）的计数证据。
 *
 * - activated：该技能出现过“明确发动/显式钩子”，其后的明细日志只是同一次发动的分步，不再计数；
 * - details：纯明细累计到下一次明确发动前的临时计数，遇到明确发动时回滚；
 * - hookPending：统一钩子刚记过一次发动，紧随其后的那条「发动【技能】」是重复文案；
 * - hookedTurn：本回合这个技能已经由钩子记过发动——同回合后续任何「发动【技能】」文案都不再计数。
 *   顺序无关：钩子的文案被别的日志插队时也不会重复计数（强易/仁德这类“发动后还要交牌”的技能就靠它）。
 */
type SkillEvidence = { activated: boolean; details: number; hookPending: boolean; hookedTurn?: number }
const skillEvidence = new WeakMap<GameState, Map<string, SkillEvidence>>()

function evidenceOf(state: GameState, faction: Faction, seat: number | undefined, skillName: string): SkillEvidence {
    let bag = skillEvidence.get(state)
    if (!bag) {
        bag = new Map()
        skillEvidence.set(state, bag)
    }
    // 按「阵营 + 座位 + 技能名」分桶：同一边可能同时有同名技能的两个武将（关羽 / 界关羽），
    // 只按技能名分桶会让一个人的发动把另一个人的文案一起压掉。
    const key = `${faction}|${seat ?? 'na'}|${skillName}`
    let evidence = bag.get(key)
    if (!evidence) {
        evidence = { activated: false, details: 0, hookPending: false }
        bag.set(key, evidence)
    }
    return evidence
}

/**
 * 这次打点来自哪个入口：
 * - `active`：主动技入口 `handleUseSkill`（出牌阶段点技能按钮）；
 * - `confirm`：`SKILL_ACTIVATE_CONFIRM` 确认型技能的确认动作（含主动技发起后自带的同 id 二次确认）；
 * - `pick`：选牌/选目标的后续步骤里补记的发动（如 SP伏皇后【密图】）。
 * 主动技先 `active` 打点、处理器再推一条同 `skillId` 的确认询问时，确认也会打一次点——
 * 那是同一次发动的两步，对账器按 origin 去重。
 */
export type SkillUseOrigin = 'active' | 'confirm' | 'pick' | 'other'

/**
 * 「一次技能真正发动」的观察者。`noteSkillUsed` 每次打点时同步通知，
 * 返回的函数在本次发动被撤销（`undoSkillUsed`）时调用——比如主动技实现校验失败退回。
 * 离线规则对账器（rule-reconciler.ts）订阅它：日志行数不等于发动次数，
 * 一次发动可能写多条「发动【X】」文案，真正发动只有这里一处。
 */
export type SkillUseListener = (
    state: GameState,
    actor: GeneralInstance,
    skillName: string,
    origin: SkillUseOrigin,
) => (() => void) | void

const skillUseListeners: SkillUseListener[] = []

export function addSkillUseListener(listener: SkillUseListener): void {
    if (!skillUseListeners.includes(listener)) skillUseListeners.push(listener)
}

/**
 * 技能发动的统一钩子。
 *
 * 技能在“真正发动”的那一刻显式调用（主动技入口、确认型技能入口，或技能实现内部），
 * 记一次发动并接管这次发动的计数：紧随其后的「发动【技能】」被跳过，其余明细一律忽略。
 * 没接钩子的技能仍走日志推断，两条路径互不干扰。
 */
export function noteSkillUsed(
    state: GameState,
    actor: GeneralInstance | undefined,
    skillName: string | undefined,
    origin: SkillUseOrigin = 'other',
): (() => void) | undefined {
    if (!actor || !skillName) return undefined
    // 观察者在统计豁免判断之前通知：对账只看「是否真的发动」，与战绩是否统计无关
    const listenerUndos = skillUseListeners.map((cb) => cb(state, actor, skillName, origin))
    const undoListeners = () => {
        for (const undo of listenerUndos) undo?.()
    }
    if (STATS_EXEMPT_SKILLS.has(skillName)) return undoListeners
    const evidence = evidenceOf(state, actor.faction, state.generals.indexOf(actor), skillName)
    const side = sideOf(ensureBattleStats(state), actor.faction)
    const prev = { activated: evidence.activated, details: evidence.details, hookPending: evidence.hookPending, hookedTurn: evidence.hookedTurn }
    side.skillUses += 1
    side.skillUsesByName[skillName] = (side.skillUsesByName[skillName] ?? 0) + 1
    addSeat(seatLedgerOf(state, actor), 'skillUses', 1)
    evidence.activated = true
    evidence.details = 0
    evidence.hookPending = true
    evidence.hookedTurn = state.turnSerial
    // 调用方在技能真正执行前打点（好让技能内部的「发动【技能】」被识别为同一次），
    // 执行报错时用它把这一次撤掉
    return () => {
        side.skillUses = Math.max(0, side.skillUses - 1)
        const left = (side.skillUsesByName[skillName] ?? 1) - 1
        if (left > 0) side.skillUsesByName[skillName] = left
        else delete side.skillUsesByName[skillName]
        const seatLedger = seatLedgerOf(state, actor)
        if (seatLedger && seatLedger.skillUses) seatLedger.skillUses = Math.max(0, seatLedger.skillUses - 1)
        evidence.activated = prev.activated
        evidence.details = prev.details
        evidence.hookPending = prev.hookPending
        evidence.hookedTurn = prev.hookedTurn
        undoListeners()
    }
}

/** 技能真正发动时累加；“可发动”询问不会生成 skillName */
export function recordSkillMeta(state: GameState, meta: LogMeta): void {
    if (!meta.skillName || meta.actorSeat === undefined) return
    if (STATS_EXEMPT_SKILLS.has(meta.skillName)) return
    const owner = state.generals[meta.actorSeat]
    if (!owner) return
    const evidence = evidenceOf(state, owner.faction, meta.actorSeat, meta.skillName)
    const side = sideOf(ensureBattleStats(state), owner.faction)

    if (meta.skillDetail) {
        if (evidence.activated) return
        const prev = state.log[state.log.length - 2]?.meta
        if (prev?.skillDetail && prev.actorSeat === meta.actorSeat && prev.skillName === meta.skillName) return
        evidence.details += 1
        side.skillUses += 1
        side.skillUsesByName[meta.skillName] = (side.skillUsesByName[meta.skillName] ?? 0) + 1
        addSeat(seatLedgerOf(state, owner), 'skillUses', 1)
        return
    }

    // 本回合这个技能已经由钩子记过一次：同回合的「发动【技能】」文案都只是那一次的分步，
    // 顺序无关（钩子文案被别的日志插队时也不会被重复计一次）。
    // turnSerial 在部分夹局里是 undefined，这里必须两个都已知才判，否则会把一切文案都吞掉。
    if (evidence.hookedTurn !== undefined && evidence.hookedTurn === state.turnSerial) {
        evidence.hookPending = false
        return
    }
    // 钩子刚记过这一次：紧随其后的「发动【技能】」只是同一次发动的文案
    if (evidence.hookPending) {
        evidence.hookPending = false
        return
    }
    if (!evidence.activated) {
        evidence.activated = true
        if (evidence.details > 0) {
            side.skillUses = Math.max(0, side.skillUses - evidence.details)
            const counted = (side.skillUsesByName[meta.skillName] ?? 0) - evidence.details
            if (counted > 0) side.skillUsesByName[meta.skillName] = counted
            else delete side.skillUsesByName[meta.skillName]
            evidence.details = 0
        }
    }
    side.skillUses += 1
    side.skillUsesByName[meta.skillName] = (side.skillUsesByName[meta.skillName] ?? 0) + 1
    addSeat(seatLedgerOf(state, owner), 'skillUses', 1)
}

/**
 * 摸牌归属：牌堆摸出的牌先记 id 与来源，落到某名角色手牌时再结算。
 * - 摸牌阶段保底 2 张：base，不计入过牌/补牌；
 * - 牌本身的效果（无中生有、五谷丰登、铁索连环重铸、卜算）：cause='card'，不计入；
 * - 武将能力挑出来的未知牌（观星、恂恂把某几张留在牌堆顶再摸到）：skill=true，**计入**过牌，
 *   即使它正好落在摸牌阶段的保底两张里——那两张是诸葛亮挑的，不是系统发的；
 * - 其余牌堆摸牌落入某方手牌：
 *   - 由该方其他角色（当前回合角色）技能带来 → 补牌；
 *   - 自己技能摸到 → 过牌。
 * 获得/抢夺来的牌不会经过牌堆记录，因此不会被算成过牌。
 */
export type DeckDrawInfo = { base?: boolean; cause?: 'card'; skill?: boolean }
const drawnCardInfo = new WeakMap<GameState, Map<string, DeckDrawInfo>>()

export function exportDeckDrawInfo(state: GameState): Array<[string, DeckDrawInfo]> {
    return [...(drawnCardInfo.get(state) ?? new Map<string, DeckDrawInfo>())]
        .map(([id, info]) => [id, { ...info }])
}

export function importDeckDrawInfo(state: GameState, entries: Array<[string, DeckDrawInfo]> | null | undefined): void {
    drawnCardInfo.set(state, new Map((entries ?? []).map(([id, info]) => [id, { ...info }])))
}

export function noteDeckDraws(
    state: GameState,
    cards: Card[],
    info: DeckDrawInfo = {},
): void {
    if (cards.length === 0) return
    let map = drawnCardInfo.get(state)
    if (!map) {
        map = new Map<string, DeckDrawInfo>()
        drawnCardInfo.set(state, map)
    }
    // 合并而不是覆盖：同一张牌可能先被技能标过（观星置顶），再被摸牌阶段标成 base。
    // 覆盖会让「技能挑出来的牌」在保底标记那一步丢掉 skill 记号。
    for (const card of cards) map.set(card.id, { ...map.get(card.id), ...info })
}

/**
 * 只读查询一张牌是否来自牌堆、以及是否属于基础摸牌/牌本身效果。
 * 逐武将计量要在 `claimDeckDraws` 之前读它，且不能把记录消费掉。
 */
export function peekDeckDrawInfo(state: GameState, id: string): DeckDrawInfo | undefined {
    return drawnCardInfo.get(state)?.get(id)
}

export interface DeckDrawClaim {
    /** 自身技能过牌 */
    selfDraws: number
    /** 令队友摸牌 */
    assists: number
    /** 本次确认属于牌堆摸到的牌，供“交给队友”去重 */
    deckIds: Set<string>
}

/**
 * 手牌新增时调用：结算其中来自牌堆的牌，并按来源分到过牌/补牌。
 * 当前回合角色与摸牌角色同阵营且不是本人时，视为队友技能带来的补牌。
 */
export function claimDeckDraws(
    state: GameState,
    owner: GeneralInstance,
    addedIds: string[],
): DeckDrawClaim {
    const result: DeckDrawClaim = { selfDraws: 0, assists: 0, deckIds: new Set() }
    const map = drawnCardInfo.get(state)
    if (!map || addedIds.length === 0) return result
    const active = state.generals[state.activeGeneralIndex]
    for (const id of addedIds) {
        const info = map.get(id)
        if (!info) continue
        map.delete(id)
        result.deckIds.add(id)
        // 技能挑出来的牌（观星 / 恂恂）优先算过牌，哪怕它同时带着摸牌阶段的 base 标记
        if (!info.skill && (info.base || info.cause === 'card')) continue
        if (active?.alive && active.faction === owner.faction && active !== owner) result.assists += 1
        else result.selfDraws += 1
    }
    return result
}

export function recordDraws(
    state: GameState,
    owner: GeneralInstance,
    selfDraws: number,
    assists: number,
): void {
    if (selfDraws <= 0 && assists <= 0) return
    const side = sideOf(ensureBattleStats(state), owner.faction)
    if (selfDraws > 0) {
        side.selfDraws += selfDraws
        addSeat(seatLedgerOf(state, owner), 'selfDraws', selfDraws)
    }
    if (assists > 0) {
        side.assists += assists
        const active = state.generals[state.activeGeneralIndex]
        const helper = active && active !== owner && active.faction === owner.faction ? active : owner
        addSeat(seatLedgerOf(state, helper), 'assists', assists)
    }
}
