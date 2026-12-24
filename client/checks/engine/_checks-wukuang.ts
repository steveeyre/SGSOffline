/**
 * 技能实现：吴匡 / 势诸葛亮 / 向宠。
 *
 * 注意：buildMatch 的席位是 aiIds 在前（0–2）、humanIds 在后（3–5），
 * 所以三名新武将（放在 humanIds 里）都在 3 号位。
 *
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-wukuang.ts
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { card, check, buildMatch as build, finishChecks } from '../harness'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { dispatchCardUse, handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import {
    KONGCHENG, LIANZHU, TONGSHANG, WEILV, YUANLV,
    maybeTongshangRoundStart, maybeYuanlvTurnEnd,
} from '../../src/engine/game-actions/wukuang-skills'
import { ZUODING_SP } from '../../src/engine/game-actions/zhongyao-sp-skills'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { markCentralCard } from '../../src/engine/game-actions/base'
import { listPlayOptions } from '../../src/engine/local-ai'
import { pickSkillOption } from '../../src/engine/ai-skill-option'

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
    // ── 联诛：调整至 5 张，中间那张记为「最中间的牌」；本回合不能再调整 ──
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
    check('联诛：本回合记录生效', typeof wk.wukuangTurn === 'number', wk.wukuangTurn)
    const again = handleUseSkill(s, wk.playerId, { skillId: LIANZHU } as any) as any
    check('联诛：本回合不能再调整手牌', !!again?.error, again?.error)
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
    // 手牌已 5 张：所有档都不比自己大 ⇒ 只该放弃，否则是白丢牌
    ai.hand = Array.from({ length: 5 }, (_, i) => card(`ljx${i}`, 'slash', CardSuit.CLUB, 3 + i))
    const ljNo = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    check('联诛（AI）手牌 5 张时不再报价（否则是纯丢牌）',
        !ljNo.some((k) => k.includes('wukuang_lianzhu')), ljNo)
}

finishChecks('吴匡 / 势诸葛亮 / 向宠检查')




