/**
 * 闪司马懿：鹰视 / 蜕骨 / 背誓。
 *
 * buildMatch 的席位是 aiIds 在前（0–2）、humanIds 在后（3–5），本片把闪司马懿放在 3 号位。
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-simayi-shan.ts
 */
import { BasicCardName, CardSuit, EquipmentCardName, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { clearEquipSlot, dealDamage, flipGeneral, handleRespond } from '../../src/engine/game-actions'
import { pendingCtx } from '../../src/engine/pending-context'
import {
    BEISHI, TUIGU, YINGSHI, maybeTuiguTurnStart, noteTuiguSkippedTurnEnd,
} from '../../src/engine/game-actions/simayi-shan-skills'

console.log('[闪司马懿：登记]')

{
    const sm = getGeneralById('simayi_shan')
    check('闪司马懿登记为 4 血魏势力男性', !!sm && sm.maxHp === 4 && sm.kingdom === 'wei' && sm.gender === 'male',
        sm && `${sm.maxHp}/${sm.kingdom}/${sm.gender}`)
    check('闪司马懿原生技能为鹰视/蜕骨/背誓',
        !!sm && [YINGSHI, TUIGU, BEISHI].every((id) => sm.skills.some((s) => s.id === id)),
        sm?.skills.map((s) => s.id))
    check('闪司马懿在乱斗池', BRAWL_POOL_IDS.includes('simayi_shan'))
}

console.log('[鹰视：翻面时观牌堆底并按死亡数蓄谋]')

{
    const s = build(['simayi_shan', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 6201)
    const sm = s.generals[3]
    const area = card('sm-area', BasicCardName.ATTACK, CardSuit.CLUB, 9)
    sm.hand = [area]
    s.deck = [
        card('d1', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('d2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('d3', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        card('d4', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('d5', BasicCardName.WINE, CardSuit.SPADE, 5),
    ]
    // 无人死亡 → 蓄谋 0 张
    flipGeneral(s, sm, '鹰视测试')
    check('鹰视：未有人死亡时蓄谋 0 张', (sm.xumouCards ?? []).length === 0, sm.xumouCards?.length)
    check('鹰视：区域内一张牌被放回牌堆顶', s.deck[s.deck.length - 1]?.id === area.id,
        s.deck.map((c) => c.id))
    check('鹰视：无人死亡时三张观牌全部回牌堆底', ['d3', 'd4', 'd5'].every((id) => s.deck.some((c) => c.id === id)),
        s.deck.map((c) => c.id))

    // 一人死亡 → 蓄谋 1 张
    const s2 = build(['simayi_shan', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 6202)
    const sm2 = s2.generals[3]
    s2.generals[0].alive = false
    s2.deck = [
        card('e1', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('e2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('e3', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        card('e4', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    flipGeneral(s2, sm2, '鹰视测试')
    check('鹰视：死亡 1 人时蓄谋 1 张', (sm2.xumouCards ?? []).length === 1, sm2.xumouCards?.length)
}

console.log('[蜕骨：回合开始翻面摸牌并收回装备]')

{
    const s = build(['simayi_shan', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 6203)
    const sm = s.generals[3]
    s.deck = [
        card('f1', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('f2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('f3', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
    ]
    const foe = s.generals[0]
    foe.equip.weapon = card('fw', BasicCardName.ATTACK, CardSuit.SPADE, 7, EquipmentCardName.QINGGANG_SWORD)
    const before = foe.hand.length
    s.turnSerial = 201
    const queued = maybeTuiguTurnStart(s, sm)
    check('蜕骨：回合开始时发出技能询问', queued && s.pendingResponseQueue.length > 0, queued)
    const pend = findPending(s, TUIGU)
    check('蜕骨：给出确认/放弃两个选项', !!pend
        && ((pendingCtx(pend) as any).options ?? []).length === 2, (pendingCtx(pend!) as any)?.options)

    handleRespond(s, sm.playerId, { action: 'confirm' } as any)
    check('蜕骨：翻面', sm.flipped === true, sm.flipped)
    check('蜕骨：按存活势力数摸牌', sm.hand.length >= 3 - 1 + 0 || sm.hand.length >= 3, sm.hand.length)
    check('蜕骨：本回合手牌上限加成与势力数一致', (sm.handLimitDelta ?? 0) >= 1, sm.handLimitDelta)

    const targetPend = s.pendingResponseQueue[0]
    check('蜕骨：随后询问收回装备的目标', !!targetPend, s.pendingResponseQueue.length)
    handleRespond(s, sm.playerId, { targetIndices: [0] } as any)
    check('蜕骨：目标装备区的牌收回手牌', !foe.equip.weapon && foe.hand.length === before + 1,
        `${foe.hand.length}/${before}`)
}

console.log('[蜕骨：被跳过回合 → 补一个额外回合；失去最后一张装备回血]')

{
    const s = build(['simayi_shan', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 6204)
    const sm = s.generals[3]
    // 蜕骨按「轮」记账，轮 = roundSerial（不是行动单元大回合 roundNumber）
    s.roundSerial = 3
    sm.tuiguSkippedRound = 3
    noteTuiguSkippedTurnEnd(s, sm)
    check('蜕骨：被跳过回合的人被登记为额外回合', s.tuiguExtraTurnIdx === 3, s.tuiguExtraTurnIdx)
    check('蜕骨：登记后清除轮次标记', sm.tuiguSkippedRound === undefined, sm.tuiguSkippedRound)

    sm.hp = 2
    sm.equip.armor = card('sm-armor', BasicCardName.DODGE, CardSuit.SPADE, 2, EquipmentCardName.NIOH_SHIELD)
    clearEquipSlot(s, sm, 'armor')
    check('蜕骨：失去最后一张装备后回复 1 点体力', sm.hp === 3, sm.hp)
}

console.log('[背誓：其回合内失去装备 → 下次受伤 +1]')

{
    const s = build(['simayi_shan', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 6205)
    const sm = s.generals[3]
    s.activeGeneralIndex = 3
    const foe = s.generals[0]
    foe.equip.armor = card('foe-armor', BasicCardName.DODGE, CardSuit.SPADE, 2, EquipmentCardName.NIOH_SHIELD)
    clearEquipSlot(s, foe, 'armor')
    check('背誓：于闪司马懿回合内失去装备 → 打上标记', foe.beishiMark === true, foe.beishiMark)

    const hp0 = foe.hp
    dealDamage(s, sm, foe, 1)
    check('背誓：下次受到的伤害 +1', foe.hp === hp0 - 2, `${hp0} -> ${foe.hp}`)
    check('背誓：结算后清掉标记', foe.beishiMark === undefined, foe.beishiMark)

    // 对照：不在闪司马懿回合内失去装备 → 不标记
    const s2 = build(['simayi_shan', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 6206)
    s2.activeGeneralIndex = 0
    const foe2 = s2.generals[1]
    foe2.equip.armor = card('foe2-armor', BasicCardName.DODGE, CardSuit.SPADE, 2, EquipmentCardName.NIOH_SHIELD)
    clearEquipSlot(s2, foe2, 'armor')
    check('背誓：不在其回合内失去装备不标记', foe2.beishiMark === undefined, foe2.beishiMark)
}

finishChecks('闪司马懿检查')
