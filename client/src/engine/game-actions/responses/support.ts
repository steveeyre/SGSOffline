import { enterDiscardPile } from '../card-loss-hooks'
/** 辅助类武将的响应条目与结算：按「武将流派」归口，见 general-archetypes.ts */
import type { ResponseHandler } from '../../skill-registry'
import { transferDingzhou, drawCardsForGeneral, hasAnyCardInAreas } from './shared'
import { cardFullName } from '../../card-utils'
import { addLog } from '../../game-state'
import { getGeneralName } from '../../generals'
import { pendingCtx } from '../../pending-context'
import { currentRound, detachCardFromHandOrEquip, aliveGeneralIndices, findCardInHandOrEquip, hasSkill, indexOfGeneral, recoverHp, registerHealHook, markWineUsed, hasCardInHandOrEquip } from '../base'
import { removeCardFromHandOrEquip } from '../damage'
import { IntentRespond, Card, GameState, GeneralInstance, PendingResponse, ResponseType } from 'sgsoffline-shared'
import { cardNameLength } from '../../card-name-length'
import { getAttackRange } from '../../game-state'
import { kongchengBlocksTarget } from '../../target-predicates'
import { offerFuxunConvert } from '../wanghun-zu-skills'
import { randomInt } from '../../rng'
import { continueEndPhase } from '../../turn-manager'
import { askChooseTarget, askGezhiForOwner, askSkill, drawForGeneral, hasCardInArea, mingdianCandidates } from '../damage'
import { pindianStartWithCard } from '../pindian'
import { canHuiyunUse, startGezhi } from '../response-impls'
import { applyFieldMove } from '../base'
import { applyShize } from '../skill-core'
import { askJibianIfNeeded } from '../pindian'
import { finishGezhiDiscard, pushGezhiGive } from '../skill-asks'
import { markBasicUsed, swapSeats, useVirtualSlash } from '../card-play-tail'
import { performSkillJudge } from '../judge'
import { notifyRecast } from '../recast-hooks'
import { pushFieldMoveCardPick, pushFieldMoveDest } from '../respond-tail'
import { recastAllHand } from '../respond'
import { resolveMingdian } from '../skill-resolve'
import { askPickCard, equipCountOf } from '../responses/shared'
import { BasicCardName } from 'sgsoffline-shared'
/** 去惑确认（族杨修/族杨众/族杨赐/族杨彪 共用） */
const handleQuhuoConfirm: ResponseHandler = (state, general, pending, data) => {
    const action = data.action as string | undefined
    state.pendingResponseQueue.shift()
    const idx = Number(String(action ?? '').replace('quhuo_', ''))
    const target = state.generals[idx]
    if (!target?.alive) return
    if (target.hp < target.maxHp) recoverHp(state, target, 1)
    addLog(state, `【${getGeneralName(general)}】【去惑】令【${getGeneralName(target)}】回复1点体力`)
    return
}

