/**
 * 卫兹 / 界孟获 / 刘巴 检查。
 *
 * 覆盖：援资的交牌、每轮限一次与「造成伤害后摸两张」的结算，
 * 烈节的弃牌重摸与按红色牌数拆源，祸首的来源接管与加伤，
 * 再起的红色弃牌计数与回复走向，流转的三种不标记场景 + 目标剔除 + 弃牌堆回收，
 * 铸币把【无中生有】从弃牌堆置顶。
 */
import {
    BasicCardName, CardCategory, CardSuit, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { BRAWL_POOL_IDS } from '../../src/engine/generals'
import { dealDamage, handleRespond, handleUseCard } from '../../src/engine/game-actions'
import {
    applyHuoshou, maybeLiubaZhubi, maybeLiubaLiuzhuanCapture, maybeLiubaLiuzhuanMark,
    maybeMenghuoJieZaiqi, maybeWeiziLieJie, maybeWeiziYuanzi, maybeWeiziYuanziDamage,
    resolveHuoshouDamage,
} from '../../src/engine/game-actions/weizi-skills'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { markCentralCard } from '../../src/engine/game-actions/base'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'
import { respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { respondChooseTarget } from '../../src/engine/ai-respond-targets'

console.log('[卫兹：援资 / 烈节]')
{
    check('卫兹在乱斗池', BRAWL_POOL_IDS.includes('weizi'))
    const s = build(['weizi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1601)
    s.pendingResponseQueue = []
    s.turnSerial = 5
    s.roundSerial = 2
    s.turnPhase = TurnPhase.TURN_START
    s.deck = [
        card('wd1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('wd2', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('wd3', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('wd4', BasicCardName.ATTACK, CardSuit.DIAMOND, 6),
    ]
    const wz = s.generals[3]
    const active = s.generals[0]
    wz.hand = [
        card('wz1', BasicCardName.ATTACK, CardSuit.CLUB, 7),
        card('wz2', BasicCardName.DODGE, CardSuit.HEART, 8),
    ]
    const activeBefore = active.hand.length
    maybeWeiziYuanzi(s, active)
    check('援资：其他角色的准备阶段排上询问', !!findPending(s, 'weizi_yuanzi'))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'activate' } as any)
    check('援资：手牌全部交给其', wz.hand.length === 0 && active.hand.length === activeBefore + 2,
        [wz.hand.length, active.hand.length])
    check('援资：记录交牌对象 / 回合 / 轮次',
        wz.weiziYuanziTarget === 0 && wz.weiziYuanziTurn === 5 && wz.weiziYuanziRound === 2,
        [wz.weiziYuanziTarget, wz.weiziYuanziTurn, wz.weiziYuanziRound])
    maybeWeiziYuanzi(s, s.generals[1])
    check('援资：同一轮不再询问', !findPending(s, 'weizi_yuanzi'))

    // 交牌对象本回合造成伤害后：手牌数不大于其 → 摸两张，且只结算一次
    maybeWeiziYuanziDamage(s, active)
    check('援资：交牌对象造成伤害后摸两张', wz.hand.length === 2, wz.hand.length)
    maybeWeiziYuanziDamage(s, active)
    check('援资：同一轮只结算一次', wz.hand.length === 2, wz.hand.length)

    // 烈节：受伤后弃三张重摸，红色牌数决定拆源张数
    const s2 = build(['weizi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1602)
    s2.pendingResponseQueue = []
    s2.turnSerial = 7
    s2.deck = [
        card('wd5', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('wd6', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('wd7', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    s2.discard = []
    const wz2 = s2.generals[3]
    const atk = s2.generals[0]
    wz2.hp = wz2.maxHp - 1
    wz2.hand = [
        card('lj1', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('lj2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        card('lj3', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    atk.hand = [
        card('atk1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('atk2', BasicCardName.ATTACK, CardSuit.CLUB, 6),
        card('atk3', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('atk4', BasicCardName.ATTACK, CardSuit.DIAMOND, 8),
    ]
    dealDamage(s2, atk, wz2, 1)
    check('烈节：受到伤害后排上询问', !!findPending(s2, 'weizi_liejie'))
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'activate' } as any)
    const ljPick = findPending(s2, 'weizi_liejie_pick')
    check('烈节：弃哪些牌由卫兹自己选（不是引擎代选）',
        !!ljPick && ((ljPick.context as any).candidateCardIds ?? []).length === 3, s2.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    handleRespond(s2, HUMAN_PLAYER_ID, { cardIds: ['lj1', 'lj2', 'lj3'] } as any)
    const ljAtkPick = findPending(s2, 'weizi_liejie_attacker')
    check('烈节：弃伤害来源哪些牌也由玩家自己选（不是引擎代选）',
        !!ljAtkPick && ((ljAtkPick.context as any).candidateCardIds ?? []).length === 4, s2.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    handleRespond(s2, HUMAN_PLAYER_ID, { cardIds: ['atk1', 'atk2', 'atk3'] } as any)
    check('烈节：弃三张摸三张（手牌数不变）', wz2.hand.length === 3, wz2.hand.length)
    check('烈节：红色牌数 = 3 → 拆伤害来源三张', atk.hand.length === 1 && atk.hand[0].id === 'atk4', atk.hand.map(c => c.id))

    // 没有手牌时不询问
    wz2.hand = []
    s2.pendingResponseQueue = []
    maybeWeiziLieJie(s2, wz2, atk)
    check('烈节：没有手牌时不询问', !findPending(s2, 'weizi_liejie'))
}

console.log('[界孟获：祸首 / 再起]')
{
    check('界孟获在乱斗池', BRAWL_POOL_IDS.includes('menghuo_jie'))
    const s = build(['menghuo_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1603)
    s.discard = []
    const mh = s.generals[3]
    const user = s.generals[0]
    const target = s.generals[1]
    mh.hand = [card('mh1', BasicCardName.ATTACK, CardSuit.CLUB, 5)]
    const r1 = applyHuoshou(s, user, target)
    check('祸首：伤害来源改为界孟获', r1.source === mh)
    const hp0 = target.hp
    resolveHuoshouDamage(s, user, target, 'na1')
    const hsPick = findPending(s, 'menghuo_jie_huoshou_pick') as any
    check('祸首：加伤与否由界孟获本人选一张牌弃置（不是引擎代选）',
        !!hsPick && (hsPick.context?.candidateCardIds ?? []).includes('mh1') && mh.hand.length === 1,
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, mh.playerId, { cardIds: ['mh1'] } as any)
    check('祸首：弃一张牌令伤害+1', target.hp === hp0 - 2 && mh.hand.length === 0, [target.hp, hp0, mh.hand.length])
    const hp1 = target.hp
    resolveHuoshouDamage(s, user, target, 'na2')
    check('祸首：没有牌可弃时不加伤但仍接管来源', !findPending(s, 'menghuo_jie_huoshou_pick') && target.hp === hp1 - 1, target.hp)

    // 再起：X = 本回合进入弃牌堆的红色牌数
    const s2 = build(['menghuo_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1604)
    s2.pendingResponseQueue = []
    s2.turnSerial = 9
    s2.deck = [
        card('zd1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('zd2', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('zd3', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('zd4', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        card('zd5', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    const red1 = card('zd-red1', BasicCardName.DODGE, CardSuit.HEART, 8)
    const red2 = card('zd-red2', BasicCardName.DODGE, CardSuit.DIAMOND, 9)
    const black = card('zd-black', BasicCardName.ATTACK, CardSuit.SPADE, 10)
    red1.discardTurn = 9
    red2.discardTurn = 9
    black.discardTurn = 9
    s2.discard = [red1, red2, black]
    markCentralCard(s2, red1)
    markCentralCard(s2, red2)
    markCentralCard(s2, black)
    const mh2 = s2.generals[3]
    mh2.hp = mh2.maxHp - 1
    check('再起：弃牌阶段结束时排上询问', maybeMenghuoJieZaiqi(s2, mh2) === true, true)
    const pending = findPending(s2, 'menghuo_jie_zaiqi') as any
    check('再起：X 取本回合红色弃牌数 2', pending?.context?.menghuo_jie_zaiqi_count === 2,
        pending?.context?.menghuo_jie_zaiqi_count)
    const hpBefore = mh2.hp
    const userHandBefore = s2.generals[5].hand.length
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'activate' } as any)
    const pickPending = findPending(s2, 'menghuo_jie_zaiqi_pick') as any
    check('再起：发动后先弹选目标窗口，不再由引擎直接代选角色',
        !!pickPending && pickPending.context?.maxPicks === 2
        && (pickPending.context?.candidateIndices ?? []).includes(3)
        && mh2.hp === hpBefore && s2.generals[5].hand.length === userHandBefore,
        `${s2.pendingResponseQueue.map((p: any) => p.context?.skillId)} hp=${mh2.hp}`)
    handleRespond(s2, HUMAN_PLAYER_ID, { targetIndices: [3, 5] } as any)
    const choice1 = findPending(s2, 'menghuo_jie_zaiqi_choice') as any
    const choiceOpts = ((choice1?.context?.options as any[] | undefined) ?? []).map(o => o.action)
    check('再起：被选角色逐个弹“摸一张 / 令界孟获回复”选项，选人后尚未自动结算',
        !!choice1 && choice1.targetGeneralIndex === 3
        && choiceOpts.includes('draw') && choiceOpts.includes('heal')
        && mh2.hp === hpBefore && s2.generals[5].hand.length === userHandBefore,
        `${s2.pendingResponseQueue.map((p: any) => p.context?.skillId)} opts=${choiceOpts}`)
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'heal' } as any)
    check('再起：界孟获自己选“令你回复体力”后回复1点', mh2.hp === hpBefore + 1, [hpBefore, mh2.hp])
    const choice2 = findPending(s2, 'menghuo_jie_zaiqi_choice') as any
    check('再起：接着询问下一名被选角色（不跳过）', choice2?.targetGeneralIndex === 5, choice2?.targetGeneralIndex)
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'draw' } as any)
    check('再起：选择“摸一张牌”由该角色自己摸一张', s2.generals[5].hand.length === userHandBefore + 1,
        [userHandBefore, s2.generals[5].hand.length])
    check('再起：全部被选角色结算完毕后无残留询问', !findPending(s2, 'menghuo_jie_zaiqi'), s2.pendingResponseQueue.map((p: any) => p.context?.skillId))
    // 再起 AI：选目标只给己方且优先手牌少的；选项由界孟获是否为己方、是否残血决定
    const sAi = build(['sunquan', 'zhenji', 'guojia'], ['menghuo_jie', 'caocao', 'huatuo'], 1606)
    const mhAi = sAi.generals[0]
    mhAi.hp = 1; mhAi.maxHp = 4; mhAi.hand = []
    sAi.generals[1].hand = [card('mz-a1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    sAi.generals[2].hand = [card('mz-a2', BasicCardName.DODGE, CardSuit.HEART, 3), card('mz-a2b', BasicCardName.DODGE, CardSuit.HEART, 4)]
    const mzPayload: any = {}
    respondChooseTarget(sAi, AI_PLAYER_ID, {
        skillId: 'menghuo_jie_zaiqi_pick',
        candidateIndices: [0, 1, 2, 3, 4, 5],
        maxPicks: 2,
        menghuo_jie_zaiqi_owner: 0,
        menghuo_jie_zaiqi_count: 2,
    } as any, 0, mzPayload)
    check('再起 AI：只选己方、优先手牌少的，不选敌方',
        JSON.stringify(mzPayload.targetIndices) === JSON.stringify([0, 1]), mzPayload)
    const mzHealPayload: any = {}
    respondSkillActivateConfirm(sAi, AI_PLAYER_ID, {
        skillId: 'menghuo_jie_zaiqi_choice',
        options: [{ action: 'draw' }, { action: 'heal' }],
        menghuo_jie_zaiqi_owner: 0,
    } as any, 0, mzHealPayload)
    check('再起 AI：界孟获是己方且残血时选“令界孟获回复”', mzHealPayload.action === 'heal', mzHealPayload)
    const mzDrawPayload: any = {}
    respondSkillActivateConfirm(sAi, HUMAN_PLAYER_ID, {
        skillId: 'menghuo_jie_zaiqi_choice',
        options: [{ action: 'draw' }, { action: 'heal' }],
        menghuo_jie_zaiqi_owner: 0,
    } as any, 0, mzDrawPayload)
    check('再起 AI：敌方被选时绝不替界孟获回血，只摸牌', mzDrawPayload.action === 'draw', mzDrawPayload)
    red1.discardTurn = 8
    red2.discardTurn = 8
    red1.centralTurn = 8
    red2.centralTurn = 8
    black.centralTurn = 8
    check('再起：本回合没有红色弃牌时不询问', maybeMenghuoJieZaiqi(s2, mh2) === false, true)
}

console.log('[刘巴：流转 / 铸币]')
{
    check('刘巴在乱斗池', BRAWL_POOL_IDS.includes('liuba'))
    const s = build(['liuba', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1605)
    s.pendingResponseQueue = []
    s.turnSerial = 11
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    const lb = s.generals[3]
    const enemy = s.generals[0]
    const c1 = card('lb-c1', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    enemy.hand = [c1]
    maybeLiubaLiuzhuanMark(s, enemy, ['lb-c1'])
    check('流转：其他角色于其回合摸牌阶段外获得的牌被打标记', c1.liubaBlockTurn === 11 && c1.liubaBlockOwner === 0,
        [c1.liubaBlockTurn, c1.liubaBlockOwner])

    const c2 = card('lb-c2', BasicCardName.ATTACK, CardSuit.CLUB, 8)
    enemy.hand.push(c2)
    s.turnPhase = TurnPhase.DRAW
    maybeLiubaLiuzhuanMark(s, enemy, ['lb-c2'])
    check('流转：摸牌阶段获得的牌不标记', c2.liubaBlockTurn === undefined)
    s.turnPhase = TurnPhase.ACTION

    const c3 = card('lb-c3', BasicCardName.ATTACK, CardSuit.HEART, 9)
    lb.hand.push(c3)
    s.activeGeneralIndex = 3
    maybeLiubaLiuzhuanMark(s, lb, ['lb-c3'])
    check('流转：刘巴自己获得的牌不标记', c3.liubaBlockTurn === undefined)
    s.activeGeneralIndex = 0

    // 标记牌不能指定刘巴为目标
    const useBlocked = handleUseCard(s, AI_PLAYER_ID, { cardId: 'lb-c1', targetIndices: [3] } as any)
    check('流转：标记牌本回合无法对刘巴使用', !!useBlocked?.error?.includes('流转'),
        useBlocked && useBlocked.error)

    // 标记牌进入弃牌堆后刘巴获得之
    const c4 = card('lb-c4', BasicCardName.ATTACK, CardSuit.SPADE, 12)
    c4.liubaBlockTurn = 11
    s.discard = [c4]
    markCentralCard(s, c4)
    maybeLiubaLiuzhuanCapture(s, [c4])
    check('流转：标记牌进弃牌堆后刘巴获得',
        lb.hand.some(c => c.id === 'lb-c4') && !s.discard.some(c => c.id === 'lb-c4'))

    // 铸币：方块牌因弃置进弃牌堆 → 弃牌堆里的【无中生有】置顶
    const s2 = build(['liuba', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1606)
    s2.turnSerial = 3
    s2.discard = []
    s2.deck = [card('zb-d1', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    const dia = card('zb-dia', BasicCardName.DODGE, CardSuit.DIAMOND, 6)
    dia.discardTurn = 3
    const wu = card('zb-wu', TrickCardName.DRAW_TWO, CardSuit.HEART, 9, CardCategory.TRICK)
    s2.discard = [dia, wu]
    maybeLiubaZhubi(s2, [dia])
    check('铸币：方块牌弃置后询问刘巴本人是否发动', !!findPending(s2, 'liuba_zhubi'))
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('铸币：方块牌弃置后把【无中生有】置于牌堆顶',
        s2.deck[0]?.id === 'zb-wu' && !s2.discard.some(c => c.id === 'zb-wu'),
        s2.deck[0]?.id)
    const noDiamond = card('zb-club', BasicCardName.DODGE, CardSuit.CLUB, 4)
    const deckLen = s2.deck.length
    maybeLiubaZhubi(s2, [noDiamond])
    check('铸币：非方块牌不触发', s2.deck.length === deckLen, s2.deck.length)
}

finishChecks('卫兹 / 界孟获 / 刘巴')
