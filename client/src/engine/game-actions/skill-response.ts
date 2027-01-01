import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能响应：各武将技能自己的响应与后续结算。
 * 依赖下层模块，不反向引用 index.ts。
 */

import { GameState, GeneralInstance, Card, ResponseType, PendingResponse, TrickCardName, CardSuit, IntentUseCard, IntentRespond, TurnPhase } from 'sgsoffline-shared'
import { addLog, getAttackRange, isSlashLikeCard } from '../game-state'
import '../deck'
import { cardFullName, suitSymbol } from '../card-utils'
import '../card-name-length'
import { getGeneralName } from '../generals'
import '../position-score'
import '../ai-memory'
import '../public-events'
import '../rng'
import '../skill-limit'
import '../combat-stats'
import '../general-metrics'
import { registerSkillResponse, ResponseHandler } from '../skill-registry'
import '../skill-state'
import { pendingCtx } from '../pending-context'
import '../legal-actions'
import './pindian'
import '../transient-marks'
import type { DamageOpts } from '../damage-opts'
import '../negate'
import '../rule-hooks'
import { finishTurn, beginExtraActionPhase } from '../turn-manager'
import { KINGDOM_NAMES, detachCardFromHandOrEquip, hasSkill, indexOfGeneral, kingdomOf, wenkanNoLimit , hasWushuangSkill } from './base'
import { dealDamage, drawForGeneral, handleDeath, removeCardFromHandOrEquip } from './damage'
import './damage'
import './damage'
import './dying'
import './expansion-cards'
import './duel-response'
import './judge'
import './dodge-response'
import './auto-execute'
import { handleUseCardImpl } from './card-use'
import './skill-packs-load'
import '../turn-phase-flow'
// 侧效应导入：SP蒋干的「对辩」把拦截钩子挂到 dealDamage 上
// 侧效应导入：卞玥的「庇族」主动技与「无胁」回合结束询问
// 侧效应导入：SP刘备「乘变」的响应处理与延时拼点扣置监听
import './delayed-pindian-start'
import './target-registry'
import './responses'
// 选项类技能的第二阶段处理器在 ./options；依赖由这个模块注入，保持 index → options 单向
import './options'
import './responses/card-advantage'
import './responses/control'
import { askPickCard } from './responses/shared'
import './shefu'
import './responses/slash'
import './responses/support'
import './respond-simple'
import './respond-confirm'
// 爬塔模式专属锦囊的响应处理器：注册表是模块级副作用，import 即生效
import './respond-batch'
import {
    bizhengNextDiscard, lanjiangAskNext, lanjiangDrawStep, pushWenkanChoice,
    resumeAfterActionEnd, resumeAfterBizheng, resumeJueTuDiscardPhase, scheduleLisuKuizhuResume,
} from './skill-asks'
import {
    advanceTurnGuarded, maybeShize,
} from './skill-core'
import {
    calcKillDamage, resumeAfterJieXuanhuo, useVirtualDuel,
} from './respond'
import {
    isCardUsableAsAttack, noteSlashTargetResolved, queueNextTongxieSlash, slashDamageOpts,
    useVirtualSlash,
} from './card-play'
import { kongchengBlocksTarget } from '../target-predicates'


/** 覆火②（界庞统）：造成伤害时可改为等量火焰伤害 */
export const respondPangtongFuhuoConvert: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const fuhuoAttacker = state.generals[(ctx.pangtong_jie_fuhuo_attackerIndex as number) ?? -1]
    const fuhuoTarget = state.generals[(ctx.pangtong_jie_fuhuo_targetIndex as number) ?? -1]
    const pangtong_jie_fuhuo_amount = (ctx.pangtong_jie_fuhuo_amount as number) ?? 1
    const pangtong_jie_fuhuo_cardId = ctx.pangtong_jie_fuhuo_cardId as string | undefined
    const pangtong_jie_fuhuo_opts = (ctx.pangtong_jie_fuhuo_opts as DamageOpts | undefined) ?? {}
    if (!fuhuoAttacker?.alive || !fuhuoTarget?.alive) return
    if (String(data.action ?? '') === 'confirm') {
        addLog(state, `【${getGeneralName(fuhuoAttacker)}】【覆火】将此伤害改为火焰伤害`)
        dealDamage(state, fuhuoAttacker, fuhuoTarget, pangtong_jie_fuhuo_amount, pangtong_jie_fuhuo_cardId,
            { ...pangtong_jie_fuhuo_opts, nature: 'fire' })
        return
    }
    dealDamage(state, fuhuoAttacker, fuhuoTarget, pangtong_jie_fuhuo_amount, pangtong_jie_fuhuo_cardId, pangtong_jie_fuhuo_opts)
}


