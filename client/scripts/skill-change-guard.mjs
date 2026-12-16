#!/usr/bin/env node
/**
 * P4 变更联动守卫：改了技能实现代码，就找出受影响的技能 + 对应 checks 文件；
 * `--run` 直接把这批 checks 跑一遍。找不到对应断言会以非零退出码拦住。
 *
 * 用法（在 client/ 下）：
 *   node scripts/skill-change-guard.mjs                    # 看 git 改动（未提交 + 未跟踪）
 *   node scripts/skill-change-guard.mjs --files=src/engine/game-actions/caoshuang-skills.ts
 *   node scripts/skill-change-guard.mjs --run              # 找出后逐个跑对应 checks
 *
 * 映射来源：skill-spec.tsv 的 asserted 行（assert 标签 → checks 文件）；
 * 未进条款表的技能退回 skill_id 字面量搜索；都没有则报「未找到对应断言」。
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const clientDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const repoRoot = resolve(clientDir, '..')
const argv = process.argv.slice(2)
const readArg = (name) => {
    const eq = argv.find((a) => a.startsWith(`--${name}=`))
    if (eq) return eq.slice(name.length + 3)
    const at = argv.indexOf(`--${name}`)
    if (at >= 0 && argv[at + 1] && !argv[at + 1].startsWith('--')) return argv[at + 1]
    return undefined
}
const run = argv.includes('--run')
const filesArg = readArg('files')

const git = (args) => {
    const r = spawnSync('git', ['-C', repoRoot, ...args], { encoding: 'utf8' })
    return { ok: r.status === 0, out: (r.stdout ?? '').trim(), err: (r.stderr ?? '').trim() }
}
const toRepoRel = (p) => {
    const abs = isAbsolute(p) ? p : resolve(process.cwd(), p)
    const rel = relative(repoRoot, abs).replace(/\\/g, '/')
    if (rel.startsWith('..')) return p.replace(/\\/g, '/')
    return rel
}
const toClientRel = (p) => {
    const abs = isAbsolute(p) ? p : resolve(clientDir, p)
    return relative(clientDir, abs).replace(/\\/g, '/')
}

// 所有技能 id：直接用文本锁基线当全集，避免再解析 generals.ts 的对象结构
const baselinePath = join(clientDir, 'checks', 'data', 'skill-text-baseline.json')
if (!existsSync(baselinePath)) {
    console.error('缺少 checks/data/skill-text-baseline.json，先跑 _skill-text-lock-check --write-baseline')
    process.exit(2)
}
const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'))
const knownIds = new Set(Object.keys(baseline.skills ?? {}))
if (knownIds.size === 0) {
    console.error('skill-text-baseline.json 里没有技能 id')
    process.exit(2)
}

// 条款表：skill_id → assert 标签列表（只收 asserted；engine 档走共用标签）
const specPath = join(clientDir, 'checks', 'data', 'skill-spec.tsv')
const specRows = []
for (const line of readFileSync(specPath, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    if (!line.trim() || line.startsWith('#') || line.startsWith('skill_id\t')) continue
    const cells = line.split('\t')
    if (cells.length === 7) specRows.push({ skillId: cells[0], kind: cells[2], assert: cells[5], state: cells[6] })
}
const assertsBySkill = new Map()
for (const row of specRows) {
    if (row.state !== 'asserted' || row.assert === '-') continue
    if (!assertsBySkill.has(row.skillId)) assertsBySkill.set(row.skillId, new Set())
    assertsBySkill.get(row.skillId).add(row.assert)
}

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name)
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : walk(p)
    return /\.(ts|mjs|cjs)$/.test(e.name) ? [p] : []
})
const checkFiles = walk(join(clientDir, 'checks'))
const checkSource = new Map(checkFiles.map((f) => [f, readFileSync(f, 'utf8')]))

// 改动的文件列表
let candidateFiles = []
if (filesArg) {
    candidateFiles = filesArg.split(',').map((s) => s.trim()).filter(Boolean).map(toRepoRel)
} else {
    const diff = git(['diff', '--name-only', 'HEAD'])
    const untracked = git(['ls-files', '--others', '--exclude-standard'])
    candidateFiles = [
        ...(diff.ok ? diff.out.split(/\r?\n/).filter(Boolean) : []),
        ...(untracked.ok ? untracked.out.split(/\r?\n/).filter(Boolean) : []),
    ]
}
const skillFiles = [...new Set(candidateFiles)].filter((f) =>
    f.startsWith('client/src/engine/') && f.endsWith('.ts') && !f.endsWith('.d.ts'))
if (skillFiles.length === 0) {
    console.log('没有改动的技能实现文件（client/src/engine/**/*.ts）')
    process.exit(0)
}

