/**
 * 技能实现：杨奉（血途 / 威命）。
 *
 * 血途：转换技，出牌阶段限一次。
 *   阳：令一名角色回复 1 点体力；阴：令一名角色摸两张牌。
 *   使命成功后改为「出牌阶段每项限一次」：回复 / 摸牌两项各自独立记录本阶段是否已用；
 *   使命失败后改为「阳：回复自己 1 点体力并令一名角色弃置两张牌；阴：摸一张并对一名角色造成 1 点伤害」。
 *
 * 威命：使命技，出牌阶段开始时选择一名未被记录过的其他角色并记录。
 *   杀死未被记录过的角色 → 成功；被记录过的角色死亡 → 失败。
 *   使命结果确定后即改写血途形态，成功 / 失败不会再次触发。
 */
import { Card, GameState, GeneralInstance, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { currentPhaseKey, detachCardFromHandOrEquip, discardCardsOf, hasSkill, indexOfGeneral, recoverHp } from './base'
import { askChooseTarget, dealDamage, drawForGeneral } from './damage'
import { ownPickableIds, pushPickOwnCardAsk, takePickedCardIds } from './pick-card-ask'
import { registerDeathRecordedHook } from './dying-hooks'

export const YANGFENG_XUETU = 'yangfeng_xuetu'
export const YANGFENG_WEIMING = 'yangfeng_weiming'
const XUETU_TARGET = 'yangfeng_xuetu_target'
const XUETU_OPTION = 'yangfeng_xuetu_option'
const XUETU_DISCARD = 'yangfeng_xuetu_discard'
const WEIMING_TARGET = 'yangfeng_weiming_target'

function inOwnActionPhase(state: GameState, general: GeneralInstance): boolean {
    return state.turnPhase === TurnPhase.ACTION
        && state.activeGeneralIndex === indexOfGeneral(state, general)
}

function allAliveIndices(state: GameState): number[] {
    return state.generals.map((g, i) => (g.alive ? i : -1)).filter((i) => i >= 0)
}

function resetXuetuUsage(general: GeneralInstance): void {
    general.yangfengXuetuUsedPhaseKey = undefined
    general.yangfengXuetuHealPhaseKey = undefined
    general.yangfengXuetuDrawPhaseKey = undefined
    general.yangfengXuetuYang = true
}

/** 威命：出牌阶段开始时，选择一名尚未记录过的其他角色并记录 */
export function maybeYangfengWeimingStart(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, YANGFENG_WEIMING) || general.yangfengWeimingResult) return false
    const selfIdx = indexOfGeneral(state, general)
    const recorded = general.yangfengWeimingRecorded ?? []
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && !recorded.includes(i))
        .map(({ i }) => i)
    if (candidates.length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: WEIMING_TARGET,
            skillName: '威命',
            description: '选择一名未被记录过的其他角色，记录之',
            candidateIndices: candidates,
        },
    })
    addLog(state, `【${getGeneralName(general)}】【威命】选择一名未被记录过的其他角色记录`)
    return true
}

