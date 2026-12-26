/**
 * 批量自对弈的单局入口：跑一局全 AI 对局，输出一行 JSON（或 --format=text 摘要）。
 *
 * 由 scripts/batch-selfplay.mjs 逐局 spawn；也可用 npm run repro 单独复现：
 *   npm run repro -- --seed=2007 --pool=brawl --fast --dump=.batch/repro-2007.json
 *
 * 只依赖 Node，浏览器端不引用。
 */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { Faction, type GameState } from 'sgsoffline-shared'
import { runSelfPlayGame, type SelfPlayTrace } from '../../src/engine/selfplay'
import { runSelfPlayLoop } from '../../src/engine/selfplay-loop'
import { createFourMatch, setupFourPlay } from '../../src/modes/FourVFour/four-match'
import { advanceFourAiDraft } from '../../src/modes/FourVFour/four-draft'
import { createBloodyMatch, setupBloodyPlay } from '../../src/modes/BloodyBattle/bloody-match'
import { advanceBloodyAiDraft } from '../../src/modes/BloodyBattle/bloody-draft'
import { stateHash } from './_state-hash'
import { takeRejectedActions } from '../../src/engine/game-actions'
import { loadPatchBank, variantStats } from '../../src/engine/ai-variant'
import {
    PHASE_LABELS, emptyPhaseStats, emptyFunnelStat, emptySkillStats, noteDecision, noteFunnel, noteMacros, noteSkill,
    phaseOfDecision, type MacroStats,
} from '../../src/engine/search-stats'
import { classifyTraces, summarizeMistakes, type DecisionTrace, type Mistake } from './_mistakes'
import { getGeneralPool, type GeneralPoolVersion } from '../../src/engine/generals'
import { applyPointGenerals } from '../../src/engine/local-match'
import { installTeachTableFromEnv } from './_teach-env'

const POOLS: GeneralPoolVersion[] = ['classic2013', 'balance', 'balance_ext', 'brawl']
type BatchMode = 'classic' | 'four' | 'bloody'
const BATCH_MODES: BatchMode[] = ['classic', 'four', 'bloody']
const modeArg = (readArg('mode') ?? 'classic') as BatchMode
if (!BATCH_MODES.includes(modeArg)) {
    console.error(`未知模式：${modeArg}（可选：${BATCH_MODES.join(' / ')}）`)
    process.exit(2)
}
const batchMode: BatchMode = modeArg
// 无头自对弈没有 localStorage：示教表只能由环境变量带进来（成对 A/B 用补丁只给一侧开）
installTeachTableFromEnv()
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
    if (trace.discard) return `discard:${trace.discard.excess}`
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

const poolArg = (readArg('pool') ?? 'brawl') as GeneralPoolVersion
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

/** 点将：把待测武将钉进阵容，其余席位仍按种子随机 */
const pointGenerals = (readArg('generals') ?? '').split(',').map((id) => id.trim()).filter(Boolean)
const pointSideRaw = readArg('generals-side') ?? 'both'
if (pointSideRaw !== 'warm' && pointSideRaw !== 'cool' && pointSideRaw !== 'both') {
    console.error('--generals-side 只能是 warm / cool / both')
    process.exit(2)
}
const pointSide = pointSideRaw as 'warm' | 'cool' | 'both'
if (pointGenerals.length > 0) {
    if (batchMode !== 'classic') {
        console.error(`--generals 只支持经典模式，${batchMode} 不支持点将`)
        process.exit(2)
    }
    const pool = getGeneralPool(poolArg)
    const unknown = pointGenerals.filter((id) => !pool.some((g) => g.id === id))
    if (unknown.length > 0) {
        console.error(`--generals 里有不在 ${poolArg} 池的武将：${unknown.join(', ')}`)
        process.exit(2)
    }
}

const fast = hasFlag('fast')
const format = readArg('format') === 'text' ? 'text' : 'json'
const dumpPath = readArg('dump')
/** 逐动作轨迹：每条决策一行 JSON，带候选分、目标依据和动作前局面 */
const tracePath = readArg('trace-all')
if (tracePath) mkdirSync(dirname(tracePath), { recursive: true })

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

