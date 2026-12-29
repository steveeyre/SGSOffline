/**
 * 乱斗池非族系第二十二批·防御/团队保护主题（界卧龙诸葛 / 羊徽瑜 / 闪张郃）
 * 攻略规则见 docs/handbook/annotations/groups/{wolong_jie,yanghuiyu,zhanghe_shan}.json。
 */
import { BasicCardName, CardSuit, EquipmentCardName, Faction, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { maybeAskCangzhuoNullify, maybeCangzhuoNullify, initCangzhuoRecordsState } from '../../src/engine/game-actions/wangyun-zu-skills'
import { handleRespond } from '../../src/engine/game-actions'
import { respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { quanfengUsefulSkills, QUANFENG_WEAK_SKILL_IDS } from '../../src/engine/ai-respond/skill-activate-confirm'
import { xianzhuCandidateCard } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[乱斗池非族系第二十二批·防御/团队保护主题（界卧龙诸葛/羊徽瑜/闪张郃）]')

function prep(aiIds: string[], enemyIds: string[], seed: number) {
    const s = build(enemyIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.pendingResponseQueue = []
    s.discard = []
    s.log = []
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = [] }
    return s
}

// ── 界卧龙诸葛·藏拙：记录池包含无懈可击，AI 按常见牌优先级记录并记满结束 ──
{
    const s = prep(['wolong_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9571)
    const wl = s.generals[0]
    wl.cangzhuoNames = []
    s.pendingResponseQueue = []
    initCangzhuoRecordsState(s)
    const ask = findPending(s, 'wolong_jie_cangzhuo') as any
    const actions = ((ask?.context?.options ?? []) as { action: string }[]).map(o => o.action)
    check('藏拙：开局记录选项包含【无懈可击】', !!ask && actions.includes('negate'), actions)
    const out1: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { ...ask.context, wolong_jie_cangzhuo_max: 2 }, 0, out1)
    check('藏拙 AI：第一格按优先级记录最常见的【杀】', out1.action === 'attack', out1)
    wl.cangzhuoNames = ['attack']
    const out2: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { ...ask.context, wolong_jie_cangzhuo_max: 2 }, 0, out2)
    check('藏拙 AI：第二格优先补【桃】而不是冷门牌', out2.action === 'peach', out2)
    wl.cangzhuoNames = ['attack', 'peach']
    const out3: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { ...ask.context, wolong_jie_cangzhuo_max: 2 }, 0, out3)
    check('藏拙 AI：记满 X 个牌名后选择结束记录', out3.action === 'done', out3)
}

// ── 界卧龙诸葛·藏拙：同阵营角色出的牌不自动无效（不能反制队友的杀/桃/锦囊） ──
{
    const s = prep(['wolong_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9572)
    const wl = s.generals[0]
    const ally = s.generals[1]
    const foe = s.generals[3]
    wl.faction = Faction.COOL
    ally.faction = Faction.COOL
    foe.faction = Faction.WARM
    wl.cangzhuoNames = ['attack']
    const allyCard = card('cz-ally', BasicCardName.ATTACK, CardSuit.SPADE, 7) as any
    ally.hand = [allyCard]
    check('藏拙：队友使用所记录的【杀】不会被自动无效',
        maybeCangzhuoNullify(s, ally, allyCard) === false
        && (wl.cangzhuoNames ?? []).includes('attack') && ally.hand.length === 1,
        { names: wl.cangzhuoNames, hand: ally.hand.length })
    const foeCard = card('cz-foe', BasicCardName.ATTACK, CardSuit.SPADE, 8) as any
    foe.hand = [foeCard]
    check('藏拙：敌方使用所记录的牌名仍会移去记录并令此牌无效',
        maybeCangzhuoNullify(s, foe, foeCard) === true && !wl.cangzhuoNames.includes('attack')
        && foe.hand.length === 0,
        { names: wl.cangzhuoNames, hand: foe.hand.length })
}

// ── 界卧龙诸葛·藏拙：敌方使用记录牌名时弹出运行期确认窗口（确认才无效，拒绝则正常结算） ──
{
    const s = prep(['wolong_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9575)
    const wl = s.generals[0]
    const foe = s.generals[3]
    wl.faction = Faction.COOL
    foe.faction = Faction.WARM
    wl.cangzhuoNames = ['attack']
    const deckTop = card('cz-deck', BasicCardName.DODGE, CardSuit.HEART, 9) as any
    s.deck = [deckTop]
    const foeCard = card('cz-run-foe', BasicCardName.ATTACK, CardSuit.SPADE, 8) as any
    foe.hand = [foeCard]
    const queued = maybeAskCangzhuoNullify(s, foe, foeCard, 0, [wl], {})
    const ask = findPending(s, 'wolong_jie_cangzhuo_ask') as any
    check('藏拙：敌方使用所记录牌名时先弹出「是否发动」确认窗口，不再自动无效',
        queued === true && !!ask && ask.targetGeneralIndex === 0 && foe.hand.length === 1,
        { queued, askSkill: ask?.context?.skillId, hand: foe.hand.length })
    handleRespond(s, wl.playerId, { action: 'decline' } as any)
    check('藏拙：拒绝发动后保留记录、不摸牌，且不把使用牌移出',
        (wl.cangzhuoNames ?? []).includes('attack') && wl.hand.length === 0,
        { names: wl.cangzhuoNames, hand: wl.hand.length })

    wl.cangzhuoNames = ['attack']
    wl.hand = []
    s.deck = [card('cz-deck2', BasicCardName.DODGE, CardSuit.HEART, 10) as any]
    const foeCard2 = card('cz-run-foe2', BasicCardName.ATTACK, CardSuit.SPADE, 9) as any
    foe.hand = [foeCard2]
    const queued2 = maybeAskCangzhuoNullify(s, foe, foeCard2, 0, [wl], {})
    const ask2 = findPending(s, 'wolong_jie_cangzhuo_ask') as any
    handleRespond(s, wl.playerId, { action: 'confirm' } as any)
    check('藏拙：确认发动后移去记录、摸一张牌并令此牌无效（离开手牌）',
        queued2 === true && !!ask2 && !(wl.cangzhuoNames ?? []).includes('attack')
        && wl.hand.length === 1 && !foe.hand.some(c => c.id === 'cz-run-foe2')
        && s.discard.some(c => c.id === 'cz-run-foe2'),
        { names: wl.cangzhuoNames, wlHand: wl.hand.length, foeHand: foe.hand.map(c => c.id), discard: s.discard.map(c => c.id) })

    const czAiConfirm: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'wolong_jie_cangzhuo_ask', wolong_jie_cangzhuo_cardName: TrickCardName.STEAL,
        wolong_jie_cangzhuo_targetIndices: [0], wolong_jie_cangzhuo_casterIndex: 3,
    } as any, 0, czAiConfirm)
    check('藏拙 AI：敌方使用记录的【顺手牵羊】时确认发动反制', czAiConfirm.action === 'confirm', czAiConfirm)
    wl.cangzhuoNames = ['attack']
    const czAiDecline: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'wolong_jie_cangzhuo_ask', wolong_jie_cangzhuo_cardName: BasicCardName.ATTACK,
        wolong_jie_cangzhuo_targetIndices: [3], wolong_jie_cangzhuo_casterIndex: 3,
    } as any, 0, czAiDecline)
    check('藏拙 AI：敌方普通【杀】不威胁己方且仅有一份记录时放弃，留给关键牌', czAiDecline.action !== 'confirm', czAiDecline)
}

// ── 羊徽瑜·劝封：弱技能尸体不交限定技；自己血线低时保留濒死自救；强技能才拿 ──
{
    const s = prep(['yanghuiyu', 'guojia', 'zhangfei'], ['caocao', 'zhenji', 'xiahoudun'], 9573)
    const yh = s.generals[0]
    yh.hp = 3
    const weakOut: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yanghuiyu_quanfeng_death', yanghuiyu_quanfeng_death_victimIndex: 2,
    } as any, 0, weakOut)
    check('劝封① AI：死亡角色是单技能武将（按技能数量启发式）时谨慎交出限定技', weakOut.action !== 'confirm', weakOut)

    const strongOut: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yanghuiyu_quanfeng_death', yanghuiyu_quanfeng_death_victimIndex: 1,
    } as any, 0, strongOut)
    check('劝封① AI：死亡角色技能较强（郭嘉）且自己血线安全时确认获得技能', strongOut.action === 'confirm', strongOut)

    yh.hp = 2
    const lowHpOut: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yanghuiyu_quanfeng_death', yanghuiyu_quanfeng_death_victimIndex: 1,
    } as any, 0, lowHpOut)
    check('劝封① AI：自己血线不安全时保留限定技用于濒死自救（②回4）', lowHpOut.action !== 'confirm', lowHpOut)
    const filtered = quanfengUsefulSkills([
        { id: 'dongzhuo_banghuai', type: undefined },
        { id: 'zhanghua_bihun', type: undefined },
        { id: 'guojia_yiji', type: undefined },
    ] as any)
    check('劝封① AI：显式过滤明显废技（崩坏/悲魂），只保留可用技能计数',
        filtered.length === 1 && filtered[0].id === 'guojia_yiji'
        && QUANFENG_WEAK_SKILL_IDS.has('dongzhuo_banghuai') && QUANFENG_WEAK_SKILL_IDS.has('zhanghua_bihun'),
        filtered.map((x: any) => x.id))
}

// ── 闪张郃·先著：非伤害牌候选覆盖装备区，优先把闲置装备转成额外【杀】 ──
{
    const s = prep(['zhanghe_shan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9574)
    const zh = s.generals[0]
    zh.hand = [card('xz-h1', BasicCardName.ATTACK, CardSuit.SPADE, 7) as any]
    const gear = card('xz-e1', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6) as any
    zh.equip = { weapon: gear }
    const pick = xianzhuCandidateCard(zh as any)
    check('先著 AI：手牌只有伤害牌时，可从装备区挑闲置装备作为转化牌',
        pick?.id === 'xz-e1', pick?.id ?? null)
    zh.xianzhuCategories = [gear.category]
    const none = xianzhuCandidateCard(zh as any)
    check('先著 AI：装备类型的先著已用过时不再重复选装备', !none, none?.id ?? null)
}

finishChecks('乱斗池非族系第二十二批·防御/团队保护主题（界卧龙诸葛/羊徽瑜/闪张郃）')
