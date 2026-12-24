/**
 * 乱斗池：吕岱 / SP公孙瓒 / 诸葛尚。
 *
 * 吕岱（4 体力 · 吴 · 男）
 *   勤国：出牌阶段内①体力值②手牌数③攻击范围④可使用【杀】的次数变化时，可改为另一项并删除之
 *         直至本回合结束，然后原项数值+1；仅存一项时，你减少1点体力上限并重置该技能。
 *   口径：每次只处理一项变化；「原项数值+1」按原项分别落为回复1点体力 / 摸一张牌 /
 *         攻击范围+1 / 本回合【杀】次数+1；剩余项用 `qinguoRemaining` 记录，回合开始重置。
 *         仅剩一项时的触发按「失去体力上限并重置全部四项」处理。
 *
 * SP公孙瓒（4 体力 · 群 · 男）
 *   趫猛：当你使用基本牌/黑色牌/伤害牌后，你可以摸一张牌并明置之，令你下次使用牌须满足剩余项，
 *         无剩余项则将一项改为“明置牌”。
 *   口径：三项 = 基本牌 / 黑色牌 / 伤害牌；使用牌后移除本次已满足的剩余项，无剩余项时置为
 *         “明置牌”（下次使用牌须为已明置的牌）。合法性门禁在 `qiaomeng-predicates.ts`。
 *
 * 诸葛尚（3 体力 · 蜀 · 男）
 *   驰阵：可以将三张牌或最后一张手牌当作无次数限制的【杀】或【决斗】使用，然后选择：
 *         1.下次仅能以另一种方式转化；2.下次仅能转化为另一种牌名。背水：此牌伤害+1。
 *   死地：进入濒死状态时，可将手牌摸至体力上限并横置两名角色，若其中包含你，你回复1点体力。
 *   捐生：限定技，出牌阶段，若你没有手牌，可对自己造成1点火焰伤害，然后获得所有本回合进入弃牌堆的牌。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, GameState, GeneralInstance, ResponseType,
    TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getAttackRange, isSlashLikeCard } from '../game-state'
import { cardFullName, isBlackCard } from '../card-utils'
import { getGeneralName } from '../generals'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { chainGeneral, dealDamage, drawForGeneral, removeCardFromHandOrEquip } from './damage'
import { clearCentralMark, hasSkill, indexOfGeneral, recoverHp, slashQuota, virtualCardRegistry } from './base'
import { registerGeneralTriggerHook } from './general-trigger-hooks'
import { registerCardUsedHook } from './card-used-hooks'
import { registerDamagePreHook, type DamagePreCtx } from './damage-pre-hooks'
import { registerDyingEntryHook } from './dying-hooks'
import { cardsDiscardedThisTurn } from './generals-shared'
import { pendingCtx } from '../pending-context'

export interface LvdaiZhugeshanSkillDeps {
    dispatchCardUse: typeof import('./card-play').dispatchCardUse
    useVirtualSlash: typeof import('./card-play-tail').useVirtualSlash
    useVirtualDuel: typeof import('./respond-tail').useVirtualDuel
    handleTrickCard: typeof import('./card-play-tricks').handleTrickCard
}

let deps: LvdaiZhugeshanSkillDeps

export function initLvdaiZhugeshanSkills(d: LvdaiZhugeshanSkillDeps): void {
    deps = d
}

// ═════════════════════════════════════════════════════════════
// 吕岱 · 勤国
// ═════════════════════════════════════════════════════════════

const QINGUO = 'lvdai_qinguo'
const ASK_QINGUO = 'lvdai_qinguo_choose'

type QinguoItem = 'hp' | 'hand' | 'range' | 'quota'
const QINGUO_ALL: QinguoItem[] = ['hp', 'hand', 'range', 'quota']
const QINGUO_LABEL: Record<QinguoItem, string> = {
    hp: '体力值', hand: '手牌数', range: '攻击范围', quota: '可使用【杀】的次数',
}

function qinguoRangeOf(state: GameState, general: GeneralInstance): number {
    let best = 1
    for (const other of state.generals) {
        if (!other.alive || other === general) continue
        best = Math.max(best, getAttackRange(general, other, state.generals).range)
    }
    return best
}

function qinguoQuotaOf(state: GameState, general: GeneralInstance): number {
    return Math.max(0, slashQuota(state, general) - (state.attackUsedThisTurn ?? 0))
}

function qinguoSnap(state: GameState, general: GeneralInstance): void {
    general.qinguoSnapHp = general.hp
    general.qinguoSnapHand = general.hand.length
    general.qinguoSnapRange = qinguoRangeOf(state, general)
    general.qinguoSnapQuota = qinguoQuotaOf(state, general)
}

function qinguoApplyOriginal(state: GameState, general: GeneralInstance, item: QinguoItem): void {
    if (item === 'hp') {
        if (general.hp < general.maxHp) recoverHp(state, general, 1)
        general.hp += 0
    } else if (item === 'hand') {
        const drawn = drawForGeneral(state, general, 1)
        general.hand.push(...drawn)
    } else if (item === 'range') {
        general.qinguoRangeBonus = (general.qinguoRangeBonus ?? 0) + 1
    } else {
        general.slashLimitDelta = (general.slashLimitDelta ?? 0) + 1
    }
    addLog(state, `【${getGeneralName(general)}】【勤国】原项【${QINGUO_LABEL[item]}】数值+1`)
}

export function resolveLvdaiQinguo(state: GameState, general: GeneralInstance, changed: QinguoItem, chosen: QinguoItem | null): void {
    if (!general.alive || !hasSkill(general, QINGUO)) return
    const remaining = (general.qinguoRemaining ?? [...QINGUO_ALL]) as QinguoItem[]
    if (chosen && remaining.includes(chosen) && chosen !== changed) {
        general.qinguoRemaining = remaining.filter(x => x !== chosen)
        addLog(state, `【${getGeneralName(general)}】【勤国】将【${QINGUO_LABEL[changed]}】变化改为【${QINGUO_LABEL[chosen]}】并删除该项直至回合结束`)
        qinguoApplyOriginal(state, general, changed)
    }
    qinguoSnap(state, general)
}

/** 每步结算后检查：出牌阶段内四项之一变化时询问是否发动【勤国】 */
export function maybeLvdaiQinguo(state: GameState): void {
    for (const general of state.generals) {
        if (!general.alive || !hasSkill(general, QINGUO)) continue
        const active = state.turnPhase === TurnPhase.ACTION && state.activeGeneralIndex === indexOfGeneral(state, general)
        if (general.qinguoTurn !== state.turnSerial) {
            general.qinguoTurn = state.turnSerial
            general.qinguoRemaining = undefined
            general.qinguoRangeBonus = 0
            if (active) {
                qinguoSnap(state, general)
                continue
            }
        }
        if (!active) continue
        if (general.qinguoSnapHp === undefined) {
            qinguoSnap(state, general)
            continue
        }
        // 有未回答的询问时不重复发问
        if (state.pendingResponseQueue.some(p => p.context?.skillId === ASK_QINGUO)) continue
        const cur = {
            hp: general.hp,
            hand: general.hand.length,
            range: qinguoRangeOf(state, general),
            quota: qinguoQuotaOf(state, general),
        }
        const snap = {
            hp: general.qinguoSnapHp,
            hand: general.qinguoSnapHand ?? cur.hand,
            range: general.qinguoSnapRange ?? cur.range,
            quota: general.qinguoSnapQuota ?? cur.quota,
        }
        const changed = (QINGUO_ALL as QinguoItem[]).filter(k => cur[k] !== snap[k])
        if (changed.length === 0) continue
        const remaining = (general.qinguoRemaining ?? [...QINGUO_ALL]) as QinguoItem[]
        if (remaining.length <= 1) {
            general.maxHp = Math.max(0, general.maxHp - 1)
            general.qinguoRemaining = undefined
            addLog(state, `【${getGeneralName(general)}】【勤国】仅存一项，减少1点体力上限并重置该技能`)
            qinguoSnap(state, general)
            continue
        }
        const primary = changed[0]
        const options: { action: string; label: string }[] = remaining.filter(k => k !== primary).map(k => ({
            action: `item_${k}`,
            label: `改为【${QINGUO_LABEL[k]}】并删除`,
        }))
        if (options.length === 0) continue
        options.push({ action: 'decline', label: '不发动' })
        // 先记录快照，避免未回答前重复触发
        qinguoSnap(state, general)
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: ASK_QINGUO,
                skillName: '勤国',
                description: `【${QINGUO_LABEL[primary]}】发生变化：可改为另一项并删除之直至本回合结束，然后原项数值+1`,
                options,
                lvdai_qinguo_changed: primary,
            },
        })
        addLog(state, `【${getGeneralName(general)}】【勤国】可发动（${QINGUO_LABEL[primary]}变化）`)
        break
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_QINGUO, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const changed = String(ctx.lvdai_qinguo_changed ?? '') as QinguoItem
    const action = String(data.action ?? '')
    if (!action.startsWith('item_')) {
        qinguoSnap(state, general)
        return
    }
    const chosen = action.slice(5) as QinguoItem
    resolveLvdaiQinguo(state, general, changed, chosen)
}) as ResponseHandler)

