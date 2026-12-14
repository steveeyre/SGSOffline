/**
 * 技能询问点的发动率（对应痛点「武将不会用」）。
 *
 * 埋点：ai-respond 的 SKILL_ACTIVATE_CONFIRM 分支现在会把每次询问写进 aiState.lastSkillTrace，
 * 经 selfplay-loop 透到 onDecision 的 `skill`。options 固定为 confirm/decline，
 * chosen 取引擎实际收到的 action。
 *
 * 产出：每个技能的询问次数、发动次数、放弃率。放弃率高且无代价的技能值得人工复核。
 *
 * 用法：node scripts/run-engine-checks.mjs checks/engine/_skill-usage.ts -- --seeds=1000,... --max=150
 */
import { Faction } from 'sgsoffline-shared'
import { runSelfPlayGame } from '../../src/engine/selfplay'

function arg(name: string, fallback: string): string {
    const hit = process.argv.find((x) => x.startsWith(`--${name}=`))
    return hit ? hit.slice(name.length + 3) : fallback
}

const seeds = arg('seeds', '1000').split(',').map(Number)
const maxSteps = Number(arg('max', '150'))

type Stat = { asked: number; activated: number; noOptions: number; noOptionsActivated: number }
const stats = new Map<string, Stat>()
let total = 0

for (const seed of seeds) {
    runSelfPlayGame(seed, Faction.WARM, {
        maxSteps,
        onSnapshot: () => {},
        onDecision: (d: any) => {
            const s = d.skill
            if (!s) return
            const id = String(s.skillId ?? '?')
            const cur = stats.get(id) ?? { asked: 0, activated: 0, noOptions: 0, noOptionsActivated: 0 }
            const activated = !String(s.chosen ?? '').includes('decline')
            cur.asked++
            total++
            if (activated) cur.activated++
            // 不带 options 的询问才会落到 respondSkillActivateConfirm 的默认 decline；
            // 带 options 的已被 pickSkillOptionRaw 的 default 分支按语义打分，不能算「不会用」。
            if (s.hasOptions === false) {
                cur.noOptions++
                if (activated) cur.noOptionsActivated++
            }
            stats.set(id, cur)
        },
    })
}

const rows = [...stats.entries()]
    .map(([id, v]) => ({ id, ...v, rate: v.asked ? v.activated / v.asked : 0 }))
    .sort((a, b) => a.rate - b.rate || b.asked - a.asked)

const noOptSkills = rows.filter((r) => r.noOptions > 0)
const deadSkills = noOptSkills.filter((r) => r.noOptionsActivated === 0)

console.log(`样本：${seeds.length} 局 / 上限 ${maxSteps} 步，技能询问 ${total} 次，涉及 ${rows.length} 个技能`)
console.log(`其中「不带 options」（走默认 decline 的路径）涉及 ${noOptSkills.length} 个技能，`
    + `一次都没发动过的 ${deadSkills.length} 个：${deadSkills.map((r) => r.id).join(', ') || '无'}`)
console.log('技能 id                        询问  发动  发动率  无选项询问  无选项发动')
for (const r of rows.slice(0, 40)) {
    console.log(`${r.id.padEnd(30)} ${String(r.asked).padStart(4)} ${String(r.activated).padStart(5)}  ${(r.rate * 100).toFixed(0).padStart(3)}%  ${String(r.noOptions).padStart(9)}  ${String(r.noOptionsActivated).padStart(9)}`)
}
console.log('---')
console.log('口径：一次 SKILL_ACTIVATE_CONFIRM 询问记一次 asked；chosen 不含 decline 记一次 activated。')
console.log('hasOptions=false 表示引擎没给选项表，这类询问没有专属分支时一定吃默认 decline，是「不会用」的真嫌疑面。')
