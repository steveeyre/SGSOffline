import {
    BasicCardName, CardCategory, CardSuit, Faction, GamePhase, SeatRole, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { createGeneralInstance } from '../../src/engine/game-state'
import { getGeneralById } from '../../src/engine/generals'
import { AI_PLAYER_ID, createLocalMatch } from '../../src/engine/local-match'
import { VALUE_FEATURES, VALUE_WEIGHTS, valueFeatures, valueOf } from '../../src/engine/ai-value'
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
    state.deck = Array.from({ length: 30 }, (_, i) => card('val-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    state.generals[0].hand = [
        card('val-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('val-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        card('val-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('val-draw', TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK),
    ]
    return state
}

function neutralize(state: ReturnType<typeof build>): void {
    for (const g of state.generals) {
        g.hp = 4
        g.hand = []
        g.equip = {}
        g.judgeZone = []
        g.alive = true
    }
}

console.log('[阶段 C：价值先验特征]')
check('权重与特征一一对应', VALUE_WEIGHTS.length === VALUE_FEATURES.length
    && VALUE_WEIGHTS.every((w) => Number.isFinite(w)), VALUE_WEIGHTS)
{
    const state = build(901)
    neutralize(state)
    state.activePlayerFaction = Faction.WARM
    const warm = valueFeatures(state, Faction.WARM)
    check('对称局面差分特征为零', warm.slice(1, 7).every((f) => f === 0), warm)
    check('行动方特征带符号', warm[7] === 0.5
        && valueFeatures(state, Faction.COOL)[7] === -0.5, warm[7])
}
{
    const state = build(902)
    neutralize(state)
    const base = valueOf(state, Faction.WARM)
    state.generals[4].hp += 2
    check('己方多血时胜率更高', valueOf(state, Faction.WARM) > base,
        { base, next: valueOf(state, Faction.WARM) })
    const again = valueOf(state, Faction.WARM)
    check('同一局面取值可复现', again === valueOf(state, Faction.WARM), again)
}
{
    const state = build(903)
    neutralize(state)
    state.generals[4].hand = Array.from({ length: 30 }, (_, i) =>
        card('val-fat' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    const feats = valueFeatures(state, Faction.WARM)
    check('手牌差被截断到 [-1, 1]', feats[4] === 1, feats[4])
}

console.log('[阶段 C：出牌排序集成]')
{
    const run = (experiments: Record<string, boolean> | null) => {
        loadPatchBank(experiments
            ? { cool: { id: 'value-check', rules: [], experiments: experiments as any } }
            : null)
        const state = build(701)
        const started = Date.now()
        const acted = aiAct(state, AI_PLAYER_ID)
        const elapsed = Date.now() - started
        const trace = takePlayTrace()
        loadPatchBank(null)
        return { acted, key: trace?.candidates.find((c) => c.chosen)?.key ?? null, elapsed }
    }
    const baseline = run(null)
    const first = run({ value_prior: true })
    const second = run({ value_prior: true })
    check('价值先验决策可执行', first.acted && !!first.key, first)
    check('关闭开关时与基线一致', !baseline.acted || baseline.key === run(null).key, baseline)
    check('同状态同种子得到同一动作', first.key === second.key,
        { first: first.key, second: second.key })
    const enabled = run({ value_prior: false })
    check('显式关闭不影响决策', enabled.key === baseline.key,
        { baseline: baseline.key, enabled: enabled.key })
    console.log(`       单步耗时 ${first.elapsed}ms / ${second.elapsed}ms（仅观测，不设墙钟断言）`)
}

finishChecks('检查')
