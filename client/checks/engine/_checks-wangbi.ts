/**
 * 检查片：王必（指逆 / 炴营）。
 *
 * 覆盖：指逆的准备阶段询问、展示三张、人工选两张重铸、人工选一张弃置、三张全伤害牌时的伤害 + 翻面；
 * 炴营的人工选三张重铸、全为自己的牌时改为蓄谋、失去基本牌者可当火【杀】/【火攻】对王必使用、
 * 王必可以用被重铸留在弃牌堆里的【闪】响应【杀】。
 */
import { BasicCardName, Card, CardCategory, CardSuit, EquipSlot, ResponseType, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { card, check, buildMatch as build, finishChecks } from '../harness'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { handleRespond } from '../../src/engine/game-actions'
import { maybeWangbiYingying, maybeWangbiZhini } from '../../src/engine/game-actions/wangbi-skills'

// 武将池与坐标：王必在 index 3，其余为对手
const warmIds = ['wangbi', 'sunquan', 'liubei']
const coolIds = ['caocao', 'guojia', 'zhenji']

function lastAsk(s: ReturnType<typeof build>, skillId: string) {
    return [...s.pendingResponseQueue].reverse().find(p => (p.context as any)?.skillId === skillId)
}

check('王必在乱斗池里（夹具前提）', BRAWL_POOL_IDS.includes('wangbi'), 'wangbi 不在 BRAWL_POOL_IDS')
check('指逆 / 炴营技能已登记到武将文本',
    (getGeneralById('wangbi')?.skills ?? []).some(s => s.id === 'wangbi_zhini')
    && (getGeneralById('wangbi')?.skills ?? []).some(s => s.id === 'wangbi_yingying'),
    getGeneralById('wangbi')?.skills)

{
    // ── 指逆：准备阶段入口只问「是否选目标」，不直接结算 ──
    const s = build(warmIds, coolIds, 4001)
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card(`dk1-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 1))
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    const wb = s.generals[3]
    s.generals[0].hand = [card('t0-1', BasicCardName.DODGE, CardSuit.HEART, 1)]
    const ok = maybeWangbiZhini(s, wb)
    const ask = s.pendingResponseQueue[0]
    check('指逆：准备阶段入口弹出选目标询问（不自动挑目标）',
        ok && ask?.type === ResponseType.SKILL_CHOOSE_TARGET
        && (ask.context as any)?.skillId === 'wangbi_zhini',
        { ok, type: ask?.type, skillId: (ask?.context as any)?.skillId })
}

{
    // ── 指逆：人工选两张重铸 + 人工选一张弃置 ──
    const s = build(warmIds, coolIds, 4003)
    s.pendingResponseQueue = []
    s.deck = [
        card('dk2-0', BasicCardName.DODGE, CardSuit.HEART, 1),
        card('dk2-1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        // 留足牌堆：准备阶段收尾还会继续摸牌，牌堆见底会把弃牌堆洗回牌堆导致断言看不到弃牌
        ...Array.from({ length: 12 }, (_, i) => card(`dk2-x-${i}`, BasicCardName.DODGE, CardSuit.CLUB, i + 1)),
    ]
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    const wb = s.generals[3]
    const tgt = s.generals[0]
    tgt.hp = 2
    tgt.hand = [
        card('e-1', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('e-2', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('e-3', BasicCardName.PEACH, CardSuit.HEART, 5),
    ]
    const flipBefore = tgt.flipped === true
    maybeWangbiZhini(s, wb)
    handleRespond(s, wb.playerId, { targetIndex: 0 } as any)
    // 应弹出人工选牌：重铸 2 张（候选为展示的三张）
    const recastAsk = s.pendingResponseQueue[0]
    check('指逆：先人工选要重铸的两张（候选=展示的三张）',
        recastAsk?.type === ResponseType.SKILL_PICK_CARD
        && (recastAsk.context as any)?.skillId === 'wangbi_zhini_recast'
        && (recastAsk.context as any)?.count === 2
        && JSON.stringify((recastAsk.context as any)?.candidateCardIds) === JSON.stringify(['e-1', 'e-2', 'e-3']),
        recastAsk?.context)
    handleRespond(s, wb.playerId, { cardIds: ['e-1', 'e-2'] } as any)
    // 选完重铸后目标补摸 2 张，再弹出人工选弃置 1 张
    check('指逆：重铸的两张进弃牌堆，目标补摸两张',
        s.discard.some(c => c.id === 'e-1') && s.discard.some(c => c.id === 'e-2')
        && tgt.hand.some(c => c.id === 'dk2-0') && tgt.hand.some(c => c.id === 'dk2-1'),
        { discard: s.discard.map(c => c.id), hand: tgt.hand.map(c => c.id) })
    const discardAsk = s.pendingResponseQueue[0]
    check('指逆：再人工选弃置的一张（候选=剩余手牌/装备）',
        discardAsk?.type === ResponseType.SKILL_PICK_CARD
        && (discardAsk.context as any)?.skillId === 'wangbi_zhini_discard'
        && (discardAsk.context as any)?.count === 1,
        discardAsk?.context)
    handleRespond(s, wb.playerId, { cardIds: ['e-3'] } as any)
    check('指逆：弃置选中的牌、目标手牌只剩补摸的两张',
        s.discard.some(c => c.id === 'e-3')
        && tgt.hand.map(c => c.id).sort().join(',') === 'dk2-0,dk2-1',
        { discard: s.discard.map(c => c.id), hand: tgt.hand.map(c => c.id) })
    check('指逆：未出现三张伤害牌时不造成伤害、不翻面',
        tgt.hp === 2 && (tgt.flipped === true) === flipBefore,
        { hp: tgt.hp, flipped: tgt.flipped })
}

{
    // ── 指逆：三张均为伤害牌 → 造成 1 点伤害并翻面 ──
    const s = build(warmIds, coolIds, 4002)
    s.pendingResponseQueue = []
    s.deck = [
        card('dk3-0', BasicCardName.DODGE, CardSuit.HEART, 1),
        card('dk3-1', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    const wb = s.generals[3]
    const tgt = s.generals[0]
    tgt.hp = 4
    tgt.maxHp = 4
    tgt.hand = [
        card('d-1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('d-2', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('d-3', BasicCardName.ATTACK, CardSuit.HEART, 5),
    ]
    maybeWangbiZhini(s, wb)
    handleRespond(s, wb.playerId, { targetIndex: 0 } as any)
    handleRespond(s, wb.playerId, { cardIds: ['d-1', 'd-2'] } as any)
    handleRespond(s, wb.playerId, { cardIds: ['d-3'] } as any)
    check('指逆：三张全为伤害牌 → 1 点伤害 + 翻面',
        tgt.hp === 3 && tgt.flipped === true,
        { hp: tgt.hp, flipped: tgt.flipped })
}

{
    // ── 炴营：全部是自己的牌 → 询问「依次蓄谋之」或「照常重铸」 ──
    const s = build(warmIds, coolIds, 4004)
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card(`dk4-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 1))
    s.turnPhase = TurnPhase.TURN_END
    s.activeGeneralIndex = 3
    const wb = s.generals[3]
    wb.hand = [
        card('w-1', BasicCardName.DODGE, CardSuit.HEART, 1),
        card('w-2', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('w-3', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ]
    maybeWangbiYingying(s, wb)
    const pick = s.pendingResponseQueue[0]
    check('炴营：升级为人工选三张（候选来自全场手牌/装备）',
        pick?.type === ResponseType.SKILL_PICK_CARD
        && (pick.context as any)?.skillId === 'wangbi_yingying_pick'
        && (pick.context as any)?.count === 3
        && (pick.context as any)?.candidateCardIds.length >= 3,
        pick?.context)
    handleRespond(s, wb.playerId, { cardIds: ['w-1', 'w-2', 'w-3'] } as any)
    const ask = s.pendingResponseQueue[0]
    check('炴营：全为自己的牌时弹出「蓄谋 / 重铸」确认',
        ask?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && (ask.context as any)?.skillId === 'wangbi_yingying_xumou',
        ask?.context)
    handleRespond(s, wb.playerId, { action: 'xumou' } as any)
    check('炴营：选择蓄谋 → 三张牌进入蓄谋区、不进弃牌堆',
        (wb.xumouCards ?? []).length === 3
        && !s.discard.some(c => ['w-1', 'w-2', 'w-3'].includes(c.id)),
        { xumou: (wb.xumouCards ?? []).map(c => c.id), discard: s.discard.map(c => c.id) })

    // 再走一次：选择照常重铸 → 进弃牌堆并补摸
    const s2 = build(warmIds, coolIds, 4004)
    s2.pendingResponseQueue = []
    s2.deck = Array.from({ length: 10 }, (_, i) => card(`dk5-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 1))
    s2.turnPhase = TurnPhase.TURN_END
    s2.activeGeneralIndex = 3
    const wb2 = s2.generals[3]
    wb2.hand = [
        card('w-1', BasicCardName.DODGE, CardSuit.HEART, 1),
        card('w-2', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('w-3', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ]
    maybeWangbiYingying(s2, wb2)
    handleRespond(s2, wb2.playerId, { cardIds: ['w-1', 'w-2', 'w-3'] } as any)
    handleRespond(s2, wb2.playerId, { action: 'recast' } as any)
    check('炴营：选择照常重铸 → 三张进弃牌堆、自己补摸三张',
        s2.discard.some(c => c.id === 'w-1') && s2.discard.some(c => c.id === 'w-2')
        && wb2.hand.length === 3,
        { discard: s2.discard.map(c => c.id), hand: wb2.hand.map(c => c.id) })
}

{
    // ── 炴营：混着其他角色的牌 → 不可蓄谋；失去基本牌者可当火【杀】/【火攻】对王必使用 ──
    const s = build(warmIds, coolIds, 4005)
    s.pendingResponseQueue = []
    s.deck = [
        card('dk6-0', BasicCardName.PEACH, CardSuit.HEART, 1),
        card('dk6-1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('dk6-2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.turnPhase = TurnPhase.TURN_END
    s.activeGeneralIndex = 3
    const wb = s.generals[3]
    const other = s.generals[4]
    wb.hand = [card('w-basic', BasicCardName.DODGE, CardSuit.HEART, 4)]
    other.hand = [
        card('o-basic', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('o-trick', TrickCardName.DRAW_TWO, CardSuit.HEART, 6, CardCategory.TRICK),
    ]
    maybeWangbiYingying(s, wb)
    handleRespond(s, wb.playerId, { cardIds: ['w-basic', 'o-basic', 'o-trick'] } as any)
    check('炴营：混着别人的牌时不询问蓄谋，各自补摸',
        !s.pendingResponseQueue.some(p => (p.context as any)?.skillId === 'wangbi_yingying_xumou')
        && s.discard.some(c => c.id === 'o-trick') && s.discard.some(c => c.id === 'w-basic'),
        { queue: s.pendingResponseQueue.map(p => (p.context as any)?.skillId) })
    check('炴营：记录被重铸的牌供王必响应',
        (wb.yingyingRecastIds ?? []).sort().join(',') === 'o-basic,o-trick,w-basic'
        && wb.yingyingRecastTurn === (s.turnSerial ?? 0),
        { recastIds: wb.yingyingRecastIds, turn: wb.yingyingRecastTurn, cur: s.turnSerial })
    // 失去基本牌的 other 得到「火杀 / 火攻 / 放弃」询问
    const useAsk = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'wangbi_yingying_use')
    check('炴营：失去基本牌的 other 得到火杀/火攻询问',
        !!useAsk && useAsk.targetGeneralIndex === 4,
        useAsk?.context)
    // 先把 wb 摸的【桃】变成非【闪】：拿掉 wb 的手牌，验证只能靠被重铸的牌响应
    wb.hand = wb.hand.filter(c => c.id !== 'w-basic')
    handleRespond(s, other.playerId, { action: 'fire_slash' } as any)
    const cardAsk = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'wangbi_yingying_use_card')
    check('炴营：选择当火【杀】后人工选手牌', !!cardAsk && cardAsk.targetGeneralIndex === 4, cardAsk?.context)
    handleRespond(s, other.playerId, { cardIds: [other.hand[0].id] } as any)
    const dodgeAsk = s.pendingResponseQueue.find(p => p.type === ResponseType.DODGE)
    check('炴营：火【杀】对王必使用后王必需要出【闪】', !!dodgeAsk && dodgeAsk.targetGeneralIndex === 3,
        { types: s.pendingResponseQueue.map(p => p.type) })
    const hpBefore = wb.hp
    // 王必手牌里没有【闪】，但被重铸的 w-basic 是【闪】且在弃牌堆
    const yc = handleRespond(s, wb.playerId, { action: 'yingying_recast', cardId: 'w-basic' } as any)
    check('炴营：王必可以用被重铸的【闪】响应，未受伤、该牌离开弃牌堆',
        !(yc && 'error' in yc) && wb.hp === hpBefore && !s.discard.some(c => c.id === 'w-basic'),
        { err: yc, hp: wb.hp, discard: s.discard.map(c => c.id) })
}

{
    // ── 炴营：重铸记录跨回合失效 ──
    const s = build(warmIds, coolIds, 4006)
    s.pendingResponseQueue = []
    s.turnSerial = 5
    s.activeGeneralIndex = 3
    s.generals[3].yingyingRecastIds = ['old-dodge']
    s.generals[3].yingyingRecastTurn = 4
    s.discard.push(card('old-dodge', BasicCardName.DODGE, CardSuit.HEART, 9))
    s.pendingResponseQueue.unshift({
        type: ResponseType.DODGE,
        targetGeneralIndex: 3,
        context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0 },
    })
    const res = handleRespond(s, s.generals[3].playerId, { action: 'yingying_recast', cardId: 'old-dodge' } as any)
    check('炴营：非本回合的被重铸牌不能用来响应',
        !!(res && 'error' in res), res)
}

{
    // ── 炴营：弃牌堆里不是【闪】的被重铸牌不能拿来响应 ──
    const s = build(warmIds, coolIds, 4007)
    s.pendingResponseQueue = []
    s.turnSerial = 6
    s.activeGeneralIndex = 3
    const wb = s.generals[3]
    wb.yingyingRecastIds = ['not-dodge']
    wb.yingyingRecastTurn = 6
    s.discard.push(card('not-dodge', BasicCardName.PEACH, CardSuit.HEART, 9))
    s.pendingResponseQueue.unshift({
        type: ResponseType.DODGE,
        targetGeneralIndex: 3,
        context: { attackerGeneralIndex: 0, requiredDodges: 1, dodgesReceived: 0 },
    })
    const res = handleRespond(s, wb.playerId, { action: 'yingying_recast', cardId: 'not-dodge' } as any)
    check('炴营：非【闪】的被重铸牌不能当【闪】打出去',
        !!(res && 'error' in res), res)
}

check('王必夹具里没有镜像武将', new Set([...warmIds, ...coolIds]).size === 6, [...warmIds, ...coolIds])

finishChecks('wangbi')
