/**
 * 欢乐成双「均衡出场」自对弈的单局入口。
 *
 * 由 scripts/pair-selfplay-calib.mjs 逐局 spawn；阵容由 driver 统一排（保证乱斗池
 * 每名武将出场次数均衡、每个座位也均衡），这里只负责：
 *   1. 按给定阵容建局（跳过选将环节）；
 *   2. 跑完一局全 AI 对局；
 *   3. 输出逐武将的牌差/输出/承伤/回复计量（JSON 一行）。
 *
 * 单独复跑一局：
 *   node scripts/run-engine-checks.mjs checks/modes/HappyPair/_pair-calib-game.ts \
 *     --seed=100 --lineup=xushao_jie,liuxie,huangyueying_jie,quhuang --format=text
 */
import { Faction, GameMode, type GameState } from 'sgsoffline-shared'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { checkGameOver } from '../../../src/engine/game-state'
import { takeRejectedActions } from '../../../src/engine/game-actions'
import {
    finishGeneralMetrics, resetGeneralMetrics, type GeneralMetric,
} from '../../../src/engine/general-metrics'
import { loadPatchBank } from '../../../src/engine/ai-variant'
import { runSelfPlayLoop } from '../../../src/engine/selfplay-loop'
import { createPairMatch, setupPairPlay } from '../../../src/modes/HappyPair/pair-match'
import { getPairGeneralPool } from '../../../src/modes/HappyPair/pair-draft'
import { stateHash } from '../../engine/_state-hash'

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

const pool = getPairGeneralPool()
const poolById = new Map(pool.map((general) => [general.id, general]))

if (hasFlag('pool-json')) {
    process.stdout.write(`${JSON.stringify({
        mode: GameMode.HUANLE_SHUANG,
        size: pool.length,
        pool: pool.map((general) => ({ id: general.id, name: general.name, maxHp: general.maxHp })),
    })}\n`)
    process.exit(0)
}

const seedArg = readArg('seed')
const seed = Number(seedArg)
if (!Number.isInteger(seed) || seed < 0) {
    console.error('缺少合法的 --seed=<非负整数>')
    process.exit(2)
}

const lineup = (readArg('lineup') ?? '').split(',').map((id) => id.trim()).filter(Boolean)
if (lineup.length !== 4) {
    console.error('--lineup 需要 4 个武将 id，用逗号分隔（欢乐成双 4 席）')
    process.exit(2)
}
if (new Set(lineup).size !== lineup.length) {
    console.error('--lineup 里武将重复')
    process.exit(2)
}
const unknown = lineup.filter((id) => !poolById.has(id))
if (unknown.length > 0) {
    console.error(`--lineup 里有不在乱斗池的武将：${unknown.join(', ')}`)
    process.exit(2)
}

const maxSteps = Number(readArg('max-steps') ?? 60000)
if (!Number.isInteger(maxSteps) || maxSteps <= 0) {
    console.error('--max-steps 需为正整数')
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
        warm: { id: 'pair-calib-fast', rules: [], experiments },
        cool: { id: 'pair-calib-fast', rules: [], experiments },
    })
}

// 补丁：平铺 PatchSet 套两方，PatchBank 按暖/冷分流（与 batch-selfplay 一致）
const patchPath = readArg('patch')
if (patchPath) {
    let parsed: { rules?: unknown; warm?: unknown; cool?: unknown }
    try {
        parsed = JSON.parse(readFileSync(patchPath, 'utf8'))
    } catch (error) {
        console.error(`补丁读取失败：${patchPath}：${(error as Error).message}`)
        process.exit(2)
    }
    const bank = Array.isArray(parsed.rules) ? { warm: parsed, cool: parsed } : parsed
    const errors = loadPatchBank(bank as Parameters<typeof loadPatchBank>[0])
    if (errors.length > 0) {
        console.error('补丁校验失败：')
        for (const error of errors) console.error(`  - ${error}`)
        process.exit(2)
    }
}

takeRejectedActions()

// 引擎卡死时会 console.log 局面；本入口 stdout 必须保持纯 JSON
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

/** 控制：日志里“弃置【敌方】的牌”类事件，按发动者归因 */
function scanControlDiscards(state: GameState): Map<number, number> {
    const byName = new Map<string, number>()
    state.generals.forEach((general, index) => {
        const def = poolById.get(general.generalId)
        if (def) byName.set(def.name, index)
    })
    const counts = new Map<number, number>()
    for (const entry of state.log) {
        const seat = entry.meta?.actorSeat
        if (seat === undefined) continue
        const match = /弃(?:置|了)(?:\d+张)?【([^】]+)】/.exec(entry.text)
        if (!match) continue
        const victimSeat = byName.get(match[1])
        if (victimSeat === undefined || victimSeat === seat) continue
        if (state.generals[victimSeat]?.faction === state.generals[seat]?.faction) continue
        counts.set(seat, (counts.get(seat) ?? 0) + 1)
    }
    return counts
}

