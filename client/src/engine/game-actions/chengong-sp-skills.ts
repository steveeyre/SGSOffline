import { enterDiscardPile } from './card-loss-hooks'
/**
 * SP陈宫（乱斗池）：狭策 / 莽伏。
 *
 * 狭策：准备阶段，令一名角色于其下个出牌阶段仅能使用一张手牌，且此牌额外结算两次。
 *   - 选定后在目标身上挂 xiaceAwait，目标下个回合开始时装成 xiaceTurn（= 那一次的 turnSerial）；
 *   - 出牌阶段内的手牌使用由 card-use.ts 卡住（第二张起报错）；
 *   - 唯一那张手牌在 index.ts 的 dispatchCardUse 里额外结算两次。
 *
 * 莽伏：其他角色准备阶段，获得其至多两张手牌并发动等量次“设伏”（设伏在 shefu.ts）。
 *
 * 依赖方向：只用状态位与询问，不 import index.ts。
 */
import { registerHandCardGate } from './legal-gates'
import { BasicCardName, Card, CardCategory, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { randomInt } from '../rng'
import { registerSkillResponse } from '../skill-registry'
import { hasSkill, indexOfGeneral } from './base'
import { askShefuPlace } from './shefu'

/** 狭策是否已经生效于本回合的出牌阶段 */
function xiaceActive(state: GameState, general: GeneralInstance): boolean {
    return general.xiaceTurn !== undefined && general.xiaceTurn === state.turnSerial
}

/**
 * 狭策的限制：本阶段只能使用一张手牌。
 * 返回错误串表示这次用牌被挡下；返回 undefined 表示可以继续。
 */
export function xiaceHandCardBlocked(
    state: GameState,
    general: GeneralInstance,
    card: Card,
): string | undefined {
    if (!xiaceActive(state, general)) return undefined
    const usedId = general.xiaceCardId
    if (usedId === undefined) return undefined
    if (usedId === card.id) return undefined
    return '【狭策】：本阶段只能使用一张手牌'
}

registerHandCardGate('xiace', xiaceHandCardBlocked)

/** 记下本阶段用过的那一张手牌；之后重复使用同一张牌不再改动 */
export function noteXiaceHandCardUsed(
    state: GameState,
    general: GeneralInstance,
    card: Card,
): void {
    if (!xiaceActive(state, general)) return
    if (general.xiaceCardId !== undefined) return
    general.xiaceCardId = card.id
    addLog(state, `【${getGeneralName(general)}】受【狭策】限制，本阶段只能使用一张手牌`)
}

/**
 * 这张牌需要额外结算几次（狭策：两次）。
 * 只对有实际结算内容的牌生效：杀系 / 桃 / 锦囊；酒、装备没有可重复的结算。
 */
export function xiaceExtraTimes(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    extra?: Record<string, unknown>,
): number {
    if (extra?.__xiaceRepeat) return 0
    if (!xiaceActive(state, general)) return 0
    if (general.xiaceCardId !== card.id) return 0
    // 酒没有可重复的结算内容；装备牌已经进入装备区，也不再重复结算
    if (card.category === CardCategory.BASIC) return card.name === BasicCardName.WINE ? 0 : 2
    return card.category === CardCategory.TRICK ? 2 : 0
}

/** 狭策（准备阶段）：令一名角色于其下个出牌阶段只能使用一张手牌，且该牌额外结算两次 */
export function maybeChengongSpXiace(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'chengong_sp_xiace')) return false
    if (general.xiaceTurn === state.turnSerial) return false
    if (general.skillsUsedThisTurn.includes('chengong_sp_xiace')) return false
    const selfIdx = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive)
        .map(({ idx }) => idx)
    if (candidates.length === 0) return false
    general.skillsUsedThisTurn.push('chengong_sp_xiace')
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'chengong_sp_xiace', skillName: '狭策',
            description: '令一名角色（可以是自己）于其下个出牌阶段只能使用一张手牌，且该牌额外结算两次',
            candidateIndices: candidates,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【狭策】`)
    return true
}

// ────────────────────────────────────────────────────────────
// 莽伏（SP陈宫）
// 其他角色准备阶段，你可以获得其至多两张手牌并发动等量次“设伏”，
// 此回合结束时，你移去你的剩余“伏兵”并失去等量体力。
// ────────────────────────────────────────────────────────────

/**
 * 莽伏：其他角色的准备阶段。
 * 由 runTurnStart 的准备阶段链调用；返回 true 表示已挂上询问，调用方需先返回等响应。
 */
export function maybeChengongSpMangfu(state: GameState, active: GeneralInstance): boolean {
    if (!active.alive || active.hand.length === 0) return false
    const activeIdx = indexOfGeneral(state, active)
    for (const owner of state.generals) {
        if (!owner.alive || owner === active) continue
        if (!hasSkill(owner, 'chengong_sp_mangfu')) continue
        // 同一个回合只发动一次
        if (owner.chengongMangfuTurn === state.turnSerial) continue
        if (state.pendingResponseQueue.some((p) => {
            const ctx = skillPendingCtx(p, 'chengong_sp_mangfu')
            return ctx.skillId === 'chengong_sp_mangfu' && ctx.chengong_sp_mangfu_victimIndex === activeIdx
        })) continue
        // 获得张数由发动者选择（至多两张），不能默认拿满
        const mangfuOptions = active.hand.length >= 2
            ? [
                { action: 'take2', label: '获得两张手牌，发动两次“设伏”' },
                { action: 'take1', label: '获得一张手牌，发动一次“设伏”' },
            ]
            : [{ action: 'take1', label: '获得一张手牌，发动一次“设伏”' }]
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: 'chengong_sp_mangfu', skillName: '莽伏',
                description: `获得【${getGeneralName(active)}】至多两张手牌并发动等量次“设伏”；本回合结束时移去你的剩余“伏兵”并失去等量体力`,
                options: mangfuOptions,
                chengong_sp_mangfu_victimIndex: activeIdx,
                prepSkill: true,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【莽伏】`)
        return true
    }
    return false
}

