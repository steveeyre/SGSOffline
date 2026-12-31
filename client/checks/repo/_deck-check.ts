/**
 * 牌堆构成检查：把「标准 + EX + 军争」统一竞技牌表逐张写进断言。
 *
 * 全部竞技模式（统率三军 / 欢乐成双 / 斗地主 / 4v4，不含肉鸽）共用同一牌堆：
 *  - 关闭「牌堆优化」：160 张（基本 85 / 锦囊 50 / 装备 25），每花色 40 张；
 *  - 打开该开关：追加 5 张宝物 + 5 张毒 + 2 张 EX 锦囊 = 172 张
 *    （基本 90 / 锦囊 52 / 装备 30），每花色 43 张。
 *
 * 牌堆是纯数据，写错花色点数不会报错、单局也未必暴露，所以按「牌名 → 全部花色点数」逐项比对。
 */
import {
    BasicCardName,
    Card,
    CardCategory,
    CardSuit,
    EquipmentCardName,
    GameMode,
    EquipSlot,
    TrickCardName,
} from 'sgsoffline-shared'
import { createDeck } from '../../src/engine/cards'
import { KEY_CARD_COUNTS, DECK_BLACK_RATIO, JUNZHENG_BLACK_RATIO, DECK_SUIT_RATIO, KIND_BLACK_SHARE, deckMetaFromDeck, deckMetaOf, keyKindOf } from '../../src/engine/deck-meta'
import { check, finishChecks } from '../harness'

const SUIT_SYMBOL: Record<string, string> = {
    [CardSuit.SPADE]: '♠',
    [CardSuit.HEART]: '♥',
    [CardSuit.CLUB]: '♣',
    [CardSuit.DIAMOND]: '♦',
}

const FACE: Record<string, number> = { A: 1, J: 11, Q: 12, K: 13 }

/** 把 "♦4 ♥10 ♠K" 这类写法规范化成可比较的串；同时用于牌堆侧，保证同一套排序 */
function normalize(tokens: string[]): string {
    return tokens
        .map((t) => {
            const suit = t[0]
            const raw = t.slice(1)
            const value = FACE[raw] ?? Number(raw)
            return `${suit}${String(value).padStart(2, '0')}`
        })
        .sort()
        .join(' ')
}

function tokensOf(text: string): string[] {
    const trimmed = text.trim()
    return trimmed ? trimmed.split(/\s+/) : []
}

function deckTokens(cards: Card[]): string[] {
    return cards.map((c) => `${SUIT_SYMBOL[c.suit]}${c.value}`)
}

