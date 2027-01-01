import { enterDiscardPile } from '../card-loss-hooks'
/** 控制类武将的响应条目与结算：按「武将流派」归口，见 general-archetypes.ts */
import type { ResponseHandler } from '../../skill-registry'
import { sankuangConditionCount, settleSankuang, askPickCard } from './shared'
import { cardFullName, isSlashCard } from '../../card-utils'
import { addLog } from '../../game-state'
import { getGeneralName } from '../../generals'
import { pendingCtx } from '../../pending-context'
import { type PendingContext } from '../../pending-context'
import { continueFromPrepPhase, finishTurn } from '../../turn-manager'
import { KINGDOM_NAMES, cardCategoryLabel, cardKeepValue, clearEquipSlot, currentPhaseKey, currentRound, aliveGeneralIndices, hasCardInArea, hasCardInHandOrEquip, hasSkill, indexOfGeneral, lowValueCard, recoverHp, triggerXiaoji } from '../base'
import { removeCardFromHandOrEquip, dealDamage } from '../damage'
import { pushPickOwnCardAsk, takePickedCardIds } from '../pick-card-ask'
import { takeCardFromArea } from '../skill-primitives'
import { markCardStateBaseline } from '../responses/shared'
import { BasicCardName, CardCategory, CardSuit, GameState, GeneralInstance } from 'sgsoffline-shared'
import { cardNameLength } from '../../card-name-length'
import { getAttackRange, getHandLimit } from '../../game-state'
import { enterDiscardPhaseOrSkip } from '../../turn-manager'
import { drawForGeneral, loseHp } from '../damage'
import { applyFieldMove } from '../base'
import { applyKaigongSwap } from '../skill-core'
import { dispatchCardUse, gainRandomCardFrom } from '../card-play'
import { flipGeneral, putDelayedTrickAs, executeVirtualTrick } from '../respond-tail'
import { runQiuxinTrick } from '../skill-resolve'
import { useVirtualSlash } from '../card-play-tail'
import { notifyRecast } from '../recast-hooks'
import { equipCountOf } from '../responses/shared'
import { Card, EquipSlot, ResponseType, TrickCardName } from 'sgsoffline-shared'

/** 开局可选势力：目前势力技武将都是群/魏双形态，这里按四种势力统一校验 */
type Kingdom = NonNullable<GeneralInstance['kingdomOverride']>
const SETUP_KINGDOMS: Kingdom[] = ['wei', 'shu', 'wu', 'qun']
const isSetupKingdom = (value: unknown): value is Kingdom =>
    typeof value === 'string' && (SETUP_KINGDOMS as string[]).includes(value)

/**
 * 开局选势力（势力技武将共用一份落地逻辑）：只把选择写进 kingdomOverride，
 * 势力技是否可用交给 skillKingdomAllowed 判定。
 */
const chooseSetupKingdom: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const pick = data.action
    if (!isSetupKingdom(pick)) return
    general.kingdomOverride = pick
    addLog(state, `【${getGeneralName(general)}】选择${KINGDOM_NAMES[pick]}势力`)
}

