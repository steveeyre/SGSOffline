/**
 * 第六十批：桓阶（清政选项、谏立两次+附带废牌凑清政）与胡烈（传舆确认/选牌/目标、倚投只给己方）。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, Faction, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { listPlayOptions, runPlayOption } from '../../src/engine/local-ai'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第六十批：桓阶 / 胡烈]')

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

// ── 桓阶·清政：残血优先回复、手牌 1 优先摸、装备空先补装备 ──
{
    const s = prep(['huanjie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99951)
    const hj = s.generals[0]
    const opts = [
        { action: 'draw', label: '摸1张牌' },
        { action: 'heal', label: '回复1点体力' },
        { action: 'equip', label: '随机将装备置入装备区' },
    ]
    hj.hp = 1
    hj.hand = [card('qz-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const lowHp = pickSkillOption(s, hj, AI_PLAYER_ID, 'huanjie_qingzheng', opts, { huanjie_qingzheng_x: 1 })
    check('清政 AI：体力 1 时优先选择回复体力',
        lowHp === 'heal', lowHp)

    hj.hp = hj.maxHp
    hj.hand = [card('qz-b', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const oneHand = pickSkillOption(s, hj, AI_PLAYER_ID, 'huanjie_qingzheng', opts, { huanjie_qingzheng_x: 1 })
    check('清政 AI：手牌为 1 时优先选择摸牌',
        oneHand === 'draw', oneHand)

    hj.hand = [
        card('qz-c', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('qz-d', BasicCardName.DODGE, CardSuit.HEART, 8),
    ]
    const noEquip = pickSkillOption(s, hj, AI_PLAYER_ID, 'huanjie_qingzheng', opts, { huanjie_qingzheng_x: 1 })
    check('清政 AI：体力/手牌未卡 1 且装备区为空时优先补装备',
        noEquip === 'equip', noEquip)
}

// ── 桓阶·谏立：阶段内可发动两次，手牌≥3 时附带非防御废牌凑手牌 1 触发清政 ──
{
    const s = prep(['huanjie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99952)
    const hj = s.generals[0]
    s.generals[1].equip = {
        weapon: card('jl-w', EquipmentCardName.ZHANGBA_SPEAR, CardSuit.SPADE, 12, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 3 }),
    } as any
    hj.hand = [
        card('jl-s1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('jl-s2', BasicCardName.ATTACK, CardSuit.CLUB, 3),
        card('jl-j1', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('jl-j2', BasicCardName.ATTACK, CardSuit.DIAMOND, 5),
    ]
    const opts1 = listPlayOptions(s, AI_PLAYER_ID).filter((o) => o.key.includes('huanjie_jianli'))
    check('谏立 AI：出牌阶段可以报价发动谏立',
        opts1.length >= 1, opts1.map((o) => `${o.key}:${o.score}`))
    if (opts1[0]) runPlayOption(s, AI_PLAYER_ID, opts1[0].id)
    const uses1 = hj.skillsUsedThisTurn.filter((id) => id === 'huanjie_jianli').length
    const opts2 = listPlayOptions(s, AI_PLAYER_ID).filter((o) => o.key.includes('huanjie_jianli'))
    check('谏立 AI：第一次发动后仍可报价第二次（每阶段限两次）',
        uses1 === 1 && opts2.length >= 1, { uses1, opts2: opts2.map((o) => o.key) })
    if (opts2[0]) runPlayOption(s, AI_PLAYER_ID, opts2[0].id)
    const uses2 = hj.skillsUsedThisTurn.filter((id) => id === 'huanjie_jianli').length
    const opts3 = listPlayOptions(s, AI_PLAYER_ID).filter((o) => o.key.includes('huanjie_jianli'))
    check('谏立 AI：两次用尽后不再报价',
        uses2 === 2 && opts3.length === 0, { uses2, opts3: opts3.map((o) => o.key) })
}

// ── 胡烈·传舆：确认/选牌/目标/结束目标/移动 ──
{
    const s = prep(['hulie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99953)
    s.generals[0].hand = [
        card('cy-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('cy-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'hulie_chuanyu_start' } as any, 0, p)
    check('传舆 AI：有杀且己方有队友时发动传舆',
        p.action === 'confirm', p)

    const s2 = prep(['hulie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99954)
    s2.generals[0].hand = [
        card('cy2-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('cy2-dodge', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    const p2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, { skillId: 'hulie_chuanyu_start' } as any, 0, p2)
    check('传舆 AI：手里只有桃/闪等防御牌时不发动，避免把防御送出去',
        p2.action !== 'confirm', p2)

    const s3 = prep(['hulie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99955)
    s3.generals[0].hand = [
        card('cy3-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('cy3-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('cy3-draw', TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK),
    ]
    const p3: any = {}
    respondSkillPickCard(s3, AI_PLAYER_ID, {
        skillId: 'hulie_chuanyu_pick', candidateCardIds: ['cy3-peach', 'cy3-slash', 'cy3-draw'],
    } as any, 0, p3)
    check('传舆选牌 AI：优先给容易用出去的【杀】或高质量锦囊，不拿【桃】当舆',
        p3.cardIds?.length === 1 && p3.cardIds[0] !== 'cy3-peach', p3)

    const s4 = prep(['hulie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99956)
    s4.generals[1].hand = []
    s4.generals[2].hand = [
        card('cy4-s1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('cy4-s2', BasicCardName.ATTACK, CardSuit.HEART, 3),
    ]
    s4.generals[2].equip = {
        weapon: card('cy4-w', EquipmentCardName.ZHANGBA_SPEAR, CardSuit.SPADE, 12, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 3 }),
    } as any
    s4.generals[3].hand = [
        card('cy4-e1', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('cy4-e2', BasicCardName.ATTACK, CardSuit.HEART, 5),
    ]
    const p4: any = {}
    respondChooseTarget(s4, AI_PLAYER_ID, {
        skillId: 'hulie_chuanyu_target', candidateIndices: [0, 1, 2, 3],
    } as any, 0, p4)
    check('传舆目标 AI：传给有爆发手牌/武器的己方菜刀，不传给敌人',
        p4.targetIndex === 2, p4)

    s4.generals[3].hp = 2
    s4.generals[4].hp = 1
    s4.generals[5].hp = 2
    const p5: any = {}
    respondChooseTarget(s4, AI_PLAYER_ID, {
        skillId: 'hulie_chuanyu_end_target', candidateIndices: [1, 3, 4, 5],
    } as any, 0, p5)
    check('传舆结束目标 AI：只指定敌人，优先残血目标',
        p5.targetIndex === 4, p5)

    const p6: any = {}
    respondSkillActivateConfirm(s4, AI_PLAYER_ID, {
        skillId: 'hulie_chuanyu_end', hulie_chuanyu_recipients: [2],
    } as any, 0, p6)
    const p7: any = {}
    respondSkillActivateConfirm(s4, AI_PLAYER_ID, {
        skillId: 'hulie_chuanyu_end', hulie_chuanyu_recipients: [],
    } as any, 0, p7)
    check('传舆结束 AI：有拿过舆的队友且场上有敌人时发动，否则放弃',
        p6.action === 'confirm' && p7.action !== 'confirm', { p6, p7 })

    const s5 = prep(['hulie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99957)
    s5.generals[0].hand = [card('cy5-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const pm: any = {}
    respondSkillActivateConfirm(s5, AI_PLAYER_ID, { skillId: 'hulie_chuanyu_move' } as any, 0, pm)
    check('传舆移动 AI：场上有己方未接收过的目标时继续传递',
        pm.action === 'confirm', pm)
}

// ── 胡烈·倚投：只交给己方核心/菜刀，不交给敌人 ──
{
    const s = prep(['hulie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99958)
    s.generals[0].hand = [card('yt-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[3].hand = [card('yt-e', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    s.activeGeneralIndex = 3
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'hulie_yitou' } as any, 0, p)
    check('倚投 AI：手牌最多的目标是敌人时不交牌',
        p.action !== 'confirm', p)

    s.activeGeneralIndex = 1
    s.generals[1].hand = [
        card('yt-s1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('yt-s2', BasicCardName.ATTACK, CardSuit.HEART, 3),
    ]
    const p2: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'hulie_yitou' } as any, 0, p2)
    check('倚投 AI：手牌最多的目标是己方菜刀时交牌辅助',
        p2.action === 'confirm', p2)
}

finishChecks('brawl-offense-38')