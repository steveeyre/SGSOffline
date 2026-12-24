/**
 * 王元姬 · 识预 / 率俭。
 *
 * 识预：其他角色的回合开始时猜三项类别（基本/锦囊/装备 各有/无），该回合结束时结算——
 * 猜对的类别数 X 用于获得其 X 张牌（由王元姬盲选位置、看不到牌面）、猜错次数用于双方互相伤害，
 * 并挂上“防止本轮下一次伤害”。取牌询问在 TURN_END 阶段，结算完必须由注入的 advanceTurnGuarded 接回。
 *
 * 率俭：自己的回合开始 / 结束时各一次，选区域（手牌 / 装备）、选“牌数全场最多”的角色，
 * 弃置到不再多于其他人，再让一名角色摸牌（手牌区）或回复体力（装备区）。
 * 结束阶段的询问是三步链，最后一步必须由 index.ts 注入的 advanceTurnGuarded 接回收尾。
 */
import { Card, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog, getActiveGeneral } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { pendingCtx, type PendingContext } from '../pending-context'
import {
    cardKeepValue, detachCardFromHandOrEquip, equipCountOf, hasSkill, indexOfGeneral, recoverHp,
} from './base'
import { randomInt } from '../rng'
import { dealDamage, drawForGeneral, removeCardFromHandOrEquip } from './damage'

const CATEGORIES = ['basic', 'trick', 'equipment'] as const
const CATEGORY_LABELS: Record<string, string> = {
    basic: '基本牌', trick: '锦囊牌', equipment: '装备牌',
}

let advanceTurnGuardedImpl: (state: GameState) => void = () => {}
let continueFromPrepPhaseImpl: (state: GameState) => void = () => {}

export function initWangyuanjiSkills(deps: {
    advanceTurnGuarded: (state: GameState) => void
    continueFromPrepPhase: (state: GameState) => void
}): void {
    advanceTurnGuardedImpl = deps.advanceTurnGuarded
    continueFromPrepPhaseImpl = deps.continueFromPrepPhase
}

/** 询问链走完后接回原来的流程：准备阶段 → 判定阶段；结束阶段 → 回合收尾 */
function resumeAfterChain(state: GameState, ctx: PendingContext): void {
    if (state.pendingResponseQueue.length > 0) return
    if (ctx.endPhaseSkill) advanceTurnGuardedImpl(state)
    else if (ctx.prepSkill) continueFromPrepPhaseImpl(state)
}

// ─────────────────────────────────────────────────────────────
// 识预（王元姬）
// ─────────────────────────────────────────────────────────────

/** 本轮已发动次数：记在 `shiyuUsedCount`，换轮清零 */
function shiyuUsedThisRound(owner: GeneralInstance, state: GameState): number {
    return owner.shiyuUsedRound === (state.roundSerial ?? 0) ? (owner.shiyuUsedCount ?? 0) : 0
}

/** 本轮发动上限 = 1 + “均猜对”给出的额外次数 */
export function shiyuLimitThisRound(owner: GeneralInstance, state: GameState): number {
    const round = state.roundSerial ?? 0
    return 1 + (owner.shiyuBonusRound === round ? (owner.shiyuBonus ?? 0) : 0)
}

