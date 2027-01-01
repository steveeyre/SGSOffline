import { enterDiscardPile } from './card-loss-hooks'
/**
 * 拼点流程：发起、选牌、急辩 / 天辩 / 酣战等前置、结算与各技能的拼点结果分支。
 *
 * 依赖方向：本文件不 import index；index.ts 在末尾把自己的结算函数注入进来，
 * 保持 index → pindian 单向（依赖方向守卫会检查这一点）。
 */
import { Card, CardSuit, ResponseType, type GameState, type GeneralInstance } from 'sgsoffline-shared'
import { addFx, addLog, getAttackRange, isSlashLikeCard } from '../game-state'
import { cardFullName, valueName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import type { DamageOpts } from '../damage-opts'
import { cardKeepValue, equipCardsOf, hasSkill, indexOfGeneral } from './base'
import type { ResponseHandler } from '../skill-registry'
import { registerSkillResponse } from '../skill-registry'
import { askPickCard } from './responses/shared'
import { askChooseTarget, askSkill, chainGeneral, dealDamage, drawForGeneral, removeCardFromHandOrEquip } from './damage'
import { notifyDelayedPindianStashed } from './delayed-pindian-hooks'
import { resolveBianmei, resolveJuanwang } from './zhangni-skills'
import { resolveGuanluJiyiPindian } from './guanlu-skills'
import { applyYangbiaoYichiWin } from './wang-yang-zu-skills'
import { resolveDianweiMouKuangzhanPindian } from './dianwei-mou-skills'
import { resolveDongyuanChengenPindian } from './dongyuan-skills'


/** 拼点流程用到的 index.ts 结算函数（伤害、虚拟杀、修备收益等） */
export interface PindianDeps {
    applyXiubeiGain: (state: GameState, owner: GeneralInstance, ownCard: Card | undefined) => void
    /** 密图（SP伏皇后）：本次拼点结算完成后继续询问下一位被选中的角色 */
    continueMitu?: (state: GameState) => void
    /** 诱进（闪陆逊）：按拼点牌记录本回合的点数下限（由 index.ts 注入，避免 pindian ← luxun-shan 的环） */
    recordYujinRestriction: (general: GeneralInstance, card: Card, turnSerial: number) => void
    calcKillDamage: (state: GameState, attacker: GeneralInstance | null, target?: GeneralInstance | null, attackCard?: Card) => number
    dropSlashDodgePrompts: (state: GameState, cardId: string, targetIdx: number) => boolean
    gainRandomCardFrom: (state: GameState, picker: GeneralInstance, victim: GeneralInstance) => Card | undefined
    handAndEquipOf: (general: GeneralInstance) => Card[]
    slashDamageOpts: (attacker: GeneralInstance | null, attackCard?: Card, enhanced?: boolean, state?: GameState) => DamageOpts
    useVirtualSlash: (
        state: GameState, source: GeneralInstance, targetIndex: number,
        opts?: {
            noRange?: boolean; unavoidable?: boolean; label?: string
            nature?: 'normal' | 'fire' | 'thunder'; liushi?: boolean; ignoreArmor?: boolean
            noLimit?: boolean; requiredDodges?: number; onCreated?: (card: Card) => void
        },
    ) => { error: string } | void
}

let deps: PindianDeps

/** index.ts 在模块末尾注入依赖；拼点只在运行期被调用，晚于注入 */
export function initPindian(d: PindianDeps): void {
    deps = d
}

/** 天辩（秦宓）：拼点牌♥时点数视为K */
export function tianbianValue(general: GeneralInstance, card: Card): number {
    if (!hasSkill(general, 'qinmi_tianbian')) return card.value ?? 0
    if (card.suit === CardSuit.HEART) return 13
    return card.value ?? 0
}

/** 修备（族陆康）在场时，有装备区牌也算可拼点；返回该角色当前是否有可拼点的牌 */
export function pindianHasCard(general: GeneralInstance, other: GeneralInstance): boolean {
    const xiubei = hasSkill(general, 'lukang_zu_xiubei') || hasSkill(other, 'lukang_zu_xiubei')
    return general.hand.length > 0 || (xiubei && equipCardsOf(general).length > 0)
}

/** 修备（族陆康）：有装备牌时，拼点须用装备区的牌。返回本次可选牌 */
export function pindianPoolOf(state: GameState, general: GeneralInstance): Card[] {
    if (state.pindian?.extra?.xiubei === true) {
        const equips = equipCardsOf(general)
        if (equips.length > 0) return [...equips]
    }
    return [...general.hand]
}

/**
 * 急辩（谋蒋干）：拼点开始时，参与者可以摸至多三张牌，令自己本次拼点牌点数减少摸牌数。
 * 发起方与对方依次询问；返回 true 表示已压入询问，调用方应等待响应。
 */
export function askJibianIfNeeded(state: GameState): boolean {
    const pin = state.pindian
    if (!pin) return false
    const asked = (pin.extra?.jibianAsked as number[] | undefined) ?? []
    for (const idx of [pin.initiatorIndex, pin.opponentIndex]) {
        const g = state.generals[idx]
        if (!g?.alive || !hasSkill(g, 'jianggan_mou_jibian')) continue
        if (asked.includes(idx)) continue
        pin.extra = { ...(pin.extra ?? {}), jibianAsked: [...asked, idx] }
        askSkill(state, g, 'jianggan_mou_jibian', '急辩',
            '摸至多三张牌；每摸一张，你本次拼点的牌点数-1（最低为1）',
            {
                jianggan_mou_jibian_side: idx === pin.initiatorIndex ? 'initiator' : 'opponent',
                options: [
                    { action: '1', label: '摸一张牌（点数-1）' },
                    { action: '2', label: '摸两张牌（点数-2）' },
                    { action: '3', label: '摸三张牌（点数-3）' },
                    { action: 'decline', label: '不发动' },
                ],
            })
        // 每回合技能次数上限用完时 askSkill 不会入队，继续询问下一位
        const queued = state.pendingResponseQueue.some(p =>
            pendingCtx(p).skillId === 'jianggan_mou_jibian' && p.targetGeneralIndex === idx)
        if (queued) return true
    }
    return false
}

/** 观象（管辂）：拼点选牌前可改为用牌堆顶的一张牌拼点；发起方与对方两侧都问 */
function askGuanxiangIfNeeded(state: GameState): boolean {
    const pin = state.pindian
    if (!pin) return false
    const side = pin.stage
    const g = state.generals[side === 'initiator' ? pin.initiatorIndex : pin.opponentIndex]
    if (!g?.alive || !hasSkill(g, 'guanlu_guanxiang')) return false
    if (state.deck.length === 0) return false
    const asked = (pin.extra?.guanxiangAsked as string[] | undefined) ?? []
    if (asked.includes(side)) return false
    pin.extra = { ...(pin.extra ?? {}), guanxiangAsked: [...asked, side] }
    askSkill(state, g, 'guanlu_guanxiang', '观象', '改为用牌堆顶的一张牌拼点',
        { guanlu_guanxiang_side: side })
    return true
}

/** 按当前阶段压入拼点选牌提示 */
function pushPindianPick(state: GameState): void {
    const pin = state.pindian
    if (!pin) return
    // 观象（管辂）先问：确认后这一步改由牌堆顶的牌接手
    if (askGuanxiangIfNeeded(state)) return
    const initiator = state.generals[pin.initiatorIndex]
    const opponent = state.generals[pin.opponentIndex]
    if (!initiator?.alive || !opponent?.alive) {
        state.pindian = undefined
        return
    }
    const pickDesc = (g: GeneralInstance, other: GeneralInstance) => {
        const useEquip = pin.extra?.xiubei === true && equipCardsOf(g).length > 0
        return `与【${getGeneralName(other)}】拼点：选择一张${useEquip ? '装备区的牌' : '手牌'}`
    }
    if (pin.stage === 'initiator') {
        const pool = pindianPoolOf(state, initiator)
        if (pool.length === 0) {
            addLog(state, `【${getGeneralName(initiator)}】没有可以拼点的牌，拼点取消`)
            state.pindian = undefined
            return
        }
        askPickCard(state, initiator, 'pindian', pin.skillName,
            pickDesc(initiator, opponent),
            { count: 1, mode: 'pindian', candidateCardIds: pool.map(c => c.id),
                extra: { pindianStage: 'initiator' }, immediate: true })
        return
    }
    const oppPool = pindianPoolOf(state, opponent)
    if (oppPool.length === 0) {
        if (pin.sunqian_shuomeng_firstCard) resolvePindian(state, pin.sunqian_shuomeng_firstCard, undefined)
        else state.pindian = undefined
        return
    }
    askPickCard(state, opponent, 'pindian', pin.skillName,
        pickDesc(opponent, initiator),
        { count: 1, mode: 'pindian', candidateCardIds: oppPool.map(c => c.id),
            extra: { pindianStage: 'opponent' }, immediate: true })
}

/** 急辩响应结束后继续：走拼点开始流程，或直接进入选牌 */
function resumePindianAfterJibian(state: GameState): void {
    const pin = state.pindian
    if (!pin) return
    if (pin.extra?.pindianStartTail) {
        continuePindianStart(state)
        return
    }
    pushPindianPick(state)
}

/** 急辩（谋蒋干）：选择摸牌数并降低自己本次拼点的点数 */
export const respondJibian: ResponseHandler = (state, general, pending, data) => {
    const action = data.action
    state.pendingResponseQueue.shift()
    if (action !== '1' && action !== '2' && action !== '3') {
        addLog(state, `【${getGeneralName(general)}】放弃发动【急辩】`)
        resumePindianAfterJibian(state)
        return
    }
    const n = Number(action)
    const drawn = drawForGeneral(state, general, n)
    general.hand.push(...drawn)
    const pin = state.pindian
    if (pin) {
        const key = pendingCtx(pending).jianggan_mou_jibian_side === 'opponent'
            ? 'jibianReduceOpponent' : 'jibianReduceInitiator'
        pin.extra = {
            ...(pin.extra ?? {}),
            [key]: ((pin.extra?.[key] as number | undefined) ?? 0) + drawn.length,
        }
    }
    if (drawn.length > 0) {
        addLog(state, `【${getGeneralName(general)}】【急辩】摸${drawn.length}张牌，本次拼点牌点数-${drawn.length}`)
    } else {
        addLog(state, `【${getGeneralName(general)}】【急辩】牌堆已空，未摸到牌`)
    }
    resumePindianAfterJibian(state)
}

/** 天辩①（秦宓）：把牌堆顶一张牌当自己的拼点牌，直接进入对方选牌 */
export function applyTianbianTopCard(state: GameState): boolean {
    const pin = state.pindian
    if (!pin) return false
    const initiator = state.generals[pin.initiatorIndex]
    const opponent = state.generals[pin.opponentIndex]
    if (!initiator?.alive || !opponent?.alive) return false
    const tbCard = state.deck.shift()
    if (!tbCard) return false
    pin.stage = 'opponent'
    pin.sunqian_shuomeng_firstCard = tbCard
    addLog(state, `【${getGeneralName(initiator)}】发动【天辩】，以牌堆顶的${cardFullName(tbCard)}拼点`)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: pin.opponentIndex,
        context: {
            skillId: 'pindian', skillName: pin.skillName, count: 1, mode: 'pindian',
            description: `与【${getGeneralName(initiator)}】拼点：选择一张手牌`,
            pindianStage: 'opponent',
        },
    })
    return true
}

