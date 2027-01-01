/**
 * 技能实现：赵昂（魏，4 体力上限 / 3 起始体力）。
 *
 * 忠节（每轮限一次）：一名角色因失去体力而进入濒死状态时，可令其回复 1 点体力并摸一张牌。
 *   挂在 dyingRescueAskTail：此时濒死询问已入队，unshift 确认后先于求桃询问。
 *   只认 `fromDamage === false`（失去体力），不认伤害导致的濒死。
 *
 * 夙守：一名角色的出牌阶段开始时，若其手牌数是全场唯一最多的，可失去 1 点体力并摸 X 张牌
 *   （X 为失去体力后的已损失体力值）。若此时不在自己的回合内，观看当前回合角色一半数量的
 *   手牌（向下取整），可用至多 X 张手牌替换其中等量的牌：
 *     ① 先从自己的手牌里选至多 X 张要交出的牌（可不选）；
 *     ② 再从观看的那些牌里选等量张要换来的牌。
 */
import { Card, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { randomInt } from '../rng'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { isSkillSuppressedByWansha } from '../skill-state'
import { currentRound, hasSkill, indexOfGeneral, recoverHp } from './base'
import { askSkill, drawForGeneral, loseHp } from './damage'
import { clearDyingRescuePrompts } from './dying'
import { registerDyingRescueAskTailHook } from './dying-hooks'
import { askPickCard } from './skill-primitives'

export const ZHAOANG_ZHONGJIE = 'zhaoang_zhongjie'
export const ZHAOANG_SUSHOU = 'zhaoang_sushou'
const ZHAOANG_SUSHOU_PICK_OWN = 'zhaoang_sushou_pick_own'
const ZHAOANG_SUSHOU_PICK_TARGET = 'zhaoang_sushou_pick_target'

// ─────────────────────────────────────────────────────────────
// 忠节
// ─────────────────────────────────────────────────────────────

registerDyingRescueAskTailHook(20, (state, dying, fromDamage) => {
    // 只有「失去体力」导致的濒死才触发（伤害/体力上限变化等不算）
    if (fromDamage !== false) return
    if (!dying?.alive || dying.hp > 0) return
    const dyingIdx = indexOfGeneral(state, dying)
    if (dyingIdx < 0) return
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, ZHAOANG_ZHONGJIE)) continue
        if (owner.zhaoangZhongjieRound === currentRound(state)) continue
        if (isSkillSuppressedByWansha(state, owner)) continue
        if (state.pendingResponseQueue.some(p => p.context?.skillId === ZHAOANG_ZHONGJIE
            && p.context?.zhaoang_zhongjie_dyingIndex === dyingIdx)) continue
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: ZHAOANG_ZHONGJIE,
                skillName: '忠节',
                description: `令【${getGeneralName(dying)}】回复1点体力并摸一张牌`,
                zhaoang_zhongjie_dyingIndex: dyingIdx,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【忠节】（因失去体力进入濒死的【${getGeneralName(dying)}】）`)
    }
})

const confirmZhongjie: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline') return
    if (!general.alive || !hasSkill(general, ZHAOANG_ZHONGJIE)) return
    const dyingIdx = Number(ctx.zhaoang_zhongjie_dyingIndex ?? -1)
    const dying = state.generals[dyingIdx]
    if (!dying?.alive || dying.hp > 0) return
    if (general.zhaoangZhongjieRound === currentRound(state)) return
    general.zhaoangZhongjieRound = currentRound(state)
    recoverHp(state, dying, 1)
    const drawn = drawForGeneral(state, dying, 1)
    if (drawn.length > 0) dying.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【忠节】令【${getGeneralName(dying)}】回复1点体力并摸${drawn.length}张牌（${dying.hp}/${dying.maxHp}）`)
    if (dying.hp > 0) clearDyingRescuePrompts(state, dyingIdx)
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHAOANG_ZHONGJIE, confirmZhongjie)

// ─────────────────────────────────────────────────────────────
// 夙守
// ─────────────────────────────────────────────────────────────

