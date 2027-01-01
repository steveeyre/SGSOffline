/**
 * 乱斗池：张任（伏匿/穿心）、曹芳（诏图/惊惧/危坠）。
 * 口径（与 generals.ts 权威文本对应）：
 *  - 伏匿：攻击范围 0 由 game-state.getAttackRange 拦截；每轮开始由张任逐张人工选目标，
 *    令任意名角色获得共计 ceil(存活数/2) 张【影】；【影】进弃牌堆后本回合使用牌无距离且不可响应。
 *  - 穿心：任意角色结束阶段，询问张任是否发动→人工选一张手牌/装备当无距离【杀】→人工选合法目标，
 *    伤害值 +X（X = 目标本回合回复过的体力值）。
 *  - 诏图：出牌阶段每轮限一次，红色非锦囊牌当【乐不思蜀】放入目标判定区，其回合结束后执行手牌上限-2的额外回合。
 *  - 惊惧：出牌阶段（及响应【闪】/【桃】链）将另一名角色判定区（含蓄谋牌）一张牌移入自己判定区
 *    （多张时人工选），随后可选择视为使用一张基本牌。
 *  - 危坠：其他魏势力角色结束阶段，先询问是否发动，再人工选黑色手牌当【过河拆桥】对曹芳使用。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, ResponseType, TurnPhase,
    type Card, type GameState, type GeneralInstance, TrickType, TrickCardName,
} from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillHandler, registerSkillOption, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { currentPhaseKey, currentRound, hasSkill, indexOfGeneral, kingdomOf, registerHealHook } from './base'
import { gainShadowCards } from './shadow-cards'
import { cardFullName } from '../card-utils'
import { handleBasicCard, handleSlashUse } from './card-play'
import { askChooseTarget } from './damage'
import { askPickCard } from './skill-primitives'
import { registerCardLostHook, enterDiscardPile } from './card-loss-hooks'
import { registerCardUseUnavoidableHook } from './card-use-unavoidable'
import { registerDamageHook } from './damage-hook-registry'
import { discardCardsOf, findCardInHandOrEquip, detachCardFromHandOrEquip, wineUsableThisTurn } from './base'
import { handleDodgeSucceeded, markJianENegate } from './dodge-response'
import { engineDeps } from './generals-shared'
import { maybeShize } from './skill-core'
import { registerSkillXVariable, resolveSkillX } from './skill-x'
import { resolveCaofangJingjuPeach } from './respond-confirm'
import {
    caofangJingjuResponseSources,
    moveCaofangJingjuCardToSelf,
    pushCaofangJingjuResponseOptions,
    type CaofangJingjuResponseMode,
} from './caofang-jingju-response'

export const ZHANGREN_FUNI = 'zhangren_funi'
export const ZHANGREN_CHUANXIN = 'zhangren_chuanxin'
export const CAOFANG_ZHAOTU = 'caofang_zhaotu'
export const CAOFANG_JINGJU = 'caofang_jingju'
export const CAOFANG_WEIZHUI = 'caofang_weizhui'

const CHUANXIN_CONFIRM = 'zhangren_chuanxin_confirm'
const WEIZHUI_SKILL = 'caofang_weizhui_use'

// ── 伏匿：攻击范围 0 / 每轮指定角色获得共计X张影 / 影进弃牌堆后本回合无距离且不可响应 ──
const FUNI_TARGET = 'zhangren_funi_target'

/** 本回合某角色回复的体力值（穿心 X） */
export function zhangrenRecoveredThisTurn(state: GameState, general: GeneralInstance | undefined): number {
    if (!general) return 0
    const turn = state.turnSerial ?? 0
    return (general as any).zhangrenHealTurn === turn ? ((general as any).zhangrenHealAmount ?? 0) : 0
}

registerHealHook((state, target, healed) => {
    if (!target || healed <= 0) return
    const healTurn = state.turnSerial ?? 0
    if ((target as any).zhangrenHealTurn !== healTurn) {
        ;(target as any).zhangrenHealTurn = healTurn
        ;(target as any).zhangrenHealAmount = 0
    }
    ;(target as any).zhangrenHealAmount = ((target as any).zhangrenHealAmount ?? 0) + healed
})

