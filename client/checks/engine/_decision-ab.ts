/**
 * 单决策配对比较（决策 A/B）：把「这一步走得对不对」从整局胜负里拆出来单独量。
 *
 * 为什么要它：整局成对胜率的分辨率是 ±8pp/200 局（约 7 分钟），完整搜索单局 342–411 秒，
 * 于是「牌序 / 留牌 / 目标」这一层的改动一律落在噪声里，测不动。这里的口径换成
 * **同一局面、同一批定牌世界、只换根动作**：A 与 B 共享对手策略与全部随机数，
 * 差值只剩「这一步带来的差异」，样本方差比整局胜负低一到两个量级。
 *
 * 用法：
 *   npm run ab:decision -- --seed=2007 --step=88 --pool=brawl --worlds=8 --plies=8
 *   npm run ab:decision -- --batch=.batch/points.json --json
 *   npm run ab:decision -- --scan --from=2000 --count=10 --top=6 --json
 *   npm run ab:decision -- --rank-audit --mode=pair --from=9100 --count=1 --worlds=16 --plies=24 --json
 *   npm run ab:decision -- --rank-audit --mode=ddz --ddz-side=farmers --out=.batch/x.json
 *
 * 三种入口：
 * - 单点：`--seed` + `--step`，重放到该步后比较；
 * - 批量：`--batch`，从 JSON 数组读 `{ seed, step }`；
 * - 扫描：`--scan`，跑完整局并在每个决策点现场挑「规则分最高的候选不是被选中的那条」，
 *   把这些分歧点逐个做 A/B。省掉逐点重放整局，但只覆盖规则层自相矛盾的那一类。
 *
 * 输出是「错手样本」而不是判决书：裁判是 leafScore 结构分 + N 步推进的浅层代理，
 * 用它筛出可疑决策点，再用真对局复核。不要把它当成比竞技场更权威的结论。
 */
import { Faction, GamePhase, type GameState } from 'sgsoffline-shared'
import { readFileSync, writeFileSync } from 'node:fs'
// 副作用导入：ai-sim 的依赖（aiAct / handleUseCard / keepValue…）由 local-ai 注入，
// 少了这一行推演会在第一次落子时抛「deps 未初始化」。
import '../../src/engine/local-ai'
import { knownHand } from '../../src/engine/ai-memory'
import { pickProbes, ruleDisagreement } from '../../src/engine/ai-decision-probe'
import { enumeratePlayActions, legalGap } from '../../src/engine/ai-legal-probe'
import type { PlayAction } from '../../src/engine/ai-sim'
import {
    applyPlayAction, cloneGameState, sampleWorld, withSampledWorld,
} from '../../src/engine/ai-sim'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { takeRejectedActions } from '../../src/engine/game-actions'
import { getGeneralPool, type GeneralPoolVersion } from '../../src/engine/generals'
import { applyPointGenerals, createLocalMatch } from '../../src/engine/local-match'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { runSelfPlayLoop, type SelfPlayDecision } from '../../src/engine/selfplay-loop'
import { runPairSelfPlay } from '../../src/modes/HappyPair/selfplay-pair'
import { runDdzSelfPlay } from '../../src/modes/FightTheLandlord/selfplay-ddz'
import type { LandlordSide } from '../../src/modes/FightTheLandlord/landlord-match'
import type { PlayTrace } from '../../src/engine/local-ai-play'

const POOLS: GeneralPoolVersion[] = ['classic2013', 'balance', 'balance_ext', 'brawl']
type AuditMode = 'classic' | 'pair' | 'ddz'
/** 判定「明显更好」的门槛：世界级配对胜率，而不是分差——分差量纲随局面变，胜率不随 */
const MIN_PAIR_WIN_RATE = 0.7
const MIN_WORLDS = 6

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

function positiveInt(name: string, fallback: number): number {
    const raw = readArg(name)
    if (raw === undefined) return fallback
    const value = Number(raw)
    if (!Number.isInteger(value) || value <= 0) {
        console.error(`--${name} 需为正整数`)
        process.exit(2)
    }
    return value
}

interface CandidateStat {
    key: string
    ruleScore: number
    chosen: boolean
    validWorlds: number
    mean: number | null
    diffMean: number | null
    pairWinRate: number | null
}

interface AbReport {
    schema: number
    seed: number
    step: number
    pool: string
    gameMode: AuditMode
    fast: boolean
    worlds: number
    plies: number
    /** 失败原因（该步不存在 / 不是出牌决策 / 局面已结束），正常时为 null */
    skipped: string | null
    activeIndex: number
    activeFaction: string | null
    chosen: string | null
    best: string | null
    verdict: 'ok' | 'misplay' | 'inconclusive'
    gap: number | null
    candidates: CandidateStat[]
}

