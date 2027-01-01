import {
    Card,
    CardSuit,
    CardCategory,
    BasicCardName,
    TrickCardName,
    TrickType,
    EquipmentCardName,
    EquipSlot,
} from 'sgsoffline-shared'
import { shuffleInPlace } from './rng'

// ─────────────────────────────────────────────────────────────
// 卡牌模板工厂
// ─────────────────────────────────────────────────────────────

const S = CardSuit.SPADE
const H = CardSuit.HEART
const C = CardSuit.CLUB
const D = CardSuit.DIAMOND

let _cardId = 0
function nextId(): string { return `card_${++_cardId}` }

function basic(suit: CardSuit, value: number, name: BasicCardName): Card {
    return { id: nextId(), suit, value, category: CardCategory.BASIC, name }
}

function slash(suit: CardSuit, value: number, nature: 'normal' | 'fire' | 'thunder'): Card {
    const name = nature === 'fire'
        ? BasicCardName.FIRE_SLASH
        : nature === 'thunder'
            ? BasicCardName.THUNDER_SLASH
            : BasicCardName.ATTACK
    return { id: nextId(), suit, value, category: CardCategory.BASIC, name, nature }
}

function trick(suit: CardSuit, value: number, name: TrickCardName, type: TrickType = TrickType.INSTANT): Card {
    return { id: nextId(), suit, value, category: CardCategory.TRICK, name, trickType: type }
}

function weapon(suit: CardSuit, value: number, name: EquipmentCardName, range: number): Card {
    return { id: nextId(), suit, value, category: CardCategory.EQUIPMENT, name, equipSlot: EquipSlot.WEAPON, attackRange: range }
}

function armor(suit: CardSuit, value: number, name: EquipmentCardName): Card {
    return { id: nextId(), suit, value, category: CardCategory.EQUIPMENT, name, equipSlot: EquipSlot.ARMOR }
}

function plusHorse(suit: CardSuit, value: number): Card {
    return { id: nextId(), suit, value, category: CardCategory.EQUIPMENT, name: EquipmentCardName.PLUS_HORSE, equipSlot: EquipSlot.PLUS_HORSE }
}

function minusHorse(suit: CardSuit, value: number): Card {
    return { id: nextId(), suit, value, category: CardCategory.EQUIPMENT, name: EquipmentCardName.MINUS_HORSE, equipSlot: EquipSlot.MINUS_HORSE }
}

/** 宝物：装备区里的第五个槽位（武器 / 防具 / +1马 / -1马 / 宝物） */
function treasure(suit: CardSuit, value: number, name: EquipmentCardName): Card {
    return { id: nextId(), suit, value, category: CardCategory.EQUIPMENT, name, equipSlot: EquipSlot.TREASURE }
}

// ─────────────────────────────────────────────────────────────
// 统一竞技牌堆：标准 + 军争 160 张；「牌堆优化」开启时
// 再追加 5 张宝物 + 5 张【毒】 + 2 张 EX 锦囊，共 172 张。
// 所有竞技模式（统率三军 / 欢乐成双 / 斗地主 / 四对四）共享这一份牌表；
// 爬塔模式使用 roguelike 自己的牌堆，不走这里。
// ─────────────────────────────────────────────────────────────

