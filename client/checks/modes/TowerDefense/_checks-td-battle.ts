/**
 * 塔防战场状态机检查（P1a）：敌袭判定、上行、帅旗、费用与抽牌、逐层战斗的写回。
 *
 * 单层的三国杀对局在这里用假 fighter 顶替：本文件只验证"层这一侧"的规则，
 * 真实建局由 _checks-td-battle-play.ts（P1b）在接入 beginRoguelikeBattle 后再补。
 */
import { check, finishChecks } from '../../harness'
import { archetypeOf, generalsOfArchetype } from '../../../src/engine/general-archetypes'
import {
    applyFloorResult,
    battlePhase,
    cOf,
    createField,
    deployGeneral,
    deployPhase,
    deployUsed,
    endDeployPhase,
    placeEnemy,
    recheckResident,
    sOf,
    unitsOn,
    type TdFieldState,
    type TdUnit,
} from '../../../src/modes/TowerDefense/td-battle'
import { contentionOf, FLAG_HP, RING_BATTLES, STALEMATE_LIMIT } from '../../../src/modes/TowerDefense/td-tables'
import { makeGeneralCard } from '../../../src/modes/TowerDefense/td-cards'
import { tdBattleBarInfo, type TdSession } from '../../../src/modes/TowerDefense/td-session'
import { TD_FLOOR_LABEL, type TdFloor } from '../../../src/modes/TowerDefense/td-types'

/** 一个真实的辅助类武将：它的牵制值必须是 2×星级 */
const SUPPORT_ID = generalsOfArchetype('辅助')[0]

/** 检查默认用难度 1：难度 0 的战后回血会改变体力断言，回血单独在 _checks-td-battle-play 里测 */
function emptyField(ring = 1): TdFieldState {
    return createField(20261207, ring, { difficulty: 1 })
}

function addAlly(state: TdFieldState, generalId: string, star: 1 | 2 | 3, floor: TdFloor): TdUnit {
    const category = archetypeOf(generalId)?.category ?? '特殊'
    const unit: TdUnit = {
        uid: `t_${generalId}_${floor}_${state.units.length}`,
        generalId,
        name: generalId,
        star,
        enemy: false,
        floor,
        hp: 4,
        maxHp: 4,
        contention: contentionOf(star, category),
        speed: 2 * star,
        skillIds: [],
        tacticKeys: [],
    }
    state.units.push(unit)
    return unit
}

/** 敌人一律按"入场 → 判定上行"的真实路径放入 */
function addEnemy(state: TdFieldState, star: 1 | 2 | 3): TdUnit {
    const unit: TdUnit = {
        uid: `e_${state.units.length}`,
        generalId: 'guanyu',
        name: '敌',
        star,
        enemy: true,
        floor: 'lower',
        hp: 4,
        maxHp: 4,
        contention: star,
        speed: 2 * star,
        skillIds: [],
        tacticKeys: [],
    }
    placeEnemy(state, unit)
    return unit
}

console.log('[S / C 判定]')
{
    const state = emptyField()
    // 辅助类武将 1★ 牵制值 2，两个 = C 4
    addAlly(state, SUPPORT_ID, 1, 'lower')
    addAlly(state, SUPPORT_ID, 1, 'lower')
    check('两层辅助 1★ 的 C = 4', cOf(state, 'lower') === 4, String(cOf(state, 'lower')))

    for (let i = 0; i < 3; i++) addEnemy(state, 1)
    check('S=3 < C=4 时敌人全部停留', unitsOn(state, 'lower', 'enemy').length === 3,
        `停留 ${unitsOn(state, 'lower', 'enemy').length}`)
    check('S 允许超过 C 前的层内 S', sOf(state, 'lower') === 3, String(sOf(state, 'lower')))

    addEnemy(state, 1)
    check('S 达到 C 后新敌人立即上行（已停留的不重新上行）',
        unitsOn(state, 'lower', 'enemy').length === 3,
        `下层剩 ${unitsOn(state, 'lower', 'enemy').length}`)
    check('无我方单位的中 / 上层当场放行，漏到帅旗扣 1 点',
        state.flagHp === 9, String(state.flagHp))
    check('漏过帅旗的敌人移出战场', unitsOn(state, 'flag', 'enemy').length === 0)
}