/** 新回合开始时清除伏匿的“本回合”无距离 / 不可响应标记 */
export function clearZhangrenFuniTurn(state: GameState): void {
    for (const g of state.generals) {
        if ((g as any).funiActiveTurn !== undefined) (g as any).funiActiveTurn = undefined
        if ((g as any).funiRangeActive) {
            ;(g as any).funiRangeActive = false
            g.infiniteRangePhase = false
        }
    }
}

/** 影进入弃牌堆：令存活张任本回合使用牌无距离限制且不能被响应 */
export function activateZhangrenFuniFromShadowDiscard(state: GameState): void {
    for (const zr of state.generals) {
        if (!zr.alive || !hasSkill(zr, ZHANGREN_FUNI)) continue
        if ((zr as any).funiActiveTurn === (state.turnSerial ?? 0)) continue
        ;(zr as any).funiActiveTurn = state.turnSerial ?? 0
        zr.infiniteRangePhase = true
        ;(zr as any).funiRangeActive = true
        addLog(state, `【${getGeneralName(zr)}】【伏匿】有【影】进入弃牌堆：本回合使用牌无距离限制且不能被响应`)
    }
}

registerCardLostHook((state, _owner, cards) => {
    if (cards.some(c => c.isShadow)) activateZhangrenFuniFromShadowDiscard(state)
})

registerCardUseUnavoidableHook((state, general, card) => {
    if (!general?.alive || !hasSkill(general, ZHANGREN_FUNI)) return
    if ((general as any).funiActiveTurn !== (state.turnSerial ?? 0)) return
    if (card.unavoidable === true) return
    card.unavoidable = true
})

registerDamageHook((state, _attacker, target, amount, info) => {
    if (!info?.cardId || !info.cardId.startsWith('chuanxin_slash_')) return amount
    const bonus = zhangrenRecoveredThisTurn(state, target)
    if (bonus <= 0) return amount
    return amount + bonus
})

/** 每轮开始：存活张任令任意名角色共计获得 ceil(存活数/2) 张影（由张任逐个选择目标） */
export function maybeZhangrenFuniRoundStart(state: GameState): void {
    const alive = state.generals.filter(g => g.alive)
    const zr = alive.find(g => hasSkill(g, ZHANGREN_FUNI))
    if (!zr) return
    const round = currentRound(state)
    if (zr.funiRound === round) return
    zr.funiRound = round
    const total = resolveSkillX(state, zr, ZHANGREN_FUNI, 'x', Math.ceil(alive.length / 2))
    if (total <= 0) return
    const cands = state.generals.map((g, i) => g.alive ? i : -1).filter(i => i >= 0)
    if (cands.length === 0) return
    askChooseTarget(state, zr, FUNI_TARGET, '伏匿',
        `每轮开始：选择获得一张【影】的角色（共${total}张，剩余${total}张）`,
        cands, { zhangren_funi_remaining: total })
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, FUNI_TARGET, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHANGREN_FUNI)
    const cands = ctx.candidateIndices ?? []
    const idx = data.targetIndex as number | undefined
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择合法目标' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标已不在场' }
    state.pendingResponseQueue.shift()
    gainShadowCards(state, target, 1)
    const remaining = Math.max(0, (ctx.zhangren_funi_remaining ?? 1) - 1)
    if (remaining > 0) {
        const nextCands = state.generals.map((g, i) => g.alive ? i : -1).filter(i => i >= 0)
        if (nextCands.length > 0) {
            askChooseTarget(state, general, FUNI_TARGET, '伏匿',
                `每轮开始：选择获得一张【影】的角色（剩余${remaining}张）`,
                nextCands, { zhangren_funi_remaining: remaining })
        }
    }
}) as ResponseHandler)

/** 穿心合法目标：存活其他角色且在当前攻击范围内；伏匿生效时无距离限制 */
export function zhangrenChuanxinLegalTargets(state: GameState, zr: GeneralInstance): number[] {
    if (!zr?.alive) return []
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && g !== zr
            && getAttackRange(zr, g, state.generals).inRange)
        .map(({ i }) => i)
}

function chuanxinCardPool(general: GeneralInstance): Card[] {
    return [
        ...general.hand,
        ...Object.values(general.equip).filter((c): c is Card => !!c),
    ]
}

