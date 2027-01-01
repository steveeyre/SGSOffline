import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能实现：步骘 / 族吴班 / 陆郁生。
 *
 * 与 sunquan-zhi 同构：主动技走技能注册表，触发型技能由 syncCardState / damage /
 * turn-* 调用本文件导出的 maybe* 函数。
 *
 * 三处口径说明：
 * 1. 弘德用「动作前后手牌 + 装备的牌 id 差集」判定一次性获得 / 失去至少两张牌，
 *    与定品（势陈群）的失去统计同口径；装备从手牌进自己的装备区不算失去。
 *    触发后先问「令其摸一张 / 令其弃一张」，再选目标角色。
 * 2. 定叛的 X 为「本回合使用过的类别数」（usedCardCategories 去重后的长度），
 *    按出牌阶段限次（dingpanPhase / dingpanCount）；X 为 0 时不可发动。
 *    选项 1「你弃置其两张牌」按手牌优先、手牌不足时吃装备区结算；
 *    选项 2 收回其装备区所有牌后对其造成 1 点伤害。
 * 3. 润微是弃牌阶段开始时的询问：由 turn-discard-phase 发待响应，结算后回到弃牌阶段。
 */
import {
    Card, CardSuit, EquipSlot, GameState, GeneralInstance, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getAttackRange, getHandLimit } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { skillPendingCtx } from '../pending-context'
import { currentPhaseKey, hasCardInArea, hasCardInHandOrEquip, hasSkill, indexOfGeneral, slashQuota } from './base'
import { askChooseTarget, dealDamage, drawForGeneral, loseHp, removeCardFromHandOrEquip } from './damage';
import { registerDamageHook, registerDamageInterceptHook } from './damage-hook-registry';
import { pushPickOwnCardAsk, takePickedCardIds } from './pick-card-ask'
import { askPickCard } from './skill-primitives'

export interface BuzhiSkillDeps {
    /** 视为使用一张【杀】（由 index.ts 注入） */
    useVirtualSlash: (
        state: GameState,
        source: GeneralInstance,
        targetIndex: number,
        opts?: Record<string, unknown>,
    ) => { error: string } | void
}

let deps: BuzhiSkillDeps = { useVirtualSlash: () => ({ error: '技能依赖未初始化' }) }

export function initBuzhiSkills(d: Partial<BuzhiSkillDeps>): void {
    deps = { ...deps, ...d }
    // 斩钉：造成伤害后调整手牌至手牌上限
    registerDamageHook((state, _attacker, _target, amount, info) => {
        maybeZhandingHit(state, info?.cardId)
        return amount
    })
    // 藏心②：红桃牌伤害拦截
    registerDamageInterceptHook(({ state, attacker, target, amount, damageCardId, resumeOpts }) => maybeCangxinPrevent(state, target, attacker, amount, damageCardId, resumeOpts as any))
}

/** 装备区是否有牌（用于定叛目标筛选） */
function hasAnyEquip(general: GeneralInstance): boolean {
    return Object.values(general.equip).some((c) => !!c)
}

// ─────────────────────────────────────────────────────────────
// 步骘
// ─────────────────────────────────────────────────────────────

/** 弘德：一次快照差集，判定「一次性获得或失去至少两张牌」 */
const hongdeSnap = new WeakMap<GameState, Map<number, Set<string>>>()

function cardsOf(general: GeneralInstance): Set<string> {
    const ids = new Set<string>()
    for (const c of general.hand) ids.add(c.id)
    for (const c of Object.values(general.equip)) if (c) ids.add(c.id)
    return ids
}

