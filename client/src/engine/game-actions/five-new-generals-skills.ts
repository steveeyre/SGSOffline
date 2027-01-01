import { enterDiscardPile } from './card-loss-hooks'
/**
 * 乱斗池新增武将：陈祗、谋陈琳、谋关羽、谋骆统、谋吕蒙。
 * 技能文本以 generals.ts 为准。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, EquipmentCardName, GameState, GeneralInstance,
    ResponseType, TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getAttackRange, isSlashLikeCard } from '../game-state'
import { isSkillOrdinaryTrickCard } from '../cards'
import { getGeneralName } from '../generals'
import { cardFullName, isSlashName } from '../card-utils'
import { cardNameLength } from '../card-name-length'
import { drawCards, ensureDeck } from '../deck'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { skillPendingCtx, pendingCtx } from '../pending-context'
import { registerCardUseInterceptHook } from './card-use-intercept'
import { registerCardDeclaredHook, registerCardUsedHook } from './card-used-hooks'
import { registerDamageModifyHook } from './damage-modify-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import {
    cardKeepValue, clearCentralMark, clearEquipSlot, currentPhaseKey, currentRound,
    detachCardFromHandOrEquip, discardCardsOf, findCardAnywhere, hasSkill, indexOfGeneral,
    recoverHp, virtualCardRegistry, registerDiscardBatchHook,
} from './base'
import { drawForGeneral } from './damage'
import { engineDeps } from './generals-shared'
import { handleBasicCard, isCardUsableAsAttack, slashTargetsInRange } from './card-play'
import { isDamageCardName } from './card-use-tracker'
import { askPickCard } from './skill-primitives'

// ─────────────────────────────────────────────────────────────
// 依赖注入（回合推进 / 重新进入用牌）
// ─────────────────────────────────────────────────────────────

let resumeCardUseImpl: (state: GameState, playerId: string, data: unknown) => unknown = () => undefined
let advanceTurnGuardedImpl: (state: GameState) => void = () => undefined

export function initFiveNewGeneralsSkills(deps: {
    resumeCardUse: (state: GameState, playerId: string, data: unknown) => unknown
    advanceTurnGuarded: (state: GameState) => void
}): void {
    resumeCardUseImpl = deps.resumeCardUse
    advanceTurnGuardedImpl = deps.advanceTurnGuarded
}

// ─────────────────────────────────────────────────────────────
// 公共小工具
// ─────────────────────────────────────────────────────────────

function othersAlive(state: GameState, self: GeneralInstance): GeneralInstance[] {
    return state.generals.filter((g) => g.alive && g !== self)
}

function drawToHand(state: GameState, general: GeneralInstance, count: number): Card[] {
    if (count <= 0) return []
    const drawn = drawForGeneral(state, general, count)
    general.hand.push(...drawn)
    return drawn
}

function isDamageCardObj(card: Card): boolean {
    if (isSlashLikeCard(card)) return true
    return card.name === TrickCardName.DUEL || card.name === TrickCardName.FIRE_ATTACK
        || card.name === TrickCardName.BARBARIANS || card.name === TrickCardName.ARROWS
}

function isOrdinaryTrickCard(card: Card): boolean {
    // 举策 / 抗明：EX 锦囊（以逸待劳 / 调虎离山）不计入技能口径的普通锦囊牌
    return isSkillOrdinaryTrickCard(card)
}

function isBasicOrOrdinaryTrick(card: Card): boolean {
    return card.category === CardCategory.BASIC || isOrdinaryTrickCard(card)
}

function damageCardNamesUpTo(x: number): Array<{ name: string; label: string }> {
    const list: Array<{ name: string; label: string }> = [
        { name: BasicCardName.ATTACK, label: '杀' },
        { name: BasicCardName.FIRE_SLASH, label: '火杀' },
        { name: BasicCardName.THUNDER_SLASH, label: '雷杀' },
    ]
    if (x >= 2) {
        list.push({ name: TrickCardName.DUEL, label: '决斗' })
        list.push({ name: TrickCardName.FIRE_ATTACK, label: '火攻' })
    }
    if (x >= 4) {
        list.push({ name: TrickCardName.BARBARIANS, label: '南蛮入侵' })
        list.push({ name: TrickCardName.ARROWS, label: '万箭齐发' })
    }
    return list
}

function isAoeName(name: string): boolean {
    return name === TrickCardName.BARBARIANS || name === TrickCardName.ARROWS
}

// ═════════════════════════════════════════════════════════════
// 陈祗 · 权势
// ═════════════════════════════════════════════════════════════

const CHENZHI_QUANSHI = 'chenzhi_quanshi'

interface QuanshiUse {
    userIndex: number
    cardId: string
    targetIndices: number[]
    extra: Record<string, unknown>
    x: number
    yang: boolean
}

function quanshiAvailableCostIds(state: GameState, general: GeneralInstance, cardId: string): string[] {
    const ids: string[] = []
    for (const c of general.hand) if (c.id !== cardId) ids.push(c.id)
    for (const c of Object.values(general.equip)) if (c) ids.push(c.id)
    return ids
}

function resumeQuanshiCard(state: GameState, general: GeneralInstance, use: QuanshiUse): void {
    resumeCardUseImpl(state, general.playerId, {
        cardId: use.cardId,
        targetIndices: use.targetIndices,
        extra: { ...use.extra, __chenzhiQuanshiResume: true },
    })
}

function finishQuanshi(state: GameState, general: GeneralInstance, use: QuanshiUse): void {
    if (!general.alive) return
    const card = general.hand.find((c) => c.id === use.cardId)
    if (!card) {
        addLog(state, `【${getGeneralName(general)}】【权势】要重新结算的牌已不在手牌里`)
        return
    }
    general.chenzhiQuanShiYang = !use.yang
    card.unavoidable = true
    const raw = card as unknown as Record<string, unknown>
    raw.__chenzhiQuanshiActivated = true
    raw.__chenzhiQuanshiYang = use.yang
    addLog(state, `【${getGeneralName(general)}】【权势】发动${use.yang ? '阳' : '阴'}项，${cardFullName(card)}不可响应`)
    resumeQuanshiCard(state, general, use)
}

registerCardUseInterceptHook((state, user, card, _cardIdx, targets, extra) => {
    if (extra?.__chenzhiQuanshiResume) return false
    if (!hasSkill(user, CHENZHI_QUANSHI)) return false
    if (user.chenzhiQuanShiFailedTurn === state.turnSerial) return false
    // 挂起后要按牌 id 重新用牌；不在手牌里的虚拟/转化牌直接跳过，避免丢牌
    const inHand = user.hand.some((c) => c.id === card.id)
    if (!inHand) return false
    const x = Math.max(1, cardNameLength(card))
    const yang = user.chenzhiQuanShiYang !== false
    if (!yang && quanshiAvailableCostIds(state, user, card.id).length < x) return false
    const use: QuanshiUse = {
        userIndex: indexOfGeneral(state, user),
        cardId: card.id,
        targetIndices: targets.map((t) => indexOfGeneral(state, t)),
        extra: { ...(extra ?? {}) },
        x,
        yang,
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, user),
        context: {
            skillId: CHENZHI_QUANSHI,
            skillName: '权势',
            description: yang
                ? `阳：摸${x}张牌，令${cardFullName(card)}不可响应`
                : `阴：弃置${x}张牌，令${cardFullName(card)}不可响应`,
            options: [
                { action: 'activate', label: yang ? `阳：摸${x}张牌` : `阴：弃${x}张牌` },
                { action: 'decline', label: '不发动' },
            ],
            chenzhi_quanshi_use: use,
        },
    })
    addLog(state, `【${getGeneralName(user)}】可发动【权势】`)
    return true
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CHENZHI_QUANSHI, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CHENZHI_QUANSHI)
    state.pendingResponseQueue.shift()
    const use = ctx.chenzhi_quanshi_use as QuanshiUse | undefined
    if (!use) return
    if (!hasSkill(general, CHENZHI_QUANSHI) || !general.alive) {
        resumeQuanshiCard(state, general, use)
        return
    }
    if (String(data.action ?? '') !== 'activate') {
        resumeQuanshiCard(state, general, use)
        return
    }
    if (use.yang) {
        drawToHand(state, general, use.x)
        addLog(state, `【${getGeneralName(general)}】【权势】阳：摸${use.x}张牌`)
        finishQuanshi(state, general, use)
        return
    }
    const cands = quanshiAvailableCostIds(state, general, use.cardId)
    if (cands.length < use.x) {
        resumeQuanshiCard(state, general, use)
        return
    }
    askPickCard(state, general, CHENZHI_QUANSHI, '权势',
        `阴：弃置${use.x}张牌，令此牌不可响应`, {
            count: use.x, mode: 'discard', candidateCardIds: cands,
            extra: { chenzhi_quanshi_use: use },
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, CHENZHI_QUANSHI, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CHENZHI_QUANSHI)
    state.pendingResponseQueue.shift()
    const use = ctx.chenzhi_quanshi_use as QuanshiUse | undefined
    if (!use) return
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    if (ids.length !== use.x) {
        resumeQuanshiCard(state, general, use)
        return
    }
    const cards: Card[] = []
    for (const id of ids) {
        const detached = detachCardFromHandOrEquip(state, general, id)
        if (!('error' in detached)) cards.push(detached)
    }
    if (cards.length === use.x) {
        discardCardsOf(state, general, cards)
        addLog(state, `【${getGeneralName(general)}】【权势】阴：弃置${cards.length}张牌`)
        finishQuanshi(state, general, use)
    } else {
        // 不足则退回牌并放弃发动，避免丢牌
        for (const c of cards) {
            if (Object.values(general.equip).some((e) => e?.id === c.id)) continue
            general.hand.push(c)
        }
        resumeQuanshiCard(state, general, use)
    }
}) as ResponseHandler)

registerCardUsedHook((state, user, card) => {
    const raw = card as unknown as Record<string, unknown>
    if (!raw.__chenzhiQuanshiActivated) return
    const yang = raw.__chenzhiQuanshiYang === true
    delete raw.__chenzhiQuanshiActivated
    delete raw.__chenzhiQuanshiYang
    if (!hasSkill(user, CHENZHI_QUANSHI)) return
    if (yang && !card.didDamage) {
        user.chenzhiQuanShiFailedTurn = state.turnSerial
        addLog(state, `【${getGeneralName(user)}】【权势】阳：此牌未造成伤害，本回合失效`)
    } else if (!yang && card.didDamage) {
        user.chenzhiQuanShiFailedTurn = state.turnSerial
        addLog(state, `【${getGeneralName(user)}】【权势】阴：此牌造成伤害，本回合失效`)
    }
})

// ═════════════════════════════════════════════════════════════
// 陈祗 · 仇隙
// ═════════════════════════════════════════════════════════════

const CHENZHI_CHOUXI = 'chenzhi_chouxi'

function chouxiCount(state: GameState, general: GeneralInstance): number {
    const round = currentRound(state)
    return general.chenzhiChouxiRound === round ? (general.chenzhiChouxiCount ?? 0) : 0
}

function chouxiGainRandomDamage(state: GameState, general: GeneralInstance, x: number): Card | undefined {
    if (x <= 0) return undefined
    ensureDeck(state)
    const matches = (c: Card) => isDamageCardObj(c) && cardNameLength(c) <= x
    let pool = state.deck.filter(matches)
    let fromDiscard = false
    if (pool.length === 0) {
        pool = state.discard.filter(matches)
        fromDiscard = true
    }
    if (pool.length === 0) return undefined
    const pick = pool[Math.floor(Math.random() * pool.length)]
    if (fromDiscard) {
        const i = state.discard.findIndex((c) => c.id === pick.id)
        if (i >= 0) state.discard.splice(i, 1)
        clearCentralMark(pick)
    } else {
        const i = state.deck.findIndex((c) => c.id === pick.id)
        if (i >= 0) state.deck.splice(i, 1)
    }
    pick.noAttackLimit = true
    general.hand.push(pick)
    addLog(state, `【${getGeneralName(general)}】【仇隙】随机获得${cardFullName(pick)}（无次数限制）`)
    return pick
}

registerDamageAftershock('afterDamageSettled', 500, (ctx) => {
    const { state, target, amount } = ctx
    if (amount <= 0 || !target.alive || !hasSkill(target, CHENZHI_CHOUXI)) return
    const before = chouxiCount(state, target)
    const nextX = Math.min(4, before + 1)
    const names = damageCardNamesUpTo(nextX)
    if (names.length === 0) return
    // 受到伤害后的询问要立即结算，不能排在群伤余下目标之后
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: CHENZHI_CHOUXI,
            skillName: '仇隙',
            description: `视为使用一张无次数限制、牌名字数至多为${nextX}的伤害牌`,
            options: [
                ...names.map((n) => ({ action: `use:${n.name}`, label: `视为使用【${n.label}】（无次数限制）` })),
                { action: 'decline', label: '不发动' },
            ],
            chenzhi_chouxi_x: nextX,
            chenzhi_chouxi_names: names.map((n) => n.name),
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【仇隙】`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CHENZHI_CHOUXI, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CHENZHI_CHOUXI)
    state.pendingResponseQueue.shift()
    if (!hasSkill(general, CHENZHI_CHOUXI) || !general.alive) return
    const action = String(data.action ?? '')
    if (!action.startsWith('use:')) return
    const name = action.slice(4)
    const allowed = ctx.chenzhi_chouxi_names ?? []
    if (!allowed.includes(name)) return
    const round = currentRound(state)
    const prev = general.chenzhiChouxiRound === round ? (general.chenzhiChouxiCount ?? 0) : 0
    general.chenzhiChouxiRound = round
    general.chenzhiChouxiCount = Math.min(4, prev + 1)
    if (isAoeName(name)) {
        engineDeps().executeVirtualTrick(state, general, name as TrickCardName, CardSuit.SPADE, 1, [], false)
        addLog(state, `【${getGeneralName(general)}】【仇隙】视为使用【${name === TrickCardName.BARBARIANS ? '南蛮入侵' : '万箭齐发'}】`)
        return
    }
    const candidates = othersAlive(state, general).map((g) => indexOfGeneral(state, g))
    if (candidates.length === 0) return
    // 仇隙的选目标紧随伤害后询问，不能被群伤余下目标插队
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: CHENZHI_CHOUXI,
            skillName: '仇隙',
            description: '选择【仇隙】视为使用伤害牌的目标',
            candidateIndices: candidates,
            chenzhi_chouxi_names: [name],
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, CHENZHI_CHOUXI, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CHENZHI_CHOUXI)
    const idx = data.targetIndex as number | undefined
    const target = idx === undefined ? undefined : state.generals[idx]
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    state.pendingResponseQueue.shift()
    const name = (ctx.chenzhi_chouxi_names ?? [])[0]
    if (!name) return
    if (isSlashLikeCard({ name } as Card)) {
        const res = engineDeps().useVirtualSlash(state, general, idx!, { noLimit: true, label: '【仇隙】' })
        if (res && 'error' in res) addLog(state, `【仇隙】${res.error}`)
        else addLog(state, `【${getGeneralName(general)}】【仇隙】视为对【${getGeneralName(target)}】使用【杀】`)
    } else {
        engineDeps().executeVirtualTrick(state, general, name as TrickCardName, CardSuit.SPADE, 1, [idx!], false)
        addLog(state, `【${getGeneralName(general)}】【仇隙】视为对【${getGeneralName(target)}】使用${name === TrickCardName.DUEL ? '【决斗】' : '【火攻】'}`)
    }
}) as ResponseHandler)

registerDiscardBatchHook((state, general, count) => {
    if (!general.alive || !hasSkill(general, CHENZHI_CHOUXI)) return
    const x = chouxiCount(state, general)
    if (x <= 0) return
    // 弃置手牌数大于当前剩余手牌数
    if (count <= general.hand.length) return
    chouxiGainRandomDamage(state, general, x)
})

// ═════════════════════════════════════════════════════════════
// 谋陈琳 · 邀作 / 撰文
// ═════════════════════════════════════════════════════════════

const CHENLIN_MOU_YAOZUO = 'chenlin_mou_yaozuo'
const CHENLIN_MOU_ZHUANWEN = 'chenlin_mou_zhuanwen'

function yaozuoRefuse(state: GameState, owner: GeneralInstance, target: GeneralInstance): void {
    const turn = state.turnSerial ?? 0
    if (owner.chenlinMouYaozuoRefusedTurn !== turn) {
        owner.chenlinMouYaozuoRefusedTurn = turn
        owner.chenlinMouYaozuoRefused = []
    }
    const idx = indexOfGeneral(state, target)
    if (!(owner.chenlinMouYaozuoRefused ?? []).includes(idx)) {
        owner.chenlinMouYaozuoRefused = [...(owner.chenlinMouYaozuoRefused ?? []), idx]
    }
    addLog(state, `【${getGeneralName(target)}】未交给【${getGeneralName(owner)}】牌，本回合下次受到其伤害+1`)
}

registerSkillHandler(CHENLIN_MOU_YAOZUO, (state, general) => {
    if (!hasSkill(general, CHENLIN_MOU_YAOZUO)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '出牌阶段才能发动【邀作】' }
    const key = currentPhaseKey(state)
    if (general.chenlinMouYaozuoPhaseKey === key) return { error: '本阶段已经发动过【邀作】' }
    const others = othersAlive(state, general)
    if (others.length === 0) return { error: '没有其他角色' }
    general.chenlinMouYaozuoPhaseKey = key
    const queue = others.map((g) => indexOfGeneral(state, g))
    const ownerIndex = indexOfGeneral(state, general)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: queue[0],
        context: {
            skillId: CHENLIN_MOU_YAOZUO,
            skillName: '邀作',
            description: `是否交给【${getGeneralName(general)}】一张牌？（不交则本回合下次受到其伤害+1）`,
            options: [
                { action: 'confirm', label: '交给一张牌' },
                { action: 'decline', label: '不交' },
            ],
            chenlin_mou_yaozuo_ownerIndex: ownerIndex,
            chenlin_mou_yaozuo_queue: queue,
            chenlin_mou_yaozuo_at: 0,
        },
    })
    addLog(state, `【${getGeneralName(general)}】发动【邀作】`)
})

function startChenlinZhuanwen(state: GameState, owner: GeneralInstance, restrictOther: boolean, endPhase: boolean): boolean {
    if (!owner.alive) return false
    if (owner.hand.length <= 0) return false
    ensureDeck(state)
    if (state.deck.length <= 0) return false
    const x = Math.min(5, owner.hand.length, state.deck.length)
    const revealed = state.deck.slice(0, x)
    if (revealed.length === 0) return false
    const damage = revealed.some((c) => isDamageCardObj(c))
    const nonDamage = revealed.some((c) => !isDamageCardObj(c))
    const options: Array<{ action: string; label: string }> = []
    if (damage) options.push({ action: 'useDamage', label: '对其使用其中的伤害牌（无距离次数限制）' })
    if (nonDamage) options.push({ action: 'giveNonDamage', label: '令其获得其中的非伤害牌' })
    if (options.length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: CHENLIN_MOU_ZHUANWEN,
            skillName: '撰文',
            description: `展示牌堆顶${x}张牌并选择一项执行`,
            options,
            ...(endPhase ? { chenlin_mou_zhuanwen_endPhase: true } : {}),
            chenlin_mou_zhuanwen_revealed: revealed.map((c) => c.id),
            chenlin_mou_zhuanwen_ownerIndex: indexOfGeneral(state, owner),
            chenlin_mou_zhuanwen_target: restrictOther ? 1 : 0,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】发动【撰文】，展示牌堆顶${x}张牌：${revealed.map(cardFullName).join('、')}`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CHENLIN_MOU_YAOZUO, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CHENLIN_MOU_YAOZUO)
    state.pendingResponseQueue.shift()
    const owner = state.generals[ctx.chenlin_mou_yaozuo_ownerIndex ?? -1]
    if (!owner?.alive) return
    const action = String(data.action ?? '')
    if (action !== 'decline' && general.alive) {
        const pool = [
            ...general.hand.map((c) => ({ c, inEquip: false })),
            ...Object.values(general.equip).filter((c): c is Card => !!c).map((c) => ({ c, inEquip: true })),
        ]
        if (pool.length > 0) {
            pool.sort((a, b) => cardKeepValue(a.c) - cardKeepValue(b.c))
            const pick = pool[0]
            const detached = pick.inEquip
                ? detachCardFromHandOrEquip(state, general, pick.c.id)
                : (() => {
                    const i = general.hand.findIndex((c) => c.id === pick.c.id)
                    return i >= 0 ? general.hand.splice(i, 1)[0] : { error: '找不到该牌' }
                })()
            if (!('error' in detached)) {
                owner.hand.push(detached)
                owner.chenlinMouYaozuoFreeHandIds = [...new Set([...(owner.chenlinMouYaozuoFreeHandIds ?? []), detached.id])]
                addLog(state, `【${getGeneralName(general)}】【邀作】将${cardFullName(detached)}交给【${getGeneralName(owner)}】（不计入手牌上限）`)
            } else {
                yaozuoRefuse(state, owner, general)
            }
        } else {
            yaozuoRefuse(state, owner, general)
        }
    } else {
        yaozuoRefuse(state, owner, general)
    }
    const queue = ctx.chenlin_mou_yaozuo_queue ?? []
    let nextAt = (ctx.chenlin_mou_yaozuo_at ?? 0) + 1
    while (nextAt < queue.length) {
        const nextIdx = queue[nextAt]
        if (state.generals[nextIdx]?.alive) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: nextIdx,
                context: {
                    skillId: CHENLIN_MOU_YAOZUO,
                    skillName: '邀作',
                    description: `是否交给【${getGeneralName(owner)}】一张牌？（不交则本回合下次受到其伤害+1）`,
                    options: [
                        { action: 'confirm', label: '交给一张牌' },
                        { action: 'decline', label: '不交' },
                    ],
                    chenlin_mou_yaozuo_ownerIndex: ctx.chenlin_mou_yaozuo_ownerIndex,
                    chenlin_mou_yaozuo_queue: queue,
                    chenlin_mou_yaozuo_at: nextAt,
                },
            })
            return
        }
        nextAt += 1
    }
    // 所有角色问完：对一名其他角色发动一次「撰文」
    startChenlinZhuanwen(state, owner, true, false)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CHENLIN_MOU_ZHUANWEN, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CHENLIN_MOU_ZHUANWEN)
    state.pendingResponseQueue.shift()
    const owner = state.generals[ctx.chenlin_mou_zhuanwen_ownerIndex ?? -1]
    const action = String(data.action ?? '')
    const opts = (ctx.options as Array<{ action: string; label: string }> | undefined) ?? []
    if (!owner?.alive || !opts.some((o) => o.action === action)) {
        if (ctx.chenlin_mou_zhuanwen_endPhase) advanceTurnGuardedImpl(state)
        return
    }
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && (ctx.chenlin_mou_zhuanwen_target === 0 || i !== indexOfGeneral(state, owner)))
        .map(({ i }) => i)
    if (candidates.length === 0) {
        if (ctx.chenlin_mou_zhuanwen_endPhase) advanceTurnGuardedImpl(state)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: CHENLIN_MOU_ZHUANWEN,
            skillName: '撰文',
            description: '选择执行【撰文】所选一项的角色',
            candidateIndices: candidates,
            chenlin_mou_zhuanwen_revealed: ctx.chenlin_mou_zhuanwen_revealed,
            chenlin_mou_zhuanwen_ownerIndex: ctx.chenlin_mou_zhuanwen_ownerIndex,
            chenlin_mou_zhuanwen_option: action,
            ...(ctx.chenlin_mou_zhuanwen_endPhase ? { chenlin_mou_zhuanwen_endPhase: true } : {}),
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, CHENLIN_MOU_ZHUANWEN, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CHENLIN_MOU_ZHUANWEN)
    const idx = data.targetIndex as number | undefined
    const target = idx === undefined ? undefined : state.generals[idx]
    if (!target?.alive) return { error: '请选择一名角色' }
    state.pendingResponseQueue.shift()
    const owner = state.generals[ctx.chenlin_mou_zhuanwen_ownerIndex ?? -1]
    if (!owner?.alive) {
        if (ctx.chenlin_mou_zhuanwen_endPhase) advanceTurnGuardedImpl(state)
        return
    }
    const revealedIds = ctx.chenlin_mou_zhuanwen_revealed ?? []
    const revealed: Card[] = []
    for (const id of revealedIds) {
        const di = state.deck.findIndex((c) => c.id === id)
        if (di >= 0) revealed.push(state.deck.splice(di, 1)[0])
    }
    const option = ctx.chenlin_mou_zhuanwen_option
    const damage = revealed.filter(isDamageCardObj)
    const nonDamage = revealed.filter((c) => !isDamageCardObj(c))
    const leftover: Card[] = []
    if (option === 'useDamage') {
        leftover.push(...nonDamage)
        for (const c of damage) {
            if (!target.alive) { leftover.push(c); continue }
            const name = String(c.name)
            if (isSlashName(name)) {
                const res = engineDeps().useVirtualSlash(state, owner, idx!, {
                    noRange: true, noLimit: true, suit: c.suit, label: '【撰文】',
                })
                if (res && 'error' in res) leftover.push(c)
                else leftover.push(c)
            } else if (isAoeName(name)) {
                engineDeps().executeVirtualTrick(state, owner, name as TrickCardName, c.suit, c.value, [], false)
                leftover.push(c)
            } else {
                engineDeps().executeVirtualTrick(state, owner, name as TrickCardName, c.suit, c.value, [idx!], false)
                leftover.push(c)
            }
        }
        addLog(state, `【${getGeneralName(owner)}】【撰文】对【${getGeneralName(target)}】使用其中的伤害牌`)
    } else {
        leftover.push(...damage)
        if (nonDamage.length > 0) target.hand.push(...nonDamage)
        addLog(state, `【${getGeneralName(owner)}】【撰文】令【${getGeneralName(target)}】获得其中的非伤害牌`)
    }
    if (leftover.length > 0) enterDiscardPile(state, ...leftover)
    if (ctx.chenlin_mou_zhuanwen_endPhase) advanceTurnGuardedImpl(state)
}) as ResponseHandler)

/** 结束阶段：谋陈琳可发动「撰文」 */
export function maybeChenlinMouZhuanwenEnd(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, CHENLIN_MOU_ZHUANWEN)) return false
    return startChenlinZhuanwen(state, general, false, true)
}

