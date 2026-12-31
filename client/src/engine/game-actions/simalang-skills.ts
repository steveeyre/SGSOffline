/**
 * 司马朗（3 体力）：兴化 / 去疾（乱斗池）。
 *
 * 兴化：当你不因此技能而执行「回复 1 点体力」或「摸两张牌」之一后，你执行另一项。
 * 口径：回复任意点数都算「回复 1 点体力」这一项（引擎里一次 recoverHp 就是一档回复）；
 * 摸牌按「一次摸两张及以上」算这一项。两者互相触发但用重入锁挡住，不会无限循环。
 *
 * 去疾（出牌阶段限一次）：弃置两张牌，若包含黑色牌，你失去 1 点体力，
 * 然后令至多 X 名角色各回复 1 点体力（X 为你的体力值，按失去体力后的体力值计算）。
 * 口径：「包含黑色牌」= 弃置的牌里至少有一张黑色；X 在失去体力之后取值。
 */
import {
    Card, GameState, GeneralInstance, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName, isBlackCard } from '../card-utils'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { resolveSkillX } from './skill-x'
import {
    registerSkillHandler, registerSkillResponse, type ResponseHandler,
} from '../skill-registry'
import {
    clearEquipSlot, currentPhaseKey, discardCardsOf, hasSkill, recoverHp, registerHealHook,
} from './base'
import { askChooseTarget, drawForGeneral, loseHp } from './damage'
import { askPickCard, guardSkill } from './skill-primitives'
import { registerDrawDoneHook } from './draw-event-hooks'

export const XINGHUA = 'simalang_xinghua'
export const QUJI = 'simalang_quji'

function ownCardIds(g: GeneralInstance): string[] {
    return [...g.hand.map((c) => c.id), ...Object.values(g.equip).filter((c): c is Card => !!c).map((c) => c.id)]
}

function discardOwnCard(state: GameState, owner: GeneralInstance, cardId: string): Card | undefined {
    const hi = owner.hand.findIndex((c) => c.id === cardId)
    if (hi >= 0) {
        const [card] = owner.hand.splice(hi, 1)
        discardCardsOf(state, owner, [card])
        return card
    }
    for (const slot of Object.keys(owner.equip) as Array<keyof GeneralInstance['equip']>) {
        if (owner.equip[slot]?.id !== cardId) continue
        const card = clearEquipSlot(state, owner, slot)
        if (card) discardCardsOf(state, owner, [card])
        return card
    }
    return undefined
}

// ── 兴化 ────────────────────────────────────────────────────

/** 兴化自身的结算中：互触发锁 */
let xinghuaBusy = false

/** 兴化②：因兴化而摸牌时不再回头触发① */
registerHealHook((state, target, healed) => {
    if (!target.alive || healed <= 0) return
    if (!hasSkill(target, XINGHUA) || xinghuaBusy) return
    xinghuaBusy = true
    try {
        const drawn = drawForGeneral(state, target, 2)
        target.hand.push(...drawn)
        addLog(state, `【${getGeneralName(target)}】【兴化】回复体力后，摸${drawn.length}张牌`)
    } finally {
        xinghuaBusy = false
    }
})

registerDrawDoneHook((state, general, count) => {
    if (!general.alive || count < 2) return
    if (!hasSkill(general, XINGHUA) || xinghuaBusy) return
    if (general.hp >= general.maxHp) return
    xinghuaBusy = true
    try {
        addLog(state, `【${getGeneralName(general)}】【兴化】摸牌后，回复1点体力`)
        recoverHp(state, general, 1)
    } finally {
        xinghuaBusy = false
    }
})

// ── 去疾 ────────────────────────────────────────────────────

registerSkillHandler(QUJI, guardSkill(QUJI, (state, general) => {
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    if (general.qujiPhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【去疾】' }
    const ids = ownCardIds(general)
    if (ids.length < 2) return { error: '至少需要两张牌才能发动【去疾】' }
    askPickCard(state, general, `${QUJI}_pay`, '去疾',
        '弃置两张牌；若其中有黑色牌，你失去1点体力', {
            count: 2,
            mode: 'discard',
            candidateCardIds: ids,
            extra: { minCount: 2, exactCount: true },
        })
    return
}))

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${QUJI}_pay`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, QUJI)
    const cands = ctx.candidateCardIds ?? []
    const picked = ((data.cardIds as string[] | undefined) ?? []).filter((id) => cands.includes(id))
    if (picked.length !== 2) return { error: '请弃置两张牌' }
    if (general.qujiPhaseKey === currentPhaseKey(state)) return { error: '本阶段已发动过【去疾】' }
    state.pendingResponseQueue.shift()
    general.qujiPhaseKey = currentPhaseKey(state)
    const gone = picked.map((id) => discardOwnCard(state, general, id)).filter((c): c is Card => !!c)
    addLog(state, `【${getGeneralName(general)}】【去疾】弃置${gone.map((c) => cardFullName(c)).join('、')}`)
    const hasBlack = gone.some((c) => isBlackCard(c))
    if (hasBlack) {
        addLog(state, `【${getGeneralName(general)}】【去疾】弃置了黑色牌，失去1点体力`)
        loseHp(state, general, 1)
    }
    if (!general.alive) return
    const x = Math.max(0, resolveSkillX(state, general, QUJI, 'x', general.hp))
    const wounded = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g.hp < g.maxHp)
        .map(({ i }) => i)
    general.qujiRemaining = Math.min(x, wounded.length)
    if ((general.qujiRemaining ?? 0) <= 0 || wounded.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【去疾】没有可回复体力的角色`)
        return
    }
    askChooseTarget(state, general, `${QUJI}_heal`, '去疾',
        `令至多${x}名角色各回复1点体力（还可选择 ${general.qujiRemaining} 名）`, wounded,
        { simalang_quji_x: x })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${QUJI}_heal`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, QUJI)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    state.pendingResponseQueue.shift()
    if (idx === undefined || !cands.includes(idx)) {
        // 放弃剩余回复
        general.qujiRemaining = 0
        return
    }
    const target = state.generals[idx]
    if (!target?.alive || target.hp >= target.maxHp) {
        general.qujiRemaining = 0
        return
    }
    general.qujiRemaining = Math.max(0, (general.qujiRemaining ?? 0) - 1)
    addLog(state, `【${getGeneralName(general)}】【去疾】令【${getGeneralName(target)}】回复1点体力`)
    recoverHp(state, target, 1)
    if (!general.alive || (general.qujiRemaining ?? 0) <= 0) return
    const wounded = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g.hp < g.maxHp)
        .map(({ i }) => i)
    if (wounded.length === 0) return
    askChooseTarget(state, general, `${QUJI}_heal`, '去疾',
        `令至多${Number(ctx.simalang_quji_x ?? general.hp)}名角色各回复1点体力（还可选择 ${general.qujiRemaining} 名）`,
        wounded, { simalang_quji_x: Number(ctx.simalang_quji_x ?? general.hp) })
}) as ResponseHandler)
