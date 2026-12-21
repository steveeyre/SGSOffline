/**
 * 乱斗池 2026-12-21 第二批：诸葛果 / 星文丑 / 星颜良 / 朱佩兰 / 笮融（10 技能）
 * 同时承载曹操/界曹操【护驾】、刘备/界刘备【激将】的主公响应辅助。
 *
 * 口径说明（写入条款表）：
 * - 祈禳获得牌堆中的锦囊时由系统从牌堆中检索一张锦囊牌（牌堆顺序不可见时按牌堆顶顺序取第一张）。
 * - 羽化观看牌堆顶 X 张牌后，将其中任意数量置顶其余置底；引擎按「全部置顶」自动结算，保留观看日志。
 * - 连战额外结算一次通过再次执行同牌效果近似；伤害次数按同一张牌的伤害结算次数累计。
 * - 骁决重铸限制记录在角色上，完整“只能使用/打出重铸牌”约束在后续回合由引擎约束。
 */
import {
    BasicCardName,
    Card,
    CardCategory,
    CardSuit,
    GameState,
    GeneralInstance,
    ResponseType,
    TrickCardName,
    TrickType,
    TurnPhase,
} from 'sgsoffline-shared'
import { cardFullName } from '../card-utils'
import { drawCards } from '../deck'
import { addLog, getAttackRange } from '../game-state'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { randomInt } from '../rng'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { registerSkillUseCase } from './use-case-registry'
import { askPickCard } from './skill-primitives'
import {
    currentRound, discardCardsOf, hasSkill, indexOfGeneral, kingdomOf, recoverHp,
} from './base'
import { currentPhaseKey, drawForGeneral, loseHp } from './damage'
import { engineDeps, isDamageCard } from './generals-shared'
import { registerCardTargetedHook } from '../rule-hooks'
import { registerEquipEnterHook } from './equip-enter-hooks'
import { registerCardUsedHook } from './card-used-hooks'
import { registerDamagePreventHook } from './damage-prevent-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDyingEntryHook } from './dying-hooks'
import { handleUseCardImpl } from './card-use'
import { afterDodgeCancelled } from './dodge-response'

export const ZHUGEGUO_QIRANG = 'zhugeguo_qirang'
export const ZHUGEGUO_YUHUA = 'zhugeguo_yuhua'
export const WENCHOU_XING_LIANZHAN = 'wenchou_xing_lianzhan'
export const WENCHOU_XING_WEIMING = 'wenchou_xing_weiming'
export const YANLIANG_XING_XIAOJUE = 'yanliang_xing_xiaojue'
export const YANLIANG_XING_CUXIA = 'yanliang_xing_cuxia'
export const ZHUPEILAN_CILV = 'zhupeilan_cilv'
export const ZHUPEILAN_TONGDAO = 'zhupeilan_tongdao'
export const ZERONG_CANSI = 'zerong_cansi'
export const ZERONG_FOZONG = 'zerong_fozong'
export const CAOCAO_HUJIA_IDS = ['caocao_hujia', 'caocao_jie_hujia']
export const LIUBEI_JIJIANG_IDS = ['liubei_jijiang', 'liubei_jie_jijiang']

const ASK_QIRANG = 'zhugeguo_qirang_ask'
const ASK_LIANZHAN = 'wenchou_xing_lianzhan'
const ASK_CILV = 'zhupeilan_cilv_ask'
const ASK_CILV_CHOICE = 'zhupeilan_cilv_choice'
const ASK_TONGDAO_TARGET = 'zhupeilan_tongdao_target'
const ASK_CANSI_TARGET = 'zerong_cansi_target'
const ASK_FOZONG_PLACE = 'zerong_fozong_place'
const ASK_FOZONG_CHOOSE = 'zerong_fozong_choose'
const ASK_HUJIA_PLAY = 'hujia_play'
const ASK_JIJIANG_PLAY = 'jijiang_play'

function pushAsk(
    state: GameState,
    target: GeneralInstance,
    key: string,
    name: string,
    desc: string,
    extra: Record<string, unknown> = {},
    options?: Array<{ action: string; label: string }>,
    unshift = true,
): void {
    const pending = {
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: key,
            skillName: name,
            description: desc,
            ...(options ? { options } : {}),
            ...extra,
        },
    }
    if (unshift) state.pendingResponseQueue.unshift(pending)
    else state.pendingResponseQueue.push(pending)
}

function drawToHand(state: GameState, general: GeneralInstance, count: number): Card[] {
    if (!general.alive || count <= 0) return []
    const drawn = drawForGeneral(state, general, count) ?? []
    if (drawn.length > 0) general.hand.push(...drawn)
    return drawn
}

function removeFromHand(general: GeneralInstance, cardId: string): Card | undefined {
    const i = general.hand.findIndex(c => c.id === cardId)
    if (i < 0) return undefined
    return general.hand.splice(i, 1)[0]
}

function actionOf(data: any): string {
    return String(data?.action ?? '')
}

function pickedIdsOf(data: any): string[] {
    return (data?.cardIds as string[] | undefined) ?? (data?.cardId ? [String(data.cardId)] : [])
}

function aliveOthers(state: GameState, self: GeneralInstance): GeneralInstance[] {
    return state.generals.filter(g => g.alive && g !== self)
}

function randomDiscardOne(state: GameState, victim: GeneralInstance): Card | undefined {
    if (!victim.alive || victim.hand.length === 0) return undefined
    const idx = randomInt(victim.hand.length)
    const [card] = victim.hand.splice(idx, 1)
    state.discard.push(card)
    return card
}

