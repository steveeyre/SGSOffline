/**
 * 塔防整环（P1c）：开场部署 → 每轮（敌袭 → 部署 → 逐层战斗 → 轮进）→ 通关 / 失败。
 *
 * 两部分：
 * 1. 真实建局跑完第 1 环，锁"整环能跑完、公有牌堆跨轮守恒、漏怪伤害与帅旗对得上"；
 * 2. 固定场面锁"没有战斗的轮次不清场"，即我方单位只在阵亡时离场。
 */
import { check, finishChecks } from '../../harness'
import {
    advanceRound,
    autoDeploy,
    createField,
    runRing,
    type TdFieldState,
    type TdFighter,
    type TdUnit,
} from '../../../src/modes/TowerDefense/td-battle'
import { createTdFighter } from '../../../src/modes/TowerDefense/td-layer-runner'
import { FLAG_DAMAGE, FLAG_HP } from '../../../src/modes/TowerDefense/td-tables'

console.log('[第 1 环：固定种子跑完]')
{
    const state: TdFieldState = createField(3001, 1)
    const deckBefore = state.publicDeck.length
    const fighter = createTdFighter({
        getDeck: () => state.publicDeck,
        setDeck: d => { state.publicDeck = d },
        seed: 3001,
        round: () => state.round,
        label: '第 1 环',
    })

    const rounds = runRing(state, fighter, autoDeploy)

    // 每波敌人按自己的速度逐层推进；某波在最后一轮没被拦下时会带进下一轮才漏到帅旗，
    // 所以整环实际轮数可以 ≥ 波次数（ringIsCleared 按「全部波次到场且场上无存活敌人」收束）。
    // 敌方武将按卡池随机抽，卡池变化会改变固定种子抽到的敌人与战斗结果，这里不锁死等于波次数。
    check(`波次表里的每一轮都推进到了（第 1 环 ${state.waves.length} 波）`, rounds >= state.waves.length, `rounds=${rounds}`)
    check('结局只有通关或帅旗失败两种',
        state.phase === 'cleared' || state.phase === 'failed', state.phase)
    check('帅旗耐久没有变成负数', state.flagHp >= 0, String(state.flagHp))
    check(`公有牌堆跨轮守恒（${deckBefore}）`, state.publicDeck.length === deckBefore,
        `after=${state.publicDeck.length}`)
    check('第 1 轮敌袭前做过一次开场部署', state.log.some(l => l.includes('开场部署')), '无')
    check('每一轮都记了敌袭与部署日志',
        state.log.filter(l => l.includes('敌袭')).length === rounds
        && state.log.filter(l => l.includes('· 部署')).length === rounds,
        `rounds=${rounds} 敌袭 ${state.log.filter(l => l.includes('敌袭')).length} / 部署 ${state.log.filter(l => l.includes('· 部署')).length}`)

    if (state.phase === 'cleared') {
        check('通关时场上没有存活敌人',
            state.units.every(u => !u.enemy || u.hp <= 0),
            state.units.filter(u => u.enemy && u.hp > 0).map(u => u.name).join(','))
    } else {
        check('失败时帅旗归零', state.flagHp === 0, String(state.flagHp))
    }

    // 漏怪伤害对账：帅旗耐久 = 10 − Σ 漏怪伤害（失败时截断到 0）
    const leaked = state.log
        .map(l => /(\d)★ 敌人漏到帅旗/.exec(l))
        .filter(Boolean)
        .reduce((sum, m) => sum + FLAG_DAMAGE[Number((m as RegExpExecArray)[1]) as 1 | 2 | 3], 0)
    check('帅旗耐久与漏怪记录一致',
        state.flagHp === Math.max(0, FLAG_HP - leaked), `hp=${state.flagHp} 漏=${leaked}`)

    check('我方单位只落在三个可驻守层位',
        state.units.filter(u => !u.enemy).every(u => u.floor !== 'flag'),
        state.units.filter(u => !u.enemy && u.floor === 'flag').map(u => u.name).join(','))
}

console.log('[跨轮不撤：没有战斗的轮次不清场]')
{
    const state = createField(41, 1)
    const ally: TdUnit = {
        uid: 'test-ally-1',
        generalId: 'liubei',
        name: '测试武将',
        star: 3,
        enemy: false,
        floor: 'middle',
        hp: 5,
        maxHp: 5,
        contention: 0,
        speed: 5,
        skillIds: [],
        tacticKeys: [],
    }
    state.units.push(ally)

    // 桩：我方不死、敌方全灭
    const stub: TdFighter = (_floor, allies, enemies) => ({
        allyHp: Object.fromEntries(allies.map(u => [u.uid, u.hp])),
        allyAlive: allies.map(u => u.uid),
        enemyAlive: [],
        cleared: true,
    })

    for (let i = 0; i < state.waves.length; i++) advanceRound(state, stub)

    check('跑完本环后我方武将仍在场上', state.phase === 'cleared' && ally.hp > 0,
        `${state.phase} hp=${ally.hp}`)
    check('我方武将没有被挪动层位', ally.floor === 'middle', ally.floor)
    check('没有战斗的层不会凭空清空我方单位',
        state.units.filter(u => !u.enemy && u.hp > 0).length === 1,
        String(state.units.filter(u => !u.enemy && u.hp > 0).length))
}

finishChecks('塔防整环')
