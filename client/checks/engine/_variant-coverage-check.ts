/**
 * 变体（`_jie_` / `_jing_`）必须有独立实现或界面识别点。
 *
 * 背景（F-388）：乱斗池 135 个变体技能里，如果某个变体在结算层（`src/engine` 去掉
 * 武将表 / 元数据表 / AI 技能表）一次都不出现，说明它只是登记了一个新文本，
 * 实际跑的还是基础技能的结算——文本里多出来的那条效果等于不存在。
 *
 * 三种等价情形是允许的，登记在 EQUIVALENT 里：
 * - `lvbu_jing_wushuang`：靠 `hasSkill` 归一，界无双的「两张闪」在基础实现里已经支持；
 * - `daqiao_jie_liuli`：`card-play.ts` 里流离的询问硬编码 `skillId: 'daqiao_liuli'`；
 * - `zhugejin_jie_huanshi`：替换判定牌，与基础只差措辞。
 *
 * 新增变体时如果只改 `generals.ts` 的文本、没动结算层，这条检查会红——
 * 那时要么补实现，要么在上面写清为什么等价，不要直接加进白名单蒙过去。
 *
 * 用法：npm run check -- variant-coverage
 */
import fs from 'node:fs'
import path from 'node:path'
import { check, finishChecks } from '../harness'

/** 这些文件里的命中不算「有实现」：它们只登记 id、给权重或做元数据 */
const META_FILES = new Set([
    'generals.ts',
    'general-meta.ts',
    'general-archetypes.ts',
    'general-tags.ts',
    'local-ai.ts',
])

/** 已知等价（见文件头注释），不是缺实现 */
const EQUIVALENT = new Set([
    'lvbu_jing_wushuang',
    'daqiao_jie_liuli',
    'zhugejin_jie_huanshi',
])

const root = process.cwd()
const generalsSrc = fs.readFileSync(path.resolve(root, 'src/engine/generals.ts'), 'utf8')
const allIds = [...generalsSrc.matchAll(/id:\s*'([^']+)',\s*name:/g)].map((m) => m[1])
const variants = [...new Set(allIds.filter((id) => /_(jie|jing)_/.test(id)))]

const files: string[] = []
;(function walk(dir: string) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name)
        if (e.isDirectory()) walk(p)
        else if (e.name.endsWith('.ts') && !META_FILES.has(e.name)) files.push(p)
    }
})(path.resolve(root, 'src/engine'))

const texts = files.map((p) => fs.readFileSync(p, 'utf8'))

check('变体技能解析成功（武将表结构没变）', variants.length >= 100,
    `只解析到 ${variants.length} 个变体，检查可能失效`)

const zero: string[] = []
for (const id of variants) {
    const generalId = id.replace(/_(jie|jing)_.*$/, '_$1')
    const idHit = texts.some((t) => t.includes(id))
    const gHit = texts.some((t) => t.includes(`'${generalId}'`) || t.includes(`"${generalId}"`))
    if (!idHit && !gHit) zero.push(id)
}

const unexpected = zero.filter((id) => !EQUIVALENT.has(id))
check('变体在结算层都有识别点（或已登记为等价）', unexpected.length === 0,
    `没有实现也没登记等价：${unexpected.join(', ') || '无'}`)

// 反向：白名单里的条目真的还是零识别，别让清单变成垃圾桶
const stale = [...EQUIVALENT].filter((id) => !zero.includes(id))
check('等价清单没有过期项（有实现后要从清单删掉）', stale.length === 0,
    `这些变体已经有识别点了，删掉清单项：${stale.join(', ') || '无'}`)

finishChecks('variant-coverage')