/** 天辩询问结束后继续原流程（已问过的分支不会再问一遍） */
export function resumePindianAfterTianbian(state: GameState): void {
    continuePindianStart(state)
}

/** pindianStart 的后半段：急辩询问结束后按天辩 / 酣战 / 正常选牌依次处理 */
function continuePindianStart(state: GameState): void {
    const pin = state.pindian
    if (!pin) return
    if (askJibianIfNeeded(state)) return
    const initiator = state.generals[pin.initiatorIndex]
    const opponent = state.generals[pin.opponentIndex]
    if (!initiator?.alive || !opponent?.alive) {
        state.pindian = undefined
        return
    }
    // 天辩①（秦宓）：可以改为用牌堆顶的一张牌拼点
    if (hasSkill(initiator, 'qinmi_tianbian') && state.deck.length > 0 && !pin.extra?.tianbianAsked) {
        pin.extra = { ...(pin.extra ?? {}), tianbianAsked: true }
        askSkill(state, initiator, 'qinmi_tianbian', '天辩',
            '改为用牌堆顶的一张牌拼点（不看你的手牌）',
            { qinmi_tianbian_stage: 'initiator' })
        const tbQueued = state.pendingResponseQueue.some(p =>
            pendingCtx(p).skillId === 'qinmi_tianbian' && p.targetGeneralIndex === pin.initiatorIndex)
        if (tbQueued) return
    }
    // 酣战①（界太史慈）：拼点开始时，可令对方改为用随机的一张手牌拼点
    if (hasSkill(initiator, 'taishici_hanzhan') && !pin.extra?.hanzhanAsked) {
        askSkill(state, initiator, 'taishici_hanzhan', '酣战',
            `令【${getGeneralName(opponent)}】改为用随机的一张手牌拼点`,
            { hanzhanStart: true })
        return
    }
    pushPindianPick(state)
}

