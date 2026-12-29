/**
 * 第九十五批：闪司马懿【蜕骨】目标 AI 对齐攻略：
 * 修复前：蜕骨目标只看敌人装备数量，忽略“优先帮己方装备流（孙尚香/凌统/二张）拿回装备重启”的用法；
 * 修复后：己方装备联动技能优先，其次敌人装备压制。
 */
import { BasicCardName, CardSuit, Faction, TurnPhase } from 'sgsoffline-shared'
import { respondChooseTarget } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第九十五批：闪司马懿【蜕骨】]')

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
    }
    return s
}

// 1. 蜕骨目标 AI：己方装备流孙尚香（枭姬）与敌人曹操各 1 件装备时选队友
{
    const s = prep(['simayi_shan', 'sunshangxiang', 'huatuo'], ['caocao', 'guojia', 'machao'], 135001)
    s.generals[1].equip = { weapon: card('tg1-a', BasicCardName.ATTACK, CardSuit.SPADE, 7) } as any
    s.generals[3].equip = { weapon: card('tg1-b', BasicCardName.ATTACK, CardSuit.CLUB, 8) } as any
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'simayi_shan_tuigu_target', candidateIndices: [1, 3],
    } as any, 0, payload)
    check('蜕骨目标 AI：优先己方装备流孙尚香（index1）而非敌人曹操（index3）',
        payload.targetIndex === 1, payload)
}

// 2. 蜕骨目标 AI：己方装备流即使敌人装备更多，仍优先帮队友重启装备
{
    const s = prep(['simayi_shan', 'sunshangxiang', 'huatuo'], ['caocao', 'guojia', 'machao'], 135002)
    s.generals[1].equip = { weapon: card('tg2-a', BasicCardName.ATTACK, CardSuit.SPADE, 7) } as any
    s.generals[3].equip = {
        weapon: card('tg2-b', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        armor: card('tg2-c', BasicCardName.DODGE, CardSuit.HEART, 10),
    } as any
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'simayi_shan_tuigu_target', candidateIndices: [1, 3],
    } as any, 0, payload)
    check('蜕骨目标 AI：己方装备联动价值高于敌人多一件装备', payload.targetIndex === 1, payload)
}

// 3. 蜕骨目标 AI：己方无装备可联动时，仍优先拆敌人装备最多的目标
{
    const s = prep(['simayi_shan', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'machao'], 135003)
    s.generals[3].equip = { weapon: card('tg3-a', BasicCardName.ATTACK, CardSuit.SPADE, 7) } as any
    s.generals[4].equip = {
        weapon: card('tg3-b', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        armor: card('tg3-c', BasicCardName.DODGE, CardSuit.HEART, 10),
    } as any
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'simayi_shan_tuigu_target', candidateIndices: [3, 4],
    } as any, 0, payload)
    check('蜕骨目标 AI：无己方装备流目标时拆敌人装备最多的郭嘉（index4）', payload.targetIndex === 4, payload)
}

finishChecks('乱斗池·闪司马懿（蜕骨）（第九十五批）')