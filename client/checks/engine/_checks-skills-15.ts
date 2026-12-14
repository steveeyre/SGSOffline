/**
 * 条款补断：矜谨 / 卫境 / 款塞 / 陈情。
 *
 * 这四个技能在 `checks/data/skill-spec.tsv` 里登记了条款但一直是 pending（零断言）。
 * 其中**矜谨其实早有 12 条断言**（`_checks-core.ts` 与 `_checks-skill-asks.ts`），
 * 只是技能名在 `generals.ts` 里被录成生僻字「竲谨」，而代码、日志、askSkill 文案都用「矜谨」，
 * 覆盖检查按「标签含技能名」判，一对不上就整体判零断言。改掉错字后那 12 条自动认领。
 *
 * 本片补的是真正缺的那些条款：
 *   矜谨 每回合限两次（第三次不再询问）
 *   矜谨 至多为X张且 X ≥ 1
 *   卫境 每轮限一次
 *   款塞 每回合限一次
 *   款塞 目标数不小于体力值
 *   陈情 每轮限一次
 *   陈情 摸四张牌并弃置四张牌
 */
import { BasicCardName, CardSuit, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { pendingCtx } from '../../src/engine/pending-context'
import { dealDamage, handleRespond, handleUseCard, triggerChenqing } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[矜谨：每回合限两次]')
{
    const s = build(['qinlang_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const ql = s.generals[3]
    const src = s.generals[0]
    // 伤害来源没有牌可弃时，确认后直接摸 X 张，不产生弃牌询问，便于连测三次
    for (const g of s.generals) g.hand = []
    s.deck = Array.from({ length: 20 }, (_, i) => card('jj' + i, BasicCardName.PEACH, CardSuit.HEART, 3))

    const asked: boolean[] = []
    const gaps: number[] = []
    for (let i = 0; i < 3; i++) {
        dealDamage(s, src, ql, 1)
        const p = findPending(s, 'qinlang_sp_jinjin')
        asked.push(!!p)
        if (p) {
            gaps.push(Number(pendingCtx(p).qinlang_sp_jinjin_handLimitGap))
            handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        }
    }
    check('矜谨：前两次伤害各询问一次', asked[0] === true && asked[1] === true, asked)
    check('矜谨：本回合第三次伤害不再询问', asked[2] === false, asked)
    check('矜谨：发动计数停在两次', (ql.jinjinUses ?? 0) === 2, ql.jinjinUses)
    check('矜谨：至多为X张且 X 至少为 1', gaps.every((x) => x >= 1), gaps)
}

console.log('[卫境：每轮限一次]')
{
    const s = build(['luzhi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const lz = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    // 直接摆一个【闪】询问：只测卫境的次数闸门，不掺【杀】的距离与出杀次数
    const dodgePending = () => ({
        type: ResponseType.DODGE,
        targetGeneralIndex: 3,
        context: { requiredDodges: 1, dodgesReceived: 0 },
    })

    s.pendingResponseQueue = [dodgePending() as any]
    const first = handleRespond(s, HUMAN_PLAYER_ID, { action: 'weijing_dodge' } as any)
    check('卫境：本轮首次视为使用一张【闪】', !first || !('error' in first), first)
    check('卫境：记下本轮已发动', typeof lz.weijingRound === 'number', lz.weijingRound)

    s.pendingResponseQueue = [dodgePending() as any]
    const second = handleRespond(s, HUMAN_PLAYER_ID, { action: 'weijing_dodge' } as any)
    check('卫境：同一轮第二次被拒', !!second && 'error' in second, second)
}

console.log('[款塞：每回合限一次 / 目标数不小于体力值]')
{
    // 体力值 4：指定 1 名目标，1 < 4，不该询问
    const s = build(['qianzhao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const qk = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 5
    qk.kuansaiTurn = -1
    qk.hand = [card('ks1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[2].hand = [card('ks0', BasicCardName.PEACH, CardSuit.HEART, 3)]
    // 目标是上邻居（距离 1），避免【杀】因距离非法而根本没打出去
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ks1', targetIndices: [2] } as any)
    check('款塞：目标数小于体力值时不询问', !findPending(s, 'qianzhao_kuansai'), queue(s))
}
{
    // 体力值压到 1：指定 1 名目标即满足「不小于体力值」
    const s = build(['qianzhao', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const qk = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 5
    qk.kuansaiTurn = -1
    qk.hp = 1
    qk.hand = [
        card('ks2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('ks3', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ]
    s.generals[0].hand = [card('ks4', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.deck = Array.from({ length: 10 }, (_, i) => card('ksd' + i, BasicCardName.PEACH, CardSuit.HEART, 3))

    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ks2', targetIndices: [2] } as any)
    check('款塞：目标数不小于体力值时询问', !!findPending(s, 'qianzhao_kuansai'), queue(s))
    // 清掉本条询问，再出一张【杀】
    s.pendingResponseQueue = []
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ks3', targetIndices: [2] } as any)
    check('款塞：同一回合第二次使用牌不再询问', !findPending(s, 'qianzhao_kuansai'), queue(s))
}

console.log('[陈情：每轮限一次 / 摸四弃四]')
{
    const s = build(['caiwenji_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const cw = s.generals[3]
    const healer = s.generals[4]
    for (const g of s.generals) g.hand = []
    s.deck = Array.from({ length: 24 }, (_, i) => card('cq' + i, BasicCardName.PEACH, CardSuit.HEART, 3))

    // 曹操作 0 血：绕过「濒死求桃」队列，直接触发陈情
    s.generals[0].hp = 0
    triggerChenqing(s, s.generals[0])
    const ask = findPending(s, 'caiwenji_sp_chenqing')
    check('陈情：角色进入濒死时询问', !!ask, queue(s))

    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const pickTarget = s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'caiwenji_sp_chenqing'
        && p.type === ResponseType.SKILL_CHOOSE_TARGET)
    check('陈情：确认后要求选择另一名其他角色', !!pickTarget, queue(s))

    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    const discard = findPending(s, 'caiwenji_sp_chenqing_discard')
    check('陈情：被选角色摸四张牌', healer.hand.length === 4, healer.hand.length)
    check('陈情：随后要求弃置四张牌', !!discard && Number(pendingCtx(discard).count) === 4,
        discard ? pendingCtx(discard).count : queue(s))

    // 弃掉这 4 张（花色全相同，不构成「花色均不相同」）
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: healer.hand.map((c) => c.id) } as any)
    check('陈情：弃四张后手牌归零', healer.hand.length === 0, healer.hand.length)

    // 同一轮再来一次濒死：陈情每轮限一次，不该再问
    s.generals[2].hp = 0
    triggerChenqing(s, s.generals[2])
    check('陈情：同一轮第二次濒死不再询问', !findPending(s, 'caiwenji_sp_chenqing'), queue(s))
    check('陈情：记下本轮已发动', typeof cw.chenqingRound === 'number', cw.chenqingRound)
}

finishChecks('条款补断：矜谨 / 卫境 / 款塞 / 陈情')
