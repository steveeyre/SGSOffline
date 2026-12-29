/**
 * 族陆氏 4 组（族陆景 / 族陆康 / 族陆昙 / 族陆郁生）攻略内化断言。
 *
 * 覆盖：
 * - 探锋：装备差按“你 − 其”取有符号差值（对方更多时不摸牌）；AI 选装备少/手牌少/残血敌人；
 * - 修备 / 孤城：平点对方同得同色基本牌与装备牌；仅装备区有牌也能拼点且可继续连续拼点；孤城选装备-only 角色；
 * - 绝围：受动区分 incoming 并给群体牌其他目标（单目标回退原使用者）；重铸走重铸钩子；AI 残血受动选无效；
 * - 泽烈：同族（含自己）失去场上最后一张牌可触发且同回合不限次数；
 * - 坚白：响应中使用的牌触发①；单花色无可重铸也记保留次数；每回合同类别限一次；②未保留过的牌摸 0 张、保留 2 次摸 2 张；他回合结束也能触发②；
 * - 拾昔：单目标普通锦囊白名单与目标数校验（铁索不记录）；借刀杀人两段目标并走完整用牌流程；AI 选牌；
 * - 款曲：满血隐藏含回血项；受伤时可用；项 1 执行者自选（手牌+装备，可 0 张）；手牌=体力后获得一张并转嫁剩余项；AI 选项/目标/弃牌；
 * - 暗流：每回合不限次数；摸牌按原始 X 而非实际可选目标数；AI 只选敌人、无敌人放弃；
 * - AI 目标：探锋 / 孤城（≥10 打少牌、<10 打多牌）/ 款曲 / 暗流；坚白②给保留次数最多的牌。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, Faction, ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { pendingCtx } from '../../src/engine/pending-context'
import { dealDamage, handleRespond, handleUseSkill, negateWindowTimeout, syncCardState } from '../../src/engine/game-actions'
import { maybeTanfengDamage } from '../../src/engine/game-actions/damage-triggers'
import { pindianStart, resolvePindian } from '../../src/engine/game-actions/pindian'
import { maybeShixiRecord, maybeJianbai, maybeJianbaiEnd } from '../../src/engine/game-actions/expansion-cards'
import { maybeJuewei, maybeJueweiIncoming } from '../../src/engine/game-actions/card-play-tail'
import { maybeLutanKuquStart } from '../../src/engine/game-actions/zu-xun-lu-skills'
import { runResponseCardUseHooks } from '../../src/engine/game-actions/response-card-use-hooks'
import { registerRecastHook } from '../../src/engine/game-actions/recast-hooks'
import { finishTurn } from '../../src/engine/turn-finish'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { listPlayOptions } from '../../src/engine/local-ai'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

const eq = (id: string, slot: EquipSlot = EquipSlot.WEAPON, value = 5): any =>
    card(id, slot === EquipSlot.WEAPON ? EquipmentCardName.KYLIN_BOW : EquipmentCardName.EIGHT_TRIGRAMS,
        CardSuit.DIAMOND, value, CardCategory.EQUIPMENT, { equipSlot: slot, attackRange: 5 })

console.log('[族陆氏攻略内化]')

// ── 探锋（族陆景） ──
{
    const s = build(['lujing_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9810)
    const lj = s.generals[3]
    const target = s.generals[0]
    s.turnSerial = 810
    s.pendingResponseQueue = []
    lj.hand = []
    s.deck = Array.from({ length: 8 }, (_, i) => card(`tf-d${i}`, BasicCardName.PEACH, CardSuit.HEART, 3))
    lj.equip = { weapon: eq('tf-w1') }
    target.equip = { weapon: eq('tf-w2'), armor: eq('tf-a1', EquipSlot.ARMOR), [EquipSlot.PLUS_HORSE]: eq('tf-h1', EquipSlot.PLUS_HORSE) }
    lj.tanfengCardId = 'tf-c1'
    maybeTanfengDamage(s, lj, target, 'tf-c1')
    const prevLog = JSON.stringify(s.log ?? [])
    check('探锋：对方装备多于你时装备差为负，不摸牌',
        lj.hand.length === 0 && !prevLog.includes('探锋'), { hand: lj.hand.length, log: prevLog.slice(-200) })
    // 己方 2 件 / 对方 1 件 → 摸 1 张并记录装备差
    lj.equip = { weapon: eq('tf-w3'), armor: eq('tf-a2', EquipSlot.ARMOR) }
    target.equip = { weapon: eq('tf-w4') }
    lj.tanfengCardId = 'tf-c2'
    maybeTanfengDamage(s, lj, target, 'tf-c2')
    check('探锋：装备差为正时摸差值张牌并记日志（装备差1）',
        lj.hand.length === 1 && (s.log ?? []).some((l: any) => String(l?.text ?? l).includes('装备差1')),
        { hand: lj.hand.length, tail: (s.log ?? []).slice(-3).map((l: any) => String(l?.text ?? l)) })
}

// ── 修备（族陆康） ──
{
    // 平点：陆康作为对方也获得同色基本牌 + 装备牌各一张
    const s = build(['huatuo', 'guojia', 'lukang_zu'], ['caocao', 'zhenji', 'sunquan'], 9811)
    const lk = s.generals[5]
    const other = s.generals[0]
    s.turnSerial = 811
    s.pendingResponseQueue = []
    s.discard = []
    lk.hand = []
    other.hand = []
    const iCard = card('xb-i', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const oCard = card('xb-o', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    s.deck = [
        card('xb-basic', BasicCardName.DODGE, CardSuit.SPADE, 6),
        card('xb-equip', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 3, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON }),
        card('xb-fill', BasicCardName.PEACH, CardSuit.HEART, 5),
    ]
    s.pindian = {
        initiatorIndex: 0, opponentIndex: 5, skillId: 'test_pd', skillName: '测试拼点',
        stage: 'initiator', extra: {},
    }
    resolvePindian(s, iCard, oCard)
    check('修备：对方（陆康）平点也获得同色基本牌与装备牌各一张',
        lk.hand.some(c => c.id === 'xb-basic') && lk.hand.some(c => c.id === 'xb-equip')
        && !other.hand.some(c => c.id === 'xb-basic'),
        { lkHand: lk.hand.map(c => c.id), otherHand: other.hand.map(c => c.id), log: (s.log ?? []).slice(-4).map((l: any) => String(l?.text ?? l)) })
}
{
    // 修备在场时双方仅装备区有牌也可拼点，且赢了之后还能继续拼点（选牌候选都是装备）
    const s = build(['huatuo', 'guojia', 'lukang_zu'], ['caocao', 'zhenji', 'sunquan'], 9812)
    const lk = s.generals[5]
    const foe = s.generals[0]
    s.turnSerial = 812
    s.pendingResponseQueue = []
    lk.hand = []
    foe.hand = []
    lk.equip = { weapon: eq('xb-k1', EquipSlot.WEAPON, 10), armor: eq('xb-k2', EquipSlot.ARMOR, 4) }
    foe.equip = { weapon: eq('xb-f1', EquipSlot.WEAPON, 5), armor: eq('xb-f2', EquipSlot.ARMOR, 2) }
    const started = pindianStart(s, lk, foe, 'lukang_zu_gucheng', '孤城', {})
    const firstAsk = findPending(s, 'pindian')
    check('修备：双方手牌空但均有装备时可开始拼点，首拼候选全部是装备区的牌（不含手牌）',
        started && !!firstAsk
        && JSON.stringify([...(pendingCtx(firstAsk).candidateCardIds ?? [])].sort()) === JSON.stringify(['xb-k1', 'xb-k2']),
        { started, cands: firstAsk && pendingCtx(firstAsk).candidateCardIds, queue: queue(s) })
    const firstTargetIndex = firstAsk?.targetGeneralIndex
    handleRespond(s, firstTargetIndex === 5 ? HUMAN_PLAYER_ID : AI_PLAYER_ID, { cardIds: ['xb-k1'] } as any)
    const secondAsk = findPending(s, 'pindian')
    check('修备：首拼选完轮到对方选装备牌拼点（候选仍限于装备区）',
        !!secondAsk && JSON.stringify([...(pendingCtx(secondAsk).candidateCardIds ?? [])].sort()) === JSON.stringify(['xb-f1', 'xb-f2']),
        { cands: secondAsk && pendingCtx(secondAsk).candidateCardIds, queue: queue(s) })
    handleRespond(s, secondAsk?.targetGeneralIndex === 5 ? HUMAN_PLAYER_ID : AI_PLAYER_ID, { cardIds: ['xb-f1'] } as any)
    const contAsk = findPending(s, 'pindian')
    check('修备+孤城：拼点赢后双方仍有装备区牌，继续拼点且候选只剩剩余装备',
        !!s.pindian && !!contAsk && JSON.stringify(pendingCtx(contAsk).candidateCardIds) === JSON.stringify(['xb-k2']),
        { pindian: !!s.pindian, cands: contAsk && pendingCtx(contAsk).candidateCardIds, queue: queue(s) })
}
{
    // 孤城目标候选包含仅装备区有牌的其他角色
    const s = build(['lukang_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9813)
    const lk = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 813
    s.pendingResponseQueue = []
    for (const g of s.generals) { g.hand = []; g.equip = {} }
    lk.hand = [card('gk-1', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    s.generals[4].equip = { weapon: eq('gk-eq4') }
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'lukang_zu_gucheng' } as any)
    const ask = findPending(s, 'lukang_zu_gucheng_target') as any
    check('孤城：仅装备区有牌的其他角色也进入可拼点目标候选',
        !!ask && (ask.context?.candidateIndices ?? []).includes(4), { ctx: ask?.context, queue: queue(s) })
}

// ── 绝围（族陆景） ──
{
    const recastIds = new Set<string>()
    registerRecastHook((_state, _general, recastCard) => { recastIds.add(recastCard.id) })
    const s = build(['lujing_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9814)
    const lj = s.generals[3]
    const user = s.generals[0]
    s.turnSerial = 814
    s.pendingResponseQueue = []
    lj.jueweiTurn = undefined
    lj.equip = { weapon: eq('jw-eq1') }
    const aoe = card('jw-aoe', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' })
    maybeJueweiIncoming(s, user, aoe, [s.generals[3], s.generals[4], s.generals[5]])
    const inc = findPending(s, 'lujing_zu_juewei') as any
    check('绝围：作为群体伤害牌目标被询问时标记 incoming=true，候选为原牌其他目标',
        !!inc && pendingCtx(inc).lujing_zu_juewei_incoming === true
        && JSON.stringify(pendingCtx(inc).lujing_zu_juewei_targetIndices) === JSON.stringify([4, 5]),
        { ctx: inc?.context, queue: queue(s) })
    // 单目标无其他目标 → 回退原牌使用者
    s.pendingResponseQueue = []
    lj.jueweiTurn = undefined
    maybeJueweiIncoming(s, user, card('jw-sl', BasicCardName.ATTACK, CardSuit.SPADE, 8), [lj])
    const single = findPending(s, 'lujing_zu_juewei') as any
    check('绝围：单目标牌没有其他目标时回退给原牌使用者',
        !!single && JSON.stringify(pendingCtx(single).lujing_zu_juewei_targetIndices) === JSON.stringify([0]),
        { ctx: single?.context, queue: queue(s) })
    // 重铸装备补 notifyRecast
    const s2 = build(['lujing_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9815)
    const lj2 = s2.generals[3]
    s2.turnSerial = 815
    s2.pendingResponseQueue = []
    s2.discard = []
    s2.deck = [card('jw-d1', BasicCardName.PEACH, CardSuit.HEART, 4)]
    lj2.jueweiTurn = undefined
    lj2.hand = []
    lj2.equip = { weapon: eq('jw-eq2') }
    maybeJuewei(s2, lj2, card('jw-s2', BasicCardName.ATTACK, CardSuit.CLUB, 8), [s2.generals[0]])
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'recast' } as any)
    handleRespond(s2, HUMAN_PLAYER_ID, { cardIds: ['jw-eq2'] } as any)
    check('绝围：重铸装备后触发重铸钩子并摸一张',
        recastIds.has('jw-eq2') && lj2.hand.length === 1 && !lj2.equip.weapon,
        { recast: [...recastIds], hand: lj2.hand.length, equip: lj2.equip?.weapon?.id })
}

// ── 泽烈（族陆氏共用） ──
{
    const s = build(['lujing_zu', 'liubei', 'zhangfei'], [], 9816)
    const lj = s.generals[0]
    s.turnSerial = 816
    s.roundSerial = 16
    s.pendingResponseQueue = []
    lj.equip.weapon = eq('zl-w')
    syncCardState(s)
    lj.equip.weapon = undefined
    syncCardState(s)
    const ask1 = findPending(s, 'lu_zu_zelie')
    check('泽烈：自己失去场上最后一张牌也能触发（同族含自己）', !!ask1, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'zelie_0_draw' } as any)
    lj.equip.weapon = eq('zl-w2')
    syncCardState(s)
    lj.equip.weapon = undefined
    syncCardState(s)
    check('泽烈：同回合再次失去场上最后一张牌仍可再次发动（无每回合一次）',
        !!findPending(s, 'lu_zu_zelie'), queue(s))
}

// ── 坚白（族陆郁生） ──
{
    const s = build(['luyusheng_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9817)
    const ly = s.generals[3]
    s.turnSerial = 817
    s.pendingResponseQueue = []
    ly.hand = [
        card('jb-h', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('jb-s', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ]
    ly.jianbaiUsedTurn = undefined
    ly.jianbaiUsedCategories = undefined
    runResponseCardUseHooks(s, ly, card('jb-resp', BasicCardName.DODGE, CardSuit.DIAMOND, 2))
    check('坚白：回合外响应使用的牌也触发①（不要求当前回合角色）',
        !!findPending(s, 'luyusheng_zu_jianbai') && ly.jianbaiTriggeredTurn === 817, queue(s))
}
{
    const s = build(['luyusheng_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9818)
    const ly = s.generals[3]
    s.turnSerial = 818
    s.pendingResponseQueue = []
    ly.hand = [card('jb-only', BasicCardName.DODGE, CardSuit.HEART, 2)]
    ly.jianbaiKept = {}
    maybeJianbai(s, ly, card('jb-use', BasicCardName.ATTACK, CardSuit.SPADE, 5), false, false)
    check('坚白：只有一种花色无可重铸时也累计该牌保留次数',
        !findPending(s, 'luyusheng_zu_jianbai') && ly.jianbaiKept?.['jb-only'] === 1,
        { kept: ly.jianbaiKept, queue: queue(s) })
}
{
    const s = build(['luyusheng_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9819)
    const ly = s.generals[3]
    s.turnSerial = 819
    s.pendingResponseQueue = []
    ly.hand = [
        card('jb-a', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('jb-b', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    ly.jianbaiUsedTurn = undefined
    ly.jianbaiUsedCategories = undefined
    ly.jianbaiKept = { 'jb-old': 2 }
    maybeJianbai(s, ly, card('jb-u1', BasicCardName.ATTACK, CardSuit.CLUB, 7), false, false)
    const p1 = findPending(s, 'luyusheng_zu_jianbai')
    s.pendingResponseQueue = []
    maybeJianbai(s, ly, card('jb-u2', BasicCardName.DODGE, CardSuit.DIAMOND, 3), false, false)
    const p2 = findPending(s, 'luyusheng_zu_jianbai')
    s.turnSerial = 820
    maybeJianbai(s, ly, card('jb-u3', BasicCardName.ATTACK, CardSuit.CLUB, 7), false, false)
    const p3 = findPending(s, 'luyusheng_zu_jianbai')
    check('坚白：同回合同类别第二次不再触发，换回合重置已用类别与保留计数',
        !!p1 && !p2 && !!p3 && Object.keys(ly.jianbaiKept ?? {}).length === 0,
        { p1: !!p1, p2: !!p2, p3: !!p3, used: ly.jianbaiUsedCategories, kept: ly.jianbaiKept })
}
{
    // ②交给未保留过的牌摸 0 张（不按 1 张保底）
    const s = build(['luyusheng_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9820)
    const ly = s.generals[3]
    const recipient = s.generals[4]
    s.turnSerial = 820
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 6 }, (_, i) => card(`jb-d${i}`, BasicCardName.PEACH, CardSuit.HEART, 4))
    ly.hand = [card('jb-zero', BasicCardName.DODGE, CardSuit.HEART, 2)]
    ly.jianbaiKept = {}
    ly.jianbaiTriggeredTurn = 820
    maybeJianbaiEnd(s, ly)
    check('坚白②：本回合触发过且手牌非空时询问交给谁', !!findPending(s, 'luyusheng_zu_jianbai_end'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    const pickAsk = findPending(s, 'luyusheng_zu_jianbai_end_card')
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['jb-zero'] } as any)
    check('坚白②：交给未保留过的牌摸 0 张（不白摸保底 1 张）',
        !!pickAsk && ly.hand.length === 0 && s.deck.length === 6
        && recipient.hand.some(c => c.id === 'jb-zero'),
        { hand: ly.hand.length, deck: s.deck.length, recipient: recipient.hand.map(c => c.id) })
}
{
    // ②保留 2 次的牌交给别人 → 摸 2 张；并且不是当前回合角色也会在回合结束时触发
    const s = build(['huatuo', 'luyusheng_zu', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9821)
    const ly = s.generals[4]
    s.turnSerial = 821
    s.turnPhase = TurnPhase.TURN_END
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 6 }, (_, i) => card(`jb-e${i}`, BasicCardName.PEACH, CardSuit.HEART, 4))
    ly.hand = [card('jb-kept2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    ly.jianbaiKept = { 'jb-kept2': 2 }
    ly.jianbaiTriggeredTurn = 821
    finishTurn(s)
    const endAsk = findPending(s, 'luyusheng_zu_jianbai_end')
    check('坚白②：回合结束时由本回合发动过坚白的角色触发（不限于当前回合角色）',
        !!endAsk && endAsk.targetGeneralIndex === 4, { queue: queue(s), target: endAsk?.targetGeneralIndex })
    if (endAsk) {
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['jb-kept2'] } as any)
    }
    check('坚白②：交给本回合保留 2 次的牌摸 2 张',
        ly.hand.length === 2 && s.deck.length === 4, { hand: ly.hand.length, deck: s.deck.length })
}

// ── 拾昔（族陆郁生） ──
{
    const s = build(['luyusheng_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9822)
    const ly = s.generals[3]
    s.turnSerial = 822
    s.pendingResponseQueue = []
    ly.shixiRecords = []
    const trick = (id: string, name: string, suit: CardSuit) =>
        card(id, name, suit, 6, CardCategory.TRICK, { trickType: 'instant' })
    maybeShixiRecord(s, ly, trick('sx-1', TrickCardName.DRAW_TWO, CardSuit.HEART), [])
    maybeShixiRecord(s, ly, trick('sx-2', TrickCardName.IRON_CHAIN, CardSuit.SPADE), [1])
    maybeShixiRecord(s, ly, trick('sx-3', TrickCardName.BORROW_SWORD, CardSuit.CLUB), [1])
    maybeShixiRecord(s, ly, trick('sx-4', TrickCardName.BORROW_SWORD, CardSuit.CLUB), [1, 2])
    maybeShixiRecord(s, ly, trick('sx-5', TrickCardName.DISMANTLE, CardSuit.DIAMOND), [1, 2])
    const recs = ly.shixiRecords ?? []
    check('拾昔：记录无中生有/双目标借刀杀人，不记录铁索、单目标借刀与双目标过河拆桥',
        recs.length === 2 && recs.some(r => r.suit === String(CardSuit.HEART) && r.name === 'draw_two')
        && recs.some(r => r.suit === String(CardSuit.CLUB) && r.name === 'borrow_sword'),
        recs)
}
{
    // 借刀杀人：先选持武器者，再选被杀者；弃同花色牌并进入完整用牌流程（有反无懈窗口/借刀响应）
    const s = build(['luyusheng_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9823)
    const ly = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 823
    s.pendingResponseQueue = []
    s.discard = []
    for (const g of s.generals) { g.hand = []; g.equip = {} }
    s.generals[0].equip = { weapon: eq('sx-holder-w', EquipSlot.WEAPON, 5) }
    ly.hand = [
        card('sx-c1', BasicCardName.DODGE, CardSuit.CLUB, 2),
        card('sx-c2', BasicCardName.PEACH, CardSuit.CLUB, 5),
        card('sx-h1', BasicCardName.ATTACK, CardSuit.HEART, 7),
    ]
    ly.shixiRecords = [{ suit: String(CardSuit.CLUB), name: TrickCardName.BORROW_SWORD }]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'luyusheng_zu_shixi' } as any)
    const first = findPending(s, 'luyusheng_zu_shixi')
    check('拾昔：选择要视为使用的记录牌', !!first, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'shixi_club' } as any)
    const holderAsk = findPending(s, 'luyusheng_zu_shixi_target') as any
    check('拾昔：借刀杀人第一步只询问持武器角色',
        !!holderAsk && JSON.stringify(holderAsk.context?.candidateIndices) === JSON.stringify([0]),
        { ctx: holderAsk?.context, queue: queue(s) })
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const victimAsk = findPending(s, 'luyusheng_zu_shixi_borrow_victim') as any
    check('拾昔：借刀杀人第二步询问被要求出杀的角色',
        !!victimAsk && (victimAsk.context?.candidateIndices ?? []).includes(1)
        && !(victimAsk.context?.candidateIndices ?? []).includes(0),
        { ctx: victimAsk?.context, queue: queue(s) })
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    check('拾昔：弃置同花色的全部手牌并记录视为使用借刀杀人',
        ly.hand.length === 1 && ly.hand[0].id === 'sx-h1'
        && s.discard.some(c => c.id === 'sx-c1') && s.discard.some(c => c.id === 'sx-c2')
        && (s.log ?? []).some((l: any) => String(l?.text ?? l).includes('【拾昔】'))
        && (s.log ?? []).some((l: any) => String(l?.text ?? l).includes('【借刀杀人】')),
        { hand: ly.hand.map(c => c.id), discard: s.discard.map(c => c.id), log: (s.log ?? []).slice(-5).map((l: any) => String(l?.text ?? l)) })
    check('拾昔：视为使用的锦囊进入反无懈窗口',
        !!s.negateWindow, { negate: !!s.negateWindow, queue: queue(s) })
    negateWindowTimeout(s)
    check('拾昔：反无懈结束后进入借刀杀人出杀响应',
        s.pendingResponseQueue.some(p => p.type === ResponseType.BORROW_SWORD_RESPONSE), queue(s))
}

// ── 款曲 / 暗流（族陆昙） ──
{
    const s = build(['lutan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9824)
    const lt = s.generals[3]
    s.turnSerial = 824
    s.pendingResponseQueue = []
    lt.hp = lt.maxHp
    lt.kuquTurn = undefined
    maybeLutanKuquStart(s, lt)
    const fullAsk = findPending(s, 'lutan_zu_kuqu') as any
    const fullActs = (fullAsk?.context?.options ?? []).map((o: any) => o.action)
    check('款曲：满体力时隐藏所有含回复体力项的组合',
        !!fullAsk && fullActs.length > 0 && fullActs.every((a: string) => !a.includes('3'))
        && fullActs.includes('12') && fullActs.includes('1') && fullActs.includes('2'),
        fullActs)
    s.pendingResponseQueue = []
    lt.hp = lt.maxHp - 1
    lt.kuquTurn = undefined
    maybeLutanKuquStart(s, lt)
    const hurtAsk = findPending(s, 'lutan_zu_kuqu') as any
    const hurtActs = (hurtAsk?.context?.options ?? []).map((o: any) => o.action)
    check('款曲：受伤时可选择含回复体力的项',
        !!hurtAsk && hurtActs.includes('13') && hurtActs.includes('23') && hurtActs.includes('3'), hurtActs)
}
{
    // 项 1 由执行者自选：候选含手牌+装备，可选装备，0 张也合法
    const s = build(['lutan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9825)
    const lt = s.generals[3]
    s.turnSerial = 825
    s.pendingResponseQueue = []
    lt.hp = lt.maxHp - 1
    lt.kuquTurn = undefined
    lt.hand = [
        card('kq-h1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('kq-h2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('kq-h3', BasicCardName.PEACH, CardSuit.CLUB, 4),
    ]
    lt.equip = { weapon: eq('kq-eq1') }
    maybeLutanKuquStart(s, lt)
    handleRespond(s, HUMAN_PLAYER_ID, { action: '13' } as any)
    const discAsk = findPending(s, 'lutan_zu_kuqu_discard') as any
    const cands = discAsk?.context?.candidateCardIds ?? []
    check('款曲：项1弃牌询问候选含手牌与装备牌，且由执行者自选',
        !!discAsk && cands.includes('kq-eq1') && cands.includes('kq-h1') && cands.includes('kq-h2')
        && Number(discAsk.context?.maxCount) === 2,
        { ctx: discAsk?.context, queue: queue(s) })
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['kq-eq1', 'kq-h2'] } as any)
    check('款曲：自选弃置装备与手牌成功，随后执行项3回复体力',
        !lt.equip.weapon && !lt.hand.some(c => c.id === 'kq-h2') && lt.hp === lt.maxHp,
        { equip: lt.equip?.weapon?.id, hand: lt.hand.map(c => c.id), hp: lt.hp })
}
{
    // 手牌=体力 → 选一名其他角色获得其一张牌，令其执行剩余项
    const s = build(['lutan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9826)
    const lt = s.generals[3]
    const target = s.generals[0]
    s.turnSerial = 826
    s.pendingResponseQueue = []
    lt.hp = 2
    lt.kuquTurn = undefined
    lt.hand = [
        card('kq-t1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('kq-t2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('kq-t3', BasicCardName.PEACH, CardSuit.CLUB, 4),
    ]
    target.hand = [card('kq-tgt', BasicCardName.DODGE, CardSuit.DIAMOND, 6)]
    target.hp = target.maxHp
    maybeLutanKuquStart(s, lt)
    handleRespond(s, HUMAN_PLAYER_ID, { action: '13' } as any)
    const discAsk = findPending(s, 'lutan_zu_kuqu_discard')
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [] } as any)
    const tgtAsk = findPending(s, 'lutan_zu_kuqu_target') as any
    check('款曲：选择 0 张弃牌合法，执行项3后手牌=体力，询问获得牌的目标',
        !!discAsk && !!tgtAsk && (tgtAsk.context?.candidateIndices ?? []).includes(0),
        { queue: queue(s), ctx: tgtAsk?.context })
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const stealAsk = findPending(s, 'lutan_zu_kuqu_pick') as any
    check('款曲：由发动者选择获得目标的一张牌',
        !!stealAsk && JSON.stringify(stealAsk.context?.candidateCardIds) === JSON.stringify(['kq-tgt']),
        { ctx: stealAsk?.context, queue: queue(s) })
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['kq-tgt'] } as any)
    check('款曲：获得目标牌后令其执行剩余项（项2受到1点伤害）',
        lt.hand.some(c => c.id === 'kq-tgt') && !target.hand.some(c => c.id === 'kq-tgt')
        && target.hp === target.maxHp - 1,
        { hand: lt.hand.map(c => c.id), targetHp: target.hp, log: (s.log ?? []).slice(-5).map((l: any) => String(l?.text ?? l)) })
}
{
    // 暗流：X=5 但只有 1 个可弃牌角色 → 实际只能选 1 人，摸牌仍按原始 X=5；同回合可再次触发
    const s = build(['lutan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9827)
    const lt = s.generals[3]
    s.turnSerial = 827
    s.pendingResponseQueue = []
    for (const g of s.generals) { g.hand = []; g.equip = {} }
    s.deck = Array.from({ length: 12 }, (_, i) => card(`al-d${i}`, BasicCardName.PEACH, CardSuit.HEART, 4))
    s.generals[0].equip = { weapon: eq('al-eq0') }
    dealDamage(s, s.generals[1], lt, 1)
    const ask = findPending(s, 'lutan_zu_anliu_target') as any
    check('暗流：同手牌数角色数为 5 而候选仅 1 人时仍记原始 X=5、maxPicks=1',
        !!ask && Number(ask.context?.lutan_zu_anliu_x) === 5 && Number(ask.context?.maxPicks) === 1
        && JSON.stringify(ask.context?.candidateIndices) === JSON.stringify([0]),
        { ctx: ask?.context, queue: queue(s) })
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    const discAsk = findPending(s, 'lutan_zu_anliu_target_discard')
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['al-eq0'] } as any)
    check('暗流：目标弃牌后发动者按原始 X 摸 5 张（不按实际弃牌人数缩水）',
        !!discAsk && lt.hand.length === 5 && !s.generals[0].equip.weapon,
        { hand: lt.hand.length, queue: queue(s), log: (s.log ?? []).slice(-3).map((l: any) => String(l?.text ?? l)) })
    // 同回合第二次受到伤害仍可触发
    s.pendingResponseQueue = []
    for (const g of s.generals) { g.hand = []; g.equip = {} }
    s.generals[0].hand = [card('al-again', BasicCardName.DODGE, CardSuit.HEART, 2)]
    dealDamage(s, s.generals[1], lt, 1)
    check('暗流：同一回合受到第二次伤害仍可再次发动', !!findPending(s, 'lutan_zu_anliu_target'), queue(s))
}

// ── AI 分支 ──
{
    // 探锋目标：装备少 → 手牌少 → 血低
    const s = build(['sunquan', 'huatuo', 'zhenji'], ['lujing_zu', 'zhangfei', 'machao'], 9830)
    const g3 = s.generals[3], g4 = s.generals[4], g5 = s.generals[5]
    g3.equip = { weapon: eq('tf-ai-w3'), armor: eq('tf-ai-a3', EquipSlot.ARMOR) }
    g3.hand = [card('tf-ai-31', BasicCardName.DODGE, CardSuit.HEART, 2)]
    g4.equip = { weapon: eq('tf-ai-w4') }
    g4.hand = [card('tf-ai-41', BasicCardName.DODGE, CardSuit.HEART, 2), card('tf-ai-42', BasicCardName.PEACH, CardSuit.HEART, 3)]
    g5.equip = { weapon: eq('tf-ai-w5') }
    g5.hand = [card('tf-ai-51', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const pay: any = {}
    respondChooseTarget(s, AI_PLAYER_ID,
        { skillId: 'lujing_zu_tanfeng_target', candidateIndices: [3, 4, 5] } as any, 0, pay)
    check('探锋 AI：优先装备少的敌人，同装备数优先手牌少', pay.targetIndex === 5, pay)
}
{
    // 孤城目标：自身最大点 ≥10 挑牌少点小的敌人；<10 挑牌多点大的敌人
    const s = build(['sunquan', 'huatuo', 'zhenji'], ['lukang_zu', 'zhangfei', 'machao'], 9831)
    const lk = s.generals[0]
    s.generals[3].hand = [card('gk-a3', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    s.generals[4].hand = [card('gk-a41', BasicCardName.ATTACK, CardSuit.SPADE, 9), card('gk-a42', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.generals[5].hand = [
        card('gk-a51', BasicCardName.ATTACK, CardSuit.SPADE, 8), card('gk-a52', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('gk-a53', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    lk.hand = [card('gk-big', BasicCardName.ATTACK, CardSuit.SPADE, 12)]
    const high: any = {}
    respondChooseTarget(s, AI_PLAYER_ID,
        { skillId: 'lukang_zu_gucheng_target', candidateIndices: [3, 4, 5] } as any, 0, high)
    lk.hand = [card('gk-small', BasicCardName.ATTACK, CardSuit.HEART, 3)]
    const low: any = {}
    respondChooseTarget(s, AI_PLAYER_ID,
        { skillId: 'lukang_zu_gucheng_target', candidateIndices: [3, 4, 5] } as any, 0, low)
    check('孤城 AI：自身大点≥10 挑牌少的敌人，点数不大时挑牌多的敌人',
        high.targetIndex === 3 && low.targetIndex === 5, { high: high.targetIndex, low: low.targetIndex })
}
{
    // 款曲目标 / 暗流目标
    const s = build(['sunquan', 'huatuo', 'zhenji'], ['lutan_zu', 'zhangfei', 'machao'], 9832)
    s.generals[1].hand = Array.from({ length: 5 }, (_, i) => card(`kq-ally-${i}`, BasicCardName.DODGE, CardSuit.HEART, 2))
    s.generals[2].hand = []
    s.generals[3].hand = [card('kq-e3', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.generals[4].hand = Array.from({ length: 3 }, (_, i) => card(`kq-e4-${i}`, BasicCardName.DODGE, CardSuit.HEART, 2))
    s.generals[4].equip = { weapon: eq('kq-e4w') }
    s.generals[5].hand = [card('kq-e5', BasicCardName.ATTACK, CardSuit.SPADE, 6)]
    const kq: any = {}
    respondChooseTarget(s, AI_PLAYER_ID,
        { skillId: 'lutan_zu_kuqu_target', candidateIndices: [1, 2, 3, 4, 5] } as any, 0, kq)
    check('款曲 AI：优先选敌人，并挑手牌+装备最多的敌人', kq.targetIndex === 4, kq)

    const alPay: any = {}
    respondChooseTarget(s, AI_PLAYER_ID,
        { skillId: 'lutan_zu_anliu_target', candidateIndices: [1, 2, 3, 4, 5], maxPicks: 2 } as any, 0, alPay)
    check('暗流 AI：只选敌人并按手牌少优先（同手牌数血少优先）、最多选 maxPicks 名',
        Array.isArray(alPay.targetIndices) && alPay.targetIndices.length === 2
        && alPay.targetIndices.every((i: number) => i >= 3)
        && JSON.stringify(alPay.targetIndices) === JSON.stringify([5, 3]),
        alPay)
    const alDecline: any = {}
    respondChooseTarget(s, AI_PLAYER_ID,
        { skillId: 'lutan_zu_anliu_target', candidateIndices: [1, 2], maxPicks: 2 } as any, 0, alDecline)
    check('暗流 AI：没有敌人可选时放弃', alDecline.action === 'decline', alDecline)
}
{
    // 绝围 / 拾昔 / 款曲 确认选项
    const s = build(['sunquan', 'huatuo', 'zhenji'], ['lujing_zu', 'zhangfei', 'machao'], 9833)
    const self = s.generals[0]
    self.hp = 2
    const jwLow: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'lujing_zu_juewei', lujing_zu_juewei_incoming: true,
        options: [{ action: 'recast', label: '重铸' }, { action: 'void', label: '无效' }],
    } as any, 0, jwLow)
    self.hp = 3
    const jwHigh: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'lujing_zu_juewei', lujing_zu_juewei_incoming: true,
        options: [{ action: 'recast', label: '重铸' }, { action: 'void', label: '无效' }],
    } as any, 0, jwHigh)
    const jwOwn: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'lujing_zu_juewei', lujing_zu_juewei_incoming: false,
        options: [{ action: 'recast', label: '重铸' }, { action: 'void', label: '无效' }],
    } as any, 0, jwOwn)
    check('绝围 AI：受动且残血选无效，血量健康或自己用牌时选重铸',
        jwLow.action === 'void' && jwHigh.action === 'recast' && jwOwn.action === 'recast',
        { jwLow, jwHigh, jwOwn })

    const sy = build(['sunquan', 'huatuo', 'zhenji'], ['luyusheng_zu', 'zhangfei', 'machao'], 9834)
    const ly = sy.generals[0]
    ly.hand = [card('sx-ai-h', BasicCardName.DODGE, CardSuit.HEART, 2), card('sx-ai-c', BasicCardName.DODGE, CardSuit.CLUB, 3)]
    ly.shixiRecords = [{ suit: String(CardSuit.HEART), name: 'draw_two' }, { suit: String(CardSuit.CLUB), name: 'borrow_sword' }]
    const sxPay: any = {}
    respondSkillActivateConfirm(sy, AI_PLAYER_ID, {
        skillId: 'luyusheng_zu_shixi',
        options: [{ action: 'shixi_heart', label: '♥无中生有' }, { action: 'shixi_club', label: '♣借刀杀人' }],
    } as any, 0, sxPay)
    check('拾昔 AI：同成本优先高价值锦囊（无中生有优于借刀杀人）', sxPay.action === 'shixi_heart', sxPay)

    const kq = build(['sunquan', 'huatuo', 'zhenji'], ['lutan_zu', 'zhangfei', 'machao'], 9835)
    const lt = kq.generals[0]
    lt.hp = 2
    lt.maxHp = 3
    lt.hand = Array.from({ length: 3 }, (_, i) => card(`kq-ai-${i}`, BasicCardName.DODGE, CardSuit.HEART, 2))
    const kqPay: any = {}
    respondSkillActivateConfirm(kq, AI_PLAYER_ID, {
        skillId: 'lutan_zu_kuqu',
        options: ['12', '13', '23', '1', '2', '3', 'decline'].map(a => ({ action: a, label: a })),
    } as any, 0, kqPay)
    check('款曲 AI：手牌已等于回复后体力时优先选「回复体力」把弃牌与伤害两项都转嫁给目标',
        kqPay.action === '3', kqPay)
}
{
    // 坚白② AI 选牌 / 款曲弃牌 AI
    const s = build(['sunquan', 'huatuo', 'zhenji'], ['luyusheng_zu', 'zhangfei', 'machao'], 9836)
    const ly = s.generals[0]
    ly.hand = [
        card('jb-ai-a', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('jb-ai-b', BasicCardName.PEACH, CardSuit.CLUB, 3),
        card('jb-ai-c', BasicCardName.ATTACK, CardSuit.SPADE, 4),
    ]
    ly.jianbaiKept = { 'jb-ai-a': 0, 'jb-ai-b': 2, 'jb-ai-c': 1 }
    const jbPay: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'luyusheng_zu_jianbai_end_card',
        candidateCardIds: ['jb-ai-a', 'jb-ai-b', 'jb-ai-c'],
    } as any, 0, jbPay)
    check('坚白② AI：优先交出本回合被保留次数最多的牌', jbPay.cardIds?.[0] === 'jb-ai-b', jbPay)

    const kq = build(['sunquan', 'huatuo', 'zhenji'], ['lutan_zu', 'zhangfei', 'machao'], 9837)
    const lt = kq.generals[0]
    lt.hp = 2
    lt.maxHp = 3
    lt.hand = [
        card('kqd-a', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('kqd-b', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('kqd-c', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    const selfDisc: any = {}
    respondSkillPickCard(kq, AI_PLAYER_ID, {
        skillId: 'lutan_zu_kuqu_discard',
        lutan_zu_kuqu_chain_owner: 0,
        lutan_zu_kuqu_chain_rest: [],
        candidateCardIds: ['kqd-a', 'kqd-b', 'kqd-c'],
    } as any, 0, selfDisc)
    const tgtDisc: any = {}
    respondSkillPickCard(kq, AI_PLAYER_ID, {
        skillId: 'lutan_zu_kuqu_discard',
        lutan_zu_kuqu_chain_owner: 1,
        lutan_zu_kuqu_chain_rest: [],
        candidateCardIds: ['kqd-a', 'kqd-b', 'kqd-c'],
    } as any, 0, tgtDisc)
    check('款曲 AI：自己执行时按「手牌→体力」差额弃 1 张，被迫弃牌时弃最低价值至多 2 张',
        (selfDisc.cardIds ?? []).length === 1 && (tgtDisc.cardIds ?? []).length === 2,
        { self: selfDisc.cardIds, tgt: tgtDisc.cardIds })
}
{
    // 探锋 AI 报价：1 血无【闪】且最佳目标手牌≥2 时不报价；有【闪】时照常报价
    const s = build(['sunquan', 'huatuo', 'zhenji'], ['lujing_zu', 'zhangfei', 'machao'], 9838)
    const lj = s.generals[0]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.attackUsedThisTurn = 0
    lj.hasActed = false
    lj.hp = 1
    lj.hand = []
    lj.equip = { weapon: eq('tf-ai-range', EquipSlot.WEAPON, 5) }
    for (const i of [3, 4, 5]) {
        s.generals[i].hand = [
            card(`tf-ai-x${i}a`, BasicCardName.DODGE, CardSuit.HEART, 2),
            card(`tf-ai-x${i}b`, BasicCardName.PEACH, CardSuit.HEART, 3),
        ]
    }
    const keysWithoutDodge = (listPlayOptions(s, AI_PLAYER_ID) as any[]).map(o => o.key)
    lj.hand = [card('tf-ai-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const keysWithDodge = (listPlayOptions(s, AI_PLAYER_ID) as any[]).map(o => o.key)
    check('探锋 AI 报价：1血无闪且目标手牌≥2 时不报价，有闪时正常报价',
        !keysWithoutDodge.includes('skill:lujing_zu_tanfeng') && keysWithDodge.includes('skill:lujing_zu_tanfeng'),
        { without: keysWithoutDodge, with: keysWithDodge })
}

finishChecks('族陆氏攻略内化')