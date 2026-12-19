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
 *
 * 但同一个文件里还有别的 `xxx tx` 变量（`advance.ts` 的 `ctx: AdvanceContext`），
 * 它们的 `ctx.onError` 不是上下文键。判据：键既不声明在 PendingContext、又声明在别处的可选字段上，
 * 就按「别的类型上的字段」排除；两处都没声明的仍算疑似拼错的上下文键。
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

/** 声明在别处类型上的可选字段（`AdvanceContext.onError` 这类）：`ctx.x` 不是上下文读取 */
const otherDeclaredFields = new Set<string>()
for (const [rel, src] of sources) {
    if (rel.endsWith('pending-context.ts')) continue
    for (const m of src.matchAll(/^\s+([A-Za-z_][A-Za-z0-9_]*)\?:/gm)) otherDeclaredFields.add(m[1])
}

const missing = [...readKeys.keys()]
    .filter((k) => !hasWrite(k) && !otherDeclaredFields.has(k))
    .sort()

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
/**
 * 只取 `PendingContext` 本体的字段：从 `export type PendingContext = {` 的花括号开始，
 * 按行数花括号深度，只认「深度 1 且该行就是字段声明」的行。
 * 早先按「文件里任何 `name?:` 行」收集，把 `PendingSkillOption` 的 `desc` / `disabled` /
 * `disabledReason` 也算成了上下文键——它们是选项按钮的字段，跟 context 无关。
 */
