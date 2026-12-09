/**
 * 实验开关的账本检查（毕业机制）。
 *
 * 三条口径，全部只读源码文本：
 *  1. 每个 `ExperimentName` 必须有读取点——声明了却没人读的名字是纯死字符串；
 *  2. 「空开关」（默认关闭 + `checks/` 与 `scripts/` 里 0 次引用）必须恰好等于
 *     `ai-experiment-graduation.ts` 的 `UNEXERCISED_EXPERIMENTS`：新增一个没人测的开关会直接红，
 *     逼着要么给出证据、要么进待删清单；
 *  3. 待删清单里的名字必须仍然存在（名字还在声明里、读取点还在）——删完要同步划掉，
 *     否则表会与代码脱节。
 *
 * 为什么不 import `UNEXERCISED_EXPERIMENTS`：这个检查自己也落在 `checks/` 里，
 * import 进来的名字会被第 2 条当成「有引用」，把空开关全部洗成「已被测」。所以只读文本。
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { check, finishChecks } from '../harness'

const srcRoot = join(process.cwd(), 'src')
const walk = (d: string, exts: string[]): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => {
    const p = join(d, e.name)
    if (e.isDirectory()) return walk(p, exts)
    return exts.some((x) => e.name.endsWith(x)) ? [p] : []
})

const variantText = readFileSync(join(srcRoot, 'engine', 'ai-variant.ts'), 'utf8')
const unionLine = variantText.match(/export type ExperimentName =([^\n]+)/)?.[1] ?? ''
const declared = [...unionLine.matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1])

// 每个开关读取点的默认值：experimentOn(x, 'name') / experimentOn(x, 'name', true)
// 只记计数的名字（noteExperiment('name')）不算开关，但算"被读过"
const defaults = new Map<string, boolean[]>()
const metricNames = new Set<string>()
for (const abs of walk(srcRoot, ['.ts'])) {
    if (abs.endsWith('ai-experiment-graduation.ts')) continue
    const text = readFileSync(abs, 'utf8')
    for (const m of text.matchAll(/experimentOn\(([^,]+),\s*'([a-z0-9_]+)'(?:,\s*(true|false))?\)/g)) {
        const list = defaults.get(m[2]) ?? []
        list.push(m[3] === 'true')
        defaults.set(m[2], list)
    }
    for (const m of text.matchAll(/noteExperiment\('([a-z0-9_]+)'\)/g)) metricNames.add(m[1])
}

const unread = declared.filter((n) => !defaults.has(n) && !metricNames.has(n))
check('声明的实验都有读取点（开关或计数）', unread.length === 0, unread.join(', '))

// checks/ 与 scripts/ 里的引用（排除本文件，否则自己会把自己算成"被测过"）
const refRoots = [join(process.cwd(), 'checks'), join(process.cwd(), 'scripts')]
const referenced = new Set<string>()
for (const root of refRoots) {
    let files: string[] = []
    try { files = walk(root, ['.ts', '.mjs']) } catch { continue }
    for (const abs of files) {
        if (abs.endsWith('_ai-experiments-check.ts')) continue
        const text = readFileSync(abs, 'utf8')
        for (const n of declared) {
            if (new RegExp(`\\b${n}\\b`).test(text)) referenced.add(n)
        }
    }
}

const emptySwitches = declared.filter((n) => {
    const sites = defaults.get(n)
    if (!sites) return false            // 只记计数、没有开关，不算空开关
    return sites.every((v) => v === false) && !referenced.has(n)
})

const graduationText = readFileSync(join(srcRoot, 'engine', 'ai-experiment-graduation.ts'), 'utf8')
const planned = [...graduationText.matchAll(/^\s{4}([a-z0-9_]+):/gm)].map((m) => m[1])

const notPlanned = emptySwitches.filter((n) => !planned.includes(n))
check('空开关都在待删清单里（新开一个没人测的开关会红）',
    notPlanned.length === 0,
    `${notPlanned.join(', ')} → 要么给出 A/B 证据并写进 checks，要么加进 UNEXERCISED_EXPERIMENTS`)

const stale = planned.filter((n) => !emptySwitches.includes(n))
check('待删清单里的项仍然是空开关（删完要划掉）',
    stale.length === 0, stale.join(', '))

const missingDecl = planned.filter((n) => !declared.includes(n))
check('待删清单里的名字仍在 ExperimentName 里', missingDecl.length === 0, missingDecl.join(', '))

finishChecks('实验开关账本')
