/**
 * 乱斗池非族系第三十八批（朱绩 / 界曹休 / 曹婴）
 * 覆盖：朱绩兼虑/竭逐 AI 不伤队友与弃牌换目标约束；
 * 界曹休倾袭弃牌包含装备区并走人工选牌、目标 AI 拆牌/加伤取舍；
 * 曹婴凌人多目标人工选目标、伏间明牌信息用于猜牌与目标 AI。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, Faction, ResponseType, TurnPhase, TrickCardName,
} from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { pushJieQingxiChoice } from '../../src/engine/game-actions/respond-tail'
import { maybeCaoyingLingrenUse } from '../../src/engine/game-actions/caoying-skills'
import { respondChooseTarget, respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks, findPending } from '../harness'

console.log('[乱斗池非族系第三十八批（朱绩/界曹休/曹婴）]')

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

// ── 朱绩·竭逐 AI：只打敌人，不拉队友凑数；无敌人时放弃 ──
{
    const s = prep(['zhuji', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99401)
    s.generals[1].hand = [card('jz-ally', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    s.generals[3].hand = Array.from({ length: 2 }, (_, i) =>
        card('jz-e3-' + i, BasicCardName.DODGE, CardSuit.HEART, 2 + i))
    s.generals[4].hand = [card('jz-e4', BasicCardName.ATTACK, CardSuit.CLUB, 6)]
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'zhuji_jiezhu_target', candidateIndices: [1, 3, 4, 5], maxPicks: 3,
    } as any, 0, payload)
    check('竭逐 AI：只从敌人里挑目标，不把队友计入多目标',
        Array.isArray(payload.targetIndices) && payload.targetIndices.length === 3
        && payload.targetIndices.every((i: number) => i >= 3),
        payload)
    check('竭逐 AI：优先手牌更少的敌人（更可能无闪/全中回补）',
        Array.isArray(payload.targetIndices) && payload.targetIndices[0] === 5,
        payload)

    const s2 = prep(['zhuji', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99402)
    s2.generals[1].hand = [card('jz2-ally', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    for (const idx of [3, 4, 5]) s2.generals[idx].alive = false
    const payload2: any = {}
    respondChooseTarget(s2, AI_PLAYER_ID, {
        skillId: 'zhuji_jiezhu_target', candidateIndices: [1], maxPicks: 1,
    } as any, 0, payload2)
    check('竭逐 AI：没有敌人时放弃，不改为杀队友', payload2.action === 'decline', payload2)
}

// ── 朱绩·兼虑 AI：无敌人不伤队友；击杀后仅剩队友时重置计数 ──
{
    const s = prep(['zhuji', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99403)
    for (const idx of [3, 4, 5]) s.generals[idx].alive = false
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'zhuji_jianlv', candidateIndices: [1, 2],
    } as any, 0, payload)
    check('兼虑 AI：没有敌人时放弃，不把1点伤害打给队友',
        payload.action === 'decline' && payload.targetIndex === undefined, payload)

    const s2 = prep(['zhuji', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99404)
    s2.generals[3].hp = 2
    s2.generals[5].hp = 1
    const payload2: any = {}
    respondChooseTarget(s2, AI_PLAYER_ID, {
        skillId: 'zhuji_jianlv_again', candidateIndices: [1, 3, 5],
    } as any, 0, payload2)
    check('兼虑 AI：优先补刀残血敌人', payload2.targetIndex === 5, payload2)

    const s3 = prep(['zhuji', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99405)
    for (const idx of [3, 4, 5]) s3.generals[idx].alive = false
    const payload3: any = {}
    respondSkillActivateConfirm(s3, AI_PLAYER_ID, {
        skillId: 'zhuji_jianlv_death',
        options: [
            { action: 'reset', label: '重置计数' },
            { action: 'again', label: '再造成1点伤害' },
        ],
    } as any, 0, payload3)
    check('兼虑 AI：击杀后场上没有其他敌人时选择重置计数',
        payload3.action === 'reset', payload3)

    const s4 = prep(['zhuji', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99406)
    const payload4: any = {}
    respondSkillActivateConfirm(s4, AI_PLAYER_ID, {
        skillId: 'zhuji_jianlv_death',
        options: [
            { action: 'reset', label: '重置计数' },
            { action: 'again', label: '再造成1点伤害' },
        ],
    } as any, 0, payload4)
    check('兼虑 AI：仍有敌方存活时选择继续造成伤害',
        payload4.action === 'again', payload4)
}

// ── 界曹休·倾袭：弃牌范围含装备区，且具体弃牌走人工选牌 ──
{
    const s = prep(['caoxiu_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99407)
    const atk = s.generals[0]
    atk.equip = {
        weapon: card('qx-weapon', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 }),
    } as any
    const tgt = s.generals[3]
    tgt.hand = [card('qx-h1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    tgt.equip = {
        armor: card('qx-armor', EquipmentCardName.SILVER_LION, CardSuit.CLUB, 1,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }),
    } as any
    pushJieQingxiChoice(s, 0, 'qx-slash', [3], 0, false)
    const ask = findPending(s, 'caoxiu_jie_qingxi') as any
    check('倾袭：弃牌张数按攻击范围与手牌+装备总数取小（1手牌+1装备=2张）',
        ask?.context?.caoxiu_jie_qingxi_count === 2, ask?.context)
    handleRespond(s, tgt.playerId, { action: 'discard' } as any)
    const pick = findPending(s, 'caoxiu_jie_qingxi') as any
    const cands: string[] = pick?.context?.candidateCardIds ?? []
    check('倾袭：选「弃牌」后弹出人工选牌，候选同时包含手牌与装备区牌',
        pick?.type === ResponseType.SKILL_PICK_CARD
        && pick?.context?.allowEquip === true
        && cands.includes('qx-h1') && cands.includes('qx-armor'),
        { type: pick?.type, allowEquip: pick?.context?.allowEquip, cands })
    handleRespond(s, tgt.playerId, { cardIds: ['qx-h1', 'qx-armor'] } as any)
    check('倾袭：人工选中的手牌与装备牌都被弃置并进入弃牌堆',
        tgt.hand.length === 0 && !tgt.equip.armor
        && s.discard.some(c => c.id === 'qx-h1') && s.discard.some(c => c.id === 'qx-armor'),
        { hand: tgt.hand.map(c => c.id), armor: tgt.equip.armor?.id, discard: s.discard.map(c => c.id) })
}

// ── 界曹休·倾袭目标 AI：残血追伤害，厚牌/装备走拆牌 ──
{
    const s = prep(['caoxiu_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99408)
    s.generals[3].hp = 1
    s.generals[3].hand = [card('qx-ai-h', BasicCardName.DODGE, CardSuit.HEART, 3)]
    const p1: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caoxiu_jie_qingxi',
        caoxiu_jie_qingxi_jieTargetIndex: 3,
        caoxiu_jie_qingxi_count: 1,
        options: [
            { action: 'discard', label: '弃置1张牌' },
            { action: 'damage', label: '令此【杀】对你伤害+1' },
        ],
    } as any, 0, p1)
    check('倾袭目标 AI：1血目标优先选择伤害+1追斩杀', p1.action === 'damage', p1)

    const s2 = prep(['caoxiu_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99409)
    s2.generals[3].hp = 4
    s2.generals[3].hand = []
    s2.generals[3].equip = {
        armor: card('qx-ai-armor', EquipmentCardName.SILVER_LION, CardSuit.CLUB, 1,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }),
    } as any
    const p2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'caoxiu_jie_qingxi',
        caoxiu_jie_qingxi_jieTargetIndex: 3,
        caoxiu_jie_qingxi_count: 1,
        options: [
            { action: 'discard', label: '弃置1张牌' },
            { action: 'damage', label: '令此【杀】对你伤害+1' },
        ],
    } as any, 0, p2)
    check('倾袭目标 AI：非残血且手牌+装备足够时选择拆牌', p2.action === 'discard', p2)
}

// ── 曹婴·凌人：多目标先人工选猜谁；伏间明牌用于猜牌与目标 AI ──
{
    const s = prep(['caoying', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99410)
    const me = s.generals[0]
    const slash = card('cy-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    me.hand = [slash]
    maybeCaoyingLingrenUse(s, me, slash, [s.generals[3], s.generals[4]])
    const choose = findPending(s, 'caoying_lingren_target') as any
    check('凌人：多目标时弹出人工选目标窗口，而不是默认猜第一个',
        choose?.type === ResponseType.SKILL_CHOOSE_TARGET
        && (choose?.context?.candidateIndices ?? []).includes(3)
        && (choose?.context?.candidateIndices ?? []).includes(4)
        && !findPending(s, 'caoying_lingren_1'),
        { choose: !!choose, queue: s.pendingResponseQueue.map((p: any) => p.context?.skillId) })
    handleRespond(s, me.playerId, { targetIndex: 4 } as any)
    const first = findPending(s, 'caoying_lingren_1') as any
    check('凌人：人工选定目标后才开始第一项猜测且目标为所选角色',
        first?.context?.caoying_lingren_targetIndex === 4, first?.context)

    const s2 = prep(['caoying', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99411)
    const me2 = s2.generals[0]
    s2.generals[3].hp = 4
    s2.generals[3].hand = [
        card('cy-t3-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('cy-t3-b', BasicCardName.DODGE, CardSuit.HEART, 8),
    ]
    s2.generals[4].hp = 2
    s2.generals[4].hand = [
        card('cy-t4-a', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('cy-t4-b', BasicCardName.DODGE, CardSuit.HEART, 6),
    ]
    s2.generals[4].revealedCardIds = ['cy-t4-a']
    const p: any = {}
    respondChooseTarget(s2, AI_PLAYER_ID, {
        skillId: 'caoying_lingren_target', candidateIndices: [3, 4],
    } as any, 0, p)
    check('凌人目标 AI：优先选择有伏间明牌且残血的敌人',
        p.targetIndex === 4, p)

    // 明牌信息直接纠正猜牌：手牌只有2张但已看到锦囊/装备，不再按张数漏判
    const s3 = prep(['caoying', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 99412)
    s3.generals[3].hand = [
        card('cy-rev-trick', TrickCardName.DUEL, CardSuit.SPADE, 4, CardCategory.TRICK),
        card('cy-rev-eq', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1, CardCategory.EQUIPMENT),
    ]
    s3.generals[3].revealedCardIds = ['cy-rev-trick', 'cy-rev-eq']
    const pt: any = {}
    respondSkillActivateConfirm(s3, AI_PLAYER_ID, {
        skillId: 'caoying_lingren_2', caoying_lingren_targetIndex: 3,
        options: [{ action: 'yes', label: '有锦囊牌' }, { action: 'no', label: '没有锦囊牌' }],
    } as any, 0, pt)
    check('凌人猜锦囊 AI：伏间明牌含锦囊时直接猜“有”（不再因手牌<3误判无）',
        pt.action === 'yes', pt)
    const pe: any = {}
    respondSkillActivateConfirm(s3, AI_PLAYER_ID, {
        skillId: 'caoying_lingren_3', caoying_lingren_targetIndex: 3,
        options: [{ action: 'yes', label: '有装备牌' }, { action: 'no', label: '没有装备牌' }],
    } as any, 0, pe)
    check('凌人猜装备 AI：伏间明牌含装备时猜“有”',
        pe.action === 'yes', pe)
    const pb: any = {}
    respondSkillActivateConfirm(s3, AI_PLAYER_ID, {
        skillId: 'caoying_lingren_1', caoying_lingren_targetIndex: 3,
        options: [{ action: 'yes', label: '有基本牌' }, { action: 'no', label: '没有基本牌' }],
    } as any, 0, pb)
    check('凌人猜基本牌 AI：明牌已看全且无基本牌时猜“无”',
        pb.action === 'no', pb)
}

finishChecks('乱斗池第三十八批')