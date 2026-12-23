/**
 * 技能实现：族王沈。
 *
 * 岸然：出牌阶段开始时、或受到伤害后可以发动。第 n 次发动 X = n（至多 4）：
 *   ①自己摸 X 张；②令至多 X 名角色各摸一张。以「岸然」摸到的牌打上 anranBlockTurn，
 *   本回合内不能使用（「使用的下一张牌不能为岸然牌」按「本回合不能用这几张」落地）。
 *   选项②的「至多 X 名角色」由发动者自己选（`SKILL_CHOOSE_TARGET` 多选，至多 X 名）。
 * 告变：锁定技，其他角色的回合结束时，若本回合仅有一名角色受到过伤害，
 *   该角色选择：使用本回合进入弃牌堆的一张【杀】（目标由该角色自己选），
 *   或失去 1 点体力。
 * 中流：宗族技，锁定技。使用手牌后，若这张牌不是同族角色给你的（按「自己手牌」简化判定），
 *   你武将牌上的技能视为未发动过——清空本回合的技能发动记录与岸然的阶段键。
 */
import { BasicCardName, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { askChooseTarget, drawForGeneral, loseHp } from './damage'
import { hasSkill, indexOfGeneral, sameClan } from './base'
import { noteSkillUsesReset } from '../rule-reconciler'

export interface WangchenZuSkillDeps {
    /** 告变：受伤角色使用那张【杀】（由 index.ts 注入 useVirtualSlash） */
    useVirtualSlash: (
        state: GameState,
        source: GeneralInstance,
        targetIndex: number,
        opts?: Record<string, unknown>,
    ) => { error: string } | void
    /** 岸然：询问结束后把出牌阶段开始链续上 */
    resumeActionPhase: (state: GameState, general: GeneralInstance) => void
}

let deps: WangchenZuSkillDeps
export function initWangchenZuSkills(d: WangchenZuSkillDeps): void {
    deps = d
}

/** 岸然的 X：已发动次数 + 1，至多 4 */
export function anranX(owner: GeneralInstance): number {
    return Math.min(4, (owner.anranCount ?? 0) + 1)
}

/**
 * 岸然的「何时问过」键：按回合 + 场景记，不能用 currentPhaseKey——
 * beginActionPhase 每续接一次都会把 actionPhaseSerial +1，键一变就会无限重问。
 */
function anranKey(state: GameState, kind: 'start' | 'damage'): string {
    return `anran-${state.turnSerial ?? 0}-${kind}`
}

function markAnran(state: GameState, general: GeneralInstance, cards: { id: string }[]): void {
    for (const drawn of cards) {
        const card = general.hand.find(c => c.id === drawn.id)
        if (card) card.anranBlockTurn = state.turnSerial
    }
}

/** 岸然：出牌阶段开始时（自己） */
export function maybeWangchenAnranStart(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'wangchen_zu_anran')) return false
    const key = anranKey(state, 'start')
    if (general.anranPhaseKey === key) return false
    general.anranPhaseKey = key
    const x = anranX(general)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'wangchen_zu_anran',
            skillName: '岸然',
            wangchen_zu_anran_kind: 'start',
            description: `岸然（第${x}次）：①你摸${x}张牌；②令至多${x}名角色各摸一张牌（以此法摸到的牌本回合不能使用）`,
            options: [
                { action: 'anran_self', label: `自己摸${x}张` },
                { action: 'anran_team', label: `令至多${x}名角色各摸一张` },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【岸然】（第${x}次）`)
    return true
}

/** 岸然：受到伤害后（由 damage-triggers 调用；同一阶段不重复问） */
export function maybeWangchenAnranDamage(state: GameState, target: GeneralInstance): void {
    if (!target.alive || !hasSkill(target, 'wangchen_zu_anran')) return
    const key = anranKey(state, 'damage')
    if (target.anranPhaseKey === key) return
    target.anranPhaseKey = key
    const x = anranX(target)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: 'wangchen_zu_anran',
            skillName: '岸然',
            wangchen_zu_anran_kind: 'damage',
            description: `岸然（第${x}次）：①你摸${x}张牌；②令至多${x}名角色各摸一张牌（以此法摸到的牌本回合不能使用）`,
            options: [
                { action: 'anran_self', label: `自己摸${x}张` },
                { action: 'anran_team', label: `令至多${x}名角色各摸一张` },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【岸然】（第${x}次）`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wangchen_zu_anran', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'wangchen_zu_anran')
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? 'decline')
    // 只有「出牌阶段开始时」的询问结算完才把出牌阶段续上；
    // 「受到伤害后」的询问发生在别人的回合/结束阶段，续出牌阶段会让回合流程重跑（seed 1004 的卡死）。
    const kind = ctx.wangchen_zu_anran_kind ?? 'start'
    if (action === 'decline') {
        if (kind === 'start') deps.resumeActionPhase(state, general)
        return
    }
    const x = anranX(general)
    general.anranCount = (general.anranCount ?? 0) + 1
    if (action === 'anran_self' || action === 'anran_team') {
        if (action === 'anran_self') {
            const drawn = drawForGeneral(state, general, x)
            general.hand.push(...drawn)
            markAnran(state, general, drawn)
            addLog(state, `【${getGeneralName(general)}】【岸然】摸${drawn.length}张牌`)
        } else {
            // 由发动者自己选至多 X 名角色（多选面板）
            const candidates = state.generals
                .map((g, i) => ({ g, i }))
                .filter(({ g }) => g.alive)
                .map(({ i }) => i)
            askChooseTarget(state, general, 'wangchen_zu_anran_target', '岸然',
                `选择至多${x}名角色各摸一张牌`, candidates, {
                    multi: true,
                    maxPicks: Math.min(x, candidates.length),
                    mandatory: true,
                    wangchen_zu_anran_kind: kind,
                })
            return
        }
    }
    if (kind === 'start') deps.resumeActionPhase(state, general)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'wangchen_zu_anran_target', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'wangchen_zu_anran')
    const allowed = ctx.candidateIndices ?? []
    const maxPicks = Math.max(1, Number(pendingCtx(pending).maxPicks ?? 1))
    const picks = [...new Set(((data.targetIndices as number[] | undefined)
        ?? (data.targetIndex !== undefined ? [data.targetIndex as number] : [])))]
        .filter(i => allowed.includes(i))
    if (picks.length === 0) return { error: '请至少选择一名角色' }
    if (picks.length > maxPicks) return { error: `至多选择${maxPicks}名角色` }
    state.pendingResponseQueue.shift()
    let total = 0
    for (const idx of picks) {
        const g = state.generals[idx]
        if (!g?.alive) continue
        const drawn = drawForGeneral(state, g, 1)
        g.hand.push(...drawn)
        markAnran(state, g, drawn)
        total += drawn.length
    }
    addLog(state, `【${getGeneralName(general)}】【岸然】令${picks.length}名角色各摸一张（共${total}张）`)
    if ((ctx.wangchen_zu_anran_kind ?? 'start') === 'start') deps.resumeActionPhase(state, general)
}) as ResponseHandler)