/** 馈珠（李肃）：选定一名其他角色，将手牌摸至与其相同（至多五张），然后二选一 */
export function respondLisuKuizhuTarget(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const targetIdx = data.targetIndex
    const candidates = (ctx.candidateIndices as number[]) ?? []
    if (targetIdx === undefined || !candidates.includes(targetIdx)) {
        return { error: '请选择一名其他角色' }
    }
    const target = state.generals[targetIdx]
    state.pendingResponseQueue.shift()
    if (!target?.alive) {
        addLog(state, `【${getGeneralName(targetGeneral)}】【馈珠】目标已阵亡，取消发动`)
        scheduleLisuKuizhuResume(state, targetGeneral)
        return
    }
    const cap = Math.min(5, target.hand.length)
    const need = Math.max(0, cap - targetGeneral.hand.length)
    if (need > 0) {
        const drawn = drawForGeneral(state, targetGeneral, need)
        targetGeneral.hand.push(...drawn)
        addLog(state, `【${getGeneralName(targetGeneral)}】【馈珠】摸${drawn.length}张牌，手牌数补至${targetGeneral.hand.length}张（与【${getGeneralName(target)}】相同，至多五张）`)
    } else {
        addLog(state, `【${getGeneralName(targetGeneral)}】【馈珠】手牌数已不少于【${getGeneralName(target)}】（至多五张），不摸牌`)
    }
    const ownerIdx = state.generals.indexOf(targetGeneral)
    const victims = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== targetIdx
            && getAttackRange(target, g, state.generals).inRange)
        .map(({ idx }) => idx)
    const options: { action: string; label: string; disabled?: boolean; disabledReason?: string }[] = []
    options.push((targetGeneral.pearlMarks ?? 0) > 0
        ? { action: 'pearl', label: '移去1个“珠”' }
        : {
            action: 'pearl',
            label: '移去1个“珠”',
            disabled: true,
            disabledReason: '你没有“珠”标记，无法支付',
        })
    options.push(victims.length > 0
        ? { action: 'damage', label: `令【${getGeneralName(target)}】对其攻击范围内的一名角色造成1点伤害` }
        : {
            action: 'damage',
            label: `令【${getGeneralName(target)}】对其攻击范围内的一名角色造成1点伤害`,
            disabled: true,
            disabledReason: '其攻击范围内没有其他角色',
        })
    if (!options.some(o => !o.disabled)) {
        scheduleLisuKuizhuResume(state, targetGeneral)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: 'lisu_kuizhu_option',
            skillName: '馈珠',
            description: '选择一项：1.移去1个“珠”；2.令其对其攻击范围内的一名角色造成1点伤害',
            options,
            lisu_kuizhu_victimFrom: targetIdx,
            lisu_kuizhu_option_victims: victims,
            lisu_kuizhu_kuizhuOwnerIndex: ownerIdx,
        },
    })
    return
}


/** 馈珠：令目标对其攻击范围内的一名角色造成1点伤害 */
export function respondLisuKuizhuDamage(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const idx = data.targetIndex
    const candidates = (ctx.candidateIndices as number[]) ?? []
    if (idx === undefined || !candidates.includes(idx)) {
        return { error: '请选择一名攻击范围内的角色' }
    }
    const fromIdx = (ctx.lisu_kuizhu_victimFrom as number) ?? -1
    const from = state.generals[fromIdx]
    const victim = state.generals[idx]
    state.pendingResponseQueue.shift()
    if (from?.alive && victim?.alive) {
        addLog(state, `【${getGeneralName(targetGeneral)}】【馈珠】令【${getGeneralName(from)}】对【${getGeneralName(victim)}】造成1点伤害`)
        dealDamage(state, from, victim, 1)
    }
    scheduleLisuKuizhuResume(state, state.generals[(ctx.lisu_kuizhu_kuizhuOwnerIndex as number) ?? -1])
    return
}


/** 眩惑（界法正）：受牌角色可选的选项（视为使用【杀】/【决斗】，或交出所有手牌） */
function jieXuanhuoOptions(
    state: GameState,
    receiver: GeneralInstance,
    targetIdx: number,
): { action: string; label: string }[] {
    const options: { action: string; label: string }[] = []
    const target = state.generals[targetIdx]
    const noTarget = !target?.alive || (kongchengBlocksTarget(target))
    if (!noTarget && getAttackRange(receiver, target, state.generals).inRange) {
        options.push(
            { action: 'attack', label: `视为对【${getGeneralName(target)}】使用【杀】` },
            { action: 'fire_slash', label: `视为对【${getGeneralName(target)}】使用火【杀】` },
            { action: 'thunder_slash', label: `视为对【${getGeneralName(target)}】使用雷【杀】` },
        )
    }
    if (!noTarget) {
        options.push({ action: 'duel', label: `视为对【${getGeneralName(target)}】使用【决斗】` })
    }
    options.push({ action: 'giveAll', label: '将所有手牌交给法正' })
    return options
}


