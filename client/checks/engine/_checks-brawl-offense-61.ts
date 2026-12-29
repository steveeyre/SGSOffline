/**
 * 主公技运行期 AI / 危坠结束阶段触发：
 * 修复前：危坠实现只在出牌阶段主动技入口且自动拆牌、无结束阶段触发/人工选牌/标准过河拆桥窗口；
 * 兴衰/勤王/黄天/暴虐/破虏/坠庭在运行期 AI 中默认放弃或没有候选。本片断言在修复前会失败。
 */
import {
    BasicCardName, CardCategory, CardSuit, Faction, ResponseType, SeatRole, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { handleRespond, negateWindowTimeout } from '../../src/engine/game-actions'
import {
    respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard, respondSlashOrAoe,
} from '../../src/engine/ai-respond-branches'
import { negateOptions } from '../../src/engine/ai-respond-helpers'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { runEndPhaseSkills } from '../../src/engine/turn-end-phase'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'
import '../../src/engine/local-ai'

console.log('[第八十三批：曹芳惊惧响应链收口 / 全主公技运行期 AI]')

function prep(humanIds: string[], aiIds: string[], seed: number) {
    const s = build(humanIds, aiIds, seed)
    s.turnSerial = seed
    s.roundSerial = 2
    s.pendingResponseQueue = []
    s.discard = []
    s.log = []
    for (const g of s.generals) {
        g.hand = []
        g.equip = { weapon: undefined, armor: undefined, plusHorse: undefined, minusHorse: undefined, treasure: undefined } as any
        g.judgeZone = []
        g.xumouCards = []
        g.flipped = false; g.chained = false; g.usedLimitedSkills = []; g.acquiredSkills = []
        g.generalPile = []; g.skillsUsedThisTurn = []; g.cardsUsedTurnCount = 0
        g.hp = g.maxHp
        g.lostSkills = []
    }
    return s
}

const blackSlash = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, 7)
const redPeach = (id: string) => card(id, BasicCardName.PEACH, CardSuit.HEART, 3)
const delayedJudge = (id: string, name = TrickCardName.OVERINDULGENCE) =>
    card(id, name, CardSuit.HEART, 3, CardCategory.TRICK, { trickType: 'delayed' })

// ── 1. 危坠：结束阶段触发 → 确认 → 人工选黑色手牌 → 标准过河拆桥选目标牌窗口 ──
{
    const s = prep(['caocao', 'caofang', 'liubei'], ['dianwei_jie', 'zhenji', 'guojia'], 121001)
    const user = s.generals[3]
    const host = s.generals[4]
    s.turnPhase = TurnPhase.TURN_END
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    host.seatRole = SeatRole.COMMANDER
    user.seatRole = SeatRole.FLANK_A
    user.hand = [blackSlash('wz-black'), redPeach('wz-red')]
    host.judgeZone = [delayedJudge('wz-j')]
    runEndPhaseSkills(s, user)
    const ask = findPending(s, 'caofang_weizhui')
    check('危坠：其他魏势力角色结束阶段弹出技能确认（仅黑色手牌可选）',
        !!ask && ask.targetGeneralIndex === 3
        && (ask.context?.options ?? []).some((o: any) => o.action === 'confirm')
        && (ask.context?.options ?? []).some((o: any) => o.action === 'decline'),
        { ask: ask?.context, queue: s.pendingResponseQueue.map((p: any) => p.context?.skillId) })

    const confirmRes: any = handleRespond(s, 'human', { action: 'confirm' } as any)
    const pick = findPending(s, 'caofang_weizhui_pick')
    check('危坠：确认后打开人工选黑色手牌窗口，不自动替玩家选牌',
        !(confirmRes && 'error' in confirmRes)
        && !!pick && (pick.context?.candidateCardIds ?? []).length === 1
        && (pick.context?.candidateCardIds ?? []).includes('wz-black')
        && !(pick.context?.candidateCardIds ?? []).includes('wz-red'),
        { confirmRes, pick: pick?.context })

    const pickRes: any = handleRespond(s, 'human', { cardIds: ['wz-black'] } as any)
    for (let guard = 0; guard < 10 && s.negateWindow; guard++) negateWindowTimeout(s)
    const targetPick = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.TRICK_TARGET_CARD_PICK)
    check('危坠：选黑牌后转为标准【过河拆桥】并打开目标选牌窗口',
        !(pickRes && 'error' in pickRes) && !!targetPick
        && targetPick.targetGeneralIndex === 3
        && targetPick.context?.targetIndex === 4
        && targetPick.context?.trickType === 'dismantle',
        { pickRes, queue: s.pendingResponseQueue.map((p: any) => p.type), targetPick: targetPick?.context })
    const finish: any = targetPick
        ? handleRespond(s, 'human', { action: 'judge', cardId: 'wz-j' } as any)
        : undefined
    check('危坠：玩家在过河拆桥窗口选目标牌后移入弃牌堆并写日志',
        !(finish && 'error' in finish)
        && host.judgeZone.length === 0
        && s.discard.some((c: any) => c.id === 'wz-j')
        && s.discard.some((c: any) => c.id === 'wz-black')
        && s.log.some((e: any) => String(e.text ?? '').includes('【危坠】')),
        { finish, judge: host.judgeZone.map((c: any) => c.id), log: s.log.map((e: any) => e.text).slice(-4) })
}

