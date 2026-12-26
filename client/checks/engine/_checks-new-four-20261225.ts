/**
 * 界曹节（守玺/惠民）、SP孙鲁育（魅步/穆穆/☆止息）、陈泰（救陷/沉勇）、
 * 董予安（和煦/泽光/承恩）与刘兰芝【相赴】改版。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, EquipSlot, EquipmentCardName,
    ResponseType, TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById, getSkillDefById } from '../../src/engine/generals'
import {
    dealDamage, handleRespond, handleUseCard, handleUseSkill, processAutoExecutePending,
} from '../../src/engine/game-actions'
import { applyCardTargetedHooks } from '../../src/engine/rule-hooks'
import { getHandLimit } from '../../src/engine/game-state'
import { currentPhaseKey } from '../../src/engine/game-actions/base'
import { runTurnStart } from '../../src/engine/turn-start-phase'
import { maybeChentaiChenyongEnd } from '../../src/engine/game-actions/chentai-skills'
import { maybeDongyuanChengenTurnEnd, resolveDongyuanChengenPindian } from '../../src/engine/game-actions/dongyuan-skills'
import { maybeSunluyuSpActionStart } from '../../src/engine/game-actions/sunluyu-sp-skills'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[界曹节 / SP孙鲁育 / 陈泰 / 董予安 / 刘兰芝相赴]')

// ── 定义与元数据 ──
{
    const cj = getGeneralById('caojie_jie')!
    check('界曹节 定义（群·3体力·女；守玺/惠民）',
        !!cj && cj.name === '界曹节' && cj.maxHp === 3 && cj.kingdom === 'qun' && cj.gender === 'female'
        && JSON.stringify(cj.skills.map(s => s.name)) === JSON.stringify(['守玺', '惠民'])
        && BRAWL_POOL_IDS.includes('caojie_jie'),
        cj && { name: cj.name, maxHp: cj.maxHp, kingdom: cj.kingdom, skills: cj.skills.map(s => s.name) })

    const sly = getGeneralById('sunluyu_sp')!
    check('SP孙鲁育 定义（吴·3体力·女；魅步/穆穆/☆止息）',
        !!sly && sly.name === 'SP孙鲁育' && sly.maxHp === 3 && sly.kingdom === 'wu' && sly.gender === 'female'
        && JSON.stringify(sly.skills.map(s => s.name)) === JSON.stringify(['魅步', '穆穆', '☆止息'])
        && BRAWL_POOL_IDS.includes('sunluyu_sp')
        && getGeneralById('sunluyu')?.id === 'sunluyu'
        && getSkillDefById('sunluyu_sp_zhixi')?.name === '☆止息',
        sly && { name: sly.name, maxHp: sly.maxHp, kingdom: sly.kingdom, skills: sly.skills.map(s => s.name) })

    const ct = getGeneralById('chentai')!
    check('陈泰 定义（魏·4体力·男；救陷/沉勇）',
        !!ct && ct.name === '陈泰' && ct.maxHp === 4 && ct.kingdom === 'wei' && ct.gender === 'male'
        && JSON.stringify(ct.skills.map(s => s.name)) === JSON.stringify(['救陷', '沉勇'])
        && BRAWL_POOL_IDS.includes('chentai'),
        ct && { name: ct.name, maxHp: ct.maxHp, kingdom: ct.kingdom, skills: ct.skills.map(s => s.name) })

    const dy = getGeneralById('dongyuan')!
    check('董予安 定义（群·3体力·女；和煦/泽光/承恩）',
        !!dy && dy.name === '董予安' && dy.maxHp === 3 && dy.kingdom === 'qun' && dy.gender === 'female'
        && JSON.stringify(dy.skills.map(s => s.name)) === JSON.stringify(['和煦', '泽光', '承恩'])
        && BRAWL_POOL_IDS.includes('dongyuan')
        && getSkillDefById('dongyuan_hexu')?.name === '和煦',
        dy && { name: dy.name, maxHp: dy.maxHp, kingdom: dy.kingdom, skills: dy.skills.map(s => s.name) })

    const xf = getSkillDefById('liulanzhi_xiangfu')
    check('刘兰芝·相赴 描述改为每回合每项限一次、其他异性角色',
        !!xf && xf.description.includes('每回合每项限一次') && xf.description.includes('选择一名其他异性角色')
        && !xf.description.includes('每轮每项限一次'),
        xf?.description)
}

// ── 守玺（界曹节） ──
{
    const s = build(['caojie_jie', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 2701)
    const cj = s.generals[3]
    const caocao = s.generals[0]
    s.pendingResponseQueue = []
    s.turnSerial = 1
    s.deck = Array.from({ length: 8 }, (_, i) =>
        card(`sx-deck-${i}`, BasicCardName.DODGE, CardSuit.DIAMOND, i + 2))
    const sameName = card('sx-same', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const extra = card('sx-extra', BasicCardName.DODGE, CardSuit.HEART, 3)
    const keep = card('sx-keep', BasicCardName.PEACH, CardSuit.HEART, 4)
    cj.hand = [sameName, extra, keep]
    const damageCard = card('sx-dmg', BasicCardName.ATTACK, CardSuit.CLUB, 8)
    applyCardTargetedHooks(s, caocao, damageCard, [cj])
    const ask = findPending(s, 'caojie_jie_shouxi')
    check('守玺：成为伤害牌目标后询问是否发动', !!ask, ask?.context)

    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const pick = findPending(s, 'caojie_jie_shouxi_pick')
    check('守玺：确认后选择包含同名牌的手牌',
        !!pick && (pick.context as any).candidateCardIds.includes('sx-same'),
        pick?.context)
    const hpBefore = caocao.hp
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['sx-same', 'sx-extra'] } as any)
    check('守玺：弃置包含同名牌的手牌并对使用者造成1点伤害',
        caocao.hp === hpBefore - 1
        && !cj.hand.some(c => c.id === 'sx-same' || c.id === 'sx-extra')
        && s.discard.some(c => c.id === 'sx-same'),
        { hp: caocao.hp, hand: cj.hand.map(c => c.id) })
    processAutoExecutePending(s)
    const limit = getHandLimit(cj, s.generals)
    check('守玺：未受伤摸至手牌上限',
        cj.hand.length === limit && cj.caojieJieShouxiCardId === undefined,
        { hand: cj.hand.length, limit, cardId: cj.caojieJieShouxiCardId })

    // 每回合限一次
    applyCardTargetedHooks(s, caocao, card('sx-dmg2', BasicCardName.ATTACK, CardSuit.SPADE, 9), [cj])
    check('守玺：每回合限一次', !findPending(s, 'caojie_jie_shouxi'), s.pendingResponseQueue)

    // 伤害牌实际造成伤害：不摸牌
    const s2 = build(['caojie_jie', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 2702)
    const cj2 = s2.generals[3]
    const cCao = s2.generals[0]
    s2.pendingResponseQueue = []
    s2.turnSerial = 2
    s2.deck = Array.from({ length: 8 }, (_, i) =>
        card(`sx2-deck-${i}`, BasicCardName.DODGE, CardSuit.CLUB, i + 2))
    cj2.hand = [
        card('sx2-same', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('sx2-keep', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    const dmg2 = card('sx2-dmg', BasicCardName.ATTACK, CardSuit.CLUB, 9)
    applyCardTargetedHooks(s2, cCao, dmg2, [cj2])
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s2, HUMAN_PLAYER_ID, { cardIds: ['sx2-same'] } as any)
    dealDamage(s2, cCao, cj2, 1, dmg2.id)
    processAutoExecutePending(s2)
    check('守玺：伤害牌命中后不摸牌',
        cj2.hand.length === 1 && s2.log.some((l: any) => l.text?.includes?.('不摸牌')),
        { hand: cj2.hand.length, log: s2.log.slice(-3) })
}

// ── 惠民（界曹节） ──
{
    const s = build(['caojie_jie', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 2703)
    const cj = s.generals[3]
    const ally = s.generals[4]
    const rich = s.generals[5]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 10
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 8 }, (_, i) =>
        card(`hm-deck-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 2))
    cj.hand = [card('hm-cj-1', BasicCardName.DODGE, CardSuit.SPADE, 2)]
    ally.hand = [card('hm-ally-1', BasicCardName.DODGE, CardSuit.CLUB, 3)]
    rich.hp = 4
    rich.hand = Array.from({ length: 5 }, (_, i) =>
        card(`hm-rich-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 5))
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'caojie_jie_huimin' } as any)
    const ask = findPending(s, 'caojie_jie_huimin')
    check('惠民：出牌阶段限一次且包含自己', !!ask, ask?.context)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [4, 5] } as any)
    check('惠民：自己与合法目标各摸一张，超手牌者不摸',
        cj.hand.length === 2 && ally.hand.length === 2 && rich.hand.length === 5
        && cj.caojieJieHuiminBonus === 2,
        { cj: cj.hand.length, ally: ally.hand.length, rich: rich.hand.length, bonus: cj.caojieJieHuiminBonus })
    check('惠民：手牌上限增加 X',
        getHandLimit(cj, s.generals) === cj.maxHp + 2,
        { limit: getHandLimit(cj, s.generals), maxHp: cj.maxHp })

    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'caojie_jie_huimin' } as any)
    check('惠民：同一出牌阶段限一次',
        !findPending(s, 'caojie_jie_huimin') && cj.caojieJieHuiminUsedPhase === currentPhaseKey(s),
        { pending: s.pendingResponseQueue, used: cj.caojieJieHuiminUsedPhase })

    // 下个回合开始清除手牌上限加成
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.TURN_START
    s.deck = [card('hm-draw', BasicCardName.DODGE, CardSuit.SPADE, 2)]
    runTurnStart(s)
    check('惠民：手牌上限加成在下个回合开始时清除',
        (cj.caojieJieHuiminBonus ?? 0) === 0 && getHandLimit(cj, s.generals) === cj.maxHp,
        { bonus: cj.caojieJieHuiminBonus, limit: getHandLimit(cj, s.generals) })
}

// ── 魅步 + ☆止息（SP孙鲁育） ──
{
    const s = build(['sunluyu_sp', 'zhangfei', 'huatuo'], ['caocao', 'zhenji', 'machao'], 2704)
    const owner = s.generals[3]
    const target = s.generals[4]
    s.turnSerial = 20
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 4
    s.pendingResponseQueue = []
    owner.hand = [card('mb-discard', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    target.hand = [
        card('mb-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('mb-zx', BasicCardName.DODGE, CardSuit.CLUB, 5),
    ]
    maybeSunluyuSpActionStart(s, target)
    const ask = findPending(s, 'sunluyu_sp_meibu')
    check('魅步：其他角色出牌阶段开始时询问', !!ask, ask?.context)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const pick = findPending(s, 'sunluyu_sp_meibu_pick')
    check('魅步：确认后进入选牌', !!pick, pick?.context)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['mb-discard'] } as any)
    check('魅步：弃牌后目标本阶段获得止息',
        owner.hand.length === 0
        && target.sunluyuSpZhixiPhaseKey === currentPhaseKey(s)
        && target.sunluyuSpZhixiOwnerIndex === 3
        && target.sunluyuSpZhixiSuit === CardSuit.CLUB,
        { ownerHand: owner.hand, phaseKey: target.sunluyuSpZhixiPhaseKey, suit: target.sunluyuSpZhixiSuit })

    // 目标使用【杀】触发止息，须弃一张手牌；同花色被孙鲁育获得
    const zxUseRes = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'mb-slash', targetIndices: [3] } as any)
    const zx = findPending(s, 'sunluyu_sp_zhixi_pick')
    check('止息：使用杀被迫弃手牌', !!zx, {
        res: zxUseRes, queue: s.pendingResponseQueue.map((p: any) => p.context?.skillId),
        phase: s.turnPhase, active: s.activeGeneralIndex, key: currentPhaseKey(s), zk: target.sunluyuSpZhixiPhaseKey,
        log: s.log.slice(-3),
    })
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['mb-zx'] } as any)
    check('魅步：止息弃同花色牌被孙鲁育获得',
        owner.hand.some(c => c.id === 'mb-zx') && !target.hand.some(c => c.id === 'mb-zx'),
        { ownerHand: owner.hand.map(c => c.id), targetHand: target.hand.map(c => c.id) })

    // 不在攻击范围内不询问
    const s2 = build(['sunluyu_sp', 'zhangfei', 'huatuo'], ['caocao', 'zhenji', 'machao'], 2705)
    const owner2 = s2.generals[3]
    const far = s2.generals[5]
    s2.turnSerial = 21
    s2.turnPhase = TurnPhase.ACTION
    s2.activeGeneralIndex = 5
    s2.pendingResponseQueue = []
    owner2.hand = [card('mb2-discard', BasicCardName.DODGE, CardSuit.HEART, 2)]
    maybeSunluyuSpActionStart(s2, far)
    check('魅步：不在攻击范围内不询问', !findPending(s2, 'sunluyu_sp_meibu'), s2.pendingResponseQueue)
}

// ── 穆穆（SP孙鲁育） ──
{
    const s = build(['sunluyu_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 2706)
    const sly = s.generals[3]
    const other = s.generals[4]
    s.turnSerial = 30
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    const weapon = card('mm-eq', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    other.equip[EquipSlot.WEAPON] = weapon
    maybeSunluyuSpActionStart(s, sly)
    const ask = findPending(s, 'sunluyu_sp_mumu')
    check('穆穆：出牌阶段开始时询问', !!ask, ask?.context)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'discard' } as any)
    const choose = findPending(s, 'sunluyu_sp_mumu')
    check('穆穆：弃置分支选择目标', !!choose && (choose.context as any).candidateIndices?.includes(4), choose?.context)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    const pick = findPending(s, 'sunluyu_sp_mumu_pick')
    check('穆穆：弃置分支选择装备牌',
        !!pick && (pick.context as any).candidateCardIds?.includes('mm-eq'), pick?.context)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['mm-eq'] } as any)
    const mmDiscardOk = !other.equip[EquipSlot.WEAPON] && s.discard.some(c => c.id === 'mm-eq')
        && (sly.slashLimitDelta ?? 0) === 1
    check('穆穆：弃装备进入弃牌堆且出杀次数上限+1',
        mmDiscardOk,
        { equip: other.equip, delta: sly.slashLimitDelta })

    // 获得分支
    const s2 = build(['sunluyu_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 2707)
    const sly2 = s2.generals[3]
    const other2 = s2.generals[4]
    s2.turnSerial = 31
    s2.turnPhase = TurnPhase.ACTION
    s2.activeGeneralIndex = 3
    s2.pendingResponseQueue = []
    const armor = card('mm2-eq', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    other2.equip[EquipSlot.ARMOR] = armor
    maybeSunluyuSpActionStart(s2, sly2)
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'gain' } as any)
    handleRespond(s2, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    handleRespond(s2, HUMAN_PLAYER_ID, { cardIds: ['mm2-eq'] } as any)
    const mmGainOk = sly2.hand.some(c => c.id === 'mm2-eq') && !other2.equip[EquipSlot.ARMOR]
        && (sly2.slashLimitDelta ?? 0) === -1
    check('穆穆：获得装备进手牌且出杀次数上限-1',
        mmGainOk,
        { hand: sly2.hand.map(c => c.id), equip: other2.equip, delta: sly2.slashLimitDelta })
    check('穆穆：弃装备与获得装备分支', mmDiscardOk && mmGainOk,
        { discard: mmDiscardOk, gain: mmGainOk })
    check('穆穆：弃装备出杀上限+1且获得装备-1', mmDiscardOk && mmGainOk,
        { discard: mmDiscardOk, gain: mmGainOk })
}

// ── 救陷 + 沉勇（陈泰） ──
{
    const s = build(['chentai', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 2708)
    const ct = s.generals[3]
    const target = s.generals[0]
    s.turnSerial = 40
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 8 }, (_, i) =>
        card(`jx-deck-${i}`, BasicCardName.DODGE, CardSuit.DIAMOND, i + 2))
    ct.hand = [
        card('jx-1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('jx-2', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('jx-3', BasicCardName.DODGE, CardSuit.SPADE, 4),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'chentai_jiuxian' } as any)
    const pick = findPending(s, 'chentai_jiuxian_pick')
    check('救陷：出牌阶段限一次并重铸半数手牌',
        !!pick && (pick.context as any).count === 2 && (pick.context as any).skillName === '救陷',
        pick?.context)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['jx-1', 'jx-2'] } as any)
    const choose = findPending(s, 'chentai_jiuxian_target')
    check('救陷：重铸后选择决斗目标',
        !!choose && ct.hand.length === 3 && ct.hand.some(c => c.id === 'jx-deck-0') && !!ct.chentaiJiuxianUsedPhase,
        { hand: ct.hand.map(c => c.id), used: ct.chentaiJiuxianUsedPhase })
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('救陷：视为使用决斗',
        s.log.some((l: any) => l.text?.includes?.('视为对') && l.text?.includes?.('使用一张【决斗】')),
        s.log.slice(-4))

    // 决斗造成伤害后的回复（直接用独立局面验证余下流程，避免残余无懈窗口）
    const sHeal = build(['chentai', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 27081)
    const ctHeal = sHeal.generals[3]
    const duelTarget = sHeal.generals[1]
    sHeal.pendingResponseQueue = []
    sHeal.turnSerial = 41
    sHeal.turnPhase = TurnPhase.ACTION
    sHeal.activeGeneralIndex = 3
    ctHeal.chentaiJiuxianDuelCardId = 'vduel-1'
    ctHeal.chentaiJiuxianDuelTargetIndex = 1
    dealDamage(sHeal, ctHeal, duelTarget, 1, 'vduel-1')
    const heal = findPending(sHeal, 'chentai_jiuxian_heal')
    const healCands = ((heal?.context as any)?.candidateIndices as number[] | undefined) ?? []
    check('救陷：决斗造成伤害后可令攻击范围内角色回复体力',
        !!heal && healCands.length > 0,
        heal?.context)
    if (heal && healCands.length > 0) {
        const healIdx = healCands[0]
        const healedGeneral = sHeal.generals[healIdx]
        healedGeneral.hp = Math.max(1, healedGeneral.maxHp - 1)
        const hpBefore = healedGeneral.hp
        const healRes = handleRespond(sHeal, HUMAN_PLAYER_ID, { targetIndex: healIdx } as any)
        check('救陷：选择目标攻击范围内的角色回复1点体力', healedGeneral.hp === hpBefore + 1,
            { hpBefore, hp: healedGeneral.hp, healIdx, healRes, pending: sHeal.pendingResponseQueue.map((p: any) => p.context?.skillId) })
    }
}

// ── 沉勇（陈泰） ──
{
    const s = build(['chentai', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 2709)
    const ct = s.generals[3]
    s.turnSerial = 50
    s.turnPhase = TurnPhase.TURN_END
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    s.deck = [
        card('cy-1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('cy-2', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('cy-3', BasicCardName.DODGE, CardSuit.SPADE, 4),
    ]
    ct.usedCardCategories = [CardCategory.BASIC, CardCategory.TRICK]
    maybeChentaiChenyongEnd(s, ct)
    const ask = findPending(s, 'chentai_chenyong')
    check('沉勇：结束阶段按用牌类别数摸牌', !!ask && (ask.context as any).chentai_chenyong_count === 2, ask?.context)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('沉勇：确认后摸X张牌', ct.hand.length === 2 && ct.hand.some(c => c.id === 'cy-1'), ct.hand.map(c => c.id))
}

// ── 和煦（董予安） ──
{
    const s = build(['dongyuan', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 2710)
    const dy = s.generals[3]
    dy.hand = [
        card('hx-basic', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('hx-trick', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK, { trickType: TrickType.INSTANT }),
        card('hx-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    dy.equip[EquipSlot.ARMOR] = card('hx-equip', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    check('和煦：按非伤害牌类别提升手牌上限',
        getHandLimit(dy, s.generals) === dy.maxHp + 3,
        { limit: getHandLimit(dy, s.generals), maxHp: dy.maxHp })
}

// ── 泽光（董予安） ──
{
    const s = build(['dongyuan', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 2711)
    const dy = s.generals[3]
    const ally = s.generals[4]
    const attacker = s.generals[0]
    s.turnSerial = 60
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 6 }, (_, i) =>
        card(`zg-deck-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 2))
    dy.hand = [
        card('zg-1', BasicCardName.DODGE, CardSuit.SPADE, 2),
        card('zg-2', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zg-3', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('zg-4', BasicCardName.WINE, CardSuit.SPADE, 5),
    ]
    const dmg = card('zg-dmg', BasicCardName.ATTACK, CardSuit.CLUB, 8)
    applyCardTargetedHooks(s, attacker, dmg, [dy])
    const ask = findPending(s, 'dongyuan_zeguang')
    check('泽光：成为伤害牌目标后重铸至多三张', !!ask, ask?.context)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const pick = findPending(s, 'dongyuan_zeguang_pick')
    check('泽光：手牌多于三张时选择三张重铸',
        !!pick && (pick.context as any).count === 3, pick?.context)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zg-1', 'zg-2', 'zg-3'] } as any)
    const recastIds = dy.dongyuanZeguangRecastIds ?? []
    check('泽光：重铸三张并记录新摸的牌',
        recastIds.length === 3 && recastIds.every(id => dy.hand.some(c => c.id === id)),
        { recastIds, hand: dy.hand.map(c => c.id) })

    // 实际受到伤害后分配重铸牌
    dealDamage(s, attacker, dy, 1, dmg.id)
    const give = findPending(s, 'dongyuan_zeguang_give')
    check('泽光：实际受伤后可令一名角色获得重铸牌', !!give, give?.context)
    if (give) {
        const giveId = recastIds.find(id => dy.hand.some(c => c.id === id))
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndex: 4 } as any)
        check('泽光：重铸牌交给所选角色',
            !!giveId && ally.hand.some(c => c.id === giveId) && !dy.hand.some(c => c.id === giveId),
            { giveId, ally: ally.hand.map(c => c.id), dy: dy.hand.map(c => c.id) })
    }

    // 不足三张全部重铸
    const s2 = build(['dongyuan', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 2712)
    const dy2 = s2.generals[3]
    s2.turnSerial = 61
    s2.pendingResponseQueue = []
    s2.deck = [
        card('zg2-deck-0', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zg2-deck-1', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    dy2.hand = [
        card('zg2-1', BasicCardName.DODGE, CardSuit.SPADE, 2),
        card('zg2-2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    applyCardTargetedHooks(s2, s2.generals[0], card('zg2-dmg', BasicCardName.ATTACK, CardSuit.SPADE, 8), [dy2])
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('泽光：不足三张全部重铸',
        !findPending(s2, 'dongyuan_zeguang_pick')
        && (dy2.dongyuanZeguangRecastIds ?? []).length === 2
        && dy2.hand.some(c => c.id === 'zg2-deck-0'),
        { recastIds: dy2.dongyuanZeguangRecastIds, hand: dy2.hand.map(c => c.id) })
}

// ── 承恩（董予安） ──
{
    const s = build(['dongyuan', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 2713)
    const dy = s.generals[3]
    const active = s.generals[0]
    s.turnSerial = 70
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.pendingResponseQueue = []
    dy.hand = [
        card('cg-a', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('cg-b', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    active.hand = [
        card('cg-c', BasicCardName.DODGE, CardSuit.CLUB, 3),
        card('cg-d', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    maybeDongyuanChengenTurnEnd(s, active)
    const ask = findPending(s, 'dongyuan_chengen')
    check('承恩：回合结束时拼点并可使用拼点牌', !!ask, ask?.context)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndex: 0 } as any)
    check('承恩：确认后对其他角色发起拼点',
        s.pindian?.skillId === 'dongyuan_chengen' && s.pindian?.initiatorIndex === 3 && s.pindian?.opponentIndex === 0,
        s.pindian)

    // 手牌条件不满足不询问
    const sNo = build(['dongyuan', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 2714)
    const dyNo = sNo.generals[3]
    const activeNo = sNo.generals[0]
    sNo.turnSerial = 71
    sNo.pendingResponseQueue = []
    dyNo.hand = [card('cgn-a', BasicCardName.DODGE, CardSuit.HEART, 2)]
    activeNo.hand = [
        card('cgn-c', BasicCardName.DODGE, CardSuit.CLUB, 3),
        card('cgn-d', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('cgn-e', BasicCardName.PEACH, CardSuit.HEART, 5),
    ]
    maybeDongyuanChengenTurnEnd(sNo, activeNo)
    check('承恩：手牌条件不满足不询问', !findPending(sNo, 'dongyuan_chengen'), sNo.pendingResponseQueue)

    // 拼点赢：可使用拼点牌（无距离限制）
    const sWin = build(['dongyuan', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'machao'], 2715)
    const dyWin = sWin.generals[3]
    const foe = sWin.generals[0]
    sWin.turnSerial = 72
    sWin.turnPhase = TurnPhase.ACTION
    sWin.activeGeneralIndex = 3
    sWin.pendingResponseQueue = []
    const winA = card('cg-win-a', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    const winB = card('cg-win-b', BasicCardName.DODGE, CardSuit.HEART, 2)
    sWin.discard = [winA, winB]
    resolveDongyuanChengenPindian(sWin, dyWin, foe, true, winA, winB)
    const useAsk = sWin.pendingResponseQueue.find((p: any) => p.context?.skillId === 'dongyuan_chengen_use')
    check('承恩：拼点赢可使用拼点牌',
        !!useAsk && (useAsk.context as any).options?.some((o: any) => o.action === 'use:cg-win-a'),
        { ctx: useAsk?.context, contexts: sWin.pendingResponseQueue.map((p: any) => p.context), discard: sWin.discard.map(c => c.id), log: sWin.log })
    handleRespond(sWin, HUMAN_PLAYER_ID, { action: 'use:cg-win-a' } as any)
    const targetAsk = sWin.pendingResponseQueue.find((p: any) => p.context?.skillId === 'dongyuan_chengen_target')
    check('承恩：拼点牌【杀】无距离限制可选任意其他角色',
        !!targetAsk && (targetAsk.context as any).candidateIndices?.includes(0)
        && (targetAsk.context as any).candidateIndices?.includes(5),
        targetAsk?.context)
    handleRespond(sWin, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('承恩：拼点牌【杀】使用后进入结算',
        sWin.log.some((l: any) => l.text?.includes?.('使用拼点牌')),
        sWin.log.slice(-3))

    // 拼点没赢：对手可对董予安使用一张实体【杀】
    const sLose = build(['dongyuan', 'huatuo', 'sunquan'], ['zhenji', 'machao', 'caocao'], 2716)
    const dyLose = sLose.generals[3]
    const foeLose = sLose.generals[2]
    sLose.turnSerial = 73
    sLose.turnPhase = TurnPhase.ACTION
    sLose.activeGeneralIndex = 3
    sLose.pendingResponseQueue = []
    foeLose.hand = [card('cg-lose-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    resolveDongyuanChengenPindian(sLose, dyLose, foeLose, false, undefined, undefined)
    const slashAsk = sLose.pendingResponseQueue.find((p: any) => p.context?.skillId === 'dongyuan_chengen_slash')
    check('承恩：拼点没赢对手可对其使用杀',
        !!slashAsk && (slashAsk.context as any).skillName === '承恩',
        { ctx: slashAsk?.context, contexts: sLose.pendingResponseQueue.map((p: any) => p.context), hand: foeLose.hand.map(c => c.id) })
    handleRespond(sLose, AI_PLAYER_ID, { action: 'confirm' } as any)
    check('承恩：对手确认后使用手牌中的【杀】',
        !foeLose.hand.some(c => c.id === 'cg-lose-slash')
        && sLose.log.some((l: any) => l.text?.includes?.('【承恩】') && l.text?.includes?.('使用')),
        { hand: foeLose.hand.map(c => c.id), log: sLose.log.slice(-3) })
}

// ── 相赴（刘兰芝）：每回合每项限一次 + 其他异性角色 ──
{
    const s = build(['liulanzhi', 'sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'], 2717)
    const llz = s.generals[3]
    s.turnSerial = 80
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    llz.xiangfuTurn = 79
    llz.xiangfuUsed = [1, 2, 3, 4]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'liulanzhi_xiangfu' } as any)
    const ask = findPending(s, 'liulanzhi_xiangfu')
    const cands = (ask?.context as any)?.candidateIndices as number[] | undefined
    check('相赴：每回合每项限一次且其他异性角色可选',
        !!ask && llz.xiangfuTurn === 80 && (llz.xiangfuUsed ?? []).length === 0
        && !!cands && cands.includes(4) && !cands.includes(5),
        { ask: ask?.context, used: llz.xiangfuUsed, turn: llz.xiangfuTurn })

    // 同一回合四项用尽后不再询问
    s.pendingResponseQueue = []
    llz.xiangfuTurn = 80
    llz.xiangfuUsed = [1, 2, 3, 4]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'liulanzhi_xiangfu' } as any)
    check('相赴：同一回合四项用尽后不可再发动',
        !findPending(s, 'liulanzhi_xiangfu'),
        s.pendingResponseQueue)
}

finishChecks('乱斗池新将：界曹节 / SP孙鲁育 / 陈泰 / 董予安 / 刘兰芝')