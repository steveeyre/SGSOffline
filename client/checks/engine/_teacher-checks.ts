/**
 * 教师视角（特权信息）与学生侧约束的检查。
 *
 *  1. `teacher_vision` 打开后确定化直接返回：牌堆顺序与敌方暗牌保持真实，且不记确定化账目；
 *     关闭时仍按原路径重发（行为不变）。
 *  2. 教师视角下「拆/顺」仍然盲选：`knownHand` 只含公开亮出过的牌，暗牌不因开关而可见。
 *  3. 老师决策/标签抽取：分差不足视为平局、不产标签。
 *  4. 学生侧特征（`valueFeatures`）只读公开信息：把暗区（牌堆 + 敌方暗牌）里的牌重新分配、
 *     翻转牌堆顺序、改牌 id，特征逐维不变。旧实现数 `state.deck` 牌面算牌堆密度，这一条会红。
 */
import {
    BasicCardName, CardCategory, CardSuit, Faction, TrickCardName, type GameState,
} from 'sgsoffline-shared'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { determinizeUnknown, takeBeliefAudit } from '../../src/engine/ai-determinize'
import { knownHand } from '../../src/engine/ai-memory'
import { valueFeatures } from '../../src/engine/ai-value'
import {
    summarizeTeacherDecisions, teacherDecisionOf, teacherTarget, TEACHER_MIN_MARGIN, type TeacherTraceLike,
} from '../../src/engine/ai-teacher'
import { sampleWorld } from '../../src/engine/ai-sim'
import { macroBlendScores, medianStandardError } from '../../src/engine/ai-pimc'
// 仅初始化 ai-sim 的注入依赖（local-ai 顶层调用 initAiMcts），供 sampleWorld 使用
import { respondSignificanceNeed, decideNegateByThreshold, decideNegateByValue } from '../../src/engine/local-ai'
import { buildBench as build, card, check, finishChecks } from '../harness'
import { logLoss } from './value-fit'
import { parseTeacherTrace, splitTeacherGames } from './teacher-value-samples'

const visionPatch = (on: boolean) => (on
    ? { id: 'teacher-vision', rules: [], experiments: { teacher_vision: true } }
    : null)