export const SUPPORT_RESPONSES: Record<string, ResponseHandler> = {
    'SKILL_GIVE_CARDS|lusu_jing_dingzhou': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        const cardIds = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
        if (action !== 'decline') {
            const need = Math.max(0, (ctx.count as number) ?? 0)
            if (need > 0 && cardIds.length !== need) return { error: `请选择 ${need} 张牌` }
        }
        state.pendingResponseQueue.shift()
        if (action === 'decline') return
        const target = state.generals[ctx.toIndex as number]
        if (!target) return
        const given: Card[] = []
        for (const id of cardIds) {
            const taken = detachCardFromHandOrEquip(state, general, id)
            if (!('error' in taken)) given.push(taken)
        }
        target.hand.push(...given)
        addLog(state, `【${getGeneralName(general)}】【定州】交给【${getGeneralName(target)}】${given.length}张牌`)
        transferDingzhou(state, general, target)
        return
    },

    'SKILL_PICK_CARD|panjun_guanwei': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        const cardIds = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
        state.pendingResponseQueue.shift()
        if (action === 'decline' || cardIds.length === 0) return
        const res = removeCardFromHandOrEquip(state, general, cardIds[0])
        if ('error' in res) return
        const target = state.generals[ctx.panjun_guanwei_targetIndex as number]
        if (!target?.alive) return
        general.guanweiTurn = state.turnSerial
        const n = drawCardsForGeneral(state, target, 2)
        target.extraActionPhase = true
        addLog(state, `【${getGeneralName(general)}】发动【观微】，弃置${cardFullName(res)}，令【${getGeneralName(target)}】摸${n}张牌并获得一个额外的出牌阶段`)
        return
    },

    'SKILL_PICK_CARD|liuxie_tianming': handleLiuxieTianmingPick,

    'SKILL_PICK_CARD|liuxie_tianming_other': handleLiuxieTianmingPick,

    // 毅谋（鲍信）：选中的手牌要交给指定角色并摸一张，而不是落进通用弃牌分支

    // ── 特殊辅助 ──
    'SKILL_ACTIVATE_CONFIRM|panjun_guanwei': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        // 「弃置一张牌」手牌与装备区都能支付，结算层走的是 removeCardFromHandOrEquip
        const gwCandidates = [
            ...general.hand.map(c => c.id),
            ...Object.values(general.equip).filter((c) => !!c).map(c => c!.id),
        ]
        askPickCard(state, general, 'panjun_guanwei', '观微', '弃置一张牌', {
            count: 1, mode: 'discard', candidateCardIds: gwCandidates,
            extra: { panjun_guanwei_targetIndex: ctx.panjun_guanwei_targetIndex },
        })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|lusu_jing_tamo': (state, general, pending, data) => {
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action !== 'continue') {
            addLog(state, `【${getGeneralName(general)}】【榻谟】结束换位`)
            return
        }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'lusu_jing_tamo', skillName: '榻谟',
                description: '选择第一名要换位的角色（统率三军模式中，换位不影响行动顺序）',
                candidateIndices: aliveGeneralIndices(state), lusu_jing_tamo_stage: 1,
            },
        })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|lusu_jing_zhimeng': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const selfIdx = indexOfGeneral(state, general)
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') {
            continueEndPhase(state)
            return
        }
        const limit = general.hand.length + 1
        const cands = aliveGeneralIndices(state, g => g !== general && g.hand.length <= limit)
        if (cands.length === 0) {
            continueEndPhase(state)
            return
        }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: selfIdx,
            context: {
                skillId: 'lusu_jing_zhimeng', skillName: '智盟',
                description: `选择一名手牌数不大于${limit}的其他角色，与其交换手牌`,
                candidateIndices: cands, endPhaseSkill: true,
            },
        })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|yang_zu_quhuo': handleQuhuoConfirm,
    'SKILL_ACTIVATE_CONFIRM|yangci_zu_quhuo': handleQuhuoConfirm,
    'SKILL_ACTIVATE_CONFIRM|yangbiao_zu_quhuo': handleQuhuoConfirm,

    'SKILL_ACTIVATE_CONFIRM|zhangyi_sp_kangrui': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        const action = data.action as string | undefined
        // 殿军（SP张翼）的伤害会压入这条询问：无论发动与否都要接回回合收尾，
        // 否则 dianjunPending 没有人接力，额外出牌阶段永远不会到来。
        if (action !== 'heal' && action !== 'bonus') {
            continueEndPhase(state)
            return
        }
        const target = state.generals[ctx.zhangyi_sp_kangrui_targetIndex as number]
        if (!target?.alive) {
            continueEndPhase(state)
            return
        }
        const drawn = drawForGeneral(state, general, 1)
        general.hand.push(...drawn)
        target.kangruiWatch = true
        if (action === 'heal') {
            const healed = recoverHp(state, target, 1)
            addLog(state, `【${getGeneralName(general)}】发动【亢锐】，摸${drawn.length}张牌，令【${getGeneralName(target)}】回复${healed}点体力`)
        } else {
            target.kangruiBonus = true
            addLog(state, `【${getGeneralName(general)}】发动【亢锐】，摸${drawn.length}张牌，令【${getGeneralName(target)}】本回合下次造成的伤害+1`)
        }
        continueEndPhase(state)
    },

    'SKILL_ACTIVATE_CONFIRM|fazheng_enyuan_gain': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        const donor = state.generals[ctx.fazheng_jie_enyuan_donorIndex as number]
        if (!donor?.alive) return
        const drawn = drawForGeneral(state, donor, 1)
        donor.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【恩怨】令【${getGeneralName(donor)}】摸${drawn.length}张牌`)
        return
    },

    'SKILL_CHOOSE_TARGET|lusu_jing_tamo': (state, general, pending, data) => {
        const chosenIdx = data.targetIndex as number | undefined
        const targetIdx = chosenIdx ?? pendingCtx(pending).targetIndex
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        const chosen = typeof targetIdx === 'number' ? state.generals[targetIdx] : undefined
        state.pendingResponseQueue.shift()
        if (action === 'decline' || !chosen) return
        const stage = (ctx.lusu_jing_tamo_stage as number) ?? 1
        if (stage === 1) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: indexOfGeneral(state, general),
                context: {
                    skillId: 'lusu_jing_tamo', skillName: '榻谟',
                    description: `选择与【${getGeneralName(chosen)}】换位的角色`,
                    candidateIndices: aliveGeneralIndices(state, g => g !== chosen),
                    lusu_jing_tamo_stage: 2, lusu_jing_tamo_partnerIndex: state.generals.indexOf(chosen),
                },
            })
            return
        }
        const partner = state.generals[ctx.lusu_jing_tamo_partnerIndex as number]
        if (partner && partner !== chosen) {
            swapSeats(state, partner, chosen)
            addLog(state, `【榻谟】：【${getGeneralName(partner)}】与【${getGeneralName(chosen)}】交换座次`)
        }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'lusu_jing_tamo', skillName: '榻谟',
                description: '可以继续换位，或结束换位',
                options: [
                    { action: 'continue', label: '继续换位' },
                    { action: 'decline', label: '结束' },
                ],
            },
        })
        return
    },

    'SKILL_CHOOSE_TARGET|lusu_jing_zhimeng': (state, general, pending, data) => {
        const chosenIdx = data.targetIndex as number | undefined
        const targetIdx = chosenIdx ?? pendingCtx(pending).targetIndex
        const action = data.action as string | undefined
        const chosen = typeof targetIdx === 'number' ? state.generals[targetIdx] : undefined
        state.pendingResponseQueue.shift()
        if (action === 'decline' || !chosen) {
            continueEndPhase(state)
            return
        }
        const limit = general.hand.length + 1
        if (chosen.hand.length > limit) return { error: `目标手牌数须不大于${limit}` }
        const mine = general.hand
        const theirs = chosen.hand
        general.hand = theirs
        chosen.hand = mine
        addLog(state, `【${getGeneralName(general)}】【智盟】与【${getGeneralName(chosen)}】交换手牌（${getGeneralName(general)}获得${theirs.length}张，${getGeneralName(chosen)}获得${mine.length}张）`)
        continueEndPhase(state)
        return
    },

    // ── 受伤补牌 ──
    'SKILL_ACTIVATE_CONFIRM|xizhicai_chouce': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const selfIdx = indexOfGeneral(state, general)
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        performSkillJudge(state, general, 'chouce', '筹策', { chouceIndex: selfIdx })
        return
    },

    'SKILL_CHOOSE_TARGET|xizhicai_chouce_black': (state, general, pending, data) => {
        const chosenIdx = data.targetIndex as number | undefined
        const action = data.action as string | undefined
        const selfIdx = indexOfGeneral(state, general)
        const targetIdx = chosenIdx ?? pendingCtx(pending).targetIndex
        const chosen = typeof targetIdx === 'number' ? state.generals[targetIdx] : undefined
        state.pendingResponseQueue.shift()
        if (action === 'decline' || !chosen) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.TRICK_TARGET_CARD_PICK,
            targetGeneralIndex: selfIdx,
            context: {
                trickType: 'dismantle', label: '筹策',
                targetIndex: targetIdx as number,
            },
        })
        return
    },

    'SKILL_CHOOSE_TARGET|xizhicai_chouce_red': (state, general, pending, data) => {
        const chosenIdx = data.targetIndex as number | undefined
        const targetIdx = chosenIdx ?? pendingCtx(pending).targetIndex
        const chosen = typeof targetIdx === 'number' ? state.generals[targetIdx] : undefined
        state.pendingResponseQueue.shift()
        if (!chosen) return
        const isXianfuTarget = state.generals.some(g => g.alive && hasSkill(g, 'xizhicai_xianfu')
            && g.xianfuIndex === targetIdx)
        const n = drawCardsForGeneral(state, chosen, isXianfuTarget ? 2 : 1)
        addLog(state, `【${getGeneralName(general)}】【筹策】令【${getGeneralName(chosen)}】摸${n}张牌`)
        return
    },

    'SKILL_CHOOSE_TARGET|xizhicai_xianfu': (state, general, pending, data) => {
        const chosenIdx = data.targetIndex as number | undefined
        const targetIdx = chosenIdx ?? pendingCtx(pending).targetIndex
        const chosen = typeof targetIdx === 'number' ? state.generals[targetIdx] : undefined
        state.pendingResponseQueue.shift()
        if (!chosen) return
        general.xianfuIndex = targetIdx
        addLog(state, `【${getGeneralName(general)}】【先辅】选择【${getGeneralName(chosen)}】`)
        return
    },

    // ── 主动补牌 ──
    'SKILL_ACTIVATE_CONFIRM|huban_huiyun': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        const hyTarget = state.generals[ctx.huban_huiyun_targetIndex as number]
        const hyShown = ctx.huban_huiyun_shownCardId as string | undefined
        if (!hyTarget?.alive || !action) return
        const hyRound = currentRound(state)
        general.huiyunUsedRound = { ...(general.huiyunUsedRound ?? {}), [action]: hyRound }
        if (action === 'draw') {
            const hyDrawn = drawForGeneral(state, hyTarget, 1)
            hyTarget.hand.push(...hyDrawn)
            addLog(state, `【${getGeneralName(general)}】【晖云】令【${getGeneralName(hyTarget)}】摸${hyDrawn.length}张牌`)
            return
        }
        if (action === 'shown') {
            const hyShownCard = hyShown ? hyTarget.hand.find(c => c.id === hyShown) : undefined
            if (hyShownCard && canHuiyunUse(hyShownCard)) {
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_PICK_CARD,
                    targetGeneralIndex: state.generals.indexOf(hyTarget),
                    context: {
                        skillId: 'huban_huiyun_use', skillName: '晖云',
                        mode: 'show', count: 1,
                        description: '可以使用你展示的那张牌',
                        candidateCardIds: [hyShownCard.id],
                        huban_huiyun_ownerIndex: state.generals.indexOf(general),
                        huban_huiyun_recastAll: true,
                    },
                })
            } else {
                recastAllHand(state, general)
            }
            return
        }
        if (action === 'hand') {
            const hyUsable = hyTarget.hand.filter(canHuiyunUse)
            if (hyUsable.length > 0) {
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_PICK_CARD,
                    targetGeneralIndex: state.generals.indexOf(hyTarget),
                    context: {
                        skillId: 'huban_huiyun_use', skillName: '晖云',
                        mode: 'show', count: 1,
                        description: '可以使用一张手牌',
                        candidateCardIds: hyUsable.map(c => c.id),
                        huban_huiyun_ownerIndex: state.generals.indexOf(general),
                        huban_huiyun_use_recastShown: true,
                        huban_huiyun_shownCardId: hyShown,
                    },
                })
            } else if (hyShown) {
                const hyShownIdx = hyTarget.hand.findIndex(c => c.id === hyShown)
                if (hyShownIdx >= 0) {
                    const hyRecast = hyTarget.hand.splice(hyShownIdx, 1)[0]
                    enterDiscardPile(state, hyRecast)
                    const hyDrawn = drawForGeneral(state, hyTarget, 1)
                    hyTarget.hand.push(...hyDrawn)
                    addLog(state, `【${getGeneralName(hyTarget)}】【晖云】重铸${cardFullName(hyRecast)}`)
                }
            }
            return
        }
        return
    },

    'SKILL_ACTIVATE_CONFIRM|liuxie_tianming': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        const total = general.hand.length + equipCountOf(general)
        const cnt = Math.min(2, total)
        if (cnt <= 0) return
        askPickCard(state, general, ctx.skillId as string, '天命',
            `弃置${cnt}张牌（不足则全弃），然后摸两张牌`,
            { count: cnt, mode: 'discard', extra: { tianmingSelf: ctx.skillId === 'liuxie_tianming' } })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|liuxie_tianming_other': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        const total = general.hand.length + equipCountOf(general)
        const cnt = Math.min(2, total)
        if (cnt <= 0) return
        askPickCard(state, general, ctx.skillId as string, '天命',
            `弃置${cnt}张牌（不足则全弃），然后摸两张牌`, { count: cnt, mode: 'discard' })
    },

    'SKILL_CHOOSE_TARGET|mazhong_fuman_use': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        const card = general.hand.find(c => c.id === ctx.mazhong_fuman_cardId)
        const targetIdx = data.targetIndex as number | undefined
        const wantUse = action !== 'decline' && !!card
        // 目标先校验再改状态：返回 error 时不能已经动过队列。
        // 否则调用方把这次响应当成「被拒绝」改发放弃时，队首已换成别的待响应事件，
        // 「不是你需要响应」会连带把那件事一起丢掉。
        if (wantUse && (targetIdx === undefined || !(ctx.candidateIndices as number[]).includes(targetIdx))) {
            return { error: '目标无效' }
        }
        state.pendingResponseQueue.shift()
        // 收益只挂在「其使用此【杀】结算结束后」：放弃使用 / 用不出来都没有这段结算，
        // 所以这里不摸牌；摸牌分别在「造成伤害（摸2）」与「被【闪】抵消（摸1）」两处结算。
        if (!wantUse) {
            addLog(state, `【${getGeneralName(general)}】【抚蛮】放弃使用【杀】`)
            general.fumanDamageOwner = undefined
            return
        }
        const removed = removeCardFromHandOrEquip(state, general, card!.id)
        if ('error' in removed) return removed
        general.fumanDamageOwner = ctx.mazhong_fuman_ownerIndex as number
        // 原文只写「其将此牌视为【杀】使用」，没有点名目标 ⇒ 有距离限制、计入次数上限
        const result = useVirtualSlash(state, general, targetIdx as number, { label: '（抚蛮）' })
        if (result && 'error' in result) {
            // 杀用不出来（本回合次数用尽、目标【空城】等）：这张牌退回本人，按「放弃使用」结算。
            // 不能返回 error —— 队列已经推进过，报错只会让调用方去响应下一件事。
            // 也不能直接 push 回手牌：removeCardFromHandOrEquip 已把它放进弃牌堆，
            // 同一个 id 同时留在两个区域，之后所有按 id 找牌的技能都会取到错的那份。
            general.fumanDamageOwner = undefined
            const backIdx = state.discard.lastIndexOf(removed as Card)
            if (backIdx >= 0) state.discard.splice(backIdx, 1)
            general.hand.push(removed as Card)
            addLog(state, `【${getGeneralName(general)}】【抚蛮】无法使用【杀】（${result.error}）`)
            return
        }
        return
    },

    // ── 条件补牌 ──
    'SKILL_ACTIVATE_CONFIRM|chen_zu_shize': (state, general, pending, data) => {
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        const idx = Number(String(action ?? '').replace('shize_', ''))
        if (!Number.isInteger(idx) || !state.generals[idx]?.alive) return
        applyShize(state, general, idx)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|chenqun_zu_damage_order': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (!action || action === 'none') return
        const source = state.generals[(ctx.chenqun_zu_damage_order_sourceIndex as number) ?? -1]
        if (!source?.alive || !general.alive) return
        const queueMingdian = () => {
            if (hasSkill(general, 'chenqun_zu_mingdian') && mingdianCandidates(state, general).length > 0) {
                askSkill(state, general, 'chenqun_zu_mingdian', '明典',
                    '重铸任意张基本牌（每轮每个牌名限一次）', {}, true)
            }
        }
        const queueGezhi = () => askGezhiForOwner(state, general, source, general)
        // askSkill 的 immediate 为 unshift：后入队的排在队首，按选择的顺序反着入队
        if (action === 'gezhi_first') {
            queueMingdian()
            queueGezhi()
        } else if (action === 'mingdian_first') {
            queueGezhi()
            queueMingdian()
        }
        return
    },

    'SKILL_ACTIVATE_CONFIRM|chenqun_zu_gezhi': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action === 'decline') return
        const source = state.generals[(ctx.chenqun_zu_gezhi_sourceIndex as number) ?? -1]
        if (!source?.alive || !hasCardInHandOrEquip(source)) return
        if (!hasCardInHandOrEquip(general)) return
        startGezhi(state, general, source)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|chenqun_zu_gezhi_give': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        const step = (ctx.chenqun_zu_gezhi_give_step as number) ?? 0
        const ids = general.gezhiDistributeIds ?? []
        const cardId = ids[step]
        if (action && action !== 'give_none' && action.startsWith('give_')) {
            const recipient = state.generals[Number(action.slice(5))]
            const di = cardId ? state.discard.findIndex(c => c.id === cardId) : -1
            if (recipient?.alive && di >= 0) {
                const card = state.discard.splice(di, 1)[0]
                recipient.hand.push(card)
                addLog(state, `【${getGeneralName(general)}】【革制】将${cardFullName(card)}交给【${getGeneralName(recipient)}】`)
            }
        }
        pushGezhiGive(state, general, step + 1)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|chenqun_zu_mingdian': (state, general, pending, data) => {
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action === 'decline') return
        const candidates = mingdianCandidates(state, general)
        if (candidates.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'chenqun_zu_mingdian_pick',
                skillName: '明典',
                description: '重铸若干张基本牌（至少一张，每轮每个牌名限一次）',
                count: candidates.length,
                minCount: 1,
                mode: 'recast',
                candidateCardIds: candidates.map(c => c.id),
            },
        })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|cuiyan_yajun': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const name = getGeneralName(general)
        const selfIdx = indexOfGeneral(state, general)
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        if (general.hand.length === 0) {
            addLog(state, `【${name}】【雅俊】没有手牌，无法拼点`)
            return
        }
        const candidates = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => g.alive && i !== selfIdx && g.hand.length > 0)
            .map(({ i }) => i)
        if (candidates.length === 0) {
            addLog(state, `【${name}】【雅俊】没有可以拼点的其他角色`)
            return
        }
        // 发动时已经点好对手与拼点牌：直接开拼，不再二次询问
        const pickedIdx = (data.targetIndices as number[] | undefined)?.[0]
        const pickedCardId = (data.cardIds as string[] | undefined)?.[0]
        if (typeof pickedIdx === 'number' && pickedCardId) {
            const pickedOpponent = state.generals[pickedIdx]
            if (pickedOpponent?.alive
                && pindianStartWithCard(state, general, pickedOpponent, 'cuiyan_yajun', '雅俊', pickedCardId)) {
                addLog(state, `【${name}】【雅俊】与【${getGeneralName(pickedOpponent)}】拼点`)
                return
            }
        }
        askChooseTarget(state, general, 'cuiyan_yajun_target', '雅俊',
            '选择一名其他角色拼点', candidates)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|cuiyan_yajun_place': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const name = getGeneralName(general)
        state.pendingResponseQueue.shift()
        if (!action || !action.startsWith('place:')) {
            addLog(state, `【${name}】【雅俊】不将拼点牌置于牌堆顶`)
            return
        }
        const placeId = action.slice(6)
        const placeIdx = state.discard.findIndex(c => c.id === placeId)
        if (placeIdx < 0) return
        const placeCard = state.discard.splice(placeIdx, 1)[0]
        state.deck.unshift(placeCard)
        addLog(state, `【${name}】【雅俊】将${cardFullName(placeCard)}置于牌堆顶`)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|cuiyan_zundi_move': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const name = getGeneralName(general)
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') {
            addLog(state, `【${name}】【尊嫡】放弃移动场上的牌`)
            return
        }
        const sources = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive
                && (Object.values(g.equip).some(Boolean) || g.judgeZone.length > 0))
            .map(({ i }) => i)
        if (sources.length === 0) {
            addLog(state, `【${name}】【尊嫡】场上没有可移动的牌`)
            return
        }
        askChooseTarget(state, general, 'cuiyan_zundi_move_src', '尊嫡',
            '选择要移动谁场上的牌', sources)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|wanghun_zu_chenya': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const skillId = ctx.skillId as string | undefined
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action === 'decline') return
        const targetUser = state.generals[(ctx.chenyaTargetIndex as number) ?? -1]
        const x = (ctx.wanghun_zu_chenya_nameLength as number) ?? 0
        if (!targetUser?.alive || x <= 0) return
        const candidates = targetUser.hand.filter(c => cardNameLength(c) === x)
        if (candidates.length === 0) return
        askPickCard(state, targetUser,
            skillId === 'wanghun_zu_chenya' ? 'wanghun_zu_chenya_pick' : 'wanglun_zu_jianyuan_pick',
            skillId === 'wanghun_zu_chenya' ? '沉雅' : '简远',
            `重铸任意张牌名字数为${x}的牌（可选${candidates.length}张）`, {
            count: candidates.length,
            mode: 'recast',
            candidateCardIds: candidates.map(c => c.id),
            extra: { wanghun_zu_chenya_nameLength: x },
        })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|wanghun_zu_fuxun': (state, general, pending, data) => {
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action !== 'fuxun_gain' && action !== 'fuxun_give') return
        const mode: 'gain' | 'give' = action === 'fuxun_gain' ? 'gain' : 'give'
        const candidates = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive && g !== general && (mode === 'give' || g.hand.length > 0))
            .map(({ i }) => i)
        if (candidates.length === 0) return
        askChooseTarget(state, general, 'wanghun_zu_fuxun_target', '抚循',
            mode === 'gain' ? '选择获得其一张手牌的角色' : '选择交给其一张手牌的角色',
            candidates, { wanghun_zu_fuxun_mode: mode })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|wanghun_zu_fuxun_convert': (state, general, pending, data) => {
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action !== 'slash' && action !== 'peach' && action !== 'wine') return
        if (general.hand.length === 0) return
        askPickCard(state, general, 'wanghun_zu_fuxun_convert_cost', '抚循',
            '选择一张牌当作基本牌使用', {
            count: 1,
            mode: 'discard',
            extra: { wanghun_zu_fuxun_convertName: action },
        })
        return
    },

    'SKILL_CHOOSE_TARGET|cuiyan_yajun_target': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const singleIdx = data.targetIndex as number | undefined
        const name = getGeneralName(general)
        const selfIdx = indexOfGeneral(state, general)
        state.pendingResponseQueue.shift()
        const opponents = (ctx.candidateIndices as number[]) ?? []
        const pickIdx = singleIdx !== undefined && opponents.includes(singleIdx)
            ? singleIdx : opponents.find(i => state.generals[i]?.alive)
        const opponent = pickIdx === undefined ? undefined : state.generals[pickIdx]
        if (!opponent?.alive || opponent.hand.length === 0) {
            addLog(state, `【${name}】【雅俊】没有可以拼点的角色`)
            return
        }
        const handIds = general.hand.map(c => c.id)
        if (handIds.length === 0) {
            addLog(state, `【${name}】【雅俊】没有手牌，无法拼点`)
            return
        }
        state.pindian = {
            initiatorIndex: selfIdx,
            opponentIndex: pickIdx!,
            skillId: 'cuiyan_yajun',
            skillName: '雅俊',
            stage: 'initiator',
        }
        if (askJibianIfNeeded(state)) return
        askPickCard(state, general, 'pindian', '雅俊',
            `与【${getGeneralName(opponent)}】拼点：选择一张手牌`,
            { count: 1, mode: 'pindian', candidateCardIds: handIds, extra: { pindianStage: 'initiator' } })
        return
    },

    'SKILL_CHOOSE_TARGET|cuiyan_zundi_move_dst': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const singleIdx = data.targetIndex as number | undefined
        const name = getGeneralName(general)
        const candidates = (ctx.candidateIndices as number[]) ?? []
        const destIdx = singleIdx !== undefined && candidates.includes(singleIdx)
            ? singleIdx : candidates[0]
        const srcIdx = ctx.cuiyan_zundi_moveSource
        state.pendingResponseQueue.shift()
        if (srcIdx === undefined || destIdx === undefined) return
        if (!state.generals[srcIdx]?.alive || !state.generals[destIdx]?.alive) {
            addLog(state, `【${name}】【尊嫡】目标已阵亡`)
            return
        }
        pushFieldMoveCardPick(state, general, srcIdx, destIdx, 'zundi')
        return
    },

    'SKILL_CHOOSE_TARGET|cuiyan_zundi_move_src': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const singleIdx = data.targetIndex as number | undefined
        const name = getGeneralName(general)
        const candidates = (ctx.candidateIndices as number[]) ?? []
        const srcIdx = singleIdx !== undefined && candidates.includes(singleIdx)
            ? singleIdx : candidates[0]
        const src = srcIdx === undefined ? undefined : state.generals[srcIdx]
        if (srcIdx === undefined || !src?.alive
            || (!Object.values(src.equip).some(Boolean) && src.judgeZone.length === 0)) {
            state.pendingResponseQueue.shift()
            addLog(state, `【${name}】【尊嫡】没有可移动的牌`)
            return
        }
        state.pendingResponseQueue.shift()
        if (!pushFieldMoveDest(state, general, srcIdx, 'zundi')) {
            addLog(state, `【${name}】【尊嫡】没有可以接受这张牌的角色`)
            return
        }
        return
    },

    'SKILL_CHOOSE_TARGET|wanghun_zu_fuxun_slash_target': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const targetIdx = data.targetIndex as number | undefined
        if (targetIdx === undefined) return
        const target = state.generals[targetIdx]
        if (!target?.alive) return
        const costId = ctx.wanghun_zu_fuxun_costCardId as string | undefined
        state.pendingResponseQueue.shift()
        const cost = costId ? general.hand.find(c => c.id === costId) : undefined
        if (!cost) {
            addLog(state, `【${getGeneralName(general)}】【抚循】的代价牌已失效，转化取消`)
            return
        }
        general.hand.splice(general.hand.indexOf(cost), 1)
        enterDiscardPile(state, cost)
        useVirtualSlash(state, general, targetIdx, { label: '（抚循）' })
        return
    },

    'SKILL_CHOOSE_TARGET|wanghun_zu_fuxun_target': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const targetIdx = data.targetIndex as number | undefined
        state.pendingResponseQueue.shift()
        if (targetIdx === undefined) return
        const target = state.generals[targetIdx]
        if (!target?.alive || target === general) return
        if (!general.skillsUsedThisTurn.includes('wanghun_zu_fuxun')) general.skillsUsedThisTurn.push('wanghun_zu_fuxun')
        if (ctx.wanghun_zu_fuxun_mode === 'gain') {
            if (target.hand.length === 0) return
            const pick = target.hand[randomInt(target.hand.length)]
            target.hand.splice(target.hand.indexOf(pick), 1)
            general.hand.push(pick)
            addLog(state, `【${getGeneralName(general)}】【抚循】获得【${getGeneralName(target)}】的一张手牌`)
            offerFuxunConvert(state, general, target, 'gain')
            return
        }
        if (general.hand.length === 0) return
        askPickCard(state, general, 'wanghun_zu_fuxun_give', '抚循',
            `交给【${getGeneralName(target)}】一张手牌`, {
            count: 1,
            mode: 'give',
            extra: { wanghun_zu_fuxun_giveToIndex: targetIdx, exactCount: true },
        })
        return
    },

    'SKILL_PICK_CARD|chenqun_zu_gezhi_self': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        const ids = [...new Set((data.cardIds as string[] | undefined)
            ?? (data.cardId ? [data.cardId as string] : []))]
        if (action === 'decline') {
            state.pendingResponseQueue.shift()
            return
        }
        const source = state.generals[(ctx.chenqun_zu_gezhi_sourceIndex as number) ?? -1]
        const card = ids[0] ? findCardInHandOrEquip(general, ids[0]) : undefined
        if (!card) return { error: '请选择一张牌' }
        if (!source?.alive) return
        state.pendingResponseQueue.shift()
        const removed = removeCardFromHandOrEquip(state, general, card.id)
        if ('error' in removed) return removed
        finishGezhiDiscard(state, general, source, removed)
        return
    },

    'SKILL_PICK_CARD|chenqun_zu_mingdian_pick': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ids = [...new Set((data.cardIds as string[] | undefined)
            ?? (data.cardId ? [data.cardId as string] : []))]
        if (action === 'decline') {
            state.pendingResponseQueue.shift()
            return
        }
        if (ids.length === 0) return { error: '请选择至少一张要重铸的基本牌' }
        state.pendingResponseQueue.shift()
        return resolveMingdian(state, general, ids)
    },

    'SKILL_PICK_CARD|cuiyan_zundi_move_card': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const name = getGeneralName(general)
        const cardIds = (data.cardIds as string[] | undefined)
            ?? (data.cardId ? [data.cardId as string] : [])
        const cardId = cardIds[0]
        const allowed = ctx.candidateCardIds ?? []
        if (!cardId || !allowed.includes(cardId)) {
            return { error: '请选择要移动的牌' }
        }
        const srcIdx = ctx.cuiyan_zundi_moveSource
        const destIdx = ctx.cuiyan_zundi_moveDest
        state.pendingResponseQueue.shift()
        if (srcIdx === undefined || destIdx === undefined) return
        if (!applyFieldMove(state, general, srcIdx, destIdx, cardId, '尊嫡')) {
            addLog(state, `【${name}】【尊嫡】这张牌已无法移动到目标区域`)
        }
        return
    },

    'SKILL_PICK_CARD|wanghun_zu_chenya_pick': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const skillId = ctx.skillId as string | undefined
        const action = data.action as string | undefined
        const ids = [...new Set((data.cardIds as string[] | undefined)
            ?? (data.cardId ? [data.cardId as string] : []))]
        if (action === 'decline') {
            state.pendingResponseQueue.shift()
            return
        }
        if (ids.length === 0) return { error: '请选择至少一张要重铸的牌' }
        const x = (ctx.wanghun_zu_chenya_nameLength as number) ?? 0
        const picked: Card[] = []
        for (const id of ids) {
            const card = general.hand.find(c => c.id === id)
            if (!card) return { error: '选择的牌不在手牌中' }
            if (cardNameLength(card) !== x) return { error: `只能重铸牌名字数为${x}的牌` }
            picked.push(card)
        }
        state.pendingResponseQueue.shift()
        for (const card of picked) {
            const idx = general.hand.indexOf(card)
            if (idx >= 0) general.hand.splice(idx, 1)
            enterDiscardPile(state, card)
        }
        const drawn = drawForGeneral(state, general, picked.length)
        general.hand.push(...drawn)
        const skillName = skillId === 'wanghun_zu_chenya_pick' ? '沉雅' : '简远'
        addLog(state, `【${getGeneralName(general)}】【${skillName}】重铸${picked.length}张牌，摸${drawn.length}张牌`)
        for (const card of picked) notifyRecast(state, general, card)
        return
    },

    'SKILL_PICK_CARD|wanghun_zu_fuxun_convert_cost': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        const ids = [...new Set((data.cardIds as string[] | undefined)
            ?? (data.cardId ? [data.cardId as string] : []))]
        if (action === 'decline') {
            state.pendingResponseQueue.shift()
            return
        }
        const card = general.hand.find(c => c.id === ids[0])
        if (!card) return { error: '请选择一张手牌' }
        const name = ctx.wanghun_zu_fuxun_convertName as string
        if (name === 'wine') {
            state.pendingResponseQueue.shift()
            general.hand.splice(general.hand.indexOf(card), 1)
            enterDiscardPile(state, card)
            markWineUsed(state, general)
            addLog(state, `【${getGeneralName(general)}】【抚循】将${cardFullName(card)}当【酒】使用`)
            return
        }
        if (name === 'peach') {
            state.pendingResponseQueue.shift()
            general.hand.splice(general.hand.indexOf(card), 1)
            enterDiscardPile(state, card)
            recoverHp(state, general, 1)
            markBasicUsed(general, BasicCardName.PEACH)
            addLog(state, `【${getGeneralName(general)}】【抚循】将${cardFullName(card)}当【桃】使用，回复至 ${general.hp}/${general.maxHp}`)
            return
        }
        const candidates = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive && g !== general
                && getAttackRange(general, g, state.generals).inRange
                && !kongchengBlocksTarget(g))
            .map(({ i }) => i)
        if (candidates.length === 0) {
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(general)}】【抚循】没有合法目标，无法使用【杀】`)
            return
        }
        state.pendingResponseQueue.shift()
        askChooseTarget(state, general, 'wanghun_zu_fuxun_slash_target', '抚循',
            '选择【杀】的目标（受距离限制）', candidates, { wanghun_zu_fuxun_costCardId: card.id })
        return
    },

    'SKILL_PICK_CARD|wanghun_zu_fuxun_give': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        const ids = [...new Set((data.cardIds as string[] | undefined)
            ?? (data.cardId ? [data.cardId as string] : []))]
        state.pendingResponseQueue.shift()
        if (action === 'decline') return
        const card = general.hand.find(c => c.id === ids[0])
        const to = state.generals[(ctx.wanghun_zu_fuxun_giveToIndex as number) ?? -1]
        if (!card || !to?.alive) return { error: '请选择一张手牌' }
        general.hand.splice(general.hand.indexOf(card), 1)
        to.hand.push(card)
        addLog(state, `【${getGeneralName(general)}】【抚循】将一张手牌交给【${getGeneralName(to)}】`)
        offerFuxunConvert(state, general, to, 'give')
        return
    },

}

