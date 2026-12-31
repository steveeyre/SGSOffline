/**
 * 乱斗池非族系第四十二批（谋典韦 / 界黄忠 / 黄祖）
 * 覆盖：狂战目标选手牌薄敌人/不误选队友、发动意愿随手牌缺口升高；
 * 烈弓目标评分按强命/加伤条件加权；断鞅阶段结束人工选目标（不自动打首位/不打队友）、
 * 只有造成伤害后才询问重铸、判定区可重铸、判打出的【杀】也触发断鞅；
 * 鸱张选牌 AI 按伤害牌类型弃对应颜色安全牌并避开桃/闪/无懈；断鞅重铸 AI 对队友优先兵乐。
 */
import {
    BasicCardName, CardCategory, CardSuit, Faction, ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { respondChooseTarget, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { slashTargetValue } from '../../src/engine/ai-respond-helpers'
import { handleRespond } from '../../src/engine/game-actions'
import { notifyRecast } from '../../src/engine/game-actions/recast-hooks'
import { maybeHuangzuDuanyangEnd } from '../../src/engine/game-actions/zu-zhuge-misc-skills'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks, findPending } from '../harness'

console.log('[乱斗池非族系第四十二批（谋典韦/界黄忠/黄祖）]')

/** aiIds 放在 0~2 号位（AI），enemyIds 放在 3~5 号位（对手） */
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
        g.kingdomOverride = undefined
        g.skillsUsedThisTurn = []
    }
    return s
}

