import { enterDiscardPile } from '../card-loss-hooks'
/** 菜刀类武将的响应条目与结算：按「武将流派」归口，见 general-archetypes.ts */
import type { ResponseHandler } from '../../skill-registry'
import { registerSkillResponse } from '../../skill-registry'
import { pushPickOwnCardAsk, takePickedCardIds } from '../pick-card-ask'
import { cardDisplayName, cardFullName, isSlashCard } from '../../card-utils'
import { addLog } from '../../game-state'
import { getGeneralName } from '../../generals'
import { pendingCtx } from '../../pending-context'
import { cardKeepValue, clearEquipSlot, detachCardFromHandOrEquip, equipCardsOf, aliveGeneralIndices, hasSkill, indexOfGeneral, lowValueCard, recoverHp, triggerXiaoji , hasWushuangSkill, markWineUsed } from '../base'
import { dealDamage, removeCardFromHandOrEquip } from '../damage'
import { fenxinGainableSkills } from '../damage-triggers'
import { IntentRespond, Card, CardCategory, CardSuit, GameState, GeneralInstance, PendingResponse, ResponseType } from 'sgsoffline-shared'
import { healByChenqing, restoreOriginalCard } from './shared'
import { getAttackRange, getHandLimit } from '../../game-state'
import { getGeneralById } from '../../generals'
import { drawForGeneral, loseHp, triggerNishou } from '../damage'
import { drawAfterLoss } from '../shangshi-timing'
import { pushJungongTarget } from '../response-impls'
import { advanceTurnGuarded } from '../skill-core'
import { currentPhaseKey } from '../base'
import { dispatchCardUse, resolveTrickBorrowSword, resolveTrickDismantle } from '../card-play'
import { handleLingjuJieyuanConfirm, resolveFenjianChoice } from '../skill-resolve'
import { cardUseInfoOutsideAction } from '../../legal-actions'
import { markBasicUsed, resolveJueweiRepeat, useVirtualSlash, virtualSlashTargetIndices } from '../card-play-tail'
import { noteExpansionCardUsed } from '../expansion-cards'
import { askPickCard, drawCardsForGeneral } from '../responses/shared'
import { notifyRecast } from '../recast-hooks'
import { BasicCardName, EquipSlot, TrickCardName, TrickType } from 'sgsoffline-shared'
export const SLASH_RESPONSES: Record<string, ResponseHandler> = {
    'SKILL_PICK_CARD|caiwenji_sp_chenqing_discard': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const cardIds = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
        state.pendingResponseQueue.shift()
        const cnt = (ctx.count as number) ?? 4
        const suits: CardSuit[] = []
        for (const id of cardIds.slice(0, cnt)) {
            const res = removeCardFromHandOrEquip(state, general, id)
            if (!('error' in res)) suits.push(res.suit)
        }
        addLog(state, `【${getGeneralName(general)}】【陈情】弃置${suits.length}张牌`)
        const allDiff = suits.length >= 4 && new Set(suits).size === suits.length
        const dying = state.generals[ctx.caiwenji_sp_chenqing_dyingIndex as number]
        const healer = state.generals[ctx.caiwenji_sp_chenqing_ownerIndex as number]
        if (allDiff && dying?.alive && healer?.alive) {
            healByChenqing(state, dying, healer)
        }
        return
    },

    'SKILL_PICK_CARD|caiwenji_sp_moshi': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        const cardIds = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
        const selfIdx = indexOfGeneral(state, general)
        const stage = (ctx.caiwenji_sp_moshi_stage as number) ?? 0
        state.pendingResponseQueue.shift()
        if (action === 'decline' || cardIds.length === 0) {
            finishMoshi(state, general)
            return
        }
        const chosen = cardIds[0]
        const handCard = general.hand.find(c => c.id === chosen)
        const equipCard = Object.values(general.equip).find(c => c?.id === chosen) ?? undefined
        const raw = handCard ?? equipCard
        if (!raw) {
            finishMoshi(state, general)
            return
        }
        const useName = String(ctx.caiwenji_sp_moshi_name)
        const useCategory = ctx.caiwenji_sp_moshi_category as CardCategory
        // 先用探针按转换后的牌名核对合法性/目标；不合法时原牌保持原样留在原区域
        const probe = {
            ...raw,
            name: useName as Card['name'],
            category: useCategory,
            trickType: useCategory === CardCategory.TRICK ? TrickType.INSTANT : undefined,
        } as Card
        const info = cardUseInfoOutsideAction(state, general, probe)
        if (!info.usable) {
            addLog(state, `【${getGeneralName(general)}】【默识】无法使用${cardDisplayName({ name: useName } as Card)}：${info.reason ?? '当前不可用'}`)
            finishMoshi(state, general)
            return
        }
        let card: Card
        if (handCard) {
            card = handCard
        } else {
            const detached = detachCardFromHandOrEquip(state, general, chosen)
            if ('error' in detached) {
                finishMoshi(state, general)
                return
            }
            card = detached
            general.hand.push(card)
        }
        const cardIdx = general.hand.findIndex(c => c.id === card.id)
        card.originalName = card.originalName ?? card.name
        card.originalCategory = card.originalCategory ?? card.category
        card.originalTrickType = card.originalTrickType ?? card.trickType
        card.name = useName as Card['name']
        card.category = useCategory
        // 牌名换成基本牌时不能留着原来的延时锦囊标记，否则会被当延时锦囊结算
        card.trickType = useCategory === CardCategory.TRICK ? TrickType.INSTANT : undefined
        general.moshiUseIndex = (general.moshiUseIndex ?? 0) + 1
        addLog(state, `【${getGeneralName(general)}】【默识】将${cardFullName(card)}当${cardDisplayName({ name: useName } as Card)}使用`)
        // 自指牌与群体锦囊的目标由引擎自己展开，不需要再问「目标角色」
        if (moshiNeedsNoTarget(useName) || info.targets.length === 0) {
            const used = dispatchCardUse(state, general, card, cardIdx, [general])
            if (used && 'error' in used) {
                addLog(state, `【${getGeneralName(general)}】【默识】${used.error}`)
                if (general.hand.includes(card)) restoreOriginalCard(card)
                finishMoshi(state, general)
                return
            }
            pushNextMoshiStage(state, general, stage)
            return
        }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: selfIdx,
            context: {
                skillId: 'caiwenji_sp_moshi_use', skillName: '默识',
                description: '为该牌选择目标',
                candidateIndices: info.targets,
                caiwenji_sp_moshi_cardId: card.id,
                caiwenji_sp_moshi_name: useName,
                caiwenji_sp_moshi_stage: stage,
            },
        })
        return
    },

    'SKILL_PICK_CARD|caochun_shanjia': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        const cardIds = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
        state.pendingResponseQueue.shift()
        const cnt = (ctx.count as number) ?? 1
        const discarded: Card[] = []
        if (action !== 'decline') {
            for (const id of cardIds.slice(0, cnt)) {
                const res = removeCardFromHandOrEquip(state, general, id)
                if (!('error' in res)) discarded.push(res)
            }
        }
        addLog(state, `【${getGeneralName(general)}】【缮甲】弃置${discarded.length}张牌`)
        applyShanjiaBonus(state, general, discarded)
        return
    },

    'SKILL_PICK_CARD|peixiu_juezhi': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const cardIds = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
        state.pendingResponseQueue.shift()
        if (action === 'decline') return
        let sum = 0
        let cnt = 0
        for (const id of cardIds) {
            const res = removeCardFromHandOrEquip(state, general, id)
            if (!('error' in res)) { sum += res.value; cnt++ }
        }
        if (cnt < 2) {
            addLog(state, '【爵制】至少需要弃置两张牌')
            return
        }
        const x = sum % 13 === 0 ? 13 : sum % 13
        const deckIdx = state.deck.findIndex(c => c.value === x)
        if (deckIdx >= 0) {
            const [card] = state.deck.splice(deckIdx, 1)
            general.hand.push(card)
            addLog(state, `【${getGeneralName(general)}】【爵制】弃置${cnt}张牌（点数之和${sum}），获得点数为${x}的${cardFullName(card)}`)
        } else {
            addLog(state, `【${getGeneralName(general)}】【爵制】牌堆中没有点数为${x}的牌`)
        }
        return
    },

    'SKILL_PICK_CARD|lingju_jieyuan_atk': handleLingjuJieyuanPick,

    'SKILL_PICK_CARD|lingju_jieyuan_def': handleLingjuJieyuanPick,

    // ── 多刀 ──
    'SKILL_ACTIVATE_CONFIRM|caiwenji_sp_chenqing': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        const selfIdx = indexOfGeneral(state, general)
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        // 陈情文本是「每轮限一次」，轮 = roundSerial；roundNumber 是行动单元大回合，粒度不对
        general.chenqingRound = state.roundSerial ?? 0
        const dyingIdx = ctx.caiwenji_sp_chenqing_dyingIndex as number
        const cands = aliveGeneralIndices(state, g => g !== general && indexOfGeneral(state, g) !== dyingIdx)
        if (cands.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: selfIdx,
            context: {
                skillId: 'caiwenji_sp_chenqing', skillName: '陈情',
                description: '令另一名其他角色摸四张牌并弃置四张牌',
                candidateIndices: cands, caiwenji_sp_chenqing_dyingIndex: dyingIdx,
            },
        })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|caiwenji_sp_moshi': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        const stage = (ctx.caiwenji_sp_moshi_stage as number) ?? 0
        const list = general.moshiCards ?? []
        const hasCard = general.hand.length > 0 || equipCardsOf(general).length > 0
        if (action !== 'confirm' || !list[stage] || !hasCard) {
            finishMoshi(state, general)
            return
        }
        askPickCard(state, general, 'caiwenji_sp_moshi', '默识',
            `将一张牌当${cardDisplayName({ name: list[stage].name } as Card)}使用（手牌或装备区）`,
            {
                count: 1, mode: 'moshi',
                candidateCardIds: [...general.hand, ...equipCardsOf(general)].map(c => c.id),
                extra: {
                    allowEquip: true,
                    caiwenji_sp_moshi_stage: stage,
                    caiwenji_sp_moshi_name: list[stage].name,
                    caiwenji_sp_moshi_category: list[stage].category,
                },
            })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|caochun_shanjia': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        const drawn = drawCardsForGeneral(state, general, 3)
        addLog(state, `【${getGeneralName(general)}】发动【缮甲】，摸${drawn}张牌`)
        const x = (ctx.caochun_shanjia_discardCount as number) ?? 0
        if (x > 0 && general.hand.length > 0) {
            const cnt = Math.min(x, general.hand.length)
            askPickCard(state, general, 'caochun_shanjia', '缮甲', `弃置${cnt}张牌`, {
                count: cnt, mode: 'discard', extra: { caochun_shanjia_discardCount: cnt },
            })
        } else {
            applyShanjiaBonus(state, general, [])
        }
        return
    },

    'SKILL_ACTIVATE_CONFIRM|caochun_shanjia_slash': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const selfIdx = indexOfGeneral(state, general)
        state.pendingResponseQueue.shift()
        if (action !== 'use' && action !== 'confirm') return
        const cands = aliveGeneralIndices(state, g => g !== general)
        if (cands.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: selfIdx,
            context: {
                skillId: 'caochun_shanjia_slash', skillName: '缮甲',
                description: '选择视为使用【杀】的目标',
                candidateIndices: cands
            },
        })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|chentai_zu_fenjian_choice': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        const choice = action as 'lt' | 'eq' | 'gt' | undefined
        const targetIdx = (ctx.chentai_zu_fenjian_choice_targetIndex as number) ?? -1
        const costId = ctx.chentai_zu_fenjian_choice_costId as string | undefined
        if (!choice || !['lt', 'eq', 'gt'].includes(choice) || targetIdx < 0) return
        return resolveFenjianChoice(state, general, choice, targetIdx, costId)
    },

    'SKILL_ACTIVATE_CONFIRM|gaolan_dengli': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const name = getGeneralName(general)
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        const dlDrawn = drawForGeneral(state, general, 1)
        general.hand.push(...dlDrawn)
        addLog(state, `【${name}】发动【等力】，摸${dlDrawn.length}张牌`)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|gaolan_jungong': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        const name = getGeneralName(general)
        state.pendingResponseQueue.shift()
        const cost = (ctx.gaolan_jungong_cost as number) ?? 1
        if (action === 'loseHp') {
            loseHp(state, general, cost)
            addLog(state, `【${name}】【峻攻】失去${cost}点体力（${general.hp}/${general.maxHp}）`)
            if (general.alive) pushJungongTarget(state, general)
            return
        }
        if (action === 'discard') {
            if (general.hand.length === 0 && !Object.values(general.equip).some(Boolean)) {
                addLog(state, `【${name}】【峻攻】没有可弃置的牌`)
                return
            }
            const pool = [
                ...general.hand.map(c => c.id),
                ...Object.values(general.equip).filter((c): c is Card => !!c).map(c => c.id),
            ]
            askPickCard(state, general, 'gaolan_jungong_discard', '峻攻',
                `弃置${cost}张牌`, {
                count: cost, mode: 'discard', candidateCardIds: pool,
                extra: { gaolan_jungong_cost: cost },
            })
            return
        }
        return
    },

    'SKILL_ACTIVATE_CONFIRM|jiangwei_mou_kunfen': (state, general, pending, data) => {
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action === 'decline') return
        addLog(state, `【${getGeneralName(general)}】发动【困奋】`)
        loseHp(state, general, 1)
        if (general.alive
            && !drawAfterLoss(state, general, 2, { mode: 'general', log: `【${getGeneralName(general)}】【困奋】摸{n}张牌` })) {
            const kfDrawn = drawForGeneral(state, general, 2)
            general.hand.push(...kfDrawn)
            addLog(state, `【${getGeneralName(general)}】【困奋】摸${kfDrawn.length}张牌`)
        }
        return
    },

    'SKILL_ACTIVATE_CONFIRM|jiangwei_mou_ranji': (state, general, pending, data) => {
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action !== 'kunfen' && action !== 'zhaoxiang' && action !== 'both') return
        general.usedLimitedSkills = [...general.usedLimitedSkills, 'jiangwei_mou_ranji']
        const grantKunfen = action === 'kunfen' || action === 'both'
        const grantZhaoxiang = action === 'zhaoxiang' || action === 'both'
        if (grantKunfen) general.acquiredSkills = [...(general.acquiredSkills ?? []), 'jiangwei_mou_kunfen']
        if (grantZhaoxiang) general.acquiredSkills = [...(general.acquiredSkills ?? []), 'huanggai_zhaxiang']
        addLog(state, `【${getGeneralName(general)}】【燃己】获得${grantKunfen && grantZhaoxiang ? '【困奋】和【诈降】' : grantKunfen ? '【困奋】' : '【诈降】'}`)
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'jiangwei_mou_ranji_adjust', skillName: '燃己',
                description: '将手牌数或体力值调整至上限',
                options: [
                    { action: 'hand', label: '将手牌数调整至手牌上限' },
                    { action: 'hp', label: '将体力值回复至上限' },
                ],
                endPhaseSkill: true,
            },
        })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|jiangwei_mou_ranji_adjust': (state, general, pending, data) => {
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action === 'hp') {
            general.hp = general.maxHp
            addLog(state, `【${getGeneralName(general)}】【燃己】将体力值回复至${general.maxHp}`)
        } else {
            const rjLimit = getHandLimit(general, state.generals)
            const rjNeed = rjLimit - general.hand.length
            if (rjNeed > 0) {
                const rjDrawn = drawForGeneral(state, general, rjNeed)
                general.hand.push(...rjDrawn)
                addLog(state, `【${getGeneralName(general)}】【燃己】将手牌数调整至${general.hand.length}张`)
            }
        }
        general.noRecoverUntilKill = true
        addLog(state, `【${getGeneralName(general)}】【燃己】杀死角色前不能回复体力`)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|jiangwei_mou_zhuri_lose': (state, general, pending, data) => {
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action === 'loseSkill') {
            general.lostSkills = [...(general.lostSkills ?? []), 'jiangwei_mou_zhuri']
            addLog(state, `【${getGeneralName(general)}】【逐日】失去此技能直到回合结束`)
            return
        }
        addLog(state, `【${getGeneralName(general)}】【逐日】失去1点体力`)
        loseHp(state, general, 1)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|jiangwei_mou_zhuri_use': (state, general, pending, data) => {
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        const zrAction = action ?? 'decline'
        if (!zrAction.startsWith('use:')) return
        const zrDiscardIdx = state.discard.findIndex(c => c.id === zrAction.slice(4))
        if (zrDiscardIdx < 0) return
        const zrCard = state.discard.splice(zrDiscardIdx, 1)[0]
        general.hand.push(zrCard)
        const zrHandIdx = general.hand.length - 1
        const zrIsSlash = isSlashCard(zrCard)
        const zrSlashUsed = state.attackUsedThisTurn
        const zrLimitBefore = general.slashLimitDelta ?? 0
        if (zrIsSlash) general.slashLimitDelta = zrLimitBefore + 1
        const zrOrders: GeneralInstance[][] = []
        if (zrIsSlash) {
            for (const foe of state.generals) {
                if (!foe.alive || foe === general || foe.faction === general.faction) continue
                zrOrders.push([foe])
            }
        }
        zrOrders.push([])
        for (const zrTargets of zrOrders) {
            const zrOutcome = dispatchCardUse(state, general, zrCard, zrHandIdx, zrTargets)
            if (!zrOutcome || !('error' in zrOutcome)) break
        }
        if (zrIsSlash) {
            general.slashLimitDelta = zrLimitBefore
            state.attackUsedThisTurn = Math.min(state.attackUsedThisTurn, zrSlashUsed)
        }
        addLog(state, `【${getGeneralName(general)}】【逐日】使用了拼点牌${cardFullName(zrCard)}`)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|lujing_zu_juewei': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (!action || action === 'decline') return
        general.jueweiTurn = state.turnSerial
        const equips = equipCardsOf(general)
        if (equips.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'lujing_zu_juewei_pick', skillName: '绝围',
                description: action === 'recast' ? '重铸一张装备牌' : '弃置一张装备牌',
                count: 1, mode: action === 'recast' ? 'recast' : 'discard',
                candidateCardIds: equips.map(c => c.id),
                lujing_zu_juewei_mode: action, lujing_zu_juewei_cardId: ctx.lujing_zu_juewei_cardId,
                lujing_zu_juewei_targetIndices: ctx.lujing_zu_juewei_targetIndices,
            },
        })
        return
    },

    /** 绝围：重铸装备后，由此牌的使用者从原目标中选一名再次使用 */
    'SKILL_CHOOSE_TARGET|lujing_zu_juewei_target': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const targetIdx = data.targetIndex as number | undefined
        const candidates = (ctx.candidateIndices as number[]) ?? []
        if (targetIdx !== undefined && !candidates.includes(targetIdx)) return { error: '目标无效' }
        state.pendingResponseQueue.shift()
        const cardId = ctx.lujing_zu_juewei_repeatCardId as string | undefined
        if (targetIdx === undefined || !cardId) return
        const card = state.discard.find(c => c.id === cardId)
            ?? state.generals.flatMap(g => g.hand).find(c => c.id === cardId)
        if (!card) return
        resolveJueweiRepeat(state, general, card, targetIdx)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|lujing_zu_tanfeng_miss': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        const ownerIdx = ctx.lujing_zu_tanfeng_missOwner as number | undefined
        const owner = ownerIdx === undefined ? undefined : state.generals[ownerIdx]
        if (ownerIdx === undefined || !owner?.alive || !general.alive) return
        addLog(state, `【${getGeneralName(general)}】【探锋】未造成伤害，视为对【${getGeneralName(owner)}】使用一张【杀】`)
        useVirtualSlash(state, general, ownerIdx, { label: '（探锋）', noLimit: true })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|machao_sp_zhuiji': (state, general, pending, data) => {
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action === 'recast') {
            let recast = 0
            const recastCards: Card[] = []
            for (const slot of Object.values(EquipSlot)) {
                if (!general.equip[slot]) continue
                const lost = clearEquipSlot(state, general, slot)
                if (!lost) continue
                enterDiscardPile(state, lost)
                triggerXiaoji(state, general)
                triggerNishou(state, general, lost)
                recastCards.push(lost)
                recast++
            }
            if (recast > 0) {
                const drawn = drawForGeneral(state, general, recast)
                general.hand.push(...drawn)
            }
            addLog(state, `【${getGeneralName(general)}】【追击】重铸${recast}张装备牌`)
            for (const card of recastCards) notifyRecast(state, general, card)
            return
        }
        // 弃一张牌作为【追击】的代价：弃哪张由自己挑（原来按价值代挑）
        if (pushPickOwnCardAsk(state, general, {
            skillId: 'machao_sp_zhuiji_discard',
            skillName: '追击',
            description: '【追击】选择一张牌弃置（手牌或装备区）',
        })) {
            addLog(state, `【${getGeneralName(general)}】【追击】选择要弃置的一张牌`)
            return
        }
        for (const slot of Object.values(EquipSlot)) {
            if (!general.equip[slot]) continue
            const lost = clearEquipSlot(state, general, slot)
            if (!lost) continue
            enterDiscardPile(state, lost)
            triggerXiaoji(state, general)
            triggerNishou(state, general, lost)
            addLog(state, `【${getGeneralName(general)}】【追击】弃置${cardFullName(lost)}`)
            return
        }
        return
    },

    'SKILL_ACTIVATE_CONFIRM|qianzhao_kuansai': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        const kuansaiOwner = state.generals[ctx.qianzhao_kuansai_ownerIndex as number]
        // 第一阶段：牵招本人决定是否发动；多目标时再由牵招任选其中一名目标
        if (ctx.qianzhao_kuansai_stage === 'owner') {
            if (action !== 'confirm' || !kuansaiOwner) return
            const kuansaiCandidates = ((ctx.qianzhao_kuansai_candidates as number[] | undefined) ?? [])
                .filter((idx) => state.generals[idx]?.alive)
            if (kuansaiCandidates.length > 1) {
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_CHOOSE_TARGET,
                    targetGeneralIndex: ctx.qianzhao_kuansai_ownerIndex as number,
                    context: {
                        skillId: 'qianzhao_kuansai_target',
                        skillName: '款塞',
                        description: '选择一名目标角色：其交给你一张牌，或令你回复1点体力',
                        candidateIndices: kuansaiCandidates,
                        qianzhao_kuansai_ownerIndex: ctx.qianzhao_kuansai_ownerIndex,
                    },
                })
                return
            }
            const kuansaiTargetIndex = kuansaiCandidates[0] ?? (ctx.qianzhao_kuansai_targetIndex as number)
            const kuansaiTarget = state.generals[kuansaiTargetIndex]
            if (!kuansaiTarget?.alive) return
            kuansaiOwner.kuansaiTurn = state.turnSerial
            addLog(state, `【${getGeneralName(kuansaiOwner)}】发动【款塞】`)
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: kuansaiTargetIndex,
                context: {
                    skillId: 'qianzhao_kuansai',
                    skillName: '款塞',
                    description: '交给牵招一张牌，或令其回复1点体力',
                    options: [
                        { action: 'give', label: '交给牵招一张牌' },
                        { action: 'heal', label: '令牵招回复1点体力' },
                    ],
                    qianzhao_kuansai_ownerIndex: ctx.qianzhao_kuansai_ownerIndex,
                    qianzhao_kuansai_stage: 'target',
                },
            })
            return
        }
        if (action !== 'give' && action !== 'heal') return
        if (action === 'give' && general.hand.length > 0) {
            // 「将一张手牌交给」：交哪张由出牌人自己挑
            if (pushPickOwnCardAsk(state, general, {
                skillId: 'qianzhao_kuansai_give',
                skillName: '款塞',
                description: `【款塞】选择一张手牌交给【${getGeneralName(kuansaiOwner)}】`,
                allowEquip: false,
                extraContext: { qianzhao_kuansai_ownerIndex: ctx.qianzhao_kuansai_ownerIndex },
            })) return
        }
        if (kuansaiOwner?.alive && kuansaiOwner.hp < kuansaiOwner.maxHp) {
            recoverHp(state, kuansaiOwner, 1)
            addLog(state, `【${getGeneralName(kuansaiOwner)}】【款塞】回复1点体力（${kuansaiOwner.hp}/${kuansaiOwner.maxHp}）`)
        }
        return
    },

    'SKILL_CHOOSE_TARGET|caiwenji_sp_chenqing': (state, general, pending, data) => {
        const chosenIdx = data.targetIndex as number | undefined
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        const selfIdx = indexOfGeneral(state, general)
        const targetIdx = chosenIdx ?? pendingCtx(pending).targetIndex
        const chosen = typeof targetIdx === 'number' ? state.generals[targetIdx] : undefined
        state.pendingResponseQueue.shift()
        if (action === 'decline' || !chosen) return
        const n = drawCardsForGeneral(state, chosen, 4)
        const cnt = Math.min(4, chosen.hand.length)
        addLog(state, `【${getGeneralName(general)}】【陈情】令【${getGeneralName(chosen)}】摸${n}张牌`)
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: targetIdx as number,
            context: {
                skillId: 'caiwenji_sp_chenqing_discard', skillName: '陈情',
                description: `弃置${cnt}张牌（花色均不相同则视为对濒死角色使用【桃】）`,
                count: cnt, mode: 'discard',
                caiwenji_sp_chenqing_dyingIndex: ctx.caiwenji_sp_chenqing_dyingIndex,
                caiwenji_sp_chenqing_ownerIndex: selfIdx,
            },
        })
        return
    },

    'SKILL_CHOOSE_TARGET|caiwenji_sp_moshi_use': (state, general, pending, data) => {
        const chosenIdx = data.targetIndex as number | undefined
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        const cardId = ctx.caiwenji_sp_moshi_cardId as string
        const candidates = ctx.candidateIndices ?? []
        const targetIdx = chosenIdx ?? pendingCtx(pending).targetIndex
        state.pendingResponseQueue.shift()
        const handCard = general.hand.find(c => c.id === cardId)
        if (action !== 'confirm' || typeof targetIdx !== 'number' || !candidates.includes(targetIdx)
            || !state.generals[targetIdx]?.alive || !handCard) {
            if (handCard) restoreOriginalCard(handCard)
            finishMoshi(state, general)
            return
        }
        const res = dispatchCardUse(state, general, handCard, general.hand.indexOf(handCard), [state.generals[targetIdx]])
        if (res && 'error' in res) {
            addLog(state, `【${getGeneralName(general)}】【默识】${res.error}`)
            if (general.hand.includes(handCard)) restoreOriginalCard(handCard)
            finishMoshi(state, general)
            return
        }
        pushNextMoshiStage(state, general, (ctx.caiwenji_sp_moshi_stage as number) ?? 0)
        return
    },

    'SKILL_CHOOSE_TARGET|caochun_shanjia_slash': (state, general, pending, data) => {
        const chosenIdx = data.targetIndex as number | undefined
        const action = data.action as string | undefined
        const selfIdx = indexOfGeneral(state, general)
        const targetIdx = chosenIdx ?? pendingCtx(pending).targetIndex
        const chosen = typeof targetIdx === 'number' ? state.generals[targetIdx] : undefined
        state.pendingResponseQueue.shift()
        if (action === 'decline' || !chosen) return
        addLog(state, `【${getGeneralName(general)}】【缮甲】视为对【${getGeneralName(chosen)}】使用一张【杀】`)
        const slash = {
            id: `shanjia_${state.turnSerial}_${targetIdx}`, name: BasicCardName.ATTACK,
            suit: CardSuit.NONE, value: 7, category: CardCategory.BASIC, virtual: true,
        } as unknown as Card
        state.pendingResponseQueue.unshift({
            type: ResponseType.DODGE,
            targetGeneralIndex: targetIdx as number,
            context: {
                attackCard: slash, attackerGeneralIndex: selfIdx,
                requiredDodges: hasWushuangSkill(general) ? 2 : 1,
                dodgesReceived: 0, virtual: true,
            },
        })
        return
    },

    'SKILL_CHOOSE_TARGET|gaolan_jungong_target': (state, general, pending, data) => {
        const singleIdx = data.targetIndex as number | undefined
        const name = getGeneralName(general)
        state.pendingResponseQueue.shift()
        const jgTargetIdx = singleIdx
        if (jgTargetIdx === undefined || !state.generals[jgTargetIdx]?.alive) {
            addLog(state, `【${name}】【峻攻】放弃了目标，视为使用的【杀】未生效`)
            return
        }
        let createdId: string | undefined
        const jgResult = useVirtualSlash(state, general, jgTargetIdx, {
            noRange: true, noLimit: true, label: '（峻攻）',
            onCreated: (vc) => { createdId = vc.id },
        })
        if (jgResult && 'error' in jgResult) {
            addLog(state, `【${name}】【峻攻】${jgResult.error}`)
            return
        }
        if (createdId) {
            general.jungongSlashId = createdId
            general.jungongCount = (general.jungongCount ?? 0) + 1
            addLog(state, `【${name}】【峻攻】本阶段已发动${general.jungongCount}次`)
        }
        return
    },

    'SKILL_CHOOSE_TARGET|lujing_zu_tanfeng_target': (state, general, pending, data) => {
        const targetIdx = data.targetIndex as number | undefined
        state.pendingResponseQueue.shift()
        if (targetIdx === undefined) return
        general.tanfengPhaseKey = currentPhaseKey(state)
        const res = useVirtualSlash(state, general, targetIdx, {
            noLimit: true, ignoreArmor: true, label: '（探锋）',
            onCreated: (vc) => {
                general.tanfengCardId = vc.id
                ;vc.tanfengOwner = state.generals.indexOf(general)
                ;vc.tanfengTarget = targetIdx
            },
        })
        if (res && 'error' in res) {
            general.tanfengPhaseKey = undefined
            return res
        }
        return
    },

    'SKILL_PICK_CARD|gaolan_jungong_discard': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        const ids = [...new Set((data.cardIds as string[] | undefined)
            ?? (data.cardId ? [data.cardId as string] : []))]
        const name = getGeneralName(general)
        const cost = (ctx.gaolan_jungong_cost as number) ?? 1
        if (action === 'decline') {
            state.pendingResponseQueue.shift()
            addLog(state, `【${name}】【峻攻】放弃支付，技能未发动`)
            return
        }
        // 文本只有“弃置 X 张牌”或“失去 X 点体力”两种代价，不允许混合支付
        if (ids.length !== cost) {
            return { error: `【峻攻】需要弃置${cost}张牌，或改为失去${cost}点体力` }
        }
        const removable = ids.every(id => general.hand.some(c => c.id === id)
            || Object.values(general.equip).some(c => c?.id === id))
        if (!removable) return { error: '所选牌不在你的手牌或装备区' }
        state.pendingResponseQueue.shift()
        for (const id of ids) removeCardFromHandOrEquip(state, general, id)
        addLog(state, `【${name}】【峻攻】弃置${ids.length}张牌作为代价`)
        if (general.alive) pushJungongTarget(state, general)
        return
    },

    'SKILL_PICK_CARD|lujing_zu_juewei_pick': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        const cardId = (data.cardId as string | undefined)
            ?? (data.cardIds as string[] | undefined)?.[0]
        const picked = equipCardsOf(general).find(c => c.id === cardId)
        if (!picked) return { error: '请选择一张装备牌' }
        const removed = removeCardFromHandOrEquip(state, general, picked.id)
        if ('error' in removed) return removed
        if (ctx.lujing_zu_juewei_mode === 'void') {
            general.jueweiVoidCardId = String(ctx.lujing_zu_juewei_cardId)
            addLog(state, `【${getGeneralName(general)}】【绝围】弃置${cardFullName(picked)}，令此牌无效`)
        } else {
            general.lujing_zu_juewei_repeatCardId = String(ctx.lujing_zu_juewei_cardId)
            general.jueweiRepeatTargets = (ctx.lujing_zu_juewei_targetIndices as number[] | undefined) ?? []
            const drawn = drawForGeneral(state, general, 1)
            general.hand.push(...drawn)
            // 重铸：计入重铸钩子（与其它“重铸”一致；removeCardFromHandOrEquip 已触发失去牌相关钩子）
            if (removed && typeof removed === 'object' && 'id' in removed) notifyRecast(state, general, removed as any)
            addLog(state, `【${getGeneralName(general)}】【绝围】重铸${cardFullName(picked)}，摸${drawn.length}张牌`)
        }
        return
    },

    // ── 加伤 ──
    'SKILL_ACTIVATE_CONFIRM|lingju_fenxin': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        const deadIdx = ctx.lingju_fenxin_deadIndex as number
        const dead = state.generals[deadIdx]
        if (!dead) return
        const def = getGeneralById(dead.generalId)
        // 与 triggerLingjuFenxin 使用同一套过滤：限定/觉醒/使命/主公/持恒技不可获得
        const usable = fenxinGainableSkills(dead, general)
        const gained: string[] = []
        for (const skill of usable) {
            general.acquiredSkills = [...(general.acquiredSkills ?? []), skill.id]
            gained.push(skill.name)
        }
        if (gained.length > 0) {
            addLog(state, `【${getGeneralName(general)}】发动【焚心】，获得【${def?.name ?? dead.generalId}】的技能：${gained.join('、')}`)
        }
        return
    },

    'SKILL_ACTIVATE_CONFIRM|lingju_jieyuan_atk': handleLingjuJieyuanConfirm,

    'SKILL_ACTIVATE_CONFIRM|lingju_jieyuan_def': handleLingjuJieyuanConfirm,

    'SKILL_ACTIVATE_CONFIRM|wangling_zu_bolong_choice': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        const owner = state.generals[(ctx.wangling_zu_bolong_ownerIndex as number) ?? -1]
        if (!owner?.alive) return
        if (action === 'pay') {
            // 选项二：目标交给王凌 X 张牌（X 为手牌数），然后目标视为对王凌使用【酒】（王凌获得酒加成）。
            // 支付牌可以是手牌或装备区牌；X=0 或牌量不足时该选项不可用。
            const need = owner.hand.length
            const poolIds = [...general.hand, ...equipCardsOf(general)].map(c => c.id)
            if (need <= 0 || poolIds.length < need) return
            askPickCard(state, general, 'wangling_zu_bolong_pay', '驳龙',
                `交给【${getGeneralName(owner)}】${need}张牌，然后视为对其使用【酒】`, {
                count: need,
                mode: 'give',
                candidateCardIds: poolIds,
                extra: {
                    allowEquip: true, exactCount: true, mandatory: true,
                    wangling_zu_bolong_ownerIndex: ctx.wangling_zu_bolong_ownerIndex,
                },
            })
            return
        }
        if (action !== 'give') return
        const poolIds = [...owner.hand, ...equipCardsOf(owner)].map(c => c.id)
        if (poolIds.length === 0) return
        askPickCard(state, owner, 'wangling_zu_bolong_give', '驳龙', '交给其一张牌', {
            count: 1,
            mode: 'give',
            candidateCardIds: poolIds,
            extra: {
                allowEquip: true, exactCount: true, mandatory: true,
                wangling_zu_bolong_targetIndex: state.generals.indexOf(general),
            },
        })
        return
    },

    'SKILL_PICK_CARD|wangling_zu_bolong_pay': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        const action = data.action as string | undefined
        if (action === 'decline') return
        const ids = [...new Set((data.cardIds as string[] | undefined)
            ?? (data.cardId ? [data.cardId as string] : []))]
        const owner = state.generals[(ctx.wangling_zu_bolong_ownerIndex as number) ?? -1]
        if (!owner?.alive) return
        const need = owner.hand.length
        if (need <= 0 || ids.length !== need) return { error: `需要交给对方${need}张牌` }
        const moved: Card[] = []
        for (const id of ids) {
            const removed = detachCardFromHandOrEquip(state, general, id)
            if ('error' in removed) return removed
            moved.push(removed)
        }
        for (const c of moved) owner.hand.push(c)
        // 酒的效果落在王凌身上（目标视为对王凌使用【酒】）；该虚拟酒不计使用次数，因此不写 wineUsedPhaseKey
        owner.wineDrunk = true
        addLog(state, `【${getGeneralName(general)}】【驳龙】交给【${getGeneralName(owner)}】${moved.length}张牌，视为对其使用一张【酒】`)
        return
    },

    'SKILL_CHOOSE_TARGET|wangling_zu_bolong_target': (state, general, pending, data) => {
        const targetIdx = data.targetIndex as number | undefined
        state.pendingResponseQueue.shift()
        if (targetIdx === undefined) return
        const target = state.generals[targetIdx]
        if (!target?.alive) return
        general.bolongPhaseKey = currentPhaseKey(state)
        const ownerCards = [...general.hand, ...equipCardsOf(general)].length
        const need = general.hand.length
        const targetPool = [...target.hand, ...equipCardsOf(target)].length
        const options: Array<{ action: string; label: string }> = []
        if (ownerCards > 0) {
            options.push({
                action: 'give',
                label: `交给【${getGeneralName(general)}】一张牌，然后其视为对你使用雷【杀】`,
            })
        }
        if (need > 0 && targetPool >= need) {
            options.push({
                action: 'pay',
                label: `交给【${getGeneralName(general)}】${need}张牌，然后你视为对其使用【酒】`,
            })
        }
        if (options.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: targetIdx,
            context: {
                skillId: 'wangling_zu_bolong_choice',
                skillName: '驳龙',
                mandatory: true,
                description: `【${getGeneralName(general)}】发动【驳龙】：选择一项`,
                options,
                wangling_zu_bolong_ownerIndex: state.generals.indexOf(general),
            },
        })
        return
    },

    'SKILL_PICK_CARD|wangling_zu_bolong_give': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        const cardId = (data.cardId as string | undefined)
            ?? (data.cardIds as string[] | undefined)?.[0]
        if (!cardId) return
        const targetIdx = (ctx.wangling_zu_bolong_targetIndex as number) ?? -1
        const target = state.generals[targetIdx]
        if (!target?.alive) return
        const removed = detachCardFromHandOrEquip(state, general, cardId)
        if ('error' in removed) return removed
        target.hand.push(removed)
        addLog(state, `【${getGeneralName(general)}】【驳龙】将${cardFullName(removed)}交给【${getGeneralName(target)}】，视为对其使用雷【杀】`)
        // 驳龙的雷【杀】是无色虚拟牌：无距离限制、不计入出杀次数（官方 FAQ）
        const slash = useVirtualSlash(state, general, targetIdx,
            { label: '（驳龙）', nature: 'thunder', noRange: true, noLimit: true })
        if (slash && 'error' in slash) addLog(state, `【驳龙】雷【杀】未能生效（${slash.error}）`)
        return
    },

    // ── 强中 ──
    'SKILL_ACTIVATE_CONFIRM|chengji_chuming_end': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        const action = data.action as string | undefined
        if (!action || action === 'decline') return
        const owner = state.generals[ctx.chengji_chuming_end_sourceIndex as number]
        const card = state.discard.find(c => c.id === ctx.chengji_chuming_end_cardId as string)
        if (!owner?.alive || !card) return
        const asTrick = (name: TrickCardName): Card => ({ ...card, name, trickType: TrickType.INSTANT })
        if (action === 'guohe') {
            addLog(state, `【${getGeneralName(owner)}】【畜鸣】${getGeneralName(general)}将${cardFullName(card)}当【过河拆桥】对【${getGeneralName(owner)}】使用`)
            resolveTrickDismantle({
                state, general,
                card: asTrick(TrickCardName.DISMANTLE),
                targets: [owner],
                triggerJizhi: false,
                isBlackCard: card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB,
                aoeExclude: [],
                extra: undefined,
            })
            return
        }
        if (action.startsWith('jiedao:')) {
            const killTarget = state.generals[Number(action.slice('jiedao:'.length))]
            if (!killTarget?.alive || killTarget === owner || !owner.equip.weapon) return
            addLog(state, `【${getGeneralName(owner)}】【畜鸣】${getGeneralName(general)}将${cardFullName(card)}当【借刀杀人】令【${getGeneralName(owner)}】对【${getGeneralName(killTarget)}】使用【杀】`)
            resolveTrickBorrowSword({
                state, general,
                card: asTrick(TrickCardName.BORROW_SWORD),
                targets: [owner, killTarget],
                triggerJizhi: false,
                isBlackCard: card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB,
                aoeExclude: [],
                extra: undefined,
            })
        }
    },

}

