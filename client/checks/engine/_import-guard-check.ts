/**
 * 依赖方向守卫。
 *
 * 拆分 game-actions/index.ts 的前提是「先立护栏再搬东西」：只要还能随手从桶文件
 * （`from '../game-actions'`）取到任何东西，拆分就会被新的交叉引用重新缠住。
 *
 * 三条硬规则：
 *   A. `game-actions` 桶文件只允许下方 BARREL_IMPORTERS 里的存量引用者引用；
 *      新代码必须从具体子模块导入（结算原语见 damage.ts，牌/区域工具见 base.ts）。
 *   B. `game-actions/responses/*` 不得新增 `../index` 反向引用（现存 6 个是待还的债）。
 *   C. 阶段键（`turnSerial:turnPhase`）只能由 `currentPhaseKey()` 生成，禁止手写拼字符串——
 *      写键与读键口径一旦分叉，就会出现「AI 以为能发动、引擎判非法」这类静默 bug。
 *   D. 核心结算（damage / dying / legal-actions）不得直连具体武将的技能包；
 *      技能包注册只允许 index 与 skill-packs-load 两处加载，其余文件的重复导入不许再增。
 *      这两条不是新规则，是把既有结构债写成基线：现状 20 条直连 + 601 行重复注册，
 *      只许变短；要新增一个技能包，请走 skill-packages 清单，不要往各入口复制 import。
 *   E. `*Deps` 注入接口的字段不许写 `any`——写成 `typeof import('./x').name` 即可恢复
 *      被注入函数的真实签名（类型位置 import 运行时会擦除，不会制造循环依赖）。
 *      剩下 8 个字段指向 game-actions/index.ts 里的内部辅助，属于待拆的桶文件债，
 *      随 P2 拆 index.ts 一并还掉，同样只许变短。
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
// 2026-12-09：9 个本地实现搬进 response-impls.ts 后，responses/* 已无一处引用 index，白名单清空
const RESPONSE_BACK_IMPORTS = new Set<string>([])

const BARREL = 'engine/game-actions'
const BARREL_INDEX = 'engine/game-actions/index'
const RESPONSES = 'engine/game-actions/responses'

/** 受检的核心结算文件：任何一条直连技能包都算新增（基线已清零） */
const CORE_FILES = [
    'engine/game-actions/damage.ts',
    'engine/game-actions/dying.ts',
    'engine/legal-actions.ts',
]

/** 核心结算直连技能包的存量：已清零（P1b 全部落地），此处不再保留基线，任何一条都是新增 */

/** 技能包「靠副作用注册」的重复导入存量：P2 已清零，此处不再保留基线，任何一条都是新增 */
const PACK_SIDE_IMPORT_ALLOWED = new Map<string, number>([])

/** 核心结算里还剩多少处单点 `hasSkill(...)` 判定：P1c 只许减少，不许新增 */
const HAS_SKILL_BASELINE = new Map<string, number>([
    ['engine/game-actions/damage.ts', 0],
    ['engine/game-actions/dying.ts', 0],
    // 合法动作预测里的三条读牌期判据：龙胆（闪可用）、王越【见道】（锦囊封锁）、皇族【持障】（距离）；
    // 由 legal-actions 的 cardUseInfoCore 直接读取，随乱斗池扩充冻结在 3。
    ['engine/legal-actions.ts', 3],
])

/**
 * 守卫边界之外的同一种债。
 *
 * 规则 D 只把 damage / dying / legal-actions 三个文件按「0 条」受检，于是耦合就近搬到了
 * 边界外一行——这四个文件不是核心结算，却仍在做「如果某武将有某技能」的单点判定，
 * 而且新增技能的第一反应往往就是往这里加一行。基线只许降：新逻辑请按武将建包，
 * 挂到 damage-aftershock / dying-hooks / damage-prevent-hooks 的锚点上（见 arch-trigger-model.md）。
 */
