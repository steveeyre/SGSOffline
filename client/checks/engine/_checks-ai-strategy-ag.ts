/**
 * AI 策略增强 AG：说盟拼点出牌评分 + 秘计交牌目标口径。
 *
 * 归属源码：
 *  - client/src/engine/ai-respond/shared.ts（说盟拼点评分 shuomengPindianScore /
 *    pickShuomengPindianCard，选牌层与确认层共用）
 *  - client/src/engine/ai-respond-branches.ts（SKILL_SHUOMENG_CARD / SKILL_MIJI_GIVE 分支）
 *  - client/src/engine/ai-respond/skill-activate-confirm.ts（sunqian_shuomeng / wangyi_miji_give 确认层）
 *
 * 全部固定种子 / 固定手牌，不依赖随机。AI 侧直接调 respondSkillInteractions /
 * respondSkillActivateConfirm 取 payload。夹具：0/1/2 冷方（AI_PLAYER_ID，己方），
 * 3/4/5 暖方（敌人），空牌堆、满体力。
 */
import { BasicCardName, CardCategory, CardSuit, ResponseType, TrickCardName } from 'sgsoffline-shared'
import { buildMatch as mk, card, check, finishChecks } from '../harness'
import { respondSkillActivateConfirm, respondSkillInteractions } from '../../src/engine/ai-respond-branches'
import { pickShuomengPindianCard } from '../../src/engine/ai-respond/shared'
import { AI_PLAYER_ID } from '../../src/engine/local-match'

/** 按 generalId 定位座位（buildMatch 按座次排序，座位号不与入参顺序绑定）。 */
const seatOf = (s: any, id: string) => s.generals.findIndex((g: any) => g.generalId === id)

/** 3v3 夹具：冷方（AI_PLAYER_ID）= 曹操 / 华佗 / 界邓艾；华佗白板无加权，邓艾屯田加权。 */
const prep = (seed: number) => {
    const s: any = mk(['sunquan', 'zhenji', 'luzhi'], ['caocao', 'huatuo', 'dengai'], seed)
    s.activeGeneralIndex = 0
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.equip = {} as any; g.judgeZone = []
    }
    // 确认层的拼点守卫要求牌堆非空；放两张废牌兜底，不参与手牌评分。
    s.deck = [
        card('ag-deck-a', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('ag-deck-b', BasicCardName.DODGE, CardSuit.SPADE, 3),
    ]
    return s
}

/** 直接调 respondSkillInteractions，返回 payload。 */
const interact = (s: any, type: ResponseType, ctx: Record<string, unknown>, targetIndex = 0): any => {
    const payload: any = {}
    respondSkillInteractions(s, AI_PLAYER_ID,
        { type, targetGeneralIndex: targetIndex } as any, ctx as any, targetIndex, payload, [], {})
    return payload
}

/** 直接调 respondSkillActivateConfirm，返回 payload。 */
const confirm = (s: any, skillId: string, targetIndex = 0): any => {
    const payload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId } as any, targetIndex, payload)
    return payload
}

const slash = (id: string, suit: CardSuit, v: number) =>
    card(id, BasicCardName.ATTACK, suit, v)
const dodge = (id: string, suit: CardSuit, v: number) =>
    card(id, BasicCardName.DODGE, suit, v)
const peach = (id: string) => card(id, BasicCardName.PEACH, CardSuit.HEART, 3)
const duel = (id: string, suit: CardSuit, v: number) =>
    card(id, TrickCardName.DUEL, suit, v, CardCategory.TRICK)

// ── 说盟：拼点选牌兼顾赢面与保留价值，不再固定出最大点数 ──
console.log('[策略增强 AG：说盟拼点——评分兼顾赢面与保留价值]')

