/**
 * 第七十六批：界典韦【狞恶】人工选牌窗口与 AI 优先拆判定/关键装备，【强袭】AI 弃手牌武器与受伤害安全线。
 */
import { BasicCardName, CardSuit, CardCategory, EquipmentCardName, EquipSlot, Faction, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { dealDamage, handleRespond } from '../../src/engine/game-actions'
import { respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { listPlayOptions, runPlayOption } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第七十六批：界典韦]')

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
const atk = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, 7)
const peach = (id: string) => card(id, BasicCardName.PEACH, CardSuit.HEART, 6)
const liannu = (id: string) => card(id, EquipmentCardName.CROSSBOW, CardSuit.CLUB, 5, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
const armor = (id: string) => card(id, EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
const le = (id: string) => card(id, TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6, CardCategory.TRICK)

// 狞恶：每回合第二次受伤后不自动拆牌，弹出由界典韦选牌的窗口
{
    const s = prep(['dianwei_jie', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 136001)
    const owner = s.generals[0]
    const victim = s.generals[3]
    victim.equip[EquipSlot.WEAPON] = liannu('w1')
    victim.equip[EquipSlot.ARMOR] = armor('a1')
    victim.judgeZone.push(le('j1'))
    s.deck = [peach('d1'), peach('d2')]
    dealDamage(s, owner, victim, 1)
    dealDamage(s, owner, victim, 1)
    const pick = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'dianwei_jie_ninge_pick')
    const allStill = !!victim.equip[EquipSlot.WEAPON] && !!victim.equip[EquipSlot.ARMOR] && victim.judgeZone.length === 1
    check('狞恶：第二次受伤后先摸牌并弹选牌窗口，不自动替界典韦拆牌', !!pick && allStill && owner.hand.length === 1, { pick: !!pick, allStill, hand: owner.hand.length })
}
// 狞恶选牌 AI：判定区优先于武器/防具；执行后移除所选牌
{
    const s = prep(['dianwei_jie', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 136002)
    const owner = s.generals[0]
    const victim = s.generals[3]
    victim.equip[EquipSlot.WEAPON] = liannu('w1')
    victim.equip[EquipSlot.ARMOR] = armor('a1')
    victim.judgeZone.push(le('j1'))
    const ctx: any = { skillId: 'dianwei_jie_ninge_pick', count: 1, mode: 'discard', candidateCardIds: ['w1', 'a1', 'j1'], dianwei_jie_ninge_targetIndex: 3 }
    const p: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, ctx, 0, p)
    check('狞恶 AI：优先拆判定区乐不思蜀/兵粮', (p.cardIds ?? [])[0] === 'j1', p)
    s.pendingResponseQueue.unshift({ type: 'skill_pick_card' as any, targetGeneralIndex: 0, context: ctx })
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['j1'] })
    check('狞恶：所选牌从目标场上移除并进弃牌堆', victim.judgeZone.length === 0 && s.discard.some((c: any) => c.id === 'j1'), { judge: victim.judgeZone.length, discard: s.discard.map((c: any) => c.id).slice(-3) })
}
// 强袭 AI：优先弃手牌中的闲置武器，避免自己受伤
{
    const s = prep(['dianwei_jie', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 136003)
    const active = s.generals[0]
    active.hand = [liannu('w1'), peach('p1')]
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    const qx = opts.find((o: any) => String(o.key ?? '').includes('qiangxi'))
    const ran = qx ? runPlayOption(s, AI_PLAYER_ID, qx.id) : false
    check('强袭 AI：手牌有武器优先弃武器发动，不扣自己血', ran && (active.qiangxiUsesPhase ?? 0) === 1 && active.hp === active.maxHp && !active.hand.some((c: any) => c.id === 'w1'), { ran, uses: active.qiangxiUsesPhase, hp: active.hp, hand: active.hand.map((c: any) => c.id) })
}
// 强袭安全线：2 血无桃无武器不发动；3 血无桃无武器不发动；3 血有桃可发动
{
    const s = prep(['dianwei_jie', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 136004)
    s.generals[0].hp = 2
    s.generals[0].hand = [atk('a1'), atk('a2')]
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    check('强袭 AI：2 血无桃无武器不卖血输出', !opts.some((o: any) => String(o.key ?? '').includes('qiangxi')), opts.map((o: any) => o.key).slice(0, 12))
}
{
    const s = prep(['dianwei_jie', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 136005)
    s.generals[0].hp = 3
    s.generals[0].hand = [atk('a1'), atk('a2')]
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    check('强袭 AI：3 血无桃无武器仍不卖血', !opts.some((o: any) => String(o.key ?? '').includes('qiangxi')), opts.map((o: any) => o.key).slice(0, 12))
}
{
    const s = prep(['dianwei_jie', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 136006)
    s.generals[0].hp = 3
    s.generals[0].hand = [peach('p1'), atk('a1'), atk('a2')]
    const opts = listPlayOptions(s, AI_PLAYER_ID)
    check('强袭 AI：3 血且有桃时可以卖血发动', opts.some((o: any) => String(o.key ?? '').includes('qiangxi')), opts.map((o: any) => o.key).slice(0, 12))
}

finishChecks('brawl-offense-54')