/** 开始拼点：双方各选一张手牌（拼点牌结算后进入弃牌堆） */
export function pindianStart(
    state: GameState,
    initiator: GeneralInstance,
    opponent: GeneralInstance,
    skillId: string,
    skillName: string,
    extra: Record<string, unknown> = {},
): boolean {
    if (initiator === opponent) return false
    // 修备（族陆康）：只要参与者中有陆康，双方有装备牌时都必须用装备区的牌拼点
    const xiubei = hasSkill(initiator, 'lukang_zu_xiubei') || hasSkill(opponent, 'lukang_zu_xiubei')
    // 观象（管辂）：手牌可以是空的，牌堆顶的牌同样算「有牌可拼」
    const guanxiang = (g: GeneralInstance) => hasSkill(g, 'guanlu_guanxiang') && state.deck.length > 0
    const canPin = (g: GeneralInstance) =>
        g.hand.length > 0 || (xiubei && equipCardsOf(g).length > 0) || guanxiang(g)
    if (!canPin(initiator) || !canPin(opponent)) return false
    state.pindian = {
        initiatorIndex: indexOfGeneral(state, initiator),
        opponentIndex: indexOfGeneral(state, opponent),
        skillId, skillName, stage: 'initiator',
        extra: { ...extra, pindianStartTail: true, ...(xiubei ? { xiubei: true } : {}) },
    }
    continuePindianStart(state)
    return true
}

/**
 * 发起方在界面上已经点好拼点牌时用这个入口（雅俊 / 诱进）：跳过发起方选牌，
 * 直接从对方选牌开始。牌必须是发起方手里的牌，否则返回 false 让调用方回落到旧流程。
 */
export function pindianStartWithCard(
    state: GameState,
    initiator: GeneralInstance,
    opponent: GeneralInstance,
    skillId: string,
    skillName: string,
    initiatorCardId: string,
): boolean {
    if (initiator === opponent) return false
    if (opponent.hand.length === 0) return false
    const initiatorCard = initiator.hand.find(c => c.id === initiatorCardId)
    if (!initiatorCard) return false
    state.pindian = {
        initiatorIndex: indexOfGeneral(state, initiator),
        opponentIndex: indexOfGeneral(state, opponent),
        skillId, skillName, stage: 'opponent', sunqian_shuomeng_firstCard: initiatorCard,
        extra: { pindianStartTail: true },
    }
    continuePindianStart(state)
    return true
}

/** 拼点发起方的选牌提示（酣战确认后继续） */export function pushPindianInitiatorPick(state: GameState, initiator: GeneralInstance, opponent: GeneralInstance, skillName: string): void {
    const pool = pindianPoolOf(state, initiator)
    const useEquip = state.pindian?.extra?.xiubei === true && equipCardsOf(initiator).length > 0
    askPickCard(state, initiator, 'pindian', skillName,
        `与【${getGeneralName(opponent)}】拼点：选择一张${useEquip ? '装备区的牌' : '手牌'}`,
        { count: 1, mode: 'pindian', candidateCardIds: pool.map(c => c.id),
            extra: { pindianStage: 'initiator' } })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'pangji_douyu', ((state, general, pending, data) => {
    const pin = state.pindian
    if (!pin) { state.pendingResponseQueue.shift(); return }
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    let iCard = pin.extra?.douyuInitiatorCard as Card | undefined
    let oCard = pin.extra?.douyuOpponentCard as Card | undefined
    if (!iCard || !oCard) return
    const side = String(ctx.pangji_douyu_side ?? '')
    if (String(data.action ?? '') === 'confirm') {
        [iCard, oCard] = [oCard, iCard]
        pin.extra = {
            ...(pin.extra ?? {}),
            douyuInitiatorCard: iCard,
            douyuOpponentCard: oCard,
            [side === 'initiator' ? 'douyuActivatedInitiator' : 'douyuActivatedOpponent']: true,
        }
        addLog(state, `【${getGeneralName(general)}】【斗誉】与对方交换迸点牌`)
    }
    resolvePindian(state, iCard, oCard)
}) as ResponseHandler)

