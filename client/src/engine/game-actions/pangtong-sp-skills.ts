/**
 * SP庞统 · 送丧（限定技：其他角色死亡时，可回复 1 点体力并获得【展骥】）。
 *
 * 原在 `dying.ts` 的 `handleDeath` 里内联，用 `push` 与其他死亡结算询问同口径。
 * 挂 `deathAsk` order 10（位置在断肠 / 追忆之后、托孤之前）。
 *
 * 展骥（摸牌后追加）的实现在文件末尾，挂 `draw-event-hooks` 的 `drawExtra` 表。
 */
import { TurnPhase, type GameState, type GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { drawCards } from '../deck'
import { hasSkill } from './base'
import { registerDrawExtraHook } from './draw-event-hooks'
import { registerDeathAskHook } from './dying-hooks'

registerDeathAskHook(10, (state, dead) => {
    for (const ss of state.generals) {
        if (!ss.alive || ss === dead) continue
        if (!hasSkill(ss, 'pangtong_sp_songsang')) continue
        if (ss.usedLimitedSkills.includes('pangtong_sp_songsang')) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(ss),
            context: {
                skillId: 'pangtong_sp_songsang', skillName: '送丧',
                description: ss.hp < ss.maxHp
                    ? '回复1点体力并获得【展骥】'
                    : '加1点体力上限并获得【展骥】',
            },
        })
        addLog(state, `【${getGeneralName(ss)}】可发动【送丧】`)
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
