import {
    BasicCardName, CardSuit, Faction, GamePhase,
} from 'sgsoffline-shared'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { VALUE_FEATURES, VALUE_WEIGHTS, valueFeatures, valueOf } from '../../src/engine/ai-value'
import { aiAct, takePlayTrace } from '../../src/engine/local-ai'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { buildBench as build, card, check, finishChecks } from '../harness'
import { metricsOf, parseTurnTraceText } from './turn-trace-samples'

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
{
    const state = build(904)
    neutralize(state)
    state.generals[0].hp = 1
    const foeLow = valueFeatures(state, Faction.WARM)[9]
    check('残血人数差：敌方残血越多对我方越有利（越大越好）', foeLow > 0, foeLow)
    state.generals[3].hp = 1
    const evenLow = valueFeatures(state, Faction.WARM)[9]
    check('残血人数差：双方同样残血时回到 0', evenLow === 0, evenLow)
}
{
    // 全员阵亡瞬间（终局判定前）曾出现 ourHp=0 → hand_per_hp_gap 0/0 = NaN；
    // valueLogit / leaf_value_model 会整条变成 NaN，校准也被迫整行丢弃。
    const state = build(905)
    neutralize(state)
    for (const g of state.generals) if (g.faction === Faction.WARM) g.alive = false
    const feats = valueFeatures(state, Faction.WARM)
    check('己方全员阵亡时特征仍全部有限（hand_per_hp_gap 不再 NaN）',
        feats.every((v) => Number.isFinite(v)), feats)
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

{
    // 回合级价值样本：同 turnSerial 的多步压成一条，特征取均值；旧轨迹缺该列时按
    // 连续同 (round, activeIndex, faction) 归组。标签仍取终局 winner，不改变任何决策。
    const lines = [
        { step: 1, round: 1, faction: 'warm', activeIndex: 0, turnSerial: 5, prior: [1, 0, 2], actionPrior: [0, 0] },
        { step: 2, round: 1, faction: 'warm', activeIndex: 0, turnSerial: 5, prior: [3, 0, 4], actionPrior: [2, 0] },
        { step: 3, round: 1, faction: 'cool', activeIndex: 3, turnSerial: 6, prior: [0, 1, 6] },
        { kind: 'result', seed: 77, winner: 'warm', ok: true },
    ].map((line) => JSON.stringify(line)).join('\n')
    const parsed = parseTurnTraceText(lines, 0, 'synthetic')
    check('回合样本：同 turnSerial 压成一条，特征取均值、标签取终局 winner',
        parsed.turns.length === 2 && parsed.rows.length === 3
        && parsed.turns[0].x[0] === 2 && parsed.turns[0].x[2] === 3
        && parsed.turns[0].y === 1 && parsed.turns[1].y === 0
        && parsed.rows[0].turnIndex === 0 && parsed.rows[1].turnIndex === 0 && parsed.rows[2].turnIndex === 1,
        JSON.stringify(parsed.turns))
    const legacy = [
        { step: 1, round: 2, faction: 'warm', activeIndex: 1, prior: [1, 1] },
        { step: 2, round: 2, faction: 'warm', activeIndex: 1, prior: [3, 3] },
        { step: 3, round: 2, faction: 'cool', activeIndex: 4, prior: [0, 0] },
        { kind: 'result', seed: 78, winner: 'cool', ok: true },
    ].map((line) => JSON.stringify(line)).join('\n')
    const legacyParsed = parseTurnTraceText(legacy, 0, 'legacy')
    check('回合样本：旧轨迹没有 turnSerial 时按连续同 (round, activeIndex, faction) 归组',
        legacyParsed.turns.length === 2 && legacyParsed.turns[0].rows === 2
        && legacyParsed.turns[0].y === 0 && legacyParsed.turns[1].y === 1,
        JSON.stringify(legacyParsed.turns))
    // 整回合结果特征：只比较本回合首帧与下一回合首帧，并扣除下一行动者的摸牌 2 张
    const snapLine = (step: number, turnSerial: number, faction: string, activeIndex: number, snapshot: unknown) =>
        JSON.stringify({ step, round: 1, faction, activeIndex, turnSerial, prior: [1, 0, 0], snapshot })
    const outcomeText = [
        snapLine(1, 5, 'warm', 0, { activeIndex: 0, generals: [
            { index: 0, faction: 'warm', hp: 4, maxHp: 4, hand: ['a', 'b'], equip: [] },
            { index: 3, faction: 'cool', hp: 4, maxHp: 4, hand: ['c', 'd'], equip: [] },
        ] }),
        snapLine(2, 6, 'cool', 3, { activeIndex: 3, generals: [
            { index: 0, faction: 'warm', hp: 2, maxHp: 4, hand: ['a'], equip: [] },
            { index: 3, faction: 'cool', hp: 4, maxHp: 4, hand: ['c', 'd', 'e', 'f'], equip: [] },
        ] }),
        JSON.stringify({ kind: 'result', seed: 79, winner: 'cool', ok: true }),
    ].join('\n')
    const outcomeParsed = parseTurnTraceText(outcomeText, 0, 'outcome')
    const tx = outcomeParsed.turns[0]?.turnOutcomeX
    check('回合结果特征：取首帧到下一回合首帧的盘面差，并扣除下一行动者摸牌',
        !!tx && tx.length === 8 && Math.abs(tx[0] - (-0.5)) < 1e-9 && tx[1] === 0
        && Math.abs(tx[2] - (-0.25)) < 1e-9 && tx[3] === 0,
        JSON.stringify(tx))
    const metrics = metricsOf([0.9, 0.1], [1, 0])
    check('回合样本：预测指标（log-loss / 准确率 / Brier / ECE）口径正确',
        Math.abs(metrics.logLoss - (-Math.log(0.9))) < 1e-9 && metrics.accuracy === 1
        && Math.abs(metrics.brier - 0.01) < 1e-9 && Math.abs(metrics.ece - 0.1) < 1e-9,
        metrics)
}

{
    // 轨迹 prior 的视角：必须取真正行动的那一方。人类坐冷色时旧实现先按 WARM 拍一张、
    // 只在 AI 分支改拍 COOL，结果冷色每一步 prior 都是暖色视角（系统性反向标签）。
    let snap: { warm: number[]; cool: number[] } | null = null
    let checked = 0
    let coolChecked = 0
    let mismatches = 0
    runSelfPlayGame(5123, Faction.COOL, {
        maxSteps: 80,
        onSnapshot: (state) => {
            if (state.phase !== GamePhase.PLAYING) return
            snap = {
                warm: valueFeatures(state, Faction.WARM),
                cool: valueFeatures(state, Faction.COOL),
            }
        },
        onDecision: (decision) => {
            if (!decision.prior || !decision.faction || !snap) return
            const expected = decision.faction === Faction.COOL ? snap.cool : snap.warm
            if (decision.prior.length !== expected.length) return
            checked++
            if (decision.faction === Faction.COOL) coolChecked++
            if (decision.prior.some((value, index) => Math.abs(value - expected[index]) > 1e-9)) mismatches++
        },
    })
    check('自对弈 prior 视角取行动方（人类坐冷色也不反向）',
        checked > 0 && coolChecked > 0 && mismatches === 0,
        `checked=${checked} cool=${coolChecked} mismatches=${mismatches}`)
}

finishChecks('检查')
