/**
 * 技能实现：张嶷（捐往 / 矢志）、马伦（辩眉 / 营盈）、王濬（踏浪 / 乘流）。
 *
 * 口径说明（原文见 generals.ts，差异处在此标注）：
 *
 * 捐往（张嶷）——出牌阶段限一次
 *   - 选一名有手牌的其他角色拼点；拼点后「输家使用拼点牌中的伤害牌或失去 1 点体力」：
 *     若输家自己的拼点牌是伤害牌（【杀】/【决斗】/【南蛮入侵】/【万箭齐发】/【火攻】），
 *     可以选「对赢家使用」，否则只能失去 1 点体力；由输家本人二选一。
 *   - 「此流程重复至你赢」：只要张嶷没赢，就自动用同一名对手再拼一次（不再消耗技能次数）。
 *   - 拼点牌已经进弃牌堆：由没赢的角色选择用自己那张拼点牌走 dispatchCardUse 按实体牌结算（保留花色点数与实体牌钩子），或失去 1 点体力；\n *     张嶷赢时对手付代价后结束，张嶷没赢时付代价后与同一对手继续拼点至赢。
 *
 * 矢志（张嶷）——锁定技
 *   - 失去牌后手牌为 0 时：摸 4 张；体力上限 > 1 则减 1 点上限（压当前体力），否则直接结束回合。
 *   - 【差异】不区分「使用」还是「弃置」，只看失去后手牌数是否为 0。
 *
 * 辩眉（马伦）——出牌阶段限一次
 *   - 目标须手牌数恰好比自己多 1 张；拼点赢后二选一：①摸 1 张；②摸 2 张并令对方收回自己的拼点牌。
 *   - 「若你赢，你可以再一次发动」：赢后不消耗本阶段次数，可继续发动（最多连开 5 次防死循环）。
 *
 * 营盈（马伦）
 *   - 出牌阶段主动技：把手牌数调整到手牌上限（多则弃、少则摸），然后视为使用一张【杀】。
 *   - 响应【杀】/【万箭齐发】需要【闪】时也可发动，调整后视为打出【闪】。
 *   - 「因营盈累计摸牌数 > 弃牌数则只能通过弃牌发动」：累计在 `yingyingDraw` / `yingyingDiscard`。
 *
 * 踏浪（王濬）——摸牌阶段
 *   - 摸牌阶段入口询问；发动则反复与「手牌比自己多 1 张」的角色交换手牌，直到没有这样的角色，之后不再摸牌。
 *   - 每次交换由玩家在 `SKILL_CHOOSE_TARGET('wangjun_talang_target')` 里选符合差值的角色；不发动时补摸 2 张后进入阶段末。
 *
 * 乘流（王濬）——弃牌阶段
 *   - 弃牌阶段入口询问；发动则与手牌比自己少的角色反复交换，直到手牌不多于上限；
 *     然后对「期间因交换而减少手牌的其他角色」各造成 1 点伤害，随后直接结束回合。
 *   - 每次交换由玩家在 `SKILL_CHOOSE_TARGET('wangjun_chengliu_target')` 里选目标（不逐次代选）。
 */
import { Card, CardSuit, GameState, GeneralInstance, ResponseType, SkillType, TurnPhase } from 'sgsoffline-shared'
import { addLog, getHandLimit } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { currentPhaseKey, hasSkill, indexOfGeneral } from './base'
import { askChooseTarget, askSkill, drawForGeneral, removeCardFromHandOrEquip } from './damage'
import { pendingCtx } from '../pending-context'
import { askPickCard } from './skill-primitives'
import { registerCardLostHook, enterDiscardPile } from './card-loss-hooks'
import { skillPendingCtx } from '../pending-context'

export const ZHANGNI_JUANWANG = 'zhangni_juanwang'
export const ZHANGNI_SHIZHI = 'zhangni_shizhi'
export const MALUN_BIANMEI = 'malun_bianmei'
export const MALUN_YINGYING = 'malun_yingying'
export const WANGJUN_TALANG = 'wangjun_talang'
export const WANGJUN_CHENGLIU = 'wangjun_chengliu'

