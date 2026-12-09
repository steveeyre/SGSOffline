import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = process.cwd()
const files = []
const walk = (d) => {
    for (const e of readdirSync(d)) {
        const p = join(d, e)
        if (statSync(p).isDirectory()) walk(p)
        else if (p.endsWith('.ts') && !p.endsWith('pending-context.ts')) files.push(p)
    }
}
walk(join(ROOT, 'src'))
const pendingFields = [...new Set([...readFileSync(join(ROOT, 'src/engine/pending-context.ts'), 'utf8')
    .matchAll(/^\s+([A-Za-z_][A-Za-z0-9_]*)\?:/gm)].map((m) => m[1]))]

// 三段：询问（push 的 context 字面量里）、结算（handler 里 ctx.x 读取）、续跑（resume*/continue* 函数里）
const pushText = []
const resumeText = []
const ctxReadText = []
for (const file of files) {
    const text = readFileSync(file, 'utf8')
    for (const m of text.matchAll(/pendingResponseQueue\.(?:push|unshift)\(\{/g)) {
        let depth = 0, i = m.index + m[0].length - 1
        for (; i < text.length; i++) {
            if (text[i] === '{') depth++
            else if (text[i] === '}') { depth--; if (depth === 0) break }
        }
        pushText.push(text.slice(m.index, i + 1))
    }
    // resume*/continue* 函数体（按行取到下一个顶层 function 之前，够用）
    for (const m of text.matchAll(/function (?:resume|continue)\w+\s*\(/g)) {
        const end = text.indexOf('\n}\n', m.index)
        resumeText.push(text.slice(m.index, end === -1 ? text.length : end))
    }
    for (const m of text.matchAll(/ctx\.\w+/g)) ctxReadText.push(m[0])
}
const pushAll = pushText.join('\n')
const resumeAll = resumeText.join('\n')
const readSet = new Set(ctxReadText.map((s) => s.slice(4)))

const tags = new Map()
for (const f of pendingFields) {
    const inPush = new RegExp(`\\b${f}\\b`).test(pushAll)
    const inResume = new RegExp(`\\b${f}\\b`).test(resumeAll)
    const isRead = readSet.has(f)
    const t = [inPush ? '询问' : null, isRead ? '结算' : null, inResume ? '续跑' : null].filter(Boolean)
    tags.set(f, t)
}
const byCombo = new Map()
for (const [f, t] of tags) {
    const key = t.join('+') || '未判定'
    if (!byCombo.has(key)) byCombo.set(key, [])
    byCombo.get(key).push(f)
}
console.log('字段按「出现位置」分组：')
for (const [k, v] of [...byCombo.entries()].sort((a, b) => b[1].length - a[1].length)) {
    console.log(`  ${k.padEnd(14, ' ')} ${String(v.length).padStart(3)} 个  例: ${v.slice(0, 4).join(', ')}`)
}
const tsv = ['field\t出现位置', ...[...tags.entries()].sort((a, b) => a[0].localeCompare(b[0]))
    .map(([f, t]) => `${f}\t${t.join('+') || '未判定'}`)]
writeFileSync(join(ROOT, 'checks/data/ctx-stages.tsv'), tsv.join('\n') + '\n')
console.log('已写入 checks/data/ctx-stages.tsv')
