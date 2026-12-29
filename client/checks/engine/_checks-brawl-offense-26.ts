/**
 * 第四十八批：管宁（遁世）、潘濬（观微/公清）的攻略口径、人工选目标窗口与 AI 内化。
 */
import { BasicCardName, CardSuit, Faction, ResponseType, TurnPhase } from 'sgsoffline-shared'
import {
    respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard,
} from '../../src/engine/ai-respond-branches'
import { handleRespond } from '../../src/engine/game-actions'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks, findPending } from '../harness'

console.log('[第四十八批：管宁 / 潘濬]')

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
        g.generalPile = []
    }
    return s
}

// ── 管宁·遁世：视为使用【杀】必须弹人工选目标窗口，AI 只打敌人、无敌人放弃 ──
{
    const s = prep(['guanning', 'guanping_jie', 'liaohua'], ['caocao', 'zhenji', 'guojia'], 99801)
    s.generals[0].hand = [card('gn-hand', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: {
            skillId: 'guanning_dunshi', skillName: '遁世',
            guanning_dunshi_owner: 0,
            options: [
                { action: '杀', label: '视为使用或打出【杀】' },
                { action: '闪', label: '视为使用或打出【闪】' },
                { action: '桃', label: '视为使用或打出【桃】' },
                { action: '酒', label: '视为使用或打出【酒】' },
                { action: 'decline', label: '不发动' },
            ],
        },
    } as any)
    handleRespond(s, AI_PLAYER_ID, { action: '杀' } as any)
    const slashPending = findPending(s, 'guanning_dunshi_slash_target')
    check('遁世：视为使用【杀】弹出管宁本人的人工选目标窗口（不自动挑第一个目标）',
        !!slashPending && slashPending.type === ResponseType.SKILL_CHOOSE_TARGET
        && (slashPending.context?.candidateIndices ?? []).includes(5),
        { pending: slashPending?.context?.skillId, queue: s.pendingResponseQueue.map((p: any) => p.context?.skillId ?? p.type) })

    const s2 = prep(['guanning', 'guanping_jie', 'liaohua'], ['caocao', 'zhenji', 'guojia'], 99802)
    s2.generals[0].hp = 2
    const pPeach: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'guanning_dunshi',
        options: [
            { action: '杀', label: '杀' }, { action: '闪', label: '闪' },
            { action: '桃', label: '桃' }, { action: '酒', label: '酒' },
        ],
    } as any, 0, pPeach)
    check('遁世选项 AI：低血线时优先视为使用【桃】回复', pPeach.action === '桃', pPeach)

    const pTarget: any = {}
    respondChooseTarget(s2, AI_PLAYER_ID, {
        skillId: 'guanning_dunshi_slash_target', candidateIndices: [1, 2],
    } as any, 0, pTarget)
    check('遁世选目标 AI：目标里没有敌人时放弃出杀（不误伤队友）',
        pTarget.action === 'decline', pTarget)
}

// ── 管宁·遁世防伤选项：敌人打队友时防止伤害，队友打敌人时不防止 ──
{
    const s = prep(['guanning', 'guanping_jie', 'liaohua'], ['caocao', 'zhenji', 'guojia'], 99803)
    s.generals[0].maxHp = 7
    const pAllyHitFoe: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'guanning_dunshi_damage',
        options: [{ action: '12', label: '12' }, { action: '13', label: '13' }, { action: '23', label: '23' }],
        guanning_dunshi_owner: 0, guanning_dunshi_attacker: 1, guanning_dunshi_target: 3,
        guanning_dunshi_amount: 1, guanning_dunshi_card_name: '杀',
    } as any, 0, pAllyHitFoe)
    check('遁世防伤选项 AI：队友打敌人时不防止此伤害（选 23），不浪费队友输出',
        pAllyHitFoe.action === '23', pAllyHitFoe)

    s.generals[1].hp = 1
    const pEnemyHitAlly: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'guanning_dunshi_damage',
        options: [{ action: '12', label: '12' }, { action: '13', label: '13' }, { action: '23', label: '23' }],
        guanning_dunshi_owner: 0, guanning_dunshi_attacker: 3, guanning_dunshi_target: 1,
        guanning_dunshi_amount: 2, guanning_dunshi_card_name: '闪',
    } as any, 0, pEnemyHitAlly)
    check('遁世防伤选项 AI：敌人打残血队友时优先防止伤害（选 13，避开减体力上限）',
        pEnemyHitAlly.action === '13', pEnemyHitAlly)
}