interface ZhangniDeps {
    drawForGeneral: (state: GameState, general: GeneralInstance, count: number) => Card[]
    finishTurn: (state: GameState) => void
    finishDrawPhaseTail: (state: GameState, general: GeneralInstance, skipAction: boolean) => void
    pindianStart: (
        state: GameState,
        initiator: GeneralInstance,
        opponent: GeneralInstance,
        skillId: string,
        skillName: string,
        extra?: Record<string, unknown>,
    ) => void
    useVirtualSlash: (state: GameState, source: GeneralInstance, targetIndex: number, opts?: Record<string, unknown>) => { error: string } | void
    executeVirtualTrick: (
        state: GameState,
        user: GeneralInstance,
        trick: string,
        suit: CardSuit,
        value: number,
        targetIndices: number[],
        isVirtual: boolean,
    ) => void
    loseHp: (state: GameState, general: GeneralInstance, amount: number, source?: GeneralInstance) => void
    dispatchCardUse: typeof import('./card-play').dispatchCardUse
    dealDamage: (state: GameState, attacker: GeneralInstance, target: GeneralInstance, amount: number, cardId?: string, opts?: Record<string, unknown>) => void
}

const deps: ZhangniDeps = {
    drawForGeneral: () => [],
    finishTurn: () => undefined,
    finishDrawPhaseTail: () => undefined,
    pindianStart: () => undefined,
    useVirtualSlash: () => undefined,
    executeVirtualTrick: () => undefined,
    loseHp: () => undefined,
    dispatchCardUse: () => ({ error: '技能依赖未初始化' }),
    dealDamage: () => undefined,
}

export function initZhangniSkills(d: ZhangniDeps): void {
    Object.assign(deps, d)
}

const SLASH_NAMES = ['slash']
const DAMAGE_TRICKS = ['duel', 'savage_assault', 'archery_attack', 'fire_attack']
const isDamageCard = (c: Card | undefined): boolean =>
    !!c && (SLASH_NAMES.includes(c.name) || DAMAGE_TRICKS.includes(c.name))

function drawCards(state: GameState, general: GeneralInstance, n: number): number {
    const got = deps.drawForGeneral(state, general, n)
    general.hand.push(...got)
    return got.length
}

/** 放弃技能时回到正常弃牌阶段：弃哪几张由玩家自己选 */
function discardDownToLimit(state: GameState, general: GeneralInstance): void {
    const limit = getHandLimit(general, state.generals)
    const excess = general.hand.length - limit
    if (excess <= 0) {
        deps.finishTurn(state)
        return
    }
    askPickCard(state, general, 'wangjun_chengliu_discard', '乘流',
        `弃牌阶段：选择${excess}张手牌弃置至手牌上限`, {
            count: excess,
            mode: 'discard',
            candidateCardIds: general.hand.map(c => c.id),
            immediate: true,
            extra: { allowEquip: false, mandatory: true, exactCount: true },
        })
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'wangjun_chengliu_discard', ((state, general, pending, data) => {
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    const limit = getHandLimit(general, state.generals)
    const excess = Math.max(0, general.hand.length - limit)
    if (ids.length !== excess) return { error: `请选择${excess}张手牌` }
    if (!ids.every(id => general.hand.some(c => c.id === id))) return { error: '只能选择手牌' }
    const picked: Card[] = []
    for (const id of ids) {
        const removed = removeCardFromHandOrEquip(state, general, id)
        if ('error' in removed) return removed
        removed.discardTurn = state.turnSerial
        picked.push(removed)
    }
    if (picked.length > 0) addLog(state, `【${getGeneralName(general)}】弃牌阶段弃置${picked.length}张牌`)
    deps.finishTurn(state)
}) as ResponseHandler)

