/**
 * 曹爽 · 托孤（其他角色死亡时，可令其选择一个技能，你获得之）。
 *
 * 托孤非限定技：每次其他角色死亡都可再次发动，新技覆盖上次以此法获得的技能。
 * 询问用 `push`，不中断死亡流程；候选排除限定技 / 觉醒技 / 主公技。
 * 挂 `deathAsk` order 20（位置在送丧之后、劝封①之前）。
 */
import { Card, CardCategory, CardSuit, GameState, GeneralInstance, ResponseType, SkillType, TrickCardName, TrickType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralById, getGeneralName } from '../generals'
import { isLordSkillDef } from '../lord-skill-rules'
import { pendingCtx } from '../pending-context'
import { randomInt } from '../rng'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { detachCardFromHandOrEquip, hasSkill, indexOfGeneral } from './base'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDeathAskHook } from './dying-hooks'

export function tuoguSkillCandidates(generalId: string) {
    return (getGeneralById(generalId)?.skills ?? []).filter(s =>
        s.type !== SkillType.LIMITED && s.type !== SkillType.AWAKENED && !isLordSkillDef(s))
}

registerDeathAskHook(20, (state, dead) => {
    const deadName = getGeneralName(dead)
    for (const cs of state.generals) {
        if (!cs.alive || cs === dead) continue
        if (!hasSkill(cs, 'caoshuang_tuogu')) continue
        const options = tuoguSkillCandidates(dead.generalId)
        if (options.length === 0) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(cs),
            context: {
                skillId: 'caoshuang_tuogu',
                skillName: '托孤',
                description: `选择获得【${deadName}】的一个技能（先失去上次以此法获得的技能）`,
                options: [
                    ...options.map(s => ({ action: s.id, label: `获得【${s.name}】` })),
                    { action: 'decline', label: '不发动' },
                ],
                caoshuang_tuogu_victimIndex: state.generals.indexOf(dead),
            },
        })
        addLog(state, `【${getGeneralName(cs)}】可发动【托孤】`)
    }
})

/** 托孤（曹爽）：死亡结算中的询问；确认后获得所选技能 */
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caoshuang_tuogu', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const action = String(data.action ?? '')
    if (action === 'decline') {
        addLog(state, `【${getGeneralName(general)}】放弃发动【托孤】`)
        return
    }
    const victim = state.generals[(ctx.caoshuang_tuogu_victimIndex as number | undefined) ?? -1]
    if (!victim) return
    const options = tuoguSkillCandidates(victim.generalId)
    const chosen = options.find(s => s.id === action)
    if (!chosen) return
    if (general.tuoguSkillId) {
        general.acquiredSkills = (general.acquiredSkills ?? []).filter(id => id !== general.tuoguSkillId)
    }
    general.acquiredSkills = [...new Set([...(general.acquiredSkills ?? []), chosen.id])]
    general.tuoguSkillId = chosen.id
    addLog(state, `【${getGeneralName(general)}】【托孤】获得【${chosen.name}】（【${getGeneralName(victim)}】的技能）`)
}) as ResponseHandler)

/**
 * 擅专①（曹爽）：对其他角色造成伤害后，可将其一张牌置于其判定区。
 *
 * 原为 `damage.ts` 的模块级 helper + 响应处理器（`confirmCaoshuangShanzhuan`），
 * 在存活段里于矜谨·来源侧之后、分敌之前被调用。搬过来后挂 `afterDamageAliveShanzhuan`
 * order 10（同锚点处还有分敌 order 20，沿用原来的相邻顺序）。
 *
 * 选牌：确认发动后弹区域选牌窗 `SKILL_AREA_PICK / caoshuang_shanzhuan_pick`——
 * 文本「将其一张牌置于其判定区」由发动者挑；装备区明牌逐张可选，手牌区同阵营明置逐张可选、
 * 敌方暗置走「随机一张」。（原实现为引擎在目标手牌+装备里 randomInt 随机取，已改。）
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

const SHANZHUAN_PICK = 'caoshuang_shanzhuan_pick'

const confirmCaoshuangShanzhuan: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const targetIdx = (ctx.caoshuang_shanzhuan_targetIndex as number | undefined) ?? -1
    const target = state.generals[targetIdx]
    if (!target?.alive || target.judgeZone.length > 0) return
    const pool = [
        ...target.hand,
        ...Object.values(target.equip).filter((c): c is Card => !!c),
    ]
    if (pool.length === 0) return
    // 文本「将其一张牌置于其判定区」由发动者选牌：装备区是明牌逐张可点，手牌区走区域选牌窗
    // （同阵营明置逐张点，敌方暗置随机一张），不再由引擎随机代选。
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_AREA_PICK,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: SHANZHUAN_PICK,
            skillName: '擅专',
            description: `将【${getGeneralName(target)}】的一张牌置于其判定区`,
            areaPickTargetIndex: targetIdx,
            caoshuang_shanzhuan_targetIndex: targetIdx,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_AREA_PICK, SHANZHUAN_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const target = state.generals[(ctx.caoshuang_shanzhuan_targetIndex as number | undefined) ?? -1]
    if (!target?.alive) { state.pendingResponseQueue.shift(); return }
    if (target.judgeZone.length > 0) { state.pendingResponseQueue.shift(); return }
    const rawId = String((data as { cardId?: string; cardIds?: string[] }).cardId
        ?? (data as { cardIds?: string[] }).cardIds?.[0] ?? '')
    if (!rawId) return { error: '请选择其区域内的一张牌' }
    const cardId = rawId === '__random_hand__'
        ? (target.hand.length > 0 ? target.hand[randomInt(target.hand.length)].id : '')
        : rawId
    const card = target.hand.find(c => c.id === cardId)
        ?? Object.values(target.equip).find((c): c is Card => c?.id === cardId)
    if (!card) return { error: '请选择其区域内的一张牌' }
    // 置入判定区是「移动」不是「弃置」：用 detach 避免同 id 同时留在弃牌堆（card-zone-duplicate）
    const removed = detachCardFromHandOrEquip(state, target, card.id)
    if ('error' in removed) return
    state.pendingResponseQueue.shift()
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
}) as ResponseHandler)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caoshuang_shanzhuan', confirmCaoshuangShanzhuan)
