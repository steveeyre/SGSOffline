/**
 * 董昭 · 妙略 / 迎驾 + 衍生牌【瞒天过海】（第三十批，2026-12-15）。
 *
 * 覆盖：定义与池成员；妙略①开局发两张【瞒天过海】；【瞒天过海】不计入手牌上限；
 * 瞒天过海对单目标 / 双目标的「取一张 → 交一张」链；不能对自己、目标区域无牌时报错；
 * 妙略②受伤后二选一（摸两张 / 按牌名从牌堆取）；迎驾按「本回合同名锦囊 ≥2」询问并给出额外回合。
 */
import {
    BasicCardName, CardCategory, CardSuit, ResponseType, TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { dealDamage, handleRespond, handleUseCard, negateWindowTimeout } from '../../src/engine/game-actions'
import { getHandLimit } from '../../src/engine/game-state'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import {
    consumeFangquanDraw, initDongzhaoMiaolueState, maybeDongzhaoYingjia, noteDongzhaoYingjiaTrick,
} from '../../src/engine/game-actions/dongzhao-skills'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'

const slash = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, 7)
const mantian = (id: string) => card(id, TrickCardName.MANTIAN_GUOHAI, CardSuit.NONE, 0,
    CardCategory.TRICK, { trickType: TrickType.INSTANT })
const trick = (id: string, name: string, suit: CardSuit = CardSuit.SPADE, value = 3) =>
    card(id, name, suit, value, CardCategory.TRICK, { trickType: TrickType.INSTANT })

/** 董昭在 generals[3]；对手 0~2，队友 4/5 */
const setup = (seed: number) => {
    const s = build(['dongzhao', 'huatuo', 'zhangfei'], ['sunquan', 'machao', 'lvmeng_jie'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 21
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    return { s, dz: s.generals[3], foe: s.generals[0], foe2: s.generals[1] }
}

// ── ①：定义与池成员 ────────────────────────────────────────
{
    const def = getGeneralById('dongzhao')!
    check('董昭：体力上限4、势力魏', def?.maxHp === 4 && def?.kingdom === 'wei', `${def?.maxHp}/${def?.kingdom}`)
    check('董昭：妙略 + 迎驾', def?.skills.map(s => s.id).join(',') === 'dongzhao_miaolue,dongzhao_yingjia',
        def?.skills.map(s => s.id))
    check('迎驾是限定技', def?.skills[1].type === 'limited', def?.skills[1].type)
    check('董昭在乱斗池', BRAWL_POOL_IDS.includes('dongzhao'))
}

// ── ②：妙略① 开局发两张【瞒天过海】 ───────────────────────
{
    const { s, dz } = setup(9801)
    dz.hand = []
    initDongzhaoMiaolueState(s)
    const gained = dz.hand.filter(c => c.name === TrickCardName.MANTIAN_GUOHAI)
    check('妙略①：开局获得两张【瞒天过海】', gained.length === 2, dz.hand.map(c => c.name).join(','))
}

// ── ③：【瞒天过海】不计入手牌上限 ──────────────────────────
{
    const { s, dz } = setup(9802)
    dz.hp = 2
    dz.hand = [slash('dz-a'), slash('dz-b')]
    const base = getHandLimit(dz)
    dz.hand.push(mantian('dz-m1'))
    check('瞒天过海：不进手牌上限（等于上限+1）', getHandLimit(dz) === base + 1, `${base} → ${getHandLimit(dz)}`)
}

// ── ④：瞒天过海 · 单目标「取一张 → 交一张」 ─────────────────
{
    const { s, dz, foe } = setup(9803)
    dz.hand = [mantian('dz-m2'), slash('dz-pay')]
    foe.hand = [slash('foe-h1')]
    s.generals[1].hand = []
    s.generals[2].hand = []
    s.generals[4].hand = []
    s.generals[5].hand = []
    const r = handleUseCard(s, dz.playerId, { cardId: 'dz-m2', targetIndices: [0] } as any)
    // 锦囊先开一次无懈窗口（场上没人有无懈，按超时直接放行）
    negateWindowTimeout(s)
    const pick = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'dongzhao_mantian_pick')
    check('瞒天过海：先问「获得其一张牌」', !!pick && (pick.context as any)?.targetIndex === 0,
        `${queue(s)} / err=${JSON.stringify(r)}`)
    handleRespond(s, dz.playerId, { action: 'hand', cardId: 'foe-h1' } as any)
    check('瞒天过海：目标少一张、董昭多一张',
        !foe.hand.some(c => c.id === 'foe-h1') && dz.hand.some(c => c.id === 'foe-h1'),
        `${foe.hand.map(c => c.id)} / ${dz.hand.map(c => c.id)}`)
    const give = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'dongzhao_mantian_give')
    check('瞒天过海：接着问「交给其一张手牌」', !!give && (give.context as any)?.count === 1, queue(s))
    handleRespond(s, dz.playerId, { cardIds: ['dz-pay'] } as any)
    check('瞒天过海：交出的牌回到目标手里', foe.hand.some(c => c.id === 'dz-pay'),
        foe.hand.map(c => c.id))
    check('瞒天过海：单目标结算完不再追问',
        !s.pendingResponseQueue.some(p => String((p.context as any)?.skillId ?? '').startsWith('dongzhao_mantian')),
        queue(s))
}

