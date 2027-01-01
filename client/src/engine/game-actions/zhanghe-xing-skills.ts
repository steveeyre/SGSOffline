import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能实现：
 * 星张郃 / 星张辽 / 张星彩，以及 SP马超、王平、蒯良蒯越、许靖的改写。
 *
 * 与 huanjie / liujinliupei / caoying 同构：主动技走技能注册表，触发型技能由
 * index.ts / damage.ts / turn-* 调用本文件导出的 maybe* / trigger* 函数。
 */
import {
    Card, CardCategory, GameState, GeneralInstance, ResponseType, TrickCardName,
} from 'sgsoffline-shared'
import { addLog, isSlashLikeCard } from '../game-state'
import { cardFullName, isSlashCard } from '../card-utils'
import { getGeneralName } from '../generals'
import { randomInt } from '../rng'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { pendingCtx } from '../pending-context'
import {
    applyFieldMove, currentPhaseKey, detachCardFromHandOrEquip, equipCardsOf, findCardInHandOrEquip,
    fieldMoveLegal, hasCardInArea, hasCardInHandOrEquip, hasSkill, indexOfGeneral, qiangwuFreeOfLimit,
} from './base'
import { kongchengBlocksTarget } from '../target-predicates'
import { askSkill, dealDamage, drawForGeneral, loseHp } from './damage'
import { gainCardByIdFrom } from './card-play'
import { askPickCard } from './skill-primitives'

export interface ZhangheXingSkillDeps {
    useVirtualSlash: (...args: any[]) => any
    /** 走真实用牌路径使用一张手牌（博名：恰好令 X 名角色摸牌后） */
    useHandCard: (state: GameState, general: GeneralInstance, cardId: string) => any
}

let deps: ZhangheXingSkillDeps

export function initZhangheXingSkills(d: ZhangheXingSkillDeps): void {
    deps = d
}

const draw = (state: GameState, general: GeneralInstance, n: number): Card[] => {
    const drawn = drawForGeneral(state, general, n)
    general.hand.push(...drawn)
    return drawn
}

const otherAlive = (state: GameState, self: GeneralInstance): GeneralInstance[] =>
    state.generals.filter(g => g.alive && g !== self)

const DAMAGE_TRICKS: ReadonlySet<string> = new Set([
    TrickCardName.DUEL, TrickCardName.BARBARIANS, TrickCardName.ARROWS, TrickCardName.FIRE_ATTACK,
])

const isDamageCard = (card: Card): boolean =>
    (card.category === CardCategory.BASIC && isSlashLikeCard(card))
    || (card.category === CardCategory.TRICK && DAMAGE_TRICKS.has(String(card.name)))

// ─────────────────────────────────────────────────────────────
// 星张郃 · 知略
// ─────────────────────────────────────────────────────────────

/** 知略：一个阶段内第二次发动后，手牌上限+1并失去1点体力 */
function noteZhilueActivation(state: GameState, general: GeneralInstance): void {
    general.zhilueCount = (general.zhilueCount ?? 0) + 1
    if (general.zhilueCount !== 2) return
    general.handLimitDelta = (general.handLimitDelta ?? 0) + 1
    addLog(state, `【${getGeneralName(general)}】【知略】本阶段第二次发动，手牌上限+1`)
    loseHp(state, general, 1)
}

