import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能实现：星董允（弼士 / 正听）、星黄忠（势敌 / 义释 / 骑射）、谋张让（赂存 / 蜕生）。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, EquipSlot, GameState, GeneralInstance,
    ResponseType, TrickCardName, TrickType,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse } from '../skill-registry'
import { askChooseTarget, askSkill, triggerNishou } from './damage'
import { askPickCard } from './skill-primitives'
import {
    clearEquipSlot, currentPhaseKey, currentRound, discardCardsOf, drinkVirtualWine, hasSkill, indexOfGeneral, recoverHp,
    triggerXiaoji,
} from './base'
import { registerCardUseUnavoidableHook } from './card-use-unavoidable'
import { isSlashCard } from '../card-utils'
import { registerCardUsedHook } from './card-used-hooks'
import { registerDamagePreventHook } from './damage-prevent-hooks'
import { dealDamage } from './damage'
import { isDamageCard } from './card-play-tail'
import { registerDyingQueueHook } from './dying-hooks'
import { engineDeps } from './generals-shared'
import { drawCards } from '../deck'
import { randomInt } from '../rng'
import { finishTurnTail } from '../turn-finish'

export const DONGYUN_XING_BISHI = 'dongyun_xing_bishi'
export const DONGYUN_XING_ZHENGTING = 'dongyun_xing_zhengting'
export const HUANGZHONG_XING_SHIDI = 'huangzhong_xing_shidi'
export const HUANGZHONG_XING_YISHI = 'huangzhong_xing_yishi'
export const HUANGZHONG_XING_QISHE = 'huangzhong_xing_qishe'
export const ZHANGRANG_MOU_LUCUN = 'zhangrang_mou_lucun'
export const ZHANGRANG_MOU_TUISHENG = 'zhangrang_mou_tuisheng'

function readIds(data: object): string[] {
    const d = data as Record<string, unknown>
    const raw = (d.cardIds as string[] | undefined) ?? (d.cardId ? [String(d.cardId)] : [])
    return [...new Set(raw.map(String))]
}
function readTargetIndex(data: object): number | undefined {
    const d = data as Record<string, unknown>
    const raw = d.targetIndex ?? (Array.isArray(d.targetIndices) ? (d.targetIndices as number[])[0] : undefined)
    if (raw === undefined || raw === null) return undefined
    const n = Number(raw)
    return Number.isInteger(n) ? n : undefined
}
function equipCards(g: GeneralInstance): Card[] {
    return Object.values(g.equip ?? {}).filter((c): c is Card => !!c)
}
function ownAreaCards(g: GeneralInstance): Card[] {
    return [...g.hand, ...equipCards(g)]
}
function detachOwnCard(state: GameState, owner: GeneralInstance, id: string): Card | undefined {
    const hi = owner.hand.findIndex(c => c.id === id)
    if (hi >= 0) return owner.hand.splice(hi, 1)[0]
    for (const slot of Object.values(EquipSlot)) {
        const eq = owner.equip[slot]
        if (eq?.id !== id) continue
        clearEquipSlot(state, owner, slot)
        triggerXiaoji(state, owner)
        triggerNishou(state, owner, eq)
        return eq
    }
    return undefined
}
function phaseKey(state: GameState, skillId: string): string {
    return `${skillId}:${currentPhaseKey(state)}`
}

// ─────────────────────────────────────────────────────────────
// 星董允 · 弼士
// ─────────────────────────────────────────────────────────────