/** 常驻 160 张（开关关闭）：每花色 40 张，其中 ♣2 / ♠2 / ♥Q / ♦Q 各 4 张，其余各 3 张 */
const BASE_TABLE: Record<string, string> = {
    [BasicCardName.ATTACK]:
        '♦6 ♦7 ♦8 ♦9 ♦10 ♦K ♣2 ♣3 ♣4 ♣5 ♣6 ♣7 ♣8 ♣8 ♣9 ♣9 ♣10 ♣10 ♣J ♣J ♥10 ♥10 ♥J ♠7 ♠8 ♠8 ♠9 ♠9 ♠10 ♠10',
    [BasicCardName.FIRE_SLASH]: '♦4 ♦5 ♥4 ♥7 ♥10',
    [BasicCardName.THUNDER_SLASH]: '♣5 ♣6 ♣7 ♣8 ♠4 ♠5 ♠6 ♠7 ♠8',
    [BasicCardName.DODGE]:
        '♦2 ♦2 ♦3 ♦4 ♦5 ♦6 ♦6 ♦7 ♦7 ♦8 ♦8 ♦9 ♦10 ♦10 ♦J ♦J ♦J ♥2 ♥2 ♥8 ♥9 ♥J ♥Q ♥K',
    [BasicCardName.PEACH]: '♥3 ♥4 ♥5 ♥6 ♥6 ♥7 ♥8 ♥9 ♥Q ♦2 ♦3 ♦Q',
    [BasicCardName.WINE]: '♦9 ♣3 ♣9 ♠3 ♠9',
    [TrickCardName.PEACH_GARDEN]: '♥A',
    [TrickCardName.ARROWS]: '♥A',
    [TrickCardName.NEGATE]: '♦Q ♣Q ♣K ♥A ♥K ♠J ♠K',
    [TrickCardName.LIGHTNING]: '♥Q ♠A',
    [TrickCardName.FIRE_ATTACK]: '♦Q ♥2 ♥3',
    [TrickCardName.HARVEST]: '♥3 ♥4',
    [TrickCardName.OVERINDULGENCE]: '♣6 ♥6 ♠6',
    [TrickCardName.DRAW_TWO]: '♥7 ♥8 ♥9 ♥J',
    [TrickCardName.DISMANTLE]: '♣3 ♣4 ♥Q ♠3 ♠4 ♠Q',
    [TrickCardName.IRON_CHAIN]: '♣10 ♣J ♣Q ♣K ♠J ♠Q',
    [TrickCardName.DUEL]: '♦A ♣A ♠A',
    [TrickCardName.STEAL]: '♦3 ♦4 ♠3 ♠4 ♠J',
    [TrickCardName.SUPPLY_SHORTAGE]: '♣4 ♠10',
    [TrickCardName.BORROW_SWORD]: '♣Q ♣K',
    [TrickCardName.BARBARIANS]: '♣7 ♠7 ♠K',
    [EquipmentCardName.CROSSBOW]: '♦A ♣A',
    [EquipmentCardName.DOUBLE_SWORDS]: '♠2',
    [EquipmentCardName.ICE_SWORD]: '♠2',
    [EquipmentCardName.QINGGANG_SWORD]: '♠6',
    [EquipmentCardName.GUDING_BLADE]: '♠A',
    [EquipmentCardName.GREEN_DRAGON]: '♠5',
    [EquipmentCardName.STONE_AXE]: '♦5',
    [EquipmentCardName.ZHANGBA_SPEAR]: '♠Q',
    [EquipmentCardName.FANGTIAN_HALBERD]: '♦Q',
    [EquipmentCardName.ZHUQUE_FAN]: '♦A',
    [EquipmentCardName.KYLIN_BOW]: '♥5',
    [EquipmentCardName.SILVER_LION]: '♣A',
    [EquipmentCardName.EIGHT_TRIGRAMS]: '♣2 ♠2',
    [EquipmentCardName.NIOH_SHIELD]: '♣2',
    [EquipmentCardName.VINE]: '♣2 ♠2',
    // 进攻马：赤兔♥5、紫骍♦K、大宛♠K；防御马：的卢♣5、绝影♠5、爪黄飞电♥K、骅骝♦K
    [EquipmentCardName.MINUS_HORSE]: '♥5 ♠K ♦K',
    [EquipmentCardName.PLUS_HORSE]: '♣5 ♠5 ♥K ♦K',
}

/** 打开「牌堆优化」追加的 12 张：5 宝物 + 5 毒 + 2 EX 锦囊 */
const ENHANCE_EXTRA: Record<string, string[]> = {
    [EquipmentCardName.YUXI]: ['♥2'],
    [EquipmentCardName.DINGLAN_PEARL]: ['♦2'],
    [EquipmentCardName.MUNIU_LIUMA]: ['♦5'],
    [EquipmentCardName.LIULONG_CANJIA]: ['♥K'],
    [EquipmentCardName.ZHAOGU_MIRROR]: ['♦K'],
    [BasicCardName.POISON]: ['♥5', '♣5', '♠5', '♣K', '♠K'],
    [TrickCardName.YIYI_DAILAO]: ['♣Q'],
    [TrickCardName.DIAOHU_LISHAN]: ['♠Q'],
}

const expectedBase = new Map(Object.entries(BASE_TABLE).map(([name, text]) => [name, normalize(tokensOf(text))]))
const expectedFull = new Map(
    [...new Set([...Object.keys(BASE_TABLE), ...Object.keys(ENHANCE_EXTRA)])].map((name) => [
        name,
        normalize([...tokensOf(BASE_TABLE[name] ?? ''), ...(ENHANCE_EXTRA[name] ?? [])]),
    ]),
)

