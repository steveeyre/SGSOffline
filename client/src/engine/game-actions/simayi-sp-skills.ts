/**
 * 技能实现：SP司马懿（蓄谋 / 伏枭 / 蓄逆）。
 *
 * 口径与差异（与 generals.ts 的文本一一对应）：
 *
 * 蓄谋（规则）：蓄谋牌存放在 `general.xumouCards`（与 `judgeZone` 分列，口径上视为「判定区内的蓄谋牌」）。
 *   判定阶段开始时按「后置入先」处理：本实现只弹一次询问——「使用最后置入的那张（仅【杀】/【桃】/【酒】）
 *   或把全部蓄谋牌置入弃牌堆」；同一判定阶段内不能再用同名蓄谋牌的规则用 `xumouUsedNames` 记录。
 *   【差异】不能逐张处理、也不能使用非基本牌的蓄谋牌（锦囊的目标筛选与无懈窗口没有通用入口）；
 *   蓄谋牌不占用 `judgeZone`，因此不会被按判定区检索的牌取走，只能通过本模块的接口移动。
 *
 * 伏枭（被动）：其他角色用牌指定司马懿为目标且其正面朝上时询问：翻面并令此牌无效。
 *   无效的落地方式与【空城】一致——把司马懿从目标里摘掉后重新 dispatch；只剩他一个目标就整张作废进弃牌堆。
 *   回合结束时若司马懿背面朝上，回复 1 点体力（`maybeFuxiaoTurnEnd`，由 turn-finish 调用）。
 *
 * 蓄逆（被动）：
 *   ② 「你翻至正面时，可以获得任意张蓄谋牌并令一名角色执行一个额外的判定阶段，此阶段内你视为拥有鬼才」
 *      —— 翻面统一走 `flipGeneral`，在翻至正面的分支里调 `maybeXuyingFlipUp`：先收下全部蓄谋牌，
 *      再令选定角色跑一次 `runJudgePhase`（判定其判定区里的牌），期间给司马懿挂 `tempSkills: simayi_guicai`，
 *      到该回合结束再清掉（`maybeFuxiaoTurnEnd` 里处理）。
 *   ① 「你回复体力时，可以改为蓄谋牌堆顶的两张牌」未落地：回复是同步结算（`runHealPreHooks` 只改数值、不能弹询问），
 *      要弹选择必须在每一条回复入口前插询问，本次实现不做。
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
import { pendingCtx } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { runJudgePhase, startJudgePhase } from '../turn-judge-phase'
import { hasSkill, indexOfGeneral, notifyHpChanged, recoverHp, registerHealPreHook } from './base'
import { drawCards } from '../deck'
import { registerCardUseInterceptHook } from './card-use-intercept'

export const XUMOU = 'simayi_sp_xumou'
export const FUXIAO = 'simayi_sp_fuxiao'
export const XUYING = 'simayi_sp_xuying'

/** 蓄谋牌可以直接当基本牌用的三种（其余一律进弃牌堆） */
const XUMOU_USABLE: BasicCardName[] = [BasicCardName.ATTACK, BasicCardName.PEACH, BasicCardName.WINE]

interface SimayiSpDeps {
    /** 伏枭：把这张牌（可能去掉司马懿这个目标）重新进入用牌流程 */
    dispatchCardUse: (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        cardIdx: number,
        targets: GeneralInstance[],
        extra?: Record<string, unknown>,
    ) => { error: string } | void
    /** 蓄谋：把蓄谋牌的实体当基本牌用出去 */
    handleBasicCard: (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        handIdx: number,
        targets: GeneralInstance[],
    ) => { error: string } | void
    /** 蓄谋：【杀】的合法目标下标 */
    slashTargetIndices: (state: GameState, general: GeneralInstance) => number[]
    /** 蓄谋 / 蓄逆：选人 */
    askChooseTarget: (
        state: GameState,
        general: GeneralInstance,
        skillId: string,
        skillName: string,
        description: string,
        candidateIndices: number[],
        extra?: Record<string, unknown>,
    ) => void
    /** 伏枭：翻面 */
    flipGeneral: (state: GameState, general: GeneralInstance, reason: string) => void
}

