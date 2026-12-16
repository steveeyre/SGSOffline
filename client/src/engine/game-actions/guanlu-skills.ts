/**
 * 管辂（2026-12-15）。3 体力 · 魏。
 *
 * 稽疑：出牌阶段或当你受到 1 点伤害后，与一名其他角色拼点，重复直至你没赢；
 *   然后把「目标」与「效果」从所有拼点牌里组合，视为你使用一张基本牌或普通锦囊牌；
 *   最后你判定【闪电】，判定结果由最后一轮拼点的赢家从所有拼点牌的花色与点数中组合。
 *
 *   - 「重复」的每一轮都可以换人：赢一次就问一次「继续 / 结束」，继续时重新选拼点对象。
 *   - 「组合」= 目标取一张拼点牌的目标集合、效果取另一张拼点牌的牌名，
 *     再按效果牌的合法性剔除目标（例：五谷取目标 → 全场；杀取效果 → 全场除自己）。
 *   - 【闪电】只结算判定结果本身：赢家组出 ♠2–9 时你受到 3 点雷电伤害，否则无事。
 *
 * 观象：你拼点时可用牌堆顶的牌拼点（实现放在 `pindian.ts` 的选牌流程里，
 *   因为发起方与对方两侧都要在选牌前插一次询问）。
 *
 * 依赖方向：只依赖 base / 询问层 / 注入的引擎回调，不 import index，也不 import pindian。
 */
import {
    Card,
    CardCategory,
    CardSuit,
    GameState,
    GeneralInstance,
    ResponseType,
    TrickCardName,
    TrickType,
    BasicCardName,
} from 'sgsoffline-shared'
import { cardFullName } from '../card-utils'
import { isSlashLikeCard, addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { hasSkill, indexOfGeneral } from './base'
import { registerDamageAftershock } from './damage-aftershock'
import { registerSkillUseCase } from './use-case-registry'

export const JIYI = 'guanlu_jiyi'
export const GUANXIANG = 'guanlu_guanxiang'

const ASK_START = 'guanlu_jiyi_start'
const ASK_AGAIN = 'guanlu_jiyi_again'
const ASK_TARGET = 'guanlu_jiyi_target'
const ASK_EFFECT = 'guanlu_jiyi_effect'
const ASK_TARGET_CARD = 'guanlu_jiyi_target_card'
const ASK_JUDGE_SUIT = 'guanlu_jiyi_judge_suit'
const ASK_JUDGE_VALUE = 'guanlu_jiyi_judge_value'
const ASK_DAMAGE = 'guanlu_jiyi_damage'

/** 引擎回调（由 index 注入，避免包反过来 import 结算层） */
export interface GuanluSkillDeps {
    pindianStart: (
        state: GameState, initiator: GeneralInstance, opponent: GeneralInstance,
        skillId: string, skillName: string, extra?: Record<string, unknown>,
    ) => boolean
    useVirtualSlashMulti: (
        state: GameState, source: GeneralInstance, targetIndices: number[],
        opts?: { label?: string; nature?: 'normal' | 'fire' | 'thunder' },
    ) => { error: string } | void
    executeVirtualTrick: (
        state: GameState, user: GeneralInstance, name: TrickCardName,
        suit: CardSuit, value: number, targetIndices: number[], noSelf: boolean,
    ) => void
    handleBasicCard: (
        state: GameState, general: GeneralInstance, card: Card, cardIdx: number,
        targets: GeneralInstance[],
    ) => { error: string } | void
    dealDamage: (
        state: GameState, attacker: GeneralInstance | null, target: GeneralInstance,
        amount: number, cardId?: string, opts?: Record<string, unknown>,
    ) => void
    /** 某张虚拟锦囊此刻的合法目标（与金烬 / 十计同一套候选） */
    trickTargetIndices: (state: GameState, general: GeneralInstance, name: TrickCardName) => number[]
}

let deps: GuanluSkillDeps

export function initGuanluSkills(d: GuanluSkillDeps): void {
    deps = d
}

const aliveIndices = (state: GameState): number[] =>
    state.generals.map((g, i) => (g.alive ? i : -1)).filter(i => i >= 0)

/** 稽疑的拼点牌（复制件，拼点牌本体在拼点结算时已进弃牌堆） */
function jiyiCardsOf(general: GeneralInstance): Card[] {
    return general.guanluJiyiCards ?? []
}

/** 拼点双方是否都还能出牌：管辂可用观象改摸牌堆顶 */
function canPindian(state: GameState, general: GeneralInstance): boolean {
    if (general.hand.length > 0) return true
    return hasSkill(general, GUANXIANG) && state.deck.length > 0
}

/** 可以选作拼点对象的其他角色（对方必须有手牌） */
function opponentCandidates(state: GameState, general: GeneralInstance): number[] {
    const self = indexOfGeneral(state, general)
    if (!canPindian(state, general)) return []
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== self && g.hand.length > 0)
        .map(({ i }) => i)
}