registerSkillHandler(YANGFENG_XUETU, (state, general) => {
    if (!inOwnActionPhase(state, general)) return { error: '只能在你的出牌阶段发动' }
    const phaseKey = currentPhaseKey(state)
    const result = general.yangfengWeimingResult
    if (result === 'success') {
        const healDone = general.yangfengXuetuHealPhaseKey === phaseKey
        const drawDone = general.yangfengXuetuDrawPhaseKey === phaseKey
        if (healDone && drawDone) return { error: '本阶段两项均已发动' }
        if (healDone) {
            askChooseTarget(state, general, XUETU_TARGET, '血途',
                '令一名角色摸两张牌', allAliveIndices(state),
                { yangfeng_xuetu_mode: 'draw' })
            addLog(state, `【${getGeneralName(general)}】【血途】摸牌项`)
            return
        }
        if (drawDone) {
            askChooseTarget(state, general, XUETU_TARGET, '血途',
                '令一名角色回复1点体力', allAliveIndices(state),
                { yangfeng_xuetu_mode: 'heal' })
            addLog(state, `【${getGeneralName(general)}】【血途】回复项`)
            return
        }
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: XUETU_OPTION, skillName: '血途',
                description: '选择一项：1.令一名角色回复1点体力；2.令一名角色摸两张牌',
                options: [
                    { action: 'heal', label: '令一名角色回复1点体力' },
                    { action: 'draw', label: '令一名角色摸两张牌' },
                ],
                yangfeng_xuetu_mode: 'heal',
            },
        })
        addLog(state, `【${getGeneralName(general)}】【血途】选择本阶段要执行的一项`)
        return
    }
    // 普通 / 使命失败形态：均为出牌阶段限一次
    const usedKey = general.yangfengXuetuUsedPhaseKey
    if (usedKey === phaseKey) return { error: '出牌阶段限一次' }
    const yang = general.yangfengXuetuYang ?? true
    general.yangfengXuetuUsedPhaseKey = phaseKey
    general.yangfengXuetuYang = !yang
    if (result === 'failure') {
        if (yang) {
            askChooseTarget(state, general, XUETU_TARGET, '血途',
                '令一名角色弃置两张牌（你回复1点体力）', allAliveIndices(state),
                { yangfeng_xuetu_mode: 'fail_yang' })
            addLog(state, `【${getGeneralName(general)}】【血途】失败·阳：回复1点体力，令一名角色弃置两张牌`)
            return
        }
        askChooseTarget(state, general, XUETU_TARGET, '血途',
            '对一名角色造成1点伤害（你摸一张牌）', allAliveIndices(state),
            { yangfeng_xuetu_mode: 'fail_yin' })
        addLog(state, `【${getGeneralName(general)}】【血途】失败·阴：摸一张牌，对一名角色造成1点伤害`)
        return
    }
    if (yang) {
        askChooseTarget(state, general, XUETU_TARGET, '血途',
            '令一名角色回复1点体力', allAliveIndices(state),
            { yangfeng_xuetu_mode: 'heal' })
        addLog(state, `【${getGeneralName(general)}】【血途】阳：令一名角色回复1点体力`)
        return
    }
    askChooseTarget(state, general, XUETU_TARGET, '血途',
        '令一名角色摸两张牌', allAliveIndices(state),
        { yangfeng_xuetu_mode: 'draw' })
    addLog(state, `【${getGeneralName(general)}】【血途】阴：令一名角色摸两张牌`)
})

/** 血途·使命成功：选择本阶段先执行哪一项 */
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, XUETU_OPTION, ((state, general, pending, data) => {
    const phaseKey = currentPhaseKey(state)
    const action = String(data.action ?? '')
    if (action !== 'heal' && action !== 'draw') return { error: '请选择一项' }
    if (action === 'heal' && general.yangfengXuetuHealPhaseKey === phaseKey) return { error: '回复项本阶段已发动' }
    if (action === 'draw' && general.yangfengXuetuDrawPhaseKey === phaseKey) return { error: '摸牌项本阶段已发动' }
    state.pendingResponseQueue.shift()
    askChooseTarget(state, general, XUETU_TARGET, '血途',
        action === 'heal' ? '令一名角色回复1点体力' : '令一名角色摸两张牌',
        allAliveIndices(state), { yangfeng_xuetu_mode: action })
    addLog(state, `【${getGeneralName(general)}】【血途】选择${action === 'heal' ? '回复' : '摸牌'}项`)
}) as ResponseHandler)