const CHUANXIN_PICK = 'zhangren_chuanxin_pick'
const CHUANXIN_TARGET = 'zhangren_chuanxin_target'
let chuanxinSlashSeq = 0

/** 任意角色结束阶段：张任可将一张牌当伤害+X的杀使用（手动选牌、手动选目标） */
export function maybeZhangrenChuanxinEnd(state: GameState, actor: GeneralInstance): boolean {
    const zr = state.generals.find(g => g.alive && hasSkill(g, ZHANGREN_CHUANXIN) && g.hand.length + Object.values(g.equip).filter(Boolean).length > 0)
    if (!zr) return false
    const key = currentPhaseKey(state)
    if (zr.chuanxinEndKey === key) return false
    zr.chuanxinEndKey = key
    const legal = zhangrenChuanxinLegalTargets(state, zr)
    if (legal.length === 0) return false
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, zr),
        context: {
            skillId: CHUANXIN_CONFIRM, skillName: '穿心',
            description: `【${getGeneralName(actor)}】结束阶段：将一张牌当伤害值+X的【杀】使用（X为目标本回合回复过的体力值）？`,
            options: [{ action: 'yes', label: '发动穿心' }, { action: 'decline', label: '不发动' }],
            zhangren_chuanxin_actor: indexOfGeneral(state, actor),
        },
    })
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CHUANXIN_CONFIRM, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHANGREN_CHUANXIN)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') !== 'yes' || !general.alive) return
    const legal = zhangrenChuanxinLegalTargets(state, general)
    const pool = chuanxinCardPool(general)
    if (pool.length === 0 || legal.length === 0) return
    askPickCard(state, general, CHUANXIN_PICK, '穿心', '选择一张牌当【杀】使用', {
        count: 1,
        minCount: 1,
        candidateCardIds: pool.map(c => c.id),
        extra: {
            zhangren_chuanxin_actor: ctx.zhangren_chuanxin_actor,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, CHUANXIN_PICK, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHANGREN_CHUANXIN)
    const id = (data.cardIds ?? [])[0] ?? data.cardId
    const card = id ? findCardInHandOrEquip(general, id as string) : undefined
    if (!card) return { error: '请选择一张手牌或装备牌' }
    const legal = zhangrenChuanxinLegalTargets(state, general)
    if (legal.length === 0) return { error: '没有合法目标' }
    state.pendingResponseQueue.shift()
    askChooseTarget(state, general, CHUANXIN_TARGET, '穿心', '选择【杀】的目标', legal, {
        zhangren_chuanxin_cardId: card.id,
        zhangren_chuanxin_actor: ctx.zhangren_chuanxin_actor,
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, CHUANXIN_TARGET, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHANGREN_CHUANXIN)
    const cardId = ctx.zhangren_chuanxin_cardId
    const idx = data.targetIndex as number | undefined
    const legal = zhangrenChuanxinLegalTargets(state, general)
    if (!cardId || idx === undefined || !legal.includes(idx)) return { error: '请选择合法目标' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标已不在场' }
    state.pendingResponseQueue.shift()
    const detached = detachCardFromHandOrEquip(state, general, cardId)
    if ('error' in detached) return { error: detached.error }
    discardCardsOf(state, general, [detached])
    const slash: Card = {
        id: `chuanxin_slash_${state.turnSerial}_${++chuanxinSlashSeq}`,
        suit: detached.suit ?? CardSuit.SPADE, value: detached.value ?? 1,
        category: CardCategory.BASIC, name: BasicCardName.ATTACK,
        nature: 'normal', virtual: true,
    }
    handleSlashUse(state, general, slash, -1, [target], false)
    addLog(state, `【${getGeneralName(general)}】【穿心】将${cardFullName(detached)}当伤害+${zhangrenRecoveredThisTurn(state, target)}的【杀】对【${getGeneralName(target)}】使用`)
}) as ResponseHandler)

// ═════════════════════ 曹芳 ═════════════════════

/** 惊惧：可从目标判定区（含蓄谋区）移动的牌 */
function caofangJingjuPool(target: GeneralInstance): Card[] {
    return [...(target.judgeZone ?? []), ...(target.xumouCards ?? [])]
}

/** 惊惧：视为使用【杀】的合法目标（攻击范围内、非自己） */
export function caofangJingjuSlashTargets(state: GameState, general: GeneralInstance): number[] {
    if (!general?.alive) return []
    const selfIdx = indexOfGeneral(state, general)
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => i !== selfIdx && g.alive && getAttackRange(general, g, state.generals).inRange)
        .map(({ i }) => i)
}