// 邀作拒绝交牌的角色：本回合下一次受到谋陈琳造成的伤害 +1
registerDamageModifyHook('amount', 150, (ctx) => {
    const { state, attacker, target } = ctx
    if (!attacker || !target || !hasSkill(attacker, CHENLIN_MOU_YAOZUO)) return 0
    const turn = state.turnSerial ?? 0
    if (attacker.chenlinMouYaozuoRefusedTurn !== turn) return 0
    const refused = attacker.chenlinMouYaozuoRefused ?? []
    const idx = indexOfGeneral(state, target)
    if (!refused.includes(idx)) return 0
    attacker.chenlinMouYaozuoRefused = refused.filter((i) => i !== idx)
    addLog(state, `【${getGeneralName(target)}】未交牌，本次受到【${getGeneralName(attacker)}】的伤害+1`)
    return 1
})

// ═════════════════════════════════════════════════════════════
// 谋关羽 · 冠武 / 威势 / 倨傲
// ═════════════════════════════════════════════════════════════

const GUANYU_MOU_GUANWU = 'guanyu_mou_guanwu'
const GUANYU_MOU_WEISHI = 'guanyu_mou_weishi'
const GUANYU_MOU_JUAO = 'guanyu_mou_juao'

function guanyuMouObtainGreenDragon(state: GameState, general: GeneralInstance): void {
    const hasAlready = general.hand.some((c) => c.name === EquipmentCardName.GREEN_DRAGON)
        || Object.values(general.equip).some((c) => c?.name === EquipmentCardName.GREEN_DRAGON)
    if (hasAlready) return
    // 1. 场上
    for (const holder of state.generals) {
        if (!holder.alive) continue
        for (const slot of Object.keys(holder.equip) as Array<keyof typeof holder.equip>) {
            const card = holder.equip[slot]
            if (card?.name !== EquipmentCardName.GREEN_DRAGON) continue
            clearEquipSlot(state, holder, slot)
            general.hand.push(card)
            addLog(state, `【${getGeneralName(general)}】【冠武】从【${getGeneralName(holder)}】场上获得${cardFullName(card)}`)
            return
        }
    }
    // 2. 弃牌堆
    const di = state.discard.findIndex((c) => c.name === EquipmentCardName.GREEN_DRAGON)
    if (di >= 0) {
        const card = state.discard.splice(di, 1)[0]
        clearCentralMark(card)
        general.hand.push(card)
        addLog(state, `【${getGeneralName(general)}】【冠武】从弃牌堆获得${cardFullName(card)}`)
        return
    }
    // 3. 牌堆
    ensureDeck(state)
    const ki = state.deck.findIndex((c) => c.name === EquipmentCardName.GREEN_DRAGON)
    if (ki >= 0) {
        const card = state.deck.splice(ki, 1)[0]
        general.hand.push(card)
        addLog(state, `【${getGeneralName(general)}】【冠武】从牌堆获得${cardFullName(card)}`)
    }
}