/** 拼点结算：比较点数并执行各技能后续 */
export function resolvePindian(state: GameState, initiatorCard: Card, opponentCard?: Card): void {
    const pin = state.pindian
    if (!pin) return
    // 斗誉（逄纪）：拼点牌亮出前，逢纪可以与对方交换拼点牌；若其赢，摸两张牌
    if (opponentCard) {
        const askedDouyu = (pin.extra?.douyuAsked as number[] | undefined) ?? []
        for (const idx of [pin.initiatorIndex, pin.opponentIndex]) {
            const g = state.generals[idx]
            if (!g?.alive || !hasSkill(g, 'pangji_douyu')) continue
            if (askedDouyu.includes(idx)) continue
            pin.extra = {
                ...(pin.extra ?? {}),
                douyuAsked: [...askedDouyu, idx],
                douyuInitiatorCard: initiatorCard,
                douyuOpponentCard: opponentCard,
            }
            askSkill(state, g, 'pangji_douyu', '斗誉',
                '你的迸点牌亮出前，你可以与对方交换迸点牌；若你赢，你摸两张牌', {
                    options: [
                        { action: 'confirm', label: '交换迸点牌' },
                        { action: 'decline', label: '不交换' },
                    ],
                    pangji_douyu_side: idx === pin.initiatorIndex ? 'initiator' : 'opponent',
                })
            addLog(state, `【${getGeneralName(g)}】可发动【斗誉】`)
            return
        }
    }
    state.pindian = undefined
    const initiator = state.generals[pin.initiatorIndex]
    const opponent = state.generals[pin.opponentIndex]
    // 延时拼点：两张牌扣置并移出游戏，等技能给出公开条件时再比较（见 ./delayed-pindian）
    if (pin.extra?.delayed) {
        if (!initiator || !opponent || !opponentCard) {
            enterDiscardPile(state, initiatorCard)
            if (opponentCard) enterDiscardPile(state, opponentCard)
            addLog(state, `【${pin.skillName}】延时拼点无法成立，拼点牌进入弃牌堆`)
            return
        }
        state.delayedPindians = [...(state.delayedPindians ?? []), {
            initiatorIndex: pin.initiatorIndex,
            opponentIndex: pin.opponentIndex,
            initiatorCard,
            opponentCard,
            skillId: pin.skillId,
            skillName: pin.skillName,
            extra: pin.extra,
        }]
        addLog(state, `【${pin.skillName}】双方扣置拼点牌，延时公开结果`)
        notifyDelayedPindianStashed(state, state.delayedPindians![state.delayedPindians!.length - 1])
        return
    }
    if (opponentCard) enterDiscardPile(state, opponentCard)
    enterDiscardPile(state, initiatorCard)
    if (!initiator || !opponent) return
    // 天辩（秦宓）：拼点牌花色为♥时，点数视为K
    const iRed = (pin.extra?.jibianReduceInitiator as number | undefined) ?? 0
    const oRed = (pin.extra?.jibianReduceOpponent as number | undefined) ?? 0
    const iVal = Math.max(1, tianbianValue(initiator, initiatorCard) - iRed)
    const oVal = opponentCard
        ? Math.max(1, tianbianValue(opponent, opponentCard) - oRed)
        : 0
    const won = iVal > oVal
    addLog(state, `【${getGeneralName(initiator)}】与【${getGeneralName(opponent)}】拼点：${valueName(iVal)} vs ${opponentCard ? valueName(oVal) : '无牌'}，${won ? '赢' : '没赢'}`)
    // 愎果（逄纪）：没赢的角色本回合不能使用或打出与双方迸点牌类型相同的牌
    if (pin.skillId === 'pangji_biguo' && opponentCard) {
        const cats = [...new Set([String(initiatorCard.category), String(opponentCard.category)])]
        const applyBan = (g: GeneralInstance, label: string) => {
            g.pangjiBiguoBanTurn = state.turnSerial
            g.pangjiBiguoBanCategories = cats
            addLog(state, `【${getGeneralName(g)}】【愎果】${label}，本回合不能使用或打出与双方迸点牌类型相同的牌`)
        }
        if (!won) applyBan(initiator, '没赢')
        if (!(oVal > iVal)) applyBan(opponent, '没赢')
    }
    // 斗誉：发动者赢则摸两张牌
    if (pin.extra?.douyuActivatedInitiator && won && initiator.alive) {
        const d = drawForGeneral(state, initiator, 2)
        initiator.hand.push(...d)
        addLog(state, `【${getGeneralName(initiator)}】【斗誉】赢，摸${d.length}张牌`)
    }
    if (pin.extra?.douyuActivatedOpponent && opponentCard && oVal > iVal && opponent.alive) {
        const d = drawForGeneral(state, opponent, 2)
        opponent.hand.push(...d)
        addLog(state, `【${getGeneralName(opponent)}】【斗誉】赢，摸${d.length}张牌`)
    }
    const initiatorSeat = state.generals.indexOf(initiator)
    const opponentSeat = state.generals.indexOf(opponent)
    if (initiatorSeat >= 0 && opponentSeat >= 0) {
        addFx(state, {
            kind: 'pindian',
            actor: initiatorSeat,
            targets: [opponentSeat],
            pindianValues: [iVal, opponentCard ? oVal : 0],
            pindianWon: won,
        })
    }
    // 修备（族陆康）：拼点没赢时获得同色基本牌与装备牌各一张。
    // 必须排在孤城分支之前——孤城每次「没赢」都会立刻结束并 return，放在后面会导致孤城期间永不结算。
    if (hasSkill(initiator, 'lukang_zu_xiubei') && !won) deps.applyXiubeiGain(state, initiator, initiatorCard)
    // 平点双方均没赢：对方（陆康）同样获得同色基本牌与装备牌各一张
    if (hasSkill(opponent, 'lukang_zu_xiubei') && oVal >= iVal) deps.applyXiubeiGain(state, opponent, opponentCard)
    // 孤城（族陆康）：赢了继续拼点，没赢则摸X张并结算后续
    if (pin.skillId === 'lukang_zu_gucheng') {
        const gkCount = (initiator.guchengCount ?? 0) + 1
        initiator.guchengCount = gkCount
        // 修备在场时，双方有装备区牌也能继续拼点（只判手牌会漏掉装备区；
    // 修备是陆康的技能，只要任意一方持有就对双方都生效）
        const gkXiubei = hasSkill(initiator, 'lukang_zu_xiubei') || hasSkill(opponent, 'lukang_zu_xiubei')
        const canPinNext = (g: GeneralInstance) =>
            g.hand.length > 0 || (gkXiubei && equipCardsOf(g).length > 0)
        if (won && opponent.alive && initiator.alive
            && canPinNext(initiator) && canPinNext(opponent)) {
            pindianStart(state, initiator, opponent, 'lukang_zu_gucheng', '孤城', {})
            return
        }
        const gkDrawn = drawForGeneral(state, initiator, gkCount)
        initiator.hand.push(...gkDrawn)
        addLog(state, `【${getGeneralName(initiator)}】【孤城】本阶段拼点${gkCount}次，摸${gkDrawn.length}张牌`)
        if (gkCount === 1) {
            const victimCards = deps.handAndEquipOf(opponent)
            if (victimCards.length > 0) {
                const victim = [...victimCards].sort((a, b) => cardKeepValue(a) - cardKeepValue(b))[0]
                removeCardFromHandOrEquip(state, opponent, victim.id)
                addLog(state, `【${getGeneralName(initiator)}】【孤城】弃置【${getGeneralName(opponent)}】的${cardFullName(victim)}`)
            }
            initiator.extraSlashCount = (initiator.extraSlashCount ?? 0) + 99
            addLog(state, `【${getGeneralName(initiator)}】【孤城】本回合使用【杀】不计入次数限制`)
        }
        return
    }

    // 诱进（闪陆逊）：双方按各自拼点牌压点数下限；赢的角色视为对没赢的角色使用一张【杀】
    if (pin.skillId === 'luxun_shan_yujin') {
        deps.recordYujinRestriction(initiator, initiatorCard, state.turnSerial ?? 0)
        if (opponentCard) deps.recordYujinRestriction(opponent, opponentCard, state.turnSerial ?? 0)
        const yjWinner = won ? initiator : opponent
        const yjLoser = won ? opponent : initiator
        if (yjWinner.alive && yjLoser.alive) {
            const yjRes = deps.useVirtualSlash(state, yjWinner, state.generals.indexOf(yjLoser), {
                // 原文「对没赢的角色使用」：无距离限制且不计入次数
                noRange: true, noLimit: true, label: '诱进',
            })
            if (yjRes && 'error' in yjRes) {
                addLog(state, `【诱进】视为使用【杀】未成立：${yjRes.error}`)
            } else {
                addLog(state, `【${getGeneralName(yjWinner)}】【诱进】赢，视为对【${getGeneralName(yjLoser)}】使用一张【杀】`)
            }
        }
        return
    }

    switch (pin.skillId) {
            // 狂战（谋典韦）：赢 → 对所有本回合拼点未赢过的其他角色各一张【杀】；没赢 → 对手对其一张【杀】
            case 'dianwei_mou_kuangzhan': {
                resolveDianweiMouKuangzhanPindian(state, initiator, opponent, won)
                break
            }
        // 稽疑（管辂）：赢则继续拼点（可换人），没赢则进入组合
        case 'guanlu_jiyi': {
            resolveGuanluJiyiPindian(state, initiator, opponent, initiatorCard, opponentCard, won)
            break
        }
        // 义叱（族杨彪）：赢则没赢的角色依次执行「间难」前 X 个选项
        case 'yangbiao_zu_yichi': {
            if (won) {
                const yx = Number(pin.extra?.yangbiaoYichiX ?? 0)
                applyYangbiaoYichiWin(state, initiator, opponent, yx)
            }
            break
        }
        // 捐往（张嶷）/ 辩眉（马伦）
        case 'zhangni_juanwang': {
            resolveJuanwang(state, initiator, opponent, initiatorCard, opponentCard, won)
            break
        }
        case 'malun_bianmei': {
            resolveBianmei(state, initiator, opponent, initiatorCard, opponentCard, won)
            break
        }
        // 专对（秦宓）：拼点赢则此【杀】对其无效 / 其不能使用【闪】响应
        case 'qinmi_zhuandui_def':
        case 'qinmi_zhuandui_atk': {
            if (!won) break
            const qzPinCtx = pin.extra
            const qzPinTargetIdx = qzPinCtx?.targetIndex as number | undefined
            const qzPinAttackId = qzPinCtx?.attackCardId as string | undefined
            if (qzPinAttackId && qzPinTargetIdx !== undefined) {
                deps.dropSlashDodgePrompts(state, qzPinAttackId, qzPinTargetIdx)
            }
            if (pin.skillId === 'qinmi_zhuandui_def') {
                addLog(state, `【${getGeneralName(initiator)}】发动【专对】获胜，此【杀】对其无效`)
            } else {
                addLog(state, `【${getGeneralName(initiator)}】发动【专对】获胜，【${getGeneralName(opponent)}】不能使用【闪】响应`)
                const qzKillDamage = deps.calcKillDamage(state, initiator, opponent)
                dealDamage(state, initiator, opponent, qzKillDamage, qzPinAttackId,
                    deps.slashDamageOpts(initiator, undefined, false, state))
            }
            break
        }
        case 'xunyu_quhu': {
            // 引用的 skillId 实际由上下文传入（见 handleUseSkill）
            break
        }
        case 'diaochan_sp_sizhi': {
            // 死志（SP貂蝉）：赢的拼点牌为红色才结束；否则摸两张再拼（重复由选目标询问接管）。
            // 「赢的拼点牌」看的是赢家那张牌——貂蝉没赢时就是对方亮出的牌，不能只看貂蝉自己的。
            const szWinCard = won ? initiatorCard : opponentCard
            const szWinCardRed = !!szWinCard
                && (szWinCard.suit === CardSuit.HEART || szWinCard.suit === CardSuit.DIAMOND)
            initiator.sizhiTurn = state.turnSerial
            if (!won) initiator.sizhiFailCount = (initiator.sizhiFailCount ?? 0) + 1
            if (szWinCardRed) {
                addLog(state, `【${getGeneralName(initiator)}】【死志】赢的拼点牌为红色（${getGeneralName(won ? initiator : opponent)}的${cardFullName(szWinCard)}），本次流程结束`)
                break
            }
            const szSelfIdx = state.generals.indexOf(initiator)
            const szFoes = state.generals
                .map((g, idx) => ({ g, idx }))
                .filter(({ g, idx }) => g.alive && idx !== szSelfIdx && g.hand.length > 0)
                .map(({ idx }) => idx)
            if (!initiator.alive) break
            const szCanDraw = initiator.hand.length > 0 || state.deck.length > 0
            if (!szCanDraw || szFoes.length === 0) {
                addLog(state, '【死志】无法继续拼点，本次流程结束')
                break
            }
            const szDrawn = drawForGeneral(state, initiator, 2)
            initiator.hand.push(...szDrawn)
            addLog(state, `【${getGeneralName(initiator)}】【死志】重复流程，摸${szDrawn.length}张牌`)
            if (initiator.hand.length === 0 || szFoes.length === 0) {
                addLog(state, '【死志】无法继续拼点，本次流程结束')
                break
            }
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: szSelfIdx,
                context: {
                    skillId: 'diaochan_sp_sizhi_target',
                    skillName: '死志',
                    description: '选择一名有手牌的其他角色拼点（赢且拼点牌为红色则流程结束）',
                    candidateIndices: szFoes,
                },
            })
            break
        }
        case 'xunyu_sp_huice': {
            // 迴策（SP荀彧）：第一次拼点结束，接着与第二名角色拼点
            // 拼点只有「赢 / 没赢」两种结果：点数相同视为发起人没赢，对方即赢家
            const hcOpp2Idx = pin.extra?.huiceOpp2Index as number | undefined
            const hcFirstWinner = won ? pin.initiatorIndex : pin.opponentIndex
            const hcFirstLoser = won ? pin.opponentIndex : pin.initiatorIndex
            const hcOpp2 = hcOpp2Idx !== undefined ? state.generals[hcOpp2Idx] : undefined
            if (!initiator.alive || !hcOpp2?.alive || hcOpp2.hand.length === 0 || initiator.hand.length === 0) {
                addLog(state, '【迴策】无法完成第二次拼点，本次不造成伤害')
                break
            }
            pindianStart(state, initiator, hcOpp2, 'xunyu_sp_huice_2', '迴策',
                { huiceFirstWinner: hcFirstWinner, huiceFirstLoser: hcFirstLoser })
            break
        }
        case 'xunyu_sp_huice_2': {
            // 第二次拼点结束：两次的赢家各打另一次的输家
            const hcW1 = pin.extra?.huiceFirstWinner as number | undefined
            const hcL1 = pin.extra?.huiceFirstLoser as number | undefined
            const hcW2 = won ? pin.initiatorIndex : pin.opponentIndex
            const hcL2 = won ? pin.opponentIndex : pin.initiatorIndex
            const hit = (fromIdx: number, toIdx: number) => {
                if (fromIdx < 0 || toIdx < 0) return
                const from = state.generals[fromIdx]
                const to = state.generals[toIdx]
                if (!from?.alive || !to?.alive) return
                addLog(state, `【${getGeneralName(from)}】【迴策】对【${getGeneralName(to)}】造成1点伤害`)
                dealDamage(state, from, to, 1)
            }
            if (hcW1 !== undefined) hit(hcW1, hcL2)
            if (hcL1 !== undefined) hit(hcW2, hcL1)
            break
        }
        case 'xunyu_quhu_skill': {
            if (won) {
                const candidates = state.generals
                    .map((g, i) => ({ g, i }))
                    .filter(({ g }) => g.alive && g !== opponent && getAttackRange(opponent, g, state.generals).inRange)
                    .map(({ i }) => i)
                if (candidates.length > 0) {
                    askChooseTarget(state, initiator, 'xunyu_quhu_damage', '驱虎',
                        `令【${getGeneralName(opponent)}】对一名角色造成1点伤害`, candidates,
                        { xunyu_quhu_opponentIndex: pin.opponentIndex })
                } else {
                    addLog(state, `【${getGeneralName(opponent)}】攻击范围内没有可选角色，【驱虎】未造成伤害`)
                }
            } else {
                addLog(state, `【${getGeneralName(opponent)}】【驱虎】对【${getGeneralName(initiator)}】造成1点伤害`)
                dealDamage(state, opponent, initiator, 1)
            }
            break
        }
        case 'taishici_tianyi': {
            if (won) {
                initiator.extraSlashCount = (initiator.extraSlashCount ?? 0) + 1
                initiator.extraSlashTargets = (initiator.extraSlashTargets ?? 0) + 1
                initiator.slashNoRangeTurn = true
                addLog(state, `【${getGeneralName(initiator)}】【天义】拼点赢：本回合【杀】次数+1、无距离限制、目标数+1`)
            } else {
                initiator.cannotSlashTurn = true
                addLog(state, `【${getGeneralName(initiator)}】【天义】拼点没赢：本回合不能使用【杀】`)
            }
            break
        }
        case 'gaoshun_xianzhen': {
            const opIdx = pin.opponentIndex
            if (won) {
                initiator.ignoreArmorTargetIndex = opIdx
                initiator.unlimitedTargetIndex = opIdx
                initiator.extraTargetIndex = opIdx
                initiator.xianzhenTurn = state.turnSerial
                addLog(state, `【${getGeneralName(initiator)}】【陷阵】拼点赢：无视【${getGeneralName(opponent)}】防具，对其用牌无距离与次数限制`)
            } else {
                initiator.xianzhenLoseIndex = opIdx
                // 没赢的另一半：本回合【杀】不计入手牌上限，且下一张使用的牌被取消
                // 三条标记都只在拼点的这一回合里有效，跨回合的判据统一看 xianzhenTurn
                initiator.xianzhenTurn = state.turnSerial
                initiator.slashNotInHandLimit = true
                initiator.xianzhenCancelTurn = state.turnSerial
                addLog(state, `【${getGeneralName(initiator)}】【陷阵】拼点没赢：本回合不能对【${getGeneralName(opponent)}】使用【杀】，【杀】不计入手牌上限，使用的下一张牌将被取消`)
            }
            break
        }
        // 巧说（界简雍）：赢则本回合下一张基本牌可增加一个目标；没赢则本回合不能使用锦囊牌
        case 'jianyong_qiaoshuo': {
            if (won) {
                initiator.qiaoshuoWin = true
                addLog(state, `【${getGeneralName(initiator)}】【巧说】拼点赢：本回合下一张基本牌可以增加一个目标`)
            } else {
                initiator.qiaoshuoWin = false
                initiator.qiaoshuoWin = false
                initiator.cannotUseTrickTurn = state.turnSerial ?? 0
                addLog(state, `【${getGeneralName(initiator)}】【巧说】拼点没赢：本回合不能使用锦囊牌且此技能失效`)
            }
            break
        }
        case 'dongcheng_chengzhao': {
            if (won) {
                addLog(state, `【${getGeneralName(initiator)}】【承诏】拼点赢，视为对【${getGeneralName(opponent)}】使用一张无视防具的【杀】`)
                deps.useVirtualSlash(state, initiator, pin.opponentIndex, { label: '（承诏）', ignoreArmor: true })
            } else {
                addLog(state, `【${getGeneralName(initiator)}】【承诏】拼点没赢，无效果`)
            }
            break
        }
        // 明访（谋蒋干）：赢则造成1点伤害，本回合结束阶段可再次拼点；没赢则摸一张牌并与其横置
        case 'jianggan_mou_mingfang':
        case 'jianggan_mou_mingfang_end': {
            if (won) {
                addLog(state, `【${getGeneralName(initiator)}】【明访】拼点赢，对【${getGeneralName(opponent)}】造成1点伤害`)
                dealDamage(state, initiator, opponent, 1)
                if (pin.skillId === 'jianggan_mou_mingfang') {
                    initiator.mingfangExtraPindian = true
                    addLog(state, `【${getGeneralName(initiator)}】【明访】本回合结束阶段可再次拼点`)
                }
            } else {
                const mfDrawn = drawForGeneral(state, initiator, 1)
                initiator.hand.push(...mfDrawn)
                addLog(state, `【${getGeneralName(initiator)}】【明访】拼点没赢，摸${mfDrawn.length}张牌并与其横置`)
                if (initiator.alive) chainGeneral(state, initiator, '明访')
                if (opponent.alive) chainGeneral(state, opponent, '明访')
            }
            break
        }
        // 密图（SP伏皇后）：赢的角色视为对没赢的角色使用一张【杀】
        case 'fuhuanghou_sp_mitu': {
            const mtWinner = won ? initiator : opponent
            const mtLoser = won ? opponent : initiator
            if (mtWinner.alive && mtLoser.alive) {
                addLog(state, `【${getGeneralName(mtWinner)}】【密图】拼点赢，视为对【${getGeneralName(mtLoser)}】使用一张【杀】`)
                deps.useVirtualSlash(state, mtWinner, indexOfGeneral(state, mtLoser), {
                    // 原文「对没赢的角色使用」：无距离限制且不计入次数
                    noRange: true, noLimit: true, label: '（密图）',
                })
            }
            deps.continueMitu?.(state)
            break
        }
        // 密诏（刘协）：拼点赢，视为接收者对拼点对象使用一张【杀】
        case 'liuxie_mizhao': {
            if (won) {
                addLog(state, `【${getGeneralName(initiator)}】【密诏】拼点赢，视为对【${getGeneralName(opponent)}】使用一张【杀】`)
                // 密诏是交出全部手牌换来的效果杀：原文点名目标，无距离限制且不计入次数
                deps.useVirtualSlash(state, initiator, pin.opponentIndex, { noRange: true, noLimit: true, label: '（密诏）' })
            } else {
                addLog(state, `【${getGeneralName(opponent)}】【密诏】拼点赢，视为对【${getGeneralName(initiator)}】使用一张【杀】`)
                deps.useVirtualSlash(state, opponent, pin.initiatorIndex, { noRange: true, noLimit: true, label: '（密诏）' })
            }
            break
        }
        case 'zhurong_lierend': {
            if (won) {
                const got = deps.gainRandomCardFrom(state, initiator, opponent)
                if (got) addLog(state, `【${getGeneralName(initiator)}】【烈刃】获得【${getGeneralName(opponent)}】一张牌`)
            } else if (opponentCard) {
                // 没赢：与其交换拼点的牌。两张牌在比较前已进弃牌堆，这里取回后各自交到对方手里。
                const ocIdx = state.discard.indexOf(opponentCard)
                if (ocIdx >= 0) {
                    state.discard.splice(ocIdx, 1)
                    initiator.hand.push(opponentCard)
                }
                const icIdx = state.discard.indexOf(initiatorCard)
                if (icIdx >= 0 && opponent.alive) {
                    state.discard.splice(icIdx, 1)
                    opponent.hand.push(initiatorCard)
                }
                addLog(state, `【${getGeneralName(initiator)}】【烈刃】拼点没赢，与其交换拼点的牌`)
            }
            break
        }
        // 逐日（谋姜维）：赢则可使用其中一张拼点牌，否则失去1点体力或失去此技能直到回合结束
        case 'jiangwei_mou_zhuri': {
            if (won) {
                const pinIds = [initiatorCard, opponentCard]
                    .filter((c): c is Card => !!c && state.discard.some(d => d.id === c.id))
                    .map(c => c.id)
                if (pinIds.length > 0) {
                    state.pendingResponseQueue.push({
                        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                        targetGeneralIndex: pin.initiatorIndex,
                        context: {
                            skillId: 'jiangwei_mou_zhuri_use', skillName: '逐日',
                            description: '拼点赢：可使用其中一张拼点牌',
                            options: [
                                ...pinIds.map(id => ({
                                    action: `use:${id}`,
                                    label: `使用${cardFullName(state.discard.find(c => c.id === id)!)}`,
                                })),
                                { action: 'decline', label: '放弃使用' },
                            ],
                        },
                    })
                }
            } else {
                state.pendingResponseQueue.push({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: pin.initiatorIndex,
                    context: {
                        skillId: 'jiangwei_mou_zhuri_lose', skillName: '逐日',
                        description: '拼点没赢：选择一项',
                        options: [
                            { action: 'loseHp', label: '失去1点体力' },
                            { action: 'loseSkill', label: '失去此技能直到回合结束' },
                        ],
                    },
                })
            }
            break
        }
        // 惴恐（界伏皇后）：赢则对方本回合使用牌只能指定自己为目标；否则获得其拼点的牌
        case 'fuhuanghou_zhuikong': {
            if (won) {
                opponent.useOnlySelfTurn = state.turnSerial
                addLog(state, `【${getGeneralName(initiator)}】【惴恐】拼点赢：【${getGeneralName(opponent)}】本回合使用牌只能指定自己为目标`)
            } else if (opponentCard) {
                const dcIdx = state.discard.indexOf(opponentCard)
                if (dcIdx >= 0) state.discard.splice(dcIdx, 1)
                initiator.hand.push(opponentCard)
                addLog(state, `【${getGeneralName(initiator)}】【惴恐】拼点没赢：获得【${getGeneralName(opponent)}】拼点的牌（${cardFullName(opponentCard)}）`)
            }
            break
        }
        // 雅俊②（崔琰）：赢则可将其中一张拼点牌置于牌堆顶；没赢则本回合手牌上限-1
        case 'cuiyan_yajun': {
            if (!won) {
                initiator.handLimitDelta = (initiator.handLimitDelta ?? 0) - 1
                addLog(state, `【${getGeneralName(initiator)}】【雅俊】拼点没赢，本回合手牌上限-1（${initiator.handLimitDelta}）`)
                break
            }
            addLog(state, `【${getGeneralName(initiator)}】【雅俊】拼点赢，可以将其中一张拼点牌置于牌堆顶`)
            const placeOptions = [
                { action: `place:${initiatorCard.id}`, label: `将你的拼点牌${cardFullName(initiatorCard)}置于牌堆顶` },
                ...(opponentCard
                    ? [{ action: `place:${opponentCard.id}`, label: `将对方的拼点牌${cardFullName(opponentCard)}置于牌堆顶` }]
                    : []),
                { action: 'decline', label: '不放置' },
            ]
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: pin.initiatorIndex,
                context: {
                    skillId: 'cuiyan_yajun_place', skillName: '雅俊',
                    description: '可以将其中一张拼点牌置于牌堆顶',
                    options: placeOptions,
                },
            })
            break
        }
        // 承恩（董予安）：赢则可使用拼点牌（无距离限制）；没赢则对手可对其使用一张【杀】
        case 'dongyuan_chengen': {
            resolveDongyuanChengenPindian(state, initiator, opponent, won, initiatorCard, opponentCard)
            break
        }
        default:
            break
    }
    // 纵适（界简雍）：赢则可以选择获得点数较小的一张拼点牌，没赢则可以选择收回自己的拼点牌
    if (hasSkill(initiator, 'jianyong_zongshi')) {
        const zsPick = won
            ? [initiatorCard, opponentCard]
                .filter((c): c is Card => !!c)
                .reduce((a, b) => (b.value < a.value ? b : a))
            : initiatorCard
        if (zsPick) {
            askSkill(state, initiator, 'jianyong_zongshi_confirm', '纵适',
                won
                    ? `你可以获得两张拼点牌中点数较小的一张（${cardFullName(zsPick)}）`
                    : `你可以收回你拼点的牌（${cardFullName(zsPick)}）`,
                {
                    options: [
                        { action: 'confirm', label: won ? `获得${cardFullName(zsPick)}` : `收回${cardFullName(zsPick)}` },
                        { action: 'decline', label: '不发动' },
                    ],
                    jianyong_zongshi_owner: indexOfGeneral(state, initiator),
                    jianyong_zongshi_cardId: zsPick.id,
                },
                true,
            )
        }
    }

    // 酣战②（界太史慈）：拼点结束后，可获得拼点牌中点数最大的【杀】
    for (const owner of [initiator, opponent]) {
        if (!owner.alive || !hasSkill(owner, 'taishici_hanzhan')) continue
        const slashCards = [initiatorCard, opponentCard]
            .filter((c): c is Card => !!c && isSlashLikeCard(c))
        if (slashCards.length === 0) continue
        const best = slashCards.reduce((a, b) => (b.value > a.value ? b : a))
        askSkill(state, owner, 'taishici_hanzhan_gain', '酣战',
            `获得拼点牌中点数最大的【杀】（${cardFullName(best)}）`,
            { taishici_hanzhan_cardId: best.id })
    }
}

