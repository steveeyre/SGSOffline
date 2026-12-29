/**
 * 技能实现：傅肜（益烈 / 断拒）与诸葛诞（功獒 / 举义 / 崩坏 / 威重）。
 *
 * 益烈：主动技，将所有手牌当作一张无视距离、至多等量目标的【杀】使用；
 *   结算结束后可体力上限-1并将手牌摸至体力上限。
 * 断拒：每回合限一次，将所有手牌当作【闪】使用（单目标【杀】与万箭齐发两条响应路径），
 *   摸等量减一张牌，然后可使用一张牌或弃置一名其他角色装备区的一张牌。
 * 功獒：濒死开始钩子，每名其他角色首次进入濒死时加1上限并回复1体力。
 * 举义：准备阶段觉醒（在 turn-start-phase 内联判定），摸至上限并获得【崩坏】【威重】。
 * 崩坏：结束阶段触发在 turn-end-phase，选项在 options.ts。
 * 威重：体力上限变化时摸两张牌（接入 base.ts 的 changeMaxHp）。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, GameState, GeneralInstance,
    ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName, isSlashCard } from '../card-utils'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse } from '../skill-registry'
import { askSkill, drawForGeneral, removeCardFromHandOrEquip } from './damage'
import { askPickCard } from './skill-primitives'
import { changeMaxHp, discardCardsOf, hasSkill, indexOfGeneral, recoverHp, virtualCardRegistry } from './base'
import { dispatchCardUse, handleBasicCard, isAoeTrickCard, slashQuotaThisTurn, virtualSlashTargetIndices } from './card-play'
import { cardUseInfoOutsideAction } from '../legal-actions'
import { registerSlashSettledHook } from './card-used-hooks'
import { registerDyingStartHook } from './dying-hooks'

export const FURONG_YILIE = 'furong_yilie'
export const FURONG_DUANJU = 'furong_duanju'
const FUTONG_YILIE_FOLLOWUP = 'furong_yilie_followup'
const FUTONG_DUANJU_FOLLOWUP = 'furong_duanju_followup'
const FUTONG_DUANJU_USE = 'furong_duanju_use'
const FUTONG_DUANJU_TARGET = 'furong_duanju_target'
const FUTONG_DUANJU_EQUIP = 'furong_duanju_equip'
export const ZHUGEDAN_GONGAO = 'zhugedan_gongao'

function readIds(data: object): string[] {
    const d = data as Record<string, unknown>
    const raw = (d.cardIds as string[] | undefined) ?? (d.cardId ? [String(d.cardId)] : [])
    return [...new Set(raw.map(String))]
}

// ─────────────────────────────────────────────────────────────
// 傅肜 · 益烈
// ─────────────────────────────────────────────────────────────

registerSkillHandler(FURONG_YILIE, (state, general) => {
    if (!hasSkill(general, FURONG_YILIE)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段发动' }
    if (state.activeGeneralIndex !== indexOfGeneral(state, general)) return { error: '只能在自己的出牌阶段发动' }
    if (general.hand.length === 0) return { error: '没有手牌可以当作【杀】使用' }
    if (general.cannotSlashTurn) return { error: '本回合不能使用【杀】' }
    if (general.mumuNoSlashPhase) return { error: '本阶段不能使用【杀】' }
    if (state.attackUsedThisTurn >= slashQuotaThisTurn(state, general)) {
        return { error: `本回合最多使用 ${slashQuotaThisTurn(state, general)} 张【杀】` }
    }
    const candidates = virtualSlashTargetIndices(state, general)
    if (candidates.length === 0) return { error: '没有可指定的目标' }
    const maxPicks = Math.min(general.hand.length, candidates.length)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: FURONG_YILIE,
            skillName: '益烈',
            description: `将所有手牌（${general.hand.length}张）当作【杀】使用，选择至多${maxPicks}名目标`,
            candidateIndices: candidates,
            multi: true,
            maxPicks,
            mandatory: true,
        },
    })
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, FURONG_YILIE, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const idxs = ((data.targetIndices as number[] | undefined)
        ?? (data.targetIndex !== undefined ? [data.targetIndex as number] : [])).map(Number)
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    const maxPicks = (ctx.maxPicks as number | undefined) ?? 1
    if (idxs.length === 0) return { error: '请至少选择一名目标' }
    if (idxs.length > maxPicks) return { error: `至多选择${maxPicks}名目标` }
    if (new Set(idxs).size !== idxs.length) return { error: '目标不能重复' }
    if (idxs.some(i => !cands.includes(i) || !state.generals[i]?.alive)) return { error: '目标无效' }
    if (general.hand.length === 0) return { error: '没有手牌可以当作【杀】使用' }
    if (general.cannotSlashTurn || general.mumuNoSlashPhase) return { error: '当前不能使用【杀】' }
    if (state.attackUsedThisTurn >= slashQuotaThisTurn(state, general)) {
        return { error: `本回合最多使用 ${slashQuotaThisTurn(state, general)} 张【杀】` }
    }
    state.pendingResponseQueue.shift()
    const cost = [...general.hand]
    general.hand = []
    discardCardsOf(state, general, cost)
    const vc: Card = {
        id: `virtual_yilie_slash_${state.log.length}_${indexOfGeneral(state, general)}`,
        suit: CardSuit.NONE,
        value: 1,
        category: CardCategory.BASIC,
        name: BasicCardName.ATTACK,
        virtual: true,
        noRange: true,
        slashMaxTargetsOverride: cost.length,
    }
    virtualCardRegistry.set(vc.id, vc)
    general.futongYilieSlashId = vc.id
    addLog(state, `【${getGeneralName(general)}】发动【益烈】，将 ${cost.length} 张手牌当【杀】对${idxs.map(i => `【${getGeneralName(state.generals[i])}】`).join('、')}使用`)
    const res = handleBasicCard(state, general, vc, -1, idxs.map(i => state.generals[i]))
    if (res && 'error' in res) addLog(state, `【益烈】${res.error}`)
})

registerSlashSettledHook((state, card) => {
    const owner = state.generals.find(g => g.alive && g.futongYilieSlashId === card.id)
    if (!owner) return
    owner.futongYilieSlashId = undefined
    askSkill(
        state, owner, FUTONG_YILIE_FOLLOWUP, '益烈',
        '是否体力上限-1，并将手牌摸至体力上限？',
        {
            options: [
                { action: 'confirm', label: '体力上限-1，将手牌摸至体力上限' },
                { action: 'decline', label: '不发动' },
            ],
            // 上下文不需要额外字段：确认者就是技能拥有者
        },
    )
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, FUTONG_YILIE_FOLLOWUP, (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'confirm') return
    if (!general.alive) return
    changeMaxHp(state, general, -1)
    const need = Math.max(0, general.maxHp - general.hand.length)
    const drawn = need > 0 ? drawForGeneral(state, general, need) : []
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【益烈】体力上限-1，将手牌摸至${general.maxHp}张（摸${drawn.length}张）`)
})

// ─────────────────────────────────────────────────────────────
// 傅肜 · 断拒
// ─────────────────────────────────────────────────────────────

export function performFutongDuanju(state: GameState, general: GeneralInstance): { error: string } | void {
    if (!hasSkill(general, FURONG_DUANJU)) return { error: '你没有此技能' }
    if ((general.futongDuanjuTurn ?? -1) === state.turnSerial) return { error: '本回合已发动过【断拒】' }
    if (general.hand.length === 0) return { error: '没有手牌可以当作【闪】使用' }
    const used = [...general.hand]
    general.hand = []
    general.futongDuanjuTurn = state.turnSerial
    discardCardsOf(state, general, used)
    const drawn = Math.max(0, used.length - 1)
    if (drawn > 0) general.hand.push(...drawForGeneral(state, general, drawn))
    addLog(state, `【${getGeneralName(general)}】发动【断拒】，将 ${used.length} 张手牌当【闪】使用，摸${drawn}张牌`)
    const usableHand = general.hand.filter(c => cardUseInfoOutsideAction(state, general, c).usable)
    const equipTargets = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, general)
            && Object.values(g.equip).some(c => !!c))
        .map(({ i }) => i)
    if (usableHand.length === 0 && equipTargets.length === 0) return
    const options: Array<{ action: string; label: string }> = []
    if (usableHand.length > 0) options.push({ action: 'use', label: '使用一张牌' })
    if (equipTargets.length > 0) options.push({ action: 'discardEquip', label: '弃置一名其他角色装备区的一张牌' })
    options.push({ action: 'decline', label: '不操作' })
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: FUTONG_DUANJU_FOLLOWUP,
            skillName: '断拒',
            description: '然后你可以使用一张牌，或弃置一名其他角色装备区的一张牌',
            options,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, FUTONG_DUANJU_FOLLOWUP, (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    if (action === 'decline' || !general.alive) return
    if (action === 'use') {
        const usable = general.hand.filter(c => cardUseInfoOutsideAction(state, general, c).usable)
        if (usable.length === 0) return
        askPickCard(state, general, FUTONG_DUANJU_USE, '断拒', '选择一张牌使用', {
            count: 1, mode: 'use', candidateCardIds: usable.map(c => c.id),
        })
        return
    }
    if (action === 'discardEquip') {
        const selfIdx = indexOfGeneral(state, general)
        const cands = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => g.alive && i !== selfIdx && Object.values(g.equip).some(c => !!c))
            .map(({ i }) => i)
        if (cands.length === 0) return
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: selfIdx,
            context: {
                skillId: FUTONG_DUANJU_TARGET,
                skillName: '断拒',
                description: '选择一名其他角色，弃置其装备区的一张牌',
                candidateIndices: cands,
            },
        })
    }
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, FUTONG_DUANJU_TARGET, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const tIdx = (data.targetIndex as number | undefined) ?? (data.targetIndices as number[] | undefined)?.[0]
    if (tIdx === undefined) return { error: '请选择一名其他角色' }
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    if (!cands.includes(tIdx)) return { error: '目标无效' }
    const target = state.generals[tIdx]
    const equipIds = Object.values(target?.equip ?? {}).filter((c): c is Card => !!c).map(c => c.id)
    if (!target?.alive || equipIds.length === 0) return { error: '该角色装备区没有牌' }
    state.pendingResponseQueue.shift()
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: FUTONG_DUANJU_EQUIP,
            skillName: '断拒',
            description: `弃置【${getGeneralName(target)}】装备区里的一张牌`,
            count: 1,
            mode: 'discard',
            candidateCardIds: equipIds,
            areaOwnerIndex: tIdx,
        },
    })
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, FUTONG_DUANJU_EQUIP, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = readIds(data)
    if (ids.length !== 1) return { error: '请选择一张装备牌' }
    const ownerIdx = ctx.areaOwnerIndex as number | undefined
    const owner = ownerIdx !== undefined ? state.generals[ownerIdx] : undefined
    if (!owner?.alive) return { error: '目标已不在场' }
    const equip = Object.values(owner.equip).find((c): c is Card => !!c && c.id === ids[0])
    if (!equip) return { error: '请选择其装备区里的一张牌' }
    state.pendingResponseQueue.shift()
    const removed = removeCardFromHandOrEquip(state, owner, equip.id)
    if (removed && 'error' in removed) return { error: removed.error }
    addLog(state, `【${getGeneralName(general)}】【断拒】弃置了【${getGeneralName(owner)}】装备区里的${cardFullName(equip)}`)
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, FUTONG_DUANJU_USE, (state, general, pending, data) => {
    const ids = readIds(data)
    if (ids.length !== 1) return { error: '请选择一张牌' }
    const card = general.hand.find(c => c.id === ids[0])
    if (!card) return { error: '请选择一张手牌' }
    const info = cardUseInfoOutsideAction(state, general, card)
    if (!info.usable) return { error: info.reason ?? '当前不能使用这张牌' }
    state.pendingResponseQueue.shift()
    const autoTargets = isAoeTrickCard(card)
        || info.targets.length === 0
        || (info.targets.length === 1 && info.targets[0] === indexOfGeneral(state, general))
    if (!autoTargets) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: FUTONG_DUANJU_TARGET + '_use',
                skillName: '断拒',
                description: `选择${cardFullName(card)}的目标`,
                candidateIndices: info.targets,
                furong_duanju_use_cardId: card.id,
            },
        })
        return
    }
    const outcome = dispatchFutongUseCard(state, general, card, info.targets)
    if (outcome && 'error' in outcome) addLog(state, `【断拒】${outcome.error}`)
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, FUTONG_DUANJU_TARGET + '_use', (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const tIdx = (data.targetIndex as number | undefined) ?? (data.targetIndices as number[] | undefined)?.[0]
    if (tIdx === undefined) return { error: '请选择目标' }
    const cardId = ctx.furong_duanju_use_cardId as string | undefined
    const card = cardId ? general.hand.find(c => c.id === cardId) : undefined
    if (!card) return { error: '这张牌已不在手牌中' }
    const info = cardUseInfoOutsideAction(state, general, card)
    if (!info.usable) return { error: info.reason ?? '当前不能使用这张牌' }
    if (!info.targets.includes(tIdx)) return { error: '目标无效' }
    state.pendingResponseQueue.shift()
    const outcome = dispatchFutongUseCard(state, general, card, [tIdx])
    if (outcome && 'error' in outcome) addLog(state, `【断拒】${outcome.error}`)
})

function dispatchFutongUseCard(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targetIdxs: number[],
): { error: string } | void {
    const idx = general.hand.findIndex(c => c.id === card.id)
    if (idx < 0) return { error: '这张牌已不在手牌中' }
    const targets = targetIdxs.map(i => state.generals[i]).filter((g): g is GeneralInstance => !!g && g.alive)
    addLog(state, `【${getGeneralName(general)}】【断拒】使用${cardFullName(card)}`)
    const outcome = dispatchCardUse(state, general, card, idx, targets)
    if (outcome && 'error' in outcome) return outcome
}

// 单目标【杀】的 DODGE 响应入口（dodge-response.ts 调用）
export function applyFutongDuanjuDodge(state: GameState, general: GeneralInstance): { error: string } | void {
    return performFutongDuanju(state, general)
}

// 万箭齐发等 AOE 的虚拟【闪】响应入口（respond-batch.ts 的 tryAoeVirtualDodge 调用）
export function applyFutongDuanjuAoeDodge(state: GameState, general: GeneralInstance): { error: string } | void {
    return performFutongDuanju(state, general)
}

// ─────────────────────────────────────────────────────────────
// 诸葛诞 · 功獒
// ─────────────────────────────────────────────────────────────

registerDyingStartHook(60, (state, dying) => {
    for (const owner of state.generals) {
        if (!owner.alive || owner === dying || !hasSkill(owner, ZHUGEDAN_GONGAO)) continue
        const dyingIdx = state.generals.indexOf(dying)
        const seen = owner.zhugedanGongaoSeats ?? []
        if (seen.includes(dyingIdx)) continue
        owner.zhugedanGongaoSeats = [...seen, dyingIdx]
        changeMaxHp(state, owner, 1)
        recoverHp(state, owner, 1)
        addLog(state, `【${getGeneralName(owner)}】【功獒】一名其他角色首次进入濒死，增加1点体力上限并回复1点体力（${owner.hp}/${owner.maxHp}）`)
    }
    return false
})