registerCardUsedHook((state, user, card) => {
    if (!hasSkill(user, GUANYU_MOU_GUANWU)) return
    if (!isSlashLikeCard(card)) return
    const round = currentRound(state)
    if (user.guanyuMouGuanwuRound !== round) {
        user.guanyuMouGuanwuRound = round
        user.guanyuMouGuanwuSlashCount = 0
    }
    user.guanyuMouGuanwuSlashCount = (user.guanyuMouGuanwuSlashCount ?? 0) + 1
})

// 冠武：本轮每使用两张【杀】后，本轮通过【杀】造成的伤害 +1
registerDamageModifyHook('amount', 160, (ctx) => {
    const { state, attacker, opts } = ctx
    if (!attacker || !opts?.fromSlash || !hasSkill(attacker, GUANYU_MOU_GUANWU)) return 0
    const round = currentRound(state)
    if (attacker.guanyuMouGuanwuRound !== round) return 0
    const count = attacker.guanyuMouGuanwuSlashCount ?? 0
    return Math.floor(count / 2)
})

// ── 威势①：成为其他角色非伤害牌目标后，弃置半数手牌（向上取整）令此牌无效 ──

interface WeishiUse {
    playerId: string
    cardId: string
    replayTargetIndices: number[]
    targetPositions: number[]
    extra: Record<string, unknown>
    invalid: number[]
    asked: number[]
}

