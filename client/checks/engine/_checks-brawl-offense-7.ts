/**
 * 乱斗池非族系第三十批·菜刀/多刀主题（SP马超 / 星马岱 / 谋孟获）
 * 攻略规则见 docs/handbook/annotations/groups/{machao_sp,madai_xing,menghuo_mou}.json。
 */
import { BasicCardName, CardSuit, Faction, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { respondChooseTarget, respondSkillPickCard, respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { getAttackRange } from '../../src/engine/game-state'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[乱斗池非族系第三十批·菜刀/多刀主题（SP马超/星马岱/谋孟获）]')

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
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
        g.chained = false; g.usedLimitedSkills = []; g.acquiredSkills = []
        g.jixuTurn = undefined; g.zailiTurn = undefined; g.jixuCardId = undefined
        g.jixuDamageCardId = undefined; g.jixuDamageDone = false
        g.shichouCardId = undefined; g.shichouDamage = 0
    }
    return s
}

// ── SP马超·誓仇：已损失体力 X = 额外目标数，AI 应把多目标铺满而不是只多打一个 ──
{
    const s = prep(['machao_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9801)
    const mc = s.generals[0]
    mc.hp = 2 // 已损 2：誓仇可多指定 2 名角色（共 3 目标）
    for (const idx of [3, 4, 5]) s.generals[idx].hp = 2 // 体力 ≤ 马超 → 追击视距离为 1
    mc.hand = [card('mc-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as any
    const played = aiPlayOne(s, AI_PLAYER_ID)
    const dodgeTargets = s.pendingResponseQueue
        .filter((p: any) => p.type === ResponseType.DODGE)
        .map((p: any) => p.targetGeneralIndex)
        .sort((a: number, b: number) => a - b)
    check('誓仇 AI：已损失2点体力时【杀】铺满 3 个目标（原目标+2额外目标）',
        played === true && dodgeTargets.length === 3 && dodgeTargets.join(',') === '3,4,5',
        { played, dodgeTargets, queue: s.pendingResponseQueue.length })
}
{
    const s = prep(['machao_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9802)
    const mc = s.generals[0]
    mc.hp = 2
    s.generals[3].hp = 2 // 远位但体力 <= 马超：距离视为 1
    s.generals[4].hp = 4 // 远位且体力更高：不享受追击
    check('追击：对体力不大于自己的角色计算距离视为 1，对更高体力仍受距离限制',
        getAttackRange(mc, s.generals[3], s.generals).inRange === true
            && getAttackRange(mc, s.generals[4], s.generals).inRange === false,
        { lowHp: getAttackRange(mc, s.generals[3], s.generals),
            highHp: getAttackRange(mc, s.generals[4], s.generals) })
}

// ── 星马岱·隐锋：自己低血线选②回收伤害牌，避免选①把回复锁死 ──
{
    const s = prep(['madai_xing', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9803)
    const md = s.generals[0]
    md.hp = 2; md.maxHp = 4
    const dmgCard = card('md-dmg', BasicCardName.ATTACK, CardSuit.CLUB, 5)
    s.discard = [dmgCard] as any
    const yinfengCtx: any = {
        skillId: 'madai_xing_yinfeng',
        madai_xing_yinfeng_attackerIndex: 3,
        madai_xing_yinfeng_targetIndex: 0,
        madai_xing_yinfeng_cardId: dmgCard.id,
    }
    const lowPayload: any = {}
    respondSkillActivateConfirm(s, md.playerId, yinfengCtx, 0, lowPayload)
    check('隐锋 AI：自己受伤且体力≤2时选择②回收伤害牌并减上限（不选锁回复的①）',
        lowPayload.action === 'maxHp', lowPayload)
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0,
        context: yinfengCtx,
    } as any]
    md.hand = []; md.hp = 2; md.maxHp = 4
    s.deck = [card('md-draw', BasicCardName.DODGE, CardSuit.HEART, 3)] as any
    handleRespond(s, AI_PLAYER_ID, { action: 'maxHp' } as any)
    check('隐锋：选②后受伤角色拿回伤害牌、上限-1，并触发陇骁摸一张',
        md.maxHp === 3 && md.hand.some(c => c.id === 'md-dmg') && md.hand.length === 2,
        { maxHp: md.maxHp, hand: md.hand.map(c => c.id) })

    md.hp = 4; md.maxHp = 4
    const healthyPayload: any = {}
    respondSkillActivateConfirm(s, md.playerId, { ...yinfengCtx, madai_xing_yinfeng_targetIndex: 0 }, 0, healthyPayload)
    check('隐锋 AI：自己血线健康时选①封本回合回复', healthyPayload.action === 'noHeal', healthyPayload)

    const enemyPayload: any = {}
    respondSkillActivateConfirm(s, md.playerId, {
        ...yinfengCtx, madai_xing_yinfeng_attackerIndex: 0, madai_xing_yinfeng_targetIndex: 3,
    }, 0, enemyPayload)
    check('隐锋 AI：敌方目标进入濒死线时选①封死桃酒回复', enemyPayload.action === 'noHeal', enemyPayload)
}

// ── 星马岱·决仇：残局压残血上限，自己已损血时只要敌方净损失更大也值得交 ──
{
    const s = prep(['madai_xing', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9804)
    const md = s.generals[0]
    md.hp = 3; md.maxHp = 4 // 自己已损 1
    const foe = s.generals[5] // 距离1邻座敌人
    foe.hp = 1; foe.maxHp = 4 // 敌方净损 3 > 自己损 1，且已残血
    const played = aiPlayOne(s, AI_PLAYER_ID)
    check('决仇 AI：自己已损体力但邻座敌人残血时仍发动压上限（不再要求自己满血）',
        played === true && md.usedLimitedSkills.includes('madai_xing_juechou')
            && foe.maxHp === 1 && md.maxHp === 3,
        { played, used: md.usedLimitedSkills, foeMaxHp: foe.maxHp, selfMaxHp: md.maxHp })
}

// ── 谋孟获·击虚：换牌不把响应牌递给对手，优先拿走对方的响应牌；决斗铺等量敌人 ──
{
    const s = prep(['menghuo_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9805)
    const mh = s.generals[0]
    mh.hand = [
        card('jx-dodge', BasicCardName.DODGE, CardSuit.HEART, 7),
        card('jx-low', BasicCardName.ATTACK, CardSuit.SPADE, 2),
    ] as any
    const selfPick: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'menghuo_mou_jixu_swap', count: 0, minCount: 0,
        menghuo_mou_jixu_swapStage: 'self', menghuo_mou_jixu_targetIndex: 3,
        menghuo_mou_jixu_damageName: String(BasicCardName.ATTACK),
        candidateCardIds: ['jx-dodge', 'jx-low'],
    } as any, 0, selfPick)
    check('击虚 AI：自己交出的牌避开【闪】等响应牌，优先给低价值牌',
        selfPick.cardIds?.length === 1 && selfPick.cardIds[0] === 'jx-low', selfPick)
}
{
    const s = prep(['menghuo_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9806)
    const foe = s.generals[3]
    foe.hand = [
        card('foe-peach', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('foe-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
    ] as any
    const foePick: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'menghuo_mou_jixu_swap', count: 0, minCount: 0,
        menghuo_mou_jixu_swapStage: 'foe', menghuo_mou_jixu_targetIndex: 3,
        menghuo_mou_jixu_damageName: String(BasicCardName.ATTACK),
        candidateCardIds: ['foe-peach', 'foe-dodge'],
    } as any, 0, foePick)
    check('击虚 AI：从目标手里优先拿走能响应【杀】的【闪】保后续命中',
        foePick.cardIds?.length === 1 && foePick.cardIds[0] === 'foe-dodge', foePick)
}
{
    const s = prep(['menghuo_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9807)
    const mh = s.generals[0]
    mh.hand = [
        card('jd-a', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('jd-d', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('jd-p', BasicCardName.PEACH, CardSuit.HEART, 5),
    ] as any
    s.generals[5].alive = false // 剩 2 名敌人
    const duelPick: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'menghuo_mou_jixu_duel_pick', count: 3, minCount: 1,
        candidateCardIds: ['jd-a', 'jd-d', 'jd-p'],
    } as any, 0, duelPick)
    check('击虚 AI：印决斗张数取至多敌人数量（不把多余牌丢去决斗队友），优先低价值牌',
        duelPick.cardIds?.length === 2 && duelPick.cardIds.includes('jd-a'), duelPick)
}
{
    const s = prep(['menghuo_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9808)
    s.generals[1].hand = []
    s.generals[3].hand = [card('e3-a', BasicCardName.ATTACK, CardSuit.CLUB, 1), card('e3-b', BasicCardName.ATTACK, CardSuit.CLUB, 2)] as any
    s.generals[4].hand = []
    const targetPick: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'menghuo_mou_jixu_duel_target', candidateIndices: [1, 3, 4],
    } as any, 0, targetPick)
    check('击虚·决斗目标 AI：优先选手牌最少的敌人（空手最优），不选队友',
        targetPick.targetIndex === 4, targetPick)
}

finishChecks('乱斗池非族系第三十批·菜刀/多刀主题（SP马超/星马岱/谋孟获）')