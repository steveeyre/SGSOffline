/**
 * 批量抽取上游 QSanguosha AI 的纯数值表，生成与本项目牌名的映射报告。
 *
 * 只抽取形如 sgs.ai_use_priority.X = n 的纯数值赋值；
 * 函数/条件逻辑不在本脚本范围内（需要逐将移植）。
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const clientDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const upstreamDir = process.argv[2] ?? 'C:/softwares/games/QSanguosha2026-11/lua/ai'
const reportFile = join(clientDir, '..', 'docs', 'reports', 'audit', 'upstream-ai-tables.md')
const dataFile = join(clientDir, 'src', 'engine', 'ai-upstream-tables.ts')

const TABLES = ['ai_use_priority', 'ai_use_value', 'ai_keep_value', 'ai_equip_value', 'weapon_range']

/** 本项目牌名 → 上游可能的类名（同一张牌在不同版本里命名不同） */
const CARD_ALIASES = {
    attack: ['Slash'],
    fire_slash: ['FireSlash'],
    thunder_slash: ['ThunderSlash'],
    dodge: ['Jink'],
    peach: ['Peach'],
    wine: ['Analeptic'],
    draw_two: ['ExNihilo'],
    dismantle: ['Dismantlement'],
    steal: ['Snatch'],
    duel: ['Duel'],
    barbarians: ['SavageAssault'],
    arrows: ['ArcheryAttack'],
    peach_garden: ['PeachGarden'],
    harvest: ['GodSalvation'],
    negate: ['Nullification'],
    borrow_sword: ['Collateral'],
    overindulgence: ['Indulgence'],
    supply_shortage: ['SupplyShortage'],
    fire_attack: ['FireAttack'],
    iron_chain: ['IronChain'],
    lightning: ['Lightning'],
    crossbow: ['Crossbow'],
    double_swords: ['DoubleSword'],
    qinggang_sword: ['QinggangSword'],
    ice_sword: ['IceSword'],
    zhangba_spear: ['Spear'],
    green_dragon: ['Blade'],
    stone_axe: ['Axe'],
    fangtian_halberd: ['Halberd'],
    kylin_bow: ['KylinBow'],
    guding_blade: ['GudingBlade', 'IronSword'],
    zhuque_fan: ['Fan'],
    eight_trigrams: ['EightDiagram'],
    nioh_shield: ['RenwangShield'],
    vine: ['Vine'],
    silver_lion: ['SilverLion'],
    plus_horse: ['DefensiveHorse'],
    minus_horse: ['OffensiveHorse'],
}

const upstreamToOurs = new Map()
for (const [ours, aliases] of Object.entries(CARD_ALIASES)) {
    for (const alias of aliases) upstreamToOurs.set(alias, ours)
}

function collect() {
    const entries = new Map()
    const files = readdirSync(upstreamDir).filter((name) => name.endsWith('.lua'))
    for (const name of files) {
        const text = readFileSync(join(upstreamDir, name), 'utf8')
        for (const table of TABLES) {
            const dot = new RegExp(`sgs\\.${table}\\.([A-Za-z0-9_]+)\\s*=\\s*(-?\\d+(?:\\.\\d+)?)`, 'g')
            const bracket = new RegExp(`sgs\\.${table}\\[["']([A-Za-z0-9_]+)["']\\]\\s*=\\s*(-?\\d+(?:\\.\\d+)?)`, 'g')
            for (const pattern of [dot, bracket]) {
                for (const match of text.matchAll(pattern)) {
                    const key = `${table}:${match[1]}`
                    if (!entries.has(key)) entries.set(key, [])
                    entries.get(key).push({ value: Number(match[2]), file: name })
                }
            }
        }
    }
    return entries
}

