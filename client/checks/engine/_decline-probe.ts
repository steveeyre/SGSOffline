/**
 * 拒绝探针（打印模式）：列出「点了不发动、状态却动了」的技能。
 * 判定逻辑在 `_decline-lib.ts`，常驻检查 `_checks-skills-26.ts` 用同一份。
 *
 * 结论要人看一遍再用：
 *   - 有值 → 另一个值：基本是 bug（如把 action 字符串 decline 当牌名记下）
 *   - 缺失 → 默认值：懒初始化，已过滤
 *   - 抛异常：多半是手工上下文缺字段，真跑时这些字段一定在
 */
import { scanDecline } from './_decline-lib'

const r = scanDecline()
console.log(`扫到 ${r.total} 个 SKILL_ACTIVATE_CONFIRM 注册`)
console.log(`拒绝后状态不变：${r.ok} 个`)
console.log(`\n## 拒绝后仍然改了状态（${r.dirty.length} 个）`)
for (const d of r.dirty) console.log(`${d.id}\t${d.changed.join(' | ')}`)
console.log(`\n## 拒绝路径抛异常（${r.crashed.length} 个）`)
for (const c of r.crashed) console.log(`${c.id}\t${c.message}`)