function ctxFieldNames(src: string): string[] {
    const start = src.search(/export type PendingContext = \{/)
    if (start < 0) return []
    const open = src.indexOf('{', start)
    const out: string[] = []
    let depth = 0
    for (const line of src.slice(open).split('\n')) {
        const field = /^\s+([A-Za-z_][A-Za-z0-9_]*)\?:/.exec(line)
        if (depth === 1 && field) out.push(field[1])
        // 注释里的花括号不算深度：先剥掉行尾注释与字符串
        const code = line.replace(/\/\/.*$/, '').replace(/'(?:[^'\\]|\\.)*'/g, "''")
        for (const ch of code) {
            if (ch === '{') depth += 1
            else if (ch === '}') depth -= 1
        }
        if (depth === 0) break
    }
    return [...new Set(out)]
}
const ctxFields = ctxFieldNames(ctxTypeSrc)
const skillIds = new Set<string>()
for (const src of sources.values()) {
    for (const m of src.matchAll(/register(?:SkillHandler|SkillResponse|SkillResponseMatched|SkillOption|AutoExecute)\(\s*(?:ResponseType\.[A-Z_]+,\s*)?'([a-z0-9_]+)'/g)) skillIds.add(m[1])
    for (const m of src.matchAll(/skillId: '([a-z0-9_]+)'/g)) skillIds.add(m[1])
    for (const m of src.matchAll(/guardSkill\('([a-z0-9_]+)'/g)) skillIds.add(m[1])
}
// 技能 id 的权威来源：generals.ts 的 id（注册调用里用的是阶段名，如 jinjian）
for (const m of readFileSync(join(process.cwd(), 'src', 'engine', 'generals.ts'), 'utf8').matchAll(/id: '([a-z0-9_]+)'/g)) skillIds.add(m[1])
const idList = [...skillIds].filter((id) => id.includes('_')).sort((a, b) => b.length - a.length)
// 武将 id：变体共享族用 `<武将>_<技能名>` 做前缀（界吕布 / 谋吕布共用一份利驭实现），
// 用武将 id 而不是某个变体的技能 id，避免把共用实现判给其中一版。
const generalIds = [...new Set(
    readFileSync(join(process.cwd(), 'src', 'engine', 'generals.ts'), 'utf8')
        .matchAll(/id: '([a-z0-9_]+)',\s*name: '[^']+',\s*maxHp:/g),
)].map((m) => m[1]).sort((a, b) => b.length - a.length)
const baselinePath = join(process.cwd(), 'checks', 'data', 'ctx-unprefixed.txt')
const baseline = new Set(
    readFileSync(baselinePath, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean),
)
/** 白名单：询问协议词与响应链公共语义。不属于任何单个技能，前缀化只会误导。 */
const sharedPath = join(process.cwd(), 'checks', 'data', 'ctx-shared.txt')
const shared = new Set(
    readFileSync(sharedPath, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean),
)
const newUnprefixed = ctxFields
    .filter((f) => !baseline.has(f) && !shared.has(f)
        && !idList.some((id) => f.startsWith(`${id}_`))
        && !generalIds.some((id) => f.startsWith(`${id}_`)))
    .sort()
check(
    `新增的上下文键都以技能 id 开头（基线 ${baseline.size} 个待还 / 白名单 ${shared.size} 个）`,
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

// ── 万能 extra 袋：PendingContext 的字段不许只经 effect.extra 使用 ──
// `DeferredTrickEffect.extra` 早先直接声明成 `PendingContext`，于是 `effectLabel` / `trickSuit` /
// `zhenlieCancelled` 这些压根不是上下文键的字段挂进了 PendingContext。现在它们有了自己的
// `TrickEffectExtra`（negate.ts）；这条断言挡回潮：PendingContext 字段一旦被 `extra?.x` 读取，
// 就说明它其实该放进 TrickEffectExtra。例外是「既当上下文键、又被锦囊效果带一程」的字段，逐个登记原因。
const EXTRA_SHARED_ALLOW = new Map<string, string>([
    ['targetIndices', '决斗/锦囊多目标：context 与 effect.extra 都要带'],
    ['zhanjueUserIndex', '战决：发起者在 context 里，锦囊效果再带一程'],
    ['killTargetIndex', '杀的目标：context 与 effect.extra 都要带'],
    ['duelCardId', '决斗牌 id：锦囊效果带进 context 给后续结算'],
    ['sourceCardId', '来源牌 id：锦囊效果带进 context 给后续结算'],
    ['fireAttackCardId', '火攻展示牌 id：锦囊效果带进 context 给后续结算'],
    ['unavoidable', '不能被响应：既用于闪/无懈/AOE 的 pending 上下文，也随决斗效果带一程'],
])
// 只认 `effect.extra` / `eff.extra` / `deferred.extra` 这三个名字：
// `data.extra` 是玩家意图的 `Record<string, unknown>`，与 PendingContext 无关。
const effectExtraRead = (f: string) => new RegExp(`(?:effect|eff|deferred)\\.extra\\??\\.${f}\\b`).test(allText)
const extraOnly = ctxFields
    .filter((f) => !EXTRA_SHARED_ALLOW.has(f))
    .filter(effectExtraRead)
    .sort()
check(
    `没有只经 effect.extra 使用的上下文键（例外 ${EXTRA_SHARED_ALLOW.size} 个已登记）`,
    extraOnly.length === 0,
    extraOnly.length === 0
        ? undefined
        : `${extraOnly.join('、')} → 它们不是上下文键，移到 negate.ts 的 TrickEffectExtra；`
          + '真两边都要用就在 EXTRA_SHARED_ALLOW 登记原因',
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


// ── 白名单：只许放「询问协议 / 响应链公共语义」，不许拿来当不改名的借口 ──
// 判据两条：必须真的在代码里被用到（≥2 处标识符出现），且不能同时在待还基线里。
const sharedIdent = (k: string) => identCount.get(k) ?? 0
const sharedUnused = [...shared].filter((k) => sharedIdent(k) < 2).sort()
check(
    `白名单里的 ${shared.size} 个键都真被用到`,
    sharedUnused.length === 0,
    sharedUnused.length === 0 ? undefined : `${sharedUnused.join('、')} → 没人用就从 ctx-shared.txt 删掉`,
)
const sharedInBaseline = [...shared].filter((k) => baseline.has(k)).sort()
check(
    '白名单与待还基线不重叠',
    sharedInBaseline.length === 0,
    sharedInBaseline.length === 0 ? undefined : `${sharedInBaseline.join('、')} → 从 ctx-unprefixed.txt 里删掉（它已被白名单接管）`,
)
// 白名单条目必须是真上下文键：字段移进 TrickEffectExtra 之后，白名单里那份会变成僵尸条目。
const sharedStale = [...shared].filter((k) => !ctxFields.includes(k)).sort()
check(
    '白名单条目都是现存的上下文键',
    sharedStale.length === 0,
    sharedStale.length === 0
        ? undefined
        : `${sharedStale.join('、')} → 它们已经不是 PendingContext 字段了，从 ctx-shared.txt 删掉`,
)

// ── 归属快照：无归属字段只许减不许增（归属的唯一入口是 context 里的 skillId） ──
// 快照由 `npm run map:ctx:owner` 生成；新写一个技能私有的 context 却不带 skillId，
// 无归属计数就会涨，这里直接红。字段改名后也要重新生成，否则「覆盖」断言会红。
const OWNERLESS_BASELINE = 6
const ownerRows = readFileSync(join(process.cwd(), 'checks', 'data', 'ctx-owner.tsv'), 'utf8')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(1)
    .map((line) => line.split('\t'))
const ownerFields = new Set(ownerRows.map((r) => r[0]))
const uncoveredOwner = [...baseline].filter((k) => !ownerFields.has(k)).sort()
check(
    `归属快照覆盖全部 ${baseline.size} 个待还字段`,
    uncoveredOwner.length === 0,
    uncoveredOwner.length === 0
        ? undefined
        : `${uncoveredOwner.join('、')} → 快照过期，跑 npm run map:ctx:owner`,
)
const ownerlessCount = ownerRows.filter((r) => r[2] === '0').length
check(
    `无归属字段 ${ownerlessCount} 个不超过基线 ${OWNERLESS_BASELINE}`,
    ownerlessCount <= OWNERLESS_BASELINE,
    `涨了：${ownerRows.filter((r) => r[2] === '0').map((r) => r[0]).join('、')} → 给 context 字面量补 skillId，别靠写点邻域猜`,
)


finishChecks('上下文键读写一致性检查')
