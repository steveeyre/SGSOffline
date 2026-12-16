/**
 * 条款补断（第十二批 · 触发型）：族陆景【绝围】。
 *
 * 文本：「使用伤害牌指定目标后，你可以重铸一张装备牌…或弃置一张装备牌令此牌无效；每回合限一次」
 *
 * 答在这里是**两段式**：`card-play-tail.ts` 的 `maybeJuewei` 只负责 push 询问，
 * 确认响应在 `responses/slash.ts` 的 `SLASH_RESPONSES` 表里（`'SKILL_ACTIVATE_CONFIRM|lujing_zu_juewei'`），
 * 选哪一张装备牌由第二个 `SKILL_PICK_CARD|lujing_zu_juewei_pick` 询问决定。
 * 所以断言必须走完整两步，只点确认不选牌时装备不会动、`jueweiVoidCardId` 也不会被写。
 *
 * 本批钉住四件事：放弃不消耗次数、重铸真弃装备并摸牌、弃装备真能令伤害无效
 * （`jueweiVoidCardId` 被 damage 读取）、记次之后同回合不再问。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { maybeJuewei } from '../../src/engine/game-actions/card-play-tail'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

const pendings = (s: any, skillId: string): number =>
    s.pendingResponseQueue.filter((p: any) => p.context?.skillId === skillId).length

/** 给族陆景装一把武器 */
const giveWeapon = (s: any, owner: any, id: string): void => {
    owner.equip.weapon = card(id, EquipmentCardName.CROSSBOW, CardSuit.SPADE, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
}

console.log('[族陆景·绝围：放弃不消耗次数]')
{
    const s: any = build(['lujing_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const owner = s.generals[3]
    s.turnSerial = 4
    s.pendingResponseQueue = []
    s.discard = []
    s.deck = [card('jw-d1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.generals[3].hand = []
    owner.jueweiTurn = undefined
    giveWeapon(s, owner, 'jw-eq1')
    const slash = card('jw-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    owner.hand = [slash]

    maybeJuewei(s, owner, slash, [s.generals[0]])
    check('绝围：使用伤害牌指定目标后询问，询问时还没记次数',
        pendings(s, 'lujing_zu_juewei') === 1 && owner.jueweiTurn === undefined,
        `pending=${pendings(s, 'lujing_zu_juewei')} jueweiTurn=${owner.jueweiTurn}`)

    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('绝围：点「不发动」→ 装备不动、不记次数',
        owner.equip.weapon?.id === 'jw-eq1' && owner.jueweiTurn === undefined
        && pendings(s, 'lujing_zu_juewei') === 0,
        `weapon=${owner.equip.weapon?.id} jueweiTurn=${owner.jueweiTurn}`)

    s.pendingResponseQueue = []
    maybeJuewei(s, owner, slash, [s.generals[0]])
    check('绝围：放弃过还能再被问（拒绝不算用掉一次）',
        pendings(s, 'lujing_zu_juewei') === 1, `pending=${pendings(s, 'lujing_zu_juewei')}`)
}

console.log('[族陆景·绝围：重铸装备（确认 → 选装备牌两步）]')
{
    const s: any = build(['lujing_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const owner = s.generals[3]
    s.turnSerial = 4
    s.pendingResponseQueue = []
    s.discard = []
    s.deck = [card('jw-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 3)]
    owner.jueweiTurn = undefined
    giveWeapon(s, owner, 'jw-eq2')
    const slash = card('jw-s2', BasicCardName.ATTACK, CardSuit.CLUB, 8)

    maybeJuewei(s, owner, slash, [s.generals[0], s.generals[1]])
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'recast' } as any)
    check('绝围：确认重铸 → 弹出「选一张装备牌」，此时装备还没动',
        pendings(s, 'lujing_zu_juewei_pick') === 1 && owner.equip.weapon?.id === 'jw-eq2',
        `pick=${pendings(s, 'lujing_zu_juewei_pick')} weapon=${owner.equip.weapon?.id}`)

    const handBefore = owner.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'jw-eq2' } as any)
    check('绝围：选牌后 → 装备进弃牌堆、摸一张、记下本回合已用',
        owner.equip.weapon === undefined && owner.hand.length === handBefore + 1
        && owner.jueweiTurn === 4 && s.discard.some((c: any) => c.id === 'jw-eq2'),
        `weapon=${owner.equip.weapon?.id} hand=${handBefore}->${owner.hand.length} jueweiTurn=${owner.jueweiTurn}`)

    check('绝围：重铸后记住原牌与原目标，等结算结束再问一次',
        owner.lujing_zu_juewei_repeatCardId === 'jw-s2'
        && JSON.stringify(owner.jueweiRepeatTargets) === JSON.stringify([0, 1]),
        `repeatCardId=${owner.lujing_zu_juewei_repeatCardId} targets=${JSON.stringify(owner.jueweiRepeatTargets)}`)

    s.pendingResponseQueue = []
    maybeJuewei(s, owner, slash, [s.generals[0]])
    check('绝围：同一回合记次之后不再询问（每回合限一次）',
        pendings(s, 'lujing_zu_juewei') === 0,
        `pending=${pendings(s, 'lujing_zu_juewei')} jueweiTurn=${owner.jueweiTurn}`)
}

console.log('[族陆景·绝围：弃装备令此牌无效（确认 → 选装备牌两步）]')
{
    const s: any = build(['lujing_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const owner = s.generals[3]
    s.turnSerial = 5
    s.pendingResponseQueue = []
    s.discard = []
    s.deck = [card('jw-d3', BasicCardName.DODGE, CardSuit.HEART, 4)]
    owner.jueweiTurn = undefined
    giveWeapon(s, owner, 'jw-eq3')
    const slash = card('jw-s3', BasicCardName.ATTACK, CardSuit.SPADE, 9)

    maybeJuewei(s, owner, slash, [s.generals[0]])
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'void' } as any)
    check('绝围：确认「令此牌无效」→ 先弹选装备牌询问',
        pendings(s, 'lujing_zu_juewei_pick') === 1,
        `pick=${pendings(s, 'lujing_zu_juewei_pick')}`)

    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'jw-eq3' } as any)
    check('绝围：弃装备后写下 jueweiVoidCardId，供 damage 结算时抵消',
        owner.jueweiVoidCardId === 'jw-s3' && owner.jueweiTurn === 5 && owner.equip.weapon === undefined,
        `voidCardId=${owner.jueweiVoidCardId} jueweiTurn=${owner.jueweiTurn} weapon=${owner.equip.weapon?.id}`)

    // 换回合：限次自动失效
    s.turnSerial = 6
    s.pendingResponseQueue = []
    giveWeapon(s, owner, 'jw-eq4')
    maybeJuewei(s, owner, card('jw-s4', BasicCardName.ATTACK, CardSuit.HEART, 10), [s.generals[0]])
    check('绝围：换回合后可以再被问',
        pendings(s, 'lujing_zu_juewei') === 1,
        `pending=${pendings(s, 'lujing_zu_juewei')} jueweiTurn=${owner.jueweiTurn}`)
}

finishChecks('条款补断第十二批（绝围）')