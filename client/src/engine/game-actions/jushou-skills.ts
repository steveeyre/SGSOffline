/**
 * 沮授 · 矢北（锁定技：受到伤害后，本回合第一次回复 1 点体力，否则失去 1 点体力）。
 *
 * 原为 `damage.ts` 的模块级 helper，在 `dealDamage` 里于「受伤后被动技能触发」之前被调用，
 * 且必须在 `damageTakenThisTurn` 累加之前判定。它还有一个与核心耦合的点：
 * 若「失去 1 点体力」把沮授打进濒死，`loseHp` 会自行入队濒死询问，`dealDamage` 末尾不能再入队一次。
 * 所以这个锚点的上下文带一个 `dyingQueued` 出参：钩子入队后置 true，核心据此跳过末尾的濒死入队。
 */
import type { GameState, GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill, recoverHp } from './base'
import { loseHp } from './damage'
import { registerDamageAftershock } from './damage-aftershock'

function triggerShibei(state: GameState, target: GeneralInstance): void {
    const firstDamage = !target.damageTakenThisTurn
    if (firstDamage) {
        if (target.hp < target.maxHp) {
            recoverHp(state, target, 1)
            addLog(state, `【${getGeneralName(target)}】发动【矢北】，回复1点体力至 ${target.hp}/${target.maxHp}`)
        } else {
            addLog(state, `【${getGeneralName(target)}】【矢北】已满体力，未回复`)
        }
    } else {
        addLog(state, `【${getGeneralName(target)}】发动【矢北】，本回合非首次受伤，失去1点体力`)
        loseHp(state, target, 1)
    }
}

registerDamageAftershock('beforeDamageTakenAccrual', 10, (ctx) => {
    const { state, target, amount } = ctx
    // 0 点伤害、已阵亡不触发；受到致命伤害进入濒死前也要先把第一次伤害的回复结算掉，
    // 否则界沮授被一击打到 0 血时会跳过矢北直接进濒死。
    if (!(amount > 0 && target.alive)) return
    if (!hasSkill(target, 'jushou_shibei') && !hasSkill(target, 'jushou_jie_shibei')) return
    triggerShibei(state, target)
    if (target.hp <= 0) ctx.dyingQueued = true
})
