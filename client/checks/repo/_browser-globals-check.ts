/**
 * 客户端源码不许直接碰 Node 专属全局。
 *
 * 为什么：`src/` 会被 Vite 打进浏览器，模块求值阶段没有 `process` / `Buffer` / `require`。
 * 一旦某个被页面入口连带 import 的模块在顶层写 `process.env.X`，浏览器直接抛
 * `ReferenceError: process is not defined`，整页白屏（曾发生在 `engine/invariant-monitor.ts`，
 * 它经 selfplay-loop 被爬塔 / 自对弈 import 链带进主包）。
 *
 * 口径：同一行带 `typeof process` 的守卫写法放行；注释不计。
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { check, finishChecks } from '../harness'

const ROOT = join(process.cwd(), 'src')

const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name)
    if (e.isDirectory()) return walk(p)
    return e.name.endsWith('.ts') || e.name.endsWith('.tsx') ? [p] : []
})

/** 去掉整段块注释与行尾注释，保留行数（只为不把注释里的说明算成违例） */
function stripComments(src: string): string[] {
    const out: string[] = []
    let inBlock = false
    for (const raw of src.split('\n')) {
        let line = raw
        if (inBlock) {
            const end = line.indexOf('*/')
            if (end < 0) {
                out.push('')
                continue
            }
            line = line.slice(end + 2)
            inBlock = false
        }
        let cleaned = ''
        let i = 0
        while (i < line.length) {
            if (line[i] === '/' && line[i + 1] === '*') {
                const end = line.indexOf('*/', i + 2)
                if (end < 0) {
                    inBlock = true
                    break
                }
                i = end + 2
                continue
            }
            if (line[i] === '/' && line[i + 1] === '/') break
            cleaned += line[i]
            i++
        }
        out.push(cleaned)
    }
    return out
}

const NODE_BUILTINS = '(?:node:[a-z_/]+|fs|path|os|child_process|worker_threads|crypto|url|util|stream|events|buffer|process|module|vm|net|http|https)'
const RULES: Array<{ name: string; re: RegExp; guardedBy?: RegExp }> = [
    { name: 'process.*', re: /\bprocess\s*\./g, guardedBy: /typeof\s+process\b/ },
    { name: 'Buffer', re: /\bBuffer\b/g },
    { name: 'require()', re: /\brequire\s*\(/g },
    { name: '__dirname / __filename', re: /\b__(?:dirname|filename)\b/g },
    { name: "node 内置模块导入", re: new RegExp(`from\\s+['"]${NODE_BUILTINS}['"]|import\\s*\\(\\s*['"]${NODE_BUILTINS}['"]`, 'g') },
]

const hits: string[] = []
for (const file of walk(ROOT)) {
    const rel = file.slice(ROOT.length + 1).replace(/\\/g, '/')
    const lines = stripComments(readFileSync(file, 'utf8'))
    lines.forEach((line, idx) => {
        for (const rule of RULES) {
            if (rule.guardedBy && rule.guardedBy.test(line)) continue
            rule.re.lastIndex = 0
            if (rule.re.test(line)) hits.push(`${rel}:${idx + 1}: [${rule.name}] ${line.trim().slice(0, 120)}`)
        }
    })
}

check('客户端 src/ 不使用未守卫的 Node 专属全局（process / Buffer / require / node: 导入）',
    hits.length === 0, hits.slice(0, 8).join('\n'))

finishChecks('浏览器全局检查')