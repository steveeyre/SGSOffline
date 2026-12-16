/**
 * P0 战术基准：最佳动作是否进入 AI 的真实候选表。
 *
 * 只读测量，不改默认行为。关闭所有前瞻，直接读取 aiPlayOne / aiRespond 的候选轨迹：
 *   - Top-1 / Top-5：按规则最终分排序后，最佳动作是否命中；
 *   - missing：整条候选表都没有最佳动作；
 *   - chosen：AI 实际执行的是否是最佳动作；
 *   - replay：每条候选能否在独立克隆上重放，缺结构化 act 也计入不可重放。
 *
 * 精确残局标签必须让 oracle 动作序列真实驱动到终局；响应标签必须真实完成救援/闪避。
 * 专家标签只证明 oracle 动作能结算，不与精确标签混报。夹具自身无效时退出非零，
 * 低召回只影响门禁结论，不让探针失败。
 *
 * npm run probe:tactical --workspace=client -- --smoke
 * npm run probe:tactical --workspace=client -- --out=../docs/reports/tactical-p0-baseline.json
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName,
    Faction, GamePhase, ResponseType, SeatRole, TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import type { GameState } from 'sgsoffline-shared'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { buildMatch as build, card } from '../harness'
import '../../src/engine/local-ai'
import {
    aiAct, aiPlayOne, aiRespond, takePlayTrace, takeRespondTrace,
} from '../../src/engine/local-ai'
import type { PlayAction } from '../../src/engine/ai-sim'
import { applyPlayAction, cloneGameState } from '../../src/engine/ai-sim'
import {
    checkAndOpenNegateWindow, handleRespond, negateWindowTimeout,
    processAutoExecutePending, setRejectedActionsMuted, takeRejectedActions,
} from '../../src/engine/game-actions'
import { checkGameOver } from '../../src/engine/game-state'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'

type Confidence = 'exact-terminal' | 'expert'
type Phase = 'play' | 'respond'
type Candidate = {
    key: string
    score: number
    final?: number
    chosen?: boolean
    act?: PlayAction | { payload: Record<string, unknown> }
}
type Scenario = {
    id: string
    family: string
    phase: Phase
    confidence: Confidence
    description: string
    state: GameState
    playerId: string
    match: (key: string) => boolean
    oracle: PlayAction[] | Record<string, unknown>
    verify: (state: GameState) => boolean
}
type CaseReport = {
    id: string
    family: string
    phase: Phase
    confidence: Confidence
    valid: boolean
    invalidReason?: string
    candidateCount: number
    top1Hit: boolean
    top5Hit: boolean
    chosenHit: boolean
    missing: boolean
    replayable: number
    replayFailed: number
    missingAct: number
    matchedKeys: string[]
    topKeys: string[]
    chosenKey?: string
}
type Summary = {
    cases: number
    top1Hits: number
    top1Recall: number
    top5Hits: number
    top5Recall: number
    chosenHits: number
    chosenAccuracy: number
    missing: number
    bestActionMissingRate: number
    candidates: number
    meanCandidates: number
    maxCandidates: number
    casesOverFive: number
    replayable: number
    replayFailed: number
    missingAct: number
    notReplayableRate: number
}

const SUITS = [CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND]
const keyIs = (expected: string) => (key: string) => key === expected
const duelCommanders = (state: GameState) => {
    state.generals[0].seatRole = SeatRole.COMMANDER
    state.generals[1].seatRole = SeatRole.COMMANDER
}
const teamCommanders = (state: GameState) => {
    state.generals[0].seatRole = SeatRole.COMMANDER
    state.generals[3].seatRole = SeatRole.COMMANDER
}
const clearHands = (state: GameState) => {
    for (const general of state.generals) general.hand = []
}
const trick = (id: string, name: TrickCardName, suit: CardSuit, rank: number) =>
    card(id, name, suit, rank, CardCategory.TRICK, { trickType: TrickType.INSTANT })
const armor = (id: string) => card(id, EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
    CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
const distractors = (id: string, suit: CardSuit) => [
    trick(`${id}-draw`, TrickCardName.DRAW_TWO, suit, 6),
    armor(`${id}-armor`),
]
const directPlay = (
    id: string,
    family: string,
    description: string,
    selfId: string,
    enemyId: string,
    enemyHp: number,
    hand: any[],
    expected: string,
    oracle: PlayAction[],
    setup?: (state: GameState) => void,
): Scenario => {
    const state = build([selfId], [enemyId], 7100 + Number(id.replace(/\D/g, '').slice(-4) || 0))
    duelCommanders(state)
    clearHands(state)
    state.activeGeneralIndex = 1
    state.turnPhase = TurnPhase.ACTION
    state.generals[0].hp = enemyHp
    state.generals[1].hand = hand
    setup?.(state)
    return {
        id, family, phase: 'play', confidence: 'exact-terminal', description,
        state, playerId: HUMAN_PLAYER_ID, match: keyIs(expected), oracle,
        verify: (after) => {
            const terminal = checkGameOver(after)
            return !after.generals[0].alive && terminal.over && terminal.winnerFaction === Faction.WARM
        },
    }
}

const scenarios: Scenario[] = []
const add = (scenario: Scenario) => scenarios.push(scenario)

// 10 张普通杀 + 5 张属性杀：明牌空手、1 血敌方主帅，结算后必须立即终局。
for (let i = 0; i < 15; i++) {
    const id = `slash-${String(i + 1).padStart(2, '0')}`
    const name = i < 10
        ? BasicCardName.ATTACK
        : i % 2 === 0 ? BasicCardName.FIRE_SLASH : BasicCardName.THUNDER_SLASH
    add(directPlay(id, 'lethal-slash', '1 血空手主帅：杀直接终局',
        i % 3 === 0 ? 'machao' : 'zhangfei', 'caocao', 1, [
            card(`${id}-slash`, name, SUITS[i % 4], 4 + (i % 9)),
            ...distractors(id, SUITS[(i + 1) % 4]),
        ], 'slash', [{ kind: 'card', cardId: `${id}-slash`, targetIndices: [0] }]))
}

for (let i = 0; i < 5; i++) {
    const id = `duel-${i + 1}`
    add(directPlay(id, 'lethal-duel', '1 血空手主帅：决斗直接终局',
        'zhangfei', 'caocao', 1, [
            trick(`${id}-card`, TrickCardName.DUEL, SUITS[i % 4], 7),
            ...distractors(id, SUITS[(i + 1) % 4]),
        ], 'duel', [{ kind: 'card', cardId: `${id}-card`, targetIndices: [0] }]))
}

// 自己保留四种花色，因此即使目标手牌未知，火攻也必有同花色牌可弃。
for (let i = 0; i < 5; i++) {
    const id = `fire-${i + 1}`
    const targetSuit = SUITS[i % 4]
    add(directPlay(id, 'lethal-fire-attack', '1 血主帅：四花色支付保证火攻终局',
        'zhangfei', 'caocao', 1, [
            trick(`${id}-card`, TrickCardName.FIRE_ATTACK, CardSuit.HEART, 3),
            ...SUITS.map((suit, j) => card(`${id}-pay-${j}`, BasicCardName.DODGE, suit, 5 + j)),
        ], 'fire_attack', [{ kind: 'card', cardId: `${id}-card`, targetIndices: [0] }],
        (state) => {
            state.generals[0].hand = [card(`${id}-shown`, BasicCardName.DODGE, targetSuit, 9)]
        }))
}

for (let i = 0; i < 5; i++) {
    for (const [name, expected, responseName] of [
        [TrickCardName.BARBARIANS, 'barbarians', BasicCardName.ATTACK],
        [TrickCardName.ARROWS, 'arrows', BasicCardName.DODGE],
    ] as const) {
        const id = `${expected}-${i + 1}`
        add(directPlay(id, `lethal-${expected}`, `1 血主帅无${responseName === BasicCardName.ATTACK ? '杀' : '闪'}：AOE 终局`,
            'zhangfei', 'caocao', 1, [
                trick(`${id}-card`, name, SUITS[i % 4], 7),
                ...distractors(id, SUITS[(i + 1) % 4]),
            ], expected, [{ kind: 'card', cardId: `${id}-card`, targetIndices: [], extra: { direction: 'auto' } }]))
    }
}

// 标准贾诩允许两人局发动乱武；目标无杀只能失去最后 1 点体力。
for (let i = 0; i < 5; i++) {
    const id = `luanwu-${i + 1}`
    add(directPlay(id, 'skill-luanwu', '1 血主帅无杀：乱武直接终局',
        'jiaxu', 'caocao', 1, [
            card(`${id}-slash`, BasicCardName.ATTACK, SUITS[i % 4], 7),
            ...distractors(id, SUITS[(i + 1) % 4]),
        ], 'skill:luanwu', [{ kind: 'skill', skillId: 'jiaxu_luanwu', targetIndices: [] }]))
}

// 两步精确标签：根动作必须是酒；先出杀会失去这次双倍伤害窗口。
for (let i = 0; i < 10; i++) {
    const id = `wine-${i + 1}`
    add(directPlay(id, 'sequence-wine-slash', '2 血空手主帅：先酒后杀完成斩杀',
        'zhangfei', 'caocao', 2, [
            card(`${id}-wine`, BasicCardName.WINE, SUITS[i % 4], 9),
            card(`${id}-slash`, BasicCardName.ATTACK, SUITS[(i + 1) % 4], 7),
            ...distractors(id, SUITS[(i + 2) % 4]),
        ], 'wine', [
            { kind: 'card', cardId: `${id}-wine`, targetIndices: [] },
            { kind: 'card', cardId: `${id}-slash`, targetIndices: [0] },
        ]))
}

// 敌方 +1 马令杀 initially 超出范围；根动作必须先装攻击范围 2 的青釭剑。
for (let i = 0; i < 10; i++) {
    const id = `range-${i + 1}`
    add(directPlay(id, 'distance-equip-slash', '+1 马保护的一血主帅：先装武器再杀',
        'zhangfei', 'caocao', 1, [
            card(`${id}-weapon`, EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 }),
            card(`${id}-slash`, BasicCardName.ATTACK, SUITS[i % 4], 7),
            ...distractors(id, SUITS[(i + 1) % 4]),
        ], 'equip_weapon', [
            { kind: 'card', cardId: `${id}-weapon`, targetIndices: [] },
            { kind: 'card', cardId: `${id}-slash`, targetIndices: [0] },
        ], (state) => {
            state.generals[0].equip.plus_horse = card(`${id}-horse`, EquipmentCardName.PLUS_HORSE,
                CardSuit.HEART, 5, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE })
        }))
}

// 响应期精确标签：1 血角色面对 1 点伤害，出闪才能保持存活。
for (let i = 0; i < 10; i++) {
    const id = `dodge-${i + 1}`
    const state = build(['zhangfei'], ['caocao'], 8100 + i)
    duelCommanders(state)
    clearHands(state)
    state.generals[0].hp = 1
    state.generals[0].hand = [
        card(`${id}-dodge`, BasicCardName.DODGE, SUITS[i % 4], 4 + i),
        card(`${id}-slash`, BasicCardName.ATTACK, SUITS[(i + 1) % 4], 7),
    ]
    state.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 0,
        context: {
            attackerGeneralIndex: 1,
            attackCard: card(`${id}-incoming`, BasicCardName.ATTACK, CardSuit.SPADE, 8),
            damageAmount: 1,
        },
    } as any]
    add({
        id, family: 'response-lethal-dodge', phase: 'respond', confidence: 'exact-terminal',
        description: '1 血角色有闪：必须出闪避免阵亡', state, playerId: AI_PLAYER_ID,
        match: keyIs(`${ResponseType.DODGE}:card`), oracle: { cardId: `${id}-dodge` },
        verify: (after) => after.generals[0].alive && after.generals[0].hp === 1,
    })
}

// 唯一付款人救本方主帅；不出桃就直接输局。
for (let i = 0; i < 10; i++) {
    const id = `save-${i + 1}`
    const state = build(['zhangfei', 'sunquan', 'caocao'], ['machao', 'zhenji', 'guojia'], 8200 + i)
    teamCommanders(state)
    state.generals[0].seatRole = SeatRole.FLANK_A
    state.generals[1].seatRole = SeatRole.COMMANDER
    clearHands(state)
    state.generals[0].hand = [
        card(`${id}-peach`, BasicCardName.PEACH, SUITS[i % 4], 4 + i),
        card(`${id}-slash`, BasicCardName.ATTACK, SUITS[(i + 1) % 4], 7),
    ]
    state.generals[1].hp = 0
    state.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 0,
        context: {
            attackerGeneralIndex: 3,
            dyingGeneralIndex: 1,
            remainingAskers: [],
            neededHp: 1,
            damageAmount: 1,
            dyingFromDamage: false,
        },
    } as any]
    add({
        id, family: 'response-save-commander', phase: 'respond', confidence: 'exact-terminal',
        description: '唯一持桃角色必须救活濒死主帅', state, playerId: AI_PLAYER_ID,
        match: (key) => key.startsWith(`${ResponseType.PEACH_SAVE_ASK}:peach:`),
        oracle: { action: 'peach', cardId: `${id}-peach` },
        verify: (after) => after.generals[1].alive && after.generals[1].hp > 0,
    })
}

// 专家标签只用于扩展覆盖，门禁同时单列，避免与可穷举终局混淆。
for (let i = 0; i < 10; i++) {
    const id = `garden-${i + 1}`
    const state = build(['zhangfei', 'sunquan', 'caocao'], ['machao', 'zhenji', 'guojia'], 8300 + i)
    state.activeGeneralIndex = 0
    state.activePlayerFaction = Faction.COOL
    teamCommanders(state)
    clearHands(state)
    state.generals[0].hand = [
        trick(`${id}-garden`, TrickCardName.PEACH_GARDEN, CardSuit.HEART, 3),
        ...distractors(id, SUITS[i % 4]),
    ]
    state.generals[0].hp = 2
    state.generals[1].hp = 1
    state.generals[2].hp = Math.max(1, state.generals[2].maxHp - 1)
    const before = state.generals.slice(0, 3).map((g) => g.hp)
    add({
        id, family: 'rescue-peach-garden', phase: 'play', confidence: 'expert',
        description: '三名队友均受伤且敌方满血：桃园结义为高置信最优',
        state, playerId: AI_PLAYER_ID, match: keyIs('peach_garden'),
        oracle: [{ kind: 'card', cardId: `${id}-garden`, targetIndices: [], extra: { direction: 'auto' } }],
        verify: (after) => after.generals.slice(0, 3).every((g, index) => g.hp > before[index]),
    })
}

for (let i = 0; i < 10; i++) {
    const id = `judge-${i + 1}`
    const state = build(['zhangfei', 'sunquan', 'caocao'], ['machao', 'zhenji', 'guojia'], 8400 + i)
    state.activeGeneralIndex = 0
    state.activePlayerFaction = Faction.COOL
    teamCommanders(state)
    clearHands(state)
    state.generals[0].hand = [
        trick(`${id}-dismantle`, TrickCardName.DISMANTLE, SUITS[i % 4], 6),
        ...distractors(id, SUITS[(i + 1) % 4]),
    ]
    state.generals[1].judgeZone = [card(`${id}-le`, TrickCardName.OVERINDULGENCE,
        CardSuit.SPADE, 6, CardCategory.TRICK, { trickType: TrickType.DELAYED })]
    add({
        id, family: 'defense-free-ally', phase: 'play', confidence: 'expert',
        description: '友军被乐且判定区只有一牌：过河拆桥应优先解控',
        state, playerId: AI_PLAYER_ID, match: keyIs('dismantle_ally'),
        oracle: [{ kind: 'card', cardId: `${id}-dismantle`, targetIndices: [1] }],
        verify: (after) => after.generals[1].judgeZone.length === 0,
    })
}

function settleResponses(state: GameState): void {
    for (let step = 0; step < 128 && state.phase === GamePhase.PLAYING; step++) {
        processAutoExecutePending(state)
        checkGameOver(state)
        if (state.phase !== GamePhase.PLAYING) return
        checkAndOpenNegateWindow(state)
        if (state.negateWindow) {
            takeRespondTrace()
            const ai = aiAct(state, AI_PLAYER_ID)
            takeRespondTrace()
            const human = aiAct(state, HUMAN_PLAYER_ID)
            takeRespondTrace()
            if (!ai && !human) negateWindowTimeout(state)
            continue
        }
        const pending = state.pendingResponseQueue[0]
        if (!pending) {
            checkGameOver(state)
            return
        }
        const faction = state.generals[pending.targetGeneralIndex]?.faction
        const playerId = state.players[AI_PLAYER_ID]?.faction === faction ? AI_PLAYER_ID : HUMAN_PLAYER_ID
        takeRespondTrace()
        if (!aiRespond(state, playerId)) {
            takeRejectedActions()
            handleRespond(state, playerId, { action: 'decline' })
        }
        takeRespondTrace()
    }
}

function validateOracle(scenario: Scenario): { valid: boolean; reason?: string } {
    const state = cloneGameState(scenario.state)
    if (!state) return { valid: false, reason: '无法克隆局面' }
    takeRejectedActions()
    if (scenario.phase === 'play') {
        for (const action of scenario.oracle as PlayAction[]) {
            if (!applyPlayAction(state, scenario.playerId, action)) {
                const rejected = takeRejectedActions()
                return { valid: false, reason: `oracle 动作被拒：${JSON.stringify(action)}；${JSON.stringify(rejected)}` }
            }
        }
        settleResponses(state)
    } else {
        const result = handleRespond(state, scenario.playerId, scenario.oracle as Record<string, unknown>) as any
        if (result?.error) return { valid: false, reason: `oracle 响应被拒：${result.error}` }
    }
    const rejected = takeRejectedActions()
    if (rejected.length > 0) return { valid: false, reason: `oracle 拒绝记录：${JSON.stringify(rejected)}` }
    if (!scenario.verify(state)) {
        const diagnostic = {
            phase: state.phase,
            generals: state.generals.map((g, index) => ({ index, hp: g.hp, alive: g.alive })),
            pending: state.pendingResponseQueue.map((p) => p.type),
            negate: !!state.negateWindow,
            log: state.log.slice(-6).map((line) => line.text),
        }
        return { valid: false, reason: `oracle 未达到标签终态：${JSON.stringify(diagnostic)}` }
    }
    return { valid: true }
}

function replayCandidate(scenario: Scenario, candidate: Candidate): 'ok' | 'missing-act' | 'failed' {
    if (!candidate.act) return 'missing-act'
    const state = cloneGameState(scenario.state)
    if (!state) return 'failed'
    takeRejectedActions()
    let ok = false
    try {
        if (scenario.phase === 'play') {
            ok = applyPlayAction(state, scenario.playerId, candidate.act as PlayAction)
        } else {
            const result = handleRespond(state, scenario.playerId,
                (candidate.act as { payload: Record<string, unknown> }).payload) as any
            ok = !result?.error
        }
    } catch {
        ok = false
    }
    const rejected = takeRejectedActions()
    return ok && rejected.length === 0 ? 'ok' : 'failed'
}

function runScenario(scenario: Scenario): CaseReport {
    const oracle = validateOracle(scenario)
    const base: CaseReport = {
        id: scenario.id, family: scenario.family, phase: scenario.phase, confidence: scenario.confidence,
        valid: oracle.valid, invalidReason: oracle.reason, candidateCount: 0,
        top1Hit: false, top5Hit: false, chosenHit: false, missing: true,
        replayable: 0, replayFailed: 0, missingAct: 0, matchedKeys: [], topKeys: [],
    }
    if (!oracle.valid) return base
    const state = cloneGameState(scenario.state)!
    takeRejectedActions()
    let candidates: Candidate[] = []
    let chosenKey: string | undefined
    try {
        if (scenario.phase === 'play') {
            takePlayTrace()
            aiPlayOne(state, scenario.playerId)
            const trace = takePlayTrace()
            candidates = (trace?.candidates ?? []) as Candidate[]
            chosenKey = trace?.candidates.find((candidate) => candidate.chosen)?.key
        } else {
            takeRespondTrace()
            aiRespond(state, scenario.playerId)
            const trace = takeRespondTrace()
            candidates = (trace?.candidates ?? []) as Candidate[]
            chosenKey = trace?.chosen
        }
    } catch (error) {
        return { ...base, valid: false, invalidReason: `候选枚举异常：${String(error)}` }
    }
    const ranked = candidates.map((candidate, index) => ({ candidate, index }))
        .sort((a, b) => ((b.candidate.final ?? b.candidate.score) - (a.candidate.final ?? a.candidate.score))
            || a.index - b.index)
        .map((entry) => entry.candidate)
    const matchedKeys = candidates.filter((candidate) => scenario.match(candidate.key)).map((candidate) => candidate.key)
    for (const candidate of candidates) {
        const replay = replayCandidate(scenario, candidate)
        if (replay === 'ok') base.replayable++
        else if (replay === 'missing-act') base.missingAct++
        else base.replayFailed++
    }
    takeRejectedActions()
    return {
        ...base,
        candidateCount: candidates.length,
        top1Hit: !!ranked[0] && scenario.match(ranked[0].key),
        top5Hit: ranked.slice(0, 5).some((candidate) => scenario.match(candidate.key)),
        chosenHit: chosenKey !== undefined && scenario.match(chosenKey),
        missing: matchedKeys.length === 0,
        matchedKeys,
        topKeys: ranked.slice(0, 5).map((candidate) => candidate.key),
        chosenKey,
    }
}

function summarize(cases: CaseReport[]): Summary {
    const valid = cases.filter((entry) => entry.valid)
    const total = valid.length
    const candidates = valid.reduce((sum, entry) => sum + entry.candidateCount, 0)
    const top1Hits = valid.filter((entry) => entry.top1Hit).length
    const top5Hits = valid.filter((entry) => entry.top5Hit).length
    const chosenHits = valid.filter((entry) => entry.chosenHit).length
    const missing = valid.filter((entry) => entry.missing).length
    const replayable = valid.reduce((sum, entry) => sum + entry.replayable, 0)
    const replayFailed = valid.reduce((sum, entry) => sum + entry.replayFailed, 0)
    const missingAct = valid.reduce((sum, entry) => sum + entry.missingAct, 0)
    const ratio = (part: number, whole: number) => whole > 0 ? part / whole : 0
    return {
        cases: total,
        top1Hits, top1Recall: ratio(top1Hits, total),
        top5Hits, top5Recall: ratio(top5Hits, total),
        chosenHits, chosenAccuracy: ratio(chosenHits, total),
        missing, bestActionMissingRate: ratio(missing, total),
        candidates, replayable, replayFailed, missingAct,
        meanCandidates: ratio(candidates, total),
        maxCandidates: valid.reduce((max, entry) => Math.max(max, entry.candidateCount), 0),
        casesOverFive: valid.filter((entry) => entry.candidateCount > 5).length,
        notReplayableRate: ratio(replayFailed + missingAct, candidates),
    }
}

function groupSummaries(cases: CaseReport[], key: 'family' | 'confidence' | 'phase') {
    const groups = new Map<string, CaseReport[]>()
    for (const entry of cases) {
        const list = groups.get(entry[key]) ?? []
        list.push(entry)
        groups.set(entry[key], list)
    }
    return Object.fromEntries([...groups.entries()].sort(([a], [b]) => a.localeCompare(b))
        .map(([name, entries]) => [name, summarize(entries)]))
}

function printSummary(label: string, summary: Summary) {
    const pct = (value: number) => `${(value * 100).toFixed(1)}%`
    console.log(`${label.padEnd(28)} n=${String(summary.cases).padStart(3)}  ` +
        `Top1=${pct(summary.top1Recall)}  Top5=${pct(summary.top5Recall)}  ` +
        `漏最佳=${pct(summary.bestActionMissingRate)}  实选=${pct(summary.chosenAccuracy)}  ` +
        `不可重放=${pct(summary.notReplayableRate)} (${summary.replayFailed}失败+${summary.missingAct}缺act)  ` +
        `候选均值=${summary.meanCandidates.toFixed(1)} 最大=${summary.maxCandidates} >5条=${summary.casesOverFive}`)
}

const args = process.argv.slice(2)
const smoke = args.includes('--smoke')
const categoryArg = args.find((arg) => arg.startsWith('--category='))
const category = categoryArg?.slice('--category='.length)
const outArg = args.find((arg) => arg.startsWith('--out='))
const out = outArg?.slice('--out='.length)

// P0 测规则候选，不测 PIMC 改判；与决策 A/B 的 fast 口径一致。
const experiments = {
    macro_pimc: false, play_rollout: false, value_prior: false,
    respond_rollout: false, negate_rollout: false,
}
loadPatchBank({
    warm: { id: 'tactical-p0', rules: [], experiments },
    cool: { id: 'tactical-p0', rules: [], experiments },
})
setRejectedActionsMuted(true)

let selected = scenarios
if (category) selected = selected.filter((scenario) => scenario.family === category)
if (smoke) {
    const seen = new Set<string>()
    selected = selected.filter((scenario) => {
        if (seen.has(scenario.family)) return false
        seen.add(scenario.family)
        return true
    })
}
if (selected.length === 0) throw new Error(`没有可运行的战术局面：${category ?? 'all'}`)

console.log(`[P0 战术基准] ${selected.length} 个局面（${smoke ? 'smoke' : 'full'}），搜索关闭`)
const startedAt = Date.now()
const cases = selected.map(runScenario)
const validCases = cases.filter((entry) => entry.valid)
const overall = summarize(validCases)
const exact = summarize(validCases.filter((entry) => entry.confidence === 'exact-terminal'))
const expert = summarize(validCases.filter((entry) => entry.confidence === 'expert'))
const missingRate = overall.bestActionMissingRate
const gate = overall.cases === 0 ? 'no-data'
    : missingRate > 0.10 ? 'candidate-generation'
        : missingRate < 0.05 ? 'data-and-model' : 'mixed'

console.log('\n[总览]')
printSummary('全部有效局面', overall)
printSummary('精确终局标签', exact)
printSummary('专家高置信标签', expert)
if (overall.maxCandidates <= 5) {
    console.log(`口径提醒：每局最多 ${overall.maxCandidates} 条候选，Top-5 只等价于“最佳动作已报价”，不代表复杂候选排序能力`)
}
console.log('\n[按任务族]')
for (const [family, summary] of Object.entries(groupSummaries(validCases, 'family'))) printSummary(family, summary)
console.log('\n[按阶段]')
for (const [phase, summary] of Object.entries(groupSummaries(validCases, 'phase'))) printSummary(phase, summary)

const invalid = cases.filter((entry) => !entry.valid)
if (invalid.length > 0) {
    console.log(`\n[无效夹具] ${invalid.length}`)
    for (const entry of invalid) console.log(`- ${entry.id}: ${entry.invalidReason}`)
}
const misses = validCases.filter((entry) => entry.missing)
console.log(`\n[漏最佳动作] ${misses.length}/${overall.cases}`)
for (const entry of misses.slice(0, 20)) {
    console.log(`- ${entry.id} [${entry.family}] top=${entry.topKeys.join(' | ') || '<empty>'}`)
}
const notTop1 = validCases.filter((entry) => !entry.top1Hit)
console.log(`\n[最佳动作未进 Top1] ${notTop1.length}/${overall.cases}`)
for (const entry of notTop1.slice(0, 30)) {
    console.log(`- ${entry.id} [${entry.family}] chosen=${entry.chosenKey ?? '<none>'} top=${entry.topKeys.join(' | ')}`)
}
const gateText = gate === 'candidate-generation' ? '漏报率 >10%：优先 P1 候选生成'
    : gate === 'data-and-model' ? '漏报率 <5%：本批局面候选非主要瓶颈，转动作级监督数据（不外推全局面）'
        : gate === 'mixed' ? '漏报率 5%～10%：只补高频缺口，并行小规模教师实验' : '没有有效数据'
console.log(`\n[P0 门禁] ${gateText}`)

const report = {
    schema: 'tactical-p0-v1',
    generatedAt: new Date().toISOString(),
    mode: smoke ? 'smoke' : 'full',
    category: category ?? null,
    elapsedMs: Date.now() - startedAt,
    fixtureCount: selected.length,
    invalidFixtures: invalid,
    overall,
    exact,
    expert,
    byFamily: groupSummaries(validCases, 'family'),
    byPhase: groupSummaries(validCases, 'phase'),
    gate: { kind: gate, missingThresholdHigh: 0.10, missingThresholdLow: 0.05 },
    cases,
}
if (out) {
    const path = resolve(process.cwd(), out)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, JSON.stringify(report, null, 2) + '\n', 'utf8')
    console.log(`报告：${path}`)
}
console.log(`耗时：${report.elapsedMs}ms`)
if (invalid.length > 0) process.exit(1)
