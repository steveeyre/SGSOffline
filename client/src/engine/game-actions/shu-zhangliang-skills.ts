/**
 * 数张梁（群 / 男 / 4 体力）：集军。
 *
 * 集军：出牌阶段限一次，弃置二至四张牌并摸等量的牌。若弃置牌的点数能通过
 * 加、减、乘、除和括号（每张牌恰好使用一次）算出 10 / 24 / 36 / 53：
 *   10 → 摸一张牌
 *   24 → 对一名其他角色造成 1 点伤害
 *   36 → 摸两张牌
 *   53 → 对其他角色造成 2 点伤害
 * （能凑出的数值各自生效；伤害目标逐个询问，且不能选择自己。）
 */
import {
    Card, GameState, GeneralInstance, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { drawCards } from '../deck'
import { skillPendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { indexOfGeneral, hasSkill } from './base'
import { dealDamage, removeCardFromHandOrEquip } from './damage'
import { askPickCard } from './skill-primitives'
import { computableTargets } from './calc-puzzle'

export const SHU_ZHANGLIANG_JIJUN = 'shu_zhangliang_jijun'
const PICK_ID = 'shu_zhangliang_jijun_pick'
const DMG_ID = 'shu_zhangliang_jijun_damage'
export const YANSUAN_TARGETS = [10, 24, 36, 53] as const

function pickableOf(g: GeneralInstance): Card[] {
    return [
        ...g.hand,
        ...Object.values(g.equip).filter((c): c is Card => !!c),
    ]
}

function finishYansuan(state: GameState, owner: GeneralInstance, ids: string[]): void {
    if (!owner.alive) return
    if (!owner.skillsUsedThisTurn.includes(SHU_ZHANGLIANG_JIJUN)) {
        owner.skillsUsedThisTurn.push(SHU_ZHANGLIANG_JIJUN)
    }
    const removed: Card[] = []
    for (const id of ids) {
        const r = removeCardFromHandOrEquip(state, owner, id)
        if ('error' in r) {
            addLog(state, `【集军】弃置失败：${r.error}`)
            break
        }
        removed.push(r)
    }
    if (removed.length === 0) return
    const drawn = drawCards(state, removed.length)
    owner.hand.push(...drawn)
    addLog(state, `【${getGeneralName(owner)}】【集军】弃置${removed.length}张牌并摸${drawn.length}张牌（点数：${removed.map(c => c.value).join('、')}）`)
    const hit = computableTargets(removed.map(c => c.value), [...YANSUAN_TARGETS])
    if (hit.size === 0) return
    const labels: string[] = []
    let extraDraw = 0
    if (hit.has(10)) { extraDraw += 1; labels.push('10→摸一张牌') }
    if (hit.has(36)) { extraDraw += 2; labels.push('36→摸两张牌') }
    if (extraDraw > 0) {
        const extra = drawCards(state, extraDraw)
        owner.hand.push(...extra)
        addLog(state, `【${getGeneralName(owner)}】【集军】凑出${hit.has(10) ? '10' : ''}${hit.has(10) && hit.has(36) ? '、' : ''}${hit.has(36) ? '36' : ''}：额外摸${extra.length}张牌`)
    }
    const dmgs: number[] = []
    if (hit.has(24)) { dmgs.push(1); labels.push('24→造成1点伤害') }
    if (hit.has(53)) { dmgs.push(2); labels.push('53→造成2点伤害') }
    if (labels.length > 0) addLog(state, `【${getGeneralName(owner)}】【集军】凑出：${labels.join('；')}`)
    if (dmgs.length > 0) askDamage(state, owner, dmgs)
}

function askDamage(state: GameState, owner: GeneralInstance, dmgs: number[]): void {
    const amount = dmgs[0]
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== owner)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: DMG_ID,
            skillName: '集军',
            description: `对一名其他角色造成${amount}点伤害`,
            candidateIndices: candidates,
            shu_zhangliang_jijun_ownerIdx: indexOfGeneral(state, owner),
            shu_zhangliang_jijun_remaining: dmgs.slice(1),
            shu_zhangliang_jijun_step: amount,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, DMG_ID, ((
    state: GameState,
    general: GeneralInstance,
    pending,
    data,
) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, SHU_ZHANGLIANG_JIJUN)
    const ownerIdx = ctx.shu_zhangliang_jijun_ownerIdx ?? indexOfGeneral(state, general)
    const owner = state.generals[ownerIdx]
    const amount = ctx.shu_zhangliang_jijun_step ?? 1
    const rest = ctx.shu_zhangliang_jijun_remaining ?? []
    const targetIdx = data.targetIndex as number | undefined
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!owner?.alive || !target?.alive) {
        if (owner?.alive && rest.length > 0) askDamage(state, owner, rest)
        return
    }
    addLog(state, `【${getGeneralName(owner)}】【集军】对【${getGeneralName(target)}】造成${amount}点伤害`)
    dealDamage(state, owner, target, amount)
    if (owner.alive && rest.length > 0) askDamage(state, owner, rest)
}) as ResponseHandler)

