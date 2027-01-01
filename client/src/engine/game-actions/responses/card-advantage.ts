import { enterDiscardPile } from '../card-loss-hooks'
/** 牌差类武将的响应条目与结算：按「武将流派」归口，见 general-archetypes.ts */
import type { ResponseHandler } from '../../skill-registry'
import { registerSkillResponse } from '../../skill-registry'
import { pushPickOwnCardAsk, takePickedCardIds } from '../pick-card-ask'
import { categoryNameOf } from './shared'
import { cardFullName } from '../../card-utils'
import { addLog, getAttackRange, getHandLimit } from '../../game-state'
import { getGeneralName } from '../../generals'
import { pendingCtx } from '../../pending-context'
import { continueFromPrepPhase } from '../../turn-manager'
import { GOUDE_DISCARD_HAND, GOUDE_DRAW, clearCentralMark, detachCardFromHandOrEquip, aliveGeneralIndices, indexOfGeneral, isLimitedSkillSpent, kingdomOf, lowValueCard, recoverHp, sameClan, findCardInHandOrEquip, virtualCardRegistry } from '../base'
import { borrowSwordPairOk, cardUseInfoOutsideAction, quoteVirtualUse } from '../../legal-actions'
import { removeCardFromHandOrEquip } from '../damage'
import { duanchangSkillOptions } from '../damage'
import { Card, GameState, GeneralInstance, ResponseType, TrickCardName } from 'sgsoffline-shared'
import { cardDisplayName } from '../../card-utils'
import { type PendingContext } from '../../pending-context'
import { continueEndPhase } from '../../turn-manager'
import { finishTurn } from '../../turn-manager'
import { askChooseTarget, dealDamage, drawForGeneral, loseHp, triggerDamagePassiveSkills, triggerJuejing } from '../damage'
import { CHENGQI_SELF_NAMES, continuePlayPhaseEnd, applyJieli, applyJieliPick, chengqiTargetsOf } from '../response-impls'
import { CHENGQI_AOE_NAMES, CHENGQI_NAMES, continueGaoshi, finishHuanghan, performChengqiUse, resolveBaozu, resolveHuanghan, resolveGaoshi, useGaoshiCard, resolveJianji, resolveLilunRecast, useLilunCard, useShixiRecord, shixiMakeVirtualCard, SHIXI_RECORDABLE_TRICKS } from '../skill-resolve'
import { resolveGuanguViewCount } from '../zhongyan-zu-skills'
import { GOUDE_KINGDOM, GOUDE_SLASH, advanceTurnGuarded } from '../skill-core'
import { KINGDOM_NAMES, currentPhaseKey } from '../base'
import { discardRandomHandCardOf } from '../respond'
import { flipGeneral, gainRandomTrickCard, resolveXieshu } from '../respond-tail'
import { markDaili } from '../expansion-cards'
import { pindianStart } from '../pindian'
import { useVirtualSlash } from '../card-play-tail'
import { weishuSelfDrawIds } from '../skill-hooks'
import { askPickCard, drawCardsForGeneral } from '../responses/shared'
/** 泽烈确认（族陆郁生/族陆景/族陆康/族陆昙 共用） */
const handleZelieConfirm: ResponseHandler = (state, general, pending, data) => {
    const action = String(data.action ?? '')
    state.pendingResponseQueue.shift()
    const m = action.match(/^zelie_(\d+)_(draw|discard)$/)
    if (!m) return
    const idx = Number(m[1])
    const mode = m[2]
    const target = state.generals[idx]
    if (!target?.alive) return
    if (mode === 'discard') {
        target.zeliePenaltyTurn = state.turnSerial
        addLog(state, `【${getGeneralName(general)}】【泽烈】令【${getGeneralName(target)}】下次弃牌后额外弃一张`)
        return
    }
    target.zelieBonusTurn = state.turnSerial
    addLog(state, `【${getGeneralName(general)}】【泽烈】令【${getGeneralName(target)}】下次摸牌后额外摸一张`)
    return
}