let deps: SimayiSpDeps

export function initSimayiSpSkills(injected: SimayiSpDeps): void {
    deps = injected
}

// ═════════════════════════════════════
// 蓄谋（规则）
// ═════════════════════════════════════

/** 把牌放进蓄谋区（王必的炴营也走这里） */
export function placeXumou(state: GameState, general: GeneralInstance, cards: Card[]): void {
    if (cards.length === 0) return
    general.xumouCards = [...(general.xumouCards ?? []), ...cards]
    addLog(state, `【${getGeneralName(general)}】【蓄谋】将 ${cards.length} 张牌扣置于判定区`)
}

/** 把蓄谋区的牌全部置入弃牌堆 */
export function dumpXumou(state: GameState, general: GeneralInstance): Card[] {
    const cards = general.xumouCards ?? []
    general.xumouCards = []
    if (cards.length > 0) {
        state.discard.push(...cards)
        addLog(state, `【${getGeneralName(general)}】的 ${cards.length} 张蓄谋牌置入弃牌堆`)
    }
    return cards
}

/**
 * 判定阶段入口：有蓄谋牌时按「后置入先」询问一次。
 * 返回 true 表示已排队等回答，调用方应立即返回（回答里会重新进入判定阶段）。
 */
export function maybeXumouJudge(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive) return false
    if ((general.xumouCards?.length ?? 0) === 0) return false
    if (general.xumouDoneTurn !== undefined && general.xumouDoneTurn === (state.turnSerial ?? 0)) return false
    general.xumouDoneTurn = state.turnSerial ?? 0
    general.xumouUsedNames = []
    const last = general.xumouCards![general.xumouCards!.length - 1]
    const usable = XUMOU_USABLE.includes(last.name as BasicCardName)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: XUMOU, skillName: '蓄谋',
            description: usable
                ? `处理蓄谋牌：可使用最后置入的${cardLabel(last.name as BasicCardName)}，或全部置入弃牌堆`
                : '处理蓄谋牌：本实现只开放基本牌的使用，只能全部置入弃牌堆',
            options: usable
                ? [{ action: 'use', label: '使用此牌' }, { action: 'dump', label: '全部置入弃牌堆' }]
                : [{ action: 'dump', label: '全部置入弃牌堆' }],
            xumouCardId: last.id,
        },
    })
    return true
}

function cardLabel(name: BasicCardName): string {
    if (name === BasicCardName.ATTACK) return '【杀】'
    if (name === BasicCardName.PEACH) return '【桃】'
    return '【酒】'
}

