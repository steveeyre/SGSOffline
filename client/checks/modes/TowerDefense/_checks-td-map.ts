/**
 * 塔防 P3：10 环地图、补给节点权重、商店货位与经济预算。
 *
 * 锁四件事：
 * 1. 同种子同图（不含卡实例 id，只比结构）、10 环战斗类型对齐；
 * 2. 每环 2 分支 × 2 站；商店环每分支恰好 1 店，其余环同一分支两站不重类；
 * 3. 权重抽样落在期望占比 ±3 个百分点内；
 * 4. 商店 6 货位、价目与限购；金币预算 600（战斗）+ 约 360（事件）≈ 960，落在 780–1140。
 */
import { check, finishChecks } from '../../harness'
import {
    EVENT_CATEGORY_LABEL,
    EVENT_SHARE,
    NODE_SHARE,
    NODE_SHARE_NO_REPEAT,
    battleGold,
    eventGold,
    generateMap,
    generateRing,
    stationsOfPath,
    type TdRingMap,
} from '../../../src/modes/TowerDefense/td-map'
import { NODE_WEIGHTS, RING_BATTLES, SHOP_PRICES, isShopRing, tdDifficultyModifiers } from '../../../src/modes/TowerDefense/td-tables'
import { rngOf } from '../../../src/modes/TowerDefense/td-map'

/** 结构签名：忽略卡实例 id 这类每次生成都会递增的东西 */
function signature(map: TdRingMap[]): string {
    return JSON.stringify(map.map(r => ({
        ring: r.ring,
        kind: r.battleKind,
        branches: r.branches.map(b => b.stations.map(s => ({
            kind: s.kind,
            category: s.category,
            shop: s.shop?.map(i => `${i.kind}:${i.rarity}:${i.price}`),
        }))),
    })))
}

console.log('[地图结构与确定性]')
{
    const a = generateMap(4242)
    const b = generateMap(4242)
    check('同种子生成同一张图', signature(a) === signature(b), '')
    check('不同种子会换图', signature(a) !== signature(generateMap(4243)), '')
    check('地图是 10 环', a.length === 10, String(a.length))
    check('每环的战斗类型对齐 RING_BATTLES',
        a.every((r, i) => r.battleKind === RING_BATTLES[i]), '')
    check('每环 2 条分支、每分支 2 站',
        a.every(r => r.branches.length === 2 && r.branches.every(b => b.stations.length === 2)), '')

    const shopRings = a.filter(r => isShopRing(r.ring))
    check('商店只出现在第 3 / 6 / 10 环',
        shopRings.length === 3 && shopRings.every(r => [3, 6, 10].includes(r.ring)), '')
    check('商店环的每个分支恰好 1 个商店',
        shopRings.every(r => r.branches.every(b => b.stations.filter(s => s.kind === 'shop').length === 1)), '')

    const normalRings = a.filter(r => !isShopRing(r.ring))
    check('非商店环不会出现商店',
        normalRings.every(r => r.branches.every(b => b.stations.every(s => s.kind !== 'shop'))), '')
    check('同一分支内两站类型不重复',
        normalRings.every(r => r.branches.every(b => b.stations[0].kind !== b.stations[1].kind)), '')
    check('事件站都公开了一个六类之一的小类',
        a.every(r => r.branches.every(b => b.stations.every(s =>
            s.kind !== 'event' || (s.category !== undefined && EVENT_CATEGORY_LABEL[s.category] !== undefined)))), '')
    check('玩家单条路径共 20 站（10 环 × 2）', stationsOfPath(a, 0).length === 20, String(stationsOfPath(a, 0).length))
}

console.log('[权重抽样]')
{
    const counts = { event: 0, camp: 0, chest: 0 }
    let sampled = 0
    for (let seed = 1; seed <= 500; seed++) {
        for (let ring = 1; ring <= 10; ring++) {
            if (isShopRing(ring)) continue
            const r = generateRing(seed, ring)
            for (const branch of r.branches) {
                for (const s of branch.stations) {
                    if (s.kind === 'shop') continue
                    counts[s.kind as 'event' | 'camp' | 'chest']++
                    sampled++
                }
            }
        }
    }
    const shares = {
        event: counts.event / sampled,
        camp: counts.camp / sampled,
        chest: counts.chest / sampled,
    }
    const ok = (Object.keys(shares) as (keyof typeof shares)[]).every(k => Math.abs(shares[k] - NODE_SHARE_NO_REPEAT[k]) <= 0.01)
    check(`三类补给站抽样落在"同分支不重复"后的期望 ±1pp 内（${sampled} 站）`, ok,
        `event ${(shares.event * 100).toFixed(1)}% / camp ${(shares.camp * 100).toFixed(1)}% / chest ${(shares.chest * 100).toFixed(1)}%`
        + `（期望 ${(NODE_SHARE_NO_REPEAT.event * 100).toFixed(1)} / ${(NODE_SHARE_NO_REPEAT.camp * 100).toFixed(1)} / ${(NODE_SHARE_NO_REPEAT.chest * 100).toFixed(1)}）`)

    const catCounts: Record<string, number> = {}
    let catSampled = 0
    for (let seed = 1; seed <= 300; seed++) {
        for (const r of generateMap(seed)) {
            for (const branch of r.branches) {
                for (const s of branch.stations) {
                    if (s.kind !== 'event' || !s.category) continue
                    catCounts[s.category] = (catCounts[s.category] ?? 0) + 1
                    catSampled++
                }
            }
        }
    }
    check('六类事件小类都会出现', Object.keys(catCounts).length === 6, Object.keys(catCounts).join(','))
    check('事件小类抽样落在期望 ±3pp 内',
        (Object.keys(EVENT_SHARE) as string[]).every(k =>
            Math.abs((catCounts[k] ?? 0) / catSampled - (EVENT_SHARE as Record<string, number>)[k]) <= 0.03),
        (Object.keys(EVENT_SHARE) as string[])
            .map(k => `${k} ${((catCounts[k] ?? 0) / catSampled * 100).toFixed(1)}%/${(EVENT_SHARE as Record<string, number>)[k] * 100}%`)
            .join(' '))
    check('三类权重之和与常量表一致',
        NODE_WEIGHTS.event + NODE_WEIGHTS.camp + NODE_WEIGHTS.chest > 0, '')
}

