/**
 * 刘繇（第三十三批，2026-12-16）。3 体力 · 群 · 男。
 *
 * 野破：每回合限一次，若已受伤角色数等于你的手牌数，你可以将至少一张牌当【桃】或【杀】使用。
 *   然后若仍等于，你可以再重铸另一牌名的任意张牌，以分配等量点伤害。
 * 狭局：出牌阶段，你可以令上一名使用回复牌的角色摸一张牌、上一名使用伤害牌的角色弃置至少一张牌。
 *   然后若二者手牌数大小关系未因此改变，你结束本回合、使用任意张弃置牌。
 *
 * 口径（本批与用户确认）：
 * - 野破的「重铸」＝标准重铸：弃置并摸一张牌，随后按重铸张数逐点分配等量伤害（每张 1 点）。
 * - 等量点伤害可分配给任意存活角色（含刘繇自己），每 1 点由刘繇任选一人承担。
 * - 「另一牌名」＝【桃】与【杀】中的另一个（先当【桃】用就重铸【杀】，反之亦然）。
 * - 狭局「大小关系未因此改变」＝令摸牌 / 弃牌前后，「回复牌使用者」与「伤害牌使用者」手牌数的
 *   >、=、< 三态相同。未改变时：刘繇先使用任意张被弃置的牌（逐张询问，可随时放弃），
 *   然后结束本回合（进弃牌阶段，与待劳同口径）。
 * - 回复牌＝【桃】/【桃园结义】及濒死时当【桃】用的【酒】；伤害牌＝杀类 /【决斗】/【南蛮入侵】/
 *   【万箭齐发】/【火攻】（记账在 card-use-tracker.ts）。
 * - 刘繇未附原画、用户未给体力势力，取官方口径 3 体力 · 群 · 男。
 */