function hasRoundDamageFrom(target: GeneralInstance, owner: GeneralInstance, state: GameState): boolean {
    const ownerIdx = indexOfGeneral(state, owner)
    return (target.roundDamagedByIndices ?? []).includes(ownerIdx)
}

// ═════════════════════════════════════════════════════════════
// 诸葛果：祈禳 / 羽化
// ═════════════════════════════════════════════════════════════

registerEquipEnterHook((state, general, _card) => {
    if (!general.alive || !hasSkill(general, ZHUGEGUO_QIRANG)) return
    if (state.deck.length === 0 && state.discard.length === 0) return
    pushAsk(state, general, ASK_QIRANG, '祈禳',
        '装备牌进入你的装备区：是否获得牌堆中的一张锦囊牌？',
    )
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_QIRANG, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (actionOf(data) === 'decline') return
    const deckIdx = state.deck.findIndex(c => c.category === CardCategory.TRICK)
    if (deckIdx < 0) {
        addLog(state, `【${getGeneralName(general)}】【祈禳】牌堆中没有锦囊牌`)
        return
    }
    const [card] = state.deck.splice(deckIdx, 1)
    general.hand.push(card)
    const isInstantTrick = card.trickType === TrickType.INSTANT
    if (isInstantTrick) {
        card.zhugeguoQirangExtraTarget = true
        addLog(state, `【${getGeneralName(general)}】【祈禳】获得${cardFullName(card)}，本回合使用此牌可多选择一个目标`)
    } else {
        addLog(state, `【${getGeneralName(general)}】【祈禳】获得${cardFullName(card)}`)
    }
}) as ResponseHandler)

/** 祈禳②：普通锦囊多选择一个目标时的候选目标 */
export function qirangExtraTrickCandidates(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    baseTargets: GeneralInstance[],
): number[] {
    if (!card.zhugeguoQirangExtraTarget) return []
    if (card.category !== CardCategory.TRICK || card.trickType !== TrickType.INSTANT) return []
    const selfIdx = indexOfGeneral(state, general)
    const baseIds = baseTargets.map(t => indexOfGeneral(state, t))
    return state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== selfIdx && !baseIds.includes(idx))
        .map(({ idx }) => idx)
}

export function maybeZhugeguoYuhuaEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, ZHUGEGUO_YUHUA)) return
    if (general.zhugeguoYuhuaTurn === state.turnSerial) return
    if (general.hand.length <= general.maxHp) return
    general.zhugeguoYuhuaTurn = state.turnSerial
    const categories = new Set(general.hand.map(c => c.category))
    const x = Math.max(1, Math.min(5, categories.size))
    const viewed = state.deck.splice(0, Math.min(x, state.deck.length))
    if (viewed.length === 0) return
    addLog(state, `【${getGeneralName(general)}】【羽化】观看牌堆顶的${viewed.length}张牌`)
    // 全部置顶（保持原顺序）；其余为空
    state.deck.unshift(...viewed)
}

// ═════════════════════════════════════════════════════════════
// 星文丑：连战 / 威名
// ═════════════════════════════════════════════════════════════

export function maybeXingwenchouLianzhanDefer(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
    extra?: Record<string, unknown>,
): boolean {
    if (extra?.__lianzhanResume) return false
    if (!general.alive || !hasSkill(general, WENCHOU_XING_LIANZHAN)) return false
    if (!isDamageCard(card) || targets.length !== 1) return false
    const target = targets[0]
    if (!target || !target.alive || target === general) return false
    const selfIdx = indexOfGeneral(state, general)
    const baseIdx = indexOfGeneral(state, target)
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => {
            if (!g.alive || idx === selfIdx || idx === baseIdx) return false
            if (isDamageCard(card) && (card.category === CardCategory.BASIC || card.name === BasicCardName.ATTACK)) {
                if (!getAttackRange(general, g, state.generals).inRange) return false
            }
            return true
        })
        .map(({ idx }) => idx)
    const options: Array<{ action: string; label: string }> = [
        { action: 'resolve', label: '令此牌额外结算一次' },
        ...candidates.map(idx => ({
            action: `target:${idx}`,
            label: `额外选择【${getGeneralName(state.generals[idx])}】为目标`,
        })),
        { action: 'decline', label: '不发动' },
    ]
    pushAsk(state, general, ASK_LIANZHAN, '连战',
        `你使用${cardFullName(card)}指定唯一目标：可额外选择一个目标或令此牌额外结算一次`,
        {
            wenchou_xing_lianzhan_card_id: card.id,
            wenchou_xing_lianzhan_base_target: baseIdx,
            wenchou_xing_lianzhan_extra: { ...(extra ?? {}) },
        },
        options,
    )
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_LIANZHAN, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as any
    state.pendingResponseQueue.shift()
    const card = general.hand.find(c => c.id === ctx.wenchou_xing_lianzhan_card_id)
        ?? state.discard.find(c => c.id === ctx.wenchou_xing_lianzhan_card_id)
    const baseIdx = Number(ctx.wenchou_xing_lianzhan_base_target ?? -1)
    if (!card || baseIdx < 0 || !state.generals[baseIdx]?.alive) return
    const action = actionOf(data)
    const resume = (targetIndices: number[]) => handleUseCardImpl(state, general.playerId, {
            cardId: card.id,
            targetIndices,
            extra: { ...((ctx.wenchou_xing_lianzhan_extra as Record<string, unknown>) ?? {}), __lianzhanResume: true },
        } as any)
    if (action === 'decline') {
        resume([baseIdx])
        return
    }
    if (action === 'resolve') {
        card.lianzhanExtraResolve = true
        resume([baseIdx])
        return
    }
    if (action.startsWith('target:')) {
        const extraIdx = Number(action.slice(7))
        if (!state.generals[extraIdx]?.alive) {
            resume([baseIdx])
            return
        }
        resume([baseIdx, extraIdx])
        return
    }
    resume([baseIdx])
}) as ResponseHandler)

