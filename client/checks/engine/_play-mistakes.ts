/**
 * 可判定错手（第一类）：求桃时「能救却没救成」。
 *
 * 只统计「同阵营、候选集里有非 decline 项、却选了 decline」还不够——
 * 自己放弃后队友可能接着救，那样反而是最优的团队分工。
 * 所以要再挂一个终局判定：该濒死者在本次放弃之后**是否真的死了**。
 *
 * 用法：node scripts/run-engine-checks.mjs checks/engine/_play-mistakes.ts -- --seeds=1000,... --max=150
 */
import { Faction } from 'sgsoffline-shared'
import { runSelfPlayGame } from '../../src/engine/selfplay'

function arg(name: string, fallback: string): string {
    const hit = process.argv.find((x) => x.startsWith(`--${name}=`))
    return hit ? hit.slice(name.length + 3) : fallback
}

const seeds = arg('seeds', '1000').split(',').map(Number)
const maxSteps = Number(arg('max', '150'))

type Ev = {
    seed: number; step: number; tick: number; actor: number; dying: number; self: boolean
    options: string; chosen: string; diedAfter: boolean | null
}

function scan(seed: number): Ev[] {
    const faction = new Map<number, string>()
    const alive = new Map<number, boolean>()
    let tick = 0
    const evs: Ev[] = []
    runSelfPlayGame(seed, Faction.WARM, {
        maxSteps,
        onSnapshot: (s: any) => {
            tick++
            s.generals.forEach((g: any, i: number) => { faction.set(i, g.faction); alive.set(i, !!g.alive) })
            for (const e of evs) {
                if (e.diedAfter === null && tick === e.tick + 1) {
                    e.diedAfter = alive.get(e.dying) === false
                }
            }
        },
        onDecision: (d: any) => {
            const r = d.respond
            if (!r || r.pendingType !== 'peach_save_ask') return
            const cands: any[] = r.candidates ?? []
            const usable = cands.filter((c) => !String(c.key).includes('decline'))
            if (usable.length === 0) return
            if (!String(r.chosen ?? '').includes('decline')) return
            const dying = Number(r.meta?.dying ?? -1)
            const actor = Number(r.targetIndex)
            if (!(dying >= 0) || faction.get(dying) !== faction.get(actor)) return
            const opts = (r.meta?.options ?? []).map((o: any) => `${o.label}(${o.cost})`).join('/')
            evs.push({
                seed, step: d.step, tick, actor, dying, self: actor === dying,
                options: opts, chosen: String(r.chosen), diedAfter: null,
            })
        },
    })
    return evs
}

const all: Ev[] = []
for (const seed of seeds) all.push(...scan(seed))

const died = all.filter((e) => e.diedAfter === true)
const survived = all.filter((e) => e.diedAfter !== true)

console.log(`样本：${seeds.length} 局 / 上限 ${maxSteps} 步`)
console.log(`同阵营「能救却放弃」共 ${all.length} 次：其中 ${died.length} 次该角色随后死亡，${survived.length} 次被别人救回`)
console.log(`\n随后真的死了（${died.length} 次）：`)
for (const e of died) {
    console.log(`  seed=${e.seed} step=${e.step} #${e.actor}→#${e.dying}（${e.self ? '自救' : '救队友'}）可选[${e.options}]`)
}
console.log(`\n被别人救回（${survived.length} 次，属正常团队分工，不算错手）：`)
for (const e of survived.slice(0, 10)) {
    console.log(`  seed=${e.seed} step=${e.step} #${e.actor}→#${e.dying}（${e.self ? '自救' : '救队友'}）`)
}
console.log('---')
console.log('口径：候选集有非 decline 项=当时救得起；diedAfter 取该次放弃之后快照里该武将 alive 转 false。')
