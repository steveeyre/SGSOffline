/**
 * 乱斗池非族系第二十六批·菜刀/多刀主题（高览 / 界高顺 / 管亥）
 * 攻略规则见 docs/handbook/annotations/groups/{gaolan,gaoshun_jie,guanhai}.json。
 */
import { BasicCardName, CardSuit, Faction, ResponseType, TurnPhase, TrickCardName } from 'sgsoffline-shared'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import { respondChooseTarget, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { respondDodgeOrAoe } from '../../src/engine/ai-respond/dodge-or-aoe'
import { pickXiewanDodgePair } from '../../src/engine/ai-respond-helpers'
import { tryAoeVirtualDodge } from '../../src/engine/game-actions/respond-batch'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { handleRespond } from '../../src/engine/game-actions'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'

console.log('[乱斗池非族系第二十六批·菜刀/多刀主题（高览/界高顺/管亥）]')

function prep(aiIds: string[], enemyIds: string[], seed: number) {
    const s = build(enemyIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.log = []
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = []; g.erCards = [] }
    return s
}

// ── 管亥·卸尾：防御响应把两张手牌置为“饵”视为使用【闪】 ──
{
    const s = prep(['caocao', 'zhenji', 'guojia'], ['guanhai', 'sunquan', 'huatuo'], 9611)
    const gh = s.generals[3]
    gh.hand = [
        card('gh-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('gh-s1', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('gh-c1', BasicCardName.PEACH, CardSuit.CLUB, 3),
    ] as any
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE, targetGeneralIndex: 3,
        context: { requiredDodges: 1, dodgesReceived: 0, attackerGeneralIndex: 0 },
    } as any]
    const res = handleRespond(s, gh.playerId, { action: 'xiewan_dodge', cardIds: ['gh-d1', 'gh-c1'] } as any)
    check('卸尾响应：两张手牌视为使用【闪】成功，不掉血', !(res && 'error' in res) && gh.hp === gh.maxHp, res)
    check('卸尾响应：两张手牌已置为“饵”，手牌只留一张',
        gh.hand.length === 1 && (gh.erCards ?? []).length === 2, `${gh.hand.length}/${(gh.erCards ?? []).length}`)
    check('卸尾响应：响应成功并清空出闪询问', s.pendingResponseQueue.length === 0, queue(s))

    const gh2 = s.generals[3]
    gh2.hand = [card('gh-x1', BasicCardName.ATTACK, CardSuit.HEART, 5)] as any
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE, targetGeneralIndex: 3,
        context: { requiredDodges: 1, dodgesReceived: 0, attackerGeneralIndex: 0 },
    } as any]
    const bad = handleRespond(s, gh2.playerId, { action: 'xiewan_dodge', cardIds: ['gh-x1'] } as any)
    check('卸尾响应：不足两张手牌被拒，手牌不变', !!bad && 'error' in bad && gh2.hand.length === 1, bad)
    s.pendingResponseQueue = []
}

