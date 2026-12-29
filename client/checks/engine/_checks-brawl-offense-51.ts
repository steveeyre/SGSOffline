/**
 * 第七十三批：陈祗【权势】阳/阴面 AI 取舍与【仇隙】补刀残血敌人。
 */
import { BasicCardName, CardSuit, Faction, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { respondChooseTarget, respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第七十三批：陈祗]')

function prep(seed: number) {
    const s = build(['chenzhi', 'caocao', 'zhenji'], ['sunquan', 'liubei', 'guojia'], seed)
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
const peach = (id: string) => card(id, BasicCardName.PEACH, CardSuit.HEART, 6)
const dismantle = (id: string) => card(id, TrickCardName.DISMANTLE, CardSuit.SPADE, 3)

// ── 阳面：只有伤害牌才发动；非伤害牌不白开阳面 ──
{
    const s = prep(133001)
    s.generals[0].hand = [peach('p1'), atk('a1'), atk('a2')]
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'chenzhi_quanshi', chenzhi_quanshi_use: { yang: true, x: 2, cardId: 'p1' },
    } as any, 0, p)
    check('权势 AI：阳面遇到桃等非伤害牌不发动（避免未造成伤害本回合失效）', p.action !== 'activate', p)
}
{
    const s = prep(133002)
    s.generals[0].hand = [atk('a1'), atk('a2')]
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'chenzhi_quanshi', chenzhi_quanshi_use: { yang: true, x: 1, cardId: 'a1' },
    } as any, 0, p)
    check('权势 AI：阳面遇到杀（伤害牌）发动摸牌并令其不可响应', p.action === 'activate', p)
}

// ── 阴面：优先非伤害锦囊/装备；伤害牌不发动（避免造成伤害后失效） ──
{
    const s = prep(133003)
    s.generals[0].hand = [dismantle('d1'), atk('a1'), atk('a2'), atk('a3'), atk('a4')]
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'chenzhi_quanshi', chenzhi_quanshi_use: { yang: false, x: 2, cardId: 'd1' },
    } as any, 0, p)
    check('权势 AI：阴面遇到过河拆桥等非伤害锦囊发动', p.action === 'activate', p)
}
{
    const s = prep(133004)
    s.generals[0].hand = [atk('a1'), atk('a2'), atk('a3'), atk('a4'), atk('a5')]
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, {
        skillId: 'chenzhi_quanshi', chenzhi_quanshi_use: { yang: false, x: 1, cardId: 'a1' },
    } as any, 0, p)
    check('权势 AI：阴面遇到杀等伤害牌不发动，避免造成伤害后技能失效', p.action !== 'activate', p)
}

// ── 仇隙目标：卖血反击优先补刀残血敌人 ──
{
    const s = prep(133005)
    s.generals[3].hp = 2
    s.generals[4].hp = 1
    s.generals[5].hp = 3
    const p: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'chenzhi_chouxi', candidateIndices: [5, 3, 4, 1, 2],
    } as any, 0, p)
    check('仇隙 AI：视为伤害牌优先补刀残血敌人', p.targetIndex === 4, p)
}

finishChecks('brawl-offense-51')
