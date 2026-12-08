/**
 * 技能挂载点地图：锚点总表（生成）+ 四条不变量。
 *
 * 引擎里有五种「把技能挂到流程上」的写法（主动技 / 第二阶段 / 响应 / 锚点钩子 / 静态出口），
 * 挂载点总数远超技能数：光 `register*Hook` 就有 150 余处，分散在几十个包里。结果是
 * 「这个技能在哪个时点生效、同一点上谁先谁后」只存在于作者记忆里。
 *
 * 本检查做两件事：
 *  1. 生成锚点总表（`--print-anchors`），写进 `docs/design/arch-trigger-model.md` 的标记块；
 *     默认模式比对标记块与源码，不一致即红——文档里的表不可能悄悄过期。
 *  2. 把四条历来靠人肉守的约定写成断言：
 *     同一技能 id 只在一个文件登记（重复登记会被 `Map.set` 静默覆盖，后者赢，顺序依赖）；
 *     同一挂载函数 + 同一首参内 order 不重复（重复会让先后取决于模块求值顺序）；
 *     每个技能包至少贡献一条挂载（否则是"加载了但什么都不做"的空包）；
 *     扫描器自身必须扫到东西（防止正则与源码写法脱节后全部静默通过）。
 *
 * 只读源码文本，不 import 引擎：技能包之间有求值顺序依赖，repo 检查不该触发它们。
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { check, finishChecks } from '../harness'

const ENGINE_DIR = join(process.cwd(), 'src', 'engine')
const DOC_PATH = join(process.cwd(), '..', 'docs', 'design', 'arch-trigger-model.md')

interface Source {
    /** 相对 engine 的路径，如 `game-actions/damage.ts` */
    rel: string
    text: string
}

function collect(dir: string, prefix = ''): Source[] {
    const out: Source[] = []
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name
        if (entry.isDirectory()) out.push(...collect(join(dir, entry.name), rel))
        else if (entry.name.endsWith('.ts')) out.push({ rel, text: readFileSync(join(dir, entry.name), 'utf8') })
    }
    return out
}

const sources = collect(ENGINE_DIR)

// ── 技能登记（三类共用一张 id 表）────────────────────────────
/** 单独处理的三类技能登记：它们按 skillId 精确查表 */
const SKILL_REGISTRARS = ['registerSkillHandler', 'registerSkillOption', 'registerSkillResponse', 'registerSkillResponseMatched']
/** 不是「把技能挂到流程上」的注册函数：包清单与加载器 */
const NON_MOUNT = new Set([...SKILL_REGISTRARS, 'registerSkillPackages'])

interface Registration { kind: string; id: string; file: string }
const registrations: Registration[] = []

