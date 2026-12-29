/**
 * 第九十九批：界曹节【守玺】【惠民】权威文本与攻略内化：
 * 修复前：守玺要求弃置与来袭牌同名的牌（权威文本为包含伤害牌的若干张手牌）；
 *         选牌 AI 只按最低价值取牌可能不含伤害牌；惠民未接入出牌阶段主动报价与选满目标。
 * 修复后：守玺认任意伤害牌、AI 优先弃最低价值伤害牌；惠民先压手牌≤体力再报价并选满合法目标。
 */
import {
    BasicCardName, CardSuit, Faction, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import {
    handleRespond, handleUseSkill,
} from '../../src/engine/game-actions'
import { applyCardTargetedHooks } from '../../src/engine/rule-hooks'
import { respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { listPlayOptions } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[第九十九批：界曹节【守玺】【惠民】]')

function prep(seed: number) {
    const s = build(['caocao', 'guojia', 'machao'], ['caojie_jie', 'huatuo', 'sunquan'], seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.log = []
    s.deck = Array.from({ length: 8 }, (_, i) =>
        card(`cj-deck-${i}`, BasicCardName.DODGE, CardSuit.DIAMOND, i + 2))
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
        g.equip = {} as any
        g.skillsUsedThisTurn = []
    }
    return s
}

// 1. 权威文本：包含任意伤害牌即可，不要求与来袭牌同名
{
    const s = prep(139001)
    const self = s.generals[0]
    const foe = s.generals[3]
    self.hand = [
        card('sx1-duel', TrickCardName.DUEL, CardSuit.SPADE, 7),
        card('sx1-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('sx1-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    applyCardTargetedHooks(s, foe, card('sx1-inc', BasicCardName.ATTACK, CardSuit.CLUB, 8), [self])
    const ask: any = findPending(s, 'caojie_jie_shouxi')
    check('守玺：来袭杀但手里只有决斗（异名伤害牌）也可发动', !!ask, ask?.context)
}

// 2. 守玺选牌 AI：必须选到伤害牌，即使低价值闪/桃在候选池里
{
    const s = prep(139002)
    const self = s.generals[0]
    self.hand = [
        card('sx2-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('sx2-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('sx2-atk', BasicCardName.ATTACK, CardSuit.SPADE, 9),
    ]
    const payload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'caojie_jie_shouxi_pick', count: 3,
        candidateCardIds: self.hand.map((c) => c.id),
    } as any, 0, payload)
    check('守玺选牌 AI：只弃一张伤害牌触发反伤，不混弃闪/桃',
        JSON.stringify(payload.cardIds) === JSON.stringify(['sx2-atk']), payload)
}

// 3. 守玺确认 AI：手里有可支付的非关键伤害牌时发动；只有唯一关键伤害牌时不硬弃
{
    const s = prep(139003)
    const self = s.generals[0]
    self.hand = [
        card('sx3-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('sx3-atk', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('sx3-atk2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ]
    const p1: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caojie_jie_shouxi',
        options: [{ action: 'confirm', label: '发动守玺' }, { action: 'decline', label: '不发动' }],
    } as any, 0, p1)
    check('守玺确认 AI：有可弃伤害牌时发动反伤', p1.action === 'confirm', p1)

    const s2 = prep(139004)
    s2.generals[0].hand = [card('sx4-only', BasicCardName.ATTACK, CardSuit.SPADE, 10)]
    const p2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'caojie_jie_shouxi',
        options: [{ action: 'confirm', label: '发动守玺' }, { action: 'decline', label: '不发动' }],
    } as any, 0, p2)
    check('守玺确认 AI：只有唯一伤害牌时不盲目弃掉', p2.action !== 'confirm', p2)
}

// 4. 惠民 AI：手牌已压到≤体力且存在合法其他目标时进入报价
{
    const s = prep(139005)
    s.generals[0].hand = [card('hm1-self', BasicCardName.DODGE, CardSuit.SPADE, 2)]
    s.generals[1].hand = [card('hm1-ally', BasicCardName.DODGE, CardSuit.HEART, 3)]
    const opts = listPlayOptions(s, AI_PLAYER_ID).map((o: any) => String(o.key ?? ''))
    check('惠民 AI：手牌≤体力且有合法目标时报出技能', opts.some((k) => k.includes('caojie_jie_huimin')), opts)
}

// 5. 惠民确认 AI：选满全部合法目标，保留人工选择窗口
{
    const s = prep(139006)
    s.generals[0].hand = [card('hm2-self', BasicCardName.DODGE, CardSuit.SPADE, 2)]
    s.generals[1].hand = []
    s.generals[2].hand = [card('hm2-ally2', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    s.generals[3].hp = 4
    s.generals[3].hand = [1, 2, 3, 4, 5].map((i) =>
        card(`hm2-foe-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 5))
    const payload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caojie_jie_huimin',
        targetCandidates: [1, 2],
        targetSelectOnActivate: true,
        options: [{ action: 'confirm', label: '发动惠民' }, { action: 'decline', label: '不发动' }],
    } as any, 0, payload)
    check('惠民确认 AI：确认并选满全部合法目标',
        payload.action === 'confirm'
        && Array.isArray(payload.targetIndices)
        && payload.targetIndices.length === 2
        && payload.targetIndices.includes(1) && payload.targetIndices.includes(2), payload)
}

// 6. 真实人工窗口仍在：handleUseSkill 后仍产生确认询问，人工可选目标
{
    const s = prep(139007)
    s.generals[0].hand = [card('hm3-self', BasicCardName.DODGE, CardSuit.SPADE, 2)]
    s.generals[1].hand = [card('hm3-ally1', BasicCardName.DODGE, CardSuit.CLUB, 3)]
    handleUseSkill(s, AI_PLAYER_ID, { skillId: 'caojie_jie_huimin' } as any)
    const ask: any = findPending(s, 'caojie_jie_huimin')
    check('惠民：保留人工选目标窗口', !!ask && Array.isArray(ask.context.targetCandidates)
        && ask.context.targetCandidates.includes(1), ask?.context)
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm', targetIndices: [1] } as any)
    check('惠民：人工选目标后发动并摸牌',
        s.generals[0].hand.length === 2 && s.generals[1].hand.length === 2,
        { self: s.generals[0].hand.length, ally: s.generals[1].hand.length })
}

finishChecks('界曹节·守玺/惠民检查')