/**
 * 「是否型询问」覆盖常驻检查：文本里写了「选择是否…」的技能，条款表里必须有对应条款。
 *
 * 为什么单列：这类询问的主体不是技能拥有者，而是**别人**做是/否二选一
 * （「令其选择是否交给你一张牌」「依次选择是否重铸」）。它既不是「选择一项：1.2.」
 * 那种枚举，也不是技能拥有者自己的「可选」。最容易出的错是：询问弹出来了，
 * 但「否」这一条路没有后果——玩家点了不交，X 却照算，或者点了不重铸仍然重铸了。
 *
 * 判定：description 含「选择是否」的技能 id，必须在 skill-spec.tsv 有一行
 *   - kind = 选项
 *   - clause 含「选择是否」
 *
 * 基线 `checks/data/skill-yesno-baseline.json` 记录「只验了询问存在、没验否分支后果」的技能。
 * 这类缺口不硬塞低质量条款，只登记并逐条消化。
 *
 *   node scripts/run-engine-checks.mjs checks/repo/_skill-yesno-check.ts
 *   node scripts/run-engine-checks.mjs checks/repo/_skill-yesno-check.ts --write-baseline
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { GENERALS } from '../../src/engine/generals'
import { check, finishChecks } from '../harness'

const BASELINE = join(process.cwd(), 'checks', 'data', 'skill-yesno-baseline.json')
const TSV = join(process.cwd(), 'checks', 'data', 'skill-spec.tsv')
const WRITE_BASELINE = process.argv.includes('--write-baseline')

const yesnoSkills = new Map<string, string>()
for (const general of GENERALS) {
    for (const skill of [...(general.skills ?? []), ...(general.grantedSkills ?? [])]) {
        if ((skill.description ?? '').includes('选择是否')) yesnoSkills.set(skill.id, skill.name)
    }
}

const covered = new Set<string>()
for (const line of readFileSync(TSV, 'utf8').split('\n')) {
    if (!line || line.startsWith('#')) continue
    const c = line.split('\t')
    if (c[2] !== '选项') continue
    if (!(c[3] ?? '').includes('选择是否')) continue
    covered.add(c[0])
}

const missing = [...yesnoSkills.keys()].filter((id) => !covered.has(id)).sort()
const extra = [...covered].filter((id) => !yesnoSkills.has(id)).sort()

let baseline: { note: string; entries: Array<{ key: string; why: string }> } =
    existsSync(BASELINE)
        ? JSON.parse(readFileSync(BASELINE, 'utf8'))
        : { note: '', entries: [] }
if (WRITE_BASELINE) {
    const entries = missing.map((id) => ({
        key: id,
        why: `【${yesnoSkills.get(id)}】目前只验了「询问弹出来」，没验选「否」之后的后果`,
    }))
    writeFileSync(BASELINE, JSON.stringify({
        note: '是否型询问的已知缺口：只验了询问存在、没验否分支后果。只减不增。',
        entries,
    }, null, 2) + '\n')
    console.log(`写出基线：${entries.length} 条`)
    baseline = { note: '', entries }
}

const known = new Set(baseline.entries.map((e) => e.key))
const added = missing.filter((id) => !known.has(id))
const stale = [...known].filter((id) => !missing.includes(id))

check('是否型询问：都登了条款', added.length === 0,
    added.slice(0, 8).map((id) => `${id}（${yesnoSkills.get(id)}）`).join('、'))
check('是否型询问：基线没有过期条目', stale.length === 0, stale.slice(0, 8).join('、'))
check('是否型询问：条款里的技能文本仍在', extra.length === 0,
    extra.slice(0, 8).map((id) => `${id} 的文本已不含「选择是否」`).join('、'))

console.log(`含「选择是否」的技能 ${yesnoSkills.size} 个，已登条款 ${covered.size} 个，基线缺口 ${baseline.entries.length} 个`)
finishChecks('技能是否型询问（令其选择是否的句式必须有条款）')