for (const { rel, text } of sources) {
    for (const m of text.matchAll(/registerSkillHandler\s*\(\s*'([a-z0-9_]+)'/g)) {
        registrations.push({ kind: '主动技', id: m[1], file: rel })
    }
    for (const m of text.matchAll(/registerSkillOption\s*\(\s*'([a-z0-9_]+)'/g)) {
        registrations.push({ kind: '第二阶段', id: m[1], file: rel })
    }
    for (const m of text.matchAll(/registerSkillResponse(?:Matched)?\s*\(\s*([A-Za-z0-9_.]+)\s*,\s*'([a-z0-9_]+)'/g)) {
        registrations.push({ kind: `响应·${m[1]}`, id: m[2], file: rel })
    }
}

// ── 锚点钩子（其余所有 register* 都是挂载点）────────────────
const registrarDefs = new Set<string>()
for (const { text } of sources) {
    for (const m of text.matchAll(/export function (register[A-Za-z0-9_]*)\s*\(/g)) registrarDefs.add(m[1])
}
const mountFns = [...registrarDefs].filter((n) => !NON_MOUNT.has(n)).sort()

interface Mount { fn: string; stage: string; order: number | null; file: string }
const mounts: Mount[] = []

/** 取调用开头：可选的首参字符串、可选的 order 数字；不解析函数体（体内可能含括号与模板串） */
for (const { rel, text } of sources) {
    for (const name of mountFns) {
        const re = new RegExp(`\\b${name}\\s*\\(\\s*(?:'([^']*)'\\s*,\\s*)?(?:([0-9]+)\\s*,\\s*)?`, 'g')
        for (const m of text.matchAll(re)) {
            // `export function registerX(...)` 是定义行，不是挂载点
            if (/\bfunction\s+$/.test(text.slice(Math.max(0, m.index - 24), m.index))) continue
            mounts.push({ fn: name, stage: m[1] ?? '', order: m[2] === undefined ? null : Number(m[2]), file: rel })
        }
    }
}

// ── 静态出口（遗留挂法：被 turn-* / card-play 直接调用）──────
const staticExports: Array<{ name: string; file: string }> = []
for (const { rel, text } of sources) {
    for (const m of text.matchAll(/export function ((?:maybe|trigger)[A-Za-z0-9_]*)/g)) staticExports.push({ name: m[1], file: rel })
}

// ── 锚点总表 ────────────────────────────────────────────────
function renderAnchors(): string {
    // 同一文件在同一函数 + 同一首参 + 同一 order 上注册多次是合法的（多个闭包），合并成一行并标次数
    const grouped = new Map<string, { row: Mount; count: number }>()
    for (const m of mounts) {
        const key = `${m.fn}|${m.stage}|${m.order}|${m.file}`
        const hit = grouped.get(key)
        if (hit) hit.count += 1
        else grouped.set(key, { row: m, count: 1 })
    }
    const rows = [...grouped.values()].sort((a, b) =>
        a.row.fn.localeCompare(b.row.fn) || a.row.stage.localeCompare(b.row.stage)
        || (a.row.order ?? -1) - (b.row.order ?? -1) || a.row.file.localeCompare(b.row.file))
    const lines = [
        '| 注册函数 | 首参（阶段 / 键） | order | 文件 |',
        '| --- | --- | --- | --- |',
        ...rows.map(({ row, count }) => `| \`${row.fn}\` | ${row.stage ? `\`${row.stage}\`` : '—'} | ${row.order ?? '—'} | \`${row.file}\`${count > 1 ? ` ×${count}` : ''} |`),
    ]
    return lines.join('\n')
}

if (process.argv.includes('--print-anchors')) {
    process.stdout.write(renderAnchors() + '\n')
    process.exit(0)
}

// ── 断言 1：同一技能 id 只在一个文件登记 ───────────────────
const byKey = new Map<string, string[]>()
for (const r of registrations) {
    const key = `${r.kind}|${r.id}`
    const files = byKey.get(key) ?? []
    if (!files.includes(r.file)) files.push(r.file)
    byKey.set(key, files)
}
const duplicateRegs = [...byKey].filter(([, files]) => files.length > 1)
check(
    `技能登记按「类别 + skillId」只落一处（${registrations.length} 条）`,
    duplicateRegs.length === 0,
    duplicateRegs.length === 0
        ? undefined
        : duplicateRegs.map(([k, files]) => `${k}: ${files.join(' | ')}`).join('\n        ')
          + '\n        重复登记会被 skill-registry 的 Map.set 静默覆盖，实际生效的取决于加载顺序',
)

// ── 断言 2：同一挂载函数 + 同一首参内 order 不重复 ──────────
const orderGroups = new Map<string, Array<{ order: number; file: string }>>()
for (const m of mounts) {
    if (m.order === null) continue
    const key = `${m.fn}|${m.stage}`
    const list = orderGroups.get(key) ?? []
    list.push({ order: m.order, file: m.file })
    orderGroups.set(key, list)
}
const duplicateOrders: string[] = []
for (const [key, list] of orderGroups) {
    const counts = new Map<number, string[]>()
    for (const { order, file } of list) counts.set(order, [...(counts.get(order) ?? []), file])
    for (const [order, files] of counts) {
        if (files.length > 1) duplicateOrders.push(`${key} order=${order}: ${files.join(' | ')}`)
    }
}
check(
    `锚点内的 order 唯一（${orderGroups.size} 组）`,
    duplicateOrders.length === 0,
    duplicateOrders.length === 0
        ? undefined
        : duplicateOrders.join('\n        ')
          + '\n        同一点的先后由 order 决定；相等时退化为模块求值顺序，结果随加载顺序漂移',
)

// ── 断言 3：没有空技能包 ───────────────────────────────────
const packs = sources.filter((s) => /-skills\.ts$|-kuangao\.ts$/.test(s.rel))
const emptyPacks = packs.filter((p) => {
    const regs = registrations.filter((r) => r.file === p.rel).length
    const hooks = mounts.filter((m) => m.file === p.rel).length
    const statics = staticExports.filter((s) => s.file === p.rel).length
    return regs + hooks + statics === 0
})
check(
    `技能包都至少挂了一样东西（${packs.length} 个包）`,
    emptyPacks.length === 0,
    emptyPacks.length === 0
        ? undefined
        : `${emptyPacks.map((p) => p.rel).join('、')} → 文件存在但既不登记、也不挂钩子、也不导出 maybe*/trigger*，`
          + '通常是被搬空后忘了删除，或者挂载写在了别的包里',
)

// ── 断言 4：扫描器自身没和源码脱节 ─────────────────────────
check(
    '扫描器扫到了登记与挂载点',
    registrations.length > 0 && mounts.length > 0 && staticExports.length > 0,
    `登记 ${registrations.length} 条 / 挂载 ${mounts.length} 处 / 静态出口 ${staticExports.length} 个`,
)

// ── 断言 5：设计文档里的锚点表与源码一致 ───────────────────
const BEGIN = '<!-- BEGIN:anchors -->'
const END = '<!-- END:anchors -->'
const docText = existsSync(DOC_PATH) ? readFileSync(DOC_PATH, 'utf8') : ''
const blockStart = docText.indexOf(BEGIN)
const blockEnd = docText.indexOf(END)
const docBlock = blockStart >= 0 && blockEnd > blockStart
    ? docText.slice(blockStart + BEGIN.length, blockEnd).trim()
    : ''
const normalize = (s: string): string => s.split('\n').map((l) => l.trimEnd()).filter((l) => l.trim() !== '').join('\n')
const rendered = normalize(renderAnchors())
check(
    '设计文档的锚点表与源码一致',
    blockStart >= 0 && blockEnd > blockStart && normalize(docBlock) === rendered,
    blockStart < 0 || blockEnd <= blockStart
        ? `docs/design/arch-trigger-model.md 缺少 ${BEGIN} … ${END} 标记块`
        : '锚点表已与源码不一致 → 运行 `npm run map:anchors` 覆盖该块后提交',
)

finishChecks('技能挂载点地图')
