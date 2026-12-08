/**
 * 爬塔模式：共用牌堆（52 张）与牌堆改造。
 *
 * 牌表见 docs/design/mode-roguelike-spire.md 附录 A。正式局与原型局共用同一副 52 张牌，
 * 覆盖四种花色各 13 个点数、无重复；加牌之后可能出现同花色点数的重复牌，
 * 因此引擎侧一律按 `Card.id` 识别，不要用「花色+点数」当唯一键。
 */
import {
    BasicCardName,
    Card,
    CardCategory,
    CardSuit,
    EquipSlot,
    EquipmentCardName,
    TrickCardName,
    TrickType,
} from 'sgsoffline-shared'

let seq = 0
function nextId(): string { return `rogue_card_${++seq}` }

const S = CardSuit.SPADE
const H = CardSuit.HEART
const C = CardSuit.CLUB
const D = CardSuit.DIAMOND

type SlashNature = 'normal' | 'fire' | 'thunder'

function slashCard(suit: CardSuit, value: number, nature: SlashNature = 'normal'): Card {
    const name = nature === 'fire'
        ? BasicCardName.FIRE_SLASH
        : nature === 'thunder'
            ? BasicCardName.THUNDER_SLASH
            : BasicCardName.ATTACK
    return { id: nextId(), suit, value, category: CardCategory.BASIC, name, nature }
}

function basicCard(suit: CardSuit, value: number, name: BasicCardName): Card {
    return { id: nextId(), suit, value, category: CardCategory.BASIC, name }
}

/** 冰杀 / 刺杀这类独立牌名的杀 */
function namedSlashCard(suit: CardSuit, value: number, name: BasicCardName): Card {
    return { id: nextId(), suit, value, category: CardCategory.BASIC, name, nature: 'normal' }
}

function trickCard(suit: CardSuit, value: number, name: TrickCardName, trickType: TrickType = TrickType.INSTANT): Card {
    return { id: nextId(), suit, value, category: CardCategory.TRICK, name, trickType }
}

function weaponCard(suit: CardSuit, value: number, name: EquipmentCardName, attackRange: number): Card {
    return { id: nextId(), suit, value, category: CardCategory.EQUIPMENT, name, equipSlot: EquipSlot.WEAPON, attackRange }
}

function armorCard(suit: CardSuit, value: number, name: EquipmentCardName): Card {
    return { id: nextId(), suit, value, category: CardCategory.EQUIPMENT, name, equipSlot: EquipSlot.ARMOR }
}

function horseCard(suit: CardSuit, value: number, slot: EquipSlot.PLUS_HORSE | EquipSlot.MINUS_HORSE): Card {
    return {
        id: nextId(), suit, value, category: CardCategory.EQUIPMENT,
        name: slot === EquipSlot.PLUS_HORSE ? EquipmentCardName.PLUS_HORSE : EquipmentCardName.MINUS_HORSE,
        equipSlot: slot,
    }
}

/** 牌堆下限：删到 40 张后只能升级，不能再删 */
export const DECK_MIN = 40

/** 初始共用牌堆（52 张，四花色各 13 点） */
export function createRoguelikeDeck(): Card[] {
    seq = 0
    return [
        // ── 基本牌 26 ──
        basicCard(D, 9, BasicCardName.WINE), basicCard(C, 9, BasicCardName.WINE),
        basicCard(H, 3, BasicCardName.PEACH), basicCard(H, 6, BasicCardName.PEACH),
        basicCard(D, 2, BasicCardName.PEACH), basicCard(D, 3, BasicCardName.PEACH),
        basicCard(D, 4, BasicCardName.DODGE), basicCard(D, 6, BasicCardName.DODGE),
        basicCard(D, 7, BasicCardName.DODGE), basicCard(D, 8, BasicCardName.DODGE),
        basicCard(D, 11, BasicCardName.DODGE), basicCard(H, 2, BasicCardName.DODGE),
        basicCard(H, 13, BasicCardName.DODGE),
        slashCard(S, 7), slashCard(S, 8), slashCard(S, 9),
        slashCard(C, 3), slashCard(C, 4), slashCard(C, 5), slashCard(C, 6),
        slashCard(S, 4, 'thunder'), slashCard(C, 8, 'thunder'),
        slashCard(H, 10), slashCard(D, 10),
        slashCard(H, 4, 'fire'), slashCard(H, 5, 'fire'),

        // ── 锦囊牌 17 ──
        trickCard(S, 6, TrickCardName.OVERINDULGENCE, TrickType.DELAYED),
        trickCard(S, 10, TrickCardName.SUPPLY_SHORTAGE, TrickType.DELAYED),
        trickCard(C, 12, TrickCardName.NEGATE), trickCard(S, 13, TrickCardName.NEGATE),
        trickCard(C, 13, TrickCardName.NEGATE),
        trickCard(C, 7, TrickCardName.BARBARIANS),
        trickCard(H, 1, TrickCardName.PEACH_GARDEN),
        trickCard(H, 9, TrickCardName.DUEL), trickCard(H, 11, TrickCardName.DUEL),
        trickCard(D, 12, TrickCardName.FIRE_ATTACK),
        trickCard(H, 12, TrickCardName.DISMANTLE), trickCard(S, 3, TrickCardName.DISMANTLE),
        trickCard(S, 11, TrickCardName.STEAL),
        trickCard(H, 7, TrickCardName.DRAW_TWO), trickCard(H, 8, TrickCardName.DRAW_TWO),
        trickCard(C, 10, TrickCardName.IRON_CHAIN), trickCard(C, 11, TrickCardName.IRON_CHAIN),

        // ── 装备牌 9 ──
        horseCard(S, 5, EquipSlot.PLUS_HORSE),
        horseCard(D, 13, EquipSlot.MINUS_HORSE),
        armorCard(S, 2, EquipmentCardName.EIGHT_TRIGRAMS),
        armorCard(C, 2, EquipmentCardName.VINE),
        armorCard(C, 1, EquipmentCardName.SILVER_LION),
        weaponCard(D, 5, EquipmentCardName.STONE_AXE, 3),
        weaponCard(S, 12, EquipmentCardName.ZHANGBA_SPEAR, 3),
        weaponCard(S, 1, EquipmentCardName.GUDING_BLADE, 2),
        weaponCard(D, 1, EquipmentCardName.CROSSBOW, 1),
    ]
}

