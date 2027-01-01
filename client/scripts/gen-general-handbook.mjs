#!/usr/bin/env node
/**
 * 武将操作手册生成器（自动草稿）。
 *
 * 设计口径见 docs/design/ai-general-handbook.md。
 *
 * 用法（在 client/ 下）：
 *   npm run handbook:gen              # 生成试点批次（PILOT_IDS）
 *   npm run handbook:gen -- --all     # 为 GENERALS 中全部武将生成
 *   npm run handbook:gen -- --ids=guojia,liubei
 *   npm run handbook:check            # 只读校验：源数据是否漂移、文件是否齐全
 *
 * 产物（默认 docs/handbook/）：
 *   README.md
 *   manifest.json（索引与源哈希）
 *   catalog.json（全量武将目录快照）
 *   generals/<memberId&memberId>.md   同技能组武将及变体合并卡（文件名含全部成员 id，如 guojia&guojia_jie.md）
 *   data/<memberId&memberId>.json
 *   common/<topic>.md       通用操作逻辑（给牌 / 补牌 / 直伤 / 集火等）
 *   data/common/<topic>.json
 *
 * 机器事实来自：
 *   - src/engine/generals.ts（技能文本/体力/将池）
 *   - src/engine/general-archetypes.ts（流派口径）
 *   - src/engine、src/modes 的实现引用，src/engine 中 local-ai 与 ai- 前缀文件的 AI 引用，checks/ 的检查引用
 *
 * 生成器写「自动草稿」的机器事实部分；每张 generals/<memberId&memberId>.md 的
 * 「攻略整理（多来源整合）」小节与 frontmatter 的 guideCovers 由作者直接在该卡内维护，
 * 生成时原样保留、不会被覆盖。攻略不再单独存 JSON 源（原 client/data/handbook-guides/ 已删除）。
 */
import { build } from 'esbuild'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const clientDir = resolve(scriptDir, '..')
const repoRoot = resolve(clientDir, '..')
const engineDir = join(clientDir, 'src/engine')
const modesDir = join(clientDir, 'src/modes')
const checksDir = join(clientDir, 'checks')
const cacheDir = join(clientDir, 'node_modules/.cache/general-handbook')

const args = process.argv.slice(2)
const hasFlag = (name) => args.includes(`--${name}`)
const optionValue = (name, fallback) => {
    const hit = args.find((a) => a.startsWith(`--${name}=`))
    return hit ? hit.slice(name.length + 3) : fallback
}

const CHECK_ONLY = hasFlag('check')
const GENERATE_ALL = hasFlag('all')
const OUT_DIR = resolve(repoRoot, optionValue('out', 'docs/handbook'))
const IDS_ARG = optionValue('ids', '')

/** 试点批次：覆盖全部主分类与常见技能形态，先用 20 将验证模板。 */
const PILOT_IDS = [
    'guojia', 'liubei', 'xiaoqiao', 'zhangliao', 'huanggai',
    'simayi', 'huatuo', 'chenqun', 'huban', 'dongzhuo_xing',
    'yujin_sp', 'zhugeliang_shi', 'guanping_sp', 'xunyou_jie', 'caojie_jie',
    'guojia_sp', 'zhaoyun_mou', 'luxun_shan', 'xushao', 'zhangjiao',
]

const sha256 = (text) => createHash('sha256').update(text).digest('hex')
const relToClient = (file) => relative(clientDir, file).replace(/\\/g, '/')

async function loadSourceData() {
    mkdirSync(cacheDir, { recursive: true })
    const outfile = join(cacheDir, 'dump.cjs')
    await build({
        stdin: {
            contents: `
import { GENERALS, CLASSIC_POOL_IDS, BALANCE_POOL_IDS, BALANCE_EXT_POOL_IDS, BRAWL_POOL_IDS, SEPARATE_BASE_SKILL_IDS } from './src/engine/generals'
import { GENERAL_ARCHETYPE_LIST } from './src/engine/general-archetypes'
process.stdout.write(JSON.stringify({
  GENERALS,
  CLASSIC_POOL_IDS,
  BALANCE_POOL_IDS,
  BALANCE_EXT_POOL_IDS,
  BRAWL_POOL_IDS,
  SEPARATE_BASE_SKILL_IDS: [...SEPARATE_BASE_SKILL_IDS],
  GENERAL_ARCHETYPE_LIST,
}))
`,
            resolveDir: clientDir,
            sourcefile: 'general-handbook-dump.ts',
            loader: 'ts',
        },
        bundle: true,
        platform: 'node',
        format: 'cjs',
        outfile,
        logLevel: 'warning',
        alias: { 'sgsoffline-shared': join(repoRoot, 'shared/src/index.ts') },
    })
    const result = spawnSync(process.execPath, [outfile], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    if (result.status !== 0) throw new Error(result.stderr || 'generals dump failed')
    return JSON.parse(result.stdout)
}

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

const TOKEN_RE = /[a-z][a-z0-9_]*/g

function stripComments(src) {
    return src
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:])\/\/.*$/gm, '$1')
}

function tokenCounts(text) {
    const counts = new Map()
    TOKEN_RE.lastIndex = 0
    let match
    while ((match = TOKEN_RE.exec(text))) {
        const token = match[0]
        counts.set(token, (counts.get(token) ?? 0) + 1)
    }
    return counts
}

