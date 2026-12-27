/**
 * 塔防 P2：9 张术法的基础版 + 进阶版实际生效（设计稿 §2.4）。
 *
 * 每张基础版至少一条断言；进阶版抽 4 张（移营+ / 筑垒+ / 增灶+ / 疑兵+）验证"更强"落在哪。
 * 位移类只改站位，合法性由下一个敌袭阶段的 S / C 兑现——这里顺带锁住这条：
 * 「疑兵」能让敌人整轮不上行；且术法池里**没有**任何一张能直接加 C（护城河 / 犄角已删除，
 * 否则空层被垫高 C 后敌人既不上行也不战斗，环内永远收不了）。
 */
import { check, finishChecks } from '../../harness'
import {
    battlePhase,
    cOf,
    createField,
    placeEnemy,
    resolveArrivals,
    type TdFieldState,
    type TdUnit,
} from '../../../src/modes/TowerDefense/td-battle'
import { castSpell, type TdSpellCast } from '../../../src/modes/TowerDefense/td-spells'
import { TD_EQUIPMENT_POOL, TD_SPELLS, makeEquipmentCard } from '../../../src/modes/TowerDefense/td-cards'
import { MAX_DEPLOY_VALUE } from '../../../src/modes/TowerDefense/td-tables'
import type { TdFloor, TdSpellCard, TdStar } from '../../../src/modes/TowerDefense/td-types'

let seq = 0
function unit(star: TdStar, enemy: boolean, floor: TdFloor, extra: Partial<TdUnit> = {}): TdUnit {
    return {
        uid: `u_${++seq}`,
        generalId: 'guanyu',
        name: `单位${seq}`,
        star,
        enemy,
        floor,
        hp: 3,
        maxHp: 3,
        contention: star,
        speed: star * 2,
        skillIds: [],
        tacticKeys: [],
        ...extra,
    }
}

function field(seed: number, fee = 10): TdFieldState {
    const state = createField(seed, 1)
    state.phase = 'deploy'
    state.fee = fee
    return state
}

function spellOf(family: string, tier: 'base' | 'plus'): TdSpellCard {
    const card = TD_SPELLS.find(s => s.family === family && s.tier === tier)
    if (!card) throw new Error(`术法不存在：${family}/${tier}`)
    return card
}

/** 打出一张术法；返回结果与当时费用 */
function cast(state: TdFieldState, family: string, tier: 'base' | 'plus', opts: Partial<TdSpellCast> = {}) {
    const card = spellOf(family, tier)
    state.hand = [card]
    if (state.phase !== 'deploy') state.phase = 'deploy'
    const feeBefore = state.fee
    const result = castSpell(state, { cardId: card.id, ...opts })
    return { result, card, feeBefore, feeAfter: state.fee }
}

console.log('[术法池]')
{
    const families = new Set(TD_SPELLS.map(s => s.family))
    check('基础 9 张 + 进阶 9 张', TD_SPELLS.length === 18 && families.size === 9,
        `${TD_SPELLS.length} 张 / ${families.size} 个家族`)
    check('术法池里没有直接加牵制值的卡（护城河 / 犄角已删）',
        TD_SPELLS.every(s => (s.effect as { type: string }).type !== 'contention'),
        TD_SPELLS.map(s => (s.effect as { type: string }).type).join(','))

    // 规则 5：无我方单位的层 C = 0，层内有敌人即 S ≥ C → 当轮上行
    const empty = field(200)
    check('空层 C = 0', cOf(empty, 'middle') === 0, String(cOf(empty, 'middle')))
    const runner = unit(1, true, 'middle')
    placeEnemy(empty, runner)
    check('空层有敌人：不战斗、直接上行', runner.floor !== 'middle', runner.floor)
}

