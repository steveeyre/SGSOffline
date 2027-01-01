import { enterDiscardPile } from './card-loss-hooks'
/**
 * 乱斗池：SP姜维 / 何晏 / 伍孚 / 黄承彦 / SP严夫人 / 庞德公 / 张曼成 / 胡遵 / 魏讽。
 *
 * 19 个技能：
 * - SP姜维：幽复（出牌阶段开始令两名角色依次对对方发动挑衅，结束阶段获得以此法使用/弃置的牌）、
 *   暗计（每回合首次受到无色牌或非游戏牌伤害时防止之）。
 * - 何晏：崖柴（受伤后伤害来源三选一）、清谈（主动：所有有手牌角色同时展示一张，你获得一种花色，
 *   展示此花色者各摸一张，其余弃置）。
 * - 伍孚：忠锷（主动：手牌调整至体力上限，与一名其他角色同时选择并依次执行两项）、
 *   绝忾（限定技：重置忠锷，直到出牌阶段结束本阶段获得过牌的角色不能再使用手牌）。
 * - 黄承彦：解阵（主动：令一名其他角色技能替换为八阵，下回合开始或其八卦阵判定后恢复并拿其一张牌）、
 *   择才（限定技：每轮结束时令一名其他角色获得集智直到下一轮结束）、
 *   隐世（锁定：防止属性/锦囊伤害；他人八卦阵判定时获得判定牌）。
 * - SP严夫人：谗逆（主动：交给一名其他角色若干张手牌，其可将至多等量张牌当决斗使用；
 *   此决斗造成伤害其摸X、受到伤害你弃置所有手牌）、匿伏（锁定：一名角色结束阶段手牌调整至三张）。
 * - 庞德公：和洽（出牌阶段开始：给牌或要牌，获得牌者可将一张手牌当任意基本牌使用）、
 *   隐逸（锁定：每回合限一次，普通伤害来源手牌数和体力值均不等时防止之）。
 * - 张曼成：掠城（主动：标记所有手牌【杀】，本回合对其无次数限制；回合结束其展示手牌并可依次对你还击）、
 *   螽集（使用牌时若没有同花色手牌，可摸至体力上限并弃置X张牌）。
 * - 胡遵：斩涛（自己或攻击范围内角色受到有点数牌伤害后判定，大于伤害牌点数则视为对来源出杀）、
 *   安境（每回合限一次，造成伤害后令至多X名已受伤角色摸一张，体力最少者回复1点）。
 * - 魏讽：惑众（出牌阶段限两次：展示手牌令攻击范围内角色二选一，最后手牌最多其他角色展示并置顶同类型牌）、
 *   蛀国（锁定：每回合限三次，牌堆数量增加后从牌堆底摸两张）。
 *
 * 边界口径（写入条款表）：
 * - 发动“挑衅”按引擎统一挑衅语义：目标出【杀】或令挑衅发起者弃置目标一张牌。
 * - 同时选择类按顺序询问，语义上双方在看见结果前已各自选择；AI 响应由 ai-respond 补全。
 * - 清谈的展示牌暂存于原手牌直到全部选择完成，再统一结算。
 * - 和洽的转化基本牌在获得牌后立即询问一次，按无距离与次数限制结算。
 */
import {
    BasicCardName,
    Card,
    CardCategory,
    CardSuit,
    EquipSlot,
    GameState,
    GeneralInstance,
    ResponseType,
    SkillType,
    TurnPhase,
} from 'sgsoffline-shared'
import { cardFullName } from '../card-utils'
import { drawCards } from '../deck'
import { addLog, getAttackRange, isSlashLikeCard } from '../game-state'
import { getGeneralById, getGeneralName } from '../generals'
import { skillPendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { registerSkillUseCase } from './use-case-registry'
import { askPickCard } from './skill-primitives'
import {
    discardCardsOf, drinkVirtualWine, equipCardsOf, findCardAnywhere, hasSkill, indexOfGeneral,
    lowValueCard, recoverHp, wineUsableThisTurn,
} from './base'
import {
    currentPhaseKey, drawToHand, virtualCardRegistry,
} from './damage'
import { registerDamagePreventHook } from './damage-prevent-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import { registerCardDeclaredHook } from './card-used-hooks'
import { registerCardGainHook } from './card-gain-hooks'
import { registerDrawGainedHook } from './draw-event-hooks'
import { registerDeckGrowHook, runDeckGrowHooks } from './deck-grow-hooks'
import { engineDeps } from './generals-shared'

// ── 技能 id ───────────────────────────────────────────────────
export const JIANGWEI_SP_YOUFU = 'jiangwei_sp_youfu'
export const JIANGWEI_SP_ANJI = 'jiangwei_sp_anji'
export const HEYAN_YAICHAI = 'heyan_yaichai'
export const HEYAN_QINGTAN = 'heyan_qingtan'
export const WUFU_ZHONGE = 'wufu_zhonge'
export const WUFU_JUEKAI = 'wufu_juekai'
export const HUANGCHENGYAN_JIEZHEN = 'huangchengyan_jiezhen'
export const HUANGCHENGYAN_ZECAI = 'huangchengyan_zecai'
export const HUANGCHENGYAN_YINSHI = 'huangchengyan_yinshi'
export const YANFUREN_SP_CHANNI = 'yanfuren_sp_channi'
export const YANFUREN_SP_NIFU = 'yanfuren_sp_nifu'
export const PANGDEGONG_HEQIA = 'pangdegong_heqia'
export const PANGDEGONG_YINYI = 'pangdegong_yinyi'
export const ZHANGMANCHENG_LUECHENG = 'zhangmancheng_luecheng'
export const ZHANGMANCHENG_ZHONGJI = 'zhangmancheng_zhongji'
export const HUZUN_ZHANTAO = 'huzun_zhantao'
export const HUZUN_ANJING = 'huzun_anjing'
export const WEIFENG_HUOZHONG = 'weifeng_huozhong'
export const WEIFENG_ZHUGUO = 'weifeng_zhuguo'

// ── 询问 key ──────────────────────────────────────────────────
const ASK_YOUFU_ASK = 'jiangwei_sp_youfu_ask'
const ASK_YOUFU_FIRST = 'jiangwei_sp_youfu_first'
const ASK_YOUFU_SECOND = 'jiangwei_sp_youfu_second'
const ASK_YOUFU_TIAOXIN = 'jiangwei_sp_youfu_tiaoxin'
const ASK_YAICHAI_CHOICE = 'heyan_yaichai_choice'
const ASK_QINGTAN_PICK = 'heyan_qingtan_pick'
const ASK_QINGTAN_SUIT = 'heyan_qingtan_suit'
const ASK_ZHONGE_TARGET = 'wufu_zhonge_target'
const ASK_ZHONGE_SELF = 'wufu_zhonge_self'
const ASK_ZHONGE_OTHER = 'wufu_zhonge_other'
const ASK_JIEZHEN_TARGET = 'huangchengyan_jiezhen_target'
const ASK_ZECAI_ASK = 'huangchengyan_zecai_ask'
const ASK_ZECAI_TARGET = 'huangchengyan_zecai_target'
const ASK_CHANNI_TARGET = 'yanfuren_sp_channi_target'
const ASK_CHANNI_PICK = 'yanfuren_sp_channi_pick'
const ASK_CHANNI_DUEL = 'yanfuren_sp_channi_duel'
const ASK_CHANNI_DUEL_TARGET = 'yanfuren_sp_channi_duel_target'
const ASK_HEQIA_ASK = 'pangdegong_heqia_ask'
const ASK_HEQIA_TARGET = 'pangdegong_heqia_target'
const ASK_HEQIA_PICK = 'pangdegong_heqia_pick'
const ASK_HEQIA_USE = 'pangdegong_heqia_use'
const ASK_LUECHENG_TARGET = 'zhangmancheng_luecheng_target'
const ASK_LUECHENG_END = 'zhangmancheng_luecheng_end'
const ASK_ZHONGJI_ASK = 'zhangmancheng_zhongji_ask'
const ASK_ZHONGJI_PICK = 'zhangmancheng_zhongji_pick'
const ASK_HUOZHONG_CARD = 'weifeng_huozhong_card'
const ASK_HUOZHONG_CHOICE = 'weifeng_huozhong_choice'

const JUDGE_ZONE_CARD = (g: GeneralInstance): Card[] => g.judgeZone ?? []

// ── 通用小工具 ────────────────────────────────────────────────
function pushAsk(
    state: GameState,
    target: GeneralInstance,
    key: string,
    name: string,
    desc: string,
    extra: Record<string, unknown> = {},
    options?: Array<{ action: string; label: string }>,
): void {
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: key,
            skillName: name,
            description: desc,
            ...(options ? { options } : {}),
            ...extra,
        },
    })
}

function askTarget(
    state: GameState,
    general: GeneralInstance,
    key: string,
    name: string,
    desc: string,
    candidateIndices: number[],
    extra: Record<string, unknown> = {},
): void {
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: { skillId: key, skillName: name, description: desc, candidateIndices, ...extra },
    })
}

function targetIdxOf(data: any): number | undefined {
    const raw = data?.targetIndices?.[0] ?? data?.targetIndex
    if (raw === undefined || raw === null) return undefined
    const n = Number(raw)
    return Number.isFinite(n) ? n : undefined
}

function actionOf(data: any): string {
    return String(data?.action ?? '')
}

function pickedIdsOf(data: any): string[] {
    return (data?.cardIds as string[] | undefined) ?? (data?.cardId ? [String(data.cardId)] : [])
}

function sendToDiscard(state: GameState, cards: Card[]): void {
    for (const c of cards) enterDiscardPile(state, c)
}

function removeFromHand(general: GeneralInstance, cardId: string): Card | undefined {
    const i = general.hand.findIndex((c) => c.id === cardId)
    if (i < 0) return undefined
    return general.hand.splice(i, 1)[0]
}