interface Options {
    pool: GeneralPoolVersion
    mode: AuditMode
    ddzSide: LandlordSide
    faction: Faction
    pointGenerals: string[]
    pointSide: 'warm' | 'cool' | 'both'
    worlds: number
    plies: number
    limit: number
    fast: boolean
    /** 把「引擎接受但报价表没提」的动作并进候选池（补局限 3） */
    includeLegal: boolean
    /** 并入的合法动作上限，防止候选池被合法枚举撑爆 */
    legalExtra: number
}

const emptyReport = (seed: number, step: number, options: Options): AbReport => ({
    schema: 1, seed, step, pool: options.pool, gameMode: options.mode, fast: options.fast,
    worlds: options.worlds, plies: options.plies, skipped: null,
    activeIndex: -1, activeFaction: null, chosen: null, best: null,
    verdict: 'inconclusive', gap: null, candidates: [],
})

/** 动作的结构指纹：同一条动作在报价表与合法枚举里必须认得出来是同一个 */
function actIdentity(act: PlayAction | undefined): string {
    if (!act) return 'pass'
    const targets = (act.targetIndices ?? []).join(',')
    if (act.kind === 'card') return `card:${act.cardId}:${targets}`
    return `skill:${act.skillId}:${targets}:${(act.cardIds ?? []).join(',')}`
}

/**
 * 在一个已冻结的局面与一份出牌轨迹上做配对比较。
 *
 * 抽成独立函数是为了让扫描复用现场快照：扫描跑完整局时，每个分歧点的「动作前局面」
 * 已经在手上，不需要再逐点重放整局（那会把一局 2 秒变成每点 2 秒）。
 */
function measure(before: GameState, trace: PlayTrace, seed: number, step: number, options: Options): AbReport {
    const empty = emptyReport(seed, step, options)
    const active = before.generals[before.activeGeneralIndex]
    const playerId = active?.playerId
    if (!playerId) return { ...empty, skipped: '行动者没有 playerId' }

    // 被选中的候选没有可执行动作时，比较没有基准（只能 vs PASS，测不出「换一条会怎样」），
    // 与其给一个 inconclusive 的报告，不如显式跳过——批量扫描时这类点要计入覆盖率分母。
    const picked = trace.candidates.find((candidate) => candidate.chosen === true)
    if (!picked) return { ...empty, skipped: '该步没有选中候选' }
    if (!picked.act) return { ...empty, skipped: `被选中的候选（${picked.key}）没有可执行动作（run 闭包）` }

    const probes = pickProbes(trace, options.limit)
    // 局限 3 的补口：报价表之外的动作（引擎接受、规则层从没报价）默认不在视野里。
    // --include-legal 把它们并进候选池——这才是「AI 没想到的动作到底好不好」的直接测法，
    // 比统计漏报价条数有用：统计会混进「能出但不该出」（只能打队友的杀、溢出时才该喝的酒），
    // 推演不会——它直接给出换这条走值不值。
    if (options.includeLegal) {
        const known = new Set(probes.map((probe) => actIdentity(probe.act)))
        // 技能优先占配额：牌的「能出但不该出」噪声很大（拆自己人、溢出时才喝的酒），
        // 而且一张牌按目标就能裂成好几条——实测 `--legal-extra=4` 会被【过河拆桥】的四个目标
        // 一次吃光（seed=2006 step=71），技能漏报价永远挤不进候选池。技能才是「压根不会用」的那一层。
        const legalActions = enumeratePlayActions(before, playerId, true)
        const ordered = [
            ...legalActions.filter((action) => action.kind === 'skill'),
            ...legalActions.filter((action) => action.kind === 'card'),
        ]
        let addedLegal = 0
        for (const action of ordered) {
            const identity = actIdentity(action.act)
            if (known.has(identity)) continue
            // 枚举只说「引擎接受这个动作」，具体目标下仍可能被拒（距离、目标守卫、次数）。
            // 被拒的动作必须以「落子失败」的方式剔除：否则它会以「只推进、什么都没做」的分数
            // 混进候选池，读起来像「这条动作和 PASS 差不多」，其实是「这条动作根本没执行」。
            const smoke = cloneGameState(before)
            if (!smoke || !applyPlayAction(smoke, playerId, action.act)) continue
            known.add(identity)
            const targets = action.act.targetIndices ?? []
            probes.push({
                key: `legal:${action.label}${targets.length > 0 ? `→${targets.join(',')}` : ''}`,
                act: action.act, ruleScore: 0, chosen: false,
            })
            addedLegal += 1
            if (addedLegal >= options.legalExtra) break
        }
    }
    const chosenKey = probes.find((probe) => probe.chosen)?.key ?? null
    const knownIds = before.generals.map((_, index) =>
        new Set(knownHand(before, index).map((card) => card.id)))

    // 同一 worldSeed 跑遍所有候选：定牌世界、对手策略、随机序列全同，
    // 差值只来自根动作。换 seed 重洗一次世界，就是一组新的配对样本。
    const perWorld: Array<Map<string, number | null>> = []
    for (let w = 0; w < options.worlds; w++) {
        const worldSeed = seed * 131 + step * 17 + w
        const world = sampleWorld(before, playerId, knownIds, worldSeed, false)
        if (!world) continue
        const row = new Map<string, number | null>()
        for (const probe of probes) {
            const score = withSampledWorld(
                before, playerId, knownIds, worldSeed,
                (clone) => (probe.act ? applyPlayAction(clone, playerId, probe.act) : true),
                { plies: options.plies, world },
            )
            row.set(probe.key, score)
        }
        perWorld.push(row)
    }

    const stats: CandidateStat[] = probes.map((probe) => {
        const values = perWorld
            .map((row) => row.get(probe.key))
            .filter((value): value is number => typeof value === 'number')
        const mean = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : null
        return {
            key: probe.key,
            ruleScore: Math.round(probe.ruleScore),
            chosen: probe.chosen,
            validWorlds: values.length,
            mean,
            diffMean: null,
            pairWinRate: null,
        }
    })

    // 配对差：以被选中的那条为基准，逐世界作差。缺一侧的世界不参与，
    // 否则「动作在某个世界非法」会被误算成 0 分。
    const chosenStat = stats.find((stat) => stat.chosen)
    if (chosenStat && chosenStat.mean !== null) {
        for (const stat of stats) {
            const diffs: number[] = []
            for (const row of perWorld) {
                const mine = row.get(stat.key)
                const base = row.get(chosenStat.key)
                if (typeof mine !== 'number' || typeof base !== 'number') continue
                diffs.push(mine - base)
            }
            if (diffs.length === 0) continue
            stat.diffMean = diffs.reduce((a, b) => a + b, 0) / diffs.length
            const wins = diffs.reduce((sum, diff) => sum + (diff > 0 ? 1 : diff === 0 ? 0.5 : 0), 0)
            stat.pairWinRate = wins / diffs.length
        }
    }

    const valid = stats.filter((stat) => stat.mean !== null)
    const best = valid.length > 0
        ? valid.reduce((a, b) => ((b.mean ?? 0) > (a.mean ?? 0) ? b : a))
        : null
    const decided = best && chosenStat && best.key !== chosenStat.key
        && best.pairWinRate !== null && best.pairWinRate >= MIN_PAIR_WIN_RATE
        && best.validWorlds >= MIN_WORLDS && perWorld.length >= MIN_WORLDS

    return {
        ...empty,
        worlds: perWorld.length,
        activeIndex: before.activeGeneralIndex,
        activeFaction: active ? String(active.faction) : null,
        chosen: chosenKey,
        best: best?.key ?? null,
        verdict: decided ? 'misplay' : 'ok',
        gap: decided && best && chosenStat ? (best.mean ?? 0) - (chosenStat.mean ?? 0) : null,
        candidates: stats,
    }
}