/** 眩惑（界法正）：选收牌角色 / 选另一名角色 */
export const respondJieXuanhuoTarget: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const chosenIdx = data.targetIndex as number | undefined
    const selfIdx = state.generals.indexOf(general)
    const skipAction = ctx.fazheng_jie_xuanhuo_skipAction === true
    const stage = ctx.fazheng_jie_xuanhuo_stage as string
    const chosen = chosenIdx !== undefined ? state.generals[chosenIdx] : undefined
    if (data.action === 'decline' || !chosen?.alive) {
        state.pendingResponseQueue.shift()
        resumeAfterJieXuanhuo(state, selfIdx, skipAction)
        return
    }
    state.pendingResponseQueue.shift()
    if (stage === 'give') {
        if (general.hand.length < 2) {
            resumeAfterJieXuanhuo(state, selfIdx, skipAction)
            return
        }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: selfIdx,
            context: {
                skillId: 'fazheng_jie_xuanhuo', skillName: '眩惑',
                description: `交给【${getGeneralName(chosen)}】两张手牌`,
                count: 2,
                minCount: 2,
                exactCount: true,
                mode: 'give',
                candidateCardIds: general.hand.map(c => c.id),
                fazheng_jie_xuanhuo_receiverIndex: chosenIdx!,
                fazheng_jie_xuanhuo_skipAction: skipAction,
            },
        })
        return
    }
    const receiver = state.generals[ctx.fazheng_jie_xuanhuo_receiverIndex as number]
    if (!receiver?.alive) {
        resumeAfterJieXuanhuo(state, selfIdx, skipAction)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(receiver),
        context: {
            skillId: 'fazheng_jie_xuanhuo_choice', skillName: '眩惑',
            description: `选择一项：视为对【${getGeneralName(chosen)}】使用【杀】或【决斗】，或将所有手牌交给【${getGeneralName(general)}】`,
            options: jieXuanhuoOptions(state, receiver, chosenIdx!),
            fazheng_jie_xuanhuo_userIndex: selfIdx,
            fazheng_jie_xuanhuo_receiverIndex: state.generals.indexOf(receiver),
            fazheng_jie_xuanhuo_slashTargetIndex: chosenIdx!,
            fazheng_jie_xuanhuo_skipAction: skipAction,
        },
    })
}


/** 明访①：展示一张手牌并记录（此牌在手牌中时受到的伤害+1） */
export function respondMingfangShow(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const ids = data.cardIds ?? (data.cardId ? [data.cardId] : [])
    if (ids.length === 0) return { error: '须展示一张手牌' }
    const shown = general.hand.find(c => c.id === ids[0])
    if (!shown) return { error: '手牌中没有此牌' }
    state.pendingResponseQueue.shift()
    const live = (general.mingfangCardIds ?? []).filter(id => general.hand.some(c => c.id === id))
    general.mingfangCardIds = [...new Set([...live, shown.id])]
    general.mingfangBy = ctx.jianggan_mou_mingfang_ownerIndex as number | undefined
    general.revealedCardIds = [...new Set([...(general.revealedCardIds ?? []), shown.id])]
    addLog(state, `【${getGeneralName(general)}】因【明访】展示${cardFullName(shown)}，此牌在其手牌中时其受到的伤害+1`)
}


export const respondDanyi: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action === 'decline') return
    const count = Math.max(1, Number(ctx.xizheng_danyi_drawCount ?? 1))
    const drawn = drawForGeneral(state, general, count)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】发动【耽意】，摸${drawn.length}张牌`)
}


// ── 文灿（郤正）：令至多两名体力值不同的其他角色依次选择弃两张异花色牌，
//    或令郤正本回合对其用牌无距离与次数限制
// 判定已下沉到 base.ts 的 wenkanNoLimit，出杀次数与 AI 报价共用一份。

function grantWenkan(state: GameState, owner: GeneralInstance, targetIdx: number): void {
    if (!owner.alive) return
    const target = state.generals[targetIdx]
    if (!target?.alive) return
    owner.wenkanTurn = state.turnSerial
    owner.wenkanTargets = [...new Set([...(owner.wenkanTargets ?? []), targetIdx])]
    addLog(state, `【${getGeneralName(owner)}】【文灿】：本回合对【${getGeneralName(target)}】使用牌无距离与次数限制`)
}


export const respondWenkanChoice: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const owner = state.generals[(ctx.xizheng_wenkan_ownerIndex as number) ?? -1]
    const queue = (ctx.xizheng_wenkan_queue as number[]) ?? []
    const done = Number(ctx.xizheng_wenkan_done ?? 0)
    const selfIdx = indexOfGeneral(state, general)
    const action = data.action as string | undefined
    if (action === 'discard' && owner) {
        const own = [
            ...general.hand.map(c => c.id),
            ...Object.values(general.equip).filter((c): c is Card => !!c).map(c => c.id),
        ]
        const suits = new Set([
            ...general.hand.map(c => c.suit),
            ...Object.values(general.equip).filter((c): c is Card => !!c).map(c => c.suit),
        ])
        if (suits.size >= 2) {
            askPickCard(state, general, 'xizheng_wenkan_discard', '文灿',
                '弃置两张花色不同的牌',
                {
                    count: 2, mode: 'discard', candidateCardIds: own,
                    extra: { xizheng_wenkan_ownerIndex: ctx.xizheng_wenkan_ownerIndex, xizheng_wenkan_queue: queue, xizheng_wenkan_done: done },
                })
            return
        }
    }
    if (owner) grantWenkan(state, owner, selfIdx)
    pushWenkanChoice(state, owner, queue, done + 1)
}


/** 死谏选项 1：选定一名其他角色，其使用下一张牌后需弃置一张牌 */
export function respondTianfengSijianTarget(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    if (data.action === 'decline') {
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(general)}】【死谏】未选择角色`)
        return
    }
    const chosenIdx = data.targetIndex as number | undefined
    const candidates = (ctx.candidateIndices as number[]) ?? []
    if (chosenIdx === undefined || !candidates.includes(chosenIdx)) return { error: '请选择一名合法角色' }
    const chosen = state.generals[chosenIdx]
    if (!chosen?.alive || chosen === general) return { error: '请选择一名其他存活角色' }
    state.pendingResponseQueue.shift()
    chosen.sijianMarked = true
    addLog(state, `【${getGeneralName(general)}】【死谏】令【${getGeneralName(chosen)}】使用下一张牌后弃置一张牌`)
}


