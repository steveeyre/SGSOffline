/**
 * 从 docs/武将标签/generals-tags.xlsx 生成 client/src/engine/general-tags.ts。
 *
 *   npm run tags:gen
 *
 * 生成内容 = 十维能力向量（R/A/O/C/S/K/Q/G/D/X）+「维度权重」表 13 个位置权重。
 * 位置分不落盘，按 docs/design/data-position-score.md 的公式在运行时算：
 *   SlotScore = 10 × Σ(w·d) / Σ|w|
 * 生成时逐行核对表内缓存列（冷色主帅适配性…后动农民适配性）：不一致只告警并列出整列偏差，
 * 因为引擎口径以「维度权重 + 公式」为准；加 --strict 时把告警升级为失败（用于改表后的自检）。
 * 目的是暴露「表里改了一列、公式没跟着走」这种静默漂移，而不是让缓存列反过来覆盖权重。
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { columnOf, readXlsx } from './lib/xlsx-read.mjs'

const clientDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const repoDir = join(clientDir, '..')

const args = new Map(process.argv.slice(2).map((arg) => {
    const [key, ...rest] = arg.replace(/^--/, '').split('=')
    return [key, rest.join('=')]
}))
const strict = args.has('strict')
/** 三池 52 行重估完成后，用 `--all-pools` 一次性放开到四池并集（默认仍只生成乱斗池） */
const allPools = args.has('all-pools')
const xlsxPath = resolve(repoDir, args.get('xlsx') ?? join('docs', '武将标签', 'generals-tags.xlsx'))
const outPath = resolve(clientDir, args.get('out') ?? join('src', 'engine', 'general-tags.ts'))

const DIMS = ['R', 'A', 'O', 'C', 'S', 'K', 'Q', 'G', 'D', 'X']

/** 权重表行名 → 引擎座位键；顺序即生成文件里的声明顺序 */
const SLOT_KEYS = [
    ['统率冷主', 'coldCommander', '统率冷主'],
    ['统率冷边先动', 'coldFlankA', '统率冷边先动（冷 A）'],
    ['统率冷边后动', 'coldFlankB', '统率冷边后动（冷 B）'],
    ['统率暖主', 'warmCommander', '统率暖主'],
    ['统率暖边先动', 'warmFlankB', '统率暖边先动（暖 B）'],
    ['统率暖边后动', 'warmFlankA', '统率暖边后动（暖 A）'],
    ['欢乐成双1号', 'pairSeat1', '欢乐成双 1 号位'],
    ['欢乐成双2号', 'pairSeat2', '欢乐成双 2 号位'],
    ['欢乐成双3号', 'pairSeat3', '欢乐成双 3 号位'],
    ['欢乐成双4号', 'pairSeat4', '欢乐成双 4 号位'],
    ['斗地主地主', 'landlord', '斗地主地主'],
    ['斗地主农民先动', 'farmerFirst', '斗地主农民先动'],
    ['斗地主农民后动', 'farmerSecond', '斗地主农民后动'],
]

/** 表里缓存的位置分列，与权重表行一一对应 */
const SLOT_COLUMNS = [
    '冷色主帅适配性', '冷色先动边锋适配性', '冷色后动边锋适配性',
    '暖色主帅适配性', '暖色先动边锋适配性', '暖色后动边锋适配性',
    '欢乐成双1号位适配性', '欢乐成双2号位适配性', '欢乐成双3号位适配性', '欢乐成双4号位适配性',
    '地主适配性', '先动农民适配性', '后动农民适配性',
]

function fail(message) {
    console.error(`生成失败：${message}`)
    process.exit(1)
}

function fmt(value) {
    if (!Number.isFinite(value)) fail(`出现非数值：${value}`)
    if (Number.isInteger(value)) return String(value)
    return String(Number(value.toFixed(4)))
}

// ── 武将名 → id（generals.ts 是武将定义与姓名的唯一来源）────────────────
const generalsSource = readFileSync(join(clientDir, 'src', 'engine', 'generals.ts'), 'utf8')
const idOfName = new Map()
const nameOfId = new Map()
for (const match of generalsSource.matchAll(/id: '([^']+)', name: '([^']+)', maxHp/g)) {
    idOfName.set(match[2], match[1])
    nameOfId.set(match[1], match[2])
}
if (idOfName.size === 0) fail('没从 generals.ts 解析出武将（id/name/maxHp 顺序可能变了）')

const poolOf = (name) => {
    const mm = new RegExp(`export const ${name}: string\\[\\] = \\[(.*?)\\n\\]`, 's').exec(generalsSource)
    return mm ? [...mm[1].matchAll(/'([^']+)'/g)].map((m) => m[1]) : []
}
/** 评估表覆盖四种模式：乱斗池 + 统率三军的三张将池 */
const POOL_NAMES = ['CLASSIC_POOL_IDS', 'BALANCE_POOL_IDS', 'BALANCE_EXT_POOL_IDS', 'BRAWL_POOL_IDS']
const poolIds = [...new Set(POOL_NAMES.flatMap(poolOf))]
if (poolIds.length === 0) fail('没从 generals.ts 解析出将池名单')
/** 引擎标签层当前只接乱斗池，见下面 `scored` 的说明 */
const BRAWL_POOL_IDS = poolOf('BRAWL_POOL_IDS')