/** 其他角色的回合开始时：拥有【识预】的王元姬依次猜三项类别 */
export function maybeWangyuanjiShiyuTurnStart(state: GameState, active: GeneralInstance): void {
    if (!active.alive) return
    if (active.shiyuOwnerIndex !== undefined) return
    for (const owner of state.generals) {
        if (!owner.alive || owner === active || !hasSkill(owner, 'wangyuanji_shiyu')) continue
        if (shiyuUsedThisRound(owner, state) >= shiyuLimitThisRound(owner, state)) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: 'wangyuanji_shiyu_1',
                skillName: '识预',
                description: `猜测【${getGeneralName(active)}】本回合是否会使用基本牌`,
                options: [
                    { action: 'yes', label: '会使用基本牌' },
                    { action: 'no', label: '不会使用基本牌' },
                    { action: 'decline', label: '不发动【识预】' },
                ],
                wangyuanji_shiyu_targetIndex: indexOfGeneral(state, active),
                wangyuanji_shiyu_step: 0,
                wangyuanji_shiyu_guesses: [] as string[],
                prepSkill: true,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【识预】猜测【${getGeneralName(active)}】本回合使用的牌的类别`)
        return
    }
}

/** 三项猜测：同一套处理按 wangyuanji_shiyu_step 推进 */
const shiyuGuess: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const action = data.action as string | undefined
    state.pendingResponseQueue.shift()
    if (action === 'decline') {
        addLog(state, `【${getGeneralName(general)}】放弃发动【识预】`)
        resumeAfterChain(state, ctx)
        return
    }
    const step = (ctx.wangyuanji_shiyu_step as number) ?? 0
    const guesses: string[] = [...((ctx.wangyuanji_shiyu_guesses as string[]) ?? [])]
    const picked = action === 'yes' ? 'yes' : action === 'no' ? 'no' : undefined
    if (!picked) return
    guesses.push(picked)
    const targetIdx = ctx.wangyuanji_shiyu_targetIndex as number
    const target = state.generals[targetIdx]
    if (!target?.alive || !general.alive) return
    if (step + 1 < CATEGORIES.length) {
        const next = CATEGORIES[step + 1]
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: `wangyuanji_shiyu_${step + 2}`,
                skillName: '识预',
                description: `猜测【${getGeneralName(target)}】本回合是否会使用${CATEGORY_LABELS[next]}`,
                options: [
                    { action: 'yes', label: `会使用${CATEGORY_LABELS[next]}` },
                    { action: 'no', label: `不会使用${CATEGORY_LABELS[next]}` },
                ],
                wangyuanji_shiyu_targetIndex: targetIdx,
                wangyuanji_shiyu_step: step + 1,
                wangyuanji_shiyu_guesses: guesses,
                prepSkill: true,
            },
        })
        return
    }
    const round = state.roundSerial ?? 0
    target.shiyuOwnerIndex = indexOfGeneral(state, general)
    target.wangyuanji_shiyu_guesses = guesses
    target.shiyuMarkRound = round
    target.shiyuUsedCategories = []
    general.shiyuUsedRound = round
    general.shiyuUsedCount = shiyuUsedThisRound(general, state) + 1
    const guessText = CATEGORIES.map((c, i) => `${CATEGORY_LABELS[c]}${guesses[i] === 'yes' ? '有' : '无'}`).join('、')
    addLog(state, `【${getGeneralName(general)}】【识预】猜测【${getGeneralName(target)}】：${guessText}`)
    resumeAfterChain(state, ctx)
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wangyuanji_shiyu_1', shiyuGuess)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wangyuanji_shiyu_2', shiyuGuess)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wangyuanji_shiyu_3', shiyuGuess)

/** 打乱顺序：盲选时位置不应暗示牌的先后或价值 */
function shuffled<T>(items: T[]): T[] {
    const out = [...items]
    for (let i = out.length - 1; i > 0; i--) {
        const j = randomInt(i + 1)
        const tmp = out[i]
        out[i] = out[j]
        out[j] = tmp
    }
    return out
}

/** 识预：由王元姬盲选取牌（只看得到位置，看不到牌面） */
function pushShiyuPick(
    state: GameState,
    ownerIdx: number,
    victimIdx: number,
    correct: number,
    wrong: number,
    gained: number,
    blindIds: string[],
): void {
    const victim = state.generals[victimIdx]
    if (!victim) {
        finalizeShiyu(state, ownerIdx, victimIdx, correct, wrong, gained)
        return
    }
    const open = blindIds.filter(id => victim.hand.some(c => c.id === id))
    if (open.length === 0) {
        finalizeShiyu(state, ownerIdx, victimIdx, correct, wrong, gained)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: 'wangyuanji_shiyu_pick',
            skillName: '识预',
            description: `盲选获得【${getGeneralName(victim)}】的一张牌`
                + `（还需 ${Math.max(0, correct - gained)} 张，只看得到位置）`,
            options: open.map((_, i) => ({ action: `pick:${i}`, label: `第 ${i + 1} 张（未知）` })),
            wangyuanji_shiyu_ownerIndex: ownerIdx,
            wangyuanji_shiyu_victimIndex: victimIdx,
            wangyuanji_shiyu_correct: correct,
            wangyuanji_shiyu_wrong: wrong,
            wangyuanji_shiyu_gained: gained,
            wangyuanji_shiyu_blindIds: open,
            endPhaseSkill: true,
        },
    })
}

/** 取牌结束后的一次性结算：体力上限加成、防止伤害、互相伤害 */
function finalizeShiyu(
    state: GameState,
    ownerIdx: number,
    victimIdx: number,
    correct: number,
    wrong: number,
    gained: number,
): void {
    const owner = state.generals[ownerIdx]
    const victim = state.generals[victimIdx]
    // 上下文缺字段（或目标已不在场上）时直接放弃结算，不拿 undefined 去取武将名
    if (!owner?.alive || !victim) return
    const round = state.roundSerial ?? 0
    if (correct === CATEGORIES.length) {
        const prev = owner.shiyuBonusRound === round ? (owner.shiyuBonus ?? 0) : 0
        owner.shiyuBonusRound = round
        owner.shiyuBonus = prev + 1
    }
    // 先挂防止伤害，再结算互伤：卡面的顺序就是“获得牌并防止…然后…各造成伤害”
    if (victim?.alive) {
        victim.shiyuGuardOwner = ownerIdx
        victim.shiyuGuardRound = round
    }
    addLog(state, `【${getGeneralName(owner)}】【识预】猜对${correct}项、猜错${wrong}项：`
        + `获得【${getGeneralName(victim)}】${gained}张牌；防止其本轮下一次对${getGeneralName(owner)}的伤害`
        + `${correct === CATEGORIES.length ? '；本轮【识预】次数上限+1' : ''}`)
    if (wrong > 0 && victim?.alive && owner.alive) {
        dealDamage(state, victim, owner, wrong)
        if (owner.alive && victim.alive) dealDamage(state, owner, victim, wrong)
    }
}

/** 识预的盲选：每次取一张，取满猜对张数（或对方手牌取空）后结算 */
const shiyuPickCard: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const ownerIdx = ctx.wangyuanji_shiyu_ownerIndex ?? indexOfGeneral(state, general)
    const victimIdx = ctx.wangyuanji_shiyu_victimIndex ?? -1
    const correct = ctx.wangyuanji_shiyu_correct ?? 0
    const wrong = ctx.wangyuanji_shiyu_wrong ?? 0
    const gainedBefore = ctx.wangyuanji_shiyu_gained ?? 0
    const blind = [...(ctx.wangyuanji_shiyu_blindIds ?? [])]
    const owner = state.generals[ownerIdx]
    const victim = state.generals[victimIdx]
    const action = data.action as string | undefined
    let gained = gainedBefore
    const slot = action && action.startsWith('pick:') ? Number(action.slice(5)) : NaN
    const cardId = Number.isInteger(slot) ? blind[slot] : undefined
    if (cardId && owner?.alive && victim?.alive) {
        const removed = detachCardFromHandOrEquip(state, victim, cardId)
        if (!('error' in removed)) {
            owner.hand.push(removed)
            gained += 1
            addLog(state, `【${getGeneralName(owner)}】【识预】盲选取走【${getGeneralName(victim)}】的第${slot + 1}张牌`)
        }
    }
    const rest = blind.filter(id => victim?.hand.some(c => c.id === id))
    if (gained < correct && rest.length > 0) {
        pushShiyuPick(state, ownerIdx, victimIdx, correct, wrong, gained, rest)
        return
    }
    // 手牌取空但张数不够时，剩下的从装备区补（装备区本来就公开）
    if (gained < correct && victim?.alive) {
        for (const card of Object.values(victim.equip).filter((c): c is Card => !!c)) {
            if (gained >= correct) break
            const removed = detachCardFromHandOrEquip(state, victim, card.id)
            if ('error' in removed) continue
            owner.hand.push(removed)
            gained += 1
        }
    }
    finalizeShiyu(state, ownerIdx, victimIdx, correct, wrong, gained)
    resumeAfterChain(state, ctx)
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wangyuanji_shiyu_pick', shiyuPickCard)

/**
 * 回合结束时结算【识预】。
 * @returns true 表示压入了盲选询问（调用方不能推进回合）
 */
export function resolveWangyuanjiShiyuAtTurnEnd(state: GameState): boolean {
    const active = getActiveGeneral(state)
    if (!active) return false
    const ownerIdx = active.shiyuOwnerIndex
    if (ownerIdx === undefined) return false
    const guesses = active.wangyuanji_shiyu_guesses ?? []
    const used = active.shiyuUsedCategories ?? []
    active.shiyuOwnerIndex = undefined
    active.wangyuanji_shiyu_guesses = undefined
    active.shiyuMarkRound = undefined
    const owner = state.generals[ownerIdx]
    if (!owner?.alive || !hasSkill(owner, 'wangyuanji_shiyu')) return false
    if (guesses.length !== CATEGORIES.length) return false
    const actual = new Set(used)
    const correct = CATEGORIES.filter((c, i) => (guesses[i] === 'yes') === actual.has(c)).length
    const wrong = CATEGORIES.length - correct
    const victimIdx = indexOfGeneral(state, active)
    const handIds = shuffled(active.hand.map(c => c.id))
    if (correct > 0 && handIds.length > 0) {
        pushShiyuPick(state, ownerIdx, victimIdx, correct, wrong, 0, handIds)
        return true
    }
    finalizeShiyu(state, ownerIdx, victimIdx, correct, wrong, 0)
    return false
}

// ─────────────────────────────────────────────────────────────
// 率俭（王元姬）
// ─────────────────────────────────────────────────────────────

type ShuaijianArea = 'hand' | 'equip'

const areaCount = (g: GeneralInstance, area: ShuaijianArea): number =>
    area === 'hand' ? g.hand.length : equipCountOf(g)

/** 该区域内牌数为全场最多的角色（并列都算），下标数组 */
export function shuaijianCandidates(state: GameState, area: ShuaijianArea): number[] {
    const alive = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive)
    if (alive.length === 0) return []
    const max = Math.max(...alive.map(({ g }) => areaCount(g, area)))
    if (max <= 0) return []
    return alive.filter(({ g }) => areaCount(g, area) === max).map(({ i }) => i)
}

/** 率俭（王元姬）：回合开始时 / 结束时各一次，选择区域 */
export function maybeWangyuanjiShuaijian(
    state: GameState,
    general: GeneralInstance,
    timing: 'start' | 'end',
): boolean {
    if (!general.alive || !hasSkill(general, 'wangyuanji_shuaijian')) return false
    const stamp = timing === 'start' ? general.shuaijianStartTurn : general.shuaijianEndTurn
    if (stamp === state.turnSerial) return false
    const handCand = shuaijianCandidates(state, 'hand')
    const equipCand = shuaijianCandidates(state, 'equip')
    if (handCand.length === 0 && equipCand.length === 0) return false
    if (timing === 'start') general.shuaijianStartTurn = state.turnSerial
    else general.shuaijianEndTurn = state.turnSerial
    const options: { action: string; label: string }[] = []
    if (handCand.length > 0) {
        options.push({ action: 'hand', label: '手牌区：弃至不为最多，然后令一名角色摸等量张牌' })
    }
    if (equipCand.length > 0) {
        options.push({ action: 'equip', label: '装备区：弃至不为最多，然后令一名角色回复等量点体力' })
    }
    options.push({ action: 'decline', label: '不发动【率俭】' })
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'wangyuanji_shuaijian',
            skillName: '率俭',
            description: '选择要压缩的区域（牌数为全场最多的角色）',
            options,
            endPhaseSkill: timing === 'end',
            prepSkill: timing === 'start',
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【率俭】`)
    return true
}

