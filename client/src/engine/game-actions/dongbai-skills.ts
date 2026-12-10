/**
 * 董白：连诛 / 黠慧。
 *
 * 连诛——出牌阶段限一次。展示并交给一名其他角色一张黑色牌，其选择：
 *   1. 董白摸两张牌；2. 其自己弃置两张牌（不足则全弃）。
 *   若目标此前未横置，可在本回合尚未被本技能指定过的角色上重复流程；
 *   若本次选择与本回合上一个目标的选择不同，横置该目标。
 *   【差异】文本「弃置两张牌」未写主语，落地为目标自己弃置。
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
import { GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName, isBlackCard } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { registerCardGainHook } from './card-gain-hooks'
import { askChooseTarget, askSkill, chainGeneral, drawForGeneral } from './damage'
import { askPickCard } from './skill-primitives'
import { currentPhaseKey, discardCardsOf, hasSkill, indexOfGeneral } from './base'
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
        { lianzhuCardId: card.id })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${LIANZHU}_target`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cands = ((ctx as any).candidateIndices as number[] | undefined) ?? []
    const idx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名合法的其他角色' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    const cardId = String((ctx as any).lianzhuCardId ?? general.lianzhuCardId ?? '')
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
            lianzhuChoice: true,
            lianzhuOwnerIndex: indexOfGeneral(state, general),
            options: [
                { action: 'draw', label: '令董白摸两张牌' },
                { action: 'discard', label: '自己弃置两张牌' },
            ],
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, LIANZHU, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    if (!(ctx as any).lianzhuChoice) return { error: '当前不是连诛的选项询问' }
    const ownerIdx = Number((ctx as any).lianzhuOwnerIndex ?? indexOfGeneral(state, general))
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
    } else {
        // 黠慧的“不能弃置”同样约束连诛的第二项：优先挑没打标的牌
        const pool = general.hand.filter((c) => !xiahuiLocksCard(general, c))
        const cards = pool.slice(0, Math.min(2, pool.length))
        if (cards.length > 0) {
            general.hand = general.hand.filter((c) => !cards.includes(c))
            discardCardsOf(state, general, cards)
        }
        addLog(state, `【${getGeneralName(general)}】【连诛】弃置${cards.length}张牌`)
    }
    const prevChoice = owner?.lianzhuLastChoice
    const wasChained = general.chained
    if (owner) {
        owner.lianzhuLastChoice = pick
        const targets = owner.lianzhuTargets ?? []
        const selfIdx = state.generals.indexOf(general)
        if (!targets.includes(selfIdx)) owner.lianzhuTargets = [...targets, selfIdx]
    }
    if (prevChoice !== undefined && prevChoice !== pick) {
        chainGeneral(state, general, '连诛')
    }
    // 未横置（且本次没有因此被横置）时可以换一个新目标重复流程
    if (!wasChained && owner?.alive && general.alive) {
        const nextCands = lianzhuCandidates(state, owner)
        if (nextCands.length > 0 && owner.hand.some((c) => isBlackCard(c))) {
            const resumed = startLianzhu(state, owner, owner.lianzhuPhaseKey ?? currentPhaseKey(state))
            if (resumed && 'error' in resumed) addLog(state, `【${getGeneralName(owner)}】【连诛】${resumed.error}`)
        }
    }
    return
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
                lianzhuFree: true,
                lianzhuPhaseKey: currentPhaseKey(state),
                options: [{ action: 'lianzhu_free', label: '发动【连诛】' }],
            },
            false)
        addLog(state, `【${getGeneralName(owner)}】【黠慧】可发动【连诛】`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${LIANZHU}_free`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    if (String(data.action ?? '') !== 'lianzhu_free') return
    state.pendingResponseQueue.shift()
    const phaseKey = String((ctx as any).lianzhuPhaseKey ?? currentPhaseKey(state))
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

/** 黠慧①：体力值减少前不能使用；体力一旦低于打标值就永久解锁（判定见 legal-gates 的 xiahuiLocksCard） */
export function xiahuiLocked(holder: GeneralInstance, card: CardLike): boolean {
    return xiahuiLocksCard(holder, card)
}

/** 其它模块（card-use / respond / 弃置）用的出口 */
export function xiahuiBlocksCard(holder: GeneralInstance | null | undefined, card: CardLike | null | undefined): boolean {
    return xiahuiLocksCard(holder, card)
}

interface CardLike {
    xiahuiTagged?: boolean
    xiahuiHp?: number
}