/** 血途：目标与效果结算 */
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, XUETU_TARGET, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, YANGFENG_XUETU)
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0]
        ?? (data.targetIndex as number | undefined)
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!target?.alive) return { error: '请选择一名存活的角色' }
    const mode = String(ctx.yangfeng_xuetu_mode ?? '')
    state.pendingResponseQueue.shift()
    const selfName = getGeneralName(general)
    const targetName = getGeneralName(target)
    if (mode === 'heal') {
        if (general.yangfengWeimingResult === 'success') general.yangfengXuetuHealPhaseKey = currentPhaseKey(state)
        const healed = recoverHp(state, target, 1)
        addLog(state, `【${selfName}】【血途】令【${targetName}】回复${healed}点体力`)
        return
    }
    if (mode === 'draw') {
        if (general.yangfengWeimingResult === 'success') general.yangfengXuetuDrawPhaseKey = currentPhaseKey(state)
        const drawn = drawForGeneral(state, target, 2)
        target.hand.push(...drawn)
        addLog(state, `【${selfName}】【血途】令【${targetName}】摸${drawn.length}张牌`)
        return
    }
    if (mode === 'fail_yang') {
        const healed = recoverHp(state, general, 1)
        const take = Math.min(2, ownPickableIds(target, true).length)
        if (take > 0) {
            pushPickOwnCardAsk(state, target, {
                skillId: XUETU_DISCARD,
                skillName: '血途',
                description: `弃置${take}张牌`,
                count: take,
                allowEquip: true,
                extraContext: { yangfeng_xuetu_owner_index: indexOfGeneral(state, general) },
            })
            return
        }
        addLog(state, `【${selfName}】【血途】回复${healed}点体力，令【${targetName}】弃置0张牌`)
        return
    }
    if (mode === 'fail_yin') {
        const drawn = drawForGeneral(state, general, 1)
        general.hand.push(...drawn)
        addLog(state, `【${selfName}】【血途】摸${drawn.length}张牌，对【${targetName}】造成1点伤害`)
        dealDamage(state, general, target, 1)
        return
    }
    return { error: '未知的血途选项' }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, XUETU_DISCARD, ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data, true)
    if ('error' in picked) return { error: picked.error }
    const ctx = skillPendingCtx(pending, YANGFENG_XUETU)
    const owner = state.generals[Number(ctx.yangfeng_xuetu_owner_index ?? -1)]
    const cards: Card[] = []
    for (const id of picked.ids) {
        const detached = detachCardFromHandOrEquip(state, general, id)
        if ('error' in detached) return { error: detached.error }
        cards.push(detached as Card)
    }
    state.pendingResponseQueue.shift()
    discardCardsOf(state, general, cards)
    addLog(state, `【${getGeneralName(owner)}】【血途】令【${getGeneralName(general)}】弃置${cards.length}张牌`)
}) as ResponseHandler)

/** 威命：记录选中的角色 */
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, WEIMING_TARGET, ((state, general, pending, data) => {
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0]
        ?? (data.targetIndex as number | undefined)
    const candidates = skillPendingCtx(pending, WEIMING_TARGET).candidateIndices ?? []
    if (targetIdx === undefined || !candidates.includes(targetIdx)) return { error: '请选择一名未被记录过的其他角色' }
    const target = state.generals[targetIdx]
    if (!target?.alive || target === general) return { error: '请选择一名未被记录过的其他角色' }
    const recorded = general.yangfengWeimingRecorded ?? []
    if (recorded.includes(targetIdx)) return { error: '该角色已被记录过' }
    state.pendingResponseQueue.shift()
    general.yangfengWeimingRecorded = [...recorded, targetIdx]
    addLog(state, `【${getGeneralName(general)}】【威命】记录【${getGeneralName(target)}】`)
}) as ResponseHandler)

// 威命使命结算：已记录角色死亡 → 失败；自己杀死未记录角色 → 成功
registerDeathRecordedHook(60, (state, dead, killer) => {
    const deadIdx = indexOfGeneral(state, dead)
    if (deadIdx < 0) return
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, YANGFENG_WEIMING) || owner.yangfengWeimingResult) continue
        const recorded = owner.yangfengWeimingRecorded ?? []
        if (recorded.includes(deadIdx)) {
            owner.yangfengWeimingResult = 'failure'
            resetXuetuUsage(owner)
            addLog(state, `【${getGeneralName(owner)}】【威命】使命失败：“血途”改为失败形态`)
            continue
        }
        if (killer === owner) {
            owner.yangfengWeimingResult = 'success'
            resetXuetuUsage(owner)
            addLog(state, `【${getGeneralName(owner)}】【威命】使命成功：“血途”改为每项限一次`)
        }
    }
})