{
    // ① 同点数：低成本牌优先（杀保留值 80 < 闪 90），先出杀，不把闪亮出去。
    const s = prep(9901)
    s.generals[0].hand = [slash('sm-spade', CardSuit.SPADE, 7), dodge('sm-heart', CardSuit.HEART, 7)]
    const p = interact(s, ResponseType.SKILL_SHUOMENG_CARD, { phase: 'first', opponentIndex: 3 })
    check('说盟：同点数优先出保留价值低的杀，保留闪',
        p.cardId === 'sm-spade', JSON.stringify(p))
}
{
    // ② 高价值大牌保留：桃点数 9 比杀 8 大，但桃保留值 100 成本过高；评分后出杀，桃留着。
    const s = prep(9902)
    s.generals[0].hand = [
        slash('sm-slash-big', CardSuit.SPADE, 8),
        card('sm-peach', BasicCardName.PEACH, CardSuit.HEART, 9),
    ]
    const p = interact(s, ResponseType.SKILL_SHUOMENG_CARD, { phase: 'first', opponentIndex: 3 })
    check('说盟：桃保留价值过高时留桃，拼点出低成本杀',
        p.cardId === 'sm-slash-big', JSON.stringify(p))
}
{
    // ③ 大点废牌（决斗 72）比小点关键牌（闪 90）成本更低：出决斗，保留闪。
    const s = prep(9903)
    s.generals[0].hand = [duel('sm-duel', CardSuit.CLUB, 9), dodge('sm-dodge', CardSuit.DIAMOND, 8)]
    const p = interact(s, ResponseType.SKILL_SHUOMENG_CARD, { phase: 'first', opponentIndex: 3 })
    check('说盟：大点废牌优先于小点关键牌',
        p.cardId === 'sm-duel', JSON.stringify(p))
}
{
    // ④ 选牌与共享函数一致：payload 选中的牌就是 pickShuomengPindianCard 取到的那张。
    const s = prep(9904)
    s.generals[0].hand = [
        slash('sm-mix-a', CardSuit.SPADE, 6),
        dodge('sm-mix-b', CardSuit.HEART, 10),
        duel('sm-mix-c', CardSuit.CLUB, 9),
    ]
    const self = s.generals[0]
    const expected = pickShuomengPindianCard(self.hand, self)
    const p = interact(s, ResponseType.SKILL_SHUOMENG_CARD, { phase: 'first', opponentIndex: 3 })
    check('说盟：出牌分支选中的牌与共享评分函数一致',
        p.cardId === expected?.id, JSON.stringify({ picked: p.cardId, expected: expected?.id }))
}

console.log('[策略增强 AG：说盟确认层——按实际选中的牌估胜算，口径与选牌一致]')

{
    // ① 手里有 K（≥12）：基本稳赢，确认发动。
    const s = prep(9905)
    s.generals[0].hand = [slash('sm-k', CardSuit.SPADE, 13), slash('sm-small', CardSuit.CLUB, 4)]
    const p = confirm(s, 'sunqian_shuomeng')
    check('说盟：有 Q/K 时确认拼点（稳赢换无中生有）',
        p.action === 'confirm', JSON.stringify(p))
}
{
    // ② 口径（作者确认）：全是小牌大概率拼输，但只要自己不是被集火对象（体力健康）且手牌 ≥2 张，
    //    拼点本身能消耗对手一张牌、结果牌再传给队友，输了也只亏一张 → 仍可发动（不再因是桃/闪而保留）。
    const s = prep(9906)
    s.generals[0].hand = [peach('sm-peach-a'), dodge('sm-dodge-b', CardSuit.HEART, 7)]
    const p = confirm(s, 'sunqian_shuomeng')
    check('说盟：满血非集火对象时即便全是防御牌也可以拼',
        p.action === 'confirm', JSON.stringify(p))
}
{
    // ③ 低血量（被集火风险高）且牌不够大： fallback 不试，放弃发动。
    const s = prep(9907)
    s.generals[0].hp = s.generals[0].maxHp - 2
    s.generals[0].hand = [slash('sm-low', CardSuit.SPADE, 9), slash('sm-low2', CardSuit.CLUB, 5)]
    const p = confirm(s, 'sunqian_shuomeng')
    check('说盟：残血且牌不稳赢时放弃拼点',
        p.action === 'decline', JSON.stringify(p))
}
{
    // ④ 满血、两张牌、选中的是低成本杀：输了也只亏一张废牌，可以试。
    const s = prep(9908)
    s.generals[0].hand = [slash('miji-ok-a', CardSuit.SPADE, 8), slash('miji-ok-b', CardSuit.CLUB, 4)]
    const p = confirm(s, 'sunqian_shuomeng')
    check('说盟：满血且牌低成本时可以试拼点',
        p.action === 'confirm', JSON.stringify(p))
}

