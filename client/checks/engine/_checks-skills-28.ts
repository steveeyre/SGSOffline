/**
 * 条款补断（第十一批 · N 的第四批）：SP钟繇【活墨】、朱绩【竭逐】。
 *
 * 两个都是「每回合限一次」，但记账时机完全不同：
 *   活墨 `huomoSpTurn` —— 只在真正把牌用出去时写（useHumoAs）
 *   竭逐 `jiezhuTurn` —— 入口确认能弃就写，弃牌由后续询问完成
 *
 * 活墨这一支顺手抓到一类真 bug：扣置已经在扣牌询问里发生，若第二步选牌名时点「放弃」，
 * 牌已经躺在牌堆顶、手牌也少了一张，而 handler 原来直接 `return { error }` 走人——
 * 玩家点一下"不发动"就白丢一张牌。这一批既钉限次，也钉"放弃要能还原"。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

const errOf = (r: unknown): string => (r && typeof r === 'object' && 'error' in r ? String((r as any).error) : '')
const pendings = (s: any, skillId: string): number =>
    s.pendingResponseQueue.filter((p: any) => p.context?.skillId === skillId).length

console.log('[SP钟繇·活墨：扣牌后放弃要还原]')
{
    const s: any = build(['zhongyao_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const zd = s.generals[3]
    s.turnSerial = 4
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    zd.huomoSpTurn = undefined
    const black = card('hm-1', BasicCardName.ATTACK, CardSuit.SPADE, 6)
    zd.hand = [black]
    s.deck = [card('hm-d1', BasicCardName.DODGE, CardSuit.HEART, 2)]

    const r1 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhongyao_sp_huomo' } as any)
    check('活墨：出牌阶段能发动，弹出选黑牌询问，此时还没记次数',
        !errOf(r1) && pendings(s, 'zhongyao_sp_huomo') === 1 && zd.huomoSpTurn === undefined,
        `error=${errOf(r1)} pending=${pendings(s, 'zhongyao_sp_huomo')} huomoSpTurn=${zd.huomoSpTurn}`)

    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [black.id] } as any)
    check('活墨：选完黑牌后牌被扣到牌堆顶，弹出牌名询问',
        s.deck[0]?.id === black.id && !zd.hand.some((c: any) => c.id === black.id)
        && pendings(s, 'zhongyao_sp_huomo_use') === 1,
        `deckTop=${s.deck[0]?.id} hand=${zd.hand.map((c: any) => c.id).join(',')}`)

    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('活墨：牌名询问点「放弃」→ 扣置的牌回到手里，不算发动',
        zd.hand.some((c: any) => c.id === black.id) && !s.deck.some((c: any) => c.id === black.id)
        && zd.huomoSpTurn === undefined,
        `hand=${zd.hand.map((c: any) => c.id).join(',')} deck=${s.deck.map((c: any) => c.id).join(',')} huomoSpTurn=${zd.huomoSpTurn}`)
}

console.log('[SP钟繇·活墨：每回合限一次]')
{
    const s: any = build(['zhongyao_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const zd = s.generals[3]
    s.turnSerial = 8
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    zd.hand = [
        card('hm-2', BasicCardName.ATTACK, CardSuit.CLUB, 9),
        card('hm-9', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.generals[4].hand = [card('hm-d1', BasicCardName.DODGE, CardSuit.SPADE, 2)]

    // 真实走完一次（选黑牌 → 选「杀」→ 选相邻目标），让引擎自己写 huomoSpTurn。
    // 以前这里是手设 `zd.huomoSpTurn = 8`，实现不记次也照样绿。
    const r1a = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhongyao_sp_huomo' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['hm-2'] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: String(BasicCardName.ATTACK) } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [4] } as any)
    check('活墨：真实发动后记下回合号',
        !errOf(r1a) && zd.huomoSpTurn === 8,
        `error=${errOf(r1a)} huomoSpTurn=${zd.huomoSpTurn}`)

    s.pendingResponseQueue = []
    zd.hand = [card('hm-4', BasicCardName.ATTACK, CardSuit.CLUB, 10)]
    const r2 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhongyao_sp_huomo' } as any)
    check('活墨：同一回合第二次被拒',
        errOf(r2).includes('本回合已经发动过'),
        `error=${errOf(r2)}`)

    // 不重置 huomoSpTurn：它应该还是上面真实发动写下的 8，换回合后自然失效
    s.turnSerial = 9
    s.pendingResponseQueue = []
    const r3 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhongyao_sp_huomo' } as any)
    check('活墨：换回合后限次失效（存的是回合号，比的是回合号）',
        !errOf(r3).includes('本回合已经发动过'),
        `error=${errOf(r3)}`)
}

console.log('[朱绩·竭逐：每回合限一次]')
{
    const s: any = build(['zhuji', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const zj = s.generals[3]
    s.turnSerial = 6
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    s.discard = []
    zj.jiezhuTurn = undefined
    // 自己 3 张、曹操也 3 张 → 3 不是唯一值，最近唯一值是 2，需要弃 1 张
    zj.hand = [
        card('jz-1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('jz-2', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('jz-3', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    s.generals[0].hand = [
        card('jz-c1', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        card('jz-c2', BasicCardName.DODGE, CardSuit.SPADE, 7),
        card('jz-c3', BasicCardName.PEACH, CardSuit.HEART, 8),
    ]

    const r1 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhuji_jiezhu' } as any)
    check('竭逐：手牌数不唯一时能发动，弹出弃牌询问并记下已用',
        !errOf(r1) && pendings(s, 'zhuji_jiezhu') === 1 && zj.jiezhuTurn === 6,
        `error=${errOf(r1)} pending=${pendings(s, 'zhuji_jiezhu')} jiezhuTurn=${zj.jiezhuTurn}`)

    s.pendingResponseQueue = []
    const r2 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhuji_jiezhu' } as any)
    check('竭逐：同一回合第二次被拒',
        errOf(r2).includes('本回合已发动过'),
        `error=${errOf(r2)}`)

    s.turnSerial = 7
    s.pendingResponseQueue = []
    zj.hand = [
        card('jz-4', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('jz-5', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('jz-6', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    s.generals[0].hand = [
        card('jz-c4', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        card('jz-c5', BasicCardName.DODGE, CardSuit.SPADE, 7),
        card('jz-c6', BasicCardName.PEACH, CardSuit.HEART, 8),
    ]
    const r3 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhuji_jiezhu' } as any)
    check('竭逐：换回合后可以再发动',
        !errOf(r3).includes('本回合已发动过') && zj.jiezhuTurn === 7,
        `error=${errOf(r3)} jiezhuTurn=${zj.jiezhuTurn}`)

    // 手牌数已经是全场唯一：入口直接报错，不能把这一回合的次数吃掉
    s.turnSerial = 8
    s.pendingResponseQueue = []
    zj.hand = [card('jz-7', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    s.generals[0].hand = []
    s.generals[4].hand = []
    s.generals[5].hand = []
    const r4 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhuji_jiezhu' } as any)
    check('竭逐：手牌数已唯一时失败，且不写 jiezhuTurn（失败不消耗次数）',
        errOf(r4).includes('无需弃置') && zj.jiezhuTurn === 7,
        `error=${errOf(r4)} jiezhuTurn=${zj.jiezhuTurn}`)
}

finishChecks('条款补断第十一批（活墨 / 竭逐）')