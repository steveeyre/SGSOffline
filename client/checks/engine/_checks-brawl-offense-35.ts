/**
 * 第五十七批：神吕布（无谋多目标转杀/无前目标/神愤排除自身）与闪孙坚（平讨目标/绝烈 AI）。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, Faction, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { listPlayOptions, runPlayOption } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第五十七批：神吕布 / 闪孙坚]')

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
        g.fanxinBaoNu = 0
    }
    return s
}

function option(s: any, key: string) {
    return listPlayOptions(s, AI_PLAYER_ID).find((o) => o.key === key)
}

// ── 神吕布·无谋：有真杀时，南蛮/万箭转杀仍作为多目标候选参与比较 ──
{
    const s = prep(['lvbu_shen', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99991)
    s.generals[0].equip = {
        weapon: card('wm-weapon', EquipmentCardName.ZHANGBA_SPEAR, CardSuit.SPADE, 12, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 3 }),
    } as any
    s.generals[0].hand = [
        card('wm-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('wm-aoe', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK),
    ]
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    const slashOpts = opts.filter((o) => o.key === 'slash')
    let usedAoe = false
    if (slashOpts[0]) {
        runPlayOption(s, AI_PLAYER_ID, slashOpts[0].id)
        usedAoe = s.log.some((line: any) => String(line?.text ?? line).includes('南蛮入侵'))
            || s.pendingResponseQueue.some((p: any) => String(p.context?.attackCardId ?? p.context?.cardId ?? '') === 'wm-aoe')
    }
    check('无谋 AI：有真杀时群体锦囊转杀仍会作为多目标候选参与比较',
        slashOpts.length >= 1 && usedAoe,
        { opts: opts.map((o) => `${o.key}:${o.score}`), log: s.log })
}

// ── 神吕布·无前：只对防具目标优先，不被无防具的高威胁敌人抢走 ──
{
    const s = prep(['lvbu_shen', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99992)
    s.generals[0].fanxinBaoNu = 2
    s.generals[0].hand = [card('wq-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[3].hand = [
        card('wq-f1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('wq-f2', BasicCardName.ATTACK, CardSuit.HEART, 3),
    ]
    s.generals[3].equip = {
        weapon: card('wq-w', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 1 }),
    } as any
    s.generals[4].equip = {
        armor: card('wq-a', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.ARMOR }),
    } as any
    const wq = option(s, 'skill:wuqian')
    if (wq) runPlayOption(s, AI_PLAYER_ID, wq.id)
    check('无前 AI：优先对防具目标开无前（不选只有武器的敌人）',
        s.generals[4].wuqianArmorIndex === 4 && s.generals[3].wuqianArmorIndex === undefined
        && s.generals[0].acquiredSkills?.includes('lvbu_wushuang'), wq ?? null)
}

// ── 神吕布·神愤：不把神吕布自己的牌算作被波及的队友损失 ──
{
    const s = prep(['lvbu_shen', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99993)
    s.generals[0].fanxinBaoNu = 6
    s.generals[0].hand = [
        card('sf-1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('sf-2', BasicCardName.ATTACK, CardSuit.HEART, 3),
        card('sf-3', BasicCardName.DODGE, CardSuit.CLUB, 4),
        card('sf-4', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
        card('sf-5', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    s.generals[0].equip = {
        weapon: card('sf-w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 2 }),
        armor: card('sf-a', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.ARMOR }),
    } as any
    for (const i of [3, 4, 5]) {
        s.generals[i].hand = [
            card(`sf-f${i}-1`, BasicCardName.ATTACK, CardSuit.SPADE, 2),
            card(`sf-f${i}-2`, BasicCardName.DODGE, CardSuit.HEART, 3),
        ]
        s.generals[i].hp = 4
    }
    const sf = option(s, 'skill:shenfen')
    check('神愤 AI：队友无损、神吕布自己牌多时仍按敌方损失判断收益并发报价',
        !!sf, listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key))
}

// ── 闪孙坚·平讨：优先高威胁/缺闪敌人；队友有关键牌时可对队友发动拿牌 ──
{
    const s = prep(['sunjian_shan', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99994)
    s.generals[0].hand = [card('pt-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[3].hand = [
        card('pt-d1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('pt-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        card('pt-d3', BasicCardName.DODGE, CardSuit.CLUB, 4),
        card('pt-d4', BasicCardName.DODGE, CardSuit.SPADE, 5),
    ]
    s.generals[4].hand = [
        card('pt-a1', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('pt-a2', BasicCardName.ATTACK, CardSuit.HEART, 9),
        card('pt-a3', BasicCardName.ATTACK, CardSuit.CLUB, 10),
    ]
    const pt = option(s, 'sunjian_shan_pingtao')
    if (pt) runPlayOption(s, AI_PLAYER_ID, pt.id)
    const ptPending = s.pendingResponseQueue.find((p: any) =>
        p.context?.skillId === 'sunjian_shan_pingtao_choice')
    check('平讨 AI：优先威胁高且缺闪的敌人，而不是手牌多但全是闪的目标',
        ptPending?.targetGeneralIndex === 4, { pt, ptPending })
}
{
    const s = prep(['sunjian_shan', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99995)
    s.generals[0].hand = [
        card('pt2-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('pt2-junk', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    s.generals[1].hand = [
        card('pt2-wine', BasicCardName.WINE, CardSuit.SPADE, 9),
        card('pt2-other', BasicCardName.ATTACK, CardSuit.CLUB, 4),
    ]
    const ptAlly = option(s, 'sunjian_shan_pingtao:ally')
    if (ptAlly) runPlayOption(s, AI_PLAYER_ID, ptAlly.id)
    const ptAllyPending = s.pendingResponseQueue.find((p: any) =>
        p.context?.skillId === 'sunjian_shan_pingtao_choice')
    check('平讨 AI：队友握有酒等关键牌时，会对队友发动平讨拿牌联动',
        !!ptAlly && ptAllyPending?.targetGeneralIndex === 1, { ptAlly, ptAllyPending })
}

// ── 闪孙坚·绝烈：发动确认优先凑高牌型/空手必加伤；目标弃牌优先保牌型 ──
{
    const s = prep(['sunjian_shan', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99996)
    s.generals[0].hand = [
        card('jl-low', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('jl-pair-a', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('jl-pair-b', BasicCardName.ATTACK, CardSuit.CLUB, 7),
    ]
    s.generals[3].hand = []
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'sunjian_shan_juelie', sunjian_shan_juelie_max: 5,
        sunjian_shan_juelie_targetIndices: [3],
    } as any, 0, p)
    check('绝烈 AI：目标空手时确认发动，只弃一张牌稳拿伤害+1',
        p.action === 'confirm' && Array.isArray(p.cardIds) && p.cardIds.length === 1
        && ['jl-low', 'jl-pair-a', 'jl-pair-b'].includes(p.cardIds[0]), p)
}
{
    const s = prep(['sunjian_shan', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99997)
    s.generals[0].hand = [
        card('jl2-low', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('jl2-pair-a', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('jl2-pair-b', BasicCardName.ATTACK, CardSuit.DIAMOND, 7),
        card('jl2-other', BasicCardName.ATTACK, CardSuit.CLUB, 9),
    ]
    s.generals[3].hand = [
        card('jl2-f1', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('jl2-f2', BasicCardName.DODGE, CardSuit.CLUB, 4),
    ]
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'sunjian_shan_juelie', sunjian_shan_juelie_max: 5,
        sunjian_shan_juelie_targetIndices: [3],
    } as any, 0, p)
    const ids = (p.cardIds ?? []).slice().sort()
    check('绝烈 AI：目标有牌时优先凑一对（而非只弃最低牌），提高牌型胜出概率',
        p.action === 'confirm' && ids.length === 2
        && ids[0] === 'jl2-pair-a' && ids[1] === 'jl2-pair-b', p)
}
{
    const s = prep(['sunjian_shan', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99998)
    s.generals[3].hand = [
        card('jl3-low1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('jl3-low2', BasicCardName.ATTACK, CardSuit.HEART, 3),
        card('jl3-pair-a', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('jl3-pair-b', BasicCardName.ATTACK, CardSuit.DIAMOND, 8),
    ]
    const p: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'sunjian_shan_juelie_target_pick', count: 2,
        sunjian_shan_juelie_myCategory: 1,
        candidateCardIds: s.generals[3].hand.map((c: any) => c.id),
    } as any, 3, p)
    const ids = (p.cardIds ?? []).slice().sort()
    check('绝烈目标 AI：面对对方一对，优先弃一对保住牌型（不弃两张散牌）',
        ids.length === 2 && ids[0] === 'jl3-pair-a' && ids[1] === 'jl3-pair-b', p)
}

finishChecks('brawl-offense-35')