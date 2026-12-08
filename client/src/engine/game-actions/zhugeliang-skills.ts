/**
 * 诸葛亮 · 空城（合法目标侧）。
 *
 * 空城：锁定技，当你没有手牌时，你不能成为【杀】或【决斗】的目标。
 *
 * 原为 `legal-actions.ts` 的 `targetAllowed` 里一段内联判断。搬走后核心只调
 * `legal-target-hooks` 的 `target` stage；**结算侧**（`card-play.ts` / `respond-*.ts` /
 * `skill-resolve.ts` 等十余处）仍各自内联同一判据，属后续「空城单点收敛」批次的目标——
 * 那批不动逻辑，只把各处改为调用同一个谓词函数。
 */
import { TrickCardName, type Card, type GameState, type GeneralInstance } from 'sgsoffline-shared'
import { isSlashLikeCard } from '../game-state'
import { kongchengBlocksTarget } from '../target-predicates'
import { registerLegalTargetGuard } from './legal-target-hooks'

registerLegalTargetGuard('target', (state: GameState, active: GeneralInstance, card: Card, index: number) => {
    const target = state.generals[index]
    if (!target) return true
    // 判据只在 `target-predicates.ts` 有一份：结算层十余处也调它，避免两份实现漂移
    if (!kongchengBlocksTarget(target)) return true
    return !(isSlashLikeCard(card) || card.name === TrickCardName.DUEL)
})
