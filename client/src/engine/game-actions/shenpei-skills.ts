/**
 * 审配 · 刚直 / 备战。
 *
 * 刚直是「伤害改为失去体力」，判定内联在 damage.ts 的 dealDamage 开头（不在本文件，
 * 否则本文件与 damage 互相引用）；这里只放备战。
 *
 * 备战是结束阶段的询问链：确认（失去1点体力）→ 选一名角色 → 将其手牌补至其体力上限
 * （至多5张），并给该角色打上「下个回合开始时手牌最多则只能指定自己」的标记。
 * 链尾要用 index.ts 注入的 advanceTurnGuarded 接回回合收尾。
 *
 * 依赖方向：只 import base / damage / skill-state，不 import index.ts。
 */
import { GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { hasSkill } from './base'
import { askChooseTarget, drawForGeneral, indexOfGeneral, loseHp } from './damage'
import { registerDamagePreHook, type DamagePreCtx } from './damage-pre-hooks'

let advanceTurnGuardedImpl: (state: GameState) => void = () => {}

export function initShenpeiSkills(deps: { advanceTurnGuarded: (state: GameState) => void }): void {
    advanceTurnGuardedImpl = deps.advanceTurnGuarded
}

const ctxOf = (pending: unknown): Record<string, any> =>
    (pending as { context: Record<string, any> }).context

/** 链尾接回回合收尾：队列里还有别的询问（濒死等）时让它们先跑 */
function resumeEndPhase(state: GameState): void {
    if (state.pendingResponseQueue.length > 0) return
    advanceTurnGuardedImpl(state)
}

/**
 * 刚直（审配）：其他角色对审配的伤害、审配对其他角色的伤害，均视为失去体力。
 *
 * 原为 `damage.ts` `dealDamage` 最前面的一段（在识预 / 绝围 / 椎锋之前），搬来后挂在
 * `damage-pre-hooks.ts` 的 `convert` stage。放在最前面的理由不变：
 * 它已经不是「伤害」，护甲 / 防具 / 防止伤害类效果都不再参与。
 */
registerDamagePreHook('convert', 10, (ctx: DamagePreCtx) => {
    const { state, attacker, target, amount } = ctx
    if (!attacker || attacker === target) return false
    if (!hasSkill(attacker, 'shenpei_gangzhi') && !hasSkill(target, 'shenpei_gangzhi')) return false
    addLog(state, `【${getGeneralName(target)}】【刚直】此伤害视为失去体力`)
    loseHp(state, target, amount.value)
    return true
})


/** 备战：结束阶段可失去1点体力，令一名角色将手牌补至其体力上限（至多5张） */
export function maybeShenpeiBeizhan(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'shenpei_beizhan')) return
    if (state.pendingResponseQueue.some((p) => ctxOf(p).skillId === 'shenpei_beizhan')) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'shenpei_beizhan', skillName: '备战',
            description: '失去1点体力，令一名角色将手牌补至其体力上限（至多5张）',
            options: [
                { action: 'confirm', label: '发动' },
                { action: 'decline', label: '不发动' },
            ],
            endPhaseSkill: true,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【备战】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'shenpei_beizhan', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action !== 'confirm') {
        resumeEndPhase(state)
        return
    }
    loseHp(state, general, 1)
    if (!general.alive) {
        resumeEndPhase(state)
        return
    }
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive)
        .map(({ i }) => i)
    askChooseTarget(state, general, 'shenpei_beizhan_target', '备战',
        '选择将手牌补至其体力上限的角色', candidates, { endPhaseSkill: true })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'shenpei_beizhan_target', ((state, general, pending, data) => {
    const ctx = ctxOf(pending)
    const idx = (data.targetIndex as number | undefined)
        ?? (data.targetIndices as number[] | undefined)?.[0]
    if (idx === undefined) return { error: '请选择一名角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标已阵亡' }
    state.pendingResponseQueue.shift()
    const limit = Math.min(5, target.maxHp)
    const need = Math.max(0, limit - target.hand.length)
    const drawn = need > 0 ? drawForGeneral(state, target, need) : []
    target.hand.push(...drawn)
    // 下个回合开始时手牌最多 → 该回合不能使用牌指定其他角色（与惴恐同一条限制）
    target.beizhanBy = indexOfGeneral(state, general)
    addLog(state, `【${getGeneralName(general)}】【备战】令【${getGeneralName(target)}】摸${drawn.length}张牌（手牌${target.hand.length}）`)
    if (ctx.endPhaseSkill) resumeEndPhase(state)
}) as ResponseHandler)

/**
 * 备战②：目标回合开始时，若其手牌数为全场最多，则其本回合不能使用牌指定其他角色为目标。
 * 在准备阶段起手处调用（此时手牌还没摸）。
 */
export function maybeShenpeiBeizhanTurnStart(state: GameState, general: GeneralInstance): void {
    if (general.beizhanBy === undefined) return
    general.beizhanBy = undefined
    if (!general.alive) return
    const alive = state.generals.filter((g) => g.alive)
    const maxHand = Math.max(0, ...alive.map((g) => g.hand.length))
    if (general.hand.length < maxHand) return
    general.useOnlySelfTurn = state.turnSerial ?? 0
    addLog(state, `【${getGeneralName(general)}】【备战】手牌数为全场最多，本回合不能使用牌指定其他角色为目标`)
}
