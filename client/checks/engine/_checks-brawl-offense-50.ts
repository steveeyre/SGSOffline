/**
 * 第七十二批：黄权【点虎】敌方候选/AI 集火标记，【谏计】AI 选缺牌/受伤队友。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, Faction, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { respondSkillInteractions } from '../../src/engine/ai-respond-branches'
import { listPlayOptions, runPlayOption } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { runTurnStart } from '../../src/engine/turn-start-phase'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第七十二批：黄权]')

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
        g.hp = g.maxHp
        g.hand = []
        g.equip = {} as any
        g.judgeZone = []
    }
    return s
}

// ── 点虎：候选只包含敌方，不能把队友放进敌方候选 ──
{
    const s = build(['huangquan', 'liubei', 'zhangfei'], ['caocao', 'zhenji', 'guojia'], 132001)
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.TURN_START
    s.turnSerial = 132001
    s.roundSerial = 1
    s.pendingResponseQueue = []
    for (const g of s.generals) { g.dianhuPrompted = false; g.dianhuTargetIndex = undefined }
    runTurnStart(s)
    const ask: any = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_DIANHU_TARGET)
    const cands = [...(ask?.context?.candidateIndices ?? [])].sort((a: number, b: number) => a - b)
    check('点虎：候选只列敌方（0/1/2），不含自己与队友（4/5）', JSON.stringify(cands) === '[0,1,2]', cands)
}

// ── 点虎 AI：优先标记残血、手牌少、被更多己方队友覆盖的敌人，避开重防具目标 ──
{
    const s = prep(['huangquan', 'caocao', 'zhenji'], ['sunquan', 'liubei', 'guojia'], 132002)
    s.generals[3].hand = [card('a', BasicCardName.ATTACK, CardSuit.SPADE, 5), card('b', BasicCardName.DODGE, CardSuit.HEART, 6)]
    s.generals[4].hp = 1
    s.generals[4].hand = []
    s.generals[5].hand = [card('c', BasicCardName.ATTACK, CardSuit.CLUB, 7)]
    const p: any = {}
    respondSkillInteractions(s, AI_PLAYER_ID, {
        type: ResponseType.SKILL_DIANHU_TARGET, targetGeneralIndex: 0,
    } as any, { candidateIndices: [3, 4, 5] } as any, 0, p, [], {})
    check('点虎 AI：优先标记残血且缺牌的敌人，而不是座次最前的满血敌人', p.targetIndex === 4, p)
}

// ── 点虎 AI：给残血高防具敌人降权，转标更易被集火的目标 ──
{
    const s = prep(['huangquan', 'caocao', 'zhenji'], ['sunquan', 'liubei', 'guojia'], 132003)
    s.generals[3].hp = 1
    s.generals[3].equip.armor = card('arm', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }) as any
    s.generals[3].equip.plus_horse = card('ph', EquipmentCardName.PLUS_HORSE, CardSuit.HEART, 5, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE }) as any
    s.generals[4].hp = 2
    s.generals[4].hand = []
    s.generals[5].hp = 3
    const p: any = {}
    respondSkillInteractions(s, AI_PLAYER_ID, {
        type: ResponseType.SKILL_DIANHU_TARGET, targetGeneralIndex: 0,
    } as any, { candidateIndices: [3, 4, 5] } as any, 0, p, [], {})
    check('点虎 AI：避开带防具/+1 马的高防御目标，改标更易命中的残血敌人', p.targetIndex === 4, p)
}

// ── 谏计 AI：优先需要补牌/有伤的队友，不是机械按手牌数最少 ──
{
    const s = prep(['huangquan', 'caocao', 'zhenji'], ['sunquan', 'liubei', 'guojia'], 132004)
    s.generals[1].hand = [card('a1', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    s.generals[2].hand = [card('a2', BasicCardName.ATTACK, CardSuit.CLUB, 6), card('a2b', BasicCardName.DODGE, CardSuit.HEART, 7)]
    s.generals[2].hp = 1
    s.turnPhase = TurnPhase.ACTION
    s.deck = [card('draw-jj', BasicCardName.ATTACK, CardSuit.DIAMOND, 9)]
    const opts = listPlayOptions(s, AI_PLAYER_ID).filter((o) => o.key === 'skill:jianji')
    check('谏计 AI：有队友可补时报价发动', opts.length > 0, opts.map(o => o.key))
    if (opts[0]) runPlayOption(s, AI_PLAYER_ID, opts[0].id)
    check('谏计 AI：优先给残血且手牌偏少的队友，而不是满血手牌更少者',
        s.generals[2].hand.length === 3 && s.generals[1].hand.length === 1,
        { g1: s.generals[1].hand.map(c => c.id), g2: s.generals[2].hand.map(c => c.id) })
}

finishChecks('brawl-offense-50')