export const CARD_ADVANTAGE_RESPONSES: Record<string, ResponseHandler> = {
    'SKILL_CHOOSE_TARGET|wuxian_zu_muyin_target': (state, general, pending, data) => {
        const targetIdx = data.targetIndex as number | undefined
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        if (targetIdx !== undefined) {
            const allowed = ctx.candidateIndices
            const inCandidates = !Array.isArray(allowed) || allowed.includes(targetIdx)
            const picked = state.generals[targetIdx]
            const maxLimit = Math.max(...state.generals.filter(g => g.alive).map(g => getHandLimit(g, state.generals)))
            // 只能选当前手牌上限不为全场最大、且属于本次询问候选的同族角色；
            // 客户端硬塞一个已被顶成全场最大的同族也不能白吃 +1。
            if (inCandidates && picked?.alive && sameClan(general, picked)
                && getHandLimit(picked, state.generals) < maxLimit) {
                picked.muyinBonus = (picked.muyinBonus ?? 0) + 1
                addLog(state, `【${getGeneralName(general)}】【穆荫】令【${getGeneralName(picked)}】手牌上限+1`)
            }
        }
        // 穆荫在准备阶段最前面询问；结算完继续推进准备阶段
        continueFromPrepPhase(state)
        return
    },

    'SKILL_PICK_CARD|chenlin_bifa': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        const cardIds = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
        const selfIdx = indexOfGeneral(state, general)
        state.pendingResponseQueue.shift()
        if (action === 'decline') return
        const targetIdx = ctx.chenlin_bifa_targetIndex as number
        const target = state.generals[targetIdx]
        if (!target?.alive || cardIds.length === 0) return
        const taken = detachCardFromHandOrEquip(state, general, cardIds[0])
        if ('error' in taken) return
        target.bifaCards = [...(target.bifaCards ?? []), taken]
        target.bifaSourceIndex = selfIdx
        addLog(state, `【${getGeneralName(general)}】【笔伐】将${cardFullName(taken)}扣置于【${getGeneralName(target)}】的武将牌上`)
        return
    },

    'SKILL_PICK_CARD|chenlin_bifa_start_give': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        const cardIds = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
        state.pendingResponseQueue.shift()
        if (action === 'decline') return
        const cardId = ctx.chenlin_bifa_cardId as string
        const cards = general.bifaCards ?? []
        const bifa = cards.find(c => c.id === cardId)
        const source = state.generals[general.bifaSourceIndex ?? -1]
        if (!bifa || !source || cardIds.length === 0) return
        const given = detachCardFromHandOrEquip(state, general, cardIds[0])
        if ('error' in given) return
        source.hand.push(given)
        general.bifaCards = cards.filter(c => c.id !== cardId)
        general.hand.push(bifa)
        addLog(state, `【${getGeneralName(general)}】将${cardFullName(given)}交给【${getGeneralName(source)}】，获得【笔伐】牌${cardFullName(bifa)}`)
        if ((general.bifaCards?.length ?? 0) > 0) triggerBifaTurnStart(state, general)
        return
    },

    'SKILL_PICK_CARD|chenlin_songci_discard': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        const cardIds = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
        const cnt = Math.max(1, (ctx.count as number) ?? 2)
        // 颂词是「须弃置两张」：少一张不放行，也不允许放弃。
        // 以前这里只丢「选中几张就弃几张」，AI 通用分支只给 1 张，于是「须弃 2 张」实际只弃 1 张。
        const picked = cardIds.filter(id => general.hand.some(c => c.id === id)).slice(0, cnt)
        if (action === 'decline') return { error: `【颂词】须弃置${cnt}张手牌，不能放弃` }
        if (picked.length < cnt) return { error: `【颂词】须弃置${cnt}张手牌（已选${picked.length}张）` }
        state.pendingResponseQueue.shift()
        let discarded = 0
        for (const id of picked) {
            const res = removeCardFromHandOrEquip(state, general, id)
            if (!('error' in res)) discarded++
        }
        addLog(state, `【${getGeneralName(general)}】【颂词】弃置${discarded}张牌`)
        return
    },

    'SKILL_PICK_CARD|lifeng_tunchu': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const cardIds = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
        // 文本是「将若干张手牌置于武将牌上」：若干张 = 至少 1 张；不想发动已在确认阶段点不发动
        if (action === 'decline' || cardIds.length === 0) {
            return { error: '请选择至少一张手牌置于武将牌上（不想发动请点不发动）' }
        }
        if (cardIds.some(id => !general.hand.some(c => c.id === id))) {
            return { error: '只能选择手牌' }
        }
        state.pendingResponseQueue.shift()
        const placed: Card[] = []
        for (const id of cardIds) {
            const taken = detachCardFromHandOrEquip(state, general, id)
            if (!('error' in taken)) placed.push(taken)
        }
        general.liangCards = [...(general.liangCards ?? []), ...placed]
        addLog(state, `【${getGeneralName(general)}】【屯储】将${placed.length}张手牌置于武将牌上称为“粮”`)
        // 屯储在出牌阶段结束时询问：结算完继续进入弃牌阶段
        continuePlayPhaseEnd(state, general)
        return
    },

    // ── 多摸牌 ──
    'SKILL_ACTIVATE_CONFIRM|chenlin_bifa': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const selfIdx = indexOfGeneral(state, general)
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        // 改版后不再先摸一张牌（generals.ts：结束阶段，你可以将一张牌扣置于…）
        const cands = aliveGeneralIndices(state, g => g !== general && (g.bifaCards?.length ?? 0) === 0)
        if (cands.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: selfIdx,
            context: {
                skillId: 'chenlin_bifa', skillName: '笔伐',
                description: '选择一名没有“笔伐”牌的其他角色',
                candidateIndices: cands, chenlin_bifa_stage: 'target', endPhaseSkill: true,
            },
        })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|chenlin_bifa_start': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        const selfIdx = indexOfGeneral(state, general)
        state.pendingResponseQueue.shift()
        const cardId = ctx.chenlin_bifa_cardId as string
        const cards = general.bifaCards ?? []
        const card = cards.find(c => c.id === cardId)
        if (!card) return
        if (action === 'give') {
            const sameCat = general.hand.filter(c => c.category === card.category)
            if (sameCat.length === 0) return
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_PICK_CARD,
                targetGeneralIndex: selfIdx,
                context: {
                    skillId: 'chenlin_bifa_start_give', skillName: '笔伐',
                    description: '选择一张同类别手牌交出', count: 1, mode: 'discard',
                    candidateCardIds: sameCat.map(c => c.id), chenlin_bifa_cardId: card.id,
                },
            })
            return
        }
        general.bifaCards = cards.filter(c => c.id !== card.id)
        enterDiscardPile(state, card)
        addLog(state, `【${getGeneralName(general)}】移去【笔伐】牌${cardFullName(card)}，失去1点体力`)
        loseHp(state, general, 1)
        if ((general.bifaCards?.length ?? 0) > 0) triggerBifaTurnStart(state, general)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|lifeng_shuliang': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        const liang = general.liangCards ?? []
        if (action !== 'confirm' || liang.length === 0) {
            // 结束阶段的询问（无论发动与否）都必须把回合推进走，否则整局停在 TURN_END
            continueEndPhase(state)
            return
        }
        const [used] = liang.splice(0, 1)
        general.liangCards = [...liang]
        enterDiscardPile(state, used)
        const target = state.generals[ctx.lifeng_shuliang_targetIndex as number]
        if (target?.alive) {
            const n = drawCardsForGeneral(state, target, 2)
            addLog(state, `【${getGeneralName(general)}】发动【输粮】，移去一张“粮”，【${getGeneralName(target)}】摸${n}张牌`)
        }
        continueEndPhase(state)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|lifeng_tunchu': (state, general, pending, data) => {
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action !== 'confirm' || general.hand.length === 0) {
            continuePlayPhaseEnd(state, general)
            return
        }
        askPickCard(state, general, 'lifeng_tunchu', '屯储',
            '选择若干张手牌置于武将牌上称为“粮”（至少 1 张）',
            { count: general.hand.length, mode: 'tunchu', extra: { tunchuPlace: true, minCount: 1, mandatory: true } })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|lu_zu_zelie': handleZelieConfirm,
    'SKILL_ACTIVATE_CONFIRM|lutan_zu_zelie': handleZelieConfirm,

    'SKILL_ACTIVATE_CONFIRM|luoxian_daili': (state, general, pending, data) => {
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action !== 'flip') return
        flipGeneral(state, general, '带砺')
        const dlDrawn = drawForGeneral(state, general, 3)
        general.hand.push(...dlDrawn)
        markDaili(state, general, dlDrawn)
        addLog(state, `【${getGeneralName(general)}】【带砺】摸${dlDrawn.length}张牌并展示之`)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|luyusheng_zu_shixi': (state, general, pending, data) => {
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (!action?.startsWith('shixi_')) return
        const suit = action.slice(6)
        const record = (general.shixiRecords ?? []).find(r => r.suit === suit)
        if (!record) return
        if (!SHIXI_RECORDABLE_TRICKS.includes(record.name)) {
            addLog(state, `【${getGeneralName(general)}】【拾昔】记录的不是单目标普通锦囊，无法视为使用`)
            return
        }
        const selfIdx = indexOfGeneral(state, general)
        if (!general.hand.some(c => String(c.suit) === suit)) {
            addLog(state, `【${getGeneralName(general)}】【拾昔】手中没有对应花色的牌，无法视为使用`)
            return
        }
        if (record.name === 'draw_two') {
            useShixiRecord(state, general, suit, [])
            return
        }
        const vc = shixiMakeVirtualCard(state, general, suit, record.name)
        let candidates: number[] = []
        if (record.name === 'borrow_sword') {
            candidates = state.generals
                .map((_, i) => i)
                .filter(i => state.generals[i]?.alive && i !== selfIdx
                    && state.generals.some((_, j) => j !== i && borrowSwordPairOk(state, general, vc, i, j)))
        } else {
            const info = quoteVirtualUse(state, general, vc)
            candidates = info.usable ? info.targets : []
        }
        virtualCardRegistry.delete(vc.id)
        if (candidates.length === 0) {
            addLog(state, `【${getGeneralName(general)}】【拾昔】没有合法目标`)
            return
        }
        askChooseTarget(state, general, 'luyusheng_zu_shixi_target', '拾昔',
            record.name === 'borrow_sword' ? '选择持有武器且可成为【借刀杀人】第一目标的角色' : '选择此记录牌的目标',
            candidates, { luyusheng_zu_shixi_suit: suit, luyusheng_zu_shixi_name: record.name })
        return
    },

    // luyusheng_zu_shixi_target：askChooseTarget 产生的是 SKILL_CHOOSE_TARGET

    // 断肠（界蔡文姬）：蔡文姬指定一名角色，由该角色选择失去一个技能
    'SKILL_CHOOSE_TARGET|caiwenji_jie_duanchang_target': (state, general, pending, data) => {
        const targetIdx = data.targetIndex as number | undefined
        state.pendingResponseQueue.shift()
        if (targetIdx === undefined) return
        const victim = state.generals[targetIdx]
        if (!victim?.alive || victim === general) return
        const options = duanchangSkillOptions(victim)
        if (options.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: targetIdx,
            context: {
                skillId: 'caiwenji_jie_duanchang', skillName: '断肠',
                description: `【${getGeneralName(general)}】的【断肠】：选择失去一个武将技能`,
                options,
            },
        })
        addLog(state, `【${getGeneralName(general)}】【断肠】指定【${getGeneralName(victim)}】，其选择失去一个技能`)
        return
    },

    'SKILL_CHOOSE_TARGET|dengzhi_sujian_target': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const targetIdx = data.targetIndex as number | undefined
        const count = Math.max(0, (ctx.dengzhi_sujian_target_count as number) ?? 0)
        state.pendingResponseQueue.shift()
        const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
        if (!target?.alive || target === general) {
            finishTurn(state)
            return
        }
        // 弃置哪名角色的哪些牌由邓芝自己选（至多等量张、可不弃）
        const sjPool = [
            ...target.hand,
            ...Object.values(target.equip).filter((c): c is Card => !!c),
        ]
        if (sjPool.length === 0) {
            finishTurn(state)
            return
        }
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'dengzhi_sujian_discard',
                skillName: '素俭',
                description: `选择弃置【${getGeneralName(target)}】的至多${Math.min(count, sjPool.length)}张牌（可不弃）`,
                count: Math.min(count, sjPool.length),
                minCount: 0,
                candidateCardIds: sjPool.map(c => c.id),
                dengzhi_sujian_targetIndex: targetIdx,
            },
        })
        return
    },
    'SKILL_ACTIVATE_CONFIRM|mengda_goude': (state, general, pending, data) => {
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        const itemBit = Number(action)
        if (!itemBit || Number.isNaN(itemBit)) return
        general.goudeMask = (general.goudeMask ?? 0) | itemBit
        if (itemBit === GOUDE_DRAW) {
            const gdDrawn = drawForGeneral(state, general, 1)
            general.hand.push(...gdDrawn)
            addLog(state, `【${getGeneralName(general)}】【苟得】摸${gdDrawn.length}张牌`)
            return
        }
        if (itemBit === GOUDE_DISCARD_HAND) {
            const gdVictim = state.generals
                .filter(c => c.alive && c !== general && c.hand.length > 0)
                .sort((a, b) => b.hand.length - a.hand.length)[0]
            if (!gdVictim) return
            discardRandomHandCardOf(state, general, gdVictim)
            addLog(state, `【${getGeneralName(general)}】【苟得】弃置【${getGeneralName(gdVictim)}】的一张手牌`)
            return
        }
        if (itemBit === GOUDE_SLASH) {
            const gdTarget = state.generals
                .filter(c => c.alive && c !== general)
                .sort((a, b) => {
                    const ea = a.faction === general.faction ? 1 : 0
                    const eb = b.faction === general.faction ? 1 : 0
                    if (ea !== eb) return ea - eb
                    return a.hp - b.hp
                })[0]
            if (!gdTarget) return
            useVirtualSlash(state, general, state.generals.indexOf(gdTarget), { label: '（苟得）' })
            return
        }
        if (itemBit === GOUDE_KINGDOM) {
            const gdKingdoms: ('wei' | 'shu' | 'wu' | 'qun')[] = ['wei', 'shu', 'wu', 'qun']
            const gdCurrent = kingdomOf(general)
            const gdNext = gdKingdoms[((gdKingdoms as string[]).indexOf(gdCurrent) + 1) % gdKingdoms.length]
            general.kingdomOverride = gdNext
            addLog(state, `【${getGeneralName(general)}】【苟得】变更势力：${KINGDOM_NAMES[gdCurrent as string] ?? gdCurrent} → ${KINGDOM_NAMES[gdNext]}`)
            return
        }
        return
    },

    'SKILL_ACTIVATE_CONFIRM|shamoke_jili': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        const n = drawCardsForGeneral(state, general, (ctx.shamoke_jili_count as number) ?? 0)
        addLog(state, `【${getGeneralName(general)}】发动【蒺藜】，摸${n}张牌`)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|wuxian_zu_yirong_choice': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        const limit = Math.max(0, (ctx.wuxian_zu_yirong_limit as number) ?? 0)
        const handCount = general.hand.length
        if (action === 'draw') {
            // 手牌已经多于上限时只能「弃至上限」（也就不能选摸至）；
            // 手牌等于上限时两个分支都成立：不摸/不弃，只改上限。
            if (handCount > limit) return
            if (handCount < limit) {
                const drawn = drawForGeneral(state, general, limit - handCount)
                general.hand.push(...drawn)
            }
            general.handLimitDelta = (general.handLimitDelta ?? 0) - 1
            addLog(state, `【${getGeneralName(general)}】【移荣】摸至${limit}张，手牌上限-1`)
            return
        }
        if (action !== 'discard') return
        if (handCount < limit) return
        // 弃至 limit 张：弃哪几张由本人挑（原来按 value 代弃）
        const yrDrop = handCount - limit
        if (yrDrop > 0 && pushPickOwnCardAsk(state, general, {
            skillId: 'wuxian_zu_yirong_discard',
            skillName: '移荣',
            description: `【移荣】选择${yrDrop}张手牌弃置（手牌数弃至${limit}张）`,
            count: yrDrop,
            allowEquip: false,
        })) {
            general.handLimitDelta = (general.handLimitDelta ?? 0) + 1
            addLog(state, `【${getGeneralName(general)}】【移荣】选择${yrDrop}张手牌弃置至${limit}张，手牌上限+1`)
            return
        }
        if (yrDrop > 0) return
        general.handLimitDelta = (general.handLimitDelta ?? 0) + 1
        addLog(state, `【${getGeneralName(general)}】【移荣】弃至${limit}张，手牌上限+1`)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|yanghu_huaiyuan_option': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        const targetIdx = ctx.yanghu_huaiyuan_option_targetIndex
        const target = targetIdx === undefined ? undefined : state.generals[targetIdx]
        if (!target?.alive) return
        const action = data.action as string | undefined
        if (action === 'limit') {
            target.huaiyuanHandLimit = (target.huaiyuanHandLimit ?? 0) + 1
            addLog(state, `【${getGeneralName(general)}】【怀远】令【${getGeneralName(target)}】手牌上限+1（累计+${target.huaiyuanHandLimit}）`)
        } else if (action === 'range') {
            target.huaiyuanRange = (target.huaiyuanRange ?? 0) + 1
            addLog(state, `【${getGeneralName(general)}】【怀远】令【${getGeneralName(target)}】攻击范围+1（累计+${target.huaiyuanRange}）`)
        } else if (action === 'draw') {
            const drawn = drawForGeneral(state, target, 1)
            target.hand.push(...drawn)
            addLog(state, `【${getGeneralName(general)}】【怀远】令【${getGeneralName(target)}】摸${drawn.length}张牌`)
        }
    },

    'SKILL_ACTIVATE_CONFIRM|zhonghui_zu_baozu': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const skillId = (ctx?.skillId as string | undefined) ?? ''
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        const dyingIdx = (ctx.baozuTargetIndex as number) ?? -1
        resolveBaozu(state, general, (ctx.baozuSkillId as string) ?? skillId, dyingIdx)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|zhongyan_zu_baozu': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const skillId = (ctx?.skillId as string | undefined) ?? ''
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        const dyingIdx = (ctx.baozuTargetIndex as number) ?? -1
        resolveBaozu(state, general, (ctx.baozuSkillId as string) ?? skillId, dyingIdx)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|zhonghui_zu_xieshu': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        const xsX = (ctx.zhonghui_zu_xieshu_discardCount as number) ?? 0
        const xsDraw = (ctx.zhonghui_zu_xieshu_drawCount as number) ?? 0
        const xsCandidates = [
            ...general.hand.map(c => c.id),
            ...Object.values(general.equip).filter((c): c is NonNullable<typeof c> => !!c).map(c => c.id),
        ]
        if (xsX <= 0 || xsCandidates.length === 0) {
            resolveXieshu(state, general, 0, xsDraw)
            return
        }
        // 弃置哪几张由玩家自己选：手牌与装备区的牌都可以作为代价
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'zhonghui_zu_xieshu_pick', skillName: '挟术',
                description: `弃置${xsX}张牌（手牌或装备区）`,
                count: xsX,
                mode: 'discard',
                candidateCardIds: xsCandidates,
                zhonghui_zu_xieshu_drawCount: xsDraw,
            },
        })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|zhonghui_zu_yuzhi': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        const options = (ctx.options as { action: string }[] | undefined) ?? []
        const pick = action && options.some(o => o.action === action) ? action
            : options[0]?.action
        // 没有可选项（承启本回合已无合法牌名）：按放弃处理，与通用放弃分支保持一致
        if (!pick) {
            addLog(state, action && action !== 'decline'
                ? `【${getGeneralName(general)}】【${ctx.skillName}】收到无效选项「${action}」，按放弃处理`
                : `【${getGeneralName(general)}】放弃发动【${ctx.skillName}】`)
            state.pendingResponseQueue.shift()
            return
        }
        state.pendingResponseQueue.shift()
        if (pick === 'lose_baozu') {
            general.lostSkills = [...(general.lostSkills ?? []), 'zhonghui_zu_baozu']
            addLog(state, `【${getGeneralName(general)}】【迂志】失去技能【保族】`)
            return
        }
        addLog(state, `【${getGeneralName(general)}】【迂志】受到1点雷电伤害`)
        dealDamage(state, null, general, 1, undefined, { nature: 'thunder' })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|zhongyao_zu_baozu': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const skillId = (ctx?.skillId as string | undefined) ?? ''
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        const dyingIdx = (ctx.baozuTargetIndex as number) ?? -1
        resolveBaozu(state, general, (ctx.baozuSkillId as string) ?? skillId, dyingIdx)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|zhongyao_zu_chengqi': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        const options = (ctx.options as { action: string }[] | undefined) ?? []
        if (action === 'decline' || !action || !options.some(o => o.action === action)) {
            state.pendingResponseQueue.shift()
            return
        }
        if (!CHENGQI_NAMES.includes(action)) return { error: '牌名无效' }
        const costIds = (ctx.zhongyao_zu_chengqi_costIds as string[]) ?? []
        const cost = costIds
            .map(id => general.hand.find(c => c.id === id))
            .filter((c): c is Card => !!c)
        if (cost.length < 2) return { error: '转化用的手牌已不足两张' }
        state.pendingResponseQueue.shift()
        // 转化前的实体牌置入弃牌堆
        for (const card of cost) {
            const idx = general.hand.indexOf(card)
            if (idx >= 0) general.hand.splice(idx, 1)
            enterDiscardPile(state, card)
        }
        general.zhongyao_zu_chengqi_nameLength = (ctx.zhongyao_zu_chengqi_nameLength as number) ?? 0
        general.zhongyao_zu_chengqi_name = action
        addLog(state, `【${getGeneralName(general)}】【承启】将${cost.length}张牌当作${cardDisplayName({ name: action })}使用`)
        if (CHENGQI_SELF_NAMES.includes(action) || CHENGQI_AOE_NAMES.includes(action)) {
            performChengqiUse(state, general, action, -1)
            return
        }
        const candidates = chengqiTargetsOf(state, general, action)
        if (candidates.length === 0) {
            addLog(state, `【承启】没有合法目标，${cardDisplayName({ name: action })}未能使用`)
            return
        }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'zhongyao_zu_chengqi_target',
                skillName: '承启',
                description: `选择${cardDisplayName({ name: action })}的目标`,
                candidateIndices: candidates,
                zhongyao_zu_chengqi_name: action,
            },
        })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|zhongyao_zu_jieli': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') {
            advanceTurnGuarded(state)
            return
        }
        const candidates = (ctx.zhongyao_zu_jieli_candidateIndices as number[]) ?? []
        const alive = candidates.filter(idx => state.generals[idx]?.alive)
        if (alive.length === 0) {
            advanceTurnGuarded(state)
            return
        }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'zhongyao_zu_jieli_target',
                skillName: '诫厉',
                description: '选择要观看手牌的角色',
                candidateIndices: alive,
                zhongyao_zu_jieli_maxNameLength: (ctx.zhongyao_zu_jieli_maxNameLength as number) ?? 0,
                endPhaseSkill: true,
            },
        })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|zhongyu_zu_baozu': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const skillId = (ctx?.skillId as string | undefined) ?? ''
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        const dyingIdx = (ctx.baozuTargetIndex as number) ?? -1
        resolveBaozu(state, general, (ctx.baozuSkillId as string) ?? skillId, dyingIdx)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|zhongyu_zu_huanghan': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        resolveHuanghan(state, general, (ctx.zhongyu_zu_huanghan_drawCount as number) ?? 0, (ctx.zhongyu_zu_huanghan_discard as number) ?? 0)
        return
    },

    'SKILL_CHOOSE_TARGET|lukang_zu_gucheng_target': (state, general, pending, data) => {
        const targetIdx = data.targetIndex as number | undefined
        state.pendingResponseQueue.shift()
        if (targetIdx === undefined) return
        const target = state.generals[targetIdx]
        if (!target?.alive) return
        general.guchengPhaseKey = currentPhaseKey(state)
        general.guchengCount = 0
        if (!pindianStart(state, general, target, 'lukang_zu_gucheng', '孤城', {})) {
            general.guchengPhaseKey = undefined
            return { error: '双方没有可拼点的牌' }
        }
        return
    },

    'SKILL_CHOOSE_TARGET|luyusheng_zu_shixi_target': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const targetIdx = data.targetIndex as number | undefined
        const suit = String(ctx.luyusheng_zu_shixi_suit ?? '')
        const name = String(ctx.luyusheng_zu_shixi_name ?? '')
        if (targetIdx === undefined) return { error: '请选择一名目标' }
        const chosen = state.generals[targetIdx]
        if (!chosen?.alive) return { error: '目标已阵亡' }
        if (name === 'borrow_sword') {
            const vc = shixiMakeVirtualCard(state, general, suit, name)
            const victims = state.generals
                .map((_, i) => i)
                .filter(i => i !== targetIdx && borrowSwordPairOk(state, general, vc, targetIdx, i))
            virtualCardRegistry.delete(vc.id)
            state.pendingResponseQueue.shift()
            if (victims.length === 0) {
                addLog(state, `【${getGeneralName(general)}】【拾昔】没有合法的【借刀杀人】第二目标`)
                return
            }
            askChooseTarget(state, general, 'luyusheng_zu_shixi_borrow_victim', '拾昔',
                `为【借刀杀人】选择被【${getGeneralName(chosen)}】出【杀】的角色`,
                victims, {
                    luyusheng_zu_shixi_suit: suit,
                    luyusheng_zu_shixi_holder: targetIdx,
                })
            return
        }
        state.pendingResponseQueue.shift()
        return useShixiRecord(state, general, suit, [targetIdx])
    },

    'SKILL_CHOOSE_TARGET|luyusheng_zu_shixi_borrow_victim': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const victimIdx = data.targetIndex as number | undefined
        const holderIdx = Number(ctx.luyusheng_zu_shixi_holder ?? -1)
        const suit = String(ctx.luyusheng_zu_shixi_suit ?? '')
        if (victimIdx === undefined) return { error: '请选择一名目标' }
        state.pendingResponseQueue.shift()
        return useShixiRecord(state, general, suit, [holderIdx, victimIdx])
    },

    'SKILL_CHOOSE_TARGET|yanghu_huaiyuan_die': (state, general, pending, data) => {
        state.pendingResponseQueue.shift()
        const targetIdx = data.targetIndex as number | undefined
        if (targetIdx === undefined) return
        const target = state.generals[targetIdx]
        if (!target?.alive || target === general) return
        const n1 = general.huaiyuanHandLimit ?? 0
        const n2 = general.huaiyuanRange ?? 0
        general.huaiyuanHandLimit = 0
        general.huaiyuanRange = 0
        if (n1 > 0) target.huaiyuanHandLimit = (target.huaiyuanHandLimit ?? 0) + n1
        if (n2 > 0) target.huaiyuanRange = (target.huaiyuanRange ?? 0) + n2
        const parts: string[] = []
        if (n1 > 0) parts.push(`手牌上限+${n1}`)
        if (n2 > 0) parts.push(`攻击范围+${n2}`)
        addLog(state, `【${getGeneralName(general)}】【怀远】令【${getGeneralName(target)}】获得${parts.join('、')}`)
    },

    'SKILL_CHOOSE_TARGET|yanghu_huaiyuan_target': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const targetIdx = data.targetIndex as number | undefined
        const candidates = ctx.candidateIndices ?? []
        if (targetIdx === undefined) {
            state.pendingResponseQueue.shift()
            return
        }
        if (!candidates.includes(targetIdx)) return { error: '请选择一名合法目标' }
        const target = state.generals[targetIdx]
        if (!target?.alive) return { error: '目标已阵亡' }
        state.pendingResponseQueue.shift()
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'yanghu_huaiyuan_option',
                skillName: '怀远',
                description: `令【${getGeneralName(target)}】执行一项`,
                options: [
                    { action: 'limit', label: '手牌上限+1' },
                    { action: 'range', label: '攻击范围+1' },
                    { action: 'draw', label: '摸一张牌' },
                ],
                yanghu_huaiyuan_option_targetIndex: targetIdx,
            },
        })
        return
    },

    'SKILL_CHOOSE_TARGET|yanghu_weishu_discard': (state, general, pending, data) => {
        const candidates = pendingCtx(pending).candidateIndices ?? []
        const targetIdx = data.targetIndex as number | undefined
        const pick = targetIdx === undefined ? candidates[0] : targetIdx
        if (pick === undefined) { state.pendingResponseQueue.shift(); return }
        if (!candidates.includes(pick)) return { error: '请选择一名合法目标' }
        const victim = state.generals[pick]
        if (!victim?.alive) return { error: '目标已阵亡' }
        state.pendingResponseQueue.shift()
        state.pendingResponseQueue.unshift({
            type: ResponseType.TRICK_TARGET_CARD_PICK,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: { trickType: 'dismantle', noJudge: true, targetIndex: pick, label: '卫戍' },
        })
        return
    },

    'SKILL_CHOOSE_TARGET|yanghu_weishu_draw': (state, general, pending, data) => {
        const candidates = pendingCtx(pending).candidateIndices ?? []
        const targetIdx = data.targetIndex as number | undefined
        if (targetIdx === undefined) {
            // 锁定技：没有放弃选项，未给出目标时交给 AI 代选
            const auto = candidates[0]
            if (auto === undefined) { state.pendingResponseQueue.shift(); return }
            state.pendingResponseQueue.shift()
            const autoTarget = state.generals[auto]
            if (!autoTarget?.alive) return
            const drawn = drawForGeneral(state, autoTarget, 1)
            autoTarget.hand.push(...drawn)
            const set = weishuSelfDrawIds.get(state) ?? new Set<string>()
            for (const c of drawn) set.add(c.id)
            weishuSelfDrawIds.set(state, set)
            addLog(state, `【${getGeneralName(general)}】【卫戍】令【${getGeneralName(autoTarget)}】摸${drawn.length}张牌`)
            return
        }
        if (!candidates.includes(targetIdx)) return { error: '请选择一名合法目标' }
        const target = state.generals[targetIdx]
        if (!target?.alive) return { error: '目标已阵亡' }
        state.pendingResponseQueue.shift()
        const drawn = drawForGeneral(state, target, 1)
        target.hand.push(...drawn)
        const set = weishuSelfDrawIds.get(state) ?? new Set<string>()
        for (const c of drawn) set.add(c.id)
        weishuSelfDrawIds.set(state, set)
        addLog(state, `【${getGeneralName(general)}】【卫戍】令【${getGeneralName(target)}】摸${drawn.length}张牌`)
    },

    'SKILL_CHOOSE_TARGET|yangxiu_zu_jiewu_target': (state, general, pending, data) => {
        const targetIdx = data.targetIndex as number | undefined
        state.pendingResponseQueue.shift()
        if (targetIdx === undefined) return
        const target = state.generals[targetIdx]
        if (!target?.alive) return
        general.jiewuTurn = state.turnSerial
        general.jiewuTargetIndex = targetIdx
        general.jiewuCount = 0
        general.jiewuRevealedIds = []
        markDaili(state, target, [...target.hand])
        addLog(state, `【${getGeneralName(general)}】【捷悟】令【${getGeneralName(target)}】的手牌本阶段对其可见`)
        return
    },

    'SKILL_CHOOSE_TARGET|zhongyao_zu_chengqi_target': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const targetIdx = data.targetIndex as number | undefined
        const name = String(ctx.zhongyao_zu_chengqi_name ?? '')
        if (targetIdx === undefined) {
            state.pendingResponseQueue.shift()
            return
        }
        state.pendingResponseQueue.shift()
        performChengqiUse(state, general, name, targetIdx)
        return
    },

    'SKILL_CHOOSE_TARGET|zhongyao_zu_chengqi_victim': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const victimIdx = data.targetIndex as number | undefined
        const holderIdx = ctx.zhongyao_zu_chengqi_victim_holderIndex as number | undefined
        const candidates = (ctx.candidateIndices as number[]) ?? []
        if (victimIdx === undefined || holderIdx === undefined) {
            state.pendingResponseQueue.shift()
            return
        }
        if (!candidates.includes(victimIdx)) return { error: '请选择一名合法目标' }
        if (!state.generals[victimIdx]?.alive) return { error: '目标已阵亡' }
        state.pendingResponseQueue.shift()
        performChengqiUse(state, general, TrickCardName.BORROW_SWORD, holderIdx, victimIdx)
        return
    },

    'SKILL_CHOOSE_TARGET|zhongyao_zu_jieli_target': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const targetIdx = data.targetIndex as number | undefined
        if (targetIdx === undefined) {
            state.pendingResponseQueue.shift()
            advanceTurnGuarded(state)
            return
        }
        state.pendingResponseQueue.shift()
        const jieliPending = applyJieli(state, general, targetIdx, (ctx.zhongyao_zu_jieli_maxNameLength as number) ?? 0)
        if (!jieliPending) advanceTurnGuarded(state)
        return
    },

    'SKILL_PICK_CARD|zhongyao_zu_jieli_pick': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const ids = [...new Set((data.cardIds as string[] | undefined)
            ?? (data.cardId ? [data.cardId as string] : []))]
        state.pendingResponseQueue.shift()
        applyJieliPick(
            state, general,
            (ctx.zhongyao_zu_jieli_targetIndex as number) ?? -1,
            data.action === 'decline' ? [] : ids,
            (ctx.zhongyao_zu_jieli_maxSwap as number) ?? 0,
        )
        advanceTurnGuarded(state)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|zhongyan_zu_guangu_count': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        const options = (ctx.options as { action?: string; amount?: number }[] | undefined) ?? []
        if (options.length === 0) return
        const chosen = options.find(o => o.action === data.action)
            ?? (data.amount !== undefined ? options.find(o => o.amount === Number(data.amount)) : undefined)
            ?? (data.action === 'decline' ? options[0] : options[options.length - 1])
        const viewCount = chosen?.amount ?? options.length
        resolveGuanguViewCount(
            state, general,
            (ctx.zhongyan_zu_guangu_kind as string) ?? 'deck',
            (ctx.zhongyan_zu_guangu_sourceIndex as number) ?? -1,
            viewCount,
        )
        return
    },

    'SKILL_CHOOSE_TARGET|zhongyao_zu_chengqi_draw': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0]
            ?? (data.targetIndex as number | undefined)
        if (targetIdx === undefined) {
            state.pendingResponseQueue.shift()
            return
        }
        const target = state.generals[targetIdx]
        if (!target?.alive) return { error: '目标已阵亡' }
        state.pendingResponseQueue.shift()
        const amount = 1
        const drawn = drawForGeneral(state, target, amount)
        target.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【承启】令【${getGeneralName(target)}】摸${drawn.length}张牌`)
        const resumeName = ctx.zhongyao_zu_chengqi_resumeName as string | undefined
        if (resumeName !== undefined) {
            performChengqiUse(
                state, general, resumeName,
                (ctx.zhongyao_zu_chengqi_resumeTargetIdx as number) ?? -1,
                ctx.zhongyao_zu_chengqi_resumeVictimIdx as number | undefined,
                true,
            )
        }
        return
    },

    'SKILL_PICK_CARD|zhongyu_zu_huanghan_pick': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const ids = [...new Set((data.cardIds as string[] | undefined)
            ?? (data.cardId ? [data.cardId as string] : []))]
        const need = Math.max(0, (ctx.minCount as number) ?? (ctx.count as number) ?? 0)
        const cands = (ctx.candidateCardIds as string[] | undefined) ?? []
        const available = cands.filter(id => !!findCardInHandOrEquip(general, id)).length
        const actualNeed = Math.min(need, available)
        const picked = ids.filter(id => !!findCardInHandOrEquip(general, id) && cands.includes(id))
        if (picked.length < actualNeed) return { error: `请选择${actualNeed}张牌` }
        const removedCards: string[] = []
        for (const id of picked.slice(0, actualNeed)) {
            const removed = detachCardFromHandOrEquip(state, general, id)
            if ('error' in removed) return removed
            enterDiscardPile(state, removed)
            removedCards.push(cardFullName(removed))
        }
        state.pendingResponseQueue.shift()
        if (removedCards.length > 0) addLog(state, `【${getGeneralName(general)}】弃置${removedCards.join('、')}`)
        finishHuanghan(
            state, general,
            (ctx.zhongyu_zu_huanghan_drawn as number) ?? 0,
            removedCards.length,
            ctx.zhongyu_zu_huanghan_baozuId as string | undefined,
        )
        return
    },

    'SKILL_CHOOSE_TARGET|zhongyu_zu_jiejian': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const targetIdx = data.targetIndex as number | undefined
        const candidates = (ctx.candidateIndices as number[]) ?? []
        if (targetIdx === undefined || !candidates.includes(targetIdx)) {
            if (targetIdx === undefined) {
                state.pendingResponseQueue.shift()
                return
            }
            return { error: '请选择一名合法目标' }
        }
        const target = state.generals[targetIdx]
        if (!target?.alive) return { error: '目标已阵亡' }
        state.pendingResponseQueue.shift()
        const x = (ctx.zhongyu_zu_jiejian_cardOrdinal as number) ?? 0
        const drawn = drawForGeneral(state, target, Math.max(0, x))
        target.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【捷谏】令【${getGeneralName(target)}】摸${drawn.length}张牌`)
        return
    },

    // ── 少弃牌 ──
    'SKILL_ACTIVATE_CONFIRM|caozhi_jie_jiushi_flip': (state, targetGeneral, pending, data) => {
        state.pendingResponseQueue.shift()
        if (data.action !== 'confirm') return
        if (!targetGeneral.alive || !targetGeneral.flipped) return
        flipGeneral(state, targetGeneral, '酒诗')
        if (!targetGeneral.jiushiModified) {
            gainRandomTrickCard(state, targetGeneral, '酒诗')
        }
    },
    /** 酒诗①：濒死时将翻面视为使用【酒】 */

    'SKILL_ACTIVATE_CONFIRM|caozhi_jie_jiushi_wine': (state, targetGeneral, pending, data) => {
        state.pendingResponseQueue.shift()
        if (data.action !== 'confirm') return
        if (!targetGeneral.alive || targetGeneral.flipped) return
        flipGeneral(state, targetGeneral, '酒诗')
        recoverHp(state, targetGeneral, 1)
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【酒诗】，翻面视为使用一张【酒】，体力回复至 ${targetGeneral.hp}/${targetGeneral.maxHp}`)
        // 找到对应的濒死询问：救回则撤回，否则更新所需体力
        const dyIdx = state.generals.indexOf(targetGeneral)
        const askPos = state.pendingResponseQueue.findIndex((p) =>
            p.type === ResponseType.PEACH_SAVE_ASK && pendingCtx(p).dyingGeneralIndex === dyIdx)
        if (askPos < 0) return
        const ask = state.pendingResponseQueue[askPos]
        const actx = pendingCtx<Required<Pick<PendingContext, 'attackerGeneralIndex' | 'dyingGeneralIndex' | 'remainingAskers'>>>(ask)
        if (targetGeneral.hp > 0) {
            state.pendingResponseQueue.splice(askPos, 1)
            triggerJuejing(state, targetGeneral, 'leave')
            if (actx.dyingFromDamage !== false) {
                const src = actx.attackerGeneralIndex >= 0 ? state.generals[actx.attackerGeneralIndex] : null
                triggerDamagePassiveSkills(state, src, targetGeneral, actx.damageCardId,
                    actx.damageAmount ?? 1, actx.damageFlippedAt)
            }
        } else {
            actx.neededHp = 1 - targetGeneral.hp
        }
    },

    'SKILL_ACTIVATE_CONFIRM|caozhi_jie_luoying': (state, targetGeneral, pending, data) => {
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        if (data.action !== 'confirm') return
        const gained: Card[] = []
        for (const id of ctx.caozhi_jie_luoying_cardIds ?? []) {
            const idx = state.discard.findIndex((c) => c.id === id && c.centralTurn === state.turnSerial)
            if (idx < 0) continue
            const got = state.discard.splice(idx, 1)[0]
            clearCentralMark(got)
            gained.push(got)
        }
        if (gained.length === 0) return
        targetGeneral.hand.push(...gained)
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【落英】，获得${gained.map((c) => cardFullName(c)).join('、')}`)
    },
    /** 酒诗②：受伤后翻面（成章前翻面时一并摸锦囊牌） */

    // ── 利用废牌 ──
    'SKILL_ACTIVATE_CONFIRM|yangxiu_zu_gaoshi': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        resolveGaoshi(state, general, (ctx.yangxiu_zu_gaoshi_limit as number) ?? 0)
        return
    },

    /** 高视：逐张询问是否使用亮出的牌 */
    'SKILL_ACTIVATE_CONFIRM|yangxiu_zu_gaoshi_use': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        const cardId = ctx.yangxiu_zu_gaoshi_cardId as string | undefined
        state.pendingResponseQueue.shift()
        const queue = general.gaoshiPendingIds ?? []
        if (queue[0] === cardId) queue.shift()
        if (action === 'use' && cardId) {
            // 需要选目标的牌会先入队目标询问，由该询问继续下一张
            if (useGaoshiCard(state, general, cardId) === 'deferred') return
        }
        continueGaoshi(state, general)
        return
    },

    /** 高视：亮出的牌需要指定目标 */
    'SKILL_CHOOSE_TARGET|yangxiu_zu_gaoshi_target': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const cardId = ctx.yangxiu_zu_gaoshi_cardId as string | undefined
        const targetIdx = data.targetIndex as number | undefined
        state.pendingResponseQueue.shift()
        if (cardId !== undefined && targetIdx !== undefined) {
            const candidates = ctx.candidateIndices ?? []
            if (!candidates.includes(targetIdx)) return { error: '请选择一名合法目标' }
            const target = state.generals[targetIdx]
            if (!target?.alive) return { error: '目标已阵亡' }
            useGaoshiCard(state, general, cardId, targetIdx)
        }
        continueGaoshi(state, general)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|wangguang_zu_jianji': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (!action || action === 'decline') return
        resolveJianji(
            state, general, (ctx.wangguang_zu_jianji_turnIndex as number) ?? -1,
            action === 'draw' || action === 'both',
            action === 'slash' || action === 'both',
        )
        return
    },

    /** 见机：视为使用的【杀】由玩家选目标；放弃目标不计入限定技已发动 */
    'SKILL_CHOOSE_TARGET|wangguang_zu_jianji_slash': (state, general, pending, data) => {
        state.pendingResponseQueue.shift()
        const targetIdx = data.targetIndex as number | undefined
        if (targetIdx === undefined) return
        const target = state.generals[targetIdx]
        const selfIdx = indexOfGeneral(state, general)
        if (!target?.alive || targetIdx === selfIdx) return
        if (!getAttackRange(general, target, state.generals).inRange) return
        if (!isLimitedSkillSpent(general, 'wangguang_zu_jianji')) {
            general.usedLimitedSkills.push('wangguang_zu_jianji')
        }
        useVirtualSlash(state, general, targetIdx, { label: '（见机）' })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|wangguang_zu_lilun_use': (state, general, pending, data) => {
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (!action || !action.startsWith('use:')) return
        useLilunCard(state, general, action.slice(4))
        return
    },

    'SKILL_PICK_CARD|wangguang_zu_lilun_pick': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ids = [...new Set((data.cardIds as string[] | undefined)
            ?? (data.cardId ? [data.cardId as string] : []))]
        if (action === 'decline') {
            state.pendingResponseQueue.shift()
            return
        }
        // 先校验后出队：resolveLilunRecast 的所有错误分支都在改动局面之前返回，
        // 先 shift 再报错会让队列空掉，调用方补发的放弃撞「当前没有待响应的事件」，
        // 只能强制跳过 —— 弱化成一条告警，把真正的缺陷掩盖掉。
        const outcome = resolveLilunRecast(state, general, ids)
        state.pendingResponseQueue.shift()
        return outcome
    },
}