/** 建局 + 推进到第 step 步之前，返回该步的「动作前局面」 */
function reachStep(seed: number, step: number, options: Options): { state: GameState; skipped: string | null } {
    const state = createLocalMatch(options.faction, seed, false, options.pool)
    if (options.pointGenerals.length > 0) {
        const outcome = applyPointGenerals(state, options.pointGenerals, options.pointSide)
        if (outcome && 'error' in outcome) return { state, skipped: outcome.error }
    }
    if (step > 0) {
        const first = runSelfPlayLoop(seed, state, { maxSteps: step, resumeStalledOnStuck: true })
        if (state.phase === GamePhase.GAME_OVER || first.steps < step) {
            return { state, skipped: `对局在第 ${first.steps} 步结束，取不到第 ${step} 步` }
        }
    }
    return { state, skipped: null }
}

/**
 * 在第 step 步执行前冻结局面并取出该步的出牌轨迹。
 *
 * 分两段跑而不抛异常中断：主循环的 steps 是局部计数，先跑到 step 再单独走一步，
 * 第二段只需要克隆一次局面，整局重放不必为每一步付克隆成本。
 */
function captureStep(state: GameState, seed: number, step: number): {
    before: GameState | null
    trace: PlayTrace | null
    skipped: string | null
} {
    let before: GameState | null = null
    let trace: PlayTrace | null = null
    let other: string | null = null
    runSelfPlayLoop(seed, state, {
        maxSteps: 1,
        resumeStalledOnStuck: true,
        step: {
            withPrior: true,
            onBeforeAct: (current) => { before = cloneGameState(current) },
        },
        onDecision: (decision) => {
            if (decision.play) trace = decision.play
            else if (decision.respond) other = `respond:${decision.respond.pendingType}`
            else if (decision.discard) other = 'discard'
            else if (decision.skill) other = `skill:${decision.skill.skillId}`
        },
    })
    if (!trace) {
        return { before: null, trace: null, skipped: `第 ${step} 步不是出牌决策（${other ?? '无决策'}）` }
    }
    return { before, trace, skipped: null }
}