function removeAreaCard(general: GeneralInstance, cardId: string): Card | undefined {
    const h = removeFromHand(general, cardId)
    if (h) return h
    for (const slot of Object.values(EquipSlot)) {
        const eq = general.equip[slot]
        if (eq && eq.id === cardId) {
            delete general.equip[slot]
            return eq
        }
    }
    const jz = general.judgeZone ?? []
    const ji = jz.findIndex((c) => c.id === cardId)
    if (ji >= 0) return jz.splice(ji, 1)[0]
    return undefined
}

function lowAreaCard(general: GeneralInstance): Card | undefined {
    const hand = lowValueCard(general)
    if (hand) return hand
    for (const slot of Object.values(EquipSlot)) {
        if (general.equip[slot]) return general.equip[slot]
    }
    return (general.judgeZone ?? [])[0]
}

function cardObjOf(state: GameState, cardId?: string): Card | undefined {
    if (!cardId) return undefined
    return findCardAnywhere(state, cardId) ?? virtualCardRegistry.get(cardId)
}

function aliveOthers(state: GameState, self: GeneralInstance): GeneralInstance[] {
    return state.generals.filter((g) => g.alive && g !== self)
}

function sortLow(general: GeneralInstance, cards: Card[], n: number): Card[] {
    return [...cards].sort((a, b) => {
        const la = lowValueCard(general)
        void la
        return (a.value ?? 0) - (b.value ?? 0)
    }).slice(0, n)
}

function discardFromHand(state: GameState, general: GeneralInstance, cards: Card[]): void {
    for (const c of cards) {
        const i = general.hand.findIndex((h) => h.id === c.id)
        if (i >= 0) general.hand.splice(i, 1)
    }
    sendToDiscard(state, cards)
}

/** 绝忾：本阶段获得过牌的角色立即被禁止使用手牌 */
function noteJuekaiGain(state: GameState, receiver: GeneralInstance): void {
    if (!receiver?.alive) return
    const phaseKey = currentPhaseKey(state)
    const owner = state.generals.find((g) => g.alive && hasSkill(g, WUFU_JUEKAI)
        && g.wufuJuekaiPhaseKey === phaseKey)
    if (!owner) return
    const idx = indexOfGeneral(state, receiver)
    const locked = owner.wufuJuekaiLocked ?? (owner.wufuJuekaiLocked = [])
    if (locked.includes(idx)) return
    receiver.cannotUseHandTurn = state.activeGeneralIndex
    locked.push(idx)
    addLog(state, `【${getGeneralName(owner)}】【绝忾】${getGeneralName(receiver)}本阶段获得过牌，不能再使用手牌`)
}

// ═════════════════════════════════════════════════════════════
// SP姜维 · 幽复 / 暗计
// ═════════════════════════════════════════════════════════════
function youfuRecord(state: GameState, ownerIdx: number, card: Card | undefined): void {
    if (!card) return
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    const ids = owner.jiangweiSpYoufuCards ?? (owner.jiangweiSpYoufuCards = [])
    if (!ids.includes(card.id)) ids.push(card.id)
    owner.jiangweiSpYoufuTurn = state.turnSerial
}

function startYoufuTiaoxin(state: GameState, ownerIdx: number, actorIdx: number, targetIdx: number, round: number): void {
    const target = state.generals[targetIdx]
    if (!target?.alive) return
    // 只列出目标真正做得到的选项：手里没有【杀】就不给「出杀」，无牌可弃就不给「弃牌」。
    // 两者都没有时本次挑衅无事发生（标准「挑衅」：不能出杀则弃其一张牌，无牌可弃则无效果），直接进入对方的挑衅。
    const options: { action: string; label: string }[] = []
    if (target.hand.some((c) => isSlashLikeCard(c))) options.push({ action: 'slash', label: '对对方使用一张【杀】' })
    if (lowAreaCard(target)) options.push({ action: 'discard', label: '令其弃置你一张牌' })
    if (options.length === 0) {
        addLog(state, `【${getGeneralName(target)}】既没有【杀】也没有牌可弃置，【挑衅】无事发生`)
        nextYoufuRound(state, ownerIdx, actorIdx, targetIdx, round)
        return
    }
    pushAsk(state, target, ASK_YOUFU_TIAOXIN, '挑衅',
        `【幽复】：${getGeneralName(state.generals[actorIdx])}对你发动挑衅，出【杀】或令其弃置你一张牌`,
        {
            jiangwei_sp_youfu_owner: ownerIdx,
            jiangwei_sp_youfu_actor: actorIdx,
            jiangwei_sp_youfu_target: targetIdx,
            jiangwei_sp_youfu_round: round,
        },
        options)
}

function nextYoufuRound(state: GameState, ownerIdx: number, actorIdx: number, targetIdx: number, round: number): void {
    if (round === 0) {
        startYoufuTiaoxin(state, ownerIdx, targetIdx, actorIdx, 1)
        return
    }
    addLog(state, `【${getGeneralName(state.generals[ownerIdx])}】【幽复】两名角色依次挑衅完毕`)
}

