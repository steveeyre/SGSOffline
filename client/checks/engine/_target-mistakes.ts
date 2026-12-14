/**
 * 可判定错手（第二类）：有残血敌人可打，本回合目标却不是他。
 *
 * 候选集不含「同一张牌打不同目标」的备选（_probe-target.ts：同 key 不同 targetIndices 共 0 组），
 * 所以目标只能从 PlayTrace.objective 看。判据用快照里的敌方血量：
 *   存在 hp<=1 的存活敌人，而 objective.targetIndex 指向另一个 hp 更高的敌人 ⇒ 可疑。
 * 打不到的情况由引擎的合法动作过滤，这里只记录「能选却没选」的样本，供人工复核。
 *
 * 用法：node scripts/run-engine-checks.mjs checks/engine/_target-mistakes.ts -- --seeds=1000,... --max=150
 */
import { Faction } from 'sgsoffline-shared'
import { runSelfPlayGame } from '../../src/engine/selfplay'

function arg(name: string, fallback: string): string {
    const hit = process.argv.find((x) => x.startsWith(`--${name}=`))
    return hit ? hit.slice(name.length + 3) : fallback
}

const seeds = arg('seeds', '1000').split(',').map(Number)
const maxSteps = Number(arg('max', '150'))

type Case = { seed: number; step: number; plan: string; kind: string; chosen: number; chosenHp: number; low: string }

function scan(seed: number): { cases: Case[]; decisions: number } {
    const hp = new Map<number, number>()
    const alive = new Map<number, boolean>()
    const faction = new Map<number, string>()
    const cases: Case[] = []
    let decisions = 0
    runSelfPlayGame(seed, Faction.WARM, {
        maxSteps,
        onSnapshot: (s: any) => {
            s.generals.forEach((g: any, i: number) => {
                hp.set(i, g.hp); alive.set(i, !!g.alive); faction.set(i, g.faction)
            })
        },
        onDecision: (d: any) => {
            const p = d.play
            if (!p) return
            decisions++
            // 「本回合目标」不等于「这一手打谁」：只用实际选中的候选动作判，
            // 且必须是伤害类，否则乐不思蜀/拆牌也会带 objective.targetIndex。
            const cands: any[] = p.candidates ?? []
            const chosenCand = cands.find((c) => c.chosen)
            if (!chosenCand) return
            const key = String(chosenCand.key)
            if (!/slash|duel|attack|barbarians|arrows/.test(key)) return
            const chosen = Number((chosenCand.act?.targetIndices ?? [])[0])
            if (!(chosen >= 0) || faction.get(chosen) === 'warm') return
            const lows: string[] = []
            for (const [i, h] of hp) {
                if (i === chosen || !alive.get(i) || faction.get(i) === 'warm') continue
                if (h <= 1) lows.push(`#${i}(hp${h})`)
            }
            if (lows.length === 0) return
            const chosenHp = hp.get(chosen) ?? 9
            if (chosenHp <= 1) return
            cases.push({
                seed, step: d.step, plan: key, kind: String(p.objective?.kind ?? '-'),
                chosen, chosenHp, low: lows.join(' '),
            })
        },
    })
    return { cases, decisions }
}

const all: Case[] = []
let total = 0
for (const seed of seeds) {
    const r = scan(seed)
    all.push(...r.cases)
    total += r.decisions
}

console.log(`样本：${seeds.length} 局 / 上限 ${maxSteps} 步，带目标的出牌决策 ${total} 次`)
console.log(`「有残血敌人却没打他」${all.length} 次（${total ? ((all.length / total) * 100).toFixed(1) : 0}%）`)
for (const c of all.slice(0, 25)) {
    console.log(`  seed=${c.seed} step=${c.step} plan=${c.plan} 选中#${c.chosen}(hp${c.chosenHp}) 残血 ${c.low}`)
}
console.log('---')
console.log('口径：残血=存活且 hp<=1 的敌方；选中目标 hp>1 才记；打不到由引擎合法动作过滤，因此这里多是真能打却没打。')
