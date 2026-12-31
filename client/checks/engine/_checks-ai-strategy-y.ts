/**
 * AI 策略增强 Y：忠勇（周仓，非界）交闪时不再固定取 dodgeCardIds[0]。
 *
 * 归属源码：
 *  - client/src/engine/ai-respond-branches.ts（非界分支：枚举全部可交出的【闪】，
 *    按技能口径优先红牌（可触发追杀），同色取保留价值最低的一张，并把选定 id 写进 payload.cardId）
 *  - client/src/engine/game-actions/respond.ts（非界 give_dodge 分支：优先受理 payload.cardId，
 *    校验其仍在记录的 dodgeCardIds 内；未带 cardId 时回退首项，保持人类界面既有契约）
 *
 * 全部固定种子 / 固定手牌，不依赖随机。AI 侧直接调 respondSkillInteractions 取 payload；
 * 结算侧用 harness.buildMatch 构造 pending 后调 handleRespond 复核。
 */
import { BasicCardName, CardSuit, ResponseType } from 'sgsoffline-shared'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { respondSkillInteractions } from '../../src/engine/ai-respond-branches'
import { handleRespond } from '../../src/engine/game-actions'
import { buildMatch as mk, card, check, finishChecks, queue } from '../harness'

/** 3v3 夹具：0/1/2 冷方（AI_PLAYER_ID，己方），3/4/5 暖方（敌人），空牌堆、满体力。 */
const prep = (seed: number) => {
    const s: any = mk(['caocao', 'guojia', 'huatuo'], ['sunquan', 'zhenji', 'luzhi'], seed)
    s.activeGeneralIndex = 0
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.equip = {} as any; g.judgeZone = []
    }
    return s
}

/** 直接调 respondSkillInteractions，返回 payload。 */
const interact = (s: any, ctx: Record<string, unknown>, targetIndex = 0): any => {
    const payload: any = {}
    respondSkillInteractions(s, AI_PLAYER_ID,
        { type: ResponseType.SKILL_ZHONGYONG_GIVE, targetGeneralIndex: targetIndex } as any,
        ctx as any, targetIndex, payload, [], {})
    return payload
}

const dodge = (id: string, suit: CardSuit, v: number) =>
    card(id, BasicCardName.DODGE, suit, v)
const slash = (id: string, suit: CardSuit, v: number) =>
    card(id, BasicCardName.ATTACK, suit, v)

// ── AI 侧：多张【闪】时优先交出红牌（可触发追杀），不再被弃牌堆顺序锁死首项 ──
console.log('[策略增强 Y：忠勇交闪——多张闪优先红牌，选定 id 写进 payload]')

{
    // 弃牌堆先放黑色转化闪（♣3 杀当闪），后放红色实体闪（♥2 闪）。
    // 旧口径只看 dodgeCardIds[0]（黑闪），既低估也把固定交黑；新口径枚举全部闪，挑红的那张。
    const s = prep(9901)
    s.generals[1].hand = [slash('zy-ally', CardSuit.SPADE, 7)]
    s.discard = [
        dodge('zy-b1', CardSuit.CLUB, 3),
        dodge('zy-r2', CardSuit.HEART, 2),
    ]
    const p = interact(s, { attackCardId: undefined, dodgeCardIds: ['zy-b1', 'zy-r2'] })
    check('忠勇交闪：多张闪里优先交出红牌（♥2 闪），不被首张黑闪锁死',
        p.action === 'give_dodge' && p.cardId === 'zy-r2', JSON.stringify(p))
}

{
    // 两张都是红闪：旧口径取首项；新口径同色按保留价值最低的一张挑
    // （keepTieBreak：♥9 = 0.04+0.009，♦2 = 0.03+0.002，♦2 更低）。
    const s = prep(9902)
    s.generals[1].hand = [slash('zy-ally2', CardSuit.SPADE, 7)]
    s.discard = [
        dodge('zy-rh9', CardSuit.HEART, 9),
        dodge('zy-rd2', CardSuit.DIAMOND, 2),
    ]
    const p = interact(s, { attackCardId: undefined, dodgeCardIds: ['zy-rh9', 'zy-rd2'] })
    check('忠勇交闪：同色闪取保留价值最低的一张（♦2 闪），不留高值红桃',
        p.action === 'give_dodge' && p.cardId === 'zy-rd2', JSON.stringify(p))
}

