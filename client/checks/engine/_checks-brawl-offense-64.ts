/**
 * 第八十六批：笮融【残肆】【佛宗】运行期窗口与 AI：
 * 修复前：残肆目标/佛宗置牌/佛宗选项均无 AI 分支（默认空转/乱选）；佛宗在手牌≤7时仍会重复触发他人选项（偏离权威文本）。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { maybeCansiPrep, maybeFozongActionStart } from '../../src/engine/game-actions/zhugeguo-skills'
import { respondSkillPickCard } from '../../src/engine/ai-respond-skill-pick'
import { respondChooseTarget, respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'
import '../../src/engine/local-ai'

console.log('[第八十六批：笮融【残肆】【佛宗】]')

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
        g.zerongFozongCards = []
        g.zerongFozongPhaseKey = undefined
        g.zerongCansiUsedTurn = undefined
        g.zerongCansiTurn = undefined
        g.skillsUsedThisTurn = []
    }
    return s
}

// 1. 佛宗：手牌数不大于 7 时出牌阶段开始不触发（即使武将牌上已有 ≥7 张牌）
{
    const s = build(['zerong', 'zhenji', 'guojia'], ['caocao', 'sunquan', 'liubei'], 126001)
    const owner = s.generals[3]
    s.turnSerial = 126001
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    owner.hand = Array.from({ length: 7 }, (_, i) =>
        card(`zf-low-${i}`, BasicCardName.ATTACK, CardSuit.CLUB, i + 2))
    owner.zerongFozongCards = Array.from({ length: 7 }, (_, i) =>
        card(`zf-pile-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 2))
    owner.zerongFozongPhaseKey = undefined
    const trig = maybeFozongActionStart(s, owner)
    check('佛宗：手牌数 ≤7 时出牌阶段开始不置牌、也不触发其他角色选项（修复前会重复触发）',
        trig === false && !findPending(s, 'zerong_fozong_choose'),
        { trig, pending: s.pendingResponseQueue.map((p: any) => p.context?.skillId) })
}

// 2. 佛宗：手牌 >7 保留人工置牌窗口，AI 优先放低价值牌、保留【桃】
{
    const s = prep(['zerong', 'zhenji', 'guojia'], ['caocao', 'sunquan', 'liubei'], 126002)
    const owner = s.generals[0]
    const junkA = card('zf-a', BasicCardName.ATTACK, CardSuit.CLUB, 2)
    const junkB = card('zf-b', BasicCardName.DODGE, CardSuit.SPADE, 2)
    const peach = card('zf-p', BasicCardName.PEACH, CardSuit.HEART, 7)
    const negate = card('zf-n', TrickCardName.NEGATE, CardSuit.SPADE, 5, CardCategory.TRICK)
    owner.hand = [peach, junkA, negate, junkB,
        card('zf-c', BasicCardName.ATTACK, CardSuit.CLUB, 3),
        card('zf-d', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('zf-e', BasicCardName.ATTACK, CardSuit.CLUB, 5),
        card('zf-f', BasicCardName.ATTACK, CardSuit.CLUB, 6),
        card('zf-g', BasicCardName.ATTACK, CardSuit.CLUB, 8)]
    owner.zerongFozongCards = []
    owner.zerongFozongPhaseKey = undefined
    s.turnSerial = 126002
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    const trig = maybeFozongActionStart(s, owner)
    const ask = findPending(s, 'zerong_fozong_place')
    check('佛宗：手牌 9 张弹出手动置 2 张的选牌窗口，不自动替玩家放牌',
        trig === true && !!ask && (owner.zerongFozongCards ?? []).length === 0
        && ask.context?.count === 2,
        { trig, ask: ask?.context, pile: owner.zerongFozongCards })
    if (ask) {
        const payload: any = {}
        respondSkillPickCard(s, AI_PLAYER_ID, ask.context, 0, payload)
        const picked = payload.cardIds ?? []
        check('佛宗 AI：置牌优先低价值牌，保留【桃】与【无懈可击】',
            picked.length === 2 && !picked.includes(peach.id) && !picked.includes(negate.id),
            { picked, peach: peach.id, negate: negate.id })
        const res: any = handleRespond(s, AI_PLAYER_ID, { cardIds: picked } as any)
        check('佛宗：人工/AI 交付置牌后进入武将牌堆',
            !(res && 'error' in res) && (owner.zerongFozongCards ?? []).length === 2
            && owner.hand.length === 7,
            { res, pile: owner.zerongFozongCards?.length, hand: owner.hand.length })
    } else {
        check('佛宗 AI：置牌优先低价值牌，保留【桃】与【无懈可击】', false, '缺置牌窗口')
        check('佛宗：人工/AI 交付置牌后进入武将牌堆', false, '缺置牌窗口')
    }
}

// 3. 残肆：手动选目标窗口保留；AI 优先手牌少的敌人
{
    const s = prep(['zerong', 'zhenji', 'guojia'], ['caocao', 'sunquan', 'liubei'], 126003)
    const owner = s.generals[0]
    owner.hp = 2
    owner.zerongCansiUsedTurn = undefined
    s.turnSerial = 126003
    s.pendingResponseQueue = []
    s.generals[3].hand = []
    s.generals[4].hand = [card('cs-e4a', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('cs-e4b', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.generals[5].hand = [card('cs-e5', BasicCardName.DODGE, CardSuit.CLUB, 2)]
    const trig = maybeCansiPrep(s, owner)
    const ask = findPending(s, 'zerong_cansi_target')
    check('残肆：准备阶段进入人工选择目标窗口（不自动定目标）',
        trig === true && !!ask
        && Array.isArray(ask.context?.candidateIndices)
        && ask.context.candidateIndices.includes(4),
        { trig, ask: ask?.context })

    const targetPayload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'zerong_cansi_target', candidateIndices: [1, 2, 3, 4, 5],
        zerong_cansi_owner: 0,
    } as any, 0, targetPayload)
    check('残肆 AI：优先选择手牌最少的敌人 3 号（难以响应【杀】【决斗】【火攻】）',
        targetPayload.targetIndex === 3, targetPayload)
}

// 4. 佛宗选项：队友拿牌并让笮融回血，敌人选择令其失去体力
{
    const s = prep(['zerong', 'zhenji', 'guojia'], ['caocao', 'sunquan', 'liubei'], 126004)
    const allyPayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zerong_fozong_choose', zerong_fozong_owner: 0,
        options: [{ action: 'gain', label: '获得其中一张牌并令其回复1点体力' },
            { action: 'loseHp', label: '令其失去1点体力' }],
    } as any, 1, allyPayload)
    check('佛宗选项 AI：己方角色选择获得牌并令笮融回血',
        allyPayload.action === 'gain', allyPayload)

    const foePayload: any = {}
    respondSkillActivateConfirm(s, HUMAN_PLAYER_ID, {
        skillId: 'zerong_fozong_choose', zerong_fozong_owner: 0,
        options: [{ action: 'gain', label: '获得其中一张牌并令其回复1点体力' },
            { action: 'loseHp', label: '令其失去1点体力' }],
    } as any, 3, foePayload)
    check('佛宗选项 AI：敌方角色选择令笮融失去 1 点体力',
        foePayload.action === 'loseHp', foePayload)
}

finishChecks('brawl-offense-64')