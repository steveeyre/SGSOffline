/**
 * 从自对弈轨迹蒸馏出来的极小价值先验。
 *
 * 只读公开信息（存活、血量、手牌/装备/判定区张数、当前行动方），
 * 输出「某阵营最终获胜」的线性逻辑回归概率。它不做完整搜索，
 * 只用于候选排序时的局面价值差，权重由 _value-train.ts 离线拟合。
 */
import { Faction, GameState, SeatRole } from 'sgs3v3-shared'

export const VALUE_FEATURES = [
    'bias',
    'alive_diff',
    'hp_diff',
    'commander_hp_diff',
    'hand_diff',
    'equip_diff',
    'delayed_diff',
    'tempo',
] as const

/** 与 VALUE_FEATURES 对应；由 _value-train.ts 在 300 局自对弈（31490 样本）上拟合 */
export const VALUE_WEIGHTS: readonly number[] = [0.1226, 0.2901, 0.2758, 0.0041, 0.1374, 0.0073, 0.0084, -0.0864]

function clampUnit(value: number): number {
    return Math.max(-1, Math.min(1, value))
}

/** 以 faction 视角提取局面特征；顺序与 VALUE_WEIGHTS 一致 */
export function valueFeatures(state: GameState, faction: Faction): number[] {
    let myAlive = 0
    let foeAlive = 0
    let myHp = 0
    let foeHp = 0
    let myHand = 0
    let foeHand = 0
    let myEquip = 0
    let foeEquip = 0
    let myDelayed = 0
    let foeDelayed = 0
    let myCommanderHp = 0
    let foeCommanderHp = 0
    for (const g of state.generals) {
        if (!g.alive) continue
        const mine = g.faction === faction
        if (mine) myAlive++
        else foeAlive++
        if (g.seatRole === SeatRole.COMMANDER) {
            if (mine) myCommanderHp += g.hp
            else foeCommanderHp += g.hp
        }
        const equips = Object.values(g.equip).filter(Boolean).length
        const delayed = g.judgeZone.length
        if (mine) {
            myHp += g.hp
            myHand += g.hand.length
            myEquip += equips
            myDelayed += delayed
        } else {
            foeHp += g.hp
            foeHand += g.hand.length
            foeEquip += equips
            foeDelayed += delayed
        }
    }
    return [
        1,
        clampUnit((myAlive - foeAlive) / 3),
        clampUnit((myHp - foeHp) / 12),
        clampUnit((myCommanderHp - foeCommanderHp) / 4),
        clampUnit((myHand - foeHand) / 10),
        clampUnit((myEquip - foeEquip) / 8),
        clampUnit((foeDelayed - myDelayed) / 4),
        state.activePlayerFaction === faction ? 0.5 : -0.5,
    ]
}

export function logistic(z: number): number {
    return 1 / (1 + Math.exp(-z))
}

/** faction 最终获胜的概率估计（0..1） */
export function valueOf(
    state: GameState,
    faction: Faction,
    weights: readonly number[] = VALUE_WEIGHTS,
): number {
    const features = valueFeatures(state, faction)
    let z = 0
    for (let i = 0; i < features.length && i < weights.length; i++) {
        z += features[i] * weights[i]
    }
    return logistic(z)
}