export const respondLvfanDiaoduTarget: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const chosenIdx = data.targetIndex as number | undefined
    state.pendingResponseQueue.shift()
    const afterEnd = ctx.lvfan_diaodu_afterEnd === true
    if (data.action === 'decline' || chosenIdx === undefined) {
        if (afterEnd) resumeAfterActionEnd(state)
        return
    }
    const chosen = state.generals[chosenIdx]
    if (!chosen?.alive) {
        if (afterEnd) resumeAfterActionEnd(state)
        return
    }
    if (ctx.lvfan_diaodu_stage === 'source') {
        const equipIds = Object.values(chosen.equip)
            .filter((c): c is Card => !!c)
            .map(c => c.id)
        if (equipIds.length === 0) {
            if (afterEnd) resumeAfterActionEnd(state)
            return
        }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'lvfan_diaodu', skillName: '调度',
                description: `获得【${getGeneralName(chosen)}】装备区里的一张牌`,
                count: 1, candidateCardIds: equipIds,
                areaOwnerIndex: chosenIdx,
                lvfan_diaodu_afterEnd: afterEnd,
            },
        })
        return
    }
    if (ctx.lvfan_diaodu_stage === 'recipient') {
        const card = general.hand.find(c => c.id === ctx.lvfan_diaodu_cardId)
        if (!card) {
            if (afterEnd) resumeAfterActionEnd(state)
            return
        }
        general.hand.splice(general.hand.indexOf(card), 1)
        chosen.hand.push(card)
        addLog(state, `【${getGeneralName(general)}】【调度】将${cardFullName(card)}交给【${getGeneralName(chosen)}】`)
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: chosenIdx,
            context: {
                skillId: 'lvfan_diaodu_use', skillName: '调度',
                description: card.equipSlot ? `使用${cardFullName(card)}？` : `${cardFullName(card)}不是装备牌`,
                lvfan_diaodu_ownerIndex: state.generals.indexOf(general),
                lvfan_diaodu_cardId: card.id,
                lvfan_diaodu_afterEnd: afterEnd,
            },
        })
    }
}


export const respondSunshaoBizhengTarget: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const chosenIdx = data.targetIndex as number | undefined
    state.pendingResponseQueue.shift()
    const ownerIdx = ctx.sunshao_bizheng_ownerIndex as number
    const skipAction = ctx.sunshao_bizheng_skipAction === true
    const owner = state.generals[ownerIdx]
    const chosen = typeof chosenIdx === 'number' ? state.generals[chosenIdx] : undefined
    if (data.action === 'decline' || !chosen?.alive || !owner?.alive) {
        if (owner) resumeAfterBizheng(state, owner, skipAction)
        return
    }
    const drawn = drawForGeneral(state, chosen, 2)
    chosen.hand.push(...drawn)
    addLog(state, `【${getGeneralName(owner)}】【弼政】令【${getGeneralName(chosen)}】摸${drawn.length}张牌`)
    const qualify: number[] = []
    for (const idx of [ownerIdx, chosenIdx]) {
        if (idx === undefined) continue
        const g = state.generals[idx]
        if (g?.alive && g.hand.length > g.maxHp) qualify.push(idx)
    }
    bizhengNextDiscard(state, ownerIdx, qualify, skipAction)
}


export const respondSunshaoYidian: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const chosenIdx = data.targetIndex as number | undefined
    state.pendingResponseQueue.shift()
    const card = general.hand.find(c => c.id === ctx.sunshao_yidian_cardId)
    if (!card) return
    const base = [...((ctx.sunshao_yidian_baseTargets as number[] | undefined) ?? [])]
    const extra = { ...((ctx.sunshao_yidian_extra as Record<string, unknown> | undefined) ?? {}), __yidianResume: true }
    const resume = (targetIndices: number[]) => handleUseCardImpl(state, general.playerId, {
        cardId: card.id, targetIndices, extra,
    } as IntentUseCard)
    if (data.action === 'decline' || chosenIdx === undefined) {
        resume(base)
        return
    }
    const chosen = state.generals[chosenIdx]
    if (!chosen?.alive) {
        resume(base)
        return
    }
    addLog(state, `【${getGeneralName(general)}】【佚典】额外指定【${getGeneralName(chosen)}】为目标`)
    if (isSlashLikeCard(card) || card.name === TrickCardName.IRON_CHAIN) {
        resume([...base, chosenIdx])
        return
    }
    const outcome = resume(base)
    if (outcome && 'error' in outcome) return outcome
    // 主目标已结算（牌已进弃牌堆）；被舍宴等延迟时不追加，避免提前结算
    if (!state.discard.some(c => c.id === card.id)) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: chosenIdx,
        context: {
            autoExecute: true,
            skillId: 'extra_target_use',
            extraCardId: card.id,
            extraSourceIndex: state.generals.indexOf(general),
            extraTargetIndex: chosenIdx,
        },
    })
}


