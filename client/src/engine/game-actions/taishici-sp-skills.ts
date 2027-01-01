/**
 * 乱斗池：SP太史慈。
 *
 * 文本（generals.ts 为权威）：
 *   振锋：你使用杀指定目标时，若其手牌数≥你，你可以获得其一张手牌或弃置其区域内
 *     的一张牌；若其手牌数≤你，此杀伤害+1。此杀结算完成后，若你们的手牌数之差为：
 *     0，你对一名其他角色造成1点伤害；1，你失去1点体力并摸1张牌，此杀不计入次数；
 *     2，你摸两张牌；3及以上，你回复1点体力。
 *   饮战：出牌阶段限一次，你可以将一张手牌当酒使用。若如此做，此阶段你使用的下一张
 *     杀伤害-1，下下张杀伤害+1。
 *
 * 口径：
 * - 振锋的两个「若」都在指定目标时结算：目标手牌数≤你则记录该目标伤害+1；目标
 *   手牌数≥你则询问获得一张手牌或弃置区域内一张牌（含手牌/装备区/判定区）；
 *   手牌数相等时两条同时满足。
 * - 振锋后续在整张【杀】结算完毕后按「你与其当前手牌数之差的绝对值」逐目标结算；
 *   差值 1 退回本【杀】占用的一次出牌阶段次数（仅当使用时确实计入了次数）。
 * - 饮战走与【长醉】相同的「当【酒】使用」入口（handleBasicCard），保留酒本身
 *   下一张杀伤害+1；若如此做则本阶段第一张杀额外-1、第二张杀额外+1，
 *   以 currentPhaseKey 限定阶段，以使用【杀】次数推进序列（不论是否命中）。
 */
import {
    Card,
    EquipSlot,
    GameState,
    GeneralInstance,
    ResponseType,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getActiveGeneral } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { skillPendingCtx } from '../pending-context'
import { registerSlashSettledHook, registerSlashTargetsHook } from './card-used-hooks'
import { askChooseTarget, askSkill, dealDamage, drawForGeneral, loseHp } from './damage'
import { askPickCard } from './skill-primitives'
import {
    clearEquipSlot,
    currentPhaseKey,
    discardCardsOf,
    hasSkill,
    indexOfGeneral,
    recoverHp,
    wineUsableThisTurn,
} from './base'

export const ZHENFENG = 'taishici_sp_zhenfeng'
export const YINZHAN = 'taishici_sp_yinzhan'

export interface TaishiciSpSkillDeps {
    /** 长醉②同款：将一张手牌当【酒】走 handleBasicCard 结算 */
    useCardAsWine: (state: GameState, general: GeneralInstance, card: Card) => { error: string } | void
}

let deps: TaishiciSpSkillDeps = {
    useCardAsWine: () => ({ error: '未初始化' }),
}

export function initTaishiciSpSkills(injected: TaishiciSpSkillDeps): void {
    deps = injected
}

// ─────────────────────────────────────────────────────────────
// 振锋
// ─────────────────────────────────────────────────────────────

/** 区域内可被弃置的牌：手牌 + 装备区 + 判定区 */
function areaCardsOf(general: GeneralInstance): Card[] {
    return [
        ...general.hand,
        ...Object.values(EquipSlot).map((slot) => general.equip[slot]).filter((c): c is Card => !!c),
        ...general.judgeZone,
    ]
}

/** 弃置目标区域内的一张牌 */
function discardAreaCardOf(state: GameState, owner: GeneralInstance, cardId: string): Card | undefined {
    const hi = owner.hand.findIndex((c) => c.id === cardId)
    if (hi >= 0) {
        const [card] = owner.hand.splice(hi, 1)
        discardCardsOf(state, owner, [card])
        return card
    }
    for (const slot of Object.values(EquipSlot)) {
        if (owner.equip[slot]?.id !== cardId) continue
        const card = clearEquipSlot(state, owner, slot)
        if (card) discardCardsOf(state, owner, [card])
        return card
    }
    const ji = owner.judgeZone.findIndex((c) => c.id === cardId)
    if (ji >= 0) {
        const [card] = owner.judgeZone.splice(ji, 1)
        discardCardsOf(state, owner, [card])
        return card
    }
    return undefined
}

