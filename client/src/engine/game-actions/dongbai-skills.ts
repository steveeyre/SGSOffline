/**
 * 董白：连诛 / 黠慧。
 *
 * 连诛——出牌阶段限一次。展示并交给一名其他角色一张黑色牌，其选择：
 *   1. 董白摸两张牌；2. 其自己弃置两张牌（不足则全弃）。
 *   若目标此前未横置，可在本回合尚未被本技能指定过的角色上重复流程；
 *   若本次选择与本回合上一个目标的选择不同，横置该目标。
 *   【口径】文本「弃置两张牌」的主语是目标自己：由目标本人选两张弃置；不足两张则强制全弃。
 *   选项由目标自己点击，引擎不再替他自动挑牌。
 *
 * 黠慧——锁定技。
 *   ① 黑色牌不计入手牌上限（getHandLimit 里的 dongbai_xiahui 分支）。
 *   ② 其他角色获得董白的黑色牌后打上“黠慧”标记（card-gain-hooks 统一处理），
 *      持有者体力值减少前不能**使用 / 打出 / 弃置**（`legal-gates.ts` 的 `xiahuiLocksCard`，
 *      挂在 card-use（使用）、respond（打出）、turn-discard-phase（弃牌阶段）、
 *      respond-confirm（他人拆牌/顺手）四处；体力低于打标值时永久解锁。
 *   ③ 每名角色回合结束时，若任一角色手牌里的“黠慧”牌比本回合开始时少，
 *      董白可发动一次连诛（同一回合只问一次）。
 */
