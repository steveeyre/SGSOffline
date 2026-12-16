/**
 * 「可选」维度补强第四十七批（F-554）：献图（界张松）/ 奋激（周泰）的「点不发动」。
 */
import { BasicCardName, CardSuit, Faction } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond } from '../../src/engine/game-actions'
import { beginActionPhase } from '../../src/engine/turn-action-phase'
import { triggerFenji } from '../../src/engine/game-actions/skill-core'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：献图 / 奋激 点不发动后的副作用检查]')

// ── 献图（界张松）：其他角色出牌阶段开始时放弃 → 不摸牌不交牌、无残留询问 ──
{
    const st: any = build(['zhangsong_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 2720)
    const zs = st.generals[3]
    st.pendingResponseQueue = []
    st.activeGeneralIndex = 0
    st.activePlayerFaction = Faction.COOL
    st.turnSerial = 1
    zs.hand = [card('op47-xt1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    st.generals[0].hand = [card('op47-cc1', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    st.deck = Array.from({ length: 10 }, (_, i) => card(`op47-xd${i}`, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 2))
    beginActionPhase(st, st.generals[0])
    const ask = findPending(st, 'zhangsong_xiantu')
    check('献图：其他角色出牌阶段开始时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('献图：点「不发动」→ 界张松不摸不交、目标手牌不变、无残留询问',
            zs.hand.length === 1 && zs.hand[0].id === 'op47-xt1'
            && st.generals[0].hand.length === 1
            && !(st.pendingResponseQueue as any[]).some((p: any) => String(p.context?.skillId ?? '').startsWith('zhangsong_xiantu')),
            `zs=${zs.hand.map((c: any) => c.id).join('|')} t0=${st.generals[0].hand.length} queue ${queue(st)}`)
    }
}

// ── 奋激（周泰）：角色被他人弃置/获得而失去手牌后放弃 → 不失去体力、受害者不摸牌、无残留 ──
{
    const st: any = build(['zhoutai', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 2721)
    const zt = st.generals[3]
    const victim = st.generals[0]
    const source = st.generals[1]
    st.pendingResponseQueue = []
    zt.hp = zt.maxHp
    victim.hand = [
        card('op47-v1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('op47-v2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    st.deck = Array.from({ length: 10 }, (_, i) => card(`op47-fd${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 2))
    triggerFenji(st, victim, source)
    const ask = findPending(st, 'zhoutai_fenji')
    check('奋激：角色被他人弃置/获得而失去手牌后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('奋激：点「不发动」→ 周泰不失去体力、受害者不摸牌、无残留询问',
            zt.hp === zt.maxHp && victim.hand.length === 2
            && !(st.pendingResponseQueue as any[]).some((p: any) => String(p.context?.skillId ?? '').startsWith('zhoutai_fenji')),
            `hp=${zt.hp}/${zt.maxHp} victimHand=${victim.hand.length} queue ${queue(st)}`)
    }
}

finishChecks('可选维度第四十七批：献图 / 奋激 点不发动后的副作用检查')