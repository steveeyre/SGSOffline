/**
 * 卡死探针：跑到 onStuck，打印 pending、各武将 playerId 与手牌。
 *
 * 用法：node scripts/run-engine-checks.mjs checks/engine/_probe-stuck.ts -- --seed=1000 --max=120
 */
import { Faction } from 'sgsoffline-shared'
import { createLocalMatch } from '../../src/engine/local-match'
import { runSelfPlayLoop } from '../../src/engine/selfplay-loop'
import { aiOwnsPending, aiRespond } from '../../src/engine/local-ai'
import { getGeneralById } from '../../src/engine/generals'

function arg(name: string, fallback: string): string {
    const hit = process.argv.find((x) => x.startsWith(`--${name}=`))
    return hit ? hit.slice(name.length + 3) : fallback
}

const seed = Number(arg('seed', '1000'))
const maxSteps = Number(arg('max', '120'))

const state = createLocalMatch(Faction.WARM, seed, false)
const res = runSelfPlayLoop(seed, state, {
    maxSteps,
    resumeStalledOnStuck: false,
    onStuck: (s, steps) => {
        console.log('=== STUCK ===', 'steps', steps)
        console.log('pending', JSON.stringify(s.pendingResponseQueue[0]))
        console.log('pendingQueueLen', s.pendingResponseQueue.length)
        console.log('players', JSON.stringify(Object.keys(s.players)))
        console.log('factionPlayerIds', JSON.stringify(s.factionPlayerIds))
        s.generals.forEach((g, i) => {
            const def = getGeneralById(g.generalId)
            const skills = def ? def.skills.map((sk) => sk.id).join(',') : '?'
            console.log(`  ${i} ${g.generalId} ${g.faction} playerId=${g.playerId} hp=${g.hp} hand=${g.hand.length} skills=${skills}`)
        })
        console.log('ownsHuman', aiOwnsPending(s, 'human'), 'ownsAi', aiOwnsPending(s, 'ai'))
        try {
            const r = aiRespond(s, 'human')
            console.log('aiRespond returned', r, 'queueAfter', s.pendingResponseQueue.length)
        } catch (e: any) {
            console.log('aiRespond THREW', e?.message)
            console.log(String(e?.stack ?? '').split('\n').slice(0, 6).join('\n'))
        }
    },
})
console.log('result ok=', res.ok, 'steps=', res.steps, 'winner=', res.winner)
