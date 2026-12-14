/**
 * 技能名写法分叉：实现层 `askSkill(..., 'X', ...)` 里写的技能名，必须与 `generals.ts` 的 `name` 一致。
 *
 * 缘起 F-417：`qinlang_sp_jinjin` 的 `name` 被录成「竲谨」，而实现层 `askSkill` 文案、
 * 日志与 12 条断言标签全写「矜谨」。覆盖检查按「标签含技能名」判归属，两边差一个字
 * 就整片失效，技能被判成零断言。
 *
 * 判据只认「同一个技能」：`askSkill` 的第一个字面量是技能 id，第二个字面量是它要显示的名字。
 * 拿 id 回查 `generals.ts` 的 name，等长且只差一个字，就是录错字（不是正常改名，
 * 正常改名会让所有引用一起改，这里只抓单点分叉）。
 */
import fs from 'node:fs'
import path from 'node:path'
import { check, finishChecks } from '../harness'

const ROOT = process.cwd()

function walk(dir: string, out: string[]): void {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) {
            if (entry.name === 'node_modules' || entry.name === '.batch') continue
            walk(full, out)
        } else if (entry.name.endsWith('.ts')) {
            out.push(full)
        }
    }
}

const generalsSrc = fs.readFileSync(path.join(ROOT, 'src/engine/generals.ts'), 'utf8')
const nameById = new Map<string, string>()
for (const m of generalsSrc.matchAll(/id:\s*'([a-z][a-z0-9_]+)',\s*name:\s*'([^']+)'/g)) {
    nameById.set(m[1], m[2].trim())
}
const files: string[] = []
walk(path.join(ROOT, 'src/engine'), files)

function oneCharApart(a: string, b: string): boolean {
    if (a.length !== b.length || a === b) return false
    let diff = 0
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++
    return diff === 1
}

const suspects: string[] = []
let scanned = 0
for (const file of files) {
    const src = fs.readFileSync(file, 'utf8')
    // ① 字面 id 的调用：`askSkill(state, g, 'qinlang_sp_jinjin', '矜谨', ...)`
    const reById = /askSkill\((?:(?!;)[\s\S]){0,180}?'([a-z][a-z0-9_]+)'\s*,\s*'([^'${}]{2,10})'/g
    for (const m of src.matchAll(reById)) {
        const shown = m[2].trim()
        const declared = nameById.get(m[1])
        if (!declared) continue
        scanned++
        if (declared !== shown && oneCharApart(declared, shown)) {
            suspects.push(`【${m[1]}】实现写「${shown}」，generals.ts 写「${declared}」（${path.basename(file)}）`)
        }
    }
    // ② 常量/模板拼 id 的调用（如 `\`${SHENSU}_ask\``）这里不猜——同名技能（多个「神速」）
    //    会让「名字对不上任何名字」这条失效，宁可漏也不误报。要覆盖那类写法得先把
    //    `export const X = 'id'` 反解成字面 id，留作后续。
}

check('技能名分叉：askSkill 里的名字与 generals.ts 一致', suspects.length === 0, suspects.slice(0, 8).join('；'))
check('技能名分叉：id → 名字 索引建得起来', nameById.size > 400, nameById.size)
check('技能名分叉：扫描到了 askSkill 调用', scanned > 50, scanned)

finishChecks('技能名写法分叉')