// ── ⑤：瞒天过海 · 双目标逐人进行 ──────────────────────────
{
    const { s, dz, foe, foe2 } = setup(9804)
    dz.hand = [mantian('dz-m3'), slash('dz-2a'), slash('dz-2b')]
    foe.hand = [slash('foe-x1')]
    foe2.hand = [slash('foe-x2')]
    s.generals[2].hand = []
    s.generals[4].hand = []
    s.generals[5].hand = []
    handleUseCard(s, dz.playerId, { cardId: 'dz-m3', targetIndices: [0, 1] } as any)
    negateWindowTimeout(s)
    handleRespond(s, dz.playerId, { action: 'hand', cardId: 'foe-x1' } as any)
    handleRespond(s, dz.playerId, { cardIds: ['dz-2a'] } as any)
    const pick2 = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'dongzhao_mantian_pick')
    check('瞒天过海：第一个目标结算完继续问第二个目标',
        !!pick2 && (pick2.context as any)?.targetIndex === 1, queue(s))
    handleRespond(s, dz.playerId, { action: 'hand', cardId: 'foe-x2' } as any)
    handleRespond(s, dz.playerId, { cardIds: ['dz-2b'] } as any)
    check('瞒天过海：两个目标各取一张各交一张',
        foe.hand.some(c => c.id === 'dz-2a') && foe2.hand.some(c => c.id === 'dz-2b')
        && dz.hand.some(c => c.id === 'foe-x1') && dz.hand.some(c => c.id === 'foe-x2'),
        `${foe.hand.map(c => c.id)} | ${foe2.hand.map(c => c.id)} | ${dz.hand.map(c => c.id)}`)
}

// ── ⑥：瞒天过海 · 非法目标 ────────────────────────────────
{
    const { s, dz } = setup(9805)
    dz.hand = [mantian('dz-m4'), mantian('dz-m5')]
    const self = handleUseCard(s, dz.playerId, { cardId: 'dz-m4', targetIndices: [3] } as any) as any
    check('瞒天过海：不能对自己使用', !!self?.error, self)
    s.generals[0].hand = []
    s.generals[0].judgeZone = []
    Object.assign(s.generals[0].equip, { weapon: null, armor: null, plus_horse: null, minus_horse: null, treasure: null })
    const empty = handleUseCard(s, dz.playerId, { cardId: 'dz-m5', targetIndices: [0] } as any) as any
    check('瞒天过海：目标区域无牌时不能用', !!empty?.error, empty)
}

