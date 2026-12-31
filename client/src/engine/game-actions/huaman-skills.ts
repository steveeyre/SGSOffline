/**
 * 花鬘：象阵 / 芳踪 / 嬉战（乱斗池）。
 *
 * 象阵（锁定技）：①【南蛮入侵】对你无效；②【南蛮入侵】结算结束后，若此牌造成过伤害，
 * 你与伤害来源各摸一张牌。
 * 口径：引擎没有「牌结算完毕」回调，②落在伤害后效锚点上——同一张【南蛮入侵】只结算一次
 * （按牌 id 记账），多目标受伤也只触发一次。
 *
 * 芳踪（锁定技）：①你使用伤害类卡牌不能对你攻击范围内的角色为目标；②攻击范围内含有你的
 * 其他角色使用伤害类卡牌时不能指定你为目标；③结束阶段，你将手牌摸至 X（X 为场上存活人数）。
 * ①/②两个方向都登记在 `legal-target-hooks` 的 `target` 阶段（候选层），并在
 * `dispatchCardUse` 里做同样的硬校验，保证候选层与结算层一份判据。
 *
 * 嬉战（锁定技）：其他角色的回合开始时，你选择一项：①弃置一张牌令本回合「芳踪」失效；
 * ②失去1点体力。若弃置的牌花色为 ♠/♥/♣/♦，分别令其视为使用【酒】/你视为使用【无中生有】/
 * 你视为对其使用【铁索连环】/你视为对其使用【火杀】。
 */
import {
    Card, CardCategory, CardSuit, GameState, GeneralInstance, ResponseType, TrickCardName,
} from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { resolveSkillX } from './skill-x'
import {
    clearEquipSlot, discardCardsOf, drinkVirtualWine, hasSkill,
} from './base'
import { askSkill, drawForGeneral, loseHp } from './damage'
import { askPickCard } from './skill-primitives'
import { registerDamageAftershock } from './damage-aftershock'
import { registerAutoExecute } from './auto-execute'
import { engineDeps, isDamageCard } from './generals-shared'
import { registerLegalTargetGuard } from './legal-target-hooks'

export const XIANGZHEN = 'huaman_xiangzhen'
export const FANGZONG = 'huaman_fangzong'
export const XIZHAN = 'huaman_xizhan'

/** 芳踪此刻是否有效（被嬉战①关掉后本回合失效） */
export function fangzongActive(general: GeneralInstance, turnSerial: number | undefined): boolean {
    if (!hasSkill(general, FANGZONG)) return false
    return general.fangzongOffTurn === undefined || general.fangzongOffTurn !== turnSerial
}

/** 区里的牌（手牌 + 装备区），供弃牌询问用 */
export function areaCardIds(general: GeneralInstance): string[] {
    return [...general.hand.map((c) => c.id),
    ...Object.values(general.equip).filter((c): c is Card => !!c).map((c) => c.id)]
}

/** 弃置自己区域的一张牌（手牌 / 装备区） */
export function discardAreaCardOf(state: GameState, owner: GeneralInstance, cardId: string): Card | undefined {
    const hi = owner.hand.findIndex((c) => c.id === cardId)
    if (hi >= 0) {
        const [card] = owner.hand.splice(hi, 1)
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

// ── 象阵 ────────────────────────────────────────────────────

// 象阵①（花鬘）的判据统一放在 target-predicates，供用牌流程与测试共用
export { xiangzhenNamanImmune } from '../target-predicates'

/** ②【南蛮入侵】造成伤害后：把结算挂到队列末尾，等全部目标响应完（=结算结束后）再摸 */
registerDamageAftershock('afterDamageAliveTail', 5, (ctx) => {
    const { state, attacker, damageCardId, amount } = ctx
    if (!damageCardId || amount <= 0) return
    const card = state.discard.find((c) => c.id === damageCardId)
        ?? state.generals.flatMap((g) => [...g.hand, ...g.judgeZone, ...Object.values(g.equip)]).find((c) => c?.id === damageCardId)
    if (!card || String(card.name) !== String(TrickCardName.BARBARIANS)) return
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, XIANGZHEN)) continue
        const seen = g.xiangzhenNamanIds ?? []
        if (seen.includes(damageCardId)) continue
        g.xiangzhenNamanIds = [...seen.slice(-10), damageCardId]
        // autoExecute 条目推在队列末尾：此牌剩下的目标响应都排在它前面，
        // 跑到这里时【南蛮入侵】才算结算完（伤害后效本身发生在逐个目标结算中间）。
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(g),
            context: {
                skillId: 'huaman_xiangzhen_settle',
                skillName: '象阵',
                autoExecute: true,
                huaman_xiangzhen_cardId: damageCardId,
                huaman_xiangzhen_sourceIndex: attacker ? state.generals.indexOf(attacker) : undefined,
            },
        })
    }
})

