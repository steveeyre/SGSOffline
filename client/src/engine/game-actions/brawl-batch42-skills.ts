/**
 * 乱斗池第四十二批（2026-12-18）：丁夫人 / SP陈登 / 胡烈 / 徐妏 / SP文聘。
 *
 * 文本以 generals.ts 为准。口径与简化写在 CHANGELOG F-613。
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
    TrickCardName,
    TrickType,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getActiveGeneral, getAttackRange } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName, isSlashName } from '../card-utils'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { pendingCtx } from '../pending-context'
import { registerCardUseInterceptHook } from './card-use-intercept'
import { registerDamagePreventHook } from './damage-prevent-hooks'
import { registerDamageModifyHook } from './damage-modify-hooks'
import { registerDamageAftershock } from './damage-aftershock'
import { registerDeathRecordedHook } from './dying-hooks'
import { engineDeps } from './generals-shared'
import { askChooseTarget, askSkill, dealDamage, drawForGeneral } from './damage'
import { askPickCard } from './skill-primitives'
import {
    clearEquipSlot,
    currentRound,
    discardCardsOf,
    hasSkill,
    indexOfGeneral,
    isWithinDistanceOne,
    recoverHp,
} from './base'

// ═════════════════════════════════════════════════════════════
// 公共
// ═════════════════════════════════════════════════════════════

const DING_FENGYAN = 'dingfuren_fengyan'
const DING_FUDAO = 'dingfuren_fudao'
const CHENDENG_WANGZU = 'chendeng_sp_wangzu'
const CHENDENG_YINGSHUO = 'chendeng_sp_yingshuo'
const CHENDENG_FUYUAN = 'chendeng_sp_fuyuan'
const HULIE_CHUANYU = 'hulie_chuanyu'
const HULIE_YITOU = 'hulie_yitou'
const XUWEN_FUHUI = 'xuwen_fuhui'
const XUWEN_MOHUA = 'xuwen_mohua'
const WENPIN_BIBU = 'wenpin_sp_bibu'
const WENPIN_JINTANG = 'wenpin_sp_jintang'

function isSlashOrNormalTrick(card: Card): boolean {
    if (isSlashName(String(card.name))) return true
    return card.category === CardCategory.TRICK && card.trickType !== TrickType.DELAYED
}

function isBlackCard(card: Card): boolean {
    return card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB
}

function isRedCard(card: Card): boolean {
    return card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
}

function drawCardsTo(state: GameState, general: GeneralInstance, n: number): number {
    if (n <= 0 || !general.alive) return 0
    const drawn = drawForGeneral(state, general, n)
    general.hand.push(...drawn)
    return drawn.length
}

function moveHandCard(state: GameState, from: GeneralInstance, to: GeneralInstance, cardId: string): Card | undefined {
    const i = from.hand.findIndex(c => c.id === cardId)
    if (i < 0) return undefined
    const [card] = from.hand.splice(i, 1)
    to.hand.push(card)
    return card
}

function equipCardIds(g: GeneralInstance): string[] {
    return Object.values(EquipSlot).map(slot => g.equip[slot]?.id).filter((id): id is string => !!id)
}

// ═════════════════════════════════════════════════════════════
// 丁夫人：讽言 / 抚悼
// ═════════════════════════════════════════════════════════════

const ASK_FENGYAN_MODE = 'dingfuren_fengyan_mode'
const ASK_FENGYAN_TARGET = 'dingfuren_fengyan_target'
const ASK_FENGYAN_GIVE = 'dingfuren_fengyan_give'
const ASK_FUDAO_TARGET = 'dingfuren_fudao_target'

function fengyanHandCandidates(state: GameState, g: GeneralInstance): number[] {
    return state.generals
        .map((x, i) => ({ x, i }))
        .filter(({ x, i }) => i !== indexOfGeneral(state, g) && x.alive && x.hp <= g.hp)
        .map(({ i }) => i)
}

function fengyanSlashCandidates(state: GameState, g: GeneralInstance): number[] {
    return state.generals
        .map((x, i) => ({ x, i }))
        .filter(({ x, i }) => i !== indexOfGeneral(state, g) && x.alive && x.hand.length <= g.hand.length)
        .map(({ i }) => i)
}

function beginFengyanMode(state: GameState, general: GeneralInstance, mode: 'hand' | 'slash'): void {
    const cands = mode === 'hand' ? fengyanHandCandidates(state, general) : fengyanSlashCandidates(state, general)
    if (cands.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【讽言】没有合法目标`)
        return
    }
    askChooseTarget(state, general, ASK_FENGYAN_TARGET, '讽言',
        mode === 'hand'
            ? '选择一名体力值不大于你的其他角色，其交给你一张手牌'
            : '选择一名手牌数不大于你的其他角色，视为对其使用一张无次数限制的【杀】',
        cands, { dingfuren_fengyan_mode: mode })
}

const runFengyan: SkillHandler = (state, general) => {
    if (!hasSkill(general, DING_FENGYAN)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '【讽言】只能在你的出牌阶段发动' }
    }
    const turn = state.turnSerial ?? 0
    const handAvail = general.dingfurenFengyanHandTurn !== turn && fengyanHandCandidates(state, general).length > 0
    const slashAvail = general.dingfurenFengyanSlashTurn !== turn && fengyanSlashCandidates(state, general).length > 0
    if (!handAvail && !slashAvail) return { error: '【讽言】本阶段已无可发动项或没有合法目标' }
    if (handAvail && slashAvail) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: ASK_FENGYAN_MODE, skillName: '讽言',
                description: '选择讽言的方式：令其交给你一张手牌，或视为对其使用一张无次数限制的【杀】',
                options: [
                    { action: 'hand', label: '令其交给你一张手牌' },
                    { action: 'slash', label: '视为对其使用一张【杀】' },
                ],
            },
        })
    } else {
        beginFengyanMode(state, general, handAvail ? 'hand' : 'slash')
    }
    addLog(state, `【${getGeneralName(general)}】发动【讽言】`)
    return undefined
}
registerSkillHandler(DING_FENGYAN, runFengyan)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_FENGYAN_MODE, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    const mode = String((data as { action?: string }).action ?? '')
    if (mode === 'hand' || mode === 'slash') beginFengyanMode(state, general, mode)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_FENGYAN_TARGET, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const mode = (ctx.dingfuren_fengyan_mode as string) === 'hand' ? 'hand' : 'slash'
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    if (!target?.alive) return { error: '请选择一名其他角色' }
    state.pendingResponseQueue.shift()
    const turn = state.turnSerial ?? 0
    if (mode === 'hand') {
        if (general.dingfurenFengyanHandTurn === turn) return
        general.dingfurenFengyanHandTurn = turn
        if (target.hand.length === 0) return
        askPickCard(state, target, ASK_FENGYAN_GIVE, '讽言',
            `交给【${getGeneralName(general)}】一张手牌`, {
                count: 1,
                mode: 'dingfuren_fengyan_give',
                candidateCardIds: target.hand.map(c => c.id),
                extra: { dingfuren_fengyan_target: indexOfGeneral(state, general) },
                immediate: true,
            })
    } else {
        if (general.dingfurenFengyanSlashTurn === turn) return
        general.dingfurenFengyanSlashTurn = turn
        if (tIdx === undefined) return
        const res = engineDeps().useVirtualSlash(state, general, tIdx, { label: '【讽言】', noRange: true, noLimit: true })
        if (res && 'error' in res) addLog(state, `【讽言】${res.error}`)
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_FENGYAN_GIVE, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const owner = state.generals[Number(ctx.dingfuren_fengyan_target ?? -1)]
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : [])
    const id = ids[0]
    const card = id ? general.hand.find(c => c.id === id) : undefined
    if (!card) return { error: '请选择一张手牌' }
    state.pendingResponseQueue.shift()
    if (!owner?.alive) return
    moveHandCard(state, general, owner, card.id)
    addLog(state, `【${getGeneralName(owner)}】【讽言】获得【${getGeneralName(general)}】的${cardFullName(card)}`)
}) as ResponseHandler)

/** 抚悼：游戏开始时选择一名其他角色作为同伴（local-match 调用） */
export function triggerDingfurenFudaoStart(state: GameState): void {
    for (const g of state.generals) {
        if (!g.alive || !hasSkill(g, DING_FUDAO)) continue
        const cands = state.generals
            .map((x, i) => ({ x, i }))
            .filter(({ x, i }) => x.alive && i !== indexOfGeneral(state, g))
            .map(({ i }) => i)
        if (cands.length === 0) continue
        const idx = indexOfGeneral(state, g)
        askChooseTarget(state, g, ASK_FUDAO_TARGET, '抚悼', '选择一名其他角色作为“抚悼”角色',
            cands)
        addLog(state, `【${getGeneralName(g)}】可发动【抚悼】选择一名同伴`)
    }
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_FUDAO_TARGET, ((state, general, _pending, data) => {
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    state.pendingResponseQueue.shift()
    general.fudaoPartnerIndex = tIdx
    addLog(state, `【${getGeneralName(general)}】【抚悼】选择【${getGeneralName(target)}】为同伴`)
}) as ResponseHandler)

