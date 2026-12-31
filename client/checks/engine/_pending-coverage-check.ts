/**
 * 询问 → 处理器 的覆盖检查。
 *
 * pendingResponseQueue 里的每个询问都靠 skillId 找到结算分支，写法有五种：
 *   1. 响应表 key：`'TYPE|skillId': ...`；
 *   2. 注册表：`registerSkillHandler / Option / UseCase / Response(Matched)`；
 *   3. 选项表：`SKILL_OPTION_HANDLERS` / `AUTO_EXECUTE_HANDLERS`；
 *   4. `handleSkillActivateConfirm` 等 switch 里的 `case 'skillId':`；
 *   5. 通用分支里的 `skillId === 'skillId'` 链。
 *
 * tsc 不会因为某个询问没人接而报错：玩家侧卡在等待，AI 侧被兜底跳过，效果静默消失。
 * 本检查把 src 里所有 `skillId: 'x'` 的写入与上述五种处理分支做差集。
 *
 * 判定顺序（命中即通过）：
 *   1. 存在精确处理器；
 *   2. 机制 id（拼点、装备特效等，见 _skill-id-data.ts）不是技能询问；
 *   3. `<已处理 id>_<已登记后缀>`：同一技能的多段询问共用父处理器；
 *   4. 否则算未覆盖。
 *
 * 分段后缀与机制 id 的登记表与 `_skill-id-check` 共用，避免两边口径分叉。
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MECHANIC_IDS, PHASE_SUFFIXES } from './_skill-id-data'
import { check, finishChecks } from '../harness'

const ROOTS = ['src/engine', 'src/modes', 'src/pages', 'src/components', 'src/store']

/**
 * 不靠 skillId 分派、而由专属 ResponseType 分支（或 mode 参数）处理的询问。
 * 这类询问的 skillId 只用于展示与日志，加一条要写明处理位置，否则就是下一个「问了没人接」。
 */
const TYPE_DISPATCHED = new Map<string, string>([
    ['zhangjiao_leiji', 'ResponseType.SKILL_LEIJI_TARGET 的专属 case（选判定目标）'],
    ['chengpu_chunlao', 'ResponseType.SKILL_PICK_CARD + mode "pile" 的通用分支'],
    ['zhugeke_aocai', 'ResponseType.SKILL_GUANXING_ARRANGE + mode "aocai" 的通用分支（respond-simple.ts / aocai-panel）'],
    ['zhoucang_zhongyong', 'ResponseType.SKILL_ZHONGYONG_GIVE 的专属 case（respond.ts / ai-respond-branches.ts）'],
    ['zhoucang_jie_zhongyong', 'ResponseType.SKILL_ZHONGYONG_GIVE 的专属 case（respond.ts / ai-respond-branches.ts）'],
])