/** 知略（星张郃）：移动场上一张牌 / 摸一张并视为使用普通【杀】 */
const runZhilue: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'zhanghe_xing_zhilue')) return { error: '你没有此技能' }
    const key = currentPhaseKey(state)
    if (general.zhiluePhaseKey !== key) {
        general.zhiluePhaseKey = key
        general.zhilueUsed = []
        general.zhilueCount = 0
    }
    const mode = String(data.extra?.mode ?? (data as { action?: string }).action ?? '')
    if (mode !== 'move' && mode !== 'slash') {
        // 玩家点技能按钮时不会自带 mode：先问「选哪一项」，选完由下面的响应回派进来。
        // 原来这里直接 `return { error: '请选择一项' }`，询问条上就只剩一句挂空的提示、没有选项可点。
        const used = general.zhilueUsed ?? []
        const options = [
            ...(used.includes('move') ? [] : [{ action: 'move', label: '移动场上的一张牌' }]),
            ...(used.includes('slash') ? [] : [{ action: 'slash', label: '摸一张牌，视为使用普通【杀】' }]),
        ]
        if (options.length === 0) return { error: '本阶段已发动过两项' }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'zhanghe_xing_zhilue',
                skillName: '知略',
                description: '请选择一项',
                options,
            },
        })
        return
    }
    if ((general.zhilueUsed ?? []).includes(mode)) return { error: '本阶段已发动过该项' }
    if (mode === 'slash') {
        general.zhilueUsed = [...(general.zhilueUsed ?? []), mode]
        const drawn = draw(state, general, 1)
        addLog(state, `【${getGeneralName(general)}】【知略】摸${drawn.length}张牌，视为使用一张普通【杀】`)
        noteZhilueActivation(state, general)
        const cands = otherAlive(state, general)
            .filter(g => !(kongchengBlocksTarget(g)))
            .map(g => indexOfGeneral(state, g))
        if (cands.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'zhanghe_xing_zhilue_target',
                skillName: '知略',
                description: '视为使用一张普通【杀】，选择目标',
                candidateIndices: cands,
                zhanghe_xing_zhilue_slash: true,
            },
        })
        return
    }
    const owners: Record<string, number> = {}
    state.generals.forEach((g, i) => {
        if (!g.alive) return
        for (const card of [...equipCardsOf(g), ...g.judgeZone]) owners[card.id] = i
    })
    const ids = Object.keys(owners)
    if (ids.length === 0) return { error: '场上没有可移动的牌' }
    general.zhilueUsed = [...(general.zhilueUsed ?? []), mode]
    noteZhilueActivation(state, general)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'zhanghe_xing_zhilue_pick',
            skillName: '知略',
            description: '选择场上要移动的一张牌',
            count: 1,
            candidateCardIds: ids,
            zhanghe_xing_zhilue_cardOwners: owners,
        },
    })
}
registerSkillHandler('zhanghe_xing_zhilue', runZhilue)

/** 知略·选一项：把玩家选中的 mode 回派给技能的同一个 handler */
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhanghe_xing_zhilue', ((state, general, pending, data) => {
    const action = data.action as string | undefined
    state.pendingResponseQueue.shift()
    if (action !== 'move' && action !== 'slash') return
    return runZhilue(state, general, { extra: { mode: action } } as any)
}) as ResponseHandler)

/** 知略·移动：选完牌后选获得方 */
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhanghe_xing_zhilue_pick', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const cardId = (data.cardIds ?? [])[0] ?? data.cardId
    const owners = (ctx.zhanghe_xing_zhilue_cardOwners as Record<string, number>) ?? {}
    const srcIdx = cardId === undefined ? undefined : owners[cardId]
    if (cardId === undefined || srcIdx === undefined) return
    const src = state.generals[srcIdx]
    if (!src?.alive) return
    const dests = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== srcIdx && fieldMoveLegal(src, g, cardId))
        .map(({ i }) => i)
    if (dests.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'zhanghe_xing_zhilue_target',
            skillName: '知略',
            description: `选择【${getGeneralName(src)}】这张牌的获得方`,
            candidateIndices: dests,
            zhanghe_xing_zhilue_moveCardId: cardId,
            zhanghe_xing_zhilue_moveSource: srcIdx,
        },
    })
}) as ResponseHandler)

/** 知略：目标选择（视为【杀】的目标 / 移动牌的获得方） */
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhanghe_xing_zhilue_target', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const targetIdx = data.targetIndex as number | undefined
    if (targetIdx === undefined || !state.generals[targetIdx]?.alive) return
    if (ctx.zhanghe_xing_zhilue_slash) {
        deps.useVirtualSlash(state, general, targetIdx, { label: '（知略）', noRange: true, noLimit: true })
        return
    }
    const cardId = ctx.zhanghe_xing_zhilue_moveCardId as string | undefined
    const srcIdx = ctx.zhanghe_xing_zhilue_moveSource as number | undefined
    if (cardId === undefined || srcIdx === undefined) return
    applyFieldMove(state, general, srcIdx, targetIdx, cardId, '知略')
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 星张辽 · 威风
// ─────────────────────────────────────────────────────────────