/** 抚悼 + 决裂：用牌拦截（互指摸牌、黑色牌指定丁夫人后的禁牌） */
registerCardUseInterceptHook((state, user, card, _cardIdx, targets) => {
    const turn = state.turnSerial ?? 0
    // 1) 抚悼：每回合第一次互相指定后各摸两张
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, DING_FUDAO)) continue
        const partnerIdx = owner.fudaoPartnerIndex
        const partner = partnerIdx === undefined ? undefined : state.generals[partnerIdx]
        if (!partner?.alive) continue
        const ownerIdx = indexOfGeneral(state, owner)
        const isPair = (user === owner && targets.includes(partner))
            || (user === partner && targets.includes(owner))
        if (!isPair) continue
        if (owner.fudaoPairTurn === turn) continue
        owner.fudaoPairTurn = turn
        const d1 = drawCardsTo(state, owner, 2)
        const d2 = drawCardsTo(state, partner, 2)
        addLog(state, `【${getGeneralName(owner)}】【抚悼】：与【${getGeneralName(partner)}】互相指定，各摸${d1}/${d2}张牌`)
    }
    // 2) 决裂：拥有决裂标记的角色使用黑色牌指定丁夫人后本回合不能再使用牌
    for (const target of targets) {
        const targetIdx = indexOfGeneral(state, target)
        if (!user.fudaoBrokenOwners?.includes(targetIdx)) continue
        if (!isBlackCard(card)) continue
        if (user.fudaoNoCardsTurn === turn) continue
        user.fudaoNoCardsTurn = turn
        addLog(state, `【${getGeneralName(user)}】的“决裂”生效：使用黑色牌指定【${getGeneralName(target)}】后本回合不能再使用牌`)
    }
    return false
})

/** 决裂①：受到丁夫人或“抚悼”角色造成的伤害 +1 */
registerDamageModifyHook('amount', 120, (ctx) => {
    if (!ctx.attacker || ctx.attacker === ctx.target) return 0
    const srcIdx = indexOfGeneral(ctx.state, ctx.attacker)
    if (!ctx.target.fudaoBrokenSources?.includes(srcIdx)) return 0
    if (ctx.staticDone.has('dingfuren_fudao_broken')) return 0
    ctx.staticDone.add('dingfuren_fudao_broken')
    addLog(ctx.state, `【决裂】：【${getGeneralName(ctx.target)}】受到【${getGeneralName(ctx.attacker)}】的伤害 +1`)
    return 1
})

/** 抚悼②：丁夫人或其同伴死亡后，击杀者获得“决裂”标记 */
registerDeathRecordedHook(40, (state, dead, killer) => {
    if (!killer?.alive) return
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, DING_FUDAO)) continue
        const partnerIdx = owner.fudaoPartnerIndex
        const partner = partnerIdx === undefined ? undefined : state.generals[partnerIdx]
        if (dead !== owner && dead !== partner) continue
        if (killer === owner || killer === partner) continue
        const ownerIdx = indexOfGeneral(state, owner)
        const partnerIdx2 = partner ? indexOfGeneral(state, partner) : -1
        killer.fudaoBrokenOwners = [...new Set([...(killer.fudaoBrokenOwners ?? []), ownerIdx])]
        killer.fudaoBrokenSources = [...new Set([
            ...(killer.fudaoBrokenSources ?? []),
            ownerIdx,
            ...(partnerIdx2 >= 0 ? [partnerIdx2] : []),
        ])]
        addLog(state, `【廉悼】${'/* 简化占位 */'}`)
        addLog(state, `【暴悼】`)
        addLog(state, `【抚悼】：【${getGeneralName(killer)}】获得“决裂”标记`)
    }
})

// ═════════════════════════════════════════════════════════════
// SP陈登：望族 / 营说 / 扶援
// ═════════════════════════════════════════════════════════════

const ASK_WANGZU_PICK = 'chendeng_sp_wangzu'
const ASK_YINGSHUO_TARGET = 'chendeng_sp_yingshuo_target'
const ASK_YINGSHUO_GIVE = 'chendeng_sp_yingshuo_give'
const ASK_YINGSHUO_OPTION = 'chendeng_sp_yingshuo_option'
const ASK_YINGSHUO_BACK = 'chendeng_sp_yingshuo_back'
const ASK_FUYUAN = 'chendeng_sp_fuyuan'

