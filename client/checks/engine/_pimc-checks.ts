import {
    BasicCardName, CardCategory, CardSuit, Faction, GamePhase, SeatRole, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { createGeneralInstance } from '../../src/engine/game-state'
import { getGeneralById } from '../../src/engine/generals'
import { AI_PLAYER_ID, createLocalMatch } from '../../src/engine/local-match'
import { DECISION_NODE_CAP, macroBudget, macroOf, macroScore, macroSearchPlan, pickMacroReps } from '../../src/engine/ai-pimc'
import { aiAct, takePlayTrace } from '../../src/engine/local-ai'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { check, finishChecks } from '../harness'
import {
    emptyFunnelStat, emptyPhaseStats, emptySkillStats, mergeSkillStats, noteDecision, noteFunnel, noteMacros,
    noteSkill, phaseOfDecision,
} from '../../src/engine/search-stats'

function card(id: string, name: any, suit: CardSuit, value: number, category = CardCategory.BASIC) {
    return { id, name, suit, value, category } as any
}

function build(seed: number) {
    const state = createLocalMatch(Faction.WARM, seed)
    state.phase = GamePhase.PLAYING
    state.turnPhase = TurnPhase.ACTION
    const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
    state.generals = [
        ...['zhangfei', 'sunquan', 'huatuo'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.COOL, roles[i])),
        ...['caocao', 'zhenji', 'machao'].map((id, i) =>
            createGeneralInstance(getGeneralById(id)!, 'human', Faction.WARM, roles[i])),
    ]
    state.activeGeneralIndex = 0
    state.activePlayerFaction = Faction.WARM
    state.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
    state.log = []
    state.deck = Array.from({ length: 30 }, (_, i) => card('pimc-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    state.generals[0].hand = [
        card('pimc-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('pimc-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        card('pimc-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('pimc-draw', TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK),
    ]
    return state
}

console.log('[阶段 B：宏动作与预算]')
{
    check('宏动作按计划归类', macroOf(['burst', 'value']) === 'burst'
        && macroOf(['control']) === 'control'
        && macroOf(['value']) === 'value'
        && macroOf([]) === 'value')
}
{
    const reps = pickMacroReps([
        { item: 'slash', key: 'slash', final: 70, plans: ['burst', 'value'] },
        { item: 'duel', key: 'duel', final: 60, plans: ['burst'] },
        { item: 'peach', key: 'peach', final: 55, plans: ['defense'] },
        { item: 'qixi', key: 'qixi', final: 50, plans: ['control'] },
        { item: 'draw', key: 'draw', final: 40, plans: ['value'] },
    ], 45, 3)
    check('每条宏线只留最优候选', reps.length === 3
        && reps[0].entry.key === 'slash'
        && reps[1].entry.key === 'peach'
        && reps[2].entry.key === 'qixi', reps.map((r) => `${r.macro}:${r.entry.key}`))
}
{
    const reps = pickMacroReps([
        { item: 'a', key: 'a', final: 30, plans: ['burst'] },
        { item: 'b', key: 'b', final: 60, plans: ['defense'] },
    ], 45, 3)
    check('低于门槛的候选不进入搜索', reps.length === 1 && reps[0].entry.key === 'b',
        reps.map((r) => r.entry.key))
}
{
    const reps = pickMacroReps([
        { item: 'slash', key: 'slash', final: 70, plans: ['burst'] },
        { item: 'duel', key: 'duel', final: 60, plans: ['burst'] },
        { item: 'peach', key: 'peach', final: 55, plans: ['defense'] },
        { item: 'qixi', key: 'qixi', final: 50, plans: ['control'] },
    ], 45, 4, { perMacro: 2, spread: 12 })
    check('同一条宏线保留多个目标', reps.length === 4
        && reps[0].macro === 'burst' && reps[0].entry.key === 'slash'
        && reps[1].macro === 'burst' && reps[1].entry.key === 'duel',
        reps.map((r) => `${r.macro}:${r.entry.key}`))
}
{
    const reps = pickMacroReps([
        { item: 'slash', key: 'slash', final: 70, plans: ['burst'] },
        { item: 'duel', key: 'duel', final: 50, plans: ['burst'] },
    ], 45, 4, { perMacro: 2, spread: 12 })
    check('同线次选落后过多时不进搜索', reps.length === 1 && reps[0].entry.key === 'slash',
        reps.map((r) => r.entry.key))
}
{
    const low = macroBudget(2)
    const high = macroBudget(4)
    const critical = macroBudget(2, 'critical')
    const deep = macroBudget(2, 'deep')
    check('预算确定性：候选少时加深、候选多时摊薄',
        low.plies === 20 && low.samples === 12 && high.plies === 14 && high.samples === 10,
        { low, high })
    check('关键决策预算高于常规、深档再高于关键',
        critical.plies > low.plies && critical.samples > low.samples
        && deep.plies > critical.plies && deep.samples > critical.samples,
        { low, critical, deep })
    check('预算可复现', JSON.stringify(macroBudget(3)) === JSON.stringify(macroBudget(3)),
        macroBudget(3))
}
{
    const twoLine = macroSearchPlan(2, 'critical')
    const threeLine = macroSearchPlan(3, 'critical')
    const normalThree = macroSearchPlan(3, 'normal')
    const deepThree = macroSearchPlan(3, 'deep')
    check('两条线不分段，直接跑满预算',
        twoLine.probeSamples === twoLine.samples && twoLine.focus === 0, twoLine)
    check('常规预算不粗筛，避免少量世界误杀第三条线',
        normalThree.probeSamples === normalThree.samples && normalThree.focus === 0, normalThree)
    check('关键三线先粗筛再集中前两条',
        threeLine.probeSamples === 16 && threeLine.focus === 2
        && threeLine.samples === 80, threeLine)
    check('深档三线同样分段', deepThree.probeSamples === 16 && deepThree.focus === 2,
        deepThree)
    const unfocused = macroSearchPlan(3, 'critical', false)
    check('关闭 macro_focus 后三线跑满预算',
        unfocused.probeSamples === unfocused.samples && unfocused.focus === 0, unfocused)
}
{
    check('推演只微调先验分', macroScore(50, 500) === 70
        && macroScore(50, -500) === 30
        && macroScore(50, null) === 50,
        [macroScore(50, 500), macroScore(50, -500), macroScore(50, null)])
}

console.log('[阶段 B：同一状态与种子可复现]')
{
    const run = () => {
        loadPatchBank({ cool: { id: 'pimc-check', rules: [], experiments: { macro_pimc: true } } })
        const state = build(701)
        const started = Date.now()
        const acted = aiAct(state, AI_PLAYER_ID)
        const elapsed = Date.now() - started
        const trace = takePlayTrace()
        loadPatchBank(null)
        return { acted, key: trace?.candidates.find((c) => c.chosen)?.key ?? null, elapsed }
    }
    const first = run()
    const second = run()
    check('宏动作 PIMC 决策可执行', first.acted && !!first.key, first)
    check('同状态同种子得到同一动作', first.key === second.key, { first: first.key, second: second.key })
    console.log(`       单步耗时 ${first.elapsed}ms / ${second.elapsed}ms（仅观测，不设墙钟断言）`)
}

console.log('[阶段 B：三线分段采样]')
{
    loadPatchBank({ cool: { id: 'pimc-three', rules: [], experiments: { macro_pimc: true } } })
    const state = build(703)
    state.generals[1].hp = 2
    state.generals[0].hand = [
        card('p3-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('p3-dismantle', TrickCardName.DISMANTLE, CardSuit.CLUB, 3, CardCategory.TRICK),
        card('p3-draw', TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK),
        card('p3-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    state.generals[3].hand = [card('p3-dodge-a', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    state.generals[4].hand = [card('p3-dodge-b', BasicCardName.DODGE, CardSuit.DIAMOND, 4)]
    const acted = aiAct(state, AI_PLAYER_ID)
    const trace = takePlayTrace()
    loadPatchBank(null)
    const search = trace?.search ?? null
    // 采样数按总步数预算反推（3 条线 × 28 plies → 3840/84 = 45），不再是固定的 80
    check('三线关键决策先粗筛再集中前两条', acted && search?.reps === 3
        && search.probe === 16 && search.focus === 2
        && search.samples === 45 && search.evaluated === 106
        && search.samples * search.reps * search.plies <= DECISION_NODE_CAP.complex, search)
}

console.log('[top-k 代表选择与漏斗计数]')
{
    const entries = [
        { item: 'a', key: 'a', final: 50, plans: ['burst'] },
        { item: 'b', key: 'b', final: 45, plans: ['burst'] },
        { item: 'g', key: 'g', final: 30, plans: ['burst'] },
        { item: 'd', key: 'd', final: 48, plans: ['defense'] },
        { item: 'e', key: 'e', final: 40, plans: ['control'] },
        { item: 'f', key: 'f', final: 10, plans: ['value'] },
    ]
    const funnel = emptyFunnelStat()
    const reps = pickMacroReps(entries, 25, 3, { perMacro: 3, spread: 12 }, funnel)
    check('top-k：低于门槛的候选不计入', funnel.candidates === 5, funnel.candidates)
    check('top-k：同线次选在容差内保留，超出容差的丢弃并计数',
        funnel.spreadDropped === 1 && funnel.gapSum === 5 && funnel.gapCount === 1, funnel)
    check('top-k：总条数受 limit 限制并计数',
        reps.length === 3 && funnel.limitDropped === 1, { keys: reps.map((r) => r.entry.key), funnel })
    check('top-k：代表按先验降序排列', reps.map((r) => r.entry.key).join() === 'a,d,b', reps.map((r) => r.entry.key))

    const quota = emptyFunnelStat()
    pickMacroReps(entries, 25, 3, { perMacro: 1 }, quota)
    check('top-k：同线配额被丢弃并计数', quota.perMacroDropped === 2, quota.perMacroDropped)
}

console.log('[搜索统计 schema]')
{
    const phases = emptyPhaseStats()
    // 携带新字段的完整搜索对象：聚合只读老字段，新增字段不能改变分桶结果
    const fullSearch = {
        reps: 3, margin: 12, evaluated: 36, elapsedMs: 400, swapped: true,
        algorithm: 'ismcts' as const,
        expectimax: { branches: 2, model: 'average', nodes: 240 },
        ismcts: { iterations: 48, simulated: 48, nodes: 20, maxDepth: 2 },
    }
    noteDecision(phases, 'play', fullSearch)
    noteDecision(phases, 'discard', null)
    noteDecision(phases, 'negate', null)
    check('统计按阶段分桶：搜索只计入有搜索的阶段',
        phases.play.searches === 1 && phases.discard.decisions === 1 && phases.discard.searches === 0
        && phases.negate.decisions === 1)
    check('改写率、代表数与分差按预期累加',
        phases.play.swaps === 1 && phases.play.reps === 3 && phases.play.marginSum === 12)
    check('新增搜索字段不改变聚合口径',
        phases.play.evaluated === 36 && phases.play.elapsedMs === 400)

    const macros: Record<string, { reps: number; chosen: number; priorSum: number; medianCount: number; medianSum: number }> = {}
    noteMacros(macros, {
        reps: 2, margin: 8, evaluated: 10, elapsedMs: 5, swapped: true,
        details: [
            { macro: 'burst', prior: 40, median: 120, chosen: true },
            { macro: 'defense', prior: 30, median: null, chosen: false },
        ],
    })
    check('宏线统计：推演缺失的线不计中位数',
        macros.burst.reps === 1 && macros.burst.chosen === 1 && macros.burst.medianSum === 120
        && macros.defense.reps === 1 && macros.defense.medianCount === 0)

    const funnelStat = emptyFunnelStat()
    noteFunnel(funnelStat, {
        reps: 2, margin: 8, evaluated: 10, elapsedMs: 5, swapped: false,
        funnel: { candidates: 6, buckets: 3, perMacroDropped: 1, spreadDropped: 2, limitDropped: 1, gapSum: 5, gapCount: 1 },
    })
    check('漏斗计数整体累加',
        funnelStat.candidates === 6 && funnelStat.spreadDropped === 2 && funnelStat.gapSum === 5)

    check('阶段判定：弃牌优先于窗口，窗口优先于回合阶段',
        phaseOfDecision({ discard: {} }) === 'discard'
        && phaseOfDecision({ window: 'negate', turnPhase: 'action' }) === 'negate'
        && phaseOfDecision({ window: 'respond' }) === 'respond'
        && phaseOfDecision({ turnPhase: 'action' }) === 'play'
        && phaseOfDecision({ turnPhase: 'draw' }) === 'draw')
}

console.log('[技能发动统计]')
{
    const skills = emptySkillStats()
    noteSkill(skills, 'draw', 'skill_tuxi_choose')
    noteSkill(skills, 'draw', 'skill_tuxi_choose')
    noteSkill(skills, 'prepare', 'skill_guanxing_arrange')
    check('技能按阶段与 id 计数',
        skills.draw.skill_tuxi_choose === 2 && skills.prepare.skill_guanxing_arrange === 1, skills)
    check('未发动的阶段保持空桶', Object.keys(skills.judge).length === 0)

    const merged = emptySkillStats()
    mergeSkillStats(merged, skills)
    mergeSkillStats(merged, skills)
    check('技能统计可按批次合并',
        merged.draw.skill_tuxi_choose === 4 && merged.prepare.skill_guanxing_arrange === 2, merged)
    mergeSkillStats(merged, undefined)
    check('空来源不影响合并结果', merged.draw.skill_tuxi_choose === 4)

    // 技能按"回合阶段"归桶，不受响应窗口影响：摸牌阶段的突袭仍算摸牌
    check('技能阶段不受响应窗口改写',
        phaseOfDecision({ turnPhase: 'draw' }) === 'draw'
        && phaseOfDecision({ window: 'respond', turnPhase: 'draw' }) === 'respond')
}

finishChecks('检查')