function compareDeck(label: string, deck: Card[], expected: Map<string, string>, categoryCounts: [number, number, number]): void {
    const byName = new Map<string, Card[]>()
    for (const c of deck) {
        const list = byName.get(c.name)
        if (list) list.push(c)
        else byName.set(c.name, [c])
    }
    const diffs: string[] = []
    for (const [name, want] of expected) {
        const got = normalize(deckTokens(byName.get(name) ?? []))
        if (got !== want) diffs.push(`${name}: 应当 [${want}]，实际 [${got || '缺失'}]`)
    }
    for (const name of byName.keys()) {
        if (!expected.has(name)) diffs.push(`牌堆里多出未登记的牌名：${name}`)
    }
    check(`${label}：每种牌的花色点数与牌表一致`, diffs.length === 0, diffs)

    const byCategory = (cat: CardCategory) => deck.filter((c) => c.category === cat).length
    const counts = [byCategory(CardCategory.BASIC), byCategory(CardCategory.TRICK), byCategory(CardCategory.EQUIPMENT)]
    check(
        `${label}：基本/锦囊/装备 = ${categoryCounts.join(':')}`,
        counts.every((n, i) => n === categoryCounts[i]),
        [`实际 ${counts.join(':')}`],
    )
    const suitCounts = (['♠', '♥', '♣', '♦'] as const).map((s) =>
        deck.filter((c) => SUIT_SYMBOL[c.suit] === s).length)
    check(`${label}：四花色张数一致（${suitCounts[0]} 张/花色）`,
        suitCounts.every((n) => n === suitCounts[0]),
        suitCounts.join(' '))
}

// 关闭「牌堆优化」：160 张，不含宝物 / 毒 / EX 锦囊
const deckBase = createDeck('tongshuai161', false)
check('关闭加强版开关：统一牌堆 160 张', deckBase.length === 160, [`实际 ${deckBase.length}`])
compareDeck('统一牌堆 160', deckBase, expectedBase, [85, 50, 25])
check('统一牌堆 160：普通杀 30 张（9 红 21 黑）、南蛮入侵 3 张（全黑）', (() => {
    const normals = deckBase.filter((c) => c.name === BasicCardName.ATTACK)
    const isBlack = (c: Card) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB
    const barbs = deckBase.filter((c) => c.name === TrickCardName.BARBARIANS)
    return normals.length === 30
        && normals.filter((c) => !isBlack(c)).length === 9
        && normals.filter(isBlack).length === 21
        && barbs.length === 3
        && barbs.every(isBlack)
})(), [
    `普通杀 ${deckBase.filter((c) => c.name === BasicCardName.ATTACK).length} 张`,
    `南蛮入侵 ${deckBase.filter((c) => c.name === TrickCardName.BARBARIANS).length} 张`,
])
check('关闭加强版开关：无宝物、无毒、无 EX 锦囊',
    !deckBase.some((c) => c.equipSlot === EquipSlot.TREASURE)
    && !deckBase.some((c) => c.name === BasicCardName.POISON)
    && !deckBase.some((c) => c.name === TrickCardName.DIAOHU_LISHAN || c.name === TrickCardName.YIYI_DAILAO),
    [`实际 ${deckBase.length}`])

// 打开开关：172 张
const deckFull = createDeck('tongshuai161', true)
check('打开加强版开关：统一牌堆 172 张', deckFull.length === 172, [`实际 ${deckFull.length}`])
compareDeck('统一牌堆 172', deckFull, expectedFull, [90, 52, 30])
check('打开加强版开关：5 宝物 + 5 毒 + 2 EX 锦囊齐全',
    deckFull.filter((c) => c.equipSlot === EquipSlot.TREASURE).length === 5
    && deckFull.filter((c) => c.name === BasicCardName.POISON).length === 5
    && deckFull.filter((c) => c.name === TrickCardName.DIAOHU_LISHAN).length === 1
    && deckFull.filter((c) => c.name === TrickCardName.YIYI_DAILAO).length === 1,
    [`实际 ${deckFull.length}`])

// 全部竞技模式同表：createDeck 忽略 deckType
check('所有模式共用同一牌堆：createDeck 忽略 deckType',
    createDeck('standard108' as any, true).length === 172
    && createDeck('junzheng167' as any, false).length === 160,
    [`actual ${createDeck('standard108' as any, true).length} / ${createDeck('junzheng167' as any, false).length}`])
check('tongshuai161 牌堆：开关关闭 160 / 打开 172',
    createDeck('tongshuai161', false).length === 160
    && createDeck('tongshuai161', true).length === 172,
    [`actual ${createDeck('tongshuai161', false).length} / ${createDeck('tongshuai161', true).length}`])

// ── AI 概率基准（按模式取本局牌堆）──
const metaBase = deckMetaFromDeck(deckBase)
const metaFull = deckMetaFromDeck(deckFull)
const wrongFull = Object.entries(KEY_CARD_COUNTS)
    .filter(([kind, n]) => metaFull.counts[kind as keyof typeof KEY_CARD_COUNTS] !== n)
    .map(([kind, n]) => `${kind}: 期望 ${n}，实际 ${metaFull.counts[kind as keyof typeof KEY_CARD_COUNTS]}`)
