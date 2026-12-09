/**
 * 技能实现：卫兹 / 界孟获 / 刘巴。
 *
 * 与 brawl15 同构：没有主动技能按钮，全部是「到点询问 + 引擎代选」的触发型技能，
 * 由 turn-start-phase / damage-triggers / turn-discard-phase / index.ts 的出入牌钩子调用。
 *
 * 四处口径说明：
 * 1. 援资「每轮限一次」按 roundSerial（每名存活角色各行动一次记一轮）记账；
 *    「其本回合造成伤害后」按 turnSerial 判定，两者不能混用。
 * 2. 烈节「弃置至多三张牌」由引擎代选（手牌里价值最低的至多三张），X 取其中红色牌数，
 *    再弃置伤害来源的等量张牌（手牌优先、装备其次，同样取价值最低）。
 * 3. 祸首的「代替其成为伤害来源」与「弃一张牌令伤害+1」都在南蛮入侵的结算处
 *    （applyHuoshou）一次性处理，避免在 dealDamage 里改攻击者。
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
import { cardKeepValue, currentRound, findCardInHandOrEquip, hasSkill, indexOfGeneral, recoverHp } from './base'
import { drawForGeneral } from './damage'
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
            yuanziTargetIndex: targetIdx,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【援资】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'weizi_yuanzi', ((state, general, pending, data) => {
    const ctx = pending.context as Record<string, any>
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const target = state.generals[ctx.yuanziTargetIndex as number]
    if (!target?.alive) return
    const given = general.hand.splice(0, general.hand.length)
    if (given.length === 0) return
    target.hand.push(...given)
    general.weiziYuanziTarget = ctx.yuanziTargetIndex as number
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

/** 最差的 n 张牌（手牌优先，装备补足）：烈节 / 祸首的代选口径 */
function worstCardsOf(general: GeneralInstance, n: number): Card[] {
    const hand = [...general.hand].sort((a, b) => cardKeepValue(a) - cardKeepValue(b))
    const picked = hand.slice(0, n)
    if (picked.length >= n) return picked
    const equips = Object.values(general.equip)
        .filter((c): c is Card => !!c)
        .sort((a, b) => cardKeepValue(a) - cardKeepValue(b))
    return [...picked, ...equips.slice(0, n - picked.length)]
}

