/**
 * 牌表花色点数分布检查（统一竞技牌堆：160 / 172）。
 *
 * 口径：
 *  - 160 张（关闭「牌堆优化」）：四个花色各 40 张；48 组花色点数各 3 张，
 *    仅 ♣2 / ♠2 / ♥Q / ♦Q 四组各 4 张（共 48×3 + 4×4 = 160）；
 *  - 172 张（打开开关）：四个花色各 43 张；在 160 的基础上，5 宝物 + 5 毒 + 2 EX 锦囊
 *    落在 12 个不同组合上，共 16 组各 4 张、36 组各 3 张（16×4 + 36×3 = 172）。
 */
import { createDeck } from '../../src/engine/cards'
import { check, finishChecks } from '../harness'

const SUIT_NAME: Record<string, string> = { spade: '♠', heart: '♥', club: '♣', diamond: '♦' }

interface Dist {
    total: number
    suitTotal: Record<string, number>
    pair: Record<string, number>
}

function distOf(deck: ReturnType<typeof createDeck>): Dist {
    const suitTotal: Record<string, number> = { '♠': 0, '♥': 0, '♣': 0, '♦': 0 }
    const pair: Record<string, number> = {}
    for (const c of deck) {
        const s = SUIT_NAME[c.suit as unknown as string] ?? String(c.suit)
        suitTotal[s] = (suitTotal[s] ?? 0) + 1
        pair[`${s}${c.value}`] = (pair[`${s}${c.value}`] ?? 0) + 1
    }
    return { total: deck.length, suitTotal, pair }
}

function assertExactPattern(label: string, deck: ReturnType<typeof createDeck>, wantTotal: number, wantSuit: number, extraPairs: string[]) {
    const d = distOf(deck)
    const suits = Object.keys(d.suitTotal)
    check(`${label}：四个花色各 ${wantSuit} 张`,
        deck.length === wantTotal && suits.every((s) => d.suitTotal[s] === wantSuit),
        `${deck.length} 张 ｜ ` + suits.map((s) => `${s}${d.suitTotal[s]}`).join(' '))
    const missing: string[] = []
    for (const s of suits) {
        for (let v = 1; v <= 13; v++) {
            if ((d.pair[`${s}${v}`] ?? 0) === 0) missing.push(`${s}${v}`)
        }
    }
    check(`${label}：每种花色 13 个点数都有牌`, missing.length === 0, `缺 ${missing.join(' ')}`)
    const off = Object.entries(d.pair).filter(([k, n]) => n !== (extraPairs.includes(k) ? 4 : 3))
    check(`${label}：只有 ${extraPairs.length} 组为 4 张、其余 52-${extraPairs.length} 组为 3 张`,
        Object.keys(d.pair).length === 52 && off.length === 0,
        off.length === 0 ? '分布正确' : off.map(([k, n]) => `${k}×${n}`).join(' '))
    const heavy = Object.entries(d.pair).filter(([, n]) => n > 4)
    check(`${label}：同花色点数最多 4 份`, heavy.length === 0, heavy.map(([k, n]) => `${k}×${n}`).join(' '))
}

// 160：关闭「牌堆优化」
assertExactPattern('统一 160', createDeck('tongshuai161', false), 160, 40, ['♣2', '♠2', '♥12', '♦12'])

// 172：打开开关 = 160 的四个 4 张格 + 12 个新增落点（宝物 5 / 毒 5 / EX 2）
assertExactPattern('统一 172', createDeck('tongshuai161', true), 172, 43, [
    '♣2', '♠2', '♥12', '♦12',
    '♥2', '♦2', '♦5', '♥13', '♦13',
    '♥5', '♣5', '♠5', '♣13', '♠13',
    '♣12', '♠12',
])

finishChecks('牌表花色点数分布')