function isUniqueMaxHand(state: GameState, active: GeneralInstance): boolean {
    if (!active?.alive) return false
    const alive = state.generals.filter(g => g.alive)
    if (alive.length === 0) return false
    const max = Math.max(...alive.map(g => g.hand.length))
    return active.hand.length === max && alive.filter(g => g.hand.length === max).length === 1
}

/** 出牌阶段开始时：若当前回合角色手牌数为全场唯一最多，询问每名有夙守的角色 */
export function maybeZhaoangSushouActionStart(state: GameState, active: GeneralInstance): void {
    if (!active?.alive) return
    if (!isUniqueMaxHand(state, active)) return
    const activeIdx = indexOfGeneral(state, active)
    if (activeIdx < 0) return
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, ZHAOANG_SUSHOU)) continue
        if (state.pendingResponseQueue.some(p => p.context?.skillId === ZHAOANG_SUSHOU
            && p.context?.zhaoang_sushou_active === activeIdx)) continue
        const lost = Math.max(0, owner.maxHp - owner.hp)
        askSkill(state, owner, ZHAOANG_SUSHOU, '夙守',
            `【${getGeneralName(active)}】手牌数为全场唯一最多：是否失去1点体力并摸X张牌？若不在自己的回合内，还可观看其一半手牌并用至多X张手牌替换（X为已损失的体力值）`,
            { zhaoang_sushou_active: activeIdx })
        addLog(state, `【${getGeneralName(owner)}】可发动【夙守】（当前回合角色【${getGeneralName(active)}】手牌唯一最多，当前已损失${lost}点体力）`)
    }
}

const confirmSushou: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline') return
    if (!general.alive || !hasSkill(general, ZHAOANG_SUSHOU)) return
    const activeIdx = Number(ctx.zhaoang_sushou_active ?? -1)
    const active = state.generals[activeIdx]
    if (!active?.alive) return
    const selfIdx = indexOfGeneral(state, general)
    addLog(state, `【${getGeneralName(general)}】发动【夙守】`)
    // 失去1点体力（X 按失去后的已损失体力值计算）
    loseHp(state, general, 1)
    if (!general.alive) return
    const x = Math.max(0, general.maxHp - general.hp)
    if (x > 0) {
        const drawn = drawForGeneral(state, general, x)
        if (drawn.length > 0) general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【夙守】失去1点体力并摸${drawn.length}张牌（X=${x}）`)
    } else {
        addLog(state, `【${getGeneralName(general)}】【夙守】失去1点体力并摸0张牌（X=0）`)
    }
    // 只有不是自己的回合内才有观看/替换
    if (activeIdx === selfIdx) return
    const half = Math.floor(active.hand.length / 2)
    if (half <= 0) return
    const pool = [...active.hand]
    const shown: Card[] = []
    for (let i = 0; i < half && pool.length > 0; i++) {
        shown.push(pool.splice(randomInt(pool.length), 1)[0])
    }
    addLog(state, `【${getGeneralName(general)}】【夙守】观看【${getGeneralName(active)}】的${shown.length}张手牌：${shown.map(c => cardFullName(c)).join('、')}`)
    const cap = Math.min(x, shown.length, general.hand.length)
    if (cap <= 0) return
    askPickCard(state, general, ZHAOANG_SUSHOU_PICK_OWN, '夙守',
        `观看【${getGeneralName(active)}】的${shown.length}张手牌（${shown.map(c => cardFullName(c)).join('、')}），选择至多${cap}张手牌用于替换；不选则放弃替换`, {
            count: cap,
            minCount: 0,
            mode: 'discard',
            candidateCardIds: general.hand.map(c => c.id),
            immediate: true,
            extra: {
                minCount: 0,
                exactCount: false,
                mandatory: false,
                watchHandCards: shown.map(c => ({ ...c })),
                watchHandOwnerIndex: activeIdx,
                zhaoang_sushou_active: activeIdx,
                zhaoang_sushou_shown: shown.map(c => c.id),
                zhaoang_sushou_x: x,
            },
        })
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHAOANG_SUSHOU, confirmSushou)

const pickOwn: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (!general.alive || !hasSkill(general, ZHAOANG_SUSHOU)) return
    const activeIdx = Number(ctx.zhaoang_sushou_active ?? -1)
    const active = state.generals[activeIdx]
    if (!active?.alive) return
    const shownIds = (ctx.zhaoang_sushou_shown as string[] | undefined) ?? []
    const x = Number(ctx.zhaoang_sushou_x ?? 0)
    if (String(data.action ?? '') === 'decline') {
        addLog(state, `【${getGeneralName(general)}】【夙守】未替换手牌`)
        return
    }
    const raw = (data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : [])
    const giveIds = [...new Set(raw)]
    const cap = Math.min(x, shownIds.length, general.hand.length)
    if (giveIds.length > cap) return { error: `【夙守】至多选择${cap}张手牌用于替换` }
    for (const id of giveIds) {
        if (!general.hand.some(c => c.id === id)) return { error: '【夙守】只能选择自己的手牌' }
    }
    if (giveIds.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【夙守】未替换手牌`)
        return
    }
    const shownCards = shownIds
        .map(id => active.hand.find(c => c.id === id))
        .filter((c): c is Card => !!c)
    if (shownCards.length < giveIds.length) return { error: '【夙守】可供替换的观看手牌不足' }
    askPickCard(state, general, ZHAOANG_SUSHOU_PICK_TARGET, '夙守',
        `选择${giveIds.length}张观看的手牌进行替换`, {
            count: giveIds.length,
            minCount: giveIds.length,
            mode: 'discard',
            candidateCardIds: shownCards.map(c => c.id),
            immediate: true,
            extra: {
                exactCount: true,
                mandatory: true,
                watchHandCards: shownCards.map(c => ({ ...c })),
                watchHandOwnerIndex: activeIdx,
                zhaoang_sushou_active: activeIdx,
                zhaoang_sushou_shown: shownIds,
                zhaoang_sushou_own_ids: giveIds,
                zhaoang_sushou_x: x,
            },
        })
}
registerSkillResponse(ResponseType.SKILL_PICK_CARD, ZHAOANG_SUSHOU_PICK_OWN, pickOwn)

