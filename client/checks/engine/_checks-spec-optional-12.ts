/**
 * 「可选」维度补强第十二批（F-518）：生息 / 守成（蒋琬-竞）/ 博图（界吕蒙）/ 断津（李典-计）/ 调度（吕范）的「点不发动」。
 */
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, Faction, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, handleUseCard, syncCardState } from '../../src/engine/game-actions'
import { handleEndTurn } from '../../src/engine/turn-manager'
import { finishTurn } from '../../src/engine/turn-finish'
import { beginActionPhase } from '../../src/engine/turn-action-phase'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { markCentralCard } from '../../src/engine/game-actions/base'

console.log('[可选：生息 / 守成 / 博图 / 断津 / 调度 点不发动后的副作用检查]')

// ── 生息（蒋琬-竞）：受伤角色回合结束放弃 → 不弃牌、不回血 ──
{
    const st: any = build(['jiangwan_jing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2510)
    st.activeGeneralIndex = 3
    st.turnPhase = TurnPhase.ACTION
    st.pendingResponseQueue = []
    const jw = st.generals[3]
    jw.hp = 2
    jw.hand = [card('op12-sx1', BasicCardName.ATTACK, CardSuit.SPADE, 4), card('op12-sx2', BasicCardName.DODGE, CardSuit.HEART, 5)]
    handleEndTurn(st, HUMAN_PLAYER_ID)
    const ask = findPending(st, 'jiangwan_jing_shengxi')
    check('生息：受伤角色回合结束时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('生息：点「不发动」→ 不弃牌、不回复体力',
            jw.hp === 2 && jw.hand.length === 2 && !findPending(st, 'jiangwan_jing_shengxi'),
            `hp=${jw.hp} hand=${jw.hand.length} queue ${queue(st).join('|')}`)
    }
}

// ── 守成（蒋琬-竞）：出牌阶段外失去最后手牌放弃 → 目标不摸牌 ──
{
    const st: any = build(['sunquan', 'huatuo', 'jiangwan_jing'], ['caocao', 'guojia', 'zhenji'], 2511)
    const victim = st.generals[0]
    st.pendingResponseQueue = []
    st.activeGeneralIndex = 3
    st.turnPhase = TurnPhase.DISCARD
    st.deck = [card('op12-sc-d1', BasicCardName.PEACH, CardSuit.CLUB, 1)]
    victim.hand = [card('op12-sc1', BasicCardName.ATTACK, CardSuit.SPADE, 6)]
    syncCardState(st, 3)
    victim.hand = []
    syncCardState(st, 3)
    const ask = findPending(st, 'jiangwan_jing_shoucheng')
    check('守成：出牌阶段外失去最后手牌后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('守成：点「不发动」→ 目标不摸牌、无残留询问',
            victim.hand.length === 0 && st.deck.length === 1 && !findPending(st, 'jiangwan_jing_shoucheng'),
            `hand=${victim.hand.length} deck=${st.deck.length} queue ${queue(st).join('|')}`)
    }
}

// ── 博图（界吕蒙）：凑齐四花色回合结束放弃 → 不获得额外回合、次数不增 ──
{
    const st: any = build(['lvmeng_jie', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 2512)
    const bt = st.generals[3]
    st.activeGeneralIndex = 3
    st.activePlayerFaction = Faction.WARM
    st.turnPhase = TurnPhase.TURN_END
    st.pendingResponseQueue = []
    bt.discardBaseline = []
    st.discard = [
        card('op12-bt1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('op12-bt2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('op12-bt3', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('op12-bt4', BasicCardName.DODGE, CardSuit.DIAMOND, 9),
    ]
    st.discard.forEach((c: any) => markCentralCard(st, c))
    finishTurn(st)
    const ask = findPending(st, 'lvmeng_jie_botu')
    check('博图：凑齐四种花色时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('博图：点「不发动」→ 不获得额外回合、本轮次数不增',
            (bt.botuUses ?? 0) === 0 && !findPending(st, 'lvmeng_jie_botu'),
            `botuUses=${bt.botuUses} active=${st.activeGeneralIndex} queue ${queue(st).join('|')}`)
    }
}

// ── 断津（李典-计）：使用基本牌后放弃 → 目标不摸牌不弃牌 ──
{
    const st: any = build(['lidian_ji', 'liubei', 'zhangfei'], [], 2513)
    const ld = st.generals[0]
    st.pendingResponseQueue = []
    st.turnPhase = TurnPhase.ACTION
    st.activeGeneralIndex = 0
    st.deck = []
    ld.hp = ld.maxHp - 1
    ld.hand = [card('op12-dj-p', BasicCardName.PEACH, CardSuit.HEART, 3)]
    st.generals[1].hand = []
    st.generals[1].cardsUsedThisTurn = 0
    st.generals[2].hand = [card('op12-dj-x', BasicCardName.PEACH, CardSuit.SPADE, 5), card('op12-dj-y', BasicCardName.DODGE, CardSuit.CLUB, 6)]
    st.generals[2].cardsUsedThisTurn = 1
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'op12-dj-p' } as any)
    const ask = findPending(st, 'lidian_ji_duanjin')
    check('断津：使用基本牌结算后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('断津：点「不发动」→ 不进入选人、目标手牌不变',
            st.generals[2].hand.length === 2 && !findPending(st, 'lidian_ji_duanjin'),
            `targetHand=${st.generals[2].hand.length} queue ${queue(st).join('|')}`)
    }
}

// ── 调度（吕范）：出牌阶段开始放弃 → 不选来源、装备不动 ──
{
    const st: any = build(['lvfan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2514)
    const lf = st.generals[3]
    st.turnSerial = 401
    st.activeGeneralIndex = 3
    st.activePlayerFaction = Faction.WARM
    st.pendingResponseQueue = []
    st.deck = Array.from({ length: 4 }, (_, i) => card(`op12-dd-d${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    lf.hand = []
    lf.equip.weapon = card('op12-dd-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    st.generals[4].equip.armor = card('op12-dd-a', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    beginActionPhase(st, lf)
    const ask = findPending(st, 'lvfan_diaodu')
    check('调度：出牌阶段开始时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('调度：点「不发动」→ 不选来源、双方装备不动、无残留询问',
            lf.equip.weapon?.id === 'op12-dd-w' && st.generals[4].equip.armor?.id === 'op12-dd-a'
            && lf.hand.length === 0 && !findPending(st, 'lvfan_diaodu'),
            `weapon=${lf.equip.weapon?.id} armor=${st.generals[4].equip.armor?.id} hand=${lf.hand.length} queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第十二批：生息 / 守成 / 博图 / 断津 / 调度 点不发动后的副作用检查')