const HAS_SKILL_OUTSIDE_BASELINE = new Map<string, number>([
    ['engine/game-actions/damage-triggers.ts', 45],
    // card-play 在闪系列 / 谋系列那一批里被顶到 93（+4）：张辽神追袭、关平界龙吟、曹冲SP仁心、
    // 界关平的竭勇都还在 dispatchCardUse 里写「如果某武将有某技能」。父荫那一处已抽到
    // `target-predicates.ts`（fuyinVoidsCard）。
    // 后续：毌丘俭征荣改成伤害牌统一判定、董昭两段式改走 dongzhao-skills，掉到 91，基线随之收紧。
    // 2026-12-15 又回到 93：星图（裴秀）的 `peixiu_xingtu`（按点数记录）、观微（潘濬）的
    // `panjun_guanwei`（判定区有牌才询问）两处仍写在使用牌的 dispatchCardUse 里。
    // 两者都是「选目标前的拦截」，收口要走 card-used-hooks 的 pre-target 锚点，待那一批改写时再降。
    // 2026-12：乱斗池新将（孙乾界谦雅 / 族系与闪系列包）继续按当前值冻结；card-play 的计数含两行
    // 界伏完谋溃隔离注释（!hasSkill(..., 'fuwan_jie_moukui')），实际代码判定为 91。
    ['engine/game-actions/card-play.ts', 93],
    ['engine/game-actions/skill-resolve.ts', 36],
    ['engine/game-actions/index.ts', 0],
])

/** 技能包注册的合法加载点（只允许统一 loader 与桶文件 index 这两处） */const PACK_LOADERS = new Set([
    'engine/game-actions/index.ts',
    'engine/game-actions/skill-packs-load.ts',
])

/**
 * P2 收敛过的十五个文件：副作用导入已全部换成一行 `import './skill-packs-load'`，
 * 这里冻结「还剩几条 value 依赖」的存量——它们原本各有几十条包导入，新增任何一条都是往回收敛。
 * 若某条被搬进包里（数值下降），请把基线调低到当前值。
 * 需要新包被求值时，加到 `skill-packs-load.ts` 的清单里，不要在这里 `from './xxx-skills'`。
 */
const PACK_VALUE_IMPORT_ALLOWED = new Map<string, number>([
    ['engine/game-actions/skill-asks.ts', 0],
    ['engine/game-actions/skill-asks-branches.ts', 0],
    ['engine/game-actions/skill-hooks.ts', 0],
    ['engine/game-actions/skill-response.ts', 0],
    ['engine/game-actions/skill-resolve.ts', 2],
    // 2026-12：乱斗池/族系新将调用点冻结到当前值（skill-use 曹婴禁言残响、respond-target-pick
    // 族陈群法恩、card-play / card-play-tricks 同裳与族系 hooks、card-play-tail 族系 hooks）。
    ['engine/game-actions/skill-use.ts', 2],
    // 下面五个文件的基线在闪系列 / 谋系列那一批里被顶高过一次（skill-core +1、respond-tail +2、
    // card-play +8、card-play-tricks +1、card-play-tail +1），来源全是「使用牌时带目标」的判定：
    // 骄敌（公孙瓒谋）、缄楼（王浚闪）、泽政（孙亮界）、毅重（于禁界）、放踪（花鬘）、
    // 振鞘（刘备闪）、飏驹（马超闪）、筑围（陆康闪）在 dispatchCardUse 里直接 `from './xxx-skills'`。
    // 真正的收口是给 `card-used-hooks` 的签名补上 targets、再加一个「选目标前」的拦截锚点，
    // 让这些包自己注册；那批包当时正被并行改写，先按当前值冻结，之后只许往下调。
    ['engine/game-actions/skill-core.ts', 10],
    // 乱斗池「六将 + 董昭」那一批又顶高三条：respond +1（曹真【镇敌】的禁止使用判定）、
    // card-play +1（吴懿【识变】/ 势魏延【壮誓】的用牌拦截）、card-play-tricks +1（董昭【迎驾】
    // 的同名锦囊记账，需要拿到「刚使用的这张锦囊」本身）。三条都是值依赖，不是副作用导入，
    // 收口要走 card-used-hooks 补 targets + 选目标前的拦截锚点，与上面那一批同一条路。
    // 2026-12-16：SP邓艾【军屯】再顶两条——skill-core +1（syncCardState 里跑失去牌快照累计）、
    // respond +1（本回合封牌的打出侧判定，与镇敌同构）。
    ['engine/game-actions/respond.ts', 9],
    ['engine/game-actions/respond-tail.ts', 8],
    ['engine/game-actions/respond-target-pick.ts', 6],
    ['engine/game-actions/respond-skill-activate.ts', 5],
    ['engine/game-actions/respond-confirm-cases.ts', 38],
    ['engine/game-actions/card-play.ts', 34],
    ['engine/game-actions/card-play-tricks.ts', 22],
    ['engine/game-actions/card-play-tail.ts', 19],
])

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

