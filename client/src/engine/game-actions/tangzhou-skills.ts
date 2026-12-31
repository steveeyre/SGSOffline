/**
 * 唐周（群·4 体力·男），乱斗池。
 *
 * 泄机：锁定技，每回合结束后，你依次执行前两个可完全执行项：
 *   1. 明置你和一名其他角色所有手牌；
 *   2. 弃置所有【闪】；
 *   3. 获得或弃置一张明置的【杀】并对其所有者造成 1 点伤害；
 *   4. 执行一个额外回合。
 *
 * 依赖方向：只依赖 base / damage / pending 等下层，回合推进由 skill-packages 注入
 * `advanceTurnGuarded`，避免反向引用 index/skill-core。
 */
import {
    BasicCardName,
    Card,
    GameState,
    GeneralInstance,
    ResponseType,
} from 'sgsoffline-shared'
import { addLog, isSlashLikeCard } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { discardCardsOf, hasSkill, indexOfGeneral } from './base'
import { dealDamage } from './damage'

export const TANGZHOU_XIEJI = 'tangzhou_xieji'
export const ASK_XIEJI_REVEAL = 'tangzhou_xieji_reveal'
export const ASK_XIEJI_SLASH = 'tangzhou_xieji_slash'

let advanceTurnGuardedImpl: (state: GameState) => void = () => {}

export function initTangzhouSkills(deps: { advanceTurnGuarded: (state: GameState) => void }): void {
    advanceTurnGuardedImpl = deps.advanceTurnGuarded
}

// ─────────────────────────────────────────────────────────────
// 明置 / 手牌辅助
// ─────────────────────────────────────────────────────────────

function hiddenHandCards(general: GeneralInstance): Card[] {
    const revealed = new Set(general.revealedCardIds ?? [])
    return general.hand.filter(c => !revealed.has(c.id))
}

function revealAllHand(general: GeneralInstance): void {
    if (general.hand.length === 0) return
    const ids = new Set(general.revealedCardIds ?? [])
    for (const c of general.hand) ids.add(c.id)
    general.revealedCardIds = [...ids]
}

/** 第 1 项候选：至少有己方或目标的可明置手牌；否则“所有手牌”已全明置/无牌，视为不可完全执行。 */
function revealCandidates(state: GameState, owner: GeneralInstance): number[] {
    const selfIdx = indexOfGeneral(state, owner)
    const selfHidden = hiddenHandCards(owner).length > 0
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && (selfHidden || hiddenHandCards(g).length > 0))
        .map(({ i }) => i)
}

function allDodgeCards(state: GameState): Array<{ owner: GeneralInstance; cards: Card[] }> {
    const result: Array<{ owner: GeneralInstance; cards: Card[] }> = []
    for (const g of state.generals) {
        if (!g.alive) continue
        const cards = g.hand.filter(c => c.name === BasicCardName.DODGE)
        if (cards.length > 0) result.push({ owner: g, cards })
    }
    return result
}

function discardAllDodges(state: GameState): number {
    let total = 0
    for (const { owner, cards } of allDodgeCards(state)) {
        const ids = new Set(cards.map(c => c.id))
        owner.hand = owner.hand.filter(c => !ids.has(c.id))
        if (owner.revealedCardIds) {
            owner.revealedCardIds = owner.revealedCardIds.filter(id => !ids.has(id))
            if (owner.revealedCardIds.length === 0) owner.revealedCardIds = undefined
        }
        discardCardsOf(state, owner, cards)
        total += cards.length
    }
    return total
}

function revealedSlashCards(state: GameState): Array<{ ownerIdx: number; card: Card }> {
    const result: Array<{ ownerIdx: number; card: Card }> = []
    for (let i = 0; i < state.generals.length; i++) {
        const g = state.generals[i]
        if (!g.alive) continue
        const revealed = new Set(g.revealedCardIds ?? [])
        for (const c of g.hand) {
            if (revealed.has(c.id) && isSlashLikeCard(c)) result.push({ ownerIdx: i, card: c })
        }
    }
    return result
}

