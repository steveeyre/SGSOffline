/**
 * 界于禁：镇军 / 毅重（乱斗池）。
 *
 * 镇军（准备阶段）：弃置一名角色 X 张牌（X = 其手牌数 - 体力值，至少 1），
 * 然后选择一项：①你弃置与其中非装备牌数等量张牌；②结束阶段，其摸等量张牌。
 * 口径：X 按「手牌数 - 体力值」算，但弃置时从对方的「手牌 + 装备区」里选，
 * 由发动者本人选择具体弃哪些牌（不自动代选）；对方区域里的牌不足 X 时全弃；
 * ②的摸牌在「本次回合的结束阶段」结算（技能在准备阶段发动，
 * 结束阶段必然还在同一回合内），记账在 `zhenjunEndDraws` 上。
 *
 * 毅重（锁定技）：
 * ①体力值不小于你的角色对你使用黑色【杀】时，令此牌无效 —— 引擎没有「整张牌无效」的对象，
 *   按既有口径落在伤害防止上（与绝围同法），只挡伤害不再挡后续武器效果。
 * ②你对手牌数不大于你的角色使用黑色【杀】时，令此牌不能被响应 —— 记在牌的
 *   `unavoidable` 上（牌级口径：该【杀】的每个目标都不能以【闪】响应）。
 */
import {
    Card, CardCategory, GameState, GeneralInstance, ResponseType,
} from 'sgsoffline-shared'
import { addLog, isSlashLikeCard } from '../game-state'
import { cardFullName, isBlackCard } from '../card-utils'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import {
    clearEquipSlot, discardCardsOf, findCardAnywhere, hasSkill,
} from './base'
import { askChooseTarget, askSkill, drawForGeneral } from './damage'
import { askPickCard } from './skill-primitives'
import { registerDamagePreventHook } from './damage-prevent-hooks'
import { registerCardUseUnavoidableHook } from './card-use-unavoidable'

export const ZHENJUN = 'yujin_jie_zhenjun'
export const YIZHONG = 'yujin_jie_yizhong'

/** 一名角色区域里的牌（手牌 + 装备区） */
function areaCardsOf(g: GeneralInstance): Card[] {
    return [...g.hand, ...Object.values(g.equip).filter((c): c is Card => !!c)]
}

/** 镇军的 X：手牌数减体力值，至少 1 */
function zhenjunX(target: GeneralInstance): number {
    return Math.max(1, target.hand.length - target.hp)
}

/** 从某人区域里弃置一张指定牌（手牌 / 装备区分开处理） */
function discardAreaCard(state: GameState, owner: GeneralInstance, cardId: string): Card | undefined {
    const handIdx = owner.hand.findIndex((c) => c.id === cardId)
    if (handIdx >= 0) {
        const [card] = owner.hand.splice(handIdx, 1)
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

let resumeTurnEndTail: ((state: GameState, general: GeneralInstance) => void) | undefined
export function initYujinJieSkills(deps: { resumeTurnEndTail: (state: GameState, general: GeneralInstance) => void }): void {
    resumeTurnEndTail = deps.resumeTurnEndTail
}

function zhenjunCandidates(state: GameState): number[] {
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && areaCardsOf(g).length > 0)
        .map(({ i }) => i)
}

function askZhenjun(state: GameState, general: GeneralInstance, phase: 'prepare' | 'end'): boolean {
    const cands = zhenjunCandidates(state)
    if (cands.length === 0) return false
    if (phase === 'prepare') general.zhenjunPrepareTurn = state.turnSerial
    else general.zhenjunEndTurn = state.turnSerial
    askSkill(state, general, `${ZHENJUN}_ask`, '镇军',
        '弃置一名角色 X 张牌（X 为其手牌数减体力值且至少为1），若其中没有装备牌，选择一项：1.你弃置一张牌；2.该角色摸 X 张牌', {
            options: [{ action: 'accept', label: '发动镇军' }, { action: 'decline', label: '放弃' }],
            yujin_jie_zhenjun_phase: phase,
        })
    return true
}

function resumeZhenjunEnd(state: GameState, general: GeneralInstance, phase: 'prepare' | 'end'): void {
    if (phase !== 'end') return
    if (state.pendingResponseQueue.length > 0) return
    resumeTurnEndTail?.(state, general)
}

/** 准备阶段：镇军 */
export function maybeZhenjunPrepare(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, ZHENJUN)) return false
    if (general.zhenjunPrepareTurn === state.turnSerial) return false
    return askZhenjun(state, general, 'prepare')
}