export function maybeDongyunXingBishiTurnEnd(state: GameState, ending: GeneralInstance): boolean {
    if (!ending?.alive) return false
    const round = currentRound(state)
    for (let i = 0; i < state.generals.length; i++) {
        const owner = state.generals[i]
        if (!owner?.alive || !hasSkill(owner, DONGYUN_XING_BISHI)) continue
        if (owner.dongyunXingBishiRound === round) continue
        if (ownerAreaEmpty(owner)) continue
        owner.dongyunXingBishiRound = round
        const endIdx = indexOfGeneral(state, ending)
        askSkill(state, owner, `${DONGYUN_XING_BISHI}`, '弼士',
            `回合结束时，可将任意张牌交给【${getGeneralName(ending)}】；若其手牌数与体力值相等，其于此回合结束后执行一个仅有出牌阶段的额外回合`,
            {
                options: [
                    { action: 'confirm', label: '交给其任意张牌' },
                    { action: 'decline', label: '不发动' },
                ],
                dongyun_xing_bishi_target: endIdx,
            }, true)
        addLog(state, `【${getGeneralName(owner)}】可发动【弼士】`)
        return true
    }
    return false
}
function ownerAreaEmpty(owner: GeneralInstance): boolean {
    return ownAreaCards(owner).length === 0
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, DONGYUN_XING_BISHI, (state, general, pending, data) => {
    const action = String((data as { action?: string }).action ?? '')
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (!general?.alive || !hasSkill(general, DONGYUN_XING_BISHI)) return
    if (action !== 'confirm') {
        finishTurnTail(state)
        return
    }
    const targetIdx = Number(ctx.dongyun_xing_bishi_target ?? -1)
    const target = state.generals[targetIdx]
    if (!target?.alive) return
    const pool = ownAreaCards(general)
    if (pool.length === 0) return
    askPickCard(state, general, `${DONGYUN_XING_BISHI}_give`, '弼士',
        `交给【${getGeneralName(target)}】任意张牌`, {
            count: pool.length,
            minCount: 1,
            mode: 'give',
            candidateCardIds: pool.map(c => c.id),
            extra: { allowEquip: true, dongyun_xing_bishi_target: targetIdx },
        })
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${DONGYUN_XING_BISHI}_give`, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const targetIdx = Number(ctx.dongyun_xing_bishi_target ?? -1)
    const target = state.generals[targetIdx]
    if (!target?.alive) return { error: '目标无效' }
    const ids = readIds(data)
    const pool = ownAreaCards(general)
    if (ids.length === 0 || !ids.every(id => pool.some(c => c.id === id))) return { error: '请选择要交出的牌' }
    state.pendingResponseQueue.shift()
    const moved = ids.map(id => detachOwnCard(state, general, id)).filter((c): c is Card => !!c)
    target.hand.push(...moved)
    addLog(state, `【${getGeneralName(general)}】【弼士】交给【${getGeneralName(target)}】${moved.map(cardFullName).join('、')}`)
    if (target.hand.length === target.hp) {
        target.dongyunXingBishiPendingExtra = true
        target.dongyunXingBishiExtraOwner = indexOfGeneral(state, general)
        addLog(state, `【${getGeneralName(target)}】手牌数与体力值相等，将于此回合结束后执行一个额外回合`)
    }
    if (state.pendingResponseQueue.length === 0) finishTurnTail(state)
})

export function takeDongyunXingBishiExtraTurn(state: GameState): number | undefined {
    for (let i = 0; i < state.generals.length; i++) {
        const g = state.generals[i]
        if (!g?.dongyunXingBishiPendingExtra) continue
        g.dongyunXingBishiPendingExtra = false
        if (!g.alive) continue
        g.mihuiPlanPending = ['action']
        g.skipEndPhaseThisTurn = true
        g.dongyunXingBishiExtraActive = true
        g.dongyunXingBishiExtraFirst = true
        addLog(state, `【${getGeneralName(g)}】因【弼士】执行一个仅有出牌阶段的额外回合`)
        return i
    }
    return undefined
}

export function cleanupDongyunXingBishiExtraTurnEnd(state: GameState): void {
    const g = state.generals[state.activeGeneralIndex]
    if (g?.dongyunXingBishiExtraActive) {
        g.dongyunXingBishiExtraActive = false
        g.dongyunXingBishiExtraFirst = false
        g.dongyunXingBishiExtraOwner = undefined
    }
}

registerCardUseUnavoidableHook((state, general, card) => {
    if (!general.dongyunXingBishiExtraActive || !general.dongyunXingBishiExtraFirst) return
    if (!hasSkill(general, DONGYUN_XING_BISHI)) return
    card.unavoidable = true
    general.dongyunXingBishiExtraFirst = false
    addLog(state, `【${getGeneralName(general)}】【弼士】额外出牌阶段使用的第一张牌不能被响应`)
})

registerCardUsedHook((state, user, card) => {
    if (!user.dongyunXingBishiExtraActive || !hasSkill(user, DONGYUN_XING_BISHI)) return
    if (!isDamageCard(card)) return
    const oi = user.dongyunXingBishiExtraOwner
    const owner = oi !== undefined ? state.generals[oi] : undefined
    if (!owner?.alive || owner === user) return
    const drawn = drawCards(state, 1)
    owner.hand.push(...drawn)
    addLog(state, `【${getGeneralName(user)}】于【弼士】额外出牌阶段使用伤害牌，【${getGeneralName(owner)}】摸${drawn.length}张牌`)
})

// ─────────────────────────────────────────────────────────────
// 星董允 · 正听
// ─────────────────────────────────────────────────────────────

registerSkillHandler(DONGYUN_XING_ZHENGTING, (state, general) => {
    if (!hasSkill(general, DONGYUN_XING_ZHENGTING)) return
    if (indexOfGeneral(state, general) !== state.activeGeneralIndex) return
    if (general.dongyunXingZhengtingKey === phaseKey(state, DONGYUN_XING_ZHENGTING)) return
    const selfIdx = indexOfGeneral(state, general)
    const cands = state.generals.map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx)
        .map(({ i }) => i)
    if (cands.length === 0) return
    askChooseTarget(state, general, `${DONGYUN_XING_ZHENGTING}_target`, '正听', '选择一名其他角色', cands, {})
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${DONGYUN_XING_ZHENGTING}_target`, (state, general, pending, data) => {
    const idx = readTargetIndex(data)
    const ctx = pendingCtx(pending)
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名其他角色' }
    const target = state.generals[idx]
    if (!target?.alive || target === general) return { error: '目标无效' }
    state.pendingResponseQueue.shift()
    askSkill(state, general, DONGYUN_XING_ZHENGTING, '正听',
        `与【${getGeneralName(target)}】观看对方的手牌，然后选择一项`, {
            options: [
                { action: 'keep', label: '各选择手牌中每种花色各一张，弃置其余手牌' },
                { action: 'gain', label: '各随机获得对方手牌中自己未包含的花色的牌各一张' },
                { action: 'decline', label: '不发动' },
            ],
            dongyun_xing_zhengting_target: idx,
        })
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, DONGYUN_XING_ZHENGTING, (state, general, pending, data) => {
    const action = String((data as { action?: string }).action ?? '')
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (!general?.alive || !hasSkill(general, DONGYUN_XING_ZHENGTING)) return
    if (action === 'decline') return
    const idx = Number(ctx.dongyun_xing_zhengting_target ?? -1)
    const target = state.generals[idx]
    if (!target?.alive) return
    general.dongyunXingZhengtingKey = phaseKey(state, DONGYUN_XING_ZHENGTING)
    addLog(state, `【${getGeneralName(general)}】与【${getGeneralName(target)}】发动【正听】`)
    if (action === 'gain') {
        const suits = Object.values(CardSuit)
        for (const [receiver, giver] of [[general, target], [target, general]] as Array<[GeneralInstance, GeneralInstance]>) {
            for (const suit of suits) {
                if (receiver.hand.some(c => c.suit === suit)) continue
                const cands = giver.hand.filter(c => c.suit === suit)
                if (cands.length === 0) continue
                const pick = cands[randomInt(cands.length)]
                const pos = giver.hand.findIndex(c => c.id === pick.id)
                if (pos >= 0) giver.hand.splice(pos, 1)
                receiver.hand.push(pick)
            }
        }
        addLog(state, '【正听】双方各随机获得对方手牌中自己未包含花色的牌各一张')
        return
    }
    if (action !== 'keep') return
    const selfCands = general.hand.map(c => c.id)
    if (selfCands.length === 0) return
    const selfSuits = new Set(general.hand.map(c => c.suit)).size
    askPickCard(state, general, `${DONGYUN_XING_ZHENGTING}_keep_self`, '正听',
        `选择要保留的手牌（手牌中每种花色各一张，共${selfSuits}张）`, {
            count: selfSuits,
            minCount: selfSuits,
            mode: 'discard',
            candidateCardIds: selfCands,
            extra: { dongyun_xing_zhengting_target: idx, exactCount: true },
        })
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${DONGYUN_XING_ZHENGTING}_keep_self`, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const idx = Number(ctx.dongyun_xing_zhengting_target ?? -1)
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    const ids = readIds(data)
    const need = new Set(general.hand.map(c => c.suit)).size
    if (ids.length !== need) return { error: `请选择${need}张手牌` }
    if (!ids.every(id => general.hand.some(c => c.id === id))) return { error: '只能选择自己的手牌' }
    const picked = ids.map(id => general.hand.find(c => c.id === id)!).filter(Boolean)
    const suits = new Set(picked.map(c => c.suit))
    if (suits.size !== picked.length) return { error: '每种花色只能保留一张' }
    state.pendingResponseQueue.shift()
    const keepIds = new Set(ids)
    const discarded = general.hand.filter(c => !keepIds.has(c.id))
    general.hand = general.hand.filter(c => keepIds.has(c.id))
    discardCardsOf(state, general, discarded)
    addLog(state, `【${getGeneralName(general)}】【正听】弃置其余手牌${discarded.map(cardFullName).join('、') || '零张'}`)
    if (target.hand.length === 0) return
    const tNeed = new Set(target.hand.map(c => c.suit)).size
    askPickCard(state, target, `${DONGYUN_XING_ZHENGTING}_keep_target`, '正听',
        `选择要保留的手牌（每种花色各一张，共${tNeed}张）`, {
            count: tNeed,
            minCount: tNeed,
            mode: 'discard',
            candidateCardIds: target.hand.map(c => c.id),
            extra: { dongyun_xing_zhengting_owner: indexOfGeneral(state, general), exactCount: true },
        })
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${DONGYUN_XING_ZHENGTING}_keep_target`, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const owner = state.generals[Number(ctx.dongyun_xing_zhengting_owner ?? -1)]
    const ids = readIds(data)
    const need = new Set(general.hand.map(c => c.suit)).size
    if (ids.length !== need) return { error: `请选择${need}张手牌` }
    if (!ids.every(id => general.hand.some(c => c.id === id))) return { error: '只能选择自己的手牌' }
    const picked = ids.map(id => general.hand.find(c => c.id === id)!).filter(Boolean)
    if (new Set(picked.map(c => c.suit)).size !== picked.length) return { error: '每种花色只能保留一张' }
    state.pendingResponseQueue.shift()
    const keepIds = new Set(ids)
    const discarded = general.hand.filter(c => !keepIds.has(c.id))
    general.hand = general.hand.filter(c => keepIds.has(c.id))
    discardCardsOf(state, general, discarded)
    addLog(state, `【${getGeneralName(general)}】【正听】弃置其余手牌${discarded.map(cardFullName).join('、') || '零张'}${owner ? `（${getGeneralName(owner)}发动）` : ''}`)
})

// 势敌①（星黄忠）：回合内使用的黑色【杀】不能被响应
registerCardUseUnavoidableHook((state, general, card) => {
    if (!general.huangzhongXingOwnTurn || !hasSkill(general, HUANGZHONG_XING_SHIDI)) return
    if (!isSlashCard(card)) return
    if (card.suit !== CardSuit.SPADE && card.suit !== CardSuit.CLUB) return
    card.unavoidable = true
})

/**
 * 势敌②（星黄忠）：你的回合外，不能响应对你使用的红色【杀】。
 * 引擎校验（dodge-response）与 AI 候选（ai-respond/dodge-or-aoe）共用这一份判定，
 * 避免「AI 报价出闪、引擎拒绝」两边口径漂移。
 */
export function huangzhongXingShidiBlocksResponse(
    general: GeneralInstance | undefined | null,
    attackCard: Card | undefined | null,
): boolean {
    if (!general || !hasSkill(general, HUANGZHONG_XING_SHIDI) || general.huangzhongXingOwnTurn) return false
    if (!attackCard || !isSlashCard(attackCard)) return false
    return attackCard.suit === CardSuit.HEART || attackCard.suit === CardSuit.DIAMOND
}

// ─────────────────────────────────────────────────────────────
// 星黄忠 · 义释
// ─────────────────────────────────────────────────────────────

registerDamagePreventHook('zhiman', 30, (ctx) => {
    const { state, attacker, target, amount, opts } = ctx
    if (opts?.skipHuangzhongXingYishi || amount <= 0) return false
    if (!attacker || attacker === target || !attacker.alive || !target.alive) return false
    if (!hasSkill(attacker, HUANGZHONG_XING_YISHI)) return false
    if (equipCards(target).length === 0) return false
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(attacker),
        context: {
            skillId: HUANGZHONG_XING_YISHI,
            skillName: '义释',
            description: `令对【${getGeneralName(target)}】的伤害-1，然后获得其装备区里的一张牌`,
            options: [
                { action: 'confirm', label: '令伤害-1并获得其一张装备' },
                { action: 'decline', label: '不发动' },
            ],
            huangzhong_xing_yishi_target: state.generals.indexOf(target),
            huangzhong_xing_yishi_amount: amount,
            huangzhong_xing_yishi_resumeOpts: ctx.resume({ skipHuangzhongXingYishi: true }),
        },
    })
    addLog(state, `【${getGeneralName(attacker)}】可发动【义释】`)
    return true
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, HUANGZHONG_XING_YISHI, (state, general, pending, data) => {
    const action = String((data as { action?: string }).action ?? '')
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (!general?.alive || !hasSkill(general, HUANGZHONG_XING_YISHI)) return
    const targetIdx = Number(ctx.huangzhong_xing_yishi_target ?? -1)
    const target = state.generals[targetIdx]
    const amount = Number(ctx.huangzhong_xing_yishi_amount ?? 1)
    const opts = ctx.huangzhong_xing_yishi_resumeOpts as Record<string, unknown> | undefined
    if (!target?.alive) return
    if (action !== 'confirm') {
        dealDamage(state, general, target, amount, undefined, opts as never)
        return
    }
    const reduced = Math.max(0, amount - 1)
    addLog(state, `【${getGeneralName(general)}】【义释】令对【${getGeneralName(target)}】的伤害-1`)
    if (reduced > 0) dealDamage(state, general, target, reduced, undefined, opts as never)
    if (target.alive && equipCards(target).length > 0) {
        askPickCard(state, general, `${HUANGZHONG_XING_YISHI}_pick`, '义释',
            `获得【${getGeneralName(target)}】装备区里的一张牌`, {
                count: 1,
                minCount: 1,
                mode: 'gain',
                candidateCardIds: equipCards(target).map(c => c.id),
                extra: { allowEquip: true, huangzhong_xing_yishi_target: targetIdx },
                // 减伤后紧接着拿装备：必须排在队里已有的响应之前。原来 push 到队尾，
                // 轮到它时目标可能已死/装备已空 → handler 报「目标无效」→ AI 放弃也被拒（4914 两臂 39 次拒绝）
                immediate: true,
            })
    }
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${HUANGZHONG_XING_YISHI}_pick`, (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const targetIdx = Number(ctx.huangzhong_xing_yishi_target ?? -1)
    const target = state.generals[targetIdx]
    if (!general?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    if (!target?.alive || equipCards(target).length === 0) {
        // 排队期间目标离场/装备区被清空：静默撤下这条询问（不报错），效果作废
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(general)}】【义释】目标已无装备可拿`)
        return
    }
    const ids = readIds(data)
    const eq = equipCards(target)
    if (ids.length !== 1 || !eq.some(c => c.id === ids[0])) return { error: '请选择其装备区里的一张牌' }
    state.pendingResponseQueue.shift()
    const card = detachOwnCard(state, target, ids[0])
    if (card) {
        general.hand.push(card)
        addLog(state, `【${getGeneralName(general)}】【义释】获得【${getGeneralName(target)}】的${cardFullName(card)}`)
    }
})

