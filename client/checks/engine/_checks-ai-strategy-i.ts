/**
 * AI 策略增强 I：响应分支里固定取首张 / 固定偏好的选牌、选目标口径。
 *
 * 单机引擎回归检查：npm run check --workspace=client
 * 全部用例使用固定随机种子与固定手牌/装备，失败时退出码非 0。
 * 夹具：0/1/2 为冷方（AI_PLAYER_ID，己方），3/4/5 为暖方（敌人），空牌堆、满体力。
 */
import {
    BasicCardName, CardCategory, CardSuit, TrickCardName, ResponseType,
} from 'sgsoffline-shared'
import { buildMatch as mk, card, check, finishChecks } from '../harness'
import { respondSkillInteractions } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'

/** 3v3 夹具：0/1/2 己方，3/4/5 敌人，空牌堆、手牌清空、满体力。 */
const prep = (seed: number) => {
    const s: any = mk(['caocao', 'guojia', 'huatuo'], ['sunquan', 'zhenji', 'luzhi'], seed)
    s.activeGeneralIndex = 0
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.equip = {} as any; g.judgeZone = []
    }
    return s
}

/** 直接调 respondSkillInteractions，返回 payload（action / cardId / targetIndex）。 */
const interact = (s: any, type: ResponseType, ctx: Record<string, unknown>, targetIndex = 0): any => {
    const payload: any = {}
    respondSkillInteractions(s, AI_PLAYER_ID,
        { type, targetGeneralIndex: targetIndex } as any, ctx as any, targetIndex, payload, [], {})
    return payload
}

const slash = (id: string, suit: CardSuit, v: number) =>
    card(id, BasicCardName.ATTACK, suit, v)
const peach = (id: string) => card(id, BasicCardName.PEACH, CardSuit.HEART, 3)
const delayed = (id: string, name: TrickCardName, suit: CardSuit, v: number) =>
    card(id, name, suit, v, CardCategory.TRICK, { trickType: 'delayed' })

console.log('[策略增强 I：妙弦②按场面挑转化锦囊]')
{
    // 敌人有手牌/装备时优先顺手牵羊（拿敌方一张），不再固定无中生有。
    const s = prep(9601)
    s.generals[3].hand = [slash('mx-foe3', CardSuit.SPADE, 7)]
    const p = interact(s, ResponseType.SKILL_QICE_PICK, { skillId: 'ruanyu_miaoxian' })
    check('妙弦②：敌方有牌可拿时视为使用【顺手牵羊】',
        p.action === 'steal', JSON.stringify(p))
}
{
    // 敌人只有判定区延时牌（手牌/装备为空）时改过河拆桥，不强行点无目标锦囊。
    const s = prep(9602)
    s.generals[3].judgeZone = [delayed('mx-judge', TrickCardName.SUPPLY_SHORTAGE, CardSuit.CLUB, 3)]
    const p = interact(s, ResponseType.SKILL_QICE_PICK, { skillId: 'ruanyu_miaoxian' })
    check('妙弦②：敌人仅有判定区牌时视为使用【过河拆桥】',
        p.action === 'dismantle', JSON.stringify(p))
}
{
    // 敌人空手空装时退回无中生有（不需要点目标的稳收益）。
    const s = prep(9603)
    const p = interact(s, ResponseType.SKILL_QICE_PICK, { skillId: 'ruanyu_miaoxian' })
    check('妙弦②：无可取目标时仍用【无中生有】兜底',
        p.action === 'draw_two', JSON.stringify(p))
}

console.log('[策略增强 I：判定区多张延时牌按危险度挑]')
{
    // 队友判定区同时有闪电/乐不思蜀/兵粮寸断：优先解除最危险的闪电。
    const s = prep(9604)
    const ally = s.generals[1]
    ally.judgeZone = [
        delayed('mx-bing', TrickCardName.SUPPLY_SHORTAGE, CardSuit.CLUB, 3),
        delayed('mx-le', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6),
        delayed('mx-light', TrickCardName.LIGHTNING, CardSuit.SPADE, 1),
    ]
    const p = interact(s, ResponseType.TRICK_TARGET_CARD_PICK,
        { trickType: 'steal', targetIndex: 1 })
    check('顺/拆队友：优先挑走判定区最危险的【闪电】',
        p.action === 'judge' && p.cardId === 'mx-light', JSON.stringify(p))
}
{
    // 敌方手牌/装备为空、兜底处理判定区时：乐不思蜀比兵粮寸断更危险，优先拆乐。
    const s = prep(9605)
    const foe = s.generals[3]
    foe.judgeZone = [
        delayed('mx-bing2', TrickCardName.SUPPLY_SHORTAGE, CardSuit.CLUB, 3),
        delayed('mx-le2', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6),
    ]
    const p = interact(s, ResponseType.TRICK_TARGET_CARD_PICK,
        { trickType: 'dismantle', targetIndex: 3 })
    check('拆/顺敌方兜底：优先处理更危险的【乐不思蜀】',
        p.action === 'judge' && p.cardId === 'mx-le2', JSON.stringify(p))
}
{
    // 选备（杨艳）兜底：判定区有闪电与兵粮寸断时优先挑闪电。
    const s = prep(9606)
    const foe = s.generals[3]
    foe.judgeZone = [
        delayed('mx-bing3', TrickCardName.SUPPLY_SHORTAGE, CardSuit.CLUB, 3),
        delayed('mx-light3', TrickCardName.LIGHTNING, CardSuit.SPADE, 1),
    ]
    const p = interact(s, ResponseType.TRICK_TARGET_CARD_PICK,
        { trickType: 'xuanbei', targetIndex: 3 })
    check('选备：兜底挑判定区最危险的【闪电】',
        p.action === 'judge' && p.cardId === 'mx-light3', JSON.stringify(p))
}

console.log('[策略增强 I：忠勇追加杀按通用目标口径挑敌人]')
{
    // 候选首项是满血三手牌敌人、次项是残血空手敌人（1 号位队友不取）：
    // 按座次盲选会落到 3 号位，通用口径应优先残血空手的 4 号位。
    const s = prep(9607)
    s.generals[0].hand = [slash('zy-self', CardSuit.SPADE, 7)]
    s.generals[1].hand = [slash('zy-ally', CardSuit.SPADE, 7)]
    s.generals[3].hand = [slash('zy-f3a', CardSuit.SPADE, 7), slash('zy-f3b', CardSuit.CLUB, 8), slash('zy-f3c', CardSuit.SPADE, 9)]
    s.generals[4].hp = 1
    s.generals[4].hand = []
    const p = interact(s, ResponseType.SKILL_ZHONGYONG_SLASH,
        { candidateIndices: [1, 3, 4] })
    check('忠勇追加杀：只挑敌人并优先残血空手目标（4 号位）',
        p.action === 'slash' && p.targetIndex === 4, JSON.stringify(p))
}

console.log('[策略增强 I：反馈敌方手牌按价值挑而非随机]')
{
    // 反馈敌方：手牌有桃与普通杀时拿保留价值更高的桃，不再随机取一张。
    const s = prep(9608)
    const foe = s.generals[3]
    foe.hand = [slash('fk-slash', CardSuit.SPADE, 7), peach('fk-peach')]
    const p = interact(s, ResponseType.SKILL_FANKUI_PICK,
        { skillId: 'simayi_fankui', sourceGeneralIndex: 3 })
    check('反馈敌方：优先拿走保留价值更高的【桃】',
        p.cardId === 'fk-peach', JSON.stringify(p))
}

finishChecks('AI 策略增强 I')