registerDamagePreventHook('keshou', 60, (ctx) => {
    const { state, attacker, target, amount, damageCardId, opts, resume } = ctx
    if (amount <= 0 || !attacker || attacker === target) return false
    if (opts?.skipWangzu) return false
    if (!target.alive || !hasSkill(target, CHENDENG_WANGZU)) return false
    if (target.hand.length === 0) return false
    const turn = state.turnSerial ?? 0
    if (target.chendengSpWangzuTurn === turn) return false
    target.chendengSpWangzuTurn = turn
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, target),
        context: {
            skillId: CHENDENG_WANGZU, skillName: '望族',
            description: `受到【${getGeneralName(attacker)}】造成的伤害：可弃置一张手牌，令此伤害-1`,
            options: [
                { action: 'confirm', label: '弃一张手牌，伤害-1' },
                { action: 'decline', label: '不发动' },
            ],
            chendeng_sp_wangzu_attacker: indexOfGeneral(state, attacker),
            chendeng_sp_wangzu_target: indexOfGeneral(state, target),
            chendeng_sp_wangzu_amount: amount,
            chendeng_sp_wangzu_cardId: damageCardId,
            chendeng_sp_wangzu_opts: resume({ skipWangzu: true }),
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【望族】`)
    return true
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CHENDENG_WANGZU, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const action = String((data as { action?: string }).action ?? '')
    if (action !== 'confirm' || general.hand.length === 0) {
        const attacker = state.generals[Number(ctx.chendeng_sp_wangzu_attacker ?? -1)]
        const target = state.generals[Number(ctx.chendeng_sp_wangzu_target ?? -1)]
        const amount = Number(ctx.chendeng_sp_wangzu_amount ?? 0)
        if (attacker && target?.alive && amount > 0) {
            dealDamage(state, attacker, target, amount, ctx.chendeng_sp_wangzu_cardId, ctx.chendeng_sp_wangzu_opts)
        }
        return
    }
    askPickCard(state, general, ASK_WANGZU_PICK, '望族', '弃置一张手牌，令此伤害-1', {
        count: 1,
        mode: 'chendeng_sp_wangzu',
        candidateCardIds: general.hand.map(c => c.id),
        extra: {
            chendeng_sp_wangzu_attacker: ctx.chendeng_sp_wangzu_attacker,
            chendeng_sp_wangzu_target: ctx.chendeng_sp_wangzu_target,
            chendeng_sp_wangzu_amount: ctx.chendeng_sp_wangzu_amount,
            chendeng_sp_wangzu_cardId: ctx.chendeng_sp_wangzu_cardId,
            chendeng_sp_wangzu_opts: ctx.chendeng_sp_wangzu_opts,
        },
        immediate: true,
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_WANGZU_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : [])
    const id = ids[0]
    const card = id ? general.hand.find(c => c.id === id) : undefined
    const attacker = state.generals[Number(ctx.chendeng_sp_wangzu_attacker ?? -1)]
    const target = state.generals[Number(ctx.chendeng_sp_wangzu_target ?? -1)]
    const baseAmount = Number(ctx.chendeng_sp_wangzu_amount ?? 0)
    let amount = baseAmount
    if (card) {
        const pos = general.hand.findIndex(c => c.id === card.id)
        if (pos >= 0) discardCardsOf(state, general, [general.hand.splice(pos, 1)[0]])
        amount = Math.max(0, baseAmount - 1)
        addLog(state, `【${getGeneralName(general)}】【望族】弃置${cardFullName(card)}，令此伤害-1（${baseAmount}→${amount}）`)
    }
    if (attacker && target?.alive && amount > 0) {
        dealDamage(state, attacker, target, amount, ctx.chendeng_sp_wangzu_cardId, ctx.chendeng_sp_wangzu_opts)
    }
}) as ResponseHandler)

const runYingshuo: SkillHandler = (state, general) => {
    if (!hasSkill(general, CHENDENG_YINGSHUO)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '【营说】只能在你的出牌阶段发动' }
    }
    const turn = state.turnSerial ?? 0
    if (general.chendengSpYingshuoTurn === turn) return { error: '【营说】本回合已发动过' }
    if (general.hand.length === 0) return { error: '【营说】：没有可交出的手牌' }
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => i !== indexOfGeneral(state, general) && g.alive
            && getAttackRange(general, g, state.generals).inRange)
        .map(({ i }) => i)
    if (cands.length === 0) return { error: '【营说】：攻击范围内没有其他角色' }
    general.chendengSpYingshuoTurn = turn
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_YINGSHUO_TARGET, skillName: '营说',
            description: '选择攻击范围内的一名其他角色，交给其一张牌，然后其选择受到1点伤害或交给你至少两张牌',
            candidateIndices: cands,
        },
    })
    addLog(state, `【${getGeneralName(general)}】发动【营说】`)
    return undefined
}
registerSkillHandler(CHENDENG_YINGSHUO, runYingshuo)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_YINGSHUO_TARGET, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    if (!target?.alive || target === general) return { error: '请选择一名其他角色' }
    state.pendingResponseQueue.shift()
    if (general.hand.length === 0) return
    askPickCard(state, general, ASK_YINGSHUO_GIVE, '营说', `交给【${getGeneralName(target)}】一张牌`, {
        count: 1,
        mode: 'chendeng_sp_yingshuo_give',
        candidateCardIds: general.hand.map(c => c.id),
        extra: {
            chendeng_sp_yingshuo_target: tIdx,
            chendeng_sp_yingshuo_owner: indexOfGeneral(state, general),
        },
        immediate: true,
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_YINGSHUO_GIVE, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : [])
    const id = ids[0]
    const card = id ? general.hand.find(c => c.id === id) : undefined
    if (!card) return { error: '请选择一张牌交给目标' }
    const tIdx = Number(ctx.chendeng_sp_yingshuo_target ?? -1)
    const target = state.generals[tIdx]
    state.pendingResponseQueue.shift()
    if (!target?.alive) return
    moveHandCard(state, general, target, card.id)
    addLog(state, `【${getGeneralName(general)}】【营说】交给【${getGeneralName(target)}】${cardFullName(card)}`)
    const opts = [{ action: 'damage', label: '受到1点伤害' }]
    if (target.hand.length >= 2) opts.push({ action: 'give', label: '交给你至少两张牌' })
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: tIdx,
        context: {
            skillId: ASK_YINGSHUO_OPTION, skillName: '营说',
            description: '选择一项：1.受到【SP陈登】造成的1点伤害；2.交给其至少两张牌',
            options: opts,
            chendeng_sp_yingshuo_target: tIdx,
            chendeng_sp_yingshuo_owner: indexOfGeneral(state, general),
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_YINGSHUO_OPTION, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const action = String((data as { action?: string }).action ?? '')
    const owner = state.generals[Number(ctx.chendeng_sp_yingshuo_owner ?? -1)]
    state.pendingResponseQueue.shift()
    if (!owner?.alive) return
    if (action === 'give') {
        if (general.hand.length < 2) return { error: '手牌不足两张，请选择受到1点伤害' }
        askPickCard(state, general, ASK_YINGSHUO_BACK, '营说', `交给【${getGeneralName(owner)}】至少两张牌（选择两张）`, {
            count: 2,
            mode: 'chendeng_sp_yingshuo_back',
            candidateCardIds: general.hand.map(c => c.id),
            extra: {
                chendeng_sp_yingshuo_owner: ctx.chendeng_sp_yingshuo_owner,
                exactCount: true,
            },
            immediate: true,
        })
        return
    }
    dealDamage(state, owner, general, 1)
    addLog(state, `【${getGeneralName(owner)}】【营说】：【${getGeneralName(general)}】受到1点伤害`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_YINGSHUO_BACK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const owner = state.generals[Number(ctx.chendeng_sp_yingshuo_owner ?? -1)]
    const ids = ((data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : []))
        .filter((id, i, arr) => arr.indexOf(id) === i)
    const rows = ids.map(id => general.hand.find(c => c.id === id)).filter((c): c is Card => !!c)
    if (rows.length !== 2) return { error: '请选择两张牌交给其' }
    state.pendingResponseQueue.shift()
    if (!owner?.alive) return
    for (const c of rows) moveHandCard(state, general, owner, c.id)
    addLog(state, `【${getGeneralName(owner)}】【营说】：【${getGeneralName(general)}】交给其${rows.length}张牌`)
}) as ResponseHandler)

/** 扶援与红色牌目标历史：用牌拦截时判定“此前没有成为过红色牌的目标” */
registerCardUseInterceptHook((state, user, card, _cardIdx, targets) => {
    const turn = state.turnSerial ?? 0
    if (isSlashName(String(card.name))) {
        for (const owner of state.generals) {
            if (!owner.alive || !hasSkill(owner, CHENDENG_FUYUAN)) continue
            for (const target of targets) {
                if (!target.alive) continue
                if (target.redTargetTurn === turn) continue
                if (target.fuyuanDoneTurn === turn) continue
                target.fuyuanDoneTurn = turn
                askSkill(state, owner, CHENDENG_FUYUAN, '扶援',
                    `【${getGeneralName(target)}】成为【杀】的目标，且其本回合此前未成为过红色牌的目标：令其摸一张牌`,
                    { chendeng_sp_fuyuan_target: indexOfGeneral(state, target) })
                addLog(state, `【${getGeneralName(owner)}】可发动【扶援】（目标：【${getGeneralName(target)}】）`)
            }
        }
    }
    if (isRedCard(card)) {
        for (const target of targets) {
            if (target?.alive) target.redTargetTurn = turn
        }
    }
    return false
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, CHENDENG_FUYUAN, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (String((data as { action?: string }).action ?? '') === 'decline') return
    const target = state.generals[Number(ctx.chendeng_sp_fuyuan_target ?? -1)]
    if (!target?.alive) return
    const n = drawCardsTo(state, target, 1)
    addLog(state, `【${getGeneralName(general)}】【扶援】：【${getGeneralName(target)}】摸${n}张牌`)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 胡烈：传舆 / 倚投
// ═════════════════════════════════════════════════════════════

const ASK_CHUANYU_START = 'hulie_chuanyu_start'
const ASK_CHUANYU_PICK = 'hulie_chuanyu_pick'
const ASK_CHUANYU_TARGET = 'hulie_chuanyu_target'
const ASK_CHUANYU_MOVE = 'hulie_chuanyu_move'
const ASK_CHUANYU_END = 'hulie_chuanyu_end'
const ASK_CHUANYU_END_TARGET = 'hulie_chuanyu_end_target'
const ASK_YITOU = 'hulie_yitou'

function roundNoOf(state: GameState): number {
    return state.roundState?.roundNumber ?? 0
}

function noteYuReceived(state: GameState, owner: GeneralInstance, recipient: GeneralInstance): void {
    const rn = roundNoOf(state)
    if (owner.hulieYuRecipientsRoundNo !== rn) {
        owner.hulieYuRecipientsRoundNo = rn
        owner.hulieYuRecipientsRound = []
    }
    owner.hulieYuRecipientsRound = owner.hulieYuRecipientsRound ?? []
    const idx = indexOfGeneral(state, recipient)
    if (!owner.hulieYuRecipientsRound.includes(idx)) owner.hulieYuRecipientsRound.push(idx)
    recipient.hulieYuReceivedRound = rn
}

/** 每轮开始：传舆交给一名角色一张牌，称为“舆” */
export function triggerHulieChuanyuRoundStart(state: GameState): void {
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, HULIE_CHUANYU)) continue
        if (owner.hand.length === 0) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: ASK_CHUANYU_START, skillName: '传舆',
                description: '可将一张手牌交给一名角色，称为“舆”',
                options: [
                    { action: 'confirm', label: '交给一张牌为“舆”' },
                    { action: 'decline', label: '不发动' },
                ],
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【传舆】`)
    }
}