/** 询问点：`skillId: 'x'` */
const ASK_RE = /skillId\s*:\s*(['"])([a-z][a-z0-9_]{2,})\1/g

/** 处理器的五种书写位置 */
const HANDLER_RES: RegExp[] = [
    /(['"])([A-Z_]+)\|([a-z0-9_]+)\1\s*:/g,
    /registerSkill(?:Handler|Option|UseCase)\(\s*(['"])([a-z0-9_]+)\1/g,
    /registerSkillResponse(?:Matched)?\(\s*(?:['"][a-z_]+['"]\s+as\s+any|[A-Za-z0-9_.]+)\s*,\s*(['"])([a-z0-9_]+)\1/g,
    /registerAutoExecute\(\s*(['"])([a-z0-9_]+)\1/g,
    /case\s+(['"])([a-z0-9_]+)\1\s*:/g,
    /skillId\s*===\s*(['"])([a-z0-9_]+)\1/g,
    // 主动技旧 switch 迁入的数组注册表：`["ganning_shen_poxi", useCaseGanningShenPoxi]`
    /^\s*\[(['"])([a-z0-9_]+)\1\s*,\s*[A-Za-z_$]/g,
]

/**
 * 选项表只认「指定缩进的字符串 key」，避免把任意对象 key 当成处理器。
 * 处理器已从 `SKILL_OPTION_HANDLERS` 迁到 `game-actions/options.ts` 的
 * `createOptionHandlers()` 返回对象，那里的 key 是 8 空格缩进。
 */
const TABLE_MARKERS: Array<{ marker: string; indent: number }> = [
    { marker: 'const SKILL_OPTION_HANDLERS', indent: 4 },
    { marker: 'const AUTO_EXECUTE_HANDLERS', indent: 4 },
    { marker: 'export function createOptionHandlers', indent: 8 },
    { marker: 'const CONFIRM_CASE_HANDLERS', indent: 4 },
]

const files: string[] = []
function walk(rel: string): void {
    const dir = join(process.cwd(), rel)
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) walk(join(rel, entry.name))
        else if (/\.tsx?$/.test(entry.name)) files.push(`${rel}/${entry.name}`)
    }
}
for (const root of ROOTS) walk(root)

const handled = new Set<string>()
const asked = new Map<string, string[]>()

// 技能 id 常被写成模块常量再注册（`const ZUIFENG = 'zhouyu_mou_zuifeng'` +
// `registerSkillHandler(ZUIFENG, …)`），只认字面量会把这类实现误判成「问了没人接」。
// 先扫一遍常量别名，注册点引用别名时按别名的字面值记处理器。
const aliases = new Map<string, string>()
for (const file of files) {
    const src = readFileSync(join(process.cwd(), file), 'utf8')
    for (const m of src.matchAll(/const\s+([A-Z][A-Z0-9_]*)\s*=\s*['"]([a-z][a-z0-9_]{2,})['"]/g)) {
        aliases.set(m[1], m[2])
    }
}
const ALIAS_REGISTRATION_RES: RegExp[] = [
    /registerSkill(?:Handler|Option|UseCase)\(\s*([A-Z][A-Z0-9_]*)/g,
    /registerSkillResponse(?:Matched)?\(\s*[A-Za-z0-9_.]+\s*,\s*([A-Z][A-Z0-9_]*)/g,
]

for (const file of files) {
    // `registerSkillXVariable({ skillId: 'x', ... })` 与 `resolveSkillX(..., 'x', ...)` 是技能 X 值登记表，
    // 不是 pending 询问；剔除整段调用，避免其 `skillId:` 字段被 ASK_RE 误当成询问点。
    const src = readFileSync(join(process.cwd(), file), 'utf8')
        .replace(/registerSkillXVariable\(\{[\s\S]*?\}\)/g, '')
    const lines = src.split('\n')
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]
        ASK_RE.lastIndex = 0
        let ask: RegExpExecArray | null
        while ((ask = ASK_RE.exec(line))) {
            const id = ask[2]
            const locs = asked.get(id) ?? []
            locs.push(`${file}:${i + 1}`)
            asked.set(id, locs)
        }
        for (const re of HANDLER_RES) {
            re.lastIndex = 0
            let m: RegExpExecArray | null
            while ((m = re.exec(line))) {
                // 响应表 key 的 id 在第 3 组，其余在第 2 组
                const id = (m[3] ?? m[2]) as string
                if (id) handled.add(id)
            }
        }
        for (const re of ALIAS_REGISTRATION_RES) {
            re.lastIndex = 0
            let m: RegExpExecArray | null
            while ((m = re.exec(line))) {
                const resolved = aliases.get(m[1])
                if (resolved) handled.add(resolved)
            }
        }
        for (const { marker, indent } of TABLE_MARKERS) {
            if (!line.includes(marker)) continue
            const keyRe = new RegExp(`^ {${indent}}(['"])([a-z0-9_]+)\\1\\s*:`)
            let depth = 0
            for (let j = i; j < lines.length; j++) {
                depth += (lines[j].match(/\{/g) || []).length - (lines[j].match(/\}/g) || []).length
                const key = lines[j].match(keyRe)
                if (key) handled.add(key[2])
                if (j > i && depth === 0) break
            }
        }
    }
}

const handledByPrefix = [...handled].sort((a, b) => b.length - a.length)
const missing: Array<{ id: string; locs: string[] }> = []
for (const [id, locs] of asked) {
    if (handled.has(id) || MECHANIC_IDS.has(id) || TYPE_DISPATCHED.has(id)) continue
    const parent = handledByPrefix.find((k) => id.startsWith(`${k}_`))
    if (parent && PHASE_SUFFIXES.has(id.slice(parent.length + 1))) continue
    missing.push({ id, locs: locs.slice(0, 3) })
}

check(
    `扫描 ${files.length} 个文件的 ${asked.size} 个询问 id，命中 ${handled.size} 个处理器 id`,
    asked.size > 0 && handled.size > 0,
    '没有扫到询问或处理器，说明 ASK_RE / HANDLER_RES 与源码写法已脱节',
)
check(
    '每个询问都能找到处理它的分支（响应表 / 注册表 / 选项表 / case / skillId 比较）',
    missing.length === 0,
    missing.length === 0
        ? undefined
        : missing
              .sort((a, b) => a.id.localeCompare(b.id))
              .map((m) => `${m.id} ← ${m.locs.join(' ')}`)
              .join('\n        '),
)

finishChecks('询问覆盖检查')
