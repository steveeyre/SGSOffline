import { handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { BasicCardName, CardCategory, CardSuit, EquipSlot, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

// 精弓：装备牌当无距离【杀】，伤害改为与目标距离（至多 3）
{
    const s: any = build(['huangzu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 7711)
    const hz = s.generals[3]
    const target = s.generals[0]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    hz.hand = [card('hz-jg-eq', BasicCardName.DODGE, CardSuit.CLUB, 2)]
    hz.hand[0].category = CardCategory.EQUIPMENT
    hz.hand[0].name = 'qinggang_sword' as any
    hz.equip = {} as any
    target.hand = []
    target.hp = target.maxHp
    s.pendingResponseQueue = []
    const used = handleUseSkill(s, hz.playerId, { skillId: 'huangzu_jinggong', cardIds: [], targetIndices: [] } as any)
    check('精弓：先选装备牌', !(used && 'error' in (used as any))
        && !!findPending(s, 'huangzu_jinggong_pick'), JSON.stringify(used ?? null))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['hz-jg-eq'] } as any)
    check('精弓：选目标（无距离限制）', !!findPending(s, 'huangzu_jinggong_target'), queue(s))
    const hpBefore = target.hp
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    check('精弓：装备牌作为【杀】进入弃牌堆', s.discard.some((c: any) => c.id === 'hz-jg-eq'), queue(s))
    handleRespond(s, target.playerId, { action: 'decline' } as any)
    check('精弓：伤害按距离计算且至多 3',
        target.hp === hpBefore - Math.min(3, 3),
        { hpBefore, hpAfter: target.hp, queue: queue(s) })
}

// 骁隽：唯一目标后弃目标半手牌，有同花色则自弃半手牌
{
    const s: any = build(['huangzu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 7712)
    const hz = s.generals[3]
    const target = s.generals[0]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    hz.hp = hz.maxHp
    hz.hand = [
        card('hz-xj-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('hz-xj-a', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('hz-xj-b', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ]
    target.hand = [
        card('hz-xj-t1', BasicCardName.DODGE, CardSuit.SPADE, 4),
        card('hz-xj-t2', BasicCardName.DODGE, CardSuit.SPADE, 8),
    ]
    s.pendingResponseQueue = []
    handleUseCard(s, hz.playerId, { cardId: 'hz-xj-slash', targetIndices: [0] } as any)
    check('骁隽：唯一目标后先询问发动',
        !!findPending(s, 'huangzu_xiaojun'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('骁隽：弃置目标一半手牌',
        target.hand.length === 1 && s.discard.filter((c: any) => c.id.startsWith('hz-xj-t')).length === 1,
        { targetHand: target.hand.map((c: any) => c.id), discard: s.discard.map((c: any) => c.id) })
    const selfPick = findPending(s, 'huangzu_xiaojun_self_pick') as any
    check('骁隽：弃到同花色牌后询问自弃一半手牌',
        selfPick?.type === ResponseType.SKILL_PICK_CARD
        && selfPick.context?.huangzu_xiaojun_selfCount === 1,
        JSON.stringify(selfPick?.context ?? null))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['hz-xj-a'] } as any)
    check('骁隽：自弃一半手牌完成',
        !hz.hand.some((c: any) => c.id === 'hz-xj-a') && hz.hand.some((c: any) => c.id === 'hz-xj-b')
        && s.discard.some((c: any) => c.id === 'hz-xj-a'),
        { hand: hz.hand.map((c: any) => c.id) })
}

finishChecks('黄祖')