/** 每轮结束：弃置所有“舆”，可令本轮获得过“舆”的角色依次视为对一名角色使用【杀】 */
export function triggerHulieChuanyuRoundEnd(state: GameState): void {
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, HULIE_CHUANYU)) continue
        const rn = roundNoOf(state)
        const recipients = owner.hulieYuRecipientsRoundNo === rn ? [...(owner.hulieYuRecipientsRound ?? [])] : []
        // 弃置所有“舆”
        for (const g of state.generals) {
            for (let i = g.hand.length - 1; i >= 0; i--) {
                const c = g.hand[i] as unknown as { __hulieYu?: boolean }
                if (!c.__hulieYu) continue
                const [card] = g.hand.splice(i, 1)
                discardCardsOf(state, g, [card])
                addLog(state, `【传舆】弃置“舆”${cardFullName(card)}`)
            }
            for (const slot of Object.values(EquipSlot)) {
                const eq = g.equip[slot] as unknown as { __hulieYu?: boolean } | undefined
                if (eq?.__hulieYu) clearEquipSlot(state, g, slot)
            }
        }
        owner.hulieYuRecipientsRound = []
        owner.hulieYuRecipientsRoundNo = rn
        if (recipients.length === 0) continue
        const cands = state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive).map(({ i }) => i)
        if (cands.length === 0) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: ASK_CHUANYU_END, skillName: '传舆',
                description: `本轮获得过“舆”的角色依次视为对一名角色使用【杀】（不限距离）`,
                options: [
                    { action: 'confirm', label: '指定一名角色' },
                    { action: 'decline', label: '不发动' },
                ],
                hulie_chuanyu_recipients: recipients,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【传舆】`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_CHUANYU_START, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (String((data as { action?: string }).action ?? '') !== 'confirm') return
    if (general.hand.length === 0) return
    askPickCard(state, general, ASK_CHUANYU_PICK, '传舆', '选择一张牌称为“舆”交给一名角色', {
        count: 1, mode: 'hulie_chuanyu_pick',
        candidateCardIds: general.hand.map(c => c.id),
        extra: { hulie_chuanyu_stage: 'start' },
        immediate: true,
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_CHUANYU_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : [])
    const card = ids[0] ? general.hand.find(c => c.id === ids[0]) : undefined
    if (!card) return { error: '请选择一张手牌' }
    state.pendingResponseQueue.shift()
    const cands = state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive).map(({ i }) => i)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_CHUANYU_TARGET, skillName: '传舆',
            description: '选择一名角色，交给其这张牌作为“舆”',
            candidateIndices: cands,
            hulie_chuanyu_cardId: card.id,
            hulie_chuanyu_stage: ctx.hulie_chuanyu_stage ?? 'start',
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_CHUANYU_TARGET, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    if (!target?.alive) return { error: '请选择一名角色' }
    state.pendingResponseQueue.shift()
    const cardId = String(ctx.hulie_chuanyu_cardId ?? '')
    if ((ctx.hulie_chuanyu_stage as string) === 'move') {
        const di = state.discard.findIndex(c => c.id === cardId)
        if (di < 0) { addLog(state, '【传舆】“舆”已不在弃牌堆'); return }
        const [card] = state.discard.splice(di, 1)
        ;(card as unknown as { __hulieYu?: boolean }).__hulieYu = true
        target.hand.push(card)
        noteYuReceived(state, general, target)
        addLog(state, `【${getGeneralName(general)}】【传舆】将“舆”${cardFullName(card)}交给【${getGeneralName(target)}】`)
        return
    }
    const card = moveHandCard(state, general, target, cardId)
    if (!card) return
    ;(card as unknown as { __hulieYu?: boolean }).__hulieYu = true
    noteYuReceived(state, general, target)
    addLog(state, `【${getGeneralName(general)}】【传舆】将${cardFullName(card)}交给【${getGeneralName(target)}】，称为“舆”`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_CHUANYU_MOVE, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (String((data as { action?: string }).action ?? '') !== 'confirm') return
    const cardId = String(ctx.hulie_chuanyu_cardId ?? '')
    if (!state.discard.some(c => c.id === cardId)) return
    const rn = roundNoOf(state)
    const cands = state.generals.map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g.hulieYuReceivedRound !== rn)
        .map(({ i }) => i)
    if (cands.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_CHUANYU_TARGET, skillName: '传舆',
            description: '将“舆”交给本轮未获得过“舆”的一名角色',
            candidateIndices: cands,
            hulie_chuanyu_cardId: cardId,
            hulie_chuanyu_stage: 'move',
        },
    })
}) as ResponseHandler)

/** “舆”因使用进入弃牌堆：用牌时先挂到队尾，结算后若已在弃牌堆则询问传递 */
registerCardUseInterceptHook((state, _user, card) => {
    const mark = card as unknown as { __hulieYu?: boolean }
    if (!mark.__hulieYu) return false
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, HULIE_CHUANYU)) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: ASK_CHUANYU_MOVE, skillName: '传舆',
                description: `“舆”${cardFullName(card)}因使用进入弃牌堆：可将其交给本轮未获得过“舆”的一名角色`,
                options: [
                    { action: 'confirm', label: '交给一名角色' },
                    { action: 'decline', label: '不发动' },
                ],
                hulie_chuanyu_cardId: card.id,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【传舆】`)
    }
    return false
})

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_CHUANYU_END, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (String((data as { action?: string }).action ?? '') !== 'confirm') return
    const recipients = (ctx.hulie_chuanyu_recipients as number[] | undefined) ?? []
    const cands = state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive).map(({ i }) => i)
    if (cands.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_CHUANYU_END_TARGET, skillName: '传舆',
            description: '指定一名角色，令本轮获得过“舆”的角色依次视为对其使用【杀】',
            candidateIndices: cands,
            hulie_chuanyu_recipients: recipients,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_CHUANYU_END_TARGET, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const target = tIdx === undefined ? undefined : state.generals[tIdx]
    if (!target?.alive) return { error: '请指定一名角色' }
    state.pendingResponseQueue.shift()
    const recipients = (ctx.hulie_chuanyu_recipients as number[] | undefined) ?? []
    addLog(state, `【${getGeneralName(general)}】【传舆】指定【${getGeneralName(target)}】为目标`)
    for (const rIdx of recipients) {
        const src = state.generals[rIdx]
        if (!src?.alive || src === target) continue
        const res = engineDeps().useVirtualSlash(state, src, tIdx, { label: '【传舆】', noRange: true })
        if (res && 'error' in res) addLog(state, `【传舆】${res.error}`)
    }
}) as ResponseHandler)

