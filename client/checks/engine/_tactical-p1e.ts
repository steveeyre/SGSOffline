/**
 * P1e：窄口径触发规则的离线评估（只读 P1d 数据集，不改任何生产策略）。
 *
 * 用法（client 目录）：
 *   npm run probe:tactical:p1e -- --data=../docs/reports/tactical-p1d-dataset.json --out=../docs/reports/tactical-p1e-narrow-rules.json
 *
 * 背景：P1d 的全量线性重排被否决（误伤过多）。本批只检查少量可解释的窄规则：
 * 触发时把规则实选替换为指定候选，统计触发数、纠正错手、误伤已确认正确、跨局支持度。
 * 门槛（事先冻结）：纠正错手 >= 3、误伤 == 0、错手修复分布在 >= 3 个不同整局、
 * 且决定性样本整体准确率提升 >= +3pp，才允许进入下一离线步骤。不自动接入默认 AI。
 */
import { readFileSync, writeFileSync } from 'node:fs'
import type { DecisionRowP1d, CandidateRowP1d } from './_tactical-p1d'

function arg(name: string, fallback?: string): string | undefined {
    const hit = process.argv.find((entry) => entry.startsWith(`--${name}=`))
    if (hit) return hit.slice(name.length + 3)
    const at = process.argv.indexOf(`--${name}`)
    if (at >= 0 && process.argv[at + 1] && !process.argv[at + 1].startsWith('--')) return process.argv[at + 1]
    return fallback
}

interface DatasetP1e {
    decisions: DecisionRowP1d[]
    newGameKeys?: string[]
}

interface RuleSpec {
    id: string
    description: string
    applies: (decision: DecisionRowP1d, chosen: CandidateRowP1d, alt: CandidateRowP1d) => boolean
}

const isAoe = (key: string) => key === 'barbarians' || key === 'arrows'

const RULES: RuleSpec[] = [
    {
        id: 'barbarians_over_slash_by_gain',
        description: '规则实选为 slash，候选集中有 barbarians 且其 gain 严格高于实选 gain → 改选 barbarians（多个取 gain 最高）',
        applies: (_decision, chosen, alt) => chosen.key === 'slash' && alt.key === 'barbarians'
            && alt.gain !== null && chosen.gain !== null && alt.gain > chosen.gain,
    },
    {
        id: 'aoe_over_slash_by_gain',
        description: '规则实选为 slash，候选集中有 AOE（barbarians/arrows）且其 gain 严格高于实选 gain → 改选该 AOE',
        applies: (_decision, chosen, alt) => chosen.key === 'slash' && isAoe(alt.key)
            && alt.gain !== null && chosen.gain !== null && alt.gain > chosen.gain,
    },
    {
        id: 'aoe_over_slash_by_targets',
        description: '规则实选为 slash，候选集中有 AOE 且其公开受影响敌人数严格多于 slash → 改选该 AOE',
        applies: (_decision, chosen, alt) => chosen.key === 'slash' && isAoe(alt.key)
            && alt.action.a_enemy_targets > chosen.action.a_enemy_targets,
    },
    {
        id: 'equip_over_slash_by_gain',
        description: '规则实选为 slash，候选集中有装备牌且其 gain 严格高于实选 gain → 改选该装备',
        applies: (_decision, chosen, alt) => chosen.key === 'slash' && alt.key.startsWith('equip_')
            && alt.gain !== null && chosen.gain !== null && alt.gain > chosen.gain,
    },
    {
        id: 'nonkill_slash_to_pass',
        description: '负对照：规则实选为 slash 且公开血线估计不可击杀（kill_est=0），候选含 PASS → 改为 PASS',
        applies: (_decision, chosen, alt) => chosen.key === 'slash' && alt.key === 'PASS'
            && chosen.action.a_kill_est === 0,
    },
]

function pickAlt(decision: DecisionRowP1d, chosen: CandidateRowP1d, rule: RuleSpec): CandidateRowP1d | undefined {
    const matches = decision.candidates.filter((candidate) => !candidate.chosen && rule.applies(decision, chosen, candidate))
    if (matches.length === 0) return undefined
    return [...matches].sort((a, b) =>
        ((b.gain ?? -Infinity) - (a.gain ?? -Infinity))
        || ((b.final ?? b.score) - (a.final ?? a.score)))[0]
}

interface SliceStats {
    decisions: number
    decisive: number
    baselineCorrect: number
    baselineAccuracy: number
    triggers: { total: number; misplay: number; agree: number; inconclusive: number }
    fixes: number
    breaks: number
    net: number
    newCorrect: number
    newAccuracy: number
    deltaPp: number
    gamesWithTriggers: number
    gamesWithFixes: number
    triggerIds: string[]
}

