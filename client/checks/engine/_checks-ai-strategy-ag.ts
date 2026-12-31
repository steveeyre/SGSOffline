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
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, ResponseType, TrickCardName } from 'sgsoffline-shared'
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

// ── 并驱 / 燔心（SP诸葛亮）：声明与选人不再退回通用启发式 ──
console.log('[策略增强 AG：SP诸葛亮并驱声明 / 燔心选人]')
{
    const s = prep(9920)
    const owner = s.generals[0]
    owner.bingquTargetIndex = 3
    const pFoe = interact(s, ResponseType.SKILL_QICE_PICK,
        { skillId: 'zhugeliang_sp_bingqu_declare', zhugeliang_sp_bingqu_ownerIndex: 0 }, 0)
    check('并驱声明：对方是敌人时声明【铁索连环】', pFoe.action === 'iron_chain', JSON.stringify(pFoe))

    owner.bingquTargetIndex = 1
    const pAlly = interact(s, ResponseType.SKILL_QICE_PICK,
        { skillId: 'zhugeliang_sp_bingqu_declare', zhugeliang_sp_bingqu_ownerIndex: 0 }, 0)
    check('并驱声明：对方是队友时声明【无中生有】', pAlly.action === 'draw_two', JSON.stringify(pAlly))
}
{
    const s = prep(9921)
    // 队友满血满手牌，敌人血量手牌高低不同：燔心仍优先给敌人中更能攒暴怒/扛锦囊代价者
    s.generals[1].hp = 4
    s.generals[1].hand = [slash('fx-a1', CardSuit.SPADE, 3), slash('fx-a2', CardSuit.HEART, 4)]
    s.generals[3].hp = 3
    s.generals[3].hand = []
    s.generals[4].hp = 4
    s.generals[4].hand = [slash('fx-e1', CardSuit.CLUB, 5), slash('fx-e2', CardSuit.DIAMOND, 6)]
    const p = interact(s, ResponseType.SKILL_CHOOSE_TARGET,
        { skillId: 'zhugeliang_sp_fanxin_target', candidateIndices: [1, 2, 3, 4] }, 0)
    check('燔心选人：优先给敌人且按血量/手牌更厚者', p.targetIndex === 4, JSON.stringify(p))

    // 敌人全部死亡后回退给队友
    s.generals[3].alive = false
    s.generals[4].alive = false
    s.generals[5].alive = false
    const pAlly = interact(s, ResponseType.SKILL_CHOOSE_TARGET,
        { skillId: 'zhugeliang_sp_fanxin_target', candidateIndices: [1, 2] }, 0)
    check('燔心选人：无敌人时给血厚队友', pAlly.targetIndex === 1, JSON.stringify(pAlly))
}

// ── 荡尘（星丁奉）：集火有手牌的敌人，交牌/弃牌只走 1 张（X=1） ──
console.log('[策略增强 AG：星丁奉荡尘]')
{
    const s = prep(9922)
    s.generals[3].hand = [slash('dc-pre', CardSuit.SPADE, 4)]
    const pConfirm = confirm(s, 'dingfeng_xing_dangchen')
    check('荡尘确认：有人可交牌时发动', pConfirm.action === 'confirm', JSON.stringify(pConfirm))

    s.generals[1].hand = []
    s.generals[2].hand = []
    s.generals[3].hp = 2
    s.generals[3].hand = [slash('dc-e1', CardSuit.SPADE, 4)]
    s.generals[4].hp = 4
    s.generals[4].hand = [slash('dc-e2', CardSuit.HEART, 5), slash('dc-e3', CardSuit.CLUB, 6)]
    const pTarget = interact(s, ResponseType.SKILL_CHOOSE_TARGET,
        { skillId: 'dingfeng_xing_dangchen_target', candidateIndices: [1, 2, 3, 4] }, 0)
    check('荡尘选目标：优先残血且有手牌的敌人', pTarget.targetIndex === 3, JSON.stringify(pTarget))

    const giver = s.generals[3]
    giver.hand = [dodge('dc-hi', CardSuit.HEART, 9), slash('dc-lo', CardSuit.SPADE, 3)]
    const pGive = interact(s, ResponseType.SKILL_PICK_CARD,
        { skillId: 'dingfeng_xing_dangchen_give' }, 3)
    check('荡尘交牌：只交 1 张最低价值牌', Array.isArray(pGive.cardIds) && pGive.cardIds.length === 1 && pGive.cardIds[0] === 'dc-lo', JSON.stringify(pGive))

    const owner = s.generals[0]
    owner.hand = [dodge('dc-o', CardSuit.HEART, 8), slash('dc-o2', CardSuit.CLUB, 2)]
    const pDiscard = interact(s, ResponseType.SKILL_PICK_CARD,
        { skillId: 'dingfeng_xing_dangchen_discard', dingfeng_xing_dangchen_max: 2 }, 0)
    check('荡尘弃牌：只弃 1 张最低价值牌（X=1 稳定倍数）', Array.isArray(pDiscard.cardIds) && pDiscard.cardIds.length === 1 && pDiscard.cardIds[0] === 'dc-o2', JSON.stringify(pDiscard))
}

