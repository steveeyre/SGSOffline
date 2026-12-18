/**
 * 牌堆构成检查：把「统率三军 163 / 军争 167」两张牌表逐张写进断言。
 *
 * 牌堆是纯数据，写错花色点数不会报错、单局也未必暴露（要正好摸到那张才看得见），
 * 2026-12-04 就因为火杀♦10、闪/桃的旧军争分配、南蛮♣K、寒冰剑♠A、青釭剑♠2
 * 一串错项长期无人发现。这里按「牌名 → 该牌名的全部 花色+点数」逐项比对，
 * 163 与 167 共用同一份基准，167 = 163 + 军争独有 4 张（加强版关闭时剔除宝物 5 张与毒 2 张）。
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
import { createDeck, createDeck165 } from '../../src/engine/cards'
import { KEY_CARD_COUNTS, DECK_BLACK_RATIO, JUNZHENG_BLACK_RATIO, KIND_BLACK_SHARE, deckMetaFromDeck, deckMetaOf, keyKindOf } from '../../src/engine/deck-meta'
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

/** 统率三军 163 张（用户 2026-12-04 牌表 + 2026-12-12 的 5 张宝物 + 2026-12-17 的 2 张毒） */
const TONGSHUAI_161: Record<string, string> = {
    [BasicCardName.ATTACK]:
        '♦6 ♦7 ♦8 ♦9 ♦10 ♦K ♣3 ♣4 ♣5 ♣6 ♣7 ♣8 ♣8 ♣9 ♣9 ♣10 ♣10 ♣J ♣J ♥10 ♥10 ♥J ♠A ♠7 ♠8 ♠8 ♠9 ♠9 ♠10 ♠10',
    [BasicCardName.FIRE_SLASH]: '♦4 ♦5 ♥4 ♥7 ♥10',
    [BasicCardName.THUNDER_SLASH]: '♠4 ♠5 ♠6 ♠7 ♠8 ♣5 ♣6 ♣7 ♣8',
    [BasicCardName.DODGE]:
        '♦2 ♦2 ♦3 ♦4 ♦5 ♦6 ♦6 ♦7 ♦7 ♦8 ♦8 ♦9 ♦10 ♦10 ♦J ♦J ♦J ♥2 ♥2 ♥8 ♥9 ♥J ♥Q ♥K',
    [BasicCardName.PEACH]: '♥3 ♥4 ♥5 ♥6 ♥6 ♥7 ♥8 ♥9 ♥Q ♦2 ♦3 ♦Q',
    [BasicCardName.WINE]: '♦9 ♣3 ♣9 ♠3 ♠9',
    // 毒 2 张（加强版牌堆专属）
    [BasicCardName.POISON]: '♠5 ♠10',
    [TrickCardName.PEACH_GARDEN]: '♥A',
    [TrickCardName.ARROWS]: '♥A',
    [TrickCardName.BORROW_SWORD]: '♣Q ♣K',
    [TrickCardName.HARVEST]: '♥3 ♥4',
    [TrickCardName.BARBARIANS]: '♣7 ♠7 ♠K',
    [TrickCardName.DUEL]: '♦A ♣A ♠A',
    [TrickCardName.FIRE_ATTACK]: '♥2 ♥3 ♦Q',
    [TrickCardName.DRAW_TWO]: '♥7 ♥8 ♥9 ♥J',
    [TrickCardName.STEAL]: '♦3 ♦4 ♠3 ♠4 ♠J',
    [TrickCardName.DISMANTLE]: '♥Q ♣3 ♣4 ♠3 ♠4 ♠Q',
    [TrickCardName.IRON_CHAIN]: '♣10 ♣J ♣Q ♣K ♠J ♠Q',
    [TrickCardName.NEGATE]: '♣Q ♣K ♥A ♥K ♠J ♠K',
    [TrickCardName.SUPPLY_SHORTAGE]: '♣4 ♠10',
    [TrickCardName.OVERINDULGENCE]: '♥6 ♠6 ♣6',
    [EquipmentCardName.CROSSBOW]: '♣A ♦A',
    [EquipmentCardName.ICE_SWORD]: '♠2',
    [EquipmentCardName.QINGGANG_SWORD]: '♠6',
    [EquipmentCardName.DOUBLE_SWORDS]: '♠2',
    [EquipmentCardName.GUDING_BLADE]: '♠A',
    [EquipmentCardName.GREEN_DRAGON]: '♠5',
    [EquipmentCardName.STONE_AXE]: '♦5',
    [EquipmentCardName.ZHANGBA_SPEAR]: '♠Q',
    [EquipmentCardName.FANGTIAN_HALBERD]: '♦Q',
    [EquipmentCardName.ZHUQUE_FAN]: '♦A',
    [EquipmentCardName.KYLIN_BOW]: '♥5',
    [EquipmentCardName.SILVER_LION]: '♣A',
    [EquipmentCardName.NIOH_SHIELD]: '♣2',
    [EquipmentCardName.VINE]: '♣2',
    [EquipmentCardName.EIGHT_TRIGRAMS]: '♠2 ♣2',
    [EquipmentCardName.MINUS_HORSE]: '♥5 ♠K ♦K',
    [EquipmentCardName.PLUS_HORSE]: '♣5 ♠5 ♥K ♦K',
    // 宝物 5 张
    [EquipmentCardName.MUNIU_LIUMA]: '♦5',
    [EquipmentCardName.YUXI]: '♣A',
    [EquipmentCardName.DINGLAN_PEARL]: '♠2',
    [EquipmentCardName.LIULONG_CANJIA]: '♥K',
    [EquipmentCardName.ZHAOGU_MIRROR]: '♦A',
}

