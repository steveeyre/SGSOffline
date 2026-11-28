/**
 * 轻量实验：同一批三线局面分别跑“深筛前两条”和“三条跑满”，
 * 比较最终选中的动作是否改变，并统计两条路径的搜索耗时。
 *
 *   npm run bench:focus
 *
 * 不跑整局 A/B：先用关闭搜索的自对弈生成真实局面，只对进入三线深筛的局面
 * 各跑一次两种预算。同一局面两次运行前都恢复同一随机游标。
 */
import {
    BasicCardName, CardCategory, CardSuit, Faction, GameState, SeatRole, TrickCardName,
} from 'sgsoffline-shared'
import { aiAct, takePlayTrace } from '../../src/engine/local-ai'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { getRandomCursor, setRandomCursor } from '../../src/engine/rng'
import type { GeneralPoolVersion } from '../../src/engine/generals'

/** 不同武将池的候选技能差异很大，三线局面要靠扩展池才容易碰到 */
const RUNS: Array<{ pool?: GeneralPoolVersion; seeds: number[] }> = [
    { pool: 'classic2013', seeds: [900, 901, 902, 903] },
    { pool: 'balance_ext', seeds: [920, 921, 922] },
    { pool: 'brawl', seeds: [940, 941, 942] },
]
const MAX_STEPS = 1200
const SNAPSHOT_EVERY = 3
const MAX_RUNS = 420
const MAX_THREE_LINE = 36

type Mode = 'focus' | 'full'

function offSearch() {
    const experiments = {
        macro_pimc: false, play_rollout: false, value_prior: false,
        respond_rollout: false, negate_rollout: false,
    }
    loadPatchBank({
        warm: { id: 'focus-off', rules: [], experiments },
        cool: { id: 'focus-off', rules: [], experiments },
    })
}

function loadMode(mode: Mode) {
    const experiments = { macro_pimc: true, macro_focus: mode === 'focus' }
    const id = `focus-${mode}`
    loadPatchBank({
        warm: { id, rules: [], experiments },
        cool: { id, rules: [], experiments },
    })
}

/** 执行一步后的局面签名：键相同但目标不同时也能区分 */
function signature(state: GameState): string {
    const generals = state.generals.map((g) => [
        g.hp,
        g.hand.map((c) => c.id).sort().join(','),
        Object.values(g.equip).map((c) => c?.id ?? '-').join(','),
        g.judgeZone.map((c) => c.id).join(','),
    ].join('/')).join(';')
    const pending = JSON.stringify(state.pendingResponseQueue)
    const tail = state.log.slice(-2).map((e) => e.text).join('|')
    return `${generals}#${state.deck.length}/${state.discard.map((c) => c.id).join(',')}#${pending}#${tail}`
}

function run(state: GameState, mode: Mode, cursor: number) {
    const playerId = state.generals[state.activeGeneralIndex]?.playerId
    if (!playerId) return null
    const clone = structuredClone(state)
    loadMode(mode)
    setRandomCursor(cursor)
    const acted = aiAct(clone, playerId)
    const trace = takePlayTrace()
    return {
        acted,
        key: trace?.candidates.find((c) => c.chosen)?.key ?? null,
        after: signature(clone),
        search: trace?.search ?? null,
    }
}

function card(id: string, name: any, suit: CardSuit, value: number, category = CardCategory.BASIC) {
    return { id, name, suit, value, category } as any
}

/**
 * 受控三线局面：保留真实座次/装备，只把当前行动者的手牌换成
 * 集火/控制/过牌/防守各一张，并把本方主帅压到 2 血触发关键档。
 */
