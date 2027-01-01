/**
 * 界张春华 · 绝情（每当你造成或受到伤害后，你可以弃置伤害来源和受伤害角色各一张牌）。
 *
 * 旧版是「即将造成的伤害视为失去体力」，写在 `damage.ts` 的 `dealDamage` 内联块里、
 * 由 `damage-prevent-hooks.ts` 的 `jueqing` stage 接回；改为伤害后触发后整段搬到这里，
 * 挂在 `afterDamageSettled`，与悲歌同段、排在悲歌之后。
 *
 * 弃哪张牌由技能持有者自己选：沿用「过河拆桥」的区域选择协议（敌方手牌显示为背面、随机抽一张，
 * 装备/判定区可见），不再由引擎按价值代弃。
 */
import type { GameState, GeneralInstance } from 'sgsoffline-shared'
import { ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { registerSkillResponse } from '../skill-registry'
import { hasCardInHandOrEquip, hasSkill, indexOfGeneral } from './base'
import { registerDamageAftershock } from './damage-aftershock'

const JUEQING = 'zhangchunhua_jueqing'

// order 只用来错开同一点的先后（10 于禁谋 / 20 界蔡文姬 / 30 界董卓 / 40 界华雄 / 50 李通 / 60 魏延），
// 取 35：绝情只弃牌、不读「伤害结算后」的其它结果，夹在界董卓与界华雄之间不改变谁的收益。
registerDamageAftershock('afterDamageSettled', 35, ({ state, attacker, target, amount }) => {
    if (amount <= 0) return
    if (!attacker || !attacker.alive) return
    // 张春华本人造成 / 受到这次伤害时才发动；同一人既是来源又是目标时只问一次、弃两张
    const owners = [attacker, target]
        .filter((g): g is GeneralInstance => !!g && g.alive && hasSkill(g, JUEQING))
    if (owners.length === 0) return
    const owner = owners[0]
    if (state.pendingResponseQueue.some((p) => pendingCtx(p).skillId === JUEQING)) return
    // 两侧都没牌可弃时没有可结算的内容（只算手牌与装备区：判定区的牌不属于该角色）
    if (!hasCardInHandOrEquip(attacker) && !hasCardInHandOrEquip(target)) return
    const targets = attacker === target ? [attacker] : [attacker, target]
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: JUEQING,
            skillName: '绝情',
            description: '弃置伤害来源和受伤害角色各一张牌',
            zhangchunhua_jueqing_sourceIndex: indexOfGeneral(state, attacker),
            zhangchunhua_jueqing_victimIndex: indexOfGeneral(state, target),
            zhangchunhua_jueqing_targetIndices: targets.map((g) => indexOfGeneral(state, g)),
            options: [{ action: 'confirm', label: '弃置伤害来源和受伤害角色各一张牌' }, { action: 'decline', label: '不发动' }],
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【绝情】`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, JUEQING, (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (!general?.alive) return
    if (String(data.action ?? '') === 'decline') return
    const ctx = skillPendingCtx(pending, JUEQING)
    const idxList = (ctx.zhangchunhua_jueqing_targetIndices ?? [])
        .filter((idx) => {
            const target = state.generals[idx]
            return !!target?.alive && hasCardInHandOrEquip(target)
        })
    if (idxList.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【绝情】无可弃置的牌`)
        return
    }
    const ownerIdx = indexOfGeneral(state, general)
    for (const idx of idxList) {
        state.pendingResponseQueue.push({
            type: ResponseType.TRICK_TARGET_CARD_PICK,
            targetGeneralIndex: ownerIdx,
            context: {
                skillId: JUEQING,
                skillName: '绝情',
                trickType: 'dismantle',
                noJudge: true,
                targetIndex: idx,
                label: '绝情',
                description: `选择弃置【${getGeneralName(state.generals[idx])}】的一张牌`,
            },
        })
    }
    addLog(state, `【${getGeneralName(general)}】【绝情】选择要弃置的牌（${idxList.length}名角色各一张）`)
})