function askTarget(state: GameState, general: GeneralInstance, candidates: number[], desc: string): void {
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_TARGET, skillName: '稽疑',
            description: desc,
            candidateIndices: candidates,
        },
    })
}

function askSkillOptions(
    state: GameState, general: GeneralInstance, skillId: string, description: string,
    options: Array<{ action: string; label: string }>, extra: Record<string, unknown> = {},
): void {
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: { skillId, skillName: '稽疑', description, options, ...extra },
    })
}

/** 开始一次稽疑（出牌阶段主动 / 受伤后 / 循环中继续） */
export function startGuanluJiyi(state: GameState, general: GeneralInstance, opponent: GeneralInstance): boolean {
    const self = indexOfGeneral(state, general)
    if (self < 0 || !general.alive || !opponent.alive || opponent === general) return false
    if (!canPindian(state, general) || opponent.hand.length === 0) return false
    if (!general.guanluJiyiActive) {
        general.guanluJiyiCards = []
        general.guanluJiyiLastWinnerIndex = undefined
        general.guanluJiyiEffectCardId = undefined
        general.guanluJiyiJudgeSuit = undefined
    }
    general.guanluJiyiActive = true
    return deps.pindianStart(state, general, opponent, JIYI, '稽疑')
}

/** 拼点结算回调（由 `pindian.ts` 的 case 'guanlu_jiyi' 调用） */
export function resolveGuanluJiyiPindian(
    state: GameState,
    initiator: GeneralInstance,
    opponent: GeneralInstance,
    initiatorCard: Card,
    opponentCard: Card | undefined,
    won: boolean,
): void {
    if (!initiator.guanluJiyiActive) return
    const cards = [...jiyiCardsOf(initiator), { ...initiatorCard }]
    if (opponentCard) cards.push({ ...opponentCard })
    initiator.guanluJiyiCards = cards
    initiator.guanluJiyiLastWinnerIndex = won
        ? indexOfGeneral(state, initiator)
        : indexOfGeneral(state, opponent)
    if (!won) {
        beginJiyiCompose(state, initiator)
        return
    }
    // 赢了就可以继续：换不换人由管辂决定
    const next = opponentCandidates(state, initiator)
    if (next.length === 0) {
        addLog(state, `【${getGeneralName(initiator)}】【稽疑】没有可以继续拼点的角色`)
        beginJiyiCompose(state, initiator)
        return
    }
    askSkillOptions(state, initiator, ASK_AGAIN, '是否继续拼点？（继续直到你拼点没赢）', [
        { action: 'continue', label: '继续拼点' },
        { action: 'stop', label: '结束，开始组合' },
    ])
}

