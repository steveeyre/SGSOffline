/**
 * SP文鸯 检查。
 *
 * 覆盖：覆阵的准备阶段询问 → 多目标选择（至多 3 名，不限距离）→ 秘密选择 →
 * 失去 1 点体力后视为使用一张雷【杀】；目标数上限的豁免；伤害记账
 * （fuzhenDamaged）；结算后按“造成过伤害的目标数”摸牌；秘密目标未受伤时
 * 再对所有目标使用一张雷【杀】；秘密目标已受伤时不再追加。
 */
import { BasicCardName, CardCategory, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS } from '../../src/engine/generals'
import { dealDamage, handleRespond } from '../../src/engine/game-actions'
import { virtualCardRegistry } from '../../src/engine/game-actions/base'
import { maybeFuzhenResolved, maybeWenyangSpFuzhen } from '../../src/engine/game-actions/wenyang-sp-skills'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[SP文鸯：覆阵]')
{
    check('SP文鸯在乱斗池', BRAWL_POOL_IDS.includes('wenyang_sp'))

    const s = build(['wenyang_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2301)
    s.pendingResponseQueue = []
    s.turnSerial = 3
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    s.deck = [
        card('wy1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('wy2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('wy3', BasicCardName.ATTACK, CardSuit.CLUB, 5),
        card('wy4', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
    ]
    const wy = s.generals[3]
    wy.hp = wy.maxHp
    s.generals.forEach((g, i) => {
        if (i !== 3) g.hand = [card(`df-${i}`, BasicCardName.DODGE, CardSuit.HEART, 8)]
    })

    check('覆阵：准备阶段排上询问',
        maybeWenyangSpFuzhen(s, wy) === true && !!findPending(s, 'wenyang_sp_fuzhen'))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'activate' } as any)
    const targetPending = findPending(s, 'wenyang_sp_fuzhen_target')
    check('覆阵：进入多目标选择', !!targetPending)
    check('覆阵：至多 3 个目标、强制选择',
        (targetPending?.context as any)?.multi === true && (targetPending?.context as any)?.maxPicks === 3
        && (targetPending?.context as any)?.mandatory === true,
        [targetPending?.context])

    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0, 1, 2] } as any)
    check('覆阵：选完目标进入秘密选择', !!findPending(s, 'wenyang_sp_fuzhen_secret'))

    const hpBefore = wy.hp
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    check('覆阵：失去 1 点体力', wy.hp === hpBefore - 1, [hpBefore, wy.hp])
    const fzCard = [...virtualCardRegistry.values()].find(c => c.fuzhenOwnerIndex !== undefined)
    check('覆阵：视为使用的【杀】是雷属性且无距离限制',
        !!fzCard && fzCard.nature === 'thunder' && fzCard.noRange === true,
        [fzCard?.nature, fzCard?.noRange])
    check('覆阵：一张【杀】记下三个目标',
        (fzCard?.fuzhenTargets ?? []).length === 3, fzCard?.fuzhenTargets)
    check('覆阵：记下秘密选择的目标', fzCard?.fuzhenSecretTarget === 1, fzCard?.fuzhenSecretTarget)
    check('覆阵：目标数上限豁免后可对三名角色出杀', !!fzCard)

    // 伤害记账：覆阵的【杀】命中的目标会写进 fuzhenDamaged
    const s2 = build(['wenyang_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2302)
    s2.pendingResponseQueue = []
    s2.deck = Array.from({ length: 10 }, (_, k) =>
        card(`fz-d${k}`, BasicCardName.ATTACK, CardSuit.SPADE, (k % 13) + 1))
    const wy2 = s2.generals[3]
    const c1 = card('fz-card1', BasicCardName.ATTACK, CardSuit.SPADE, 7, CardCategory.BASIC,
        { nature: 'thunder' })
    c1.fuzhenOwnerIndex = 3
    c1.fuzhenTargets = [0, 1, 2]
    c1.fuzhenSecretTarget = 1
    c1.fuzhenDamaged = []
    virtualCardRegistry.set(c1.id, c1)
    dealDamage(s2, wy2, s2.generals[0], 1, c1.id, { fromSlash: true })
    check('覆阵：造成伤害的目标被记账', (c1.fuzhenDamaged ?? []).includes(0), c1.fuzhenDamaged)

    // 结算收尾：按受伤目标数摸牌；秘密目标（1）未受伤 → 追加一张雷【杀】
    const beforeIds = new Set(virtualCardRegistry.keys())
    const handBefore = wy2.hand.length
    maybeFuzhenResolved(s2, c1)
    const added = [...virtualCardRegistry.values()].filter(c => !beforeIds.has(c.id))
    check('覆阵：按造成过伤害的目标数摸牌', wy2.hand.length === handBefore + 1,
        [handBefore, wy2.hand.length])
    check('覆阵：秘密目标未受伤时再使用一张雷【杀】',
        added.length === 1 && added[0].nature === 'thunder' && !!added[0].noRange,
        added.map(c => [c.id, c.nature]))
    check('覆阵：追加的【杀】不再记账（不会二次连锁）',
        added.every(c => c.fuzhenOwnerIndex === undefined))

    // 秘密目标已受伤（0）→ 不再追加，但摸牌数按三名目标计
    const c2 = card('fz-card2', BasicCardName.ATTACK, CardSuit.SPADE, 9, CardCategory.BASIC,
        { nature: 'thunder' })
    c2.fuzhenOwnerIndex = 3
    c2.fuzhenTargets = [0, 1, 2]
    c2.fuzhenSecretTarget = 0
    c2.fuzhenDamaged = [0, 1, 2]
    virtualCardRegistry.set(c2.id, c2)
    const beforeIds2 = new Set(virtualCardRegistry.keys())
    const handBefore2 = wy2.hand.length
    maybeFuzhenResolved(s2, c2)
    const added2 = [...virtualCardRegistry.values()].filter(c => !beforeIds2.has(c.id))
    check('覆阵：秘密目标已受伤时不再追加【杀】', added2.length === 0, added2.length)
    check('覆阵：三名目标全部受伤则摸三张', wy2.hand.length === handBefore2 + 3,
        [handBefore2, wy2.hand.length])

    // 未受伤（摸 0 张）时仍会追加第二张
    const c3 = card('fz-card3', BasicCardName.ATTACK, CardSuit.SPADE, 10, CardCategory.BASIC,
        { nature: 'thunder' })
    c3.fuzhenOwnerIndex = 3
    c3.fuzhenTargets = [0, 1, 2]
    c3.fuzhenSecretTarget = 2
    c3.fuzhenDamaged = []
    virtualCardRegistry.set(c3.id, c3)
    const beforeIds3 = new Set(virtualCardRegistry.keys())
    maybeFuzhenResolved(s2, c3)
    const added3 = [...virtualCardRegistry.values()].filter(c => !beforeIds3.has(c.id))
    check('覆阵：完全未受伤时也追加第二张雷【杀】', added3.length === 1, added3.length)

    // 放弃发动：不失去体力、不排队
    const s3 = build(['wenyang_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 2303)
    s3.pendingResponseQueue = []
    s3.turnSerial = 4
    const wy3 = s3.generals[3]
    const hp3 = wy3.hp
    maybeWenyangSpFuzhen(s3, wy3)
    handleRespond(s3, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('覆阵：放弃后不失去体力、不产生【杀】',
        wy3.hp === hp3 && !findPending(s3, 'wenyang_sp_fuzhen_target'))
}
finishChecks('SP文鸯：覆阵')