/** 使用一张拼点牌当作伤害牌（对指定目标） */
function usePindianDamageCard(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    targetIndex: number,
): void {
    // 按实体牌结算：拼点牌已不在手牌/装备区，走 dispatchCardUse 的非手牌入口，保留花色点数与实体牌钩子。
    const outcome = deps.dispatchCardUse(state, user, card, -1, [state.generals[targetIndex]], { __usedFromNonHand: true })
    if (outcome && 'error' in outcome) {
        enterDiscardPile(state, card)
        addLog(state, `【${getGeneralName(user)}】将拼点牌【${card.name}】当作伤害牌使用未成立：${outcome.error}`)
        return
    }
    addLog(state, `【${getGeneralName(user)}】使用拼点牌【${card.name}】对【${getGeneralName(state.generals[targetIndex])}】使用`)
}

// ─── 捐往 ─────────────────────────────────────────────

const runJuanwang: SkillHandler = (state, general) => {
    if (!hasSkill(general, ZHANGNI_JUANWANG)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const phaseKey = currentPhaseKey(state)
    if (general.juanwangPhase === phaseKey) return { error: '本阶段已发动过【捐往】' }
    const me = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== me && g.hand.length > 0)
        .map(({ i }) => i)
    if (candidates.length === 0) return { error: '没有可以拼点的角色' }
    general.juanwangPhase = phaseKey
    askChooseTarget(state, general, `${ZHANGNI_JUANWANG}_target`, '捐往', '选择一名有手牌的角色拼点', candidates, {})
    return
}
registerSkillHandler(ZHANGNI_JUANWANG, runJuanwang)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${ZHANGNI_JUANWANG}_target`, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    const idx = (data.targetIndices ?? [])[0]
    const target = state.generals[idx]
    if (!target) return
    addLog(state, `【${getGeneralName(general)}】发动【捐往】，与【${getGeneralName(target)}】拼点`)
    deps.pindianStart(state, general, target, ZHANGNI_JUANWANG, '捐往', {})
}) as ResponseHandler)

/** 拼点结算（pindian.ts 的 switch 调用） */
export function resolveJuanwang(
    state: GameState,
    initiator: GeneralInstance,
    opponent: GeneralInstance,
    initiatorCard: Card,
    opponentCard: Card | undefined,
    won: boolean,
): void {
    // 没赢的角色（点数相同按引擎口径记为发起人没赢、对手赢）使用拼点牌中的伤害牌或失去 1 点体力；
    // 若张嶷赢了，对手先付代价，随后流程结束；若张嶷没赢，张嶷付代价后与同一对手继续拼点至赢。
    const loser = won ? opponent : initiator
    const winner = won ? initiator : opponent
    const loserCard = won ? opponentCard : initiatorCard
    if (!loser.alive) {
        if (!won) addLog(state, `【${getGeneralName(initiator)}】【捐往】已阵亡，流程结束`)
        return
    }
    const options: Array<{ action: string; label: string }> = []
    if (loserCard && isDamageCard(loserCard)) {
        options.push({ action: 'juanwang_card', label: `使用拼点牌【${loserCard.name}】对【${getGeneralName(winner)}】使用` })
    }
    options.push({ action: 'juanwang_hp', label: '失去 1 点体力' })
    askSkill(state, loser, `${ZHANGNI_JUANWANG}_pay`, '捐往',
        won
            ? '你没赢：使用拼点牌中的伤害牌，或失去 1 点体力'
            : '你拼点没赢：使用拼点牌中的伤害牌，或失去 1 点体力（之后继续与同一对手拼点）', {
            options,
            zhangni_juanwang_loserCardId: loserCard?.id,
            zhangni_juanwang_winnerIndex: indexOfGeneral(state, winner),
            zhangni_juanwang_loserIndex: indexOfGeneral(state, loser),
            // 张嶷没赢时，付完代价由张嶷（当前是输家）向对手继续发起拼点
            zhangni_juanwang_repeatOpponentIndex: won ? -1 : indexOfGeneral(state, opponent),
        })
    addLog(state, `【${getGeneralName(initiator)}】【捐往】拼点${won ? '赢' : '没赢'}，由没赢的【${getGeneralName(loser)}】选择代价`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${ZHANGNI_JUANWANG}_pay`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, ZHANGNI_JUANWANG)
    const action = String(data.action ?? '')
    state.pendingResponseQueue.shift()
    if (action === 'juanwang_card') {
        const cardId = ctx.zhangni_juanwang_loserCardId as string | undefined
        const i = state.discard.findIndex((c) => c.id === cardId)
        const card = i >= 0 ? state.discard.splice(i, 1)[0] : undefined
        const winnerIdx = ctx.zhangni_juanwang_winnerIndex as number
        const winner = state.generals[winnerIdx]
        if (card && winner?.alive) {
            usePindianDamageCard(state, general, card, winnerIdx)
        } else if (card) {
            enterDiscardPile(state, card)
        }
    } else {
        deps.loseHp(state, general, 1)
        addLog(state, `【${getGeneralName(general)}】【捐往】失去 1 点体力`)
    }
    // 张嶷没赢：付完代价继续与同一名对手拼点
    const repeatOppIdx = ctx.zhangni_juanwang_repeatOpponentIndex as number | undefined
    if (repeatOppIdx !== undefined && repeatOppIdx >= 0 && general.alive) {
        const opp = state.generals[repeatOppIdx]
        if (opp?.alive) deps.pindianStart(state, general, opp, ZHANGNI_JUANWANG, '捐往', {})
    }
}) as ResponseHandler)
// ─── 矢志 ─────────────────────────────────────────────

