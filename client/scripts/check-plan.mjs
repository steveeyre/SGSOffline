#!/usr/bin/env node
/**
 * 只打印不执行：根据改动文件规划最小检查组合（先定向，再全量收口）。
 *
 * 用法（仓库根目录或 client/ 下均可）：
 *   npm run check:plan                          # 读取 git status 的改动/未跟踪文件
 *   npm run check:plan -- --files=a.ts,b.ts     # 只看指定文件
 *   npm run check:plan -- --json                # 机器可读输出
 *
 * 说明：定向映射覆盖常见入口（契约/手册/标签/原画/UI/条款/技能改动守卫的受影响技能），
 * 最终提交前仍以 `npm run check` 为收口；本脚本不会修改文件，也不会执行检查。
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const clientDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const repoDir = resolve(clientDir, '..')
const argv = process.argv.slice(2)
const jsonMode = argv.includes('--json')
const filesArg = argv.find((a) => a.startsWith('--files='))?.slice('--files='.length)

const manifest = JSON.parse(readFileSync(join(clientDir, 'checks-manifest.json'), 'utf8'))
const manifestByEntry = new Map(manifest.map((m) => [m.entry, m]))

const warnings = []
const warningsSet = new Set()
const warn = (msg) => {
    if (!warningsSet.has(msg)) { warningsSet.add(msg); warnings.push(msg) }
}
const normalizeFile = (raw, base = repoDir) => {
    let p = raw.trim().replace(/^"|"$/g, '').replace(/\\/g, '/')
    if (!p) return ''
    if (!p.startsWith('client/') && !p.startsWith('docs/') && !p.startsWith('shared/')
        && !p.startsWith('.github/') && p !== 'AGENTS.md' && p !== 'README.md'
        && p !== 'CLAUDE.md' && p !== 'CHANGELOG.md' && p !== 'package.json' && p !== '.gitignore') {
        const inClient = join(clientDir, p)
        if (existsSync(inClient) || p.startsWith('src/') || p.startsWith('checks/') || p.startsWith('scripts/') || p.startsWith('public/')) {
            p = `client/${p}`
        }
    }
    if (p.startsWith('client/') || p.startsWith('docs/') || p.startsWith('shared/') || p.startsWith('.github/')
        || ['AGENTS.md', 'README.md', 'CLAUDE.md', 'CHANGELOG.md', 'package.json', '.gitignore'].includes(p)) {
        return p
    }
    const rel = relative(repoDir, resolve(base, raw.trim().replace(/^"|"$/g, ''))).replace(/\\/g, '/')
    return rel.startsWith('..') ? p : rel
}

let files = []
if (filesArg !== undefined) {
    files = filesArg.split(',').map((f) => normalizeFile(f)).filter(Boolean)
} else {
    const r = spawnSync('git', ['-C', repoDir, 'status', '--porcelain'], { encoding: 'utf8' })
    if (r.status !== 0) {
        console.error('无法读取 git status，请确认在仓库内运行，或用 --files=... 指定文件')
        process.exit(1)
    }
    for (const line of (r.stdout ?? '').split(/\r?\n/)) {
        if (!line.trim()) continue
        let p = line.slice(3).trim()
        if (p.includes(' -> ')) p = p.split(' -> ').pop().trim()
        p = normalizeFile(p, repoDir)
        if (p) files.push(p)
    }
}
files = [...new Set(files)].sort()

const checks = new Set()
const addEntry = (needle) => {
    if (!needle) return
    if (manifestByEntry.has(needle)) { checks.add(needle); return }
    const hits = manifest.filter((m) => m.entry.includes(needle)).map((m) => m.entry)
    for (const h of hits) checks.add(h)
    if (!hits.length) warn(`清单里没有匹配的检查：${needle}`)
}
const addMany = (needles) => needles.forEach(addEntry)

const checkFilesCache = (() => {
    let list = null
    const walk = (dir) => {
        const out = []
        if (!existsSync(dir)) return out
        for (const ent of readdirSync(dir, { withFileTypes: true })) {
            const abs = join(dir, ent.name)
            if (ent.isDirectory()) out.push(...walk(abs))
            else if (/\.ts$/.test(ent.name)) out.push(abs)
        }
        return out
    }
    return () => {
        if (!list) {
            list = walk(join(clientDir, 'checks')).map((abs) => ({
                abs,
                rel: relative(clientDir, abs).replace(/\\/g, '/'),
                text: readFileSync(abs, 'utf8'),
            }))
        }
        return list
    }
})()
const findChecksReadingFile = (basename) => {
    const hits = []
    for (const f of checkFilesCache()) {
        if (f.text.includes(basename)) {
            const entry = f.rel
            if (manifestByEntry.has(entry)) hits.push(entry)
        }
    }
    return hits
}

let needTypecheck = false
let needSelfplay = false
let needRegression = false
const engineFiles = []
const changedCheckFiles = []

for (const f of files) {
    if (f.startsWith('client/src/') || f.startsWith('client/checks/') || f.startsWith('shared/src/')) needTypecheck = true

    if (f === 'CHANGELOG.md' || f === 'README.md' || f === 'package.json'
        || f === 'client/package.json' || f === 'shared/package.json' || f === 'package-lock.json') {
        addEntry('checks/repo/_version-check.ts')
    }
    if (f === 'AGENTS.md' || f === 'README.md' || f === 'CLAUDE.md' || f === '.github/copilot-instructions.md'
        || f === 'package.json' || f === 'client/package.json' || f === '.github/workflows/ci.yml') {
        addMany(['checks/repo/_doc-links-check.ts', 'checks/repo/_ai-onboarding-check.ts'])
    }
    if (f === 'docs/README.md' || f.startsWith('docs/design/')) {
        addEntry('checks/repo/_doc-links-check.ts')
    }
    if (f === 'docs/design/arch-trigger-model.md') addEntry('checks/repo/_skill-map-check.ts')
    if (f.startsWith('docs/handbook/')) addEntry('checks/repo/_handbook-check.ts')
    if (f.startsWith('docs/general-tags/')) addEntry('checks/engine/_position-check.ts')
    if (f.startsWith('client/public/generals/')) addEntry('checks/repo/_images-check.ts')

    if (f.startsWith('client/checks/data/')) {
        const base = f.split('/').pop()
        // 已知数据文件的精确归属；其余按“哪个检查读取了这个数据文件”反查
        if (base === 'skill-spec.tsv') {
            addMany(['checks/repo/_skill-spec-check.ts', 'checks/repo/_skill-assert-coverage-check.ts'])
        } else if (base === 'skill-text-baseline.json') {
            addEntry('checks/repo/_skill-text-lock-check.ts')
        } else if (base === 'skill-assert-baseline.json') {
            addEntry('checks/repo/_skill-assert-coverage-check.ts')
        } else if (base === 'skill-smoke-baseline.json') {
            addEntry('checks/repo/_skill-smoke-check.ts')
        }
        for (const hit of findChecksReadingFile(base)) checks.add(hit)
    }
    if (f.startsWith('client/checks/')) {
        const rel = f.slice('client/'.length)
        const isDataLike = /(?:-data|baseline)\.ts$/.test(rel) || rel === 'checks/harness.ts'
        if (manifestByEntry.has(rel)) addEntry(rel)
        else if (rel.endsWith('.ts') && !isDataLike) {
            changedCheckFiles.push(f)
            warn(`新增/未登记检查片：${f}（请在 client/checks-manifest.json 登记并单跑确认）`)
        }
        if (rel === 'checks/engine/_skill-id-data.ts') addEntry('checks/engine/_skill-id-check.ts')
        if (rel === 'checks/engine/_variant-text-data.ts') addEntry('checks/engine/_variant-check.ts')
        if (rel === 'checks/engine/ai-wiring-baseline.ts') addEntry('checks/engine/_wiring-gate-check.ts')
        if (rel === 'checks/harness.ts') warn('checks/harness.ts 是共享夹具：变更可能影响全部检查，定向跑后务必全量 npm run check')
    }
    if (f.startsWith('client/scripts/')) {
        if (f.endsWith('gen-general-handbook.mjs')) addEntry('checks/repo/_handbook-check.ts')
        if (f.endsWith('gen-general-tags.mjs')) addEntry('checks/engine/_position-check.ts')
        if (f.endsWith('where.mjs') || f.endsWith('check-plan.mjs') || f.endsWith('skill-change-guard.mjs')) {
            addEntry('checks/repo/_ai-onboarding-check.ts')
        }
    }
    if (f.startsWith('shared/src/')) {
        addMany(['checks/engine/_checks-core.ts', 'checks/engine/_import-guard-check.ts'])
    }
    if (f.startsWith('client/src/')) {
        const rel = f.slice('client/'.length)
        if (rel === 'src/engine/generals.ts') {
            addMany([
                'checks/engine/_skill-id-check.ts', 'checks/engine/_variant-check.ts',
                'checks/repo/_skill-spec-check.ts', 'checks/repo/_skill-text-lock-check.ts',
                'checks/repo/_skill-assert-coverage-check.ts', 'checks/repo/_skill-smoke-check.ts',
                'checks/engine/_archetypes-check.ts', 'checks/engine/_position-check.ts',
                'checks/engine/_wiring-gate-check.ts', 'checks/repo/_skill-map-check.ts',
                'checks/engine/_variant-coverage-check.ts', 'checks/repo/_handbook-check.ts',
            ])
        }
        if (rel === 'src/engine/general-archetypes.ts') addMany(['checks/engine/_archetypes-check.ts', 'checks/engine/_position-check.ts'])
        if (rel === 'src/engine/general-meta.ts' || rel === 'src/engine/position-roles.ts') {
            addMany(['checks/engine/_archetypes-check.ts', 'checks/engine/_position-check.ts'])
        }
        if (rel === 'src/engine/general-tags.ts') addEntry('checks/engine/_position-check.ts')
        if (rel === 'src/data/generalImages.ts' || rel === 'src/data/generalArtFallbacks.ts') addEntry('checks/repo/_images-check.ts')
        if (rel === 'src/data/cardImages.ts') addMany(['checks/repo/_images-check.ts', 'checks/repo/_media-check.ts'])
        if (rel === 'src/pages/game/selectors.ts') addEntry('checks/repo/_selectors-check.ts')
        if (rel === 'src/pages/game/skill-buttons.ts') addEntry('checks/repo/_skill-buttons-check.ts')
        if (rel.startsWith('src/pages/game/dock/')) {
            addMany(['checks/repo/_dock-registry-check.ts', 'checks/repo/_selectors-check.ts'])
        }
        if (rel.endsWith('.tsx') || rel.startsWith('src/styles/')) addEntry('checks/repo/_design-token-check.ts')
        if (rel === 'src/engine/pending-context.ts') addEntry('checks/engine/_context-keys-check.ts')
        if (rel === 'src/engine/ai-experiment-graduation.ts' || rel === 'src/engine/ai-variant.ts') {
            addEntry('checks/engine/_ai-experiments-check.ts')
        }
        if (rel.startsWith('src/engine/game-actions/') || rel === 'src/engine/skill-registry.ts' || rel === 'src/engine/skill-state.ts') {
            addMany([
                'checks/engine/_skill-id-check.ts', 'checks/engine/_context-keys-check.ts',
                'checks/engine/_import-guard-check.ts', 'checks/repo/_skill-packages-check.ts',
                'checks/repo/_skill-map-check.ts',
            ])
        }
        if (rel.startsWith('src/engine/') || rel.startsWith('src/modes/')) {
            if (rel.endsWith('.ts') && (rel.startsWith('src/engine/game-actions/') || rel === 'src/engine/skill-engine.ts')) {
                engineFiles.push(f)
            }
            if (rel.startsWith('src/engine/')) {
                needSelfplay = true
                needRegression = rel.startsWith('src/engine/game-actions/') || rel.startsWith('src/engine/turn-')
                    || rel === 'src/engine/game-state.ts' || rel === 'src/engine/damage.ts'
            }
        }
        if (rel.startsWith('src/engine/ai-') || rel === 'src/engine/local-ai.ts' || rel === 'src/engine/local-ai-play.ts') {
            addEntry('checks/engine/_checks-ai.ts')
            needSelfplay = true
        }
    }
}

// `skill-change-guard.mjs` 的受影响技能 → checks 映射（只读，不执行 --run）
if (engineFiles.length) {
    const guard = spawnSync(process.execPath, ['scripts/skill-change-guard.mjs', `--files=${engineFiles.join(',')}`], {
        cwd: clientDir, encoding: 'utf8', timeout: 60_000,
    })
    const out = `${guard.stdout ?? ''}\n${guard.stderr ?? ''}`
    for (const line of out.split(/\r?\n/)) {
        const m = /^\s*-\s+([a-z][a-z0-9_]*).*?：(.*)$/.exec(line)
        if (!m) continue
        const rest = m[2].trim()
        if (rest === '未找到对应断言') {
            warn(`技能 ${m[1]} 未找到对应断言（补 checks/engine 断言与 skill-spec 条款）`)
            continue
        }
        for (const f of rest.split(',').map((s) => s.trim()).filter(Boolean)) {
            if (f.startsWith('checks/')) checks.add(f)
        }
    }
    if (out.includes('未识别到技能 id') || out.includes('没有识别到受影响的技能 id')) {
        warn('部分引擎改动未识别到技能 id（公共引擎机制）：请手动补跑对应机制检查，如 _checks-engine-rules / _checks-ai')
    }
}

const rank = (entry) => entry.startsWith('checks/repo/') ? 0 : entry.startsWith('checks/modes/') ? 1 : 2
const checkList = [...checks].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
const commands = checkList.map((entry) => `cd client && node scripts/run-engine-checks.mjs ${entry}`)
const suggestions = []
if (needSelfplay) suggestions.push('npm run check:selfplay:fast')
if (needRegression) suggestions.push('npm run check:regression')
suggestions.push('npm run check')
if (!files.length) warn('当前没有改动文件（或 git status 为空）')

if (jsonMode) {
    console.log(JSON.stringify({
        files, checks: checkList, commands, typecheck: needTypecheck,
        suggestions, warnings, changedCheckFiles: changedCheckFiles.map((f) => f.replace(/^client\//, '')),
    }, null, 2))
    process.exit(0)
}

console.log(`变更文件 ${files.length} 个${files.length ? '：' : ''}`)
for (const f of files.slice(0, 30)) console.log(`  - ${f}`)
if (files.length > 30) console.log(`  … 其余 ${files.length - 30} 个（--json 看全量）`)
console.log('')
console.log('── 定向检查（按顺序单跑）──')
if (commands.length) {
    commands.forEach((c, i) => console.log(`${i + 1}. ${c}`))
} else {
    console.log('没有匹配到具体检查片；先按改动内容手动确认。')
}
if (needTypecheck) {
    console.log('')
    console.log('── 类型检查 ──')
    console.log('npm run typecheck')
}
if (suggestions.length) {
    console.log('')
    console.log('── 收口验证 ──')
    for (const s of suggestions) console.log(`- ${s}`)
}
if (warnings.length) {
    console.log('')
    console.log('── 提示 ──')
    for (const w of warnings) console.log(`- ${w}`)
}