// 补丁文件：平铺的 PatchSet 同时套在两方，PatchBank 则按 warm/cool 分流
const patchPath = readArg('patch')
if (patchPath) {
    let parsed: { rules?: unknown; warm?: unknown; cool?: unknown }
    try {
        parsed = JSON.parse(readFileSync(patchPath, 'utf8'))
    } catch (error) {
        console.error(`补丁读取失败：${patchPath}：${(error as Error).message}`)
        process.exit(2)
    }
    const bank = Array.isArray(parsed.rules)
        ? { warm: parsed, cool: parsed }
        : parsed
    const errors = loadPatchBank(bank as Parameters<typeof loadPatchBank>[0])
    if (errors.length > 0) {
        console.error('补丁校验失败：')
        for (const error of errors) console.error(`  - ${error}`)
        process.exit(2)
    }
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
/** 失误需要按回合汇总后再分类，先把每条决策的阶段记下来，收官时归桶 */
const phaseByTrace = new Map<DecisionTrace, string>()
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
    /** 按回合阶段/响应窗口分桶，形状见 src/engine/search-stats.ts */
    byPhase: emptyPhaseStats(),
    /** 按宏动作线汇总代表数与最终选择，用来判断哪条线真正决定结果 */
    byMacro: {} as MacroStats,
}
const mistakesByPhase: Record<string, number> = {}
/** 宏代表选择的漏斗计数：判断 spread=12 / perMacro=2 是否真在筛候选 */
const funnelStat = emptyFunnelStat()
/** 技能发动：准备/判定/摸牌阶段没有出牌决策，只能靠技能提示观察 */
const skillStats = emptySkillStats()

/** 动作前的局面快照：复盘时要能对照「当时手里有什么牌、对手剩多少血」看选择依据 */
function snapshotOf(state: GameState) {
    return {
        phase: state.phase,
        turnPhase: state.turnPhase,
        round: state.roundState?.roundNumber ?? 0,
        activeIndex: state.activeGeneralIndex,
        activeFaction: state.activePlayerFaction,
        deck: state.deck.length,
        discard: state.discard.length,
        generals: state.generals.map((general, index) => ({
            index,
            id: general.generalId,
            faction: general.faction,
            role: general.seatRole,
            hp: general.hp,
            maxHp: general.maxHp,
            alive: general.alive,
            hand: general.hand.map((card) => card.name),
            equip: Object.entries(general.equip)
                .filter(([, card]) => !!card)
                .map(([slot, card]) => `${slot}:${(card as { name: string }).name}`),
        })),
        logTail: state.log.slice(-3).map((line) => line.text),
    }
}

let latestSnapshot: ReturnType<typeof snapshotOf> | null = null

