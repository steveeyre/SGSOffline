/**
 * 塔防模式：商店（设计稿 §6.2 货位 / §6.3 价格 / §2.3 军团卡池改造）。
 *
 * 货位构成与五类商品的标价来自 `td-map.makeShopStock`；本文件只负责两件事：
 * 1. 开店时把每个货位落到**具体内容**（哪张技能 / 哪个战法 / 哪名武将 / 哪件装备 / 哪张额外手牌），
 *    以及两个改造货位的可选项与各自价格；
 * 2. 购买结算：限购、扣金币、进军团卡池，或改公有牌堆（沿用爬塔 §5.5–§5.6）。
 *
 * 军团卡池改造复用 `td-pool` 的删卡 / 升星 / 术法升级 / 加卡（它们只要求"卡池 + 日志"宿主）；
 * 公有牌堆改造复用 `roguelike-cards` 的删牌 / 升级 / 加牌，40 张下限只约束公有牌堆。
 */
import {
    BasicCardName,
    EquipSlot,
    EquipmentCardName,
    TrickCardName,
} from 'sgsoffline-shared'
import { cardFullName } from '../../engine/card-utils'
import { getGeneralById } from '../../engine/generals'
import {
    ADD_POOL,
    DECK_MIN,
    addCardToDeck,
    removeFromDeck,
    upgradeDeckCard,
    upgradesFor,
} from '../Roguelike/roguelike-cards'
import { normalRecruitPoolIds, rareRecruitPoolIds } from '../Roguelike/roguelike-run'
import {
    TD_BASE_SPELLS,
    TD_EQUIPMENT_POOL,
    TD_EXTRA_HAND_POOL,
    copyCardInstance,
    equipmentLabel,
    extraHandLabel,
    makeEquipmentCard,
    makeExtraHandCard,
    makeGeneralCard,
    makeSkillCard,
    makeTacticCard,
    skillChoices,
    tacticChoices,
} from './td-cards'
import { rngOf, type TdShopItem, type TdShopKind } from './td-map'
import { addCard, removeCard, upgradeGeneralCard, upgradeSpellCard } from './td-pool'
import { SHOP_PRICES, TD_POOL_MIN } from './td-tables'
import type { TdCard } from './td-types'
import type { TdRun } from './td-run'

// ── 数据结构 ────────────────────────────────────────────

/** 买下后直接进军团卡池的那一类货位，落到具体内容 */
export type TdShopGood =
    | { kind: 'skill'; generalId: string; skillId: string; name: string; text: string }
    | { kind: 'tactic'; tacticKey: string; name: string; text: string }
    | { kind: 'recruit'; generalId: string; name: string }
    | { kind: 'equipment'; equipment: EquipmentCardName; slot: EquipSlot.WEAPON | EquipSlot.ARMOR; name: string }
    | { kind: 'extraHand'; cardName: BasicCardName | TrickCardName; name: string }

/** 一个货位：改造类（poolMod / deckMod）的 `good` 为 null，购买时要再选动作与目标 */
export interface TdShopSlot {
    /** 货位 id，来自 `makeShopStock`，全局唯一，也是"限购 1 次"的键 */
    id: string
    kind: TdShopKind
    rarity: 'normal' | 'rare' | 'fixed'
    /** 货位标题，如「技能（普通）」 */
    name: string
    /** 标价；改造类只是展示用的起步价，实际按动作算 */
    price: number
    good: TdShopGood | null
}

export interface TdShop {
    /** `${环}-${分支}-${站序}`：同一个店重复进入时 key 不变 */
    key: string
    ring: number
    slots: TdShopSlot[]
}

export interface TdShopTarget {
    /** 购买时回传的键 */
    key: string
    label: string
    /** 效果说明（术法 / 装备 / 额外手牌等），展示在目标按钮下方 */
    text?: string
    /** 公有牌堆加牌按牌价区分普通 / 升级牌 */
    price?: number
}

/** 改造货位的一个可点动作；`targets` 为空且 `enabled` 说明没得选 */
export interface TdShopOption {
    action: 'remove' | 'upgrade' | 'add'
    label: string
    price: number
    enabled: boolean
    reason?: string
    targets: TdShopTarget[]
}