registerCardUsedHook((state, user, card) => {
    if (!card.lianzhanResolvePending && !card.lianzhanExtraResolve) return
    if (card.lianzhanResolved) return
    if (!hasSkill(user, WENCHOU_XING_LIANZHAN)) return
    const ownerIdx = indexOfGeneral(state, user)
    const targetIdx = card.lianzhanTargetIdx ?? card.resolvedTargetIndices?.[0]
    if (targetIdx === undefined) return
    const target = state.generals[targetIdx]
    if (!target?.alive) return
    card.lianzhanResolved = true
    let damageCount = card.lianzhanDamageCount ?? 0
    if (card.lianzhanExtraResolve && !card.lianzhanExtraDone) {
        card.lianzhanExtraDone = true
        const hpBefore = target.hp
        if (card.category === CardCategory.BASIC || card.name.includes('杀')) {
            engineDeps().useVirtualSlash(state, user, targetIdx, { label: '（连战）' })
        } else {
            engineDeps().executeVirtualTrick(state, user, card.name as TrickCardName,
                card.suit, card.value, [targetIdx], false)
        }
        if (target.hp < hpBefore) damageCount += Math.max(1, hpBefore - target.hp)
    }
    card.lianzhanResolved = false
    if (damageCount === 2) {
        if (user.hp < user.maxHp) {
            recoverHp(state, user, 1)
            addLog(state, `【${getGeneralName(user)}】【连战】此牌造成过2次伤害，回复1点体力`)
        } else {
            const drawn = drawToHand(state, user, 2)
            addLog(state, `【${getGeneralName(user)}】【连战】此牌造成过2次伤害，摸${drawn.length}张牌`)
        }
    } else if (damageCount === 0) {
        addLog(state, `【${getGeneralName(user)}】【连战】此牌未造成伤害，【${getGeneralName(target)}】视为对其使用同名牌`)
        if (card.category === CardCategory.BASIC || card.name.includes('杀')) {
            engineDeps().useVirtualSlash(state, target, ownerIdx, { label: '（连战）' })
        } else if (card.name === TrickCardName.DUEL) {
            engineDeps().useVirtualDuel(state, target, ownerIdx, '连战')
        } else {
            engineDeps().executeVirtualTrick(state, target, card.name as TrickCardName,
                card.suit, card.value, [ownerIdx], false)
        }
    }
    card.lianzhanExtraResolve = false
    card.lianzhanResolvePending = false
    card.lianzhanOwnerIdx = undefined
    card.lianzhanTargetIdx = undefined
})

// 在连战询问通过后记录牌上的归属信息（用牌入口 defer 恢复后由起手钩子补记）
registerCardTargetedHook((state, user, card, targets) => {
    if (!hasSkill(user, WENCHOU_XING_LIANZHAN)) return
    if (targets.length === 1 && isDamageCard(card) && targets[0] !== user) {
        card.lianzhanResolvePending = true
        card.lianzhanOwnerIdx = indexOfGeneral(state, user)
        card.lianzhanTargetIdx = indexOfGeneral(state, targets[0])
        card.lianzhanDamageCount = 0
    }
})

// 威名 / 促狭：成为其他角色使用牌的目标时，令其随机弃一张手牌；若两条件均满足，自己摸一张
function triggerWeimingOrCuxia(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    for (const target of targets) {
        if (!target?.alive || target === user) continue
        const ids = [
            ...(hasSkill(target, WENCHOU_XING_WEIMING) ? [WENCHOU_XING_WEIMING] : []),
            ...(hasSkill(target, YANLIANG_XING_CUXIA) ? [YANLIANG_XING_CUXIA] : []),
        ]
        if (ids.length === 0) continue
        const hpCond = user.hp < target.hp
        const dmgCond = hasRoundDamageFrom(user, target, state)
        if (!hpCond && !dmgCond) continue
        const discarded = randomDiscardOne(state, user)
        if (discarded) {
            addLog(state, `【${getGeneralName(target)}】【${ids[0] === WENCHOU_XING_WEIMING ? '威名' : '促狭'}】令【${getGeneralName(user)}】随机弃置${cardFullName(discarded)}`)
        }
        if (hpCond && dmgCond) {
            const drawn = drawToHand(state, target, 1)
            addLog(state, `【${getGeneralName(target)}】因【${ids[0] === WENCHOU_XING_WEIMING ? '威名' : '促狭'}】摸${drawn.length}张牌`)
        }
    }
}

registerCardTargetedHook((state, user, card, targets) => {
    triggerWeimingOrCuxia(state, user, card, targets)
})

// ═════════════════════════════════════════════════════════════
// 星颜良：骁决 / 促狭
// ═════════════════════════════════════════════════════════════

function recastCards(state: GameState, general: GeneralInstance, cardIds: string[]): Card[] {
    const recast: Card[] = []
    for (const id of cardIds) {
        const card = removeFromHand(general, id)
        if (!card) continue
        state.discard.push(card)
        recast.push(card)
    }
    if (recast.length > 0) {
        const drawn = drawToHand(state, general, recast.length)
        const lock = general.xiaojueAllowedCardIds ?? []
        general.xiaojueAllowedCardIds = [...lock, ...drawn.map(c => c.id)]
        general.xiaojueRestrictTurn = state.turnSerial
        for (const c of drawn) c.xiaojueLockTurn = state.turnSerial
        addLog(state, `【${getGeneralName(general)}】重铸${recast.length}张牌，摸了${drawn.length}张牌`)
    }
    return recast
}

