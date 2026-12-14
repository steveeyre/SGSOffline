/**
 * 评分标定探针（方案 A 第 1 步）：把「规则分差」换算成「胜率增量 ΔP」。
 *
 * 要回答的问题：`MACRO_MARGIN = 8`、`NEGATE_THRESHOLD ± 10`、`VALUE_SWAP_MARGIN`
 * 这些门槛，在胜率上到底值多少？现在没人知道 8 分是不是 3% 胜率，也不知道 20 分和 40 分
 * 是不是同一个量纲。门槛只能靠猜，A/B 的效应因此被稀释。
 *
 * 口径：
 * - 在真实自对弈里截下出牌决策点（`onSnapshot` 拿动作前局面、`onDecision` 拿带 act 的候选）；
 * - 每个点取规则分最高的前 K 条候选，**同一批定牌世界**里各跑一次到局终（不截断到 plies 步），
 *   胜负是标签，**不是**「搜索选了什么」——F-377 已证搜索只是复述规则；
 * - 同一世界内两两作差，得到 (Δ分, ΔP) 配对；Δ分是候选差，ΔP 是胜率差，
 *   配对消掉了「局面本身好不好打」这一层方差。
 *
 * 输出：按 Δ分 分桶的 ΔP、线性斜率（每分多少胜率）、Spearman 单调性、
 * 以及「ΔP 首次显著为正」的分差带——那才是任何门槛的下界。
 *
 * 用法：
 *   npm run probe:score-dp -- --games=4 --points=10 --worlds=4 --top=3
 *   npm run probe:score-dp -- --games=6 --json=.batch/score-dp.json
 *
 * 注意：默认走 --fast 口径（关掉 macro_pimc / play_rollout / value_prior / respond_rollout /
 * negate_rollout），否则单次推演就是分钟级。这里量的是规则分，不需要搜索参与。
 */
import { Faction, type GameState } from 'sgsoffline-shared'
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
// 副作用导入：ai-sim 的 deps（aiAct / handleUseCard / keepValue…）由 local-ai 注入，
// 少了这一行推演会在第一次落子时抛「deps 未初始化」。
import '../../src/engine/local-ai'
import { knownHand } from '../../src/engine/ai-memory'
import { applyPlayAction, cloneGameState, sampleWorld } from '../../src/engine/ai-sim'
import type { PlayAction } from '../../src/engine/ai-sim'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { PASS_SCORE } from '../../src/engine/ai-policy'
import { handleEndTurn } from '../../src/engine/turn-manager'
import { getGeneralPool, type GeneralPoolVersion } from '../../src/engine/generals'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { runSelfPlayLoop } from '../../src/engine/selfplay-loop'

const POOLS: GeneralPoolVersion[] = ['classic2013', 'balance', 'balance_ext', 'brawl']

/** 分桶边界：分差在这里是 0–100 量纲，5 分一档，越长越好 */
const BANDS: Array<[number, number]> = [[0, 1], [1, 5], [5, 10], [10, 20], [20, 40], [40, 1000]]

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

interface Arm {
    key: string
    score: number
    /** 缺省表示 PASS：不落子，直接续接停滞回合（等价于「本阶段不再出牌」） */
    act?: PlayAction
    isPass?: boolean
}

/** 一个决策点：动作前局面 + 前 K 条候选（含 PASS 与最差候选两个对照臂） */
interface Point {
    seed: number
    step: number
    before: GameState
    playerId: string
    faction: Faction
    arms: Arm[]
    worstKey: string | null
}

interface PairRow {
    seed: number
    step: number
    /** 高分候选 − 低分候选 */
    deltaScore: number
    /** 高分候选胜率 − 低分候选胜率（同一批世界配对） */
    deltaP: number
    pairs: number
    highKey: string
    lowKey: string
    /** 对照组：none = 候选之间的标定样本，pass = 与「过牌」比，worst = 与最差候选比 */
    control: 'none' | 'pass' | 'worst'
}

const poolArg = (readArg('pool') ?? 'brawl') as GeneralPoolVersion
if (!POOLS.includes(poolArg)) {
    console.error(`--pool 需在 ${POOLS.join('/')} 之内`)
    process.exit(2)
}
const games = positiveInt('games', 4)
const startSeed = Number(readArg('start-seed') ?? '2000') | 0
const pointsPerGame = positiveInt('points', 10)
const worlds = positiveInt('worlds', 4)
const topK = Math.max(2, positiveInt('top', 3))
const maxSteps = positiveInt('max-steps', 1200)
const jsonPath = readArg('json')