console.log('[无我方单位即放行]')
{
    const state = emptyField()
    addEnemy(state, 2)
    check('空层不执行战斗，敌人直接上行', unitsOn(state, 'lower', 'enemy').length === 0)
    check('2★ 漏怪扣 2 点', state.flagHp === 8, String(state.flagHp))
}

console.log('[漏首领即输]')
{
    const state = emptyField(10)
    addEnemy(state, 3)
    check('3★ 漏到帅旗打满 10 点', state.flagHp === 0, String(state.flagHp))
    check('帅旗归零即整场失败', state.phase === 'failed', state.phase)
}

console.log('[复核驻留敌人]')
{
    const state = emptyField()
    addAlly(state, SUPPORT_ID, 1, 'lower')
    addAlly(state, SUPPORT_ID, 1, 'lower')
    addEnemy(state, 1)
    check('有 C 时敌人留在下层', unitsOn(state, 'lower', 'enemy').length === 1)
    // 我方离场 → C 归零 → 复核应把它送上去
    for (const u of unitsOn(state, 'lower', 'ally')) u.hp = 0
    recheckResident(state)
    check('C 归零后复核把驻留敌人放行', state.flagHp === 9, String(state.flagHp))
    check('复核后下层不再有敌人', unitsOn(state, 'lower', 'enemy').length === 0)
}

console.log('[费用与抽牌]')
{
    const state = emptyField()
    deployPhase(state)
    check('首轮部署费用 3', state.fee === 3, String(state.fee))
    check('每轮抽 5 张', state.hand.length === 5, String(state.hand.length))
    const card = state.hand.find(c => c.kind === 'general')!
    const r = deployGeneral(state, card.id, 'lower')
    check('部署 1★ 武将扣 1 费', r.ok && state.fee === 2, `${r.ok} fee=${state.fee}`)
    check('部署后占用该层部署值 1', deployUsed(state, 'lower') === 1, String(deployUsed(state, 'lower')))

    state.deployValue.lower = 1
    const second = state.hand.find(c => c.kind === 'general')!
    const r2 = deployGeneral(state, second.id, 'lower')
    check('部署值不足时拒绝部署', !r2.ok, r2.error)

    endDeployPhase(state)
    check('部署结束未用的手牌进弃牌堆', state.discard.length > 0 && state.hand.length === 0,
        `discard=${state.discard.length}`)
    const poolBefore = state.pool.length + state.discard.length
    deployPhase(state)
    check('第二轮回费 3 + 结转 2 = 5', state.fee === 5, String(state.fee))
    check('卡池不足时洗回弃牌堆再抽，总量守恒',
        state.hand.length === 5 && state.pool.length + state.discard.length + state.hand.length === poolBefore,
        `hand=${state.hand.length} pool=${state.pool.length} discard=${state.discard.length}`)
}

console.log('[逐层战斗写回]')
{
    const state = emptyField(1)
    addAlly(state, SUPPORT_ID, 1, 'lower')
    addEnemy(state, 1)
    let called: TdFloor[] = []
    battlePhase(state, (floor, allies, enemies) => {
        called.push(floor)
        return {
            allyHp: { [allies[0].uid]: 2 },
            allyAlive: [allies[0].uid],
            enemyAlive: [],
            cleared: true,
        }
    })
    check('只结算有双方的层', called.join(',') === 'lower', called.join(','))
    check('战后我方体力按结果写回', unitsOn(state, 'lower', 'ally')[0].hp === 2)
    check('敌方全灭后该层清空', unitsOn(state, 'lower', 'enemy').length === 0)

    const empty = emptyField(2)
    addAlly(empty, SUPPORT_ID, 1, 'middle')
    let called2: TdFloor[] = []
    battlePhase(empty, (floor) => {
        called2.push(floor)
        return { allyHp: {}, allyAlive: [], enemyAlive: [], cleared: false }
    })
    check('只有一方时不开打', called2.length === 0, called2.join(','))
}

console.log('[部署卡不是武将时拒绝]')
{
    const state = emptyField()
    deployPhase(state)
    const spell = state.hand.find(c => c.kind !== 'general')!
    const r = deployGeneral(state, spell.id, 'lower')
    check('非武将卡不能部署', !r.ok, r.error)
    const fake = makeGeneralCard('guanyu', 3)
    state.hand.push(fake)
    state.fee = 10
    const r3 = deployGeneral(state, fake.id, 'upper')
    check('费用与部署占用都为星级：3★ 花 3 费、占 3', r3.ok && state.fee === 7,
        `ok=${r3.ok} fee=${state.fee}`)
}

