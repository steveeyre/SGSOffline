/**
 * 刘巴 · 流转（合法目标侧）。
 *
 * 流转：其他角色于其回合摸牌阶段外获得的牌，本回合不能对刘巴使用。
 *
 * 原为 `legal-actions.ts` 的 `liubaBlocks`，只作用于 `trickTargetAllowed`。
 * 现在登记在 `legal-target-hooks` 的 `trickTarget` stage——**不能并进 `target`**，
 * 因为 `targetAllowed` 也用于借刀杀人的双目标校验，并进去会顺带把借刀的持刀者/被杀者过滤掉。
 *
 * 结算侧的剔除（`card-use.ts` 的 `handleUseCardImpl`、`brawl16-skills.ts`）仍在原处，
 * 属后续收敛批次；候选层必须先与结算层一致，否则「目标数有硬要求」的牌会被剔成单目标后整套报废。
 */
import type { Card, GameState, GeneralInstance } from 'sgsoffline-shared'
import { hasSkill } from './base'
import { registerLegalTargetGuard } from './legal-target-hooks'

registerLegalTargetGuard('trickTarget', (state: GameState, active: GeneralInstance, card: Card, index: number) => {
    if (card.liubaBlockTurn !== state.turnSerial) return true
    const target = state.generals[index]
    return !(!!target?.alive && target !== active && hasSkill(target, 'liuba_liuzhuan'))
})
