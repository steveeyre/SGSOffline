/**
 * 毌丘俭 · 征荣（取牌段）。
 *
 * 文本：「当你使用伤害牌指定目标后，你可以将其中一名手牌数不小于你的目标角色的一张牌置于你的
 * 武将牌上，称为“荣”。」触发与选人写在 `card-play.ts` 的 `triggerZhengrong`；这里只接管
 * 「选哪一张牌」——文本没有「随机」，所以由毌丘俭指定，与【选备】的取牌段同构。
 */
import { Card, GameState, IntentRespond, PendingResponse, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { cardFullName } from '../card-utils'
import { pendingCtx, skillPendingCtx } from '../pending-context'
import { randomInt } from '../rng'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { checkTuntian, clearEquipSlot, hasSkill, triggerLianying, triggerXiaoji } from './base'
import { pushToGeneralPile } from './card-play-tail'

/** 征荣：从目标区域内取走毌丘俭指定的那张牌，置于其武将牌上 */
export function respondZhengrongPick(
    state: GameState,
    self: { playerId: string },
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = skillPendingCtx(pending, 'guanqiujian_zhengrong')
    const ownerIdx = ctx.guanqiujian_zhengrong_owner ?? state.activeGeneralIndex
    const owner = state.generals[ownerIdx]
    // targetIndex 是共享协议里的历史无前缀字段，不在窄视图内
    const victim = state.generals[pendingCtx(pending).targetIndex ?? -1]
    if (!owner?.alive || !victim?.alive || !hasSkill(owner, 'guanqiujian_zhengrong')) {
        state.pendingResponseQueue.shift()
        return
    }
    const slots = ['weapon', 'armor', 'plus_horse', 'minus_horse'] as const
    const rawAction = data.action as string | undefined
    const slotFilled = (a: string | undefined): boolean =>
        !!a && (slots as readonly string[]).includes(a) && !!victim.equip[a as keyof typeof victim.equip]
    const action = rawAction === 'hand' && victim.hand.length > 0
        ? 'hand'
        : rawAction === 'judge' && victim.judgeZone.length > 0
            ? 'judge'
            : slotFilled(rawAction)
                ? rawAction as string
                : victim.hand.length > 0
                    ? 'hand'
                    : slots.find(s => !!victim.equip[s]) ?? (victim.judgeZone.length > 0 ? 'judge' : '')
    if (!action) {
        state.pendingResponseQueue.shift()
        return
    }

    let card: Card | undefined
    if (action === 'hand') {
        const wantId = data.cardId as string | undefined
        const idx = wantId ? victim.hand.findIndex(c => c.id === wantId) : -1
        card = victim.hand.splice(idx >= 0 ? idx : randomInt(victim.hand.length), 1)[0]
        checkTuntian(state, victim)
        triggerLianying(state, victim)
    } else if (action === 'judge') {
        const wantId = data.cardId as string | undefined
        const jdx = wantId ? victim.judgeZone.findIndex(c => c.id === wantId) : -1
        card = victim.judgeZone.splice(jdx >= 0 ? jdx : 0, 1)[0]
    } else {
        const slot = action as keyof typeof victim.equip
        if (!victim.equip[slot]) {
            state.pendingResponseQueue.shift()
            return
        }
        card = clearEquipSlot(state, victim, slot)
        triggerXiaoji(state, victim)
        checkTuntian(state, victim)
    }
    state.pendingResponseQueue.shift()
    if (!card) return
    pushToGeneralPile(state, owner, card)
    addLog(state, `【${getGeneralName(owner)}】【征荣】将【${getGeneralName(victim)}】的${cardFullName(card)}置于武将牌上，称为“荣”`)
}

// 征荣的取牌询问由本包自己接管：respond-confirm 的通用取牌分支只认 trickType，
// 这里按 skillId 直接登记，核心文件不必再反向 import 本包。
registerSkillResponse(ResponseType.TRICK_TARGET_CARD_PICK, 'guanqiujian_zhengrong',
    ((state, general, pending, data) => respondZhengrongPick(state, general, pending, data)) as ResponseHandler)