/** 160 张常驻牌：每个花色点数 3 张，另在 ♣2 / ♠2 / ♥Q / ♦Q 各多 1 张 */
function buildBaseCompetitiveDeck(): Card[] {
    const DDG = BasicCardName.DODGE
    const PCH = BasicCardName.PEACH
    const WINE = BasicCardName.WINE
    const N = 'normal' as const
    const F = 'fire' as const
    const T = 'thunder' as const

    return [
        // ══════════════════ 基本牌 (85) ══════════════════

        // 普通杀 (30)：♣14（含 ♣2）/ ♠7 / ♥3 / ♦6
        slash(C, 2, N), slash(C, 3, N), slash(C, 4, N), slash(C, 5, N), slash(C, 6, N),
        slash(C, 7, N), slash(C, 8, N), slash(C, 8, N),
        slash(C, 9, N), slash(C, 9, N), slash(C, 10, N), slash(C, 10, N),
        slash(C, 11, N), slash(C, 11, N),
        slash(S, 7, N), slash(S, 8, N), slash(S, 8, N),
        slash(S, 9, N), slash(S, 9, N), slash(S, 10, N), slash(S, 10, N),
        slash(H, 10, N), slash(H, 10, N), slash(H, 11, N),
        slash(D, 6, N), slash(D, 7, N), slash(D, 8, N),
        slash(D, 9, N), slash(D, 10, N), slash(D, 13, N),

        // 火杀 (5)：全红
        slash(H, 4, F), slash(H, 7, F), slash(H, 10, F),
        slash(D, 4, F), slash(D, 5, F),

        // 雷杀 (9)：全黑
        slash(S, 4, T), slash(S, 5, T), slash(S, 6, T), slash(S, 7, T), slash(S, 8, T),
        slash(C, 5, T), slash(C, 6, T), slash(C, 7, T), slash(C, 8, T),

        // 闪 (24)：♦17 / ♥7
        basic(D, 2, DDG), basic(D, 2, DDG), basic(D, 3, DDG), basic(D, 4, DDG),
        basic(D, 5, DDG), basic(D, 6, DDG), basic(D, 6, DDG),
        basic(D, 7, DDG), basic(D, 7, DDG),
        basic(D, 8, DDG), basic(D, 8, DDG), basic(D, 9, DDG),
        basic(D, 10, DDG), basic(D, 10, DDG),
        basic(D, 11, DDG), basic(D, 11, DDG), basic(D, 11, DDG),
        basic(H, 2, DDG), basic(H, 2, DDG), basic(H, 8, DDG), basic(H, 9, DDG),
        basic(H, 11, DDG), basic(H, 12, DDG), basic(H, 13, DDG),

        // 桃 (12)：♥9 / ♦3
        basic(H, 3, PCH), basic(H, 4, PCH), basic(H, 5, PCH),
        basic(H, 6, PCH), basic(H, 6, PCH), basic(H, 7, PCH), basic(H, 8, PCH),
        basic(H, 9, PCH), basic(H, 12, PCH),
        basic(D, 2, PCH), basic(D, 3, PCH), basic(D, 12, PCH),

        // 酒 (5)
        basic(D, 9, WINE), basic(C, 3, WINE), basic(C, 9, WINE),
        basic(S, 3, WINE), basic(S, 9, WINE),

        // ══════════════════ 锦囊牌 (50) ══════════════════

        // 过河拆桥 (6)
        trick(H, 12, TrickCardName.DISMANTLE),
        trick(C, 3, TrickCardName.DISMANTLE), trick(C, 4, TrickCardName.DISMANTLE),
        trick(S, 3, TrickCardName.DISMANTLE), trick(S, 4, TrickCardName.DISMANTLE),
        trick(S, 12, TrickCardName.DISMANTLE),

        // 顺手牵羊 (5)
        trick(S, 3, TrickCardName.STEAL), trick(S, 4, TrickCardName.STEAL),
        trick(S, 11, TrickCardName.STEAL),
        trick(D, 3, TrickCardName.STEAL), trick(D, 4, TrickCardName.STEAL),

        // 无中生有 (4)
        trick(H, 7, TrickCardName.DRAW_TWO), trick(H, 8, TrickCardName.DRAW_TWO),
        trick(H, 9, TrickCardName.DRAW_TWO), trick(H, 11, TrickCardName.DRAW_TWO),

        // 无懈可击 (7)
        trick(H, 1, TrickCardName.NEGATE), trick(S, 11, TrickCardName.NEGATE),
        trick(D, 12, TrickCardName.NEGATE),
        trick(C, 12, TrickCardName.NEGATE), trick(C, 13, TrickCardName.NEGATE),
        trick(H, 13, TrickCardName.NEGATE), trick(S, 13, TrickCardName.NEGATE),

        // 南蛮入侵 (3)：♣7 / ♠7 / ♠K
        trick(C, 7, TrickCardName.BARBARIANS), trick(S, 7, TrickCardName.BARBARIANS),
        trick(S, 13, TrickCardName.BARBARIANS),

        // 决斗 (3)
        trick(D, 1, TrickCardName.DUEL), trick(S, 1, TrickCardName.DUEL),
        trick(C, 1, TrickCardName.DUEL),

        // 借刀杀人 (2)
        trick(C, 12, TrickCardName.BORROW_SWORD), trick(C, 13, TrickCardName.BORROW_SWORD),

        // 五谷丰登 (2)
        trick(H, 3, TrickCardName.HARVEST), trick(H, 4, TrickCardName.HARVEST),

        // 万箭齐发 (1) / 桃园结义 (1)
        trick(H, 1, TrickCardName.ARROWS),
        trick(H, 1, TrickCardName.PEACH_GARDEN),

        // 乐不思蜀 (3)
        trick(S, 6, TrickCardName.OVERINDULGENCE, TrickType.DELAYED),
        trick(C, 6, TrickCardName.OVERINDULGENCE, TrickType.DELAYED),
        trick(H, 6, TrickCardName.OVERINDULGENCE, TrickType.DELAYED),

        // 兵粮寸断 (2)
        trick(C, 4, TrickCardName.SUPPLY_SHORTAGE, TrickType.DELAYED),
        trick(S, 10, TrickCardName.SUPPLY_SHORTAGE, TrickType.DELAYED),

        // 铁索连环 (6)
        trick(C, 10, TrickCardName.IRON_CHAIN), trick(C, 11, TrickCardName.IRON_CHAIN),
        trick(C, 12, TrickCardName.IRON_CHAIN), trick(C, 13, TrickCardName.IRON_CHAIN),
        trick(S, 11, TrickCardName.IRON_CHAIN), trick(S, 12, TrickCardName.IRON_CHAIN),

        // 火攻 (3)
        trick(H, 2, TrickCardName.FIRE_ATTACK), trick(H, 3, TrickCardName.FIRE_ATTACK),
        trick(D, 12, TrickCardName.FIRE_ATTACK),

        // 闪电 (2)
        trick(H, 12, TrickCardName.LIGHTNING, TrickType.DELAYED),
        trick(S, 1, TrickCardName.LIGHTNING, TrickType.DELAYED),

        // ══════════════════ 装备牌 (25) ══════════════════

        // 武器 (12)
        weapon(D, 1, EquipmentCardName.CROSSBOW, 1),
        weapon(C, 1, EquipmentCardName.CROSSBOW, 1),
        weapon(S, 2, EquipmentCardName.DOUBLE_SWORDS, 2),
        weapon(S, 2, EquipmentCardName.ICE_SWORD, 2),
        weapon(S, 6, EquipmentCardName.QINGGANG_SWORD, 2),
        weapon(S, 1, EquipmentCardName.GUDING_BLADE, 2),
        weapon(H, 5, EquipmentCardName.KYLIN_BOW, 5),
        weapon(D, 5, EquipmentCardName.STONE_AXE, 3),
        weapon(S, 5, EquipmentCardName.GREEN_DRAGON, 3),
        weapon(S, 12, EquipmentCardName.ZHANGBA_SPEAR, 3),
        weapon(D, 12, EquipmentCardName.FANGTIAN_HALBERD, 4),
        weapon(D, 1, EquipmentCardName.ZHUQUE_FAN, 4),

        // 防具 (6)：八卦×2 / 仁王盾 / 藤甲×2 / 白银狮子
        armor(S, 2, EquipmentCardName.EIGHT_TRIGRAMS),
        armor(C, 2, EquipmentCardName.EIGHT_TRIGRAMS),
        armor(C, 2, EquipmentCardName.NIOH_SHIELD),
        armor(C, 2, EquipmentCardName.VINE),
        armor(S, 2, EquipmentCardName.VINE),
        armor(C, 1, EquipmentCardName.SILVER_LION),

        // +1 马 (4) / -1 马 (3)
        plusHorse(H, 13), plusHorse(C, 5), plusHorse(S, 5), plusHorse(D, 13),
        minusHorse(H, 5), minusHorse(S, 13), minusHorse(D, 13),
    ]
}

