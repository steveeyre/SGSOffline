/**
 * 族吴氏 2 组（族吴班 / 族吴苋）攻略内化断言。
 *
 * 覆盖本批按攻略补/改的偏差：
 * - 斩钉仍受本回合【杀】次数限制（命中后占一次，未造成伤害才退还），
 *   出手前校验距离且失败回滚不把装备区的牌挪进手牌；
 * - 移荣只能在自己的出牌阶段发动，选项回执不合手牌余量时不改上限；
 * - 穆荫只能选候选里「当前手牌上限不为全场最大」的同族，且按当前手牌上限动态匹配贵相阶段。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { getHandLimit } from '../../src/engine/game-state'
import { pendingCtx } from '../../src/engine/pending-context'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { maybeGuixiang } from '../../src/engine/turn-judge-phase'
import { runTurnStart } from '../../src/engine/turn-manager'
import { aiRespond } from '../../src/engine/local-ai'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[族吴氏攻略内化]')

{
    // 斩钉：本回合【杀】次数用尽后不能再发动（命中后要占一次次数；未造成伤害才不计）
    const s = build(['wuban_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9601)
    s.pendingResponseQueue = []
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const wb = s.generals[3]
    wb.equip[EquipSlot.WEAPON] = card('zdq-bow', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 3 })
    wb.hand = [
        card('zdq1', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('zdq2', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    s.attackUsedThisTurn = 1
    const blocked = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'wuban_zu_zhanding', targetIndices: [0], cardIds: ['zdq1'],
    } as any)
    check('斩钉：本回合【杀】次数已用尽时拒绝发动',
        !!blocked && !!(blocked as any).error && wb.hand.length === 2
        && (wb.handLimitDelta ?? 0) === 0 && s.attackUsedThisTurn === 1
        && !findPending(s, 'wuban_zu_zhanding'),
        { blocked, hand: wb.hand.length, delta: wb.handLimitDelta, used: s.attackUsedThisTurn })
}

{
    // 斩钉：距离外失败时装备牌留在装备区（不能先弃进弃牌堆再塞回手牌）
    const s = build(['wuban_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9602)
    s.pendingResponseQueue = []
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const wb = s.generals[3]
    wb.equip[EquipSlot.WEAPON] = card('zdw-bow', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
    wb.hand = [card('zdw1', BasicCardName.PEACH, CardSuit.HEART, 4)]
    const far = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'wuban_zu_zhanding', targetIndices: [0], cardIds: ['zdw-bow'],
    } as any)
    check('斩钉：目标在距离外时拒绝且装备区牌不挪到手牌',
        !!far && !!(far as any).error && wb.equip[EquipSlot.WEAPON]?.id === 'zdw-bow'
        && wb.hand.length === 1 && (wb.handLimitDelta ?? 0) === 0,
        { far, weapon: wb.equip[EquipSlot.WEAPON]?.id, hand: wb.hand.map((c: any) => c.id) })
}

{
    // 斩钉：未造成伤害不计入次数，仍可继续使用下一张【杀】/斩钉
    const s = build(['wuban_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9603)
    s.pendingResponseQueue = []
    s.turnSerial = 2
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const wb = s.generals[3]
    const cc = s.generals[0]
    wb.equip[EquipSlot.WEAPON] = card('zdm-bow', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 3 })
    wb.hand = [
        card('zdm1', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('zdm2', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    cc.hand = [card('zdm-dodge', BasicCardName.DODGE, CardSuit.CLUB, 7)]
    const use = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'wuban_zu_zhanding', targetIndices: [0], cardIds: ['zdm1'],
    } as any)
    check('斩钉：视为使用【杀】后询问【闪】', !use && s.attackUsedThisTurn === 0,
        { use, used: s.attackUsedThisTurn })
    handleRespond(s, AI_PLAYER_ID, { cardId: 'zdm-dodge' } as any)
    check('斩钉：被【闪】抵消（未造成伤害）不计入【杀】次数',
        s.attackUsedThisTurn === 0 && cc.hp === cc.maxHp && cc.hand.length === 0,
        { used: s.attackUsedThisTurn, hp: cc.hp, hand: cc.hand.map((c: any) => c.id) })
    const second = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'wuban_zu_zhanding', targetIndices: [0], cardIds: ['zdm2'],
    } as any)
    check('斩钉：未造成伤害后仍可再发动斩钉',
        !second || !(second as any).error,
        second)
}

{
    // 移荣：只能在出牌阶段发动
    const s = build(['wuxian_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9604)
    s.pendingResponseQueue = []
    s.turnSerial = 3
    s.turnPhase = TurnPhase.JUDGE
    s.activeGeneralIndex = 3
    const wx = s.generals[3]
    wx.hand = [card('yrp1', BasicCardName.PEACH, CardSuit.HEART, 4)]
    const noPhase = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wuxian_zu_yirong' } as any)
    check('移荣：非出牌阶段不可发动且不扣次数',
        !!noPhase && !!(noPhase as any).error && (wx.yirongUsesPhase ?? 0) === 0
        && !findPending(s, 'wuxian_zu_yirong_choice'),
        { noPhase, uses: wx.yirongUsesPhase, queue: queue(s) })
}

{
    // 移荣：手牌多于上限时只能选「弃至上限」，塞入「摸至」分支不能扣上限
    const s = build(['wuxian_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9605)
    s.pendingResponseQueue = []
    s.turnSerial = 4
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const wx = s.generals[3]
    wx.hp = 2 // 手牌上限 2
    wx.hand = [
        card('yrd1', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('yrd2', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
        card('yrd3', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ]
    s.deck = Array.from({ length: 4 }, (_, i) =>
        card('yrd-deck' + i, BasicCardName.DODGE, CardSuit.CLUB, i + 2))
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wuxian_zu_yirong' } as any)
    check('移荣：手牌多于上限时询问弃牌', !!findPending(s, 'wuxian_zu_yirong_choice'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'draw' } as any)
    check('移荣：手牌多于上限时「摸至」分支不生效、不扣上限',
        wx.hand.length === 3 && (wx.handLimitDelta ?? 0) === 0,
        { hand: wx.hand.length, delta: wx.handLimitDelta })
}

{
    // 穆荫：候选只含手牌上限不为全场最大的同族；硬塞非候选角色不生效
    const s = build(['wuxian_zu', 'wuban_zu', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9606)
    s.pendingResponseQueue = []
    s.turnSerial = 5
    s.activeGeneralIndex = 3
    const wx = s.generals[3]
    const wb = s.generals[4]
    wx.hp = 2
    wb.hp = 4
    s.generals[0].hp = 4
    runTurnStart(s)
    const ask = findPending(s, 'wuxian_zu_muyin_target')
    const cands = ask ? (pendingCtx(ask).candidateIndices ?? []) : []
    check('穆荫：候选只包含非全场最大的同族角色',
        !!ask && cands.includes(3) && !cands.includes(4),
        { cands, queue: queue(s) })
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    check('穆荫：非候选（已是全场最大）的同族不会获得上限+1',
        (wb.muyinBonus ?? 0) === 0 && (wx.muyinBonus ?? 0) === 0,
        { wb: wb.muyinBonus, wx: wx.muyinBonus })
}

{
    // 贵相：X 取发动时的当前手牌上限（可被移荣改变），不是回合开始时的旧值
    const s = build(['wuxian_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9607)
    s.pendingResponseQueue = []
    s.turnSerial = 6
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.DRAW
    const wx = s.generals[3]
    wx.hp = 2
    wx.handLimitDelta = 1
    check('贵相：手牌上限由2变3后，第3个阶段（摸牌）改为出牌阶段',
        getHandLimit(wx, s.generals) === 3 && maybeGuixiang(s, wx, 'draw') === true
        && wx.guixiangPhases === 3 && (s.turnPhase as TurnPhase) === TurnPhase.ACTION
        && wx.guixiangResumePhase === 'draw',
        { limit: getHandLimit(wx, s.generals), phases: wx.guixiangPhases, phase: s.turnPhase, resume: wx.guixiangResumePhase })
}

{
    // 穆荫·AI：候选里同时有自己和同族队友时，优先给自己（吴苋按当前上限规划贵相；吴班先补上限再斩钉）
    const s = build(['wuxian_zu', 'wuban_zu', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9608)
    const wx = s.generals[3]
    const wb = s.generals[4]
    wx.hp = 2
    wb.hp = 3
    s.generals[0].hp = 4
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: 3,
        context: {
            skillId: 'wuxian_zu_muyin_target', skillName: '穆荫',
            description: '令一名手牌上限不为全场最大的同族角色手牌上限+1',
            candidateIndices: [3, 4],
        },
    } as any]
    aiRespond(s, wx.playerId)
    check('穆荫·AI：候选含自己时优先给自己补上限',
        wx.muyinBonus === 1 && (wb.muyinBonus ?? 0) === 0,
        { wx: wx.muyinBonus, wb: wb.muyinBonus })
}

finishChecks('族吴氏攻略内化')