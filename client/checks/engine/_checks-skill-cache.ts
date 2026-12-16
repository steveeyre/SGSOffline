/**
 * 技能判定缓存的正确性（S5 性能批的守卫）。
 *
 * `generalHasSkill` 原来只有一层「按对象身份」的 WeakMap。推演里每个世界都是深拷贝，
 * 角色对象与技能数组全是新的，缓存永远命中不了——剖面里这条链吃掉 23% 自耗时。
 * 现在加了第二层「按内容」的缓存（武将 id + 三个技能数组内容 + 义绝标记）。
 *
 * 按内容缓存最危险的失败模式是**串味**：两个不同状态的角色被算成同一份答案，
 * 而且错得没有声音（AI 按老技能打，不报错）。所以这里锁四件事：
 *   1. 内容相同的两个对象（推演克隆）拿到同答案；
 *   2. 同一个对象丢掉技能后，下一问立刻反转（缓存要跟着数组变）；
 *   3. 同武将、不同丢失集合的两个对象互不污染；
 *   4. 义绝标记（本回合非锁定技失效）参与 key，不能靠武将 id 混过去。
 */
import { check, finishChecks } from '../harness'
import { generalHasSkill } from '../../src/engine/skill-state'

// 关羽【武圣】：界/竞形态归一后仍认 guanyu_wusheng
const holder = (extra: Record<string, unknown> = {}) => ({
    generalId: 'guanyu',
    lostSkills: [] as string[],
    acquiredSkills: [] as string[],
    tempSkills: [] as string[],
    ...extra,
})



const pair = (fn: () => [boolean, boolean]) => { const [x, y] = fn(); return x && y }

check('同内容的新对象（推演克隆）答案一致', pair(() => [generalHasSkill(holder(), 'guanyu_wusheng'), generalHasSkill(holder(), 'guanyu_wusheng')]))

// 克隆后塞进数组的新副本（引用不同、内容相同）也必须命中同一答案
const a = holder()
const b = { ...a, lostSkills: [...a.lostSkills] }
check('数组是新副本也按内容判定', generalHasSkill(a, 'guanyu_wusheng') && generalHasSkill(b, 'guanyu_wusheng'))

// 同一对象丢掉技能：数组被 push（引用不变、长度变），缓存必须作废
const lost = holder()
const before = generalHasSkill(lost, 'guanyu_wusheng')
lost.lostSkills.push('guanyu_wusheng')
check('同一对象丢技能后立刻反转', before && !generalHasSkill(lost, 'guanyu_wusheng'))

// 同武将、不同丢失集合：内容 key 必须区分开，否则后问的那个会读到前一个的答案
const withSkill = holder()
const withoutSkill = holder({ lostSkills: ['guanyu_wusheng'] })
check('同武将不同丢失集合互不污染',
    generalHasSkill(withSkill, 'guanyu_wusheng') && !generalHasSkill(withoutSkill, 'guanyu_wusheng'))

// 义绝（本回合非锁定技失效）参与 key
const yijue = holder({ yijueNoSkillTurn: 3 })
check('义绝标记参与缓存 key',
    generalHasSkill(holder(), 'guanyu_wusheng') && !generalHasSkill(yijue, 'guanyu_wusheng'))

finishChecks('技能判定缓存：按内容命中且不串味')