/**
 * EX 锦囊（作者口径）：只能作为实体牌使用。
 * 任何「转化 / 视为使用普通锦囊牌」的技能（枚举池、候选牌名、AI 候选）都不得纳入这两张；
 * 除非技能文本明确点名 EX 锦囊（当前无此类技能）。
 */
export const EX_TRICK_NAMES: readonly TrickCardName[] = [
    TrickCardName.YIYI_DAILAO,
    TrickCardName.DIAOHU_LISHAN,
]

/** 牌名是否为 EX 锦囊 */
export function isExTrickName(name: string | TrickCardName | undefined | null): boolean {
    return !!name && EX_TRICK_NAMES.includes(name as TrickCardName)
}

/**
 * 技能口径的「普通锦囊牌」：实体牌中的非延时、非 EX 锦囊（作者口径 7B）。
 * EX 锦囊只作实体牌使用，不计入技能所指的「普通锦囊牌」：设伏牌名池、举策 / 抗明 / 取书等
 * 以实体牌为输入的技能判定一律走本函数；核心用牌规则（合法目标、无懈可击窗口、铁索重铸等）
 * 仍按卡牌自身的 category / trickType 判定，不受本函数影响。
 */
export function isSkillOrdinaryTrickCard(
    card: { category?: CardCategory; trickType?: TrickType; name?: string | TrickCardName } | null | undefined,
): boolean {
    return !!card && card.category === CardCategory.TRICK
        && card.trickType !== TrickType.DELAYED
        && !isExTrickName(card.name)
}

