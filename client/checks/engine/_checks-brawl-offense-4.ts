/**
 * 乱斗池非族系第二十七批·菜刀/多刀主题（SP华佗 / 胡遵 / 谋姜维）
 * 攻略规则见 docs/handbook/annotations/groups/{huatuo_sp,huzun,jiangwei_mou}.json。
 */
import { BasicCardName, CardSuit, Faction, ResponseType, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { dealDamage } from '../../src/engine/game-actions/damage'
import { respondChooseTarget, respondSkillPickCard, respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[乱斗池非族系第二十七批·菜刀/多刀主题（SP华佗/胡遵/谋姜维）]')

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
        g.hp = g.maxHp; g.hand = []; g.erCards = []
        g.huzunAnjingTurn = undefined; g.huzunAnjingCount = 0
        ;(g as any).huzunAnjingPromptTurn = undefined
        g.acquiredSkills = []; g.usedLimitedSkills = []; g.usedCardPhases = []
    }
    return s
}

// ── SP华佗·灭害：AI 优先打空手敌人，不把闪/桃当素材 ──
{
    const s = prep(['huatuo_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9621)
    const hua = s.generals[0]
    hua.hp = 4
    hua.hand = [
        card('mh-a1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('mh-a2', BasicCardName.ATTACK, CardSuit.CLUB, 6),
        card('mh-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 7),
        card('mh-peach', BasicCardName.PEACH, CardSuit.HEART, 8),
    ] as any
    s.generals[3].hand = []                // 空手，刺【杀】必然命中
    s.attackUsedThisTurn = 99            // 本回合普通【杀】次数已用完，只可能走灭害
    s.generals[4].hp = 4; s.generals[4].hand = [card('e4-1', BasicCardName.DODGE, CardSuit.HEART, 2), card('e4-2', BasicCardName.DODGE, CardSuit.DIAMOND, 3)] as any
    s.generals[5].hand = [card('e5-1', BasicCardName.ATTACK, CardSuit.HEART, 2), card('e5-2', BasicCardName.DODGE, CardSuit.DIAMOND, 3)] as any
    const played = aiPlayOne(s, AI_PLAYER_ID)
    const remain = hua.hand.map(c => c.id).sort().join(',')
    check('灭害 AI：优先把刺【杀】打向空手敌人（无闪可响应）', played === true
        && s.pendingResponseQueue[0]?.targetGeneralIndex === 3, `${played} ${JSON.stringify(s.pendingResponseQueue[0] ?? null)}`)
    check('灭害 AI：两张素材避开闪/桃，保留防御牌', remain === 'mh-dodge,mh-peach', remain)
}

// ── 胡遵·斩涛：改为运行期确认窗口；AI 确认后才判定反击 ──
{
    const s = prep(['huzun', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9622)
    const hz = s.generals[0]
    hz.hp = 4
    const enemy = s.generals[3]
    const dmgCard = card('hz-dmg', BasicCardName.ATTACK, CardSuit.CLUB, 5)
    enemy.hand = [dmgCard] as any
    s.deck = [card('hz-j1', BasicCardName.ATTACK, CardSuit.HEART, 1), card('hz-j2', BasicCardName.ATTACK, CardSuit.HEART, 13), card('hz-j3', BasicCardName.ATTACK, CardSuit.HEART, 12)] as any
    dealDamage(s, enemy, hz, 1, dmgCard.id, {})
    const p = findPending(s, 'huzun_zhantao')
    check('斩涛：受到有点数牌伤害后弹出“是否发动斩涛”确认窗口',
        !!p && p.context?.skillId === 'huzun_zhantao', p?.context?.skillId)
    const payload: any = {}
    if (p) respondSkillActivateConfirm(s, hz.playerId, p.context as any, 0, payload)
    check('斩涛 AI：无代价判定反击，确认发动', payload.action === 'confirm', payload)
    const beforeDiscard = s.discard.length
    const res = p ? handleRespond(s, hz.playerId, { action: 'confirm' } as any) : undefined
    check('斩涛：确认后消耗判定牌并清掉该确认窗口',
        !(res && 'error' in res) && s.discard.length === beforeDiscard + 1
            && !s.pendingResponseQueue.some(x => (x.context as any)?.skillId === 'huzun_zhantao'), res)
}

// ── 胡遵·安境：改为运行期确认+选受伤角色；AI 只给己方受伤角色，优先低体力 ──
{
    const s = prep(['huzun', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9623)
    const hz = s.generals[0]
    hz.hp = 4
    const ally = s.generals[1]
    ally.hp = 2
    const enemy = s.generals[3]
    enemy.hp = 2
    const enemy2 = s.generals[4]
    enemy2.hp = 4
    s.deck = [card('hj-d1', BasicCardName.ATTACK, CardSuit.HEART, 1), card('hj-d2', BasicCardName.ATTACK, CardSuit.HEART, 2), card('hj-d3', BasicCardName.ATTACK, CardSuit.HEART, 3)] as any
    dealDamage(s, hz, enemy2, 1) // 先让胡遵对满血敌人造成伤害，触发安境询问
    const p = findPending(s, 'huzun_anjing')
    check('安境：造成伤害后弹出“是否发动安境”确认窗口并列出受伤候选',
        !!p && p.context?.skillId === 'huzun_anjing'
            && Array.isArray((p.context as any).targetCandidates)
            && (p.context as any).targetCandidates.includes(1)
            && (p.context as any).targetCandidates.includes(3), p?.context?.skillId)
    const payload: any = {}
    if (p) respondSkillActivateConfirm(s, hz.playerId, p.context as any, 0, payload)
    check('安境 AI：只给己方受伤角色补牌回血，不资敌', payload.action === 'confirm'
        && Array.isArray(payload.targetIndices) && payload.targetIndices.length === 1
        && payload.targetIndices[0] === 1, payload)
    const allyHand = ally.hand.length
    const enemyHp = enemy.hp
    if (p) handleRespond(s, hz.playerId, payload as any)
    check('安境：确认后选中的受伤队友摸1回1，敌方受伤角色不获益',
        ally.hp === 3 && ally.hand.length === allyHand + 1 && enemy.hp === enemyHp,
        `ally hp=${ally.hp} hand=${ally.hand.length} enemy hp=${enemy.hp}`)
}

// ── 谋姜维·燃己：阶段数=体力值时可同时获得困奋+诈降；满血满牌 AI 不强行觉醒 ──
{
    const s = prep(['jiangwei_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9624)
    const jw = s.generals[0]
    jw.hp = 4; jw.hand = [
        card('jw-1', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('jw-2', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('jw-3', BasicCardName.ATTACK, CardSuit.HEART, 3),
        card('jw-4', BasicCardName.ATTACK, CardSuit.DIAMOND, 4),
    ] as any
    const fullCtx: any = { skillId: 'jiangwei_mou_ranji', options: [
        { action: 'both', label: '同时获得' }, { action: 'zhaoxiang', label: '诈降' }, { action: 'decline', label: '不发动' },
    ] }
    const fullPayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, fullCtx, 0, fullPayload)
    check('燃己 AI：满血满牌时保留限定技，不低收益觉醒', fullPayload.action === 'decline', fullPayload)
    jw.hp = 2
    const bothPayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, fullCtx, 0, bothPayload)
    check('燃己 AI：条件同时满足时选择同时获得困奋与诈降', bothPayload.action === 'both', bothPayload)

    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0,
        context: { skillId: 'jiangwei_mou_ranji', skillName: '燃己', options: fullCtx.options },
    } as any]
    jw.usedLimitedSkills = []
    jw.acquiredSkills = []
    handleRespond(s, AI_PLAYER_ID, { action: 'both' } as any)
    check('燃己：选择“同时获得”后困奋与诈降都进入已获得技能',
        (jw.acquiredSkills ?? []).includes('jiangwei_mou_kunfen')
            && (jw.acquiredSkills ?? []).includes('huanggai_zhaxiang'),
        (jw.acquiredSkills ?? []).join(','))
    s.pendingResponseQueue = []
}

// ── 谋姜维·逐日：手牌少不硬拼；低血线没赢选失去技能；拼点用大点废牌；赢了用拼点牌 ──
{
    const s = prep(['jiangwei_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9625)
    const jw = s.generals[0]
    jw.hand = [card('zr-one', BasicCardName.ATTACK, CardSuit.SPADE, 9)] as any
    s.generals[3].hand = [card('zr-e1', BasicCardName.ATTACK, CardSuit.HEART, 1)] as any
    s.generals[4].hand = [
        card('zr-e2', BasicCardName.ATTACK, CardSuit.HEART, 2),
        card('zr-e3', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
    ] as any
    const lowHand: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, { skillId: 'jiangwei_mou_zhuri', candidateIndices: [3, 4] } as any, 0, lowHand)
    check('逐日 AI：手里只有一张牌时不硬拼，选择放弃', lowHand.action === 'decline', lowHand)

    jw.hand.push(card('zr-two', BasicCardName.ATTACK, CardSuit.CLUB, 4), card('zr-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 10)) as any
    const pickTarget: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, { skillId: 'jiangwei_mou_zhuri', candidateIndices: [3, 4] } as any, 0, pickTarget)
    check('逐日 AI：优先与手牌最少（较难有大点）的敌人拼点', pickTarget.targetIndex === 3 && !pickTarget.action, pickTarget)

    const pickCard: any = {}
    jw.hand.push(card('zr-big', BasicCardName.ATTACK, CardSuit.SPADE, 13)) as any
    ;(s as any).pindian = { skillId: 'jiangwei_mou_zhuri' }
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'pindian', mode: 'pindian', count: 1, candidateCardIds: jw.hand.map(c => c.id),
    } as any, 0, pickCard)
    check('逐日拼点选牌：用手里的大点牌，不优先交出闪/桃',
        pickCard.cardIds?.[0] === 'zr-big', pickCard)

    jw.hp = 1
    const loseLow: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'jiangwei_mou_zhuri_lose',
        options: [{ action: 'loseHp', label: '失去1点体力' }, { action: 'loseSkill', label: '失去此技能' }],
    } as any, 0, loseLow)
    check('逐日没赢 AI：低血线选择失去技能直到回合结束，不继续失血', loseLow.action === 'loseSkill', loseLow)
    jw.hp = 4
    const loseHigh: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'jiangwei_mou_zhuri_lose',
        options: [{ action: 'loseHp', label: '失去1点体力' }, { action: 'loseSkill', label: '失去此技能' }],
    } as any, 0, loseHigh)
    check('逐日没赢 AI：血线健康时可选择失去1点体力保住本回合后续阶段', loseHigh.action === 'loseHp', loseHigh)

    const usePay: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'jiangwei_mou_zhuri_use',
        options: [{ action: 'use:card-1', label: '使用' }, { action: 'decline', label: '放弃' }],
    } as any, 0, usePay)
    check('逐日拼赢 AI：有拼点牌可使用时优先使用而不是放弃', usePay.action === 'use:card-1', usePay)
}

finishChecks('乱斗池非族系第二十七批·菜刀/多刀主题（SP华佗/胡遵/谋姜维）')