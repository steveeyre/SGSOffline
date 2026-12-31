/**
 * AI 策略增强 X：响应辅助 / 分支里残留的「固定首项 / 忽略牌值或敌我」口径补强。
 *
 * 归属源码：
 *  - client/src/engine/ai-respond-helpers.ts （pickDimengPair 并列 tie-break 加入牌质差）
 *  - client/src/engine/ai-respond-branches.ts （队友联动丢装备时按装备价值取最低，不再固定武器首项）
 *
 * 全部固定种子 / 固定手牌，不依赖随机。直接调 helpers 与 respondSkillInteractions，
 * 夹具由 harness.buildMatch 构造。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, ResponseType,
} from 'sgsoffline-shared'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { pickDimengPair } from '../../src/engine/ai-respond-helpers'
import { respondSkillInteractions } from '../../src/engine/ai-respond-branches'
import { buildMatch as mk, card, check, finishChecks } from '../harness'

const slash = (id: string, suit: CardSuit, v: number) =>
    card(id, BasicCardName.ATTACK, suit, v)
const peach = (id: string, suit: CardSuit, v: number) =>
    card(id, BasicCardName.PEACH, suit, v)
const dodge = (id: string, suit: CardSuit, v: number) =>
    card(id, BasicCardName.DODGE, suit, v)
const equip = (id: string, name: EquipmentCardName, slot: EquipSlot, extra: any = {}) =>
    card(id, name, CardSuit.SPADE, 5, CardCategory.EQUIPMENT, { equipSlot: slot, ...extra })

/** 3v3 夹具：清空手牌/装备/判定区，满体力。 */
const prep = (seed: number) => {
    // buildMatch(humanIds, aiIds)：第二参数（aiIds）落在 0/1/2 冷方位。
    const s: any = mk(['sunquan', 'zhenji', 'luzhi'], ['caocao', 'guojia', 'sunshangxiang'], seed)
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

// ── 缔盟：手牌数差相同时，按双方手牌牌质差 tie-break ──────────────────────────
console.log('[策略增强 X：缔盟目标并列牌质 tie-break]')

{
    // 队友 1 号 1 张杀；敌人 3 号 3 张桃（高价）、4 号 3 张杀（低价）。
    // 手牌数差同为 2：旧口径并列按座次取 3 号；新口径挑牌质差更大的 3 号。
    const allies = [{ g: { hand: [slash('dm-a1', CardSuit.CLUB, 3)] }, index: 1 }]
    const enemies = [
        { g: { hand: [peach('dm-e3a', CardSuit.HEART, 3), peach('dm-e3b', CardSuit.HEART, 5), peach('dm-e3c', CardSuit.HEART, 7)] }, index: 3 },
        { g: { hand: [slash('dm-e4a', CardSuit.CLUB, 3), slash('dm-e4b', CardSuit.CLUB, 5), slash('dm-e4c', CardSuit.CLUB, 7)] }, index: 4 },
    ]
    const pair = pickDimengPair(allies, enemies, 0, 5)
    check('缔盟：同数差时优先牌质差更大的敌人（3 号，桃手）',
        pair?.foe === 3, JSON.stringify(pair))
}

{
    // 敌人 3 号 3 张杀；队友 1 号 1 张桃（高价）、2 号 1 张杀（低价）。
    // 旧口径并列按座次取 1 号；新口径宁愿把牌质差的队友换出去，挑 2 号。
    const allies = [
        { g: { hand: [peach('dm-a1', CardSuit.HEART, 3)] }, index: 1 },
        { g: { hand: [slash('dm-a2', CardSuit.CLUB, 3)] }, index: 2 },
    ]
    const enemies = [
        { g: { hand: [slash('dm-e3a', CardSuit.CLUB, 3), slash('dm-e3b', CardSuit.CLUB, 5), slash('dm-e3c', CardSuit.CLUB, 7)] }, index: 3 },
    ]
    const pair = pickDimengPair(allies, enemies, 0, 5)
    check('缔盟：同数差时优先牌质差的队友（2 号，杀手）',
        pair?.ally === 2, JSON.stringify(pair))
}

{
    // 主口径仍是手牌数差：5 张杀的敌人比 3 张桃的敌人牌数多，数差优先，不被牌质反超。
    const allies = [{ g: { hand: [slash('dm-b1', CardSuit.CLUB, 3)] }, index: 1 }]
    const enemies = [
        { g: { hand: [slash('dm-b3a', CardSuit.CLUB, 3), slash('dm-b3b', CardSuit.CLUB, 5), slash('dm-b3c', CardSuit.CLUB, 7), slash('dm-b3d', CardSuit.CLUB, 8), slash('dm-b3e', CardSuit.CLUB, 9)] }, index: 3 },
        { g: { hand: [peach('dm-b4a', CardSuit.HEART, 3), peach('dm-b4b', CardSuit.HEART, 5), peach('dm-b4c', CardSuit.HEART, 7)] }, index: 4 },
    ]
    const pair = pickDimengPair(allies, enemies, 0, 5)
    check('缔盟：手牌数差仍是主口径（5 张的 3 号），牌质不反超',
        pair?.foe === 3, JSON.stringify(pair))
}

// ── 队友联动丢装备：按装备价值取最低，不再固定武器首项 ─────────────────────────
console.log('[策略增强 X：队友枭姬/联动丢装备取最便宜一件]')

{
    // 队友 2 号孙尚香（枭姬）：仁王盾（90）、+1 马（68）、-1 马（70），无武器。
    // 旧静态顺位 [0] 是防具；新口径挑装备价值最低的 +1 马。
    const s = prep(9821)
    s.generals[2].equip = {
        [EquipSlot.ARMOR]: equip('xy-armor', EquipmentCardName.NIOH_SHIELD, EquipSlot.ARMOR),
        [EquipSlot.PLUS_HORSE]: equip('xy-plus', EquipmentCardName.PLUS_HORSE, EquipSlot.PLUS_HORSE),
        [EquipSlot.MINUS_HORSE]: equip('xy-minus', EquipmentCardName.MINUS_HORSE, EquipSlot.MINUS_HORSE),
    }
    const p = interact(s, ResponseType.TRICK_TARGET_CARD_PICK, { targetIndex: 2, trickType: 'steal' })
    check('枭姬：联动丢装备取价值最低的 +1 马，不固定先丢防具',
        p.action === EquipSlot.PLUS_HORSE, JSON.stringify(p))
}

{
    // 只有武器一件：回归守卫，仍能落到武器栏。
    const s = prep(9822)
    s.generals[2].equip = {
        [EquipSlot.WEAPON]: equip('xy-weapon', EquipmentCardName.QINGGANG_SWORD, EquipSlot.WEAPON, { attackRange: 1 }),
    }
    const p = interact(s, ResponseType.TRICK_TARGET_CARD_PICK, { targetIndex: 2, trickType: 'steal' })
    check('枭姬：单件武器时仍取武器栏',
        p.action === EquipSlot.WEAPON, JSON.stringify(p))
}

finishChecks('AI 策略增强 X')