export const respondPangtongLianhuan: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const cardId = ctx.pangtong_jie_lianhuan_cardId as string | undefined
    const caster = state.generals[(ctx.pangtong_jie_lianhuan_casterIndex as number) ?? -1]
    const base = [...((ctx.pangtong_jie_lianhuan_baseTargets as number[] | undefined) ?? [])]
    const candidates = (ctx.candidateIndices as number[] | undefined) ?? []
    if (!cardId || !caster?.alive) return
    const card = caster.hand.find(c => c.id === cardId)
    if (!card) return
    const resume = (targetIndices: number[]) => handleUseCardImpl(state, caster.playerId, {
        cardId, targetIndices,
        extra: { ...((ctx.pangtong_jie_lianhuan_extra as Record<string, unknown> | undefined) ?? {}), __lianhuanResume: true },
    } as IntentUseCard)
    const picked = [...new Set((data.targetIndices as number[] | undefined) ?? [])]
        .filter(i => candidates.includes(i))
    if (data.action === 'decline' || picked.length === 0) {
        resume(base)
        return
    }
    addLog(state, `【${getGeneralName(general)}】【连环】为此牌额外指定`
        + `【${picked.map(i => getGeneralName(state.generals[i])).join('】【')}】为目标`)
    if (isSlashLikeCard(card)) {
        card.lianhuanExtraTargets = picked
        const slashOutcome = resume([...base, ...picked])
        card.lianhuanExtraTargets = undefined
        if (slashOutcome && 'error' in slashOutcome) return slashOutcome
        return
    }
    const outcome = resume(base)
    if (outcome && 'error' in outcome) return outcome
    // 主目标已结算（牌已进弃牌堆）；被舍宴等延迟时不追加，避免提前结算
    if (!state.discard.some(c => c.id === card.id)) return
    for (const idx of picked) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: idx,
            context: {
                autoExecute: true,
                skillId: 'extra_target_use',
                extraCardId: card.id,
                extraSourceIndex: state.generals.indexOf(caster),
                extraTargetIndex: idx,
            },
        })
    }
}


export const respondWuyanLanjiangAsk: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const ownerIdx = ctx.wuyan_lanjiang_ownerIndex as number
    const owner = state.generals[ownerIdx]
    const asked = ((ctx.wuyan_lanjiang_asked as number[] | undefined) ?? []).slice()
    const eligible = ((ctx.wuyan_lanjiang_eligible as number[] | undefined) ?? []).slice()
    const yes = (ctx.wuyan_lanjiang_yesCount as number) ?? 0
    let next = yes
    if (data.action === 'confirm' && owner?.alive) {
        const drawn = drawForGeneral(state, owner, 1)
        owner.hand.push(...drawn)
        next += 1
        addLog(state, `【${getGeneralName(general)}】响应【澜疆】，令【${getGeneralName(owner)}】摸一张牌`)
    }
    lanjiangAskNext(state, ownerIdx, asked, eligible, next)
}


export const respondWuyanLanjiangDamage: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const chosenIdx = data.targetIndex as number | undefined
    state.pendingResponseQueue.shift()
    const ownerIdx = ctx.wuyan_lanjiang_ownerIndex as number
    const owner = state.generals[ownerIdx]
    const eligible = ((ctx.wuyan_lanjiang_eligible as number[] | undefined) ?? []).slice()
    const yes = (ctx.wuyan_lanjiang_yesCount as number) ?? 1
    const chosen = typeof chosenIdx === 'number' ? state.generals[chosenIdx] : undefined
    if (data.action !== 'decline' && chosen?.alive && owner?.alive) {
        dealDamage(state, owner, chosen, 1)
        addLog(state, `【${getGeneralName(owner)}】【澜疆】对【${getGeneralName(chosen)}】造成1点伤害`)
    }
    // 造成伤害后可能进入濒死结算：把后续摸牌放到队列尾，等濒死处理完再继续
    if (state.pendingResponseQueue.length > 0) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: ownerIdx,
            context: {
                autoExecute: true,
                skillId: 'wuyan_lanjiang_resume',
                wuyan_lanjiang_ownerIndex: ownerIdx,
                wuyan_lanjiang_eligible: eligible,
                wuyan_lanjiang_yesCount: yes,
            },
        })
        return
    }
    lanjiangDrawStep(state, ownerIdx, eligible, yes)
}


