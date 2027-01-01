import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能实现：卫兹 / 界孟获 / 刘巴。
 *
 * 与 buzhi 同构：没有主动技能按钮，全部是「到点询问 + 引擎代选」的触发型技能，
 * 由 turn-start-phase / damage-triggers / turn-discard-phase / index.ts 的出入牌钩子调用。
 *
 * 四处口径说明：
 * 1. 援资「每轮限一次」按 roundSerial（每名存活角色各行动一次记一轮）记账；
 *    「其本回合造成伤害后」按 turnSerial 判定，两者不能混用。
 * 2. 烈节「弃置至多三张牌」与随后对伤害来源的弃牌都由玩家逐张点选（SKILL_PICK_CARD），
 *    不再由引擎按价值代选。
 * 3. 祸首的「代替其成为伤害来源」在 applyHuoshou 里锁定处理；「弃一张牌令伤害+1」
 *    由 resolveHuoshouDamage 推 SKILL_PICK_CARD 让界孟获本人选牌，避免在 dealDamage 里改攻击者。
 * 4. 流转只在「其他角色的回合、摸牌阶段之外获得牌」时给牌打上 liubaBlockTurn 标记；
 *    打标记、剔除目标、进弃牌堆后回收三处都以此标记为唯一依据。
 */
import {
    Card, CardSuit, GameState, GeneralInstance, ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { clearCentralMark, currentRound, findCardInHandOrEquip, getCentralCards, getDiscardPileCards, hasSkill, indexOfGeneral, recoverHp } from './base'
import { dealDamage, drawForGeneral } from './damage'
import { askPickCard } from './skill-primitives'
import { liubaOwnerIndex } from '../liuzhuan-predicates'

// ═════════════════════════════════════════════════════════════
// 卫兹 · 援资 / 烈节
// ═════════════════════════════════════════════════════════════

/** 援资：其他角色的准备阶段，可把全部手牌交给其（每轮限一次） */
export function maybeWeiziYuanzi(state: GameState, active: GeneralInstance): void {
    const owner = state.generals.find(g => g.alive && hasSkill(g, 'weizi_yuanzi'))
    if (!owner || owner === active) return
    if (owner.hand.length === 0) return
    if (owner.weiziYuanziRound === currentRound(state)) return
    const targetIdx = state.generals.indexOf(active)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'weizi_yuanzi',
            skillName: '援资',
            description: `将全部${owner.hand.length}张手牌交给【${getGeneralName(active)}】？其本回合造成伤害后，若你手牌数不大于其，你可以摸两张牌`,
            weizi_yuanzi_targetIndex: targetIdx,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【援资】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'weizi_yuanzi', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'weizi_yuanzi')
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const targetIdx = ctx.weizi_yuanzi_targetIndex ?? -1
    const target = state.generals[targetIdx]
    if (!target?.alive) return
    const given = general.hand.splice(0, general.hand.length)
    if (given.length === 0) return
    target.hand.push(...given)
    general.weiziYuanziTarget = targetIdx
    general.weiziYuanziTurn = state.turnSerial
    general.weiziYuanziRound = currentRound(state)
    general.weiziYuanziDone = false
    addLog(state, `【${getGeneralName(general)}】【援资】将${given.length}张手牌交给【${getGeneralName(target)}】`)
}) as ResponseHandler)

/** 援资的后续：交牌对象本回合造成伤害后，若卫兹手牌数不大于其，摸两张牌 */
export function maybeWeiziYuanziDamage(state: GameState, attacker: GeneralInstance | null): void {
    if (!attacker) return
    const owner = state.generals.find(g => g.alive && hasSkill(g, 'weizi_yuanzi')
        && g.weiziYuanziTarget !== undefined
        && g.weiziYuanziTurn === state.turnSerial
        && !g.weiziYuanziDone)
    if (!owner) return
    if (state.generals.indexOf(attacker) !== owner.weiziYuanziTarget) return
    if (owner.hand.length > attacker.hand.length) return
    owner.weiziYuanziDone = true
    const drawn = drawForGeneral(state, owner, 2)
    owner.hand.push(...drawn)
    addLog(state, `【${getGeneralName(owner)}】【援资】因【${getGeneralName(attacker)}】造成伤害，摸${drawn.length}张牌`)
}

