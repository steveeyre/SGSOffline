/**
 * 统率三军武将自对弈报表：双方全 AI、随机选将，按将池分别统计出场、胜率与存活。
 *
 * 用法：
 *   node scripts/run-engine-checks.mjs checks/engine/_general-report.ts 100
 *   node scripts/run-engine-checks.mjs checks/engine/_general-report.ts 100 12 brawl
 *   npm run report:generals -- 100
 *
 * 口径说明：
 * - 每个将池独立跑 `games` 局，默认四个池（2013 / 平衡 / 平衡扩展 / 乱斗）。
 * - 胜率 = 该武将所在阵营获胜的场次 / 该武将出场且分出胜负的场次；
 *   双方 AI 相同，因此 50% 是“无强弱信号”的基准。
 * - 存活/残余体力来自对局终局快照，只统计分出胜负的局。
 * - 出场次数少的武将会被单独列出，避免把小样本当结论。
 */
import { Faction, SeatRole } from 'sgsoffline-shared'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { getGeneralById, getGeneralPool, type GeneralPoolVersion } from '../../src/engine/generals'

const games = Math.max(1, Number(process.argv[2] ?? 100))
const minGames = Math.max(1, Number(process.argv[3] ?? 12))
const fast = process.argv.includes('--fast')
if (fast) {
    const experiments = {
        macro_pimc: false, play_rollout: false, value_prior: false,
        respond_rollout: false, negate_rollout: false,
    }
    loadPatchBank({
        warm: { id: 'selfplay-fast', rules: [], experiments },
        cool: { id: 'selfplay-fast', rules: [], experiments },
    })
}
const POOL_LABEL: Record<GeneralPoolVersion, string> = {
    classic2013: '2013 版',
    balance: '平衡版',
    balance_ext: '平衡扩展版',
    brawl: '乱斗版',
}
const POOL_ORDER: GeneralPoolVersion[] = ['classic2013', 'balance', 'balance_ext', 'brawl']
const requestedPools = (process.argv[4] ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter((name): name is GeneralPoolVersion => POOL_ORDER.includes(name as GeneralPoolVersion))
const pools = requestedPools.length > 0
    ? POOL_ORDER.filter((pool) => requestedPools.includes(pool))
    : POOL_ORDER
const FIRST_SEED = 4000
const POOL_SEED_SPAN = 100000

interface Acc {
    id: string
    name: string
    games: number
    decided: number
    wins: number
    alive: number
    hpSum: number
    cmdGames: number
    cmdWins: number
    flankGames: number
    flankWins: number
}

interface PoolReport {
    pool: GeneralPoolVersion
    size: number
    games: number
    decided: number
    warmWins: number
    roundSum: number
    cmdWins: number
    cmdGames: number
    flankWins: number
    flankGames: number
    rows: Acc[]
    few: Acc[]
}

const pct = (num: number, den: number): string =>
    den > 0 ? `${((num / den) * 100).toFixed(1)}%` : '—'

function runPool(pool: GeneralPoolVersion, seedBase: number): PoolReport {
    const acc = new Map<string, Acc>()
    let decided = 0
    let warmWins = 0
    let roundSum = 0
    let cmdWins = 0
    let cmdGames = 0
    let flankWins = 0
    let flankGames = 0

    for (let i = 0; i < games; i++) {
        const result = runSelfPlayGame(seedBase + i, Faction.WARM, { poolVersion: pool })
        if (!result.ok) {
            console.log(`> ${POOL_LABEL[pool]} seed ${seedBase + i} 自对弈未正常结束，已跳过`)
            continue
        }
        const winner = result.winner
        if (winner) decided++
        roundSum += result.state.roundState?.roundNumber ?? 0
        if (winner === Faction.WARM) warmWins++

        for (const g of result.state.generals) {
            const def = getGeneralById(g.generalId)
            const key = g.generalId
            let row = acc.get(key)
            if (!row) {
                row = {
                    id: key,
                    name: def?.name ?? key,
                    games: 0, decided: 0, wins: 0, alive: 0, hpSum: 0,
                    cmdGames: 0, cmdWins: 0, flankGames: 0, flankWins: 0,
                }
                acc.set(key, row)
            }
            row.games++
            const won = winner === g.faction
            if (winner) {
                row.decided++
                if (won) row.wins++
                if (g.hp > 0) row.alive++
                row.hpSum += Math.max(0, g.hp)
            }
            if (g.seatRole === SeatRole.COMMANDER) {
                if (winner) {
                    row.cmdGames++
                    cmdGames++
                    if (won) { row.cmdWins++; cmdWins++ }
                }
            } else if (winner) {
                row.flankGames++
                flankGames++
                if (won) { row.flankWins++; flankWins++ }
            }
        }
    }

    const all = [...acc.values()]
    const rows = all
        .filter((r) => r.decided >= minGames)
        .sort((a, b) => (b.wins / Math.max(1, b.decided)) - (a.wins / Math.max(1, a.decided)) ||
            b.decided - a.decided || a.name.localeCompare(b.name, 'zh'))
    const few = all
        .filter((r) => r.decided < minGames)
        .sort((a, b) => b.decided - a.decided || a.name.localeCompare(b.name, 'zh'))

    return {
        pool,
        size: getGeneralPool(pool).length,
        games,
        decided,
        warmWins,
        roundSum,
        cmdWins,
        cmdGames,
        flankWins,
        flankGames,
        rows,
        few,
    }
}

const reports = pools.map((pool, index) => runPool(pool, FIRST_SEED + index * POOL_SEED_SPAN))

console.log('# 统率三军 · 武将自对弈报表')
console.log('')
console.log(`> 生成命令：\`npm run report:generals -- ${games}${fast ? ' --fast' : ''}\``)
console.log('> 口径：双方全 AI、随机选将；每个将池独立统计，胜率 = 所在阵营获胜 / 出场且分出胜负；50% 为无强弱信号基准。')
console.log(`> 每池局数：${games}；出场阈值：${minGames} 局；只统计统率三军模式；${fast ? '已关闭 AI 搜索（--fast）' : '完整搜索'}。`)
console.log('')
console.log('## 总览')
console.log('')
console.log('| 将池 | 池规模 | 局数 | 分出胜负 | 平均回合 | 暖方胜率 | 主帅胜率 | 前锋胜率 | 样本充足 / 不足 |')
console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |')
for (const report of reports) {
    console.log(
        `| ${POOL_LABEL[report.pool]} | ${report.size} | ${report.games} | ${report.decided} | ` +
        `${(report.roundSum / Math.max(1, report.games)).toFixed(1)} | ${pct(report.warmWins, report.decided)} | ` +
        `${pct(report.cmdWins, report.cmdGames)} | ${pct(report.flankWins, report.flankGames)} | ` +
        `${report.rows.length} / ${report.few.length} |`,
    )
}
console.log('')

for (const report of reports) {
    console.log(`## ${POOL_LABEL[report.pool]}（${report.size} 将）`)
    console.log('')
    console.log(`- 局数：${report.games}，分出胜负：${report.decided}，平均回合：${(report.roundSum / Math.max(1, report.games)).toFixed(1)}`)
    console.log(`- 暖方胜率：${pct(report.warmWins, report.decided)}；主帅胜率：${pct(report.cmdWins, report.cmdGames)}；前锋胜率：${pct(report.flankWins, report.flankGames)}`)
    console.log(`- 出场 ≥ ${minGames} 局（分出胜负）的武将：${report.rows.length} 名；样本不足：${report.few.length} 名`)
    console.log('')

    if (report.rows.length > 0) {
        console.log('### 出场充足（按胜率排序）')
        console.log('')
        console.log('| 武将 | 有效出场 | 胜率 | 存活率 | 平均残余体力 | 主帅出场/胜率 | 前锋出场/胜率 |')
        console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: |')
        for (const r of report.rows) {
            console.log(
                `| ${r.name} \`${r.id}\` | ${r.decided} | ${pct(r.wins, r.decided)} | ${pct(r.alive, r.decided)} | ` +
                `${(r.hpSum / Math.max(1, r.decided)).toFixed(2)} | ` +
                `${r.cmdGames}/${pct(r.cmdWins, r.cmdGames)} | ${r.flankGames}/${pct(r.flankWins, r.flankGames)} |`,
            )
        }
        console.log('')
    }

    if (report.few.length > 0) {
        console.log(`### 样本不足（有效出场 < ${minGames}）`)
        console.log('')
        console.log('| 武将 | 有效出场 | 胜率 |')
        console.log('| --- | ---: | ---: |')
        for (const r of report.few) {
            console.log(`| ${r.name} \`${r.id}\` | ${r.decided} | ${pct(r.wins, r.decided)} |`)
        }
        console.log('')
    }
}

console.log('> 解读：双 AI 同规则下，胜率显著偏离 50% 说明该武将在当前 AI 手里偏强/偏弱；')
console.log('> 也可能是该武将的技能 AI 尚未接好（见 `docs/design/test-selfplay.md` 的失误分类）。')
console.log('> 乱斗池武将多，同样局数下每将样本更少，需要更大局数才能得到稳定排名。')
