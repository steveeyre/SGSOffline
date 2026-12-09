import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = process.cwd()
const WRITE = process.argv.includes('--write')

const files = []
const walk = (d) => {
    for (const e of readdirSync(d)) {
        const p = join(d, e)
        if (statSync(p).isDirectory()) walk(p)
        else if (p.endsWith('.ts') || p.endsWith('.tsx')) files.push(p)
    }
}
walk(join(ROOT, 'src'))

const ctxPath = join(ROOT, 'src/engine/pending-context.ts')
const ctxSrc = readFileSync(ctxPath, 'utf8')
const fields = [...new Set([...ctxSrc.matchAll(/^\s+([A-Za-z_][A-Za-z0-9_]*)\?:/gm)].map((m) => m[1]))]
const baseline = new Set(readFileSync(join(ROOT, 'checks/data/ctx-unprefixed.txt'), 'utf8').split('\n').filter(Boolean))
const pending = fields.filter((f) => baseline.has(f))

// 语义词表：顺序即优先级。命中越具体越靠前，避免 "target" 把 "targetCount" 吞成锚点。
const RULES = [
    ['续跑快照', ['resume', 'usedata', 'usecard', 'snapshot', 'prevpending', 'backupto', 'carry', 'opts', 'ctx']],
    ['候选与可选', ['candidate', 'choices', 'allowed', 'eligible', 'available', 'validids', 'pool', 'targets', 'indices', 'picks', 'queue', 'asker', 'slots', 'ids']],
    ['进度与子阶段', ['stage', 'phase', 'step', 'cursor', 'progress', 'current', 'first', 'next', 'done', 'declared', 'tried', 'locked', 'round', 'times', 'skip', 'start', 'defer', 'second', 'afterend']],
    ['结果标记', ['lost', 'negated', 'declined', 'success', 'recorded', 'removed', 'cancel', 'used', 'gained', 'received', 'drawn', 'shown', 'asked', 'met', 'upgraded', 'flipped', 'judged', 'stolen', 'picked']],
    ['牌与素材', ['card', 'suit', 'value', 'name', 'nature', 'label', 'category', 'kind', 'skillid', 'trick', 'virtual', 'equip', 'weapon', 'armor', 'horse', 'judge', 'type', 'form']],
    ['数量', ['count', 'amount', 'max', 'min', 'num', 'pips', 'size', 'limit', 'remaining', 'cap', 'cost', 'delta', 'bonus', 'uses', 'need', 'required', 'hp', 'marks', 'sum']],
    ['开关与强制', ['allow', 'confirm', 'auto', 'mandatory', 'optional', 'unavoidable', 'needs', 'norespond', 'nododge', 'noself', 'prevent', 'penalty', 'reward', 'multi', 'cannot', 'must']],
    ['锚点与角色', ['index', 'idx', 'owner', 'from', 'source', 'user', 'attacker', 'victim', 'giver', 'receiver', 'drawer', 'holder', 'participant', 'caster', 'target', 'partner', 'seat', 'general', 'player', 'side', 'pos', 'mode']],
]

const classify = (f) => {
    const low = f.toLowerCase()
    for (const [kind, keys] of RULES) if (keys.some((k) => low.includes(k))) return kind
    return '私有参数'
}

const users = new Map()
for (const f of pending) {
    const where = []
    for (const file of files) {
        if (file === ctxPath) continue
        if (new RegExp(`\\b${f}\\b`).test(readFileSync(file, 'utf8'))) where.push(file.replace(ROOT + '\\', '').replace(/\\/g, '/'))
    }
    users.set(f, where)
}

const rows = pending.map((f) => {
    const kind = classify(f)
    const where = users.get(f)
    return { f, kind, scope: where.length === 1 ? '单文件' : '跨文件', files: where }
})

const byKind = new Map()
for (const r of rows) {
    if (!byKind.has(r.kind)) byKind.set(r.kind, [])
    byKind.get(r.kind).push(r)
}
console.log(`待还字段 ${rows.length} 个；按语义分类：`)
for (const [kind, list] of [...byKind.entries()].sort((a, b) => b[1].length - a[1].length)) {
    const single = list.filter((r) => r.scope === '单文件').length
    console.log(`  ${kind.padEnd(12, ' ')} ${String(list.length).padStart(3)} 个（单文件 ${single}）`)
    console.log(`      例: ${list.slice(0, 6).map((r) => r.f).join(', ')}`)
}

if (WRITE) {
    const tsv = ['field\t类别\t范围\t出现文件', ...rows
        .sort((a, b) => a.kind.localeCompare(b.kind) || a.f.localeCompare(b.f))
        .map((r) => `${r.f}\t${r.kind}\t${r.scope}\t${r.files.join(',')}`)].join('\n') + '\n'
    writeFileSync(join(ROOT, 'checks/data/ctx-taxonomy.tsv'), tsv)
    console.log('已写入 checks/data/ctx-taxonomy.tsv')
}
