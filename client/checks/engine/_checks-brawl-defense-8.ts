/**
 * 乱斗池非族系第十九批·防御/肉盾主题（周泰 / SP朱绩）
 * 攻略规则见 docs/handbook/annotations/groups/{zhoutai,zhuji_sp}.json。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, TurnPhase } from 'sgsoffline-shared'
import { respondSkillActivateConfirm } from '../../src/engine/ai-respond/skill-activate-confirm'
import { respondSkillPickCard } from '../../src/engine/ai-respond-skill-pick'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[乱斗池非族系第十九批·防御/肉盾主题（周泰/SP朱绩）]')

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

function aiConfirm(s: any, index: number, ctx: any): any {
    const out: any = {}
    respondSkillActivateConfirm(s, s.generals[index].playerId, ctx as any, index, out)
    return out
}

// ── 事尊 AI：敌方目标→额外结算；队友目标→引向自己；混合目标→放弃；胆卫必摸 ──
{
    const s = prep(['zhuji_sp', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], 9541)
    const zj = s.generals[0]
    const equipInHand: any = { ...card('sz-e1', BasicCardName.ATTACK, CardSuit.CLUB, 2), category: CardCategory.EQUIPMENT }
    zj.hand = [equipInHand]
    const baseCtx = {
        skillId: 'zhuji_sp_shizun_choose',
        zhuji_sp_shizun_owner: 0,
        zhuji_sp_shizun_card_id: 'c1',
        zhuji_sp_shizun_card_name: BasicCardName.ATTACK,
        zhuji_sp_shizun_card_suit: CardSuit.SPADE,
        zhuji_sp_shizun_card_value: 7,
        zhuji_sp_shizun_card_category: CardCategory.BASIC,
    }
    const foeTargets = aiConfirm(s, 0, { ...baseCtx, zhuji_sp_shizun_targets: [3] })
    check('事尊 AI：牌只以敌人为目标且有装备时选额外结算', foeTargets.action === 'extra', foeTargets)
    const allyTargets = aiConfirm(s, 0, { ...baseCtx, zhuji_sp_shizun_targets: [1] })
    check('事尊 AI：牌只以队友为目标且体力≥2时引向自己替其承伤', allyTargets.action === 'redirect', allyTargets)
    const mixedTargets = aiConfirm(s, 0, { ...baseCtx, zhuji_sp_shizun_targets: [1, 3] })
    check('事尊 AI：目标同时含队友和敌人时放弃（不双倍误伤队友）', mixedTargets.action === 'decline', mixedTargets)

    const dw = aiConfirm(s, 0, {
        skillId: 'zhuji_sp_danwei_confirm', zhuji_sp_danwei_owner: 0, zhuji_sp_danwei_target_count: 2,
    })
    check('胆卫 AI：成为牌目标后无代价摸牌必发动', dw.action === 'confirm', dw)

    // 事尊选牌 AI：弃保留价值最低的装备
    const payload: any = {}
    s.generals[0].hand = [
        { ...card('sz-high', BasicCardName.DODGE, CardSuit.HEART, 2), category: CardCategory.EQUIPMENT } as any,
        { ...card('sz-low', BasicCardName.ATTACK, CardSuit.SPADE, 7), category: CardCategory.EQUIPMENT } as any,
    ]
    respondSkillPickCard(s, s.generals[0].playerId, {
        skillId: 'zhuji_sp_shizun_pick', count: 1, mode: 'zhuji_sp_shizun_pick',
        candidateCardIds: ['sz-high', 'sz-low'],
    } as any, 0, payload)
    check('事尊选牌 AI：优先弃保留价值最低的装备',
        Array.isArray(payload.cardIds) && payload.cardIds.length === 1 && payload.cardIds[0] === 'sz-low',
        payload)
}

finishChecks('乱斗池非族系第十九批·防御/肉盾主题（周泰/SP朱绩）')