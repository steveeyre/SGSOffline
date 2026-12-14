/**
 * 「这张（些）牌由该角色自己挑」的统一询问。
 *
 * 规则里凡是写「弃置 X 张牌」「交出一张牌」「令其弃置一张牌」的，挑哪一张都是**那个角色本人**的权利
 * （换手牌结构、保不保装备都由此决定）；引擎替他按 `lowValueCard` 挑一个「最便宜的」属于越权。
 *
 * 唯一的例外是「由发动者指定某人的牌」——那需要另一种询问（选别人的牌），不在这里。
 */
import type { Card, GameState, GeneralInstance, IntentRespond, PendingResponse } from 'sgsoffline-shared'
import { ResponseType } from 'sgsoffline-shared'
import { indexOfGeneral } from './base'

/** 该角色能自己挑的牌：手牌 + （可选）装备区 */
export function ownPickableIds(general: GeneralInstance, allowEquip = true): string[] {
    return [
        ...(general.hand ?? []).map((c) => c.id),
        ...(allowEquip
            ? Object.values(general.equip ?? {}).filter((c) => !!c).map((c) => c!.id)
            : []),
    ]
}

/** 在自己手牌 / 装备区里按 id 找牌 */
export function findOwnCard(general: GeneralInstance, id: string): Card | undefined {
    return general.hand?.find((c) => c.id === id)
        ?? (Object.values(general.equip ?? {}).find((c) => c?.id === id) as Card | undefined)
}

export interface PickOwnCardAskOptions {
    skillId: string
    skillName: string
    description: string
    /** 需要选几张（精确张数）；默认 1 */
    count?: number
    /** 装备区是否可弃（默认 true） */
    allowEquip?: boolean
    /** 是否强制（没有「放弃」这条路）；默认 true */
    mandatory?: boolean
    /** 额外写进 context 的字段（结算时读） */
    extraContext?: Record<string, unknown>
    /** 只允许挑符合条件的牌（如「同花色」「红桃」） */
    filter?: (card: Card) => boolean
}

/**
 * 推一条「请自己选 N 张牌」的询问。挑不出足够的牌时返回 false（由调用方记日志），
 * 这样「牌不够」的判断仍留在各技能自己的口径里。
 */
export function pushPickOwnCardAsk(
    state: GameState,
    chooser: GeneralInstance,
    options: PickOwnCardAskOptions,
): boolean {
    const count = Math.max(0, options.count ?? 1)
    const candidates = ownPickableIds(chooser, options.allowEquip !== false)
        .filter((id) => {
            if (!options.filter) return true
            const card = findOwnCard(chooser, id)
            return !!card && options.filter(card)
        })
    if (count === 0 || candidates.length < count) return false
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, chooser),
        context: {
            skillId: options.skillId,
            skillName: options.skillName,
            description: options.description,
            count,
            minCount: count,
            exactCount: true,
            candidateCardIds: candidates,
            allowEquip: options.allowEquip !== false,
            mandatory: options.mandatory !== false,
            ...(options.extraContext ?? {}),
        },
        validCardIds: candidates,
    })
    return true
}

/** 校验并取回玩家点选的牌（张数与归属都对才给），失败返回 error 字符串 */
export function takePickedCardIds(
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
    allowEquip = true,
): { ids: string[] } | { error: string } {
    const ctx = (pending.context ?? {}) as Record<string, unknown>
    const need = Math.max(0, Number(ctx.count ?? 1))
    const ids = [...new Set((data.cardIds as string[] | undefined)
        ?? (data.cardId ? [data.cardId as string] : []))]
    if (ids.length === 0) return { error: `需要选择${need}张牌` }
    const owned = new Set(ownPickableIds(general, allowEquip))
    if (!ids.every((id) => owned.has(id))) return { error: '只能选择自己的牌' }
    if (ids.length !== need) return { error: `需要选择${need}张牌` }
    return { ids }
}
