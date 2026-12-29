/**
 * 第八十一批：大乔 / 界大乔【流离】
 * - 未被集火且攻击范围内没有敌人时，也可转给卖血/仁王盾/藤甲队友；
 * - 转移目标优先卖血/防具收益，不转给残血普通队友。
 */
import { BasicCardName, CardSuit, CardCategory, EquipmentCardName, EquipSlot, Faction, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { respondSkillActivateConfirm, respondSkillInteractions } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第八十一批：大乔 / 界大乔 流离]')

function prep(aiIds: string[], humanIds: string[], seed: number) {
    const s = build(humanIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.deck = []
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = []; g.equip = {} as any; g.judgeZone = [] }
    return s
}
const slash = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, 8)
const cheap = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, 7)
const armorCard = (id: string, name: EquipmentCardName) => card(id, name, CardSuit.SPADE, 2,
    CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })

// 1. 大乔未被集火、攻击范围内无敌人，但有卖血队友：可把杀转给队友
{
    const s = prep(['daqiao', 'guojia', 'sunquan'], ['caocao', 'zhenji', 'machao'], 141001)
    s.generals[0].hand = [cheap('ll_cheap')]
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'daqiao_liuli', attackerIndex: 3, attackCard: slash('ll_slash'), requiredDodges: 1,
    } as any, 0, p)
    check('流离：未被集火但范围内有卖血队友时也转给队友',
        p.action === 'confirm' && p.cardId === 'll_cheap', p)
}

// 2. 大乔未被集火、攻击范围内无敌人，队友有仁王盾：可转给防具队友
{
    const s = prep(['daqiao', 'sunquan', 'liubei'], ['caocao', 'zhenji', 'machao'], 141002)
    s.generals[0].hand = [cheap('ll_cheap2')]
    s.generals[1].equip.armor = armorCard('ll_nioh', EquipmentCardName.NIOH_SHIELD)
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'daqiao_liuli', attackerIndex: 3, attackCard: slash('ll_slash2'), requiredDodges: 1,
    } as any, 0, p)
    check('流离：未被集火但范围内有仁王盾队友时转给防具队友',
        p.action === 'confirm' && p.cardId === 'll_cheap2', p)
}

// 3. 流离转移目标：候选都是队友时优先卖血/防具，不选残血普通队友
{
    const s = prep(['daqiao', 'guojia', 'sunquan'], ['caocao', 'zhenji', 'machao'], 141003)
    s.generals[1].hp = 3
    s.generals[2].hp = 2
    const pending: any = {
        type: ResponseType.SKILL_LIULI_REDIRECT,
        targetGeneralIndex: 0,
        context: { skillId: 'daqiao_liuli', candidateIndices: [1, 2] },
    }
    const p: any = {}
    respondSkillInteractions(s, AI_PLAYER_ID, pending, pending.context, 0, p, [], {})
    check('流离转移目标：候选都是队友时优先卖血队友，不按残血普通队友排序',
        p.targetIndex === 1, p)
}

// 4. 流离转移目标：只有残血普通队友时放弃，不把伤害丢给残血队友
{
    const s = prep(['daqiao', 'sunquan', 'liubei'], ['caocao', 'zhenji', 'machao'], 141004)
    s.generals[1].hp = 1
    const pending: any = {
        type: ResponseType.SKILL_LIULI_REDIRECT,
        targetGeneralIndex: 0,
        context: { skillId: 'daqiao_liuli', candidateIndices: [1] },
    }
    const p: any = {}
    respondSkillInteractions(s, AI_PLAYER_ID, pending, pending.context, 0, p, [], {})
    check('流离转移目标：只剩残血普通队友时放弃', p.action === 'decline' && p.targetIndex === undefined, p)
}

finishChecks('brawl-offense-59')