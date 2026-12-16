/**
 * P6a：残局精确搜索机会审计（只读，不改 AI）。
 * 扫描快速自对弈的中后盘局面，统计「残局可解条件」出现频率：
 * 低牌堆、少存活、敌方手牌全明、双方手牌总量小等。
 * 若可精确求解的局面占比极低，则先不投入复杂残局解法器，转策略层/叶评估其他方向。
 */
import { Faction, type GameState } from 'sgsoffline-shared'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { loadPatchBank, type ExperimentName } from '../../src/engine/ai-variant'
import { knownHand } from '../../src/engine/ai-memory'
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

function arg(name: string, fallback: string): string {
    const hit = process.argv.find((x) => x === `--${name}` || x.startsWith(`--${name}=`))
    if (!hit) return fallback
    if (hit.includes('=')) return hit.slice(hit.indexOf('=') + 1)
    const i = process.argv.indexOf(hit)
    return process.argv[i + 1] ?? fallback
}
const startSeed = Number(arg('start-seed', '1000'))
const games = Number(arg('games', '40'))
const skip = new Set(arg('skip-seeds', '1011').split(',').filter((s) => s.trim() !== '').map(Number).filter(Number.isFinite))
const outPath = arg('out', '../docs/reports/tactical-p6a-endgame-audit.json')
const FAST_OFF: Partial<Record<ExperimentName, boolean>> = {
    macro_pimc: false, macro_pimc_deep: false, play_rollout: false, value_prior: false,
    respond_rollout: false, negate_rollout: false, peach_rollout: false,
    kill_expectimax: false, opponent_expectimax: false, ismcts_root: false, macro_sequential: false,
}
loadPatchBank({
    warm: { id: 'p6a', rules: [], experiments: FAST_OFF },
    cool: { id: 'p6a', rules: [], experiments: FAST_OFF },
})
const seedList = Array.from({ length: games }, (_, i) => startSeed + i).filter((s) => !skip.has(s))
const counts: Record<string, number> = {}
const inc = (k: string) => { counts[k] = (counts[k] ?? 0) + 1 }
let totalSnapshots = 0
let totalGames = 0
const examples: Array<Record<string, unknown>> = []
for (const seed of seedList) {
    totalGames += 1
    let step = 0
    runSelfPlayGame(seed, Faction.WARM, {
        maxSteps: 20000,
        onSnapshot: (s: GameState) => {
            step += 1
            totalSnapshots += 1
            const alive = s.generals.filter((g) => g.alive)
            const deck = s.deck.length
            const aliveCount = alive.length
            const myAlive = alive.filter((g) => g.faction === Faction.WARM)
            const foeAlive = alive.filter((g) => g.faction !== Faction.WARM)
            if (deck <= 20) inc('deck<=20')
            if (deck <= 10) inc('deck<=10')
            if (deck <= 4) inc('deck<=4')
            if (deck === 0) inc('deck=0')
            if (aliveCount <= 3) inc('alive<=3')
            if (aliveCount <= 2) inc('alive<=2')
            if (aliveCount <= 3 && deck <= 10) inc('alive<=3&deck<=10')
            if (aliveCount <= 2 && deck <= 10) inc('alive<=2&deck<=10')
            const allFoeKnown = foeAlive.length > 0 && foeAlive.every((g) => {
                const idx = s.generals.indexOf(g)
                return g.hand.length === 0 || knownHand(s, idx).length === g.hand.length
            })
            if (allFoeKnown) inc('allFoeHandKnown')
            if (allFoeKnown && aliveCount <= 2) inc('allFoeKnown&alive<=2')
            if (allFoeKnown && aliveCount <= 2 && deck <= 10) inc('allFoeKnown&alive<=2&deck<=10')
            const totalHands = alive.reduce((sum, g) => sum + g.hand.length, 0)
            if (totalHands <= 8) inc('totalHands<=8')
            if (allFoeKnown && aliveCount <= 3 && totalHands <= 10) inc('exactCandidate')
            if (allFoeKnown && aliveCount <= 2 && totalHands <= 10 && deck <= 10) {
                inc('exactCandidateStrict')
                if (examples.length < 10) examples.push({
                    seed, step, aliveCount, deck, totalHands,
                    myHp: myAlive.map((g) => g.hp), foeHp: foeAlive.map((g) => g.hp),
                })
            }
        },
    })
}
const ratio = (k: string) => totalSnapshots > 0 ? (counts[k] ?? 0) / totalSnapshots : 0
const report = {
    schema: 'tactical-p6a-endgame-audit/v1',
    phase: 'P6a',
    seeds: seedList.length,
    games: totalGames,
    totalSnapshots,
    counts,
    ratios: Object.fromEntries(Object.keys(counts).map((k) => [k, ratio(k)])),
    examples,
    verdict: (counts.exactCandidateStrict ?? 0) > 0 ? 'ENDGAME_STATES_EXIST' : 'ENDGAME_STATES_TOO_RARE',
}
console.log(`games=${totalGames} snapshots=${totalSnapshots}`)
for (const [k, v] of Object.entries(counts).sort((a, b) => b[1] - a[1])) {
    console.log(`${k.padEnd(28)} ${String(v).padStart(5)} (${(ratio(k) * 100).toFixed(2)}%)`)
}
console.log(`判定=${report.verdict}`)
if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true })
    writeFileSync(outPath, JSON.stringify(report, null, 2))
    console.log(`写入 ${outPath}`)
}