/**
 * SP华佗（灭害）检查：npm run check --workspace=client
 *
 * 灭害的两段：
 *   ①两张牌当无距离、不计入次数限制的刺【杀】——刺【杀】被【闪】抵消后目标还须弃一张手牌；
 *   ②此【杀】结算完毕，流程中正面朝上失去过牌的已受伤角色各摸两张牌并回复 1 点体力。
 * 第二段依赖「谁在这张【杀】的使用流程里失去过牌」，用虚拟牌生成时的手牌/装备快照差集判定。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, ResponseType } from 'sgsoffline-shared'
import { handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { pendingCtx } from '../../src/engine/pending-context'
import { getGeneralById, BRAWL_POOL_IDS } from '../../src/engine/generals'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[SP华佗：灭害]')

const deckOf = (n: number, tag = 'mh') => Array.from({ length: n }, (_, i) =>
    card(`${tag}${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 2))

// ── ①：定义与入池
{
    const def = getGeneralById('huatuo_sp')
    check('SP华佗：体力上限 4', def?.maxHp === 4, def?.maxHp)
    check('SP华佗：登记了灭害', !!def?.skills.some(s => s.id === 'huatuo_sp_miehai'),
        def?.skills.map(s => s.id))
    check('SP华佗：已进乱斗池', BRAWL_POOL_IDS.includes('huatuo_sp'))
}

// ── ②③④：无距离出刺【杀】→ 对方出闪须弃牌 → 结算后给已受伤的失牌者补牌回血
{
    const s: any = build(['huatuo_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'])
    const ht = s.generals[3]
    const cc = s.generals[0]
    s.deck = deckOf(20)
    s.turnSerial = 1
    s.attackUsedThisTurn = 0
    ht.hand = [
        card('mh_a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('mh_b', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ]
    // 曹操已受伤，手里一【闪】一杂牌：出闪后还会因刺【杀】被迫弃一张
    cc.hp = 2
    cc.hand = [
        card('cc_dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('cc_keep', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
    ]
    // 曹操在 0 号位，华佗在 3 号位，距离 3 > 攻击范围 1：能打中说明「无距离限制」生效
    const res: any = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'huatuo_sp_miehai', cardIds: ['mh_a', 'mh_b'], targetIndices: [0],
    } as any)
    check('灭害：距离 3 也能使用', !res?.error, res?.error)
    check('灭害：两张牌进入弃牌堆',
        ht.hand.length === 0 && s.discard.some((c: any) => c.id === 'mh_a') && s.discard.some((c: any) => c.id === 'mh_b'),
        { hand: ht.hand.length, discard: s.discard.map((c: any) => c.id) })
    check('灭害：不计入【杀】的次数', s.attackUsedThisTurn === 0, s.attackUsedThisTurn)

    const dodge = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.DODGE)
    check('灭害：目标进入出【闪】询问', !!dodge, queue(s))
    check('灭害：虚拟牌带刺【杀】标记', pendingCtx(dodge).attackCard?.stab === true,
        pendingCtx(dodge).attackCard)

    handleRespond(s, AI_PLAYER_ID, { cardId: 'cc_dodge' } as any)
    const stab = findPending(s, 'stab_discard')
    check('灭害：出【闪】后仍须弃一张手牌', !!stab, queue(s))
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['cc_keep'] } as any)
    check('灭害：曹操已受伤且流程中失去两张牌 → 摸两张', cc.hand.length === 2, cc.hand.length)
    check('灭害：曹操回复 1 点体力', cc.hp === 3, cc.hp)
    check('灭害：结算后不残留【杀】结算计数', pendingCtx(dodge).attackCard?.__ljPending === undefined,
        pendingCtx(dodge).attackCard?.__ljPending)
}

// ── ⑤：未受伤的失牌者不获得效果
{
    const s: any = build(['huatuo_sp', 'sunquan', 'huatuo'], ['liubei', 'zhenji', 'guojia'])
    const ht = s.generals[3]
    const lb = s.generals[0]
    s.deck = deckOf(20)
    s.turnSerial = 1
    ht.hand = [
        card('mh2_a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('mh2_b', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ]
    lb.hand = [
        card('lb_dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('lb_keep', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'huatuo_sp_miehai', cardIds: ['mh2_a', 'mh2_b'], targetIndices: [0],
    } as any)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'lb_dodge' } as any)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['lb_keep'] } as any)
    check('灭害：未受伤者失去牌也不补牌', lb.hand.length === 0, lb.hand.length)
    check('灭害：未受伤者体力不变', lb.hp === lb.maxHp, { hp: lb.hp, maxHp: lb.maxHp })
}

// ── ⑥：已受伤但没失去牌的受伤者不获得效果（不出闪，硬吃伤害）
{
    const s: any = build(['huatuo_sp', 'sunquan', 'huatuo'], ['liubei', 'zhenji', 'guojia'])
    const ht = s.generals[3]
    const lb = s.generals[0]
    s.deck = deckOf(20)
    s.turnSerial = 1
    ht.hand = [
        card('mh3_a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('mh3_b', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ]
    lb.hp = 2
    lb.hand = []
    handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'huatuo_sp_miehai', cardIds: ['mh3_a', 'mh3_b'], targetIndices: [0],
    } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    check('灭害：硬吃伤害后没有补牌', lb.hand.length === 0, lb.hand.length)
    check('灭害：未失去牌则不回血', lb.hp === 1, lb.hp)
}

// ── ⑦：普通【刺杀】牌不触发灭害（跟踪只在灭害路径建立）
{
    const s: any = build(['huatuo_sp', 'sunquan', 'huatuo'], ['zhenji', 'guojia', 'liubei'])
    const ht = s.generals[3]
    const lb = s.generals[2]
    s.deck = deckOf(20)
    s.turnSerial = 1
    ht.hand = [card('as_card', BasicCardName.ASSASSINATE, CardSuit.SPADE, 7)]
    lb.hp = 2
    lb.hand = [
        card('lb2_dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('lb2_keep', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
    ]
    const res: any = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'as_card', targetIndices: [2] } as any)
    check('刺杀：普通【刺杀】牌可用', !res?.error, res?.error)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'lb2_dodge' } as any)
    check('刺杀：同样要求弃牌', !!findPending(s, 'stab_discard'), queue(s))
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['lb2_keep'] } as any)
    check('刺杀：不是灭害，不补牌', lb.hand.length === 0, lb.hand.length)
    check('刺杀：不是灭害，不回血', lb.hp === 2, lb.hp)
}

// ── ⑧：支付与目标的校验
{
    const s: any = build(['huatuo_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'])
    const ht = s.generals[3]
    s.deck = deckOf(20)
    s.turnSerial = 1
    ht.hand = [card('only_one', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const one: any = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'huatuo_sp_miehai', cardIds: ['only_one'], targetIndices: [0],
    } as any)
    check('灭害：只选一张牌被拒绝', !!one?.error, one?.error)
    check('灭害：被拒绝时牌还在手里', ht.hand.length === 1, ht.hand.length)
}

{
    const s: any = build(['huatuo_sp', 'sunquan', 'huatuo'], ['zhugeliang', 'zhenji', 'guojia'])
    const ht = s.generals[3]
    s.deck = deckOf(20)
    s.turnSerial = 1
    ht.hand = [
        card('mh4_a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('mh4_b', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ]
    s.generals[0].hand = []
    const empty: any = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'huatuo_sp_miehai', cardIds: ['mh4_a', 'mh4_b'], targetIndices: [0],
    } as any)
    check('灭害：空城目标被拒绝', !!empty?.error, empty?.error)
    check('灭害：空城时不动支付的两张牌', ht.hand.length === 2, ht.hand.length)
}

// ── ⑨a：八卦阵判红视为出闪，同样是「被【闪】抵消」，须弃一张手牌
{
    const s: any = build(['huatuo_sp', 'sunquan', 'huatuo'], ['zhenji', 'guojia', 'liubei'])
    const ht = s.generals[3]
    const lb = s.generals[2]
    s.deck = deckOf(20)
    s.turnSerial = 1
    ht.hand = [card('bg_a', BasicCardName.ASSASSINATE, CardSuit.SPADE, 7)]
    lb.hp = 3
    lb.hand = [card('bg_keep', BasicCardName.PEACH, CardSuit.DIAMOND, 4)]
    lb.equip.armor = card('bg_armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'bg_a', targetIndices: [2] } as any)
    const bgAsk = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.DODGE)
    check('刺杀·八卦阵：进入出闪询问（可选八卦阵）', !!bgAsk, queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'eight_trigrams' } as any)
    check('刺杀·八卦阵：判红视为出闪后仍须弃一张手牌', !!findPending(s, 'stab_discard'), queue(s))
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['bg_keep'] } as any)
    check('刺杀·八卦阵：弃牌后【闪】生效，不掉体力', lb.hp === 3, lb.hp)
    check('刺杀·八卦阵：弃牌后无残留询问', s.pendingResponseQueue.length === 0, queue(s))
}

// ── ⑨b：没有手牌可弃时，八卦阵那张【闪】无效，刺【杀】照常造成伤害
{
    const s: any = build(['huatuo_sp', 'sunquan', 'huatuo'], ['zhenji', 'guojia', 'liubei'])
    const ht = s.generals[3]
    const lb = s.generals[2]
    s.deck = deckOf(20)
    s.turnSerial = 1
    ht.hand = [card('bg2_a', BasicCardName.ASSASSINATE, CardSuit.SPADE, 7)]
    lb.hp = 3
    lb.hand = []
    lb.equip.armor = card('bg2_armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'bg2_a', targetIndices: [2] } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'eight_trigrams' } as any)
    check('刺杀·空手八卦阵：不弹弃牌询问', !findPending(s, 'stab_discard'), queue(s))
    check('刺杀·空手八卦阵：此【闪】无效，照常掉体力', lb.hp === 2, lb.hp)
}

// ── ⑩：弃牌是牌面写死的代价，没有「放弃」这个选项
{
    const s: any = build(['huatuo_sp', 'sunquan', 'huatuo'], ['zhenji', 'guojia', 'liubei'])
    const ht = s.generals[3]
    const lb = s.generals[2]
    s.deck = deckOf(20)
    s.turnSerial = 1
    ht.hand = [card('sd_a', BasicCardName.ASSASSINATE, CardSuit.SPADE, 7)]
    lb.hp = 3
    lb.hand = [
        card('sd_dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('sd_keep', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
    ]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sd_a', targetIndices: [2] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardId: 'sd_dodge' } as any)
    const dec: any = handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    check('刺杀：拒绝弃牌被引擎驳回', !!dec?.error, dec?.error)
    check('刺杀：驳回后询问仍在', !!findPending(s, 'stab_discard'), queue(s))
    check('刺杀：驳回后体力未变', lb.hp === 3, lb.hp)
}

finishChecks('SP华佗·灭害检查')
