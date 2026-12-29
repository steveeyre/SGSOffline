/**
 * 第七十八批：费祎【晏如】0 牌非法与 1/2 手牌 AI 发动，【和衷】方向选择只算普通锦囊并按数量取优。
 */
import { BasicCardName, CardSuit, CardCategory, Faction, TrickCardName, TrickType, TurnPhase } from 'sgsoffline-shared'
import { handleUseSkill } from '../../src/engine/game-actions'
import { respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { listPlayOptions } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第七十八批：费祎]')

function prep(aiIds: string[], humanIds: string[], seed: number) {
    const s = build(humanIds, aiIds, seed)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    s.deck = []
    for (const g of s.generals) { g.hp = g.maxHp; g.hand = []; g.equip = {} as any; g.judgeZone = [] }
    return s
}
const atk = (id: string, v = 7) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, v)
const peach = (id: string) => card(id, BasicCardName.PEACH, CardSuit.HEART, 6)
const instant = (id: string, v: number) => card(id, TrickCardName.DISMANTLE, CardSuit.SPADE, v, CardCategory.TRICK, { trickType: TrickType.INSTANT })
const delayed = (id: string, v: number) => card(id, TrickCardName.OVERINDULGENCE, CardSuit.HEART, v, CardCategory.TRICK, { trickType: TrickType.DELAYED })

// 晏如 AI：1 张（奇数）与 2 张（偶数）手牌都应报价，不再要求手牌 >=3
{
    const s1 = prep(['feiyi', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 138001)
    s1.generals[0].hand = [atk('h1')]
    const o1 = listPlayOptions(s1, AI_PLAYER_ID)
    check('晏如 AI：1 张手牌（奇数）也能报价发动', o1.some((o: any) => String(o.key ?? '').includes('feiyi_yanru')), o1.map((o: any) => o.key))

    const s2 = prep(['feiyi', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 138002)
    s2.generals[0].hand = [atk('h1'), atk('h2')]
    const o2 = listPlayOptions(s2, AI_PLAYER_ID)
    check('晏如 AI：2 张手牌（偶数）也能报价发动', o2.some((o: any) => String(o.key ?? '').includes('feiyi_yanru')), o2.map((o: any) => o.key))
}
// 晏如引擎：0 张手牌不能发动（不白摸三张）
{
    const s = prep(['feiyi', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 138003)
    s.deck = [peach('d1'), peach('d2'), peach('d3')]
    const res: any = handleUseSkill(s, AI_PLAYER_ID, { skillId: 'feiyi_yanru' } as any)
    check('晏如引擎：0 张手牌不能发动，不摸牌',
        !!res?.error && s.generals[0].hand.length === 0 && s.deck.length === 3,
        { res, hand: s.generals[0].hand.length, deck: s.deck.length })
}
// 和衷方向 AI：只把普通锦囊算入方向判断，延时锦囊不算
{
    const s = prep(['feiyi', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 138004)
    s.generals[0].hand = [delayed('j1', 12)]
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID,
        { skillId: 'feiyi_hezhong_mode', feiyi_hezhong_mode_shown: 7, options: [{ action: 'greater' }, { action: 'less' }, { action: 'skip' }] } as any,
        0, p)
    check('和衷方向 AI：手里只有延时锦囊时不选方向（skip）', p.action === 'skip', p)
}
// 和衷方向 AI：普通锦囊双向都有时按可命中的数量取优
{
    const s = prep(['feiyi', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 138005)
    s.generals[0].hand = [instant('l1', 3), instant('l2', 4), instant('g1', 12)]
    const p: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID,
        { skillId: 'feiyi_hezhong_mode', feiyi_hezhong_mode_shown: 7, options: [{ action: 'greater' }, { action: 'less' }, { action: 'skip' }] } as any,
        0, p)
    check('和衷方向 AI：小于方向普通锦囊更多时选 less', p.action === 'less', p)

    const s2 = prep(['feiyi', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 138006)
    s2.generals[0].hand = [instant('g1', 12)]
    const p2: any = {}
    respondSkillActivateConfirm(s2, AI_PLAYER_ID,
        { skillId: 'feiyi_hezhong_mode', feiyi_hezhong_mode_shown: 7, options: [{ action: 'greater' }, { action: 'less' }, { action: 'skip' }] } as any,
        0, p2)
    check('和衷方向 AI：仅大于方向有普通锦囊时选 greater', p2.action === 'greater', p2)
}

finishChecks('brawl-offense-56')