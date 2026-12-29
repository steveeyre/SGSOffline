/**
 * 第九十二批：黄承彦（解阵/择才/隐世）运行期 AI 与文本契约：
 * 修复前：解阵会把主公技一并替换掉；解阵 AI 固定按座次取第一个敌人；
 * 择才 AI 只看队友手牌数、不看锦囊牌数量（集智配合）。
 * 修复后：解阵保留主公技；解阵优先技能核心（可替换技能多）；择才优先锦囊多的队友。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { handleUseSkill } from '../../src/engine/game-actions'
import { respondChooseTarget } from '../../src/engine/ai-respond-branches'
import { listPlayOptions, runPlayOption } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第九十二批：黄承彦【解阵/择才/隐世】]')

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
    }
    return s
}

// 1. 解阵：主公技不替换（刘备被解阵后仍保留激将，仁德被替换为八阵）
{
    const s = prep(['huangchengyan', 'sunquan', 'huatuo'], ['liubei', 'machao', 'guojia'], 132001)
    handleUseSkill(s, AI_PLAYER_ID, { skillId: 'huangchengyan_jiezhen', targetIndices: [3] } as any)
    const target = s.generals[3]
    const lost = target.lostSkills ?? []
    const acquired = target.acquiredSkills ?? []
    check('解阵：不替换主公技（刘备保留激将，仁德被替换）',
        !lost.includes('liubei_jijiang') && lost.includes('liubei_rende')
        && acquired.includes('wolong_bazhen'),
        { lost, acquired })
}

// 2. 解阵 AI：按可替换技能数选核心敌人（郭嘉 2 个 > 曹操/马超各 1 个），而不是座次第一个
{
    const s = prep(['huangchengyan', 'sunquan', 'huatuo'], ['caocao', 'machao', 'guojia'], 132002)
    s.generals[0].hand = [card('hc2-a', BasicCardName.ATTACK, CardSuit.SPADE, 9)] as any
    const opt = listPlayOptions(s, AI_PLAYER_ID).find((o: any) => String(o.key).includes('huangchengyan_jiezhen'))
    check('解阵 AI：存在发动报价', !!opt, listPlayOptions(s, AI_PLAYER_ID).map((o: any) => o.key))
    if (opt) runPlayOption(s, AI_PLAYER_ID, opt.id)
    check('解阵 AI：优先封印技能核心郭嘉（index5），不动座次第一个曹操（index3）',
        (s.generals[5].lostSkills?.length ?? 0) >= 2
        && (s.generals[3].lostSkills?.length ?? 0) === 0,
        { caocao: s.generals[3].lostSkills, guojia: s.generals[5].lostSkills })
}

// 3. 解阵目标选择窗口 AI：同样优先技能核心（修复前取第一个候选）
{
    const s = prep(['huangchengyan', 'sunquan', 'huatuo'], ['caocao', 'machao', 'guojia'], 132003)
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'huangchengyan_jiezhen_target', candidateIndices: [3, 4, 5],
    } as any, 0, payload)
    check('解阵目标 AI：候选含曹操/马超/郭嘉时选郭嘉（技能核心）',
        payload.targetIndex === 5, payload)
}

// 4. 择才 AI：优先锦囊牌多的队友（配合【集智】），而非单纯手牌多
{
    const s = prep(['huangchengyan', 'sunquan', 'huatuo'], ['caocao', 'machao', 'guojia'], 132004)
    s.generals[1].hand = [
        card('hc4-a1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('hc4-a2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('hc4-a3', BasicCardName.DODGE, CardSuit.HEART, 10),
        card('hc4-a4', BasicCardName.DODGE, CardSuit.DIAMOND, 11),
        card('hc4-a5', BasicCardName.PEACH, CardSuit.HEART, 12),
    ] as any
    s.generals[2].hand = [
        card('hc4-b1', TrickCardName.DUEL, CardSuit.SPADE, 1, CardCategory.TRICK),
        card('hc4-b2', TrickCardName.NEGATE, CardSuit.SPADE, 11, CardCategory.TRICK),
    ] as any
    const payload: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'huangchengyan_zecai_target', candidateIndices: [1, 2],
    } as any, 0, payload)
    check('择才目标 AI：锦囊多的队友（华佗 2 锦囊）优先于手牌多的孙权（5 基础牌）',
        payload.targetIndex === 2, payload)
}

// 5. 解阵文本契约：可替换技能清单只含非锁定/限定/主公技，刘备仅被替换仁德
{
    const s = prep(['huangchengyan', 'sunquan', 'huatuo'], ['liubei', 'machao', 'guojia'], 132005)
    handleUseSkill(s, AI_PLAYER_ID, { skillId: 'huangchengyan_jiezhen', targetIndices: [3] } as any)
    const lost = s.generals[3].lostSkills ?? []
    check('解阵：君主刘备仅被替换仁德一个技能，激将不计入替换清单',
        lost.length === 1 && lost[0] === 'liubei_rende', lost)
}

finishChecks('乱斗池·黄承彦（解阵/择才/隐世）（第九十二批）')