/** 军争 167 = 163 + 闪电♠A/♥Q、无懈♦Q、藤甲♠2 */
const JUNZHENG_EXTRA: Record<string, string[]> = {
    [TrickCardName.LIGHTNING]: ['♠A', '♥Q'],
    [TrickCardName.NEGATE]: ['♦Q'],
    [EquipmentCardName.VINE]: ['♠2'],
}

const expected161 = new Map(Object.entries(TONGSHUAI_161).map(([name, text]) => [name, normalize(tokensOf(text))]))
const expected165 = new Map(
    [...new Set([...Object.keys(TONGSHUAI_161), ...Object.keys(JUNZHENG_EXTRA)])].map((name) => [
        name,
        normalize([...tokensOf(TONGSHUAI_161[name] ?? ''), ...(JUNZHENG_EXTRA[name] ?? [])]),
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
}

const deck161 = createDeck('tongshuai161')
check('统率三军牌堆 163 张', deck161.length === 163, [`实际 ${deck161.length}`])
compareDeck('统率三军 163', deck161, expected161, [87, 47, 29])

// 「加强版武器、宝物、毒」关闭时五张宝物与两张毒都不入堆：163 → 156，167 → 160
const deckNoTreasure = createDeck('tongshuai161', false)
check('关闭加强版开关：统率牌堆 156 张且无宝物/毒',
    deckNoTreasure.length === 156
    && !deckNoTreasure.some((c) => c.equipSlot === EquipSlot.TREASURE)
    && !deckNoTreasure.some((c) => c.name === BasicCardName.POISON),
    [`实际 ${deckNoTreasure.length}`])
check('关闭加强版开关：军争牌堆 160 张',
    createDeck165('tongshuai161', false).length === 160,
    [`实际 ${createDeck165('tongshuai161', false).length}`])

const deck165 = createDeck165('tongshuai161')
check('军争牌堆 167 张', deck165.length === 167, [`实际 ${deck165.length}`])
compareDeck('军争 167', deck165, expected165, [87, 50, 30])

// ── AI 概率基准（按模式取本局牌堆）──
const meta161 = deckMetaFromDeck(deck161)
const meta165 = deckMetaFromDeck(deck165)
const wrong161 = Object.entries(KEY_CARD_COUNTS)
    .filter(([kind, n]) => meta161.counts[kind as keyof typeof KEY_CARD_COUNTS] !== n)
    .map(([kind, n]) => `${kind}: 期望 ${n}，实际 ${meta161.counts[kind as keyof typeof KEY_CARD_COUNTS]}`)
check('基线：统率 163 的统计口径与牌堆一致', meta161.size === 163 && wrong161.length === 0, wrong161)
check('基线：军争 167 多一张无懈可击（7 张）', meta165.size === 167 && meta165.counts.negate === 7,
    [`size ${meta165.size}，negate ${meta165.counts.negate}`])
check('基线：欢乐成双回退到军争 167', deckMetaOf({ mode: GameMode.HUANLE_SHUANG }).size === 167)
check('基线：斗地主回退到军争 167', deckMetaOf({ mode: GameMode.DOUDIZHU }).counts.negate === 7)
check('基线：缺省按统率 163', deckMetaOf(undefined).counts.negate === 6 && deckMetaOf(undefined).size === 163)
check('基线：优先用本局实际牌堆', deckMetaOf({ mode: GameMode.DOUDIZHU, deckMeta: { size: 108, counts: { negate: 4 } } }).size === 108)
const meta108 = deckMetaFromDeck(createDeck('standard108'))
check('基线：标准 108 按自身构成（不套 163 的密度）', meta108.size === 108 && meta108.counts.slash < meta161.counts.slash,
    [`size ${meta108.size}，slash ${meta108.counts.slash} vs 163 的 ${meta161.counts.slash}`])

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
    blackCheck('统率 163', deck161, DECK_BLACK_RATIO)
    blackCheck('军争 167', deck165, JUNZHENG_BLACK_RATIO)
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
    const actualShare = kindBlackShare(deck161)
    const wrongShare = (Object.keys(KEY_CARD_COUNTS) as (keyof typeof KEY_CARD_COUNTS)[])
        .filter((kind) => {
            const expected = KIND_BLACK_SHARE[kind]
            const actual = actualShare[kind] ?? 0
            return Math.abs(expected - actual) > 1e-9
        })
        .map((kind) => `${kind}: 期望 ${KIND_BLACK_SHARE[kind].toFixed(3)}，实际 ${(actualShare[kind] ?? 0).toFixed(3)}`)
    check('基线：每类关键牌的黑牌占比与牌堆一致', wrongShare.length === 0, wrongShare)
}

finishChecks('牌堆构成检查')
