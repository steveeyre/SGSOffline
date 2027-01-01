/**
 * 技能实现：皇甫嵩 / 董白 / 谋孟获 / 高定 / 孙资刘放 / 李异谢旌 / 留赞。
 *
 * 覆盖每个技能至少一条断言；口径见各技能包文件头（含与原文的差异）：
 *   焰靖的阶段跳过、奋钺的形态切换、连诛的交牌与目标选择、黠慧的手牌上限与“黠慧”锁定、
 *   击虚的交换与摸牌、再砺的【杀】转移、叛探的双条件与变更势力、蛮异的三选一与背水、
 *   勤慎的缺失花色数、伪谠的牌堆底交换、斗阵的黑红转化、奋音的花色去重、力激的次数上限。
 */
import {
    BasicCardName, CardCategory, CardSuit, GameState, ResponseType, TurnPhase, TrickCardName,
} from 'sgsoffline-shared'
import { handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { negateWindowTimeout } from '../../src/engine/game-actions'
import { getHandLimit } from '../../src/engine/game-state'
import { cardNameLength } from '../../src/engine/card-name-length'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { markCentralCard } from '../../src/engine/game-actions/base'
import {
    getGeneralName,
} from '../../src/engine/generals'
import {
    maybeFenyueTurnEnd, maybeYanjingPrep, yanjingPhaseSkips,
} from '../../src/engine/game-actions/huangfusong-skills'
import {
    maybeXiahuiTurnEnd, xiahuiBlocksCard,
} from '../../src/engine/game-actions/dongbai-skills'
import { maybeManyiEnd, noteGaodingTurnStart } from '../../src/engine/game-actions/gaoding-skills'
import { maybeQinshenDiscardEnd, maybeWeidangEnd } from '../../src/engine/game-actions/sunziliufang-skills'
import { finishDiscardPhaseTail } from '../../src/engine/turn-discard-phase'
import { maybeFenyinDraw } from '../../src/engine/game-actions/liuzan-skills'
import {
    continueYangyiQueues, maybeXiaanDebtEnd, maybeXiaanEnd, DINGCUO, XIAAN,
} from '../../src/engine/game-actions/yangyi-skills'
import { dealDamage } from '../../src/engine/game-actions/damage'
import { pendingCtx } from '../../src/engine/pending-context'
import { slashConversionFor } from '../../src/engine/game-actions/legal-gates'
import { handleDiscard } from '../../src/engine/turn-discard-phase'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

const YANJING = 'huangfusong_yanjing'
const FENYUE = 'huangfusong_fenyue'
const LIANZHU = 'dongbai_lianzhu'
const JIXU = 'menghuo_mou_jixu'
const ZAILI = 'menghuo_mou_zaili'
const PANTAN = 'gaoding_pantan'
const MANYI = 'gaoding_manyi'
const QINSHEN = 'sunziliufang_qinshen'
const WEIDANG = 'sunziliufang_weidang'
const LIJI = 'liuzan_liji'

/** 用一堆【闪】把牌堆撑起来，避免摸牌时牌堆空 */
function fillDeck(s: GameState, n = 12, suit: CardSuit = CardSuit.HEART): void {
    s.deck = Array.from({ length: n }, (_, i) => card(`dk${i}`, BasicCardName.DODGE, suit, (i % 9) + 1))
}

// ─────────────────────────────────────────────────────────────
console.log('[焰靖：火焰伤害 + 双方阶段跳过]')
{
    const s = build(['huangfusong', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 1701)
    const hfs = s.generals[3]
    const target = s.generals[0]
    s.turnSerial = 1
    s.turnPhase = TurnPhase.TURN_START
    target.hp = 3
    check('焰靖：准备阶段会询问', maybeYanjingPrep(s, hfs), queue(s))
    check('焰靖：先问是否发动', !!findPending(s, YANJING), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'yanjing' } as any)
    check('焰靖：确认后再选目标', !!findPending(s, `${YANJING}_target`), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    check('焰靖：造成 1 点伤害', target.hp === 2, `${target.hp}`)
    check('焰靖：X 取目标体力值（自身跳过数记录）', hfs.yanjingSelfSkip === 2, hfs.yanjingSelfSkip)
    check('焰靖：目标下回合第 X 个阶段记录', target.yanjingSkipAt === 2, target.yanjingSkipAt)
    const skips = yanjingPhaseSkips(s, hfs)
    check('焰靖：自身跳过判定+摸牌，不出牌', skips.judge && skips.draw && !skips.action,
        JSON.stringify(skips))
    check('焰靖：目标那笔不在本回合生效', target.yanjingSkipAt === 2, target.yanjingSkipAt)
    s.turnSerial = 2
    const targetSkips = yanjingPhaseSkips(s, target)
    check('焰靖：目标下回合只跳过第 2 个阶段（摸牌），不连带跳过判定',
        targetSkips.draw && !targetSkips.judge && !targetSkips.action, JSON.stringify(targetSkips))
}

console.log('[奋钺：本回合受伤后阳面摸两张并转阴]')
{
    const s = build(['huangfusong', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 1702)
    const hfs = s.generals[3]
    fillDeck(s, 10)
    s.turnSerial = 5
    s.turnPhase = TurnPhase.TURN_END
    hfs.damageTakenThisTurn = 1
    const before = hfs.hand.length
    maybeFenyueTurnEnd(s)
    check('奋钺：回合结束时会询问', !!findPending(s, FENYUE), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'fenyue' } as any)
    check('奋钺：阳面摸两张牌', hfs.hand.length === before + 2, `${before}→${hfs.hand.length}`)
    check('奋钺：发动后转为阴', hfs.fenyueYang === false, hfs.fenyueYang)
}

console.log('[连诛：交黑牌 → 目标令董白摸两张]')
{
    const s = build(['dongbai', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 1703)
    const db = s.generals[3]
    fillDeck(s, 10)
    s.turnSerial = 3
    s.turnPhase = TurnPhase.ACTION
    const black = card('db-black', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    db.hand = [black]
    const before = db.hand.length
    const use = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: LIANZHU } as any)
    check('连诛：出牌阶段可发动', !use, use)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['db-black'] } as any)
    check('连诛：选牌后问目标', queue(s).some((q: string) => q.includes(LIANZHU)), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    check('连诛：目标拿到那张黑牌', s.generals[0].hand.some((c) => c.id === 'db-black'), '未交出')
    handleRespond(s, AI_PLAYER_ID, { action: 'draw' } as any)
    check('连诛：目标选择令董白摸两张（交出一张、摸两张）', db.hand.length === before + 1, db.hand.map((c) => c.id).join(','))
    check('连诛：本回合目标记录', (db.lianzhuTargets ?? []).includes(0), JSON.stringify(db.lianzhuTargets))
}

console.log('[连诛选项②：目标自己选牌弃置；不足两张强制全弃]')
{
    const s = build(['dongbai', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 1706)
    const db = s.generals[3]
    const target = s.generals[0]
    fillDeck(s, 10)
    s.turnPhase = TurnPhase.ACTION
    db.hand = [card('lz2-black', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    target.hand = [
        card('lz2-a', BasicCardName.ATTACK, CardSuit.CLUB, 1),
        card('lz2-b', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('lz2-c', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: LIANZHU } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['lz2-black'] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'discard' } as any)
    const pick = findPending(s, 'dongbai_lianzhu_discard')
    check('连诛选项②：目标自己弃两张时弹出目标选牌窗口（不再由引擎自动挑牌）',
        !!pick && pick.targetGeneralIndex === 0 && Number((pick.context as any).count) === 2, queue(s))
    if (pick) {
        s.pendingResponseQueue = [pick]
        handleRespond(s, AI_PLAYER_ID, { cardIds: ['lz2-b', 'lz2-c'] } as any)
    }
    check('连诛选项②：目标弃置的是自己选的那两张牌（保留未选牌与收到的黑牌）',
        target.hand.length === 2 && target.hand.some((c) => c.id === 'lz2-a')
        && target.hand.some((c) => c.id === 'lz2-black')
        && !target.hand.some((c) => c.id === 'lz2-b' || c.id === 'lz2-c'),
        target.hand.map((c) => c.id))
}
{
    const s = build(['dongbai', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 1707)
    const db = s.generals[3]
    const target = s.generals[0]
    fillDeck(s, 10)
    s.turnPhase = TurnPhase.ACTION
    db.hand = [card('lz3-black', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    target.hand = [card('lz3-only', BasicCardName.DODGE, CardSuit.HEART, 2)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: LIANZHU } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['lz3-black'] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    const modeAsk = findPending(s, LIANZHU)
    handleRespond(s, AI_PLAYER_ID, { action: 'discard' } as any)
    check('连诛选项②：不足两张时强制弃完可弃牌且不再多问选牌（黠慧黑牌保留）',
        !!modeAsk && target.hand.length === 1 && target.hand[0].id === 'lz3-black'
        && !findPending(s, 'dongbai_lianzhu_discard'),
        { queue: queue(s), hadMode: !!modeAsk, hand: target.hand.map((c) => c.id) })
}

console.log('[黠慧：黑色牌不计手牌上限 + 体力未减时锁定]')
{
    const s = build(['dongbai', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 1704)
    const db = s.generals[3]
    db.hp = 3
    db.maxHp = 3
    db.hand = [
        card('b1', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('b2', BasicCardName.DODGE, CardSuit.CLUB, 2),
        card('r1', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    check('黠慧：黑色牌不计入上限', getHandLimit(db) === 3 + 2, getHandLimit(db))
    const tagged = card('xh', BasicCardName.ATTACK, CardSuit.SPADE, 5, CardCategory.BASIC, {
        xiahuiTagged: true, xiahuiHp: 3,
    })
    const holder = s.generals[0]
    holder.hp = 3
    check('黠慧：体力未减时不能用', xiahuiBlocksCard(holder, tagged) === true)
    holder.hp = 2
    check('黠慧：体力减少后解锁', xiahuiBlocksCard(holder, tagged) === false)
    check('黠慧：解锁后清标记', tagged.xiahuiTagged === false, tagged.xiahuiTagged)
}

console.log('[黠慧：打出与弃置也受“体力值减少前”锁定]')
{
    const s = build(['caocao', 'sunquan', 'huatuo'], ['dongbai', 'guojia', 'zhenji'], 1717)
    const holder = s.generals[0]
    holder.hp = 3
    holder.maxHp = 4
    const taggedDodge = card('xh-dodge', BasicCardName.DODGE, CardSuit.HEART, 2, CardCategory.BASIC, {
        xiahuiTagged: true, xiahuiHp: 3,
    })
    holder.hand = [taggedDodge]
    s.pendingResponseQueue.push({
        type: ResponseType.DODGE,
        targetGeneralIndex: 0,
        context: { attackerGeneralIndex: 3, attackCard: card('atk', BasicCardName.ATTACK, CardSuit.SPADE, 8) },
    } as any)
    const play = handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'xh-dodge' } as any)
    check('黠慧：体力未减时不能打出', !!play && 'error' in play, play)
    s.pendingResponseQueue.length = 0
    // 弃牌阶段：带标记的牌不能作为弃置选择
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.DISCARD
    holder.hand = [taggedDodge, card('p1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const discard = handleDiscard(s, HUMAN_PLAYER_ID, ['xh-dodge'])
    check('黠慧：体力未减时不能弃置', !!discard && 'error' in discard, discard)
    // 带标牌既然不许弃置，就不能计入弃牌阶段的超量要求，否则「必须弃、又不许弃」会卡死
    const limitWithTag = getHandLimit(holder)
    taggedDodge.xiahuiTagged = false
    const limitWithoutTag = getHandLimit(holder)
    taggedDodge.xiahuiTagged = true
    check('黠慧：带标牌不计入弃牌要求', limitWithTag === limitWithoutTag + 1, `${limitWithTag}/${limitWithoutTag}`)
    // 体力减少后同一张牌三条路都解锁
    holder.hp = 2
    check('黠慧：体力减少后标记解除', xiahuiBlocksCard(holder, taggedDodge) === false, taggedDodge.xiahuiTagged)
}

console.log('[黠慧②：本回合“黠慧”牌减少时询问连诛]')
{
    const s = build(['dongbai', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 1705)
    const db = s.generals[3]
    s.turnSerial = 9
    s.turnPhase = TurnPhase.TURN_END
    db.hand = [card('db2', BasicCardName.ATTACK, CardSuit.CLUB, 4)]
    const other = s.generals[0]
    other.hand = [card('x1', BasicCardName.DODGE, CardSuit.HEART, 5)]
    s.xiahuiHandBase = { '0': 1 }
    maybeXiahuiTurnEnd(s)
    check('黠慧②：有“黠慧”牌减少时询问', !!findPending(s, `${LIANZHU}_free`), queue(s))
}

console.log('[击虚：观看并交换后摸两张]')
{
    const s = build(['menghuo_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 1706)
    const mh = s.generals[3]
    const target = s.generals[0]
    fillDeck(s, 12)
    s.turnSerial = 7
    s.turnPhase = TurnPhase.ACTION
    mh.hand = [
        card('jx-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jx-own', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    target.hand = [card('jx-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 6)]
    // 使用伤害牌时被拦截：先看目标手牌、再交换
    const use = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jx-slash', targetIndices: [0] })
    check('击虚：使用伤害牌时进入选目标', !use && !!findPending(s, `${JIXU}_target`),
        use ?? findPending(s, `${JIXU}_target`)?.type)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    check('击虚：看牌后进入交换选自己的牌', !!findPending(s, `${JIXU}_swap`), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['jx-own'] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['jx-dodge'] } as any)
    check('击虚：换到了目标的【闪】', mh.hand.some((c) => c.id === 'jx-dodge'), mh.hand.map((c) => c.id).join(','))
    check('击虚：交换牌能响应【杀】时摸两张', mh.hand.length >= 3, mh.hand.length)
    check('击虚：消耗本回合次数', mh.jixuTurn === 7, mh.jixuTurn)
}

console.log('[击虚：群体伤害牌（南蛮入侵）按全体结算，不因「只指定一个目标」被拒]')
{
    const s = build(['menghuo_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 1718)
    const mh = s.generals[3]
    const target = s.generals[0]
    fillDeck(s, 12)
    s.turnSerial = 18
    s.turnPhase = TurnPhase.ACTION
    mh.hand = [
        card('jx-aoe', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK),
        card('jx-own2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    target.hand = [card('jx-slash2', BasicCardName.ATTACK, CardSuit.CLUB, 6)]
    const use = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jx-aoe', targetIndices: [] })
    check('击虚·南蛮：使用群体伤害牌时进入选目标', !use && !!findPending(s, `${JIXU}_target`),
        use ?? queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['jx-own2'] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['jx-slash2'] } as any)
    check('击虚·南蛮：按群体结算（没有被判目标无效）',
        mh.jixuDamageCardId === 'jx-aoe', mh.jixuDamageCardId)
    const aoeAsks = s.pendingResponseQueue.filter((p) => p.type === ResponseType.AOE_ATTACK).length
    check('击虚·南蛮：向所有其他角色发起响应',
        aoeAsks === s.generals.filter((g) => g.alive && g !== mh).length, `${aoeAsks} / ${queue(s)}`)
}

console.log('[击虚：伤害牌造成伤害后转决斗，可选多张牌（count=手牌数）]')
{
    const s = build(['menghuo_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 1719)
    const mh = s.generals[3]
    s.turnSerial = 19
    s.turnPhase = TurnPhase.ACTION
    mh.hand = [
        card('jx-d1', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('jx-d2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    mh.jixuDamageDone = true
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: `${JIXU}_duel`, skillName: '击虚' },
    } as never]
    handleRespond(s, mh.playerId, { action: 'jixu_duel' } as any)
    const duelPick = findPending(s, `${JIXU}_duel_pick`)
    check('击虚：若干张≥1，且可选上限为全部手牌（count=2）',
        !!duelPick && (duelPick.context as any)?.count === 2
        && (duelPick.context as any)?.minCount === 1 && (duelPick.context as any)?.mandatory === true,
        { count: (duelPick?.context as any)?.count, min: (duelPick?.context as any)?.minCount })
}

console.log('[再砺：弃牌堆【杀】数等于已损体力时转移并重置击虚]')
{
    const s = build(['menghuo_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 1707)
    const mh = s.generals[3]
    s.turnSerial = 8
    s.turnPhase = TurnPhase.ACTION
    s.turnDiscardBaseline = []
    mh.hp = mh.maxHp - 1
    mh.jixuTurn = 8
    const slash = card('zj-slash', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    s.discard = [slash]
    markCentralCard(s, slash)
    const use = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: ZAILI } as any)
    check('再砺：条件满足时可发动', !use, use)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [1] } as any)
    check('再砺：【杀】交到了目标手里', s.generals[1].hand.some((c) => c.id === 'zj-slash'), '未转移')
    check('再砺：弃牌堆不再有那张【杀】', !s.discard.some((c) => c.id === 'zj-slash'), '仍在弃牌堆')
    check('再砺：击虚视为未发动过', mh.jixuTurn === undefined, mh.jixuTurn)
}

console.log('[叛探：同名牌 + 伤害牌 → 摸一张、视为决斗、变更势力]')
{
    const s = build(['gaoding', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 1708)
    const gd = s.generals[3]
    const target = s.generals[0]
    fillDeck(s, 12)
    s.turnSerial = 4
    s.turnPhase = TurnPhase.ACTION
    gd.hand = [card('pt-card', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    target.hand = [card('pt-foe', BasicCardName.ATTACK, CardSuit.HEART, 9)]
    const before = gd.hand.length
    const use = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: PANTAN } as any)
    check('叛探：出牌阶段可发动', !use, use)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['pt-card'] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    check('叛探：伤害牌 → 摸一张', gd.hand.length === before - 1 + 1, `${before}→${gd.hand.length}`)
    check('叛探：两条件都满足 → 变更势力（群→魏）', gd.kingdomOverride === 'wei', gd.kingdomOverride)
}

console.log('[蛮异：背水两项都执行并禁回原势力]')
{
    const s = build(['gaoding', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 1709)
    const gd = s.generals[3]
    const target = s.generals[0]
    s.turnSerial = 11
    s.turnPhase = TurnPhase.TURN_END
    gd.gaodingTurnStartKingdom = 'qun'
    gd.kingdomOverride = 'wei'
    target.hp = 5
    target.maxHp = 5
    const before = target.hp
    maybeManyiEnd(s, gd)
    const pend = findPending(s, MANYI)
    check('蛮异：结束阶段三选一（含背水）', !!pend, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'both' } as any)
    check('蛮异：背水记下禁回势力', gd.gaodingNoRevert === 'qun', gd.gaodingNoRevert)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    check('蛮异：对同势力角色造成 1 点伤害', target.hp === before - 1, `${before}→${target.hp}`)
    check('蛮异：背水第二项继续问摸牌', !!findPending(s, `${MANYI}_draw`), queue(s))
}

console.log('[勤慎：按本回合缺失花色摸牌]')
{
    const s = build(['sunziliufang', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 1710)
    const szlf = s.generals[3]
    fillDeck(s, 10)
    s.turnSerial = 12
    s.turnPhase = TurnPhase.TURN_END
    s.turnDiscardBaseline = []
    s.discard = [card('qs-h', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.discard.forEach((c) => markCentralCard(s, c))
    const before = szlf.hand.length
    finishDiscardPhaseTail(s)
    check('勤慎：由弃牌阶段收尾（而非结束阶段开头）触发询问', !!findPending(s, QINSHEN), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'qinshen' } as any)
    check('勤慎：缺失 3 种花色 → 摸三张', szlf.hand.length === before + 3, `${before}→${szlf.hand.length}`)
    // 结束阶段开头不再重复询问
    check('勤慎：弃牌收尾后已记录本回合，不重复询问',
        szlf.qinshenTurn === 12 && !findPending(s, QINSHEN), String(szlf.qinshenTurn))
}

console.log('[伪谠：置牌堆底后获得同字数牌]')
{
    const s = build(['sunziliufang', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 1711)
    const szlf = s.generals[3]
    s.turnSerial = 13
    s.turnPhase = TurnPhase.TURN_END
    s.turnDiscardBaseline = []
    s.discard = [card('wd-h', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.discard.forEach((c) => markCentralCard(s, c))
    // 字数 3：青釭剑；牌堆里放一张同字数装备
    const own = card('wd-own', 'qinggang_sword', CardSuit.SPADE, 1, CardCategory.EQUIPMENT)
    szlf.hand = [own]
    s.deck = [card('wd-deck', 'eight_trigrams', CardSuit.CLUB, 2, CardCategory.EQUIPMENT)]
    maybeWeidangEnd(s, s.generals[0])
    check('伪谠：其他角色结束阶段会询问', !!findPending(s, `${WEIDANG}_pick`), queue(s))
    check('伪谠：候选是字数为 X 的牌', cardNameLength(own) === 3, cardNameLength(own))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['wd-own'] } as any)
    check('伪谠：置入牌堆底', s.deck.some((c) => c.id === 'wd-own'), s.deck.map((c) => c.id).join(','))
    check('伪谠：获得同字数的牌', szlf.hand.some((c) => c.id === 'wd-deck'), szlf.hand.map((c) => c.id).join(','))
}

console.log('[斗阵：不能把牌压到自己身上]')
{
    // 阳面把黑基本牌接管成【决斗】，AI 的「喝酒」若被这样接管就会变成「决斗自己」（目标无效）。
    const s = build(['liyixiejing', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 1714)
    const ly = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    ly.douzhenYang = true
    ly.hand = [card('dz-wine', BasicCardName.WINE, CardSuit.SPADE, 3)]
    const self = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dz-wine', targetIndices: [3] } as any)
    check('斗阵：阳面不能对自己用黑基本牌', !!self && 'error' in self, self)
}

console.log('[斗阵：阳面黑牌当决斗并拿目标一张牌]')
{
    const s = build(['liyixiejing', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 1712)
    const ly = s.generals[3]
    const target = s.generals[0]
    s.turnSerial = 14
    s.turnPhase = TurnPhase.ACTION
    target.hand = [card('dz-foe', BasicCardName.PEACH, CardSuit.HEART, 4)]
    ly.hand = [card('dz-black', BasicCardName.DODGE, CardSuit.SPADE, 5)]
    const use = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dz-black', targetIndices: [0] } as any)
    check('斗阵：黑牌用牌被接管（不报「不能使用」）', !use || !('error' in use), use)
    check('斗阵：转成决斗后切到阴', ly.douzhenYang === false, ly.douzhenYang)
    const dzPick = s.pendingResponseQueue[0]
    check('斗阵：获得目标哪张牌由玩家自己选（不是引擎代选）',
        dzPick?.type === ResponseType.TRICK_TARGET_CARD_PICK
        && (dzPick.context as any).skillId === 'liyixiejing_douzhen'
        && (dzPick.context as any).trickType === 'snatch',
        s.pendingResponseQueue.map((p: any) => (p.context as any).skillId))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand' } as any)
    check('斗阵：使用时获得目标一张牌', ly.hand.some((c) => c.id === 'dz-foe'), ly.hand.map((c) => c.id).join(','))
}

console.log('[斗阵：阴面红牌当杀]')
{
    const s = build(['liyixiejing', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 1713)
    const ly = s.generals[3]
    s.turnSerial = 15
    s.turnPhase = TurnPhase.ACTION
    ly.douzhenYang = false
    ly.hand = [card('dz-red', BasicCardName.PEACH, CardSuit.HEART, 6)]
    ly.equip.weapon = { ...card('dz-bow', 'kylin_bow', CardSuit.SPADE, 5, CardCategory.EQUIPMENT), attackRange: 5 } as any
    const use = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dz-red', targetIndices: [0] } as any)
    check('斗阵：红牌用牌被接管', !use || !('error' in use), use)
    check('斗阵：转成【杀】后切到阳', (ly.douzhenYang as boolean) === true, ly.douzhenYang)
}

console.log('[斗阵：打出侧认红色基本牌为【杀】]')
{
    const s = build(['liyixiejing', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 1715)
    const ly = s.generals[3]
    ly.douzhenYang = false
    const redBasic = card('dz-out', BasicCardName.PEACH, CardSuit.HEART, 4)
    ly.douzhenActive = true
    const conv = slashConversionFor(ly, redBasic)
    check('斗阵：阴面红基本牌可当【杀】打出', !!conv && String(conv.name) === BasicCardName.ATTACK, conv?.name)
    ly.douzhenActive = false
    check('斗阵：不在本人回合不算【杀】', !slashConversionFor(ly, redBasic), slashConversionFor(ly, redBasic))
    ly.douzhenActive = true
    ly.douzhenYang = true
    check('斗阵：阳面红基本牌不算【杀】', !slashConversionFor(ly, redBasic), slashConversionFor(ly, redBasic))
}

console.log('[奋音：每种花色第一次进弃牌堆摸一张]')
{
    const s = build(['liuzan', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 1714)
    const lz = s.generals[3]
    fillDeck(s, 10)
    s.turnSerial = 16
    s.turnPhase = TurnPhase.ACTION
    s.turnDiscardBaseline = []
    s.discard = [card('fy-h', BasicCardName.DODGE, CardSuit.HEART, 3)]
    s.discard.forEach((c) => markCentralCard(s, c))
    const before = lz.hand.length
    maybeFenyinDraw(s)
    check('奋音：新花色进入弃牌堆摸一张', lz.hand.length === before + 1, `${before}→${lz.hand.length}`)
    check('奋音：记下已结算花色', (lz.fenyinSuits ?? []).includes(CardSuit.HEART), JSON.stringify(lz.fenyinSuits))
    maybeFenyinDraw(s)
    check('奋音：同一花色不重复摸', lz.hand.length === before + 1, lz.hand.length)
    const fySpade = card('fy-s', BasicCardName.ATTACK, CardSuit.SPADE, 4)
    s.discard.push(fySpade)
    markCentralCard(s, fySpade)
    maybeFenyinDraw(s)
    check('奋音：第二种花色再摸一张', lz.hand.length === before + 2, lz.hand.length)
}

console.log('[力激：弃牌数/6 为次数上限（不再按存活人数改用/4）]')
{
    const s = build(['liuzan', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 1715)
    const lz = s.generals[3]
    s.turnSerial = 17
    s.aliveCountAtTurnStart = 6
    s.turnPhase = TurnPhase.ACTION
    s.turnDiscardBaseline = []
    s.discard = Array.from({ length: 6 }, (_, i) => card(`lj${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    s.discard.forEach((c) => markCentralCard(s, c))
    lz.hand = [card('lj-own', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const target = s.generals[0]
    target.hp = 4
    const beforeHp = target.hp
    const use = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: LIJI } as any)
    check('力激：6 张弃牌 → 本阶段 1 次，可发动', !use, use)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['lj-own'] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    check('力激：造成 1 点伤害', target.hp === beforeHp - 1, `${beforeHp}→${target.hp}`)
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: LIJI } as any)
    check('力激：超过上限被拒绝', !!again && 'error' in again, again)
}

console.log('[乱斗池：七名武将在池内且技能可查]')
{
    const s = build(['huangfusong', 'dongbai', 'menghuo_mou'], ['gaoding', 'sunziliufang', 'liyixiejing'], 1716)
    const names = s.generals.map((g) => getGeneralName(g)).join(',')
    check('武将定义可加载', names.includes('皇甫嵩') && names.includes('董白') && names.includes('谋孟获')
        && names.includes('高定') && names.includes('孙资刘放') && names.includes('李异谢旌'), names)
}

// ── 杨仪：狷狭 / 定措 ──────────────────────────────────────

console.log('[狷狭：结束阶段给出确认与合法目标]')
{
    const s = build(['yangyi', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 1717)
    const yy = s.generals[3]
    s.turnSerial = 21
    s.turnPhase = TurnPhase.TURN_END
    s.activeGeneralIndex = 3
    for (let i = 0; i < 3; i += 1) {
        s.generals[i].hand = [card(`xy-a${i}`, BasicCardName.DODGE, CardSuit.HEART, 2)]
    }
    maybeXiaanEnd(s, yy)
    const pend = findPending(s, XIAAN)
    check('狷狭：结束阶段询问发动', !!pend, queue(s))
    const cands = ((pendingCtx(pend!) as any).yangyi_xiaan_cands as number[] | undefined) ?? []
    check('狷狭：候选不含自己', cands.length > 0 && !cands.includes(3), JSON.stringify(cands))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'xiaan' } as any)
    const targetPend = findPending(s, `${XIAAN}_target`)
    check('狷狭：确认后进入选目标', !!targetPend, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    const pickPend = findPending(s, `${XIAAN}_pick`)
    const labels = ((pendingCtx(pickPend!).options ?? []) as Array<{ label: string }>).map((o) => o.label)
    check('狷狭：给出单目标锦囊选项（顺手牵羊受距离 1 限制可能不在其中）',
        labels.length >= 2 && labels.includes('视为使用【决斗】'), labels.join('/'))
}

console.log('[狷狭：牌名池按目标合法性过滤]')
{
    const s = build(['yangyi', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 1718)
    const yy = s.generals[3]
    s.turnSerial = 22
    s.turnPhase = TurnPhase.TURN_END
    s.activeGeneralIndex = 3
    for (let i = 0; i < 3; i += 1) s.generals[i].hand = []
    // 目标手牌为空、无装备、无判定牌：只有【决斗】对空手牌角色仍然合法
    maybeXiaanEnd(s, yy)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'xiaan' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    const pickPend = findPending(s, `${XIAAN}_pick`)
    const actions = ((pendingCtx(pickPend!).options ?? []) as Array<{ action: string }>).map((o) => o.action)
    check('狷狭：空手牌目标只剩决斗与结束选项', actions.length === 2
        && actions.includes(`trick:${TrickCardName.DUEL}`) && actions.includes('finish'), actions.join('/'))
}

console.log('[狷狭：依次结算两张锦囊并把欠账记在目标身上]')
{
    const s = build(['yangyi', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 1719)
    const yy = s.generals[3]
    s.turnSerial = 23
    s.turnPhase = TurnPhase.TURN_END
    s.activeGeneralIndex = 3
    const victim = s.generals[0]
    victim.hp = 4
    victim.hand = [
        card('xy-p1', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('xy-p2', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
    ]
    s.deck = [card('xy-d1', BasicCardName.DODGE, CardSuit.CLUB, 8)]
    maybeXiaanEnd(s, yy)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'xiaan' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    // 第一张：决斗（目标要表态出不出【杀】，会打断队列）；第二张：过河拆桥（要选牌，同样打断）
    handleRespond(s, HUMAN_PLAYER_ID, { action: `trick:${TrickCardName.DUEL}` } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: `trick:${TrickCardName.DISMANTLE}` } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'finish' } as any)
    // 虚拟锦囊先过无懈窗口（无人握无懈时直接结算）
    if (s.negateWindow) negateWindowTimeout(s)
    check('狷狭：决斗先结算并询问目标是否出【杀】', !!s.pendingResponseQueue[0], queue(s))
    handleRespond(s, AI_PLAYER_ID, { cardIds: [] } as any)
    check('狷狭：决斗放弃出杀 → 造成 1 点伤害', victim.hp === 3, victim.hp)
    // 这一刀同时触发杨仪自己的【定措】（造成伤害后），先放弃再续推第二张
    if (findPending(s, DINGCUO)) handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    // 队列被询问打断后停在 TURN_END，这里手动续接推进第二张
    continueYangyiQueues(s)
    if (s.negateWindow) negateWindowTimeout(s)
    check('狷狭：续接后第二张过河拆桥询问选牌', !!s.pendingResponseQueue[0], queue(s))
    const cardId = victim.hand[0].id
    handleRespond(s, HUMAN_PLAYER_ID, { cardId } as any)
    check('狷狭：过河拆桥弃置目标一张牌', victim.hand.length === 1, victim.hand.length)
    continueYangyiQueues(s)
    check('狷狭：两张结算完，欠账 = 2 张【杀】', victim.xiaanDebt === 2 && victim.xiaanDebtOwnerIndex === 3,
        `${victim.xiaanDebt}/${victim.xiaanDebtOwnerIndex}`)
}

console.log('[狷狭：欠账到期，目标可视为对杨仪使用等量张【杀】]')
{
    const s = build(['yangyi', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 1720)
    const yy = s.generals[3]
    const debtor = s.generals[0]
    s.turnSerial = 24
    s.turnPhase = TurnPhase.TURN_END
    s.activeGeneralIndex = 0
    debtor.xiaanDebt = 2
    debtor.xiaanDebtOwnerIndex = 3
    const hpBefore = yy.hp
    yy.hand = [card('xy-j1', BasicCardName.DODGE, CardSuit.HEART, 4)]
    maybeXiaanDebtEnd(s, debtor)
    const pend = findPending(s, `${XIAAN}_slash`)
    check('狷狭：欠账到期给出询问', !!pend, queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'xiaan_slash' } as any)
    // 第一张【杀】被闪挡住 → 停住；闪完再续推第二张（中间可能插杨仪自己的【定措】）。
    // 注意：杨仪在 index 3，属 HUMAN 侧，闪要由 HUMAN_PLAYER_ID 交。
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['xy-j1'] } as any)
    for (let i = 0; i < 12; i += 1) {
        if (findPending(s, DINGCUO)) {
            handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
            continue
        }
        if (s.pendingResponseQueue.length > 0) {
            handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [] } as any)
            continue
        }
        continueYangyiQueues(s)
        if (debtor.xiaanSlashLeft === undefined && s.pendingResponseQueue.length === 0) break
    }
    const farMiss = s.log.some((entry) => String((entry as any).text ?? entry).includes('距离太远'))
    check('狷狭：欠账【杀】不受距离限制（债主距杨仪 3，照样砍中、不报距离太远）',
        yy.hp < hpBefore && !farMiss, `${yy.hp}/${hpBefore} farMiss=${farMiss} q=${queue(s)}`)
    check('狷狭：欠账还清后清空计数', debtor.xiaanSlashLeft === undefined && debtor.xiaanSlashOwnerIndex === undefined,
        `${debtor.xiaanSlashLeft}/${debtor.xiaanSlashOwnerIndex}`)
}

console.log('[定措：造成伤害后摸两张，颜色不同弃一张]')
{
    const s = build(['yangyi', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 1721)
    const yy = s.generals[3]
    s.turnSerial = 25
    s.turnPhase = TurnPhase.ACTION
    const victim = s.generals[0]
    victim.hp = 5
    victim.maxHp = 5
    s.deck = [card('dc-r', BasicCardName.DODGE, CardSuit.HEART, 3), card('dc-b', BasicCardName.DODGE, CardSuit.SPADE, 4)]
    dealDamage(s, yy, victim, 1)
    const pend = findPending(s, DINGCUO)
    check('定措：造成伤害后询问', !!pend, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'dingcuo' } as any)
    check('定措：摸两张牌', yy.hand.length === 2, yy.hand.length)
    const pick = findPending(s, `${DINGCUO}_discard`)
    check('定措：两张颜色不同 → 弃一张手牌', !!pick, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['dc-r'] } as any)
    check('定措：弃牌后只剩一张', yy.hand.length === 1 && yy.hand[0].id === 'dc-b', yy.hand.map((c) => c.id).join(','))
}

console.log('[定措：每回合限一次 / 受到他人伤害也触发 / 自伤不触发]')
{
    const s = build(['yangyi', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 1722)
    const yy = s.generals[3]
    s.turnSerial = 26
    s.turnPhase = TurnPhase.ACTION
    s.deck = [
        card('dc2-r', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('dc2-b', BasicCardName.DODGE, CardSuit.SPADE, 6),
        card('dc2-r2', BasicCardName.DODGE, CardSuit.HEART, 7),
        card('dc2-b2', BasicCardName.DODGE, CardSuit.SPADE, 8),
    ]
    const victim = s.generals[0]
    victim.hp = 5
    victim.maxHp = 5
    dealDamage(s, yy, victim, 1)
    check('定措：第一次伤害给出询问', !!findPending(s, DINGCUO), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'dingcuo' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['dc2-r'] } as any)
    dealDamage(s, yy, victim, 1)
    check('定措：同回合第二次伤害不再询问', !findPending(s, DINGCUO), queue(s))
    // 新回合：受到来源不是自己的伤害同样触发
    s.turnSerial = 27
    yy.hp = 3
    dealDamage(s, victim, yy, 1)
    check('定措：受到他人伤害后触发', !!findPending(s, DINGCUO), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'dingcuo' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [yy.hand[0].id] } as any)
    // 自伤（来源与目标都是杨仪）不触发
    s.turnSerial = 28
    yy.hp = 3
    dealDamage(s, yy, yy, 1)
    check('定措：自己对自己的伤害不触发', !findPending(s, DINGCUO), queue(s))
}

console.log('[狂骨（魏延）：每点伤害各触发一次]')
{
    const s = build(['weiyan', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 1710)
    const wy = s.generals[3]
    const victim = s.generals[4]
    victim.hp = 4; victim.maxHp = 4
    dealDamage(s, wy, victim, 3)
    const kg = s.pendingResponseQueue.filter((q: any) => q.type === ResponseType.SKILL_KUANGGU_CHOICE).length
    check('狂骨：一次造成 3 点伤害应依次触发 3 次（每点伤害各一次）', kg === 3, kg)
}
{
    const s = build(['weiyan', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 1711)
    const wy = s.generals[3]
    const victim = s.generals[4]
    victim.hp = 4; victim.maxHp = 4
    dealDamage(s, wy, victim, 1)
    const kg = s.pendingResponseQueue.filter((q: any) => q.type === ResponseType.SKILL_KUANGGU_CHOICE).length
    check('狂骨：1 点伤害只触发 1 次', kg === 1, kg)
}

finishChecks('皇甫嵩 / 董白 / 谋孟获 / 高定 / 孙资刘放 / 李异谢旌 / 留赞 / 杨仪检查')
