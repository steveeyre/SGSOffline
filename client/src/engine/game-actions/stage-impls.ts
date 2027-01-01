/**
 * 响应链各阶段「由 index 注入」的实现：修备、平鉴、旋丘、摄伏、灵枢、东虚、佐军。
 *
 * 这些函数被 `dodge-response` / `auto-execute` / `card-use` / `pindian` 的 Deps 对象注入使用，
 * 原来写在 `index.ts`，导致那些 `init*` 装配也只能留在 index。搬出来后 index 只负责把本模块的函数塞进 Deps。
 *
 * 依据：闭包探针显示这 14 个符号只依赖 import 与彼此（`zuojunUseNextStep` 引 4 个佐军函数，`applyXiubeiGain` 引 `isRedCardSuit`）。
 * 见 docs/archive/log/2026-12-09-index-wiring.md §16。
 */
import { cardFullName } from '../card-utils'
import { addLog } from '../game-state'
import { getGeneralName, getSkillDefById } from '../generals'
import { PendingContext, pendingCtx } from '../pending-context'
import { anranCardBlocked, gezhiBlocksCategory, hasSkill, indexOfGeneral, kingdomOf } from './base'
import { dispatchCardUse, handleTrickCard } from './card-play'
import { removeCardFromHandOrEquip } from './damage'
import { shefuNegateOnUse } from './shefu'
import { applyDongxuForm, lingshuNoDamageThisTurn } from './skill-asks'
import { BasicCardName, IntentRespond, IntentUseCard, Card, CardCategory, CardSuit, GameState, GeneralInstance, ResponseType, TrickCardName, TrickType } from 'sgsoffline-shared'

/** 评荐：时机结束时失去刚获得的技能（timing 传 undefined 则无条件移除） */
export function expirePingjian(
    state: GameState,
    owner: GeneralInstance,
    timing?: 'action' | 'end' | 'damage',
): void {
    const granted = owner.pingjianGranted
    if (!granted) return
    if (timing && owner.xushao_pingjian_timing !== timing) return
    owner.acquiredSkills = (owner.acquiredSkills ?? []).filter(id => id !== granted)
    owner.pingjianGranted = undefined
    owner.xushao_pingjian_timing = undefined
    owner.pingjianTurn = undefined
    addLog(state, `【${getGeneralName(owner)}】【评荐】时机结束，失去技能【${getSkillDefById(granted)?.name ?? granted}】`)
}

/** 求援的额外目标：在首目标结算完成后单独结算一次 */
export function resumeXuanqiuExtra(state: GameState, ctx: PendingContext): void {
    const caster = state.generals[(ctx.fuhuanghou_xuanqiu_casterIndex as number)]
    const target = state.generals[(ctx.fuhuanghou_xuanqiu_extraTarget as number)]
    if (!caster?.alive || !target?.alive) return
    const card = state.discard.find(c => c.id === ctx.fuhuanghou_xuanqiu_cardId)
        ?? caster.hand.find(c => c.id === ctx.fuhuanghou_xuanqiu_cardId)
    if (!card) return
    const outcome = handleTrickCard(state, caster, card, -1, [target], {
        __sheyanResume: true,
        __sheyanSecond: true,
        __sheyanAdded: true,
    })
    if (outcome && 'error' in outcome) addLog(state, `【求援】${outcome.error}`)
}

/** 设伏②：其他角色于你的回合外使用牌时，可令此牌无效（两版共用，差异见 shefu.ts） */
export function shefuNegateApplies(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    useData: IntentUseCard,
): boolean {
    return shefuNegateOnUse(state, user, card, useData)
}

/** 出牌阶段结束时的询问结算完毕：继续进入弃牌阶段（屯储等技能用） */
export function dropSlashDodgePrompts(state: GameState, cardId: string, targetIdx: number): boolean {
    const before = state.pendingResponseQueue.length
    state.pendingResponseQueue = state.pendingResponseQueue.filter(p => !(
        p.type === ResponseType.DODGE && p.targetGeneralIndex === targetIdx
        && pendingCtx(p).attackCard?.id === cardId))
    return state.pendingResponseQueue.length !== before
}

