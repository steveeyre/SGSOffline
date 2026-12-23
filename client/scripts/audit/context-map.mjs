import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = process.cwd()
const WRITE = process.argv.includes('--write')

const files = []
const walk = (d) => {
    for (const e of readdirSync(d)) {
        const p = join(d, e)
        if (statSync(p).isDirectory()) walk(p)
        else if (p.endsWith('.ts') || p.endsWith('.tsx')) files.push(p)
    }
}
walk(join(ROOT, 'src'))

const ctxSrc = readFileSync(join(ROOT, 'src/engine/pending-context.ts'), 'utf8')
// 只取 PendingContext 本体的字段：从类型声明左花括号开始按深度 1 收集，
// 不把 PendingSkillOption / ShefuResumeContext 的字段算成上下文键（与 _context-keys-check 同口径）。
const ctxFieldNames = (src) => {
    const start = src.search(/export type PendingContext = \{/)
    if (start < 0) return []
    const open = src.indexOf('{', start)
    const out = []
    let depth = 0
    for (const line of src.slice(open).split('\n')) {
        const field = /^\s+([A-Za-z_][A-Za-z0-9_]*)\?:/.exec(line)
        if (depth === 1 && field) out.push(field[1])
        const code = line.replace(/\/\/.*$/, '').replace(/'(?:[^'\\]|\\.)*'/g, "''")
        for (const ch of code) {
            if (ch === '{') depth += 1
            else if (ch === '}') depth -= 1
        }
        if (depth === 0) break
    }
    return [...new Set(out)]
}
const fields = ctxFieldNames(ctxSrc)

// 技能 id 集合：注册调用里的裸字符串 + skillId: '...'
const ids = new Set()
for (const f of files) {
    const text = readFileSync(f, 'utf8')
    for (const m of text.matchAll(/register(?:SkillHandler|SkillResponse|SkillResponseMatched|SkillOption|AutoExecute)\(\s*(?:ResponseType\.[A-Z_]+,\s*)?'([a-z0-9_]+)'/g)) ids.add(m[1])
    for (const m of text.matchAll(/skillId: '([a-z0-9_]+)'/g)) ids.add(m[1])
    for (const m of text.matchAll(/guardSkill\('([a-z0-9_]+)'/g)) ids.add(m[1])
}
// generals.ts 里的技能 id（如 luotong_jinjian）：注册调用用的是阶段名，不是技能 id
const generalsSrc = readFileSync(join(ROOT, 'src/engine/generals.ts'), 'utf8')
for (const m of generalsSrc.matchAll(/id: '([a-z0-9_]+)'/g)) ids.add(m[1])

const idList = [...ids].filter((id) => id.includes('_')).sort((a, b) => b.length - a.length)
// 武将 id：变体共享族（界吕布 / 谋吕布共用一份利驭实现）按 `<武将>_<技能名>` 前缀，
// 用武将 id 而非某个变体的技能 id，避免把共用实现判给其中一版。
const generalIds = [...new Set([...generalsSrc.matchAll(/id: '([a-z0-9_]+)',\s*name: '[^']+',\s*maxHp:/g)].map((m) => m[1]))]
    .sort((a, b) => b.length - a.length)
const prefixed = (f) => idList.some((id) => f.startsWith(`${id}_`)) || generalIds.some((id) => f.startsWith(`${id}_`))
const unprefixed = fields.filter((f) => !prefixed(f))

// 白名单：询问协议词与响应链公共语义（checks/data/ctx-shared.txt，人工维护）。
// 它们不属于任何单个技能，强行前缀化只会让读者误以为归某个武将，所以基线里单独扣掉，
// 剩下的才是「真·待还」。
const sharedPath = join(ROOT, 'checks/data/ctx-shared.txt')
let shared = new Set()
try {
    shared = new Set(readFileSync(sharedPath, 'utf8').split(/\r?\n/).map((s) => s.trim()).filter(Boolean))
} catch {
    shared = new Set()
}
const pending = unprefixed.filter((f) => !shared.has(f))

console.log(`context 字段 ${fields.length} 个；以技能 id 开头 ${fields.length - unprefixed.length}；`
    + `白名单 ${unprefixed.length - pending.length}；待还 ${pending.length}`)
console.log(`技能 id ${ids.size} 个（含下划线的 ${idList.length} 个可用于前缀判定）`)

if (WRITE) {
    writeFileSync(join(ROOT, 'checks/data/ctx-unprefixed.txt'), pending.join('\n') + '\n')
    console.log(`已写入 checks/data/ctx-unprefixed.txt（${pending.length} 行，已扣除白名单）`)
} else {
    console.log('（只读；加 --write 才更新基线文件）')
}

// --dist：待还字段挂在哪。给接手的人一张地图，而不是 800 行名单。
if (process.argv.includes('--dist')) {
    const ctxPath = join(ROOT, 'src/engine/pending-context.ts')
    const src = new Map(files.map((f) => [f, readFileSync(f, 'utf8')]))
    const ownersOf = (field) => {
        const out = new Set()
        for (const [file, text] of src) {
            if (file === ctxPath || !new RegExp(`\\b${field}\\b`).test(text)) continue
            out.add(file.replace(ROOT + '\\', '').replace(/\\/g, '/'))
        }
        return out
    }
    const bucket = new Map()
    let loose = 0
    for (const f of unprefixed) {
        const owners = ownersOf(f)
        if (owners.size !== 1) { loose++; continue }
        const only = [...owners][0]
        bucket.set(only, (bucket.get(only) ?? 0) + 1)
    }
    console.log(`\n只出现在 1 个文件的待还字段 ${unprefixed.length - loose} 个；跨文件 ${loose} 个`)
    console.log('字段最集中的 15 个文件（括号内是该文件独占的待还字段数）：')
    for (const [file, n] of [...bucket.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15)) console.log(`  ${n}  ${file}`)
}
