/**
 * 点盏延后结算缓冲区。
 *
 * 同一张牌的结算结束后，族荀采的【蹈节】可能先把这张牌收回【族荀采】手里，
 * 再结算【点盏】的重铸（被收回的同花色牌应能被重铸）。因此蹈节进入询问时先把点盏暂存，
 * 待蹈节发牌完成后调用 `flushDeferredDianzhan` 补算。
 */
import type { Card, GameState, GeneralInstance } from 'sgsoffline-shared'

interface DeferredDianzhanEntry {
    card: Card
    targetIndices: number[]
}

const pending = new WeakMap<GameState, Map<GeneralInstance, DeferredDianzhanEntry>>()
let handler: ((state: GameState, general: GeneralInstance, card: Card, targetIndices: number[]) => void) | undefined

export function setDeferredDianzhanHandler(
    fn: (state: GameState, general: GeneralInstance, card: Card, targetIndices: number[]) => void,
): void {
    handler = fn
}

export function stashDeferredDianzhan(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targetIndices: number[],
): void {
    let map = pending.get(state)
    if (!map) {
        map = new Map()
        pending.set(state, map)
    }
    map.set(general, { card, targetIndices: [...targetIndices] })
}

export function flushDeferredDianzhan(state: GameState, general: GeneralInstance): void {
    const map = pending.get(state)
    const entry = map?.get(general)
    if (!map || !entry) return
    map.delete(general)
    handler?.(state, general, entry.card, entry.targetIndices)
}

/**
 * 三恇延后结算缓冲区。
 *
 * 同一张牌的结算结束后，族荀谌的【蹈节】若先收回此牌，三恇应在此之后结算：
 * 此时「你使用的牌」已回到手里，不再留在弃牌堆，目标只交牌、拿不到这张牌。
 */
interface DeferredSankuangEntry {
    card: Card
}

const pendingSankuang = new WeakMap<GameState, Map<GeneralInstance, DeferredSankuangEntry>>()
let sankuangHandler: ((state: GameState, general: GeneralInstance, card: Card) => void) | undefined

export function setDeferredSankuangHandler(
    fn: (state: GameState, general: GeneralInstance, card: Card) => void,
): void {
    sankuangHandler = fn
}

export function stashDeferredSankuang(
    state: GameState,
    general: GeneralInstance,
    card: Card,
): void {
    let map = pendingSankuang.get(state)
    if (!map) {
        map = new Map()
        pendingSankuang.set(state, map)
    }
    map.set(general, { card })
}

export function flushDeferredSankuang(state: GameState, general: GeneralInstance): void {
    const map = pendingSankuang.get(state)
    const entry = map?.get(general)
    if (!map || !entry) return
    map.delete(general)
    sankuangHandler?.(state, general, entry.card)
}