/**
 * 文鸯 · 仇决（杀死其他角色后，加 1 点体力上限、摸两张牌，本回合【却敌】次数上限 +1）。
 *
 * 原在 `dying.ts` handleDeath 的「戚乱/死亡计数」之后内联，挂 `deathKillerReward` order 10。
 * 原条件用的是 `attacker`，与 `killer` 等价（attacker 即被击杀者的来源且 attacker !== target）。
 */
import { drawCards } from '../deck'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerDeathKillerRewardHook } from './dying-hooks'

registerDeathKillerRewardHook(10, (state, _dead, killer) => {
    if (!killer || !killer.alive) return
    if (!hasSkill(killer, 'wenyang_qiujue')) return
    killer.maxHp += 1
    if (killer.quediTurn !== state.turnSerial) {
        killer.quediTurn = state.turnSerial
        killer.quediCount = 0
        killer.quediExtra = 0
    }
    killer.quediExtra = (killer.quediExtra ?? 0) + 1
    const qjDrawn = drawCards(state, 2)
    killer.hand.push(...qjDrawn)
    addLog(state, `【${getGeneralName(killer)}】发动【仇决】，加1点体力上限（${killer.maxHp}）并摸${qjDrawn.length}张牌，本回合【却敌】次数上限+1`)
})