function buildSourceIndex() {
    const files = [...walk(engineDir), ...walk(modesDir), ...walk(checksDir)]
        .filter((file) => file !== join(engineDir, 'generals.ts'))
        .map((file) => {
            const rel = relToClient(file)
            const filename = file.split(/[\\/]/).pop()
            return {
                rel,
                impl: !rel.startsWith('checks/'),
                ai: !rel.startsWith('checks/') && /^(local-ai|ai-)/.test(filename),
                test: rel.startsWith('checks/'),
                counts: tokenCounts(stripComments(readFileSync(file, 'utf8'))),
            }
        })

    const registered = new Set()
    const registerRe = /registerSkill(?:Handler|Response|ResponseMatched|Option)\(\s*['"]([a-z0-9_]+)['"]/g
    for (const entry of files) {
        if (entry.test) continue
        const text = readFileSync(join(clientDir, entry.rel), 'utf8')
        registerRe.lastIndex = 0
        let match
        while ((match = registerRe.exec(text))) registered.add(match[1])
    }
    return { files, registered }
}

function emptyRefs() {
    return { impl: [], ai: [], check: [] }
}

function collectLiteralRefs(sourceIndex, token) {
    const out = emptyRefs()
    for (const entry of sourceIndex.files) {
        const count = entry.counts.get(token) ?? 0
        if (!count) continue
        const bucket = entry.test ? out.check : entry.ai ? out.ai : out.impl
        bucket.push({ file: entry.rel, count })
    }
    return out
}

function mergeRefLists(...lists) {
    const map = new Map()
    for (const list of lists) {
        for (const item of list) map.set(item.file, (map.get(item.file) ?? 0) + item.count)
    }
    return [...map.entries()]
        .map(([file, count]) => ({ file, count }))
        .sort((a, b) => b.count - a.count || a.file.localeCompare(b.file))
}

const sumRefs = (list) => list.reduce((sum, item) => sum + item.count, 0)

function mergeRefs(a, b) {
    return {
        impl: mergeRefLists(a.impl, b.impl),
        ai: mergeRefLists(a.ai, b.ai),
        check: mergeRefLists(a.check, b.check),
    }
}

function skillBaseId(id, separateBase) {
    if (separateBase.has(id)) return id
    return id.replace(/_(jie|jing)_/g, '_')
}

const TRIGGER_LABELS = {
    active: '出牌阶段（主动）',
    on_judge: '判定时',
    on_damage_received: '受到伤害后',
    on_draw_cards: '摸牌阶段',
    on_turn_start: '回合开始时',
    on_turn_end: '回合结束时',
    on_use_card: '使用牌时',
    on_respond: '响应时',
    on_card_lost: '失去牌后',
    on_card_gained: '获得牌后',
    on_dying: '濒死时',
    on_death: '死亡时',
    on_phase_start: '阶段开始时',
    on_discard: '弃牌阶段',
    on_play_phase_start: '出牌阶段开始时',
}

const triggerLabel = (raw) => TRIGGER_LABELS[raw] ? `${TRIGGER_LABELS[raw]}（${raw}）` : (raw || '—')

const TYPE_LABELS = {
    active: '主动技',
    passive: '被动技',
    locked: '锁定技',
    limited: '限定技',
}

const typeLabel = (raw) => TYPE_LABELS[raw] ? `${TYPE_LABELS[raw]}（${raw}）` : (raw || '—')

function variantInfo(general, generals) {
    let prefix = ''
    let baseName = general.name
    const named = general.name.match(/^(界|谋|SP|族|神|势|闪|☆)/)
    if (named) {
        prefix = named[1]
        baseName = general.name.slice(prefix.length)
    } else if (general.name.endsWith('-竞')) {
        prefix = '竞'
        baseName = general.name.slice(0, -2)
    }
    const base = prefix
        ? generals.find((g) => g.id !== general.id && g.name === baseName)
        : undefined
    return {
        prefix,
        baseName,
        baseGeneralId: base?.id ?? null,
        baseGeneralName: base?.name ?? null,
    }
}

const ROLE_HINTS = {
    辅助: '以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。',
    牌差: '以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。',
    菜刀: '围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。',
    直伤: '技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。',
    控制: '限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。',
    防御: '活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。',
    回复: '桃与回复优先保证自己/核心队友不进斩杀线，注意手牌上限与溢出。',
    特殊: '机制特殊，先逐技能确认发动条件、代价与联动，再用探针/复盘固定规则。',
}

/** 单个技能的候选操作规则；武将卡和技能卡共用，保证同一技能不会写两套口径。 */
function buildSkillRuleCandidates(skill, sharedBy = []) {
    const rules = []
    const desc = skill.description || ''
    const raw = skill.trigger
    const label = skill.id
    const add = (suffix, category, text) => rules.push({
        id: `${label}-${suffix}`,
        category,
        text,
        skill: skill.name,
        status: 'internalized',
        confidence: 'template',
        internalized: true,
    })

    if (skill.type === 'locked') {
        add('locked', '机制', '锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。')
    } else if (raw === 'active') {
        add('active', '时机', '出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。')
    } else if (raw === 'on_damage_received') {
        add('damage', '时机', '受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。')
    } else if (raw === 'on_judge') {
        add('judge', '时机', '判定前检查改判牌/花色；只为关键判定（乐/兵粮/闪电/八卦等）交牌。')
    } else if (raw === 'on_draw_cards') {
        add('draw', '时机', '摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。')
    } else if (raw === 'on_turn_end') {
        add('turn-end', '时机', '回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。')
    } else if (raw === 'on_turn_start' || raw === 'on_play_phase_start' || raw === 'on_phase_start') {
        add('start', '时机', '阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。')
    } else if (raw && raw.startsWith('on_')) {
        add('trigger', '时机', `触发时机 ${raw}：确认触发条件与是否值得发动，别错过响应窗口。`)
    }

    // 「限定技、觉醒技、主公技除外」是候选池排除说明，不是本技能为限定技
    const descForLimit = desc.replace(/（[^）]*限定技[^）]*除外[^）]*）/g, '')
    if (/限一次|每回合|每阶段|首次|限定技/.test(descForLimit)) {
        add('limit', '次数', '有限次/首次条件：记录已使用次数，关键回合再交，不要空放。')
    }
    if (/限定技/.test(descForLimit) || skill.type === 'limited') {
        add('limited', '次数', '限定技用后永久失效：留给能直接改变胜负或斩杀的回合。')
    }
    if (/弃置/.test(desc)) {
        add('discard-cost', '代价', '有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。')
    }
    if (/失去[0-9]*点?体力|失去体力/.test(desc)) {
        add('lose-hp', '代价', '失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。')
    }
    if (/翻面/.test(desc)) {
        add('flip', '代价', '翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。')
    }
    if (/横置|铁索/.test(desc)) {
        add('chain', '联动', '横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。')
    }
    if (/判定/.test(desc)) {
        add('judge-flow', '结算', '涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。')
    }
    if (/视为|当作/.test(desc)) {
        add('convert', '结算', '转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。')
    }
    if (/手牌上限/.test(desc)) {
        add('hand-limit', '留牌', '手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。')
    }
    if (/距离|攻击范围/.test(desc)) {
        add('distance', '目标', '先确认攻击范围/坐骑距离，再决定是否走位或换目标。')
    }
    if (/花色|红色|黑色/.test(desc)) {
        add('suit', '留牌', '注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。')
    }
    if (/点数/.test(desc)) {
        add('rank', '留牌', '注意点数条件：留牌时保留可用点数组合，避免拆散。')
    }
    if (/回复|回复体力|桃/.test(desc)) {
        add('heal', '回复', '回复前确认是否被压到体力上限以下；别让桃/回复溢出。')
    }
    if (/无视|免疫|无效|防止/.test(desc)) {
        add('immunity', '边界', '确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。')
    }
    if (skill.commanderOnly || /主公技/.test(desc)) {
        add('commander', '模式', '主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。')
    }
    if (sharedBy.length) {
        const others = sharedBy.map((x) => x.name).join('、')
        add('shared', '复用', `与 ${others} 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。`)
    }
    return rules
}

function buildRuleCandidates(general, skills, archetype) {
    const rules = []
    const add = (id, category, text) => rules.push({
        id, category, text, skill: null, status: 'internalized', confidence: 'template', internalized: true,
    })

    if (archetype) {
        add('role-core', '定位', ROLE_HINTS[archetype.category] ?? ROLE_HINTS.特殊)
        for (const tag of archetype.tags ?? []) {
            if (tag === '卖血') add('role-tag-maixue', '风险', '卖血标签：确认这一下不会直接进入对手斩杀线；有桃/救兵时再考虑吃伤害换收益。')
            if (tag === '3血无防') add('role-tag-3hp', '风险', '3 血无防侧写：前期优先保命与留【闪】/防具，不要把自己当肉盾。')
            if (tag === '需【杀】') add('role-tag-need-slash', '留牌', '依赖【杀】：留牌与摸牌计划要保证有杀可用；火杀/雷杀/冰杀/刺杀都按【杀】族口径计算。')
            if (tag === '群杀') add('role-tag-multi', '目标', '群杀标签：收益按目标数放大，先确认队友是否会误伤、敌方是否有响应牌。')
            if (tag === '拆除装备' || tag === '拆装备') add('role-tag-equip', '目标', '拆装备标签：优先拆掉能改变距离/防御/爆发的关键装备。')
            if (tag === '牌堆顶') add('role-tag-deck', '操作', '牌堆顶标签：先看当前判定/下家摸牌需求，再决定是否改牌堆顶。')
        }
    }

    for (const skill of skills) {
        rules.push(...buildSkillRuleCandidates(skill, skill.sharedBy ?? []))
    }
    const seen = new Set()
    return rules.filter((r) => {
        if (seen.has(r.id)) return false
        seen.add(r.id)
        return true
    })
}

function buildReviewQuestions(general, skills, archetype, variant) {
    const qs = []
    qs.push(`定位：按「${archetype?.category ?? '未分类'}${archetype?.sub ? ` / ${archetype.sub}` : ''}」归类是否符合你的操作口径？`)
    for (const skill of skills) {
        if (skill.refs.implRefs === 0) {
            qs.push(`技能「${skill.name}」静态扫描没有规则实现引用：确认是通用机制/钩子实现还是漏挂（先跑 \`npm run audit:skills\`）。`)
        }
        if (skill.refs.aiRefs === 0) {
            qs.push(`技能「${skill.name}」没有 AI 决策引用：确认 AI 是否需要专属操作逻辑。`)
        }
        if (skill.refs.checkRefs === 0) {
            qs.push(`技能「${skill.name}」没有检查引用：确认是否补一条最小断言或探针场景。`)
        }
        if (skill.sharedBy?.length) {
            qs.push(`技能「${skill.name}」被 ${skill.sharedBy.length + 1} 名武将共用：确认同名机制是否完全一致；若不一致应拆独立基 id 或单独写差异。`)
        }
    }
    if (variant.prefix) {
        qs.push(variant.baseGeneralName
            ? `变体：确认与基武将「${variant.baseGeneralName}」的技能/数值差异，哪些操作卡可继承、哪些必须单独写。`
            : `变体：未找到同名基武将；确认把「${variant.baseName}」的规则写成独立基卡，还是本武将就是该形态的唯一实现。`)
    }
    if (skills.some((s) => s.commanderOnly)) {
        qs.push('主公技：确认无主公位模式（统率三军 / 2v2 / 斗地主）按白板处理，并在卡里显式标注。')
    }
    qs.push('审校方式：攻略内容直接写入本卡「攻略整理（多来源整合）」小节，并在 frontmatter 的 `guideCovers` 登记已覆盖的确认项，再为每条规则补断言/探针；不要依赖外部攻略 JSON。')
    return qs
}

function refsForSkillId(skillId, ctx) {
    if (ctx.skillRefCache?.has(skillId)) return ctx.skillRefCache.get(skillId)
    if (!ctx.skillRefCache) ctx.skillRefCache = new Map()
    const baseId = skillBaseId(skillId, ctx.separateBase)
    const literal = collectLiteralRefs(ctx.sourceIndex, skillId)
    const baseOnly = baseId !== skillId ? collectLiteralRefs(ctx.sourceIndex, baseId) : emptyRefs()
    const merged = mergeRefs(literal, baseOnly)
    const value = {
        literalImplRefs: sumRefs(literal.impl),
        baseOnlyImplRefs: sumRefs(baseOnly.impl),
        implRefs: sumRefs(merged.impl),
        aiRefs: sumRefs(merged.ai),
        checkRefs: sumRefs(merged.check),
        registered: ctx.sourceIndex.registered.has(skillId)
            || (baseId !== skillId && ctx.sourceIndex.registered.has(baseId)),
        implFiles: merged.impl.slice(0, 12),
        aiFiles: merged.ai.slice(0, 12),
        checkFiles: merged.check.slice(0, 12),
    }
    ctx.skillRefCache.set(skillId, value)
    return value
}

function buildFacts(general, ctx) {
    const skillOwners = ctx.skillOwners
    const archetypeRaw = ctx.archetypes.get(general.id)
    const archetype = archetypeRaw
        ? { category: archetypeRaw[0], sub: archetypeRaw[1] ?? '', tags: [...(archetypeRaw[2] ?? [])] }
        : { category: '未分类', sub: '', tags: [] }
    const variant = variantInfo(general, ctx.generals)

    const skills = (general.skills ?? []).map((skill) => {
        const baseId = skillBaseId(skill.id, ctx.separateBase)
        const owners = (skillOwners.get(skill.id) ?? []).filter((x) => x.id !== general.id)
        return {
            id: skill.id,
            name: skill.name,
            description: skill.description,
            type: skill.type,
            trigger: skill.trigger,
            commanderOnly: skill.commanderOnly === true,
            baseSkillId: baseId !== skill.id ? baseId : null,
            sharedBy: owners,
            refs: refsForSkillId(skill.id, ctx),
        }
    })

    const generalRefsMerged = collectLiteralRefs(ctx.sourceIndex, general.id)
    const generalRefs = {
        implRefs: sumRefs(generalRefsMerged.impl),
        aiRefs: sumRefs(generalRefsMerged.ai),
        checkRefs: sumRefs(generalRefsMerged.check),
        implFiles: generalRefsMerged.impl.slice(0, 12),
        aiFiles: generalRefsMerged.ai.slice(0, 12),
        checkFiles: generalRefsMerged.check.slice(0, 12),
    }

    const ruleCandidates = buildRuleCandidates(general, skills, archetype)
    const reviewQuestions = buildReviewQuestions(general, skills, archetype, variant)

    const reviewReasons = []
    let reviewScore = (general.skills ?? []).length * 2
    if (archetype.category === '特殊' || archetype.category === '未分类') {
        reviewScore += 8
        reviewReasons.push('特殊/未分类流派')
    }
    if (variant.prefix) {
        reviewScore += 3
        reviewReasons.push(`变体（${variant.prefix}）`)
    }
    for (const skill of skills) {
        if (skill.refs.implRefs === 0) {
            reviewScore += 8
            reviewReasons.push(`零实现引用：${skill.name}`)
        }
        if (skill.refs.aiRefs === 0) {
            reviewScore += 5
            reviewReasons.push(`无 AI 引用：${skill.name}`)
        }
        if (skill.refs.checkRefs === 0) {
            reviewScore += 3
            reviewReasons.push(`无检查引用：${skill.name}`)
        }
        if (skill.commanderOnly) {
            reviewScore += 4
            reviewReasons.push('主公技模式差异')
        }
        if ((skill.description ?? '').length >= 100) {
            reviewScore += 2
            reviewReasons.push(`长文本技能：${skill.name}`)
        }
        if (/每回合|限一次|限定技|翻面|横置|判定|视为|当作|花色|点数|手牌上限/.test(skill.description ?? '')) {
            reviewScore += 2
        }
    }
    if (new Set(reviewReasons).size !== reviewReasons.length) {
        reviewReasons.length = 0
        reviewReasons.push(...new Set(reviewReasons))
    }

    const coreForHash = {
        general: {
            id: general.id,
            name: general.name,
            maxHp: general.maxHp,
            gender: general.gender,
            kingdom: general.kingdom,
            variantPrefix: variant.prefix,
            baseGeneralId: variant.baseGeneralId,
        },
        archetype,
        pools: ctx.poolsOf.get(general.id) ?? [],
        skills,
        generalRefs,
        ruleCandidates,
        reviewQuestions,
        reviewScore,
        reviewReasons,
    }
    const sourceHash = sha256(JSON.stringify(coreForHash))

    return {
        schema: 1,
        generatedBy: 'client/scripts/gen-general-handbook.mjs',
        sourceHash,
        general: {
            id: general.id,
            name: general.name,
            maxHp: general.maxHp,
            gender: general.gender,
            kingdom: general.kingdom,
            variantPrefix: variant.prefix,
            baseGeneralId: variant.baseGeneralId,
            baseGeneralName: variant.baseGeneralName,
        },
        archetype,
        pools: ctx.poolsOf.get(general.id) ?? [],
        skills,
        generalRefs,
        ruleCandidates,
        reviewScore,
        reviewReasons,
        reviewQuestions,
        review: {
            status: 'auto-draft',
            confirmedRules: [],
            notes: '',
        },
        evidence: {
            authority: 'client/src/engine/generals.ts',
            regeneratedBy: 'cd client && npm run handbook:gen',
        },
    }
}

function refsSummary(files) {
    if (!files?.length) return '无'
    return files.slice(0, 3).map((f) => `\`${f.file}\`×${f.count}`).join('、')
        + (files.length > 3 ? ` 等 ${files.length} 个文件` : '')
}

const VARIANT_ORDER = ['界', '闪', '竞', '谋', 'SP', '族', '神', '势', '☆']
const GROUP_FILE_SEP = '&'

/** 技能组文件名带上组内全部武将 id，便于按任意成员检索：guojia&guojia_jie.md。 */
function groupFileStem(memberIds) {
    return memberIds.join(GROUP_FILE_SEP)
}

function groupFileNames(memberIds) {
    const stem = groupFileStem(memberIds)
    return { stem, markdown: `generals/${stem}.md`, data: `data/${stem}.json` }
}

/**
 * 把「同名武将家族」按技能基 id 是否相交再分成技能组：
 * - 郭嘉 + 界郭嘉共享 guojia_tiandu / guojia_yiji → 同一组，写在一个 md；
 * - 谋郭嘉、SP郭嘉技能组不同 → 各自独立 md，只在组卡里列“同族其他技能组”。
 */
function buildGroups(generals, separateBase) {
    const byId = new Map(generals.map((g) => [g.id, g]))
    const variantById = new Map(generals.map((g) => [g.id, variantInfo(g, generals)]))
    const families = new Map()
    for (const g of generals) {
        const family = variantById.get(g.id).baseName
        if (!families.has(family)) families.set(family, [])
        families.get(family).push(g)
    }
    const groups = []
    const orderOf = (g) => {
        const prefix = variantById.get(g.id).prefix
        if (!prefix) return -1
        const idx = VARIANT_ORDER.indexOf(prefix)
        return idx < 0 ? VARIANT_ORDER.length : idx
    }
    for (const [family, members] of families) {
        const parent = new Map(members.map((g) => [g.id, g.id]))
        const find = (x) => {
            let cur = x
            while (parent.get(cur) !== cur) cur = parent.get(cur)
            let node = x
            while (parent.get(node) !== node) {
                const next = parent.get(node)
                parent.set(node, cur)
                node = next
            }
            return cur
        }
        const union = (a, b) => {
            const ra = find(a)
            const rb = find(b)
            if (ra !== rb) parent.set(rb, ra)
        }
        const skillSets = new Map(members.map((g) => [
            g.id,
            new Set((g.skills ?? []).map((s) => skillBaseId(s.id, separateBase))),
        ]))
        for (let i = 0; i < members.length; i++) {
            for (let j = i + 1; j < members.length; j++) {
                const a = skillSets.get(members[i].id)
                const b = skillSets.get(members[j].id)
                let shared = false
                for (const id of a) {
                    if (b.has(id)) { shared = true; break }
                }
                if (shared) union(members[i].id, members[j].id)
            }
        }
        const clusters = new Map()
        for (const g of members) {
            const root = find(g.id)
            if (!clusters.has(root)) clusters.set(root, [])
            clusters.get(root).push(g)
        }
        for (const cluster of clusters.values()) {
            cluster.sort((a, b) => orderOf(a) - orderOf(b) || a.id.localeCompare(b.id))
            const primary = cluster.find((g) => !variantById.get(g.id).prefix) ?? cluster[0]
            const memberIds = cluster.map((g) => g.id)
            groups.push({
                id: primary.id,
                family,
                primaryId: primary.id,
                memberIds,
                name: cluster.map((g) => g.name).join(' / '),
            })
        }
    }
    const familyGroups = new Map()
    for (const group of groups) {
        if (!familyGroups.has(group.family)) familyGroups.set(group.family, [])
        familyGroups.get(group.family).push({ id: group.id, name: group.name, memberIds: [...group.memberIds] })
    }
    for (const group of groups) {
        group.familyGroups = familyGroups.get(group.family) ?? []
    }
    groups.sort((a, b) => a.id.localeCompare(b.id))
    return { groups, byId }
}

function groupSkills(memberFacts) {
    const map = new Map()
    for (const member of memberFacts) {
        for (const skill of member.skills) {
            const baseId = skill.baseSkillId ?? skill.id
            if (!map.has(baseId)) map.set(baseId, { baseId, name: skill.name, variants: new Map() })
            const entry = map.get(baseId)
            if (!entry.variants.has(skill.id)) {
                entry.variants.set(skill.id, {
                    id: skill.id,
                    name: skill.name,
                    type: skill.type,
                    trigger: skill.trigger,
                    commanderOnly: skill.commanderOnly === true,
                    descriptions: [],
                    owners: [],
                    refs: skill.refs,
                })
            }
            const variant = entry.variants.get(skill.id)
            if (!variant.descriptions.includes(skill.description)) variant.descriptions.push(skill.description)
            if (!variant.owners.some((o) => o.id === member.general.id)) {
                variant.owners.push({ id: member.general.id, name: member.general.name })
            }
        }
    }
    return [...map.values()].map((entry) => ({
        ...entry,
        variants: [...entry.variants.values()].sort((a, b) => a.id.localeCompare(b.id)),
    }))
}

const COMMON_TOPICS = [
    {
        id: 'card-giving',
        title: '给牌',
        summary: '把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。',
        match: (text) => /交给|分配给|赠予|给予|给牌/.test(text),
        rules: [
            '先保自己基本防御，再给输出/核心队友；不要把唯一的【闪】或【桃】给出去，导致自己进入对手斩杀线。',
            '优先给能立即使用的牌（杀、锦囊、装备）或能救命的牌（桃、闪）；不要塞满队友手牌导致溢出。',
            '给牌前先看队友技能与当前手牌上限：需要手牌/花色/点数、有回合外技能或即将行动的人优先。',
            '一次性大量给牌前先算自己下回合能否行动、是否会被乐/翻面；自己回合结束时也要给下回合留底牌。',
            '队友手牌溢出时，优先把牌给已空手/未行动/能立即转化的队友，避免把牌送进弃牌阶段。',
        ],
        checks: [
            '为关键给牌技能补一条“给牌目标手牌溢出时不应继续给”的断言。',
            '检查 AI 给牌前是否评估自己的存活与防御牌保留。',
        ],
    },
    {
        id: 'card-draw',
        title: '补牌',
        summary: '摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。',
        match: (text) => /摸.{0,4}张|摸牌|观看牌堆顶|获得.{0,4}牌|从牌堆|补牌/.test(text),
        rules: [
            '补牌前先看手牌上限和弃牌阶段：马上要溢出时，优先先用牌或把补牌留到下回合，不要白摸白弃。',
            '纯摸牌技能在缺牌/残局找关键牌时价值最高；优势期不要为了刷牌把手牌打空放弃防御。',
            '涉及牌堆顶时，先看下家摸牌需求与当前判定（乐/兵粮/闪电/八卦）再决定是否改顶。',
            '卖血补牌先确认不会直接被击杀、不会跳过回合；有桃/救援时再吃伤害换收益。',
            '补牌后立即规划用哪张、留哪张，避免摸完随手打光，回合外没有响应牌。',
        ],
        checks: [
            '为“手牌将溢出时是否仍发动补牌”补断言。',
            '检查牌堆顶类技能是否读取下家摸牌/判定信息后再决策。',
        ],
    },
    {
        id: 'direct-damage',
        title: '直伤',
        summary: '技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。',
        match: (text, ctx) => /造成.{0,4}点?伤害|失去.{0,4}点?体力|受到.{0,4}点?伤害/.test(text) || ctx.categories.has('直伤'),
        rules: [
            '优先打残血、无防、关键核心或必须压血线的目标；同时算距离、防具、免疫/减伤与卖血技能。',
            '增伤资源前先确认能命中：对方有闪/无懈/防具且己方无强中时，不要先交【酒】等增伤牌。',
            '目标受伤有收益（觉醒、卖血补牌、反击）时，先清掉收益或留足响应再打；能直接击杀时优先击杀。',
            '技能直伤与属性伤害先看铁索横置传导、防具与免疫；不要把己方核心/需要卖血的队友算进伤害目标。',
            '不要为一次输出耗尽救命牌；残局先保证自己不被反杀。',
        ],
        checks: [
            '检查伤害牌/技能的目标评分是否同时包含命中率、击杀收益与目标受伤收益。',
            '为【酒】等增伤资源补“杀不中或目标受伤有收益时不使用”的断言。',
        ],
    },
    {
        id: 'focus-fire',
        title: '集火',
        summary: '多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。',
        match: (text, ctx) => /【?杀】?|攻击范围|距离|目标/.test(text) || ctx.categories.has('菜刀') || ctx.categories.has('直伤'),
        rules: [
            '按“杀掉/打残谁收益最大”选目标：优先关键核心、低血无防、能配合队友补刀的人，不要平均撒伤害。',
            '先破防御（闪、防具、桃）再补刀；多目标时集中火力先打穿一个，而不是每人打一下。',
            '集火前确认行动顺序：队友是否能跟上补刀、是否会误伤、敌方下回合谁能反打。',
            '目标有卖血/反击/濒死收益时，先拆关键装备或留足响应，再决定是否强杀。',
            '打不到核心时，先压低薄弱目标血线或拆掉改变距离/防御的装备，为下轮集火铺路。',
        ],
        checks: [
            '检查 AI 目标选择是否以综合嘲讽/威胁排序，而不是只看距离最近。',
            '为“多目标时集中同一目标”补一条决策断言。',
        ],
    },
    {
        id: 'retain-defense',
        title: '留牌与防御',
        summary: '回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。',
        match: (text, ctx) => /【闪】|防具|手牌上限|回复|桃|受伤|闪/.test(text) || ctx.categories.has('防御') || ctx.categories.has('回复') || ctx.tags.has('卖血'),
        rules: [
            '回合结束留牌优先保证【闪】、回复与关键响应牌；手牌上限附近不要为了小收益弃掉防御。',
            '低血、3 血无防或被集火时更保守；有桃时也要评估对手是否会先拆桃/压血线。',
            '装备优先保留能改变距离/防御的核心装备；本回合用不完的进攻牌可作弃牌代价。',
            '读对手保留的杀/距离/直伤手段：预计会被打时留闪，预计会被火攻/锦囊时避免留明显废牌。',
            '不要为了卖血收益把自己送进对手斩杀线；能救则先救，不能救再吃收益。',
        ],
        checks: [
            '检查 AI 留牌/弃牌是否在“溢出必弃”之外误弃了桃、闪、无懈。',
            '为低血/被集火场景补“先保命后收益”的断言。',
        ],
    },
    {
        id: 'control-disrupt',
        title: '控制与拆牌',
        summary: '拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。',
        match: (text, ctx) => /弃置|获得.{0,4}手牌|顺手|过河|乐不思蜀|兵粮寸断|翻面|判定/.test(text) || ctx.categories.has('控制'),
        rules: [
            '拆牌/偷牌优先破坏敌方核心装备、手牌里的防御/爆发（桃、闪、关键锦囊）；先看对方手牌数判断可能收益。',
            '延时锦囊贴给下回合收益最高或最怕跳回合的人；贴之前看判定牌、改判技能和下家顺序。',
            '控制目标按“下回合最痛的行动”选，不只按血量；对方有解控/无懈时先算是否会被化解。',
            '自己需要留牌响应时，先算对手可能的反应与反打，不要把全部控制牌一次交完。',
            '拆到关键防具/距离装往往比拆一张未知手牌更稳；不确定时优先拆可见的装备与判定区。',
        ],
        checks: [
            '检查弃牌/拆牌决策是否区分“溢出必弃”与误弃关键牌。',
            '为延时锦囊目标选择补一条“优先恐惧行动/收益最高敌人”的断言。',
        ],
    },
    {
        id: 'card-economy',
        title: '过牌与牌差',
        summary: '过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。',
        match: (text, ctx) => ctx.categories.has('牌差') || /重铸|制衡|交换|弃置.{0,8}(?:摸|获得)/.test(text),
        rules: [
            '过牌前先算净牌差与手牌质量：弃一摸一/弃多摸少只在能换掉废牌或找关键牌时值得。',
            '手牌接近上限或弃牌阶段前不要盲目过牌，先把手牌用出去或换成防御。',
            '重铸/换牌优先处理低价值牌（多余武器、重复杀、废装备），保留闪、桃、无懈与关键牌。',
            '牌差循环讲“每回合稳定收益”；优势期不要为了刷牌放弃出牌和压制。',
            '被乐/翻面/空城时牌差价值下降，先处理行动权与保命。',
        ],
        checks: [
            '检查 AI 是否把“弃一摸一”当成正收益而不看弃掉的牌质量。',
            '为“手牌将溢出时不继续无脑过牌”补断言。',
        ],
    },
    {
        id: 'slash-hit',
        title: '杀与命中',
        summary: '杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。',
        match: (text, ctx) => /【?杀】?|强中|加伤|火杀|雷杀|冰杀|刺杀|酒/.test(text) || ctx.categories.has('菜刀'),
        rules: [
            '出杀前先看距离/攻击范围与目标【闪】/防具/卖血收益；打不到或必被闪时先拆防/换目标。',
            '火杀、雷杀、冰杀、刺杀都属于【杀】族，牌名字数为 1；涉及“视为杀/杀次数”时按同一口径。',
            '能杀中再交【酒】等增伤资源；目标受伤有觉醒/卖血收益时优先不杀或先清收益。',
            '属性杀先看铁索横置与免疫/减伤；多目标时确认队友是否会被传导或误伤。',
            '杀被闪后记录对方防御消耗；下一轮再决定连杀或换薄弱目标。',
        ],
        checks: [
            '检查【激将】/转化杀是否允许任意杀族（含火/雷/冰/刺杀）。',
            '为“能杀中才使用酒”补断言。',
        ],
    },
    {
        id: 'multi-slash',
        title: '多刀与连杀',
        summary: '多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。',
        match: (text, ctx) => ctx.subs?.has('多刀') || ctx.subs?.has('连杀') || /多刀|连杀|额外出杀|多出.{0,4}杀|额外.{0,4}【?杀】?/.test(text),
        rules: [
            '多刀先算总伤害与斩杀线，再分配每一刀；优先打最可能命中的目标，不要第一刀浪费在必闪目标上。',
            '先破防（拆闪/防具/压血）再连杀；有强中/必中手段留给关键目标。',
            '每刀之间根据响应与手牌变化调整目标；目标濒死先确认桃/救援再决定后续刀。',
            '攻击范围/次数有限时先打能反击的核心敌人，不要为了刷牌打队友或空放。',
            '连杀前留足回合外防御，避免打完被反杀。',
        ],
        checks: [
            '为“多刀时集中同一目标/先破闪后连杀”补决策断言。',
            '检查额外出杀是否计入次数/武器/技能限制。',
        ],
    },
    {
        id: 'trick-usage',
        title: '锦囊使用',
        summary: '锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。',
        match: (text, ctx) => /锦囊|顺手|过河|决斗|火攻|南蛮|万箭|无中|桃园|五谷/.test(text) || ctx.tags.has('任意锦囊牌'),
        rules: [
            '顺牵/过河先看距离与目标关键牌/装备；不确定时优先拆可见装备/判定区。',
            '群体锦囊先算队友与敌方受击数、卖血/无懈/免疫，别为了打一人误伤队友。',
            '火攻等需要信息判断的锦囊按双方互不知手牌估算命中；迫切需要伤害时可接受低命中。',
            '决斗/南蛮/万箭先确认对方杀/闪数量与卖血收益；对方空手不代表安全（可能卖血/反击）。',
            '无中/五谷/桃园先算即时收益与对手收益，别在优势期给对手送牌/回血。',
        ],
        checks: [
            '检查群体锦囊是否把施放者本人/队友错误计入敌方或漏算误伤。',
            '为火攻低命中决策补断言（迫切需要伤害时允许使用）。',
        ],
    },
    {
        id: 'equipment-range',
        title: '装备与距离',
        summary: '装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。',
        match: (text, ctx) => /装备|武器|坐骑|防具|攻击范围|距离/.test(text) || ctx.tags.has('拆装备'),
        rules: [
            '武器/坐骑先看能否让关键队友或自己够到集火目标；差 1 距离常常决定能不能出杀。',
            '防具价值高于小牌差：八卦/仁王盾等能抵消多次伤害，优先保留并优先拆敌方的。',
            '有拆装备能力时先拆敌方核心装备（防具/长距离武器/防马），拆手牌收益不确定排后。',
            '自己装备区已满/重复武器时，多余装备可作弃牌代价/转化材料。',
            '坐骑与防御马会改变双方距离；贴兵粮/顺手前先确认距离是否合法。',
        ],
        checks: [
            '检查 AI 装备选择/替换是否只看牌面价值而忽略距离与防御。',
            '为“拆装备优先拆防具/关键距离装”补断言。',
        ],
    },
    {
        id: 'delayed-judge',
        title: '延时锦囊与判定',
        summary: '延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。',
        match: (text, ctx) => /判定|乐不思蜀|兵粮寸断|闪电|八卦/.test(text) || ctx.subs?.has('控制判定'),
        rules: [
            '乐/兵粮贴给下回合行动最痛/最依赖摸牌出牌的敌人；优先给核心而非残血无牌者。',
            '贴之前看判定牌与改判技能：己方有改判时先算能否必中，敌方有改判时先骗/拆。',
            '闪电只在高风险/落后搏命或己方能改判/免疫时放；不要给队友埋雷。',
            '八卦/判定类防具按最坏结果留后路；关键判定前保留改判牌/花色。',
            '判定牌生效后记得触发“获得判定牌”类技能；牌堆顶控制与判定顺序联动。',
        ],
        checks: [
            '为延时锦囊目标排序（核心/行动收益最高）补断言。',
            '检查改判/判定牌获得技能的时机与所有权。',
        ],
    },
    {
        id: 'healing-survival',
        title: '回复与生存',
        summary: '回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。',
        match: (text, ctx) => /回复|回复体力|桃|体力上限|濒死/.test(text) || ctx.categories.has('回复') || ctx.tags.has('3血无防'),
        rules: [
            '桃优先救自己/核心队友，避免把桃用于可救可不救的边缘角色；救人前算后续是否还会被集火。',
            '回复不溢出：体力上限/已满血时不乱用回复牌；手牌上限与体力上限变化先算回合结束。',
            '3 血无防/低血角色优先留闪/防具/桃，不要为了输出打空防御。',
            '濒死时先确认桃/酒/救援顺序与敌方补刀能力；能救则救，不能救就换资源。',
            '劣势时保核心（有回合外价值/牌差核心）优于保自己以外的白板。',
        ],
        checks: [
            '检查 AI 桃/回复目标是否考虑核心与后续攻击，而非只看血量最低。',
            '为“回复溢出/救敌方”等反例补断言。',
        ],
    },
    {
        id: 'hand-management',
        title: '手牌管理与弃牌',
        summary: '手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。',
        match: (text, ctx) => /手牌上限|弃牌阶段|弃置.{0,6}手牌|少弃牌|手牌数/.test(text) || ctx.tags.has('少弃牌') || ctx.tags.has('需牌'),
        rules: [
            '出牌阶段先算当前手牌 - 用牌 - 摸牌 + 回合结束上限，预判会不会溢出。',
            '快溢出时优先用掉低价值牌/装备/多余杀，保留闪、桃、无懈与下回合组合牌。',
            '手牌上限降低/体力下降前先规划弃牌，别把关键牌暴露在弃牌阶段。',
            '需要手牌数的技能（麒麟弓/火攻/连营等）与本回合出牌顺序联动，先算好再用牌。',
            '弃牌阶段只弃“必弃溢出”部分；不要因恐惧弃牌提前打光防御。',
        ],
        checks: [
            '检查弃牌决策是否先扣除必要防御牌再决定溢出去留。',
            '为“溢出时优先弃低价值牌”补断言。',
        ],
    },
    {
        id: 'hurt-gain',
        title: '卖血与受伤收益',
        summary: '卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。',
        match: (text, ctx) => /受到.{0,4}伤害|受到1点伤害|失去.{0,4}体力|受伤/.test(text) || ctx.tags.has('卖血') || ctx.subs?.has('受伤补牌'),
        rules: [
            '卖血前确认自己不会直接进敌方斩杀线；有桃/救援/防具时再吃伤害换收益。',
            '分清“受到伤害”和“失去体力”：失去体力通常不触发受伤收益，也不能用桃硬救（未濒死时）。',
            '敌方有高爆发/多刀时不要主动卖到低血；先清威胁或留足响应。',
            '受伤触发的收益（补牌/给牌/反击）要选在关键回合发动，别为小收益提前打空资源。',
            '目标受伤有收益时反过来也要避免白送：先拆/压血到可击杀再打。',
        ],
        checks: [
            '检查卖血决策是否评估了后续被击杀概率，而非只看技能收益。',
            '为“失去体力不触发受伤类技能”补断言。',
        ],
    },
    {
        id: 'card-conversion',
        title: '转化与虚拟牌',
        summary: '转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。',
        match: (text, ctx) => /视为|当作|转化|重铸|任意基本牌|任意锦囊牌/.test(text) || ctx.tags.has('任意基本牌') || ctx.tags.has('任意锦囊牌') || ctx.tags.has('条件视为【闪】'),
        rules: [
            '转化前核对牌名与牌名字数：火杀/雷杀/冰杀/刺杀都属于【杀】族，牌名字数为 1。',
            '注意花色/点数条件：需要颜色或点数的技能先检查手牌是否有可转化素材，别拆掉关键组合。',
            '转化目标合法性：距离、次数限制、防具/免疫与“每回合限一次”先确认，再出牌。',
            '转化的锦囊/基本牌按实际牌名结算（不是原牌名），注意无懈/响应与卖血触发。',
            '重铸是弃置后摸牌，不视为“使用”或“打出”；别把它当成触发使用牌技能的牌。',
        ],
        checks: [
            '检查转化杀是否统一按杀族/牌名字数 1 处理（激将、仁德等）。',
            '为“转化锦囊按实际牌名选最优目标”补断言（如奇策不可固定顺手牵羊）。',
        ],
    },
    {
        id: 'response-negate',
        title: '响应与无懈',
        summary: '响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。',
        match: (text, ctx) => /无懈|响应|打出|抵消|无效|【闪】|【桃】/.test(text) || ctx.tags.has('条件视为【闪】'),
        rules: [
            '【闪】优先用于保住关键角色/防致命伤害；面对必掉血但可接受的小伤害，可留闪给后续连杀。',
            '无懈优先保护核心收益/关键锦囊（乐/兵粮/顺手/群体锦囊），不要为了无关痛痒的牌交无懈。',
            '响应前先看谁还有后续牌/无懈链：先手无懈可能被反无懈，关键团战要算双方剩余无懈。',
            '桃/救援只在能切实保住核心或避免崩盘时出；敌方濒死一般不出桃（除非有特殊收益）。',
            '响应类技能（视为闪/无懈/杀）注意触发条件与每回合限一次。',
        ],
        checks: [
            '检查无懈目标与响应顺序是否按收益价值而非默认首个目标。',
            '为“是否救敌人/是否交桃”补反例断言。',
        ],
    },
    {
        id: 'team-targeting',
        title: '目标选择与队友协作',
        summary: '目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。',
        match: (text, ctx) => /队友|其他角色|一名角色|目标|所有角色|任意角色/.test(text) || ctx.categories.has('辅助'),
        rules: [
            '先确定当前回合与后续行动顺序：优先配合马上行动的队友，别把关键牌给完就结束回合的队友。',
            '辅助/给牌/回复优先核心队友；不要为了刷技能给敌方送牌或误伤队友。',
            '群体技能/锦囊先数敌我双方受击人数与卖血/免疫收益，确认队友是否在范围内。',
            '选目标按综合嘲讽/威胁排序（主动威胁、防御反弹、血线、关键技能），别只看距离最近。',
            '队友需要卖血/受伤触发时配合压血，但先确认不会进敌方斩杀线。',
        ],
        checks: [
            '检查 AI 目标选择是否以 tauntScore 综合排序为唯一依据。',
            '为“队友/自己是否被算错为目标”补断言（如 AOE 不误伤施放者）。',
        ],
    },
    {
        id: 'action-ordering',
        title: '牌序与动作顺序',
        summary: '牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。',
        match: (text, ctx) => /然后|之后|接着|依次|阶段/.test(text) || ctx.triggers?.has('active'),
        rules: [
            '同一回合先做信息/拆防动作（拆牌、贴控、改判），再打出伤害/连杀；避免先交杀后被闪再拆来不及。',
            '先补牌/过牌/装备，再决定最后一刀/锦囊目标；但先处理会被消耗的回合外资源。',
            '注意技能触发顺序与同时机选择：同一时机多个技能按收益最高次序结算，不按代码顺序硬顶。',
            '响应窗口（无懈/闪/桃）留到最后必要时刻再交，别过早把防御牌打光。',
            '需要手牌数/花色/点数的技能先算好先后顺序，避免中途破环组合。',
        ],
        checks: [
            '检查出牌顺序是否先拆防/补牌再输出；同时机技能按收益排序。',
            '为“先无懈后闪避/先杀后拆”等错误顺序补断言。',
        ],
    },
    {
        id: 'endgame-lethal',
        title: '残局与斩杀',
        summary: '残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。',
        match: (text, ctx) => /造成.{0,4}伤害|受到.{0,4}伤害|【杀】|濒死|死亡|体力上限|桃|残血/.test(text) || ctx.tags.has('收割残血') || ctx.categories.has('直伤') || ctx.categories.has('菜刀'),
        rules: [
            '斩杀前算足伤害（酒/加伤/多刀/直伤）与敌方闪/桃/无懈/卖血，确认能打死再交关键牌。',
            '对方濒死先看桃/救援/复活/免疫，能补刀就补，不要提前庆祝或停手。',
            '残局优先击杀能翻盘的核心/多刀/回复角色；残血无威胁的辅助可以后处理。',
            '优势时稳一手保命/留无懈，不要为了多打伤害把自己送到被反杀线。',
            '自己残血时先看敌方还剩多少直伤/杀，必要时放弃输出留闪/桃。',
        ],
        checks: [
            '检查斩杀线计算是否包含防具/桃/救援/卖血与属性传导。',
            '为“敌方濒死仍需补刀/不误停手”补断言。',
        ],
    },
    {
        id: 'burst-tempo',
        title: '蓄爆与节奏',
        summary: '蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。',
        match: (text, ctx) => /摸.{0,4}张|本回合|出牌阶段|限一次|蓄势|爆发/.test(text) || ctx.tags.has('爆发式牌差') || ctx.tags.has('蓄势牌差'),
        rules: [
            '蓄爆前先确保自身防御与行动权：被乐/翻面/集火时优先保命而非存牌。',
            '关键回合（手牌/装备/敌方残血）集中资源打收益；优势期不盲目刷爆发留空档。',
            '需要蓄牌/弃牌的技能按“本回合能打出多少”规划，别为蓄而蓄导致弃牌阶段溢出。',
            '判断节奏看双方血量/手牌/关键技能可用性：落后可搏命，领先先控场。',
            '爆发后回合外无牌时提前留防御/回应。',
        ],
        checks: [
            '检查 AI 是否只在关键回合使用限定技/爆发资源，而非冷却好就放。',
            '为“蓄爆前先保命/留防御”补断言。',
        ],
    },
    {
        id: 'mode-commander',
        title: '模式与主公技',
        summary: '模式与主公技：4v4 有主公位、主公技生效；统率三军 / 2v2 / 斗地主无主公位、主公技不生效。',
        match: (text, ctx) => ctx.commanderOnly || /主公技|模式|身份|4v4|统率|2v2|斗地主/.test(text),
        rules: [
            '先确认当前模式：4v4 有主公角色且主公技生效；统率三军、2v2、斗地主按无主公位处理，主公技不生效。',
            '无主公位模式不要为“主公技”留牌/选将；按白板技能计算武将强度与操作。',
            '身份局仅作者明确要求时才作为评估/操作口径；默认团队模式不玩身份猜测。',
            '团队模式关注队友配合与集火，不用身份局的内奸/反贼思维留牌。',
            '模式限定的牌堆/规则差异以当前模式配置为准（竞技牌堆/乱斗池等）。',
        ],
        checks: [
            '检查主公技在无主公位模式是否被正确门控为不生效。',
            '为“4v4 主公技生效/其他模式白板”补断言。',
        ],
    },
    {
        id: 'skill-activation',
        title: '技能发动与代价',
        summary: '技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。',
        match: (text, ctx) => /限一次|每回合|每阶段|首次|限定技|弃置|失去.{0,4}体力|翻面|横置/.test(text) || ctx.triggers?.has('active') || ctx.triggers?.has('limited'),
        rules: [
            '主动技先确认发动条件/次数/代价与目标合法性；能改变斩杀线/牌差/关键控制时优先。',
            '限定技/每回合限一次留给能改变胜负或斩杀的关键回合，不要冷却好就交。',
            '有弃置/失去体力/翻面/横置代价时先算机会成本与自身安全，别弃掉本回合关键牌。',
            '触发技要看是否可发动/是否值得发动：能救则先救，不能救再吃收益；锁定技按恒定效果计算。',
            '同时机多技能按收益最高次序结算；技能描述中的“可”与“锁定技”区分是否可选。',
        ],
        checks: [
            '检查技能发动决策是否评估代价与时机，而不是见到按钮就点。',
            '为限定技/限次技能的使用时机补断言。',
        ],
    },
]

/**
 * 只生成“需要作者确认的进阶操作 / 定位疑点”。
 * 简单的通用口径已经内化进规则与 common/ 通用逻辑卡，不再逐条要求作者勾选确认。
 */
function buildAdvancedItems(memberFacts, skills) {
    const items = []
    const seen = new Set()
    const push = (kind, skill, text) => {
        const key = `${kind}|${text}`
        if (seen.has(key)) return
        seen.add(key)
        items.push({ id: `adv-${items.length + 1}`, kind, skill, text, status: 'pending' })
    }
    for (const member of memberFacts) {
        const arch = member.archetype
        const archText = `${arch.category}${arch.sub ? ` / ${arch.sub}` : ''}`
        if (arch.category === '特殊' || arch.category === '未分类') {
            push('定位与运行逻辑', null, `${member.general.name} 的定位是「${archText}」，通用模板无法推断核心循环与首选打法：请说明主要职责、强势回合、最怕的应对。`)
        } else if (/特殊/.test(arch.sub ?? '')) {
            push('定位与运行逻辑', null, `${member.general.name} 的子流派是「${arch.sub}」，通用模板覆盖不足：请说明核心循环与关键操作顺序。`)
        }
        for (const skill of member.skills) {
            if (skill.refs.implRefs === 0) {
                push('运行逻辑', skill.name, `静态扫描未找到「${skill.name}」的实现引用，无法确认其实际运行逻辑：请确认触发/结算要点，或说明它属于通用机制。`)
            }
        }
    }
    const differing = skills.filter((entry) => new Set(entry.variants.flatMap((variant) => variant.descriptions)).size > 1)
    if (differing.length) {
        const names = differing.map((entry) => entry.name).join('、')
        const shapeNames = [...new Set(differing.flatMap((entry) => entry.variants.flatMap((variant) => variant.owners.map((owner) => owner.name))))].join('、')
        push('形态差异', null, `同组形态在「${names}」上的文本/数值不同（涉及 ${shapeNames}）：哪些操作可共用、哪些必须按形态分开？`)
    }
    for (const entry of skills) {
        const descriptions = entry.variants.flatMap((variant) => variant.descriptions).join(' ')
        const types = new Set(entry.variants.map((variant) => variant.type))
        const triggers = new Set(entry.variants.map((variant) => variant.trigger))
        const prompts = []
        const addPrompt = (kind, text) => prompts.push({ kind, text })
        const priority = { '给牌目标': 9, '卖血安全线': 8, '使用时机': 7, '转化优先级': 6, '判定与控顶': 5, '发动时机': 4, '代价取舍': 3, '补牌分配': 2 }
        if (/限定技|每回合限一次|每阶段限|每次限|首次/.test(descriptions)) {
            addPrompt('使用时机', `「${entry.name}」的限次/限定使用时机：什么局面值得交、什么局面应保留？`)
        }
        if (/视为|当作/.test(descriptions)) {
            addPrompt('转化优先级', `「${entry.name}」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？`)
        }
        if (/改判|代替.{0,3}判定|置于牌堆顶|放回牌堆顶/.test(descriptions)) {
            addPrompt('判定与控顶', `「${entry.name}」的判定/控顶策略：什么时候改判或控顶，哪些判定值得交牌？`)
        }
        if (/受到.{0,4}伤害|失去.{0,4}体力/.test(descriptions)) {
            addPrompt('卖血安全线', `「${entry.name}」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？`)
        }
        if (/交给|分配给|交给其他角色/.test(descriptions)) {
            addPrompt('给牌目标', `「${entry.name}」的给牌/分配目标：给谁、给什么、自己至少留几张？`)
        } else if (/摸.{0,4}张|观看牌堆顶/.test(descriptions)) {
            addPrompt('补牌分配', `「${entry.name}」补牌后的资源分配：优先给谁、自己留多少防御？`)
        }
        if (/弃置/.test(descriptions) && !/限定技/.test(descriptions)) {
            addPrompt('代价取舍', `「${entry.name}」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？`)
        }
        if (types.has('active') || triggers.has('active')) {
            addPrompt('发动时机', `「${entry.name}」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？`)
        }
        prompts.sort((a, b) => (priority[b.kind] ?? 0) - (priority[a.kind] ?? 0))
        for (const prompt of prompts.slice(0, 2)) push(prompt.kind, entry.name, prompt.text)
    }
    return items.slice(0, 6)
}

/**
 * 读取卡片中由作者维护的攻略状态（直接存在 generals/*.md 内，不再有独立攻略源文件）：
 * - 「攻略整理（多来源整合）」小节原文：生成时原样保留，不重新渲染、不覆盖；
 * - frontmatter 的 `guideCovers`：攻略已覆盖的进阶确认项（`kind` 或 `kind·技能名`，`*` 清空）。
 */
function readCardGuideState(group) {
    const names = groupFileNames(group.memberIds)
    const mdPath = join(OUT_DIR, names.markdown)
    let section = ''
    let covers = []
    if (existsSync(mdPath)) {
        const md = readFileSync(mdPath, 'utf8')
        const frontmatter = md.match(/^---\r?\n([\s\S]*?)\r?\n---/)
        if (frontmatter) {
            const line = frontmatter[1].match(/^guideCovers:\s*(\[.*\])\s*$/m)
            if (line) {
                try {
                    const parsed = JSON.parse(line[1])
                    if (Array.isArray(parsed)) covers = parsed.filter((item) => typeof item === 'string')
                } catch {
                    // 非法 guideCovers 留空，由 --check 在解析阶段另行报告
                }
            }
        }
        const heading = '## 攻略整理（多来源整合）'
        const start = md.indexOf(heading)
        if (start >= 0) {
            const rest = md.slice(start)
            const next = rest.slice(heading.length).match(/\n## /)
            const raw = next ? rest.slice(0, heading.length + next.index) : rest
            section = raw.replace(/\s+$/, '')
        }
    }
    let bulletCount = 0
    let inTopic = false
    for (const line of section.split(/\r?\n/)) {
        if (line.startsWith('### ')) inTopic = true
        else if (line.startsWith('## ')) inTopic = false
        else if (inTopic && line.startsWith('- ')) bulletCount++
    }
    return { section, covers, bulletCount }
}

function buildGroupFacts(group, factsById, ctx) {
    const memberFacts = group.memberIds.map((id) => factsById.get(id))
    const cardGuide = readCardGuideState(group)
    const skills = groupSkills(memberFacts)
    const ruleMap = new Map()
    for (const member of memberFacts) {
        for (const rule of member.ruleCandidates) {
            const key = `${rule.category}|${rule.skill ?? ''}|${rule.text}`
            if (!ruleMap.has(key)) ruleMap.set(key, { ...rule, appliesTo: [] })
            const entry = ruleMap.get(key)
            if (!entry.appliesTo.includes(member.general.name)) entry.appliesTo.push(member.general.name)
        }
    }
    const ruleCandidates = [...ruleMap.values()]
    const guideCovers = new Set(cardGuide.covers)
    const allAdvancedItems = buildAdvancedItems(memberFacts, skills)
    const advancedItems = guideCovers.has('*')
        ? []
        : allAdvancedItems.filter((item) => !guideCovers.has(item.kind) && !guideCovers.has(`${item.kind}·${item.skill ?? ''}`))
    const reviewQuestions = advancedItems.map((item) => item.text)
    const combinedText = memberFacts.map((member) => [
        member.general.name,
        member.archetype.category,
        member.archetype.sub,
        ...(member.archetype.tags ?? []),
        ...member.skills.map((s) => `${s.name} ${s.description}`),
    ].join(' ')).join(' ')
    const categories = new Set(memberFacts.map((member) => member.archetype.category))
    const subs = new Set(memberFacts.map((member) => member.archetype.sub).filter(Boolean))
    const tags = new Set(memberFacts.flatMap((member) => member.archetype.tags ?? []))
    const triggers = new Set(memberFacts.flatMap((member) => member.skills.map((skill) => skill.trigger)))
    const commanderOnly = memberFacts.some((member) => member.skills.some((skill) => skill.commanderOnly))
    const commonTopicIds = COMMON_TOPICS
        .filter((topic) => topic.match(combinedText, { categories, subs, tags, triggers, commanderOnly }))
        .map((topic) => topic.id)
    const allMembersReviewed = memberFacts.every((member) => member.review.status !== 'auto-draft')
    const review = {
        status: allMembersReviewed ? 'reviewed' : 'auto-draft',
        confirmedRules: [],
        notes: '',
    }
    const core = {
        group: { id: group.id, family: group.family, primaryId: group.primaryId, memberIds: group.memberIds },
        members: memberFacts.map((member) => member.sourceHash),
        skills: skills.map((entry) => ({
            baseId: entry.baseId,
            name: entry.name,
            variants: entry.variants.map((variant) => ({
                id: variant.id,
                name: variant.name,
                type: variant.type,
                trigger: variant.trigger,
                commanderOnly: variant.commanderOnly,
                descriptions: variant.descriptions,
                owners: variant.owners,
                refs: variant.refs,
            })),
        })),
        ruleCandidates,
        reviewQuestions,
        advancedItems,
        commonTopicIds,
        familyGroupIds: (group.familyGroups ?? []).map((item) => item.id),
        review,
    }
    return {
        schema: 3,
        generatedBy: 'client/scripts/gen-general-handbook.mjs',
        sourceHash: sha256(JSON.stringify(core)),
        group: {
            id: group.id,
            name: group.name,
            family: group.family,
            primaryId: group.primaryId,
            memberIds: group.memberIds,
        },
        members: memberFacts,
        skills,
        ruleCandidates,
        advancedItems,
        reviewQuestions,
        commonTopicIds,
        familyGroups: group.familyGroups ?? [],
        reviewScore: Math.max(...memberFacts.map((member) => member.reviewScore)),
        reviewReasons: [...new Set(memberFacts.flatMap((member) => member.reviewReasons))],
        review,
        evidence: {
            authority: 'client/src/engine/generals.ts',
            regeneratedBy: 'cd client && npm run handbook:gen',
        },
    }
}

function renderGroupMarkdown(facts, generatedGroupFiles = new Map(), cardGuide = readCardGuideState(facts.group)) {
    const { group, members, skills, ruleCandidates, advancedItems = [], review, familyGroups } = facts
    const lines = []
    lines.push('---')
    lines.push(`schema: ${facts.schema}`)
    lines.push(`id: ${group.id}`)
    lines.push(`name: ${group.name}`)
    lines.push(`status: ${review.status}`)
    lines.push(`sourceHash: ${facts.sourceHash}`)
    if (cardGuide.covers.length) lines.push(`guideCovers: ${JSON.stringify(cardGuide.covers)}`)
    lines.push('---')
    lines.push('')
    lines.push(`# ${group.name}（${group.id}）`)
    lines.push('')
    if (review.status !== 'auto-draft') {
        lines.push(`> 状态：\`${review.status}\`。同一技能组的武将/变体合并在一张卡内；已合并攻略内容，未确认部分仍为模板推导。`)
        lines.push('')
    }
    lines.push('## 形态详情')
    lines.push('')
    lines.push(`- 技能组：${members.map((member) => `${member.general.name}（${member.general.id}）`).join('、')}`)
    const archetypes = [...new Set(members.map((member) => `${member.archetype.category}${member.archetype.sub ? ` / ${member.archetype.sub}` : ''}`))]
    lines.push(`- 定位：${archetypes.join('；')}`)
    lines.push(`- 合并形态数：${members.length}`)
    lines.push(`- 审校优先级：${facts.reviewScore}${facts.reviewReasons.length ? `（${facts.reviewReasons.join('；')}）` : ''}`)
    lines.push(`- 需作者确认：${advancedItems.length ? `${advancedItems.length} 项进阶操作 / 定位疑点（见下）` : '无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）'}`)
    lines.push(`- 攻略内化：${cardGuide.bulletCount ? `${cardGuide.bulletCount} 条操作逻辑` : '暂无（待批次检索）'}`)
    lines.push(`- 本文件源哈希：\`${facts.sourceHash.slice(0, 12)}\``)
    const siblings = familyGroups.filter((item) => item.id !== group.id)
    if (siblings.length) {
        const text = siblings.map((item) => {
            const file = generatedGroupFiles.get(item.id)
            return file
                ? `[${item.name}（${item.id}）](../generals/${file}.md)`
                : `${item.name}（${item.id}，未生成本类卡）`
        }).join('、')
        lines.push(`- 同族其他技能组（技能组不同，不合并）：${text}`)
    }
    lines.push('')
    const memberArchetype = (member) => `${member.archetype.category}${member.archetype.sub ? ` / ${member.archetype.sub}` : ''}`
    const poolTextOf = (member) => (member.pools.length ? member.pools.map((p) => `\`${p}\``).join('、') : '未入池')
    const variantText = (g) => {
        if (!g.variantPrefix) return '无'
        return `${g.variantPrefix}（${g.baseGeneralName ? `基武将：${g.baseGeneralName}（${g.baseGeneralId}）` : '未找到同名基武将，按独立卡处理'}）`
    }
    if (members.length === 1) {
        const member = members[0]
        const g = member.general
        lines.push(`- 体力/性别/势力：${g.maxHp} / ${g.gender} / ${g.kingdom}`)
        lines.push(`- 将池：${poolTextOf(member)}`)
        lines.push(`- 变体关系：${variantText(g)}`)
        if (member.archetype.tags?.length) lines.push(`- 副标签：${member.archetype.tags.join('、')}`)
        lines.push(`- 技能：${member.skills.map((s) => `${s.name}（\`${s.id}\`）`).join('、')}`)
        lines.push(`- 审校状态：${member.review.status}`)
        if (member.review.confirmedRules?.length) {
            lines.push(`- 作者已确认（本形态）：${member.review.confirmedRules.join('；')}`)
        }
        if (member.review.notes) lines.push(`- 作者注解（本形态）：${member.review.notes}`)
        lines.push('')
    } else {
        lines.push('### 成员一览')
        lines.push('')
        lines.push('| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |')
        lines.push('| --- | --- | --- | --- | --- | --- |')
        for (const member of members) {
            const g = member.general
            lines.push(`| ${g.name}（${g.id}） | ${g.maxHp} / ${g.gender} / ${g.kingdom} | ${poolTextOf(member)} | ${memberArchetype(member)} | ${member.skills.map((s) => s.name).join('、')} | ${member.review.status} |`)
        }
        lines.push('')
        for (const member of members) {
            const g = member.general
            lines.push(`### ${g.name}（${g.id}）`)
            lines.push('')
            lines.push(`- 变体关系：${variantText(g)}`)
            if (member.archetype.tags?.length) lines.push(`- 副标签：${member.archetype.tags.join('、')}`)
            lines.push(`- 技能：${member.skills.map((s) => `${s.name}（\`${s.id}\`）`).join('、')}`)
            if (member.review.confirmedRules?.length) {
                lines.push(`- 作者已确认（本形态）：${member.review.confirmedRules.join('；')}`)
            }
            if (member.review.notes) lines.push(`- 作者注解（本形态）：${member.review.notes}`)
            lines.push('')
        }
    }
    if (advancedItems.length) {
        lines.push('## 需作者确认：进阶操作 / 定位疑点')
        lines.push('')
        for (const item of advancedItems) {
            const owner = item.skill ? ` · ${item.skill}` : ''
            lines.push(`- [ ] **${item.kind}${owner}**：${item.text}`)
        }
        lines.push('')
    }
    lines.push('## 技能组与差异')
    lines.push('')
    for (const entry of skills) {
        lines.push(`### ${entry.name}（${entry.baseId}）`)
        lines.push('')
        for (const variant of entry.variants) {
            const ownerText = variant.owners.map((owner) => `${owner.name}（${owner.id}）`).join('、')
            lines.push(`- ${ownerText} · \`${variant.id}\`（${typeLabel(variant.type)}；${triggerLabel(variant.trigger)}${variant.commanderOnly ? '；主公技' : ''}）`)
            for (const desc of variant.descriptions) lines.push(`  - 权威描述：${desc}`)
            lines.push(`  - 引用：实现 ${variant.refs.implRefs} 处（${refsSummary(variant.refs.implFiles)}）；AI ${variant.refs.aiRefs} 处（${refsSummary(variant.refs.aiFiles)}）；检查 ${variant.refs.checkRefs} 处（${refsSummary(variant.refs.checkFiles)}）；登记：${variant.refs.registered ? '是' : '否'}`)
        }
        const allTexts = [...new Set(entry.variants.flatMap((variant) => variant.descriptions))]
        lines.push(`- 文本一致性：${allTexts.length > 1 ? `存在 ${allTexts.length} 种不同描述` : '一致'}`)
        lines.push('')
    }
    if (cardGuide.section) {
        lines.push(...cardGuide.section.split(/\r?\n/))
        lines.push('')
    }
    if (review.confirmedRules?.length) {
        lines.push('## 作者已确认规则（本技能组）')
        lines.push('')
        for (const rule of review.confirmedRules) lines.push(`- ${rule}`)
        lines.push('')
    }
    if (review.notes) {
        lines.push('## 作者注解（本技能组）')
        lines.push('')
        lines.push(review.notes)
        lines.push('')
    }
    lines.push('## 已内化通用口径（无需逐条确认）')
    lines.push('')
    lines.push('> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。')
    lines.push('')
    for (const rule of ruleCandidates) {
        const scope = rule.appliesTo?.length ? `（${rule.appliesTo.join('、')}）` : ''
        const owner = rule.skill ? ` · ${rule.skill}` : ''
        lines.push(`- **${rule.category}${owner}**${scope}：${rule.text}`)
    }
    lines.push('')
    lines.push('## 重新生成')
    lines.push('')
    lines.push('```bash')
    lines.push('cd client')
    lines.push(`npm run handbook:gen -- --ids=${group.primaryId}`)
    lines.push('```')
    lines.push('')
    return lines.join('\n')
}

function buildCommonFacts(topic, generatedGroupFacts) {
    const related = generatedGroupFacts.filter((facts) => (facts.commonTopicIds ?? []).includes(topic.id))
    const relatedMeta = related.map((facts) => ({
        id: facts.group.id,
        name: facts.group.name,
        file: groupFileStem(facts.group.memberIds),
    }))
    const review = {
        status: 'auto-draft',
        confirmedRules: [],
        notes: '',
    }
    const core = {
        id: topic.id,
        title: topic.title,
        summary: topic.summary,
        rules: topic.rules,
        checks: topic.checks,
        related: relatedMeta,
        review,
    }
    return {
        schema: 3,
        generatedBy: 'client/scripts/gen-general-handbook.mjs',
        sourceHash: sha256(JSON.stringify(core)),
        id: topic.id,
        title: topic.title,
        summary: topic.summary,
        rules: topic.rules,
        checks: topic.checks,
        related: relatedMeta,
        relatedGroupIds: relatedMeta.map((item) => item.id),
        review,
        evidence: {
            authority: '作者确认口径 + 现有 AI/检查实现（待审校）',
            regeneratedBy: 'cd client && npm run handbook:gen',
        },
    }
}

function renderCommonMarkdown(facts) {
    const { id, title, summary, rules, checks, related, review } = facts
    const lines = []
    lines.push('---')
    lines.push(`schema: ${facts.schema}`)
    lines.push(`id: ${id}`)
    lines.push(`title: ${title}`)
    lines.push(`status: ${review.status}`)
    lines.push(`sourceHash: ${facts.sourceHash}`)
    lines.push('---')
    lines.push('')
    lines.push(`# 通用操作逻辑：${title}`)
    lines.push('')
    lines.push(review.status === 'auto-draft'
        ? '> 已内化通用口径：跨武将复用的基础判断直接作为操作逻辑生效，无需逐条确认；具体技能机制仍以对应武将卡与 `generals.ts` 为准，发现例外时再写作者注解覆盖。'
        : `> 状态：\`${review.status}\`。已合并作者注解；具体技能机制仍以对应武将卡与 \`generals.ts\` 为准。`)
    lines.push('')
    lines.push('## 核心口径')
    lines.push('')
    lines.push(summary)
    lines.push('')
    if (review.confirmedRules?.length) {
        lines.push('## 作者已确认规则')
        lines.push('')
        for (const rule of review.confirmedRules) lines.push(`- ${rule}`)
        lines.push('')
    }
    if (review.notes) {
        lines.push('## 作者注解')
        lines.push('')
        lines.push(review.notes)
        lines.push('')
    }
    lines.push('## 已内化通用口径（无需逐条确认）')
    lines.push('')
    for (const rule of rules) lines.push(`- ${rule}`)
    lines.push('')
    lines.push('## 自动断言建议（开发项）')
    lines.push('')
    for (const item of checks) lines.push(`- ${item}`)
    lines.push('')
    lines.push('## 关联的已生成武将卡')
    lines.push('')
    if (related.length) {
        for (const item of related) {
            lines.push(`- [${item.name}（${item.id}）](../generals/${item.file}.md)`)
        }
    } else {
        lines.push('- 本批已生成武将卡中没有直接命中的技能；仍可作为通用检查表。')
    }
    lines.push('')
    lines.push('## 重新生成')
    lines.push('')
    lines.push('```bash')
    lines.push('cd client')
    lines.push('npm run handbook:gen')
    lines.push('```')
    lines.push('')
    return lines.join('\n')
}

function buildCatalog(factsAll, groupOfGeneralId, generatedGroupIds) {
    return factsAll
        .map((facts) => ({
            id: facts.general.id,
            name: facts.general.name,
            groupId: groupOfGeneralId.get(facts.general.id) ?? facts.general.id,
            archetype: `${facts.archetype.category}${facts.archetype.sub ? ` / ${facts.archetype.sub}` : ''}`,
            pools: facts.pools,
            skillCount: facts.skills.length,
            reviewScore: facts.reviewScore,
            reviewReasons: facts.reviewReasons,
            generated: generatedGroupIds.has(groupOfGeneralId.get(facts.general.id) ?? facts.general.id),
        }))
        .sort((a, b) => b.reviewScore - a.reviewScore || a.id.localeCompare(b.id))
}

const SUB_README_FILES = [
    { path: 'generals/README.md', render: renderGeneralsReadme },
    { path: 'data/README.md', render: renderDataReadme },
    { path: 'common/README.md', render: renderCommonReadme },
    { path: 'data/common/README.md', render: renderDataCommonReadme },
]

function renderGeneralsReadme() {
    return [
        '# generals/ — 技能组武将卡（人读，含作者维护攻略）',
        '',
        '本目录由 `client/scripts/gen-general-handbook.mjs` 生成，是唯一的人读武将文档；但每张卡的「攻略整理（多来源整合）」小节与 frontmatter 的 `guideCovers` 由作者直接在本文件内维护，生成时原样保留、不覆盖。攻略不再另存 JSON 源，仓库内也没有 `client/data/handbook-guides/`。',
        '',
        '## 文件用途',
        '',
        '- `<memberId&memberId>.md`：一个技能组一张卡，文件名包含组内全部成员 id（`&` 连接，如 `guojia&guojia_jie.md`），按任意成员 id 都能搜到。同族但技能组不同的武将分开成卡（如 谋郭嘉 `guojia_mou.md`、SP郭嘉 `guojia_sp.md`）。',
        '- 文件清单与路径以 `../manifest.json` 的 `entries[].markdown` 为准；技能组增删/合并后旧文件会被生成器清理。',
        '',
        '## 卡片结构（自上而下）',
        '',
        '- frontmatter：`schema` / `id`（技能组 id）/ `name` / `status` / `sourceHash`；有攻略覆盖确认项时附 `guideCovers: [...]`；',
        '- 形态详情：技能组、定位、合并形态数、审校优先级、需作者确认、攻略内化条数、成员体力/将池/变体关系/技能 id（多形态附「成员一览」表，单形态直接列要点）；',
        '- 需作者确认（仅有进阶操作/定位疑点时出现）：待确认清单，`guideCovers` 命中的条目自动收起；',
        '- 技能组与差异：技能权威描述（`client/src/engine/generals.ts`）、各变体引用计数（实现 / AI / 检查）、文本一致性；',
        '- 攻略整理（多来源整合）：**作者维护区**，初始由多篇攻略按技能/其他要点归并、跨来源去重、省略与权威描述等价的复述而来，保留来源编号与链接；生成器重写其他小节时原样保留该块；',
        '- 已内化通用口径：按流派/技能模板生成的通用基础口径；',
        '- 重新生成：当前技能组的单组重生成命令。',
        '',
        '## 维护攻略（直接改本目录的 md）',
        '',
        '- 改「攻略整理（多来源整合）」小节：保持 `**攻略来源**` 编号列表 + `### 技能/其他要点` 下的 `- 条目` 格式；条目末尾可写 `（来源：[1]）`；同一要点只保留一条，多个来源用 `[1]、[2]` 并列；不要把与上方「权威描述」重复的纯复述再抄一遍。',
        '- 新增攻略来源：在 `**攻略来源**` 追加一行 `- [N] 标题` 并用 Markdown 链接指向原帖 URL，正文用 `（来源：[N]）` 引用。',
        '- 攻略回答了某条进阶确认项时：在 frontmatter 的 `guideCovers` 加入对应的 `kind` 或 `kind·技能名`（`["*"]` 表示全部收起），重新生成后该确认项不再出现。',
        '- 攻略以外的部分（形态详情、技能组与差异、已内化通用口径等）是生成内容，不要手改；改源后重跑生成。',
        '',
        '## 相关文件',
        '',
        '- 对应结构化数据：`../data/<memberId&memberId>.json`（不含攻略正文，避免重复；攻略只在本目录的 md 中）；',
        '- 通用逻辑卡：`../common/<topic>.md`；',
        '- 重新生成：`cd client && npm run handbook:gen -- --all`（或 `-- --ids=<memberId>`）；校验：`npm run handbook:check`。',
        '',
    ].join('\n')
}

function renderDataReadme() {
    return [
        '# data/ — 技能组结构化事实（机读）',
        '',
        '本目录由 `client/scripts/gen-general-handbook.mjs` 生成，与 `../generals/<memberId&memberId>.md` 一一对应（同文件名、不同扩展名），供后续 LLM 整理与断言生成消费；不要手改。',
        '',
        '## 文件用途',
        '',
        '- `<memberId&memberId>.json`：技能组事实。主要字段：',
        '  - `group`：技能组 id / 名称 / 成员 id；',
        '  - `members`：各形态的体力、性别、势力、将池、流派、技能与引用计数、已内化规则候选、待确认项；',
        '  - `skills`：按技能 baseId 汇总的变体、权威描述、归属武将与实现/AI/检查引用；',
        '  - `ruleCandidates`：已内化通用口径；`advancedItems`：待作者确认的进阶操作 / 定位疑点（已按 md 的 `guideCovers` 收起）；',
        '  - `commonTopicIds`：关联的通用逻辑卡主题；`familyGroups`：同族其他技能组；',
        '  - `review`：审校状态、已确认规则、备注；`sourceHash`：与 `../manifest.json` 的 `entries[].sourceHash` 同步。攻略正文只保存在 `../generals/<memberId&memberId>.md`，本目录不重复存 `guides`。',
        '- `common/<topic>.json`：通用逻辑卡的结构化事实，见 `common/README.md`。',
        '',
        '## 校验与重生成',
        '',
        '- `sourceHash` 变化由 `cd client && npm run handbook:check` 报出（已接入 `npm run check`）；',
        '- 改源后重生成：`cd client && npm run handbook:gen -- --all`。',
        '',
    ].join('\n')
}

function renderCommonReadme() {
    return [
        '# common/ — 通用逻辑卡（人读）',
        '',
        '跨武将复用的通用操作逻辑，一个主题一张卡（给牌、补牌、过牌与牌差、直伤、集火、杀与命中、多刀、锦囊、控制、装备、判定、留牌防御、回复生存、手牌管理、卖血、转化、响应、队友协作、牌序、残局、蓄爆、模式、技能发动）。本目录由 `client/scripts/gen-general-handbook.mjs` 生成，不要手改。',
        '',
        '## 文件用途',
        '',
        '- `<topic>.md`：主题卡，含 frontmatter（id/title/status/sourceHash）、核心口径、已内化通用口径、自动断言建议（开发项）、关联的已生成武将卡链接；',
        '- 主题清单与关联数量以 `../manifest.json` 的 `commonDocs` 为准；',
        '- 与 `../generals/` 的分工：通用判断按主题复用，具体技能机制只看 `../generals/<memberId&memberId>.md`（技能文本以 `client/src/engine/generals.ts` 为准）。',
        '',
        '## 相关文件',
        '',
        '- 对应结构化数据：`../data/common/<topic>.json`；',
        '- 目录总览：`../README.md`；重生成：`cd client && npm run handbook:gen`；校验：`npm run handbook:check`。',
        '',
    ].join('\n')
}

function renderDataCommonReadme() {
    return [
        '# data/common/ — 通用逻辑结构化事实（机读）',
        '',
        '本目录由 `client/scripts/gen-general-handbook.mjs` 生成，与 `../../common/<topic>.md` 一一对应（同主题名、不同扩展名），不要手改。',
        '',
        '## 文件用途',
        '',
        '- `<topic>.json`：单个通用逻辑主题的结构化事实：`id` / `title` / `summary` / `rules`（已内化口径）/ `checks`（断言建议）/ `related` 与 `relatedGroupIds`（关联的已生成技能组卡）/ `review` / `sourceHash`；',
        '- 关联规则由各技能组 `commonTopicIds` 汇总而来，`sourceHash` 与 `../../manifest.json` 的 `commonDocs[].sourceHash` 对应。',
        '',
        '## 校验与重生成',
        '',
        '- `cd client && npm run handbook:check`；',
        '- 重生成：`cd client && npm run handbook:gen`。',
        '',
    ].join('\n')
}

function renderReadme(manifest, catalog) {
    const lines = []
    lines.push('# 武将操作手册（自动草稿）')
    lines.push('')
    lines.push('> 本目录由 `client/scripts/gen-general-handbook.mjs` 生成，是「技能组武将卡 + 通用逻辑卡 + 可执行断言」三层手册的机器底稿。同一技能组的武将及变体（如 郭嘉 / 界郭嘉）合并在一张卡内；技能组不同的同族武将（如 谋郭嘉 / SP郭嘉）分开；跨武将复用的给牌、补牌、直伤、集火等写成 `common/` 通用逻辑卡。**简单通用口径已内化，不再逐条要求确认；只有各武将的进阶操作与定位/运行逻辑疑点标记为待作者确认**。自动内容只陈述技能原文、流派、引用证据与已内化口径。')
    lines.push('')
    lines.push('## 当前产物')
    lines.push('')
    lines.push(`- 生成时间：${manifest.generatedAt}`)
    lines.push(`- 武将总数：${manifest.inventory.totalGenerals}`)
    lines.push(`- 乱斗池武将：${manifest.inventory.brawlGenerals}`)
    lines.push(`- 已生成技能组武将卡：${manifest.entries.length}（覆盖 ${manifest.entries.reduce((sum, e) => sum + (e.memberIds?.length ?? 1), 0)} 名武将/形态）`)
    lines.push(`- 已生成通用逻辑卡：${manifest.commonDocs?.length ?? 0}`)
    lines.push(`- 证据口径：\`generals.ts\` 为技能文本权威；流派来自 \`general-archetypes.ts\`；引用为静态 token 扫描，不等同于“规则一定正确”。`)
    lines.push('')
    lines.push('## 生成命令')
    lines.push('')
    lines.push('```bash')
    lines.push('cd client')
    lines.push('npm run handbook:gen                 # 试点批次')
    lines.push('npm run handbook:gen -- --all        # 全部武将')
    lines.push('npm run handbook:gen -- --ids=guojia,liubei  # 按武将 id（会自动补齐同技能组变体）')
    lines.push('npm run handbook:check               # 校验源哈希 / 文件完整性')
    lines.push('```')
    lines.push('')
    const hasMoreThanPilot = manifest.entries.length > PILOT_IDS.length
    lines.push(hasMoreThanPilot
        ? '## 重点/试点条目（全部已生成卡见 `generals/` 与 `catalog.json`）'
        : '## 试点条目')
    lines.push('')
    lines.push('| 技能组 | 成员 | 定位 | 技能 | 审校优先级 | 状态 |')
    lines.push('| --- | --- | --- | --- | --- | --- |')
    const entryById = new Map(manifest.entries.map((e) => [e.id, e]))
    const catalogById = new Map(catalog.map((c) => [c.id, c]))
    const pilotGroupIds = []
    for (const id of PILOT_IDS) {
        const groupId = catalogById.get(id)?.groupId ?? id
        if (entryById.has(groupId) && !pilotGroupIds.includes(groupId)) pilotGroupIds.push(groupId)
    }
    for (const groupId of pilotGroupIds) {
        const e = entryById.get(groupId)
        lines.push(`| [${e.name}](${e.markdown}) | ${(e.memberIds ?? [e.id]).join('、')} | ${e.archetype} | ${e.skillIds.map((s) => `\`${s}\``).join(' ')} | ${e.reviewScore} | ${e.reviewStatus} |`)
    }
    lines.push('')
    const commonDocs = manifest.commonDocs ?? []
    if (commonDocs.length) {
        lines.push(`## 通用逻辑卡（共 ${commonDocs.length} 张）`)
        lines.push('')
        lines.push('| 通用逻辑 | 核心口径 | 关联已生成技能组 | 状态 |')
        lines.push('| --- | --- | --- | --- |')
        for (const doc of commonDocs) {
            lines.push(`| [${doc.title}](common/${doc.id}.md) | ${doc.summary} | ${doc.related?.length ?? 0} | ${doc.reviewStatus} |`)
        }
        lines.push('')
    }
    const pending = catalog.filter((c) => !c.generated).slice(0, 20)
    const queue = pending.length ? pending : catalog.slice(0, 20)
    lines.push(pending.length ? '## 下一步审校队列（未生成条目中优先级最高）' : '## 优先审校队列（全部生成中优先级最高）')
    lines.push('')
    lines.push('| 武将 | 技能组 | 定位 | 优先级 | 原因 |')
    lines.push('| --- | --- | --- | --- | --- |')
    for (const c of queue) {
        lines.push(`| ${c.name}（${c.id}） | ${c.groupId} | ${c.archetype} | ${c.reviewScore} | ${c.reviewReasons.slice(0, 3).join('；')} |`)
    }
    lines.push('')
    lines.push('## 文件结构')
    lines.push('')
    lines.push('- `generals/<memberId&memberId>.md`：同技能组武将及变体合并卡（唯一人读武将文档，也是攻略的唯一存放处），文件名包含组内全部武将 id（如 `guojia&guojia_jie.md`）；攻略已整合进卡片「攻略整理（多来源整合）」小节（按技能/其他要点归并、跨来源去重、省略与权威描述重复的复述），作者可直接在该 md 内维护，生成时保留不覆盖；基础口径已内化，只列需要作者确认的进阶操作/定位疑点；')
    lines.push('- `data/<memberId&memberId>.json`：技能组结构化事实与成员事实，可供后续 LLM / 断言生成消费（攻略正文只存于 `generals/*.md`，本目录不重复存）；')
    lines.push('- `common/<topic>.md` / `data/common/<topic>.json`：跨武将复用的通用逻辑卡（给牌、补牌、过牌与牌差、直伤、集火、杀与命中、多刀、锦囊、控制、装备、判定、留牌防御、回复生存、手牌管理、卖血、转化、响应、队友协作、牌序、残局、蓄爆、模式、技能发动等）；')
    lines.push('- `manifest.json`：生成索引与源哈希（`inventory` / `entries` / `commonDocs`），不含全量目录；')
    lines.push('- `catalog.json`：全部武将的定位、所属技能组、优先级与是否已生成的目录快照（README 的审校队列取自这里）；')
    lines.push('- `generals/README.md`、`data/README.md`、`common/README.md`、`data/common/README.md`：各子目录的结构与文件用途说明（随生成器同步写出）；攻略维护方式见 `generals/README.md`。')
    lines.push('')
    return lines.join('\n')
}