import {
    BasicCardName, Card, CardCategory, GameState, GeneralInstance, ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { addLog, isSlashLikeCard } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { askPickCard } from './skill-primitives'
import { clearEquipSlot, hasSkill, indexOfGeneral, pushReplacedEquip, triggerXiaoji } from './base'
import { dealDamage, drawForGeneral, removeCardFromHandOrEquip, triggerNishou } from './damage'
import { registerCardUsedHook } from './card-used-hooks'
import { registerAutoExecute } from './auto-execute'

export interface LiuyaoSkillDeps {
    dispatchCardUse: typeof import('./card-play').dispatchCardUse
    handleBasicCard: typeof import('./card-play').handleBasicCard
    handleTrickCard: typeof import('./card-play-tricks').handleTrickCard
    slashTargetsInRange: typeof import('./card-play-tail').slashTargetsInRange
    trickTargetIndices: (state: GameState, general: GeneralInstance, name: TrickCardName) => number[]
    enterDiscardPhase: typeof import('../turn-manager').enterDiscardPhaseOrSkip
}

let deps: LiuyaoSkillDeps

export function initLiuyaoSkills(d: LiuyaoSkillDeps): void {
    deps = d
}

const YEPO = 'liuyao_yepo'
const XIAJU = 'liuyao_xiaju'
const ASK_YEPO_RECAST = 'liuyao_yepo_recast'
const ASK_YEPO_DAMAGE = 'liuyao_yepo_damage'
const ASK_XIAJU_DISCARD = 'liuyao_xiaju_discard'
const ASK_XIAJU_USE = 'liuyao_xiaju_use'
const ASK_XIAJU_USE_TARGET = 'liuyao_xiaju_use_target'

const ctxOf = (pending: unknown): Record<string, any> =>
    (pending as { context: Record<string, any> }).context

/** 已受伤角色数（存活且体力值小于体力上限） */
export function liuyaoWoundedCount(state: GameState): number {
    return state.generals.filter(g => g.alive && g.hp < g.maxHp).length
}

/** 【杀】按「杀类」认：普通杀、火杀、雷杀、冰杀、刺杀 */
const isSlashName = (card: Card): boolean => isSlashLikeCard(card)

const matchesOtherName = (card: Card, otherName: string): boolean =>
    otherName === BasicCardName.ATTACK ? isSlashName(card) : String(card.name) === otherName

// ─────────────────────────────────────────────────────────────
// 野破（每回合限一次）
// ─────────────────────────────────────────────────────────────

const runYepo: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, YEPO)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '【野破】只能在你的出牌阶段发动' }
    }
    if (general.skillsUsedThisTurn.includes(YEPO)) return { error: '本回合已发动过【野破】' }
    if (liuyaoWoundedCount(state) !== general.hand.length) {
        return { error: `【野破】：已受伤角色数（${liuyaoWoundedCount(state)}）须等于你的手牌数（${general.hand.length}）` }
    }
    const ids = [...new Set((data.cardIds ?? []).filter((id): id is string => typeof id === 'string'))]
    if (ids.length === 0) return { error: '【野破】：至少选择一张牌' }
    const targetIdx = (data.targetIndices ?? [])[0]
    const asSlash = targetIdx !== undefined
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (asSlash) {
        if (!target?.alive) return { error: '【野破】：目标无效' }
        if (target === general) return { error: '不能对自己使用【杀】' }
    } else if (general.hp >= general.maxHp) {
        return { error: '你已满血，不能使用【桃】' }
    }
    // 逐张移出（进弃牌堆）；中途出错回滚
    const paid: Card[] = []
    for (const id of ids) {
        const removed = removeCardFromHandOrEquip(state, general, id)
        if ('error' in removed) {
            for (const c of paid) {
                const at = state.discard.findIndex(d => d.id === c.id)
                if (at >= 0) state.discard.splice(at, 1)
                general.hand.push(c)
            }
            return { error: `【野破】：${removed.error}` }
        }
        paid.push(removed)
    }
    if (paid.length === 0) return { error: '【野破】：找不到所选的牌' }
    general.skillsUsedThisTurn.push(YEPO)
    const first = paid[0]
    const idx = indexOfGeneral(state, general)
    const vc: Card = {
        id: `liuyao_yepo_${state.turnSerial ?? 0}_${state.log.length}_${idx}`,
        suit: first.suit,
        value: first.value,
        category: CardCategory.BASIC,
        name: asSlash ? BasicCardName.ATTACK : BasicCardName.PEACH,
        nature: 'normal',
        virtual: true,
        liuyaoYepoMode: asSlash ? 'slash' : 'peach',
        liuyaoYepoOwnerIndex: idx,
    }
    addLog(state, `【${getGeneralName(general)}】【野破】将${paid.map(c => cardFullName(c)).join('、')}当【${asSlash ? '杀' : '桃'}】使用`)
    const outcome = deps.dispatchCardUse(state, general, vc, -1, asSlash ? [target!] : [general])
    if (outcome && 'error' in outcome) {
        // 使用未成立：退回次数与牌
        general.skillsUsedThisTurn = general.skillsUsedThisTurn.filter(id => id !== YEPO)
        for (const c of paid) {
            const at = state.discard.findIndex(d => d.id === c.id)
            if (at >= 0) state.discard.splice(at, 1)
            general.hand.push(c)
        }
        return outcome as { error: string }
    }
}
registerSkillHandler(YEPO, runYepo)

