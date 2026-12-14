/**
 * 上下文键归属（静态、精确版）：`context: { ... }` 字面量里本来就带 `skillId`，
 * 所以归属不必靠「写点附近找技能 id」，直接读这个字面量即可。
 * 技能 id 是参数（`pushXxxAsk(state, general, skillId, ...)`）时，再从调用点取实参字面量。
 *
 * 输出 `checks/data/ctx-owner.tsv`：字段 → 归属技能 id（多个用 | 分隔，0 个表示静态推不出来）。
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from '../../../node_modules/typescript/lib/typescript.js'

function walk(dir, out = []) {
    for (const name of readdirSync(dir)) {
        const p = join(dir, name)
        if (statSync(p).isDirectory()) walk(p, out)
        else if (name.endsWith('.ts')) out.push(p)
    }
    return out
}

const files = walk('src')
const sfCache = new Map()
for (const p of files) sfCache.set(p, ts.createSourceFile(p, readFileSync(p, 'utf8'), ts.ScriptTarget.ES2020, true, ts.ScriptKind.TS))

const gens = readFileSync('src/engine/generals.ts', 'utf8')
const skillIds = new Set([...gens.matchAll(/id: '([a-z0-9_]+)'/g)].map((m) => m[1]))

/**
 * 询问构造函数传的是「子阶段 id」（`xunchen_zu_sankuang_give`、`zhanghe_qiaobian_resume`），
 * 不是 `generals.ts` 里的真技能 id。按前缀逐段回退，能找到真技能 id 就算有归属。
 */
function baseSkillOf(text) {
    if (skillIds.has(text)) return text
    const segs = text.split('_')
    for (let i = segs.length - 1; i > 0; i--) {
        const cand = segs.slice(0, i).join('_')
        if (skillIds.has(cand)) return cand
    }
    return null
}

const owner = new Map() // field → Set<sid>
const ctxCount = new Map() // field → 出现在多少个 context 字面量里（判断「是不是只有这个技能在用」）
const note = (field, sid) => {
    if (!sid) return
    if (!owner.has(field)) owner.set(field, new Set())
    owner.get(field).add(sid)
}

/** context 字面量里的键；返回 { keys, sid | paramName }
 *  skillId 的取值形态按「降级顺序」解析：
 *  1. 字符串字面量 'x'
 *  2. 文件内 const 常量（`const DENGFENG = 'zhangliao_mou_dengfeng'; skillId: DENGFENG`）
 *  3. 模板拼接 `${DENGFENG}_target`（每个插值都能解析成常量时才算）
 *  4. 形参 / 局部函数返回值 → 交给调用点二次解析
 */
function readContextLiteral(node, consts) {
    const keys = []
    let sid = null
    let param = null
    const asText = (expr) => {
        if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) return expr.text
        if (ts.isIdentifier(expr) && consts?.has(expr.text)) return consts.get(expr.text)
        if (ts.isTemplateExpression(expr)) {
            let out = expr.head.text
            for (const span of expr.templateSpans) {
                const v = asText(span.expression)
                if (v === null) return null
                out += v + span.literal.text
            }
            return out
        }
        return null
    }
    for (const prop of node.properties) {
        if (ts.isPropertyAssignment(prop) && ts.isIdentifier(prop.name)) {
            const name = prop.name.text
            if (name === 'skillId') {
                const resolved = asText(prop.initializer)
                if (resolved) sid = resolved
                else if (ts.isIdentifier(prop.initializer)) param = prop.initializer.text
            } else keys.push(name)
        } else if (ts.isShorthandPropertyAssignment(prop)) {
            if (prop.name.text === 'skillId') param = 'skillId'
            else keys.push(prop.name.text)
        }
    }
    return { keys, sid, param }
}

/** 最近的祖先 CallExpression（跳过参数对象本身） */
function nearestCall(node) {
    let cur = node.parent
    while (cur) {
        if (ts.isCallExpression(cur)) return cur
        if (ts.isFunctionLike(cur)) return null
        cur = cur.parent
    }
    return null
}

// 需要二次解析的函数：字段 → { param: 形参名, fnName, file }
const pending = [] // { keys, param, fnName, file }