registerCardLostHook((state, owner, cards) => {
    if (!hasSkill(owner, ZHANGNI_SHIZHI)) return
    if (owner.hand.length !== 0 || cards.length === 0) return
    if (typeof owner.shizhiTurn === 'number' && owner.shizhiTurn === state.turnSerial) return
    owner.shizhiTurn = state.turnSerial
    addLog(state, `【${getGeneralName(owner)}】失去最后手牌，发动【矢志】摸 4 张牌`)
    drawCards(state, owner, 4)
    if (owner.maxHp > 1) {
        owner.maxHp = Math.max(0, owner.maxHp - 1)
        if (owner.hp > owner.maxHp) owner.hp = owner.maxHp
        addLog(state, `【${getGeneralName(owner)}】【矢志】减 1 点体力上限（${owner.maxHp}）`)
    } else {
        addLog(state, `【${getGeneralName(owner)}】【矢志】体力上限已为 1，结束回合`)
        deps.finishTurn(state)
    }
})

// ─── 辩眉 ─────────────────────────────────────────────

function bianmeiCandidates(state: GameState, me: GeneralInstance): number[] {
    const myIdx = indexOfGeneral(state, me)
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== myIdx && g.hand.length === me.hand.length + 1)
        .map(({ i }) => i)
}

const runBianmei: SkillHandler = (state, general) => {
    if (!hasSkill(general, MALUN_BIANMEI)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const phaseKey = currentPhaseKey(state)
    const chained = (general.bianmeiChain ?? 0) > 0
    if (general.bianmeiPhase === phaseKey && !chained) return { error: '本阶段已发动过【辩眉】' }
    if ((general.bianmeiChain ?? 0) >= 5) return { error: '【辩眉】连开次数已达上限' }
    const candidates = bianmeiCandidates(state, general)
    if (candidates.length === 0) return { error: '没有手牌恰好比你多 1 张的角色' }
    general.bianmeiPhase = phaseKey
    askChooseTarget(state, general, `${MALUN_BIANMEI}_target`, '辩眉', '选择一名手牌比你多 1 张的角色拼点', candidates, {})
    return
}
registerSkillHandler(MALUN_BIANMEI, runBianmei)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${MALUN_BIANMEI}_target`, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    const idx = (data.targetIndices ?? [])[0]
    const target = state.generals[idx]
    if (!target) return
    addLog(state, `【${getGeneralName(general)}】发动【辩眉】，与【${getGeneralName(target)}】拼点`)
    deps.pindianStart(state, general, target, MALUN_BIANMEI, '辩眉', {})
}) as ResponseHandler)

/** 拼点结算（pindian.ts 的 switch 调用） */
export function resolveBianmei(
    state: GameState,
    initiator: GeneralInstance,
    opponent: GeneralInstance,
    _initiatorCard: Card,
    opponentCard: Card | undefined,
    won: boolean,
): void {
    if (!won) {
        initiator.bianmeiChain = 0
        addLog(state, `【${getGeneralName(initiator)}】【辩眉】拼点没赢，本阶段结束`)
        return
    }
    initiator.bianmeiChain = (initiator.bianmeiChain ?? 0) + 1
    askSkill(state, initiator, `${MALUN_BIANMEI}_win`, '辩眉', '拼点赢：选择一项', {
        options: [
            { action: 'bianmei_draw1', label: '摸 1 张牌' },
            { action: 'bianmei_draw2', label: `摸 2 张牌，令【${getGeneralName(opponent)}】收回拼点牌` },
        ],
        malun_bianmei_opponentIndex: indexOfGeneral(state, opponent),
        malun_bianmei_opponentCardId: opponentCard?.id,
    })
}
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${MALUN_BIANMEI}_win`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, MALUN_BIANMEI)
    const action = String(data.action ?? '')
    state.pendingResponseQueue.shift()
    if (action === 'bianmei_draw1') {
        addLog(state, `【${getGeneralName(general)}】【辩眉】摸 1 张牌`)
        drawCards(state, general, 1)
        return
    }
    if (action === 'bianmei_draw2') {
        addLog(state, `【${getGeneralName(general)}】【辩眉】摸 2 张牌，对方收回拼点牌`)
        drawCards(state, general, 2)
        const target = state.generals[ctx.malun_bianmei_opponentIndex as number]
        const cardId = ctx.malun_bianmei_opponentCardId as string | undefined
        if (target && cardId) {
            const i = state.discard.findIndex((c) => c.id === cardId)
            if (i >= 0) {
                const card = state.discard.splice(i, 1)[0]
                target.hand.push(card)
                addLog(state, `【${getGeneralName(target)}】收回拼点牌【${card.name}】`)
            }
        }
    }
}) as ResponseHandler)

