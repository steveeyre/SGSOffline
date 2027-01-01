import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能实现：管亥。
 *
 * 卸尾：把两张手牌置于武将牌上称为“饵”，主动视为使用一张【杀】（目标走 askChooseTarget）；
 *   响应侧视为使用一张【闪】由 `guanhai-response.ts` 实现，接入【杀】的 DODGE 与
 *   【万箭齐发】的 AOE_DODGE 两处响应入口（`dodge-response.ts` 的 `xiewan_dodge` 分支）。
 * 诱阙：出牌阶段，用点数最小的一张“饵”与一名角色拼点（没有♠“饵”时本阶段失效）。
 *   对方拼点的牌由对方自己选（SKILL_PICK_CARD，修备生效时只能选装备区的牌），
 *   没赢的角色弃置点数大于自己拼点牌的所有手牌，并视为对赢家使用一张【杀】；
 *   这张【杀】造成伤害后管亥摸两张牌（按牌 id 记账，由 initGuanhaiSkills 登记的伤害钩子回调）。
 */
import { BasicCardName, Card, CardSuit, GameState, GeneralInstance, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName, valueName } from '../card-utils'
import { getGeneralName } from '../generals'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { skillPendingCtx } from '../pending-context'
import { askChooseTarget, drawForGeneral } from './damage';
import { registerDamageHook } from './damage-hook-registry';
import { detachCardFromHandOrEquip, equipCardsOf, hasSkill, indexOfGeneral } from './base'

export interface GuanhaiSkillDeps {
    useVirtualSlash: (
        state: GameState,
        source: GeneralInstance,
        targetIndex: number,
        opts?: Record<string, unknown>,
    ) => { error: string } | void
}

let deps: GuanhaiSkillDeps
export function initGuanhaiSkills(d: GuanhaiSkillDeps): void {
    deps = d
    // 诱阙：拼点后那张【杀】造成伤害则管亥摸两张
    registerDamageHook((state, _attacker, _target, amount, info) => {
        maybeGuanhaiYouqueHit(state, info?.cardId)
        return amount
    })
}

/** 攻击范围内的其他存活角色 */
function slashCandidates(state: GameState, general: GeneralInstance): number[] {
    const selfIdx = indexOfGeneral(state, general)
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx)
        .map(({ i }) => i)
}

// ──────────────────────────────────────────────────────────────
// 卸尾
// ─────────────────────────────────────────────────────────────

const runXiewan: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'guanhai_xiewan')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const ids = [...new Set((data as { cardIds?: string[] }).cardIds ?? [])]
    if (ids.length !== 2) return { error: '【卸尾】：需要选择两张手牌' }
    for (const id of ids) {
        if (!general.hand.some(c => c.id === id)) return { error: '【卸尾】：牌不在手牌里' }
    }
    const moved: Card[] = []
    for (const id of ids) {
        const at = general.hand.findIndex(c => c.id === id)
        moved.push(general.hand.splice(at, 1)[0])
    }
    general.erCards = [...(general.erCards ?? []), ...moved]
    addLog(state, `【${getGeneralName(general)}】【卸尾】把${moved.map(c => cardFullName(c)).join('、')}置于武将牌上称为“饵”，视为使用一张【杀】`)
    const candidates = slashCandidates(state, general)
    if (candidates.length === 0) return { error: '【卸尾】：没有可选目标' }
    askChooseTarget(state, general, 'guanhai_xiewan_target', '卸尾', '选择【杀】的目标', candidates)
    return
}

registerSkillHandler('guanhai_xiewan', runXiewan)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'guanhai_xiewan_target', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'guanhai_xiewan')
    const idx = data.targetIndex as number | undefined
    const candidates = ctx.candidateIndices ?? []
    if (idx === undefined || !candidates.includes(idx)) return { error: '请选择一名角色' }
    state.pendingResponseQueue.shift()
    const outcome = deps.useVirtualSlash(state, general, idx, { label: '卸尾' })
    if (outcome && 'error' in outcome) addLog(state, `【卸尾】视为使用【杀】未成立：${outcome.error}`)
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 诱阙
// ─────────────────────────────────────────────────────────────

/** 诱阙：有♠“饵”才可用 */
export function youqueAvailable(general: GeneralInstance): boolean {
    return (general.erCards ?? []).some(c => c.suit === CardSuit.SPADE)
}

