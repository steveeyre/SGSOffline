/**
 * 塔防 P4c：商店的货位落地与购买结算（§6.2 / §6.3、设计稿 §2.3 军团卡池改造）。
 *
 * 覆盖：开店 6 货位与具体内容、同店重复进入不重抽、五类商品进卡池、金币扣减与每店限购 1 次、
 * 军团卡池删 / 升 / 加、公有牌堆删 / 升 / 加与 40 张下限、离店后再回不可重复购买、公有牌堆跨环携带。
 *
 * 真实地图只验"6 个货位 / 4 件商品"的形状；结算用一张五类齐全的合成货架，
 * 免得被"单店只有 4 件商品、未必含某一类"的随机结果卡住。
 */
import { check, finishChecks } from '../../harness'
import { BasicCardName } from 'sgsoffline-shared'
import {
    advanceStation,
    beginRingField,
    chooseBranch,
    createTdRun,
    finishRingField,
    type TdRun,
} from '../../../src/modes/TowerDefense/td-run'
import {
    buyShopGood,
    deckSizeOf,
    leaveShop,
    openShop,
    poolAddCandidates,
    shopOptions,
    shopSlotSold,
} from '../../../src/modes/TowerDefense/td-shop'
import { generateMap, makeShopStock, type TdShopItem } from '../../../src/modes/TowerDefense/td-map'
import { makeExtraHandCard } from '../../../src/modes/TowerDefense/td-cards'
import { SHOP_PRICES, TD_POOL_MIN } from '../../../src/modes/TowerDefense/td-tables'

/** 五类商品各一件 + 两个改造货位，用于逐类验结算 */
function syntheticStock(): TdShopItem[] {
    const item = (kind: TdShopItem['kind'], price: number, name: string, rarity: TdShopItem['rarity'] = 'normal'): TdShopItem =>
        ({ id: `test_${kind}`, kind, rarity, name, price, limit: 1 })
    return [
        item('skill', SHOP_PRICES.skillNormal, '技能（普通）'),
        item('tactic', SHOP_PRICES.tacticNormal, '战法（普通）'),
        item('recruit', SHOP_PRICES.recruitNormal, '招募（普通）'),
        item('equipment', SHOP_PRICES.equipmentNormal, '装备（普通）'),
        item('extraHand', SHOP_PRICES.extraHandNormal, '额外手牌（普通）'),
        item('poolMod', SHOP_PRICES.addGeneralCard, '军团卡池改造', 'fixed'),
        item('deckMod', SHOP_PRICES.addDeckCard, '公有牌堆改造', 'fixed'),
    ]
}

/** 开一个金币充足、已经进店的单局 */
function shopRun(seed: number): TdRun {
    const run = createTdRun(seed, 0)
    run.gold = 1000
    openShop(run, 'test-shop', 3, syntheticStock())
    return run
}

function slotOf(run: TdRun, kind: TdShopItem['kind']) {
    return run.shop!.slots.find(s => s.kind === kind)!
}

console.log('[开店：真实地图的 6 个货位]')
{
    const run = createTdRun(4242, 0)
    const ring = generateMap(4242).find(r => r.ring === 3)!
    const index = ring.branches[0].stations.findIndex(s => s.kind === 'shop')
    const stock = ring.branches[0].stations[index].shop!
    const shop = openShop(run, `3-0-${index}`, 3, stock)
    check('单店 6 个货位', shop.slots.length === 6, String(shop.slots.length))
    check('货位 id 与 makeShopStock 一一对应',
        shop.slots.map(s => s.id).join('|') === stock.map(i => i.id).join('|'))
    check('4 件商品 + 2 个改造货位',
        shop.slots.filter(s => s.good !== null).length === 4
        && shop.slots.filter(s => s.kind === 'poolMod' || s.kind === 'deckMod').length === 2,
        shop.slots.map(s => `${s.kind}:${s.good ? 'good' : 'null'}`).join(','))
    check('商品内容与货位类型一致',
        shop.slots.every(s => s.good === null || s.good.kind === s.kind),
        shop.slots.map(s => `${s.kind}→${s.good?.kind ?? 'null'}`).join(','))
    const skill = shop.slots.find(s => s.kind === 'skill')
    if (skill) {
        check('技能货位带技能名与原文',
            skill.good?.kind === 'skill' && skill.good.name.length > 0 && skill.good.text.length > 0,
            skill.good?.name ?? '')
    }
    check('重复进入同一家店返回同一份货架', openShop(run, `3-0-${index}`, 3, stock) === shop)
    check('已购记录初始为空', run.shopBought.length === 0)
    check('同种子同环的货架构成稳定',
        makeShopStock(4242, 3).map(i => `${i.kind}:${i.price}`).join('|')
        === makeShopStock(4242, 3).map(i => `${i.kind}:${i.price}`).join('|'))
}

