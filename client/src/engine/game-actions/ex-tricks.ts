/**
 * EX 锦囊【以逸待劳】的续跑与选牌弃置。
 *
 * 目标按顺序逐个结算：摸两张牌 → 由该角色本人选择并弃置两张牌（手牌或装备区）。
 * 无懈可击 / 奋威在进入这里之前已由 `executeDeferredTrickEffect` 的 `yiyi` 分支处理；
 * 每个目标的选牌询问挂在 `pendingResponseQueue` 上，答完后再推进下一个目标。
 */
import { GameState, GeneralInstance, IntentRespond, PendingResponse, ResponseType } from 'sgsoffline-shared'
import { getGeneralName } from '../generals'
import { addLog } from '../game-state'
import { drawCards } from '../deck'
import { noteDeckDraws } from '../combat-stats'
import { cardFullName } from '../card-utils'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { removeCardFromHandOrEquip } from './damage'
import { skillPendingCtx } from '../pending-context'
import { ownPickableIds, pushPickOwnCardAsk, takePickedCardIds } from './pick-card-ask'

export const YIYI_DISCARD_SKILL = 'ex_yiyi_dailao'

/**
 * 从 `pos` 起结算【以逸待劳】的下一个存活目标。
 * 当前目标摸 2 张后立即进入「弃置两张牌」的本人选牌询问；
 * 目标已死亡或没有牌可弃时直接跳到下一个目标。
 */
export function startYiyiSequence(
    state: GameState,
    ownerIndex: number,
    targetIndices: readonly number[],
    pos: number,
): void {
    let next = pos
    while (next < targetIndices.length && !state.generals[targetIndices[next]]?.alive) next++
    if (next >= targetIndices.length) return

    const targetIdx = targetIndices[next]
    const target = state.generals[targetIdx]
    const drawn = drawCards(state, 2)
    noteDeckDraws(state, drawn, { cause: 'card' })
    target.hand.push(...drawn)
    addLog(state, `【${getGeneralName(target)}】因【以逸待劳】摸了 ${drawn.length} 张牌`)

    const need = Math.min(2, ownPickableIds(target, true).length)
    if (need <= 0) {
        startYiyiSequence(state, ownerIndex, targetIndices, next + 1)
        return
    }
    const pushed = pushPickOwnCardAsk(state, target, {
        skillId: YIYI_DISCARD_SKILL,
        skillName: '以逸待劳',
        description: `以逸待劳：弃置${need}张牌`,
        count: need,
        allowEquip: true,
        mandatory: true,
        extraContext: {
            ex_yiyi_dailao_owner: ownerIndex,
            ex_yiyi_dailao_targets: [...targetIndices],
            ex_yiyi_dailao_pos: next,
        },
    })
    if (!pushed) startYiyiSequence(state, ownerIndex, targetIndices, next + 1)
}

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'ex_yiyi_dailao', ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data as IntentRespond, true)
    if ('error' in picked) return picked
    const ctx = skillPendingCtx(pending, YIYI_DISCARD_SKILL)
    const ownerIndex = Number(ctx.ex_yiyi_dailao_owner ?? -1)
    const targets = ctx.ex_yiyi_dailao_targets ?? []
    const pos = Number(ctx.ex_yiyi_dailao_pos ?? -1)
    state.pendingResponseQueue.shift()

    const discarded: string[] = []
    for (const id of picked.ids) {
        const removed = removeCardFromHandOrEquip(state, general, id)
        if ('error' in removed) return removed
        discarded.push(cardFullName(removed))
    }
    addLog(state, `【${getGeneralName(general)}】【以逸待劳】弃置了${discarded.join('、')}`)
    startYiyiSequence(state, ownerIndex, targets, pos + 1)
}) as ResponseHandler)