function analyze(seed: number, step: number, options: Options): AbReport {
    const reached = reachStep(seed, step, options)
    if (reached.skipped) return { ...emptyReport(seed, step, options), skipped: reached.skipped }
    const captured = captureStep(reached.state, seed, step)
    if (captured.skipped || !captured.before || !captured.trace) {
        return { ...emptyReport(seed, step, options), skipped: captured.skipped ?? '取不到动作前局面' }
    }
    return measure(captured.before, captured.trace, seed, step, options)
}

/**
 * 跑完整局，把「规则分最高的候选不是被选中的那条」的决策点逐个做 A/B。
 *
 * 只在需要时克隆局面：一局几百步，无差别快照会把扫描的固定成本抬上一个量级；
 * 达到每局上限后停止快照，整局继续跑完（要的是决策点，不是胜负）。
 */
/** --legal-gap 的输出行：漏报价的动作按可读标签聚合 */
interface LegalGapTally {
    kind: 'card' | 'skill'
    label: string
    count: number
    /** 首次出现的位置，方便直接拿去单点复跑 */
    first: string
}

/**
 * 扫描一局里「引擎接受、报价表完全没提到」的动作。
 *
 * 只统计出牌决策：那是 AI 唯一能自由选动作的时点；响应阶段的目标由引擎顺序驱动，
 * 「没报价」在那里不代表漏考虑。计数单位是「决策 × 动作」，同一张牌在多个决策里漏会算多次。
 */
function scanLegalGapGame(seed: number, options: Options, tally: Map<string, LegalGapTally>,
    stats: { decisions: number; withGap: number }): void {
    let before: GameState | null = null
    runSelfPlayGame(seed, options.faction, {
        poolVersion: options.pool,
        onSnapshot: (state) => { before = cloneGameState(state) },
        onDecision: (decision) => {
            const play = decision.play
            const snapshot = before
            before = null
            if (!play || !snapshot) return
            // playerId 不在 trace 上：行动者由「动作前局面」指向，与 measure 同一取法
            const playerId = snapshot.generals[snapshot.activeGeneralIndex]?.playerId
            if (!playerId) return
            const actions = enumeratePlayActions(snapshot, playerId)
            if (actions.length === 0) return
            stats.decisions += 1
            const labelOfCard = (cardId: string) => snapshot.generals
                .map((g) => g.hand.find((c) => c.id === cardId)?.name)
                .find((name) => !!name)
            const gap = legalGap(play, actions, labelOfCard)
            if (gap.length === 0) return
            stats.withGap += 1
            for (const action of gap) {
                const key = `${action.kind}:${action.label}`
                const prev = tally.get(key)
                tally.set(key, prev
                    ? { ...prev, count: prev.count + 1 }
                    : { kind: action.kind, label: action.label, count: 1, first: `seed=${seed} step=${decision.step}` })
            }
        },
    })
}

/** 扫描一局：把所有「规则分最高却不是最终选择」的决策点取下来做配对推演。
 *  同时统计 uncomparable —— 被选中的候选没有可执行动作、因而无法参与比较的决策数。
 *  它是覆盖率指标：这个数长期不为 0，说明扫描看到的「错手」被抽走了多少。 */
function scanGame(seed: number, options: Options, top: number): { reports: AbReport[]; uncomparable: number; uncomparableKeys: string[] } {
    const reports: AbReport[] = []
    const uncomparableKeys: string[] = []
    let before: GameState | null = null
    let armed = true
    runSelfPlayGame(seed, options.faction, {
        poolVersion: options.pool,
        setup: options.pointGenerals.length > 0
            ? (state) => {
                const outcome = applyPointGenerals(state, options.pointGenerals, options.pointSide)
                if (outcome && 'error' in outcome) throw new Error(outcome.error)
            }
            : undefined,
        onSnapshot: (state) => { if (armed) before = cloneGameState(state) },
        onDecision: (decision) => {
            if (!decision.play) return
            const snapshot = before
            before = null
            if (!armed || !snapshot) return
            const chosen = decision.play.candidates.find((candidate) => candidate.chosen === true)
            if (chosen && chosen.act === undefined) uncomparableKeys.push(chosen.key)
            if (!ruleDisagreement(decision.play)) return
            reports.push(measure(snapshot, decision.play, seed, decision.step, options))
            if (reports.length >= top) armed = false
        },
    })
    takeRejectedActions()
    return { reports, uncomparable: uncomparableKeys.length, uncomparableKeys }
}

