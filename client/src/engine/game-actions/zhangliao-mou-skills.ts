import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能实现：谋张辽（突袭 / 登锋）。
 *
 * 突袭没有发动时机可选：它挂在 respond-batch 的「获得手牌」统一差集钩子上，
 * 由 maybeZhangliaoMouTuxi 判断本回合次数与「不因此技能获得」——
 * 本技能获得的牌会记进 tuxiMouIgnoreIds，重铸摸到的牌同样记进去，
 * 否则一次结算会反复触发自己。
 *
 * 登锋在准备阶段由 turn-start-phase 询问：选项 → 目标 → （选项1/背水）选装备牌。
 */
import { Card, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog, isSlashLikeCard } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { randomInt } from '../rng'
import { drawCards } from '../deck'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { registerSkillOption, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { detachCardFromHandOrEquip, discardCardsOf, equipCardsOf, hasSkill, indexOfGeneral } from './base'
import { loseHp } from './damage'

const TUXI = 'zhangliao_mou_tuxi'
const DENGFENG = 'zhangliao_mou_dengfeng'
const TUXI_LIMIT = 2

export interface ZhangliaoMouSkillDeps {
    continueFromPrepPhase: (state: GameState) => void
}

let deps: ZhangliaoMouSkillDeps = { continueFromPrepPhase: () => {} }

export function initZhangliaoMouSkills(d: ZhangliaoMouSkillDeps): void {
    deps = d
}

// ─────────────────────────────────────────────────────────────
// 谋张辽 · 突袭
// ─────────────────────────────────────────────────────────────

/** 突袭：本回合获得牌后（不因此技能）询问一次，限两次 */
export function maybeZhangliaoMouTuxi(
    state: GameState,
    owner: GeneralInstance,
    gainedIds: string[],
): void {
    if (!owner.alive || !hasSkill(owner, TUXI)) return
    const ownIdx = indexOfGeneral(state, owner)
    if (state.activeGeneralIndex !== ownIdx) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === TUXI)) return
    if (owner.tuxiMouTurn === state.turnSerial && (owner.tuxiMouUses ?? 0) >= TUXI_LIMIT) return
    const ignored = new Set(owner.tuxiMouIgnoreIds ?? [])
    const gainIds = gainedIds.filter(id => !ignored.has(id) && owner.hand.some(c => c.id === id))
    if (gainIds.length === 0) return
    if (!state.generals.some((g, i) => g.alive && i !== ownIdx && g.hand.length > 0)) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownIdx,
        context: {
            skillId: TUXI,
            skillName: '突袭',
            description: `将本次获得的${gainIds.length}张牌置入弃牌堆，然后获得等量名其他角色各一张手牌`,
            zhangliao_mou_tuxi_gainIds: gainIds,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【突袭】`)
}

const confirmTuxi: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const ctx = skillPendingCtx(pending, TUXI)
    const ids = (ctx.zhangliao_mou_tuxi_gainIds ?? []).filter(id => general.hand.some(c => c.id === id))
    if (ids.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${TUXI}_pick`,
            skillName: '突袭',
            description: '将本次获得的若干张牌置入弃牌堆（至少一张；X 即置入弃牌堆的牌数）',
            count: ids.length,
            minCount: 1,
            mode: 'discard',
            candidateCardIds: ids,
            zhangliao_mou_tuxi_gainIds: ids,
        },
    })
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, TUXI, confirmTuxi)