export function maybeJiangweiSpActionStart(state: GameState, general: GeneralInstance): void {
    if (!general?.alive) return
    // 绝忾：上一个出牌阶段的封锁随阶段结束解除
    const phaseKey = currentPhaseKey(state)
    for (const owner of state.generals) {
        if (!owner.wufuJuekaiPhaseKey || owner.wufuJuekaiPhaseKey === phaseKey) continue
        for (const idx of owner.wufuJuekaiLocked ?? []) {
            const g = state.generals[idx]
            if (g && g.cannotUseHandTurn === state.activeGeneralIndex) g.cannotUseHandTurn = undefined
        }
        owner.wufuJuekaiPhaseKey = undefined
        owner.wufuJuekaiLocked = []
    }
    if (hasSkill(general, JIANGWEI_SP_YOUFU)) {
        const alive = state.generals.filter((g) => g.alive).length
        if (alive >= 2) {
            pushAsk(state, general, ASK_YOUFU_ASK, '幽复', '令两名角色依次对对方发动挑衅',
                { jiangwei_sp_youfu_owner: indexOfGeneral(state, general) },
                [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }])
            addLog(state, `【${getGeneralName(general)}】可发动【幽复】`)
        }
    }
    // 和洽（庞德公）：出牌阶段开始时二选一
    if (hasSkill(general, PANGDEGONG_HEQIA)) {
        pushAsk(state, general, ASK_HEQIA_ASK, '和洽', '选择一项：交牌或收牌',
            { pangdegong_heqia_owner: indexOfGeneral(state, general) },
            [
                { action: 'give', label: '交给一名其他角色若干张牌' },
                { action: 'take', label: '令一名有手牌的其他角色交给你若干张牌' },
                { action: 'decline', label: '不发动' },
            ])
        addLog(state, `【${getGeneralName(general)}】可发动【和洽】`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_YOUFU_ASK, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    if (actionOf(data) !== 'confirm') return
    const cands = state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive).map(({ i }) => i)
    if (cands.length < 2) return
    askTarget(state, general, ASK_YOUFU_FIRST, '幽复', '选择第一名发动挑衅的角色', cands, {
        jiangwei_sp_youfu_owner: indexOfGeneral(state, general),
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_YOUFU_FIRST, ((state, general, _pending, data) => {
    const fi = targetIdxOf(data)
    if (fi === undefined || !state.generals[fi]?.alive) return { error: '请选择一名存活角色' }
    state.pendingResponseQueue.shift()
    const cands = state.generals.map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== fi).map(({ i }) => i)
    askTarget(state, general, ASK_YOUFU_SECOND, '幽复', '选择第二名发动挑衅的角色', cands, {
        jiangwei_sp_youfu_owner: indexOfGeneral(state, general),
        jiangwei_sp_youfu_actor: fi,
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_YOUFU_SECOND, ((state, general, _pending, data) => {
    const si = targetIdxOf(data)
    if (si === undefined || !state.generals[si]?.alive) return { error: '请选择一名存活角色' }
    state.pendingResponseQueue.shift()
    const ownerIdx = indexOfGeneral(state, general)
    const aIdx = skillPendingCtx(_pending, JIANGWEI_SP_YOUFU).jiangwei_sp_youfu_actor ?? -1
    if (aIdx < 0 || aIdx === si) return { error: '请选择不同的角色' }
    addLog(state, `【${getGeneralName(general)}】【幽复】令${getGeneralName(state.generals[aIdx])}与${getGeneralName(state.generals[si])}依次对对方发动挑衅`)
    startYoufuTiaoxin(state, ownerIdx, aIdx, si, 0)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_YOUFU_TIAOXIN, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, JIANGWEI_SP_YOUFU)
    const ownerIdx = Number(ctx.jiangwei_sp_youfu_owner ?? -1)
    const actorIdx = Number(ctx.jiangwei_sp_youfu_actor ?? -1)
    const targetIdx = Number(ctx.jiangwei_sp_youfu_target ?? -1)
    const round = Number(ctx.jiangwei_sp_youfu_round ?? 0)
    const actor = state.generals[actorIdx]
    if (!general.alive || !actor?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    const act = actionOf(data)
    if (act === 'slash') {
        const slash = general.hand.find((c) => isSlashLikeCard(c))
        if (!slash) return { error: '你没有【杀】' }
        removeFromHand(general, slash.id)
        sendToDiscard(state, [slash])
        youfuRecord(state, ownerIdx, slash)
        addLog(state, `【${getGeneralName(general)}】因【幽复】挑衅对【${getGeneralName(actor)}】使用【${cardFullName(slash)}】`)
        engineDeps().useVirtualSlash(state, general, actorIdx, { suit: slash.suit, label: '挑衅' })
    } else if (act === 'discard') {
        const card = lowAreaCard(general)
        if (!card) return { error: '目标没有牌可弃置' }
        removeAreaCard(general, card.id)
        sendToDiscard(state, [card])
        youfuRecord(state, ownerIdx, card)
        addLog(state, `【${getGeneralName(actor)}】【挑衅】弃置【${getGeneralName(general)}】一张牌（${cardFullName(card)}）`)
    } else {
        return { error: '请选择一项' }
    }
    state.pendingResponseQueue.shift()
    nextYoufuRound(state, ownerIdx, actorIdx, targetIdx, round)
}) as ResponseHandler)

// 暗计：每回合首次受到无色牌或非游戏牌伤害时防止
registerDamagePreventHook('weimu', 210, (ctx) => {
    const { state, target, amount, damageCardId } = ctx
    if (amount <= 0 || !target?.alive || !hasSkill(target, JIANGWEI_SP_ANJI)) return false
    if (target.jiangweiSpAnjiTurn === state.turnSerial) return false
    const card = cardObjOf(state, damageCardId)
    const colorless = !!card && card.suit === CardSuit.NONE
    const nonGame = !card
    if (!colorless && !nonGame) return false
    target.jiangweiSpAnjiTurn = state.turnSerial
    addLog(state, `【${getGeneralName(target)}】【暗计】防止了${nonGame ? '非游戏牌' : '无色牌'}造成的伤害`)
    return true
})

// ═════════════════════════════════════════════════════════════
// 何晏 · 崖柴 / 清谈
// ═════════════════════════════════════════════════════════════
registerDamageAftershock('afterDamageBoth', 900, (ctx) => {
    const { state, attacker, target, amount } = ctx
    if (amount <= 0 || !target?.alive || !attacker?.alive || attacker === target) return
    if (!hasSkill(target, HEYAN_YAICHAI)) return
    pushAsk(state, attacker, ASK_YAICHAI_CHOICE, '崖柴',
        `【崖柴】：${getGeneralName(target)}受到你的伤害，选择一项`,
        { heyan_yaichai_owner: indexOfGeneral(state, target) },
        [
            { action: 'discard', label: '弃置一半的手牌（向上取整）' },
            { action: 'forbid', label: '本回合不能再使用手牌' },
            { action: 'give', label: '展示手牌并交给其一种花色的所有牌' },
        ])
    addLog(state, `【${getGeneralName(target)}】发动【崖柴】`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_YAICHAI_CHOICE, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, HEYAN_YAICHAI)
    const owner = state.generals[Number(ctx.heyan_yaichai_owner ?? -1)]
    if (!general.alive || !owner?.alive) return
    const act = actionOf(data)
    if (act === 'discard') {
        const n = Math.max(1, Math.ceil(general.hand.length / 2))
        if (general.hand.length === 0) return
        const picked = sortLow(general, general.hand, n)
        discardFromHand(state, general, picked)
        addLog(state, `【${getGeneralName(general)}】【崖柴】弃置${picked.length}张手牌`)
    } else if (act === 'forbid') {
        general.cannotUseHandTurn = state.activeGeneralIndex
        const drawn = drawToHand(state, owner, 2)
        addLog(state, `【${getGeneralName(general)}】【崖柴】本回合不能再使用手牌，${getGeneralName(owner)}摸${drawn.length}张牌`)
    } else if (act === 'give') {
        if (general.hand.length === 0) return
        addLog(state, `【${getGeneralName(general)}】【崖柴】展示手牌：${general.hand.map(cardFullName).join('、')}`)
        const bySuit = new Map<CardSuit, Card[]>()
        for (const c of general.hand) {
            if (!bySuit.has(c.suit)) bySuit.set(c.suit, [])
            bySuit.get(c.suit)!.push(c)
        }
        const best = [...bySuit.values()].sort((a, b) => b.length - a.length)[0] ?? []
        const moved: Card[] = []
        for (const c of best) {
            const card = removeFromHand(general, c.id)
            if (card) moved.push(card)
        }
        owner.hand.push(...moved)
        noteJuekaiGain(state, owner)
        addLog(state, `【${getGeneralName(general)}】【崖柴】将${moved.length}张牌交给${getGeneralName(owner)}`)
    }
}) as ResponseHandler)

function pushQingtanPick(state: GameState, owner: GeneralInstance, participants: number[], pos: number): void {
    while (pos < participants.length) {
        const g = state.generals[participants[pos]]
        if (g?.alive && g.hand.length > 0) {
            askPickCard(state, g, ASK_QINGTAN_PICK, '清谈', '选择一张手牌并同时展示之', {
                count: 1,
                mode: 'heyan_qingtan_pick',
                candidateCardIds: g.hand.map((c) => c.id),
                extra: {
                    heyan_qingtan_owner: indexOfGeneral(state, owner),
                    heyan_qingtan_participants: participants,
                    heyan_qingtan_pos: pos,
                },
            })
            return
        }
        pos++
    }
    finishQingtanChooseSuit(state, owner)
}

function finishQingtanChooseSuit(state: GameState, owner: GeneralInstance): void {
    const selections = owner.heyanQingtanSelections ?? []
    const suits = new Set<CardSuit>()
    for (const sel of selections) {
        const card = state.generals[sel.index]?.hand.find((c) => c.id === sel.cardId)
        if (card) suits.add(card.suit)
    }
    if (suits.size === 0) {
        owner.heyanQingtanSelections = []
        owner.heyanQingtanParticipants = undefined
        return
    }
    const labels: Record<string, string> = { heart: '红桃', diamond: '方块', club: '梅花', spade: '黑桃' }
    const options = [...suits].map((s) => ({ action: String(s), label: `获得${labels[String(s)] ?? s}牌` }))
    pushAsk(state, owner, ASK_QINGTAN_SUIT, '清谈', '选择一种花色获得', {}, options)
}

registerSkillUseCase(HEYAN_QINGTAN, ((a: { state: GameState; general: GeneralInstance }) => {
    const { state, general } = a
    if (!hasSkill(general, HEYAN_QINGTAN)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    const participants = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g.hand.length > 0)
    if (participants.length === 0) return { error: '没有有手牌的角色' }
    general.heyanQingtanSelections = []
    general.heyanQingtanParticipants = participants.map(({ i }) => i)
    addLog(state, `【${getGeneralName(general)}】发动【清谈】`)
    pushQingtanPick(state, general, general.heyanQingtanParticipants!, 0)
}) as any)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_QINGTAN_PICK, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, HEYAN_QINGTAN)
    const ids = pickedIdsOf(data)
    const card = general.hand.find((c) => c.id === ids[0])
    if (!card) return { error: '请选择一张手牌' }
    state.pendingResponseQueue.shift()
    const owner = state.generals[Number(ctx.heyan_qingtan_owner ?? -1)]
    if (!owner?.alive) return
    const pos = Number(ctx.heyan_qingtan_pos ?? 0)
    const participants = ctx.heyan_qingtan_participants ?? []
    owner.heyanQingtanSelections = [...(owner.heyanQingtanSelections ?? []), {
        index: indexOfGeneral(state, general), cardId: card.id,
    }]
    pushQingtanPick(state, owner, participants, pos + 1)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_QINGTAN_SUIT, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const selections = general.heyanQingtanSelections ?? []
    if (selections.length === 0) return
    const cards: Array<{ idx: number; card: Card }> = []
    for (const sel of selections) {
        const g = state.generals[sel.index]
        const c = g?.hand.find((h) => h.id === sel.cardId)
        if (c) cards.push({ idx: sel.index, card: c })
    }
    const suits = new Set(cards.map(({ card }) => card.suit))
    let chosen = actionOf(data) as CardSuit
    if (!suits.has(chosen)) chosen = [...suits][0]
    for (const { idx, card } of cards) {
        const g = state.generals[idx]
        if (!g?.alive) continue
        removeFromHand(g, card.id)
        if (card.suit === chosen) {
            general.hand.push(card)
            const drew = drawToHand(state, g, 1)
            addLog(state, `【清谈】${getGeneralName(g)}展示${cardFullName(card)}（${chosen}），摸${drew.length}张牌`)
        } else {
            enterDiscardPile(state, card)
        }
    }
    general.heyanQingtanSelections = []
    general.heyanQingtanParticipants = undefined
    addLog(state, `【清谈】${getGeneralName(general)}获得${[...general.hand].filter((c) => c.suit === chosen).length}张牌`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 伍孚 · 忠锷 / 绝忾
// ═════════════════════════════════════════════════════════════
function adjustHandToMaxHp(state: GameState, general: GeneralInstance): void {
    const target = general.maxHp
    if (general.hand.length < target) drawToHand(state, general, target - general.hand.length)
    else if (general.hand.length > target) {
        const extra = general.hand.length - target
        discardFromHand(state, general, sortLow(general, general.hand, extra))
    }
}

function executeZhonge(state: GameState, owner: GeneralInstance, target: GeneralInstance, selfChoice: string, otherChoice: string): void {
    if (!owner.alive || !target.alive) return
    const differ = selfChoice !== otherChoice
    const oIdx = indexOfGeneral(state, owner)
    const tIdx = indexOfGeneral(state, target)
    const ownerTimes = differ ? 2 : 1
    const runOp = (actor: GeneralInstance, opp: GeneralInstance, opt: string, times: number) => {
        if (!actor.alive || !opp.alive) return
        if (opt === '1') {
            for (let k = 0; k < times; k++) drawToHand(state, actor, 1)
            addLog(state, `【忠锷】${getGeneralName(actor)}摸${times}张牌`)
        } else {
            for (let k = 0; k < times; k++) {
                if (!actor.alive || !opp.alive) break
                engineDeps().useVirtualSlash(state, actor, indexOfGeneral(state, opp), {
                    noRange: true, noLimit: true, label: '忠锷',
                })
                addLog(state, `【忠锷】${getGeneralName(actor)}视为对${getGeneralName(opp)}使用一张【杀】`)
            }
        }
    }
    runOp(owner, target, selfChoice, ownerTimes)
    runOp(target, owner, otherChoice, 1)
    void oIdx
    void tIdx
}

registerSkillUseCase(WUFU_ZHONGE, ((a: { state: GameState; general: GeneralInstance; targets: GeneralInstance[] }) => {
    const { state, general, targets } = a
    if (!hasSkill(general, WUFU_ZHONGE)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    const cands = aliveOthers(state, general).map((g) => indexOfGeneral(state, g))
    if (cands.length === 0) return { error: '没有其他角色' }
    const ti = targets[0] ? indexOfGeneral(state, targets[0]) : undefined
    if (ti === undefined || !cands.includes(ti)) {
        askTarget(state, general, ASK_ZHONGE_TARGET, '忠锷', '选择一名其他角色', cands)
        return
    }
    adjustHandToMaxHp(state, general)
    pushAsk(state, general, ASK_ZHONGE_SELF, '忠锷', '选择一项（其同时选择）', {
        wufu_zhonge_owner: indexOfGeneral(state, general),
        wufu_zhonge_target: ti,
    }, [{ action: '1', label: '你与其依次摸一张牌' }, { action: '2', label: '你与其依次视为对对方使用一张【杀】' }])
}) as any)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_ZHONGE_TARGET, ((state, general, _pending, data) => {
    const ti = targetIdxOf(data)
    const target = ti === undefined ? undefined : state.generals[ti]
    if (!target?.alive || target === general || !hasSkill(general, WUFU_ZHONGE)) return { error: '请选择一名其他存活角色' }
    state.pendingResponseQueue.shift()
    adjustHandToMaxHp(state, general)
    pushAsk(state, general, ASK_ZHONGE_SELF, '忠锷', '选择一项（其同时选择）', {
        wufu_zhonge_owner: indexOfGeneral(state, general),
        wufu_zhonge_target: ti,
    }, [{ action: '1', label: '你与其依次摸一张牌' }, { action: '2', label: '你与其依次视为对对方使用一张【杀】' }])
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_ZHONGE_SELF, ((state, general, _pending, data) => {
    const ctx = skillPendingCtx(_pending, WUFU_ZHONGE)
    const act = actionOf(data)
    if (act !== '1' && act !== '2') return { error: '请选择一项' }
    state.pendingResponseQueue.shift()
    const ti = Number(ctx.wufu_zhonge_target ?? -1)
    const target = state.generals[ti]
    if (!target?.alive) return
    pushAsk(state, target, ASK_ZHONGE_OTHER, '忠锷', `${getGeneralName(general)}选择了${act === '1' ? '摸牌' : '视为使用【杀】'}，请同时选择一项`, {
        wufu_zhonge_owner: indexOfGeneral(state, general),
        wufu_zhonge_target: ti,
        wufu_zhonge_selfChoice: act,
    }, [{ action: '1', label: '你与其依次摸一张牌' }, { action: '2', label: '你与其依次视为对对方使用一张【杀】' }])
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_ZHONGE_OTHER, ((state, general, _pending, data) => {
    const ctx = skillPendingCtx(_pending, WUFU_ZHONGE)
    const act = actionOf(data)
    if (act !== '1' && act !== '2') return { error: '请选择一项' }
    state.pendingResponseQueue.shift()
    const owner = state.generals[Number(ctx.wufu_zhonge_owner ?? -1)]
    const selfChoice = String(ctx.wufu_zhonge_selfChoice ?? '')
    if (!owner?.alive || !general.alive || !selfChoice) return
    executeZhonge(state, owner, general, selfChoice, act)
}) as ResponseHandler)

registerSkillUseCase(WUFU_JUEKAI, ((a: { state: GameState; general: GeneralInstance }) => {
    const { state, general } = a
    if (!hasSkill(general, WUFU_JUEKAI)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    if (general.usedLimitedSkills.includes(WUFU_JUEKAI)) return { error: '此限定技已使用' }
    general.usedLimitedSkills.push(WUFU_JUEKAI)
    // 重置忠锷
    general.skillsUsedThisTurn = general.skillsUsedThisTurn.filter((id) => id !== WUFU_ZHONGE)
    if (general.skillUseCountsThisTurn) delete general.skillUseCountsThisTurn[WUFU_ZHONGE]
    if (general.skillUsesByPhase) {
        for (const key of Object.keys(general.skillUsesByPhase)) {
            if (key.endsWith(`|${WUFU_ZHONGE}`)) delete general.skillUsesByPhase[key]
        }
    }
    general.wufuJuekaiPhaseKey = currentPhaseKey(state)
    general.wufuJuekaiLocked = []
    addLog(state, `【${getGeneralName(general)}】【绝忾】重置【忠锷】，本阶段获得过牌的角色不能使用手牌`)
}) as any)

registerCardGainHook((state, receiver, added) => {
    if (added.length > 0) noteJuekaiGain(state, receiver)
})
registerDrawGainedHook((state, general, count) => {
    if (count > 0) noteJuekaiGain(state, general)
})

// ═════════════════════════════════════════════════════════════
// 黄承彦 · 解阵 / 择才 / 隐世
// ═════════════════════════════════════════════════════════════
function applyJiezhen(state: GameState, owner: GeneralInstance, target: GeneralInstance): void {
    const ownerIdx = indexOfGeneral(state, owner)
    const def = getGeneralById(target.generalId)
    const lost: string[] = []
    for (const s of def?.skills ?? []) {
        // 权威文本：锁定技、限定技、主公技除外
        if (s.type === SkillType.LOCKED || s.type === SkillType.LIMITED || s.commanderOnly) continue
        if (!target.lostSkills?.includes(s.id) && !lost.includes(s.id)) lost.push(s.id)
    }
    target.lostSkills = [...(target.lostSkills ?? []), ...lost]
    target.acquiredSkills = [...(target.acquiredSkills ?? []), 'wolong_bazhen']
    const list = owner.huangchengyanJiezhen ?? (owner.huangchengyanJiezhen = [])
    list.push({ target: indexOfGeneral(state, target), lostSkills: lost, turn: state.turnSerial ?? 0 })
    addLog(state, `【${getGeneralName(owner)}】【解阵】${getGeneralName(target)}所有非锁定/限定技替换为【八阵】`)
}

function restoreJiezhen(state: GameState, owner: GeneralInstance, target: GeneralInstance, entry: { target: number; lostSkills: string[]; turn: number }): void {
    target.lostSkills = (target.lostSkills ?? []).filter((id) => !entry.lostSkills.includes(id))
    const acq = target.acquiredSkills ?? []
    const bi = acq.indexOf('wolong_bazhen')
    if (bi >= 0) acq.splice(bi, 1)
    target.acquiredSkills = acq
    owner.huangchengyanJiezhen = (owner.huangchengyanJiezhen ?? []).filter((e) => e !== entry)
    addLog(state, `【${getGeneralName(owner)}】【解阵】${getGeneralName(target)}失去【八阵】并恢复原技能`)
    if (owner.alive) {
        const card = lowAreaCard(target)
        if (card) {
            removeAreaCard(target, card.id)
            owner.hand.push(card)
            noteJuekaiGain(state, owner)
            addLog(state, `【解阵】${getGeneralName(owner)}获得${getGeneralName(target)}区域里的${cardFullName(card)}`)
        }
    }
}

registerSkillUseCase(HUANGCHENGYAN_JIEZHEN, ((a: { state: GameState; general: GeneralInstance; targets: GeneralInstance[] }) => {
    const { state, general, targets } = a
    if (!state.generals.some((g) => g.alive && hasSkill(g, HUANGCHENGYAN_JIEZHEN))) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    const cands = aliveOthers(state, general).map((g) => indexOfGeneral(state, g))
    if (cands.length === 0) return { error: '没有其他角色' }
    const ti = targets[0] ? indexOfGeneral(state, targets[0]) : undefined
    if (ti === undefined || !cands.includes(ti)) {
        askTarget(state, general, ASK_JIEZHEN_TARGET, '解阵', '选择一名其他角色', cands)
        return
    }
    applyJiezhen(state, general, state.generals[ti])
}) as any)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_JIEZHEN_TARGET, ((state, general, _pending, data) => {
    const ti = targetIdxOf(data)
    const target = ti === undefined ? undefined : state.generals[ti]
    if (!target?.alive || target === general) return { error: '请选择一名其他存活角色' }
    state.pendingResponseQueue.shift()
    applyJiezhen(state, general, target)
}) as ResponseHandler)

function expireZecaiJizhi(state: GameState): void {
    const round = state.roundState?.roundNumber ?? state.roundSerial ?? 0
    for (const g of state.generals) {
        if (g.huangchengyanZecaiJizhiUntilRound === undefined) continue
        if (g.huangchengyanZecaiJizhiUntilRound > round) continue
        g.acquiredSkills = (g.acquiredSkills ?? []).filter((id) => id !== 'huangyueying_jizhi')
        g.huangchengyanZecaiJizhiUntilRound = undefined
        const owner = state.generals[Number(g.huangchengyanZecaiJizhiOwner ?? -1)]
        addLog(state, `【${getGeneralName(g)}】获得的【集智】到期失效${owner?.alive ? `（${getGeneralName(owner)}【择才】）` : ''}`)
        g.huangchengyanZecaiJizhiOwner = undefined
    }
}

export function triggerHuangchengyanZecaiRoundEnd(state: GameState): void {
    expireZecaiJizhi(state)
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, HUANGCHENGYAN_ZECAI)) continue
        if (g.usedLimitedSkills.includes(HUANGCHENGYAN_ZECAI)) continue
        if (aliveOthers(state, g).length === 0) continue
        pushAsk(state, g, ASK_ZECAI_ASK, '择才', '一轮游戏结束：令一名其他角色获得【集智】直到下一轮结束', {},
            [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }])
        addLog(state, `【${getGeneralName(g)}】可发动【择才】`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_ZECAI_ASK, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (!general.alive || !hasSkill(general, HUANGCHENGYAN_ZECAI)) return
    if (actionOf(data) !== 'confirm') return
    const cands = aliveOthers(state, general).map((g) => indexOfGeneral(state, g))
    if (cands.length === 0) return
    general.usedLimitedSkills.push(HUANGCHENGYAN_ZECAI)
    askTarget(state, general, ASK_ZECAI_TARGET, '择才', '选择一名其他角色获得【集智】', cands)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_ZECAI_TARGET, ((state, general, _pending, data) => {
    const ti = targetIdxOf(data)
    const target = ti === undefined ? undefined : state.generals[ti]
    if (!target?.alive || target === general) return { error: '请选择一名其他存活角色' }
    state.pendingResponseQueue.shift()
    target.acquiredSkills = [...(target.acquiredSkills ?? []), 'huangyueying_jizhi']
    const round = state.roundState?.roundNumber ?? state.roundSerial ?? 0
    target.huangchengyanZecaiJizhiUntilRound = round + 1
    target.huangchengyanZecaiJizhiOwner = indexOfGeneral(state, general)
    addLog(state, `【${getGeneralName(general)}】【择才】${getGeneralName(target)}获得【集智】直到下一轮游戏结束`)
}) as ResponseHandler)

// 隐世①：防止属性伤害或锦囊牌伤害
registerDamagePreventHook('weimu', 220, (ctx) => {
    const { state, target, amount, damageCardId, nature } = ctx
    if (amount <= 0 || !target?.alive || !hasSkill(target, HUANGCHENGYAN_YINSHI)) return false
    const card = cardObjOf(state, damageCardId)
    const attr = nature === 'fire' || nature === 'thunder'
    const trick = card?.category === CardCategory.TRICK
    if (!attr && !trick) return false
    addLog(state, `【${getGeneralName(target)}】【隐世】防止了${attr ? '属性' : '锦囊牌'}伤害`)
    return true
})

/** 八卦阵/八阵判定完成后：先处理解阵恢复，再处理隐世②获得判定牌。由 judge.ts 显式调用。 */
export function maybeHuangchengyanBaguaJudge(state: GameState, judgingGeneral: GeneralInstance, judgeCard: Card): void {
    const jIdx = indexOfGeneral(state, judgingGeneral)
    for (const owner of state.generals) {
        if (!owner.huangchengyanJiezhen?.length) continue
        const entry = owner.huangchengyanJiezhen.find((e) => e.target === jIdx)
        if (entry) restoreJiezhen(state, owner, judgingGeneral, entry)
    }
    const yinshiOwner = state.generals.find((g) => g.alive && hasSkill(g, HUANGCHENGYAN_YINSHI))
    if (yinshiOwner) {
        const di = state.discard.findIndex((c) => c.id === judgeCard.id)
        if (di >= 0) {
            const card = state.discard.splice(di, 1)[0]
            yinshiOwner.hand.push(card)
            noteJuekaiGain(state, yinshiOwner)
            addLog(state, `【${getGeneralName(yinshiOwner)}】【隐世】获得【八卦阵】判定牌${cardFullName(card)}`)
        }
    }
}

// ═════════════════════════════════════════════════════════════
// SP严夫人 · 谗逆 / 匿伏
// ═════════════════════════════════════════════════════════════
function executeChanniGive(state: GameState, owner: GeneralInstance, recipient: GeneralInstance, cards: Card[]): void {
    if (!owner.alive || !recipient.alive || cards.length === 0) return
    const moved: Card[] = []
    for (const c of cards) {
        const card = removeFromHand(owner, c.id)
        if (card) moved.push(card)
    }
    if (moved.length === 0) return
    recipient.hand.push(...moved)
    noteJuekaiGain(state, recipient)
    addLog(state, `【${getGeneralName(owner)}】【谗逆】交给${getGeneralName(recipient)}${moved.length}张手牌`)
    pushAsk(state, recipient, ASK_CHANNI_DUEL, '谗逆',
        `可将至多${moved.length}张手牌当一张【决斗】使用`,
        {
            yanfuren_sp_channi_owner: indexOfGeneral(state, owner),
            yanfuren_sp_channi_recipient: indexOfGeneral(state, recipient),
            yanfuren_sp_channi_count: moved.length,
        },
        [{ action: 'use', label: '视为使用【决斗】' }, { action: 'decline', label: '不发动' }])
}

registerSkillUseCase(YANFUREN_SP_CHANNI, ((a: { state: GameState; general: GeneralInstance; targets: GeneralInstance[]; cardIds: string[] }) => {
    const { state, general, targets, cardIds } = a
    if (!hasSkill(general, YANFUREN_SP_CHANNI)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    if (general.hand.length === 0) return { error: '你没有手牌' }
    const cands = aliveOthers(state, general).map((g) => indexOfGeneral(state, g))
    if (cands.length === 0) return { error: '没有其他角色' }
    const ti = targets[0] ? indexOfGeneral(state, targets[0]) : undefined
    if (ti === undefined || !cands.includes(ti)) {
        askTarget(state, general, ASK_CHANNI_TARGET, '谗逆', '选择一名其他角色', cands)
        return
    }
    if (cardIds.length > 0) {
        const picked = cardIds.map((id) => general.hand.find((c) => c.id === id)).filter((c): c is Card => !!c)
        if (picked.length === 0) return { error: '手牌中找不到指定的牌' }
        executeChanniGive(state, general, state.generals[ti], picked)
        return
    }
    askPickCard(state, general, ASK_CHANNI_PICK, '谗逆', '选择交给其若干张手牌（至少 1 张）', {
        count: general.hand.length,
        mode: 'yanfuren_sp_channi_pick',
        candidateCardIds: general.hand.map((c) => c.id),
        extra: {
            minCount: 1,
            mandatory: true,
            yanfuren_sp_channi_owner: indexOfGeneral(state, general),
            yanfuren_sp_channi_recipient: ti,
            yanfuren_sp_channi_count: general.hand.length,
        },
    })
}) as any)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_CHANNI_TARGET, ((state, general, _pending, data) => {
    const ti = targetIdxOf(data)
    const recipient = ti === undefined ? undefined : state.generals[ti]
    if (!recipient?.alive || recipient === general) return { error: '请选择一名其他存活角色' }
    state.pendingResponseQueue.shift()
    if (general.hand.length === 0) return
    askPickCard(state, general, ASK_CHANNI_PICK, '谗逆', '选择交给其若干张手牌（至少 1 张）', {
        count: general.hand.length,
        mode: 'yanfuren_sp_channi_pick',
        candidateCardIds: general.hand.map((c) => c.id),
        extra: {
            minCount: 1,
            mandatory: true,
            yanfuren_sp_channi_owner: indexOfGeneral(state, general),
            yanfuren_sp_channi_recipient: ti,
            yanfuren_sp_channi_count: general.hand.length,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_CHANNI_PICK, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, YANFUREN_SP_CHANNI)
    const ids = pickedIdsOf(data)
    const picked = ids.map((id) => general.hand.find((c) => c.id === id)).filter((c): c is Card => !!c)
    if (picked.length === 0) return { error: '请至少选择一张手牌' }
    state.pendingResponseQueue.shift()
    const recipient = state.generals[Number(ctx.yanfuren_sp_channi_recipient ?? -1)]
    if (!recipient?.alive || !general.alive) return
    executeChanniGive(state, general, recipient, picked)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_CHANNI_DUEL, ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, YANFUREN_SP_CHANNI)
    const owner = state.generals[Number(ctx.yanfuren_sp_channi_owner ?? -1)]
    const count = Number(ctx.yanfuren_sp_channi_count ?? 0)
    if (!general.alive || !owner?.alive || count <= 0) return
    if (actionOf(data) !== 'use') return
    const cands = aliveOthers(state, general).map((g) => indexOfGeneral(state, g))
    if (cands.length === 0) return
    askTarget(state, general, ASK_CHANNI_DUEL_TARGET, '谗逆', '选择【决斗】的目标', cands, {
        yanfuren_sp_channi_owner: indexOfGeneral(state, owner),
        yanfuren_sp_channi_recipient: indexOfGeneral(state, general),
        yanfuren_sp_channi_count: count,
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_CHANNI_DUEL_TARGET, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, YANFUREN_SP_CHANNI)
    const ti = targetIdxOf(data)
    const target = ti === undefined ? undefined : state.generals[ti]
    if (!target?.alive || target === general) return { error: '请选择一名其他存活角色' }
    state.pendingResponseQueue.shift()
    const ownerIdx = Number(ctx.yanfuren_sp_channi_owner ?? -1)
    const count = Number(ctx.yanfuren_sp_channi_count ?? 0)
    if (!general.alive || count <= 0) return
    const useCards = sortLow(general, general.hand, Math.min(count, general.hand.length))
    for (const c of useCards) removeFromHand(general, c.id)
    sendToDiscard(state, useCards)
    general.yanfurenSpChanniOwner = ownerIdx
    general.yanfurenSpChanniX = useCards.length || 1
    general.yanfurenSpChanniTurn = state.turnSerial
    addLog(state, `【${getGeneralName(general)}】【谗逆】将${useCards.length}张手牌当【决斗】对${getGeneralName(target)}使用`)
    const res = engineDeps().useVirtualDuel(state, general, ti!, '谗逆')
    if (res && 'error' in res) {
        general.yanfurenSpChanniTurn = undefined
        addLog(state, `【谗逆】${res.error}`)
    }
}) as ResponseHandler)

// 谗逆决斗伤害后续
registerDamageAftershock('afterDamageBoth', 930, (ctx) => {
    const { state, attacker, target, amount, fromDuel } = ctx
    if (amount <= 0 || !fromDuel) return
    if (attacker?.alive && attacker.yanfurenSpChanniTurn === state.turnSerial
        && attacker.yanfurenSpChanniOwner !== undefined) {
        const x = attacker.yanfurenSpChanniX ?? 0
        const ownerIdx = attacker.yanfurenSpChanniOwner
        attacker.yanfurenSpChanniTurn = undefined
        attacker.yanfurenSpChanniOwner = undefined
        if (x > 0) {
            const drawn = drawToHand(state, attacker, x)
            addLog(state, `【${getGeneralName(attacker)}】【谗逆】【决斗】造成伤害，摸${drawn.length}张牌`)
        }
        void ownerIdx
    } else if (target?.alive && target.yanfurenSpChanniTurn === state.turnSerial
        && target.yanfurenSpChanniOwner !== undefined) {
        const owner = state.generals[target.yanfurenSpChanniOwner]
        target.yanfurenSpChanniTurn = undefined
        target.yanfurenSpChanniOwner = undefined
        if (owner?.alive && owner.hand.length > 0) {
            const dumped = owner.hand.splice(0)
            sendToDiscard(state, dumped)
            addLog(state, `【${getGeneralName(owner)}】【谗逆】${getGeneralName(target)}受到【决斗】伤害，弃置${dumped.length}张手牌`)
        }
    }
})

// ═════════════════════════════════════════════════════════════
// 庞德公 · 和洽 / 隐逸
// ═════════════════════════════════════════════════════════════
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_HEQIA_ASK, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const act = actionOf(data)
    if (act === 'give') {
        const cands = aliveOthers(state, general).map((g) => indexOfGeneral(state, g))
        if (cands.length === 0 || general.hand.length === 0) return
        askTarget(state, general, ASK_HEQIA_TARGET, '和洽', '选择交给牌的角色', cands, {
            pangdegong_heqia_owner: indexOfGeneral(state, general),
            pangdegong_heqia_mode: 'give',
        })
    } else if (act === 'take') {
        const cands = aliveOthers(state, general).filter((g) => g.hand.length > 0).map((g) => indexOfGeneral(state, g))
        if (cands.length === 0) return
        askTarget(state, general, ASK_HEQIA_TARGET, '和洽', '选择有手牌的其他角色', cands, {
            pangdegong_heqia_owner: indexOfGeneral(state, general),
            pangdegong_heqia_mode: 'take',
        })
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_HEQIA_TARGET, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, PANGDEGONG_HEQIA)
    const ti = targetIdxOf(data)
    const target = ti === undefined ? undefined : state.generals[ti]
    const mode = String(ctx.pangdegong_heqia_mode ?? 'give')
    if (!target?.alive || target === general) return { error: '请选择一名其他存活角色' }
    if (mode === 'give' && general.hand.length === 0) return { error: '你没有手牌' }
    if (mode === 'take' && target.hand.length === 0) return { error: '目标没有手牌' }
    state.pendingResponseQueue.shift()
    const giver = mode === 'give' ? general : target
    askPickCard(state, giver, ASK_HEQIA_PICK, '和洽', '选择要交出的若干张手牌（至少一张）', {
        count: giver.hand.length,
        mode: 'pangdegong_heqia_pick',
        candidateCardIds: giver.hand.map((c) => c.id),
        extra: {
            minCount: 1,
            mandatory: true,
            pangdegong_heqia_owner: indexOfGeneral(state, general),
            pangdegong_heqia_target: ti,
            pangdegong_heqia_mode: mode,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_HEQIA_PICK, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, PANGDEGONG_HEQIA)
    const ids = pickedIdsOf(data)
    const picked = ids.map((id) => general.hand.find((c) => c.id === id)).filter((c): c is Card => !!c)
    if (picked.length === 0) return { error: '请至少选择一张手牌' }
    state.pendingResponseQueue.shift()
    const owner = state.generals[Number(ctx.pangdegong_heqia_owner ?? -1)]
    const target = state.generals[Number(ctx.pangdegong_heqia_target ?? -1)]
    const mode = String(ctx.pangdegong_heqia_mode ?? 'give')
    const receiver = mode === 'give' ? target : owner
    if (!receiver?.alive || !general.alive || !owner?.alive) return
    const moved: Card[] = []
    for (const c of picked) {
        const card = removeFromHand(general, c.id)
        if (card) moved.push(card)
    }
    receiver.hand.push(...moved)
    noteJuekaiGain(state, receiver)
    receiver.pangdegongHeqiaTurn = state.turnSerial
    receiver.pangdegongHeqiaCount = moved.length
    receiver.pangdegongHeqiaOwner = indexOfGeneral(state, owner)
    addLog(state, `【${getGeneralName(owner)}】【和洽】${getGeneralName(general)}将${moved.length}张牌交给${getGeneralName(receiver)}`)
    pushAsk(state, receiver, ASK_HEQIA_USE, '和洽',
        `获得牌的角色可以将一张手牌当任意一张无距离与次数限制的基本牌使用（目标数至多${moved.length}）`,
        {
            pangdegong_heqia_owner: indexOfGeneral(state, owner),
            pangdegong_heqia_count: moved.length,
        },
        [
            { action: 'attack', label: '当【杀】使用' },
            { action: 'fire_slash', label: '当火【杀】使用' },
            { action: 'thunder_slash', label: '当雷【杀】使用' },
            { action: 'peach', label: '当【桃】使用' },
            { action: 'wine', label: '当【酒】使用' },
            { action: 'decline', label: '不发动' },
        ])
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_HEQIA_USE, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (!general.alive || general.hand.length === 0) return
    if (general.pangdegongHeqiaTurn !== state.turnSerial) return
    const act = actionOf(data)
    const card = sortLow(general, general.hand, 1)[0]
    const slashNature = act === 'fire_slash' ? 'fire' : act === 'thunder_slash' ? 'thunder' : act === 'attack' ? 'normal' : undefined
    if (card && slashNature) {
        const foe = aliveOthers(state, general).find((g) => g.faction !== general.faction) ?? aliveOthers(state, general)[0]
        if (foe) {
            removeFromHand(general, card.id)
            sendToDiscard(state, [card])
            const labelName = slashNature === 'fire' ? '火【杀】' : slashNature === 'thunder' ? '雷【杀】' : '【杀】'
            addLog(state, `【${getGeneralName(general)}】【和洽】将${cardFullName(card)}当${labelName}对${getGeneralName(foe)}使用`)
            engineDeps().useVirtualSlash(state, general, indexOfGeneral(state, foe), {
                noRange: true, noLimit: true, suit: card.suit, nature: slashNature, label: '和洽',
            })
        }
    } else if (card && act === 'peach') {
        if (general.hp < general.maxHp) {
            removeFromHand(general, card.id)
            sendToDiscard(state, [card])
            const healed = recoverHp(state, general, 1)
            addLog(state, `【${getGeneralName(general)}】【和洽】将${cardFullName(card)}当【桃】使用，回复${healed}点体力`)
        }
    } else if (card && act === 'wine') {
        if (wineUsableThisTurn(state, general, card)) {
            removeFromHand(general, card.id)
            sendToDiscard(state, [card])
            const ok = drinkVirtualWine(state, general)
            addLog(state, `【${getGeneralName(general)}】【和洽】将${cardFullName(card)}当【酒】使用${ok ? '' : '失败'}`)
        }
    }
    general.pangdegongHeqiaTurn = undefined
    general.pangdegongHeqiaCount = undefined
    general.pangdegongHeqiaOwner = undefined
}) as ResponseHandler)

// 隐逸：每回合限一次，防止普通伤害
registerDamagePreventHook('weimu', 230, (ctx) => {
    const { state, attacker, target, amount, nature } = ctx
    if (amount <= 0 || !target?.alive || !hasSkill(target, PANGDEGONG_YINYI)) return false
    if (!attacker?.alive || attacker === target) return false
    if (nature && nature !== 'normal') return false
    if (target.pangdegongYinyiTurn === state.turnSerial) return false
    if (attacker.hand.length === target.hand.length) return false
    if (attacker.hp === target.hp) return false
    target.pangdegongYinyiTurn = state.turnSerial
    addLog(state, `【${getGeneralName(target)}】【隐逸】防止了${getGeneralName(attacker)}造成的普通伤害`)
    return true
})

// ═════════════════════════════════════════════════════════════
// 张曼成 · 掠城 / 螽集
// ═════════════════════════════════════════════════════════════
registerSkillUseCase(ZHANGMANCHENG_LUECHENG, ((a: { state: GameState; general: GeneralInstance; targets: GeneralInstance[] }) => {
    const { state, general, targets } = a
    if (!hasSkill(general, ZHANGMANCHENG_LUECHENG)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    const cands = aliveOthers(state, general).map((g) => indexOfGeneral(state, g))
    if (cands.length === 0) return { error: '没有其他角色' }
    const ti = targets[0] ? indexOfGeneral(state, targets[0]) : undefined
    if (ti === undefined || !cands.includes(ti)) {
        askTarget(state, general, ASK_LUECHENG_TARGET, '掠城', '选择一名其他角色', cands)
        return
    }
    const slashIds = general.hand.filter((c) => isSlashLikeCard(c)).map((c) => c.id)
    general.luechengTurn = state.turnSerial
    general.luechengTarget = ti
    general.luechengSlashIds = slashIds
    general.zhangmanchengLuechengEndTurn = state.turnSerial
    addLog(state, `【${getGeneralName(general)}】【掠城】选择${getGeneralName(state.generals[ti])}，标记${slashIds.length}张【杀】`)
}) as any)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_LUECHENG_TARGET, ((state, general, _pending, data) => {
    const ti = targetIdxOf(data)
    const target = ti === undefined ? undefined : state.generals[ti]
    if (!target?.alive || target === general) return { error: '请选择一名其他存活角色' }
    state.pendingResponseQueue.shift()
    const slashIds = general.hand.filter((c) => isSlashLikeCard(c)).map((c) => c.id)
    general.luechengTurn = state.turnSerial
    general.luechengTarget = ti
    general.luechengSlashIds = slashIds
    general.zhangmanchengLuechengEndTurn = state.turnSerial
    addLog(state, `【${getGeneralName(general)}】【掠城】选择${getGeneralName(target)}，标记${slashIds.length}张【杀】`)
}) as ResponseHandler)

/** 回合开始时：解阵的下个回合开始时恢复目标技能。由 turn-start-phase 调用 */
export function maybeJiangweiSpTurnStart(state: GameState, general: GeneralInstance): void {
    if (!general?.alive || !hasSkill(general, HUANGCHENGYAN_JIEZHEN)) return
    if (!general.huangchengyanJiezhen?.length) return
    for (const entry of [...general.huangchengyanJiezhen]) {
        const target = state.generals[entry.target]
        if (target?.alive) restoreJiezhen(state, general, target, entry)
        else general.huangchengyanJiezhen = general.huangchengyanJiezhen.filter((e) => e !== entry)
    }
}

/** 结束阶段处理：幽复回收牌、掠城回合结束还击、匿伏调整手牌。由 turn-end-phase 调用 */
export function maybeJiangweiSpEndPhase(state: GameState, active: GeneralInstance): void {
    // 幽复：结束阶段获得以此法使用和弃置的牌
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, JIANGWEI_SP_YOUFU)) continue
        if (owner.jiangweiSpYoufuTurn !== state.turnSerial) continue
        const ids = owner.jiangweiSpYoufuCards ?? []
        const got: Card[] = []
        for (const id of ids) {
            const di = state.discard.findIndex((c) => c.id === id)
            if (di >= 0) got.push(state.discard.splice(di, 1)[0])
        }
        if (got.length > 0) {
            owner.hand.push(...got)
            noteJuekaiGain(state, owner)
            addLog(state, `【${getGeneralName(owner)}】【幽复】获得${got.length}张以此法使用/弃置的牌`)
        }
        owner.jiangweiSpYoufuCards = []
        owner.jiangweiSpYoufuTurn = undefined
    }
    // 掠城：回合结束时目标展示手牌并可依次对张曼成使用其中的【杀】
    if (active?.alive && hasSkill(active, ZHANGMANCHENG_LUECHENG)
        && active.luechengTurn === state.turnSerial
        && active.zhangmanchengLuechengEndTurn === state.turnSerial) {
        const ti = active.luechengTarget
        const target = ti === undefined ? undefined : state.generals[ti]
        if (target?.alive) {
            active.zhangmanchengLuechengEndTurn = undefined
            addLog(state, `【${getGeneralName(active)}】【掠城】回合结束，${getGeneralName(target)}展示手牌：${target.hand.map(cardFullName).join('、') || '无'}`)
            if (target.hand.some((c) => isSlashLikeCard(c))) {
                pushAsk(state, target, ASK_LUECHENG_END, '掠城',
                    `是否依次对${getGeneralName(active)}使用展示手牌中的【杀】？`,
                    {
                        zhangmancheng_luecheng_owner: indexOfGeneral(state, active),
                    },
                    [{ action: 'use', label: '依次使用这些【杀】' }, { action: 'decline', label: '不使用' }])
            }
        }
    }
    // 匿伏：一名角色的结束阶段，将手牌摸至或弃置至三张
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, YANFUREN_SP_NIFU)) continue
        if (g.hand.length < 3) {
            const n = drawToHand(state, g, 3 - g.hand.length).length
            if (n > 0) addLog(state, `【${getGeneralName(g)}】【匿伏】摸${n}张牌至三张`)
        } else if (g.hand.length > 3) {
            const extra = g.hand.length - 3
            const dumped = sortLow(g, g.hand, extra)
            discardFromHand(state, g, dumped)
            addLog(state, `【${getGeneralName(g)}】【匿伏】弃置${dumped.length}张手牌至三张`)
        }
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_LUECHENG_END, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (!general.alive || actionOf(data) !== 'use') return
    const ownerIdx = Number(skillPendingCtx(_pending, ZHANGMANCHENG_LUECHENG).zhangmancheng_luecheng_owner ?? -1)
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    const slashes = general.hand.filter((c) => isSlashLikeCard(c))
    for (const c of slashes) {
        if (!general.alive || !owner.alive) break
        if (!general.hand.some((h) => h.id === c.id)) continue
        removeFromHand(general, c.id)
        sendToDiscard(state, [c])
        addLog(state, `【${getGeneralName(general)}】【掠城】对${getGeneralName(owner)}使用${cardFullName(c)}`)
        engineDeps().useVirtualSlash(state, general, ownerIdx, { suit: c.suit, label: '掠城' })
    }
}) as ResponseHandler)