console.log('[teacher_vision：确定化开关]')
{
    const prepare = () => {
        const state = build(810, 'tv')
        state.deck = [
            card('tv-d0', BasicCardName.ATTACK, CardSuit.SPADE, 5),
            card('tv-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
            card('tv-d2', BasicCardName.PEACH, CardSuit.HEART, 3),
            card('tv-d3', BasicCardName.WINE, CardSuit.SPADE, 9),
            card('tv-d4', TrickCardName.DISMANTLE, CardSuit.CLUB, 3, CardCategory.TRICK),
            card('tv-d5', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK),
        ]
        state.generals[0].hand = [
            card('tv-c0', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
            card('tv-c1', BasicCardName.PEACH, CardSuit.HEART, 4),
        ]
        state.generals[1].hand = [
            card('tv-c2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
            card('tv-c3', BasicCardName.DODGE, CardSuit.DIAMOND, 10),
        ]
        return state
    }
    const snapshot = (state: GameState) => JSON.stringify({
        deck: state.deck.map((c) => c.id),
        hands: state.generals.map((g) => g.hand.map((c) => c.id)),
    })

    loadPatchBank({ cool: visionPatch(true) })
    const teacherState = prepare()
    const before = snapshot(teacherState)
    takeBeliefAudit()
    determinizeUnknown(teacherState, AI_PLAYER_ID, teacherState.generals.map(() => new Set<string>()), 12345, true)
    const audit = takeBeliefAudit()
    check('teacher_vision 打开时不做确定化：牌堆顺序与敌方暗牌原样保留',
        snapshot(teacherState) === before, { before, after: snapshot(teacherState) })
    check('teacher_vision 打开时不记确定化账目', audit.calls === 0, audit)
    loadPatchBank(null)

    const studentState = prepare()
    takeBeliefAudit()
    determinizeUnknown(studentState, AI_PLAYER_ID, studentState.generals.map(() => new Set<string>()), 12345, true)
    const studentAudit = takeBeliefAudit()
    check('teacher_vision 关闭时仍走原确定化（行为不变）',
        studentAudit.calls === 1 && snapshot(studentState) !== before, { studentAudit })
}

console.log('[教师视角：拆 / 顺 仍盲选]')
{
    loadPatchBank({ cool: visionPatch(true) })
    const state = build(811, 'blind')
    state.generals[0].hand = [
        card('blind-a', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        card('blind-b', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('blind-c', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    const known = knownHand(state, 0)
    loadPatchBank(null)
    check('teacher_vision 不把敌方暗牌写进公开明牌（knownHand 仍为空）', known.length === 0,
        known.map((c) => c.id))
}

console.log('[老师决策与标签抽取]')
{
    const trace: TeacherTraceLike = {
        seed: 9001,
        step: 12,
        round: 3,
        faction: 'warm',
        prior: [1, 0.2, 0.1],
        play: {
            search: {
                chosenKey: 'slash',
                details: [
                    { macro: 'burst', key: 'slash', prior: 70, median: 120, score: 83, samples: 12, chosen: true },
                    { macro: 'defense', key: 'peach', prior: 50, median: null, score: 50, samples: 0, chosen: false },
                ],
            },
        },
    }
    const decision = teacherDecisionOf(trace)
    check('teacherDecisionOf 抽出候选 Q、第一名与分差',
        !!decision && decision.teacherKey === 'slash' && decision.margin === 33
        && decision.chosenKey === 'slash' && decision.prior.length === 3
        && decision.candidates.length === 2
        && decision.candidates[0].median === 120 && decision.candidates[1].median === null,
        decision)
    check('分差达到门槛才产出标签',
        !!decision && JSON.stringify(teacherTarget(decision)) === JSON.stringify({ key: 'slash', margin: 33 }),
        decision && teacherTarget(decision))

    const tie: TeacherTraceLike = {
        ...trace,
        play: {
            search: {
                chosenKey: 'slash',
                details: [
                    { macro: 'burst', key: 'slash', prior: 70, median: 80, score: 80, samples: 12, chosen: true },
                    { macro: 'defense', key: 'peach', prior: 78, median: null, score: 78, samples: 0, chosen: false },
                ],
            },
        },
    }
    const tied = teacherDecisionOf(tie)
    check('分差不足门槛视为平局：不产标签，但仍保留候选 Q',
        !!tied && tied.margin === 2 && teacherTarget(tied) === null && tied.candidates.length === 2, tied)
    check('缺少 prior 或不足两个候选时不抽样本',
        teacherDecisionOf({ ...trace, prior: [] }) === null
        && teacherDecisionOf({
            ...trace,
            play: { search: { chosenKey: 'slash', details: [{ macro: 'burst', key: 'slash', prior: 70, median: 120, score: 83, samples: 12, chosen: true }] } },
        }) === null)

    const summary = summarizeTeacherDecisions(
        decision && tied ? [decision, tied] : [], TEACHER_MIN_MARGIN)
    check('汇总口径：可比较 2、可产标签 1、平均分差 17.5',
        summary.comparable === 2 && summary.labeled === 1 && summary.meanMargin === 17.5, summary)
}

console.log('[学生侧特征只读公开信息]')
{
    const prepare = () => {
        const state = build(820, 'guard')
        state.deck = [
            card('g-d0', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('g-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
            card('g-d2', BasicCardName.PEACH, CardSuit.HEART, 4),
            card('g-d3', BasicCardName.WINE, CardSuit.SPADE, 9),
            card('g-d4', TrickCardName.DISMANTLE, CardSuit.CLUB, 3, CardCategory.TRICK),
            card('g-d5', BasicCardName.ATTACK, CardSuit.CLUB, 8),
            card('g-d6', BasicCardName.DODGE, CardSuit.HEART, 11),
            card('g-d7', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK),
        ]
        state.generals[0].hand = [
            card('g-c0', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
            card('g-c1', BasicCardName.PEACH, CardSuit.HEART, 5),
        ]
        state.generals[1].hand = [
            card('g-c2', BasicCardName.ATTACK, CardSuit.SPADE, 9),
            card('g-c3', BasicCardName.DODGE, CardSuit.DIAMOND, 10),
            card('g-c4', BasicCardName.WINE, CardSuit.SPADE, 3),
        ]
        state.generals[2].hand = [card('g-c5', BasicCardName.DODGE, CardSuit.HEART, 2)]
        state.generals[3].hand = [
            card('g-w0', BasicCardName.DODGE, CardSuit.HEART, 12),
            card('g-w1', BasicCardName.PEACH, CardSuit.HEART, 8),
        ]
        state.generals[4].hand = [
            card('g-w2', BasicCardName.ATTACK, CardSuit.CLUB, 6),
            card('g-w3', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
        ]
        state.generals[5].hand = [card('g-w4', BasicCardName.PEACH, CardSuit.HEART, 6)]
        return state
    }

    /** 把「暗区」（牌堆 + 敌方暗牌）里的牌按一个确定的错位重新分配，同时改 id 让 poolView 缓存重建 */
    const rewireHidden = (source: GameState, ownFaction: Faction, tag: string): GameState => {
        const clone = structuredClone(source) as GameState
        const hiddenHands = clone.generals.filter((g) => g.faction !== ownFaction && g.hand.length > 0)
        const pool = [...clone.deck.map((c) => ({ ...c }))]
        for (const g of hiddenHands) pool.push(...g.hand.map((c) => ({ ...c })))
        // 错位：牌堆取「原牌堆张数」的那一段，但整体按 7 步取模重排，牌堆构成与手牌构成都会变
        const n = pool.length
        const permuted = Array.from({ length: n }, (_, i) => ({ ...pool[(i * 7 + 3) % n], id: `${tag}:${pool[(i * 7 + 3) % n].id}` }))
        const deckSize = clone.deck.length
        clone.deck = permuted.slice(0, deckSize)
        let at = deckSize
        for (const g of hiddenHands) {
            g.hand = permuted.slice(at, at + g.hand.length)
            at += g.hand.length
        }
        return clone
    }

    for (const [label, own, foe] of [
        ['暖方视角（暗区 = 牌堆 + 冷方暗牌）', Faction.WARM, Faction.COOL],
        ['冷方视角（暗区 = 牌堆 + 暖方暗牌）', Faction.COOL, Faction.WARM],
    ] as const) {
        const state = prepare()
        const before = valueFeatures(state, own)
        const rewired = rewireHidden(state, own, `rw-${foe}`)
        const after = valueFeatures(rewired, own)
        const holes: number[] = []
        for (let i = 0; i < Math.max(before.length, after.length); i++) {
            if (Math.abs((before[i] ?? 0) - (after[i] ?? 0)) > 1e-12) holes.push(i)
        }
        check(`学生特征不吃暗牌与牌堆顺序：${label}`, holes.length === 0, holes)
    }
}

console.log('[教师视角：搜索采样世界不做确定化]')
{
    const makeState = () => {
        const state = build(821, 'tv-world')
        state.generals[0].hand = [
            card('tv-world-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('tv-world-dismantle', TrickCardName.DISMANTLE, CardSuit.CLUB, 3, CardCategory.TRICK),
            card('tv-world-draw', TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK),
            card('tv-world-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        ]
        state.generals[1].hand = [
            card('tv-world-c1', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
            card('tv-world-c2', BasicCardName.PEACH, CardSuit.HEART, 5),
        ]
        state.generals[3].hand = [card('tv-world-dodge-a', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
        state.generals[4].hand = [card('tv-world-dodge-b', BasicCardName.DODGE, CardSuit.DIAMOND, 4)]
        state.deck = [
            card('tv-world-d0', BasicCardName.ATTACK, CardSuit.SPADE, 6),
            card('tv-world-d1', BasicCardName.DODGE, CardSuit.HEART, 3),
            card('tv-world-d2', BasicCardName.PEACH, CardSuit.HEART, 4),
            card('tv-world-d3', BasicCardName.WINE, CardSuit.SPADE, 9),
        ]
        return state
    }
    const snapshot = (state: GameState) => JSON.stringify({
        deck: state.deck.map((c) => c.id),
        hands: state.generals.map((g) => g.hand.map((c) => c.id)),
    })
    const sample = (teacherOn: boolean) => {
        loadPatchBank({ cool: visionPatch(teacherOn) })
        const state = makeState()
        const ids = state.generals.map(() => new Set<string>())
        const world = sampleWorld(state, AI_PLAYER_ID, ids, 12345, true)
        loadPatchBank(null)
        return { state, world }
    }
    const teacher = sample(true)
    const student = sample(false)
    check('teacher_vision 打开时搜索采样世界 = 真实世界（牌堆与敌方暗牌原样）',
        !!teacher.world && snapshot(teacher.world) === snapshot(teacher.state),
        { want: snapshot(teacher.state), got: teacher.world ? snapshot(teacher.world) : null })
    check('teacher_vision 关闭时搜索采样世界仍按公开信息重发未知牌',
        !!student.world && snapshot(student.world) !== snapshot(student.state),
        { state: snapshot(student.state), world: student.world ? snapshot(student.world) : null })
}

console.log('[教师轨迹解析与软标签口径]')
{
    const text = [
        JSON.stringify({
            seed: 5, step: 1, round: 1, faction: 'warm', prior: [0.1, 0.2],
            candidates: [
                { key: 'a', macro: 'burst', prior: 70, median: 12, score: 71, samples: 8, chosen: false },
                { key: 'b', macro: 'defense', prior: 60, median: -4, score: 59, samples: 8, chosen: true },
                { key: 'c', macro: 'draw', prior: 50, median: null, score: 50, samples: 0, chosen: false },
            ],
            teacherKey: 'a', margin: 3, chosenKey: 'b',
        }),
        JSON.stringify({
            seed: 5, step: 2, round: 1, faction: 'cool', prior: [1],
            candidates: [{ key: 'x', macro: 'burst', prior: 60, median: null, score: 60, samples: 0, chosen: true }],
            teacherKey: 'x', margin: null, chosenKey: 'x',
        }),
        JSON.stringify({ kind: 'result', seed: 5, winner: 'warm', ok: true, steps: 100 }),
    ].join('\n')
    const parsed = parseTeacherTrace(text)
    const row = parsed.rows[0]
    check('parseTeacherTrace：qBest 取有限 median 最大值、qChosen 取执行候选、无有限推演的行计入 skipped',
        parsed.winner === 'warm' && parsed.rows.length === 1 && parsed.skipped === 1
        && row.seed === 5 && row.qBest === 12 && row.qChosen === -4 && row.margin === 3 && row.faction === 'warm',
        parsed)

    const mk = (seed: number, winner: string | null) => ({ seed, rows: [], winner })
    const split = splitTeacherGames([mk(1, 'warm'), mk(2, 'warm'), mk(3, 'cool'), mk(4, 'cool'), mk(5, null)])
    check('splitTeacherGames：按胜负分层按种子交替切分',
        JSON.stringify(split.train.map((g) => g.seed)) === JSON.stringify([1, 3, 5])
        && JSON.stringify(split.holdout.map((g) => g.seed)) === JSON.stringify([2, 4]),
        { train: split.train.map((g) => g.seed), holdout: split.holdout.map((g) => g.seed) })

    // p = sigmoid(ln 3) = 0.75：二值标签按旧式 -log(1-p)，软标签按交叉熵
    const w = [Math.log(3)]
    const binaryLoss = logLoss([{ x: [1], y: 0 }], w)
    const softLoss = logLoss([{ x: [1], y: 0.25 }], w)
    const wantSoft = -(0.25 * Math.log(0.75) + 0.75 * Math.log(0.25))
    check('logLoss：二值标签与旧式一致，软标签用交叉熵',
        Math.abs(binaryLoss - -Math.log(0.25)) < 1e-9 && Math.abs(softLoss - wantSoft) < 1e-9,
        { binaryLoss, softLoss, wantSoft })
}

console.log('[macro_blend：归一量纲让搜索能改写]')
{
    // 候选叶分全相同：搜索没有信号，分数 = 先验
    const tie = macroBlendScores([70, 60, 50], [100, 100, 100])
    check('macro_blend：候选叶分无跨度时分数退回先验，不改变首选',
        tie[0] === 70 && tie[1] === 60 && tie[2] === 50, tie)
    // median = [-200, 0, 200] → u = [0, 0.5, 1] → 分数 70 / 60+30 / 50+60
    const blend = macroBlendScores([70, 60, 50], [-200, 0, 200])
    check('macro_blend：叶分按行内跨度归一到 [0,1] 并乘 MACRO_BLEND_W 叠加先验',
        blend[0] === 70 && blend[1] === 90 && blend[2] === 110, blend)
    const nulls = macroBlendScores([70, 60], [50, null])
    check('macro_blend：median 缺失的候选不加分', nulls[0] === 70 && nulls[1] === 60, nulls)
}

console.log('[respond_blend：响应期采样标准误显著性门槛（口径 2）]')
{
    // 单侧 95%：z = 1.645，两侧标准误按平方和开根合成（3, 4 → 1.645×5 = 8.225）
    const sig = respondSignificanceNeed(3, 4)
    check('respondSignificanceNeed：z=1.645 合成两侧标准误（3, 4 → 8.225）',
        Math.abs(sig - 1.645 * 5) < 1e-9, sig)
    // 采样无分歧（MAD=0）→ 标准误 0 → 门槛 0：任何正的优势都算显著
    check('respondSignificanceNeed：两侧标准误为 0 时门槛为 0',
        respondSignificanceNeed(0, 0) === 0, respondSignificanceNeed(0, 0))
    // 标准误不可用（样本不足 4 → Infinity，或 NaN）退回旧的 12 叶分
    check('respondSignificanceNeed：标准误不可用时退回 12 叶分',
        respondSignificanceNeed(Infinity, 2) === 12 && respondSignificanceNeed(2, NaN) === 12,
        { inf: respondSignificanceNeed(Infinity, 2), nan: respondSignificanceNeed(2, NaN) })
    // medianStandardError 用 MAD：样本 [10,20,30,40] → 中位数 25、MAD 10、se = 1.253×10/2
    const se = medianStandardError([10, 20, 30, 40])
    check('medianStandardError：按 MAD 估计（1.253×MAD/√n），样本 <4 给 Infinity',
        Math.abs(se - 1.253 * 10 / 2) < 1e-9 && medianStandardError([1, 2, 3]) === Infinity, { se })
    // 无懈改判：15 叶分优势在默认 12 门槛下翻盘；标准误门槛 18.2 时不翻 → 决定权在门槛
    check('decideNegateByThreshold：15 叶分优势在 12 门槛下翻盘、18.2 门槛下不翻',
        decideNegateByThreshold(true, 100, 115, 12) === false && decideNegateByThreshold(true, 100, 115, 18.2) === true,
        { m12: decideNegateByThreshold(true, 100, 115, 12), m18: decideNegateByThreshold(true, 100, 115, 18.2) })
    // 旧式 extra 签名仍按「12 + extra」工作（口径 1 的断言保留作向后兼容）
    check('decideNegateByValue：12 + extra 的旧口径不变',
        decideNegateByValue(true, 100, 115, 0) === false && decideNegateByValue(true, 100, 115, 76) === true,
        { noExtra: decideNegateByValue(true, 100, 115, 0), extra76: decideNegateByValue(true, 100, 115, 76) })
}

finishChecks('教师-学生检查')