// ── 秘计：绝不资敌；队友按缺牌 / 用牌能力排序，无队友 decline ──
console.log('[策略增强 AG：秘计交牌——只给队友，缺牌 / 用牌强优先]')

{
    // ① 绝不选敌人：队友手牌多、敌人手牌少，仍选队友。
    const s = prep(9911)
    const h = seatOf(s, 'huatuo'), e = seatOf(s, 'sunquan')
    s.generals[h].hand = [slash('mj-ally-1', CardSuit.SPADE, 3), slash('mj-ally-2', CardSuit.CLUB, 4), slash('mj-ally-3', CardSuit.HEART, 5)]
    s.generals[e].hand = []
    const p = interact(s, ResponseType.SKILL_MIJI_GIVE, { phase: 'target', candidateIndices: [h, e] })
    check('秘计：敌人手牌再少也不交，只选队友',
        p.targetIndex === h, JSON.stringify(p))
}
{
    // ② 缺牌优先：屯田队友空手、白板队友三张牌，交给空手的队友。
    const s = prep(9912)
    const d = seatOf(s, 'dengai'), h = seatOf(s, 'huatuo')
    s.generals[d].hand = []
    s.generals[h].hand = [slash('mj-full-1', CardSuit.SPADE, 3), slash('mj-full-2', CardSuit.CLUB, 4), slash('mj-full-3', CardSuit.HEART, 5)]
    const p = interact(s, ResponseType.SKILL_MIJI_GIVE, { phase: 'target', candidateIndices: [d, h] })
    check('秘计：手牌少的队友优先（缺牌优先）',
        p.targetIndex === d, JSON.stringify(p))
}
{
    // ③ 手牌数并列：白板华佗与屯田邓艾同手牌数，屯田（用牌能力强，lossBenefit>0）优先。
    const s = prep(9913)
    const d = seatOf(s, 'dengai'), h = seatOf(s, 'huatuo')
    s.generals[h].hand = [slash('mj-huatuo-1', CardSuit.CLUB, 4)]
    s.generals[d].hand = [slash('mj-dengai-1', CardSuit.SPADE, 3)]
    const p = interact(s, ResponseType.SKILL_MIJI_GIVE, { phase: 'target', candidateIndices: [h, d] })
    check('秘计：同手牌数时用牌能力强（屯田）的队友优先',
        p.targetIndex === d, JSON.stringify(p))
}
{
    // ④ 无队友：盟友全部阵亡，候选只剩敌人，decline 不资敌。
    const s = prep(9914)
    s.generals[seatOf(s, 'huatuo')].alive = false
    s.generals[seatOf(s, 'dengai')].alive = false
    s.generals[3].hand = [slash('mj-foe-1', CardSuit.SPADE, 3)]
    const p = interact(s, ResponseType.SKILL_MIJI_GIVE, { phase: 'target', candidateIndices: [1, 2, 3, 4, 5] })
    check('秘计：无队友可交时放弃交牌，不把牌交给敌人',
        p.action === 'decline' && p.targetIndex === undefined, JSON.stringify(p))
}
{
    // ⑤ 确认层一致：有可交队友 → confirm；无队友 → decline。
    const sAlly = prep(9915)
    const h = seatOf(sAlly, 'huatuo')
    sAlly.generals[h].hand = [slash('mj-c-ally', CardSuit.SPADE, 3)]
    const pAlly = confirm(sAlly, 'wangyi_miji_give')
    check('秘计确认：有可交队友时确认交牌',
        pAlly.action === 'confirm', JSON.stringify(pAlly))

    const sFoe = prep(9916)
    sFoe.generals[seatOf(sFoe, 'huatuo')].alive = false
    sFoe.generals[seatOf(sFoe, 'dengai')].alive = false
    sFoe.generals[3].hand = [slash('mj-c-foe', CardSuit.SPADE, 3)]
    const pFoe = confirm(sFoe, 'wangyi_miji_give')
    check('秘计确认：无队友时放弃交牌（不资敌）',
        pFoe.action === 'decline', JSON.stringify(pFoe))
}

finishChecks('AI 策略增强 AG')
