/**
 * 界步练师 · 追忆（阵亡时，可对结束阶段指定的角色再次发动：令其摸三张牌并回复 1 点体力）。
 *
 * 原在 `dying.ts` handleDeath 里、阵亡询问之前内联，挂 `deathSelfAsk` order 20。
 * `askSkill` 由 dying.ts 通过 ctx 注入，本包不回读 dying.ts。
 */
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import type { Card, GeneralInstance } from 'sgsoffline-shared'

/** 安恤可获得的牌：自己只能取装备区；他人取手牌+装备，不含判定区 */
export function bulianshiAnxuCandidates(owner: GeneralInstance, victim: GeneralInstance): Card[] {
    const equips = Object.values(victim.equip).filter((c): c is NonNullable<typeof c> => !!c)
    if (victim === owner) return equips
    return [...victim.hand, ...equips]
}
import { registerDeathSelfAskHook } from './dying-hooks'

registerDeathSelfAskHook(20, ({ state, dead, askSkill }) => {
    if (!hasSkill(dead, 'bulianshi_zhuiyi')) return
    if (dead.zhuiyiTargetSeat === undefined) return
    const zyAgain = state.generals[dead.zhuiyiTargetSeat]
    if (!zyAgain?.alive) return
    askSkill(state, dead, 'bulianshi_zhuiyi_die', '追忆',
        `对其再次发动【追忆】：令【${getGeneralName(zyAgain)}】摸三张牌并回复1点体力`)
    addLog(state, `【${getGeneralName(dead)}】死亡，可对【${getGeneralName(zyAgain)}】再次发动【追忆】`)
})
