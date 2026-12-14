/**
 * 界关平（guanping_jie）改版断言片。
 *
 * 改动口径（CHANGELOG F-298）：
 *  - 龙吟：询问对象补上「使用【杀】的角色本人」；红色【杀】关平摸一张（界版无同色补牌那一条）。
 *  - 竭勇（新增）：手牌中最后一张红色牌可当【杀】使用或打出。
 *
 * 断言逐条对应一个根因，修复前都会红：
 *  - 龙吟排除使用者自己 → 「关平自己使用【杀】也询问」红；
 *  - 龙吟只实现「红【杀】自己摸」 → 「红色【杀】关平摸一张」红；
 *  - 竭勇未接入响应侧 → 「最后一张红色牌当【杀】打出」红；
 *  - 竭勇未做「最后一张」判定 → 「手里还有第二张红牌时不可转化」红。
 */
import { BasicCardName, CardSuit, ResponseType } from 'sgsoffline-shared'
import { buildMatch, card, check, findPending, finishChecks, queue } from '../harness'
import { handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

const build = buildMatch

// ── A. 龙吟：关平自己使用【杀】时，也进入询问（旧实现 `gp === general` 直接跳过） ──
{
    const st = build(['sunquan', 'huatuo', 'guanping_jie'], ['guojia', 'zhenji', 'xiahoudun'], 120)
    const jp = st.generals[5]
    st.activeGeneralIndex = 5
    jp.hand = [
        card('gp-slash', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('gp-cost', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
    ]
    st.deck = [
        card('gp-d1', BasicCardName.PEACH, CardSuit.CLUB, 1),
        card('gp-d2', BasicCardName.PEACH, CardSuit.CLUB, 2),
    ]
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'gp-slash', targetIndices: [0] } as any)
    check('界关平自己使用【杀】时也询问龙吟', !!findPending(st, 'guanping_jie_longyin'), queue(st))

    const ask = findPending(st, 'guanping_jie_longyin')
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        // 弃哪张由关平自己点（这里选 ♦ 的同色牌），引擎不再代选
        const pick = findPending(st, 'guanping_jie_longyin_discard')
        check('龙吟弃牌进入自选', !!pick, queue(st))
        if (pick) {
            st.pendingResponseQueue = [pick]
            handleRespond(st, HUMAN_PLAYER_ID, { cardIds: ['gp-cost'] } as any)
        }
        // 红【杀】关平摸一张；界版已不再有「弃同色牌让使用者再摸」那一条
        check('龙吟：红色【杀】令关平摸一张',
            jp.hand.some((c: any) => c.id === 'gp-d1') && !jp.hand.some((c: any) => c.id === 'gp-d2'),
            jp.hand.map((c: any) => c.id))
    }
}

// ── B. 龙吟：弃置异色牌时不给使用者补牌（否定断言，防止「同色」判定写成恒真） ──
{
    const st = build(['sunquan', 'huatuo', 'guanping_jie'], ['guojia', 'zhenji', 'xiahoudun'], 121)
    const jp = st.generals[5]
    st.activeGeneralIndex = 5
    jp.hand = [
        card('gp-slash', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('gp-cost', BasicCardName.DODGE, CardSuit.SPADE, 2),
    ]
    st.deck = [
        card('gp-d1', BasicCardName.PEACH, CardSuit.CLUB, 1),
        card('gp-d2', BasicCardName.PEACH, CardSuit.CLUB, 2),
    ]
    handleUseCard(st, HUMAN_PLAYER_ID, { cardId: 'gp-slash', targetIndices: [0] } as any)
    const ask = findPending(st, 'guanping_jie_longyin')
    check('异色弃牌时也进入龙吟询问', !!ask, queue(st))
    if (ask) {
        st.pendingResponseQueue = [ask]
        handleRespond(st, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const pick2 = findPending(st, 'guanping_jie_longyin_discard')
        if (pick2) {
            st.pendingResponseQueue = [pick2]
            handleRespond(st, HUMAN_PLAYER_ID, { cardIds: ['gp-cost'] } as any)
        }
        check('龙吟：弃置异色牌不触发使用者摸牌',
            jp.hand.some((c: any) => c.id === 'gp-d1') && !jp.hand.some((c: any) => c.id === 'gp-d2'),
            jp.hand.map((c: any) => c.id))
    }
}

// ── C. 竭勇：手牌中最后一张红色牌可当【杀】打出（决斗响应） ──
{
    const st = build(['sunquan', 'huatuo', 'guanping_jie'], ['guojia', 'zhenji', 'xiahoudun'], 122)
    const jp = st.generals[5]
    st.activeGeneralIndex = 5
    st.generals[3].hand = []
    jp.hand = [card('jy-peach', BasicCardName.PEACH, CardSuit.HEART, 3)]
    st.pendingResponseQueue = [{
        type: ResponseType.ATTACK_DUEL,
        targetGeneralIndex: 5,
        context: { initiatorGeneralIndex: 3, duelTargetIndex: 5, requiredAttacks: 1, attacksReceived: 0 },
    } as any]
    const outcome = handleRespond(st, HUMAN_PLAYER_ID, { cardId: 'jy-peach' } as any) as any
    check('竭勇：最后一张红色手牌可当【杀】打出',
        !(outcome && outcome.error) && !jp.hand.some((c: any) => c.id === 'jy-peach'), JSON.stringify(outcome))
}

// ── D. 竭勇：手里还有第二张红牌时，红【桃】不能当【杀】打出 ──
{
    const st = build(['sunquan', 'huatuo', 'guanping_jie'], ['guojia', 'zhenji', 'xiahoudun'], 123)
    const jp = st.generals[5]
    st.activeGeneralIndex = 5
    st.generals[3].hand = []
    jp.hand = [
        card('jy-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('jy-extra', BasicCardName.DODGE, CardSuit.DIAMOND, 9),
    ]
    st.pendingResponseQueue = [{
        type: ResponseType.ATTACK_DUEL,
        targetGeneralIndex: 5,
        context: { initiatorGeneralIndex: 3, duelTargetIndex: 5, requiredAttacks: 1, attacksReceived: 0 },
    } as any]
    const outcome = handleRespond(st, HUMAN_PLAYER_ID, { cardId: 'jy-peach' } as any) as any
    check('竭勇：不是最后一张红色牌时不可当【杀】打出',
        !!(outcome && outcome.error) && jp.hand.some((c: any) => c.id === 'jy-peach'), JSON.stringify(outcome))
}

// ── E. 竭勇：使用通道（extra.jieyong）把最后一张红牌当【杀】使用，计入次数 ──
{
    const st = build(['sunquan', 'huatuo', 'guanping_jie'], ['guojia', 'zhenji', 'xiahoudun'], 124)
    const jp = st.generals[5]
    st.activeGeneralIndex = 5
    jp.hand = [card('jy-use', BasicCardName.PEACH, CardSuit.HEART, 5)]
    const before = st.attackUsedThisTurn
    const outcome = handleUseCard(st, HUMAN_PLAYER_ID,
        { cardId: 'jy-use', targetIndices: [0], extra: { jieyong: true } } as any) as any
    check('竭勇：最后一张红牌可当【杀】使用',
        !(outcome && outcome.error) && st.attackUsedThisTurn === before + 1
        && !jp.hand.some((c: any) => c.id === 'jy-use'),
        `${JSON.stringify(outcome)} | attack ${before} -> ${st.attackUsedThisTurn}`)
}

finishChecks('界关平（龙吟 / 竭勇）')