/** 象阵②的实际结算：由 autoExecute 在南蛮全部目标响应之后执行 */
registerAutoExecute('huaman_xiangzhen_settle', (state, general, pending, ctx) => {
    if (!general.alive) return
    const cardId = ctx.huaman_xiangzhen_cardId as string | undefined
    if (!cardId) return
    const srcIdx = ctx.huaman_xiangzhen_sourceIndex as number | undefined
    const drawn = drawForGeneral(state, general, 1)
    general.hand.push(...drawn)
    const card = state.discard.find((c) => c.id === cardId)
    addLog(state, `【${getGeneralName(general)}】【象阵】${card ? cardFullName(card) : '【南蛮入侵】'}结算结束且造成过伤害，其摸${drawn.length}张牌`)
    const source = srcIdx !== undefined ? state.generals[srcIdx] : undefined
    if (source?.alive && source !== general) {
        const ad = drawForGeneral(state, source, 1)
        source.hand.push(...ad)
        addLog(state, `【${getGeneralName(source)}】【象阵】作为伤害来源摸${ad.length}张牌`)
    }
})

// ── 芳踪 ────────────────────────────────────────────────────

/**
 * 目标层面的芳踪限制（纯查询，候选层与结算层共用一个判据）：
 *  - active 是芳踪持有者：伤害类牌不能指定自己攻击范围内的角色；
 *  - 目标是芳踪持有者：active 的攻击范围包含该目标时不能用伤害类牌指定。
 * 返回 undefined 表示没有限制，否则返回拒绝原因。
 */
export function fangzongBlocksTarget(
    state: GameState,
    active: GeneralInstance,
    card: Card,
    index: number,
): string | undefined {
    const target = state.generals[index]
    if (!target?.alive || target === active) return undefined
    if (card.category === CardCategory.EQUIPMENT) return undefined
    if (!isDamageCard(card)) return undefined
    if (fangzongActive(active, state.turnSerial)) {
        const inRange = getAttackRange(active, target, state.generals).inRange
        if (inRange) return '【芳踪】：不能对你攻击范围内的角色使用伤害类牌'
    }
    if (fangzongActive(target, state.turnSerial)) {
        const coversMe = getAttackRange(target, active, state.generals).inRange
        if (coversMe) return `【芳踪】：【${getGeneralName(target)}】的攻击范围内含有你，不能对其使用伤害类牌`
    }
    return undefined
}

// 芳踪①/②登记进合法目标守卫，AI 候选层/斩杀线调用 canCardTarget 时与结算层同口径
registerLegalTargetGuard('target', (state, active, card, index) =>
    !fangzongBlocksTarget(state, active, card, index))

/** 一组目标里第一个被芳踪拦下的原因（结算层硬校验用） */
export function findFangzongBlock(
    state: GameState,
    active: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): string | undefined {
    for (const target of targets) {
        const index = state.generals.indexOf(target)
        if (index < 0) continue
        const reason = fangzongBlocksTarget(state, active, card, index)
        if (reason) return reason
    }
    return undefined
}