registerGeneralTriggerHook(maybeLvdaiQinguo)

// ═════════════════════════════════════════════════════════════
// SP公孙瓒 · 趫猛
// ═════════════════════════════════════════════════════════════

const QIAOMENG = 'gongsunzan_sp_qiaomeng'
const ASK_QIAOMENG = 'gongsunzan_sp_qiaomeng_confirm'

const DAMAGE_TRICK_NAMES = ['duel', 'barbarians', 'arrows', 'fire_attack']

function isDamageCardForQiaomeng(card: Card): boolean {
    if (isSlashLikeCard(card)) return true
    if (card.category === CardCategory.TRICK && DAMAGE_TRICK_NAMES.includes(String(card.name))) return true
    return false
}

/** 趫猛的一项：基本牌 / 黑色牌 / 伤害牌 是否被这张牌满足 */
export function qiaomengSatisfies(item: string, card: Card): boolean {
    if (item === 'basic') return card.category === CardCategory.BASIC
    if (item === 'black') return isBlackCard(card)
    if (item === 'damage') return isDamageCardForQiaomeng(card)
    if (item === 'revealed') {
        // 明置牌：由调用方按 qiaomengRevealedIds 另行判断，这里无法拿到武将
        return false
    }
    return false
}

/** 趫猛：使用 card 后剩余项如何变化（纯函数，供检查与结算共用） */
export function advanceQiaomengRemaining(card: Card, remaining: string[]): string[] {
    const left = remaining.filter(item => !qiaomengSatisfies(item, card))
    if (left.length === 0) return ['revealed']
    return left
}