// ── 匡弼（界孙登）：选有牌队友配合刷牌，队友只放低价值牌、不掏空残血单牌 ──
console.log('[策略增强 AG：界孙登匡弼]')
{
    const s = prep(9923)
    s.generals[1].hand = [slash('kb-a1', CardSuit.SPADE, 3)]
    const pConfirm = confirm(s, 'sundeng_jie_kuangbi')
    check('匡弼确认：有可配合队友时发动', pConfirm.action === 'use', JSON.stringify(pConfirm))

    s.generals[1].hp = 2
    s.generals[1].hand = [dodge('kb-low', CardSuit.HEART, 2)]
    s.generals[2].hp = 4
    s.generals[2].hand = [slash('kb-h1', CardSuit.SPADE, 3), slash('kb-h2', CardSuit.CLUB, 4)]
    s.generals[3].hp = 3
    s.generals[3].hand = [slash('kb-en', CardSuit.SPADE, 5), slash('kb-en2', CardSuit.CLUB, 6), slash('kb-en3', CardSuit.DIAMOND, 7)]
    const pTarget = interact(s, ResponseType.SKILL_CHOOSE_TARGET,
        { skillId: 'sundeng_jie_kuangbi_target', candidateIndices: [1, 2, 3, 4] }, 0)
    check('匡弼选目标：避开残血单牌队友，优先手牌多的队友', pTarget.targetIndex === 2, JSON.stringify(pTarget))

    const owner = s.generals[0]
    owner.kuangbiJieTargetIndex = 1
    const pPick = interact(s, ResponseType.SKILL_PICK_CARD,
        { skillId: 'sundeng_jie_kuangbi_pick' }, 1)
    check('匡弼放牌：残血只剩单牌的队友不掏空（不给牌）',
        !pPick.cardIds || pPick.cardIds.length === 0, JSON.stringify(pPick))

    const mate = s.generals[2]
    mate.hp = 4
    mate.hand = [
        dodge('kb-m1', CardSuit.HEART, 2),
        slash('kb-m2', CardSuit.SPADE, 3),
        slash('kb-m3', CardSuit.CLUB, 4),
        slash('kb-m4', CardSuit.DIAMOND, 5),
    ]
    owner.kuangbiJieTargetIndex = 2
    const pPick2 = interact(s, ResponseType.SKILL_PICK_CARD,
        { skillId: 'sundeng_jie_kuangbi_pick' }, 2)
    check('匡弼放牌：健康队友只放至多3张最低价值牌',
        Array.isArray(pPick2.cardIds) && pPick2.cardIds.length === 3 && !pPick2.cardIds.includes('kb-m1'), JSON.stringify(pPick2))
}