console.log('[五类商品：进卡池 + 扣标价 + 每店限购 1 次]')
{
    const run = shopRun(4300)
    const expected: Record<string, string> = {
        skill: 'skill', tactic: 'tactic', recruit: 'general', equipment: 'equipment', extraHand: 'extraHand',
    }
    for (const [kind, cardKind] of Object.entries(expected)) {
        const slot = slotOf(run, kind as TdShopItem['kind'])
        const poolBefore = run.pool.length
        const goldBefore = run.gold
        const res = buyShopGood(run, { itemId: slot.id })
        const added = run.pool[run.pool.length - 1]
        check(`${kind}：买下进卡池且按标价扣钱`,
            res.ok && run.pool.length === poolBefore + 1 && added.kind === cardKind
            && run.gold === goldBefore - slot.price,
            `${res.error ?? ''} ${added.kind}/${run.gold}`)
        check(`${kind}：货位置为已购`, shopSlotSold(run, slot.id))
        check(`${kind}：不能买第二次`, !buyShopGood(run, { itemId: slot.id }).ok)
    }
    const goodsTotal = syntheticStock()
        .filter(s => ['skill', 'tactic', 'recruit', 'equipment', 'extraHand'].includes(s.kind))
        .reduce((sum, s) => sum + s.price, 0)
    check('五件合计扣款等于标价之和', run.gold === 1000 - goodsTotal, String(run.gold))
}

console.log('[金币不足 / 未开店]')
{
    const run = createTdRun(4301, 0)
    check('没进店不能买', !buyShopGood(run, { itemId: 'x' }).ok)
    openShop(run, 'test-shop', 3, syntheticStock())
    const slot = slotOf(run, 'equipment')
    const poolBefore = run.pool.length
    const res = buyShopGood(run, { itemId: slot.id })
    check('金币不足时拒绝且不改卡池',
        !res.ok && (res.error ?? '').includes('金币不足') && run.pool.length === poolBefore && run.gold === 0,
        res.error ?? '')
    check('买不到的货位不记为已购', !shopSlotSold(run, slot.id))
}

console.log('[军团卡池改造：三个动作与价目]')
{
    const run = shopRun(4310)
    const options = shopOptions(run, slotOf(run, 'poolMod').id)
    check('改造给三个动作', options.map(o => o.action).join(',') === 'remove,upgrade,add',
        options.map(o => o.action).join(','))
    check('删卡按每店首次 32', options[0].price === SHOP_PRICES.removeGeneralCardFirst, String(options[0].price))
    check('升级 65 / 加卡 55',
        options[1].price === SHOP_PRICES.upgradeGeneralCard && options[2].price === SHOP_PRICES.addGeneralCard)
    check('卡池 8 张时不能删', !options[0].enabled && options[0].targets.length === 0, options[0].reason ?? '')
    check('升级目标存在（1★ 武将 / 基础术法）', options[1].targets.length > 0, String(options[1].targets.length))
    check('加卡给三张候选', options[2].targets.length === 3, String(options[2].targets.length))
    check('加卡候选互不相同', new Set(options[2].targets.map(t => t.key)).size === 3)
}

console.log('[军团卡池改造：删卡]')
{
    const run = shopRun(4311)
    const slot = slotOf(run, 'poolMod')
    run.pool.push(makeExtraHandCard(BasicCardName.PEACH))
    const target = run.pool[run.pool.length - 1]
    const before = run.pool.length
    const options = shopOptions(run, slot.id)
    check('卡池 9 张时解锁删卡', options[0].enabled, options[0].reason ?? '')
    const goldBefore = run.gold
    const res = buyShopGood(run, { itemId: slot.id, action: 'remove', targetKey: target.id })
    check('删卡扣 32 且卡池 -1',
        res.ok && run.pool.length === before - 1 && run.gold === goldBefore - SHOP_PRICES.removeGeneralCardFirst,
        `${res.error ?? ''}/${run.pool.length}/${run.gold}`)
    check('被删的卡不在卡池里', !run.pool.some(c => c.id === target.id))
    check('删卡后货位售罄', shopSlotSold(run, slot.id))
}