/** 结束阶段：镇军 */
export function maybeZhenjunEndPhase(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, ZHENJUN)) return false
    if (general.zhenjunEndTurn === state.turnSerial) return false
    return askZhenjun(state, general, 'end')
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${ZHENJUN}_ask`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHENJUN)
    const phase = (ctx.yujin_jie_zhenjun_phase ?? 'prepare') as 'prepare' | 'end'
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'accept') {
        resumeZhenjunEnd(state, general, phase)
        return
    }
    if (!general.alive) {
        resumeZhenjunEnd(state, general, phase)
        return
    }
    const cands = zhenjunCandidates(state)
    if (cands.length === 0) {
        resumeZhenjunEnd(state, general, phase)
        return
    }
    askChooseTarget(state, general, `${ZHENJUN}_target`, '镇军',
        '选择一名有牌的角色：弃置其 X 张牌（X 为其手牌数减体力值，至少1），若其中没有装备牌再选择一项', cands, {
            yujin_jie_zhenjun_phase: phase,
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${ZHENJUN}_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHENJUN)
    const phase = (ctx.yujin_jie_zhenjun_phase ?? 'prepare') as 'prepare' | 'end'
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标已阵亡' }
    state.pendingResponseQueue.shift()
    const x = zhenjunX(target)
    const take = Math.min(x, areaCardsOf(target).length)
    if (take <= 0) {
        resumeZhenjunEnd(state, general, phase)
        return
    }
    // 由发动者本人逐张选择要弃置的目标区域牌（手牌 / 装备区），不自动代选
    askPickCard(state, general, `${ZHENJUN}_discard`, '镇军',
        `选择弃置【${getGeneralName(target)}】的 ${take} 张牌（X=${x}）`, {
            count: take,
            minCount: take,
            mode: 'discard',
            candidateCardIds: areaCardsOf(target).map((c) => c.id),
            extra: {
                areaOwnerIndex: idx,
                yujin_jie_zhenjun_target: idx,
                yujin_jie_zhenjun_x: x,
                yujin_jie_zhenjun_phase: phase,
            },
            immediate: true,
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${ZHENJUN}_discard`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHENJUN)
    const phase = (ctx.yujin_jie_zhenjun_phase ?? 'prepare') as 'prepare' | 'end'
    const idx = Number(ctx.yujin_jie_zhenjun_target ?? -1)
    const x = Math.max(1, Number(ctx.yujin_jie_zhenjun_x ?? 1))
    const target = state.generals[idx]
    if (!target?.alive) {
        state.pendingResponseQueue.shift()
        resumeZhenjunEnd(state, general, phase)
        return
    }
    const area = areaCardsOf(target)
    const take = Math.min(x, area.length)
    const rawIds = (Array.isArray(data.cardIds) ? data.cardIds : data.cardId ? [data.cardId] : []) as string[]
    const ids = [...new Set(rawIds)]
    if (ids.length !== take) return { error: `请选择${take}张牌` }
    if (ids.some((id) => !area.some((c) => c.id === id))) return { error: '选择的牌不在目标区域内' }
    state.pendingResponseQueue.shift()
    const discarded: Card[] = []
    for (const id of ids) {
        const gone = discardAreaCard(state, target, id)
        if (gone) discarded.push(gone)
    }
    const equipCount = discarded.filter((c) => c.category === CardCategory.EQUIPMENT).length
    const nonEquip = discarded.length - equipCount
    addLog(state, `【${getGeneralName(general)}】【镇军】弃置【${getGeneralName(target)}】${discarded.length}张牌，其中装备牌 ${equipCount} 张`)
    if (equipCount > 0) {
        resumeZhenjunEnd(state, general, phase)
        return
    }
    askSkill(state, general, `${ZHENJUN}_mode`, '镇军',
        `选择一项：1.你弃置一张牌；2.【${getGeneralName(target)}】摸 ${x} 张牌`, {
            mandatory: true,
            options: [
                { action: 'selfDiscard', label: '你弃置一张牌' },
                { action: 'endDraw', label: `该角色摸${x}张牌` },
            ],
            yujin_jie_zhenjun_target: idx,
            yujin_jie_zhenjun_x: x,
            yujin_jie_zhenjun_nonEquip: nonEquip,
            yujin_jie_zhenjun_phase: phase,
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${ZHENJUN}_mode`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHENJUN)
    const idx = Number(ctx.yujin_jie_zhenjun_target ?? -1)
    const x = Math.max(1, Number(ctx.yujin_jie_zhenjun_x ?? ctx.yujin_jie_zhenjun_nonEquip ?? 1))
    const phase = (ctx.yujin_jie_zhenjun_phase ?? 'prepare') as 'prepare' | 'end'
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    if (action === 'endDraw') {
        const target = state.generals[idx]
        if (target?.alive) {
            const drawn = drawForGeneral(state, target, x)
            target.hand.push(...drawn)
            addLog(state, `【${getGeneralName(general)}】【镇军】令【${getGeneralName(target)}】摸${drawn.length}张牌`)
        }
        resumeZhenjunEnd(state, general, phase)
        return
    }
    if (action !== 'selfDiscard') {
        resumeZhenjunEnd(state, general, phase)
        return
    }
    const selfCards = areaCardsOf(general).map((c) => c.id)
    if (selfCards.length === 0) {
        resumeZhenjunEnd(state, general, phase)
        return
    }
    askPickCard(state, general, `${ZHENJUN}_selfDiscard`, '镇军',
        '弃置你自己的 1 张牌', {
            count: 1,
            mode: 'discard',
            candidateCardIds: selfCards,
            extra: { yujin_jie_zhenjun_phase: phase },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${ZHENJUN}_selfDiscard`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHENJUN)
    const phase = (ctx.yujin_jie_zhenjun_phase ?? 'prepare') as 'prepare' | 'end'
    const cands = ctx.candidateCardIds ?? []
    const picked = ((data.cardIds as string[] | undefined) ?? []).filter((id) => cands.includes(id))
    if (picked.length < 1) return { error: '需要弃置 1 张牌' }
    state.pendingResponseQueue.shift()
    const gone = picked.slice(0, 1)
        .map((id) => discardAreaCard(state, general, id))
        .filter((c): c is Card => !!c)
    addLog(state, `【${getGeneralName(general)}】【镇军】弃置自己${gone.length}张牌`)
    resumeZhenjunEnd(state, general, phase)
}) as ResponseHandler)

