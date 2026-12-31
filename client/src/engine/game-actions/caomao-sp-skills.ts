/**
 * SP曹髦（潜龙 / 决讨 / 决进）与界曹丕（行殇 / 放逐）。
 *
 * 潜龙用“决”标记做成长轴：获得牌 +1 / 受伤 +2 / 造成伤害 +3（每次“获得牌”或
 * “受到/造成伤害”事件只计一次，多点伤害不按点数倍增），达到 1 / 5 / 10 / 15
 * 分别获得【清正】【酒诗】【放逐】【决进】——授予随“决”数双向同步，跌破阈值即失去。
 * 决讨：出牌阶段限一次，失去任意个“决”，摸失去数量一半（向下取整）的牌。
 * 清正与酒诗直接授予已有的技能 id（界曹操的 caocao_jie_qingzheng、界曹植的
 * caozhi_jie_jiushi），实现只有一份；放逐是界曹丕的原生技能，曹髦升到 10 决时授予同一个 id。
 *
 * 注意 caomao_qianlong 是普通曹髦的同名技能（受伤后看牌堆顶），caomao_juetao 是
 * 普通曹髦的【决讨】（限定技），与本武将无关；本武将的技能 id 一律带 _sp 段。
 *
 * 依赖方向：只 import base / damage / game-state，不 import index.ts；
 * 翻面要走 index 的 flipGeneral（法恩 / 酒诗③的连带效果都在那边），因此用注入。
 */
