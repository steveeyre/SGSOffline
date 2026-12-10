/**
 * 曹髦 · 潜龙（受到伤害后，展示牌堆顶三张，获得其中至多已损失体力值数张）。
 *
 * 原内联在 `damage.ts` 的「存活且未濒死」段里（先著 / 利驭 / 奸雄 之后、放逐之前）。
 * 现在挂在 `afterDamageAliveCard` 的 order 40：同一次锚点调用内排在奸雄之后，
 * 与原来「奸雄 → 潜龙」的相邻顺序一致。
 *
 * 函数本身仍导出，因为 `damage-triggers.ts` 的受伤管线（`triggerDamagePassiveSkills`）
 * 还有一处同名调用，从本包直接 import。
 */
import { ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import type { GameState, GeneralInstance } from 'sgsoffline-shared'
import { hasSkill } from './base'
import { registerDamageAftershock } from './damage-aftershock'

export function queueQianlongPrompt(state: GameState, target: GeneralInstance): void {
    if (!hasSkill(target, 'caomao_qianlong') || state.deck.length === 0) return
    const lost = Math.max(0, target.maxHp - target.hp)
    if (lost <= 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(target),
        context: {
            skillId: 'caomao_qianlong', skillName: '潜龙',
            description: `展示牌堆顶三张，获得其中至多${lost}张`,
            caomao_qianlong_max: lost,
        },
    })
    addLog(state, `【${getGeneralName(target)}】可发动【潜龙】`)
}

registerDamageAftershock('afterDamageAliveCard', 40, ({ state, target }) => {
    queueQianlongPrompt(state, target)
})
