import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能实现：朱绩。
 *
 * 竭逐（每回合限一次）：把手牌弃置到「全场唯一的手牌数」中最接近当前值的那个
 * （即场上没有其他角色持有该手牌数），然后视为使用一张可指定至多 X 名目标
 * （X = 以此法弃置的牌数）、无距离限制的普通【杀】。此【杀】结算完毕后，若
 * 目标数恰好为 X 且对所有目标都造成过伤害，再把牌摸到当时最接近的唯一值。
 * 多目标【杀】复用覆阵那条 `useVirtualSlashMulti`；伤害记账走 `jiezhuDamaged`。
 * 弃置哪几张由玩家在 `SKILL_PICK_CARD('zhuji_jiezhu')` 窗口里自己选（数量固定为到最近唯一值的张数）。
 *
 * 还施（使命技）：
 *   ① 你每回合使用的第一张【杀】伤害 +1（`noteHuanshiSlash` 打标记，伤害钩子加值）；
 *   ② 非濒死时不能使用【酒】（在【酒】的使用分支里拦截）；
 *   ③ 出牌阶段可以重铸【酒】（主动技 `zhuji_huanshi`）。
 *   使命成功：造成或受到伤害后，若本次伤害值等于你的体力值 → 失去【还施】并获得【兼虑】，
 *   判定在 `maybeHuanshiMission` 里，接入伤害结算。
 *
 * 兼虑：一次性弃置至少 X 张牌时（X = 已触发次数 + 1），可对一名其他角色造成 1 点伤害；
 * 若其因此进入濒死 / 死亡，选择重置计数或再对一名其他角色造成 1 点伤害。
 * 触发点接在弃牌阶段与竭逐的弃牌上（目前覆盖引擎里「一次性弃置」的两处主路径）。
 */
import { BasicCardName, Card, GameState, GeneralInstance, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillResponse, registerSkillHandler, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { skillPendingCtx } from '../pending-context'
import { askChooseTarget, dealDamage, drawForGeneral } from './damage';
import { registerDamageHook } from './damage-hook-registry';
import { registerDamageAftershock } from './damage-aftershock'
import {
    discardCardsOf, findCardAnywhere, hasSkill, indexOfGeneral, registerDiscardBatchHook, virtualCardRegistry,
} from './base'

export interface ZhujiSkillDeps {
    /** 多目标虚拟【杀】：目标列表整体交给【杀】的统一结算 */
    useVirtualSlashMulti: (
        state: GameState,
        source: GeneralInstance,
        targetIndices: number[],
        opts?: {
            label?: string
            nature?: 'normal' | 'fire' | 'thunder'
            onCreated?: (card: Card) => void
        },
    ) => { error: string } | void
}

let deps: ZhujiSkillDeps
export function initZhujiSkills(d: ZhujiSkillDeps): void {
    deps = d
    // 兼虑：挂在统一弃牌原语上，任何「一次性弃置」都会回调
    registerDiscardBatchHook((state, general, count) => maybeJianlvDiscard(state, general, count))
    // 还施①：本回合第一张【杀】伤害 +1
    registerDamageHook(huanshiDamageBonus)
}

// ─────────────────────────────────────────────────────────────
// 竭逐
// ─────────────────────────────────────────────────────────────

/** 「全场唯一的手牌数」里最接近当前手牌数的那一个（只往下取，弃置不能反而摸牌） */
export function nearestUniqueHandCount(state: GameState, general: GeneralInstance): number {
    const selfIdx = indexOfGeneral(state, general)
    const others = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx)
        .map(({ g }) => g.hand.length)
    const current = general.hand.length
    for (let v = current; v >= 0; v--) {
        if (!others.includes(v)) {
            // 只需判定「其他角色没有这个手牌数」：自己此时就是这个值也算唯一
            return v
        }
    }
    return 0
}

/** 竭逐的「摸至」分支：往上找最近的一个全场唯一手牌数 */
export function nearestUniqueHandCountAbove(state: GameState, general: GeneralInstance): number {
    const selfIdx = indexOfGeneral(state, general)
    const others = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx)
        .map(({ g }) => g.hand.length)
    const current = general.hand.length
    const cap = Math.max(current + 1, ...others.map(n => n + 1))
    for (let v = current + 1; v <= cap; v++) {
        if (!others.includes(v)) return v
    }
    return cap
}