/** 开关开启时追加的 12 张：宝物 5 + 毒 5 + EX 锦囊 2 */
function buildEnhancementExtras(): Card[] {
    return [
        // 宝物 (5)
        treasure(H, 2, EquipmentCardName.YUXI),
        treasure(D, 2, EquipmentCardName.DINGLAN_PEARL),
        treasure(D, 5, EquipmentCardName.MUNIU_LIUMA),
        treasure(H, 13, EquipmentCardName.LIULONG_CANJIA),
        treasure(D, 13, EquipmentCardName.ZHAOGU_MIRROR),

        // 毒 (5)
        basic(H, 5, BasicCardName.POISON),
        basic(C, 5, BasicCardName.POISON),
        basic(S, 5, BasicCardName.POISON),
        basic(C, 13, BasicCardName.POISON),
        basic(S, 13, BasicCardName.POISON),

        // EX 锦囊 (2)
        trick(C, 12, TrickCardName.YIYI_DAILAO),
        trick(S, 12, TrickCardName.DIAOHU_LISHAN),
    ]
}

export type DeckType = 'tongshuai161' | 'standard108'

/**
 * 建堆：所有竞技模式统一使用「标准 + EX + 军争」牌表。
 *
 * `withTreasures = false`（「牌堆优化」开关关闭）时剔除 5 张宝物、
 * 5 张【毒】和 2 张 EX 锦囊【以逸待劳】/【调虎离山】，共 160 张；
 * 开启时为 172 张（基本 90 / 锦囊 52 / 装备 30）。
 */
export function createDeck(_deckType: DeckType = 'tongshuai161', withTreasures = true): Card[] {
    _cardId = 0
    const deck = buildBaseCompetitiveDeck()
    return withTreasures ? [...deck, ...buildEnhancementExtras()] : deck
}


/** 洗牌（Fisher-Yates） */
export function shuffleDeck(deck: Card[]): Card[] {
    return shuffleInPlace([...deck])
}