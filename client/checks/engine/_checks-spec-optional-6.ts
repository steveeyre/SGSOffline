/**
 * 「可选」维度补强第六批（F-510）：放逐（界）/ 落英（界）/ 樵拾 的「点不发动」。
 *
 *   - 放逐（界曹丕）：受伤后挂问；decline → 不选目标、目标不摸牌不翻面不掉血；
 *   - 落英（界曹植）：其他角色弃置的牌进入弃牌堆后挂问；decline → 牌留在弃牌堆、曹植不获得；
 *   - 樵拾（界夏侯氏）：结束阶段挂问；decline → 双方均不摸牌、本轮不失效。
 */
import { Faction } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, askLuoying } from '../../src/engine/game-actions'
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { maybeFangzhuAfterDamage } from '../../src/engine/game-actions/caomao-sp-skills'
import { maybeQiaoshiEndPhase } from '../../src/engine/game-actions/caoying-skills'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { markCentralCard } from '../../src/engine/game-actions/base'

console.log('[可选：放逐 / 落英 / 樵拾 点不发动后的副作用检查]')

// ── 放逐（界曹丕）：受伤后放弃 → 不选目标、目标状态不变 ──
{
    const st: any = build(['caomao_sp', 'caopi_jie'], ['caocao', 'zhenji', 'guojia'], 2450)
    const cp = st.generals[4]
    cp.hp = 2
    st.pendingResponseQueue = []
    st.deck = Array.from({ length: 20 }, (_, i) => card(`op6-fz-d-${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    const target = st.generals[0]
    target.hand = [card('op6-fz-h', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const hpBefore = target.hp
    maybeFangzhuAfterDamage(st, cp)
    const ask = findPending(st, 'caopi_jie_fangzhu')
    check('放逐（界）：受到伤害后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('放逐（界）：点「不发动」→ 不选目标、目标不摸牌不翻面不掉血',
            target.hand.length === 1 && target.flipped !== true && target.hp === hpBefore
            && !findPending(st, 'caopi_jie_fangzhu'),
            `hand=${target.hand.length} flipped=${target.flipped} hp=${target.hp} queue ${queue(st).join('|')}`)
    }
}

// ── 落英（界曹植）：其他角色弃牌进弃牌堆后放弃 → 牌留在弃牌堆 ──
{
    const st: any = build(['caozhi_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2451)
    st.turnSerial = 20
    st.pendingResponseQueue = []
    st.deck = Array.from({ length: 10 }, (_, i) => card(`op6-ly-d-${i}`, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 2))
    const lyCard = card('op6-ly-card', BasicCardName.ATTACK, CardSuit.CLUB, 8)
    st.discard = [lyCard]
    markCentralCard(st, lyCard)
    const cz = st.generals[3]
    const handBefore = cz.hand.length
    askLuoying(st, [lyCard], st.generals[0])
    const ask = findPending(st, 'caozhi_jie_luoying')
    check('落英（界）：其他角色弃牌后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('落英（界）：点「不发动」→ 牌留在弃牌堆、曹植不获得',
            st.discard.includes(lyCard) && !cz.hand.some((c: any) => c.id === 'op6-ly-card')
            && cz.hand.length === handBefore,
            `discard=${st.discard.map((c: any) => c.id).join(',')} hand=${cz.hand.map((c: any) => c.id).join(',')}`)
    }
}

// ── 樵拾（界夏侯氏）：结束阶段放弃 → 双方不摸牌、本轮不失效 ──
{
    const st: any = build(['xiahoushi', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 2452)
    st.turnSerial = 2452
    st.roundSerial = 3
    st.pendingResponseQueue = []
    const xs = st.generals[3]
    const turnOwner = st.generals[0]
    xs.hand = []
    turnOwner.hand = [
        card('op6-qs-o1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('op6-qs-o2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('op6-qs-o3', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    st.deck = [
        card('op6-qs-d1', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('op6-qs-d2', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    maybeQiaoshiEndPhase(st, turnOwner)
    const ask = findPending(st, 'xiahoushi_qiaoshi')
    check('樵拾：结束阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('樵拾：点「不发动」→ 双方都不摸牌、本轮不失效',
            xs.hand.length === 0 && turnOwner.hand.length === 3
            && xs.qiaoshiDisabledRound !== 3
            && st.deck.length === 2,
            `xs=${xs.hand.length} owner=${turnOwner.hand.length} disabled=${xs.qiaoshiDisabledRound} deck=${st.deck.length}`)
    }
}

finishChecks('可选维度第六批：放逐 / 落英 / 樵拾 点不发动后的副作用检查')