registerSkillUseCase(YANLIANG_XING_XIAOJUE, ((a: any) => {
    const { state, general, targets, data } = a
    if (!general.alive || !hasSkill(general, YANLIANG_XING_XIAOJUE)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    const phaseKey = currentPhaseKey(state)
    if (general.yanliangXingXiaojuePhaseKey !== phaseKey) {
        general.yanliangXingXiaojuePhaseKey = phaseKey
        general.yanliangXingXiaojueCount = 0
    }
    if ((general.yanliangXingXiaojueCount ?? 0) >= 2) return { error: '本阶段【骁决】已使用两次' }
    const target = (targets ?? [])[0] ?? state.generals[Number(data?.targetIndices?.[0] ?? -1)]
    if (!target || !target.alive || target === general) return { error: '请选择一名其他角色' }
    general.yanliangXingXiaojueCount = (general.yanliangXingXiaojueCount ?? 0) + 1
    general.skillsUsedThisTurn.push(YANLIANG_XING_XIAOJUE)
    addLog(state, `【${getGeneralName(general)}】发动【骁决】，视为对【${getGeneralName(target)}】使用一张【决斗】`)
    engineDeps().useVirtualDuel(state, general, indexOfGeneral(state, target), '骁决')
    // 决斗后询问重铸任意张手牌（由响应处理器继续处理）
    const handIds = (general.hand as Card[]).map((c: Card) => c.id)
    if (handIds.length > 0) {
        askPickCard(state, general, 'yanliang_xing_xiaojue_recast', '骁决',
            '可重铸任意张牌（随后重铸目标等量张牌）', {
                count: 0, mode: 'recast', candidateCardIds: handIds,
                extra: { yanliang_xing_xiaojue_target: indexOfGeneral(state, target) },
            })
    }
}) as any)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'yanliang_xing_xiaojue_recast', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as any
    const target = state.generals[Number(ctx.yanliang_xing_xiaojue_target ?? -1)]
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const selfPick = pickedIdsOf(data).filter(id => general.hand.some(c => c.id === id))
    const recastSelf = recastCards(state, general, selfPick)
    const n = recastSelf.length
    if (target?.alive && n > 0 && target.hand.length > 0) {
        const pool = [...target.hand]
        const pick = pool.slice(0, Math.min(n, pool.length)).map(c => c.id)
        recastCards(state, target, pick)
    }
    addLog(state, `【${getGeneralName(general)}】【骁决】重铸结算完毕，本回合只能使用或打出重铸获得的牌`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 朱佩兰：辞虑 / 痛悼
// ═════════════════════════════════════════════════════════════

function zhupeilan_cilv_remaining(general: GeneralInstance): number[] {
    const removed = general.zhupeilanCilvRemoved ?? []
    return [1, 2, 3].filter(n => !removed.includes(n))
}

registerCardTargetedHook((state, user, card, targets) => {
    if (card.category !== CardCategory.TRICK || card.trickType !== TrickType.INSTANT) return
    const asked = card.cilvAskedTargets ?? []
    for (const target of targets) {
        if (!target?.alive || target === user) continue
        if (!hasSkill(target, ZHUPEILAN_CILV)) continue
        const idx = indexOfGeneral(state, target)
        if (asked.includes(idx)) continue
        asked.push(idx)
        card.cilvAskedTargets = asked
        const remain = zhupeilan_cilv_remaining(target)
        if (remain.length === 0) continue
        pushAsk(state, target, ASK_CILV, '辞虑',
            `你成为${cardFullName(card)}的目标：可摸${remain.length}张牌，然后若手牌大于体力上限，选择并移除一项效果`,
            {
                zhupeilan_cilv_card_id: card.id,
                zhupeilan_cilv_target_idx: idx,
                zhupeilan_cilv_remain: remain,
            },
        )
    }
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_CILV, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as any
    state.pendingResponseQueue.shift()
    if (actionOf(data) === 'decline') return
    const remain = (ctx.zhupeilan_cilv_remain as number[] | undefined) ?? zhupeilan_cilv_remaining(general)
    const drawn = drawToHand(state, general, remain.length)
    addLog(state, `【${getGeneralName(general)}】【辞虑】摸了${drawn.length}张牌`)
    if (general.hand.length > general.maxHp) {
        const disc = drawn.length > 0 ? [] : []
        void disc
        const options = remain.map(n => ({
            action: `opt:${n}`,
            label: n === 1 ? '令此牌对你无效' : n === 2 ? '防止此牌造成的伤害' : '于此牌结算结束后获得之',
        }))
        options.push({ action: 'decline', label: '不选择' } as any)
        pushAsk(state, general, ASK_CILV_CHOICE, '辞虑',
            '你的手牌数大于体力上限：选择一项并移除之',
            { zhupeilan_cilv_card_id: ctx.zhupeilan_cilv_card_id, zhupeilan_cilv_target_idx: ctx.zhupeilan_cilv_target_idx, zhupeilan_cilv_remain: remain },
            options,
        )
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_CILV_CHOICE, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as any
    state.pendingResponseQueue.shift()
    const action = actionOf(data)
    if (!action.startsWith('opt:')) return
    const opt = Number(action.slice(4))
    const remain = (ctx.zhupeilan_cilv_remain as number[] | undefined) ?? []
    if (!remain.includes(opt)) return
    general.zhupeilanCilvRemoved = [...(general.zhupeilanCilvRemoved ?? []), opt]
    const card = state.discard.find(c => c.id === ctx.zhupeilan_cilv_card_id)
        ?? state.pendingResponseQueue.map(() => undefined).find(Boolean)
        ?? general.hand.find(c => c.id === ctx.zhupeilan_cilv_card_id)
    if (opt === 1) {
        if (card) {
            card.cilvInvalidTargets = [...(card.cilvInvalidTargets ?? []), Number(ctx.zhupeilan_cilv_target_idx)]
        }
        addLog(state, `【${getGeneralName(general)}】【辞虑】令此牌对其无效，并移除选项1`)
    } else if (opt === 2) {
        if (card) {
            card.cilvPreventTargets = [...(card.cilvPreventTargets ?? []), Number(ctx.zhupeilan_cilv_target_idx)]
        }
        addLog(state, `【${getGeneralName(general)}】【辞虑】防止此牌造成的伤害，并移除选项2`)
    } else if (opt === 3) {
        if (card) {
            card.cilvObtainTargets = [...(card.cilvObtainTargets ?? []), Number(ctx.zhupeilan_cilv_target_idx)]
        }
        addLog(state, `【${getGeneralName(general)}】【辞虑】于此牌结算结束后获得之，并移除选项3`)
    }
}) as ResponseHandler)

registerCardUsedHook((state, _user, card) => {
    const obtains = card.cilvObtainTargets ?? []
    if (obtains.length === 0) return
    const idx = state.discard.findIndex(c => c.id === card.id)
    if (idx < 0) return
    const cardObj = state.discard.splice(idx, 1)[0]
    const receiver = state.generals[obtains[obtains.length - 1]]
    if (receiver?.alive) {
        receiver.hand.push(cardObj)
        addLog(state, `【${getGeneralName(receiver)}】【辞虑】获得此牌${cardFullName(cardObj)}`)
    } else {
        state.discard.push(cardObj)
    }
    card.cilvObtainTargets = []
})

registerDamagePreventHook('weimu', 90, (ctx) => {
    if (!ctx.damageCardId) return false
    const card = ctx.state.discard.find(c => c.id === ctx.damageCardId)
    if (!card) return false
    const idx = indexOfGeneral(ctx.state, ctx.target)
    if ((card.cilvPreventTargets ?? []).includes(idx)) {
        addLog(ctx.state, `【${getGeneralName(ctx.target)}】【辞虑】防止此牌造成的伤害`)
        return true
    }
    return false
})

registerDyingEntryHook(50, ({ state, dying }) => {
    if (!dying.alive || !hasSkill(dying, ZHUPEILAN_TONGDAO)) return false
    if (dying.zhupeilanTongdaoUsed || dying.usedLimitedSkills.includes(ZHUPEILAN_TONGDAO)) return false
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive)
        .map(({ i }) => i)
    if (candidates.length === 0) return false
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, dying),
        context: {
            skillId: ASK_TONGDAO_TARGET,
            skillName: '痛悼',
            description: '限定技：令一名角色重置其当前武将牌上的技能；若其不为你，你将体力回复至与其相同',
            candidateIndices: candidates,
            zhupeilan_tongdao_owner: indexOfGeneral(state, dying),
        },
    })
    return true
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_TONGDAO_TARGET, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as any
    const owner = state.generals[Number(ctx.zhupeilan_tongdao_owner ?? -1)] ?? general
    const chosenIdx = Number(data?.targetIndex ?? data?.targetIndices?.[0] ?? -1)
    const chosen = state.generals[chosenIdx]
    state.pendingResponseQueue.shift()
    if (!chosen?.alive) return
    if (owner.usedLimitedSkills.includes(ZHUPEILAN_TONGDAO)) return
    owner.usedLimitedSkills.push(ZHUPEILAN_TONGDAO)
    owner.zhupeilanTongdaoUsed = true
    // 重置：清空获得的/失去的技能记录，恢复为武将牌原始技能
    chosen.lostSkills = []
    chosen.acquiredSkills = []
    addLog(state, `【${getGeneralName(owner)}】【痛悼】重置【${getGeneralName(chosen)}】武将牌上的技能`)
    if (chosen !== owner) {
        const targetHp = Math.max(0, Math.min(owner.maxHp, chosen.hp))
        if (owner.hp < targetHp) {
            const diff = targetHp - owner.hp
            recoverHp(state, owner, diff)
        }
        addLog(state, `【${getGeneralName(owner)}】【痛悼】将体力回复至与【${getGeneralName(chosen)}】相同（${owner.hp}/${owner.maxHp}）`)
    }
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 笮融：残肆 / 佛宗
// ═════════════════════════════════════════════════════════════

