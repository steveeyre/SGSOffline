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

/**
 * 技能 id 常量：`export const PIANCHONG = 'guozhao_shan_pianchong'` 这类写法是包里的常规做法
 * （同一 id 要在登记、AI 报价、选项文本等多处复用）。登记时传进来的是常量名而不是字面量，
 * 只看字面量的正则会把它当成「没登记」，所以先按「文件 + 名字」建表，再顺着 import 解析。
 *
 * 不能只用「名字 → id」的全局表：`LIANZHU` 在 generals-shared 里是 `dongbai_lianzhu`、
 * 在 wukuang-skills 里是 `wukuang_lianzhu`，同名的两个常量会被压成一条，反而造出假重复。
 * 解析不出来的（形参、循环变量、外部包）直接跳过，不猜。
 */
const byRel = new Map<string, Source>(sources.map((s) => [s.rel, s]))
const ownIdConsts = new Map<string, Map<string, string>>()
for (const { rel, text } of sources) {
    const own = new Map<string, string>()
    for (const m of text.matchAll(/export const ([A-Za-z_][A-Za-z0-9_]*)\s*=\s*'([a-z0-9_]+)'/g)) own.set(m[1], m[2])
    ownIdConsts.set(rel, own)
}
/** 把 `./x`、`../x/y` 化到 `src/engine` 下的相对路径，并补 `.ts` / `/index.ts` */
function resolveSpec(fromRel: string, spec: string): string | undefined {
    if (!spec.startsWith('.')) return undefined
    const parts = fromRel.split('/').slice(0, -1)
    for (const seg of spec.split('/')) {
        if (seg === '..') parts.pop()
        else if (seg !== '.' && seg !== '') parts.push(seg)
    }
    const base = parts.join('/')
    for (const cand of [`${base}.ts`, `${base}/index.ts`]) {
        if (byRel.has(cand)) return cand
    }
    return undefined
}
/** 本文件里能解析出 id 的常量名（自己导出的 + 从其它引擎文件 import 的） */
const fileIdConsts = new Map<string, Map<string, string>>()
for (const { rel, text } of sources) {
    const scope = new Map<string, string>(ownIdConsts.get(rel) ?? [])
    for (const m of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*'([^']+)'/g)) {
        const target = resolveSpec(rel, m[2])
        if (!target) continue
        const exports = ownIdConsts.get(target) ?? new Map<string, string>()
        for (const piece of m[1].split(',')) {
            const item = piece.trim()
            if (!item) continue
            const alias = item.split(/\bas\b/).map((x) => x.trim())
            const name = alias[0]
            const local = alias[1] ?? name
            const id = exports.get(name)
            if (id) scope.set(local, id)
        }
    }
    fileIdConsts.set(rel, scope)
}
/** 首参写成 `'id'` 或常量名，统一解析成 id；解析不出来返回 undefined */
const idArg = (rel: string, raw: string): string | undefined => {
    const lit = raw.replace(/^'|'$/g, '')
    if (/^[a-z0-9_]+$/.test(lit)) return lit
    return fileIdConsts.get(rel)?.get(raw)
}

