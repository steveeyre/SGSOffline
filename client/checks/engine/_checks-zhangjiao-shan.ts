/**
 * 闪张角：相濡 / 悟道 / 惊雷。
 *
 * buildMatch 的席位是 aiIds 在前（0–2）、humanIds 在后（3–5），本片把闪张角放在 3 号位。
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-zhangjiao-shan.ts
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { dealDamage, handleRespond } from '../../src/engine/game-actions'
import { pendingCtx } from '../../src/engine/pending-context'
import {
    JINGLEI, WUDAO, XIANGRU, maybeJingleiAsk, maybeWudaoAwaken,
} from '../../src/engine/game-actions/zhangjiao-shan-skills'

console.log('[闪张角：登记]')

{
    const zj = getGeneralById('zhangjiao_shan')
    check('闪张角登记为 3 血群势力男性', !!zj && zj.maxHp === 3 && zj.kingdom === 'qun' && zj.gender === 'male',
        zj && `${zj.maxHp}/${zj.kingdom}/${zj.gender}`)
    check('闪张角原生技能为相濡/悟道/惊雷',
        !!zj && [XIANGRU, WUDAO, JINGLEI].every((id) => zj.skills.some((s) => s.id === id)),
        zj?.skills.map((s) => s.id))
    check('闪张角在乱斗池', BRAWL_POOL_IDS.includes('zhangjiao_shan'))
}

console.log('[相濡：致命伤害拦截]')

{
    const s = build(['zhangjiao_shan', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 6301)
    const zj = s.generals[3]
    const ally = s.generals[4]
    const foe = s.generals[0]
    zj.hand = [
        card('zj-a', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('zj-b', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zj-c', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    for (const g of s.generals) if (g !== zj && g !== ally) g.hand = []
    ally.hand = [card('ally-gift', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    ally.hp = 1
    s.turnSerial = 301

    // 非致命：不询问
    dealDamage(s, foe, ally, 0)
    check('相濡：非致命伤害不询问', s.pendingResponseQueue.length === 0, s.pendingResponseQueue.length)

    dealDamage(s, foe, ally, 2)
    const pend = findPending(s, XIANGRU)
    check('相濡：致命伤害时给出询问', !!pend, s.pendingResponseQueue.map((p) => pendingCtx(p).skillId))

    handleRespond(s, zj.playerId, { action: 'confirm' } as any)
    const pay1 = findPending(s, `${XIANGRU}_pay`)
    check('相濡：交给伤害来源哪张牌由付款方自己选（不是引擎代选）',
        !!pay1 && ((pendingCtx(pay1).candidateCardIds as string[]) ?? []).length === 3,
        s.pendingResponseQueue.map((p) => pendingCtx(p).skillId))
    handleRespond(s, zj.playerId, { cardId: 'zj-a' } as any)
    check('相濡：确认后伤害被防止（队友没掉血）', ally.hp === 1, ally.hp)
    check('相濡：本回合已发动过一次', zj.xiangruCountTurn === 301, zj.xiangruCountTurn)

    // 同一回合第二次：改为弃两张
    const discardBefore = s.discard.length
    dealDamage(s, foe, ally, 2)
    check('相濡：同回合再次致命仍可询问', !!findPending(s, XIANGRU))
    handleRespond(s, zj.playerId, { action: 'confirm' } as any)
    const pay2 = findPending(s, `${XIANGRU}_pay`)
    check('相濡：第二次改为自选两张手牌弃置（不是引擎代选）',
        !!pay2 && ((pendingCtx(pay2).candidateCardIds as string[]) ?? []).length === 2,
        s.pendingResponseQueue.map((p) => pendingCtx(p).skillId))
    handleRespond(s, zj.playerId, { cardIds: ['zj-b', 'zj-c'] } as any)
    check('相濡：第二次改为弃置两张', s.discard.length - discardBefore === 2,
        `${discardBefore} -> ${s.discard.length}`)
    const giftAsk = findPending(s, `${XIANGRU}_gift`)
    check('相濡：失去所有手牌后询问其他角色是否补一张', !!giftAsk, s.pendingResponseQueue.map((p) => pendingCtx(p).skillId))
    const giver = s.generals[(giftAsk as any)?.targetGeneralIndex ?? 4]
    handleRespond(s, giver.playerId, { cardId: giver.hand[0].id } as any)
    check('相濡：失去所有手牌后由其他角色补一张', zj.hand.length === 1, zj.hand.length)
    check('相濡：第二次伤害同样被防止', ally.hp === 1, ally.hp)

    // 放弃：伤害照常结算
    const s2 = build(['zhangjiao_shan', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 6302)
    const zj2 = s2.generals[3]
    const ally2 = s2.generals[4]
    zj2.hand = [card('zj2-a', BasicCardName.ATTACK, CardSuit.SPADE, 1)]
    ally2.hp = 1
    dealDamage(s2, s2.generals[0], ally2, 1)
    handleRespond(s2, zj2.playerId, { action: 'decline' } as any)
    check('相濡：放弃后伤害照常结算', ally2.hp <= 0, ally2.hp)
}

console.log('[悟道：无手牌时濒死觉醒]')

{
    const s = build(['zhangjiao_shan', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 6303)
    const zj = s.generals[3]
    const other = s.generals[0]
    zj.hand = []
    other.hp = 1
    maybeWudaoAwaken(s, other)
    check('悟道：无手牌时觉醒', zj.xiangruAwakened === true, zj.xiangruAwakened)
    check('悟道：体力上限 +1、回复 1 点体力', zj.maxHp === 4 && zj.hp === 4, `${zj.hp}/${zj.maxHp}`)
    check('悟道：获得【惊雷】', (zj.acquiredSkills ?? []).includes(JINGLEI), zj.acquiredSkills)

    const s2 = build(['zhangjiao_shan', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 6304)
    const zj2 = s2.generals[3]
    zj2.hand = [card('zj4-a', BasicCardName.ATTACK, CardSuit.SPADE, 1)]
    maybeWudaoAwaken(s2, s2.generals[0])
    check('悟道：有手牌不觉醒', zj2.xiangruAwakened === undefined, zj2.xiangruAwakened)
}

console.log('[惊雷：选目标 + 令若干角色各造成 1 点雷电伤害]')

{
    const s = build(['lvbu', 'sunquan', 'huatuo'], ['zhangjiao_shan', 'guojia', 'zhenji'], 6305)
    const zj = s.generals[3]
    zj.acquiredSkills = [JINGLEI]
    const foe = s.generals[0]
    foe.hand = []
    const others = [s.generals[1], s.generals[2], s.generals[4], s.generals[5]]
    for (const g of others) g.hand = [card(`jl-${g.playerId}`, BasicCardName.ATTACK, CardSuit.SPADE, 1)]
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    s.turnSerial = 302

    maybeJingleiAsk(s, zj)
    check('惊雷：准备阶段发出询问', s.pendingResponseQueue.length > 0, s.pendingResponseQueue.length)
    handleRespond(s, zj.playerId, { action: 'confirm' } as any)
    const targetPend = findPending(s, `${JINGLEI}_target`)
    check('惊雷：询问目标', !!targetPend, s.pendingResponseQueue.map((p) => pendingCtx(p).skillId))

    handleRespond(s, zj.playerId, { targetIndices: [0] } as any)
    const groupPend = findPending(s, `${JINGLEI}_group`)
    check('惊雷：目标手牌为 0，没有可指定的帮手时直接收尾', !groupPend, groupPend)

    // 有手牌的目标：选两名手牌合计小于其手牌数的角色
    const s2 = build(['lvbu', 'sunquan', 'huatuo'], ['zhangjiao_shan', 'guojia', 'zhenji'], 6306)
    const zj2 = s2.generals[3]
    zj2.acquiredSkills = [JINGLEI]
    const foe2 = s2.generals[0]
    foe2.hand = [
        card('tg1', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('tg2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('tg3', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    for (const g of [s2.generals[1], s2.generals[2], s2.generals[4], s2.generals[5]]) {
        g.hand = [card(`tg-${g.playerId}`, BasicCardName.ATTACK, CardSuit.SPADE, 1)]
    }
    s2.turnPhase = TurnPhase.TURN_START
    s2.turnSerial = 303
    maybeJingleiAsk(s2, zj2)
    handleRespond(s2, zj2.playerId, { action: 'confirm' } as any)
    handleRespond(s2, zj2.playerId, { targetIndices: [0] } as any)
    check('惊雷：给出帮手候选', !!findPending(s2, `${JINGLEI}_group`))
    const hp0 = foe2.hp
    handleRespond(s2, zj2.playerId, { targetIndices: [1, 2] } as any)
    check('惊雷：两名帮手各造成 1 点雷电伤害', foe2.hp === hp0 - 2, `${hp0} -> ${foe2.hp}`)
}

finishChecks('闪张角检查')