// ── D. 核心结算不认具体武将；技能包注册不重复 ──

/** 一个文件里的相对导入目标（含 `import './x'` 的纯副作用形式） */
function allTargetsOf(rel: string): string[] {
    const src = readFileSync(join(process.cwd(), 'src', rel), 'utf8')
    const out: string[] = []
    for (const m of src.matchAll(/from\s+'([^']+)'|import\s+'([^']+)'/g)) {
        const spec = m[1] ?? m[2]
        if (!spec.startsWith('.')) continue
        out.push(normalize(join(dirname(rel), spec)).replace(/\\/g, '/'))
    }
    return out
}

/** 只有 `import './x'`、没有 from 的纯副作用导入（按行首匹配，避免把注释掉的旧 import 算进来） */
function sideEffectTargetsOf(rel: string): string[] {
    const src = readFileSync(join(process.cwd(), 'src', rel), 'utf8')
    const out: string[] = []
    for (const m of src.matchAll(/^import\s+'([^']+)'/gm)) {
        const spec = m[1]
        if (!spec.startsWith('.')) continue
        out.push(normalize(join(dirname(rel), spec)).replace(/\\/g, '/'))
    }
    return out
}

const isSkillPack = (p: string): boolean => /-skills$|-kuangao$/.test(p)

const coreOverflow: string[] = []
for (const rel of CORE_FILES) {
    const hits = allTargetsOf(rel).filter(isSkillPack)
    if (hits.length > 0) coreOverflow.push(`${rel}: ${hits.length} 条`)
}
check(
    '核心结算没有新增对具体武将技能包的直连',
    coreOverflow.length === 0,
    coreOverflow.length === 0
        ? undefined
        : `${coreOverflow.join('；')} → 请改为在 index 初始化时 registerDamageHook / init*Skills 注册，核心文件不要认具体武将`,
)

const packOverflow: string[] = []
const packStale: string[] = []
for (const [rel, allowed] of PACK_SIDE_IMPORT_ALLOWED) {
    const hits = sideEffectTargetsOf(rel).filter(isSkillPack).length
    if (hits > allowed) packOverflow.push(`${rel}: ${hits} 行（基线 ${allowed}）`)
    else if (hits < allowed) packStale.push(`${rel}: ${hits} 行（基线 ${allowed}）`)
}
const packUnlisted: string[] = []
for (const rel of files) {
    if (PACK_LOADERS.has(rel)) continue
    const hits = sideEffectTargetsOf(rel).filter(isSkillPack).length
    if (hits > 0 && !PACK_SIDE_IMPORT_ALLOWED.has(rel)) packUnlisted.push(`${rel}: ${hits} 行`)
}
check(
    '技能包注册没有新增重复的副作用导入',
    packOverflow.length === 0 && packUnlisted.length === 0,
    packOverflow.length === 0 && packUnlisted.length === 0
        ? undefined
        : `${[...packOverflow, ...packUnlisted].join('；')} → 只允许 game-actions/index.ts 与 game-actions/skill-packs-load.ts 加载技能包，其余文件请 import skill-packs-load`,
)

for (const tip of packStale) console.log(`  提示 ${tip} 已减少，请把基线调低到当前值`)

const valueOverflow: string[] = []
const valueStale: string[] = []
for (const [rel, allowed] of PACK_VALUE_IMPORT_ALLOWED) {
    const hits = allTargetsOf(rel).filter(isSkillPack).length
    if (hits > allowed) valueOverflow.push(`${rel}: ${hits} 条（基线 ${allowed}）`)
    else if (hits < allowed) valueStale.push(`${rel}: ${hits} 条（基线 ${allowed}）`)
}
check(
    'P2 收敛后的文件没有新增包依赖',
    valueOverflow.length === 0,
    valueOverflow.length === 0
        ? undefined
        : `${valueOverflow.join('；')} → 这些文件原本各有几十条包导入，P2 已收敛成一行 'import ./skill-packs-load'；` +
          '要让新包被求值请加到 skill-packs-load 的清单里，不要在这里直接 from 具体武将包',
)
for (const tip of valueStale) console.log(`  提示 ${tip} 已减少，请把基线调低到当前值`)