registerCardUsedHook((state, user, card) => {
    if (!user.alive || !hasSkill(user, QIAOMENG)) return
    if (!qiaomengSatisfies('basic', card) && !qiaomengSatisfies('black', card) && !qiaomengSatisfies('damage', card)) return
    // 被动触发，只询问一次；避免同一张牌在连锁结算里重复压入
    if (state.pendingResponseQueue.some(p => {
        const c = pendingCtx(p)
        return c.skillId === ASK_QIAOMENG && c.gongsunzan_sp_qiaomeng_cardId === card.id
    })) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, user),
        context: {
            skillId: ASK_QIAOMENG,
            skillName: '趫猛',
            description: '你可以摸一张牌并明置之，令你下次使用牌须满足剩余项',
            options: [
                { action: 'confirm', label: '摸一张牌并明置' },
                { action: 'decline', label: '不发动' },
            ],
            gongsunzan_sp_qiaomeng_cardId: card.id,
            gongsunzan_sp_qiaomeng_ownerIndex: indexOfGeneral(state, user),
        },
    })
    addLog(state, `【${getGeneralName(user)}】可发动【趫猛】`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_QIAOMENG, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const ownerIdx = typeof ctx.gongsunzan_sp_qiaomeng_ownerIndex === 'number' ? ctx.gongsunzan_sp_qiaomeng_ownerIndex : indexOfGeneral(state, general)
    const owner = state.generals[ownerIdx]
    if (!owner?.alive || !hasSkill(owner, QIAOMENG)) return
    if (String(data.action ?? '') !== 'confirm') return
    const usedCard = virtualCardRegistry.get(String(ctx.gongsunzan_sp_qiaomeng_cardId ?? ''))
        ?? state.discard.find(c => c.id === String(ctx.gongsunzan_sp_qiaomeng_cardId ?? ''))
    if (owner.qiaomengTurn !== state.turnSerial) {
        owner.qiaomengTurn = state.turnSerial
        owner.qiaomengRemaining = undefined
        owner.qiaomengRevealedIds = []
    }
    const drawn = drawForGeneral(state, owner, 1)
    owner.hand.push(...drawn)
    const revealed = drawn[0]
    if (revealed) {
        owner.qiaomengRevealedIds = [...(owner.qiaomengRevealedIds ?? []), revealed.id]
    }
    const base = owner.qiaomengRemaining ?? ['basic', 'black', 'damage']
    owner.qiaomengRemaining = usedCard ? advanceQiaomengRemaining(usedCard, base) : base
    addLog(state, `【${getGeneralName(owner)}】【趫猛】摸一张牌并明置${revealed ? cardFullName(revealed) : '一张牌'}；下次使用牌须满足剩余项`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 诸葛尚 · 驰阵 / 死地 / 捐生
// ═════════════════════════════════════════════════════════════

const CHIZHEN = 'zhugeshan_chizhen'
const ASK_CHIZHEN_FOLLOW = 'zhugeshan_chizhen_follow'
const SIDI = 'zhugeshan_sidi'
const JUNSHENG = 'zhugeshan_junsheng'

export type ChizhenMode = 'three' | 'last'
export type ChizhenAs = 'slash' | 'duel'

/** 驰阵：下一次转化是否被上次选择限制（纯函数，供检查） */
export function chizhenAllows(general: GeneralInstance, mode: ChizhenMode, asName: ChizhenAs): boolean {
    if (general.chizhenForbidMode && general.chizhenForbidMode === mode) return false
    if (general.chizhenForbidName && general.chizhenForbidName === asName) return false
    return true
}

const runChizhen: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, CHIZHEN)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '【驰阵】只能在你的出牌阶段发动' }
    }
    const ids = [...new Set((data.cardIds ?? []).filter((id): id is string => typeof id === 'string'))]
    if (ids.length === 0) return { error: '【驰阵】：请选择三张牌或最后一张手牌' }
    const mode: ChizhenMode = ids.length === 1 && general.hand.length === 1 ? 'last' : 'three'
    if (mode === 'three' && ids.length !== 3) return { error: '【驰阵】：选择三张牌或最后一张手牌' }
    if (mode === 'last' && ids.length !== 1) return { error: '【驰阵】：选择三张牌或最后一张手牌' }
    const extra = (data.extra ?? {}) as Record<string, unknown>
    const asName: ChizhenAs = extra.chizhenAs === 'duel' ? 'duel' : 'slash'
    const beishui = extra.beishui === true
    if (!chizhenAllows(general, mode, asName)) {
        return { error: '【驰阵】：下次仅能以另一种方式转化或转化为另一种牌名' }
    }
    if (asName === 'slash' && !beishui && (state.attackUsedThisTurn ?? 0) >= slashQuota(state, general) && false) {
        return { error: '【驰阵】：次数不足' }
    }
    const targetIdx = (data.targetIndices ?? [])[0]
    const target = targetIdx !== undefined
        ? state.generals[targetIdx]
        : state.generals.find(g => g.alive && g !== general)
    if (!target?.alive || target === general) return { error: '【驰阵】：目标无效' }
    // 支付：三张牌或最后一张手牌
    const paid: Card[] = []
    for (const id of ids) {
        const removed = removeCardFromHandOrEquip(state, general, id)
        if ('error' in removed) {
            for (const c of paid) {
                const at = state.discard.findIndex(d => d.id === c.id)
                if (at >= 0) state.discard.splice(at, 1)
                general.hand.push(c)
            }
            return { error: `【驰阵】：${removed.error}` }
        }
        paid.push(removed)
    }
    const idx = indexOfGeneral(state, general)
    addLog(state, `【${getGeneralName(general)}】【驰阵】将${paid.map(c => cardFullName(c)).join('、')}当【${asName === 'slash' ? '杀' : '决斗'}】使用${beishui ? '（背水）' : ''}`)
    let outcome: { error: string } | void
    if (asName === 'slash') {
        outcome = deps.useVirtualSlash(state, general, indexOfGeneral(state, target), {
            noRange: true,
            noLimit: true,
            label: '驰阵',
            onCreated: (vc) => {
                ;(vc as unknown as Record<string, unknown>).chizhenOwnerIndex = idx
                if (beishui) (vc as unknown as Record<string, unknown>).chizhenBeishui = true
            },
        })
    } else {
        const vc: Card = {
            id: `zhugeshan_chizhen_${state.turnSerial ?? 0}_${state.log.length}_${idx}`,
            suit: CardSuit.NONE,
            value: 1,
            category: CardCategory.TRICK,
            name: TrickCardName.DUEL,
            trickType: TrickType.INSTANT,
            virtual: true,
        }
        virtualCardRegistry.set(vc.id, vc)
        if (beishui) {
            ;(vc as unknown as Record<string, unknown>).chizhenBeishui = true
            ;(vc as unknown as Record<string, unknown>).zhuifengDuelCardId = vc.id
            ;(vc as unknown as Record<string, unknown>).zhugeshanChizhenDuelId = vc.id
        }
        outcome = deps.handleTrickCard(state, general, vc, -1, [target])
    }
    if (outcome && 'error' in outcome) {
        for (const c of paid) {
            const at = state.discard.findIndex(d => d.id === c.id)
            if (at >= 0) state.discard.splice(at, 1)
            clearCentralMark(c)
            general.hand.push(c)
        }
        return outcome
    }
    // 消耗上次约束，并询问本轮的后续限制
    general.chizhenForbidMode = undefined
    general.chizhenForbidName = undefined
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: idx,
        context: {
            skillId: ASK_CHIZHEN_FOLLOW,
            skillName: '驰阵',
            description: '选择一项：下次仅能以另一种方式转化 / 下次仅能转化为另一种牌名',
            options: [
                { action: 'mode', label: `下次仅能以${mode === 'last' ? '三张牌' : '最后一张手牌'}转化` },
                { action: 'name', label: `下次仅能转化为${asName === 'slash' ? '【决斗】' : '【杀】'}` },
            ],
            zhugeshan_chizhen_usedMode: mode,
            zhugeshan_chizhen_usedName: asName,
            zhugeshan_chizhen_ownerIndex: idx,
        },
    })
    return
}
registerSkillHandler(CHIZHEN, runChizhen)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_CHIZHEN_FOLLOW, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const ownerIdx = typeof ctx.zhugeshan_chizhen_ownerIndex === 'number' ? ctx.zhugeshan_chizhen_ownerIndex : indexOfGeneral(state, general)
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    if (String(data.action ?? '') === 'mode') owner.chizhenForbidMode = String(ctx.zhugeshan_chizhen_usedMode ?? '')
    else owner.chizhenForbidName = String(ctx.zhugeshan_chizhen_usedName ?? '')
}) as ResponseHandler)

