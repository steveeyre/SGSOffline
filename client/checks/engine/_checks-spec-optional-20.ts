/**
 * 「可选」维度补强第二十批（F-526）：从风（SP陆逊）/ 引兵（祖茂）/ 裸衣（界许褚）/ 评荐（许劭）的「点不发动」。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, Faction, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, maybePingjian } from '../../src/engine/game-actions'
import { maybeCongfeng } from '../../src/engine/game-actions/xunyu-zu-luxun-skills'
import { enterDiscardPhaseOrSkip } from '../../src/engine/turn-discard-phase'
import { finishJudgePhaseAndContinue } from '../../src/engine/turn-manager'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

console.log('[可选：从风 / 引兵 / 裸衣 / 评荐 点不发动后的副作用检查]')

// ── 从风（SP陆逊）：成为牌的目标后放弃 → 双方不摸牌、不弃牌、不切换转换态 ──
{
    const st: any = build(['luxun_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 2580)
    const lx = st.generals[3]
    st.pendingResponseQueue = []
    st.turnSerial = 19
    st.deck = [card('op20-dk1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('op20-dk2', BasicCardName.DODGE, CardSuit.HEART, 3)]
    lx.hand = [card('op20-l1', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('op20-l2', BasicCardName.DODGE, CardSuit.HEART, 5)]
    lx.luxun_sp_congfeng_yang = undefined
    const user = st.generals[0]
    user.hand = [card('op20-u1', BasicCardName.DODGE, CardSuit.HEART, 6),
        card('op20-u2', BasicCardName.DODGE, CardSuit.HEART, 7)]
    maybeCongfeng(st, user, card('op20-used', BasicCardName.ATTACK, CardSuit.SPADE, 8), [lx])
    const ask = findPending(st, 'luxun_sp_congfeng')
    check('从风：成为牌的目标后挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('从风：点「不发动」→ 双方不摸牌、不弃牌、不切换转换态、无残留询问',
            lx.hand.length === 2 && user.hand.length === 2 && lx.luxun_sp_congfeng_yang === undefined
            && !findPending(st, 'luxun_sp_congfeng'),
            `lx=${lx.hand.length} user=${user.hand.length} yang=${lx.luxun_sp_congfeng_yang} queue ${queue(st).join('|')}`)
    }
}

// ── 引兵（祖茂）：出牌阶段结束时放弃 → 不置牌到武将牌上、无残留询问 ──
{
    const st: any = build(['zumao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2581)
    st.activeGeneralIndex = 3
    st.turnPhase = TurnPhase.ACTION
    st.pendingResponseQueue = []
    const zumao = st.generals[3]
    zumao.hp = 4
    zumao.generalPile = []
    zumao.hand = [
        card('op20-yb1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('op20-yb2', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }),
        card('op20-yb3', BasicCardName.DODGE, CardSuit.CLUB, 2),
    ]
    enterDiscardPhaseOrSkip(st, zumao)
    const ask = findPending(st, 'zumao_yinbing')
    check('引兵：出牌阶段结束时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('引兵：点「不发动」→ 武将牌上不置牌、不进入选牌、无残留询问',
            (zumao.generalPile?.length ?? 0) === 0 && !findPending(st, 'zumao_yinbing'),
            `pile=${zumao.generalPile?.length ?? 0} queue ${queue(st).join('|')}`)
    }
}

// ── 裸衣（界许褚）：摸牌阶段开始放弃 → 不亮牌、不进伤害加成、无残留询问 ──
{
    const st: any = build(['xuchu_jie', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'], 2582)
    const xc = st.generals[3]
    st.pendingResponseQueue = []
    xc.hand = []
    xc.luoyiActive = undefined
    st.deck = [
        card('op20-ly1', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('op20-ly2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('op20-ly3', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('op20-ly4', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('op20-ly5', BasicCardName.PEACH, CardSuit.HEART, 7),
    ]
    st.activeGeneralIndex = 3
    st.activePlayerFaction = Faction.WARM
    st.turnPhase = TurnPhase.DRAW
    finishJudgePhaseAndContinue(st, xc, false, false)
    const ask = findPending(st, 'xuchu_jie_luoyi')
    check('裸衣：摸牌阶段开始时挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('裸衣：点「不发动」→ 不亮牌、不进伤害加成、无残留询问',
            !xc.luoyiActive && !findPending(st, 'xuchu_jie_luoyi'),
            `luoyi=${xc.luoyiActive} deck=${st.deck.length} hand=${xc.hand.length} queue ${queue(st).join('|')}`)
    }
}

// ── 评荐（许劭）：出牌阶段放弃 → 不抽技能、无残留询问 ──
{
    const st: any = build(['xushao', 'huatuo', 'caocao'], ['sunquan', 'guojia', 'zhenji'], 2583)
    st.pendingResponseQueue = []
    const g = st.generals.find((x: any) => x.generalId === 'xushao')!
    const acquiredBefore = (g.acquiredSkills ?? []).length
    maybePingjian(st, g, 'action')
    const ask = findPending(st, 'xushao_pingjian')
    check('评荐：出牌阶段开始挂出询问（前置条件成立）', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('评荐：点「不发动」→ 不获得技能、无残留询问',
            (g.acquiredSkills ?? []).length === acquiredBefore && !findPending(st, 'xushao_pingjian'),
            `acquired=${(g.acquiredSkills ?? []).length}/${acquiredBefore} queue ${queue(st).join('|')}`)
    }
}

finishChecks('可选维度第二十批：从风 / 引兵 / 裸衣 / 评荐 点不发动后的副作用检查')