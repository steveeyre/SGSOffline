/**
 * 张特（诳城 / 量资 / 缮垣）与谋庞统（寅谋 / 宏策）检查。
 */
import {
    BasicCardName, CardCategory, CardSuit, Faction, ResponseType, TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById, getSkillDefById } from '../../src/engine/generals'
import { handleRespond, handleUseSkill, dealDamage } from '../../src/engine/game-actions'
import { getHandLimit } from '../../src/engine/game-state'
import { runGlobalGameStartHooks } from '../../src/engine/game-actions/game-start'
import { runCardStateSyncHooks } from '../../src/engine/game-actions/card-state-sync-hooks'
import { maybePangtongMouYinmouTurnEnd, maybePangtongMouHongceRoundStart } from '../../src/engine/game-actions/pangtong-mou-skills'
import { runCardUsedHooks } from '../../src/engine/game-actions/card-used-hooks'
import { cardLegalTargets } from '../../src/engine/legal-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[张特：诳城 / 量资 / 缮垣；谋庞统：寅谋 / 宏策]')

function trick(id: string, name: TrickCardName, suit = CardSuit.SPADE, value = 6) {
    return card(id, name, suit, value, CardCategory.TRICK, { trickType: TrickType.INSTANT })
}
function equip(id: string, suit = CardSuit.SPADE, value = 2) {
    return card(id, 'crossbow', suit, value, CardCategory.EQUIPMENT)
}

// ── 定义与文本 ──
{
    const zt = getGeneralById('zhangte')!
    check('张特 定义（魏·3体力·男；诳城/量资/缮垣）',
        !!zt && zt.name === '张特' && zt.maxHp === 3 && zt.kingdom === 'wei' && zt.gender === 'male'
        && JSON.stringify(zt.skills.map(s => s.name)) === JSON.stringify(['诳城', '量资', '缮垣'])
        && BRAWL_POOL_IDS.includes('zhangte'),
        zt && { name: zt.name, maxHp: zt.maxHp, kingdom: zt.kingdom, skills: zt.skills.map(s => s.name) })
    const pt = getGeneralById('pangtong_mou')!
    check('谋庞统 定义（蜀·3体力·男；寅谋/宏策，与界庞统并存）',
        !!pt && pt.name === '谋庞统' && pt.maxHp === 3 && pt.kingdom === 'shu' && pt.gender === 'male'
        && JSON.stringify(pt.skills.map(s => s.name)) === JSON.stringify(['寅谋', '宏策'])
        && BRAWL_POOL_IDS.includes('pangtong_mou') && !!getGeneralById('pangtong_jie'),
        pt && { name: pt.name, maxHp: pt.maxHp, kingdom: pt.kingdom, skills: pt.skills.map(s => s.name) })
    check('谋庞统技能文本关键条款',
        getSkillDefById('pangtong_mou_yinmou')?.description.includes('阳：将此牌标记为阳牌') === true
        && getSkillDefById('pangtong_mou_hongce')?.description.includes('仅保留选择的选项') === true,
        getSkillDefById('pangtong_mou_yinmou')?.description)
}