/** 竭缘（灵雎）：确认后选牌，攻击/防御两半共用；数值由 ctx.lingju_jieyuan_delta 给出（背水后为 2） */
export function handleLingjuJieyuanPick(
    state: GameState, general: GeneralInstance, pending: PendingResponse, data: IntentRespond,
): void {
    const action = data.action as string | undefined
    const ctx = pendingCtx(pending)
    const cardIds = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    state.pendingResponseQueue.shift()
    const atkSlot = ctx.skillId === 'lingju_jieyuan_atk'
    const delta = (ctx.lingju_jieyuan_delta as number) ?? 1
    let ok = false
    if (action !== 'decline' && cardIds.length > 0) {
        const res = removeCardFromHandOrEquip(state, general, cardIds[0])
        ok = !('error' in res)
    }
    const attackerIdx = ctx.lingju_jieyuan_attackerIndex as number
    const targetIdx = ctx.lingju_jieyuan_targetIndex as number
    const amount = ((ctx.lingju_jieyuan_amount as number) ?? 1) + (ok ? (atkSlot ? delta : -delta) : 0)
    if (ok) addLog(state, `【${getGeneralName(general)}】【竭缘】令此伤害${atkSlot ? `+${delta}` : `-${delta}`}`)
    if (amount > 0) {
        dealDamage(state, state.generals[attackerIdx], state.generals[targetIdx], amount,
            ctx.lingju_jieyuan_cardId as string | undefined,
            { ...(ctx.lingju_jieyuan_resumeOpts ?? {}), skipJieyuan: true })
    }
}

