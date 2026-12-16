/**
 * 技能实现：星马岱（隐锋 / 陇骁 / 决仇）。
 *
 * 依赖方向：本文件不 import damage.ts / index.ts，隐锋的询问直接压 pendingResponseQueue，
 * 体力上限变化统一走 base.ts 的 changeMaxHp，避免和 damage → damage-triggers 形成环。
 */
import { Card, CardCategory, Faction, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { changeMaxHp, hasSkill, indexOfGeneral, isWithinDistanceOne } from './base'
import { registerDamageAftershock } from './damage-aftershock'

/** 隐锋：造成伤害 / 受到伤害时，由持有者选择一项后续 */
export function maybeMadaiXingYinfeng(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    damageCardId?: string,
): void {
    const owner = (attacker && attacker !== target && attacker.alive
        && hasSkill(attacker, 'madai_xing_yinfeng')) ? attacker
        : (target.alive && hasSkill(target, 'madai_xing_yinfeng') ? target : undefined)
    if (!owner) return
    // 同一次伤害可能因濒死救回等原因被重复触发，按（回合，来源，目标，伤害牌）去重
    const selfIdx = indexOfGeneral(state, owner)
    const atkIdx = attacker ? indexOfGeneral(state, attacker) : -1
    const tgtIdx = indexOfGeneral(state, target)
    const key = `${state.turnSerial}|${atkIdx}|${tgtIdx}|${damageCardId ?? ''}`
    if (owner.yinfengKey === key) return
    owner.yinfengKey = key
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'madai_xing_yinfeng',
            skillName: '隐锋',
            description: '选择一项',
            mandatory: true,
            options: [
                { action: 'noHeal', label: '令伤害来源与受伤角色本回合无法回复体力' },
                { action: 'maxHp', label: '受伤角色获得此伤害牌，然后减少1点体力上限' },
            ],
            madai_xing_yinfeng_attackerIndex: atkIdx,
            madai_xing_yinfeng_targetIndex: tgtIdx,
            madai_xing_yinfeng_cardId: damageCardId,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【隐锋】`)
}

const confirmYinfeng: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const action = (data.action as string | undefined) ?? 'noHeal'
    const atkIdx = (ctx.madai_xing_yinfeng_attackerIndex as number) ?? -1
    const tgtIdx = (ctx.madai_xing_yinfeng_targetIndex as number) ?? -1
    const cardId = ctx.madai_xing_yinfeng_cardId as string | undefined
    if (action === 'maxHp') {
        const tgt = state.generals[tgtIdx]
        if (!tgt?.alive) return
        let gained: Card | undefined
        if (cardId) {
            const i = state.discard.findIndex(c => c.id === cardId)
            if (i >= 0) gained = state.discard.splice(i, 1)[0]
        }
        if (gained) {
            tgt.hand.push(gained)
            addLog(state, `【${getGeneralName(general)}】【隐锋】令【${getGeneralName(tgt)}】获得${cardFullName(gained)}，并减少1点体力上限`)
        } else {
            addLog(state, `【${getGeneralName(general)}】【隐锋】令【${getGeneralName(tgt)}】减少1点体力上限`)
        }
        changeMaxHp(state, tgt, -1)
        return
    }
    // 选项1：伤害来源与受伤角色本回合无法回复体力
    for (const idx of [atkIdx, tgtIdx]) {
        const g = idx >= 0 ? state.generals[idx] : undefined
        if (g?.alive) g.noRecoverTurn = state.turnSerial
    }
    const names = [atkIdx, tgtIdx].filter(i => i >= 0 && state.generals[i]?.alive)
        .map(i => getGeneralName(state.generals[i])).join('、')
    addLog(state, `【${getGeneralName(general)}】【隐锋】令【${names}】本回合无法回复体力`)
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'madai_xing_yinfeng', confirmYinfeng)

/** 决仇：限定技，出牌阶段，距离1以内的所有角色把体力上限调到当前体力值 */
const runJuechou: SkillHandler = (state, general) => {
    if (!hasSkill(general, 'madai_xing_juechou')) return { error: '你没有此技能' }
    if (general.usedLimitedSkills.includes('madai_xing_juechou')) return { error: '此限定技已使用' }
    // 「距离1以内的所有角色」包含自己
    const targets = state.generals.filter((g) =>
        g.alive && isWithinDistanceOne(state, general, g))
    if (targets.length === 0) return { error: '距离1以内没有角色' }
    for (const g of targets) {
        const from = g.maxHp
        if (from !== g.hp) {
            changeMaxHp(state, g, g.hp - from)
            addLog(state, `【${getGeneralName(general)}】【决仇】令【${getGeneralName(g)}】体力上限由 ${from} 调整为 ${g.maxHp}`)
        }
    }
    general.usedLimitedSkills.push('madai_xing_juechou')
    return
}
registerSkillHandler('madai_xing_juechou', runJuechou)

// 「扣血后」锚点 40：隐锋（原实现无条件调用，伤害值为 0 时也询问）
registerDamageAftershock('afterHp', 40, ({ state, attacker, target, damageCardId }) => {
    maybeMadaiXingYinfeng(state, attacker, target, damageCardId)
})