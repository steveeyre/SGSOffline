/**
 * 技能实现：界甘宁【奇袭】改版。
 *
 * 文本（作者给定，`generals.ts` 为权威）：
 *   奇袭：出牌阶段限一次，你可以弃置一名角色区域内的一张牌，
 *         然后你可以弃置一张黑色牌并复原此技能。
 *
 * 落地口径：
 *   - 「弃一名角色区域内的一张牌」直接复用引擎的【过河拆桥】选牌通道
 *     （`TRICK_TARGET_CARD_PICK` + `trickType: 'dismantle'`），因此手牌 / 装备 / 判定区都能拆，
 *     且由**发动者**挑牌（与【过河拆桥】同口径）。
 *   - 「然后可以弃一张黑色牌复原」排在同一条队列的后面（拆牌结算完再问），
 *     确认后走 `ganning_jie_qixi_pick` 选一张黑色手牌弃掉，并清空本阶段的使用标记，可再次发动。
 *   - 复原弃置的「一张黑色牌」包含黑色手牌与装备区里的黑色装备牌；装备牌经 detachCardFromHandOrEquip 离场（触发失去装备类效果），再进弃牌堆。
 */
import { Card, CardSuit, GameState, GeneralInstance, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillHandler, registerSkillResponse, resolveTargets, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { currentPhaseKey, hasSkill, indexOfGeneral } from './base'
import { skillPendingCtx } from '../pending-context'
import { detachCardFromHandOrEquip, discardCardsOf } from './base'

export const GANNING_JIE_QIXI = 'ganning_jie_qixi'

interface GanningJieDeps {
    askPickCard: (
        state: GameState,
        general: GeneralInstance,
        skillId: string,
        skillName: string,
        description: string,
        opts: { count?: number; mode?: string; candidateCardIds?: string[]; extra?: Record<string, unknown> },
    ) => void
}

const deps: GanningJieDeps = {
    askPickCard: () => undefined,
}

export function initGanningJieSkills(d: Partial<GanningJieDeps>): void {
    Object.assign(deps, d)
}

const isBlack = (c: Card): boolean => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB

registerSkillHandler(GANNING_JIE_QIXI, ((state, general, data) => {
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '现在不是出牌阶段' }
    if (!hasSkill(general, GANNING_JIE_QIXI)) return { error: '你没有此技能' }
    const phaseKey = currentPhaseKey(state)
    if (general.ganningJieQixiPhase === phaseKey) return { error: '本阶段已发动过【奇袭】' }
    const targets = resolveTargets(state, data)
    if (targets.length !== 1) return { error: '请选择一名角色' }
    const target = targets[0]
    if (!target.alive) return { error: '目标无效' }
    if (target === general) return { error: '不能拆自己区域内的牌' }
    const areaCards = target.hand.length + (target.judgeZone?.length ?? 0)
        + Object.values(target.equip ?? {}).filter(Boolean).length
    if (areaCards === 0) return { error: '该角色区域内没有牌' }
    general.ganningJieQixiPhase = phaseKey
    addLog(state, `【${getGeneralName(general)}】发动【奇袭】，弃置【${getGeneralName(target)}】区域内的一张牌`)
    state.pendingResponseQueue.push({
        type: ResponseType.TRICK_TARGET_CARD_PICK,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            trickType: 'dismantle',
            targetIndex: indexOfGeneral(state, target),
        },
    })
    // 拆牌结算完之后再问「是否弃一张黑色牌复原」
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${GANNING_JIE_QIXI}_recover`,
            skillName: '奇袭',
            description: '是否弃置一张黑色牌复原【奇袭】？（复原后本阶段可以再次发动）',
            options: [
                { action: 'recover', label: '弃一张黑色牌复原【奇袭】' },
                { action: 'decline', label: '不复原' },
            ],
        },
    })
}) as SkillHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${GANNING_JIE_QIXI}_recover`, ((state, general, _pending, data) => {
    const action = String(data.action ?? '')
    state.pendingResponseQueue.shift()
    if (action !== 'recover') {
        addLog(state, `【${getGeneralName(general)}】【奇袭】选择不复原`)
        return
    }
    const equipBlack = Object.values(general.equip).filter((c): c is Card => !!c && isBlack(c))
    const blackIds = [...general.hand.filter(isBlack), ...equipBlack].map((c) => c.id)
    if (blackIds.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【奇袭】没有黑色牌，无法复原`)
        return
    }
    deps.askPickCard(state, general, `${GANNING_JIE_QIXI}_pick`, '奇袭', '选择一张黑色牌弃置，以复原【奇袭】', {
        count: 1,
        mode: 'discard',
        candidateCardIds: blackIds,
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, `${GANNING_JIE_QIXI}_pick`, ((state, general, pending, data) => {
    const ids = (data.cardIds as string[]) ?? (data.cardId ? [data.cardId as string] : [])
    const ctx = skillPendingCtx(pending, GANNING_JIE_QIXI)
    const want = Number(ctx.count ?? 1)
    if (ids.length !== want) return { error: `请选择 ${want} 张牌` }
    const card = [...general.hand, ...Object.values(general.equip).filter((c): c is Card => !!c)]
        .find((c) => c.id === ids[0])
    if (!card) return { error: '没有这张牌' }
    if (!isBlack(card)) return { error: '【奇袭】只能弃置黑色牌' }
    const detached = detachCardFromHandOrEquip(state, general, card.id)
    if ('error' in detached) return detached
    state.pendingResponseQueue.shift()
    discardCardsOf(state, general, [detached])
    general.ganningJieQixiPhase = undefined
    addLog(state, `【${getGeneralName(general)}】【奇袭】弃置一张黑色牌，复原【奇袭】`)
}) as ResponseHandler)