/** 选牌类响应：按「响应类型|skillId」注册 */

/** 默识：视为使用的牌名里，目标由引擎自行确定、不需要再问「目标角色」的那些 */
function moshiNeedsNoTarget(name: string): boolean {
    return name === BasicCardName.PEACH || name === BasicCardName.WINE
        || name === TrickCardName.DRAW_TWO
        || name === TrickCardName.BARBARIANS || name === TrickCardName.ARROWS
        || name === TrickCardName.PEACH_GARDEN || name === TrickCardName.HARVEST
        || name === TrickCardName.IRON_CHAIN
}

/** 默识：两段结算完毕（或放弃）后，排队回弃牌阶段继续 */
function finishMoshi(state: GameState, general: GeneralInstance): void {
    if (!general.alive) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'caiwenji_sp_discard_resume', skillName: '默识',
            autoExecute: true,
        },
    })
}

/** 默识：一段结算结束后询问下一段 */
function pushNextMoshiStage(state: GameState, general: GeneralInstance, stage: number): void {
    const list = general.moshiCards ?? []
    const hasCard = general.hand.length > 0 || equipCardsOf(general).length > 0
    if (!list[stage + 1] || !hasCard) {
        finishMoshi(state, general)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'caiwenji_sp_moshi', skillName: '默识',
            description: `将一张牌当${cardDisplayName({ name: list[stage + 1].name } as Card)}使用`,
            caiwenji_sp_moshi_stage: stage + 1,
        },
    })
}

