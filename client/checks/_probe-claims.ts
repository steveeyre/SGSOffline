import { Faction, type GameState } from 'sgsoffline-shared'
import { writeFileSync } from 'node:fs'
import { runSelfPlayGame, type SelfPlayTrace } from '../src/engine/selfplay'
import { loadPatchBank } from '../src/engine/ai-variant'
import { lethalLine } from '../src/engine/lethal'

// 固定为 bug 档配置（搜索全关）：搜索有墙钟预算，同种子会跑出不同对局
const off = { macro_pimc: false, play_rollout: false, value_prior: false, respond_rollout: false, negate_rollout: false }
loadPatchBank({
    warm: { id: 'probe', rules: [], experiments: off },
    cool: { id: 'probe', rules: [], experiments: off },
} as Parameters<typeof loadPatchBank>[0])

const KILL_KEYS = new Set([
    'slash', 'lihuo', 'longdan', 'wusheng', 'duel', 'fire_attack',
    'barbarians', 'arrows', 'wine', 'dismantle', 'steal',
    'huomo_slash', 'longnu', 'wolong_huoji', 'jiaozhao:attack', 'guanyinping_huxiao',
    'skill:qiangxi', 'skill:duwu', 'skill:xianzhou', 'skill:zhuifeng', 'skill:shizhan',
])
const isKillKey = (key: string) =>
    KILL_KEYS.has(key) || key.startsWith('skill:') || key.startsWith('jiaozhao:')

const from = Number(process.argv[2] ?? 0)
const count = Number(process.argv[3] ?? 20)
const out = process.argv[4] ?? '.batch/probe-claims.json'

const snapshot = (state: GameState) => ({
    turnPhase: String(state.turnPhase),
    round: state.roundState?.roundNumber ?? 0,
    activeIndex: state.activeGeneralIndex,
    attackUsedThisTurn: state.attackUsedThisTurn,
    generals: state.generals.map((g, index) => ({
        index,
        id: g.generalId,
        faction: String(g.faction),
        role: String(g.seatRole),
        alive: g.alive,
        hp: g.hp,
        maxHp: g.maxHp,
        hand: (g.hand ?? []).map((c) => c.name),
        equip: Object.entries(g.equip ?? {}).filter(([, v]) => !!v).map(([k, v]) => `${k}=${(v as { name: string }).name}`),
        judge: (g.judgeZone ?? []).map((c) => c.name),
        skillsUsed: [...(g.skillsUsedThisTurn ?? [])],
        wineDrunk: !!g.wineDrunk,
    })),
})

const claims: unknown[] = []
let scanned = 0

for (let seed = from; seed < from + count; seed++) {
    let current: ReturnType<typeof snapshot> | null = null
    try {
        runSelfPlayGame(seed, Faction.WARM, {
            maxSteps: 60000,
            poolVersion: 'classic2013',
            onSnapshot: (state) => { current = snapshot(state) },
            onDecision: (trace: SelfPlayTrace) => {
                scanned++
                const obj = trace.play?.objective
                if (!obj || !obj.reason.includes('斩杀')) return
                const candidates = trace.play?.candidates ?? []
                if (candidates.some((c) => isKillKey(c.key))) return
                claims.push({
                    seed, step: trace.step, round: trace.round, active: trace.activeIndex,
                    faction: String(trace.faction), targetIndex: obj.targetIndex,
                    reason: obj.reason,
                    chosen: candidates.find((c) => c.chosen)?.key ?? null,
                    candidates: candidates.map((c) => ({ key: c.key, score: c.score })),
                    state: current,
                })
            },
        })
    } catch (error) {
        claims.push({ seed, error: (error as Error).message })
    }
}

writeFileSync(out, JSON.stringify(claims, null, 1))
console.log(`seeds=${from}..${from + count - 1} decisions=${scanned} claims-without-kill=${claims.length} -> ${out}`)
