/**
 * 塔防单层战斗（P1b）：座次排序与真实建局。
 *
 * 这一片跑的是真实的 `beginRoguelikeBattle`，双方都交给 AI 驱动（正式局由界面接管）。
 * 锁两件事：行动顺序只由速度决定；层与层之间公有牌堆张数守恒。
 */
import { check, finishChecks } from '../../harness'
import { createRoguelikeDeck } from '../../../src/modes/Roguelike/roguelike-cards'
import { Faction } from 'sgsoffline-shared'
import { beginTdLayerBattle, fightTdLayer, orderSeatsBySpeed } from '../../../src/modes/TowerDefense/td-layer-runner'
import { applyFloorResult, createField, type TdUnit } from '../../../src/modes/TowerDefense/td-battle'
import type { TdFloor, TdBattleKind } from '../../../src/modes/TowerDefense/td-types'

let seq = 0
function makeUnit(generalId: string, star: 1 | 2 | 3, speed: number, enemy: boolean, floor: TdFloor = 'lower'): TdUnit {
    return {
        uid: `u${++seq}`,
        generalId,
        name: generalId,
        star,
        enemy,
        floor,
        hp: 4,
        maxHp: 4,
        contention: star,
        speed,
        skillIds: [],
        tacticKeys: [],
    }
}

console.log('[座次只由速度决定]')
{
    // 故意打乱输入顺序：位置（层）与下标都不应影响结果
    const a = makeUnit('guanyu', 2, 3, false, 'upper')
    const b = makeUnit('zhaoyun', 3, 7, false, 'lower')
    const c = makeUnit('liubei', 1, 1, false, 'middle')
    const d = makeUnit('caocao', 2, 5, true, 'lower')
    const order = orderSeatsBySpeed([a, c, d, b]).map(u => u.name)
    check('速度降序：7 → 5 → 3 → 1', order.join(',') === 'zhaoyun,caocao,guanyu,liubei', order.join(','))

    const sameSpeedLowStar = makeUnit('x1', 1, 4, false, 'lower')
    const sameSpeedHighStar = makeUnit('x2', 3, 4, false, 'lower')
    const tieOrder = orderSeatsBySpeed([sameSpeedLowStar, sameSpeedHighStar]).map(u => u.name)
    check('同速时星级高者先', tieOrder.join(',') === 'x2,x1', tieOrder.join(','))

    const tieEnemy = makeUnit('e1', 2, 4, true, 'lower')
    const tieAlly = makeUnit('a1', 2, 4, false, 'lower')
    const sideOrder = orderSeatsBySpeed([tieEnemy, tieAlly]).map(u => u.name)
    check('同速同星时我方先', sideOrder.join(',') === 'a1,e1', sideOrder.join(','))

    const dupA = makeUnit('d1', 2, 4, false)
    const dupB = makeUnit('d2', 2, 4, false)
    const dupOrder = orderSeatsBySpeed([dupA, dupB]).map(u => u.name)
    check('仍相同则按登场顺序', dupOrder.join(',') === 'd1,d2', dupOrder.join(','))
}

console.log('[真实建局：1v1 打完并回收牌堆]')
{
    const deck = createRoguelikeDeck()
    const before = deck.length
    const ally = makeUnit('guanyu', 1, 3, false)
    const enemy = makeUnit('zhaoyun', 1, 3, true)
    const out = fightTdLayer({ deck, allies: [ally], enemies: [enemy], seed: 9001, label: '测试层' })
    check('战斗跑到了结束（没有卡死）', out.steps > 0 && out.steps < 20000, `steps=${out.steps}`)
    check('我方体力有回写', Object.keys(out.allyHp).length === 1, JSON.stringify(out.allyHp))
    check(`公有牌堆张数守恒（${before}）`, out.deck.length === before, `after=${out.deck.length}`)
    check('层内胜负已判定',
        out.cleared ? out.enemyAlive.length === 0 : out.enemyAlive.length > 0,
        `cleared=${out.cleared} enemyAlive=${out.enemyAlive.length}`)
}

console.log('[层间牌堆守恒：连续两层]')
{
    const deck = createRoguelikeDeck()
    const before = deck.length
    const first = fightTdLayer({
        deck,
        allies: [makeUnit('guanyu', 1, 3, false)],
        enemies: [makeUnit('zhaoyun', 1, 3, true)],
        seed: 9101,
        label: '第 1 层',
    })
    check('第一层结束牌数不变', first.deck.length === before, `after=${first.deck.length}`)

    const second = fightTdLayer({
        deck: first.deck,
        allies: [makeUnit('zhangfei', 1, 3, false)],
        enemies: [makeUnit('liubei', 1, 3, true)],
        seed: 9102,
        label: '第 2 层',
    })
    check('第二层结束牌数仍不变（层间守恒）', second.deck.length === before, `after=${second.deck.length}`)
    check('两层的 id 完全一致，没有丢牌或重复',
        second.deck.map(c => c.id).sort().join('|') === deck.map(c => c.id).sort().join('|'),
        `before=${before} after=${second.deck.length}`)
}

