/**
 * 寸目（许攸 / 彭羕，摸牌侧实现）。
 *
 * 寸目：摸牌改为从牌堆底摸。
 *
 * 原为 `damage.ts` `drawForGeneral` 里的 `hasSkill` 双 id 判断（两个武将是同一技能的两种形态）。
 * 现在挂到 `draw-event-hooks.ts` 的「摸牌来源」表：任一钩子返回 true 就从牌堆底摸。
 * 牌堆底摸出的牌仍需 `noteDeckDraws` 记账，这一步留在核心，因为它属于牌堆框架而不是技能。
 */
import type { GameState, GeneralInstance } from 'sgsoffline-shared'
import { hasSkill } from './base'
import { registerDrawSourceHook } from './draw-event-hooks'

registerDrawSourceHook((state: GameState, general: GeneralInstance) =>
    hasSkill(general, 'xuyou_cunmu') || hasSkill(general, 'pengyang_cunmu'))