/** 军团卡池加卡的候选：`make` 只在真正买下时才调用，避免预览时生成卡实例 */
export interface TdPoolAddCandidate {
    key: string
    label: string
    /** 卡牌效果说明（随候选一起展示） */
    text?: string
    make: () => TdCard | null
}

/** 公有牌堆加牌里的"升级牌"：沿用爬塔 §5.6 的两张升级形态杀 */
const DECK_ADD_UPGRADED_KEYS = new Set(['bingsha', 'cisha'])

// ── 开店 ────────────────────────────────────────────────

export function shopKeyOf(ring: number, branch: number | null, stationIndex: number): string {
    return `${ring}-${branch ?? 'x'}-${stationIndex}`
}

/** 每个货位 / 每个候选的随机盐：同一个店重复进入得到同一批内容 */
function saltOf(key: string, index: number): number {
    let h = 7
    for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0
    return (h % 500) * 10 + index + 100
}

function pickOne<T>(list: readonly T[], rng: () => number): T | null {
    if (list.length === 0) return null
    return list[Math.floor(rng() * list.length)] ?? null
}

function shuffledWith<T>(list: readonly T[], rng: () => number): T[] {
    const out = [...list]
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1))
        ;[out[i], out[j]] = [out[j], out[i]]
    }
    return out
}

/** 把货位落到具体内容；两个改造货位返回 null */
function goodOf(run: TdRun, key: string, ring: number, index: number, item: TdShopItem): TdShopGood | null {
    const rng = rngOf(run.seed, ring, saltOf(key, index))
    const rare = item.rarity === 'rare'
    switch (item.kind) {
        case 'skill': {
            const all = skillChoices()
            const want = rare ? 'rare' : 'common'
            const matched = all.filter(c => c.rarity === want)
            const pick = pickOne(matched.length > 0 ? matched : all, rng)
            if (!pick) return null
            const skill = getGeneralById(pick.generalId)?.skills.find(s => s.id === pick.skillId)
            return {
                kind: 'skill', generalId: pick.generalId, skillId: pick.skillId,
                name: skill?.name ?? pick.skillId, text: skill?.description ?? '',
            }
        }
        case 'tactic': {
            const all = tacticChoices()
            const matched = all.filter(t => (t.rarity === 'rare') === rare)
            const pick = pickOne(matched.length > 0 ? matched : all, rng)
            return pick ? { kind: 'tactic', tacticKey: pick.key, name: pick.name, text: pick.text } : null
        }
        case 'recruit': {
            const id = pickOne(rare ? rareRecruitPoolIds() : normalRecruitPoolIds(), rng)
            return id ? { kind: 'recruit', generalId: id, name: getGeneralById(id)?.name ?? id } : null
        }
        case 'equipment': {
            const entry = pickOne(TD_EQUIPMENT_POOL, rng)
            return entry
                ? { kind: 'equipment', equipment: entry.name, slot: entry.slot, name: equipmentLabel(entry.name) }
                : null
        }
        case 'extraHand': {
            const name = pickOne(TD_EXTRA_HAND_POOL, rng)
            return name ? { kind: 'extraHand', cardName: name, name: extraHandLabel(name) } : null
        }
        default:
            return null
    }
}

/**
 * 打开商店：把 `makeShopStock` 的 6 个货位落成当期状态，写进 `run.shop`。
 *
 * 同一个 key 重复进入直接返回已开的店，内容与已购记录都不重抽。
 */
export function openShop(run: TdRun, key: string, ring: number, stock: TdShopItem[]): TdShop {
    if (run.shop?.key === key) return run.shop
    const slots: TdShopSlot[] = stock.map((item, i) => ({
        id: item.id,
        kind: item.kind,
        rarity: item.rarity,
        name: item.name,
        price: item.price,
        good: goodOf(run, key, ring, i, item),
    }))
    run.shop = { key, ring, slots }
    run.log.push(`进入第 ${ring} 环商店：${slots.length} 个货位`)
    return run.shop
}

/** 离开商店：只负责关店，推进站点由页面调用 `advanceStation` */
export function leaveShop(run: TdRun): void {
    run.shop = null
}

/** 当前店里是否已买过这个货位 */
export function shopSlotSold(run: TdRun, itemId: string): boolean {
    return run.shopBought.includes(itemId)
}

// ── 改造货位的可选项 ────────────────────────────────────

