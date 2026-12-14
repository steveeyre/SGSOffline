/**
 * 留牌质量基线：AI 消耗的牌，原本在自己的手牌里处于什么价值分位（P5 测量）。
 *
 * 出牌/弃牌都会让手牌减少，减少的那些牌就是「被牺牲的留存价值」。
 * 用 `keepValueInContext` 在**减少前的时点**给手牌打分，再看被消耗的牌落在什么分位：
 *   分位 0 = 手牌里最不值钱的，分位 1 = 最值钱的。
 * 出【杀】消耗一张杀是正当的；但如果某一类牌长期在 0.8 以上被消耗，说明留牌有改进空间。
 *
 * 只统计暖方（AI 决策侧）。这是观测，不改任何决策。
 *
 * 用法：node scripts/run-engine-checks.mjs checks/engine/_keep-regret.ts -- --seeds=1000,... --max=120
 */
import { Faction, type GameState } from 'sgsoffline-shared'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { keepValueInContext } from '../../src/engine/ai-keep-context'

function arg(name: string, fallback: string): string {
    const hit = process.argv.find((x) => x.startsWith(`--${name}=`))
    return hit ? hit.slice(name.length + 3) : fallback
}

const seeds = arg('seeds', '1000').split(',').map(Number)
const maxSteps = Number(arg('max', '120'))

type Snap = { ids: string[]; vals: Map<string, number>; names: Map<string, string> }
const perName = new Map<string, { sum: number; n: number }>()
let consumed = 0

function note(name: string, pct: number) {
    const cur = perName.get(name) ?? { sum: 0, n: 0 }
    cur.sum += pct
    cur.n++
    perName.set(name, cur)
    consumed++
}

function scan(seed: number) {
    const prev = new Map<number, Snap>()
    runSelfPlayGame(seed, Faction.WARM, {
        maxSteps,
        onSnapshot: (s: GameState) => {
            s.generals.forEach((g: any, i: number) => {
                if (g.faction !== Faction.WARM) return
                const hand: any[] = Array.isArray(g.hand) ? g.hand : []
                const p = prev.get(i)
                if (p && p.ids.length > 0) {
                    const nowIds = new Set(hand.map((c: any) => String(c.id)))
                    const gone = p.ids.filter((id) => !nowIds.has(id))
                    if (gone.length > 0 && p.ids.length > 1) {
                        const sorted = [...p.vals.values()].sort((a, b) => a - b)
                        for (const id of gone) {
                            const v = p.vals.get(id)
                            if (v === undefined) continue
                            const rank = sorted.indexOf(v)
                            const pct = sorted.length > 1 ? rank / (sorted.length - 1) : 0.5
                            note(p.names.get(id) ?? id, pct)
                        }
                    }
                }
                const ids = hand.map((c: any) => String(c.id))
                const vals = new Map<string, number>()
                const names = new Map<string, string>()
                hand.forEach((c: any) => {
                    if (c?.id === undefined) return
                    const id = String(c.id)
                    vals.set(id, keepValueInContext(s, g.playerId, i, c))
                    names.set(id, String(c.name ?? id))
                })
                prev.set(i, { ids, vals, names })
            })
        },
    })
}

for (const seed of seeds) scan(seed)

const rows = [...perName.entries()]
    .filter(([, v]) => v.n >= 5)
    .map(([name, v]) => ({ name, n: v.n, avg: v.sum / v.n }))
    .sort((a, b) => b.avg - a.avg)

console.log(`样本：${seeds.length} 局 / 上限 ${maxSteps} 步，暖方共消耗 ${consumed} 张牌`)
console.log('牌名            样本   平均分位（1=最值钱）')
for (const r of rows) {
    const bar = '█'.repeat(Math.round(r.avg * 20))
    console.log(`${r.name.padEnd(15)} ${String(r.n).padStart(4)}   ${r.avg.toFixed(2)} ${bar}`)
}
console.log('---')
console.log('口径：分位按「消耗前那一刻该武将手牌」的 keepValueInContext 升序排名；只算暖方，样本 <8 的牌名不列。')
