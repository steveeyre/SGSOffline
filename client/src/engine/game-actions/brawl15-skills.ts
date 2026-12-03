/**
 * 技能实现：步骘 / 族吴班 / 陆郁生。
 *
 * 与 brawl10 同构：主动技走技能注册表，触发型技能由 syncCardState / damage /
 * turn-* 调用本文件导出的 maybe* 函数。
 *
 * 三处口径说明：
 * 1. 弘德用「动作前后手牌 + 装备的牌 id 差集」判定一次性获得 / 失去至少两张牌，
 *    与定品（势陈群）的失去统计同口径；装备从手牌进自己的装备区不算失去。
 * 2. 定叛的「X 为场上反贼数」在乱斗池没有身份概念，按敌方阵营的存活角色数取值
 *    （warm / cool 分队即身份）。
 * 3. 润微是弃牌阶段开始时的询问，挂待响应会把弃牌流程卡住，因此按
 *    「友方摸一张、敌方弃一张」代选。
 */
import {
    Card, CardSuit, EquipSlot, GameState, GeneralInstance, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getHandLimit } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { currentPhaseKey, hasSkill, indexOfGeneral, lowValueCard } from './base'
import { askChooseTarget, drawForGeneral, loseHp, removeCardFromHandOrEquip } from './damage'

export interface Brawl15SkillDeps {
    /** 视为使用一张【杀】（由 index.ts 注入） */
    useVirtualSlash: (
        state: GameState,
        source: GeneralInstance,
        targetIndex: number,
        opts?: Record<string, unknown>,
    ) => { error: string } | void
}

let deps: Brawl15SkillDeps = { useVirtualSlash: () => ({ error: '技能依赖未初始化' }) }

export function initBrawl15Skills(d: Partial<Brawl15SkillDeps>): void {
    deps = { ...deps, ...d }
}