// 与 --fast 同口径：规则层重放必须关掉搜索，否则单点就是分钟级
loadPatchBank({
    warm: {
        id: 'score-dp', rules: [], experiments: {
            macro_pimc: false, play_rollout: false, value_prior: false,
            respond_rollout: false, negate_rollout: false,
        },
    },
    cool: {
        id: 'score-dp', rules: [], experiments: {
            macro_pimc: false, play_rollout: false, value_prior: false,
            respond_rollout: false, negate_rollout: false,
        },
    },
})

/** 收集一局的决策点 */
function collectPoints(seed: number, faction: Faction, out: Point[]): void {
    let snapshot: GameState | null = null
    let taken = 0
    runSelfPlayGame(seed, faction, {
        poolVersion: poolArg,
        onSnapshot: (state) => { snapshot = cloneGameState(state) },
        onDecision: (decision) => {
            const before = snapshot
            snapshot = null
            const play = decision.play
            if (!play || !before) return
            if (taken >= pointsPerGame) return
            const playerId = before.generals[before.activeGeneralIndex]?.playerId
            if (!playerId) return
            const activeFaction = before.players[playerId]?.faction
            if (!activeFaction) return
            const ranked = play.candidates
                .filter((candidate) => candidate.act !== undefined)
                .map((candidate) => ({
                    key: candidate.key,
                    score: candidate.final ?? candidate.score,
                    act: candidate.act as PlayAction,
                }))
                .sort((a, b) => b.score - a.score)
            if (ranked.length < 2) return
            // 全是废牌互相比没有信息量：最高分都不过 PASS 门槛时，「选哪张」几乎等价于空过
            if (ranked[0].score < 20) return
            // 同一条动作重复报价（同卡不同目标之外）会让 ΔP 恒为 0，直接去重
            const seen = new Set<string>()
            const arms: Arm[] = []
            for (const entry of ranked) {
                const signature = entry.act.kind === 'card'
                    ? `c:${entry.act.cardId}:${(entry.act.targetIndices ?? []).join(',')}`
                    : `s:${entry.act.skillId}:${(entry.act.targetIndices ?? []).join(',')}:${(entry.act.cardIds ?? []).join(',')}`
                if (seen.has(signature)) continue
                seen.add(signature)
                arms.push(entry)
                if (arms.length >= topK) break
            }
            if (arms.length < 2) return
            // 对照组：最差候选（分数最低但仍在候选表里）。标尺必须先证明「分数差很多 → 胜率差很多」，
            // 否则 ΔP≈0 只是探针没有分辨率，而不是评分没有信号。
            const worst = ranked[ranked.length - 1]
            let worstKey: string | null = null
            if (worst && !arms.some((arm) => arm.key === worst.key)) {
                arms.push(worst)
                worstKey = worst.key
            }
            // 第二个对照臂：真的过牌（不落子 → 续接停滞回合）。它是「该不该出牌」那一侧的门槛，
            // 也是整把标尺的功率标定：如果 top 与过牌都测不出差，探针就没有分辨率。
            arms.push({ key: 'PASS', score: PASS_SCORE, isPass: true })
            out.push({
                seed, step: decision.step, before, playerId, faction: activeFaction, arms, worstKey,
            })
            taken += 1
        },
    })
}

interface ArmResult {
    wins: number
    losses: number
    unknown: number
    /** 逐世界结果：1 胜 / 0 负 / null 未知（未在 plies 内结束） */
    perWorld: Array<number | null>
}