async function main() {
    const source = await loadSourceData()
    const generals = source.GENERALS
    const byId = new Map(generals.map((g) => [g.id, g]))
    const separateBase = new Set(source.SEPARATE_BASE_SKILL_IDS ?? [])

    const poolEntries = [
        ['classic2013', source.CLASSIC_POOL_IDS ?? []],
        ['balance', source.BALANCE_POOL_IDS ?? []],
        ['balance_ext', source.BALANCE_EXT_POOL_IDS ?? []],
        ['brawl', source.BRAWL_POOL_IDS ?? []],
    ]
    const poolsOf = new Map()
    for (const [pool, ids] of poolEntries) {
        for (const id of ids) {
            if (!poolsOf.has(id)) poolsOf.set(id, [])
            poolsOf.get(id).push(pool)
        }
    }
    const archetypes = new Map()
    for (const row of source.GENERAL_ARCHETYPE_LIST ?? []) {
        archetypes.set(row[0], [row[1], row[2] ?? '', row[3] ?? []])
    }
    const { groups } = buildGroups(generals, separateBase)
    const groupOfGeneralId = new Map()
    for (const group of groups) {
        for (const id of group.memberIds) groupOfGeneralId.set(id, group.id)
    }
    const skillOwners = new Map()
    const baseSkillIds = new Set()
    for (const g of generals) {
        for (const s of g.skills ?? []) {
            if (!skillOwners.has(s.id)) skillOwners.set(s.id, [])
            skillOwners.get(s.id).push({ id: g.id, name: g.name })
            baseSkillIds.add(skillBaseId(s.id, separateBase))
        }
    }

    const sourceIndex = buildSourceIndex()
    const ctx = { generals, archetypes, poolsOf, skillOwners, sourceIndex, separateBase, skillRefCache: new Map() }

    // 全部武将都算一份事实，用于 catalog 的审校队列；写入文件只针对选定技能组。
    const factsAll = generals.map((g) => buildFacts(g, ctx))
    const factsById = new Map(factsAll.map((f) => [f.general.id, f]))
    const groupById = new Map(groups.map((group) => [group.id, group]))
    const groupFactsCache = new Map()
    const groupFactsFor = (groupId) => {
        if (!groupFactsCache.has(groupId)) {
            groupFactsCache.set(groupId, buildGroupFacts(groupById.get(groupId), factsById, ctx))
        }
        return groupFactsCache.get(groupId)
    }

    let selectedIds
    if (GENERATE_ALL) selectedIds = generals.map((g) => g.id)
    else if (IDS_ARG) selectedIds = IDS_ARG.split(',').map((x) => x.trim()).filter(Boolean)
    else selectedIds = PILOT_IDS
    for (const id of selectedIds) {
        if (!byId.has(id)) throw new Error(`unknown general id: ${id}`)
    }
    const selectedGroupIds = [...new Set(selectedIds.map((id) => groupOfGeneralId.get(id)))].sort()

    const manifestPath = join(OUT_DIR, 'manifest.json')
    let existingManifest = null
    if (existsSync(manifestPath)) {
        try { existingManifest = JSON.parse(readFileSync(manifestPath, 'utf8')) } catch { existingManifest = null }
    }

    if (CHECK_ONLY) {
        const errors = []
        if (!existingManifest) {
            console.error(`缺少 ${relToClient(manifestPath)}，先运行 npm run handbook:gen`)
            process.exit(1)
        }
        if (existingManifest.schema !== 4) {
            errors.push('manifest 为旧版结构（期望 schema 4：不含 catalog、文件名带全部成员 id）；请运行 npm run handbook:gen 重新生成')
        }
        const currentGroupIds = new Set(groups.map((group) => group.id))
        const entryIds = new Set()
        const entryFacts = []
        for (const entry of existingManifest.entries ?? []) {
            entryIds.add(entry.id)
            if (!currentGroupIds.has(entry.id)) {
                errors.push(`manifest 含已不存在的技能组：${entry.id}`)
                continue
            }
            const facts = groupFactsFor(entry.id)
            entryFacts.push({ entry, facts })
            const names = groupFileNames(facts.group.memberIds)
            if (entry.markdown !== names.markdown) errors.push(`manifest 路径不是最新成员 id 命名：${entry.id}（应为 ${names.markdown}）`)
            if (entry.data !== names.data) errors.push(`manifest 数据路径不是最新成员 id 命名：${entry.id}（应为 ${names.data}）`)
            const jsonPath = join(OUT_DIR, names.data)
            const mdPath = join(OUT_DIR, names.markdown)
            if (!existsSync(jsonPath)) errors.push(`缺少数据文件：${names.data}`)
            if (!existsSync(mdPath)) errors.push(`缺少手册文件：${names.markdown}`)
            if (existsSync(jsonPath)) {
                try {
                    const stored = JSON.parse(readFileSync(jsonPath, 'utf8'))
                    if (stored.sourceHash !== facts.sourceHash) {
                        errors.push(`源已变化，需重新生成：${entry.id}（stored=${String(stored.sourceHash).slice(0, 8)} current=${facts.sourceHash.slice(0, 8)}）`)
                    }
                } catch (err) {
                    errors.push(`数据 JSON 解析失败：${entry.id}：${err.message}`)
                }
            }
            if (existsSync(mdPath)) {
                const md = readFileSync(mdPath, 'utf8')
                if (!md.includes(`sourceHash: ${facts.sourceHash}`)) {
                    errors.push(`手册与当前源不一致：${names.markdown}（建议重新生成）`)
                }
            }
        }
        const pilotGroupIds = [...new Set(PILOT_IDS.map((id) => groupOfGeneralId.get(id) ?? id))]
        for (const id of pilotGroupIds) {
            if (!entryIds.has(id)) errors.push(`试点技能组未生成：${id}`)
        }
        const catalogPath = join(OUT_DIR, 'catalog.json')
        let existingCatalog = null
        if (existsSync(catalogPath)) {
            try { existingCatalog = JSON.parse(readFileSync(catalogPath, 'utf8')) } catch { existingCatalog = null }
        }
        if (!Array.isArray(existingCatalog)) {
            errors.push('缺少或无法解析 catalog.json，请运行 npm run handbook:gen 重新生成')
        } else if (existingCatalog.length !== generals.length) {
            errors.push(`catalog 条目数 ${existingCatalog.length} 与当前 GENERALS ${generals.length} 不一致`)
        }
        const generatedGroupFacts = entryFacts.map((item) => item.facts)
        const currentCommon = new Map(COMMON_TOPICS.map((topic) => [topic.id, buildCommonFacts(topic, generatedGroupFacts)]))
        const storedCommonIds = new Set((existingManifest.commonDocs ?? []).map((doc) => doc.id))
        for (const topic of COMMON_TOPICS) {
            if (!storedCommonIds.has(topic.id)) errors.push(`通用逻辑卡未生成：common/${topic.id}.md`)
        }
        for (const doc of existingManifest.commonDocs ?? []) {
            if (!currentCommon.has(doc.id)) {
                errors.push(`通用逻辑卡 manifest 含已不存在的条目：${doc.id}`)
                continue
            }
            const facts = currentCommon.get(doc.id)
            const jsonPath = join(OUT_DIR, 'data', 'common', `${doc.id}.json`)
            const mdPath = join(OUT_DIR, 'common', `${doc.id}.md`)
            if (!existsSync(jsonPath)) errors.push(`缺少通用逻辑数据文件：data/common/${doc.id}.json`)
            if (!existsSync(mdPath)) errors.push(`缺少通用逻辑卡：common/${doc.id}.md`)
            if (existsSync(jsonPath)) {
                try {
                    const stored = JSON.parse(readFileSync(jsonPath, 'utf8'))
                    if (stored.sourceHash !== facts.sourceHash) {
                        errors.push(`通用逻辑源已变化，需重新生成：${doc.id}`)
                    }
                } catch (err) {
                    errors.push(`通用逻辑数据 JSON 解析失败：${doc.id}：${err.message}`)
                }
            }
            if (existsSync(mdPath)) {
                const md = readFileSync(mdPath, 'utf8')
                if (!md.includes(`sourceHash: ${facts.sourceHash}`)) {
                    errors.push(`通用逻辑卡与当前源不一致：common/${doc.id}.md（建议重新生成）`)
                }
            }
        }
        // 攻略已并入 generals/*.md 由作者直接维护；旧目录与旧攻略源都不应再存在。
        if (existsSync(join(OUT_DIR, 'annotations'))) {
            errors.push('docs/handbook/annotations/ 已废弃：攻略已整合进 docs/handbook/generals/*.md 的「攻略整理（多来源整合）」小节；请删除该目录')
        }
        if (existsSync(join(clientDir, 'data', 'handbook-guides'))) {
            errors.push('client/data/handbook-guides/ 已废弃：攻略已整合进 docs/handbook/generals/*.md，不再单独存攻略源；请删除该目录')
        }
        for (const item of SUB_README_FILES) {
            if (!existsSync(join(OUT_DIR, item.path))) errors.push(`缺少目录说明：${item.path}（运行 npm run handbook:gen 重新生成）`)
        }
        if (errors.length) {
            console.error(`手册校验失败（${errors.length} 项）：`)
            for (const e of errors.slice(0, 30)) console.error(`  - ${e}`)
            if (errors.length > 30) console.error(`  …另有 ${errors.length - 30} 项`)
            process.exit(1)
        }
        console.log(`手册校验通过：${existingManifest.entries.length} 张技能组武将卡、${existingManifest.commonDocs?.length ?? 0} 张通用逻辑卡，catalog ${Array.isArray(existingCatalog) ? existingCatalog.length : 0} 将，源哈希全部最新。`)
        return
    }

    mkdirSync(join(OUT_DIR, 'generals'), { recursive: true })
    mkdirSync(join(OUT_DIR, 'data'), { recursive: true })
    mkdirSync(join(OUT_DIR, 'common'), { recursive: true })
    mkdirSync(join(OUT_DIR, 'data', 'common'), { recursive: true })
    for (const item of SUB_README_FILES) {
        writeFileSync(join(OUT_DIR, item.path), item.render(), 'utf8')
    }
    // 逐技能 md 已取消（改为同技能组武将合并卡 + 通用逻辑卡），清掉旧产物目录。
    rmSync(join(OUT_DIR, 'skills'), { recursive: true, force: true })
    rmSync(join(OUT_DIR, 'data', 'skills'), { recursive: true, force: true })

    const entryMap = new Map(
        existingManifest?.schema === 4
            ? (existingManifest.entries ?? []).filter((e) => groupById.has(e.id)).map((e) => [e.id, e])
            : [],
    )
    const generatedGroupFiles = new Map()
    for (const entry of entryMap.values()) {
        if (Array.isArray(entry.memberIds)) generatedGroupFiles.set(entry.id, groupFileStem(entry.memberIds))
    }
    for (const id of selectedGroupIds) {
        generatedGroupFiles.set(id, groupFileStem(groupById.get(id).memberIds))
    }
    for (const id of selectedGroupIds) {
        const facts = groupFactsFor(id)
        const names = groupFileNames(facts.group.memberIds)
        writeFileSync(join(OUT_DIR, names.data), JSON.stringify(facts, null, 2) + '\n', 'utf8')
        writeFileSync(join(OUT_DIR, names.markdown), renderGroupMarkdown(facts, generatedGroupFiles), 'utf8')
        const archetypesText = [...new Set(facts.members.map((member) => `${member.archetype.category}${member.archetype.sub ? ` / ${member.archetype.sub}` : ''}`))]
        entryMap.set(id, {
            id,
            name: facts.group.name,
            primaryId: facts.group.primaryId,
            family: facts.group.family,
            memberIds: facts.group.memberIds,
            fileStem: names.stem,
            archetype: archetypesText.join('；'),
            pools: [...new Set(facts.members.flatMap((member) => member.pools))],
            skillIds: [...new Set(facts.skills.flatMap((entry) => entry.variants.map((variant) => variant.id)))],
            skillBaseIds: facts.skills.map((entry) => entry.baseId),
            reviewScore: facts.reviewScore,
            reviewReasons: facts.reviewReasons,
            reviewStatus: facts.review.status,
            sourceHash: facts.sourceHash,
            markdown: names.markdown,
            data: names.data,
        })
    }
    const entries = [...entryMap.values()].sort((a, b) => a.id.localeCompare(b.id))
    const expectedMdFiles = new Set(entries.map((entry) => entry.markdown.split('/').pop()))
    expectedMdFiles.add('README.md')
    const expectedDataFiles = new Set(entries.map((entry) => entry.data.split('/').pop()))
    // 清理因合并技能组/改名而失效的旧文件（如 guojia.md、xunyou_jie.md）。
    for (const [dirName, ext, expectedFiles] of [
        ['generals', '.md', expectedMdFiles],
        ['data', '.json', expectedDataFiles],
    ]) {
        const dir = join(OUT_DIR, dirName)
        if (!existsSync(dir)) continue
        for (const file of readdirSync(dir, { withFileTypes: true })) {
            if (!file.isFile() || !file.name.endsWith(ext)) continue
            if (!expectedFiles.has(file.name)) rmSync(join(dir, file.name), { force: true })
        }
    }
    const generatedGroupFacts = entries.map((entry) => groupFactsFor(entry.id))
    const commonDocs = []
    for (const topic of COMMON_TOPICS) {
        const facts = buildCommonFacts(topic, generatedGroupFacts)
        writeFileSync(join(OUT_DIR, 'data', 'common', `${topic.id}.json`), JSON.stringify(facts, null, 2) + '\n', 'utf8')
        writeFileSync(join(OUT_DIR, 'common', `${topic.id}.md`), renderCommonMarkdown(facts), 'utf8')
        commonDocs.push({
            id: topic.id,
            title: topic.title,
            summary: topic.summary,
            related: facts.related,
            reviewStatus: facts.review.status,
            sourceHash: facts.sourceHash,
            markdown: `common/${topic.id}.md`,
            data: `data/common/${topic.id}.json`,
        })
    }
    const generatedIds = new Set(entries.map((entry) => entry.id))
    const catalog = buildCatalog(factsAll, groupOfGeneralId, generatedIds)
    const manifest = {
        schema: 4,
        fileNaming: 'member-ids-v1',
        generatedAt: new Date().toISOString(),
        generator: 'client/scripts/gen-general-handbook.mjs',
        inventory: {
            totalGenerals: generals.length,
            brawlGenerals: (source.BRAWL_POOL_IDS ?? []).length,
            totalSkills: generals.reduce((sum, g) => sum + (g.skills?.length ?? 0), 0),
            uniqueSkillIds: skillOwners.size,
            uniqueSkillBases: baseSkillIds.size,
            totalGroups: groups.length,
            generatedGroups: entries.length,
            generatedCommonDocs: commonDocs.length,
            pilotIds: PILOT_IDS,
        },
        entries,
        commonDocs,
    }
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8')
    writeFileSync(join(OUT_DIR, 'catalog.json'), JSON.stringify(catalog, null, 2) + '\n', 'utf8')
    writeFileSync(join(OUT_DIR, 'README.md'), renderReadme(manifest, catalog), 'utf8')
    const covered = entries.reduce((sum, entry) => sum + (entry.memberIds?.length ?? 1), 0)
    console.log(`已生成 ${entries.length} 张技能组武将卡（覆盖 ${covered} 名武将/形态）与 ${commonDocs.length} 张通用逻辑卡，全部 ${groups.length} 个技能组 / ${generals.length} 将，输出 ${relative(repoRoot, OUT_DIR).replace(/\\/g, '/')}`)
    console.log(`试点：${PILOT_IDS.join(', ')}`)
}

main()