// ── 谋典韦·狂战：目标优先手牌薄的敌人，不把队友当拼点对象 ──
{
    const s = prep(['dianwei_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99101)
    s.generals[1].hand = [card('kz-ally', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    // 3 号敌人残血但手牌厚；4 号满血但手牌最薄——按攻略优先手牌薄的敌人，而非只看血量
    s.generals[3].hp = 2
    s.generals[3].hand = [
        card('kz-e1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('kz-e2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('kz-e3', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('kz-e4', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ]
    s.generals[4].hp = 4
    s.generals[4].hand = [card('kz-f1', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    s.generals[5].hand = [
        card('kz-g1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('kz-g2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('kz-g3', BasicCardName.ATTACK, CardSuit.CLUB, 9),
    ]
    const pThin: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'dianwei_mou_kuangzhan_target', candidateIndices: [1, 3, 4, 5],
    } as any, 0, pThin)
    check('狂战目标 AI：优先手牌薄的敌人（手牌越薄越可能缺大点/少防御）',
        pThin.targetIndex === 4, pThin)

    const sAllyOnly = prep(['dianwei_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99102)
    sAllyOnly.generals[1].hand = [card('kz-a2', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const pNoFoe: any = {}
    respondChooseTarget(sAllyOnly, AI_PLAYER_ID, {
        skillId: 'dianwei_mou_kuangzhan_target', candidateIndices: [1],
    } as any, 0, pNoFoe)
    check('狂战目标 AI：没有有手牌的敌人时不把队友当拼点对象（放弃）',
        pNoFoe.action === 'decline', pNoFoe)
}

// ── 界黄忠·烈弓：杀目标评分按强命/加伤条件加权 ──
{
    const s = prep(['huangzhong_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99103)
    const hz = s.generals[0]
    hz.hp = 4; hz.hand = [
        card('lg-h1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('lg-h2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('lg-h3', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('lg-h4', BasicCardName.ATTACK, CardSuit.SPADE, 10),
        card('lg-h5', BasicCardName.ATTACK, CardSuit.SPADE, 11),
    ]
    const slash = hz.hand[0]
    const target = s.generals[3]
    target.hp = 4; target.maxHp = 5; target.hand = [
        card('lg-t1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('lg-t2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('lg-t3', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('lg-t4', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    // 同一目标（同座位/同体力）只改手牌数：攻击者出杀后剩 4 张，目标 4 张→强命；目标 5 张→不强命
    const vNoDodge = slashTargetValue(s, target, slash, 1)
    target.hand = [
        ...target.hand,
        card('lg-t5', BasicCardName.DODGE, CardSuit.HEART, 6),
    ]
    const vNoStrong = slashTargetValue(s, target, slash, 1)
    check('烈弓目标评分：手牌数≥目标（强命）的目标分数更高',
        vNoDodge > vNoStrong, { vNoDodge, vNoStrong })
    // 体力条件：攻击者 4 血，目标 4 血吃 +1；目标 3 血不吃；两者手牌同为 5（都不触发强命）
    s.generals[0].hp = 4
    target.hp = 4
    const vBonus = slashTargetValue(s, target, slash, 1)
    target.hp = 3
    const vNoBonus = slashTargetValue(s, target, slash, 1)
    check('烈弓目标评分：体力≤目标（伤害+1）的目标分数更高',
        vBonus > vNoBonus, { vBonus, vNoBonus })
}

// ── 黄祖·断鞅：阶段结束人工选目标，命中伤害后才询问重铸，判定区也可重铸 ──
{
    const s = prep(['huangzu_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 99104)
    const hz = s.generals[0]
    hz.hand = []
    const slash = card('dy-end-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    s.discard = [slash]
    hz.duanyangPendingIds = [slash.id]
    s.deck = [
        card('dy-d1', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('dy-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('dy-d3', BasicCardName.PEACH, CardSuit.CLUB, 5),
        card('dy-d4', BasicCardName.PEACH, CardSuit.CLUB, 6),
        card('dy-d5', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('dy-d6', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('dy-d7', BasicCardName.DODGE, CardSuit.HEART, 10),
    ]
    const victim = s.generals[4]
    victim.hand = [card('dy-v-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    victim.judgeZone = [card('dy-v-le', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6, CardCategory.TRICK)]

    maybeHuangzuDuanyangEnd(s, hz)
    const targetPend = findPending(s, 'huangzu_shi_duanyang_target') as any
    check('断鞅：阶段结束时先弹出人工选目标（不自动打首位其他角色）',
        !!targetPend && (targetPend.context?.candidateIndices ?? []).includes(4)
        && !(targetPend.context?.candidateIndices ?? []).includes(0),
        { pending: targetPend?.context ?? null, queue: s.pendingResponseQueue.map((p: any) => p.type) })
    check('断鞅：选目标前不提前询问重铸/摸四',
        !findPending(s, 'huangzu_shi_duanyang_pick') && hz.hand.length === 0,
        { pick: !!findPending(s, 'huangzu_shi_duanyang_pick'), hand: hz.hand.length })

    const chooseRes = handleRespond(s, AI_PLAYER_ID, { targetIndex: 4 } as any)
    check('断鞅：选定目标后使用记下的【杀】并进入【闪】响应',
        !(chooseRes && 'error' in (chooseRes as any))
        && s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE),
        { res: chooseRes ?? null, queue: s.pendingResponseQueue.map((p: any) => p.type) })
    check('断鞅：目标尚未闪避/受伤前不提前询问重铸、不先摸四',
        !findPending(s, 'huangzu_shi_duanyang_pick') && hz.hand.length === 0,
        { pick: !!findPending(s, 'huangzu_shi_duanyang_pick'), hand: hz.hand.length })

    const declineRes = handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    const pickPend = findPending(s, 'huangzu_shi_duanyang_pick') as any
    check('断鞅：实际造成伤害后才询问重铸受伤角色区域牌',
        !(declineRes && 'error' in (declineRes as any))
        && !!pickPend && pickPend.context?.huangzu_shi_duanyang_victimIndex === 4,
        { res: declineRes ?? null, pick: pickPend?.context ?? null, queue: s.pendingResponseQueue.map((p: any) => p.type) })
    const cands: string[] = pickPend?.context?.candidateCardIds ?? []
    check('断鞅：判定区里的牌也进入重铸候选',
        cands.includes('dy-v-le') && cands.includes('dy-v-dodge'), cands)

    handleRespond(s, AI_PLAYER_ID, { cardIds: ['dy-v-le', 'dy-v-dodge'] } as any)
    check('断鞅：选择判定区牌可重铸（离开判定区）且黄祖摸四张',
        !victim.judgeZone.some((c: any) => c.id === 'dy-v-le')
        && hz.hand.length === 4,
        { judge: victim.judgeZone.map((c: any) => c.id), hz: hz.hand.length })
}

// ── 黄祖·断鞅：决斗中打出【杀】也算「不因使用失去手牌」 ──
{
    const s = prep(['huangzu_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 99105)
    const hz = s.generals[0]
    hz.hand = [card('dy-duel-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.pendingResponseQueue = [{
        type: ResponseType.ATTACK_DUEL,
        targetGeneralIndex: 0,
        context: {
            initiatorGeneralIndex: 3,
            duelTargetIndex: 3,
            requiredAttacks: 1,
            attacksReceived: 0,
        },
    }] as any
    const res = handleRespond(s, AI_PLAYER_ID, { cardId: 'dy-duel-slash' } as any)
    check('断鞅：决斗中打出的【杀】物理暂存到武将牌上（不因使用失去手牌）',
        !(res && 'error' in (res as any))
        && (hz.duanyangCards ?? []).some((c: any) => c.id === 'dy-duel-slash')
        && !s.discard.some((c: any) => c.id === 'dy-duel-slash'),
        { res: res ?? null, held: (hz.duanyangCards ?? []).map((c: any) => c.id), discard: s.discard.map((c: any) => c.id) })
}

// ── 黄祖·断鞅：重铸失去【杀】也触发 ──
{
    const s = prep(['huangzu_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 99108)
    const hz = s.generals[0]
    const slash = card('dy-recast-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    notifyRecast(s, hz, slash)
    check('断鞅：重铸失去的【杀】也物理暂存到武将牌上',
        (hz.duanyangCards ?? []).some((c: any) => c.id === 'dy-recast-slash'),
        (hz.duanyangCards ?? []).map((c: any) => c.id))
}

// ── 黄祖·鸱张选牌 AI：按伤害牌类型弃对应颜色安全牌，避开桃/闪/无懈 ──
{
    const s = prep(['huangzu_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 99106)
    const hz = s.generals[0]
    hz.hand = [
        card('cz-ai-safe', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('cz-ai-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('cz-ai-black', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ]
    s.generals[3].hp = 2
    s.generals[3].hand = [
        card('cz-ai-f1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('cz-ai-f2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
    ]
    const pCz: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'huangzu_shi_chizhang',
        candidateCardIds: hz.hand.map((c) => c.id),
        huangzu_shi_chizhang_use: {
            playerId: AI_PLAYER_ID, cardId: 'cz-ai-used', cardName: 'attack', targetIndices: [3],
        },
    } as any, 0, pCz)
    check('鸱张选牌 AI：【杀】优先弃红色安全牌压红【闪】（不弃红【闪】）',
        Array.isArray(pCz.cardIds) && pCz.cardIds.includes('cz-ai-safe')
        && !pCz.cardIds.includes('cz-ai-dodge'), pCz)

    hz.hand = [
        card('cz-ai-dodge2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('cz-ai-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('cz-ai-spade2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ]
    const pCzSafe: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'huangzu_shi_chizhang',
        candidateCardIds: hz.hand.map((c) => c.id),
        huangzu_shi_chizhang_use: {
            playerId: AI_PLAYER_ID, cardId: 'cz-ai-used2', cardName: 'attack', targetIndices: [3],
        },
    } as any, 0, pCzSafe)
    check('鸱张选牌 AI：没有红色安全牌时不拿闪/桃硬弃（放弃）',
        pCzSafe.action === 'decline', pCzSafe)
}

// ── 黄祖·断鞅重铸选牌 AI：对队友优先重铸兵乐等判定区牌 ──
{
    const s = prep(['huangzu_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 99107)
    const ally = s.generals[1]
    ally.hand = [card('dy-pick-hand', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    ally.judgeZone = [card('dy-pick-le', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6, CardCategory.TRICK)]
    const pDy: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'huangzu_shi_duanyang_pick',
        candidateCardIds: ['dy-pick-hand', 'dy-pick-le'],
        huangzu_shi_duanyang_victimIndex: 1,
    } as any, 0, pDy)
    check('断鞅重铸 AI：对队友优先重铸判定区里的【乐不思蜀】',
        Array.isArray(pDy.cardIds) && pDy.cardIds.includes('dy-pick-le')
        && !pDy.cardIds.includes('dy-pick-hand'), pDy)
}

finishChecks('乱斗池第四十二批')