// 驰阵背水：此牌伤害 +1（虚拟牌带 chizhenBeishui 标记）
registerDamagePreHook('yihe', 20, (ctx: DamagePreCtx) => {
    if (ctx.amount.value <= 0) return false
    if (ctx.staticDone.has('chizhen')) return false
    const id = ctx.damageCardId
    if (!id) return false
    const vc = virtualCardRegistry.get(id) as (Card & { chizhenBeishui?: boolean }) | undefined
    if (!vc?.chizhenBeishui) return false
    ctx.staticDone.add('chizhen')
    ctx.amount.value += 1
    addLog(ctx.state, `【${getGeneralName(ctx.attacker ?? ctx.target)}】【驰阵】背水：此牌伤害+1`)
    return false
})

// 死地：进入濒死状态时摸至体力上限、横置两名角色，若包含自己则回复1点体力
registerDyingEntryHook(26, ({ state, dying, drawForGeneral }) => {
    if (!dying.alive || !hasSkill(dying, SIDI)) return false
    if (dying.dyingSidiUsedTurn !== undefined && dying.dyingSidiUsedTurn === state.turnSerial) return false
    dying.dyingSidiUsedTurn = state.turnSerial
    const need = Math.max(0, dying.maxHp - dying.hand.length)
    if (need > 0) {
        const drawn = drawForGeneral(state, dying, need)
        dying.hand.push(...drawn)
    }
    const targets: GeneralInstance[] = [dying]
    const other = state.generals.find(g => g.alive && g !== dying)
    if (other) targets.push(other)
    for (const t of targets) {
        if (!t.chained) chainGeneral(state, t, '死地')
    }
    addLog(state, `【${getGeneralName(dying)}】【死地】将手牌摸至体力上限并横置${targets.map(t => `【${getGeneralName(t)}】`).join('、')}`)
    if (targets.includes(dying)) recoverHp(state, dying, 1)
    return dying.hp > 0
})

