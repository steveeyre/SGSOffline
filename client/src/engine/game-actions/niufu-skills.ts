/**
 * 牛辅（宵袭 / 熊扰）。
 *
 * - 宵袭：锁定技，出牌阶段开始时，减 1 或 2 点体力上限（至多减至 1），
 *   选择一名攻击范围内的其他角色，获得其 X 张牌或视为对其使用 X 张【杀】。
 * - 熊扰：限定技，准备阶段，令所有其他角色本回合所有技能失效
 *   （锁定技、限定技除外），然后将体力上限增至 6 点并摸增加上限数张牌。
 */
import {
    Card, EquipSlot, GameState, GeneralInstance, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { askChooseTarget, drawForGeneral, triggerNishou } from './damage'
import { askPickCard } from './skill-primitives'
import {
    changeMaxHp, clearEquipSlot, hasSkill, indexOfGeneral, triggerXiaoji,
} from './base'
import { registerSlashSettledHook } from './card-used-hooks'
import { engineDeps } from './generals-shared'

export const NIUFU_XIAOXI = 'niufu_xiaoxi'
export const NIUFU_XIONG_RAO = 'niufu_xiong_rao'

interface NiufuDeps {
    continueFromPrepPhase: (state: GameState) => void
}

const deps: NiufuDeps = {
    continueFromPrepPhase: () => undefined,
}

export function initNiufuSkills(d: NiufuDeps): void {
    Object.assign(deps, d)
}

function readAction(data: any): string {
    return String(data?.action ?? '')
}

function readIds(data: any): string[] {
    const raw = (data?.cardIds as string[] | undefined) ?? (data?.cardId ? [String(data.cardId)] : [])
    return [...new Set(raw.map(String))]
}

function readTargetIndex(data: any): number | undefined {
    const raw = data?.targetIndex ?? (Array.isArray(data?.targetIndices) ? data.targetIndices[0] : undefined)
    if (raw === undefined || raw === null) return undefined
    const n = Number(raw)
    return Number.isInteger(n) ? n : undefined
}

function equipCards(g: GeneralInstance): Card[] {
    return Object.values(g.equip ?? {}).filter((c): c is Card => !!c)
}

function handAndEquipCards(g: GeneralInstance): Card[] {
    return [...g.hand, ...equipCards(g)]
}

function detachAnyCard(state: GameState, owner: GeneralInstance, id: string): Card | undefined {
    const hi = owner.hand.findIndex(c => c.id === id)
    if (hi >= 0) return owner.hand.splice(hi, 1)[0]
    for (const slot of Object.values(EquipSlot)) {
        const eq = owner.equip[slot]
        if (eq?.id !== id) continue
        clearEquipSlot(state, owner, slot)
        triggerXiaoji(state, owner)
        triggerNishou(state, owner, eq)
        return eq
    }
    return undefined
}

function continuePrepIfIdle(state: GameState): void {
    if (state.turnPhase === TurnPhase.TURN_START && state.pendingResponseQueue.length === 0) {
        deps.continueFromPrepPhase(state)
    }
}

// ═════════════════════════════════════════════════════════════
// 牛辅 · 宵袭
// ═════════════════════════════════════════════════════════════

/** 出牌阶段开始时：锁定技，强制选择减 1 或 2 点体力上限 */
export function maybeNiufuXiaoxiActionStart(state: GameState, general: GeneralInstance): boolean {
    if (!general?.alive || !hasSkill(general, NIUFU_XIAOXI)) return false
    if (state.turnPhase !== TurnPhase.ACTION) return false
    if (general.maxHp <= 1) {
        addLog(state, `【${getGeneralName(general)}】【宵袭】体力上限已为1，无法再减`)
        return false
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: NIUFU_XIAOXI,
            skillName: '宵袭',
            description: '锁定技：减1或2点体力上限（至多减至1）',
            options: [
                { action: 'reduce1', label: '减1点体力上限' },
                { action: 'reduce2', label: '减2点体力上限（至多减至1）' },
            ],
            niufu_xiaoxi_stage: 'reduce',
        },
    })
    addLog(state, `【${getGeneralName(general)}】【宵袭】选择减少的体力上限`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, NIUFU_XIAOXI, ((state, general, pending, data) => {
    if (!general?.alive || !hasSkill(general, NIUFU_XIAOXI)) {
        state.pendingResponseQueue.shift()
        return
    }
    const action = readAction(data)
    const want = action === 'reduce1' ? 1 : action === 'reduce2' ? 2 : -1
    if (want < 0) return { error: '请选择减1或减2点体力上限' }
    state.pendingResponseQueue.shift()
    const delta = Math.min(want, Math.max(0, general.maxHp - 1))
    if (delta <= 0) {
        addLog(state, `【${getGeneralName(general)}】【宵袭】体力上限已为1，无法再减`)
        return
    }
    changeMaxHp(state, general, -delta)
    addLog(state, `【${getGeneralName(general)}】【宵袭】减${delta}点体力上限（${general.hp}/${general.maxHp}）`)
    if (!general.alive) return
    const selfIdx = indexOfGeneral(state, general)
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx
            && getAttackRange(general, g, state.generals).inRange)
        .map(({ i }) => i)
    if (cands.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【宵袭】攻击范围内没有其他角色`)
        return
    }
    askChooseTarget(state, general, `${NIUFU_XIAOXI}_target`, '宵袭',
        `选择一名你攻击范围内的其他角色（X=${delta}）`, cands, { niufu_xiaoxi_x: delta }, true)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${NIUFU_XIAOXI}_target`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as any
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    const idx = readTargetIndex(data)
    if (idx === undefined || !cands.includes(idx) || !state.generals[idx]?.alive || state.generals[idx] === general) {
        return { error: '请选择一名攻击范围内的其他角色' }
    }
    state.pendingResponseQueue.shift()
    if (!general?.alive) return
    const target = state.generals[idx]
    const x = Math.max(1, Number(ctx.niufu_xiaoxi_x ?? 1))
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${NIUFU_XIAOXI}_effect`,
            skillName: '宵袭',
            description: `选择对【${getGeneralName(target)}】的效果（X=${x}）`,
            options: [
                { action: 'gain', label: `获得其${x}张牌` },
                { action: 'slash', label: `视为对其使用${x}张【杀】` },
            ],
            niufu_xiaoxi_x: x,
            niufu_xiaoxi_target: idx,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${NIUFU_XIAOXI}_effect`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as any
    const action = readAction(data)
    if (action !== 'gain' && action !== 'slash') return { error: '请选择获得牌或视为使用【杀】' }
    state.pendingResponseQueue.shift()
    if (!general?.alive || !hasSkill(general, NIUFU_XIAOXI)) return
    const targetIdx = Number(ctx.niufu_xiaoxi_target ?? -1)
    const target = state.generals[targetIdx]
    const x = Math.max(1, Number(ctx.niufu_xiaoxi_x ?? 1))
    if (!target?.alive) {
        addLog(state, `【${getGeneralName(general)}】【宵袭】目标已离场`)
        return
    }
    if (action === 'gain') {
        const pool = handAndEquipCards(target)
        const expected = Math.min(x, pool.length)
        if (expected === 0) {
            addLog(state, `【${getGeneralName(general)}】【宵袭】【${getGeneralName(target)}】没有牌可获得`)
            return
        }
        askPickCard(state, general, `${NIUFU_XIAOXI}_gain`, '宵袭',
            `获得【${getGeneralName(target)}】${expected}张牌`, {
                count: expected,
                minCount: expected,
                mode: 'gain',
                candidateCardIds: pool.map(c => c.id),
                extra: {
                    allowEquip: true,
                    niufu_xiaoxi_target: targetIdx,
                    niufu_xiaoxi_pick_count: expected,
                },
                immediate: true,
            })
        return
    }
    if (action === 'slash') {
        const ownerIndex = indexOfGeneral(state, general)
        addLog(state, `【${getGeneralName(general)}】【宵袭】视为对【${getGeneralName(target)}】使用${x}张【杀】`)
        const res = engineDeps().useVirtualSlash(state, general, targetIdx, {
            label: '【宵袭】',
            noLimit: true,
            noRange: true,
            onCreated: (vc: any) => {
                ;(vc as any).niufuXiaoxi = { ownerIndex, targetIndex: targetIdx, remaining: x - 1 }
            },
        })
        if (res && 'error' in res) addLog(state, `【${getGeneralName(general)}】【宵袭】${res.error}`)
        return
    }
    return
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${NIUFU_XIAOXI}_gain`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as any
    const targetIdx = Number(ctx.niufu_xiaoxi_target ?? -1)
    const target = state.generals[targetIdx]
    if (!general?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    if (!target?.alive) {
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(general)}】【宵袭】目标已离场`)
        return
    }
    const pool = handAndEquipCards(target)
    const expected = Math.min(Number(ctx.niufu_xiaoxi_pick_count ?? ctx.niufu_xiaoxi_x ?? 1), pool.length)
    if (expected === 0) {
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(general)}】【宵袭】【${getGeneralName(target)}】没有牌可获得`)
        return
    }
    const ids = readIds(data)
    if (ids.length !== expected) return { error: `请选择${expected}张牌` }
    if (!ids.every(id => pool.some(c => c.id === id))) return { error: '请选择其手牌或装备区里的牌' }
    state.pendingResponseQueue.shift()
    const gained = ids.map(id => detachAnyCard(state, target, id)).filter((c): c is Card => !!c)
    general.hand.push(...gained)
    addLog(state, `【${getGeneralName(general)}】【宵袭】获得【${getGeneralName(target)}】的${gained.map(cardFullName).join('、')}`)
}) as ResponseHandler)

registerSlashSettledHook((state, card) => {
    const info = (card as any).niufuXiaoxi as
        { ownerIndex: number; targetIndex: number; remaining: number } | undefined
    if (!info || info.remaining <= 0) return
    const owner = state.generals[info.ownerIndex]
    const target = state.generals[info.targetIndex]
    if (!owner?.alive || !target?.alive) return
    const res = engineDeps().useVirtualSlash(state, owner, info.targetIndex, {
        label: '【宵袭】',
        noLimit: true,
        noRange: true,
        onCreated: (vc: any) => {
            ;(vc as any).niufuXiaoxi = {
                ownerIndex: info.ownerIndex,
                targetIndex: info.targetIndex,
                remaining: info.remaining - 1,
            }
        },
    })
    if (res && 'error' in res) addLog(state, `【${getGeneralName(owner)}】【宵袭】${res.error}`)
})

// ═════════════════════════════════════════════════════════════
// 牛辅 · 熊扰
// ═════════════════════════════════════════════════════════════

/** 准备阶段：限定技，封印所有其他角色本回合的非锁定、非限定技能，并将体力上限增至 6 */
export function maybeNiufuXiongRaoPrep(state: GameState, general: GeneralInstance): boolean {
    if (!general?.alive || !hasSkill(general, NIUFU_XIONG_RAO)) return false
    if ((general.usedLimitedSkills ?? []).includes(NIUFU_XIONG_RAO)) return false
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: NIUFU_XIONG_RAO,
            skillName: '熊扰',
            description: '限定技：令所有其他角色本回合所有技能失效（锁定技、限定技除外），然后将体力上限增至6点并摸增加上限数张牌',
            options: [
                { action: 'confirm', label: '发动【熊扰】' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动限定技【熊扰】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, NIUFU_XIONG_RAO, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const action = readAction(data)
    if (action !== 'confirm' || !general?.alive || !hasSkill(general, NIUFU_XIONG_RAO)) {
        continuePrepIfIdle(state)
        return
    }
    if ((general.usedLimitedSkills ?? []).includes(NIUFU_XIONG_RAO)) {
        continuePrepIfIdle(state)
        return
    }
    general.usedLimitedSkills.push(NIUFU_XIONG_RAO)
    for (const g of state.generals) {
        if (g !== general && g.alive) g.xiongRaoBan = true
    }
    addLog(state, `【${getGeneralName(general)}】【熊扰】令所有其他角色本回合所有技能失效（锁定技、限定技除外）`)
    const before = general.maxHp
    const gain = Math.max(0, 6 - before)
    if (gain > 0) changeMaxHp(state, general, gain)
    let drawnCount = 0
    if (gain > 0) {
        const drawn = drawForGeneral(state, general, gain)
        general.hand.push(...drawn)
        drawnCount = drawn.length
    }
    addLog(state, `【${getGeneralName(general)}】【熊扰】体力上限增至${Math.max(before, 6)}点，摸${drawnCount}张牌`)
    continuePrepIfIdle(state)
}) as ResponseHandler)

/** 供测试断言直接导出 */
export { deps as niufuDeps }
