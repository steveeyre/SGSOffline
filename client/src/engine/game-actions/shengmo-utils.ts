/**
 * 族王明山【剩墨】公共口径：
 * 「每轮限一次，你于出牌阶段内的任意空闲时点，或需要使用基本牌时，
 *   可以获得本回合弃牌堆中的一张牌（不能是以此法选择过的点数）。
 *   若此牌点数在弃牌堆中的所有牌中不为最大或最小，你视为使用一张未以此法使用过的基本牌。」
 *
 * 本文件只做状态层的选牌/记点/极值判定，不依赖用牌结算入口；
 * 主动阶段与各响应入口共用，避免两套口径。
 */
import { Card, CardCategory, CardSuit, GameState, GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName, cardNameOf } from '../card-utils'
import { getGeneralName } from '../generals'
import { clearCentralMark, currentRound, getCentralCards, gezhiBlocksCategory, hasSkill, indexOfGeneral, virtualCardRegistry } from './base'

export const SHENGMO_SKILL_ID = 'wangmingshan_zu_shengmo'

/** 本回合弃牌堆里尚未被剩墨选过点数的牌 */
export function shengmoCandidateCards(state: GameState, general: GeneralInstance): Card[] {
    const used = general.shengmoUsedPoints ?? []
    return getCentralCards(state).filter(c => !used.includes(c.value))
}

/** 选一张剩余牌；返回 null 表示它的点数在弃牌堆里是最大或最小，只获得牌、不视为使用基本牌 */
export function takeShengmoCardForResponse(
    state: GameState,
    general: GeneralInstance,
    cardId: string | undefined,
    basicName: string,
): { error: string } | { usable: false } | { usable: true; card: Card } {
    if (!hasSkill(general, SHENGMO_SKILL_ID)) return { error: '你没有【剩墨】' }
    // 剩墨视为使用基本牌：受革制封牌约束
    if (gezhiBlocksCategory(state, general, CardCategory.BASIC)) {
        return { error: '【革制】：本回合只能使用指定类别的牌' }
    }
    if (!cardId) return { error: '【剩墨】：请选择本回合弃牌堆中的一张牌' }
    const round = currentRound(state)
    if (general.shengmoRound === round) return { error: '本轮已发动过【剩墨】' }
    if ((general.shengmoUsedBasics ?? []).includes(basicName)) {
        return { error: `【剩墨】：以此法未使用过的基本牌中没有【${cardNameOf(basicName)}】` }
    }
    const central = getCentralCards(state)
    const di = state.discard.findIndex(c => c.id === cardId && c.centralTurn === state.turnSerial)
    if (di < 0) return { error: '【剩墨】：只能选择本回合弃牌堆中的牌' }
    const picked = state.discard[di]
    if ((general.shengmoUsedPoints ?? []).includes(picked.value)) {
        return { error: '【剩墨】：不能选择此前以此法选择过的点数' }
    }
    const values = central.map(c => c.value)
    const maxV = Math.max(...values)
    const minV = Math.min(...values)

    general.shengmoRound = round
    state.discard.splice(di, 1)
    clearCentralMark(picked)
    general.hand.push(picked)
    general.shengmoUsedPoints = [...(general.shengmoUsedPoints ?? []), picked.value]
    addLog(state, `【${getGeneralName(general)}】【剩墨】获得${cardFullName(picked)}`)
    if (picked.value <= minV || picked.value >= maxV) {
        addLog(state, `【${getGeneralName(general)}】【剩墨】此牌点数在弃牌堆中为最大或最小，不视为使用基本牌`)
        return { usable: false }
    }
    general.shengmoUsedBasics = [...(general.shengmoUsedBasics ?? []), basicName]
    return { usable: true, card: picked }
}

/** AI/界面判断：现在能否用剩墨印出指定基本牌 */
export function shengmoCanPrintBasic(state: GameState, general: GeneralInstance, basicName: string): boolean {
    if (!hasSkill(general, SHENGMO_SKILL_ID)) return false
    if (general.shengmoRound === currentRound(state)) return false
    if ((general.shengmoUsedBasics ?? []).includes(basicName)) return false
    const values = getCentralCards(state).map(c => c.value)
    if (values.length === 0) return false
    const maxV = Math.max(...values)
    const minV = Math.min(...values)
    return shengmoCandidateCards(state, general).some(c => c.value > minV && c.value < maxV)
}

/** 剩墨印出的无色无点数虚拟基本牌 */
export function makeShengmoVirtualBasic(
    state: GameState,
    owner: GeneralInstance,
    name: string,
): Card {
    const idx = indexOfGeneral(state, owner)
    const id = `wangmingshan_zu_shengmo_v_${state.turnSerial ?? 0}_${state.log?.length ?? 0}_${idx}_${name}`
    const vc: Card = {
        id, suit: CardSuit.NONE, value: 1, category: CardCategory.BASIC,
        name: name as Card['name'], nature: 'normal', virtual: true,
    } as Card
    virtualCardRegistry.set(id, vc)
    return vc
}

/** 为剩墨选择的一张不参与极值判定的牌，挑一张非极值、且尽量留在手里价值高的 */
export function pickShengmoResponseCard(state: GameState, general: GeneralInstance): string | undefined {
    const values = getCentralCards(state).map(c => c.value)
    if (values.length === 0) return undefined
    const maxV = Math.max(...values)
    const minV = Math.min(...values)
    return [...shengmoCandidateCards(state, general)]
        .filter(c => c.value > minV && c.value < maxV)
        .sort((a, b) => b.value - a.value)[0]?.id
}