console.log('[位移：移营 / 退驻 / 撤防]')
{
    const state = field(201)
    const ally = unit(1, false, 'lower')
    state.units.push(ally)
    const first = cast(state, 'yiying', 'base', { unitUid: ally.uid })
    check('移营：上移一层', first.result.ok && ally.floor === 'middle', ally.floor)
    check('移营：打出后进弃牌堆', state.discard.some(c => c.id === first.card.id), '')
    check('术法费用 1', first.feeAfter === first.feeBefore - 1, `${first.feeBefore}→${first.feeAfter}`)

    const top = unit(1, false, 'upper')
    state.units.push(top)
    state.fee = 10
    const rejected = cast(state, 'yiying', 'base', { unitUid: top.uid })
    check('已在最上层：拒绝且不扣费', !rejected.result.ok && state.fee === 10, rejected.result.error ?? '')

    state.fee = 10
    const up = cast(state, 'tuizhu', 'base', { unitUid: ally.uid })
    check('退驻：下移一层', up.result.ok && ally.floor === 'lower', ally.floor)

    const back = cast(state, 'chefang', 'base', { unitUid: top.uid })
    check('撤防：跨任意层数直达下层', back.result.ok && top.floor === 'lower', top.floor)

    const enemy = unit(1, true, 'upper')
    state.units.push(enemy)
    state.fee = 10
    const wrongSide = cast(state, 'chefang', 'base', { unitUid: enemy.uid })
    check('撤防：不能指定敌方', !wrongSide.result.ok && enemy.floor === 'upper', wrongSide.result.error ?? '')

    const allFloor = field(214)
    const topA = unit(1, false, 'upper')
    const topB = unit(1, false, 'upper')
    allFloor.units.push(topA, topB)
    allFloor.fee = 10
    const allMove = cast(allFloor, 'chefang', 'plus', { floor: 'upper' })
    check('撤防+：按整层选择，本层所有我方武将一起到下层',
        allMove.result.ok && topA.floor === 'lower' && topB.floor === 'lower', `${topA.floor}/${topB.floor}`)
}

