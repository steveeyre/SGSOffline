/**
 * 羊徽瑜 · 弘仪（劝封①结算前失去自身技能，并清理已打出的标记）。
 *
 * 原在 `dying.ts` 的 `resolveYanghuiyuQuanfengDeath` 开头内联：拥有【弘仪】时先失去该技能、
 * 再跑一次标记清理，然后才获得阵亡者的技能。现挂 `quanfengLoss` order 10。
 */
import { hasSkill } from './base'
import { registerQuanfengLossHook } from './dying-hooks'
import { runLostSkillCleanups } from './dying-hooks'

registerQuanfengLossHook(10, (state, owner) => {
    if (!hasSkill(owner, 'yanghuiyu_hongyi')) return
    owner.lostSkills = [...new Set([...(owner.lostSkills ?? []), 'yanghuiyu_hongyi'])]
    // 失去弘仪后，已打出的标记随之失效
    runLostSkillCleanups(state, owner)
})