export interface AddableCard {
    key: string
    label: string
    make: () => Card
}

/**
 * 加牌牌池（§5.6）。
 * 冰杀 / 刺杀 在引擎里已有牌名与结算（冰杀命中的伤害改为弃目标两张牌；刺杀被闪抵消后仍要求弃牌），
 * 可以进牌池。
 */
export const ADD_POOL: AddableCard[] = [
    { key: 'fangtian', label: '方天画戟 ♦Q', make: () => weaponCard(D, 12, EquipmentCardName.FANGTIAN_HALBERD, 4) },
    { key: 'zhuque', label: '朱雀羽扇 ♦A', make: () => weaponCard(D, 1, EquipmentCardName.ZHUQUE_FAN, 4) },
    { key: 'kylin', label: '麒麟弓 ♥5', make: () => weaponCard(H, 5, EquipmentCardName.KYLIN_BOW, 5) },
    { key: 'qinglong', label: '青龙偃月刀 ♠5', make: () => weaponCard(S, 5, EquipmentCardName.GREEN_DRAGON, 3) },
    { key: 'hanbing', label: '寒冰剑 ♠2', make: () => weaponCard(S, 2, EquipmentCardName.ICE_SWORD, 2) },
    { key: 'qinggang', label: '青釭剑 ♠6', make: () => weaponCard(S, 6, EquipmentCardName.QINGGANG_SWORD, 2) },
    { key: 'cixiong', label: '雌雄双股剑 ♠2', make: () => weaponCard(S, 2, EquipmentCardName.DOUBLE_SWORDS, 2) },
    { key: 'crossbow_add', label: '诸葛连弩 ♣A', make: () => weaponCard(C, 1, EquipmentCardName.CROSSBOW, 1) },
    { key: 'silver_lion_add', label: '白银狮子 ♣A', make: () => armorCard(C, 1, EquipmentCardName.SILVER_LION) },
    { key: 'nioh', label: '仁王盾 ♣2', make: () => armorCard(C, 2, EquipmentCardName.NIOH_SHIELD) },
    { key: 'bagua_add', label: '八卦阵 ♣2', make: () => armorCard(C, 2, EquipmentCardName.EIGHT_TRIGRAMS) },
    { key: 'vine_add', label: '藤甲 ♣2', make: () => armorCard(C, 2, EquipmentCardName.VINE) },
    { key: 'huogong', label: '火攻 ♦Q', make: () => trickCard(D, 12, TrickCardName.FIRE_ATTACK) },
    { key: 'juedou', label: '决斗 ♥9', make: () => trickCard(H, 9, TrickCardName.DUEL) },
    { key: 'guohe', label: '过河拆桥 ♥Q', make: () => trickCard(H, 12, TrickCardName.DISMANTLE) },
    { key: 'shunshou', label: '顺手牵羊 ♠J', make: () => trickCard(S, 11, TrickCardName.STEAL) },
    { key: 'wuzhong', label: '无中生有 ♥7', make: () => trickCard(H, 7, TrickCardName.DRAW_TWO) },
    { key: 'tiesuo', label: '铁索连环 ♣10', make: () => trickCard(C, 10, TrickCardName.IRON_CHAIN) },
    { key: 'wanjian', label: '万箭齐发 ♥2', make: () => trickCard(H, 2, TrickCardName.ARROWS) },
    { key: 'nanman', label: '南蛮入侵 ♣7', make: () => trickCard(C, 7, TrickCardName.BARBARIANS) },
    { key: 'wuxie', label: '无懈可击 ♣Q', make: () => trickCard(C, 12, TrickCardName.NEGATE) },
    { key: 'huosha', label: '火杀 ♥4', make: () => slashCard(H, 4, 'fire') },
    { key: 'leisha', label: '雷杀 ♠4', make: () => slashCard(S, 4, 'thunder') },
    { key: 'bingsha', label: '冰杀 ♣5', make: () => namedSlashCard(C, 5, BasicCardName.ICE_SLASH) },
    { key: 'cisha', label: '刺杀 ♥10', make: () => namedSlashCard(H, 10, BasicCardName.ASSASSINATE) },
    { key: 'shan', label: '闪 ♦4', make: () => basicCard(D, 4, BasicCardName.DODGE) },
    { key: 'tao', label: '桃 ♥3', make: () => basicCard(H, 3, BasicCardName.PEACH) },
    { key: 'jiu', label: '酒 ♦9', make: () => basicCard(D, 9, BasicCardName.WINE) },
    // 爬塔模式专属锦囊：引擎里已有牌名与结算，只能通过加牌进入共用牌堆
    { key: 'binglin', label: '兵临城下 ♠7', make: () => trickCard(S, 7, TrickCardName.BINGLIN) },
    { key: 'chuyi', label: '出其不意 ♥8', make: () => trickCard(H, 8, TrickCardName.CHUYI) },
    { key: 'shushang', label: '树上开花 ♣9', make: () => trickCard(C, 9, TrickCardName.SHUSHANG) },
    { key: 'shuiyan', label: '水淹七军 ♦8', make: () => trickCard(D, 8, TrickCardName.SHUIYAN) },
    { key: 'chenhuo', label: '趁火打劫 ♦7', make: () => trickCard(D, 7, TrickCardName.CHENHUO) },
    { key: 'tuixin', label: '推心置腹 ♥6', make: () => trickCard(H, 6, TrickCardName.TUIXIN) },
]