const collect = (trace: SelfPlayTrace) => {
    decisions.push(trace)
    if (tracePath) {
        const playLike = !!(trace.play || trace.discard)
        appendFileSync(tracePath, `${JSON.stringify({
            step: trace.step,
            round: trace.round,
            faction: trace.faction,
            activeIndex: trace.activeIndex,
            turnSerial: trace.turnSerial,
            turnPhase: trace.turnPhase,
            window: trace.window,
            // 公开局面特征（12 维）：价值网训练要用它，没有这列就只能回现场自对弈重采
            prior: trace.prior,
            // 这一步动作本身的 6 维（消耗牌/目标数/伤害）：动作条件价值模型的输入
            actionPrior: trace.actionPrior,
            targetPrior: trace.targetPrior,
            snapshot: playLike ? latestSnapshot : null,
            play: trace.play,
            respond: trace.respond,
            discard: trace.discard,
            skill: trace.skill,
        })}\n`)
    }
    const phase = phaseOfDecision(trace)
    phaseByTrace.set(trace as unknown as DecisionTrace, phase)
    // 技能发动按"回合阶段"归桶：准备/判定/摸牌阶段的主动技（观星、突袭、洛神…）
    // 要么走技能选项轨迹，要么以 skill_xxx 的 pendingType 出现
    const skillId = trace.skill?.skillId
        ?? (trace.respond?.pendingType?.startsWith('skill_') ? trace.respond.pendingType : null)
    if (skillId) noteSkill(skillStats, phaseOfDecision({ turnPhase: trace.turnPhase }), skillId)
    // 响应/无懈的推演遥测与出牌搜索同形（reps/margin/swapped），共用一套累加
    noteDecision(searchStats.byPhase, phase, trace.play?.search ?? trace.respond?.search ?? null)
    noteMacros(searchStats.byMacro, trace.play?.search)
    noteFunnel(funnelStat, trace.play?.search)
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
    if (batchMode === 'classic') {
        result = runSelfPlayGame(seed, humanFaction, {
            maxSteps,
            poolVersion: poolArg,
            onDecision: collect,
            setup: pointGenerals.length > 0
                ? (state) => {
                    const outcome = applyPointGenerals(state, pointGenerals, pointSide)
                    if (outcome && 'error' in outcome) throw new Error(outcome.error)
                }
                : undefined,
            onSnapshot: tracePath ? (state) => { latestSnapshot = snapshotOf(state) } : undefined,
            // 动作特征只有写轨迹时才有消费者（训练读的是轨迹列），其余对局不付这份快照成本
            withActionPrior: !!tracePath,
        })
    } else {
        // 4v4 / 血战：先让 AI 跑完禁选与布阵，再进入全 AI 对局（7/8 号位置换、替补也由 AI 响应）
        const state = batchMode === 'four'
            ? createFourMatch(humanFaction, seed, true)
            : createBloodyMatch(humanFaction, seed, false, undefined, undefined, false, poolArg)
        if (batchMode === 'four') advanceFourAiDraft(state, null, () => setupFourPlay(state))
        else advanceBloodyAiDraft(state, null, () => setupBloodyPlay(state))
        // 纯 AI 批量不需要“人类方”专门停顿：两个阵营都已由 AI 接管
        result = runSelfPlayLoop(seed, state, {
            maxSteps,
            resumeStalledOnStuck: true,
            step: {
                withPrior: true,
                withActionPrior: !!tracePath,
                onBeforeAct: tracePath ? (s) => { latestSnapshot = snapshotOf(s) } : undefined,
                resumeBeforeNegate: true,
            },
            onDecision: collect,
            onStuck: (stuck, steps) => {
                console.log('--- STUCK ---', `seed ${seed} steps ${steps} mode ${batchMode}`)
                console.log('phase', stuck.phase, 'turnPhase', stuck.turnPhase,
                    'round', JSON.stringify(stuck.roundState), 'active', stuck.activeGeneralIndex,
                    'faction', stuck.activePlayerFaction)
                console.log('pending', describePending(stuck))
                console.log('log tail:', stuck.log.slice(-25).map((l) => l.text).join(' | '))
            },
        })
    }
} catch (error) {
    thrown = safeMessage(error)
} finally {
    console.log = originalLog
    console.error = originalError
    console.warn = originalWarn
}