import { Card, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName, isBlackCard } from '../card-utils'
import { getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { registerCardGainHook } from './card-gain-hooks'
import { askChooseTarget, askSkill, chainGeneral, drawForGeneral } from './damage'
import { askPickCard } from './skill-primitives'
import { currentPhaseKey, detachCardFromHandOrEquip, discardCardsOf, hasSkill, indexOfGeneral } from './base'
import { LIANZHU, XIAHUI, othersAlive } from './generals-shared'
import { xiahuiLocksCard } from './legal-gates'
import { TurnPhase } from 'sgsoffline-shared'
import { registerSkillHandler } from '../skill-registry'

/** 本回合尚未成为过连诛目标的角色下标 */
function lianzhuCandidates(state: GameState, general: GeneralInstance): number[] {
    return othersAlive(state, general)
        .map((g) => state.generals.indexOf(g))
        .filter((i) => !(general.lianzhuTargets ?? []).includes(i))
}

registerSkillHandler(LIANZHU, ((state, general) => {
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    const phaseKey = currentPhaseKey(state)
    if (general.lianzhuPhaseKey === phaseKey) return { error: '本阶段已发动过【连诛】' }
    return startLianzhu(state, general, phaseKey)
}) as SkillHandler)

/** 询问一张黑色牌（主动发动与重复流程共用） */
function startLianzhu(state: GameState, general: GeneralInstance, phaseKey: string): { error: string } | void {
    const cands = lianzhuCandidates(state, general)
    if (cands.length === 0) return { error: '没有本回合尚未成为过【连诛】目标的角色' }
    const blackIds = general.hand.filter((c) => isBlackCard(c)).map((c) => c.id)
    if (blackIds.length === 0) return { error: '你没有黑色牌' }
    general.lianzhuPhaseKey = phaseKey
    askPickCard(state, general, `${LIANZHU}_pick`, '连诛', '选择一张黑色牌展示并交给目标', {
        count: 1,
        mode: 'show',
        candidateCardIds: blackIds,
    })
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${LIANZHU}_pick`, ((state, general, pending, data) => {
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    if (ids.length !== 1) return { error: '请选择一张黑色牌' }
    const card = general.hand.find((c) => c.id === ids[0])
    if (!card) return { error: '手牌中没有这张牌' }
    if (!isBlackCard(card)) return { error: '【连诛】只能交出黑色牌' }
    const cands = lianzhuCandidates(state, general)
    if (cands.length === 0) return { error: '没有可以指定的新目标' }
    state.pendingResponseQueue.shift()
    general.lianzhuCardId = card.id
    askChooseTarget(state, general, `${LIANZHU}_target`, '连诛',
        `展示并交给一名角色${cardFullName(card)}，其选择一项：1.你摸两张牌；2.其弃置两张牌`, cands,
        { dongbai_lianzhu_cardId: card.id })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${LIANZHU}_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, LIANZHU)
    const cands = ctx.candidateIndices ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的其他角色' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    const cardId = String(ctx.dongbai_lianzhu_cardId ?? general.lianzhuCardId ?? '')
    const cardIdx = general.hand.findIndex((c) => c.id === cardId)
    if (cardIdx < 0) {
        addLog(state, `【${getGeneralName(general)}】【连诛】那张牌已不在手牌里，流程结束`)
        return
    }
    const card = general.hand.splice(cardIdx, 1)[0]
    target.hand.push(card)
    general.lianzhuCardId = undefined
    general.lianzhuTargetIndex = idx
    general.lianzhuAwaitChoice = true
    addLog(state, `【${getGeneralName(general)}】【连诛】展示并交给【${getGeneralName(target)}】${cardFullName(card)}`)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: idx,
        context: {
            skillId: LIANZHU,
            skillName: '连诛',
            description: '选择一项：1.令董白摸两张牌；2.你弃置两张牌',
            dongbai_lianzhu_choice: true,
            dongbai_lianzhu_ownerIndex: indexOfGeneral(state, general),
            options: [
                { action: 'draw', label: '令董白摸两张牌' },
                { action: 'discard', label: '自己弃置两张牌' },
            ],
        },
    })
}) as ResponseHandler)

/** 连诛选项②可弃置的牌：目标自己的手牌 + 装备区，排除受黠慧锁定不能弃置的牌 */
function lianzhuDiscardPool(general: GeneralInstance): Card[] {
    return [...general.hand, ...Object.values(general.equip).filter((c): c is Card => !!c)]
        .filter((c) => !xiahuiLocksCard(general, c))
}

/** 目标完成“弃置两张牌”选择后：结算横置与可重复点名 */
function finishLianzhuAfterChoice(
    state: GameState,
    target: GeneralInstance,
    owner: GeneralInstance | undefined,
    pick: 1 | 2,
): void {
    const prevChoice = owner?.lianzhuLastChoice
    const wasChained = target.chained
    if (owner) {
        owner.lianzhuLastChoice = pick
        const targets = owner.lianzhuTargets ?? []
        const selfIdx = state.generals.indexOf(target)
        if (!targets.includes(selfIdx)) owner.lianzhuTargets = [...targets, selfIdx]
    }
    if (prevChoice !== undefined && prevChoice !== pick) {
        chainGeneral(state, target, '连诛')
    }
    // 未横置（且本次没有因此被横置）时可以换一个新目标重复流程
    if (!wasChained && owner?.alive && target.alive) {
        const nextCands = lianzhuCandidates(state, owner)
        if (nextCands.length > 0 && owner.hand.some((c) => isBlackCard(c))) {
            const resumed = startLianzhu(state, owner, owner.lianzhuPhaseKey ?? currentPhaseKey(state))
            if (resumed && 'error' in resumed) addLog(state, `【${getGeneralName(owner)}】【连诛】${resumed.error}`)
        }
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, LIANZHU, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, LIANZHU)
    if (!ctx.dongbai_lianzhu_choice) return { error: '当前不是连诛的选项询问' }
    const ownerIdx = ctx.dongbai_lianzhu_ownerIndex ?? indexOfGeneral(state, general)
    const owner = state.generals[ownerIdx]
    state.pendingResponseQueue.shift()
    general.lianzhuAwaitChoice = false
    const choice = String(data.action ?? '')
    const pick = choice === 'draw' ? 1 : 2
    if (pick === 1) {
        if (owner?.alive) {
            const drawn = drawForGeneral(state, owner, 2)
            owner.hand.push(...drawn)
            addLog(state, `【${getGeneralName(owner)}】【连诛】【${getGeneralName(general)}】令其摸${drawn.length}张牌`)
        }
        finishLianzhuAfterChoice(state, general, owner, 1)
        return
    }
    // 选项②主语是目标自己：由目标本人选择弃置两张牌；不足两张强制全弃
    const pool = lianzhuDiscardPool(general)
    if (pool.length > 2) {
        askPickCard(state, general, `${LIANZHU}_discard`, '连诛',
            '选择两张牌弃置（不足两张时才强制全弃）', {
                count: 2,
                minCount: 2,
                mode: 'discard',
                candidateCardIds: pool.map((c) => c.id),
                extra: {
                    dongbai_lianzhu_choice: true,
                    dongbai_lianzhu_ownerIndex: ownerIdx,
                },
                immediate: true,
            })
        return
    }
    const cards: Card[] = []
    for (const c of pool.slice(0, 2)) {
        const detached = detachCardFromHandOrEquip(state, general, c.id)
        if (!('error' in detached)) cards.push(detached)
    }
    if (cards.length > 0) discardCardsOf(state, general, cards)
    addLog(state, `【${getGeneralName(general)}】【连诛】弃置${cards.length}张牌`)
    finishLianzhuAfterChoice(state, general, owner, 2)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${LIANZHU}_discard`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, LIANZHU)
    const ownerIdx = ctx.dongbai_lianzhu_ownerIndex ?? -1
    const owner = state.generals[ownerIdx]
    const pool = lianzhuDiscardPool(general)
    const need = Math.min(2, pool.length)
    const rawIds = (Array.isArray(data.cardIds) ? data.cardIds : data.cardId ? [data.cardId] : []) as string[]
    const ids = [...new Set(rawIds)]
    if (ids.length !== need) return { error: `请选择${need}张牌` }
    if (ids.some((id) => !pool.some((c) => c.id === id))) return { error: '选择的牌不可弃置' }
    state.pendingResponseQueue.shift()
    const cards: Card[] = []
    for (const id of ids) {
        const detached = detachCardFromHandOrEquip(state, general, id)
        if (!('error' in detached)) cards.push(detached)
    }
    if (cards.length > 0) discardCardsOf(state, general, cards)
    addLog(state, `【${getGeneralName(general)}】【连诛】弃置${cards.length}张牌`)
    finishLianzhuAfterChoice(state, general, owner, 2)
}) as ResponseHandler)