// ─────────────────────────────────────────────────────────────
// 泄机：依次执行前两个可完全执行项
// ─────────────────────────────────────────────────────────────

function finishXieji(general: GeneralInstance): void {
    general.tangzhouXiejiNextItem = undefined
    general.tangzhouXiejiExecuted = undefined
}

/**
 * 返回 true 表示已创建待响应询问、需要暂停回合推进；
 * 返回 false 表示本次触发已执行完（或已不足两项）。
 */
function runXiejiLoop(state: GameState, general: GeneralInstance): boolean {
    while (general.alive
        && (general.tangzhouXiejiExecuted ?? 0) < 2
        && (general.tangzhouXiejiNextItem ?? 0) < 4) {
        const item = general.tangzhouXiejiNextItem ?? 0
        if (item === 0) {
            const candidates = revealCandidates(state, general)
            if (candidates.length === 0) {
                general.tangzhouXiejiNextItem = 1
                continue
            }
            // 先记下后续扫描位置；完成选择后由响应处理器恢复并计入执行数
            general.tangzhouXiejiNextItem = 1
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: indexOfGeneral(state, general),
                context: {
                    skillId: ASK_XIEJI_REVEAL,
                    skillName: '泄机',
                    description: '明置你和一名其他角色所有手牌：选择另一名角色',
                    candidateIndices: candidates,
                    mandatory: true,
                },
            })
            return true
        }
        if (item === 1) {
            if (allDodgeCards(state).length === 0) {
                general.tangzhouXiejiNextItem = 2
                continue
            }
            general.tangzhouXiejiNextItem = 2
            const discarded = discardAllDodges(state)
            addLog(state, `【${getGeneralName(general)}】【泄机】第2项：弃置所有【闪】（共 ${discarded} 张）`)
            general.tangzhouXiejiExecuted = (general.tangzhouXiejiExecuted ?? 0) + 1
            continue
        }
        if (item === 2) {
            const slashes = revealedSlashCards(state)
            if (slashes.length === 0) {
                general.tangzhouXiejiNextItem = 3
                continue
            }
            general.tangzhouXiejiNextItem = 3
            const selfIdx = indexOfGeneral(state, general)
            const options: Array<{ action: string; label: string }> = []
            for (const { ownerIdx, card } of slashes) {
                const owner = state.generals[ownerIdx]
                if (!owner) continue
                const ownerName = getGeneralName(owner)
                if (ownerIdx !== selfIdx) {
                    options.push({
                        action: `gain|${ownerIdx}|${card.id}`,
                        label: `获得【${ownerName}】的${cardFullName(card)}，并对其造成1点伤害`,
                    })
                }
                options.push({
                    action: `discard|${ownerIdx}|${card.id}`,
                    label: `弃置【${ownerName}】的${cardFullName(card)}，对其造成1点伤害`,
                })
            }
            if (options.length === 0) {
                general.tangzhouXiejiNextItem = 3
                continue
            }
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: indexOfGeneral(state, general),
                context: {
                    skillId: ASK_XIEJI_SLASH,
                    skillName: '泄机',
                    description: '获得或弃置一张明置的【杀】，并对其所有者造成1点伤害',
                    options,
                    mandatory: true,
                },
            })
            return true
        }
        // item === 3：执行一个额外回合
        general.tangzhouXiejiNextItem = 4
        if (general.alive) {
            state.tangzhouXiejiExtraFor = indexOfGeneral(state, general)
            addLog(state, `【${getGeneralName(general)}】【泄机】第4项：执行一个额外回合`)
            general.tangzhouXiejiExecuted = (general.tangzhouXiejiExecuted ?? 0) + 1
        }
    }
    finishXieji(general)
    return false
}

/**
 * 每回合结束后由 turn-advance 调用。锁定技无需确认；
 * 若本轮已触发过（含恢复进入），直接跳过。
 */
