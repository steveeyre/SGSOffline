/**
 * 逆固（势孙綝）：「令攻击范围内的所有角色同时选择是否交给你一张牌」——
 * 这是典型的「由**别人**决定是/否」的询问，不是孙綝自己可选。
 *
 * 断言目标：两条分支都要有落点。
 *   - 否：不交牌的角色各让孙綝本回合多 1 次伤害 +1（X 的算法）
 *   - 是：交出的一张牌真的到孙綝手里，且不计入 X
 *
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-nigu.ts
 */
import { BasicCardName, CardSuit, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

const NIGU_GIVE = 'sunchen_shi_nigu_give'

const giveAsks = (s: ReturnType<typeof build>) =>
    s.pendingResponseQueue.filter((p) => (p.context as { skillId?: string })?.skillId === NIGU_GIVE)

console.log('[逆固：弃牌后令攻击范围内的角色选择是否交牌]')
{
    const s = build(['sunchen_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9101)
    s.pendingResponseQueue = []
    s.turnSerial = 3
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const sc = s.generals[3]
    sc.hand = [
        card('ng1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ng2', BasicCardName.ATTACK, CardSuit.SPADE, 3),
    ]
    const r = handleUseSkill(s, sc.playerId, { skillId: 'sunchen_shi_nigu', cardIds: [], targetIndices: [] } as any)
    check('逆固：出牌阶段可发动', !(r && ('error' in (r as object))), r)
    const first = s.pendingResponseQueue[0]
    check('逆固：先弃置若干张花色不同的牌（若干张≥1）',
        !!first && first.type === ResponseType.SKILL_PICK_CARD
        && (first.context as { skillId?: string })?.skillId === 'sunchen_shi_nigu',
        queue(s))
    const niguZero = handleRespond(s, sc.playerId, { cardIds: [] } as any)
    check('逆固：弃 0 张被拒绝且询问保留',
        !!niguZero && 'error' in niguZero && !!findPending(s, 'sunchen_shi_nigu'),
        { res: niguZero, q: queue(s) })
    handleRespond(s, sc.playerId, { cardIds: ['ng1'] } as any)

    const asks = giveAsks(s)
    check('逆固：攻击范围内的角色逐个被询问是否交牌', asks.length > 0, asks.length)
    check('逆固：询问落在别人身上（不是孙綝自己）',
        asks.every((p) => p.targetGeneralIndex !== 3), asks.map((p) => p.targetGeneralIndex))

    // 全部选「否」：每个不交的角色各算 1 次
    const n = asks.length
    let declined = 0
    for (const p of asks) {
        const who = s.generals[p.targetGeneralIndex]
        handleRespond(s, who.playerId, { action: 'decline' } as any)
        declined++
    }
    check('逆固：不交的角色各让本回合伤害+1 多一次',
        declined === n && (sc.niguBonus ?? 0) === n, { declined, bonus: sc.niguBonus })
}

console.log('[逆固：选择交牌的角色不受损失，且不计入 X]')
{
    const s = build(['sunchen_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9102)
    s.pendingResponseQueue = []
    s.turnSerial = 3
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const sc = s.generals[3]
    sc.hand = [
        card('ng3', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('ng4', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    // 给每名其他角色一张手牌，保证「交牌」这条路付得出
    for (const [i, g] of s.generals.entries()) {
        if (i === 3) continue
        g.hand = [card(`ng-h${i}`, BasicCardName.PEACH, CardSuit.DIAMOND, 6)]
    }
    handleUseSkill(s, sc.playerId, { skillId: 'sunchen_shi_nigu', cardIds: [], targetIndices: [] } as any)
    handleRespond(s, sc.playerId, { cardIds: ['ng3'] } as any)

    const asks = giveAsks(s)
    check('逆固：弃牌后同样进入是否交牌询问', asks.length > 0, asks.length)
    if (asks.length > 0) {
        const giver = s.generals[asks[0].targetGeneralIndex]
        const theirCard = giver.hand[0].id
        handleRespond(s, giver.playerId, { action: 'give' } as any)
        const pick = s.pendingResponseQueue.find((p) => p.type === ResponseType.SKILL_GIVE_CARDS)
        check('逆固：选「交」后进入选牌', !!pick, queue(s))
        if (pick) handleRespond(s, giver.playerId, { cardIds: [theirCard] } as any)
        check('逆固：交出的牌到孙綝手里', sc.hand.some((c) => c.id === theirCard),
            { mine: sc.hand.map((c) => c.id), given: theirCard })
        check('逆固：交牌的角色不计入加伤次数', (sc.niguBonus ?? 0) === 0, sc.niguBonus)
    }
}

console.log('[逆固：出牌阶段限一次]')
{
    const s = build(['sunchen_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9103)
    s.pendingResponseQueue = []
    s.turnSerial = 3
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const sc = s.generals[3]
    sc.hand = [
        card('ng5', BasicCardName.DODGE, CardSuit.HEART, 7),
        card('ng6', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ]
    handleUseSkill(s, sc.playerId, { skillId: 'sunchen_shi_nigu', cardIds: [], targetIndices: [] } as any)
    handleRespond(s, sc.playerId, { cardIds: ['ng5'] } as any)
    for (const p of giveAsks(s)) {
        handleRespond(s, s.generals[p.targetGeneralIndex].playerId, { action: 'decline' } as any)
    }
    const again = handleUseSkill(s, sc.playerId, { skillId: 'sunchen_shi_nigu', cardIds: [], targetIndices: [] } as any)
    check('逆固：本回合第二次被拒', !!again && 'error' in (again as object), again)
}

finishChecks('逆固（令其选择是否交牌的两个分支）')