/**
 * 第四十二批疑点落实：断鞅物理暂存 / 烈弓多目标逐目标记录 /
 * 威风阴、诈夺、破军还牌的手工选牌与 AI 低/高价值选牌。
 */
import {
    BasicCardName, CardCategory, CardSuit, Faction, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { handleRespond } from '../../src/engine/game-actions'
import { runCardLostHooks } from '../../src/engine/game-actions/card-loss-hooks'
import { calcKillDamage } from '../../src/engine/game-actions/respond-tail'
import { returnPojunCards } from '../../src/engine/game-actions/xusheng-skills'
import { maybeHuangzuDuanyangEnd } from '../../src/engine/game-actions/zu-zhuge-misc-skills'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks, findPending } from '../harness'

console.log('[第四十二批疑点落实：断鞅 / 烈弓 / 威风·阴 / 诈夺 / 破军]')

function prep(aiIds: string[], enemyIds: string[], seed: number) {
    const s = build(enemyIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.deck = []
    s.log = []
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.equip = {} as any; g.judgeZone = []
        g.chained = false; g.usedLimitedSkills = []; g.acquiredSkills = []
        g.kingdomOverride = undefined
        g.skillsUsedThisTurn = []
    }
    return s
}

// ── 断鞅：物理移出弃牌堆并完整暂存 ──
{
    const s = prep(['huangzu_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 99201)
    const hz = s.generals[0]
    const slash = card('dy2-phys-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    s.discard = [slash]
    runCardLostHooks(s, hz, [slash])
    check('断鞅：失去的【杀】从弃牌堆物理移出并完整暂存在武将牌上',
        (hz.duanyangCards ?? []).some(c => c.id === slash.id && c === slash)
        && !s.discard.some(c => c.id === slash.id),
        { held: (hz.duanyangCards ?? []).map(c => c.id), discard: s.discard.map(c => c.id) })

    // 阶段结束使用暂存的【杀】：从武将牌上取走并进入使用结算
    s.generals[4].hand = [card('dy2-p-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    maybeHuangzuDuanyangEnd(s, hz)
    const targetPend = findPending(s, 'huangzu_shi_duanyang_target') as any
    check('断鞅：暂存的【杀】可在阶段结束选择目标', !!targetPend, targetPend?.context ?? null)
    const res = handleRespond(s, AI_PLAYER_ID, { targetIndex: 4 } as any)
    check('断鞅：使用暂存【杀】后武将牌上不再保留该牌，且重新进入弃牌堆/结算',
        !(res && 'error' in (res as any))
        && !(hz.duanyangCards ?? []).some(c => c.id === slash.id)
        && s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE),
        { res: res ?? null, held: (hz.duanyangCards ?? []).map(c => c.id), discard: s.discard.map(c => c.id) })

    // 放弃使用：武将牌上的【杀】回到弃牌堆
    const s2 = prep(['huangzu_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 99202)
    const hz2 = s2.generals[0]
    const slash2 = card('dy2-decline-slash', BasicCardName.ATTACK, CardSuit.CLUB, 8)
    hz2.duanyangCards = [slash2]
    maybeHuangzuDuanyangEnd(s2, hz2)
    handleRespond(s2, AI_PLAYER_ID, { action: 'decline' } as any)
    check('断鞅：放弃使用【杀】时暂存牌回到弃牌堆',
        s2.discard.some(c => c.id === slash2.id) && !(hz2.duanyangCards ?? []).length,
        { discard: s2.discard.map(c => c.id), held: (hz2.duanyangCards ?? []).map(c => c.id) })
}

// ── 烈弓②：多目标杀逐目标记录加伤，不互相覆盖 ──
{
    const s = prep(['huangzhong_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99203)
    const hz = s.generals[0]
    const t1 = s.generals[3]
    const t2 = s.generals[4]
    s.generals.forEach(g => { g.hp = 4; g.maxHp = 4 })
    hz.liegongBonusTargets = [3, 4]
    const d1 = calcKillDamage(s, hz, t1)
    const remainAfter1 = [...(hz.liegongBonusTargets ?? [])]
    const d2 = calcKillDamage(s, hz, t2)
    const remainAfter2 = [...(hz.liegongBonusTargets ?? [])]
    check('烈弓②：多目标【杀】两个目标各自吃到 +1 伤害',
        d1 === 2 && d2 === 2, { d1, d2 })
    check('烈弓②：结算第一个目标不会清掉第二个目标的加伤标记',
        remainAfter1.includes(4) && remainAfter2.length === 0,
        { remainAfter1, remainAfter2 })
}

// ── 威风·阴：获得目标一张牌改为人工选牌 ──
{
    const s = prep(['zhangliao_xing', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99204)
    const zl = s.generals[0]
    const victim = s.generals[3]
    victim.hand = [
        card('wf-h1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('wf-h2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: 0,
        context: { skillId: 'zhangliao_xing_weifeng_gain', candidateIndices: [3] },
    }] as any
    handleRespond(s, AI_PLAYER_ID, { targetIndex: 3 } as any)
    const pick = findPending(s, 'zhangliao_xing_weifeng_gain_pick') as any
    check('威风·阴：选完目标后弹出人工选牌窗口（不自动随机拿牌）',
        !!pick && victim.hand.length === 2 && zl.hand.length === 0,
        { pick: pick?.context ?? null, victimHand: victim.hand.map(c => c.id), zlHand: zl.hand.map(c => c.id) })
    const wfAi: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, pick.context as any, 0, wfAi)
    check('威风·阴选牌 AI：拿目标区域里保留价值更高的牌',
        Array.isArray(wfAi.cardIds) && wfAi.cardIds[0] === 'wf-h2', wfAi)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['wf-h2'] } as any)
    check('威风·阴：按玩家选择的牌获得（可选到【闪】而非随机）',
        zl.hand.some(c => c.id === 'wf-h2') && !victim.hand.some(c => c.id === 'wf-h2')
        && victim.hand.some(c => c.id === 'wf-h1'),
        { zlHand: zl.hand.map(c => c.id), victimHand: victim.hand.map(c => c.id) })
}

// ── 诈夺：获得两名角色各一张牌改为人工选牌 ──
{
    const s = prep(['zhaoyun', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99205)
    const zd = s.generals[0]
    const v3 = s.generals[3]
    const v4 = s.generals[4]
    v3.hand = [
        card('zd-v3-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zd-v3-b', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    v4.hand = [
        card('zd-v4-a', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zd-v4-b', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: 0,
        context: { skillId: 'zhaoyun_zhaduo', candidateIndices: [3, 4], multi: true, maxPicks: 2 },
    }] as any
    handleRespond(s, AI_PLAYER_ID, { targetIndices: [3, 4] } as any)
    const p1 = findPending(s, 'zhaoyun_zhaduo_pick') as any
    check('诈夺：选完两名角色后弹出第一张人工选牌（不再随机获得）',
        !!p1 && p1.context?.zhaoyun_zhaduo_pick_target === 3
        && v3.hand.length === 2 && v4.hand.length === 2 && zd.hand.length === 0,
        { p1: p1?.context ?? null, v3: v3.hand.map(c => c.id), zd: zd.hand.map(c => c.id) })
    const zdAi1: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, p1.context as any, 0, zdAi1)
    check('诈夺选牌 AI：拿目标区域里保留价值更高的牌',
        Array.isArray(zdAi1.cardIds) && zdAi1.cardIds[0] === 'zd-v3-b', zdAi1)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['zd-v3-b'] } as any)
    const p2 = findPending(s, 'zhaoyun_zhaduo_pick') as any
    check('诈夺：选完第一名后再弹出第二名目标的选牌窗口',
        !!p2 && p2.context?.zhaoyun_zhaduo_pick_target === 4
        && zd.hand.some(c => c.id === 'zd-v3-b') && v3.hand.some(c => c.id === 'zd-v3-a'),
        { p2: p2?.context ?? null, zd: zd.hand.map(c => c.id), v3: v3.hand.map(c => c.id) })
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['zd-v4-a'] } as any)
    const slashPend = findPending(s, 'zhaoyun_zhaduo_slash') as any
    check('诈夺：两名目标选牌完成后才进入选承受【杀】目标阶段',
        !!slashPend && zd.hand.some(c => c.id === 'zd-v3-b') && zd.hand.some(c => c.id === 'zd-v4-a')
        && v4.hand.some(c => c.id === 'zd-v4-b'),
        { slashPend: slashPend?.context ?? null, zd: zd.hand.map(c => c.id), v4: v4.hand.map(c => c.id) })
}

// ── 破军：还“军”改由玩家人工选牌，AI 优先归还低价值牌 ──
{
    const s = prep(['xusheng', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99206)
    const xs = s.generals[0]
    const target = s.generals[3]
    const high = card('pj-high', BasicCardName.PEACH, CardSuit.HEART, 3)
    const low = card('pj-low', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    xs.pojunCards = [high, low]
    xs.pojunTurn = s.turnSerial
    xs.pojunGiveIndex = 3
    xs.pojunGiveCount = 1
    const pending = returnPojunCards(s)
    const pick = findPending(s, 'xusheng_pojun_return') as any
    check('破军：回合结束还牌需要选牌时弹出人工选牌窗口（不自动按切片交回）',
        pending === true && !!pick && pick.context?.candidateCardIds?.length === 2
        && target.hand.length === 0 && xs.hand.length === 0,
        { pending, pick: pick?.context ?? null, target: target.hand.map(c => c.id), xs: xs.hand.map(c => c.id) })

    const aiPayload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, pick.context as any, 0, aiPayload)
    check('破军选牌 AI：优先把低价值牌交回目标，保留高价值牌',
        Array.isArray(aiPayload.cardIds) && aiPayload.cardIds.length === 1
        && aiPayload.cardIds[0] === low.id, aiPayload)

    handleRespond(s, AI_PLAYER_ID, { cardIds: [low.id] } as any)
    check('破军：玩家选定交回的牌后目标获得所选牌、其余归徐盛',
        target.hand.some(c => c.id === low.id) && xs.hand.some(c => c.id === high.id)
        && !target.hand.some(c => c.id === high.id),
        { target: target.hand.map(c => c.id), xs: xs.hand.map(c => c.id), pending: s.pendingResponseQueue.map((p: any) => p.context?.skillId ?? p.type) })
}

finishChecks('第四十二批疑点落实')