console.log('[军团卡池改造：升级]')
{
    const run = shopRun(4312)
    const slot = slotOf(run, 'poolMod')
    const general = run.pool.find(c => c.kind === 'general' && c.star === 1)!
    const goldBefore = run.gold
    const res = buyShopGood(run, { itemId: slot.id, action: 'upgrade', targetKey: general.id })
    check('升星 1★→2★，费用与部署同步',
        res.ok && general.kind === 'general' && general.star === 2 && general.cost === 2 && general.deploy === 2,
        res.error ?? '')
    check('升级扣 65', run.gold === goldBefore - SHOP_PRICES.upgradeGeneralCard, String(run.gold))

    const run2 = shopRun(4313)
    const slot2 = slotOf(run2, 'poolMod')
    const spell = run2.pool.find(c => c.kind === 'spell' && c.tier === 'base')!
    const res2 = buyShopGood(run2, { itemId: slot2.id, action: 'upgrade', targetKey: spell.id })
    check('基础术法升进阶版、卡实例 id 不变',
        res2.ok && run2.pool.some(c => c.id === spell.id && c.kind === 'spell' && c.tier === 'plus'),
        res2.error ?? '')
}

console.log('[军团卡池改造：加卡三选一]')
{
    const run = shopRun(4314)
    const slot = slotOf(run, 'poolMod')
    const candidates = poolAddCandidates(run)
    const chosen = candidates[0]
    const before = run.pool.length
    const goldBefore = run.gold
    const res = buyShopGood(run, { itemId: slot.id, action: 'add', targetKey: chosen.key })
    const added = run.pool[run.pool.length - 1]
    const prefixes: Record<string, string> = { general: 'general', spell: 'spell', equip: 'equipment', extra: 'extraHand' }
    const wantKind = prefixes[chosen.key.split(':')[0]]
    check('加卡进池且卡种与候选一致',
        res.ok && run.pool.length === before + 1 && added.kind === wantKind,
        `${res.error ?? ''} ${added.kind}`)
    check('加卡扣 55', run.gold === goldBefore - SHOP_PRICES.addGeneralCard, String(run.gold))
    check('候选固定（再次预览同序）',
        poolAddCandidates(run).map(c => c.key).join('|') === candidates.map(c => c.key).join('|'))

    const run2 = shopRun(4315)
    const slot2 = slotOf(run2, 'poolMod')
    const bad = buyShopGood(run2, { itemId: slot2.id, action: 'add', targetKey: 'general:no_such_general' })
    check('不在候选里的键被拒且货位未售出', !bad.ok && !shopSlotSold(run2, slot2.id), bad.error ?? '')
}

console.log('[公有牌堆改造：三个动作与价目]')
{
    const run = shopRun(4320)
    const options = shopOptions(run, slotOf(run, 'deckMod').id)
    check('公有牌堆改造也给三个动作', options.map(o => o.action).join(',') === 'remove,upgrade,add')
    check('删牌按每店首次 48', options[0].price === SHOP_PRICES.removeDeckCardFirst, String(options[0].price))
    check('升级 90', options[1].price === SHOP_PRICES.upgradeDeckCard, String(options[1].price))
    check('初始公有牌堆 52 张', deckSizeOf(run) === 52, String(deckSizeOf(run)))
    check('加牌池候选都带价格（普通 / 升级牌）',
        options[2].targets.every(t => t.price === SHOP_PRICES.addDeckCard || t.price === SHOP_PRICES.addDeckCardUpgraded),
        options[2].targets.map(t => `${t.key}:${t.price}`).join(','))
    check('冰杀按升级牌 90 定价',
        options[2].targets.find(t => t.key === 'bingsha')?.price === SHOP_PRICES.addDeckCardUpgraded)
    check('升级候选里至少有一张杀（可升冰杀 / 刺杀）',
        options[1].targets.some(t => t.label.includes('冰杀')), String(options[1].targets.length))
}

