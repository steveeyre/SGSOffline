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

finishChecks('上下文键读写一致性检查')
