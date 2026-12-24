/**
 * 技能实现：谋陆逊（吴 3 体力）。
 *
 * 隽谋（转换技）：
 *   - 游戏开始时可选阴阳状态；开局默认阳。
 *   - 一张目标包含你的牌结算结束后（card-used-hook），可选择一张手牌：
 *       阳：此牌视为无距离与次数限制的火【杀】并选择摸 1 / 摸 2（摸 2 则本阶段失效）；
 *       阴：此颜色的手牌本回合不计入手牌上限，并横置至多两名角色（横置两名则本阶段失效）。
 *   - 每次发动后阴阳互换；失效记录按 currentPhaseKey 比较，阶段变化自动恢复。
 *
 * 绽炎（限定技）：
 *   - 出牌阶段发动：回复至满体力，横置所有本局对你造成过伤害的角色；
 *   - 选择任意名已横置的其他角色，同时展示一张手牌；可弃置任意张与展示牌花色相同的手牌，
 *     每弃一张对应花色的展示角色各受 1 点火焰伤害；
 *   - 所选角色本轮均受到伤害（含铁索传导）则重复展示/弃牌/伤害；
 *   - 结算期间每失去一张牌摸等量张（card-lost-hook）。
 */
import { BasicCardName, Card, CardSuit, GameState, GeneralInstance, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { randomInt } from '../rng'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import {
    currentPhaseKey, discardCardsOf, hasSkill, indexOfGeneral, isLimitedSkillSpent, recoverHp,
} from './base'
import { askChooseTarget, dealDamage, drawForGeneral } from './damage'
import { registerCardUsedHook } from './card-used-hooks'
import { registerCardLostHook } from './card-loss-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import { skillPendingCtx } from '../pending-context'

const JUNMOU = 'luxun_mou_junmou'
const ZHANYAN = 'luxun_mou_zhanyan'

export interface LuxunMouSkillDeps {
    handleBasicCard: (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        cardIdx: number,
        targets: GeneralInstance[],
    ) => { error: string } | void
    /** 由 index 注入；不在模块顶层 import auto-execute，避免与 turn-manager 的加载顺序成环 */
    registerAutoExecute: (skillId: string, handler: (...args: any[]) => void) => void
}

let deps: LuxunMouSkillDeps
export function initLuxunMouSkills(d: LuxunMouSkillDeps): void {
    deps = d
    d.registerAutoExecute(`${ZHANYAN}_continue`, (state: GameState, general: GeneralInstance) => {
        if (!general.alive || !general.luxunMouZhanyanResolving || !hasSkill(general, ZHANYAN)) {
            finishZhanyan(state, general)
            return
        }
        const selected = [...new Set(general.luxunMouZhanyanSelected ?? [])]
        const allAlive = selected.length > 0 && selected.every((i) => state.generals[i]?.alive)
        const allDamaged = allAlive
            && selected.every((i) => (general.luxunMouZhanyanRoundDamaged ?? []).includes(i))
        if (allDamaged) {
            addLog(state, `【${getGeneralName(general)}】【绽炎】所选角色均受到伤害，重复此流程`)
            startZhanyanRound(state, general)
            return
        }
        finishZhanyan(state, general)
    })
}

function isRedSuit(suit: CardSuit): boolean {
    return suit === CardSuit.HEART || suit === CardSuit.DIAMOND
}

function colorOfCard(card: Card): 'red' | 'black' {
    return isRedSuit(card.suit) ? 'red' : 'black'
}

// ─────────────────────────────────────────────────────────────
// 开局选阴阳
// ─────────────────────────────────────────────────────────────

/** 游戏开始时：谋陆逊选择【隽谋】初始阴阳状态（由 local-match 建局时调用） */
export function triggerLuxunMouJunmouChoose(state: GameState): void {
    for (let i = 0; i < state.generals.length; i++) {
        const g = state.generals[i]
        if (!g.alive || !hasSkill(g, JUNMOU) || g.luxunMouJunmouChosen) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: i,
            context: {
                skillId: `${JUNMOU}_choose`,
                skillName: '隽谋',
                description: '选择【隽谋】的初始阴阳状态（放弃则保持阳）',
                options: [
                    { action: 'yang', label: '阳：此牌视为火【杀】' },
                    { action: 'yin', label: '阴：此颜色手牌不计上限并横置' },
                ],
                mandatory: false,
            },
        })
        addLog(state, `【${getGeneralName(g)}】发动【隽谋】，选择初始阴阳状态`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${JUNMOU}_choose`, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (!general.alive || !hasSkill(general, JUNMOU)) return
    general.luxunMouJunmouChosen = true
    // 阳为默认；选择阴才置 false
    general.luxunMouJunmouYang = data.action !== 'yin'
    addLog(state, `【${getGeneralName(general)}】【隽谋】初始状态：${general.luxunMouJunmouYang ? '阳' : '阴'}`)
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 隽谋：成为牌的目标，此牌结算后
// ─────────────────────────────────────────────────────────────

function junmouDisabled(state: GameState, general: GeneralInstance): boolean {
    return general.luxunMouJunmouDisabledPhaseKey === currentPhaseKey(state)
}

registerCardUsedHook((state, _user, card, targets) => {
    if (!targets || targets.length === 0) return
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, JUNMOU)) continue
        if (!targets.includes(owner)) continue
        if (junmouDisabled(state, owner)) continue
        if (owner.hand.length === 0) continue
        const ownerIdx = indexOfGeneral(state, owner)
        // 同一张牌结算后只询问一次（多目标牌也只触发一次）
        if (state.pendingResponseQueue.some((p) => p.context?.skillId === JUNMOU
            && p.targetGeneralIndex === ownerIdx)) continue
        const mode = owner.luxunMouJunmouYang === false ? '阴' : '阳'
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: ownerIdx,
            context: {
                skillId: JUNMOU,
                skillName: '隽谋',
                description: `${cardFullName(card)}已结算，是否选择一张手牌发动【隽谋】（当前${mode}）`,
                mandatory: false,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】【隽谋】${cardFullName(card)}结算结束，可发动`)
    }
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, JUNMOU, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (!general.alive || !hasSkill(general, JUNMOU)) return
    if (String(data.action ?? '') === 'decline') return
    if (general.hand.length === 0) return
    const isYang = general.luxunMouJunmouYang !== false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${JUNMOU}_pick`,
            skillName: '隽谋',
            description: isYang
                ? '选择一张手牌：阳——此牌视为无距离与次数限制的火【杀】'
                : '选择一张手牌：阴——此颜色的手牌不计入手牌上限，并横置至多两名角色',
            candidateCardIds: general.hand.map((c) => c.id),
            count: 1,
            mode: 'pick',
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${JUNMOU}_pick`, ((state, general, _pending, data) => {
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    const card = general.hand.find((c) => c.id === ids[0])
    if (!card) return { error: '请选择一张手牌' }
    state.pendingResponseQueue.shift()
    if (!general.alive || !hasSkill(general, JUNMOU)) return
    const isYang = general.luxunMouJunmouYang !== false
    if (isYang) {
        general.luxunMouJunmouPendingCardId = card.id
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: `${JUNMOU}_option`,
                skillName: '隽谋',
                description: '阳：选择一项（2 会使【隽谋】本阶段失效）',
                options: [
                    { action: 'draw1', label: '摸一张牌' },
                    { action: 'draw2', label: '摸两张牌，本阶段【隽谋】失效' },
                ],
                mandatory: true,
            },
        })
        return
    }
    // 阴：发动时手中此颜色的牌不计入手牌上限（后续摸到的牌不算），然后横置至多两名角色
    const color = colorOfCard(card)
    const currentIds = general.hand.filter((c) => colorOfCard(c) === color).map((c) => c.id)
    general.luxunMouJunmouNoLimitCardIds = [...new Set([...(general.luxunMouJunmouNoLimitCardIds ?? []), ...currentIds])]
    addLog(state, `【${getGeneralName(general)}】【隽谋】阴：手牌中${currentIds.length}张${color === 'red' ? '红色' : '黑色'}牌不计入手牌上限`)
    // 发动后转换为阳
    general.luxunMouJunmouYang = true
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${JUNMOU}_targets`,
            skillName: '隽谋',
            description: '阴：横置至多两名角色（横置两名则本阶段【隽谋】失效）',
            targetSelectOnActivate: true,
            minTargets: 0,
            maxTargets: Math.min(2, candidates.length),
            targetCandidates: candidates,
            mandatory: false,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${JUNMOU}_targets`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, `${JUNMOU}_targets`)
    const raw = (data.targetIndices as number[] | undefined)
        ?? (data.targetIndex !== undefined ? [data.targetIndex as number] : [])
    const picked = [...new Set(raw)]
    const allowed = ((ctx as any).targetCandidates as number[] | undefined) ?? []
    if (String(data.action ?? '') !== 'decline') {
        if (picked.length > 2) return { error: '至多横置两名角色' }
        for (const i of picked) {
            if (!allowed.includes(i) || !state.generals[i]?.alive) return { error: '目标无效' }
        }
    }
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const finals = String(data.action ?? '') === 'decline' ? [] : picked
    for (const i of finals) {
        const t = state.generals[i]
        if (!t.chained) {
            t.chained = true
            addLog(state, `【${getGeneralName(general)}】【隽谋】横置【${getGeneralName(t)}】`)
        }
    }
    if (finals.length === 2) {
        general.luxunMouJunmouDisabledPhaseKey = currentPhaseKey(state)
        addLog(state, `【${getGeneralName(general)}】【隽谋】横置两名角色，本阶段此技能失效`)
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${JUNMOU}_option`, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    const cardId = general.luxunMouJunmouPendingCardId
    if (!general.alive || !hasSkill(general, JUNMOU) || !cardId) {
        general.luxunMouJunmouPendingCardId = undefined
        return
    }
    const action = String(data.action ?? 'draw1')
    const drawN = action === 'draw2' ? 2 : 1
    const drawn = drawForGeneral(state, general, drawN)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【隽谋】阳：摸${drawn.length}张牌`)
    if (action === 'draw2') {
        general.luxunMouJunmouDisabledPhaseKey = currentPhaseKey(state)
        addLog(state, `【${getGeneralName(general)}】【隽谋】额外摸牌，本阶段此技能失效`)
    }
    // 发动后转换为阴
    general.luxunMouJunmouYang = false
    const card = general.hand.find((c) => c.id === cardId)
    if (!card) {
        general.luxunMouJunmouPendingCardId = undefined
        return
    }
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general)
        .map(({ i }) => i)
    if (candidates.length === 0) {
        general.luxunMouJunmouPendingCardId = undefined
        return
    }
    askChooseTarget(state, general, `${JUNMOU}_target`, '隽谋', '选择火【杀】的目标', candidates)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${JUNMOU}_target`, ((state, general, _pending, data) => {
    const idx = data.targetIndex as number | undefined
    if (idx === undefined || !state.generals[idx]?.alive || state.generals[idx] === general) {
        return { error: '请选择一名其他角色' }
    }
    const cardId = general.luxunMouJunmouPendingCardId
    const card = cardId ? general.hand.find((c) => c.id === cardId) : undefined
    if (!card) return { error: '手牌中没有可转化的牌' }
    state.pendingResponseQueue.shift()
    general.luxunMouJunmouPendingCardId = undefined
    const cardIdx = general.hand.indexOf(card)
    const converted: Card = {
        ...card, name: BasicCardName.FIRE_SLASH, nature: 'fire', noRange: true, noAttackLimit: true,
    } as Card
    addLog(state, `【${getGeneralName(general)}】【隽谋】将${cardFullName(card)}视为火【杀】对【${getGeneralName(state.generals[idx])}】使用`)
    const out = deps.handleBasicCard(state, general, converted, cardIdx, [state.generals[idx]])
    if (out && 'error' in out) addLog(state, `【${getGeneralName(general)}】【隽谋】${out.error}`)
}) as ResponseHandler)

// ─────────────────────────────────────────────────────────────
// 绽炎：限定技
// ─────────────────────────────────────────────────────────────

function finishZhanyan(state: GameState, general: GeneralInstance): void {
    general.luxunMouZhanyanResolving = false
    general.luxunMouZhanyanSelected = undefined
    general.luxunMouZhanyanReveal = undefined
    general.luxunMouZhanyanRoundDamaged = undefined
}

/** 绽炎每轮：所选角色展示一张手牌，然后询问弃置同花色牌 */
function startZhanyanRound(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !general.luxunMouZhanyanResolving) {
        finishZhanyan(state, general)
        return
    }
    const selected = [...new Set(general.luxunMouZhanyanSelected ?? [])]
        .filter((i) => state.generals[i]?.alive)
    if (selected.length === 0 || selected.length !== (general.luxunMouZhanyanSelected ?? []).length) {
        finishZhanyan(state, general)
        return
    }
    general.luxunMouZhanyanRoundDamaged = []
    const reveal: Array<{ index: number; cardId: string; suit: string }> = []
    const shownParts: string[] = []
    for (const i of selected) {
        const t = state.generals[i]
        if (t.hand.length === 0) {
            shownParts.push(`【${getGeneralName(t)}】没有手牌`)
            continue
        }
        const card = t.hand[randomInt(t.hand.length)]
        reveal.push({ index: i, cardId: card.id, suit: card.suit })
        shownParts.push(`【${getGeneralName(t)}】展示${cardFullName(card)}`)
    }
    general.luxunMouZhanyanReveal = reveal
    addLog(state, `【${getGeneralName(general)}】【绽炎】${shownParts.join('，')}`)
    const suits = new Set(reveal.map((r) => r.suit))
    const candidates = general.hand.filter((c) => suits.has(c.suit))
    if (candidates.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【绽炎】没有与展示牌花色相同的手牌，结算结束`)
        finishZhanyan(state, general)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${ZHANYAN}_pick`,
            skillName: '绽炎',
            description: '弃置任意张与展示牌花色相同的手牌（每张对展示此花色的角色各造成1点火焰伤害）',
            mandatory: true,
            cardSelectOnActivate: true,
            minCards: 0,
            maxCards: candidates.length,
            candidateCardIds: candidates.map((c) => c.id),
        },
    })
}

registerSkillHandler(ZHANYAN, (state, general) => {
    if (!hasSkill(general, ZHANYAN)) return { error: '你没有此技能' }
    if (isLimitedSkillSpent(general, ZHANYAN)) return { error: '【绽炎】本局已发动过' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动【绽炎】' }
    }
    general.usedLimitedSkills.push(ZHANYAN)
    general.luxunMouZhanyanResolving = true
    // 回复所有体力
    if (general.hp < general.maxHp) {
        const recovered = recoverHp(state, general, general.maxHp - general.hp)
        if (recovered > 0) addLog(state, `【${getGeneralName(general)}】【绽炎】回复${recovered}点体力`)
    }
    // 横置所有本局对你造成过伤害的角色
    for (const idx of general.luxunMouZhanyanDamagedBy ?? []) {
        const g = state.generals[idx]
        if (!g?.alive || g.chained) continue
        g.chained = true
        addLog(state, `【${getGeneralName(general)}】【绽炎】横置曾对你造成伤害的【${getGeneralName(g)}】`)
    }
    const selfIdx = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && g.chained)
        .map(({ i }) => i)
    if (candidates.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【绽炎】没有已横置的其他角色，结算结束`)
        finishZhanyan(state, general)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: `${ZHANYAN}_target`,
            skillName: '绽炎',
            description: '选择任意名已横置的其他角色',
            targetSelectOnActivate: true,
            minTargets: 1,
            maxTargets: candidates.length,
            targetCandidates: candidates,
            mandatory: true,
        },
    })
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${ZHANYAN}_target`, (state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, `${ZHANYAN}_target`)
    const raw = (data.targetIndices as number[] | undefined)
        ?? (data.targetIndex !== undefined ? [data.targetIndex as number] : [])
    const picked = [...new Set(raw)]
    const allowed = ((ctx as any).targetCandidates as number[] | undefined) ?? []
    if (String(data.action ?? '') === 'decline' || picked.length === 0) return { error: '请选择至少一名已横置的其他角色' }
    for (const i of picked) {
        if (!allowed.includes(i) || !state.generals[i]?.alive) return { error: '目标无效' }
    }
    state.pendingResponseQueue.shift()
    if (!general.alive || !hasSkill(general, ZHANYAN)) {
        finishZhanyan(state, general)
        return
    }
    general.luxunMouZhanyanSelected = picked
    addLog(state, `【${getGeneralName(general)}】【绽炎】选择${picked.map((i) => `【${getGeneralName(state.generals[i])}】`).join('')}`)
    startZhanyanRound(state, general)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${ZHANYAN}_pick`, (state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, `${ZHANYAN}_pick`)
    const rawIds = [...new Set((data.cardIds as string[] | undefined)
        ?? (data.cardId ? [data.cardId as string] : []))]
    const selected = general.luxunMouZhanyanSelected ?? []
    const reveal = general.luxunMouZhanyanReveal ?? []
    const suits = new Set(reveal.map((r) => r.suit))
    // 校验：只能弃置手牌且花色须与展示牌相同
    for (const id of rawIds) {
        const c = general.hand.find((h) => h.id === id)
        if (!c) return { error: '只能弃置手牌' }
        if (!suits.has(c.suit)) return { error: '只能弃置与展示牌花色相同的手牌' }
    }
    const declined = String(data.action ?? '') === 'decline'
    const ids = declined ? [] : rawIds
    state.pendingResponseQueue.shift()
    if (!general.alive || !hasSkill(general, ZHANYAN)) {
        finishZhanyan(state, general)
        return
    }
    const cards: Card[] = []
    for (const id of ids) {
        const pos = general.hand.findIndex((c) => c.id === id)
        if (pos >= 0) cards.push(general.hand.splice(pos, 1)[0])
    }
    if (cards.length > 0) {
        addLog(state, `【${getGeneralName(general)}】【绽炎】弃置${cards.map((c) => cardFullName(c)).join('、')}`)
        // 失去牌摸等量由 card-lost-hook 统一处理（此处处于绽炎结算期间）
        discardCardsOf(state, general, cards)
        // 每弃置一张，展示此花色的角色各受 1 点火焰伤害
        for (const c of cards) {
            for (const r of reveal) {
                if (r.suit !== c.suit) continue
                const t = state.generals[r.index]
                if (t?.alive) dealDamage(state, general, t, 1, undefined, { nature: 'fire' })
            }
        }
    }
    if (cards.length === 0) {
        finishZhanyan(state, general)
        return
    }
    // 后续“均受伤则重复/否则结束”放到 autoExecute 续接，确保铁索传导等延后结算先走完
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${ZHANYAN}_continue`,
            skillName: '绽炎',
            autoExecute: true,
        },
    })
})

// ─────────────────────────────────────────────────────────────
// 全局钩子：绽炎记账与失去牌摸牌
// ─────────────────────────────────────────────────────────────

registerDamageAftershock('afterDamage', 600, ({ state, attacker, target, amount }) => {
    if (amount <= 0) return
    // 记录本局对谋陆逊造成过伤害的角色
    if (attacker && attacker !== target && attacker.alive && hasSkill(target, ZHANYAN)) {
        const idx = indexOfGeneral(state, attacker)
        if (idx >= 0) {
            const prev = target.luxunMouZhanyanDamagedBy ?? []
            if (!prev.includes(idx)) target.luxunMouZhanyanDamagedBy = [...prev, idx]
        }
    }
    // 绽炎结算中：记录本轮已受到伤害的所选角色（铁索传导也会走到这里）
    const targetIdx = indexOfGeneral(state, target)
    if (targetIdx < 0) return
    for (const owner of state.generals) {
        if (!owner.luxunMouZhanyanResolving) continue
        if (!(owner.luxunMouZhanyanSelected ?? []).includes(targetIdx)) continue
        const prev = owner.luxunMouZhanyanRoundDamaged ?? []
        if (!prev.includes(targetIdx)) owner.luxunMouZhanyanRoundDamaged = [...prev, targetIdx]
    }
})

registerCardLostHook((state, owner, cards) => {
    // 隽谋·阴记号只跟牌走：离手后不再享受不计入上限
    if (owner.luxunMouJunmouNoLimitCardIds?.length) {
        const lostIds = new Set(cards.map((c) => c.id))
        const left = owner.luxunMouJunmouNoLimitCardIds.filter((id) => !lostIds.has(id))
        owner.luxunMouJunmouNoLimitCardIds = left.length > 0 ? left : undefined
    }
    if (!owner.alive || !owner.luxunMouZhanyanResolving || cards.length === 0) return
    const drawn = drawForGeneral(state, owner, cards.length)
    owner.hand.push(...drawn)
    addLog(state, `【${getGeneralName(owner)}】【绽炎】失去${cards.length}张牌，摸${drawn.length}张牌`)
})