/** 装备区里价值最低的一张，用于「弃置其一张装备牌」的引擎代选 */
function worstEquip(general: GeneralInstance): { slot: EquipSlot; card: Card } | undefined {
    let best: { slot: EquipSlot; card: Card } | undefined
    for (const slot of Object.values(EquipSlot)) {
        const card = general.equip[slot]
        if (!card) continue
        if (!best || (card.value ?? 0) < (best.card.value ?? 0)) best = { slot, card }
    }
    return best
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
                description: `你一次${lost >= 2 ? '失去' : '获得'}了至少两张牌，可令一名角色摸一张牌`,
                options: [
                    { action: 'activate', label: '发动弘德' },
                    { action: 'decline', label: '不发动' },
                ],
                hongdeCandidates: others,
            },
        })
    })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'buzhi_hongde', ((state, general, pending, data) => {
    const ctx = pending.context as Record<string, any>
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const candidates = (ctx.hongdeCandidates as number[]) ?? []
    if (candidates.length === 0) return
    askChooseTarget(state, general, 'buzhi_hongde_target', '弘德', '令一名角色摸一张牌', candidates)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'buzhi_hongde_target', ((state, general, pending, data) => {
    const idx = data.targetIndex as number | undefined
    const candidates = ((pending.context as Record<string, any>).candidateIndices as number[]) ?? []
    if (idx === undefined || !candidates.includes(idx)) return { error: '请选择一名角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    state.pendingResponseQueue.shift()
    const drawn = drawForGeneral(state, target, 1)
    target.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【弘德】令【${getGeneralName(target)}】摸${drawn.length}张牌`)
}) as ResponseHandler)

/** 定叛：出牌阶段限 X 次（X 为场上敌对存活角色数） */
const runDingpan: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'buzhi_dingpan')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const phaseKey = currentPhaseKey(state)
    const index = indexOfGeneral(state, general)
    if (general.dingpanPhase !== phaseKey) {
        general.dingpanPhase = phaseKey
        general.dingpanCount = 0
    }
    const limit = state.generals.filter(g => g.alive && g.faction !== general.faction).length
    if ((general.dingpanCount ?? 0) >= limit) return { error: `本阶段已发动${limit}次【定叛】` }
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && !!worstEquip(g))
        .map(({ i }) => i)
    if (candidates.length === 0) return { error: '场上没有装备区有牌的角色' }
    general.dingpanCount = (general.dingpanCount ?? 0) + 1
    addLog(state, `【${getGeneralName(general)}】发动【定叛】（本阶段第${general.dingpanCount}次）`)
    askChooseTarget(state, general, 'buzhi_dingpan_target', '定叛',
        '令一名装备区有牌的角色摸一张牌，然后其选择收回一张装备牌并受到1点伤害，或令你弃置其一张装备牌',
        candidates, { dingpanOwner: index })
    return
}

registerSkillHandler('buzhi_dingpan', runDingpan)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'buzhi_dingpan_target', ((state, general, pending, data) => {
    const ctx = pending.context as Record<string, any>
    const idx = data.targetIndex as number | undefined
    const candidates = (ctx.candidateIndices as number[]) ?? []
    if (idx === undefined || !candidates.includes(idx)) return { error: '请选择一名角色' }
    const target = state.generals[idx]
    if (!target?.alive || !worstEquip(target)) return { error: '目标装备区没有牌' }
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
            description: '选择一项：1.令步骘弃置你一张装备牌；2.收回一张装备牌，然后受到1点伤害',
            options: [
                { action: 'dingpan_discard', label: '令其弃置你一张装备牌' },
                { action: 'dingpan_recall', label: '收回一张装备牌并受到1点伤害' },
            ],
            dingpanOwner: ctx.dingpanOwner,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'buzhi_dingpan_choice', ((state, general, pending, data) => {
    const ctx = pending.context as Record<string, any>
    const owner = state.generals[ctx.dingpanOwner as number]
    const pick = worstEquip(general)
    state.pendingResponseQueue.shift()
    if (!pick) return
    if (data.action === 'dingpan_recall') {
        general.equip[pick.slot] = undefined
        general.hand.push(pick.card)
        addLog(state, `【${getGeneralName(general)}】【定叛】收回${cardFullName(pick.card)}，然后受到1点伤害`)
        loseHp(state, general, 1)
        return
    }
    general.equip[pick.slot] = undefined
    state.discard.push(pick.card)
    addLog(state, `${owner ? `【${getGeneralName(owner)}】` : ''}【定叛】弃置【${getGeneralName(general)}】的${cardFullName(pick.card)}`)
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 族吴班
// ─────────────────────────────────────────────────────────────

/** 斩钉：任意张牌当【杀】；本回合手牌上限-1；命中后计数并整理手牌 */
const runZhanding: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'wuban_zu_zhanding')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const ids = [...new Set(data.cardIds ?? [])]
    if (ids.length === 0) return { error: '至少选择一张牌' }
    const targetIdx = (data.targetIndices ?? [])[0]
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!target?.alive) return { error: '请选择一名其他角色' }
    const paid: Card[] = []
    for (const id of ids) {
        const removed = removeCardFromHandOrEquip(state, general, id)
        if ('error' in removed) return removed
        paid.push(removed)
    }
    general.handLimitDelta = (general.handLimitDelta ?? 0) - 1
    addLog(state, `【${getGeneralName(general)}】【斩钉】将${paid.map(c => cardFullName(c)).join('、')}当【杀】使用，本回合手牌上限-1`)
    const result = deps.useVirtualSlash(state, general, targetIdx!, {
        label: '（斩钉）',
        noLimit: true,
        onCreated: (vc: Card) => {
            vc.zhanding = true
            general.zhandingCardIds = [...(general.zhandingCardIds ?? []), vc.id]
        },
    })
    if (result && 'error' in result) {
        for (const card of paid) {
            const idx = state.discard.findIndex(c => c.id === card.id)
            if (idx >= 0) state.discard.splice(idx, 1)
            general.hand.push(card)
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
        const limit = getHandLimit(general)
        if (general.hand.length < limit) {
            const drawn = drawForGeneral(state, general, limit - general.hand.length)
            general.hand.push(...drawn)
            addLog(state, `【${getGeneralName(general)}】【斩钉】造成伤害，手牌调整至手牌上限（摸${drawn.length}张）`)
        } else if (general.hand.length > limit) {
            let excess = general.hand.length - limit
            let moved = 0
            while (excess-- > 0) {
                const card = lowValueCard(general)
                if (!card) break
                general.hand = general.hand.filter(c => c.id !== card.id)
                state.discard.push(card)
                moved++
            }
            if (moved > 0) addLog(state, `【${getGeneralName(general)}】【斩钉】造成伤害，手牌调整至手牌上限（弃${moved}张）`)
        }
    }
}

// ─────────────────────────────────────────────────────────────
// 陆郁生
// ─────────────────────────────────────────────────────────────

/** 润微：已受伤角色的弃牌阶段开始时，友方摸一张（手牌上限-1），敌方弃一张（手牌上限+1） */
export function maybeLuyushengRunwei(state: GameState, general: GeneralInstance): void {
    const owner = state.generals.find(g => g.alive && hasSkill(g, 'luyusheng_runwei'))
    if (!owner) return
    if (!general.alive || general.hp >= general.maxHp) return
    const friendly = general.faction === owner.faction
    general.runweiDelta = (general.runweiDelta ?? 0) + (friendly ? -1 : 1)
    if (friendly) {
        const drawn = drawForGeneral(state, general, 1)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(owner)}】【润微】令【${getGeneralName(general)}】摸${drawn.length}张牌，本阶段手牌上限-1`)
        return
    }
    const card = general.hand.length > 0 ? lowValueCard(general) : undefined
    if (card) {
        general.hand = general.hand.filter(c => c.id !== card.id)
        state.discard.push(card)
        addLog(state, `【${getGeneralName(owner)}】【润微】令【${getGeneralName(general)}】弃置${cardFullName(card)}，本阶段手牌上限+1`)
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

/** 藏心②：受到伤害时展示牌堆底三张并弃置其中任意张红桃；弃置了红桃则防止此伤害 */
export function maybeCangxinPrevent(state: GameState, target: GeneralInstance): boolean {
    if (!hasSkill(target, 'luyusheng_cangxin')) return false
    if (state.deck.length === 0) return false
    const bottom = state.deck.slice(-3)
    const hearts = bottom.filter(c => c.suit === CardSuit.HEART)
    addLog(state, `【${getGeneralName(target)}】【藏心】展示牌堆底${bottom.length}张牌：${bottom.map(c => cardFullName(c)).join('、') || '（无）'}`)
    if (hearts.length === 0) return false
    for (const card of hearts) {
        const idx = state.deck.findIndex(c => c.id === card.id)
        if (idx >= 0) state.deck.splice(idx, 1)
        state.discard.push(card)
    }
    addLog(state, `【${getGeneralName(target)}】【藏心】弃置${hearts.length}张红桃牌，防止此伤害`)
    return true
}
