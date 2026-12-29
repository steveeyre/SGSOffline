/**
 * 乱斗池非族系第三十七批（SP赵俨 / 赵云 / 谋赵云）
 * 覆盖：抚宁发动时机与弃牌保装备 AI、秉纪攻击范围一致性；
 * 诈夺 AI 规避决斗风险/成对选敌与杀目标；谋赵云龙胆增补桃/当桃救援、
 * 积著协力对象/亮牌/伤害/牌名 AI 与只移动本次亮出牌的范围修正。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, Faction, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { currentPhaseKey } from '../../src/engine/game-actions/base'
import { chooseBingjiCard } from '../../src/engine/game-actions/skill-asks-branches'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { respondPeachSave } from '../../src/engine/ai-respond/peach-save'
import { getAttackRange } from '../../src/engine/game-state'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks, findPending } from '../harness'

console.log('[乱斗池非族系第三十七批（SP赵俨/赵云/谋赵云）]')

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
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.equip = {} as any; g.judgeZone = []
        g.chained = false; g.usedLimitedSkills = []; g.acquiredSkills = []
        g.kingdomOverride = undefined
        g.skillsUsedThisTurn = []
    }
    return s
}

// ── SP赵俨·抚宁 AI：能直接秉纪就先不开抚宁；第三次只在卡单花色且牌多时开 ──
{
    const s = prep(['zhaoyan_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99301)
    const me = s.generals[0]
    me.hand = [card('sp-fn-atk', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    check('抚宁：构建局面中敌人 5 在攻击范围内、敌人 3 在范围外',
        getAttackRange(me, s.generals[5], s.generals).inRange
        && !getAttackRange(me, s.generals[3], s.generals).inRange,
        { in5: getAttackRange(me, s.generals[5], s.generals), in3: getAttackRange(me, s.generals[3], s.generals) })
    const payload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'zhaoyan_sp_funing' } as any, 0, payload)
    check('抚宁 AI：能用现有单花色手牌直接秉纪时先不发动抚宁',
        payload.action !== 'confirm', payload)

    me.funingTurn = s.turnSerial
    me.funingCount = 2
    me.hand = [
        card('sp-fn-mix1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('sp-fn-mix2', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    const payload2: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'zhaoyan_sp_funing' } as any, 0, payload2)
    check('抚宁 AI：第三次（X=3）手牌不卡单花色时不再白亏牌',
        payload2.action !== 'confirm', payload2)

    me.bingjiPhaseKey = currentPhaseKey(s)
    me.bingjiSuits = [CardSuit.SPADE]
    me.hand = Array.from({ length: 4 }, (_, i) =>
        card('sp-fn-stuck' + i, BasicCardName.ATTACK, CardSuit.SPADE, 2 + i))
    const payload3: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'zhaoyan_sp_funing' } as any, 0, payload3)
    check('抚宁 AI：第三次卡死单花色且手牌>3时发动抚宁过牌换花色',
        payload3.action === 'confirm', payload3)
}

// ── SP赵俨·抚宁 AI 弃牌：先弃手牌，装备留作后续弃牌空间 ──
{
    const s = prep(['zhaoyan_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99302)
    const me = s.generals[0]
    const handCard = card('sp-fn-hand', BasicCardName.PEACH, CardSuit.HEART, 3)
    const equipCard = card('sp-fn-eq', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    me.hand = [handCard]
    me.equip = { [EquipSlot.WEAPON]: equipCard } as any
    const payload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'zhaoyan_sp_funing_discard',
        candidateCardIds: [handCard.id, equipCard.id],
        zhaoyan_sp_funing_discardCount: 1,
    } as any, 0, payload)
    check('抚宁 AI：弃牌阶段优先弃手牌、保留装备',
        Array.isArray(payload.cardIds) && payload.cardIds.includes(handCard.id)
        && !payload.cardIds.includes(equipCard.id),
        payload)
}

// ── SP赵俨·秉纪：选目标与结算都按攻击范围过滤，不再给远距离目标无距离开绿灯 ──
{
    const s = prep(['zhaoyan_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99303)
    const me = s.generals[0]
    me.hand = [card('sp-bj-spade', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    const pending: any = {
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'zhaoyan_sp_bingji_choose' },
    }
    s.pendingResponseQueue = [pending]
    chooseBingjiCard(s, me, pending, { action: 'slash', targetIndices: [3] } as any)
    const ask = findPending(s, 'zhaoyan_sp_bingji_target') as any
    const cands: number[] = ask?.context?.candidateIndices ?? []
    check('秉纪：选目标窗口按攻击范围过滤（远处敌人 3 被排除，近处敌人 5 保留）',
        !!ask && cands.includes(5) && !cands.includes(3),
        { ask: !!ask, cands, queue: s.pendingResponseQueue.map((p: any) => p.context?.skillId) })
    check('秉纪：预先点选远距离目标不会绕过范围直接结算【杀】',
        !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE)
        && !s.log.some((l: any) => String(l.text ?? '').includes('距离太远')),
        { queue: s.pendingResponseQueue.map((p: any) => p.type) })
}

// ── 赵云·诈夺 AI：两个敌人皆高决斗风险时放弃；只有一名敌人时不拉队友凑数 ──
{
    const s = prep(['zhaoyun', 'sunquan', 'huatuo'], ['lvbu', 'xiahoudun', 'guojia'], 99304)
    const me = s.generals[0]
    me.hp = 4
    me.hand = Array.from({ length: 2 }, (_, i) =>
        card('zd-h' + i, BasicCardName.ATTACK, CardSuit.SPADE, 2 + i))
    for (const idx of [3, 4]) {
        s.generals[idx].hand = [
            card('zd-e' + idx + '-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('zd-e' + idx + '-b', BasicCardName.DODGE, CardSuit.HEART, 8),
        ]
    }
    // 第三名敌人无牌可拿，确保参与选择的只有两名高决斗风险敌人
    s.generals[5].hand = []
    const payload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'zhaoyun_zhaduo' } as any, 0, payload)
    check('诈夺 AI：敌人全是无双/卖血反伤时放弃发动，避免白挨决斗',
        payload.action !== 'confirm', payload)

    const s2 = prep(['zhaoyun', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99305)
    const me2 = s2.generals[0]
    me2.hp = 4
    me2.hand = Array.from({ length: 2 }, (_, i) =>
        card('zd2-h' + i, BasicCardName.ATTACK, CardSuit.SPADE, 2 + i))
    s2.generals[3].hand = [card('zd2-one', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s2.generals[4].hand = []
    s2.generals[5].hand = []
    s2.generals[1].hand = [card('zd2-ally', BasicCardName.ATTACK, CardSuit.SPADE, 6)]
    const payload2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, { skillId: 'zhaoyun_zhaduo' } as any, 0, payload2)
    check('诈夺 AI：仅一名敌人持牌时放弃，不拉队友凑第二目标',
        payload2.action !== 'confirm', payload2)

    const s3 = prep(['zhaoyun', 'sunquan', 'huatuo'], ['sunquan', 'zhenji', 'huatuo'], 99306)
    extendPrepThree(s3)
    const payload3: any = {}
    respondSkillActivateConfirm(s3, AI_PLAYER_ID, { skillId: 'zhaoyun_zhaduo' } as any, 0, payload3)
    check('诈夺 AI：两名以上敌人且有低风险决斗对象时正常发动',
        payload3.action === 'confirm', payload3)
}

function extendPrepThree(s: any) {
    const me = s.generals[0]
    me.hp = 4
    me.hand = Array.from({ length: 2 }, (_, i) =>
        card('zd3-h' + i, BasicCardName.ATTACK, CardSuit.SPADE, 2 + i))
    for (const idx of [3, 4, 5]) {
        s.generals[idx].hand = [
            card('zd3-e' + idx + '-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('zd3-e' + idx + '-b', BasicCardName.DODGE, CardSuit.HEART, 8),
        ]
    }
}

// ── 赵云·诈夺 AI：成对选敌优先手牌多者；杀目标避开把危险角色留给决斗 ──
{
    const s = prep(['zhaoyun', 'sunquan', 'huatuo'], ['sunquan', 'zhenji', 'guojia'], 99307)
    const makeHand = (prefix: string, n: number) => Array.from({ length: n }, (_, i) =>
        card(prefix + i, BasicCardName.ATTACK, CardSuit.SPADE, 2 + i))
    s.generals[3].hand = makeHand('zd4-e3-', 4)
    s.generals[4].hand = makeHand('zd4-e4-', 3)
    s.generals[5].hand = makeHand('zd4-e5-', 1)
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'zhaoyun_zhaduo', candidateIndices: [3, 4, 5],
    } as any, 0, payload)
    check('诈夺 AI：两名目标优先选择持牌更多的敌人',
        Array.isArray(payload.targetIndices) && payload.targetIndices.length === 2
        && payload.targetIndices.includes(3) && !payload.targetIndices.includes(5),
        payload)

    const s2 = prep(['zhaoyun', 'sunquan', 'huatuo'], ['lvbu', 'sunquan', 'guojia'], 99308)
    s2.generals[3].hp = 2
    s2.generals[3].hand = [
        card('zd5-lv-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zd5-lv-b', BasicCardName.DODGE, CardSuit.HEART, 8),
    ]
    s2.generals[4].hp = 2
    s2.generals[4].hand = [card('zd5-sq-a', BasicCardName.ATTACK, CardSuit.CLUB, 6)]
    const payload2: any = {}
    respondChooseTarget(s2, AI_PLAYER_ID, {
        skillId: 'zhaoyun_zhaduo_slash', candidateIndices: [3, 4],
    } as any, 0, payload2)
    check('诈夺 AI：把无双敌人安排为【杀】目标、别让他当决斗发起者',
        payload2.targetIndex === 3, payload2)
}

// ── 谋赵云·龙胆：增补基本牌框 AI 优先给转化后框补【桃】 ──
{
    const s = prep(['zhaoyun_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99309)
    const payload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhaoyun_mou_longdan',
        mode: 'longdan_add',
        options: [
            { action: 'in:peach', label: '转化前框添加【桃】' },
            { action: 'out:peach', label: '转化后框添加【桃】' },
            { action: 'decline', label: '暂不添加' },
        ],
    } as any, 0, payload)
    check('龙胆 AI：补充基本牌框优先选转化后框【桃】',
        payload.action === 'out:peach', payload)
}

// ── 谋赵云·龙胆当桃：引擎允许 + AI 选用 + 摸一张牌与每回合限一次 ──
{
    const s = prep(['zhaoyun_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99310)
    const me = s.generals[0]
    const dying = s.generals[1]
    dying.hp = 0
    dying.alive = true
    me.hand = [card('md-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    ;(me as any).zhaoyunMouLongdanOutput = [BasicCardName.ATTACK, BasicCardName.DODGE, BasicCardName.PEACH]
    s.deck = [card('md-drawn', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 0,
        context: {
            attackerGeneralIndex: 3,
            dyingGeneralIndex: 1,
            remainingAskers: [],
            neededHp: 1,
            dyingFromDamage: false,
        },
    }] as any
    const res: any = handleRespond(s, AI_PLAYER_ID, { action: 'peach', cardId: 'md-atk' } as any)
    check('龙胆当桃：转化后框含【桃】时可将【杀】当【桃】救队友并摸一张牌',
        !(res && 'error' in res) && dying.hp === 1 && (me as any).zhaoyunMouLongdanUsed === true
        && me.hand.some((c: any) => c.id === 'md-drawn')
        && s.log.some((l: any) => String(l.text ?? '').includes('龙胆')),
        { res, hp: dying.hp, used: (me as any).zhaoyunMouLongdanUsed, hand: me.hand.map((c: any) => c.id) })

    const s2 = prep(['zhaoyun_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99311)
    const me2 = s2.generals[0]
    const dying2 = s2.generals[1]
    dying2.hp = 0
    dying2.alive = true
    me2.hand = [card('md-atk2', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    ;(me2 as any).zhaoyunMouLongdanOutput = [BasicCardName.ATTACK, BasicCardName.DODGE, BasicCardName.PEACH]
    const pending2: any = {
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 0,
        context: {
            attackerGeneralIndex: 3,
            dyingGeneralIndex: 1,
            remainingAskers: [],
            neededHp: 1,
            dyingFromDamage: false,
        },
    }
    s2.pendingResponseQueue = [pending2]
    const payload2: any = {}
    respondPeachSave(s2, AI_PLAYER_ID, pending2, pending2.context, 0, payload2, [], {})
    check('龙胆当桃 AI：无真【桃】时自动选择龙胆牌救人',
        payload2.action === 'peach' && payload2.cardId === 'md-atk2', payload2)
}

// ── 谋赵云·积著：协力对象选最近下家队友；亮牌/伤害/牌名 AI ──
{
    const s = prep(['zhaoyun_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99312)
    s.generals[1].hand = [card('jz-partner1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[2].hand = [card('jz-partner2', BasicCardName.DODGE, CardSuit.HEART, 5)]
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'zhaoyun_mou_jizhu', mode: 'jizhu_partner', candidateIndices: [2, 1, 5, 4, 3],
    } as any, 0, payload)
    check('积著 AI：协力对象优先离自己最近的下家队友（选 1 而不是 2）',
        payload.targetIndex === 1, payload)

    const partner = s.generals[1]
    partner.hand = [
        card('jz-r1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jz-r2', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('jz-r3', BasicCardName.PEACH, CardSuit.CLUB, 4),
        card('jz-r4', BasicCardName.WINE, CardSuit.DIAMOND, 6),
    ]
    const revealPayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhaoyun_mou_jizhu', mode: 'jizhu_reveal', count: 0,
        candidateCardIds: partner.hand.map((c: any) => c.id),
    } as any, 1, revealPayload)
    check('积著 AI：队友发起协力时亮出全部牌以触发>3伤害并推进龙胆',
        revealPayload.action === 'confirm' && Array.isArray(revealPayload.cardIds)
        && revealPayload.cardIds.length === 4, revealPayload)

    const enemyOwnerPayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhaoyun_mou_jizhu', mode: 'jizhu_reveal', count: 3,
        candidateCardIds: partner.hand.map((c: any) => c.id),
    } as any, 1, enemyOwnerPayload)
    check('积著 AI：敌方发起协力时只亮一张最低价值牌，避免送伤害',
        enemyOwnerPayload.action === 'confirm' && Array.isArray(enemyOwnerPayload.cardIds)
        && enemyOwnerPayload.cardIds.length === 1, enemyOwnerPayload)

    s.generals[4].hp = 1
    const dmgPayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhaoyun_mou_jizhu', mode: 'jizhu_damage', count: 0,
        targetCandidates: [1, 3, 4],
    } as any, 0, dmgPayload)
    check('积著 AI：造成伤害目标选敌方残血角色',
        dmgPayload.action === 'confirm' && Array.isArray(dmgPayload.targetIndices)
        && dmgPayload.targetIndices[0] === 4, dmgPayload)

    const owner = s.generals[0]
    ;(owner as any).zhaoyunMouJizhuCards = [card('jz-pile-atk', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    const namePayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhaoyun_mou_jizhu', mode: 'jizhu_name', count: 0,
        targetIndices: [1],
        zhaoyun_mou_jizhu_revealIds: ['jz-r1', 'jz-r2'],
        options: [
            { action: `name:${BasicCardName.ATTACK}`, label: '攻击' },
            { action: `name:${BasicCardName.DODGE}`, label: '闪' },
        ],
    } as any, 0, namePayload)
    check('积著 AI：选已有牌名之外的新牌名以增加出杀次数',
        namePayload.action === `name:${BasicCardName.DODGE}`, namePayload)
}

// ── 谋赵云·积著：置为积著牌只移动本次亮出的牌，不拿走伙伴未亮出的同名牌 ──
{
    const s = prep(['zhaoyun_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99313)
    const owner = s.generals[0]
    const partner = s.generals[1]
    partner.hand = [
        card('jz-only-r1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jz-only-r2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('jz-only-r3', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: {
            skillId: 'zhaoyun_mou_jizhu',
            skillName: '积著',
            mode: 'jizhu_name',
            count: 0,
            targetIndices: [1],
            zhaoyun_mou_jizhu_revealIds: ['jz-only-r1'],
            options: [{ action: `name:${BasicCardName.ATTACK}`, label: '攻击' }],
        },
    }] as any
    handleRespond(s, owner.playerId, { action: `name:${BasicCardName.ATTACK}` } as any)
    const pile = ((owner as any).zhaoyunMouJizhuCards ?? []) as any[]
    check('积著：只将本次亮出的那张攻击牌置为积著牌',
        pile.length === 1 && pile[0].id === 'jz-only-r1',
        { pile: pile.map((c: any) => c.id), partnerHand: partner.hand.map((c: any) => c.id) })
    check('积著：伙伴未亮出的同名牌留在手牌中',
        partner.hand.some((c: any) => c.id === 'jz-only-r2')
        && partner.hand.some((c: any) => c.id === 'jz-only-r3')
        && partner.hand.length === 2,
        partner.hand.map((c: any) => c.id))
}

finishChecks('乱斗池第三十七批')