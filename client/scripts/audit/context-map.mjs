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
const fields = [...new Set([...ctxSrc.matchAll(/^\s+([A-Za-z_][A-Za-z0-9_]*)\?:/gm)].map((m) => m[1]))]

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
const prefixed = (f) => idList.some((id) => f.startsWith(`${id}_`))
const unprefixed = fields.filter((f) => !prefixed(f))

console.log(`context 字段 ${fields.length} 个；以技能 id 开头 ${fields.length - unprefixed.length}；未带前缀 ${unprefixed.length}`)
console.log(`技能 id ${ids.size} 个（含下划线的 ${idList.length} 个可用于前缀判定）`)

if (WRITE) {
    writeFileSync(join(ROOT, 'checks/data/ctx-unprefixed.txt'), unprefixed.join('\n') + '\n')
    console.log(`已写入 checks/data/ctx-unprefixed.txt（${unprefixed.length} 行）`)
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
