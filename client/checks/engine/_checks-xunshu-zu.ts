/**
 * 技能实现：族荀淑 / 族荀灌 / 昌豨 / 刘兰芝，以及张翼改版、步骘改版。
 *
 * 断言目标：每条技能至少一条「修复前会失败」的行为断言，而不是只查文本。
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-xunshu-zu.ts
 *
 * 注意 buildMatch 的第一个参数是人类（下标 3–5），第二个参数是 AI（下标 0–2）；
 * 被测武将统一放在 3 号位，敌方取 0–2 号位。
 */
import { BasicCardName, CardSuit, CardCategory, TurnPhase, TrickCardName } from 'sgsoffline-shared'
import { card, check, buildMatch as build, findPending, finishChecks } from '../harness'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { dealDamage, handleNegateRespond, handleRespond, handleUseCard, handleUseSkill, loseHp, negateWindowTimeout } from '../../src/engine/game-actions'
import { canUseFanceAsNegate } from '../../src/engine/card-utils'
import { runCardUsedHooks } from '../../src/engine/game-actions/card-used-hooks'
import { runPhaseEndHooks } from '../../src/engine/game-actions/phase-end-hooks'
import { runCardStateSyncHooks } from '../../src/engine/game-actions/card-state-sync-hooks'
import { maybeBuzhiHongde } from '../../src/engine/game-actions/buzhi-skills'
import { pendingCtx } from '../../src/engine/pending-context'
import {
    DUNJI, SHENJUN, YUNYING, maybeYunyingEnd,
} from '../../src/engine/game-actions/xunshu-zu-skills'
import {
    XIANGFU, YIXIN, FANCE,
} from '../../src/engine/game-actions/changxi-skills'
import {
    AOREN, MURUI, maybeMuruiTurnStart,
} from '../../src/engine/game-actions/zhangyi-skills'
import { xiangfuItemOf, xiangfuItemWanted, fanceQuoteScore } from '../../src/engine/ai-quote-rules'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import { listPlayOptions } from '../../src/engine/local-ai'
import { respondChooseTarget } from '../../src/engine/ai-respond-branches'
import { markCentralCard } from '../../src/engine/game-actions/base'

const ME = 3
const FOE = 0
const MALE_ALLY = 4

console.log('[族荀淑 / 族荀灌 / 昌豨 / 刘兰芝]')

{
    const xs = getGeneralById('xunshu_zu')
    check('族荀淑登记为 3 血群势力男性', !!xs && xs.maxHp === 3 && xs.kingdom === 'qun' && xs.gender === 'male',
        xs && `${xs.maxHp}/${xs.kingdom}/${xs.gender}`)
    check('族荀淑原生技能为神君/八龙/蹈节',
        !!xs && ['xunshu_zu_shenjun', 'xunshu_zu_balong', 'xunshu_zu_daojie'].every(id => xs.skills.some(s => s.id === id)),
        xs?.skills.map(s => s.id))
    const xg = getGeneralById('xunguan_zu')
    check('族荀灌登记为 3 血群势力女性', !!xg && xg.maxHp === 3 && xg.kingdom === 'qun' && xg.gender === 'female',
        xg && `${xg.maxHp}/${xg.kingdom}/${xg.gender}`)
    check('族荀灌原生技能为遁迹/云影/蹈节',
        !!xg && ['xunguan_zu_dunji', 'xunguan_zu_yunying', 'xunguan_zu_daojie'].every(id => xg.skills.some(s => s.id === id)),
        xg?.skills.map(s => s.id))
    const xc = getGeneralById('changxi')
    check('昌豨登记为 3 血魏势力男性', !!xc && xc.maxHp === 3 && xc.kingdom === 'wei' && xc.gender === 'male',
        xc && `${xc.maxHp}/${xc.kingdom}/${xc.gender}`)
    check('昌豨原生技能只有反侧', !!xc && xc.skills.length === 1 && xc.skills[0].id === FANCE,
        xc?.skills.map(s => s.id))
    const ll = getGeneralById('liulanzhi')
    check('刘兰芝登记为 3 血群势力女性', !!ll && ll.maxHp === 3 && ll.kingdom === 'qun' && ll.gender === 'female',
        ll && `${ll.maxHp}/${ll.kingdom}/${ll.gender}`)
    check('刘兰芝原生技能为相赴/一心',
        !!ll && ['liulanzhi_xiangfu', 'liulanzhi_yixin'].every(id => ll.skills.some(s => s.id === id)),
        ll?.skills.map(s => s.id))
    check('四名新武将都在乱斗池',
        ['xunshu_zu', 'xunguan_zu', 'changxi', 'liulanzhi'].every(id => BRAWL_POOL_IDS.includes(id)))
}

