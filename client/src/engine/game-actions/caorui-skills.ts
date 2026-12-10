/**
 * 界曹叡 · 恢拓（受到伤害后，令一名角色判定：红色其回复 1 点体力，黑色其摸 X 张牌）
 * 与 明鉴·恢拓（被明鉴的角色于其下个回合首次造成伤害后，界曹叡可发动一次【恢拓】）。
 *
 * 原内联在 `damage.ts` 的 `if (amount > 0 && target.alive)` 段内，分别挂
 * `afterDamageBoth` order 40 / 50。
 * 明鉴分支里 `attacker.mingjianHuituoOwner = undefined` 是先清标记再判断受让者是否存活，
 * 顺序不能反：受让者已阵亡时这次标记同样作废。
 */
import { ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'

registerDamageAftershock('afterDamageBoth', 40, ({ state, target, amount }) => {
    if (amount <= 0 || !target.alive) return
    if (!hasSkill(target, 'caorui_huituo')) return
    if (state.deck.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(target),
        context: {
            skillId: 'caorui_huituo',
            skillName: '恢拓',
            description: '令一名角色判定：红色其回复1点体力；黑色其摸X张牌',
            caorui_huituo_amount: amount,
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【恢拓】`)
})

registerDamageAftershock('afterDamageBoth', 50, ({ state, attacker, target, amount }) => {
    if (amount <= 0 || !target.alive) return
    if (!attacker || attacker === target) return
    if (attacker.mingjianHuituoOwner === undefined) return
    if (state.activeGeneralIndex !== state.generals.indexOf(attacker)) return
    const mjOwner = state.generals[attacker.mingjianHuituoOwner]
    attacker.mingjianHuituoOwner = undefined
    if (!mjOwner?.alive || !hasSkill(mjOwner, 'caorui_huituo')) return
    if (state.deck.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(mjOwner),
        context: {
            skillId: 'caorui_huituo',
            skillName: '恢拓',
            description: `【${getGeneralName(attacker)}】首次造成伤害，令一名角色判定：红色其回复1点体力；黑色其摸X张牌`,
            caorui_huituo_amount: amount,
        },
    })
    addLog(state, `【${getGeneralName(mjOwner)}】【明鉴】令【${getGeneralName(attacker)}】首次造成伤害，可发动【恢拓】`)
})