/** 组合阶段：先选效果牌，再选目标牌 */
function beginJiyiCompose(state: GameState, general: GeneralInstance): void {
    if (!general.alive) return
    general.guanluJiyiActive = false
    const cards = jiyiCardsOf(general)
    const eligible = cards.filter(c => c.category === CardCategory.BASIC
        || (c.category === CardCategory.TRICK && c.trickType === TrickType.INSTANT))
    if (eligible.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【稽疑】拼点牌里没有可组合的基本牌或普通锦囊牌`)
        beginJiyiJudge(state, general)
        return
    }
    askSkillOptions(state, general, ASK_EFFECT, '选择一张拼点牌作为「效果」', eligible.map(c => ({
        action: c.id, label: `${cardFullName(c)}`,
    })))
}

/** 目标牌候选：按选定效果牌过滤掉「组合后没有合法目标」的牌 */
function targetCardCandidates(state: GameState, general: GeneralInstance, effect: Card): Card[] {
    return jiyiCardsOf(general).filter(c => composeTargets(state, general, effect, c).length > 0)
}

/**
 * 组合出来的目标：目标牌给「目标集合」，效果牌给「合法性」。
 * 例：五谷丰登取目标（全场）＋杀取效果 → 全场除自己。
 */
export function composeTargets(
    state: GameState, general: GeneralInstance, effect: Card, targetCard: Card,
): number[] {
    const self = indexOfGeneral(state, general)
    const alive = aliveIndices(state)
    const template = (card: Card): number[] => {
        if (isSlashLikeCard(card)) return alive.filter(i => i !== self)
        if (card.category === CardCategory.TRICK) {
            return deps.trickTargetIndices(state, general, card.name as TrickCardName)
        }
        if (card.name === BasicCardName.PEACH || card.name === BasicCardName.WINE) return [self]
        return []
    }
    const legal = (card: Card): number[] => {
        if (isSlashLikeCard(card)) return alive.filter(i => i !== self)
        if (card.category === CardCategory.TRICK) {
            if (card.name === TrickCardName.NEGATE) return []
            return deps.trickTargetIndices(state, general, card.name as TrickCardName)
        }
        if (card.name === BasicCardName.PEACH || card.name === BasicCardName.WINE) return [self]
        return []
    }
    const tpl = template(targetCard)
    const ok = new Set(legal(effect))
    return tpl.filter(i => ok.has(i))
}

/** 用组合出的（目标 + 效果）视为使用一张牌 */
function useComposedCard(state: GameState, general: GeneralInstance, effect: Card, targets: number[]): void {
    const label = '（稽疑）'
    if (isSlashLikeCard(effect)) {
        // 冰【杀】没有对应的虚拟属性通道，组合出来的按普通【杀】结算（只保留牌名与效果）
        const nature = effect.nature === 'fire' || effect.nature === 'thunder' ? effect.nature : 'normal'
        const res = deps.useVirtualSlashMulti(state, general, targets, {
            label, nature,
        })
        if (res && 'error' in res) {
            addLog(state, `【${getGeneralName(general)}】【稽疑】组合出的【杀】未成立：${res.error}`)
        } else {
            addLog(state, `【${getGeneralName(general)}】【稽疑】组合出【杀】，目标 ${targets.length} 名角色`)
        }
        return
    }
    if (effect.category === CardCategory.TRICK) {
        if (effect.name === TrickCardName.NEGATE) {
            addLog(state, `【${getGeneralName(general)}】【稽疑】组合出【无懈可击】，无对象，跳过`)
            return
        }
        deps.executeVirtualTrick(state, general, effect.name as TrickCardName,
            effect.suit ?? CardSuit.NONE, effect.value ?? 1, targets, false)
        addLog(state, `【${getGeneralName(general)}】【稽疑】组合出${cardFullName(effect)}，目标 ${targets.length} 名角色`)
        return
    }
    if (effect.name === BasicCardName.PEACH) {
        const res = deps.handleBasicCard(state, general, { ...effect, virtual: true }, -1, [general])
        if (res && 'error' in res) {
            addLog(state, `【${getGeneralName(general)}】【稽疑】组合出的【桃】未成立：${res.error}`)
        }
        return
    }
    if (effect.name === BasicCardName.WINE) {
        const res = deps.handleBasicCard(state, general, { ...effect, virtual: true }, -1, [])
        if (res && 'error' in res) {
            addLog(state, `【${getGeneralName(general)}】【稽疑】组合出的【酒】未成立：${res.error}`)
        }
        return
    }
    addLog(state, `【${getGeneralName(general)}】【稽疑】组合出${cardFullName(effect)}，没有可结算的效果`)
}

/** 闪电判定：最后一轮拼点的赢家从拼点牌的花色与点数里组合 */
function beginJiyiJudge(state: GameState, general: GeneralInstance): void {
    if (!general.alive) return
    const cards = jiyiCardsOf(general)
    if (cards.length === 0) {
        endJiyi(state, general)
        return
    }
    const winnerIdx = general.guanluJiyiLastWinnerIndex ?? indexOfGeneral(state, general)
    const winner = state.generals[winnerIdx] ?? general
    const suits = [...new Set(cards.map(c => c.suit ?? CardSuit.NONE))]
    askSkillOptions(state, winner, ASK_JUDGE_SUIT,
        `【稽疑】由你组合【闪电】判定牌的花色（判定给【${getGeneralName(general)}】）`,
        suits.map(s => ({ action: String(s), label: suitName(s) })),
        { guanlu_jiyi_owner: indexOfGeneral(state, general) })
}

function suitName(suit: CardSuit): string {
    switch (suit) {
        case CardSuit.SPADE: return '♠ 黑桃'
        case CardSuit.HEART: return '♥ 红桃'
        case CardSuit.CLUB: return '♣ 梅花'
        case CardSuit.DIAMOND: return '♦ 方块'
        default: return '无色'
    }
}

export function resolveJiyiJudge(state: GameState, general: GeneralInstance, suit: CardSuit, value: number): void {
    const hit = suit === CardSuit.SPADE && value >= 2 && value <= 9
    addLog(state, `【${getGeneralName(general)}】【稽疑】判定【闪电】：${suitName(suit)}${value}`
        + (hit ? '，命中' : '，未命中'))
    if (hit && general.alive) {
        deps.dealDamage(state, null, general, 3, undefined, { nature: 'thunder' })
    }
    endJiyi(state, general)
}

function endJiyi(state: GameState, general: GeneralInstance): void {
    general.guanluJiyiActive = false
    general.guanluJiyiCards = undefined
    general.guanluJiyiLastWinnerIndex = undefined
    general.guanluJiyiEffectCardId = undefined
    general.guanluJiyiJudgeSuit = undefined
}

// ── 响应 ────────────────────────────────────────────────────
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_AGAIN, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action !== 'continue') {
        beginJiyiCompose(state, general)
        return
    }
    const next = opponentCandidates(state, general)
    if (next.length === 0) {
        beginJiyiCompose(state, general)
        return
    }
    askTarget(state, general, next, '选择一名其他角色继续拼点')
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_TARGET, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    const idx = (data.targetIndices as number[] | undefined)?.[0]
        ?? data.targetIndex as number | undefined
    const opponent = idx === undefined ? undefined : state.generals[idx]
    if (!opponent || !opponent.alive) {
        addLog(state, `【${getGeneralName(general)}】【稽疑】目标无效，直接进入组合`)
        beginJiyiCompose(state, general)
        return
    }
    if (!startGuanluJiyi(state, general, opponent)) {
        addLog(state, `【${getGeneralName(general)}】【稽疑】无法与其拼点，直接进入组合`)
        beginJiyiCompose(state, general)
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_EFFECT, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    const id = typeof data.action === 'string' ? data.action : undefined
    const effect = jiyiCardsOf(general).find(c => c.id === id)
    if (!effect) {
        addLog(state, `【${getGeneralName(general)}】【稽疑】没有选定效果牌，跳过组合`)
        beginJiyiJudge(state, general)
        return
    }
    general.guanluJiyiEffectCardId = effect.id
    const targets = targetCardCandidates(state, general, effect)
    if (targets.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【稽疑】没有可组合的目标牌`)
        beginJiyiJudge(state, general)
        return
    }
    askSkillOptions(state, general, ASK_TARGET_CARD, '选择一张拼点牌作为「目标」', targets.map(c => ({
        action: c.id, label: `${cardFullName(c)}`,
    })))
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_TARGET_CARD, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    const effectId = general.guanluJiyiEffectCardId
    const effect = jiyiCardsOf(general).find(c => c.id === effectId)
    const targetCard = jiyiCardsOf(general).find(c => c.id === (typeof data.action === 'string' ? data.action : ''))
    if (!effect || !targetCard) {
        addLog(state, `【${getGeneralName(general)}】【稽疑】组合未成立`)
        beginJiyiJudge(state, general)
        return
    }
    const targets = composeTargets(state, general, effect, targetCard)
    addLog(state, `【${getGeneralName(general)}】【稽疑】以${cardFullName(targetCard)}取目标、${cardFullName(effect)}取效果组合`)
    useComposedCard(state, general, effect, targets)
    beginJiyiJudge(state, general)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_JUDGE_SUIT, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const owner = state.generals[(pendingCtxOf(pending).guanlu_jiyi_owner as number) ?? -1]
    if (!owner) return
    const suit = data.action as CardSuit
    owner.guanluJiyiJudgeSuit = suit
    const values = [...new Set(jiyiCardsOf(owner).map(c => c.value ?? 0))].filter(v => v > 0).sort((a, b) => a - b)
    if (values.length === 0) {
        resolveJiyiJudge(state, owner, suit, 0)
        return
    }
    askSkillOptions(state, general, ASK_JUDGE_VALUE, '选择【闪电】判定牌的点数', values.map(v => ({
        action: String(v), label: String(v),
    })), { guanlu_jiyi_owner: indexOfGeneral(state, owner) })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_JUDGE_VALUE, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const owner = state.generals[(pendingCtxOf(pending).guanlu_jiyi_owner as number) ?? -1]
    if (!owner) return
    const value = Number(data.action)
    resolveJiyiJudge(state, owner, owner.guanluJiyiJudgeSuit ?? CardSuit.NONE, Number.isFinite(value) ? value : 0)
}) as ResponseHandler)