// ── 管宁·遁世选项 1：弹出管宁本人“三选一”技能选择窗口，选定后才把技能授予目标 ──
{
    const s = prep(['guanning', 'guanping_jie', 'liaohua'], ['caocao', 'zhenji', 'guojia'], 99804)
    s.generals[1].acquiredSkills = []
    s.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: {
            skillId: 'guanning_dunshi_damage',
            options: [
                { action: '12', label: '12' }, { action: '13', label: '13' }, { action: '23', label: '23' },
            ],
            guanning_dunshi_owner: 0, guanning_dunshi_attacker: 1, guanning_dunshi_target: 3,
            guanning_dunshi_amount: 1, guanning_dunshi_card_name: '杀',
        },
    } as any)
    handleRespond(s, AI_PLAYER_ID, { action: '13' } as any)
    const grantPending = findPending(s, 'guanning_dunshi_grant_skill')
    const grantOpts = (grantPending?.context?.options ?? []) as { action?: string; label?: string }[]
    check('遁世选项1：弹出管宁本人的“三选一”技能选择窗口（三个未拥有技能，不再由引擎自动授予第一个）',
        !!grantPending && grantPending.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && grantPending.targetGeneralIndex === 0 && grantOpts.length === 3
        && grantOpts.every(o => String(o.action ?? '').startsWith('skill:'))
        && s.generals[1].acquiredSkills.length === 0,
        { pending: grantPending?.context?.skillId, options: grantOpts, acquired: s.generals[1].acquiredSkills })

    const chosenAction = String(grantOpts[1]?.action ?? '')
    const chosenSkill = chosenAction.slice('skill:'.length)
    handleRespond(s, AI_PLAYER_ID, { action: chosenAction } as any)
    check('遁世选项1：管宁人工选中的技能授予伤害来源，其他候选不会同时获得',
        chosenSkill.length > 0 && s.generals[1].acquiredSkills.includes(chosenSkill)
        && s.generals[1].acquiredSkills.length === 1 && !findPending(s, 'guanning_dunshi_grant_skill'),
        { chosenSkill, acquired: s.generals[1].acquiredSkills })

    const sAlly = prep(['guanning', 'guanping_jie', 'liaohua'], ['caocao', 'zhenji', 'guojia'], 99805)
    const pAllyGrant: any = {}
    respondSkillActivateConfirm(sAlly, AI_PLAYER_ID, {
        skillId: 'guanning_dunshi_grant_skill',
        options: [
            { action: 'skill:luotong_renzheng', label: '仁政' },
            { action: 'skill:huangyueying_jizhi', label: '集智' },
        ],
        guanning_dunshi_attacker: 1,
    } as any, 0, pAllyGrant)
    check('遁世技能三选一 AI：给己方队友优先选强力发动/防御技（集智优先于仁政）',
        pAllyGrant.action === 'skill:huangyueying_jizhi', pAllyGrant)

    const sFoe = prep(['guanning', 'guanping_jie', 'liaohua'], ['caocao', 'zhenji', 'guojia'], 99806)
    const pFoeGrant: any = {}
    respondSkillActivateConfirm(sFoe, AI_PLAYER_ID, {
        skillId: 'guanning_dunshi_grant_skill',
        options: [
            { action: 'skill:huangyueying_jizhi', label: '集智' },
            { action: 'skill:luotong_renzheng', label: '仁政' },
        ],
        guanning_dunshi_attacker: 3,
    } as any, 0, pFoeGrant)
    check('遁世技能三选一 AI：给敌方选收益最低的技能（不让敌方拿到集智）',
        pFoeGrant.action === 'skill:luotong_renzheng', pFoeGrant)
}

// ── 潘濬·观微：只给队友补牌；敌方回合不发动；只弃安全废牌，不交桃/闪 ──
{
    const s = prep(['panjun', 'sunquan', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99811)
    s.generals[0].hand = [card('gw-junk', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const pEnemyTurn: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'panjun_guanwei', panjun_guanwei_targetIndex: 3,
    } as any, 0, pEnemyTurn)
    check('观微确认 AI：敌方角色满足条件时不发动（不然替敌方开额外回合）',
        pEnemyTurn.action !== 'confirm', pEnemyTurn)

    const s2 = prep(['panjun', 'sunquan', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99812)
    s2.generals[0].hand = [
        card('gw-peach', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('gw-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
    ]
    const pOnlyDef: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'panjun_guanwei', panjun_guanwei_targetIndex: 1,
    } as any, 0, pOnlyDef)
    check('观微确认 AI：手里只有桃/闪时不发动（不拆回合外防御牌）',
        pOnlyDef.action !== 'confirm', pOnlyDef)

    s2.generals[0].hand.push(card('gw-safe', BasicCardName.ATTACK, CardSuit.SPADE, 8))
    const pAlly: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'panjun_guanwei', panjun_guanwei_targetIndex: 1,
    } as any, 0, pAlly)
    check('观微确认 AI：队友满足条件且有废牌可弃时发动', pAlly.action === 'confirm', pAlly)

    const pPickOnlyDef: any = {}
    respondSkillPickCard(s2, AI_PLAYER_ID, {
        skillId: 'panjun_guanwei', count: 1, minCount: 0,
        candidateCardIds: ['gw-peach', 'gw-dodge'],
    } as any, 0, pPickOnlyDef)
    check('观微选牌 AI：候选只剩桃/闪时选择放弃，不硬交防御牌',
        pPickOnlyDef.action === 'decline', pPickOnlyDef)

    const pPickJunk: any = {}
    respondSkillPickCard(s2, AI_PLAYER_ID, {
        skillId: 'panjun_guanwei', count: 1, minCount: 0,
        candidateCardIds: ['gw-peach', 'gw-dodge', 'gw-safe'],
    } as any, 0, pPickJunk)
    check('观微选牌 AI：优先弃非防御垃圾牌，不弃桃/闪',
        Array.isArray(pPickJunk.cardIds) && pPickJunk.cardIds[0] === 'gw-safe', pPickJunk)
}

finishChecks('第四十八批')