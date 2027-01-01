import { enterDiscardPile } from './card-loss-hooks'
/**
 * 界王基（wangji_jie）：奇制 / 进趋。
 *
 * - 奇制：使用牌指定目标后，令你与一名非目标角色依次弃置一张牌，然后各摸一张牌。
 * - 进趋：结束阶段，可选择一名本回合弃置过非伤害牌的其他角色，对其依次使用弃牌堆中
 *   本回合弃置的伤害牌；否则摸等同这些牌数张牌。
 *
 * 进趋要判断“谁弃置了什么”，而引擎的弃牌入口分散在 200+ 处，逐个挂标记不现实。
 * 这里改用手牌 + 装备区的前后差集：新进入本回合弃牌堆的牌，若某个角色的上一份快照
 * 里有它、当前快照没有，就记为那个角色弃置的（使用过的不算弃置）。判定在
 * syncCardState 里随其他基线一起跑，只在场上有界王基时启用。
 *
 * 依赖方向：与其它 brawl 技能文件一致，不 import index.ts / responses/*，
 * 需要“使用弃牌堆的牌”的能力由 index.ts 注入。
 */
import {
    BasicCardName, Card, CardCategory, GameState, GeneralInstance, ResponseType, TrickCardName,
} from 'sgsoffline-shared'
import { addLog, isSlashLikeCard } from '../game-state'
import { cardFullName } from '../card-utils'
import { drawCards } from '../deck'
import { getGeneralName } from '../generals'
import { pendingCtx, type PendingContext } from '../pending-context'
import { registerSkillOption, registerSkillResponse } from '../skill-registry'
import { clearCentralMark, detachCardFromHandOrEquip, getCentralCards, hasCardInHandOrEquip, hasSkill, indexOfGeneral, markCentralCard } from './base'
import { drawAfterLoss } from './shangshi-timing'

let useVirtualSlashImpl: (
    state: GameState, source: GeneralInstance, targetIndex: number,
    opts: { label?: string; noRange?: boolean; noLimit?: boolean },
) => { error: string } | void = () => {}
let handleTrickCardImpl: (
    state: GameState, general: GeneralInstance, card: Card, cardIdx: number,
    targets: GeneralInstance[], extra?: Record<string, unknown>,
) => unknown = () => {}
let advanceTurnImpl: (state: GameState) => void = () => {}

export function initWangjiJie(deps: {
    useVirtualSlash: (
        state: GameState, source: GeneralInstance, targetIndex: number,
        opts: { label?: string; noRange?: boolean; noLimit?: boolean },
    ) => { error: string } | void
    handleTrickCard: (
        state: GameState, general: GeneralInstance, card: Card, cardIdx: number,
        targets: GeneralInstance[], extra?: Record<string, unknown>,
    ) => unknown
    advanceTurnGuarded: (state: GameState) => void
}): void {
    useVirtualSlashImpl = deps.useVirtualSlash
    handleTrickCardImpl = deps.handleTrickCard
    advanceTurnImpl = deps.advanceTurnGuarded
}

/** 伤害牌：杀系 + 能直接造成伤害的普通锦囊 */
const DAMAGE_TRICKS = new Set<string>([
    TrickCardName.DUEL, TrickCardName.BARBARIANS, TrickCardName.ARROWS,
    TrickCardName.FIRE_ATTACK,
])

export function isDamageCardForJinqu(card: Card): boolean {
    return isSlashLikeCard(card) || DAMAGE_TRICKS.has(String(card.name))
}

// ────────────────────────────────────────────────────────────
// 弃置归属：给本回合新进弃牌堆的牌记上弃置者
// ────────────────────────────────────────────────────────────

const discardOwnerBaseline = new WeakMap<GameState, Map<number, Set<string>>>()

/** 界王基在场或界蔡文姬已有【曲终】时，逐个 sync 把“谁弃置了这张牌”补到 Card 上 */
export function syncWangjiJieDiscardOwners(state: GameState): void {
    const needed = state.generals.some((g) => g.alive
        && (hasSkill(g, 'wangji_jie_jinqu') || hasSkill(g, 'caiwenji_jie_qvzhong')))
    if (!needed) {
        discardOwnerBaseline.delete(state)
        return
    }
    const cur = new Map<number, Set<string>>()
    state.generals.forEach((g, i) => {
        const ids = new Set<string>(g.hand.map((c) => c.id))
        for (const card of Object.values(g.equip)) if (card) ids.add(card.id)
        cur.set(i, ids)
    })
    const prev = discardOwnerBaseline.get(state)
    discardOwnerBaseline.set(state, cur)
    if (!prev) return
    const turn = state.turnSerial ?? 0
    for (const card of getCentralCards(state)) {
        if (card.discardedByIndex !== undefined) continue
        if (card.usedTurnSerial === turn) continue
        for (const [idx, ids] of cur) {
            const before = prev.get(idx)
            if (!before || !before.has(card.id) || ids.has(card.id)) continue
            card.discardedByIndex = idx
            break
        }
    }
}