/** 弃置手牌或装备区里指定的一组牌，返回实际弃置的牌 */
function discardOwnCards(state: GameState, general: GeneralInstance, ids: string[]): Card[] {
    const dropped: Card[] = []
    for (const id of ids) {
        const handPos = general.hand.findIndex(c => c.id === id)
        if (handPos >= 0) {
            dropped.push(general.hand.splice(handPos, 1)[0])
            continue
        }
        for (const slot of Object.keys(general.equip) as Array<keyof typeof general.equip>) {
            if (general.equip[slot]?.id === id) {
                dropped.push(general.equip[slot] as Card)
                general.equip[slot] = undefined as any
                break
            }
        }
    }
    enterDiscardPile(state, ...dropped)
    return dropped
}

/** 烈节：受到伤害后，弃置至多三张牌并摸等量牌，然后弃置伤害来源至多 X 张牌 */
export function maybeWeiziLieJie(
    state: GameState,
    target: GeneralInstance,
    attacker: GeneralInstance | null,
): void {
    if (!target.alive || !hasSkill(target, 'weizi_liejie')) return
    if (target.hand.length === 0 && !Object.values(target.equip).some((c) => !!c)) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'weizi_liejie')) return
    // 受到伤害后的询问要立即结算，不能排在群伤余下目标之后
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: 'weizi_liejie',
            skillName: '烈节',
            description: '弃置至多三张牌并摸等量牌，然后弃置伤害来源至多X张牌（X为以此法弃置的红色牌数）？',
            weizi_liejie_attackerIndex: attacker ? state.generals.indexOf(attacker) : -1,
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【烈节】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'weizi_liejie', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'weizi_liejie')
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const pool = [
        ...general.hand.map(c => c.id),
        ...Object.values(general.equip).filter((c): c is Card => !!c).map(c => c.id),
    ]
    if (pool.length === 0) return
    askPickCard(state, general, 'weizi_liejie_pick', '烈节',
        `选择至多${Math.min(3, pool.length)}张牌弃置并摸等量的牌`, {
            count: Math.min(3, pool.length),
            mode: 'discard',
            candidateCardIds: pool,
            immediate: true,
            extra: {
                allowEquip: true,
                minCount: 1,
                mandatory: true,
                weizi_liejie_attackerIndex: ctx.weizi_liejie_attackerIndex,
            },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'weizi_liejie_pick', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'weizi_liejie')
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    if (ids.length === 0) return { error: '至少选择一张牌' }
    if (ids.length > 3) return { error: '至多选择三张牌' }
    const owned = new Set([
        ...general.hand.map(c => c.id),
        ...Object.values(general.equip).filter((c): c is Card => !!c).map(c => c.id),
    ])
    if (!ids.every(id => owned.has(id))) return { error: '只能选择自己的牌' }
    state.pendingResponseQueue.shift()
    const picked = discardOwnCards(state, general, ids)
    const red = picked.filter(c => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
    const drawn = drawForGeneral(state, general, picked.length)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【烈节】弃置${picked.length}张牌（其中红色${red}张）并摸${drawn.length}张牌`)
    const attacker = state.generals[ctx.weizi_liejie_attackerIndex ?? -1]
    if (red <= 0 || !attacker?.alive) return
    const pool = [
        ...attacker.hand.map(c => c.id),
        ...Object.values(attacker.equip).filter((c): c is Card => !!c).map(c => c.id),
    ]
    if (pool.length === 0) return
    askPickCard(state, general, 'weizi_liejie_attacker', '烈节',
        `选择弃置【${getGeneralName(attacker)}】至多${Math.min(red, pool.length)}张牌`, {
            count: Math.min(red, pool.length),
            mode: 'discard',
            candidateCardIds: pool,
            immediate: true,
            extra: {
                allowEquip: true,
                minCount: 1,
                weizi_liejie_attackerIndex: ctx.weizi_liejie_attackerIndex,
                weizi_liejie_red: red,
            },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'weizi_liejie_attacker', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'weizi_liejie')
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const attacker = state.generals[ctx.weizi_liejie_attackerIndex ?? -1]
    if (!attacker?.alive) return
    const red = ctx.weizi_liejie_red ?? 0
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    if (ids.length === 0) return { error: '至少选择一张牌' }
    if (ids.length > red) return { error: `至多选择${red}张牌` }
    const owned = new Set([
        ...attacker.hand.map(c => c.id),
        ...Object.values(attacker.equip).filter((c): c is Card => !!c).map(c => c.id),
    ])
    if (!ids.every(id => owned.has(id))) return { error: '只能选择伤害来源区域里的牌' }
    const dropped = discardOwnCards(state, attacker, ids)
    if (dropped.length > 0) {
        addLog(state, `【${getGeneralName(general)}】【烈节】弃置【${getGeneralName(attacker)}】的${dropped.length}张牌`)
    }
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 界孟获 · 祸首 / 再起
// ═════════════════════════════════════════════════════════════

/**
 * 祸首：锁定部分——南蛮入侵的伤害来源改为界孟获。
 * 可选的「弃一张牌令伤害+1」需要界孟获本人选牌，见 resolveHuoshouDamage。
 */
export function applyHuoshou(
    state: GameState,
    source: GeneralInstance | null,
    target: GeneralInstance,
): { source: GeneralInstance | null; amount: number } {
    const owner = state.generals.find(g => g.alive && hasSkill(g, 'menghuo_jie_huoshou'))
    if (!owner || owner === target) return { source, amount: 1 }
    if (source && source !== owner && owner !== source) {
        addLog(state, `【${getGeneralName(owner)}】【祸首】代替【${getGeneralName(source)}】成为此【南蛮入侵】的伤害来源`)
        return { source: owner, amount: 1 }
    }
    return { source, amount: 1 }
}

/** 祸首伤害结算：把可选加伤交给界孟获本人选一张牌弃置（询问前先替换来源） */
export function resolveHuoshouDamage(
    state: GameState,
    source: GeneralInstance | null,
    target: GeneralInstance,
    cardId?: string,
): void {
    const h = applyHuoshou(state, source, target)
    const owner = state.generals.find(g => g.alive && hasSkill(g, 'menghuo_jie_huoshou'))
    if (!owner || owner === target) {
        dealDamage(state, h.source, target, 1, cardId)
        return
    }
    const pool = [
        ...owner.hand.map(c => c.id),
        ...Object.values(owner.equip).filter((c): c is Card => !!c).map(c => c.id),
    ]
    if (pool.length === 0) {
        dealDamage(state, h.source, target, 1, cardId)
        return
    }
    askPickCard(state, owner, 'menghuo_jie_huoshou_pick', '祸首',
        '你可以弃置一张牌，令此【南蛮入侵】造成的伤害+1（取消则不弃牌）', {
            count: 1,
            mode: 'huoshou',
            candidateCardIds: pool,
            immediate: true,
            extra: {
                allowEquip: true,
                minCount: 1,
                menghuo_jie_huoshou_sourceIndex: h.source ? indexOfGeneral(state, h.source) : -1,
                menghuo_jie_huoshou_targetIndex: indexOfGeneral(state, target),
                menghuo_jie_huoshou_cardId: cardId ?? '',
            },
        })
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'menghuo_jie_huoshou_pick', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'menghuo_jie_huoshou')
    const srcIdx = ctx.menghuo_jie_huoshou_sourceIndex ?? -1
    const tgtIdx = ctx.menghuo_jie_huoshou_targetIndex ?? -1
    const source = srcIdx >= 0 ? state.generals[srcIdx] ?? null : null
    const target = state.generals[tgtIdx]
    const sourceCardId = ctx.menghuo_jie_huoshou_cardId || undefined
    if (!target?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    if (data.action === 'decline') {
        state.pendingResponseQueue.shift()
        dealDamage(state, source, target, 1, sourceCardId)
        return
    }
    const raw = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    const ids = [...new Set(raw)]
    if (ids.length !== 1) return { error: '请选择一张牌弃置（或取消）' }
    const owned = new Set([
        ...general.hand.map(c => c.id),
        ...Object.values(general.equip).filter((c): c is Card => !!c).map(c => c.id),
    ])
    if (!owned.has(ids[0])) return { error: '只能弃置自己区域里的一张牌' }
    state.pendingResponseQueue.shift()
    const dropped = discardOwnCards(state, general, ids)
    if (dropped.length > 0) {
        addLog(state, `【${getGeneralName(general)}】【祸首】弃置${cardFullName(dropped[0])}，令此【南蛮入侵】伤害+1`)
    }
    dealDamage(state, source, target, dropped.length > 0 ? 2 : 1, sourceCardId)
}) as ResponseHandler)

/** 再起：弃牌阶段结束时，令至多 X 名角色各选择摸一张或令界孟获回复 1 点体力 */
export function maybeMenghuoJieZaiqi(state: GameState, active: GeneralInstance): boolean {
    const owner = state.generals.find(g => g.alive && hasSkill(g, 'menghuo_jie_zaiqi'))
    if (!owner || owner !== active) return false
    const x = getCentralCards(state).filter(c =>
        c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
    if (x <= 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'menghuo_jie_zaiqi',
            skillName: '再起',
            description: `本回合置入弃牌堆的红色牌${x}张：令至多${x}名角色各选择「摸一张牌」或「令你回复1点体力」？`,
            menghuo_jie_zaiqi_count: x,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【再起】（X=${x}）`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'menghuo_jie_zaiqi', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'menghuo_jie_zaiqi')
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const count = Math.max(0, ctx.menghuo_jie_zaiqi_count ?? 0)
    if (count === 0) return
    const candidates = state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive).map(({ i }) => i)
    if (candidates.length === 0) return
    const ownerIdx = Number(ctx.menghuo_jie_zaiqi_owner ?? indexOfGeneral(state, general))
    // 原文「令至多X名角色各选择一项」：先由界孟获选角色，再由每名被选角色自己选
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: 'menghuo_jie_zaiqi_pick',
            skillName: '再起',
            description: `选择至多${count}名角色（可放弃选择）`,
            candidateIndices: candidates,
            maxPicks: count,
            menghuo_jie_zaiqi_owner: ownerIdx,
            menghuo_jie_zaiqi_count: count,
        },
    })
    addLog(state, `【${getGeneralName(general)}】【再起】选择至多${count}名角色`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'menghuo_jie_zaiqi_choice', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const owner = state.generals[Number(ctx.menghuo_jie_zaiqi_owner ?? -1)]
    const action = String((data as { action?: string }).action ?? 'draw')
    if (action === 'heal') {
        if (owner?.alive) {
            const healed = recoverHp(state, owner, 1)
            addLog(state, `【${getGeneralName(general)}】【再起】选择令【${getGeneralName(owner)}】回复1点体力（实际${healed}）`)
        }
    } else if (action === 'draw') {
        const drawn = drawForGeneral(state, general, 1)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【再起】选择摸一张牌（${drawn.length}张）`)
    }
    const rest = [...((ctx.menghuo_jie_zaiqi_targets as number[] | undefined) ?? [])]
    const next = rest.shift()
    if (next !== undefined && state.generals[next]?.alive) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: next,
            context: {
                skillId: 'menghuo_jie_zaiqi_choice',
                skillName: '再起',
                description: '选择一项：1.摸一张牌；2.令界孟获回复1点体力',
                options: [
                    { action: 'draw', label: '摸一张牌' },
                    { action: 'heal', label: '令界孟获回复1点体力' },
                ],
                menghuo_jie_zaiqi_owner: Number(ctx.menghuo_jie_zaiqi_owner ?? -1),
                menghuo_jie_zaiqi_targets: rest,
                menghuo_jie_zaiqi_count: ctx.menghuo_jie_zaiqi_count,
            },
        })
    }
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 刘巴 · 流转 / 铸币
// ═════════════════════════════════════════════════════════════

/** 流转①：其他角色于其回合摸牌阶段外获得的牌打上标记 */
export function maybeLiubaLiuzhuanMark(state: GameState, owner: GeneralInstance, addedIds: string[]): void {
    if (addedIds.length === 0) return
    const selfIdx = state.generals.indexOf(owner)
    const liubaIdx = liubaOwnerIndex(state)
    if (liubaIdx < 0 || liubaIdx === selfIdx) return
    // 「其他角色的回合内」：刘巴自己的回合不算
    if (state.activeGeneralIndex === liubaIdx) return
    if (state.turnPhase === TurnPhase.DRAW) return
    for (const id of addedIds) {
        const card = owner.hand.find(c => c.id === id) ?? findCardInHandOrEquip(owner, id)
        if (!card) continue
        card.liubaBlockTurn = state.turnSerial
        card.liubaBlockOwner = selfIdx
    }
}

/** 流转②：这些牌本回合进入弃牌堆后，刘巴获得之 */
export function maybeLiubaLiuzhuanCapture(state: GameState, fresh: Card[]): void {
    const ownerIdx = liubaOwnerIndex(state)
    const owner = ownerIdx >= 0 ? state.generals[ownerIdx] : undefined
    if (!owner) return
    const captured: Card[] = []
    for (const card of fresh) {
        if (card.liubaBlockTurn !== state.turnSerial) continue
        if (card.centralTurn !== state.turnSerial) continue
        const idx = state.discard.findIndex(c => c.id === card.id)
        if (idx < 0) continue
        state.discard.splice(idx, 1)
        clearCentralMark(card)
        captured.push(card)
    }
    if (captured.length === 0) return
    for (const card of captured) {
        card.liubaBlockTurn = undefined
        card.liubaBlockOwner = undefined
    }
    owner.hand.push(...captured)
    addLog(state, `【${getGeneralName(owner)}】【流转】获得本回合进入弃牌堆的${captured.length}张牌`)
}

/** 铸币：方块牌因弃置进入弃牌堆后，可把一张【无中生有】置于牌堆顶（由刘巴本人选择是否发动） */
export function maybeLiubaZhubi(state: GameState, fresh: Card[]): void {
    const owner = state.generals.find(g => g.alive && hasSkill(g, 'liuba_zhubi'))
    if (!owner) return
    if (!fresh.some(c => c.suit === CardSuit.DIAMOND)) return
    const pileCard = getDiscardPileCards(state).find(c => c.name === TrickCardName.DRAW_TWO)
        ?? state.deck.find(c => c.name === TrickCardName.DRAW_TWO)
    if (!pileCard) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'liuba_zhubi',
            skillName: '铸币',
            description: '可将一张【无中生有】置于牌堆顶',
            options: [
                { action: 'confirm', label: '置于牌堆顶' },
                { action: 'decline', label: '不发动' },
            ],
            liuba_zhubi_cardId: pileCard.id,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【铸币】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'liuba_zhubi', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'liuba_zhubi')
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'confirm') return
    const cardId = ctx.liuba_zhubi_cardId as string | undefined
    let card: Card | undefined
    const di = state.discard.findIndex(c => c.id === cardId)
    if (di >= 0) card = state.discard.splice(di, 1)[0]
    if (!card) {
        const ki = state.deck.findIndex(c => c.id === cardId)
        if (ki >= 0) card = state.deck.splice(ki, 1)[0]
    }
    if (!card) return
    state.deck.unshift(card)
    addLog(state, `【${getGeneralName(general)}】【铸币】将一张【无中生有】置于牌堆顶`)
}) as ResponseHandler)
