/**
 * 文件头不许再写「出处」，只写职责。
 *
 * 代价是什么：`card-play-tail.ts`、`respond-tail.ts` 这类名字，读者必须先知道
 * `card-play.ts` / `respond.ts` 原来装了什么，才知道这文件装什么；而「（原 3830–3856 行）」
 * 这种行号引用在第一次搬动之后就是错的，还会让人以为该去原文件里对照。
 *
 * 保留三个 `-tail` 文件名是**棘轮**，不是认可：它们正被并行会话改写，
 * 改名与内容改动混在一批里没法二分定位。数量只减不增。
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

/** 出处式文件名棘轮：上限 3，只减不增 */
const TAIL_NAME_BUDGET = 3
const tailFiles = walk(ROOT).filter((p) => /-tail\.tsx?$/.test(p))

const originComments: string[] = []
const lineRefs: string[] = []
for (const file of walk(ROOT)) {
    const rel = file.slice(ROOT.length + 1).replace(/\\/g, '/')
    const head = readFileSync(file, 'utf8').split('\n').slice(0, 14)
    head.forEach((line, i) => {
        if (!/^\s*(\/\*\*?|\*|\/\/)/.test(line)) return
        if (/(?:由|从)\s*[\w./*-]+\s*(?:拆出|拆出来|拆成|搬出|搬出来)/.test(line)
            || /只做搬运|语义未改动/.test(line)) {
            originComments.push(`${rel}:${i + 1}: ${line.trim()}`)
        }
        if (/原\s*\d+[–-]\d+\s*行/.test(line)) lineRefs.push(`${rel}:${i + 1}: ${line.trim()}`)
    })
}

check('文件头不写「由 X 拆出 / 只做搬运」这类出处', originComments.length === 0,
    originComments.slice(0, 6).join('\n'))
check('注释里不留「原 1234–1250 行」这种会过期的行号', lineRefs.length === 0, lineRefs.slice(0, 6).join('\n'))
check('出处式文件名只减不增', tailFiles.length <= TAIL_NAME_BUDGET,
    tailFiles.map((p) => p.slice(ROOT.length + 1)).join(', '))

finishChecks('命名口径检查')