/** 黠慧②：每名角色回合结束时，若有人手牌里的“黠慧”牌比本回合开始时少，董白可发动连诛 */
export function maybeXiahuiTurnEnd(state: GameState): void {
    const base = state.xiahuiHandBase ?? {}
    let decreased = false
    state.generals.forEach((g, i) => {
        if (!g.alive) return
        const now = g.hand.filter((c) => c.xiahuiTagged).length
        if (now < (base[String(i)] ?? 0)) decreased = true
    })
    if (!decreased) return
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, XIAHUI)) continue
        if (owner.lianzhuFreeTurn === state.turnSerial) continue
        if (owner.hand.every((c) => !isBlackCard(c))) continue
        if (lianzhuCandidates(state, owner).length === 0) continue
        owner.lianzhuFreeTurn = state.turnSerial
        askSkill(state, owner, `${LIANZHU}_free`, '黠慧',
            '本回合有角色的“黠慧”牌减少：是否发动【连诛】？',
            {
                dongbai_lianzhu_free: true,
                dongbai_lianzhu_phaseKey: currentPhaseKey(state),
                options: [{ action: 'lianzhu_free', label: '发动【连诛】' }, { action: 'decline', label: '不发动' }],
            },
            false)
        addLog(state, `【${getGeneralName(owner)}】【黠慧】可发动【连诛】`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${LIANZHU}_free`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, LIANZHU)
    if (String(data.action ?? '') !== 'lianzhu_free') return
    state.pendingResponseQueue.shift()
    const phaseKey = String(ctx.dongbai_lianzhu_phaseKey ?? currentPhaseKey(state))
    // 黠慧发动的连诛不占用「本阶段限一次」的记录
    general.lianzhuPhaseKey = undefined
    const resumed = startLianzhu(state, general, phaseKey)
    if (resumed && 'error' in resumed) addLog(state, `【${getGeneralName(general)}】【连诛】${resumed.error}`)
}) as ResponseHandler)

// ── 黠慧：其他角色获得董白的黑色牌后打标 ─────────────────────
registerCardGainHook((state, receiver, addedIds, prevOwn) => {
    const dongbai = state.generals.find((g) => g.alive && hasSkill(g, XIAHUI))
    if (!dongbai || dongbai === receiver) return
    const dongbaiIdx = state.generals.indexOf(dongbai)
    const before = prevOwn.get(dongbaiIdx)
    if (!before) return
    for (const id of addedIds) {
        const card = receiver.hand.find((c) => c.id === id)
            ?? Object.values(receiver.equip).find((c) => c?.id === id)
        if (!card || card.xiahuiTagged) continue
        if (!isBlackCard(card)) continue
        if (!before.has(id)) continue
        card.xiahuiTagged = true
        card.xiahuiHp = receiver.hp
        addLog(state, `【${getGeneralName(dongbai)}】【黠慧】${cardFullName(card)}成为“黠慧”牌（持有者【${getGeneralName(receiver)}】）`)
    }
})

/** 其它模块（card-use / respond / 弃置）用的出口 */
export function xiahuiBlocksCard(holder: GeneralInstance | null | undefined, card: CardLike | null | undefined): boolean {
    return xiahuiLocksCard(holder, card)
}

interface CardLike {
    xiahuiTagged?: boolean
    xiahuiHp?: number
}