const state = createPairMatch(Faction.WARM, seed, false, false)
if (!state.pairPick) {
    console.error('建局失败：没有 pairPick 状态')
    process.exit(1)
}
state.pairPick.picked = lineup.map((id) => id)
setupPairPlay(state)
// 初始手牌与“游戏开始时”技能已结算，从这一刻开始记牌差
resetGeneralMetrics(state)

let result: ReturnType<typeof runSelfPlayLoop> | null = null
let thrown: { name: string; message: string; stack: string[] } | null = null
let stuckInfo: {
    steps: number
    phase: string
    turnPhase: string
    pending: string | null
    logTail: string[]
} | null = null
let decisions = 0
const startedAt = Date.now()

console.log = capture
console.error = capture
console.warn = capture
try {
    result = runSelfPlayLoop(seed, state, {
        maxSteps,
        step: { resumeBeforeNegate: true },
        onDecision: () => { decisions += 1 },
        onStuck: (stuck, steps) => {
            stuckInfo = {
                steps,
                phase: String(stuck.phase),
                turnPhase: String(stuck.turnPhase),
                pending: stuck.pendingResponseQueue[0]
                    ? `${stuck.pendingResponseQueue[0].type}@${stuck.pendingResponseQueue[0].targetGeneralIndex}`
                    : null,
                logTail: stuck.log.slice(-10).map((entry) => entry.text),
            }
            originalLog('--- STUCK (pair-calib) ---')
            originalLog('seed', seed, 'steps', steps, 'phase', stuck.phase, 'turnPhase', stuck.turnPhase)
            originalLog('pending', stuckInfo.pending ?? 'none')
            for (const line of stuck.log.slice(-30).map((entry) => entry.text)) originalLog('  ', line)
        },
    })
} catch (error) {
    const err = error as Error
    thrown = {
        name: err?.name ?? 'Error',
        message: (err?.message ?? String(error)).slice(0, 800),
        stack: (err?.stack ?? '').split('\n').slice(0, 6),
    }
} finally {
    console.log = originalLog
    console.error = originalError
    console.warn = originalWarn
}

const elapsedMs = Date.now() - startedAt
const rejected = takeRejectedActions()
const winner = result?.winner
const ok = !thrown && result?.ok === true
const kind = thrown ? 'error' : result && !result.ok ? 'stuck' : 'ok'
const over = ok ? checkGameOver(state) : { over: false, reason: undefined as string | undefined }

const rawMetrics = finishGeneralMetrics(state)
const controlDiscards = scanControlDiscards(state)

function round2(value: number): number {
    return Math.round(value * 100) / 100
}

function derive(metric: GeneralMetric, controlDiscard: number) {
    const def = poolById.get(metric.generalId)
    const turns = Math.max(1, metric.ownTurns)
    const inNet = metric.selfDrawIn + metric.recoverIn + metric.takeIn - metric.lostToEnemyIn - metric.discardIn
    const outNet = metric.selfDrawOut + metric.recoverOut + metric.takeOut - metric.lostToEnemyOut - metric.discardOut
    const supply = metric.giveAllyIn + metric.giveAllyOut + metric.assistIn + metric.assistOut
    const control = metric.controlIn + metric.controlOut + controlDiscard
    const damage = metric.damageToEnemyIn + metric.damageToEnemyOut
    const healing = metric.healingSelfIn + metric.healingSelfOut + metric.healingAllyIn + metric.healingAllyOut
    return {
        seat: metric.seat,
        id: metric.generalId,
        name: def?.name ?? metric.generalId,
        faction: metric.faction,
        maxHp: metric.maxHp,
        hpAtEnd: metric.hpAtEnd,
        survived: metric.survived,
        ownTurns: metric.ownTurns,
        skillUses: metric.skillUses,
        skillNames: metric.skillNames,
        raw: {
            selfDrawIn: metric.selfDrawIn, selfDrawOut: metric.selfDrawOut,
            assistIn: metric.assistIn, assistOut: metric.assistOut,
            recoverIn: metric.recoverIn, recoverOut: metric.recoverOut,
            takeIn: metric.takeIn, takeOut: metric.takeOut,
            giveAllyIn: metric.giveAllyIn, giveAllyOut: metric.giveAllyOut,
            giveEnemy: metric.giveEnemy,
            lostToEnemyIn: metric.lostToEnemyIn, lostToEnemyOut: metric.lostToEnemyOut,
            spentIn: metric.spentIn, spentOut: metric.spentOut,
            discardIn: metric.discardIn, discardOut: metric.discardOut,
            controlDiscard,
            damageIn: metric.damageIn, damageOut: metric.damageOut,
            damageToEnemyIn: metric.damageToEnemyIn, damageToEnemyOut: metric.damageToEnemyOut,
            kills: metric.kills,
            damageTakenIn: metric.damageTakenIn, damageTakenOut: metric.damageTakenOut,
            healingSelfIn: metric.healingSelfIn, healingSelfOut: metric.healingSelfOut,
            healingAllyIn: metric.healingAllyIn, healingAllyOut: metric.healingAllyOut,
        },
        // 折算口径（对齐 docs/design/data-position-score.md 的 A/R/C/G/O）
        inNet,
        outNet,
        supply,
        control,
        damage,
        healing,
        inNetPerTurn: round2(inNet / turns),
        outNetPerTurn: round2(outNet / turns),
        supplyPerGame: supply,
        controlPerGame: control,
        damagePerTurn: round2(damage / turns),
        damageTakenPerTurn: round2((metric.damageTakenIn + metric.damageTakenOut) / turns),
        healingPerGame: healing,
    }
}