function weishiCandidateOwner(state: GameState, user: GeneralInstance | undefined, use: WeishiUse): GeneralInstance | undefined {
    const turn = state.turnSerial ?? 0
    return use.targetPositions
        .map((i) => state.generals[i])
        .find((t) => !!t && t.alive && t !== user && !use.asked.includes(indexOfGeneral(state, t))
            && hasSkill(t, GUANYU_MOU_WEISHI) && t.guanyuMouWeishi1Turn !== turn
            && t.hand.length > 0)
}

function askNextWeishi(state: GameState, use: WeishiUse): boolean {
    const user = state.generals.find((g) => g.playerId === use.playerId)
    const owner = weishiCandidateOwner(state, user, use)
    if (!owner) return false
    const ownerIdx = indexOfGeneral(state, owner)
    use.asked.push(ownerIdx)
    const count = Math.ceil(owner.hand.length / 2)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: GUANYU_MOU_WEISHI,
            skillName: '威势',
            description: `是否弃置${count}张手牌，令此牌对你无效？`,
            options: [
                { action: 'confirm', label: `弃置${count}张手牌令此牌无效` },
                { action: 'decline', label: '不发动' },
            ],
            guanyu_mou_weishi_use: { kind: 'invalidate', use },
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【威势】`)
    return true
}

function resumeWeishiUse(state: GameState, use: WeishiUse): void {
    const user = state.generals.find((g) => g.playerId === use.playerId)
    if (!user?.alive) return
    // 被无效的目标剔除由 card-use 的 __weishiInvalid 处理；这里只负责重新用牌
    resumeCardUseImpl(state, use.playerId, {
        cardId: use.cardId,
        targetIndices: use.replayTargetIndices,
        extra: { ...use.extra, __weishiResume: true, __weishiInvalid: use.invalid },
    })
}

function nextWeishiOrResume(state: GameState, use: WeishiUse): void {
    if (askNextWeishi(state, use)) return
    resumeWeishiUse(state, use)
}

/** 用牌前的威势①询问；返回 true 表示本次用牌已挂起 */
export function maybeGuanyuMouWeishiDefer(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
    extra: Record<string, unknown> | undefined,
    targetIndices: number[],
): boolean {
    if (extra?.__weishiResume) return false
    if (targets.length === 0) return false
    if (isDamageCardName(card)) return false
    const use: WeishiUse = {
        playerId: user.playerId,
        cardId: card.id,
        replayTargetIndices: [...targetIndices],
        targetPositions: targets.map((t) => indexOfGeneral(state, t)).filter((i) => i >= 0),
        extra: { ...(extra ?? {}) },
        invalid: [],
        asked: [],
    }
    if (!weishiCandidateOwner(state, user, use)) return false
    return askNextWeishi(state, use)
}

// ── 威势②：其他角色使用目标包括你的伤害牌结算后，可摸两张牌，并可对其使用一张【杀】 ──

interface WeishiAttackUse {
    kind: 'attack'
    ownerIndex: number
    userIndex: number
    cardId: string
}

registerCardUsedHook((state, user, card, targets) => {
    if (!targets || targets.length === 0) return
    if (!isDamageCardName(card)) return
    const turn = state.turnSerial ?? 0
    const owner = state.generals.find((g, i) => g.alive && g !== user
        && hasSkill(g, GUANYU_MOU_WEISHI) && targets.includes(g) && g.guanyuMouWeishi2Turn !== turn)
    if (!owner) return
    const ownerIdx = indexOfGeneral(state, owner)
    const userIdx = indexOfGeneral(state, user)
    if (ownerIdx < 0 || userIdx < 0) return
    owner.guanyuMouWeishi2Turn = turn
    const use: WeishiAttackUse = { kind: 'attack', ownerIndex: ownerIdx, userIndex: userIdx, cardId: card.id }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: GUANYU_MOU_WEISHI,
            skillName: '威势',
            description: `【${getGeneralName(user)}】的${cardFullName(card)}目标包括你并已结算：摸两张牌，并可对其使用一张【杀】`,
            options: [
                { action: 'confirm', label: '摸两张牌，并可对其使用【杀】' },
                { action: 'decline', label: '不发动' },
            ],
            guanyu_mou_weishi_use: use,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【威势】`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, GUANYU_MOU_WEISHI, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, GUANYU_MOU_WEISHI)
    state.pendingResponseQueue.shift()
    const raw = ctx.guanyu_mou_weishi_use as (WeishiUse | WeishiAttackUse & { use: WeishiUse }) | undefined
    if (!raw) return
    if ((raw as { kind?: string }).kind === 'invalidate') {
        const use = ((raw as { use?: WeishiUse }).use) ?? (raw as unknown as WeishiUse)
        if (!use) return
        const action = String(data.action ?? '')
        if (action === 'confirm' && general.alive && hasSkill(general, GUANYU_MOU_WEISHI)
            && general.hand.length > 0 && general.guanyuMouWeishi1Turn !== state.turnSerial) {
            general.guanyuMouWeishi1Turn = state.turnSerial
            const count = Math.ceil(general.hand.length / 2)
            // 「弃置半数手牌」具体弃哪几张由发动者本人选择（人工选牌）
            askPickCard(state, general, GUANYU_MOU_WEISHI, '威势',
                `弃置${count}张手牌，令此牌对你无效`, {
                    count,
                    mode: 'discard',
                    candidateCardIds: general.hand.map((c) => c.id),
                    extra: {
                        guanyu_mou_weishi_use: {
                            kind: 'invalidate', use, ownerIndex: indexOfGeneral(state, general), count,
                        },
                    },
                })
            return
        }
        nextWeishiOrResume(state, use)
        return
    }
    // 威势②
    const use = raw as WeishiAttackUse
    if (String(data.action ?? '') !== 'confirm') return
    const owner = state.generals[use.ownerIndex]
    const user = state.generals[use.userIndex]
    if (!owner?.alive || !user?.alive) return
    drawToHand(state, owner, 2)
    addLog(state, `【${getGeneralName(owner)}】【威势】摸两张牌`)
    if (!slashTargetsInRange(state, owner).includes(use.userIndex)) return
    const usable = owner.hand.filter((c) => isCardUsableAsAttack(owner, c))
    if (usable.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: use.ownerIndex,
        context: {
            skillId: GUANYU_MOU_WEISHI,
            skillName: '威势',
            description: `选择一张【杀】对【${getGeneralName(user)}】使用`,
            candidateCardIds: usable.map((c) => c.id),
            count: 1,
            mode: 'use',
            guanyu_mou_weishi_use: use,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, GUANYU_MOU_WEISHI, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, GUANYU_MOU_WEISHI)
    const raw = ctx.guanyu_mou_weishi_use as
        | (WeishiAttackUse | { kind: 'invalidate'; use: WeishiUse; ownerIndex: number; count: number })
        | undefined
    if (raw?.kind === 'invalidate') {
        const use = raw.use
        const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
        const count = raw.count
        if (ids.length !== count) return { error: `【威势】需要弃置${count}张手牌` }
        if (!ids.every((id) => general.hand.some((c) => c.id === id))) return { error: '所选牌不在手牌中' }
        state.pendingResponseQueue.shift()
        const discarded = ids.map((id) => general.hand.find((c) => c.id === id)!).filter(Boolean)
        for (const c of discarded) {
            const i = general.hand.findIndex((h) => h.id === c.id)
            if (i >= 0) general.hand.splice(i, 1)
        }
        discardCardsOf(state, general, discarded)
        use.invalid = [...use.invalid, raw.ownerIndex]
        addLog(state, `【${getGeneralName(general)}】【威势】弃置${discarded.length}张手牌，令此牌对其无效`)
        nextWeishiOrResume(state, use)
        return
    }
    state.pendingResponseQueue.shift()
    const use = raw as WeishiAttackUse | undefined
    if (!use || use.kind !== 'attack') return
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    const id = ids[0]
    if (!id) return
    const idx = general.hand.findIndex((c) => c.id === id)
    const target = state.generals[use.userIndex]
    if (idx < 0 || !target?.alive) return
    const card = general.hand[idx]
    if (!isCardUsableAsAttack(general, card)) return
    const res = engineDeps().dispatchCardUse(state, general, card, idx, [target])
    if (res && 'error' in res) addLog(state, `【威势】${res.error}`)
}) as ResponseHandler)

