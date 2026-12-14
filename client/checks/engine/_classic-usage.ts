/**
 * 指定武将池的技能实际使用率（对应痛点「武将不会用」）。
 *
 * 两条路径都统计：
 *   - 触发技：`SKILL_ACTIVATE_CONFIRM` 询问点，经 aiState.lastSkillTrace 透到 `d.skill`；
 *   - 主动技 / 准备阶段技：不走询问的那些，从日志的 `meta.skillName` 反推。
 *
 * 取数为什么不用 `skillsUsedThisTurn`：那个数组只登记部分技能，国色这类
 * 「一张牌当另一张牌」的转化技根本不写进去，拿它统计会把大半个池子误判成不会用。
 * 日志仍有盲区（刚烈的判定日志没有 skillName），所以「0 次」只当线索，不下结论。
 *
 * 用法：node scripts/run-engine-checks.mjs checks/engine/_classic-usage.ts -- --pool=balance --seeds=2000,... --max=120
 */
import { readFileSync } from 'node:fs'
import { Faction } from 'sgsoffline-shared'
import { runSelfPlayGame } from '../../src/engine/selfplay'

function arg(name: string, fallback: string): string {
    const hit = process.argv.find((x) => x.startsWith(`--${name}=`))
    return hit ? hit.slice(name.length + 3) : fallback
}

const pool = arg('pool', 'classic2013') as never
const seeds = arg('seeds', '2000,2001,2002,2003,2004,2005,2006,2007').split(',').map(Number)
const maxSteps = Number(arg('max', '200'))

/** 全量技能名 -> id（中文名唯一，武将名不会出现在 meta.skillName 里） */
const NAME_TO_ID = new Map<string, string>()
{
    const gsrc = readFileSync('src/engine/generals.ts', 'utf8')
    const re = /id:\s*'([a-z0-9_]+)'\s*,\s*name:\s*'([^']+)'\s*,\s*description:/g
    let m
    while ((m = re.exec(gsrc))) NAME_TO_ID.set(m[2], m[1])
}

const used = new Map<string, Set<number>>()
const genAppeared = new Map<string, Set<number>>()
const genUsedAny = new Map<string, Set<number>>()
const unknownNames = new Map<string, number>()

function add(map: Map<string, Set<number>>, key: string, seed: number) {
    let s = map.get(key)
    if (!s) { s = new Set(); map.set(key, s) }
    s.add(seed)
}

for (const seed of seeds) {
    const seenLog = new Set<number>()
    const seenGens = new Set<string>()
    runSelfPlayGame(seed, Faction.WARM, {
        maxSteps,
        poolVersion: pool,
        onSnapshot: (state: any) => {
            for (const g of state.generals ?? []) {
                if (!g?.generalId) continue
                if (seenGens.has(g.generalId)) continue
                seenGens.add(g.generalId)
                add(genAppeared, g.generalId, seed)
            }
            for (const entry of state.log ?? []) {
                const meta = entry?.meta
                const name = meta?.skillName
                const seat = meta?.actorSeat
                if (typeof name !== 'string' || typeof seat !== 'number') continue
                const seq = typeof entry.seq === 'number' ? entry.seq : -1
                if (seq >= 0) {
                    if (seenLog.has(seq)) continue
                    seenLog.add(seq)
                }
                const gid = state.generals?.[seat]?.generalId
                if (!gid) continue
                const sid = NAME_TO_ID.get(name)
                if (!sid) { unknownNames.set(name, (unknownNames.get(name) ?? 0) + 1); continue }
                add(used, sid, seed)
                add(genUsedAny, gid, seed)
            }
        },
        onDecision: (d: any) => {
            // 触发技（天妒、遗计这类）不一定在日志里带 skillName，这里补一道：
            // 只按技能 id 记「本局发过」，不参与武将维度的判断。
            const s = d.skill
            if (!s) return
            const id = String(s.skillId ?? '')
            if (!id) return
            if (String(s.chosen ?? '').includes('decline')) return
            add(used, id, seed)
        },
    })
}

const rows = [...used.entries()]
    .map(([sid, s]) => ({ sid, n: s.size }))
    .sort((a, b) => b.n - a.n || a.sid.localeCompare(b.sid))

console.log(`样本：${seeds.length} 局（${String(pool)} 池）/ 上限 ${maxSteps} 步`)
console.log(`上场武将 ${genAppeared.size} 名，其中至少用出一个技能的 ${genUsedAny.size} 名`)
console.log(`记录到 ${rows.length} 个技能有发动`)
console.log('技能 id                        用过局数')
for (const r of rows.slice(0, 45)) console.log(`${r.sid.padEnd(30)} ${String(r.n).padStart(6)}`)
if (unknownNames.size > 0) {
    console.log('---')
    console.log(`日志里有、映射表里没有的技能名：${[...unknownNames.entries()].map(([k, v]) => `${k}×${v}`).join('、')}`)
}
const never = [...genAppeared.keys()].filter((g) => !(genUsedAny.get(g)?.size))
console.log('---')
console.log(`上场过但一次技能都没用出的武将（${never.length}）：${never.join(', ') || '无'}`)
