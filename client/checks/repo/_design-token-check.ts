/**
 * 设计 token 检查：颜色与字号必须走 `styles/tokens.css`，不允许在组件里现编。
 *
 * 背景：视觉重构前 `src/**\/*.css` 里有 299 个独立十六进制色、294 处 font-size
 * （含 8px 到 54px 的散点）。`tsc` 不会报错，症状只是"界面花、脏、小字发虚"，
 * 靠人眼回归永远抓不住新增的裸色值。
 *
 * 三条断言：
 *  1. 除 `styles/tokens.css` 外，任何 CSS 不得出现裸 hex（data URI 与注释不算）；
 *  2. `font-size` 只能用 7 阶 token、`--text-num`（10px 牌点例外）或相对单位；
 *  3. `tokens.css` 必须定义完整的字号阶与色阶骨架，防止有人删掉 token 后
 *     组件 fallback 成透明色；
 *  4. `transition` / `animation` 的时长只能取 `--t0..--t9`（零时长写法除外），
 *     防止"同样的悬停有的快有的慢"再次长回来。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { check, finishChecks } from '../harness'

const srcRoot = resolve(process.cwd(), 'src')
const tokensPath = join(srcRoot, 'styles/tokens.css')

const cssFiles: string[] = []
function walk(dir: string): void {
    for (const name of readdirSync(dir)) {
        const full = join(dir, name)
        if (statSync(full).isDirectory()) walk(full)
        else if (name.endsWith('.css')) cssFiles.push(full)
    }
}
walk(srcRoot)

const rel = (f: string) => relative(srcRoot, f).split(sep).join('/')
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '')

const tokensSrc = readFileSync(tokensPath, 'utf8')
const tokenDefs = new Set([...tokensSrc.matchAll(/--([a-z0-9-]+)\s*:/g)].map((m) => m[1]))

// ── 1. 组件里不得出现裸 hex ──────────────────────────────────────
const bare: string[] = []
for (const file of cssFiles) {
    if (file === tokensPath) continue
    const lines = stripComments(readFileSync(file, 'utf8')).split('\n')
    lines.forEach((line, i) => {
        if (line.includes('data:image') || line.includes('data:image/svg')) return
        const hits = line.match(/#[0-9a-fA-F]{3,8}\b/g)
        if (hits) bare.push(`${rel(file)}:${i + 1}  ${hits.join(' ')}`)
    })
}
check('组件 CSS 不使用裸十六进制色（统一走 token）', bare.length === 0, bare.slice(0, 10))

// ── 2. font-size 只取 7 阶 / 10px 牌点 / 相对单位 ────────────────
const FS_OK = [
    /^var\(--text-([a-z0-9-]+)\)$/,       // 7 阶 token
    /^var\(--text-num\)$/,                 // 10px 例外
    /^10px$/,                              // 例外按字面写也放行
    /^[0-9.]+(em|rem|%)$/,
    /^(calc|clamp|min|max)\(.*\)$/,
    /^(inherit|initial|unset)$/,
]
const badFs: string[] = []
for (const file of cssFiles) {
    if (file === tokensPath) continue
    stripComments(readFileSync(file, 'utf8'))
        .split('\n')
        .forEach((line, i) => {
            const m = line.match(/font-size\s*:\s*([^;]+);?/)
            if (!m) return
            const value = m[1].replace(/!important/, '').trim()
            if (!FS_OK.some((re) => re.test(value))) badFs.push(`${rel(file)}:${i + 1}  ${value}`)
        })
}
check('font-size 只用字号阶或相对单位', badFs.length === 0, badFs.slice(0, 10))

// ── 3. tokens.css 的骨架完整 ────────────────────────────────────
const REQUIRED_TEXT = ['text-num', 'text-12', 'text-14', 'text-16', 'text-20', 'text-26', 'text-34', 'text-46']
const missingText = REQUIRED_TEXT.filter((n) => !tokenDefs.has(n))

const REQUIRED_GROUPS = {
    paper: 6, ink: 6, board: 5, vermilion: 3, indigo: 4, gold: 5, jade: 3,
}
const thinGroups = Object.entries(REQUIRED_GROUPS)
    .map(([g, min]) => [g, [...tokenDefs].filter((n) => new RegExp(`^${g}-\\d+$`).test(n)).length, min] as const)
    .filter(([, have, min]) => have < min)
    .map(([g, have, min]) => `${g}: ${have} < ${min}`)

check('tokens.css 定义了 8 个字号阶', missingText.length === 0, missingText)
check('tokens.css 色阶骨架完整', thinGroups.length === 0, thinGroups)

// ── 4. 组件里引用的 token 必须存在（防手滑删掉）────────────────
// 局部变量（--card-h / --tl-angle 之类由 tsx 或同文件规则给出）也计入，
// 带 fallback 的 var(--x, 默认值) 视为安全。
const allDefs = new Set<string>()
for (const file of cssFiles) {
    for (const m of stripComments(readFileSync(file, 'utf8')).matchAll(/--([a-z0-9-]+)\s*:/g)) allDefs.add(m[1])
}
const undefinedRefs: string[] = []
for (const file of cssFiles) {
    if (file === tokensPath) continue
    stripComments(readFileSync(file, 'utf8'))
        .split('\n')
        .forEach((line, i) => {
            for (const m of line.matchAll(/var\(--([a-z0-9-]+)([^)]*)\)/g)) {
                const hasFallback = m[2].includes(',')
                if (!hasFallback && !allDefs.has(m[1])) undefinedRefs.push(`${rel(file)}:${i + 1}  --${m[1]}`)
            }
        })
}
check('引用的 token 都在 tokens.css 里定义过', undefinedRefs.length === 0, undefinedRefs.slice(0, 10))

// ── 5. 动效时长只取 --t0..--t9（零时长写法除外）──────────────────
// 改造前 transition / animation 里散着 30 多种时长（0.12s 0.16s 0.18s 0.9s 1.35s ……），
// 症状是"同样的悬停，有的快有的慢"，肉眼很难归因到具体那一行。
// 允许的字面值只有 0s / 0ms / 0.01ms（后者是 prefers-reduced-motion 的惯用写法）。
const badMotion: string[] = []
for (const file of cssFiles) {
    if (file === tokensPath) continue
    stripComments(readFileSync(file, 'utf8'))
        .split('\n')
        .forEach((line, i) => {
            if (!/^\s*(transition|animation)[\w-]*\s*:/.test(line)) return
            for (const m of line.matchAll(/(?<![\w-])(\d+(?:\.\d+)?)(ms|s)\b/g)) {
                const ms = m[2] === 'ms' ? Number(m[1]) : Number(m[1]) * 1000
                if (ms <= 0.05) continue
                badMotion.push(`${rel(file)}:${i + 1}  ${m[0]}`)
            }
        })
}
check('动效时长统一走 --t0..--t9', badMotion.length === 0, badMotion.slice(0, 10))

// ── 6. 动效阶与缓动曲线齐备 ──────────────────────────────────────
const REQUIRED_MOTION = [
    't0', 't1', 't2', 't3', 't4', 't5', 't6', 't7', 't8', 't9',
    'ease-out', 'ease-spring', 'ease-inout',
]
const missingMotion = REQUIRED_MOTION.filter((n) => !tokenDefs.has(n))
check('tokens.css 的动效阶与缓动曲线齐备', missingMotion.length === 0, missingMotion)

// ── 7. JS 侧节奏表与 tokens.css 同源 ────────────────────────────
// CSS 的 var() 进不了 JS，WAAPI 也不吃 var()，所以 fx/ease.ts 里复制了一份数值。
// 复制就会漂移：这里逐项比对，改了一边不改另一边直接失败。
const easeSrc = readFileSync(join(srcRoot, 'fx/ease.ts'), 'utf8')
const tokenVal = (name: string) => tokensSrc.match(new RegExp(`--${name}\\s*:\\s*([^;]+);`))?.[1].trim()
const drift: string[] = []

for (let i = 0; i <= 9; i++) {
    const key = `t${i}`
    const js = easeSrc.match(new RegExp(`\\b${key}\\s*:\\s*(\\d+)`))?.[1]
    const css = tokenVal(key)?.replace('ms', '')
    if (!js || js !== css) drift.push(`--${key}: css=${css} js=${js}`)
}

for (const [alias, token] of [['deal', 'ease-spring'], ['move', 'ease-inout'], ['out', 'ease-out']] as const) {
    const js = easeSrc.match(new RegExp(`${alias}\\s*:\\s*'([^']+)'`))?.[1]
    const css = tokenVal(token)
    if (!js || js !== css) drift.push(`EASE.${alias}: css=${css} js=${js}`)
}
check('fx/ease.ts 与 tokens.css 的动效节奏同源', drift.length === 0, drift)

finishChecks('设计 token 检查')
