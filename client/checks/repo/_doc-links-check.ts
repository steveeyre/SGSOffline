/**
 * 文档链接检查：docs 与根 README 里的相对链接必须指向真实存在的文件。
 *
 * 背景：docs 改名 / 拆分 / 合并后漏改引用，Markdown 不会报任何错，
 * 只有读者点到 404 才发现（`generals-changelog.md` 合并后 `skills-inventory.mjs`
 * 与 `skill-hooks.ts` 的引用就这么静默失效了两天）。同时 design 目录的
 * `<领域>-<主题>.md` 命名规则与「相关文档」块、README 索引都是人工约定，
 * 没有检查就会在下一次新增文档时漂走。
 *
 * 只校验**相对链接**：http(s)/mailto/页内锚点跳过；
 * `docs/reports/` 是命令生成、不入库的快照，可能不存在或含旧路径，整目录跳过。
 * 历史 log（含归档快照）仍参与校验——它们是仓库的一部分，链接也应能点开。
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { check, finishChecks } from '../harness'

const repoRoot = resolve(process.cwd(), '..')
const docsRoot = join(repoRoot, 'docs')
const readme = join(docsRoot, 'README.md')

const mdFiles: string[] = []
function walk(dir: string): void {
    for (const name of readdirSync(dir)) {
        const full = join(dir, name)
        if (statSync(full).isDirectory()) {
            if (name === 'reports') continue
            walk(full)
        } else if (name.endsWith('.md')) {
            mdFiles.push(full)
        }
    }
}
walk(docsRoot)
if (existsSync(join(repoRoot, 'README.md'))) mdFiles.push(join(repoRoot, 'README.md'))

const rel = (f: string) => relative(repoRoot, f).split(sep).join('/')

// ── 1. 相对链接都能解析 ──────────────────────────────────────────
const broken: string[] = []
for (const file of mdFiles) {
    const text = readFileSync(file, 'utf8')
    for (const m of text.matchAll(/\]\(([^)]+)\)/g)) {
        const href = m[1].trim()
        if (/^(https?:|mailto:)/.test(href) || href.startsWith('#')) continue
        const target = resolve(dirname(file), decodeURIComponent(href.split('#')[0]))
        if (!existsSync(target)) broken.push(`${rel(file)} -> ${href}`)
    }
}
check('文档相对链接都指向存在的文件', broken.length === 0, broken.slice(0, 12))

// ── 2. design 文件名符合 <领域>-<主题>.md ────────────────────────
const designDir = join(docsRoot, 'design')
const designFiles = readdirSync(designDir).filter((n) => n.endsWith('.md'))
const badName = designFiles.filter((n) => !/^(arch|ai|data|mode|test)-[a-z0-9-]+\.md$/.test(n))
check('design 文件名符合 <领域>-<主题>.md', badName.length === 0, badName)

// ── 3. 每篇 design 都有「相关文档」块 ────────────────────────────
const noRelated = designFiles.filter(
    (n) => !readFileSync(join(designDir, n), 'utf8').includes('## 相关文档'),
)
check('design 文档都有「相关文档」块', noRelated.length === 0, noRelated)

// ── 4. README 索引覆盖全部 design 文档 ───────────────────────────
const readmeText = readFileSync(readme, 'utf8')
const unindexed = designFiles.filter((n) => !readmeText.includes(`design/${n}`))
check('README 索引覆盖全部 design 文档', unindexed.length === 0, unindexed)

// ── 5. log 文件名以日期开头（YYYY-MM-DD- / YYYY-MM-）────────────
// 日期在前才能按文件名排序；子目录（如 2026-12-05-ai-chain/）只校验目录名。
const logDir = join(docsRoot, 'log')
const logFiles = readdirSync(logDir).filter((n) => n.endsWith('.md'))
const badLog = logFiles.filter((n) => !/^\d{4}-\d{2}(-\d{2})?-\S+\.md$/.test(n))
check('log 文件名以日期开头（YYYY-MM-DD-<主题>.md）', badLog.length === 0, badLog)

// ── 6. README 索引覆盖全部 log 文档 ──────────────────────────────
const unindexedLog = logFiles.filter((n) => !readmeText.includes(`log/${n}`))
check('README 索引覆盖全部 log 文档', unindexedLog.length === 0, unindexedLog)

finishChecks('文档链接')
