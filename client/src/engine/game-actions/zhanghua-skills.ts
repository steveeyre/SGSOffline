/**
 * 张华 · 穿屋（造成或受到伤害后，失去武将牌上前 X 个技能直到回合结束，并摸等量牌，X=攻击范围）。
 *
 * 原内联在 `damage.ts` 里，前面隔着 辟田 与 酒诗（界曹植）；由于 酒诗 仍是 damage 的模块级
 * helper，这里单独挂 `afterDamageChuanwu` 锚点，调用点仍在原位置（酒诗之后），顺序不变。
 */
import { addLog } from '../game-state'
import { getGeneralById, getGeneralName } from '../generals'
import { drawForGeneral } from './damage'
import { registerDamageAftershock } from './damage-aftershock'
import { hasSkill } from './base'
import { tongshangPartnerOf } from './tongshang-core'

registerDamageAftershock('afterDamageChuanwu', 10, ({ state, attacker, target, amount }) => {
    if (amount <= 0) return
    for (const cw of [attacker, target]) {
        if (!cw || !cw.alive || !hasSkill(cw, 'zhanghua_chuanwu')) continue
        // 同裳（向宠）：共享伙伴的武器，攻击范围取双方武器的较大者（与 getAttackRange 同口径）
        const cwPartner = tongshangPartnerOf(state, cw)
        const cwRange = Math.max(1, cw.equip.weapon?.attackRange ?? 0, cwPartner?.equip.weapon?.attackRange ?? 0)
        const cwNative = getGeneralById(cw.generalId)?.skills ?? []
        const cwLost = [...(cw.chuanwuLost ?? [])]
        let cwGained = 0
        for (const s of cwNative) {
            if (cwGained >= cwRange) break
            if (cwLost.includes(s.id) || cw.lostSkills?.includes(s.id)) continue
            cw.lostSkills = [...(cw.lostSkills ?? []), s.id]
            cwLost.push(s.id)
            cwGained++
        }
        if (cwGained > 0) {
            cw.chuanwuLost = cwLost
            cw.chuanwuTurn = state.turnSerial
            const cwDrawn = drawForGeneral(state, cw, cwGained)
            cw.hand.push(...cwDrawn)
            addLog(state, `【${getGeneralName(cw)}】【穿屋】失去${cwGained}个技能直到回合结束，摸${cwDrawn.length}张牌`)
        }
    }
})
