/**
 * 技能实现：田丰（第二十四批，2026-12-14）。
 *
 * 刚谏：其他角色的准备阶段，你可以令其视为对你使用一张【杀】；若此【杀】未造成伤害，
 *       其本回合不能使用锦囊牌。
 *   —— 视为使用走 `useVirtualSlash`，并给这张虚拟【杀】打上 `gangjianOwnerIndex`：
 *      命中时由 `handleDodgeFailed` 撤掉「不能用锦囊」标记。标记按 `turnSerial` 记，
 *      回合自然结束即失效，不需要额外的清理钩子。
 * 瑰杰：弃置两张同色手牌，然后摸一张牌，视为使用或打出一张【闪】。
 *   —— 响应链在 `applyGuijieResponse`（`respond-tail.ts`），与周处【义烈】同一条通道。
 */
import {
    CardSuit,
    GameState,
    GeneralInstance,
    ResponseType,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { askSkill } from './damage'
import { currentPhaseKey, hasSkill, indexOfGeneral } from './base'
import { useVirtualSlash } from './card-play-tail'

export const GANGJIAN = 'tianfeng_gangjian'
export const GUIJIE = 'tianfeng_guijie'

/**
 * 准备阶段（`turn-start-phase.ts` 调用）：当前回合角色以外、持有【刚谏】的角色可以令其杀自己。
 * 每个准备阶段只问一次：`gangjianAskedKey` 对准「回合序号 + 阶段」，重入时不再追问。
 */
export function maybeTianfengGangjian(state: GameState, active: GeneralInstance): void {
    if (!active.alive) return
    const activeIdx = indexOfGeneral(state, active)
    const key = `${state.turnSerial}:${currentPhaseKey(state)}`
    for (const g of state.generals) {
        if (!g.alive || g === active) continue
        if (!hasSkill(g, GANGJIAN)) continue
        if (g.gangjianAskedKey === key) continue
        g.gangjianAskedKey = key
        askSkill(state, g, GANGJIAN, '刚谏',
            `你可以令【${getGeneralName(active)}】视为对你使用一张【杀】；若此【杀】未造成伤害，其本回合不能使用锦囊牌`,
            { gangjianActiveIndex: activeIdx })
        addLog(state, `【${getGeneralName(g)}】可发动【刚谏】`)
    }
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, GANGJIAN, ((state, general, pending, data) => {
    const ctx = pending.context as Record<string, any>
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline') return
    const activeIdx = Number(ctx.gangjianActiveIndex ?? -1)
    const active = state.generals[activeIdx]
    if (!active?.alive) return
    const ownerIdx = indexOfGeneral(state, general)
    // 先挂上「不能用锦囊」，命中时再由 handleDodgeFailed 撤掉
    active.gangjianNoTrickTurn = state.turnSerial
    const outcome = useVirtualSlash(state, active, ownerIdx, {
        label: '【刚谏】',
        noRange: true,
        noLimit: true,
        onCreated: (card) => { card.gangjianOwnerIndex = activeIdx },
    })
    if (outcome && 'error' in outcome) {
        // 用不出去（距离/止息等）时不留副作用
        active.gangjianNoTrickTurn = undefined
        addLog(state, `【${getGeneralName(general)}】【刚谏】未能令【${getGeneralName(active)}】使用【杀】：${outcome.error}`)
        return
    }
    addLog(state, `【${getGeneralName(general)}】【刚谏】令【${getGeneralName(active)}】视为对其使用【杀】`)
}) as ResponseHandler)

/** 瑰杰是否可用：手牌里有两张同色牌 */
export function canGuijie(general: GeneralInstance): boolean {
    if (!hasSkill(general, GUIJIE)) return false
    const reds = general.hand.filter(c => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
    const blacks = general.hand.filter(c => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB).length
    return reds >= 2 || blacks >= 2
}