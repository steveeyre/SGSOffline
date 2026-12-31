/**
 * 断链常驻：每个弹出的询问都必须有结算。
 *
 * 起因（F-443）：族陆景【绝围】在 `card-play-tail.ts` 里 push 了一条带「重铸 / 令此牌无效」两个选项的询问。
 * 排查时先按 `registerSkillResponse(..., 'lujing_zu_juewei', ...)` 单条形式 grep，没 grep 到，
 * 一度判成「响应侧完全缺失」并手写了一版 handler；后来发现应答其实写在
 * `responses/slash.ts` 的 `SLASH_RESPONSES` 表里，键是 `'SKILL_ACTIVATE_CONFIRM|lujing_zu_juewei'`。
 * 手写的那版反而覆盖了原实现（原版会让玩家自己选哪张装备牌，手写版直接取装备区第一张），已回滚。
 *
 * 所以这条检查存在的意义是：**应答侧写法太多，靠人眼 grep 一定会漏**。全库至少有九种分派：
 *   1. `registerSkillResponse(type, id)` / `registerSkillResponseMatched`
 *   2. `registerSkillOption(id)`
 *   3. `registerSkillHandler(id)`
 *   4. `registerAutoExecute(id)`（自动执行表，摸牌 / 铁索传导这类延后结算）
 *   5. `handleSkillActivateConfirm` 里 `case 'id':`
 *   6. `responses/*.ts` 的 `'TYPE|id': handler` 表键（绝围就是这种）
 *   7. `respond-target-pick.ts` 里 `if (skillId === 'id')`
 *   8. 直接按 `ResponseType` 分派、与 skillId 无关（如 `zhangjiao_leiji`，这条路静态查不到 id）
 *   9. 纯内部续接标记（`xxx_resume` / `xxx_finish` / `xxx_cleanup`），由 `resumeAfter...` 机制驱动，不是玩家响应
 *
 * 1~7 都能静态判定；8、9 会落进基线当已知项。基线的意义是「不许新增」：
 * 谁再写一条只 push 不接的询问，这里立刻红并点名。
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ResponseType } from 'sgsoffline-shared'
import '../../src/engine/game-actions'
import { getSkillHandler, getSkillOption, getSkillResponse } from '../../src/engine/skill-registry'
import { registeredSkillUseCases } from '../../src/engine/game-actions/use-case-registry'
import { check, finishChecks } from '../harness'

const BASELINE = join(process.cwd(), 'checks', 'data', 'skill-orphan-ask.json')
const WRITE_BASELINE = process.argv.includes('--write-baseline')
const ENGINE_ROOT = join(process.cwd(), 'src', 'engine')

function walk(dir: string): string[] {
    const out: string[] = []
    for (const name of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, name.name)
        if (name.isDirectory()) out.push(...walk(full))
        else if (name.name.endsWith('.ts')) out.push(full)
    }
    return out
}

const files = walk(ENGINE_ROOT).map((f) => ({ rel: f.slice(ENGINE_ROOT.length + 1), text: readFileSync(f, 'utf8') }))

const asked = new Map<string, string>()
for (const { rel, text } of files) {
    // X 变量登记（registerSkillXVariable({ skillId: 'x' })）不是玩家询问；先剥掉避免误判为断链
    const scanText = text.replace(/registerSkillXVariable\(\{[\s\S]*?\}\)/g, '')
    for (const m of scanText.matchAll(/askSkill\(\s*[^,]+,\s*[^,]+,\s*'([a-z0-9_]+)'/g)) {
        if (!asked.has(m[1])) asked.set(m[1], rel)
    }
    for (const m of scanText.matchAll(/askChooseTarget\(\s*[^,]+,\s*[^,]+,\s*'([a-z0-9_]+)'/g)) {
        if (!asked.has(m[1])) asked.set(m[1], rel)
    }
    // 手写 `pendingResponseQueue.push({ context: { skillId: 'x' } })` 不走 askSkill，
    // 绝围（F-441）就是这种形态：只收 askSkill 会漏掉它。内部子步骤标记会在基线里带上 note。
    for (const m of scanText.matchAll(/skillId:\s*'([a-z0-9_]+)'/g)) {
        if (!asked.has(m[1])) asked.set(m[1], rel)
    }
}

const switchCases = new Set<string>()
for (const { text } of files) {
    for (const m of text.matchAll(/case\s+['"]([a-z0-9_]+)['"]\s*:/g)) switchCases.add(m[1])
    // `respond-target-pick.ts` 这类文件用 `if (skillId === 'x')` 的 if 链按 id 分派
    for (const m of text.matchAll(/skillId\s*===\s*'([a-z0-9_]+)'/g)) switchCases.add(m[1])
    // 自动执行表：`auto-execute.ts` 的 registerAutoExecute('x', fn)（摸牌 / 传导这类延后结算）
    for (const m of text.matchAll(/registerAutoExecute\(\s*'([a-z0-9_]+)'/g)) switchCases.add(m[1])
    // `responses/*.ts` 的 `'SKILL_ACTIVATE_CONFIRM|xxx': (state, ...) => {}` 表键
    for (const m of text.matchAll(/['"][A-Z_]{6,}\|([a-z0-9_]+)['"]\s*:/g)) switchCases.add(m[1])
    // `auto-execute.ts` 的映射表键：`'xxx': (state, general, pending, ctx) => {}`
    for (const m of text.matchAll(/^\s*'([a-z0-9_]+)':\s*\(state,\s*general,\s*pending,\s*ctx\)/gm)) switchCases.add(m[1])
    // `respond-skill-activate.ts` 的技能发动确认表：`const CONFIRM_CASE_HANDLERS = { 'xxx': fn }`
    const mapStart = text.indexOf('const CONFIRM_CASE_HANDLERS')
    if (mapStart >= 0) {
        const mapText = text.slice(mapStart)
        const mapEnd = mapText.indexOf('\n}')
        const mapBody = mapEnd >= 0 ? mapText.slice(0, mapEnd) : mapText
        for (const m of mapBody.matchAll(/^\s{4}['"]([a-z0-9_]+)['"]\s*:/gm)) switchCases.add(m[1])
    }
}

const TYPES = [
    ResponseType.SKILL_ACTIVATE_CONFIRM,
    ResponseType.SKILL_PICK_CARD,
    ResponseType.SKILL_CHOOSE_TARGET,
    // 过河拆桥类「选目标的牌」与「把牌交给指定角色」也都是玩家响应询问，
    // 董昭【瞒天过海】两段式（取一张 / 交一张）就走这两个 type
    ResponseType.TRICK_TARGET_CARD_PICK,
    ResponseType.SKILL_GIVE_CARDS,
]

const useCases = new Set(registeredSkillUseCases())
const orphan: Array<{ id: string; file: string }> = []
for (const [id, file] of asked) {
    const hasHandler = TYPES.some((t) => !!getSkillResponse(t, id))
    if (hasHandler || getSkillOption(id) || getSkillHandler(id) || useCases.has(id) || switchCases.has(id)) continue
    orphan.push({ id, file })
}
orphan.sort((a, b) => a.id.localeCompare(b.id))

if (WRITE_BASELINE) {
    const prev = new Map<string, string>()
    try {
        for (const e of JSON.parse(readFileSync(BASELINE, 'utf8')).orphan ?? []) prev.set(e.id, e.note ?? '')
    } catch { /* 首次写出 */ }
    writeFileSync(BASELINE, JSON.stringify({
        note: '静态对账查不到应答的询问 id。多数是「按 ResponseType 直接分派」或「内部续接标记」'
            + '（_resume/_finish/_cleanup/_settle/_next，由 resumeAfter... 驱动），不是玩家响应询问。'
            + '真正的响应询问断链应为 0；新增即红，确认属于第 8/9 类后再进这里。',
        orphan: orphan.map((e) => ({ id: e.id, file: e.file, note: prev.get(e.id) ?? '' })),
    }, null, 1) + '\n')
    console.log(`断链基线已写出：${BASELINE}（${orphan.length} 个）`)
}

