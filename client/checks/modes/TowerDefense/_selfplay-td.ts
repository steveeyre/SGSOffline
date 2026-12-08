/**
 * 塔防批处理：单进程跑一局完整爬塔（10 环），把结果打成一行 JSON，由 batch-tower-defense.mjs 汇总。
 *
 *   node <bundle> --seed=1000 --difficulty=1 [--max-rings=10] [--search]
 *
 * 这里的"玩家"也是程序：开局三连选按种子取、分支按种子取、补给站按固定策略点、部署走 `autoDeploy`，
 * 所以批量测的是「这套规则与数值能不能被合理利用、在哪一环翻车」，不是人类操作水平。
 * 战斗统一走 `createTdFighter`（算法驱动 `beginTdLayerBattle` + `runSelfPlayStep`），不依赖界面。
 *
 * 默认关掉引擎重搜索（PIMC / rollout）：塔防一局要打 20–40 场单层战，开着搜索单局能到小时级。
 */
import { loadPatchBank } from '../../../src/engine/ai-variant'
import {
    advanceStation,
    beginChest,
    beginDraft,
    beginRingField,
    chooseBranch,
    chooseChest,
    createTdRun,
    currentStation,
    draftCandidates,
    draftFinished,
    finishRingField,
    pickDraftGeneral,
    ringReadyForBattle,
    takeEventGold,
    useCamp,
} from '../../../src/modes/TowerDefense/td-run'
import { cOf, deployGeneral, runRing, sOf, type TdFieldState } from '../../../src/modes/TowerDefense/td-battle'
import { createTdFighter } from '../../../src/modes/TowerDefense/td-layer-runner'
import { attachEquipment, assignTactic, attachSkill, playExtraHand } from '../../../src/modes/TowerDefense/td-pool'
import { castSpell, type TdSpellCast } from '../../../src/modes/TowerDefense/td-spells'
import {
    buyShopGood,
    leaveShop,
    openShop,
    shopKeyOf,
    shopOptions,
    shopSlotSold,
} from '../../../src/modes/TowerDefense/td-shop'
import { FLAG_HP } from '../../../src/modes/TowerDefense/td-tables'
import { TD_DEPLOY_FLOORS } from '../../../src/modes/TowerDefense/td-types'
import type { TdRun } from '../../../src/modes/TowerDefense/td-run'
import type { TdCard } from '../../../src/modes/TowerDefense/td-types'

/** 层的下一层（自对弈策略里判断"把敌人推下去有没有人接"） */
const FLOOR_BELOW: Record<string, string | undefined> = { middle: 'lower', upper: 'middle' }

const LIGHT_AI = {
    id: 'tower-defense-batch-light',
    rules: [],
    experiments: {
        macro_pimc: false, macro_pimc_deep: false, macro_focus: false, macro_rep_topk: false,
        macro_sequential: false, play_rollout: false, respond_rollout: false, negate_rollout: false,
        peach_rollout: false, value_prior: false, ismcts_root: false, kill_expectimax: false,
        opponent_expectimax: false, leaf_features: false,
    },
}

function argValue(name: string, fallback: string): string {
    const token = process.argv.find(x => x.startsWith(`--${name}=`))
    return token ? token.slice(name.length + 3) : fallback
}

function argInt(name: string, fallback: number, min = 1): number {
    const raw = Number(argValue(name, String(fallback)))
    if (!Number.isInteger(raw) || raw < min) throw new Error(`--${name} 需为 ≥${min} 的整数`)
    return raw
}

const seed = argInt('seed', 1000, 0)
const difficulty = Math.min(5, argInt('difficulty', 1, 0))
const maxRings = argInt('max-rings', 10)
const search = process.argv.includes('--search')
if (!search) loadPatchBank({ warm: LIGHT_AI, cool: LIGHT_AI })