const record = {
    schema: 1,
    seed,
    mode: 'huanle_shuang',
    pool: 'brawl',
    fast,
    ok,
    kind,
    winner: winner ?? null,
    reason: over.reason ?? null,
    steps: result?.steps ?? 0,
    rounds: state.roundState?.roundNumber ?? 0,
    decisions,
    rejected,
    lineup,
    seats: state.generals.map((general, index) => ({
        seat: index,
        id: general.generalId,
        name: poolById.get(general.generalId)?.name ?? general.generalId,
        faction: general.faction,
    })),
    generals: rawMetrics.map((metric) => derive(metric, controlDiscards.get(metric.seat) ?? 0)),
    totals: {
        inNet: rawMetrics.reduce((sum, m) => sum + m.selfDrawIn + m.recoverIn + m.takeIn - m.lostToEnemyIn - m.discardIn, 0),
        outNet: rawMetrics.reduce((sum, m) => sum + m.selfDrawOut + m.recoverOut + m.takeOut - m.lostToEnemyOut - m.discardOut, 0),
        supply: rawMetrics.reduce((sum, m) => sum + m.giveAllyIn + m.giveAllyOut + m.assistIn + m.assistOut, 0),
        damage: rawMetrics.reduce((sum, m) => sum + m.damageToEnemyIn + m.damageToEnemyOut, 0),
        healing: rawMetrics.reduce((sum, m) => sum + m.healingSelfIn + m.healingSelfOut + m.healingAllyIn + m.healingAllyOut, 0),
    },
    elapsedMs,
    hash: stateHash(state, winner, result?.steps ?? 0),
    error: thrown,
    final: stuckInfo,
    logTail: state.log.slice(-30).map((entry) => entry.text),
    engineOutput: !ok && engineOutput.length > 0 ? engineOutput.slice(-60) : undefined,
}

if (dumpPath) {
    try {
        mkdirSync(dirname(dumpPath), { recursive: true })
        writeFileSync(dumpPath, `${JSON.stringify(record, null, 2)}\n`, 'utf8')
    } catch {
        // dump 失败不影响 stdout 的 JSON
    }
}

if (format === 'text') {
    const lines: string[] = []
    lines.push(`seed=${seed} ok=${ok} kind=${kind} winner=${record.winner ?? 'draw'} steps=${record.steps} rounds=${record.rounds} decisions=${record.decisions}`)
    lines.push(`lineup=${lineup.join(',')}`)
    lines.push(`rejected=${rejected.length}`)
    for (const general of record.generals) {
        lines.push(`  ${general.seat}:${general.id}/${general.name} ${general.faction} hp=${general.hpAtEnd}/${general.maxHp} 存活=${general.survived} 回合=${general.ownTurns} 技能=${general.skillUses}`
            + ` 回合内净=${general.inNet} 回合外净=${general.outNet} 供给=${general.supply} 控制=${general.control} 伤害=${general.damage}`
            + ` 承伤=${general.raw.damageTakenIn + general.raw.damageTakenOut} 回复=${general.healing}`)
    }
    originalLog(lines.join('\n'))
} else {
    process.stdout.write(`${JSON.stringify(record)}\n`)
}

process.exitCode = ok ? 0 : 1