export const CONTROL_RESPONSES: Record<string, ResponseHandler> = {
    'SKILL_CHOOSE_TARGET|xunchen_zu_sankuang_target': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const targetIdx = data.targetIndex as number | undefined
        state.pendingResponseQueue.shift()
        if (targetIdx === undefined) return
        resolveSankuang(state, general, targetIdx, ctx)
        return
    },

    'SKILL_PICK_CARD|qiaozhou_xingbu_discard': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const cardIds = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
        state.pendingResponseQueue.shift()
        if (action !== 'decline' && cardIds.length > 0) {
            const idx = general.hand.findIndex(c => c.id === cardIds[0])
            if (idx >= 0) {
                const [card] = general.hand.splice(idx, 1)
                enterDiscardPile(state, card)
                addLog(state, `【${getGeneralName(general)}】【星卜】弃置${cardFullName(card)}`)
                markCardStateBaseline(state, general)
            }
        }
        continueFromPrepPhase(state)
        return
    },

    'SKILL_PICK_CARD|qiaozhou_zhiming_top': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        const cardIds = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
        state.pendingResponseQueue.shift()
        if (action !== 'decline' && cardIds.length > 0) {
            const idx = general.hand.findIndex(c => c.id === cardIds[0])
            if (idx >= 0) {
                const [card] = general.hand.splice(idx, 1)
                state.deck.unshift(card)
                addLog(state, `【${getGeneralName(general)}】【知命】将${cardFullName(card)}置于牌堆顶`)
            }
        }
        if (ctx.qiaozhou_zhiming_timing === 'prep') continueFromPrepPhase(state)
        else finishTurn(state)
        return
    },

    'SKILL_PICK_CARD|sunluyu_meibu': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        const cardIds = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
        const selfIdx = indexOfGeneral(state, general)
        state.pendingResponseQueue.shift()
        if (action === 'decline' || cardIds.length === 0) return
        const res = removeCardFromHandOrEquip(state, general, cardIds[0])
        if ('error' in res) return
        const targetIdx = ctx.sunluyu_meibu_targetIndex as number
        const target = state.generals[targetIdx]
        if (!target?.alive) return
        target.meibuZhixi = true
        addLog(state, `【${getGeneralName(general)}】发动【魅步】，弃置${cardFullName(res)}，令【${getGeneralName(target)}】本阶段视为拥有“止息”`)
        const isSlash = isSlashCard(res)
        const isBlackTrick = res.category === CardCategory.TRICK
            && (res.suit === CardSuit.SPADE || res.suit === CardSuit.CLUB)
        if (!isSlash && !isBlackTrick) {
            target.meibuSeat = selfIdx
            addLog(state, `【${getGeneralName(target)}】本阶段计算与【${getGeneralName(general)}】的距离视为1`)
        }
        return
    },

    // ── 限制出牌 ──
    'SKILL_ACTIVATE_CONFIRM|manchong_junxing_choice': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        const count = (ctx.manchong_junxing_count as number) ?? 1
        if (action === 'flip') {
            flipGeneral(state, general, '峻刑')
            const drawn = drawForGeneral(state, general, count)
            general.hand.push(...drawn)
            addLog(state, `【${getGeneralName(general)}】【峻刑】翻面并摸${drawn.length}张牌`)
            return
        }
        const jxPool = [...general.hand, ...Object.values(general.equip).filter((c) => !!c)]
        const jxTake = Math.min(count, jxPool.length)
        let left = count
        // 弃哪 X 张由被峻刑者自己挑；牌不足时让其挑实际有的张数，不再自动按价值代弃
        if (jxTake > 0 && pushPickOwnCardAsk(state, general, {
            skillId: 'manchong_junxing_discard',
            skillName: '峻刑',
            description: `【峻刑】选择${jxTake}张牌弃置（手牌或装备区）`,
            count: jxTake,
        })) {
            addLog(state, `【${getGeneralName(general)}】【峻刑】选择要弃置的${jxTake}张牌`)
            return
        }
        addLog(state, `【${getGeneralName(general)}】【峻刑】弃置${count - left}张牌并失去1点体力`)
        loseHp(state, general, 1)
        return
    },

    'SKILL_PICK_CARD|manchong_junxing_discard': (state, general, pending, data) => {
        const picked = takePickedCardIds(general, pending, data)
        if ('error' in picked) return picked
        state.pendingResponseQueue.shift()
        for (const id of picked.ids) removeCardFromHandOrEquip(state, general, id)
        addLog(state, `【${getGeneralName(general)}】【峻刑】弃置${picked.ids.length}张牌并失去1点体力`)
        loseHp(state, general, 1)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|manchong_yuce': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        const owner = state.generals[ctx.manchong_yuce_ownerIndex as number]
        const category = ctx.manchong_yuce_category as CardCategory
        // 第一阶段：满宠本人决定是否发动
        if (ctx.manchong_yuce_stage === 'owner') {
            if (action !== 'confirm' || !owner) return
            const attackerIndex = ctx.manchong_yuce_attackerIndex as number
            const attacker = state.generals[attackerIndex]
            if (!attacker?.alive) return
            addLog(state, `【${getGeneralName(owner)}】发动【御策】`)
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: attackerIndex,
                context: {
                    skillId: 'manchong_yuce',
                    skillName: '御策',
                    description: `弃置一张${cardCategoryLabel(category)}以外的牌，或令【${getGeneralName(owner)}】回复1点体力`,
                    options: [
                        { action: 'discard', label: '弃置一张不同类别的牌' },
                        { action: 'heal', label: `令【${getGeneralName(owner)}】回复1点体力` },
                    ],
                    manchong_yuce_ownerIndex: ctx.manchong_yuce_ownerIndex,
                    manchong_yuce_category: category,
                    manchong_yuce_stage: 'target',
                },
            })
            return
        }
        if (action !== 'discard' && action !== 'heal') return
        const different = general.hand
            .filter(c => c.category !== category)
            .sort((a, b) => cardKeepValue(a) - cardKeepValue(b))[0]
        if (action === 'discard' && different) {
            removeCardFromHandOrEquip(state, general, different.id)
            addLog(state, `【${getGeneralName(general)}】【御策】弃置${cardFullName(different)}`)
            return
        }
        if (owner?.alive && owner.hp < owner.maxHp) {
            recoverHp(state, owner, 1)
            addLog(state, `【${getGeneralName(owner)}】【御策】回复1点体力（${owner.hp}/${owner.maxHp}）`)
        }
        return
    },

    'SKILL_ACTIVATE_CONFIRM|sunluyu_meibu': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        askPickCard(state, general, 'sunluyu_meibu', '魅步', '弃置一张牌', {
            count: 1, mode: 'discard', extra: { sunluyu_meibu_targetIndex: ctx.sunluyu_meibu_targetIndex },
        })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|sunluyu_mumu': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const selfIdx = indexOfGeneral(state, general)
        state.pendingResponseQueue.shift()
        if (action !== 'discard' && action !== 'gainArmor') return
        const cands = action === 'discard'
            ? aliveGeneralIndices(state, g => equipCountOf(g) > 0)
            : aliveGeneralIndices(state, g => !!g.equip[EquipSlot.ARMOR])
        if (cands.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: selfIdx,
            context: {
                skillId: 'sunluyu_mumu', skillName: '穆穆',
                description: action === 'discard' ? '选择要弃置装备牌的角色' : '选择要获得防具牌的角色',
                candidateIndices: cands, sunluyu_mumu_mode: action,
            },
        })
        return
    },

    'SKILL_CHOOSE_TARGET|sunluyu_mumu': (state, general, pending, data) => {
        const chosenIdx = data.targetIndex as number | undefined
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        const selfIdx = indexOfGeneral(state, general)
        const targetIdx = chosenIdx ?? pendingCtx(pending).targetIndex
        const chosen = typeof targetIdx === 'number' ? state.generals[targetIdx] : undefined
        state.pendingResponseQueue.shift()
        if (action === 'decline' || !chosen) return
        if (ctx.sunluyu_mumu_mode === 'discard') {
            const equipIds = Object.values(chosen.equip).filter(Boolean).map(c => c!.id)
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_PICK_CARD,
                targetGeneralIndex: selfIdx,
                context: {
                    skillId: 'sunluyu_mumu', skillName: '穆穆',
                    description: `选择【${getGeneralName(chosen)}】装备区里的一张牌弃置`,
                    count: 1, mode: 'mumu',
                    candidateCardIds: equipIds, areaOwnerIndex: targetIdx, sunluyu_mumu_mode: 'discard',
                },
            })
            return
        }
        const armor = chosen.equip[EquipSlot.ARMOR]
        if (!armor) return
        clearEquipSlot(state, chosen, EquipSlot.ARMOR)
        triggerXiaoji(state, chosen)
        general.hand.push(armor)
        general.mumuNoSlashPhase = true
        addLog(state, `【${getGeneralName(general)}】【穆穆】获得【${getGeneralName(chosen)}】的${cardFullName(armor)}，本阶段不能使用或打出【杀】`)
        return
    },

    'SKILL_PICK_CARD|manchong_junxing': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const ids = [...new Set((data.cardIds as string[] | undefined)
            ?? (data.cardId ? [data.cardId as string] : []))]
        // 文本是「弃置若干张手牌」：若干张 = 至少 1 张，且只能弃手牌；校验通过前不能 shift
        if (ids.length === 0) return { error: '至少弃置一张手牌' }
        if (ids.some(id => !general.hand.some(c => c.id === id))) {
            return { error: '只能弃置手牌' }
        }
        state.pendingResponseQueue.shift()
        const picked: Card[] = []
        for (const id of ids) {
            const removed = removeCardFromHandOrEquip(state, general, id)
            if (!('error' in removed)) picked.push(removed)
        }
        if (picked.length === 0) return { error: '至少弃置一张手牌' }
        const target = state.generals[ctx.manchong_junxing_targetIndex as number]
        if (!target?.alive) return
        const total = target.hand.length + Object.values(target.equip).filter(Boolean).length
        const canDiscard = Math.min(picked.length, total)
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(target),
            context: {
                skillId: 'manchong_junxing_choice',
                skillName: '峻刑',
                description: '选择一项',
                options: [
                    { action: 'discard', label: `弃置${canDiscard}张牌，失去1点体力` },
                    { action: 'flip', label: `翻面，摸${picked.length}张牌` },
                ],
                manchong_junxing_count: picked.length,
            },
        })
        addLog(state, `【${getGeneralName(general)}】【峻刑】弃置${picked.length}张手牌`)
        return
    },

    // ── 减少手牌 ──
    'SKILL_ACTIVATE_CONFIRM|lidian_ji_duanjin': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        const selfIdx = indexOfGeneral(state, general)
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        const duanjinCandidates = ((ctx.lidian_ji_duanjin_candidateIndices as number[]) ?? [])
            .filter(i => state.generals[i]?.alive && hasCardInHandOrEquip(state.generals[i]))
        if (duanjinCandidates.length === 0) return
        // 文本是「你可以弃置一名…其他角色的一张牌」：弃谁、弃哪张都由发动者选。
        // 以前这里直接取第一个候选 + lowValueCard，等于替玩家做了两个决定。
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: selfIdx,
            context: {
                skillId: 'lidian_ji_duanjin', skillName: '断津',
                description: '选择一名本回合使用过牌的角色，弃置其一张牌',
                candidateIndices: duanjinCandidates,
            },
        })
        return
    },

    'SKILL_CHOOSE_TARGET|lidian_ji_duanjin': (state, general, pending, data) => {
        const chosenIdx = data.targetIndex as number | undefined
        const action = data.action as string | undefined
        const chosen = typeof chosenIdx === 'number' ? state.generals[chosenIdx] : undefined
        state.pendingResponseQueue.shift()
        if (action === 'decline' || !chosen?.alive) return
        const ids = [
            ...chosen.hand.map(c => c.id),
            ...Object.values(chosen.equip).filter((c) => !!c).map(c => c!.id),
        ]
        if (ids.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'lidian_ji_duanjin', skillName: '断津',
                description: `选择弃置【${getGeneralName(chosen)}】的一张牌`,
                count: 1, mode: 'discard',
                candidateCardIds: ids, areaOwnerIndex: chosenIdx,
            },
        })
        return
    },

    'SKILL_PICK_CARD|lidian_ji_duanjin': (state, general, pending, data) => {
        const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
        const ctx = pendingCtx(pending)
        const owner = state.generals[(ctx.areaOwnerIndex as number) ?? -1]
        state.pendingResponseQueue.shift()
        if (ids.length === 0 || !owner) return
        const inHand = owner.hand.find(c => c.id === ids[0])
        const taken = inHand ?? takeCardFromArea(state, owner, ids[0])
        if (!taken) return
        if (inHand) {
            owner.hand.splice(owner.hand.indexOf(inHand), 1)
            enterDiscardPile(state, inHand)
        }
        addLog(state, `【${getGeneralName(general)}】【断津】弃置【${getGeneralName(owner)}】的${cardFullName(taken)}`)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|dingfeng_jie_duanbing': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        const overlap = (ctx.dingfeng_duanbing_overlapIndices as number[]) ?? []
        for (const idx of overlap) {
            const victim = state.generals[idx]
            if (!victim?.alive || victim === general) continue
            addLog(state, `【${getGeneralName(general)}】【短兵】对【${getGeneralName(victim)}】造成1点伤害`)
            dealDamage(state, general, victim, 1)
        }
    },

    'SKILL_ACTIVATE_CONFIRM|lidian_ji_kaigong': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        const kgOther = state.generals[ctx.lidian_ji_kaigong_otherIndex as number]
        if (action === 'decline' || !action) {
            addLog(state, `【${getGeneralName(general)}】放弃发动【慨公】`)
            return
        }
        if (action === 'other') {
            if (!kgOther?.alive || kgOther.hand.length === 0) return
            const kgPicks = [...kgOther.hand]
                .sort((a, b) => cardKeepValue(a) - cardKeepValue(b))
                .slice(0, Math.min(2, kgOther.hand.length))
            applyKaigongSwap(state, general, kgOther, kgPicks, false)
            return
        }
        if (general.hand.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'lidian_ji_kaigong_pick', skillName: '慨公', mode: 'show',
                count: Math.min(2, general.hand.length),
                description: '选择至多两张手牌，与牌堆底的等量张牌交换',
                candidateCardIds: general.hand.map(c => c.id),
            },
        })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|lidian_ji_kaigong_use': (state, general, pending, data) => {
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        const kgAction = action ?? 'decline'
        if (!kgAction.startsWith('use:')) return
        const kgCard = general.hand.find(c => c.id === kgAction.slice(4))
        if (!kgCard) return
        const kgHandIdx = general.hand.findIndex(c => c.id === kgCard.id)
        const kgIsSlash = isSlashCard(kgCard)
        const kgSlashUsed = state.attackUsedThisTurn
        const kgLimitBefore = general.slashLimitDelta ?? 0
        if (kgIsSlash) general.slashLimitDelta = kgLimitBefore + 1
        const kgOrders: GeneralInstance[][] = []
        if (kgIsSlash) {
            for (const foe of state.generals) {
                if (!foe.alive || foe === general || foe.faction === general.faction) continue
                kgOrders.push([foe])
            }
        }
        kgOrders.push([])
        for (const kgTargets of kgOrders) {
            const kgOutcome = dispatchCardUse(state, general, kgCard, kgHandIdx, kgTargets)
            if (!kgOutcome || !('error' in kgOutcome)) break
        }
        if (kgIsSlash) {
            general.slashLimitDelta = kgLimitBefore
            state.attackUsedThisTurn = Math.min(state.attackUsedThisTurn, kgSlashUsed)
        }
        addLog(state, `【${getGeneralName(general)}】【慨公】使用了${cardFullName(kgCard)}`)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|setup_kingdom': chooseSetupKingdom,

    'SKILL_ACTIVATE_CONFIRM|zhangliao_shan_tuwei': (state, general, pending, data) => {
        state.pendingResponseQueue.shift()
        if (data.action !== 'confirm') return
        const cands = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => g.alive && i !== indexOfGeneral(state, general)
                && getAttackRange(general, g, state.generals).inRange
                && hasCardInHandOrEquip(g))
            .map(({ i }) => i)
        if (cands.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'zhangliao_shan_tuwei_target',
                skillName: '突围',
                description: '选择任意名攻击范围内的角色，各获得其一张牌',
                candidateIndices: cands,
                multi: true,
                maxPicks: cands.length,
            },
        })
    },

    'SKILL_ACTIVATE_CONFIRM|zhenghun_pitian': (state, general, pending, data) => {
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action === 'confirm') {
            const pitianLimit = getHandLimit(general, state.generals)
            const pitianNeed = Math.min(5, Math.max(0, pitianLimit - general.hand.length))
            if (pitianNeed > 0) {
                const pitianDrawn = drawForGeneral(state, general, pitianNeed)
                general.hand.push(...pitianDrawn)
                addLog(state, `【${getGeneralName(general)}】【辟田】摸${pitianDrawn.length}张牌至手牌上限`)
            }
        }
        general.pitianBonus = 0
        return
    },

    'SKILL_CHOOSE_TARGET|zhangliao_shan_tuwei_target': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        if (data.action === 'decline') return
        const cands = new Set((ctx.candidateIndices as number[]) ?? [])
        const picks = [...new Set((data.targetIndices as number[] | undefined) ?? [])]
            .filter(idx => cands.has(idx) && state.generals[idx]?.alive)
        if (picks.length === 0) return
        general.tuweiTargets = picks
        for (const idx of picks) {
            const gained = gainRandomCardFrom(state, general, state.generals[idx])
            if (gained) {
                addLog(state, `【${getGeneralName(general)}】【突围】获得【${getGeneralName(state.generals[idx])}】的${cardFullName(gained)}`)
            }
        }
    },

    // ── 影响手牌 ──
    'SKILL_ACTIVATE_CONFIRM|quhuang_nishou': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        const quhuang_nishou_cardId = ctx.quhuang_nishou_cardId as string
        if (action === 'swap') {
            general.nishouSwapPhase = currentPhaseKey(state)
            general.nishouPendingSwap = currentPhaseKey(state)
            addLog(state, `【${getGeneralName(general)}】【泥首】本阶段结束时与手牌数最少的角色交换手牌`)
            return
        }
        const discardIdx = state.discard.findIndex(c => c.id === quhuang_nishou_cardId)
        if (discardIdx < 0) return
        const nishouCard = state.discard.splice(discardIdx, 1)[0]
        putDelayedTrickAs(state, general, nishouCard, TrickCardName.LIGHTNING,
            `【${getGeneralName(general)}】【泥首】将${cardFullName(nishouCard)}当【闪电】置于判定区`)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|quhuang_qiejian': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        const qiejianVictim = state.generals[ctx.quhuang_qiejian_targetIndex as number]
        for (const who of [general, qiejianVictim]) {
            if (!who?.alive) continue
            const drawn = drawForGeneral(state, who, 1)
            who.hand.push(...drawn)
        }
        addLog(state, `【${getGeneralName(general)}】【切谏】与【${qiejianVictim ? getGeneralName(qiejianVictim) : '?'}】各摸一张牌`)
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'quhuang_qiejian_choice',
                skillName: '切谏',
                description: '选择一项：弃置你或其一张牌；或本轮不能对其发动【切谏】',
                options: [
                    { action: 'discard', label: '弃置你或其一张牌' },
                    { action: 'forbid', label: '本轮不能对其发动【切谏】' },
                ],
                quhuang_qiejian_targetIndex: ctx.quhuang_qiejian_targetIndex,
            },
        })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|quhuang_qiejian_choice': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        const qiejianTargetIdx = ctx.quhuang_qiejian_targetIndex as number
        if (action === 'forbid') {
            general.qiejianForbidden = [...(general.qiejianForbidden ?? []), qiejianTargetIdx]
            general.qiejianRound = currentRound(state)
            addLog(state, `【${getGeneralName(general)}】【切谏】本轮不再对【${getGeneralName(state.generals[qiejianTargetIdx])}】发动`)
            return
        }
        const qiejianVictim = state.generals[qiejianTargetIdx]
        // 文本是「弃置你或其场上一张牌」：弃谁、弃哪张都由屈晃决定，
        // 旧实现直接 lowValueCard 替他挑了一张
        const qiejianHolders = [indexOfGeneral(state, general), qiejianTargetIdx]
            .filter((i, k, arr) => arr.indexOf(i) === k)
            .filter(i => state.generals[i]?.alive && hasCardInArea(state.generals[i]))
        if (qiejianHolders.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'quhuang_qiejian_holder', skillName: '切谏',
                description: '选择从谁那里弃置一张牌',
                candidateIndices: qiejianHolders,
                quhuang_qiejian_targetIndex: qiejianTargetIdx,
            },
        })
        return
    },

    'SKILL_CHOOSE_TARGET|quhuang_qiejian_holder': (state, general, pending, data) => {
        const idx = data.targetIndex as number | undefined
        state.pendingResponseQueue.shift()
        const holder = typeof idx === 'number' ? state.generals[idx] : undefined
        if (!holder?.alive) return
        const ids = [
            ...holder.hand.map(c => c.id),
            ...Object.values(holder.equip).filter((c) => !!c).map(c => c!.id),
        ]
        if (ids.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'quhuang_qiejian_pick', skillName: '切谏',
                description: `弃置【${getGeneralName(holder)}】的一张牌`,
                count: 1, mode: 'discard',
                candidateCardIds: ids, areaOwnerIndex: idx,
            },
        })
        return
    },

    'SKILL_PICK_CARD|quhuang_qiejian_pick': (state, general, pending, data) => {
        const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
        const ctx = pendingCtx(pending)
        const holder = state.generals[(ctx.areaOwnerIndex as number) ?? -1]
        state.pendingResponseQueue.shift()
        if (ids.length === 0 || !holder) return
        const inHand = holder.hand.find(c => c.id === ids[0])
        const taken = inHand ?? takeCardFromArea(state, holder, ids[0])
        if (!taken) return
        if (inHand) {
            holder.hand.splice(holder.hand.indexOf(inHand), 1)
            enterDiscardPile(state, inHand)
        }
        addLog(state, `【${getGeneralName(general)}】【切谏】弃置【${getGeneralName(holder)}】的${cardFullName(taken)}`)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|wanglun_zu_jianyuan': (state, general, pending, data) => {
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
            `重铸若干张牌名字数为${x}的牌（至少 1 张，可选${candidates.length}张）`, {
            count: candidates.length,
            mode: 'recast',
            candidateCardIds: candidates.map(c => c.id),
            extra: { minCount: 1, wanghun_zu_chenya_nameLength: x },
        })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|wanglun_zu_qiuxin_choice': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        const owner = state.generals[(ctx.wanglun_zu_qiuxin_ownerIndex as number) ?? -1]
        if (!owner?.alive) return
        if (action !== 'qiuxin_slash' && action !== 'qiuxin_trick') return
        owner.qiuxinTargetIndex = indexOfGeneral(state, general)
        owner.qiuxinDeclared = action === 'qiuxin_slash' ? 'slash' : 'trick'
        addLog(state, `【${getGeneralName(owner)}】【求心】：【${getGeneralName(general)}】选择${owner.qiuxinDeclared === 'slash' ? '【杀】' : '普通锦囊牌'}`)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|wanglun_zu_qiuxin_reward': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        const tIdx = (ctx.wanglun_zu_qiuxin_reward_targetIndex as number) ?? -1
        if (action === 'decline' || !state.generals[tIdx]?.alive) return
        if (action === 'reward_slash') {
            useVirtualSlash(state, general, tIdx, {
                // 原文「你视为对其使用一张【杀】」：无距离限制且不计入次数
                noRange: true, noLimit: true, label: '（求心）',
            })
            return
        }
        if (action && action.startsWith('reward_trick:')) {
            const kind = action.slice('reward_trick:'.length)
            if (kind === 'dismantle' || kind === 'duel' || kind === 'steal') {
                runQiuxinTrick(state, general, tIdx, kind)
                return
            }
            // 其余普通锦囊走通用虚拟锦囊结算（无懈、距离、帷幕、空城等限制由 handleTrickCard 统一校验）
            const trickMap: Record<string, TrickCardName> = {
                fire_attack: TrickCardName.FIRE_ATTACK,
                iron_chain: TrickCardName.IRON_CHAIN,
                barbarians: TrickCardName.BARBARIANS,
                arrows: TrickCardName.ARROWS,
                peach_garden: TrickCardName.PEACH_GARDEN,
                harvest: TrickCardName.HARVEST,
                draw_two: TrickCardName.DRAW_TWO,
            }
            const trickName = trickMap[kind]
            if (!trickName) return
            const globalTrick = kind === 'barbarians' || kind === 'arrows'
                || kind === 'peach_garden' || kind === 'harvest'
            const targets = kind === 'draw_two'
                ? [indexOfGeneral(state, general)]
                : globalTrick ? [] : [tIdx]
            const trickLabel = ({
                fire_attack: '火攻', iron_chain: '铁索连环', barbarians: '南蛮入侵',
                arrows: '万箭齐发', peach_garden: '桃园结义', harvest: '五谷丰登', draw_two: '无中生有',
            } as Record<string, string>)[kind] ?? '普通锦囊'
            addLog(state, `【${getGeneralName(general)}】【求心】视为使用【${trickLabel}】`)
            executeVirtualTrick(state, general, trickName, CardSuit.NONE, 1, targets, false)
        }
        return
    },

    'SKILL_CHOOSE_TARGET|wanglun_zu_qiuxin_target': (state, general, pending, data) => {
        const targetIdx = data.targetIndex as number | undefined
        state.pendingResponseQueue.shift()
        if (targetIdx === undefined) return
        const target = state.generals[targetIdx]
        if (!target?.alive || target === general) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: targetIdx,
            context: {
                skillId: 'wanglun_zu_qiuxin_choice',
                skillName: '求心',
                description: '选择你令其下一张使用的牌类型',
                options: [
                    { action: 'qiuxin_slash', label: '【杀】' },
                    { action: 'qiuxin_trick', label: '普通锦囊牌' },
                ],
                wanglun_zu_qiuxin_ownerIndex: indexOfGeneral(state, general),
            },
        })
        addLog(state, `【${getGeneralName(general)}】【求心】令【${getGeneralName(target)}】选择牌类型`)
        return
    },

    'SKILL_PICK_CARD|wanglun_zu_jianyuan_pick': (state, general, pending, data) => {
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

    // ── 控制距离 ──
    'SKILL_PICK_CARD|zhanghe_qiaobian_move_card': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const cardIds = (data.cardIds as string[] | undefined)
            ?? (data.cardId ? [data.cardId as string] : [])
        const cardId = cardIds[0]
        const allowed = ctx.candidateCardIds ?? []
        if (!cardId || !allowed.includes(cardId)) {
            return { error: '请选择要移动的牌' }
        }
        const srcIdx = ctx.zhanghe_jie_qiaobian_moveSource
        const destIdx = ctx.zhanghe_jie_qiaobian_moveDest
        state.pendingResponseQueue.shift()
        if (srcIdx !== undefined && destIdx !== undefined) {
            applyFieldMove(state, general, srcIdx, destIdx, cardId, '巧变')
        }
        // 移牌可能触发屯田/枭姬等询问；队列未清空时先排队续接，
        // 否则 enterDiscardPhaseOrSkip 会直接返回，回合停在摸牌阶段无法推进。
        if (state.pendingResponseQueue.length > 0) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: indexOfGeneral(state, general),
                context: { skillId: 'zhanghe_qiaobian_resume', autoExecute: true },
            })
            return
        }
        enterDiscardPhaseOrSkip(state, general)
        return
    },

}

