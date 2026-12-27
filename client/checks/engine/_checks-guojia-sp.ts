/**
 * SP郭嘉（先谋 / 论世 / ☆遗计）与董和·抑盈、志孙权文本同步检查。
 */
import { BasicCardName, CardCategory, CardSuit, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById, getSkillDefById } from '../../src/engine/generals'
import { dealDamage, handleNegateRespond, handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { maybeGuojiaSpXianmouTurnEnd, GUOJIA_SP_YIJI } from '../../src/engine/game-actions/guojia-sp-skills'
import { syncCardState } from '../../src/engine/game-actions/skill-core'
import { canUseGuojiaSpLunshiAsNegate } from '../../src/engine/card-utils'
import { pushNegateCheck } from '../../src/engine/negate'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[SP郭嘉：先谋 / 论世 / ☆遗计；董和 / 志孙权文本]')

// ── 定义与元数据 ──
{
    const g = getGeneralById('guojia_sp')!
    check('SP郭嘉 定义存在（魏·3体力）', !!g && g.name === 'SP郭嘉' && g.maxHp === 3 && g.kingdom === 'wei', g && { name: g.name, maxHp: g.maxHp, kingdom: g.kingdom })
    check('SP郭嘉 技能为 先谋/论世，并授予 ☆遗计',
        JSON.stringify(g.skills.map(s => s.name)) === JSON.stringify(['先谋', '论世'])
        && !!g.grantedSkills?.some(s => s.id === 'guojia_sp_yiji' && s.name === '☆遗计'),
        { skills: g.skills.map(s => s.name), granted: g.grantedSkills?.map(s => s.name) })
    check('SP郭嘉 在乱斗池', BRAWL_POOL_IDS.includes('guojia_sp'))

    const yiying = getSkillDefById('donghe_yiying')
    check('董和·抑盈：改为“每使用一张牌时须弃置”',
        !!yiying && yiying.description.includes('每使用一张牌时须弃置一张手牌') && !yiying.description.includes('使用一张牌后须弃置'),
        yiying?.description)
    const chengfan = getSkillDefById('sunquan_zhi_chengfan')
    check('志孙权·承帆：点数在 6 到 5+X 之间',
        !!chengfan && chengfan.description.includes('点数在6到5+X之间')
        && chengfan.description.includes('从牌堆或弃牌堆获得X张'),
        chengfan?.description)
    const zhenxian = getSkillDefById('sunquan_zhi_zhenxian')
    check('志孙权·镇舷：本阶段重铸过的牌 / 上一张牌点数相差1',
        !!zhenxian && zhenxian.description.includes('你本阶段重铸过的牌点数相同')
        && zhenxian.description.includes('你本阶段重铸的上一张牌点数相差1')
        && zhenxian.description.includes('当你重铸一张牌时'),
        zhenxian?.description)
}

// ── 先谋·阳：失去牌统计、观看牌堆顶五张、获得少于X张则获得遗计、切换为阴 ──
{
    const s = build(['guojia_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2601)
    s.pendingResponseQueue = []
    s.turnSerial = 5
    s.turnPhase = TurnPhase.TURN_END
    s.activeGeneralIndex = 3
    const gm = s.generals[3]
    // 本回合先失去两张手牌（走真实失牌差分）
    gm.hand = [
        card('gs-lost1', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('gs-lost2', BasicCardName.PEACH, CardSuit.HEART, 5),
    ]
    syncCardState(s, 3)
    s.discard.push(...gm.hand.splice(0))
    syncCardState(s, 3)
    check('先谋：本回合失去过牌时记录失牌数 X=2',
        gm.cardLossTurn === s.turnSerial && gm.cardLossCount === 2,
        { turn: gm.cardLossTurn, count: gm.cardLossCount })
    check('先谋：未失去牌时不在回合结束询问', (() => {
        const s0 = build(['guojia_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 26010)
        s0.turnSerial = 1
        s0.turnPhase = TurnPhase.TURN_END
        s0.pendingResponseQueue = []
        s0.generals[3].cardLossTurn = 1
        s0.generals[3].cardLossCount = 0
        maybeGuojiaSpXianmouTurnEnd(s0)
        return !findPending(s0, 'guojia_sp_xianmou')
    })())

    s.deck = Array.from({ length: 8 }, (_, i) =>
        card(`gs-top-${i}`, BasicCardName.DODGE, CardSuit.SPADE, i + 2))
    maybeGuojiaSpXianmouTurnEnd(s)
    const ask = findPending(s, 'guojia_sp_xianmou')
    check('先谋阳：回合结束询问（阳，X=2）',
        !!ask && (ask.context as any).guojia_sp_xianmou_form === 'yang' && (ask.context as any).guojia_sp_xianmou_x === 2,
        ask?.context)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const pick = findPending(s, 'guojia_sp_xianmou_yang_gain')
    check('先谋阳：观看牌堆顶并进入获得选牌（count=2，显示牌堆顶五张）',
        !!pick && (pick.context as any).count === 2
        && JSON.stringify((pick.context as any).guojia_sp_xianmou_top_ids) === JSON.stringify(['gs-top-0', 'gs-top-1', 'gs-top-2', 'gs-top-3', 'gs-top-4'])
        && (pick.context as any).guojia_sp_xianmou_source_label === '牌堆顶',
        pick?.context)
    check('先谋阳：发动后切换为阴面', gm.guojiaSpXianmouYang === false, gm.guojiaSpXianmouYang)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['gs-top-0'] } as any)
    check('先谋阳：获得所选牌并置入手中',
        gm.hand.some(c => c.id === 'gs-top-0') && !s.deck.some(c => c.id === 'gs-top-0'),
        { hand: gm.hand.map(c => c.id), deckTop: s.deck.slice(0, 2).map(c => c.id) })
    check('先谋阳：获得数小于X（1<2）获得☆遗计',
        (gm.acquiredSkills ?? []).includes(GUOJIA_SP_YIJI) && s.log.some((l: any) => l.text.includes('获得技能“遗计”')),
        { acquired: gm.acquiredSkills, log: s.log.slice(-3) })
    check('先谋：先谋询问每回合只问一次',
        (() => { maybeGuojiaSpXianmouTurnEnd(s); return !findPending(s, 'guojia_sp_xianmou') })(),
        gm.guojiaSpXianmouAskedTurn)

    // ☆遗计：受到伤害后摸两张并可分配任意手牌（复用界郭嘉遗计）
    s.deck = [
        card('gs-yiji1', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('gs-yiji2', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
    ]
    gm.hp = 2
    dealDamage(s, null, gm, 1)
    const yiAsk = findPending(s, 'guojia_jie_yiji')
    check('☆遗计：受到1点伤害后询问发动遗计', !!yiAsk, yiAsk?.context)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const distribute = s.pendingResponseQueue.find(p => (p.context as any)?.guojia_yiji_anyHand)
    check('☆遗计：摸两张并进入任意手牌分配（anyHand）',
        gm.hand.some(c => c.id === 'gs-yiji1') && gm.hand.some(c => c.id === 'gs-yiji2')
        && !!distribute,
        { hand: gm.hand.map(c => c.id), queue: s.pendingResponseQueue.map(p => p.type) })
}

// ── 先谋·阳：下一次发动此状态效果时失去上次获得的☆遗计；本次获得数等于X则不再获得 ──
{
    const s = build(['guojia_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2602)
    s.pendingResponseQueue = []
    s.turnSerial = 9
    s.turnPhase = TurnPhase.TURN_END
    s.activeGeneralIndex = 3
    const gm = s.generals[3]
    gm.guojiaSpXianmouYang = true
    gm.acquiredSkills = [GUOJIA_SP_YIJI]
    gm.cardLossTurn = 9
    gm.cardLossCount = 1
    s.deck = Array.from({ length: 6 }, (_, i) =>
        card(`gs2-top-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 2))
    maybeGuojiaSpXianmouTurnEnd(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('先谋阳：再次发动先移除上次获得的☆遗计', !(gm.acquiredSkills ?? []).includes(GUOJIA_SP_YIJI), gm.acquiredSkills)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['gs2-top-0'] } as any)
    check('先谋阳：本次获得数等于X时不重新获得☆遗计',
        !(gm.acquiredSkills ?? []).includes(GUOJIA_SP_YIJI) && gm.hand.some(c => c.id === 'gs2-top-0'),
        { acquired: gm.acquiredSkills, hand: gm.hand.map(c => c.id) })
}

// ── 先谋·阴：观看目标手牌并弃置，弃置数等于X则执行闪电判定 ──
{
    const s = build(['guojia_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2603)
    s.pendingResponseQueue = []
    s.turnSerial = 7
    s.turnPhase = TurnPhase.TURN_END
    s.activeGeneralIndex = 3
    const gm = s.generals[3]
    gm.maxHp = 5; gm.hp = 5
    gm.guojiaSpXianmouYang = false
    gm.cardLossTurn = 7
    gm.cardLossCount = 2
    const enemy = s.generals[0]
    enemy.maxHp = 4; enemy.hp = 4
    enemy.hand = [
        card('gs-e1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('gs-e2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('gs-e3', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.deck = [
        card('gs-judge-hit', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        ...Array.from({ length: 6 }, (_, i) => card(`gs-jf-${i}`, BasicCardName.DODGE, CardSuit.CLUB, i + 2)),
    ]
    maybeGuojiaSpXianmouTurnEnd(s)
    const ask = findPending(s, 'guojia_sp_xianmou')
    check('先谋阴：回合结束询问（阴，X=2）',
        !!ask && (ask.context as any).guojia_sp_xianmou_form === 'yin' && (ask.context as any).guojia_sp_xianmou_x === 2,
        ask?.context)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const tgtPending = findPending(s, 'guojia_sp_xianmou_yin_target')
    check('先谋阴：进入目标选择（有手牌角色）',
        !!tgtPending && ((tgtPending.context as any).candidateIndices ?? []).includes(0),
        tgtPending?.context)
    check('先谋阴：发动后切换回阳面', (gm.guojiaSpXianmouYang as boolean) === true, gm.guojiaSpXianmouYang)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const yinPick = findPending(s, 'guojia_sp_xianmou_yin_pick')
    check('先谋阴：观看目标手牌并进入弃置选牌（count=2）',
        !!yinPick && (yinPick.context as any).count === 2
        && ((yinPick.context as any).candidateCardIds ?? []).length === 3,
        yinPick?.context)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['gs-e1', 'gs-e2'] } as any)
    check('先谋阴：弃置目标两张手牌', enemy.hand.length === 1 && enemy.hand[0].id === 'gs-e3',
        enemy.hand.map(c => c.id))
    check('先谋阴：弃置数等于X触发闪电判定并命中（♠7）', gm.hp === 2,
        { hp: gm.hp, log: s.log.slice(-4) })
    check('先谋阴：闪电判定牌进入弃牌堆', s.discard.some(c => c.id === 'gs-judge-hit'))
}
// 先谋阴：弃置少于X不触发闪电判定
{
    const s = build(['guojia_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2604)
    s.pendingResponseQueue = []
    s.turnSerial = 8
    s.turnPhase = TurnPhase.TURN_END
    s.activeGeneralIndex = 3
    const gm = s.generals[3]
    gm.hp = 3
    gm.guojiaSpXianmouYang = false
    gm.cardLossTurn = 8
    gm.cardLossCount = 2
    s.generals[0].hand = [
        card('gs-f1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('gs-f2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    const deckBefore = [card('gs-j-1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.deck = [...deckBefore, card('gs-j-2', BasicCardName.DODGE, CardSuit.CLUB, 2)]
    maybeGuojiaSpXianmouTurnEnd(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['gs-f1'] } as any)
    check('先谋阴：弃置少于X（1<2）不触发闪电判定',
        gm.hp === 3 && s.deck[0]?.id === 'gs-j-1',
        { hp: gm.hp, deckTop: s.deck[0]?.id })
}

// ── 论世：普通锦囊对其他目标生效前，黑红手牌数相等时手牌当不可响应无懈 ──
{
    const s = build(['guojia_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2605)
    s.pendingResponseQueue = []
    s.turnSerial = 11
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const gm = s.generals[3]
    gm.hand = [
        card('gs-chain', TrickCardName.IRON_CHAIN, CardSuit.SPADE, 12, CardCategory.TRICK),
        card('gs-black', BasicCardName.ATTACK, CardSuit.CLUB, 7),
        card('gs-red', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.deck = Array.from({ length: 8 }, (_, i) =>
        card(`gs-d-${i}`, BasicCardName.DODGE, CardSuit.DIAMOND, i + 2))
    const useRes = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'gs-chain', targetIndices: [0] } as any) as any
    check('论世：使用铁索连环后打开无懈窗口且论世可用',
        !useRes?.error && s.negateWindow?.lunshiEligible === true && canUseGuojiaSpLunshiAsNegate(s, gm),
        { res: useRes, win: s.negateWindow && { trick: s.negateWindow.trickCardName, user: s.negateWindow.trickUserIndex, target: s.negateWindow.trickTargetIndex, eligible: s.negateWindow.lunshiEligible }, hand: gm.hand.map(c => [c.id, c.suit]) })
    const negRes = handleNegateRespond(s, HUMAN_PLAYER_ID, {
        generalIndex: 3, skillId: 'guojia_sp_lunshi', cardId: 'gs-red',
    } as any) as any
    check('论世：红牌当不可响应无懈使用成功并立即结算窗口',
        !negRes?.error && !s.negateWindow && !gm.hand.some(c => c.id === 'gs-red')
        && s.discard.some(c => c.id === 'gs-red' && c.name === TrickCardName.NEGATE),
        { res: negRes, win: !!s.negateWindow, hand: gm.hand.map(c => c.id), discard: s.discard.map(c => [c.id, c.name]) })
    check('论世：不可响应无懈抵消目标锦囊（曹操未被横置）且日志标注不能被响应',
        s.generals[0].chained === false
        && s.log.some((l: any) => l.text.includes('论世') && l.text.includes('不能被响应') && l.text.includes('抵消'))
        && s.log.some((l: any) => l.text.includes('铁索连环') && l.text.includes('被无懈可击抵消')),
        { chained: s.generals[0].chained, log: s.log.filter((l: any) => l.text.includes('论世') || l.text.includes('铁索')).map((l: any) => l.text) })

    // 不是“对其他角色”：自己对自己使用的普通锦囊不触发论世
    const sSelf = build(['guojia_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2606)
    sSelf.pendingResponseQueue = []
    sSelf.turnSerial = 12
    const gm2 = sSelf.generals[3]
    gm2.hand = [
        card('gs-self-black', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('gs-self-red', BasicCardName.DODGE, CardSuit.HEART, 8),
    ]
    // 无中生有对自己使用：trickTargetIndex === trickUserIndex
    pushNegateCheck(sSelf, TrickCardName.DRAW_TWO, 3, 3, 'SP郭嘉', undefined, false, undefined)
    check('论世：普通锦囊对自己生效时不可用',
        sSelf.negateWindow?.lunshiEligible === false && !canUseGuojiaSpLunshiAsNegate(sSelf, gm2),
        { win: sSelf.negateWindow?.lunshiEligible, hand: gm2.hand.map(c => c.suit) })
    sSelf.negateWindow = undefined

    // 延时锦囊不可用；黑红手牌数不相等不可用
    const sDelay = build(['guojia_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2607)
    sDelay.pendingResponseQueue = []
    const gm3 = sDelay.generals[3]
    gm3.hand = [
        card('gs-d-b', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('gs-d-r', BasicCardName.DODGE, CardSuit.HEART, 8),
        card('gs-d-r2', BasicCardName.PEACH, CardSuit.DIAMOND, 3),
    ]
    pushNegateCheck(sDelay, TrickCardName.OVERINDULGENCE, 0, 3, 'SP郭嘉', undefined, false, undefined)
    check('论世：延时锦囊不触发（即便目标不是使用者）',
        sDelay.negateWindow?.lunshiEligible === false && !canUseGuojiaSpLunshiAsNegate(sDelay, gm3),
        { eligible: sDelay.negateWindow?.lunshiEligible, hand: gm3.hand.map(c => c.suit) })
    pushNegateCheck(sDelay, TrickCardName.DISMANTLE, 0, 3, 'SP郭嘉', undefined, false, undefined)
    check('论世：黑红手牌数不相等（黑1红2）不可用',
        sDelay.negateWindow?.lunshiEligible === true && !canUseGuojiaSpLunshiAsNegate(sDelay, gm3),
        { eligible: sDelay.negateWindow?.lunshiEligible, hand: gm3.hand.map(c => c.suit) })
    gm3.hand.pop()
    check('论世：黑红手牌数相等（黑1红1）可用',
        sDelay.negateWindow?.lunshiEligible === true && canUseGuojiaSpLunshiAsNegate(sDelay, gm3),
        { eligible: sDelay.negateWindow?.lunshiEligible, hand: gm3.hand.map(c => c.suit) })
    sDelay.negateWindow = undefined
}

finishChecks('SP郭嘉')