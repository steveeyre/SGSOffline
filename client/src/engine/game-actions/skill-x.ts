/**
 * 技能 X 值的「固定为常数」登记与解析（长袖 · SP孙鲁班）。
 *
 * 大多数技能的 X 是按当前局面临时算出来的。长袖发动时，对场上存活的每名角色，
 * 把其已登记且当前可求值的 X 求出来并存进 `general.fixedSkillX`；之后该技能读取 X
 * 时统一经 `resolveSkillX`，命中快照就返回常数，未命中仍走原本的动态计算。
 *
 * 新技能接入：在模块初始化处 `registerSkillXVariable({ skillId, key, evaluate })`，
 * 并在实际计算 X 的位置用 `resolveSkillX(state, general, skillId, key, 动态值)`。
 * 未发动长袖时快照表为空，行为与未接入完全一致。
 */
import type { GameState, GeneralInstance } from 'sgsoffline-shared'
import { generalHasSkill } from '../skill-state'

export interface SkillXVariable {
    /** 技能 id（与 generals.ts 中的定义一致） */
    skillId: string
    /** 同一技能内多个 X 时的区分键；单个 X 固定用 'x' */
    key: string
    /** 按当前局面计算 X；无法在此时点求值（事件型 X）时返回 undefined，不参与固定 */
    evaluate: (state: GameState, general: GeneralInstance) => number | undefined
}

const VARIABLES: SkillXVariable[] = []

function keyOf(skillId: string, key: string): string {
    return `${skillId}:${key}`
}

export function registerSkillXVariable(variable: SkillXVariable): void {
    const idx = VARIABLES.findIndex(v => v.skillId === variable.skillId && v.key === variable.key)
    if (idx >= 0) VARIABLES[idx] = variable
    else VARIABLES.push(variable)
}

/** 读取技能 X：长袖已固定则返回常数，否则返回调用方按当前局面算出的值 */
export function resolveSkillX(
    _state: GameState | undefined,
    general: GeneralInstance | undefined,
    skillId: string,
    key: string,
    current: number,
): number {
    const frozen = general?.fixedSkillX?.[keyOf(skillId, key)]
    return typeof frozen === 'number' && Number.isFinite(frozen) ? frozen : current
}

/**
 * 长袖：按当前局面把所有存活角色已登记的 X 求值并固定。
 * 返回本次固定了多少个技能 X（用于日志与断言）。
 */
export function snapshotAllSkillX(state: GameState): number {
    let count = 0
    for (const general of state.generals) {
        if (!general.alive) continue
        for (const variable of VARIABLES) {
            if (!generalHasSkill(general, variable.skillId)) continue
            const value = variable.evaluate(state, general)
            if (value === undefined || !Number.isFinite(value)) continue
            if (!general.fixedSkillX) general.fixedSkillX = {}
            general.fixedSkillX[keyOf(variable.skillId, variable.key)] = value
            count += 1
        }
    }
    return count
}