{
    // 回归守卫：有可交【杀】且只有黑闪时，动作顺位仍是「交杀」，不被选闪逻辑反超。
    const s = prep(9903)
    s.generals[1].hand = [slash('zy-ally3', CardSuit.SPADE, 7)]
    s.discard = [
        slash('zy-s1', CardSuit.SPADE, 7),
        dodge('zy-b2', CardSuit.CLUB, 3),
    ]
    const p = interact(s, { attackCardId: 'zy-s1', dodgeCardIds: ['zy-b2'] })
    check('忠勇交牌：黑闪 + 杀并存时仍优先交杀（动作顺位不变）',
        p.action === 'give_slash' && p.cardId === undefined, JSON.stringify(p))
}

{
    // 回归守卫：没有可交的队友时放弃发动，不盲取候选。
    const s = prep(9904)
    for (const g of s.generals) g.alive = false
    s.generals[0].alive = true
    s.discard = [dodge('zy-b3', CardSuit.CLUB, 3)]
    const p = interact(s, { attackCardId: undefined, dodgeCardIds: ['zy-b3'] })
    check('忠勇交牌：无可交队友时放弃发动',
        p.action === 'decline' && p.targetIndex === undefined, JSON.stringify(p))
}

// ── 结算侧：引擎受理 AI 选定的闪 id；未带 cardId 时回退首项（人类界面契约不变） ──
console.log('[策略增强 Y：结算层受理选定闪 id，未带 cardId 时回退首项]')

{
    // 周仓坐 3 号位（暖方），受牌队友 0 号位；两张黑闪都在弃牌堆。
    // AI 报文带 cardId=zy-e2：旧引擎固定取 [0]（zy-e1）；新引擎按报文交出 zy-e2。
    const s = prep(9905)
    const zc = s.generals[3]
    const receiver = s.generals[0]
    zc.hand = []
    receiver.hand = []
    s.discard = [
        dodge('zy-e1', CardSuit.SPADE, 3),
        dodge('zy-e2', CardSuit.CLUB, 5),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ZHONGYONG_GIVE,
        targetGeneralIndex: 3,
        context: {
            skillId: 'zhoucang_zhongyong', skillName: '忠勇',
            attackCardId: undefined, dodgeCardIds: ['zy-e1', 'zy-e2'],
        },
    }]
    const res = handleRespond(s, HUMAN_PLAYER_ID,
        { action: 'give_dodge', targetIndex: 0, cardId: 'zy-e2' } as any)
    check('结算层：受理报文 cardId，交出 zy-e2 而非固定首项 zy-e1',
        !res && receiver.hand.some((c: any) => c.id === 'zy-e2')
            && !receiver.hand.some((c: any) => c.id === 'zy-e1'),
        { receiver: receiver.hand.map((c: any) => c.id), res })
}

{
    // 人类界面不带 cardId：回退 dodgeCardIds[0]（zy-f1），既有行为契约不变。
    const s = prep(9906)
    const zc = s.generals[3]
    const receiver = s.generals[0]
    zc.hand = []
    receiver.hand = []
    s.discard = [
        dodge('zy-f1', CardSuit.SPADE, 3),
        dodge('zy-f2', CardSuit.CLUB, 5),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ZHONGYONG_GIVE,
        targetGeneralIndex: 3,
        context: {
            skillId: 'zhoucang_zhongyong', skillName: '忠勇',
            attackCardId: undefined, dodgeCardIds: ['zy-f1', 'zy-f2'],
        },
    }]
    const res = handleRespond(s, HUMAN_PLAYER_ID, { action: 'give_dodge', targetIndex: 0 } as any)
    check('结算层：未带 cardId 时回退首项 zy-f1（人类界面契约不变）',
        !res && receiver.hand.some((c: any) => c.id === 'zy-f1')
            && !receiver.hand.some((c: any) => c.id === 'zy-f2'),
        { receiver: receiver.hand.map((c: any) => c.id), res, queue: queue(s) })
}

finishChecks('AI 策略增强 Y')