// ─────────────────────────────────────────────────────────────
// 星黄忠 · 骑射
// ─────────────────────────────────────────────────────────────

registerSkillHandler(HUANGZHONG_XING_QISHE, (state, general) => {
    if (!hasSkill(general, HUANGZHONG_XING_QISHE)) return
    if (indexOfGeneral(state, general) !== state.activeGeneralIndex) return
    const equipInHand = general.hand.filter(c => c.category === CardCategory.EQUIPMENT)
    if (equipInHand.length === 0) return
    askPickCard(state, general, `${HUANGZHONG_XING_QISHE}_pick`, '骑射',
        '将一张装备牌当作【酒】使用', {
            count: 1,
            minCount: 1,
            mode: 'use',
            candidateCardIds: equipInHand.map(c => c.id),
            extra: { allowEquip: false },
        })
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${HUANGZHONG_XING_QISHE}_pick`, (state, general, pending, data) => {
    const ids = readIds(data)
    if (ids.length !== 1) return { error: '请选择一张装备牌' }
    const card = general.hand.find(c => c.id === ids[0])
    if (!card || card.category !== CardCategory.EQUIPMENT) return { error: '只能选择装备牌' }
    state.pendingResponseQueue.shift()
    if (!drinkVirtualWine(state, general)) {
        addLog(state, `【${getGeneralName(general)}】【骑射】本阶段已使用过【酒】，无法再使用`)
        return
    }
    const pos = general.hand.findIndex(c => c.id === card.id)
    if (pos >= 0) general.hand.splice(pos, 1)
    enterDiscardPile(state, card)
    addLog(state, `【${getGeneralName(general)}】【骑射】将${cardFullName(card)}当作【酒】使用`)
})

// ─────────────────────────────────────────────────────────────
// 谋张让 · 赂存 / 蜕生
// ─────────────────────────────────────────────────────────────

type LucunOption = { action: string; label: string; name: string; category: 'basic' | 'trick'; selfOnly?: boolean }
const LUCUN_OPTIONS: LucunOption[] = [
    { action: 'attack', label: '视为使用【杀】', name: BasicCardName.ATTACK, category: 'basic' },
    { action: 'peach', label: '视为使用【桃】（对你）', name: BasicCardName.PEACH, category: 'basic', selfOnly: true },
    { action: 'dismantle', label: '视为使用【过河拆桥】', name: TrickCardName.DISMANTLE, category: 'trick' },
    { action: 'steal', label: '视为使用【顺手牵羊】', name: TrickCardName.STEAL, category: 'trick' },
    { action: 'duel', label: '视为使用【决斗】', name: TrickCardName.DUEL, category: 'trick' },
    { action: 'fire_attack', label: '视为使用【火攻】', name: TrickCardName.FIRE_ATTACK, category: 'trick' },
]

function lucunUsedNames(state: GameState, g: GeneralInstance): string[] {
    const round = currentRound(state)
    if (g.zhangrangMouLucunRound !== round) {
        g.zhangrangMouLucunRound = round
        g.zhangrangMouLucunUsed = []
    }
    return g.zhangrangMouLucunUsed ?? []
}

registerSkillHandler(ZHANGRANG_MOU_LUCUN, (state, general) => {
    if (!hasSkill(general, ZHANGRANG_MOU_LUCUN)) return
    if (indexOfGeneral(state, general) !== state.activeGeneralIndex) return
    const used = lucunUsedNames(state, general)
    const opts = LUCUN_OPTIONS.filter(o => !used.includes(o.name))
        .map(o => ({ action: o.action, label: o.label }))
    if (opts.length === 0) return
    askSkill(state, general, ZHANGRANG_MOU_LUCUN, '赂存',
        '视为使用一张有目标角色的基本牌或普通锦囊牌（每轮每种牌名限一次）', {
            options: [...opts, { action: 'decline', label: '不发动' }],
        })
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHANGRANG_MOU_LUCUN, (state, general, _pending, data) => {
    const action = String((data as { action?: string }).action ?? '')
    state.pendingResponseQueue.shift()
    if (!general?.alive || !hasSkill(general, ZHANGRANG_MOU_LUCUN)) return
    if (action === 'decline') return
    const opt = LUCUN_OPTIONS.find(o => o.action === action)
    if (!opt) return
    const used = lucunUsedNames(state, general)
    if (used.includes(opt.name)) return
    if (opt.selfOnly) {
        zhangrangMouLucunUseCard(state, general, opt, indexOfGeneral(state, general))
        return
    }
    const selfIdx = indexOfGeneral(state, general)
    const cands = state.generals.map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx)
        .map(({ i }) => i)
    if (cands.length === 0) return
    askChooseTarget(state, general, `${ZHANGRANG_MOU_LUCUN}_target`, '赂存', '选择视为使用的牌的目标', cands, {
        zhangrang_mou_lucun_action: opt.action,
    })
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${ZHANGRANG_MOU_LUCUN}_target`, (state, general, pending, data) => {
    const idx = readTargetIndex(data)
    const ctx = pendingCtx(pending)
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择目标' }
    const action = String(ctx.zhangrang_mou_lucun_action ?? '')
    const opt = LUCUN_OPTIONS.find(o => o.action === action)
    const target = state.generals[idx]
    if (!opt || !target?.alive || target === general) return { error: '目标无效' }
    state.pendingResponseQueue.shift()
    zhangrangMouLucunUseCard(state, general, opt, idx)
})

function zhangrangMouLucunUseCard(state: GameState, general: GeneralInstance, opt: LucunOption, targetIdx: number): void {
    const used = lucunUsedNames(state, general)
    if (used.includes(opt.name)) return
    const target = state.generals[targetIdx]
    if (!target?.alive) return
    const isBasic = opt.category === 'basic'
    const virtualCard = {
        id: `zhangrang_mou_lucun_${state.turnSerial}_${opt.action}_${general.hand.length}`,
        name: opt.name,
        category: isBasic ? CardCategory.BASIC : CardCategory.TRICK,
        ...(isBasic ? {} : { trickType: TrickType.INSTANT }),
        suit: CardSuit.HEART,
        value: 1,
        virtual: true,
    } as unknown as Card
    general.hand.push(virtualCard)
    const vi = general.hand.findIndex(c => c.id === virtualCard.id)
    const targets = [target]
    const res = engineDeps().dispatchCardUse(state, general, virtualCard, vi, targets)
    if (res && 'error' in res) {
        const pos = general.hand.findIndex(c => c.id === virtualCard.id)
        if (pos >= 0) general.hand.splice(pos, 1)
        addLog(state, `【${getGeneralName(general)}】【赂存】${res.error}`)
        return
    }
    used.push(opt.name)
    general.zhangrangMouLucunUsed = used
    const hist = general.zhangrangMouLucunHistory ?? []
    hist.push(opt.name)
    general.zhangrangMouLucunHistory = hist
    addLog(state, `【${getGeneralName(general)}】【赂存】视为对【${getGeneralName(target)}】使用【${cardFullName(virtualCard)}】`)
    // 目标中手牌最多的随机一名角色将一张手牌置为“赂”
    const withHand = targets.filter(t => t.alive && t.hand.length > 0)
    if (withHand.length > 0) {
        const maxN = Math.max(...withHand.map(t => t.hand.length))
        const top = withHand.filter(t => t.hand.length === maxN)
        const chosen = top[randomInt(top.length)]
        const card = chosen.hand[randomInt(chosen.hand.length)]
        card.zhangrangMouLucunTag = true
        addLog(state, `【${getGeneralName(chosen)}】的一张手牌被置为“赂”`)
    }
}

export function maybeZhangrangMouLucunTurnEnd(state: GameState): void {
    const marked: Array<{ owner: GeneralInstance; card: Card }> = []
    for (const g of state.generals) {
        if (!g?.alive) continue
        for (const c of g.hand) if (c.zhangrangMouLucunTag) marked.push({ owner: g, card: c })
    }
    if (marked.length === 0) return
    const pick = marked[randomInt(marked.length)]
    const pos = pick.owner.hand.findIndex(c => c.id === pick.card.id)
    if (pos >= 0) pick.owner.hand.splice(pos, 1)
    pick.card.zhangrangMouLucunTag = false
    enterDiscardPile(state, pick.card)
    addLog(state, `回合结束时移去【${getGeneralName(pick.owner)}】的一张“赂”`)
    const zr = state.generals.find(g => g.alive && hasSkill(g, ZHANGRANG_MOU_LUCUN))
    if (zr) {
        const drawn = drawCards(state, 1)
        zr.hand.push(...drawn)
        addLog(state, `【${getGeneralName(zr)}】因【赂存】摸${drawn.length}张牌`)
    }
}

export function maybeZhangrangMouTuishengPrepare(state: GameState, general: GeneralInstance): boolean {
    if (!general?.alive || !hasSkill(general, ZHANGRANG_MOU_TUISHENG)) return false
    if (general.zhangrangMouTuishengUsed) return false
    general.zhangrangMouTuishengUsed = true
    askSkill(state, general, ZHANGRANG_MOU_TUISHENG, '蜕生',
        '限定技，重置本局使用过的牌名，然后选择一项并回复1点体力', {
            options: [
                { action: 'opt1', label: '所有手牌置为“赂”' },
                { action: 'opt2', label: '从弃牌堆获得游戏轮数张“赂存”使用牌名的牌' },
                { action: 'decline', label: '不发动' },
            ],
        }, true)
    addLog(state, `【${getGeneralName(general)}】可发动【蜕生】`)
    return true
}

function tuishengResetAndChoose(state: GameState, general: GeneralInstance, action: string): void {
    const snapshot = [...(general.zhangrangMouLucunHistory ?? [])]
    general.zhangrangMouLucunUsed = []
    general.zhangrangMouLucunHistory = []
    general.zhangrangMouLucunRound = currentRound(state)
    addLog(state, `【${getGeneralName(general)}】【蜕生】重置本局使用过的牌名`)
    if (action === 'opt1') {
        for (const c of general.hand) c.zhangrangMouLucunTag = true
        addLog(state, `【${getGeneralName(general)}】【蜕生】将所有手牌置为“赂”`)
    } else if (action === 'opt2') {
        const n = Math.min(Math.max(1, currentRound(state)), state.discard.length)
        const pool = state.discard.filter(c => snapshot.includes(c.name))
        const takeN = Math.min(n, pool.length)
        const got: Card[] = []
        for (let k = 0; k < takeN; k++) {
            const idx = randomInt(pool.length)
            const c = pool.splice(idx, 1)[0]
            const di = state.discard.findIndex(x => x.id === c.id)
            if (di >= 0) state.discard.splice(di, 1)
            got.push(c)
        }
        general.hand.push(...got)
        addLog(state, `【${getGeneralName(general)}】【蜕生】从弃牌堆获得${got.length}张牌${got.length ? `（${got.map(cardFullName).join('、')}）` : ''}`)
    }
    recoverHp(state, general, 1)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ZHANGRANG_MOU_TUISHENG, (state, general, _pending, data) => {
    const action = String((data as { action?: string }).action ?? '')
    state.pendingResponseQueue.shift()
    if (!general?.alive || !hasSkill(general, ZHANGRANG_MOU_TUISHENG)) return
    if (action === 'decline') return
    if (action !== 'opt1' && action !== 'opt2') return
    tuishengResetAndChoose(state, general, action)
})

registerDyingQueueHook(38, (state, target) => {
    if (!target?.alive) return
    if (!hasSkill(target, ZHANGRANG_MOU_TUISHENG) || target.zhangrangMouTuishengUsed) return
    target.zhangrangMouTuishengUsed = true
    askSkill(state, target, ZHANGRANG_MOU_TUISHENG, '蜕生',
        '限定技，当你进入濒死状态时，可重置本局使用过的牌名，然后选择一项并回复1点体力', {
            options: [
                { action: 'opt1', label: '所有手牌置为“赂”' },
                { action: 'opt2', label: '从弃牌堆获得游戏轮数张“赂存”使用牌名的牌' },
                { action: 'decline', label: '不发动' },
            ],
        }, true)
    addLog(state, `【${getGeneralName(target)}】进入濒死，可发动【蜕生】`)
})