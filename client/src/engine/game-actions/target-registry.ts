/**
 * 本回合「成为过牌的目标」的角色登记（彗企 / 偕举判定用）。
 *
 * 不依赖任何引擎模块：用牌流程与回合收尾都会调用，放在独立小文件里避免循环 import。
 */
import type { GameState, GeneralInstance } from 'sgsoffline-shared'

/** 每次使用牌（含虚拟牌）指定目标后调用 */
export function noteCardTargets(state: GameState, targets: Array<GeneralInstance | undefined>): void {
    const turn = state.turnSerial ?? 0
    const list = state.targetedTurn === turn ? [...(state.targetedIndices ?? [])] : []
    for (const g of targets) {
        if (!g?.alive) continue
        const idx = state.generals.indexOf(g)
        if (idx >= 0 && !list.includes(idx)) list.push(idx)
    }
    state.targetedTurn = turn
    state.targetedIndices = list
}

/** 本回合成为过牌的目标的角色下标 */
export function targetedThisTurn(state: GameState): number[] {
    return state.targetedTurn === state.turnSerial ? [...(state.targetedIndices ?? [])] : []
}