// 螽集：使用牌时，若没有与此牌花色相同的手牌，可摸至体力上限并弃X张
registerCardDeclaredHook((state, user, card) => {
    if (!user?.alive || !hasSkill(user, ZHANGMANCHENG_ZHONGJI)) return
    if (!card.suit || card.suit === CardSuit.NONE) return
    if (user.hand.some((c) => c.suit === card.suit)) return
    pushAsk(state, user, ASK_ZHONGJI_ASK, '螽集',
        `你没有与${cardFullName(card)}花色相同的手牌，可将手牌摸至体力上限并弃X张牌`, {},
        [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }])
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_ZHONGJI_ASK, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (!general.alive || actionOf(data) !== 'confirm' || !hasSkill(general, ZHANGMANCHENG_ZHONGJI)) return
    const turn = state.turnSerial
    const count = general.zhangmanchengZhongjiTurn === turn ? (general.zhangmanchengZhongjiCount ?? 0) + 1 : 1
    general.zhangmanchengZhongjiTurn = turn
    general.zhangmanchengZhongjiCount = count
    if (general.hand.length < general.maxHp) {
        const n = drawToHand(state, general, general.maxHp - general.hand.length).length
        addLog(state, `【${getGeneralName(general)}】【螽集】摸${n}张牌至体力上限`)
    }
    const pool = [
        ...general.hand,
        ...Object.values(general.equip).filter((c): c is Card => !!c),
    ]
    const dumpN = Math.min(count, pool.length)
    if (dumpN > 0) {
        // 弃置哪 X 张牌由张曼成自己选（手牌或装备），不再按价值自动弃
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: ASK_ZHONGJI_PICK,
                skillName: '螽集',
                description: `选择弃置${dumpN}张牌（第${count}次发动【螽集】）`,
                count: dumpN,
                minCount: dumpN,
                candidateCardIds: pool.map((c) => c.id),
                zhangmancheng_zhongji_dumpN: dumpN,
            },
        })
    } else {
        addLog(state, `【${getGeneralName(general)}】【螽集】没有可弃置的牌`)
    }}) as ResponseHandler)


registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_ZHONGJI_PICK, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHANGMANCHENG_ZHONGJI)
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? [])]
    const need = Number(ctx.zhangmancheng_zhongji_dumpN ?? 0)
    if (need > 0 && ids.length !== need) return { error: `请选择 ${need} 张牌` }
    const allowed = ctx.candidateCardIds ?? []
    if (ids.some((id) => !allowed.includes(id))) return { error: '请选择合法的牌' }
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const dropped: Card[] = []
    for (const id of ids) {
        const hi = general.hand.findIndex((c) => c.id === id)
        if (hi >= 0) {
            dropped.push(general.hand.splice(hi, 1)[0])
            continue
        }
        for (const slot of Object.keys(general.equip) as Array<keyof typeof general.equip>) {
            if (general.equip[slot]?.id === id) {
                dropped.push(general.equip[slot]!)
                general.equip[slot] = undefined
                break
            }
        }
    }
    sendToDiscard(state, dropped)
    addLog(state, `【${getGeneralName(general)}】【螽集】弃置${dropped.map(cardFullName).join('、')}`)
}) as ResponseHandler)
// ═════════════════════════════════════════════════════════════
// 胡遵 · 斩涛 / 安境
// ═════════════════════════════════════════════════════════════
registerDamageAftershock('afterDamageBoth', 910, (ctx) => {
    const { state, attacker, target, amount, damageCardId } = ctx
    if (amount <= 0 || !attacker?.alive || !target?.alive) return
    const card = cardObjOf(state, damageCardId)
    if (!card || !Number.isFinite(card.value) || card.value <= 0) return
    for (const huzun of state.generals) {
        if (!huzun.alive || huzun === attacker || !hasSkill(huzun, HUZUN_ZHANTAO)) continue
        const inRange = target === huzun || getAttackRange(huzun, target, state.generals).inRange
        if (!inRange) continue
        // 原文「你可以进行一次判定」：弹出是否发动窗口（AI 无代价必确认）
        const hzIdx = indexOfGeneral(state, huzun)
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: hzIdx,
            context: {
                skillId: HUZUN_ZHANTAO,
                skillName: '斩涛',
                description: `进行判定，若点数大于造成伤害的牌点数（${card.value}），视为对${getGeneralName(attacker)}使用一张【杀】`,
                options: [
                    { action: 'confirm', label: '发动【斩涛】' },
                    { action: 'decline', label: '不发动' },
                ],
                huzun_zhantao_owner: hzIdx,
                huzun_zhantao_attacker: indexOfGeneral(state, attacker),
                huzun_zhantao_damageCardId: damageCardId,
            },
        })
        addLog(state, `【${getGeneralName(huzun)}】可发动【斩涛】`)
    }
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, HUZUN_ZHANTAO, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, HUZUN_ZHANTAO)
    state.pendingResponseQueue.shift()
    if (actionOf(data) !== 'confirm') return
    const huzun = state.generals[Number(ctx.huzun_zhantao_owner ?? indexOfGeneral(state, general))]
    const attacker = state.generals[Number(ctx.huzun_zhantao_attacker ?? -1)]
    const card = cardObjOf(state, ctx.huzun_zhantao_damageCardId)
    if (!huzun?.alive || !attacker?.alive || !card || !hasSkill(huzun, HUZUN_ZHANTAO)) return
    const judgeCards = drawCards(state, 1)
    const judge = judgeCards[0]
    if (!judge) return
    enterDiscardPile(state, judge)
    addLog(state, `【${getGeneralName(huzun)}】【斩涛】判定：${cardFullName(judge)}（伤害牌点数${card.value}）`)
    if (judge.value > card.value) {
        addLog(state, `【${getGeneralName(huzun)}】【斩涛】判定点数大于伤害牌，视为对${getGeneralName(attacker)}使用一张【杀】`)
        engineDeps().useVirtualSlash(state, huzun, indexOfGeneral(state, attacker), { label: '斩涛' })
    }
}) as ResponseHandler)

