/**
 * 爬塔（Roguelike）规则检查：地图结构、牌堆改造、难度与战法、旧档补字段。
 *
 * 这一层主要锁纯数据规则：地图的固定层/相邻禁重复/连通性、牌堆 52 张与删牌下限、
 * 难度修正单调、战法落到建局参数、存档迁移。另有「大回合轮转」一节，
 * 按交互局的驱动方式跑一场最小战斗，锁住「大回合边界不能停下来等人选行动单元」。
 * 战斗内结算仍靠 `_selfplay-roguelike.ts` 跑对局兜。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, ResponseType, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { check, finishChecks } from '../../harness'
import { oppRowOrder } from '../../../src/pages/game/board-rows'
import { handleRespond, handleUseCard, processAutoExecutePending } from '../../../src/engine/game-actions'
import { aiAct, aiRespond } from '../../../src/engine/local-ai'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../../src/engine/local-match'
import { handleDiscard, handleEndTurn } from '../../../src/engine/turn-manager'
import { allWarmDeadReason, beginRoguelikeBattle, createRoguelikeBattle } from '../../../src/modes/Roguelike/roguelike-battle'
import { bumpRogueRound, nextRogueSeat } from '../../../src/modes/Roguelike/rogue-turn'
import {
    ELITE_FROM_LAYER, FIXED_LAYERS, LAYERS_PER_ACT, TRACKS,
    entryNodes, generateActMap, nextNodes, nodeById, progressOf, type MapNode,
    NODE_WEIGHTS,
} from '../../../src/modes/Roguelike/roguelike-map'
import {
    ADD_POOL, DECK_MIN, createRoguelikeDeck, removeFromDeck, addCardToDeck,
    upgradeDeckCard, upgradesFor,
} from '../../../src/modes/Roguelike/roguelike-cards'
import {
    GOLD_BY_NODE, PRICES, difficultyModifiers, frenzyThreshold, tacticEffects,
    applyBattleResult, beginInitialTactic, chooseTactic, createRun, moveRosterOrder, tacticAffinityOf,
    battleSpecFor, reorderBattleSpec, resolveEvent, enterNode, nextChoices,
    pendingChoice, resolvePending, TACTICS, shopStock, buy, SHOP_REMOVE_LIMIT, cardLabel,
    refreshShop, SHOP_REFRESH_COST, clearPending, removeCheapest,
    mainGeneralCandidates, normalRecruitPoolIds, rareRecruitPoolIds, specialEliteFor,
} from '../../../src/modes/Roguelike/roguelike-run'
import { BALANCE_EXT_POOL_IDS, BALANCE_POOL_IDS, BRAWL_POOL_IDS, CLASSIC_POOL_IDS } from '../../../src/engine/generals'
import { migrateRun } from '../../../src/modes/Roguelike/roguelike-session'

console.log('[幕推进]')
{
    const run = createRun(31415, 1, 'guanyu', true)
    run.roster = ['guanyu']
    run.maxSlots = 1
    const boss = run.actMap.layers[LAYERS_PER_ACT - 1][0]
    applyBattleResult(run, boss.id, { outcome: 'win', allyHp: [4], broken: 0 })
    check('第一幕首领胜利后进入第二幕', run.act === 2, `act=${run.act}`)
    check('第一幕首领胜利后生成第二幕地图并清空当前节点',
        run.actMap.act === 2 && run.current === null,
        `map=${run.actMap.act} current=${run.current}`)
    check('第二幕第一个可选节点是普通战斗',
        nextNodes(run.actMap, null).every(n => n.kind === 'battle'),
        nextNodes(run.actMap, null).map(n => n.kind).join(','))
}
console.log('[旧档幕次自愈]')
{
    const old = createRun(2718, 1, 'guanyu', true)
    old.act = 2
    const fixed = migrateRun(old)
    check('旧档 act 与地图幕次不一致时重建地图',
        fixed.actMap.act === 2 && fixed.current === null,
        `act=${fixed.act} map=${fixed.actMap.act} current=${fixed.current}`)
    check('自愈后第一层是第二幕普通战斗',
        nextNodes(fixed.actMap, null).every(n => n.kind === 'battle'),
        nextNodes(fixed.actMap, null).map(n => n.kind).join(','))
}

console.log('[商店]')
{
    const run = createRun(5151, 1, 'sunquan', true)
    run.gold = 500
    run.pending = { kind: 'shop', label: '商店', items: shopStock(run) }
    const first = buy(run, 'remove')
    check('首次删牌按 8 折', first.ok && run.gold === 500 - PRICES.removeFirst,
        `gold=${run.gold}`)
    const second = buy(run, 'remove')
    check('第二次删牌按原价', second.ok && run.gold === 500 - PRICES.removeFirst - PRICES.remove,
        `gold=${run.gold}`)
    const third = buy(run, 'remove')
    const removeItem = shopStock(run).find(i => i.kind === 'remove')
    check('删牌每店最多两次', !third.ok && removeItem?.sold === true
        && removeItem?.remaining === 0 && SHOP_REMOVE_LIMIT === 2,
        `${third.text} sold=${removeItem?.sold} left=${removeItem?.remaining}`)
}
{
    const run = createRun(5152, 1, 'sunquan', true)
    run.gold = 500
    run.pending = { kind: 'shop', label: '商店', items: shopStock(run) }
    const idx = run.pending.items.findIndex(i => i.kind === 'equip')
    const text = resolvePending(run, idx)
    const after = pendingChoice(run)
    const sold = after?.kind === 'shop' ? after.items.find(i => i.kind === 'equip') : undefined
    check('直接购买后货架仍保留，已购项灰显', sold?.sold === true, `${text} sold=${sold?.sold}`)
}
{
    const run = createRun(5153, 1, 'sunquan', true)
    run.tactics = ['会员']
    run.gold = 500
    run.pending = { kind: 'shop', label: '商店', items: shopStock(run) }
    const firstItems = JSON.stringify(run.pending.items)
    const res = refreshShop(run)
    check('会员刷新扣 100 金币且每店一次',
        res.ok && run.gold === 500 - SHOP_REFRESH_COST && run.shopRefresh === 1, `${res.text} gold=${run.gold}`)
    check('会员刷新确实换了一批货', JSON.stringify(run.pending?.kind === 'shop' ? run.pending.items : []) !== firstItems)
    const again = refreshShop(run)
    check('会员刷新第二次被拒绝', !again.ok, again.text)
}

console.log('[敌人数量]')
{
    const run = createRun(6161, 1, 'guanyu', true)
    run.roster = ['guanyu']
    run.maxSlots = 1
    const normal = battleSpecFor(run, run.actMap.layers[0][0])
    const boss = battleSpecFor(run, run.actMap.layers[LAYERS_PER_ACT - 1][0])
    check('只有主将时第一幕普通战斗也不是单挑', normal.enemies.length >= 2, normal.enemies)
    check('第一幕首领人数：虎牢关单吕布，其余不单挑',
        boss.leaderId === 'lvbu' ? boss.enemies.length === 1 : boss.enemies.length >= 2, boss.enemies)
}

console.log('[敌方阵容不与上阵重复]')
{
    // 场上出现同一个武将会引出互激死循环（双【盟谟】互顶、双【放权】互顶）。
    // 3v3 选将早有「武将已被选走」，爬塔的敌人生成以前没守：随机池直接抽，玩家带的
    // 曹操/孙权照样能当敌人刷出来。特殊战役的固定敌人另行讨论（下标对齐 enemySkills，
    // 换人会串技能），本段跳过。
    const roster = ['caocao', 'sunquan', 'zhangfei']
    let checkedNodes = 0
    let collisions: string[] = []
    for (const seed of [6161, 7182, 8193, 9204, 10215, 11226]) {
        const run = createRun(seed, 1, 'guanyu', true)
        run.roster = [...roster]
        run.maxSlots = roster.length
        run.bench = []
        for (const node of run.actMap.layers.flat()) {
            if (specialEliteFor(run, node)) continue
            const spec = battleSpecFor(run, node)
            const ally = new Set(run.roster)
            const clash = spec.enemies.filter((id) => ally.has(id))
            if (clash.length > 0) collisions.push(`${node.kind}@seed${seed}:${clash.join(',')}`)
            checkedNodes += 1
        }
    }
    check('随机战斗的敌方阵容里没有我方上阵武将', collisions.length === 0,
        `${checkedNodes} 个节点 / 冲突 ${collisions.length}：${collisions.slice(0, 5).join(' ')}`)
    check('该检查确实覆盖到了普通战斗与首领节点', checkedNodes > 20, `nodes=${checkedNodes}`)
}

console.log('[卡牌显示]')
{
    const run = createRun(7171, 1, 'guanyu')
    const j = run.deck.find(c => c.value === 11)
    const q = run.deck.find(c => c.value === 12)
    const k = run.deck.find(c => c.value === 13)
    check('点数 11/12/13 显示为 J/Q/K',
        !!j && !!q && !!k
        && cardLabel(j).includes('J') && cardLabel(q).includes('Q') && cardLabel(k).includes('K'),
        [j, q, k].map(c => c ? cardLabel(c) : '?').join(' / '))
    check('删牌 / 升级列表使用中文牌名',
        !!j && !/[A-Za-z]/.test(cardLabel(j).replace(/[JQK]/g, '')),
        j ? cardLabel(j) : '?')
}

console.log('[地图结构]')
{
    const map = generateActMap(1234, 1)
    check('每幕 16 层', map.layers.length === LAYERS_PER_ACT, map.layers.length)
    check('每层 1–3 个节点',
        map.layers.every(l => l.length >= 1 && l.length <= TRACKS),
        map.layers.map(l => l.length).join(','))

    const fixedOk = Object.entries(FIXED_LAYERS).every(([layer, kind]) => {
        const nodes = map.layers[Number(layer) - 1]
        return nodes.length === 1 && nodes[0].kind === kind
    })
    check('固定层（1/9/14/15/16）单节点且类型固定', fixedOk,
        Object.keys(FIXED_LAYERS).map(l => `${l}:${map.layers[Number(l) - 1].map(n => n.kind).join('/')}`).join(' '))

    check('第 1 层是普通战斗', map.layers[0].every(n => n.kind === 'battle'))

    const earlyElite = map.layers.flat().filter(n => n.kind === 'elite' && n.layer < ELITE_FROM_LAYER)
    check('精英不早于第 6 层', earlyElite.length === 0,
        earlyElite.map(n => `${n.id}@${n.layer}`).join(','))

    const noRepeat = new Set(['camp', 'elite', 'chest'])
    const repeats: string[] = []
    for (let i = 0; i < map.layers.length - 1; i++) {
        for (const kind of noRepeat) {
            if (map.layers[i].some(n => n.kind === kind) && map.layers[i + 1].some(n => n.kind === kind)) {
                repeats.push(`${kind}@${i + 1}-${i + 2}`)
            }
        }
    }
    check('营地/精英/宝箱不连续两层出现', repeats.length === 0, repeats.join(','))

    // 连通性：非首层都有入边，非末层都有出边；出边必须指向下一层
    const inbound = new Map<string, number>()
    for (const layer of map.layers) for (const node of layer) inbound.set(node.id, 0)
    for (const node of map.layers.flat()) {
        for (const id of node.next) inbound.set(id, (inbound.get(id) ?? 0) + 1)
    }
    const orphaned = map.layers.slice(1).flat().filter(n => (inbound.get(n.id) ?? 0) === 0).map(n => n.id)
    check('每个节点至少一条入边', orphaned.length === 0, orphaned.slice(0, 6).join(','))

    const deadEnds = map.layers.slice(0, -1).flat().filter(n => n.next.length === 0).map(n => n.id)
    check('末层之前没有死路', deadEnds.length === 0, deadEnds.slice(0, 6).join(','))

    const badEdges: string[] = []
    for (const node of map.layers.flat()) {
        for (const id of node.next) {
            const target = nodeById(map, id)
            if (!target || target.layer !== node.layer + 1) badEdges.push(`${node.id}->${id}`)
        }
    }
    check('连线只跨到下一层', badEdges.length === 0, badEdges.slice(0, 4).join(','))

    check('同 seed + act 生成结果一致',
        JSON.stringify(generateActMap(1234, 1)) === JSON.stringify(map))
    check('不同 seed 生成不同地图',
        JSON.stringify(generateActMap(1235, 1).layers) !== JSON.stringify(map.layers))

    check('未进图时入口是第 1 层', nextNodes(map, null).length === entryNodes(map).length)
    const first = map.layers[0][0]
    check('已进图时可选节点等于出边',
        nextNodes(map, first.id).map(n => n.id).join() === first.next.join(),
        `${nextNodes(map, first.id).length}/${first.next.length}`)
    check('未知节点返回空',
        nextNodes(map, 'not-a-node').length === 0 && nodeById(map, 'not-a-node') === undefined)

    const top = map.layers[0][0]
    const bottom = map.layers[map.layers.length - 1][0]
    check('进度 0–1 且末层为 1',
        progressOf(top) === 0 && progressOf(bottom) === 1,
        `${progressOf(top)} / ${progressOf(bottom)}`)
    const monotone = map.layers.every(layer => layer.every((n, i) =>
        i === 0 || progressOf(n) === progressOf(layer[0])))
    check('同层进度一致', monotone)
}

console.log('[共用牌堆]')
{
    const deck = createRoguelikeDeck()
    check('初始牌堆 52 张', deck.length === 52, deck.length)
    check('四花色各 13 张',
        [CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND]
            .every(suit => deck.filter(c => c.suit === suit).length === 13),
        [CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND]
            .map(s => `${s}:${deck.filter(c => c.suit === s).length}`).join(' '))
    check('实例 id 唯一', new Set(deck.map(c => c.id)).size === deck.length)

    check('加牌池 key 唯一', new Set(ADD_POOL.map(a => a.key)).size === ADD_POOL.length, ADD_POOL.length)
    const unbuildable = ADD_POOL.filter(a => {
        const card = a.make()
        return !card?.name || !card.category
    })
    check('加牌池每一条都能构造牌', unbuildable.length === 0, unbuildable.map(a => a.key).join(','))

    const added = addCardToDeck(deck, 'binglin')
    check('加牌成功且牌堆 +1', added.ok && deck.length === 53, `${added.error ?? ''} ${deck.length}`)
    check('不在池内的 key 被拒', !addCardToDeck(deck, '__nope__').ok)

    // 删到下限后必须拒绝，否则牌堆会在后续删牌里继续缩水
    while (deck.length > DECK_MIN) removeFromDeck(deck, deck[deck.length - 1].id)
    check('删到 40 张', deck.length === DECK_MIN, deck.length)
    const blocked = removeFromDeck(deck, deck[0].id)
    check('低于下限时删牌被拒', !blocked.ok && deck.length === DECK_MIN, blocked.error)
    check('删不存在的牌被拒', !removeFromDeck([...deck, ...deck.slice(0, 1)], '__nope__').ok)

    const slash = createRoguelikeDeck().find(c => c.name === BasicCardName.ATTACK)
    const slashOptions = upgradesFor(slash!)
    check('【杀】有两个升级形态（冰杀/刺杀）', slashOptions.length === 2
        && slashOptions.every(o => o.supported), slashOptions.map(o => o.name).join(','))
    check('装备不能升级（升级只对基本牌/锦囊）',
        upgradesFor(createRoguelikeDeck().find(c => c.category === CardCategory.EQUIPMENT)!).length === 0)

    const target = createRoguelikeDeck().find(c => c.name === TrickCardName.DRAW_TWO)!
    const before = { suit: target.suit, value: target.value }
    const updeck = createRoguelikeDeck()
    const upTarget = updeck.find(c => c.name === TrickCardName.DRAW_TWO)!
    const up = upgradeDeckCard(updeck, upTarget.id, '洞烛先机')
    const upgraded = updeck.find(c => c.name === TrickCardName.CANDLE)!
    check('升级保留花色点数、换新实例 id',
        up.ok && upgraded && upgraded.id !== upTarget.id
        && upgraded.suit === before.suit && upgraded.value === before.value,
        `${up.error ?? ''} ${upgraded?.suit}${upgraded?.value}`)
    check('没有的升级形态被拒', !upgradeDeckCard(updeck, upTarget.id, '不存在').ok)
}

console.log('[难度与战法]')
{
    const ds = ([0, 1, 2, 3, 4, 5, 6] as const).map(d => difficultyModifiers(d))
    const fields: Array<keyof typeof ds[number]> = ['enemyExtraHand', 'enemyExtraDraw', 'enemyExtraMaxHp', 'frenzyThresholdDelta']
    const nonMonotone = fields.filter(f => ds.some((m, i) => i > 0 && (m[f] as number) < (ds[i - 1][f] as number)))
    check('难度修正随难度单调不减', nonMonotone.length === 0, nonMonotone.join(','))
    check('难度 0 不加敌人修正', ds[0].enemyExtraHand === 0 && ds[0].enemyExtraDraw === 0
        && ds[0].enemyExtraMaxHp === 0 && !ds[0].sealOneSkill)
    check('难度 1 就有 +1 手牌', ds[1].enemyExtraHand === 1)
    check('难度 6 封印技能', ds[6].sealOneSkill && !ds[5].sealOneSkill)
    check('狂暴阈值只被难度 5+ 提前',
        ([0, 1, 2, 3, 4, 5, 6] as const).every(d => frenzyThreshold(d) === (d >= 5 ? 7 : 8)),
        ([0, 1, 2, 3, 4, 5, 6] as const).map(frenzyThreshold).join(','))

    const zeroRun = createRun(21, 0, 'zhangfei', false)
    const zeroNode = zeroRun.actMap.layers[0].find(n => n.kind === 'battle')
    if (zeroNode) {
        zeroRun.teamHp.zhangfei = 1
        applyBattleResult(zeroRun, zeroNode.id, { outcome: 'win', allyHp: [1] })
        check('难度 0 战后己方全体回复 1 点体力', zeroRun.teamHp.zhangfei === 2,
            `体力=${zeroRun.teamHp.zhangfei}`)
    } else {
        check('难度 0 战后己方全体回复 1 点体力', false, '第 1 层没有战斗节点')
    }

    check('主将流派由既有武将分类隐式映射',
        tacticAffinityOf('zhangfei') === '输出'
        && tacticAffinityOf('sunquan') === '牌堆'
        && tacticAffinityOf('zhugeliang') === '控制',
        `zhangfei=${tacticAffinityOf('zhangfei')} sunquan=${tacticAffinityOf('sunquan')} zhugeliang=${tacticAffinityOf('zhugeliang')}`)

    const initialRun = createRun(22, 1, 'zhangfei', true)
    beginInitialTactic(initialRun)
    check('开局先做初始战法三选一',
        initialRun.initialTactic === true
        && initialRun.pending?.kind === 'tactic'
        && initialRun.pending.options.length === 3
        && new Set(initialRun.pending.options).size === 3,
        JSON.stringify(initialRun.pending))
    initialRun.tacticChoices = ['空城之计']
    chooseTactic(initialRun, 0)
    check('初始战法与主将不同流派时以主将为准',
        initialRun.initialTactic === false && initialRun.tacticBias === '输出',
        `bias=${initialRun.tacticBias}`)

    check('无战法时不改建局参数', Object.keys(tacticEffects([])).length === 0)
    const morale = tacticEffects(['士气剥夺'])
    check('士气剥夺：敌方体力上限 -1', morale.enemyMaxHp === -1, morale.enemyMaxHp)
    check('重复同名战法不叠加', JSON.stringify(tacticEffects(['士气剥夺', '士气剥夺'])) === JSON.stringify(morale))
    const combo = tacticEffects(['招募后勤', '隔山打牛'])
    check('多战法各自落到自己的字段',
        combo.allyHand === -2 && combo.allyDraw === 1 && combo.ignoreEnemyArmor === true,
        JSON.stringify(combo))

    // 起始手牌按阵营分开算：我方战法不能顺手扣敌方，敌方战法也不能扣我方
    const houqin = createRoguelikeBattle({
        seed: 1, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
        tactic: tacticEffects(['招募后勤']),
    })
    const allyHand = houqin.generals.find(g => g.faction === 'warm')?.hand.length ?? 0
    const coolHand = houqin.generals.find(g => g.faction === 'cool')?.hand.length ?? 0
    check('招募后勤只扣我方初始手牌', allyHand === 4 && coolHand === 4, `warm=${allyHand} cool=${coolHand}`)

    const enemyHouqin = createRoguelikeBattle({
        seed: 1, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
        enemyTactics: ['招募后勤'],
    })
    const warm2 = enemyHouqin.generals.find(g => g.faction === 'warm')?.hand.length ?? 0
    const cool2 = enemyHouqin.generals.find(g => g.faction === 'cool')?.hand.length ?? 0
    check('敌方招募后勤只扣敌方初始手牌', warm2 === 6 && cool2 === 2, `warm=${warm2} cool=${cool2}`)

    check('节点金币非负、营地/商店/宝箱不给钱',
        Object.values(GOLD_BY_NODE).every(v => v >= 0)
        && GOLD_BY_NODE.camp === 0 && GOLD_BY_NODE.shop === 0 && GOLD_BY_NODE.chest === 0,
        JSON.stringify(GOLD_BY_NODE))
    check('价目都是正数', Object.values(PRICES).every(v => v > 0), JSON.stringify(PRICES))

    const orderRun = createRun(8811, 1, 'sunquan')
    orderRun.roster.push('guanyu', 'zhangfei')
    orderRun.maxSlots = 3
    const moved = moveRosterOrder(orderRun, 'zhangfei', -1)
    check('非主将可以上移一位',
        orderRun.roster.join(',') === 'sunquan,zhangfei,guanyu' && moved.includes('交换席位'), moved)
    check('主将固定在 1 号位', moveRosterOrder(orderRun, 'sunquan', -1).includes('固定'))
}

console.log('[大回合轮转]')
{
    // 交互局里我方是「人类」：本检查按界面的驱动方式走（session.beforeAct → 引擎 → AI），
    // 但从不替我方点「选择行动单元」。爬塔界面本来就没有这块面板，所以只要引擎
    // 把大回合边界停在「等我方选单元」，整局就没人能推进（只剩「整理手牌」可点）。
    const session = beginRoguelikeBattle({
        seed: 11,
        deck: createRoguelikeDeck(),
        allyIds: ['zhangfei', 'guanyu'],
        coolIds: ['zhaoyun_jing', 'liubei'],
    })
    const st = session.state
    // 纯座次：存活角色按 generals 下标递增（逆时针），一圈后回到 0 并记 wrapped
    const seatSim = { ...st, activeGeneralIndex: 0 } as typeof st
    const seatOrder = [seatSim.activeGeneralIndex]
    let seatWraps = 0
    for (let i = 0; i < 4; i++) {
        const seat = nextRogueSeat(seatSim, new Set())
        if (!seat) break
        if (seat.wrapped) seatWraps++
        seatSim.activeGeneralIndex = seat.index
        seatOrder.push(seat.index)
    }
    check('爬塔按逆时针座次递增', seatOrder.join(',') === '0,1,2,3,0',
        `实际=${seatOrder.join(',')}`)
    check('爬塔一圈后进入下一轮', seatWraps === 1, `wrapped=${seatWraps}`)
    let stalled = ''
    let allyStartedRound2 = false
    let lastSignature = ''
    let idle = 0
    for (let step = 0; step < 2600; step++) {
        session.beforeAct()
        processAutoExecutePending(st)
        // 我方全灭 = 本场已经打完（界面这一层由 finishIfOver 收尾），不需要再排回合
        if (!st.generals.some(g => g.faction === 'warm' && g.alive)) break
        const pending = st.pendingResponseQueue[0]
        if (pending) {
            const owner = st.generals[pending.targetGeneralIndex]
            if (owner?.playerId === AI_PLAYER_ID) aiRespond(st, AI_PLAYER_ID)
            else handleRespond(st, HUMAN_PLAYER_ID, { action: 'skip_all' })
        } else if (st.phase === 'playing') {
            const active = st.generals[st.activeGeneralIndex]
            // 谁都没在行动：敌方还能让 AI 自己选单元，我方只能等人点按钮 —— 后者就是卡死
            if (!active) {
                if (st.activePlayerFaction === 'cool') {
                    if (!aiAct(st)) { stalled = '敌方 AI 无法选行动单元'; break }
                } else {
                    stalled = `大回合 ${st.roundState.roundNumber} step ${st.roundState.currentActionStep}`
                        + ` 行动方 ${st.activePlayerFaction} 停在「无人行动」`
                    break
                }
                continue
            }
            if (st.roundState.roundNumber >= 2 && active.faction === 'warm') allyStartedRound2 = true
            if (active.playerId === AI_PLAYER_ID) {
                if (!aiAct(st)) { stalled = `敌方 AI 无法推进：${active.generalId}`; break }
            } else if (st.turnPhase === 'action') {
                handleEndTurn(st, HUMAN_PLAYER_ID)
            } else if (st.turnPhase === 'discard') {
                let done = false
                for (let k = 0; k <= active.hand.length; k++) {
                    const outcome = handleDiscard(st, HUMAN_PLAYER_ID, active.hand.slice(0, k).map(c => c.id))
                    if (!outcome || !('error' in outcome)) { done = true; break }
                }
                if (!done) { stalled = '弃牌阶段无法推进'; break }
            }
        }
        if (st.phase !== 'playing' && !st.pendingResponseQueue.length) break
        // 连续两步完全是同一局面 = 引擎没人能再推进
        const signature = `${st.roundState.roundNumber}|${st.roundState.currentActionStep}|`
            + `${st.activeGeneralIndex}|${st.turnPhase}|${st.log.length}|${st.pendingResponseQueue.length}`
        idle = signature === lastSignature ? idle + 1 : 0
        lastSignature = signature
        if (idle >= 2) {
            stalled = `大回合 ${st.roundState.roundNumber} step ${st.roundState.currentActionStep}`
                + ` 行动方 ${st.activePlayerFaction} 连续两步无变化`
            break
        }
    }
    check('大回合切换后我方不需要手动选行动单元', stalled === '', stalled)
    const unitLog = st.log.find(l => l.text.includes('选择行动单元')
        || l.text.includes('主帅') || l.text.includes('边锋'))
    check('爬塔日志不出现行动单元 / 主帅 / 边锋', !unitLog, unitLog?.text ?? '')
    const bigRoundLog = st.log.find(l => l.text.includes('大回合'))
    check('爬塔日志不出现「大回合」', !bigRoundLog, bigRoundLog?.text ?? '')
    check('第 2 大回合我方角色能正常开始回合', allyStartedRound2,
        `大回合=${st.roundState.roundNumber} 日志=${st.log.length} 条`)
}

console.log('[事件]')
{
    // 拾得新兵必须先过金币门槛，再给出 3 个候选；这里找第一个落到该事件的种子
    let target: ReturnType<typeof createRun> | undefined
    let text = ''
    for (let seed = 1; seed <= 80; seed++) {
        const run = createRun(seed, 1, undefined, true)
        run.pending = undefined
        run.gold = 100
        run.nodesCleared = 0
        text = resolveEvent(run)
        const pending: any = run.pending
        if (pending?.kind === 'deckAdd' && pending.label.includes('拾得新兵')) {
            target = run
            break
        }
    }
    check('能进入「拾得新兵」加牌事件', !!target, text)
    const pending: any = target?.pending
    const pool: { key: string; label: string }[] = pending?.kind === 'deckAdd' ? pending.pool : []
    check('拾得新兵只给 3 个候选', pool.length === 3, `${pool.length}: ${pool.map(p => p.label).join('、')}`)
    check('拾得新兵 3 个候选取自加牌池且不重复',
        pool.every(p => ADD_POOL.some(a => a.key === p.key))
        && new Set(pool.map(p => p.key)).size === pool.length,
        pool.map(p => p.key).join(','))
    if (target) clearPending(target)
    check('放弃拾得新兵选择退回 30 金币', target?.gold === 100,
        `gold=${target?.gold}`)
}
{
    // 军师献策：按稀有战法价 200 换一次战法三选一；交互与非交互同价
    let hits = 0
    let badGold = ''
    for (let seed = 900; seed < 960; seed++) {
        const run = createRun(seed, 1, undefined, false)
        run.gold = 500
        resolveEvent(run)
        if (run.tactics.length > 0) {
            hits++
            if (run.gold !== 300) badGold = `${seed}:${run.gold}`
        }
    }
    for (let seed = 960; seed < 1020; seed++) {
        const run = createRun(seed, 1, undefined, true)
        run.gold = 500
        resolveEvent(run)
        const pending: any = run.pending
        if (pending?.kind === 'tactic') {
            hits++
            if (run.gold !== 300) badGold = `${seed}:${run.gold}`
        }
    }
    check('事件「军师献策」按 200 金币换战法', hits > 0 && !badGold,
        `命中 ${hits} 次${badGold ? `，金额异常 ${badGold}` : ''}`)
}

console.log('[牌堆精简]')
{
    // 营地选「两次牌堆精简」：两次都应只列 3 个不重复牌名的候选
    const trim = createRun(901, 1, undefined, true)
    trim.pending = { kind: 'camp', label: '测试营地', options: ['heal', 'remove'] }
    resolvePending(trim, 1)
    const first: any = trim.pending
    check('牌堆精简第一次只给 3 个候选',
        first?.kind === 'deckRemove' && first.cards.length === 3,
        `${first?.kind}: ${first?.cards?.length}`)
    check('牌堆精简候选按牌名去重',
        first?.kind === 'deckRemove'
        && new Set(first.cards.map((c: { name: string }) => c.name)).size === first.cards.length,
        first?.cards?.map((c: { name: string }) => c.name).join(','))

    resolvePending(trim, 0)
    const second: any = trim.pending
    check('营地第二次精简仍只给 3 个候选',
        second?.kind === 'deckRemove' && second.cards.length === 3,
        `${second?.kind}: ${second?.cards?.length}`)
}

console.log('[战斗内查看]')
{
    const run = createRun(99, 1, undefined, true)
    run.pending = undefined
    const spec = battleSpecFor(run, run.actMap.layers[0][0])
    const deckTotal = spec.publicDeck.reduce((n, e) => n + e.count, 0)
    check('战斗简报的公有牌堆张数等于实际牌堆', deckTotal === run.deck.length,
        `${deckTotal}/${run.deck.length}`)
    check('战斗简报带出全部己方战法详情',
        spec.allyTacticDetails.length === run.tactics.length
        && spec.allyTacticDetails.every((t, i) => t.label === run.tactics[i]),
        spec.allyTacticDetails.map(t => t.label).join('、'))

    // 战前简报后调整上阵顺序：敌人 / 战法不能重抽，我方数组要跟着换位
    run.roster = ['liubei', 'guanyu', 'zhangfei']
    const oldOrder = [...run.roster]
    const before = battleSpecFor(run, run.actMap.layers[0][0])
    const enemyRef = before.enemies
    const tacticRef = before.enemyTactics
    moveRosterOrder(run, 'zhangfei', -1)
    const after = reorderBattleSpec(before, oldOrder, run.roster)
    check('调整上阵顺序不会重抽敌人', after.enemies === enemyRef,
        `${enemyRef.join(',')} -> ${after.enemies.join(',')}`)
    check('调整上阵顺序不会重抽敌方战法', after.enemyTactics === tacticRef,
        `${(tacticRef ?? []).join(',')} -> ${(after.enemyTactics ?? []).join(',')}`)
    check('调整上阵顺序后我方体力 / 技能数组同步换位',
        after.startHp[1] === before.startHp[2]
        && after.maxHp[1] === before.maxHp[2]
        && after.skills[1] === before.skills[2],
        `${run.roster.join(',')} hp=${after.startHp.join('/')}`)
}

console.log('[关门捉贼]')
{
    const text = TACTICS.find(t => t.label === '关门捉贼')?.desc ?? ''
    check('关门捉贼文案为每名己方角色限一次',
        text === '每个己方角色限一次，己方角色使用【杀】不能被【闪】响应', text)

    // 同一轮内两名己方角色各自的首张【杀】都应不可响应；旧实现按轮次只放行第一张
    // 走交互会话，确保战法钩子已注册；createRoguelikeBattle 本身只建局，不装钩子
    const session = beginRoguelikeBattle({
        seed: 3, deck: createRoguelikeDeck(),
        allyIds: ['guanyu', 'zhangfei'], coolIds: ['zhaoyun'],
        tactic: tacticEffects(['关门捉贼']),
    })
    const state = session.state
    const coolIdx = state.generals.findIndex(g => g.faction === 'cool')
    const slash = (id: string) => ({
        id, name: BasicCardName.ATTACK, suit: CardSuit.SPADE, value: 7, category: CardCategory.BASIC,
    } as any)
    const start = state.log.length

    state.pendingResponseQueue = []
    state.turnPhase = TurnPhase.ACTION
    state.activePlayerFaction = Faction.WARM
    state.activeGeneralIndex = 0
    state.generals[0].hand = [slash('lock-a')]
    const r1 = handleUseCard(state, HUMAN_PLAYER_ID, { cardId: 'lock-a', targetIndices: [coolIdx] } as any)

    state.pendingResponseQueue = []
    state.turnPhase = TurnPhase.ACTION
    state.activePlayerFaction = Faction.WARM
    state.activeGeneralIndex = 1
    state.generals[1].hand = [slash('lock-b')]
    const r2 = handleUseCard(state, HUMAN_PLAYER_ID, { cardId: 'lock-b', targetIndices: [coolIdx] } as any)

    const logs = state.log.slice(start).filter(line => line.text.includes('【关门捉贼】'))
    check('关门捉贼按角色各放行一次，而不是每轮一次', logs.length === 2,
        `r1=${JSON.stringify(r1)} r2=${JSON.stringify(r2)} logs=${logs.map(l => l.text).join(' / ')}`)
}

console.log('[群体锦囊方向]')
{
    const state = createRoguelikeBattle({
        seed: 2, deck: createRoguelikeDeck(),
        allyIds: ['sunquan', 'guanyu'], coolIds: ['jiaxu', 'zhangfei'],
    })
    state.turnPhase = TurnPhase.ACTION
    state.generals[0].hand = [{
        id: 'probe-barb', name: TrickCardName.BARBARIANS,
        suit: CardSuit.SPADE, value: 7, category: CardCategory.TRICK,
    } as any]
    handleUseCard(state, HUMAN_PLAYER_ID, {
        cardId: 'probe-barb', targetIndices: [], extra: { direction: 'clockwise' },
    } as any)
    const asked = state.pendingResponseQueue
        .filter(p => p.type === ResponseType.AOE_ATTACK)
        .map(p => p.targetGeneralIndex)
    check('爬塔群体锦囊固定逆时针，忽略顺时针参数',
        asked.length > 0 && asked[0] === 1 && asked.every((v, i) => i === 0 || v > asked[i - 1]),
        asked.join(','))
}

console.log('[招募池与战法产出]')
{
    // 主将三选一只取平衡扩展池：乱斗池武将不能出现在开局候选里
    const offPool = []
    for (let seed = 600; seed < 620; seed++) {
        for (const id of mainGeneralCandidates(seed)) {
            if (!BALANCE_EXT_POOL_IDS.includes(id)) offPool.push(`${seed}:${id}`)
        }
    }
    check('主将三选一只取平衡扩展池', offPool.length === 0, offPool.slice(0, 3).join(','))

    // 普通招募 = 2013 经典 ∪ 平衡 ∪ 平衡扩展；稀有招募 = 乱斗池
    const normal = normalRecruitPoolIds()
    const missing = [...CLASSIC_POOL_IDS, ...BALANCE_POOL_IDS, ...BALANCE_EXT_POOL_IDS]
        .filter(id => !normal.includes(id))
    check('普通招募覆盖 2013 / 平衡 / 平衡扩展', missing.length === 0, missing.slice(0, 5).join(','))
    const brawlOnly = BRAWL_POOL_IDS.filter(id => !BALANCE_EXT_POOL_IDS.includes(id))
    check('普通招募不含乱斗池独有武将',
        !normal.some(id => brawlOnly.includes(id)),
        brawlOnly.filter(id => normal.includes(id)).slice(0, 3).join(','))
    const rare = rareRecruitPoolIds()
    check('稀有招募只取乱斗池',
        rare.length === BRAWL_POOL_IDS.length && rare.every(id => BRAWL_POOL_IDS.includes(id)),
        `${rare.length}/${BRAWL_POOL_IDS.length}`)

    // 普通战斗胜利不再发战法（旧实现是 1/4，30 个种子足够暴露）
    const battleTactic = []
    for (let seed = 700; seed < 730; seed++) {
        const run = createRun(seed, 1, undefined, true)
        const node = nextChoices(run)[0]
        enterNode(run, node.id)
        applyBattleResult(run, node.id, { outcome: 'win', allyHp: [4] })
        if (run.tactics.length > 0 || run.pending?.kind === 'tactic') battleTactic.push(seed)
    }
    check('普通战斗胜利不再发放战法', battleTactic.length === 0, battleTactic.slice(0, 3).join(','))

    // 精英战斗必定发战法：非交互直接入手，交互给出三选一
    const eliteMiss = []
    let eliteSamples = 0
    for (let seed = 730; seed < 770; seed++) {
        const run = createRun(seed, 1, undefined, false)
        const elite = run.actMap.layers.flat().find(n => n.kind === 'elite')
        if (!elite) continue
        eliteSamples++
        applyBattleResult(run, elite.id, { outcome: 'win', allyHp: [4] })
        if (run.tactics.length === 0) eliteMiss.push(seed)
    }
    check('精英战斗胜利必定获得战法',
        eliteSamples > 0 && eliteMiss.length === 0,
        `样本 ${eliteSamples}，漏发 ${eliteMiss.join(',')}`)

    const eliteRun = createRun(770, 1, undefined, true)
    const eliteNode = eliteRun.actMap.layers.flat().find(n => n.kind === 'elite')
    if (eliteNode) {
        applyBattleResult(eliteRun, eliteNode.id, { outcome: 'win', allyHp: [4] })
        const pending: any = eliteRun.pending
        check('交互模式精英战利弹出战法三选一',
            pending?.kind === 'tactic' && pending.options.length === 3,
            pending?.kind ?? 'none')
    }

    // 战法单价上调：商店货位与事件求策共用同一份价目
    check('战法价目上调为普通 120 / 稀有 200',
        PRICES.tactic === 120 && PRICES.rareTactic === 200, `${PRICES.tactic}/${PRICES.rareTactic}`)

    // 宝箱随机出现率减半：固定第 9 层仍在，其余层从 10% 降到 5%
    const nodeWeight = Object.fromEntries(NODE_WEIGHTS.map(n => [n.kind, n.weight]))
    check('宝箱节点权重下调到 5%', nodeWeight.chest === 5, String(nodeWeight.chest))
}

console.log('[存档迁移]')
{
    // 旧档缺字段是常态：这里只给 actMap 与最低限度字段，迁移必须补齐且不崩
    const legacy: any = {
        seed: 7, difficulty: 3, act: 1, current: null, gold: 10,
        deck: [], roster: ['caocao'],
        actMap: { act: 1, seed: 7, layers: [[{ id: 'a1-l1-c1', layer: 1, kind: 'battle', next: [] }]] },
    }
    const migrated = migrateRun(legacy)
    check('旧档补齐必需字段',
        Array.isArray(migrated.bench) && Array.isArray(migrated.skillPackage)
        && Array.isArray(migrated.tactics) && Array.isArray(migrated.log)
        && migrated.gold === 10,
        `${migrated.bench?.length}/${migrated.gold}`)
    check('旧档补出武将槽上限', migrated.maxSlots === 1, migrated.maxSlots)
    check('旧地图节点补出轨道列', migrated.actMap.layers[0][0].col === 0,
        String(migrated.actMap.layers[0][0].col))
    check('旧档狂暴阈值按难度重算', migrated.frenzyThreshold === frenzyThreshold(3), migrated.frenzyThreshold)
}

console.log('[座次与绘制顺序]')
{
    // 座次逆时针 = generals 下标递增；我方（1 号位）画在下方，
    // 因此二号位必须落在右上角，敌将行从左到右应是数组倒序。
    check('爬塔：二名敌将时二号位画在右上角',
        oppRowOrder(['lvbu', 'lisu'], 'classic', 'roguelike', Faction.WARM).join(',') === 'lisu,lvbu',
        oppRowOrder(['lvbu', 'lisu'], 'classic', 'roguelike', Faction.WARM).join(','))
    check('爬塔：三名敌将时最右侧仍是二号位',
        oppRowOrder(['s2', 's3', 's4'], 'classic', 'roguelike', Faction.WARM).join(',') === 's4,s3,s2',
        oppRowOrder(['s2', 's3', 's4'], 'classic', 'roguelike', Faction.WARM).join(','))
    // 斗地主原本就是这么画的，这里当回归保护
    check('斗地主：二号位农民仍在右上方',
        oppRowOrder(['l1', 'l2'], 'doudizhu', undefined, Faction.WARM).join(',') === 'l2,l1',
        oppRowOrder(['l1', 'l2'], 'doudizhu', undefined, Faction.WARM).join(','))
    // 统率三军走的是"暖方整行反转"，敌将行保持原序
    check('统率三军：敌将行不镜像',
        oppRowOrder(['w1', 'w2'], 'classic', undefined, Faction.WARM).join(',') === 'w1,w2',
        oppRowOrder(['w1', 'w2'], 'classic', undefined, Faction.WARM).join(','))
    check('我方在上排（冷色）时敌将行镜像',
        oppRowOrder(['w1', 'w2'], 'classic', undefined, Faction.COOL).join(',') === 'w2,w1',
        oppRowOrder(['w1', 'w2'], 'classic', undefined, Faction.COOL).join(','))
}

console.log('[开局钩子与轮次钩子]')
{
    // 陆绩怀橘：游戏开始时获得 3 个「橘」标记（原爬塔漏接 applyStartMarks）
    const lujiBattle = createRoguelikeBattle({
        seed: 9101, deck: createRoguelikeDeck(), allyIds: ['luji'], coolIds: ['jiaxu'],
    })
    const lujiGeneral = lujiBattle.generals.find(g => g.faction === Faction.WARM)
    check('爬塔开局标记：陆绩怀橘获得 3 个橘',
        lujiGeneral?.orangeMarks === 3, `orange=${lujiGeneral?.orangeMarks}`)

    // 糜竺巨贾：游戏开始时额外摸体力上限数量的牌
    const mizhuBattle = createRoguelikeBattle({
        seed: 9102, deck: createRoguelikeDeck(), allyIds: ['mizhu'], coolIds: ['jiaxu'],
    })
    const baseBattle = createRoguelikeBattle({
        seed: 9102, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
    })
    const mizhuGeneral = mizhuBattle.generals.find(g => g.faction === Faction.WARM)
    const baseHand = baseBattle.generals.find(g => g.faction === Faction.WARM)?.hand.length ?? 0
    check('爬塔开局摸牌：糜竺巨贾比同条件武将多摸体力上限 3 张',
        (mizhuGeneral?.hand.length ?? 0) - baseHand === 3,
        `${mizhuGeneral?.hand.length}-${baseHand}`)

    // 界曹操述志：游戏开始时询问把【清正】或【奸雄】改为限定技
    const caocaoBattle = createRoguelikeBattle({
        seed: 9103, deck: createRoguelikeDeck(), allyIds: ['caocao_jie'], coolIds: ['jiaxu'],
    })
    check('爬塔全局开局钩子：界曹操述志进入询问队列',
        caocaoBattle.pendingResponseQueue.some(p => (p.context as any)?.skillId === 'caocao_jie_shuzhi'),
        caocaoBattle.pendingResponseQueue.map(p => (p.context as any)?.skillId).join(','))

    // 轮初钩子：张翼暮锐在每轮开始时询问
    const roundStartBattle = createRoguelikeBattle({
        seed: 9104, deck: createRoguelikeDeck(), allyIds: ['zhangyi'], coolIds: ['jiaxu'],
    })
    roundStartBattle.pendingResponseQueue.length = 0
    // 真实对局里进入下一轮前已经过若干回合，turnSerial 已递增；直接测 bump 时手动前进一步
    roundStartBattle.turnSerial = (roundStartBattle.turnSerial ?? 0) + 1
    const serialBefore = roundStartBattle.roundSerial ?? 0
    bumpRogueRound(roundStartBattle)
    check('爬塔轮初钩子：张翼暮锐在轮初询问',
        roundStartBattle.pendingResponseQueue.some(p => (p.context as any)?.skillId === 'zhangyi_murui'),
        roundStartBattle.pendingResponseQueue.map(p => (p.context as any)?.skillId).join(','))
    check('爬塔轮次推进同步 roundSerial',
        roundStartBattle.roundSerial === serialBefore + 1,
        `${serialBefore} -> ${roundStartBattle.roundSerial}`)

    // 轮末钩子：谋马谡【斩战】的临时技能在轮末清理
    const roundEndBattle = createRoguelikeBattle({
        seed: 9105, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['jiaxu'],
    })
    const endGeneral = roundEndBattle.generals.find(g => g.faction === Faction.WARM)!
    endGeneral.tempSkills = ['masu_mou_xinzhan']
    endGeneral.mashuMouXinzhanRound = roundEndBattle.roundSerial ?? 0
    bumpRogueRound(roundEndBattle)
    check('爬塔轮末钩子：临时技能在轮末清理',
        !(endGeneral.tempSkills ?? []).includes('masu_mou_xinzhan'),
        (endGeneral.tempSkills ?? []).join(','))

    // 单人开局全灭文案不再写“三人”
    const oneAllyBattle = createRoguelikeBattle({
        seed: 9106, deck: createRoguelikeDeck(), allyIds: ['sunquan'], coolIds: ['guanyu'],
    })
    check('单人开局全灭文案不写三人',
        allWarmDeadReason(oneAllyBattle) === '我方主将阵亡', allWarmDeadReason(oneAllyBattle))
}

console.log('[商店取消 / 招募随机 / 非交互精简 / 初始战法]')
{
    // 商店删牌后放弃：金币、售罄记录、首单八折都应恢复
    const shop = createRun(5153, 1, 'sunquan', true)
    shop.gold = 500
    shop.pending = { kind: 'shop', label: '商店', items: shopStock(shop) }
    const bought = buy(shop, 'remove')
    clearPending(shop)
    check('取消商店删牌：退回金币并撤销售罄记录',
        bought.ok === true && shop.gold === 500 && shop.pending?.kind === 'shop'
        && !shop.shopBought.includes('remove'),
        `gold=${shop.gold} pending=${shop.pending?.kind} bought=${shop.shopBought.join(',')}`)
    const again = buy(shop, 'remove')
    check('取消商店删牌后重新购买仍按首单 8 折',
        again.ok && shop.gold === 500 - PRICES.removeFirst, `gold=${shop.gold}`)

    // 普通招募按种子在池内抽取，不再固定取候选列表第一个
    const recruited: string[] = []
    for (let seed = 1; seed <= 24; seed++) {
        const r = createRun(seed, 1, 'sunquan')
        r.maxSlots = 2
        r.gold = 500
        buy(r, 'recruit')
        recruited.push(r.roster[1] ?? r.bench[0] ?? '')
    }
    check('普通招募按种子随机而不是固定首个',
        new Set(recruited.filter(Boolean)).size >= 5,
        `不同武将 ${new Set(recruited.filter(Boolean)).size} 个`)

    // 非交互精简按牌质选牌，不再固定删牌堆第一张
    const trim = createRun(5170, 1, 'sunquan')
    const equip = trim.deck.find(c => c.category === CardCategory.EQUIPMENT)
    if (equip) {
        trim.deck = [equip, ...trim.deck.filter(c => c.id !== equip.id)]
        removeCheapest(trim)
        check('非交互精简不删牌堆第一张装备',
            trim.deck.some(c => c.id === equip.id), equip.name)
    }

    // 非交互开局同样能抽并落一项初始战法
    const autoInit = createRun(5171, 1, 'zhangfei', false)
    beginInitialTactic(autoInit)
    check('非交互初始战法三选一不挂 pending',
        autoInit.initialTactic === true && (autoInit.tacticChoices?.length ?? 0) === 3 && !autoInit.pending,
        `choices=${autoInit.tacticChoices?.length} pending=${autoInit.pending?.kind}`)
    chooseTactic(autoInit, 0)
    check('非交互初始战法可直接落地', autoInit.tactics.length === 1 && autoInit.tacticChoices === null,
        autoInit.tactics.join(','))
}

finishChecks('爬塔检查')