/** 威风（星张辽）：转换技，使用伤害牌指定目标后触发 */
export function maybeZhangliaoXingWeifeng(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    if (!hasSkill(general, 'zhangliao_xing_weifeng') || !general.alive) return
    if (!isDamageCard(card)) return
    const living = targets.filter(t => t.alive && t !== general).map(t => indexOfGeneral(state, t))
    if (living.length === 0) return
    const yang = general.zhangliao_xing_weifeng_yang !== false
    askSkill(state, general, 'zhangliao_xing_weifeng', '威风',
        yang ? '阳：令任意名目标角色下次受到的伤害+1（直到你下回合开始）' : '阴：获得一名目标角色的一张牌',
        { zhangliao_xing_weifeng_yang: yang, zhangliao_xing_weifeng_targets: living }, true)
    addLog(state, `【${getGeneralName(general)}】可发动【威风】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhangliao_xing_weifeng', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const cands = (ctx.zhangliao_xing_weifeng_targets as number[]) ?? []
    if (cands.length === 0) return
    if (ctx.zhangliao_xing_weifeng_yang as boolean) {
        general.zhangliao_xing_weifeng_yang = false
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'zhangliao_xing_weifeng',
                skillName: '威风',
                description: '选择令哪些目标角色下次受到的伤害+1',
                candidateIndices: cands,
                multi: true,
                maxPicks: cands.length,
            },
        })
        return
    }
    general.zhangliao_xing_weifeng_yang = true
    const gainCands = cands.filter(i => hasCardInHandOrEquip(state.generals[i]))
    if (gainCands.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'zhangliao_xing_weifeng_gain',
            skillName: '威风',
            description: '选择获得一名目标角色的一张牌',
            candidateIndices: gainCands,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhangliao_xing_weifeng', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const picks = [...new Set((data.targetIndices ?? (data.targetIndex !== undefined ? [data.targetIndex] : []))
        .filter((i: number) => ((ctx.candidateIndices as number[]) ?? []).includes(i)))]
    for (const idx of picks) {
        const target = state.generals[idx]
        if (!target?.alive) continue
        target.weifengBonus = indexOfGeneral(state, general)
        addLog(state, `【${getGeneralName(general)}】【威风】令【${getGeneralName(target)}】下次受到的伤害+1`)
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhangliao_xing_weifeng_gain', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const targetIdx = data.targetIndex as number | undefined
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target?.alive || !hasCardInHandOrEquip(target)) return
    // 判定区的牌不属于该角色：「获得其一张牌」只含手牌 + 装备区
    const pool = [...target.hand, ...equipCardsOf(target)]
    if (pool.length === 0) return
    askPickCard(state, general, 'zhangliao_xing_weifeng_gain_pick', '威风',
        `选择获得【${getGeneralName(target)}】的一张牌`, {
            count: 1,
            minCount: 1,
            mode: 'gain',
            candidateCardIds: pool.map(c => c.id),
            extra: { zhangliao_xing_weifeng_gain_target: targetIdx },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhangliao_xing_weifeng_gain_pick', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const targetIdx = Number(ctx.zhangliao_xing_weifeng_gain_target ?? -1)
    const target = state.generals[targetIdx]
    const id = String((data.cardIds as string[] | undefined)?.[0] ?? data.cardId ?? '')
    if (!target?.alive || !id) return { error: '请选择获得其一张牌' }
    const pool = new Set([...target.hand, ...equipCardsOf(target)].map(c => c.id))
    if (!pool.has(id)) return { error: '选择的牌不在其手牌或装备区' }
    state.pendingResponseQueue.shift()
    const got = gainCardByIdFrom(state, general, target, id)
    if (!got) return
    addLog(state, `【${getGeneralName(general)}】【威风】获得【${getGeneralName(target)}】的${cardFullName(got)}`)
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 张星彩 · 甚贤 / 枪舞
// ─────────────────────────────────────────────────────────────

/** 甚贤（张星彩）：有角色的基本牌因弃置进入弃牌堆后，她摸一张 */
export function triggerZhangxingcaiShenxian(
    state: GameState,
    discarding: GeneralInstance | null,
    cards: Card[],
): void {
    if (cards.length === 0) return
    // 一次弃置算一批：同批多张基本牌也只摸一张
    if (!cards.some(c => c.category === CardCategory.BASIC)) return
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, 'zhangxingcai_shenxian')) continue
        const drawn = draw(state, owner, 1)
        if (drawn.length === 0) continue
        addLog(state, `【${getGeneralName(owner)}】【甚贤】${discarding ? `【${getGeneralName(discarding)}】` : ''}的基本牌因弃置进入弃牌堆，摸1张牌`)
    }
}

/** 枪舞（张星彩）：弃置手牌或牌堆顶一张，记录点数直到本阶段结束 */
const runQiangwu: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'zhangxingcai_qiangwu')) return { error: '你没有此技能' }
    const key = currentPhaseKey(state)
    if (general.qiangwuPhaseKey === key) return { error: '本阶段已发动过【枪舞】' }
    const cardId = (data.cardIds ?? [])[0]
    let used: Card
    if (cardId) {
        if (!general.hand.some(c => c.id === cardId)) return { error: '手牌中没有此牌' }
        const removed = detachCardFromHandOrEquip(state, general, cardId)
        if ('error' in removed) return removed
        used = removed
        addLog(state, `【${getGeneralName(general)}】【枪舞】弃置${cardFullName(used)}`)
    } else {
        if (state.deck.length === 0) return { error: '牌堆没有牌' }
        used = state.deck.shift()!
        enterDiscardPile(state, used)
        used.discardTurn = state.turnSerial
        addLog(state, `【${getGeneralName(general)}】【枪舞】弃置牌堆顶的${cardFullName(used)}`)
    }
    general.qiangwuPhaseKey = key
    general.qiangwuValue = used.value ?? 1
    addLog(state, `【${getGeneralName(general)}】【枪舞】本阶段：点数≤${general.qiangwuValue}的【杀】无距离且不可响应；点数≥${general.qiangwuValue}的【杀】不计入次数限制`)
}
registerSkillHandler('zhangxingcai_qiangwu', runQiangwu)

/** 枪舞的「不计入次数限制」判据已下沉到 base.ts：出杀次数与 AI 报价共用一份 */
export { qiangwuFreeOfLimit }

/** 枪舞对该【杀】的修正：≤ 无距离且不可响应；≥ 不计次数；两者都满足即“乘势”加伤 */
export function applyQiangwuOnSlash(
    state: GameState,
    general: GeneralInstance,
    card: Card,
): void {
    if (!hasSkill(general, 'zhangxingcai_qiangwu')) return
    if (general.qiangwuPhaseKey !== currentPhaseKey(state)) return
    if (general.qiangwuValue === undefined) return
    if (!isSlashCard(card)) return
    const value = card.value ?? 1
    const low = value <= general.qiangwuValue
    const high = value >= general.qiangwuValue
    if (low) {
        card.noRange = true
        card.unavoidable = true
    }
    if (high) card.noAttackLimit = true
    if (low && high) {
        general.qiangwuBonusCardId = card.id
        addLog(state, `【${getGeneralName(general)}】【枪舞】乘势：此【杀】伤害+1`)
    }
}

// ─────────────────────────────────────────────────────────────
// SP马超 · 追击（改写）/ 誓仇（改写）
// ─────────────────────────────────────────────────────────────

/** 追击（SP马超）：使用【杀】指定目标后，弃置目标所有与此牌花色相同的牌 */
export function maybeMachaoSpZhuiji(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    if (!hasSkill(general, 'machao_sp_zhuiji') || !general.alive) return
    const suit = card.suit
    if (suit === undefined) return
    for (const target of targets) {
        if (!target.alive || target === general) continue
        const sameSuit = [
            ...target.hand.filter(c => c.suit === suit),
            ...equipCardsOf(target).filter(c => c.suit === suit),
            ...target.judgeZone.filter(c => c.suit === suit),
        ]
        if (sameSuit.length === 0) continue
        for (const c of sameSuit) detachCardFromHandOrEquip(state, target, c.id)
        addLog(state, `【${getGeneralName(general)}】【追击】弃置【${getGeneralName(target)}】${sameSuit.length}张同花色牌`)
    }
}

/** 誓仇：使用【杀】时记录本张牌，结算结束按累计伤害判定摸牌 */
export function noteShichouSlash(state: GameState, general: GeneralInstance, card: Card): void {
    if (!hasSkill(general, 'machao_sp_shicou')) return
    general.shichouCardId = card.id
    general.shichouDamage = 0
}

/** 誓仇（SP马超）：此【杀】所有目标结算完毕，若造成伤害不小于X（已损体力）则摸一张 */
export function maybeShichouResolved(state: GameState, card: Card): void {
    const owner = state.generals.find(g => g.shichouCardId === card.id)
    if (!owner) return
    const damage = owner.shichouDamage ?? 0
    owner.shichouCardId = undefined
    owner.shichouDamage = undefined
    const lost = Math.max(0, owner.maxHp - owner.hp)
    if (!owner.alive || !hasSkill(owner, 'machao_sp_shicou')) return
    if (damage <= 0 || damage < lost) return
    const drawn = draw(state, owner, 1)
    addLog(state, `【${getGeneralName(owner)}】【誓仇】此【杀】造成${damage}点伤害（X为${lost}），摸${drawn.length}张牌`)
}

// ─────────────────────────────────────────────────────────────
// 王平 · 飞军（改写）/ 兵略（改写）
// ─────────────────────────────────────────────────────────────

/** 飞军：弃置任意张牌并选择一名其他角色，按三个条件依次结算 */
const runFeijun: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'wangping_feijun')) return { error: '你没有此技能' }
    const key = currentPhaseKey(state)
    if (general.feijunPhaseKey === key) return { error: '本阶段已发动过【飞军】' }
    const cost = (data.cardIds ?? []).filter(id => !!findCardInHandOrEquip(general, id))
    if (cost.length === 0) return { error: '请弃置至少一张牌' }
    const targetIdx = (data.targetIndices ?? [])[0]
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    general.feijunPhaseKey = key
    const discarded: Card[] = []
    for (const id of cost) {
        const removed = detachCardFromHandOrEquip(state, general, id)
        if (!('error' in removed)) discarded.push(removed)
    }
    addLog(state, `【${getGeneralName(general)}】【飞军】弃置${discarded.length}张牌并选择【${getGeneralName(target)}】`)
    triggerBinglueDiscard(state, general, discarded)
    if (target.hand.length > general.hand.length) {
        const gained = target.hand[randomInt(target.hand.length)]
        if (gained) {
            target.hand.splice(target.hand.indexOf(gained), 1)
            general.hand.push(gained)
            addLog(state, `【${getGeneralName(general)}】【飞军】①获得【${getGeneralName(target)}】的${cardFullName(gained)}`)
        }
    }
    const targetEquip = equipCardsOf(target)
    if (targetEquip.length > equipCardsOf(general).length) {
        const dropped = targetEquip[randomInt(targetEquip.length)]
        detachCardFromHandOrEquip(state, target, dropped.id)
        addLog(state, `【${getGeneralName(general)}】【飞军】②弃置【${getGeneralName(target)}】装备区的${cardFullName(dropped)}`)
    }
    if (general.feijunLastTarget !== targetIdx) {
        general.feijunLastTarget = targetIdx
        const drawn = draw(state, general, 2)
        addLog(state, `【${getGeneralName(general)}】【飞军】③不是上次的目标，摸${drawn.length}张牌`)
    }
}
registerSkillHandler('wangping_feijun', runFeijun)

/** 兵略（王平）：一次性弃置恰好X张牌名相同的牌后，可对一名其他角色造成1点伤害 */
export function triggerBinglueDiscard(
    state: GameState,
    general: GeneralInstance,
    cards: Card[],
): void {
    if (!hasSkill(general, 'wangping_binglue') || !general.alive) return
    const x = general.hp
    if (x <= 0 || cards.length !== x) return
    const name = String(cards[0]?.name ?? '')
    if (!name || cards.some(c => String(c.name) !== name)) return
    const cands = otherAlive(state, general).map(g => indexOfGeneral(state, g))
    if (cands.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'wangping_binglue',
            skillName: '兵略',
            description: `一次性弃置了${x}张同名牌，可对一名其他角色造成1点伤害`,
            candidateIndices: cands,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【兵略】`)
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'wangping_binglue', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const targetIdx = data.targetIndex as number | undefined
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target?.alive || target === general) return
    addLog(state, `【${getGeneralName(general)}】【兵略】对【${getGeneralName(target)}】造成1点伤害`)
    dealDamage(state, general, target, 1)
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 蒯良蒯越 · 审时（改写）
// ─────────────────────────────────────────────────────────────