/** 笔伐：有“笔伐”牌的角色回合开始时处理 */
export function triggerBifaTurnStart(state: GameState, general: GeneralInstance): boolean {
    const cards = general.bifaCards ?? []
    if (cards.length === 0) return false
    const card = cards[0]
    const source = state.generals[general.bifaSourceIndex ?? -1]
    const sameCat = general.hand.filter(c => c.category === card.category)
    const options: { action: string; label: string }[] = []
    if (source?.alive && sameCat.length > 0) {
        options.push({
            action: 'give',
            label: `交给【${getGeneralName(source)}】一张${categoryNameOf(card.category)}手牌，获得此牌`,
        })
    }
    options.push({ action: 'loseHp', label: '移去此牌，失去1点体力' })
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'chenlin_bifa_start', skillName: '笔伐',
            description: `观看【笔伐】牌：${cardFullName(card)}（${categoryNameOf(card.category)}）`,
            chenlin_bifa_cardId: card.id,
            options,
        },
    })
    addLog(state, `【${getGeneralName(general)}】的【笔伐】牌生效：${cardFullName(card)}`)
    return true
}

// 移荣的「弃至 X 张」落地：牌由本人自选
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'wuxian_zu_yirong_discard', ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data, false)
    if ('error' in picked) return picked
    state.pendingResponseQueue.shift()
    const moved: Card[] = []
    for (const id of picked.ids) {
        const at = general.hand.findIndex((c) => c.id === id)
        if (at < 0) continue
        moved.push(...general.hand.splice(at, 1))
    }
    enterDiscardPile(state, ...moved)
    addLog(state, `【${getGeneralName(general)}】【移荣】弃置${moved.map(c => cardFullName(c)).join('、')}至手牌上限`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'dengzhi_sujian_discard', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    const allowed = ctx.candidateCardIds ?? []
    const max = Math.max(0, ctx.count ?? 0)
    if (ids.length > max) return { error: `至多选择 ${max} 张牌` }
    for (const id of ids) if (!allowed.includes(id)) return { error: '请选择合法的牌' }
    state.pendingResponseQueue.shift()
    const targetIdx = ctx.dengzhi_sujian_targetIndex ?? -1
    const target = state.generals[targetIdx]
    if (general.alive && target?.alive && ids.length > 0) {
        const dropped: Card[] = []
        for (const id of ids) {
            const removed = removeCardFromHandOrEquip(state, target, id)
            if (removed && !('error' in removed)) dropped.push(removed)
        }
        addLog(state, `【${getGeneralName(general)}】【素俭】弃置【${getGeneralName(target)}】的${dropped.map(cardFullName).join('、') || '牌'}`)
    }
    finishTurn(state)
}) as ResponseHandler)