// ── 读表 ────────────────────────────────────────────────────────────────
const workbook = readXlsx(xlsxPath)
// 源表字节哈希：写进生成物，供检查判断「表改了但没重生成」
const xlsxSha256 = createHash('sha256').update(readFileSync(xlsxPath)).digest('hex')
const tagMatrix = workbook.readSheet('武将标签')
const weightMatrix = workbook.readSheet('维度权重')

const tagHeader = tagMatrix[0]
const dimCols = DIMS.map((dim) => {
    const col = columnOf(tagHeader, dim)
    if (col < 0) fail(`「武将标签」缺少维度列 ${dim}`)
    return col
})
const nameCol = columnOf(tagHeader, '武将名')
if (nameCol < 0) fail('「武将标签」缺少「武将名」列')
const slotCols = SLOT_COLUMNS.map((label) => {
    const col = columnOf(tagHeader, label)
    if (col < 0) fail(`「武将标签」缺少位置分列「${label}」`)
    return col
})

const weightHeader = weightMatrix[0]
const weightDimCols = DIMS.map((dim) => {
    const col = columnOf(weightHeader, dim)
    if (col < 0) fail(`「维度权重」缺少维度列 ${dim}`)
    return col
})
const sumCol = columnOf(weightHeader, 'sum')

const weights = new Map()
for (const row of weightMatrix.slice(1)) {
    if (!row || !row[0]) continue
    const label = String(row[0]).trim()
    const slot = SLOT_KEYS.find(([sheetName]) => sheetName === label)
    if (!slot) continue
    const vector = weightDimCols.map((col) => {
        const value = Number(row[col])
        if (!Number.isFinite(value)) fail(`「维度权重」${label} 的 ${DIMS[weightDimCols.indexOf(col)]} 不是数值`)
        return value
    })
    const absSum = vector.reduce((sum, value) => sum + Math.abs(value), 0)
    if (sumCol >= 0 && row[sumCol] !== undefined && row[sumCol] !== '') {
        const declared = Number(row[sumCol])
        if (Number.isFinite(declared) && Math.abs(declared - absSum) > 0.001) {
            fail(`「维度权重」${label} 的 sum 列是 ${declared}，Σ|w| 实为 ${absSum}`)
        }
    }
    weights.set(slot[1], { label, vector, absSum })
}

for (const [, key, label] of SLOT_KEYS) {
    if (!weights.has(key)) fail(`「维度权重」缺少行「${label}」`)
}

// ── 武将行 ──────────────────────────────────────────────────────────────
const generals = []
const staleColumns = SLOT_KEYS.map(() => ({ count: 0, maxDeviation: 0 }))
for (const row of tagMatrix.slice(1)) {
    if (!row || !row[nameCol]) continue
    const name = String(row[nameCol]).trim()
    const id = idOfName.get(name)
    if (!id) fail(`「武将标签」的「${name}」在 generals.ts 里找不到同名武将`)
    const vector = dimCols.map((col) => {
        const raw = row[col]
        const value = raw === undefined || raw === '' ? 0 : Number(raw)
        if (!Number.isFinite(value)) fail(`「武将标签」${name} 的 ${DIMS[dimCols.indexOf(col)]} 不是数值：${raw}`)
        return value
    })
    const cached = slotCols.map((col) => {
        const raw = row[col]
        const value = raw === undefined || raw === '' ? NaN : Number(raw)
        return value
    })
    // 逐行核对表内缓存列：公式 = 10 × Σ(w·d) / Σ|w|
    for (const [index, [, key]] of SLOT_KEYS.entries()) {
        const { vector: w, absSum } = weights.get(key)
        const dot = w.reduce((sum, weight, i) => sum + weight * vector[i], 0)
        const expected = 10 * dot / absSum
        const actual = cached[index]
        if (Number.isNaN(actual)) fail(`「武将标签」${name} 的位置分列「${SLOT_COLUMNS[index]}」为空`)
        const deviation = Math.abs(actual - expected)
        if (deviation > 0.1) {
            staleColumns[index].count += 1
            staleColumns[index].maxDeviation = Math.max(staleColumns[index].maxDeviation, deviation)
        }
    }
    generals.push({ id, name, vector })
}

const tagged = new Set(generals.map((item) => item.id))
const missing = poolIds.filter((id) => !tagged.has(id))
if (missing.length > 0) fail(`将池有 ${missing.length} 名武将没有标签：${missing.join(' ')}`)
const extra = generals.filter((item) => !poolIds.includes(item.id))
if (extra.length > 0) {
    fail(`有 ${extra.length} 行标签既不在乱斗池、也不在统率三军的三张将池里：${extra.map((item) => `${item.name}(${item.id})`).join(' ')}`)
}

