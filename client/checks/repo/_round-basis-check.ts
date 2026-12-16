/**
 * 轮次口径常驻：技能状态里的「每轮」只能用 `state.roundSerial`，不能用 `roundState.roundNumber`。
 *
 * 起因（F-446 / F-447）：项目里有两个轮次计数器，粒度完全不同。
 *   - `state.roundSerial`：每名存活角色各行动一次 +1（turn-start-phase.ts），这才是「每轮」。
 *   - `state.roundState.roundNumber`：行动单元「大回合」编号（turn-manager.ts 的 rs.roundNumber++），
 *     按行动单元推进，涨得比「每人各行动一次」快。
 *
 * 6 人局实测连调 8 次 finishTurn：roundNumber 第 3 步就从 1 到 2，roundSerial 到第 7 步才从 undefined 到 1。
 * 也就是说拿 roundNumber 当「每轮」的技能，会在同一轮内被重置多次 —— 玩家能用的次数比文本允许的多。
 *
 * 排查时踩过的坑：最初只用 `roundState.roundNumber` 这个字面量 grep，漏了 `rs.roundNumber++` 这种别名写法，
 * 一度误判成「身份局从不动 roundNumber」。所以这条检查按「同一行里既有 roundNumber 又有 xxxRound 字段」来判，
 * 不依赖具体写法。
 *
 * 基线 `checks/data/round-basis-baseline.json` 收的是「日志 / 存档 / 界面显示 / 大回合自增」这类
 * 合法使用点。技能状态字段不许进基线：新增一处即红。
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { check, finishChecks } from '../harness'

const BASELINE = join(process.cwd(), 'checks', 'data', 'round-basis-baseline.json')
const WRITE_BASELINE = process.argv.includes('--write-baseline')
const ROOTS = [join(process.cwd(), 'src', 'engine'), join(process.cwd(), 'src', 'pages')]

function walk(dir: string): string[] {
    const out: string[] = []
    for (const name of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, name.name)
        if (name.isDirectory()) out.push(...walk(full))
        else if (name.name.endsWith('.ts') || name.name.endsWith('.tsx')) out.push(full)
    }
    return out
}

/** 命中一行 → 归一化成稳定的 key（去掉行号，改代码不会因为挪行而漂移） */
type Hit = { key: string; file: string; line: number; text: string }
const hits: Hit[] = []

const FIELD_LEFT = /([A-Za-z_$][\w$]*Round)\s*(?:===|!==|=)\s*\(?(?:state\.)?(?:roundState\?*\.)?(roundNumber|rs\.roundNumber)\b/
const FIELD_RIGHT = /(?:state\.)?(?:roundState\?*\.)?(roundNumber|rs\.roundNumber)\s*(?:===|!==)\s*[^;\n]*?\b([A-Za-z_$][\w$]*Round)\b/
/** `const fooRound = state.roundState.roundNumber` —— 局部变量承接后再用，也要拦 */
const LOCAL_ALIAS = /const\s+([A-Za-z_$][\w$]*Round)\s*=\s*(?:state\.)?(?:roundState\?*\.)?(roundNumber|rs\.roundNumber)\b/

for (const root of ROOTS) {
    for (const abs of walk(root)) {
        const rel = abs.slice(process.cwd().length + 1).replace(/\\/g, '/')
        const lines = readFileSync(abs, 'utf8').split('\n')
        lines.forEach((raw, i) => {
            const text = raw.trim()
            if (!text || text.startsWith('*') || text.startsWith('//')) return
            const m = FIELD_LEFT.exec(text) ?? FIELD_RIGHT.exec(text) ?? LOCAL_ALIAS.exec(text)
            if (!m) return
            // 归一化：只保留「字段名 + 运算」这一段的形状，忽略空白
            const key = `${rel}|${text.replace(/\s+/g, ' ').slice(0, 120)}`
            hits.push({ key, file: rel, line: i + 1, text })
        })
    }
}

if (WRITE_BASELINE) {
    writeFileSync(BASELINE, JSON.stringify({
        note: '允许把 roundState.roundNumber 用于「技能状态字段」之外的地方（日志 meta / 存档 / 界面显示 / 大回合自增）。'
            + '技能限次字段一律用 state.roundSerial；新增到这里的条目必须人明确认它不是限次判定。',
        allowed: hits.map((h) => ({ key: h.key, note: '' })),
    }, null, 1) + '\n')
    console.log(`轮次口径基线已写出：${BASELINE}（${hits.length} 处）`)
    finishChecks('轮次口径（roundSerial vs roundNumber）')
}

type Entry = { key: string; note?: string }
let base: Entry[] = []
try {
    base = (JSON.parse(readFileSync(BASELINE, 'utf8')).allowed ?? []) as Entry[]
} catch { /* 没基线就当全红 */ }

const baseKeys = new Set(base.map((e) => e.key))
const nowKeys = new Set(hits.map((h) => h.key))
const added = hits.filter((h) => !baseKeys.has(h.key))
const fixed = base.filter((e) => !nowKeys.has(e.key))

check('没有新增「技能状态字段读 roundState.roundNumber」',
    added.length === 0,
    added.map((h) => `${h.file}:${h.line} → ${h.text}`).join('\n')
    + (added.length ? '\n→ 「每轮」请改用 state.roundSerial；确实不是限次判定，再跑 --write-baseline 收编' : ''))

check('已改掉的不许留在基线里（提示，不拦）', true,
    fixed.length ? `已不在扫描结果里 ${fixed.length} 处 → 跑 --write-baseline 收紧` : '')

check('基线只减不增', hits.length <= base.length,
    `当前 ${hits.length} 处，基线 ${base.length} 处`)

console.log(`扫描到 ${hits.length} 处 roundNumber 与 xxxRound 同行的写法（基线 ${base.length}）`)

// ── 第二类：测试里把 roundSerial 和 roundNumber 写成同一个值 ──
// 那种写法下，实现无论取哪个字段都能过，测不出「取错字段」。已经是 0，以后新增直接红。
const checkHits: string[] = []
for (const abs of walk(join(process.cwd(), 'checks'))) {
    const rel = abs.slice(process.cwd().length + 1).replace(/\\/g, '/')
    const lines = readFileSync(abs, 'utf8').split('\n')
    lines.forEach((line, i) => {
        if (line.trim().startsWith('*') || line.trim().startsWith('//')) return
        const m = /roundSerial\s*=\s*(\d+)/.exec(line)
        if (!m) return
        const n = m[1]
        const win = lines.slice(Math.max(0, i - 6), Math.min(lines.length, i + 13)).join('\n')
        if (new RegExp(`roundNumber\\s*[:=]\\s*${n}\\b`).test(win)) {
            checkHits.push(`${rel}:${i + 1} —— roundSerial 与 roundNumber 都写成 ${n}`)
        }
    })
}

check('测试里不许把 roundSerial 与 roundNumber 写成同一个值',
    checkHits.length === 0,
    checkHits.join('\n')
    + (checkHits.length ? '\n→ 两个计数器故意设成不同值，实现取错字段才会红' : ''))

finishChecks('轮次口径（roundSerial vs roundNumber）')