const pickTuxi: ResponseHandler = (state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, TUXI)
    if (data.action === 'decline') {
        state.pendingResponseQueue.shift()
        return
    }
    const allowed = new Set(ctx.zhangliao_mou_tuxi_gainIds ?? [])
    const ids = [...new Set(data.cardIds ?? (data.cardId ? [data.cardId] : []))]
        .filter(id => allowed.has(id))
    if (ids.length === 0) return { error: '请至少选择一张本次获得的牌置入弃牌堆' }
    state.pendingResponseQueue.shift()
    const discarded: Card[] = []
    for (const id of ids) {
        const i = general.hand.findIndex(c => c.id === id)
        if (i < 0) continue
        discarded.push(...general.hand.splice(i, 1))
    }
    if (discarded.length === 0) return
    discardCardsOf(state, general, discarded)
    if (general.tuxiMouTurn !== state.turnSerial) {
        general.tuxiMouTurn = state.turnSerial
        general.tuxiMouUses = 0
    }
    general.tuxiMouUses = (general.tuxiMouUses ?? 0) + 1
    const x = discarded.length
    const ownIdx = indexOfGeneral(state, general)
    // 发动次数由 SKILL_ACTIVATE_CONFIRM 的统一钩子记（确认即一次）；
    // 这里及后续「获得 / 重铸」都只是同一次发动的明细，带上 skillName 供复盘，不再参与计数。
    addLog(state, `【${getGeneralName(general)}】【突袭】将${x}张牌置入弃牌堆（X=${x}）`,
        { actorSeat: ownIdx, skillName: '突袭' })
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== ownIdx && g.hand.length > 0)
        .map(({ i }) => i)
    const maxPicks = Math.min(x, candidates.length)
    if (maxPicks <= 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: ownIdx,
        context: {
            skillId: `${TUXI}_target`,
            skillName: '突袭',
            description: `选择至多${maxPicks}名有手牌的其他角色，各获得其一张手牌`,
            candidateIndices: candidates,
            multi: true,
            mandatory: true,
            maxPicks,
            zhangliao_mou_tuxi_discardCount: x,
        },
    })
}
registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${TUXI}_pick`, pickTuxi)

const chooseTuxiTargets: ResponseHandler = (state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, TUXI)
    state.pendingResponseQueue.shift()
    const allowed = new Set(ctx.candidateIndices ?? [])
    const maxPicks = Math.max(0, ctx.zhangliao_mou_tuxi_discardCount ?? 0)
    const raw = data.targetIndices ?? (data.targetIndex !== undefined ? [data.targetIndex] : [])
    const picks = [...new Set(raw)].filter(i => allowed.has(i)).slice(0, maxPicks)
    const taken: Card[] = []
    for (const ti of picks) {
        const victim = state.generals[ti]
        if (!victim?.alive || victim.hand.length === 0) continue
        const card = victim.hand.splice(randomInt(victim.hand.length), 1)[0]
        general.hand.push(card)
        taken.push(card)
        addLog(state, `【${getGeneralName(general)}】【突袭】获得【${getGeneralName(victim)}】的${cardFullName(card)}`)
    }
    if (taken.length === 0) return
    general.tuxiMouIgnoreIds = [...(general.tuxiMouIgnoreIds ?? []), ...taken.map(c => c.id)]
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${TUXI}_recast`,
            skillName: '突袭',
            description: '重铸其中任意张牌（弃置并摸一张牌，可放弃）',
            count: taken.length,
            mode: 'discard',
            candidateCardIds: taken.map(c => c.id),
            zhangliao_mou_tuxi_gainIds: taken.map(c => c.id),
        },
    })
}
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${TUXI}_target`, chooseTuxiTargets)

const recastTuxi: ResponseHandler = (state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, TUXI)
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const allowed = new Set(ctx.zhangliao_mou_tuxi_gainIds ?? [])
    const ids = [...new Set(data.cardIds ?? (data.cardId ? [data.cardId] : []))]
        .filter(id => allowed.has(id))
    const discarded: Card[] = []
    for (const id of ids) {
        const i = general.hand.findIndex(c => c.id === id)
        if (i < 0) continue
        discarded.push(...general.hand.splice(i, 1))
    }
    if (discarded.length === 0) return
    enterDiscardPile(state, ...discarded)
    const drawn = drawCards(state, discarded.length)
    general.hand.push(...drawn)
    general.tuxiMouIgnoreIds = [...(general.tuxiMouIgnoreIds ?? []), ...drawn.map(c => c.id)]
    addLog(state, `【${getGeneralName(general)}】【突袭】重铸${discarded.length}张牌，摸了${drawn.length}张牌`)
}
registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${TUXI}_recast`, recastTuxi)

// ─────────────────────────────────────────────────────────────
// 谋张辽 · 登锋
// ─────────────────────────────────────────────────────────────

export const DENGFENG_OPTIONS: Array<{ action: string; label: string }> = [
    { action: 'equip', label: '选项1：选择其装备区里至多两张牌，令其获得之' },
    { action: 'slash', label: '选项2：从牌堆中获得一张【杀】' },
    { action: 'beishui', label: '背水：执行两项，然后失去1点体力' },
    { action: 'decline', label: '不发动' },
]