// ─── 营盈 ─────────────────────────────────────────────

const runYingying: SkillHandler = (state, general) => {
    if (!hasSkill(general, MALUN_YINGYING)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const limit = getHandLimit(general, state.generals)
    const hand = general.hand.length
    if (hand === limit) return { error: '手牌数已等于手牌上限' }
    const drawn = general.yingyingDraw ?? 0
    const dumped = general.yingyingDiscard ?? 0
    const options: Array<{ action: string; label: string }> = []
    if (hand > limit) options.push({ action: 'yingying_down', label: `弃置${hand - limit}张牌至上限${limit}，视为使用【杀】` })
    if (hand < limit && drawn <= dumped) options.push({ action: 'yingying_up', label: `摸${limit - hand}张牌至上限${limit}，视为使用【杀】` })
    if (options.length === 0) return { error: '因【营盈】累计摸牌多于弃牌，只能通过弃牌发动' }
    options.push({ action: 'decline', label: '不发动' })
    askSkill(state, general, `${MALUN_YINGYING}_use`, '营盈', '调整手牌数至手牌上限，视为使用一张【杀】', { options })
    return
}
registerSkillHandler(MALUN_YINGYING, runYingying)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${MALUN_YINGYING}_use`, ((state, general, _pending, data) => {
    const action = String(data.action ?? '')
    state.pendingResponseQueue.shift()
    if (!action.startsWith('yingying_')) return
    const limit = getHandLimit(general, state.generals)
    if (action === 'yingying_down') {
        const excess = general.hand.length - limit
        askPickCard(state, general, `${MALUN_YINGYING}_down`, '营盈',
            `选择${excess}张手牌弃置至上限${limit}`, {
                count: excess,
                mode: 'discard',
                candidateCardIds: general.hand.map(c => c.id),
                immediate: true,
                extra: { allowEquip: false, mandatory: true, exactCount: true },
            })
        return
    }
    const n = limit - general.hand.length
    const got = drawCards(state, general, n)
    general.yingyingDraw = (general.yingyingDraw ?? 0) + got
    addLog(state, `【${getGeneralName(general)}】【营盈】摸${got}张牌至上限${limit}，视为使用【杀】`)
    askYingyingSlashTarget(state, general)
}) as ResponseHandler)

/** 营盈【闪】响应：是否可发动（手牌数与累计差值满足条件） */
export function canYingyingRespondDodge(state: GameState, general: GeneralInstance | undefined): boolean {
    if (!general?.alive || !hasSkill(general, MALUN_YINGYING)) return false
    const limit = getHandLimit(general, state.generals)
    const hand = general.hand.length
    if (hand === limit) return false
    if (hand > limit) return true
    return (general.yingyingDraw ?? 0) <= (general.yingyingDiscard ?? 0)
}

/**
 * 营盈【闪】响应：把手牌数调整到上限后视为打出一张【闪】。
 * 手牌多于上限时需要在 cardIds 里选出要弃置的多余手牌。
 */
export function applyYingyingDodge(
    state: GameState,
    general: GeneralInstance,
    cardIds: string[] | undefined,
): { error: string } | void {
    if (!general.alive || !hasSkill(general, MALUN_YINGYING)) return { error: '你没有此技能' }
    const limit = getHandLimit(general, state.generals)
    const hand = general.hand.length
    if (hand === limit) return { error: '手牌数已等于手牌上限' }
    if (hand > limit) {
        const excess = hand - limit
        const ids = [...new Set(cardIds ?? [])]
        if (ids.length !== excess) return { error: `请选择${excess}张手牌弃置` }
        if (!ids.every(id => general.hand.some(c => c.id === id))) return { error: '只能选择手牌' }
        for (const id of ids) {
            const removed = removeCardFromHandOrEquip(state, general, id)
            if ('error' in removed) return removed
            removed.discardTurn = state.turnSerial
        }
        general.yingyingDiscard = (general.yingyingDiscard ?? 0) + ids.length
        addLog(state, `【${getGeneralName(general)}】【营盈】弃置${ids.length}张牌至上限${limit}，视为打出一张【闪】`)
        return
    }
    if ((general.yingyingDraw ?? 0) > (general.yingyingDiscard ?? 0)) {
        return { error: '因【营盈】累计摸牌多于弃牌，只能通过弃牌发动' }
    }
    const got = drawCards(state, general, limit - hand)
    general.yingyingDraw = (general.yingyingDraw ?? 0) + got
    addLog(state, `【${getGeneralName(general)}】【营盈】摸${got}张牌至上限${limit}，视为打出一张【闪】`)
}

/** 营盈【闪】响应时，若手牌超出上限需要弃置的牌数 */
export function yingyingDodgeDiscardCount(state: GameState, general: GeneralInstance | undefined): number {
    if (!general?.alive || !hasSkill(general, MALUN_YINGYING)) return 0
    const limit = getHandLimit(general, state.generals)
    return Math.max(0, general.hand.length - limit)
}

function askYingyingSlashTarget(state: GameState, general: GeneralInstance): void {
    const myIdx = indexOfGeneral(state, general)
    const others = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== myIdx && g.faction !== general.faction)
    if (others.length > 0) {
        askChooseTarget(state, general, `${MALUN_YINGYING}_target`, '营盈',
            '选择这张【杀】的目标', others.map(({ i }) => i), {})
    }
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${MALUN_YINGYING}_down`, ((state, general, pending, data) => {
    const limit = getHandLimit(general, state.generals)
    const ctx = pendingCtx(pending)
    // 待选张数以询问时的 count 为准：响应前手牌可能已被别处改动，不能用当时的 excess 重算
    const excess = typeof ctx.count === 'number' ? ctx.count : Math.max(0, general.hand.length - limit)
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    if (ids.length !== excess) return { error: `请选择${excess}张手牌` }
    if (!ids.every(id => general.hand.some(c => c.id === id))) return { error: '只能选择手牌' }
    // 成功选定后才出队；此前漏了 shift，选牌询问永远留在队首并反复结算
    state.pendingResponseQueue.shift()
    const picked: Card[] = []
    for (const id of ids) {
        const removed = removeCardFromHandOrEquip(state, general, id)
        if ('error' in removed) return removed
        removed.discardTurn = state.turnSerial
        picked.push(removed)
    }
    general.yingyingDiscard = (general.yingyingDiscard ?? 0) + picked.length
    addLog(state, `【${getGeneralName(general)}】【营盈】弃置${picked.length}张牌至上限${limit}，视为使用【杀】`)
    askYingyingSlashTarget(state, general)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${MALUN_YINGYING}_target`, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    const idx = ((data.targetIndices as number[] | undefined) ?? [])[0]
    const target = idx !== undefined ? state.generals[idx] : undefined
    if (!target?.alive) return
    deps.useVirtualSlash(state, general, idx, {})
}) as ResponseHandler)

// ─── 踏浪 ─────────────────────────────────────────────

function talangCandidates(state: GameState, me: GeneralInstance): number[] {
    const myIdx = indexOfGeneral(state, me)
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== myIdx && g.hand.length === me.hand.length + 1)
        .sort((a, b) => b.g.hand.length - a.g.hand.length)
        .map(({ i }) => i)
}

function swapHands(a: GeneralInstance, b: GeneralInstance): void {
    const tmp = a.hand
    a.hand = b.hand
    b.hand = tmp
}

/** 摸牌阶段入口：踏浪（返回 true 表示已接管摸牌阶段） */
export function maybeWangjunTalang(state: GameState, general: GeneralInstance, skipAction: boolean): boolean {
    if (!hasSkill(general, WANGJUN_TALANG)) return false
    if (talangCandidates(state, general).length === 0) return false
    askSkill(state, general, `${WANGJUN_TALANG}_use`, '踏浪',
        '改为与手牌比你多 1 张的角色交换手牌（可重复）？', {
        options: [
            { action: 'talang_yes', label: '发动：交换手牌' },
            { action: 'decline', label: '不发动' },
        ],
        wangjun_talang_skipAction: skipAction,
    })
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${WANGJUN_TALANG}_use`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, WANGJUN_TALANG)
    const action = String(data.action ?? '')
    state.pendingResponseQueue.shift()
    const skipAction = !!ctx.wangjun_talang_skipAction
    if (action !== 'talang_yes') {
        drawCards(state, general, 2)
        deps.finishDrawPhaseTail(state, general, skipAction)
        return
    }
    askTalangNext(state, general, skipAction, 0)
}) as ResponseHandler)

