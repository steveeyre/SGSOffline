/**
 * 第九十四批：志张角【天启】运行期 AI 补全：
 * 修复前：天启 AI 只把敌方当目标，完全忽略“对队友/自己封置全部手牌或众信记录牌名后可摸至体力上限”的攻略用法；
 * 修复后：敌方按封置张数评分，队友/自己按可补牌数评分；只有敌方有收益时才封敌人。
 */
import { BasicCardName, CardSuit, Faction, TurnPhase } from 'sgsoffline-shared'
import { respondChooseTarget } from '../../src/engine/ai-respond-branches'
import { listPlayOptions, runPlayOption } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第九十四批：志张角【天启】]')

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
    for (const g of s.generals) {
        g.hp = g.maxHp; g.hand = []; g.erCards = []; g.judgeZone = []
        g.equip = {} as any
        g.skillsUsedThisTurn = []
        g.lostSkills = []
        g.acquiredSkills = []
        g.tianqiCards = []
    }
    ;(s as any).usedCardNamesThisTurn = ['attack']
    return s
}

// 1. 天启目标 AI：队友只剩 1 张本回合用过的牌且残血（可摸至体力上限），优于只封敌人 1 张
{
    const s = prep(['zhangjiao_zhi', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'machao'], 134001)
    s.generals[1].hp = 1
    s.generals[1].hand = [card('zq1-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as any
    s.generals[3].hand = [card('zq1-b', BasicCardName.ATTACK, CardSuit.CLUB, 8)] as any
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'zhangjiao_zhi_tianqi', candidateIndices: [1, 3],
    } as any, 0, payload)
    check('天启目标 AI：队友封置全部手牌可摸至体力上限时选队友（index1）而非只封敌人 1 张',
        payload.targetIndex === 1, payload)
}

// 2. 天启出牌 AI：没有敌人带“本回合用过牌名”的手牌时，仍会为残血队友/自己补牌而报价
{
    const s = prep(['zhangjiao_zhi', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'machao'], 134002)
    s.generals[1].hp = 1
    s.generals[1].hand = [card('zq2-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as any
    s.generals[3].hand = [card('zq2-b', BasicCardName.DODGE, CardSuit.HEART, 10)] as any
    const opt = listPlayOptions(s, AI_PLAYER_ID).find((o: any) => String(o.key).includes('zhangjiao_zhi_tianqi'))
    check('天启 AI：仅队友有补牌收益时也报价（修复前只找敌人导致不报价）', !!opt,
        listPlayOptions(s, AI_PLAYER_ID).map((o: any) => o.key))
    if (opt) runPlayOption(s, AI_PLAYER_ID, opt.id)
    check('天启 AI：实际封置队友手牌并令其可补至体力上限',
        (s.generals[1].tianqiCards?.length ?? 0) === 1 && s.generals[1].hand.length === 0,
        { tianqi: s.generals[1].tianqiCards, hand: s.generals[1].hand.length })
}

// 3. 天启目标 AI：敌方封置 3 张的压制收益高于队友补 2 张时，仍优先封敌人
{
    const s = prep(['zhangjiao_zhi', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'machao'], 134003)
    s.generals[1].hp = 2
    s.generals[1].hand = [card('zq3-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as any
    s.generals[3].hand = [
        card('zq3-b1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zq3-b2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('zq3-b3', BasicCardName.ATTACK, CardSuit.HEART, 9),
    ] as any
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'zhangjiao_zhi_tianqi', candidateIndices: [1, 3],
    } as any, 0, payload)
    check('天启目标 AI：敌人 3 张可封时优先封敌人（index3）', payload.targetIndex === 3, payload)
}

finishChecks('乱斗池·志张角（天启）（第九十四批）')