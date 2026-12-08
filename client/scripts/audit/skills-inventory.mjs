#!/usr/bin/env node
/**
 * 武将与技能对账清单（只读）。
 *
 * 生成：
 *   docs/reports/audit/inventory.json   完整数据（`generals` / `findings` 都在这一份里），供后续上游映射与修复队列使用；
 *   不再生成 inventory.md / findings.md 两份人读视图，README 已按此更新。
 *
 * 口径：
 *   - 武将技能文本以 generals.ts 为准（你的优化版），本脚本不判断对错。
 *   - “实现引用”只统计引擎/模式源码，不含 generals.ts 的定义本身。
 *   - “测试引用”扫 `client/checks/`：该目录整棵树都算测试，不能只按文件名 `_` 前缀判定
 *     （engine/checks 下的文件恰好都以 `_` 开头才没暴露这个问题，harness 与 modes 用例就不是）。
 *   - 技能 id 的 _jie/_jing 形态归一后，基 id 引用也算引用；但会单独标出“仅基 id 引用”，
 *     因为这类技能可能是靠归一机制复用，也可能是漏了形态分支。
 *   - SEPARATE_BASE_SKILL_IDS 中的 id 是“同名但机制不同”的独立基 id，不参与归一。
 */
import { build } from 'esbuild'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const clientDir = resolve(scriptDir, '../..')
const repoRoot = resolve(clientDir, '..')
const engineDir = join(clientDir, 'src/engine')
const modesDir = join(clientDir, 'src/modes')
const checksDir = join(clientDir, 'checks')
const outDir = join(repoRoot, 'docs/reports/audit')
const cacheDir = join(clientDir, 'node_modules/.cache/audit')

mkdirSync(outDir, { recursive: true })
mkdirSync(cacheDir, { recursive: true })

const dumpEntry = `
import { GENERALS, CLASSIC_POOL_IDS, BALANCE_POOL_IDS, BALANCE_EXT_POOL_IDS, BRAWL_POOL_IDS, SEPARATE_BASE_SKILL_IDS } from './src/engine/generals'
process.stdout.write(JSON.stringify({ GENERALS, CLASSIC_POOL_IDS, BALANCE_POOL_IDS, BALANCE_EXT_POOL_IDS, BRAWL_POOL_IDS, SEPARATE_BASE_SKILL_IDS: [...SEPARATE_BASE_SKILL_IDS] }))
`

const dumpOut = join(cacheDir, 'inventory-dump.cjs')
await build({
    stdin: {
        contents: dumpEntry,
        resolveDir: clientDir,
        sourcefile: 'inventory-dump.ts',
        loader: 'ts',
    },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: dumpOut,
    logLevel: 'warning',
    alias: {
        'sgsoffline-shared': join(repoRoot, 'shared/src/index.ts'),
    },
})

const dumped = spawnSync(process.execPath, [dumpOut], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
})
if (dumped.status !== 0) {
    process.stderr.write(dumped.stderr || 'inventory dump failed\n')
    process.exit(dumped.status ?? 1)
}
const { GENERALS, CLASSIC_POOL_IDS, BALANCE_POOL_IDS, BALANCE_EXT_POOL_IDS, BRAWL_POOL_IDS, SEPARATE_BASE_SKILL_IDS } = JSON.parse(dumped.stdout)
const separateBaseIds = new Set(SEPARATE_BASE_SKILL_IDS)

// ── 源码引用统计 ──────────────────────────────────────────────

const TOKEN_RE = /[a-z][a-z0-9_]*/g

function walk(dir) {
    if (!existsSync(dir)) return []
    const out = []
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name)
        if (entry.isDirectory()) out.push(...walk(full))
        else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) out.push(full)
    }
    return out
}

function stripComments(src) {
    return src
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:])\/\/.*$/gm, '$1')
}

function countTokens(text) {
    const counts = new Map()
    TOKEN_RE.lastIndex = 0
    let match
    while ((match = TOKEN_RE.exec(text))) {
        const token = match[0]
        counts.set(token, (counts.get(token) ?? 0) + 1)
    }
    return counts
}

