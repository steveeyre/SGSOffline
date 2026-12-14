/**
 * 引擎里几个「不属于任何技能包」的尾部效果：回合末清标记、失技恢复、义烈选牌、离叛额外出牌阶段。
 * 原先写在 game-actions/index.ts 末尾，随 import 顺序被牵扯；独立成模块后 index 只做重导出。
 */
import type { Card, GeneralInstance, GameState } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName, getSkillDefById } from '../generals'
import { indexOfGeneral, kingdomOf } from './base'
import { sameCardColor } from './respond'
import { lipanBackfireNext } from './skill-response'

/** 穿屋（张华）：回合结束时恢复本回合失去的技能 */
export function restoreChuanwu(state: GameState): void {
    for (const g of state.generals) {
        if (!g.chuanwuLost?.length) continue
        if (g.chuanwuTurn !== state.turnSerial) continue
        const lost = new Set(g.chuanwuLost)
        g.lostSkills = (g.lostSkills ?? []).filter(id => !lost.has(id))
        g.chuanwuLost = []
    }
}

/**
 * 善刀取牌：只从手牌/装备区取。装备按“失去”结算（触发枭姬等，但不走奇才的弃置取消），
 * 手牌在双方信息不对称时由引擎随机抽一张。
 */
export function expireBolan(state: GameState): void {
    for (const general of state.generals) {
        const granted = general.bolanGranted
        if (!granted) continue
        general.acquiredSkills = (general.acquiredSkills ?? []).filter(id => id !== granted)
        general.bolanGranted = undefined
        addLog(state, `【${getGeneralName(general)}】【博览】结束，失去技能【${getSkillDefById(granted)?.name ?? granted}】`)
    }
}

/** 从手牌里找出义烈可用的两张同色牌（AI / 界面提示用） */
export function yiliePair(general: GeneralInstance): Card[] | undefined {
    for (let i = 0; i < general.hand.length; i++) {
        for (let j = i + 1; j < general.hand.length; j++) {
            if (sameCardColor(general.hand[i], general.hand[j])) {
                return [general.hand[i], general.hand[j]]
            }
        }
    }
    return undefined
}

/** 额外出牌阶段结束：所有同势力其他角色依次可将一张牌当【决斗】对许攸使用 */
export function startLipanBackfirePhase(state: GameState, xuyou: GeneralInstance): void {
    const xIdx = indexOfGeneral(state, xuyou)
    const kingdom = kingdomOf(xuyou)
    const seats: number[] = []
    const n = state.generals.length
    for (let step = 1; step < n; step++) {
        const i = (xIdx + step) % n
        const g = state.generals[i]
        if (g?.alive && i !== xIdx && kingdomOf(g) === kingdom) seats.push(i)
    }
    addLog(state, `【${getGeneralName(xuyou)}】【离叛】额外出牌阶段结束，同势力角色可将其一张牌当【决斗】对其使用`)
    lipanBackfireNext(state, xIdx, seats, 0)
}

/** 同协：赵俨的下回合开始时，清除上一轮发放的“协”标记 */
export function expireTongxieMarks(state: GameState, general: GeneralInstance): void {
    const ownerIdx = indexOfGeneral(state, general)
    for (const g of state.generals) {
        if (g.tongxieBy !== ownerIdx) continue
        g.tongxieBy = undefined
        g.tongxieLostHpTurn = undefined
    }
}
