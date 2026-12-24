/**
 * 「目标侧」动作特征：补充 state 级 prior 看不到的「这一步打的是谁」。
 *
 * 现有 ACTION_FEATURES 只有消耗/收益量，不知道目标是不是主帅、是不是残血、
 * 有没有甲、是不是同阵营。这里全部只读公开信息（体力/手牌数/装备/身份），
 * 只在训练采样时计算，不接入任何决策权重。
 */
import type { GameState } from 'sgsoffline-shared'
import { isLordRole } from './lord-role'

export const TARGET_FEATURES = [
    'target_hp_ratio',
    'target_low_hp',
    'target_commander',
    'target_armor',
    'target_hand',
    'target_lowest_hp',
    'target_killed',
    'target_damage',
    'target_friendly',
] as const

export interface TargetSnapshot {
    hp: number[]
    maxHp: number[]
    alive: boolean[]
    hand: number[]
    armor: boolean[]
    commander: boolean[]
    faction: string[]
}

const clampUnit = (value: number): number => Math.max(-1, Math.min(1, value))

export function targetSnapshot(state: GameState): TargetSnapshot {
    return {
        hp: state.generals.map((g) => g.hp),
        maxHp: state.generals.map((g) => Math.max(1, g.maxHp)),
        alive: state.generals.map((g) => !!g.alive),
        hand: state.generals.map((g) => g.hand.length),
        armor: state.generals.map((g) => !!g.equip?.armor),
        commander: state.generals.map((g) => isLordRole(g.seatRole)),
        faction: state.generals.map((g) => String(g.faction)),
    }
}

export function targetFeaturesOf(
    before: TargetSnapshot,
    after: TargetSnapshot,
    actorIndex: number,
    targetIndices: readonly number[] = [],
): number[] {
    const targets = targetIndices.filter((i) => i >= 0 && i < before.hp.length)
    if (targets.length === 0) return new Array<number>(TARGET_FEATURES.length).fill(0)
    const actorFaction = before.faction[actorIndex]
    let minEnemyHp = Number.POSITIVE_INFINITY
    for (let i = 0; i < before.hp.length; i++) {
        if (!before.alive[i] || before.faction[i] === actorFaction) continue
        minEnemyHp = Math.min(minEnemyHp, before.hp[i])
    }
    let hpRatio = 0
    let lowHp = 0
    let commander = 0
    let armor = 0
    let hand = 0
    let lowest = 0
    let killed = 0
    let damage = 0
    let friendly = 0
    for (const i of targets) {
        hpRatio += clampUnit(before.hp[i] / before.maxHp[i])
        if (before.hp[i] <= 1) lowHp = 1
        if (before.commander[i]) commander = 1
        if (before.armor[i]) armor = 1
        hand += clampUnit(before.hand[i] / 4)
        if (before.alive[i] && before.hp[i] <= minEnemyHp) lowest = 1
        if (before.alive[i] && !after.alive[i]) killed = 1
        const dealt = Math.max(0, before.hp[i] - after.hp[i])
        if (dealt > 0) damage = Math.max(damage, clampUnit(dealt / 3))
        if (before.faction[i] === actorFaction) friendly = 1
    }
    const n = targets.length
    return [
        clampUnit(hpRatio / n),
        lowHp,
        commander,
        armor,
        clampUnit(hand / n),
        lowest,
        killed,
        damage,
        friendly,
    ]
}