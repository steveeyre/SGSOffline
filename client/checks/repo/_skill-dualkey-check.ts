/**
 * 「同一技能内同时存在回合键与轮键」的常驻清单。
 *
 * 起因：F-425 / F-426。萦香补发的清绝按**轮**限（`qingjueRound`）、清绝本体按**回合**限
 * （`qingjueHpTurn`），两个字段只差一个词。这类「同技能多周期限次」一旦被后来者合并成
 * 一个计数器，就会出现「清绝这回合发过 → 同轮萦香补发被吞」这种偏差，而它只在
 * 「一回合内既掉血又丢萦香牌」的具体对局里露头 —— 随机打局几乎碰不到。
 *
 * ── 字段类别的约定（F-427）──────────────────────────────
 * `*Turn` / `*Round` 结尾的字段一共 309 个，全量人工分类不现实，故按命名约定自动分：
 *   used —— 限次计数：名字含 `Used` / `Uses`，或登记在 `checks/data/skill-field-class.tsv`
 *   gate —— 防重入 / 一次性标记：名字含 `Asked` / `Prompt` / `Gate` / `Skip` / `Done` / `Immune` / `Lock`
 *   mark —— 周期归属标记：其余裸 `*Turn` / `*Round`，只记「这条状态属于哪一回合/轮」
 * 真正有风险的是**同一技能内两个 used**（两套限次互吞）；used + gate / mark 的混合不算问题，
 * 只在报表里列出来给人看。要改判就改那一张例外表，不要改这里的规则。
 *
 * 判据（两个条件同时成立，避免同名不同将与注释顺带提一句的误配）：
 *   1. `shared/src/types/general.ts` 里字段的紧邻注释出现了 `generals.ts` 的某个技能名；
 *   2. 字段名（小写）咬得住该技能 id 的末段，同名前缀取最长匹配
 *      （`baichuQiceRound` 归拔筹而不归奇策）；字段名 base 后紧跟形态词时只归同一形态。
 *
 * 重写基线：
 *   node scripts/run-engine-checks.mjs checks/repo/_skill-dualkey-check.ts --write-baseline
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { check, finishChecks } from '../harness'

const WRITE_BASELINE = process.argv.includes('--write-baseline')
const BASELINE = join(process.cwd(), 'checks', 'data', 'skill-dualkey-baseline.json')
const CLASS_TSV = join(process.cwd(), 'checks', 'data', 'skill-field-class.tsv')
const GEN = join(process.cwd(), 'src', 'engine', 'generals.ts')
const TYPES = join(process.cwd(), '..', 'shared', 'src', 'types', 'general.ts')

type FieldClass = 'used' | 'gate' | 'mark'
const CLASSES = new Set<FieldClass>(['used', 'gate', 'mark'])

// ── 1. 技能定义：只有紧跟 description 的才是技能（武将定义的 id/name 后面是 kingdom/hp）──
const genSrc = readFileSync(GEN, 'utf8')
const skills: Array<{ id: string; name: string }> = []
for (const m of genSrc.matchAll(/id:\s*'([^']+)',\s*name:\s*'([^']+)',\s*\n?\s*description:/g)) {
    skills.push({ id: m[1], name: m[2].replace(/^[☆★]+/, '').trim() })
}
check('双键哨：扫到了技能定义', skills.length > 100, skills.length)

// ── 2. 带注释的数值字段 ─────────────────────────────────
//    注意：一块注释常常罩住多个字段（`/** 突袭：… */` 下面先 `tuxiMouUses` 再 `tuxiMouTurn`），
//    只取「注释后第一个字段」会漏掉后者，进而漏掉整个双键技能。故注释块持续生效，
//    直到出现非数值字段或空行才清空。
const typeSrc = readFileSync(TYPES, 'utf8')
const fields: Array<{ field: string; comment: string }> = []
let pending = ''
let buf: string[] = []
let inComment = false
for (const raw of typeSrc.split(/\r?\n/)) {
    const line = raw.trim()
    if (inComment) {
        buf.push(line)
        if (line.includes('*/')) {
            inComment = false
            pending = buf.join(' ').replace(/\/\*\*|\*\//g, '').replace(/\*/g, '').replace(/\s+/g, ' ').trim()
            buf = []
        }
        continue
    }
    if (line.startsWith('/**')) {
        if (line.includes('*/')) {
            pending = line.replace(/\/\*\*|\*\//g, '').replace(/\s+/g, ' ').trim()
        } else {
            inComment = true
            buf = [line]
        }
        continue
    }
    if (!line) {
        pending = ''
        continue
    }
    const m = /^([A-Za-z_]\w*)\?:\s*number\b/.exec(line)
    if (m) {
        if (pending) fields.push({ field: m[1], comment: pending })
        continue
    }
    pending = ''
}
check('双键哨：扫到了字段注释', fields.length > 100, fields.length)

// ── 3. 例外表：只登记「字面像标记、实际是限次」的字段 ─────────
interface ExceptionRow { field: string; cls: FieldClass; skillId: string; note: string; line: number }
const exceptions: ExceptionRow[] = []
for (const [i, line] of readFileSync(CLASS_TSV, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).entries()) {
    if (!line.trim() || line.startsWith('#') || line.startsWith('field\t')) continue
    const cells = line.split('\t')
    if (cells.length !== 4) {
        check('字段类别表：每行 4 列', false, `第 ${i + 1} 行 ${cells.length} 列`)
        continue
    }
    exceptions.push({ field: cells[0], cls: cells[1] as FieldClass, skillId: cells[2], note: cells[3], line: i + 1 })
}
const badClass = exceptions.filter((r) => !CLASSES.has(r.cls)).map((r) => `${r.field}=${r.cls}`)
check('字段类别表：class 只用 used / gate / mark', badClass.length === 0, badClass.join('；'))
const knownFields = new Set(fields.map((f) => f.field))
const ghostFields = exceptions.filter((r) => !knownFields.has(r.field)).map((r) => r.field)
check('字段类别表：登记的字段都真的存在', ghostFields.length === 0, ghostFields.join('、'))
const knownIds = new Set(skills.map((s) => s.id))
const ghostSkills = exceptions.filter((r) => !knownIds.has(r.skillId)).map((r) => `${r.field}→${r.skillId}`)
check('字段类别表：登记的技能 id 都真的存在', ghostSkills.length === 0, ghostSkills.join('、'))

const EXCEPTION = new Map(exceptions.map((r) => [r.field, r.cls]))
function classOf(field: string): FieldClass {
    const explicit = EXCEPTION.get(field)
    if (explicit) return explicit
    if (/Used|Uses$/.test(field)) return 'used'
    if (/Asked|Prompt|Gate|Skip|Done|Immune|Lock/.test(field)) return 'gate'
    return 'mark'
}

// ── 4. 归因：注释点名技能名 + 字段名咬住技能 id 末段（最长前缀优先）
//     再补一条：字段名里 base 后面紧跟形态词（Mou/Jie/Sp/Shan/Xing/Zu）时，只归给同一形态的 id。
//     否则 `tuxiMouTurn` 会同时挂到「界突袭」「突袭」等四个同技能名的武将身上，基线虚胖。
const FORMS = new Set(['mou', 'jie', 'sp', 'shan', 'xing', 'zu'])
const fieldSet = new Set(fields.map((f) => f.field.toLowerCase()))
const baseOf = (id: string): string => (id.split('_').pop() ?? '').toLowerCase()
const bySkill = new Map<string, Map<string, FieldClass>>()
for (const f of fields) {
    const fLow = f.field.toLowerCase()
    const cands = skills.filter((s) => f.comment.includes(s.name))
    const bases = cands.map((s) => baseOf(s.id)).filter((b) => b.length >= 4 && fLow.includes(b))
    if (bases.length === 0) continue
    const longest = Math.max(...bases.map((b) => b.length))
    for (const s of cands) {
        const base = baseOf(s.id)
        if (base.length !== longest || !fLow.includes(base)) continue
        const tail = fLow.slice(fLow.indexOf(base) + base.length)
        const form = [...FORMS].find((w) => tail.startsWith(w))
        if (form && !s.id.includes(`_${form}`) && !s.id.includes(`_${form}_`)) continue
        // 形态词也可能写在前面（`spBotuUses` 属于 SP 博图，不属于界博图）；
// 反过来，SP 技能若存在自己的 sp 版字段，就不该再认领通用名的那个。
        if (fLow.includes(`sp${base}`) && !s.id.includes('_sp')) continue
        if (s.id.includes('_sp') && !fLow.includes(`sp${base}`) && fieldSet.has(`sp${fLow}`)) continue
        const bucket = bySkill.get(s.id) ?? new Map<string, FieldClass>()
        bucket.set(f.field, classOf(f.field))
        bySkill.set(s.id, bucket)
    }
}

const rows = [...bySkill.entries()].map(([id, fieldsOfSkill]) => {
    const used = [...fieldsOfSkill.entries()].filter(([, c]) => c === 'used').map(([f]) => f).sort()
    const gate = [...fieldsOfSkill.entries()].filter(([, c]) => c === 'gate').map(([f]) => f).sort()
    const mark = [...fieldsOfSkill.entries()].filter(([, c]) => c === 'mark').map(([f]) => f).sort()
    return { id, used, gate, mark }
}).sort((a, b) => a.id.localeCompare(b.id))

// 只有「两个不同基名的 used」才是两套限次互吞的风险。
// `faenShiUses` + `faenShiTurn`、`tuxiMouUses` + `tuxiMouTurn` 是同一个限次的「计数 + 周期」，基名相同，
// 合并只会让代码变短、不会算错；雄进的 `xiongjinSelfRound` 与 `xiongjinOtherRound` 才是两套独立限次。
const stemOf = (f: string): string => f.replace(/(Used|Uses|Count|Turn|Round)+$/g, '').toLowerCase()
const risky = rows.filter((r) => new Set(r.used.map(stemOf)).size >= 2)
check('双键哨：扫到了同时有回合键与轮键的技能', rows.length > 0, rows.length)

// ── 5. 基线锁 ─────────────────────────────────────────
interface Baseline { note?: string; dualUsed: Array<{ id: string; used: string[] }> }
const snapshot: Baseline = {
    note: '同一技能内有两个 used 字段（两套限次）的清单。类别由名字约定 + checks/data/skill-field-class.tsv 判定。'
        + '新出现的 id 会变红：先补一条「两套限次互不吞并」的断言（参考 checks/engine/_checks-skills-22.ts 的雄进），再重写基线。',
    dualUsed: risky.map((r) => ({ id: r.id, used: r.used })),
}

if (WRITE_BASELINE) {
    writeFileSync(BASELINE, `${JSON.stringify(snapshot, null, 1)}\n`, 'utf8')
    console.log(`双限次基线已写出：${BASELINE}（${risky.length} 个）`)
    finishChecks('双限次基线（写出模式）')
}

let base: Baseline = { dualUsed: [] }
try {
    base = JSON.parse(readFileSync(BASELINE, 'utf8')) as Baseline
} catch {
    check('双限次基线文件可读', false, `${BASELINE} 缺失 → 跑 --write-baseline 生成后提交`)
}

const baseById = new Map((base.dualUsed ?? []).map((r) => [r.id, r.used]))
const newly = risky.filter((r) => !baseById.has(r.id))
check('新增的双限次技能都要先补隔离断言', newly.length === 0,
    `${newly.slice(0, 5).map((r) => `${r.id}[${r.used.join('/')}]`).join('；')}`
    + ' → 参考 _checks-skills-22.ts 补一条两套限次互不吞并的断言，再 --write-baseline')

const gone = [...baseById.keys()].filter((id) => !risky.some((r) => r.id === id))
check('基线里的双限次技能都还在（合并两键后要同步基线）', gone.length === 0,
    `${gone.slice(0, 6).join('、')} → 若确实合并成了一个计数器，删基线条目并在台账说明原因`)

const changed = risky.filter((r) => baseById.has(r.id)
    && baseById.get(r.id)!.join('/') !== r.used.join('/'))
check('基线里的双限次字段没变（换了字段要同步基线）', changed.length === 0,
    changed.map((r) => `${r.id}: 基线[${(baseById.get(r.id) ?? []).join('/')}] 当前[${r.used.join('/')}]`).join('；'))

// ── 6. 报表 ───────────────────────────────────────────
const registered = new Set<string>()
try {
    for (const line of readFileSync(join(process.cwd(), 'checks', 'data', 'skill-spec.tsv'), 'utf8')
        .replace(/^\uFEFF/, '').split(/\r?\n/)) {
        if (!line.trim() || line.startsWith('#') || line.startsWith('skill_id\t')) continue
        const cells = line.split('\t')
        if (cells.length === 7) registered.add(cells[0])
    }
} catch {
    // 条款表缺失不影响本片，skill-spec 那片会单独报
}

console.log(`\n带双周期字段的技能 ${rows.length} 个，其中两个 used（真双限次）${risky.length} 个（基线 ${baseById.size}）`)
for (const r of risky) {
    console.log(`  ★ ${r.id}${registered.has(r.id) ? '' : '（未进条款表）'}  used=[${r.used.join(',')}]`
        + `${r.gate.length ? `  gate=[${r.gate.join(',')}]` : ''}${r.mark.length ? `  mark=[${r.mark.join(',')}]` : ''}`)
}
const mixed = rows.filter((r) => r.used.length === 1 && r.gate.length + r.mark.length > 0)
console.log(`\n单限次 + 标记/防重入混用 ${mixed.length} 个（不是两套限次，只列名字供 review）：`)
console.log('  ' + mixed.map((r) => r.id).join('、'))

finishChecks('双周期限次清单')