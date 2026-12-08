/**
 * 燔心授予的【无谋】判据（F-237 收敛）。
 *
 * 无谋（旧版，`shenlvbu_wumou`）：使用非延时锦囊牌时须弃 1 枚「暴怒」，没有则此牌无效。
 * 注意它和新版神吕布的 `lvbu_shen_wumou`（普通锦囊当【杀】使用）是两个不同技能，互不影响。
 *
 * 「是否适用」「标记够不够」「支付并记日志」原本分散在 `legal-actions.ts`（可用性）与
 * `card-use.ts`（结算时扣标记）两处，各自内联技能 id。收敛到这一个文件，
 * 两个调用方都调它：候选层与结算层从此只有一份判据。
 *
 * 放在 `engine/` 根而不是技能包，因为 `legal-actions.ts` 属核心文件、`card-use.ts` 不在
 * 按值导入技能包的白名单里。
 */
import { CardCategory, TrickType, type Card, type GameState, type GeneralInstance } from 'sgsoffline-shared'
import { addLog } from './game-state'
import { getGeneralName } from './generals'
import { hasSkill } from './game-actions/base'

/** 这张牌是否落在【无谋】的范围内：非延时锦囊，且持有旧版无谋 */
export function wumouApplies(g: GeneralInstance, card: Card): boolean {
    return card.category === CardCategory.TRICK
        && card.trickType !== TrickType.DELAYED
        && hasSkill(g, 'shenlvbu_wumou')
}

/** 适用但「暴怒」不足：此牌无效 */
export function wumouBlocked(g: GeneralInstance, card: Card): boolean {
    return wumouApplies(g, card) && (g.fanxinBaoNu ?? 0) <= 0
}

/**
 * 结算时支付 1 枚「暴怒」。
 * 返回 null 表示可以正常使用（已扣标记并记日志）；返回字符串表示被无谋拦下（错误原因）。
 */
export function wumouPay(state: GameState, g: GeneralInstance, card: Card): string | null {
    if (!wumouApplies(g, card)) return null
    if ((g.fanxinBaoNu ?? 0) <= 0) return '【无谋】：没有“暴怒”标记，此牌无效'
    g.fanxinBaoNu = (g.fanxinBaoNu ?? 0) - 1
    addLog(state, `【${getGeneralName(g)}】【无谋】弃1枚“暴怒”`)
    return null
}