const shuaijianChoose: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const action = data.action as string | undefined
    if (action !== 'hand' && action !== 'equip') {
        resumeAfterChain(state, ctx)
        return
    }
    const area: ShuaijianArea = action
    const candidates = shuaijianCandidates(state, area)
    if (candidates.length === 0) {
        resumeAfterChain(state, ctx)
        return
    }
    if (candidates.length === 1) {
        settleShuaijianChoose(state, general, area, candidates[0], !!ctx.endPhaseSkill, !!ctx.prepSkill)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'wangyuanji_shuaijian_target',
            skillName: '率俭',
            description: `选择${area === 'hand' ? '手牌' : '装备'}区牌数为全场最多的角色`,
            candidateIndices: candidates,
            wangyuanji_shuaijian_area: area,
            endPhaseSkill: !!ctx.endPhaseSkill,
            prepSkill: !!ctx.prepSkill,
        },
    })
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wangyuanji_shuaijian', shuaijianChoose)

const shuaijianTarget: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const area = (ctx.wangyuanji_shuaijian_area as ShuaijianArea) ?? 'hand'
    const candidates = shuaijianCandidates(state, area)
    const picked = (data.targetIndex as number | undefined)
        ?? (data.targetIndices as number[] | undefined)?.[0]
    state.pendingResponseQueue.shift()
    if (picked === undefined || !candidates.includes(picked)) {
        resumeAfterChain(state, ctx)
        return
    }
    settleShuaijianChoose(state, general, area, picked, !!ctx.endPhaseSkill, !!ctx.prepSkill)
}
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'wangyuanji_shuaijian_target', shuaijianTarget)