/**
 * 军团卡池加卡的候选（三选一）。
 *
 * 只从"非技能"的军团卡里取：技能与战法各有专门产出渠道（宝箱 / 商店货位），
 * 从这里加进去会绕开它们的获取规则。候选按店 key 派生，预览与购买同一批。
 */
export function poolAddCandidates(run: TdRun): TdPoolAddCandidate[] {
    const shopKey = run.shop?.key ?? shopKeyOf(run.ring, run.branch, run.stationIndex)
    const universe: TdPoolAddCandidate[] = [
        ...normalRecruitPoolIds().map(id => ({
            key: `general:${id}`,
            label: `1★ 武将 ${getGeneralById(id)?.name ?? id}`,
            make: () => makeGeneralCard(id, 1),
        })),
        ...TD_BASE_SPELLS.map(spell => ({
            key: `spell:${spell.family}`,
            label: `术法 ${spell.name}`,
            text: spell.text,
            make: () => copyCardInstance(spell),
        })),
        ...TD_EQUIPMENT_POOL.map(entry => ({
            key: `equip:${entry.name}`,
            label: `装备 ${equipmentLabel(entry.name)}`,
            text: entry.slot === EquipSlot.WEAPON
                ? '武器牌：购得后进入军团卡池，部署阶段 1 费挂到一名我方武将装备区'
                : '防具牌：购得后进入军团卡池，部署阶段 1 费挂到一名我方武将装备区',
            make: () => makeEquipmentCard(entry),
        })),
        ...TD_EXTRA_HAND_POOL.map(name => ({
            key: `extra:${name}`,
            label: `额外手牌 ${extraHandLabel(name)}`,
            text: '购得后进入军团卡池，部署阶段 1 费交给一名我方武将作为临时手牌',
            make: () => makeExtraHandCard(name),
        })),
    ]
    const rng = rngOf(run.seed, run.ring, saltOf(shopKey, 90))
    return shuffledWith(universe, rng).slice(0, 3)
}

function cardKindLabel(card: TdCard): string {
    switch (card.kind) {
        case 'general': return '武将'
        case 'spell': return '术法'
        case 'tactic': return '战法'
        case 'skill': return '技能'
        case 'equipment': return '装备'
        default: return '额外手牌'
    }
}

function poolOptions(run: TdRun): TdShopOption[] {
    // 每店只有一个改造货位、限购 1 次，所以删卡按"每店首次"定价
    const canRemove = run.pool.length > TD_POOL_MIN
    const remove: TdShopOption = {
        action: 'remove',
        label: `删一张军团卡（${run.pool.length} 张）`,
        price: SHOP_PRICES.removeGeneralCardFirst,
        enabled: canRemove,
        reason: canRemove ? undefined : `卡池已到 ${TD_POOL_MIN} 张下限`,
        targets: canRemove
            ? run.pool.map(card => ({ key: card.id, label: `${cardKindLabel(card)}「${card.name}」` }))
            : [],
    }

    const upgradable = run.pool.filter(card =>
        (card.kind === 'general' && card.star < 3) || (card.kind === 'spell' && card.tier === 'base'))
    const upgrade: TdShopOption = {
        action: 'upgrade',
        label: '升级一张军团卡',
        price: SHOP_PRICES.upgradeGeneralCard,
        enabled: upgradable.length > 0,
        reason: upgradable.length > 0 ? undefined : '卡池里没有可升级的卡',
        targets: upgradable.map(card => ({
            key: card.id,
            label: card.kind === 'general'
                ? `武将「${card.name}」${card.star}★ → ${card.star + 1}★`
                : `术法「${card.name}」→ 进阶版`,
        })),
    }

    const candidates = poolAddCandidates(run)
    const add: TdShopOption = {
        action: 'add',
        label: '加一张军团卡（三选一）',
        price: SHOP_PRICES.addGeneralCard,
        enabled: candidates.length > 0,
        reason: candidates.length > 0 ? undefined : '没有可加的卡',
        targets: candidates.map(c => ({ key: c.key, label: c.label, text: c.text })),
    }
    return [remove, upgrade, add]
}