// ── 魅步 / 穆穆（SP孙鲁育）：对敌方施压、弃敌方装备换杀次数、缺防具时拿防具 ──
console.log('[策略增强 AG：SP孙鲁育魅步 / 穆穆]')
{
    const s = prep(9924)
    s.generals[0].hand = [slash('mb-own', CardSuit.SPADE, 3), dodge('mb-d', CardSuit.HEART, 6)]
    const pFoe = (() => {
        const payload: any = {}
        respondSkillActivateConfirm(s, AI_PLAYER_ID,
            { skillId: 'sunluyu_sp_meibu', sunluyu_sp_meibu_targetIndex: 3 } as any, 0, payload)
        return payload
    })()
    check('魅步确认：对敌方出牌阶段发动止息', pFoe.action === 'confirm', JSON.stringify(pFoe))

    const pAlly = (() => {
        const payload: any = {}
        respondSkillActivateConfirm(s, AI_PLAYER_ID,
            { skillId: 'sunluyu_sp_meibu', sunluyu_sp_meibu_targetIndex: 1 } as any, 0, payload)
        return payload
    })()
    check('魅步确认：不对队友发动止息', pAlly.action === 'decline' || !pAlly.action, JSON.stringify(pAlly))

    const pMbPick = interact(s, ResponseType.SKILL_PICK_CARD, { skillId: 'sunluyu_sp_meibu_pick' }, 0)
    check('魅步弃牌：弃最低价值牌', Array.isArray(pMbPick.cardIds) && pMbPick.cardIds.length === 1 && pMbPick.cardIds[0] === 'mb-own', JSON.stringify(pMbPick))

    const s2 = prep(9925)
    const me = s2.generals[0]
    me.equip = {} as any
    me.hand = [dodge('mm-h1', CardSuit.HEART, 4), dodge('mm-h2', CardSuit.CLUB, 5)]
    s2.generals[3].equip = { armor: card('mm-a1', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT) } as any
    const opts = [{ action: 'discard' }, { action: 'gain' }, { action: 'decline' }]
    const pDiscard = (() => {
        const payload: any = {}
        respondSkillActivateConfirm(s2, AI_PLAYER_ID,
            { skillId: 'sunluyu_sp_mumu', options: opts } as any, 0, payload)
        return payload
    })()
    check('穆穆确认：有敌方装备且手牌够时选择弃置（杀次数+1）', pDiscard.action === 'discard', JSON.stringify(pDiscard))

    const pTarget = interact(s2, ResponseType.SKILL_CHOOSE_TARGET,
        { skillId: 'sunluyu_sp_mumu', sunluyu_sp_mumu_action: 'discard', candidateIndices: [1, 2, 3, 4] }, 0)
    check('穆穆选目标：弃装备优先敌人', pTarget.targetIndex === 3, JSON.stringify(pTarget))

    const pEquipPick = interact(s2, ResponseType.SKILL_PICK_CARD,
        { skillId: 'sunluyu_sp_mumu_pick', areaOwnerIndex: 3, sunluyu_sp_mumu_action: 'discard' }, 0)
    check('穆穆弃装备：选最高价值装备', Array.isArray(pEquipPick.cardIds) && pEquipPick.cardIds[0] === 'mm-a1', JSON.stringify(pEquipPick))

    const pZhixi = interact(s2, ResponseType.SKILL_PICK_CARD, { skillId: 'sunluyu_sp_zhixi_pick' }, 0)
    check('止息弃牌：弃最低价值手牌', Array.isArray(pZhixi.cardIds) && pZhixi.cardIds.length === 1, JSON.stringify(pZhixi))
}

// ── 英博（谋吕蒙）：不可响应伤害牌结算后优先交给缺牌队友/菜刀，不给敌方 ──
console.log('[策略增强 AG：谋吕蒙英博]')
{
    const s = prep(9926)
    s.generals[1].hand = [slash('yb-a1', CardSuit.SPADE, 3), slash('yb-a2', CardSuit.HEART, 4), slash('yb-a3', CardSuit.CLUB, 5)]
    s.generals[2].hand = [slash('yb-b1', CardSuit.DIAMOND, 6)]
    s.generals[3].hand = []
    const p = interact(s, ResponseType.SKILL_CHOOSE_TARGET,
        { skillId: 'lvmeng_mou_yingbo', candidateIndices: [1, 2, 3] }, 0)
    check('英博交牌：优先缺牌队友而不是敌人（哪怕敌人手牌更少）', p.targetIndex === 2, JSON.stringify(p))

    s.generals[1].alive = false
    s.generals[2].alive = false
    const pNoAlly = interact(s, ResponseType.SKILL_CHOOSE_TARGET,
        { skillId: 'lvmeng_mou_yingbo', candidateIndices: [3, 4, 5] }, 0)
    check('英博交牌：无队友时放弃，不把伤害牌交给敌方', pNoAlly.action === 'decline' || pNoAlly.targetIndex === undefined, JSON.stringify(pNoAlly))
}