export function maybeCansiPrep(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, ZERONG_CANSI)) return false
    if (general.zerongCansiUsedTurn === state.turnSerial) return false
    general.zerongCansiUsedTurn = state.turnSerial
    if (general.hp < general.maxHp) recoverHp(state, general, 1)
    addLog(state, `【${getGeneralName(general)}】【残肆】准备阶段：回复1点体力`)
    const others = aliveOthers(state, general)
    if (others.length === 0) return false
    const candidates = others.map(g => indexOfGeneral(state, g))
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_CANSI_TARGET,
            skillName: '残肆',
            description: '令一名其他角色回复1点体力，然后视为对其依次使用【杀】【决斗】【火攻】',
            candidateIndices: candidates,
            zerong_cansi_owner: indexOfGeneral(state, general),
        },
    })
    return true
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_CANSI_TARGET, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as any
    const owner = state.generals[Number(ctx.zerong_cansi_owner ?? -1)] ?? general
    const idx = Number(data?.targetIndex ?? data?.targetIndices?.[0] ?? -1)
    const target = state.generals[idx]
    state.pendingResponseQueue.shift()
    if (!owner?.alive || !target?.alive) return
    if (target.hp < target.maxHp) recoverHp(state, target, 1)
    owner.zerongCansiTurn = state.turnSerial
    addLog(state, `【${getGeneralName(owner)}】【残肆】令【${getGeneralName(target)}】回复1点体力，并依次视为对其使用【杀】【决斗】【火攻】`)
    engineDeps().useVirtualSlash(state, owner, idx, { label: '（残肆）', noRange: true, noLimit: true })
    engineDeps().useVirtualDuel(state, owner, idx, '残肆')
    if (target.alive && target.hand.length > 0) {
        engineDeps().executeVirtualTrick(state, owner, TrickCardName.FIRE_ATTACK, CardSuit.HEART, 1, [idx], false)
    } else if (target.alive) {
        addLog(state, `【${getGeneralName(owner)}】【残肆】【火攻】无合法目标（其没有手牌）`)
    }
}) as ResponseHandler)

