/**
 * 加强版牌堆（「加强版武器、宝物、毒」开关开启）专属牌：毒（♠5 / ♠10）。
 *
 * 规则原文：
 *   出牌阶段，对你使用，你获得一枚“毒”；当你正面失去【毒】时，你获得一枚“毒”。
 *   每个回合结束时，所有角色各弃置其所有“毒”并失去等量的体力。
 *
 * 分工：
 *   - 出牌阶段使用：`card-play.ts` 的 `handleBasicCard` 的 poison 分支（获得 1 枚标记）；
 *   - 正面失去：`syncCardState` 末尾的牌区差集检测（`syncPoisonCardLoss`）；
 *   - 回合结束结算：`turn-finish.ts` 的 `finishTurnMeta`（`resolvePoisonTurnEnd`）。
 *
 * “正面失去”口径：牌离开手牌区/装备区且不是「使用【毒】自身」（那条已由用牌效果给过标记）。
 * 本引擎手牌信息全区公开、没有背面朝上的牌区，唯一按原作用间篇口径归为“背面失去”的是
 * 牌直接进了别的角色手牌（获得 / 交给类移动：顺手牵羊、仁德等），不触发。
 */
import { BasicCardName, GameState, GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { loseHp } from './damage'
import { registerCardStateSyncHook } from './card-state-sync-hooks'

/** 获得 n 枚“毒”标记 */
export function addPoisonMark(
    state: GameState,
    general: GeneralInstance,
    count = 1,
    reason?: string,
): void {
    if (!general.alive || count <= 0) return
    general.poisonMarks = (general.poisonMarks ?? 0) + count
    addLog(state, `【${getGeneralName(general)}】${reason ? `【${reason}】` : ''}获得${count}枚“毒”（共${general.poisonMarks}枚）`)
}

/**
 * 每个回合结束时：所有角色各弃置其所有“毒”并失去等量的体力。
 * 由 finishTurnMeta 调用（跳过结束阶段的回合也会走到，因为「回合结束时」在结束阶段之后）。
 * 返回 true 表示失去体力触发了濒死等后续询问，调用方先别推进回合（队列清空后由
 * resumeStalledTurn 续接 advanceAfterTurn）。
 */
export function resolvePoisonTurnEnd(state: GameState): boolean {
    let any = false
    for (const g of state.generals) {
        if (!g.alive) continue
        const marks = g.poisonMarks ?? 0
        if (marks <= 0) continue
        any = true
        g.poisonMarks = 0
        addLog(state, `【${getGeneralName(g)}】弃置所有“毒”（${marks}枚）并失去${marks}点体力`)
        loseHp(state, g, marks)
    }
    if (!any) return false
    return state.pendingResponseQueue.length > 0 || !!state.negateWindow
}

/** 上一轮同步时，各角色手牌/装备区里的【毒】牌 id */
const poisonCardBaseline = new WeakMap<GameState, Map<number, Set<string>>>()

function poisonCardIdsOf(general: GeneralInstance): Set<string> {
    const ids = new Set<string>()
    for (const c of general.hand) if (c.name === BasicCardName.POISON) ids.add(c.id)
    for (const c of Object.values(general.equip)) {
        if (c && c.name === BasicCardName.POISON) ids.add(c.id)
    }
    return ids
}

/**
 * 牌区差集检测“正面失去【毒】”：与 syncCardLosses 一样由 syncCardState 在每个动作后调用。
 * 一次动作里离手的每一张【毒】各给 1 枚标记。
 * 两种不触发的离手：
 *   ① 自己使用【毒】本身 —— 用牌效果已给过标记，不再重复；
 *   ② 牌直接进了别的角色手牌（获得 / 交给）—— 按用间篇口径算“背面失去”。
 */
export function syncPoisonCardLoss(state: GameState): void {
    const cur = new Map<number, Set<string>>()
    state.generals.forEach((g, idx) => cur.set(idx, poisonCardIdsOf(g)))
    const prev = poisonCardBaseline.get(state)
    poisonCardBaseline.set(state, cur)
    if (!prev) return
    state.generals.forEach((g, idx) => {
        if (!g.alive) return
        const before = prev.get(idx)
        if (!before || before.size === 0) return
        let faceUpLost = 0
        for (const id of before) {
            if (cur.get(idx)?.has(id)) continue
            const usedSelf = state.discard.some((c) => c.id === id
                && c.usedTurnSerial === state.turnSerial && c.usedByIndex === idx)
            if (usedSelf) continue
            const gainedByOther = state.generals.some((other, j) => j !== idx
                && other.hand.some((c) => c.id === id))
            if (gainedByOther) continue
            faceUpLost += 1
        }
        if (faceUpLost > 0) addPoisonMark(state, g, faceUpLost, '毒·正面失去')
    })
}

registerCardStateSyncHook(syncPoisonCardLoss)