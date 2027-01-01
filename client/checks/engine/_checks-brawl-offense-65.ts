/**
 * 第八十七批：界张昭张纮【固政】运行期修复与 AI：
 * 修复前：固政只在弃牌阶段触发（其他阶段的弃置漏触发）；AI 一律把点数最低牌还给对方，队友被弃关键牌也不还。
 */
import { BasicCardName, CardSuit, Faction, TurnPhase } from 'sgsoffline-shared'
import { discardCardsOf } from '../../src/engine/game-actions'
import { respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'
import '../../src/engine/local-ai'

console.log('[第八十七批：界张昭张纮【固政】]')

function prep(aiIds: string[], enemyIds: string[], seed: number) {
    const s = build(enemyIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.log = []
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
        g.chained = false; g.usedLimitedSkills = []; g.acquiredSkills = []
        g.kingdomOverride = undefined
        g.guzhengPhaseKey = undefined
        g.skillsUsedThisTurn = []
    }
    return s
}

// 1. 非弃牌阶段（出牌阶段）其他角色一次弃置至少两张牌也应触发固政，且每阶段限一次
{
    const s = prep(['zhangzhaozhanghong_jie', 'zhenji', 'guojia'], ['caocao', 'sunquan', 'liubei'], 127001)
    const giver = s.generals[3]
    giver.hand = [
        card('gz-a1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('gz-a2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    const cards = giver.hand.splice(0, 2)
    s.pendingResponseQueue = []
    discardCardsOf(s, giver, cards)
    const ask = findPending(s, 'zhangzhao_guzheng')
    check('固政：非弃牌阶段其他角色一次弃置两张牌也触发询问（修复前只在弃牌阶段触发）',
        !!ask && ask.targetGeneralIndex === 0
        && ask.context?.zhangzhao_guzheng_giverIndex === 3
        && (ask.context?.zhangzhao_guzheng_cardIds ?? []).length === 2,
        { ask: ask?.context, queue: s.pendingResponseQueue.map((p: any) => p.context?.skillId) })
    check('固政：人工选项窗口保留（每张牌一个 return 选项，不自动替玩家选择）',
        !!ask && Array.isArray(ask.context?.options)
        && ((ask.context.options as any[]).filter((o: any) => o.action !== 'decline')).length === 2
        && (ask.context.options as any[]).filter((o: any) => o.action !== 'decline')
            .every((o: any) => String(o.action).startsWith('return:')),
        ask?.context?.options)

    const giver2 = s.generals[4]
    const more = [
        card('gz-b1', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('gz-b2', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    discardCardsOf(s, giver2, more)
    const asks = s.pendingResponseQueue.filter((p: any) => p.context?.skillId === 'zhangzhao_guzheng')
    check('固政：同一阶段多次弃牌只触发一次（每阶段限一次）',
        asks.length === 1, asks.length)
}

// 2. 弃牌阶段仍由既有显式路径触发（统一弃牌原语不重复入队）
{
    const s = prep(['zhangzhaozhanghong_jie', 'zhenji', 'guojia'], ['caocao', 'sunquan', 'liubei'], 127002)
    const giver = s.generals[3]
    s.turnPhase = TurnPhase.DISCARD
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.pendingResponseQueue = []
    const cards = [
        card('gz-d1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('gz-d2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    discardCardsOf(s, giver, cards)
    check('固政：弃牌阶段统一原语跳过钩子，避免与 handleDiscard 显式路径重复入队',
        !findPending(s, 'zhangzhao_guzheng'), s.pendingResponseQueue.map((p: any) => p.context?.skillId))
}

// 3. 固政 AI：队友弃牌把高价值牌还给他；敌人弃牌只还最低价值牌
{
    const s = prep(['zhangzhaozhanghong_jie', 'zhenji', 'guojia'], ['caocao', 'sunquan', 'liubei'], 127003)
    const askCtx = {
        skillId: 'zhangzhao_guzheng',
        zhangzhao_guzheng_orderedIds: ['gz-low', 'gz-high'],
        options: [
            { action: 'return:gz-low', label: '交还低价值牌' },
            { action: 'return:gz-high', label: '交还高价值牌' },
        ],
    }
    const allyPayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        ...askCtx, zhangzhao_guzheng_giverIndex: 1,
    } as any, 0, allyPayload)
    check('固政 AI：队友弃牌时把高价值牌还给他（修复前一律只还最低点牌）',
        allyPayload.action === 'return:gz-high', allyPayload)

    const foePayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        ...askCtx, zhangzhao_guzheng_giverIndex: 3,
    } as any, 0, foePayload)
    check('固政 AI：敌人弃牌时只还最低价值牌，自己留下好牌',
        foePayload.action === 'return:gz-low', foePayload)
}

finishChecks('brawl-offense-65')