/** ③结束阶段：将手牌摸至存活人数 */
export function maybeFangzongEndPhase(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, FANGZONG)) return
    if (!fangzongActive(general, state.turnSerial)) return
    const x = resolveSkillX(state, general, FANGZONG, 'x', state.generals.filter((g) => g.alive).length)
    const need = x - general.hand.length
    if (need <= 0) return
    const drawn = drawForGeneral(state, general, need)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【芳踪】结束阶段将手牌摸至${x}张（摸${drawn.length}张）`)
}

// ── 嬉战 ────────────────────────────────────────────────────

/** 其他角色回合开始时：询问嬉战（每回合每人一次） */
export function maybeXizhanTurnStart(state: GameState, activeIndex: number): void {
    const active = state.generals[activeIndex]
    if (!active?.alive) return
    for (const g of state.generals) {
        if (!g.alive || g === active || !hasSkill(g, XIZHAN)) continue
        if (g.xizhanTurn === state.turnSerial) continue
        g.xizhanTurn = state.turnSerial
        askSkill(state, g, `${XIZHAN}_ask`, '嬉战',
            `【${getGeneralName(active)}】的回合开始：弃置一张牌令本回合「芳踪」失效，或失去1点体力`, {
                options: [
                    { action: 'discard', label: '弃置一张牌，本回合芳踪失效' },
                    { action: 'losehp', label: '失去1点体力' },
                ],
                huaman_xizhan_target: activeIndex,
            })
        return
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${XIZHAN}_ask`, ((state, general, pending, data) => {
    const idx = Number(skillPendingCtx(pending, XIZHAN).huaman_xizhan_target ?? -1)
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const action = String(data.action ?? '')
    const ids = areaCardIds(general)
    if (action === 'discard' && ids.length > 0) {
        askPickCard(state, general, `${XIZHAN}_pick`, '嬉战',
            '弃置一张牌（花色决定后续效果）', {
                count: 1,
                mode: 'discard',
                candidateCardIds: ids,
                extra: { huaman_xizhan_target: idx },
            })
        return
    }
    // 锁定技的强制二选一：没有牌可弃（或未选择弃牌）就按第二项失去体力
    addLog(state, `【${getGeneralName(general)}】【嬉战】失去1点体力`)
    loseHp(state, general, 1)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${XIZHAN}_pick`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, XIZHAN)
    const idx = Number(ctx.huaman_xizhan_target ?? -1)
    const cands = ctx.candidateCardIds ?? []
    const picked = ((data.cardIds as string[] | undefined) ?? []).filter((id) => cands.includes(id))
    const id = picked[0]
    if (!id) return { error: '请选择一张牌' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    const card = discardAreaCardOf(state, general, id)
    if (!card) return
    general.fangzongOffTurn = state.turnSerial
    addLog(state, `【${getGeneralName(general)}】【嬉战】弃置${cardFullName(card)}，本回合「芳踪」失效`)
    if (!target?.alive) return
    switch (card.suit) {
        case CardSuit.SPADE: {
            if (drinkVirtualWine(state, target)) {
                addLog(state, `【${getGeneralName(target)}】因【嬉战】视为使用一张【酒】`)
            } else {
                addLog(state, `【${getGeneralName(target)}】【嬉战】视为使用【酒】失败（本回合已使用过）`)
            }
            break
        }
        case CardSuit.HEART: {
            addLog(state, `【${getGeneralName(general)}】【嬉战】视为使用一张【无中生有】`)
            // 【无中生有】按 trickUserIndex 结算（摸牌给使用者），不需要目标表；
            // 与 skill-asks-branches 里同类虚拟锦囊的惯例保持一致，传空表。
            engineDeps().executeVirtualTrick(state, general, TrickCardName.DRAW_TWO, CardSuit.HEART, 1, [], false)
            break
        }
        case CardSuit.CLUB: {
            addLog(state, `【${getGeneralName(general)}】【嬉战】视为对【${getGeneralName(target)}】使用一张【铁索连环】`)
            engineDeps().executeVirtualTrick(state, general, TrickCardName.IRON_CHAIN, CardSuit.CLUB, 1, [idx], true)
            break
        }
        case CardSuit.DIAMOND: {
            addLog(state, `【${getGeneralName(general)}】【嬉战】视为对【${getGeneralName(target)}】使用一张火【杀】`)
            const res = engineDeps().useVirtualSlash(state, general, idx, {
                nature: 'fire', label: '嬉战', noRange: true, noLimit: true,
            })
            if (res && 'error' in res) addLog(state, `【${getGeneralName(general)}】【嬉战】${res.error}`)
            break
        }
        default:
            break
    }
}) as ResponseHandler)