export function maybeBuzhiHongde(state: GameState): void {
    const needed = state.generals.some(g => g.alive && hasSkill(g, 'buzhi_hongde'))
    if (!needed) {
        hongdeSnap.delete(state)
        return
    }
    const cur = new Map<number, Set<string>>()
    state.generals.forEach((g, i) => cur.set(i, cardsOf(g)))
    const prev = hongdeSnap.get(state)
    hongdeSnap.set(state, cur)
    if (!prev) return
    state.generals.forEach((g, i) => {
        if (!g.alive || !hasSkill(g, 'buzhi_hongde')) return
        const before = prev.get(i)
        const after = cur.get(i)
        if (!before || !after) return
        const gained = [...after].filter(id => !before.has(id)).length
        const lost = [...before].filter(id => !after.has(id)).length
        if (gained < 2 && lost < 2) return
        const others = state.generals
            .map((o, oi) => ({ o, oi }))
            .filter(({ o }) => o.alive)
            .map(({ oi }) => oi)
        if (others.length === 0) return
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: i,
            context: {
                skillId: 'buzhi_hongde',
                skillName: '弘德',
                description: `你一次${lost >= 2 ? '失去' : '获得'}了至少两张牌，可令一名角色摸一张牌或弃置一张牌`,
                options: [
                    { action: 'hongde_draw', label: '令其摸一张牌' },
                    { action: 'hongde_discard', label: '令其弃置一张牌' },
                    { action: 'decline', label: '不发动' },
                ],
                buzhi_hongde_candidates: others,
            },
        })
    })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'buzhi_hongde', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'buzhi_hongde')
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? 'decline')
    if (action !== 'hongde_draw' && action !== 'hongde_discard') return
    const candidates = ctx.buzhi_hongde_candidates ?? []
    if (candidates.length === 0) return
    askChooseTarget(state, general, 'buzhi_hongde_target', '弘德',
        action === 'hongde_draw' ? '令一名角色摸一张牌' : '令一名角色弃置一张牌', candidates,
        { buzhi_hongde_action: action })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'buzhi_hongde_target', ((state, general, pending, data) => {
    const idx = data.targetIndex as number | undefined
    const ctx = skillPendingCtx(pending, 'buzhi_hongde')
    const candidates = ctx.candidateIndices ?? []
    if (idx === undefined || !candidates.includes(idx)) return { error: '请选择一名角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    state.pendingResponseQueue.shift()
    if ((ctx.buzhi_hongde_action ?? '') === 'hongde_discard') {
        // 「令其弃置一张牌」：弃哪张由该角色自己挑，引擎只负责把询问推给他
        if (!hasCardInHandOrEquip(target)) {
            addLog(state, `【${getGeneralName(general)}】【弘德】令【${getGeneralName(target)}】弃置一张牌，但其没有牌可弃`)
            return
        }
        if (!pushPickOwnCardAsk(state, target, {
            skillId: 'buzhi_hongde_discard',
            skillName: '弘德',
            description: `【${getGeneralName(general)}】【弘德】：选择一张牌弃置（手牌或装备区）`,
        })) {
            addLog(state, `【${getGeneralName(general)}】【弘德】令【${getGeneralName(target)}】弃置一张牌，但其没有牌可弃`)
            return
        }
        addLog(state, `【${getGeneralName(general)}】【弘德】令【${getGeneralName(target)}】选择要弃置的一张牌`)
        return
    }
    const drawn = drawForGeneral(state, target, 1)
    target.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【弘德】令【${getGeneralName(target)}】摸${drawn.length}张牌`)
}) as ResponseHandler)

// 弘德②的弃牌落地：牌是目标自己点的（不再由引擎按价值代挑）
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'buzhi_hongde_discard', ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data)
    if ('error' in picked) return picked
    state.pendingResponseQueue.shift()
    const removed = removeCardFromHandOrEquip(state, general, picked.ids[0])
    if ('error' in removed) return removed
    // `removeCardFromHandOrEquip` 自己已经把这张牌放进弃牌堆，这里不能再 push 一次：
    // 同一张牌在弃牌堆里出现两份，洗牌后牌堆/手牌里就会有两条相同 id 的牌，
    // 之后「弃两张」这类按张数校验的询问会整条被拒（见 _checks-pick-duplicate）。
    addLog(state, `【${getGeneralName(general)}】【弘德】弃置${cardFullName(removed)}`)
}) as ResponseHandler)

/** 定叛：出牌阶段限 X 次（X 为你本回合使用过的类别数） */
const runDingpan: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'buzhi_dingpan')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const phaseKey = currentPhaseKey(state)
    const index = indexOfGeneral(state, general)
    // 「本回合使用过的类别数」：usedCardCategories 在回合开始时清空，按去重后的类别数取值
    const limit = (general.usedCardCategories ?? []).length
    if (limit <= 0) return { error: '本回合还没有使用过牌，【定叛】可用次数为 0' }
    if (general.dingpanPhase !== phaseKey) {
        general.dingpanPhase = phaseKey
        general.dingpanCount = 0
    }
    if ((general.dingpanCount ?? 0) >= limit) return { error: `本阶段已发动${limit}次【定叛】` }
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && hasAnyEquip(g))
        .map(({ i }) => i)
    if (candidates.length === 0) return { error: '场上没有装备区有牌的角色' }
    general.dingpanCount = (general.dingpanCount ?? 0) + 1
    addLog(state, `【${getGeneralName(general)}】发动【定叛】（本阶段第${general.dingpanCount}次，上限${limit}）`)
    askChooseTarget(state, general, 'buzhi_dingpan_target', '定叛',
        '令一名装备区有牌的角色摸一张牌，然后其选择一项：1.你弃置其两张牌；2.收回装备区所有牌，然后你对其造成1点伤害',
        candidates, { buzhi_dingpan_ownerIndex: index })
    return
}

registerSkillHandler('buzhi_dingpan', runDingpan)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'buzhi_dingpan_target', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'buzhi_dingpan')
    const idx = data.targetIndex as number | undefined
    const candidates = ctx.candidateIndices ?? []
    if (idx === undefined || !candidates.includes(idx)) return { error: '请选择一名角色' }
    const target = state.generals[idx]
    if (!target?.alive || !hasAnyEquip(target)) return { error: '目标装备区没有牌' }
    state.pendingResponseQueue.shift()
    const drawn = drawForGeneral(state, target, 1)
    target.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【定叛】令【${getGeneralName(target)}】摸${drawn.length}张牌`)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: idx,
        context: {
            skillId: 'buzhi_dingpan_choice',
            skillName: '定叛',
            description: '选择一项：1.令步骘弃置你两张牌；2.收回装备区所有牌，然后步骘对你造成1点伤害',
            options: [
                { action: 'dingpan_discard', label: '令其弃置你两张牌' },
                { action: 'dingpan_recall', label: '收回装备区所有牌并受到1点伤害' },
            ],
            buzhi_dingpan_ownerIndex: ctx.buzhi_dingpan_ownerIndex,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'buzhi_dingpan_choice', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'buzhi_dingpan')
    const owner = state.generals[ctx.buzhi_dingpan_ownerIndex ?? -1]
    state.pendingResponseQueue.shift()
    if (data.action === 'dingpan_recall') {
        const recalled: Card[] = []
        for (const slot of Object.values(EquipSlot)) {
            const card = general.equip[slot]
            if (!card) continue
            general.equip[slot] = undefined
            recalled.push(card)
        }
        general.hand.push(...recalled)
        addLog(state, `【${getGeneralName(general)}】【定叛】收回装备区所有牌（${recalled.length}张）`)
        if (owner?.alive) {
            addLog(state, `【${getGeneralName(owner)}】【定叛】对【${getGeneralName(general)}】造成1点伤害`)
            dealDamage(state, owner, general, 1)
        }
        return
    }
    // 选项1：步骘自己选择弃置其两张牌（手牌或装备区），不再由引擎按价值代选
    const pool = [...general.hand, ...Object.values(general.equip).filter((c): c is Card => !!c)]
    if (pool.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【定叛】没有牌可弃置`)
        return
    }
    const count = Math.min(2, pool.length)
    askPickCard(state, owner ?? general, 'buzhi_dingpan_discard', '定叛',
        `选择弃置【${getGeneralName(general)}】的${count}张牌`, {
            count,
            mode: 'discard',
            candidateCardIds: pool.map(c => c.id),
            immediate: true,
            extra: {
                allowEquip: true,
                exactCount: true,
                mandatory: true,
                buzhi_dingpan_targetIndex: indexOfGeneral(state, general),
            },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'buzhi_dingpan_discard', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'buzhi_dingpan')
    const target = state.generals[ctx.buzhi_dingpan_targetIndex ?? -1]
    const count = Math.max(1, ctx.count ?? 1)
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    if (!target?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    if (ids.length !== count) return { error: `请选择${count}张牌` }
    if (!ids.every(id => target.hand.some(c => c.id === id)
        || Object.values(target.equip).some(c => c?.id === id))) {
        return { error: '选择的牌不在目标区域内' }
    }
    state.pendingResponseQueue.shift()
    const taken: Card[] = []
    for (const id of ids) {
        const removed = removeCardFromHandOrEquip(state, target, id)
        if ('error' in removed) continue
        taken.push(removed)
    }
    addLog(state, `【${getGeneralName(general)}】【定叛】弃置【${getGeneralName(target)}】的${taken.map(c => cardFullName(c)).join('、') || '0张牌'}`)
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 族吴班
// ─────────────────────────────────────────────────────────────

/** 斩钉：若干张牌当【杀】；本回合手牌上限-1；命中后计数并整理手牌 */
const runZhanding: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'wuban_zu_zhanding')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const ids = [...new Set(data.cardIds ?? [])]
    if (ids.length === 0) return { error: '至少选择一张牌' }
    const targetIdx = (data.targetIndices ?? [])[0]
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    // 斩钉的【杀】命中后仍要占用本回合的【杀】次数，所以出杀前先按常规次数校验；
    // 只有未造成伤害时才会退还额度（不再 +1）。此前不校验，次数用完后仍可无限出刀。
    if ((state.attackUsedThisTurn ?? 0) >= slashQuota(state, general)) {
        return { error: '本回合【杀】使用次数已用尽' }
    }
    if (!getAttackRange(general, target, state.generals).inRange) {
        return { error: `【${getGeneralName(target)}】不在攻击范围内` }
    }
    const availableIds = new Set([...general.hand.map(c => c.id), ...Object.values(general.equip).filter(Boolean).map(c => c!.id)])
    if (!ids.every(id => availableIds.has(id))) return { error: '选择的牌不在手牌或装备区' }
    const paid: { card: Card; equipSlot?: EquipSlot }[] = []
    for (const id of ids) {
        let equipSlot: EquipSlot | undefined
        if (!general.hand.some(c => c.id === id)) {
            for (const slot of Object.values(EquipSlot)) {
                if (general.equip[slot]?.id === id) { equipSlot = slot; break }
            }
        }
        const removed = removeCardFromHandOrEquip(state, general, id)
        if ('error' in removed) return removed
        paid.push({ card: removed, equipSlot })
    }
    general.handLimitDelta = (general.handLimitDelta ?? 0) - 1
    addLog(state, `【${getGeneralName(general)}】【斩钉】将${paid.map(p => cardFullName(p.card)).join('、')}当【杀】使用，本回合手牌上限-1`)
    let createdId: string | undefined
    const result = deps.useVirtualSlash(state, general, targetIdx!, {
        label: '（斩钉）',
        noLimit: true,
        onCreated: (vc: Card) => {
            vc.zhanding = true
            createdId = vc.id
            general.zhandingCardIds = [...(general.zhandingCardIds ?? []), vc.id]
        },
    })
    if (result && 'error' in result) {
        for (const { card, equipSlot } of paid) {
            const idx = state.discard.findIndex(c => c.id === card.id)
            if (idx >= 0) state.discard.splice(idx, 1)
            if (equipSlot) general.equip[equipSlot] = card
            else general.hand.push(card)
        }
        if (createdId) {
            general.zhandingCardIds = (general.zhandingCardIds ?? []).filter(id => id !== createdId)
        }
        general.handLimitDelta = (general.handLimitDelta ?? 0) + 1
        return result
    }
    return
}

registerSkillHandler('wuban_zu_zhanding', runZhanding)

/** 斩钉命中：这张【杀】计入次数限制，并把使用者的手牌调整至手牌上限 */
export function maybeZhandingHit(state: GameState, damageCardId: string | undefined): void {
    if (!damageCardId) return
    for (const general of state.generals) {
        const ids = general.zhandingCardIds ?? []
        if (!ids.includes(damageCardId)) continue
        general.zhandingCardIds = ids.filter(id => id !== damageCardId)
        if (!general.alive) continue
        state.attackUsedThisTurn = (state.attackUsedThisTurn ?? 0) + 1
        const limit = getHandLimit(general, state.generals)
        if (general.hand.length < limit) {
            const drawn = drawForGeneral(state, general, limit - general.hand.length)
            general.hand.push(...drawn)
            addLog(state, `【${getGeneralName(general)}】【斩钉】造成伤害，手牌调整至手牌上限（摸${drawn.length}张）`)
        } else if (general.hand.length > limit) {
            // 弃到上限的是哪几张，由本人挑（原来按 lowValueCard 代弃）
            const excess = general.hand.length - limit
            if (!pushPickOwnCardAsk(state, general, {
                skillId: 'wuban_zu_zhanding_discard',
                skillName: '斩钉',
                description: `【斩钉】手牌调整至上限：选择${excess}张手牌弃置`,
                count: excess,
                allowEquip: false,
            })) {
                addLog(state, `【${getGeneralName(general)}】【斩钉】手牌超过上限${excess}张，但无法弃置`)
                continue
            }
            addLog(state, `【${getGeneralName(general)}】【斩钉】造成伤害，选择${excess}张手牌弃置至上限`)
        }
    }
}

// 斩钉的「弃到上限」落地：只动该角色自己的手牌
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'wuban_zu_zhanding_discard', ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data, false)
    if ('error' in picked) return picked
    state.pendingResponseQueue.shift()
    const handIds = new Set(general.hand.map((c) => c.id))
    if (!picked.ids.every((id) => handIds.has(id))) return { error: '只能弃置手牌' }
    const moved: Card[] = []
    for (const id of picked.ids) {
        const at = general.hand.findIndex((c) => c.id === id)
        if (at < 0) continue
        moved.push(...general.hand.splice(at, 1))
    }
    enterDiscardPile(state, ...moved)
    addLog(state, `【${getGeneralName(general)}】【斩钉】弃置${moved.map(c => cardFullName(c)).join('、')}至手牌上限`)
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 陆郁生
// ─────────────────────────────────────────────────────────────

/** 润微：已受伤角色弃牌阶段开始时的选项结算（询问在 turn-discard-phase 里） */
export function luyushengRunweiApply(
    state: GameState,
    general: GeneralInstance,
    owner: GeneralInstance,
    mode: 'draw' | 'discard',
    discarded?: Card,
): void {
    if (mode === 'draw') {
        general.runweiDelta = (general.runweiDelta ?? 0) - 1
        const drawn = drawForGeneral(state, general, 1)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(owner)}】【润微】令【${getGeneralName(general)}】摸${drawn.length}张牌，本阶段手牌上限-1`)
        return
    }
    general.runweiDelta = (general.runweiDelta ?? 0) + 1
    if (discarded) {
        addLog(state, `【${getGeneralName(owner)}】【润微】令【${getGeneralName(general)}】弃置${cardFullName(discarded)}，本阶段手牌上限+1`)
        return
    }
    addLog(state, `【${getGeneralName(owner)}】【润微】令【${getGeneralName(general)}】本阶段手牌上限+1`)
}

