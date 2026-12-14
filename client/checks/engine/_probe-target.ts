/**
 * 探明 PlayTrace.candidates 的粒度：一次出牌决策里，是「一张牌一个候选」，
 * 还是「一张牌 × 每个目标各一个候选」。
 *
 * 这决定「目标选择」能不能按候选集做：只有同一动作存在多个目标候选，
 * 才能判断「能杀残血却打了满血」。
 *
 * 用法：node scripts/run-engine-checks.mjs checks/engine/_probe-target.ts -- --seeds=1000,... --max=120
 */
import { Faction } from 'sgsoffline-shared'
import { runSelfPlayGame } from '../../src/engine/selfplay'

function arg(name: string, fallback: string): string {
    const hit = process.argv.find((x) => x.startsWith(`--${name}=`))
    return hit ? hit.slice(name.length + 3) : fallback
}

const seeds = arg('seeds', '1000').split(',').map(Number)
const maxSteps = Number(arg('max', '120'))

let decisions = 0
let withDupKey = 0
let multiTargetAct = 0
const sizeHist = new Map<number, number>()
const samples: string[] = []

function scan(seed: number) {
    runSelfPlayGame(seed, Faction.WARM, {
        maxSteps,
        onSnapshot: () => {},
        onDecision: (d: any) => {
            const p = d.play
            if (!p) return
            const cands: any[] = p.candidates ?? []
            decisions++
            sizeHist.set(cands.length, (sizeHist.get(cands.length) ?? 0) + 1)

            const byKey = new Map<string, any[]>()
            for (const c of cands) {
                const arr = byKey.get(c.key) ?? []
                arr.push(c)
                byKey.set(c.key, arr)
            }
            let dup = false
            for (const [key, arr] of byKey) {
                if (arr.length > 1) {
                    dup = true
                    if (samples.length < 12) {
                        const t = arr.map((a) => JSON.stringify(a.act?.targetIndices ?? null)).join(' vs ')
                        samples.push(`seed=${seed} step=${d.step} key=${key} 目标 ${t}`)
                    }
                }
                const tgts = new Set(arr.map((a) => JSON.stringify(a.act?.targetIndices ?? null)))
                if (tgts.size > 1) multiTargetAct++
            }
            if (dup) withDupKey++
        },
    })
}

for (const seed of seeds) scan(seed)

console.log(`样本：${seeds.length} 局 / 上限 ${maxSteps} 步，出牌决策 ${decisions} 次`)
console.log('候选数分布：' + [...sizeHist.entries()].sort((a, b) => a[0] - b[0]).map(([k, v]) => `${k}个×${v}`).join('  '))
console.log(`同一 key 出现多个候选的决策：${withDupKey} 次（${decisions ? ((withDupKey / decisions) * 100).toFixed(1) : 0}%）`)
console.log(`同一 key 存在不同 targetIndices 的组：${multiTargetAct} 组`)
if (samples.length) {
    console.log('示例：')
    samples.forEach((s) => console.log('  ' + s))
}
console.log('---')
console.log('口径：key 相同视为同一动作；targetIndices 不同即同动作多目标备选。')
