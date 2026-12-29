/**
 * 第五十批：吴懿（奔袭/识变）、神吕布（狂暴/无谋/无前/神愤）、闪孙坚（平讨/绝烈）的攻略口径、
 * 人工选牌窗口与运行期 AI 内化。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, Faction, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import {
    respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard,
} from '../../src/engine/ai-respond-branches'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { listPlayOptions } from '../../src/engine/local-ai'
import { buildMatch as build, card, check, finishChecks, findPending } from '../harness'

console.log('[第五十批：吴懿 / 神吕布 / 闪孙坚]')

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

const logText = (s: any) => s.log.map((l: any) => String(l?.text ?? l)).join('\n')

// ── 吴懿·奔袭：AI 选攻击范围覆盖最多敌人的角色，同覆盖优先队友 ──
{
    const s = prep(['wuyi', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99931)
    s.generals[1].equip.weapon = card('wy-bow', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'wuyi_benxi_target', candidateIndices: [1, 2, 3, 4, 5],
    } as any, 0, payload)
    check('奔袭目标 AI：优先选攻击范围能覆盖最多敌人的队友', payload.targetIndex === 1, payload)
}

// ── 吴懿·识变：必摸牌，且只复制打向敌人的牌 ──
{
    const s = prep(['wuyi', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99932)
    const confirm: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'wuyi_shibian_copy' } as any, 0, confirm)
    check('识变确认 AI：摸一张牌本身有收益，必发动', confirm.action === 'confirm', confirm)

    s.discard = [card('wy-copy-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const useFoe: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'wuyi_shibian_copy_use', wuyi_shibian_cardId: 'wy-copy-slash',
        wuyi_shibian_targetIndices: [3],
    } as any, 0, useFoe)
    check('识变复制 AI：复制【杀】目标为敌人时会视为使用', useFoe.action === 'confirm', useFoe)

    const useAlly: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'wuyi_shibian_copy_use', wuyi_shibian_cardId: 'wy-copy-slash',
        wuyi_shibian_targetIndices: [1],
    } as any, 0, useAlly)
    check('识变复制 AI：复制牌只会打向队友时放弃，不替对面消耗队友', useAlly.action === 'decline', useAlly)
}

// ── 神吕布·无前：攒神愤途中只对带防具/可补刀的要点目标花 2 枚暴怒 ──
{
    const s = prep(['lvbu_shen', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99933)
    s.generals[0].fanxinBaoNu = 4
    s.generals[0].hand = [card('lv-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[3].equip.armor = card('lv-armor', EquipmentCardName.SILVER_LION, CardSuit.CLUB, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    const armoredKeys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    check('无前 AI：攒神愤途中遇到带防具的核心敌人仍会开无前破防',
        armoredKeys.some((k) => k.includes('wuqian')), armoredKeys)

    const s2 = prep(['lvbu_shen', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99934)
    s2.generals[0].fanxinBaoNu = 4
    s2.generals[0].hand = [card('lv-slash2', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const plainKeys = listPlayOptions(s2, AI_PLAYER_ID).map((o) => o.key)
    check('无前 AI：4 枚暴怒且无防具/补刀目标时，不浪费标记给普通目标',
        !plainKeys.some((k) => k.includes('wuqian')), plainKeys)
}

// ── 神吕布·神愤：敌方残血收益应高于队友，且残血预期纳入收益评估 ──
{
    const s = prep(['lvbu_shen', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99935)
    s.generals[0].fanxinBaoNu = 6
    s.generals[0].hand = [card('lv-slash3', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    for (const idx of [3, 4, 5]) {
        s.generals[idx].hp = 2
        s.generals[idx].hand = []
        s.generals[idx].equip = {} as any
    }
    const keys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    check('神愤 AI：敌方全员残血且无手牌装备时会开神愤收场',
        keys.some((k) => k.includes('shenfen')), keys)
}

// ── 神吕布·无谋：没有真【杀】时把普通锦囊当【杀】，南蛮/万箭可多目标输出；有真杀不硬转 ──
{
    const s = prep(['lvbu_shen', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99936)
    s.generals[0].equip.weapon = card('lv-bow', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    s.generals[0].hand = [card('wm-barb', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK)]
    aiPlayOne(s, AI_PLAYER_ID)
    check('无谋 AI：没有真【杀】时会把南蛮入侵当多目标【杀】使用',
        logText(s).includes('无谋') && logText(s).includes('南蛮入侵'), logText(s))

    const s2 = prep(['lvbu_shen', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99937)
    s2.generals[0].equip.weapon = card('lv-bow2', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    s2.generals[0].hand = [
        card('wm-real', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('wm-trick', TrickCardName.DISMANTLE, CardSuit.CLUB, 3, CardCategory.TRICK),
    ]
    aiPlayOne(s2, AI_PLAYER_ID)
    check('无谋 AI：有真【杀】时不把关键单目标锦囊硬转成【杀】',
        !logText(s2).includes('无谋'), logText(s2))
}

// ── 闪孙坚·平讨：目标选“交牌”后必须弹出人工选牌窗口，由目标自己决定交哪张 ──
{
    const s = build(['sunjian_shan', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1211)
    const pt = s.generals[3]
    const victim = s.generals[0]
    victim.hand = [
        card('pt-peach', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('pt-junk', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunjian_shan_pingtao', targetIndices: [0] } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'give' } as any)
    const pick = findPending(s, 'sunjian_shan_pingtao_give')
    check('平讨：目标选择交牌后弹出人工选牌窗口，不再由引擎自动挑最小点数牌',
        !!pick && pick.targetGeneralIndex === 0, s.pendingResponseQueue)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['pt-peach'] } as any)
    check('平讨：结算交给闪孙坚的是目标人工选中的牌，并计一次多目标',
        pt.hand.some((c: any) => c.id === 'pt-peach') && pt.pingtaoExtraTargets === 1,
        { hand: pt.hand.map((c: any) => c.id), extra: pt.pingtaoExtraTargets })
}

// ── 闪孙坚·平讨 AI 选牌：给敌方只交废牌，给队友递酒/连弩/延时锦囊 ──
{
    const s = prep(['sunjian_shan', 'sunquan', 'zhenji'], ['caocao', 'zhenji', 'guojia'], 99938)
    // target 0 是 AI，owner 3 是敌方：选最低价值牌，保住【桃】
    s.generals[0].hand = [
        card('sg-peach', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('sg-junk', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    const toEnemy: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'sunjian_shan_pingtao_give',
        candidateCardIds: ['sg-peach', 'sg-junk'],
        sunjian_shan_pingtao_ownerIndex: 3,
    } as any, 0, toEnemy)
    check('平讨选牌 AI：目标面对敌方闪孙坚时交低价值牌、保留桃',
        toEnemy.cardIds?.[0] === 'sg-junk', toEnemy)

    // owner 1 是队友：优先递酒
    s.generals[0].hand = [
        card('sg-peach2', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('sg-wine', BasicCardName.WINE, CardSuit.SPADE, 9),
    ]
    const toAlly: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'sunjian_shan_pingtao_give',
        candidateCardIds: ['sg-peach2', 'sg-wine'],
        sunjian_shan_pingtao_ownerIndex: 1,
    } as any, 0, toAlly)
    check('平讨选牌 AI：目标面对队友闪孙坚时优先递酒等联动关键牌',
        toAlly.cardIds?.[0] === 'sg-wine', toAlly)
}

// ── 闪孙坚·平讨：第二选项虚拟杀受本回合【杀】次数限制 ──
{
    const s = build(['sunjian_shan', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1213)
    const pt = s.generals[3]
    const victim = s.generals[0]
    victim.hp = 4
    victim.hand = []
    s.attackUsedThisTurn = 1
    s.slashUsedThisTurn = 1
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunjian_shan_pingtao', targetIndices: [0] } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'slash' } as any)
    check('平讨：本回合【杀】次数已用尽时，第二选项的虚拟杀不再无视次数打出',
        victim.hp === 4 && logText(s).includes('每回合最多使用'),
        { hp: victim.hp, log: logText(s) })

    const s2 = build(['sunjian_shan', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1214)
    const victim2 = s2.generals[0]
    victim2.hp = 4
    victim2.hand = []
    s2.attackUsedThisTurn = 0
    s2.slashUsedThisTurn = 0
    handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'sunjian_shan_pingtao', targetIndices: [0] } as any)
    handleRespond(s2, AI_PLAYER_ID, { action: 'slash' } as any)
    check('平讨：仍有出杀次数时第二选项正常视为使用一张【杀】',
        logText(s2).includes('平讨') && logText(s2).includes('视为对【华佗】使用一张【杀】'), logText(s2))
}

finishChecks('第五十批')