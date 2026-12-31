/**
 * AI 策略增强 K：ai-respond-branches.ts 响应分支里残留的“固定首项 / 顺位兜底 / 忽略场面”选择修正。
 * 全部用固定种子与固定手牌/装备构造，不依赖随机。
 * 夹具：0/1/2 为冷方（AI_PLAYER_ID，己方），3/4/5 为暖方（敌人），空牌堆、满体力。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, ResponseType,
} from 'sgsoffline-shared'
import { buildMatch as mk, card, check, finishChecks } from '../harness'
import { respondSkillInteractions } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'

/** 3v3 夹具：清空手牌/装备/判定区，满体力。 */
const prep = (seed: number) => {
    const s: any = mk(['caocao', 'guojia', 'huatuo'], ['sunquan', 'zhenji', 'luzhi'], seed)
    s.activeGeneralIndex = 0
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.equip = {} as any; g.judgeZone = []
    }
    return s
}

/** 直接调 respondSkillInteractions，返回 payload。 */
const interact = (s: any, type: ResponseType, ctx: Record<string, unknown>, targetIndex = 0): any => {
    const payload: any = {}
    respondSkillInteractions(s, AI_PLAYER_ID,
        { type, targetGeneralIndex: targetIndex } as any, ctx as any, targetIndex, payload, [], {})
    return payload
}

const slash = (id: string, suit: CardSuit, v: number) =>
    card(id, BasicCardName.ATTACK, suit, v)
const peach = (id: string) => card(id, BasicCardName.PEACH, CardSuit.HEART, 3)
const dodge = (id: string) => card(id, BasicCardName.DODGE, CardSuit.CLUB, 2)
const equip = (id: string, name: EquipmentCardName, slot: EquipSlot, extra: any = {}) =>
    card(id, name, CardSuit.SPADE, 5, CardCategory.EQUIPMENT, { equipSlot: slot, ...extra })

console.log('[策略增强 K：神速选目标按通用集火口径挑敌人]')
{
    // 3 号位满血三手牌敌人，4 号位 1 血空手敌人：盲取座次第 1 个敌人会落到 3 号位，
    // 通用【杀】口径应优先残血空手的 4 号位。
    const s = prep(9701)
    s.generals[3].hand = [slash('ss-f3a', CardSuit.SPADE, 7), slash('ss-f3b', CardSuit.CLUB, 8), slash('ss-f3c', CardSuit.SPADE, 9)]
    s.generals[4].hp = 1
    s.generals[4].hand = []
    const p = interact(s, ResponseType.SKILL_SHENSU_TARGET, {})
    check('神速：优先残血空手敌人（4 号位），不按座次盲取首个敌人',
        p.targetIndex === 4, JSON.stringify(p))
}

console.log('[策略增强 K：神速二弃装备按保留价值挑最不值钱的一件]')
{
    // 手牌里同时有八卦阵（高价防具）与 +1 马（低价，排在后位）：按阵列首项会弃八卦阵，
    // 价值口径应弃最便宜的 +1 马。
    const s = prep(9702)
    const self = s.generals[0]
    self.hand = [
        equip('ss-hand-armor', EquipmentCardName.EIGHT_TRIGRAMS, EquipSlot.ARMOR),
        equip('ss-hand-horse', EquipmentCardName.PLUS_HORSE, EquipSlot.PLUS_HORSE),
    ]
    const p = interact(s, ResponseType.SKILL_SHENSU_EQUIP, {})
    check('神速二：手牌装备优先弃低价 +1 马，不弃高价八卦阵',
        p.cardId === 'ss-hand-horse' && p.action === undefined, JSON.stringify(p))
}
{
    // 手牌无装备：装备区有八卦阵（高价）与 -1 马（低价），应弃 -1 马栏位。
    const s = prep(9703)
    const self = s.generals[0]
    self.hand = [slash('ss-self-slash', CardSuit.SPADE, 7)]
    self.equip = {
        [EquipSlot.ARMOR]: equip('ss-eq-armor', EquipmentCardName.EIGHT_TRIGRAMS, EquipSlot.ARMOR),
        [EquipSlot.MINUS_HORSE]: equip('ss-eq-horse', EquipmentCardName.MINUS_HORSE, EquipSlot.MINUS_HORSE),
    }
    const p = interact(s, ResponseType.SKILL_SHENSU_EQUIP, {})
    check('神速二：装备区兜底弃低价 -1 马栏位，保留高价防具',
        p.action === EquipSlot.MINUS_HORSE && p.cardId === undefined, JSON.stringify(p))
}

console.log('[策略增强 K：麒麟弓（任意装备）按装备价值拆，不按固定栏位顺序]')
{
    // 目标佩青釭剑（武器）+ 八卦阵（高价防具）：固定顺序先拆武器，价值口径应先拆八卦阵。
    const s = prep(9704)
    const foe = s.generals[3]
    foe.equip = {
        [EquipSlot.WEAPON]: equip('kb-foe-sword', EquipmentCardName.QINGGANG_SWORD, EquipSlot.WEAPON, { attackRange: 2 }),
        [EquipSlot.ARMOR]: equip('kb-foe-armor', EquipmentCardName.EIGHT_TRIGRAMS, EquipSlot.ARMOR),
    }
    const p = interact(s, ResponseType.EQUIP_KYLIN_BOW_CHOICE, { targetIndex: 3, anyEquip: true })
    check('麒麟弓任意装备：优先拆高价防具八卦阵，不按武器→防具固定顺序',
        p.action === EquipSlot.ARMOR, JSON.stringify(p))
}

console.log('[策略增强 K：刚烈付牌阈值——两张都是桃/闪时宁可受 1 点伤害]')
{
    // 手牌只有桃 + 闪：两张都是关键防御牌，弃掉比受 1 伤更亏，应选掉血（不产 cardIds）。
    const s = prep(9705)
    s.generals[0].hand = [peach('gl-peach'), dodge('gl-dodge')]
    const p = interact(s, ResponseType.SKILL_GANGLIE_CHOICE, {})
    check('刚烈：桃+闪不交出，选择受 1 点伤害',
        p.cardIds === undefined && p.cardId !== 'discard', JSON.stringify(p))
}
{
    // 对照：两张普通杀仍按原口径弃掉最不值的两张。
    const s = prep(9706)
    s.generals[0].hand = [slash('gl-slash-a', CardSuit.SPADE, 7), slash('gl-slash-b', CardSuit.CLUB, 8)]
    const p = interact(s, ResponseType.SKILL_GANGLIE_CHOICE, {})
    check('刚烈：两张普通杀仍弃牌响应',
        p.cardId === 'discard' && Array.isArray(p.cardIds) && p.cardIds.length === 2, JSON.stringify(p))
}

console.log('[策略增强 K：刚烈选判定目标兼顾残血，不只看手牌数]')
{
    // 3 号位空手满血，4 号位满手牌 1 血：旧口径按手牌少挑 3 号位；新口径应优先残血 4 号位。
    const s = prep(9707)
    s.generals[3].hand = []
    s.generals[4].hp = 1
    s.generals[4].hand = [slash('gl-f4a', CardSuit.SPADE, 7), slash('gl-f4b', CardSuit.CLUB, 8), slash('gl-f4c', CardSuit.SPADE, 9)]
    const p = interact(s, ResponseType.SKILL_GANGLIE_TARGET, { candidateIndices: [3, 4] })
    check('刚烈判定目标：优先 1 血残敌（4 号位），不只挑手牌最少者',
        p.targetIndex === 4, JSON.stringify(p))
}

finishChecks('AI 策略增强 N')