/** 缮甲：根据弃置的牌给予本阶段加成 */
export function applyShanjiaBonus(state: GameState, general: GeneralInstance, discarded: Card[]): void {
    const hasBasic = discarded.some(c => c.category === CardCategory.BASIC)
    const hasTrick = discarded.some(c => c.category === CardCategory.TRICK)
    const hasNonEquip = discarded.some(c => c.category !== CardCategory.EQUIPMENT)
    const notes: string[] = []
    if (!hasBasic) {
        general.slashLimitDelta = (general.slashLimitDelta ?? 0) + 1
        notes.push('本阶段使用【杀】的次数上限+1')
    }
    if (!hasTrick) {
        general.infiniteRangePhase = true
        notes.push('本阶段使用牌无距离限制')
    }
    if (!hasNonEquip) {
        notes.push('可视为使用一张不计入次数的【杀】')
    }
    if (notes.length > 0) {
        addLog(state, `【${getGeneralName(general)}】【缮甲】：${notes.join('；')}`)
    }
    if (!hasNonEquip && state.generals.some(g => g.alive && g !== general)) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: 'caochun_shanjia_slash', skillName: '缮甲',
                description: '视为使用一张不计入次数的【杀】',
                options: [{ action: 'use', label: '选择目标使用【杀】' }, { action: 'decline', label: '不发动' }],
            },
        })
    }
}