/** 烈节：受到伤害后，弃置至多三张牌并摸等量牌，然后弃置伤害来源至多 X 张牌 */
export function maybeWeiziLieJie(
    state: GameState,
    target: GeneralInstance,
    attacker: GeneralInstance | null,
): void {
    if (!target.alive || !hasSkill(target, 'weizi_liejie')) return
    if (target.hand.length === 0) return
    if (state.pendingResponseQueue.some(p => (p.context as Record<string, any>).skillId === 'weizi_liejie')) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: 'weizi_liejie',
            skillName: '烈节',
            description: '弃置至多三张牌并摸等量牌，然后弃置伤害来源至多X张牌（X为以此法弃置的红色牌数）？',
            liejieAttackerIndex: attacker ? state.generals.indexOf(attacker) : -1,
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【烈节】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'weizi_liejie', ((state, general, pending, data) => {
    const ctx = pending.context as Record<string, any>
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const picked = worstCardsOf(general, 3)
    if (picked.length === 0) return
    for (const card of picked) {
        const handPos = general.hand.findIndex(c => c.id === card.id)
        if (handPos >= 0) {
            general.hand.splice(handPos, 1)
        } else {
            for (const slot of Object.keys(general.equip) as Array<keyof typeof general.equip>) {
                if (general.equip[slot]?.id === card.id) general.equip[slot] = undefined as any
            }
        }
        state.discard.push(card)
    }
    const red = picked.filter(c => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
    const drawn = drawForGeneral(state, general, picked.length)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【烈节】弃置${picked.length}张牌（其中红色${red}张）并摸${drawn.length}张牌`)
    const attacker = state.generals[ctx.liejieAttackerIndex as number]
    if (red <= 0 || !attacker || !attacker.alive) return
    const dropped = worstCardsOf(attacker, red)
    for (const card of dropped) {
        const handPos = attacker.hand.findIndex(c => c.id === card.id)
        if (handPos >= 0) {
            attacker.hand.splice(handPos, 1)
        } else {
            for (const slot of Object.keys(attacker.equip) as Array<keyof typeof attacker.equip>) {
                if (attacker.equip[slot]?.id === card.id) attacker.equip[slot] = undefined as any
            }
        }
        state.discard.push(card)
    }
    if (dropped.length > 0) {
        addLog(state, `【${getGeneralName(general)}】【烈节】弃置【${getGeneralName(attacker)}】的${dropped.length}张牌`)
    }
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 界孟获 · 祸首 / 再起
// ═════════════════════════════════════════════════════════════

/**
 * 祸首：南蛮入侵的伤害来源与 +1。
 * 返回本次伤害实际使用的来源与伤害值；界孟获自己使用南蛮入侵时不改来源，只享受 +1。
 */
export function applyHuoshou(
    state: GameState,
    source: GeneralInstance | null,
    target: GeneralInstance,
): { source: GeneralInstance | null; amount: number } {
    const owner = state.generals.find(g => g.alive && hasSkill(g, 'menghuo_jie_huoshou'))
    if (!owner || owner === target) return { source, amount: 1 }
    let amount = 1
    const card = owner.hand.length > 0 ? worstCardsOf(owner, 1)[0] : undefined
    if (card) {
        const handPos = owner.hand.findIndex(c => c.id === card.id)
        if (handPos >= 0) owner.hand.splice(handPos, 1)
        else {
            for (const slot of Object.keys(owner.equip) as Array<keyof typeof owner.equip>) {
                if (owner.equip[slot]?.id === card.id) owner.equip[slot] = undefined as any
            }
        }
        state.discard.push(card)
        amount = 2
        addLog(state, `【${getGeneralName(owner)}】【祸首】弃置${cardFullName(card)}，令此【南蛮入侵】伤害+1`)
    }
    if (source && source !== owner && owner !== source) {
        addLog(state, `【${getGeneralName(owner)}】【祸首】代替【${getGeneralName(source)}】成为此【南蛮入侵】的伤害来源`)
        return { source: owner, amount }
    }
    return { source, amount }
}

/** 再起：弃牌阶段结束时，令至多 X 名角色各选择摸一张或令界孟获回复 1 点体力 */
export function maybeMenghuoJieZaiqi(state: GameState, active: GeneralInstance): boolean {
    const owner = state.generals.find(g => g.alive && hasSkill(g, 'menghuo_jie_zaiqi'))
    if (!owner || owner !== active) return false
    const x = state.discard.filter(c => c.discardTurn === state.turnSerial
        && (c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND)).length
    if (x <= 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'menghuo_jie_zaiqi',
            skillName: '再起',
            description: `本回合置入弃牌堆的红色牌${x}张：令至多${x}名角色各选择「摸一张牌」或「令你回复1点体力」？`,
            zaiqiCount: x,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【再起】（X=${x}）`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'menghuo_jie_zaiqi', ((state, general, pending, data) => {
    const ctx = pending.context as Record<string, any>
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const count = Math.max(0, (ctx.zaiqiCount as number) ?? 0)
    if (count === 0) return
    // 引擎代选：友方优先、手牌少优先；界孟获已受伤时友方选「回复」否则选「摸一张」
    const picks = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive)
        .sort((a, b) => {
            const fa = a.g.faction === general.faction ? 0 : 1
            const fb = b.g.faction === general.faction ? 0 : 1
            return fa - fb || a.g.hand.length - b.g.hand.length || a.i - b.i
        })
        .slice(0, count)
    let healed = 0
    let drawnTotal = 0
    for (const { g } of picks) {
        const friendly = g.faction === general.faction
        if (friendly && general.hp < general.maxHp) {
            healed += recoverHp(state, general, 1)
            continue
        }
        const drawn = drawForGeneral(state, g, 1)
        g.hand.push(...drawn)
        drawnTotal += drawn.length
    }
    addLog(state, `【${getGeneralName(general)}】【再起】令${picks.length}名角色结算：摸牌${drawnTotal}张，回复${healed}点体力`)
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
        const idx = state.discard.findIndex(c => c.id === card.id)
        if (idx < 0) continue
        state.discard.splice(idx, 1)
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

/** 铸币：方块牌因弃置进入弃牌堆后，把一张【无中生有】置于牌堆顶 */
export function maybeLiubaZhubi(state: GameState, fresh: Card[]): void {
    const owner = state.generals.find(g => g.alive && hasSkill(g, 'liuba_zhubi'))
    if (!owner) return
    if (!fresh.some(c => c.suit === CardSuit.DIAMOND)) return
    const fromDiscard = state.discard.findIndex(c => c.name === TrickCardName.DRAW_TWO)
    let card: Card | undefined
    if (fromDiscard >= 0) {
        card = state.discard.splice(fromDiscard, 1)[0]
    } else {
        const inDeck = state.deck.findIndex(c => c.name === TrickCardName.DRAW_TWO)
        if (inDeck >= 0) card = state.deck.splice(inDeck, 1)[0]
    }
    if (!card) return
    state.deck.unshift(card)
    addLog(state, `【${getGeneralName(owner)}】【铸币】将一张【无中生有】置于牌堆顶`)
}
