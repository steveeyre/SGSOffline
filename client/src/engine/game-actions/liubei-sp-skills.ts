/**
 * 技能实现：SP刘备 · 乘变。
 *
 * 乘变：准备阶段 / 结束阶段，可摸一张牌并与一名角色延时拼点，然后视为对其使用一张【决斗】；
 *   此决斗中，双方各自可以把一张手牌当【杀】打出，次数上限为开打时各自手牌数的一半（向下取整）；
 *   决斗结算后公开拼点结果，赢的一方将手牌摸至体力上限。刘备自己的拼点牌点数 +min(本轮轮数, 4)。
 *
 * 决斗本身沿用 ATTACK_DUEL 的流程（见 duel-response.ts 的 liubei_sp_chengbian_active 分支），
 * 决斗结束的收尾（公开拼点 + 赢家摸牌）由 index.ts 注入的回调触发，避免循环依赖。
 */
import { Card, GameState, GeneralInstance, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { drawCards } from '../deck'
import { cardFullName } from '../card-utils'
import { getGeneralName } from '../generals'
import { pendingCtx } from '../pending-context'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { hasSkill, indexOfGeneral } from './base'
import { liubei_sp_chengbian_bonus } from './liubei-sp-trigger'
import { onDelayedPindianStashed } from './delayed-pindian-hooks'
import { revealDelayedPindian } from './delayed-pindian'
import { startDelayedPindian } from './delayed-pindian-start'

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'liubei_sp_chengbian', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (data.action !== 'confirm' || !general.alive) return
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && g !== general && g.hand.length > 0)
        .map(({ idx }) => idx)
    if (candidates.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'liubei_sp_chengbian_target',
            skillName: '乘变',
            description: '选择一名有手牌的角色，与其延时拼点并视为对其使用【决斗】',
            candidateIndices: candidates,
            liubei_sp_chengbian_bonus: ctx.liubei_sp_chengbian_bonus,
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'liubei_sp_chengbian_target', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    if (!general.alive) return
    const allowed = (ctx.candidateIndices as number[] | undefined) ?? []
    const pickIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    if (pickIdx === undefined || !allowed.includes(pickIdx)) return
    const target = state.generals[pickIdx]
    if (!target?.alive || target.hand.length === 0 || general.hand.length === 0) return
    const drawn = drawCards(state, 1)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】【乘变】摸${drawn.length}张牌`)
    const bonus = (ctx.liubei_sp_chengbian_bonus as number | undefined) ?? liubei_sp_chengbian_bonus(state)
    startDelayedPindian(state, general, target, 'liubei_sp_chengbian', '乘变', {
        initiatorValueBonus: bonus,
    })
}) as ResponseHandler)

// 拼点牌扣置完成后，马上视为对其使用【决斗】
onDelayedPindianStashed((state, entry) => {
    if (entry.skillId !== 'liubei_sp_chengbian') return
    const owner = state.generals[entry.initiatorIndex]
    const target = state.generals[entry.opponentIndex]
    if (!owner?.alive || !target?.alive) {
        // 一方已经离场：拼点牌直接进弃牌堆
        state.discard.push(entry.initiatorCard, entry.opponentCard)
        state.delayedPindians = (state.delayedPindians ?? []).filter(e => e !== entry)
        return
    }
    const caps = [Math.floor(owner.hand.length / 2), Math.floor(target.hand.length / 2)]
    state.pendingResponseQueue.push({
        type: ResponseType.ATTACK_DUEL,
        targetGeneralIndex: entry.opponentIndex,
        context: {
            initiatorGeneralIndex: entry.initiatorIndex,
            duelTargetIndex: entry.opponentIndex,
            requiredAttacks: 1,
            attacksReceived: 0,
            liubei_sp_chengbian_active: true,
            liubei_sp_chengbian_ownerIndex: entry.initiatorIndex,
            liubei_sp_chengbian_caps: caps,
            liubei_sp_chengbian_uses: [0, 0],
        },
    })
    addLog(state, `【${getGeneralName(owner)}】【乘变】视为对【${getGeneralName(target)}】使用一张【决斗】`
        + `（各自可把${caps[0]}/${caps[1]}张手牌当【杀】打出）`)
})

/**
 * 决斗结束后的收尾：公开拼点结果，赢的一方将手牌摸至体力上限。
 * 由 duel-response 在决斗结算完毕时回调（index.ts 注入）。
 */
export function resolveChengbianDuel(state: GameState, initiatorIndex: number, targetIndex: number): void {
    const won = revealDelayedPindian(state, 'liubei_sp_chengbian', targetIndex)
    if (won === undefined) return
    const winnerIdx = won ? initiatorIndex : targetIndex
    const winner = state.generals[winnerIdx]
    if (!winner?.alive) return
    const need = winner.maxHp - winner.hand.length
    if (need <= 0) return
    const drawn = drawCards(state, need)
    winner.hand.push(...drawn)
    addLog(state, `【${getGeneralName(winner)}】【乘变】拼点赢，将手牌摸至体力上限（摸${drawn.length}张）`)
}

/** 把一张手牌当【杀】打出（供 duel-response 的 liubei_sp_chengbian_active 分支调用） */
export function convertCardAsSlash(
    state: GameState,
    general: GeneralInstance,
    card: Card,
): void {
    const idx = general.hand.findIndex(c => c.id === card.id)
    if (idx >= 0) general.hand.splice(idx, 1)
    state.discard.push(card)
    addLog(state, `【${getGeneralName(general)}】【乘变】将${cardFullName(card)}当【杀】打出`)
}
