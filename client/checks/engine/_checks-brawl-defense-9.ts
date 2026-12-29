/**
 * 乱斗池非族系第二十批·防御/团队保护主题（谋曹仁 / 势程普 / SP程昱）
 * 攻略规则见 docs/handbook/annotations/groups/{caoren_mou,chengpu_shi,chengyu_sp}.json。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, TurnPhase } from 'sgsoffline-shared'
import { dealDamage, handleRespond } from '../../src/engine/game-actions'
import { respondSkillActivateConfirm, respondChooseTarget } from '../../src/engine/ai-respond-branches'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[乱斗池非族系第二十批·防御/团队保护主题（谋曹仁/势程普/SP程昱）]')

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

// ── 谋曹仁·解围：护甲充足继续叠甲；残血/需要过牌时翻面 ──
{
    const s = prep(['caoren_mou', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9551)
    const cr = s.generals[0]
    cr.armorPoints = 2
    cr.hp = 4
    s.generals[1].hand = [card('jw-h1', BasicCardName.ATTACK, CardSuit.SPADE, 7) as any]
    s.generals[1].hand.push(card('jw-h2', BasicCardName.DODGE, CardSuit.HEART, 2) as any)
    const opts = [{ action: 'flip', label: '翻面' }, { action: 'armor', label: '获得1点“护甲”' }]
    const armorPick = pickSkillOption(s, cr as any, AI_PLAYER_ID, 'caoren_mou_jiewei', opts, {})
    check('解围 AI：护甲充足（≥2）时继续叠甲，不急着翻面', armorPick === 'armor', armorPick)

    cr.armorPoints = 1
    cr.hp = 2
    const flipPick = pickSkillOption(s, cr as any, AI_PLAYER_ID, 'caoren_mou_jiewei', opts, {})
    check('解围 AI：残血且护甲不足时选择翻面回正面过牌/求生', flipPick === 'flip', flipPick)
}

// ── 势程普·督佐：火杀优先补给断杀的菜刀队友，而不是给敌人 ──
{
    const s = prep(['chengpu_shi', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9552)
    s.generals[1].hand = [card('dz-h1', BasicCardName.DODGE, CardSuit.HEART, 2) as any]
    s.generals[2].hand = [card('dz-h2', BasicCardName.ATTACK, CardSuit.SPADE, 7) as any]
    const pay: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'chengpu_shi_duzuo_target', candidateIndices: [0, 1, 2, 3, 4, 5],
    } as any, 0, pay)
    check('督佐 AI：优先把火【杀】补给断杀的队友（下标1），不给敌人', pay.targetIndex === 1, pay)
}

// ── 势程普·蔽扦：敌方仅溢出1张手牌时不值得用1点伤害换；溢出多张才扒牌 ──
{
    const s = prep(['chengpu_shi', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9553)
    const cp = s.generals[0]
    cp.hp = 4
    cp.hand = []
    const foe = s.generals[3]
    foe.hp = 3
    foe.hand = [1, 2, 3, 4].map(i => card(`bq-e${i}`, BasicCardName.DODGE, CardSuit.HEART, i) as any)
    const ctx = {
        skillId: 'chengpu_shi_biqian',
        options: [{ action: 'confirm', label: '发动' }, { action: 'target', label: '令其弃牌' }, { action: 'decline', label: '不发动' }],
        chengpu_shi_biqian_owner: 0,
        chengpu_shi_biqian_target: 3,
        chengpu_shi_biqian_amount: 1,
    }
    const out: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, ctx as any, 0, out)
    check('蔽扦 AI：敌方只多1张手牌且伤害不致命时放弃（保留伤害）', out.action === 'decline', out)

    foe.hand = [1, 2, 3, 4, 5, 6].map(i => card(`bq-f${i}`, BasicCardName.DODGE, CardSuit.HEART, i) as any)
    const out2: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { ...ctx, options: [{ action: 'target', label: '令其弃牌' }, { action: 'decline', label: '不发动' }] } as any, 0, out2)
    check('蔽扦 AI：敌方高牌量溢出≥2张时扒牌至体力值', out2.action === 'target', out2)
}

// ── 势程普·蔽扦：选定对象后必须转人工选牌，不再自动弃末尾手牌 ──
{
    const s = prep(['chengpu_shi', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9554)
    s.turnSerial = 9554
    const cp = s.generals[0]
    const target = s.generals[1]
    const attacker = s.generals[3]
    cp.hp = 4
    cp.hand = []
    target.hp = 3
    target.hand = [
        card('bq-m1', BasicCardName.DODGE, CardSuit.HEART, 1),
        card('bq-m2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('bq-m3', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('bq-m4', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('bq-m5', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ] as never
    dealDamage(s, attacker, target, 1, undefined, { fromSlash: true } as any)
    handleRespond(s, cp.playerId, { action: 'target' } as any)
    check('蔽扦：选择弃牌对象后弹出人工选牌（不自动弃置）',
        !!findPending(s, 'chengpu_shi_biqian_pick') && target.hand.length === 5,
        queue(s))
    handleRespond(s, target.playerId, { cardIds: ['bq-m4', 'bq-m5'] } as any)
    check('蔽扦：人工选牌弃置后手牌降至体力值且伤害-1', target.hand.length === 3 && target.hp === 3,
        { hand: target.hand.length, hp: target.hp })
}

finishChecks('乱斗池非族系第二十批·防御/团队保护主题（谋曹仁/势程普/SP程昱）')