// ── 倨傲：出牌阶段限一次，弃一张牌，视为对攻击范围内任意名其他角色使用无次数限制的【杀】或普通锦囊牌 ──

const JUAO_TRICK_OPTIONS: Array<{ action: string; label: string; name: TrickCardName }> = [
    { action: 'trick:duel', label: '视为使用【决斗】', name: TrickCardName.DUEL },
    { action: 'trick:fire_attack', label: '视为使用【火攻】', name: TrickCardName.FIRE_ATTACK },
    { action: 'trick:barbarians', label: '视为使用【南蛮入侵】', name: TrickCardName.BARBARIANS },
    { action: 'trick:arrows', label: '视为使用【万箭齐发】', name: TrickCardName.ARROWS },
    { action: 'trick:dismantle', label: '视为使用【过河拆桥】', name: TrickCardName.DISMANTLE },
    { action: 'trick:steal', label: '视为使用【顺手牵羊】', name: TrickCardName.STEAL },
    { action: 'trick:draw_two', label: '视为使用【无中生有】', name: TrickCardName.DRAW_TWO },
    { action: 'trick:harvest', label: '视为使用【五谷丰登】', name: TrickCardName.HARVEST },
    { action: 'trick:peach_garden', label: '视为使用【桃园结义】', name: TrickCardName.PEACH_GARDEN },
    { action: 'trick:iron_chain', label: '视为使用【铁索连环】', name: TrickCardName.IRON_CHAIN },
]

