// 阶段额度类标记的体检：找出「守卫写了、字段没人写」的三种形态。
// 用法（在 client/ 下）：node scripts/audit/phase-marks.mjs
//
// 背景：探锋 / 孤城的 `*PhaseKey` 曾经只读不写（限一次形同虚设），孤城的 `guchengCount`
// 只加不减（X 累积成整局拼点数），戚乱的 `turnDeathCount`、罪论的 `discardedCardThisTurn`
// 则是「只有复位、没有置位」。这三类问题在 tsc 下全都静默，只能靠读写配对扫出来。
//
// 输出三段：
//   A 只读未写      —— 守卫恒不成立（最严重）
//   B 只有复位、没有置位 —— 同样让守卫/条件恒成立或恒不成立
//   C 只加不减      —— 计数跨阶段累积，文本若写「本阶段/本回合」就是 bug
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const collect = (root) => {
    const out = []
    const walk = (dir) => {
        for (const name of readdirSync(dir)) {
            const p = join(dir, name)
            const st = statSync(p)
            if (st.isDirectory()) walk(p)
            else if (/\.ts$/.test(name) && !/\.d\.ts$/.test(name)) out.push(p)
        }
    }
    walk(root)
    return out
}

const ENGINE = collect('src/engine')
const DECL = collect('../shared/src/types')

// 关心的字段名：阶段标记、次数、计数、集合
const NAME_RE = /(PhaseKey|Used|Uses|Times|Count|Categories|Options)$/
// protocol.ts 里的枚举成员不是字段，排除
const SKIP_DECL_FILES = /[/\\](protocol|cards|skills)\.ts$/

const declared = new Map()
for (const f of DECL) {
    if (SKIP_DECL_FILES.test(f)) continue
    readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        const m = line.match(/^\s+([A-Za-z0-9_]+)\??:\s*(string|number|boolean|string\[\])\b/)
        if (!m || !NAME_RE.test(m[1])) return
        if (!declared.has(m[1])) declared.set(m[1], `${f}:${i + 1}`)
    })
}

const stats = new Map([...declared.keys()].map(n => [n, { inc: [], reset: [], set: [], reads: 0 }]))
for (const f of ENGINE) {
    readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        for (const n of declared.keys()) {
            const re = new RegExp(`\\.${n}\\b`, 'g')
            let mm
            while ((mm = re.exec(line))) {
                const after = line.slice(mm.index + mm[0].length).trim()
                const st = stats.get(n)
                const loc = `${f.replace(/^src[\\/]engine[\\/]/, '')}:${i + 1} ${line.trim()}`
                if (/^(\+=|\+\+)/.test(after)) { st.inc.push(loc); continue }
                const eq = after.match(/^=(?!=)\s*(.*)$/)
                if (eq) {
                    const rhs = eq[1]
                    if (/^(0|\[\]|false|undefined|null)\b/.test(rhs)) st.reset.push(loc)
                    else if (/\(.*\)\s*\+\s*1$/.test(rhs)) st.inc.push(loc)
                    else st.set.push(loc)
                    continue
                }
                st.reads++
            }
        }
    })
}

const readOnly = [...stats.entries()].filter(([, v]) => v.reads > 0 && v.set.length + v.reset.length + v.inc.length === 0)
const resetOnly = [...stats.entries()].filter(([, v]) => v.reset.length > 0 && v.set.length === 0 && v.inc.length === 0)
const accumulate = [...stats.entries()].filter(([, v]) => v.inc.length > 0 && v.reset.length === 0)
const dead = [...stats.entries()].filter(([, v]) => v.reads === 0 && v.set.length + v.reset.length + v.inc.length === 0)

const dump = (title, hint, rows) => {
    console.log(`\n=== ${title}（${rows.length}）${hint ? ' —— ' + hint : ''} ===`)
    for (const [n, v] of rows) {
        console.log(`\n### ${n}  声明=${declared.get(n)}`)
        console.log(`  置位=${v.set.length} 复位=${v.reset.length} 累加=${v.inc.length} 读=${v.reads}`)
        for (const l of [...v.set, ...v.reset, ...v.inc].slice(0, 4)) console.log('  WRITE ' + l)
        console.log('')
    }
}

console.log(`扫描字段 ${stats.size} 个（声明取自 shared/src/types，读写取自 client/src/engine）`)
dump('A. 只读未写', '守卫恒不成立，等同没有限制', readOnly)
dump('B. 只有复位、没有置位', '条件恒成立或恒不成立', resetOnly)
dump('C. 只加不减', '文本若写「本阶段/本回合」，X 会跨阶段累积', accumulate)
dump('D. 声明后从来没被引用', '重构/改名后的残留，删不删都不影响行为', dead)

console.log('\n提示：A/B 里的字段若属于「每回合限一次」的技能，通常应在 handleUse 里补一次写入；')
console.log('     C 里的字段应在 beginActionPhase / runTurnStart 里补复位。')
console.log('     注意 A 段会有误报：只以对象字面量写进 pending.context 的键（形如 `{ fooCount: x }`）')
console.log('     不会被本脚本算作写入，看到候选先用 grep 复核。')
