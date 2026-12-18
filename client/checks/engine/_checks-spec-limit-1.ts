/**
 * 限次条款断言·第一批：动态上限/特殊写法里没有现成断言可引用的技能。
 *
 * 成略：文本「转换技，出牌阶段限一次」——转换技走 skillMaxUses 的动态上限（null，无限），
 * 中央阶段护栏不接管，技能自己必须按阶段实例计数；同回合第二个出牌阶段要能再发。
 */
import { BasicCardName, CardSuit, CardType, CardCategory, TurnPhase } from 'sgsoffline-shared'
import { handleUseSkill } from '../../src/engine/game-actions'
import { beginActionPhase } from '../../src/engine/turn-action-phase'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[出牌阶段限次·成略（xuyou_chenglue）]')
{
    const s = build(['xuyou', 'liubei', 'zhangfei'], [], 9101)
    const actor = s.generals[0]
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 9101
    s.activeGeneralIndex = 0
    s.actionPhaseSerial = 1
    s.pendingResponseQueue = []
    s.deck = []
    actor.hand = [
        card('cl-1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('cl-2', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('cl-3', BasicCardName.SLASH, CardSuit.SPADE, 4),
        card('cl-4', BasicCardName.DODGE, CardSuit.CLUB, 5),
    ]
    // 先手：本阶段第一次能发
    const r1 = handleUseSkill(s, actor.playerId, { skillId: 'xuyou_chenglue' } as any)
    const ok1 = !(r1 && 'error' in r1)
    s.pendingResponseQueue = []
    // 同一出牌阶段第二次被拒
    const r2 = handleUseSkill(s, actor.playerId, { skillId: 'xuyou_chenglue' } as any)
    const blocked2 = !!r2 && 'error' in r2 && String(r2.error).includes('本阶段已发动过')
    // 新开一个出牌阶段：次数独立，应可再发一次
    beginActionPhase(s, actor)
    s.pendingResponseQueue = []
    const r3 = handleUseSkill(s, actor.playerId, { skillId: 'xuyou_chenglue' } as any)
    const ok3 = !(r3 && 'error' in r3)
    s.pendingResponseQueue = []
    const r4 = handleUseSkill(s, actor.playerId, { skillId: 'xuyou_chenglue' } as any)
    const blocked4 = !!r4 && 'error' in r4 && String(r4.error).includes('本阶段已发动过')
    check('成略：出牌阶段限一次——同阶段第二次被拒且换出牌阶段后可再发动',
        ok1 && blocked2 && ok3 && blocked4,
        JSON.stringify({ r1, blocked2, r3, blocked4 }))
}
finishChecks('限次条款断言·第一批')