/** 审时（蒯良蒯越）：转换技，阳摸至 5-X / 阴各弃一张并打手牌唯一最多者 */
const runShenshi: SkillHandler = (state, general) => {
    if (!hasSkill(general, 'kuailiang_shenshi')) return { error: '你没有此技能' }
    const key = currentPhaseKey(state)
    if (general.shenshiPhaseKey === key) return { error: '本阶段已发动过【审时】' }
    const yang = general.shenshiYin !== true
    general.shenshiPhaseKey = key
    general.shenshiYin = yang
    const cands = state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive).map(({ i }) => i)
    if (cands.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'kuailiang_shenshi_choose',
            skillName: '审时',
            description: yang
                ? '阳：选择任意名角色，各将手牌摸至5-X张（X为所选角色数）'
                : '阴：选择任意名角色，各弃置一张牌，然后对其中手牌数唯一最多者造成1点伤害',
            candidateIndices: cands,
            multi: true,
            maxPicks: cands.length,
            kuailiang_shenshi_yang: yang,
        },
    })
}
registerSkillHandler('kuailiang_shenshi', runShenshi)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'kuailiang_shenshi_choose', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const picks = [...new Set((data.targetIndices ?? (data.targetIndex !== undefined ? [data.targetIndex] : []))
        .filter((i: number) => ((ctx.candidateIndices as number[]) ?? []).includes(i)))]
    if (picks.length === 0) return
    if (ctx.kuailiang_shenshi_yang as boolean) {
        const goal = Math.max(0, 5 - picks.length)
        for (const idx of picks) {
            const target = state.generals[idx]
            if (!target?.alive) continue
            const need = goal - target.hand.length
            if (need <= 0) continue
            const drawn = draw(state, target, need)
            addLog(state, `【${getGeneralName(general)}】【审时】令【${getGeneralName(target)}】将手牌摸至${goal}张（摸${drawn.length}张）`)
        }
        return
    }
    const touched: GeneralInstance[] = []
    for (const idx of picks) {
        const target = state.generals[idx]
        if (!target?.alive || !hasCardInHandOrEquip(target)) continue
        const pool = [...target.hand, ...equipCardsOf(target)]
        const card = pool[randomInt(pool.length)]
        if (!card) continue
        detachCardFromHandOrEquip(state, target, card.id)
        addLog(state, `【${getGeneralName(general)}】【审时】弃置【${getGeneralName(target)}】的${cardFullName(card)}`)
        touched.push(target)
    }
    if (touched.length === 0) return
    const maxHand = Math.max(...touched.map(t => t.hand.length))
    const tops = touched.filter(t => t.hand.length === maxHand)
    if (tops.length !== 1) return
    addLog(state, `【${getGeneralName(general)}】【审时】对【${getGeneralName(tops[0])}】造成1点伤害`)
    dealDamage(state, general, tops[0], 1)
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 许靖 · 博名 / 恶荐
// ─────────────────────────────────────────────────────────────

