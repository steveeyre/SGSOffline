/**
 * 界于禁：镇军 / 毅重（乱斗池第二十一批）。
 *
 * 镇军（准备阶段）：弃置一名角色 X 张牌（X = 其手牌数 - 体力值，至少 1），
 * 然后选择一项：①你弃置与其中非装备牌数等量张牌；②结束阶段，其摸等量张牌。
 * 口径：X 按「手牌数 - 体力值」算，但弃置时从对方的「手牌 + 装备区」里选，
 * 对方区域里的牌不足 X 时全弃；②的摸牌在「本次回合的结束阶段」结算（技能在准备阶段发动，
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
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import {
    cardKeepValue, clearEquipSlot, discardCardsOf, findCardAnywhere, hasSkill,
} from './base'
import { askChooseTarget, askSkill, drawForGeneral } from './damage'
import { discardRandomHandCardOf } from './respond'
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

/** 准备阶段：镇军 */
export function maybeZhenjunPrepare(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, ZHENJUN)) return
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && areaCardsOf(g).length > 0)
        .map(({ i }) => i)
    if (cands.length === 0) return
    general.zhenjunEndDraws = []
    askSkill(state, general, `${ZHENJUN}_ask`, '镇军',
        '弃置一名角色 X 张牌（X 为其手牌数减体力值且至少为1），然后选择一项：1.你弃置与其中非装备牌数等量张牌；2.结束阶段，其摸等量张牌',
        { options: [{ action: 'accept', label: '发动镇军' }, { action: 'decline', label: '放弃' }] })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${ZHENJUN}_ask`, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'accept') return
    if (!general.alive) return
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && areaCardsOf(g).length > 0)
        .map(({ i }) => i)
    if (cands.length === 0) return
    askChooseTarget(state, general, `${ZHENJUN}_target`, '镇军',
        '选择一名有牌的角色：弃置其 X 张牌（X 为其手牌数减体力值，至少1）', cands)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${ZHENJUN}_target`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标已阵亡' }
    state.pendingResponseQueue.shift()
    const take = Math.min(zhenjunX(target), areaCardsOf(target).length)
    if (take <= 0) return
    // 口径同破军：装备区是明牌，按价值从高到低先弃；手牌对发动者是暗牌，逐张随机弃
    const discarded: Card[] = []
    const equips = (Object.values(target.equip).filter((c): c is Card => !!c))
        .sort((a, b) => cardKeepValue(b) - cardKeepValue(a))
    for (const c of equips) {
        if (discarded.length >= take) break
        const gone = discardAreaCard(state, target, c.id)
        if (gone) discarded.push(gone)
    }
    while (discarded.length < take && target.hand.length > 0) {
        const gone = discardRandomHandCardOf(state, general, target)
        if (!gone) break
        discarded.push(gone)
    }
    const nonEquip = discarded.filter((c) => c.category !== CardCategory.EQUIPMENT).length
    addLog(state, `【${getGeneralName(general)}】【镇军】弃置【${getGeneralName(target)}】${discarded.length}张牌，其中非装备牌 ${nonEquip} 张`)
    // 选择一项
    askSkill(state, general, `${ZHENJUN}_mode`, '镇军',
        `选择一项：1.你弃置 ${nonEquip} 张牌；2.结束阶段，【${getGeneralName(target)}】摸 ${nonEquip} 张牌`, {
            options: [
                { action: 'selfDiscard', label: `你弃置${nonEquip}张牌` },
                { action: 'endDraw', label: `结束阶段其摸${nonEquip}张牌` },
            ],
            yujin_jie_zhenjun_target: idx,
            yujin_jie_zhenjun_nonEquip: nonEquip,
        })
}) as ResponseHandler)


registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${ZHENJUN}_mode`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const idx = Number(ctx.yujin_jie_zhenjun_target ?? -1)
    const nonEquip = Number(ctx.yujin_jie_zhenjun_nonEquip ?? 0)
    state.pendingResponseQueue.shift()
    if (nonEquip <= 0) return
    const action = String(data.action ?? '')
    if (action === 'endDraw') {
        const target = state.generals[idx]
        if (target?.alive) {
            general.zhenjunEndDraws = [...(general.zhenjunEndDraws ?? []), { index: idx, count: nonEquip }]
            addLog(state, `【${getGeneralName(general)}】【镇军】令【${getGeneralName(target)}】于结束阶段摸${nonEquip}张牌`)
        }
        return
    }
    if (action !== 'selfDiscard') return
    const selfCards = areaCardsOf(general).map((c) => c.id)
    if (selfCards.length === 0) return
    askPickCard(state, general, `${ZHENJUN}_selfDiscard`, '镇军',
        `弃置你自己的 ${Math.min(nonEquip, selfCards.length)} 张牌`, {
            count: Math.min(nonEquip, selfCards.length),
            mode: 'discard',
            candidateCardIds: selfCards,
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${ZHENJUN}_selfDiscard`, ((state, general, pending, data) => {
    const cands = (pendingCtx(pending).candidateCardIds as string[] | undefined) ?? []
    const picked = ((data.cardIds as string[] | undefined) ?? []).filter((id) => cands.includes(id))
    const need = Math.min(Number(pendingCtx(pending).count ?? 1), cands.length)
    if (picked.length < need) return { error: `需要弃置 ${need} 张牌` }
    state.pendingResponseQueue.shift()
    const gone = picked.slice(0, need)
        .map((id) => discardAreaCard(state, general, id))
        .filter((c): c is Card => !!c)
    addLog(state, `【${getGeneralName(general)}】【镇军】弃置自己${gone.length}张牌`)
}) as ResponseHandler)

/** 结束阶段：把镇军②记下的摸牌发出去（由 turn-finish 调用） */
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

/** 供【杀】结算复用的判定（无日志版本，供候选层使用） */
export function yizhongBlocksDodge(general: GeneralInstance, card: Card): boolean {
    return hasSkill(general, YIZHONG) && isSlashLikeCard(card) && isBlackCard(card)
}
