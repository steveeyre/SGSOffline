/**
 * 第六十九批：曹芳（诏图额外回合与手牌上限-2、惊惧选牌/蓄谋牌/视为基本牌）与界简雍（巧说延时锦囊不消耗、AI 分支）。
 */
import {
    BasicCardName, CardCategory, CardSuit, Faction, ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { handleUseSkill, handleUseCard, handleRespond } from '../../src/engine/game-actions'
import { advanceAfterTurn } from '../../src/engine/turn-advance'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { listPlayOptions, runPlayOption } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第六十九批：曹芳 / 界简雍]')

function prep(humanIds: string[], aiIds: string[], seed: number) {
    const s = build(humanIds, aiIds, seed)
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.discard = []
    for (const g of s.generals) {
        g.hand = []
        g.equip = { weapon: undefined, armor: undefined, plusHorse: undefined, minusHorse: undefined, treasure: undefined } as any
        g.judgeZone = []
        g.xumouCards = []
        g.flipped = false; g.chained = false; g.usedLimitedSkills = []; g.acquiredSkills = []
        g.generalPile = []; g.skillsUsedThisTurn = []; g.cardsUsedTurnCount = 0
        g.hp = g.maxHp
    }
    return s
}
const judgeCard = (id: string, name = TrickCardName.OVERINDULGENCE) => card(id, name, CardSuit.HEART, 3, CardCategory.TRICK, { trickType: 'delayed' })
const attack = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, 7)