for (const { rel, text } of sources) {
    for (const m of text.matchAll(/registerSkillHandler\s*\(\s*('[a-z0-9_]+'|[A-Za-z_][A-Za-z0-9_]*)/g)) {
        const id = idArg(rel, m[1])
        if (id) registrations.push({ kind: '主动技', id, file: rel })
    }
    for (const m of text.matchAll(/registerSkillOption\s*\(\s*('[a-z0-9_]+'|[A-Za-z_][A-Za-z0-9_]*)/g)) {
        const id = idArg(rel, m[1])
        if (id) registrations.push({ kind: '第二阶段', id, file: rel })
    }
    for (const m of text.matchAll(
        /registerSkillResponse(?:Matched)?\s*\(\s*([A-Za-z0-9_.]+)\s*,\s*('[a-z0-9_]+'|[A-Za-z_][A-Za-z0-9_]*)/g,
    )) {
        const id = idArg(rel, m[2])
        if (id) registrations.push({ kind: `响应·${m[1]}`, id, file: rel })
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
// 「贡献」按文件统计，四种都算：字面量登记、锚点挂载、maybe*/trigger* 静态出口、
// 以及注入式出口（`initXxxHook(...)` 调用 / `initXxxSkills(...)` 定义——明哲、泥首、评荐这类
// 把实现交给核心出口的包就是这种形态，登记发生在自己被调用时，扫描看不到 id）。
const packs = sources.filter((s) => /-skills\.ts$|-kuangao\.ts$/.test(s.rel))
const emptyPacks = packs.filter((p) => {
    const regs = registrations.filter((r) => r.file === p.rel).length
    const hooks = mounts.filter((m) => m.file === p.rel).length
    const statics = staticExports.filter((s) => s.file === p.rel).length
    const injected = (p.text.match(/\binit[A-Za-z0-9]*(?:Hook|Check|Skills)\s*\(/g) ?? []).length
    return regs + hooks + statics + injected === 0
})
check(
    `技能包都至少挂了一样东西（${packs.length} 个包）`,
    emptyPacks.length === 0,
    emptyPacks.length === 0
        ? undefined
        : `${emptyPacks.map((p) => p.rel).join('、')} → 文件存在但既不登记、也不挂钩子、也不导出 maybe*/trigger*，`
          + '通常是被搬空后忘了删除，或者挂载写在了别的包里',
)

// ── 断言 6：技能包文件名不许带数字 ─────────────────────
// 文件名只描述内容，不记录「第几次加进来」：数字一进文件名就会随入库顺序过期，
// 而内容与顺序无关（sunquan-zhi 里是陈群【定品】+ 孙权【制衡】，zhuji 是朱儁两技能）。
// 按武将命名：`<generalId>-skills.ts`；一个包覆盖多名武将时取列在文件头的那一名。
const numberedPacks = packs.filter((p) => /\d/.test(p.rel.split('/').pop() ?? ''))
const CHECK_DIR = join(process.cwd(), 'checks')
const checksDir = existsSync(CHECK_DIR) ? readdirSync(CHECK_DIR, { withFileTypes: true }) : []
const CHECKS_DIR2 = join(CHECK_DIR, 'engine')
const engineChecks = existsSync(CHECKS_DIR2) ? readdirSync(CHECKS_DIR2, { withFileTypes: true }) : []
const batchNamed = [...checksDir, ...engineChecks]
    .filter((e) => e.isFile() && /brawl\d|批次/.test(e.name))
    .map((e) => e.name)
check(
    '技能包与检查片文件名不记入库顺序',
    numberedPacks.length === 0 && batchNamed.length === 0,
    numberedPacks.length === 0 && batchNamed.length === 0
        ? undefined
        : `${[...numberedPacks.map((p) => p.rel), ...batchNamed].join('、')} → 文件按内容命名（<武将 id>-skills.ts / _checks-<武将 id>.ts），`
          + '不要把入库顺序写进文件名',
)

// ── 断言 7：登记留在装配文件，不回流到桶文件 ───────────────
// index.ts 曾经既是桶文件又是登记表（238 条 register* 写在 2,328 行里，中间夹着实现）。
// 2026-12-09 把「处理器在别的模块」的 192 条搬到 skill-wiring.ts，剩 44 条与实现写在一起。
// 这条断言锁住两头：桶文件里的登记只减不增；装配文件里不许长实现。
const BARREL_REG_BASELINE = 0
const barrelRegs = sources
    .filter((s) => s.rel === 'game-actions/index.ts')
    .flatMap((s) => [...s.text.matchAll(/^register(SkillHandler|SkillResponse|SkillResponseMatched|SkillOption|AutoExecute)\(/gm)])
const wiring = sources.find((s) => s.rel === 'game-actions/skill-wiring.ts')
const wiringImpls = wiring
    ? [...wiring.text.matchAll(/^(?:export )?(?:function|const|let|class)\s+\w+/gm)]
    : []
check(
    `桶文件的登记没有回流（当前 ${barrelRegs.length} 条，基线 ${BARREL_REG_BASELINE}）`,
    barrelRegs.length <= BARREL_REG_BASELINE && wiring !== undefined && wiringImpls.length === 0,
    wiring === undefined
        ? '找不到 game-actions/skill-wiring.ts'
        : barrelRegs.length > BARREL_REG_BASELINE
            ? `index.ts 里新增了 ${barrelRegs.length - BARREL_REG_BASELINE} 条登记 → 新技能请在自己的包里登记，`
              + '需要集中写的话放 skill-wiring.ts（只放 register* 调用，不写实现）'
            : `skill-wiring.ts 里出现了 ${wiringImpls.length} 处实现（function/const/箭头块）→ `
              + '装配文件只做登记；实现请回到具体武将包或 skill-resolve / skill-asks',
)

// ── 断言 8：扫描器自身没和源码脱节 ─────────────────────────
check(
    '扫描器扫到了登记与挂载点',
    registrations.length > 0 && mounts.length > 0 && staticExports.length > 0,
    `登记 ${registrations.length} 条 / 挂载 ${mounts.length} 处 / 静态出口 ${staticExports.length} 个`,
)

// ── 断言 8：设计文档里的锚点表与源码一致 ───────────────────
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