// ── 诳城：选项 1 获得展示牌防止伤害并封锁同来源本阶段 ──
{
    const s = build(['huatuo', 'sunquan', 'zhangte'], ['caocao', 'zhenji', 'machao'], 4101)
    const zt = s.generals[5 - 2] // index 3? build puts humanIds from index aiIds.length(3): ['huatuo'(3),'sunquan'(4),'zhangte'(5)]
    const owner = s.generals[5]
    const source = s.generals[0]
    void zt
    s.turnSerial = 9
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    owner.hand = [equip('zt-eq'), card('zt-ba', BasicCardName.ATTACK, CardSuit.HEART, 3)]
    source.hand = [trick('src-tr', TrickCardName.DISMANTLE), card('src-ba', BasicCardName.ATTACK, CardSuit.CLUB, 4)]
    const hp0 = owner.hp
    dealDamage(s, source, owner, 1)
    const ask = findPending(s, 'zhangte_kuangcheng')
    check('诳城：受伤时询问是否发动', !!ask && ask.targetGeneralIndex === 5 && s.pendingResponseQueue.length === 1, ask?.context ?? queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const pick = findPending(s, 'zhangte_kuangcheng')
    check('诳城：选择若干张手牌展示', !!pick && pick.type === ResponseType.SKILL_PICK_CARD, pick?.context ?? queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zt-eq'] } as any)
    const choice = s.pendingResponseQueue[0]
    const choiceOpts = (choice?.context as any)?.options?.map((o: any) => o.action)
    check('诳城：来源选择获得展示牌或交类别不同的牌',
        !!choice && choice.type === ResponseType.SKILL_ACTIVATE_CONFIRM && choice.targetGeneralIndex === 0
        && choiceOpts?.includes('gain') && choiceOpts?.includes('give'),
        { pending: queue(s), opts: choiceOpts })
    handleRespond(s, s.generals[0].playerId, { action: 'gain' } as any)
    const gainPick = findPending(s, 'zhangte_kuangcheng_gain')
    check('诳城：来源获得展示牌中的一张', !!gainPick, queue(s))
    handleRespond(s, s.generals[0].playerId, { cardIds: ['zt-eq'] } as any)
    check('诳城：获得展示牌并防止伤害，封锁本阶段同来源',
        owner.hp === hp0 && owner.hand.every(c => c.id !== 'zt-eq')
        && source.hand.some(c => c.id === 'zt-eq')
        && (owner.zhangteKuangchengBlockedIndices ?? []).includes(0),
        { hp: owner.hp, srcHand: source.hand.map(c => c.id), blocked: owner.zhangteKuangchengBlockedIndices })
    // 同阶段同来源再次受伤：不再询问，直接扣血
    dealDamage(s, source, owner, 1)
    check('诳城：本阶段同一来源再次伤害不再拦截',
        owner.hp === hp0 - 1 && s.pendingResponseQueue.length === 0,
        { hp: owner.hp, pending: queue(s) })
}

// ── 诳城：选项 2 交类别不同的牌，伤害照常结算 ──
{
    const s = build(['huatuo', 'sunquan', 'zhangte'], ['caocao', 'zhenji', 'machao'], 4102)
    const owner = s.generals[5]
    const source = s.generals[0]
    s.turnSerial = 10
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    owner.hand = [equip('zt-eq'), card('zt-ba', BasicCardName.ATTACK, CardSuit.HEART, 3)]
    source.hand = [trick('src-tr', TrickCardName.DISMANTLE)]
    const hp0 = owner.hp
    dealDamage(s, source, owner, 1)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zt-eq'] } as any)
    handleRespond(s, s.generals[0].playerId, { action: 'give' } as any)
    const givePick = findPending(s, 'zhangte_kuangcheng_give')
    check('诳城：来源交出与展示牌类别不同的牌', !!givePick, queue(s))
    handleRespond(s, s.generals[0].playerId, { cardIds: ['src-tr'] } as any)
    check('诳城：选项 2 移交牌且伤害照常结算',
        owner.hand.some(c => c.id === 'src-tr') && !source.hand.some(c => c.id === 'src-tr')
        && owner.hp === hp0 - 1,
        { ownerHand: owner.hand.map(c => c.id), hp: owner.hp })
}

// ── 量资：弃一张类别，随机获得其他类别各一张 ──
{
    const s = build(['zhangte', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 4103)
    const zt = s.generals[3]
    s.turnSerial = 11
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    zt.hand = [card('lz-ba', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    s.deck = [
        trick('lz-tr', TrickCardName.DUEL, CardSuit.HEART, 7),
        equip('lz-eq', CardSuit.CLUB, 3),
        card('lz-ba2', BasicCardName.ATTACK, CardSuit.DIAMOND, 9),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangte_liangzi' } as any)
    const pick = findPending(s, 'zhangte_liangzi')
    check('量资：出牌阶段限一次弃一张手牌', !!pick, pick?.context ?? queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['lz-ba'] } as any)
    const got = zt.hand.map(c => c.id).sort().join(',')
    check('量资：随机获得牌堆中其他类别牌各一张',
        got === 'lz-eq,lz-tr' && !s.deck.some(c => c.id === 'lz-tr' || c.id === 'lz-eq')
        && s.discard.some(c => c.id === 'lz-ba') && zt.zhangteLiangziPhaseKey !== undefined,
        { got, deck: s.deck.map(c => c.id), discard: s.discard.map(c => c.id) })
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangte_liangzi' } as any)
    check('量资：本阶段再次发动被拒绝', s.pendingResponseQueue.length === 0, queue(s))
}

// ── 缮垣：锦囊最多，使用非伤害牌指定唯一目标后造成伤害 ──
{
    const s = build(['zhangte', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 4104)
    const zt = s.generals[3]
    const target = s.generals[0]
    s.turnSerial = 12
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    zt.hand = [
        trick('sy-tr1', TrickCardName.DISMANTLE), trick('sy-tr2', TrickCardName.DUEL),
        card('sy-ba', BasicCardName.ATTACK, CardSuit.HEART, 2),
    ]
    const hp0 = target.hp
    const fake: any = { id: 'sy-used', suit: CardSuit.HEART, value: 2, category: CardCategory.BASIC, name: BasicCardName.PEACH, virtual: true }
    runCardUsedHooks(s, zt, fake, [target])
    const ask = findPending(s, 'zhangte_shanyuan')
    check('缮垣：锦囊牌最多时非伤害牌指定唯一目标后询问', !!ask && ask.type === ResponseType.SKILL_ACTIVATE_CONFIRM, ask?.context ?? queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
    check('缮垣：确认后对目标造成 1 点伤害', target.hp === hp0 - 1, target.hp)
}

// ── 缮垣：装备牌最多，顺手牵羊可按攻击范围选目标 ──
{
    const s = build(['zhangte', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 4105)
    const zt = s.generals[3]
    s.turnSerial = 13
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    zt.hand = [equip('sy-eq1'), equip('sy-eq2'), card('sy-ba', BasicCardName.ATTACK, CardSuit.HEART, 2)]
    zt.equip.weapon = { ...equip('sy-weapon'), attackRange: 4 } as any
    s.generals[0].hand = [card('t0', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    s.generals[1].hand = [card('t1', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    s.generals[2].hand = [card('t2', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    const steal: any = { id: 'sy-steal', suit: CardSuit.HEART, value: 4, category: CardCategory.TRICK, name: TrickCardName.STEAL, trickType: TrickType.INSTANT, virtual: true }
    const legal = cardLegalTargets(s, zt, steal)
    check('缮垣：装备牌最多时普通锦囊可指定攻击范围内的角色为目标', legal.includes(0), legal)
    // 手牌类别最多的普通情形：不留装备优势，只报告原距离目标
    zt.hand = [trick('a', TrickCardName.DUEL), trick('b', TrickCardName.DUEL), equip('c')]
    const legal2 = cardLegalTargets(s, zt, steal)
    check('缮垣：非装备最多时保持原目标限制', !legal2.includes(0) && legal2.includes(2), legal2)
}

// ── 缮垣：基本牌最多，两张手牌当顺手牵羊使用并记录花色 ──
{
    const s = build(['zhangte', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 4106)
    const zt = s.generals[3]
    s.turnSerial = 14
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    zt.hand = [
        card('jj1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('jj2', BasicCardName.ATTACK, CardSuit.HEART, 4),
        trick('jj-tr', TrickCardName.DUEL),
        equip('jj-eq'),
    ]
    // 目标：相邻座位的对手
    s.generals[2].hand = [card('tg2', BasicCardName.ATTACK, CardSuit.CLUB, 2)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangte_shanyuan' } as any)
    const pick = findPending(s, 'zhangte_shanyuan')
    check('缮垣：基本牌最多时可将两张手牌当顺手牵羊使用', !!pick && pick.type === ResponseType.SKILL_PICK_CARD, pick?.context ?? queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['jj1', 'jj2'] } as any)
    const targetAsk = findPending(s, 'zhangte_shanyuan')
    check('缮垣：选择顺手牵羊目标', !!targetAsk && targetAsk.type === ResponseType.SKILL_CHOOSE_TARGET, targetAsk?.context ?? queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [2] } as any)
    check('缮垣：使用后记录本回合已用花色并弃置转化牌',
        (zt.zhangteShanyuanUsedSuits ?? []).includes(String(CardSuit.SPADE))
        && s.discard.some(c => c.id === 'jj1') && s.discard.some(c => c.id === 'jj2'),
        { used: zt.zhangteShanyuanUsedSuits, discard: s.discard.map(c => c.id), queue: queue(s) })
}

// ── 谋庞统·寅谋：游戏开始选择阴阳；回合结束发动并标记；标记牌失去 ──
{
    const s = build(['pangtong_mou', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 4201)
    const pt = s.generals[3]
    const target = s.generals[4]
    s.pendingResponseQueue = []
    runGlobalGameStartHooks(s)
    const startAsk = findPending(s, 'pangtong_mou_yinmou')
    check('寅谋：游戏开始时可选择阴阳状态',
        !!startAsk && (startAsk.context as any)?.pangtong_mou_yinmou_stage === 'game_start',
        startAsk?.context ?? queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'yin' } as any)
    check('寅谋：选择阴状态生效', pt.pangtongMouYinmouYang === false, pt.pangtongMouYinmouYang)

    // 手牌失去计数
    s.turnSerial = 21
    s.pendingResponseQueue = []
    target.hand = [card('yt1', BasicCardName.ATTACK, CardSuit.SPADE, 3), card('yt2', BasicCardName.ATTACK, CardSuit.HEART, 4)]
    runCardStateSyncHooks(s)
    target.hand.splice(0, 1)
    runCardStateSyncHooks(s)
    check('寅谋：统计本回合手牌失去数', target.pangtongMouLostHandCount === 1 && target.pangtongMouLostHandTurn === 21,
        { lost: target.pangtongMouLostHandCount, turn: target.pangtongMouLostHandTurn })

    // 此时 target 手牌 1 张，失去 1 张满足 ≥
    s.deck = [
        card('yd1', BasicCardName.ATTACK, CardSuit.CLUB, 5),
        card('yd2', BasicCardName.DODGE, CardSuit.HEART, 6),
        card('yd3', BasicCardName.PEACH, CardSuit.DIAMOND, 7),
    ]
    maybePangtongMouYinmouTurnEnd(s)
    const ask = findPending(s, 'pangtong_mou_yinmou')
    check('寅谋：回合结束满足条件时询问', !!ask && (ask.context as any)?.pangtong_mou_yinmou_stage === 'turn_end_confirm', ask?.context ?? queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const pick = findPending(s, 'pangtong_mou_yinmou')
    check('寅谋：观看牌堆顶三张并可选择一张', !!pick && pick.type === ResponseType.SKILL_PICK_CARD, pick?.context ?? queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['yd2'] } as any)
    const recipientAsk = findPending(s, 'pangtong_mou_yinmou')
    check('寅谋：选择一名角色获得此牌', !!recipientAsk && recipientAsk.type === ResponseType.SKILL_CHOOSE_TARGET, recipientAsk?.context ?? queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [4] } as any)
    const marked = target.hand.find(c => c.id === 'yd2')
    check('寅谋：阴形态标记为阴牌并转换回阳',
        marked?.pangtongMouMark === 'yin' && pt.pangtongMouYinmouYang === true
        && s.deck.map(c => c.id).join(',') === 'yd1,yd3',
        { mark: marked?.pangtongMouMark, form: pt.pangtongMouYinmouYang, deck: s.deck.map(c => c.id) })

    // 标记牌失去：阴牌 → 弃置体力值张手牌
    runCardStateSyncHooks(s)
    const beforeHand = target.hand.length
    const beforeHp = target.hp
    target.hand = target.hand.filter(c => c.id !== 'yd2')
    s.discard.push(marked!)
    const beforeDiscard = s.discard.length
    runCardStateSyncHooks(s)
    check('寅谋：失去阴牌的角色弃置体力值张手牌',
        target.hand.length === Math.max(0, beforeHand - beforeHp)
        && s.discard.length > beforeDiscard,
        { beforeHand, afterHand: target.hand.length, hp: beforeHp, discard: s.discard.length })
}

// ── 谋庞统·寅谋：阳牌失去摸体力值张牌（至多五张） ──
{
    const s = build(['pangtong_mou', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 4202)
    const pt = s.generals[3]
    const target = s.generals[4]
    pt.pangtongMouYinmouYang = true
    const marked: any = card('yang1', BasicCardName.DODGE, CardSuit.HEART, 5)
    marked.pangtongMouMark = 'yang'
    target.hand = [marked]
    runCardStateSyncHooks(s)
    target.hand = []
    s.discard.push(marked)
    s.deck = Array.from({ length: 8 }, (_, i) => card(`yd${i}`, BasicCardName.ATTACK, CardSuit.SPADE, ((i + 1) % 13) + 1))
    const hp = target.hp
    runCardStateSyncHooks(s)
    check('寅谋：失去阳牌的角色摸体力值张牌（至多五张）',
        target.hand.length === Math.min(hp, 5), { hp, hand: target.hand.length })
}

// ── 谋庞统·宏策：首轮令一名角色选一项并保留 ──
{
    const s = build(['pangtong_mou', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 4203)
    const pt = s.generals[3]
    const actor = s.generals[4]
    s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 0 } as any
    s.pendingResponseQueue = []
    actor.hand = []
    const deckBefore = 8
    s.deck = Array.from({ length: deckBefore }, (_, i) => card(`hc${i}`, BasicCardName.ATTACK, CardSuit.HEART, ((i + 1) % 13) + 1))
    maybePangtongMouHongceRoundStart(s)
    const chooseActor = findPending(s, 'pangtong_mou_hongce')
    check('宏策：首轮开始询问选择执行角色', !!chooseActor && chooseActor.type === ResponseType.SKILL_CHOOSE_TARGET, chooseActor?.context ?? queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [4] } as any)
    const optionAsk = s.pendingResponseQueue[0]
    check('宏策：目标角色选择一项',
        !!optionAsk && optionAsk.type === ResponseType.SKILL_ACTIVATE_CONFIRM && optionAsk.targetGeneralIndex === 4
        && ((optionAsk.context as any)?.options ?? []).length === 3,
        optionAsk?.context ?? queue(s))
    handleRespond(s, s.generals[4].playerId, { action: 'option3' } as any)
    const drawn = actor.hand.filter(c => c.pangtongMouNoHandLimit)
    check('宏策：选项 3 摸三张牌且不计入手牌上限，并锁定为出牌阶段限一次',
        drawn.length === 3 && pt.pangtongMouHongceMode === 3
        && getHandLimit(actor, s.generals) === actor.hp + drawn.length,
        { hand: actor.hand.map(c => c.id), limit: getHandLimit(actor, s.generals), hp: actor.hp, mode: pt.pangtongMouHongceMode })
    // 主动技再发动一次
    s.turnSerial = 31
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'pangtong_mou_hongce' } as any)
    const activeTargetAsk = findPending(s, 'pangtong_mou_hongce')
    check('宏策：出牌阶段限一次可主动发动', !!activeTargetAsk && activeTargetAsk.type === ResponseType.SKILL_CHOOSE_TARGET,
        activeTargetAsk?.context ?? queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [3] } as any)
    check('宏策：主动发动执行保留的选项 3', pt.hand.filter(c => c.pangtongMouNoHandLimit).length === 3,
        pt.hand.map(c => c.id))
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'pangtong_mou_hongce' } as any)
    check('宏策：本阶段再次发动被拒绝', s.pendingResponseQueue.length === 0, queue(s))
}

// ── 谋庞统·宏策：选项 1 半手牌换伤害牌并视为无次数限制杀 ──
{
    const s = build(['pangtong_mou', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 4204)
    const pt = s.generals[3]
    const actor = s.generals[4]
    s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 0 } as any
    s.pendingResponseQueue = []
    actor.hand = [
        card('hc1-a', BasicCardName.DODGE, CardSuit.HEART, 1),
        card('hc1-b', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('hc1-c', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.deck = [
        card('hc1-slash1', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('hc1-slash2', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('hc1-slash3', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('hc1-heal', BasicCardName.PEACH, CardSuit.HEART, 7),
    ]
    maybePangtongMouHongceRoundStart(s)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [4] } as any)
    handleRespond(s, s.generals[4].playerId, { action: 'option1' } as any)
    const pick = findPending(s, 'pangtong_mou_hongce')
    check('宏策：选项 1 选择一半手牌置入弃牌堆',
        !!pick && pick.type === ResponseType.SKILL_PICK_CARD && (pick.context as any)?.count === 2,
        pick?.context ?? queue(s))
    handleRespond(s, s.generals[4].playerId, { cardIds: ['hc1-a', 'hc1-b'] } as any)
    const targetAsk = findPending(s, 'pangtong_mou_hongce')
    const gained = actor.hand.filter(c => c.id.startsWith('hc1-slash'))
    check('宏策：选项 1 弃半手牌并随机获得伤害牌后视为杀',
        pt.pangtongMouHongceMode === 1 && gained.length === 2
        && s.discard.some(c => c.id === 'hc1-a') && s.discard.some(c => c.id === 'hc1-b')
        && !!targetAsk && targetAsk.type === ResponseType.SKILL_CHOOSE_TARGET
        && ((targetAsk.context as any)?.candidateIndices ?? []).length > 0,
        { mode: pt.pangtongMouHongceMode, hand: actor.hand.map(c => c.id), queue: queue(s) })
    const candidates: number[] = (targetAsk?.context as any)?.candidateIndices ?? []
    const targetIdx = candidates[0]
    const target = s.generals[targetIdx]
    if (target) target.hand = []
    handleRespond(s, s.generals[4].playerId, { targetIndices: [targetIdx] } as any)
    check('宏策：选项 1 视为使用无次数限制的【杀】',
        s.log.some((l: any) => String(l.text ?? '').includes('【宏策】视为对') && String(l.text ?? '').includes('使用一张【杀】')),
        { logTail: s.log.slice(-3) })
}

// ── 谋庞统·宏策：选项 2 重铸一张手牌并视为普通锦囊 ──
{
    const s = build(['pangtong_mou', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 4205)
    const pt = s.generals[3]
    const actor = s.generals[4]
    s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 0 } as any
    s.pendingResponseQueue = []
    actor.hand = [
        card('hc2-a', BasicCardName.DODGE, CardSuit.HEART, 1),
        card('hc2-b', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    s.deck = [card('hc2-draw', BasicCardName.PEACH, CardSuit.HEART, 8)]
    s.generals[0].hand = [card('hc2-target', BasicCardName.DODGE, CardSuit.HEART, 9)]
    maybePangtongMouHongceRoundStart(s)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [4] } as any)
    handleRespond(s, s.generals[4].playerId, { action: 'option2' } as any)
    const pick = findPending(s, 'pangtong_mou_hongce')
    check('宏策：选项 2 选择一张手牌重铸',
        !!pick && pick.type === ResponseType.SKILL_PICK_CARD && (pick.context as any)?.mode === 'recast',
        pick?.context ?? queue(s))
    handleRespond(s, s.generals[4].playerId, { cardIds: ['hc2-a'] } as any)
    const trickAsk = s.pendingResponseQueue[0]
    const trickOpts: string[] = ((trickAsk?.context as any)?.options ?? []).map((o: any) => String(o.action))
    const dismantle = trickOpts.find(a => a === `trick:${TrickCardName.DISMANTLE}`)
    check('宏策：选项 2 重铸后选择视为使用的普通锦囊',
        pt.pangtongMouHongceMode === 2 && actor.hand.some(c => c.id === 'hc2-draw')
        && s.discard.some(c => c.id === 'hc2-a') && !!trickAsk
        && trickAsk.type === ResponseType.SKILL_ACTIVATE_CONFIRM && !!dismantle,
        { mode: pt.pangtongMouHongceMode, hand: actor.hand.map(c => c.id), trickOpts })
    handleRespond(s, s.generals[4].playerId, { action: dismantle ?? trickOpts[0] } as any)
    const targetAsk = findPending(s, 'pangtong_mou_hongce')
    check('宏策：选项 2 选择普通锦囊目标',
        !!targetAsk && targetAsk.type === ResponseType.SKILL_CHOOSE_TARGET
        && ((targetAsk.context as any)?.candidateIndices ?? []).includes(0),
        targetAsk?.context ?? queue(s))
    handleRespond(s, s.generals[4].playerId, { targetIndices: [0] } as any)
    check('宏策：选项 2 视为使用锦囊并结算',
        s.log.some((l: any) => String(l.text ?? '').includes('对【曹操】使用') && String(l.text ?? '').includes('过河拆桥')),
        s.log.slice(-4))
}

finishChecks('张特与谋庞统检查')