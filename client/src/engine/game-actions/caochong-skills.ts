/**
 * 界曹冲 · 称象（受到 1 点伤害后，亮出牌堆顶的牌并获得点数之和不大于 13 的任意张）。
 *
 * 原内联在 `damage.ts` 的 `if (amount > 0 && target.alive)` 段内、紧跟权计之后，
 * 挂 `afterDamageBoth` order 30；牌堆非空与次数上限 `min(amount, 3)` 照原样保留。
 */
import { CardCategory, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { isSkillSuppressedByWansha } from '../skill-state'
import { hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDyingRescueAskHook } from './dying-hooks'

registerDamageAftershock('afterDamageBoth', 30, ({ state, target, amount }) => {
    if (amount <= 0 || !target.alive) return
    if (!hasSkill(target, 'caochong_chengxiang')) return
    if (state.deck.length === 0) return
    const cxTimes = Math.min(amount, 3)
    for (let ci = 0; ci < cxTimes; ci++) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(target),
            context: {
                skillId: 'caochong_chengxiang',
                skillName: '称象',
                description: `亮出牌堆顶${4 + (target.chengxiangBonus ?? 0)}张牌，获得其中点数之和不大于13的任意张（第${ci + 1}/${cxTimes}次）`,
            },
        })
    }
    addLog(state, `【${getGeneralName(target)}】可发动【称象】（${cxTimes}次）`)
})

/**
 * 仁心（界曹冲）：其他角色进入濒死状态时，可翻面并弃置一张装备牌，令其将体力回复至 1 点。
 * 原在 `dying.ts` enterDyingState 里内联（保族之前），挂 `dyingRescueAsk` order 10。
 * 完杀②（界贾诩）在濒死期间压制其他角色的非锁定技，这里照原样先判一次。
 */
registerDyingRescueAskHook(10, (state, dying) => {
    for (const rxOwner of state.generals) {
        if (!rxOwner.alive || rxOwner === dying) continue
        // 界曹冲 / SP曹冲：代价与回复口径一致（翻面 + 弃装备，把体力回复至 1 点）
        const rxJie = hasSkill(rxOwner, 'caochong_renxin')
        const rxSp = hasSkill(rxOwner, 'caochong_shu_renxin')
        if (!rxJie && !rxSp) continue
        if (isSkillSuppressedByWansha(state, rxOwner)) continue
        const rxHasEquip = Object.values(rxOwner.equip).some((c) => !!c)
            || rxOwner.hand.some((c) => c.category === CardCategory.EQUIPMENT)
        if (!rxHasEquip) continue
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(rxOwner),
            context: {
                skillId: rxJie ? 'caochong_renxin' : 'caochong_shu_renxin',
                skillName: '仁心',
                description: `翻面并弃置一张装备牌，令【${getGeneralName(dying)}】将体力回复至1点`,
                ...(rxJie
                    ? { caochong_renxin_targetIndex: state.generals.indexOf(dying) }
                    : { caochong_shu_renxin_targetIndex: state.generals.indexOf(dying) }),
            },
        })
        addLog(state, `【${getGeneralName(rxOwner)}】可发动【仁心】`)
    }
})
