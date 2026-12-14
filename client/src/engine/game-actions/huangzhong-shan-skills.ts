/**
 * 闪黄忠：摧锋 / 登难 / 献馘。
 *
 * 摧锋——限定技，出牌阶段，视为使用一张唯一目标的伤害牌（无距离、无次数限制）。
 *   牌名池取「【杀】/【决斗】/【火攻】」：唯一目标的伤害类普通锦囊只有【决斗】与【火攻】
 *   （南蛮/万箭是多目标，铁索是属性传导不算伤害牌）。【杀】走 `useVirtualSlash(noRange,noLimit)`，
 *   其余走 `executeVirtualTrick`。每局一次：用完记进 `usedLimitedSkills`。
 *
 * 登难——限定技，出牌阶段，视为使用一张非伤害类普通锦囊。
 *   牌名池取「无中生有 / 过河拆桥 / 顺手牵羊 / 桃园结义 / 五谷丰登」，需要目标的两种用
 *   `trickTargetIndices` 过滤（顺手牵羊距离 1、拆桥要求目标有牌），没目标就不给这个选项。
 *
 * 献馘——锁定技，回合结束时两条重置：
 *   ① 本回合未造成伤害，或造成的伤害值大于 1 → 重置【摧锋】（`damageDealtThisTurn` 是引擎口径，
 *      每回合开始归零）；
 *   ② 【登难】指定过的目标若都已受到过伤害 → 重置【登难】。目标的受伤记录挂在黄忠自己身上
 *      （`dennanTargets` / `dennanHit`），由 `afterDamageAliveAsk` 补记，回合结束时清空。
 */