/** 其他角色的出牌阶段开始时：若其手牌数为全场最多，胡烈可交出其所有手牌 */
export function maybeHulieYitouActionStart(state: GameState, active: GeneralInstance): void {
    if (!active?.alive) return
    const alive = state.generals.filter(g => g.alive)
    const maxHand = Math.max(...alive.map(g => g.hand.length))
    if (active.hand.length < maxHand) return
    for (const owner of state.generals) {
        if (!owner.alive || owner === active || !hasSkill(owner, HULIE_YITOU)) continue
        if (owner.hand.length === 0) continue
        if (state.pendingResponseQueue.some(p => (p.context as Record<string, unknown>)?.skillId === HULIE_YITOU)) continue
        askSkill(state, owner, HULIE_YITOU, '倚投',
            `【${getGeneralName(active)}】手牌数为全场最多：可将所有手牌交给其，直到本回合结束，其造成伤害后你摸一张牌`)
        addLog(state, `【${getGeneralName(owner)}】可发动【倚投】（目标：【${getGeneralName(active)}】）`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, HULIE_YITOU, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (String((data as { action?: string }).action ?? '') === 'decline') return
    const active = getActiveGeneral(state)
    if (!active?.alive || general.hand.length === 0) return
    const cards = general.hand.splice(0, general.hand.length)
    active.hand.push(...cards)
    active.hulieYitouOwner = indexOfGeneral(state, general)
    active.hulieYitouTurn = state.turnSerial ?? 0
    addLog(state, `【${getGeneralName(general)}】【倚投】将所有手牌交给【${getGeneralName(active)}】`)
}) as ResponseHandler)

/** 倚投：获得手牌的角色造成伤害后，胡烈摸一张牌 */
registerDamageAftershock('afterDamage', 520, (ctx) => {
    const { state, attacker, amount } = ctx
    if (!attacker?.alive || amount <= 0) return
    const ownerIdx = attacker.hulieYitouOwner
    if (ownerIdx === undefined || attacker.hulieYitouTurn !== (state.turnSerial ?? 0)) return
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    const n = drawCardsTo(state, owner, 1)
    addLog(state, `【${getGeneralName(owner)}】【倚投】：【${getGeneralName(attacker)}】造成伤害，摸${n}张牌`)
})

// ═════════════════════════════════════════════════════════════
// 徐妏：赋绘 / 摹画
// ═════════════════════════════════════════════════════════════

const ASK_FUHUI_PICK = 'xuwen_fuhui_pick'
const ASK_FUHUI_CATEGORY = 'xuwen_fuhui_category'
const ASK_FUHUI_NAME = 'xuwen_fuhui_name'
const ASK_FUHUI_TARGET = 'xuwen_fuhui_target'
const ASK_FUHUI_DRAW = 'xuwen_fuhui_draw'

const FUHUI_BASIC_NAMES: Array<{ name: string; label: string }> = [
    { name: BasicCardName.ATTACK, label: '【杀】' },
    { name: BasicCardName.FIRE_SLASH, label: '火【杀】' },
    { name: BasicCardName.THUNDER_SLASH, label: '雷【杀】' },
    { name: BasicCardName.PEACH, label: '【桃】' },
    { name: BasicCardName.WINE, label: '【酒】' },
]
const FUHUI_TRICK_NAMES: Array<{ name: string; label: string }> = [
    { name: TrickCardName.DRAW_TWO, label: '【无中生有】' },
    { name: TrickCardName.DISMANTLE, label: '【过河拆桥】' },
    { name: TrickCardName.STEAL, label: '【顺手牵羊】' },
    { name: TrickCardName.DUEL, label: '【决斗】' },
    { name: TrickCardName.BARBARIANS, label: '【南蛮入侵】' },
    { name: TrickCardName.ARROWS, label: '【万箭齐发】' },
    { name: TrickCardName.PEACH_GARDEN, label: '【桃园结义】' },
    { name: TrickCardName.HARVEST, label: '【五谷丰登】' },
    { name: TrickCardName.BORROW_SWORD, label: '【借刀】' },
    { name: TrickCardName.FIRE_ATTACK, label: '【火攻】' },
    { name: TrickCardName.IRON_CHAIN, label: '【铁索连环】' },
]

function fuhuiOptions(cat: 'basic' | 'trick'): Array<{ action: string; label: string }> {
    return (cat === 'trick' ? FUHUI_TRICK_NAMES : FUHUI_BASIC_NAMES)
        .map(x => ({ action: x.name, label: x.label }))
}

function fuhuiCategoryOfName(name: string): 'basic' | 'trick' {
    return FUHUI_BASIC_NAMES.some(x => x.name === name) ? 'basic' : 'trick'
}

