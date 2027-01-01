import { enterDiscardPile } from '../card-loss-hooks'
/** 直伤类武将的响应条目与结算：按「武将流派」归口，见 general-archetypes.ts */
import type { ResponseHandler } from '../../skill-registry'
import { LIESHI_OPTIONS, applyLieshiOption, lieshiDisabledReason, lieshiOptionUsable } from './shared'
import { cardFullName, isSlashName } from '../../card-utils'
import { addLog, getAttackRange } from '../../game-state'
import { getGeneralName } from '../../generals'
import { pendingCtx } from '../../pending-context'
import { cardKeepValue, detachCardFromHandOrEquip, drinkVirtualWine, aliveGeneralIndices, indexOfGeneral, triggerLianying } from '../base'
import { askChooseTarget, dealDamage, removeCardFromHandOrEquip } from '../damage'
import { drawCardsForGeneral } from '../responses/shared'
import { CardSuit, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { randomInt } from '../../rng'
import { drawForGeneral } from '../damage'
import { takeShandaoCard } from '../response-impls'
import { finishShandao } from '../skill-asks'
import { pushShandaoPick } from '../skill-resolve'
import { askPickCard } from '../responses/shared'
import { BasicCardName, Card } from 'sgsoffline-shared'
import { maybeZongxuan } from '../damage-triggers'
import { performSkillJudge } from '../judge'
import { notifyRecast } from '../recast-hooks'
export const DIRECT_DAMAGE_RESPONSES: Record<string, ResponseHandler> = {
    // ── 刚烈（谋夏侯惇）：选项1 弃牌 / 选项2 伤害，黑色与手牌数相同会互相续接 ──
    'SKILL_ACTIVATE_CONFIRM|xiahoudun_mou_ganglie': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (!action || action === 'decline') return
        const owner = state.generals[(ctx.xiahoudun_ganglie_mouOwnerIndex as number) ?? -1] ?? general
        const source = state.generals[(ctx.xiahoudun_ganglie_mouSourceIndex as number) ?? -1]
        if (!owner?.alive || !source?.alive) return
        if (action === 'ganglie_mou_option1') askGanglieMouDiscard(state, owner, source)
        else if (action === 'ganglie_mou_option2') resolveGanglieMouDamage(state, owner, source)
        return
    },

    'SKILL_CHOOSE_TARGET|xiahoudun_mou_ganglie_role': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const idx = data.targetIndex as number | undefined
        state.pendingResponseQueue.shift()
        const owner = state.generals[(ctx.xiahoudun_ganglie_mouOwnerIndex as number) ?? -1]
        const source = state.generals[(ctx.xiahoudun_ganglie_mouSourceIndex as number) ?? -1]
        if (!owner?.alive || !source?.alive || idx === undefined) return
        const who = state.generals[idx]
        if (!who || (who !== owner && who !== source)) return
        askGanglieMouDiscardFrom(state, owner, source, who)
        return
    },

    // ── 刚烈（夏侯惇-竞）：确认后先选一名其他角色，再判定 ──
    'SKILL_CHOOSE_TARGET|xiahoudun_jing_ganglie': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const idx = data.targetIndex as number | undefined
        const candidates = (ctx.candidateIndices as number[]) ?? []
        if (idx === undefined || !candidates.includes(idx)) return { error: '请选择一名其他角色' }
        const picked = state.generals[idx]
        if (!picked?.alive || picked === general) return { error: '目标无效' }
        state.pendingResponseQueue.shift()
        performSkillJudge(state, general, 'ganglie_jing', '刚烈', { ganglieJingTargetIndex: idx })
        return
    },

    'SKILL_PICK_CARD|xiahoudun_mou_ganglie': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const cardId = (data.cardIds as string[] | undefined)?.[0] ?? (data.cardId as string | undefined)
        state.pendingResponseQueue.shift()
        const owner = state.generals[(ctx.xiahoudun_ganglie_mouOwnerIndex as number) ?? -1]
        const source = state.generals[(ctx.xiahoudun_ganglie_mouSourceIndex as number) ?? -1]
        if (!owner?.alive || !source?.alive || !cardId) return
        const res = removeCardFromHandOrEquip(state, owner, cardId)
        if ('error' in res) return
        finishGanglieMouDiscard(state, owner, source, owner, res)
        return
    },

    'TRICK_TARGET_CARD_PICK|xiahoudun_mou_ganglie': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const who = state.generals[(ctx.targetIndex as number) ?? -1]
        const owner = state.generals[(ctx.xiahoudun_ganglie_mouOwnerIndex as number) ?? -1]
        const source = state.generals[(ctx.xiahoudun_ganglie_mouSourceIndex as number) ?? -1]
        state.pendingResponseQueue.shift()
        if (!who?.alive || !owner?.alive || !source?.alive) return
        const action = data.action as string | undefined
        const wantId = data.cardId as string | undefined
        let card: Card | undefined
        if (action === 'hand' && who.hand.length > 0) {
            const exact = wantId ? who.hand.findIndex(c => c.id === wantId) : -1
            card = who.hand.splice(exact >= 0 ? exact : randomInt(who.hand.length), 1)[0]
        } else if (action === 'judge' && ctx.noJudge !== true && who.judgeZone.length > 0) {
            const exact = wantId ? who.judgeZone.findIndex(c => c.id === wantId) : -1
            card = who.judgeZone.splice(exact >= 0 ? exact : 0, 1)[0]
        } else {
            const slot = (['weapon', 'armor', 'plus_horse', 'minus_horse'] as const)
                .find(s => !!who.equip[s] && (action ? action === s : true))
            if (slot) {
                const res = removeCardFromHandOrEquip(state, who, who.equip[slot]!.id)
                if (!('error' in res)) card = res
            }
        }
        if (!card) return
        if (!state.discard.includes(card)) enterDiscardPile(state, card)
        addLog(state, `【${getGeneralName(owner)}】【刚烈】弃置【${getGeneralName(who)}】的${cardFullName(card)}`)
        finishGanglieMouDiscard(state, owner, source, who, card)
        return
    },

    // ── 清俭（谋夏侯惇）：令被弃单张牌的角色收回此牌，然后摸一张 ──
    'SKILL_ACTIVATE_CONFIRM|xiahoudun_mou_qingjian': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action === 'decline') return
        const cardId = ctx.xiahoudun_mou_qingjian_cardId as string | undefined
        const discarderIdx = ctx.xiahoudun_mou_qingjian_discarderIndex as number | undefined
        const discarder = discarderIdx !== undefined ? state.generals[discarderIdx] : undefined
        if (!cardId || discarderIdx === undefined || !discarder?.alive) return
        const idx = state.discard.findIndex(c => c.id === cardId)
        if (idx < 0) return
        const [card] = state.discard.splice(idx, 1)
        discarder.hand.push(card)
        const drawn = drawForGeneral(state, general, 1)
        general.hand.push(...drawn)
        general.mouQingjianRounds = { ...(general.mouQingjianRounds ?? {}), [discarderIdx]: state.roundSerial ?? 0 }
        addLog(state, `【${getGeneralName(general)}】【清俭】令【${getGeneralName(discarder)}】获得${cardFullName(card)}，然后摸${drawn.length}张牌`)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|xuncai_zu_lieshi': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        if (!action || !action.startsWith('lieshi_')) return
        applyLieshiOption(state, general, action.slice('lieshi_'.length))
        continueLieshi(state, general, action, ctx.xuncai_zu_lieshi_targetIndex as number | undefined)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|xuncai_zu_lieshi_choice': (state, general, pending, data) => {
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (!action || !action.startsWith('lieshi_')) return
        applyLieshiOption(state, general, action.slice('lieshi_'.length))
        return
    },

    'SKILL_CHOOSE_TARGET|xuncai_zu_lieshi_target': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        const targetIdx = data.targetIndex as number | undefined
        state.pendingResponseQueue.shift()
        if (targetIdx === undefined) return
        const picked = state.generals[targetIdx]
        if (!picked?.alive || picked === general) return
        const remaining = (ctx.xuncai_zu_lieshi_remaining as string[]) ?? []
        askLieshiChoice(state, general, picked, remaining, ctx.xuncai_zu_lieshi_ownerIndex as number | undefined)
        return
    },

    'SKILL_GIVE_CARDS|sunchen_shi_nigu_give': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        const cardIds = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
        state.pendingResponseQueue.shift()
        const owner = state.generals[ctx.toIndex as number]
        if (action === 'decline' || cardIds.length === 0 || !owner) {
            if (owner) {
                owner.niguBonus = (owner.niguBonus ?? 0) + 1
                addLog(state, `【${getGeneralName(general)}】不交给【${getGeneralName(owner)}】牌，其本回合下一次伤害+1`)
            }
            return
        }
        const taken = detachCardFromHandOrEquip(state, general, cardIds[0])
        if ('error' in taken) return
        owner.hand.push(taken)
        addLog(state, `【${getGeneralName(general)}】因【逆固】交给【${getGeneralName(owner)}】${cardFullName(taken)}`)
        return
    },

    'SKILL_PICK_CARD|baoxin_yimou_give': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
        const to = state.generals[ctx.baoxin_yimou_toIndex as number]
        state.pendingResponseQueue.shift()
        if (action === 'decline' || ids.length === 0) return
        if (!to?.alive || to === general) return { error: '目标无效' }
        const handIdx = general.hand.findIndex(c => c.id === ids[0])
        if (handIdx < 0) return { error: '请选择一张手牌' }
        const [card] = general.hand.splice(handIdx, 1)
        to.hand.push(card)
        triggerLianying(state, general)
        const drawn = drawCardsForGeneral(state, general, 1)
        addLog(state, `【${getGeneralName(general)}】【毅谋】将${cardFullName(card)}交给【${getGeneralName(to)}】，摸${drawn}张牌`)
    },

    'SKILL_PICK_CARD|hetaihou_zhendu': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        const cardIds = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
        state.pendingResponseQueue.shift()
        if (action === 'decline' || cardIds.length === 0) return
        // 文本写的是「弃置一张手牌」：装备区的牌不能当成本，选牌询问也只给手牌
        if (!general.hand.some(c => c.id === cardIds[0])) return { error: '【鸩毒】只能弃置手牌' }
        const res = removeCardFromHandOrEquip(state, general, cardIds[0])
        if ('error' in res) return
        const targetIdx = ctx.hetaihou_zhendu_targetIndex as number
        const target = state.generals[targetIdx]
        if (!target?.alive) return
        // 「令该角色视为使用一张【酒】」走通用的酒通道（wineDrunk），
        // 否则只是记一个没人读的标记，等于这条效果没实现
        const wineOk = drinkVirtualWine(state, target)
        addLog(state, `【${getGeneralName(general)}】发动【鸩毒】，弃置${cardFullName(res)}，令【${getGeneralName(target)}】视为使用一张【酒】${wineOk ? '' : '（本回合已使用过【酒】，不生效）'}`)
        if (target !== general) dealDamage(state, general, target, 1)
        return
    },

    'SKILL_PICK_CARD|sunchen_shi_nigu': (state, general, pending, data) => {
        const action = data.action as string | undefined
        if (action === 'decline') {
            state.pendingResponseQueue.shift()
            return
        }
        const cardIds = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
        if (cardIds.length === 0) return { error: '【逆固】请至少弃置一张花色不同的牌' }
        const selfIdx = indexOfGeneral(state, general)
        const used: CardSuit[] = []
        const picked: Card[] = []
        for (const id of cardIds) {
            const handCard = general.hand.find(c => c.id === id)
            const equipCard = Object.values(general.equip).find(c => c?.id === id)
            const card = handCard ?? equipCard
            if (!card) continue
            if (used.includes(card.suit)) continue
            used.push(card.suit)
            picked.push(card)
        }
        if (picked.length === 0) return { error: '【逆固】请至少弃置一张花色不同的牌' }
        state.pendingResponseQueue.shift()
        let cnt = 0
        for (const card of picked) {
            const res = removeCardFromHandOrEquip(state, general, card.id)
            if ('error' in res) continue
            cnt++
        }
        if (cnt === 0) {
            addLog(state, '【逆固】没有弃置合法的牌（花色不能重复）')
            return
        }
        addLog(state, `【${getGeneralName(general)}】【逆固】弃置${cnt}张花色不同的牌`)
        const cands = aliveGeneralIndices(state, g => g !== general && getAttackRange(general, g, state.generals).inRange)
        for (const idx of cands) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: idx,
                context: {
                    skillId: 'sunchen_shi_nigu_give', skillName: '逆固',
                    description: `是否交给【${getGeneralName(general)}】一张牌？（不交则其本回合下一次伤害+1）`,
                    options: [
                        { action: 'give', label: `交给【${getGeneralName(general)}】一张牌` },
                        { action: 'decline', label: '不交' },
                    ],
                    sunchen_shi_nigu_ownerIndex: selfIdx,
                },
            })
        }
        return
    },

    // ── 技能直伤 ──
    'SKILL_ACTIVATE_CONFIRM|baoxin_yimou': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        const targetIdx = ctx.baoxin_yimou_targetIndex as number
        const target = state.generals[targetIdx]
        if (!target?.alive) return
        if (action === 'gainSlash') {
            const deckIdx = state.deck.findIndex(c => isSlashName(String(c.name)))
            if (deckIdx >= 0) {
                const [slash] = state.deck.splice(deckIdx, 1)
                target.hand.push(slash)
                addLog(state, `【${getGeneralName(target)}】因【毅谋】从牌堆中获得【杀】`)
            } else {
                addLog(state, '【毅谋】：牌堆中没有【杀】')
            }
            return
        }
        if (action !== 'giveDraw') return
        const cands = aliveGeneralIndices(state, g => g !== target)
        if (cands.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: targetIdx,
            context: {
                skillId: 'baoxin_yimou_give', skillName: '毅谋',
                description: '选择获得手牌的另一名角色',
                candidateIndices: cands, baoxin_yimou_fromIndex: targetIdx,
            },
        })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|hetaihou_qiluan': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        const n = drawCardsForGeneral(state, general, (ctx.hetaihou_qiluan_count as number) ?? 0)
        addLog(state, `【${getGeneralName(general)}】发动【戚乱】，摸${n}张牌`)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|hetaihou_zhendu': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        askPickCard(state, general, 'hetaihou_zhendu', '鸩毒', '弃置一张手牌', {
            count: 1, mode: 'discard',
            candidateCardIds: general.hand.map(c => c.id),
            extra: { hetaihou_zhendu_targetIndex: ctx.hetaihou_zhendu_targetIndex },
        })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|sunchen_shi_nigu_give': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        const selfIdx = indexOfGeneral(state, general)
        state.pendingResponseQueue.shift()
        const owner = state.generals[(ctx.sunchen_shi_nigu_ownerIndex as number)]
        if (!owner?.alive) return
        if (action === 'give') {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_GIVE_CARDS,
                targetGeneralIndex: selfIdx,
                context: {
                    skillId: 'sunchen_shi_nigu_give', skillName: '逆固',
                    toIndex: indexOfGeneral(state, owner), count: 1,
                    description: '交给【' + getGeneralName(owner) + '】一张牌',
                },
            })
            return
        }
        owner.niguBonus = (owner.niguBonus ?? 0) + 1
        addLog(state, `【${getGeneralName(general)}】不交给【${getGeneralName(owner)}】牌，其本回合下一次伤害+1`)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|sunchen_zuowei': (state, general, pending, data) => {
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        const zuoweiEnemy = state.generals
            .filter(g => g.alive && g !== general && g.faction !== general.faction)
            .sort((a, b) => a.hp - b.hp)[0]
        if (zuoweiEnemy) {
            dealDamage(state, general, zuoweiEnemy, 1)
            addLog(state, `【${getGeneralName(general)}】【作威】对【${getGeneralName(zuoweiEnemy)}】造成1点伤害`)
        }
        return
    },

    'SKILL_ACTIVATE_CONFIRM|zhanghua_jianhe_choice': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        const owner = state.generals[ctx.zhanghua_jianhe_ownerIndex as number]
        if (action === 'damage' || !owner?.alive) {
            if (owner?.alive) dealDamage(state, owner, general, 1, undefined, { nature: 'thunder' })
            addLog(state, `【${getGeneralName(general)}】【剑合】受到1点雷电伤害`)
            return
        }
        const count = (ctx.zhanghua_jianhe_count as number) ?? 0
        const category = ctx.zhanghua_jianhe_category as string
        let recast = 0
        const recastCards: Card[] = []
        while (recast < count) {
            const c = general.hand
                .filter(x => x.category === category)
                .sort((a, b) => cardKeepValue(a) - cardKeepValue(b))[0]
            if (!c) break
            const removed = removeCardFromHandOrEquip(state, general, c.id)
            if ('error' in removed) break
            recastCards.push(c)
            recast++
        }
        if (recast > 0) {
            const drawn = drawForGeneral(state, general, recast)
            general.hand.push(...drawn)
        }
        addLog(state, `【${getGeneralName(general)}】【剑合】重铸${recast}张牌`)
        for (const card of recastCards) notifyRecast(state, general, card)
        if (recast === 0 && owner?.alive) {
            dealDamage(state, owner, general, 1, undefined, { nature: 'thunder' })
            addLog(state, `【${getGeneralName(general)}】无法重铸，受到1点雷电伤害`)
        }
        return
    },

    'SKILL_ACTIVATE_CONFIRM|zhaoyun_sp_chongzhen': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        const czOpponent = state.generals[ctx.zhaoyun_sp_chongzhen_opponentIndex as number]
        if (!czOpponent?.alive) return
        if (action === 'steal' && czOpponent.hand.length > 0) {
            const stolen = czOpponent.hand.splice(randomInt(czOpponent.hand.length), 1)[0]
            general.hand.push(stolen)
            addLog(state, `【${getGeneralName(general)}】【冲阵】获得【${getGeneralName(czOpponent)}】的一张手牌`)
            if (czOpponent.hand.length === 0) {
                const czDrawn = drawForGeneral(state, general, 2)
                general.hand.push(...czDrawn)
                addLog(state, `【${getGeneralName(general)}】【冲阵】其失去最后的手牌，摸${czDrawn.length}张牌`)
            }
            return
        }
        dealDamage(state, general, czOpponent, 1)
        addLog(state, `【${getGeneralName(general)}】【冲阵】对【${getGeneralName(czOpponent)}】造成1点伤害`)
        if (czOpponent.hp <= 0) {
            const czDrawn = drawForGeneral(state, general, 2)
            general.hand.push(...czDrawn)
            addLog(state, `【${getGeneralName(general)}】【冲阵】其进入濒死状态，摸${czDrawn.length}张牌`)
        }
        return
    },

    'SKILL_CHOOSE_TARGET|baoxin_yimou_give': (state, general, pending, data) => {
        const chosenIdx = data.targetIndex as number | undefined
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        const targetIdx = chosenIdx ?? pendingCtx(pending).targetIndex
        const chosen = typeof targetIdx === 'number' ? state.generals[targetIdx] : undefined
        state.pendingResponseQueue.shift()
        if (action === 'decline' || !chosen) return
        const fromIdx = ctx.baoxin_yimou_fromIndex as number
        const from = state.generals[fromIdx]
        if (!from?.alive || from.hand.length === 0) return
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: fromIdx,
            context: {
                skillId: 'baoxin_yimou_give', skillName: '毅谋',
                description: `选择一张手牌交给【${getGeneralName(chosen)}】`,
                count: 1, mode: 'yimouGive', baoxin_yimou_toIndex: targetIdx,
            },
        })
        return
    },

    'SKILL_CHOOSE_TARGET|sunchen_shi_lulian': (state, general, pending, data) => {
        const chosenIdx = data.targetIndex as number | undefined
        const targetIdx = chosenIdx ?? pendingCtx(pending).targetIndex
        const chosen = typeof targetIdx === 'number' ? state.generals[targetIdx] : undefined
        if (!chosen) return { error: '请选择一名体力值不为最小的角色' }
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(general)}】【戮连】对【${getGeneralName(chosen)}】造成1点火焰伤害`)
        dealDamage(state, general, chosen, 1, undefined, { nature: 'fire' })
        return
    },

    // ── 群体锦囊 ──
    'SKILL_ACTIVATE_CONFIRM|tianchou_shandao_pick': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const action = data.action as string | undefined
        const name = getGeneralName(general)
        const queue = ctx.tianchou_shandao_pick_queue ?? []
        const picks = ctx.tianchou_shandao_pick_picks ?? queue
        const stolen = ctx.tianchou_shandao_pick_stolen ?? []
        if (queue.length === 0) {
            state.pendingResponseQueue.shift()
            finishShandao(state, general, picks, stolen)
            return
        }
        const target = state.generals[queue[0]]
        const equipId = action?.startsWith('equip:') ? action.slice(6) : undefined
        if (!equipId && action !== 'hand') {
            return { error: '请选择一张手牌或一件装备' }
        }
        if (!target?.alive) return { error: '目标已不在场' }
        if (equipId && !Object.values(target.equip).some(c => c?.id === equipId)) {
            return { error: '该装备牌不在此角色的装备区' }
        }
        if (!equipId && target.hand.length === 0) return { error: '该角色没有手牌' }
        state.pendingResponseQueue.shift()
        const taken = takeShandaoCard(state, target, equipId)
        if (taken) {
            stolen.push(taken)
            addLog(state, `【${name}】【善刀】取走【${getGeneralName(target)}】的${cardFullName(taken)}`)
        }
        const rest = queue.slice(1)
        if (rest.length > 0) pushShandaoPick(state, general, picks, rest, stolen)
        else finishShandao(state, general, picks, stolen)
        return
    },

}

/** 烈誓：令已选定的目标从剩余选项里选一项执行（目标手里没有【闪】/【杀】时该项置灰保留） */
function askLieshiChoice(
    state: GameState,
    owner: GeneralInstance,
    picked: GeneralInstance,
    remaining: string[],
    ownerIndex?: number,
): void {
    const options: { action: string; label: string; disabled?: boolean; disabledReason?: string }[] = LIESHI_OPTIONS
        .filter(o => remaining.includes(o.action))
        .map(o => (lieshiOptionUsable(picked, o.action) ? o : {
            ...o,
            disabled: true,
            disabledReason: lieshiDisabledReason(picked, o.action),
        }))
    if (!options.some(o => !o.disabled)) {
        addLog(state, `【${getGeneralName(owner)}】【烈誓】令【${getGeneralName(picked)}】选择一项，但没有可执行的选项`)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, picked),
        context: {
            skillId: 'xuncai_zu_lieshi_choice',
            skillName: '烈誓',
            description: '选择一项并执行（烈誓）',
            options,
            xuncai_zu_lieshi_ownerIndex: ownerIndex ?? indexOfGeneral(state, owner),
        },
    })
    addLog(state, `【${getGeneralName(owner)}】【烈誓】令【${getGeneralName(picked)}】选择一项执行`)
}

/** 烈誓：使用者执行完后，选择一名其他角色选择其余两项；若发动时已选好目标则直接结算 */
export function continueLieshi(
    state: GameState,
    owner: GeneralInstance,
    chosenAction: string,
    preselectedTargetIndex?: number,
): void {
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== owner)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    const remaining = LIESHI_OPTIONS.filter(o => o.action !== chosenAction).map(o => o.action)
    // 界面已先点好目标：用自己的选项结算完后直接让该角色选剩余两项，不再追问目标
    if (preselectedTargetIndex !== undefined && candidates.includes(preselectedTargetIndex)) {
        const picked = state.generals[preselectedTargetIndex]
        askLieshiChoice(state, owner, picked, remaining, indexOfGeneral(state, owner))
        return
    }
    askChooseTarget(state, owner, 'xuncai_zu_lieshi_target', '烈誓',
        '选择一名其他角色，由其选择其余两项中的一项并执行之',
        candidates, { xuncai_zu_lieshi_remaining: remaining, xuncai_zu_lieshi_ownerIndex: indexOfGeneral(state, owner) })
}

/** 刚烈（谋夏侯惇）：双方手牌 / 装备区里可弃的牌（判定区的牌不属于该角色，不算「其一张牌」） */
function ganglieMouAreaCards(g: GeneralInstance): Card[] {
    return [...g.hand, ...Object.values(g.equip).filter((c): c is Card => !!c)]
}

/** 刚烈：选项1——选择弃置自己还是伤害来源的一张牌 */
export function askGanglieMouDiscard(state: GameState, owner: GeneralInstance, source: GeneralInstance): void {
    const ownerIdx = indexOfGeneral(state, owner)
    const sourceIdx = indexOfGeneral(state, source)
    const own = ganglieMouAreaCards(owner)
    const other = source === owner ? [] : ganglieMouAreaCards(source)
    if (own.length === 0 && other.length === 0) return
    if (own.length > 0 && other.length > 0) {
        askChooseTarget(state, owner, 'xiahoudun_mou_ganglie_role', '刚烈',
            '选择弃置谁的牌', [ownerIdx, sourceIdx],
            { xiahoudun_ganglie_mouOwnerIndex: ownerIdx, xiahoudun_ganglie_mouSourceIndex: sourceIdx })
        return
    }
    askGanglieMouDiscardFrom(state, owner, source, own.length > 0 ? owner : source)
}

/** 刚烈：对指定角色的一张牌下手（自己走手牌面板，他人走拆牌面板） */
export function askGanglieMouDiscardFrom(
    state: GameState, owner: GeneralInstance, source: GeneralInstance, who: GeneralInstance,
): void {
    const ownerIdx = indexOfGeneral(state, owner)
    const sourceIdx = indexOfGeneral(state, source)
    const extra = { xiahoudun_ganglie_mouOwnerIndex: ownerIdx, xiahoudun_ganglie_mouSourceIndex: sourceIdx }
    if (who === owner) {
        askPickCard(state, owner, 'xiahoudun_mou_ganglie', '刚烈', '弃置你的一张牌',
            { count: 1, mode: 'discard', extra })
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.TRICK_TARGET_CARD_PICK,
        targetGeneralIndex: ownerIdx,
        context: {
            skillId: 'xiahoudun_mou_ganglie', skillName: '刚烈',
            trickType: 'dismantle', noJudge: true, targetIndex: indexOfGeneral(state, who), label: '刚烈', ...extra,
        },
    })
}

/** 刚烈：选项2——对伤害来源造成1点伤害，手牌数相同时再执行选项1 */
export function resolveGanglieMouDamage(state: GameState, owner: GeneralInstance, source: GeneralInstance): void {
    if (!owner.alive || !source.alive) return
    addLog(state, `【${getGeneralName(owner)}】【刚烈】对【${getGeneralName(source)}】造成1点伤害`)
    dealDamage(state, owner, source, 1)
    if (!owner.alive || !source.alive) return
    if (owner.hand.length === source.hand.length) askGanglieMouDiscard(state, owner, source)
}

/** 刚烈：弃牌落地后，黑色则接着执行选项2 */
function finishGanglieMouDiscard(
    state: GameState, owner: GeneralInstance, source: GeneralInstance, discarder: GeneralInstance, card: Card,
): void {
    maybeZongxuan(state, discarder, [card])
    if (card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB) {
        resolveGanglieMouDamage(state, owner, source)
    }
}