function pushCaofangJingjuUseOptions(state: GameState, general: GeneralInstance, moved: Card): void {
    const selfIdx = indexOfGeneral(state, general)
    const slashTargets = caofangJingjuSlashTargets(state, general)
    const opts: { action: string; label: string }[] = []
    if (slashTargets.length > 0) {
        opts.push({ action: 'attack', label: '视为使用【杀】' })
        opts.push({ action: 'fire_slash', label: '视为使用【火杀】' })
        opts.push({ action: 'thunder_slash', label: '视为使用【雷杀】' })
    }
    if (general.hp < general.maxHp) opts.push({ action: 'peach', label: '视为使用【桃】' })
    if (wineUsableThisTurn(state, general)) opts.push({ action: 'wine', label: '视为使用【酒】' })
    if (opts.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【惊惧】将${cardFullName(moved)}移至判定区，但没有可视为使用的基本牌`)
        return
    }
    opts.push({ action: 'decline', label: '不视为使用基本牌' })
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'caofang_jingju_use', skillName: '惊惧',
            description: '选择视为使用的基本牌',
            options: opts,
            caofang_jingju_suit: moved.suit,
            caofang_jingju_value: moved.value,
        },
    })
}

function applyCaofangJingjuMove(state: GameState, general: GeneralInstance, target: GeneralInstance, card: Card): void {
    moveCaofangJingjuCardToSelf(state, general, target, card)
    pushCaofangJingjuUseOptions(state, general, card)
}

registerSkillHandler(CAOFANG_ZHAOTU, (state, general, data) => {
    if (!hasSkill(general, CAOFANG_ZHAOTU)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    if (general.zhaotuUsedRound === currentRound(state)) return { error: '本轮已发动过【诏图】' }
    const cardId = (data.cardIds ?? [])[0]
    const card = cardId ? general.hand.find(c => c.id === cardId) : undefined
    // 红色非锦囊牌 = 红色基本牌或红色装备牌（均可从手牌使用）
    if (!card || card.category === CardCategory.TRICK
        || (card.suit !== CardSuit.HEART && card.suit !== CardSuit.DIAMOND)) {
        return { error: '请选择一张红色非锦囊手牌' }
    }
    const tidx = (data.targetIndices ?? [])[0]
    const target = tidx !== undefined ? state.generals[tidx] : undefined
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    const idx = general.hand.findIndex(c => c.id === card.id)
    if (idx >= 0) general.hand.splice(idx, 1)
    const virtual: Card = {
        id: `zhaotu_${card.id}_${currentRound(state)}`,
        suit: card.suit, value: card.value, category: CardCategory.TRICK,
        name: TrickCardName.OVERINDULGENCE, trickType: TrickType.DELAYED, virtual: true,
    }
    target.judgeZone = [...(target.judgeZone ?? []), virtual]
    general.zhaotuUsedRound = currentRound(state)
    // 此回合结束后目标执行一个手牌上限-2的额外回合
    state.zhaotuExtraFor = tidx
    addLog(state, `【${getGeneralName(general)}】【诏图】将红色非锦囊牌【${card.name}】当【乐不思蜀】置于【${getGeneralName(target)}】判定区，其回合结束后执行手牌上限-2的额外回合`)
    return
})

registerSkillHandler(CAOFANG_JINGJU, (state, general, data) => {
    if (!hasSkill(general, CAOFANG_JINGJU)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const tidx = (data.targetIndices ?? [])[0]
    const target = tidx !== undefined ? state.generals[tidx] : undefined
    const pool = target && target !== general ? caofangJingjuPool(target) : []
    if (!target?.alive || target === general || pool.length === 0) {
        return { error: '请选择一名判定区有牌的其他角色' }
    }
    const pickId = (data.cardIds ?? [])[0]
    const picked = pickId ? pool.find(c => c.id === pickId) : undefined
    if (picked) {
        applyCaofangJingjuMove(state, general, target, picked)
        return
    }
    if (pool.length === 1) {
        applyCaofangJingjuMove(state, general, target, pool[0])
        return
    }
    // 判定区有多张牌时必须由发动者人工选一张
    askPickCard(state, general, 'caofang_jingju_pick', '惊惧',
        '选择移至自己判定区的一张牌', {
            count: 1,
            minCount: 1,
            candidateCardIds: pool.map(c => c.id),
            extra: { caofang_jingju_targetIndex: tidx },
        })
    return
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'caofang_jingju_pick', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CAOFANG_JINGJU)
    const cardId = (data.cardIds ?? [])[0] ?? data.cardId
    // ── 响应链（闪/万箭闪/濒死桃）：候选来自任意其他角色的判定区/蓄谋区 ──
    const responseMode = ctx.caofang_jingju_response_mode as CaofangJingjuResponseMode | undefined
    if (responseMode) {
        const source = caofangJingjuResponseSources(state, general).find((s) => s.card.id === cardId)
        if (!source) return { error: '请选择合法的一张牌' }
        state.pendingResponseQueue.shift()
        moveCaofangJingjuCardToSelf(state, general, source.target, source.card)
        const original = state.pendingResponseQueue[0]
        if (!original || (original.type !== ResponseType.DODGE
            && original.type !== ResponseType.AOE_DODGE
            && original.type !== ResponseType.PEACH_SAVE_ASK)) {
            addLog(state, `【${getGeneralName(general)}】【惊惧】响应已结束，不再视为使用基本牌`)
            return
        }
        let dyingIdx: number | undefined
        if (original.type === ResponseType.PEACH_SAVE_ASK) {
            const dying = pendingCtx(original).dyingGeneralIndex
            dyingIdx = typeof dying === 'number' ? dying : undefined
        }
        pushCaofangJingjuResponseOptions(state, general, source.card, responseMode, dyingIdx)
        return
    }
    const tidx = ctx.caofang_jingju_targetIndex
    const target = tidx !== undefined ? state.generals[tidx] : undefined
    if (!target?.alive || target === general) return { error: '目标已不在场' }
    const card = caofangJingjuPool(target).find(c => c.id === cardId)
    if (!card) return { error: '请选择合法的一张牌' }
    state.pendingResponseQueue.shift()
    applyCaofangJingjuMove(state, general, target, card)
}) as ResponseHandler)

/** 惊惧响应链选项窗口：选定视为使用的基本牌后，接回原本的闪/桃/酒响应结算 */
registerSkillOption('caofang_jingju_response_use', (state, general, pending, action) => {
    const ctx = skillPendingCtx(pending, CAOFANG_JINGJU)
    const mode = ctx.caofang_jingju_response_mode as CaofangJingjuResponseMode | undefined
    const qIdx = state.pendingResponseQueue.indexOf(pending)
    const original = qIdx >= 0 ? state.pendingResponseQueue[qIdx + 1] : undefined
    if (!mode || !original) return { error: '响应窗口已结束' }
    if (action === 'decline') {
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(general)}】发动【惊惧】后放弃视为使用基本牌`)
        return
    }
    if (mode === 'peach') {
        if (original.type !== ResponseType.PEACH_SAVE_ASK) return { error: '当前没有濒死求桃询问' }
        if (action !== 'peach' && action !== 'wine') return { error: '请选择视为使用【桃】或【酒】' }
        if (action === 'wine') {
            const dyingIdx = pendingCtx(original).dyingGeneralIndex
            if (typeof dyingIdx !== 'number' || state.generals[dyingIdx] !== general) {
                return { error: '只有濒死角色可以视为使用【酒】自救' }
            }
        }
        state.pendingResponseQueue.shift()
        return resolveCaofangJingjuPeach(state, general, original, action === 'wine' ? BasicCardName.WINE : BasicCardName.PEACH)
    }
    if (action !== 'dodge') return { error: '请选择视为使用【闪】' }
    if (original.type === ResponseType.DODGE) {
        const dodgeCtx = pendingCtx(original) as any
        dodgeCtx.dodgesReceived = (dodgeCtx.dodgesReceived || 0) + 1
        general.wushuangRespondedKey = dodgeCtx.attackCard?.id ?? dodgeCtx.attackCardId ?? ''
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(general)}】【惊惧】视为使用【闪】（${dodgeCtx.dodgesReceived}/${dodgeCtx.requiredDodges}）`)
        if (dodgeCtx.dodgesReceived >= dodgeCtx.requiredDodges) {
            addLog(state, `【${getGeneralName(general)}】成功防御【杀】`)
            handleDodgeSucceeded(state, general, dodgeCtx)
        }
        return
    }
    if (original.type === ResponseType.AOE_DODGE) {
        const aoeCtx = pendingCtx(original)
        const source = state.generals[aoeCtx.sourceGeneralIndex as number]
        // 第一下移除选项确认本身，第二下移除原万箭闪询问
        state.pendingResponseQueue.shift()
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(general)}】【惊惧】视为使用一张【闪】抵挡万箭齐发`)
        markJianENegate(state, general)
        maybeShize(state, source)
        return
    }
    return { error: '当前响应不能以【惊惧】视为使用【闪】' }
})

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'caofang_jingju_slash', ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CAOFANG_JINGJU)
    const idx = data.targetIndex as number | undefined
    const legal = caofangJingjuSlashTargets(state, general)
    if (idx === undefined || !legal.includes(idx)) return { error: '请选择合法目标' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标已不在场' }
    state.pendingResponseQueue.shift()
    const basic = (ctx.caofang_jingju_basic as BasicCardName) ?? BasicCardName.ATTACK
    const vc: Card = {
        id: `jingju_${state.turnSerial ?? 0}_${state.log.length}`,
        suit: (ctx.caofang_jingju_suit as CardSuit) ?? CardSuit.SPADE,
        value: (ctx.caofang_jingju_value as number) ?? 1,
        category: CardCategory.BASIC, name: basic, virtual: true,
    }
    if (basic === BasicCardName.FIRE_SLASH) vc.nature = 'fire'
    if (basic === BasicCardName.THUNDER_SLASH) vc.nature = 'thunder'
    addLog(state, `【${getGeneralName(general)}】【惊惧】视为对【${getGeneralName(target)}】使用【${basic}】`)
    const res = handleBasicCard(state, general, vc, -1, [target])
    if (res && 'error' in res) return res
}) as ResponseHandler)

