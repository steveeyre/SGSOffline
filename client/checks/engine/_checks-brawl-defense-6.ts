/**
 * 乱斗池非族系第十七批·防御/肉盾主题（王皑 / 兀突骨 / 谋夏侯惇）
 * 攻略规则见 docs/handbook/annotations/groups/{wangai,wutugu,xiahoudun_mou}.json。
 */
import { BasicCardName, CardSuit, Faction, TurnPhase } from 'sgsoffline-shared'
import { respondSkillActivateConfirm } from '../../src/engine/ai-respond/skill-activate-confirm'
import { maybeWangaiQinliEnd } from '../../src/engine/game-actions/wangyun-zu-skills'
import { handleRespond } from '../../src/engine/game-actions'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks, findPending } from '../harness'

console.log('[乱斗池非族系第十七批·防御/肉盾主题（王皑/兀突骨/谋夏侯惇）]')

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

// ── 勤励：每回合结束由王皑选择是否发动；敌方回合询问并可由 AI 确认，自己回合不砸自己 ──
{
    const s = prep(['wangai', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9531)
    const wa = s.generals[0]
    const foe = s.generals[3]
    wa.hand = [card('ql-1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    wa.qinliCardIds = ['ql-1']
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    maybeWangaiQinliEnd(s, foe)
    const ask = findPending(s, 'wangai_qinli_end')
    check('勤励：敌方回合结束时由王皑弹出是否发动询问（不自动弃牌/造成伤害）',
        !!ask && foe.hp === foe.maxHp && wa.hand.length === 1 && wa.hand[0]?.id === 'ql-1',
        { ask: !!ask, hp: foe.hp, hand: wa.hand.map(c => c.id), queue: s.pendingResponseQueue.length })
    const out: any = {}
    if (ask) respondSkillActivateConfirm(s, AI_PLAYER_ID, ask.context as any, 0, out)
    check('勤励 AI：敌方回合结束会发动反击', out.action === 'confirm', out)
    const res: any = ask ? handleRespond(s, wa.playerId, { action: 'confirm' } as any) : { error: 'no-ask' }
    check('勤励：确认后弃置“勤励”牌并对当前回合角色造成1点伤害',
        !(res && 'error' in res) && foe.hp === foe.maxHp - 1 && wa.hand.length === 0
        && !wa.qinliCardIds?.length && s.discard.some(c => c.id === 'ql-1'),
        { res, hp: foe.hp, hand: wa.hand.length, qinli: wa.qinliCardIds, discard: s.discard.map(c => c.id) })

    // 自己回合：仍是问王皑，但 AI 应放弃，不能砸自己
    const s2 = prep(['wangai', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9532)
    const wa2 = s2.generals[0]
    wa2.hand = [card('ql-2', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    wa2.qinliCardIds = ['ql-2']
    s2.activeGeneralIndex = 0
    s2.activePlayerFaction = Faction.COOL
    maybeWangaiQinliEnd(s2, wa2)
    const ownAsk = findPending(s2, 'wangai_qinli_end')
    const ownOut: any = {}
    if (ownAsk) respondSkillActivateConfirm(s2, AI_PLAYER_ID, ownAsk.context as any, 0, ownOut)
    check('勤励 AI：自己回合不发动（不砸自己）', !!ownAsk && ownOut.action === 'decline',
        { ask: !!ownAsk, out: ownOut })
}

// ── 悍勇 AI：残血/缺牌摸两张；体力健康且能收割残血敌人时加伤；不背水 ──
{
    const s = prep(['wutugu', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9533)
    const wg = s.generals[0]
    wg.hp = 1
    wg.hand = [card('hy-1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[3].hp = 1
    const ctx = {
        skillId: 'wutugu_hanyong',
        options: [
            { action: 'draw', label: '摸两张牌' },
            { action: 'damage', label: '令此牌造成的伤害+1' },
            { action: 'beishui', label: '背水：两项都执行并获1枚“燃”' },
        ],
        wutugu_hanyong_cardId: 'hy-card',
        wutugu_hanyong_targetCount: 2,
    }
    const out1: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, ctx as any, 0, out1)
    check('悍勇 AI：残血/缺牌时选择摸两张牌保命（不背水）', out1.action === 'draw', out1)

    wg.hp = wg.maxHp - 1
    wg.hand = [
        card('hy-2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('hy-3', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('hy-4', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    s.generals[3].hp = 2
    const out2: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, ctx as any, 0, out2)
    check('悍勇 AI：体力健康且敌方残血时选择伤害+1收割', out2.action === 'damage', out2)
}

finishChecks('乱斗池非族系第十七批·防御/肉盾主题（王皑/兀突骨/谋夏侯惇）')