// ── 2. 危坠：非魏势力不触发；AI 敌方曹芳可发动、己方仅在可拆延时锦囊时发动，选牌取最低价值 ──
{
    const s = prep(['caocao', 'zhenji', 'guojia'], ['dianwei_jie', 'caofang', 'liubei'], 121002)
    const user = s.generals[0]
    const host = s.generals[1]
    host.judgeZone = [delayedJudge('wz-ally-j')]
    user.hand = [blackSlash('wz-ai-black'), redPeach('wz-ai-red')]
    const allyPayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caofang_weizhui', caofang_weizhui_host_index: 1,
    } as any, 0, allyPayload)
    check('危坠 AI：己方曹芳判定区有乐/兵粮时发动', allyPayload.action === 'confirm', allyPayload)
    host.judgeZone = []
    const allyNoJudge: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caofang_weizhui', caofang_weizhui_host_index: 1,
    } as any, 0, allyNoJudge)
    check('危坠 AI：己方曹芳无延时锦囊时不白拆队友手牌', allyNoJudge.action === 'decline', allyNoJudge)

    const enemyState = prep(['caofang', 'zhenji', 'liubei'], ['dianwei_jie', 'guojia', 'sunquan'], 121003)
    enemyState.generals[0].hand = [blackSlash('wz-enemy-black'), redPeach('wz-enemy-red')]
    enemyState.generals[3].hand = [redPeach('wz-enemy-host-h')]
    enemyState.generals[3].hp = 4
    const enemyPayload: any = {}
    respondSkillActivateConfirm(enemyState, AI_PLAYER_ID, {
        skillId: 'caofang_weizhui', caofang_weizhui_host_index: 3,
    } as any, 0, enemyPayload)
    check('危坠 AI：敌方曹芳有牌且自身有可弃黑牌时发动', enemyPayload.action === 'confirm', enemyPayload)
    const pickPayload: any = {}
    respondSkillPickCard(enemyState, AI_PLAYER_ID, {
        skillId: 'caofang_weizhui_pick', caofang_weizhui_host_index: 3,
        candidateCardIds: ['wz-enemy-black', 'wz-enemy-red'],
    } as any, 0, pickPayload)
    check('危坠 AI：人工选牌窗口由 AI 只选合法黑牌', Array.isArray(pickPayload.cardIds)
        && pickPayload.cardIds[0] === 'wz-enemy-black', pickPayload)
}

