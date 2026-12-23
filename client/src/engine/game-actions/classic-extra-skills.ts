/**
 * 经典 / 平衡池的补丁技能（与具体 brawl 分片无关）。
 *
 * - 界张辽【突袭】（改版）：摸牌阶段结束时，弃置至多两张手牌，
 *   然后获得等量名其他角色的各一张手牌。
 *
 * 依赖方向：本文件不 import game-actions/index。需要主文件私有原语的
 * （useVirtualSlash / isCardUsableAsAttack）与阶段收尾由 index.ts 注入。
 */
import {
    Card,
    GameState,
    GeneralInstance,
    ResponseType,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { randomInt } from '../rng'
import { cardFullName } from '../card-utils'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { discardCardsOf, indexOfGeneral } from './base'

const TUXI = 'zhangliao_jie_tuxi'

export interface ClassicExtraSkillDeps {
    /** 摸牌阶段收尾：进入出牌阶段，或按「跳过出牌」规则直接进弃牌阶段 */
    finishDrawPhaseTail: (state: GameState, general: GeneralInstance, skipAction: boolean) => void
    /** 视为使用一张【杀】（index.ts 私有原语） */
    useVirtualSlash: (
        state: GameState,
        source: GeneralInstance,
        targetIndex: number,
        opts: { noRange?: boolean; label?: string },
    ) => { error: string } | void
    /** 这张牌能不能当【杀】打出（龙胆 / 武圣 / 威临等转化） */
    isCardUsableAsAttack: (general: GeneralInstance, card: Card) => boolean
}

let deps: ClassicExtraSkillDeps = {
    finishDrawPhaseTail: () => {},
    useVirtualSlash: () => ({ error: '技能依赖未初始化' }),
    isCardUsableAsAttack: () => false,
}

export function initClassicExtraSkills(d: ClassicExtraSkillDeps): void {
    deps = d
}

// ─────────────────────────────────────────────────────────────
// 界张辽 · 突袭（摸牌阶段结束时弃牌换抢牌）
// ─────────────────────────────────────────────────────────────

/** 摸牌阶段结束时询问是否发动（由 turn-phase-flow 在摸牌结算之后调用）；压入询问返回 true */
export function askZhangliaoJieTuxi(
    state: GameState,
    general: GeneralInstance,
    skipAction: boolean,
): boolean {
    if (!general.alive || general.hand.length === 0) return false
    if (!state.generals.some(g => g.alive && g !== general && g.hand.length > 0)) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: TUXI,
            skillName: '突袭',
            description: `弃置至多${Math.min(2, general.hand.length)}张手牌，然后获得等量名其他角色的各一张手牌`,
            skipAction,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【突袭】`)
    return true
}

const confirmTuxi: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const skipAction = ctx.skipAction === true
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') {
        deps.finishDrawPhaseTail(state, general, skipAction)
        return
    }
    const maxDiscard = Math.min(2, general.hand.length)
    if (maxDiscard === 0) {
        deps.finishDrawPhaseTail(state, general, skipAction)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${TUXI}_pick`,
            skillName: '突袭',
            description: `弃置1至${maxDiscard}张手牌（弃几张就获得几名角色各一张手牌）`,
            count: maxDiscard,
            minCount: 1,
            mode: 'discard',
            candidateCardIds: general.hand.map(c => c.id),
            zhangliao_jie_tuxi_skipAction: skipAction,
        },
    })
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, TUXI, confirmTuxi)

const pickTuxi: ResponseHandler = (state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, TUXI)
    const skipAction = ctx.zhangliao_jie_tuxi_skipAction === true
    state.pendingResponseQueue.shift()
    const planned = Math.max(1, ctx.count ?? 1)
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId] : []))]
        .filter(id => general.hand.some(c => c.id === id))
        .slice(0, planned)
    const discarded: Card[] = []
    for (const id of ids) {
        const at = general.hand.findIndex(c => c.id === id)
        if (at >= 0) discarded.push(general.hand.splice(at, 1)[0])
    }
    if (discarded.length === 0) {
        addLog(state, `【${getGeneralName(general)}】未弃置手牌，【突袭】不生效`)
        deps.finishDrawPhaseTail(state, general, skipAction)
        return
    }
    discardCardsOf(state, general, discarded)
    addLog(state, `【${getGeneralName(general)}】【突袭】弃置${discarded.map(c => cardFullName(c)).join('、')}`)
    const ownIdx = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== ownIdx && g.hand.length > 0)
        .map(({ i }) => i)
    const picks = Math.min(discarded.length, candidates.length)
    if (picks <= 0) {
        deps.finishDrawPhaseTail(state, general, skipAction)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: ownIdx,
        context: {
            skillId: `${TUXI}_target`,
            skillName: '突袭',
            description: `选择${picks}名有手牌的其他角色，各获得其一张手牌`,
            candidateIndices: candidates,
            multi: true,
            mandatory: true,
            maxPicks: picks,
            zhangliao_jie_tuxi_skipAction: skipAction,
        },
    })
}
registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${TUXI}_pick`, pickTuxi)

const chooseTuxiTargets: ResponseHandler = (state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, TUXI)
    const skipAction = ctx.zhangliao_jie_tuxi_skipAction === true
    state.pendingResponseQueue.shift()
    const allowed = new Set(ctx.candidateIndices ?? [])
    // maxPicks 是共享询问字段，不在 SHARED_PENDING_KEYS 里，保留通用读取
    const maxPicks = Math.max(1, pendingCtx(pending).maxPicks ?? 1)
    const raw = (data.targetIndices as number[] | undefined)
        ?? (data.targetIndex !== undefined ? [data.targetIndex] : [])
    const picks = [...new Set(raw)].filter(i => allowed.has(i)).slice(0, maxPicks)
    for (const ti of picks) {
        const victim = state.generals[ti]
        if (!victim?.alive || victim.hand.length === 0) continue
        const card = victim.hand.splice(randomInt(victim.hand.length), 1)[0]
        general.hand.push(card)
        addLog(state, `【${getGeneralName(general)}】【突袭】获得【${getGeneralName(victim)}】的${cardFullName(card)}`)
    }
    deps.finishDrawPhaseTail(state, general, skipAction)
}
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${TUXI}_target`, chooseTuxiTargets)
