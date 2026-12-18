/**
 * 管亥 检查。
 *
 * 覆盖：卸尾把两张手牌置为“饵”并视为使用【杀】（牌数不对时拒绝）、
 * 诱阙的♠“饵”门槛（红心饵不满足）、拼点胜负后没赢者弃掉点数更大的手牌并视为使用【杀】、
 * 以及这张【杀】造成伤害后管亥摸两张牌。
 */
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, TurnPhase } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS } from '../../src/engine/generals'
import { dealDamage, handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { maybeGuanhaiYouqueHit, youqueAvailable } from '../../src/engine/game-actions/guanhai-skills'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[管亥：卸尾 / 诱阙]')
{
    check('管亥在乱斗池', BRAWL_POOL_IDS.includes('guanhai'))
    const s = build(['guanhai', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2101)
    s.pendingResponseQueue = []
    s.turnSerial = 3
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = [
        card('gh1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('gh2', BasicCardName.ATTACK, CardSuit.CLUB, 4),
    ]
    const gh = s.generals[3]
    // 视为使用【杀】按距离结算：给管亥一把长武器
    gh.equip[EquipSlot.WEAPON] = card('gh-bow', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 9 })
    gh.hand = [
        card('gh3', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('gh4', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        card('gh5', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    const oneCard = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'guanhai_xiewan', cardIds: ['gh3'] } as any)
    check('卸尾：只给一张牌时拒绝', !!oneCard?.error, oneCard?.error)
    const used = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'guanhai_xiewan', cardIds: ['gh3', 'gh4'] } as any)
    check('卸尾：两张手牌置为“饵”', (gh.erCards ?? []).length === 2 && gh.hand.length === 1,
        [(gh.erCards ?? []).length, gh.hand.length])
    check('卸尾：进入选目标', !used && !!findPending(s, 'guanhai_xiewan_target'), used)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('卸尾：视为使用【杀】并排上响应', s.pendingResponseQueue.length > 0, s.pendingResponseQueue.length)
    s.pendingResponseQueue = []

    // 诱阙：需要♠“饵”
    const s2 = build(['guanhai', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2102)
    s2.pendingResponseQueue = []
    s2.turnSerial = 4
    s2.turnPhase = TurnPhase.ACTION
    s2.activeGeneralIndex = 3
    const gh2 = s2.generals[3]
    gh2.equip[EquipSlot.WEAPON] = card('gh-bow2', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 9 })
    gh2.erCards = [card('er1', BasicCardName.DODGE, CardSuit.HEART, 4)]
    check('诱阙：红心“饵”不满足♠门槛', youqueAvailable(gh2) === false && !!handleUseSkill(
        s2, HUMAN_PLAYER_ID, { skillId: 'guanhai_youque' } as any)?.error, true)
    gh2.erCards = [
        card('er2', BasicCardName.ATTACK, CardSuit.SPADE, 12),
        card('er3', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ]
    check('诱阙：有♠“饵”时可用', youqueAvailable(gh2) === true, true)
    const foe = s2.generals[0]
    // 没赢的一方要视为对赢家使用【杀】，同样按距离结算
    foe.equip[EquipSlot.WEAPON] = card('gh-bow3', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 9 })
    foe.hand = [
        card('fh1', BasicCardName.ATTACK, CardSuit.SPADE, 13),
        card('fh2', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('fh3', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    const yq = handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'guanhai_youque' } as any)
    check('诱阙：进入选目标', !yq && !!findPending(s2, 'guanhai_youque_target'), yq)
    handleRespond(s2, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const yqPick = findPending(s2, 'guanhai_youque_pick')
    check('诱阙：对方拼点的牌由对方自己选（不是引擎代选）',
        !!yqPick && ((yqPick.context as any).candidateCardIds ?? []).includes('fh2'), queue(s2))
    handleRespond(s2, AI_PLAYER_ID, { cardIds: ['fh2'] } as any)
    check('诱阙：用掉点数最小的“饵”', (gh2.erCards ?? []).length === 1, (gh2.erCards ?? []).length)
    check('诱阙：对方被弃掉点数更大的手牌',
        foe.hand.every(c => (c.value ?? 0) <= 3) || foe.hand.length === 0,
        foe.hand.map(c => c.value))
    check('诱阙：视为使用【杀】（排上响应）', s2.pendingResponseQueue.length > 0, s2.pendingResponseQueue.length)
    s2.pendingResponseQueue = []

    // 诱阙命中后管亥摸两张
    const s3 = build(['guanhai', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2103)
    s3.turnSerial = 5
    s3.deck = [
        card('gh6', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('gh7', BasicCardName.ATTACK, CardSuit.CLUB, 7),
    ]
    const gh3 = s3.generals[3]
    const handBefore = gh3.hand.length
    gh3.youqueSlashIds = ['gh-slash']
    dealDamage(s3, s3.generals[1], s3.generals[2], 1, 'gh-slash')
    maybeGuanhaiYouqueHit(s3, 'gh-slash')
    check('诱阙：此【杀】造成伤害后摸两张', gh3.hand.length === handBefore + 2,
        [handBefore, gh3.hand.length])
}

finishChecks('管亥')