const runFuhui: SkillHandler = (state, general) => {
    if (!hasSkill(general, XUWEN_FUHUI)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '【赋绘】只能在你的出牌阶段发动' }
    }
    if (general.hand.length < 2) return { error: '【赋绘】：至少需要两张手牌' }
    {
        const curTurn = state.turnSerial ?? 0
        const usedNames = general.xuwenFuhuiTurn === curTurn ? (general.xuwenFuhuiNames ?? []) : []
        const anyBasic = FUHUI_BASIC_NAMES.some(x => !usedNames.includes(x.name))
        const anyTrick = FUHUI_TRICK_NAMES.some(x => !usedNames.includes(x.name))
        if (!anyBasic && !anyTrick) return { error: '【赋绘】：本回合所有牌名均已使用过' }
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_FUHUI_PICK, skillName: '赋绘',
            description: '选择两张手牌，将这两张手牌当作任意一张基本牌或普通锦囊牌使用',
            count: 2, mode: 'xuwen_fuhui_pick',
            candidateCardIds: general.hand.map(c => c.id),
            xuwen_fuhui_cardIds: [],
        },
    })
    addLog(state, `【${getGeneralName(general)}】发动【赋绘】`)
    return undefined
}
registerSkillHandler(XUWEN_FUHUI, runFuhui)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_FUHUI_PICK, ((state, general, _pending, data) => {
    const ids = ((data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : []))
        .filter((id, i, arr) => arr.indexOf(id) === i)
    const rows = ids.map(id => general.hand.find(c => c.id === id)).filter((c): c is Card => !!c)
    if (rows.length !== 2) return { error: '请选择两张手牌' }
    state.pendingResponseQueue.shift()
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_FUHUI_CATEGORY, skillName: '赋绘',
            description: '选择转化的牌类别：基本牌或普通锦囊牌',
            options: (() => {
                const t = state.turnSerial ?? 0
                const used = general.xuwenFuhuiTurn === t ? (general.xuwenFuhuiNames ?? []) : []
                const opts: Array<{ action: string; label: string }> = []
                if (FUHUI_BASIC_NAMES.some(x => !used.includes(x.name))) opts.push({ action: 'basic', label: '基本牌' })
                if (FUHUI_TRICK_NAMES.some(x => !used.includes(x.name))) opts.push({ action: 'trick', label: '普通锦囊牌' })
                return opts
            })(),
            xuwen_fuhui_cardIds: rows.map(c => c.id),
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_FUHUI_CATEGORY, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const action = String((data as { action?: string }).action ?? '')
    if (action !== 'basic' && action !== 'trick') return { error: '请选择牌类别' }
    state.pendingResponseQueue.shift()
    const turn = state.turnSerial ?? 0
    if (general.xuwenFuhuiTurn !== turn) {
        general.xuwenFuhuiTurn = turn
        general.xuwenFuhuiNames = []
        general.xuwenFuhuiPairs = []
    }
    const avail = fuhuiOptions(action).filter(o => !(general.xuwenFuhuiNames ?? []).includes(o.action))
    if (avail.length === 0) return { error: '本回合此类牌名均已发动过' }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_FUHUI_NAME, skillName: '赋绘',
            description: '选择转化成的牌名（每种牌名每回合限一次）',
            options: avail,
            xuwen_fuhui_cardIds: (ctx.xuwen_fuhui_cardIds as string[] | undefined) ?? [],
        },
    })
}) as ResponseHandler)

function beginFuhuiName(state: GameState, general: GeneralInstance, name: string, cardIds: string[]): void {
    const pairKey = (() => {
        const cs = cardIds.map(id => general.hand.find(c => c.id === id)?.suit ?? '').sort().join('-')
        return cs
    })()
    const turn = state.turnSerial ?? 0
    if (general.xuwenFuhuiTurn !== turn) {
        general.xuwenFuhuiTurn = turn
        general.xuwenFuhuiNames = []
        general.xuwenFuhuiPairs = []
    }
    const pairNew = !(general.xuwenFuhuiPairs ?? []).includes(pairKey)
    const cat = fuhuiCategoryOfName(name)
    if (cat === 'basic' && isSlashName(name)) {
        const cands = engineDeps().slashTargetIndices(state, general)
        if (cands.length === 0) { addLog(state, '【赋绘】没有合法的【杀】目标'); return }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: ASK_FUHUI_TARGET, skillName: '赋绘',
                description: `选择${name === 'attack' ? '【杀】' : name === 'fire_slash' ? '火【杀】' : '雷【杀】'}的目标`,
                candidateIndices: cands,
                xuwen_fuhui_name: name,
                xuwen_fuhui_cardIds: cardIds,
                xuwen_fuhui_pairNew: pairNew,
            },
        })
        return
    }
    if (cat === 'basic') {
        finishFuhui(state, general, name, cardIds, -1, pairNew)
        return
    }
    const trickName = name as TrickCardName
    const cands = engineDeps().trickTargetIndices(state, general, trickName)
    if (cands.length === 0) {
        finishFuhui(state, general, name, cardIds, -1, pairNew)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: ASK_FUHUI_TARGET, skillName: '赋绘',
            description: '选择锦囊牌的目标',
            candidateIndices: cands,
            xuwen_fuhui_name: name,
            xuwen_fuhui_cardIds: cardIds,
            xuwen_fuhui_pairNew: pairNew,
        },
    })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_FUHUI_NAME, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const name = String((data as { action?: string }).action ?? '')
    if (!name) return { error: '请选择牌名' }
    state.pendingResponseQueue.shift()
    const cardIds = (ctx.xuwen_fuhui_cardIds as string[] | undefined) ?? []
    if (cardIds.length !== 2) return
    beginFuhuiName(state, general, name, cardIds)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, ASK_FUHUI_TARGET, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const tIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const name = String(ctx.xuwen_fuhui_name ?? '')
    const cardIds = (ctx.xuwen_fuhui_cardIds as string[] | undefined) ?? []
    if (!name || cardIds.length !== 2) { state.pendingResponseQueue.shift(); return }
    if (tIdx === undefined || !state.generals[tIdx]?.alive) return { error: '请选择目标' }
    state.pendingResponseQueue.shift()
    finishFuhui(state, general, name, cardIds, tIdx, !!ctx.xuwen_fuhui_pairNew)
}) as ResponseHandler)

