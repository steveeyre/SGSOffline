/**
 * 田丰 · 刚谏 / 瑰杰（第二十四批，2026-12-14）。
 *
 * 覆盖：定义与池成员；其他角色的准备阶段才询问且只问一次；确认后该角色视为对田丰使用【杀】；
 * 未造成伤害 → 该角色本回合不能使用锦囊牌（用牌被拒）；造成伤害 → 标记撤销、锦囊照常可用；
 * 瑰杰：两张同色手牌 → 弃两张、摸一张、视为打出【闪】；不同色被拒。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { maybeTianfengGangjian } from '../../src/engine/game-actions/tianfeng-skills'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

const dodge = (id: string, suit: CardSuit = CardSuit.CLUB, value = 2) =>
    card(id, BasicCardName.DODGE, suit, value)
const slash = (id: string, suit: CardSuit = CardSuit.SPADE, value = 9) =>
    card(id, BasicCardName.ATTACK, suit, value)
/** 攻击范围 3 的武器：让 generals[0] 够得到 generals[3] */
const longWeapon = (id: string) => card(id, 'qinglong_daodao', CardSuit.SPADE, 6,
    CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 3 })

/** 田丰在 generals[3]（human 侧第一个）；generals[0] 是「其他角色」 */
const setup = (seed: number) => {
    const s = build(['tianfeng', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'guojia'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 4
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 0
    const tf = s.generals[3]
    const other = s.generals[0]
    return { s, tf, other }
}

// ── ①：定义与池成员 ────────────────────────────────────────
{
    const def = getGeneralById('tianfeng')!
    check('田丰：体力上限3、势力群', def?.maxHp === 3 && def?.kingdom === 'qun', `${def?.maxHp}/${def?.kingdom}`)
    check('田丰：两个技能', def?.skills.map(s => s.id).join(',') === 'tianfeng_gangjian,tianfeng_guijie',
        def?.skills.map(s => s.id))
    check('田丰在乱斗池', BRAWL_POOL_IDS.includes('tianfeng'))
}

// ── ②：刚谏在别人的准备阶段询问 ────────────────────────────
{
    const { s, tf, other } = setup(9301)
    maybeTianfengGangjian(s, other)
    check('刚谏：其他角色的准备阶段询问', !!findPending(s, 'tianfeng_gangjian'), queue(s))
    maybeTianfengGangjian(s, other)
    check('刚谏：同一个准备阶段只问一次',
        s.pendingResponseQueue.filter(p => (p.context as any)?.skillId === 'tianfeng_gangjian').length === 1,
        queue(s))
    // 田丰自己的准备阶段不问（文本是「其他角色」）
    s.pendingResponseQueue = []
    maybeTianfengGangjian(s, tf)
    check('刚谏：田丰自己的准备阶段不询问', !findPending(s, 'tianfeng_gangjian'), queue(s))
}

// ── ③：确认后该角色视为对田丰使用【杀】，未造成伤害 → 不能用锦囊 ──
{
    const { s, tf, other } = setup(9302)
    tf.hp = 3
    tf.hand = [dodge('gj-dg', CardSuit.HEART, 5)]
    other.hand = [card('gj-trick', 'duel', CardSuit.SPADE, 3, CardCategory.TRICK)]
    maybeTianfengGangjian(s, other)
    handleRespond(s, tf.playerId, { action: 'confirm' } as any)
    check('刚谏：确认后挂上「本回合不能使用锦囊」', other.gangjianNoTrickTurn === s.turnSerial,
        `${other.gangjianNoTrickTurn}/${s.turnSerial}`)
    check('刚谏：视为使用【杀】，田丰得到出【闪】的询问',
        s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE), queue(s))
    // 田丰出【闪】躲掉 → 「未造成伤害」，锦囊被拒
    handleRespond(s, tf.playerId, { cardId: 'gj-dg' } as any)
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    const denied = handleUseCard(s, other.playerId, { cardId: 'gj-trick', targetIndices: [3] } as any)
    check('刚谏：未造成伤害则该角色本回合不能用锦囊', !!denied && /刚谏/.test(String(denied.error)), denied)
}

// ── ④：造成伤害后撤掉「不能用锦囊」 ───────────────────────
{
    const { s, tf, other } = setup(9303)
    tf.hp = 3
    tf.hand = []
    other.hand = [card('gj2-trick', 'duel', CardSuit.SPADE, 4, CardCategory.TRICK)]
    maybeTianfengGangjian(s, other)
    handleRespond(s, tf.playerId, { action: 'confirm' } as any)
    handleRespond(s, tf.playerId, { action: 'decline' } as any)
    check('刚谏：打中后撤掉「不能用锦囊」标记', other.gangjianNoTrickTurn === undefined, other.gangjianNoTrickTurn)
    check('刚谏：田丰真的掉了 1 点体力', tf.hp === 2, tf.hp)
}

// ── ⑤：瑰杰 —— 两张同色手牌当【闪】，弃两张摸一张 ─────────
{
    const { s, tf, other } = setup(9304)
    s.deck = [dodge('gj-drawn', CardSuit.HEART, 7)]
    tf.hand = [dodge('gj-h1', CardSuit.HEART, 2), dodge('gj-d2', CardSuit.DIAMOND, 3), slash('gj-s1', CardSuit.CLUB)]
    other.equip[EquipSlot.WEAPON] = longWeapon('gj-sw')
    other.hand = [slash('gj-slash', CardSuit.SPADE, 9)]
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    handleUseCard(s, other.playerId, { cardId: 'gj-slash', targetIndices: [3] } as any)
    check('瑰杰：被【杀】时排上出【闪】的询问',
        s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE), queue(s))
    const r = handleRespond(s, tf.playerId, { action: 'guijie', cardIds: ['gj-h1', 'gj-d2'] } as any)
    check('瑰杰：两张同色手牌可发动', !r || !('error' in (r as any)), r)
    check('瑰杰：弃掉两张，摸回一张', tf.hand.length === 2 && !tf.hand.some(c => c.id === 'gj-h1' || c.id === 'gj-d2'),
        tf.hand.map(c => c.id))
    check('瑰杰：视为打出【闪】后不再追问出【闪】',
        !s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE), queue(s))
}

// ── ⑥：瑰杰不能用不同色的两张牌 ───────────────────────────
{
    const { s, tf, other } = setup(9305)
    s.deck = [dodge('gj2-drawn', CardSuit.HEART, 7)]
    tf.hand = [dodge('gj2-h', CardSuit.HEART, 2), slash('gj2-c', CardSuit.CLUB, 3)]
    other.equip[EquipSlot.WEAPON] = longWeapon('gj2-sw')
    other.hand = [slash('gj2-slash', CardSuit.SPADE, 9)]
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    handleUseCard(s, other.playerId, { cardId: 'gj2-slash', targetIndices: [3] } as any)
    const r = handleRespond(s, tf.playerId, { action: 'guijie', cardIds: ['gj2-h', 'gj2-c'] } as any)
    check('瑰杰：不同色被拒', !!r && !!(r as any).error, r)
    check('瑰杰：被拒时手牌不动', tf.hand.length === 2, tf.hand.length)
}

finishChecks('田丰·刚谏/瑰杰')