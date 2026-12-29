/**
 * 第七十四批：何进【诏兵】【诛宦】可选确认/人工选牌与 AI，顾雍【慎行】【秉壹】AI 组合与目标优先级。
 */
import { BasicCardName, CardSuit, Faction, TurnPhase } from 'sgsoffline-shared'
import { respondChooseTarget, respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { handleRespond } from '../../src/engine/game-actions'
import { maybeJinmingZhaobingXiangxuEndPhase, maybeZhuhuanPrepPhase } from '../../src/engine/game-actions/laiyinger-skills'
import { listPlayOptions } from '../../src/engine/local-ai'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第七十四批：何进·顾雍]')

function prep(aiIds: string[], humanIds: string[], seed: number) {
    const s = build(humanIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = []; g.equip = {} as any; g.judgeZone = [] }
    return s
}
const atk = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, 7)
const heartAtk = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.HEART, 7)
const peach = (id: string) => card(id, BasicCardName.PEACH, CardSuit.HEART, 6)

// ── 诏兵：可选确认，不自动清空手牌 ──
{
    const s = prep(['hejin', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 134001)
    s.generals[0].hand = [atk('h1'), peach('h2')]
    maybeJinmingZhaobingXiangxuEndPhase(s, s.generals[0])
    const ask = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'hejin_zhaobing_ask')
    check('诏兵：结束阶段先弹可选确认，未确认前不自动弃置全部手牌', !!ask && s.generals[0].hand.length === 2, { ask: !!ask, hand: s.generals[0].hand.length })
}
{
    const s = prep(['hejin', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 134002)
    s.generals[0].hand = [atk('h1'), peach('h2')]
    maybeJinmingZhaobingXiangxuEndPhase(s, s.generals[0])
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' })
    check('诏兵：选择不发动时保留全部手牌且不弹目标选择', s.generals[0].hand.length === 2
        && !s.pendingResponseQueue.some((p: any) => p.context?.skillId === 'hejin_zhaobing_target'), s.pendingResponseQueue.length)
}
{
    const s = prep(['hejin', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 134003)
    s.generals[0].hand = [atk('h1'), peach('h2')]
    maybeJinmingZhaobingXiangxuEndPhase(s, s.generals[0])
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm' })
    const tgt = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'hejin_zhaobing_target')
    check('诏兵：确认后弃置全部手牌并进入目标选择', s.generals[0].hand.length === 0 && !!tgt, { hand: s.generals[0].hand.length, tgt: !!tgt })
}
// AI：手牌够多且敌方存在无杀者时确认
{
    const s = prep(['hejin', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 134004)
    s.generals[0].hand = [atk('h1'), atk('h2'), atk('h3')]
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'hejin_zhaobing_ask', hejin_zhaobing_x: 3 } as any, 0, p)
    check('诏兵 AI：血量安全、手牌≥2且敌方有可压目标时选择发动', p.action === 'confirm', p)
}
{
    const s = prep(['hejin', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 134005)
    s.generals[0].hp = 1
    s.generals[0].hand = [atk('h1'), atk('h2'), atk('h3')]
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'hejin_zhaobing_ask', hejin_zhaobing_x: 3 } as any, 0, p)
    check('诏兵 AI：1 血时不把全部手牌打光', p.action !== 'confirm', p)
}
// 诏兵目标：优先无杀且手牌多的敌人
{
    const s = prep(['hejin', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 134006)
    s.generals[3].hand = [atk('e1'), atk('e2'), atk('e3'), atk('e4')]
    s.generals[4].hand = [peach('e5'), peach('e6')]
    s.generals[5].hand = [atk('e7')]
    const p: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'hejin_zhaobing_target', candidateIndices: [1, 2, 3, 4, 5], hejin_zhaobing_remaining: 1, hejin_zhaobing_chosen: [],
    } as any, 0, p)
    check('诏兵 AI：优先选手里无杀可交的敌人（逼失去体力）', p.targetIndex === 4, p)
}
// ── 诛宦：可选确认，不自动展示/弃杀；伤害弃牌走人工选牌 ──
{
    const s = prep(['hejin', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 134007)
    s.generals[0].hand = [atk('h1'), peach('h2')]
    maybeZhuhuanPrepPhase(s, s.generals[0])
    const ask = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'hejin_zhuhuan_ask')
    check('诛宦：准备阶段先弹可选确认，未确认前不自动弃杀', !!ask && s.generals[0].hand.length === 2, { ask: !!ask, hand: s.generals[0].hand.length })
}
{
    const s = prep(['hejin', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 134008)
    s.generals[0].hp = 2
    s.generals[0].hand = [atk('h1')]
    maybeZhuhuanPrepPhase(s, s.generals[0])
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm' })
    const tgt = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'hejin_zhuhuan_target')
    check('诛宦：确认后才弃置手牌中的杀并进入目标选择', s.generals[0].hand.length === 0 && !!tgt, { hand: s.generals[0].hand.length, tgt: !!tgt })
}
{
    const s = prep(['hejin', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 134009)
    s.generals[0].hp = 2
    s.generals[0].hand = [atk('h1')]
    s.generals[3].hand = [peach('c1'), atk('c2'), atk('c3')]
    maybeZhuhuanPrepPhase(s, s.generals[0])
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm' })
    handleRespond(s, AI_PLAYER_ID, { targetIndex: 3 })
    // 目标选择伤害分支
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'damage' })
    const pick = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'hejin_zhuhuan_discard')
    check('诛宦：目标受伤后的弃牌应弹人工选牌窗口，不自动替其弃牌', !!pick && s.generals[3].hand.length === 3, { pick: !!pick, hand: s.generals[3].hand.length })
}
// 诛宦目标：优先残血敌人
{
    const s = prep(['hejin', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 134010)
    s.generals[3].hp = 4; s.generals[4].hp = 1; s.generals[5].hp = 3
    const p: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, { skillId: 'hejin_zhuhuan_target', candidateIndices: [1, 2, 3, 4, 5] } as any, 0, p)
    check('诛宦 AI：目标优先选残血敌人', p.targetIndex === 4, p)
}

// ── 顾雍：慎行（非界）也可与秉壹组合；秉壹目标按受伤/缺牌优先 ──
{
    const s = prep(['guyong', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 134011)
    s.generals[0].hand = [heartAtk('g1'), heartAtk('g2'), atk('g3')]
    s.deck = [peach('d1'), peach('d2'), peach('d3')]
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    const offer = opts.find((o: any) => String(o.key ?? '').includes('shenxing'))
    check('顾雍 AI：慎行溢出的 2 张同花色牌（含组合弃桃/杀）给出慎行选项', !!offer, opts.map((o: any) => o.key).slice(0, 12))
}
{
    const s = prep(['guyong', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 134012)
    s.generals[1].hp = 1; s.generals[1].hand = []
    s.generals[2].hp = s.generals[2].maxHp; s.generals[2].hand = [peach('a1'), peach('a2')]
    const p: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, { skillId: 'guyong_bingyi', maxPicks: 1, candidateIndices: [1, 2, 3, 4, 5] } as any, 0, p)
    check('秉壹 AI：优先给受伤且手牌少的己方队友', p.targetIndices?.[0] === 1, p)
}

finishChecks('brawl-offense-52')
