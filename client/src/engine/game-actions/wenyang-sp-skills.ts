/**
 * 技能实现：SP文鸯。
 *
 * 覆阵：准备阶段，你可以失去 1 点体力，视为使用一张无距离限制的雷【杀】；
 * 此【杀】可以额外指定至多两名目标（合计至多 3 个），然后你秘密选择其中一名目标。
 * 此【杀】结算结束后：你摸「造成过伤害的目标数」张牌；若未对秘密选择的角色造成伤害，
 * 你视为对所有目标再使用一张雷【杀】（只追加一次）。
 *
 * 多目标【杀】直接走 handleBasicCard 的统一结算（注入的 `useVirtualSlashMulti`），
 * 与方天画戟 / 誓仇同一条路径：每个目标的闪避、防具、伤害加成都照原样生效；
 * `noteSlashTargetResolved` 在所有目标结算完后回调 `maybeFuzhenResolved`。
 * 目标选择用 SKILL_CHOOSE_TARGET 的 multi / maxPicks 形态（前端已有通用面板），
 * 秘密选择是第二次询问，日志里不写具体选了谁。
 */
import { BasicCardName, Card, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { skillPendingCtx } from '../pending-context'
import { askChooseTarget, drawForGeneral, loseHp } from './damage'
import { hasSkill, indexOfGeneral } from './base'
import { registerDamageAftershock } from './damage-aftershock'

export interface WenyangSpSkillDeps {
    /** 多目标虚拟【杀】：目标列表整体交给【杀】的统一结算 */
    useVirtualSlashMulti: (
        state: GameState,
        source: GeneralInstance,
        targetIndices: number[],
        opts?: {
            label?: string
            nature?: 'normal' | 'fire' | 'thunder'
            onCreated?: (card: Card) => void
        },
    ) => { error: string } | void
}

let deps: WenyangSpSkillDeps
export function initWenyangSpSkills(d: WenyangSpSkillDeps): void {
    deps = d
}

// ─────────────────────────────────────────────────────────────
// 覆阵
// ─────────────────────────────────────────────────────────────

/** 覆阵：准备阶段询问是否发动 */
export function maybeWenyangSpFuzhen(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'wenyang_sp_fuzhen')) return false
    if (general.hp <= 0) return false
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, general))
        .map(({ i }) => i)
    if (candidates.length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'wenyang_sp_fuzhen',
            skillName: '覆阵',
            description: '失去1点体力，视为使用一张无距离限制的雷【杀】（可额外指定至多两名目标）？',
            wenyang_sp_fuzhen_candidates: candidates,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【覆阵】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wenyang_sp_fuzhen', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'wenyang_sp_fuzhen')
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const candidates = ctx.wenyang_sp_fuzhen_candidates ?? []
    if (!general.alive || candidates.length === 0) return
    askChooseTarget(state, general, 'wenyang_sp_fuzhen_target', '覆阵',
        '选择【杀】的目标（至多3名，无距离限制）', candidates,
        { multi: true, maxPicks: Math.min(3, candidates.length), mandatory: true })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'wenyang_sp_fuzhen_target', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'wenyang_sp_fuzhen')
    const candidates = ctx.candidateIndices ?? []
    const raw = (data.targetIndices as number[] | undefined)
        ?? (data.targetIndex !== undefined ? [data.targetIndex as number] : [])
    const picks = [...new Set(raw)].filter(i => candidates.includes(i)).slice(0, 3)
    if (picks.length === 0) return { error: '请至少选择一名目标' }
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    // 秘密选择：公开日志只写“秘密选择了一名目标”，选了谁只有使用者知道
    askChooseTarget(state, general, 'wenyang_sp_fuzhen_secret', '覆阵',
        '秘密选择其中一名目标：若此【杀】未对其造成伤害，你对所有目标再使用一张雷【杀】',
        picks, { mandatory: true, wenyang_sp_fuzhen_picks: picks })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'wenyang_sp_fuzhen_secret', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'wenyang_sp_fuzhen')
    const picks = ctx.wenyang_sp_fuzhen_picks ?? []
    if (picks.length === 0) {
        state.pendingResponseQueue.shift()
        return
    }
    const raw = (data.targetIndices as number[] | undefined)
        ?? (data.targetIndex !== undefined ? [data.targetIndex as number] : [])
    const secret = raw.find(i => picks.includes(i)) ?? picks[0]
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    addLog(state, `【${getGeneralName(general)}】【覆阵】秘密选择了一名目标`)
    loseHp(state, general, 1)
    // 失去体力进濒死时，这次【杀】就此作废（濒死结算优先）
    if (!general.alive || general.hp <= 0) return
    const res = deps.useVirtualSlashMulti(state, general, picks, {
        label: '（覆阵）',
        nature: 'thunder',
        onCreated: (card) => {
            card.fuzhenOwnerIndex = indexOfGeneral(state, general)
            card.fuzhenTargets = picks
            card.fuzhenSecretTarget = secret
            card.fuzhenDamaged = []
        },
    })
    if (res && res.error) addLog(state, `【${getGeneralName(general)}】【覆阵】的【杀】未能使用：${res.error}`)
}) as ResponseHandler)

/** 覆阵：此【杀】全部目标结算完毕后的收尾（由 index.ts 的结算收尾钩子调用） */
export function maybeFuzhenResolved(state: GameState, card: Card | undefined): void {
    if (!card || card.fuzhenOwnerIndex === undefined) return
    const ownerIdx = card.fuzhenOwnerIndex
    const damaged = card.fuzhenDamaged ?? []
    const secret = card.fuzhenSecretTarget
    const targets = card.fuzhenTargets ?? []
    delete card.fuzhenOwnerIndex
    delete card.fuzhenTargets
    delete card.fuzhenSecretTarget
    delete card.fuzhenDamaged
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    if (damaged.length > 0) {
        const drawn = drawForGeneral(state, owner, damaged.length)
        owner.hand.push(...drawn)
        addLog(state, `【${getGeneralName(owner)}】【覆阵】对${damaged.length}名角色造成过伤害，摸${drawn.length}张牌`)
    }
    if (secret !== undefined && !damaged.includes(secret)) {
        const remain = targets.filter(i => state.generals[i]?.alive)
        if (remain.length === 0) return
        addLog(state, `【${getGeneralName(owner)}】【覆阵】未对秘密目标造成伤害，视为对所有目标再使用一张雷【杀】`)
        deps.useVirtualSlashMulti(state, owner, remain, { label: '（覆阵）', nature: 'thunder' })
    }
}

// 覆阵（SP文鸯）：记录此【杀】对哪些目标造成过伤害（摸牌数与“秘密目标是否受伤”都用它）
registerDamageAftershock('afterDamageCard', 10, ({ state, target, amount, card }) => {
    if (!card?.fuzhenTargets || amount <= 0) return
    const idx = indexOfGeneral(state, target)
    if (!(card.fuzhenDamaged ?? []).includes(idx)) {
        card.fuzhenDamaged = [...(card.fuzhenDamaged ?? []), idx]
    }
})