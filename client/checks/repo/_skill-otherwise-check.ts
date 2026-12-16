/**
 * 「否则分支」覆盖常驻检查：文本里写了「否则」的技能，条款表里必须有对应条款。
 *
 * 为什么单列：「若…则 A，否则 B」里被盯住的几乎总是 A。B 是「条件不成立时该做什么」，
 * 平时没人看，坏了也看不出——
 *   - 该做 B 却什么都不做（精舟把已横置的角色又横置一次，而不是重置）；
 *   - 不该做 A 却顺手做了（天义拼点没赢，杀次数/目标数/无距离照样白送）；
 *   - B 里有两件事只做了一件（惴恐没赢：拿了牌，却没视为使用【杀】）。
 * 这三种错在真人对局里都极难发现，只能靠条款 + 断言锁。
 *
 * 判定：description 含「否则」的技能 id，必须在 skill-spec.tsv 至少有一行 clause 含「否则」。
 * 不限定 kind：这个句式可能落在效果（两支都做事）、数值（X 取哪个值）、条件（B 是不做事）。
 *
 * 基线 `checks/data/skill-otherwise-baseline.json` 记录尚未写该条款的技能。只减不增。
 *
 *   node scripts/run-engine-checks.mjs checks/repo/_skill-otherwise-check.ts
 *   node scripts/run-engine-checks.mjs checks/repo/_skill-otherwise-check.ts --write-baseline
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { GENERALS } from '../../src/engine/generals'
import { check, finishChecks } from '../harness'

const BASELINE = join(process.cwd(), 'checks', 'data', 'skill-otherwise-baseline.json')
const TSV = join(process.cwd(), 'checks', 'data', 'skill-spec.tsv')
const WRITE_BASELINE = process.argv.includes('--write-baseline')

const otherwiseSkills = new Map<string, string>()
for (const general of GENERALS) {
    for (const skill of [...(general.skills ?? []), ...(general.grantedSkills ?? [])]) {
        if ((skill.description ?? '').includes('否则')) otherwiseSkills.set(skill.id, skill.name)
    }
}

const covered = new Set<string>()
for (const line of readFileSync(TSV, 'utf8').split('\n')) {
    if (!line || line.startsWith('#')) continue
    const c = line.split('\t')
    if (!(c[3] ?? '').includes('否则')) continue
    covered.add(c[0])
}

const missing = [...otherwiseSkills.keys()].filter((id) => !covered.has(id)).sort()
const extra = [...covered].filter((id) => !otherwiseSkills.has(id)).sort()

let baseline: { note: string; entries: Array<{ key: string; why: string }> } =
    existsSync(BASELINE)
        ? JSON.parse(readFileSync(BASELINE, 'utf8'))
        : { note: '', entries: [] }
if (WRITE_BASELINE) {
    const entries = missing.map((id) => ({
        key: id,
        why: `【${otherwiseSkills.get(id)}】「否则」那支还没登条款`,
    }))
    writeFileSync(BASELINE, JSON.stringify({
        note: '「否则」分支的已知缺口：文本写了「若…则 A，否则 B」，但条款表里还没有含「否则」的行。只减不增。',
        entries,
    }, null, 2) + '\n')
    console.log(`写出基线：${entries.length} 条`)
    baseline = { note: '', entries }
}

const known = new Set(baseline.entries.map((e) => e.key))
const added = missing.filter((id) => !known.has(id))
const stale = [...known].filter((id) => !missing.includes(id))

check('否则分支：都登了条款', added.length === 0,
    added.slice(0, 8).map((id) => `${id}（${otherwiseSkills.get(id)}）`).join('、'))
check('否则分支：基线没有过期条目', stale.length === 0, stale.slice(0, 8).join('、'))
check('否则分支：条款里的技能文本仍在', extra.length === 0,
    extra.slice(0, 8).map((id) => `${id} 的文本已不含「否则」`).join('、'))

console.log(`含「否则」的技能 ${otherwiseSkills.size} 个，已登条款 ${covered.size} 个，基线缺口 ${baseline.entries.length} 个`)
finishChecks('技能否则分支（若…否则…的句式必须有条款）')