/** 从牌堆获得一张【杀】（火杀 / 雷杀同样算【杀】） */
function gainSlashFromDeck(state: GameState, general: GeneralInstance): Card | undefined {
    const idx = state.deck.findIndex(c => isSlashLikeCard(c))
    if (idx < 0) {
        addLog(state, `【${getGeneralName(general)}】【登锋】牌堆里没有【杀】`)
        return undefined
    }
    const [card] = state.deck.splice(idx, 1)
    general.hand.push(card)
    addLog(state, `【${getGeneralName(general)}】【登锋】从牌堆中获得一张【杀】`)
    return card
}

registerSkillOption(DENGFENG, (state, general, pending, action) => {
    state.pendingResponseQueue.shift()
    if (action === 'decline') {
        deps.continueFromPrepPhase(state)
        return
    }
    const ownIdx = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== ownIdx)
        .map(({ i }) => i)
    if (candidates.length === 0) {
        deps.continueFromPrepPhase(state)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: ownIdx,
        context: {
            skillId: `${DENGFENG}_target`,
            skillName: '登锋',
            description: '选择一名其他角色',
            candidateIndices: candidates,
            zhangliao_mou_dengfeng_mode: action,
        },
    })
})

function pushDengfengPick(
    state: GameState,
    general: GeneralInstance,
    targetIdx: number,
    equipIds: string[],
    beishui: boolean,
): void {
    const target = state.generals[targetIdx]
    const count = Math.min(2, equipIds.length)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${DENGFENG}_pick`,
            skillName: '登锋',
            description: `选择【${getGeneralName(target)}】装备区里至多${count}张牌，令其获得之`,
            count,
            mode: 'dengfeng',
            candidateCardIds: equipIds,
            zhangliao_mou_dengfeng_equipIds: equipIds,
            zhangliao_mou_dengfeng_targetIndex: targetIdx,
            zhangliao_mou_dengfeng_beishui: beishui,
        },
    })
}

const resolveDengfengTarget: ResponseHandler = (state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, DENGFENG)
    state.pendingResponseQueue.shift()
    const mode = String(ctx.zhangliao_mou_dengfeng_mode ?? '')
    const targetIdx = data.targetIndex ?? (data.targetIndices ?? [])[0]
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target?.alive) {
        deps.continueFromPrepPhase(state)
        return
    }
    if (mode === 'slash') {
        gainSlashFromDeck(state, general)
        deps.continueFromPrepPhase(state)
        return
    }
    const equipIds = equipCardsOf(target).map(c => c.id)
    if (mode === 'equip') {
        if (equipIds.length === 0) {
            addLog(state, `【${getGeneralName(general)}】【登锋】选中的角色装备区里没有牌`)
            deps.continueFromPrepPhase(state)
            return
        }
        pushDengfengPick(state, general, targetIdx, equipIds, false)
        return
    }
    if (mode === 'beishui') {
        if (equipIds.length > 0) {
            pushDengfengPick(state, general, targetIdx, equipIds, true)
            return
        }
        gainSlashFromDeck(state, general)
        loseHp(state, general, 1)
        addLog(state, `【${getGeneralName(general)}】【登锋】背水，失去1点体力`)
        deps.continueFromPrepPhase(state)
    }
}
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${DENGFENG}_target`, resolveDengfengTarget)

const pickDengfengEquip: ResponseHandler = (state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, DENGFENG)
    state.pendingResponseQueue.shift()
    const targetIdx = ctx.zhangliao_mou_dengfeng_targetIndex
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target?.alive) {
        deps.continueFromPrepPhase(state)
        return
    }
    const allowed = new Set(ctx.zhangliao_mou_dengfeng_equipIds ?? [])
    const ids = [...new Set(data.cardIds ?? (data.cardId ? [data.cardId] : []))]
        .filter(id => allowed.has(id))
    const given: Card[] = []
    for (const id of ids.slice(0, 2)) {
        const detached = detachCardFromHandOrEquip(state, target, id)
        if ('error' in detached) continue
        target.hand.push(detached)
        given.push(detached)
    }
    addLog(state, `【${getGeneralName(general)}】【登锋】令【${getGeneralName(target)}】获得其装备区里的${given.length}张牌`)
    if (ctx.zhangliao_mou_dengfeng_beishui) {
        gainSlashFromDeck(state, general)
        loseHp(state, general, 1)
        addLog(state, `【${getGeneralName(general)}】【登锋】背水，失去1点体力`)
    }
    deps.continueFromPrepPhase(state)
}
registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${DENGFENG}_pick`, pickDengfengEquip)