export const respondWuyanLanjiangDraw: ResponseHandler = (state, general, pending, data) => {
    const chosenIdx = data.targetIndex as number | undefined
    state.pendingResponseQueue.shift()
    const chosen = typeof chosenIdx === 'number' ? state.generals[chosenIdx] : undefined
    if (data.action !== 'decline' && chosen?.alive) {
        const drawn = drawForGeneral(state, chosen, 1)
        chosen.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【澜疆】令【${getGeneralName(chosen)}】摸一张牌`)
    }
    advanceTurnGuarded(state)
}


// ── 绝途（族杨众）：选定弃牌者 → 由其自己选弃哪张 → 花色缺失则受伤 → 回到弃牌阶段 ──
export const respondJueTuTarget: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const owner = state.generals[(ctx.yangzhong_zu_juetu_ownerIndex as number | undefined)
        ?? state.generals.indexOf(general)]
    if (!owner?.alive) return
    const victimIdx = data.targetIndex as number | undefined
    const victim = typeof victimIdx === 'number' ? state.generals[victimIdx] : undefined
    if (data.action === 'decline' || !victim?.alive || victim.hand.length === 0) {
        resumeJueTuDiscardPhase(state, owner)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: state.generals.indexOf(victim),
        context: {
            skillId: 'yangzhong_zu_juetu_discard', skillName: '绝途',
            mode: 'discard', count: 1,
            candidateCardIds: victim.hand.map(c => c.id),
            yangzhong_zu_juetu_ownerIndex: state.generals.indexOf(owner),
            description: '绝途：请弃置一张手牌',
        },
    })
}


export const respondLipanConfirm: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const action = data.action as string | undefined
    const kingdom = action === 'wei' || action === 'shu' || action === 'wu' || action === 'qun'
        ? action : undefined
    if (!kingdom || kingdom === kingdomOf(general)) {
        finishTurn(state)
        return
    }
    general.kingdomOverride = kingdom
    const x = state.generals.filter(g => g.alive && g !== general && kingdomOf(g) === kingdom).length
    const drawn = drawForGeneral(state, general, x)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【离叛】变更为${KINGDOM_NAMES[kingdom]}势力，摸${drawn.length}张牌`)
    general.lipanExtraPhase = true
    beginExtraActionPhase(state, general)
}


export function lipanBackfireNext(state: GameState, xIdx: number, seats: number[], pos: number): void {
    const xuyou = state.generals[xIdx]
    if (!xuyou?.alive) {
        scheduleLipanFinish(state, xIdx)
        return
    }
    for (let i = pos; i < seats.length; i++) {
        const g = state.generals[seats[i]]
        if (!g?.alive || kingdomOf(g) !== kingdomOf(xuyou)) continue
        const pool = [
            ...g.hand.map(c => c.id),
            ...Object.values(g.equip).filter((c): c is Card => !!c).map(c => c.id),
        ]
        if (pool.length === 0) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: seats[i],
            context: {
                skillId: 'xuyou_sp_lipan_backfire', skillName: '离叛',
                description: `将一张牌当【决斗】对【${getGeneralName(xuyou)}】使用`,
                count: 1, mode: 'discard', candidateCardIds: pool, allowEquip: true,
                xuyou_sp_lipan_backfire_index: xIdx,
                xuyou_sp_lipan_candidates: seats.slice(i + 1),
            },
        })
        addLog(state, `【${getGeneralName(g)}】可因【离叛】将一张牌当【决斗】对【${getGeneralName(xuyou)}】使用`)
        return
    }
    scheduleLipanFinish(state, xIdx)
}


function scheduleLipanFinish(state: GameState, xIdx: number): void {
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: xIdx,
        context: {
            autoExecute: true, skillId: 'xuyou_sp_lipan_finish',
            skillName: '离叛', description: '离叛结算完成',
        },
    })
}


export const respondLipanBackfire: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const xIdx = ctx.xuyou_sp_lipan_backfire_index as number | undefined
    const rest = (ctx.xuyou_sp_lipan_candidates as number[] | undefined) ?? []
    if (xIdx === undefined) {
        state.pendingResponseQueue.shift()
        return
    }
    const action = data.action as string | undefined
    if (action === 'decline') {
        state.pendingResponseQueue.shift()
        lipanBackfireNext(state, xIdx, rest, 0)
        return
    }
    const id = (data.cardIds?.[0]) ?? (data.cardId as string | undefined)
    if (!id || id === 'decline') return { error: '请选择一张牌' }
    const card = general.hand.find(c => c.id === id)
        ?? Object.values(general.equip).find(c => c?.id === id)
    if (!card) return { error: '找不到该牌' }
    state.pendingResponseQueue.shift()
    const detached = detachCardFromHandOrEquip(state, general, id)
    if ('error' in detached) {
        lipanBackfireNext(state, xIdx, rest, 0)
        return
    }
    enterDiscardPile(state, detached)
    addLog(state, `【${getGeneralName(general)}】【离叛】将${cardFullName(detached)}当【决斗】对【${getGeneralName(state.generals[xIdx])}】使用`)
    useVirtualDuel(state, general, xIdx, '（离叛）')
    lipanBackfireNext(state, xIdx, rest, 0)
}


