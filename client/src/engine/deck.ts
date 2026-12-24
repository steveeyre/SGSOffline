import { GameState } from 'sgsoffline-shared'
import { shuffleInPlace } from './rng'
import { noteDeckDraws } from './combat-stats'
import { runDeckGrowHooks } from './game-actions/deck-grow-hooks'

/** 牌堆用尽时把弃牌堆洗回牌堆；返回牌堆是否有牌可摸/可判 */
export function ensureDeck(state: GameState): boolean {
    // 中央区的牌要到回合完全结束才归入弃牌堆，洗牌回收只能使用真正的弃牌堆
    const turn = state.turnSerial ?? 0
    const pile = state.discard.filter(c => c.centralTurn !== turn)
    if (state.deck.length === 0 && pile.length > 0) {
        const before = state.deck.length
        state.deck = shuffleInPlace([...pile])
        state.discard = state.discard.filter(c => c.centralTurn === turn)
        runDeckGrowHooks(state, before)
    }
    return state.deck.length > 0
}

/** 本地摸牌：牌堆空时用 Fisher-Yates 重洗弃牌堆 */
export function drawCards(state: GameState, count: number) {
    const drawn = []
    for (let i = 0; i < count; i++) {
        if (!ensureDeck(state)) break
        drawn.push(state.deck.shift()!)
    }
    noteDeckDraws(state, drawn)
    return drawn
}
