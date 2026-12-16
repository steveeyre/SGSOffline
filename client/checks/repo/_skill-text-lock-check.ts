/**
 * P4 文本锁：`generals.ts` 的技能文本/技能名一变，`skill-text-baseline.json` 就对不上。
 *
 * 目的不是禁止改文本，而是让「改描述」必须经过一次显式同步：
 *  1. 改完 `generals.ts` 后先同步 `checks/data/skill-spec.tsv` 的条款（clause 逐字片段、expect、state/assert），
 *     并补/改对应断言；
 *  2. 再运行本片只接受这批技能：
 *     `node scripts/run-engine-checks.mjs checks/repo/_skill-text-lock-check.ts --accept=<id1,id2>`
 *
 * 默认模式（`npm run check` 会跑）只读比对，不改文件：
 *  - 描述/名称哈希变了 ⇒ 红（提示先同步条款表再做 --accept）
 *  - 新增技能尚未进基线 ⇒ 红（提示 --accept 或先补条款）
 *  - 基线里有但 generals.ts 已删 ⇒ 红（提示从基线移除）
 */
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { GENERALS } from '../../src/engine/generals'
import { check, finishChecks } from '../harness'

const BASELINE = join(process.cwd(), 'checks', 'data', 'skill-text-baseline.json')
const argv = process.argv.slice(2)
const writeAll = argv.includes('--write-baseline')
const acceptArg = argv.find((a) => a.startsWith('--accept='))?.slice('--accept='.length)
const acceptIds = acceptArg ? [...new Set(acceptArg.split(',').map((s) => s.trim()).filter(Boolean))] : undefined

const normDescription = (s: unknown): string => String(s ?? '').replace(/\s+/g, ' ').trim()
const hashOf = (name: string, texts: string[]): string => createHash('sha256')
    .update(`${name}\u0000${[...new Set(texts)].sort().join('\u0001')}`)
    .digest('hex')
    .slice(0, 20)

interface SkillInfo { name: string; texts: string[] }
const current = new Map<string, SkillInfo>()
for (const g of GENERALS) {
    for (const s of [...(g.skills ?? []), ...((g as { grantedSkills?: unknown[] }).grantedSkills ?? [])]) {
        const skill = s as { id?: string; name?: string; description?: string }
        if (!skill.id) continue
        const text = normDescription(skill.description)
        const hit = current.get(skill.id)
        if (hit) {
            if (skill.name && !hit.name) hit.name = skill.name
            if (!hit.texts.includes(text)) hit.texts.push(text)
        } else {
            current.set(skill.id, { name: String(skill.name ?? ''), texts: [text] })
        }
    }
}
const currentHashes = new Map<string, string>()
for (const [id, info] of current) currentHashes.set(id, hashOf(info.name, info.texts))

const sortedMap = (m: Map<string, string>): Record<string, string> => {
    const out: Record<string, string> = {}
    for (const id of [...m.keys()].sort()) out[id] = m.get(id)!
    return out
}
const writeBaseline = (hashes: Map<string, string>): void => {
    writeFileSync(BASELINE, `${JSON.stringify({
        note: 'generals.ts 技能名 + 去重排序后的描述文本的哈希锁。改描述/技能名后先同步 skill-spec.tsv 条款与断言，'
            + '再运行 node scripts/run-engine-checks.mjs checks/repo/_skill-text-lock-check.ts --accept=<ids> 更新。',
        algorithm: 'sha256(name + \\u0000 + sorted(unique(normalized description))) 前 20 位',
        skills: sortedMap(hashes),
    }, null, 1)}\n`, 'utf8')
}

if (writeAll) {
    writeBaseline(currentHashes)
    console.log(`技能文本基线已写出：${BASELINE}（${currentHashes.size} 个技能）`)
    finishChecks('技能文本锁（写出模式）')
}

interface TextBaseline { skills?: Record<string, string> }
let baseline: TextBaseline = {}
let baselineOk = true
try {
    baseline = JSON.parse(readFileSync(BASELINE, 'utf8')) as TextBaseline
    baselineOk = !!baseline.skills && typeof baseline.skills === 'object'
} catch {
    baselineOk = false
}
check('技能文本基线可读', baselineOk,
    `${BASELINE} 缺失或损坏 → 跑 node scripts/run-engine-checks.mjs checks/repo/_skill-text-lock-check.ts --write-baseline`)

const baseHashes = new Map<string, string>()
if (baselineOk) {
    for (const [id, hash] of Object.entries(baseline.skills!)) baseHashes.set(id, String(hash))
}

if (acceptIds) {
    if (acceptIds.length === 0) {
        check('--accept 至少给出一个 skill_id', false, '例：--accept=xunyou_zu_daojie,zhangliao_shen_duorui')
    }
    const unknown = acceptIds.filter((id) => !currentHashes.has(id))
    check('--accept 的技能 id 都存在于 generals.ts', unknown.length === 0, unknown.join('、'))
    if (baselineOk && unknown.length === 0) {
        const next = new Map(baseHashes)
        for (const id of acceptIds) next.set(id, currentHashes.get(id)!)
        writeBaseline(next)
        console.log(`已接受技能文本变更：${acceptIds.join('、')}（${BASELINE}）`)
    }
    finishChecks('技能文本锁（接受变更模式）')
}

if (baselineOk) {
    const changed: string[] = []
    const added: string[] = []
    const removed: string[] = []
    for (const [id, hash] of currentHashes) {
        const old = baseHashes.get(id)
        if (old === undefined) added.push(id)
        else if (old !== hash) changed.push(id)
    }
    for (const id of baseHashes.keys()) {
        if (!currentHashes.has(id)) removed.push(id)
    }
    changed.sort(); added.sort(); removed.sort()
    const labelOf = (id: string): string => `${id}【${current.get(id)?.name ?? '?'}】`
    check('技能描述/名称未发生未同步的变更（改了文本必须同步条款表）',
        changed.length === 0,
        `${changed.slice(0, 8).map(labelOf).join('、')}${changed.length > 8 ? ` 等 ${changed.length} 个` : ''}`
        + ' → 先更新 skill-spec.tsv 条款与断言，再运行本片 --accept=' + changed.slice(0, 8).join(','))
    check('新增技能已登记文本基线',
        added.length === 0,
        `${added.slice(0, 8).map(labelOf).join('、')}${added.length > 8 ? ` 等 ${added.length} 个` : ''}`
        + ' → 补条款行后运行本片 --accept=' + added.slice(0, 8).join(','))
    check('文本基线没有已删除技能的残留 id',
        removed.length === 0,
        `${removed.slice(0, 8).join('、')}${removed.length > 8 ? ` 等 ${removed.length} 个` : ''} → 用 --write-baseline 重写`)
    console.log(`技能文本锁：${currentHashes.size} 个技能；变更 ${changed.length} / 新增 ${added.length} / 残留 ${removed.length}`)
}

finishChecks('技能文本锁')