const entries = collect()
const mapped = []
const conflicts = []
const unmapped = []
for (const [key, values] of entries) {
    const [table, name] = key.split(':')
    const ours = upstreamToOurs.get(name)
    const distinct = [...new Set(values.map((item) => item.value))]
    if (!ours) {
        unmapped.push({ table, name, values: distinct, files: [...new Set(values.map((item) => item.file))] })
        continue
    }
    if (distinct.length > 1) {
        conflicts.push({ table, name, ours, distinct, files: [...new Set(values.map((item) => item.file))] })
        continue
    }
    mapped.push({ table, name, ours, value: distinct[0] })
}

mkdirSync(dirname(reportFile), { recursive: true })
const lines = [
    '# 上游 AI 数值表抽取报告',
    '',
    '> 生成命令：`node client/scripts/audit/upstream-ai-tables.mjs`',
    `> 上游目录：\`${upstreamDir}\``,
    `> 口径：只抽取纯数值赋值（${TABLES.join(' / ')}）；同一键出现不同值时视为冲突，不进入生成数据。`,
    '',
    '## 总览',
    '',
    `- 抽取键：${entries.size}，映射到本项目牌名：${new Set(mapped.map((item) => item.ours)).size} 张牌，冲突：${conflicts.length}，未映射键：${unmapped.length}`,
    '',
    '## 已映射（按表）',
    '',
]
for (const table of TABLES) {
    const rows = mapped.filter((item) => item.table === table).sort((a, b) => a.ours.localeCompare(b.ours))
    lines.push(`### ${table}（${rows.length}）`, '')
    if (rows.length === 0) {
        lines.push('（无）', '')
        continue
    }
    lines.push('| 本项目 | 上游 | 值 |', '| --- | --- | ---: |')
    for (const row of rows) lines.push(`| \`${row.ours}\` | ${row.name} | ${row.value} |`)
    lines.push('')
}
lines.push('## 冲突键', '')
for (const conflict of conflicts.slice(0, 60)) {
    lines.push(`- \`${conflict.table}:${conflict.name}\` → \`${conflict.ours}\`：${conflict.distinct.join(' / ')}（${conflict.files.join(', ')}）`)
}
lines.push('', '## 未映射但可能是本项目的牌（人工确认候选）', '')
const suspects = unmapped
    .filter((item) => /^(Slash|Jink|Peach|Duel|Snatch|Dismantle|ExNihilo|Savage|Archery|PeachGarden|GodSalvation|Nullification|Collateral|Indulgence|Supply|FireAttack|IronChain|Lightning|Crossbow|Sword|Spear|Blade|Axe|Halberd|Bow|Fan|Shield|Armor|Horse|Lion|Vine|Diagram)/.test(item.name))
for (const item of suspects.slice(0, 80)) {
    lines.push(`- \`${item.table}:${item.name}\` = ${item.values.join(' / ')}（${item.files.join(', ')}）`)
}
lines.push('', `其余未映射键 ${unmapped.length - suspects.length} 个（多为技能/衍生牌，暂不处理）。`)
writeFileSync(reportFile, lines.join('\n') + '\n')

const generated = {}
for (const table of TABLES) generated[table] = {}
for (const row of mapped) generated[row.table][row.ours] = row.value
const body = `/**
 * 从 QSanguosha Lua AI 抽取的纯数值表（GPL-3.0-or-later）。
 *
 * 来源：C:\\softwares\\games\\QSanguosha2026-11\\lua\\ai\\*.lua
 * 生成：client/scripts/audit/upstream-ai-tables.mjs
 * 说明：仅含多文件取值一致、且能映射到本项目牌名的条目；尚未接入决策逻辑。
 */
export const UPSTREAM_AI_TABLES = ${JSON.stringify(generated, null, 4)} as const
`
writeFileSync(dataFile, body)

console.log(`报告：${reportFile}`)
console.log(`数据：${dataFile}`)
console.log(`映射 ${new Set(mapped.map((item) => item.ours)).size} 张牌，冲突 ${conflicts.length}，未映射 ${unmapped.length}`)