/** 天命（刘协）：自己与体力最高的另一名角色共用同一套弃牌摸牌结算 */
export function handleLiuxieTianmingPick(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): void {
    const ctx = pendingCtx(pending)
    const cardIds = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    state.pendingResponseQueue.shift()
    let discarded = 0
    for (const id of cardIds) {
        const res = removeCardFromHandOrEquip(state, general, id)
        if (!('error' in res)) discarded++
    }
    const n = drawCardsForGeneral(state, general, 2)
    addLog(state, `【${getGeneralName(general)}】【天命】弃置${discarded}张牌，摸${n}张牌`)
    if (ctx.skillId === 'liuxie_tianming') {
        const maxHp = Math.max(...state.generals.filter(g => g.alive && g !== general).map(g => g.hp))
        const candidates = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive && g !== general && g.hp === maxHp)
        if (candidates.length === 1 && hasAnyCardInAreas(candidates[0].g)) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: candidates[0].i,
                context: {
                    skillId: 'liuxie_tianming_other', skillName: '天命',
                    description: '你可以弃置两张牌（不足则全弃）并摸两张牌',
                },
            })
        }
    }
}

/** 先辅：目标回复体力后 */
let xianfuHealDepth = 0
export function triggerXianfuHeal(state: GameState, healed: GeneralInstance, amount: number): void {
    if (amount <= 0) return
    for (const owner of state.generals) {
        if (!owner.alive || owner === healed) continue
        if (!hasSkill(owner, 'xizhicai_xianfu')) continue
        if (owner.xianfuIndex !== indexOfGeneral(state, healed)) continue
        // 直接调用 recoverHp 会再次进钩子；用深度计数器挡住，避免两个戏志才互指时递归
        xianfuHealDepth++
        try {
            recoverHp(state, owner, amount)
        } finally {
            xianfuHealDepth--
        }
        addLog(state, `【${getGeneralName(owner)}】【先辅】：【${getGeneralName(healed)}】回复${amount}点体力，其回复等量体力（${owner.hp}/${owner.maxHp}）`)
    }
}

/** 回复体力统一钩子：除了陈情这类显式调用，任何来源（含【狂骨】等技能）都要触发先辅 */
registerHealHook((state, target, healed) => {
    if (xianfuHealDepth > 0) return
    triggerXianfuHeal(state, target, healed)
})
