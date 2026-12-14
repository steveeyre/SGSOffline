/**
 * 出牌决策候选探针：看 PlayTrace.candidates 里到底有什么，供「可判定错手」设计用。
 *
 * 用法：node scripts/run-engine-checks.mjs checks/engine/_probe-play.ts -- --seed=1000 --max=80 --show=6
 */
import { Faction } from 'sgsoffline-shared'
import { runSelfPlayGame } from '../../src/engine/selfplay'

function arg(name: string, fallback: string): string {
    const hit = process.argv.find((x) => x.startsWith(`--${name}=`))
    return hit ? hit.slice(name.length + 3) : fallback
}

const seed = Number(arg('seed', '1000'))
const maxSteps = Number(arg('max', '80'))
const show = Number(arg('show', '6'))

let printed = 0
runSelfPlayGame(seed, Faction.WARM, {
    maxSteps,
    withActionPrior: false,
    onDecision: (d: any) => {
        if (!d.play || printed >= show) return
        printed++
        const p = d.play
        console.log(`\n#${d.step} plan=${p.plan} objective=${JSON.stringify(p.objective?.kind ?? null)} candidates=${p.candidates?.length ?? 0}`)
        for (const c of (p.candidates ?? []).slice(0, 8)) {
            const tag = c.chosen ? '*' : ' '
            const act = c.act ? JSON.stringify(c.act).slice(0, 90) : 'undef'
            console.log(`  ${tag} ${String(c.key).padEnd(48)} score=${c.score} gain=${c.gain ?? '-'} risk=${c.risk ?? '-'} final=${c.final ?? '-'}`)
            console.log(`      act=${act}`)
        }
    },
})
console.log('\n--- done ---')
