/**
 * AI 策略增强 H：报价候选里的目标选择 + 选牌兜底。
 *
 * 这批修「按座次顺位取第一个有牌/缺牌目标」的简单口径：
 * - 直谏：受牌方优先缺该装备槽、手牌薄的队友；
 * - 令色 / 谏国 / 攻心：逼弃/观牌类优先挑牌富度高的敌人；
 * - 品第：补牌队友优先挑手牌更薄的；
 * - 醉锋：同花色优先保留，兜底池按保留价值取最低；
 * - 契心：兜底取保留价值最低的基本牌。
 * 夹具固定手牌与血量，不依赖随机；目标按座次排在「旧口径会选中」的另一个人之后。
 */
import { Faction, GamePhase, TurnPhase, BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName } from 'sgsoffline-shared'
import { buildMatch as mk, card, check, finishChecks } from '../harness'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { aiState } from '../../src/engine/local-ai-state'
import { respondSkillPickCard } from '../../src/engine/ai-respond-skill-pick'
import { respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'

/** 造一局 3v3 夹具：owner=generals[0]（冷方/AI），队友 1/2，敌人 3/4/5 */
function fixture(owner: string, mates: string[], foes: string[]): any {
    const s: any = mk(foes, [owner, ...mates], 7)
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    s.deck = []
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = []; g.equip = {} }
    return s
}

function optionsOf(s: any): any[] {
    aiState.collectedPlayOptions = null
    aiPlayOne(s, AI_PLAYER_ID, true)
    return aiState.collectedPlayOptions ?? []
}

function targetOf(opts: any[], key: string): number | undefined {
    const o = opts.find((x: any) => x.key === key)
    return o?.act?.targetIndices?.[0] ?? o?.replayAct?.targetIndices?.[0]
}

const slash = (id: string, suit: CardSuit, v: number) => card(id, BasicCardName.ATTACK, suit, v)
const dodge = (id: string, suit: CardSuit, v: number) => card(id, BasicCardName.DODGE, suit, v)
const peach = (id: string, suit: CardSuit, v: number) => card(id, BasicCardName.PEACH, suit, v)
const wine = (id: string, suit: CardSuit, v: number) => card(id, BasicCardName.WINE, suit, v)
const equip = (id: string, name: EquipmentCardName, suit: CardSuit, slot: EquipSlot) =>
    card(id, name, suit, 3, CardCategory.EQUIPMENT, { equipSlot: slot })

// 直谏（界张昭张纮）：装备牌优先给缺该槽、手牌薄的队友，而不是座次上第一个队友。
// 队友 1：四张手牌、已装备武器（座次在前，旧口径会选他）；队友 2：空手、防具槽空。
{
    const s = fixture('zhangzhaozhanghong_jie', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    s.generals[1].hand = [slash('zj1-a', CardSuit.SPADE, 7), dodge('zj1-b', CardSuit.HEART, 2), peach('zj1-c', CardSuit.HEART, 3), dodge('zj1-d', CardSuit.CLUB, 2)]
    s.generals[1].equip.weapon = equip('zj1-w', EquipmentCardName.CROSSBOW, CardSuit.CLUB, EquipSlot.WEAPON)
    s.generals[2].hand = [dodge('zj2-d', CardSuit.HEART, 2)]
    s.generals[0].hand = [equip('zjo-w', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, EquipSlot.ARMOR)]
    const opts = optionsOf(s)
    check('直谏：优先把装备给缺槽且手牌薄的队友（2 号位）',
        targetOf(opts, 'zhangzhao_zhijian') === 2,
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? o.replayAct?.targetIndices ?? [])}`))
}

// 令色（星张让）：同类型牌不足两张会被对方视为出【杀】，优先挑牌富度高的敌人。
// 敌人 3：残血 + 一张手牌（威胁顺位在前，旧口径会选他）；敌人 4：满血 + 三张手牌 + 防具。
{
    const s = fixture('zhangrang_xing', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    s.generals[3].hp = 1
    s.generals[3].hand = [slash('ls3-a', CardSuit.CLUB, 6)]
    s.generals[4].hand = [slash('ls4-a', CardSuit.SPADE, 7), dodge('ls4-b', CardSuit.HEART, 2), peach('ls4-c', CardSuit.HEART, 3)]
    s.generals[4].equip.armor = equip('ls4-a2', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, EquipSlot.ARMOR)
    s.generals[0].hand = [dodge('lso', CardSuit.HEART, 2)]
    const opts = optionsOf(s)
    check('令色：优先挑牌富度高的敌人（4 号位）',
        targetOf(opts, 'zhangrang_xing_lingse') === 4,
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? o.replayAct?.targetIndices ?? [])}`))
}

