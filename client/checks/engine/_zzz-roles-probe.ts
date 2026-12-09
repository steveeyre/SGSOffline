import { BRAWL_POOL_IDS } from '../../src/engine/generals'
import { GENERAL_ROLES } from '../../src/engine/general-meta'
import { archetypeOf } from '../../src/engine/general-archetypes'
import { getGeneralById } from '../../src/engine/generals'

const roles = GENERAL_ROLES
const missing = BRAWL_POOL_IDS.filter((id) => !roles[id])
console.log(`乱斗池 ${BRAWL_POOL_IDS.length} 人，未登记定位 ${missing.length} 人`)

// 已有条目里「主分类 → 定位组合」的分布，用来给缺登记的人挑默认
const comboOf = new Map<string, Map<string, number>>()
for (const [id, r] of Object.entries(roles)) {
    const a = archetypeOf(id)
    if (!a) continue
    const key = a.category
    if (!comboOf.has(key)) comboOf.set(key, new Map())
    const m = comboOf.get(key)!
    const k = r.join('+')
    m.set(k, (m.get(k) ?? 0) + 1)
}
for (const [cat, m] of comboOf) {
    console.log(`  ${cat}: ${[...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${k}×${n}`).join('  ')}`)
}
console.log('\n未登记名单（id 主分类/副标签）：')
for (const id of missing) {
    const a = archetypeOf(id)
    console.log(`  ${id.padEnd(16)} ${getGeneralById(id)?.name ?? '?'}  ${a ? `${a.category}/${a.sub}` : '无档案'}`)
}
