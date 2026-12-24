/**
 * 「可选」维度补强第三十一批（F-538）：再起（界孟获）/ 谋溃（伏完）/ 谋溃（界伏完）的「点不发动」。
 */
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { maybeMenghuoJieZaiqi } from '../../src/engine/game-actions/weizi-skills'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { markCentralCard } from '../../src/engine/game-actions/base'

console.log('[可选：再起 / 谋溃（伏完）/ 谋溃（界伏完） 点不发动后的副作用检查]')

// ── 再起（界孟获）：弃牌阶段结束放弃 → 不摸牌、不回复体力、不追问角色 ──
{
    const st: any = build(['menghuo_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2691)
    st.pendingResponseQueue = []
    st.turnSerial = 9
    st.deck = Array.from({ length: 5 }, (_, i) => card('op31-zd' + i, BasicCardName.PEACH, CardSuit.HEART, 5))
    const red1 = card('op31-red1', BasicCardName.DODGE, CardSuit.HEART, 8)
    const red2 = card('op31-red2', BasicCardName.DODGE, CardSuit.DIAMOND, 9)
    red1.discardTurn = 9
    red2.discardTurn = 9
    st.discard = [red1, red2]
    markCentralCard(st, red1)
    markCentralCard(st, red2)
    const mh = st.generals[3]
    mh.hp = mh.maxHp - 1
    for (const g of st.generals) g.hand = []
    const hpBefore = mh.hp
    maybeMenghuoJieZaiqi(st, mh)
    const ask = findPending(st, 'menghuo_jie_zaiqi')
    check('再起：弃牌阶段结束时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('再起：点「不发动」→ 不摸牌、不回复体力、不追问角色、无残留询问',
            mh.hp === hpBefore && st.generals.every((g: any) => g.hand.length === 0)
            && !(st.pendingResponseQueue as any[]).some((p: any) => p.context?.skillId?.startsWith('menghuo_jie_zaiqi')),
            `hp=${mh.hp} queue ${(st.pendingResponseQueue as any[]).map((p: any) => p.context?.skillId ?? p.type).join('|')}`)
    }
}

// ── 谋溃（伏完）：使用【杀】指定目标后放弃 → 不摸不弃、无后续反噬 ──
{
    const st: any = build(['fuwan', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 2692)
    const fw = st.generals[3]
    const cc = st.generals[0]
    st.pendingResponseQueue = []
    st.turnSerial = 1
    st.turnPhase = TurnPhase.ACTION
    st.activeGeneralIndex = 3
    fw.equip.weapon = card('op31-mk-bow', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    fw.hand = [card('op31-mk3', BasicCardName.ATTACK, CardSuit.SPADE, 10)]
    cc.hand = [card('op31-mk-dodge', BasicCardName.DODGE, CardSuit.HEART, 5)]
    st.deck = Array.from({ length: 10 }, (_, i) => card('op31-mkd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'op31-mk3', targetIndices: [0] } as any)
    const ask = findPending(st, 'fuwan_moukui')
    check('谋溃（伏完）：使用【杀】指定目标后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const deckBefore = st.deck.length
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('谋溃（伏完）：点「不发动」→ 不摸不弃、牌堆不变、无残留询问',
            fw.hand.length === 0 && cc.hand.length === 1 && st.deck.length === deckBefore
            && !(st.pendingResponseQueue as any[]).some((p: any) => p.context?.skillId === 'fuwan_moukui'),
            `fw=${fw.hand.length} cc=${cc.hand.length} deck=${st.deck.length} queue ${(st.pendingResponseQueue as any[]).map((p: any) => p.context?.skillId ?? p.type).join('|')}`)
    }
}

// ── 谋溃（界伏完）：使用牌指定目标后放弃 → 不摸不弃、不失去体力、无后续反噬 ──
{
    const st: any = build(['fuwan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 2693)
    const fw = st.generals[3]
    const cc = st.generals[0]
    st.pendingResponseQueue = []
    st.turnSerial = 1
    st.turnPhase = TurnPhase.ACTION
    st.activeGeneralIndex = 3
    fw.equip.weapon = card('op31-mkj-bow', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 5,
        CardCategory.EQUIPMENT, { attackRange: 5 })
    fw.hand = [card('op31-mkj', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    cc.hand = [card('op31-mkj-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    st.deck = Array.from({ length: 10 }, (_, i) => card('op31-mkjd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    const hpBefore = fw.hp
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'op31-mkj', targetIndices: [0] } as any)
    const ask = findPending(st, 'fuwan_jie_moukui')
    check('谋溃（界伏完）：使用牌指定目标后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const deckBefore = st.deck.length
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('谋溃（界伏完）：点「不发动」→ 不摸不弃、不失去体力、牌堆不变、无残留询问',
            fw.hp === hpBefore && fw.hand.length === 0 && cc.hand.length === 1
            && st.deck.length === deckBefore
            && !(st.pendingResponseQueue as any[]).some((p: any) => p.context?.skillId === 'fuwan_jie_moukui'),
            `hp=${fw.hp} fw=${fw.hand.length} cc=${cc.hand.length} deck=${st.deck.length} queue ${(st.pendingResponseQueue as any[]).map((p: any) => p.context?.skillId ?? p.type).join('|')}`)
    }
}

finishChecks('可选维度第三十一批：再起 / 谋溃（伏完）/ 谋溃（界伏完） 点不发动后的副作用检查')