/** 种子派生的稳定小随机：同一局重跑取到同样的分支与选将 */
function roll(n: number): number {
    const x = Math.abs((seed * 7919 + n * 104729) % 2147483647)
    return x / 2147483647
}

/** 压力最大的一层：S − C 最大；同分取更靠下的层 */
function pressedFloor(state: TdFieldState) {
    return [...TD_DEPLOY_FLOORS].sort((a, b) =>
        (sOf(state, b) - cOf(state, b)) - (sOf(state, a) - cOf(state, a))
        || TD_DEPLOY_FLOORS.indexOf(a) - TD_DEPLOY_FLOORS.indexOf(b))[0]
}

/** 己方单位最多的一层（战法落点） */
function busiestAllyFloor(state: TdFieldState) {
    return [...TD_DEPLOY_FLOORS].sort((a, b) =>
        state.units.filter(u => !u.enemy && u.hp > 0 && u.floor === b).length
        - state.units.filter(u => !u.enemy && u.hp > 0 && u.floor === a).length
        || TD_DEPLOY_FLOORS.indexOf(a) - TD_DEPLOY_FLOORS.indexOf(b))[0]
}

function bestAlly(state: TdFieldState) {
    return state.units
        .filter(u => !u.enemy && u.hp > 0)
        .sort((a, b) => b.star - a.star || b.hp - a.hp)[0] ?? null
}

/** 一批局共用的采集口径：经济、节点与卡牌使用都记在这里，供 P6 数值校准 */
interface PlayStats {
    /** 实际打出的术法（按家族名） */
    spells: Record<string, number>
    /** 分配出去的技能 / 战法 / 装备 / 额外手牌 */
    tactics: number
    skills: number
    equipment: number
    extraHand: number
    /** 部署过的武将次数 */
    deploys: number
    /** 事件给的金币合计 */
    eventGold: number
    /** 进店时的金币（每次进店一条，用于核对单店预算 320） */
    shopEntries: Array<{ ring: number; goldBefore: number; spend: number; bought: number }>
    camps: { repair: number; recruit: number }
}

function newStats(): PlayStats {
    return {
        spells: {},
        tactics: 0,
        skills: 0,
        equipment: 0,
        extraHand: 0,
        deploys: 0,
        eventGold: 0,
        shopEntries: [],
        camps: { repair: 0, recruit: 0 },
    }
}

/** 打一张非武将卡；返回是否真的用掉了（费用不足 / 没有合法目标时为 false） */
function playCard(state: TdFieldState, card: TdCard, stats: PlayStats): boolean {
    if (card.kind === 'spell') {
        // 拖延类术法只在"这一层确实有人守"时才用：空层反复拖波次会把这一环卡成不死不活
        if (card.effect.type === 'delayWave') return false
        if (card.effect.type === 'blockAscend') {
            const floor = pressedFloor(state)
            const guarded = state.units.some(u => !u.enemy && u.hp > 0 && u.floor === floor)
            return guarded ? recordCast(state, card, stats, { cardId: card.id, floor }) : false
        }
        if (card.target === 'allyUnit') {
            const ally = bestAlly(state)
            return ally ? recordCast(state, card, stats, { cardId: card.id, unitUid: ally.uid }) : false
        }
        if (card.target === 'unit' || card.target === 'wave') {
            // 下行类术法（退驻）只在"推下去那一层有人守"时才用：
            // 推开但没有守军，等于每轮把它在两层之间来回推，环会卡死到轮数上限
            if (card.effect.type === 'move' && card.effect.direction === 'down' && !card.effect.toLower) {
                const enemy = state.units
                    .filter(u => u.enemy && u.hp > 0)
                    .sort((a, b) => b.star - a.star)
                    .find(u => {
                        const dest = FLOOR_BELOW[u.floor]
                        return !!dest && state.units.some(a => !a.enemy && a.hp > 0 && a.floor === dest)
                    })
                return enemy ? recordCast(state, card, stats, { cardId: card.id, unitUid: enemy.uid }) : false
            }
            const enemy = state.units
                .filter(u => u.enemy && u.hp > 0)
                .sort((a, b) => b.star - a.star)[0]
            return enemy ? recordCast(state, card, stats, { cardId: card.id, unitUid: enemy.uid }) : false
        }
        if (card.target === 'floor') {
            return recordCast(state, card, stats, { cardId: card.id, floor: pressedFloor(state) })
        }
        return recordCast(state, card, stats, { cardId: card.id })
    }
    if (card.kind === 'tactic') {
        if (!assignTactic(state, card.id, busiestAllyFloor(state)).ok) return false
        stats.tactics++
        return true
    }
    const ally = bestAlly(state)
    if (!ally) return false
    if (card.kind === 'skill') {
        if (!attachSkill(state, card.id, ally.uid).ok) return false
        stats.skills++
        return true
    }
    if (card.kind === 'equipment') {
        if (!attachEquipment(state, card.id, ally.uid).ok) return false
        stats.equipment++
        return true
    }
    if (!playExtraHand(state, card.id, ally.uid).ok) return false
    stats.extraHand++
    return true
}

