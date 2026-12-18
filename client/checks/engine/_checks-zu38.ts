/**
 * 乱斗池第三十八批（2026-12-17）：廖化。
 * 覆盖定义、乱斗池成员，以及当先（阶段选择/相邻失去体力/阶段计划）与伏枥（交换闪杀/牌少者决斗）的核心判据。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { handleRespond } from '../../src/engine/game-actions'
import { processAutoExecutePending } from '../../src/engine/game-actions/skill-core'
import {
    liaohuaPhasesAdjacent, maybeLiaohuaDangxian, maybeLiaohuaFuxiEnd, maybeLiaohuaFuxiPrep,
} from '../../src/engine/game-actions/liaohua-skills'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

// 定义与池成员
{
    const def = getGeneralById('liaohua')
    check('廖化：定义（4 体力 · 蜀 · 男）',
        def?.name === '廖化' && def.maxHp === 4 && def.kingdom === 'shu' && def.gender === 'male',
        { name: def?.name, hp: def?.maxHp, kingdom: def?.kingdom })
    check('廖化：技能 id 与顺序',
        def?.skills.map(s => s.id).join(',') === 'liaohua_dangxian,liaohua_fuxi',
        def?.skills.map(s => s.id))
    check('廖化：伏枥技能 id 存在', def?.skills.some(s => s.id === 'liaohua_fuxi'))
    check('廖化：已在乱斗池', BRAWL_POOL_IDS.includes('liaohua'))
}

// 当先：相邻判定与选项
{
    check('当先：相邻阶段判定',
        liaohuaPhasesAdjacent('judge', 'draw')
        && liaohuaPhasesAdjacent('draw', 'action')
        && liaohuaPhasesAdjacent('action', 'discard')
        && !liaohuaPhasesAdjacent('judge', 'action')
        && !liaohuaPhasesAdjacent('draw', 'discard'))

    const s = build(['liaohua', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 81)
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    const lh = s.generals[3]
    const queued = maybeLiaohuaDangxian(s, lh)
    const ask = findPending(s, 'liaohua_dangxian')
    const opts = ((ask?.context as any)?.options ?? []) as { action: string }[]
    check('当先：回合开始弹出 6 种阶段组合且为锁定技无放弃项',
        queued && !!ask && opts.length === 6 && !opts.some(o => o.action === 'decline'),
        opts.map(o => o.action))
}

// 当先：相邻失去 1 点体力，非相邻不失去；所选阶段进入计划
{
    const s = build(['liaohua', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 82)
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    const lh = s.generals[3]
    lh.hp = 4
    maybeLiaohuaDangxian(s, lh)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'pair:draw:action' } as any)
    check('当先：相邻组合失去 1 点体力并进入出牌阶段',
        lh.hp === 3 && (s.turnPhase as TurnPhase) === TurnPhase.ACTION
        && lh.duduanPlan?.order.join(',') === 'draw,action',
        { hp: lh.hp, phase: s.turnPhase, plan: lh.duduanPlan })
}
{
    const s = build(['liaohua', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 83)
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    const lh = s.generals[3]
    lh.hp = 4
    maybeLiaohuaDangxian(s, lh)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'pair:judge:action' } as any)
    check('当先：非相邻组合不失去体力并进入出牌阶段',
        lh.hp === 4 && (s.turnPhase as TurnPhase) === TurnPhase.ACTION
        && lh.duduanPlan?.order.join(',') === 'judge,action',
        { hp: lh.hp, phase: s.turnPhase, plan: lh.duduanPlan })
}

// 伏枥：准备阶段交换【闪】，牌少者获得决斗询问；拒绝决斗后继续走到当先
{
    const s = build(['liaohua', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 84)
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    const lh = s.generals[3]
    const target = s.generals[0]
    lh.hand = [
        card('lx-1', 'dodge', CardSuit.HEART, 2),
        card('lx-2', 'dodge', CardSuit.DIAMOND, 2),
        card('lx-3', 'attack', CardSuit.SPADE, 7),
    ] as never
    target.hand = [
        card('lx-4', 'dodge', CardSuit.CLUB, 2),
        card('lx-5', 'attack', CardSuit.SPADE, 8),
    ] as never
    check('伏枥：准备阶段可发动并给出目标选项', maybeLiaohuaFuxiPrep(s, lh) && !!findPending(s, 'liaohua_fuxi_prep'))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 't:0' } as any)
    check('伏枥：准备阶段交换全部【闪】后牌少者（廖化）获得决斗询问',
        lh.hand.length === 2 && target.hand.length === 3
        && lh.hand.filter(c => String(c.name) === BasicCardName.DODGE).length === 1
        && target.hand.filter(c => String(c.name) === BasicCardName.DODGE).length === 2
        && !!findPending(s, 'liaohua_fuxi_duel'),
        { lh: lh.hand.map(c => c.name), target: target.hand.map(c => c.name) })
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    processAutoExecutePending(s)
    check('伏枥：拒绝决斗后继续触发当先',
        !findPending(s, 'liaohua_fuxi_duel') && !!findPending(s, 'liaohua_dangxian'))
}

// 伏枥：准备阶段确认决斗会产生视为使用【决斗】的日志
{
    const s = build(['liaohua', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 85)
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    const lh = s.generals[3]
    const target = s.generals[0]
    lh.hand = [
        card('dl-1', 'dodge', CardSuit.HEART, 2),
        card('dl-2', 'dodge', CardSuit.DIAMOND, 2),
        card('dl-3', 'attack', CardSuit.SPADE, 7),
    ] as never
    target.hand = [
        card('dl-4', 'dodge', CardSuit.CLUB, 2),
        card('dl-5', 'attack', CardSuit.SPADE, 8),
    ] as never
    maybeLiaohuaFuxiPrep(s, lh)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 't:0' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('伏枥：确认后牌少者视为对牌多者使用【决斗】',
        (s.log ?? []).some(line => String((line as any)?.text ?? line).includes('【伏枥】视为对')
            && String((line as any)?.text ?? line).includes('【决斗】')),
        (s.log ?? []).slice(-4).map((l: any) => l?.text))
}

// 伏枥：结束阶段交换【杀】，回应结束后继续回合收尾
{
    const s = build(['liaohua', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 86)
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const lh = s.generals[3]
    const target = s.generals[0]
    lh.hand = [
        card('ls-1', 'attack', CardSuit.SPADE, 7),
        card('ls-2', 'attack', CardSuit.CLUB, 8),
        card('ls-3', 'dodge', CardSuit.HEART, 2),
    ] as never
    target.hand = [
        card('ls-4', 'attack', CardSuit.DIAMOND, 9),
        card('ls-5', 'dodge', CardSuit.HEART, 3),
        card('ls-6', 'dodge', CardSuit.DIAMOND, 4),
    ] as never
    const serialBefore = s.turnSerial
    check('伏枥：结束阶段可发动并给出目标选项', maybeLiaohuaFuxiEnd(s, lh) && !!findPending(s, 'liaohua_fuxi_end'))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 't:0' } as any)
    check('伏枥：结束阶段交换全部【杀】后牌少者（廖化）获得决斗询问',
        lh.hand.length === 2 && target.hand.length === 4
        && lh.hand.filter(c => String(c.name) === BasicCardName.ATTACK).length === 1
        && target.hand.filter(c => String(c.name) === BasicCardName.ATTACK).length === 2
        && !!findPending(s, 'liaohua_fuxi_duel'),
        { lh: lh.hand.map(c => c.name), target: target.hand.map(c => c.name) })
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    processAutoExecutePending(s)
    check('伏枥：结束阶段回应后继续收尾并推进回合',
        s.turnSerial !== serialBefore || s.activeGeneralIndex !== 3,
        { serial: s.turnSerial, active: s.activeGeneralIndex })
}

finishChecks('第三十八批 1 将（廖化）')