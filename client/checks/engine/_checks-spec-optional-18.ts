/**
 * 「可选」维度补强第十八批（F-524）：率俭（王元姬）/ 备战（审配）/ 诛害（界徐庶）/ 刚烈（界夏侯惇）的「点不发动」。
 */
import { BasicCardName, CardSuit, Faction, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { dealDamage, handleRespond } from '../../src/engine/game-actions'
import { maybeWangyuanjiShuaijian } from '../../src/engine/game-actions/wangyuanji-skills'
import { maybeShenpeiBeizhan } from '../../src/engine/game-actions/shenpei-skills'
import { finishTurn } from '../../src/engine/turn-finish'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：率俭 / 备战 / 诛害 / 刚烈（界夏侯惇）点不发动后的副作用检查]')

// ── 率俭（王元姬）：回合开始放弃 → 不弃牌、不进入摸牌询问 ──
{
    const st: any = build(['wangyuanji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2560)
    st.turnSerial = 2560
    st.pendingResponseQueue = []
    const wyj = st.generals[3]
    const rich = st.generals[0]
    for (const g of st.generals) g.hand = []
    rich.hand = Array.from({ length: 4 }, (_, i) =>
        card(`op18-sj-r${i}`, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    wyj.hand = [card('op18-sj-w', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    st.generals[1].hand = [card('op18-sj-x', BasicCardName.DODGE, CardSuit.DIAMOND, 7)]
    st.deck = Array.from({ length: 6 }, (_, i) =>
        card(`op18-sj-d${i}`, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 3))
    maybeWangyuanjiShuaijian(st, wyj, 'start')
    const ask = findPending(st, 'wangyuanji_shuaijian')
    check('率俭：回合开始挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('率俭：点「不发动」→ 手牌最多的角色不弃牌、不进入摸牌询问',
            rich.hand.length === 4 && wyj.hand.length === 1 && !findPending(st, 'wangyuanji_shuaijian')
            && !findPending(st, 'wangyuanji_shuaijian_draw'),
            `rich=${rich.hand.length} wyj=${wyj.hand.length} queue ${queue(st).join('|')}`)
    }
}

// ── 备战（审配）：回合结束放弃 → 不失去体力、不选目标、目标手牌不变 ──
{
    const st: any = build(['shenpei', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2561)
    st.pendingResponseQueue = []
    st.deck = Array.from({ length: 30 }, (_, i) => card(`op18-bz-d${i}`, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    st.turnSerial = 21
    st.activeGeneralIndex = 3
    const spIdx = st.generals.findIndex((g: any) => g.generalId === 'shenpei')
    const sp = st.generals[spIdx]
    const allyIdx = st.generals.findIndex((g: any, i: number) => i > spIdx && g.generalId === 'sunquan')
    const ally = st.generals[allyIdx]
    sp.hp = 3
    ally.hand = []
    for (const g of st.generals) if (g !== ally && g !== sp) g.hand = [card('op18-bzx1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    maybeShenpeiBeizhan(st, sp)
    const ask = findPending(st, 'shenpei_beizhan')
    check('备战：结束阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('备战：点「不发动」→ 不失去体力、进入目标手牌不变、不进入选目标、无残留询问',
            sp.hp === 3 && ally.hand.length === 0 && !findPending(st, 'shenpei_beizhan')
            && !findPending(st, 'shenpei_beizhan_target'),
            `hp=${sp.hp} ally=${ally.hand.length} queue ${queue(st).join('|')}`)
    }
}

// ── 诛害（界徐庶）：结束阶段放弃 → 不出【杀】/【过河拆桥】、无残留询问 ──
{
    const st: any = build(['sunquan', 'huatuo', 'xushu'], ['guojia', 'zhenji', 'xiahoudun'], 2562)
    st.pendingResponseQueue = []
    st.activeGeneralIndex = 0
    st.activePlayerFaction = Faction.COOL
    st.generals[0].damageDealtThisTurn = 1
    st.turnPhase = TurnPhase.DISCARD
    st.deck = [card('op18-zh-d', BasicCardName.PEACH, CardSuit.CLUB, 1)]
    const xushu = st.generals.find((g: any) => g.generalId === 'xushu')!
    const handBefore = xushu.hand.length
    finishTurn(st)
    const ask = findPending(st, 'xushu_zhuhai')
    check('诛害：造成过伤害的角色结束阶段挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = st.pendingResponseQueue.filter((p: any) => p === ask)
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('诛害：点「不发动」→ 界徐庶手牌不变、不进入用牌询问、无残留询问',
            xushu.hand.length === handBefore && !findPending(st, 'xushu_zhuhai'),
            `hand=${xushu.hand.length}/${handBefore} queue ${queue(st).join('|')}`)
    }
}

// ── 刚烈（界夏侯惇）：受伤后放弃 → 不判定、牌堆不变、无残留询问 ──
{
    const st: any = build(['xiahoudun_jing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2563)
    st.pendingResponseQueue = []
    const xh = st.generals[3]
    st.deck = Array.from({ length: 4 }, (_, i) => card(`op18-gl${i}`, BasicCardName.ATTACK, CardSuit.SPADE, 7))
    dealDamage(st, null, xh, 1)
    const ask = findPending(st, 'xiahoudun_jing_ganglie')
    check('刚烈（界夏侯惇）：受伤后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('刚烈（界夏侯惇）：点「不发动」→ 不判定、牌堆不变、无残留询问',
            st.deck.length === 4 && !findPending(st, 'xiahoudun_jing_ganglie'),
            `deck=${st.deck.length} queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第十八批：率俭 / 备战 / 诛害 / 刚烈（界夏侯惇）点不发动后的副作用检查')