// 野破的牌结算完毕后：若已受伤角色数仍等于手牌数，询问重铸另一牌名的任意张牌。
// 【杀】在 dispatchCardUse 末尾会先触发一次钩子（此时 __ljPending > 0，还有目标未结算），
// 真正结算完由 notifySlashSettled 再触发；用 liuyaoYepoResolved 保证只处理一次。
registerCardUsedHook((state, _user, card) => {
    if (card.liuyaoYepoOwnerIndex === undefined || !card.liuyaoYepoMode) return
    const pendingTargets = (card as unknown as { __ljPending?: number }).__ljPending
    if (typeof pendingTargets === 'number' && pendingTargets > 0) return
    if (card.liuyaoYepoResolved) return
    card.liuyaoYepoResolved = true
    const owner = state.generals[card.liuyaoYepoOwnerIndex]
    if (!owner?.alive || !hasSkill(owner, YEPO)) return
    if (liuyaoWoundedCount(state) !== owner.hand.length) return
    const otherName = card.liuyaoYepoMode === 'peach' ? BasicCardName.ATTACK : BasicCardName.PEACH
    const cands = owner.hand.filter(c => matchesOtherName(c, otherName))
    if (cands.length === 0) return
    addLog(state, `【${getGeneralName(owner)}】【野破】已受伤角色数仍等于手牌数，可重铸${otherName === BasicCardName.ATTACK ? '【杀】' : '【桃】'}`)
    const isPeach = otherName === BasicCardName.PEACH
    askPickCard(state, owner, ASK_YEPO_RECAST, '野破',
        `重铸${isPeach ? '【桃】' : '【杀】'}（每张造成1点伤害，可分配；可放弃）`, {
            count: cands.length,
            candidateCardIds: cands.map(c => c.id),
            extra: { minCount: 1, liuyaoYepoOtherName: otherName, liuyaoYepoOwnerIndex: card.liuyaoYepoOwnerIndex },
        })
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_YEPO_RECAST, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = ctxOf(pending)
    const ownerIdx = ctx.liuyaoYepoOwnerIndex as number | undefined
    const owner = ownerIdx === undefined ? general : state.generals[ownerIdx]
    if (!owner?.alive) return
    if (String(data.action ?? '') === 'decline') return
    const otherName = String(ctx.liuyaoYepoOtherName ?? '')
    const need = Math.max(1, Math.min(Number(ctx.count ?? 1), owner.hand.length))
    const picked = [...new Set(((data.cardIds as string[] | undefined) ?? [])
        .filter((id): id is string => typeof id === 'string'))]
        .filter(id => owner.hand.some(c => c.id === id && matchesOtherName(c, otherName)))
    if (picked.length < need) {
        // 不满张数的半截响应：按已选数量尽量结算，但一张都没有就当放弃
        if (picked.length === 0) return
    }
    let n = 0
    for (const id of picked) {
        const removed = removeCardFromHandOrEquip(state, owner, id)
        if ('error' in removed) continue
        const drawn = drawForGeneral(state, owner, 1)
        owner.hand.push(...drawn)
        n += 1
    }
    if (n === 0) return
    addLog(state, `【${getGeneralName(owner)}】【野破】重铸${n}张牌，分配${n}点伤害`)
    owner.liuyaoYepoDamageLeft = n
    askYepoDamage(state, owner)
}) as ResponseHandler)

function askYepoDamage(state: GameState, owner: GeneralInstance): void {
    const left = owner.liuyaoYepoDamageLeft ?? 0
    if (!owner.alive || left <= 0) {
        owner.liuyaoYepoDamageLeft = undefined
        return
    }
    const candidates = state.generals.map((g, i) => (g.alive ? i : -1)).filter(i => i >= 0)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: ASK_YEPO_DAMAGE,
            skillName: '野破',
            description: `分配1点伤害（剩余 ${left} 点，可点「放弃」放弃剩余）`,
            candidateIndices: candidates,
            liuyaoYepoOwnerIndex: indexOfGeneral(state, owner),
        },
    })
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_YEPO_DAMAGE, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = ctxOf(pending)
    const ownerIdx = ctx.liuyaoYepoOwnerIndex as number | undefined
    const owner = ownerIdx === undefined ? general : state.generals[ownerIdx]
    if (!owner) return
    const left = owner.liuyaoYepoDamageLeft ?? 0
    if (!owner.alive || left <= 0) {
        owner.liuyaoYepoDamageLeft = undefined
        return
    }
    if (String(data.action ?? '') === 'decline') {
        addLog(state, `【${getGeneralName(owner)}】【野破】放弃剩余伤害`)
        owner.liuyaoYepoDamageLeft = undefined
        return
    }
    const targetIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target?.alive) {
        addLog(state, `【${getGeneralName(owner)}】【野破】目标无效，放弃剩余伤害`)
        owner.liuyaoYepoDamageLeft = undefined
        return
    }
    owner.liuyaoYepoDamageLeft = left - 1
    addLog(state, `【${getGeneralName(owner)}】【野破】对【${getGeneralName(target)}】分配1点伤害`)
    dealDamage(state, owner, target, 1)
    if ((owner.liuyaoYepoDamageLeft ?? 0) > 0) askYepoDamage(state, owner)
    else owner.liuyaoYepoDamageLeft = undefined
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 狭局（出牌阶段）
// ─────────────────────────────────────────────────────────────

