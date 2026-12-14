/**
 * 闪刘备：积善 / 振鞘。
 *
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-liubei-shan.ts
 */
import { BasicCardName, CardSuit, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { handleRespond, dispatchCardUse, negateWindowTimeout } from '../../src/engine/game-actions'
import { dealDamage } from '../../src/engine/game-actions/damage'
import { getAttackRange } from '../../src/engine/game-state'
import { JISHAN, ZHENQIAO } from '../../src/engine/game-actions/liubei-shan-skills'
import { pendingCtx } from '../../src/engine/pending-context'

console.log('[闪刘备：登记]')

{
    const lb = getGeneralById('liubei_shan')
    check('闪刘备登记为 4 血蜀势力男性', !!lb && lb.maxHp === 4 && lb.kingdom === 'shu' && lb.gender === 'male',
        lb && `${lb.maxHp}/${lb.kingdom}/${lb.gender}`)
    check('闪刘备原生技能为积善/振鞘', !!lb && [JISHAN, ZHENQIAO].every((id) => lb.skills.some((s: any) => s.id === id)),
        lb?.skills.map((s: any) => s.id))
    check('闪刘备在乱斗池', BRAWL_POOL_IDS.includes('liubei_shan'))
}

console.log('[积善：替队友挡伤害]')

{
    const s = build(['liubei_shan', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 6201)
    const lb = s.generals[3]
    const mate = s.generals[4]
    const foe = s.generals[0]
    s.turnSerial = 71
    s.activeGeneralIndex = 0
    lb.hand = []
    mate.hand = []
    s.deck = [card('lb-d1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('lb-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 3)]
    const mateHp = mate.hp
    dealDamage(s, foe, mate, 1, undefined, {} as any)
    const pend = findPending(s, JISHAN)
    check('积善：队友受伤时会询问', !!pend, s.pendingResponseQueue.map((p: any) => pendingCtx(p).skillId))
    handleRespond(s, lb.playerId, { action: 'confirm' } as any)
    check('积善：伤害被防止（队友不掉血）', mate.hp === mateHp, `${mate.hp}/${mateHp}`)
    check('积善：闪刘备失去 1 点体力', lb.hp === lb.maxHp - 1, `${lb.hp}/${lb.maxHp}`)
    check('积善：双方各摸一张牌', lb.hand.length === 1 && mate.hand.length === 1,
        `${lb.hand.length}/${mate.hand.length}`)
    check('积善：记下被救的人', (lb.jishanSaved ?? []).includes(4), lb.jishanSaved)

    // 同一回合内第二次不再询问
    dealDamage(s, foe, mate, 1, undefined, {} as any)
    check('积善：每名角色的回合限一次', !findPending(s, JISHAN), s.pendingResponseQueue.length)
}

console.log('[积善：不为敌人挡刀 / 残血不挡]')

{
    const s = build(['liubei_shan', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 6202)
    const lb = s.generals[3]
    s.turnSerial = 72
    lb.hp = 1
    dealDamage(s, s.generals[0], s.generals[4], 1, undefined, {} as any)
    check('积善：自己只有 1 点体力时不询问（挡了就死）', !findPending(s, JISHAN), s.pendingResponseQueue.length)
}

console.log('[积善②：造成伤害后给被救过的人回血]')

{
    const s = build(['liubei_shan', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 6203)
    const lb = s.generals[3]
    const mate = s.generals[4]
    s.turnSerial = 73
    mate.hp = mate.maxHp - 2
    lb.jishanSaved = [4]
    lb.jishanTurn = s.turnSerial // 本回合不再问积善①，只看②
    dealDamage(s, lb, s.generals[0], 1, undefined, {} as any)
    const pend = findPending(s, `${JISHAN}_heal`)
    check('积善②：造成伤害后询问回血对象', !!pend, s.pendingResponseQueue.map((p: any) => pendingCtx(p).skillId))
    if (pend) handleRespond(s, lb.playerId, { targetIndices: [4] } as any)
    check('积善②：被救过的人回复 1 点体力', mate.hp === mate.maxHp - 1, `${mate.hp}/${mate.maxHp}`)
}

console.log('[振鞘：攻击范围 +1 / 无武器结算两次]')

{
    const s = build(['liubei_shan', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 6204)
    const lb = s.generals[3]
    const foe = s.generals[0]
    const mate = s.generals[4]
    lb.equip.weapon = undefined
    // 距离 3 的敌人：范围 1（无武器）+1（振鞘）= 2 → 用相邻队友核对范围数值
    const r = getAttackRange(lb, mate, s.generals)
    check('振鞘①：攻击范围比基础值多 1', r.range >= 2, r.range)
    void foe

    // 出【杀】：无武器 → 结算两次（目标没【闪】，两刀都命中 = 掉 2 点）
    const s2 = build(['liubei_shan', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 6205)
    const lb2 = s2.generals[3]
    const target = s2.generals[1]
    s2.turnPhase = TurnPhase.ACTION
    s2.activeGeneralIndex = 3
    s2.turnSerial = 75
    lb2.equip.weapon = undefined
    lb2.hand = [card('lb-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    target.hand = []
    target.equip.armor = undefined
    lb2.jishanTurn = s2.turnSerial // 不掺积善的询问
    const hpBefore = target.hp
    dispatchCardUse(s2, lb2, lb2.hand[0], 0, [target], {} as any)
    for (let i = 0; i < 12; i += 1) {
        if (s2.negateWindow) negateWindowTimeout(s2)
        const p = s2.pendingResponseQueue[0] as any
        if (!p) break
        const gi = (p.targetGeneralIndex as number) ?? 0
        const pid = s2.generals[gi]?.playerId ?? lb2.playerId
        handleRespond(s2, pid, { cardIds: [] } as any)
    }
    check('振鞘②：无武器时【杀】结算两次（两刀都命中，掉 2 点）', hpBefore - target.hp === 2,
        `${hpBefore}→${target.hp} q=${JSON.stringify(s2.pendingResponseQueue.map((p: any) => p.type))}`)

    // 对照：装备了武器 → 只结算一次
    const s3 = build(['liubei_shan', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 6206)
    const lb3 = s3.generals[3]
    const target3 = s3.generals[1]
    s3.turnPhase = TurnPhase.ACTION
    s3.activeGeneralIndex = 3
    s3.turnSerial = 76
    lb3.equip.weapon = { id: 'w', name: 'qinggang', category: 'equipment', equipSlot: 'weapon', attackRange: 2, suit: CardSuit.SPADE, value: 1 } as any
    lb3.hand = [card('lb-slash3', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    target3.hand = []
    target3.equip.armor = undefined
    lb3.jishanTurn = s3.turnSerial
    const hp3 = target3.hp
    dispatchCardUse(s3, lb3, lb3.hand[0], 0, [target3], {} as any)
    for (let i = 0; i < 12; i += 1) {
        if (s3.negateWindow) negateWindowTimeout(s3)
        const p = s3.pendingResponseQueue[0] as any
        if (!p) break
        const gi = (p.targetGeneralIndex as number) ?? 0
        const pid = s3.generals[gi]?.playerId ?? lb3.playerId
        handleRespond(s3, pid, { cardIds: [] } as any)
    }
    check('振鞘②：有武器时只结算一次（掉 1 点）', hp3 - target3.hp === 1, `${hp3}→${target3.hp}`)
}

finishChecks('闪刘备检查')
