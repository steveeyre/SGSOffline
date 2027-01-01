/**
 * 张芝【笔心】的跨文件共用核心：类别表、整局限次记账、本轮已用基本牌记录，
 * 以及「需要使用基本牌时以 `action:'bixin'` 转化」的响应处理。
 *
 * 独立成模块（不放 `zhongyan-zu-skills.ts`）是为了让核心响应链 `respond.ts`
 * 取值时不直接依赖武将技能包（`_import-guard-check` 的 P2 收口）。
 */
import { Card, CardCategory, GameState, GeneralInstance, PendingResponse, ResponseType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { cardNameOf } from '../card-utils'
import { hasSkill, currentRound, indexOfGeneral, virtualCardRegistry } from './base'
import { drawForGeneral } from './damage'
import { enterDiscardPile } from './card-loss-hooks'
import { zhenshanRequiredBasic } from './respond-tail'

export const BIXIN = 'zhangzhi_bixin'

export const BIXIN_CATEGORIES: Array<{ action: string; label: string; category: CardCategory }> = [
    { action: 'basic', label: '基本牌', category: CardCategory.BASIC },
    { action: 'trick', label: '锦囊牌', category: CardCategory.TRICK },
    { action: 'equip', label: '装备牌', category: CardCategory.EQUIPMENT },
]

/** 笔心的摸牌数：第三项修改把 3 换成 1 */
export function bixinDrawCount(general: GeneralInstance): number {
    return (general.zhangzhi_bixin_stage ?? 0) >= 3 ? 1 : 3
}

/** 笔心：每种类别整局可声明次数（第三项修改把「1」换成「3」） */
export function bixinDeclareLimit(general: GeneralInstance): number {
    return (general.zhangzhi_bixin_stage ?? 0) >= 3 ? 3 : 1
}

/** 笔心：该类别整局已声明次数（`bixinDeclaredCounts`） */
export function bixinDeclaredCount(general: GeneralInstance, category: CardCategory): number {
    return (general.bixinDeclaredCounts ?? {})[String(category)] ?? 0
}

/** 笔心：该类别整局是否已经声明到上限 */
export function bixinCategoryUsed(general: GeneralInstance, category: CardCategory): boolean {
    return bixinDeclaredCount(general, category) >= bixinDeclareLimit(general)
}

/** 笔心：「你本轮使用过的基本牌除外」——本轮（roundSerial）已用过的基本牌牌名 */
export function bixinUsedBasicNames(state: GameState, general: GeneralInstance): string[] {
    const round = currentRound(state)
    return general.bixinUsedBasicsRound === round ? [...(general.bixinUsedBasics ?? [])] : []
}

export function markBixinBasicUsed(state: GameState, general: GeneralInstance, name: string): void {
    const round = currentRound(state)
    const prev = general.bixinUsedBasicsRound === round ? (general.bixinUsedBasics ?? []) : []
    general.bixinUsedBasicsRound = round
    general.bixinUsedBasics = [...new Set([...prev, name])]
}

/**
 * 笔心（洗墨③后）：响应窗口「任意需要使用（或打出）基本牌的时候」。
 * 与攒和/赈赡/诿解同一组响应窗口：`data.action === 'bixin'`，`data.bixinCategory`
 * （或 `data.category`）为声明的类别 basic / trick / equip。
 * 成功时把该类别手牌全部置入弃牌堆、把一张所需基本牌的虚拟牌放进手牌，并把 data 改写为
 * 普通响应负载（`cardId` + `action`），返回 'continue' 由调用方继续原响应结算；
 * 声明后手里没有该类别牌时返回 'stay'（响应保持待答，可改用普通响应或放弃）。
 */
export function applyBixinResponse(
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: Record<string, unknown>,
): { error: string } | 'continue' | 'stay' | null {
    if (data.action !== 'bixin') return null
    if (!hasSkill(general, BIXIN)) return { error: '你没有【笔心】' }
    if ((general.zhangzhi_bixin_stage ?? 0) < 3) return { error: '【笔心】：洗墨第三次修改后才能在需要使用基本牌时发动' }
    const required = zhenshanRequiredBasic(pending)
    if (!required) return { error: '【笔心】：当前不是需要使用基本牌的时候' }
    const action = String(data.bixinCategory ?? data.category ?? '')
    const entry = BIXIN_CATEGORIES.find(e => e.action === action)
    if (!entry) return { error: '【笔心】：请声明一种牌的类别' }
    if (bixinCategoryUsed(general, entry.category)) return { error: '【笔心】：该类别本局可声明次数已用完' }
    if (bixinUsedBasicNames(state, general).includes(String(required))) {
        return { error: '【笔心】：你本轮使用过此基本牌，不能转化' }
    }
    const counts = { ...(general.bixinDeclaredCounts ?? {}) }
    counts[String(entry.category)] = (counts[String(entry.category)] ?? 0) + 1
    general.bixinDeclaredCounts = counts
    const drawn = drawForGeneral(state, general, bixinDrawCount(general))
    if (drawn.length > 0) general.hand.push(...drawn)
    const pool = general.hand.filter(c => c.category === entry.category)
    addLog(state, `【${getGeneralName(general)}】【笔心】声明${entry.label}，摸${drawn.length}张牌（同类手牌${pool.length}张）`)
    if (pool.length === 0) return 'stay'
    const ids = new Set(pool.map(c => c.id))
    general.hand = general.hand.filter(c => !ids.has(c.id))
    enterDiscardPile(state, ...pool)
    const idx = indexOfGeneral(state, general)
    const vc: Card = {
        id: `bixin_resp_${state.turnSerial ?? 0}_${state.log.length}_${idx}`,
        suit: pool[0].suit, value: pool[0].value,
        category: CardCategory.BASIC, name: required, virtual: true,
    } as Card
    if (virtualCardRegistry.size > 600) virtualCardRegistry.clear()
    virtualCardRegistry.set(vc.id, vc)
    general.hand.push(vc)
    markBixinBasicUsed(state, general, String(required))
    addLog(state, `【${getGeneralName(general)}】【笔心】将${pool.length}张牌当【${cardNameOf(required)}】使用`)
    data.cardId = vc.id
    data.action = pending.type === ResponseType.PEACH_SAVE_ASK ? 'peach' : undefined
    return 'continue'
}