check('基线：172 张的统计口径与牌堆一致', metaFull.size === 172 && wrongFull.length === 0, wrongFull)
const wrongBase = Object.entries(KEY_CARD_COUNTS)
    .filter(([kind, n]) => metaBase.counts[kind as keyof typeof KEY_CARD_COUNTS] !== n)
    .map(([kind, n]) => `${kind}: 期望 ${n}，实际 ${metaBase.counts[kind as keyof typeof KEY_CARD_COUNTS]}`)
check('基线：160 张的统计口径与牌堆一致', metaBase.size === 160 && wrongBase.length === 0, wrongBase)
check('基线：欢乐成双回退到统一牌堆 172', deckMetaOf({ mode: GameMode.HUANLE_SHUANG }).size === 172)
check('基线：斗地主回退到统一牌堆 172 且无懈 7 张',
    deckMetaOf({ mode: GameMode.DOUDIZHU }).size === 172 && deckMetaOf({ mode: GameMode.DOUDIZHU }).counts.negate === 7)
check('基线：缺省按统一牌堆 172', deckMetaOf(undefined).counts.negate === 7 && deckMetaOf(undefined).size === 172)
check('基线：优先用本局实际牌堆', deckMetaOf({ mode: GameMode.DOUDIZHU, deckMeta: { size: 108, counts: { negate: 4 } } }).size === 108)

// ── 花色基准：AI 判断「黑牌当闪/当无懈」要看未知牌池里还剩多少黑牌 ──
// 这里对着实体牌堆逐张统计，把 deck-meta 里的常量钉死，改牌堆时立刻发现基准过期。
{
    const blackOf = (d: Card[]): number =>
        d.filter((c) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB).length
    const blackCheck = (label: string, deck: Card[], baseline: number): void => {
        const actual = blackOf(deck) / deck.length
        check(`${label}：黑牌占比与基准一致`, Math.abs(actual - baseline) < 1e-9,
            [`期望 ${baseline}，实际 ${actual.toFixed(4)}（${blackOf(deck)}/${deck.length}）`])
    }
    blackCheck('统一 160', deckBase, DECK_BLACK_RATIO)
    blackCheck('统一 172', deckFull, JUNZHENG_BLACK_RATIO)
    const kindBlackShare = (deck: Card[]): Record<string, number> => {
        const stats = new Map<string, { total: number; black: number }>()
        for (const c of deck) {
            const kind = keyKindOf(c.originalName ?? c.name)
            if (!kind) continue
            const slot = stats.get(kind) ?? { total: 0, black: 0 }
            slot.total += 1
            if (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB) slot.black += 1
            stats.set(kind, slot)
        }
        const out: Record<string, number> = {}
        for (const [kind, slot] of stats) out[kind] = slot.black / slot.total
        return out
    }
    for (const [label, deck] of [['160', deckBase], ['172', deckFull]] as const) {
        const actualShare = kindBlackShare(deck)
        const wrongShare = (Object.keys(KEY_CARD_COUNTS) as (keyof typeof KEY_CARD_COUNTS)[])
            .filter((kind) => {
                const expected = KIND_BLACK_SHARE[kind]
                const actual = actualShare[kind] ?? 0
                return Math.abs(expected - actual) > 1e-9
            })
            .map((kind) => `${kind}: 期望 ${KIND_BLACK_SHARE[kind].toFixed(3)}，实际 ${(actualShare[kind] ?? 0).toFixed(3)}`)
        check(`基线：${label} 每类关键牌的黑牌占比与牌堆一致`, wrongShare.length === 0, wrongShare)
    }
}

// ── 花色均分基准：判定类概率（乐♥/兵♣解除、八卦红牌生效）按未知牌池花色密度折算 ──
// `poolView.suitLeft` 用 `round(牌堆大小 × DECK_SUIT_RATIO)` 当单花色总量，这里对实体牌堆逐张核对四色各占 1/4。
{
    const suitOf = (d: Card[], suit: CardSuit): number => d.filter((c) => c.suit === suit).length
    for (const [label, deck] of [['160', deckBase], ['172', deckFull]] as const) {
        const off = [CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND]
            .filter((suit) => Math.abs(suitOf(deck, suit) / deck.length - DECK_SUIT_RATIO) > 1e-9)
            .map((suit) => `${suit}: ${suitOf(deck, suit)}/${deck.length}`)
        check(`基线：${label} 四花色各占 1/4（DECK_SUIT_RATIO）`, off.length === 0, off)
    }
}

finishChecks('牌堆构成检查')