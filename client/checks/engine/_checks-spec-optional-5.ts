/**
 * 「可选」维度补强第五批（F-509）：触发型确认询问的「点不发动」。
 *
 *   - 铁骑（界马超）：出【杀】指定目标后点「不发动」→ 不判定，牌堆不变；
 *   - 雷击（界张角）：出【闪】后点「不发动」→ 不判定、不进入选人、目标不掉血；
 *   - 补益（界吴国太）：濒死时点「不发动」→ 不展示、不弃牌、不回血；
 *   - 连营（界陆逊）：失去最后手牌后点「不发动」→ 无人摸牌；
 *   - 进趋（界王基）：选「摸牌」分支（不使用伤害牌）→ 伤害牌留在弃牌堆、摸等同张数。
 */
import {
    BasicCardName, CardCategory, CardSuit, Faction, ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { dealDamage } from '../../src/engine/game-actions/damage'
import { handleDiscard } from '../../src/engine/turn-manager'
import { maybeWangjiJieJinquEnd } from '../../src/engine/game-actions/wangji-jie-skills'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { markCentralCard } from '../../src/engine/game-actions/base'

console.log('[可选：触发型询问点不发动后的副作用检查]')

// ── 铁骑：出【杀】指定目标后放弃 → 不判定 ──
{
    const st = build(['machao_jie', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'], 2440)
    const mc = st.generals[3]
    st.pendingResponseQueue = []
    mc.hand = [card('op5-tq-h', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    st.activeGeneralIndex = 3
    st.activePlayerFaction = Faction.WARM
    st.deck = [card('op5-tq-d', BasicCardName.PEACH, CardSuit.HEART, 5)]
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'op5-tq-h', targetIndices: [2] } as any)
    const ask = findPending(st, 'machao_jie_tieqi')
    check('铁骑：出【杀】指定目标后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const deckBefore = st.deck.length
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('铁骑：点「不发动」→ 不判定、牌堆不变',
            st.deck.length === deckBefore && st.deck.some(c => c.id === 'op5-tq-d')
            && !findPending(st, 'machao_jie_tieqi_keep'),
            `deck ${deckBefore}→${st.deck.length} | queue ${queue(st).join('|')}`)
    }
}

// ── 雷击：出【闪】后放弃 → 不判定、不进入选人、对方不掉血 ──
{
    const st = build(['zhangjiao_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 2441)
    const zj = st.generals[3]
    const victim = st.generals[0]
    victim.hp = 4
    zj.hand = [card('op5-lj-d', BasicCardName.DODGE, CardSuit.HEART, 2)]
    st.deck = [card('op5-lj-j', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    st.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 3,
        context: {
            attackerGeneralIndex: 0,
            requiredDodges: 1,
            dodgesReceived: 0,
            attackCard: card('op5-lj-a', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        },
    }]
    handleRespond(st, HUMAN_PLAYER_ID, { cardId: 'op5-lj-d' } as any)
    const ask = findPending(st, 'zhangjiao_jie_leiji')
    check('雷击：出【闪】后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('雷击：点「不发动」→ 不判定、不进入选人、目标不掉血',
            victim.hp === 4 && st.deck.length === 1 && st.deck[0].id === 'op5-lj-j'
            && !findPending(st, 'zhangjiao_jie_leiji_after'),
            `hp=${victim.hp} | deck=${st.deck.map(c => c.id).join(',')} | queue ${queue(st).join('|')}`)
    }
}

// ── 补益：濒死时放弃 → 不展示、不弃牌、不回血 ──
{
    const st = build(['wuguotai_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2442)
    st.pendingResponseQueue = []
    const ally = st.generals[4]
    st.deck = Array.from({ length: 5 }, (_, i) => card(`op5-by-d-${i}`, BasicCardName.ATTACK, CardSuit.SPADE, 3))
    ally.hp = 1
    ally.hand = [card('op5-by-h', TrickCardName.DISMANTLE, CardSuit.CLUB, 4, CardCategory.TRICK)]
    dealDamage(st, st.generals[0], ally, 1)
    const ask = findPending(st, 'wuguotai_jie_buyi')
    check('补益：角色进入濒死时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('补益：点「不发动」→ 体力未回复、手牌仍在、未被弃置',
            ally.hp <= 0 && ally.hand.some(c => c.id === 'op5-by-h') && !st.discard.some(c => c.id === 'op5-by-h'),
            `hp=${ally.hp} | hand=${ally.hand.map(c => c.id).join(',')} | discard=${st.discard.map(c => c.id).join(',')}`)
    }
}

// ── 连营：失去最后手牌后放弃 → 无人摸牌 ──
{
    const st = build(['luxun_jie', 'caocao', 'zhenji'], ['sunquan', 'zhangfei', 'lvbu'], 2443)
    const lx = st.generals[3]
    st.pendingResponseQueue = []
    lx.hand = [card('op5-ly-h', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    lx.handLimitPenalty = 3
    st.activeGeneralIndex = 3
    st.activePlayerFaction = Faction.WARM
    st.turnPhase = TurnPhase.DISCARD
    st.deck = Array.from({ length: 8 }, (_, i) => card(`op5-ly-d-${i}`, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    const other = st.generals[0]
    const otherBefore = other.hand.length
    handleDiscard(st, HUMAN_PLAYER_ID, ['op5-ly-h'])
    const ask = findPending(st, 'luxun_jie_lianying')
    check('连营：失去最后手牌后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('连营：点「不发动」→ 自己与其他角色都不摸牌',
            lx.hand.length === 0 && other.hand.length === otherBefore,
            `self=${lx.hand.length} | other ${otherBefore}→${other.hand.length}`)
    }
}

// ── 进趋（界王基）：选择摸牌分支 → 伤害牌留弃牌堆、摸等同张数 ──
{
    const st: any = build(['wangji_jie'], ['caocao', 'liubei'], 2444)
    const wj = st.generals[2]
    st.turnSerial = 7
    st.pendingResponseQueue = []
    st.deck = Array.from({ length: 20 }, (_, i) => card(`op5-jq-d-${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 2))
    wj.hand = []
    const nonDamage = card('op5-jq-nd', BasicCardName.DODGE, CardSuit.HEART, 5)
    nonDamage.discardTurn = 7
    nonDamage.discardedByIndex = 0
    const damage = card('op5-jq-dm', BasicCardName.ATTACK, CardSuit.SPADE, 6)
    damage.discardTurn = 7
    damage.discardedByIndex = 1
    st.discard = [nonDamage, damage]
    markCentralCard(st, nonDamage)
    markCentralCard(st, damage)
    maybeWangjiJieJinquEnd(st, wj)
    const ask = findPending(st, 'wangji_jie_jinqu')
    check('进趋（界）：结束阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'draw' } as any)
        check('进趋（界）：选择摸牌分支 → 伤害牌留在弃牌堆、摸等同张数',
            wj.hand.length === 1 && st.discard.some((c: any) => c.id === 'op5-jq-dm')
            && !findPending(st, 'wangji_jie_jinqu_target'),
            `hand=${wj.hand.length} | discard=${st.discard.map((c: any) => c.id).join(',')} | queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第五批：触发型询问点不发动后的副作用检查')