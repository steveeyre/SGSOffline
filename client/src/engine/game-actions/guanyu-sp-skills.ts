/**
 * 技能实现：SP关羽。
 *
 * 武圣：任意手牌当【杀】使用/打出的转化复用 `data.extra.wusheng` 那条旧路径
 * （card-use → handleWushengAttack），本文件只补「属性」以外的两件事：
 *   ②出牌阶段开始时指定一名其他角色（展示其手牌）——此阶段对其使用的前 X 张【杀】
 *     无距离及次数限制且结算后你摸一张牌，X 为其展示的红色牌数。
 *     `guanyuSpSlashFree` 给距离 / 次数两处判据用，结算后摸牌由
 *     `maybeGuanyuSpWushengResolved` 在【杀】结算完毕时回调。
 *     属性的「任意一种【杀】」需要在使用时选普通 / 火 / 雷，客户端还没有这个选择器，
 *     因此当前固定按普通【杀】转化（引擎侧已按 `extra.wushengNature` 预留读取位）。
 * 义绝：锁定技，准备阶段其他角色依次决定是否交给你一张牌；交了的角色本回合首次受到
 * 你【杀】的伤害时，你防止此伤害（伤害钩子在 initGuanyuSpSkills 里登记 `guanyuSpYijuePrevent`）。
 */
