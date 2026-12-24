/**
 * 「可选」维度补强第十一批（F-517）：领戍 / 龙吟（界关平）/ 渐营 / 典财（吕范）/ 恃才 的「点不发动」。
 */
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, Faction, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, handleUseCard, negateWindowTimeout } from '../../src/engine/game-actions'
import { dealDamage } from '../../src/engine/game-actions/damage'
import { handleEndTurn } from '../../src/engine/turn-manager'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { markCentralCard } from '../../src/engine/game-actions/base'

console.log('[可选：领戍 / 龙吟 / 渐营 / 典财 / 恃才 点不发动后的副作用检查]')

// ── 领戍（谋荀彧）：首次伤害后放弃 → 不拿弃牌堆的牌 ──
{
    const st: any = build(['chunyuqiong_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2500)
    const cyq = st.generals[3]
    const foe = st.generals[0]
    st.turnSerial = 8
    st.activeGeneralIndex = 3
    st.turnPhase = TurnPhase.ACTION
    st.deck = Array.from({ length: 10 }, (_, i) => card(`op11-cyq-d${i}`, BasicCardName.PEACH, CardSuit.HEART, 3))
    st.pendingResponseQueue = []
    st.discard = [{ ...card('op11-ls2', TrickCardName.STEAL, CardSuit.CLUB, 6, CardCategory.TRICK), discardTurn: 8 } as any]
    st.discard.forEach((c: any) => markCentralCard(st, c))
    const handBefore = cyq.hand.length
    dealDamage(st, cyq, foe, 1)
    const ask = findPending(st, 'chunyuqiong_mou_lingshu')
    check('领戍：首次伤害后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('领戍：点「不发动」→ 不获得弃牌堆的牌、弃牌堆不变',
            cyq.hand.length === handBefore && st.discard.some((c: any) => c.id === 'op11-ls2')
            && !findPending(st, 'chunyuqiong_mou_lingshu'),
            `hand ${handBefore}→${cyq.hand.length} discard=${st.discard.map((c: any) => c.id).join(',')} queue ${queue(st).join('|')}`)
    }
}

// ── 龙吟（界关平）：其他角色使用【杀】时放弃 → 不弃牌、不计次 ──
{
    const st: any = build(['sunquan', 'guanping_jie', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 2501)
    st.pendingResponseQueue = []
    const lyUser = st.generals[3]
    const guanping = st.generals[4]
    lyUser.hand = [card('op11-ly-slash', BasicCardName.ATTACK, CardSuit.HEART, 7)]
    guanping.hand = [card('op11-ly-cost', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    st.deck = [card('op11-ly-draw', BasicCardName.PEACH, CardSuit.CLUB, 1)]
    st.activeGeneralIndex = 3
    st.turnPhase = TurnPhase.ACTION
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'op11-ly-slash', targetIndices: [2] } as any)
    const ask = findPending(st, 'guanping_jie_longyin')
    check('龙吟：其他角色使用【杀】时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const usedBefore = st.attackUsedThisTurn
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('龙吟：点「不发动」→ 不弃牌、不计次',
            guanping.hand.some((c: any) => c.id === 'op11-ly-cost') && st.attackUsedThisTurn === usedBefore
            && !findPending(st, 'guanping_jie_longyin') && !findPending(st, 'guanping_jie_longyin_discard'),
            `hand=${guanping.hand.map((c: any) => c.id).join(',')} used ${usedBefore}→${st.attackUsedThisTurn} queue ${queue(st).join('|')}`)
    }
}

// ── 渐营：同花色连续使用后放弃 → 不摸牌 ──
{
    const st: any = build(['jushou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2502)
    st.pendingResponseQueue = []
    const js = st.generals[3]
    js.hand = [
        card('op11-w1', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK, { trickType: 'instant' }),
        card('op11-w2', TrickCardName.DRAW_TWO, CardSuit.HEART, 9, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    st.deck = Array.from({ length: 12 }, (_, i) => card(`op11-jy-d${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    st.activeGeneralIndex = 3
    st.turnPhase = TurnPhase.ACTION
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'op11-w1', targetIndices: [] } as any)
    negateWindowTimeout(st)
    st.pendingResponseQueue = []
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'op11-w2', targetIndices: [] } as any)
    negateWindowTimeout(st)
    const ask = findPending(st, 'jushou_jianying')
    check('渐营：同花色连续使用后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const handBefore = js.hand.length
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('渐营：点「不发动」→ 不摸牌、无残留询问',
            js.hand.length === handBefore && !findPending(st, 'jushou_jianying'),
            `hand ${handBefore}→${js.hand.length} queue ${queue(st).join('|')}`)
    }
}

// ── 典财（吕范）：其他角色出牌阶段结束放弃 → 不摸牌、不追加调度 ──
{
    const st: any = build(['lvfan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2503)
    const lf = st.generals[3]
    st.turnSerial = 405
    st.activeGeneralIndex = 0
    st.activePlayerFaction = Faction.COOL
    st.turnPhase = TurnPhase.ACTION
    st.pendingResponseQueue = []
    st.deck = Array.from({ length: 4 }, (_, i) => card(`op11-dc-d${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    lf.hp = 1
    lf.hand = [card('op11-dc1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    lf.equip.weapon = card('op11-dc-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    lf.diancaiPhaseIds = ['op11-dc1', 'op11-dc2', 'op11-dc-w']
    st.generals[4].equip.armor = card('op11-dc-a', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    st.generals[0].hand = [card('op11-dc0', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    handleEndTurn(st, AI_PLAYER_ID)
    const ask = findPending(st, 'lvfan_diancai')
    check('典财：失去牌数达标时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const handBefore = lf.hand.length
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('典财：点「不发动」→ 不摸牌、不追加调度询问',
            lf.hand.length === handBefore && !findPending(st, 'lvfan_diancai') && !findPending(st, 'lvfan_diaodu'),
            `hand ${handBefore}→${lf.hand.length} queue ${queue(st).join('|')}`)
    }
}

// ── 恃才（许攸）：使用装备牌后放弃 → 装备留在装备区、不置顶 ──
{
    const st: any = build(['xuyou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2504)
    const xy = st.generals[3]
    st.activeGeneralIndex = 3
    st.turnPhase = TurnPhase.ACTION
    st.pendingResponseQueue = []
    xy.hand = [card('op11-sc-eq', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })]
    st.deck = [card('op11-sc-draw', BasicCardName.PEACH, CardSuit.HEART, 8)]
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'op11-sc-eq', targetIndices: [] } as any)
    const ask = findPending(st, 'xuyou_shicai')
    check('恃才：使用装备牌后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const deckBefore = st.deck.length
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('恃才：点「不发动」→ 装备留在装备区、不置顶、不摸牌',
            xy.equip.weapon?.id === 'op11-sc-eq' && st.deck.length === deckBefore && st.deck[0]?.id === 'op11-sc-draw'
            && !findPending(st, 'xuyou_shicai'),
            `weapon=${xy.equip.weapon?.id} deck=${st.deck.map((c: any) => c.id).join(',')} queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第十一批：领戍 / 龙吟 / 渐营 / 典财 / 恃才 点不发动后的副作用检查')