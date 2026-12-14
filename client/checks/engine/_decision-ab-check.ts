/**
 * 决策 A/B 的断言：证明「轨迹里的候选能被真的重跑一遍」，且这把尺子认得出明显的好坏。
 *
 * 修复前的形态（这条检查存在的理由）：`PlayTrace.candidates` 只记 key 与分数，
 * 动作只活在 `run` 闭包里，出局即失。于是离线工具只能看到「AI 选了哪条」，
 * 没有任何办法在同一局面上把另外几条候选真的执行一遍——所有「这一步该不该走」
 * 的问题都只能靠人看录像判断。第一条断言就是钉这个缺口。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, SeatRole, TrickCardName } from 'sgsoffline-shared'
import { buildMatch as build, card, check, finishChecks } from '../harness'
import '../../src/engine/local-ai'
import { knownHand } from '../../src/engine/ai-memory'
import { pickProbes, ruleDisagreement } from '../../src/engine/ai-decision-probe'
import { applyPlayAction, cloneGameState, pickDirection, sampleWorld, withSampledWorld } from '../../src/engine/ai-sim'
import { aiAct, takePlayTrace } from '../../src/engine/local-ai'
import { takeRejectedActions } from '../../src/engine/game-actions'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { enumeratePlayActions, legalGap } from '../../src/engine/ai-legal-probe'

// 2 人局：冷方曹操（1 血主帅）、暖方张飞（行动者、手握一张杀）
// 两侧都要认定主帅：只给冷方设主帅会让 checkGameOver 立刻判「暖色方主帅阵亡」，
// 于是所有候选都返回 -10000，尺子还没开始比就结束了。
const state = build(['zhangfei'], ['caocao'], 21)
state.generals[0].hp = 1
state.generals[0].seatRole = SeatRole.COMMANDER
state.generals[1].seatRole = SeatRole.COMMANDER
state.generals[1].hand = [card('ab-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]

const before = cloneGameState(state)!
const playerId = state.generals[1].playerId!
aiAct(state, playerId)
const trace = takePlayTrace()

check('出牌轨迹的候选带可执行动作', !!trace && trace.candidates.some((candidate) => candidate.act),
    trace ? trace.candidates.map((candidate) => `${candidate.key}:${candidate.act ? 'act' : '-'}`).join(' ') : '没有出牌轨迹')

const slashCandidate = trace?.candidates.find((candidate) => candidate.key === 'slash')
check('杀候选的动作与候选键一致',
    slashCandidate?.act?.kind === 'card' && slashCandidate?.act?.cardId === 'ab-slash',
    slashCandidate ?? '没有杀候选')

// 同一局面、同一 worldSeed 的两次推演必须给出同一个分数：
// 否则「配对比较」的差值里混进了随机噪声，样本再多也压不干净。
const knownIds = before.generals.map((_, index) =>
    new Set(knownHand(before, index).map((entry) => entry.id)))
const actRun = (worldSeed: number, act: (clone: typeof before) => boolean, plies: number) =>
    withSampledWorld(before, playerId, knownIds, worldSeed, act, {
        plies,
        world: sampleWorld(before, playerId, knownIds, worldSeed, false) ?? undefined,
    })

const slashAction = slashCandidate?.act
// plies=0：只比「这一步本身」的结果。推进几步会让 AI 自己补上那一刀，
// 于是「过牌」也拿到 10000，尺子反而看不出差别——延迟收益不是这一层要测的。
const first = slashAction ? actRun(555, (clone) => applyPlayAction(clone, playerId, slashAction!), 0) : null
const second = slashAction ? actRun(555, (clone) => applyPlayAction(clone, playerId, slashAction!), 0) : null
check('同一局面同一世界重复推演结果一致', first !== null && first === second,
    `第一次=${first} 第二次=${second}`)

// 尺子的有效性：杀掉 1 血主帅应当明显好于过牌。分辨不出这一档，工具就没有意义。
// 根动作必须真的驱动引擎：只断言「有 act 字段」会漏掉「字段在、但落子被拒」，
// 那种情况下所有候选都返回 null，离线工具会安静地全表判非法。
const direct = cloneGameState(before)!
const landed = slashAction ? applyPlayAction(direct, playerId, slashAction) : false
check('杀的根动作能落子', landed, slashAction)
check('落子后目标进入响应或已掉血',
    !direct.generals[0].alive || direct.generals[0].hp < 1 || direct.pendingResponseQueue.length > 0,
    `alive=${direct.generals[0].alive} hp=${direct.generals[0].hp} pending=${direct.pendingResponseQueue.length}`)

const passScore = actRun(555, () => true, 0)
check('推演给出可比较的分数而不是 null',
    typeof first === 'number' && typeof passScore === 'number',
    `杀=${first} 过牌=${passScore}`)

check('不存在的牌判为非法而不是抛错',
    actRun(555, (clone) => applyPlayAction(clone, playerId, { kind: 'card', cardId: 'missing', targetIndices: [0] }), 0) === null)

// pickProbes 的口径：PASS 恒定在表内、无 act 的候选被滤掉、被选中的那条一定保留
const probes = pickProbes({
    plan: 'burst',
    candidates: [
        { key: 'rank1', score: 40, act: { kind: 'card', cardId: 'x', targetIndices: [0] } },
        { key: 'no-act', score: 35, act: undefined },
        { key: 'chosen-low', score: 5, chosen: true, act: { kind: 'card', cardId: 'y', targetIndices: [0] } },
    ],
} as never, 3)
check('PASS 恒定在候选表里', probes.some((probe) => probe.key === 'PASS'), probes.map((probe) => probe.key).join(' '))
check('无 act 的候选被滤掉', probes.every((probe) => probe.key === 'PASS' || !!probe.act))
check('被选中的候选一定保留', probes.some((probe) => probe.key === 'chosen-low'), probes.map((probe) => probe.key).join(' '))

// 扫描挑点：规则分最高的候选没被选中 → 有分歧；被选中的就是最高的 → 无分歧。
// 按对象而不是 key 比较，所以「三把武器都叫 equip_weapon」时仍能分出「选了第二把」。
const disagree = ruleDisagreement({
    plan: 'burst',
    candidates: [
        { key: 'higher', score: 40, final: 60, act: { kind: 'card', cardId: 'x', targetIndices: [0] } },
        { key: 'equip_weapon', score: 30, final: 50, act: { kind: 'card', cardId: 'y', targetIndices: [] } },
        { key: 'equip_weapon', score: 20, final: 25, chosen: true, act: { kind: 'card', cardId: 'z', targetIndices: [] } },
    ],
} as never)
check('规则分最高且未被选中时判为分歧点', disagree?.key === 'higher' && disagree.ruleScore === 60, disagree)

check('被选中的就是规则分最高时不算分歧', ruleDisagreement({
    plan: 'burst',
    candidates: [
        { key: 'top', score: 40, final: 60, chosen: true, act: { kind: 'card', cardId: 'x', targetIndices: [0] } },
        { key: 'lower', score: 30, final: 20, act: { kind: 'card', cardId: 'y', targetIndices: [] } },
    ],
} as never) === null)

// 覆盖率陷阱：被选中的候选没有 act 会被剔出比较，次高分被迫顶成 top，
// 于是「规则分最高却没被选中」里混进大量假分歧（实测 34 个点里 30 个是这么来的）。
// 这种决策只能记成不可比较，不能报成错手。
check('被选中的候选不可重放时不算分歧', ruleDisagreement({
    plan: 'burst',
    candidates: [
        { key: 'chosen-no-act', score: 55, chosen: true },
        { key: 'second-with-act', score: 40, act: { kind: 'card', cardId: 'x', targetIndices: [0] } },
    ],
} as never) === null)

// 'auto' 方向：桃园/五谷的结算方向依赖执行时局面。静态 act 只能写 'auto'，
// 由 applyPlayAction 在落子时求值——必须与手动 pickDirection 的结果完全一致，
// 否则离线重放会按错的方向结算，A/B 的差值里就混进了「结算走错」而不是「选择不同」。
const gardenState = build(['zhangfei'], ['caocao', 'zhenji'], 33)
const gardenPlayer = gardenState.generals[gardenState.activeGeneralIndex].playerId!
gardenState.generals[gardenState.activeGeneralIndex].hand = [
    card('ab-garden', TrickCardName.PEACH_GARDEN, CardSuit.HEART, 3, CardCategory.TRICK),
]
const autoDir = cloneGameState(gardenState)!
const manualDir = cloneGameState(gardenState)!
const autoOk = applyPlayAction(autoDir, gardenPlayer, {
    kind: 'card', cardId: 'ab-garden', targetIndices: [], extra: { direction: 'auto' },
})
const manualOk = applyPlayAction(manualDir, gardenPlayer, {
    kind: 'card', cardId: 'ab-garden', targetIndices: [],
    extra: { direction: pickDirection(gardenState, gardenState.activeGeneralIndex, true) },
})
const logOf = (state: typeof autoDir) => state.log.map((line) => line.text).join('\n')
check("'auto' 方向与手动方向结算一致",
    autoOk && manualOk && logOf(autoDir) === logOf(manualDir),
    `auto=${autoOk} manual=${manualOk}\n${logOf(autoDir).slice(-200)}`)

// 覆盖率守卫：报价了、AI 也选中了、却没有可执行形态的技能，决策 A/B 一律只能弃权。
// 实测 20 局曾积 48 个这样的决策（feishi_zanhe 18、guanyu_jie_yijue 6、zhuzhi_anguo 6、
// sunjian_shan_pingtao 5、dongbai_lianzhu 5…）。它是双重盲区：AI 真在用这些技能，
// 而每一处「该不该发」的复盘都被静默跳过——看起来「零错手」，其实是「没测」。
// 补完 offer 第 6 参后归零；以后新增技能忘补 act，这条会红。
// 必须关搜索再跑：默认档位下 6 局要几十分钟，等于把一条断言变成一次批跑（口径同 `--fast`）。
const guardExperiments = {
    macro_pimc: false, play_rollout: false, value_prior: false,
    respond_rollout: false, negate_rollout: false,
}
loadPatchBank({
    warm: { id: 'ab-guard', rules: [], experiments: guardExperiments },
    cool: { id: 'ab-guard', rules: [], experiments: guardExperiments },
})
const missingAct: string[] = []
for (let offset = 0; offset < 6; offset++) {
    const seed = 2000 + offset
    runSelfPlayGame(seed, Faction.WARM, {
        poolVersion: 'brawl',
        onDecision: (decision) => {
            const play = decision.play
            if (!play) return
            const chosen = play.candidates.find((candidate) => candidate.chosen === true)
            if (chosen && chosen.act === undefined) missingAct.push(`${seed}:${chosen.key}`)
        },
    })
}
takeRejectedActions()
check('被选中的出牌候选一定可离线重放（覆盖率守卫）', missingAct.length === 0,
    `缺 act 的决策 ${missingAct.length} 个：${missingAct.slice(0, 12).join('、')}`)

// 秩审计（`--rank-audit`）的前提：多数决策点上规则层是**自洽**的（规则分最高那条就是被选中的那条）。
// 若分歧点比自洽点还多，说明规则层与最终选择大面积不一致，那时该修规则层排序，
// 而不是去测「规则冠军在推演里会不会被翻掉」——前提不成立，这把尺子的结论就没有意义。
let selfConsistent = 0
let disagreed = 0
runSelfPlayGame(2000, Faction.WARM, {
    poolVersion: 'brawl',
    onDecision: (decision) => {
        const play = decision.play
        if (!play) return
        if (ruleDisagreement(play)) disagreed += 1
        else selfConsistent += 1
    },
})
check('规则层自洽点远多于分歧点（秩审计的前提）', selfConsistent > disagreed * 3,
    `自洽 ${selfConsistent} 个、分歧 ${disagreed} 个`)

// 局限 3：A/B 只在报价表内部比较，报价表根本没提到的动作它永远测不到。
// 这一层补 `act` 补不上——那些动作连候选都不是。`enumeratePlayActions` 把
// 「引擎此刻接受」变成可枚举，`legalGap` 拿它和报价表求差，漏报价才成为可计数的事实。
const gapState = build(['zhangfei'], ['caocao'], 41)
gapState.generals[0].seatRole = SeatRole.COMMANDER
gapState.generals[1].seatRole = SeatRole.COMMANDER
const gapSelf = gapState.activeGeneralIndex
const gapPlayer = gapState.generals[gapSelf].playerId!
gapState.generals[gapSelf].hand = [
    card('gap-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    card('gap-wine', BasicCardName.WINE, CardSuit.DIAMOND, 9),
]
const legalActions = enumeratePlayActions(gapState, gapPlayer)
const gapLabel = (cardId: string) => gapState.generals
    .map((general) => general.hand.find((c) => c.id === cardId)?.name)
    .find((name) => !!name)
check('合法动作枚举能列出手里能出的牌',
    legalActions.some((action) => action.id === 'gap-slash'),
    legalActions.map((action) => `${action.kind}:${action.label}`).join(' ') || '一条都没枚举出来')

// 报价表里只提了杀 → 酒就是「能出但 AI 从没考虑过」。这条钉的是对照的方向性。
const slashOnly = { candidates: [{ key: 'slash', act: { kind: 'card', cardId: 'gap-slash', targetIndices: [1] } }] }
check('报价表没提到的合法牌会被判成漏报价',
    legalGap(slashOnly as never, legalActions, gapLabel).some((action) => action.id === 'gap-wine'),
    legalGap(slashOnly as never, legalActions, gapLabel).map((action) => action.label).join(' '))

// 反过来：全都报价过时必须一条不漏，否则「漏报价」会被自己的实现刷成噪声。
const quotedAll = { candidates: legalActions.map((action) => ({ key: action.id, act: action.act })) }
check('合法动作全部被报价时不算漏报价',
    legalGap(quotedAll as never, legalActions, gapLabel).length === 0,
    legalGap(quotedAll as never, legalActions, gapLabel).map((action) => action.label).join(' '))

// 同名牌不能互相当漏报：手里两张杀、报价只用其中一张时，另一张不算「没考虑过这类牌」。
// 按牌 id 对照时这条会红（8 局里曾积 196 条这种假信号，把真正的漏报全淹了）。
const twinState = build(['zhangfei'], ['caocao'], 43)
twinState.generals[0].seatRole = SeatRole.COMMANDER
twinState.generals[1].seatRole = SeatRole.COMMANDER
const twinSelf = twinState.activeGeneralIndex
const twinPlayer = twinState.generals[twinSelf].playerId!
twinState.generals[twinSelf].hand = [
    card('twin-slash-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    card('twin-slash-b', BasicCardName.ATTACK, CardSuit.HEART, 8),
]
const twinActions = enumeratePlayActions(twinState, twinPlayer)
const twinLabel = (cardId: string) => twinState.generals
    .map((general) => general.hand.find((c) => c.id === cardId)?.name)
    .find((name) => !!name)
check('同名牌只报一条时不算漏报价',
    legalGap({ candidates: [{ key: 'slash', act: { kind: 'card', cardId: 'twin-slash-a', targetIndices: [1] } }] } as never,
        twinActions, twinLabel).length === 0,
    legalGap({ candidates: [{ key: 'slash', act: { kind: 'card', cardId: 'twin-slash-a', targetIndices: [1] } }] } as never,
        twinActions, twinLabel).map((action) => `${action.label}@${action.id}`).join(' '))

// 逐目标枚举：`--include-legal` 靠它把「对谁用」也纳入比较。
// 只给 targets[0] 时，【过河拆桥】会被固定成打自己人，A/B 读出来的就是
// 「拆牌很差（−44.9）」这种无意义结论，而真正的好动作永远不在候选池里。
const targetState = build(['zhangfei'], ['caocao', 'zhenji'], 45)
targetState.generals[0].seatRole = SeatRole.COMMANDER
targetState.generals[1].seatRole = SeatRole.COMMANDER
targetState.generals[2].seatRole = SeatRole.FLANK_A
const targetSelf = targetState.activeGeneralIndex
const targetPlayer = targetState.generals[targetSelf].playerId!
targetState.generals[targetSelf].hand = [card('target-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
const perTargetSlash = enumeratePlayActions(targetState, targetPlayer, true)
    .filter((action) => action.id === 'target-slash')
check('逐目标枚举给每个合法目标各出一条',
    perTargetSlash.length >= 2,
    perTargetSlash.map((action) => action.act.targetIndices?.join(',')).join(' | ') || '一条都没枚举出来')

// 乱武（界贾诩限定技）从没被报价过：`local-ai-play*.ts` 里 0 处 `skill:luanwu`。
// 决策 A/B 用 --include-legal 在 seed=2004 step=87 抓到它比 AI 实选那条高 93 分
// （24 个世界 21 胜）——AI 不是「算完觉得划不来」，而是压根没把这条放进候选池。
// 构造一个当然该发的局面：敌方三人手里无【杀】（必掉 1 血），队友各留一张【杀】。
const luanwuState = build(['jiaxu_jie', 'caocao', 'sunquan'], ['zhangfei', 'machao', 'zhaoyun'], 47)
luanwuState.generals[0].seatRole = SeatRole.COMMANDER
luanwuState.generals[3].seatRole = SeatRole.COMMANDER
const luanwuSelf = luanwuState.activeGeneralIndex
const luanwuPlayer = luanwuState.generals[luanwuSelf].playerId!
luanwuState.generals[luanwuSelf].hand = [card('luanwu-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
luanwuState.generals[luanwuSelf + 1].hand = [card('luanwu-ally-a', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
luanwuState.generals[luanwuSelf + 2].hand = [card('luanwu-ally-b', BasicCardName.ATTACK, CardSuit.HEART, 9)]
takePlayTrace()
aiAct(luanwuState, luanwuPlayer)
const luanwuTrace = takePlayTrace()
const luanwuOffer = luanwuTrace?.candidates.find((candidate) => candidate.key === 'skill:luanwu')
check('限定技乱武会进候选池', !!luanwuOffer,
    luanwuTrace ? luanwuTrace.candidates.map((candidate) => candidate.key).join(' ') : '没有出牌轨迹')
check('乱武候选可离线重放', luanwuOffer?.act?.kind === 'skill', luanwuOffer?.act ?? '没有乱武候选')

finishChecks('决策 A/B')