/** 受伤后发动 */
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_DAMAGE, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action !== 'confirm') return
    const next = opponentCandidates(state, general)
    if (next.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【稽疑】没有可以拼点的角色`)
        return
    }
    general.guanluJiyiCards = []
    general.guanluJiyiActive = false
    askTarget(state, general, next, '选择一名其他角色拼点')
}) as ResponseHandler)

/** 出牌阶段的主动用法（由 skill-use 的 switch 调用） */
export function useCaseGuanluJiyi(a: {
    state: GameState
    general: GeneralInstance
    targets: GeneralInstance[]
}): { error: string } | void {
    const { state, general, targets } = a
    if (!hasSkill(general, JIYI)) return { error: '你没有此技能' }
    const opponent = targets[0]
    if (!opponent) return { error: '请选择一名角色' }
    if (!canPindian(state, general)) return { error: '你需要有手牌才能拼点' }
    if (opponent.hand.length === 0) return { error: '对方需要有手牌' }
    if (!startGuanluJiyi(state, general, opponent)) return { error: '无法发动【稽疑】' }
}

/** 受到 1 点伤害后可以发动（每个伤害点询问一次） */
registerDamageAftershock('afterDamageAlive', 950, ({ state, target, amount }) => {
    if (!target?.alive || amount <= 0) return
    if (!hasSkill(target, JIYI)) return
    if (opponentCandidates(state, target).length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: ASK_DAMAGE, skillName: '稽疑',
            description: '是否发动【稽疑】与一名其他角色拼点？',
            options: [
                { action: 'confirm', label: '发动' },
                { action: 'decline', label: '放弃' },
            ],
        },
    })
})

/** pending.context 的读取：与 pendingCtx 同一口径，但只需读字段 */
function pendingCtxOf(pending: { context?: unknown }): Record<string, unknown> {
    return (pending.context ?? {}) as Record<string, unknown>
}

// 出牌阶段的分派走登记表：核心的 skill-use.ts 不认具体武将包
registerSkillUseCase(JIYI, useCaseGuanluJiyi)