import { Card, CardSuit, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { skillPendingCtx } from '../pending-context'
import { askChooseTarget, drawForGeneral } from './damage';
import { registerDamageHook } from './damage-hook-registry';
import { cardKeepValue, hasSkill, indexOfGeneral } from './base'

export interface GuanyuSpSkillDeps {
    /** 武圣②：选人后继续跑出牌阶段开始链 */
    resumeActionPhase: (state: GameState, general: GeneralInstance) => void
}

let deps: GuanyuSpSkillDeps
export function initGuanyuSpSkills(d: GuanyuSpSkillDeps): void {
    deps = d
    registerDamageHook(guanyuSpYijuePrevent)
}

// ─────────────────────────────────────────────────────────────
// 武圣②
// ─────────────────────────────────────────────────────────────

/** 武圣②：这次【杀】是否对指定目标享有「无距离 + 不计次数 + 结算后摸一张」 */
export function guanyuSpSlashFree(
    state: GameState,
    general: GeneralInstance,
    target: GeneralInstance,
): boolean {
    if (!hasSkill(general, 'guanyu_sp_wusheng')) return false
    if (general.guanyuSpTurn === undefined || general.guanyuSpTurn !== state.turnSerial) return false
    if ((general.guanyuSpLeft ?? 0) <= 0) return false
    return state.generals.indexOf(target) === general.guanyuSpTarget
}

/** 武圣②：出牌阶段开始时，指定一名其他角色展示手牌 */
export function maybeGuanyuSpWushengPhaseStart(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'guanyu_sp_wusheng')) return false
    if (general.guanyuSpTurn === state.turnSerial) return false
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, general) && g.hand.length > 0)
        .map(({ i }) => i)
    if (candidates.length === 0) return false
    general.guanyuSpTurn = state.turnSerial
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'guanyu_sp_wusheng',
            skillName: '武圣',
            description: '令一名其他角色展示手牌：此阶段你对其使用的前 X 张【杀】无距离及次数限制且结算后摸一张牌（X 为其红色手牌数）？',
            guanyu_sp_wusheng_candidates: candidates,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【武圣】指定目标`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'guanyu_sp_wusheng', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'guanyu_sp_wusheng')
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') {
        deps.resumeActionPhase(state, general)
        return
    }
    const candidates = ctx.guanyu_sp_wusheng_candidates ?? []
    if (candidates.length === 0) {
        deps.resumeActionPhase(state, general)
        return
    }
    askChooseTarget(state, general, 'guanyu_sp_wusheng_target', '武圣',
        '选择展示手牌的角色（红色手牌数为本阶段无距离且不计次数的【杀】张数）', candidates)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'guanyu_sp_wusheng_target', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'guanyu_sp_wusheng')
    const idx = data.targetIndex as number | undefined
    const candidates = ctx.candidateIndices ?? []
    if (idx === undefined || !candidates.includes(idx)) return { error: '请选择一名角色' }
    const target = state.generals[idx]
    state.pendingResponseQueue.shift()
    if (target?.alive) {
        const reds = target.hand.filter(c => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
        general.guanyuSpTarget = idx
        general.guanyuSpLeft = reds
        general.guanyuSpTurn = state.turnSerial
        addLog(state, `【${getGeneralName(general)}】【武圣】令【${getGeneralName(target)}】展示手牌：${target.hand.map(c => cardFullName(c)).join('、') || '（无）'}，本阶段对其前${reds}张【杀】无距离及次数限制`)
    }
    deps.resumeActionPhase(state, general)
}) as ResponseHandler)

/** 武圣②：这张【杀】结算完毕，若算在名额内则摸一张牌（由 index.ts 在结算收尾调用） */
export function maybeGuanyuSpWushengResolved(state: GameState, card: Card | undefined): void {
    if (!card) return
    const owner = state.generals.find(g => g.alive && hasSkill(g, 'guanyu_sp_wusheng')
        && (g.guanyuSpLeft ?? 0) > 0
        && g.guanyuSpTurn === state.turnSerial
        && state.generals.indexOf(g) === ((card as { __guanyuSpOwner?: number }).__guanyuSpOwner))
    if (!owner) return
    owner.guanyuSpLeft = (owner.guanyuSpLeft ?? 0) - 1
    const drawn = drawForGeneral(state, owner, 1)
    owner.hand.push(...drawn)
    addLog(state, `【${getGeneralName(owner)}】【武圣】此【杀】结算完毕，摸${drawn.length}张牌（本阶段剩余${owner.guanyuSpLeft}张）`)
}

// ─────────────────────────────────────────────────────────────
// 义绝
// ─────────────────────────────────────────────────────────────

/** 义绝：准备阶段，其他角色依次决定是否交给关羽一张牌 */
export function maybeGuanyuSpYijue(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, 'guanyu_sp_yijue')) return false
    const others = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, general) && g.hand.length > 0)
        .map(({ i }) => i)
    if (others.length === 0) return false
    general.yijueGivers = []
    general.yijueGiversTurn = state.turnSerial
    general.yijuePrevented = []
    pushYijueAsk(state, general, others, 0)
    addLog(state, `【${getGeneralName(general)}】发动【义绝】`)
    return true
}

function pushYijueAsk(state: GameState, owner: GeneralInstance, queue: number[], at: number): void {
    if (at >= queue.length) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: queue[at],
        context: {
            skillId: 'guanyu_sp_yijue_give',
            skillName: '义绝',
            description: `是否交给【${getGeneralName(owner)}】一张牌？（交了的角色本回合首次受到其【杀】伤害时，其防止此伤害）`,
            guanyu_sp_yijue_ownerIndex: indexOfGeneral(state, owner),
            guanyu_sp_yijue_queue: queue,
            guanyu_sp_yijue_at: at,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'guanyu_sp_yijue_give', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'guanyu_sp_yijue')
    state.pendingResponseQueue.shift()
    const owner = state.generals[ctx.guanyu_sp_yijue_ownerIndex ?? -1]
    if (data.action !== 'decline' && owner?.alive && general.hand.length > 0) {
        const card = [...general.hand].sort((a, b) => cardKeepValue(a) - cardKeepValue(b))[0]
        general.hand = general.hand.filter(c => c.id !== card.id)
        owner.hand.push(card)
        owner.yijueGivers = [...new Set([...(owner.yijueGivers ?? []), state.generals.indexOf(general)])]
        addLog(state, `【${getGeneralName(general)}】【义绝】将${cardFullName(card)}交给【${getGeneralName(owner)}】`)
    }
    const queue = ctx.guanyu_sp_yijue_queue ?? []
    pushYijueAsk(state, owner, queue, (ctx.guanyu_sp_yijue_at ?? 0) + 1)
}) as ResponseHandler)

/** 义绝：交过牌的角色本回合首次受到关羽【杀】的伤害时防止之（在 initGuanyuSpSkills 里登记为伤害钩子） */
export function guanyuSpYijuePrevent(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    amount: number,
): number {
    if (amount <= 0 || !attacker || !target) return amount
    if (!hasSkill(attacker, 'guanyu_sp_yijue')) return amount
    if (attacker.yijueGiversTurn === undefined || attacker.yijueGiversTurn !== state.turnSerial) return amount
    const idx = state.generals.indexOf(target)
    if (!(attacker.yijueGivers ?? []).includes(idx)) return amount
    if ((attacker.yijuePrevented ?? []).includes(idx)) return amount
    attacker.yijuePrevented = [...(attacker.yijuePrevented ?? []), idx]
    addLog(state, `【${getGeneralName(attacker)}】【义绝】防止对【${getGeneralName(target)}】的【杀】伤害`)
    return 0
}
