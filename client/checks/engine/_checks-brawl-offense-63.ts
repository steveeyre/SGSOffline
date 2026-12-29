/**
 * 第八十五批：势贺齐【闪袭】【绮胄】运行期规则与 AI：
 * 修复前：闪袭整阶段只能发动一次（权威文本为每名角色限一次），AI 还被 onceUsed 挡住第二次；
 * 绮胄的目标/选牌窗口虽存在，但缺运行期 AI 目标与选牌分支（AI 只会确认后空转）。
 */
import { BasicCardName, CardSuit, Faction, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { handleUseSkill, handleRespond } from '../../src/engine/game-actions'
import { respondSkillPickCard } from '../../src/engine/ai-respond-skill-pick'
import { respondChooseTarget } from '../../src/engine/ai-respond-branches'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'
import '../../src/engine/local-ai'

console.log('[第八十五批：势贺齐【闪袭】【绮胄】]')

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
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
        g.chained = false; g.usedLimitedSkills = []; g.acquiredSkills = []
        g.kingdomOverride = undefined
        g.heqiShiShanxiPhaseKey = undefined
        g.heqiShiShanxiTargets = []
        g.heqiShiQizhouBonus = false
        g.skillsUsedThisTurn = []
    }
    return s
}

// 1. 闪袭引擎：同阶段可对不同目标各发动一次，同一目标限一次
{
    const s = build(['heqi_shi', 'zhenji', 'guojia'], ['caocao', 'sunquan', 'liubei'], 125001)
    const owner = s.generals[3]
    const c1 = card('sx-y1', BasicCardName.DODGE, CardSuit.HEART, 2)
    const c2 = card('sx-y2', BasicCardName.DODGE, CardSuit.DIAMOND, 3)
    const c3 = card('sx-y3', BasicCardName.DODGE, CardSuit.CLUB, 4)
    for (const c of [c1, c2, c3]) c.yingji = true
    owner.hand = [c1, c2, c3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnSerial = 125001
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []

    const r1: any = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'heqi_shi_shanxi', targetIndices: [0], cardIds: [c1.id],
    } as any)
    check('闪袭引擎：出牌阶段首次指定敌人 A 发动成功',
        !(r1 && 'error' in r1) && (owner.heqiShiShanxiTargets ?? []).includes(0),
        { r1, targets: owner.heqiShiShanxiTargets })
    s.pendingResponseQueue = []

    const r2: any = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'heqi_shi_shanxi', targetIndices: [1], cardIds: [c2.id],
    } as any)
    check('闪袭引擎：同一出牌阶段可对另一名角色 B 再次发动（修复前误判已发动过）',
        !(r2 && 'error' in r2) && (owner.heqiShiShanxiTargets ?? []).includes(1),
        { r2, targets: owner.heqiShiShanxiTargets })
    s.pendingResponseQueue = []

    const r3: any = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'heqi_shi_shanxi', targetIndices: [0], cardIds: [c3.id],
    } as any)
    check('闪袭引擎：对同一名角色 A 本阶段第二次发动被拒绝，且应机牌未被消耗',
        !!r3 && typeof r3 === 'object' && 'error' in r3
        && String(r3.error).includes('该角色') && owner.hand.some((c: any) => c.id === c3.id),
        { r3, hand: owner.hand.map((c: any) => c.id) })
}