/** 使用【杀】指定目标时（一次性通知整张【杀】的目标列表） */
registerSlashTargetsHook((state, general, card, targets) => {
    if (!general.alive || targets.length === 0) return

    // ── 饮战：本阶段下一张杀伤害-1、下下张杀伤害+1 ──
    if (hasSkill(general, YINZHAN)
        && general.taishiciSpYinzhanPhase === currentPhaseKey(state)) {
        const used = general.taishiciSpYinzhanSlashes ?? 0
        if (used === 0) {
            card.taishiciSpYinzhanDelta = -1
            addLog(state, `【${getGeneralName(general)}】【饮战】：此阶段下一张【杀】伤害-1（${cardFullName(card)}）`)
        } else if (used === 1) {
            card.taishiciSpYinzhanDelta = 1
            addLog(state, `【${getGeneralName(general)}】【饮战】：此阶段下下张【杀】伤害+1（${cardFullName(card)}）`)
        }
        if (used < 2) general.taishiciSpYinzhanSlashes = used + 1
    }

    // ── 振锋 ──
    if (!hasSkill(general, ZHENFENG)) return
    const ownerIdx = indexOfGeneral(state, general)
    const triggered: number[] = []
    const bonus: number[] = []
    const prompts: Array<{ idx: number; canGain: boolean; canDiscard: boolean }> = []
    for (const target of targets) {
        const idx = indexOfGeneral(state, target)
        if (idx < 0 || !target.alive || target === general) continue
        triggered.push(idx)
        if (target.hand.length <= general.hand.length) {
            bonus.push(idx)
            addLog(state, `【${getGeneralName(general)}】【振锋】：【${getGeneralName(target)}】手牌数不大于你，此【杀】对其伤害+1`)
        }
        if (target.hand.length >= general.hand.length) {
            const canGain = target.hand.length > 0
            const canDiscard = areaCardsOf(target).length > 0
            if (canGain || canDiscard) prompts.push({ idx, canGain, canDiscard })
        }
    }
    if (triggered.length === 0) return
    card.taishiciSpZhenfengOwnerIndex = ownerIdx
    card.taishiciSpZhenfengTargets = triggered
    card.taishiciSpZhenfengBonusTargets = bonus

    for (let i = prompts.length - 1; i >= 0; i--) {
        const { idx, canGain, canDiscard } = prompts[i]
        const target = state.generals[idx]
        if (!target) continue
        const options: { action: string; label: string }[] = []
        if (canGain) options.push({ action: 'gain', label: '获得其一张手牌' })
        if (canDiscard) options.push({ action: 'discard', label: '弃置其区域内的一张牌' })
        // 文本「可以」：放弃项显式列出（方案 A：带 options 的窗口没有放弃项会被判强制窗）
        options.push({ action: 'decline', label: '不发动' })
        askSkill(
            state, general, ZHENFENG, '振锋',
            `对【${getGeneralName(target)}】发动【振锋】：获得其一张手牌或弃置其区域内的一张牌`,
            {
                options,
                taishici_sp_zhenfeng_target: idx,
                taishici_sp_zhenfeng_canGain: canGain,
                taishici_sp_zhenfeng_canDiscard: canDiscard,
            },
        )
    }
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHENFENG, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHENFENG)
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const action = typeof data.action === 'string' ? data.action : ''
    if (!action || action === 'decline') return
    const idx = Number(ctx.taishici_sp_zhenfeng_target ?? -1)
    const target = state.generals[idx]
    if (!target?.alive) return
    if (action === 'gain') {
        if (!ctx.taishici_sp_zhenfeng_canGain || target.hand.length === 0) return
        askPickCard(state, general, `${ZHENFENG}_gain`, '振锋',
            `获得【${getGeneralName(target)}】的一张手牌`, {
                count: 1,
                mode: 'gain',
                candidateCardIds: target.hand.map((c) => c.id),
                extra: { taishici_sp_zhenfeng_target: idx },
                immediate: true,
            })
    } else if (action === 'discard') {
        const ids = areaCardsOf(target).map((c) => c.id)
        if (!ctx.taishici_sp_zhenfeng_canDiscard || ids.length === 0) return
        askPickCard(state, general, `${ZHENFENG}_discard`, '振锋',
            `弃置【${getGeneralName(target)}】区域内的一张牌`, {
                count: 1,
                mode: 'discard',
                candidateCardIds: ids,
                extra: { taishici_sp_zhenfeng_target: idx },
                immediate: true,
            })
    }
}) as ResponseHandler)

