#!/usr/bin/env node
/**
 * 接线基线生成器：把 `probe:general --json` 的结果写成 `checks/engine/ai-wiring-baseline.ts`。
 *
 * 为什么要有脚本而不是手抄：全池 372 名武将、200 个主动技，手抄既漏又不可复核；
 * 探针的判定口径（技能名去 ☆/★、限定/觉醒不计零触发）也只有脚本能原样复刻。
 *
 * 用法：
 *   node scripts/run-engine-checks.mjs checks/engine/_general-probe.ts --limit=500 --games=2 \
 *     --json=.batch/probe-brawl.json
 *   node scripts/gen-wiring-baseline.mjs .batch/probe-brawl.json [补跑.json ...]
 *
 * 多份 JSON 按武将 id 合并（后者覆盖前者，用于「并行批次只补了几名武将」的场景）；
 * 已经不在 `generals.ts` 里的武将自动剔除并打印，避免基线留死条目。
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const files = process.argv.slice(2)
if (files.length === 0) {
    console.error('用法：node scripts/gen-wiring-baseline.mjs <probe.json> [补跑.json ...]')
    process.exit(2)
}

const merged = new Map()
let games = 0
let seat = 'auto'
for (const file of files) {
    const data = JSON.parse(readFileSync(resolve(file), 'utf8'))
    games = Math.max(games, Number(data.games ?? 0))
    seat = data.seat ?? seat
    for (const row of data.rows ?? []) merged.set(row.id, row)
}

// generals.ts 是武将是否存在、是否还在池里的唯一真相；探针快照里的旧 id 直接丢掉
const generalsText = readFileSync(resolve('src/engine/generals.ts'), 'utf8')
const dropped = []
for (const id of [...merged.keys()]) {
    if (!new RegExp(`id: '${id}'`).test(generalsText)) {
        merged.delete(id)
        dropped.push(id)
    }
}

const rows = [...merged.values()].sort((a, b) => a.id.localeCompare(b.id))
const probed = rows.map((r) => r.id)

let activeTotal = 0
const zeros = []
for (const r of rows) {
    activeTotal += (r.skills ?? []).filter((s) => s.type === 'active').length
    for (const id of r.activeSilentIds ?? []) {
        const meta = (r.skills ?? []).find((s) => s.id === id)
        zeros.push({ id, name: meta?.name ?? id, general: r.id, generalName: r.name })
    }
}
zeros.sort((a, b) => a.id.localeCompare(b.id))

// 分诊原因：已有基线里的条目原样保留，新出现的先写「未接入（未复核）」，逼着复核一次
const baselinePath = resolve('checks/engine/ai-wiring-baseline.ts')
const previous = new Map()
try {
    const text = readFileSync(baselinePath, 'utf8')
    const block = text.match(/ZERO_TRIGGER_TRIAGE[^{]*\{([\s\S]*?)\n\}/)?.[1] ?? ''
    for (const m of block.matchAll(/^\s{4}([a-z0-9_]+):\s*'([^']*)'/gm)) previous.set(m[1], m[2])
} catch { /* 首次生成 */ }

const wrap = (list, per = 4) => {
    const lines = []
    for (let i = 0; i < list.length; i += per) {
        lines.push(`    ${list.slice(i, i + per).map((x) => `'${x}'`).join(', ')},`)
    }
    return lines.join('\n')
}

const triageLines = zeros
    .map((z) => {
        const reason = previous.get(z.id) ?? '未接入（未复核）'
        return `    ${z.id}: '${reason}', // ${z.generalName}【${z.name}】`
    })
    .join('\n')

const kept = zeros.filter((z) => previous.has(z.id)).length

const out = `/**
 * 接线基线：乱斗池「主动技零触发」的登记表。
 *
 * 为什么需要这张表：AI 的技能接线靠手写分支，没接好的技能在对局里只有一个表现——一次都不发动。
 * 但「有没有接上」只能靠 \`probe:general\` 跑对局才知道，它不能进 CI（全池 2 局约 20 分钟）。
 * 所以把探针结论固化成基线，让检查做四件成本为零的事：
 *   ① 池里每名武将都在基线里 —— 新武将进池不跑探针会红；
 *   ② 基线里的武将仍在池里 —— 改名/下架要同步，否则表与代码脱节；
 *   ③ 池内主动技总数与基线一致 —— 给老武将加主动技不重跑也会红；
 *   ④ 零触发分诊与探针输出一一对应、原因合法 —— TODO 与死键都会红。
 *
 * 重新生成（生成器会保留已有分诊原因，只给新出现的零触发写「未接入（未复核）」）：
 *   node scripts/run-engine-checks.mjs checks/engine/_general-probe.ts --limit=500 --games=2 --json=.batch/probe-brawl.json
 *   node scripts/gen-wiring-baseline.mjs .batch/probe-brawl.json
 *
 * 口径提醒（实测踩过）：\`--games=2\` 会把「低频技能」误报成「未接入」——首轮 8 条零触发里
 * 4 条在 4 局复核时就有触发（三陈 13 / 力激 2 / 刚鲠 2 / 挑衅 14），只有 4 条 4 局仍为 0。
 * 所以分诊先按 \`--games=4\` 复核，判为 \`未接入\` 才算缺陷；\`低频\` 必须写明复核局数与次数。
 */
export const PROBE_GAMES = ${games}
export const PROBE_SEAT = '${seat}'

/** 探针覆盖到的乱斗池武将（顺序无关，检查按集合比对） */
export const PROBED_GENERALS: readonly string[] = [
${wrap(probed)}
]

/** 池内主动技（type === active）总数：给老武将加一个主动技就会变，逼着重跑探针 */
export const POOL_ACTIVE_SKILLS = ${activeTotal}

/** 探针实测报出的「主动技零触发」技能 id（原样记录，分诊表不得多也不得少） */
export const ZERO_TRIGGER: readonly string[] = [
${wrap(zeros.map((z) => z.id))}
]

/**
 * 主动技零触发的分诊：键是技能 id，值是「为什么它零触发」。四类答案，都不许写 TODO：
 *   - \`未接入\`：引擎有实现、AI 没报价 → 这是缺陷，应该尽快消掉；
 *   - \`阶段询问型\`：不进候选层，走 askSkill；探针几局没到那个阶段；
 *   - \`已接线（通用报价）\`：候选层没有显式技能 id，但通用报价路径能发；单将复核过计数为正；
 *   - \`低频\`：条件收敛，两局撞不上；必须写明复核局数与次数。
 */
export const ZERO_TRIGGER_TRIAGE: Readonly<Record<string, string>> = {
${triageLines}
}
`

writeFileSync(baselinePath, out, 'utf8')
console.log(`武将 ${probed.length} 名，主动技 ${activeTotal} 个，零触发 ${zeros.length} 条（沿用旧分诊 ${kept} 条）`)
if (dropped.length > 0) console.log(`已剔除不在 generals.ts 的旧条目：${dropped.join(', ')}`)
for (const z of zeros) console.log(`  ${z.general}(${z.generalName}) ${z.name} -> ${z.id}`)