// 2. 闪袭 AI：去掉 onceUsed 限制，同阶段换目标连续发动；优先低手牌敌人、保留杀来源应机牌
{
    const s = prep(['heqi_shi', 'zhenji', 'huatuo'], ['caocao', 'sunquan', 'guojia'], 125002)
    const owner = s.generals[0]
    const nonSlash = card('sx-ai-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)
    const slash = card('sx-ai-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    nonSlash.yingji = true
    slash.yingji = true
    owner.hand = [slash, nonSlash]
    s.generals[3].hand = []
    s.generals[4].hand = [card('sx-e4', BasicCardName.DODGE, CardSuit.DIAMOND, 3)]
    s.generals[5].hand = [card('sx-e5a', BasicCardName.DODGE, CardSuit.CLUB, 4),
        card('sx-e5b', BasicCardName.PEACH, CardSuit.HEART, 5)]

    const played1 = aiPlayOne(s, AI_PLAYER_ID)
    check('闪袭 AI：优先用非【杀】应机牌，先打手牌最少的敌人 3 号',
        played1 === true
        && (owner.heqiShiShanxiTargets ?? []).includes(3)
        && owner.hand.some((c: any) => c.id === slash.id && c.yingji),
        { played1, targets: owner.heqiShiShanxiTargets, hand: owner.hand.map((c: any) => c.id) })
    s.pendingResponseQueue = []

    const played2 = aiPlayOne(s, AI_PLAYER_ID)
    check('闪袭 AI：同阶段可再对下一位敌人 4 号发动（不再被 onceUsed 挡住）',
        played2 === true
        && (owner.heqiShiShanxiTargets ?? []).includes(4)
        && (owner.heqiShiShanxiTargets ?? []).length === 2
        && owner.hand.length === 0,
        { played2, targets: owner.heqiShiShanxiTargets, hand: owner.hand.map((c: any) => c.id) })
}

// 3. 绮胄：人工目标/选牌窗口保留，AI 补目标与选牌（敌优先标【杀】/高价值，己方标低价值）
{
    const s = prep(['heqi_shi', 'zhenji', 'huatuo'], ['caocao', 'sunquan', 'guojia'], 125003)
    const owner = s.generals[0]
    const slash = card('qz-e3-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const peach = card('qz-e3-peach', BasicCardName.PEACH, CardSuit.HEART, 8)
    const extra = card('qz-e3-extra', BasicCardName.DODGE, CardSuit.DIAMOND, 2)
    s.generals[3].hand = [slash, peach, extra]
    s.generals[4].hand = [card('qz-e4', BasicCardName.DODGE, CardSuit.CLUB, 3)]
    s.generals[5].hand = []
    s.generals[1].hand = [card('qz-a1-peach', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('qz-a1-dodge', BasicCardName.DODGE, CardSuit.SPADE, 2)]
    owner.hand = [card('qz-owner', BasicCardName.DODGE, CardSuit.HEART, 2)]

    // 人工窗口：确认后仍进入目标选择窗口（不自动替玩家选目标）
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: {
            skillId: 'heqi_shi_qizhou', skillName: '绮胄',
            heqi_shi_qizhou_owner: 0, heqi_shi_qizhou_card_id: 'eq-entered',
        },
    } as any]
    const confirmRes: any = handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
    const targetAsk = findPending(s, 'heqi_shi_qizhou_target')
    check('绮胄：确认后进入人工目标选择窗口（候选含手牌角色，不自动定目标）',
        !(confirmRes && 'error' in confirmRes) && !!targetAsk
        && Array.isArray(targetAsk.context?.candidateIndices)
        && targetAsk.context.candidateIndices.includes(3) && targetAsk.context.candidateIndices.includes(1),
        { confirmRes, context: targetAsk?.context })

    // AI 目标：优先敌方手牌最多者（3 号）
    const targetPayload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, targetAsk!.context, 0, targetPayload)
    check('绮胄 AI：目标优先选择敌方手牌最多的角色（3 号）',
        targetPayload.targetIndex === 3, targetPayload)

    // 人工选牌窗口：确定目标后推入 SKILL_PICK_CARD（不自动标第一张）
    const pickOpenRes: any = handleRespond(s, AI_PLAYER_ID, {
        targetIndex: targetPayload.targetIndex,
    } as any)
    const pickAsk = findPending(s, 'heqi_shi_qizhou_pick')
    check('绮胄：目标确定后进入人工选牌窗口（候选为该角色手牌，不自动标记）',
        !(pickOpenRes && 'error' in pickOpenRes) && !!pickAsk
        && pickAsk.targetGeneralIndex === 0
        && (pickAsk.context?.candidateCardIds ?? []).includes(slash.id)
        && !slash.yingji,
        { pickOpenRes, context: pickAsk?.context, marked: !!slash.yingji })

    // AI 选牌：敌方目标优先标【杀】（触发下次摸牌并弃其杀）
    const pickPayload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, pickAsk!.context, 0, pickPayload)
    check('绮胄 AI：敌方目标优先标记其【杀】（触发下次发动摸两张）',
        pickPayload.cardIds?.[0] === slash.id, pickPayload)
    handleRespond(s, AI_PLAYER_ID, { cardId: pickPayload.cardIds?.[0] } as any)
    check('绮胄：结算后标记生效并记下“下次发动摸两张”',
        slash.yingji === true && owner.heqiShiQizhouBonus === true,
        { slashYingji: slash.yingji, bonus: owner.heqiShiQizhouBonus })

    // 己方目标选牌：只标低价值废牌，不毁队友桃
    const allyPickPayload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'heqi_shi_qizhou_pick', heqi_shi_qizhou_target: 1,
        candidateCardIds: s.generals[1].hand.map((c: any) => c.id),
        count: 1, minCount: 1, exactCount: true,
    } as any, 0, allyPickPayload)
    check('绮胄 AI：己方目标选低价值废牌，不标记队友的【桃】',
        allyPickPayload.cardIds?.[0] === 'qz-a1-dodge', allyPickPayload)
}

finishChecks('brawl-offense-63')