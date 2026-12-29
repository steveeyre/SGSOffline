/**
 * 第七十五批：界李儒【灭计】目标/选项与压顶选牌，【焚城】发动时机与受击取舍，【绝策】目标。
 */
import { BasicCardName, CardSuit, CardCategory, EquipmentCardName, EquipSlot, Faction, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import { respondChooseTarget } from '../../src/engine/ai-respond-branches'
import { listPlayOptions, runPlayOption } from '../../src/engine/local-ai'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第七十五批：界李儒]')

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
const peach = (id: string) => card(id, BasicCardName.PEACH, CardSuit.HEART, 6)
const dodge = (id: string) => card(id, BasicCardName.DODGE, CardSuit.HEART, 2)
const blackTrick = (id: string) => card(id, TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK)
const blackNegate = (id: string) => card(id, TrickCardName.NEGATE, CardSuit.SPADE, 10, CardCategory.TRICK)
const horse = (id: string) => card(id, EquipmentCardName.CROSSBOW, CardSuit.CLUB, 5, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON } as any)

// 灭计 AI 目标：优先有锦囊的敌人（即使手牌比另一敌人少），且用低价值黑锦囊压顶
{
    const s = prep(['liru', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 135001)
    s.generals[0].hand = [blackTrick('m1'), blackNegate('m2'), peach('p1')]
    s.generals[3].hand = [atk('e1'), atk('e2'), dodge('e3'), peach('e4')]
    s.generals[4].hand = [blackTrick('e5'), peach('e6')]
    s.deck = [peach('d1'), peach('d2')]
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    const offered = opts.find((o: any) => String(o.key ?? '').includes('liru_mieji'))
    const ran = offered ? runPlayOption(s, AI_PLAYER_ID, offered.id) : false
    const hit = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'liru_mieji')
    check('灭计 AI：优先有锦囊且手牌多的敌人（不只看总牌数）', ran && hit?.targetGeneralIndex === 4, { ran, target: hit?.targetGeneralIndex })
    check('灭计 AI：压顶选择低价值黑锦囊（不丢无懈）', s.deck[0]?.id === 'm1', { top: s.deck[0]?.id })
}
// 灭计选项 AI：只有一张非锦囊时弃两张项只弃一张；否则交非无懈锦囊
{
    const s = prep(['liru', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 135002)
    const self = s.generals[3] as any
    self.hand = [peach('p1'), blackTrick('t1')]
    const opt = (a: string) => ({ action: a, label: a })
    const choice = pickSkillOption(s, self, HUMAN_PLAYER_ID, 'liru_mieji', [opt('give_trick'), opt('discard_two')], {})
    check('灭计选项 AI：手里只有一张非锦囊时选弃牌项（只需弃一张）', choice === 'discard_two', choice)
}
{
    const s = prep(['liru', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 135003)
    const self = s.generals[3] as any
    self.hand = [peach('p1'), dodge('p2'), blackTrick('t1')]
    const opt = (a: string) => ({ action: a, label: a })
    const choice = pickSkillOption(s, self, HUMAN_PLAYER_ID, 'liru_mieji', [opt('give_trick'), opt('discard_two')], {})
    check('灭计选项 AI：有两张非锦囊时交出一张锦囊牌避免多弃', choice === 'give_trick', choice)
}
// 焚城主动 AI：多人残血/空牌且自身安全才开；残血或手牌少不开
{
    const s = prep(['liru', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 135004)
    s.generals[0].hand = [peach('p1'), dodge('p2')]
    s.generals[3].hp = 2; s.generals[3].hand = []
    s.generals[4].hp = 2; s.generals[4].hand = []
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    check('焚城 AI：两名敌人残血/空牌且自身血手牌安全时给出限定技选项', opts.some((o: any) => String(o.key ?? '').includes('liru_fencheng')), opts.map((o: any) => o.key).slice(0, 12))
}
{
    const s = prep(['liru', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 135005)
    s.generals[0].hp = 1
    s.generals[0].hand = [peach('p1'), dodge('p2')]
    s.generals[3].hp = 2; s.generals[3].hand = []
    s.generals[4].hp = 2; s.generals[4].hand = []
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    check('焚城 AI：自己 1 血时不开限定技', !opts.some((o: any) => String(o.key ?? '').includes('liru_fencheng')), opts.map((o: any) => o.key).slice(0, 12))
}
// 焚城受击 AI：手牌不足但装备可凑够且 2 血时弃牌保命
{
    const s = prep(['caocao', 'liubei', 'sunquan'], ['liru', 'zhenji', 'guojia'], 135006)
    const self = s.generals[3] as any
    self.hp = 2; self.hand = [peach('p1')]
    self.equip = { [EquipSlot.WEAPON]: horse('h1') }
    const opt = (a: string) => ({ action: a, label: a })
    const choice = pickSkillOption(s, self, HUMAN_PLAYER_ID, 'liru_fencheng', [opt('discard'), opt('damage')], { liru_fencheng_need: 2 })
    check('焚城受击 AI：手牌+装备凑够且 2 血时弃牌，不白吃 2 点火焰伤害', choice === 'discard', choice)
}
// 绝策目标：残血优先，其次空手/少牌
{
    const s = prep(['liru', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 135007)
    s.generals[3].hp = 4; s.generals[3].hand = [atk('a1'), atk('a2'), atk('a3'), atk('a4')]
    s.generals[4].hp = 2; s.generals[4].hand = [peach('a5')]
    s.generals[5].hp = 2; s.generals[5].hand = []
    const p: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, { skillId: 'liru_juece', candidateIndices: [3, 4, 5] } as any, 0, p)
    check('绝策 AI：同血量优先手牌更少/无牌的敌人', p.targetIndex === 5, p)
}

finishChecks('brawl-offense-53')
