/**
 * 引擎代选审计（基线棘轮）
 *
 * 规则：凡是「由角色选牌 / 选目标 / 选数量」的结算，都应由对应角色通过
 * SKILL_PICK_CARD / SKILL_CHOOSE_TARGET / TRICK_TARGET_CARD_PICK 自己选，
 * 引擎不得用 lowValueCard / worstCardsOf / pickCheapest / cheapestCards /
 * lowestHandCards / lowestCards / worstEquip 按价值或顺序替玩家代选。
 *
 * 已清零的高风险技能：绝情、破军、反侧、相赴、定叛、克己、岸然②、告变、
 * 偕举、诱阙、流离、利驭、斗阵、开济、并驱、威临、烈节、会盟（电脑席）、
 * 蛮后、探乱、远虑、同裳、踏浪、乘流。
 *
 * 剩余命中登记在 checks/data/engine-auto-pick-baseline.json（按文件计数）。
 * 哪个文件再新增代选调用会在这里报警；消掉一处后重写基线，计数只许降不许升。
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { check, finishChecks } from '../harness'

const BASELINE = join(process.cwd(), 'checks', 'data', 'engine-auto-pick-baseline.json')
const WRITE_BASELINE = process.argv.includes('--write-baseline')
const ACTIONS_ROOT = join(process.cwd(), 'src', 'engine', 'game-actions')

const PATTERNS: Array<{ name: string; re: RegExp }> = [
    { name: 'lowValueCard', re: /\blowValueCard\s*\(/g },
    { name: 'worstCardsOf', re: /\bworstCardsOf\s*\(/g },
    { name: 'worstEquip', re: /\bworstEquip\s*\(/g },
    { name: 'pickCheapest', re: /\bpickCheapest\s*\(/g },
    { name: 'cheapestCards', re: /\bcheapestCards\s*\(/g },
    { name: 'lowestHandCards', re: /\blowestHandCards\s*\(/g },
    { name: 'lowestCards', re: /\blowestCards\s*\(/g },
]

function walk(dir: string): string[] {
    const out: string[] = []
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name)
        if (entry.isDirectory()) out.push(...walk(full))
        else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) out.push(full)
    }
    return out
}

const counts = new Map<string, number>()
for (const full of walk(ACTIONS_ROOT)) {
    const rel = full.slice(ACTIONS_ROOT.length + 1).replace(/\\/g, '/')
    const text = readFileSync(full, 'utf8')
    let n = 0
    for (const { name, re } of PATTERNS) {
        const calls = [...text.matchAll(re)].length
        const defs = [...text.matchAll(new RegExp(`\\bfunction\\s+${name}\\b`, 'g'))].length
        n += Math.max(0, calls - defs)
    }
    if (n > 0) counts.set(rel, n)
}

const sorted: Record<string, number> = {}
for (const key of [...counts.keys()].sort()) sorted[key] = counts.get(key)!

let baseline: Record<string, number> = {}
try {
    baseline = JSON.parse(readFileSync(BASELINE, 'utf8')).files ?? {}
} catch { /* 首次生成 */ }

if (WRITE_BASELINE) {
    writeFileSync(BASELINE, JSON.stringify({
        note: '引擎代选 helper 的剩余调用数（按文件）。只许下降；修掉一处后用 --write-baseline 收紧。',
        files: sorted,
    }, null, 2) + '\n')
    console.log(`[引擎代选审计] 已写入基线：${Object.keys(sorted).length} 个文件，共 ${Object.values(sorted).reduce((a, b) => a + b, 0)} 处`)
} else {
    for (const [file, count] of Object.entries(sorted)) {
        const max = baseline[file] ?? 0
        check(`引擎代选未新增：${file}（${count} ≤ ${max}）`, count <= max,
            `当前 ${count}，基线 ${max}；新增的代选请改成 SKILL_PICK_CARD / SKILL_CHOOSE_TARGET 询问`)
    }
    for (const [file, max] of Object.entries(baseline)) {
        const count = sorted[file] ?? 0
        check(`引擎代选基线未过期：${file}（当前 ${count}，基线 ${max}）`, count === max,
            '已减少的代选请运行 node scripts/run-engine-checks.mjs checks/repo/_engine-auto-pick-check.ts --write-baseline 收紧基线')
    }
}

finishChecks('引擎代选审计：只许减少不许新增')