/** 打出一张术法并记账（只记成功的） */
function recordCast(state: TdFieldState, card: TdCard, stats: PlayStats, cast: TdSpellCast): boolean {
    if (!castSpell(state, cast).ok) return false
    stats.spells[card.name] = (stats.spells[card.name] ?? 0) + 1
    return true
}

/**
 * 摆武将：先补"有敌人且还没被压住"的层，再看威胁最大的层。
 *
 * 与 `autoDeploy` 的差别只在优先级：autoDeploy 只看 C − S，会把"被牵制但还站着一堆敌人"的层
 * 当成最安全的一层跳过，于是那些敌人永远没人打，环内就收敛不了。
 */
function deployGenerals(state: TdFieldState, stats: PlayStats): void {
    for (let guard = 0; guard < 20; guard++) {
        const generals = state.hand.filter(c => c.kind === 'general')
        if (generals.length === 0) return
        const order = [...TD_DEPLOY_FLOORS].sort((a, b) => {
            const hasA = sOf(state, a) > 0 ? 1 : 0
            const hasB = sOf(state, b) > 0 ? 1 : 0
            if (hasA !== hasB) return hasB - hasA
            return (sOf(state, b) - cOf(state, b)) - (sOf(state, a) - cOf(state, a))
        })
        let placed = false
        for (const card of generals) {
            for (const floor of order) {
                if (deployGeneral(state, card.id, floor).ok) {
                    stats.deploys++
                    placed = true
                    break
                }
            }
            if (placed) break
        }
        if (!placed) return
    }
}

/** 部署阶段策略：先按威胁摆武将，余下费用把术法 / 战法 / 技能 / 装备 / 额外手牌用掉 */
export function deployAll(state: TdFieldState, stats: PlayStats = newStats()): void {
    deployGenerals(state, stats)
    const tried = new Set<string>()
    for (let guard = 0; guard < 12; guard++) {
        const card = state.hand.find(c => c.kind !== 'general' && !tried.has(c.id))
        if (!card) return
        if (!playCard(state, card, stats)) tried.add(card.id)
    }
}

interface RingRecord {
    ring: number
    kind: string
    rounds: number
    cleared: boolean
    /** 是否被 runRing 的轮数上限截断（规则/数值上不收敛的信号） */
    stoppedByRoundCap: boolean
    flagHp: number
    gold: number
    /** 进环时的金币（补给站花掉之前） */
    goldAtRingStart: number
    /** 本环事件拿到的金币 */
    eventGoldInRing: number
    /** 本环战斗结算的金币 */
    battleGold: number
    pool: number
    deck: number
    stations: string[]
    shopSpend: number
    fights: number
    leaks: number
    logTail: string[]
    /** 未清空时的现场快照（诊断"卡在哪一层、为什么不上行"用） */
    stall?: {
        round: number
        phase: string
        units: string[]
        blockUntil: Record<string, number>
        waves: string[]
        fullLog?: string[]
    }
}