registerDamageAftershock('afterDamageBoth', 920, (ctx) => {
    const { state, attacker, amount } = ctx
    if (amount <= 0 || !attacker?.alive || !hasSkill(attacker, HUZUN_ANJING)) return
    if (attacker.huzunAnjingTurn === state.turnSerial) return
    if ((attacker as unknown as { huzunAnjingPromptTurn?: number }).huzunAnjingPromptTurn === state.turnSerial) return
    const count = (attacker.huzunAnjingCount ?? 0) + 1
    const injured = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g.hp < g.maxHp)
        .map(({ i }) => i)
    if (injured.length === 0) return
    ;(attacker as unknown as { huzunAnjingPromptTurn?: number }).huzunAnjingPromptTurn = state.turnSerial
    const maxPick = Math.min(count, injured.length)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, attacker),
        context: {
            skillId: HUZUN_ANJING,
            skillName: '安境',
            description: `令至多${maxPick}名已受伤角色各摸一张牌，其中体力值最少的角色回复1点体力`,
            options: [
                { action: 'confirm', label: '发动【安境】' },
                { action: 'decline', label: '不发动' },
            ],
            targetSelectOnActivate: true,
            minTargets: 1,
            maxTargets: maxPick,
            targetCandidates: injured,
            huzun_anjing_owner: indexOfGeneral(state, attacker),
            huzun_anjing_x: maxPick,
        },
    })
    addLog(state, `【${getGeneralName(attacker)}】可发动【安境】`)
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, HUZUN_ANJING, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, HUZUN_ANJING)
    state.pendingResponseQueue.shift()
    const owner = state.generals[Number(ctx.huzun_anjing_owner ?? indexOfGeneral(state, general))]
    search: {
        if (!owner?.alive) break search
        if (actionOf(data) !== 'confirm') break search
        const x = Math.max(1, Number(ctx.huzun_anjing_x ?? 1))
        const raw = (data as { targetIndices?: number[]; targetIndex?: number })
        let picked = Array.isArray(raw.targetIndices) ? raw.targetIndices
            : (typeof raw.targetIndex === 'number' ? [raw.targetIndex] : [])
        picked = [...new Set(picked)].filter((i) => state.generals[i]?.alive && state.generals[i].hp < state.generals[i].maxHp).slice(0, x)
        if (picked.length === 0) break search
        owner.huzunAnjingTurn = state.turnSerial
        owner.huzunAnjingCount = (owner.huzunAnjingCount ?? 0) + 1
        const generals = picked.map((i) => state.generals[i])
        for (const g of generals) drawToHand(state, g, 1)
        const lowest = [...generals].sort((a, b) => a.hp - b.hp)[0]
        if (lowest) recoverHp(state, lowest, 1)
        addLog(state, `【${getGeneralName(owner)}】【安境】令${generals.length}名已受伤角色各摸一张牌，${lowest ? getGeneralName(lowest) : ''}回复1点体力`)
        return
    }
    // 未确认或没有合法目标：撤销本次提示标记，允许本回合后续伤害再次询问
    if (owner) (owner as unknown as { huzunAnjingPromptTurn?: number }).huzunAnjingPromptTurn = undefined
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 魏讽 · 惑众 / 蛀国
// ═════════════════════════════════════════════════════════════
function pushHuozhongNext(state: GameState, owner: GeneralInstance): void {
    const targets = owner.weifengHuozhongTargets ?? []
    let pos = owner.weifengHuozhongPos ?? 0
    while (pos < targets.length) {
        const g = state.generals[targets[pos]]
        if (g?.alive) {
            owner.weifengHuozhongPos = pos
            pushAsk(state, g, ASK_HUOZHONG_CHOICE, '惑众', '选择：获得一名不为其与魏讽的角色一张牌，或交给魏讽一张牌',
                {
                    weifeng_huozhong_owner: indexOfGeneral(state, owner),
                    weifeng_huozhong_targets: targets,
                },
                [{ action: 'gain', label: '获得一名其他角色一张牌' }, { action: 'give', label: '交给魏讽一张牌' }])
            return
        }
        pos++
    }
    owner.weifengHuozhongPos = pos
    finishHuozhong(state, owner)
}

