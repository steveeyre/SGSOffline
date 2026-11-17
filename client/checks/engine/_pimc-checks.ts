import {
    BasicCardName, CardCategory, CardSuit, Faction, GamePhase, SeatRole, TrickCardName, TurnPhase,
} from 'sgs3v3-shared'
import { createGeneralInstance } from '../../src/engine/game-state'
import { getGeneralById } from '../../src/engine/generals'
import { AI_PLAYER_ID, createLocalMatch } from '../../src/engine/local-match'
import { macroBudget, macroOf, macroScore, macroSearchPlan, pickMacroReps } from '../../src/engine/ai-pimc'
import { aiAct, takePlayTrace } from '../../src/engine/local-ai'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { check, finishChecks } from '../harness'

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
    check('三线关键决策先粗筛再集中前两条', acted && search?.reps === 3
        && search.probe === 16 && search.focus === 2 && search.samples === 80
        && search.evaluated === 176, search)
}

finishChecks('检查')
