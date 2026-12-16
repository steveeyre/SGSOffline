/**
 * 引擎档的总闸门：「出牌阶段限 N 次」按**出牌阶段实例**计数，不按回合计数。
 *
 * 背景（L4）：条款表里「出牌阶段限 N 次」类技能有 120 多个，它们不写技能自有字段，
 * 全部交给 `skill-use.ts` 的文本档 + `skill-limit.ts` 的 `skillUsesByPhase` 裁决。
 * 逐个写条款断言不现实，所以这些条款改为 `state=engine`，由本文件这一条断言兜住机制本身：
 *   - 计数桶的键带 `actionPhaseSerial`（殿军 / 贵相 / 观微会在同一回合再造一个出牌阶段）；
 *   - 换一个出牌阶段就是新桶，上一个阶段的计数不会被继承，也不会被清掉。
 *
 * 这条断言一旦红，所有 engine 档条款同时失去依据 —— 所以它只该有这一处，不能再复制。
 */
import { BasicCardName, CardCategory, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { currentPhaseKey, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { skillBaseId } from '../../src/engine/generals'
import { noteSkillUseInPhase, skillUsesInPhase } from '../../src/engine/skill-limit'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

/** 文本档的桶键用 skillBaseId 归一（界渐营记在 `jushou_jianying` 上） */
const JY_ID = skillBaseId('jushou_jie_jianying')

console.log('[引擎：出牌阶段限次按阶段实例分桶]')
{
    const s = build(['jushou_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const js = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 3
    s.actionPhaseSerial = 1
    const k1 = currentPhaseKey(s)
    noteSkillUseInPhase(js, k1, JY_ID)
    check('引擎：计数落在当前出牌阶段的桶里',
        skillUsesInPhase(js, k1, JY_ID) === 1, k1)
    check('引擎：桶键带上出牌阶段序号', k1.endsWith(':1'), k1)

    s.actionPhaseSerial = 2
    const k2 = currentPhaseKey(s)
    check('引擎：出牌阶段限次按阶段实例计数（换一个出牌阶段就是新桶，不继承上一阶段的次数）',
        skillUsesInPhase(js, k2, JY_ID) === 0, k2)
    check('引擎：上一个阶段的计数仍保留在原桶里',
        skillUsesInPhase(js, k1, JY_ID) === 1, k1)
}

console.log('[引擎：同回合第二个出牌阶段仍能发动「出牌阶段限一次」的技能]')
{
    const s = build(['jushou_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const js = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 5
    s.actionPhaseSerial = 1
    s.pendingResponseQueue = []
    js.hand = [
        card('en-1', BasicCardName.PEACH, CardSuit.HEART, 7),
        card('en-2', BasicCardName.DODGE, CardSuit.SPADE, 2),
        card('en-3', BasicCardName.DODGE, CardSuit.SPADE, 3),
    ]
    s.deck = Array.from({ length: 12 }, (_, i) =>
        card(`en-d${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))

    // 渐营②「出牌阶段限一次」：第一个出牌阶段发动一次
    const first = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'en-1', targetIndices: [] } as any)
    check('引擎：渐营②的前置牌能打出', !(first && 'error' in first), first)
    s.pendingResponseQueue = []
    const use1 = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'jushou_jie_jianying', cardIds: ['en-2'],
    } as any)
    check('引擎：第一个出牌阶段可发动', !(use1 && 'error' in use1), use1)
    const k1 = currentPhaseKey(s)
    check('引擎：第一次发动已记进本阶段桶',
        skillUsesInPhase(js, k1, JY_ID) === 1,
        `${k1} → ${skillUsesInPhase(js, k1, 'jushou_jie_jianying')}`)

    // 同一阶段再来一次 —— 文本档必须拦住
    s.pendingResponseQueue = []
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'jushou_jie_jianying', cardIds: ['en-3'],
    } as any)
    check('引擎：同一出牌阶段第二次被文本档拒绝',
        !!again && 'error' in again && String(again.error).includes('本阶段已发动过'), again)

    // 第二个出牌阶段（殿军 / 贵相 / 观微会造出这种回合）—— 次数重新可用
    s.actionPhaseSerial = 2
    s.pendingResponseQueue = []
    const use2 = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'jushou_jie_jianying', cardIds: ['en-2'],
    } as any)
    check('引擎：同回合第二个出牌阶段不再被上一阶段的次数阻挡',
        !(use2 && 'error' in use2 && String(use2.error).includes('本阶段已发动过')), use2)
    const k2 = currentPhaseKey(s)
    check('引擎：第二次发动落在新桶里', skillUsesInPhase(js, k2, JY_ID) === 1,
        `${k2} → ${skillUsesInPhase(js, k2, 'jushou_jie_jianying')}`)
}

finishChecks('引擎档总闸门：出牌阶段限次按阶段实例计数')