function juaoCandidates(state: GameState, general: GeneralInstance): number[] {
    const selfIdx = indexOfGeneral(state, general)
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && getAttackRange(general, g, state.generals).inRange)
        .map(({ i }) => i)
}

function juaoDiscardableIds(general: GeneralInstance): string[] {
    const ids = general.hand.map((c) => c.id)
    for (const c of Object.values(general.equip)) if (c) ids.push(c.id)
    return ids
}

registerSkillHandler(GUANYU_MOU_JUAO, (state, general) => {
    if (!hasSkill(general, GUANYU_MOU_JUAO)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '出牌阶段才能发动【倨傲】' }
    if (general.guanyuMouJuaoPhaseKey === currentPhaseKey(state)) return { error: '本阶段已经发动过【倨傲】' }
    if (juaoDiscardableIds(general).length === 0) return { error: '没有可以弃置的牌' }
    if (juaoCandidates(state, general).length === 0) return { error: '攻击范围内没有其他角色' }
    const options = [
        { action: 'slash', label: '视为使用【杀】（无次数限制）' },
        ...JUAO_TRICK_OPTIONS.map((o) => ({ action: o.action, label: o.label })),
        { action: 'decline', label: '不发动' },
    ]
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: GUANYU_MOU_JUAO,
            skillName: '倨傲',
            description: '弃置一张牌，视为对攻击范围内任意名其他角色使用一张无次数限制的【杀】或普通锦囊牌',
            options,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【倨傲】`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, GUANYU_MOU_JUAO, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, GUANYU_MOU_JUAO)
    state.pendingResponseQueue.shift()
    const action = String(data.action ?? '')
    if (action === 'decline' || !general.alive || !hasSkill(general, GUANYU_MOU_JUAO)) return
    const isSlash = action === 'slash'
    const trickOpt = JUAO_TRICK_OPTIONS.find((o) => o.action === action)
    if (!isSlash && !trickOpt) return
    const name = isSlash ? 'slash' : trickOpt!.name
    general.guanyuMouJuaoPhaseKey = currentPhaseKey(state)
    const ids = juaoDiscardableIds(general)
    const picked = [...general.hand].sort((a, b) => cardKeepValue(a) - cardKeepValue(b))[0]
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: GUANYU_MOU_JUAO,
            skillName: '倨傲',
            description: '弃置一张牌作为【倨傲】的代价',
            count: 1,
            mode: 'discard',
            candidateCardIds: ids,
            guanyu_mou_juao_name: String(name),
        },
    })
    void picked
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, GUANYU_MOU_JUAO, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, GUANYU_MOU_JUAO)
    state.pendingResponseQueue.shift()
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    const id = ids[0]
    if (id) {
        const detached = detachCardFromHandOrEquip(state, general, id)
        if (!('error' in detached)) discardCardsOf(state, general, [detached])
    }
    const cands = juaoCandidates(state, general)
    if (cands.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: GUANYU_MOU_JUAO,
            skillName: '倨傲',
            description: '选择攻击范围内的任意名其他角色作为目标',
            candidateIndices: cands,
            guanyu_mou_juao_name: ctx.guanyu_mou_juao_name,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, GUANYU_MOU_JUAO, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, GUANYU_MOU_JUAO)
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    const raw = [
        ...((data.targetIndices as number[] | undefined) ?? []),
        ...(data.targetIndex !== undefined ? [data.targetIndex as number] : []),
    ]
    const picks = [...new Set(raw)].filter((i) => cands.includes(i) && state.generals[i]?.alive)
    if (picks.length === 0) return { error: '请至少选择一名攻击范围内的其他角色' }
    state.pendingResponseQueue.shift()
    const name = ctx.guanyu_mou_juao_name ?? 'slash'
    for (const idx of picks) {
        const t = state.generals[idx]
        if (t?.alive) t.guanyuMouJuaoOwner = indexOfGeneral(state, general)
    }
    const label = name === 'slash' ? '【杀】' : `【${JUAO_TRICK_OPTIONS.find((o) => o.name === name)?.label.replace('视为使用', '').replace('【', '').replace('】', '') ?? name}】`
    addLog(state, `【${getGeneralName(general)}】【倨傲】视为对${picks.map((i) => `【${getGeneralName(state.generals[i])}】`).join('、')}使用${label}`)
    if (name === 'slash') {
        const vc: Card = {
            id: `virtual_juao_slash_${state.log.length}_${indexOfGeneral(state, general)}`,
            suit: CardSuit.NONE,
            value: 1,
            category: CardCategory.BASIC,
            name: BasicCardName.ATTACK,
            virtual: true,
            noRange: true,
            noAttackLimit: true,
            slashMaxTargetsOverride: picks.length,
        }
        virtualCardRegistry.set(vc.id, vc)
        const res = handleBasicCard(state, general, vc, -1, picks.map((i) => state.generals[i]))
        if (res && 'error' in res) addLog(state, `【倨傲】${res.error}`)
        return
    }
    const trick = name as TrickCardName
    const vc: Card = {
        id: `virtual_juao_trick_${state.log.length}_${indexOfGeneral(state, general)}`,
        suit: CardSuit.NONE,
        value: 1,
        category: CardCategory.TRICK,
        trickType: TrickType.INSTANT,
        name: trick,
        virtual: true,
    }
    virtualCardRegistry.set(vc.id, vc)
    if (isAoeName(trick)) {
        engineDeps().executeVirtualTrick(state, general, trick, CardSuit.NONE, 1, [], false)
    } else {
        engineDeps().executeVirtualTrick(state, general, trick, CardSuit.NONE, 1, picks, false)
    }
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 谋骆统 · 举策 / 抗明
// ═════════════════════════════════════════════════════════════

const LUOTONG_MOU_JUCE = 'luotong_mou_juce'
const LUOTONG_MOU_KANGMING = 'luotong_mou_kangming'

interface JuceUse {
    userIndex: number
    cardId: string
    targetIndices: number[]
    extra: Record<string, unknown>
    candidates: number[]
}

function resumeJuceUse(state: GameState, use: JuceUse, extraTarget?: number): void {
    const user = state.generals[use.userIndex]
    if (!user?.alive) return
    const targetIndices = [...use.targetIndices]
    if (extraTarget !== undefined && !targetIndices.includes(extraTarget)) targetIndices.push(extraTarget)
    resumeCardUseImpl(state, user.playerId, {
        cardId: use.cardId,
        targetIndices,
        extra: { ...use.extra, __luotongMouJuceResume: true },
    })
}

/** 用牌前询问是否发动举策；返回 true 表示已挂起 */
export function maybeLuotongMouJuceDefer(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
    extra: Record<string, unknown> | undefined,
    targetIndices: number[],
): boolean {
    if (extra?.__luotongMouJuceResume) return false
    if (!hasSkill(user, LUOTONG_MOU_JUCE)) return false
    if (!isBasicOrOrdinaryTrick(card)) return false
    if (user.luotongMouJuceTurn === state.turnSerial) return false
    if (state.activeGeneralIndex !== indexOfGeneral(state, user)) return false
    if (targets.length === 0 && targetIndices.length === 0) return false
    const already = targets.map((t) => indexOfGeneral(state, t))
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, user) && !already.includes(i))
        .map(({ i }) => i)
    if (candidates.length === 0) return false
    user.luotongMouJuceTurn = state.turnSerial
    const use: JuceUse = {
        userIndex: indexOfGeneral(state, user),
        cardId: card.id,
        targetIndices: targetIndices.length > 0 ? [...targetIndices] : already,
        extra: { ...(extra ?? {}) },
        candidates,
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, user),
        context: {
            skillId: LUOTONG_MOU_JUCE,
            skillName: '举策',
            description: `本回合第一张${cardFullName(card)}指定目标：可多选择一名角色为目标（其下个回合首张基本牌/普通锦囊须额外指定你）`,
            options: [
                { action: 'confirm', label: '多选择一名目标' },
                { action: 'decline', label: '不发动' },
            ],
            luotong_mou_juce_use: use,
        },
    })
    addLog(state, `【${getGeneralName(user)}】可发动【举策】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, LUOTONG_MOU_JUCE, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, LUOTONG_MOU_JUCE)
    state.pendingResponseQueue.shift()
    const use = ctx.luotong_mou_juce_use as JuceUse | undefined
    if (!use) return
    if (String(data.action ?? '') !== 'confirm') {
        resumeJuceUse(state, use)
        return
    }
    const cands = use.candidates.filter((i) => state.generals[i]?.alive)
    if (cands.length === 0) {
        resumeJuceUse(state, use)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: generalIndex(state, general),
        context: {
            skillId: LUOTONG_MOU_JUCE,
            skillName: '举策',
            description: '选择额外指定的一名角色',
            candidateIndices: cands,
            luotong_mou_juce_use: use,
        },
    })
}) as ResponseHandler)