import {
    BasicCardName, Card, EquipSlot, GameState, GeneralInstance, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { resolveSkillX } from './skill-x'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { currentPhaseKey, getDiscardPileCards, hasSkill, indexOfGeneral, lowValueCard, recoverHp } from './base'
import { drawForGeneral, loseHp, removeCardFromHandOrEquip } from './damage'
import { registerDrawGainedHook } from './draw-event-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDeathBeforeDiscardHook } from './dying-hooks'
import {
    applyFangzhuDiscardIds, applyFangzhuDrawFlip, fangzhuChoiceOptions, fangzhuDiscardPlayable,
    fangzhuLostOf, pushFangzhuDiscardPick, resolveFangzhuDiscardPick,
} from './fangzhu'

export interface CaomaoSpDeps {
    /** 翻面（含法恩 / 酒诗③等连带效果），由 index.ts 注入 */
    flipGeneral: (state: GameState, general: GeneralInstance, reason: string) => void
}

let deps: CaomaoSpDeps

export function initCaomaoSpSkills(d: CaomaoSpDeps): void {
    deps = d
}

// ═════════════════════════════════════════════════════════════
// SP曹髦 · 潜龙
// ═════════════════════════════════════════════════════════════

/** “决”的上限（潜龙：你至多拥有 20 个“决”） */
export const JUE_CAP = 20

/** 潜龙阈值：达到后永久获得对应技能 */
export const QIANLONG_TIERS: ReadonlyArray<{ at: number; id: string; name: string }> = [
    { at: 1, id: 'caocao_jie_qingzheng', name: '清正' },
    { at: 5, id: 'caozhi_jie_jiushi', name: '酒诗' },
    { at: 10, id: 'caopi_jie_fangzhu', name: '放逐' },
    { at: 15, id: 'caomao_sp_juejin', name: '决进' },
]

/**
 * 按当前“决”数双向同步：达到阈值得技，跌破阈值失去（授予不是永久的）。
 * 幂等：状态一致时不做任何事。
 */
export function syncQianlongSkills(state: GameState, general: GeneralInstance): void {
    const marks = general.jueMarks ?? 0
    for (const tier of QIANLONG_TIERS) {
        const held = hasSkill(general, tier.id)
        if (marks >= tier.at) {
            if (held) continue
            general.acquiredSkills = [...new Set([...(general.acquiredSkills ?? []), tier.id])]
            // 酒诗③（曹髦版）：没有【成章】，翻面后固定从牌堆获得一张锦囊牌
            if (tier.id === 'caozhi_jie_jiushi') general.jiushiModified = true
            addLog(state, `【${getGeneralName(general)}】【潜龙】拥有${marks}个“决”，获得技能【${tier.name}】`)
        } else if (held) {
            general.acquiredSkills = (general.acquiredSkills ?? []).filter(id => id !== tier.id)
            if (tier.id === 'caozhi_jie_jiushi') general.jiushiModified = false
            addLog(state, `【${getGeneralName(general)}】【潜龙】“决”不足${tier.at}个，失去技能【${tier.name}】`)
        }
    }
}

/** 增减“决”（0..JUE_CAP），并结算阈值授予 */
export function addJue(
    state: GameState,
    general: GeneralInstance,
    n: number,
    reason: string,
): void {
    if (!general.alive || n <= 0) return
    if (!hasSkill(general, 'caomao_sp_qianlong')) return
    const before = general.jueMarks ?? 0
    if (before >= JUE_CAP) return
    general.jueMarks = Math.min(JUE_CAP, before + n)
    const gained = general.jueMarks - before
    if (gained <= 0) return
    addLog(state, `【${getGeneralName(general)}】【潜龙】${reason}，获得${gained}个“决”（共${general.jueMarks}个）`)
    syncQianlongSkills(state, general)
}

/** 角色拥有的牌 id（手牌 / 装备区），用于统计“获得牌”；判定区的牌不属于角色，不计入 */
function areaCardIds(general: GeneralInstance): Set<string> {
    const ids = new Set<string>(general.hand.map(c => c.id))
    for (const card of Object.values(general.equip)) if (card) ids.add(card.id)
    return ids
}

/** “获得牌”基线：动作前后比 id 差集（与典财 / 势陈群定品同一口径） */
const gainBaseline = new WeakMap<GameState, Map<number, Set<string>>>()

/**
 * ①1：获得牌后 +1。由 syncCardState（每个动作结算后）调用，
 * 覆盖摸牌 / 获得 / 判定区回手 / 装备替换等全部入口。
 * 一次动作里拿到多少张都只算「获得一次」，只 +1 个“决”。
 */
export function syncQianlongCardGains(state: GameState): void {
    // 场上没有潜龙就不必每题动作都拍一遍快照（与典财 / 定品同一做法）
    if (!state.generals.some(g => g.alive && hasSkill(g, 'caomao_sp_qianlong'))) {
        gainBaseline.delete(state)
        return
    }
    const cur = new Map<number, Set<string>>()
    state.generals.forEach((g, i) => cur.set(i, areaCardIds(g)))
    const prev = gainBaseline.get(state)
    gainBaseline.set(state, cur)
    if (!prev) return
    for (const [idx, ids] of cur) {
        const general = state.generals[idx]
        if (!general?.alive || !hasSkill(general, 'caomao_sp_qianlong')) continue
        const before = prev.get(idx)
        if (!before) continue
        let gained = 0
        for (const id of ids) if (!before.has(id)) gained++
        // 「获得牌后」是触发一次：一次拿到多张只 +1
        if (gained > 0) addJue(state, general, 1, `获得${gained}张牌`)
    }
}

/**
 * 一次独立的「摸牌/获得牌」事件完成后立刻记一次潜龙（多张只 +1），
 * 并把这次拿到的牌 id 写进基线，避免动作末的 syncQianlongCardGains 重复计数。
 * 同一次动作里出现多次独立获得（如跋扈摸1张 + 摸牌阶段摸2张）时各自 +1。
 */
export function noteQianlongGain(state: GameState, general: GeneralInstance, cards: Card[]): void {
    if (!general?.alive || cards.length === 0) return
    const idx = state.generals.indexOf(general)
    if (idx >= 0) {
        const baseline = gainBaseline.get(state)
        if (baseline) {
            const ids = baseline.get(idx) ?? new Set<string>()
            for (const c of cards) ids.add(c.id)
            baseline.set(idx, ids)
        }
    }
    addJue(state, general, 1, `获得${cards.length}张牌`)
}

/** 给“获得牌”统计打基线（开局手牌不算获得） */
export function initQianlongState(state: GameState, onlyIndex?: number): void {
    const baseline = gainBaseline.get(state) ?? new Map<number, Set<string>>()
    if (onlyIndex !== undefined) {
        baseline.set(onlyIndex, areaCardIds(state.generals[onlyIndex]))
        gainBaseline.set(state, baseline)
        return
    }
    const fresh = new Map<number, Set<string>>()
    state.generals.forEach((g, i) => fresh.set(i, areaCardIds(g)))
    gainBaseline.set(state, fresh)
}

/** 潜龙“获得牌”基线：跨线程/续局时随会话上下文携带，否则克隆体首动作会漏一次“获得牌”触发 */
export function exportQianlongBaseline(state: GameState): Array<[number, string[]]> {
    const baseline = gainBaseline.get(state)
    return baseline ? [...baseline].map(([idx, ids]) => [idx, [...ids]]) : []
}

export function importQianlongBaseline(state: GameState, entries: Array<[number, string[]]> | null | undefined): void {
    if (!entries || entries.length === 0) return
    gainBaseline.set(state, new Map(entries.map(([idx, ids]) => [idx, new Set(ids)])))
}

/**
 * ①2/3：受到伤害后 +2、造成伤害后 +3（一次多点伤害也只算一次伤害事件，不按点数倍增）
 */
export function maybeQianlongDamage(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    amount: number,
): void {
    if (amount <= 0) return
    if (target?.alive) addJue(state, target, 2, `受到${amount}点伤害`)
    if (attacker && attacker !== target && attacker.alive) {
        addJue(state, attacker, 3, `造成${amount}点伤害`)
    }
}

// ─────────────────────────────────────────────────────────────
// 决讨：失去任意个“决”，摸失去数量一半（向下取整）的牌
// ─────────────────────────────────────────────────────────────

/** 决讨：先询问要失去多少个“决”（出牌阶段限一次） */
const runJuetao: SkillHandler = (state, general) => {
    if (!hasSkill(general, 'caomao_sp_juetao')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const phaseKey = currentPhaseKey(state)
    if (general.caomaoSpJuetaoPhase === phaseKey) return { error: '【决讨】本出牌阶段已发动过' }
    const max = general.jueMarks ?? 0
    if (max <= 0) return { error: '没有“决”，不能发动' }
    general.caomaoSpJuetaoPhase = phaseKey
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_QIANLONG_JUE,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'caomao_sp_juetao', skillName: '决讨',
            description: `失去任意个“决”（至多${max}个），摸失去数量一半（向下取整）的牌`,
            caomao_sp_juetao_jueMax: max,
        },
    })
    addLog(state, `【${getGeneralName(general)}】【决讨】选择失去的“决”数（至多${max}个）`)
    return
}

