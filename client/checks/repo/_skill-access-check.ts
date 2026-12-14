/**
 * 「这个武将有没有这个技能」只允许从 `engine/skill-state.ts` 问。
 *
 * 为什么值得一条断言：这一句原本在 18 处各写了一遍（引擎开局发标记、界面按钮、
 * 无懈面板、桃询问面板），每处各写一遍 `x.skills.some(s => s.id === '...')`。
 * 后果不是报错，而是**答得不一致**：有的地方看 `lostSkills`（蹈节丢掉技能后仍会出按钮）、
 * 有的地方不做变体归一（界/竞形态认不出来）。`tsc` 一句话都不会说。
 *
 * 两个层次要分开，别再混：
 *   - `hasDefinedSkill(def, id)`：卡面文本层面（开局发标记、发牌、UI 判断"印了什么"），
 *     **不做变体归一**——`sunce_hunzi` 与 `sunce_jie_hunzi` 必须分开问。
 *   - `generalHasSkill(general, id)`：局中状态层面（会看 lostSkills / acquiredSkills 并归一）。
 *
 * 只扫 `src/`：`checks/` 里构造夹具时直接读 `def.skills` 是合理的。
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

const ALLOWED = new Set(['engine/skill-state.ts', 'engine/generals.ts'])
const rel = (p: string) => p.slice(ROOT.length + 1).replace(/\\/g, '/')

/**
 * 四个「看起来像、其实不是」的用法，逐条写明为什么不能换成 skill-state：
 *  - `legal-actions` 的 `knowable`：要的是**变体归一**的卡面判断（`skillMatches`），
 *    `hasDefinedSkill` 恰恰故意不归一，换过去界/竞形态就认不出；
 *  - `log-meta` 按**技能名**匹配日志文案，与技能 id 无关；
 *  - `hand-tendency` 的 `rule.skills` 是规则自己的技能清单，不是武将定义；
 *  - `ai-taunt` 的 `has()` 用 `skillsOf(g)`（含局中获得），且觉醒条件必须按字面区分
 *    `sunce_hunzi` / `sunce_jie_hunzi`——归一之后两条分支会互相吃掉。
 */
const EXEMPT = [
    { file: 'engine/legal-actions.ts', pattern: 'def?.skills.some((s) => skillMatches(' },
    { file: 'engine/log-meta.ts', pattern: 'def?.skills.some((s) => s.name === name)' },
    { file: 'engine/hand-tendency.ts', pattern: 'rule.skills.some(' },
    { file: 'engine/ai-taunt.ts', pattern: 'skills.some((s) => s.id === id)' },
]

const inlineDefSkill: string[] = []
const inlineIdSkill: string[] = []
for (const file of walk(ROOT)) {
    const name = rel(file)
    if (ALLOWED.has(name)) continue
    const text = readFileSync(file, 'utf8')
    text.split('\n').forEach((line, i) => {
        const exempt = EXEMPT.some((e) => e.file === name && line.includes(e.pattern))
        if (exempt) return
        // 只看「武将定义」这一侧的绕过：`def.skills` / `getGeneralById(...)?.skills`
        if (/(?:\bdef\??\.skills|getGeneralById\([^)]*\)\?\.skills)\s*\.some\(/.test(line)) {
            inlineDefSkill.push(`${name}:${i + 1}: ${line.trim()}`)
        }
        if (/\bskills\.some\(\s*\(?\s*s\s*\)?\s*=>\s*s\.id\s*===/.test(line)) inlineIdSkill.push(`${name}:${i + 1}: ${line.trim()}`)
    })
}

check('没有模块绕开 skill-state 自己写「卡面有没有这个技能」', inlineDefSkill.length === 0,
    inlineDefSkill.slice(0, 8).join('\n'))
check('没有模块用字面 id 比较代替技能判定', inlineIdSkill.length === 0,
    inlineIdSkill.slice(0, 8).join('\n'))

// 两个层次的助手必须真的存在，且语义写在注释里（这条防的是「有人图省事把两层合并成一层」）
const skillState = readFileSync(join(ROOT, 'engine', 'skill-state.ts'), 'utf8')
check('skill-state 同时提供定义层与状态层两个入口',
    skillState.includes('export function hasDefinedSkill(')
    && skillState.includes('export function generalIdHasSkill(')
    && skillState.includes('export function generalHasSkill('),
    'skill-state.ts')

finishChecks('技能归属口径检查')
