/**
 * 待响应上下文（pending.context）的键读写一致性检查。
 *
 * context 的类型是 Record<string, unknown>，拼错的键名 tsc 不会报，只表现为「永远读不到」。
 * 设伏就栽在这里：写入方写 shefuUsedData，读取方读 shefuUseData，于是程昱放弃设伏时
 * 那张牌既没被无效、也不会结算，直接消失。
 *
 * 这里静态扫描引擎源码：任何 `xxxCtx.KEY` 的读取，都必须在某处存在同名写入。
 * 只做「读而从未写」方向——反方向（写了没人读）通常是给界面预留的字段，不该报错。
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { check, finishChecks } from '../harness'

const ENGINE_DIR = join(process.cwd(), 'src', 'engine')

/** 递归收集引擎源码，子目录以 `目录/文件` 作为键 */
const sources = new Map<string, string>()
function collectSources(dir: string, prefix = ''): void {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) collectSources(join(dir, entry.name), `${prefix}${entry.name}/`)
        else if (entry.name.endsWith('.ts')) sources.set(`${prefix}${entry.name}`, readFileSync(join(dir, entry.name), 'utf8'))
    }
}
collectSources(ENGINE_DIR)
const allSource = [...sources.values()].join('\n')

/**
 * 读取方：凡引用 pendingCtx 的引擎源码，都可能把待响应上下文取出来读。
 * 这里不写死文件名——引擎按目录拆分后新增的子模块必须自动纳入，否则检查会静默漏扫。
 */
const READER_FILES = [...sources.keys()].filter((f) => sources.get(f)!.includes('pendingCtx'))

function escapeRe(s: string): string {
    return s.replace(/\$/g, '\\$')
}

/** 某个键是否存在写入：`key:`、简写 `key,` / `key }`、`ctx.key =` */
function hasWrite(key: string): boolean {
    const e = escapeRe(key)
    const patterns = [
        `(^|[^\\w$.])${e}\\s*:`,
        `(^|[^\\w$.])${e}\\s*[,}]`,
        `\\.${e}\\s*=[^=]`,
    ]
    return patterns.some((p) => new RegExp(p, 'm').test(allSource))
}

const readKeys = new Map<string, Set<string>>()
for (const f of READER_FILES) {
    const src = sources.get(f)
    if (!src) continue
    // 变量名形如 ctx / pctx / pickCtx / activationCtx
    const re = /\b([A-Za-z_$][\w$]*tx)\.([A-Za-z_$][\w$]*)/g
    let m: RegExpExecArray | null
    while ((m = re.exec(src))) {
        const key = m[2]
        if (!readKeys.has(key)) readKeys.set(key, new Set())
        readKeys.get(key)!.add(f)
    }
}

const missing = [...readKeys.keys()].filter((k) => !hasWrite(k)).sort()

console.log('[待响应上下文：键的读写一致性]')
check('读取方覆盖 game-actions/index.ts', READER_FILES.includes('game-actions/index.ts'), READER_FILES)
check(`扫描到 ${readKeys.size} 个被读取的上下文键`, readKeys.size > 300, readKeys.size)
check(
    '每个被读取的键都有对应写入',
    missing.length === 0,
    missing.map((k) => `${k} <- ${[...readKeys.get(k)!].join(',')}`),
)

