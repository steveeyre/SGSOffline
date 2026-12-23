/**
 * 乱斗池刘琦（2026-12-19）：问计 / 屯江。
 * 覆盖：定义与池成员、出牌阶段开始询问与放弃、自选交牌（手牌/装备）、
 * 同类别牌不可被响应（基本/锦囊/决斗/南蛮）、跨回合失效、结束阶段未造成伤害摸全场势力数。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { checkAndOpenNegateWindow, handleRespond, handleUseCard, negateWindowTimeout, processAutoExecutePending } from '../../src/engine/game-actions'
import { dealDamage } from '../../src/engine/game-actions/damage'
import { kingdomCount } from '../../src/engine/game-actions/base'
import {
    maybeLiuqiTunjiangEnd, maybeLiuqiWenjiStart,
} from '../../src/engine/game-actions/liuqi-skills'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

function basic(id: string, name: any = BasicCardName.DODGE, suit: CardSuit = CardSuit.HEART): any {
    return card(id, name, suit, 2, CardCategory.BASIC)
}
function trick(id: string, name: TrickCardName, suit: CardSuit = CardSuit.SPADE, value = 7): any {
    return card(id, name, suit, value, CardCategory.TRICK, { trickType: 'instant' })
}
function setup(seed: number, aiIds: string[] = ['caocao', 'zhenji', 'guojia']) {
    const s = build(['liuqi', 'huatuo', 'sunquan'], aiIds, seed)
    const lq = s.generals[3]
    const target = s.generals[4]
    s.pendingResponseQueue = []
    s.turnSerial = 5
    s.actionPhaseSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    return { s, lq, target }
}

// ── ①：定义与池成员 ────────────────────────────────────────
{
    const def = getGeneralById('liuqi')!
    check('刘琦：名称与基础属性', def?.name === '刘琦' && def?.maxHp === 3
        && def?.gender === 'male' && def?.kingdom === 'qun',
    `${def?.name}/${def?.maxHp}/${def?.gender}/${def?.kingdom}`)
    check('刘琦：技能为问计与屯江', def?.skills.map(s => s.id).join(',') === 'liuqi_wenji,liuqi_tunjiang',
        def?.skills.map(s => s.id))
    check('刘琦在乱斗池', BRAWL_POOL_IDS.includes('liuqi'))
}

// ── ②：问计：出牌阶段开始询问、放弃无副作用 ────────────────
{
    const { s, lq, target } = setup(9701)
    target.hand = [basic('t-card')] as never
    maybeLiuqiWenjiStart(s, lq)
    const ask = findPending(s, 'liuqi_wenji')
    check('问计：出牌阶段开始时弹出确认询问',
        !!ask && ask.type === ResponseType.SKILL_ACTIVATE_CONFIRM && ask.targetGeneralIndex === 3)
    maybeLiuqiWenjiStart(s, lq)
    const asks = s.pendingResponseQueue.filter((p: any) => (p.context as any)?.skillId === 'liuqi_wenji')
    check('问计：同一出牌阶段只询问一次', asks.length === 1, asks.length)
    handleRespond(s, lq.playerId, { action: 'decline' } as any)
    check('问计：放弃后不记录类别也不摸牌',
        !(lq.liuqiWenjiCategories ?? []).length && s.pendingResponseQueue.length === 0 && lq.hand.length === 0,
        { categories: lq.liuqiWenjiCategories, hand: lq.hand.length, queue: s.pendingResponseQueue.length })
}

// ── ③：问计：确认 → 选有牌的其他角色 → 交出方自选一张牌 ───
{
    const { s, lq, target } = setup(9702)
    lq.hand = [] as never
    target.hand = [basic('t-dodge')] as never
    maybeLiuqiWenjiStart(s, lq)
    handleRespond(s, lq.playerId, { action: 'confirm' } as any)
    const choose = findPending(s, 'liuqi_wenji_target')
    const cands = ((choose?.context as any)?.candidateIndices ?? []) as number[]
    check('问计：确认后选择有牌的其他角色',
        !!choose && choose.type === ResponseType.SKILL_CHOOSE_TARGET && cands.includes(4) && !cands.includes(3),
        { queue: s.pendingResponseQueue.map((p: any) => p.type), cands })
    handleRespond(s, lq.playerId, { targetIndex: 4 } as any)
    const pick = findPending(s, 'liuqi_wenji_give')
    check('问计：交出方收到自选一张牌的询问',
        !!pick && pick.type === ResponseType.SKILL_PICK_CARD && pick.targetGeneralIndex === 4
            && (((pick.context as any)?.candidateCardIds ?? []) as string[]).includes('t-dodge'),
        { queue: s.pendingResponseQueue.map((p: any) => p.type), ctx: pick?.context })
    handleRespond(s, target.playerId, { cardId: 't-dodge' } as any)
    const cat = String(CardCategory.BASIC)
    check('问计：交出后刘琦获得该牌并记录其类别',
        lq.hand.some((c: any) => c.id === 't-dodge')
            && !target.hand.some((c: any) => c.id === 't-dodge')
            && lq.liuqiWenjiTurn === s.turnSerial
            && (lq.liuqiWenjiCategories ?? []).includes(cat),
        { lqHand: lq.hand.map((c: any) => c.id), cats: lq.liuqiWenjiCategories, turn: lq.liuqiWenjiTurn })
}

// ── ④：问计：无牌角色不可选；装备牌也可交出 ─────────────────
{
    const { s, lq, target } = setup(9703)
    s.generals[5].hand = [] as never
    target.hand = [] as never
    target.equip.weapon = card('t-weapon', EquipmentCardName.CROSSBOW, CardSuit.DIAMOND, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 }) as never
    maybeLiuqiWenjiStart(s, lq)
    handleRespond(s, lq.playerId, { action: 'confirm' } as any)
    const choose = findPending(s, 'liuqi_wenji_target')
    const cands = ((choose?.context as any)?.candidateIndices ?? []) as number[]
    check('问计：只把有牌的其他角色列为候选',
        cands.includes(4) && !cands.includes(5), cands)
    handleRespond(s, lq.playerId, { targetIndex: 4 } as any)
    handleRespond(s, target.playerId, { cardId: 't-weapon' } as any)
    check('问计：交出装备区牌后刘琦获得之',
        lq.hand.some((c: any) => c.id === 't-weapon') && !target.equip.weapon,
        { lqHand: lq.hand.map((c: any) => c.id), weapon: target.equip.weapon })
}

// ── ⑤：问计：同类别基本牌不可被响应，类别不同/跨回合不生效 ──
{
    const { s, lq, target } = setup(9704)
    lq.liuqiWenjiTurn = s.turnSerial
    lq.liuqiWenjiCategories = [String(CardCategory.BASIC)]
    lq.hand = [basic('lq-slash', BasicCardName.ATTACK, CardSuit.SPADE)] as never
    target.hand = [basic('t-dodge')] as never
    const hpBeforeSlash = target.hp
    handleUseCard(s, lq.playerId, { cardId: 'lq-slash', targetIndices: [4] } as any)
    const dodge = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.DODGE)
    check('问计：本回合获得基本牌后使用的【杀】不能被【闪】响应',
        !!dodge && (dodge.context as any).unavoidable === true
            && (s.log ?? []).some((l: any) => String(l?.text ?? l).includes('【问计】')),
        { queue: s.pendingResponseQueue.map((p: any) => p.type), ctx: dodge?.context })
    const blocked = handleRespond(s, target.playerId, { cardId: 't-dodge' } as any)
    check('问计：目标尝试出【闪】被拒',
        !!blocked && /不能被/.test(String((blocked as any).error ?? '')), blocked)
    processAutoExecutePending(s)
    check('问计：不可响应的【杀】跳过出闪后照常结算伤害（不能被自动处理误吞）',
        target.hp === hpBeforeSlash - 1
            && !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE),
        `hp ${hpBeforeSlash}->${target.hp} queue=${s.pendingResponseQueue.map((p: any) => p.type)}`)

    const s2 = setup(9705)
    const lq2 = s2.s.generals[3]
    lq2.liuqiWenjiTurn = s2.s.turnSerial
    lq2.liuqiWenjiCategories = [String(CardCategory.TRICK)]
    lq2.hand = [basic('s2-slash', BasicCardName.ATTACK, CardSuit.SPADE)] as never
    s2.target.hand = [basic('s2-dodge')] as never
    handleUseCard(s2.s, lq2.playerId, { cardId: 's2-slash', targetIndices: [4] } as any)
    const dodge2 = s2.s.pendingResponseQueue.find((p: any) => p.type === ResponseType.DODGE)
    check('问计：类别不同则不赋予不可响应', !!dodge2 && (dodge2.context as any).unavoidable !== true)

    const s3 = setup(9706)
    const lq3 = s3.s.generals[3]
    lq3.liuqiWenjiTurn = (s3.s.turnSerial ?? 0) - 1
    lq3.liuqiWenjiCategories = [String(CardCategory.BASIC)]
    lq3.hand = [basic('s3-slash', BasicCardName.ATTACK, CardSuit.SPADE)] as never
    s3.target.hand = [basic('s3-dodge')] as never
    handleUseCard(s3.s, lq3.playerId, { cardId: 's3-slash', targetIndices: [4] } as any)
    const dodge3 = s3.s.pendingResponseQueue.find((p: any) => p.type === ResponseType.DODGE)
    check('问计：跨回合后不再赋予不可响应', !!dodge3 && (dodge3.context as any).unavoidable !== true)
}

// ── ⑥：问计：同类别锦囊不可被无懈/决斗响应 ─────────────────
{
    const { s, lq, target } = setup(9707)
    lq.liuqiWenjiTurn = s.turnSerial
    lq.liuqiWenjiCategories = [String(CardCategory.TRICK)]
    lq.hand = [trick('lq-draw', TrickCardName.DRAW_TWO, CardSuit.HEART)] as never
    target.hand = [trick('t-negate', TrickCardName.NEGATE, CardSuit.SPADE, 11)] as never
    s.deck = [basic('deck-1'), basic('deck-2')] as never
    const res = handleUseCard(s, lq.playerId, { cardId: 'lq-draw' } as any)
    check('问计：同类别锦囊不能开无懈窗口且当场生效',
        !(res && 'error' in (res as any)) && !s.negateWindow && lq.hand.length === 2
            && (s.discard.find((c: any) => c.id === 'lq-draw') as any)?.unavoidable === true,
        { res, negateWindow: !!s.negateWindow, hand: lq.hand.map((c: any) => c.id) })
}

{
    const { s, lq } = setup(9708)
    const foe = s.generals[0]
    lq.liuqiWenjiTurn = s.turnSerial
    lq.liuqiWenjiCategories = [String(CardCategory.TRICK)]
    lq.hand = [trick('lq-duel', TrickCardName.DUEL, CardSuit.SPADE, 1)] as never
    foe.hand = [basic('foe-slash', BasicCardName.ATTACK, CardSuit.SPADE)] as never
    const hpBefore = foe.hp
    handleUseCard(s, lq.playerId, { cardId: 'lq-duel', targetIndices: [0] } as any)
    check('问计：同类别【决斗】不能被【杀】响应，目标直接受伤',
        foe.hp === hpBefore - 1 && !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.ATTACK_DUEL),
        { hp: foe.hp, queue: s.pendingResponseQueue.map((p: any) => p.type) })
}

{
    const { s, lq } = setup(9709, ['machao', 'zhangfei', 'sunshangxiang'])
    lq.liuqiWenjiTurn = s.turnSerial
    lq.liuqiWenjiCategories = [String(CardCategory.TRICK)]
    lq.hand = [trick('lq-barb', TrickCardName.BARBARIANS, CardSuit.SPADE)] as never
    const others = [0, 1, 2, 4, 5].map(i => s.generals[i])
    for (const g of others) g.hand = [basic(`slash-${g.generalId}`, BasicCardName.ATTACK, CardSuit.SPADE)] as never
    const before = others.map(g => g.hp)
    handleUseCard(s, lq.playerId, { cardId: 'lq-barb' } as any)
    for (let guard = 0; guard < 20 && s.pendingResponseQueue.length > 0; guard++) {
        checkAndOpenNegateWindow(s)
        negateWindowTimeout(s)
        processAutoExecutePending(s)
    }
    check('问计：同类别【南蛮入侵】不能被【杀】响应，其他角色直接受伤',
        others.every((g, i) => g.hp === before[i] - 1)
            && !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.AOE_ATTACK),
        { hp: others.map(g => g.hp), before, queue: s.pendingResponseQueue.map((p: any) => p.type) })
}

// ── ⑦：屯江：结束阶段未造成伤害可摸全场势力数，放弃/已伤害不摸 ──
{
    const { s, lq } = setup(9720)
    s.deck = [basic('d1'), basic('d2'), basic('d3'), basic('d4')] as never
    const before = lq.hand.length
    maybeLiuqiTunjiangEnd(s, lq)
    const ask = findPending(s, 'liuqi_tunjiang')
    check('屯江：结束阶段未造成伤害时弹出确认询问',
        !!ask && ask.type === ResponseType.SKILL_ACTIVATE_CONFIRM && ask.targetGeneralIndex === 3,
        { queue: s.pendingResponseQueue.map((p: any) => p.type), ctx: ask?.context })
    handleRespond(s, lq.playerId, { action: 'confirm' } as any)
    const drawnIds = lq.hand.slice(before).map((c: any) => c.id)
    check('屯江：确认后摸全场势力数张牌',
        drawnIds.length === kingdomCount(s) && drawnIds.length === 3,
        { drawnIds, kingdomCount: kingdomCount(s) })
}

{
    const { s, lq } = setup(9721)
    s.deck = [basic('d1'), basic('d2'), basic('d3')] as never
    const before = lq.hand.length
    maybeLiuqiTunjiangEnd(s, lq)
    handleRespond(s, lq.playerId, { action: 'decline' } as any)
    check('屯江：放弃后不摸牌',
        lq.hand.length === before && s.pendingResponseQueue.length === 0,
        { hand: lq.hand.length, queue: s.pendingResponseQueue.length })
}

{
    const { s, lq } = setup(9722)
    dealDamage(s, lq, s.generals[0], 1)
    const handBefore = lq.hand.length
    maybeLiuqiTunjiangEnd(s, lq)
    check('屯江：本回合造成过伤害则不询问',
        !findPending(s, 'liuqi_tunjiang') && lq.hand.length === handBefore,
        { damage: lq.damageDealtThisTurn, queue: s.pendingResponseQueue.map((p: any) => p.type) })
}

{
    const { s, lq } = setup(9723)
    for (const g of s.generals) (g as any).kingdomOverride = 'qun'
    s.deck = [basic('e1'), basic('e2'), basic('e3')] as never
    const before = lq.hand.length
    maybeLiuqiTunjiangEnd(s, lq)
    handleRespond(s, lq.playerId, { action: 'confirm' } as any)
    check('屯江：X按全场存活势力数动态计算',
        kingdomCount(s) === 1 && lq.hand.length === before + 1,
        { kingdomCount: kingdomCount(s), hand: lq.hand.length })
}

finishChecks('刘琦（问计 / 屯江）')