for (const [p, sf] of sfCache) {
    // 文件内的字符串常量：`const X = 'literal'` / `const X = \`literal\``
    const consts = new Map()
    sf.forEachChild(function collect(node) {
        if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer
            && (ts.isStringLiteral(node.initializer) || ts.isNoSubstitutionTemplateLiteral(node.initializer))) {
            consts.set(node.name.text, node.initializer.text)
        }
        node.forEachChild(collect)
    })
    /** 找包住 node 的最近函数名 */
    const enclosingFn = (node) => {
        let cur = node.parent
        while (cur) {
            if (ts.isFunctionDeclaration(cur) && cur.name) return cur.name.text
            if ((ts.isArrowFunction(cur) || ts.isFunctionExpression(cur)) && ts.isVariableDeclaration(cur.parent) && ts.isIdentifier(cur.parent.name)) return cur.parent.name.text
            cur = cur.parent
        }
        return null
    }
    function visit(node) {
        if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name) && node.name.text === 'context'
            && ts.isObjectLiteralExpression(node.initializer)) {
            const { keys, sid, param } = readContextLiteral(node.initializer, consts)
            for (const k of keys) ctxCount.set(k, (ctxCount.get(k) ?? 0) + 1)
            if (sid) for (const k of keys) note(k, sid)
            else if (param) {
                const fn = enclosingFn(node)
                if (fn) pending.push({ keys, param, fn, file: p })
            }
        }
        // 形态二：询问构造函数把 skill id 当实参，字段写在实参对象的 `extra` 里
        //   `askPickCard(state, target, 'xunchen_zu_sankuang_give', ..., { ..., extra: { sankuangOwnerIndex } })`
        // 形态三：实参对象本身就是上下文的载体（没有 extra 包一层）
        //   `askChooseTarget(state, general, 'xunchen_zu_sankuang_target', ..., candidates, { sankuangCardId })`
        if (ts.isObjectLiteralExpression(node)) {
            const call = nearestCall(node)
            const asExtra = ts.isPropertyAssignment(node.parent) && ts.isIdentifier(node.parent.name)
                && node.parent.name.text === 'extra'
            const asArg = ts.isCallExpression(node.parent) && node.parent.arguments.includes(node)
            if (call && (asExtra || asArg) && !(ts.isPropertyAssignment(node.parent) && ts.isIdentifier(node.parent.name)
                && node.parent.name.text === 'context')) {
                const sid = call.arguments
                    .map((a) => (ts.isStringLiteral(a) ? baseSkillOf(a.text) : null))
                    .find(Boolean)
                if (sid) {
                    const keys = []
                    for (const prop of node.properties) {
                        if (ts.isPropertyAssignment(prop) && ts.isIdentifier(prop.name) && prop.name.text !== 'skillId') keys.push(prop.name.text)
                        else if (ts.isShorthandPropertyAssignment(prop) && prop.name.text !== 'skillId') keys.push(prop.name.text)
                    }
                    for (const k of keys) ctxCount.set(k, (ctxCount.get(k) ?? 0) + 1)
                    for (const k of keys) note(k, sid)
                }
            }
        }
        node.forEachChild(visit)
    }
    visit(sf)
}

// 第二次：按形参名在调用点取实参里唯一的技能 id 字面量
const paramIndex = (sf, fnName) => {
    let found = null
    sf.forEachChild(function v(node) {
        if (found) return
        if (ts.isFunctionDeclaration(node) && node.name?.text === fnName) found = node
        if (ts.isVariableStatement(node)) {
            for (const d of node.declarationList.declarations) {
                if (ts.isIdentifier(d.name) && d.name.text === fnName && d.initializer) found = d.initializer
            }
        }
        node.forEachChild(v)
    })
    return found
}

for (const item of pending) {
    const sf = sfCache.get(item.file)
    const fnNode = paramIndex(sf, item.fn)
    if (!fnNode) continue
    const params = fnNode.parameters
    const idx = params.findIndex((prm) => ts.isIdentifier(prm.name) && prm.name.text === item.param)
    if (idx < 0) continue
    // 全仓找调用点，取第 idx 个实参的字符串字面量（必须是已知技能 id）
    for (const [, other] of sfCache) {
        function v(node) {
            if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === item.fn) {
                const arg = node.arguments[idx]
                if (arg && ts.isStringLiteral(arg) && skillIds.has(arg.text)) {
                    for (const k of item.keys) note(k, arg.text)
                }
            }
            node.forEachChild(v)
        }
        v(other)
    }
}

const baseline = readFileSync('checks/data/ctx-unprefixed.txt', 'utf8').split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
const rows = baseline.map((f) => {
    const s = owner.get(f)
    return `${f}\t${s ? [...s].join('|') : ''}\t${s ? s.size : 0}\t${ctxCount.get(f) ?? 0}`
})
writeFileSync('checks/data/ctx-owner.tsv', ['字段\t归属\t归属数\t出现于几个context', ...rows].join('\n') + '\n')

/** 只在一个 context 字面量里出现、且那个字面量带技能 id → 真·技能私有 */
const isPrivate = (f) => (ctxCount.get(f) ?? 0) === 1 && owner.has(f) && owner.get(f).size === 1

/** 建议名：去掉与技能 id 重复的领词（含拼写差一位的情况），保留其余驼峰 */
function dist(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 99
    const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
    for (let j = 0; j <= b.length; j++) dp[0][j] = j
    for (let i = 1; i <= a.length; i++) {
        for (let j = 1; j <= b.length; j++) {
            dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
        }
    }
    return dp[a.length][b.length]
}
function suggestName(field, sid) {
    const words = field.match(/[A-Z]?[a-z0-9]+|[A-Z]+(?![a-z])/g) ?? [field]
    const segs = sid.split('_')
    const rest = [...words]
    // 领词与技能 id 的某一段重复（含一位拼写差）就去掉，最多去掉两个
    for (let k = 0; k < 2 && rest.length > 1; k++) {
        const w = rest[0].toLowerCase()
        const dup = segs.some((s) => s === w || (w.length >= 4 && dist(w, s) <= 1))
        if (!dup) break
        rest.shift()
    }
    const tail = rest.join('').replace(/^./, (c) => c.toLowerCase())
    return `${sid}_${tail}`
}

const uniq = baseline.filter((f) => owner.has(f) && owner.get(f).size === 1)
const priv = uniq.filter(isPrivate)
const multiCtx = uniq.filter((f) => (ctxCount.get(f) ?? 0) > 1)
console.log(`静态归属：待还 ${baseline.length}；唯一 ${uniq.length}（其中只出现在 1 个 context ${priv.length}）；多归属 ${baseline.filter((f) => owner.has(f) && owner.get(f).size > 1).length}`)
writeFileSync('checks/data/ctx-owner-proposals.tsv',
    priv.map((f) => {
        const sid = [...owner.get(f)][0]
        return `${f}\t${sid}\t${suggestName(f, sid)}`
    }).join('\n') + '\n')
console.log('\n[只出现在一个 context 的私有字段（建议改名）]')
console.log(priv.slice(0, 30).map((f) => {
    const sid = [...owner.get(f)][0]
    return `  ${f} → ${suggestName(f, sid)}`
}).join('\n'))
