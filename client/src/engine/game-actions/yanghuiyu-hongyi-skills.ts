/**
 * 羊徽瑜 · 弘仪。
 *
 * 弘仪的标记打在「造成伤害的角色」身上，到期时刻是羊徽瑜的下个回合开始，
 * 所以清理点放在 turn-start-phase：谁的回合开始，就清掉以他为来源的标记。
 * 伤害时机的判定在 damage.ts 里发起（判定结果要回灌到伤害值），
 * 结算分支在 judge.ts 的 'hongyi' 分支。
 */
import { GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralById, getGeneralName } from '../generals'
import { registerSkillHandler } from '../skill-registry'
import { isSkillSuppressedByWansha } from '../skill-state'
import { registerHongyiOwnerLookup } from './damage-hooks'
import { registerDeathAskHook, registerDyingQueueHook, registerLostSkillCleanup } from './dying-hooks'
import { hasSkill, indexOfGeneral } from './base'

/** 弘仪（羊徽瑜）：出牌阶段限一次，标记一名其他角色直到自己的下个回合开始 */
export function runYanghuiyuHongyi(
    state: GameState,
    general: GeneralInstance,
    data: { targetIndices?: number[] },
): { error: string } | void {
    if (!hasSkill(general, 'yanghuiyu_hongyi')) return { error: '你没有此技能' }
    if (general.skillsUsedThisTurn.includes('yanghuiyu_hongyi')) return { error: '本回合已发动过【弘仪】' }
    const targetIdx = (data.targetIndices ?? [])[0]
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    const ownerIdx = indexOfGeneral(state, general)
    general.skillsUsedThisTurn.push('yanghuiyu_hongyi')
    // 同一时间只保留一个弘仪标记：再次发动时旧标记直接作废
    clearHongyiMarksOf(state, ownerIdx)
    target.hongyiOwnerIndex = ownerIdx
    target.hongyiOwnerTurn = state.turnSerial
    addLog(state, `【${getGeneralName(general)}】发动【弘仪】，令【${getGeneralName(target)}】直到下个回合开始，`
        + '造成伤害时判定：红色则受伤角色摸一张牌，黑色则此伤害-1')
}
registerSkillHandler('yanghuiyu_hongyi', runYanghuiyuHongyi)

/** 清掉以 ownerIdx 为来源的弘仪标记，返回清掉的个数 */
export function clearHongyiMarksOf(state: GameState, ownerIdx: number): number {
    let cleared = 0
    for (const g of state.generals) {
        if (g.hongyiOwnerIndex !== ownerIdx) continue
        g.hongyiOwnerIndex = undefined
        g.hongyiOwnerTurn = undefined
        cleared++
    }
    return cleared
}

/** 弘仪的施加者已经失效（死亡 / 失去技能）时，标记随之作废 */
export function hongyiOwnerActive(state: GameState, ownerIdx: number | undefined): GeneralInstance | undefined {
    if (ownerIdx === undefined) return undefined
    const owner = state.generals[ownerIdx]
    if (!owner?.alive || !hasSkill(owner, 'yanghuiyu_hongyi')) return undefined
    return owner
}

// 弘仪：标记持有者的解析交给核心结算按注册表调用（失效 / 阵亡 / 已失去技能时返回 undefined）
registerHongyiOwnerLookup((state, ownerIdx) => hongyiOwnerActive(state, ownerIdx))
// 失去弘仪（劝封）后的标记清理
registerLostSkillCleanup((state, owner) => {
    clearHongyiMarksOf(state, state.generals.indexOf(owner))
})
// 濒死入队 25：劝封②（限定技，救活后本次濒死直接结束）
// 取 25（10 庞统 / 20 荀彧谋 / 30 杨奉谋 / 40 张裕）：自己的保命先于外人的救援被问，且不与杨奉谋同点。
registerDyingQueueHook(25, (state, target) => {
    if (!target.alive || !hasSkill(target, 'yanghuiyu_quanfeng')) return
    if (target.usedLimitedSkills.includes('yanghuiyu_quanfeng')) return
    if (isSkillSuppressedByWansha(state, target)) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(target),
        context: {
            skillId: 'yanghuiyu_quanfeng',
            skillName: '劝封',
            description: '加2点体力上限并回复4点体力（限定技，使用后不能再发动①）',
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【劝封】`)
})
// 阵亡询问 30：劝封①（其他角色死亡后，失去【弘仪】获得其技能，加体力上限并回复）
registerDeathAskHook(30, (state, dead) => {
    const deadName = getGeneralName(dead)
    for (const yh of state.generals) {
        if (!yh.alive || yh === dead) continue
        if (!hasSkill(yh, 'yanghuiyu_quanfeng')) continue
        if (yh.usedLimitedSkills.includes('yanghuiyu_quanfeng')) continue
        const yhDef = getGeneralById(dead.generalId)
        const lostOnCard = dead.lostSkills ?? []
        const gained = (yhDef?.skills ?? [])
            .map(s => s.id)
            .filter(id => !lostOnCard.includes(id) && !hasSkill(yh, id))
        if (gained.length === 0 && !hasSkill(yh, 'yanghuiyu_hongyi')) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(yh),
            context: {
                skillId: 'yanghuiyu_quanfeng_death',
                skillName: '劝封',
                description: `失去【弘仪】，获得【${deadName}】的技能，加1点体力上限并回复1点体力`,
                yanghuiyu_quanfeng_death_victimIndex: state.generals.indexOf(dead),
            },
        })
        addLog(state, `【${getGeneralName(yh)}】可发动【劝封】`)
    }
})