/**
 * 第五十二批：数曹冲（仁心）、星徐晃（治严）、界朱然（胆守）的攻略口径与运行期 AI 内化。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, Faction, TurnPhase,
} from 'sgsoffline-shared'
import {
    respondSkillActivateConfirm, respondSkillPickCard,
} from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { listPlayOptions, runPlayOption } from '../../src/engine/local-ai'
import { pickDanshouChoice } from '../../src/engine/general-playbook'
import { buildMatch as build, card, check, finishChecks, findPending } from '../harness'

console.log('[第五十二批：数曹冲 / 星徐晃 / 界朱然]')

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
        g.generalPile = []; g.danshouItems = []
    }
    return s
}

// ── 数曹冲·仁心：只救己方，不救敌方；优先用手牌装备、保住装备区防具 ──
{
    const s = prep(['caochong_shu', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99951)
    s.generals[0].hand = [card('rx-hand', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })]
    const allyAsk: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caochong_shu_renxin', caochong_shu_renxin_targetIndex: 1,
    } as any, 0, allyAsk)
    check('仁心（数曹冲）确认 AI：濒死的是队友时会发动救援', allyAsk.action === 'confirm', allyAsk)

    const enemyAsk: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caochong_shu_renxin', caochong_shu_renxin_targetIndex: 3,
    } as any, 0, enemyAsk)
    check('仁心（数曹冲）确认 AI：濒死的是敌人时不救', enemyAsk.action !== 'confirm', enemyAsk)

    s.generals[0].equip.armor = card('rx-arm', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    s.generals[0].equip.weapon = card('rx-weap', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    const pickHand: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'caochong_shu_renxin', candidateCardIds: ['rx-hand', 'rx-arm', 'rx-weap'],
    } as any, 0, pickHand)
    check('仁心（数曹冲）选牌 AI：优先弃置手牌里的装备（留装备区防具）', pickHand.cardIds?.[0] === 'rx-hand', pickHand)

    s.generals[0].hand = []
    const pickEquip: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'caochong_shu_renxin', candidateCardIds: ['rx-arm', 'rx-weap'],
    } as any, 0, pickEquip)
    check('仁心（数曹冲）选牌 AI：只能弃装备区时先弃武器、不先卸防具', pickEquip.cardIds?.[0] === 'rx-weap', pickEquip)
}

// ── 星徐晃·治严：手牌超过体力值时先交差额给最缺牌的队友，不先补到上限 ──
{
    const s = prep(['xuhuang_xing', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99952)
    s.generals[0].hp = 2
    s.generals[0].maxHp = 4
    s.generals[0].hand = [
        card('zy-a', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zy-b', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('zy-c', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    s.generals[1].hand = []
    s.generals[2].hand = [
        card('zy-d', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
        card('zy-e', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
    ]
    const zyOpts = listPlayOptions(s, AI_PLAYER_ID).filter((o) => o.key.includes('xuhuang_xing_zhiyan'))
    if (zyOpts[0]) runPlayOption(s, AI_PLAYER_ID, zyOpts[0].id)
    check('治严 AI：手牌超过体力值时优先把差额交给手牌更少的队友（不先补至上限）',
        zyOpts.length > 0 && s.generals[0].hand.length === 2 && s.generals[1].hand.length === 1,
        { selfHand: s.generals[0].hand.length, allyHand: s.generals[1].hand.length, keys: zyOpts.map((o) => o.key) })
}

// ── 界朱然·胆守：选项④只对队友补牌，不对敌人送牌；非斩杀手牌不足3张不硬开③ ──
{
    check('胆守选项 AI：敌人只剩④可选项时不选④（避免送敌方两张牌）',
        pickDanshouChoice([{ action: '4' }], true, 3, 5) === 'decline')
    check('胆守选项 AI：队友可走④时即使自己手牌少也愿意给队友补牌',
        pickDanshouChoice([{ action: '4' }], false, 3, 2) === '4')
    check('胆守选项 AI：非斩杀且手牌不足3张时不硬开③把自己打空',
        pickDanshouChoice([{ action: '3' }, { action: '4' }], true, 3, 2) === 'decline')

    const s = prep(['zhuran_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99953)
    s.generals[0].hand = [
        card('ds-a', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ds-b', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('ds-c', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('ds-d', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    s.generals[0].danshouItems = [1, 2, 3]
    s.generals[1].hand = [card('ds-ally', BasicCardName.DODGE, CardSuit.CLUB, 7)]
    s.generals[2].hand = [card('ds-ally2a', BasicCardName.DODGE, CardSuit.CLUB, 8), card('ds-ally2b', BasicCardName.DODGE, CardSuit.CLUB, 9)]
    for (const idx of [3, 4, 5]) {
        s.generals[idx].hand = []
        s.generals[idx].equip = {} as any
    }
    const dsOpts = listPlayOptions(s, AI_PLAYER_ID).filter((o) => o.key.includes('danshou'))
    if (dsOpts[0]) runPlayOption(s, AI_PLAYER_ID, dsOpts[0].id)
    const dsAsk = findPending(s, 'zhuran_danshou')
    check('胆守 AI：敌方无牌可拆且③已用时改选缺牌队友发动④',
        !!dsAsk && dsAsk.context.zhuran_danshou_targetIndex === 1,
        { keys: dsOpts.map((o) => o.key), target: dsAsk?.context.zhuran_danshou_targetIndex })
}

// ── 界朱然·胆守：报价需与实际选项一致，避免“报价→放弃”死循环 ──
{
    const s = prep(['zhuran_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99954)
    s.generals[0].hand = [card('ds-stuck', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.generals[0].danshouItems = [1, 2, 4]
    s.generals[3].hand = [card('ds-foe-hand', BasicCardName.DODGE, CardSuit.CLUB, 8)]
    s.generals[3].hp = 3
    s.generals[1].hand = []
    const stuckKeys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    check('胆守 AI：只剩③但手牌不足3张且非斩杀时不报价（防止发动后放弃的死循环）',
        !stuckKeys.some((k) => k.includes('danshou')), stuckKeys)
}
finishChecks('第五十二批')
