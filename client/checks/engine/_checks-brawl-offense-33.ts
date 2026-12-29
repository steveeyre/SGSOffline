/**
 * 第五十五批：界张松（强识/献图）与界郝昭（镇骨/整备）的攻略口径与运行期 AI 内化。
 */
import {
    BasicCardName, CardCategory, CardSuit, Faction, ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import {
    respondChooseTarget, respondSkillPickCard,
} from '../../src/engine/ai-respond-branches'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import { handleRespond } from '../../src/engine/game-actions'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

console.log('[第五十五批：界张松 / 界郝昭]')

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

// ── 界张松·强识：目标选与自己手牌类别最合拍者；展示同类别牌 ──
{
    const s = prep(['zhangsong_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99981)
    s.generals[0].hand = [
        card('qs-own1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('qs-own2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('qs-own3', BasicCardName.ATTACK, CardSuit.CLUB, 4),
    ]
    s.generals[1].hand = [
        card('qs-ally-basic', BasicCardName.ATTACK, CardSuit.HEART, 5),
        card('qs-ally-trick', TrickCardName.DRAW_TWO, CardSuit.HEART, 6, CardCategory.TRICK),
    ]
    s.generals[3].hand = [
        card('qs-foe-t1', TrickCardName.DRAW_TWO, CardSuit.DIAMOND, 2, CardCategory.TRICK),
        card('qs-foe-t2', TrickCardName.STEAL, CardSuit.DIAMOND, 3, CardCategory.TRICK),
        card('qs-foe-t3', TrickCardName.DISMANTLE, CardSuit.CLUB, 4, CardCategory.TRICK),
        card('qs-foe-t4', TrickCardName.DUEL, CardSuit.SPADE, 5, CardCategory.TRICK),
    ]
    const p: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'zhangsong_qiangshi', candidateIndices: [1, 3],
    } as any, 0, p)
    check('强识目标 AI：优先看手牌类别与自己三张基本牌更合拍的队友，而不是牌更多的敌人',
        p.targetIndex === 1, p)
}
{
    const s = prep(['zhangsong_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99982)
    s.generals[0].hand = [
        card('qs-pick-own1', TrickCardName.DRAW_TWO, CardSuit.HEART, 2, CardCategory.TRICK),
        card('qs-pick-own2', TrickCardName.STEAL, CardSuit.HEART, 3, CardCategory.TRICK),
        card('qs-pick-own3', TrickCardName.DISMANTLE, CardSuit.HEART, 4, CardCategory.TRICK),
    ]
    s.generals[3].hand = [
        card('qs-pick-basic', BasicCardName.DODGE, CardSuit.CLUB, 2),
        card('qs-pick-trick', TrickCardName.DUEL, CardSuit.SPADE, 3, CardCategory.TRICK),
        card('qs-pick-equip', 'crossbow', CardSuit.DIAMOND, 1, CardCategory.EQUIPMENT),
    ]
    const payload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'zhangsong_qiangshi',
        zhangsong_qiangshi_victimIndex: 3,
        candidateCardIds: ['qs-pick-basic', 'qs-pick-trick', 'qs-pick-equip'],
    } as any, 0, payload)
    check('强识展示 AI：展示敌人手里的锦囊牌（与张松三张锦囊同类）吃摸牌',
        Array.isArray(payload.cardIds) && payload.cardIds[0] === 'qs-pick-trick', payload)
}

// ── 界张松·献图：按队友伤害潜力决定给几张/不给；给牌适配菜刀/辅助并保留防御牌 ──
{
    const xtOpts = [
        { action: 'one', label: '摸一张牌，交给其一张牌' },
        { action: 'two', label: '摸两张牌，交给其两张牌' },
    ]
    const s = prep(['zhangsong_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99983)
    s.generals[0].hp = 2
    s.generals[0].hand = [card('xt-opt-cost', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    s.generals[1].hand = [
        card('xt-t1', BasicCardName.ATTACK, CardSuit.HEART, 3),
        card('xt-t2', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('xt-t3', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('xt-t4', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
    ]
    const lowHp = pickSkillOption(s, s.generals[0], AI_PLAYER_ID, 'zhangsong_xiantu', xtOpts,
        { zhangsong_xiantu_targetIndex: 1 } as any)
    check('献图选项 AI：自己残血（2血）时虽队友有伤害潜力也只献一张，避免卖血过头',
        lowHp === 'one', lowHp)

    const s2 = prep(['zhangsong_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99984)
    s2.generals[0].hp = 3
    s2.generals[0].hand = [card('xt-opt2-cost', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    s2.generals[1].hand = [
        card('xt-f1', BasicCardName.ATTACK, CardSuit.HEART, 3),
        card('xt-f2', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('xt-f3', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('xt-f4', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        card('xt-f5', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('xt-f6', BasicCardName.DODGE, CardSuit.CLUB, 8),
    ]
    const fullHand = pickSkillOption(s2, s2.generals[0], AI_PLAYER_ID, 'zhangsong_xiantu', xtOpts,
        { zhangsong_xiantu_targetIndex: 1 } as any)
    check('献图选项 AI：队友手牌已饱满（6张）时不献图白送牌',
        fullHand === 'decline', fullHand)

    const s3 = prep(['zhangsong_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99985)
    s3.generals[0].hp = 3
    s3.generals[0].hand = [
        card('xt-nodmg-1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('xt-nodmg-2', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ]
    s3.generals[1].hand = [
        card('xt-nodmg-t1', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('xt-nodmg-t2', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    const noDamage = pickSkillOption(s3, s3.generals[0], AI_PLAYER_ID, 'zhangsong_xiantu', xtOpts,
        { zhangsong_xiantu_targetIndex: 1 } as any)
    check('献图选项 AI：自己与队友都没有伤害牌时放弃，不拿1点体力赌空献图',
        noDamage === 'decline', noDamage)
}
{
    const s = prep(['zhangsong_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99986)
    s.generals[0].hand = [
        card('xt-give-slash', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('xt-give-wine', BasicCardName.WINE, CardSuit.SPADE, 3),
        card('xt-give-dodge', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('xt-give-peach', BasicCardName.PEACH, CardSuit.HEART, 5),
    ]
    s.generals[1].hand = [card('xt-give-target-slash', BasicCardName.ATTACK, CardSuit.HEART, 6)]
    const payload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'zhangsong_xiantu_give',
        zhangsong_xiantu_giveToIndex: 1,
        zhangsong_xiantu_giveCount: 1,
        candidateCardIds: ['xt-give-slash', 'xt-give-wine', 'xt-give-dodge', 'xt-give-peach'],
    } as any, 0, payload)
    check('献图交牌 AI：给菜刀队友优先交【杀】，不交桃/闪，也不把酒当废牌先扔',
        Array.isArray(payload.cardIds) && payload.cardIds[0] === 'xt-give-slash', payload)

    const s2 = prep(['zhangsong_jie', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99987)
    s2.generals[0].hand = [
        card('xt-give2-slash', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('xt-give2-trick', TrickCardName.DRAW_TWO, CardSuit.HEART, 3, CardCategory.TRICK),
        card('xt-give2-dodge', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    s2.generals[1].hand = [card('xt-give2-target-trick', TrickCardName.STEAL, CardSuit.HEART, 5, CardCategory.TRICK)]
    const payload2: any = {}
    respondSkillPickCard(s2, AI_PLAYER_ID, {
        skillId: 'zhangsong_xiantu_give',
        zhangsong_xiantu_giveToIndex: 1,
        zhangsong_xiantu_giveCount: 1,
        candidateCardIds: ['xt-give2-slash', 'xt-give2-trick', 'xt-give2-dodge'],
    } as any, 0, payload2)
    check('献图交牌 AI：给辅助队友优先交锦囊，不把锦囊先交光也不乱塞闪',
        Array.isArray(payload2.cardIds) && payload2.cardIds[0] === 'xt-give2-trick', payload2)
}

// ── 界郝昭·镇骨：目标按自己手牌数选（多牌包养缺牌队友 vs 少牌压富敌）；由郝昭本人决定摸/弃 ──
{
    const s = prep(['haozhao', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99988)
    s.generals[0].hand = [
        card('zg-self1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zg-self2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('zg-self3', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('zg-self4', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('zg-self5', BasicCardName.DODGE, CardSuit.HEART, 6),
    ]
    s.generals[1].hand = [card('zg-ally1', BasicCardName.DODGE, CardSuit.CLUB, 7)]
    s.generals[2].hand = [
        card('zg-ally2-a', BasicCardName.DODGE, CardSuit.CLUB, 2),
        card('zg-ally2-b', BasicCardName.DODGE, CardSuit.CLUB, 3),
        card('zg-ally2-c', BasicCardName.DODGE, CardSuit.CLUB, 4),
        card('zg-ally2-d', BasicCardName.DODGE, CardSuit.CLUB, 5),
        card('zg-ally2-e', BasicCardName.DODGE, CardSuit.CLUB, 6),
    ]
    s.generals[3].hand = [
        card('zg-foe1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('zg-foe2', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('zg-foe3', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('zg-foe4', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('zg-foe5', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('zg-foe6', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    const p: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'haozhao_zhengu', candidateIndices: [1, 2, 3, 4, 5],
    } as any, 0, p)
    check('镇骨目标 AI：自己5张手牌时选1张手牌的队友（可补4张），不选只压1张的6张敌人',
        p.targetIndex === 1, p)
}
{
    const s = prep(['haozhao', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99989)
    s.generals[0].hand = [card('zg-sup-self', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.generals[1].hand = [card('zg-sup-ally', BasicCardName.DODGE, CardSuit.HEART, 3)]
    s.generals[3].hand = [
        card('zg-sup-f1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('zg-sup-f2', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('zg-sup-f3', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('zg-sup-f4', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    const p: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'haozhao_zhengu', candidateIndices: [1, 2, 3, 4, 5],
    } as any, 0, p)
    check('镇骨目标 AI：自己只剩1张手牌时改压4张手牌的敌人，强制其弃到1张',
        p.targetIndex === 3, p)
}
{
    const s = prep(['haozhao', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99990)
    s.generals[0].hand = [
        card('zg-eng-s1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zg-eng-s2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('zg-eng-s3', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('zg-eng-s4', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('zg-eng-s5', BasicCardName.DODGE, CardSuit.HEART, 6),
    ]
    s.generals[1].hand = [card('zg-eng-ally1', BasicCardName.DODGE, CardSuit.CLUB, 7)]
    s.deck = Array.from({ length: 10 }, (_, i) => card(`zg-eng-deck${i}`, BasicCardName.ATTACK, CardSuit.SPADE, (i % 13) + 2))
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: 0,
        context: { skillId: 'haozhao_zhengu', skillName: '镇骨', candidateIndices: [1, 2, 3, 4, 5] },
    } as any]
    const res = handleRespond(s, AI_PLAYER_ID, { targetIndex: 1 } as any)
    const ask = findPending(s, 'haozhao_zhengu')
    check('镇骨引擎：选目标后询问郝昭本人（不是由被镇骨队友自选）',
        res === undefined && ask?.targetGeneralIndex === 0 && ask?.context.haozhao_zhengu_targetIndex === 1,
        { res, tg: ask?.targetGeneralIndex, ctx: ask?.context })
    handleRespond(s, AI_PLAYER_ID, { action: 'draw' } as any)
    check('镇骨引擎：郝昭选摸牌后由队友摸至郝昭手牌数（5张）',
        s.generals[1].hand.length === 5, s.generals[1].hand.length)
}
{
    const s = prep(['haozhao', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99991)
    s.generals[0].hand = [card('zg-dis-s1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.generals[3].hand = [
        card('zg-dis-f1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('zg-dis-f2', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('zg-dis-f3', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('zg-dis-f4', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: 0,
        context: { skillId: 'haozhao_zhengu', skillName: '镇骨', candidateIndices: [1, 2, 3, 4, 5] },
    } as any]
    handleRespond(s, AI_PLAYER_ID, { targetIndex: 3 } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'discard' } as any)
    check('镇骨引擎：郝昭选弃牌后敌人手牌被压至与郝昭相同（1张）',
        s.generals[3].hand.length === 1, s.generals[3].hand.length)
}

// ── 界郝昭·整备：满血不空选②弃牌回血；受伤才弃牌回血；低血不硬开① ──
{
    const zbOpts = [
        { action: 'lose', label: '失去1点体力，然后摸两张牌' },
        { action: 'discard', label: '弃置两张牌，若你已受伤则回复1点体力' },
    ]
    const s = prep(['haozhao', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99992)
    s.generals[0].hp = 4
    s.generals[0].hand = [
        card('zb-full1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('zb-full2', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('zb-full3', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    const full = pickSkillOption(s, s.generals[0], AI_PLAYER_ID, 'haozhao_zhengbei', zbOpts, {} as any)
    check('整备选项 AI：未受伤且血线安全（4血）时选①失去体力摸两张，不空选②弃牌',
        full === 'lose', full)

    const s2 = prep(['haozhao', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99993)
    s2.generals[0].hp = 2
    s2.generals[0].hand = [
        card('zb-hurt1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('zb-hurt2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    const hurt = pickSkillOption(s2, s2.generals[0], AI_PLAYER_ID, 'haozhao_zhengbei', zbOpts, {} as any)
    check('整备选项 AI：已受伤且弃得出两张时选②弃牌回复1点体力',
        hurt === 'discard', hurt)

    const s3 = prep(['haozhao', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99994)
    s3.generals[0].hp = 2
    s3.generals[0].maxHp = 2
    s3.generals[0].hand = [
        card('zb-low1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('zb-low2', BasicCardName.ATTACK, CardSuit.SPADE, 3),
    ]
    const low = pickSkillOption(s3, s3.generals[0], AI_PLAYER_ID, 'haozhao_zhengbei', zbOpts, {} as any)
    check('整备选项 AI：满血但仅2血且弃牌不能回血时放弃，不空选②也不冒险失去体力',
        low === 'decline', low)
}
{
    const s = prep(['haozhao', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 99995)
    s.generals[0].hand = [
        card('zb-pick-junk', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('zb-pick-dodge', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('zb-pick-peach', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    const payload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'haozhao_zhengbei', count: 2, exactCount: true,
        candidateCardIds: ['zb-pick-junk', 'zb-pick-dodge', 'zb-pick-peach'],
    } as any, 0, payload)
    check('整备弃牌 AI：弃两张时保留【桃】【闪】，优先丢非防御牌',
        Array.isArray(payload.cardIds) && payload.cardIds.length === 2
            && payload.cardIds.includes('zb-pick-junk')
            && !payload.cardIds.includes('zb-pick-peach'),
        payload)
}

finishChecks('第五十五批')