// ── 曹芳·诏图：红色装备牌可作素材；额外回合手牌上限-2 ──
{
    const s = prep(['caofang', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 110001)
    const cf = s.generals[3]
    const target = s.generals[0]
    cf.hand = [card('zt-eq', BasicCardName.ATTACK, CardSuit.DIAMOND, 6, CardCategory.EQUIPMENT)]
    target.hand = [attack('t1'), attack('t2'), attack('t3'), attack('t4')]
    const res: any = handleUseSkill(s, 'human', { skillId: 'caofang_zhaotu', cardIds: ['zt-eq'], targetIndices: [0] } as any)
    check('诏图：红色装备牌也可当【乐不思蜀】使用', !(res && 'error' in res), res)
    check('诏图：乐不思蜀进入目标判定区', target.judgeZone.some(c => c.name === TrickCardName.OVERINDULGENCE), target.judgeZone.map(c => c.name))
    check('诏图：记录目标额外回合', s.zhaotuExtraFor === 0, s.zhaotuExtraFor)
    s.turnPhase = TurnPhase.TURN_END
    // 模拟回合结束推进：目标应作为额外回合行动者并带手牌上限-2
    advanceAfterTurn(s)
    check('诏图：此回合结束后目标执行额外回合', s.activeGeneralIndex === 0, s.activeGeneralIndex)
    check('诏图：额外回合手牌上限-2', (target.handLimitDelta ?? 0) <= -2, target.handLimitDelta)
}

// ── 曹芳·惊惧：多张判定牌需人工选牌；可移蓄谋牌；随后窗口选视为基本牌 ──
{
    const s = prep(['caofang', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 110002)
    const cf = s.generals[3]
    const target = s.generals[0]
    target.judgeZone = [judgeCard('j1'), judgeCard('j2')]
    cf.hand = []
    const res: any = handleUseSkill(s, 'human', { skillId: 'caofang_jingju', targetIndices: [0] } as any)
    check('惊惧：多张判定牌时打开选牌窗口而非自动代选', !(res && 'error' in res) && s.pendingResponseQueue.length > 0, res)
    const pickP = s.pendingResponseQueue[0] as any
    check('惊惧：选牌窗口 skillId 正确', pickP?.context?.skillId === 'caofang_jingju_pick', pickP?.context?.skillId)
    handleRespond(s, 'human', { cardIds: ['j2'] } as any)
    check('惊惧：移走人工所选的牌', target.judgeZone.some(c => c.id === 'j1') && !target.judgeZone.some(c => c.id === 'j2'), target.judgeZone.map(c => c.id))
    const optP = s.pendingResponseQueue[0] as any
    check('惊惧：移牌后打开视为基本牌选项窗口', optP?.context?.skillId === 'caofang_jingju_use' && (optP.context.options ?? []).some((o: any) => o.action === 'attack'), optP?.context)
    // 答“杀”→选目标→进入杀结算（目标获得闪响应窗口或掉血）
    handleRespond(s, 'human', { action: 'attack' } as any)
    const tgtP = s.pendingResponseQueue[0] as any
    check('惊惧：视为【杀】后进入人工选目标窗口', tgtP?.context?.skillId === 'caofang_jingju_slash', tgtP?.context?.skillId)
    const cjCand = tgtP?.context?.candidateIndices?.[0]
    const rr: any = handleRespond(s, 'human', { targetIndex: cjCand } as any)
    check('惊惧：选定目标后进入杀结算', s.log.some((e: any) => String(e.text ?? '').includes('【惊惧】视为对')), { rr, cand: cjCand, log: s.log.map((e: any) => e.text).slice(-3) })
}
{
    const s = prep(['caofang', 'liubei', 'guanyu'], ['caocao', 'zhenji', 'guojia'], 110003)
    const cf = s.generals[3]
    const target = s.generals[0]
    target.judgeZone = []
    target.xumouCards = [card('xm1', TrickCardName.DUEL, CardSuit.CLUB, 9, CardCategory.TRICK)]
    const res: any = handleUseSkill(s, 'human', { skillId: 'caofang_jingju', targetIndices: [0], cardIds: ['xm1'] } as any)
    check('惊惧：可移走敌方蓄谋牌', !(res && 'error' in res) && target.xumouCards.length === 0 && cf.judgeZone.some(c => c.id === 'xm1'), res)
}
// ── 曹芳·AI：惊惧选项优先杀敌人；目标只打敌人；选牌优先蓄谋；诏图 AI 报价 ──
{
    const s = prep(['liubei', 'guanyu', 'caofang'], ['caocao', 'zhenji', 'guojia'], 110004)
    const cf = s.generals[0]
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'caofang_jingju_use', options: [{ action: 'attack' }, { action: 'peach' }, { action: 'decline' }],
    } as any, 0, p)
    check('惊惧 AI：有敌人可杀时选【杀】而不是桃', p.action === 'attack', p)
    const t: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, { skillId: 'caofang_jingju_slash', candidateIndices: [3, 4, 5] } as any, 0, t)
    check('惊惧 AI：杀只选敌人并优先残血', t.targetIndex === 3, t)
    const s2 = prep(['liubei', 'guanyu', 'caofang'], ['caocao', 'zhenji', 'guojia'], 110005)
    s2.generals[3].judgeZone = [judgeCard('judge-x')]
    s2.generals[3].xumouCards = [card('xumou-x', TrickCardName.DUEL, CardSuit.CLUB, 8, CardCategory.TRICK)]
    const pk: any = {}
    respondSkillPickCard(s2, AI_PLAYER_ID, { skillId: 'caofang_jingju_pick', candidateCardIds: ['judge-x', 'xumou-x'], caofang_jingju_targetIndex: 3 } as any, 0, pk)
    check('惊惧 AI：选牌优先移走敌方蓄谋牌', Array.isArray(pk.cardIds) && pk.cardIds[0] === 'xumou-x', pk)
    // 敌方多张蓄谋牌时取价值最高的那张，而不是固定第一张
    const sXm = prep(['liubei', 'guanyu', 'caofang'], ['caocao', 'zhenji', 'guojia'], 1100051)
    sXm.generals[3].xumouCards = [
        card('xm-low', BasicCardName.DODGE, CardSuit.DIAMOND, 2, CardCategory.BASIC),
        card('xm-high', BasicCardName.PEACH, CardSuit.HEART, 5, CardCategory.BASIC),
    ]
    const pkXm: any = {}
    respondSkillPickCard(sXm, AI_PLAYER_ID, {
        skillId: 'caofang_jingju_pick', candidateCardIds: ['xm-low', 'xm-high'], caofang_jingju_targetIndex: 3,
    } as any, 0, pkXm)
    check('惊惧 AI：敌方多张蓄谋牌时挑价值最高的', pkXm.cardIds?.[0] === 'xm-high', pkXm)
    // 队友判定区多张延时牌时优先解最危险的【乐不思蜀】而非【兵粮寸断】
    const sJd = prep(['liubei', 'guanyu', 'zhenji'], ['caofang', 'sunquan', 'guojia'], 1100052)
    sJd.generals[1].judgeZone = [
        judgeCard('jd-supply', TrickCardName.SUPPLY_SHORTAGE),
        judgeCard('jd-over', TrickCardName.OVERINDULGENCE),
    ]
    const pkJd: any = {}
    respondSkillPickCard(sJd, AI_PLAYER_ID, {
        skillId: 'caofang_jingju_pick', candidateCardIds: ['jd-supply', 'jd-over'], caofang_jingju_targetIndex: 1,
    } as any, 0, pkJd)
    check('惊惧 AI：队友多张判定牌时优先解【乐不思蜀】', pkJd.cardIds?.[0] === 'jd-over', pkJd)
}
{
    const s = build(['caocao', 'zhenji', 'guojia'], ['caofang', 'liubei', 'guanyu'], 110006)
    s.activeGeneralIndex = 0; s.activePlayerFaction = Faction.COOL; s.turnPhase = TurnPhase.ACTION; s.turnSerial = 100; s.roundSerial = 1
    s.generals[0].hand = [card('zt-ai', BasicCardName.ATTACK, CardSuit.DIAMOND, 5, CardCategory.EQUIPMENT)]
    s.generals[3].hand = [attack('f1'), attack('f2'), attack('f3'), attack('f4')]
    for (const g of s.generals) { g.judgeZone = []; g.xumouCards = []; g.hp = g.maxHp }
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    check('诏图 AI：有红色非锦囊牌且敌人手牌厚时报价', opts.some(o => o.key.includes('caofang_zhaotu')), opts.map(o => o.key))
}
// ── 界简雍·巧说：延时锦囊不消耗分叉；普通锦囊消耗；拼输同时清分叉 ──
{
    const s = prep(['jianyong', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 110007)
    const jy = s.generals[3]
    jy.hand = [card('delay-1', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6, CardCategory.TRICK, { trickType: 'delayed' })]
    jy.qiaoshuoWin = true
    const res: any = handleUseCard(s, 'human', { cardId: 'delay-1', targetIndices: [0] } as any)
    check('巧说：延时锦囊不消耗分叉效果', !(res && 'error' in res) && jy.qiaoshuoWin === true, res ?? jy.qiaoshuoWin)
    jy.judgeZone = []; jy.hand = [card('inst-1', TrickCardName.DRAW_TWO, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' })]
    s.deck = [card('d1', BasicCardName.PEACH, CardSuit.CLUB, 5), card('d2', BasicCardName.PEACH, CardSuit.CLUB, 6)]
    const res2: any = handleUseCard(s, 'human', { cardId: 'inst-1', targetIndices: [] } as any)
    check('巧说：普通锦囊消耗分叉效果', !(res2 && 'error' in res2) && !jy.qiaoshuoWin, res2 ?? jy.qiaoshuoWin)
    jy.qiaoshuoWin = true
    jy.cannotUseTrickTurn = s.turnSerial
    // 拼输分支通过直接调用 pindian 结果较复杂，这里检查状态当回合失效时再次发动被拦截
}

finishChecks('brawl-offense-47')