console.log('[顶部信息条的取数]')
{
    check('没有战场时信息条返回 null', tdBattleBarInfo(null) === null)

    const state = emptyField(4)
    addAlly(state, SUPPORT_ID, 1, 'lower')
    addAlly(state, SUPPORT_ID, 1, 'lower')
    addEnemy(state, 2)
    // 模拟"正在打下层"：pendingFloors 的首项就是那一层
    const session = { field: state, pendingFloors: ['lower'] as TdFloor[] } as unknown as TdSession
    const info = tdBattleBarInfo(session)!
    check('信息条：帅旗取战场耐久与上限', info.flagHp === state.flagHp && info.flagMax === FLAG_HP,
        `${info.flagHp}/${info.flagMax}`)
    check('信息条：环与总环数取战场与常量', info.ring === 4 && info.ringTotal === RING_BATTLES.length,
        `${info.ring}/${info.ringTotal}`)
    check('信息条：轮次取战场当前轮', info.round === state.round, String(info.round))
    check('信息条：层取 pendingFloors[0] 并带标签',
        info.floor === 'lower' && info.floorLabel === TD_FLOOR_LABEL.lower, info.floorLabel ?? 'null')
    check('信息条：S / C 与战场同源',
        info.s === sOf(state, 'lower') && info.c === cOf(state, 'lower'), `${info.s}/${info.c}`)
    check('信息条：S < C 标为牵制', info.contained === (sOf(state, 'lower') < cOf(state, 'lower')))
    check('信息条：费用取本轮剩余费用', info.fee === state.fee, String(info.fee))
    check('信息条：难度取战场记录', info.difficulty === state.difficulty, String(info.difficulty))

    // 补给节点 / 已收环时没有待打层，不能冒充某一层
    const idle = tdBattleBarInfo({ field: state, pendingFloors: [] } as unknown as TdSession)!
    check('信息条：无待打层时不显示层与 S/C',
        idle.floor === null && idle.s === null && idle.c === null && !idle.contained)
}

console.log('[相持破阵]')
{
    const state = emptyField()
    addAlly(state, SUPPORT_ID, 1, 'lower')
    addAlly(state, SUPPORT_ID, 1, 'lower')
    const enemy = addEnemy(state, 1)
    check('1★ 敌人被 C=4 牵制在下层', enemy.floor === 'lower', enemy.floor)

    const allyIds = unitsOn(state, 'lower', 'ally').map(u => u.uid)
    const draw: Parameters<typeof applyFloorResult>[2] = {
        allyHp: Object.fromEntries(allyIds.map(uid => [uid, 4])),
        allyAlive: allyIds,
        enemyAlive: [enemy.uid],
        cleared: false,
    }
    applyFloorResult(state, 'lower', draw)
    check('第 1 场无阵亡：相持计数 +1，敌人仍在原位',
        state.stalemate.lower === 1 && enemy.floor === 'lower',
        `计数 ${state.stalemate.lower} · ${enemy.floor}`)

    applyFloorResult(state, 'lower', draw)
    check(`第 ${STALEMATE_LIMIT} 场无阵亡：敌人破阵上行`, enemy.floor === 'middle', enemy.floor)
    check('破阵后计数清零', state.stalemate.lower === 0, String(state.stalemate.lower))

    // 出现阵亡就不算相持
    const other = emptyField()
    addAlly(other, SUPPORT_ID, 1, 'lower')
    addAlly(other, SUPPORT_ID, 1, 'lower')
    const enemy2 = addEnemy(other, 1)
    const ids2 = unitsOn(other, 'lower', 'ally').map(u => u.uid)
    applyFloorResult(other, 'lower', {
        allyHp: Object.fromEntries(ids2.map(uid => [uid, 4])),
        allyAlive: ids2,
        enemyAlive: [enemy2.uid],
        cleared: false,
    })
    applyFloorResult(other, 'lower', {
        allyHp: Object.fromEntries(ids2.map(uid => [uid, 4])),
        allyAlive: ids2,
        enemyAlive: [],
        cleared: true,
    })
    check('本层清空后相持计数归零', other.stalemate.lower === 0, String(other.stalemate.lower))
}

finishChecks('塔防战场状态机')