export const useCaseShuliangYansuan: SkillHandler = (state, general, data) => {
    const cardIds = data.cardIds ?? []
    if (!hasSkill(general, SHU_ZHANGLIANG_JIJUN)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if (general.skillsUsedThisTurn.includes(SHU_ZHANGLIANG_JIJUN)) return { error: '本阶段已发动过【集军】' }
    const pickable = pickableOf(general)
    if (pickable.length < 2) return { error: '至少需要两张牌才能发动【集军】' }
    const ids = [...new Set(cardIds)]
    if (ids.length > 4) return { error: '至多弃置四张牌' }
    if (ids.length > 0) {
        if (ids.length < 2) return { error: '须弃置二至四张牌' }
        const valid = ids.filter(id => pickable.some(c => c.id === id))
        if (valid.length !== ids.length) return { error: '该牌不可选' }
        finishYansuan(state, general, valid)
        return
    }
    if (state.pendingResponseQueue.some(p => {
        const ctx = skillPendingCtx(p, SHU_ZHANGLIANG_JIJUN)
        return ctx.skillId === PICK_ID && ctx.shu_zhangliang_jijun_owner === indexOfGeneral(state, general)
    })) return { error: '正在选择要弃置的牌' }
    askPickCard(state, general, PICK_ID, '集军', '选择二至四张牌弃置（点数能四则运算凑出 10/24/36/53 时获得额外效果）', {
        count: Math.min(4, pickable.length),
        mode: 'discard',
        candidateCardIds: pickable.map(c => c.id),
        extra: {
            minCount: 2,
            maxCount: 4,
            allowEquip: true,
            shu_zhangliang_jijun_owner: indexOfGeneral(state, general),
        },
    })
    addLog(state, `【${getGeneralName(general)}】发动【集军】`)
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, PICK_ID, ((
    state: GameState,
    general: GeneralInstance,
    pending,
    data,
) => {
    const ctx = skillPendingCtx(pending, SHU_ZHANGLIANG_JIJUN)
    const owner = state.generals[ctx.shu_zhangliang_jijun_owner ?? indexOfGeneral(state, general)]
    if (!owner?.alive) { state.pendingResponseQueue.shift(); return }
    const ids = [...new Set((data.cardIds ?? []) as string[])]
    const pickable = pickableOf(owner)
    const valid = ids.filter(id => pickable.some(c => c.id === id))
    if (valid.length < 2) return { error: '须弃置二至四张牌' }
    if (valid.length > 4) return { error: '至多弃置四张牌' }
    if (valid.length !== ids.length) return { error: '该牌不可选' }
    if (ids.length > pickable.length) return { error: '牌数超出上限' }
    state.pendingResponseQueue.shift()
    finishYansuan(state, owner, valid)
}) as ResponseHandler)

registerSkillHandler(SHU_ZHANGLIANG_JIJUN, useCaseShuliangYansuan)