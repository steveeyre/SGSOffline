/**
 * 爬塔批处理：单进程跑一局，把整局结果打成一行 JSON，由 batch-roguelike.mjs 汇总。
 *
 *   node <bundle> --seed=1000 --difficulty=1 --per-act=16 --max-rounds=20 [--search]
 *
 * 规则判定全部走 roguelike-run / roguelike-battle，本文件只负责推进节点、结算奖励与取材。
 * 默认关掉引擎的重搜索（PIMC / rollout）：爬塔残局里 rollout 会重入完整 aiAct，
 * 单步能拖到分钟级；批量只关心「这套规则和数值能不能跑通、在哪一层翻车」。
 */
import { loadPatchBank } from '../../../src/engine/ai-variant'
import { runRoguelikeBattle } from '../../../src/modes/Roguelike/roguelike-battle'
import { type MapNode, nodeById } from '../../../src/modes/Roguelike/roguelike-map'
import {
    applyBattleResult,
    beginInitialTactic,
    chooseTactic,
    clearPending,
    continueDuel,
    createRun,
    enterNode,
    nextChoices,
    pendingChoice,
    resolvePending,
    tacticCategoryOf,
    type BattleSpec,
    type Difficulty,
    type RunState,
} from '../../../src/modes/Roguelike/roguelike-run'
import { battleOptionsFor } from '../../../src/modes/Roguelike/roguelike-session'

const LIGHT_AI = {
    id: 'roguelike-batch-light',
    rules: [],
    experiments: {
        macro_pimc: false, macro_pimc_deep: false, macro_focus: false, macro_rep_topk: false,
        macro_sequential: false, play_rollout: false, respond_rollout: false, negate_rollout: false,
        peach_rollout: false, value_prior: false, ismcts_root: false, kill_expectimax: false,
        opponent_expectimax: false, leaf_features: false,
    },
}

function argValue(name: string, fallback: string): string {
    const token = process.argv.find(x => x.startsWith(`--${name}=`))
    return token ? token.slice(name.length + 3) : fallback
}

function argInt(name: string, fallback: number, min = 1): number {
    const raw = Number(argValue(name, String(fallback)))
    if (!Number.isInteger(raw) || raw < min) throw new Error(`--${name} 需为 ≥${min} 的整数`)
    return raw
}

const seed = argInt('seed', 1000, 0)
const difficulty = Math.min(6, argInt('difficulty', 1)) as Difficulty
const perAct = argInt('per-act', 16)
const maxRounds = argInt('max-rounds', 20)
const search = process.argv.includes('--search')
if (!search) loadPatchBank({ warm: LIGHT_AI, cool: LIGHT_AI })

interface BattleRecord {
    act: number
    layer: number
    kind: string
    label: string
    outcome: string
    ok: boolean
    rounds: number
    ownRounds: number
    steps: number
    broken: number
    reason: string
    ally: string[]
    enemies: string[]
    allyHp: number[]
}

/** 非交互模式下待决选项目动选第一项；兜底清掉，避免卡在弹窗上 */
function settlePending(run: RunState): void {
    let guard = 0
    while (pendingChoice(run) && guard++ < 20) resolvePending(run, 0)
    if (pendingChoice(run)) clearPending(run)
}

/** 路线选择：按种子与步数确定，避免所有局都走最左一条路 */
function pickChoice(run: RunState, step: number, choices: MapNode[]): MapNode {
    const hash = Math.abs((seed * 7919 + step * 104729 + run.act * 31) % 2147483647)
    return choices[hash % choices.length]
}

/** 打一个节点：斗将会拆成多场 1v1，逐场推进直到节点结算 */
function fightNode(run: RunState, node: MapNode, spec: BattleSpec, step: number, logs: BattleRecord[]): boolean {
    let current = spec
    for (let duel = 0; duel < 8; duel++) {
        const options = battleOptionsFor(run, current, seed * 1000 + step * 10 + duel)
        options.maxRounds = maxRounds
        const result = runRoguelikeBattle(options)
        logs.push({
            act: run.act,
            layer: node.layer,
            kind: node.kind,
            label: current.label,
            outcome: result.outcome,
            ok: result.ok,
            rounds: result.rounds,
            ownRounds: result.ownRounds,
            steps: result.steps,
            broken: result.broken,
            reason: result.reason,
            ally: current.deploy ?? run.roster,
            enemies: current.enemies,
            allyHp: result.allyHp,
        })
        applyBattleResult(run, node.id, result)
        if (!result.ok || result.outcome !== 'win') return false
        if (run.duel) {
            const next = continueDuel(run)
            if (!next) return false
            current = next
            continue
        }
        return true
    }
    return false
}

function play(): Record<string, unknown> {
    const started = Date.now()
    const run = createRun(seed, difficulty)
    // 与交互开局对齐：先抽初始战法三选一，非交互直接落第一项（否则批量永远少一个战法）
    beginInitialTactic(run)
    chooseTactic(run, 0)
    const battles: BattleRecord[] = []
    let steps = 0
    let actStep = 0
    let lastAct = run.act
    let lastNode: MapNode | undefined
    let truncated = false

    while (!run.cleared && !run.defeated && steps < perAct * 3 + 3) {
        if (actStep >= perAct) {
            truncated = true
            break
        }
        const choices = nextChoices(run)
        if (choices.length === 0) break
        const node = pickChoice(run, steps, choices)
        lastNode = node
        const res = enterNode(run, node.id)
        steps++
        actStep++

        if (res.kind === 'resolved') {
            settlePending(run)
            if (run.act !== lastAct) {
                lastAct = run.act
                actStep = 0
            }
            continue
        }

        fightNode(run, node, res.spec, steps, battles)
        settlePending(run)
        if (run.act !== lastAct) {
            lastAct = run.act
            actStep = 0
        }
    }

    // 通关或失败时，最后一层取当前所在节点
    const current = run.current ? nodeById(run.actMap, run.current) : undefined
    const bossLabels = battles.filter(b => b.kind === 'boss').map(b => b.label)
    const loss = battles.find(b => b.outcome !== 'win')

    return {
        seed,
        difficulty,
        ok: true,
        cleared: !!run.cleared,
        defeated: !!run.defeated,
        truncated,
        act: run.act,
        layer: (current ?? lastNode)?.layer ?? 0,
        nodes: run.nodesCleared,
        battles: battles.length,
        wins: battles.filter(b => b.outcome === 'win').length,
        gold: run.gold,
        deck: run.deck.length,
        tactics: run.tactics,
        tacticCategories: run.tactics.map(label => tacticCategoryOf(label) ?? '未分类'),
        tacticsCount: run.tactics.length,
        roster: run.roster,
        main: run.roster[0],
        bench: run.bench.length,
        skills: Object.values(run.generalSkills ?? {}).reduce((n, list) => n + list.length, 0),
        maxSlots: run.maxSlots,
        bossLabels,
        lossLabel: loss?.label,
        lossKind: loss?.kind,
        lossReason: loss?.reason,
        battlesLog: battles,
        ms: Date.now() - started,
    }
}

try {
    console.log(JSON.stringify(play()))
} catch (error) {
    const err = error as Error
    console.error(err?.stack ?? String(error))
    console.log(JSON.stringify({
        seed,
        difficulty,
        ok: false,
        error: { name: err?.name ?? 'Error', message: err?.message ?? String(error) },
    }))
    process.exit(1)
}