/** 目标确定后：弃置到不再多于其他人，然后询问受益者 */
function settleShuaijianChoose(
    state: GameState,
    general: GeneralInstance,
    area: ShuaijianArea,
    targetIdx: number,
    endPhase: boolean,
    prepPhase: boolean,
): void {
    const target = state.generals[targetIdx]
    if (!target?.alive) {
        resumeAfterChain(state, { endPhaseSkill: endPhase, prepSkill: prepPhase })
        return
    }
    const count = areaCount(target, area)
    const others = state.generals
        .filter(g => g.alive && g !== target)
        .map(g => areaCount(g, area))
    const othersMax = others.length > 0 ? Math.max(...others) : 0
    // 弃到不再严格多于其他人（并列最多即算“不为全场最多”）；原本就是并列最多则弃不动
    const need = count > othersMax ? count - othersMax : 0
    const discarded: Card[] = []
    if (need > 0) {
        const pool = area === 'hand'
            ? [...target.hand].sort((a, b) => cardKeepValue(a) - cardKeepValue(b)).map(c => c.id)
            : Object.values(target.equip).filter((c): c is Card => !!c).map(c => c.id)
        for (const id of pool) {
            if (discarded.length >= need) break
            const removed = removeCardFromHandOrEquip(state, target, id)
            if ('error' in removed) continue
            discarded.push(removed)
        }
    }
    addLog(state, `【${getGeneralName(general)}】【率俭】令【${getGeneralName(target)}】`
        + `${area === 'hand' ? '手牌' : '装备'}区弃置${discarded.length}张牌`
        + `${discarded.length > 0 ? `（${discarded.map(c => cardFullName(c)).join('、')}）` : ''}`)
    const aliveAll = state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive).map(({ i }) => i)
    if (discarded.length === 0 || aliveAll.length === 0) {
        resumeAfterChain(state, { endPhaseSkill: endPhase, prepSkill: prepPhase })
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: area === 'hand' ? 'wangyuanji_shuaijian_draw' : 'wangyuanji_shuaijian_heal',
            skillName: '率俭',
            description: area === 'hand'
                ? `令一名角色摸${discarded.length}张牌`
                : `令一名角色回复${discarded.length}点体力`,
            candidateIndices: aliveAll,
            wangyuanji_shuaijian_discardCount: discarded.length,
            endPhaseSkill: endPhase,
            prepSkill: prepPhase,
        },
    })
}