/** 本回合由该角色弃置的牌 */
function discardedBy(state: GameState, idx: number, turn: number): Card[] {
    return getCentralCards(state).filter((c) => c.centralTurn === turn && c.discardedByIndex === idx)
}

/** 本回合由该角色弃置、且尚未被使用的牌（进趋 / 曲终的候选用） */
export function cardsDiscardedByThisTurn(state: GameState, idx: number): Card[] {
    const turn = state.turnSerial ?? 0
    return discardedBy(state, idx, turn).filter((c) => c.usedTurnSerial !== turn)
}

// ────────────────────────────────────────────────────────────
// 奇制
// ────────────────────────────────────────────────────────────

/** 奇制（界）：使用牌指定目标后的询问（由 card-use 的目标结算钩子调用） */
export function triggerQizhiJie(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    if (!user.alive || !hasSkill(user, 'wangji_jie_qizhi')) return
    if (targets.length === 0) return
    // 发动者本人也要弃一张；若自己就是唯一的非目标角色，还要再弃一张（“你”与“非目标角色”各一次）
    if (!hasCardInHandOrEquip(user)) return
    const selfIdx = indexOfGeneral(state, user)
    const areaCardCount = (g: GeneralInstance) => g.hand.length
        + Object.values(g.equip).filter((c): c is Card => !!c).length
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && !targets.includes(g)
            && (g !== user || areaCardCount(g) >= 2))
        .map(({ i }) => i)
    if (candidates.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'wangji_jie_qizhi', skillName: '奇制',
            description: '令你与一名非目标角色依次弃置一张牌，然后各摸一张牌',
            targetSelectOnActivate: true, minTargets: 1, maxTargets: 1, targetCandidates: candidates,
            wangji_qizhi_jieCandidates: candidates,
        },
    })
    addLog(state, `【${getGeneralName(user)}】可发动【奇制】`)
}

/** 奇制：两步弃置走完后，双方各摸一张牌 */
function finishQizhiJie(state: GameState, general: GeneralInstance, partnerIdx: number): void {
    const partner = state.generals[partnerIdx]
    for (const g of [general, partner]) {
        if (!g?.alive) continue
        // 双方先各弃一张再各摸一张：弃牌后先给伤逝等时机询问，摸牌排在后面
        if (drawAfterLoss(state, g, 1, { mode: 'raw' })) continue
        const drawn = drawCards(state, 1)
        g.hand.push(...drawn)
    }
    addLog(state, `【${getGeneralName(general)}】【奇制】双方各弃置一张牌，然后各摸一张牌`)
}

/** 让某角色弃置一张牌（手牌或装备）；没有牌可弃时返回 false */
function askDiscardOne(
    state: GameState,
    general: GeneralInstance,
    skillId: string,
    description: string,
    extra: Record<string, unknown>,
): boolean {
    if (!hasCardInHandOrEquip(general)) return false
    const ids = [
        ...general.hand.map((c) => c.id),
        ...Object.values(general.equip).filter((c): c is Card => !!c).map((c) => c.id),
    ]
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId, skillName: '奇制', description, count: 1, mode: 'discard',
            candidateCardIds: ids, ...extra,
        },
    })
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wangji_jie_qizhi', (state, general, pending, data) => {
    const rawIdx = typeof data.targetIndex === 'number'
        ? data.targetIndex
        : Array.isArray(data.targetIndices) ? data.targetIndices[0] : undefined
    const candidates = ((pendingCtx(pending).wangji_qizhi_jieCandidates as number[] | undefined) ?? [])
    const partner = rawIdx === undefined ? undefined : state.generals[rawIdx]
    // 非目标角色可以是使用者自己（此时“你”与“非目标角色”各弃一张、各摸一张）
    if (rawIdx === undefined || !candidates.includes(rawIdx) || !partner?.alive) {
        return { error: '请选择一名非目标角色' }
    }
    state.pendingResponseQueue.shift()
    const partnerIdx = rawIdx
    const selfIdx = indexOfGeneral(state, general)
    general.wangji_jie_qizhi_partner = partnerIdx
    // 自己先弃；自己没有牌时直接轮到对方
    if (askDiscardOne(state, general, 'wangji_jie_qizhi_pick', '弃置一张牌',
        { wangji_jie_qizhi_partner: partnerIdx, wangji_jie_qizhi_owner: selfIdx })) return
    if (askDiscardOne(state, partner, 'wangji_jie_qizhi_opp', '弃置一张牌', { wangji_jie_qizhi_owner: selfIdx })) return
    finishQizhiJie(state, general, partnerIdx)
})

/** 自己弃完之后轮到对方 */
function afterSelfDiscard(state: GameState, general: GeneralInstance, ctx: PendingContext): void {
    const partnerIdx = ctx.wangji_jie_qizhi_partner as number | undefined
    const partner = partnerIdx === undefined ? undefined : state.generals[partnerIdx]
    if (!partner?.alive) return
    const owner = (ctx.wangji_jie_qizhi_owner as number | undefined) ?? indexOfGeneral(state, general)
    if (askDiscardOne(state, partner, 'wangji_jie_qizhi_opp', '弃置一张牌', { wangji_jie_qizhi_owner: owner })) return
    finishQizhiJie(state, general, partnerIdx!)
}