export function isRedCardSuit(card: Card): boolean {
    return card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
}

/** 修备：拼点没赢时从牌堆获得同色基本牌与装备牌各一张 */
export function applyXiubeiGain(state: GameState, owner: GeneralInstance, ownCard: Card | undefined): void {
    if (!owner.alive || !ownCard || !hasSkill(owner, 'lukang_zu_xiubei')) return
    const red = isRedCardSuit(ownCard)
    const basic = state.deck.find(c => c.category === CardCategory.BASIC && isRedCardSuit(c) === red)
    const equip = state.deck.find(c => c.category === CardCategory.EQUIPMENT && isRedCardSuit(c) === red)
    if (basic) {
        state.deck.splice(state.deck.indexOf(basic), 1)
        owner.hand.push(basic)
    }
    if (equip) {
        state.deck.splice(state.deck.indexOf(equip), 1)
        owner.hand.push(equip)
    }
    if (basic || equip) {
        addLog(state, `【${getGeneralName(owner)}】【修备】没赢，获得${[basic, equip].filter(Boolean).map(c => cardFullName(c!)).join('、')}`)
    }
}

export function zuojunUseNextStep(state: GameState, general: GeneralInstance, ctx: PendingContext): void {
    const ids = (ctx.jushou_mou_zuojun_useIds as string[] | undefined) ?? []
    const nextId = ids.find(id => general.hand.some(c => c.id === id))
    if (nextId === undefined) {
        scheduleZuojunCleanup(state, general, ids)
        return
    }
    const card = general.hand.find(c => c.id === nextId)!
    zuojunTryUse(state, general, card)
    const rest = ids.filter(id => id !== nextId)
    if (rest.length === 0) {
        scheduleZuojunCleanup(state, general, rest)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            autoExecute: true, skillId: 'jushou_mou_zuojun_use_next',
            skillName: '佐军', description: '继续使用此次摸到的牌',
            jushou_mou_zuojun_useIds: rest,
        },
    })
}

export function scheduleZuojunCleanup(state: GameState, general: GeneralInstance, ids: string[]): void {
    if (ids.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            autoExecute: true, skillId: 'jushou_mou_zuojun_cleanup',
            skillName: '佐军', description: '弃置未使用的牌',
            jushou_mou_zuojun_useIds: ids,
        },
    })
}

export function zuojunCleanupUse(state: GameState, general: GeneralInstance, ctx: PendingContext): void {
    const ids = (ctx.jushou_mou_zuojun_useIds as string[] | undefined) ?? []
    const dropped: Card[] = []
    for (const id of ids) {
        const removed = removeCardFromHandOrEquip(state, general, id)
        if (!('error' in removed)) dropped.push(removed)
    }
    if (dropped.length > 0) {
        addLog(state, `【${getGeneralName(general)}】【佐军】弃置未使用的${dropped.map(c => cardFullName(c)).join('、')}`)
    }
}

/** 佐军自动用牌：尽量选择合理目标；无法使用时留给收尾弃置 */
export function zuojunTryUse(state: GameState, general: GeneralInstance, card: Card): boolean {
    const cardIdx = general.hand.findIndex(c => c.id === card.id)
    if (cardIdx < 0) return false
    const targets = zuojunTargetsFor(state, general, card)
    if (!targets) return false
    const deltaBefore = general.slashLimitDelta ?? 0
    general.slashLimitDelta = deltaBefore + 1
    const result = dispatchCardUse(state, general, card, cardIdx, targets)
    general.slashLimitDelta = deltaBefore
    return !(result && 'error' in result)
}

