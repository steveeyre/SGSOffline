/**
 * 终局摘要哈希：同种子 + 同搜索档 + 同代码必须一致，用于发现不确定性。
 *
 * 单局入口（`_batch-game.ts`）与 20 局批量（`_selfplay.ts`）共用同一口径，
 * 这样「批量胜负分布抖动」可以换成「逐局哈希比对」来判断是不是真的换了行为。
 */
import { createHash } from 'node:crypto'
import type { Faction, GameState, GeneralInstance } from 'sgsoffline-shared'

function cardIds(cards: GeneralInstance['hand'] | undefined): string {
    return (cards ?? []).map((card) => card.id).join(',')
}

function equipIds(general: GeneralInstance): string {
    return Object.keys(general.equip)
        .sort()
        .map((slot) => {
            const card = (general.equip as Record<string, { id: string } | undefined>)[slot]
            return `${slot}:${card?.id ?? ''}`
        })
        .join('|')
}

export function stateHash(state: GameState, winner: Faction | undefined, steps: number): string {
    const parts = [
        winner ?? '-',
        steps,
        state.roundState?.roundNumber ?? 0,
        ...state.generals.map((g) =>
            [
                g.generalId,
                g.faction,
                g.seatRole,
                g.hp,
                cardIds(g.hand),
                equipIds(g),
                cardIds(g.judgeZone),
            ].join(':')
        ),
        `deck:${cardIds(state.deck)}`,
        `discard:${cardIds(state.discard)}`,
    ]
    return createHash('sha1').update(parts.join('|')).digest('hex').slice(0, 16)
}