type Entry = { id: string; file?: string; note?: string }
const asEntry = (x: unknown): Entry => (typeof x === 'string' ? { id: x } : (x as Entry))

let base: Entry[] = []
try {
    base = (JSON.parse(readFileSync(BASELINE, 'utf8')).orphan ?? []).map(asEntry)
} catch { /* 没基线就当全红 */ }

const baseIds = new Set(base.map((e) => e.id))
const nowIds = new Set(orphan.map((e) => e.id))
const added = orphan.filter((e) => !baseIds.has(e.id))
const fixed = base.filter((e) => !nowIds.has(e.id))

check('没有新增的「弹了询问但没人结算」的技能', added.length === 0,
    added.map((e) => `${e.id}（${e.file}）`).join('；')
    + (added.length ? ' → 要么补 handler，要么确认它走通用路径后加进 checks/data/skill-orphan-ask.json' : ''))

check('已修的要跑 --write-baseline 从清单里删掉（提示，不拦）', true,
    fixed.length ? `已不在扫描结果里 ${fixed.length} 个：${fixed.map((e) => e.id).join('、')} → 跑 --write-baseline 收紧` : '')

check('断链数只减不增', orphan.length <= base.length,
    `当前 ${orphan.length} 个，基线 ${base.length} 个`)

console.log(`询问 ${asked.size} 个，无人结算 ${orphan.length} 个（基线 ${base.length}）`)
finishChecks('询问断链（有问无答）')