registerSkillHandler('caomao_sp_juetao', runJuetao)

registerSkillResponse(ResponseType.SKILL_QIANLONG_JUE, 'caomao_sp_juetao', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const max = Math.max(0, (ctx.caomao_sp_juetao_jueMax as number) ?? 0)
    const amount = Number(data.amount)
    if (!Number.isFinite(amount) || amount < 1 || amount > max) {
        return { error: `请选择 1 到 ${max} 个“决”` }
    }
    state.pendingResponseQueue.shift()
    general.jueMarks = Math.max(0, (general.jueMarks ?? 0) - amount)
    // 技能不是永久授予：跌破阈值要收回
    syncQianlongSkills(state, general)
    const drawn = drawForGeneral(state, general, Math.floor(amount / 2))
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【决讨】失去${amount}个“决”（剩余${general.jueMarks}个），摸${drawn.length}张牌`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// SP曹髦 · 决进（限定技）
// ═════════════════════════════════════════════════════════════

const isJuejinCard = (card: Card): boolean =>
    card.name === BasicCardName.DODGE
    || card.name === BasicCardName.PEACH
    || card.name === BasicCardName.WINE

/** 决进：将牌堆、弃牌堆、场上、所有角色的【闪】【桃】【酒】移出游戏 */
const runJuejin: SkillHandler = (state, general) => {
    if (!hasSkill(general, 'caomao_sp_juejin')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    if (general.usedLimitedSkills.includes('caomao_sp_juejin')) return { error: '【决进】本局已发动过' }
    general.usedLimitedSkills.push('caomao_sp_juejin')
    let removed = 0
    const sweep = (pile: Card[]): void => {
        for (let i = pile.length - 1; i >= 0; i--) {
            if (!isJuejinCard(pile[i])) continue
            pile.splice(i, 1)
            removed++
        }
    }
    sweep(state.deck)
    const discardPileIds = new Set(getDiscardPileCards(state).map(c => c.id))
    for (let i = state.discard.length - 1; i >= 0; i--) {
        const card = state.discard[i]
        if (!discardPileIds.has(card.id) || !isJuejinCard(card)) continue
        state.discard.splice(i, 1)
        removed++
    }
    for (const g of state.generals) {
        sweep(g.hand)
        for (const slot of Object.values(EquipSlot)) {
            const card = g.equip[slot]
            if (!card || !isJuejinCard(card)) continue
            g.equip[slot] = undefined
            removed++
        }
        sweep(g.judgeZone)
        if (g.generalPile?.length) {
            const kept = g.generalPile.filter(c => !isJuejinCard(c))
            removed += g.generalPile.length - kept.length
            g.generalPile = kept
        }
    }
    addLog(state, `【${getGeneralName(general)}】发动【决进】，将${removed}张【闪】【桃】【酒】移出游戏`)
    return
}

registerSkillHandler('caomao_sp_juejin', runJuejin)

// ═════════════════════════════════════════════════════════════
// 放逐（界曹丕原生 / 曹髦潜龙获得）
// ═════════════════════════════════════════════════════════════

/** 放逐：受到伤害后，令一名其他角色二选一（X 为你的已损失体力值） */
export function maybeFangzhuAfterDamage(state: GameState, target: GeneralInstance): void {
    if (!target.alive || !hasSkill(target, 'caopi_jie_fangzhu')) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'caopi_jie_fangzhu')) return
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, target))
        .map(({ i }) => i)
    if (candidates.length === 0) return
    const lost = resolveSkillX(state, target, 'caopi_jie_fangzhu', 'x', fangzhuLostOf(target))
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: 'caopi_jie_fangzhu',
            skillName: '放逐',
            // 不写死张数：这条询问入队早于濒死判定，作答时 X 可能已被救援改小
            description: '令一名其他角色选择：摸X张牌并翻面 / 弃置X张牌并失去1点体力（X为你已损失的体力值）',
            caopi_jie_fangzhu_stage: 'owner',
            caopi_jie_fangzhu_lost: lost,
            candidateIndices: candidates,
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【放逐】`)
}

