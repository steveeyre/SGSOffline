/**
 * 乱斗池非族系·防御/团队防御主题（第十一批）：曹昂 / 陆绩 / 秦宓
 *
 * 对照 docs/handbook/annotations/groups/{caoang,luji,qinmi}.json：
 * - 曹昂【慷忾】：自己成为【杀】目标只摸一张牌，不再要求“交给自己一张牌”或把装备挪进手牌；
 *   AI 给队友优先给【闪】/可穿防具。
 * - 秦宓【谏征】：权威文本没有每回合限一次，同回合每次其他角色【杀】指定目标都可发动；
 *   AI 黑色杀直接保护、红色杀残血无闪不硬接。
 * - 陆绩【遗礼】：AI 血线健康（hp≥3）时优先失去体力保住自己的“橘”，残血（hp≤2）才移橘；
 *   目标优先没有橘/橘最少的队友。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, Faction, TurnPhase,
} from 'sgsoffline-shared'
import { triggerJianzheng, triggerKangkai } from '../../src/engine/game-actions/card-play-tail'
import { handleRespond } from '../../src/engine/game-actions'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[乱斗池非族系·防御/团队防御主题（第十一批）]')

// ── 曹昂 · 慷忾 ──
{
    const s = build(['caocao', 'guojia', 'machao'], ['caoang', 'sunquan', 'huatuo'], 9301)
    const kk = s.generals[0]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 9301
    kk.hand = []
    kk.equip = {
        armor: card('kk-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.ARMOR }),
    }
    s.deck = [card('kk-draw', BasicCardName.DODGE, CardSuit.HEART, 2)]
    triggerKangkai(s, s.generals[1], kk)
    const kkPending = !!findPending(s, 'caoang_kangkai')
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm' } as any)
    check('慷忾：自己成为【杀】目标只摸一张牌（不选牌、不把装备挪进手牌）',
        kkPending && kk.hand.length === 1 && kk.equip.armor?.id === 'kk-armor'
        && !findPending(s, 'caoang_kangkai'),
        { kkPending, hand: kk.hand.map(c => c.id), armor: kk.equip.armor?.id, queue: queue(s) })
}
{
    const s = build(['caocao', 'guojia', 'machao'], ['caoang', 'sunquan', 'huatuo'], 9302)
    const kk = s.generals[0]
    const ally = s.generals[1]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    kk.hand = [
        card('kk-junk', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('kk-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    const pay: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'caoang_kangkai', caoang_kangkai_targetIndex: 1,
        candidateCardIds: ['kk-junk', 'kk-dodge'],
    } as any, 0, pay)
    check('慷忾 AI：给被【杀】的队友优先交【闪】而不是低价值废牌',
        (pay.cardIds ?? [])[0] === 'kk-dodge' && ally.alive, pay)
}

// ── 秦宓 · 谏征 / 天辩 ──
{
    const s = build(['caocao', 'guojia', 'machao'], ['qinmi', 'sunquan', 'huatuo'], 9303)
    const qm = s.generals[0]
    const atk = s.generals[1]
    s.activeGeneralIndex = 1
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 9303
    qm.hand = [
        card('jz-h1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('jz-h2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    triggerJianzheng(s, atk, card('jz-slash-1', BasicCardName.ATTACK, CardSuit.SPADE, 7), [s.generals[2]])
    const first = !!findPending(s, 'qinmi_jianzheng')
    s.pendingResponseQueue = []
    triggerJianzheng(s, atk, card('jz-slash-2', BasicCardName.ATTACK, CardSuit.CLUB, 8), [s.generals[2]])
    const second = !!findPending(s, 'qinmi_jianzheng')
    check('谏征：同回合第二次其他角色【杀】指定目标仍可发动（无每回合限一次）',
        first && second, { first, second, queue: queue(s) })
}
{
    const s = build(['caocao', 'guojia', 'machao'], ['qinmi', 'sunquan', 'huatuo'], 9304)
    const qm = s.generals[0]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    qm.hp = 1
    qm.hand = [card('jz-only', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    const payRed: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'qinmi_jianzheng', qinmi_jianzheng_attackerIndex: 3,
        attackCard: card('jz-red', BasicCardName.ATTACK, CardSuit.HEART, 6),
    } as any, 0, payRed)
    check('谏征 AI：红色【杀】会转给自己，残血且无闪时不发动',
        payRed.action === 'decline', payRed)
    const payBlack: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'qinmi_jianzheng', qinmi_jianzheng_attackerIndex: 3,
        attackCard: card('jz-black', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    } as any, 0, payBlack)
    check('谏征 AI：黑色【杀】不会转给自己，仍应发动保护', payBlack.action === 'confirm', payBlack)
}

// ── 陆绩 · 遗礼 / 怀橘 ──
{
    const s = build(['caocao', 'guojia', 'machao'], ['luji', 'sunquan', 'huatuo'], 9305)
    const lj = s.generals[0]
    lj.orangeMarks = 2
    lj.hp = 3
    const opts = [{ action: 'loseHp', label: '失去 1 点体力' }, { action: 'orange', label: '移去 1 个“橘”' }]
    const pickHealthy = pickSkillOption(s, lj as any, AI_PLAYER_ID, 'luji_yili', opts, {})
    check('遗礼 AI：血线健康（hp≥3）时优先失去体力保住自己的“橘”', pickHealthy === 'loseHp', pickHealthy)
    lj.hp = 2
    const pickLow = pickSkillOption(s, lj as any, AI_PLAYER_ID, 'luji_yili', opts, {})
    check('遗礼 AI：残血（hp≤2）时改为移橘，不把自己掉进濒死', pickLow === 'orange', pickLow)
}
{
    const s = build(['caocao', 'guojia', 'machao'], ['luji', 'sunquan', 'huatuo'], 9306)
    const lj = s.generals[0]
    lj.orangeMarks = 2
    s.generals[1].orangeMarks = 2
    s.generals[2].orangeMarks = 0
    const pay: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'luji_yili', candidateIndices: [1, 2],
    } as any, 0, pay)
    check('遗礼 AI：目标优先橘最少的队友', pay.targetIndex === 2, pay)
}

finishChecks('乱斗池非族系·防御/团队防御主题（第十一批）')