console.log('[公有牌堆改造：删牌]')
{
    const run = shopRun(4321)
    const slot = slotOf(run, 'deckMod')
    const options = shopOptions(run, slot.id)
    const goldBefore = run.gold
    const target = options[0].targets[0]
    const res = buyShopGood(run, { itemId: slot.id, action: 'remove', targetKey: target.key })
    check('删牌扣 48 且牌堆 -1',
        res.ok && deckSizeOf(run) === 51 && run.gold === goldBefore - SHOP_PRICES.removeDeckCardFirst,
        `${res.error ?? ''}/${deckSizeOf(run)}/${run.gold}`)
    check('被删的牌不在公有牌堆里', !run.publicDeck.some(c => c.id === target.key))
}

console.log('[公有牌堆改造：加牌与升级]')
{
    const run = shopRun(4322)
    const slot = slotOf(run, 'deckMod')
    const goldBefore = run.gold
    const res = buyShopGood(run, { itemId: slot.id, action: 'add', targetKey: 'bingsha' })
    check('加冰杀按 90 扣钱、牌堆 +1',
        res.ok && deckSizeOf(run) === 53 && run.gold === goldBefore - SHOP_PRICES.addDeckCardUpgraded,
        `${res.error ?? ''}/${deckSizeOf(run)}/${run.gold}`)
    check('冰杀真的进了公有牌堆', run.publicDeck.some(c => c.name === BasicCardName.ICE_SLASH))

    const run2 = shopRun(4323)
    const slot2 = slotOf(run2, 'deckMod')
    const upgrade = shopOptions(run2, slot2.id)[1]
    const target = upgrade.targets.find(t => t.label.includes('冰杀'))!
    const res2 = buyShopGood(run2, { itemId: slot2.id, action: 'upgrade', targetKey: target.key })
    check('升级把杀换成冰杀、张数不变',
        res2.ok && deckSizeOf(run2) === 52 && run2.publicDeck.some(c => c.name === BasicCardName.ICE_SLASH),
        res2.error ?? '')
    check('升级扣 90', run2.gold === 1000 - SHOP_PRICES.upgradeDeckCard, String(run2.gold))
}

console.log('[公有牌堆 40 张下限]')
{
    const run = shopRun(4330)
    const slot = slotOf(run, 'deckMod')
    run.publicDeck = run.publicDeck.slice(0, 40)
    const options = shopOptions(run, slot.id)
    check('40 张时不能再删', !options[0].enabled && options[0].targets.length === 0, options[0].reason ?? '')
    check('40 张时仍可加牌', options[2].enabled)
}

console.log('[离店再回：不能重复购买]')
{
    const run = shopRun(4340)
    const slot = slotOf(run, 'equipment')
    buyShopGood(run, { itemId: slot.id })
    leaveShop(run)
    check('离店后没有开着的商店', run.shop === null)
    openShop(run, 'test-shop', 3, syntheticStock())
    check('再进同一家店：已购货位仍售罄且买不了',
        shopSlotSold(run, slot.id) && !buyShopGood(run, { itemId: slot.id }).ok)
}

console.log('[公有牌堆跨环携带]')
{
    const run = shopRun(4350)
    const slot = slotOf(run, 'deckMod')
    buyShopGood(run, { itemId: slot.id, action: 'add', targetKey: 'tao' })
    const deckAfterShop = deckSizeOf(run)
    chooseBranch(run, 0)
    advanceStation(run)
    advanceStation(run)
    const field = beginRingField(run)
    check('战场带进了改造后的公有牌堆', field.publicDeck.length === deckAfterShop, String(field.publicDeck.length))
    field.publicDeck.push(...field.publicDeck.slice(0, 2))
    field.phase = 'cleared'
    finishRingField(run, field)
    check('收环把公有牌堆写回单局', deckSizeOf(run) === deckAfterShop + 2, String(deckSizeOf(run)))
    check('下一环沿用同一份公有牌堆', run.publicDeck === field.publicDeck)
}

console.log('[常量口径]')
{
    check('军团卡池下限是 8', TD_POOL_MIN === 8)
    check('军团删卡首次价低于常规价', SHOP_PRICES.removeGeneralCardFirst < SHOP_PRICES.removeGeneralCard)
    check('公有删牌首次价低于常规价', SHOP_PRICES.removeDeckCardFirst < SHOP_PRICES.removeDeckCard)
}

finishChecks('塔防商店')
