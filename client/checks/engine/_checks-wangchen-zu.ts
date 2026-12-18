/**
 * 族王沈 检查。
 *
 * 覆盖：岸然的两次发动（X 递增、至多 4）、自己摸 / 令队友各摸一张、摸到的牌本回合不能使用；
 * 告变的触发条件（本回合仅一名角色受伤）与两个选项；中流清空本回合的技能发动记录。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS } from '../../src/engine/generals'
import { pendingCtx } from '../../src/engine/pending-context'
import { dealDamage, handleRespond, handleUseCard } from '../../src/engine/game-actions'
import {
    maybeWangchenAnranDamage, maybeWangchenAnranStart, maybeWangchenGaobian, maybeWangchenZhongliu,
} from '../../src/engine/game-actions/wangchen-zu-skills'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[族王沈：岸然 / 告变 / 中流]')
{
    check('族王沈在乱斗池', BRAWL_POOL_IDS.includes('wangchen_zu'))
    const s = build(['wangchen_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2001)
    s.pendingResponseQueue = []
    s.turnSerial = 3
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = [
        card('wc1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('wc2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('wc3', BasicCardName.ATTACK, CardSuit.CLUB, 5),
        card('wc4', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
    ]
    const wc = s.generals[3]
    const handBefore = wc.hand.length
    check('岸然：出牌阶段开始时排上询问',
        maybeWangchenAnranStart(s, wc) === true && !!findPending(s, 'wangchen_zu_anran'))
    check('岸然：同一阶段不重复询问', maybeWangchenAnranStart(s, wc) === false)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'anran_self' } as any)
    check('岸然：第一次摸 1 张', wc.hand.length === handBefore + 1, [handBefore, wc.hand.length])
    check('岸然：次数累加', wc.anranCount === 1, wc.anranCount)

    // 摸到的牌本回合不能使用
    const drawn = wc.hand[wc.hand.length - 1]
    const blocked = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: drawn.id, targetIndices: [] } as any)
    check('岸然：以岸然摸到的牌本回合不能使用',
        !!blocked?.error?.includes('岸然'), blocked?.error)
    s.pendingResponseQueue = []

    // 受伤后再发动一次，X 变成 2
    const s2 = build(['wangchen_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2002)
    s2.pendingResponseQueue = []
    s2.turnSerial = 4
    s2.turnPhase = TurnPhase.ACTION
    s2.deck = [
        card('wc5', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('wc6', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ]
    const wc2 = s2.generals[3]
    wc2.anranCount = 1
    dealDamage(s2, s2.generals[0], wc2, 1)
    check('岸然：受到伤害后排上询问', !!findPending(s2, 'wangchen_zu_anran'))
    const before2 = s2.generals[4].hand.length
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'anran_team' } as any)
    const anranPick = findPending(s2, 'wangchen_zu_anran_target')
    check('岸然②：至多 X 名角色由发动者自己选（不是引擎代选）',
        !!anranPick && ((anranPick.context as any).maxPicks === 2), queue(s2))
    handleRespond(s2, HUMAN_PLAYER_ID, { targetIndices: [4] } as any)
    check('岸然：第二次 X=2，令所选角色各摸一张',
        s2.generals[4].hand.length === before2 + 1, [before2, s2.generals[4].hand.length])
    check('岸然：次数上限 4', wc2.anranCount === 2, wc2.anranCount)
    s2.pendingResponseQueue = []

    // 告变：本回合仅一名角色受伤时触发
    const s3 = build(['wangchen_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2003)
    s3.pendingResponseQueue = []
    s3.turnSerial = 5
    const victim = s3.generals[0]
    const slash = card('gb1', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    slash.discardTurn = 5
    s3.discard = [slash]
    victim.damageTakenThisTurn = 0
    check('告变：本回合没人受伤时不问', maybeWangchenGaobian(s3, s3.generals[1]) === false, true)
    victim.damageTakenThisTurn = 1
    check('告变：本回合仅一名角色受伤时排上询问',
        maybeWangchenGaobian(s3, s3.generals[1]) === true && !!findPending(s3, 'wangchen_zu_gaobian'))
    const hpBeforeGaobian = victim.hp
    handleRespond(s3, AI_PLAYER_ID, { action: 'gaobian_lose_hp' } as any)
    check('告变：选失去体力时扣 1 点', victim.hp === hpBeforeGaobian - 1, [hpBeforeGaobian, victim.hp])
    s3.pendingResponseQueue = []

    // 中流：使用手牌后清空本回合的技能发动记录
    const s4 = build(['wangchen_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2004)
    s4.turnSerial = 6
    const wc4 = s4.generals[3]
    wc4.skillsUsedThisTurn = ['wangchen_zu_anran']
    wc4.anranPhaseKey = 'x'
    maybeWangchenZhongliu(s4, wc4, { id: 'own-card' })
    check('中流：技能视为未发动过', wc4.skillsUsedThisTurn.length === 0 && wc4.anranPhaseKey === undefined,
        [wc4.skillsUsedThisTurn, wc4.anranPhaseKey])
}

{
    // 修复前：受伤后的【岸然】结算会调 beginActionPhase，把别人的结束阶段重开成族王沈的出牌阶段，
    // 平寇 → 掉血 → 岸然 → 再续出牌阶段的循环让对局永不推进（seed 1004 跑满 60000 步仍卡死）。
    const s = build(['wangchen_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2005)
    s.pendingResponseQueue = []
    s.turnSerial = 7
    s.turnPhase = TurnPhase.DRAW
    s.activeGeneralIndex = 0
    s.deck = [card('an-end1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const wc = s.generals[3]
    dealDamage(s, s.generals[0], wc, 1)
    const ask = findPending(s, 'wangchen_zu_anran')
    check('岸然：受伤后询问带上 damage 标记',
        !!ask && pendingCtx(ask).wangchen_zu_anran_kind === 'damage', ask && pendingCtx(ask).wangchen_zu_anran_kind)
    handleRespond(s, wc.playerId, { action: 'anran_self' } as any)
    check('岸然：受伤后的结算不重开出牌阶段（阶段与行动者不变）',
        s.turnPhase === TurnPhase.DRAW && s.activeGeneralIndex === 0,
        `${s.turnPhase}/${s.activeGeneralIndex}`)
    check('岸然：受伤后的结算不会排上新的岸然询问',
        findPending(s, 'wangchen_zu_anran') === undefined, queue(s))
}

finishChecks('族王沈')