// 谏国（SP杜预·弃置）：令敌人弃置一半手牌，挑牌富度高的敌人，牌差最大。
{
    const s = fixture('duyu_sp', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    s.generals[3].hp = 1
    s.generals[3].hand = [slash('jg3-a', CardSuit.CLUB, 6)]
    s.generals[4].hand = [slash('jg4-a', CardSuit.SPADE, 7), dodge('jg4-b', CardSuit.HEART, 2), peach('jg4-c', CardSuit.HEART, 3)]
    s.generals[0].hand = [slash('jgo', CardSuit.SPADE, 5)]
    const opts = optionsOf(s)
    check('谏国·弃置：优先逼牌富度高的敌人弃牌（4 号位）',
        targetOf(opts, 'duyu_sp_jianguo') === 4,
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? o.replayAct?.targetIndices ?? [])}`))
}

// 攻心（界吕蒙·觉醒后）：观牌弃♥，手牌多的敌人出♥的概率更高，优先挑牌富度高的。
{
    const s = fixture('lvmeng_jie', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    s.generals[0].acquiredSkills = ['lvmeng_jie_gongxin']
    s.generals[3].hp = 1
    s.generals[3].hand = [slash('gx3-a', CardSuit.CLUB, 6)]
    s.generals[4].hand = [slash('gx4-a', CardSuit.SPADE, 7), dodge('gx4-b', CardSuit.HEART, 2), peach('gx4-c', CardSuit.HEART, 3)]
    s.generals[0].hand = [slash('gxo', CardSuit.SPADE, 5)]
    const opts = optionsOf(s)
    check('攻心：优先观牌富度高的敌人（4 号位）',
        targetOf(opts, 'lvmeng_jie_gongxin') === 4,
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? o.replayAct?.targetIndices ?? [])}`))
}

// 品第（界陈群·补队友）：给缺牌队友补牌时，优先挑手牌更薄的。
// 两名队友都残血缺牌：队友 1 一张手牌（座次在前，旧口径会选他）；队友 2 空手。
{
    const s = fixture('chenqun', ['sunquan', 'zhenji'], ['caocao', 'guojia', 'machao'])
    s.generals[0].pindiCount = 1
    s.generals[1].hp = 1
    s.generals[1].hand = [slash('pd1-a', CardSuit.SPADE, 7)]
    s.generals[2].hp = 1
    s.generals[0].hand = [slash('pdo-a', CardSuit.SPADE, 5), dodge('pdo-b', CardSuit.HEART, 2)]
    const opts = optionsOf(s)
    check('品第·补队友：优先补手牌更薄的队友（2 号位）',
        targetOf(opts, 'chenqun_pindi_ally') === 2,
        opts.map((o: any) => `${o.key}:${JSON.stringify(o.act?.targetIndices ?? o.replayAct?.targetIndices ?? [])}`))
}

