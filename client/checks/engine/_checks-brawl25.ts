/**
 * 朱绩 检查。
 *
 * 覆盖：竭逐的「全场唯一手牌数」取值、每回合限一次、弃置张数 = X、
 * 多目标【杀】的目标上限、结算后「目标数 = X 且全部命中」才摸牌；
 * 还施①首杀 +1（只加一次）、②非濒死禁用【酒】、③重铸【酒】、
 * 使命成功换【兼虑】；兼虑的弃牌阈值与 1 点直伤。
 */
import { BasicCardName, CardCategory, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS } from '../../src/engine/generals'
import { dealDamage, handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { discardCardsOf, virtualCardRegistry } from '../../src/engine/game-actions/base'
import {
    huanshiDamageBonus, huanshiWineBlocked, maybeHuanshiMission, maybeJianlvDiscard,
    maybeJiezhuResolved, nearestUniqueHandCount, noteHuanshiSlash,
} from '../../src/engine/game-actions/brawl24-skills'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[朱绩：竭逐 / 还施 / 兼虑]')
{
    check('朱绩在乱斗池', BRAWL_POOL_IDS.includes('zhuji'))

    // ── 竭逐 ──
    const s = build(['zhuji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2401)
    s.pendingResponseQueue = []
    s.turnSerial = 3
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.deck = Array.from({ length: 12 }, (_, k) =>
        card(`zj-d${k}`, BasicCardName.PEACH, CardSuit.HEART, (k % 13) + 1))
    const zj = s.generals[3]
    // 其他角色的手牌数：0 / 2 / 3 → 3 张手牌的朱绩最接近的唯一值是 1（弃 2 张）
    s.generals.forEach((g, i) => {
        if (i === 3) return
        g.hand = Array.from({ length: i === 0 ? 0 : i === 4 ? 2 : 3 }, (_, k) =>
            card(`op-${i}-${k}`, BasicCardName.DODGE, CardSuit.DIAMOND, (k % 13) + 1))
    })
    zj.hand = [
        card('zj-h1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('zj-h2', BasicCardName.DODGE, CardSuit.CLUB, 4),
        card('zj-h3', BasicCardName.WINE, CardSuit.DIAMOND, 9),
    ]
    check('竭逐：全场唯一手牌数取最近值', nearestUniqueHandCount(s, zj) === 1,
        nearestUniqueHandCount(s, zj))
    check('竭逐：发动后进入弃牌选择', handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhuji_jiezhu', targetIndices: [], cardIds: [] } as any) === undefined
        && !!findPending(s, 'zhuji_jiezhu'), zj.hand.length)
    const pickCtx = findPending(s, 'zhuji_jiezhu')?.context as any
    check('竭逐：弃置数量 = 到唯一值的差（2 张）', pickCtx?.count === 2, pickCtx?.count)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zj-h2', 'zj-h3'] } as any)
    check('竭逐：手动选择后弃到唯一值', zj.hand.length === 1 && zj.hand[0].id === 'zj-h1',
        zj.hand.map(c => c.id))
    check('竭逐：弃置牌数为 2', s.discard.length === 2, s.discard.length)
    const jzPending = findPending(s, 'zhuji_jiezhu_target')
    check('竭逐：进入多目标选择，X = 2',
        !!jzPending && (jzPending.context as any).maxPicks === 2, jzPending?.context)
    check('竭逐：本回合再次发动被拒',
        (handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhuji_jiezhu', targetIndices: [], cardIds: [] } as any) as any)?.error === '本回合已发动过【竭逐】')
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0, 1] } as any)
    const jzCard = [...virtualCardRegistry.values()].find(c => c.jiezhuOwnerIndex !== undefined)
    check('竭逐：视为使用的【杀】无距离限制且记下 X 与目标',
        !!jzCard && jzCard.noRange === true && jzCard.jiezhuX === 2
        && (jzCard.jiezhuTargets ?? []).length === 2, [jzCard?.jiezhuX, jzCard?.jiezhuTargets])

    // 结算收尾：两张都命中才摸牌
    const s2 = build(['zhuji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2402)
    s2.pendingResponseQueue = []
    s2.deck = Array.from({ length: 12 }, (_, k) =>
        card(`jz-d${k}`, BasicCardName.PEACH, CardSuit.HEART, (k % 13) + 1))
    const zj2 = s2.generals[3]
    s2.generals.forEach((g, i) => {
        if (i === 3) return
        g.hand = Array.from({ length: i === 4 ? 2 : 3 }, (_, k) =>
            card(`jz-op-${i}-${k}`, BasicCardName.DODGE, CardSuit.DIAMOND, (k % 13) + 1))
    })
    zj2.hand = [card('zj2-h1', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    const jzA = card('jz-a', BasicCardName.ATTACK, CardSuit.SPADE, 7, CardCategory.BASIC)
    jzA.jiezhuOwnerIndex = 3
    jzA.jiezhuTargets = [0, 1]
    jzA.jiezhuDamaged = [0, 1]
    jzA.jiezhuX = 2
    virtualCardRegistry.set(jzA.id, jzA)
    const beforeA = zj2.hand.length
    maybeJiezhuResolved(s2, jzA)
    // 其他人手牌数是 2/3，往上最近的全场唯一值是 4
    check('竭逐：目标数相符且全部命中 → 摸至最近唯一值',
        zj2.hand.length === 4, [beforeA, zj2.hand.length])
    const jzB = card('jz-b', BasicCardName.ATTACK, CardSuit.SPADE, 8, CardCategory.BASIC)
    jzB.jiezhuOwnerIndex = 3
    jzB.jiezhuTargets = [0, 1]
    jzB.jiezhuDamaged = [0]
    jzB.jiezhuX = 2
    virtualCardRegistry.set(jzB.id, jzB)
    const beforeB = zj2.hand.length
    maybeJiezhuResolved(s2, jzB)
    check('竭逐：有目标没受伤则不摸牌', zj2.hand.length === beforeB, [beforeB, zj2.hand.length])

    // ── 还施①：每回合第一张【杀】伤害 +1 ──
    const s3 = build(['zhuji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2403)
    s3.pendingResponseQueue = []
    s3.turnSerial = 6
    const zj3 = s3.generals[3]
    const first = card('hs-1', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    const second = card('hs-2', BasicCardName.ATTACK, CardSuit.SPADE, 10)
    noteHuanshiSlash(s3, zj3, first)
    noteHuanshiSlash(s3, zj3, second)
    check('还施①：只有本回合第一张【杀】打标记',
        first.huanshiBonus === true && second.huanshiBonus !== true,
        [first.huanshiBonus, second.huanshiBonus])
    virtualCardRegistry.set(first.id, first)
    check('还施①：伤害钩子 +1 且只加一次',
        huanshiDamageBonus(s3, zj3, s3.generals[0], 1, { cardId: first.id }) === 2
        && huanshiDamageBonus(s3, zj3, s3.generals[0], 1, { cardId: first.id }) === 1, true)

    // ── 还施②：非濒死不能用【酒】 ──
    const s4 = build(['zhuji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2404)
    s4.pendingResponseQueue = []
    s4.turnSerial = 7
    s4.turnPhase = TurnPhase.ACTION
    s4.activeGeneralIndex = 3
    const zj4 = s4.generals[3]
    zj4.hp = 4
    zj4.hand = [card('wine-1', BasicCardName.WINE, CardSuit.DIAMOND, 5)]
    check('还施②：满血时【酒】不可用', huanshiWineBlocked(zj4) === true)
    const wineRes = handleUseCard(s4, HUMAN_PLAYER_ID, { cardId: 'wine-1', targetIndices: [] } as any)
    check('还施②：使用【酒】被引擎拒绝',
        !!wineRes && 'error' in wineRes && String(wineRes.error).includes('还施'), wineRes)

    // ── 还施③：重铸【酒】 ──
    const s5 = build(['zhuji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2405)
    s5.pendingResponseQueue = []
    s5.turnSerial = 8
    s5.turnPhase = TurnPhase.ACTION
    s5.activeGeneralIndex = 3
    s5.deck = [card('hs-d1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const zj5 = s5.generals[3]
    zj5.hand = [card('wine-2', BasicCardName.WINE, CardSuit.DIAMOND, 6)]
    handleUseSkill(s5, HUMAN_PLAYER_ID, { skillId: 'zhuji_huanshi', targetIndices: [], cardIds: ['wine-2'] } as any)
    check('还施③：重铸【酒】后弃牌堆有酒、手牌仍为 1',
        s5.discard.some(c => c.id === 'wine-2') && zj5.hand.length === 1,
        [s5.discard.map(c => c.id), zj5.hand.length])

    // ── 还施·使命：伤害值等于体力值 → 换【兼虑】 ──
    const s6 = build(['zhuji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2406)
    s6.pendingResponseQueue = []
    const zj6 = s6.generals[3]
    zj6.hp = 2
    maybeHuanshiMission(s6, zj6, s6.generals[0], 2)
    check('还施：使命成功后失去【还施】、获得【兼虑】',
        zj6.huanshiDone === true
        && (zj6.lostSkills ?? []).includes('zhuji_huanshi')
        && (zj6.acquiredSkills ?? []).includes('zhuji_jianlv'),
        [zj6.huanshiDone, zj6.lostSkills, zj6.acquiredSkills])

    // ── 兼虑：一次性弃置 ≥ X 张牌 → 1 点直伤 ──
    const s7 = build(['zhuji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2407)
    s7.pendingResponseQueue = []
    const zj7 = s7.generals[3]
    zj7.acquiredSkills = ['zhuji_jianlv']
    zj7.jianlvCount = 0
    maybeJianlvDiscard(s7, zj7, 1)
    check('兼虑：弃 1 张即可触发（X=1）', !!findPending(s7, 'zhuji_jianlv'))
    const hpBefore7 = s7.generals[0].hp
    handleRespond(s7, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('兼虑：对目标造成 1 点伤害', s7.generals[0].hp === hpBefore7 - 1,
        [hpBefore7, s7.generals[0].hp])
    check('兼虑：触发次数 +1（下次需要 X=2）', zj7.jianlvCount === 1, zj7.jianlvCount)
    const s8 = build(['zhuji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2408)
    s8.pendingResponseQueue = []
    const zj8 = s8.generals[3]
    zj8.acquiredSkills = ['zhuji_jianlv']
    zj8.jianlvCount = 1
    maybeJianlvDiscard(s8, zj8, 1)
    check('兼虑：X=2 时弃 1 张不触发', !findPending(s8, 'zhuji_jianlv'))
    // ── 统一弃牌原语：任何走 discardCardsOf 的弃置都会回调兼虑 ──
    const s9 = build(['zhuji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2409)
    s9.pendingResponseQueue = []
    const zj9 = s9.generals[3]
    zj9.acquiredSkills = ['zhuji_jianlv']
    zj9.jianlvCount = 0
    discardCardsOf(s9, zj9, [
        card('p9-a', BasicCardName.DODGE, CardSuit.CLUB, 5),
        card('p9-b', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ])
    check('统一弃牌原语：弃置触发【兼虑】', !!findPending(s9, 'zhuji_jianlv'))
}
finishChecks('朱绩：竭逐 / 还施 / 兼虑')
