/**
 * SP庞统 · 送丧（觉醒技：其他角色死亡时，加 1 点体力上限并回复 1 点体力，
 * 然后获得技能【展骥】）。
 *
 * 挂 `deathAsk` order 10（位置在断肠 / 追忆之后、托孤之前），无需询问，
 * 满足条件即自动觉醒并标记 `awakened`，避免重复触发。
 *
 * 展骥（摸牌后追加）的实现在文件末尾，挂 `draw-event-hooks` 的 `drawExtra` 表。
 */
import { TurnPhase, type GameState, type GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { drawCards } from '../deck'
import { hasSkill, recoverHp } from './base'
import { registerDrawExtraHook } from './draw-event-hooks'
import { registerDeathAskHook } from './dying-hooks'

registerDeathAskHook(10, (state, dead) => {
    for (const ss of state.generals) {
        if (!ss.alive || ss === dead) continue
        if (!hasSkill(ss, 'pangtong_sp_songsang')) continue
        if (ss.awakened) continue
        ss.awakened = true
        ss.maxHp += 1
        recoverHp(state, ss, 1)
        if (!(ss.acquiredSkills ?? []).includes('pangtong_sp_zhanji')) {
            ss.acquiredSkills = [...(ss.acquiredSkills ?? []), 'pangtong_sp_zhanji']
        }
        addLog(state, `【${getGeneralName(ss)}】发动【送丧】觉醒！体力上限+1，回复1点体力，获得【展骥】`)
    }
})

// ────────────────────────────────────────────────────────────
// 展骥（SP庞统）：出牌阶段内，不因此技能摸牌时摸一张
//   原为 `damage.ts` `drawForGeneral` 尾部的一段内联，位置在「获得牌计数」之后、泽烈之前。
//   现在挂到 `draw-event-hooks` 的「摸牌后追加」表，`zhanjiDrawing` 仍作重入保护。
// ────────────────────────────────────────────────────────────
registerDrawExtraHook((state: GameState, general: GeneralInstance) => {
    if (state.turnPhase !== TurnPhase.ACTION || general.zhanjiDrawing) return
    if (!hasSkill(general, 'pangtong_sp_zhanji')) return
    general.zhanjiDrawing = true
    const bonus = drawCards(state, 1)
    general.hand.push(...bonus)
    general.gainedCardsThisTurn = (general.gainedCardsThisTurn ?? 0) + bonus.length
    general.zhanjiDrawing = false
    if (bonus.length > 0) {
        addLog(state, `【${getGeneralName(general)}】【展骥】摸了${bonus.length}张牌`)
    }
})