// ── 3. 兴衰：AI 是否发动、是否代付、濒死结算阶段 ──
{
    const s = prep(['dianwei_jie', 'zhenji', 'guojia'], ['caorui', 'caofang', 'guanyu'], 121004)
    const lord = s.generals[3]
    const pay = s.generals[4]
    const activate: any = {}
    respondSkillActivateConfirm(s, lord.playerId, {
        skillId: 'caorui_xingshuai', caorui_xingshuai_stage: 'activate',
        caorui_xingshuai_wei: [4], options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 3, activate)
    check('兴衰 AI：有己方魏势力角色可选时发动限定技', activate.action === 'confirm', activate)

    const payer: any = {}
    respondSkillActivateConfirm(s, pay.playerId, {
        skillId: 'caorui_xingshuai', caorui_xingshuai_stage: 'payer',
        caorui_xingshuai_owner_index: 3, options: [{ action: 'pay' }, { action: 'decline' }],
    } as any, 4, payer)
    check('兴衰 AI：己方主公濒死时选择令其回复体力', payer.action === 'pay', payer)

    const enemyPayer: any = {}
    respondSkillActivateConfirm(s, pay.playerId, {
        skillId: 'caorui_xingshuai', caorui_xingshuai_stage: 'payer',
        caorui_xingshuai_owner_index: 0, options: [{ action: 'pay' }, { action: 'decline' }],
    } as any, 4, enemyPayer)
    check('兴衰 AI：敌方主公濒死不代付', enemyPayer.action === 'decline', enemyPayer)

    const due: any = {}
    respondSkillActivateConfirm(s, lord.playerId, {
        skillId: 'caorui_xingshuai', caorui_xingshuai_stage: 'due',
        caorui_xingshuai_payers: [], options: [{ action: 'confirm' }],
    } as any, 3, due)
    check('兴衰 AI：濒死结算结束后的扣血阶段确认结算', due.action === 'confirm', due)
}

// ── 4. 勤王：AI 首次出杀提示 / 决斗响应 / 出牌阶段主动报价 ──
{
    const s = prep(['dianwei_jie', 'zhenji', 'guojia'], ['liuchen', 'guanyu', 'caofang'], 121005)
    const lord = s.generals[0]
    const ally = s.generals[1]
    const enemy = s.generals[3]
    ally.hand = [blackSlash('qw-slash')]
    const prompt: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'liuchen_qinwang', liuchen_qinwang_stage: 'use',
        liuchen_qinwang_owner_index: 0, liuchen_qinwang_target_index: 3,
        options: [{ action: 'play' }, { action: 'decline' }],
    } as any, 1, prompt)
    check('勤王 AI： ally 持杀且目标为敌人时打出【杀】', prompt.action === 'play', prompt)

    const duelPayload: any = {}
    const pending: any = {
        type: ResponseType.ATTACK_DUEL,
        targetGeneralIndex: 0,
        context: {
            initiatorGeneralIndex: 3, duelTargetIndex: 0,
            requiredAttacks: 1, attacksReceived: 0,
        },
    }
    respondSlashOrAoe(s, AI_PLAYER_ID, pending, pending.context, 0, duelPayload, [], {})
    check('勤王 AI：决斗无杀可出但蜀队友持杀时选择勤王', duelPayload.action === 'qinwang', duelPayload)

    const activeState = prep(['dianwei_jie', 'zhenji', 'guojia'], ['liuchen', 'guanyu', 'caofang'], 121006)
    activeState.activeGeneralIndex = 0
    activeState.activePlayerFaction = Faction.COOL
    activeState.turnPhase = TurnPhase.ACTION
    activeState.generals[0].seatRole = SeatRole.COMMANDER
    for (const g of activeState.generals) g.lostSkills = []
    activeState.attackUsedThisTurn = 0
    activeState.slashUsedThisTurn = 0
    activeState.generals[1].hand = [blackSlash('qw-active-slash')]
    const played = aiPlayOne(activeState, AI_PLAYER_ID)
    check('勤王 AI：出牌阶段对攻击范围内敌人发出技能询问',
        played === true && !!findPending(activeState, 'liuchen_qinwang'),
        { played, queue: activeState.pendingResponseQueue.map((p: any) => p.context?.skillId) })
}

