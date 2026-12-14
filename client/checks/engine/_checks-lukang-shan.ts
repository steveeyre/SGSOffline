/**
 * 闪陆抗：筑围 / 匡谏。
 *
 * buildMatch 的席位是 aiIds 在前（0–2）、humanIds 在后（3–5），本片把闪陆抗放在 3 号位。
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-lukang-shan.ts
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { handleRespond, handleUseSkill, negateWindowTimeout } from '../../src/engine/game-actions'
import { pendingCtx } from '../../src/engine/pending-context'
import { KUANGJIAN, ZHUWEI } from '../../src/engine/game-actions/lukang-shan-skills'

console.log('[闪陆抗：登记]')

{
    const lk = getGeneralById('lukang_shan')
    check('闪陆抗登记为 4 血吴势力男性', !!lk && lk.maxHp === 4 && lk.kingdom === 'wu' && lk.gender === 'male',
        lk && `${lk.maxHp}/${lk.kingdom}/${lk.gender}`)
    check('闪陆抗原生技能为筑围/匡谏',
        !!lk && [ZHUWEI, KUANGJIAN].every((id) => lk.skills.some((s) => s.id === id)),
        lk?.skills.map((s) => s.id))
    check('闪陆抗在乱斗池', BRAWL_POOL_IDS.includes('lukang_shan'))
}

console.log('[筑围：移动装备 + 令空攻击范围的角色失去 2 点体力]')

{
    const s = build(['lukang_shan', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 6401)
    const lk = s.generals[3]
    const foe = s.generals[0]
    lk.hand = []
    foe.equip.weapon = card('zw-w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 7, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.turnSerial = 401

    const used = handleUseSkill(s, lk.playerId, { skillId: ZHUWEI } as any) as any
    check('筑围：出牌阶段可以发动', !used || !used.error, used)

    const srcPend = findPending(s, `${ZHUWEI}_src`)
    check('筑围：先选移动谁装备区的牌', !!srcPend, s.pendingResponseQueue.map((p) => pendingCtx(p).skillId))
    handleRespond(s, lk.playerId, { targetIndices: [0] } as any)

    const destPend = findPending(s, `${ZHUWEI}_dest`)
    check('筑围：再选装备移给谁', !!destPend)
    handleRespond(s, lk.playerId, { targetIndices: [3] } as any)

    const cardPend = findPending(s, `${ZHUWEI}_card`)
    check('筑围：最后选要移动的装备牌', !!cardPend)
    handleRespond(s, lk.playerId, { cardIds: ['zw-w'] } as any)

    check('筑围：装备已经从敌人身上移到你这里', !foe.equip.weapon && lk.equip.weapon?.id === 'zw-w',
        `${foe.equip.weapon?.id}/${lk.equip.weapon?.id}`)

    const again = handleUseSkill(s, lk.playerId, { skillId: ZHUWEI } as any) as any
    check('筑围：同阶段不能再次发动', !!again && !!again.error, again)
}

console.log('[匡谏：装备牌当基本牌使用]')

{
    const s = build(['lukang_shan', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 6402)
    const lk = s.generals[3]
    const foe = s.generals[0]
    lk.hand = [card('kj-w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 8, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })]
    foe.hand = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.turnSerial = 402

    const used = handleUseSkill(s, lk.playerId, { skillId: KUANGJIAN } as any) as any
    check('匡谏：出牌阶段可以发动', !used || !used.error, used)
    handleRespond(s, lk.playerId, { cardIds: ['kj-w'] } as any)

    const namePend = findPending(s, `${KUANGJIAN}_name`)
    check('匡谏：给出杀/桃/酒的转化选项', !!namePend
        && (((pendingCtx(namePend!) as any).options ?? []) as Array<{ action: string }>).length === 3,
        (pendingCtx(namePend!) as any)?.options?.map((o: any) => o.action))
    handleRespond(s, lk.playerId, { action: `kj:${BasicCardName.ATTACK}` } as any)
    handleRespond(s, lk.playerId, { targetIndices: [0] } as any)
    if (s.negateWindow) negateWindowTimeout(s)
    for (let i = 0; i < 6 && s.pendingResponseQueue.length > 0; i += 1) {
        handleRespond(s, foe.playerId, { cardIds: [] } as any)
    }
    check('匡谏：当作【杀】打出后敌人掉血', foe.hp < foe.maxHp, `${foe.hp}/${foe.maxHp}`)
    check('匡谏：目标使用了弃牌堆中的装备牌', foe.equip.weapon?.id === 'kj-w', foe.equip.weapon?.id)

    // 桃分支：自己回血
    const s2 = build(['lukang_shan', 'sunquan', 'huatuo'], ['lvbu', 'guojia', 'zhenji'], 6403)
    const lk2 = s2.generals[3]
    lk2.hp = 2
    lk2.hand = [card('kj2-a', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 8, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })]
    s2.turnPhase = TurnPhase.ACTION
    s2.activeGeneralIndex = 3
    s2.turnSerial = 403
    handleUseSkill(s2, lk2.playerId, { skillId: KUANGJIAN } as any)
    handleRespond(s2, lk2.playerId, { cardIds: ['kj2-a'] } as any)
    handleRespond(s2, lk2.playerId, { action: `kj:${BasicCardName.PEACH}` } as any)
    check('匡谏：当作【桃】使用回复 1 点体力', lk2.hp === 3, lk2.hp)
    check('匡谏：不为其他角色时登记额外目标', s2.kuangjianExtraTargetIdx === 3, s2.kuangjianExtraTargetIdx)
}

finishChecks('闪陆抗检查')