console.log('[鸣金 / 筑垒 / 犒功 / 疑兵 / 缓兵 / 增灶]')
{
    const state = field(202)
    const ally = unit(1, false, 'middle', { cardId: 'gd_1' })
    state.units.push(ally)
    state.consumed.push({ id: 'gd_1', kind: 'general', name: '关羽', cost: 1, generalId: 'guanyu', star: 1, deploy: 1 })
    const recall = cast(state, 'mingjin', 'base', { unitUid: ally.uid })
    check('鸣金：回到手牌', recall.result.ok && state.hand.some(c => c.id === 'gd_1'), '')
    check('鸣金：消耗区里那张卡被取回', !state.consumed.some(c => c.id === 'gd_1'), '')
    check('鸣金：武将离开战场', ally.hp === 0, String(ally.hp))
    const eqCard = makeEquipmentCard(TD_EQUIPMENT_POOL[0])
    const equipped = unit(1, false, 'lower', { equips: [eqCard.id] })
    state.units.push(equipped)
    state.attached.push(eqCard)
    state.fee = 10
    const recallEq = cast(state, 'mingjin', 'base', { unitUid: equipped.uid })
    check('鸣金：武将身上的装备放回弃牌堆',
        recallEq.result.ok && !state.attached.some(c => c.id === eqCard.id)
        && state.discard.some(c => c.id === eqCard.id) && (equipped.equips ?? []).length === 0,
        `${state.attached.length}/${state.discard.length}`)
    const enemy = unit(1, true, 'middle')
    state.units.push(enemy)
    state.fee = 10
    const enemyRecall = cast(state, 'mingjin', 'base', { unitUid: enemy.uid })
    check('鸣金：只能指己方', !enemyRecall.result.ok, enemyRecall.result.error ?? '')

    state.fee = 10
    const fort = cast(state, 'zhulei', 'base', { floor: 'lower' })
    check('筑垒：部署值 +1', fort.result.ok && state.deployValue.lower === 4, String(state.deployValue.lower))
    state.deployValue.lower = MAX_DEPLOY_VALUE
    state.fee = 10
    const fortPlus = cast(state, 'zhulei', 'plus', { floor: 'lower' })
    check(`筑垒+：+2 但不超过上限 ${MAX_DEPLOY_VALUE}`,
        fortPlus.result.ok && state.deployValue.lower === MAX_DEPLOY_VALUE, String(state.deployValue.lower))

    // 犒功：本层击杀 → 部署值 +1
    const kill = createField(203, 1)
    kill.phase = 'deploy'
    kill.fee = 10
    const k1 = cast(kill, 'kaogong', 'base', { floor: 'lower' })
    const keeper = unit(1, false, 'lower')
    const dead = unit(1, true, 'lower')
    kill.units.push(keeper, dead)
    battlePhase(kill, (_f, _a, enemies) => ({
        allyHp: { [keeper.uid]: 3 },
        allyAlive: [keeper.uid],
        enemyAlive: enemies.map(u => u.uid).filter(id => id !== dead.uid),
        cleared: true,
    }))
    check('犒功：击杀一名敌人部署值 +1', k1.result.ok && kill.deployValue.lower === 4, String(kill.deployValue.lower))

    // 疑兵：本层敌人本轮不上行
    const blind = createField(205, 1)
    blind.phase = 'deploy'
    blind.fee = 10
    const b1 = cast(blind, 'yibing', 'base', { floor: 'lower' })
    const runner = unit(1, true, 'lower')
    placeEnemy(blind, runner)
    check('疑兵：无驻守也不会当轮上行', b1.result.ok && runner.floor === 'lower', runner.floor)
    const blindPlus = createField(206, 1)
    blindPlus.phase = 'deploy'
    blindPlus.fee = 10
    cast(blindPlus, 'yibing', 'plus', { floor: 'lower' })
    // 正常部署发生在本轮敌袭之后：下一批到场是 round+1，连续两轮覆盖到 round+2
    check('疑兵+：覆盖下一批到场的连续两轮', blindPlus.blockUntil.lower === blindPlus.round + 2,
        String(blindPlus.blockUntil.lower))

    // 缓兵：正常部署阶段推迟的是下一轮波次
    const slow = createField(207, 1)
    slow.phase = 'deploy'
    slow.fee = 10
    const s1 = cast(slow, 'huanbing', 'base')
    check('缓兵：记下下一轮波次推迟 1 轮', s1.result.ok && slow.waveDelay[2] === 1, String(slow.waveDelay[2]))
    slow.phase = 'raid'
    check('缓兵：当前轮已到场波次不受影响', resolveArrivals(slow) > 0, String(slow.units.length))
    slow.round = 2
    check('缓兵：下一轮波次不到场', resolveArrivals(slow) === 0, String(slow.units.length))
    slow.round = 3
    check('缓兵：再下一轮波次到场', resolveArrivals(slow) > 0, String(slow.units.length))

    // 开场部署时打缓兵：推迟的是第 1 轮（尚未到场）的波次
    const openSlow = createField(210, 1)
    openSlow.opening = true
    openSlow.opened = true
    openSlow.phase = 'deploy'
    openSlow.fee = 10
    const openCast = cast(openSlow, 'huanbing', 'base')
    check('缓兵（开场）：记下第 1 轮波次推迟', openCast.result.ok && openSlow.waveDelay[1] === 1,
        String(openSlow.waveDelay[1]))
    openSlow.phase = 'raid'
    check('缓兵（开场）：第 1 轮不到场', resolveArrivals(openSlow) === 0, String(openSlow.units.length))

    // 增灶
    const feeState = field(208)
    const z = cast(feeState, 'zengzao', 'base')
    check('增灶：净 +1 费（+2 再付 1）', z.result.ok && feeState.fee === 11, String(feeState.fee))
    const feePlus = field(209)
    const zp = cast(feePlus, 'zengzao', 'plus')
    check('增灶+：净 +2 费', zp.result.ok && feePlus.fee === 12, String(feePlus.fee))

    // 移营+：至多两名
    const two = field(212)
    const a = unit(1, false, 'lower')
    const b = unit(1, false, 'lower')
    two.units.push(a, b)
    const mp = cast(two, 'yiying', 'plus', { unitUids: [a.uid, b.uid] })
    check('移营+：两名武将同时上移',
        mp.result.ok && a.floor === 'middle' && b.floor === 'middle', `${a.floor}/${b.floor}`)
}

console.log('[阶段限制]')
{
    const state = field(213)
    state.phase = 'battle'
    const card = spellOf('zengzao', 'base')
    state.hand = [card]
    state.fee = 10
    const res = castSpell(state, { cardId: card.id })
    check('术法只在部署阶段可用', !res.ok && state.fee === 10, res.error ?? '')
}

finishChecks('塔防术法')
