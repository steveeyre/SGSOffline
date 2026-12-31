/**
 * AI 策略增强 AF：星卜（谯周）目标口径按红牌数分流。
 *
 * 技能文本（generals.ts `qiaozhou_xingbu`）：亮出牌堆顶三张牌，选一名其他角色按红色牌数执行：
 *  - 为 3：摸牌阶段多摸两张、出牌阶段【杀】次数上限 +1（增益）→ 队友；
 *  - 为 2：出牌阶段【杀】次数上限 -1、跳过弃牌阶段（负面）→ 敌人；
 *  - 不大于 1：准备阶段弃置一张手牌（负面）→ 敌人。
 *
 * 旧实现把 'two' 与增益的 'three' 一起走队友池，属口径错误。现改为：
 *  'three' 选队友（手牌厚者优先）；'two' 选敌人（威胁分 + 依赖【杀】输出程度排序）；
 *  'low' 选敌人（手牌厚者优先）。无对应阵营候选时按既有兜底落到存活候选，候选为空才 decline。
 *
 * 归属源码：client/src/engine/ai-respond-targets.ts（respondChooseTarget / qiaozhou_xingbu_target）
 */
import { BasicCardName, CardSuit } from 'sgsoffline-shared'
import { buildMatch as build, card, check, finishChecks } from '../harness'
import { respondChooseTarget } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'

const prep = (seed: number) => {
    // 0/1/2 冷方（AI 方，队友），3/4/5 暖方（敌人）；actor 固定 0 号谯周
    const s = build(['zhangfei', 'sunquan', 'caocao'], ['qiaozhou', 'guojia', 'huatuo'], seed)
    s.activeGeneralIndex = 0
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = [] }
    return s
}

const slash = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, 7)
const peach = (id: string) => card(id, BasicCardName.PEACH, CardSuit.HEART, 3)
const dodge = (id: string) => card(id, BasicCardName.DODGE, CardSuit.CLUB, 4)

const ALLIES = [1, 2]
const FOES = [3, 4, 5]

const pick = (s: any, mode: 'three' | 'two' | 'low', candidates: number[]): any => {
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID,
        { skillId: 'qiaozhou_xingbu_target', qiaozhou_xingbu_mode: mode, candidateIndices: candidates } as any,
        0, payload)
    return payload
}

console.log('[策略增强 AF：星卜目标分流]')

{
    // ① 'three'（增益）选队友：敌人手牌更厚，仍落到队友；队友里挑手牌多的 1 号。
    const s = prep(9801)
    s.generals[1].hand = [peach('af-t3-a1'), peach('af-t3-a2')]
    s.generals[2].hand = []
    s.generals[3].hand = [slash('af-t3-f1'), slash('af-t3-f2'), slash('af-t3-f3'), peach('af-t3-f4')]
    const p = pick(s, 'three', [1, 2, 3, 4, 5])
    check('星卜 three：增益给队友，不选手牌更厚的敌人',
        ALLIES.includes(p.targetIndex) && p.action !== 'decline', JSON.stringify(p))
    check('星卜 three：队友里优先手牌厚者（1 号）', p.targetIndex === 1, JSON.stringify(p))
}

{
    // ② 'two'（杀上限-1、跳弃牌）选敌人：队友手牌更厚，不得把负面效果塞给队友。
    const s = prep(9802)
    s.generals[1].hand = [peach('af-t2-a1'), peach('af-t2-a2'), peach('af-t2-a3')]
    s.generals[2].hand = [peach('af-t2-a4')]
    s.generals[3].hand = [slash('af-t2-f1'), slash('af-t2-f2')]
    s.generals[4].hand = [dodge('af-t2-f3'), peach('af-t2-f4')]
    const p = pick(s, 'two', [1, 2, 3, 4, 5])
    check('星卜 two：负面效果给敌人，不选手牌厚的队友',
        FOES.includes(p.targetIndex) && p.action !== 'decline', JSON.stringify(p))
}

{
    // ③ 'two' 排序：残血的菜刀敌人（威胁分高）优先于满血持防御牌的敌人。
    const s = prep(9803)
    s.generals[3].hp = 1
    s.generals[3].hand = [slash('af-t2-s31'), slash('af-t2-s32')]
    s.generals[4].hand = [dodge('af-t2-d41'), peach('af-t2-p41')]
    const p = pick(s, 'two', [3, 4])
    check('星卜 two：残血菜刀敌人威胁更高，优先被挂上负面效果', p.targetIndex === 3, JSON.stringify(p))
}

{
    // ④ 'low'（准备阶段弃一张手牌）选敌人：队友手牌更多，仍落到敌人。
    const s = prep(9804)
    s.generals[1].hand = [peach('af-tl-a1'), peach('af-tl-a2'), peach('af-tl-a3')]
    s.generals[2].hand = []
    s.generals[4].hand = [peach('af-tl-f1'), peach('af-tl-f2')]
    const p = pick(s, 'low', [1, 2, 3, 4, 5])
    check('星卜 low：弃牌负面给敌人', FOES.includes(p.targetIndex) && p.action !== 'decline', JSON.stringify(p))
}

{
    // ⑤ 'low' 排序：敌人里挑手牌厚的削其手牌（4 号三张 > 3 号一张）。
    const s = prep(9805)
    s.generals[3].hand = [peach('af-tl-f3')]
    s.generals[4].hand = [peach('af-tl-f41'), peach('af-tl-f42'), peach('af-tl-f43')]
    const p = pick(s, 'low', [3, 4])
    check('星卜 low：敌人里优先手牌厚者（4 号）', p.targetIndex === 4, JSON.stringify(p))
}

{
    // ⑥ 兜底：敌人全灭时 'two' / 'low' 不硬放弃，落到存活队友；候选为空才 decline。
    const s = prep(9806)
    s.generals[3].alive = false
    s.generals[4].alive = false
    s.generals[5].alive = false
    const p = pick(s, 'two', [1, 2])
    check('星卜 two：无敌人时兜底到存活候选，不 decline',
        ALLIES.includes(p.targetIndex) && p.action !== 'decline', JSON.stringify(p))
    const pLow = pick(s, 'low', [1, 2])
    check('星卜 low：无敌人时同样兜底到存活候选',
        ALLIES.includes(pLow.targetIndex) && pLow.action !== 'decline', JSON.stringify(pLow))

    const empty = prep(9807)
    const pEmpty = pick(empty, 'two', [])
    check('星卜：候选为空时 decline，不硬造目标', pEmpty.action === 'decline', JSON.stringify(pEmpty))
}

{
    // ⑦ 过滤回归：已阵亡角色不进候选池（即使在 candidateIndices 里）。
    const s = prep(9808)
    s.generals[3].alive = false
    s.generals[4].hand = [peach('af-f-f41'), peach('af-f-f42')]
    const p = pick(s, 'low', [3, 4])
    check('星卜 low：阵亡敌人被过滤，落到存活的 4 号', p.targetIndex === 4, JSON.stringify(p))
}

finishChecks('AI 策略增强 AF')