/** 卑势（族荀谌）：首次三恇点名的角色失去最后的手牌后，回复1点体力 */
export function maybeBeishi(state: GameState): void {
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, 'xunchen_zu_beishi')) continue
        if (!owner.beishiDesignated || owner.beishiChosenIndex === undefined) continue
        const watched = state.generals[owner.beishiChosenIndex]
        if (!watched?.alive) {
            // 点名永久保留：目标阵亡只停止观测，之后不再重新点名
            owner.beishiWatchHandCount = undefined
            continue
        }
        const prev = owner.beishiWatchHandCount ?? watched.hand.length
        owner.beishiWatchHandCount = watched.hand.length
        if (prev > 0 && watched.hand.length === 0) {
            if (owner.hp < owner.maxHp) {
                recoverHp(state, owner, 1)
                addLog(state, `【${getGeneralName(owner)}】【卑势】选中的【${getGeneralName(watched)}】失去最后的手牌，回复至 ${owner.hp}/${owner.maxHp}`)
            } else {
                addLog(state, `【${getGeneralName(owner)}】【卑势】选中的【${getGeneralName(watched)}】失去最后的手牌（体力已满）`)
            }
        }
    }
}

/** 三恇的结算：目标自行选择交给你哪些牌，然后获得你使用的牌 */
export function resolveSankuang(state: GameState, owner: GeneralInstance, targetIdx: number, ctx: PendingContext): void {
    const target = state.generals[targetIdx]
    if (!target?.alive) return
    const preHand = target.hand.length
    const x = sankuangConditionCount(target)
    const usedId = ctx.xunchen_zu_sankuang_cardId as string | undefined
    // 至少 X 张是强制项：没有要交的牌时直接进入“获得你使用的牌”
    if (x <= 0 || preHand === 0) {
        settleSankuang(state, owner, target, [], { x, cardId: usedId, preHand })
        return
    }
    const minCount = Math.min(x, preHand)
    askPickCard(state, target, 'xunchen_zu_sankuang_give', '三恇',
        `交给【${getGeneralName(owner)}】至少${minCount}张牌（X=${x}）`,
        {
            count: preHand,
            mode: 'give',
            candidateCardIds: target.hand.map(c => c.id),
            extra: {
                minCount,
                xunchen_zu_sankuang_ownerIndex: state.generals.indexOf(owner),
                xunchen_zu_sankuang_targetIndex: targetIdx,
                xunchen_zu_sankuang_min: minCount,
                xunchen_zu_sankuang_preHandCount: preHand,
                xunchen_zu_sankuang_givenCardCount: x,
                xunchen_zu_sankuang_cardId: usedId,
            },
        })
}