/** 把一张蓄谋牌当基本牌用出去（同名限制记进 xumouUsedNames） */
function useXumouCard(state: GameState, general: GeneralInstance, card: Card, targets: GeneralInstance[]): void {
    const source = { ...card, virtual: true, category: CardCategory.BASIC, trickType: undefined, nature: undefined }
    general.hand.push(card)
    const handIdx = general.hand.length - 1
    const outcome = deps.handleBasicCard(state, general, source, handIdx, targets)
    if (outcome && 'error' in outcome) {
        addLog(state, `【${getGeneralName(general)}】【蓄谋】无法使用：${outcome.error}`)
    }
    general.xumouUsedNames = [...(general.xumouUsedNames ?? []), card.name]
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, XUMOU, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as Record<string, unknown>
    const cardId = ctx.xumouCardId as string | undefined
    state.pendingResponseQueue.shift()
    const cards = general.xumouCards ?? []
    const card = cardId ? cards.find(c => c.id === cardId) : undefined
    if (data.action === 'use' && card) {
        general.xumouCards = cards.filter(c => c.id !== card.id)
        if (card.name === BasicCardName.ATTACK) {
            const cands = deps.slashTargetIndices(state, general)
            if (cands.length > 0) {
                deps.askChooseTarget(state, general, `${XUMOU}_target`, '蓄谋', '选择【杀】的目标',
                    cands, { xumouCardId: card.id })
                return
            }
            addLog(state, `【${getGeneralName(general)}】【蓄谋】没有合法的【杀】目标`)
            state.discard.push(card)
        } else {
            useXumouCard(state, general, card, [general])
        }
    }
    dumpXumou(state, general)
    startJudgePhase(state)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${XUMOU}_target`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as Record<string, unknown>
    const cardId = ctx.xumouCardId as string | undefined
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0] ?? ctx.targetIndex
    state.pendingResponseQueue.shift()
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    const card = cardId ? (general.xumouCards ?? []).find(c => c.id === cardId) : undefined
    if (target?.alive && card) {
        general.xumouCards = (general.xumouCards ?? []).filter(c => c.id !== card.id)
        useXumouCard(state, general, card, [target])
    }
    dumpXumou(state, general)
    startJudgePhase(state)
}) as ResponseHandler)

// ═════════════════════════════════════
// SP司马懿：伏枭
// ═════════════════════════════════════

registerCardUseInterceptHook((state, user, card, _cardIdx, targets, extra) => {
    if (extra?.__fuxiaoResume) return false
    const sima = targets.find(t => t.alive && hasSkill(t, FUXIAO) && !t.flipped)
    if (!sima) return false
    if (indexOfGeneral(state, user) === indexOfGeneral(state, sima)) return false
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, sima),
        context: {
            skillId: FUXIAO, skillName: '伏枭',
            description: `【${getGeneralName(user)}】的${card.name}指定你为目标：翻面并令此牌无效？`,
            options: [{ action: 'activate', label: '翻面并令此牌无效' }, { action: 'decline', label: '不发动' }],
            fuxiaoCardId: card.id,
            fuxiaoUserIndex: indexOfGeneral(state, user),
            fuxiaoTargetIndex: indexOfGeneral(state, sima),
            fuxiaoTargetIndices: targets.map(t => indexOfGeneral(state, t)),
        },
    })
    return true
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, FUXIAO, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as Record<string, unknown>
    state.pendingResponseQueue.shift()
    const cardId = ctx.fuxiaoCardId as string | undefined
    const userIdx = ctx.fuxiaoUserIndex as number | undefined
    const user = userIdx !== undefined ? state.generals[userIdx] : undefined
    const original = (ctx.fuxiaoTargetIndices as number[] | undefined) ?? []
    // 无论发不发动，牌都要重新进入用牌流程（拦截钩子已经把这次用牌拦停了）
    if (!cardId || !user?.alive) return
    const idx = user.hand.findIndex(c => c.id === cardId)
    if (idx < 0) return
    const card = user.hand[idx]
    const targets = original.map(i => state.generals[i]).filter((g): g is GeneralInstance => !!g?.alive)
    if (data.action !== 'activate') {
        if (targets.length === 0) {
            user.hand.splice(idx, 1)
            state.discard.push(card)
            return
        }
        deps.dispatchCardUse(state, user, card, idx, targets, { __fuxiaoResume: true })
        return
    }
    deps.flipGeneral(state, general, '伏枭')
    addLog(state, `【${getGeneralName(general)}】【伏枭】翻面，令此牌对自己无效`)
    const selfIdx = indexOfGeneral(state, general)
    const remain = targets.filter(g => indexOfGeneral(state, g) !== selfIdx)
    if (remain.length === 0) {
        user.hand.splice(idx, 1)
        state.discard.push(card)
        addLog(state, `【${getGeneralName(user)}】的${card.name}被【伏枭】取消，置入弃牌堆`)
        return
    }
    deps.dispatchCardUse(state, user, card, idx, remain, { __fuxiaoResume: true })
}) as ResponseHandler)

/** 回合结束时：背面朝上的司马懿回复 1 点体力（任意角色的回合结束都算）；顺手收回鬼才 */
export function maybeFuxiaoTurnEnd(state: GameState): void {
    for (const g of state.generals) {
        if (!g.alive) continue
        if (!hasSkill(g, FUXIAO)) continue
        if (g.flipped) {
            const before = g.hp
            const healed = recoverHp(state, g, 1)
            if (healed > 0) {
                addLog(state, `【${getGeneralName(g)}】【伏枭】回合结束，背面朝上回复 1 点体力`)
            }
            void before
        }
    }
    // 蓄逆：鬼才只到该回合结束
    for (const g of state.generals) {
        if (g.xumouGrantGuicaiTurn === undefined) continue
        if (g.xumouGrantGuicaiTurn !== (state.turnSerial ?? 0)) continue
        g.tempSkills = (g.tempSkills ?? []).filter(id => id !== 'simayi_guicai')
        g.xumouGrantGuicaiTurn = undefined
    }
}

// ═════════════════════════════════════
// SP司马懿：蓄逆
// ═════════════════════════════════════

/** 翻至正面时：收下蓄谋牌，并令一名角色执行额外判定阶段（期间拥有鬼才） */
export function maybeXuyingFlipUp(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, XUYING)) return false
    const xumou = general.xumouCards ?? []
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, general)
            && (g.judgeZone?.length ?? 0) > 0)
        .map(({ i }) => i)
    if (xumou.length === 0 && cands.length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: XUYING, skillName: '蓄逆',
            description: xumou.length > 0
                ? `获得 ${xumou.length} 张蓄谋牌并令一名角色执行一个额外的判定阶段？`
                : '令一名判定区内有牌的角色执行一个额外的判定阶段？',
            options: [{ action: 'activate', label: '发动' }, { action: 'decline', label: '不发动' }],
            xuyingCount: xumou.length,
        },
    })
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, XUYING, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action !== 'activate') return
    const xumou = general.xumouCards ?? []
    if (xumou.length > 0) {
        general.hand.push(...xumou)
        general.xumouCards = []
        addLog(state, `【${getGeneralName(general)}】【蓄逆】获得 ${xumou.length} 张蓄谋牌`)
    }
    const selfIdx = indexOfGeneral(state, general)
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && (g.judgeZone?.length ?? 0) > 0)
        .map(({ i }) => i)
    if (cands.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【蓄逆】没有可令其判定角色`)
        return
    }
    deps.askChooseTarget(state, general, `${XUYING}_target`, '蓄逆',
        '选择执行额外判定阶段的角色', cands)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${XUYING}_target`, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as Record<string, unknown>
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0] ?? ctx.targetIndex
    state.pendingResponseQueue.shift()
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!target?.alive) return
    general.tempSkills = [...(general.tempSkills ?? []), 'simayi_guicai']
    general.xumouGrantGuicaiTurn = state.turnSerial ?? 0
    addLog(state, `【${getGeneralName(general)}】【蓄逆】令【${getGeneralName(target)}】执行一个额外的判定阶段（期间视为拥有【鬼才】）`)
    const result = runJudgePhase(state, target)
    if (state.pendingResponseQueue.length === 0 && !state.negateWindow) {
        addLog(state, `【${getGeneralName(target)}】的额外判定阶段结束（跳过出牌=${result.skipAction}）`)
    }
}) as ResponseHandler)

// 蓄逆①：回复体力时，可以改为蓄谋牌堆顶的两张牌（先拦下回复，确认后再决定是否改为蓄谋）
const XUYING_HEAL = 'simayi_sp_xuying_heal'
registerHealPreHook((state, target, amount) => {
    if (amount <= 0 || !target.alive) return amount
    if (!hasSkill(target, XUYING) || target.xuyingHealBypass) return amount
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: XUYING_HEAL, skillName: '蓄逆',
            description: '你回复体力时，可以改为蓄谋牌堆顶的两张牌？',
            options: [{ action: 'xumou', label: '改为蓄谋牌堆顶两张' }, { action: 'decline', label: '照常回复体力' }],
            xuyingHealAmount: amount,
        },
    })
    return 0
})
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, XUYING_HEAL, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const amount = Number((pending.context as Record<string, any>).xuyingHealAmount ?? 1)
    if (String(data.action ?? '') === 'xumou') {
        const top = drawCards(state, Math.min(2, state.deck.length))
        placeXumou(state, general, top)
        addLog(state, `【${getGeneralName(general)}】【蓄逆】改为蓄谋牌堆顶的${top.length}张牌`)
        return
    }
    general.xuyingHealBypass = true
    try {
        recoverHp(state, general, amount)
    } finally {
        general.xuyingHealBypass = false
    }
}) as ResponseHandler)

/** 蓄谋是被动规则，主动点它没有意义 */
registerSkillHandler(XUMOU, () => ({ error: '【蓄谋】是被动规则，不需要主动发动' }))