function finishHuozhong(state: GameState, owner: GeneralInstance): void {
    const cardId = owner.weifengHuozhongCardId
    const shown = cardId ? owner.hand.find((c) => c.id === cardId) : undefined
    const category = shown?.category
    owner.weifengHuozhongCardId = undefined
    owner.weifengHuozhongTargets = undefined
    owner.weifengHuozhongPos = undefined
    if (!owner.alive || !category) return
    const others = aliveOthers(state, owner)
    if (others.length === 0) return
    const maxHand = Math.max(...others.map((g) => g.hand.length))
    const top = others.filter((g) => g.hand.length === maxHand)
    for (const g of top) {
        addLog(state, `【${getGeneralName(g)}】【惑众】手牌数最多，展示手牌：${g.hand.map(cardFullName).join('、') || '无'}`)
        const toTop = g.hand.filter((c) => c.category === category)
        if (toTop.length === 0) continue
        const beforeLen = state.deck.length
        for (let i = toTop.length - 1; i >= 0; i--) {
            removeFromHand(g, toTop[i].id)
            state.deck.unshift(toTop[i])
        }
        addLog(state, `【惑众】${toTop.length}张同类型牌置入牌堆顶`)
        runDeckGrowHooks(state, beforeLen)
    }
}

function beginHuozhong(state: GameState, owner: GeneralInstance, cardId: string, targetIndices: number[]): void {
    owner.weifengHuozhongCardId = cardId
    owner.weifengHuozhongTargets = targetIndices
    owner.weifengHuozhongPos = 0
    const card = owner.hand.find((c) => c.id === cardId)
    addLog(state, `【${getGeneralName(owner)}】【惑众】展示${card ? cardFullName(card) : '一张手牌'}，选择${targetIndices.length}名角色`)
    pushHuozhongNext(state, owner)
}

