/**
 * 响应链里被注入的小工具：突袭的展示口径、落英的队列修正、晖云的选项构造，
 * 以及两处"牌区变化"基线。
 *
 * 它们原先写在 `index.ts` 里、只作为 `initRespondBatch` / `initRespondSimple` 的注入参数出现
 * （本文件没有任何内部调用点）。2026-12-09 迁到这里，一是 index 少一段实现，
 * 二是这两个注入接口的字段终于能写成真实类型（`typeof import('./respond-helpers').x`）而不是 `any`。
 */
import { GameState, GeneralInstance, Card, ResponseType } from 'sgsoffline-shared'
import { currentRound, hasSkill } from './base'
import { cardFullName } from '../card-utils'
import { pendingCtx } from '../pending-context'
import { getGeneralName } from '../generals'

/** 所有需要“牌区变化”检测的入口统一调用 */
export const gainedHandBaseline = new WeakMap<GameState, Map<number, Set<string>>>()

/**
 * 记录每名角色本回合获得的牌（自书/素俭）。
 * 摸牌、获得、取回的入口太多，统一按动作前后的手牌差集判定。
 * 同一处差集也用于“补牌”：队友的牌进入其手牌记一次辅助。
 */
export const ownershipBaseline = new WeakMap<GameState, Map<number, Set<string>>>()

export function exportHandBaselines(state: GameState): {
    gained: Array<[number, string[]]>
    owned: Array<[number, string[]]>
} {
    const dump = (map: Map<number, Set<string>> | undefined) =>
        [...(map ?? new Map<number, Set<string>>())].map(([idx, ids]) => [idx, [...ids]] as [number, string[]])
    return {
        gained: dump(gainedHandBaseline.get(state)),
        owned: dump(ownershipBaseline.get(state)),
    }
}

export function importHandBaselines(
    state: GameState,
    data: { gained: Array<[number, string[]]>; owned: Array<[number, string[]]> } | null | undefined,
): void {
    if (!data) return
    const load = (pairs: Array<[number, string[]]>) =>
        new Map(pairs.map(([idx, ids]) => [idx, new Set(ids)]))
    gainedHandBaseline.set(state, load(data.gained))
    ownershipBaseline.set(state, load(data.owned))
}

/**
 * 突袭拿到的牌要不要写进日志：拿的是自己人的牌时牌面本来就在我方视野里，
 * 敌方互相偷牌则只记“一张手牌”。
 */
export function tuxiShownCard(state: GameState, taker: GeneralInstance, victim: GeneralInstance, card: Card): string {
    const viewer = state.players['human']?.faction
    const visible = !viewer || taker.faction === viewer || victim.faction === viewer
    return visible ? cardFullName(card) : '一张手牌'
}

/** 突袭：可获取的手牌数上限（放弃全部摸牌者为 2，界张辽为摸牌阶段的摸牌数） */
export function tuxiPickCap(general: GeneralInstance, skipAllDraw: boolean): number {
    if (skipAllDraw) return 2
    const yingzi = hasSkill(general, 'zhouyu_yingzi') || hasSkill(general, 'zhouyu_jie_yingzi')
    return yingzi ? 3 : 2
}

/**
 * 突袭指定要拿的手牌：只允许己方明牌（队友手牌在竞技模式可见）或已公开的牌，
 * 避免客户端借“指定牌”读取敌方暗牌。
 */
export function validateTuxiRequestedCard(
    taker: GeneralInstance,
    victim: GeneralInstance,
    cardId: string,
): { error: string } | { card: Card } {
    const card = victim.hand.find((c) => c.id === cardId)
    if (!card) return { error: `【${getGeneralName(victim)}】手里没有指定的牌` }
    const revealed = victim.revealedCardIds?.length ? victim.revealedCardIds : victim.dailiCardIds
    const visible = taker.faction === victim.faction || (revealed ?? []).includes(cardId)
    if (!visible) return { error: '不能指定未公开的手牌' }
    return { card }
}

/** 抽出改判替换牌身上由弃牌逻辑提前排队的落英询问 */
export function dropLuoyingAskFor(state: GameState, cardId: string): void {
    for (let i = state.pendingResponseQueue.length - 1; i >= 0; i--) {
        const p = state.pendingResponseQueue[i]
        const ctx = pendingCtx(p)
        if (ctx.skillId !== 'caozhi_jie_luoying') continue
        const ids = ctx.caozhi_jie_luoying_cardIds ?? []
        if (!ids.includes(cardId)) continue
        const rest = ids.filter((id) => id !== cardId)
        if (rest.length === 0) state.pendingResponseQueue.splice(i, 1)
        else ctx.caozhi_jie_luoying_cardIds = rest
    }
}

/**
 * 晖云（胡班）：【火攻】结算结束后，选择一个本轮尚未用过的选项
 */
export function pushHuiyunOptions(state: GameState, owner: GeneralInstance): void {
    if (!owner.alive || !hasSkill(owner, 'huban_huiyun')) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'huban_huiyun')) return
    const target = state.generals[owner.huban_huiyun_targetIndex ?? -1]
    if (!target?.alive) return
    const round = currentRound(state)
    const used = owner.huiyunUsedRound ?? {}
    const options = [
        ...(used['shown'] !== round
            ? [{ action: 'shown', label: '令目标使用其展示的牌，然后重铸你的所有手牌' }] : []),
        ...(used['hand'] !== round && target.hand.length > 0
            ? [{ action: 'hand', label: '令目标使用一张手牌，然后重铸展示牌' }] : []),
        ...(used['draw'] !== round
            ? [{ action: 'draw', label: '令目标摸一张牌' }] : []),
    ]
    if (options.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(owner),
        context: {
            skillId: 'huban_huiyun', skillName: '晖云',
            description: `【火攻】结算结束，令【${getGeneralName(target)}】选择一项`,
            options,
            huban_huiyun_targetIndex: state.generals.indexOf(target),
            huban_huiyun_shownCardId: owner.huban_huiyun_shownCardId,
        },
    })
}
