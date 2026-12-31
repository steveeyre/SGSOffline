/**
 * AI 策略增强 F：技能专属选目标分支的敌我方向与兜底口径。
 *
 * 单机引擎回归检查：npm run check --workspace=client
 * 全部用例使用固定随机种子与固定手牌/装备，失败时退出码非 0。
 * 夹具：0/1/2 为冷方（AI_PLAYER_ID，己方），3/4/5 为暖方（敌人），空牌堆、满体力。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName,
} from 'sgsoffline-shared'
import { buildMatch as mk, card, check, finishChecks } from '../harness'
import { respondChooseTarget } from '../../src/engine/ai-respond-targets'
import { AI_PLAYER_ID } from '../../src/engine/local-match'

/** 3v3 夹具：0/1/2 己方，3/4/5 敌人，空牌堆、手牌清空、满体力。 */
const prep = (seed: number) => {
    const s: any = mk(['caocao', 'guojia', 'huatuo'], ['sunquan', 'zhenji', 'luzhi'], seed)
    s.activeGeneralIndex = 0
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = [] }
    return s
}

const slash = (id: string, suit: CardSuit, v: number) =>
    card(id, BasicCardName.ATTACK, suit, v)
const weapon = (id: string) =>
    card(id, EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT)
const armor = (id: string) =>
    card(id, EquipmentCardName.VINE, CardSuit.CLUB, 2, CardCategory.EQUIPMENT)

/** 直接调选目标分支，返回 payload（targetIndex / targetIndices / action）。 */
const pick = (s: any, skillId: string, candidates: number[], ctx: Record<string, unknown> = {}): any => {
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID,
        { skillId, candidateIndices: candidates, ...ctx } as any, 0, payload)
    return payload
}

console.log('[策略增强 F：解烦（韩当）只挑受益队友]')
{
    // 解烦：被选角色是「摸一张牌」的受益方。原策略首个敌人优先，等于把摸牌机会送给对面。
    // 队友里挑最缺牌者：1 号位一张、2 号位三张。
    const s = prep(9501)
    s.generals[1].hand = [slash('jf1', CardSuit.SPADE, 3)]
    s.generals[2].hand = [slash('jf2a', CardSuit.SPADE, 3), slash('jf2b', CardSuit.SPADE, 4), slash('jf2c', CardSuit.SPADE, 5)]
    const p = pick(s, 'handang_jiefan', [1, 2, 3, 4, 5])
    check('解烦：优先挑手牌最少的队友（1 号位）',
        p.targetIndex === 1, JSON.stringify(p))
}
{
    // 受伤最重的队友优先：1 号位残血、2 号位满血，手牌相同。
    const s = prep(9502)
    s.generals[1].hp = 1
    s.generals[1].hand = [slash('jf1', CardSuit.SPADE, 3)]
    s.generals[2].hand = [slash('jf2', CardSuit.SPADE, 3)]
    const p = pick(s, 'handang_jiefan', [1, 2, 3, 4, 5])
    check('解烦：优先受伤最重的队友（1 号位）',
        p.targetIndex === 1, JSON.stringify(p))
}
{
    // 候选全是敌人时放弃，不把摸牌机会给对面。
    const s = prep(9503)
    const p = pick(s, 'handang_jiefan', [3, 4, 5])
    check('解烦：无队友候选时放弃',
        p.action === 'decline', JSON.stringify(p))
}

console.log('[策略增强 F：火厄分配（糜芳）牌不给敌人]')
{
    // 展示的牌优先收进自己手里。
    const s = prep(9504)
    const p = pick(s, 'mifang_huoe_give', [0, 1, 3])
    check('火厄分配：自己在候选时收下（0 号位）',
        p.targetIndex === 0, JSON.stringify(p))
}
{
    // 自己不在候选（已阵亡）：补给最缺牌的队友，不按座次落到敌人。
    const s = prep(9505)
    s.generals[1].hand = [slash('hm1', CardSuit.SPADE, 3), slash('hm1b', CardSuit.SPADE, 4)]
    s.generals[3].hand = [slash('hm3a', CardSuit.SPADE, 3), slash('hm3b', CardSuit.SPADE, 4), slash('hm3c', CardSuit.SPADE, 5)]
    const p = pick(s, 'mifang_huoe_give', [3, 4, 1])
    check('火厄分配：自己不在候选时给缺牌队友（1 号位）',
        p.targetIndex === 1, JSON.stringify(p))
}
{
    // 候选全是敌人：放弃分配（结算层会把牌留在弃牌堆），不交牌给对面。
    const s = prep(9506)
    const p = pick(s, 'mifang_huoe_give', [3, 4])
    check('火厄分配：无己方候选时放弃',
        p.action === 'decline', JSON.stringify(p))
}

