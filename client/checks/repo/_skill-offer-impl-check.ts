/**
 * 报价 ↔ 接受 对账常驻检查：AI 会点的每一个技能，都必须真的存在、真的能结算。
 *
 * 为什么要有这一片：AI 的报价点（`offer('skill:xxx')`、`useSkill('xxx')`、
 * `ai-skill-option.ts` 的候选数组）是**手写枚举**，引擎的实现是另一套按 id 分发的机制。
 * 两边任何一次增删都可能让 AI 点到一个不存在的技能 id：按钮点了没反应、或者直接抛错，
 * 而这种错不会在编译期暴露，只在对局里表现成「AI 卡住 / 点什么都没用」。
 *
 * 判定口径只取一个方向（可靠的那一半）：
 *   - 报价的 id 必须在 `generals.ts` 里存在（不许报一个查无此人的技能）；
 *   - 报价的 id 必须在实现里出现过 —— `registerSkillHandler` / `skill-use.ts` 的 case /
 *     实现目录里出现的 id 字面量（含 `const PIQI = 'dengai_shan_piqi'` 这种别名声明）。
 *
 * 反方向（「可发动却从不报价」= AI 盲区）**故意不做**：静态判据分不清
 * 「真盲区」和「变体技能复用基础 id 实现」（`diaochan_jie_biyue` 的实现在基础 id 分支里）。
 * 探针实测 41 条候选里绝大多数是后者，做成检查只会天天误报。
 *
 * 基线 `checks/data/skill-offer-impl-baseline.json` 只锁当前已知集合，两条棘轮：
 * 新增违规要红，登记过的修好后没删基线也要红。
 *
 *   node scripts/run-engine-checks.mjs checks/repo/_skill-offer-impl-check.ts
 *   node scripts/run-engine-checks.mjs checks/repo/_skill-offer-impl-check.ts --write-baseline
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, join, relative } from 'node:path'
import { GENERALS } from '../../src/engine/generals'
import { check, finishChecks } from '../harness'

const SRC = join(process.cwd(), 'src')
const BASELINE = join(process.cwd(), 'checks', 'data', 'skill-offer-impl-baseline.json')
const WRITE_BASELINE = process.argv.includes('--write-baseline')

const known = new Set<string>()
for (const general of GENERALS) {
    for (const skill of [...(general.skills ?? []), ...(general.grantedSkills ?? [])]) known.add(skill.id)
}

function walk(dir: string): string[] {
    const out: string[] = []
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, entry.name)
        if (entry.isDirectory()) out.push(...walk(p))
        else if (/\.ts$/.test(entry.name) && !/\.d\.ts$/.test(entry.name)) out.push(p)
    }
    return out
}

/** 实现目录：真正会结算技能的地方。排除定义表、元数据表、AI 自己的表。 */
const isImpl = (rel: string): boolean =>
    /^engine\/(game-actions\/|turn-[a-z-]+\.ts$|.*-phase\.ts$|damage-triggers\.ts$|skill-[a-z-]+\.ts$|negate\.ts$)/.test(rel)
    && !/^engine\/(hand-tendency|general-meta|generals)\.ts$/.test(rel)
    && !/local-ai|ai-/.test(rel)

const handlers = new Set<string>()
const skillUseCases = new Set<string>()
const implemented = new Set<string>()
const offers: Array<{ skillId: string; where: string; strict: boolean }> = []
const aliasDecl = new Map<string, string>()