/** 拼点：双方各自选择拼点牌（玩家自选，AI 按点数与手牌价值评估） */
export function autoPindian(state: GameState, initiator: GeneralInstance, opponent: GeneralInstance, skillId: string, skillName: string): void {
    // 修备（族陆康）：参与者中有陆康时，有装备牌的一方须用装备区的牌拼点
    const xiubei = hasSkill(initiator, 'lukang_zu_xiubei') || hasSkill(opponent, 'lukang_zu_xiubei')
    const canPin = (g: GeneralInstance) => g.hand.length > 0 || (xiubei && equipCardsOf(g).length > 0)
    if (!canPin(initiator) || !canPin(opponent)) {
        addLog(state, `【${skillName}】拼点条件不足（一方没有可以拼点的牌）`)
        return
    }
    state.pindian = {
        initiatorIndex: state.generals.indexOf(initiator),
        opponentIndex: state.generals.indexOf(opponent),
        skillId, skillName, stage: 'initiator',
        extra: xiubei ? { xiubei: true } : undefined,
    }
    if (askJibianIfNeeded(state)) return
    const initPool = pindianPoolOf(state, initiator)
    const initUseEquip = xiubei && equipCardsOf(initiator).length > 0
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: state.generals.indexOf(initiator),
        context: {
            skillId: 'pindian_pick', skillName,
            mode: 'show', count: 1,
            description: `选择一张${initUseEquip ? '装备区的牌' : '手牌'}拼点（${skillName}）`,
            candidateCardIds: initPool.map(c => c.id),
        },
    })
    addLog(state, `【${getGeneralName(initiator)}】与【${getGeneralName(opponent)}】拼点（${skillName}）`)
}