/** 莽伏：确认后按所选张数随机获得手牌（与突袭同一口径），再发动等量次“设伏” */
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chengong_sp_mangfu', (state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'chengong_sp_mangfu')
    state.pendingResponseQueue.shift()
    const victim = state.generals[ctx.chengong_sp_mangfu_victimIndex ?? -1]
    const action = String(data.action ?? '')
    const want = action === 'take2' ? 2 : action === 'take1' ? 1 : 0
    if (want === 0 || !victim?.alive || victim.hand.length === 0) {
        resumeAfterMangfu(state)
        return
    }
    const take = Math.min(want, victim.hand.length)
    const gained: Card[] = []
    for (let i = 0; i < take; i += 1) {
        const idx = randomInt(victim.hand.length)
        gained.push(victim.hand.splice(idx, 1)[0])
    }
    general.hand.push(...gained)
    general.chengongMangfuTurn = state.turnSerial
    addLog(state, `【${getGeneralName(general)}】【莽伏】获得【${getGeneralName(victim)}】${gained.length}张手牌，发动${gained.length}次“设伏”`)
    // 等量次“设伏”：扣置链走完后接回准备阶段
    if (!askShefuPlace(state, general, { skillId: 'chengong_sp_shefu', count: gained.length, resume: 'prep' })) {
        resumeAfterMangfu(state)
    }
})

/** 莽伏询问走完后接回准备阶段（续接入口在 turn-manager，由 index.ts 注入） */
function resumeAfterMangfu(state: GameState): void {
    if (state.pendingResponseQueue.length > 0) return
    continuePrepImpl(state)
}

/**
 * 莽伏：此回合结束时，移去剩余“伏兵”并失去等量体力。
 * 由 finishTurnMeta 调用（跳过结束阶段的回合也会走到）。
 */
export function chengongSpMangfuTurnEnd(state: GameState): void {
    for (const g of state.generals) {
        if (!g.alive || g.chengongMangfuTurn === undefined) continue
        if (g.chengongMangfuTurn !== state.turnSerial) continue
        g.chengongMangfuTurn = undefined
        const fubing = g.fubing ?? []
        if (fubing.length === 0) continue
        for (const f of fubing) {
            if (!f.card.virtual) enterDiscardPile(state, f.card)
        }
        g.fubing = []
        addLog(state, `【${getGeneralName(g)}】【莽伏】本回合结束，移去剩余${fubing.length}张“伏兵”并失去${fubing.length}点体力`)
        loseHpImpl(state, g, fubing.length)
    }
}

/**
 * 准备阶段续接与失体力入口。
 * 都改成注入：直接 import turn-manager / damage 会让 responses 的响应表在循环依赖里
 * 求值成 undefined（_pimc-checks 就是在这里炸的）。
 */
let continuePrepImpl: (state: GameState) => void = () => {}
let loseHpImpl: (state: GameState, general: GeneralInstance, amount: number) => void = () => {}

export function initChengongSpSkills(deps: {
    continueFromPrepPhase: (state: GameState) => void
    loseHp: (state: GameState, general: GeneralInstance, amount: number) => void
}): void {
    continuePrepImpl = deps.continueFromPrepPhase
    loseHpImpl = deps.loseHp
}

/** 狭策：选定目标后挂上限用标记，目标下个回合开始时生效 */
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'chengong_sp_xiace', (state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'chengong_sp_xiace')
    const targetIdx = data.targetIndex as number | undefined
    const candidates = ctx.candidateIndices ?? []
    if (targetIdx === undefined || !candidates.includes(targetIdx)) {
        if (String(data.action ?? '') === 'decline') {
            state.pendingResponseQueue.shift()
            return
        }
        return { error: '请选择一名角色' }
    }
    state.pendingResponseQueue.shift()
    const target = state.generals[targetIdx]
    if (!target?.alive) return
    if (targetIdx === indexOfGeneral(state, general)) {
        // 指定自己：本回合的出牌阶段就是“下个出牌阶段”，立即装上限制
        target.xiaceAwait = false
        target.xiaceTurn = state.turnSerial
        target.xiaceCardId = undefined
    } else {
        target.xiaceAwait = true
        target.xiaceOwnerIndex = indexOfGeneral(state, general)
    }
    addLog(state, `【${getGeneralName(general)}】【狭策】令【${getGeneralName(target)}】的下个出牌阶段只能使用一张手牌`)
})
