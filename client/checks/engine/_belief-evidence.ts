/**
 * 公开证据的覆盖率（P5 前置测量）。
 *
 * 信念层现在只吃两类公开信息：`declineOf`（没出闪/杀/桃）与 `surplusOf`（弃牌阶段超量弃置）。
 * 要判断「行为序列」值不值得做，先看这两类证据在真实对局里到底覆盖多少时刻——
 * 如果绝大多数快照上一条证据都没有，那再精巧的行为模型也没有输入。
 *
 * 用法：node scripts/run-engine-checks.mjs checks/engine/_belief-evidence.ts -- --seeds=1000,1005 --max=400
 */
import { Faction, type GameState } from 'sgsoffline-shared'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { declineOf, exportDeclines, exportSurplus, surplusOf } from '../../src/engine/public-events'
import { loadPatchBank } from '../../src/engine/ai-variant'

function arg(name: string, fallback: string): string {
    const hit = process.argv.find((x) => x.startsWith(`--${name}=`))
    return hit ? hit.slice(name.length + 3) : fallback
}

const seeds = arg('seeds', '1000,1005,1010').split(',').map(Number)
const maxSteps = Number(arg('max', '600'))

// 与 `--fast` 同口径关搜索：这条探针只数事件，不需要推演（开着搜索是 4 分钟/局）
if (!process.argv.includes('--search')) {
    const experiments = {
        macro_pimc: false, play_rollout: false, value_prior: false,
        respond_rollout: false, negate_rollout: false,
    }
    loadPatchBank({
        warm: { id: 'evidence-fast', rules: [], experiments },
        cool: { id: 'evidence-fast', rules: [], experiments },
    })
}

interface Tally {
    snaps: number
    enemies: number
    withDecline: number
    withSurplus: number
    decline: Record<'slash' | 'dodge' | 'peach', number>
    slots: number
    handSum: number
    ledgerDecline: number
    ledgerSurplus: number
    detail: string
}

function scan(seed: number): Tally {
    const t: Tally = {
        snaps: 0, enemies: 0, withDecline: 0, withSurplus: 0,
        decline: { slash: 0, dodge: 0, peach: 0 }, slots: 0, handSum: 0, ledgerDecline: 0, ledgerSurplus: 0, detail: '',
    }
    let n = 0
    runSelfPlayGame(seed, Faction.WARM, {
        maxSteps,
        onSnapshot: (s: GameState) => {
            n++
            const own = Faction.COOL
            s.generals.forEach((g: any, i: number) => {
                if (!g.alive || g.faction === own) return
                t.enemies++
                t.handSum += g.hand.length
                if (g.hand.length > 0) t.slots++
                let any = false
                for (const k of ['slash', 'dodge', 'peach'] as const) {
                    const ev = declineOf(s, i, k)
                    if (ev) { t.decline[k]++; any = true }
                }
                if (any) t.withDecline++
                if (surplusOf(s, i)) t.withSurplus++
            })
            // 账本总量：区分「写入从没发生」与「写入了但被 round/handSize 过滤掉」
            const led = exportDeclines(s)
            t.ledgerDecline = Math.max(t.ledgerDecline, led.length)
            if (led.length > 0) t.detail = led.map((x) => `${x.event.kind}@${x.generalIndex}`).join(',')
            t.ledgerSurplus = Math.max(t.ledgerSurplus, exportSurplus(s).length)
            t.snaps++
        },
    })
    return t
}

/** 整局口径：两边各记了多少条「某角色的某类牌」证据（去重），以及每局步数 */
function fullGame(seed: number): { steps: number; warm: number; cool: number; surplus: number } {
    let steps = 0
    const declined = new Set<string>()
    let surplus = 0
    let warmSeen = 0
    let coolSeen = 0
    runSelfPlayGame(seed, Faction.WARM, {
        maxSteps,
        onSnapshot: (s: GameState) => {
            steps++
            for (const { generalIndex, event } of exportDeclines(s)) {
                const key = `${generalIndex}:${event.kind}`
                if (declined.has(key)) continue
                declined.add(key)
                if (s.generals[generalIndex]?.faction === Faction.WARM) warmSeen++
                else coolSeen++
            }
            surplus = Math.max(surplus, exportSurplus(s).length)
        },
    })
    return { steps, warm: warmSeen, cool: coolSeen, surplus }
}

const all = seeds.map(scan)
const sum = all.reduce((a, b) => ({
    snaps: a.snaps + b.snaps,
    enemies: a.enemies + b.enemies,
    withDecline: a.withDecline + b.withDecline,
    withSurplus: a.withSurplus + b.withSurplus,
    decline: {
        slash: a.decline.slash + b.decline.slash,
        dodge: a.decline.dodge + b.decline.dodge,
        peach: a.decline.peach + b.decline.peach,
    },
    slots: a.slots + b.slots,
    handSum: a.handSum + b.handSum,
    ledgerDecline: Math.max(a.ledgerDecline, b.ledgerDecline),
    ledgerSurplus: Math.max(a.ledgerSurplus, b.ledgerSurplus),
    detail: a.detail || b.detail,
}))

console.log(`=== 公开证据覆盖率（${seeds.length} 局，最多 ${maxSteps} 步）`)
console.log(`快照 ${sum.snaps} 次；敌方武将-快照 ${sum.enemies} 个（有手牌 ${sum.slots} 个，平均 ${(sum.handSum / Math.max(1, sum.slots)).toFixed(1)} 张）`)
const pct = (x: number, d: number) => `${((x / Math.max(1, d)) * 100).toFixed(1)}%`
console.log(`  有 decline 证据：${sum.withDecline} / ${sum.enemies} = ${pct(sum.withDecline, sum.enemies)}`)
console.log(`  有 surplus 证据：${sum.withSurplus} / ${sum.enemies} = ${pct(sum.withSurplus, sum.enemies)}`)
console.log(`  分类：杀 ${sum.decline.slash} / 闪 ${sum.decline.dodge} / 桃 ${sum.decline.peach}`)
console.log(`  账本峰值：decline ${sum.ledgerDecline} 条 / surplus ${sum.ledgerSurplus} 条（0 = 写入从未发生；>0 而上面覆盖率为 0 = 被 round/handSize 过滤）`)
if (all[0]?.detail) console.log(`  最近一次账本明细：${all[0].detail}`)
console.log('口径：证据存在 ≠ 证据有用；这一步只回答「有没有输入」，L1 收益要另测。')

console.log('\n=== 整局口径（去重后的「角色 × 牌型」证据条数）')
let totWarm = 0
let totCool = 0
for (const seed of seeds) {
    const g = fullGame(seed)
    totWarm += g.warm
    totCool += g.cool
    console.log(`  seed=${seed} 步数 ${g.steps}：暖方 ${g.warm} 条 / 冷方 ${g.cool} 条（surplus 峰值 ${g.surplus}）`)
}
console.log(`  合计：暖方 ${totWarm} 条 / 冷方 ${totCool} 条（每局平均 ${(totWarm / seeds.length).toFixed(1)} / ${(totCool / seeds.length).toFixed(1)}）`)