// ── 归属前缀：新字段必须以某个技能 id 开头（存量在 checks/data/ctx-unprefixed.txt，只减不增）──
const ctxTypeSrc = readFileSync(join(process.cwd(), 'src', 'engine', 'pending-context.ts'), 'utf8')
const ctxFields = [
    ...new Set(
        [...ctxTypeSrc.matchAll(/^\s+([A-Za-z_][A-Za-z0-9_]*)\?:/gm)].map((m) => m[1]),
    ),
]
const skillIds = new Set<string>()
for (const src of sources.values()) {
    for (const m of src.matchAll(/register(?:SkillHandler|SkillResponse|SkillResponseMatched|SkillOption|AutoExecute)\(\s*(?:ResponseType\.[A-Z_]+,\s*)?'([a-z0-9_]+)'/g)) skillIds.add(m[1])
    for (const m of src.matchAll(/skillId: '([a-z0-9_]+)'/g)) skillIds.add(m[1])
    for (const m of src.matchAll(/guardSkill\('([a-z0-9_]+)'/g)) skillIds.add(m[1])
}
// 技能 id 的权威来源：generals.ts 的 id（注册调用里用的是阶段名，如 jinjian）
for (const m of readFileSync(join(process.cwd(), 'src', 'engine', 'generals.ts'), 'utf8').matchAll(/id: '([a-z0-9_]+)'/g)) skillIds.add(m[1])
const idList = [...skillIds].filter((id) => id.includes('_')).sort((a, b) => b.length - a.length)
const baselinePath = join(process.cwd(), 'checks', 'data', 'ctx-unprefixed.txt')
const baseline = new Set(
    readFileSync(baselinePath, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean),
)
const newUnprefixed = ctxFields
    .filter((f) => !baseline.has(f) && !idList.some((id) => f.startsWith(`${id}_`)))
    .sort()
check(
    `新增的上下文键都以技能 id 开头（基线 ${baseline.size} 个待还）`,
    newUnprefixed.length === 0,
    newUnprefixed.length === 0
        ? undefined
        : `${newUnprefixed.join('、')} → 命名成 <skillId>_<语义>，例如 luotong_jinjian_amount；`
          + '共享字段请在 docs/design/data-pending-context.md 登记后再放宽',
)

// ── 死字段：声明在 PendingContext 里、全仓没有任何读取 ──
// 反向校验用「标识符计数」而不是逐个正则：911 个字段 × 500 个文件的正则扫描太慢。
function collectText(dir: string): string {
    let out = ''
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, entry.name)
        if (entry.isDirectory()) out += collectText(p)
        else if (/\.(ts|tsx)$/.test(entry.name) && entry.name !== 'pending-context.ts') out += readFileSync(p, 'utf8')
    }
    return out
}
const allText = collectText(join(process.cwd(), 'src')) + collectText(join(process.cwd(), 'checks'))
const identCount = new Map<string, number>()
for (const m of allText.matchAll(/[A-Za-z_][A-Za-z0-9_]*/g)) identCount.set(m[0], (identCount.get(m[0]) ?? 0) + 1)
const deadFields = ctxFields.filter((f) => (identCount.get(f) ?? 0) === 0).sort()
check(
    '没有声明了却没人读的上下文键',
    deadFields.length === 0,
    deadFields.length === 0 ? undefined : `${deadFields.join('、')} → 删掉声明；真要用就写上读取方`,
)

// ── 写而不读：只出现在对象字面量的键位（`foo:`），没有一处 `ctx.foo` / `{ foo }` 之类 ──
// 上面那条挡不住这种：写点本身就算一次出现。写而不读等于字段白造，也会让新人以为有下游。
const keyPosCount = new Map<string, number>()
for (const m of allText.matchAll(/(?:^|[\s{,])[A-Za-z_][A-Za-z0-9_]*\s*:/gm)) {
    const name = /[A-Za-z_][A-Za-z0-9_]*/.exec(m[0])?.[0]
    if (name) keyPosCount.set(name, (keyPosCount.get(name) ?? 0) + 1)
}
const writeOnlyFields = ctxFields
    .filter((f) => (identCount.get(f) ?? 0) > 0 && (identCount.get(f) ?? 0) === (keyPosCount.get(f) ?? 0))
    .sort()
check(
    '没有只写不读的上下文键',
    writeOnlyFields.length === 0,
    writeOnlyFields.length === 0
        ? undefined
        : `${writeOnlyFields.join('、')} → 没人读就删声明和写点；要传下去就在下游真的读它`,
)


finishChecks('上下文键读写一致性检查')