export function zuojunPickEnemy(state: GameState, owner: GeneralInstance): GeneralInstance | undefined {
    const others = state.generals.filter(g => g.alive && g !== owner)
    const enemies = others.filter(g => kingdomOf(g) !== kingdomOf(owner))
    const pool = enemies.length > 0 ? enemies : others
    return [...pool].sort((a, b) => a.hp - b.hp)[0]
}

export function zuojunTargetsFor(
    state: GameState,
    owner: GeneralInstance,
    card: Card,
): GeneralInstance[] | null {
    if (card.category === CardCategory.EQUIPMENT) return []
    if (card.category === CardCategory.BASIC) {
        if (card.name === BasicCardName.PEACH) return owner.hp < owner.maxHp ? [owner] : null
        if (card.name === BasicCardName.WINE) return [owner]
        if (card.name === BasicCardName.DODGE) return null
        const target = zuojunPickEnemy(state, owner)
        return target ? [target] : null
    }
    if (card.trickType === TrickType.DELAYED) {
        if (card.name === TrickCardName.LIGHTNING) return [owner]
        const target = zuojunPickEnemy(state, owner)
        return target ? [target] : null
    }
    if (card.name === TrickCardName.NEGATE) return null
    if (card.name === TrickCardName.DRAW_TWO) return [owner]
    if (card.name === TrickCardName.PEACH_GARDEN || card.name === TrickCardName.HARVEST
        || card.name === TrickCardName.BARBARIANS || card.name === TrickCardName.ARROWS) {
        return []
    }
    if (card.name === TrickCardName.BORROW_SWORD) return null
    const target = zuojunPickEnemy(state, owner)
    return target ? [target] : null
}

/**
 * 领戍①：响应时把一张非基本手牌当所需基本牌打出（由 dodge-response / duel-response 调用）。
 *
 * 这里自行完成「弃置原牌 + 弃牌堆」，不往手牌里塞虚拟牌，也不改写调用方的 data：
 * MCTS 推演会用同一个 payload 在克隆局面上反复回放，一旦 data.cardId 被改成
 * 只存在于某一局面里的虚拟 id，下一轮回放就会以「手牌中没有此牌」被拒。
 */
export function applyLingshuResponse(
    state: GameState,
    general: GeneralInstance,
    data: IntentRespond,
    need: BasicCardName,
): { error: string } | void {
    if (!hasSkill(general, 'chunyuqiong_mou_lingshu')) return { error: '你没有此技能' }
    if (!lingshuNoDamageThisTurn(general)) return { error: '你本回合已造成或受到过伤害' }
    if (need !== BasicCardName.DODGE && need !== BasicCardName.ATTACK) {
        return { error: '【领戍】只能当作【闪】或【杀】打出' }
    }
    const id = (data.cardId ?? (data.cardIds ?? [])[0]) as string | undefined
    if (!id) return { error: '请选择一张非基本手牌' }
    const card = general.hand.find(c => c.id === id)
    if (!card) return { error: '只能使用手牌' }
    if (anranCardBlocked(state, card)) return { error: '【岸然】：这张牌本回合不能使用' }
    // 领戍把非基本手牌当基本牌使用/打出，按使用后的基本牌类别校验革制封牌
    if (gezhiBlocksCategory(state, general, CardCategory.BASIC)) return { error: '【革制】：本回合只能使用指定类别的牌' }
    if (card.category === CardCategory.BASIC) return { error: '须选择非基本牌' }
    const removed = removeCardFromHandOrEquip(state, general, id)
    if ('error' in removed) return removed
    addLog(state, `【${getGeneralName(general)}】【领戍】将${cardFullName(card)}当【${
        need === BasicCardName.DODGE ? '闪' : '杀'}】打出`)
}

/** 出闪窗口的【动虚】：执行形态效果后视为使用【闪】 */
export function applyDongxuDodge(
    state: GameState,
    general: GeneralInstance,
    data: IntentRespond,
): { error: string } | void {
    if (!hasSkill(general, 'chentai_zu_dongxu')) return { error: '你没有此技能' }
    return applyDongxuForm(state, general, data.cardId, data.targetIndex)
}