interface RuleResult {
    id: string
    description: string
    triggers: { total: number; misplay: number; agree: number; inconclusive: number }
    decisive: {
        fixes: number
        breaks: number
        net: number
        newCorrect: number
        newAccuracy: number
        baselineAccuracy: number
        deltaPp: number
    }
    support: {
        gamesWithTriggers: number
        gamesWithFixes: number
        perGame: Record<string, { triggers: number; fixes: number; breaks: number }>
        minFixesAfterDroppingAnyOneGame: number
        maxSingleGameFixShare: number
    }
    triggerIds: string[]
    passedGate: boolean
    cohorts?: { new: SliceStats; prior: SliceStats }
}

const dataPath = arg('data', '../docs/reports/tactical-p1d-dataset.json')!
const outPath = arg('out', '../docs/reports/tactical-p1e-narrow-rules.json')!
const dataset = JSON.parse(readFileSync(dataPath, 'utf8')) as DatasetP1e
const decisive = dataset.decisions.filter((decision) => decision.label !== 'inconclusive')
const baselineCorrect = decisive.filter((decision) => {
    const chosenIndex = decision.candidates.findIndex((candidate) => candidate.chosen)
    const teacherIndex = decision.candidates.findIndex((candidate) => candidate.isTeacherBest)
    return chosenIndex === teacherIndex
}).length
const baselineAccuracy = baselineCorrect / Math.max(1, decisive.length)

function evaluateSlice(decisions: DecisionRowP1d[], rule: RuleSpec): SliceStats {
    const sliceDecisive = decisions.filter((decision) => decision.label !== 'inconclusive')
    const baseline = sliceDecisive.filter((decision) => {
        const chosenIndex = decision.candidates.findIndex((candidate) => candidate.chosen)
        const teacherIndex = decision.candidates.findIndex((candidate) => candidate.isTeacherBest)
        return chosenIndex === teacherIndex
    }).length
    const triggers = { total: 0, misplay: 0, agree: 0, inconclusive: 0 }
    const triggerIds: string[] = []
    const perGame = new Map<string, { fixes: number; breaks: number }>()
    let fixes = 0
    let breaks = 0
    for (const decision of decisions) {
        const chosen = decision.candidates.find((candidate) => candidate.chosen)
        if (!chosen) continue
        const alt = pickAlt(decision, chosen, rule)
        if (!alt) continue
        triggers.total += 1
        triggers[decision.label] += 1
        triggerIds.push(`${decision.id}:${chosen.key}->${alt.key}`)
        const game = perGame.get(decision.gameKey) ?? { fixes: 0, breaks: 0 }
        if (decision.label === 'misplay' && alt.key === decision.teacherBest) {
            fixes += 1
            game.fixes += 1
            perGame.set(decision.gameKey, game)
        } else if (decision.label === 'agree') {
            breaks += 1
            game.breaks += 1
            perGame.set(decision.gameKey, game)
        }
    }
    const newCorrect = baseline + fixes - breaks
    const newAccuracy = newCorrect / Math.max(1, sliceDecisive.length)
    const baselineAccuracySlice = baseline / Math.max(1, sliceDecisive.length)
    return {
        decisions: decisions.length,
        decisive: sliceDecisive.length,
        baselineCorrect: baseline,
        baselineAccuracy: baselineAccuracySlice,
        triggers,
        fixes,
        breaks,
        net: fixes - breaks,
        newCorrect,
        newAccuracy,
        deltaPp: (newAccuracy - baselineAccuracySlice) * 100,
        gamesWithTriggers: new Set(triggerIds.map((id) => id.split(':').slice(0, 2).join(':'))).size,
        gamesWithFixes: [...perGame.values()].filter((entry) => entry.fixes > 0).length,
        triggerIds,
    }
}

const results: RuleResult[] = []
for (const rule of RULES) {
    const triggers = { total: 0, misplay: 0, agree: 0, inconclusive: 0 }
    const perGame: Record<string, { triggers: number; fixes: number; breaks: number }> = {}
    const triggerIds: string[] = []
    const fixGames = new Map<string, number>()
    let fixes = 0
    let breaks = 0
    for (const decision of dataset.decisions) {
        const chosen = decision.candidates.find((candidate) => candidate.chosen)
        if (!chosen) continue
        const alt = pickAlt(decision, chosen, rule)
        if (!alt) continue
        triggers.total += 1
        triggers[decision.label] += 1
        triggerIds.push(`${decision.id}:${chosen.key}->${alt.key}`)
        const game = perGame[decision.gameKey] ?? { triggers: 0, fixes: 0, breaks: 0 }
        game.triggers += 1
        if (decision.label === 'misplay') {
            if (alt.key === decision.teacherBest) {
                fixes += 1
                game.fixes += 1
                fixGames.set(decision.gameKey, (fixGames.get(decision.gameKey) ?? 0) + 1)
            }
        } else if (decision.label === 'agree') {
            // 窄规则会把实选改走，而 agree 已由深推确认实选正确 → 视为误伤。
            breaks += 1
            game.breaks += 1
        }
        perGame[decision.gameKey] = game
    }
    const newCorrect = baselineCorrect + fixes - breaks
    const newAccuracy = newCorrect / Math.max(1, decisive.length)
    const deltaPp = (newAccuracy - baselineAccuracy) * 100
    const fixGameCounts = [...fixGames.values()]
    const minFixesAfterDropping = fixes === 0 ? 0 : fixes - Math.max(...fixGameCounts)
    const maxShare = fixes === 0 ? 0 : Math.max(...fixGameCounts) / fixes
    const passedGate = fixes >= 3 && breaks === 0 && fixGames.size >= 3 && deltaPp >= 3
    results.push({
        id: rule.id,
        description: rule.description,
        triggers,
        decisive: { fixes, breaks, net: fixes - breaks, newCorrect, newAccuracy, baselineAccuracy, deltaPp },
        support: {
            gamesWithTriggers: Object.keys(perGame).length,
            gamesWithFixes: fixGames.size,
            perGame,
            minFixesAfterDroppingAnyOneGame: minFixesAfterDropping,
            maxSingleGameFixShare: maxShare,
        },
        triggerIds,
        passedGate,
    })
}