const runYouque: SkillHandler = (state, general) => {
    if (!hasSkill(general, 'guanhai_youque')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    if (!youqueAvailable(general)) return { error: '【诱阙】：没有♠“饵”，此技能本阶段失效' }
    const candidates = slashCandidates(state, general)
        .filter(i => state.generals[i].hand.length > 0)
    if (candidates.length === 0) return { error: '【诱阙】：没有可以拼点的角色' }
    askChooseTarget(state, general, 'guanhai_youque_target', '诱阙',
        '用点数最小的一张“饵”与其拼点：没赢的角色弃置点数大于自己拼点牌的手牌，并视为对赢家使用一张【杀】',
        candidates)
    return
}

registerSkillHandler('guanhai_youque', runYouque)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'guanhai_youque_target', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'guanhai_youque')
    const idx = data.targetIndex as number | undefined
    const candidates = ctx.candidateIndices ?? []
    if (idx === undefined || !candidates.includes(idx)) return { error: '请选择一名角色' }
    const opponent = state.generals[idx]
    if (!opponent?.alive || opponent.hand.length === 0) return { error: '目标没有手牌' }
    state.pendingResponseQueue.shift()

    // 管亥出点数最小的一张“饵”（文本指定），对方拼点牌由对方自己选
    const erPool = [...(general.erCards ?? [])].sort((a, b) => (a.value ?? 0) - (b.value ?? 0))
    const er = erPool[0]
    if (!er) return { error: '【诱阙】：没有“饵”' }
    const xiubei = hasSkill(general, 'lukang_zu_xiubei') || hasSkill(opponent, 'lukang_zu_xiubei')
    const oppUseEquip = xiubei && equipCardsOf(opponent).length > 0
    const pool = oppUseEquip ? equipCardsOf(opponent) : opponent.hand
    if (pool.length === 0) {
        enterDiscardPile(state, er)
        general.erCards = (general.erCards ?? []).filter(c => c.id !== er.id)
        return { error: '【诱阙】：目标没有可拼点的牌' }
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: idx,
        context: {
            skillId: 'guanhai_youque_pick',
            skillName: '诱阙',
            mode: 'show',
            count: 1,
            mandatory: true,
            description: `选择一张${oppUseEquip ? '装备区的牌' : '手牌'}与【${getGeneralName(general)}】拼点`,
            candidateCardIds: pool.map(c => c.id),
            guanhai_youque_ownerIndex: indexOfGeneral(state, general),
            guanhai_youque_targetIndex: idx,
            guanhai_youque_erId: er.id,
        },
    })
}) as ResponseHandler)

function finishYouque(
    state: GameState,
    general: GeneralInstance,
    opponent: GeneralInstance,
    opponentIdx: number,
    er: Card,
    foeCard: Card,
): void {
    const erVal = er.value ?? 0
    const foeVal = foeCard.value ?? 0
    const won = erVal > foeVal
    addLog(state, `【${getGeneralName(general)}】【诱阙】拼点：${valueName(erVal)} vs ${valueName(foeVal)}，${won ? '赢' : '没赢'}`)
    enterDiscardPile(state, er, foeCard)

    const winner = won ? general : opponent
    const loser = won ? opponent : general
    // 没赢的角色弃置点数大于其拼点牌的所有手牌（不是引擎代选，规则要求全弃）
    const loserVal = winner === general ? foeVal : erVal
    const dropped = loser.hand.filter(c => (c.value ?? 0) > loserVal)
    for (const card of dropped) {
        loser.hand = loser.hand.filter(c => c.id !== card.id)
        enterDiscardPile(state, card)
    }
    if (dropped.length > 0) {
        addLog(state, `【诱阙】${getGeneralName(loser)}弃置${dropped.length}张点数大于${valueName(loserVal)}的手牌`)
    }
    if (!loser.alive || !winner.alive) return
    const outcome = deps.useVirtualSlash(state, loser, indexOfGeneral(state, winner), {
        // 原文点名了「对赢的角色使用」：无距离限制且不计入次数
        noRange: true,
        noLimit: true,
        label: '诱阙',
        onCreated: (card: Card) => {
            general.youqueSlashIds = [...(general.youqueSlashIds ?? []), card.id]
        },
    })
    if (outcome && 'error' in outcome) {
        addLog(state, `【诱阙】视为使用【杀】未成立：${outcome.error}`)
        return
    }
    addLog(state, `【诱阙】${getGeneralName(loser)}视为对${getGeneralName(winner)}使用一张【杀】`)
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'guanhai_youque_pick', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'guanhai_youque')
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    if (ids.length !== 1) return { error: '请选择一张牌拼点' }
    const targetIdx = ctx.guanhai_youque_targetIndex ?? -1
    const picked = opponentCardOf(state, targetIdx, ids[0])
    if (!picked) return { error: '只能选择自己的牌拼点' }
    const owner = state.generals[ctx.guanhai_youque_ownerIndex ?? -1]
    const erId = ctx.guanhai_youque_erId
    const er = (owner?.erCards ?? []).find(c => c.id === erId)
        ?? general.erCards?.find(c => c.id === erId)
    if (!owner?.alive || !er) {
        state.pendingResponseQueue.shift()
        return
    }
    state.pendingResponseQueue.shift()
    owner.erCards = (owner.erCards ?? []).filter(c => c.id !== er.id)
    const detached = detachCardFromHandOrEquip(state, general, picked.id)
    if ('error' in detached) return { error: detached.error }
    finishYouque(state, owner, general, targetIdx, er, detached)
}) as ResponseHandler)

function opponentCardOf(state: GameState, idx: number, id: string): Card | undefined {
    const g = state.generals[idx]
    if (!g) return undefined
    return g.hand.find(c => c.id === id) ?? equipCardsOf(g).find(c => c.id === id)
}

/** 诱阙的后续：这张【杀】造成伤害后，管亥摸两张牌（由 index.ts 的伤害钩子调用） */
export function maybeGuanhaiYouqueHit(state: GameState, damageCardId: string | undefined): void {
    if (!damageCardId) return
    for (const general of state.generals) {
        const ids = general.youqueSlashIds ?? []
        if (!ids.includes(damageCardId)) continue
        general.youqueSlashIds = ids.filter(id => id !== damageCardId)
        if (!general.alive) continue
        const drawn = drawForGeneral(state, general, 2)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【诱阙】此【杀】造成伤害，摸${drawn.length}张牌`)
    }
}