function evaluatePoint(point: Point, worldSeeds: number[]): Map<string, ArmResult> {
    const knownIds = point.before.generals.map((_, index) =>
        new Set(knownHand(point.before, index).map((card) => card.id)))
    const results = new Map<string, ArmResult>()
    for (const arm of point.arms) {
        results.set(arm.key, { wins: 0, losses: 0, unknown: 0, perWorld: [] })
    }
    for (const worldSeed of worldSeeds) {
        for (const arm of point.arms) {
            const result = results.get(arm.key)!
            // 每个 arm 各拿一份独立采样世界：共用同一份会被前一条线的落子改掉
            const world = sampleWorld(point.before, point.playerId, knownIds, worldSeed, false)
            if (!world) {
                result.unknown += 1
                result.perWorld.push(null)
                continue
            }
            if (arm.isPass) {
                // 过牌：与 AI 自己放弃出牌时完全同一条路径（local-ai 的 handleEndTurn），
                // 不是「什么都不做然后让循环继续」——那样 AI 会照旧打出最高分那张，PASS 就退化成 top。
                const ended = handleEndTurn(world, point.playerId)
                if (ended) {
                    result.unknown += 1
                    result.perWorld.push(null)
                    continue
                }
            } else if (!arm.act || !applyPlayAction(world, point.playerId, arm.act)) {
                result.unknown += 1
                result.perWorld.push(null)
                continue
            }
            // 同一世界（同 seed）续跑到局终：双方策略与随机序列相同，差值只剩根动作
            const loop = runSelfPlayLoop(worldSeed, world, {
                maxSteps,
                resumeStalledOnStuck: true,
            })
            if (!loop.ok || !loop.winner) {
                result.unknown += 1
                result.perWorld.push(null)
                if (process.argv.includes('--debug')) {
                    console.log(`  [debug] arm=${arm.key} ok=${loop.ok} winner=${String(loop.winner)} steps=${loop.steps}`)
                }
                continue
            }
            const won = loop.winner === point.faction
            if (won) { result.wins += 1; result.perWorld.push(1) }
            else { result.losses += 1; result.perWorld.push(0) }
        }
    }
    return results
}

function mean(values: number[]): number {
    return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0
}

function sd(values: number[]): number {
    if (values.length < 2) return 0
    const m = mean(values)
    return Math.sqrt(values.reduce((acc, v) => acc + (v - m) ** 2, 0) / (values.length - 1))
}

/** 秩相关：分差越大，ΔP 是否越大 */
function spearman(xs: number[], ys: number[]): number {
    const rank = (values: number[]): number[] => {
        const order = values.map((value, index) => ({ value, index }))
            .sort((a, b) => a.value - b.value)
        const ranks = new Array<number>(values.length)
        let i = 0
        while (i < order.length) {
            let j = i
            while (j + 1 < order.length && order[j + 1].value === order[i].value) j += 1
            const shared = (i + j) / 2 + 1
            for (let k = i; k <= j; k++) ranks[order[k].index] = shared
            i = j + 1
        }
        return ranks
    }
    const rx = rank(xs)
    const ry = rank(ys)
    const mx = mean(rx)
    const my = mean(ry)
    let num = 0
    let dx = 0
    let dy = 0
    for (let i = 0; i < rx.length; i++) {
        num += (rx[i] - mx) * (ry[i] - my)
        dx += (rx[i] - mx) ** 2
        dy += (ry[i] - my) ** 2
    }
    return dx > 0 && dy > 0 ? num / Math.sqrt(dx * dy) : 0
}

