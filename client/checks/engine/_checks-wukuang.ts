/**
 * 技能实现：吴匡 / 势诸葛亮 / 向宠。
 *
 * 注意：buildMatch 的席位是 aiIds 在前（0–2）、humanIds 在后（3–5），
 * 所以三名新武将（放在 humanIds 里）都在 3 号位。
 *
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-wukuang.ts
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, ResponseType, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { card, check, buildMatch as build, finishChecks } from '../harness'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { dispatchCardUse, handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import {
    KONGCHENG, LIANZHU, TONGSHANG, WEILV, YUANLV,
    maybeKongchengResolved, maybeTongshangRoundStart, maybeYuanlvTurnEnd,
} from '../../src/engine/game-actions/wukuang-skills'
import { ZUODING_SP } from '../../src/engine/game-actions/zhongyao-sp-skills'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { toClientView } from '../../src/engine/game-state'
import { lethalLine } from '../../src/engine/lethal'
import { aoeImmune, predictSlash } from '../../src/engine/ai-forecast'
import { effectiveDamage } from '../../src/engine/ai-damage'
import { slashDamageBonus } from '../../src/engine/general-playbook'
import { armorIgnoredAgainst } from '../../src/engine/ai-respond-helpers'
import { aiHasBaguaArmor, aiHasHorse, aiHasWeapon } from '../../src/engine/ai-equip'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { currentPhaseKey, markCentralCard } from '../../src/engine/game-actions/base'
import { reorderGeneralHand } from '../../src/engine/hand-order'
import { listPlayOptions } from '../../src/engine/local-ai'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import { cardUseInfo } from '../../src/engine/legal-actions'
import { dealDamage } from '../../src/engine/game-actions/damage'
import { effectiveArmorOf, effectiveWeaponOf, weaponEffectOf } from '../../src/engine/game-actions/tongshang-utils'
import { muniuUnderCards, maybeZhaoguMirrorEnd, useCaseEquipMuniuLiuma, yuxiDrawBonus } from '../../src/engine/game-actions/treasures'
import { slashQuota } from '../../src/engine/game-actions/base'
import { maybeDoubleSwords, slashDamageOpts } from '../../src/engine/game-actions/card-play'
import { getAttackRange } from '../../src/engine/game-state'
import { respondChooseTarget } from '../../src/engine/ai-respond-branches'

console.log('[吴匡 / 势诸葛亮 / 向宠]')

{
    const wk = getGeneralById('wukuang')
    check('吴匡登记为 4 血群势力男性', !!wk && wk.maxHp === 4 && wk.kingdom === 'qun' && wk.gender === 'male',
        wk && `${wk.maxHp}/${wk.kingdom}/${wk.gender}`)
    check('吴匡原生技能为联诛', !!wk && wk.skills.some(s => s.id === LIANZHU), wk?.skills.map(s => s.id))
    const zgl = getGeneralById('zhugeliang_shi')
    check('势诸葛亮登记为 3 血蜀势力男性', !!zgl && zgl.maxHp === 3 && zgl.kingdom === 'shu' && zgl.gender === 'male',
        zgl && `${zgl.maxHp}/${zgl.kingdom}/${zgl.gender}`)
    check('势诸葛亮原生技能为空城/远虑',
        !!zgl && [KONGCHENG, YUANLV].every(id => zgl.skills.some(s => s.id === id)), zgl?.skills.map(s => s.id))
    const xc = getGeneralById('xiangchong')
    check('向宠登记为 4 血蜀势力男性', !!xc && xc.maxHp === 4 && xc.kingdom === 'shu' && xc.gender === 'male',
        xc && `${xc.maxHp}/${xc.kingdom}/${xc.gender}`)
    check('向宠原生技能为维律/同裳',
        !!xc && [WEILV, TONGSHANG].every(id => xc.skills.some(s => s.id === id)), xc?.skills.map(s => s.id))
    check('三名武将都在乱斗池', ['wukuang', 'zhugeliang_shi', 'xiangchong'].every(id => BRAWL_POOL_IDS.includes(id)))
}

{
    // ── 联诛：1/3/5 各限一次（同回合可继续用其它档），并记下本回合无法整理手牌 ──
    const s = build(['wukuang', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3501)
    s.pendingResponseQueue = []
    const wk = s.generals[3]
    wk.hand = [
        card('lz-1', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('lz-2', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('lz-3', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('lz-4', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('lz-5', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('lz-6', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('lz-7', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    const used = handleUseSkill(s, wk.playerId, { skillId: LIANZHU } as any)
    check('联诛：发动后弹出三选一', !used && s.pendingResponseQueue[0]?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && ((s.pendingResponseQueue[0]?.context as any)?.options ?? []).length === 3,
        (s.pendingResponseQueue[0]?.context as any)?.options)
    handleRespond(s, wk.playerId, { action: '5' } as any)
    const pick = s.pendingResponseQueue[0]
    check('联诛：手牌超出时要求弃牌', pick?.type === ResponseType.SKILL_PICK_CARD
        && (pick?.context as any)?.skillId === `${LIANZHU}_discard`, (pick?.context as any)?.skillId)
    handleRespond(s, wk.playerId, { cardIds: ['lz-6', 'lz-7'] } as any)
    check('联诛：手牌调整到 5 张', wk.hand.length === 5, wk.hand.map(c => c.id))
    check('联诛：最中间的牌 = 第 3 张', wk.wukuangMiddleId === wk.hand[2]?.id, wk.wukuangMiddleId)
    check('联诛：本回合记录生效', typeof wk.wukuangTurn === 'number' && wk.wukuangTurn === (s.turnSerial ?? 0), wk.wukuangTurn)
    check('联诛：客户端视图标记本回合无法整理手牌',
        toClientView(s, HUMAN_PLAYER_ID).generals[3]?.wukuangNoArrange === true,
        toClientView(s, HUMAN_PLAYER_ID).generals[3]?.wukuangNoArrange)
    const blockedOrder = wk.hand.map(c => c.id).slice().reverse()
    const blockedReorder = reorderGeneralHand(s, 3, blockedOrder)
    check('联诛：本回合引擎拒绝整理手牌',
        !!blockedReorder && 'error' in blockedReorder
        && wk.hand.map(c => c.id).join(',') !== blockedOrder.join(','),
        blockedReorder)
    // 已用过 5 后仍可继续发动，但选项里不再出现 5
    handleUseSkill(s, wk.playerId, { skillId: LIANZHU } as any)
    const nextOptions = ((s.pendingResponseQueue[0]?.context as any)?.options ?? []).map((o: any) => o.action)
    check('联诛：同回合继续发动只列出未用档位', nextOptions.join(',') === '1,3', nextOptions)
    // 同档位重复选择被忽略，手牌和已用档位都不变
    handleRespond(s, wk.playerId, { action: '5' } as any)
    check('联诛：同档位重复选择被忽略',
        wk.hand.length === 5 && (wk.wukuangUsed ?? []).filter(n => n === 5).length === 1,
        { hand: wk.hand.length, used: wk.wukuangUsed })
    // 继续用 3
    handleUseSkill(s, wk.playerId, { skillId: LIANZHU } as any)
    handleRespond(s, wk.playerId, { action: '3' } as any)
    handleRespond(s, wk.playerId, { cardIds: ['lz-4', 'lz-5'] } as any)
    check('联诛：同回合可继续调整到 3 张', wk.hand.length === 3
        && wk.wukuangMiddleId === wk.hand[1]?.id, { hand: wk.hand.length, middle: wk.wukuangMiddleId })
    // 最后用 1
    handleUseSkill(s, wk.playerId, { skillId: LIANZHU } as any)
    handleRespond(s, wk.playerId, { action: '1' } as any)
    handleRespond(s, wk.playerId, { cardIds: wk.hand.slice(1).map(c => c.id) } as any)
    check('联诛：同回合可继续调整到 1 张', wk.hand.length === 1
        && wk.wukuangMiddleId === wk.hand[0]?.id, { hand: wk.hand.length, middle: wk.wukuangMiddleId })
    const allUsed = handleUseSkill(s, wk.playerId, { skillId: LIANZHU } as any) as any
    check('联诛：同一出牌阶段三个档位用尽后不能再发动', !!allUsed?.error, allUsed?.error)
    // 换回合（新出牌阶段）：三个档位重置，且「无法整理手牌」解除
    wk.hand.push(
        card('lz-8', BasicCardName.ATTACK, CardSuit.HEART, 8),
        card('lz-9', BasicCardName.ATTACK, CardSuit.CLUB, 9),
    )
    s.turnSerial = (s.turnSerial ?? 0) + 1
    s.pendingResponseQueue = []
    check('联诛：换回合后客户端不再禁止整理手牌',
        toClientView(s, HUMAN_PLAYER_ID).generals[3]?.wukuangNoArrange === false,
        toClientView(s, HUMAN_PLAYER_ID).generals[3]?.wukuangNoArrange)
    const badOrder = reorderGeneralHand(s, 3, [wk.hand[0].id])
    check('整理手牌：不完整的牌 id 列表被拒', !!badOrder && 'error' in badOrder, badOrder)
    const beforeOrder = wk.hand.map(c => c.id)
    const reverseOrder = beforeOrder.slice().reverse()
    const okOrder = reorderGeneralHand(s, 3, reverseOrder)
    check('整理手牌：新顺序写回引擎',
        !okOrder && wk.hand.map(c => c.id).join(',') === reverseOrder.join(','),
        { before: beforeOrder, after: wk.hand.map(c => c.id) })
    const resetUse = handleUseSkill(s, wk.playerId, { skillId: LIANZHU } as any)
    check('联诛：换回合后重新可发动（限次重置）',
        !resetUse && ((s.pendingResponseQueue[0]?.context as any)?.options ?? []).length === 3,
        s.pendingResponseQueue[0]?.context)
    handleRespond(s, wk.playerId, { action: '3' } as any)
    check('联诛：整理手牌后「最中间的牌」按引擎新顺序取',
        wk.wukuangMiddleId === reverseOrder[1], { middle: wk.wukuangMiddleId, order: reverseOrder })
}

{
    // ── 联诛：「最中间的牌」无距离与次数限制只在本回合有效 ──
    const s = build(['wukuang', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3513)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 30
    const wk = s.generals[3]
    const far = s.generals[0]
    const slash = card('wkmid-1', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    wk.hand = [slash]
    wk.wukuangTurn = 30
    wk.wukuangMiddleId = slash.id
    const ok = dispatchCardUse(s, wk, slash, 0, [far]) as any
    check('联诛：本回合最中间的牌无距离限制', !ok?.error, ok?.error)
    s.pendingResponseQueue = []
    const oldSlash = card('wkmid-2', BasicCardName.ATTACK, CardSuit.SPADE, 10)
    wk.hand = [oldSlash]
    s.turnSerial = 31
    wk.wukuangTurn = 30
    wk.wukuangMiddleId = oldSlash.id
    const expired = dispatchCardUse(s, wk, oldSlash, 0, [far]) as any
    check('联诛：最中间的牌无距离限制只在本回合', !!expired?.error, expired?.error)
}

{
    // ── 联诛：最中间的【杀】不受次数与距离限制（已出过一张【杀】后仍可用） ──
    const s = build(['wukuang', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3514)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 32
    const wk = s.generals[3]
    const far = s.generals[0]
    const mid = card('wkq-mid', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    const other = card('wkq-other', BasicCardName.ATTACK, CardSuit.CLUB, 10)
    wk.hand = [other, mid]
    wk.wukuangTurn = 32
    wk.wukuangMiddleId = mid.id
    s.attackUsedThisTurn = 1
    const info = cardUseInfo(s, HUMAN_PLAYER_ID, mid.id)
    check('联诛：已出过【杀】后，最中间的【杀】仍可用并包含范围外目标',
        info.usable && info.targets.includes(s.generals.indexOf(far)), JSON.stringify(info))
    const ok = dispatchCardUse(s, wk, mid, 1, [far]) as any
    check('联诛：最中间的【杀】不受每回合次数限制', !ok?.error, ok?.error)
    check('联诛：最中间的【杀】不占本回合次数', s.attackUsedThisTurn === 1, s.attackUsedThisTurn)

    s.pendingResponseQueue = []
    const bad = dispatchCardUse(s, wk, other, 0, [far]) as any
    check('联诛：非最中间的【杀】仍受每回合次数限制',
        !!bad?.error && bad.error.includes('每回合最多使用'), bad?.error)

    // 最中间的牌为顺手牵羊 / 兵粮寸断时同样无距离限制
    const trickCases = [
        ['wkq-steal', TrickCardName.STEAL, '顺手牵羊', false],
        ['wkq-supply', TrickCardName.SUPPLY_SHORTAGE, '兵粮寸断', true],
    ] as const
    for (const [ci, [id, name, label, delayed]] of trickCases.entries()) {
        const s2 = build(['wukuang', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3515 + ci)
        s2.pendingResponseQueue = []
        s2.turnPhase = TurnPhase.ACTION
        s2.turnSerial = 33
        const wk2 = s2.generals[3]
        const far2 = s2.generals[0]
        const trick = card(id, name, CardSuit.SPADE, 3, CardCategory.TRICK,
            delayed ? { trickType: 'delayed' } : {})
        wk2.hand = [trick]
        far2.hand = [card(`${id}-far`, BasicCardName.ATTACK, CardSuit.HEART, 5)]
        wk2.wukuangTurn = 33
        wk2.wukuangMiddleId = trick.id
        const trickInfo = cardUseInfo(s2, HUMAN_PLAYER_ID, trick.id)
        check(`联诛：最中间的【${label}】忽略距离限制`,
            trickInfo.usable && trickInfo.targets.includes(s2.generals.indexOf(far2)), JSON.stringify(trickInfo))
        const trickOk = dispatchCardUse(s2, wk2, trick, 0, [far2]) as any
        check(`联诛：最中间的【${label}】可对距离外目标结算`,
            !trickOk?.error, trickOk?.error)
    }
}

{
    // ── 空城：成为【杀】目标 ⇒ 询问；接受 +1 ⇒ 继续走【闪】询问 ──
    const s = build(['zhugeliang_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3502)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 4
    const zgl = s.generals[3]
    const user = s.generals[4]
    zgl.hand = [card('kc-dodge', BasicCardName.DODGE, CardSuit.HEART, 8)]
    const slash = card('kc-slash', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    user.hand = [slash]
    dispatchCardUse(s, user, slash, 0, [zgl])
    const ask = s.pendingResponseQueue[0]
    check('空城：成为伤害牌目标时被询问',
        (ask?.context as any)?.skillId === KONGCHENG, (ask?.context as any)?.skillId)
    handleRespond(s, zgl.playerId, { action: 'activate' } as any)
    const choice = s.pendingResponseQueue[0]
    check('空城：确认后交给使用者二选一',
        (choice?.context as any)?.skillId === `${KONGCHENG}_choice`
        && ((choice?.context as any)?.options ?? []).length === 2,
        (choice?.context as any)?.skillId)
    check('空城：已记下这张牌', zgl.kongchengCardId === 'kc-slash', zgl.kongchengCardId)
    handleRespond(s, user.playerId, { action: 'accept' } as any)
    const dodge = s.pendingResponseQueue.find(q => q.type === ResponseType.DODGE)
    check('空城：不无效 ⇒ 继续正常结算（出现【闪】询问）', !!dodge && dodge.targetGeneralIndex === 3,
        s.pendingResponseQueue.map(q => `${q.type}:${q.targetGeneralIndex}`))
}

{
    // ── 空城：使用者选「此牌无效」⇒ 整张作废、牌进弃牌堆 ──
    const s = build(['zhugeliang_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3503)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 4
    const zgl = s.generals[3]
    const user = s.generals[4]
    zgl.hand = []
    const slash = card('kc2-slash', BasicCardName.ATTACK, CardSuit.CLUB, 10)
    user.hand = [slash]
    dispatchCardUse(s, user, slash, 0, [zgl])
    handleRespond(s, zgl.playerId, { action: 'activate' } as any)
    handleRespond(s, user.playerId, { action: 'negate' } as any)
    check('空城：此牌无效 ⇒ 没有【闪】询问',
        !s.pendingResponseQueue.some(q => q.type === ResponseType.DODGE),
        s.pendingResponseQueue.map(q => q.type))
    check('空城：被取消的牌进入弃牌堆', s.discard.some(c => c.id === 'kc2-slash'),
        s.discard.map(c => c.id))
}

{
    // ── 空城续跑：必须保留「已问过哪些钩子」，否则与佐定互相重问（seed 2024） ──
    // 根因：续跑用了 `__kongchengPlus`，不符合 card-use-intercept 的 `__xxxResume` 契约，
    // 被当成全新用牌 → 已问记录清空 → 空城在佐定续跑后再问一次 → 两个钩子无限交替。
    const s = build(['zhugeliang_shi', 'caocao', 'zhongyao_sp'], ['guojia', 'zhenji', 'sunquan'], 3507)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 4
    const zgl = s.generals[3]
    const user = s.generals[4]
    const zd = s.generals[5]
    zgl.hand = [card('kc3-dodge', BasicCardName.DODGE, CardSuit.HEART, 7)]
    const slash = card('kc3-slash', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    user.hand = [slash]
    dispatchCardUse(s, user, slash, 0, [zgl])
    handleRespond(s, zgl.playerId, { action: 'activate' } as any)
    handleRespond(s, user.playerId, { action: 'accept' } as any)
    const next = s.pendingResponseQueue[0]
    check('空城续跑：先问佐定，而不是空城再问一次',
        (next?.context as any)?.skillId === ZUODING_SP, (next?.context as any)?.skillId)
    handleRespond(s, zd.playerId, { action: 'decline' } as any)
    check('空城续跑：佐定续跑后没有第二个空城询问',
        !s.pendingResponseQueue.some(q => (q.context as any)?.skillId === KONGCHENG),
        s.pendingResponseQueue.map(q => `${q.type}:${(q.context as any)?.skillId}`))
    check('空城续跑：正常落到【闪】询问',
        s.pendingResponseQueue.some(q => q.type === ResponseType.DODGE),
        s.pendingResponseQueue.map(q => q.type))
}

{
    // ── 远虑：回合结束取一张本回合进弃牌堆的牌，同名牌本轮不再拿 ──
    const s = build(['zhugeliang_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3504)
    s.pendingResponseQueue = []
    const zgl = s.generals[3]
    zgl.hand = []
    s.turnDiscardBaseline = []
    s.discard = [card('yl-1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.discard.forEach((c) => markCentralCard(s, c))
    maybeYuanlvTurnEnd(s)
    const ylAsk = s.pendingResponseQueue[0]?.context as any
    check('远虑：获得哪张牌由势诸葛亮自己选（不是引擎代选）',
        ylAsk?.skillId === 'zhugeliang_shi_yuanlv_pick'
        && (ylAsk?.candidateCardIds ?? []).includes('yl-1'), ylAsk?.skillId)
    handleRespond(s, zgl.playerId, { cardId: 'yl-1' } as any)
    check('远虑：拿到本回合进弃牌堆的牌', zgl.hand.some(c => c.id === 'yl-1'), zgl.hand.map(c => c.id))
    check('远虑：记录牌名', (zgl.yuanlvNames ?? []).includes(BasicCardName.PEACH), zgl.yuanlvNames)
    s.discard = [card('yl-2', BasicCardName.PEACH, CardSuit.DIAMOND, 4)]
    s.discard.forEach((c) => markCentralCard(s, c))
    maybeYuanlvTurnEnd(s)
    check('远虑：同名牌本轮不再询问也不再获得',
        !s.pendingResponseQueue.some(q => (q.context as any)?.skillId === 'zhugeliang_shi_yuanlv_pick')
        && !zgl.hand.some(c => c.id === 'yl-2'), zgl.hand.map(c => c.id))
}

{
    // ── 维律：废除武器栏 ⇒ 目标获得牌堆里的武器并回复 1 点 ──
    const s = build(['xiangchong', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3505)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const xc = s.generals[3]
    const target = s.generals[4]
    target.hp = target.maxHp - 1
    const weapon = card('wl-w', 'qinggang_sword', CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    s.deck = [weapon]
    handleUseSkill(s, xc.playerId, { skillId: WEILV } as any)
    const slotAsk = s.pendingResponseQueue[0]
    check('维律：先选要废除的装备栏',
        (slotAsk?.context as any)?.skillId === WEILV
        && ((slotAsk?.context as any)?.options ?? []).length === 4,
        (slotAsk?.context as any)?.options)
    handleRespond(s, xc.playerId, { action: 'weapon' } as any)
    const targetAsk = s.pendingResponseQueue[0]
    check('维律：再选获得装备的角色',
        (targetAsk?.context as any)?.skillId === `${WEILV}_target`, (targetAsk?.context as any)?.skillId)
    handleRespond(s, xc.playerId, { targetIndices: [4] } as any)
    check('维律：武器栏被废除', (xc.abolishedSlots ?? []).includes(EquipSlot.WEAPON), xc.abolishedSlots)
    check('维律：目标获得武器牌', target.hand.some(c => c.id === 'wl-w'), target.hand.map(c => c.id))
    check('维律：目标回复 1 点体力', target.hp === target.maxHp, `${target.hp}/${target.maxHp}`)
}

{
    // ── 同裳：每轮开始由向宠指定伙伴，共享武器攻击范围 ──
    const s = build(['xiangchong', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3506)
    s.pendingResponseQueue = []
    // 同裳「每轮开始」按 roundSerial 记账（roundNumber 是行动单元大回合，粒度不同）
    s.roundSerial = 1
    const xc = s.generals[3]
    maybeTongshangRoundStart(s)
    const tsAsk = s.pendingResponseQueue[0]?.context as any
    check('同裳：指定谁共享装备由向宠自己选（不是引擎代选）',
        tsAsk?.skillId === 'xiangchong_tongshang_target'
        && (tsAsk?.candidateIndices ?? []).includes(4), tsAsk?.skillId)
    handleRespond(s, xc.playerId, { targetIndex: 4 } as any)
    check('同裳：本轮指定了所选的其他角色为伙伴', xc.tongshangPartner === 4, xc.tongshangPartner)
    check('同裳：记下轮次', xc.tongshangRound === 1, xc.tongshangRound)

    // 同裳 AI 目标：只挑己方且优先装备更多/更好的队友，不能按座次落到第一个敌人
    const tsa = build(['caocao', 'guojia', 'zhenji'], ['xiangchong', 'huatuo', 'sunquan'], 3507)
    tsa.generals[1].equip.weapon = card('ts-w1', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    tsa.generals[2].equip.weapon = card('ts-w2', EquipmentCardName.CROSSBOW, CardSuit.DIAMOND, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
    tsa.generals[2].equip.armor = card('ts-a2', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    tsa.generals[3].equip.weapon = card('ts-foe', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    const tsAiPayload: any = {}
    respondChooseTarget(tsa, AI_PLAYER_ID, {
        skillId: 'xiangchong_tongshang_target', candidateIndices: [1, 2, 3, 4, 5],
    } as any, 0, tsAiPayload)
    check('同裳 AI：优先装备最多的队友而不是座次靠前的敌人',
        tsAiPayload.targetIndex === 2, JSON.stringify(tsAiPayload))

    // 维律 AI 目标：两名队友同样受伤时，优先挑对应装备栏空着的那位（不会被顶掉）
    const wla = build(['caocao', 'guojia', 'zhenji'], ['xiangchong', 'huatuo', 'sunquan'], 3508)
    wla.generals[1].hp = wla.generals[1].maxHp - 1
    wla.generals[2].hp = wla.generals[2].maxHp - 1
    wla.generals[1].equip.weapon = card('wl-w1', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    const wlAiPayload: any = {}
    respondChooseTarget(wla, AI_PLAYER_ID, {
        skillId: 'xiangchong_weilv_target', xiangchong_weilv_slot: EquipSlot.WEAPON,
        candidateIndices: [1, 2, 3, 4, 5],
    } as any, 0, wlAiPayload)
    check('维律 AI：同伤势优先挑装备栏空着的队友', wlAiPayload.targetIndex === 2, JSON.stringify(wlAiPayload))
}

{
    // 联诛（吴匡）的 AI 接线：外报价只在「有比自己手牌大的档」时出现；内层只挑最小的、比自己大的档。
    // 修复前探针里【联诛】×0：分数表 10 分，但没人报价。
    const s = build(['zhenji', 'simayi', 'xiahoudun'], ['wukuang', 'caocao', 'guojia'], 3512)
    const ai = s.generals[0]
    ai.hand = [card('lj1', 'slash', CardSuit.SPADE, 6), card('lj2', 'dodge', CardSuit.HEART, 7)]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.attackUsedThisTurn = 0
    s.turnSerial = 7
    const ljSelf = { hand: ai.hand, playerId: AI_PLAYER_ID } as any
    const ljKeys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    check('联诛（AI）手牌 2 张时进入出牌候选（能调到 3/5）',
        ljKeys.some((k) => k.includes('wukuang_lianzhu')), ljKeys)
    check('联诛（AI）内层挑「比手牌大一档」而不是一上来丢到 1',
        pickSkillOption(s, ljSelf, AI_PLAYER_ID, 'wukuang_lianzhu', [
            { action: '1', label: '调整至1张' },
            { action: '3', label: '调整至3张' },
            { action: '5', label: '调整至5张' },
        ], {}) === '3')
    // 同一出牌阶段已用过 5：手牌 2 张时仍可报价，由引擎只给未用档（3）
    ai.wukuangUsedPhaseKey = currentPhaseKey(s)
    ai.wukuangUsed = [5]
    const ljMore = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    check('联诛（AI）同阶段已用 5 后手牌 2 张仍可再报价',
        ljMore.some((k) => k.includes('wukuang_lianzhu')), ljMore)
    // 手牌已 5 张：所有档都不比自己大 ⇒ 只该放弃，否则是白丢牌
    ai.hand = Array.from({ length: 5 }, (_, i) => card(`ljx${i}`, 'slash', CardSuit.CLUB, 3 + i))
    const ljNo = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    check('联诛（AI）手牌 5 张时不再报价（否则是纯丢牌）',
        !ljNo.some((k) => k.includes('wukuang_lianzhu')), ljNo)
}

{
    // ── 同裳：防具效果双向共享 + 向宠发动伙伴装备效果时摸一张 ──
    const s = build(['xiangchong', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3515)
    s.pendingResponseQueue = []
    s.roundSerial = 3
    const xc = s.generals[3]
    const partner = s.generals[4]
    xc.tongshangPartner = 4
    xc.tongshangRound = 3
    partner.equip.armor = card('ts-vine', EquipmentCardName.VINE, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    const eff = effectiveArmorOf(s, xc)
    check('同裳：向宠共享伙伴的防具（藤甲）',
        eff?.card.id === 'ts-vine' && eff.shared === true, eff)
    // 普通【杀】伤害被共享的藤甲免掉
    xc.hp = 3
    dealDamage(s, s.generals[0], xc, 1, undefined, { fromSlash: true, nature: 'normal' } as any)
    check('同裳：共享的藤甲使普通【杀】伤害无效', xc.hp === 3, xc.hp)
    // 火焰伤害 +1，且向宠因「发动伙伴装备效果」摸一张——先空手牌、牌堆放一张
    xc.hand = []
    s.deck = [card('ts-draw', BasicCardName.DODGE, CardSuit.HEART, 9)]
    xc.hp = 3
    partner.hp = 3
    dealDamage(s, s.generals[0], xc, 1, undefined, { nature: 'fire' } as any)
    check('同裳：共享的藤甲被火焰引燃伤害+1（3→1）', xc.hp === 1, xc.hp)
    check('同裳：向宠发动伙伴的装备效果时摸一张牌',
        xc.hand.some(c => c.id === 'ts-draw'), xc.hand.map(c => c.id))
    // 反方向：向宠自己穿着八卦阵，伙伴也能用它响应【杀】
    const s2 = build(['xiangchong', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3516)
    s2.pendingResponseQueue = []
    s2.roundSerial = 4
    const xc2 = s2.generals[3]
    const partner2 = s2.generals[4]
    xc2.tongshangPartner = 4
    xc2.tongshangRound = 4
    xc2.equip.armor = card('ts-bagua', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    s2.deck = Array.from({ length: 4 }, (_, i) => card(`ts2-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 1))
    const eff2 = effectiveArmorOf(s2, partner2)
    check('同裳：伙伴同样共享向宠的防具（八卦阵）',
        eff2?.card.id === 'ts-bagua' && eff2.shared === true, eff2)
    s2.pendingResponseQueue.unshift({
        type: ResponseType.DODGE,
        targetGeneralIndex: 4,
        context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0 },
    })
    const res = handleRespond(s2, partner2.playerId, { action: 'eight_trigrams' } as any)
    check('同裳：伙伴可以借向宠的八卦阵发动判定（不报错）',
        !(res && 'error' in res), res)
    check('同裳：伙伴发动的是对方的装备，不触发向宠的摸牌',
        xc2.hand.length === 0, xc2.hand.length)
}

{
    // ── 同裳：共享全部装备效果（武器特效 / 宝物），且双向生效 ──
    const s = build(['xiangchong', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3517)
    s.pendingResponseQueue = []
    s.roundSerial = 5
    const xc = s.generals[3]
    const partner = s.generals[4]
    xc.tongshangPartner = 4
    xc.tongshangRound = 5

    // 武器：借伙伴的诸葛连弩 ⇒ 杀次数不限；反向伙伴也借向宠的连弩
    partner.equip.weapon = card('ts-xb-cross', EquipmentCardName.CROSSBOW, CardSuit.DIAMOND, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
    check('同裳：向宠借伙伴的诸葛连弩（杀次数不限）', slashQuota(s, xc) >= 99, slashQuota(s, xc))
    check('同裳：effectiveWeaponOf 标出共享来源',
        effectiveWeaponOf(s, xc)?.card.id === 'ts-xb-cross' && effectiveWeaponOf(s, xc)?.shared === true,
        effectiveWeaponOf(s, xc))
    xc.equip.weapon = card('ts-xb-cross2', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
    partner.equip.weapon = undefined
    check('同裳：伙伴反向共享向宠的诸葛连弩', slashQuota(s, partner) >= 99, slashQuota(s, partner))

    // 武器特效：青釭剑共享 ⇒ 向宠的杀无视防具；朱雀羽扇（加强）共享 ⇒ 普通杀视为火杀
    xc.equip.weapon = undefined
    partner.equip.weapon = card('ts-xb-qg', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    const qgOpts = slashDamageOpts(xc, card('ts-sl-qg', BasicCardName.ATTACK, CardSuit.SPADE, 7), false, s)
    check('同裳：共享伙伴的青釭剑使【杀】无视防具',
        qgOpts.ignoresArmor === true && weaponEffectOf(s, xc, EquipmentCardName.QINGGANG_SWORD)?.shared === true,
        qgOpts)
    partner.equip.weapon = card('ts-xb-zq', EquipmentCardName.ZHUQUE_FAN, CardSuit.DIAMOND, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 4 })
    const zqOpts = slashDamageOpts(xc, card('ts-sl-zq', BasicCardName.ATTACK, CardSuit.SPADE, 8), true, s)
    check('同裳（加强）：共享伙伴的朱雀羽扇使普通【杀】视为火杀', zqOpts.nature === 'fire', zqOpts)
    check('同裳（加强）：不共享时朱雀羽扇不生效（伙伴自己仍生效）',
        slashDamageOpts(xc, card('ts-sl-zq2', BasicCardName.ATTACK, CardSuit.SPADE, 8), false, s).nature === 'normal'
        && slashDamageOpts(partner, card('ts-sl-zq3', BasicCardName.ATTACK, CardSuit.SPADE, 8), true, s).nature === 'fire')

    // 雌雄双股剑：共享触发，向宠发动伙伴的武器效果摸一张
    partner.equip.weapon = card('ts-xb-ds', EquipmentCardName.DOUBLE_SWORDS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    xc.hand = []
    s.deck = [card('ts-ds-draw', BasicCardName.DODGE, CardSuit.HEART, 9)]
    maybeDoubleSwords(s, 3, 2, card('ts-sl-ds', BasicCardName.ATTACK, CardSuit.HEART, 3))
    check('同裳：借伙伴的雌雄双股剑可触发（异性目标）',
        s.pendingResponseQueue.some(p => (p.context as Record<string, unknown>)?.skillId === 'equip_double_swords'),
        s.pendingResponseQueue.length)
    check('同裳：向宠发动伙伴的武器效果摸一张牌',
        xc.hand.some(c => c.id === 'ts-ds-draw'), xc.hand.map(c => c.id))
    s.pendingResponseQueue = []

    // 宝物：玉玺（摸牌阶段多摸一张）、照骨镜（出牌阶段结束时视为使用并摸一张）
    partner.equip.weapon = undefined
    partner.equip.treasure = card('ts-tr-yx', EquipmentCardName.YUXI, CardSuit.HEART, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.TREASURE })
    check('同裳：共享伙伴的玉玺（摸牌阶段多摸一张）', yuxiDrawBonus(s, xc) === 1, yuxiDrawBonus(s, xc))
    partner.equip.treasure = card('ts-tr-zg', EquipmentCardName.ZHAOGU_MIRROR, CardSuit.DIAMOND, 13,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.TREASURE })
    xc.hand = [card('ts-zg-peach', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.deck = [card('ts-zg-draw', BasicCardName.DODGE, CardSuit.HEART, 9)]
    const zgHung = maybeZhaoguMirrorEnd(s, xc)
    check('同裳：共享伙伴的照骨镜可发动', zgHung === true, zgHung)
    handleRespond(s, xc.playerId, { action: 'zhaogu_yes' } as any)
    check('同裳：发动伙伴的照骨镜摸一张牌',
        xc.hand.some(c => c.id === 'ts-zg-draw'), xc.hand.map(c => c.id))
    s.pendingResponseQueue = []

    // 宝物：六龙骖驾（共享攻击范围修正）
    partner.equip.treasure = undefined
    const distBefore = getAttackRange(xc, s.generals[0], s.generals).distance
    partner.equip.treasure = card('ts-tr-ll', EquipmentCardName.LIULONG_CANJIA, CardSuit.HEART, 13,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.TREASURE })
    const distAfter = getAttackRange(xc, s.generals[0], s.generals).distance
    check('同裳：共享伙伴的六龙骖驾使攻击距离 -X',
        distAfter === distBefore - 1, `${distBefore}→${distAfter}`)
    const revBefore = distBefore
    const revAfter = getAttackRange(s.generals[0], xc, s.generals).distance
    check('同裳：共享伙伴的六龙骖驾使对方计算与向宠的距离 +X',
        revAfter === revBefore + 1, `${revBefore}→${revAfter}`)

    // 宝物：木牛流马（借伙伴的扣置 / 取回 / 移交，移走的是伙伴装备区里的牌）
    partner.equip.treasure = card('ts-tr-mn', EquipmentCardName.MUNIU_LIUMA, CardSuit.DIAMOND, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.TREASURE })
    xc.hand = [card('ts-mn-c1', BasicCardName.ATTACK, CardSuit.SPADE, 4)]
    const mnPut = useCaseEquipMuniuLiuma(s, xc, { cardIds: ['ts-mn-c1'] })
    check('同裳：向宠可把牌扣置到伙伴的【木牛流马】下',
        !(mnPut && 'error' in mnPut) && muniuUnderCards(partner).length === 1 && xc.hand.length === 0,
        mnPut ?? `under=${muniuUnderCards(partner).length}`)
    const mnTake = useCaseEquipMuniuLiuma(s, xc, {})
    check('同裳：扣置的牌可取回到向宠手里',
        !(mnTake && 'error' in mnTake) && xc.hand.some(c => c.id === 'ts-mn-c1') && muniuUnderCards(partner).length === 0,
        mnTake ?? xc.hand.map(c => c.id))
    xc.muniuPhaseKey = undefined
    xc.hand = [card('ts-mn-c2', BasicCardName.ATTACK, CardSuit.CLUB, 5)]
    const mnMove = useCaseEquipMuniuLiuma(s, xc, { cardIds: ['ts-mn-c2'], targetIndices: [5] })
    check('同裳：可把伙伴的【木牛流马】移交给其他人',
        !(mnMove && 'error' in mnMove) && !partner.equip.treasure
        && s.generals[5].equip.treasure?.id === 'ts-tr-mn', mnMove ?? '')
}

{
    // ── 同裳：AI 预估侧共享感知（F-1521 遗留）──
    // 席位：向宠(3) 与目标曹操(4) 相邻；伙伴华佗(5) 持有共享装备。
    const s = build(['xiangchong', 'caocao', 'huatuo'], ['guojia', 'zhenji', 'sunquan'], 3518)
    s.pendingResponseQueue = []
    s.roundSerial = 6
    s.turnPhase = TurnPhase.ACTION
    const xc = s.generals[3]
    const foe = s.generals[4]
    const mate = s.generals[5]
    xc.tongshangPartner = 5
    xc.tongshangRound = 6
    foe.hp = 1
    foe.hand = []
    foe.equip = {} as any
    xc.hand = [card('ts-mate-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]

    // ① 武器：伙伴的朱雀羽扇（攻击范围 4）让普通【杀】能穿目标的藤甲——斩杀线认这条路径
    mate.equip.weapon = card('ts-ai-zq', EquipmentCardName.ZHUQUE_FAN, CardSuit.DIAMOND, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 4 })
    foe.equip.armor = card('ts-ai-vine', EquipmentCardName.VINE, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    check('同裳 AI：共享伙伴的朱雀羽扇使斩杀线认定普通【杀】可穿藤甲',
        lethalLine(s, xc.playerId, 4).sources.includes('杀'), lethalLine(s, xc.playerId, 4))
    check('同裳 AI：aiHasWeapon 识别共享的朱雀羽扇',
        aiHasWeapon(s, xc, EquipmentCardName.ZHUQUE_FAN) === true)
    xc.tongshangRound = 0
    check('同裳 AI：无共享时同一条路径不成立（普通【杀】被藤甲免疫）',
        !lethalLine(s, xc.playerId, 4).sources.includes('杀'), lethalLine(s, xc.playerId, 4))
    xc.tongshangRound = 6

    // ② 武器：伙伴的青釭剑 ⇒ AI 认定无视防具
    mate.equip.weapon = card('ts-ai-qg', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    check('同裳 AI：共享伙伴的青釭剑使 armorIgnoredAgainst 成立',
        armorIgnoredAgainst(s, xc, foe) === true)
    xc.tongshangRound = 0
    check('同裳 AI：无共享时青釭剑不生效', armorIgnoredAgainst(s, xc, foe) === false)
    xc.tongshangRound = 6

    // ③ 武器：伙伴的古锭刀 ⇒ 目标空手时【杀】伤害 +1
    mate.equip.weapon = card('ts-ai-gd', EquipmentCardName.GUDING_BLADE, CardSuit.SPADE, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    const gdBonus = slashDamageBonus(s, xc, foe, 'current')
    check('同裳 AI：共享伙伴的古锭刀计入【杀】伤害加成',
        gdBonus.reasons.includes('古锦刀') && gdBonus.amount === 1, gdBonus)
    xc.tongshangRound = 0
    check('同裳 AI：无共享时古锭刀不计入伤害加成',
        slashDamageBonus(s, xc, foe, 'current').amount === 0)
    xc.tongshangRound = 6
    mate.equip.weapon = undefined

    // ④ 防具：目标借伙伴的藤甲 ⇒ 火伤 +1、南蛮免疫；八卦阵 ⇒ 命中率减半
    mate.equip.armor = card('ts-ai-vine2', EquipmentCardName.VINE, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    foe.equip.armor = undefined
    // 目标本身是伙伴一侧：令目标华佗借向宠的藤甲（双向）
    xc.equip.armor = mate.equip.armor
    mate.equip.armor = undefined
    check('同裳 AI：目标共享伙伴的藤甲时 aoeImmune 南蛮成立',
        aoeImmune(s, mate, 'barbarians', undefined) === true)
    check('同裳 AI：目标共享伙伴的藤甲时火焰伤害 +1',
        effectiveDamage(mate, { state: s, amount: 1, nature: 'fire' }) === 2,
        effectiveDamage(mate, { state: s, amount: 1, nature: 'fire' }))
    check('同裳 AI：无 state 时仍按目标自身面板（不吃共享）',
        effectiveDamage(mate, { amount: 1, nature: 'fire' }) === 1)

    // 八卦阵共享：横扫向宠自己的防具替换成八卦阵，伙伴华佗也共享命中率减半
    xc.equip.armor = card('ts-ai-bagua', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    check('同裳 AI：aiHasBaguaArmor 识别伙伴借来的八卦阵', aiHasBaguaArmor(s, mate) === true)
    const oddsShared = predictSlash(mate, card('ts-ai-s1', BasicCardName.ATTACK, CardSuit.SPADE, 8), {
        state: s, dodgeChance: 0,
    })
    const oddsOwn = predictSlash(mate, card('ts-ai-s2', BasicCardName.ATTACK, CardSuit.SPADE, 8), { dodgeChance: 0 })
    check('同裳 AI：predictSlash 计入共享八卦阵（命中率 1→0.5）',
        oddsShared.hitChance === 0.5 && oddsOwn.hitChance === 1,
        `${oddsShared.hitChance}/${oddsOwn.hitChance}`)

    // ⑤ 坐骑：伙伴的 +1 马对敌方计算距离生效；AI 侧 aiHasHorse 同步识别
    xc.equip.armor = undefined
    mate.equip.plus_horse = card('ts-ai-plus', EquipmentCardName.PLUS_HORSE, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE })
    check('同裳 AI：aiHasHorse 识别共享的 +1 马', aiHasHorse(s, xc, 'plus') === true)
    check('同裳 AI：aiHasHorse 无共享时不成立', (() => {
        xc.tongshangRound = 0
        const off = aiHasHorse(s, xc, 'plus')
        xc.tongshangRound = 6
        return off === false
    })())
}

{
    // ── 空城②：伤害类牌结算结束仍未造成伤害（非【杀】路径）⇒ 使用者失去 1 点体力 ──
    const s = build(['zhugeliang_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3510)
    const zgl = s.generals[3]
    const user = s.generals[4]
    const hpBefore = user.hp
    zgl.kongchengCardId = 'kc-duel-1'
    zgl.kongchengUserId = 4
    zgl.kongchengHit = false
    maybeKongchengResolved(s, user, card('kc-duel-1', TrickCardName.DUEL, CardSuit.SPADE, 8), [3])
    check('空城：决斗等非杀伤害牌结算结束未造成伤害 ⇒ 使用者失去 1 点体力',
        user.hp === hpBefore - 1, `${hpBefore}->${user.hp}`)
    check('空城：追扣后清掉本张牌的空城标记', zgl.kongchengCardId === undefined && zgl.kongchengUserId === undefined,
        `${zgl.kongchengCardId}/${zgl.kongchengUserId}`)

    const s2 = build(['zhugeliang_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3511)
    const zgl2 = s2.generals[3]
    const user2 = s2.generals[4]
    const hpBefore2 = user2.hp
    zgl2.kongchengCardId = 'kc-fire-1'
    zgl2.kongchengUserId = 4
    zgl2.kongchengHit = true
    maybeKongchengResolved(s2, user2, card('kc-fire-1', TrickCardName.FIRE_ATTACK, CardSuit.HEART, 2), [3])
    check('空城：已造成伤害时结算结束不追扣', user2.hp === hpBefore2 && zgl2.kongchengCardId === undefined,
        `${hpBefore2}->${user2.hp} card=${zgl2.kongchengCardId}`)
}

finishChecks('吴匡 / 势诸葛亮 / 向宠检查')