// 追击的代价弃牌落地：牌由本人自选
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'machao_sp_zhuiji_discard', ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data)
    if ('error' in picked) return picked
    state.pendingResponseQueue.shift()
    const removed = removeCardFromHandOrEquip(state, general, picked.ids[0])
    if ('error' in removed) return removed
    // 移除函数已入弃牌堆；重复 push 会让同一张牌在牌堆里出现两份
    addLog(state, `【${getGeneralName(general)}】【追击】弃置${cardFullName(removed)}`)
}) as ResponseHandler)

// 款塞的选目标：牵招从多目标牌的目标里任选一名，选中后进入其「交牌或回血」确认
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'qianzhao_kuansai_target', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const candidates = ((ctx.candidateIndices as number[] | undefined) ?? [])
        .filter((idx) => state.generals[idx]?.alive)
    const chosen = data.targetIndex as number | undefined
    state.pendingResponseQueue.shift()
    if (data.action === 'decline' || chosen === undefined || !candidates.includes(chosen)) return
    const ownerIdx = ctx.qianzhao_kuansai_ownerIndex as number | undefined
    const owner = typeof ownerIdx === 'number' ? state.generals[ownerIdx] : undefined
    if (!owner?.alive) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: chosen,
        context: {
            skillId: 'qianzhao_kuansai',
            skillName: '款塞',
            description: '交给牵招一张牌，或令其回复1点体力',
            options: [
                { action: 'give', label: '交给牵招一张牌' },
                { action: 'heal', label: '令牵招回复1点体力' },
            ],
            qianzhao_kuansai_ownerIndex: ownerIdx,
            qianzhao_kuansai_stage: 'target',
        },
    })
}) as ResponseHandler)

// 款塞的交牌落地：牌由出牌人自选，交完再进持有者的手牌
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'qianzhao_kuansai_give', ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data, false)
    if ('error' in picked) return picked
    state.pendingResponseQueue.shift()
    const at = general.hand.findIndex((c) => c.id === picked.ids[0])
    if (at < 0) return { error: '手牌中没有此牌' }
    const [gift] = general.hand.splice(at, 1)
    const ownerIdx = pendingCtx(pending).qianzhao_kuansai_ownerIndex ?? -1
    const owner = state.generals[ownerIdx]
    if (owner?.alive) owner.hand.push(gift)
    addLog(state, `【${getGeneralName(general)}】【款塞】将${cardFullName(gift)}交给【${getGeneralName(owner)}】`)
}) as ResponseHandler)