// 捐生：限定技，出牌阶段且没有手牌时可以发动
export function resolveZhugeshanJunsheng(state: GameState, general: GeneralInstance): { error: string } | void {
    if (!hasSkill(general, JUNSHENG)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '【捐生】只能在你的出牌阶段发动' }
    }
    if (general.usedLimitedSkills.includes(JUNSHENG)) return { error: '【捐生】已发动过' }
    if (general.hand.length > 0) return { error: '【捐生】：你没有手牌' }
    general.usedLimitedSkills.push(JUNSHENG)
    dealDamage(state, general, general, 1, undefined, { nature: 'fire' } as never)
    const gained = cardsDiscardedThisTurn(state)
    if (gained.length > 0) {
        for (const c of gained) {
            const at = state.discard.findIndex(d => d.id === c.id)
            if (at >= 0) state.discard.splice(at, 1)
            clearCentralMark(c)
            general.hand.push(c)
        }
    }
    addLog(state, `【${getGeneralName(general)}】【捐生】对自己造成1点火焰伤害，获得本回合进入弃牌堆的${gained.length}张牌`)
}

registerSkillHandler(JUNSHENG, ((state, general) => resolveZhugeshanJunsheng(state, general)) as SkillHandler)

// 供检查与调试使用
export { qinguoRangeOf, qinguoQuotaOf }