/** 竭逐：主动技入口（把牌弃到最近唯一值，然后视为使用一张多目标【杀】） */
const runJiezhu: SkillHandler = (state, general) => {
    if (!hasSkill(general, 'zhuji_jiezhu')) return { error: '你没有此技能' }
    if (general.jiezhuTurn === state.turnSerial) return { error: '本回合已发动过【竭逐】' }
    const target = nearestUniqueHandCount(state, general)
    const count = general.hand.length - target
    if (count <= 0) return { error: '手牌数已是全场唯一，无需弃置' }
    general.jiezhuTurn = state.turnSerial
    // 弃哪几张由玩家自己选（手牌选择面板），数量固定为「到最近唯一值」的张数
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'zhuji_jiezhu',
            skillName: '竭逐',
            description: `弃置 ${count} 张手牌（手牌数将变为 ${target}，即为全场唯一值）`,
            count,
            zhuji_jiezhu_x: count,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhuji_jiezhu', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'zhuji_jiezhu')
    const count = Math.max(0, ctx.count ?? 0)
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    if (ids.length !== count) return { error: `须弃置 ${count} 张手牌` }
    const cards: Card[] = []
    for (const id of ids) {
        const i = general.hand.findIndex(c => c.id === id)
        if (i === -1) return { error: '手牌中没有此牌' }
        cards.push(general.hand.splice(i, 1)[0])
    }
    state.pendingResponseQueue.shift()
    // 统一弃牌原语：进入弃牌堆 + 触发「一次性弃置」类技能（兼虑）
    discardCardsOf(state, general, cards)
    addLog(state, `【${getGeneralName(general)}】【竭逐】弃置${cards.length}张牌，手牌数变为${general.hand.length}`)
    const X = cards.length
    if (!general.alive || X <= 0) return
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, general))
        .map(({ i }) => i)
    if (candidates.length === 0) return
    askChooseTarget(state, general, 'zhuji_jiezhu_target', '竭逐',
        `选择【杀】的目标（至多${X}名，无距离限制）`, candidates,
        { multi: true, maxPicks: Math.min(X, candidates.length), mandatory: true, zhuji_jiezhu_x: X })
}) as ResponseHandler)
registerSkillHandler('zhuji_jiezhu', runJiezhu)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhuji_jiezhu_target', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, 'zhuji_jiezhu')
    const candidates = ctx.candidateIndices ?? []
    const X = ctx.zhuji_jiezhu_x ?? 0
    const raw = (data.targetIndices as number[] | undefined)
        ?? (data.targetIndex !== undefined ? [data.targetIndex as number] : [])
    const picks = [...new Set(raw)].filter(i => candidates.includes(i)).slice(0, Math.max(1, X))
    if (picks.length === 0) return { error: '请至少选择一名目标' }
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const res = deps.useVirtualSlashMulti(state, general, picks, {
        label: '（竭逐）',
        onCreated: (card) => {
            card.jiezhuOwnerIndex = indexOfGeneral(state, general)
            card.jiezhuTargets = picks
            card.jiezhuDamaged = []
            card.jiezhuX = X
        },
    })
    if (res && res.error) addLog(state, `【${getGeneralName(general)}】【竭逐】的【杀】未能使用：${res.error}`)
}) as ResponseHandler)

/** 竭逐：此【杀】全部目标结算完毕后的收尾（由 index.ts 的结算收尾钩子调用） */
export function maybeJiezhuResolved(state: GameState, card: Card | undefined): void {
    if (!card || card.jiezhuOwnerIndex === undefined) return
    const ownerIdx = card.jiezhuOwnerIndex
    const targets = card.jiezhuTargets ?? []
    const damaged = card.jiezhuDamaged ?? []
    const X = card.jiezhuX ?? 0
    delete card.jiezhuOwnerIndex
    delete card.jiezhuTargets
    delete card.jiezhuDamaged
    delete card.jiezhuX
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    if (targets.length !== X) return
    if (!targets.every(i => damaged.includes(i))) return
    const to = nearestUniqueHandCountAbove(state, owner)
    const need = to - owner.hand.length
    if (need <= 0) return
    const drawn = drawForGeneral(state, owner, need)
    owner.hand.push(...drawn)
    addLog(state, `【${getGeneralName(owner)}】【竭逐】对所有目标造成过伤害，摸${drawn.length}张牌至${owner.hand.length}张`)
}

// ─────────────────────────────────────────────────────────────
// 还施
// ─────────────────────────────────────────────────────────────

/** 还施①：本回合第一张【杀】打上 +1 标记（由 index.ts 在【杀】结算入口调用） */
export function noteHuanshiSlash(state: GameState, general: GeneralInstance, card: Card): void {
    if (!hasSkill(general, 'zhuji_huanshi')) return
    if (general.huanshiSlashTurn === state.turnSerial) return
    general.huanshiSlashTurn = state.turnSerial
    ;(card as Card).huanshiBonus = true
    addLog(state, `【${getGeneralName(general)}】【还施】本回合第一张【杀】伤害+1`)
}

/** 还施①：伤害钩子（在 initZhujiSkills 里登记）：本回合第一张【杀】的伤害 +1 */
export function huanshiDamageBonus(
    state: GameState,
    _attacker: GeneralInstance | null,
    _target: GeneralInstance,
    amount: number,
    info?: { cardId?: string },
): number {
    if (amount <= 0 || !info?.cardId) return amount
    const card = findCardAnywhere(state, info.cardId) ?? virtualCardRegistry.get(info.cardId)
    if (!card?.huanshiBonus) return amount
    delete card.huanshiBonus
    return amount + 1
}

