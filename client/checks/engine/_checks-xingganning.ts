/**
 * 星甘宁 · 锦帆 / 射却。
 *
 * 覆盖：定义与池成员；锦帆①弃牌阶段开始按花色各置一张“铃”、②“铃”仍当手牌用、
 * 不计入手牌上限、③“铃”离手后从牌堆补一张同花色；射却只在他人有装备且自己有【杀】时询问，
 * 确认后消耗那张【杀】并造成伤害，无装备 / 无【杀】时不询问。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { getHandLimit } from '../../src/engine/game-state'
import {
    maybeJinfanPlace, maybeXingganningSheque, syncJinfanLing,
} from '../../src/engine/game-actions/xingganning-skills'
import { enterDiscardPhase } from '../../src/engine/turn-discard-phase'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

const dodge = (id: string, suit: CardSuit = CardSuit.CLUB, value = 2) =>
    card(id, BasicCardName.DODGE, suit, value)
const slash = (id: string, suit: CardSuit = CardSuit.SPADE, value = 9) =>
    card(id, BasicCardName.ATTACK, suit, value)
const weapon = (id: string) => card(id, 'qinggang_sword', CardSuit.SPADE, 6,
    CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })

// build(humanIds, aiIds)：generals[0..2] 是第二个参数（敌方），[3..5] 是第一个参数（己方）
const setup = () => {
    const s: any = build(['sunquan', 'huatuo', 'guojia'], ['caocao', 'zhenji', 'xingganning'])
    return { s, xg: s.generals[2], enemy: s.generals[3] }
}

// ── ①：定义与池成员 ────────────────────────────────────────
{
    const def = getGeneralById('xingganning')!
    check('星甘宁：体力上限4、势力吴', def?.maxHp === 4 && def?.kingdom === 'wu', `${def?.maxHp}/${def?.kingdom}`)
    check('星甘宁：两个技能', def?.skills.map(s => s.id).join(',') === 'xingganning_jinfan,xingganning_sheque',
        def?.skills.map(s => s.id))
    check('星甘宁在乱斗池', BRAWL_POOL_IDS.includes('xingganning'))
}

// ── ②：锦帆① 置“铃”（每种花色至多一张）───────────────
{
    const { s, xg } = setup()
    xg.hand = [
        slash('s1', CardSuit.SPADE, 9), slash('s2', CardSuit.SPADE, 5),
        dodge('h1', CardSuit.HEART), dodge('c1', CardSuit.CLUB), dodge('d1', CardSuit.DIAMOND),
    ]
    const handBefore = xg.hand.length
    maybeJinfanPlace(s, xg)
    check('锦帆①：四种花色各置一张“铃”', (xg.lingCards ?? []).length === 4, (xg.lingCards ?? []).length)
    check('锦帆①：“铃”仍留在手里（可直接当手牌用）', xg.hand.length === handBefore, xg.hand.length)
    check('锦帆①：同花色只取一张', (xg.lingCards ?? []).filter((c: any) => c.suit === CardSuit.SPADE).length === 1,
        (xg.lingCards ?? []).filter((c: any) => c.suit === CardSuit.SPADE).length)
    // 再置一次不会重复（该花色已有“铃”）
    const before = (xg.lingCards ?? []).length
    maybeJinfanPlace(s, xg)
    check('锦帆①：已有“铃”的花色不再置', (xg.lingCards ?? []).length === before, (xg.lingCards ?? []).length)
    check('锦帆①：“铃”不计入手牌上限', getHandLimit(xg) === getHandLimit({ ...xg, lingCards: [] }) + 4,
        getHandLimit(xg))
}

// ── ③：锦帆② 弃牌阶段开始时先询问，确认后选牌置“铃” ────────────────
{
    const { s, xg } = setup()
    s.activeGeneralIndex = 2
    xg.hand = [dodge('a1', CardSuit.HEART), dodge('a2', CardSuit.CLUB)]
    enterDiscardPhase(s, xg)
    check('锦帆②：弃牌阶段开始先询问是否发动',
        s.pendingResponseQueue[0]?.context?.skillId === 'xingganning_jinfan'
        && s.pendingResponseQueue[0]?.type === 'skill_activate_confirm', queue(s))
    check('锦帆②：未确认前不置“铃”', (xg.lingCards ?? []).length === 0, (xg.lingCards ?? []).length)
    check('锦帆②：弃牌阶段已进入', s.turnPhase === TurnPhase.DISCARD, s.turnPhase)
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
    check('锦帆②：确认后进入选牌', s.pendingResponseQueue[0]?.context?.skillId === 'xingganning_jinfan_pick', queue(s))
    check('锦帆②：选牌询问要求至少 1 张（若干张）',
        s.pendingResponseQueue[0]?.context?.minCount === 1
        && s.pendingResponseQueue[0]?.context?.mandatory === true,
        JSON.stringify(s.pendingResponseQueue[0]?.context ?? null))
    const jfZero = handleRespond(s, AI_PLAYER_ID, { cardIds: [] } as any)
    check('锦帆②：若干张≥1，选 0 张被拒绝',
        !!jfZero && 'error' in jfZero && (xg.lingCards ?? []).length === 0,
        JSON.stringify(jfZero))
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['a1', 'a2'] } as any)
    check('锦帆②：确认并选牌后置“铃”', (xg.lingCards ?? []).length === 2, (xg.lingCards ?? []).length)
}

// ── ④：锦帆③ “铃”离手后补同花色牌 ───────────────────
{
    const { s, xg } = setup()
    const ling = dodge('ling1', CardSuit.HEART, 4)
    xg.hand = [ling, dodge('other1', CardSuit.SPADE, 3)]
    xg.lingCards = [ling]
    s.deck = [dodge('dk_heart', CardSuit.HEART, 6), dodge('dk_spade', CardSuit.SPADE, 7)]
    // “铃”离开手牌
    xg.hand = xg.hand.filter((c: any) => c.id !== 'ling1')
    syncJinfanLing(s)
    check('锦帆③：离手的“铃”从武将牌上移除', (xg.lingCards ?? []).length === 0, (xg.lingCards ?? []).length)
    check('锦帆③：补到一张同花色的牌', xg.hand.some((c: any) => c.id === 'dk_heart'), xg.hand.map((c: any) => c.id))
    check('锦帆③：补牌取自牌堆', !s.deck.some((c: any) => c.id === 'dk_heart'), s.deck.length)
    // 还在手里的“铃”不会被误判
    const ling2 = dodge('ling2', CardSuit.CLUB, 4)
    xg.hand.push(ling2)
    xg.lingCards = [ling2]
    syncJinfanLing(s)
    check('锦帆③：仍在手里的“铃”不触发补牌', (xg.lingCards ?? []).length === 1, (xg.lingCards ?? []).length)
}

// ── ⑤：锦帆② “铃”可当手牌使用 ─────────────────────
{
    const { s, xg } = setup()
    s.activeGeneralIndex = 2
    s.turnPhase = TurnPhase.ACTION
    const lingSlash = slash('ling_slash', CardSuit.SPADE, 9)
    xg.hand = [lingSlash, dodge('x1', CardSuit.HEART)]
    xg.lingCards = [lingSlash]
    s.deck = [dodge('deck_spade', CardSuit.SPADE, 5)]
    const r = handleUseCard(s, AI_PLAYER_ID, { cardId: 'ling_slash', targetIndices: [3] } as any)
    check('锦帆②：“铃”能作为手牌使用', !r || !('error' in (r as any)), r)
    syncJinfanLing(s)
    check('锦帆②：用完“铃”后补同花色牌', xg.hand.some((c: any) => c.id === 'deck_spade'),
        xg.hand.map((c: any) => c.id))
}

// ── ⑥：射却 询问条件 ──────────────────────────────
{
    // 目标有装备 + 自己有【杀】→ 询问
    const { s, xg } = setup()
    const active = s.generals[3]
    active.equip[EquipSlot.WEAPON] = weapon('w1')
    xg.hand = [slash('sq1')]
    maybeXingganningSheque(s, active)
    check('射却：敌方有装备时询问', !!findPending(s, 'xingganning_sheque'), queue(s))

    // 目标没装备 → 不询问
    const b = setup()
    b.xg.hand = [slash('sq2')]
    maybeXingganningSheque(b.s, b.s.generals[3])
    check('射却：目标没有装备时不询问', !findPending(b.s, 'xingganning_sheque'), queue(b.s))

    // 自己没有【杀】→ 不询问
    const c = setup()
    c.s.generals[3].equip[EquipSlot.WEAPON] = weapon('w2')
    c.xg.hand = [dodge('nd1')]
    maybeXingganningSheque(c.s, c.s.generals[3])
    check('射却：自己没有【杀】时不询问', !findPending(c.s, 'xingganning_sheque'), queue(c.s))
}

// ── ⑦：射却 确认后消耗【杀】并造成伤害 ─────────────────
{
    const { s, xg } = setup()
    const victim = s.generals[3]
    victim.equip[EquipSlot.WEAPON] = weapon('w3')
    victim.hand = []
    const hpBefore = victim.hp
    xg.hand = [slash('sq3'), slash('sq4')]
    s.turnPhase = TurnPhase.ACTION
    maybeXingganningSheque(s, victim)
    // 敌方用【杀】结算：直接确认发起
    const head = s.pendingResponseQueue[0]
    handleRespond(s, s.generals[head.targetGeneralIndex].playerId, { action: 'confirm' } as any)
    check('射却：确认后消耗一张【杀】', xg.hand.filter((c: any) => c.name === BasicCardName.ATTACK).length === 1,
        xg.hand.map((c: any) => c.id))
    // 目标没有【闪】→ 结算伤害（或被询问闪）
    const dodgeAsk = s.pendingResponseQueue[0]
    if (dodgeAsk) {
        handleRespond(s, s.generals[dodgeAsk.targetGeneralIndex].playerId, { action: 'decline' } as any)
    }
    check('射却：【杀】对目标造成伤害', victim.hp < hpBefore, `${hpBefore}→${victim.hp}`)
    check('射却：同一目标本回合不再询问', (() => {
        maybeXingganningSheque(s, victim)
        return !findPending(s, 'xingganning_sheque')
    })(), queue(s))
}

finishChecks('星甘宁·锦帆/射却全部通过')
