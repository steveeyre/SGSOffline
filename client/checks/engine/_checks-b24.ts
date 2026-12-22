/**
 * 第二十四批（2026-12-17）：加强版牌堆专属牌【毒】（♠5 / ♠10）断言片。
 *
 *  - 牌堆：统率 163 含 ♠5/♠10 两张毒（基本牌）；关闭加强版开关时不入堆（156，无宝物无毒）。
 *  - 出牌阶段，对你使用：获得 1 枚“毒”标记，牌进弃牌堆；不因「正面失去」再叠一次。
 *  - 正面失去：弃置等离手方式 → 获得 1 枚“毒”；直接被其他角色获得（背面失去）不触发。
 *  - 每个回合结束时：所有角色各弃置其所有“毒”并失去等量体力；濒死询问挂起不推进回合。
 *
 * 座位：`buildMatch(humanIds, aiIds)` 的 AI 在前（0..2）、人类在后（3..5），主视角放 humanIds[0] → generals[3]。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot,
} from 'sgsoffline-shared'
import { buildMatch, card, check, finishChecks } from '../harness'
import { discardCardsOf, handleUseCard, syncCardState } from '../../src/engine/game-actions'
import { createDeck } from '../../src/engine/cards'
import { resolvePoisonTurnEnd } from '../../src/engine/game-actions/poison-skills'
import { finishTurnMeta } from '../../src/engine/turn-finish'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

function setup(seed: number) {
    const st = buildMatch(['liubei', 'huatuo', 'machao'], ['xiahoudun', 'guojia', 'zhangfei'], seed)
    const me = st.generals[3]
    st.activeGeneralIndex = 3
    st.turnSerial = 10
    return { st, me }
}

// ── A. 牌堆：加强版含两张毒，关闭开关时不进牌堆 ──
{
    const full = createDeck('tongshuai161', true)
    const poisons = full.filter((c) => c.name === BasicCardName.POISON)
    const poisonTokens = poisons.map((c) => `${c.suit}:${c.value}`).sort().join(' ')
    check('毒入堆：统一 172 含 5 张毒（♥5 / ♣5 / ♠5 / ♣K / ♠K，基本牌）',
        full.length === 172 && poisons.length === 5
        && poisons.every((c) => c.category === CardCategory.BASIC)
        && poisonTokens === [
            `${CardSuit.HEART}:5`, `${CardSuit.CLUB}:5`, `${CardSuit.SPADE}:5`,
            `${CardSuit.CLUB}:13`, `${CardSuit.SPADE}:13`,
        ].sort().join(' '),
        `${full.length} 张 | ${poisonTokens}`)
    const off = createDeck('tongshuai161', false)
    check('毒入堆：关闭加强版开关时毒与宝物都不进牌堆（160）',
        off.length === 160 && !off.some((c) => c.name === BasicCardName.POISON)
        && !off.some((c) => c.equipSlot === EquipSlot.TREASURE),
        `size ${off.length}`)
    const alias = createDeck('standard108' as any, true)
    check('毒入堆：所有竞技模式共用同一牌堆（含毒）', alias.some((c) => c.name === BasicCardName.POISON))
}

// ── B. 出牌阶段，对你使用：获得一枚“毒”，且不再因「正面失去」叠一枚 ──
{
    const { st, me } = setup(2401)
    me.hand = [card('p-use', BasicCardName.POISON, CardSuit.SPADE, 5)]
    const hpBefore = me.hp
    const r = handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'p-use' } as any) as any
    syncCardState(st)
    check('毒：出牌阶段使用 → 获得 1 枚“毒”，牌进弃牌堆且不重复触发正面失去',
        !(r && r.error) && me.poisonMarks === 1
        && st.discard.some((c) => c.id === 'p-use')
        && !me.hand.some((c) => c.id === 'p-use')
        && me.hp === hpBefore,
        `${JSON.stringify(r)} | marks=${me.poisonMarks} | discard=${st.discard.map((c) => c.id).join(',')}`)
}

// ── C. 正面失去：弃置离手 → 获得 1 枚“毒” ──
{
    const { st, me } = setup(2402)
    const poison = card('p-disc', BasicCardName.POISON, CardSuit.SPADE, 10)
    me.hand = [poison, card('p-other', BasicCardName.ATTACK, CardSuit.CLUB, 3)]
    syncCardState(st) // 建立基线：毒在手里
    // 弃置流程：先从手牌区脱离，再进弃牌堆（discardCardsOf 只负责进弃牌堆 + 钩子）
    me.hand = me.hand.filter((c) => c.id !== 'p-disc')
    discardCardsOf(st, me, [poison])
    syncCardState(st)
    check('毒：弃置离手（正面失去）→ 获得 1 枚“毒”',
        me.poisonMarks === 1, `marks=${me.poisonMarks}`)
}

// ── D. 背面失去：直接被其他角色获得（顺手牵羊一类）不触发 ──
{
    const { st, me } = setup(2403)
    const thief = st.generals[0]
    const poison = card('p-steal', BasicCardName.POISON, CardSuit.SPADE, 5)
    me.hand = [poison]
    syncCardState(st)
    me.hand = me.hand.filter((c) => c.id !== 'p-steal')
    thief.hand.push(poison)
    syncCardState(st)
    check('毒：直接被其他角色获得（背面失去）不获得标记',
        (me.poisonMarks ?? 0) === 0, `marks=${me.poisonMarks}`)
}

// ── E. 每个回合结束时：所有角色各弃置其所有“毒”并失去等量体力 ──
{
    const { st, me } = setup(2404)
    const foe = st.generals[0]
    me.hp = 4
    me.poisonMarks = 2
    const foeHp = foe.hp
    foe.poisonMarks = 1
    const ret = resolvePoisonTurnEnd(st)
    check('毒：回合结束时所有角色弃置全部“毒”并失去等量体力',
        ret === false && me.poisonMarks === 0 && me.hp === 2
        && foe.poisonMarks === 0 && foe.hp === foeHp - 1,
        `ret=${ret} me=${me.hp}/marks=${me.poisonMarks} foe=${foe.hp}/marks=${foe.poisonMarks}`)
}

// ── F. 失去体力进入濒死：返回 true 挂起（等队列清空再推进回合） ──
{
    const { st, me } = setup(2405)
    me.hp = 1
    me.poisonMarks = 2
    const ret = resolvePoisonTurnEnd(st)
    check('毒：失去体力进入濒死时挂起（返回 true，队列非空）',
        ret === true && me.poisonMarks === 0 && st.pendingResponseQueue.length > 0,
        `ret=${ret} pending=${st.pendingResponseQueue.length}`)
}

// ── G. 接线：finishTurnMeta（回合结束时）真的调用了毒的结算 ──
{
    const { st, me } = setup(2406)
    me.hp = 4
    me.poisonMarks = 1
    finishTurnMeta(st)
    check('毒：finishTurnMeta 接线（回合结束结算后标记清零、失去等量体力）',
        me.poisonMarks === 0 && me.hp === 3,
        `hp=${me.hp} marks=${me.poisonMarks}`)
}

finishChecks('第二十四批·毒')