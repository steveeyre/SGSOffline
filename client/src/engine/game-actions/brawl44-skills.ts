/**
 * 乱斗池第十六批（2026-12-08）：SP徐晃（长驱）/ 李傕郭汜（凶算）/ 曹彰（将驰，改版）。
 *
 * 作者口径（2026-12-08 修订）：
 * - 长驱：可选上家或下家；使用其中一张牌按该牌原本的用法结算（不统一当【杀】）；不限次数。
 * - 凶算：补上「可以使用一张【杀】」的入口；限定技要先评判价值再决定是否发动。
 * - 将驰：摸三张 / 使用一张【杀】二选一，交给选项询问；「两名角色」含自己时才给选项；
 *   每使用一张基本牌翻面一次（翻两次正好翻回来）。
 */
import {
    BasicCardName,
    Card,
    CardCategory,
    GameState,
    GeneralInstance,
    ResponseType,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillOption, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { hasSkill, indexOfGeneral } from './base'
import { registerCardUsedHook } from './card-used-hooks'

export const CHANGQU = 'xuhuang_sp_changqu'
export const XIONGSUAN = 'lijue_guosi_xiongsuan'
export const JIANGCHI = 'caozhang_jiangchi'
const XIONGSUAN_SLASH = `${XIONGSUAN}_slash`
const XIONGSUAN_DAMAGE = `${XIONGSUAN}_damage`
const JIANGCHI_MODE = `${JIANGCHI}_mode`
const CHANGQU_PICK = `${CHANGQU}_pick`
const CHANGQU_SIDE = `${CHANGQU}_side`

interface Brawl44Deps {
    askChooseTarget: (
        state: GameState,
        general: GeneralInstance,
        skillId: string,
        skillName: string,
        description: string,
        candidateIndices: number[],
        extra?: Record<string, unknown>,
    ) => void
    askPickCard: (
        state: GameState,
        general: GeneralInstance,
        skillId: string,
        skillName: string,
        description: string,
        opts?: { count?: number; candidateCardIds?: string[]; extra?: Record<string, unknown> },
    ) => void
    continueFromPrepPhase: (state: GameState, general: GeneralInstance) => void
    dealDamage: (
        state: GameState,
        attacker: GeneralInstance | null,
        target: GeneralInstance,
        amount: number,
        cardId?: string,
        opts?: Record<string, unknown>,
    ) => unknown
    drawForGeneral: (state: GameState, general: GeneralInstance, count: number) => Card[]
    flipGeneral: (state: GameState, general: GeneralInstance, reason: string) => void
    handleBasicCard: (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        handIdx: number,
        targets: GeneralInstance[],
    ) => { error: string } | void
    handleTrickCard: (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        cardIdx: number,
        targets: GeneralInstance[],
    ) => { error: string } | void
    slashTargetsInRange: (state: GameState, general: GeneralInstance) => number[]
}

let deps: Brawl44Deps

export function initBrawl44Skills(injected: Brawl44Deps): void {
    deps = injected
}

// ═════════════════════════════════════
// SP徐晃：长驱
// ═════════════════════════════════════

/** 能「对邻居使用」的牌：普通锦囊，以及【杀】；【闪】【桃】【酒】只能给自己用，不列入候选 */
const canBarrow = (card: Card): boolean =>
    card.category === CardCategory.TRICK || card.name === BasicCardName.ATTACK

registerCardUsedHook((state, user, card) => {
    if (!hasSkill(user, CHANGQU)) return
    if ((card as Card & { virtual?: boolean }).virtual) return
    if (user.changquBusy) return
    // 队列里已有长驱的询问时不重复入队（同一次结算里连续用牌不叠框）
    const queued = state.pendingResponseQueue.some(p =>
        String((p.context as Record<string, unknown> | undefined)?.skillId ?? '').startsWith(CHANGQU))
    if (queued) return
    const selfIdx = indexOfGeneral(state, user)
    const cands = state.generals
        .map((g, i) => (g.alive && i !== selfIdx && g.hand.length % 2 === 0 && g.hand.some(canBarrow) ? i : -1))
        .filter(i => i >= 0)
    if (cands.length === 0) return
    deps.askChooseTarget(state, user, CHANGQU, '长驱',
        '观看一名手牌数为偶数的角色的手牌，然后可以对其上家或下家使用其中一张牌', cands)
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, CHANGQU, ((state, general, pending, data) => {
    const ctx = (pending.context ?? {}) as Record<string, unknown>
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0] ?? ctx.targetIndex
    state.pendingResponseQueue.shift()
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!target?.alive) return
    const usable = target.hand.filter(canBarrow)
    addLog(state, `【${getGeneralName(general)}】【长驱】观看【${getGeneralName(target)}】的手牌：${target.hand.map(c => c.name).join('、') || '（无）'}`)
    if (usable.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【长驱】没有可以对其邻居使用的牌`)
        return
    }
    deps.askPickCard(state, general, CHANGQU_PICK, '长驱', '选择其中一张牌使用',
        { candidateCardIds: usable.map(c => c.id), extra: { changquOwnerIndex: targetIdx } })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, CHANGQU_PICK, ((state, general, pending, data) => {
    const ctx = (pending.context ?? {}) as Record<string, unknown>
    const ids = (((data.cardIds as string[] | undefined) ?? []) as string[])
        .concat(data.cardId ? [data.cardId as string] : [])
    state.pendingResponseQueue.shift()
    const ownerIdx = (ctx.changquOwnerIndex as number) ?? -1
    const owner = state.generals[ownerIdx]
    const picked = owner?.hand.find(c => c.id === ids[0])
    if (!owner?.alive || !picked) return
    // 上家 / 下家二选一（包含自己也没关系，仍要问）
    const upper = neighborIndex(state, ownerIdx, -1)
    const lower = neighborIndex(state, ownerIdx, +1)
    const sideCands = [upper, lower].filter((i, k, arr) => i >= 0 && arr.indexOf(i) === k)
    if (sideCands.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【长驱】没有可用的邻居`)
        return
    }
    deps.askChooseTarget(state, general, CHANGQU_SIDE, '长驱',
        `选择【${getGeneralName(owner)}】的上家或下家，对其使用这张牌`,
        sideCands, { changquCardId: picked.id, changquOwnerIndex: ownerIdx })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, CHANGQU_SIDE, ((state, general, pending, data) => {
    const ctx = (pending.context ?? {}) as Record<string, unknown>
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0] ?? ctx.targetIndex
    state.pendingResponseQueue.shift()
    const ownerIdx = (ctx.changquOwnerIndex as number) ?? -1
    const owner = state.generals[ownerIdx]
    const picked = owner?.hand.find(c => c.id === ctx.changquCardId)
    const side = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!owner?.alive || !picked || !side?.alive) return
    // 从原持有者手里取走，临时放进徐晃手牌，再按牌本身的用法结算
    owner.hand = owner.hand.filter(c => c.id !== picked.id)
    general.hand.push(picked)
    const handIdx = general.hand.indexOf(picked)
    general.changquBusy = true
    const used = picked.category === CardCategory.TRICK
        ? deps.handleTrickCard(state, general, picked, handIdx, [side])
        : deps.handleBasicCard(state, general, picked, handIdx, [side])
    general.changquBusy = false
    if (used && 'error' in used) {
        general.hand = general.hand.filter(c => c.id !== picked.id)
        owner.hand.push(picked)
        addLog(state, `【${getGeneralName(general)}】【长驱】这张牌对【${getGeneralName(side)}】不合法：${used.error}`)
        return
    }
    addLog(state, `【${getGeneralName(general)}】【长驱】将【${getGeneralName(owner)}】的${picked.name}对【${getGeneralName(side)}】使用`)
}) as ResponseHandler)

