/**
 * 第九十七批：界颜良文丑【双雄】权威文本与 AI：
 * 修复前：双雄结算后额外摸两张牌（权威文本无此效果）；确认 AI 无条件发动（同色手牌也发动）；
 * 弃牌 AI 只按最低价值选牌，可能弃掉少数色导致能当【决斗】的异色牌变少。
 * 修复后：双雄只弃一张定异色；两种颜色都有才发动；弃少数色留更多异色牌当决斗。
 */
import { BasicCardName, CardSuit, Faction, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks, findPending } from '../harness'

console.log('[第九十七批：界颜良文丑【双雄】]')

function prep(seed: number) {
    const s = build(['caocao', 'guojia', 'machao'], ['yanliangwenchou_jie', 'sunquan', 'huatuo'], seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    s.log = []
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
        g.equip = {} as any
        g.skillsUsedThisTurn = []
        g.shuangxiongColor = undefined
    }
    return s
}

// 1. 双雄结算：弃一张牌后只定颜色，不额外摸两张（修复前手牌 1 张变 3 张）
{
    const s = prep(137001)
    const yl = s.generals[0]
    yl.hand = [
        card('sx1-r', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('sx1-b', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ] as any
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'yanliang_shuangxiong', skillName: '双雄', skipAction: false },
    } as any]
    handleRespond(s, yl.playerId, { action: 'confirm' } as any)
    const pick = findPending(s, 'yanliang_shuangxiong_discard')
    check('双雄：确认后由本人挑选弃牌', !!pick, s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, yl.playerId, { cardIds: ['sx1-r'] } as any)
    check('双雄：弃红牌后黑牌可当【决斗】', yl.shuangxiongColor === 'black', yl.shuangxiongColor)
    check('双雄：弃一张后不额外摸两张，手牌只剩 1 张黑牌',
        yl.hand.length === 1 && yl.hand[0].id === 'sx1-b', yl.hand.map((c: any) => c.id))
}

// 2. 双雄确认 AI：手牌红黑都有才发动；全红手牌没有异色牌可转化，放弃
{
    const s = prep(137002)
    s.generals[0].hand = [
        card('sx2-r1', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('sx2-r2', BasicCardName.DODGE, CardSuit.DIAMOND, 8),
    ] as any
    const payAllRed: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yanliang_shuangxiong', options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 0, payAllRed)
    check('双雄确认 AI：全红手牌放弃发动（修复前无条件确认）', payAllRed.action === 'decline', payAllRed)

    s.generals[0].hand = [
        card('sx2-r3', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('sx2-b1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ] as any
    const payMixed: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'yanliang_shuangxiong', options: [{ action: 'confirm', label: '发动' }, { action: 'decline', label: '不发动' }],
    } as any, 0, payMixed)
    check('双雄确认 AI：红黑混合手牌发动', payMixed.action === 'confirm', payMixed)
}

// 3. 双雄弃牌 AI：弃少数红牌，留下 2 张黑牌当【决斗】（修复前按最低价值弃黑杀，只留 1 张红桃可转化）
{
    const s = prep(137003)
    s.generals[0].hand = [
        card('sx3-r', BasicCardName.PEACH, CardSuit.HEART, 12),
        card('sx3-b1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('sx3-b2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ] as any
    const payload: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'yanliang_shuangxiong_discard',
        candidateCardIds: s.generals[0].hand.map((c: any) => c.id),
    } as any, 0, payload)
    check('双雄弃牌 AI：弃少数色红桃，保留 2 张黑牌可当【决斗】',
        Array.isArray(payload.cardIds) && payload.cardIds[0] === 'sx3-r', payload)
}

finishChecks('乱斗池·界颜良文丑（双雄）（第九十七批）')