/** 补给站自动决策：事件领钱、营地按帅旗缺口回耐久、宝箱选第一张、商店买得起就买 */
function playStations(run: TdRun, stats: PlayStats): { stations: string[]; spend: number } {
    const stations: string[] = []
    let spend = 0
    let guard = 0
    while (guard++ < 4 && !ringReadyForBattle(run)) {
        const station = currentStation(run)
        if (!station) break
        if (station.kind === 'event') {
            const goldBefore = run.gold
            takeEventGold(run)
            stats.eventGold += run.gold - goldBefore
            advanceStation(run)
            stations.push(`event:${station.category ?? ''}`)
            continue
        }
        if (station.kind === 'camp') {
            if (run.flagHp <= FLAG_HP - 3) {
                useCamp(run, 'repair')
                stats.camps.repair++
            } else {
                useCamp(run, 'recruit')
                stats.camps.recruit++
            }
            advanceStation(run)
            stations.push('camp')
            continue
        }
        if (station.kind === 'chest') {
            if (!run.chest) beginChest(run)
            const list = run.chest ?? []
            const pick = list[Math.floor(roll(stations.length + run.ring * 31) * list.length)]
            if (pick) {
                const res = chooseChest(run, pick.id)
                if (res.ok) {
                    advanceStation(run)
                    stations.push(`chest:${pick.name}`)
                }
            }
            continue
        }
        // 商店：进店 → 逐个货位买得起的就买 → 离店
        const key = shopKeyOf(run.ring, run.branch, run.stationIndex)
        const shop = openShop(run, key, run.ring, station.shop ?? [])
        const goldBefore = run.gold
        const spendBefore = spend
        let bought = 0
        for (const slot of shop.slots) {
            if (shopSlotSold(run, slot.id)) continue
            if (slot.good) {
                const res = buyShopGood(run, { itemId: slot.id })
                if (res.ok) {
                    spend += res.spent ?? 0
                    bought++
                }
                continue
            }
            // 改造货位：优先删卡（便宜），删不动再加卡
            for (const option of shopOptions(run, slot.id)) {
                if (!option.enabled || option.targets.length === 0) continue
                if (option.price > run.gold) continue
                const res = buyShopGood(run, {
                    itemId: slot.id,
                    action: option.action,
                    targetKey: option.targets[0].key,
                })
                if (res.ok) {
                    spend += res.spent ?? 0
                    bought++
                    break
                }
            }
        }
        stats.shopEntries.push({ ring: run.ring, goldBefore, spend: spend - spendBefore, bought })
        leaveShop(run)
        advanceStation(run)
        stations.push(`shop:${spend}`)
    }
    return { stations, spend }
}

