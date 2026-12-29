/**
 * 乱斗池非族系第三十九批（谋公孙瓒 / 谋关羽 / 灵雎）
 * 覆盖：剿狄分支配对与额外目标时机、保京目标/方向 AI、倾袭式选牌 AI；
 * 威势①人工选牌代价与 AI 保留关键牌、倨傲目标/选项/弃牌 AI；
 * 竭缘加伤/减伤取舍与焚心 AI。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, Faction, ResponseType,
    TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { maybeJiaodiDefer, maybeJiaodiSlash } from '../../src/engine/game-actions/gongsunzan-mou-skills'
import { maybeGuanyuMouWeishiDefer } from '../../src/engine/game-actions/five-new-generals-skills'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks, findPending } from '../harness'

console.log('[乱斗池非族系第三十九批（谋公孙瓒/谋关羽/灵雎）]')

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

function rangeWeapon(id: string, range: number) {
    return card(id, EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: range })
}

// ── 谋公孙瓒·剿狄：分支配对与额外目标时机 ──
{
    const s = prep(['gongsunzan_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99501)
    const gs = s.generals[0]
    const tgt = s.generals[3]
    tgt.hand = [card('jd-hand', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    maybeJiaodiSlash(s, gs, card('jd-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7), [tgt])
    const gain = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'gongsunzan_mou_jiaodi_gain')
    const discard = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'gongsunzan_mou_jiaodi_discard')
    check('剿狄：目标攻击范围不大于你时，走“伤害+1并获其一张手牌”（不是弃其区域牌）',
        !!gain && !discard, s.pendingResponseQueue.map((p: any) => p.context?.skillId))

    const s2 = prep(['gongsunzan_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99502)
    const gs2 = s2.generals[0]
    gs2.hp = 2
    const tgt2 = s2.generals[3]
    tgt2.hand = [card('jd2-hand', BasicCardName.DODGE, CardSuit.HEART, 2)]
    tgt2.equip = { [EquipSlot.WEAPON]: rangeWeapon('jd2-weapon', 3) } as any
    maybeJiaodiSlash(s2, gs2, card('jd2-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8), [tgt2])
    const gain2 = s2.pendingResponseQueue.find((p: any) => p.context?.skillId === 'gongsunzan_mou_jiaodi_gain')
    const discard2 = s2.pendingResponseQueue.find((p: any) => p.context?.skillId === 'gongsunzan_mou_jiaodi_discard')
    check('剿狄：目标攻击范围不小于你时，走“弃其区域内一张牌”（不再顺带拿手牌）',
        !!discard2 && !gain2, s2.pendingResponseQueue.map((p: any) => p.context?.skillId))

    const s3 = prep(['gongsunzan_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99503)
    const gs3 = s3.generals[0]
    gs3.hp = 2
    const tgt3 = s3.generals[3]
    tgt3.equip = { [EquipSlot.WEAPON]: rangeWeapon('jd3-weapon', 3) } as any
    const deferred = maybeJiaodiDefer(s3, gs3, card('jd3-slash', BasicCardName.ATTACK, CardSuit.SPADE, 9), [tgt3])
    check('剿狄：额外指定目标挂在“目标攻击范围不小于你”分支上',
        deferred === true && !!findPending(s3, 'gongsunzan_mou_jiaodi_extra'))
}

// ── 谋公孙瓒·保京 AI 与剿狄选牌 AI ──
{
    const s = prep(['gongsunzan_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99504)
    s.generals[0].hp = 2
    s.generals[1].hp = 4
    s.generals[3].hp = 4
    s.generals[3].equip = { [EquipSlot.WEAPON]: rangeWeapon('bj-enemy-weapon', 3) } as any
    const p: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'gongsunzan_mou_baojing_target', candidateIndices: [1, 3, 4, 5],
    } as any, 0, p)
    check('保京目标 AI：优先选择攻击范围已超过自己的敌人压射程', p.targetIndex === 3, p)

    const pAlly: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'gongsunzan_mou_baojing_mode', gongsunzan_mou_baojing_target: 1,
        options: [{ action: 'plus', label: '+1' }, { action: 'minus', label: '-1' }],
    } as any, 0, pAlly)
    check('保京方向 AI：按实际选中的队友给 +1（不再按场上首个敌人错选 -1）',
        pAlly.action === 'plus', pAlly)

    const s2 = prep(['gongsunzan_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99505)
    const victim = s2.generals[3]
    const low = card('jd-ai-low', BasicCardName.DODGE, CardSuit.HEART, 2)
    const high = card('jd-ai-high', BasicCardName.PEACH, CardSuit.HEART, 3)
    victim.hand = [low, high]
    const pGain: any = {}
    respondSkillPickCard(s2, AI_PLAYER_ID, {
        skillId: 'gongsunzan_mou_jiaodi_gain', gongsunzan_mou_jiaodi_target: 3,
        candidateCardIds: [low.id, high.id],
    } as any, 0, pGain)
    check('剿狄选牌 AI：从敌方手里优先拿保留价值最高的牌',
        Array.isArray(pGain.cardIds) && pGain.cardIds[0] === high.id, pGain)

    const pDiscard: any = {}
    respondSkillPickCard(s2, AI_PLAYER_ID, {
        skillId: 'gongsunzan_mou_jiaodi_discard', gongsunzan_mou_jiaodi_target: 3,
        candidateCardIds: [low.id, high.id],
    } as any, 0, pDiscard)
    check('剿狄选牌 AI：弃敌方区域牌时优先拆价值最高的牌',
        Array.isArray(pDiscard.cardIds) && pDiscard.cardIds[0] === high.id, pDiscard)
}

// ── 谋关羽·威势①：弃半数手牌必须人工选牌；AI 不把关键牌掏空 ──
{
    const s = prep(['guanyu_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99506)
    const me = s.generals[0]
    const c1 = card('wy-c1', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const c2 = card('wy-c2', BasicCardName.DODGE, CardSuit.HEART, 2)
    const c3 = card('wy-c3', BasicCardName.PEACH, CardSuit.HEART, 3)
    me.hand = [c1, c2, c3]
    const user = s.generals[3]
    const trick = card('wy-trick', TrickCardName.DISMANTLE, CardSuit.SPADE, 3)
    const started = maybeGuanyuMouWeishiDefer(s, user, trick, [me], undefined, [0])
    check('威势①：成为非伤害牌目标后弹出确认', started && !!findPending(s, 'guanyu_mou_weishi'))
    handleRespond(s, me.playerId, { action: 'confirm' } as any)
    const pick = findPending(s, 'guanyu_mou_weishi') as any
    check('威势①：确认后弹出人工选牌窗口（弃半数手牌由本人选），不再由引擎直接弃牌',
        pick?.type === ResponseType.SKILL_PICK_CARD
        && pick?.context?.count === 2 && me.hand.length === 3,
        { type: pick?.type, count: pick?.context?.count, hand: me.hand.length })
    handleRespond(s, me.playerId, { cardIds: [c1.id, c2.id] } as any)
    check('威势①：按人工选择弃置两张手牌且保留未选中的桃',
        me.hand.length === 1 && me.hand[0].id === c3.id
        && s.discard.some(c => c.id === c1.id) && s.discard.some(c => c.id === c2.id),
        { hand: me.hand.map(c => c.id), discard: s.discard.map(c => c.id) })

    const s2 = prep(['guanyu_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99507)
    s2.generals[0].hand = [
        card('wy2-p1', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('wy2-p2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    const pNo: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'guanyu_mou_weishi',
        guanyu_mou_weishi_use: { kind: 'invalidate', use: {} },
        options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 0, pNo)
    check('威势① AI：手牌只有桃等关键牌时不弃牌发动', pNo.action !== 'confirm', pNo)

    const s3 = prep(['guanyu_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99508)
    const a = card('wy3-a', BasicCardName.ATTACK, CardSuit.SPADE, 4)
    const b = card('wy3-b', BasicCardName.ATTACK, CardSuit.CLUB, 5)
    const d = card('wy3-d', BasicCardName.DODGE, CardSuit.HEART, 6)
    s3.generals[0].hand = [a, b, d]
    const pYes: any = {}
    respondSkillActivateConfirm(s3, AI_PLAYER_ID, {
        skillId: 'guanyu_mou_weishi',
        guanyu_mou_weishi_use: { kind: 'invalidate', use: {} },
        options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 0, pYes)
    check('威势① AI：手中有两张废牌可弃时才确认发动', pYes.action === 'confirm', pYes)

    const pPick: any = {}
    respondSkillPickCard(s3, AI_PLAYER_ID, {
        skillId: 'guanyu_mou_weishi',
        guanyu_mou_weishi_use: { kind: 'invalidate', count: 1 },
        candidateCardIds: [a.id, b.id, d.id],
    } as any, 0, pPick)
    check('威势① AI 选牌：优先弃非桃/闪/无懈的牌',
        Array.isArray(pPick.cardIds) && pPick.cardIds.length === 1 && pPick.cardIds[0] !== d.id, pPick)
}

// ── 谋关羽·倨傲：AI 不伤队友、不浪费桃；无敌人不空开 ──
{
    const s = prep(['guanyu_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99509)
    for (const idx of [3, 4, 5]) s.generals[idx].alive = false
    const pDecline: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'guanyu_mou_juao',
        options: [
            { action: 'slash', label: '视为使用杀' },
            { action: 'trick:duel', label: '视为使用决斗' },
            { action: 'decline', label: '不发动' },
        ],
    } as any, 0, pDecline)
    check('倨傲 AI：攻击范围内没有敌人时不凭空开技能', pDecline.action === 'decline', pDecline)

    const s2 = prep(['guanyu_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99510)
    s2.generals[5].hp = 1
    s2.generals[5].hand = []
    const pOpt: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'guanyu_mou_juao',
        options: [
            { action: 'slash', label: '视为使用杀' },
            { action: 'trick:duel', label: '视为使用决斗' },
            { action: 'decline', label: '不发动' },
        ],
    } as any, 0, pOpt)
    check('倨傲 AI：有残血/空手敌人时优先转为【杀】', pOpt.action === 'slash', pOpt)

    const pTarget: any = {}
    respondChooseTarget(s2, AI_PLAYER_ID, {
        skillId: 'guanyu_mou_juao', guanyu_mou_juao_name: 'slash', candidateIndices: [1, 5],
    } as any, 0, pTarget)
    check('倨傲目标 AI：只把敌方列入目标（不误选队友）',
        Array.isArray(pTarget.targetIndices) && pTarget.targetIndices.includes(5)
        && !pTarget.targetIndices.includes(1), pTarget)

    const s3 = prep(['guanyu_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99511)
    const peach = card('ja-peach', BasicCardName.PEACH, CardSuit.HEART, 3)
    const weak = card('ja-weak', BasicCardName.ATTACK, CardSuit.SPADE, 6)
    s3.generals[0].hand = [peach]
    s3.generals[0].equip = { [EquipSlot.WEAPON]: weak } as any
    const pPick: any = {}
    respondSkillPickCard(s3, AI_PLAYER_ID, {
        skillId: 'guanyu_mou_juao', candidateCardIds: [peach.id, weak.id],
    } as any, 0, pPick)
    check('倨傲 AI 选牌：优先弃装备/废牌，尽量保留桃',
        Array.isArray(pPick.cardIds) && pPick.cardIds[0] === weak.id, pPick)
}

// ── 灵雎·竭缘/焚心 AI ──
{
    const s = prep(['lingju', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99512)
    const me = s.generals[0]
    me.hp = 2
    me.hand = [card('lj-black', BasicCardName.ATTACK, CardSuit.SPADE, 6)]
    s.generals[3].hp = 4
    const pGain: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'lingju_jieyuan_atk',
        lingju_jieyuan_attackerIndex: 0, lingju_jieyuan_targetIndex: 3, lingju_jieyuan_amount: 1,
        options: [
            { action: 'discard', label: '弃黑牌加伤' },
            { action: 'gain', label: '摸黑牌' },
            { action: 'beishui', label: '背水' },
            { action: 'decline', label: '不发动' },
        ],
    } as any, 0, pGain)
    check('竭缘 AI：目标体力高于自己且非斩杀线时不强行弃牌加伤，改摸牌保底',
        pGain.action === 'gain', pGain)

    const s2 = prep(['lingju', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99513)
    const me2 = s2.generals[0]
    me2.hp = 4
    me2.hand = [card('lj2-black', BasicCardName.ATTACK, CardSuit.CLUB, 4)]
    s2.generals[3].hp = 2
    const pDiscard: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'lingju_jieyuan_atk',
        lingju_jieyuan_attackerIndex: 0, lingju_jieyuan_targetIndex: 3, lingju_jieyuan_amount: 1,
        options: [
            { action: 'discard', label: '弃黑牌加伤' },
            { action: 'gain', label: '摸黑牌' },
            { action: 'beishui', label: '背水' },
            { action: 'decline', label: '不发动' },
        ],
    } as any, 0, pDiscard)
    check('竭缘 AI：目标体力不大于自己时弃黑牌加伤', pDiscard.action === 'discard', pDiscard)

    const s3 = prep(['lingju', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99514)
    const me3 = s3.generals[0]
    me3.hp = 2
    me3.hand = [card('lj3-peach', BasicCardName.PEACH, CardSuit.HEART, 2)]
    const pDef: any = {}
    respondSkillActivateConfirm(s3, AI_PLAYER_ID, {
        skillId: 'lingju_jieyuan_def',
        lingju_jieyuan_attackerIndex: 3, lingju_jieyuan_targetIndex: 0, lingju_jieyuan_amount: 2,
        options: [
            { action: 'discard', label: '弃红牌减伤' },
            { action: 'gain', label: '摸红牌' },
            { action: 'beishui', label: '背水' },
            { action: 'decline', label: '不发动' },
        ],
    } as any, 0, pDef)
    check('竭缘 AI：手里只有桃时宁可摸红牌也不弃桃减伤', pDef.action === 'gain', pDef)

    const pFx: any = {}
    respondSkillActivateConfirm(s3, AI_PLAYER_ID, {
        skillId: 'lingju_fenxin', lingju_fenxin_deadIndex: 3,
        options: [{ action: 'confirm', label: '获得技能' }, { action: 'decline', label: '不发动' }],
    } as any, 0, pFx)
    check('焚心 AI：击杀后获得可用技能是纯收益，直接确认发动', pFx.action === 'confirm', pFx)
}

finishChecks('乱斗池第三十九批')