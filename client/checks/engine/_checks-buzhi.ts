/**
 * 步骘 / 族吴班 / 陆郁生 检查。
 *
 * 覆盖：弘德的一次性得失判定与目标补牌、定叛的限次/二选一、
 * 斩钉的「命中后计数 + 手牌整理」与手牌上限 -1、
 * 润微的友敌两种走向、藏心的牌堆底摸牌与红桃防伤。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, TurnPhase,
} from 'sgsoffline-shared'
import { BRAWL_POOL_IDS } from '../../src/engine/generals'
import { pendingCtx } from '../../src/engine/pending-context'
import { getHandLimit } from '../../src/engine/game-state'
import {
    dealDamage, handleRespond, handleUseSkill, syncCardState,
} from '../../src/engine/game-actions'
import { enterDiscardPhase } from '../../src/engine/turn-discard-phase'
import { drawForTurn } from '../../src/engine/turn-phase-flow'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[步骘：弘德 / 定叛]')
{
    check('步骘在乱斗池', BRAWL_POOL_IDS.includes('buzhi'))
    const s = build(['buzhi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1501)
    s.pendingResponseQueue = []
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = [
        card('bd1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('bd2', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('bd3', BasicCardName.ATTACK, CardSuit.DIAMOND, 5),
        card('bd4', BasicCardName.ATTACK, CardSuit.HEART, 6),
        card('bd5', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('bd6', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ]
    const bz = s.generals[3]
    bz.hand = []
    syncCardState(s, 3)
    bz.hand = [
        card('hd1', BasicCardName.DODGE, CardSuit.CLUB, 5),
        card('hd2', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    syncCardState(s, 3)
    check('弘德：一次性获得两张牌 → 排上询问', !!findPending(s, 'buzhi_hongde'))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hongde_draw' } as any)
    check('弘德：发动后进入选目标', !!findPending(s, 'buzhi_hongde_target'))
    const before4 = s.generals[4].hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    check('弘德：目标摸一张', s.generals[4].hand.length === before4 + 1, s.generals[4].hand.length)
    // 只获得一张牌不询问
    s.pendingResponseQueue = []
    bz.hand.push(card('hd3', BasicCardName.ATTACK, CardSuit.SPADE, 7))
    syncCardState(s, 3)
    check('弘德：只获得一张牌不询问', !findPending(s, 'buzhi_hongde'))

    // 定叛：本回合使用过的类别数 = 0 时上限为 0；先补两类再测「场上无人有装备」
    bz.usedCardCategories = ['basic']
    const noEquip = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'buzhi_dingpan' } as any)
    check('定叛：场上无人有装备时拒绝', !!noEquip && !!noEquip.error, noEquip)
    const cc = s.generals[0]
    cc.equip[EquipSlot.WEAPON] = card('eq1', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
    bz.usedCardCategories = ['basic', 'trick', 'equip']
    const use1 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'buzhi_dingpan' } as any)
    check('定叛：排上选目标', !use1 && !!findPending(s, 'buzhi_dingpan_target'), use1)
    const ccHand = cc.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('定叛：目标先摸一张', cc.hand.length === ccHand + 1, cc.hand.length)
    check('定叛：目标进入二选一', !!findPending(s, 'buzhi_dingpan_choice'))
    const ccHp = cc.hp
    handleRespond(s, AI_PLAYER_ID, { action: 'dingpan_recall' } as any)
    check('定叛：收回装备 → 装备回手牌', !cc.equip[EquipSlot.WEAPON], cc.equip[EquipSlot.WEAPON])
    check('定叛：收回装备 → 受到1点伤害', cc.hp === ccHp - 1, cc.hp)

    // 第二项：令步骘弃置其两张牌（手牌优先，手牌不够再吃装备）
    cc.equip[EquipSlot.ARMOR] = card('eq2', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    const ccHandBefore2 = cc.hand.length
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'buzhi_dingpan' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'dingpan_discard' } as any)
    const dpPick = findPending(s, 'buzhi_dingpan_discard')
    check('定叛：弃置哪两张由步骘自己选（不是引擎代选）',
        !!dpPick && ((dpPick.context as any).candidateCardIds ?? []).includes('eq2'),
        s.pendingResponseQueue.map((p: any) => pendingCtx(p).skillId))
    const ccPicked = [...cc.hand.map(c => c.id), 'eq2'].slice(0, Math.min(2, cc.hand.length + 1))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ccPicked } as any)
    check('定叛：按步骘点选的牌弃置两张（手牌或装备）',
        cc.hand.length === ccHandBefore2 - 1
        && s.log.some(l => (l as any).text.includes('弃置【曹操】的')),
        `hand ${ccHandBefore2}→${cc.hand.length} armor=${!!cc.equip[EquipSlot.ARMOR]} log=${s.log.map(l => (l as any).text).filter(t => t.includes('定叛')).join('|')}`)
    // 限 X 次（X=本回合使用过的类别数=3）：第 4 次拒绝
    cc.equip[EquipSlot.WEAPON] = card('eq3', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
    let last: any
    for (let i = 0; i < 2; i++) {
        last = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'buzhi_dingpan' } as any)
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        handleRespond(s, AI_PLAYER_ID, { action: 'dingpan_discard' } as any)
        const pick2 = findPending(s, 'buzhi_dingpan_discard')
        const cand2 = ((pick2?.context as any)?.candidateCardIds as string[] | undefined) ?? []
        if (cand2.length > 0) {
            handleRespond(s, HUMAN_PLAYER_ID, { cardIds: cand2.slice(0, Math.min(2, cand2.length)) } as any)
        }
        s.pendingResponseQueue = s.pendingResponseQueue.filter(
            p => !String(pendingCtx(p).skillId ?? '').startsWith('buzhi_dingpan'))
        if (cc.equip[EquipSlot.WEAPON] === undefined) {
            cc.equip[EquipSlot.WEAPON] = card('eqw' + i, EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
        }
    }
    const fourth = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'buzhi_dingpan' } as any)
    check('定叛：发动次数达到本回合类别数后拒绝', !!fourth && !!fourth.error, fourth)
}

console.log('[族吴班：斩钉 / 穆荫]')
{
    check('族吴班在乱斗池', BRAWL_POOL_IDS.includes('wuban_zu'))
    const s = build(['wuban_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1502)
    s.pendingResponseQueue = []
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = [
        card('dd1', BasicCardName.DODGE, CardSuit.CLUB, 3),
        card('dd2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    const wb = s.generals[3]
    const cc = s.generals[0]
    wb.equip[EquipSlot.WEAPON] = card('zd-bow', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 3 })
    cc.hand = []
    wb.hand = [
        card('zd1', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('zd2', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    const use = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'wuban_zu_zhanding', targetIndices: [0], cardIds: ['zd1'],
    } as any)
    check('斩钉：可以用一张牌当【杀】', !use, use)
    check('斩钉：本回合手牌上限-1', (wb.handLimitDelta ?? 0) === -1, wb.handLimitDelta)
    check('斩钉：使用时不占次数', s.attackUsedThisTurn === 0, s.attackUsedThisTurn)
    // 曹操无【闪】→ 命中
    handleRespond(s, AI_PLAYER_ID, {} as any)
    check('斩钉：命中后计入次数限制', s.attackUsedThisTurn === 1, s.attackUsedThisTurn)
    check('斩钉：命中后手牌调整至手牌上限', wb.hand.length === getHandLimit(wb),
        `${wb.hand.length}/${getHandLimit(wb)}`)
    check('斩钉：命中后清掉这张【杀】的标记', (wb.zhandingCardIds ?? []).length === 0, wb.zhandingCardIds)
}

console.log('[陆郁生：润微 / 藏心]')
{
    check('陆郁生在乱斗池', BRAWL_POOL_IDS.includes('luyusheng'))
    const s = build(['luyusheng', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1503)
    s.pendingResponseQueue = []
    s.turnSerial = 1
    s.deck = [
        card('ld1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('ld2', BasicCardName.ATTACK, CardSuit.CLUB, 4),
    ]
    const ly = s.generals[3]
    const ht = s.generals[4]
    const cc = s.generals[0]
    ht.hp = 2
    ht.hand = []
    enterDiscardPhase(s, ht)
    const rwAsk1 = findPending(s, 'luyusheng_runwei')
    check('润微：弃牌阶段开始先询问是否发动', !!rwAsk1, s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'draw' } as any)
    check('润微：友方已受伤角色摸一张', ht.hand.length === 1, ht.hand.length)
    check('润微：友方本阶段手牌上限-1', getHandLimit(ht) === 1, getHandLimit(ht))
    cc.hp = 2
    cc.hand = [
        card('rw1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('rw2', BasicCardName.DODGE, CardSuit.CLUB, 8),
    ]
    enterDiscardPhase(s, cc)
    check('润微：敌方弃牌阶段同样先询问', !!findPending(s, 'luyusheng_runwei'), s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'discard' } as any)
    check('润微：弃牌由目标自选', !!findPending(s, 'luyusheng_runwei_pick'), s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['rw1'] } as any)
    check('润微：敌方已受伤角色弃一张', cc.hand.length === 1, cc.hand.length)
    check('润微：敌方本阶段手牌上限+1', getHandLimit(cc) === 3, getHandLimit(cc))

    // 藏心①：摸牌阶段改为摸牌堆底三张中的红桃数
    const s2 = build(['luyusheng', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1504)
    s2.pendingResponseQueue = []
    const ly2 = s2.generals[3]
    s2.deck = [
        card('cx1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('cx2', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('cx3', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    const drawn = drawForTurn(s2, ly2, 2)
    check('藏心：摸牌数等于牌堆底红桃数', drawn.length === 2, drawn.length)
    // 藏心②：牌堆底有红桃 → 防止伤害
    const hpBefore = ly2.hp
    s2.deck = [
        card('cy1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('cy2', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('cy3', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    const hpBeforeLy = ly2.hp
    dealDamage(s2, s2.generals[0], ly2, 1)
    const cxPend2 = findPending(s2, 'luyusheng_cangxin')
    check('藏心：红桃牌防伤改为人工选牌窗口', !!cxPend2 && ly2.hp === hpBeforeLy, s2.pendingResponseQueue.map((p: any) => p.context?.skillId))
    if (cxPend2) handleRespond(s2, ly2.playerId, { action: 'confirm', cardIds: ['cy1'] } as any)
    check('藏心：弃置红桃牌防止此伤害', ly2.hp === hpBeforeLy, ly2.hp)
    // 牌堆底无红桃 → 正常受伤
    s2.deck = [
        card('cz1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('cz2', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('cz3', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ]
    const hpBefore2 = ly2.hp
    dealDamage(s2, s2.generals[0], ly2, 1)
    const cxPend3 = findPending(s2, 'luyusheng_cangxin')
    check('藏心：无红桃时也展示并由玩家选择（可弃 0 张）', !!cxPend3, s2.pendingResponseQueue.map((p: any) => p.context?.skillId))
    if (cxPend3) handleRespond(s2, ly2.playerId, { action: 'confirm', cardIds: [] } as any)
    check('藏心：无红桃则不防伤，伤害按原参数续跑', ly2.hp === hpBefore2 - 1, ly2.hp)
}

finishChecks('步骘 / 族吴班 / 陆郁生检查')