console.log('[策略增强 F：乘变（SP刘备）决斗只指向敌人]')
{
    // 延时拼点后视为决斗，挑手牌最多的敌人；1 号位是队友，不得成为决斗目标。
    const s = prep(9507)
    s.generals[1].hand = [slash('cb1', CardSuit.SPADE, 3), slash('cb1b', CardSuit.SPADE, 4)]
    s.generals[3].hand = [slash('cb3', CardSuit.SPADE, 3)]
    s.generals[4].hand = [slash('cb4a', CardSuit.SPADE, 3), slash('cb4b', CardSuit.SPADE, 4), slash('cb4c', CardSuit.SPADE, 5)]
    const p = pick(s, 'liubei_sp_chengbian_target', [1, 3, 4])
    check('乘变：挑手牌最多的敌人（4 号位），不指向队友',
        p.targetIndices?.[0] === 4, JSON.stringify(p))
}
{
    // 没有敌人候选：放弃，不把决斗指向队友。
    const s = prep(9508)
    s.generals[1].hand = [slash('cb1', CardSuit.SPADE, 3)]
    s.generals[2].hand = [slash('cb2', CardSuit.SPADE, 3)]
    const p = pick(s, 'liubei_sp_chengbian_target', [1, 2])
    check('乘变：无敌人候选时放弃',
        p.action === 'decline', JSON.stringify(p))
}

console.log('[策略增强 F：稽疑（管辂）拼点只挑敌人]')
{
    // 继续拼点挑手牌最少的敌人；1 号位是队友，不陪拼。
    const s = prep(9509)
    s.generals[1].hand = [slash('jy1', CardSuit.SPADE, 3)]
    s.generals[3].hand = [slash('jy3a', CardSuit.SPADE, 3), slash('jy3b', CardSuit.SPADE, 4), slash('jy3c', CardSuit.SPADE, 5)]
    s.generals[4].hand = [slash('jy4', CardSuit.SPADE, 3)]
    const p = pick(s, 'guanlu_jiyi_target', [1, 3, 4])
    check('稽疑：挑手牌最少的敌人（4 号位），不指向队友',
        p.targetIndices?.[0] === 4, JSON.stringify(p))
}
{
    // 没有敌人候选：直接进入组合，不拿队友陪拼。
    const s = prep(9510)
    s.generals[1].hand = [slash('jy1', CardSuit.SPADE, 3)]
    s.generals[2].hand = [slash('jy2', CardSuit.SPADE, 3)]
    const p = pick(s, 'guanlu_jiyi_target', [1, 2])
    check('稽疑：无敌人候选时放弃',
        p.action === 'decline', JSON.stringify(p))
}

console.log('[策略增强 F：登锋（谋张辽）兜底按装备数排序]')
{
    // 选项1：挑装备最多的敌人；1 号位队友虽有装备也不取。
    const s = prep(9511)
    s.generals[1].equip.weapon = weapon('df1w')
    s.generals[3].equip.weapon = weapon('df3w')
    s.generals[4].equip.weapon = weapon('df4w')
    s.generals[4].equip.armor = armor('df4a')
    const p = pick(s, 'zhangliao_mou_dengfeng_target', [1, 3, 4], { zhangliao_mou_dengfeng_mode: 'equip' })
    check('登锋：选项1挑装备最多的敌人（4 号位）',
        p.targetIndex === 4, JSON.stringify(p))
}
{
    // 背水：兜底同样按装备数排序，不再按座次取首个无装备敌人。
    const s = prep(9512)
    s.generals[3].equip.weapon = undefined
    s.generals[4].equip.weapon = weapon('df4w')
    const p = pick(s, 'zhangliao_mou_dengfeng_target', [3, 4], { zhangliao_mou_dengfeng_mode: 'beishui' })
    check('登锋：背水兜底取装备较多的敌人（4 号位）',
        p.targetIndex === 4, JSON.stringify(p))
}
{
    // 选项2（拿【杀】）目标无关：仍只落敌人，不指向队友。
    const s = prep(9513)
    const p = pick(s, 'zhangliao_mou_dengfeng_target', [1, 3], { zhangliao_mou_dengfeng_mode: 'slash' })
    check('登锋：选项2目标取敌人（3 号位）',
        p.targetIndex === 3, JSON.stringify(p))
}

console.log('[策略增强 F：辩眉（马伦）敌人优先、队友兜底补缺]')
{
    // 辩眉：优先挑敌人拼点；3 号位与 4 号位都是敌人时按座次取首位。
    const s = prep(9514)
    s.generals[1].hand = [slash('bm1', CardSuit.SPADE, 3), slash('bm1b', CardSuit.SPADE, 4)]
    s.generals[3].hand = [slash('bm3', CardSuit.SPADE, 3)]
    s.generals[4].hand = [slash('bm4a', CardSuit.SPADE, 3), slash('bm4b', CardSuit.SPADE, 4)]
    const p = pick(s, 'malun_bianmei_target', [1, 3, 4])
    check('辩眉：优先挑敌人（3 号位）',
        p.targetIndices?.[0] === 3, JSON.stringify(p))
}
{
    // 没有敌人候选时才挑队友，取手牌最少者。
    const s = prep(9515)
    s.generals[1].hand = [slash('bm1a', CardSuit.SPADE, 3), slash('bm1b', CardSuit.SPADE, 4), slash('bm1c', CardSuit.SPADE, 5)]
    s.generals[2].hand = [slash('bm2', CardSuit.SPADE, 3)]
    const p = pick(s, 'malun_bianmei_target', [1, 2])
    check('辩眉：无敌人时兜底挑缺牌队友（2 号位）',
        p.targetIndices?.[0] === 2, JSON.stringify(p))
}

finishChecks('AI 策略增强 F')
