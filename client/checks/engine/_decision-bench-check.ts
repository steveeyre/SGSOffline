/**
 * 冻结决策基准集的断言：
 *  - 采集出的快照能 JSON 往返（跨版本复用靠它）；
 *  - 同一局面重放当前 AI 能复现采集时记录的当选动作（快照 + 边状态足够）；
 *  - 评测不修改快照局面、返回配对统计，且 summary 汇总口径正确。
 */
import { check, finishChecks } from '../harness'
import '../../src/engine/local-ai'
import {
    BENCH_MIN_WORLDS, benchActIdentity, captureBenchStates, chooseOnFrozenState,
    evaluateFrozenState, selectStratifiedBenchStates, summarizeBench, type BenchState,
} from '../../src/engine/ai-decision-bench'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { takeRejectedActions } from '../../src/engine/game-actions'
import { getRandomCursor } from '../../src/engine/rng'

// 只跑规则层（与 ab:decision --fast 同口径），采集与推演都不触发深搜
const noSearch = {
    macro_pimc: false, play_rollout: false, value_prior: false,
    respond_rollout: false, negate_rollout: false,
}
loadPatchBank({
    warm: { id: 'decision-bench-check', rules: [], experiments: noSearch },
    cool: { id: 'decision-bench-check', rules: [], experiments: noSearch },
})

const captured = captureBenchStates({ pool: 'brawl', from: 1000, count: 1, perGame: 2, sampleEvery: 1 })
check('冻结采集：每局能采到出牌决策快照',
    captured.games === 1 && captured.states.length > 0 && captured.states.length <= 2,
    `states=${captured.states.length} playDecisions=${captured.playDecisions} 不可比较=${captured.uncomparable}`)

const point = captured.states[0]
check('冻结采集：快照带候选与唯一当选动作',
    !!point && point.schema === 1 && point.candidates.length > 0
    && point.candidates.filter((candidate) => candidate.chosen).length === 1
    && point.chosenKey === point.candidates.find((candidate) => candidate.chosen)?.key,
    point ? `${point.id} candidates=${point.candidates.map((candidate) => candidate.key).join(' ')} chosen=${point.chosenKey}` : '没有快照')

const roundTripped: BenchState | null = point
    ? JSON.parse(JSON.stringify(point)) as BenchState
    : null
check('冻结快照可 JSON 往返并保留边状态',
    !!roundTripped && Array.isArray(roundTripped.side?.memory)
    && typeof roundTripped.side?.randomCursor === 'number'
    && roundTripped.chosenKey === point.chosenKey,
    roundTripped ? `side.memory=${roundTripped.side?.memory.length ?? '缺失'}` : '没有快照')

// 重放当前 AI：采集时记下的当选动作必须能在这个冻结局面上原样选回来。
// 这条同时钉住「公开记忆/牌顶/随机游标」确实随快照冻结——漏掉边状态时这里会漂移。
if (roundTripped) {
    const cursorBefore = getRandomCursor()
    const chosenSnapshot = roundTripped.candidates.find((candidate) => candidate.chosen)
    const replayed = chooseOnFrozenState(roundTripped.state, roundTripped.seed, roundTripped.side)
    const sameChoice = !!chosenSnapshot && !!replayed.chosenAct
        && benchActIdentity(replayed.chosenAct) === benchActIdentity(chosenSnapshot.act)
    check('冻结快照重放：当前 AI 能复现采集时的当选动作', sameChoice,
        `采集=${chosenSnapshot ? benchActIdentity(chosenSnapshot.act) : '无'} `
        + `重放=${benchActIdentity(replayed.chosenAct ?? undefined)} 跳过=${replayed.skipped ?? '-'}`)
    check('冻结快照重放：不污染全局随机游标', getRandomCursor() === cursorBefore,
        `前=${cursorBefore} 后=${getRandomCursor()}`)

    const stateBefore = JSON.stringify(roundTripped.state)
    const result = evaluateFrozenState(roundTripped, { worlds: 2, plies: 4, limit: 3 })
    check('冻结评测：返回配对统计且不跳过',
        result.verdict !== 'skipped' && result.worlds > 0
        && result.candidates.some((candidate) => candidate.chosen)
        && typeof result.regret === 'number'
        && result.candidates.every((candidate) => candidate.validWorlds <= result.worlds),
        `verdict=${result.verdict} worlds=${result.worlds} 候选=${result.candidates.length} `
        + `regret=${result.regret ?? '-'} 跳过=${result.skipped ?? '-'}`)
    check('冻结评测：不修改快照里的局面', JSON.stringify(roundTripped.state) === stateBefore,
        'evaluateFrozenState 后 state 变了')
    const summary = summarizeBench([result])
    check('冻结汇总：点数与有效数一致',
        summary.points === 1 && summary.evaluated === (result.verdict === 'skipped' ? 0 : 1)
        && summary.misplays === (result.verdict === 'misplay' ? 1 : 0)
        && summary.byRound.length === (result.verdict === 'skipped' ? 0 : 1),
        JSON.stringify(summary))
    check('冻结评测：有效世界不足门槛时不会判错手',
        result.worlds >= BENCH_MIN_WORLDS || result.verdict !== 'misplay',
        `worlds=${result.worlds} verdict=${result.verdict}`)
}

// v2 分层抽样：第 1 轮样本再多也不能挤掉后续轮次
const synthetic = [
    ...Array.from({ length: 20 }, (_, i) => ({ round: 1, step: i })),
    ...Array.from({ length: 4 }, (_, i) => ({ round: 2, step: i })),
    ...Array.from({ length: 2 }, (_, i) => ({ round: 3, step: i })),
]
const stratified = selectStratifiedBenchStates(synthetic, 6)
const roundCounts = (list: Array<{ round: number }>) => list.reduce<Record<number, number>>((acc, item) => {
    acc[item.round] = (acc[item.round] ?? 0) + 1
    return acc
}, {})
const stratifiedCounts = roundCounts(stratified)
check('v2 分层抽样：首轮不再独占配额，后续轮次均有覆盖',
    Object.keys(stratifiedCounts).length === 3 && (stratifiedCounts[1] ?? 0) <= 2,
    JSON.stringify(stratifiedCounts))
const wide = selectStratifiedBenchStates(
    Array.from({ length: 10 }, (_, i) => ({ round: i + 1, step: 0 })), 2)
check('v2 分层抽样：轮次多于配额时取首尾轮而非只取前两轮',
    wide.map((item) => item.round).join(',') === '1,10', wide.map((item) => item.round).join(','))

check('动作指纹：牌 / 技能 / 过牌各不相同',
    benchActIdentity(undefined) === 'pass'
    && benchActIdentity({ kind: 'card', cardId: 'c1', targetIndices: [1] }) === 'card:c1:1'
    && benchActIdentity({ kind: 'skill', skillId: 's1', targetIndices: [], cardIds: ['c2'] }) === 'skill:s1::c2',
    'benchActIdentity 口径变了')

takeRejectedActions()
finishChecks('冻结决策基准集')