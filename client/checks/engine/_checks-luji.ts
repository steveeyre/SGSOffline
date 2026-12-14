/**
 * 陆绩：怀橘 / 遗礼 / 整论（2026-12-10 改版）。
 *
 * 口径：怀橘的伤害防止从「锁定自动」改成「有橘的角色可以」；整论的发动条件从「没有橘」
 * 放宽到「橘数 < 体力上限」，结算改为「获得 1 个橘 → 手牌摸至 X（X=橘数）」。
 *
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-luji.ts
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'
import { getGeneralById } from '../../src/engine/generals'
import { handleRespond } from '../../src/engine/game-actions'
import { dealDamage } from '../../src/engine/game-actions/damage'
import { runDrawPhase } from '../../src/engine/turn-phase-flow'
import { HUAIYU, YILI, ZHENGLUN, canZhenglun } from '../../src/engine/game-actions/luji-skills'
import { pendingCtx } from '../../src/engine/pending-context'

console.log('[陆绩：登记]')

{
    const lj = getGeneralById('luji')
    check('陆绩为 3 血吴势力男性', !!lj && lj.maxHp === 3 && lj.kingdom === 'wu' && lj.gender === 'male',
        lj && `${lj.maxHp}/${lj.kingdom}/${lj.gender}`)
    check('陆绩技能为怀橘/遗礼/整论', !!lj && [HUAIYU, YILI, ZHENGLUN].every((id) => lj.skills.some((s: any) => s.id === id)),
        lj?.skills.map((s: any) => s.id))
    const hy = lj?.skills.find((s: any) => s.id === HUAIYU)
    check('怀橘不再是锁定技（文案改成“其可以防止”）', !!hy && String(hy.type) === 'passive' && !hy.description.startsWith('锁定技'),
        hy && `${hy.type} / ${hy.description.slice(0, 12)}`)
    const zl = lj?.skills.find((s: any) => s.id === ZHENGLUN)
    check('整论文案改为“橘数小于体力上限 / 手牌摸至X”',
        !!zl && zl.description.includes('小于你的体力上限') && zl.description.includes('摸至X'),
        zl?.description)
}

console.log('[怀橘：防止伤害改为可选]')

{
    const s = build(['luji', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 7301)
    const lj = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 91
    s.activeGeneralIndex = 0
    lj.orangeMarks = 3
    const hpBefore = lj.hp

    dealDamage(s, foe, lj, 1, undefined, {} as any)
    const pend = findPending(s, HUAIYU)
    check('怀橘：受伤时先询问是否移去1个橘', !!pend, s.pendingResponseQueue.map((p: any) => pendingCtx(p).skillId))
    handleRespond(s, lj.playerId, { action: 'confirm' } as any)
    check('怀橘：确认后伤害被防止', lj.hp === hpBefore, `${lj.hp}/${hpBefore}`)
    check('怀橘：确认后移去1个橘', lj.orangeMarks === 2, lj.orangeMarks)
}

{
    const s = build(['luji', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 7302)
    const lj = s.generals[3]
    const foe = s.generals[0]
    s.turnSerial = 92
    s.activeGeneralIndex = 0
    lj.orangeMarks = 3
    const hpBefore = lj.hp

    dealDamage(s, foe, lj, 1, undefined, {} as any)
    check('怀橘：放弃前仍在询问', !!findPending(s, HUAIYU), s.pendingResponseQueue.length)
    handleRespond(s, lj.playerId, { action: 'decline' } as any)
    check('怀橘：放弃后照常掉血', lj.hp === hpBefore - 1, `${lj.hp}/${hpBefore}`)
    check('怀橘：放弃后橘不减', lj.orangeMarks === 3, lj.orangeMarks)
    check('怀橘：放弃后不再追问（skipHuaiyu）', !findPending(s, HUAIYU), s.pendingResponseQueue.length)
}

{
    const s = build(['sunquan', 'huatuo', 'zhenji'], ['luji', 'lvbu', 'guojia'], 7303)
    const lj = s.generals[0]
    s.turnSerial = 93
    lj.orangeMarks = 0
    const hpBefore = lj.hp
    dealDamage(s, s.generals[3], lj, 1, undefined, {} as any)
    check('怀橘：没有橘时不询问，直接掉血', !findPending(s, HUAIYU) && lj.hp === hpBefore - 1,
        `${lj.hp}/${hpBefore}`)
}

console.log('[怀橘：有橘的角色摸牌阶段 +1]')

{
    const s = build(['luji', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 7304)
    const lj = s.generals[3]
    s.turnSerial = 94
    s.activeGeneralIndex = 3
    lj.orangeMarks = 3 // 满橘 → 整论不问，只走正常摸牌
    lj.hand = []
    s.deck = [
        card('lj-d1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('lj-d2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('lj-d3', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('lj-d4', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    runDrawPhase(s, lj, false, false)
    check('怀橘：有橘角色摸牌阶段多摸一张（2+1=3）', lj.hand.length === 3, lj.hand.length)
}

console.log('[整论：条件是橘数 < 体力上限，结算为摸至 X]')

{
    const lj = getGeneralById('luji')!
    const s = build(['luji', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 7305)
    const g = s.generals[3]
    g.orangeMarks = 0
    check('整论：0 橘时可发动', canZhenglun(g) === true, g.orangeMarks)
    g.orangeMarks = 2
    check('整论：2 橘（<3 上限）时仍可发动', canZhenglun(g) === true, g.orangeMarks)
    g.orangeMarks = 3
    check('整论：橘数到体力上限后不可发动', canZhenglun(g) === false, `${g.orangeMarks}/${lj.maxHp}`)
}

{
    const s = build(['luji', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 7306)
    const g = s.generals[3]
    s.turnSerial = 96
    s.activeGeneralIndex = 3
    g.orangeMarks = 2
    g.hand = []
    s.deck = [
        card('lj-z1', BasicCardName.DODGE, CardSuit.SPADE, 2),
        card('lj-z2', BasicCardName.DODGE, CardSuit.SPADE, 3),
        card('lj-z3', BasicCardName.DODGE, CardSuit.SPADE, 4),
    ]
    runDrawPhase(s, g, false, false)
    check('整论：2 橘时进入询问', !!findPending(s, ZHENGLUN), s.pendingResponseQueue.map((p: any) => pendingCtx(p).skillId))
    handleRespond(s, g.playerId, { action: 'confirm' } as any)
    check('整论：确认后获得 1 个橘（2→3）', g.orangeMarks === 3, g.orangeMarks)
    check('整论：手牌摸至 X（X=3）', g.hand.length === 3, g.hand.length)
    check('整论：跳过摸牌阶段直接进出牌阶段', s.turnPhase === TurnPhase.ACTION, s.turnPhase)
}

{
    const s = build(['luji', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 7307)
    const g = s.generals[3]
    s.turnSerial = 97
    s.activeGeneralIndex = 3
    g.orangeMarks = 0
    g.hand = [
        card('lj-h1', BasicCardName.DODGE, CardSuit.CLUB, 2),
        card('lj-h2', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ]
    s.deck = [card('lj-z4', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    runDrawPhase(s, g, false, false)
    handleRespond(s, g.playerId, { action: 'confirm' } as any)
    check('整论：手牌已多于 X 时不再摸牌（0→1 橘，手牌仍 2）',
        g.orangeMarks === 1 && g.hand.length === 2, `${g.orangeMarks}/${g.hand.length}`)
}

{
    const s = build(['luji', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 7308)
    const g = s.generals[3]
    s.turnSerial = 98
    s.activeGeneralIndex = 3
    g.orangeMarks = 3
    g.hand = []
    s.deck = [
        card('lj-f1', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('lj-f2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        card('lj-f3', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    runDrawPhase(s, g, false, false)
    check('整论：满橘时不询问', !findPending(s, ZHENGLUN), s.pendingResponseQueue.length)
    check('整论：不满条件时照常摸牌（2+1=3）', g.hand.length === 3, g.hand.length)
}

finishChecks('陆绩检查')