function makeQizhiDiscardHandler(self: boolean) {
    return (state: GameState, general: GeneralInstance, pending: any, data: any) => {
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        const id = (data?.cardIds?.[0] ?? data?.cardId) as string | undefined
        const card = id ? detachCardFromHandOrEquip(state, general, id) : undefined
        if (card && !('error' in card)) {
            enterDiscardPile(state, card)
            markCentralCard(state, card)
            addLog(state, `【${getGeneralName(general)}】【奇制】弃置${cardFullName(card)}`)
        }
        if (self) {
            afterSelfDiscard(state, general, ctx)
            return
        }
        // 对方弃完：回到王基，双方各摸一张牌
        const ownerIdx = (ctx.wangji_jie_qizhi_owner as number | undefined) ?? indexOfGeneral(state, general)
        const owner = state.generals[ownerIdx]
        if (owner) {
            finishQizhiJie(state, owner, indexOfGeneral(state, general))
            owner.wangji_jie_qizhi_partner = undefined
        }
    }
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'wangji_jie_qizhi_pick', makeQizhiDiscardHandler(true))
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'wangji_jie_qizhi_opp', makeQizhiDiscardHandler(false))

// ────────────────────────────────────────────────────────────
// 进趋
// ────────────────────────────────────────────────────────────

/** 本回合进入弃牌堆的伤害牌 */
function jinquDamageCards(state: GameState): Card[] {
    return getCentralCards(state).filter((c) => isDamageCardForJinqu(c))
}

/** 进趋：结束阶段的询问（由 turn-end-phase 调用） */
export function maybeWangjiJieJinquEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'wangji_jie_jinqu')) return
    const turn = state.turnSerial ?? 0
    const dmg = jinquDamageCards(state)
    if (dmg.length === 0) return
    const selfIdx = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx
            && discardedBy(state, i, turn).some((c) => !isDamageCardForJinqu(c)))
        .map(({ i }) => i)
    const options = candidates.length > 0
        ? [
            { action: 'use', label: `对其依次使用本回合弃置的${dmg.length}张伤害牌` },
            { action: 'draw', label: `摸${dmg.length}张牌` },
        ]
        : [{ action: 'draw', label: `摸${dmg.length}张牌` }]
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'wangji_jie_jinqu', skillName: '进趋',
            description: `本回合弃置了${dmg.length}张伤害牌：可对一名本回合弃置过非伤害牌的角色依次使用之，否则摸${dmg.length}张牌`,
            options,
            wangji_jinqu_candidates: candidates,
            wangji_jie_jinqu_count: dmg.length,
            endPhaseSkill: true,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【进趋】`)
}

/** 进趋：把本回合弃置的伤害牌依次用向目标 */
function useJinquDamageCards(state: GameState, general: GeneralInstance, targetIdx: number): void {
    const target = state.generals[targetIdx]
    if (!target?.alive) return
    const cards = jinquDamageCards(state)
    for (const card of cards) {
        const pos = state.discard.findIndex((c) => c.id === card.id)
        if (pos < 0) continue
        state.discard.splice(pos, 1)
        clearCentralMark(card)
        addLog(state, `【${getGeneralName(general)}】【进趋】使用弃牌堆中的${cardFullName(card)}`)
        if (isSlashLikeCard(card)) {
            useVirtualSlashImpl(state, general, targetIdx, { label: '【进趋】', noRange: true, noLimit: true })
            continue
        }
        if (card.category !== CardCategory.TRICK) continue
        const needTarget = card.name === TrickCardName.DUEL || card.name === TrickCardName.FIRE_ATTACK
        handleTrickCardImpl(state, general, { ...card }, -1,
            needTarget ? [target] : [], { __fromDiscard: true })
    }
}

registerSkillOption('wangji_jie_jinqu', (state, general, pending, action) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const count = (ctx.wangji_jie_jinqu_count as number) ?? 0
    if (action === 'use') {
        const cands = ((ctx.wangji_jinqu_candidates as number[]) ?? []).filter((i) => state.generals[i]?.alive)
        if (cands.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'wangji_jie_jinqu_target', skillName: '进趋',
                description: '选择一名本回合弃置过非伤害牌的角色，对其依次使用这些伤害牌',
                candidateIndices: cands,
            },
        })
        return
    }
    if (action === 'draw' && count > 0) {
        const drawn = drawCards(state, count)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【进趋】摸${drawn.length}张牌`)
    }
    advanceTurnImpl(state)
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'wangji_jie_jinqu_target', (state, general, pending, data) => {
    const idx = typeof data.targetIndex === 'number'
        ? data.targetIndex
        : Array.isArray(data.targetIndices) ? data.targetIndices[0] : undefined
    const target = idx === undefined ? undefined : state.generals[idx]
    if (!target?.alive) return { error: '请选择一名存活角色' }
    state.pendingResponseQueue.shift()
    useJinquDamageCards(state, general, idx!)
    // 牌的结算若有询问，这里会自行返回；队列已空时接回结束阶段
    advanceTurnImpl(state)
})
