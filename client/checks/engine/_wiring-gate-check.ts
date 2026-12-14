/**
 * 接线门禁：把「主动技有没有接上」从人肉记忆变成可机械复核的账本。
 *
 * 背景（roadmap P1）：强度唯一的确定性来源是逐将技能接线，但 `npm run check` 原本一个字都不管
 * 这件事——新武将进池、技能写进 `generals.ts`、`SKILL_SCORE` 补一行权重，全部绿；只有 probe:general
 * 跑出来才发现「一次都不发动」。而探针全池 2 局约 20 分钟，进不了 CI。
 *
 * 所以把探针结论固化成 `ai-wiring-baseline.ts`，让检查只读数据、不跑对局，守四条：
 *  1. 乱斗池每名武将都在基线里 —— 新武将进池不跑探针会红（这是最常见的漏接线形态）；
 *  2. 基线里的武将仍在乱斗池 —— 池子改了要同步，否则表与代码脱节；
 *  3. 池内主动技总数与基线一致 —— 给老武将加一个主动技同样逼着重跑；
 *  4. 分诊表只允许登记过的几类原因，且键必须指向池内真实存在的主动技 —— `TODO`、死键都会红。
 *
 * 它证明不了「现在还是好的」（探针才能），但能保证「没跑过探针的接线缺口不会混进主干」。
 */
import { SkillType } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, GENERALS } from '../../src/engine/generals'
import { check, finishChecks } from '../harness'
import { POOL_ACTIVE_SKILLS, PROBED_GENERALS, ZERO_TRIGGER, ZERO_TRIGGER_TRIAGE } from './ai-wiring-baseline'

const pool = new Set(BRAWL_POOL_IDS)
const probed = new Set(PROBED_GENERALS)

const uncovered = [...pool].filter((id) => !probed.has(id)).sort()
check('乱斗池武将都跑过覆盖探针', uncovered.length === 0,
    `${uncovered.length} 名未登记：${uncovered.slice(0, 8).join(',')} → 跑 probe:general 后更新 ai-wiring-baseline.ts`)

const stale = [...probed].filter((id) => !pool.has(id)).sort()
check('基线里的武将仍在乱斗池里', stale.length === 0,
    `${stale.length} 名已不在池内：${stale.slice(0, 8).join(',')}`)

// 与探针同口径：只看武将定义里的 skills（探针不追踪 grantedSkills，两边必须一致才不会误报）
const poolSkills = new Map<string, { type: string; id: string }>()
let activeCount = 0
for (const g of GENERALS) {
    if (!pool.has(g.id)) continue
    for (const s of g.skills ?? []) {
        poolSkills.set(s.id, { type: String(s.type), id: s.id })
        if (s.type === SkillType.ACTIVE) activeCount++
    }
}
check('池内主动技数量与基线一致（新增主动技要重跑探针）', activeCount === POOL_ACTIVE_SKILLS,
    `现在 ${activeCount}，基线 ${POOL_ACTIVE_SKILLS}`)

const ALLOWED = ['未接入', '阶段询问型', '已接线（通用报价）', '低频']
const badReason = Object.entries(ZERO_TRIGGER_TRIAGE)
    .filter(([, reason]) => !ALLOWED.some((prefix) => reason.startsWith(prefix)) || reason.includes('TODO'))
    .map(([id, reason]) => `${id}=${reason}`)
check('零触发分诊只写登记过的那几类原因、不留 TODO', badReason.length === 0, badReason.join(' | '))

const triaged = new Set(Object.keys(ZERO_TRIGGER_TRIAGE))
const untriaged = ZERO_TRIGGER.filter((id) => !triaged.has(id))
check('探针报出的零触发技能都有分诊条目', untriaged.length === 0,
    `${untriaged.join(', ')} → 补 ZERO_TRIGGER_TRIAGE，写清是未接入还是低频`)

const observed = new Set(ZERO_TRIGGER)
const phantom = [...triaged].filter((id) => !observed.has(id))
check('分诊表没有探针未报过的条目（接线修完要删）', phantom.length === 0,
    `${phantom.join(', ')} → 探针已不报零触发，把这条删掉`)

const deadKeys = Object.keys(ZERO_TRIGGER_TRIAGE)
    .filter((id) => poolSkills.get(id)?.type !== String(SkillType.ACTIVE))
check('分诊表的键都是池内主动技', deadKeys.length === 0, deadKeys.join(', '))

finishChecks('接线门禁')
