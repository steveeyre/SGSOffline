/**
 * 背水覆盖常驻检查：文本里写了「背水：」的技能，条款表里必须有对应的「选项」条款。
 *
 * 为什么单独做一片：背水不是独立技能，而是三选一里的**第三个选项**，
 * 它的代价句（失去体力 / 减体力上限 / 获得“燃”）跟主选项完全无关，
 * 最容易出现「文本加了背水、实现只做了两项」这种半截实现——
 * 玩家选了背水，两项都执行了，代价却没扣。这类错在对局里几乎看不出来。
 *
 * 判定：description 含「背水」的技能 id，必须在 skill-spec.tsv 里有一行
 *   - kind = 选项
 *   - clause 含「背水」
 * 条款的逐字性由 _skill-spec-check.ts 负责，这里只管覆盖面。
 *
 * 基线 `checks/data/skill-beishui-baseline.json` 当前为空：7 个背水技能已全覆盖。
 * 新增背水技能而不登条款 → 红。
 *
 *   node scripts/run-engine-checks.mjs checks/repo/_skill-beishui-check.ts
 *   node scripts/run-engine-checks.mjs checks/repo/_skill-beishui-check.ts --write-baseline
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { GENERALS } from '../../src/engine/generals'
import { check, finishChecks } from '../harness'

const BASELINE = join(process.cwd(), 'checks', 'data', 'skill-beishui-baseline.json')
const TSV = join(process.cwd(), 'checks', 'data', 'skill-spec.tsv')
const WRITE_BASELINE = process.argv.includes('--write-baseline')

/** 所有文本里带「背水」的技能 */
const beishuiSkills = new Map<string, string>()
for (const general of GENERALS) {
    for (const skill of [...(general.skills ?? []), ...(general.grantedSkills ?? [])]) {
        if ((skill.description ?? '').includes('背水')) beishuiSkills.set(skill.id, skill.name)
    }
}

/** 条款表里已登记背水的技能 */
const covered = new Set<string>()
for (const line of readFileSync(TSV, 'utf8').split('\n')) {
    if (!line || line.startsWith('#')) continue
    const c = line.split('\t')
    if (c[2] !== '选项') continue
    if (!(c[3] ?? '').includes('背水')) continue
    covered.add(c[0])
}

const missing = [...beishuiSkills.keys()].filter((id) => !covered.has(id)).sort()
const extra = [...covered].filter((id) => !beishuiSkills.has(id)).sort()

let baseline: { note: string; entries: Array<{ key: string; why: string }> } =
    existsSync(BASELINE)
        ? JSON.parse(readFileSync(BASELINE, 'utf8'))
        : { note: '', entries: [] }
if (WRITE_BASELINE) {
    const entries = missing.map((id) => ({ key: id, why: `【${beishuiSkills.get(id)}】有背水但没登条款` }))
    writeFileSync(BASELINE, JSON.stringify({
        note: '背水覆盖的已知缺口：文本写了背水、条款表没登记的技能。只减不增。',
        entries,
    }, null, 2) + '\n')
    console.log(`写出基线：${entries.length} 条`)
    baseline = { note: '', entries }
}

const known = new Set(baseline.entries.map((e) => e.key))
const added = missing.filter((id) => !known.has(id))
const stale = [...known].filter((id) => !missing.includes(id))

check('背水：带背水的技能都登了条款', added.length === 0,
    added.slice(0, 8).map((id) => `${id}（${beishuiSkills.get(id)}）`).join('、'))
check('背水：基线没有过期条目', stale.length === 0, stale.slice(0, 8).join('、'))
check('背水：条款里的背水技能文本仍在', extra.length === 0,
    extra.slice(0, 8).map((id) => `${id} 的文本已不含「背水」`).join('、'))

console.log(`带背水的技能 ${beishuiSkills.size} 个，已登条款 ${covered.size} 个`)
finishChecks('技能背水覆盖（文本写了背水就必须有条款）')