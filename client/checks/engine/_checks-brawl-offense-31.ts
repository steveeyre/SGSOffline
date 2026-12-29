/**
 * 第五十三批：界伏皇后（惴恐/求援）、蒋钦（尚义/俭衣）的攻略口径与运行期 AI 内化。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, Faction, ResponseType, TurnPhase,
} from 'sgsoffline-shared'
import {
    respondChooseTarget, respondSkillActivateConfirm,
} from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { aiRespond, listPlayOptions, runPlayOption } from '../../src/engine/local-ai'
import { buildMatch as build, card, check, finishChecks, findPending } from '../harness'

console.log('[第五十三批：界伏皇后 / 蒋钦]')

function prep(aiIds: string[], enemyIds: string[], seed: number) {
    const s = build(enemyIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.deck = []
    s.log = []
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.equip = {} as any; g.judgeZone = []
        g.chained = false; g.usedLimitedSkills = []; g.acquiredSkills = []
        g.generalPile = []
    }
    return s
}

// ── 界伏皇后·惴恐：低血线拼输要吃杀，只在稳赢时拼；血线安全才适度拼 ──
{
    const s = prep(['fuhuanghou_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99961)
    s.generals[0].hp = 1
    s.generals[0].hand = [card('ck-low', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    s.generals[3].hand = [card('ck-high', BasicCardName.ATTACK, CardSuit.HEART, 10)]
    const lowAsk: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'fuhuanghou_zhuikong', fuhuanghou_zhuikong_opponentIndex: 3,
    } as any, 0, lowAsk)
    check('惴恐确认 AI：1血且拼点牌明显劣势时不硬拼（避免拼输吃杀）', lowAsk.action !== 'confirm', lowAsk)

    const s2 = prep(['fuhuanghou_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99962)
    s2.generals[0].hp = 3
    s2.generals[0].hand = [card('ck-win', BasicCardName.ATTACK, CardSuit.HEART, 10)]
    s2.generals[3].hand = [card('ck-lose', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    const safeAsk: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID, {
        skillId: 'fuhuanghou_zhuikong', fuhuanghou_zhuikong_opponentIndex: 3,
    } as any, 0, safeAsk)
    check('惴恐确认 AI：血线安全且拼点牌占优时发动拼点', safeAsk.action === 'confirm', safeAsk)
}

// ── 界伏皇后·求援：优先拖手牌多、握有同类别不同名牌的敌人 ──
{
    const s = prep(['fuhuanghou_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99963)
    s.generals[3].hp = 3
    s.generals[3].hand = [
        card('xq-m1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('xq-m2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('xq-m3', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('xq-m4', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    s.generals[4].hp = 1
    s.generals[4].hand = [card('xq-l1', BasicCardName.DODGE, CardSuit.CLUB, 6)]
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'fuhuanghou_xuanqiu',
        fuhuanghou_xuanqiu_cardCategory: CardCategory.BASIC,
        fuhuanghou_xuanqiu_cardName: BasicCardName.ATTACK,
        candidateIndices: [3, 4],
    } as any, 0, payload)
    check('求援目标 AI：优先选牌多且有同类别不同名牌的敌方（而不是只按残血选）',
        payload.targetIndex === 3, payload)
}

// ── 蒋钦·尚义：目标优先握有桃/连弩/防具/关键锦囊的敌人；拿牌按攻略优先级 ──
{
    const s = prep(['jiangqin', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99964)
    s.generals[0].hand = [
        card('sy-cost1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('sy-cost2', BasicCardName.ATTACK, CardSuit.SPADE, 3),
    ]
    s.generals[3].hand = [
        card('sy-key-peach', BasicCardName.PEACH, CardSuit.HEART, 7),
        card('sy-key-atk', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ]
    s.generals[4].hand = [
        card('sy-junk1', BasicCardName.DODGE, CardSuit.CLUB, 2),
        card('sy-junk2', BasicCardName.DODGE, CardSuit.CLUB, 3),
        card('sy-junk3', BasicCardName.DODGE, CardSuit.CLUB, 4),
    ]
    const syOpts = listPlayOptions(s, AI_PLAYER_ID).filter((o) => o.key.includes('shangyi'))
    if (syOpts[0]) runPlayOption(s, AI_PLAYER_ID, syOpts[0].id)
    const syAsk = findPending(s, 'jiangqin_shangyi')
    check('尚义目标 AI：优先选握有【桃】等关键牌的敌人，而不是手牌最多的',
        !!syAsk && syAsk.context.jiangqin_shangyi_targetIndex === 3,
        { target: syAsk?.context.jiangqin_shangyi_targetIndex, keys: syOpts.map((o) => o.key) })
}
{
    const s = prep(['jiangqin', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99965)
    s.generals[3].hand = [
        card('sy-pick-dodge', BasicCardName.DODGE, CardSuit.CLUB, 2),
        card('sy-pick-crossbow', EquipmentCardName.CROSSBOW, CardSuit.DIAMOND, 1,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 }),
        card('sy-pick-atk', BasicCardName.ATTACK, CardSuit.SPADE, 9),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_SHANGYI_PICK,
        targetGeneralIndex: 0,
        context: { skillId: 'jiangqin_shangyi', jiangqin_shangyi_targetIndex: 3 },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    check('尚义拿牌 AI：优先拿【诸葛连弩】等关键牌，其次才是拆其【闪】',
        s.generals[0].hand.some((c: any) => c.id === 'sy-pick-crossbow')
        && !s.generals[3].hand.some((c: any) => c.id === 'sy-pick-crossbow'),
        { jq: s.generals[0].hand.map((c: any) => c.id), victim: s.generals[3].hand.map((c: any) => c.id) })
}

finishChecks('第五十三批')
