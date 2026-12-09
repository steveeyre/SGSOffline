/**
 * 犷骜（文钦）：用【杀】时的「额外指定一名角色 / 成为他人【杀】的额外目标」与「令任意名目标无效」。
 *
 * 结算时机：引擎里【杀】的指定目标与逐目标结算是同步连着的，所以这里沿用【佚典】的「挂起—恢复」做法：
 *   dealUse 的第一步先挂起这次用牌（state.pendingKuangaoUse），把选择问完，
 *   再带 __kuangaoResume 重新进入 handleUseCardImpl，由 card-use 在逐目标结算前剔除被无效的目标。
 *
 * 自己使用【杀】时，「额外指定一名角色」直接体现在目标数上限 +1（见 index.ts 的 slashMaxTargets），
 * 玩家在选目标时一次选完，不再多问一次。
 */
import { Card, IntentUseCard, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { drawCards } from '../deck'
import { isSlashCard } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { hasSkill, indexOfGeneral } from './base'
import { kongchengBlocksTarget } from '../target-predicates'
import { handleUseCardImpl } from './card-use'

const KUANGAO = 'wenqin_kuangao'

function kuangaoOwner(state: GameState): GeneralInstance | undefined {
    return state.generals.find(g => g.alive && hasSkill(g, KUANGAO))
}

/** 文钦能否合法地成为这张【杀】的额外目标 */
function canJoinAsTarget(state: GameState, user: GeneralInstance, card: Card, wq: GeneralInstance): boolean {
    if (!wq.alive || wq === user) return false
    if (kongchengBlocksTarget(wq)) return false
    const noRange = user.infiniteRangePhase || card.noRange === true
    return noRange || getAttackRange(user, wq, state.generals).inRange
}

export interface KuangaoDeps {
    /** 本次用牌是否已经因为别的原因拒绝（保持签名简单，暂不使用） */
}

/**
 * 用【杀】前的挂起：需要询问时返回 true（本次用牌中止，等询问结束后恢复）。
 */
export function maybeKuangaoDefer(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
    extra: Record<string, unknown> | undefined,
    targetIndices: number[],
): boolean {
    if (!isSlashCard(card) || card.virtual) return false
    if (user.kuangaoSkipTurn === state.turnSerial) return false
    const wq = kuangaoOwner(state)
    if (!wq) return false
    const isSelf = user === wq
    const wqIdx = indexOfGeneral(state, wq)
    const canJoin = !isSelf && !targets.includes(wq) && canJoinAsTarget(state, user, card, wq)
        && wq.kuangaoJoinTurn !== state.turnSerial
    if (!isSelf && !canJoin) return false
    if (isSelf && wq.hand.length % 2 !== 0) return false
    state.pendingKuangaoUse = {
        playerId: user.playerId,
        cardId: card.id,
        baseTargets: [...targetIndices],
        extra: { ...(extra ?? {}) },
    }
    if (canJoin) {
        wq.kuangaoJoinTurn = state.turnSerial
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: wqIdx,
            context: {
                skillId: 'wenqin_kuangao_join',
                skillName: '犷骜',
                description: `是否成为【${getGeneralName(user)}】的这张【杀】的额外目标`,
                options: [
                    { action: 'confirm', label: '成为其额外目标' },
                    { action: 'decline', label: '不成为目标' },
                ],
            },
        })
        addLog(state, `【${getGeneralName(wq)}】可发动【犷骜】成为额外目标`)
        return true
    }
    askKuangaoInvalid(state)
    return true
}

/** 手牌数为偶数时摸一张，然后询问令哪些目标无效 */
function askKuangaoInvalid(state: GameState): void {
    const use = state.pendingKuangaoUse
    if (!use) return
    const wq = kuangaoOwner(state)
    if (!wq) {
        resumeKuangaoUse(state)
        return
    }
    if (wq.hand.length % 2 === 0) {
        const drawn = drawCards(state, 1)
        wq.hand.push(...drawn)
        addLog(state, `【${getGeneralName(wq)}】【犷骜】手牌数为偶数，摸${drawn.length}张牌`)
        const candidates = [...use.baseTargets, ...(use.extraTarget !== undefined ? [use.extraTarget] : [])]
        if (candidates.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: indexOfGeneral(state, wq),
                context: {
                    skillId: 'wenqin_kuangao_invalid',
                    skillName: '犷骜',
                    description: '选择任意名目标角色，令此【杀】对其无效',
                    candidateIndices: candidates,
                    multi: true,
                },
            })
            return
        }
    }
    resumeKuangaoUse(state)
}

/** 询问结束：带标记重新执行这次用牌 */
function resumeKuangaoUse(state: GameState): void {
    const use = state.pendingKuangaoUse
    if (!use) return
    state.pendingKuangaoUse = undefined
    const user = state.generals.find(g => g.playerId === use.playerId)
    if (!user?.alive) return
    const targets = [...use.baseTargets, ...(use.extraTarget !== undefined ? [use.extraTarget] : [])]
    // 犷骜允许目标数超过上限一名，这里临时放行（slashMaxTargets 会读这个标记）
    user.kuangaoExtraAllowed = true
    let outcome: { error: string } | void
    try {
        outcome = handleUseCardImpl(state, use.playerId, {
            cardId: use.cardId,
            targetIndices: targets,
            extra: { ...(use.extra ?? {}), __kuangaoResume: true, __kuangaoInvalid: use.invalid ?? [] },
        } as IntentUseCard)
    } finally {
        user.kuangaoExtraAllowed = undefined
    }
    // 恢复用牌被拒（距离 / 次数 / 目标数等）：本回合不再为这名角色挂起，交回正常流程报错��
    // 否则「挂起—恢复—拒绝—AI 重试」会原地打转。
    if (outcome && 'error' in outcome) user.kuangaoSkipTurn = state.turnSerial
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wenqin_kuangao_join', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const use = state.pendingKuangaoUse
    if (!use) return
    if (data.action === 'confirm') {
        use.extraTarget = indexOfGeneral(state, general)
        addLog(state, `【${getGeneralName(general)}】【犷骜】成为此【杀】的额外目标`)
    }
    askKuangaoInvalid(state)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'wenqin_kuangao_invalid', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const use = state.pendingKuangaoUse
    if (!use) return
    const allowed = (ctx.candidateIndices as number[] | undefined) ?? []
    const picks = ((data.targetIndices as number[] | undefined) ?? [])
        .filter((i, k, arr) => arr.indexOf(i) === k && allowed.includes(i))
    use.invalid = picks
    resumeKuangaoUse(state)
}) as ResponseHandler)