function deckOptions(run: TdRun): TdShopOption[] {
    // 同上：每店只有一次删牌机会，按"每店首次"定价
    const canRemove = run.publicDeck.length > DECK_MIN
    const remove: TdShopOption = {
        action: 'remove',
        label: `删一张公有牌（${run.publicDeck.length} 张）`,
        price: SHOP_PRICES.removeDeckCardFirst,
        enabled: canRemove,
        reason: canRemove ? undefined : `牌堆已到 ${DECK_MIN} 张下限`,
        targets: canRemove
            ? run.publicDeck.map(card => ({ key: card.id, label: cardFullName(card) }))
            : [],
    }

    const upgradeTargets: TdShopTarget[] = []
    for (const card of run.publicDeck) {
        for (const option of upgradesFor(card)) {
            upgradeTargets.push({
                key: `${card.id}::${option.name}`,
                label: `${cardFullName(card)} → ${option.name}`,
            })
        }
    }
    const upgrade: TdShopOption = {
        action: 'upgrade',
        label: '升级一张公有牌',
        price: SHOP_PRICES.upgradeDeckCard,
        enabled: upgradeTargets.length > 0,
        reason: upgradeTargets.length > 0 ? undefined : '牌堆里没有可升级的牌',
        targets: upgradeTargets,
    }

    const add: TdShopOption = {
        action: 'add',
        label: '加一张公有牌',
        price: SHOP_PRICES.addDeckCard,
        enabled: true,
        targets: ADD_POOL.map(entry => ({
            key: entry.key,
            label: entry.label,
            price: DECK_ADD_UPGRADED_KEYS.has(entry.key) ? SHOP_PRICES.addDeckCardUpgraded : SHOP_PRICES.addDeckCard,
        })),
    }
    return [remove, upgrade, add]
}

/** 某个货位能点的动作；五类商品返回空表（在货位上直接"购买"） */
export function shopOptions(run: TdRun, itemId: string): TdShopOption[] {
    const slot = run.shop?.slots.find(s => s.id === itemId)
    if (!slot) return []
    if (slot.kind === 'poolMod') return poolOptions(run)
    if (slot.kind === 'deckMod') return deckOptions(run)
    return []
}

// ── 购买 ────────────────────────────────────────────────

export interface TdShopBuyRequest {
    itemId: string
    /** 改造货位必填 */
    action?: 'remove' | 'upgrade' | 'add'
    /** 改造货位必填：删 / 升级传卡 id（公有牌堆升级传 `cardId::目标牌名`），加卡传候选键 */
    targetKey?: string
}

export interface TdShopBuyResult {
    ok: boolean
    error?: string
    /** 实际扣掉的金币 */
    spent?: number
    detail?: string
}

function buildGood(run: TdRun, good: TdShopGood): { card: TdCard | null; label: string } {
    switch (good.kind) {
        case 'skill':
            return { card: makeSkillCard(good.generalId, good.skillId), label: `技能「${good.name}」` }
        case 'tactic':
            return { card: makeTacticCard(good.tacticKey), label: `战法「${good.name}」` }
        case 'recruit':
            return { card: makeGeneralCard(good.generalId, 1), label: `武将「${good.name}」` }
        case 'equipment':
            return { card: makeEquipmentCard({ name: good.equipment, slot: good.slot }), label: `装备「${good.name}」` }
        case 'extraHand':
            return { card: makeExtraHandCard(good.cardName), label: `额外手牌「${good.name}」` }
    }
}

function applyGood(run: TdRun, good: TdShopGood): TdShopBuyResult {
    const { card, label } = buildGood(run, good)
    if (!card) return { ok: false, error: `构造${label}失败` }
    addCard(run, card)
    return { ok: true, detail: `获得${label}` }
}

function applyPoolMod(run: TdRun, action: 'remove' | 'upgrade' | 'add', targetKey: string): TdShopBuyResult {
    if (action === 'remove') {
        const res = removeCard(run, targetKey)
        return res.ok ? { ok: true, detail: '军团卡池删卡' } : { ok: false, error: res.error }
    }
    if (action === 'upgrade') {
        const card = run.pool.find(c => c.id === targetKey)
        if (!card) return { ok: false, error: '目标不在卡池里' }
        const res = card.kind === 'spell' ? upgradeSpellCard(run, targetKey) : upgradeGeneralCard(run, targetKey)
        return res.ok ? { ok: true, detail: '军团卡升级' } : { ok: false, error: res.error }
    }
    const candidate = poolAddCandidates(run).find(c => c.key === targetKey)
    if (!candidate) return { ok: false, error: '这张卡不在本次三选一里' }
    const card = candidate.make()
    if (!card) return { ok: false, error: '加卡构造失败' }
    addCard(run, card)
    return { ok: true, detail: `军团卡池加入「${card.name}」` }
}