function play(): Record<string, unknown> {
    const started = Date.now()
    const stats = newStats()
    const run = createTdRun(seed, difficulty)
    beginDraft(run)
    while (!draftFinished(run)) {
        const candidates = draftCandidates(run)
        if (candidates.length === 0) break
        pickDraftGeneral(run, candidates[Math.floor(roll(run.draft?.picks.length ?? 0) * candidates.length)])
    }
    const startingPool = run.pool.length

    const rings: RingRecord[] = []
    let fields = 0
    let guard = 0
    while (!run.over && run.ring <= maxRings && guard++ < maxRings + 2) {
        chooseBranch(run, roll(run.ring * 7) < 0.5 ? 0 : 1)
        const goldBeforeRing = run.gold
        const eventGoldBefore = stats.eventGold
        const { stations, spend } = playStations(run, stats)
        if (!ringReadyForBattle(run)) break

        const ringNo = run.ring
        const field: TdFieldState = beginRingField(run)
        const inner = createTdFighter({
            getDeck: () => field.publicDeck,
            setDeck: deck => { field.publicDeck = deck },
            seed: run.seed,
            round: () => field.round,
            label: `${ringNo} 环`,
            difficulty: run.difficulty,
            kind: run.map[ringNo - 1]?.battleKind,
            tactics: floor => field.tactics[floor] ?? [],
        })
        // 包一层只为计数：多少层真的开了局、漏了多少次
        let fights = 0
        const fight = (floor: Parameters<typeof inner>[0], allies: Parameters<typeof inner>[1], enemies: Parameters<typeof inner>[2]) => {
            fights++
            return inner(floor, allies, enemies)
        }
        const rounds = runRing(field, fight, state => deployAll(state, stats))
        fields++
        const stall = field.phase === 'cleared' ? undefined : {
            round: field.round,
            phase: field.phase,
            units: field.units.filter(u => u.hp > 0).map(u => `${u.name}${u.star}★@${u.floor}${u.enemy ? 'E' : 'A'}`),
            blockUntil: field.blockUntil,
            waves: field.waves.map(w => `${w.round}+${field.waveDelay[w.round] ?? 0}`),
        }
        const settled = finishRingField(run, field)
        rings.push({
            ring: ringNo,
            kind: String(run.map[ringNo - 1]?.battleKind ?? ''),
            rounds,
            cleared: settled.cleared,
            stoppedByRoundCap: rounds >= field.waves.length + 30,
            flagHp: run.flagHp,
            gold: run.gold,
            goldAtRingStart: goldBeforeRing,
            eventGoldInRing: stats.eventGold - eventGoldBefore,
            battleGold: settled.gold,
            pool: run.pool.length,
            deck: run.publicDeck.length,
            stations,
            shopSpend: spend,
            fights,
            leaks: field.log.filter(line => line.includes('漏到帅旗')).length,
            logTail: field.log.slice(-20),
            stall,
        })
        if (!settled.cleared) break
    }

    const last = rings[rings.length - 1]
    const poolByKind = run.pool.reduce<Record<string, number>>((acc, card) => {
        acc[card.kind] = (acc[card.kind] ?? 0) + 1
        return acc
    }, {})
    return {
        seed,
        difficulty,
        ok: true,
        won: !!run.won,
        over: !!run.over,
        ring: run.ring,
        rings: rings.length,
        fields,
        flagHp: run.flagHp,
        gold: run.gold,
        pool: run.pool.length,
        startingPool,
        poolByKind,
        deck: run.publicDeck.length,
        chests: rings.reduce((n, r) => n + r.stations.filter(s => s.startsWith('chest:')).length, 0),
        shopSpend: rings.reduce((n, r) => n + r.shopSpend, 0),
        eventGold: stats.eventGold,
        battleGold: rings.reduce((n, r) => n + r.battleGold, 0),
        shopEntries: stats.shopEntries,
        camps: stats.camps,
        spells: stats.spells,
        cardsPlayed: {
            tactics: stats.tactics,
            skills: stats.skills,
            equipment: stats.equipment,
            extraHand: stats.extraHand,
            deploys: stats.deploys,
        },
        rounds: rings.reduce((n, r) => n + r.rounds, 0),
        fights: rings.reduce((n, r) => n + r.fights, 0),
        leaks: rings.reduce((n, r) => n + r.leaks, 0),
        lastRing: last?.ring ?? 0,
        lastKind: last?.kind ?? '',
        logTail: run.log.slice(-6),
        ringsLog: rings,
        ms: Date.now() - started,
    }
}

try {
    console.log(JSON.stringify(play()))
} catch (error) {
    const err = error as Error
    console.error(err?.stack ?? String(error))
    console.log(JSON.stringify({
        seed,
        difficulty,
        ok: false,
        error: { name: err?.name ?? 'Error', message: err?.message ?? String(error) },
    }))
    process.exit(1)
}
