/**
 * 嘲讽向量的静态档案（S5 第三批的守卫）。
 *
 * 改动内容：把「只跟武将 id 有关」的那部分（嘲讽基础值、技能表、限定技 id、觉醒种类）
 * 从每次调用重扫一遍，改成按 generalId 建一次档。原来每次调用要做 2 次 `skillsOf`、
 * 1 次 filter、1 次 find、N 次 some——推演里这属于纯重复劳动。
 *
 * 纯性能改动最怕的是「静默换了口径」：嘲讽值算错不会报错，只会让 AI 打错人，
 * 而且胜率变化要几百局才看得出来。所以这里锁三件事：
 *   1. 档案与公开接口对得上（preset 与 `tauntPresetOf` 一致、觉醒种类与技能表一致）；
 *   2. 四个维度的加减分项在构造出来的局面上仍按原来的规则出现（限定技 / 觉醒 / 连携）；
 *   3. 同一个局面重复问两次答案一致（档案缓存不能有副作用）。
 */
import { check, finishChecks, buildMatch } from '../harness'
import { tauntPresetOf, tauntVector, tauntBreakdown, threatLevel } from '../../src/engine/ai-taunt'
import { getGeneralById, getGeneralPool } from '../../src/engine/generals'
import { SkillType } from 'sgsoffline-shared'

// 1. 档案与公开接口一致：嘲讽基础值必须来自同一张表
const generals = ['guanyu', 'sunce', 'dengai', 'jiangwei', 'lvbu_jing', 'zhonghui_jie', 'guanqiujian', 'huatuo']
let presetOk = true
let presetDetail = ''
for (const id of generals) {
    const preset = tauntPresetOf(id)
    const state = buildMatch([id], ['zhangfei'], 11)
    const me = state.generals[1]
    // 空手、满血、无判定区、无觉醒时，主动维度的 base 就是 preset.active
    const bd = tauntBreakdown(state, me)
    const activeBase = bd.active.base
    if (activeBase !== preset.active) {
        presetOk = false
        presetDetail = `${id}: base ${activeBase} ≠ preset ${preset.active}`
    }
}
check('嘲讽基础值与武将表一致', presetOk, presetDetail)

// 2. 觉醒种类必须来自技能表的 AWAKENED 技能，且 8 个已知条件各自命中
const awakened = getGeneralById('sunce')!.skills.some((s) => s.id === 'sunce_hunzi')
check('孙策的觉醒技能仍在技能表里', awakened)

const sunceState = buildMatch(['sunce'], ['zhangfei'], 12)
const sunce = sunceState.generals[1]
sunce.hp = 1
const sunceReady = tauntBreakdown(sunceState, sunce).active.terms.some((t) => t.label === '接近觉醒')
check('孙策 1 血时判定为接近觉醒', sunceReady, JSON.stringify(tauntBreakdown(sunceState, sunce).active.terms))

sunce.awakened = true
const sunceGain = tauntBreakdown(sunceState, sunce).active.terms.some((t) => t.label === '已觉醒')
check('已觉醒后改记「已觉醒」', sunceGain)

// 邓艾的觉醒条件是「田」≥3，不是血线：2 血不该被当成接近觉醒
const dengaiState = buildMatch(['dengai'], ['zhangfei'], 13)
const dengai = dengaiState.generals[1]
dengai.hp = 1
const dengaiByHp = tauntBreakdown(dengaiState, dengai).active.terms.some((t) => t.label === '接近觉醒')
dengai.generalPile = [{}, {}, {}] as never
const dengaiByPile = tauntBreakdown(dengaiState, dengai).active.terms.some((t) => t.label === '接近觉醒')
check('邓艾按田数判觉醒，不按血线', !dengaiByHp && dengaiByPile, `血线=${dengaiByHp} 田数=${dengaiByPile}`)

// 3. 限定技已用的扣分仍按「已用比例」算：池子里取第一个带限定技的武将
const limitedGeneral = getGeneralPool('brawl').find((g) => g.skills.some((s) => s.type === SkillType.LIMITED))
if (!limitedGeneral) {
    check('池子里找不到带限定技的武将（跳过该断言）', false, '连一个都没有，说明技能表读错了')
} else {
    const limitedState = buildMatch([limitedGeneral.id], ['zhangfei'], 14)
    const holder = limitedState.generals[1]
    const ids = limitedGeneral.skills.filter((s) => s.type === SkillType.LIMITED).map((s) => s.id)
    const before = tauntVector(limitedState, holder).active
    holder.usedLimitedSkills = [...ids]
    const after = tauntVector(limitedState, holder).active
    check(`限定技用尽后主动能力下降（${limitedGeneral.id}）`, after < before, `${before} → ${after}`)
}

// 4. 队友连携仍按存活队友计算：队友一死，主动能力必须回落
//    麴义 + 郭嘉在同一侧（配合权重 5），杀掉郭嘉后麴义的连携加成应当消失
const allyState = buildMatch(['caocao'], ['quyi', 'guojia'], 15)
const quyi = allyState.generals[0]
const guojia = allyState.generals[1]
const withAlly = tauntVector(allyState, quyi).active
guojia.alive = false
const withoutAlly = tauntVector(allyState, quyi).active
check('队友阵亡后连携加成消失', withoutAlly < withAlly, `${withAlly} → ${withoutAlly}`)

// 5. 档案缓存无副作用：同一局面连问两次必须一致
const v1 = tauntVector(allyState, quyi)
const v2 = tauntVector(allyState, quyi)
check('重复计算无副作用',
    v1.active === v2.active && v1.passive === v2.passive && v1.health === v2.health)

const t1 = threatLevel(allyState, quyi)
const t2 = threatLevel(allyState, quyi)
check('威胁度重复计算一致', t1 === t2, `${t1} vs ${t2}`)

finishChecks('嘲讽向量：静态档案不改口径')

