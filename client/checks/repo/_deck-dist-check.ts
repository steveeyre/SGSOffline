/**
 * 牌表花色点数分布检查（第二十三批新增，配合刘表【自守】的数据前置）。
 *
 * 【自守】按「花色 + 点数」整组拿牌：牌堆里同花色点数的份数直接决定一次拿几张，
 * 所以牌表必须保证——每种花色 13 个点数都在（不能有一个点数一张都没有），
 * 各花色张数大体相等，且同花色点数的份数不能堆到离谱（否则一次自守等于摸半副牌）。
 *
 * 口径（163 / 167 / 160 / 156 / 108 都跑）：
 *   ① 每个花色的 13 个点数都必须有牌（缺号 = 0）；
 *   ② 四个花色的张数差不超过 2；
 *   ③ 同花色点数最多 4 份（163：♠2/♠5/♠10/♦5/♣A/♥K/♦A 七组各 4 张）；167 在 ♠2 有 5 份
 *      （定澜夜明珠 + 藤甲 + 基础 3 张），单列豁免；
 *   ④ 统率 156（163 去掉 5 张宝物与 2 张毒）必须每组合正好 3 张——52 组 × 3 = 156，
 *      【自守】整组拿牌的口径就靠这一条，任何一张牌挪花色点数都会先在这里报出来；
 *   ⑤ 标准+军争 160 必须只有四组是 4 张（♠A / ♥Q / ♦Q / ♠2，正好是军争独有的四张落点）。
 */
import { createDeck, createDeck165 } from '../../src/engine/cards'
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

function assertUniform(label: string, deck: ReturnType<typeof createDeck>, maxCopies: number, maxSpread = 2) {
    const d = distOf(deck)
    const suits = Object.keys(d.suitTotal)
    const counts = suits.map((s) => d.suitTotal[s])
    const spread = Math.max(...counts) - Math.min(...counts)
    check(`${label}：四个花色张数差不超过 ${maxSpread}`,
        spread <= maxSpread,
        suits.map((s) => `${s}${d.suitTotal[s]}`).join(' ') + ` ｜ 差 ${spread}`)
    const missing: string[] = []
    for (const s of suits) {
        for (let v = 1; v <= 13; v++) {
            if ((d.pair[`${s}${v}`] ?? 0) === 0) missing.push(`${s}${v}`)
        }
    }
    check(`${label}：每种花色 13 个点数都有牌`,
        missing.length === 0,
        missing.length === 0 ? '无缺号' : `缺 ${missing.join(' ')}`)
    const heavy = Object.entries(d.pair)
        .filter(([, n]) => n > maxCopies)
        .sort((a, b) => b[1] - a[1])
    check(`${label}：同花色点数份数不超过 ${maxCopies}`,
        heavy.length === 0,
        heavy.length === 0
            ? `最多的几组：${Object.entries(d.pair).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => `${k}×${n}`).join(' ')}`
            : heavy.map(([k, n]) => `${k}×${n}`).join(' '))
}

assertUniform('统率 163', createDeck('tongshuai161'), 4)
// 167 = 163 + 军争四张：♠2（闪电♠A、藤甲♠2）♥1（闪电♥Q）♦1（无懈♦Q）；
// 加上统率里 ♠ 本就多背了 2 张毒，四个花色实为 ♠44 ♥41 ♣40 ♦42（差 4，不是 2）
assertUniform('军争 167', createDeck165(), 5, 4)
assertUniform('标准 108', createDeck('standard108'), 3)

/** 163 的偏差必须正好是 5 张宝物 + 2 张毒的七个落点：七组各 4 张，其余全是 3 张 */
{
    const d = distOf(createDeck('tongshuai161'))
    // 键用「花色 + 原始点数」（1 / 13 即 A / K）
    const EXTRA_PAIRS = ['♦5', '♣1', '♠2', '♥13', '♦1', '♠5', '♠10']
    const off = Object.entries(d.pair).filter(([k, n]) => n !== 3)
    const okOff = off.length === EXTRA_PAIRS.length
        && off.every(([k, n]) => n === 4 && EXTRA_PAIRS.includes(k))
    check('统率 163：只有宝物与毒的七个落点是 4 张', d.total === 163 && okOff,
        off.map(([k, n]) => `${k}×${n}`).join(' ') || '无偏差')
}

/** 每组合固定份数：用来钉住「整齐」这件事，而不只是钉上限 */
function assertExactCopies(label: string, deck: ReturnType<typeof createDeck>, want: number) {
    const d = distOf(deck)
    const off = Object.entries(d.pair).filter(([, n]) => n !== want)
    check(`${label}：每个花色点数恰好 ${want} 张`,
        off.length === 0,
        off.length === 0
            ? `${d.total} 张 / ${Object.keys(d.pair).length} 组`
            : off.map(([k, n]) => `${k}×${n}`).join(' '))
}

assertExactCopies('统率 156（不含宝物与毒）', createDeck('tongshuai161', false), 3)

/** 160 的偏差必须正好是军争独有的四张：多出来的四组各 4 张，其余全是 3 张 */
{
    const d = distOf(createDeck165('tongshuai161', false))
    // 键用「花色 + 原始点数」（1 / 12 即 A / Q）
    const EXTRA_PAIRS = ['♠1', '♥12', '♦12', '♠2']
    const off = Object.entries(d.pair).filter(([k, n]) => n !== 3)
    const okOff = off.length === EXTRA_PAIRS.length
        && off.every(([k, n]) => n === 4 && EXTRA_PAIRS.includes(k))
    check('标准+军争 160：只有军争独有落点的四组是 4 张', d.total === 160 && okOff,
        off.map(([k, n]) => `${k}×${n}`).join(' ') || '无偏差')
}

finishChecks('牌表花色点数分布')
