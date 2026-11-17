/** 防御类武将的响应条目与结算：按「武将流派」归口，见 general-archetypes.ts */
import type { ResponseHandler } from '../../skill-registry'
import { cardDisplayName, cardFullName } from '../../card-utils'
import { addLog } from '../../game-state'
import { getGeneralName } from '../../generals'
import { pendingCtx } from '../../pending-context'
import { detachCardFromHandOrEquip } from '../base'
import { dealDamage, removeCardFromHandOrEquip } from '../damage'
import { Card } from 'sgs3v3-shared'
import { handleUseCard, handleUseCardImpl, xianzhuReuseTargets } from '../index'
import { askPickCard, expDrawTo } from '../responses/shared'
import { C2S_UseCard } from 'sgs3v3-shared'
export const DEFENSE_RESPONSES: Record<string, ResponseHandler> = {
    'SKILL_PICK_CARD|chengyu_benyu_discard': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const cardIds = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
        state.pendingResponseQueue.shift()
        const src = state.generals[ctx.benyuSourceIndex as number]
        let discarded = 0
        for (const id of cardIds) {
            const res = removeCardFromHandOrEquip(state, general, id)
            if (!('error' in res)) discarded++
        }
        addLog(state, `【${getGeneralName(general)}】【贲育】弃置${discarded}张手牌`)
        if (discarded > 0 && src?.alive) dealDamage(state, general, src, 1)
        return
    },

    'SKILL_PICK_CARD|chengyu_shefu': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        const cardIds = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
        state.pendingResponseQueue.shift()
        if (action === 'decline' || cardIds.length === 0) return
        const taken = detachCardFromHandOrEquip(state, general, cardIds[0])
        if ('error' in taken) return
        general.fubing = [...(general.fubing ?? []), { card: taken, name: String(ctx.fubingName) }]
        addLog(state, `【${getGeneralName(general)}】【设伏】扣置${cardFullName(taken)}，记录牌名${cardDisplayName({ name: String(ctx.fubingName) } as Card)}`)
        return
    },

    // ── 团队保护 ──
    'SKILL_ACTIVATE_CONFIRM|chengyu_benyu_discard': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        const need = Math.min(general.hand.length, ((ctx.benyuX as number) ?? 0) + 1)
        if (need <= 0) return
        askPickCard(state, general, 'chengyu_benyu_discard', '贲育',
            `弃置${need}张手牌，然后对伤害来源造成1点伤害`,
            { count: need, mode: 'discard', extra: { benyuSourceIndex: ctx.benyuSourceIndex } })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|chengyu_benyu_draw': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        const x = (ctx.benyuX as number) ?? 0
        const need = Math.min(5, Math.max(0, x - general.hand.length))
        if (need > 0) {
            const n = expDrawTo(state, general, need)
            addLog(state, `【${getGeneralName(general)}】发动【贲育】，摸${n}张牌`)
        }
        return
    },

    'SKILL_ACTIVATE_CONFIRM|chengyu_shefu': (state, general, pending, data) => {
        const action = data.action as string | undefined
        state.pendingResponseQueue.shift()
        if (!action || action === 'decline' || action === 'confirm') return
        askPickCard(state, general, 'chengyu_shefu', '设伏',
            `扣置一张手牌作为记录【${cardDisplayName({ name: action } as Card)}】的“伏兵”`,
            { count: 1, mode: 'shefu', extra: { fubingName: action } })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|chengyu_shefu_negate': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        const useData = ctx.shefuUseData as C2S_UseCard
        if (action !== 'confirm') {
            if (useData) {
                handleUseCardImpl(state, ctx.shefuUserId as string, {
                    ...useData,
                    extra: { ...(useData.extra ?? {}), shefuChecked: true },
                })
            }
            return
        }
        const fubing = general.fubing ?? []
        const idx = fubing.findIndex(f => f.name === String(ctx.shefuName))
        if (idx < 0) return
        const removed = fubing[idx]
        general.fubing = fubing.filter((_, i) => i !== idx)
        state.discard.push(removed.card)
        const user = state.generals[ctx.shefuUserIndex as number]
        if (user?.alive) {
            const cardIdx = user.hand.findIndex(c => c.id === (ctx.shefuCardId as string))
            if (cardIdx >= 0) {
                state.discard.push(user.hand.splice(cardIdx, 1)[0])
            }
        }
        expDrawTo(state, general, 1)
        addLog(state, `【${getGeneralName(general)}】发动【设伏】，移去“伏兵”令此牌无效并摸一张牌`)
        return
    },

    'SKILL_ACTIVATE_CONFIRM|shanzhanghe_xianzhu_use': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        if (data.action !== 'confirm' || !general.alive) return
        const cardId = ctx.xianzhuCardId as string | undefined
        if (!cardId) return
        const discardIdx = state.discard.findIndex(c => c.id === cardId)
        if (discardIdx < 0) return
        const card = state.discard.splice(discardIdx, 1)[0]
        const targetIdx = ctx.targetIndex as number | undefined
        const targets = xianzhuReuseTargets(card, targetIdx)
        if ('error' in targets) {
            state.discard.push(card)
            addLog(state, `【先著】本次弃置的${cardFullName(card)}无法使用（${targets.error}）`)
            return
        }
        // 放回手牌走正常使用流程；用不出去时退回弃牌堆
        general.hand.push(card)
        const result = handleUseCard(state, general.playerId, { cardId: card.id, targetIndices: targets })
        if (result && 'error' in result) {
            const handIdx = general.hand.findIndex(c => c.id === card.id)
            if (handIdx >= 0) {
                general.hand.splice(handIdx, 1)
                state.discard.push(card)
            }
            addLog(state, `【先著】本次弃置的${cardFullName(card)}无法使用（${result.error}）`)
        }
    },

    // chengji_chuming_end
}