const pickTarget: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (!general.alive || !hasSkill(general, ZHAOANG_SUSHOU)) return
    const activeIdx = Number(ctx.zhaoang_sushou_active ?? -1)
    const active = state.generals[activeIdx]
    if (!active?.alive) return
    const giveIds = (ctx.zhaoang_sushou_own_ids as string[] | undefined) ?? []
    const shownIds = (ctx.zhaoang_sushou_shown as string[] | undefined) ?? []
    const raw = (data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : [])
    const takeIds = [...new Set(raw)]
    if (takeIds.length !== giveIds.length) return { error: `【夙守】需要选择${giveIds.length}张手牌` }
    for (const id of takeIds) {
        if (!shownIds.includes(id)) return { error: '【夙守】只能选择观看的手牌' }
        if (!active.hand.some(c => c.id === id)) return { error: '【夙守】所选观看手牌已不在其手牌中' }
    }
    for (const id of giveIds) {
        if (!general.hand.some(c => c.id === id)) return { error: '【夙守】用于替换的手牌已不在你的手牌中' }
    }
    const giveCards: Card[] = []
    for (const id of giveIds) {
        const i = general.hand.findIndex(c => c.id === id)
        if (i >= 0) giveCards.push(general.hand.splice(i, 1)[0])
    }
    const takeCards: Card[] = []
    for (const id of takeIds) {
        const i = active.hand.findIndex(c => c.id === id)
        if (i >= 0) takeCards.push(active.hand.splice(i, 1)[0])
    }
    general.hand.push(...takeCards)
    active.hand.push(...giveCards)
    addLog(state, `【${getGeneralName(general)}】【夙守】用${giveCards.map(c => cardFullName(c)).join('、')}替换【${getGeneralName(active)}】的${takeCards.map(c => cardFullName(c)).join('、')}`)
}
registerSkillResponse(ResponseType.SKILL_PICK_CARD, ZHAOANG_SUSHOU_PICK_TARGET, pickTarget)