export function maybeTangzhouXieji(state: GameState): boolean {
    const turn = state.turnSerial ?? 0
    for (const general of state.generals) {
        if (!general.alive || !hasSkill(general, TANGZHOU_XIEJI)) continue
        if (general.tangzhouXiejiLastTurn === turn) continue
        general.tangzhouXiejiLastTurn = turn
        general.tangzhouXiejiNextItem = 0
        general.tangzhouXiejiExecuted = 0
        return runXiejiLoop(state, general)
    }
    return false
}

// ─────────────────────────────────────────────────────────────
// 响应：第 1 项选择另一名角色
// ─────────────────────────────────────────────────────────────

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_XIEJI_REVEAL, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const candidates = (ctx.candidateIndices as number[] | undefined) ?? []
    const raw = data.targetIndex ?? (data.targetIndices as number[] | undefined)?.[0]
    const idx = Number(raw)
    if (raw === undefined || !Number.isInteger(idx) || !candidates.includes(idx) || !state.generals[idx]?.alive) {
        return { error: '请选择一名合法的其他角色' }
    }
    if (!hasSkill(general, TANGZHOU_XIEJI)) return { error: '你没有【泄机】' }
    state.pendingResponseQueue.shift()
    const target = state.generals[idx]
    revealAllHand(general)
    revealAllHand(target)
    addLog(state, `【${getGeneralName(general)}】【泄机】第1项：明置【${getGeneralName(general)}】与【${getGeneralName(target)}】的所有手牌`)
    general.tangzhouXiejiExecuted = (general.tangzhouXiejiExecuted ?? 0) + 1
    const paused = runXiejiLoop(state, general)
    if (!paused) advanceTurnGuardedImpl(state)
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 响应：第 3 项选择获得/弃置哪张明置【杀】
// ─────────────────────────────────────────────────────────────

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_XIEJI_SLASH, ((state, general, pending, data) => {
    const action = String(data.action ?? '')
    const parts = action.split('|')
    if (parts.length < 3) return { error: '请选择一项执行' }
    const mode = parts[0]
    const ownerIdx = Number(parts[1])
    const cardId = parts.slice(2).join('|')
    if ((mode !== 'gain' && mode !== 'discard') || !Number.isInteger(ownerIdx)) {
        return { error: '请选择一项执行' }
    }
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return { error: '目标角色无效' }
    const card = owner.hand.find(c => c.id === cardId)
    if (!card || !(owner.revealedCardIds ?? []).includes(card.id) || !isSlashLikeCard(card)) {
        return { error: '请选择一张明置的【杀】' }
    }
    const selfIdx = indexOfGeneral(state, general)
    if (mode === 'gain' && ownerIdx === selfIdx) return { error: '不能获得自己的牌' }
    if (!hasSkill(general, TANGZHOU_XIEJI)) return { error: '你没有【泄机】' }
    state.pendingResponseQueue.shift()

    const cardIdx = owner.hand.findIndex(c => c.id === card.id)
    owner.hand.splice(cardIdx, 1)
    if (owner.revealedCardIds) {
        owner.revealedCardIds = owner.revealedCardIds.filter(id => id !== card.id)
        if (owner.revealedCardIds.length === 0) owner.revealedCardIds = undefined
    }
    if (mode === 'gain') {
        general.hand.push(card)
        addLog(state, `【${getGeneralName(general)}】【泄机】第3项：获得【${getGeneralName(owner)}】的${cardFullName(card)}`)
    } else {
        discardCardsOf(state, owner, [card])
        addLog(state, `【${getGeneralName(general)}】【泄机】第3项：弃置【${getGeneralName(owner)}】的${cardFullName(card)}`)
    }
    if (owner.alive) dealDamage(state, general, owner, 1)
    general.tangzhouXiejiExecuted = (general.tangzhouXiejiExecuted ?? 0) + 1
    const paused = runXiejiLoop(state, general)
    if (!paused) advanceTurnGuardedImpl(state)
}) as ResponseHandler)