function applyDeckMod(run: TdRun, action: 'remove' | 'upgrade' | 'add', targetKey: string): TdShopBuyResult {
    if (action === 'remove') {
        const res = removeFromDeck(run.publicDeck, targetKey)
        return res.ok ? { ok: true, detail: '公有牌堆删牌' } : { ok: false, error: res.error }
    }
    if (action === 'upgrade') {
        const [cardId, to] = targetKey.split('::')
        const res = upgradeDeckCard(run.publicDeck, cardId, to)
        return res.ok ? { ok: true, detail: `公有牌堆升级为「${to}」` } : { ok: false, error: res.error }
    }
    const entry = ADD_POOL.find(a => a.key === targetKey)
    if (!entry) return { ok: false, error: '这张牌不在加牌牌池里' }
    const res = addCardToDeck(run.publicDeck, targetKey)
    return res.ok ? { ok: true, detail: `公有牌堆加入「${entry.label}」` } : { ok: false, error: res.error }
}

/**
 * 买一件：先校验货位 / 限购 / 金币，再落效果，最后扣钱并记账。
 *
 * 效果失败时不扣金币（删卡、升级、加卡都是先校验后改状态，不会留下半成品）。
 * 五类商品不需要 `action`；两个改造货位必须给 `action` 与 `targetKey`。
 */
export function buyShopGood(run: TdRun, req: TdShopBuyRequest): TdShopBuyResult {
    const shop = run.shop
    if (!shop) return { ok: false, error: '还没进商店' }
    const slot = shop.slots.find(s => s.id === req.itemId)
    if (!slot) return { ok: false, error: '商店没有这个货位' }
    if (run.shopBought.includes(slot.id)) return { ok: false, error: '本店这个货位已经买过了' }

    let price = slot.price
    let apply: () => TdShopBuyResult

    if (slot.good) {
        apply = () => applyGood(run, slot.good as TdShopGood)
    } else if (slot.kind === 'poolMod') {
        if (!req.action) return { ok: false, error: '请选择删卡 / 升级 / 加卡' }
        const option = poolOptions(run).find(o => o.action === req.action)
        if (!option) return { ok: false, error: '这个动作不可用' }
        if (!option.enabled) return { ok: false, error: option.reason ?? '这个动作当前不可用' }
        if (!req.targetKey) return { ok: false, error: '请选择要处理的目标' }
        price = option.price
        apply = () => applyPoolMod(run, req.action as 'remove' | 'upgrade' | 'add', req.targetKey as string)
    } else if (slot.kind === 'deckMod') {
        if (!req.action) return { ok: false, error: '请选择删牌 / 升级 / 加牌' }
        const option = deckOptions(run).find(o => o.action === req.action)
        if (!option) return { ok: false, error: '这个动作不可用' }
        if (!option.enabled) return { ok: false, error: option.reason ?? '这个动作当前不可用' }
        if (!req.targetKey) return { ok: false, error: '请选择要处理的目标' }
        const target = option.targets.find(t => t.key === req.targetKey)
        if (!target) return { ok: false, error: '目标不在可选项里' }
        price = option.action === 'add' ? (target.price ?? option.price) : option.price
        apply = () => applyDeckMod(run, req.action as 'remove' | 'upgrade' | 'add', req.targetKey as string)
    } else {
        return { ok: false, error: '这个货位没有结算' }
    }

    if (run.gold < price) return { ok: false, error: `金币不足（需要 ${price}，现有 ${run.gold}）` }

    const res = apply()
    if (!res.ok) return res

    run.gold -= price
    run.shopBought.push(slot.id)
    run.log.push(`商店：${slot.name} -${price} 金币${res.detail ? `，${res.detail}` : ''}`)
    return { ok: true, spent: price, detail: res.detail }
}

/** 供检查与自对弈：某店 6 个货位当前是否都买过了 */
export function shopAllSold(run: TdRun): boolean {
    if (!run.shop) return false
    return run.shop.slots.every(slot => run.shopBought.includes(slot.id))
}

/** 公有牌堆当前张数，检查与日志用 */
export function deckSizeOf(run: TdRun): number {
    return run.publicDeck.length
}