/**
 * 秩审计：规则层自认「没有矛盾」的点，推演下到底站不站得住。
 *
 * `--scan` 只测「规则分最高 ≠ 被选中」的点，20 局只出 2 个——因为 AI 最终选的就是规则分最高那条。
 * 但「牌序差」不是规则层内部打架，而是「规则层排第一的那条，推演下来不如排第二的」；
 * 这种点规则层自己永远看不出来，只会被当成「已经算对了」。
 *
 * 所以这里反过来：**只在规则层自洽的点上**按 `sampleEvery` 抽样，看推演冠军是不是同一条。
 * `1 - flips/audited` 就是规则层排序的真实命中率；接近随机（1/候选数）说明规则分没有信息量。
 */
function rankAuditGame(
    seed: number, options: Options, sampleEvery: number,
): { points: number; audited: number; flips: number; byRound: Map<number, { audited: number; flips: number }>; reports: AbReport[] } {
    const reports: AbReport[] = []
    const byRound = new Map<number, { audited: number; flips: number }>()
    let before: GameState | null = null
    let points = 0
    let audited = 0
    const onSnapshot = (state: GameState) => { before = cloneGameState(state) }
    const onDecision = (decision: SelfPlayDecision) => {
        if (!decision.play) return
        const snapshot = before
        before = null
        if (!snapshot) return
        // 规则层自相矛盾的点归 --scan，两把尺子不重叠，否则翻盘率会被同一批点重复计
        if (ruleDisagreement(decision.play)) return
        const chosen = decision.play.candidates.find((candidate) => candidate.chosen === true)
        if (!chosen?.act) return
        points += 1
        if (points % sampleEvery !== 0) return
        audited += 1
        const report = measure(snapshot, decision.play, seed, decision.step, options)
        reports.push(report)
        // 按轮次分层：残局里双方分数都趋同于终局值（dump 里常见 median=10000），
        // 这时「推演冠军」只反映「谁先打完」，不是牌序错误。不分开就会把残局噪声算进命中率。
        const round = snapshot.roundState?.roundNumber ?? 0
        const bucket = byRound.get(round) ?? { audited: 0, flips: 0 }
        bucket.audited += 1
        if (report.verdict === 'misplay') bucket.flips += 1
        byRound.set(round, bucket)
    }
    if (options.mode === 'pair') {
        runPairSelfPlay(seed, options.faction, { poolVersion: options.pool, onSnapshot, onDecision })
    } else if (options.mode === 'ddz') {
        runDdzSelfPlay(options.ddzSide, seed, { poolVersion: options.pool, onSnapshot, onDecision })
    } else {
        runSelfPlayGame(seed, options.faction, {
            poolVersion: options.pool,
            setup: options.pointGenerals.length > 0
                ? (state) => {
                    const outcome = applyPointGenerals(state, options.pointGenerals, options.pointSide)
                    if (outcome && 'error' in outcome) throw new Error(outcome.error)
                }
                : undefined,
            onSnapshot,
            onDecision,
        })
    }
    takeRejectedActions()
    return {
        points,
        audited,
        flips: reports.filter((report) => report.verdict === 'misplay').length,
        byRound,
        reports,
    }
}

function format(report: AbReport): string {
    if (report.skipped) return `seed=${report.seed} step=${report.step} 跳过：${report.skipped}`
    const lines: string[] = []
    lines.push(`seed=${report.seed} step=${report.step} mode=${report.gameMode} pool=${report.pool} `
        + `active=${report.activeIndex} faction=${report.activeFaction} `
        + `worlds=${report.worlds} plies=${report.plies} fast=${report.fast}`)
    lines.push(`chosen=${report.chosen} best=${report.best} verdict=${report.verdict}`
        + (report.gap === null ? '' : ` gap=${report.gap.toFixed(1)}`))
    lines.push('  候选                 规则分   均值      vs所选    配对胜率')
    for (const stat of report.candidates) {
        const mean = stat.mean === null ? '非法' : stat.mean.toFixed(1)
        const diff = stat.diffMean === null ? '-' : stat.diffMean.toFixed(1)
        const rate = stat.pairWinRate === null ? '-' : `${(stat.pairWinRate * 100).toFixed(0)}%`
        lines.push(`  ${stat.chosen ? '*' : ' '} ${stat.key.padEnd(18)} ${String(stat.ruleScore).padStart(5)} `
            + `${mean.padStart(7)}  ${diff.padStart(7)}  ${rate.padStart(6)}`)
    }
    return lines.join('\n')
}

