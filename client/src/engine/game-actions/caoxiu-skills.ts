/**
 * 曹休 · 倾袭（使用【杀】造成伤害时，可令目标弃牌并弃武器，或令伤害 +1）与
 * 界曹休 · 倾袭（使用【杀】时，令所有目标分别选择「弃置你攻击范围张牌」或「令此【杀】伤害 +1」）。
 *
 * 界版原为 `damage.ts` 的模块级 helper + 导出。它虽然住在核心文件里，但调用点全在非核心的
 * `card-play.ts` / `card-play-tricks.ts` / `card-play-tail.ts`（使用【杀】的两个分支），
 * 所以不需要锚点，那几个文件改为直接从本包 import。
 *
 * 基础版（曹休）原本内联在 `dealDamage` 的「制蛮」之后，搬来本包后由
 * `damage-prevent-hooks.ts` 的 `qingxi` stage 在原位置接回。
 *
 * 响应处理（`caoxiu_jie_qingxi_use` / `caoxiu_qingxi` 的选项）本来就在 `options.ts`，不在核心，未动。
 */
import { EquipSlot } from 'sgsoffline-shared'
import type { GameState, GeneralInstance, Card } from 'sgsoffline-shared'
import { ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { hasSkill } from './base'
import { registerDamagePreventHook, type DamagePreventCtx } from './damage-prevent-hooks'

export function maybeJieQingxiOnUse(
    state: GameState,
    attacker: GeneralInstance,
    card: Card,
    targets: GeneralInstance[],
): void {
    if (!hasSkill(attacker, 'caoxiu_jie_qingxi')) return
    const targetIndices = targets.filter(t => t.alive).map(t => state.generals.indexOf(t))
    if (targetIndices.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(attacker),
        context: {
            skillId: 'caoxiu_jie_qingxi_use',
            skillName: '倾袭',
            description: '令所有目标分别选择：弃置你攻击范围张牌，或令此【杀】伤害+1',
            options: [
                { action: 'activate', label: '发动倾袭' },
                { action: 'decline', label: '不发动' },
            ],
            caoxiu_jie_qingxi_jieAttackerIndex: state.generals.indexOf(attacker),
            caoxiu_jie_qingxi_cardId: card.id,
            caoxiu_jie_qingxi_targetIndices: targetIndices,
            caoxiu_jie_qingxi_hasWeapon: !!attacker.equip[EquipSlot.WEAPON],
        },
    })
    addLog(state, `【${getGeneralName(attacker)}】可发动【倾袭】`)
}

/**
 * 曹休 · 倾袭（基础版）：造成伤害时，目标弃置攻击范围张手牌且你弃置武器，或令伤害 +1。
 * 由目标选择，故 push 到目标的确认队列；放弃时以 `skipQingxi` 继续同一笔伤害。
 */
registerDamagePreventHook('qingxi', 10, (ctx: DamagePreventCtx) => {
    const { state, attacker, target, amount, opts, damageCardId, nature, resume } = ctx
    if (opts?.skipQingxi || amount <= 0) return false
    if (!attacker || attacker === target || !attacker.alive) return false
    if (!opts?.fromSlash || !hasSkill(attacker, 'caoxiu_qingxi')) return false
    if (!attacker.equip.weapon || target.hand.length === 0) return false
    const qingxiRange = Math.min(
        Math.max(1, attacker.equip.weapon.attackRange ?? 1),
        target.hand.length,
    )
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(target),
        context: {
            skillId: 'caoxiu_qingxi',
            skillName: '倾袭',
            description: `弃置 ${qingxiRange} 张手牌（其弃置武器），或令此伤害+1`,
            mandatory: true,
            options: [
                { action: 'discard', label: `弃置 ${qingxiRange} 张手牌` },
                { action: 'damage', label: '令伤害 +1' },
            ],
            caoxiu_jie_qingxi_attackerIndex: state.generals.indexOf(attacker),
            caoxiu_jie_qingxi_count: qingxiRange,
            caoxiu_jie_qingxi_amount: amount,
            caoxiu_jie_qingxi_cardId: damageCardId,
            caoxiu_jie_qingxi_resumeOpts: resume({ skipQingxi: true }),
        },
    })
    addLog(state, `【${getGeneralName(attacker)}】可发动【倾袭】`)
    return true
})