// ── 5. 黄天：群势力 AI 出牌阶段交牌 + 选项窗口选牌 ──
{
    const s = prep(['dianwei_jie', 'zhenji', 'guojia'], ['huatuo', 'zhangjiao_jie', 'sunquan'], 121007)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.generals[0].hand = [card('ht-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const played = aiPlayOne(s, AI_PLAYER_ID)
    check('黄天 AI：群势力角色出牌阶段主动交给己方张角主公【闪】/【闪电】',
        played === true && s.generals[1].hand.some((c: any) => c.id === 'ht-dodge')
        && s.log.some((e: any) => String(e.text ?? '').includes('【黄天】')),
        { played, lordHand: s.generals[1].hand.map((c: any) => c.id), log: s.log.map((e: any) => e.text).slice(-3) })

    const optState = prep(['dianwei_jie', 'zhenji', 'guojia'], ['huatuo', 'zhangjiao_jie', 'sunquan'], 121008)
    optState.generals[0].hand = [
        card('ht-o-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ht-o-lightning', TrickCardName.LIGHTNING, CardSuit.SPADE, 1, CardCategory.TRICK, { trickType: 'delayed' }),
    ]
    const optPayload: any = {}
    respondSkillActivateConfirm(optState, AI_PLAYER_ID, {
        skillId: 'zhangjiao_jie_huangtian', zhangjiao_jie_huangtian_lord_index: 1,
        options: [{ action: 'card:ht-o-dodge' }, { action: 'card:ht-o-lightning' }],
    } as any, 0, optPayload)
    check('黄天 AI：选项窗口选择交给主公的牌而不是放弃',
        typeof optPayload.action === 'string' && optPayload.action.startsWith('card:'), optPayload)
}

// ── 6. 暴虐 / 破虏 / 坠庭 / 举才：AI 补齐 ──
{
    const s = prep(['caocao', 'zhenji', 'liubei'], ['guojia', 'dongzhuo', 'sunquan'], 121009)
    s.generals[1].hp = 6
    s.generals[1].maxHp = 8
    const bn: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'dongzhuo_baonue', dongzhuo_baonue_lord_index: 1,
    } as any, 0, bn)
    check('暴虐 AI：己方受伤主公发动判定', bn.action === 'confirm', bn)
    s.generals[1].hp = 8
    const bnFull: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'dongzhuo_baonue', dongzhuo_baonue_lord_index: 1,
    } as any, 0, bnFull)
    check('暴虐 AI：主公满血时不浪费判定', bnFull.action === 'decline', bnFull)

    const plState = prep(['caocao', 'zhenji', 'guojia'], ['sunjian', 'guanyu', 'liubei'], 121010)
    const plPayload: any = {}
    respondChooseTarget(plState, AI_PLAYER_ID, {
        skillId: 'sunjian_polu', candidateIndices: [0, 1, 2, 3, 4, 5],
    } as any, 0, plPayload)
    check('破虏 AI：只令己方存活角色摸牌（不资敌）',
        Array.isArray(plPayload.targetIndices)
        && plPayload.targetIndices.length === 3
        && plPayload.targetIndices.every((i: number) => [0, 1, 2].includes(i)), plPayload)

    const ztState = prep(['caocao', 'zhenji', 'guojia'], ['liuxie', 'huatuo', 'sunquan'], 121011)
    ztState.generals[1].hand = [blackSlash('zt-black')]
    ztState.negateWindow = {
        trickCardId: 'zt-trick-card',
        trickCardColor: 'black',
        trickTargetIndex: 0,
        isCurrentlyNegated: false,
        fuqiBlockedIndices: [],
    } as any
    const ztOpts = negateOptions(ztState, AI_PLAYER_ID)
    check('坠庭 AI：无懈候选包含其他群势力角色的同色手牌转化',
        ztOpts.some((o: any) => o.index === 1 && o.cards.some((c: any) => c.id === 'zt-black')),
        ztOpts.map((o: any) => ({ i: o.index, cards: o.cards.map((c: any) => c.id) })))

    const jcState = prep(['caocao', 'zhenji', 'guojia'], ['caopi_jie', 'dianwei_jie', 'sunquan'], 121012)
    const jcAlly: any = {}
    respondSkillActivateConfirm(jcState, AI_PLAYER_ID, {
        skillId: 'caopi_jie_jucai', caopi_jie_jucai_lord_index: 0,
        options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 1, jcAlly)
    check('举才 AI：己方魏势力主公摸牌可发动', jcAlly.action === 'confirm', jcAlly)
    const jcEnemy: any = {}
    respondSkillActivateConfirm(jcState, AI_PLAYER_ID, {
        skillId: 'caopi_jie_jucai', caopi_jie_jucai_lord_index: 3,
        options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 1, jcEnemy)
    check('举才 AI：敌方主公摸牌不发动', jcEnemy.action === 'decline', jcEnemy)
}

finishChecks('brawl-offense-61')