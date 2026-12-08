/**
 * 「文案可选、实现却自动发动」回归检查：矜谨 / 进谏。
 *
 * 每条断言都对应一次真实询问：先确认询问存在，再确认拒绝时不会产生效果。
 */
import { BasicCardName, CardSuit } from 'sgsoffline-shared'
import { dealDamage, handleRespond } from '../../src/engine/game-actions'
import { getHandLimit } from '../../src/engine/game-state'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, queue, finishChecks } from '../harness'

console.log('[矜谨：是否发动 / 来源弃几张]')
{
    const s = build(['qinlang_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3201)
    const owner = s.generals[3]
    const source = s.generals[0]
    owner.hp = owner.maxHp
    owner.handLimitDelta = 0
    owner.hand = [card('jj1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    source.hand = [
        card('jj2', BasicCardName.ATTACK, CardSuit.HEART, 2),
        card('jj3', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ]
    s.pendingResponseQueue = []
    const limitBefore = getHandLimit(owner)
    const handBefore = owner.hand.length
    dealDamage(s, source, owner, 1)
    check('矜谨：受伤后先询问是否发动',
        !!findPending(s, 'qinlang_sp_jinjin') && owner.handLimitDelta === 0,
        queue(s))
    check('矜谨：未确认前不消耗次数', (owner.jinjinUses ?? 0) === 0, owner.jinjinUses)

    // 拒绝：不调上限、不弃牌、不摸牌
    s.pendingResponseQueue = []
    owner.hp = owner.maxHp
    owner.handLimitDelta = 0
    s.discard = [card('jjd', BasicCardName.DODGE, CardSuit.HEART, 9)]
    dealDamage(s, source, owner, 1)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('矜谨：放弃后手牌上限不调整', owner.handLimitDelta === 0, owner.handLimitDelta)
    check('矜谨：放弃后不摸牌', owner.hand.length === handBefore, owner.hand.length)

    // 确认：先调上限，再由伤害来源自己选弃几张（这里弃 0 张 → 秦朗摸满 X 张）
    s.pendingResponseQueue = []
    owner.hp = owner.maxHp
    owner.handLimitDelta = 0
    s.discard = [card('jjd', BasicCardName.DODGE, CardSuit.HEART, 9)]
    dealDamage(s, source, owner, 1)
    const srcHandBefore = source.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const pick = findPending(s, 'qinlang_sp_jinjin_pick')
    check('矜谨：确认后把弃牌选择交给伤害来源', !!pick, queue(s))
    check('矜谨：确认后手牌上限调整为体力值', getHandLimit(owner) === owner.hp,
        `${getHandLimit(owner)}/${owner.hp}`)
    if (pick) handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    check('矜谨：来源弃 0 张时秦朗摸 X 张', owner.hand.length === handBefore + 1,
        `${handBefore}/${owner.hand.length}`)
    check('矜谨：来源弃 0 张时手牌不变', source.hand.length === srcHandBefore, source.hand.length)
}

console.log('[进谏：是否发动]')
{
    const s = build(['luotong', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3202)
    const jjAttacker = s.generals[3]
    const jjVictim = s.generals[0]
    jjVictim.hp = jjVictim.maxHp
    s.pendingResponseQueue = []

    dealDamage(s, jjAttacker, jjVictim, 1)
    check('进谏：造成伤害时先询问是否 +1',
        !!findPending(s, 'luotong_jinjian_atk') && jjVictim.hp === jjVictim.maxHp,
        `${jjVictim.hp}/${queue(s)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('进谏：确认后此伤害 +1', jjVictim.hp === jjVictim.maxHp - 2, jjVictim.hp)

    // 本回合下一次自动 -1，不再询问
    dealDamage(s, jjAttacker, jjVictim, 1)
    check('进谏：本回合下一次伤害自动 -1', jjVictim.hp === jjVictim.maxHp - 3, jjVictim.hp)
    check('进谏：反向修正不再询问', !findPending(s, 'luotong_jinjian_atk'), queue(s))
}

finishChecks('skill asks')