/** 博名（许靖）：获得过牌的回合结束时，展示手牌并按与上次展示相同的牌数令角色摸牌 */
export function maybeXujingBoming(state: GameState, general: GeneralInstance): void {
    if (!hasSkill(general, 'xujing_boming') || !general.alive) return
    if ((general.gainedCardsThisTurn ?? 0) <= 0) return
    if (general.hand.length === 0) return
    addLog(state, `【${getGeneralName(general)}】【博名】展示手牌：${general.hand.map(c => cardFullName(c)).join('、')}`)
    const last = general.bomingLastNames ?? []
    const pool = [...last]
    let sameCount = 0
    for (const c of general.hand) {
        const idx = pool.indexOf(String(c.name))
        if (idx < 0) continue
        pool.splice(idx, 1)
        sameCount += 1
    }
    general.bomingLastNames = general.hand.map(c => String(c.name))
    if (sameCount <= 1) return
    const others = state.generals.filter(g => g.alive && g !== general).length
    const maxPick = Math.min(sameCount, others + 1)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'xujing_boming',
            skillName: '博名',
            description: `令至多${maxPick}名角色各摸一张牌（X为${sameCount}）`,
            candidateIndices: state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive).map(({ i }) => i),
            multi: true,
            maxPicks: maxPick,
            xujing_boming_x: sameCount,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xujing_boming', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const x = ctx.xujing_boming_x ?? 0
    const picks = [...new Set((data.targetIndices ?? (data.targetIndex !== undefined ? [data.targetIndex] : []))
        .filter((i: number) => ((ctx.candidateIndices as number[]) ?? []).includes(i)))]
    for (const idx of picks) {
        const target = state.generals[idx]
        if (!target?.alive) continue
        const drawn = draw(state, target, 1)
        addLog(state, `【${getGeneralName(general)}】【博名】令【${getGeneralName(target)}】摸${drawn.length}张牌`)
    }
    if (picks.length !== x || general.hand.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'xujing_boming_pick',
            skillName: '博名',
            description: '恰好令X名角色摸牌，可使用一张手牌',
            count: 1,
            candidateCardIds: general.hand.map(c => c.id),
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'xujing_boming_pick', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const cardId = (data.cardIds ?? [])[0] ?? data.cardId
    if (!cardId) return
    if (!general.hand.some(c => c.id === cardId)) return
    const res = deps.useHandCard(state, general, cardId)
    if (res && typeof res === 'object' && 'error' in res) addLog(state, `【博名】${res.error}`)
}) as ResponseHandler)

