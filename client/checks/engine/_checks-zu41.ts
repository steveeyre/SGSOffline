/**
 * 乱斗池第四十一批（2026-12-18）：SP太史慈。
 * 覆盖定义与乱斗池成员、振锋（≥/≤ 双分支、获得手牌/弃置区域牌、结算后差值 0/1/2/≥3）
 * 与饮战（出牌阶段限一次、手牌当酒、下一张杀伤害-1、下下张杀伤害+1）。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, EquipSlot, EquipmentCardName, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { handleRespond, handleUseCard, handleUseSkill, negateWindowTimeout } from '../../src/engine/game-actions'
import { syncCardState } from '../../src/engine/game-actions/skill-core'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

function basic(id: string, name: any = BasicCardName.PEACH, suit: CardSuit = CardSuit.HEART): any {
    return card(id, name, suit, 3, CardCategory.BASIC)
}

function slash(id: string): any {
    return card(id, BasicCardName.ATTACK, CardSuit.SPADE, 7, CardCategory.BASIC)
}

function filler(id: string): any {
    return basic(id, BasicCardName.PEACH)
}

function weapon(id: string): any {
    return card(id, EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
}

function deckCards(n: number, prefix = 'deck'): Card[] {
    return Array.from({ length: n }, (_, i) =>
        basic(`${prefix}-${i}`, BasicCardName.DODGE) as Card)
}

function setup(seed: number): any {
    const s = build(['taishici_sp', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], seed)
    s.turnSerial = 1
    s.roundSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    s.deck = deckCards(40)
    return s
}

/** 放弃队列里的【闪】/无懈询问，直到遇到技能询问或队列清空 */
function declineResponses(state: any): void {
    for (let guard = 0; guard < 10 && state.negateWindow; guard++) negateWindowTimeout(state)
    for (let guard = 0; guard < 40 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE || p.type === ResponseType.NEGATE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? HUMAN_PLAYER_ID, { action: 'decline' } as any)
            continue
        }
        break
    }
}

// ── 定义与乱斗池 ──
{
    const def = getGeneralById('taishici_sp')
    check('SP太史慈：定义（4 体力 · 吴 · 男）',
        !!def && def.name === 'SP太史慈' && def.maxHp === 4 && def.gender === 'male' && def.kingdom === 'wu',
        { name: def?.name, hp: def?.maxHp, gender: def?.gender, kingdom: def?.kingdom })
    check('SP太史慈：技能为振锋/饮战及顺序',
        def?.skills.map(s => `${s.id}:${s.name}`).join(',') === 'taishici_sp_zhenfeng:振锋,taishici_sp_yinzhan:饮战',
        def?.skills.map(s => `${s.id}:${s.name}`))
    check('SP太史慈：已在乱斗池', BRAWL_POOL_IDS.includes('taishici_sp'))
}

// ── 振锋：手牌数相等 → 既询问获得/弃置，又伤害+1；获得后差 2 摸两张 ──
{
    const s = setup(411)
    const tc = s.generals[3]
    const target = s.generals[2]
    tc.hand = [slash('zf-slash'), filler('zf-fill')] as never
    target.hand = [filler('zf-t1')] as never
    syncCardState(s)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zf-slash', targetIndices: [2] } as any)
    const ask = findPending(s, 'taishici_sp_zhenfeng')
    const options = ((ask?.context as any)?.options ?? []).map((o: any) => o.action)
    check('振锋：目标手牌数≥你时询问获得手牌或弃置区域牌',
        !!ask && options.includes('gain') && options.includes('discard'),
        { pending: s.pendingResponseQueue.map(p => p.type), options })
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'gain' } as any)
    const pick = findPending(s, 'taishici_sp_zhenfeng_gain')
    check('振锋：选择获得后进入选牌', !!pick, s.pendingResponseQueue.map(p => p.type))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zf-t1'] } as any)
    declineResponses(s)
    check('振锋：相等时伤害+1，获得后差2摸两张',
        target.hp === 2 && tc.hand.length === 4 && target.hand.length === 0
            && s.attackUsedThisTurn === 1,
        { targetHp: target.hp, tcHand: tc.hand.length, targetHand: target.hand.length, atkUsed: s.attackUsedThisTurn })
}