// ── 观象（管辂）────────────────────────────────────────────
// 询问在本文件里发出（选牌流程的前置），应答也放在这里：确认后由牌堆顶的牌接手这一步。
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'guanlu_guanxiang', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const pin = state.pindian
    if (!pin) return
    const side = pendingCtx(pending).guanlu_guanxiang_side
    if (data.action === 'confirm') {
        const top = state.deck.shift()
        if (top) {
            addLog(state, `【${getGeneralName(general)}】发动【观象】，以牌堆顶的${cardFullName(top)}拼点`)
            if (side === 'initiator') {
                pin.stage = 'opponent'
                pin.sunqian_shuomeng_firstCard = top
            } else if (pin.sunqian_shuomeng_firstCard) {
                resolvePindian(state, pin.sunqian_shuomeng_firstCard, top)
                return
            }
        }
    }
    pushPindianPick(state)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'jianggan_mou_jibian', respondJibian)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'dongyuan_chengen', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (data.action === 'decline' || data.action === 'cancel') return
    if (!general.alive || !hasSkill(general, 'dongyuan_chengen')) return
    const raw = (data.targetIndices as number[] | undefined) ?? data.targetIndex
    const targetIdx = Array.isArray(raw) ? raw[0] : typeof raw === 'number' ? raw : undefined
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!target?.alive || target === general || target.hand.length === 0) return
    pindianStart(state, general, target, 'dongyuan_chengen', '承恩')
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'jianyong_zongshi_confirm', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String((data as { action?: string }).action ?? '') !== 'confirm') return
    const ctx = pendingCtx(pending) as Record<string, any>
    const owner = state.generals[Number(ctx.jianyong_zongshi_owner ?? -1)] ?? general
    if (!owner?.alive || !hasSkill(owner, 'jianyong_zongshi')) return
    const cardId = String(ctx.jianyong_zongshi_cardId ?? '')
    const idx = state.discard.findIndex((c) => c.id === cardId)
    if (idx < 0) return
    const [picked] = state.discard.splice(idx, 1)
    owner.hand.push(picked)
    addLog(state, `【${getGeneralName(owner)}】【纵适】获得${cardFullName(picked)}`)
}) as ResponseHandler)