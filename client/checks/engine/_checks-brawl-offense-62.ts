/**
 * 势曹真【伺锋】运行期 AI 与结算窗口：
 * 修复前：结束阶段确认与回合末“获得/伤害”选项均无 AI 分支，默认 decline 导致整轮无事发生。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, TurnPhase } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import {
    maybeCaozhenShiSifengEndPhase, maybeCaozhenShiSifengTargetTurnEnd,
} from '../../src/engine/game-actions/brawl-passive-new-skills'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'
import '../../src/engine/local-ai'

console.log('[第八十四批：势曹真【伺锋】]')

// 1. 人工窗口：结束阶段确认 → 扣置三张伺锋 → 目标回合结束选择伤害
{
    const s = build(['caozhen_shi', 'zhenji', 'guojia'], ['caocao', 'sunquan', 'liubei'], 122001)
    const owner = s.generals[3]
    const victim = s.generals[0]
    s.turnSerial = 122001
    s.turnPhase = TurnPhase.TURN_END
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    owner.caozhenShiSifengEndTurn = undefined as any
    victim.caozhenShiSifeng = []
    victim.caozhenShiSifengEndTurn = undefined as any
    victim.hp = 4
    victim.maxHp = 4
    s.deck = [
        card('sf-r', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('sf-b', BasicCardName.DODGE, CardSuit.SPADE, 2),
        card('sf-r2', BasicCardName.ATTACK, CardSuit.DIAMOND, 8),
    ]
    maybeCaozhenShiSifengEndPhase(s, owner)
    const ask = findPending(s, 'caozhen_shi_sifeng')
    check('伺锋：结束阶段弹出确认与目标窗口，不自动替玩家分配',
        !!ask && ask.targetGeneralIndex === 3
        && Array.isArray(ask.context?.targetCandidates)
        && ask.context.targetCandidates.includes(0),
        ask?.context)
    const confirmRes: any = handleRespond(s, 'human', {
        action: 'confirm', targetIndices: [0],
    } as any)
    check('伺锋：人工确认并选目标后，牌堆顶三张扣置到目标武将牌上',
        !(confirmRes && 'error' in confirmRes)
        && (victim.caozhenShiSifeng ?? []).length === 3
        && s.deck.length === 0,
        { confirmRes, stack: victim.caozhenShiSifeng?.map((c: any) => c.id), deck: s.deck.length })

    s.turnSerial = 122002
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.TURN_END
    victim.caozhenShiSifengEndTurn = undefined as any
    maybeCaozhenShiSifengTargetTurnEnd(s)
    const ask2 = findPending(s, 'caozhen_shi_sifeng_turnend')
    check('伺锋：目标回合结束仍有伺锋时弹出获得/伤害选项',
        !!ask2 && (ask2.context?.options ?? []).some((o: any) => o.action === 'damage'),
        ask2?.context)
    const hpBefore = victim.hp
    const choiceRes: any = handleRespond(s, 'human', { action: 'damage' } as any)
    check('伺锋：人工选择伤害后移去剩余伺锋并造成 1 点伤害',
        !(choiceRes && 'error' in choiceRes)
        && victim.hp === hpBefore - 1
        && (victim.caozhenShiSifeng ?? []).length === 0,
        { choiceRes, hp: victim.hp, stack: victim.caozhenShiSifeng })
}

// 2. AI：结束阶段集中给手牌最少的敌人；回合结束按敌我与残血/缺牌选择伤害或收牌
{
    const s = build(['caocao', 'sunquan', 'liubei'], ['caozhen_shi', 'zhenji', 'guojia'], 122003)
    const owner = s.generals[0]
    const foes = [s.generals[3], s.generals[4], s.generals[5]]
    foes[0].hand = [card('f0-a', BasicCardName.DODGE, CardSuit.HEART, 2)]
    foes[1].hand = [card('f1-a', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('f1-b', BasicCardName.ATTACK, CardSuit.CLUB, 3)]
    foes[2].hand = []
    s.deck = [
        card('sf-ai-1', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('sf-ai-2', BasicCardName.DODGE, CardSuit.SPADE, 2),
        card('sf-ai-3', BasicCardName.ATTACK, CardSuit.DIAMOND, 8),
    ]
    const actPayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caozhen_shi_sifeng',
        caozhen_shi_sifeng_owner: 0,
        targetCandidates: [1, 2, 3, 4, 5],
    } as any, 0, actPayload)
    check('伺锋 AI：结束阶段选择发动并把三张伺锋集中给敌人（优先少牌）',
        actPayload.action === 'confirm'
        && Array.isArray(actPayload.targetIndices) && actPayload.targetIndices.length === 1
        && [3, 4, 5].includes(actPayload.targetIndices[0]), actPayload)

    owner.hand = [
        card('oh1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('oh2', BasicCardName.ATTACK, CardSuit.CLUB, 3),
        card('oh3', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('oh4', BasicCardName.PEACH, CardSuit.HEART, 5),
    ]
    const enemyLow: any = {}
    foes[0].hp = 1
    foes[0].caozhenShiSifeng = [card('st1', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caozhen_shi_sifeng_turnend', caozhen_shi_sifeng_owner: 0, caozhen_shi_sifeng_target: 3,
    } as any, 0, enemyLow)
    check('伺锋 AI：敌方 1 血时选择移去伺锋打伤害', enemyLow.action === 'damage', enemyLow)

    const allyGain: any = {}
    s.generals[1].caozhenShiSifeng = [card('st-a1', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caozhen_shi_sifeng_turnend', caozhen_shi_sifeng_owner: 0, caozhen_shi_sifeng_target: 1,
    } as any, 0, allyGain)
    check('伺锋 AI：己方目标选择回收伺锋，不伤害队友', allyGain.action === 'gain', allyGain)

    owner.hand = []
    foes[0].hp = 4
    foes[0].caozhenShiSifeng = [
        card('st2', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('st3', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ]
    const weakGain: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caozhen_shi_sifeng_turnend', caozhen_shi_sifeng_owner: 0, caozhen_shi_sifeng_target: 3,
    } as any, 0, weakGain)
    check('伺锋 AI：自己缺牌时优先回收伺锋过牌', weakGain.action === 'gain', weakGain)
}

finishChecks('brawl-offense-62')