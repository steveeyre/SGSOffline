/**
 * 批量自对弈的单局入口：跑一局全 AI 对局，输出一行 JSON（或 --format=text 摘要）。
 *
 * 由 scripts/batch-selfplay.mjs 逐局 spawn；也可用 npm run repro 单独复现：
 *   npm run repro -- --seed=2007 --pool=classic2013 --fast --dump=.batch/repro-2007.json
 *
 * 只依赖 Node，浏览器端不引用。
 */
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { Faction, type GameState, type GeneralInstance } from 'sgs3v3-shared'
import { runSelfPlayGame, type SelfPlayTrace } from '../../src/engine/selfplay'
import { takeRejectedActions } from '../../src/engine/game-actions'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { classifyMistake, summarizeMistakes, type DecisionTrace, type Mistake } from './_mistakes'
import type { GeneralPoolVersion } from '../../src/engine/generals'

const POOLS: GeneralPoolVersion[] = ['classic2013', 'balance', 'balance_ext', 'brawl']
const KEEP_RECENT_DECISIONS = 8
const KEEP_MISTAKE_SAMPLES = 24
const KEEP_LOG_LINES = 40

function readArg(name: string): string | undefined {
    const argv = process.argv.slice(2)
    const eq = argv.find((arg) => arg.startsWith(`--${name}=`))
    if (eq) return eq.slice(name.length + 3)
    const at = argv.indexOf(`--${name}`)
    if (at >= 0) {
        const next = argv[at + 1]
        if (next !== undefined && !next.startsWith('--')) return next
    }
    return undefined
}

function hasFlag(name: string): boolean {
    return process.argv.includes(`--${name}`)
}

function toPlain<T>(value: T): T | null {
    try {
        return JSON.parse(JSON.stringify(value)) as T
    } catch {
        return null
    }
}

function cardIds(cards: GeneralInstance['hand'] | undefined): string {
    return (cards ?? []).map((card) => card.id).join(',')
}

function equipIds(general: GeneralInstance): string {
    return Object.keys(general.equip)
        .sort()
        .map((slot) => {
            const card = (general.equip as Record<string, { id: string } | undefined>)[slot]
            return `${slot}:${card?.id ?? ''}`
        })
        .join('|')
}

/** 终局摘要哈希：同种子 + 同搜索档 + 同代码必须一致，用于发现不确定性 */
function stateHash(state: GameState, winner: Faction | undefined, steps: number): string {
    const parts = [
        winner ?? '-',
        steps,
        state.roundState?.roundNumber ?? 0,
        ...state.generals.map((g) =>
            [
                g.generalId,
                g.faction,
                g.seatRole,
                g.hp,
                cardIds(g.hand),
                equipIds(g),
                cardIds(g.judgeZone),
            ].join(':')
        ),
        `deck:${cardIds(state.deck)}`,
        `discard:${cardIds(state.discard)}`,
    ]
    return createHash('sha1').update(parts.join('|')).digest('hex').slice(0, 16)
}

function describePending(state: GameState): string {
    const pending = state.pendingResponseQueue[0]
    if (!pending) return 'none'
    let context = ''
    try {
        context = JSON.stringify(pending.context ?? {})
    } catch {
        context = '[unserializable]'
    }
    return `${pending.type}@${pending.targetGeneralIndex} ${context}`.slice(0, 600)
}

function summarizeFinal(state: GameState) {
    return {
        phase: state.phase,
        turnPhase: state.turnPhase,
        round: state.roundState?.roundNumber ?? 0,
        activeIndex: state.activeGeneralIndex,
        activeFaction: state.activePlayerFaction,
        pending: describePending(state),
        negate: state.negateWindow ? toPlain(state.negateWindow) : null,
        generals: state.generals.map((general, index) => ({
            index,
            id: general.generalId,
            faction: general.faction,
            role: general.seatRole,
            hp: general.hp,
            maxHp: general.maxHp,
            alive: general.alive,
            hand: general.hand.map((card) => card.name),
            handIds: general.hand.map((card) => card.id),
            equip: Object.entries(general.equip)
                .filter(([, card]) => !!card)
                .map(([slot, card]) => `${slot}:${(card as { name: string }).name}`),
            judge: (general.judgeZone ?? []).map((card) => card.name),
        })),
        deck: state.deck.length,
        discard: state.discard.length,
        logTail: state.log.slice(-KEEP_LOG_LINES).map((line) => line.text),
    }
}

function chosenOf(trace: SelfPlayTrace): string | null {
    if (trace.respond) return trace.respond.chosen
    return trace.play?.candidates.find((candidate) => candidate.chosen)?.key ?? null
}

function safeMessage(error: unknown): { name: string; message: string; stack: string[] } {
    const err = error as Error
    return {
        name: err?.name ?? 'Error',
        message: (err?.message ?? String(error)).slice(0, 800),
        stack: (err?.stack ?? '').split('\n').slice(0, 8),
    }
}

const seedArg = readArg('seed')
const seed = Number(seedArg)
if (!Number.isInteger(seed) || seed < 0) {
    console.error('缺少合法的 --seed=<非负整数>')
    process.exit(2)
}

