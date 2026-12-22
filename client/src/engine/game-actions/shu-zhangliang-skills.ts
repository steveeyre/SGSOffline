/**
 * 数张梁（群 / 男 / 4 体力）：演算（技能名为暂定名，原文未给出技能名）。
 *
 * 演算：出牌阶段限一次，弃置至少两张牌并摸等量的牌。若弃置牌的点数能通过
 * 加、减、乘、除和括号（每张牌恰好使用一次）算出 2 / 10 / 24 / 36：
 *   2  → 摸一张牌
 *   10 → 对一名角色造成 1 点伤害
 *   24 → 摸两张牌
 *   36 → 对一名角色造成 2 点伤害
 * （能凑出的数值各自生效；伤害目标逐个询问。）
 */
import {
    Card, GameState, GeneralInstance, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { drawCards } from '../deck'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { indexOfGeneral, hasSkill } from './base'
import { dealDamage, removeCardFromHandOrEquip } from './damage'
import { askPickCard } from './skill-primitives'
import { computableTargets } from './calc-puzzle'

export const SHU_ZHANGLIANG_JIJUN = 'shu_zhangliang_jijun'
const PICK_ID = 'shu_zhangliang_jijun_pick'
const DMG_ID = 'shu_zhangliang_jijun_damage'
export const YANSUAN_TARGETS = [2, 10, 24, 36] as const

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
            addLog(state, `【演算】弃置失败：${r.error}`)
            break
        }
        removed.push(r)
    }
    if (removed.length === 0) return
    const drawn = drawCards(state, removed.length)
    owner.hand.push(...drawn)
    addLog(state, `【${getGeneralName(owner)}】【演算】弃置${removed.length}张牌并摸${drawn.length}张牌（点数：${removed.map(c => c.value).join('、')}）`)
    const hit = computableTargets(removed.map(c => c.value), [...YANSUAN_TARGETS])
    if (hit.size === 0) return
    const labels: string[] = []
    let extraDraw = 0
    if (hit.has(2)) { extraDraw += 1; labels.push('2→摸一张牌') }
    if (hit.has(24)) { extraDraw += 2; labels.push('24→摸两张牌') }
    if (extraDraw > 0) {
        const extra = drawCards(state, extraDraw)
        owner.hand.push(...extra)
        addLog(state, `【${getGeneralName(owner)}】【演算】凑出${hit.has(2) ? '2' : ''}${hit.has(2) && hit.has(24) ? '、' : ''}${hit.has(24) ? '24' : ''}：额外摸${extra.length}张牌`)
    }
    const dmgs: number[] = []
    if (hit.has(10)) { dmgs.push(1); labels.push('10→造成1点伤害') }
    if (hit.has(36)) { dmgs.push(2); labels.push('36→造成2点伤害') }
    if (labels.length > 0) addLog(state, `【${getGeneralName(owner)}】【演算】凑出：${labels.join('；')}`)
    if (dmgs.length > 0) askDamage(state, owner, dmgs)
}

function askDamage(state: GameState, owner: GeneralInstance, dmgs: number[]): void {
    const amount = dmgs[0]
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: DMG_ID,
            skillName: '演算',
            description: `对一名角色造成${amount}点伤害`,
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
    const ctx = pendingCtx(pending)
    const ownerIdx = (ctx.shu_zhangliang_jijun_ownerIdx as number | undefined) ?? indexOfGeneral(state, general)
    const owner = state.generals[ownerIdx]
    const amount = (ctx.shu_zhangliang_jijun_step as number | undefined) ?? 1
    const rest = (ctx.shu_zhangliang_jijun_remaining as number[] | undefined) ?? []
    const targetIdx = data.targetIndex as number | undefined
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!owner?.alive || !target?.alive) {
        if (owner?.alive && rest.length > 0) askDamage(state, owner, rest)
        return
    }
    addLog(state, `【${getGeneralName(owner)}】【演算】对【${getGeneralName(target)}】造成${amount}点伤害`)
    dealDamage(state, owner, target, amount)
    if (owner.alive && rest.length > 0) askDamage(state, owner, rest)
}) as ResponseHandler)

export const useCaseShuliangYansuan: SkillHandler = (state, general, data) => {
    const cardIds = data.cardIds ?? []
    if (!hasSkill(general, SHU_ZHANGLIANG_JIJUN)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if (general.skillsUsedThisTurn.includes(SHU_ZHANGLIANG_JIJUN)) return { error: '本阶段已发动过【演算】' }
    const pickable = pickableOf(general)
    if (pickable.length < 2) return { error: '至少需要两张牌才能发动【演算】' }
    const ids = [...new Set(cardIds)]
    if (ids.length > 0) {
        if (ids.length < 2) return { error: '须弃置至少两张牌' }
        const valid = ids.filter(id => pickable.some(c => c.id === id))
        if (valid.length !== ids.length) return { error: '该牌不可选' }
        finishYansuan(state, general, valid)
        return
    }
    if (state.pendingResponseQueue.some(p => {
        const ctx = (p.context ?? {}) as Record<string, unknown>
        return ctx.skillId === PICK_ID && ctx.shu_zhangliang_jijun_owner === indexOfGeneral(state, general)
    })) return { error: '正在选择要弃置的牌' }
    askPickCard(state, general, PICK_ID, '演算', '选择至少两张牌弃置（点数能四则运算凑出 2/10/24/36 时获得额外效果）', {
        count: pickable.length,
        mode: 'discard',
        candidateCardIds: pickable.map(c => c.id),
        extra: {
            minCount: 2,
            allowEquip: true,
            shu_zhangliang_jijun_owner: indexOfGeneral(state, general),
        },
    })
    addLog(state, `【${getGeneralName(general)}】发动【演算】`)
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, PICK_ID, ((
    state: GameState,
    general: GeneralInstance,
    pending,
    data,
) => {
    const ctx = pendingCtx(pending)
    const owner = state.generals[(ctx.shu_zhangliang_jijun_owner as number | undefined) ?? indexOfGeneral(state, general)]
    if (!owner?.alive) { state.pendingResponseQueue.shift(); return }
    const ids = [...new Set((data.cardIds ?? []) as string[])]
    const pickable = pickableOf(owner)
    const valid = ids.filter(id => pickable.some(c => c.id === id))
    if (valid.length < 2) return { error: '须弃置至少两张牌' }
    if (valid.length !== ids.length) return { error: '该牌不可选' }
    if (ids.length > pickable.length) return { error: '牌数超出上限' }
    state.pendingResponseQueue.shift()
    finishYansuan(state, owner, valid)
}) as ResponseHandler)

registerSkillHandler(SHU_ZHANGLIANG_JIJUN, useCaseShuliangYansuan)