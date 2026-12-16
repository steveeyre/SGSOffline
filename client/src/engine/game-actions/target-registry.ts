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

/**
 * 阮籍【咏怀】：记下「本回合以某角色为目标的牌」（按牌 id 去重）。
 *
 * 与上面的 noteCardTargets 不同，这里要保留「是哪一张牌、牌名是什么」，
 * 所以逐角色记在 GeneralInstance 上（yonghuaiTurn / yonghuaiCards）。
 * 每次用牌指定目标后（含群体锦囊展开后的名义目标）调用。
 */
export function noteTargetedCardRecord(
    state: GameState,
    targets: Array<GeneralInstance | undefined>,
    card: { id: string; name: string },
): void {
    const turn = state.turnSerial ?? 0
    for (const g of targets) {
        if (!g?.alive) continue
        if (g.yonghuaiTurn !== turn) {
            g.yonghuaiTurn = turn
            g.yonghuaiCards = []
        }
        const list = g.yonghuaiCards ?? (g.yonghuaiCards = [])
        if (list.some((x) => x.cardId === card.id)) continue
        list.push({ cardId: card.id, cardName: String(card.name) })
    }
}

/** 咏怀（阮籍）：本回合以该角色为目标的牌（去重后的牌名列表） */
export function targetedCardNamesThisTurn(state: GameState, general: GeneralInstance): string[] {
    if (general.yonghuaiTurn !== state.turnSerial) return []
    return (general.yonghuaiCards ?? []).map((x) => x.cardName)
}