/** 取 targetIdx 的上家（dir=-1）或下家（dir=+1），跳过死亡角色 */
function neighborIndex(state: GameState, targetIdx: number, dir: -1 | 1): number {
    const n = state.generals.length
    for (let step = 1; step < n; step++) {
        const idx = (targetIdx + dir * step + n * 2) % n
        if (idx === targetIdx) break
        if (state.generals[idx]?.alive) return idx
    }
    return -1
}

// ═════════════════════════════════════
// 李傕郭汜：凶算（限定技）
// ═════════════════════════════════════

/**
 * 限定技的价值判断：只有「重置一个限定技确实有收益」或「1 点伤害能收掉残血」时才提出来；
 * 否则留着——一局只有一次，开局摸三张不值。
 */
function xiongsuanWorth(state: GameState, general: GeneralInstance): boolean {
    const others = state.generals.filter(g => g.alive && g !== general)
    if (others.some(g => g.usedLimitedSkills.length > 0)) return true
    if (others.some(g => g.hp <= 1)) return true
    return false
}

/** 准备阶段入口：返回 true 表示已排队 */
export function maybeLijueXiongsuan(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, XIONGSUAN)) return false
    if (general.usedLimitedSkills.includes(XIONGSUAN)) return false
    if (!xiongsuanWorth(state, general)) return false
    const cands = state.generals.map((g, i) => (g.alive ? i : -1)).filter(i => i >= 0)
    if (cands.length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: XIONGSUAN, skillName: '凶算',
            description: '摸三张牌并可以使用一张【杀】，然后对一名角色造成1点伤害并重置其一个限定技',
            candidateIndices: cands,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【凶算】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, XIONGSUAN, ((state, general, pending, data) => {
    const ctx = (pending.context ?? {}) as Record<string, unknown>
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0] ?? ctx.targetIndex
    state.pendingResponseQueue.shift()
    if (targetIdx === undefined || !state.generals[targetIdx]?.alive) {
        deps.continueFromPrepPhase(state, general)
        return
    }
    general.usedLimitedSkills.push(XIONGSUAN)
    const drawn = deps.drawForGeneral(state, general, 3)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【凶算】摸三张牌`)
    // 「可以使用一张【杀】」：手里有【杀】且存在合法目标才继续问
    const idx = general.hand.findIndex(c => c.name === BasicCardName.ATTACK)
    const slashCands = idx >= 0 ? deps.slashTargetsInRange(state, general) : []
    if (idx >= 0 && slashCands.length > 0) {
        deps.askChooseTarget(state, general, XIONGSUAN_SLASH, '凶算',
            '可以使用一张【杀】（不选则跳过）', slashCands, { xiongsuanCardId: general.hand[idx].id })
        return
    }
    xiongsuanAskDamage(state, general)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, XIONGSUAN_SLASH, ((state, general, pending, data) => {
    const ctx = (pending.context ?? {}) as Record<string, unknown>
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0] ?? ctx.targetIndex
    state.pendingResponseQueue.shift()
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (target?.alive) {
        const cardId = ctx.xiongsuanCardId as string | undefined
        const idx = general.hand.findIndex(c => c.id === cardId)
        if (idx >= 0) deps.handleBasicCard(state, general, general.hand[idx], idx, [target])
    }
    xiongsuanAskDamage(state, general)
}) as ResponseHandler)

/** 伤害与重置的目标另选（文本是「一名角色」） */
function xiongsuanAskDamage(state: GameState, general: GeneralInstance): void {
    const cands = state.generals.map((g, i) => (g.alive ? i : -1)).filter(i => i >= 0)
    if (cands.length === 0) {
        deps.continueFromPrepPhase(state, general)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: XIONGSUAN_DAMAGE, skillName: '凶算',
            description: '对一名角色造成1点伤害并重置其一个限定技',
            candidateIndices: cands,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, XIONGSUAN_DAMAGE, ((state, general, pending, data) => {
    const ctx = (pending.context ?? {}) as Record<string, unknown>
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0] ?? ctx.targetIndex
    state.pendingResponseQueue.shift()
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!target?.alive) {
        deps.continueFromPrepPhase(state, general)
        return
    }
    deps.dealDamage(state, general, target, 1)
    const spent = target.usedLimitedSkills
    if (spent.length > 0) {
        const reset = spent.shift()!
        addLog(state, `【${getGeneralName(general)}】【凶算】重置【${getGeneralName(target)}】的限定技（${reset}）`)
    }
    deps.continueFromPrepPhase(state, general)
}) as ResponseHandler)

// ═════════════════════════════════════
// 曹彰：将驰（改版）
// ═════════════════════════════════════

/** 准备阶段入口：返回 true 表示已排队（第一名角色，可含自己） */
export function maybeCaozhangJiangchi(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, JIANGCHI)) return false
    const cands = state.generals.map((g, i) => (g.alive ? i : -1)).filter(i => i >= 0)
    if (cands.length < 2) return false
    deps.askChooseTarget(state, general, `${JIANGCHI}_first`, '将驰',
        '选择第一名角色（这两名角色本回合每次使用基本牌后翻面）', cands)
    addLog(state, `【${getGeneralName(general)}】可发动【将驰】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${JIANGCHI}_first`, ((state, general, pending, data) => {
    const ctx = (pending.context ?? {}) as Record<string, unknown>
    const firstIdx = ((data.targetIndices as number[] | undefined) ?? [])[0] ?? ctx.targetIndex
    state.pendingResponseQueue.shift()
    if (firstIdx === undefined || !state.generals[firstIdx]?.alive) {
        deps.continueFromPrepPhase(state, general)
        return
    }
    const rest = state.generals.map((g, i) => (g.alive && i !== firstIdx ? i : -1)).filter(i => i >= 0)
    deps.askChooseTarget(state, general, `${JIANGCHI}_second`, '将驰',
        '选择第二名角色', rest, { jiangchiFirstIndex: firstIdx })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${JIANGCHI}_second`, ((state, general, pending, data) => {
    const ctx = (pending.context ?? {}) as Record<string, unknown>
    const secondIdx = ((data.targetIndices as number[] | undefined) ?? [])[0] ?? ctx.targetIndex
    const firstIdx = (ctx.jiangchiFirstIndex as number) ?? -1
    state.pendingResponseQueue.shift()
    const first = state.generals[firstIdx]
    const second = secondIdx !== undefined ? state.generals[secondIdx] : undefined
    if (!first?.alive || !second?.alive) {
        deps.continueFromPrepPhase(state, general)
        return
    }
    const selfIdx = indexOfGeneral(state, general)
    first.caozhangJiangchiTurn = state.turnSerial
    second.caozhangJiangchiTurn = state.turnSerial
    addLog(state, `【${getGeneralName(general)}】【将驰】令【${getGeneralName(first)}】与【${getGeneralName(second)}】本回合每次使用基本牌后翻面`)
    if (firstIdx !== selfIdx && secondIdx !== selfIdx) {
        deps.continueFromPrepPhase(state, general)
        return
    }
    const hasSlash = general.hand.some(c => c.name === BasicCardName.ATTACK)
        && deps.slashTargetsInRange(state, general).length > 0
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: JIANGCHI_MODE, skillName: '将驰',
            description: '摸三张牌，或使用一张【杀】',
            options: [
                { action: 'draw', label: '摸三张牌' },
                ...(hasSlash ? [{ action: 'slash', label: '使用一张【杀】' }] : []),
            ],
            // 价值判断：手里有【杀】且目标可打时优先「使用【杀】」（先翻一次，
            // 出牌阶段再用一张基本牌就翻回来），否则摸三张
            aiPrefer: hasSlash ? 'slash' : 'draw',
        },
    })
}) as ResponseHandler)