const WEIZHUI_PICK = 'caofang_weizhui_pick'

function caofangWeizhuiBlackCards(general: GeneralInstance): Card[] {
    return general.hand.filter(c => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
}

function caofangWeizhuiHostHasCard(host: GeneralInstance): boolean {
    return host.hand.length > 0
        || Object.values(host.equip).some(Boolean)
        || host.judgeZone.length > 0
}

function findWeizhuiHost(state: GameState, user: GeneralInstance): GeneralInstance | undefined {
    return state.generals.find(g => g.alive && g !== user && hasSkill(g, CAOFANG_WEIZHUI))
}

function performCaofangWeizhui(
    state: GameState,
    general: GeneralInstance,
    host: GeneralInstance,
    card: Card,
): { error: string } | void {
    if (!general.alive) return { error: '角色已阵亡' }
    if (kingdomOf(general) !== 'wei' || general === host) return { error: '只有其他魏势力角色可以发动【危坠】' }
    if (!host?.alive || !hasSkill(host, CAOFANG_WEIZHUI)) return { error: '场上没有拥有【危坠】的曹芳' }
    if (!caofangWeizhuiHostHasCard(host)) return { error: '曹芳区域内没有牌' }
    if (card.suit !== CardSuit.SPADE && card.suit !== CardSuit.CLUB) return { error: '请选择一张黑色手牌' }
    const idx = general.hand.findIndex(c => c.id === card.id)
    if (idx < 0) return { error: '手牌中没有这张牌' }
    general.hand.splice(idx, 1)
    enterDiscardPile(state, card)
    addLog(state, `【${getGeneralName(general)}】【危坠】将${cardFullName(card)}当【过河拆桥】对【${getGeneralName(host)}】使用`)
    const vc: Card = {
        id: `caofang_weizhui_${state.turnSerial ?? 0}_${state.log.length}_${indexOfGeneral(state, general)}`,
        suit: card.suit,
        value: card.value,
        category: CardCategory.TRICK,
        name: TrickCardName.DISMANTLE,
        trickType: TrickType.INSTANT,
        virtual: true,
    }
    const res = engineDeps().dispatchCardUse(state, general, vc, -1, [host])
    if (res && 'error' in res) {
        // 使用未成立：把已移出作为代价的黑牌退回手牌，保留本次询问结果
        const di = state.discard.lastIndexOf(card)
        if (di >= 0) state.discard.splice(di, 1)
        general.hand.push(card)
        return res
    }
}

/**
 * 危坠（曹芳主公技）：其他魏势力角色的结束阶段，
 * 可将一张黑色手牌当【过河拆桥】对曹芳使用。
 * 由 runEndPhaseSkills 在结束阶段调用；先询问是否发动，再人工选黑色手牌，
 * 之后走标准【过河拆桥】的目标选牌窗口。
 */
export function maybeCaofangWeizhuiEndPhase(state: GameState, general: GeneralInstance): boolean {
    if (!general?.alive || state.turnPhase !== TurnPhase.TURN_END) return false
    if (kingdomOf(general) !== 'wei') return false
    const host = findWeizhuiHost(state, general)
    if (!host || !caofangWeizhuiHostHasCard(host)) return false
    if (caofangWeizhuiBlackCards(general).length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: CAOFANG_WEIZHUI,
            skillName: '危坠',
            description: `是否将一张黑色手牌当【过河拆桥】对曹芳【${getGeneralName(host)}】使用？`,
            caofang_weizhui_host_index: indexOfGeneral(state, host),
            options: [
                { action: 'confirm', label: '发动【危坠】' },
                { action: 'decline', label: '不发动' },
            ],
        },
    })
    addLog(state, `【${getGeneralName(general)}】结束阶段，可发动【危坠】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CAOFANG_WEIZHUI, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, CAOFANG_WEIZHUI)
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline') return
    if (!general.alive || kingdomOf(general) !== 'wei') return
    const host = state.generals[ctx.caofang_weizhui_host_index ?? -1]
        ?? findWeizhuiHost(state, general)
    if (!host?.alive || host === general || !hasSkill(host, CAOFANG_WEIZHUI)
        || !caofangWeizhuiHostHasCard(host)) return
    const cards = caofangWeizhuiBlackCards(general)
    if (cards.length === 0) return
    const presetId = data.cardId ?? (data.cardIds as string[] | undefined)?.[0]
    if (presetId) {
        const preset = cards.find(c => c.id === presetId)
        if (preset) {
            performCaofangWeizhui(state, general, host, preset)
            return
        }
    }
    // 手牌由玩家人工选择；AI 在 ai-respond-skill-pick 中按 caofang_weizhui_pick 分支选牌
    askPickCard(state, general, WEIZHUI_PICK, '危坠',
        `选择一张黑色手牌当【过河拆桥】对【${getGeneralName(host)}】使用`, {
            count: 1,
            minCount: 1,
            mode: 'discard',
            candidateCardIds: cards.map(c => c.id),
            extra: { caofang_weizhui_host_index: indexOfGeneral(state, host) },
            immediate: true,
        })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, WEIZHUI_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const host = state.generals[ctx.caofang_weizhui_host_index ?? -1]
        ?? findWeizhuiHost(state, general)
    const cardId = (data.cardIds as string[] | undefined)?.[0] ?? data.cardId
    const card = general.hand.find(c => c.id === cardId
        && (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB))
    if (!card) return { error: '请选择一张黑色手牌' }
    if (!host?.alive) return { error: '曹芳已不在场' }
    state.pendingResponseQueue.shift()
    return performCaofangWeizhui(state, general, host, card)
}) as ResponseHandler)

registerSkillHandler(CAOFANG_WEIZHUI, (state, general, data) => {
    if (state.turnPhase !== TurnPhase.TURN_END) return { error: '只能在结束阶段发动' }
    const host = findWeizhuiHost(state, general)
    if (!host) return { error: '场上没有拥有【危坠】的角色' }
    const cardId = (data.cardIds ?? [])[0]
    const card = cardId ? general.hand.find(c => c.id === cardId) : undefined
    if (!card) return { error: '请选择一张黑色手牌' }
    return performCaofangWeizhui(state, general, host, card)
})

void WEIZHUI_SKILL

/** 长袖可固定的伏匿 X（存活角色数的一半，向上取整）。 */
registerSkillXVariable({
    skillId: ZHANGREN_FUNI,
    key: 'x',
    evaluate: (state) => Math.ceil(state.generals.filter((g) => g.alive).length / 2),
})
