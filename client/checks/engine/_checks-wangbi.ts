/**
 * 技能实现：王必（指逆 / 炴营）。
 *
 * buildMatch 的席位：第一个参数落在 3–5 号位；本片把 王必 放在 3 号位。
 *
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-wangbi.ts
 */
import { BasicCardName, CardCategory, CardSuit, ResponseType, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { card, check, buildMatch as build, finishChecks } from '../harness'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { handleRespond } from '../../src/engine/game-actions'
import { YINGYING, ZHINI, maybeWangbiYingying, maybeWangbiZhini } from '../../src/engine/game-actions/wangbi-skills'

console.log('[王必]')

{
    const wb = getGeneralById('wangbi')
    check('王必登记为 3 血魏势力男性',
        !!wb && wb.maxHp === 3 && wb.kingdom === 'wei' && wb.gender === 'male',
        wb && `${wb.maxHp}/${wb.kingdom}/${wb.gender}`)
    check('王必原生技能为指逆/炴营',
        !!wb && [ZHINI, YINGYING].every(id => wb.skills.some(s => s.id === id)),
        wb?.skills.map(s => s.id))
    check('王必在乱斗池', BRAWL_POOL_IDS.includes('wangbi'))
}

{
    // ── 指逆：准备阶段选人 ──
    const s = build(['wangbi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 4001)
    s.pendingResponseQueue = []
    const wb = s.generals[3]
    s.generals[5].hand = [card('t-1', BasicCardName.ATTACK, CardSuit.SPADE, 1)]
    const asked = maybeWangbiZhini(s, wb)
    const ask = s.pendingResponseQueue[0]
    check('指逆：准备阶段弹出选人框，候选是其他有手牌的角色',
        asked && ask?.type === ResponseType.SKILL_CHOOSE_TARGET
        && (ask?.context as any)?.skillId === ZHINI
        && ((ask?.context as any)?.candidateIndices ?? []).includes(5)
        && !((ask?.context as any)?.candidateIndices ?? []).includes(3),
        { asked, cands: (ask?.context as any)?.candidateIndices })
}

{
    // ── 指逆：三张全伤害牌 → 造成 1 点伤害并翻面 ──
    const s = build(['wangbi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 4002)
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 8 }, (_, i) => card(`dk-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 1))
    const wb = s.generals[3]
    const target = s.generals[5]
    target.hand = [
        card('d-1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('d-2', BasicCardName.ATTACK, CardSuit.CLUB, 3),
        card('d-3', BasicCardName.ATTACK, CardSuit.HEART, 4),
    ]
    const hpBefore = target.hp
    maybeWangbiZhini(s, wb)
    handleRespond(s, wb.playerId, { targetIndices: [5] } as any)
    check('指逆：三张伤害牌造成 1 点伤害',
        target.hp === hpBefore - 1 || target.alive === false, { before: hpBefore, after: target.hp })
    check('指逆：目标翻面', target.flipped === true, target.flipped)
}

{
    // ── 指逆：火杀/雷杀/刺杀都属于伤害牌，不能只认普通杀 ──
    const s = build(['wangbi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 4006)
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 8 }, (_, i) => card(`dk-s-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 1))
    const wb = s.generals[3]
    const target = s.generals[5]
    target.hand = [
        card('ds-1', BasicCardName.FIRE_SLASH, CardSuit.DIAMOND, 2),
        card('ds-2', BasicCardName.THUNDER_SLASH, CardSuit.SPADE, 3),
        card('ds-3', BasicCardName.ASSASSINATE, CardSuit.CLUB, 4),
    ]
    const hpBefore = target.hp
    maybeWangbiZhini(s, wb)
    handleRespond(s, wb.playerId, { targetIndices: [5] } as any)
    check('指逆：火杀/雷杀/刺杀三张均按伤害牌结算（造成伤害并翻面）',
        (target.hp === hpBefore - 1 || target.alive === false) && target.flipped === true,
        { before: hpBefore, after: target.hp, flipped: target.flipped })
}

{
    // ── 指逆：重铸两张、弃置一张 ──
    const s = build(['wangbi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 4003)
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 8 }, (_, i) => card(`dk2-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 1))
    const wb = s.generals[3]
    const target = s.generals[5]
    target.hand = [
        card('e-1', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
        card('e-2', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('e-3', BasicCardName.DODGE, CardSuit.CLUB, 7),
    ]
    maybeWangbiZhini(s, wb)
    handleRespond(s, wb.playerId, { targetIndices: [5] } as any)
    check('指逆：三张牌都离开了原手牌',
        !['e-1', 'e-2', 'e-3'].some(id => target.hand.some(c => c.id === id)),
        target.hand.map(c => c.id))
    check('指逆：目标补摸了两张（重铸）', target.hand.length === 2, target.hand.map(c => c.id))
    check('指逆：三张都进了弃牌堆',
        ['e-1', 'e-2', 'e-3'].every(id => s.discard.some(c => c.id === id)),
        s.discard.map(c => c.id))
    check('指逆：没有伤害牌时不翻面', target.flipped !== true, target.flipped)
}

{
    // ── 炴营：三张都是自己的牌 → 蓄谋 ──
    const s = build(['wangbi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 4004)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.TURN_END
    const wb = s.generals[3]
    wb.hand = [
        card('w-1', BasicCardName.DODGE, CardSuit.HEART, 8),
        card('w-2', BasicCardName.DODGE, CardSuit.HEART, 9),
        card('w-3', BasicCardName.DODGE, CardSuit.HEART, 10),
    ]
    for (const g of [s.generals[4], s.generals[5]]) g.hand = []
    maybeWangbiYingying(s, wb)
    check('炴营：三张自己的牌进入蓄谋区',
        (wb.xumouCards ?? []).length === 3 && wb.hand.length === 0,
        { xumou: (wb.xumouCards ?? []).map(c => c.id), hand: wb.hand.map(c => c.id) })
    check('炴营：没有把手牌补回来', wb.hand.length === 0, wb.hand.map(c => c.id))
}

{
    // ── 炴营：混着别人的牌 → 进弃牌堆并各补摸一张 ──
    const s = build(['wangbi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 4005)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.TURN_END
    s.deck = Array.from({ length: 8 }, (_, i) => card(`dk3-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 1))
    const wb = s.generals[3]
    const other = s.generals[5]
    wb.hand = [card('x-1', BasicCardName.DODGE, CardSuit.HEART, 11)]
    other.hand = [
        card('x-2', BasicCardName.DODGE, CardSuit.DIAMOND, 12),
        card('x-3', BasicCardName.DODGE, CardSuit.DIAMOND, 13),
    ]
    maybeWangbiYingying(s, wb)
    check('炴营：混着别人的牌时都进弃牌堆',
        ['x-1', 'x-2', 'x-3'].every(id => s.discard.some(c => c.id === id))
        && (wb.xumouCards ?? []).length === 0,
        { discard: s.discard.map(c => c.id), xumou: wb.xumouCards })
    check('炴营：各持有者按重铸张数补摸',
        wb.hand.length === 1 && other.hand.length === 2,
        { wb: wb.hand.map(c => c.id), other: other.hand.map(c => c.id) })
}

{
    // ── 伤害牌判定：普通锦囊也算 ──
    const s = build(['wangbi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 4006)
    s.pendingResponseQueue = []
    const target = s.generals[5]
    target.hand = [
        card('y-1', TrickCardName.DUEL, CardSuit.SPADE, 1, CardCategory.TRICK),
        card('y-2', TrickCardName.BARBARIANS, CardSuit.CLUB, 2, CardCategory.TRICK),
        card('y-3', TrickCardName.ARROWS, CardSuit.HEART, 3, CardCategory.TRICK),
    ]
    maybeWangbiZhini(s, s.generals[3])
    handleRespond(s, s.generals[3].playerId, { targetIndices: [5] } as any)
    check('指逆：决斗/南蛮/万箭都算伤害牌（三张→翻面）', target.flipped === true, target.flipped)
}

finishChecks('王必检查')