/** 结束阶段：把旧版镇军②记下的摸牌发出去（保留兼容旧存档） */
export function settleZhenjunEndDraws(state: GameState, general: GeneralInstance): void {
    if (!general.alive) return
    const list = general.zhenjunEndDraws ?? []
    if (list.length === 0) return
    general.zhenjunEndDraws = []
    for (const { index, count } of list) {
        const target = state.generals[index]
        if (!target?.alive || count <= 0) continue
        const drawn = drawForGeneral(state, target, count)
        target.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【镇军】结束阶段，【${getGeneralName(target)}】摸${drawn.length}张牌`)
    }
}
// ── 毅重 ────────────────────────────────────────────────────

/** ①体力值不小于你的角色对你使用黑色【杀】→ 令此牌无效（伤害层级） */
registerDamagePreventHook('weimu', 5, (ctx) => {
    const { state, attacker, target, damageCardId } = ctx
    if (!attacker || !attacker.alive || !target.alive) return false
    if (!hasSkill(target, YIZHONG)) return false
    if (attacker.hp < target.hp) return false
    if (!damageCardId) return false
    const card = findCardAnywhere(state, damageCardId)
    if (!card || !isSlashLikeCard(card) || !isBlackCard(card)) return false
    addLog(state, `【${getGeneralName(target)}】【毅重】令【${getGeneralName(attacker)}】的黑色${cardFullName(card)}无效`)
    return true
})

/**
 * ②你使用黑色【杀】指定手牌数不大于你的角色为目标后 → 此牌不能被响应。
 * 牌级口径（见文件头）：通过 `card-use-unavoidable` 钩子在合法性校验后挂到牌上。
 */
export function maybeYizhongUnavoidable(state: GameState, general: GeneralInstance, card: Card, targets: GeneralInstance[]): void {
    if (!general.alive || !hasSkill(general, YIZHONG)) return
    if (!isSlashLikeCard(card) || !isBlackCard(card)) return
    const hit = targets.filter((t) => t.alive && t.hand.length <= general.hand.length)
    if (hit.length === 0) return
    card.unavoidable = true
    addLog(state, `【${getGeneralName(general)}】【毅重】令${cardFullName(card)}不能被响应`)
}

registerCardUseUnavoidableHook((state, general, card, targets) => {
    maybeYizhongUnavoidable(state, general, card, targets)
})