const newGameSet = new Set(dataset.newGameKeys ?? [])
if (newGameSet.size > 0) {
    for (const result of results) {
        const rule = RULES.find((entry) => entry.id === result.id)!
        const newRows = dataset.decisions.filter((decision) => newGameSet.has(decision.gameKey))
        const priorRows = dataset.decisions.filter((decision) => !newGameSet.has(decision.gameKey))
        result.cohorts = { new: evaluateSlice(newRows, rule), prior: evaluateSlice(priorRows, rule) }
    }
}

const passing = results.filter((result) => result.passedGate).map((result) => result.id)
const best = [...results].sort((a, b) => b.decisive.net - a.decisive.net)[0]
const replicationFailed = newGameSet.size > 0 && best?.cohorts !== undefined
    && best.cohorts.new.fixes === 0 && best.cohorts.new.breaks === 0
const verdict = passing.length > 0
    ? 'CANDIDATE_FOR_NEXT_STEP'
    : (replicationFailed
        ? 'NOT_REPLICATED_IN_NEW_COHORT'
        : (best && best.decisive.fixes > 0 && best.decisive.breaks === 0 ? 'HOLD_INSUFFICIENT_SUPPORT' : 'REJECT_NO_NARROW_GAIN'))

const report = {
    schema: 1,
    phase: 'P1e',
    status: 'completed',
    method: {
        description: '对少量可解释窄规则做离线替换评估：只看规则实选被替换后的错手修复/误伤/跨局支持度；不训练模型，不改生产策略。',
        gate: {
            fixes: '>= 3',
            breaks: '== 0',
            gamesWithFixes: '>= 3 个不同整局',
            deltaPp: `>= +3pp（决定性样本 ${decisive.length} 条）`,
        },
        note: 'inconclusive 决策不计入准确率，但触发数单独记录；规则实选之外的候选只从轨迹前 3 候选 + 实选 + PASS 中取。',
    },
    dataset: {
        path: dataPath,
        decisions: dataset.decisions.length,
        decisive: decisive.length,
        baselineCorrect,
        baselineAccuracy,
        misplays: decisive.filter((decision) => decision.label === 'misplay').length,
        agrees: decisive.filter((decision) => decision.label === 'agree').length,
        hasCohorts: newGameSet.size > 0,
        newGames: newGameSet.size,
    },
    rules: results,
    bestRule: best?.id ?? null,
    replication: best?.cohorts ? {
        rule: best.id,
        note: '新增整局由 P1f 新种子独立产生，用于检验 P1e 规则的跨局复现；总体结果与旧样本结果同时列出。',
        newCohort: best.cohorts.new,
        priorCohort: best.cohorts.prior,
    } : null,
    passingRules: passing,
    verdict,
    boundary: [
        '深推标签是离线代理，不是人类专家或整局胜负。',
        '满足门槛也不自动接入默认 AI；本批只给出是否值得进入下一步离线验证的结论。',
        '触发样本极少，任何提升都可能是噪声；本批不修改任何生产出牌策略。',
    ],
}
if (outPath) writeFileSync(outPath, `${JSON.stringify(report, null, 1)}\n`)
console.log(JSON.stringify({
    dataset: report.dataset,
    rules: results.map((result) => ({
        id: result.id,
        triggers: result.triggers,
        decisive: result.decisive,
        gamesWithFixes: result.support.gamesWithFixes,
        minFixesAfterDroppingAnyOneGame: result.support.minFixesAfterDroppingAnyOneGame,
        passedGate: result.passedGate,
        triggerIds: result.triggerIds,
        newCohort: result.cohorts?.new ?? null,
    })),
    bestRule: report.bestRule,
    verdict: report.verdict,
}, null, 2))