function main(): void {
    const pool = getGeneralPool(poolArg)
    if (!pool) {
        console.error(`未知武将池 ${poolArg}`)
        process.exit(2)
    }
    const started = Date.now()
    const points: Point[] = []
    for (let i = 0; i < games; i++) {
        const seed = startSeed + i
        const faction = i % 2 === 0 ? Faction.WARM : Faction.COOL
        collectPoints(seed, faction, points)
    }
    console.log(`收集：${points.length} 个决策点（${games} 局，每局上限 ${pointsPerGame}）`)

    const rows: PairRow[] = []
    let armUnknown = 0
    let armTotal = 0
    for (const point of points) {
        const worldSeeds = point.arms.length > 0
            ? Array.from({ length: worlds }, (_, w) => point.seed * 131 + point.step * 17 + w)
            : []
        const results = evaluatePoint(point, worldSeeds)
        for (const arm of point.arms) {
            const result = results.get(arm.key)!
            armUnknown += result.unknown
            armTotal += result.wins + result.losses + result.unknown
        }
        // 两两配对：同一世界内作差，缺一侧的世界不计
        const worstIndex = point.worstKey
            ? point.arms.findIndex((arm) => arm.key === point.worstKey)
            : -1
        for (let a = 0; a < point.arms.length; a++) {
            for (let b = a + 1; b < point.arms.length; b++) {
                const high = point.arms[a]
                const low = point.arms[b]
                // 对照臂只在「与最高分候选比」时入表：最差候选与 PASS 互比没有标定意义
                let control: PairRow['control'] = 'none'
                if (high.isPass || low.isPass) {
                    if (low.isPass && a === 0) control = 'pass'
                    else continue
                } else if (b === worstIndex) {
                    if (a !== 0) continue
                    control = 'worst'
                } else if (high.key === point.worstKey) continue
                const hi = results.get(high.key)!
                const lo = results.get(low.key)!
                let sum = 0
                let pairs = 0
                for (let w = 0; w < Math.min(hi.perWorld.length, lo.perWorld.length); w++) {
                    const hv = hi.perWorld[w]
                    const lv = lo.perWorld[w]
                    if (hv === null || lv === null) continue
                    sum += hv - lv
                    pairs += 1
                }
                if (pairs === 0) continue
                rows.push({
                    seed: point.seed, step: point.step,
                    deltaScore: high.score - low.score,
                    deltaP: sum / pairs, pairs,
                    highKey: high.key, lowKey: low.key,
                    control,
                })
            }
        }
        const okRate = armTotal > 0 ? 1 - armUnknown / armTotal : 0
        if (points.indexOf(point) % 5 === 0) {
            console.log(`  进度 ${points.indexOf(point) + 1}/${points.length}`
                + ` 已完成推演 ${Math.round(okRate * 100)}%  ${((Date.now() - started) / 1000).toFixed(0)}s`)
        }
    }

    const finishedRate = armTotal > 0 ? 1 - armUnknown / armTotal : 0
    console.log(`推演：${armTotal} 次 rollout，落到局终 ${(finishedRate * 100).toFixed(1)}%`
        + `（未结束按未知剔除），配对 ${rows.length} 条`)

    const calibration = rows.filter((row) => row.control === 'none')
    const passRows = rows.filter((row) => row.control === 'pass')
    const worstRows = rows.filter((row) => row.control === 'worst')
    const deltas = calibration.map((row) => row.deltaP)
    const scores = calibration.map((row) => row.deltaScore)
    const rho = spearman(scores, deltas)
    const slope = mean(calibration.map((row) => row.deltaScore > 0 ? row.deltaP / row.deltaScore : 0))
    const overall = mean(deltas)

    const line = (label: string, subset: PairRow[]): void => {
        if (subset.length === 0) {
            console.log(`  ${label}  n=0`)
            return
        }
        const values = subset.map((row) => row.deltaP)
        const m = mean(values)
        const se = values.length > 1 ? sd(values) / Math.sqrt(values.length) : 0
        const up = subset.filter((row) => row.deltaP > 0).length
        console.log(`  ${label}  n=${String(values.length).padStart(3)}`
            + `  ΔP=${(m * 100).toFixed(1).padStart(6)}%  ±${(se * 196).toFixed(1).padStart(5)}%`
            + `  正/负=${up}/${values.length - up}`
            + `  均分差=${mean(subset.map((row) => row.deltaScore)).toFixed(1)}`)
    }

    console.log('')
    console.log('对照组（先证明标尺有分辨率：分数差很大时，胜率差必须明显）')
    line('最高分 vs 过牌  ', passRows)
    line('最高分 vs 最差候选', worstRows)

    console.log('')
    console.log('Δ分 → ΔP 分桶（候选之间，配对口径；ΔP 为正表示高分候选更能赢）')
    for (const [low, high] of BANDS) {
        const bucket = calibration.filter((row) => row.deltaScore >= low && row.deltaScore < high)
        const label = `Δ分 ${String(low).padStart(3)}–${String(high === 1000 ? '∞' : high).padStart(3)}`
        line(label, bucket)
    }

    console.log('')
    console.log(`全样本 ΔP = ${(overall * 100).toFixed(2)}%（n=${calibration.length}）`)
    console.log(`单调性：Spearman ρ = ${rho.toFixed(3)}（>0 才是「分高者更能赢」）`)
    console.log(`斜率：约 ${(slope * 100).toFixed(2)}% 胜率 / 分（过原点线性近似）`)

    if (jsonPath) {
        mkdirSync(dirname(jsonPath), { recursive: true })
        writeFileSync(jsonPath, JSON.stringify({
            schema: 1, pool: poolArg, games, startSeed, pointsPerGame, worlds, topK, maxSteps,
            points: points.length,
            rollouts: armTotal,
            finishedRate,
            rho, slope, overall,
            controls: {
                pass: passRows.map((row) => row.deltaP),
                worst: worstRows.map((row) => row.deltaP),
            },
            rows,
        }, null, 2))
        console.log(`JSON 写入 ${jsonPath}`)
    }
}

main()