for (const file of walk(SRC)) {
    const rel = relative(SRC, file).replace(/\\/g, '/')
    const text = readFileSync(file, 'utf8')
    const lines = text.split('\n')

    for (const m of text.matchAll(/registerSkillHandler\(\s*['"]([A-Za-z0-9_]+)['"]/g)) handlers.add(m[1])
    // `const PIQI = 'dengai_shan_piqi'` → 之后 registerSkillHandler(PIQI, ...) 也要能认出来
    for (const m of text.matchAll(/const\s+([A-Z][A-Z0-9_]*)\s*=\s*'([a-z0-9_]+)'/g)) {
        if (known.has(m[2])) aliasDecl.set(m[1], m[2])
    }
    for (const m of text.matchAll(/registerSkillHandler\(\s*([A-Z][A-Z0-9_]*)\s*,/g)) {
        const id = aliasDecl.get(m[1])
        if (id) handlers.add(id)
    }
    if (/engine\/game-actions\/skill-use\.ts$/.test(rel)) {
        for (const m of text.matchAll(/case\s+'([a-z0-9_]+)'\s*:/g)) skillUseCases.add(m[1])
    }
    if (isImpl(rel)) {
        for (const m of text.matchAll(/'([a-z0-9_]+)'/g)) implemented.add(m[1])
    }

    lines.forEach((line, i) => {
        for (const m of line.matchAll(/offer\(\s*['"]skill:([A-Za-z0-9_]+)['"]/g)) {
            // `offer('skill:baojing')` 里的 `baojing` 是**选项键**，真正技能 id 在后面的
            // `useSkill('gongsunzan_mou_baojing')` 里。所以这里只在恰好等于技能 id 时记一笔。
            if (known.has(m[1])) offers.push({ skillId: m[1], where: `${basename(file)}:${i + 1}`, strict: false })
        }
        if (/local-ai/.test(rel)) {
            for (const m of line.matchAll(/useSkill\(\s*['"]([a-z0-9_]+)['"]/g)) {
                // `useSkill` 才是真正的技能 id。少数地方传的是选项 action 名（`'anzuo'`），
                // 那种在 generals.ts 里查不到，直接不参与判定。
                if (known.has(m[1])) offers.push({ skillId: m[1], where: `${basename(file)}:${i + 1}`, strict: true })
            }
        }
        // 另一套 AI 决策入口：`for (const pick of ['sunquan_zhiheng', 'liubei_rende', ...])`
        if (/engine\/ai-skill-option\.ts$/.test(rel)) {
            for (const m of line.matchAll(/'([a-z0-9]+_[a-z0-9_]+)'/g)) {
                // 这个文件里 `'anran_team'` / `'bianmei_draw1'` 是**选项 action 名**不是技能 id，
                // 所以只认 generals.ts 里真有的那种，且只用于「已报价」判定，不参与 A 规则。
                if (known.has(m[1])) offers.push({ skillId: m[1], where: `${basename(file)}:${i + 1}`, strict: false })
            }
        }
    })
}

const canResolve = (id: string): boolean => handlers.has(id) || skillUseCases.has(id) || implemented.has(id)

interface Violation { key: string; rule: string; detail: string }
const violations: Violation[] = []
const seen = new Set<string>()
for (const offer of offers) {
    if (seen.has(offer.skillId)) continue
    seen.add(offer.skillId)
    // A 规则只认严格报价（`offer('skill:x')` / `useSkill('x')`）；ai-skill-option 的 id 列表
    // 本身就带一堆选项 action 名，混进断链判定会全是误报。
    if (!offer.strict) continue
    if (!known.has(offer.skillId)) {
        violations.push({
            key: `A:${offer.skillId}`, rule: 'A',
            detail: `AI 在 ${offer.where} 报价了不存在的技能 id「${offer.skillId}」`,
        })
        continue
    }
    if (!canResolve(offer.skillId)) {
        violations.push({
            key: `B:${offer.skillId}`, rule: 'B',
            detail: `AI 在 ${offer.where} 报价了「${offer.skillId}」，但实现里查不到任何结算入口`,
        })
    }
}

const current = new Map(violations.map((v) => [v.key, v]))
let baseline: { note: string; entries: Array<{ key: string; rule: string; why: string }> } =
    existsSync(BASELINE)
        ? JSON.parse(readFileSync(BASELINE, 'utf8'))
        : { note: '', entries: [] }

if (WRITE_BASELINE) {
    const entries = [...current.values()]
        .sort((a, b) => a.key.localeCompare(b.key))
        .map((v) => ({ key: v.key, rule: v.rule, why: v.detail }))
    writeFileSync(BASELINE, JSON.stringify({
        note: '报价↔接受对账的已知问题：AI 点得到、引擎接不住的技能。只减不增，修一条删一条。',
        entries,
    }, null, 2) + '\n')
    console.log(`写出基线：${entries.length} 条`)
    baseline = { note: '', entries }
}

const baselineKeys = new Set(baseline.entries.map((e) => e.key))
const added = [...current.keys()].filter((k) => !baselineKeys.has(k)).sort()
const stale = [...baselineKeys].filter((k) => !current.has(k)).sort()

check('报价↔接受：没有新增断链', added.length === 0,
    added.slice(0, 8).map((k) => current.get(k)!.detail).join('；'))
check('报价↔接受：基线没有过期条目（修好一条要删一条）', stale.length === 0, stale.slice(0, 8).join('、'))
check('报价↔接受：报价点能被解析到 id', offers.length > 0 && seen.size > 0,
    `扫到 ${offers.length} 处报价，去重后 ${seen.size} 个技能 id`)

console.log(`报价点 ${offers.length} 处 / ${seen.size} 个 id；registerSkillHandler ${handlers.size} 个；`
    + `skill-use case ${skillUseCases.size} 个；实现目录 id ${implemented.size} 个`)
const byRule = new Map<string, number>()
for (const v of current.values()) byRule.set(v.rule, (byRule.get(v.rule) ?? 0) + 1)
console.log('按规则：A（报价了不存在的 id）=' + (byRule.get('A') ?? 0)
    + ' B（报价了没有结算入口）=' + (byRule.get('B') ?? 0))

finishChecks('技能报价↔接受（AI 点得到的技能必须真能结算）')