function isTestFile(name) {
    return name.startsWith('_')
        || /selfplay|report|-check/i.test(name)
}

const sourceFiles = [...walk(engineDir), ...walk(modesDir), ...walk(checksDir)]
    .filter((file) => file !== join(engineDir, 'generals.ts'))
    .map((file) => {
        const rel = relative(clientDir, file).replace(/\\/g, '/')
        return {
            file,
            rel,
            // checks/ 整棵树是测试用例：这里按路径判断，而不是按文件名前缀
            test: rel.startsWith('checks/') || isTestFile(file.split(/[\\/]/).pop()),
        }
    })
    .map((entry) => ({ ...entry, counts: countTokens(stripComments(readFileSync(entry.file, 'utf8'))) }))

const implFiles = sourceFiles.filter((f) => !f.test)
const testFiles = sourceFiles.filter((f) => f.test)

/** AI 决策层：`local-ai.ts` / `ai-*.ts`。这里的引用只能算「AI 认识这个技能」，不算规则实现。 */
function isAiFile(entry) {
    return /^(local-ai|ai-)/.test(entry.file.split(/[\\/]/).pop())
}

const registered = new Set()
const registerRe = /registerSkill(?:Handler|Response|ResponseMatched|Option)\(\s*['"]([a-z0-9_]+)['"]/g
for (const entry of implFiles) {
    registerRe.lastIndex = 0
    let match
    while ((match = registerRe.exec(readFileSync(entry.file, 'utf8')))) registered.add(match[1])
}

// ── 形态与池 ──────────────────────────────────────────────────

const skillBaseId = (id) => separateBaseIds.has(id) ? id : id.replace(/_(jie|jing)_/g, '_')
/** 审计口径：把结尾的 _jie/_jing 也归一，用于发现“引擎当前认不出”的变体；独立基 id 例外。 */
const auditBaseId = (id) => separateBaseIds.has(id) ? id : id.replace(/_(jie|jing)(?=_|$)/g, '')
const skillForm = (id) => (id.match(/_(jie|jing)(?:_|$)/) || [])[1] ?? ''

function declaredForm(id, name) {
    if (name.startsWith('界')) return '界'
    if (name.endsWith('-竞')) return '竞'
    if (name.startsWith('SP')) return 'SP'
    if (name.startsWith('谋')) return '谋'
    if (name.startsWith('族')) return '族'
    if (name.startsWith('神')) return '神'
    if (name.startsWith('☆')) return '衍生'
    const form = skillForm(id)
    return form === 'jie' ? '界' : form === 'jing' ? '竞' : '2013/标准'
}

const poolEntries = [
    ['classic2013', CLASSIC_POOL_IDS],
    ['balance', BALANCE_POOL_IDS],
    ['balance_ext', BALANCE_EXT_POOL_IDS],
    ['brawl', BRAWL_POOL_IDS],
]
const poolOf = new Map()
const poolProblems = []
for (const [pool, ids] of poolEntries) {
    const seen = new Set()
    for (const id of ids) {
        if (seen.has(id)) poolProblems.push(`池 ${pool} 重复条目：${id}`)
        seen.add(id)
        if (!poolOf.has(id)) poolOf.set(id, [])
        poolOf.get(id).push(pool)
    }
}
const generalIds = new Set(GENERALS.map((g) => g.id))
for (const [pool, ids] of poolEntries) {
    for (const id of ids) {
        if (!generalIds.has(id)) poolProblems.push(`池 ${pool} 引用了不存在的武将：${id}`)
    }
}

// ── 变更日志（你的优化白名单）──────────────────────────────────
// 原 docs/log/generals-changelog.md 已于 2026-12-06 整段并入根 CHANGELOG.md
// （「generals.ts 调整记录」一节），这里直接读根文件；只做 includes 匹配，不依赖章节结构。

const changelogPath = join(repoRoot, 'CHANGELOG.md')
const changelog = existsSync(changelogPath) ? readFileSync(changelogPath, 'utf8') : ''

/**
 * 「已确认未实现」登记表：只给人工确认过的技能 id。
 * 未登记的零规则实现技能会在 findings.md 里单列，防止新缺口静默混进池子。
 */
function readUnimplementedRegistry() {
    const path = join(scriptDir, 'unimplemented-skills.json')
    if (!existsSync(path)) return new Map()
    const rows = JSON.parse(readFileSync(path, 'utf8'))
    return new Map(rows.map((row) => [row.id, row]))
}

// ── 汇总 ──────────────────────────────────────────────────────

function refsFor(skillId) {
    const base = skillBaseId(skillId)
    const auditBase = auditBaseId(skillId)
    const makeBucket = () => ({ total: 0, impl: 0, test: 0, ai: 0, rules: 0, files: [] })
    const literal = makeBucket()
    const baseOnly = makeBucket()
    const auditOnly = makeBucket()
    const add = (bucket, token) => {
        for (const entry of sourceFiles) {
            const n = entry.counts.get(token) ?? 0
            if (!n) continue
            bucket.total += n
            if (entry.test) bucket.test += n
            else {
                bucket.impl += n
                if (isAiFile(entry)) bucket.ai += n
                else bucket.rules += n
            }
            bucket.files.push({ file: entry.rel, count: n })
        }
    }
    add(literal, skillId)
    if (base !== skillId) add(baseOnly, base)
    if (auditBase !== skillId && auditBase !== base) add(auditOnly, auditBase)
    return {
        literal,
        baseOnly,
        auditOnly,
        auditBase,
        normalizationGap: auditBase !== base,
        implRefs: literal.impl + baseOnly.impl,
        rulesRefs: literal.rules + baseOnly.rules,
        testRefs: literal.test + baseOnly.test,
        aiRefs: literal.ai + baseOnly.ai,
        registered: registered.has(skillId),
    }
}

const generalReports = GENERALS.map((general) => {
    const skills = general.skills.map((skill) => ({
        id: skill.id,
        name: skill.name,
        type: skill.type,
        description: skill.description,
        trigger: skill.trigger,
        form: skillForm(skill.id),
        ...refsFor(skill.id),
    }))
    const changelogHit = changelog.includes(`\`${general.id}\``) || changelog.includes(general.name)
    return {
        id: general.id,
        name: general.name,
        hp: general.maxHp,
        gender: general.gender,
        kingdom: general.kingdom,
        pools: poolOf.get(general.id) ?? [],
        declaredForm: declaredForm(general.id, general.name),
        editionIntentInferred: declaredForm(general.id, general.name),
        changelogHit,
        skills,
        skillZeroImpl: skills.filter((s) => s.implRefs === 0).length,
        skillBaseOnly: skills.filter((s) => s.literal.impl === 0 && s.baseOnly.impl > 0).length,
        skillNoAi: skills.filter((s) => s.aiRefs === 0).length,
    }
})

const allSkills = generalReports.flatMap((g) => g.skills.map((s) => ({ ...s, generalId: g.id, generalName: g.name })))

const byBase = new Map()
const byExactId = new Map()
const byName = new Map()
for (const skill of allSkills) {
    const base = auditBaseId(skill.id)
    if (!byBase.has(base)) byBase.set(base, [])
    byBase.get(base).push(skill)
    if (!byExactId.has(skill.id)) byExactId.set(skill.id, [])
    byExactId.get(skill.id).push(skill)
    if (!byName.has(skill.name)) byName.set(skill.name, [])
    byName.get(skill.name).push(skill)
}

const duplicateDefinitions = [...byExactId.entries()]
    .filter(([, list]) => list.length > 1)
    .map(([id, list]) => {
        const shapes = new Set(list.map((s) => JSON.stringify({
            name: s.name,
            description: s.description,
            type: s.type,
            trigger: s.trigger,
        })))
        return { id, list, identical: shapes.size === 1 }
    })
const duplicateDefinitionConflicts = duplicateDefinitions.filter((group) => !group.identical)
const variantGroups = [...byBase.entries()]
    .filter(([, list]) => new Set(list.map((s) => s.id)).size > 1)
    .map(([base, list]) => ({ base, ids: [...new Set(list.map((s) => s.id))] }))
const variantDefinitionConflicts = variantGroups
    .map((group) => {
        const list = group.ids.flatMap((id) => byExactId.get(id) ?? [])
        return { ...group, descriptions: [...new Set(list.map((s) => s.description))] }
    })
    .filter((group) => group.descriptions.length > 1)
const sameNameDifferentIds = [...byName.entries()]
    .filter(([, list]) => new Set(list.map((s) => s.id)).size > 1)
    .map(([name, list]) => ({ name, skills: list }))

const zeroImpl = allSkills.filter((s) => s.implRefs === 0)
const baseOnly = allSkills.filter((s) => s.literal.impl === 0 && s.baseOnly.impl > 0)
const noAi = allSkills.filter((s) => s.aiRefs === 0)
/** 规则实现 0 引用，但 AI 侧（评分表/报价分支）有引用：技能「被认识」却没被结算 */
const aiOnly = allSkills.filter((s) => s.rulesRefs === 0 && s.implRefs > 0)
const unimplemented = readUnimplementedRegistry()
const aiOnlyRegistered = aiOnly.filter((s) => unimplemented.has(s.id))
// 已登记但只有规则层引用（不是纯 AI 引用）的条目，也照样在 §1.6 列出
const aiOnlyUnregistered = aiOnly.filter((s) => !unimplemented.has(s.id))
const normalizationGaps = allSkills.filter((s) => s.normalizationGap)
const skillsByAuditBase = new Map()
for (const skill of allSkills) {
    if (!skillsByAuditBase.has(skill.auditBase)) skillsByAuditBase.set(skill.auditBase, [])
    skillsByAuditBase.get(skill.auditBase).push(skill)
}
const variantReview = [...baseOnly, ...normalizationGaps]
    .filter((skill, index, list) => list.findIndex((s) => s.id === skill.id) === index)
    .map((skill) => ({
        ...skill,
        baseSkills: (skillsByAuditBase.get(skill.auditBase) ?? []).filter((s) => s.id !== skill.id),
    }))
const zeroImplNoChangelog = zeroImpl.filter((s) => {
    const general = generalReports.find((g) => g.id === s.generalId)
    return !general?.changelogHit
})

const poolCounts = Object.fromEntries(poolEntries.map(([pool, ids]) => [pool, ids.length]))

const report = {
    generatedAt: new Date().toISOString(),
    note: '只读盘点；武将技能文本以 generals.ts 为准。修改任何武将实现前需人工确认。',
    counts: {
        generals: generalReports.length,
        skills: allSkills.length,
        skillsByType: allSkills.reduce((acc, s) => ({ ...acc, [s.type]: (acc[s.type] ?? 0) + 1 }), {}),
        pools: poolCounts,
        zeroImpl: zeroImpl.length,
        aiOnly: aiOnly.length,
        aiOnlyUnregistered: aiOnlyUnregistered.length,
        unimplementedRegistry: unimplemented.size,
        baseOnly: baseOnly.length,
        noAi: noAi.length,
        duplicateDefinitionGroups: duplicateDefinitions.length,
        duplicateDefinitionConflicts: duplicateDefinitionConflicts.length,
        variantGroups: variantGroups.length,
        variantDescriptionConflicts: variantDefinitionConflicts.length,
        normalizationGaps: normalizationGaps.length,
        sameNameDifferentIds: sameNameDifferentIds.length,
        changelogGenerals: generalReports.filter((g) => g.changelogHit).length,
        grantedSkillsExcluded: true,
    },
    poolProblems,
    normalizationGaps: normalizationGaps.map((skill) => ({
        generalId: skill.generalId,
        generalName: skill.generalName,
        skillId: skill.id,
        skillName: skill.name,
        engineBase: skillBaseId(skill.id),
        auditBase: skill.auditBase,
        auditBaseImplRefs: skill.auditOnly.impl,
    })),
    variantDescriptionConflicts: variantDefinitionConflicts.map((group) => ({
        base: group.base,
        ids: group.ids,
    })),
    generals: generalReports,
}


// ── findings ─────────────────────────────────────────────────

const findings = []
findings.push('# 首轮静态发现（自动生成）')
findings.push('')
findings.push(`生成时间：${report.generatedAt}`)
findings.push('')
findings.push('> 这些是“需要人工确认”的线索，不是已判定的 bug。修改武将实现前逐条与作者确认。')
findings.push('')

findings.push('## 1. 零实现引用技能')
findings.push('')
findings.push('引擎与模式源码中既没有字面 id，也没有基 id 引用。可能是未实现、仅靠通用机制处理，或由动态字符串调用。')
findings.push('')
if (zeroImpl.length === 0) findings.push('未发现。')
for (const skill of zeroImpl) {
    findings.push(`- ${skill.generalName} \`${skill.generalId}\` / ${skill.name} \`${skill.id}\` (${skill.type})`)
}
findings.push('')

findings.push('## 1.5 只有 AI 引用、没有规则实现')
findings.push('')
findings.push('技能 id 只出现在 AI 侧（`SKILL_SCORE` 评分表、报价分支），引擎/模式源码里没有任何结算代码。')
findings.push('这类技能在自对弈里「被 AI 认识」，但实际效果不会发生——`implRefs > 0` 会掩盖它。')
findings.push('')
findings.push(`未登记：${aiOnlyUnregistered.length} 条。`)
findings.push('')
for (const skill of aiOnlyUnregistered) {
    findings.push(`- **未登记** [${skill.type}] ${skill.generalName} \`${skill.generalId}\` / ${skill.name} \`${skill.id}\`（AI ${skill.aiRefs} 次）`)
}
findings.push('')
if (aiOnlyUnregistered.length > 0) {
    findings.push('> 未登记条目必须先确认口径：要么补实现，要么写进 `client/scripts/audit/unimplemented-skills.json`。')
    findings.push('')
}

findings.push('## 1.6 已登记的未实现技能')
findings.push('')
findings.push('人工确认过「当前没有结算实现」的技能，登记在 `client/scripts/audit/unimplemented-skills.json`。')
findings.push('登记不等于可以长期不修：条目里的「待确认」写清缺哪一段流程，补实现时按它逐条销账。')
findings.push('')
const registryRows = [...unimplemented.values()]
if (registryRows.length === 0) findings.push('未登记。')
const skillById = new Map(allSkills.map((s) => [s.id, s]))
for (const row of registryRows) {
    const skill = skillById.get(row.id)
    const refs = skill
        ? `规则 ${skill.rulesRefs} / AI ${skill.aiRefs} / 测试 ${skill.testRefs}`
        : '**技能 id 已不存在（登记过期）**'
    findings.push(`- \`${row.id}\`（${row.name}，${row.generalId}）：${refs}`)
    findings.push(`  - 待确认：${row.note}`)
}
findings.push('')

findings.push('## 2. 变体实现核对清单')
findings.push('')
findings.push('这些变体的字面 id 在引擎中没有出现，只靠基 id 归一命中（或连归一都命中不了）。逐条对照文本，确认基 id 的实现是否真的覆盖变体。')
findings.push('')
if (variantReview.length === 0) findings.push('未发现。')
for (const skill of variantReview) {
    findings.push(`### ${skill.generalName} / ${skill.name} \`${skill.id}\``)
    findings.push('')
    findings.push(`- 变体文本：${skill.description}`)
    if (skill.baseSkills.length === 0) findings.push('- 基 id：未找到同名基技能定义')
    for (const base of skill.baseSkills) {
        findings.push(`- 基 id \`${base.id}\`（${base.generalName}）：${base.description}`)
    }
    findings.push(`- 引用：字面 ${skill.literal.impl} / 基 id ${skill.baseOnly.impl} / AI ${skill.aiRefs}${skill.normalizationGap ? ' / **归一化缺口**' : ''}`)
    findings.push('')
}
findings.push('**不要只修 `skillBaseId`**：若变体与基 id 的技能描述不同，修完会让它命中基 id 的实现。必须先实现变体专属效果，再决定是否归一。')
findings.push('')

findings.push('## 3. 无 AI 引用的技能')
findings.push('')
findings.push('AI 源码中没有直接引用。被动/锁定技可能无需 AI 分支；主动技与可选触发技需要重点确认。')
findings.push('')
for (const skill of noAi.filter((s) => s.type === 'active' || s.type === 'limited')) {
    findings.push(`- [${skill.type}] ${skill.generalName} \`${skill.generalId}\` / ${skill.name} \`${skill.id}\``)
}
findings.push('')
findings.push(`完整无 AI 引用清单见 \`inventory.json\`（共 ${noAi.length} 条，含被动技）。`)
findings.push('')

findings.push('## 4. 同 id 重复定义')
findings.push('')
findings.push('同一个技能 id 被重复定义。定义完全相同的属于共享（通常无风险）；定义不同的，`getSkillDefById` 只取第一个命中，必须确认是否串味。')
findings.push('')
if (duplicateDefinitions.length === 0) findings.push('未发现。')
for (const group of duplicateDefinitions) {
    const owners = group.list.map((s) => `${s.generalName} \`${s.generalId}\``).join('、')
    findings.push(`- \`${group.id}\`：${group.identical ? '定义相同（共享）' : '**定义不同（风险）**'}；${owners}`)
}
findings.push('')

findings.push('## 5. 同基 id 变体组')
findings.push('')
findings.push('去掉 `_jie/_jing` 后相同的多个技能 id。对账时要逐个确认变体特有效果是否真的由同一段代码覆盖。')
findings.push('')
if (variantGroups.length === 0) findings.push('未发现。')
const conflictBases = new Set(variantDefinitionConflicts.map((group) => group.base))
for (const group of variantGroups) {
    const flag = conflictBases.has(group.base) ? '文本不同；' : ''
    findings.push(`- ${flag}\`${group.base}\`：${group.ids.map((id) => `\`${id}\``).join('、')}`)
}
findings.push('')
if (variantDefinitionConflicts.length > 0) {
    findings.push(`共 ${variantDefinitionConflicts.length} 组变体文本不同（版本差异，不逐条展开）；高风险项已在上面的“变体实现核对清单”。`)
    findings.push('')
}

findings.push('## 6. 同名不同 id')
findings.push('')
findings.push('同名技能可能对应不同版本。对账时要先定版，不能只按名字对齐。')
findings.push('')
if (sameNameDifferentIds.length === 0) findings.push('未发现。')
for (const { name, skills } of sameNameDifferentIds) {
    const ids = [...new Set(skills.map((s) => s.id))]
    if (ids.length < 2) continue
    findings.push(`- ${name}：${ids.map((id) => `\`${id}\``).join('、')}`)
}
findings.push('')

findings.push('## 7. 零引用且变更日志未覆盖')
findings.push('')
findings.push('优先级最高的排查对象：既没有实现引用，也没有在你的变更日志里留下说明。')
findings.push('')
if (zeroImplNoChangelog.length === 0) findings.push('未发现。')
for (const skill of zeroImplNoChangelog) {
    findings.push(`- ${skill.generalName} \`${skill.generalId}\` / ${skill.name} \`${skill.id}\` (${skill.type})`)
}
findings.push('')

report.findings = findings
writeFileSync(join(outDir, 'inventory.json'), JSON.stringify(report, null, 2))

console.log(`inventory: ${report.counts.generals} generals / ${report.counts.skills} skills`)
console.log(`zeroImpl=${report.counts.zeroImpl} baseOnly=${report.counts.baseOnly} normalizationGaps=${report.counts.normalizationGaps} noAi=${report.counts.noAi} duplicateDefs=${report.counts.duplicateDefinitionGroups} (conflicts=${report.counts.duplicateDefinitionConflicts}) variantGroups=${report.counts.variantGroups} (descConflicts=${report.counts.variantDescriptionConflicts})`)
console.log(`written: ${outDir.replace(/\\/g, "/")}/inventory.json（findings 在 JSON 的 findings 字段，不再产出 md 视图）`)