const signOf = (n: number): number => (n > 0 ? 1 : n < 0 ? -1 : 0)

const handCount = (g: GeneralInstance): number => g.hand.length

const equipCardsOfGeneral = (g: GeneralInstance): Card[] =>
    Object.values(g.equip).filter((c): c is Card => !!c)

const runXiaju: SkillHandler = (state, general, _data) => {
    if (!hasSkill(general, XIAJU)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '【狭局】只能在你的出牌阶段发动' }
    }
    const healIdx = state.lastRecoverCardUserIndex
    const dmgIdx = state.lastDamageCardUserIndex
    const heal = healIdx === undefined ? undefined : state.generals[healIdx]
    const dmg = dmgIdx === undefined ? undefined : state.generals[dmgIdx]
    if (!heal?.alive) return { error: '【狭局】：还没有角色使用过回复牌' }
    if (!dmg?.alive) return { error: '【狭局】：还没有角色使用过伤害牌' }
    if (dmg.hand.length + equipCardsOfGeneral(dmg).length === 0) {
        return { error: '【狭局】：上一名使用伤害牌的角色没有牌可弃置' }
    }
    // 令回复牌使用者摸一张牌之前的大小关系
    const signBefore = signOf(handCount(heal) - handCount(dmg))
    const drawn = drawForGeneral(state, heal, 1)
    heal.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【狭局】令【${getGeneralName(heal)}】摸${drawn.length}张牌，令【${getGeneralName(dmg)}】弃置至少一张牌`)
    const cands = [...dmg.hand.map(c => c.id), ...equipCardsOfGeneral(dmg).map(c => c.id)]
    askPickCard(state, dmg, ASK_XIAJU_DISCARD, '狭局', '【狭局】：弃置至少一张牌', {
        count: cands.length,
        candidateCardIds: cands,
        extra: {
            minCount: 1,
            mandatory: true,
            allowEquip: true,
            liuyaoXiajuOwner: indexOfGeneral(state, general),
            liuyaoXiajuHeal: healIdx,
            liuyaoXiajuDmg: dmgIdx,
            liuyaoXiajuSign: signBefore,
        },
    })
}
registerSkillHandler(XIAJU, runXiaju)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_XIAJU_DISCARD, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = ctxOf(pending)
    const owner = ctx.liuyaoXiajuOwner === undefined ? undefined : state.generals[ctx.liuyaoXiajuOwner as number]
    const heal = ctx.liuyaoXiajuHeal === undefined ? undefined : state.generals[ctx.liuyaoXiajuHeal as number]
    const dmg = general
    const signBefore = Number(ctx.liuyaoXiajuSign ?? 0)
    if (!owner || !dmg) return
    const raw = [...new Set(((data.cardIds as string[] | undefined) ?? []))]
    const discarded: Card[] = []
    for (const id of raw) {
        const removed = removeCardFromHandOrEquip(state, dmg, id)
        if ('error' in removed) continue
        discarded.push(removed)
    }
    if (discarded.length > 0) {
        addLog(state, `【狭局】【${getGeneralName(dmg)}】弃置${discarded.map(c => cardFullName(c)).join('、')}`)
    }
    const signAfter = signOf(handCount(heal ?? dmg) - handCount(dmg))
    if (!owner.alive || !heal?.alive || discarded.length === 0 || signAfter !== signBefore) return
    addLog(state, `【${getGeneralName(owner)}】【狭局】二者手牌数大小关系未改变：使用弃置牌后结束本回合`)
    owner.liuyaoXiajuCardIds = discarded.map(c => c.id)
    askXiajuUseCard(state, owner)
}) as ResponseHandler)

/** 弃牌堆里仍可被狭局「使用」的牌：只挑刘繇真能用出去的（【闪】/【无懈】/延时锦囊/借刀不在此列） */
const XIAJU_INSTANT_TRICKS: ReadonlySet<string> = new Set<string>([
    TrickCardName.DISMANTLE, TrickCardName.STEAL, TrickCardName.DUEL, TrickCardName.FIRE_ATTACK,
    TrickCardName.DRAW_TWO, TrickCardName.PEACH_GARDEN, TrickCardName.HARVEST,
    TrickCardName.BARBARIANS, TrickCardName.ARROWS, TrickCardName.IRON_CHAIN,
])
const XIAJU_TARGET_TRICKS: ReadonlySet<string> = new Set<string>([
    TrickCardName.DISMANTLE, TrickCardName.STEAL, TrickCardName.DUEL, TrickCardName.FIRE_ATTACK,
])
const XIAJU_NO_TARGET_TRICKS: ReadonlySet<string> = new Set<string>([
    TrickCardName.DRAW_TWO, TrickCardName.PEACH_GARDEN, TrickCardName.HARVEST,
    TrickCardName.BARBARIANS, TrickCardName.ARROWS, TrickCardName.IRON_CHAIN,
])

function xiajuUsableCards(state: GameState, owner: GeneralInstance): Card[] {
    const ids = owner.liuyaoXiajuCardIds ?? []
    if (ids.length === 0) return []
    return state.discard.filter((c) => {
        if (!ids.includes(c.id)) return false
        if (c.category === CardCategory.EQUIPMENT) return !!c.equipSlot && !(owner.abolishedSlots ?? []).includes(c.equipSlot)
        if (c.category === CardCategory.BASIC) {
            if (isSlashName(c)) return deps.slashTargetsInRange(state, owner).length > 0
            if (c.name === BasicCardName.PEACH) return owner.hp < owner.maxHp
            if (c.name === BasicCardName.WINE) return true
            return false
        }
        if (!XIAJU_INSTANT_TRICKS.has(String(c.name))) return false
        if (XIAJU_TARGET_TRICKS.has(String(c.name))) {
            return deps.trickTargetIndices(state, owner, c.name as TrickCardName).length > 0
        }
        return XIAJU_NO_TARGET_TRICKS.has(String(c.name))
    })
}

function askXiajuUseCard(state: GameState, owner: GeneralInstance): void {
    const cands = xiajuUsableCards(state, owner)
    if (cands.length === 0 || !owner.alive) {
        finishXiajuTurn(state, owner)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: ASK_XIAJU_USE,
            skillName: '狭局',
            description: '使用弃置牌',
            options: [
                ...cands.map(c => ({ action: `use:${c.id}`, label: `使用${cardFullName(c)}` })),
                { action: 'done', label: '不再使用' },
            ],
            liuyaoXiajuOwner: indexOfGeneral(state, owner),
        },
    })
}

/** 结束本回合（进弃牌阶段，与待劳同口径） */
function finishXiajuTurn(state: GameState, owner: GeneralInstance): void {
    owner.liuyaoXiajuCardIds = undefined
    if (!owner.alive) return
    const ownerIdx = indexOfGeneral(state, owner)
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== ownerIdx) return
    if (state.pendingResponseQueue.length > 0) {
        // 刚用出的牌还在结算（例如【杀】的【闪】询问、锦囊的无懈窗口）：
        // 挂一个自动执行的收尾询问，等前面的询问全部结算完再结束本回合。
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: ownerIdx,
            context: { skillId: XIAJU_FINISH, autoExecute: true, liuyaoXiajuOwner: ownerIdx },
        })
        return
    }
    deps.enterDiscardPhase(state, owner)
}

const XIAJU_FINISH = 'liuyao_xiaju_finish'

registerAutoExecute(XIAJU_FINISH, (state, general, _pending, ctx) => {
    const rawCtx = ctx as unknown as Record<string, unknown>
    const ownerIdx = (rawCtx.liuyaoXiajuOwner as number | undefined) ?? indexOfGeneral(state, general)
    const owner = state.generals[ownerIdx]
    if (state.pendingResponseQueue.length > 0) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: ownerIdx,
            context: { skillId: XIAJU_FINISH, autoExecute: true, liuyaoXiajuOwner: ownerIdx },
        })
        return
    }
    if (owner?.alive && state.turnPhase === TurnPhase.ACTION && state.activeGeneralIndex === ownerIdx) {
        deps.enterDiscardPhase(state, owner)
    }
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_XIAJU_USE, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = ctxOf(pending)
    const ownerIdx = ctx.liuyaoXiajuOwner as number | undefined
    const owner = ownerIdx === undefined ? general : state.generals[ownerIdx]
    if (!owner?.alive) return
    const action = String(data.action ?? '')
    if (!action.startsWith('use:')) {
        finishXiajuTurn(state, owner)
        return
    }
    const id = action.slice(4)
    const ids = owner.liuyaoXiajuCardIds ?? []
    const at = state.discard.findIndex(c => c.id === id)
    if (at < 0 || !ids.includes(id)) {
        addLog(state, `【${getGeneralName(owner)}】【狭局】没有可使用的弃置牌，结束本回合`)
        finishXiajuTurn(state, owner)
        return
    }
    const card = state.discard[at]
    // 需要目标的牌先问目标：此时牌仍留在弃牌堆（选目标阶段不破坏弃牌堆，放弃时无需归还），
    // 选定目标后再取出使用（否则选目标阶段找不到这张牌）。
    const needsSlashEarly = card.category === CardCategory.BASIC && isSlashName(card)
    const needsTrickTargetEarly = card.category === CardCategory.TRICK && XIAJU_TARGET_TRICKS.has(String(card.name))
    const deferTake = needsSlashEarly || needsTrickTargetEarly
    if (!deferTake) state.discard.splice(at, 1)
    // 每张牌只能被「使用/放弃」一次，先从候选表移除，避免重复询问
    owner.liuyaoXiajuCardIds = ids.filter(x => x !== id)
    // 装备牌：直接置入装备区（原装备按替换规则进弃牌堆）
    if (card.category === CardCategory.EQUIPMENT && card.equipSlot) {
        const slot = card.equipSlot
        const old = owner.equip[slot]
        if (old) {
            clearEquipSlot(state, owner, slot, { byUse: true })
            pushReplacedEquip(state, old)
            triggerXiaoji(state, owner)
            triggerNishou(state, owner, old)
        }
        owner.equip[slot] = card
        addLog(state, `【${getGeneralName(owner)}】【狭局】使用弃牌堆中的${cardFullName(card)}`)
        askXiajuUseCard(state, owner)
        return
    }
    // 需要目标的牌（【杀】/单目标锦囊）：先问目标
    const needsSlash = card.category === CardCategory.BASIC && isSlashName(card)
    const needsTrickTarget = card.category === CardCategory.TRICK && XIAJU_TARGET_TRICKS.has(String(card.name))
    if (needsSlash || needsTrickTarget) {
        const cands = needsSlash
            ? deps.slashTargetsInRange(state, owner)
            : deps.trickTargetIndices(state, owner, card.name as TrickCardName)
        if (cands.length === 0) {
            addLog(state, `【${getGeneralName(owner)}】【狭局】${cardFullName(card)}没有合法目标，直接放弃`)
            askXiajuUseCard(state, owner)
            return
        }
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: ASK_XIAJU_USE_TARGET,
                skillName: '狭局',
                description: `为${cardFullName(card)}选择目标`,
                candidateIndices: cands,
                liuyaoXiajuCardId: card.id,
                liuyaoXiajuOwner: indexOfGeneral(state, owner),
            },
        })
        return
    }
    // 无需目标的牌：直接使用
    const outcome = card.category === CardCategory.BASIC
        ? deps.dispatchCardUse(state, owner, card, -1, [owner])
        : deps.handleTrickCard(state, owner, { ...card }, -1, [], { __fromDiscard: true })
    if (outcome && 'error' in outcome) {
        addLog(state, `【${getGeneralName(owner)}】【狭局】不能使用${cardFullName(card)}：${outcome.error}`)
        if (!state.discard.includes(card) && !state.discard.some(c => c.id === card.id)) state.discard.push(card)
    }
    askXiajuUseCard(state, owner)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_XIAJU_USE_TARGET, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = ctxOf(pending)
    const ownerIdx = ctx.liuyaoXiajuOwner as number | undefined
    const owner = ownerIdx === undefined ? general : state.generals[ownerIdx]
    const cardId = ctx.liuyaoXiajuCardId as string | undefined
    const at = cardId ? state.discard.findIndex(c => c.id === cardId) : -1
    if (!owner?.alive) return
    if (at < 0) {
        askXiajuUseCard(state, owner)
        return
    }
    const card = state.discard[at]
    const targetIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
    if (!target?.alive || String(data.action ?? '') === 'decline') {
        // 放弃这张牌：塞回「已放弃」——直接把它从候选表里抹掉，不再问
        owner.liuyaoXiajuCardIds = (owner.liuyaoXiajuCardIds ?? []).filter(x => x !== card.id)
        askXiajuUseCard(state, owner)
        return
    }
    state.discard.splice(at, 1)
    addLog(state, `【${getGeneralName(owner)}】【狭局】使用弃牌堆中的${cardFullName(card)}（目标【${getGeneralName(target)}】）`)
    const outcome = card.category === CardCategory.BASIC
        ? deps.dispatchCardUse(state, owner, card, -1, [target])
        : deps.handleTrickCard(state, owner, { ...card }, -1, [target], { __fromDiscard: true })
    if (outcome && 'error' in outcome) {
        addLog(state, `【${getGeneralName(owner)}】【狭局】不能使用${cardFullName(card)}：${outcome.error}`)
        if (!state.discard.some(c => c.id === card.id)) state.discard.push(card)
    }
    askXiajuUseCard(state, owner)
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 供 AI / 检查使用的小工具
// ─────────────────────────────────────────────────────────────

/** 野破当前是否满足发动条件（已受伤角色数 = 手牌数，且本回合未用过） */
export function liuyaoYepoReady(state: GameState, general: GeneralInstance): boolean {
    if (!hasSkill(general, YEPO)) return false
    if (general.skillsUsedThisTurn.includes(YEPO)) return false
    if (general.hand.length === 0) return false
    return liuyaoWoundedCount(state) === general.hand.length
}

/** 狭局当前是否可发动（有上一名回复/伤害牌使用者，且伤害牌使用者有牌可弃） */
export function liuyaoXiajuReady(state: GameState, general: GeneralInstance): boolean {
    if (!hasSkill(general, XIAJU)) return false
    const heal = state.lastRecoverCardUserIndex === undefined ? undefined : state.generals[state.lastRecoverCardUserIndex]
    const dmg = state.lastDamageCardUserIndex === undefined ? undefined : state.generals[state.lastDamageCardUserIndex]
    if (!heal?.alive || !dmg?.alive) return false
    return dmg.hand.length + equipCardsOfGeneral(dmg).length > 0
}

/** 方便 AI 报价时判断某张手牌当【杀】是否有合法目标 */
export function liuyaoYepoSlashTargets(state: GameState, general: GeneralInstance): number[] {
    return deps.slashTargetsInRange(state, general)
}