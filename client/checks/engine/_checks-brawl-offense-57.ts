/**
 * 第七十九批：界贾诩【乱武】结算后额外【杀】AI 只打敌人，无敌人时放弃，不误伤队友。
 */
import { BasicCardName, CardSuit, Faction, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { respondSkillInteractions } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第七十九批：界贾诩]')

function prep(aiIds: string[], humanIds: string[], seed: number) {
    const s = build(humanIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.deck = []
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = []; g.equip = {} as any; g.judgeZone = [] }
    return s
}
const atk = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, 7)

// 乱武额外杀 AI：候选里只剩队友时放弃，不能把额外杀砍向友方
{
    const s = prep(['jiaxu_jie', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 139001)
    const pending: any = {
        type: ResponseType.SKILL_LUANWU_EXTRA_SLASH,
        targetGeneralIndex: 0,
        context: { skillId: 'jiaxu_luanwu', candidateIndices: [1, 2] },
    }
    const p: any = {}
    respondSkillInteractions(s, AI_PLAYER_ID, pending, pending.context, 0, p, [], {})
    check('乱武额外杀 AI：候选只剩队友时放弃，不误伤队友', p.action === 'decline' && p.targetIndex === undefined, p)
}
// 乱武额外杀 AI：有敌人时优先残血敌人
{
    const s = prep(['jiaxu_jie', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 139002)
    s.generals[3].hp = 2
    s.generals[4].hp = 4
    s.generals[5].hp = 3
    const pending: any = {
        type: ResponseType.SKILL_LUANWU_EXTRA_SLASH,
        targetGeneralIndex: 0,
        context: { skillId: 'jiaxu_luanwu', candidateIndices: [1, 2, 3, 4, 5] },
    }
    const p: any = {}
    respondSkillInteractions(s, AI_PLAYER_ID, pending, pending.context, 0, p, [], {})
    check('乱武额外杀 AI：优先选择残血敌人', p.targetIndex === 3, p)
}
// 乱武额外杀结算：按 AI 目标出杀只弹目标的闪，界贾诩不掉血
{
    const s = prep(['jiaxu_jie', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 139003)
    s.generals[3].hp = 2
    s.generals[4].hp = 4
    s.generals[5].hp = 3
    const pending: any = {
        type: ResponseType.SKILL_LUANWU_EXTRA_SLASH,
        targetGeneralIndex: 0,
        context: { skillId: 'jiaxu_luanwu', candidateIndices: [1, 2, 3, 4, 5] },
    }
    const p: any = {}
    respondSkillInteractions(s, AI_PLAYER_ID, pending, pending.context, 0, p, [], {})
    s.pendingResponseQueue.unshift(pending)
    handleRespond(s, AI_PLAYER_ID, { targetIndex: p.targetIndex })
    const next = s.pendingResponseQueue[0] as any
    check('乱武额外杀结算：目标为残血敌人并进入其闪响应，界贾诩不掉血',
        next?.type === ResponseType.DODGE && next?.targetGeneralIndex === 3 && s.generals[0].hp === s.generals[0].maxHp,
        { nextType: next?.type, nextTarget: next?.targetGeneralIndex, hp: s.generals[0].hp })
}

finishChecks('brawl-offense-57')