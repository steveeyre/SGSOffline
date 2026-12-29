/**
 * 第五十九批：谋吕布（无双②加伤期望、利驭决斗目标）与 SP曹髦（助势只给己方主公）。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, Faction, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { predictDuel } from '../../src/engine/ai-forecast'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第五十九批：谋吕布 / SP曹髦]')

function prep(aiIds: string[], enemyIds: string[], seed: number) {
    const s = build(enemyIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.deck = []
    s.log = []
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.equip = {} as any; g.judgeZone = []
        g.chained = false; g.usedLimitedSkills = []; g.acquiredSkills = []
        g.generalPile = []; g.skillsUsedThisTurn = []; g.cardsUsedTurnCount = 0
    }
    return s
}

// ── 谋吕布·无双②：对方无杀时决斗伤害期望 +1；本回合已触发则不再加 ──
{
    const s = prep(['lvbu_mou', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99931)
    const target = s.generals[3] as any
    target.hand = []
    const a = predictDuel(s, AI_PLAYER_ID, 0, target)
    check('无双② AI：谋吕布本回合首次决斗对无杀目标伤害期望多 1 点',
        Math.abs((a.expectedDamage - a.winChance) - 1) < 0.01, a)
    s.generals[0].wushuangBonusTurn = s.turnSerial
    const b = predictDuel(s, AI_PLAYER_ID, 0, target)
    check('无双② AI：本回合已触发过加伤后不再重复计入',
        Math.abs(b.expectedDamage - b.winChance) < 0.01, b)
}

// ── 谋吕布·利驭：由受伤者指定决斗目标时选自己的敌人，不帮谋吕布挑队友 ──
{
    const s = prep(['lvbu_mou', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99932)
    s.generals[1].hand = [card('ly-a1', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    s.generals[4].hand = []
    const p: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'lvbu_mou_liyu_duel', lvbu_mou_liyu_ownerIndex: 0, candidateIndices: [1, 4],
    } as any, 3, p)
    check('利驭决斗目标 AI：受伤敌人选择自己的敌人（谋吕布的队友）去决斗',
        p.targetIndex === 1, p)

    const s2 = prep(['lvbu_mou', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99933)
    s2.generals[4].hand = [
        card('ly2-a', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('ly2-b', BasicCardName.ATTACK, CardSuit.CLUB, 4),
    ]
    const p2: any = {}
    respondChooseTarget(s2, AI_PLAYER_ID, {
        skillId: 'lvbu_mou_liyu_duel', lvbu_mou_liyu_ownerIndex: 0, candidateIndices: [1, 4],
    } as any, 3, p2)
    check('利驭决斗目标 AI：优先选手牌少/断杀的目标而非手牌厚的',
        p2.targetIndex === 1, p2)
}

// ── 谋吕布·利驭：拿牌优先装备；确认只在有装备或可补刀时发动 ──
{
    const s = prep(['lvbu_mou', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99934)
    s.generals[3].hand = [card('ly3-peach', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.generals[3].equip = {
        weapon: card('ly3-weapon', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 2 }),
    } as any
    const p: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'lvbu_mou_liyu_pick', lvbu_liyu_targetIndex: 3, lvbu_mou_liyu_gainCount: 1,
        candidateCardIds: ['ly3-peach', 'ly3-weapon'],
    } as any, 0, p)
    check('利驭拿牌 AI：优先拿敌人装备区武器，不拿【桃】',
        p.cardIds?.length === 1 && p.cardIds[0] === 'ly3-weapon', p)

    const s2 = prep(['lvbu_mou', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99935)
    s2.generals[3].hp = 3
    s2.generals[3].hand = [card('ly4-h', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    const p2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'lvbu_mou_liyu', lvbu_liyu_targetIndex: 3,
    } as any, 0, p2)
    check('利驭确认 AI：目标无装备且未残血时不发动，避免白给对面补牌',
        p2.action !== 'confirm', p2)
}

// ── SP曹髦·助势：魏将回血时只让己方主公摸牌，不给敌方主公送牌 ──
{
    const s = prep(['caomao_sp', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99936)
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caomao_zhushi', caomao_zhushi_lord_index: 0, caomao_zhushi_target_index: 3,
    } as any, 3, p)
    check('助势 AI：回复体力的敌方魏将不给敌方主公发动助势',
        p.action !== 'confirm', p)

    const p2: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caomao_zhushi', caomao_zhushi_lord_index: 0, caomao_zhushi_target_index: 1,
    } as any, 1, p2)
    check('助势 AI：己方魏将回复体力时让己方主公摸牌',
        p2.action === 'confirm', p2)
}

finishChecks('brawl-offense-37')