{
    // ── 神君：他人使用【杀】→ 荀淑展示同名牌记为“神君”；任意阶段结束时用“神君”牌转化 ──
    const s = build(['xunshu_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3301)
    s.pendingResponseQueue = []
    s.turnSerial = 2
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = ME
    const xs = s.generals[ME]
    xs.hand = [card('sj-1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const foe = s.generals[FOE]
    const foeSlash = card('sj-used', BasicCardName.ATTACK, CardSuit.CLUB, 5)
    runCardUsedHooks(s, foe, foeSlash)
    check('神君：他人用【杀】时强制展示同名牌并记为“神君”（不弹询问）',
        !findPending(s, SHENJUN) && (xs.shenjunNames ?? []).includes(String(BasicCardName.ATTACK))
        && (xs.shenjunCards ?? []).includes('sj-1'),
        `pending=${s.pendingResponseQueue.map(q => (q.context as any)?.skillId)} names=${xs.shenjunNames} cards=${xs.shenjunCards}`)
    s.pendingResponseQueue = []
    runCardUsedHooks(s, foe, card('sj-virtual', BasicCardName.ATTACK, CardSuit.HEART, 8, CardCategory.BASIC, { virtual: true }))
    check('神君：虚拟牌使用同样强制记录为“神君”', !findPending(s, SHENJUN),
        s.pendingResponseQueue.map(q => (q.context as any)?.skillId))
    // 改为任意阶段结束时可用：不在荀淑自己的出牌阶段也能发动
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.TURN_END
    s.activeGeneralIndex = FOE
    runPhaseEndHooks(s)
    const sjAsk = findPending(s, `${SHENJUN}_use`)
    check('神君：任意阶段结束时询问转化（不必在自己的出牌阶段）',
        !!sjAsk && xs.shenjunPhaseKey === `${s.turnSerial}:${TurnPhase.TURN_END}`,
        `pending=${s.pendingResponseQueue.map(q => (q.context as any)?.skillId)} key=${xs.shenjunPhaseKey}`)
    check('神君：转化询问的可选项按已记录牌名生成',
        ((sjAsk?.context as any)?.options ?? []).some((o: any) => o.action === 'shenjun_0'), (sjAsk?.context as any)?.options)
    handleRespond(s, xs.playerId, { action: 'shenjun_0' } as any)
    check('神君：转化消耗手里的“神君”牌并进入弃牌堆',
        !xs.hand.some(c => c.id === 'sj-1') && s.discard.some(c => c.id === 'sj-1')
        && s.discard.filter(c => c.id === 'sj-1').length === 1,
        `hand=${xs.hand.map(c => c.id)} discard=${s.discard.map(c => c.id)}`)
    check('神君：当【杀】使用后进入选目标', !!findPending(s, `${SHENJUN}_target`),
        s.pendingResponseQueue.map(q => (q.context as any)?.skillId))
    s.pendingResponseQueue = []
    runPhaseEndHooks(s)
    check('神君：同一阶段结束只询问一次', !findPending(s, `${SHENJUN}_use`),
        s.pendingResponseQueue.map(q => (q.context as any)?.skillId))
}

{
    // ── 八龙：本回合体力首次变化后，锦囊牌为唯一最多则摸至存活角色数 ──
    const s = build(['xunshu_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3302)
    s.pendingResponseQueue = []
    s.turnSerial = 9
    const xs = s.generals[ME]
    xs.hp = 3
    xs.hand = [
        card('bl-t1', TrickCardName.DISMANTLE, CardSuit.CLUB, 3, CardCategory.TRICK),
        card('bl-t2', TrickCardName.STEAL, CardSuit.SPADE, 4, CardCategory.TRICK),
        card('bl-b1', BasicCardName.ATTACK, CardSuit.HEART, 5),
    ]
    s.deck = Array.from({ length: 6 }, (_, i) => card('bl-d' + i, BasicCardName.DODGE, CardSuit.DIAMOND, (i % 9) + 1))
    dealDamage(s, null, xs, 1)
    const alive = s.generals.filter(g => g.alive).length
    check('八龙：锦囊唯一最多时把手牌摸至存活角色数', xs.hand.length === alive,
        `hand=${xs.hand.length} alive=${alive}`)
}

{
    // ── 遁迹：每回合首次使用黑色实体牌后，与一名角色交换一张手牌 ──
    const s = build(['xunguan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3303)
    s.pendingResponseQueue = []
    s.turnSerial = 4
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = ME
    const xg = s.generals[ME]
    const target = s.generals[FOE]
    const blackCard = card('dj-used', TrickCardName.DISMANTLE, CardSuit.SPADE, 6, CardCategory.TRICK)
    s.discard.push(blackCard)
    xg.hand = []
    target.hand = [card('dj-pick', BasicCardName.PEACH, CardSuit.HEART, 3)]
    runCardUsedHooks(s, xg, blackCard)
    check('遁迹：使用黑色牌后询问交换目标', !!findPending(s, DUNJI),
        s.pendingResponseQueue.map(q => (q.context as any)?.skillId))
    handleRespond(s, xg.playerId, { targetIndex: FOE } as any)
    check('遁迹：目标选定后弹出目标选牌询问', !!findPending(s, DUNJI),
        s.pendingResponseQueue.map(q => (q.context as any)?.skillId))
    handleRespond(s, target.playerId, { cardIds: ['dj-pick'] } as any)
    check('遁迹：荀灌拿到目标的手牌，目标拿到所用的牌',
        xg.hand.some(c => c.id === 'dj-pick') && target.hand.some(c => c.id === 'dj-used'),
        `xg=${xg.hand.map(c => c.id)} target=${target.hand.map(c => c.id)}`)
    check('遁迹：记录上次目标（荀灌记目标、目标记荀灌）',
        xg.dunjiTargetIdx === FOE && target.dunjiOwnerIdx === ME,
        `target=${xg.dunjiTargetIdx} owner=${target.dunjiOwnerIdx}`)
    // 所用牌未进入弃牌堆（仍在手牌/装备区）：目标只弃一张手牌，拿不到此牌，荀灌也拿不到那张手牌
    const s2 = build(['xunguan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3304)
    s2.pendingResponseQueue = []
    s2.turnSerial = 5
    s2.turnPhase = TurnPhase.ACTION
    s2.activeGeneralIndex = ME
    const xg2 = s2.generals[ME]
    const target2 = s2.generals[FOE]
    const used2 = card('dj2-used', TrickCardName.DISMANTLE, CardSuit.SPADE, 6, CardCategory.TRICK)
    s2.discard = []
    xg2.hand = [used2]
    target2.hand = [card('dj2-pick', BasicCardName.PEACH, CardSuit.HEART, 3)]
    runCardUsedHooks(s2, xg2, used2)
    handleRespond(s2, xg2.playerId, { targetIndex: FOE } as any)
    handleRespond(s2, target2.playerId, { cardIds: ['dj2-pick'] } as any)
    check('遁迹：所用牌未进弃牌堆时目标只弃手牌、拿不到此牌',
        target2.hand.length === 0 && !target2.hand.some(c => c.id === 'dj2-used')
        && xg2.hand.some(c => c.id === 'dj2-used') && !xg2.hand.some(c => c.id === 'dj2-pick')
        && s2.discard.some(c => c.id === 'dj2-pick'),
        `target=${target2.hand.map(c => c.id)} xg=${xg2.hand.map(c => c.id)} discard=${s2.discard.map(c => c.id)}`)
    check('遁迹：未交换也记录上次目标与目标失去手牌',
        xg2.dunjiTargetIdx === FOE && target2.dunjiOwnerIdx === ME
        && target2.yunyingHandLossTurn === s2.turnSerial,
        `target=${xg2.dunjiTargetIdx} owner=${target2.dunjiOwnerIdx} loss=${target2.yunyingHandLossTurn}`)
}

{
    // ── 遁迹：候选目标在排队期间手牌被打空 ⇒ 换人 / 跳过，不返回错误（seed 2690） ──
    // 根因：候选是「这次用牌之后」的快照，而询问 push 在队尾；轮到这里之前，排在它前面的
    // 濒死救援 / 响应可能已经把目标的手牌用掉。旧实现在这种情况下报「该角色没有手牌」
    // 且不 shift，同一条询问会被 AI 反复重试（一局 6 次拒绝动作）。
    const s = build(['xunguan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3307)
    s.pendingResponseQueue = []
    s.turnSerial = 6
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = ME
    const xg = s.generals[ME]
    const t0 = s.generals[FOE]
    const t1 = s.generals[1]
    xg.hand = []
    t0.hand = [card('dj2-a', BasicCardName.PEACH, CardSuit.HEART, 3)]
    t1.hand = [card('dj2-b', BasicCardName.DODGE, CardSuit.HEART, 4)]
    const used = card('dj2-used', TrickCardName.DISMANTLE, CardSuit.SPADE, 6, CardCategory.TRICK)
    s.discard.push(used)
    runCardUsedHooks(s, xg, used)
    check('遁迹：过期用例先有自己的询问', !!findPending(s, DUNJI),
        s.pendingResponseQueue.map(q => (q.context as any)?.skillId))
    t0.hand = [] // 排队期间前面的濒死救援把这张【桃】用掉了
    const res = handleRespond(s, xg.playerId, { targetIndex: FOE } as any) as any
    check('遁迹：目标手牌已用光也不报错，且仍记录指定目标', !(res && 'error' in res)
        && xg.dunjiTargetIdx === FOE && t0.dunjiOwnerIdx === ME
        && !findPending(s, DUNJI)
        && s.log.some(l => (l as any).text.includes('其无手牌，不执行交换')),
        `res=${JSON.stringify(res)} pending=${s.pendingResponseQueue.map(q => (q.context as any)?.skillId)} log=${s.log.slice(-2).map(l => (l as any).text)}`)
}

{
    // ── 遁迹：所有候选都空手 ⇒ 跳过本次遁迹，询问被消费（不再留下必然被拒的 pending） ──
    const s = build(['xunguan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3308)
    s.pendingResponseQueue = []
    s.turnSerial = 7
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = ME
    const xg = s.generals[ME]
    const t0 = s.generals[FOE]
    s.generals[1].hand = []
    xg.hand = []
    t0.hand = [card('dj3-a', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const used = card('dj3-used', TrickCardName.DISMANTLE, CardSuit.SPADE, 5, CardCategory.TRICK)
    s.discard.push(used)
    runCardUsedHooks(s, xg, used)
    t0.hand = []
    const res = handleRespond(s, xg.playerId, { targetIndex: FOE } as any) as any
    check('遁迹：所有目标都空手时仍可指定且不报错', !(res && 'error' in res), res)
    check('遁迹：指定无手牌目标后询问被消费并记录目标', !findPending(s, DUNJI)
        && xg.dunjiTargetIdx === FOE && t0.dunjiOwnerIdx === ME,
        `pending=${s.pendingResponseQueue.map(q => (q.context as any)?.skillId)} target=${xg.dunjiTargetIdx}`)
    check('遁迹：日志说明目标无手牌不交换',
        s.log.some(l => (l as any).text.includes('其无手牌，不执行交换')),
        s.log.slice(-2).map(l => (l as any).text))
}

{
    // ── 云影：上次遁迹目标本回合失去过手牌 → 摸至弃牌堆黑色牌数（至多 5） ──
    const s = build(['xunguan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3304)
    s.pendingResponseQueue = []
    s.turnSerial = 6
    const xg = s.generals[ME]
    const target = s.generals[FOE]
    xg.dunjiTargetIdx = FOE
    target.dunjiOwnerIdx = ME
    target.yunyingHandLossTurn = 6
    s.discard = [
        card('yy-1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('yy-2', BasicCardName.DODGE, CardSuit.CLUB, 3),
        card('yy-3', BasicCardName.ATTACK, CardSuit.SPADE, 4),
    ]
    for (const c of s.discard) { c.discardTurn = 6; markCentralCard(s, c) }
    xg.hand = [card('yy-h', BasicCardName.PEACH, CardSuit.HEART, 5)]
    s.deck = Array.from({ length: 4 }, (_, i) => card('yy-d' + i, BasicCardName.DODGE, CardSuit.DIAMOND, (i % 9) + 1))
    maybeYunyingEnd(s)
    check('云影：按弃牌堆黑色牌数（3）摸至 3 张', xg.hand.length === 3, xg.hand.length)
}

{
    // ── 云影：两项均满足时可自选顺序（先摸后杀） ──
    const s = build(['xunguan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3309)
    s.pendingResponseQueue = []
    s.turnSerial = 6
    s.turnPhase = TurnPhase.TURN_END
    const xg = s.generals[ME]
    const target = s.generals[FOE]
    xg.dunjiTargetIdx = FOE
    target.dunjiOwnerIdx = ME
    target.yunyingHpTurn = 6
    target.yunyingHandLossTurn = 6
    s.discard = [
        card('yyo-1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('yyo-2', BasicCardName.DODGE, CardSuit.CLUB, 3),
        card('yyo-3', BasicCardName.ATTACK, CardSuit.SPADE, 4),
    ]
    for (const c of s.discard) { c.discardTurn = 6; markCentralCard(s, c) }
    xg.hand = [
        card('yy-b', BasicCardName.DODGE, CardSuit.SPADE, 2),
        card('yy-r', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.deck = Array.from({ length: 4 }, (_, i) => card('yy-od' + i, BasicCardName.DODGE, CardSuit.DIAMOND, (i % 9) + 1))
    maybeYunyingEnd(s)
    const orderAsk = findPending(s, YUNYING)
    check('云影：两项均满足时询问结算顺序（slash_first / draw_first）',
        ((orderAsk?.context as any)?.options ?? []).some((o: any) => o.action === 'slash_first')
        && ((orderAsk?.context as any)?.options ?? []).some((o: any) => o.action === 'draw_first'),
        (orderAsk?.context as any)?.options)
    handleRespond(s, xg.playerId, { action: 'draw_first' } as any)
    check('云影：选先摸后杀时先摸牌', xg.hand.length === 3, xg.hand.map(c => c.id))
    check('云影：先摸后杀随后进入杀目标选择', !!findPending(s, YUNYING),
        s.pendingResponseQueue.map(q => (q.context as any)?.skillId))
    handleRespond(s, xg.playerId, { targetIndex: FOE } as any)
    check('云影：先摸后杀最终仍将黑色手牌当杀使用', !xg.hand.some(c => c.suit === CardSuit.SPADE) && xg.hand.length === 2,
        xg.hand.map(c => c.id))
    const logTexts = s.log.map((l: any) => String(l.text ?? ''))
    const drawIdx = logTexts.findIndex(t => t.includes('【云影】本回合弃牌堆黑色牌'))
    const slashIdx = logTexts.findIndex(t => t.includes('【云影】将') && t.includes('当无距离限制的【杀】使用'))
    check('云影：先摸后杀的日志顺序为先摸牌再杀', drawIdx >= 0 && slashIdx > drawIdx, { drawIdx, slashIdx })
}

{
    // ── 云影：两项均满足时自选先杀后摸 ──
    const s = build(['xunguan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3310)
    s.pendingResponseQueue = []
    s.turnSerial = 7
    s.turnPhase = TurnPhase.TURN_END
    const xg = s.generals[ME]
    const target = s.generals[FOE]
    xg.dunjiTargetIdx = FOE
    target.dunjiOwnerIdx = ME
    target.yunyingHpTurn = 7
    target.yunyingHandLossTurn = 7
    s.discard = [
        card('yys-1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('yys-2', BasicCardName.DODGE, CardSuit.CLUB, 3),
        card('yys-3', BasicCardName.ATTACK, CardSuit.SPADE, 4),
    ]
    for (const c of s.discard) { c.discardTurn = 7; markCentralCard(s, c) }
    xg.hand = [
        card('yy-sb', BasicCardName.DODGE, CardSuit.SPADE, 2),
        card('yy-sr', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.deck = Array.from({ length: 5 }, (_, i) => card('yy-sd' + i, BasicCardName.DODGE, CardSuit.DIAMOND, (i % 9) + 1))
    maybeYunyingEnd(s)
    handleRespond(s, xg.playerId, { action: 'slash_first' } as any)
    check('云影：选先杀后摸时先进入杀目标选择且尚未摸牌',
        !!findPending(s, YUNYING) && xg.hand.length === 2,
        `hand=${xg.hand.length} pending=${s.pendingResponseQueue.map(q => (q.context as any)?.skillId)}`)
    handleRespond(s, xg.playerId, { targetIndex: FOE } as any)
    check('云影：先杀后摸在杀结算后补摸牌', xg.hand.length === 4, xg.hand.map(c => c.id))
}

{
    // ── 云影：失去手牌全入口（任意来源导致手牌 id 离开手牌区） ──
    const s = build(['xunguan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3311)
    s.pendingResponseQueue = []
    s.turnSerial = 8
    const xg = s.generals[ME]
    const target = s.generals[FOE]
    xg.dunjiTargetIdx = FOE
    target.dunjiOwnerIdx = ME
    target.hand = [
        card('hl-a', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('hl-b', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    runCardStateSyncHooks(s) // 建立基线快照
    target.hand.splice(0, 1) // 非弃置钩子入口失去手牌（例如使用/交给他人）
    runCardStateSyncHooks(s)
    check('云影：任意入口失去手牌也记录本回合失去过手牌',
        target.yunyingHandLossTurn === 8, target.yunyingHandLossTurn)
}

{
    // ── 遁迹：每回合首次黑色牌才触发；红色牌、同回合第二张黑牌不再询问 ──
    const s = build(['xunguan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3321)
    s.pendingResponseQueue = []
    s.turnSerial = 12
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = ME
    const xg = s.generals[ME]
    const target = s.generals[FOE]
    xg.hand = []
    target.hand = [card('dj-f1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const blackFirst = card('dj-fb1', TrickCardName.DISMANTLE, CardSuit.SPADE, 6, CardCategory.TRICK)
    s.discard.push(blackFirst)
    runCardUsedHooks(s, xg, blackFirst)
    check('遁迹：同回合第一张黑牌触发交换询问', !!findPending(s, DUNJI),
        s.pendingResponseQueue.map(q => (q.context as any)?.skillId))
    handleRespond(s, xg.playerId, { targetIndex: FOE } as any)
    handleRespond(s, target.playerId, { cardIds: ['dj-f1'] } as any)
    // 同回合第二张黑牌：dunjiTurn 已记，不再询问
    const blackSecond = card('dj-fb2', TrickCardName.STEAL, CardSuit.CLUB, 4, CardCategory.TRICK)
    s.discard.push(blackSecond)
    runCardUsedHooks(s, xg, blackSecond)
    check('遁迹：同回合第二张黑牌不再触发', !findPending(s, DUNJI),
        s.pendingResponseQueue.map(q => (q.context as any)?.skillId))
    // 红色牌不触发
    const redCard = card('dj-fr', TrickCardName.DISMANTLE, CardSuit.HEART, 5, CardCategory.TRICK)
    s.discard.push(redCard)
    runCardUsedHooks(s, xg, redCard)
    check('遁迹：红色牌不触发', !findPending(s, DUNJI),
        s.pendingResponseQueue.map(q => (q.context as any)?.skillId))
}

{
    // ── 遁迹：转化的多张黑牌以 linkedCardIds 记录，整体交换给目标 ──
    const s = build(['xunguan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3322)
    s.pendingResponseQueue = []
    s.turnSerial = 13
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = ME
    const xg = s.generals[ME]
    const target = s.generals[FOE]
    const m1 = card('dj-m1', BasicCardName.ATTACK, CardSuit.SPADE, 2)
    const m2 = card('dj-m2', BasicCardName.ATTACK, CardSuit.CLUB, 3)
    s.discard.push(m1, m2)
    const virtual = card('dj-mv', TrickCardName.DISMANTLE, CardSuit.SPADE, 6, CardCategory.TRICK,
        { linkedCardIds: ['dj-m1', 'dj-m2'], virtual: true })
    xg.hand = []
    target.hand = [card('dj-mp', BasicCardName.PEACH, CardSuit.HEART, 3)]
    runCardUsedHooks(s, xg, virtual)
    check('遁迹：转化黑牌同样触发交换询问', !!findPending(s, DUNJI),
        s.pendingResponseQueue.map(q => (q.context as any)?.skillId))
    handleRespond(s, xg.playerId, { targetIndex: FOE } as any)
    handleRespond(s, target.playerId, { cardIds: ['dj-mp'] } as any)
    check('遁迹：多张转化黑牌整体交给目标，荀灌拿到目标一张手牌',
        target.hand.some(c => c.id === 'dj-m1') && target.hand.some(c => c.id === 'dj-m2')
        && xg.hand.some(c => c.id === 'dj-mp')
        && !s.discard.some(c => c.id === 'dj-m1' || c.id === 'dj-m2'),
        `target=${target.hand.map(c => c.id)} xg=${xg.hand.map(c => c.id)} discard=${s.discard.map(c => c.id)}`)
}

{
    // ── 遁迹：装备牌未进入弃牌堆（留在装备区）时，目标只弃手牌、拿不到此牌 ──
    const s = build(['xunguan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3323)
    s.pendingResponseQueue = []
    s.turnSerial = 14
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = ME
    const xg = s.generals[ME]
    const target = s.generals[FOE]
    const equip = card('dj-eq', 'qinggang_sword', CardSuit.SPADE, 2, CardCategory.EQUIPMENT)
    xg.equip = { ...xg.equip, weapon: equip }
    s.discard = []
    xg.hand = []
    target.hand = [card('dj-ep', BasicCardName.PEACH, CardSuit.HEART, 3)]
    runCardUsedHooks(s, xg, equip)
    handleRespond(s, xg.playerId, { targetIndex: FOE } as any)
    handleRespond(s, target.playerId, { cardIds: ['dj-ep'] } as any)
    check('遁迹：装备牌未进弃牌堆时目标只弃手牌、荀灌也拿不到该手牌',
        target.hand.length === 0 && xg.equip.weapon?.id === 'dj-eq'
        && !xg.hand.some(c => c.id === 'dj-ep')
        && s.discard.some(c => c.id === 'dj-ep'),
        `target=${target.hand.map(c => c.id)} xg=${xg.hand.map(c => c.id)} discard=${s.discard.map(c => c.id)}`)
}

{
    // ── 云影：扣减过体力含受伤（伤害）与失去体力两种入口 ──
    const s = build(['xunguan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3324)
    s.turnSerial = 15
    const target = s.generals[FOE]
    dealDamage(s, null, target, 1)
    check('云影：受到伤害记录本回合扣减过体力', target.yunyingHpTurn === 15, target.yunyingHpTurn)

    const s2 = build(['xunguan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3325)
    s2.turnSerial = 16
    const t2 = s2.generals[FOE]
    t2.hp = t2.maxHp
    loseHp(s2, t2, 1)
    check('云影：失去体力也记录本回合扣减过体力', t2.yunyingHpTurn === 16, t2.yunyingHpTurn)
}

{
    // ── 云影：X = 本回合弃牌堆黑色牌数（上限 5），摸至 X 而非摸 X ──
    const s = build(['xunguan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3326)
    s.pendingResponseQueue = []
    s.turnSerial = 17
    const xg = s.generals[ME]
    const target = s.generals[FOE]
    xg.dunjiTargetIdx = FOE
    target.dunjiOwnerIdx = ME
    target.yunyingHandLossTurn = 17
    const blacks = Array.from({ length: 7 }, (_, i) =>
        card(`yy-cap-${i}`, BasicCardName.ATTACK, i % 2 ? CardSuit.CLUB : CardSuit.SPADE, (i % 9) + 1))
    s.discard = blacks
    for (const c of s.discard) markCentralCard(s, c)
    xg.hand = []
    s.deck = Array.from({ length: 7 }, (_, i) =>
        card(`yy-cap-d${i}`, BasicCardName.DODGE, CardSuit.DIAMOND, (i % 9) + 1))
    maybeYunyingEnd(s)
    check('云影：弃牌堆黑牌超过 5 时 X 上限 5，摸至 5 张', xg.hand.length === 5, xg.hand.length)

    // 手牌已不少于 X 时不补摸
    const s2 = build(['xunguan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3327)
    s2.pendingResponseQueue = []
    s2.turnSerial = 18
    const x2 = s2.generals[ME]
    const t2 = s2.generals[FOE]
    x2.dunjiTargetIdx = FOE
    t2.dunjiOwnerIdx = ME
    t2.yunyingHandLossTurn = 18
    s2.discard = [
        card('yy-enough-1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('yy-enough-2', BasicCardName.DODGE, CardSuit.CLUB, 3),
        card('yy-enough-3', BasicCardName.ATTACK, CardSuit.SPADE, 4),
    ]
    for (const c of s2.discard) markCentralCard(s2, c)
    x2.hand = [
        card('yy-enough-h1', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('yy-enough-h2', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('yy-enough-h3', BasicCardName.PEACH, CardSuit.DIAMOND, 7),
        card('yy-enough-h4', BasicCardName.PEACH, CardSuit.DIAMOND, 8),
    ]
    maybeYunyingEnd(s2)
    check('云影：手牌已不少于 X 时不补摸', x2.hand.length === 4, x2.hand.length)
}

{
    // ── 云影：只认上次遁迹目标本回合的状态；荀灌自己掉血/失牌不触发；无标记跳过 ──
    const s = build(['xunguan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3328)
    s.pendingResponseQueue = []
    s.turnSerial = 19
    const xg = s.generals[ME]
    const target = s.generals[FOE]
    xg.dunjiTargetIdx = FOE
    target.dunjiOwnerIdx = ME
    // 荀灌自己本回合掉血、失牌，但遁迹目标没有
    xg.yunyingHpTurn = 19
    xg.yunyingHandLossTurn = 19
    xg.hand = [
        card('yy-self-h1', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('yy-self-h2', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    maybeYunyingEnd(s)
    check('云影：荀灌自己不是遁迹目标时不清算自己的状态',
        !findPending(s, YUNYING) && xg.hand.length === 2,
        `pending=${s.pendingResponseQueue.map(q => (q.context as any)?.skillId)} hand=${xg.hand.length}`)

    // 目标上回合的扣血/失牌标记，本回合不触发
    const s2 = build(['xunguan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3329)
    s2.pendingResponseQueue = []
    s2.turnSerial = 20
    const x2 = s2.generals[ME]
    const t2 = s2.generals[FOE]
    x2.dunjiTargetIdx = FOE
    t2.dunjiOwnerIdx = ME
    t2.yunyingHpTurn = 19
    t2.yunyingHandLossTurn = 19
    maybeYunyingEnd(s2)
    check('云影：目标上回合的扣血/失牌标记本回合不触发', !findPending(s2, YUNYING),
        s2.pendingResponseQueue.map(q => (q.context as any)?.skillId))

    // 没有上次遁迹目标时直接跳过
    const s3 = build(['xunguan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3330)
    s3.pendingResponseQueue = []
    s3.turnSerial = 21
    maybeYunyingEnd(s3)
    check('云影：没有遁迹目标时不询问', !findPending(s3, YUNYING),
        s3.pendingResponseQueue.map(q => (q.context as any)?.skillId))
}

{
    // ── 反侧：体力等于上限时把一半手牌当【桃园结义】 ──
    const s = build(['changxi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3305)
    s.pendingResponseQueue = []
    s.turnSerial = 8
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = ME
    const xc = s.generals[ME]
    xc.hp = xc.maxHp
    xc.hand = [
        card('zr-1', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('zr-2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('zr-3', BasicCardName.DODGE, CardSuit.CLUB, 4),
        card('zr-4', BasicCardName.DODGE, CardSuit.SPADE, 5),
    ]
    const zr = handleUseSkill(s, xc.playerId, { skillId: FANCE, cardIds: [], targetIndices: [], useCard: false } as any)
    check('反侧：体力满时提供【桃园结义】选项', !(zr && 'error' in zr)
        && ((findPending(s, `${FANCE}_use`)?.context as any)?.options ?? []).some((o: any) => o.action === 'fance_peach'),
        zr)
    handleRespond(s, xc.playerId, { action: 'fance_peach' } as any)
    check('反侧：选【桃园结义】后询问支付哪些手牌（不是引擎代选）',
        !!findPending(s, `${FANCE}_pay`) && xc.hand.length === 4,
        `hand=${xc.hand.length}`)
    const tooFew = handleRespond(s, xc.playerId, { cardIds: ['zr-1'] } as any)
    check('反侧：不足半数手牌被拒', !!tooFew && !!tooFew.error, tooFew)
    handleRespond(s, xc.playerId, { cardIds: ['zr-1', 'zr-3'] } as any)
    check('反侧：按玩家点选的牌支付半数手牌并当【桃园结义】结算',
        xc.hand.length === 2 && xc.hand.every(c => c.id === 'zr-2' || c.id === 'zr-4')
        && s.log.some(l => (l as any).text.includes('桃园结义')),
        `hand=${xc.hand.map(c => c.id).join(',')}`)
}

{
    // ── 相赴：手牌差 1 变为 -1（互为相反数）→ 视为【闪】；一心把相赴写给唯一目标 ──
    const s = build(['liulanzhi', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 3306)
    s.pendingResponseQueue = []
    s.turnSerial = 2
    s.roundSerial = 6
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = ME
    const ll = s.generals[ME]
    ll.hand = [
        card('xf-a', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('xf-b', BasicCardName.DODGE, CardSuit.CLUB, 3),
        card('xf-c', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    const male = s.generals[MALE_ALLY]
    male.hand = [
        card('xf-t1', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('xf-t2', BasicCardName.PEACH, CardSuit.DIAMOND, 7),
    ]
    const xf = handleUseSkill(s, ll.playerId, { skillId: XIANGFU, cardIds: [], targetIndices: [], useCard: false } as any)
    check('相赴：出牌阶段可选其他男性角色', !(xf && 'error' in xf) && !!findPending(s, XIANGFU), xf)
    handleRespond(s, ll.playerId, { targetIndex: MALE_ALLY } as any)
    check('相赴：选定目标后由交牌者自己挑一张手牌（不是引擎代选）',
        !!findPending(s, `${XIANGFU}_give`) && ll.hand.length === 3 && male.hand.length === 2,
        `hand=${ll.hand.length}/${male.hand.length}`)
    handleRespond(s, ll.playerId, { cardIds: ['xf-a'] } as any)
    check('相赴：差 1 变 -1 对应【闪】，本轮项记为 3',
        (ll.xiangfuUsed ?? []).includes(3) && ll.hand.length === 2 && male.hand.length === 3,
        `used=${ll.xiangfuUsed} hand=${ll.hand.length}/${male.hand.length}`)
    check('一心：唯一目标获得【相赴】', (male.acquiredSkills ?? []).includes(XIANGFU), male.acquiredSkills)
    // 换一名男性角色：旧目标身上的相赴要被移除（手牌差 2 → 0 对应【酒】，与已用过的【闪】不冲突）
    ll.hand = [
        card('xf2-a', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('xf2-b', BasicCardName.DODGE, CardSuit.CLUB, 3),
        card('xf2-c', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    const male2 = s.generals[5]
    male2.hand = [card('xf2-t1', BasicCardName.PEACH, CardSuit.HEART, 5)]
    handleUseSkill(s, ll.playerId, { skillId: XIANGFU, cardIds: [], targetIndices: [], useCard: false } as any)
    handleRespond(s, ll.playerId, { targetIndex: 5 } as any)
    handleRespond(s, ll.playerId, { cardIds: ['xf2-a'] } as any)
    check('一心：换目标后旧目标不再拥有【相赴】、新目标获得',
        !(male.acquiredSkills ?? []).includes(XIANGFU) && (male2.acquiredSkills ?? []).includes(XIANGFU),
        `old=${male.acquiredSkills} new=${male2.acquiredSkills}`)
    check('一心：技能 id 与相赴一致', YIXIN === 'liulanzhi_yixin')
}

{
    // ── 暮锐 / 鏖刃：张翼改版后不再有执义 ──
    const zy = getGeneralById('zhangyi')
    check('张翼改版为暮锐/鏖刃，执义已移除',
        !!zy && ['zhangyi_murui', 'zhangyi_aoren'].every(id => zy.skills.some(s => s.id === id))
        && !zy.skills.some(s => s.id === 'zhangyi_zhiyi' || s.id === 'zhangyi_yiyi'),
        zy?.skills.map(s => s.id))
    const s = build(['zhangyi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3307)
    s.pendingResponseQueue = []
    s.turnSerial = 11
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = ME
    const zhangyi = s.generals[ME]
    zhangyi.hand = [card('mr-w', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK)]
    s.deck = [
        card('mr-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('mr-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
    ]
    maybeMuruiTurnStart(s, zhangyi)
    const mrAsk = findPending(s, MURUI)
    check('暮锐：回合开始时询问（slot=3）', !!mrAsk && pendingCtx(mrAsk).zhangyi_murui_slot === 3, mrAsk && pendingCtx(mrAsk).zhangyi_murui_slot)
    handleRespond(s, zhangyi.playerId, { action: 'murui_use' } as any)
    check('暮锐：确认后进入选牌', !!findPending(s, MURUI), s.pendingResponseQueue.map(q => (q.context as any)?.skillId))
    handleRespond(s, zhangyi.playerId, { cardIds: ['mr-w'] } as any)
    check('暮锐：选中的牌真正用出（离开手牌并进入弃牌堆）',
        !zhangyi.hand.some(c => c.id === 'mr-w') && s.discard.some(c => c.id === 'mr-w')
        && s.log.some(l => (l as any).text.includes('【暮锐】')),
        `hand=${zhangyi.hand.map(c => c.id)} discard=${s.discard.map(c => c.id)}`)
    // 造成伤害：摸 2 并删除该时机
    zhangyi.muruiCardId = 'mr-hit'
    zhangyi.muruiSlot = 1
    zhangyi.muruiDamaged = false
    zhangyi.muruiDeleted = []
    s.deck = [card('mr-d3', BasicCardName.DODGE, CardSuit.DIAMOND, 4), card('mr-d4', BasicCardName.DODGE, CardSuit.DIAMOND, 5)]
    const handBefore = zhangyi.hand.length
    dealDamage(s, zhangyi, s.generals[FOE], 1, 'mr-hit')
    check('暮锐：此牌造成伤害后摸两张并删除对应时机',
        (zhangyi.muruiDeleted ?? []).includes(1) && zhangyi.hand.length === handBefore + 2,
        `deleted=${zhangyi.muruiDeleted} hand=${zhangyi.hand.length}`)
}

{
    // ── 鏖刃：X = 已删除选项数，收回自己的基本牌（独立对局，避开暮锐留下的锦囊结算窗口） ──
    const s = build(['zhangyi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3317)
    s.pendingResponseQueue = []
    s.turnSerial = 11
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = ME
    s.roundSerial = 3
    const zhangyi = s.generals[ME]
    zhangyi.hand = []
    zhangyi.muruiDeleted = [1]
    zhangyi.aorenRound = undefined
    zhangyi.aorenCount = 0
    const aoSlash = card('ao-1', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    s.discard.push(aoSlash)
    runCardUsedHooks(s, zhangyi, aoSlash)
    check('鏖刃：基本牌结算后可询问收回', !!findPending(s, AOREN),
        s.pendingResponseQueue.map(q => (q.context as any)?.skillId))
    handleRespond(s, zhangyi.playerId, { action: 'aoren_take', cardIds: ['ao-1'] } as any)
    check('鏖刃：收回后回到手牌、离开弃牌堆',
        zhangyi.hand.some(c => c.id === 'ao-1') && !s.discard.some(c => c.id === 'ao-1'),
        `hand=${zhangyi.hand.map(c => c.id)} discard=${s.discard.map(c => c.id)} queue=${s.pendingResponseQueue.map(q => (q.context as any)?.skillId)}`)
    // X=0 时不再询问
    zhangyi.muruiDeleted = []
    zhangyi.aorenRound = undefined
    s.pendingResponseQueue = []
    runCardUsedHooks(s, zhangyi, card('ao-2', BasicCardName.ATTACK, CardSuit.HEART, 9))
    check('鏖刃：没有删除选项（X=0）时不询问', !findPending(s, AOREN),
        s.pendingResponseQueue.map(q => (q.context as any)?.skillId))
}

{
    // ── 步骘改版：弘德二选一（摸/弃），定叛上限 = 本回合使用过的类别数 ──
    const s = build(['buzhi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3308)
    s.pendingResponseQueue = []
    const bz = s.generals[ME]
    bz.hand = []
    s.deck = Array.from({ length: 4 }, (_, i) => card('hd-d' + i, BasicCardName.DODGE, CardSuit.DIAMOND, (i % 9) + 1))
    maybeBuzhiHongde(s)
    bz.hand.push(
        card('hd-1', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('hd-2', BasicCardName.DODGE, CardSuit.HEART, 3),
    )
    maybeBuzhiHongde(s)
    const hd = findPending(s, 'buzhi_hongde')
    check('弘德：一次获得两张牌后可令一名角色摸或弃',
        ((hd?.context as any)?.options ?? []).some((o: any) => o.action === 'hongde_draw')
        && ((hd?.context as any)?.options ?? []).some((o: any) => o.action === 'hongde_discard'),
        (hd?.context as any)?.options)
    // 定叛：本回合没使用过牌 → 上限 0，不能发动
    s.pendingResponseQueue = []
    s.turnSerial = 12
    s.roundSerial = 7
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = ME
    bz.usedCardCategories = []
    const dp0 = handleUseSkill(s, bz.playerId, { skillId: 'buzhi_dingpan', cardIds: [], targetIndices: [], useCard: false } as any)
    check('定叛：本回合没使用过牌时上限为 0，发动被拒', !!(dp0 && 'error' in dp0), dp0)
    bz.usedCardCategories = ['basic']
    s.generals[FOE].equip.weapon = card('dp-eq', 'qinggang', CardSuit.SPADE, 2)
    const dp1 = handleUseSkill(s, bz.playerId, { skillId: 'buzhi_dingpan', cardIds: [], targetIndices: [], useCard: false } as any)
    check('定叛：类别数 1 时可用一次并进入选目标', !(dp1 && 'error' in dp1) && !!findPending(s, 'buzhi_dingpan_target'), dp1)
}

console.log('[AI 报价与面板口径：反侧 / 相赴 不再空转]')

{
    // 根因：报价「反侧」后选项分支放弃，引擎仍算一次成功动作 → 出牌阶段不结束、步数刷到上限。
    // 断言：报价分与选项分支必须同步——无人带伤时报价分 ≤ 0，且选项分支确实放弃。
    const s = build(['changxi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3401)
    const zr = s.generals[ME]
    zr.playerId = 'zr-me'
    s.generals[4].playerId = 'zr-ally-1'
    s.generals[5].playerId = 'zr-ally-2'
    zr.hp = zr.maxHp
    zr.hand = [card('zr-a', 'dodge', CardSuit.DIAMOND, 6), card('zr-b', 'wine', CardSuit.SPADE, 4)]
    s.generals[4].hp = s.generals[4].maxHp
    s.generals[5].hp = s.generals[5].maxHp
    const quietScore = fanceQuoteScore(zr, 0, [], 3)
    const quietPick = pickSkillOption(s, zr as any, zr.playerId, 'changxi_fance_use',
        [
            { action: 'fance_peach', label: '将2张手牌当【桃园结义】使用' },
            { action: 'fance_chuyi', label: '将2张手牌当【出其不意】使用' },
            { action: 'decline', label: '不发动' },
        ], {})
    check('反侧：无人带伤时不报价（报价分 ≤ 0）', quietScore <= 0, quietScore)
    check('反侧：同一局面选项分支也放弃（不会「报价→放弃」空转）', quietPick === 'decline', quietPick)
    // 反面：有队友带伤、要付的牌不多时，报价与选项都为真
    s.generals[4].hp = 1
    s.generals[5].hp = 1
    const loudScore = fanceQuoteScore(zr, 2, [], 3)
    const loudPick = pickSkillOption(s, zr as any, zr.playerId, 'changxi_fance_use',
        [
            { action: 'fance_peach', label: '将2张手牌当【桃园结义】使用' },
            { action: 'decline', label: '不发动' },
        ], {})
    check('反侧：有带伤队友时报价分 > 0', loudScore > 0, loudScore)
    check('反侧：报价成立时选项分支不会放弃', loudPick !== 'decline', loudPick)
}

{
    // 根因：相赴选目标时不看「这次会落到哪一项」，总是挑手牌最多的人，
    // 手牌相等 →【桃】已用过 → 两人之间来回换同一张牌，局面不推进。
    const s = build(['liulanzhi', 'changxi', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 3402)
    const lz = s.generals[ME]
    lz.playerId = 'lz-me'
    s.generals[4].playerId = 'lz-ally'
    s.generals[5].playerId = 'lz-ally-2'
    // 手里没有【杀】时换到的【杀】才可兑现（手里已有【杀】再换杀不计收益，见 xiangfuItemUsable）。
    lz.hand = [
        card('lz-1', 'dodge', CardSuit.HEART, 10), card('lz-2', 'dodge', CardSuit.SPADE, 4),
        card('lz-3', 'dodge', CardSuit.DIAMOND, 9), card('lz-4', 'wine', CardSuit.CLUB, 3),
    ]
    lz.xiangfuUsed = [4]
    s.generals[4].hand = [card('xg-1', 'dodge', CardSuit.CLUB, 5)]
    s.generals[5].hand = [
        card('ht-1', 'peach', CardSuit.HEART, 3), card('ht-2', 'dodge', CardSuit.DIAMOND, 6),
        card('ht-3', 'wine', CardSuit.SPADE, 9),
    ]
    const payload: any = {}
    respondChooseTarget(s, lz.playerId, { skillId: 'liulanzhi_xiangfu', candidateIndices: [4, 5] } as any,
        ME, payload)
    check('相赴：优先挑「换到未用过的【杀】」的男性，而不是手牌相等的那个',
        payload.targetIndex === 4 && xiangfuItemOf(4 - 1) === 1, payload)
    check('相赴：【闪】与已用项不计入收益，避免无进展的重复发动',
        !xiangfuItemWanted(3, false) && xiangfuItemWanted(1, false) && !xiangfuItemWanted(4, false),
        [xiangfuItemWanted(3, false), xiangfuItemWanted(1, false), xiangfuItemWanted(4, false)])
}

{
    // 决策标尺 brawl-1001-70 / brawl-1001-52 / brawl-1033-98：相赴能免费换出【桃】【酒】，
    // 但固定 42 分压不过装备/铁索。带伤时【桃】按已损体力计价，必须明显高于旧值。
    const buildXf = (hp: number): any => {
        const s: any = build(['liulanzhi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'machao'], 3403)
        s.activeGeneralIndex = ME
        s.generals[ME].hp = hp
        s.generals[ME].hand = [
            card('xf-score-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('xf-score-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        ]
        for (const i of [0, 1, 2, 4, 5]) {
            s.generals[i].hand = [
                card(`xf-score-${i}-a`, BasicCardName.DODGE, CardSuit.HEART, 2),
                card(`xf-score-${i}-b`, BasicCardName.DODGE, CardSuit.CLUB, 3),
            ]
        }
        return s
    }
    const wounded = buildXf(1)
    const woundedOpts = listPlayOptions(wounded, wounded.generals[ME].playerId)
    const woundedXf = woundedOpts.find((o) => o.key === 'skill:liulanzhi_xiangfu')
    check('相赴：1 血时能换【桃】的相赴按保命牌估值，明显优先于普通动作',
        !!woundedXf && woundedXf.score >= 90,
        { keys: woundedOpts.map((o) => `${o.key}:${o.score}`) })
    const healthy = buildXf(3)
    const healthyOpts = listPlayOptions(healthy, healthy.generals[ME].playerId)
    check('相赴：满血且只能换【桃】时不报价',
        !healthyOpts.some((o) => o.key === 'skill:liulanzhi_xiangfu'),
        { keys: healthyOpts.map((o) => `${o.key}:${o.score}`) })
}

{
    // 根因（seed 6013 卡死）：一名玩家操控三名武将，playerId 相同。相赴的选目标分支按 playerId
    // 找「自己」，拿到的是同队第一名武将的手牌数；报价按真正的行动者算 → 报价说「能换到【酒】」，
    // 选目标却挑了另一个目标，换完仍是已用项，两名相赴持有者把同一张牌来回换到步数耗尽。
    const s = build(['liulanzhi', 'xusheng', 'huatuo'], ['caocao', 'guojia', 'dianwei_jie'], 3405)
    const lz = s.generals[3]
    const xs = s.generals[4]
    const responder = s.generals[5]
    for (const g of [lz, xs, responder]) g.playerId = 'xf-same-player'
    lz.hand = [card('xf-lz-1', 'dodge', CardSuit.CLUB, 5)]
    xs.hand = [
        card('xf-xs-1', 'slash', CardSuit.SPADE, 7), card('xf-xs-2', 'slash', CardSuit.HEART, 8),
        card('xf-xs-3', 'dodge', CardSuit.DIAMOND, 9), card('xf-xs-4', 'wine', CardSuit.CLUB, 3),
        card('xf-xs-5', 'peach', CardSuit.HEART, 4),
    ]
    responder.hand = [card('xf-r-1', BasicCardName.ATTACK, CardSuit.SPADE, 6), card('xf-r-2', BasicCardName.DODGE, CardSuit.DIAMOND, 4)]
    responder.xiangfuUsed = []
    s.generals[0].hand = [card('xf-c-1', 'peach', CardSuit.HEART, 3), card('xf-c-2', 'dodge', CardSuit.CLUB, 2),
        card('xf-c-3', 'wine', CardSuit.SPADE, 9)]
    s.generals[1].hand = [card('xf-g-1', 'dodge', CardSuit.DIAMOND, 8)]
    s.generals[2].hand = []
    check('相赴选目标用例：三名武将共用同一 playerId',
        lz.playerId === xs.playerId && xs.playerId === responder.playerId && lz.playerId === 'xf-same-player',
        [lz.playerId, xs.playerId, responder.playerId])
    const payload: any = {}
    respondChooseTarget(s, responder.playerId, { skillId: 'liulanzhi_xiangfu', candidateIndices: [0, 1, 2] } as any,
        5, payload)
    // 只有「自己 2 张 vs 他 0 张」（差 2 → 差 0）能换到未用过的【酒】；按同队第一名（1 张）算会错挑 0
    check('相赴选目标：按响应者自己的手牌数算，而不是同队第一名武将的',
        payload.targetIndex === 2, payload)
}

{
    // 同一根因的另一处：反侧的面板选项若按 playerId 找「自己」，会拿到同队第一名武将的体力，
    // 报价（按真正的行动者算）说「能开桃园」，面板却因为「已经满血」放弃 → 出牌阶段空转（seed 6180）。
    const s = build(['liulanzhi', 'xusheng', 'changxi'], ['caocao', 'guojia', 'dianwei_jie'], 3406)
    const zrUser = s.generals[5]
    for (const i of [3, 4, 5]) s.generals[i].playerId = 'zr-same-player'
    s.generals[3].hp = s.generals[3].maxHp - 1 // 同队第一名武将带伤：按它算会得到「不能开桃园」
    s.generals[4].hp = 1
    zrUser.hp = zrUser.maxHp
    zrUser.hand = [
        card('zr-o-1', 'qinggang_sword', CardSuit.SPADE, 6, CardCategory.EQUIPMENT),
        card('zr-o-2', 'plus_horse', CardSuit.CLUB, 5, CardCategory.EQUIPMENT),
    ]
    const zrQuote = fanceQuoteScore(zrUser, 2, [], 3)
    const zrPick = pickSkillOption(s, zrUser as any, zrUser.playerId, 'changxi_fance_use',
        [
            { action: 'fance_peach', label: '将2张手牌当【桃园结义】使用' },
            { action: 'decline', label: '不发动' },
        ], {})
    check('反侧：响应者不是同队第一名武将时，面板仍按自己的体力算', zrQuote > 0, zrQuote)
    check('反侧：报价成立时面板不会放弃（不按同队第一名武将的体力放弃）', zrPick === 'fance_peach', zrPick)
}

{
    // 根因：0 张手牌时引擎的【桃园结义】选项不成立（half = 0），报价却只看体力与伤兵，
    // 于是 AI 报价 → 引擎报「当前没有满足条件的【反侧】用法」→ 拒绝动作（seed 2004）。
    const s = build(['changxi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3407)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = ME
    const zr = s.generals[ME]
    zr.hp = zr.maxHp
    zr.hand = []
    zr.judgeZone = []
    zr.equip = {}
    s.generals[4].hp = 1
    const emptyScore = fanceQuoteScore(zr, 1, [], 3)
    check('反侧：0 张手牌时报价分 ≤ 0', emptyScore <= 0, emptyScore)
    const emptyUse = handleUseSkill(s, zr.playerId,
        { skillId: FANCE, cardIds: [], targetIndices: [], useCard: false } as any) as any
    check('反侧：0 张手牌时引擎确实没有可用选项', !!emptyUse?.error, emptyUse)
}

console.log('[AI 报价：神君 / 暮锐 会主动发动]')
{
    // 神君：手里留着“神君”牌、记录里有【无中生有】时应当折成它
    const s = build(['xunshu_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3403)
    const xs = s.generals[ME]
    xs.playerId = 'sj-me'
    xs.hand = [
        card('sj-1', 'draw_two', CardSuit.HEART, 7), card('sj-2', 'draw_two', CardSuit.DIAMOND, 8),
        card('sj-3', 'dodge', CardSuit.CLUB, 4),
    ]
    xs.shenjunCards = ['sj-1']
    xs.shenjunNames = ['draw_two']
    const sjPick = pickSkillOption(s, xs as any, xs.playerId, 'xunshu_zu_shenjun_use',
        [
            { action: 'shenjun_0', label: '将1张“神君”牌当【无中生有】使用' },
            { action: 'decline', label: '不发动' },
        ], { xunshu_zu_shenjun_names: ['draw_two'] })
    check('神君：记录里有【无中生有】时 AI 会折牌发动', sjPick === 'shenjun_0', sjPick)
}

{
    // 暮锐：带伤且手里有【桃】时白捡一次回复
    const s = build(['zhangyi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3404)
    const zy = s.generals[ME]
    zy.playerId = 'zy-me'
    zy.hp = zy.maxHp - 1
    zy.hand = [card('zy-1', 'peach', CardSuit.HEART, 3), card('zy-2', 'dodge', CardSuit.DIAMOND, 4)]
    const zyPick = pickSkillOption(s, zy as any, zy.playerId, 'zhangyi_murui',
        [
            { action: 'murui_use', label: '使用一张牌' },
            { action: 'decline', label: '不发动' },
        ], {})
    check('暮锐：带伤且有【桃】时 AI 会发动', zyPick === 'murui_use', zyPick)
}

{
    // 反侧：三组「前半句」交换（作者拍板：A 未用/获牌、B 体力/手牌满、C 无武器/无异势力）
    const s = build(['changxi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3308)
    s.pendingResponseQueue = []
    s.turnSerial = 9
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = ME
    const xc = s.generals[ME]
    xc.hp = xc.maxHp - 1
    xc.hand = [card('fc-1', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    const foe0 = s.generals[FOE]
    foe0.equip = { ...foe0.equip, weapon: card('fc-w', 'zhuge_liannu', CardSuit.CLUB, 1, CardCategory.EQUIPMENT) as any }
    // 令三组前半句都不满足：本阶段已有用牌、体力/手牌未满、场上有武器且存在异势力角色
    runCardUsedHooks(s, foe0, card('fc-used', BasicCardName.ATTACK, CardSuit.SPADE, 7))
    const fcUse = handleUseSkill(s, xc.playerId, { skillId: FANCE, cardIds: [], targetIndices: [], useCard: false } as any)
    const fcOpts = ((findPending(s, `${FANCE}_use`)?.context as any)?.options ?? []).map((o: any) => o.action)
    check('反侧：三组前半句皆不满足时提供交换入口', !fcUse?.error && fcOpts.includes('fance_exchange'), fcOpts)
    handleRespond(s, xc.playerId, { action: 'fance_exchange' } as any)
    const fcPermPending = findPending(s, `${FANCE}_perm`)
    check('反侧：交换时提供三组前半句的 6 种排列', !!fcPermPending
        && ((fcPermPending.context as any)?.options ?? []).length === 6,
        (fcPermPending?.context as any)?.options)
    handleRespond(s, xc.playerId, { action: 'perm:1,2,0' } as any)
    check('反侧：玩家选定的交换排列写入武将继续生效',
        Array.isArray(xc.fanceConditionPerm) && xc.fanceConditionPerm.join(',') === '1,2,0',
        xc.fanceConditionPerm)
}

{
    // 远交近攻：新锦囊定义/结算 —— 目标摸 1，自己摸 3；只能指定势力不同的其他角色
    const s = build(['changxi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3309)
    s.pendingResponseQueue = []
    s.turnSerial = 10
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = ME
    const xc = s.generals[ME]
    xc.hand = [card('far-1', TrickCardName.FAR_REACH, CardSuit.HEART, 3, CardCategory.TRICK, { trickType: 'instant' })]
    s.deck = Array.from({ length: 8 }, (_, i) => card('far-d' + i, BasicCardName.DODGE, CardSuit.HEART, 2))
    const beforeSelf = xc.hand.length
    const beforeTarget = s.generals[FOE].hand.length
    const farRes = handleUseCard(s, xc.playerId, { cardId: 'far-1', targetIndices: [FOE] } as any)
    negateWindowTimeout(s)
    check('远交近攻：对异势力目标使用后目标摸1、自己摸3',
        !farRes?.error && s.generals[FOE].hand.length === beforeTarget + 1 && xc.hand.length === beforeSelf - 1 + 3,
        `res=${JSON.stringify(farRes)} self=${xc.hand.length} tgt=${s.generals[FOE].hand.length}`)
    check('远交近攻：结算日志包含双方摸牌',
        s.log.some(l => (l as any).text.includes('远交近攻') && (l as any).text.includes('摸了 3 张牌')),
        s.log.slice(-5).map((l: any) => l.text))
}

{
    // 反侧：无懈窗口将场上一张牌当【无懈可击】使用（交换后条件组可映射到 B/C 组）
    const s = build(['changxi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3310)
    s.pendingResponseQueue = []
    s.turnSerial = 11
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = ME
    const xc = s.generals[ME]
    xc.hp = xc.maxHp
    xc.hand = Array.from({ length: xc.hp }, (_, i) => card('fc-n' + i, BasicCardName.DODGE, CardSuit.DIAMOND, 2))
    xc.equip = { ...xc.equip, weapon: card('fc-field', 'zhuge_liannu', CardSuit.CLUB, 1, CardCategory.EQUIPMENT) as any }
    // 默认排列：本阶段已经有角色使用牌 ⇒ A 组条件不满足，不能拿场牌当无懈
    runCardUsedHooks(s, xc, card('fc-used-neg', BasicCardName.ATTACK, CardSuit.SPADE, 7))
    check('反侧无懈：默认排列下本阶段已使用牌则条件不满足', !canUseFanceAsNegate(s, xc))
    // 交换为 [1,0,2]：效果组 0（无懈）改看 B 组条件（体力/手牌满），当前满足
    xc.fanceConditionPerm = [1, 0, 2]
    check('反侧无懈：交换后效果组0映射到已满足的B组条件', canUseFanceAsNegate(s, xc))
    s.negateWindow = {
        trickCardName: TrickCardName.DUEL, trickUserIndex: 0, trickTargetIndex: ME,
        trickTargetName: '昌豨', isCurrentlyNegated: false, passedPlayerIds: [],
        negateCount: 0, startedAt: Date.now(), anyoneHasNegate: true,
    } as any
    const negRes: any = handleNegateRespond(s, xc.playerId, { generalIndex: ME, skillId: 'changxi_fance', cardId: 'fc-field' } as any)
    check('反侧无懈：成功将场牌当【无懈可击】使用并抵消原锦囊',
        (!negRes || !('error' in negRes))
        && s.negateWindow?.isCurrentlyNegated === true
        && !xc.equip.weapon && s.discard.some(c => c.id === 'fc-field')
        && !!xc.fancePhase,
        { negRes, negated: s.negateWindow?.isCurrentlyNegated, weapon: xc.equip.weapon, discard: s.discard.map(c => c.id) })
    check('反侧无懈：发动日志记录场牌当【无懈可击】',
        s.log.some(l => (l as any).text.includes('反侧') && (l as any).text.includes('无懈可击')),
        s.log.slice(-3).map((l: any) => l.text))
}

finishChecks('乱斗池新技能')
