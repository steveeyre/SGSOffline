/**
 * AI 选牌策略增强 C：交牌 / 付牌分支的保留价值、牌效与敌我关系启发式。
 *
 * 每个根因一条断言：修复前源码分支会给出旧策略（桃/酒被交出、装备被递出去等），
 * 修复后断言通过。直接调用 respondSkillPickCard，固定手牌、不依赖随机。
 */
import { buildMatch as mk, card, check, finishChecks } from '../harness'
import { BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName } from 'sgsoffline-shared'
import { respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'

/** 造一局 3v3 夹具：self=generals[0]（冷方/AI），target=generals[3]（暖方/敌方） */
function setup(selfHand: any[]) {
    const state = mk(['caocao', 'xiahoudun', 'guojia'], ['liubei', 'guanyu', 'zhangfei'], 7)
    state.generals[0].hand = selfHand
    return state
}

function pick(state: any, ctx: any, targetIndex = 0): any[] {
    const payload: any = {}
    respondSkillPickCard(state, AI_PLAYER_ID, ctx, targetIndex, payload)
    return (payload.cardIds as string[]) ?? []
}

// ── 苦肉（界黄盖）：交出桃/酒改为失去 2 点体力，优先交非桃非酒的废牌 ──────────
function kurouCase(hand: any[]) {
    const state = setup(hand)
    return pick(state, {
        skillId: 'huanggai_jie_kurou_give',
        count: 1,
        exactCount: true,
        candidateCardIds: hand.map(c => c.id),
        huanggai_jie_kurou_targetIndex: 3,
    })
}

{
    const hand = [
        card('kr-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('kr-wine', BasicCardName.WINE, CardSuit.SPADE, 2),
        card('kr-slash', BasicCardName.ATTACK, CardSuit.HEART, 7),
    ]
    const ids = kurouCase(hand)
    check('苦肉：不交桃/酒，交出普通杀', ids[0] === 'kr-slash', ids)
}

{
    // 只有桃/酒时也必须交出一张（兜底不拒交），不出现空选
    const hand = [
        card('kr-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('kr-wine', BasicCardName.WINE, CardSuit.SPADE, 2),
    ]
    const ids = kurouCase(hand)
    check('苦肉：只剩桃/酒时兜底交一张', ids.length === 1, ids)
}

// ── 从谏（张绣）：交出装备牌自己摸两张，其他牌只摸一张；低价值装备优先 ────────
{
    const hand = [
        card('cj-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 5, CardCategory.EQUIPMENT, {
            equipSlot: EquipSlot.ARMOR,
        }),
        card('cj-slash', BasicCardName.ATTACK, CardSuit.HEART, 3),
        card('cj-peach', BasicCardName.PEACH, CardSuit.DIAMOND, 9),
    ]
    const state = setup(hand)
    const ids = pick(state, {
        skillId: 'zhangxiu_congjian_give',
        count: 1,
        exactCount: true,
        candidateCardIds: hand.map(c => c.id),
        zhangxiu_congjian_receiverIndex: 3,
    })
    check('从谏：装备牌优先交（摸两张），不再被高保留价值压制', ids[0] === 'cj-armor', ids)
}

// ── 驳龙·给牌（王凌）：目标为敌方时，别把武器装备递过去 ──────────────────────
{
    const hand = [
        card('bl-crossbow', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 6, CardCategory.EQUIPMENT, {
            equipSlot: EquipSlot.WEAPON, attackRange: 1,
        }),
        card('bl-slash', BasicCardName.ATTACK, CardSuit.HEART, 4),
        card('bl-peach', BasicCardName.PEACH, CardSuit.DIAMOND, 9),
    ]
    const state = setup(hand)
    const ids = pick(state, {
        skillId: 'wangling_zu_bolong_give',
        count: 1,
        exactCount: true,
        candidateCardIds: hand.map(c => c.id),
        wangling_zu_bolong_targetIndex: 3,
    })
    check('驳龙·给牌：敌方目标不交武器装备', ids[0] === 'bl-slash', ids)
}

// ── 驳龙·付牌（王凌）：向敌方王凌付牌时，装备牌最后交，先交手里的废牌 ───────
{
    const hand = [
        card('bp-crossbow', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 5, CardCategory.EQUIPMENT, {
            equipSlot: EquipSlot.WEAPON, attackRange: 1,
        }),
        card('bp-slash', BasicCardName.ATTACK, CardSuit.HEART, 3),
        card('bp-peach', BasicCardName.PEACH, CardSuit.DIAMOND, 7),
    ]
    const state = setup(hand)
    // need = owner(generals[3]) 手牌数 = 1
    state.generals[3].hand = [card('owner-slash', BasicCardName.ATTACK, CardSuit.CLUB, 4)]
    const ids = pick(state, {
        skillId: 'wangling_zu_bolong_pay',
        count: 1,
        exactCount: true,
        candidateCardIds: hand.map(c => c.id),
        wangling_zu_bolong_ownerIndex: 3,
    })
    check('驳龙·付牌：向敌方付牌先交废牌、保留装备', ids[0] === 'bp-slash', ids)
}

finishChecks('AI 策略增强 C')