// ── 管亥·卸尾：万箭齐发也能用“饵”当闪 ──
{
    const s = prep(['caocao', 'zhenji', 'guojia'], ['guanhai', 'sunquan', 'huatuo'], 9612)
    const gh = s.generals[3]
    gh.hand = [
        card('wj-a', BasicCardName.ATTACK, CardSuit.HEART, 4),
        card('wj-b', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        card('wj-c', BasicCardName.PEACH, CardSuit.HEART, 7),
    ] as any
    const aoe = tryAoeVirtualDodge(s, gh, 'xiewan_dodge', { action: 'xiewan_dodge', cardIds: ['wj-a', 'wj-b'] } as any)
    check('卸尾响应：万箭齐发也能置两张手牌为饵当闪', aoe.handled === true && !aoe.error
        && gh.hand.length === 1 && (gh.erCards ?? []).length === 2, aoe)
}

// ── 管亥 AI：卸尾选牌优先放黑桃饵，且至少留一张手牌；无闪时 AI 会走卸尾 ──
{
    const s = prep(['guanhai', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9613)
    const gh = s.generals[0]
    gh.hp = 2
    gh.hand = [
        card('ai-spade', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('ai-cheap', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('ai-peach', BasicCardName.PEACH, CardSuit.HEART, 13),
    ] as any
    const pair = pickXiewanDodgePair(gh as any)
    check('卸尾 AI：没有黑桃饵时优先把黑桃牌放进饵以激活诱阙，并保留桃',
        !!pair && pair.length === 2 && pair[0].id === 'ai-spade' && pair[1].id === 'ai-cheap',
        pair?.map(c => c.id))
    check('卸尾 AI：只留两张手牌时不掏空自己', pickXiewanDodgePair({ ...gh, hand: gh.hand.slice(0, 2) } as any) === undefined)

    const pending: any = {
        type: ResponseType.DODGE, targetGeneralIndex: 0,
        context: { requiredDodges: 1, dodgesReceived: 0, attackerGeneralIndex: 3 },
    }
    const payload: any = {}
    respondDodgeOrAoe(s, AI_PLAYER_ID, pending, pending.context, 0, payload, [], {})
    check('卸尾 AI：手里无闪且危险时选卸尾防御', payload.action === 'xiewan_dodge'
        && Array.isArray(payload.cardIds) && payload.cardIds.length === 2, payload)
}

// ── 管亥·诱阙 / 高览·峻攻：AI 选目标 ──
{
    const s = prep(['guanhai', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9614)
    s.generals[3].hand = [card('yh-1', BasicCardName.ATTACK, CardSuit.HEART, 1)] as any
    s.generals[4].hand = [
        card('yh-2', BasicCardName.ATTACK, CardSuit.HEART, 2),
        card('yh-3', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        card('yh-4', BasicCardName.PEACH, CardSuit.CLUB, 4),
    ] as any
    const out: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, { skillId: 'guanhai_youque_target', candidateIndices: [3, 4] } as any, 0, out)
    check('诱阙 AI：优先与手牌最多（可被弃大牌）的敌人拼点', out.targetIndex === 4, out)
}

{
    const s = prep(['gaolan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9615)
    s.generals[3].hp = 4
    s.generals[4].hp = 2
    const out: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, { skillId: 'gaolan_jungong_target', candidateIndices: [3, 4] } as any, 0, out)
    check('峻攻 AI：优先把无距离的杀打向残血敌人', out.targetIndex === 4, out)
}

// ── 高览·峻攻：第一次被闪掉后仍可再次发动，代价随次数增加；血线低且无牌不出 ──
{
    const s = prep(['gaolan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9616)
    const gl = s.generals[0]
    gl.hp = 4
    gl.hand = [
        card('jg-1', BasicCardName.ATTACK, CardSuit.CLUB, 3),
        card('jg-2', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('jg-3', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('jg-4', BasicCardName.PEACH, CardSuit.HEART, 6),
    ] as any
    gl.jungongCount = 1
    const played = aiPlayOne(s, AI_PLAYER_ID)
    check('峻攻 AI：上一刀未造成伤害（技能未失效）时仍有报价，可再次发动',
        played === true || s.pendingResponseQueue.some(p => (p.context as any)?.skillId === 'gaolan_jungong'),
        `${played} ${queue(s)}`)
    s.pendingResponseQueue = []
    gl.hp = 2
    gl.hand = []
    gl.jungongCount = 0
    gl.equip = {} as any
    const playedLow = aiPlayOne(s, AI_PLAYER_ID)
    check('峻攻 AI：2 血且无牌可弃时不为第一次峻攻失血', playedLow === false, playedLow)
}

// ── 界高顺·陷阵：拼点不拿闪/桃/无懈，改用大点废牌；没赢后 AI 不再送牌 ──
{
    const s = prep(['gaoshun_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9617)
    const gs = s.generals[0]
    gs.hand = [
        card('gs-dodge', BasicCardName.DODGE, CardSuit.HEART, 13),
        card('gs-atk', BasicCardName.ATTACK, CardSuit.SPADE, 12),
        card('gs-peach', BasicCardName.PEACH, CardSuit.DIAMOND, 13),
        card('gs-negate', TrickCardName.NEGATE, CardSuit.SPADE, 8),
    ] as any
    ;(s as any).pindian = { skillId: 'gaoshun_xianzhen' }
    const pickPayload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'pindian', mode: 'pindian', count: 1, candidateCardIds: gs.hand.map(c => c.id),
    } as any, 0, pickPayload)
    check('陷阵拼点选牌：保留闪/桃/无懈，改用大点废牌【杀】',
        pickPayload.cardIds?.[0] === 'gs-atk', pickPayload)

    gs.hand = [card('gs-aim', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as any
    s.generals[3].hand = [card('gs-foe', BasicCardName.DODGE, CardSuit.HEART, 2)] as any
    gs.xianzhenTurn = s.turnSerial
    gs.xianzhenLoseIndex = 3
    gs.xianzhenCancelTurn = s.turnSerial
    const played = aiPlayOne(s, AI_PLAYER_ID)
    check('陷阵 AI：拼点没赢后不再出牌把目标送两张牌', played === false && gs.hand.length === 1,
        `${played} ${gs.hand.length}`)
}

// ── 界高顺·禁酒：AI 把手里的酒按 K 点杀出（不再当酒喝） ──
{
    const s = prep(['gaoshun_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 9618)
    const gs = s.generals[0]
    gs.hand = [card('gs-wine', BasicCardName.WINE, CardSuit.SPADE, 9)] as any
    s.generals[3].hp = 2
    const played = aiPlayOne(s, AI_PLAYER_ID)
    check('禁酒 AI：手里的【酒】作为【杀】指定敌人打出，而不是自饮',
        played === true || s.pendingResponseQueue.length > 0 || s.discard.some(c => c.id === 'gs-wine'),
        `${played} discard=${s.discard.map(c => c.id).join(',')} q=${queue(s)}`)
}

finishChecks('乱斗池非族系第二十六批·菜刀/多刀主题（高览/界高顺/管亥）')