const shuaijianReward: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const count = (ctx.wangyuanji_shuaijian_discardCount as number) ?? 0
    const isDraw = ctx.skillId === 'wangyuanji_shuaijian_draw'
    const picked = (data.targetIndex as number | undefined)
        ?? (data.targetIndices as number[] | undefined)?.[0]
    state.pendingResponseQueue.shift()
    const target = picked === undefined ? undefined : state.generals[picked]
    if (!target?.alive || count <= 0) {
        resumeAfterChain(state, ctx)
        return
    }
    if (isDraw) {
        const drawn = drawForGeneral(state, target, count)
        target.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【率俭】令【${getGeneralName(target)}】摸${drawn.length}张牌`)
    } else {
        const healed = recoverHp(state, target, count)
        addLog(state, `【${getGeneralName(general)}】【率俭】令【${getGeneralName(target)}】回复${healed}点体力`)
    }
    resumeAfterChain(state, ctx)
}
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'wangyuanji_shuaijian_draw', shuaijianReward)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'wangyuanji_shuaijian_heal', shuaijianReward)

/** 回合收尾时统一调用：结算识预，然后询问率俭（返回 true 表示已压入询问） */
export function maybeWangyuanjiTurnEnd(state: GameState): boolean {
    // 识预的盲选询问要压住回合推进，由 shiyuPickCard 结算完再接回
    if (resolveWangyuanjiShiyuAtTurnEnd(state)) return true
    const active = getActiveGeneral(state)
    if (!active) return false
    if (state.pendingResponseQueue.length > 0) return false
    return maybeWangyuanjiShuaijian(state, active, 'end')
}
