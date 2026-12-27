/**
 * 曹爽 · 托孤（其他角色死亡时，可令其选择一个技能，你获得之）。
 *
 * 原在 `dying.ts` 的 `handleDeath` 里内联。两个要点保持原样：
 *   - 询问用 `push`，不中断死亡流程；
 *   - 候选是阵亡者武将牌上的技能，排除限定技 / 觉醒技；确认后响应会先失去上次以此法获得的技能。
 * 挂 `deathAsk` order 20（位置在送丧之后、劝封①之前）。
 */
import { Card, CardCategory, CardSuit, GameState, GeneralInstance, ResponseType, SkillType, TrickCardName, TrickType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralById, getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { randomInt } from '../rng'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { detachCardFromHandOrEquip, hasSkill, indexOfGeneral } from './base'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDeathAskHook } from './dying-hooks'

registerDeathAskHook(20, (state, dead) => {
    const deadName = getGeneralName(dead)
    for (const cs of state.generals) {
        if (!cs.alive || cs === dead) continue
        if (!hasSkill(cs, 'caoshuang_tuogu')) continue
        const def = getGeneralById(dead.generalId)
        const options = (def?.skills ?? [])
            .filter(s => s.type !== SkillType.LIMITED && s.type !== SkillType.AWAKENED)
        if (options.length === 0) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(cs),
            context: {
                skillId: 'caoshuang_tuogu',
                skillName: '托孤',
                description: `选择获得【${deadName}】的一个技能（先失去上次以此法获得的技能）`,
                options: options.map(s => ({ action: s.id, label: `获得【${s.name}】` })),
                caoshuang_tuogu_victimIndex: state.generals.indexOf(dead),
            },
        })
        addLog(state, `【${getGeneralName(cs)}】可发动【托孤】`)
    }
})

/**
 * 擅专①（曹爽）：对其他角色造成伤害后，可将其一张牌置于其判定区。
 *
 * 原为 `damage.ts` 的模块级 helper + 响应处理器（`confirmCaoshuangShanzhuan`），
 * 在存活段里于矜谨·来源侧之后、分敌之前被调用。搬过来后挂 `afterDamageAliveShanzhuan`
 * order 10（同锚点处还有分敌 order 20，沿用原来的相邻顺序）。
 */
function maybeCaoshuangShanzhuan(state: GameState, attacker: GeneralInstance, target: GeneralInstance): void {
    if (!attacker.alive || !hasSkill(attacker, 'caoshuang_shanzhuan')) return
    if (target.judgeZone.length > 0) return
    const pool = [
        ...target.hand,
        ...Object.values(target.equip).filter((c): c is Card => !!c),
    ]
    if (pool.length === 0) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'caoshuang_shanzhuan')) return
    // 造成伤害后的询问要立即结算，不能排在群伤余下目标之后
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(attacker),
        context: {
            skillId: 'caoshuang_shanzhuan',
            skillName: '擅专',
            description: `将【${getGeneralName(target)}】的一张牌置于其判定区`,
            caoshuang_shanzhuan_targetIndex: indexOfGeneral(state, target),
        },
    })
    addLog(state, `【${getGeneralName(attacker)}】可发动【擅专】`)
}

registerDamageAftershock('afterDamageAliveShanzhuan', 10, ({ state, attacker, target }) => {
    if (!attacker || attacker === target) return
    maybeCaoshuangShanzhuan(state, attacker, target)
})

const confirmCaoshuangShanzhuan: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const target = state.generals[(ctx.caoshuang_shanzhuan_targetIndex as number | undefined) ?? -1]
    if (!target?.alive || target.judgeZone.length > 0) return
    const pool = [
        ...target.hand,
        ...Object.values(target.equip).filter((c): c is Card => !!c),
    ]
    if (pool.length === 0) return
    const card = pool[randomInt(pool.length)]
    // 置入判定区是「移动」不是「弃置」：用 detach 避免同 id 同时留在弃牌堆（card-zone-duplicate）
    const removed = detachCardFromHandOrEquip(state, target, card.id)
    if ('error' in removed) return
    const red = card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
    target.judgeZone.push({
        ...card,
        name: red ? TrickCardName.OVERINDULGENCE : TrickCardName.SUPPLY_SHORTAGE,
        category: CardCategory.TRICK,
        trickType: TrickType.DELAYED,
        originalName: card.name,
        originalCategory: card.category,
        originalTrickType: card.trickType,
    } as Card)
    addLog(state, `【${getGeneralName(general)}】【擅专】将【${getGeneralName(target)}】的${cardFullName(card)}置于其判定区，视为【${red ? '乐不思蜀' : '兵粮寸断'}】`)
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caoshuang_shanzhuan', confirmCaoshuangShanzhuan)