function finishFuhui(
    state: GameState,
    general: GeneralInstance,
    name: string,
    cardIds: string[],
    targetIdx: number,
    pairNew: boolean,
): void {
    const turn = state.turnSerial ?? 0
    if (general.xuwenFuhuiTurn !== turn) {
        general.xuwenFuhuiTurn = turn
        general.xuwenFuhuiNames = []
        general.xuwenFuhuiPairs = []
    }
    if ((general.xuwenFuhuiNames ?? []).includes(name)) {
        addLog(state, `【赋绘】本回合已使用过此牌名`)
        return
    }
    const rows = cardIds.map(id => general.hand.find(c => c.id === id)).filter((c): c is Card => !!c)
    if (rows.length !== 2) return
    const pairKey = rows.map(c => c.suit).sort().join('-')
    const pairNewNow = !(general.xuwenFuhuiPairs ?? []).includes(pairKey)
    const cat = fuhuiCategoryOfName(name)
    // 记录以本次实际使用的花色组合为准
    general.xuwenFuhuiNames = [...(general.xuwenFuhuiNames ?? []), name]
    if (pairNewNow) general.xuwenFuhuiPairs = [...(general.xuwenFuhuiPairs ?? []), pairKey]
    const suit = rows[0].suit
    const value = rows[0].value ?? 1
    for (const c of rows) {
        const pos = general.hand.findIndex(h => h.id === c.id)
        if (pos >= 0) discardCardsOf(state, general, [general.hand.splice(pos, 1)[0]])
    }
    const virtualCard = {
        id: `xuwen_fuhui_${turn}_${name}_${rows[0].id}`,
        name: cat === 'basic' ? (name as BasicCardName) : (name as TrickCardName),
        category: cat === 'basic' ? CardCategory.BASIC : CardCategory.TRICK,
        trickType: cat === 'trick' ? TrickType.INSTANT : undefined,
        suit,
        value,
        virtual: true,
    } as unknown as Card
    general.hand.push(virtualCard)
    const virtualIdx = general.hand.length - 1
    const targets = targetIdx >= 0 && state.generals[targetIdx]?.alive
        ? [state.generals[targetIdx]]
        : (cat === 'basic' && (name === BasicCardName.PEACH || name === BasicCardName.WINE) ? [general] : [])
    const res = engineDeps().dispatchCardUse(state, general, virtualCard, virtualIdx, targets)
    if (res && 'error' in res) {
        addLog(state, `【赋绘】${res.error}`)
        const vi = general.hand.findIndex(c => c.id === virtualCard.id)
        if (vi >= 0) general.hand.splice(vi, 1)
        general.xuwenFuhuiNames = (general.xuwenFuhuiNames ?? []).filter(x => x !== name)
        return
    }
    addLog(state, `【${getGeneralName(general)}】【赋绘】将两张手牌当作${cat === 'basic' ? '基本牌' : '普通锦囊牌'}使用`)
    if (pairNewNow) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: ASK_FUHUI_DRAW, skillName: '赋绘',
                description: '两张手牌的花色组合为本回合首次，可摸一张牌',
                options: [
                    { action: 'confirm', label: '摸一张牌' },
                    { action: 'decline', label: '不摸' },
                ],
            },
        })
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_FUHUI_DRAW, ((state, general, _pending, data) => {
    state.pendingResponseQueue.shift()
    if (String((data as { action?: string }).action ?? '') !== 'confirm') return
    const n = drawCardsTo(state, general, 1)
    addLog(state, `【${getGeneralName(general)}】【赋绘】花色组合为本回合首次，摸${n}张牌`)
}) as ResponseHandler)

// ── 摹画 ──
const ASK_MOHUA = 'xuwen_mohua_ask'

/** 记录其他角色出牌阶段使用的基本牌 / 普通锦囊牌 */
registerCardUseInterceptHook((state, user, card, _cardIdx, targets) => {
    if (state.turnPhase !== TurnPhase.ACTION) return false
    const active = getActiveGeneral(state)
    if (!active || user !== active) return false
    if (card.category !== CardCategory.BASIC && !(card.category === CardCategory.TRICK && card.trickType !== TrickType.DELAYED)) return false
    const mark = card as unknown as { __xuwenMohuaTurn?: number }
    const turn = state.turnSerial ?? 0
    if (mark.__xuwenMohuaTurn === turn) return false
    mark.__xuwenMohuaTurn = turn
    if (user.xuwenMohuaTurn !== turn) {
        user.xuwenMohuaTurn = turn
        user.xuwenMohuaCards = []
    }
    const targetsIdx = targets.map(t => indexOfGeneral(state, t))
    user.xuwenMohuaCards = [...(user.xuwenMohuaCards ?? []), {
        name: String(card.name),
        suit: String(card.suit),
        value: card.value ?? 1,
        targets: targetsIdx,
        category: String(card.category),
    }]
    return false
})

/** 其他角色回合结束时：摹画 */
export function maybeXuwenMohuaTurnEnd(state: GameState, ending: GeneralInstance): void {
    if (!ending) return
    const endingIdx = indexOfGeneral(state, ending)
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, XUWEN_MOHUA)) continue
        if (ending === owner) continue
        if (owner.xuwenMohuaRound === currentRound(state)) continue
        const cards = (ending.xuwenMohuaCards ?? []).filter(() => ending.xuwenMohuaTurn === (state.turnSerial ?? 0))
        if (cards.length === 0) continue
        askSkill(state, owner, XUWEN_MOHUA, '摹画',
            `【${getGeneralName(ending)}】出牌阶段使用过${cards.length}张基本牌/普通锦囊：可依序视为其使用相同牌名的牌`,
            { xuwen_mohua_actor: endingIdx, xuwen_mohua_cards: cards })
        addLog(state, `【${getGeneralName(owner)}】可发动【摹画】（目标：【${getGeneralName(ending)}】）`)
    }
}

