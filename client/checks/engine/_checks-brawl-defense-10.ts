/**
 * 乱斗池非族系第二十一批·防御/团队保护主题（董允 / 闪刘备 / 谋刘璋）
 * 攻略规则见 docs/handbook/annotations/groups/{dongyun,liubei_shan,liuzhang_mou}.json。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import { respondSkillPickCard } from '../../src/engine/ai-respond-skill-pick'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[乱斗池非族系第二十一批·防御/团队保护主题（董允/闪刘备/谋刘璋）]')

function prep(aiIds: string[], enemyIds: string[], seed: number) {
    const s = build(enemyIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.pendingResponseQueue = []
    s.discard = []
    s.log = []
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = [] }
    return s
}

// ── 闪刘备·积善：1血不挡刀；高血只挡致命/关键伤害 ──
{
    const s = prep(['liubei_shan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9561)
    const lb = s.generals[0]
    const ally = s.generals[1]
    const opts = [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }]
    lb.hp = 1
    ally.hp = 4
    const oneHp = pickSkillOption(s, lb as any, AI_PLAYER_ID, 'liubei_shan_jishan',
        opts, { liubei_shan_jishan_targetIndex: 1, liubei_shan_jishan_amount: 1 } as any)
    check('积善 AI：自己1血时不替队友挡刀（避免自己进濒死）', oneHp === 'decline', oneHp)

    lb.hp = 4
    const minor = pickSkillOption(s, lb as any, AI_PLAYER_ID, 'liubei_shan_jishan',
        opts, { liubei_shan_jishan_targetIndex: 1, liubei_shan_jishan_amount: 1 } as any)
    check('积善 AI：队友满血只受1点普通伤害时保留防伤，不随便卖血', minor === 'decline', minor)

    ally.hp = 1
    const lethal = pickSkillOption(s, lb as any, AI_PLAYER_ID, 'liubei_shan_jishan',
        opts, { liubei_shan_jishan_targetIndex: 1, liubei_shan_jishan_amount: 1 } as any)
    check('积善 AI：队友受到致命伤害时发动挡刀', lethal === 'confirm', lethal)
}

// ── 董允·秉正：令目标弃置手牌时由目标本人从手牌中选择，不再自动拿第一张 ──
{
    const s = prep(['dongyun', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9562)
    s.turnSerial = 9562
    const dy = s.generals[0]
    const target = s.generals[1]
    dy.hp = 3
    s.deck = [card('bz-deck1', BasicCardName.DODGE, CardSuit.HEART, 5) as any, card('bz-deck2', BasicCardName.DODGE, CardSuit.HEART, 6) as any]
    dy.hand = [card('bz-d1', BasicCardName.DODGE, CardSuit.HEART, 2) as any]
    target.hp = 3
    target.hand = [
        card('bz-t1', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('bz-t2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('bz-t3', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('bz-t4', BasicCardName.ATTACK, CardSuit.CLUB, 4),
    ] as never
    handleUseSkill(s, dy.playerId, { skillId: 'dongyun_bingzheng', targetIndices: [1] } as any)
    check('秉正：发动后弹出弃牌/摸牌二选一', !!findPending(s, 'dongyun_bingzheng'), queue(s))
    handleRespond(s, dy.playerId, { action: 'discard' } as any)
    check('秉正：令目标弃手牌时弹出人工选牌，不自动弃第一张',
        !!findPending(s, 'dongyun_bingzheng_pick') && target.hand.length === 4,
        { hand: target.hand.length, queue: queue(s) })
    const pickPayload: any = {}
    respondSkillPickCard(s, target.playerId, {
        skillId: 'dongyun_bingzheng_pick', count: 1, mode: 'discard',
        candidateCardIds: ['bz-t1', 'bz-t2', 'bz-t3', 'bz-t4'],
    } as any, 1, pickPayload)
    check('秉正选牌 AI：优先弃保留价值最低的牌',
        Array.isArray(pickPayload.cardIds) && pickPayload.cardIds.length === 1 && !['bz-t1', 'bz-t2'].includes(pickPayload.cardIds[0]), pickPayload)
    handleRespond(s, target.playerId, { cardIds: [pickPayload.cardIds[0]] } as any)
    check('秉正：目标弃牌后手牌等于体力值，董允摸一张并进入交牌询问',
        target.hand.length === 3 && dy.hand.length === 2
        && s.pendingResponseQueue.some((p: any) => String(p.type).toLowerCase().includes('give') && p.context?.skillId === 'dongyun_bingzheng'),
        { th: target.hand.length, dh: dy.hand.length, q: queue(s) })
}


finishChecks('乱斗池非族系第二十一批·防御/团队保护主题（董允/闪刘备/谋刘璋）')
