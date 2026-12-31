/**
 * AI 策略增强 L（本批：代价支付取牌 / 斩杀报价名单 / 弃牌上下文口径）。
 * 归属源码：`client/src/engine/local-ai.ts`；全部用固定种子与固定手牌/装备，不依赖随机。
 * 夹具：0/1/2 为冷方（AI_PLAYER_ID，己方），3/4/5 为暖方（HUMAN_PLAYER_ID，己方），空牌堆、满体力。
 *
 * 注：工作区已有并行会话未提交的 `_checks-ai-strategy-l.ts`（平指/挑衅/诛佞/义继目标选择批次），
 * 按边界不动那份切片；本批另用 `_checks-ai-strategy-l2.ts` 落断言。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName,
} from 'sgsoffline-shared'
import { buildMatch as mk, card, check, finishChecks } from '../harness'
import {
    AI_PLAYER_ID, HUMAN_PLAYER_ID,
} from '../../src/engine/local-match'
import {
    discardContext, KILL_OFFER_KEYS, lowestValueCardsWithEquip,
} from '../../src/engine/local-ai'

/** 3v3 夹具：清空手牌/装备/判定区，满体力。 */
const prep = (seed: number) => {
    const s: any = mk(['caocao', 'guojia', 'huatuo'], ['sunquan', 'zhenji', 'luzhi'], seed)
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = []; g.equip = {} as any; g.judgeZone = [] }
    return s
}

const peach = (id: string) => card(id, BasicCardName.PEACH, CardSuit.HEART, 3)
const slash = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, 7)
const weapon = (id: string) => card(id, EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 5,
    CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
const plusHorse = (id: string) => card(id, EquipmentCardName.PLUS_HORSE, CardSuit.CLUB, 4,
    CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE })
const minusHorse = (id: string) => card(id, EquipmentCardName.MINUS_HORSE, CardSuit.CLUB, 4,
    CardCategory.EQUIPMENT, { equipSlot: EquipSlot.MINUS_HORSE })

console.log('[策略增强 L：代价取牌——手牌优先，装备区仅兜底]')
{
    // 手牌两张桃（静态底价最高），装备区一把青釭剑（底价更低）。
    // 旧混池按价值排序会先拿走装备；新手牌优先口径应两张都从手牌出，不动装备栏位。
    const s = prep(9801)
    const g = s.generals[3]
    g.hand = [peach('lp-a1'), peach('lp-a2')]
    g.equip = { [EquipSlot.WEAPON]: weapon('lp-a-w') }
    const ids = lowestValueCardsWithEquip(g, 2)
    check('手牌够两张时不动装备区，两张代价均出自手牌',
        ids.length === 2 && !ids.includes('lp-a-w'), JSON.stringify(ids))
}
{
    // 手牌只剩一张桃，装备区有青釭剑 + 缓良驹：兜底再取一张装备，但手牌必须先出。
    const s = prep(9802)
    const g = s.generals[3]
    g.hand = [peach('lp-b1')]
    g.equip = {
        [EquipSlot.WEAPON]: weapon('lp-b-w'),
        [EquipSlot.PLUS_HORSE]: plusHorse('lp-b-h'),
    }
    const ids = lowestValueCardsWithEquip(g, 2)
    check('手牌不足时装备区兜底，且手牌优先进入代价名单',
        ids.length === 2 && ids.includes('lp-b1') && !ids.includes('lp-b-h'), JSON.stringify(ids))
}
{
    // 手牌为空：两张都从装备区兜底。
    const s = prep(9803)
    const g = s.generals[3]
    g.hand = []
    g.equip = {
        [EquipSlot.WEAPON]: weapon('lp-c-w'),
        [EquipSlot.MINUS_HORSE]: minusHorse('lp-c-h'),
    }
    const ids = lowestValueCardsWithEquip(g, 2)
    check('手牌为空时从装备区兜底取两张', ids.length === 2, JSON.stringify(ids))
}
{
    // 排除名单：被排除的手牌不进代价名单。
    const s = prep(9804)
    const g = s.generals[3]
    g.hand = [peach('lp-d1'), slash('lp-d2')]
    const ids = lowestValueCardsWithEquip(g, 1, ['lp-d1'])
    check('排除名单生效：被排除的桃不被选中', ids[0] === 'lp-d2', JSON.stringify(ids))
}

console.log('[策略增强 L：斩杀报价名单——补齐本回合可造成伤害/爆发的技能键]')
{
    const burst = ['skill:sanyao', 'skill:paiyi', 'skill:yinglue_hp']
    check('散谣 / 排异 / 英略（失体力）已纳入杀伤报价名单',
        burst.every((k) => KILL_OFFER_KEYS.has(k)), [...KILL_OFFER_KEYS].join(','))
}
{
    const nonBurst = ['skill:jiefan', 'skill:gongqi', 'skill:danshou']
    check('解烦（控制）/ 弓骑（自身距离次数前置）/ 胆守（敌友共用混合键）不混入杀伤名单',
        !nonBurst.some((k) => KILL_OFFER_KEYS.has(k)), [...KILL_OFFER_KEYS].join(','))
}

console.log('[策略增强 L：弃牌上下文口径回归——队友短板 / 后位敌人]')
{
    // self=3（暖方）：队友 4、5；敌人 0、1、2 全在其座次之前。
    // 4 号位 1 血但手里有桃（可自救），不计短板；5 号位 2 血空手，计短板。
    const s = prep(9805)
    s.generals[4].hp = 1
    s.generals[4].hand = [peach('lp-e4')]
    s.generals[5].hp = 2
    s.generals[5].hand = []
    const ctx = discardContext(s, HUMAN_PLAYER_ID, 3)
    check('allyShort：残血持桃不计、空手残血队友计 1',
        ctx.allyShort === 1, JSON.stringify(ctx))
}
{
    // 5 号位满血空手：按“空手即短板”口径仍计 1（与弃牌阶段留桃口径一致）。
    const s = prep(9806)
    s.generals[4].hp = 1
    s.generals[4].hand = [peach('lp-f4')]
    s.generals[5].hp = 4
    s.generals[5].hand = []
    const ctx = discardContext(s, HUMAN_PLAYER_ID, 3)
    check('allyShort：满血空手队友按空手口径计 1', ctx.allyShort === 1, JSON.stringify(ctx))
}
{
    // self=1（冷方）：敌人 3、4、5 座次都在后位，enemyRun=3；前位敌人不计。
    const s = prep(9807)
    const ctx = discardContext(s, AI_PLAYER_ID, 1)
    check('enemyRun：只统计座次后位存活敌人（3 名）', ctx.enemyRun === 3, JSON.stringify(ctx))
}

finishChecks('AI 策略增强 L')
