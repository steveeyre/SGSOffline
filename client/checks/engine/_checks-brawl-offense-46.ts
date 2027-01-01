/**
 * 第六十八批：SP甘宁（奇袭装备/废牌素材与奋威 AI）与界于禁（镇军确认/目标/选项/选牌 AI）。
 */
import {
    BasicCardName, CardCategory, CardSuit, Faction, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { handleUseSkill } from '../../src/engine/game-actions'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { listPlayOptions } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第六十八批：SP甘宁 / 界于禁]')

function prep(aiIds: string[], enemyIds: string[], seed: number) {
    const s = build(enemyIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    for (const g of s.generals) {
        g.hand = []
        g.equip = { weapon: undefined, armor: undefined, plusHorse: undefined, minusHorse: undefined, treasure: undefined } as any
        g.judgeZone = []
        g.flipped = false
        g.chained = false; g.usedLimitedSkills = []; g.acquiredSkills = []
        g.generalPile = []; g.skillsUsedThisTurn = []; g.cardsUsedTurnCount = 0
        g.hp = g.maxHp
    }
    return s
}
const mk = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, 7)

// ── SP甘宁·奇袭：不拿黑杀/闪/桃/无懈硬换，优先黑色废牌；装备区黑牌可作素材 ──
{
    const s = prep(['ganning_sp', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 100011)
    s.generals[0].hand = [
        card('qx-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('qx-dodge', BasicCardName.DODGE, CardSuit.CLUB, 2),
    ]
    s.generals[3].hand = [mk('qx-foe1')]
    let keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    check('奇袭报价：手里只有黑杀/黑闪等防御与进攻关键牌时不报价',
        !keys.some((k) => k.includes('qixi_sp')), keys)
    s.generals[0].hand.push(card('qx-junk', TrickCardName.DUEL, CardSuit.SPADE, 6, CardCategory.TRICK))
    keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    check('奇袭报价：有黑色废锦囊可作素材时报价',
        keys.some((k) => k.includes('qixi_sp')), keys)
}

{
    const s = prep(['ganning_sp', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 100012)
    s.generals[0].hand = []
    s.generals[0].equip.weapon = card('qx-equip', BasicCardName.ATTACK, CardSuit.SPADE, 7, CardCategory.EQUIPMENT)
    s.generals[3].hand = [mk('qx-foe2')]
    const res: any = handleUseSkill(s, AI_PLAYER_ID, {
        skillId: 'ganning_sp_qixi', cardIds: ['qx-equip'], targetIndices: [3],
    } as any)
    check('奇袭引擎：黑色装备区牌可作【过河拆桥】素材并离开装备栏',
        !res?.error && !s.generals[0].equip.weapon, res)
}

// ── SP甘宁·奋威：有敌人就确认，目标只选敌人并优先残血 ──
{
    const s = prep(['ganning_sp', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 100013)
    let p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'ganning_sp_fenwei', options: [{ action: 'confirm' }, { action: 'decline' }],
    } as any, 0, p)
    check('奋威确认：有敌人时确认使用弃牌堆中的【杀】', p.action === 'confirm', p)
    s.generals[4].hp = 1
    s.generals[3].hp = 4
    const pt: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'ganning_sp_fenwei_target', candidateIndices: [0, 1, 2, 3, 4, 5],
    } as any, 0, pt)
    check('奋威目标：只选敌人并优先残血目标', pt.targetIndex === 4, pt)
}

// ── 界于禁·镇军：只拆敌人；无敌人可拆不空发；目标按手牌溢出与装备选；对敌自己弃牌、对友结束摸牌 ──
{
    const s = prep(['yujin_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 100014)
    s.generals[3].hand = [mk('yj-foe1')]
    let p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yujin_jie_zhenjun_ask', options: [{ action: 'accept' }, { action: 'decline' }],
    } as any, 0, p)
    check('镇军确认：敌方区域有牌时发动', p.action === 'accept', p)
    for (const i of [3, 4, 5]) { s.generals[i].hand = []; s.generals[i].equip = {} as any }
    p = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yujin_jie_zhenjun_ask', options: [{ action: 'accept' }, { action: 'decline' }],
    } as any, 0, p)
    check('镇军确认：敌方区域全空时不空发', p.action === 'decline', p)
}

{
    const s = prep(['yujin_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 100015)
    s.generals[0].hand = [mk('yj-self')]
    s.generals[1].hand = [mk('yj-ally1')]
    s.generals[2].hand = [mk('yj-ally2')]
    s.generals[3].hand = [mk('yj-f1'), mk('yj-f2'), mk('yj-f3')]
    s.generals[3].equip.armor = card('yj-eq3', BasicCardName.DODGE, CardSuit.SPADE, 2, CardCategory.EQUIPMENT)
    s.generals[4].hand = [mk('yj-f4'), mk('yj-f5'), mk('yj-f6'), mk('yj-f7'), mk('yj-f8'), mk('yj-f9')]
    const pt: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'yujin_jie_zhenjun_target', candidateIndices: [0, 1, 2, 3, 4, 5],
    } as any, 0, pt)
    check('镇军目标：只选敌人，优先手牌溢出更多且装备多的目标', pt.targetIndex === 4, pt)

    let p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yujin_jie_zhenjun_mode',
        options: [{ action: 'selfDiscard' }, { action: 'endDraw' }],
        yujin_jie_zhenjun_target: 4, yujin_jie_zhenjun_nonEquip: 1,
    } as any, 0, p)
    check('镇军选项：拆敌人且代价 1 张时选自己弃牌，阻止其结束阶段摸牌', p.action === 'selfDiscard', p)

    p = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yujin_jie_zhenjun_mode',
        options: [{ action: 'selfDiscard' }, { action: 'endDraw' }],
        yujin_jie_zhenjun_target: 1, yujin_jie_zhenjun_nonEquip: 2,
    } as any, 0, p)
    check('镇军选项：目标为队友时选结束阶段令其摸牌补回', p.action === 'endDraw', p)
}

{
    const s = prep(['yujin_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 100016)
    s.generals[0].hand = [
        card('yj-p', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('yj-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('yj-d', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
    ]
    const pp: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'yujin_jie_zhenjun_selfDiscard',
        candidateCardIds: ['yj-p', 'yj-a', 'yj-d'], count: 1,
    } as any, 0, pp)
    check('镇军选牌：自己弃牌优先丢低价值的攻击牌', Array.isArray(pp.cardIds) && pp.cardIds[0] === 'yj-a', pp)
}

{
    const s = prep(['yujin_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 100017)
    s.generals[4].hand = [
        card('yj-zh1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('yj-zh2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    s.generals[4].equip.weapon = card('yj-zh-eq', BasicCardName.ATTACK, CardSuit.SPADE, 2, CardCategory.EQUIPMENT)
    const zp: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'yujin_jie_zhenjun_discard',
        candidateCardIds: ['yj-zh1', 'yj-zh2', 'yj-zh-eq'],
        count: 2,
        areaOwnerIndex: 4,
    } as any, 0, zp)
    check('镇军选牌：由发动者从目标区域选牌，优先拆目标装备再拆手牌',
        Array.isArray(zp.cardIds) && zp.cardIds.includes('yj-zh-eq') && zp.cardIds.length === 2
        && zp.cardIds.every((id: string) => ['yj-zh1', 'yj-zh2', 'yj-zh-eq'].includes(id)),
        zp)
}

finishChecks('brawl-offense-46')