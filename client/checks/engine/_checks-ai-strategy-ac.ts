/**
 * AI 策略增强 AC：同裳（向宠）目标选择不再因无队友直接放弃。
 *
 * 同裳是「每轮开始时指定一名其他角色」的强制选择：引擎不会接受 decline，
 * 旧实现只在己方里挑、没有队友就放弃，导致整轮每次询问都被驳回。
 * 现改为：优先己方装备最多/最好的队友；没有队友时落到装备最少的候选敌人。
 *
 * 归属源码：client/src/engine/ai-respond-targets.ts（pickTongshangTarget / respondChooseTarget）
 */
import { CardCategory, CardSuit, EquipmentCardName } from 'sgsoffline-shared'
import { buildMatch as mk, card, check, finishChecks } from '../harness'
import { respondChooseTarget } from '../../src/engine/ai-respond-branches'
import { pickTongshangTarget } from '../../src/engine/ai-respond-targets'
import { AI_PLAYER_ID } from '../../src/engine/local-match'

const prep = (seed: number) => {
    // 0/1/2 冷方（AI 方），3/4/5 暖方（敌人）
    const s = mk(['xiangchong', 'guojia', 'huatuo'], ['caocao', 'zhenji', 'luzhi'], seed)
    s.activeGeneralIndex = 0
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = [] }
    return s
}

const weaponOf = (id: string) =>
    card(id, EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT)
const armorOf = (id: string) =>
    card(id, EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT)

const pick = (s: any, candidates: number[]): any => {
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID,
        { skillId: 'xiangchong_tongshang_target', candidateIndices: candidates } as any, 0, payload)
    return payload
}

console.log('[策略增强 AC：同裳目标选择]')
{
    // 有队友时必须选队友：1 号队友双装备，3 号敌人双装备，仍优先 1 号。
    const s = prep(9601)
    s.generals[1].equip.weapon = weaponOf('ts-ally-w')
    s.generals[1].equip.armor = armorOf('ts-ally-a')
    s.generals[3].equip.weapon = weaponOf('ts-foe-w')
    s.generals[3].equip.armor = armorOf('ts-foe-a')
    const payload = pick(s, [1, 3])
    check('同裳：有队友时选装备最多的队友（1 号），不选敌人',
        payload.targetIndex === 1 && payload.action !== 'decline', JSON.stringify(payload))
    check('同裳：pickTongshangTarget 与响应层一致（1 号）',
        pickTongshangTarget(s, AI_PLAYER_ID, [1, 3]) === 1, pickTongshangTarget(s, AI_PLAYER_ID, [1, 3]))
}

{
    // 队友全灭只剩敌人：引擎仍强制选择，不能再 decline；退到装备最少的敌人（5 号空装备）。
    const s = prep(9602)
    s.generals[1].alive = false
    s.generals[2].alive = false
    s.generals[3].equip.weapon = weaponOf('ts-e3-w')
    s.generals[3].equip.armor = armorOf('ts-e3-a')
    s.generals[4].equip.weapon = weaponOf('ts-e4-w')
    const payload = pick(s, [3, 4, 5])
    check('同裳：无队友时不死磕放弃，落到装备最少的候选敌人（5 号）',
        payload.targetIndex === 5 && payload.action !== 'decline', JSON.stringify(payload))
}

{
    // 无队友且敌人都有装备：挑装备价值最低的（4 号单武器 < 3 号双装备）。
    const s = prep(9603)
    s.generals[1].alive = false
    s.generals[2].alive = false
    s.generals[3].equip.weapon = weaponOf('ts-f3-w')
    s.generals[3].equip.armor = armorOf('ts-f3-a')
    s.generals[4].equip.weapon = weaponOf('ts-f4-w')
    const payload = pick(s, [3, 4])
    check('同裳：敌人都有装备时挑装备最少的（4 号）',
        payload.targetIndex === 4, JSON.stringify(payload))
}

finishChecks('AI 策略增强 AC')