// ─────────────────────────────────────────────────────────────
// 刺【杀】：被【闪】抵消后须弃一张手牌；弃不出来则那张【闪】无效，仍造成伤害
// ─────────────────────────────────────────────────────────────

/**
 * 刺【杀】没被【闪】抵消：按杀伤结算。
 *
 * 三个来路共用这一份：目标手里一张牌都没有（闪无效）、弃牌环节失败、以及**不能**再响应
 * 之后的任何【闪】询问（requiredDodges 多闪需求下不回头再问）。
 */
export function applyStabSlashHit(
    state: GameState,
    targetGeneral: GeneralInstance,
    attackerIdx: number | undefined,
    card: Card | undefined,
): void {
    const attacker = attackerIdx === undefined ? undefined : state.generals[attackerIdx]
    if (!attacker?.alive || !targetGeneral.alive) return
    maybeShize(state, attacker)
    const dmg = calcKillDamage(state, attacker, targetGeneral, card)
    dealDamage(state, attacker, targetGeneral, dmg, card?.id,
        slashDamageOpts(attacker, card, state.weaponEnhance === true, state))
    noteSlashTargetResolved(state, card)
}

export const respondStabDiscard: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const id = (data.cardIds?.[0]) ?? (data.cardId as string | undefined)
    // 牌面是「其弃置一张手牌」——没有「可以」，所以不提供放弃分支：
    // 手里有牌就必须弃，弃不出来（手里本来就没有）才轮到「此【闪】无效」
    if (!id || id === 'decline') return { error: '刺【杀】：须弃置一张手牌' }
    if (!general.hand.some(c => c.id === id)) return { error: '手牌中没有此牌' }
    state.pendingResponseQueue.shift()
    const removed = removeCardFromHandOrEquip(state, general, id)
    if (!('error' in removed)) {
        // 弃牌抵消刺【杀】：这张【杀】对该目标的结算到此结束。
        // 之前这里直接 return，没有走 noteSlashTargetResolved，导致誓仇 / 谋溃 / 流兵
        // 以及 SP华佗的【灭害】都等不到“所有目标结算完毕”的时机。
        noteSlashTargetResolved(state, ctx.attackCard as Card | undefined)
        return
    }
    // 弃牌失败（牌在询问后消失）：同样按未弃牌结算
    addLog(state, `【${getGeneralName(general)}】未弃牌，刺【杀】依然造成伤害`)
    applyStabSlashHit(state, general, ctx.stab_discard_attackerIndex as number | undefined,
        ctx.attackCard as Card | undefined)
}


/** 盗书：花色选择完成，选择目标 */
export function respondDaoshuSuit(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending)
    const action = data.action
    // 只允许四种实体花色：无色（CardSuit.NONE）只属于虚拟牌，牌堆里没有，选了必然摸空
    const suits = [CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND] as string[]
    if (!action || !suits.includes(action)) return { error: '请选择一种花色' }
    state.pendingResponseQueue.shift()
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'jianggan_daoshu_target',
            skillName: '盗书',
            description: `已选择${suitSymbol(action as CardSuit)}：获得一名其他角色的一张手牌`,
            candidateIndices: (ctx.jianggan_daoshu_candidates as number[] | undefined) ?? [],
            jianggan_daoshu_target_suit: action as CardSuit,
            jianggan_daoshu_phaseKey: ctx.jianggan_daoshu_phaseKey as string | undefined,
        },
    })
}