function performMohua(state: GameState, owner: GeneralInstance, actor: GeneralInstance, rec: {
    name: string; suit: string; value: number; targets: number[]; category: string
}): void {
    if (!actor.alive) return
    const aliveTargets = rec.targets.filter(i => state.generals[i]?.alive)
    if (isSlashName(rec.name)) {
        let targetIdx = aliveTargets.find(i => state.generals[i] !== actor)
        if (targetIdx === undefined) {
            targetIdx = state.generals.findIndex((g, i) => g.alive && g !== actor && i >= 0)
        }
        if (targetIdx === undefined || targetIdx < 0) return
        const res = engineDeps().useVirtualSlash(state, actor, targetIdx, { label: '【摹画】', noRange: true, noLimit: true })
        if (res && 'error' in res) { addLog(state, `【摹画】${res.error}`); return }
        if (aliveTargets.includes(targetIdx)) {
            const n = drawCardsTo(state, owner, 1)
            addLog(state, `【${getGeneralName(owner)}】【摹画】目标相同，摸${n}张牌`)
        }
        return
    }
    if (rec.category === String(CardCategory.BASIC)) {
        if (rec.name === String(BasicCardName.PEACH)) {
            if (actor.hp < actor.maxHp) recoverHp(state, actor, 1)
            const n = drawCardsTo(state, owner, 1)
            addLog(state, `【${getGeneralName(owner)}】【摹画】视为【${getGeneralName(actor)}】使用【桃】，摸${n}张牌`)
        }
        return
    }
    const name = rec.name as TrickCardName
    if (name === TrickCardName.DRAW_TWO || name === TrickCardName.PEACH_GARDEN
        || name === TrickCardName.HARVEST || name === TrickCardName.BARBARIANS
        || name === TrickCardName.ARROWS) {
        engineDeps().executeVirtualTrick(state, actor, name, rec.suit as CardSuit, rec.value, [], false)
        if (aliveTargets.length > 0) {
            const n = drawCardsTo(state, owner, aliveTargets.length)
            addLog(state, `【${getGeneralName(owner)}】【摹画】目标相同，摸${n}张牌`)
        }
        return
    }
    if (aliveTargets.length === 0) return
    engineDeps().executeVirtualTrick(state, actor, name, rec.suit as CardSuit, rec.value, [aliveTargets[0]], false)
    const n = drawCardsTo(state, owner, 1)
    addLog(state, `【${getGeneralName(owner)}】【摹画】目标相同，摸${n}张牌`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, XUWEN_MOHUA, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (String((data as { action?: string }).action ?? '') === 'decline') return
    if (!general.alive || !hasSkill(general, XUWEN_MOHUA)) return
    if (general.xuwenMohuaRound === currentRound(state)) return
    const actor = state.generals[Number(ctx.xuwen_mohua_actor ?? -1)]
    if (!actor) return
    general.xuwenMohuaRound = currentRound(state)
    const cards = (ctx.xuwen_mohua_cards as Array<{ name: string; suit: string; value: number; targets: number[]; category: string }> | undefined) ?? []
    addLog(state, `【${getGeneralName(general)}】发动【摹画】`)
    for (const rec of cards) {
        if (!actor.alive || !general.alive) break
        performMohua(state, general, actor, rec)
    }
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// SP文聘：庇部 / 金汤
// ═════════════════════════════════════════════════════════════

const ASK_BIBU_CONFIRM = 'wenpin_sp_bibu_confirm'
const ASK_BIBU_PICK = 'wenpin_sp_bibu_pick'

registerCardUseInterceptHook((state, user, card, cardIdx, targets) => {
    const mark = card as unknown as { __wenpinSpBibu?: boolean }
    if (mark.__wenpinSpBibu) return false
    if (!isSlashOrNormalTrick(card)) return false
    if (targets.length !== 1) return false
    const target = targets[0]
    if (!target?.alive) return false
    const turn = state.turnSerial ?? 0
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, WENPIN_BIBU)) continue
        if (owner === user || owner === target) continue
        if (!isWithinDistanceOne(state, owner, target)) continue
        if (owner.wenpinSpBibuTurn !== turn) {
            owner.wenpinSpBibuTurn = turn
            owner.wenpinSpBibuTargets = []
        }
        const targetIdx = indexOfGeneral(state, target)
        if (owner.wenpinSpBibuTargets?.includes(targetIdx)) continue
        const cands = [...owner.hand.map(c => c.id), ...equipCardIds(owner)]
        if (cands.length === 0) continue
        owner.wenpinSpBibuTargets = [...(owner.wenpinSpBibuTargets ?? []), targetIdx]
        mark.__wenpinSpBibu = true
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, owner),
            context: {
                skillId: ASK_BIBU_CONFIRM, skillName: '庇部',
                description: `【${getGeneralName(user)}】使用${cardFullName(card)}指定【${getGeneralName(target)}】：可弃置一张牌，将此牌目标改为你`,
                options: [
                    { action: 'confirm', label: '弃置一张牌，改为以你为目标' },
                    { action: 'decline', label: '不发动' },
                ],
                wenpin_sp_bibu_cardId: card.id,
                wenpin_sp_bibu_cardIdx: cardIdx,
                wenpin_sp_bibu_user: indexOfGeneral(state, user),
                wenpin_sp_bibu_target: targetIdx,
            },
        })
        addLog(state, `【${getGeneralName(owner)}】可发动【庇部】`)
        return true
    }
    return false
})

function resumeBibuUse(
    state: GameState,
    pendingCtxObj: Record<string, any>,
    newTargetIndex?: number,
): void {
    const user = state.generals[Number(pendingCtxObj.wenpin_sp_bibu_user ?? -1)]
    const cardId = String(pendingCtxObj.wenpin_sp_bibu_cardId ?? '')
    const origTargetIdx = Number(pendingCtxObj.wenpin_sp_bibu_target ?? -1)
    if (!user) return
    let idx = user.hand.findIndex(c => c.id === cardId)
    let card: Card | undefined = idx >= 0 ? user.hand[idx] : state.discard.find(c => c.id === cardId)
    if (!card) return
    if (idx < 0) idx = Number(pendingCtxObj.wenpin_sp_bibu_cardIdx ?? -1)
    const finalIdx = newTargetIndex ?? origTargetIdx
    const finalTarget = state.generals[finalIdx]
    if (!finalTarget?.alive) return
    ;(card as unknown as { __wenpinSpBibu?: boolean }).__wenpinSpBibu = true
    engineDeps().dispatchCardUse(state, user, card, idx, [finalTarget])
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, ASK_BIBU_CONFIRM, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const confirm = String((data as { action?: string }).action ?? '') === 'confirm'
    if (!confirm) {
        resumeBibuUse(state, ctx as unknown as Record<string, any>)
        return
    }
    const cands = [...general.hand.map(c => c.id), ...equipCardIds(general)]
    if (cands.length === 0) {
        resumeBibuUse(state, ctx as unknown as Record<string, any>)
        return
    }
    askPickCard(state, general, ASK_BIBU_PICK, '庇部', '弃置一张牌，将此牌目标改为你', {
        count: 1,
        mode: 'wenpin_sp_bibu',
        candidateCardIds: cands,
        extra: {
            wenpin_sp_bibu_cardId: ctx.wenpin_sp_bibu_cardId,
            wenpin_sp_bibu_cardIdx: ctx.wenpin_sp_bibu_cardIdx,
            wenpin_sp_bibu_user: ctx.wenpin_sp_bibu_user,
            wenpin_sp_bibu_target: ctx.wenpin_sp_bibu_target,
        },
        immediate: true,
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, ASK_BIBU_PICK, ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [String(data.cardId)] : [])
    const id = ids[0]
    let discarded: Card | undefined
    if (id) {
        const hi = general.hand.findIndex(c => c.id === id)
        if (hi >= 0) {
            discarded = general.hand.splice(hi, 1)[0]
            discardCardsOf(state, general, [discarded])
        } else {
            for (const slot of Object.values(EquipSlot)) {
                if (general.equip[slot]?.id !== id) continue
                discarded = clearEquipSlot(state, general, slot)
                if (discarded) discardCardsOf(state, general, [discarded])
                break
            }
        }
    }
    if (discarded) {
        addLog(state, `【${getGeneralName(general)}】【庇部】弃置${cardFullName(discarded)}，将此牌目标改为自己`)
        resumeBibuUse(state, ctx as unknown as Record<string, any>, indexOfGeneral(state, general))
    } else {
        addLog(state, `【${getGeneralName(general)}】【庇部】未选择可弃置的牌`)
        resumeBibuUse(state, ctx as unknown as Record<string, any>)
    }
}) as ResponseHandler)

/** 记录本回合受到过伤害的角色（金汤①判定用） */
registerDamageAftershock('afterDamageAny', 2, (ctx) => {
    if (ctx.amount > 0 && ctx.target) ctx.target.lastDamagedTurn = ctx.state.turnSerial ?? 0
})

/** 金汤：一名角色的回合结束时，每达成一项摸一张牌 */
export function maybeWenpinSpJintangTurnEnd(state: GameState, _ending: GeneralInstance): void {
    const turn = state.turnSerial ?? 0
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, WENPIN_JINTANG)) continue
        if (owner.wenpinSpJintangTurn === turn) continue
        owner.wenpinSpJintangTurn = turn
        const ownerIdx = indexOfGeneral(state, owner)
        const noOtherDamaged = state.generals.every((g, i) =>
            i === ownerIdx || !g.alive ? true : g.lastDamagedTurn !== turn)
        const handEnough = owner.hand.length >= owner.hp
        let count = 0
        if (noOtherDamaged) count++
        if (handEnough) count++
        if (count <= 0) continue
        const n = drawCardsTo(state, owner, count)
        addLog(state, `【${getGeneralName(owner)}】【金汤】达成${count}项（${noOtherDamaged ? '本回合没有其他角色受到伤害；' : ''}${handEnough ? '手牌数不小于体力值' : ''}），摸${n}张牌`)
    }
}



