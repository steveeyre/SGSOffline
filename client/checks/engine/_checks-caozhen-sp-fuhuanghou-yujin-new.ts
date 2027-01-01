/**
 * 新武将/改动检查：SP曹真（司敌）、界伏皇后·惴恐、界于禁·镇军。
 */
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, Faction, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'
import { pendingCtx } from '../../src/engine/pending-context'
import { currentPhaseKey } from '../../src/engine/game-actions/base'
import { caozhenSpSidiBlocksCard } from '../../src/engine/game-actions/legal-gates'
import {
    maybeCaozhenSpSidiGameStart, maybeCaozhenSpSidiEndPhase,
    maybeCaozhenSpSidiOtherActionStart, maybeCaozhenSpSidiActionEnd,
} from '../../src/engine/game-actions/caozhen-sp-skills'
import { maybeZhenjunEndPhase } from '../../src/engine/game-actions/yujin-jie-skills'

function stateWith(ids: string[], seed: number): any {
    const s: any = build([ids[0], 'huatuo', 'sunquan'], [ids[1], ids[2], 'caocao'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 1000 + seed
    s.actionPhaseSerial = 0
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 40 }, (_, i) => card(`cz-${seed}-${i}`, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    return s
}
const byId = (s: any, id: string) => { const idx = s.generals.findIndex((g: any) => g.generalId === id); return { g: s.generals[idx], idx } }
const findPending = (s: any, skillId: string, type?: ResponseType) =>
    s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === skillId && (!type || p.type === type))

console.log('[SP曹真·司敌：放置/移去/封色/阶段结束]')
{
    const s: any = stateWith(['caozhen_sp', 'machao', 'zhangfei'], 1901)
    const cz = byId(s, 'caozhen_sp').g
    cz.hand = [
        card('cz-nb', BasicCardName.ATTACK, CardSuit.SPADE, 7, CardCategory.TRICK, { name: '过河拆桥' } as any),
        card('cz-basic', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    maybeCaozhenSpSidiGameStart(s)
    check('司敌：游戏开始时询问是否放置司', !!findPending(s, 'caozhen_sp_sidi', ResponseType.SKILL_ACTIVATE_CONFIRM), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'accept' } as any)
    check('司敌：确认后进入选非基本牌', !!findPending(s, 'caozhen_sp_sidi_pick', ResponseType.SKILL_PICK_CARD), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['cz-nb'] } as any)
    check('司敌：非基本牌置于武将牌上成为司', (cz.generalPile ?? []).length === 1 && !cz.hand.some((c: any) => c.id === 'cz-nb'), queue(s))

    // 结束阶段也可放置
    const s2: any = stateWith(['caozhen_sp', 'machao', 'zhangfei'], 1902)
    const cz2 = byId(s2, 'caozhen_sp').g
    s2.activeGeneralIndex = s2.generals.indexOf(cz2)
    cz2.hand = [card('cz2-nb', BasicCardName.ATTACK, CardSuit.CLUB, 4, CardCategory.TRICK, { name: '过河拆桥' } as any)]
    check('司敌：结束阶段可询问放置司', maybeCaozhenSpSidiEndPhase(s2, cz2) && !!findPending(s2, 'caozhen_sp_sidi'), queue(s2))
}
{
    const s: any = stateWith(['caozhen_sp', 'machao', 'zhangfei'], 1903)
    const cz = byId(s, 'caozhen_sp').g
    const active = s.generals.find((g: any) => g.generalId === 'machao')
    s.activeGeneralIndex = s.generals.indexOf(active)
    active.playerId = HUMAN_PLAYER_ID
    cz.generalPile = [card('cz-s', BasicCardName.ATTACK, CardSuit.SPADE, 8, CardCategory.TRICK, { name: '过河拆桥' } as any)]
    active.hand = [
        card('cz-black', BasicCardName.DODGE, CardSuit.SPADE, 2),
        card('cz-red', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    active.hp = active.maxHp - 1
    const key = currentPhaseKey(s)
    maybeCaozhenSpSidiOtherActionStart(s, active)
    check('司敌：其他角色出牌阶段开始时询问移去司', !!findPending(s, 'caozhen_sp_sidi', ResponseType.SKILL_ACTIVATE_CONFIRM), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'accept' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['cz-s'] } as any)
    check('司敌：移去黑色司后目标本阶段禁黑牌', active.caozhenSpSidiBanColor === 'black' && (cz.generalPile ?? []).length === 0, queue(s))
    check('司敌：黑色牌被禁，红色牌放行', caozhenSpSidiBlocksCard(active, active.hand[0]) && !caozhenSpSidiBlocksCard(active, active.hand[1]), active.caozhenSpSidiBanColor)
    const useRes: any = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'cz-black', targetIndices: [cz.pid ?? 0] } as any)
    check('司敌：封色时使用黑色牌被拒绝', !!useRes?.error && String(useRes.error).includes('司敌'), useRes)

    // 未使用杀/锦囊：阶段结束摸两牌并视为使用杀
    const hand0 = cz.hand.length
    const pause = maybeCaozhenSpSidiActionEnd(s, active)
    check('司敌：未用锦囊则摸两张牌', cz.hand.length === hand0 + 2, cz.hand.length)
    check('司敌：未用杀则视为对目标使用杀', !!findPending(s, 'cz-dodge', ResponseType.DODGE) || s.pendingResponseQueue.some((p: any) => String(p.type).toLowerCase().includes('dodge')), queue(s))
    void pause
    // 阶段结束清理封色
    check('司敌：阶段结束清除封色', !active.caozhenSpSidiBanColor && active.caozhenSpSidiBanPhaseKey === undefined, active.caozhenSpSidiBanColor)
}
{
    const s: any = stateWith(['caozhen_sp', 'machao', 'zhangfei'], 1904)
    const cz = byId(s, 'caozhen_sp').g
    const active = s.generals.find((g: any) => g.generalId === 'machao')
    const key = currentPhaseKey(s)
    active.caozhenSpSidiBanColor = 'red'
    active.caozhenSpSidiBanOwnerIndex = s.generals.indexOf(cz)
    active.caozhenSpSidiBanPhaseKey = key
    active.caozhenSpSidiSlashPhaseKey = key
    active.caozhenSpSidiTrickPhaseKey = key
    const hand0 = cz.hand.length
    const paused = maybeCaozhenSpSidiActionEnd(s, active)
    check('司敌：用过杀与锦囊则既不摸牌也不回头杀', !paused && cz.hand.length === hand0 && s.pendingResponseQueue.length === 0, queue(s))
}

