/**
 * 依赖方向守卫。
 *
 * 拆分 game-actions/index.ts 的前提是「先立护栏再搬东西」：只要还能随手从桶文件
 * （`from '../game-actions'`）取到任何东西，拆分就会被新的交叉引用重新缠住。
 *
 * 两条硬规则：
 *   A. `game-actions` 桶文件只允许下方 BARREL_IMPORTERS 里的存量引用者引用；
 *      新代码必须从具体子模块导入（结算原语见 damage.ts，牌/区域工具见 base.ts）。
 *   B. `game-actions/responses/*` 不得新增 `../index` 反向引用（现存 6 个是待还的债）。
 *   C. 阶段键（`turnSerial:turnPhase`）只能由 `currentPhaseKey()` 生成，禁止手写拼字符串——
 *      写键与读键口径一旦分叉，就会出现「AI 以为能发动、引擎判非法」这类静默 bug。
 *
 * 基线只许变短：文件不在基线里就失败；基线里列了但已经不引用只提示、不失败，
 * 免得删除重构后还要专门回来清基线。
 */
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import { check, finishChecks } from '../harness'

/** 存量桶文件引用者（新增一项都要有明确理由，且不应来自新的拆分模块） */
const BARREL_IMPORTERS = new Set([
    'engine/local-ai.ts',
    'engine/local-dispatch.ts',
    'engine/selfplay-step.ts',
    'engine/turn-manager.ts',
])

/** 存量「响应表 → index」反向引用（拆分结算原语时逐个还掉） */
const RESPONSE_BACK_IMPORTS = new Set([
    'engine/game-actions/responses/card-advantage.ts',
    'engine/game-actions/responses/control.ts',
    'engine/game-actions/responses/defense.ts',
    'engine/game-actions/responses/direct-damage.ts',
    'engine/game-actions/responses/slash.ts',
    'engine/game-actions/responses/support.ts',
])

const BARREL = 'engine/game-actions'
const BARREL_INDEX = 'engine/game-actions/index'
const RESPONSES = 'engine/game-actions/responses'

const files: string[] = []
function walk(rel: string): void {
    const dir = join(process.cwd(), 'src', rel)
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const child = rel ? `${rel}/${entry.name}` : entry.name
        if (entry.isDirectory()) walk(child)
        else if (/\.tsx?$/.test(entry.name)) files.push(child)
    }
}
walk('')

/** 某个文件里所有相对导入，归一为 `src/` 下的相对路径（正斜杠） */
function importsOf(rel: string): string[] {
    const src = readFileSync(join(process.cwd(), 'src', rel), 'utf8')
    const out: string[] = []
    for (const m of src.matchAll(/from\s+'([^']+)'/g)) {
        const spec = m[1]
        if (!spec.startsWith('.')) continue
        out.push(normalize(join(dirname(rel), spec)).replace(/\\/g, '/'))
    }
    return out
}

const newBarrel: string[] = []
const newBackRefs: string[] = []
const barrelFound = new Set<string>()
const backFound = new Set<string>()

for (const rel of files) {
    if (rel === `${BARREL}/index.ts`) continue
    for (const target of importsOf(rel)) {
        if (target === BARREL || target === BARREL_INDEX) {
            barrelFound.add(rel)
            // responses/* 的 ../index 由规则 B 单独管，这里不重复报
            if (!BARREL_IMPORTERS.has(rel) && !rel.startsWith(`${RESPONSES}/`)) newBarrel.push(rel)
        }
        if (rel.startsWith(`${RESPONSES}/`) && target === BARREL_INDEX) {
            backFound.add(rel)
            if (!RESPONSE_BACK_IMPORTS.has(rel)) newBackRefs.push(rel)
        }
    }
}

check(
    '没有新增对 game-actions 桶文件的引用',
    newBarrel.length === 0,
    newBarrel.length === 0
        ? undefined
        : `${[...new Set(newBarrel)].join(', ')} → 请改为从 game-actions 的具体子模块导入`,
)
check(
    'responses/* 没有新增 ../index 反向引用',
    newBackRefs.length === 0,
    newBackRefs.length === 0
        ? undefined
        : `${[...new Set(newBackRefs)].join(', ')} → 结算原语应由被依赖的子模块提供，不要再回指主文件`,
)

// ── C. 阶段键只能由 currentPhaseKey() 生成 ──
const PHASE_KEY_OWNER = 'engine/game-actions/base.ts'
const handBuiltPhaseKeys: string[] = []
for (const rel of files) {
    if (rel === PHASE_KEY_OWNER) continue
    const src = readFileSync(join(process.cwd(), 'src', rel), 'utf8')
    if (/\$\{[^}]*turnSerial[^}]*\}:\$\{[^}]*turnPhase[^}]*\}/.test(src)) handBuiltPhaseKeys.push(rel)
}
check(
    '阶段键统一由 currentPhaseKey 生成',
    handBuiltPhaseKeys.length === 0,
    handBuiltPhaseKeys.length === 0
        ? undefined
        : `${handBuiltPhaseKeys.join(', ')} → 请改用 currentPhaseKey(state)，不要手写阶段键`,
)

for (const stale of [...BARREL_IMPORTERS].filter((f) => !barrelFound.has(f))) {
    console.log(`  提示 ${stale} 已不再引用桶文件，可以从基线里删掉`)
}
for (const stale of [...RESPONSE_BACK_IMPORTS].filter((f) => !backFound.has(f))) {
    console.log(`  提示 ${stale} 已不再回指 index，可以从基线里删掉`)
}

finishChecks('依赖方向检查')