/** 还施②：非濒死时不能使用【酒】 */
export function huanshiWineBlocked(general: GeneralInstance): boolean {
    return hasSkill(general, 'zhuji_huanshi') && general.hp > 0
}

/** 还施③：出牌阶段重铸【酒】（一张酒换一张牌） */
const runHuanshiRecast: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'zhuji_huanshi')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '只能在出牌阶段重铸' }
    const id = (data.cardIds ?? [])[0]
    const wine = id ? general.hand.find(c => c.id === id) : undefined
    if (!wine || wine.name !== BasicCardName.WINE) return { error: '请选择一张【酒】' }
    general.hand.splice(general.hand.indexOf(wine), 1)
    enterDiscardPile(state, wine)
    const drawn = drawForGeneral(state, general, 1)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【还施】重铸【酒】，摸了${drawn.length}张牌`)
}
registerSkillHandler('zhuji_huanshi', runHuanshiRecast)

/**
 * 还施·使命：造成或受到伤害后，若本次伤害值等于你的体力值 → 使命成功，
 * 失去【还施】并获得【兼虑】。由 index.ts 的伤害结算钩子调用。
 */
export function maybeHuanshiMission(
    state: GameState,
    attacker: GeneralInstance | null,
    target: GeneralInstance,
    amount: number,
): void {
    if (amount <= 0) return
    for (const g of [attacker, target]) {
        if (!g || !g.alive) continue
        if (!hasSkill(g, 'zhuji_huanshi') || g.huanshiDone) continue
        if (amount !== g.hp) continue
        g.huanshiDone = true
        g.lostSkills = [...new Set([...(g.lostSkills ?? []), 'zhuji_huanshi'])]
        g.acquiredSkills = [...new Set([...(g.acquiredSkills ?? []), 'zhuji_jianlv'])]
        addLog(state, `【${getGeneralName(g)}】【还施】使命成功：失去【还施】，获得【兼虑】`)
    }
}

// ─────────────────────────────────────────────────────────────
// 兼虑
// ─────────────────────────────────────────────────────────────

/** 兼虑：一次性弃置至少 X 张牌后，可对一名其他角色造成 1 点伤害 */
export function maybeJianlvDiscard(state: GameState, general: GeneralInstance, count: number): void {
    if (!general.alive || !hasSkill(general, 'zhuji_jianlv')) return
    const need = (general.jianlvCount ?? 0) + 1
    if (count < need) return
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, general))
        .map(({ i }) => i)
    if (cands.length === 0) return
    general.jianlvCount = need
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'zhuji_jianlv',
            skillName: '兼虑',
            description: `一次性弃置了${count}张牌（X=${need}），可对一名其他角色造成1点伤害`,
            candidateIndices: cands,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【兼虑】`)
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhuji_jianlv', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const idx = data.targetIndex as number | undefined
    const target = idx === undefined ? undefined : state.generals[idx]
    if (!target?.alive || target === general) return
    addLog(state, `【${getGeneralName(general)}】【兼虑】对【${getGeneralName(target)}】造成1点伤害`)
    dealDamage(state, general, target, 1)
    if (target.hp <= 0 || !target.alive) {
        // 因此死亡 / 进入濒死：选择重置计数或再造成 1 点伤害
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'zhuji_jianlv_death',
                skillName: '兼虑',
                description: '令其死亡：选择重置【兼虑】的计数，或再对一名其他角色造成1点伤害',
                mandatory: true,
                options: [
                    { action: 'reset', label: '重置计数' },
                    { action: 'again', label: '再造成1点伤害' },
                ],
            },
        })
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhuji_jianlv_death', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    if (data.action === 'reset') {
        general.jianlvCount = 0
        addLog(state, `【${getGeneralName(general)}】【兼虑】重置触发计数`)
        return
    }
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, general))
        .map(({ i }) => i)
    if (cands.length === 0) return
    askChooseTarget(state, general, 'zhuji_jianlv_again', '兼虑', '再对一名其他角色造成1点伤害', cands)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhuji_jianlv_again', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const idx = data.targetIndex as number | undefined
    const target = idx === undefined ? undefined : state.generals[idx]
    if (!target?.alive || target === general) return
    addLog(state, `【${getGeneralName(general)}】【兼虑】再对【${getGeneralName(target)}】造成1点伤害`)
    dealDamage(state, general, target, 1)
}) as ResponseHandler)

// 「扣血后」收尾锚点：还施·使命（保持在领戍之后、顽抗之前的原顺序）
registerDamageAftershock('afterDamage', 10, ({ state, attacker, target, amount }) => {
    maybeHuanshiMission(state, attacker, target, amount)
})
// 竭逐（朱绩）：记录造成过伤害的目标（收尾判定「全部命中」用）
registerDamageAftershock('afterDamageCard', 20, ({ state, target, amount, card }) => {
    if (!card?.jiezhuTargets || amount <= 0) return
    const idx = indexOfGeneral(state, target)
    if (!(card.jiezhuDamaged ?? []).includes(idx)) {
        card.jiezhuDamaged = [...(card.jiezhuDamaged ?? []), idx]
    }
})