/**
 * 第七十批：孙峻【备诛】AI 分配（摸牌给己方、伤害给残血敌人、弃牌给牌多敌人、弃牌优先丢废牌）。
 */
import { BasicCardName, CardCategory, CardSuit, Faction, TurnPhase } from 'sgsoffline-shared'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第七十批：孙峻·备诛]')

function prep(seed: number) {
    const s = build(['caocao', 'zhenji', 'guojia'], ['sunjun', 'liubei', 'guanyu'], seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    for (const g of s.generals) {
        g.hand = []
        g.hp = g.maxHp
        g.judgeZone = []
        g.xumouCards = []
    }
    return s
}
const atk = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, 7)
const peach = (id: string) => card(id, BasicCardName.PEACH, CardSuit.HEART, 8)
const dodge = (id: string) => card(id, BasicCardName.DODGE, CardSuit.DIAMOND, 4)

// ── 剩余项分配：摸牌项优先自己；候选故意把敌人排在最前，修复前 generic 会选错 ──
{
    const s = prep(120001)
    const p: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'sunjun_beizhu_other', candidateIndices: [3, 4, 0],
        sunjun_beizhu_plan: [0, 1, 2], sunjun_beizhu_count: 2,
    } as any, 0, p)
    check('备诛 AI：摸牌项优先留给自己/己方而不是敌人', p.targetIndex === 0, p)
}
// ── 伤害项：敌人中选残血；候选顺序 [4,3,5]，体力分别 3/2/1 ──
{
    const s = prep(120002)
    s.generals[3].hp = 2; s.generals[4].hp = 3; s.generals[5].hp = 1
    const p: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'sunjun_beizhu_other', candidateIndices: [4, 3, 5],
        sunjun_beizhu_plan: [0, 1, 2], sunjun_beizhu_count: 0,
    } as any, 0, p)
    check('备诛 AI：伤害项打残血敌人', p.targetIndex === 5, p)
}
// ── 弃牌项：敌人中选牌最多；候选顺序 [3,5,4]，手牌数 1/0/3 ──
{
    const s = prep(120003)
    s.generals[3].hand = [atk('a')]
    s.generals[4].hand = [atk('b'), atk('c'), atk('d')]
    const p: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'sunjun_beizhu_other', candidateIndices: [3, 5, 4],
        sunjun_beizhu_plan: [0, 1, 2], sunjun_beizhu_count: 1,
    } as any, 0, p)
    check('备诛 AI：弃牌项拆手牌/装备最多的敌人', p.targetIndex === 4, p)
}
// ── 选项：先执行摸牌项（exec:2），再考虑弃牌/伤害 ──
{
    const s = prep(120004)
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'sunjun_beizhu_ask', options: [{ action: 'exec:0' }, { action: 'exec:1' }, { action: 'exec:2' }],
        sunjun_beizhu_plan: [0, 1, 2],
    } as any, 0, p)
    check('备诛 AI：满足多项时自己执行摸牌项', p.action === 'exec:2', p)
}
{
    const s = prep(120005)
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'sunjun_beizhu_swap', options: [{ action: 'swap01' }, { action: 'swap12' }, { action: 'decline' }],
        sunjun_beizhu_plan: [0, 1, 2],
    } as any, 0, p)
    check('备诛 AI：回合开始把摸牌项前移（swap12）', p.action === 'swap12', p)
}
// ── 弃牌选牌：优先丢低价值废牌，不把桃丢掉 ──
{
    const s = prep(120006)
    const owner = s.generals[0]
    owner.hand = [peach('p1'), atk('j1'), dodge('j2')]
    const p: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'sunjun_beizhu_discard', sunjun_beizhu_count: 2, sunjun_beizhu_discardee: 0,
        count: 2, candidateCardIds: ['p1', 'j1', 'j2'],
    } as any, 0, p)
    check('备诛 AI：弃两张时保留桃，丢低价值牌',
        Array.isArray(p.cardIds) && p.cardIds.length === 2 && !p.cardIds.includes('p1'),
        { p, hand: owner.hand.map(c => c.id) })
}

finishChecks('brawl-offense-48')