// ── 振锋：弃置目标装备区的牌；差 2 摸两张且无加伤 ──
{
    const s = setup(412)
    const tc = s.generals[3]
    const target = s.generals[2]
    tc.hand = [slash('zf-slash2'), filler('zf-fill2')] as never
    target.hand = [filler('zf-t2a'), filler('zf-t2b'), filler('zf-t2c')] as never
    target.equip.weapon = weapon('zf-weapon') as never
    syncCardState(s)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zf-slash2', targetIndices: [2] } as any)
    const ask = findPending(s, 'taishici_sp_zhenfeng')
    check('振锋：目标手牌数多于你时仍可弃置其区域内牌', !!ask, s.pendingResponseQueue.map(p => p.type))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'discard' } as any)
    const pick = findPending(s, 'taishici_sp_zhenfeng_discard')
    check('振锋：弃置区域牌枚举装备区牌', !!pick,
        { pending: s.pendingResponseQueue.map(p => p.type), candidates: (pick?.context as any)?.candidateCardIds })
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zf-weapon'] } as any)
    declineResponses(s)
    check('振锋：弃置装备后差2摸两张、伤害不加成',
        target.equip.weapon === undefined && s.discard.some((c: any) => c.id === 'zf-weapon')
            && target.hp === 3 && tc.hand.length === 3 && s.attackUsedThisTurn === 1,
        { equip: target.equip.weapon, targetHp: target.hp, tcHand: tc.hand.length, atkUsed: s.attackUsedThisTurn })
}

// ── 振锋：结算后差 1 → 失去1点体力、摸1张牌、此杀不计入次数 ──
{
    const s = setup(413)
    const tc = s.generals[3]
    const target = s.generals[2]
    tc.hp = 4
    tc.hand = [slash('zf-slash3'), filler('zf-fill3')] as never
    target.hand = [filler('zf-t3a'), filler('zf-t3b')] as never
    syncCardState(s)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zf-slash3', targetIndices: [2] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'gain' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zf-t3a'] } as any)
    declineResponses(s)
    check('振锋：差1失去1点体力并摸1张牌，此杀不计入次数',
        tc.hp === 3 && tc.hand.length === 3 && target.hand.length === 1
            && s.attackUsedThisTurn === 0 && target.hp === 3,
        { tcHp: tc.hp, tcHand: tc.hand.length, targetHp: target.hp, targetHand: target.hand.length, atkUsed: s.attackUsedThisTurn })
}

// ── 振锋：结算后差 0 → 对一名其他角色造成 1 点伤害 ──
{
    const s = setup(414)
    const tc = s.generals[3]
    const target = s.generals[2]
    const other = s.generals[1]
    tc.hand = [slash('zf-slash4'), filler('zf-fill4')] as never
    target.hand = [filler('zf-t4')] as never
    syncCardState(s)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zf-slash4', targetIndices: [2] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    declineResponses(s)
    const ask = findPending(s, 'taishici_sp_zhenfeng_damage_target')
    check('振锋：差0询问对一名其他角色造成1点伤害', !!ask,
        { targetHp: target.hp, pending: s.pendingResponseQueue.map(p => `${p.type}:${(p.context as any)?.skillId}`) })
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [1] } as any)
    check('振锋：差0对所选其他角色造成1点伤害',
        other.hp === 3 && target.hp === 2,
        { otherHp: other.hp, targetHp: target.hp })
}

// ── 振锋：结算后差 ≥3 → 回复1点体力 ──
{
    const s = setup(415)
    const tc = s.generals[3]
    const target = s.generals[2]
    tc.hp = 3
    tc.hand = [slash('zf-slash5'), filler('zf-fill5')] as never
    target.hand = [filler('zf-t5a'), filler('zf-t5b'), filler('zf-t5c'), filler('zf-t5d')] as never
    syncCardState(s)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zf-slash5', targetIndices: [2] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    declineResponses(s)
    check('振锋：差3及以上回复1点体力',
        tc.hp === 4 && target.hp === 3 && s.attackUsedThisTurn === 1,
        { tcHp: tc.hp, targetHp: target.hp, atkUsed: s.attackUsedThisTurn })
}

// ── 振锋：目标手牌数少于你时不询问，但此杀伤害+1 ──
{
    const s = setup(416)
    const tc = s.generals[3]
    const target = s.generals[2]
    tc.hand = [slash('zf-slash6'), filler('zf-fill6a'), filler('zf-fill6b')] as never
    target.hand = [filler('zf-t6')] as never
    syncCardState(s)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zf-slash6', targetIndices: [2] } as any)
    check('振锋：目标手牌数小于你时不询问拿/弃', !findPending(s, 'taishici_sp_zhenfeng'),
        s.pendingResponseQueue.map(p => `${p.type}:${(p.context as any)?.skillId}`))
    declineResponses(s)
    check('振锋：目标手牌数小于你时此杀伤害+1',
        target.hp === 2,
        { targetHp: target.hp, log: (s.log ?? []).slice(-6).map((l: any) => String(l?.text ?? l)) })
}