function generalIndex(state: GameState, general: GeneralInstance): number {
    return state.generals.indexOf(general)
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, LUOTONG_MOU_JUCE, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, LUOTONG_MOU_JUCE)
    const idx = data.targetIndex as number | undefined
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    if (idx === undefined || !cands.includes(idx) || !state.generals[idx]?.alive) return { error: '请选择一名角色' }
    state.pendingResponseQueue.shift()
    const use = ctx.luotong_mou_juce_use as JuceUse | undefined
    if (!use) return
    const target = state.generals[idx]
    target.luotongMouJuceOwner = use.userIndex
    target.luotongMouJuceTurnSerial = (state.turnSerial ?? 0) + 1
    addLog(state, `【${getGeneralName(general)}】【举策】额外指定【${getGeneralName(target)}】为目标`)
    resumeJuceUse(state, use, idx)
}) as ResponseHandler)

function kangmingDisabled(state: GameState, general: GeneralInstance): boolean {
    if (general.luotongMouKangmingDisabledUntilOwnTurn) return true
    return general.luotongMouKangmingDisabledTurn === state.turnSerial
}

function kangmingShownNames(state: GameState, general: GeneralInstance): string[] {
    return general.luotongMouKangmingShownTurn === state.turnSerial
        ? (general.luotongMouKangmingShownNames ?? [])
        : []
}

function kangmingUsableCards(state: GameState, owner: GeneralInstance, user: GeneralInstance): Card[] {
    const userIdx = indexOfGeneral(state, user)
    if (!user?.alive) return []
    const shown = kangmingShownNames(state, owner)
    const inRange = slashTargetsInRange(state, owner).includes(userIdx)
    return owner.hand.filter((c) => {
        if (shown.includes(String(c.name))) return false
        if (isSlashLikeCard(c)) return inRange && isCardUsableAsAttack(owner, c)
        if (!isOrdinaryTrickCard(c)) return false
        if (c.name === TrickCardName.NEGATE) return false
        return true
    })
}

interface KangmingUse {
    ownerIndex: number
    userIndex: number
    cardIds: string[]
}

registerCardUsedHook((state, user, card, targets) => {
    if (!targets || targets.length === 0) return
    for (const owner of state.generals) {
        if (!owner.alive) continue
        if (!hasSkill(owner, LUOTONG_MOU_KANGMING)) continue
        if (!targets.includes(owner)) continue
        if (kangmingDisabled(state, owner)) continue
        const ownerIdx = indexOfGeneral(state, owner)
        const userIdx = indexOfGeneral(state, user)
        if (ownerIdx < 0 || userIdx < 0) continue
        drawToHand(state, owner, 1)
        addLog(state, `【${getGeneralName(owner)}】【抗明】${cardFullName(card)}结算结束，摸一张牌`)
        const usable = kangmingUsableCards(state, owner, user)
        const use: KangmingUse = { ownerIndex: ownerIdx, userIndex: userIdx, cardIds: usable.map((c) => c.id) }
        const options: Array<{ action: string; label: string }> = []
        if (usable.length > 0) {
            options.push({ action: 'show', label: '展示一张【杀】或普通锦囊牌，视为对使用者使用' })
        }
        options.push({ action: 'draw2', label: '摸两张牌，此技能失效直到你的回合开始或结束' })
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: ownerIdx,
            context: {
                skillId: LUOTONG_MOU_KANGMING,
                skillName: '抗明',
                description: '选择一项：1.展示一张本回合未以此法展示过的牌，视为对使用者使用；2.摸两张牌，此技能失效',
                options,
                luotong_mou_kangming_use: use,
                luotong_mou_kangming_cardIds: use.cardIds,
            },
        })
    }
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, LUOTONG_MOU_KANGMING, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, LUOTONG_MOU_KANGMING)
    state.pendingResponseQueue.shift()
    const use = ctx.luotong_mou_kangming_use as KangmingUse | undefined
    if (!use || !general.alive || !hasSkill(general, LUOTONG_MOU_KANGMING)) return
    const action = String(data.action ?? '')
    if (action === 'show') {
        const ids = (ctx.luotong_mou_kangming_cardIds ?? []).filter((id) => general.hand.some((c) => c.id === id))
        if (ids.length === 0) {
            // 无牌可展示时按选项 2 处理
            finishKangmingDraw2(state, general)
            return
        }
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: LUOTONG_MOU_KANGMING,
                skillName: '抗明',
                description: '展示一张本回合未以此法展示过的【杀】或普通锦囊牌，视为对使用者使用',
                candidateCardIds: ids,
                count: 1,
                mode: 'use',
                luotong_mou_kangming_use: use,
            },
        })
        return
    }
    finishKangmingDraw2(state, general)
}) as ResponseHandler)

