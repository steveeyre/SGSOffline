import type { GameState } from 'sgsoffline-shared'

/**
 * 翦灭（界张春华）：双方同时选色，先选一方的颜色暂存在这里，
 * 等双方都选完才公开——不允许从日志或待响应上下文里读出对方颜色。
 *
 * 单独成文件是因为它用 WeakMap 挂在对局对象上：既不是 `GameState` 字段（不该进存档结构），
 * 也不是待响应上下文（不该被 AI 读到），留在 index 里会让序列化/续局逻辑误以为它有地方放。
 */
const jianmiePendingColors = new WeakMap<GameState, Map<number, string>>()

export function setJianmieColor(state: GameState, generalIndex: number, color: string): void {
    let bag = jianmiePendingColors.get(state)
    if (!bag) {
        bag = new Map()
        jianmiePendingColors.set(state, bag)
    }
    bag.set(generalIndex, color)
}

export function takeJianmieColor(state: GameState, generalIndex: number): string | undefined {
    const bag = jianmiePendingColors.get(state)
    const color = bag?.get(generalIndex)
    bag?.delete(generalIndex)
    return color
}

/** 翦灭暂存色：断点续局时随局面落盘，否则恢复后先选方的颜色会丢 */
export function exportJianmieColors(state: GameState): Array<[number, string]> {
    const bag = jianmiePendingColors.get(state)
    return bag ? [...bag] : []
}

export function importJianmieColors(state: GameState, entries: Array<[number, string]> | null | undefined): void {
    if (!entries || entries.length === 0) return
    jianmiePendingColors.set(state, new Map(entries))
}
