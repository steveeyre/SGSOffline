/**
 * 技能实现：SP蒋干 · 纵横。
 *
 * 纵横：准备阶段，观看两名其他角色的手牌，展示并获得其中一名角色一张手牌，
 *   然后弃置另一名角色与展示牌类别 / 花色 / 点数相同的至多各一张手牌。
 *   引擎里拿别人的手牌一律按随机取（与突袭同一口径），「观看」以日志公开手牌内容呈现；
 *   弃置那一段按「一项至多一张、优先低价值」自动挑。
 *
 * 单独成文件、且不 import pindian / responses：准备阶段在 turn-start-phase 里调用本文件，
 * 若把【对辩】（要进拼点与响应表）也放在这里，会提前拉起响应表导致 registerResponseTables 读到未初始化对象。
 */
import { Card, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { randomInt } from '../rng'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { hasSkill, indexOfGeneral } from './base'

// ═════════════════════════════════════════════════════════════
// 纵横
// ═════════════════════════════════════════════════════════════

/** 准备阶段：观看两名其他角色的手牌 */
export function maybeJiangganSpZongheng(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'jianggan_sp_zongheng')) return false
    const selfIdx = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== selfIdx && g.hand.length > 0)
        .map(({ idx }) => idx)
    if (candidates.length < 2) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'jianggan_sp_zongheng',
            skillName: '纵横',
            description: '选择两名有手牌的其他角色，观看其手牌',
            candidateIndices: candidates,
            multi: true,
            maxPicks: 2,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【纵横】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'jianggan_sp_zongheng', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    if (String(data.action ?? '') === 'decline') {
        addLog(state, `【${getGeneralName(general)}】放弃发动【纵横】`)
        return
    }
    const ctx = skillPendingCtx(pending, 'jianggan_sp_zongheng')
    const allowed = ctx.candidateIndices ?? []
    const picks = ((data.targetIndices as number[] | undefined) ?? [])
        .filter((i, k, arr) => arr.indexOf(i) === k && allowed.includes(i))
    if (picks.length !== 2) return { error: '请选择两名不同的其他角色' }
    for (const idx of picks) {
        const g = state.generals[idx]
        addLog(state, `【${getGeneralName(general)}】【纵横】观看【${getGeneralName(g)}】的手牌：`
            + `${g.hand.map(cardFullName).join('、') || '无'}`)
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'jianggan_sp_zongheng_gain',
            skillName: '纵横',
            description: '选择其中一名角色，展示并获得其一张手牌',
            candidateIndices: picks,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'jianggan_sp_zongheng_gain', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'jianggan_sp_zongheng')
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const allowed = ctx.candidateIndices ?? []
    const pickIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (pickIdx === undefined || !allowed.includes(pickIdx)) return
    const source = state.generals[pickIdx]
    const otherIdx = allowed.find(i => i !== pickIdx)
    const other = otherIdx !== undefined ? state.generals[otherIdx] : undefined
    if (!source?.alive || source.hand.length === 0) return
    // 展示并获得其一张手牌（取哪张按随机，与突袭同口径）
    const gained = source.hand.splice(randomInt(source.hand.length), 1)[0]
    general.hand.push(gained)
    addLog(state, `【${getGeneralName(general)}】【纵横】展示并获得了【${getGeneralName(source)}】的${cardFullName(gained)}`)
    if (!other?.alive || other.hand.length === 0) return
    // 弃置另一名角色与展示牌类别 / 花色 / 点数相同的至多各一张手牌
    const attrs: Array<'category' | 'suit' | 'value'> = ['category', 'suit', 'value']
    const used = new Set<string>()
    const dropped: Card[] = []
    for (const attr of attrs) {
        const cand = other.hand
            .filter(c => !used.has(c.id) && c[attr] === gained[attr])
            .sort((a, b) => (a.value ?? 0) - (b.value ?? 0))[0]
        if (!cand) continue
        used.add(cand.id)
        dropped.push(cand)
    }
    if (dropped.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【纵横】【${getGeneralName(other)}】没有同类别 / 花色 / 点数的牌`)
        return
    }
    for (const c of dropped) {
        const i = other.hand.findIndex(x => x.id === c.id)
        if (i >= 0) other.hand.splice(i, 1)
        state.discard.push(c)
    }
    addLog(state, `【${getGeneralName(general)}】【纵横】弃置【${getGeneralName(other)}】的${dropped.map(cardFullName).join('、')}`)
}) as ResponseHandler)