const poolArg = (readArg('pool') ?? 'classic2013') as GeneralPoolVersion
if (!POOLS.includes(poolArg)) {
    console.error(`未知武将池：${poolArg}（可选：${POOLS.join(' / ')}）`)
    process.exit(2)
}

const factionArg = readArg('faction') ?? 'warm'
if (factionArg !== 'warm' && factionArg !== 'cool') {
    console.error('--faction 只能是 warm 或 cool')
    process.exit(2)
}
const humanFaction = factionArg === 'warm' ? Faction.WARM : Faction.COOL

const maxSteps = Number(readArg('max-steps') ?? 60000)
if (!Number.isInteger(maxSteps) || maxSteps <= 0) {
    console.error('--max-steps 需为正整数')
    process.exit(2)
}

const focusStepRaw = readArg('focus-step')
const focusStep = focusStepRaw === undefined ? undefined : Number(focusStepRaw)
if (focusStep !== undefined && (!Number.isInteger(focusStep) || focusStep < 0)) {
    console.error('--focus-step 需为非负整数')
    process.exit(2)
}

const fast = hasFlag('fast')
const format = readArg('format') === 'text' ? 'text' : 'json'
const dumpPath = readArg('dump')

if (fast) {
    const experiments = {
        macro_pimc: false, play_rollout: false, value_prior: false,
        respond_rollout: false, negate_rollout: false,
    }
    loadPatchBank({
        warm: { id: 'batch-fast', rules: [], experiments },
        cool: { id: 'batch-fast', rules: [], experiments },
    })
}

takeRejectedActions()

// 引擎在卡死时用 console.log 打印局面；批量入口的 stdout 必须保持纯 JSON。
const engineOutput: string[] = []
const originalLog = console.log
const originalError = console.error
const originalWarn = console.warn
const capture = (...args: unknown[]) => {
    if (engineOutput.length >= 200) return
    engineOutput.push(args.map((value) => {
        if (typeof value === 'string') return value
        try {
            return JSON.stringify(value)
        } catch {
            return String(value)
        }
    }).join(' '))
}
console.log = capture
console.error = capture
console.warn = capture

let result: ReturnType<typeof runSelfPlayGame> | null = null
let thrown: ReturnType<typeof safeMessage> | null = null
const startedAt = Date.now()
const decisions: SelfPlayTrace[] = []
const mistakes: Mistake[] = []
const seenTurns = new Set<string>()
const focusTraces: SelfPlayTrace[] = []
const searchStats = {
    decisions: 0,
    evaluated: 0,
    samples: 0,
    /** 搜索改写了规则首选的次数，以及按档位的分布 */
    swaps: 0,
    repSearches: 0,
    marginSum: 0,
    swapTiers: {} as Record<string, number>,
    totalElapsedMs: 0,
    totalCloneMs: 0,
    maxElapsedMs: 0,
    tiers: {} as Record<string, number>,
}

const collect = (trace: SelfPlayTrace) => {
    decisions.push(trace)
    const turnKey = `${trace.round}:${trace.activeIndex}:${trace.faction}`
    const firstOfTurn = !seenTurns.has(turnKey)
    seenTurns.add(turnKey)
    const mistake = classifyMistake(trace as DecisionTrace, { firstOfTurn })
    if (mistake) mistakes.push(mistake)
    if (trace.play?.search) {
        const search = trace.play.search
        searchStats.decisions++
        searchStats.evaluated += search.evaluated
        searchStats.samples += search.samples
        searchStats.repSearches += search.reps
        searchStats.marginSum += search.margin
        if (search.swapped) {
            searchStats.swaps++
            searchStats.swapTiers[search.tier] = (searchStats.swapTiers[search.tier] ?? 0) + 1
        }
        searchStats.totalElapsedMs += search.elapsedMs
        searchStats.totalCloneMs += search.cloneMs
        searchStats.maxElapsedMs = Math.max(searchStats.maxElapsedMs, search.elapsedMs)
        searchStats.tiers[search.tier] = (searchStats.tiers[search.tier] ?? 0) + 1
    }
    if (focusStep !== undefined && trace.step === focusStep && focusTraces.length < 8) {
        focusTraces.push(trace)
    }
}

try {
    result = runSelfPlayGame(seed, humanFaction, { maxSteps, poolVersion: poolArg, onDecision: collect })
} catch (error) {
    thrown = safeMessage(error)
} finally {
    console.log = originalLog
    console.error = originalError
    console.warn = originalWarn
}

const elapsedMs = Date.now() - startedAt
const rejected = takeRejectedActions()
const state = result?.state
const winner = result?.winner
const ok = !thrown && result?.ok === true
const kind = thrown ? 'error' : result && !result.ok ? 'stuck' : 'ok'
const final = state ? summarizeFinal(state) : null

