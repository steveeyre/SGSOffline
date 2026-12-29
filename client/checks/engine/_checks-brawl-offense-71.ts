/**
 * 第九十三批：SP严夫人（谗逆/匿伏）运行期 AI 与文本契约：
 * 修复前：谗逆 AI 把牌塞给第一个敌人且只给 1 张低价值牌；目标窗口固定取第一个敌人；
 * 谗逆转化决斗确认无视送牌者敌我；决斗目标固定取第一个敌人；
 * 选牌窗口缺 `yanfuren_sp_channi_pick` AI 分支。
 * 修复后：优先把牌交给高爆发/强命队友并至少留 1 张保命牌；敌方送牌时拒绝转化决斗；
 * 决斗目标挑手牌最少/残血敌人；选牌 AI 给出低价值牌至多 3 张。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { listPlayOptions, runPlayOption } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第九十三批：SP严夫人【谗逆/匿伏】]')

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
        g.equip = {} as any
        g.skillsUsedThisTurn = []
        g.lostSkills = []
        g.acquiredSkills = []
    }
    return s
}

// 1. 谗逆 AI：把牌交给高爆发队友吕布（index1），不只给第一个敌人曹操（index3）；且给 2-3 张、保留至少 1 张
{
    const s = prep(['yanfuren_sp', 'lvbu', 'sunquan'], ['caocao', 'guojia', 'machao'], 133001)
    s.generals[0].hand = [
        card('yc1-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('yc1-b', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('yc1-c', BasicCardName.DODGE, CardSuit.HEART, 10),
        card('yc1-d', BasicCardName.PEACH, CardSuit.HEART, 12),
    ] as any
    const opt = listPlayOptions(s, AI_PLAYER_ID).find((o: any) => String(o.key).includes('yanfuren_sp_channi'))
    check('谗逆 AI：存在发动报价', !!opt, listPlayOptions(s, AI_PLAYER_ID).map((o: any) => o.key))
    if (opt) runPlayOption(s, AI_PLAYER_ID, opt.id)
    check('谗逆 AI：牌交给高爆发队友吕布（index1），不塞给第一个敌人曹操',
        s.generals[1].hand.length >= 2 && s.generals[3].hand.length === 0,
        { yanfuren: s.generals[0].hand.length, lvbu: s.generals[1].hand.length, caocao: s.generals[3].hand.length })
    check('谗逆 AI：至少给 2 张（放大摸牌收益）且自己保留至少 1 张保命牌',
        s.generals[1].hand.length >= 2 && s.generals[0].hand.length >= 1,
        { ownerHand: s.generals[0].hand.length, given: s.generals[1].hand.length })
}

// 2. 谗逆目标窗口 AI：候选里同时有敌人与队友时，选高爆发队友吕布（index1）
{
    const s = prep(['yanfuren_sp', 'sunquan', 'lvbu'], ['caocao', 'guojia', 'machao'], 133002)
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'yanfuren_sp_channi_target', candidateIndices: [3, 4, 2, 1],
    } as any, 0, payload)
    check('谗逆目标 AI：选高爆发队友吕布（index2）而非第一个敌人曹操（index3）',
        payload.targetIndex === 2, payload)
}

// 3. 谗逆选牌窗口 AI：给出低价值牌、至多 3 张，保留桃
{
    const s = prep(['yanfuren_sp', 'lvbu', 'sunquan'], ['caocao', 'guojia', 'machao'], 133003)
    s.generals[0].hand = [
        card('yc3-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('yc3-b', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('yc3-c', BasicCardName.DODGE, CardSuit.HEART, 10),
        card('yc3-d', BasicCardName.PEACH, CardSuit.HEART, 12),
    ] as any
    const payload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'yanfuren_sp_channi_pick', count: 4,
        candidateCardIds: s.generals[0].hand.map((c: any) => c.id),
    } as any, 0, payload)
    check('谗逆选牌 AI：给出 1-3 张低价值牌并保留桃',
        Array.isArray(payload.cardIds) && payload.cardIds.length >= 1 && payload.cardIds.length <= 3
        && !payload.cardIds.includes('yc3-d'), payload)
}

// 4. 谗逆转化决斗确认 AI：敌方严夫人送牌时拒绝；队友送牌时使用
{
    const s = prep(['yanfuren_sp', 'lvbu', 'sunquan'], ['caocao', 'guojia', 'machao'], 133004)
    s.generals[1].hand = [card('yc4-b', BasicCardName.ATTACK, CardSuit.SPADE, 9)] as any
    const payEnemy: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yanfuren_sp_channi_duel', yanfuren_sp_channi_owner: 3, yanfuren_sp_channi_count: 2,
    } as any, 1, payEnemy)
    check('谗逆转化确认 AI：敌方严夫人送牌时拒绝', payEnemy.action === 'decline', payEnemy)
    s.generals[3].hand = [card('yc4-e', BasicCardName.ATTACK, CardSuit.SPADE, 9)] as any
    const payAlly: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yanfuren_sp_channi_duel', yanfuren_sp_channi_owner: 0, yanfuren_sp_channi_count: 2,
    } as any, 1, payAlly)
    check('谗逆转化确认 AI：队友严夫人送牌时使用', payAlly.action === 'use', payAlly)
}

// 5. 谗逆决斗目标 AI：候选敌人中选手牌最少/残血的马超（index5, hand0）而非第一个曹操（index3, hand2）
{
    const s = prep(['yanfuren_sp', 'lvbu', 'sunquan'], ['caocao', 'guojia', 'machao'], 133005)
    s.generals[3].hand = [
        card('yc5-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('yc5-b', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ] as any
    s.generals[4].hand = [card('yc5-c', BasicCardName.DODGE, CardSuit.HEART, 10)] as any
    s.generals[5].hand = []
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'yanfuren_sp_channi_duel_target', candidateIndices: [3, 4, 5],
    } as any, 1, payload)
    check('谗逆决斗目标 AI：选手牌最少/残血的马超（index5）而非第一个曹操',
        payload.targetIndex === 5, payload)
}

finishChecks('乱斗池·SP严夫人（谗逆/匿伏）（第九十三批）')