export interface UpgradeOption {
    /** 升级后的牌名（用于展示与日志） */
    name: string
    /** 目标牌名，写回牌堆实例时用它 */
    cardName: BasicCardName | TrickCardName
    /** 引擎是否已能结算这张升级牌 */
    supported: boolean
}

/** 升级映射（§5.5） */
export function upgradesFor(card: Card): UpgradeOption[] {
    if (card.category !== CardCategory.BASIC && card.category !== CardCategory.TRICK) return []
    if (card.name === BasicCardName.ATTACK) {
        return [
            { name: '冰杀', cardName: BasicCardName.ICE_SLASH, supported: true },
            { name: '刺杀', cardName: BasicCardName.ASSASSINATE, supported: true },
        ]
    }
    if (card.name === TrickCardName.DRAW_TWO) {
        return [{ name: '洞烛先机', cardName: TrickCardName.CANDLE, supported: true }]
    }
    if (card.name === TrickCardName.DISMANTLE || card.name === TrickCardName.STEAL) {
        return [{ name: '逐近弃远', cardName: TrickCardName.NEAR_FAR, supported: true }]
    }
    return []
}

export interface DeckOpResult {
    ok: boolean
    error?: string
}

/** 删牌：从共用牌堆移除一张指定牌（本局永久移出） */
export function removeFromDeck(deck: Card[], cardId: string): DeckOpResult {
    if (deck.length <= DECK_MIN) return { ok: false, error: `牌堆不能少于 ${DECK_MIN} 张` }
    const idx = deck.findIndex(c => c.id === cardId)
    if (idx < 0) return { ok: false, error: '牌堆里没有这张牌' }
    deck.splice(idx, 1)
    return { ok: true }
}

/** 加牌：向共用牌堆加入一张新牌（双方都可能摸到） */
export function addCardToDeck(deck: Card[], key: string): DeckOpResult {
    const entry = ADD_POOL.find(a => a.key === key)
    if (!entry) return { ok: false, error: '不在加牌牌池内' }
    deck.push(entry.make())
    return { ok: true }
}

/** 升级：把指定牌替换为升级版。花色点数保留，实例 id 换新，避免与旧引用混淆 */
export function upgradeDeckCard(deck: Card[], cardId: string, to: string): DeckOpResult {
    const idx = deck.findIndex(c => c.id === cardId)
    if (idx < 0) return { ok: false, error: '牌堆里没有这张牌' }
    const option = upgradesFor(deck[idx]).find(o => o.name === to)
    if (!option) return { ok: false, error: '这张牌没有该升级形态' }
    if (!option.supported) return { ok: false, error: `引擎尚未实现【${to}】的结算，不允许升级到它` }
    const old = deck[idx]
    deck[idx] = {
        ...old,
        id: nextId(),
        name: option.cardName,
        nature: option.cardName === BasicCardName.ICE_SLASH
            || option.cardName === BasicCardName.ASSASSINATE
            ? 'normal'
            : old.nature,
    }
    return { ok: true }
}

/** 牌堆构成统计，用于原型验收与调试输出 */
export function deckSummary(deck: Card[]): Record<string, number> {
    const out: Record<string, number> = {}
    for (const c of deck) {
        const key = String(c.name)
        out[key] = (out[key] ?? 0) + 1
    }
    return out
}