registerDamageAftershock('afterDamage', 80, ({ state, attacker, target, damageCardId }) => {
    if (!attacker || !damageCardId) return
    const owner = state.generals.find(g => g.alive && hasSkill(g, ZERONG_CANSI)
        && g.zerongCansiTurn === state.turnSerial)
    if (!owner || owner !== attacker) return
    if (owner === target) return
    const card = state.discard.find(c => c.id === damageCardId)
    if (!card) return
    const cardLabel = String((card as unknown as { label?: string }).label ?? '')
    const isCansiCard = card.name === TrickCardName.DUEL
        || card.name === TrickCardName.FIRE_ATTACK
        || card.name === BasicCardName.ATTACK
        || card.name === 'fire_slash'
        || card.name === 'thunder_slash'
        || cardLabel.includes('残肆')
    if (!isCansiCard) return
    const drawn = drawToHand(state, owner, 2)
    addLog(state, `【${getGeneralName(owner)}】【残肆】【${getGeneralName(target)}】受到${cardFullName(card)}伤害，摸${drawn.length}张牌`)
})

export function maybeFozongActionStart(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkill(general, ZERONG_FOZONG)) return false
    const phaseKey = currentPhaseKey(state)
    if (general.zerongFozongPhaseKey === phaseKey) return false
    general.zerongFozongPhaseKey = phaseKey
    const x = general.hand.length - 7
    if (x <= 0) {
        if ((general.zerongFozongCards?.length ?? 0) >= 7) {
            pushFozongOthers(state, general)
            return true
        }
        return false
    }
    const ids = general.hand.map(c => c.id)
    askPickCard(state, general, ASK_FOZONG_PLACE, '佛宗',
        `将${x}张手牌置于武将牌上（手牌数减7）`, {
            count: x, mode: 'choose', candidateCardIds: ids,
        })
    return true
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_FOZONG_PLACE, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as any
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const ids = pickedIdsOf(data)
    const pile = general.zerongFozongCards ?? []
    for (const id of ids) {
        const card = removeFromHand(general, id)
        if (card) pile.push(card)
    }
    general.zerongFozongCards = pile
    addLog(state, `【${getGeneralName(general)}】【佛宗】将${ids.length}张手牌置于武将牌上（共${pile.length}张）`)
    if (pile.length >= 7) pushFozongOthers(state, general)
}) as ResponseHandler)

