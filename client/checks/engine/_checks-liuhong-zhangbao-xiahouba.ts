import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { dealDamage, handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'
import { pendingCtx } from '../../src/engine/pending-context'
import { getGeneralById } from '../../src/engine/generals'
import { beginActionPhase } from '../../src/engine/turn-action-phase'
import { zhangbaoLocksCard } from '../../src/engine/game-actions/legal-gates'
import {
    checkZhangbaoLuDiscard, expireLiuhongZhihuSkills, maybeXiahoubaTuoxinStart, notifyLiuhongTuxingAbolish,
} from '../../src/engine/game-actions/liuhong-zhangbao-xiahouba-skills'

function stateWith(ids: string[], seed: number): any {
    const s: any = build([ids[0], 'huatuo', 'sunquan'], [ids[1], ids[2], 'caocao'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 500 + seed
    s.actionPhaseSerial = 0
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 40 }, (_, i) => card(`nb-${seed}-${i}`, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    return s
}
const pidOf = (s: any, p: any) => (s.generals[p.targetGeneralIndex]?.playerId ?? HUMAN_PLAYER_ID)
const findPending = (s: any, skillId: string, type?: ResponseType) =>
    s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === skillId && (!type || p.type === type))

console.log('[刘宏·鬻爵/执笏/图兴]')
{
    const s: any = stateWith(['liuhong', 'machao', 'zhangfei'], 1201)
    const me = s.generals[3]
    const foe = s.generals[0]
    me.hp = 3
    me.maxHp = 3
    me.hand = [card('lh-peach', BasicCardName.PEACH, CardSuit.HEART, 3)]
    me.equip[EquipSlot.WEAPON] = card('lh-wpn', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6)
    foe.hand = [
        card('lh-give', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('lh-keep', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'liuhong_yujue' } as any)
    const slotAsk = findPending(s, 'liuhong_yujue', ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('鬻爵：主动技先询问废除哪个装备栏', !!slotAsk
        && (pendingCtx(slotAsk).options ?? []).some(o => o.action === EquipSlot.WEAPON), queue(s))
    const r1: any = handleRespond(s, HUMAN_PLAYER_ID, { action: EquipSlot.WEAPON } as any)
    check('鬻爵：选栏成功', !(r1 && 'error' in r1), JSON.stringify(r1))
    const targetAsk = findPending(s, 'liuhong_yujue', ResponseType.SKILL_CHOOSE_TARGET)
    check('鬻爵：接着询问有手牌的其他角色', !!targetAsk && (pendingCtx(targetAsk).candidateIndices ?? []).includes(0), queue(s))
    const r2: any = handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    check('鬻爵：选目标成功', !(r2 && 'error' in r2), JSON.stringify(r2))
    const pick = findPending(s, 'liuhong_yujue', ResponseType.SKILL_PICK_CARD)
    check('鬻爵：令目标选择一张手牌交出', !!pick && pick.targetGeneralIndex === 0, queue(s))
    const r3: any = handleRespond(s, pidOf(s, pick), { cardId: 'lh-give' } as any)
    check('鬻爵：目标交牌成功', !(r3 && 'error' in r3), JSON.stringify(r3))
    check('鬻爵：装备栏被废除且装备进入弃牌堆', me.abolishedSlots.includes(EquipSlot.WEAPON)
        && s.discard.some((c: any) => c.id === 'lh-wpn'), JSON.stringify(me.abolishedSlots))
    check('图兴：废除装备栏后加1上限并回复1体力',
        me.maxHp === 4 && me.hp === 4
        && !!getGeneralById('liuhong')?.skills.some(s => s.id === 'liuhong_tuxing'),
        `hp=${me.hp}/${me.maxHp}`)
    check('鬻爵：刘宏获得交出的手牌', me.hand.some((c: any) => c.id === 'lh-give'), me.hand.map((c: any) => c.id).join(','))
    check('鬻爵：目标获得【执笏】并记录授予者', foe.acquiredSkills.includes('liuhong_zhihu') && foe.liuhongZhihuGrantedBy === 3,
        JSON.stringify(foe.acquiredSkills))
    const hand0 = foe.hand.length
    dealDamage(s, foe, s.generals[1], 1)
    check('执笏：对其他角色造成伤害后摸两张牌', foe.hand.length === hand0 + 2, `${hand0}->${foe.hand.length}`)
    dealDamage(s, foe, s.generals[1], 1)
    const handAfterTwo = foe.hand.length
    check('执笏：第二次造成伤害后仍摸两张牌', handAfterTwo === hand0 + 4, `${handAfterTwo}`)
    dealDamage(s, foe, s.generals[1], 1)
    check('执笏：每回合限两次，第三次不再摸牌', foe.hand.length === handAfterTwo, `${foe.hand.length}`)
    expireLiuhongZhihuSkills(s, me)
    check('执笏：刘宏下回合开始时到期移除', !foe.acquiredSkills.includes('liuhong_zhihu') && foe.liuhongZhihuGrantedBy === undefined,
        JSON.stringify(foe.acquiredSkills))
}

console.log('[刘宏·图兴全废]')
{
    const s: any = stateWith(['liuhong', 'machao', 'zhangfei'], 1202)
    const me = s.generals[3]
    const foe = s.generals[0]
    me.maxHp = 7
    me.hp = 7
    me.abolishedSlots = [EquipSlot.WEAPON, EquipSlot.ARMOR, EquipSlot.PLUS_HORSE, EquipSlot.MINUS_HORSE, EquipSlot.TREASURE]
    notifyLiuhongTuxingAbolish(s, me, [EquipSlot.TREASURE])
    check('图兴：所有装备栏废除后减4上限', me.maxHp === 4 && me.liuhongTuxingAllDone === true,
        `maxHp=${me.maxHp} allDone=${me.liuhongTuxingAllDone}`)
    const hpBefore = foe.hp
    dealDamage(s, me, foe, 1)
    check('图兴：全废后本局造成的伤害+1', foe.hp === hpBefore - 2, `${hpBefore}->${foe.hp}`)
}

console.log('[张宝·授符]')
{
    const s: any = stateWith(['zhangbao', 'machao', 'zhangfei'], 1203)
    const me = s.generals[3]
    const foe = s.generals[0]
    me.hand = [
        card('zb-atk', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('zb-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangbao_shoufu' } as any)
    check('授符：先摸一张牌', me.hand.length === 3, me.hand.length)
    const targetAsk = findPending(s, 'zhangbao_shoufu', ResponseType.SKILL_CHOOSE_TARGET)
    check('授符：询问没有“箓”的其他角色', !!targetAsk && (pendingCtx(targetAsk).candidateIndices ?? []).includes(0), queue(s))
    const r1: any = handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    check('授符：选目标成功', !(r1 && 'error' in r1), JSON.stringify(r1))
    const pick = findPending(s, 'zhangbao_shoufu', ResponseType.SKILL_PICK_CARD)
    check('授符：再选择一张手牌明置', !!pick && pick.targetGeneralIndex === 3, queue(s))
    const r2: any = handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'zb-atk' } as any)
    check('授符：选手牌成功', !(r2 && 'error' in r2), JSON.stringify(r2))
    check('授符：牌从手牌移出并明置于目标武将牌上', !me.hand.some((c: any) => c.id === 'zb-atk')
        && foe.zhangbaoLuCard?.id === 'zb-atk' && (foe.generalPile ?? []).some((c: any) => c.id === 'zb-atk'),
        JSON.stringify(foe.generalPile))
    check('授符：有“箓”的角色不能使用或打出同类型牌',
        zhangbaoLocksCard(foe, { category: CardCategory.BASIC } as any),
        'basic lock')
    check('授符：不同类型牌不受限制',
        !zhangbaoLocksCard(foe, { category: CardCategory.TRICK } as any),
        'trick not locked by basic')
    dealDamage(s, s.generals[1], foe, 1)
    check('授符：目标受到伤害后“箓”进入弃牌堆', foe.zhangbaoLuCard === undefined
        && !(foe.generalPile ?? []).some((c: any) => c.id === 'zb-atk')
        && s.discard.some((c: any) => c.id === 'zb-atk'), JSON.stringify(foe.generalPile))
    // 弃牌阶段弃置至少两张同类型牌解除
    const luCard = card('zb-lu3', BasicCardName.ATTACK, CardSuit.SPADE, 5)
    foe.zhangbaoLuCard = luCard
    foe.generalPile = [luCard]
    checkZhangbaoLuDiscard(s, foe, [card('zb-d1', BasicCardName.PEACH, CardSuit.HEART, 4)])
    check('授符：只弃一张同类型牌不解除“箓”', foe.zhangbaoLuCard === luCard, 'kept')
    checkZhangbaoLuDiscard(s, foe, [
        card('zb-d2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('zb-d3', BasicCardName.PEACH, CardSuit.HEART, 5),
    ])
    check('授符：弃牌阶段弃至少两张同类型牌后“箓”解除并进弃牌堆',
        foe.zhangbaoLuCard === undefined && !(foe.generalPile ?? []).some((c: any) => c.id === 'zb-lu3')
        && s.discard.some((c: any) => c.id === 'zb-lu3'), JSON.stringify(foe.generalPile))
}

console.log('[张宝·咒缚]')
{
    const s: any = stateWith(['zhangbao', 'machao', 'zhangfei'], 1204)
    const me = s.generals[3]
    const attacker = s.generals[0]
    me.hp = 3
    attacker.hand = [
        card('zbz-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zbz-s2', BasicCardName.DODGE, CardSuit.SPADE, 8),
        card('zbz-h1', BasicCardName.PEACH, CardSuit.HEART, 5),
    ]
    dealDamage(s, attacker, me, 1)
    const ask = findPending(s, 'zhangbao_zhoufu', ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('咒缚：受到伤害后询问观看来源手牌并选花色', !!ask && ask.targetGeneralIndex === 3
        && Array.isArray(pendingCtx(ask).watchHandCards)
        && (pendingCtx(ask).watchHandCards as any[]).length === 3, queue(s))
    if (ask) {
        const res: any = handleRespond(s, HUMAN_PLAYER_ID, { action: CardSuit.SPADE } as any)
        check('咒缚：选花色成功', !(res && 'error' in res), JSON.stringify(res))
        check('咒缚：弃置来源该花色的所有手牌', attacker.hand.length === 1
            && attacker.hand[0].id === 'zbz-h1' && s.discard.some((c: any) => c.id === 'zbz-s1')
            && s.discard.some((c: any) => c.id === 'zbz-s2'),
            attacker.hand.map((c: any) => c.id).join(','))
    }
}

console.log('[夏侯霸·毁驾]')
{
    // 弃自己的装备且造成伤害 -> 摸两张
    const s: any = stateWith(['xiahouba', 'machao', 'zhangfei'], 1205)
    const me = s.generals[3]
    const foe = s.generals[0]
    me.hand = [card('xh-peach', BasicCardName.PEACH, CardSuit.HEART, 3), card('xh-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    me.equip[EquipSlot.WEAPON] = card('xh-wpn', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6)
    foe.hand = []
    foe.hp = 4
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xiahouba_huijia' } as any)
    const pickEq = findPending(s, 'xiahouba_huijia', ResponseType.SKILL_PICK_CARD)
    check('毁驾：询问弃置场上一张装备牌', !!pickEq && (pendingCtx(pickEq).candidateCardIds ?? []).includes('xh-wpn'), queue(s))
    const r1: any = handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'xh-wpn' } as any)
    check('毁驾：弃置装备成功', !(r1 && 'error' in r1), JSON.stringify(r1))
    const targetAsk = findPending(s, 'xiahouba_huijia', ResponseType.SKILL_CHOOSE_TARGET)
    check('毁驾：询问【杀】目标', !!targetAsk && (pendingCtx(targetAsk).candidateIndices ?? []).includes(0), queue(s))
    const r2: any = handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    check('毁驾：使用虚拟杀成功', !(r2 && 'error' in r2), JSON.stringify(r2))
    while (s.pendingResponseQueue.length > 0 && s.pendingResponseQueue[0].type === ResponseType.DODGE) {
        handleRespond(s, pidOf(s, s.pendingResponseQueue[0]), { action: 'decline' } as any)
    }
    check('毁驾：弃自己装备且造成伤害后摸两张牌', me.hand.length === 4 && foe.hp === 3,
        `hand=${me.hand.length} hp=${foe.hp}`)
    check('毁驾：虚拟杀不计入使用次数', (s.attackUsedThisTurn ?? 0) === 0, String(s.attackUsedThisTurn))
    // 弃别人的装备且未造成伤害 -> 弃两张手牌
    const s2: any = stateWith(['xiahouba', 'machao', 'zhangfei'], 1206)
    const me2 = s2.generals[3]
    const foe2 = s2.generals[0]
    me2.hand = [
        card('xh2-a', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('xh2-b', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('xh2-c', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    foe2.equip[EquipSlot.ARMOR] = card('xh2-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2)
    foe2.hand = [card('xh2-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'xiahouba_huijia' } as any)
    handleRespond(s2, HUMAN_PLAYER_ID, { cardId: 'xh2-armor' } as any)
    handleRespond(s2, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    while (s2.pendingResponseQueue.length > 0 && s2.pendingResponseQueue[0].type === ResponseType.DODGE) {
        handleRespond(s2, pidOf(s2, s2.pendingResponseQueue[0]), { cardId: 'xh2-dodge' } as any)
    }
    const discardAsk = findPending(s2, 'xiahouba_huijia_discard', ResponseType.SKILL_PICK_CARD)
    check('毁驾：弃他人装备且未造成伤害后询问弃两张手牌', !!discardAsk && discardAsk.targetGeneralIndex === 3, queue(s2))
    if (discardAsk) {
        const r3: any = handleRespond(s2, HUMAN_PLAYER_ID, { cardIds: ['xh2-a', 'xh2-b'] } as any)
        check('毁驾：弃两张手牌成功', !(r3 && 'error' in r3) && me2.hand.length === 1
            && me2.hand[0].id === 'xh2-c', JSON.stringify(r3))
    }
}

console.log('[夏侯霸·托心]')
{
    const s: any = stateWith(['xiahouba', 'machao', 'zhangfei'], 1207)
    const me = s.generals[3]
    const giver = s.generals[0]
    const other = s.generals[1]
    me.hand = []
    giver.hand = [card('tx-a', BasicCardName.PEACH, CardSuit.HEART, 2), card('tx-b', BasicCardName.DODGE, CardSuit.HEART, 3)]
    giver.equip[EquipSlot.ARMOR] = card('tx-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2)
    giver.hand = giver.hand.filter((c: any) => c.id !== 'tx-removed')
    maybeXiahoubaTuoxinStart(s, me)
    const confirmAsk = findPending(s, 'xiahouba_tuoxin', ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('托心：出牌阶段开始时询问是否发动', !!confirmAsk && confirmAsk.targetGeneralIndex === 3, queue(s))
    if (confirmAsk) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const targetAsk = findPending(s, 'xiahouba_tuoxin', ResponseType.SKILL_CHOOSE_TARGET)
        check('托心：询问交牌的其他角色', !!targetAsk && (pendingCtx(targetAsk).candidateIndices ?? []).includes(0), queue(s))
        if (targetAsk) {
            handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
            const giveAsk = findPending(s, 'xiahouba_tuoxin', ResponseType.SKILL_PICK_CARD)
            check('托心：目标询问交给至少一张牌', !!giveAsk && giveAsk.targetGeneralIndex === 0
                && (pendingCtx(giveAsk).candidateCardIds ?? []).length === 3, queue(s))
            if (giveAsk) {
                const res: any = handleRespond(s, pidOf(s, giveAsk), { cardIds: ['tx-a', 'tx-armor'] } as any)
                check('托心：交牌成功', !(res && 'error' in res) && me.hand.length === 2
                    && giver.hand.length === 1, JSON.stringify(res))
                check('托心：记录本回合受益角色', me.xiahoubaTuoxinTurn === s.turnSerial && me.xiahoubaTuoxinTargetIndex === 0,
                    `${me.xiahoubaTuoxinTurn}/${me.xiahoubaTuoxinTargetIndex}`)
                const giverHand = giver.hand.length
                dealDamage(s, me, other, 1)
                check('托心：夏侯霸造成伤害时其摸一张牌', giver.hand.length === giverHand + 1,
                    `${giverHand}->${giver.hand.length}`)
            }
        }
    }
}

console.log('[夏侯霸·托心接入出牌阶段开始]')
{
    const s: any = stateWith(['xiahouba', 'machao', 'zhangfei'], 1208)
    s.generals[0].hand = [card('tx2-a', BasicCardName.PEACH, CardSuit.HEART, 2)]
    beginActionPhase(s, s.generals[3])
    const ask = findPending(s, 'xiahouba_tuoxin', ResponseType.SKILL_ACTIVATE_CONFIRM)
    check('托心：beginActionPhase 自动询问是否发动', !!ask && ask.targetGeneralIndex === 3, queue(s))
}

finishChecks('刘宏/张宝/夏侯霸技能检查')