/**
 * 乱斗池非族系第十六批·防御/肉盾主题（陆郁生 / 界孟获 / 陶谦）
 * 攻略规则见 docs/handbook/generals/ 对应武将卡（攻略整理小节：luyusheng、menghuo_jie、taoqian）。
 */
import {
    BasicCardName, CardCategory, CardSuit, Faction, TurnPhase,
} from 'sgsoffline-shared'
import { respondSkillActivateConfirm } from '../../src/engine/ai-respond/skill-activate-confirm'
import { respondSkillPickCard } from '../../src/engine/ai-respond-skill-pick'
import { maybeCangxinPrevent } from '../../src/engine/game-actions/buzhi-skills'
import { handleRespond } from '../../src/engine/game-actions'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[乱斗池非族系第十六批·防御/肉盾主题（陆郁生/界孟获/陶谦）]')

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

function aiConfirm(s: any, index: number, ctx: any): any {
    const out: any = {}
    respondSkillActivateConfirm(s, s.generals[index].playerId, ctx as any, index, out)
    return out
}

// ── 润微 AI：只帮己方/自己；手牌紧选摸牌，手牌溢出选弃牌 ──
{
    const s = prep(['luyusheng', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9521)
    s.generals[1].hp = 1
    s.generals[1].hand = []
    const low = aiConfirm(s, 0, { skillId: 'luyusheng_runwei', luyusheng_runwei_targetIndex: 1, luyusheng_runwei_ownerIndex: 0 })
    check('润微 AI：缺牌的受伤队友选「摸一张牌」', low.action === 'draw', low)

    s.generals[2].hp = 1
    s.generals[2].hand = [
        card('rw-c1', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('rw-c2', BasicCardName.ATTACK, CardSuit.CLUB, 3),
        card('rw-c3', BasicCardName.ATTACK, CardSuit.CLUB, 4),
    ]
    const overflow = aiConfirm(s, 0, { skillId: 'luyusheng_runwei', luyusheng_runwei_targetIndex: 2, luyusheng_runwei_ownerIndex: 0 })
    check('润微 AI：手牌溢出的受伤队友选「弃一张牌」', overflow.action === 'discard', overflow)

    const enemy = aiConfirm(s, 0, { skillId: 'luyusheng_runwei', luyusheng_runwei_targetIndex: 3, luyusheng_runwei_ownerIndex: 0 })
    check('润微 AI：敌方已受伤角色不帮（放弃发动）', enemy.action === 'decline', enemy)

    // 润微选牌 AI：弃保留价值最低的手牌
    const pickPayload: any = {}
    s.generals[2].hand = [
        card('rw-p1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('rw-p2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    respondSkillPickCard(s, s.generals[2].playerId, {
        skillId: 'luyusheng_runwei_pick', count: 1, minCount: 1, mode: 'discard',
        luyusheng_runwei_targetIndex: 2, luyusheng_runwei_ownerIndex: 0,
    } as any, 2, pickPayload)
    check('润微选牌 AI：优先弃保留价值最低的手牌',
        Array.isArray(pickPayload.cardIds) && pickPayload.cardIds.length === 1
        && s.generals[2].hand.find((c: any) => c.id === pickPayload.cardIds[0])?.name === BasicCardName.ATTACK,
        pickPayload)
}

// ── 揖让 AI：只交给体力上限比自己高的队友，没有则放弃 ──
{
    const s = prep(['taoqian', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9522)
    s.generals[0].hand = [
        card('yr-1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('yr-2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    const bid = card('yr-equip', BasicCardName.ATTACK, CardSuit.CLUB, 9) as any
    bid.category = CardCategory.EQUIPMENT
    s.generals[0].hand.push(bid)
    s.generals[1].maxHp = Math.max(4, s.generals[0].maxHp + 1)
    const ok = aiConfirm(s, 0, {
        skillId: 'taoqian_yirang', targetCandidates: [1, 2, 3, 4, 5],
        taoqian_yirang_owner: 0,
    })
    check('揖让 AI：优先把非基本牌交给体力上限更高的队友',
        ok.action === 'confirm' && Array.isArray(ok.targetIndices) && ok.targetIndices[0] === 1,
        { ok, selfMax: s.generals[0].maxHp, allyMax: s.generals[1].maxHp })

    for (const i of [1, 2, 3, 4, 5]) s.generals[i].maxHp = s.generals[0].maxHp
    const none = aiConfirm(s, 0, {
        skillId: 'taoqian_yirang', targetCandidates: [1, 2, 3, 4, 5],
        taoqian_yirang_owner: 0,
    })
    check('揖让 AI：没有体力上限更高的队友时放弃（不白送牌）', none.action === 'decline', none)
}

// ── 藏心：牌堆底有多张红桃时只弃一张即可防伤，保留其余红桃 ──
{
    const s = prep(['luyusheng', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9523)
    const ly = s.generals[0]
    s.deck = [
        card('cx-d1', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('cx-h1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('cx-h2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    const prevented = maybeCangxinPrevent(s, ly)
    const cxPend = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'luyusheng_cangxin')
    check('藏心：改为人工选牌窗口，由玩家决定弃哪些底牌', prevented && !!cxPend, cxPend?.context)
    const cxAi: any = {}
    if (cxPend) respondSkillPickCard(s, ly.playerId, cxPend.context as any, 0, cxAi)
    check('藏心 AI：只选 1 张红桃即可防止本次伤害', Array.isArray(cxAi.cardIds) && cxAi.cardIds.length === 1 && cxAi.cardIds[0] === 'cx-h1', cxAi)
    if (cxPend) handleRespond(s, ly.playerId, { action: 'confirm', cardIds: cxAi.cardIds } as any)
    check('藏心：弃一张红桃防止伤害且保留其余红桃（不把底牌红桃全弃光）',
        s.deck.length === 2 && s.deck.some(c => c.id === 'cx-h2')
        && s.discard.length === 1 && s.discard[0]?.id === 'cx-h1'
        && s.pendingResponseQueue.length === 0,
        { deck: s.deck.map(c => c.id), discard: s.discard.map(c => c.id), queue: s.pendingResponseQueue.length })
}

finishChecks('乱斗池非族系第十六批·防御/肉盾主题（陆郁生/界孟获/陶谦）')