/** 第二段：把「你选哪一项」交给被放逐者本人（X 用作答时现算的值） */
function pushFangzhuChoice(
    state: GameState,
    owner: GeneralInstance,
    victimIndex: number,
    lost: number,
): void {
    const victim = state.generals[victimIndex]
    if (!victim) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: victimIndex,
        context: {
            skillId: 'caopi_jie_fangzhu',
            skillName: '放逐',
            description: `【${getGeneralName(owner)}】对你发动【放逐】：选择一项`,
            // 选项按目标牌数裁剪：牌不够 X 时不给「弃置 X 张牌」（见 fangzhu.ts）
            options: fangzhuChoiceOptions(victim, lost),
            caopi_jie_fangzhu_stage: 'choice',
            caopi_jie_fangzhu_lost: lost,
            caopi_jie_fangzhu_ownerIndex: indexOfGeneral(state, owner),
        },
    })
    addLog(state, `【${getGeneralName(owner)}】【放逐】选择【${getGeneralName(victim)}】`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caopi_jie_fangzhu', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const action = data.action as string | undefined
    // 兜底：伤害结算的 afterHp 入队后、回答之前已经阵亡的，不能再发动（handleDeath 也会撤掉这条询问）
    if (!general.alive) { state.pendingResponseQueue.shift(); return }
    if (ctx.caopi_jie_fangzhu_stage === 'choice') {
        // 被放逐的角色二选一：摸X张牌并翻面 / 弃X张牌并失去1点体力
        state.pendingResponseQueue.shift()
        const lost = Math.max(0, (ctx.caopi_jie_fangzhu_lost as number) ?? 0)
        const ownerIndex = (ctx.caopi_jie_fangzhu_ownerIndex as number) ?? -1
        const owner = state.generals[ownerIndex]
        if (action === 'discard' && fangzhuDiscardPlayable(general, lost)) {
            // 弃哪几张由玩家自己点（原先是引擎按价值自动代选）
            if (lost > 0) {
                pushFangzhuDiscardPick(state, general, lost, 'caopi_jie_fangzhu', '放逐')
                return
            }
            applyFangzhuDiscardIds(state, general, [])
            return
        }
        applyFangzhuDrawFlip(state, general, lost, deps.flipGeneral, owner ? getGeneralName(owner) : undefined)
        return
    }
    state.pendingResponseQueue.shift()
    if (action === 'decline' || action === undefined) return
    const candidates = (ctx.candidateIndices as number[]) ?? []
    if (candidates.length === 0) return
    // X 在作答时现算（见 fangzhu.ts）：入队时算的那份可能停在「还躺在 0 血、等桃」的瞬间
    const lost = resolveSkillX(state, general, 'caopi_jie_fangzhu', 'x', fangzhuLostOf(general))
    // 确认询问上已经点好目标（activation-preselect）：直接进二选一，不再追问一次目标
    const preset = [
        ...((data.targetIndices as number[] | undefined) ?? []),
        ...(typeof data.targetIndex === 'number' ? [data.targetIndex] : []),
    ].find((i) => candidates.includes(i))
    if (preset !== undefined) {
        pushFangzhuChoice(state, general, preset, lost)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'caopi_jie_fangzhu',
            skillName: '放逐',
            description: `选择一名其他角色，其选择：摸${lost}张牌并翻面 / 弃置${lost}张牌并失去1点体力`,
            candidateIndices: candidates,
            caopi_jie_fangzhu_lost: lost,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'caopi_jie_fangzhu', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const chosenIdx = data.targetIndex as number | undefined
    const candidates = (ctx.candidateIndices as number[]) ?? []
    if (chosenIdx === undefined || !candidates.includes(chosenIdx)) {
        return { error: '请选择一名其他角色' }
    }
    const victim = state.generals[chosenIdx]
    if (!victim?.alive) return { error: '目标已阵亡' }
    const lost = resolveSkillX(state, general, 'caopi_jie_fangzhu', 'x', fangzhuLostOf(general))
    state.pendingResponseQueue.shift()
    pushFangzhuChoice(state, general, chosenIdx, lost)
}) as ResponseHandler)