function finishKangmingDraw2(state: GameState, general: GeneralInstance): void {
    drawToHand(state, general, 2)
    const ownTurn = state.generals[state.activeGeneralIndex] === general
    if (ownTurn) {
        general.luotongMouKangmingDisabledTurn = state.turnSerial
    } else {
        general.luotongMouKangmingDisabledUntilOwnTurn = true
    }
    addLog(state, `【${getGeneralName(general)}】【抗明】摸两张牌，此技能失效直到${ownTurn ? '你的回合结束' : '你的回合开始'}`)
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, LUOTONG_MOU_KANGMING, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, LUOTONG_MOU_KANGMING)
    state.pendingResponseQueue.shift()
    const use = ctx.luotong_mou_kangming_use as KangmingUse | undefined
    const id = ((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))[0]
    const idx = id ? general.hand.findIndex((c) => c.id === id) : -1
    if (!use || idx < 0 || !general.alive) {
        if (general.alive) finishKangmingDraw2(state, general)
        return
    }
    const card = general.hand[idx]
    const user = state.generals[use.userIndex]
    const shown = kangmingShownNames(state, general)
    if (!user?.alive || !isBasicOrOrdinaryTrick(card) || shown.includes(String(card.name))) {
        finishKangmingDraw2(state, general)
        return
    }
    general.luotongMouKangmingShownTurn = state.turnSerial
    general.luotongMouKangmingShownNames = [...shown, String(card.name)]
    addLog(state, `【${getGeneralName(general)}】【抗明】展示${cardFullName(card)}，视为对【${getGeneralName(user)}】使用`)
    if (isSlashLikeCard(card)) {
        const res = engineDeps().useVirtualSlash(state, general, use.userIndex, {
            suit: card.suit, label: '【抗明】',
        })
        if (res && 'error' in res) addLog(state, `【抗明】${res.error}`)
    } else {
        const trick = card.name as TrickCardName
        if (isAoeName(trick)) {
            engineDeps().executeVirtualTrick(state, general, trick, card.suit, card.value, [], false)
        } else {
            engineDeps().executeVirtualTrick(state, general, trick, card.suit, card.value, [use.userIndex], false)
        }
    }
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 谋吕蒙 · 横野 / 英博
// ═════════════════════════════════════════════════════════════

const LVMENG_MOU_HENGYE = 'lvmeng_mou_hengye'
const LVMENG_MOU_YINGBO = 'lvmeng_mou_yingbo'

function hengyeValues(general: GeneralInstance): number[] {
    return [
        general.lvmengMouHengyeDraw ?? 0,
        general.lvmengMouHengyeSha ?? 0,
        general.lvmengMouHengyeRange ?? 0,
        general.lvmengMouHengyeHandLimit ?? 0,
    ]
}

function hengyeMaxed(general: GeneralInstance): boolean {
    return hengyeValues(general).some((v) => v >= 3)
}

registerDamageAftershock('afterDamageSettled', 510, (ctx) => {
    const { state, attacker, amount } = ctx
    if (amount <= 0 || !attacker?.alive || !hasSkill(attacker, LVMENG_MOU_HENGYE)) return
    if (!ctx.target || (!ctx.target.alive && ctx.target.hp > 0)) return
    attacker.lvmengMouHengyeDraw = Math.min(3, (attacker.lvmengMouHengyeDraw ?? 0) + 1)
    attacker.lvmengMouHengyeSha = Math.min(3, (attacker.lvmengMouHengyeSha ?? 0) + 1)
    attacker.lvmengMouHengyeRange = Math.min(3, (attacker.lvmengMouHengyeRange ?? 0) + 1)
    attacker.lvmengMouHengyeHandLimit = Math.min(3, (attacker.lvmengMouHengyeHandLimit ?? 0) + 1)
    addLog(state, `【${getGeneralName(attacker)}】【横野】造成伤害后，四项数值各+1（当前${hengyeValues(attacker).join('/')}）`)
})

// 英博：使用伤害牌时登记本轮牌名；首次使用的牌不可响应并在结算后可交出，已出现过的牌改为火伤且+1
registerCardDeclaredHook((state, user, card) => {
    if (!isDamageCardName(card)) return
    const round = currentRound(state)
    if (state.yingboUsedRound !== round) {
        state.yingboUsedRound = round
        state.yingboUsedNames = []
    }
    const used = state.yingboUsedNames ?? []
    const name = String(card.name)
    const usedBefore = used.includes(name)
    if (hasSkill(user, LVMENG_MOU_YINGBO)) {
        if (usedBefore) {
            card.yingboFire = true
            card.yingboBonus = true
            addLog(state, `【${getGeneralName(user)}】【英博】本轮已有角色使用过${cardFullName(card)}，此牌改为火属性且伤害+1`)
        } else {
            card.unavoidable = true
            card.yingboGiveOwner = indexOfGeneral(state, user)
        }
    }
    if (!usedBefore) state.yingboUsedNames = [...used, name]
})

registerCardUsedHook((state, user, card) => {
    if (card.yingboGiveOwner === undefined) return
    const ownerIdx = card.yingboGiveOwner
    delete card.yingboGiveOwner
    const owner = state.generals[ownerIdx]
    if (!owner?.alive || !hasSkill(owner, LVMENG_MOU_YINGBO)) return
    const center = state.discard.find((c) => c.id === card.id)
    if (!center) return
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== ownerIdx)
        .map(({ i }) => i)
    if (cands.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: LVMENG_MOU_YINGBO,
            skillName: '英博',
            description: `可将${cardFullName(card)}交给一名其他角色`,
            candidateIndices: cands,
            lvmeng_mou_yingbo_cardId: card.id,
            lvmeng_mou_yingbo_ownerIndex: ownerIdx,
        },
    })
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, LVMENG_MOU_YINGBO, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, LVMENG_MOU_YINGBO)
    state.pendingResponseQueue.shift()
    if (data.action === 'decline' || data.targetIndex === undefined) return
    const target = state.generals[data.targetIndex as number]
    const cardId = ctx.lvmeng_mou_yingbo_cardId
    const di = cardId ? state.discard.findIndex((c) => c.id === cardId) : -1
    const card = di >= 0 ? state.discard[di] : undefined
    if (!target?.alive || !card || target === general) return
    state.discard.splice(di, 1)
    clearCentralMark(card)
    target.hand.push(card)
    addLog(state, `【${getGeneralName(general)}】【英博】将${cardFullName(card)}交给【${getGeneralName(target)}】`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 回合开始时统一处理：冠武 / 横野回血 / 抗明解锁 / 旧标记清理
// ═════════════════════════════════════════════════════════════

export function maybeFiveNewGeneralsTurnStart(state: GameState, general: GeneralInstance): void {
    if (!general.alive) return
    if (hasSkill(general, GUANYU_MOU_GUANWU)) guanyuMouObtainGreenDragon(state, general)
    if (hasSkill(general, LVMENG_MOU_HENGYE) && hengyeMaxed(general) && general.hp < general.maxHp) {
        recoverHp(state, general, 1)
        addLog(state, `【${getGeneralName(general)}】【横野】有数值已达+3，回合开始时回复1点体力（${general.hp}/${general.maxHp}）`)
    }
    if (general.luotongMouKangmingDisabledUntilOwnTurn) {
        general.luotongMouKangmingDisabledUntilOwnTurn = false
        addLog(state, `【${getGeneralName(general)}】【抗明】回合开始，技能失效解除`)
    }
}