import {
    BasicCardName, CardSuit, GameState, GeneralInstance, ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { registerDamageAftershock } from './damage-aftershock'
import { indexOfGeneral, hasSkill } from './base'
import { askChooseTarget, dealDamage } from './damage'
import { engineDeps, othersAlive } from './generals-shared'

export const CUIZHONG = 'huangzhong_shan_cuifeng'
export const DENNAN = 'huangzhong_shan_dennan'
export const XIANGUO = 'huangzhong_shan_xianguo'

/** 摧锋可以视为使用的三张唯一目标伤害牌 */
const CUIZHONG_NAMES: TrickCardName[] = [
    TrickCardName.DUEL, TrickCardName.FIRE_ATTACK,
]

/** 登难可以视为使用的非伤害类普通锦囊（needTarget 决定是否要先选目标） */
const DENNAN_TRICKS: { name: TrickCardName; label: string; needTarget: boolean }[] = [
    { name: TrickCardName.DRAW_TWO, label: '无中生有', needTarget: false },
    { name: TrickCardName.DISMANTLE, label: '过河拆桥', needTarget: true },
    { name: TrickCardName.STEAL, label: '顺手牵羊', needTarget: true },
    { name: TrickCardName.PEACH_GARDEN, label: '桃园结义', needTarget: false },
    { name: TrickCardName.HARVEST, label: '五谷丰登', needTarget: false },
]

function limitedUsed(general: GeneralInstance, id: string): boolean {
    return (general.usedLimitedSkills ?? []).includes(id)
}

function markLimited(general: GeneralInstance, id: string): void {
    general.usedLimitedSkills = [...(general.usedLimitedSkills ?? []), id]
}

function resetLimited(general: GeneralInstance, id: string): void {
    general.usedLimitedSkills = (general.usedLimitedSkills ?? []).filter((s) => s !== id)
}

function trickLabel(name: TrickCardName): string {
    return DENNAN_TRICKS.find((t) => t.name === name)?.label ?? String(name)
}

// ── 摧锋 ────────────────────────────────────────────────────

registerSkillHandler(CUIZHONG, ((state, general) => {
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    if (!hasSkill(general, CUIZHONG)) return { error: '没有这个技能' }
    if (limitedUsed(general, CUIZHONG)) return { error: '【摧锋】本局已发动过' }
    const cands = othersAlive(state, general).map((g) => indexOfGeneral(state, g))
    if (cands.length === 0) return { error: '没有其他角色' }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: CUIZHONG,
            skillName: '摧锋',
            description: '限定技：视为使用一张唯一目标的伤害牌（无距离、无次数限制）',
            options: [
                { action: `cuifeng:${TrickCardName.DUEL}`, label: '视为使用【决斗】' },
                { action: `cuifeng:${BasicCardName.ATTACK}`, label: '视为使用【杀】' },
                { action: `cuifeng:${TrickCardName.FIRE_ATTACK}`, label: '视为使用【火攻】' },
            ],
            cuifengCands: cands,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【摧锋】`)
}) as SkillHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CUIZHONG, ((state, general, pending, data) => {
    const action = String(data.action ?? '')
    state.pendingResponseQueue.shift()
    if (!action.startsWith('cuifeng:')) return
    const name = action.slice('cuifeng:'.length)
    const ctx = pendingCtx(pending)
    const all = ((ctx as any).cuifengCands as number[] | undefined) ?? []
    const cands = name === String(TrickCardName.FIRE_ATTACK)
        ? all.filter((i) => (state.generals[i]?.hand.length ?? 0) > 0)
        : all
    if (cands.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【摧锋】没有合法目标，本次不发动`)
        return
    }
    general.cuifengPick = name
    askChooseTarget(state, general, `${CUIZHONG}_target`, '摧锋',
        `视为使用【${name === String(BasicCardName.ATTACK) ? '杀' : name}】，选择目标`, cands)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${CUIZHONG}_target`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cands = ((ctx as any).candidateIndices as number[] | undefined) ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的目标' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    const pick = general.cuifengPick
    general.cuifengPick = undefined
    markLimited(general, CUIZHONG)
    addLog(state, `【${getGeneralName(general)}】【摧锋】视为对【${getGeneralName(target)}】使用`
        + `${pick === String(BasicCardName.ATTACK) ? '一张【杀】' : `【${pick}】`}`)
    if (pick === String(BasicCardName.ATTACK)) {
        const res = engineDeps().useVirtualSlash(state, general, idx, {
            noRange: true, noLimit: true, label: '摧锋',
        })
        if (res && 'error' in res) addLog(state, `【${getGeneralName(general)}】【摧锋】${res.error}`)
        return
    }
    engineDeps().executeVirtualTrick(state, general, pick as TrickCardName, CardSuit.SPADE, 1, [idx], true)
}) as ResponseHandler)

// ── 登难 ────────────────────────────────────────────────────

function dennanOptions(state: GameState, general: GeneralInstance): { action: string; label: string }[] {
    return DENNAN_TRICKS
        .filter((t) => !t.needTarget || engineDeps().trickTargetIndices(state, general, t.name).length > 0)
        .map((t) => ({ action: `dennan:${t.name}`, label: `视为使用【${t.label}】` }))
}

registerSkillHandler(DENNAN, ((state, general) => {
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    if (!hasSkill(general, DENNAN)) return { error: '没有这个技能' }
    if (limitedUsed(general, DENNAN)) return { error: '【登难】本局已发动过' }
    const options = dennanOptions(state, general)
    if (options.length === 0) return { error: '没有可视为使用的锦囊' }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: DENNAN,
            skillName: '登难',
            description: '限定技：视为使用一张非伤害类普通锦囊牌',
            options,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【登难】`)
}) as SkillHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, DENNAN, ((state, general, pending, data) => {
    const action = String(data.action ?? '')
    state.pendingResponseQueue.shift()
    if (!action.startsWith('dennan:')) return
    const name = action.slice('dennan:'.length) as TrickCardName
    const entry = DENNAN_TRICKS.find((t) => t.name === name)
    if (!entry) return { error: '没有这个锦囊' }
    general.dennanPick = name
    if (!entry.needTarget) {
        resolveDennan(state, general, undefined)
        return
    }
    const cands = engineDeps().trickTargetIndices(state, general, name)
    if (cands.length === 0) {
        general.dennanPick = undefined
        return { error: '没有合法的锦囊目标' }
    }
    askChooseTarget(state, general, `${DENNAN}_target`, '登难', `【${entry.label}】的目标`, cands)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${DENNAN}_target`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cands = ((ctx as any).candidateIndices as number[] | undefined) ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的目标' }
    state.pendingResponseQueue.shift()
    resolveDennan(state, general, idx)
}) as ResponseHandler)

function resolveDennan(state: GameState, general: GeneralInstance, targetIndex: number | undefined): void {
    const name = general.dennanPick as TrickCardName | undefined
    general.dennanPick = undefined
    if (!name) return
    markLimited(general, DENNAN)
    const label = trickLabel(name)
    if (targetIndex === undefined) {
        addLog(state, `【${getGeneralName(general)}】【登难】视为使用【${label}】`)
    } else {
        const target = state.generals[targetIndex]
        addLog(state, `【${getGeneralName(general)}】【登难】视为对【${getGeneralName(target)}】使用【${label}】`)
        general.dennanTargets = [...(general.dennanTargets ?? []), targetIndex]
        general.dennanHit = general.dennanHit ?? []
    }
    engineDeps().executeVirtualTrick(state, general, name, CardSuit.SPADE, 1,
        targetIndex === undefined ? [] : [targetIndex], false)
}

/** 登难目标受伤记账：把命中记到发动者身上（献馘的重置条件用） */
registerDamageAftershock('afterDamageAliveAsk', 46, ({ state, target }) => {
    const idx = indexOfGeneral(state, target)
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, XIANGUO)) continue
        if (!(g.dennanTargets ?? []).includes(idx)) continue
        if (!(g.dennanHit ?? []).includes(idx)) g.dennanHit = [...(g.dennanHit ?? []), idx]
    }
})

// ── 献馘 ────────────────────────────────────────────────────

/** 结束阶段：按本回合的伤害量与登难目标的受伤情况重置两个限定技 */
export function maybeXianguoEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, XIANGUO)) return
    const dealt = general.damageDealtThisTurn ?? 0
    if (dealt === 0 || dealt > 1) {
        if (limitedUsed(general, CUIZHONG)) {
            resetLimited(general, CUIZHONG)
            addLog(state, `【${getGeneralName(general)}】【献馘】本回合造成伤害${dealt}点，重置【摧锋】`)
        }
    }
    const targets = general.dennanTargets ?? []
    const hit = general.dennanHit ?? []
    if (targets.length > 0 && targets.every((i) => hit.includes(i))) {
        if (limitedUsed(general, DENNAN)) {
            resetLimited(general, DENNAN)
            addLog(state, `【${getGeneralName(general)}】【献馘】登难目标均已受伤，重置【登难】`)
        }
    }
    general.dennanTargets = []
    general.dennanHit = []
}

/** 与摧锋/登难共用的“本局已用”判断，供 AI 报价复用 */
export function huangzhongShanLimitedUsed(general: GeneralInstance, id: string): boolean {
    return limitedUsed(general, id)
}

/** 供断言使用：摧锋可选的伤害牌名 */
export function cuizhongNames(): TrickCardName[] {
    return [...CUIZHONG_NAMES, TrickCardName.FIRE_ATTACK]
}

/** 供断言使用：登难可选的锦囊名 */
export function dennanNames(): TrickCardName[] {
    return DENNAN_TRICKS.map((t) => t.name)
}
