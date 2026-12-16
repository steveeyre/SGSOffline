/**
 * 六龙骖驾惰性化后的距离正确性（S5 第二批的守卫）。
 *
 * 改动前：每次 `getAttackRange` 都会扫全场装备区与判定区数 K 点，
 * 而绝大多数距离计算跟【六龙骖驾】毫无关系（剖面里 `countLiulongKings` 占 2.3% 自耗时）。
 * 改动后：先看攻守双方有没有人真的戴这件宝物，没有就直接跳过扫描。
 *
 * 惰性化最容易错的地方是**判据写窄**：比如只检查攻击方、或者拿宝物名比错常量，
 * 结果就是"没人戴时正确、有人戴时少算 X"，而且不报错——距离只影响 AI 打不打得到，
 * 不会抛异常。所以这里锁四件事：
 *   1. 无人佩戴时距离与 range 不变（这是绝大多数调用的路径）；
 *   2. 第三方戴了宝物，攻守双方没戴：结果必须**完全**不变（不能因为场上有现成 K 就多算）；
 *   3. 攻击方戴：X 取全场 K 点数，距离减少；
 *   4. 目标戴：距离增加；双方都戴：两笔修正同时出现。
 */
import { EquipmentCardName } from 'sgsoffline-shared'
import { buildMatch, card, check, finishChecks } from '../harness'
import { getAttackRange, type RangeSubject } from '../../src/engine/game-state'

const state = buildMatch(['guanyu', 'zhenji'], ['zhangfei', 'sunquan'], 41)
const all = state.generals as unknown as RangeSubject[]
const me = all[2]      // 关羽（座位 2）
const foe = all[0]     // 张飞（座位 0），四人对面，基础距离 2
const other = all[1]   // 孙权（座位 1），第三方

const treasure = card('k-treasure', EquipmentCardName.LIULONG_CANJIA, 'spade', 5, undefined, { equipSlot: 'treasure' })
const kWeapon = card('k-weapon', EquipmentCardName.QINGGANG_SWORD, 'heart', 13, undefined, { equipSlot: 'weapon' })
const kJudge = card('k-judge', 'slash', 'club', 13)

const rangeOf = () => getAttackRange(me, foe, all)

// 1. 干净盘面：距离 2、攻击范围 1、够不着
const clean = rangeOf()
check('无人佩戴：距离按座位算',
    clean.distance === 2 && clean.range === 1 && !clean.inRange,
    `${JSON.stringify(clean)}`)

// 2. 场上有 K 点牌（在第三方身上），但攻守都没戴六龙：结果必须与干净盘面一致
other.equip = { ...other.equip, weapon: kWeapon }
const bystander = rangeOf()
check('第三方戴 K 点装备不改变攻守距离',
    bystander.distance === clean.distance && bystander.range === clean.range
    && !bystander.modifiers.some((m) => m.label.includes('六龙')),
    `${JSON.stringify(bystander.modifiers)}`)

// 3. 攻击方戴上六龙：X = 场上 K 点数（武器 1 张）→ 距离 1
me.equip = { ...me.equip, treasure }
const attackerOn = rangeOf()
check('攻击方戴六龙：按全场 K 点数缩短距离',
    attackerOn.distance === 1 && attackerOn.inRange
    && attackerOn.modifiers.some((m) => m.label === '六龙骖驾'),
    `${JSON.stringify(attackerOn)}`)

// 4. 判定区里的 K 也算「场上的牌」：再加一张，X = 2
Object.assign(foe as object, { judgeZone: [kJudge] })
const withJudge = rangeOf()
check('判定区的 K 点牌计入 X',
    withJudge.distance === 0 && withJudge.inRange,
    `${JSON.stringify(withJudge)}`)

// 5. 目标也戴上：一减一加同时生效
foe.equip = { ...foe.equip, treasure }
const bothOn = rangeOf()
check('双方都戴：两笔修正同时出现',
    bothOn.modifiers.some((m) => m.label === '六龙骖驾')
    && bothOn.modifiers.some((m) => m.label === '目标六龙骖驾'),
    `${JSON.stringify(bothOn.modifiers)}`)

// 6. 惰性化不能有副作用：同一盘面连算两次必须一笔不差
const again = rangeOf()
check('重复计算无副作用',
    again.distance === bothOn.distance && again.range === bothOn.range
    && again.modifiers.length === bothOn.modifiers.length)

finishChecks('六龙骖驾：惰性扫描后距离口径不变')


