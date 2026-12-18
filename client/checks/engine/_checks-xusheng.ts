/**
 * 徐盛 · 破军（2026-12-14 改版：疑城已删，破军改为「出牌阶段限一次」主动技）。
 *
 * 覆盖：定义与池成员；主动技在出牌阶段排上选目标；至多 X 张（X 为目标体力值）置于**徐盛自己**的武将牌上；
 * 被置的牌**不进弃牌堆**（不是弃置）；回合结束按 X 交给目标、剩余归徐盛；出牌阶段限一次；非出牌阶段被拒。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { returnPojunCards } from '../../src/engine/game-actions/xusheng-skills'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

const dodge = (id: string, suit: CardSuit = CardSuit.CLUB, value = 2) =>
    card(id, BasicCardName.DODGE, suit, value)
const slash = (id: string, suit: CardSuit = CardSuit.SPADE, value = 9) =>
    card(id, BasicCardName.ATTACK, suit, value)
const weapon = (id: string) => card(id, 'qinggang_sword', CardSuit.SPADE, 6,
    CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })

/** 徐盛在 generals[3]（human 侧第一个），出牌阶段由他行动 */
const setup = (seed: number) => {
    const s = build(['xusheng', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'guojia'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 7
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const xs = s.generals[3]
    return { s, xs, foe: s.generals[0] }
}

// ── ①：定义与池成员 ────────────────────────────────────────
{
    const def = getGeneralById('xusheng')!
    check('徐盛：体力上限4、势力吴', def?.maxHp === 4 && def?.kingdom === 'wu', `${def?.maxHp}/${def?.kingdom}`)
    check('徐盛：只剩一个技能【破军】（疑城已删）',
        def?.skills.map(s => s.id).join(',') === 'xusheng_pojun', def?.skills.map(s => s.id))
    const text = def?.skills[0]?.description ?? ''
    check('徐盛：破军文本为「出牌阶段限一次……你的武将牌上……交给该角色X张」',
        text.includes('出牌阶段限一次') && text.includes('你的武将牌上')
        && text.includes('你交给该角色X张') && text.includes('获得剩余的'), text)
    check('徐盛在乱斗池', BRAWL_POOL_IDS.includes('xusheng'))
}

// ── ②：破军是出牌阶段的主动技 ─────────────────────────────
{
    const { s, xs, foe } = setup(9201)
    foe.hp = 2
    foe.hand = [dodge('pj-1'), slash('pj-2'), dodge('pj-3')]
    foe.equip[EquipSlot.WEAPON] = weapon('pj-w')
    const use = handleUseSkill(s, xs.playerId, { skillId: 'xusheng_pojun', cardIds: [], targetIndices: [] } as any)
    check('破军：出牌阶段发动后排上选目标', !use && !!findPending(s, 'xusheng_pojun_target'), use)

    const discardBefore = s.discard.length
    const handBefore = foe.hand.length
    handleRespond(s, xs.playerId, { targetIndex: 0 } as any)
    const pick = findPending(s, 'xusheng_pojun_pick')
    check('破军：选定目标后由徐盛自己挑牌（不是引擎代选）',
        !!pick && pick.type === 'skill_pick_card'
        && ((pick.context as any).candidateCardIds ?? []).length === 4,
        queue(s))
    handleRespond(s, xs.playerId, { cardIds: ['pj-w', 'pj-2'] } as any)
    const jun = xs.pojunCards ?? []
    check('破军：至多 X 张（X=目标体力值）被置于徐盛自己的武将牌上', jun.length === 2, jun.map(c => c.id))
    check('破军：按玩家点选的牌置上（装备可被选中）',
        jun.some(c => c.id === 'pj-w') && jun.some(c => c.id === 'pj-2')
        && foe.equip[EquipSlot.WEAPON] === undefined,
        jun.map(c => c.id))
    check('破军：目标区域里少了两张牌', foe.hand.length === handBefore - 1 && foe.equip[EquipSlot.WEAPON] === undefined,
        foe.hand.length)
    check('破军：置上武将牌的牌不进弃牌堆（不是弃置）', s.discard.length === discardBefore, s.discard.length)
    check('破军：记下了归还目标与归还张数', xs.pojunGiveIndex === 0 && xs.pojunGiveCount === 2,
        `${xs.pojunGiveIndex}/${xs.pojunGiveCount}`)

    // 回合结束：交给目标 X 张（取不满 X 时交还全部，「军」清空）
    xs.hand = []
    returnPojunCards(s)
    check('破军：回合结束交还目标 2 张「军」', foe.hand.length === handBefore + 1, foe.hand.length)
    check('破军：交还后徐盛的武将牌上没有「军」', (xs.pojunCards ?? []).length === 0,
        (xs.pojunCards ?? []).length)
    check('破军：交还的正是被置走的装备', foe.hand.some(c => c.id === 'pj-w'), foe.hand.map(c => c.id))
}
{
    // 目标区域里的牌少于 X 时：取多少交还多少（X 按目标体力值，交还数取 min(X, 军数)）
    const { s, xs, foe } = setup(9204)
    foe.hp = 4
    foe.hand = [dodge('pq-1')]
    handleUseSkill(s, xs.playerId, { skillId: 'xusheng_pojun', cardIds: [], targetIndices: [] } as any)
    handleRespond(s, xs.playerId, { targetIndex: 0 } as any)
    handleRespond(s, xs.playerId, { cardIds: ['pq-1'] } as any)
    check('破军：目标牌不足 X 时只取走现有的牌', (xs.pojunCards ?? []).length === 1, (xs.pojunCards ?? []).length
        + '/' + xs.pojunGiveCount)
    xs.hand = []
    returnPojunCards(s)
    check('破军：取不满 X 时把「军」全部交还（徐盛不留牌）',
        foe.hand.length === 1 && xs.hand.length === 0 && (xs.pojunCards ?? []).length === 0,
        `${foe.hand.length}/${xs.hand.length}`)
}

// ── ③：出牌阶段限一次 / 非出牌阶段不可用 ───────────────────
{
    const { s, xs, foe } = setup(9202)
    foe.hp = 3
    foe.hand = [dodge('pv-1'), dodge('pv-2'), dodge('pv-3')]
    handleUseSkill(s, xs.playerId, { skillId: 'xusheng_pojun', cardIds: [], targetIndices: [] } as any)
    handleRespond(s, xs.playerId, { targetIndex: 0 } as any)
    handleRespond(s, xs.playerId, { cardIds: ['pv-1'] } as any)
    const again = handleUseSkill(s, xs.playerId, { skillId: 'xusheng_pojun', cardIds: [], targetIndices: [] } as any)
    check('破军：同一出牌阶段第二次发动被拒', !!again && !!again.error, again)

    s.turnPhase = TurnPhase.DRAW
    s.generals[3].pojunPhaseKey = undefined
    const wrongPhase = handleUseSkill(s, xs.playerId, { skillId: 'xusheng_pojun', cardIds: [], targetIndices: [] } as any)
    check('破军：非出牌阶段发动被拒', !!wrongPhase && !!wrongPhase.error, wrongPhase)
}

// ── ④：场上无人有牌时不可发动 ─────────────────────────────
{
    const { s, xs } = setup(9203)
    for (const g of s.generals) {
        if (g === xs) continue
        g.hand = []
        for (const slot of Object.values(EquipSlot)) g.equip[slot] = undefined
        g.judgeZone = []
    }
    const none = handleUseSkill(s, xs.playerId, { skillId: 'xusheng_pojun', cardIds: [], targetIndices: [] } as any)
    check('破军：没有可置牌的角色时拒绝且不占用次数',
        !!none && !!none.error && !xs.pojunPhaseKey, `${none} / ${xs.pojunPhaseKey}`)
}

finishChecks('徐盛·破军（改版）')