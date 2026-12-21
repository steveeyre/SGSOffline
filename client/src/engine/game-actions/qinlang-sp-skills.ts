/**
 * SP 秦朗 · 矜谨（造成或受到伤害后：把手牌上限调整至当前体力，令对方弃至多 X 张、自己摸剩余张数）。
 *
 * 原为 `damage.ts` 的模块级 helper，在该文件的「存活且未濒死」段里被调用两次：
 * 一次以受伤者为技能拥有者、来源为对方；一次在 `afterDamageAlive`（赏誉 / 才瑕）之后反过来问来源。
 * 两处都夹在既有锚点两侧，所以各挂一个新锚点，调用点仍在原位置：
 *   - `afterDamageAliveJinjin`：勤励之后、赏誉 / 才瑕之前，order 10；
 *   - `afterDamageAliveJinjinSource`：`afterDamageAlive` 之后、擅专 / 分敌之前，order 10。
 *
 * 每回合最多两次的限制、队列去重都照原样保留；`askSkill` 仍是 damage 导出的通用询问原语。
 */
import type { GameState, GeneralInstance } from 'sgsoffline-shared'
import { getGeneralName } from '../generals'
import { getHandLimit } from '../game-state'
import { pendingCtx } from '../pending-context'
import { askSkill } from './damage'
import { registerDamageAftershock } from './damage-aftershock'
import { hasSkill, indexOfGeneral } from './base'

function maybeQinlangSpJinjin(state: GameState, owner: GeneralInstance, other: GeneralInstance): void {
    if (!owner.alive || !hasSkill(owner, 'qinlang_sp_jinjin')) return
    if (owner.jinjinUsesTurn !== state.turnSerial) {
        owner.jinjinUsesTurn = state.turnSerial
        owner.jinjinUses = 0
    }
    if ((owner.jinjinUses ?? 0) >= 2) return
    const ownerIdx = indexOfGeneral(state, owner)
    if (state.pendingResponseQueue.some(p => p.targetGeneralIndex === ownerIdx
        && pendingCtx(p).skillId === 'qinlang_sp_jinjin')) return
    const limit = getHandLimit(owner, state.generals)
    const x = Math.max(1, Math.abs(limit - owner.hp))
    const sourceIdx = other?.alive ? indexOfGeneral(state, other) : -1
    const sourceName = other?.alive ? getGeneralName(other) : '伤害来源'
    askSkill(state, owner, 'qinlang_sp_jinjin', '矜谨',
        `将手牌上限调整至${owner.hp}（当前${limit}），令【${sourceName}】弃置至多${x}张牌，然后你摸剩余张数`,
        { qinlang_sp_jinjin_sourceIndex: sourceIdx, qinlang_sp_jinjin_handLimitGap: x })
}

registerDamageAftershock('afterDamageAliveJinjin', 10, ({ state, attacker, target }) => {
    if (!attacker || attacker === target) return
    maybeQinlangSpJinjin(state, target, attacker)
})

registerDamageAftershock('afterDamageAliveJinjinSource', 10, ({ state, attacker, target }) => {
    if (!attacker || attacker === target || !attacker.alive) return
    maybeQinlangSpJinjin(state, attacker, target)
})