registerSkillOption(JIANGCHI_MODE, (state, general, pending, action) => {
    state.pendingResponseQueue.shift()
    if (action === 'slash') {
        const idx = general.hand.findIndex(c => c.name === BasicCardName.ATTACK)
        const cands = deps.slashTargetsInRange(state, general)
        if (idx >= 0 && cands.length > 0) {
            // 目标交给玩家挑，不替人决定打谁
            deps.askChooseTarget(state, general, `${JIANGCHI}_slash`, '将驰',
                '选择【杀】的目标', cands, { jiangchiSlashCardId: general.hand[idx].id })
            return
        }
    }
    const drawn = deps.drawForGeneral(state, general, 3)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【将驰】摸三张牌`)
    deps.continueFromPrepPhase(state, general)
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${JIANGCHI}_slash`, ((state, general, pending, data) => {
    const ctx = (pending.context ?? {}) as Record<string, unknown>
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0] ?? ctx.targetIndex
    state.pendingResponseQueue.shift()
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    const cardId = ctx.jiangchiSlashCardId as string | undefined
    const idx = cardId ? general.hand.findIndex(c => c.id === cardId) : -1
    if (target?.alive && idx >= 0) {
        const r = deps.handleBasicCard(state, general, general.hand[idx], idx, [target])
        if (r && 'error' in r) {
            addLog(state, `【${getGeneralName(general)}】【将驰】使用【杀】失败：${r.error}`)
        } else {
            addLog(state, `【${getGeneralName(general)}】【将驰】使用一张【杀】`)
        }
    }
    deps.continueFromPrepPhase(state, general)
}) as ResponseHandler)

/** 每次使用基本牌都翻面（翻两次正好回到正面） */
registerCardUsedHook((state, user, card) => {
    if (user.caozhangJiangchiTurn === undefined) return
    if (user.caozhangJiangchiTurn !== state.turnSerial) return
    if (card.category !== CardCategory.BASIC) return
    addLog(state, `【${getGeneralName(user)}】【将驰】使用基本牌后翻面`)
    deps.flipGeneral(state, user, '将驰')
})