// 失误分类放在整局跑完之后：landlord-passive 要看整回合出过什么牌，
// 逐决策实时分类只能看到第一手，会把「先重铸再过牌、随后连出杀」判成消极。
for (const hit of classifyTraces(decisions as unknown as DecisionTrace[])) {
    mistakes.push(hit.mistake)
    const phase = phaseByTrace.get(hit.trace) ?? 'play'
    mistakesByPhase[phase] = (mistakesByPhase[phase] ?? 0) + 1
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
    : state?.fourDraft
        ? {
            mode: 'four',
            banned: [...state.fourDraft.banned],
            deploy: [...state.fourDraft.deploy],
        }
        : state?.bloodyDraft
            ? {
                mode: 'bloody',
                banned: [...state.bloodyDraft.banned],
                deploy: {
                    warm: [...state.bloodyDraft.deploy[Faction.WARM]],
                    cool: [...state.bloodyDraft.deploy[Faction.COOL]],
                },
            }
            : null

const record = {
    schema: 1,
    seed,
    mode: batchMode,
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
    mistakesByPhase,
    funnel: funnelStat,
    skillsByPhase: skillStats,
    search: searchStats,
    /** 搜索改写命中次数，按实验名计数（含响应/无懈推演，它们没有逐决策遥测） */
    experimentFires: variantStats().rules,
    elapsedMs,
    hash: state ? stateHash(state, winner, result?.steps ?? 0) : '',
    error: thrown,
    draft,
    recent,
    focus,
    final,
    engineOutput: !ok && engineOutput.length > 0 ? engineOutput.slice(-60) : undefined,
}

// 轨迹尾部补一行终局标签：训练要拿「这条决策的阵营最后赢没赢」当 y，
// 决策行里没有终局信息，所以单独写一条 result 行（读取侧按行内 kind 区分）。
if (tracePath) {
    try {
        appendFileSync(tracePath, `${JSON.stringify({
            kind: 'result',
            seed,
            winner: winner ?? null,
            ok,
            steps: record.steps,
            rounds: record.rounds,
        })}\n`)
    } catch {
        // 轨迹写不进去不该把整局判失败
    }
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
    lines.push(`pool=${poolArg} faction=${factionArg} fast=${fast} mode=${batchMode} hash=${record.hash}`)
    const rejectText = rejected.length === 0
        ? 'none'
        : rejected.map((item) => `${item.action}：${item.reason}`).join(' | ')
    lines.push(`rejected=${rejected.length} ${rejectText}`)
    const mistakeText = Object.entries(record.mistakes)
        .filter(([, count]) => count > 0)
        .map(([kind, count]) => `${kind}=${count}`)
        .join(' ')
    lines.push(`mistakes=${mistakeText || 'none'}`)
    lines.push(`mistakesByPhase=${JSON.stringify(mistakesByPhase)}`)
    const phaseText = Object.entries(record.search.byPhase)
        .filter(([, stat]) => stat.decisions > 0)
        .map(([phase, stat]) => {
            const label = PHASE_LABELS[phase as keyof typeof PHASE_LABELS] ?? phase
            const swapRate = stat.searches > 0 ? `${Math.round(stat.swaps / stat.searches * 1000) / 10}%` : '-'
            const avgReps = stat.searches > 0 ? Math.round(stat.reps / stat.searches * 10) / 10 : 0
            return `${label} 决策 ${stat.decisions} 搜索 ${stat.searches} 改写 ${swapRate} 代表 ${avgReps}`
        })
        .join('；')
    lines.push(`searchByPhase=${phaseText || 'none'}`)
    const skillText = Object.entries(skillStats)
        .filter(([, bucket]) => Object.keys(bucket).length > 0)
        .map(([phase, bucket]) => {
            const label = PHASE_LABELS[phase as keyof typeof PHASE_LABELS] ?? phase
            const items = Object.entries(bucket)
                .sort((a, b) => b[1] - a[1])
                .map(([skillId, count]) => `${skillId}×${count}`)
                .join(' ')
            return `${label} ${items}`
        })
        .join('；')
    lines.push(`skillsByPhase=${skillText || 'none'}`)
    const gapAvg = funnelStat.gapCount > 0 ? Math.round(funnelStat.gapSum / funnelStat.gapCount * 10) / 10 : 0
    lines.push(`funnel=候选${funnelStat.candidates} 宏线${funnelStat.buckets} 配额丢${funnelStat.perMacroDropped} `
        + `分差丢${funnelStat.spreadDropped} 上限丢${funnelStat.limitDropped} 次选均差${gapAvg}`)
    const macroText = Object.entries(record.search.byMacro)
        .filter(([, stat]) => stat.reps > 0)
        .map(([macro, stat]) => {
            const avgPrior = Math.round(stat.priorSum / stat.reps)
            const avgMedian = stat.medianCount > 0 ? Math.round(stat.medianSum / stat.medianCount) : null
            return `${macro} 代表 ${stat.reps} 选中 ${stat.chosen} 先验 ${avgPrior} 推演 ${avgMedian ?? '-'}`
        })
        .join('；')
    lines.push(`searchByMacro=${macroText || 'none'}`)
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