console.log('[界于禁·镇军：结束阶段/装备牌分支/选牌分支]')
{
    const s: any = stateWith(['yujin_jie', 'machao', 'zhangfei'], 1905)
    const yj = byId(s, 'yujin_jie').g
    const target = s.generals.find((g: any) => g.generalId === 'machao')
    s.activeGeneralIndex = s.generals.indexOf(yj)
    target.hp = 3
    target.hand = [
        card('yj-a', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('yj-b', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('yj-c', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('yj-d', BasicCardName.PEACH, CardSuit.HEART, 7),
        card('yj-e', BasicCardName.PEACH, CardSuit.HEART, 8),
    ]
    target.equip = { weapon: undefined, armor: undefined, plusHorse: undefined, minusHorse: undefined, treasure: undefined } as any
    s.turnPhase = TurnPhase.TURN_END
    check('镇军：结束阶段也可询问发动', maybeZhenjunEndPhase(s, yj) && !!findPending(s, 'yujin_jie_zhenjun_ask'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'accept' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [s.generals.indexOf(target)] } as any)
    const zjDiscard = findPending(s, 'yujin_jie_zhenjun_discard')
    check('镇军：由发动者本人选择弃置目标的两张牌（不自动代选）',
        !!zjDiscard && Number((zjDiscard.context as any).count) === 2, queue(s))
    if (zjDiscard) {
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['yj-a', 'yj-c'] } as any)
    }
    check('镇军：无装备牌时出现二选一，且所选手牌被弃置',
        !!findPending(s, 'yujin_jie_zhenjun_mode') && target.hand.length === 3
        && !target.hand.some((c: any) => c.id === 'yj-a' || c.id === 'yj-c'),
        { queue: queue(s), hand: target.hand.map((c: any) => c.id) })
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'endDraw' } as any)
    check('镇军：选第二项该角色立即摸 X 张牌（2张）', target.hand.length === 5, target.hand.length)
}
{
    const s: any = stateWith(['yujin_jie', 'machao', 'zhangfei'], 1906)
    const yj = byId(s, 'yujin_jie').g
    const target = s.generals.find((g: any) => g.generalId === 'machao')
    s.activeGeneralIndex = s.generals.indexOf(yj)
    target.hp = 3
    target.hand = [
        card('yj2-a', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('yj2-b', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('yj2-c', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('yj2-d', BasicCardName.PEACH, CardSuit.HEART, 7),
        card('yj2-e', BasicCardName.PEACH, CardSuit.HEART, 8),
    ]
    target.equip = { weapon: card('yj-eq', BasicCardName.ATTACK, CardSuit.SPADE, 2, CardCategory.EQUIPMENT, { equipSlot: 'weapon' } as any), armor: undefined, plusHorse: undefined, minusHorse: undefined, treasure: undefined } as any
    maybeZhenjunEndPhase(s, yj)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'accept' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [s.generals.indexOf(target)] } as any)
    check('镇军：有装备时选牌窗口同时列出目标装备与手牌',
        !!findPending(s, 'yujin_jie_zhenjun_discard')
        && ((findPending(s, 'yujin_jie_zhenjun_discard')!.context as any).candidateCardIds as string[]).includes('yj-eq'),
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['yj-eq', 'yj2-b'] } as any)
    check('镇军：弃牌含装备牌时不再二选一（所选装备与手牌均被弃置）',
        !findPending(s, 'yujin_jie_zhenjun_mode') && target.hand.length === 4 && !target.equip.weapon
        && !target.hand.some((c: any) => c.id === 'yj2-b'),
        { queue: queue(s), hand: target.hand.map((c: any) => c.id), weapon: target.equip.weapon })
}
{
    const s: any = stateWith(['yujin_jie', 'machao', 'zhangfei'], 1907)
    const yj = byId(s, 'yujin_jie').g
    const target = s.generals.find((g: any) => g.generalId === 'machao')
    s.activeGeneralIndex = s.generals.indexOf(yj)
    yj.hand = [card('yj-own-a', BasicCardName.PEACH, CardSuit.HEART, 2), card('yj-own-b', BasicCardName.PEACH, CardSuit.HEART, 3)]
    target.hp = 2
    target.hand = [
        card('yj3-a', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('yj3-b', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('yj3-c', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    target.equip = { weapon: undefined, armor: undefined, plusHorse: undefined, minusHorse: undefined, treasure: undefined } as any
    maybeZhenjunEndPhase(s, yj)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'accept' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [s.generals.indexOf(target)] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['yj3-b'] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'selfDiscard' } as any)
    check('镇军：选第一项进入自己弃一张牌的选牌', !!findPending(s, 'yujin_jie_zhenjun_selfDiscard'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['yj-own-a'] } as any)
    check('镇军：自己弃置一张牌', yj.hand.length === 1 && !yj.hand.some((c: any) => c.id === 'yj-own-a'), yj.hand.map((c: any) => c.id))
}

finishChecks('SP曹真/界伏皇后/界于禁新检查')