// ── 饮战：出牌阶段限一次、手牌当酒、下一张杀-1、下下张杀+1 ──
{
    const s = setup(417)
    const tc = s.generals[3]
    const target = s.generals[2]
    tc.hand = [slash('yz-slash1'), slash('yz-slash2'), filler('yz-wine')] as never
    target.hand = [filler('yz-t1'), filler('yz-t2')] as never
    syncCardState(s)
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'taishici_sp_yinzhan', cardIds: ['yz-wine'] } as any)
    check('饮战：出牌阶段可将一张手牌当酒使用并记录阶段',
        !(res && 'error' in (res as any))
            && tc.taishiciSpYinzhanPhase !== undefined && tc.taishiciSpYinzhanSlashes === 0
            && !tc.hand.some((c: any) => c.id === 'yz-wine'),
        { res, phase: tc.taishiciSpYinzhanPhase, slashes: tc.taishiciSpYinzhanSlashes })
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'taishici_sp_yinzhan', cardIds: ['yz-slash1'] } as any)
    check('饮战：同一出牌阶段限一次',
        !!(again && 'error' in (again as any) && String((again as any).error).includes('已发动')),
        again)
    // 第一张杀：酒+1 与饮战-1 叠加，净伤害 1
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'yz-slash1', targetIndices: [2] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    declineResponses(s)
    check('饮战：下一张杀伤害-1（与酒叠加后净1点）',
        target.hp === 3 && (s.discard.find((c: any) => c.id === 'yz-slash1') as any)?.taishiciSpYinzhanDelta === -1,
        { targetHp: target.hp, delta: (s.discard.find((c: any) => c.id === 'yz-slash1') as any)?.taishiciSpYinzhanDelta })
    // 第二张杀：饮战+1，伤害 2
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'yz-slash2', targetIndices: [2] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    declineResponses(s)
    check('饮战：下下张杀伤害+1（造成2点伤害）',
        target.hp === 1 && tc.taishiciSpYinzhanSlashes === 2
            && (s.discard.find((c: any) => c.id === 'yz-slash2') as any)?.taishiciSpYinzhanDelta === 1,
        { targetHp: target.hp, slashes: tc.taishiciSpYinzhanSlashes, delta: (s.discard.find((c: any) => c.id === 'yz-slash2') as any)?.taishiciSpYinzhanDelta })
    // 第三张杀：不再修正
    target.hp = 4
    target.hand = [filler('yz-t3'), filler('yz-t4'), filler('yz-t5')] as never
    tc.hand.push(slash('yz-slash3') as never)
    syncCardState(s)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'yz-slash3', targetIndices: [2] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    declineResponses(s)
    check('饮战：前两张之后不再修正杀伤害',
        target.hp === 3 && (s.discard.find((c: any) => c.id === 'yz-slash3') as any)?.taishiciSpYinzhanDelta === undefined,
        { targetHp: target.hp, delta: (s.discard.find((c: any) => c.id === 'yz-slash3') as any)?.taishiciSpYinzhanDelta })
}

// ── 饮战：阶段键不一致时不修正伤害 ──
{
    const s = setup(418)
    const tc = s.generals[3]
    const target = s.generals[2]
    tc.hand = [slash('yz-stale-slash'), filler('yz-stale-fill')] as never
    tc.taishiciSpYinzhanPhase = 'stale-phase'
    tc.taishiciSpYinzhanSlashes = 0
    target.hand = [filler('yz-stale-t1'), filler('yz-stale-t2'), filler('yz-stale-t3')] as never
    syncCardState(s)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'yz-stale-slash', targetIndices: [2] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    declineResponses(s)
    check('饮战：阶段键不一致时不修正杀伤害',
        target.hp === 3 && (s.discard.find((c: any) => c.id === 'yz-stale-slash') as any)?.taishiciSpYinzhanDelta === undefined,
        { targetHp: target.hp, delta: (s.discard.find((c: any) => c.id === 'yz-stale-slash') as any)?.taishiciSpYinzhanDelta })
}

finishChecks('SP太史慈')