/** 恶荐（许靖）：使用锦囊牌结算后，令一名目标角色随机获得一张黑桃牌 */
export function maybeXujingEjian(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    if (!hasSkill(general, 'xujing_ejian') || !general.alive) return
    if (card.category !== CardCategory.TRICK) return
    const cands = targets.filter(t => t.alive).map(t => indexOfGeneral(state, t))
    if (cands.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'xujing_ejian',
            skillName: '恶荐',
            description: '令一名目标角色随机获得一张黑桃牌',
            candidateIndices: cands,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【恶荐】`)
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xujing_ejian', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const targetIdx = data.targetIndex as number | undefined
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target?.alive) return
    const spade = (pool: Card[]) => pool.filter(c => c.suit === 'spade')
    const fromDeck = spade(state.deck)
    const fromDiscard = spade(state.discard)
    const all = [...fromDeck, ...fromDiscard]
    if (all.length === 0) return
    const card = all[randomInt(all.length)]
    if (fromDeck.includes(card)) state.deck.splice(state.deck.indexOf(card), 1)
    else state.discard.splice(state.discard.indexOf(card), 1)
    target.hand.push(card)
    target.ejianCardIds = [...(target.ejianCardIds ?? []), card.id]
    addLog(state, `【${getGeneralName(general)}】【恶荐】令【${getGeneralName(target)}】获得${cardFullName(card)}`)
}) as ResponseHandler)

/** 恶荐：失去最后一张因此获得的手牌后，该角色失去1点体力、许靖摸一张 */
export function maybeXujingEjianLoss(
    state: GameState,
    target: GeneralInstance,
    lostCardIds: string[],
): void {
    const owned = target.ejianCardIds ?? []
    if (owned.length === 0) return
    const lostOwned = owned.filter(id => lostCardIds.includes(id))
    if (lostOwned.length === 0) return
    const rest = owned.filter(id => !lostOwned.includes(id))
    target.ejianCardIds = rest.length > 0 ? rest : undefined
    if (rest.length > 0) return
    addLog(state, `【${getGeneralName(target)}】失去了最后一张以此法获得的牌，失去1点体力`)
    loseHp(state, target, 1)
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, 'xujing_ejian')) continue
        const drawn = draw(state, owner, 1)
        addLog(state, `【${getGeneralName(owner)}】【恶荐】摸${drawn.length}张牌`)
    }
}

/** 恶荐：扫描失去记录（弃置 / 使用离开手牌后调用），失去最后一张时结算 */
export function sweepXujingEjianLoss(state: GameState): void {
    for (const g of state.generals) {
        if (!g.alive || !g.ejianCardIds?.length) continue
        const still = g.ejianCardIds.filter(id => g.hand.some(c => c.id === id))
        if (still.length === g.ejianCardIds.length) continue
        if (still.length > 0) {
            g.ejianCardIds = still
            continue
        }
        g.ejianCardIds = undefined
        addLog(state, `【${getGeneralName(g)}】失去了最后一张以此法获得的牌，失去1点体力`)
        loseHp(state, g, 1)
        for (const owner of state.generals) {
            if (!owner.alive || !hasSkill(owner, 'xujing_ejian')) continue
            const drawn = draw(state, owner, 1)
            addLog(state, `【${getGeneralName(owner)}】【恶荐】摸${drawn.length}张牌`)
        }
    }
}