// 表已覆盖四张将池，但引擎标签层仍只接乱斗池：
// 统率三军三池的 52 行十维是「同源变体的已登记向量」，没有按本体重估（如标张飞的向量取自界张飞，
// 首抓评分 72.81 会压过郭嘉 71.94），直接接入会改掉 3v3 的抓将判据。
// 等这 52 行重估后再把下面这行删掉，`_position-check` 的覆盖断言同步改成四池并集。
const scored = allPools ? generals : generals.filter((item) => BRAWL_POOL_IDS.includes(item.id))
const dormant = generals.length - scored.length

const stale = SLOT_KEYS
    .map(([, key, label], index) => ({ key, label, ...staleColumns[index] }))
    .filter((item) => item.count > 0)
if (stale.length > 0) {
    console.warn('')
    console.warn('⚠ 表内位置分缓存列与「维度权重 + 公式」不一致（引擎以公式为准）：')
    for (const item of stale) {
        const scope = item.count === generals.length ? '整列' : `${item.count} 行`
        console.warn(`  ${item.label}（${item.key}）：${scope}不一致，最大偏差 ${item.maxDeviation.toFixed(2)}；` +
            `权重行 Σ|w| = ${weights.get(item.key).absSum}`)
    }
    console.warn('  这类不一致通常是缓存列的分母写成别的数（复制行时未改），或权重行改过后没重算。')
    console.warn('  核对后重算表内该列即可；需要把它当错误时加 --strict。')
    console.warn('')
    if (strict) fail('表内位置分缓存列不一致（--strict）')
}

// ── 写出 ────────────────────────────────────────────────────────────────
const lines = []
lines.push('/**')
lines.push(' * 武将十维能力向量与 13 个位置权重，数据来自 `docs/武将标签/generals-tags.xlsx`。')
lines.push(' *')
lines.push(' * 本文件由 `npm run tags:gen`（`scripts/gen-general-tags.mjs`）生成，禁止手改：')
lines.push(' * 改表 → 重新生成 → 跑 `npm run check`。位置分不落盘，按 docs/design/data-position-score.md 的公式现算。')
lines.push(' */')
lines.push('')
lines.push("export type TagDim = 'R' | 'A' | 'O' | 'C' | 'S' | 'K' | 'Q' | 'G' | 'D' | 'X'")
lines.push('')
lines.push('/** 十维顺序固定；所有向量都按这个顺序取下标 */')
lines.push(`export const TAG_DIMS: readonly TagDim[] = [${DIMS.map((dim) => `'${dim}'`).join(', ')}]`)
lines.push('export type TagVector = readonly number[]')
lines.push('')
lines.push('export type TagSlot =')
lines.push(SLOT_KEYS.map(([, key]) => `    | '${key}'`).join('\n'))
lines.push(`const TAG_SLOT_KEYS: readonly TagSlot[] = [${SLOT_KEYS.map(([, key]) => `'${key}'`).join(', ')}]`)
lines.push('')
lines.push('export const TAG_SLOT_ORDER: readonly TagSlot[] = TAG_SLOT_KEYS')
lines.push('')
lines.push('export const TAG_SLOT_LABELS: Readonly<Record<TagSlot, string>> = {')
for (const [, key, label] of SLOT_KEYS) lines.push(`    ${key}: '${label}',`)
lines.push('}')
lines.push('')
lines.push(`/** 乱斗池 ${scored.length} 名武将的十维向量，键为武将 id（表里另有 ${dormant} 行三池数据，暂不接入评分） */`)
lines.push('export const GENERAL_TAGS: Readonly<Record<string, TagVector>> = {')
for (const item of scored) {
    lines.push(`    ${item.id}: [${item.vector.map(fmt).join(', ')}], // ${item.name}`)
}
lines.push('}')
lines.push('')
lines.push('/** 13 个位置的十维权重；位置分 = 10 × Σ(w·d) / Σ|w| */')
lines.push('export const TAG_SLOT_WEIGHTS: Readonly<Record<TagSlot, TagVector>> = {')
for (const [, key] of SLOT_KEYS) {
    lines.push(`    ${key}: [${weights.get(key).vector.map(fmt).join(', ')}],`)
}
lines.push('}')
lines.push('')
lines.push('export const TAG_SOURCE = {')
lines.push(`    rows: ${scored.length},`)
lines.push(`    slots: ${SLOT_KEYS.length},`)
lines.push(`    xlsxSha256: '${xlsxSha256}',`)
lines.push('} as const')
lines.push('')

writeFileSync(outPath, `${lines.join('\n')}\n`, 'utf8')
console.log(`已生成 ${outPath}`)
console.log(`  武将 ${scored.length} 名 / 位置 ${SLOT_KEYS.length} 个（源表 ${xlsxPath}，表内另有 ${dormant} 行三池数据未接入）`)