export const respondTongxieSlash: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const targetIdx = ctx.killTargetIndex as number
    const target = state.generals[targetIdx]
    const queue = {
        zhaoyan_tongxie_candidates: ctx.zhaoyan_tongxie_candidates as number[] | undefined,
        zhaoyan_tongxie_candidatePos: ctx.zhaoyan_tongxie_candidatePos as number | undefined,
        killTargetIndex: targetIdx,
        userIndex: ctx.userIndex as number,
    }
    if (!data.cardId || data.action === 'decline') {
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(general)}】放弃【同协】的跟进【杀】`)
        queueNextTongxieSlash(state, queue)
        return
    }
    const cardIdx = general.hand.findIndex(c => c.id === data.cardId)
    if (cardIdx === -1) return { error: '手牌中没有这张牌' }
    const card = general.hand[cardIdx]
    if (!isCardUsableAsAttack(general, card)) return { error: '需要出【杀】' }
    if (!target?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    general.hand.splice(cardIdx, 1)
    enterDiscardPile(state, card)
    // 同协①的跟进【杀】只免距离、不免次数：计入“使用过【杀】”，是当前回合角色时还占出杀次数
    state.slashUsedThisTurn = (state.slashUsedThisTurn ?? 0) + 1
    if (state.turnPhase === TurnPhase.ACTION && state.activeGeneralIndex === indexOfGeneral(state, general)) {
        state.attackUsedThisTurn = (state.attackUsedThisTurn ?? 0) + 1
    }
    addLog(state, `【${getGeneralName(general)}】因【同协】对【${getGeneralName(target)}】使用一张无距离限制的【杀】`)
    state.pendingResponseQueue.shift()
    state.pendingResponseQueue.unshift({
        type: ResponseType.DODGE,
        targetGeneralIndex: targetIdx,
        context: {
            attackerGeneralIndex: pending.targetGeneralIndex,
            attackCard: card,
            requiredDodges: hasWushuangSkill(general) ? 2 : 1,
            dodgesReceived: 0,
        },
    })
    queueNextTongxieSlash(state, queue)
}


// ── 顽抗：回合结束时的【杀】结算 ──

function queueWankangAsk(state: GameState, general: GeneralInstance): void {
    if (!general.alive) return
    const selfIdx = indexOfGeneral(state, general)
    const sources = (general.wankangSources ?? [])
        .filter(i => i !== selfIdx && state.generals[i]?.alive)
    const options = sources.map(i => ({
        action: `wankang_${i}`,
        label: `对【${getGeneralName(state.generals[i])}】使用【杀】`,
    }))
    options.push({ action: 'stop', label: '停止使用【杀】（仍有“抗”则阵亡）' })
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'chunyuqiong_mou_wankang_slash',
            skillName: '顽抗',
            description: `剩余“抗”${general.wankangMarks ?? 0}：可对本回合伤害来源使用【杀】，每张移去一个“抗”`,
            options,
        },
    })
}


function settleWankangDeath(state: GameState, general: GeneralInstance): void {
    const marks = general.wankangMarks ?? 0
    general.wankangMarks = 0
    general.wankangTurn = undefined
    if (marks > 0 && general.alive) {
        addLog(state, `【${getGeneralName(general)}】【顽抗】停止使用【杀】后仍剩${marks}个“抗”，阵亡`)
        handleDeath(state, null, general)
    }
}


export const respondWankangSlash: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    if ((general.wankangSources ?? []).some(i => !state.generals[i]?.alive)) {
        general.wankangMarks = 0
        general.wankangTurn = undefined
        addLog(state, `【${getGeneralName(general)}】【顽抗】有伤害来源死亡，移去所有“抗”`)
        return
    }
    const action = data.action as string | undefined
    if (action?.startsWith('wankang_')) {
        const idx = Number(action.slice('wankang_'.length))
        const target = state.generals[idx]
        if (target?.alive && (general.wankangMarks ?? 0) > 0) {
            general.wankangMarks = (general.wankangMarks ?? 0) - 1
            addLog(state, `【${getGeneralName(general)}】【顽抗】对【${getGeneralName(target)}】使用【杀】，移去一个“抗”（剩${general.wankangMarks}）`)
            const result = useVirtualSlash(state, general, idx, {
                // 原文「对本回合对你造成伤害的角色使用任意张【杀】」：点名目标即无距离、不计次数
                // （张数由“抗”自己约束，不吃出牌阶段那一次）
                noRange: true, noLimit: true, label: '（顽抗）',
            })
            if (result && 'error' in result) {
                general.wankangMarks = (general.wankangMarks ?? 0) + 1
                addLog(state, `【${getGeneralName(general)}】【顽抗】无法对【${getGeneralName(target)}】使用【杀】`)
            } else if ((general.wankangMarks ?? 0) > 0 && general.alive) {
                queueWankangAsk(state, general)
                return
            }
        }
    }
    settleWankangDeath(state, general)
}


// ─────────────────────────────────────────────────────────────
// 本模块实现的响应处理器：模块求值时自登记（原集中在 skill-wiring.ts）
// ─────────────────────────────────────────────────────────────
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'pangtong_jie_fuhuo_convert', respondPangtongFuhuoConvert)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xizheng_danyi', respondDanyi)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xizheng_wenkan', respondWenkanChoice)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'tianfeng_shi_sijian_target', respondTianfengSijianTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'lisu_kuizhu', respondLisuKuizhuTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'lisu_kuizhu_damage', respondLisuKuizhuDamage)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'pangtong_jie_lianhuan', respondPangtongLianhuan)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wuyan_lanjiang_ask', respondWuyanLanjiangAsk)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'lvfan_diaodu', respondLvfanDiaoduTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'sunshao_bizheng', respondSunshaoBizhengTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'sunshao_yidian', respondSunshaoYidian)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'wuyan_lanjiang_damage', respondWuyanLanjiangDamage)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'wuyan_lanjiang_draw', respondWuyanLanjiangDraw)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'yangzhong_zu_juetu_target', respondJueTuTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'fazheng_jie_xuanhuo', respondJieXuanhuoTarget)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xuyou_sp_lipan', respondLipanConfirm)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'xuyou_sp_lipan_backfire', respondLipanBackfire)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'stab_discard', respondStabDiscard)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'jianggan_mou_mingfang_show', respondMingfangShow)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'jianggan_daoshu_suit', respondDaoshuSuit)
registerSkillResponse(ResponseType.BORROW_SWORD_RESPONSE, 'zhaoyan_tongxie_slash', respondTongxieSlash)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chunyuqiong_mou_wankang_slash', respondWankangSlash)