function askTalangNext(state: GameState, general: GeneralInstance, skipAction: boolean, rounds: number): void {
    if (rounds >= 20 || !general.alive) {
        deps.finishDrawPhaseTail(state, general, skipAction)
        return
    }
    const candidates = talangCandidates(state, general)
    if (candidates.length === 0) {
        deps.finishDrawPhaseTail(state, general, skipAction)
        return
    }
    askChooseTarget(state, general, `${WANGJUN_TALANG}_target`, '踏浪',
        '选择一名手牌比你多 1 张的角色交换手牌（交换后继续此流程）',
        candidates, { wangjun_talang_skipAction: skipAction, wangjun_talang_rounds: rounds })
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${WANGJUN_TALANG}_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, WANGJUN_TALANG)
    const candidates = (ctx.candidateIndices as number[] | undefined) ?? []
    const idx = data.targetIndex as number | undefined
    if (idx === undefined || !candidates.includes(idx)) return { error: '请选择一名合法角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    state.pendingResponseQueue.shift()
    const before = general.hand.length
    swapHands(general, target)
    addLog(state, `【${getGeneralName(general)}】【踏浪】与【${getGeneralName(target)}】交换手牌（${before} ↔ ${general.hand.length}）`)
    askTalangNext(state, general, !!ctx.wangjun_talang_skipAction, Number(ctx.wangjun_talang_rounds ?? 0) + 1)
}) as ResponseHandler)