registerSkillUseCase(WEIFENG_HUOZHONG, ((a: { state: GameState; general: GeneralInstance; targets: GeneralInstance[]; cardIds: string[] }) => {
    const { state, general, targets, cardIds } = a
    if (!hasSkill(general, WEIFENG_HUOZHONG)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    if (general.hand.length === 0) return { error: '你没有手牌' }
    const inRangeOthers = aliveOthers(state, general)
        .filter((g) => getAttackRange(general, g, state.generals).inRange)
    if (inRangeOthers.length === 0) return { error: '攻击范围内没有其他角色' }
    let pickedTargets: number[] = []
    if (targets && targets.length > 0) {
        pickedTargets = targets.map((g) => indexOfGeneral(state, g))
            .filter((i) => inRangeOthers.some((g) => indexOfGeneral(state, g) === i))
    } else {
        pickedTargets = inRangeOthers.map((g) => indexOfGeneral(state, g))
    }
    if (pickedTargets.length === 0) return { error: '请选择攻击范围内的其他角色' }
    const cardId = cardIds[0]
    if (cardId && general.hand.some((c) => c.id === cardId)) {
        beginHuozhong(state, general, cardId, pickedTargets)
        return
    }
    askPickCard(state, general, ASK_HUOZHONG_CARD, '惑众', '选择一张手牌展示', {
        count: 1,
        mode: 'weifeng_huozhong_card',
        candidateCardIds: general.hand.map((c) => c.id),
        extra: { weifeng_huozhong_owner: indexOfGeneral(state, general), weifeng_huozhong_targets: pickedTargets },
    })
}) as any)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_HUOZHONG_CARD, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, WEIFENG_HUOZHONG)
    const ids = pickedIdsOf(data)
    const card = general.hand.find((c) => c.id === ids[0])
    if (!card) return { error: '请选择一张手牌' }
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const targets = ctx.weifeng_huozhong_targets ?? []
    beginHuozhong(state, general, card.id, targets)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_HUOZHONG_CHOICE, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, WEIFENG_HUOZHONG)
    const owner = state.generals[Number(ctx.weifeng_huozhong_owner ?? -1)]
    if (!general.alive || !owner?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    const act = actionOf(data)
    if (act === 'give') {
        if (general.hand.length === 0) return { error: '你没有手牌' }
        const card = sortLow(general, general.hand, 1)[0]
        if (!card) return { error: '你没有手牌' }
        removeFromHand(general, card.id)
        owner.hand.push(card)
        noteJuekaiGain(state, owner)
        addLog(state, `【${getGeneralName(general)}】【惑众】交给${getGeneralName(owner)}${cardFullName(card)}`)
    } else if (act === 'gain') {
        const donor = state.generals.find((g) => g.alive && g !== general && g !== owner && !!lowAreaCard(g))
        if (donor) {
            const card = lowAreaCard(donor)!
            removeAreaCard(donor, card.id)
            general.hand.push(card)
            noteJuekaiGain(state, general)
            addLog(state, `【${getGeneralName(general)}】【惑众】获得${getGeneralName(donor)}的${cardFullName(card)}`)
        } else {
            return { error: '没有可获得的牌' }
        }
    } else {
        return { error: '请选择一项' }
    }
    state.pendingResponseQueue.shift()
    owner.weifengHuozhongPos = (owner.weifengHuozhongPos ?? 0) + 1
    pushHuozhongNext(state, owner)
}) as ResponseHandler)

// 蛀国：每回合限三次，牌堆数量增加后从牌堆底摸两张
registerDeckGrowHook((state) => {
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, WEIFENG_ZHUGUO)) continue
        if (g.weifengZhuguoTurn !== state.turnSerial) {
            g.weifengZhuguoTurn = state.turnSerial
            g.weifengZhuguoCount = 0
        }
        if ((g.weifengZhuguoCount ?? 0) >= 3) continue
        const bottom: Card[] = []
        for (let i = 0; i < 2; i++) {
            if (state.deck.length === 0) break
            bottom.push(state.deck.pop()!)
        }
        if (bottom.length === 0) continue
        g.weifengZhuguoCount = (g.weifengZhuguoCount ?? 0) + 1
        g.hand.push(...bottom)
        noteJuekaiGain(state, g)
        addLog(state, `【${getGeneralName(g)}】【蛀国】从牌堆底摸${bottom.length}张牌（本回合第${g.weifengZhuguoCount}次）`)
    }
})

// 占位引用，避免未使用导入告警
void discardCardsOf
void equipCardsOf
void JUDGE_ZONE_CARD
void BasicCardName