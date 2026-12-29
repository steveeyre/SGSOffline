/**
 * 第八十八批：曹宪【灵犀】/【知否】运行期修复与 AI：
 * 修复前：灵犀结束阶段直接自动 splice 手牌置翼（无人工选牌窗口且非可选）；
 * 灵犀选牌与知否发动/目标在运行期 AI 中均无分支，AI 回合会停住或空选。
 */
import { BasicCardName, CardSuit, Faction, TurnPhase } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { maybeCaoxianLingxiEndPhase } from '../../src/engine/game-actions/brawl-passive-new-skills'
import { runCardUsedHooks } from '../../src/engine/game-actions/card-used-hooks'
import { respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'
import '../../src/engine/local-ai'

console.log('[第八十八批：曹宪【灵犀】/【知否】]')

function prep(aiIds: string[], enemyIds: string[], seed: number) {
    const s = build(enemyIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.log = []
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
        g.chained = false; g.usedLimitedSkills = []; g.acquiredSkills = []
        g.kingdomOverride = undefined
        g.skillsUsedThisTurn = []
        g.caoxianYiCards = []
        g.caoxianLingxiPhaseKey = undefined
        g.caoxianLingxiEndPhaseKey = undefined
        g.caoxianZhifouTurn = undefined
        g.caoxianZhifouCount = undefined
        g.caoxianZhifouOptions = undefined
    }
    return s
}

// 1. 灵犀结束阶段必须走人工选牌窗口，且响应后继续推进弃牌阶段
{
    const s = prep(['caoxian', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 128001)
    const owner = s.generals[0]
    owner.maxHp = 3; owner.hp = 3
    owner.hand = [
        card('lx-e1', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('lx-e2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('lx-e3', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
        card('lx-e4', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ] as any
    maybeCaoxianLingxiEndPhase(s, owner)
    const ask = findPending(s, 'caoxian_lingxi_pick')
    check('灵犀：出牌阶段结束改为人工选牌窗口，不再自动置翼（修复前自动置翼）',
        !!ask && ask.context?.caoxian_lingxi_phase === 'end'
        && owner.hand.length === 4 && (owner.caoxianYiCards ?? []).length === 0,
        { ask: ask?.context, hand: owner.hand.length, yi: (owner.caoxianYiCards ?? []).length })
    check('灵犀：结束阶段窗口保留“至多体力上限张”与可选（不强制全置）',
        !!ask && ask.context?.mode === 'show' && Number(ask.context?.count ?? 0) === 3,
        ask?.context)
    handleRespond(s, owner.playerId, { cardIds: ['lx-e1', 'lx-e3'] } as any)
    check('灵犀：结束阶段按所选牌置翼并续接（不卡在出牌阶段）',
        owner.hand.length === 2 && (owner.caoxianYiCards ?? []).length === 2
        && (owner.caoxianYiCards ?? []).every((c: any) => c.id === 'lx-e1' || c.id === 'lx-e3')
        && !findPending(s, 'caoxian_lingxi_pick'),
        { hand: owner.hand.map((c: any) => c.id), yi: (owner.caoxianYiCards ?? []).map((c: any) => c.id),
            phase: s.turnPhase, active: s.activeGeneralIndex })
}

// 2. 结束阶段选 decline 也要续接；同阶段不重复询问
{
    const s = prep(['caoxian', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 128002)
    const owner = s.generals[0]
    owner.maxHp = 3; owner.hp = 3
    owner.hand = [
        card('lx-d1', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('lx-d2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('lx-d3', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
        card('lx-d4', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ] as any
    maybeCaoxianLingxiEndPhase(s, owner)
    maybeCaoxianLingxiEndPhase(s, owner)
    const askCount = s.pendingResponseQueue.filter((p: any) => p.context?.skillId === 'caoxian_lingxi_pick').length
    check('灵犀：同一出牌阶段结束只询问一次', askCount === 1, askCount)
    handleRespond(s, owner.playerId, { action: 'decline' } as any)
    check('灵犀：结束阶段放弃后仍续接且不置翼',
        owner.hand.length === 4 && (owner.caoxianYiCards ?? []).length === 0
        && (s.turnPhase === TurnPhase.DISCARD || s.activeGeneralIndex !== 0),
        { hand: owner.hand.length, yi: (owner.caoxianYiCards ?? []).length,
            phase: s.turnPhase, active: s.activeGeneralIndex })
}

// 3. 灵犀选牌 AI：优先低价值、尽量留防御牌且不把手里清空
{
    const s = prep(['caoxian', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 128003)
    const owner = s.generals[0]
    owner.caoxianYiCards = [card('yi-suit', BasicCardName.DODGE, CardSuit.HEART, 10)] as any
    owner.hand = [
        card('ai-lx1', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('ai-lx2', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('ai-lx3', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ai-lx4', BasicCardName.PEACH, CardSuit.DIAMOND, 2),
    ] as any
    const payload: any = {}
    respondSkillPickCard(s, owner.playerId, {
        skillId: 'caoxian_lingxi_pick', count: 3,
        candidateCardIds: owner.hand.map(c => c.id),
        caoxian_lingxi_owner: 0, caoxian_lingxi_phase: 'start',
    } as any, 0, payload)
    const picked: string[] = Array.isArray(payload.cardIds) ? payload.cardIds : []
    check('灵犀 AI：选低价值牌、保留闪桃且至少留两张手牌',
        picked.length === 2 && picked.every(id => id === 'ai-lx1' || id === 'ai-lx2'),
        { picked, action: payload.action })

    owner.hand = [
        card('ai-lx5', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('ai-lx6', BasicCardName.DODGE, CardSuit.HEART, 2),
    ] as any
    const payload2: any = {}
    respondSkillPickCard(s, owner.playerId, {
        skillId: 'caoxian_lingxi_pick', count: 2,
        candidateCardIds: owner.hand.map(c => c.id),
        caoxian_lingxi_owner: 0, caoxian_lingxi_phase: 'end',
    } as any, 0, payload2)
    check('灵犀 AI：手里只有保留牌时选择不发动（修复前无分支留空负载）',
        payload2.action === 'decline' && !(Array.isArray(payload2.cardIds) && payload2.cardIds.length > 0),
        payload2)
}

// 4. 知否 AI：优先厚敌人弃两张，其次低体力敌人失去1体力，最后补翼
{
    const s = prep(['caoxian', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 128004)
    const owner = s.generals[0]
    s.generals[3].hand = [
        card('zf-e1', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('zf-e2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('zf-e3', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
    ] as any
    s.generals[4].hand = [card('zf-e4', BasicCardName.ATTACK, CardSuit.SPADE, 5)] as any
    s.generals[4].hp = 2
    const ctxBase = {
        skillId: 'caoxian_zhifou_trigger',
        options: [{ action: '1' }, { action: '2' }, { action: '3' }, { action: 'decline' }],
        targetSelectOnActivate: true, minTargets: 1, maxTargets: 1,
        targetCandidates: [0, 1, 2, 3, 4, 5],
        caoxian_zhifou_owner: 0, caoxian_zhifou_remove: 2,
    }
    const p1: any = {}
    respondSkillActivateConfirm(s, owner.playerId, ctxBase as any, 0, p1)
    check('知否 AI：优先对装备/手牌厚的敌人选择弃置两张牌',
        p1.action === '2' && Array.isArray(p1.targetIndices) && p1.targetIndices[0] === 3, p1)

    s.generals[3].hand = [card('zf-e5', BasicCardName.ATTACK, CardSuit.CLUB, 2)] as any
    const p2: any = {}
    respondSkillActivateConfirm(s, owner.playerId, {
        ...ctxBase, options: [{ action: '1' }, { action: '3' }, { action: 'decline' }],
    } as any, 0, p2)
    check('知否 AI：无厚牌敌人时令残血敌人失去1点体力',
        p2.action === '3' && Array.isArray(p2.targetIndices) && p2.targetIndices[0] === 4, p2)

    s.generals[3].hand = []
    s.generals[4].hand = []
    s.generals[5].hand = []
    owner.hand = [
        card('zf-self1', BasicCardName.ATTACK, CardSuit.HEART, 2),
        card('zf-self2', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ] as any
    const p3: any = {}
    respondSkillActivateConfirm(s, owner.playerId, {
        ...ctxBase, options: [{ action: '1' }, { action: 'decline' }],
    } as any, 0, p3)
    check('知否 AI：只剩置入翼时选自己补翼（修复前默认放弃）',
        p3.action === '1' && Array.isArray(p3.targetIndices) && p3.targetIndices[0] === 0, p3)
}

// 5. 知否人工目标与选项窗口保留
{
    const s = prep(['caoxian', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 128005)
    const owner = s.generals[0]
    owner.caoxianYiCards = [
        card('zf-y1', BasicCardName.ATTACK, CardSuit.HEART, 1),
        card('zf-y2', BasicCardName.DODGE, CardSuit.SPADE, 2),
    ] as any
    owner.caoxianZhifouTurn = s.turnSerial
    owner.caoxianZhifouOptions = []
    owner.caoxianZhifouCount = 0
    runCardUsedHooks(s, owner, card('zf-used', BasicCardName.ATTACK, CardSuit.SPADE, 6))
    const ask = findPending(s, 'caoxian_zhifou_trigger')
    check('知否：保留人工选项（1/2/3/decline）与人工选目标窗口',
        !!ask && ask.context?.targetSelectOnActivate === true
        && (ask.context?.targetCandidates ?? []).length === 6
        && [1, 2, 3, 'decline'].every(a => (ask.context?.options ?? []).some((o: any) => String(o.action) === String(a))),
        { options: ask?.context?.options, candidates: ask?.context?.targetCandidates })
}

finishChecks('第八十八批：曹宪【灵犀】/【知否】')