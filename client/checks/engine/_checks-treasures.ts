/**
 * 宝物牌（装备区第五槽）与界曹操【奸雄】的口径检查。
 *
 * 覆盖：
 * - 玉玺：摸牌阶段多摸一张（`yuxiDrawBonus`）
 * - 六龙骖驾：X=场上点数为 K 的牌数，持有者计算距离 -X、对方计算与他的距离 +X
 * - 定澜夜明珠：每回合首次弃置牌后摸一张，同回合第二次不再摸
 * - 木牛流马：扣置一张手牌（本阶段限一次）、扣置的牌可取回、可连同宝物移交给宝物栏为空的其他角色
 * - 照骨镜：出牌阶段结束时挂询问，候选不含【闪】
 * - 奸雄（界曹操）：只能从「本回合进入弃牌堆」的牌里取一张
 */
import {
    BasicCardName,
    CardCategory,
    CardSuit,
    EquipSlot,
    EquipmentCardName,
    ResponseType,
    TrickCardName,
} from 'sgsoffline-shared'
import { check, finishChecks, card, buildMatch as build, findPending, queue } from '../harness'
import { handleRespond } from '../../src/engine/game-actions'
import { countLiulongKings, getAttackRange } from '../../src/engine/game-state'
import { discardCardsOf, markCentralCard } from '../../src/engine/game-actions/base'
import {
    maybeYuxiZhibi,
    maybeZhaoguMirrorEnd,
    muniuUnderCards,
    useCaseEquipMuniuLiuma,
    yuxiDrawBonus,
} from '../../src/engine/game-actions/treasures'
import { getSkillResponse } from '../../src/engine/skill-registry'
import { HUMAN_PLAYER_ID as HUMAN } from '../../src/engine/local-match'

// ── 玉玺：摸牌阶段的额外一张 ────────────────────────────────
{
    const s = build(['zhenji', 'sunquan', 'huatuo'], ['caocao', 'machao', 'guojia'])
    const holder = s.generals[3]
    check('无宝物时玉玺不加摸牌', yuxiDrawBonus(s, holder) === 0, yuxiDrawBonus(s, holder))
    holder.equip[EquipSlot.TREASURE] = card('yx1', EquipmentCardName.YUXI, CardSuit.CLUB, 1, CardCategory.EQUIPMENT)
    check('装备玉玺后摸牌阶段多摸一张', yuxiDrawBonus(s, holder) === 1, yuxiDrawBonus(s, holder))
    maybeYuxiZhibi(s, holder)
    check('玉玺出牌阶段开始时询问知己知彼', !!findPending(s, 'yuxi_zhibi_target'), queue(s))
}

// ── 六龙骖驾：X=场上 K 牌数，持有者距离 -X ────────────────────
{
    const s = build(['zhenji', 'sunquan', 'huatuo'], ['caocao', 'machao', 'guojia'])
    const holder = s.generals[0]
    const far = s.generals[2]
    const before = getAttackRange(holder, far, s.generals)
    check('六龙骖驾前：距离 2 的对手不在攻击范围内', before.distance === 2 && !before.inRange,
        `dist=${before.distance} range=${before.range}`)
    holder.equip[EquipSlot.TREASURE] = card('ll1', EquipmentCardName.LIULONG_CANJIA, CardSuit.HEART, 13, CardCategory.EQUIPMENT)
    check('六龙骖驾 X 计入自身这张 K', countLiulongKings(s.generals) === 1, countLiulongKings(s.generals))
    const after = getAttackRange(holder, far, s.generals)
    check('六龙骖驾让距离 2 的对手进入攻击范围', after.distance === 1 && after.inRange,
        `dist=${after.distance} range=${after.range}`)
    const reverse = getAttackRange(far, holder, s.generals)
    check('六龙骖驾让对手计算与持有者的距离 +X', reverse.distance === 3,
        `dist=${reverse.distance}`)
}