// ── 入口 ──────────────────────────────────────────────────────
const modeArg = readArg('mode') ?? 'classic'
if (modeArg !== 'classic' && modeArg !== 'pair' && modeArg !== 'ddz') {
    console.error('--mode 只能是 classic / pair / ddz')
    process.exit(2)
}
const ddzSideArg = readArg('ddz-side') ?? 'landlord'
if (ddzSideArg !== 'landlord' && ddzSideArg !== 'farmers') {
    console.error('--ddz-side 只能是 landlord / farmers')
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
const pointGenerals = (readArg('generals') ?? '').split(',').map((id) => id.trim()).filter(Boolean)
const pointSideRaw = readArg('generals-side') ?? 'both'
if (pointSideRaw !== 'warm' && pointSideRaw !== 'cool' && pointSideRaw !== 'both') {
    console.error('--generals-side 只能是 warm / cool / both')
    process.exit(2)
}
if (pointGenerals.length > 0) {
    const pool = getGeneralPool(poolArg)
    const unknown = pointGenerals.filter((id) => !pool.some((general) => general.id === id))
    if (unknown.length > 0) {
        console.error(`--generals 里有不在 ${poolArg} 池的武将：${unknown.join(', ')}`)
        process.exit(2)
    }
}

const fast = !hasFlag('full')
if (fast) {
    // 与 --fast 同口径：重放必须走规则层，否则一次重放就是几分钟
    loadPatchBank({
        warm: {
            id: 'decision-ab', rules: [], experiments: {
                macro_pimc: false, play_rollout: false, value_prior: false,
                respond_rollout: false, negate_rollout: false,
            },
        },
        cool: {
            id: 'decision-ab', rules: [], experiments: {
                macro_pimc: false, play_rollout: false, value_prior: false,
                respond_rollout: false, negate_rollout: false,
            },
        },
    })
}

const options: Options = {
    pool: poolArg,
    mode: modeArg as AuditMode,
    ddzSide: ddzSideArg as LandlordSide,
    faction: (factionArg === 'warm' ? Faction.WARM : Faction.COOL),
    pointGenerals,
    pointSide: pointSideRaw as 'warm' | 'cool' | 'both',
    worlds: positiveInt('worlds', 8),
    // 默认 12 而不是 8：8 步时同一批点的三条「疑似错手」深推后全部翻成 ok（配对胜率 43%–57%），
    // 也就是浅层在报假阳性。12 步与 300 步（打到终局）在这批点上判定一致，成本只有 1/25。
    plies: positiveInt('plies', 12),
    limit: positiveInt('candidates', 4),
    fast,
    includeLegal: hasFlag('include-legal'),
    legalExtra: positiveInt('legal-extra', 4),
}

/** 引擎在卡死时会往 stdout 打局面；本入口的 stdout 只留报告 */
const noise: string[] = []
const realLog = console.log
const mute = (...args: unknown[]) => {
    if (noise.length < 100) noise.push(args.map((value) => String(value)).join(' '))
}

takeRejectedActions()
const json = hasFlag('json') || readArg('format') === 'json'
const startedAt = Date.now()
const reports: AbReport[] = []
const scan = hasFlag('scan')
const legalGapMode = hasFlag('legal-gap')
const rankAuditMode = hasFlag('rank-audit')
if (options.mode !== 'classic' && !rankAuditMode) {
    console.error('pair / ddz 当前只开放 --rank-audit；单点、scan 与 legal-gap 仍使用 classic')
    process.exit(2)
}
if (options.mode !== 'classic' && options.pointGenerals.length > 0) {
    console.error('pair / ddz 秩审计暂不支持 --generals 强制阵容')
    process.exit(2)
}
// 秩审计的抽样统计：翻盘率要跟「测了多少点」一起看，单看个数会被抽样密度带跑
const rankAudit = { points: 0, audited: 0, flips: 0 }
const rankByRound = new Map<number, { audited: number; flips: number }>()
const skippedReports: AbReport[] = []
// 扫描时被选中的候选没有可执行动作、因而无法参与比较的决策数（覆盖率指标）
let uncomparable = 0
// 这些决策被选中的是哪一类键：补 act 就照这张表做，不用再靠猜
const uncomparableByKey = new Map<string, number>()
/** --legal-gap：报价表漏掉的动作，按可读标签累计 */
const legalGaps = new Map<string, LegalGapTally>()

console.log = mute
console.error = mute
console.warn = mute
try {
    if (legalGapMode) {
        const from = Number(readArg('from') ?? 2000)
        if (!Number.isInteger(from) || from < 0) {
            console.error('--from 需为非负整数')
            process.exit(2)
        }
        const count = positiveInt('count', 10)
        const stats = { decisions: 0, withGap: 0 }
        for (let offset = 0; offset < count; offset++) {
            scanLegalGapGame(from + offset, options, legalGaps, stats)
        }
        takeRejectedActions()
        const rows = [...legalGaps.values()].sort((a, b) => b.count - a.count)
        const elapsed = Date.now() - startedAt
        if (json) {
            process.stdout.write(`${JSON.stringify({
                schema: 1, mode: 'legal-gap', elapsedMs: elapsed,
                games: count, from, decisions: stats.decisions, withGap: stats.withGap,
                rows,
            })}\n`)
        } else {
            realLog(`扫描 ${count} 局（${from} 起）：出牌决策 ${stats.decisions} 个，`
                + `其中 ${stats.withGap} 个有「引擎接受但报价表没提」的动作，`
                + `共 ${rows.reduce((sum, row) => sum + row.count, 0)} 条，耗时 ${(elapsed / 1000).toFixed(1)} 秒\n`)
            // 这张表是宽口径：引擎准入比 AI 的策略门槛宽，所以它必然混进「能出但不该出」
            // （拆自己人、次数已用满的技能、溢出时才该喝的酒）。它的用途是给 --include-legal 挑候选，
            // 不是自己下结论——判「值不值得」只能靠推演。
            realLog('口径：宽表。要判这些动作该不该做，用 --include-legal 让 A/B 直接比。\n')
            if (rows.length === 0) realLog('没有漏报价。\n')
            for (const row of rows.slice(0, 20)) {
                realLog(`  ${row.kind === 'card' ? '牌' : '技'} ${row.label} × ${row.count}（首次 ${row.first}）\n`)
            }
            if (rows.length > 20) realLog(`（另有 ${rows.length - 20} 类未打印，用 --json 取全量）\n`)
        }
    } else if (rankAuditMode) {
        const from = Number(readArg('from') ?? 2000)
        if (!Number.isInteger(from) || from < 0) {
            console.error('--from 需为非负整数')
            process.exit(2)
        }
        const count = positiveInt('count', 10)
        const sampleEvery = positiveInt('rank-sample', 6)
        for (let offset = 0; offset < count; offset++) {
            const audited = rankAuditGame(from + offset, options, sampleEvery)
            reports.push(...audited.reports)
            rankAudit.points += audited.points
            rankAudit.audited += audited.audited
            rankAudit.flips += audited.flips
            for (const [round, bucket] of audited.byRound) {
                const merged = rankByRound.get(round) ?? { audited: 0, flips: 0 }
                merged.audited += bucket.audited
                merged.flips += bucket.flips
                rankByRound.set(round, merged)
            }
        }
    } else if (scan) {
        const from = Number(readArg('from') ?? 2000)
        if (!Number.isInteger(from) || from < 0) {
            console.error('--from 需为非负整数')
            process.exit(2)
        }
        const count = positiveInt('count', 10)
        const top = positiveInt('top', 6)
        for (let offset = 0; offset < count; offset++) {
            const scanned = scanGame(from + offset, options, top)
            reports.push(...scanned.reports)
            uncomparable += scanned.uncomparable
            for (const key of scanned.uncomparableKeys) {
                uncomparableByKey.set(key, (uncomparableByKey.get(key) ?? 0) + 1)
            }
        }
    } else if (readArg('batch')) {
        const batchPath = readArg('batch')!
        let jobs: Array<{ seed: number; step: number }> = []
        try {
            const parsed = JSON.parse(readFileSync(batchPath, 'utf8')) as Array<{ seed: number; step: number }>
            jobs = parsed.filter((item) => Number.isInteger(item.seed) && Number.isInteger(item.step))
            if (jobs.length === 0) {
                console.error(`--batch 里没有合法的 {seed, step}：${batchPath}`)
                process.exit(2)
            }
        } catch (error) {
            console.error(`--batch 读取失败：${batchPath}：${(error as Error).message}`)
            process.exit(2)
        }
        for (const job of jobs) reports.push(analyze(job.seed, job.step, options))
    } else {
        const seed = Number(readArg('seed'))
        const step = Number(readArg('step'))
        if (!Number.isInteger(seed) || seed < 0) {
            console.error('缺少合法的 --seed=<非负整数>（或用 --batch / --scan）')
            process.exit(2)
        }
        if (!Number.isInteger(step) || step < 0) {
            console.error('缺少合法的 --step=<非负整数>')
            process.exit(2)
        }
        reports.push(analyze(seed, step, options))
    }
} finally {
    console.log = realLog
    console.error = realLog
    console.warn = realLog
}

for (const report of reports) if (report.skipped) skippedReports.push(report)
const elapsedMs = Date.now() - startedAt
const misplays = reports.filter((report) => report.verdict === 'misplay')
// 扫描按证据强度排序：先看 gap 大的，再看有没有真正翻盘的
const ranked = [...misplays].sort((a, b) => (b.gap ?? 0) - (a.gap ?? 0))

// --legal-gap 自己已经把结果写完了：不闸住的话下面还会再吐一份空的 batch 报告，
// 重定向到文件就是两行 JSON，读的人才去猜哪行算数。
if (legalGapMode) {
    process.exitCode = 0
} else if (rankAuditMode) {
    const auditRate = rankAudit.audited > 0 ? rankAudit.flips / rankAudit.audited : 0
    const rounds = Object.fromEntries([...rankByRound].sort((a, b) => a[0] - b[0]))
    if (json) {
        const payload = {
            schema: 1, mode: 'rank-audit', gameMode: options.mode, pool: options.pool,
            ddzSide: options.mode === 'ddz' ? options.ddzSide : undefined,
            elapsedMs, games: positiveInt('count', 10),
            from: Number(readArg('from') ?? 2000), sampleEvery: positiveInt('rank-sample', 6),
            ...rankAudit, flipRate: auditRate, byRound: rounds,
            reports: ranked.concat(reports.filter((report) => report.verdict !== 'misplay')),
        }
        // 报告动辄几十 KB，走 shell 重定向会被终端宽度折断；--out 让 Node 直接落盘。
        const outPath = readArg('out')
        if (outPath) {
            writeFileSync(outPath, `${JSON.stringify(payload, null, 1)}\n`)
            realLog(`已写入 ${outPath}：审计 ${rankAudit.audited} 个，翻盘 ${rankAudit.flips} 个\n`)
        } else {
            process.stdout.write(`${JSON.stringify(payload)}\n`)
        }
    } else {
        realLog(`秩审计 ${positiveInt('count', 10)} 局（mode=${options.mode}，${readArg('from') ?? 2000} 起）：`
            + `规则层自洽的出牌决策 ${rankAudit.points} 个，`
            + `抽样审计 ${rankAudit.audited} 个（每 ${positiveInt('rank-sample', 6)} 个取 1），`
            + `其中推演翻盘 ${rankAudit.flips} 个（${(auditRate * 100).toFixed(0)}%），`
            + `耗时 ${(elapsedMs / 1000).toFixed(1)} 秒\n`)
        for (const [round, bucket] of [...rankByRound].sort((a, b) => a[0] - b[0])) {
            const rate = bucket.audited > 0 ? bucket.flips / bucket.audited : 0
            realLog(`  第 ${round} 轮：审计 ${bucket.audited} 个，翻盘 ${bucket.flips} 个（${(rate * 100).toFixed(0)}%）\n`)
        }
        realLog('口径：翻盘＝推演冠军胜率 ≥ 0.7 且有效世界 ≥ 6 才计。'
            + '规则层命中率 = 1 − 翻盘率；候选 4 条时随机水平是 25%，'
            + '命中率贴近 25% 说明规则分对排序没有信息量。'
            + '残局（第 3 轮起）双方分数趋同于终局值，那一层的翻盘多为「谁先打完」，不作为牌序证据。\n')
        for (const report of ranked.slice(0, 12)) realLog(`${format(report)}\n`)
        if (ranked.length > 12) realLog(`（另有 ${ranked.length - 12} 个翻盘点未打印，用 --json 取全量）`)
    }
} else if (json) {
    const payload = reports.length === 1 && !scan
        ? { ...reports[0], elapsedMs }
        : {
            schema: 1, mode: scan ? 'scan' : 'batch', elapsedMs,
            points: reports.length, misplays: misplays.length,
            skipped: skippedReports.length, uncomparable,
            uncomparableByKey: Object.fromEntries([...uncomparableByKey].sort((a, b) => b[1] - a[1])),
            reports: scan ? ranked.concat(reports.filter((report) => report.verdict !== 'misplay')) : reports,
        }
    process.stdout.write(`${JSON.stringify(payload)}\n`)
} else {
    if (scan) {
        realLog(`扫描 ${positiveInt('count', 10)} 局（${readArg('from') ?? 2000} 起）：`
            + `规则层分歧点 ${reports.length} 个，其中疑似错手 ${misplays.length} 个，`
            + `跳过 ${skippedReports.length} 个，`
            + `不可比较 ${uncomparable} 个（被选中候选无可执行动作），`
            + `耗时 ${(elapsedMs / 1000).toFixed(1)} 秒\n`)
        if (uncomparable > 0) {
            const top = [...uncomparableByKey].sort((a, b) => b[1] - a[1]).slice(0, 6)
            realLog(`不可比较分布：${top.map(([key, count]) => `${key} ${count}`).join('、')}\n`)
        }
        for (const report of ranked.slice(0, 12)) realLog(`${format(report)}\n`)
        if (ranked.length > 12) realLog(`（另有 ${ranked.length - 12} 个疑似错手未打印，用 --json 取全量）`)
    } else {
        for (const report of reports) realLog(`${format(report)}\n`)
        if (reports.length > 1) {
            realLog(`共 ${reports.length} 个决策点，疑似错手 ${misplays.length} 个，`
                + `跳过 ${skippedReports.length} 个，耗时 ${(elapsedMs / 1000).toFixed(1)} 秒`)
        }
    }
    if (noise.length > 0) realLog(`引擎输出 ${noise.length} 行（前 3 行）：\n  ${noise.slice(0, 3).join('\n  ')}`)
}
process.exitCode = !scan && reports.length === 1 && skippedReports.length === 1 ? 3 : 0