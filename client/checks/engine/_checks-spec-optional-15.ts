/**
 * 「可选」维度补强第十五批（F-521）：刚烈（谋夏侯惇）/ 清俭 / 狭援 / 诫厉 的「点不发动」。
 */
import { BasicCardName, CardSuit, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, maybeZongxuan, triggerJieliEnd } from '../../src/engine/game-actions'
import { dealDamage } from '../../src/engine/game-actions/damage'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：刚烈（谋夏侯惇）/ 清俭 / 狭援 / 诫厉 点不发动后的副作用检查]')

// ── 刚烈（谋夏侯惇）：受伤后放弃 → 不选人、不弃牌、不反伤 ──
{
    const st: any = build(['xiahoudun_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 2530)
    const xd = st.generals[3]
    const src = st.generals[0]
    st.turnSerial = 310
    st.turnPhase = TurnPhase.ACTION
    st.pendingResponseQueue = []
    xd.hand = [card('op15-gm1', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    src.hand = [card('op15-gm2', BasicCardName.DODGE, CardSuit.CLUB, 2)]
    src.hp = 4
    dealDamage(st, src, xd, 1)
    const ask = findPending(st, 'xiahoudun_mou_ganglie')
    check('刚烈（谋）：受伤后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('刚烈（谋）：点「不发动」→ 来源不掉血、双方手牌不变、无残留询问',
            src.hp === 4 && src.hand.some((c: any) => c.id === 'op15-gm2') && xd.hand.some((c: any) => c.id === 'op15-gm1')
            && !findPending(st, 'xiahoudun_mou_ganglie') && !findPending(st, 'xiahoudun_mou_ganglie_role'),
            `hp=${src.hp} queue ${queue(st).join('|')}`)
    }
}

// ── 清俭（谋夏侯惇）：单张牌被弃置后放弃 → 牌留在弃牌堆、不摸牌 ──
{
    const st: any = build(['xiahoudun_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 2531)
    const xd = st.generals[3]
    const victim = st.generals[0]
    st.roundSerial = 5
    st.pendingResponseQueue = []
    st.deck = Array.from({ length: 6 }, (_, i) => card(`op15-qjd${i}`, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    victim.hand = []
    const qj1 = card('op15-qj1', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    st.discard.push(qj1)
    maybeZongxuan(st, victim, [qj1])
    const ask = findPending(st, 'xiahoudun_mou_qingjian')
    check('清俭：单张牌被弃置后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const handBefore = xd.hand.length
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('清俭：点「不发动」→ 牌留在弃牌堆、被弃者不收回、夏侯惇不摸牌',
            st.discard.some((c: any) => c.id === 'op15-qj1') && victim.hand.length === 0
            && xd.hand.length === handBefore && !findPending(st, 'xiahoudun_mou_qingjian'),
            `discard=${st.discard.map((c: any) => c.id).join(',')} victim=${victim.hand.length} self=${xd.hand.length} queue ${queue(st).join('|')}`)
    }
}

// ── 狭援（谋于禁）：护甲被打穿后放弃 → 不弃牌、目标不重获护甲 ──
{
    const st: any = build(['yujin_mou', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 2532)
    st.pendingResponseQueue = []
    const owner = st.generals[3]
    const ally = st.generals[4]
    owner.hand = [
        card('op15-yj1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('op15-yj2', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('op15-yj3', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    ally.armorPoints = 2
    dealDamage(st, st.generals[0], ally, 3)
    const ask = findPending(st, 'yujin_mou_xiayuan')
    check('狭援：护甲被打穿后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const handBefore = owner.hand.length
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('狭援：点「不发动」→ 不弃牌、目标护甲仍为 0',
            owner.hand.length === handBefore && (ally.armorPoints ?? 0) === 0 && !findPending(st, 'yujin_mou_xiayuan'),
            `hand ${handBefore}→${owner.hand.length} armor=${ally.armorPoints} queue ${queue(st).join('|')}`)
    }
}

// ── 诫厉（族钟繇）：结束阶段放弃 → 不选目标、不交换牌 ──
{
    const st: any = build(['zhongyao_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 2533)
    const zy = st.generals[3]
    const ally = st.generals[4]
    st.turnSerial = 45
    st.activeGeneralIndex = 3
    st.pendingResponseQueue = []
    st.deck = Array.from({ length: 8 }, (_, i) => card(`op15-jld${i}`, BasicCardName.PEACH, CardSuit.HEART, 3))
    zy.usedCardNamesThisTurn = [String(TrickCardName.DISMANTLE)]
    ally.hand = [
        card('op15-jlMax', TrickCardName.DISMANTLE, CardSuit.CLUB, 6),
        card('op15-jlLow', BasicCardName.ATTACK, CardSuit.SPADE, 2),
    ]
    triggerJieliEnd(st, zy)
    const ask = findPending(st, 'zhongyao_zu_jieli')
    check('诫厉：结束阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        const allyBefore = ally.hand.map((c: any) => c.id).join(',')
        const topBefore = st.deck[0]?.id
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('诫厉：点「不发动」→ 不进入选目标、不把最大牌名字数的牌换入牌堆',
            ally.hand.some((c: any) => c.id === 'op15-jlMax') && !st.deck.some((c: any) => c.id === 'op15-jlMax')
            && !findPending(st, 'zhongyao_zu_jieli') && !findPending(st, 'zhongyao_zu_jieli_target'),
            `ally=${ally.hand.map((c: any) => c.id).join(',')} top=${st.deck[0]?.id} queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第十五批：刚烈（谋夏侯惇）/ 清俭 / 狭援 / 诫厉 点不发动后的副作用检查')