// ── 定澜夜明珠：每回合首次弃置牌后摸一张 ─────────────────────
{
    const s = build(['zhenji', 'sunquan', 'huatuo'], ['caocao', 'machao', 'guojia'])
    const holder = s.generals[3]
    holder.equip[EquipSlot.TREASURE] = card('dl1', EquipmentCardName.DINGLAN_PEARL, CardSuit.SPADE, 2, CardCategory.EQUIPMENT)
    s.deck = Array.from({ length: 4 }, (_, i) => card('dl-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    // 回合序号必须落成具体值：钩子用「本回合是否已触发」去重，undefined 与未初始化的字段会误判为已触发
    s.turnSerial = 3
    discardCardsOf(s, holder, [card('dl-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)])
    check('定澜夜明珠：本回合首次弃牌后摸一张', holder.hand.length === 1 && s.deck.length === 3,
        `hand=${holder.hand.length} deck=${s.deck.length}`)
    discardCardsOf(s, holder, [card('dl-b', BasicCardName.ATTACK, CardSuit.SPADE, 8)])
    check('定澜夜明珠：同回合第二次弃牌不再摸', holder.hand.length === 1 && s.deck.length === 3,
        `hand=${holder.hand.length} deck=${s.deck.length}`)
}

// ── 木牛流马：扣置 / 取回 / 移交 ──────────────────────────────
{
    const s = build(['zhenji', 'sunquan', 'huatuo'], ['caocao', 'machao', 'guojia'])
    const holder = s.generals[3]
    const mate = s.generals[4]
    holder.equip[EquipSlot.TREASURE] = card('mn1', EquipmentCardName.MUNIU_LIUMA, CardSuit.DIAMOND, 5, CardCategory.EQUIPMENT)
    const stored = card('mn-h1', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    holder.hand = [stored]
    useCaseEquipMuniuLiuma(s, holder, { cardIds: [stored.id] })
    check('木牛流马：扣置一张手牌', muniuUnderCards(holder).length === 1 && holder.hand.length === 0,
        `under=${muniuUnderCards(holder).length} hand=${holder.hand.length}`)
    const again = useCaseEquipMuniuLiuma(s, holder, { cardIds: ['x'] })
    check('木牛流马：本阶段只能扣置一次', !!again && 'error' in again, again)
    useCaseEquipMuniuLiuma(s, holder, {})
    check('木牛流马：取回扣置的牌', holder.hand.length === 1 && muniuUnderCards(holder).length === 0,
        `hand=${holder.hand.length} under=${muniuUnderCards(holder).length}`)
    // 移交：新阶段再扣置一次，把宝物连同其下的牌交给宝物栏为空的其他角色
    holder.muniuPhaseKey = undefined
    useCaseEquipMuniuLiuma(s, holder, { cardIds: [stored.id], targetIndices: [4] })
    check('木牛流马：连同扣置的牌移交给其他角色',
        mate.equip[EquipSlot.TREASURE]?.name === EquipmentCardName.MUNIU_LIUMA
        && muniuUnderCards(mate).length === 1 && !holder.equip[EquipSlot.TREASURE],
        `mate=${mate.equip[EquipSlot.TREASURE]?.name} under=${muniuUnderCards(mate).length}`)
}

// ── 照骨镜：弃牌阶段前的询问，候选不含【闪】 ───────────────────
{
    const s = build(['zhenji', 'sunquan', 'huatuo'], ['caocao', 'machao', 'guojia'])
    const holder = s.generals[3]
    holder.equip[EquipSlot.TREASURE] = card('zg1', EquipmentCardName.ZHAOGU_MIRROR, CardSuit.DIAMOND, 1, CardCategory.EQUIPMENT)
    const peach = card('zg-peach', BasicCardName.PEACH, CardSuit.HEART, 3)
    const dodge = card('zg-dodge', BasicCardName.DODGE, CardSuit.HEART, 4)
    const duel = card('zg-duel', TrickCardName.DUEL, CardSuit.CLUB, 9, CardCategory.TRICK, { trickType: 'instant' })
    holder.hand = [peach, dodge, duel]
    const hung = maybeZhaoguMirrorEnd(s, holder)
    check('照骨镜：出牌阶段结束时挂询问', hung && !!findPending(s, 'zhaogu_mirror'), queue(s))
    handleRespond(s, HUMAN, { action: 'zhaogu_yes' } as never)
    const pick = findPending(s, 'zhaogu_mirror_card')
    const candIds = ((pick?.context ?? {}) as Record<string, unknown>).candidateCardIds as string[] ?? []
    check('照骨镜：候选含基本牌与普通锦囊、不含【闪】',
        candIds.includes(peach.id) && candIds.includes(duel.id) && !candIds.includes(dodge.id),
        candIds)
}

// ── 奸雄（界曹操）：只能取本回合进入弃牌堆的牌 ─────────────────
{
    const s = build(['caocao_jie', 'sunquan', 'huatuo'], ['zhenji', 'machao', 'guojia'])
    const caocao = s.generals[3]
    s.turnSerial = 5
    const stale = card('jx-old', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const fresh = card('jx-new', BasicCardName.DODGE, CardSuit.HEART, 4)
    s.discard = [{ ...stale, discardTurn: 4 } as never, { ...fresh, discardTurn: 5 } as never]
    markCentralCard(s, s.discard[1])
    caocao.hand = []
    const pending = {
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: 3,
        context: { skillId: 'caocao_jie_jianxiong_pick', skillName: '奸雄' },
    }
    s.pendingResponseQueue = [pending as never]
    const handler = getSkillResponse(ResponseType.SKILL_PICK_CARD, 'caocao_jie_jianxiong_pick')
    check('奸雄：登记了选牌应答', !!handler)
    const rejected = handler!(s, caocao, s.pendingResponseQueue[0], { cardIds: [stale.id] } as never)
    check('奸雄：非本回合进入弃牌堆的牌被拒', !!rejected && 'error' in rejected, rejected)
    handleRespond(s, HUMAN, { cardIds: [fresh.id] } as never)
    check('奸雄：取走本回合进入弃牌堆的那张牌',
        caocao.hand.length === 1 && caocao.hand[0].id === fresh.id
        && !s.discard.some((c) => c.id === fresh.id),
        `hand=${caocao.hand.map((c) => c.id)} discard=${s.discard.map((c) => c.id)}`)
}

finishChecks('宝物牌与奸雄检查')