// ── ⑦：妙略② 受伤后二选一 ────────────────────────────────
{
    const { s, dz } = setup(9806)
    dz.hand = []
    s.deck = [slash('deck-1'), slash('deck-2'), slash('deck-3')]
    dealDamage(s, s.generals[0], dz, 1)
    const ask = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'dongzhao_miaolue')
    check('妙略②：受伤后询问', !!ask, queue(s))
    handleRespond(s, dz.playerId, { action: 'draw2' } as any)
    check('妙略②：摸两张牌', dz.hand.length === 2, dz.hand.length)
}
{
    const { s, dz } = setup(9807)
    dz.hand = []
    s.deck = [slash('deck-a'), trick('deck-dj', TrickCardName.DISMANTLE, CardSuit.SPADE, 3)]
    s.discard = []
    dealDamage(s, s.generals[0], dz, 1)
    handleRespond(s, dz.playerId, { action: 'dismantle' } as any)
    check('妙略②：按牌名从牌堆获得【过河拆桥】',
        dz.hand.some(c => c.id === 'deck-dj') && !s.deck.some(c => c.id === 'deck-dj'),
        `${dz.hand.map(c => c.id)} / ${s.deck.map(c => c.id)}`)
}

// ── ⑧：迎驾 —— 同名锦囊 ≥2 才询问 ─────────────────────────
{
    const { s, dz } = setup(9808)
    dz.hand = [slash('dz-h1')]
    noteDongzhaoYingjiaTrick(s, dz, trick('t1', TrickCardName.DISMANTLE))
    check('迎驾：只用了 1 张同名锦囊时不问', !maybeDongzhaoYingjia(s), queue(s))
    noteDongzhaoYingjiaTrick(s, dz, trick('t2', TrickCardName.DISMANTLE))
    check('迎驾：同名锦囊 2 张时询问', maybeDongzhaoYingjia(s), queue(s))
}

// ── ⑨：迎驾 —— 确认 → 弃一张手牌 → 选角色 → 额外回合摸两张 ─
{
    const { s, dz, foe } = setup(9809)
    dz.hand = [slash('dz-cost'), slash('dz-keep')]
    noteDongzhaoYingjiaTrick(s, dz, trick('t3', TrickCardName.DISMANTLE))
    noteDongzhaoYingjiaTrick(s, dz, trick('t4', TrickCardName.DISMANTLE))
    maybeDongzhaoYingjia(s)
    handleRespond(s, dz.playerId, { action: 'confirm' } as any)
    const pickCost = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'dongzhao_yingjia_cost')
    check('迎驾：确认后先弃置一张手牌', !!pickCost, queue(s))
    handleRespond(s, dz.playerId, { cardIds: ['dz-cost'] } as any)
    const pickTarget = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'dongzhao_yingjia_target')
    check('迎驾：弃牌后选执行额外回合的角色', !!pickTarget, queue(s))
    check('迎驾：限定技已记账', dz.yingjiaUsed === true, dz.yingjiaUsed)
    handleRespond(s, dz.playerId, { targetIndex: 0 } as any)
    const logs = s.log.map((l: any) => String(l.text ?? l.message ?? ''))
    check('迎驾：给出额外回合', logs.some(t => t.includes('【迎驾】') && t.includes('额外回合')), logs.slice(-3).join(' | '))
    // 额外回合已在回合推进里开跑，迎驾的「摸两张」被当场消费
    check('迎驾：额外回合开始时摸两张', logs.some(t => t.includes('额外回合开始时摸')) && s.fangquanDraw === undefined,
        `${logs.slice(-4).join(' | ')} / fangquanDraw=${s.fangquanDraw}`)
    // 兜底路径：若推进没有消费，这里再走一次也应是「摸两张」
    const before = foe.hand.length
    consumeFangquanDraw(s, foe)
    check('迎驾：摸牌只生效一次', foe.hand.length === before, `${before}→${foe.hand.length}`)
}

finishChecks('董昭·妙略/迎驾/瞒天过海')