// ─── 乘流 ─────────────────────────────────────────────

/** 弃牌阶段入口：乘流（返回 true 表示已接管弃牌阶段） */
export function maybeWangjunChengliu(state: GameState, general: GeneralInstance): boolean {
    if (!hasSkill(general, WANGJUN_CHENGLIU)) return false
    const limit = getHandLimit(general, state.generals)
    if (general.hand.length <= limit) return false
    const candidates = state.generals.filter((g) => g.alive && g !== general && g.hand.length < general.hand.length)
    if (candidates.length === 0) return false
    askSkill(state, general, `${WANGJUN_CHENGLIU}_use`, '乘流',
        '改为与手牌比你少的角色交换手牌至不多于上限，然后对期间失去牌的其他角色各造成 1 点伤害？', {
        options: [
            { action: 'chengliu_yes', label: '发动：交换手牌并造成伤害' },
            { action: 'decline', label: '不发动' },
        ],
    })
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${WANGJUN_CHENGLIU}_use`, ((state, general, _pending, data) => {
    const action = String(data.action ?? '')
    state.pendingResponseQueue.shift()
    if (action !== 'chengliu_yes') {
        // 放弃：回到正常弃牌阶段，弃到上限后结束回合
        discardDownToLimit(state, general)
        return
    }
    askChengliuNext(state, general, [], 0)
}) as ResponseHandler)

function askChengliuNext(
    state: GameState,
    general: GeneralInstance,
    lostIndices: number[],
    rounds: number,
): void {
    const limit = getHandLimit(general, state.generals)
    const candidates = state.generals
        .filter((g) => g.alive && g !== general && g.hand.length < general.hand.length)
        .sort((a, b) => a.hand.length - b.hand.length)
        .map((g) => indexOfGeneral(state, g))
    if (general.alive && general.hand.length > limit && candidates.length > 0 && rounds < 20) {
        askChooseTarget(state, general, `${WANGJUN_CHENGLIU}_target`, '乘流',
            '选择一名手牌比你少的角色交换手牌', candidates, {
                wangjun_chengliu_lostIndices: lostIndices,
                wangjun_chengliu_rounds: rounds,
            })
        return
    }
    for (const idx of lostIndices) {
        const g = state.generals[idx]
        if (!g?.alive) continue
        deps.dealDamage(state, general, g, 1)
        addLog(state, `【${getGeneralName(general)}】【乘流】对【${getGeneralName(g)}】造成 1 点伤害`)
    }
    deps.finishTurn(state)
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${WANGJUN_CHENGLIU}_target`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, WANGJUN_CHENGLIU)
    const candidates = (ctx.candidateIndices as number[] | undefined) ?? []
    const idx = data.targetIndex as number | undefined
    if (idx === undefined || !candidates.includes(idx)) return { error: '请选择一名合法角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    state.pendingResponseQueue.shift()
    const before = target.hand.length
    swapHands(general, target)
    const lost = [...((ctx.wangjun_chengliu_lostIndices as number[] | undefined) ?? [])]
    if (target.hand.length < before && !lost.includes(idx)) lost.push(idx)
    addLog(state, `【${getGeneralName(general)}】【乘流】与【${getGeneralName(target)}】交换手牌至${general.hand.length}张`)
    askChengliuNext(state, general, lost, Number(ctx.wangjun_chengliu_rounds ?? 0) + 1)
}) as ResponseHandler)