/** 告变：其他角色的回合结束时（由 turn-finish 调用） */
export function maybeWangchenGaobian(state: GameState, endingGeneral: GeneralInstance): boolean {
    const owner = state.generals.find(g => g.alive && hasSkill(g, 'wangchen_zu_gaobian'))
    if (!owner || owner === endingGeneral) return false
    const damaged = state.generals.filter(g => (g.damageTakenThisTurn ?? 0) > 0)
    if (damaged.length !== 1) return false
    const victim = damaged[0]
    if (!victim.alive) return false
    const slash = state.discard.find(c => c.name === BasicCardName.ATTACK
        && c.discardTurn === state.turnSerial)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, victim),
        context: {
            skillId: 'wangchen_zu_gaobian',
            skillName: '告变',
            description: '本回合仅你受到过伤害：使用本回合进入弃牌堆的一张【杀】，或失去1点体力',
            // 锁定技 + 二选一：没有"不发动"，界面不该给「放弃」
            mandatory: true,
            options: [
                ...(slash ? [{ action: 'gaobian_slash', label: `使用【杀】（${slash.id}）` }] : []),
                { action: 'gaobian_lose_hp', label: '失去1点体力' },
            ],
            wangchen_zu_gaobian_slashId: slash?.id,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】发动【告变】，令【${getGeneralName(victim)}】选择`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wangchen_zu_gaobian', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'wangchen_zu_gaobian')
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    if (action === 'gaobian_slash') {
        const slashId = ctx.wangchen_zu_gaobian_slashId
        const slash = state.discard.find(c => c.id === slashId)
        if (!slash) {
            loseHp(state, general, 1)
            return
        }
        // 目标由该角色自己选（攻击范围内的其他存活角色；没有合法目标时改为失去体力）
        const candidates = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, general)
                && getAttackRange(general, g, state.generals).inRange)
            .map(({ i }) => i)
        if (candidates.length === 0) {
            loseHp(state, general, 1)
            return
        }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'wangchen_zu_gaobian_target',
                skillName: '告变',
                description: '选择本回合进入弃牌堆的【杀】的目标',
                candidateIndices: candidates,
                mandatory: true,
                wangchen_zu_gaobian_slashId: slashId,
            },
        })
        return
    }
    loseHp(state, general, 1)
    addLog(state, `【告变】${getGeneralName(general)}失去1点体力`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'wangchen_zu_gaobian_target', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'wangchen_zu_gaobian')
    const allowed = ctx.candidateIndices ?? []
    const idx = data.targetIndex as number | undefined
    if (idx === undefined || !allowed.includes(idx)) return { error: '请选择一名合法目标' }
    const slashId = ctx.wangchen_zu_gaobian_slashId
    const slash = state.discard.find(c => c.id === slashId)
    if (!slash) {
        state.pendingResponseQueue.shift()
        loseHp(state, general, 1)
        return
    }
    state.pendingResponseQueue.shift()
    const outcome = deps.useVirtualSlash(state, general, idx, { label: '告变', cardName: BasicCardName.ATTACK })
    if (outcome && 'error' in outcome) {
        addLog(state, `【告变】使用【杀】未成立：${outcome.error}`)
    } else {
        addLog(state, `【告变】${getGeneralName(general)}使用本回合进入弃牌堆的【杀】`)
    }
}) as ResponseHandler)

/** 中流：使用一张手牌后，武将牌上的技能视为未发动过 */
export function maybeWangchenZhongliu(state: GameState, general: GeneralInstance, card: { id: string }): void {
    if (!general.alive || !hasSkill(general, 'wangchen_zu_zhongliu')) return
    // 「不为同族角色的手牌」：引擎里没有可靠的牌来源记录，按「自己手牌」简化——
    // 自己手里的牌必然不是同族角色给的（同族给牌会被移到手牌并留下来源标记）。
    const fromClan = state.generals.some(g => g !== general && g.alive
        && sameClan(g, general) && g.hand.some(c => c.id === card.id))
    if (fromClan) return
    general.skillsUsedThisTurn = []
    noteSkillUsesReset(state, general, '*')
    general.anranPhaseKey = undefined
    addLog(state, `【${getGeneralName(general)}】【中流】武将牌上的技能视为未发动过`)
}