function enrichThreeLine(snapshot: GameState): GameState | null {
    const state = structuredClone(snapshot)
    const active = state.generals[state.activeGeneralIndex]
    if (!active?.alive) return null
    const ownFaction = state.players[active.playerId]?.faction
    const commander = state.generals.find((g) => g.alive
        && g.faction === ownFaction && g.seatRole === SeatRole.COMMANDER)
    if (!commander) return null
    commander.hp = Math.min(commander.hp, 2)
    active.hand = [
        card('focus-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('focus-dismantle', TrickCardName.DISMANTLE, CardSuit.CLUB, 3, CardCategory.TRICK),
        card('focus-draw', TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK),
        card('focus-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('focus-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
    ]
    // 拆牌需要敌方有牌可拆；残局快照里对手常常空手，补一张闪保住控制线
    for (const g of state.generals) {
        if (!g.alive || g.faction === ownFaction) continue
        if (g.hand.length === 0) {
            g.hand.push(card(`focus-enemy-${g.generalId}`,
                BasicCardName.DODGE, CardSuit.DIAMOND, 5))
        }
    }
    while (state.deck.length < 8) {
        state.deck.push(card(`focus-deck-${state.deck.length}`,
            BasicCardName.DODGE, CardSuit.DIAMOND, 2 + state.deck.length % 9))
    }
    return state
}

console.log('[轻量实验：三线深筛 vs 三线跑满]')
offSearch()
const snapshots: Array<{ state: GameState; cursor: number }> = []
for (const { pool, seeds } of RUNS) {
    for (const seed of seeds) {
        let kept = 0
        let seen = 0
        runSelfPlayGame(seed, Faction.WARM, {
            maxSteps: MAX_STEPS,
            poolVersion: pool,
            onSnapshot: (state) => {
                seen++
                if (state.roundState?.roundNumber < 2) return
                if (seen % SNAPSHOT_EVERY !== 0) return
                snapshots.push({ state: structuredClone(state), cursor: getRandomCursor() })
                kept++
            },
        })
        console.log(`  ${pool ?? 'default'} seed=${seed} 快照 ${kept}/${seen}`)
    }
}
// 长局后段更容易触发主帅受威胁/斩杀线，从后往前跑能更快收集三线局面
snapshots.reverse()

let runs = 0
let threeLine = 0
let flips = 0
let timeFocus = 0
let timeFull = 0
let evaluatedFocus = 0
let evaluatedFull = 0
const flipSamples: string[] = []
const breakdown = new Map<string, number>()

for (const snap of snapshots) {
    if (runs >= MAX_RUNS || threeLine >= MAX_THREE_LINE) break
    const a = run(snap.state, 'focus', snap.cursor)
    if (!a) continue
    runs++
    const bucket = a.search ? `${a.search.tier}/reps=${a.search.reps}` : 'no-search'
    breakdown.set(bucket, (breakdown.get(bucket) ?? 0) + 1)
    if (!a.search || a.search.focus !== 2) continue
    threeLine++
    const b = run(snap.state, 'full', snap.cursor)
    if (!b) continue
    timeFocus += a.search.elapsedMs
    timeFull += b.search?.elapsedMs ?? 0
    evaluatedFocus += a.search.evaluated
    evaluatedFull += b.search?.evaluated ?? 0
    if (a.key !== b.key || a.after !== b.after) {
        flips++
        flipSamples.push(`round=${snap.state.roundState?.roundNumber} ` +
            `focus=${a.key} full=${b.key} stateChanged=${a.after !== b.after}`)
    }
}

let enriched = 0
let controlled = 0
let controlledFlips = 0
let controlledFocusMs = 0
let controlledFullMs = 0
const controlledSamples: string[] = []
const early = snapshots.slice(-120).filter((_, index) => index % 2 === 0)
const controlledBreakdown = new Map<string, number>()
for (const snap of early) {
    if (controlled >= 20 || enriched >= 60) break
    const state = enrichThreeLine(snap.state)
    if (!state) continue
    enriched++
    const a = run(state, 'focus', snap.cursor)
    const bucket = a?.search ? `${a.search.tier}/reps=${a.search.reps}` : 'no-search'
    controlledBreakdown.set(bucket, (controlledBreakdown.get(bucket) ?? 0) + 1)
    if (!a?.search || a.search.focus !== 2) continue
    controlled++
    const b = run(state, 'full', snap.cursor)
    if (!b) continue
    controlledFocusMs += a.search.elapsedMs
    controlledFullMs += b.search?.elapsedMs ?? 0
    if (a.key !== b.key || a.after !== b.after) {
        controlledFlips++
        controlledSamples.push(`round=${state.roundState?.roundNumber} ` +
            `focus=${a.key} full=${b.key} stateChanged=${a.after !== b.after}`)
    }
}

loadPatchBank(null)
console.log(`  运行 ${runs} 个出牌局面，其中三线深筛 ${threeLine} 个`)
console.log(`  分布：${[...breakdown.entries()].map(([key, n]) => `${key}=${n}`).join('，')}`)
console.log(`  最终动作不同：${flips} / ${threeLine}`)
if (threeLine > 0) {
    console.log(`  平均搜索耗时：深筛 ${(timeFocus / threeLine).toFixed(0)}ms，跑满 ${(timeFull / threeLine).toFixed(0)}ms`)
    console.log(`  平均评估次数：深筛 ${(evaluatedFocus / threeLine).toFixed(0)}，跑满 ${(evaluatedFull / threeLine).toFixed(0)}`)
}
for (const sample of flipSamples.slice(0, 12)) console.log(`    ${sample}`)

console.log(`\n[受控三线局面：真实座次 + 补足四条宏线]`)
console.log(`  增强 ${enriched} 个局面，进入三线深筛 ${controlled} 个`)
console.log(`  分布：${[...controlledBreakdown.entries()].map(([key, n]) => `${key}=${n}`).join('，')}`)
console.log(`  最终动作不同：${controlledFlips} / ${controlled}`)
if (controlled > 0) {
    console.log(`  平均搜索耗时：深筛 ${(controlledFocusMs / controlled).toFixed(0)}ms，跑满 ${(controlledFullMs / controlled).toFixed(0)}ms`)
}
for (const sample of controlledSamples.slice(0, 12)) console.log(`    ${sample}`)