/** 藏心①：摸牌阶段改为摸牌堆底三张中的红桃数 */
export function cangxinDrawCount(state: GameState, general: GeneralInstance): number {
    const bottom = state.deck.slice(-3)
    const hearts = bottom.filter(c => c.suit === CardSuit.HEART)
    addLog(state, `【${getGeneralName(general)}】【藏心】展示牌堆底${bottom.length}张牌：${bottom.map(c => cardFullName(c)).join('、') || '（无）'}，摸${hearts.length}张牌`)
    return hearts.length
}

/** 藏心②：受到伤害时展示牌堆底三张，由玩家任选其中任意张弃置；包含♥牌则防止此伤害。
 *  不在钩子里代选：推 SKILL_PICK_CARD 窗口（minCount 0），选完再决定防止或续跑原伤害。 */
export function maybeCangxinPrevent(
    state: GameState,
    target: GeneralInstance,
    attacker?: GeneralInstance | null,
    amount = 1,
    damageCardId?: string,
    resumeOpts?: Record<string, unknown>,
): boolean {
    if (!hasSkill(target, 'luyusheng_cangxin')) return false
    if ((resumeOpts as any)?.__cangxinSkip) return false
    if (state.deck.length === 0) return false
    if (state.pendingResponseQueue.some(p => p.context?.skillId === 'luyusheng_cangxin')) return true
    const bottom = state.deck.slice(-3)
    addLog(state, `【${getGeneralName(target)}】【藏心】展示牌堆底${bottom.length}张牌：${bottom.map(c => cardFullName(c)).join('、') || '（无）'}`)
    askPickCard(state, target, 'luyusheng_cangxin', '藏心',
        '选择弃置牌堆底展示牌中的任意张牌（包含♥牌则防止此伤害）', {
            count: bottom.length, minCount: 0, mode: 'discard',
            candidateCardIds: bottom.map(c => c.id),
            immediate: true,
            extra: {
                luyusheng_cangxin_attackerIndex: attacker ? indexOfGeneral(state, attacker) : -1,
                luyusheng_cangxin_amount: amount,
                luyusheng_cangxin_cardId: damageCardId,
                luyusheng_cangxin_opts: resumeOpts ?? {},
            },
        })
    return true
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'luyusheng_cangxin', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'luyusheng_cangxin') as any
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const bottomIds = new Set(state.deck.slice(-3).map(c => c.id))
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    const picked: Card[] = []
    for (const id of ids) {
        if (!bottomIds.has(id)) continue
        const i = state.deck.findIndex(c => c.id === id)
        if (i < 0) continue
        const [c] = state.deck.splice(i, 1)
        enterDiscardPile(state, c)
        picked.push(c)
    }
    if (picked.length > 0) {
        addLog(state, `【${getGeneralName(general)}】【藏心】弃置${picked.map(c => cardFullName(c)).join('、')}`)
    }
    if (picked.some(c => c.suit === CardSuit.HEART)) {
        addLog(state, `【${getGeneralName(general)}】【藏心】弃置牌中包含♥牌，防止此伤害`)
        return
    }
    // 未弃置红桃（含放弃弃牌）：按原参数续跑这次伤害，并跳过藏心防止再次询问
    const attackerIdx = Number(ctx.luyusheng_cangxin_attackerIndex ?? -1)
    const attacker = attackerIdx >= 0 ? state.generals[attackerIdx] ?? null : null
    const amount = Math.max(1, Number(ctx.luyusheng_cangxin_amount ?? 1) || 1)
    const cardId = ctx.luyusheng_cangxin_cardId as string | undefined
    const opts = { ...((ctx.luyusheng_cangxin_opts as Record<string, unknown> | undefined) ?? {}), __cangxinSkip: true }
    dealDamage(state, attacker, general, amount, cardId, opts as any)
}) as ResponseHandler)