console.log('[难度修正：敌人侧]')
{
    const ally = (skills: string[]) => ({ ...makeUnit('guojia', 1, 3, false), skillIds: skills })
    const build = (difficulty: number, kind?: TdBattleKind) => beginTdLayerBattle({
        deck: createRoguelikeDeck(),
        allies: [ally([])],
        enemies: [makeUnit('zhaoyun', 2, 5, true), makeUnit('liubei', 1, 2, true)],
        seed: 9201,
        label: '难度检查',
        difficulty,
        kind,
    })
    const cool = (handoff: ReturnType<typeof build>) =>
        handoff.session.state.generals.filter(g => g.faction === Faction.COOL)

    const d0 = build(0)
    const d1 = build(1)
    const d2 = build(2)
    const d3 = build(3)
    check('难度 1：敌人初始手牌 +1',
        cool(d1)[0].hand.length === cool(d0)[0].hand.length + 1,
        `${cool(d0)[0].hand.length} → ${cool(d1)[0].hand.length}`)
    check('难度 2：敌人摸牌阶段额外摸 1 张（建局参数落到 ctx）',
        d2.session.ctx.enemyDraw === 1 && d0.session.ctx.enemyDraw === 0,
        `${d0.session.ctx.enemyDraw} → ${d2.session.ctx.enemyDraw}`)
    check('难度 3：敌人全体体力上限 +1',
        cool(d3)[0].maxHp === cool(d0)[0].maxHp + 1 && cool(d3)[1].maxHp === cool(d0)[1].maxHp + 1,
        `${cool(d0).map(g => g.maxHp).join('/')} → ${cool(d3).map(g => g.maxHp).join('/')}`)
    check('难度 3 为止不加敌方战法', d3.enemyTactics.length === 0, d3.enemyTactics.join(','))

    const elite4 = build(4, 'elite')
    const normal4 = build(4, 'normal')
    check('难度 4：精英层追加一条敌方战法', elite4.enemyTactics.length === 1, elite4.enemyTactics.join(','))
    check('难度 4：普通层不追加', normal4.enemyTactics.length === 0, normal4.enemyTactics.join(','))
    check('难度 4 的追加战法写进战斗简报', elite4.session.brief.enemyTactics.includes(elite4.enemyTactics[0]),
        elite4.session.brief.enemyTactics.join(','))

    const boss5 = beginTdLayerBattle({
        deck: createRoguelikeDeck(),
        allies: [ally(['guojia_tiandu', 'guojia_yiji'])],
        enemies: [makeUnit('zhaoyun', 3, 6, true)],
        seed: 9202,
        label: '首领 · 难度 5',
        difficulty: 5,
        kind: 'boss',
    })
    const boss4 = beginTdLayerBattle({
        deck: createRoguelikeDeck(),
        allies: [ally(['guojia_tiandu', 'guojia_yiji'])],
        enemies: [makeUnit('zhaoyun', 3, 6, true)],
        seed: 9202,
        label: '首领 · 难度 4',
        difficulty: 4,
        kind: 'boss',
    })
    const allySkillsAt = (handoff: ReturnType<typeof build>) =>
        handoff.session.state.generals.find(g => g.faction === Faction.WARM)?.acquiredSkills.length ?? -1
    check('难度 5：首领战封印我方一个技能', allySkillsAt(boss5) === allySkillsAt(boss4) - 1,
        `${allySkillsAt(boss4)} → ${allySkillsAt(boss5)}`)
    check('难度 5 只封首领战', allySkillsAt(build(5, 'normal')) === allySkillsAt(build(4, 'normal')),
        `${allySkillsAt(build(4, 'normal'))} → ${allySkillsAt(build(5, 'normal'))}`)
}

console.log('[难度 0：战后回复]')
{
    const field = createField(9301, 1, { difficulty: 0 })
    field.phase = 'battle'
    const hurt = { ...makeUnit('guanyu', 1, 3, false), hp: 2, maxHp: 4 }
    const intact = { ...makeUnit('zhaoyun', 1, 3, false), hp: 4, maxHp: 4 }
    field.units.push(hurt, intact)
    applyFloorResult(field, 'lower', {
        allyHp: { [hurt.uid]: 2, [intact.uid]: 4 },
        allyAlive: [hurt.uid, intact.uid],
        enemyAlive: [],
        cleared: true,
    })
    check('战后回复 1 点（不超上限）', hurt.hp === 3 && intact.hp === 4, `${hurt.hp}/${intact.hp}`)

    const hard = createField(9302, 1, { difficulty: 1 })
    hard.phase = 'battle'
    const hurt2 = { ...makeUnit('guanyu', 1, 3, false), hp: 2, maxHp: 4 }
    hard.units.push(hurt2)
    applyFloorResult(hard, 'lower', {
        allyHp: { [hurt2.uid]: 2 },
        allyAlive: [hurt2.uid],
        enemyAlive: [],
        cleared: true,
    })
    check('难度 1 不回血', hurt2.hp === 2, String(hurt2.hp))
}

finishChecks('塔防单层战斗')