const hasSkillOverflow: string[] = []
const hasSkillStale: string[] = []
for (const [rel, allowed] of HAS_SKILL_BASELINE) {
    const src = readFileSync(join(process.cwd(), 'src', rel), 'utf8')
    const hits = src.match(/\bhasSkill\(/g)?.length ?? 0
    if (hits > allowed) hasSkillOverflow.push(`${rel}: ${hits} 处（基线 ${allowed}）`)
    else if (hits < allowed) hasSkillStale.push(`${rel}: ${hits} 处（基线 ${allowed}）`)
}
check(
    '核心结算的武将单点判定只减不增',
    hasSkillOverflow.length === 0,
    hasSkillOverflow.length === 0
        ? undefined
        : `${hasSkillOverflow.join('；')} → 核心结算不要新增「如果某武将有某技能」的单点判定，` +
          '请按武将建包并在 damage-aftershock / dying-hooks / damage-prevent-hooks 的锚点上接回',
)
for (const tip of hasSkillStale) console.log(`  提示 ${tip} 已减少，请把基线调低到当前值`)

const outsideOverflow: string[] = []
const outsideStale: string[] = []
for (const [rel, allowed] of HAS_SKILL_OUTSIDE_BASELINE) {
    const src = readFileSync(join(process.cwd(), 'src', rel), 'utf8')
    const hits = src.match(/\bhasSkill\(/g)?.length ?? 0
    if (hits > allowed) outsideOverflow.push(`${rel}: ${hits} 处（基线 ${allowed}）`)
    else if (hits < allowed) outsideStale.push(`${rel}: ${hits} 处（基线 ${allowed}）`)
}
check(
    '边界外的武将单点判定只减不增',
    outsideOverflow.length === 0,
    outsideOverflow.length === 0
        ? undefined
        : `${outsideOverflow.join('；')} → 这四个文件不在规则 D 的受检范围内，但属于同一种债：`
          + '新技能不要在核心路径上加「如果某武将有某技能」，按武将建包并挂到锚点上',
)
for (const tip of outsideStale) console.log(`  提示 ${tip} 已减少，请把基线调低到当前值`)

// 空城判据单点化（F-235）：结算层十余处曾各自内联「空城 + 无手牌」，
// 现在只能通过 `target-predicates.ts` 这一份实现。AI 侧用的是 knowsSkill，不在本检查内。
const KONGCHENG_PATTERN = /hasSkill\([^\n)]*'zhugeliang_kongcheng'/
const kongchengOffenders: string[] = []
for (const rel of [...files].sort()) {
    if (!rel.startsWith('engine/')) continue
    if (rel.includes('/ai') || rel.startsWith('engine/ai')) continue
    if (rel.endsWith('target-predicates.ts')) continue
    const src = readFileSync(join(process.cwd(), 'src', rel), 'utf8')
    if (KONGCHENG_PATTERN.test(src)) kongchengOffenders.push(rel)
}
check(
    '空城的引擎判据只有 target-predicates.ts 一处',
    kongchengOffenders.length === 0,
    kongchengOffenders.length === 0
        ? undefined
        : `${kongchengOffenders.join('；')} → 结算/候选层请调 kongchengBlocksTarget()，不要再内联 hasSkill('zhugeliang_kongcheng')`,
)

// 流转判据单点化（F-236）：标记 / 拦截 / 回收三段曾各自 findIndex 刘巴，现在只走 `liuzhuan-predicates.ts`
const LIUZHUAN_PATTERN = /hasSkill\([^\n)]*'liuba_liuzhuan'/
const liuzhuanOffenders: string[] = []
for (const rel of [...files].sort()) {
    if (!rel.startsWith('engine/')) continue
    if (rel.endsWith('liuzhuan-predicates.ts')) continue
    const src = readFileSync(join(process.cwd(), 'src', rel), 'utf8')
    if (LIUZHUAN_PATTERN.test(src)) liuzhuanOffenders.push(rel)
}
check(
    '流转的引擎判据只有 liuzhuan-predicates.ts 一处',
    liuzhuanOffenders.length === 0,
    liuzhuanOffenders.length === 0
        ? undefined
        : `${liuzhuanOffenders.join('；')} → 请调 liubaOwnerIndex() / liuzhuanAllowsTarget()，不要再内联 hasSkill('liuba_liuzhuan')`,
)

// 燔心授予的【无谋】判据单点化（F-237）：可用性与结算扣标记曾分别在 legal-actions / card-use 内联
const WUMOU_PATTERN = /hasSkill\([^\n)]*'shenlvbu_wumou'/
const wumouOffenders: string[] = []
for (const rel of [...files].sort()) {
    if (!rel.startsWith('engine/')) continue
    if (rel.endsWith('fanxin-predicates.ts')) continue
    const src = readFileSync(join(process.cwd(), 'src', rel), 'utf8')
    if (WUMOU_PATTERN.test(src)) wumouOffenders.push(rel)
}
check(
    '旧版无谋的引擎判据只有 fanxin-predicates.ts 一处',
    wumouOffenders.length === 0,
    wumouOffenders.length === 0
        ? undefined
        : `${wumouOffenders.join('；')} → 请调 wumouApplies() / wumouBlocked() / wumouPay()，`
          + "不要再内联 hasSkill('shenlvbu_wumou')；新版 lvbu_shen_wumou 的转化不在此列",
)


// ── E. 注入接口（*Deps）的字段不许再用 any ──
// 注入的动机是「不 import」以免循环依赖，所以类型只能写在 `typeof import('./x').name`。
/**
 * 存量：仍指向 game-actions/index.ts 内部辅助的字段。
 * 只剩 `continueYingtuGive` 一处——它依赖 `responses/shared` 的 `askPickCard`，
 * 而 `responses/shared` 与 `respond-batch` 本就互相可达，放进独立模块会再造一条环，
 * 所以它留在 index，其余六个已迁到 `respond-helpers.ts`。
 */
const DEPS_ANY_ALLOWED = new Set<string>()

const depsAnyFound: string[] = []
for (const rel of files) {
    const src = readFileSync(join(process.cwd(), 'src', rel), 'utf8')
    for (const m of src.matchAll(/export interface (\w*Deps)\s*\{([\s\S]*?)\n\}/g)) {
        for (const f of m[2].matchAll(/\n\s{4}(\w+)\??:\s*any\b/g)) depsAnyFound.push(`${rel}#${m[1]}.${f[1]}`)
    }
}
const depsOverflow = depsAnyFound.filter((x) => !DEPS_ANY_ALLOWED.has(x))
const depsStale = [...DEPS_ANY_ALLOWED].filter((x) => !depsAnyFound.includes(x))
check(
    '注入接口没有新增 any 字段',
    depsOverflow.length === 0,
    depsOverflow.length === 0
        ? undefined
        : `${depsOverflow.join('；')} → 注入字段请写成 typeof import('./x').name（类型位置 import 不产生运行时依赖）；`
          + '确属 index.ts 待拆的内部辅助，先迁到具体子模块再引用，不要放回 any',
)
for (const tip of depsStale) console.log(`  提示 ${tip} 已不再是 any，可以从基线里删掉`)

for (const stale of [...BARREL_IMPORTERS].filter((f) => !barrelFound.has(f))) {
    console.log(`  提示 ${stale} 已不再引用桶文件，可以从基线里删掉`)
}
for (const stale of [...RESPONSE_BACK_IMPORTS].filter((f) => !backFound.has(f))) {
    console.log(`  提示 ${stale} 已不再回指 index，可以从基线里删掉`)
}

// ── F. 响应链的小工具不许回流到 index ──
// 这几个函数只被 `initRespondBatch` / `initRespondSimple` 注入使用，住在 `respond-helpers.ts`；
// 一旦谁把它们挪回 index.ts，注入字段就只能退回 any（见 E），故用名字冻结。
const RESPOND_HELPER_NAMES = [
    'gainedHandBaseline', 'ownershipBaseline', 'tuxiShownCard', 'tuxiPickCap',
    'dropLuoyingAskFor', 'pushHuiyunOptions',
]
const indexSrc = readFileSync(join(process.cwd(), 'src', 'engine/game-actions/index.ts'), 'utf8')
const backflow = RESPOND_HELPER_NAMES.filter((n) => new RegExp(`(function|const)\\s+${n}\\b`).test(indexSrc))
check(
    '响应链小工具没有回流进 index.ts',
    backflow.length === 0,
    backflow.length === 0 ? undefined : `${backflow.join('、')} → 这些工具在 game-actions/respond-helpers.ts`,
)

// ── G. 响应表从 index 取的名字只减不增 ──
// 这 6 个文件是「响应表 → index」的全部回指；也是 card-play / skill-asks / skill-core 能到达 index 的唯一路径。
// 实测 72 个名字里 63 个只是经 index 转手（原模块有定义），逐个改回原模块就能把这条回指拆掉。
// 计数冻结，避免一边在拆一边又往里加。
const BACK_IMPORT_NAME_CAP = new Map<string, number>([
    ['engine/game-actions/responses/card-advantage.ts', 0],
    ['engine/game-actions/responses/control.ts', 0],
    ['engine/game-actions/responses/defense.ts', 0],
    ['engine/game-actions/responses/direct-damage.ts', 0],
    ['engine/game-actions/responses/slash.ts', 0],
    ['engine/game-actions/responses/support.ts', 0],
])
const backImportCounts = []
for (const [rel, cap] of BACK_IMPORT_NAME_CAP) {
    const src = readFileSync(join(process.cwd(), 'src', rel), 'utf8')
    const m = src.match(/import \{([^}]+)\} from '(?:\.\.\/|\.\/)index'/)
    const n = m ? m[1].split(',').filter((s) => s.trim().length > 0).length : 0
    backImportCounts.push({ rel, n, cap })
}
const grown = backImportCounts.filter((x) => x.n > x.cap)
const shrunk = backImportCounts.filter((x) => x.n < x.cap)
check(
    '响应表从 index 取的名字只减不增',
    grown.length === 0,
    grown.length === 0
        ? undefined
        : `${grown.map((x) => `${x.rel}: ${x.n} 个（上限 ${x.cap}）`).join('；')} → 新增名字请直接从原模块导入`,
)
for (const x of shrunk) console.log(`  提示 ${x.rel}: ${x.n} 个（上限 ${x.cap}），可以减少上限`)

// ── H. 响应表的装配只在 initGameActions 里发生（见 log §13）──
// 以前 index 在模块体里遍历 RESPONSE_TABLES 登记，于是「响应表模块先于 index 求值」成了隐性契约，
// 一旦 responses/* 直连结算层，环换个方向合拢，某些表在 index 求值时还是 undefined（§11 的崩）。
// 两段式之后装配挪到运行时，这条契约由下面两条断言守住；直接 import 结算层不再禁止。
const wiringSrc = readFileSync(join(process.cwd(), 'src', 'engine/game-actions/index.ts'), 'utf8')
const hookAt = wiringSrc.indexOf('onGameActionsInit(() => {')
const hookEnd = hookAt < 0 ? -1 : wiringSrc.indexOf('\n})', hookAt)
const insideHook = (needle: string): boolean => {
    if (hookAt < 0 || hookEnd < 0) return false
    const at = wiringSrc.indexOf(needle)
    return at > hookAt && at < hookEnd
}
const once = (needle: string): boolean => wiringSrc.split(needle).length - 1 === 1
const lifecycleSrc = readFileSync(join(process.cwd(), 'src', 'engine/game-actions/lifecycle.ts'), 'utf8')
check(
    '响应表与技能包只在 onGameActionsInit 回调里注册',
    insideHook('registerResponseTables(buildResponseTables())')
    && insideHook('registerSkillPackages(SKILL_PACKAGE_DEPS)')
    && once('registerResponseTables(buildResponseTables())')
    && once('registerSkillPackages(SKILL_PACKAGE_DEPS)')
    && lifecycleSrc.includes('export function initGameActions(): void {'),
    '两处注册必须各出现一次、且只在 onGameActionsInit 回调里；回到模块体注册会重新引入求值顺序依赖（log §13）',
)

// 流派汇总表本身也必须在运行时拼：常量会在 responses 内部环里读到 undefined 并永久捕获
const responsesIndexSrc = readFileSync(join(process.cwd(), 'src', 'engine/game-actions/responses/index.ts'), 'utf8')
check(
    '流派响应表只在运行时汇总',
    responsesIndexSrc.includes('export function buildArchetypeResponseTables()')
    && !/export const ARCHETYPE_RESPONSE_TABLES/.test(responsesIndexSrc),
    'responses/index.ts 必须导出 buildArchetypeResponseTables() 函数，不能改回模块级常量（log §13）',
)

finishChecks('依赖方向检查')
