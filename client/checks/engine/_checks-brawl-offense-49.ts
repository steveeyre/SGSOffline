/**
 * 第七十一批：界步练师【安恤】逐人人工选牌（不含判定区、自己仅装备区、允许选自己）与 AI 选牌/追忆目标。
 */
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, Faction, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { handleUseSkill, handleRespond } from '../../src/engine/game-actions'
import { respondChooseTarget, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第七十一批：界步练师]')

function prep(seed: number) {
    const s = build(['bulianshi_jie', 'liubei', 'zhangfei'], ['caocao', 'zhenji', 'guojia'], seed)
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = seed
    s.roundSerial = 1
    s.pendingResponseQueue = []
    for (const g of s.generals) {
        g.hand = []
        g.equip = { weapon: undefined, armor: undefined, plus_horse: undefined, minus_horse: undefined, treasure: undefined } as any
        g.judgeZone = []
        g.hp = g.maxHp
    }
    return s
}
const eqCard = (id: string, name: EquipmentCardName, slot: EquipSlot) =>
    card(id, name, CardSuit.SPADE, 2, CardCategory.EQUIPMENT, { equipSlot: slot }) as any
const handCard = (id: string, name: BasicCardName, suit = CardSuit.HEART, value = 5) => card(id, name, suit, value)

// ── 允许选择自己，但只能取自己的装备区牌；逐人弹出选牌窗口，不自动随机 ──
{
    const s = prep(130001)
    const ax = s.generals[3]
    s.generals[0].hand = [handCard('enemy-h', BasicCardName.PEACH, CardSuit.DIAMOND, 7)]
    ax.hand = [handCard('own-h', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    ax.equip.armor = eqCard('own-armor', EquipmentCardName.EIGHT_TRIGRAMS, EquipSlot.ARMOR)
    ax.equip.plus_horse = eqCard('own-horse', EquipmentCardName.PLUS_HORSE, EquipSlot.PLUS_HORSE)
    const res: any = handleUseSkill(s, 'human', { skillId: 'bulianshi_anxu', targetIndices: [0, 3] } as any)
    check('安恤：允许选择自己+敌人发动', !(res && 'error' in res), res)
    const p1: any = s.pendingResponseQueue[0]
    check('安恤：第一段弹出人工选牌窗口', p1?.context?.skillId === 'bulianshi_anxu_pick'
        && p1.context.candidateCardIds.includes('enemy-h'), p1?.context)
    handleRespond(s, 'human', { cardIds: ['enemy-h'] } as any)
    const p2: any = s.pendingResponseQueue[0]
    check('安恤：自己的候选只有装备区牌，不含手牌', p2?.context?.skillId === 'bulianshi_anxu_pick'
        && p2.context.bulianshi_anxu_pick_targets?.[1] === 3
        && p2.context.candidateCardIds.includes('own-armor') && p2.context.candidateCardIds.includes('own-horse')
        && !p2.context.candidateCardIds.includes('own-h'), p2?.context?.candidateCardIds)
    handleRespond(s, 'human', { cardIds: ['own-armor'] } as any)
    const give: any = s.pendingResponseQueue[0]
    check('安恤：拿完后进入展示交给手牌较少者窗口', give?.context?.skillId === 'bulianshi_anxu_give', give?.context)
}

// ── 判定区牌不可作为安恤取牌来源 ──
{
    const s = prep(130002)
    s.generals[0].hand = [handCard('e1', BasicCardName.ATTACK)]
    s.generals[1].judgeZone = [card('j1', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6, CardCategory.TRICK, { trickType: 'delayed' })]
    const res: any = handleUseSkill(s, 'human', { skillId: 'bulianshi_anxu', targetIndices: [0, 1] } as any)
    check('安恤：只有判定区牌的角色不可被选为取牌目标', !!(res && 'error' in res), res)
}

// ── AI 选牌：拆敌人时优先防御坐骑/防具，再拿手牌 ──
{
    const s = build(['caocao', 'zhenji', 'guojia'], ['bulianshi_jie', 'liubei', 'zhangfei'], 130003)
    const owner = s.generals[0]
    const victim = s.generals[3]
    owner.hand = []
    victim.hand = [handCard('v-peach', BasicCardName.PEACH, CardSuit.HEART, 12)]
    victim.equip.armor = eqCard('v-armor', EquipmentCardName.EIGHT_TRIGRAMS, EquipSlot.ARMOR)
    victim.equip.weapon = eqCard('v-weapon', EquipmentCardName.QINGGANG_SWORD, EquipSlot.WEAPON)
    const p: any = {}
    respondSkillPickCard(s, AI_PLAYER_ID, {
        skillId: 'bulianshi_anxu_pick', bulianshi_anxu_pick_targets: [3], bulianshi_anxu_pick_stage: 0,
        candidateCardIds: ['v-peach', 'v-armor', 'v-weapon'],
    } as any, 0, p)
    check('安恤 AI：拆敌人优先拿防具而不是手牌', JSON.stringify(p.cardIds) === '["v-armor"]', p)
}

// ── 追忆 AI：只给己方，优先已受伤、手牌少的队友而不是敌人 ──
{
    const s = build(['caocao', 'zhenji', 'guojia'], ['bulianshi_jie', 'liubei', 'zhangfei'], 130004)
    s.generals[1].hp = 1
    s.generals[1].hand = []
    s.generals[2].hand = [handCard('g', BasicCardName.ATTACK)]
    s.generals[3].hp = s.generals[3].maxHp
    s.generals[3].hand = []
    const p: any = {}
    respondChooseTarget(s, AI_PLAYER_ID, {
        skillId: 'bulianshi_zhuiyi', candidateIndices: [3, 1, 2],
    } as any, 0, p)
    check('追忆 AI：优先给已受伤且手牌告急的队友', p.targetIndex === 1, p)
}

finishChecks('brawl-offense-49')
