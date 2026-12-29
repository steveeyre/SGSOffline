/**
 * 乱斗池非族系·回复/急救主题（第九批）：司马朗 / 界吴国太 / 闪赵云
 *
 * 对照 docs/handbook/annotations/groups/{simalang,wuguotai_jie,zhaoyun_shan}.json：
 * - 闪赵云【龙临】：只在“该角色自己的出牌阶段内”第一次使用【杀】时触发（回合外响应杀/借刀/南蛮等无效）；
 *   AI 弃牌费用可手牌或装备合计判断。
 * - 界吴国太【甘露】AI：装备差超过已损体力要弃两张手牌，手牌<3 或残血（hp≤1）时不硬换；
 *   【补益】AI：只有濒死角色手牌含非基本牌时才发动（全是基本牌展示无效）。
 * - 司马朗【去疾】AI：己方有伤员即可发动（不再要求己方伤员数≥敌方伤员数）；残血（hp≤2）选牌
 *   优先非黑牌组合，避免自损进濒死；手牌+装备合计≥3 即可考虑支付。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, Faction, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { triggerLonglin } from '../../src/engine/game-actions/card-play-tail'
import { respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { listPlayOptions } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

const eq = (id: string, slot: EquipSlot = EquipSlot.WEAPON, value = 5): any =>
    card(id, slot === EquipSlot.WEAPON ? EquipmentCardName.KYLIN_BOW : EquipmentCardName.EIGHT_TRIGRAMS,
        CardSuit.DIAMOND, value, CardCategory.EQUIPMENT, { equipSlot: slot, attackRange: 5 })

console.log('[乱斗池非族系·回复/急救主题）]')

// ── 闪赵云 · 龙临 ──
{
    const s = build(['zhaoyun_shan', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 9101)
    const zy = s.generals[3]
    const atk = s.generals[0]
    s.turnSerial = 9101
    s.pendingResponseQueue = []
    zy.hand = [
        card('ll-a', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ll-b', BasicCardName.ATTACK, CardSuit.CLUB, 4),
    ]
    // 不是使用者的出牌阶段（如回合外响应杀/借刀/南蛮）：不触发
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    atk.longlinUsedSerial = undefined
    triggerLonglin(s, atk, card('ll-slash-out', BasicCardName.ATTACK, CardSuit.SPADE, 6))
    check('龙临：非该角色的出牌阶段使用【杀】不触发（回合外响应/借刀等无效）',
        !findPending(s, 'zhaoyun_shan_longlin') && atk.longlinUsedSerial === undefined,
        { queue: queue(s), used: atk.longlinUsedSerial })
    // 是其自己的出牌阶段：首次触发；拒绝后同回合后续杀不再触发（首杀已过）
    s.activeGeneralIndex = 0
    triggerLonglin(s, atk, card('ll-slash-in', BasicCardName.ATTACK, CardSuit.SPADE, 6))
    check('龙临：使用者自己出牌阶段首次使用【杀】指定目标后触发',
        !!findPending(s, 'zhaoyun_shan_longlin') && atk.longlinUsedSerial === 9101,
        { queue: queue(s), used: atk.longlinUsedSerial })
    s.pendingResponseQueue = []
    triggerLonglin(s, atk, card('ll-slash-2', BasicCardName.ATTACK, CardSuit.CLUB, 7))
    check('龙临：同一角色同回合第二张【杀】不再触发（首杀已过）',
        !findPending(s, 'zhaoyun_shan_longlin'), queue(s))
}
{
    // 龙临 AI：手牌只有 1 张但装备区另有 1 张，合计可弃 2 张中的 1 张 → 值得发动
    const s = build(['sunquan', 'huatuo', 'zhenji'], ['zhaoyun_shan', 'zhangfei', 'machao'], 9102)
    const zy = s.generals[0]
    zy.hand = [card('ll-ai-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    zy.equip = { weapon: eq('ll-ai-eq') }
    const pay: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'zhaoyun_shan_longlin', zhaoyun_shan_longlin_userIndex: 3,
    } as any, 0, pay)
    check('龙临 AI：手牌+装备合计可支付时也会发动（不再只看手牌张数）', pay.action === 'confirm', pay)
}

// ── 界吴国太 · 甘露 / 补益 ──
{
    const s = build(['caocao', 'guojia', 'zhenji'], ['wuguotai_jie', 'zhangfei', 'machao'], 9103)
    const wgt = s.generals[0]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 9103
    s.attackUsedThisTurn = 0
    wgt.skillsUsedThisTurn = []
    wgt.hand = [card('gl-h1', BasicCardName.DODGE, CardSuit.HEART, 2), card('gl-h2', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    // 敌方 3 件装备、队友 0 件：差 3 > 已损体力；手牌只有 2 张，强行甘露会弃光手牌
    s.generals[3].equip = { weapon: eq('gl-w'), armor: eq('gl-a', EquipSlot.ARMOR), [EquipSlot.PLUS_HORSE]: eq('gl-h', EquipSlot.PLUS_HORSE) }
    s.generals[1].equip = {}
    wgt.hp = 1
    const keysLowHp = (listPlayOptions(s, AI_PLAYER_ID) as any[]).map(o => o.key)
    check('甘露 AI：残血且手牌不足以支付两张时不高价硬换', !keysLowHp.includes('skill:ganlu'), keysLowHp)
    wgt.hp = 2
    wgt.hand = [
        card('gl-h1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('gl-h2', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('gl-h3', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    const keysCanPay = (listPlayOptions(s, AI_PLAYER_ID) as any[]).map(o => o.key)
    check('甘露 AI：血线与手牌足够支付时正常报价', keysCanPay.includes('skill:ganlu'), keysCanPay)
}
{
    const s = build(['huatuo', 'sunquan', 'zhenji'], ['wuguotai_jie', 'zhangfei', 'machao'], 9104)
    const ally = s.generals[1]
    ally.alive = true
    ally.hp = 0
    ally.hand = [card('by-basic', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    const payBasic: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'wuguotai_jie_buyi', wuguotai_jie_buyi_dyingIndex: 1,
    } as any, 0, payBasic)
    check('补益 AI：濒死队友手牌全是基本牌时不发动（展示也无效）', payBasic.action === 'decline', payBasic)
    ally.hand = [card('by-trick', TrickCardName.DISMANTLE, CardSuit.CLUB, 4, CardCategory.TRICK, { trickType: 'instant' })]
    const payTrick: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'wuguotai_jie_buyi', wuguotai_jie_buyi_dyingIndex: 1,
    } as any, 0, payTrick)
    check('补益 AI：濒死队友手牌含非基本牌时发动', payTrick.action === 'confirm', payTrick)
}

// ── 司马朗 · 去疾 ──
{
    const s = build(['caocao', 'guojia', 'zhenji'], ['simalang', 'zhangfei', 'machao'], 9105)
    const sl = s.generals[0]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 9105
    sl.qujiPhaseKey = undefined
    sl.hp = sl.maxHp
    sl.hand = [
        card('qj-h1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('qj-h2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('qj-h3', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
    ]
    // 己方 1 人受伤、敌方 2 人受伤：回血目标可自选，不应因敌方伤员更多而放弃
    s.generals[1].hp = s.generals[1].maxHp - 1
    s.generals[3].hp = s.generals[3].maxHp - 1
    s.generals[4].hp = s.generals[4].maxHp - 1
    const keysQuji = (listPlayOptions(s, AI_PLAYER_ID) as any[]).map(o => o.key)
    check('去疾 AI：己方有伤员即可报价（不受敌方伤员更多影响）',
        keysQuji.includes('skill:quji'), keysQuji)
}
{
    const s = build(['caocao', 'guojia', 'zhenji'], ['simalang', 'zhangfei', 'machao'], 9106)
    const sl = s.generals[0]
    sl.hp = 2
    const pay: any = {}
    const ctx: any = {
        skillId: 'simalang_quji_pay', count: 2,
        candidateCardIds: ['qj-b1', 'qj-b2', 'qj-r1', 'qj-r2'],
    }
    sl.hand = [
        card('qj-b1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('qj-b2', BasicCardName.ATTACK, CardSuit.CLUB, 3),
        card('qj-r1', BasicCardName.DODGE, CardSuit.HEART, 8),
        card('qj-r2', BasicCardName.PEACH, CardSuit.DIAMOND, 9),
    ]
    respondSkillPickCard(s, AI_PLAYER_ID, ctx, 0, pay)
    check('去疾 AI 选牌：残血（2血）时优先弃两张非黑牌，避免失去体力进濒死',
        (pay.cardIds ?? []).length === 2 && pay.cardIds.every((id: string) => id === 'qj-r1' || id === 'qj-r2'),
        pay)
}

finishChecks('乱斗池非族系·回复/急救主题')