// 选项②「弃X张牌」：由被放逐者自己挑弃哪几张
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'caopi_jie_fangzhu_discard', ((
    state, general, pending, data,
) => resolveFangzhuDiscardPick(state, general, pending, data)) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 界曹丕 · 行殇
// ═════════════════════════════════════════════════════════════

const deadAreaCards = (dying: GeneralInstance): Card[] => {
    const cards: Card[] = [...dying.hand, ...dying.judgeZone]
    for (const card of Object.values(dying.equip)) if (card) cards.push(card)
    return cards
}

/** 行殇：其他角色死亡时，获得其所有牌 或 回复1点体力 */
export function maybeCaopiXingshangOnDeath(state: GameState, dying: GeneralInstance): void {
    const cardCount = deadAreaCards(dying).length
    for (const owner of state.generals) {
        if (!owner.alive || owner === dying) continue
        if (!hasSkill(owner, 'caopi_jie_xingshang')) continue
        const options = [
            ...(cardCount > 0
                ? [{ action: 'take', label: `获得其${cardCount}张牌` }]
                : []),
            { action: 'heal', label: '回复1点体力' },
        ]
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: 'caopi_jie_xingshang',
                skillName: '行殇',
                description: `【${getGeneralName(dying)}】阵亡：选择一项`,
                options,
                caopi_jie_xingshang_targetIndex: indexOfGeneral(state, dying),
                // 阵亡流程在询问排进队列后就把牌推进弃牌堆，这里记下 id 供结算时找回来
                caopi_jie_xingshang_cardIds: deadAreaCards(dying).map(c => c.id),
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【行殇】`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caopi_jie_xingshang', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const action = data.action as string | undefined
    if (action === 'heal') {
        recoverHp(state, general, 1)
        addLog(state, `【${getGeneralName(general)}】【行殇】回复1点体力（${general.hp}/${general.maxHp}）`)
        return
    }
    if (action !== 'take') return
    const dying = state.generals[(ctx.caopi_jie_xingshang_targetIndex as number) ?? -1]
    if (!dying) return
    const ids = (ctx.caopi_jie_xingshang_cardIds as string[] | undefined)
        ?? deadAreaCards(dying).map(c => c.id)
    const kept: Card[] = []
    for (const id of ids) {
        // 先看仍在阵亡者区域里的（询问发生在弃置之前的情形），
        // 再从弃牌堆里找（阵亡流程已经把牌推进弃牌堆的常见情形）
        const inHand = dying.hand.findIndex(c => c.id === id)
        if (inHand >= 0) { kept.push(dying.hand.splice(inHand, 1)[0]); continue }
        const slot = (Object.keys(dying.equip) as (keyof typeof dying.equip)[])
            .find(k => dying.equip[k]?.id === id)
        if (slot) { const card = dying.equip[slot]!; dying.equip[slot] = undefined; kept.push(card); continue }
        const jIdx = dying.judgeZone.findIndex(c => c.id === id)
        if (jIdx >= 0) { kept.push(dying.judgeZone.splice(jIdx, 1)[0]); continue }
        const dIdx = state.discard.findIndex(c => c.id === id)
        if (dIdx >= 0) kept.push(state.discard.splice(dIdx, 1)[0])
    }
    general.hand.push(...kept)
    addLog(state, `【${getGeneralName(general)}】【行殇】获得【${getGeneralName(dying)}】的${kept.length}张牌`
        + (kept.length > 0 ? `（${kept.map(c => cardFullName(c)).join('、')}）` : ''))
}) as ResponseHandler)

// 摸牌事件（drawForGeneral，覆盖绝大多数技能摸牌）：每次摸牌事件单独算一次「获得牌」
registerDrawGainedHook((state, general, _count, drawn) => {
    noteQianlongGain(state, general, drawn)
})

// 「扣血后」锚点：潜龙 10 → 放逐 20，与 damage.ts 原调用点顺序一致
registerDamageAftershock('afterHp', 10, ({ state, attacker, target, amount }) => {
    if (amount > 0) maybeQianlongDamage(state, attacker, target, amount)
})
registerDamageAftershock('afterHp', 20, ({ state, target, amount }) => {
    if (amount > 0 && target.alive) maybeFangzhuAfterDamage(state, target)
})
// 阵亡弃牌前（行殇之后）：行殇（界曹丕）获得其所有牌或回复1点体力
registerDeathBeforeDiscardHook(20, (state, dead) => maybeCaopiXingshangOnDeath(state, dead))