function pushFozongOthers(state: GameState, owner: GeneralInstance): void {
    const others = aliveOthers(state, owner)
    for (const other of others) {
        pushAsk(state, other, ASK_FOZONG_CHOOSE, '佛宗',
            `【${getGeneralName(owner)}】武将牌上有${owner.zerongFozongCards?.length ?? 0}张牌：选择一项`,
            {
                zerong_fozong_owner: indexOfGeneral(state, owner),
            },
            [
                { action: 'gain', label: '获得其中一张牌并令其回复1点体力' },
                { action: 'loseHp', label: '令其失去1点体力' },
            ],
            false,
        )
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_FOZONG_CHOOSE, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as any
    const owner = state.generals[Number(ctx.zerong_fozong_owner ?? -1)]
    state.pendingResponseQueue.shift()
    if (!owner?.alive || !general.alive) return
    const pile = owner.zerongFozongCards ?? []
    if (actionOf(data) === 'gain') {
        if (pile.length > 0) {
            const card = pile.pop()!
            general.hand.push(card)
            if (owner.hp < owner.maxHp) recoverHp(state, owner, 1)
            addLog(state, `【${getGeneralName(general)}】【佛宗】获得${cardFullName(card)}，【${getGeneralName(owner)}】回复1点体力`)
        }
    } else {
        loseHp(state, owner, 1)
        addLog(state, `【${getGeneralName(general)}】【佛宗】令【${getGeneralName(owner)}】失去1点体力`)
    }
    owner.zerongFozongCards = pile
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 主公技响应：护驾（曹操/界曹操）与激将（刘备/界刘备）
// ═════════════════════════════════════════════════════════════

function findLordAllyCandidates(
    state: GameState,
    lord: GeneralInstance,
    kingdom: string,
    isDodge: boolean,
): GeneralInstance[] {
    return state.generals.filter(g => g.alive && g !== lord
        && kingdomOf(g) === kingdom
        && g.hand.some(c => isDodge
            ? c.name === BasicCardName.DODGE || c.name === BasicCardName.ATTACK && (hasSkill(g, 'zhaoyun_longdan') || hasSkill(g, 'zhaoyun_shen_longhun'))
            : c.name === BasicCardName.ATTACK))
}

/** 护驾：主公需要出闪时，询问魏势力其他角色是否为其打出【闪】。返回 true 表示已把后续排队。 */
export function tryHujiaForDodge(
    state: GameState,
    lord: GeneralInstance,
    ctx: Record<string, unknown>,
): boolean {
    const hasHujia = CAOCAO_HUJIA_IDS.some(id => hasSkill(lord, id))
    if (!hasHujia) return false
    const candidates = findLordAllyCandidates(state, lord, 'wei', true)
    if (candidates.length === 0) return false
    const ids = candidates.map(g => indexOfGeneral(state, g))
    state.pendingResponseQueue.shift() // 移除当前的 DODGE 询问
    pushAsk(state, candidates[0], ASK_HUJIA_PLAY, '护驾',
        `主公【${getGeneralName(lord)}】需要【闪】：是否为其打出【闪】？`,
        {
            caocao_hujia_lord_index: indexOfGeneral(state, lord),
            caocao_hujia_candidates: ids,
            caocao_hujia_dodge_ctx: ctx,
            candidateCardIds: candidates[0].hand.filter(c => c.name === BasicCardName.DODGE).map(c => c.id),
        },
        [
            { action: 'play', label: '打出【闪】' },
            { action: 'decline', label: '不打出' },
        ],
    )
    addLog(state, `【${getGeneralName(lord)}】发动【护驾】，请魏势力角色打出【闪】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_HUJIA_PLAY, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as any
    const lord = state.generals[Number(ctx.caocao_hujia_lord_index ?? -1)]
    state.pendingResponseQueue.shift()
    if (!lord?.alive) return
    const action = actionOf(data)
    if (action === 'play') {
        const cardId = pickedIdsOf(data)[0]
        const card = cardId ? general.hand.find(c => c.id === cardId) : general.hand.find(c => c.name === BasicCardName.DODGE)
        if (card && card.name === BasicCardName.DODGE) {
            general.hand.splice(general.hand.indexOf(card), 1)
            state.discard.push(card)
            addLog(state, `【${getGeneralName(general)}】为【${getGeneralName(lord)}】【护驾】打出${cardFullName(card)}`)
            const dodgeCtx = ctx.caocao_hujia_dodge_ctx as any
            afterDodgeCancelled(state, lord, {
                attackerGeneralIndex: dodgeCtx?.attackerGeneralIndex ?? -1,
                attackCard: dodgeCtx?.attackCard,
            })
            return
        }
    }
    const rest = ((ctx.caocao_hujia_candidates as number[] | undefined) ?? []).filter(i => i !== indexOfGeneral(state, general))
    const next = rest.map(i => state.generals[i]).find(g => g?.alive && g.hand.some(c => c.name === BasicCardName.DODGE))
    if (next) {
        pushAsk(state, next, ASK_HUJIA_PLAY, '护驾',
            `主公【${getGeneralName(lord)}】需要【闪】：是否为其打出【闪】？`,
            {
                caocao_hujia_lord_index: indexOfGeneral(state, lord),
                caocao_hujia_candidates: rest,
                caocao_hujia_dodge_ctx: ctx.caocao_hujia_dodge_ctx,
                candidateCardIds: next.hand.filter(c => c.name === BasicCardName.DODGE).map(c => c.id),
            },
            [{ action: 'play', label: '打出【闪】' }, { action: 'decline', label: '不打出' }],
        )
    } else {
        addLog(state, `【${getGeneralName(lord)}】【护驾】没有魏势力角色打出【闪】`)
    }
}) as ResponseHandler)

/** 激将：主公需要打出【杀】时，询问蜀势力其他角色 */
export function tryJijiangForSlash(
    state: GameState,
    lord: GeneralInstance,
    pendingForNext: { type: ResponseType; targetGeneralIndex: number; context: Record<string, unknown> },
    onProvided: (slasher: GeneralInstance, card: Card) => void,
): boolean {
    const hasJijiang = LIUBEI_JIJIANG_IDS.some(id => hasSkill(lord, id))
    if (!hasJijiang) return false
    const candidates = findLordAllyCandidates(state, lord, 'shu', false)
    if (candidates.length === 0) return false
    const ids = candidates.map(g => indexOfGeneral(state, g))
    state.pendingResponseQueue.shift()
    const ask = (who: GeneralInstance, rest: number[]) => {
        pushAsk(state, who, ASK_JIJIANG_PLAY, '激将',
            `主公【${getGeneralName(lord)}】需要【杀】：是否为其打出【杀】？`,
            {
                liubei_jijiang_lord_index: indexOfGeneral(state, lord),
                liubei_jijiang_candidates: rest,
                liubei_jijiang_next_pending: pendingForNext,
                candidateCardIds: who.hand.filter(c => c.name === BasicCardName.ATTACK).map(c => c.id),
            },
            [{ action: 'play', label: '打出【杀】' }, { action: 'decline', label: '不打出' }],
        )
    }
    ask(candidates[0], ids.slice(1))
    addLog(state, `【${getGeneralName(lord)}】发动【激将】，请蜀势力角色打出【杀】`)
    // 由响应处理器在确认后执行 onProvided；这里仅返回 true
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_JIJIANG_PLAY, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending) as any
    const lord = state.generals[Number(ctx.liubei_jijiang_lord_index ?? -1)]
    state.pendingResponseQueue.shift()
    if (!lord?.alive) return
    if (actionOf(data) === 'play') {
        const cardId = pickedIdsOf(data)[0]
        const card = cardId ? general.hand.find(c => c.id === cardId)
            : general.hand.find(c => c.name === BasicCardName.ATTACK)
        if (card && card.name === BasicCardName.ATTACK) {
            general.hand.splice(general.hand.indexOf(card), 1)
            state.discard.push(card)
            addLog(state, `【${getGeneralName(general)}】为【${getGeneralName(lord)}】【激将】打出${cardFullName(card)}`)
            const nextPending = ctx.liubei_jijiang_next_pending as any
            if (nextPending) {
                state.pendingResponseQueue.unshift(nextPending)
            }
            return
        }
    }
    const rest = ((ctx.liubei_jijiang_candidates as number[] | undefined) ?? [])
    const nextIdx = rest.find(i => state.generals[i]?.alive && state.generals[i].hand.some(c => c.name === BasicCardName.ATTACK))
    if (nextIdx !== undefined) {
        const next = state.generals[nextIdx]
        const restNext = rest.filter(i => i !== nextIdx)
        pushAsk(state, next, ASK_JIJIANG_PLAY, '激将',
            `主公【${getGeneralName(lord)}】需要【杀】：是否为其打出【杀】？`,
            {
                liubei_jijiang_lord_index: indexOfGeneral(state, lord),
                liubei_jijiang_candidates: restNext,
                liubei_jijiang_next_pending: ctx.liubei_jijiang_next_pending,
                candidateCardIds: next.hand.filter(c => c.name === BasicCardName.ATTACK).map(c => c.id),
            },
            [{ action: 'play', label: '打出【杀】' }, { action: 'decline', label: '不打出' }],
        )
    } else {
        addLog(state, `【${getGeneralName(lord)}】【激将】没有蜀势力角色打出【杀】`)
    }
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 回合/轮清理钩子
// ═════════════════════════════════════════════════════════════

export function clearZhugeguoPackRound(state: GameState): void {
    for (const g of state.generals) {
        g.roundDamagedByIndices = []
        g.xiaojueAllowedCardIds = []
        g.xiaojueRestrictTurn = undefined
    }
}

// ═════════════════════════════════════════════════════════════
// 通绝（刘焉主公技）：出牌阶段限一次，将任意张手牌交给等量其他群势力角色各一张，
// 本回合不能选择这些角色为刘焉使用牌的目标。
// ═════════════════════════════════════════════════════════════

export const LIUYAN_TONGJUE = 'liuyan_tongjue'

registerSkillUseCase(LIUYAN_TONGJUE, ((a: any) => {
    const { state, general, targets, data, cardIds } = a
    if (!general.alive || !hasSkill(general, LIUYAN_TONGJUE)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    const phaseKey = currentPhaseKey(state)
    if (general.liuyanTongjuePhaseKey !== phaseKey) {
        general.liuyanTongjuePhaseKey = phaseKey
        general.liuyanTongjueCount = 0
    }
    if ((general.liuyanTongjueCount ?? 0) >= 1) return { error: '本阶段【通绝】已使用一次' }
    const givenTargets: GeneralInstance[] = (targets as GeneralInstance[] | undefined)
        ?? ((data?.targetIndices as number[] | undefined) ?? []).map(i => state.generals[i]).filter(Boolean)
    const ids: string[] = (cardIds as string[] | undefined) ?? (data?.cardIds as string[] | undefined) ?? []
    if (givenTargets.length === 0) return { error: '请选择至少一名其他群势力角色' }
    if (ids.length !== givenTargets.length) return { error: '交出的手牌数须与目标角色数相同' }
    if (new Set(givenTargets).size !== givenTargets.length) return { error: '目标角色不能重复' }
    for (const t of givenTargets) {
        if (!t || !t.alive || t === general) return { error: '目标须为其他存活角色' }
        if (kingdomOf(t) !== 'qun') return { error: '只能交给其他群势力角色' }
    }
    const cards: Card[] = []
    for (const id of ids) {
        const card = removeFromHand(general, id)
        if (!card) return { error: '手牌中没有所选的牌' }
        cards.push(card)
    }
    general.liuyanTongjueCount = (general.liuyanTongjueCount ?? 0) + 1
    general.skillsUsedThisTurn.push(LIUYAN_TONGJUE)
    general.liuyanTongjueLocked = givenTargets.map(t => indexOfGeneral(state, t))
    general.liuyanTongjueLockTurn = state.turnSerial
    for (let i = 0; i < givenTargets.length; i++) {
        givenTargets[i].hand.push(cards[i])
    }
    addLog(state, `【${getGeneralName(general)}】发动【通绝】，交给${givenTargets.map(t => `【${getGeneralName(t)}】`).join('')}各一张手牌；本回合不能选择其为自己使用牌的目标`)
}) as any)

// 供检查脚本确认技能注册已加载
export const REGISTERED_SKILL_IDS = [
    ZHUGEGUO_QIRANG, ZHUGEGUO_YUHUA, WENCHOU_XING_LIANZHAN, WENCHOU_XING_WEIMING,
    YANLIANG_XING_XIAOJUE, YANLIANG_XING_CUXIA, ZHUPEILAN_CILV, ZHUPEILAN_TONGDAO,
    ZERONG_CANSI, ZERONG_FOZONG,
]