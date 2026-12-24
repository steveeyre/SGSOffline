/**
 * 技能实现：SP鲁肃（赈济 / 盟谟）。
 *
 * buildMatch 的席位：第一个参数落在 3–5 号位；本片把 SP鲁肃 放在 3 号位。
 *
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-lusu-sp.ts
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { card, check, buildMatch as build, finishChecks } from '../harness'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { handleUseSkill, handleRespond } from '../../src/engine/game-actions'
import { maybeZhenji, MENGMO, ZHENJI } from '../../src/engine/game-actions/lusu-sp-skills'
import { markCentralCard } from '../../src/engine/game-actions/base'

console.log('[SP鲁肃]')

{
    const lusu = getGeneralById('lusu_sp')
    check('SP鲁肃登记为 3 血吴势力男性',
        !!lusu && lusu.maxHp === 3 && lusu.kingdom === 'wu' && lusu.gender === 'male',
        lusu && `${lusu.maxHp}/${lusu.kingdom}/${lusu.gender}`)
    check('SP鲁肃原生技能为赈济/盟谟',
        !!lusu && [ZHENJI, MENGMO].every(id => lusu.skills.some(s => s.id === id)),
        lusu?.skills.map(s => s.id))
    check('SP鲁肃在乱斗池', BRAWL_POOL_IDS.includes('lusu_sp'))
}

{
    // ── 赈济：摸牌阶段入口询问 ──
    const s = build(['lusu_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3701)
    s.pendingResponseQueue = []
    const ls = s.generals[3]
    const asked = maybeZhenji(s, ls, false)
    const p = s.pendingResponseQueue[0]
    check('赈济：摸牌阶段入口弹出确认框',
        asked && p?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && (p?.context as any)?.skillId === ZHENJI
        && ((p?.context as any)?.options ?? []).length === 2,
        { asked, type: p?.type, options: (p?.context as any)?.options })
}

{
    // ── 赈济：拒绝则正常摸两张 ──
    const s = build(['lusu_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3702)
    s.pendingResponseQueue = []
    const ls = s.generals[3]
    s.deck = [
        card('z-1', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('z-2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('z-3', BasicCardName.PEACH, CardSuit.DIAMOND, 3),
    ]
    maybeZhenji(s, ls, false)
    handleRespond(s, ls.playerId, { action: 'decline' } as any)
    check('赈济：不发动时摸了两张', ls.hand.map(c => c.id).join(',') === 'z-1,z-2', ls.hand.map(c => c.id))
}

{
    // ── 赈济：发动后不摸牌，视为使用五谷丰登 ──
    const s = build(['lusu_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3703)
    s.pendingResponseQueue = []
    const ls = s.generals[3]
    const deck = Array.from({ length: 12 }, (_, i) =>
        card(`w-${i}`, BasicCardName.ATTACK, i % 2 === 0 ? CardSuit.SPADE : CardSuit.HEART, i + 1))
    s.deck = deck.map(c => ({ ...c }))
    maybeZhenji(s, ls, false)
    handleRespond(s, ls.playerId, { action: 'activate' } as any)
    check('赈济：发动后自己没有摸牌', ls.hand.length === 0, ls.hand.map(c => c.id))
    check('赈济：五谷已摊开，牌进了公共区',
        s.pendingResponseQueue.length > 0 || s.deck.length === deck.length - (s.generals.filter(g => g.alive).length),
        { queue: s.pendingResponseQueue.map(x => x.type), deck: s.deck.length })
    check('赈济：五谷结算后留了「获得弃牌堆牌」的确认',
        s.pendingResponseQueue.some(x => (x.context as any)?.skillId === ZHENJI
            && (x.context as any)?.lusu_sp_zhenji_stage === 'gain'),
        s.pendingResponseQueue.map(x => ({ t: x.type, st: (x.context as any)?.lusu_sp_zhenji_stage })))
}

{
    // ── 盟谟：先选目标，手牌超出部分要弃掉 ──
    const s = build(['lusu_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3704)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const ls = s.generals[3]
    const target = s.generals[4]
    ls.hand = [
        card('m-1', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('m-2', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('m-3', BasicCardName.PEACH, CardSuit.DIAMOND, 3),
    ]
    target.hand = [card('t-1', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    const used = handleUseSkill(s, ls.playerId, { skillId: MENGMO } as any) as any
    const ask = s.pendingResponseQueue[0]
    check('盟谟：弹出选目标框，候选只含手牌不多于自己的其他角色',
        !used?.error && ask?.type === ResponseType.SKILL_CHOOSE_TARGET
        && ((ask?.context as any)?.candidateIndices ?? []).includes(4)
        && !((ask?.context as any)?.candidateIndices ?? []).includes(3),
        { error: used?.error, cands: (ask?.context as any)?.candidateIndices })
    handleRespond(s, ls.playerId, { targetIndices: [4] } as any)
    const discard = s.pendingResponseQueue[0]
    check('盟谟：手牌多 2 张，要求弃两张',
        discard?.type === ResponseType.SKILL_PICK_CARD
        && (discard?.context as any)?.count === 2
        && (discard?.context as any)?.lusu_sp_mengmo_targetIndex === 4,
        { type: discard?.type, ctx: discard?.context })
    handleRespond(s, ls.playerId, { cardIds: ['m-1', 'm-2'] } as any)
    check('盟谟：弃牌进了弃牌堆',
        s.discard.some(c => c.id === 'm-1') && s.discard.some(c => c.id === 'm-2'),
        s.discard.map(c => c.id))
    check('盟谟：双方手牌已交换',
        ls.hand.map(c => c.id).join(',') === 't-1' && target.hand.map(c => c.id).sort().join(',') === 'm-3',
        { ls: ls.hand.map(c => c.id), tg: target.hand.map(c => c.id) })
}

{
    // ── 盟谟：手牌等量时直接交换，含装备区 ──
    const s = build(['lusu_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3705)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const ls = s.generals[3]
    const target = s.generals[4]
    ls.hand = [card('e-1', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    target.hand = [card('e-2', BasicCardName.DODGE, CardSuit.HEART, 9)]
    const weaponA: any = card('eq-a', 'qinggang_sword', CardSuit.DIAMOND, 10, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    const weaponB: any = card('eq-b', 'qinggang_sword', CardSuit.CLUB, 11, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    ls.equip = { weapon: weaponA } as any
    target.equip = { weapon: weaponB } as any
    handleUseSkill(s, ls.playerId, { skillId: MENGMO } as any)
    handleRespond(s, ls.playerId, { targetIndices: [4] } as any)
    check('盟谟：等量手牌不再要求弃牌',
        s.pendingResponseQueue.length === 0 || s.pendingResponseQueue[0]?.type !== ResponseType.SKILL_PICK_CARD,
        s.pendingResponseQueue.map(x => x.type))
    check('盟谟：手牌对调', ls.hand[0]?.id === 'e-2' && target.hand[0]?.id === 'e-1',
        { ls: ls.hand.map(c => c.id), tg: target.hand.map(c => c.id) })
    check('盟谟：装备区对调', (ls.equip as any).weapon?.id === 'eq-b' && (target.equip as any).weapon?.id === 'eq-a',
        { ls: (ls.equip as any).weapon?.id, tg: (target.equip as any).weapon?.id })
}

{
    // ── 赈济：结算结束后获得本回合进弃牌堆的牌 ──
    const s = build(['lusu_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3706)
    s.pendingResponseQueue = []
    const ls = s.generals[3]
    const fresh = card('d-1', BasicCardName.ATTACK, CardSuit.SPADE, 4)
    const old = card('d-0', BasicCardName.DODGE, CardSuit.HEART, 5)
    s.turnDiscardBaseline = ['d-0']
    s.discard = [old, fresh]
    markCentralCard(s, fresh)
    s.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: {
            skillId: ZHENJI, skillName: '赈济',
            description: '获得本回合置入弃牌堆的所有牌？',
            options: [{ action: 'activate' }, { action: 'decline' }],
            lusu_sp_zhenji_stage: 'gain',
            skipAction: false,
        } as any,
    })
    handleRespond(s, ls.playerId, { action: 'activate' } as any)
    check('赈济：获得本回合新进弃牌堆的牌', ls.hand.some(c => c.id === 'd-1'), ls.hand.map(c => c.id))
    check('赈济：不进本回合弃牌堆的牌留在原地',
        !ls.hand.some(c => c.id === 'd-0') && s.discard.some(c => c.id === 'd-0'),
        { hand: ls.hand.map(c => c.id), discard: s.discard.map(c => c.id) })
}

finishChecks('SP鲁肃检查')