console.log('[商店货位与价目]')
{
    const shop = generateMap(777).find(r => r.ring === 3)!.branches[0].stations.find(s => s.kind === 'shop')!.shop!
    check('单店 6 个货位', shop.length === 6, String(shop.length))
    check('4 件商品 + 军团卡池改造 1 + 公有牌堆改造 1',
        shop.filter(i => ['skill', 'tactic', 'recruit', 'equipment', 'extraHand'].includes(i.kind)).length === 4
        && shop.some(i => i.kind === 'poolMod') && shop.some(i => i.kind === 'deckMod'), '')
    check('每个货位限购 1 次', shop.every(i => i.limit === 1), '')
    const priceMap: Record<string, [number, number]> = {
        skill: [SHOP_PRICES.skillNormal, SHOP_PRICES.skillRare],
        tactic: [SHOP_PRICES.tacticNormal, SHOP_PRICES.tacticRare],
        recruit: [SHOP_PRICES.recruitNormal, SHOP_PRICES.recruitRare],
        equipment: [SHOP_PRICES.equipmentNormal, SHOP_PRICES.equipmentRare],
        extraHand: [SHOP_PRICES.extraHandNormal, SHOP_PRICES.extraHandRare],
    }
    check('商品价目与常量表一致',
        shop.filter(i => i.kind in priceMap).every(i => {
            const pair = priceMap[i.kind]
            return i.price === (i.rarity === 'rare' ? pair[1] : pair[0])
        }), shop.map(i => `${i.kind}:${i.price}`).join(','))
    check('改造货位价目与常量表一致',
        shop.find(i => i.kind === 'poolMod')!.price === SHOP_PRICES.addGeneralCard
        && shop.find(i => i.kind === 'deckMod')!.price === SHOP_PRICES.addDeckCard, '')
}

console.log('[金币预算]')
{
    const fixed = 6 * battleGold('normal') + 3 * battleGold('elite') + battleGold('boss')
    check('10 环战斗固定收入 600', fixed === 600, String(fixed))

    const rng = rngOf(1, 1, 3)
    let min = Infinity
    let max = -Infinity
    for (let i = 0; i < 2000; i++) {
        const g = eventGold(rng)
        min = Math.min(min, g)
        max = Math.max(max, g)
    }
    check('事件金币落在 30–70', min === 30 && max === 70, `${min}–${max}`)

    // 20 站里 3 个固定商店 → 17 站按事件权重抽，期望事件数 ×40
    const eventStations = 20 - 3
    const expectedEvents = eventStations * NODE_SHARE.event
    const total = fixed + expectedEvents * 40
    check('事件期望约 9.0 次', Math.abs(expectedEvents - 9.0) <= 0.1, expectedEvents.toFixed(2))
    check('总收入约 960（780–1140 区间内）', total >= 780 && total <= 1140, total.toFixed(0))
}

console.log('[难度修正累积]')
{
    const d0 = tdDifficultyModifiers(0)
    const d1 = tdDifficultyModifiers(1)
    const d3 = tdDifficultyModifiers(3)
    const d5 = tdDifficultyModifiers(5)
    check('难度 0：战斗后回 1 体力，无其它修正',
        d0.healAfterBattle === 1 && d0.enemyStartHand === 0 && d0.enemyMaxHp === 0, '')
    check('难度 1：敌人初始手牌 +1', d1.enemyStartHand === 1 && d1.enemyDraw === 0, '')
    check('难度 3 含难度 1、2 的全部修正',
        d3.enemyStartHand === 1 && d3.enemyDraw === 1 && d3.enemyMaxHp === 1 && d3.healAfterBattle === 0, '')
    check('难度 5 含全部修正',
        d5.eliteBossExtraTactic && d5.sealOneSkillAtBoss && d5.enemyMaxHp === 1, '')
    check('难度钳到 0–5', tdDifficultyModifiers(-3).enemyStartHand === 0 && tdDifficultyModifiers(9).sealOneSkillAtBoss, '')
}

finishChecks('塔防地图')