// ── 激峭 / 凶疑（孙翊）：选牌凑平红黑、低血不冒险、限定技必发动 ──
console.log('[策略增强 AG：孙翊激峭 / 凶疑]')
{
    const s = prep(9927)
    s.generals[0].hp = 2
    check('激峭确认：血量≥2时发动', confirm(s, 'sunyi_jiqiao').action === 'confirm')
    s.generals[0].hp = 1
    check('激峭确认：1血不冒险发动', confirm(s, 'sunyi_jiqiao').action !== 'confirm')
    check('凶疑确认：濒死限定技必发动', confirm(s, 'sunyi_xiongyi').action === 'confirm')

    s.generals[0].sunyiJiqiaoCards = [
        card('jq-r1', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('jq-r2', BasicCardName.ATTACK, CardSuit.DIAMOND, 8),
        card('jq-b1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
    ] as any
    const p = interact(s, ResponseType.SKILL_PICK_CARD, { skillId: 'sunyi_jiqiao' }, 0)
    check('激峭选牌：抽掉红牌使剩余红黑相等（而非随机）',
        Array.isArray(p.cardIds) && (p.cardIds[0] === 'jq-r1' || p.cardIds[0] === 'jq-r2'), JSON.stringify(p))
}

// ── 同礼 / 奢葬（张璇）：确认层一律发动 ──
console.log('[策略增强 AG：张璇同礼 / 奢葬]')
{
    const s = prep(9928)
    check('同礼确认：额外执行纯收益，发动', confirm(s, 'zhangxuan_tongli_confirm').action === 'confirm')
    check('奢葬确认：濒死每轮一次摸四花色，发动', confirm(s, 'zhangxuan_shezang_confirm').action === 'confirm')
}

// ── 集军 / 方统（张梁）：判定走“方”、凑 36 点打 3 伤、否则只移 1 张最低点数 ──
console.log('[策略增强 AG：张梁集军 / 方统]')
{
    const s = prep(9929)
    const zl = s.generals[0]
    zl.maxHp = 4
    zl.hp = 4
    check('集军确认：判定纯收益发动', confirm(s, 'zhangliang_jijun').action === 'yes')
    zl.hand = [slash('zl-h1', CardSuit.HEART, 4), slash('zl-h2', CardSuit.CLUB, 5)]
    check('方统确认：有手牌即发动', confirm(s, 'zhangliang_fangtong').action === 'yes')

    const pPlace = (() => {
        const payload: any = {}
        s.discard.push(card('zl-j1', BasicCardName.DODGE, CardSuit.HEART, 7))
        respondSkillActivateConfirm(s, AI_PLAYER_ID,
            { skillId: 'zhangliang_jijun_place', zhangliang_jijun_placeId: 'zl-j1' } as any, 0, payload)
        return payload
    })()
    check('集军判定牌：手牌充裕时置于武将牌上作“方”', pPlace.action === 'fang', JSON.stringify(pPlace))

    zl.hand = [slash('zl-put-low', CardSuit.CLUB, 3), slash('zl-put-ten', CardSuit.HEART, 10)]
    zl.zhangliangFang = [
        card('zl-f13a', BasicCardName.ATTACK, CardSuit.SPADE, 13),
        card('zl-f13b', BasicCardName.ATTACK, CardSuit.CLUB, 13),
    ] as any
    const pPut = interact(s, ResponseType.SKILL_PICK_CARD, { skillId: 'zhangliang_fangtong_put' }, 0)
    check('方统置牌：优先选能与已有“方”凑成 36 点的牌（10）', Array.isArray(pPut.cardIds) && pPut.cardIds[0] === 'zl-put-ten', JSON.stringify(pPut))

    s.generals[1].hp = 1
    s.generals[3].hp = 3
    s.generals[4].hp = 2
    const pTarget = interact(s, ResponseType.SKILL_CHOOSE_TARGET,
        { skillId: 'zhangliang_fangtong_target', candidateIndices: [1, 3, 4] }, 0)
    check('方统选目标：只打敌人且优先残血', pTarget.targetIndex === 4, JSON.stringify(pTarget))

    zl.zhangliangFang = [
        card('zl-r13', BasicCardName.ATTACK, CardSuit.SPADE, 13),
        card('zl-r13b', BasicCardName.ATTACK, CardSuit.CLUB, 13),
        card('zl-r6', BasicCardName.ATTACK, CardSuit.HEART, 6),
        card('zl-r4', BasicCardName.ATTACK, CardSuit.DIAMOND, 4),
    ] as any
    const opts36 = (zl.zhangliangFang as any[]).map((c: any) => ({ action: `card:${c.id}` })).concat([{ action: 'stop' }])
    const pRemove36 = (() => {
        const payload: any = {}
        respondSkillActivateConfirm(s, AI_PLAYER_ID,
            { skillId: 'zhangliang_fangtong_remove', options: opts36, zhangliang_fangtong_removedSum: 0, zhangliang_fangtong_removedCount: 0 } as any, 0, payload)
        return payload
    })()
    check('方统移去：存在凑 36 点的组合时先移去该组合中的牌',
        typeof pRemove36.action === 'string' && pRemove36.action.startsWith('card:'), JSON.stringify(pRemove36))

    const optsNo36 = [
        { action: 'card:zl-r13' }, { action: 'card:zl-r4' }, { action: 'stop' },
    ]
    zl.zhangliangFang = [
        card('zl-r13', BasicCardName.ATTACK, CardSuit.SPADE, 13),
        card('zl-r4', BasicCardName.ATTACK, CardSuit.DIAMOND, 4),
    ] as any
    const pRemoveLow = (() => {
        const payload: any = {}
        respondSkillActivateConfirm(s, AI_PLAYER_ID,
            { skillId: 'zhangliang_fangtong_remove', options: optsNo36, zhangliang_fangtong_removedSum: 0, zhangliang_fangtong_removedCount: 0 } as any, 0, payload)
        return payload
    })()
    check('方统移去：凑不到 36 且尚未移牌时只移 1 张最低点数', pRemoveLow.action === 'card:zl-r4', JSON.stringify(pRemoveLow))

    const pRemoveStop = (() => {
        const payload: any = {}
        respondSkillActivateConfirm(s, AI_PLAYER_ID,
            { skillId: 'zhangliang_fangtong_remove', options: optsNo36, zhangliang_fangtong_removedSum: 4, zhangliang_fangtong_removedCount: 1 } as any, 0, payload)
        return payload
    })()
    check('方统移去：已移过牌且凑不到 36 时立即结算（stop）', pRemoveStop.action === 'stop', JSON.stringify(pRemoveStop))
}

// ── 断津 / 慨公（骥李典）：只拆敌人、慨公优先换敌方手牌并保留关键牌 ──
console.log('[策略增强 AG：骥李典断津 / 慨公]')
{
    const s = prep(9930)
    const confirmCtx = (ctx: any) => {
        const payload: any = {}
        respondSkillActivateConfirm(s, AI_PLAYER_ID, ctx, 0, payload)
        return payload
    }
    s.generals[3].hand = [slash('dj-en', CardSuit.SPADE, 4)]
    check('断津确认：候选只有队友时不发动',
        confirmCtx({ skillId: 'lidian_ji_duanjin', lidian_ji_duanjin_candidateIndices: [1] }).action !== 'confirm')
    check('断津确认：候选含敌人时发动',
        confirmCtx({ skillId: 'lidian_ji_duanjin', lidian_ji_duanjin_candidateIndices: [1, 3] }).action === 'confirm')

    s.generals[3].equip = { weapon: card('dj-w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT) } as any
    s.generals[4].hand = [slash('dj-e4a', CardSuit.CLUB, 3), slash('dj-e4b', CardSuit.HEART, 4)]
    const pTarget = interact(s, ResponseType.SKILL_CHOOSE_TARGET,
        { skillId: 'lidian_ji_duanjin', candidateIndices: [1, 3, 4] }, 0)
    check('断津选目标：优先有装备的敌人', pTarget.targetIndex === 3, JSON.stringify(pTarget))

    const pPick = interact(s, ResponseType.SKILL_PICK_CARD,
        { skillId: 'lidian_ji_duanjin', areaOwnerIndex: 3 }, 0)
    check('断津选牌：优先拆敌方关键装备', Array.isArray(pPick.cardIds) && pPick.cardIds[0] === 'dj-w', JSON.stringify(pPick))

    check('慨公确认：对方是敌人且有手牌时选择换其手牌',
        confirmCtx({ skillId: 'lidian_ji_kaigong', lidian_ji_kaigong_otherIndex: 3 }).action === 'other')
    s.generals[3].hand = []
    s.generals[0].hand = [slash('kg-low', CardSuit.SPADE, 2)]
    check('慨公确认：敌方无手牌时，自己手里有低价值牌才换自己的',
        confirmCtx({ skillId: 'lidian_ji_kaigong', lidian_ji_kaigong_otherIndex: 3 }).action === 'self')
    s.generals[0].hand = [dodge('kg-key', CardSuit.HEART, 2)]
    check('慨公确认：只有关键防御牌时不换', confirmCtx({ skillId: 'lidian_ji_kaigong', lidian_ji_kaigong_otherIndex: 3 }).action !== 'self'
        && confirmCtx({ skillId: 'lidian_ji_kaigong', lidian_ji_kaigong_otherIndex: 3 }).action !== 'other')

    s.generals[0].hand = [
        slash('kg-p1', CardSuit.SPADE, 3),
        slash('kg-p2', CardSuit.CLUB, 4),
        dodge('kg-p3', CardSuit.HEART, 5),
    ]
    const pKgPick = interact(s, ResponseType.SKILL_PICK_CARD, { skillId: 'lidian_ji_kaigong_pick' }, 0)
    check('慨公选牌：只换低价值牌，不换【闪】', Array.isArray(pKgPick.cardIds) && pKgPick.cardIds.length === 2
        && !pKgPick.cardIds.includes('kg-p3'), JSON.stringify(pKgPick))

    s.generals[0].hand = [
        slash('kg-u1', CardSuit.SPADE, 7),
        card('kg-u2', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT),
    ] as any
    const pKgUse = confirmCtx({ skillId: 'lidian_ji_kaigong_use', options: [{ action: 'use:kg-u1' }, { action: 'use:kg-u2' }, { action: 'decline' }] })
    check('慨公追加使用：优先出【杀】/伤害牌', pKgUse.action === 'use:kg-u1', JSON.stringify(pKgUse))
}

// ── 袭爵（张虎乐綝）：突袭/骁果复用分支需按“爵”和基本牌代价判断 ──
console.log('[策略增强 AG：张虎乐綝袭爵复用 AI]')
{
    const s = prep(9941)
    const self = s.generals[0]
    const foe = s.generals[3]
    const confirmCtx = (ctx: any) => {
        const payload: any = {}
        respondSkillActivateConfirm(s, AI_PLAYER_ID, ctx, 0, payload)
        return payload
    }
    self.hand = [slash('xj-s', CardSuit.SPADE, 7)]
    foe.hand = [slash('xj-f', CardSuit.CLUB, 5)]
    self.jueMarks = 0
    check('袭爵突袭：没有“爵”时不发动',
        confirmCtx({ skillId: 'zhangliao_tuxi', xijueCost: true, maxTargets: 2 }).action !== 'confirm')
    self.jueMarks = 1
    const pTuxi = confirmCtx({ skillId: 'zhangliao_tuxi', xijueCost: true, maxTargets: 2 })
    check('袭爵突袭：有“爵”时抢敌人手牌',
        pTuxi.action === 'confirm' && Array.isArray(pTuxi.targetIndices) && pTuxi.targetIndices.includes(3),
        JSON.stringify(pTuxi))

    check('袭爵骁果：有“爵”且有基本牌时对敌人发动',
        confirmCtx({ skillId: 'yuejin_xiaoguo', xijueCost: true, yuejin_xiaoguo_targetIndex: 3,
            candidateCardIds: ['xj-s'] }).action === 'confirm')
    self.jueMarks = 0
    check('袭爵骁果：没有“爵”时不发动',
        confirmCtx({ skillId: 'yuejin_xiaoguo', xijueCost: true, yuejin_xiaoguo_targetIndex: 3,
            candidateCardIds: ['xj-s'] }).action !== 'confirm')
    self.jueMarks = 1
    self.hand = [duel('xj-trick', CardSuit.HEART, 6)]
    check('袭爵骁果：没有基本牌作代价时不发动',
        confirmCtx({ skillId: 'yuejin_xiaoguo', xijueCost: true, yuejin_xiaoguo_targetIndex: 3,
            candidateCardIds: [] }).action !== 'confirm')
}

// ── 铸币（刘巴）：下一名摸牌的是自己/队友才置顶【无中生有】 ──
console.log('[策略增强 AG：刘巴铸币确认]')
{
    const s = prep(9942)
    const confirmCtx = (ctx: any) => {
        const payload: any = {}
        respondSkillActivateConfirm(s, AI_PLAYER_ID, ctx, 0, payload)
        return payload
    }
    s.activeGeneralIndex = 0
    check('铸币：下一名摸牌的是队友时发动',
        confirmCtx({ skillId: 'liuba_zhubi' }).action === 'confirm')
    s.activeGeneralIndex = 2
    check('铸币：下一名摸牌的是敌人时放弃',
        confirmCtx({ skillId: 'liuba_zhubi' }).action !== 'confirm')
}

finishChecks('AI 策略增强 AG')
