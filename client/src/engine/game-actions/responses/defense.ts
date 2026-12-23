/** 防御类武将的响应条目与结算：按「武将流派」归口，见 general-archetypes.ts */
import type { ResponseHandler } from '../../skill-registry'
import { cardDisplayName, cardFullName } from '../../card-utils'
import { addLog } from '../../game-state'
import { getGeneralName } from '../../generals'
import { pendingCtx } from '../../pending-context'
import { detachCardFromHandOrEquip } from '../base'
import { dealDamage } from '../damage'
import { Card } from 'sgsoffline-shared'
import { xianzhuReuseTargets } from '../response-impls'
import { handleUseCard } from '../skill-resolve'
import { handleUseCardImpl } from '../card-use'
import { askPickCard, drawCardsForGeneral } from '../responses/shared'
import { IntentUseCard } from 'sgsoffline-shared'
export const DEFENSE_RESPONSES: Record<string, ResponseHandler> = {
    'SKILL_PICK_CARD|chengyu_benyu_discard': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        const cardIds = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
        // 文本：弃置「至少 X+1 张手牌」。X 为伤害来源手牌数，必须弃够才造成伤害；
        // 并且只能弃手牌（原实现走 removeCardFromHandOrEquip，装备区的牌也能被弃掉）。
        const need = ((ctx.chengyu_benyu_attackerHandCount as number) ?? 0) + 1
        const handIds = cardIds.filter(id => general.hand.some(c => c.id === id))
        if (handIds.length < need) {
            return { error: `【贲育】：需弃置至少${need}张手牌` }
        }
        if (handIds.length !== cardIds.length) {
            return { error: '【贲育】：只能弃置手牌' }
        }
        state.pendingResponseQueue.shift()
        const src = state.generals[ctx.chengyu_benyu_sourceIndex as number]
        let discarded = 0
        for (const id of handIds) {
            const idx = general.hand.findIndex(c => c.id === id)
            if (idx < 0) continue
            const removed = general.hand.splice(idx, 1)[0]
            state.discard.push(removed)
            discarded++
        }
        addLog(state, `【${getGeneralName(general)}】【贲育】弃置${discarded}张手牌`)
        if (discarded >= need && src?.alive) dealDamage(state, general, src, 1)
        return
    },

    // ── 团队保护 ──
    'SKILL_ACTIVATE_CONFIRM|chengyu_benyu_discard': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        const need = Math.min(general.hand.length, ((ctx.chengyu_benyu_attackerHandCount as number) ?? 0) + 1)
        if (need <= 0) return
        askPickCard(state, general, 'chengyu_benyu_discard', '贲育',
            `弃置${need}张手牌，然后对伤害来源造成1点伤害`,
            { count: need, mode: 'discard', extra: {
                chengyu_benyu_sourceIndex: ctx.chengyu_benyu_sourceIndex,
                // 结算端要靠这个算「至少 X+1 张」；漏传会退化成只需要 1 张
                chengyu_benyu_attackerHandCount: ctx.chengyu_benyu_attackerHandCount,
            } })
        return
    },

    'SKILL_ACTIVATE_CONFIRM|chengyu_benyu_draw': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        const x = (ctx.chengyu_benyu_attackerHandCount as number) ?? 0
        const need = Math.min(5, Math.max(0, x - general.hand.length))
        if (need > 0) {
            const n = drawCardsForGeneral(state, general, need)
            addLog(state, `【${getGeneralName(general)}】发动【贲育】，摸${n}张牌`)
        }
        return
    },

    'SKILL_ACTIVATE_CONFIRM|zhanghe_shan_xianzhu_use': (state, general, pending, data) => {
        const ctx = pendingCtx(pending)
        state.pendingResponseQueue.shift()
        if (data.action !== 'confirm' || !general.alive) return
        const cardId = ctx.zhanghe_shan_xianzhu_use_cardId as string | undefined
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

}