const tokenRe = /\b[a-z][a-z0-9_]{2,}\b/g
const extractIds = (text) => {
    const ids = new Set()
    for (const m of text.matchAll(tokenRe)) if (knownIds.has(m[0])) ids.add(m[0])
    return ids
}

const affected = new Map() // skillId -> Set(repo/check file rel)
const fileNotes = []
for (const file of skillFiles) {
    let ids = new Set()
    const diff = git(['diff', '-U8', 'HEAD', '--', file])
    if (diff.ok && diff.out) {
        // 按 hunk 取上下文，只有真正有 +/- 行的 hunk 才算改动
        for (const hunk of diff.out.split(/^@@/m).slice(1)) {
            const lines = hunk.split(/\r?\n/).slice(1)
            if (!lines.some((l) => (l.startsWith('+') || l.startsWith('-')) && !l.startsWith('+++') && !l.startsWith('---'))) continue
            for (const id of extractIds(lines.join('\n'))) ids.add(id)
        }
    } else {
        // 未跟踪文件或显式传入但无 git diff：扫全文
        const abs = join(repoRoot, file)
        if (existsSync(abs)) ids = extractIds(readFileSync(abs, 'utf8'))
    }
    if (ids.size === 0) {
        // 改动行里没出现具体 id（如只改了公共 helper 调用）：退化为整文件涉及的技能
        const abs = join(repoRoot, file)
        if (existsSync(abs)) ids = extractIds(readFileSync(abs, 'utf8'))
    }
    if (ids.size === 0) fileNotes.push(`${file}：未识别到技能 id（公共代码/仅结构改动）`)
    for (const id of ids) {
        if (!affected.has(id)) affected.set(id, new Set())
        affected.get(id).add(file)
    }
}

console.log(`变更文件：${skillFiles.length} 个`)
for (const f of skillFiles) console.log(`  - ${f}`)
for (const n of fileNotes) console.log(`  · ${n}`)
if (affected.size === 0) {
    console.log('没有识别到受影响的技能 id；若改的是公共引擎机制，请手动跑对应 checks（如 _checks-engine-rules）')
    process.exit(0)
}

const checkedBy = new Map()
const uncovered = []
for (const id of [...affected.keys()].sort()) {
    const files = new Set()
    const labels = assertsBySkill.get(id)
    if (labels) {
        for (const [file, src] of checkSource) {
            if (file.endsWith('_skill-spec-check.ts')) continue
            for (const label of labels) {
                if (src.includes(label)) { files.add(toClientRel(file)); break }
            }
        }
    }
    if (files.size === 0) {
        for (const [file, src] of checkSource) {
            if (file.endsWith('_skill-spec-check.ts')) continue
            if (src.includes(`'${id}'`) || src.includes(`"${id}"`) || src.includes('`' + id + '`')) {
                files.add(toClientRel(file))
            }
        }
    }
    if (files.size === 0) uncovered.push(id)
    else checkedBy.set(id, files)
}

console.log(`\n受影响技能：${affected.size} 个`)
for (const id of [...affected.keys()].sort()) {
    const files = checkedBy.get(id)
    console.log(`  - ${id}【${affected.get(id).size} 文件改动】：${files ? [...files].join(', ') : '未找到对应断言'}`)
}

let failed = false
if (uncovered.length > 0) {
    failed = true
    console.error(`\n未找到对应断言的技能：${uncovered.join('、')}`)
    console.error('改技能代码前请先在 checks/engine 里补含技能名的 check 断言，并在 skill-spec.tsv 登记条款（asserted 或 engine）。')
}

const allCheckFiles = [...new Set([...checkedBy.values()].flatMap((s) => [...s]))].sort()
if (run && allCheckFiles.length > 0) {
    console.log(`\n运行 ${allCheckFiles.length} 个对应 checks 文件……`)
    for (const file of allCheckFiles) {
        console.log(`\n── ${file} ──`)
        const r = spawnSync(process.execPath, [join(clientDir, 'scripts', 'run-engine-checks.mjs'), file], {
            cwd: clientDir, stdio: 'inherit',
        })
        if ((r.status ?? 1) !== 0) failed = true
    }
}
process.exit(failed ? 1 : 0)