const recent = toPlain(decisions.slice(-KEEP_RECENT_DECISIONS).map((trace) => ({
    step: trace.step,
    round: trace.round,
    faction: trace.faction,
    activeIndex: trace.activeIndex,
    chosen: chosenOf(trace),
    plan: trace.play?.plan,
    pendingType: trace.respond?.pendingType,
})))
const focus = focusStep === undefined ? undefined : toPlain(focusTraces)
const mistakeSamples = mistakes.slice(0, KEEP_MISTAKE_SAMPLES)
const draft = state?.pickState
    ? {
        warm: state.pickState.warmPicked.map((general) => general.id),
        cool: state.pickState.coolPicked.map((general) => general.id),
    }
    : null

const record = {
    schema: 1,
    seed,
    humanFaction: factionArg,
    pool: poolArg,
    fast,
    ok,
    kind,
    winner: winner ?? null,
    steps: result?.steps ?? 0,
    rounds: state?.roundState?.roundNumber ?? 0,
    decisions: decisions.length,
    rejected,
    mistakes: summarizeMistakes(mistakes),
    mistakeSamples,
    search: searchStats,
    elapsedMs,
    hash: state ? stateHash(state, winner, result?.steps ?? 0) : '',
    error: thrown,
    draft,
    recent,
    focus,
    final,
    engineOutput: !ok && engineOutput.length > 0 ? engineOutput.slice(-60) : undefined,
}

if (dumpPath) {
    try {
        mkdirSync(dirname(dumpPath), { recursive: true })
        writeFileSync(dumpPath, `${JSON.stringify(record, null, 2)}\n`, 'utf8')
        ;(record as { dump?: string }).dump = dumpPath
    } catch (error) {
        ;(record as { dumpError?: string }).dumpError = safeMessage(error).message
    }
}

if (format === 'text') {
    const lines: string[] = []
    lines.push(`seed=${seed} ok=${ok} kind=${kind} winner=${record.winner ?? 'draw'} steps=${record.steps} rounds=${record.rounds} decisions=${record.decisions}`)
    lines.push(`pool=${poolArg} faction=${factionArg} fast=${fast} hash=${record.hash}`)
    const rejectText = rejected.length === 0
        ? 'none'
        : rejected.map((item) => `${item.action}：${item.reason}`).join(' | ')
    lines.push(`rejected=${rejected.length} ${rejectText}`)
    const mistakeText = Object.entries(record.mistakes)
        .filter(([, count]) => count > 0)
        .map(([kind, count]) => `${kind}=${count}`)
        .join(' ')
    lines.push(`mistakes=${mistakeText || 'none'}`)
    if (thrown) {
        lines.push(`error=${thrown.name}: ${thrown.message}`)
        for (const line of thrown.stack.slice(1, 5)) lines.push(`  ${line}`)
    }
    if (final) {
        lines.push('generals:')
        for (const general of final.generals) {
            lines.push(`  ${general.index}:${general.id}/${general.faction}/${general.role} hp=${general.hp}/${general.maxHp} alive=${general.alive} hand=${general.hand.join(',')} equip=${general.equip.join(',')}`)
        }
        lines.push(`pending=${final.pending} deck=${final.deck} discard=${final.discard}`)
        lines.push('log tail:')
        for (const line of final.logTail.slice(-12)) lines.push(`  ${line}`)
    }
    if (recent) {
        lines.push('recent decisions:')
        for (const item of recent as Array<Record<string, unknown>>) {
            lines.push(`  step=${item.step} round=${item.round} faction=${item.faction} active=${item.activeIndex} chosen=${item.chosen ?? '-'} plan=${item.plan ?? item.pendingType ?? '-'}`)
        }
    }
    if (!ok && record.engineOutput) {
        lines.push('engine output:')
        for (const line of record.engineOutput.slice(-20)) lines.push(`  ${line}`)
    }
    if (focus && Array.isArray(focus)) {
        if (focus.length === 0) {
            lines.push(`focus step=${focusStep}: 没有记录到该步决策`)
        }
        for (const trace of focus as SelfPlayTrace[]) {
            lines.push(`focus step=${trace.step} round=${trace.round} faction=${trace.faction} active=${trace.activeIndex}`)
            if (trace.play) {
                lines.push(`  plan=${trace.play.plan} objective=${trace.play.objective?.kind ?? '-'} ${trace.play.objective?.reason ?? ''}`)
                for (const candidate of trace.play.candidates.slice(0, 10)) {
                    lines.push(`  ${candidate.chosen ? '*' : ' '} ${candidate.key} score=${candidate.score}${candidate.final !== undefined ? ` final=${candidate.final}` : ''}`)
                }
                if (trace.play.search) lines.push(`  search=${JSON.stringify(trace.play.search)}`)
            }
            if (trace.respond) {
                lines.push(`  respond=${trace.respond.pendingType} chosen=${trace.respond.chosen}`)
                for (const candidate of trace.respond.candidates.slice(0, 10)) {
                    lines.push(`  ${candidate.key} score=${candidate.score}${candidate.note ? ` note=${candidate.note}` : ''}`)
                }
            }
        }
    }
    if (dumpPath) lines.push(`dump=${dumpPath}`)
    const dumpError = (record as { dumpError?: string }).dumpError
    if (dumpError) lines.push(`dumpError=${dumpError}`)
    originalLog(lines.join('\n'))
} else {
    process.stdout.write(`${JSON.stringify(record)}\n`)
}

process.exitCode = ok ? 0 : 1