function pickedCardId(data: { cardIds?: string[]; cardId?: string }): string | undefined {
    return data.cardIds?.[0] ?? data.cardId
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${ZHENFENG}_gain`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHENFENG)
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const idx = Number(ctx.taishici_sp_zhenfeng_target ?? -1)
    const victim = state.generals[idx]
    if (!victim?.alive) return
    const id = pickedCardId(data)
    if (!id) return { error: '请选择一张手牌' }
    const hi = victim.hand.findIndex((c) => c.id === id)
    if (hi < 0) return
    const [card] = victim.hand.splice(hi, 1)
    general.hand.push(card)
    addLog(state, `【${getGeneralName(general)}】【振锋】获得【${getGeneralName(victim)}】的${cardFullName(card)}`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${ZHENFENG}_discard`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHENFENG)
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const idx = Number(ctx.taishici_sp_zhenfeng_target ?? -1)
    const victim = state.generals[idx]
    if (!victim?.alive) return
    const id = pickedCardId(data)
    if (!id) return { error: '请选择一张牌' }
    const gone = discardAreaCardOf(state, victim, id)
    if (!gone) return
    addLog(state, `【${getGeneralName(general)}】【振锋】弃置【${getGeneralName(victim)}】的${cardFullName(gone)}`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${ZHENFENG}_damage_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHENFENG)
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const ownerIdx = Number(ctx.taishici_sp_zhenfeng_owner ?? indexOfGeneral(state, general))
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    const candidates = ctx.candidateIndices ?? []
    const picked = (data.targetIndices ?? [])[0] ?? data.targetIndex
    if (picked === undefined || !candidates.includes(picked)) return { error: '请选择一名其他角色' }
    const target = state.generals[picked]
    if (!target?.alive || target === owner) return
    dealDamage(state, owner, target, 1)
    addLog(state, `【${getGeneralName(owner)}】【振锋】对【${getGeneralName(target)}】造成1点伤害`)
}) as ResponseHandler)

/** 此【杀】结算完成后：按使用者与目标当前手牌数之差结算 */
registerSlashSettledHook((state, card) => {
    const ownerIdx = card.taishiciSpZhenfengOwnerIndex
    const targetIdxs = card.taishiciSpZhenfengTargets
    if (ownerIdx === undefined || !targetIdxs || targetIdxs.length === 0) return
    delete card.taishiciSpZhenfengOwnerIndex
    delete card.taishiciSpZhenfengTargets
    delete card.taishiciSpZhenfengBonusTargets
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    for (const targetIdx of targetIdxs) {
        const target = state.generals[targetIdx]
        if (!target?.alive) continue
        const diff = Math.abs(owner.hand.length - target.hand.length)
        if (diff === 0) {
            const candidates = state.generals
                .map((g, i) => ({ g, i }))
                .filter(({ g, i }) => g.alive && i !== ownerIdx)
                .map(({ i }) => i)
            if (candidates.length === 0) continue
            addLog(state, `【${getGeneralName(owner)}】【振锋】：与【${getGeneralName(target)}】手牌数之差为0，可对一名其他角色造成1点伤害`)
            askChooseTarget(state, owner, `${ZHENFENG}_damage_target`, '振锋',
                '对一名其他角色造成1点伤害', candidates, { taishici_sp_zhenfeng_owner: ownerIdx })
        } else if (diff === 1) {
            addLog(state, `【${getGeneralName(owner)}】【振锋】：与【${getGeneralName(target)}】手牌数之差为1，失去1点体力并摸1张牌，此【杀】不计入次数`)
            loseHp(state, owner, 1)
            if (owner.alive) {
                const drawn = drawForGeneral(state, owner, 1)
                owner.hand.push(...drawn)
                addLog(state, `【${getGeneralName(owner)}】【振锋】摸${drawn.length}张牌`)
            }
            if (card.attackCountedThisTurn) {
                state.attackUsedThisTurn = Math.max(0, state.attackUsedThisTurn - 1)
                card.attackCountedThisTurn = false
                addLog(state, `【${getGeneralName(owner)}】【振锋】：此【杀】不计入次数`)
            }
        } else if (diff === 2) {
            const drawn = drawForGeneral(state, owner, 2)
            owner.hand.push(...drawn)
            addLog(state, `【${getGeneralName(owner)}】【振锋】：与【${getGeneralName(target)}】手牌数之差为2，摸${drawn.length}张牌`)
        } else {
            const before = owner.hp
            recoverHp(state, owner, 1)
            addLog(state, `【${getGeneralName(owner)}】【振锋】：与【${getGeneralName(target)}】手牌数之差为3及以上，回复${owner.hp - before}点体力`)
        }
    }
})

// ─────────────────────────────────────────────────────────────
// 饮战
// ─────────────────────────────────────────────────────────────

const runYinzhan: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, YINZHAN)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || getActiveGeneral(state) !== general) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const phaseKey = currentPhaseKey(state)
    if (general.taishiciSpYinzhanPhase === phaseKey) return { error: '本阶段已发动过【饮战】' }
    const id = (data.cardIds ?? [])[0]
    if (!id) return { error: '请选择一张手牌' }
    const card = general.hand.find((c) => c.id === id)
    if (!card) return { error: '手牌中没有此牌' }
    if (!wineUsableThisTurn(state, general)) return { error: '本阶段已饮过酒' }
    addLog(state, `【${getGeneralName(general)}】【饮战】将${cardFullName(card)}当【酒】使用`)
    const res = deps.useCardAsWine(state, general, card)
    if (res && 'error' in res) return res
    general.taishiciSpYinzhanPhase = phaseKey
    general.taishiciSpYinzhanSlashes = 0
}

registerSkillHandler(YINZHAN, runYinzhan)