// 醉锋（谋周瑜）：目标手牌里有同花色牌时只在同花色内挑；同花色内取保留价值最低的，
// 兜底（无同花色）也不再盲取第一张。
{
    const s = mk(['liubei', 'zhangfei', 'zhenji'], ['caocao', 'guojia', 'sunquan'], 7)
    // 目标 3：黑桃杀（底价 80，数组在前）+ 黑桃酒（底价 55）+ 红桃桃（底价 100）
    s.generals[3].hand = [
        slash('zf3-slash', CardSuit.SPADE, 7),
        wine('zf3-wine', CardSuit.SPADE, 2),
        peach('zf3-peach', CardSuit.HEART, 3),
    ]
    const payload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'zhouyu_mou_zuifeng_pick',
        count: 1,
        candidateCardIds: s.generals[3].hand.map((c: any) => c.id),
        zhouyu_mou_zuifeng_targetIndex: 3,
        zhouyu_mou_zuifeng_suit: CardSuit.SPADE,
    }, 0, payload)
    check('醉锋：同花色内挑保留价值最低的黑桃酒',
        payload.cardIds?.[0] === 'zf3-wine', payload.cardIds)

    // 无同花色：兜底池取保留价值最低的（红桃桃 100 在前，梅花杀 80 在后）
    const s2 = mk(['liubei', 'zhangfei', 'zhenji'], ['caocao', 'guojia', 'sunquan'], 8)
    s2.generals[3].hand = [
        peach('zf2-peach', CardSuit.HEART, 3),
        slash('zf2-slash', CardSuit.CLUB, 7),
    ]
    const payload2: any = {}
    respondSkillPickCard(s2, AI_PLAYER_ID, {
        skillId: 'zhouyu_mou_zuifeng_pick',
        count: 1,
        candidateCardIds: s2.generals[3].hand.map((c: any) => c.id),
        zhouyu_mou_zuifeng_targetIndex: 3,
        zhouyu_mou_zuifeng_suit: CardSuit.DIAMOND,
    }, 0, payload2)
    check('醉锋：无同花色兜底取保留价值最低的梅花杀',
        payload2.cardIds?.[0] === 'zf2-slash', payload2.cardIds)
}

// 醉锋（谋周瑜）当酒：手里有杀且有敌方目标时才交酒配杀；空手/无可打目标时留牌。
{
    const sWine = mk(['liubei', 'zhangfei', 'zhenji'], ['caocao', 'guojia', 'sunquan'], 11)
    sWine.generals[3].hand = [slash('zf-w-slash', CardSuit.SPADE, 7)]
    const wineHasSlash: any = {}
    respondSkillActivateConfirm(sWine, AI_PLAYER_ID, {
        skillId: 'zhouyu_mou_zuifeng_wine',
    } as any, 3, wineHasSlash)
    check('醉锋：有杀且有敌可打时确认交酒', wineHasSlash.action === 'confirm', JSON.stringify(wineHasSlash))

    const sWine2 = mk(['liubei', 'zhangfei', 'zhenji'], ['caocao', 'guojia', 'sunquan'], 12)
    sWine2.generals[3].hand = [dodge('zf-w-dodge', CardSuit.HEART, 2)]
    const wineNoSlash: any = {}
    respondSkillActivateConfirm(sWine2, AI_PLAYER_ID, {
        skillId: 'zhouyu_mou_zuifeng_wine',
    } as any, 3, wineNoSlash)
    check('醉锋：手里没杀时不交酒、留牌', wineNoSlash.action !== 'confirm', JSON.stringify(wineNoSlash))
}

// 契心（刘衿刘佩）：无杀/桃/酒可挑时，兜底取保留价值最低的基本牌，不再盲取第一张。
{
    const s = mk(['liubei', 'zhangfei', 'zhenji'], ['caocao', 'guojia', 'sunquan'], 9)
    // 池里只有闪（底价 90，数组在前）与毒（底价 45）：杀/桃/酒分支都不命中，兜底应取毒
    s.generals[0].hand = [
        dodge('qx0-dodge', CardSuit.HEART, 3),
        card('qx0-poison', 'poison', CardSuit.CLUB, 5),
    ]
    const payload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'liujinliupei_qixin_pick',
        count: 1,
        candidateCardIds: s.generals[0].hand.map((c: any) => c.id),
    }, 0, payload)
    check('契心：兜底取保留价值最低的毒，不再盲取第一张闪',
        payload.cardIds?.[0] === 'qx0-poison', payload.cardIds)
}

finishChecks('AI 策略增强 H')
