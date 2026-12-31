/**
 * 技能实现：SP鲁肃（赈济 / 盟谟）。
 *
 * buildMatch 的席位：第一个参数落在 3–5 号位；本片把 SP鲁肃 放在 3 号位。
 *
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-lusu-sp.ts
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, ResponseType, TrickCardName, TurnPhase } from 'sgsoffline-shared'
import { card, check, buildMatch as build, finishChecks } from '../harness'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { handleUseSkill, handleRespond, handleNegateRespond } from '../../src/engine/game-actions'
import { maybeZhenji, MENGMO, ZHENJI } from '../../src/engine/game-actions/lusu-sp-skills'
import { markCentralCard } from '../../src/engine/game-actions/base'
import { canRespondNegate, anyoneHasNegate } from '../../src/engine/card-utils'
import { aiAct, bestMengmoPartner, pickMengmoDiscardIds, mengmoChainBlocked } from '../../src/engine/local-ai'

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
    // ── 盟谟：只在无懈窗口发动；先选目标，手牌超出部分由发动者明确选弃 ──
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
    const weaponA: any = card('eq-a', 'qinggang_sword', CardSuit.DIAMOND, 10, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    const weaponB: any = card('eq-b', 'qinggang_sword', CardSuit.CLUB, 11, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    ls.equip = { weapon: weaponA } as any
    target.equip = { weapon: weaponB } as any
    ls.judgeZone = [card('jd-a', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6, CardCategory.TRICK)]
    target.judgeZone = [card('jd-b', TrickCardName.SUPPLY_SHORTAGE, CardSuit.SPADE, 5, CardCategory.TRICK)]
    s.negateWindow = {
        trickCardName: TrickCardName.DUEL, trickUserIndex: 0, trickTargetIndex: 3, trickTargetName: 'SP鲁肃',
        isCurrentlyNegated: false, hasFollowUpResponse: false, passedPlayerIds: [],
        startedAt: 0, anyoneHasNegate: true, negateCount: 0,
    } as any
    const activeUse = handleUseSkill(s, ls.playerId, { skillId: MENGMO } as any) as any
    check('盟谟：出牌阶段不提供主动入口（只能在无懈窗口发动）', !!activeUse?.error, activeUse)
    check('盟谟：无懈窗口内能识别为可响应（canRespondNegate / anyoneHasNegate）',
        canRespondNegate(s, ls) && anyoneHasNegate(s),
        { can: canRespondNegate(s, ls), any: anyoneHasNegate(s) })
    const missing = handleNegateRespond(s, ls.playerId, {
        generalIndex: 3, skillId: MENGMO, targetIndex: 4,
    } as any) as any
    check('盟谟：手牌多于目标但未选弃牌时被拒绝且不翻转窗口',
        !!missing?.error && s.negateWindow?.isCurrentlyNegated === false && (s.negateWindow?.negateCount ?? 0) === 0,
        { error: missing?.error, nw: s.negateWindow })
    const badCount = handleNegateRespond(s, ls.playerId, {
        generalIndex: 3, skillId: MENGMO, targetIndex: 4, cardIds: ['m-1'],
    } as any) as any
    check('盟谟：弃牌数量不符时被拒绝（不是自动代弃）',
        !!badCount?.error && ls.hand.length === 3 && s.negateWindow?.isCurrentlyNegated === false,
        { error: badCount?.error, hand: ls.hand.map(c => c.id) })
    const ok = handleNegateRespond(s, ls.playerId, {
        generalIndex: 3, skillId: MENGMO, targetIndex: 4, cardIds: ['m-1', 'm-2'],
    } as any) as any
    check('盟谟：按明确选择的牌弃至等量（未选的牌保留并随后交换）',
        !ok && s.discard.some(c => c.id === 'm-1') && s.discard.some(c => c.id === 'm-2')
        && ls.hand.map(c => c.id).join(',') === 't-1' && target.hand.map(c => c.id).sort().join(',') === 'm-3',
        { error: ok?.error, discard: s.discard.map(c => c.id), ls: ls.hand.map(c => c.id), tg: target.hand.map(c => c.id) })
    check('盟谟：装备区对调', (ls.equip as any).weapon?.id === 'eq-b' && (target.equip as any).weapon?.id === 'eq-a',
        { ls: (ls.equip as any).weapon?.id, tg: (target.equip as any).weapon?.id })
    check('盟谟：判定区牌同样对调（“区域内”按标准术语含判定区）',
        ls.judgeZone[0]?.id === 'jd-b' && target.judgeZone[0]?.id === 'jd-a',
        { ls: ls.judgeZone.map(c => c.id), tg: target.judgeZone.map(c => c.id) })
    check('盟谟：日志明确列出交换手牌、装备区与判定区',
        s.log.some((l: any) => String(l.text ?? '').includes('交换手牌、装备区与判定区')),
        s.log.map((l: any) => l.text).filter((t: string) => t.includes('盟谟')))
    check('盟谟：视为使用【无懈可击】并进入无懈响应链',
        s.negateWindow?.isCurrentlyNegated === true && s.negateWindow?.negateCount === 1
        && s.negateWindow?.lastNegateByIdx === 3 && s.negateWindow?.lastNegateBySkill === true
        && (s.negateWindow?.passedPlayerIds ?? []).length === 0,
        s.negateWindow)
    check('盟谟：AI 不会在上一条也是盟谟时继续自激',
        mengmoChainBlocked(s) === true)
}

{
    // ── 盟谟：手牌等量时不需弃牌，仍按无懈结算并交换装备区 ──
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
    s.negateWindow = {
        trickCardName: TrickCardName.DUEL, trickUserIndex: 0, trickTargetIndex: 3, trickTargetName: 'SP鲁肃',
        isCurrentlyNegated: false, hasFollowUpResponse: false, passedPlayerIds: [],
        startedAt: 0, anyoneHasNegate: true, negateCount: 0,
    } as any
    const res = handleNegateRespond(s, ls.playerId, {
        generalIndex: 3, skillId: MENGMO, targetIndex: 4,
    } as any) as any
    check('盟谟：等量手牌无需弃牌即可结算', !res, res?.error)
    check('盟谟：手牌对调', ls.hand[0]?.id === 'e-2' && target.hand[0]?.id === 'e-1',
        { ls: ls.hand.map(c => c.id), tg: target.hand.map(c => c.id) })
    check('盟谟：装备区对调', (ls.equip as any).weapon?.id === 'eq-b' && (target.equip as any).weapon?.id === 'eq-a',
        { ls: (ls.equip as any).weapon?.id, tg: (target.equip as any).weapon?.id })
    check('盟谟：视为无懈后抵消状态翻转并计入响应链',
        s.negateWindow?.isCurrentlyNegated === true && s.negateWindow?.negateCount === 1
        && s.negateWindow?.lastNegateByIdx === 3,
        s.negateWindow)
}

{
    // ── 盟谟：无懈响应链可被实体无懈反制；无合格目标时不可响应 ──
    const s = build(['lusu_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3706)
    s.pendingResponseQueue = []
    const ls = s.generals[3]
    const target = s.generals[4]
    const enemy = s.generals[0]
    ls.hand = [card('c-1', BasicCardName.ATTACK, CardSuit.SPADE, 1), card('c-2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    target.hand = [card('ct-1', BasicCardName.PEACH, CardSuit.DIAMOND, 3)]
    enemy.hand = [card('neg-1', TrickCardName.NEGATE, CardSuit.SPADE, 4, CardCategory.TRICK)]
    s.negateWindow = {
        trickCardName: TrickCardName.DUEL, trickUserIndex: 0, trickTargetIndex: 3, trickTargetName: 'SP鲁肃',
        isCurrentlyNegated: false, hasFollowUpResponse: false, passedPlayerIds: [],
        startedAt: 0, anyoneHasNegate: true, negateCount: 0,
    } as any
    handleNegateRespond(s, ls.playerId, {
        generalIndex: 3, skillId: MENGMO, targetIndex: 4, cardIds: ['c-1'],
    } as any)
    const beforeCounter = {
        negated: s.negateWindow?.isCurrentlyNegated, count: s.negateWindow?.negateCount,
        last: s.negateWindow?.lastNegateByIdx, skill: s.negateWindow?.lastNegateBySkill,
    }
    const counter = handleNegateRespond(s, enemy.playerId, { generalIndex: 0, cardId: 'neg-1' } as any) as any
    check('盟谟：视为无懈后可被实体【无懈可击】反制（响应链继续）',
        !counter && beforeCounter.negated === true && beforeCounter.count === 1 && beforeCounter.skill === true
        && s.negateWindow?.isCurrentlyNegated === false && s.negateWindow?.negateCount === 2
        && s.negateWindow?.lastNegateCardId === 'neg-1',
        { error: counter?.error, before: beforeCounter, nw: s.negateWindow })

    const s2 = build(['lusu_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3707)
    const ls2 = s2.generals[3]
    ls2.hand = [card('x-1', BasicCardName.ATTACK, CardSuit.SPADE, 1)]
    for (const g of s2.generals) if (g !== ls2) g.hand = [card(`o-${g.hp}-a`, BasicCardName.DODGE, CardSuit.HEART, 2), card(`o-${g.hp}-b`, BasicCardName.DODGE, CardSuit.CLUB, 3)]
    check('盟谟：其他角色手牌都多于自己时不可响应', canRespondNegate(s2, ls2) === false,
        s2.generals.map(g => g.hand.length))
}

{
    // ── 盟谟：AI 只选敌方换牌，并显式挑低价值手牌弃置 ──
    const s = build(['caocao', 'guojia', 'zhenji'], ['lusu_sp', 'sunquan', 'huatuo'], 3708)
    s.pendingResponseQueue = []
    const ls = s.generals[0]
    const ally = s.generals[1]
    const enemy = s.generals[3]
    ls.hand = [
        card('a-1', BasicCardName.ATTACK, CardSuit.SPADE, 1),
        card('a-2', BasicCardName.ATTACK, CardSuit.CLUB, 2),
    ]
    ally.hand = [card('ally-1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    enemy.hand = [card('enemy-1', BasicCardName.PEACH, CardSuit.DIAMOND, 8)]
    const bigEquip: any = card('enemy-eq', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    enemy.equip = { ...enemy.equip, weapon: bigEquip } as any
    const partner = bestMengmoPartner(s, 0, 0)
    check('盟谟AI：换牌对象只从敌方的合格角色中选择', partner?.index === 3, partner)
    const ids = pickMengmoDiscardIds(ls, 1)
    check('盟谟AI：显式选出一张低价值手牌作为弃牌代价', ids.length === 1 && ids[0] === 'a-2', ids)
    {
        // 双方手牌价值相同、仅自己判定区有延时锦囊：换出去即赚，应达到发动门槛
        const sj = build(['caocao', 'guojia', 'zhenji'], ['lusu_sp', 'sunquan', 'huatuo'], 3709)
        const sjSelf = sj.generals[0]
        const sjEnemy = sj.generals[3]
        sjSelf.hand = [card('aj-1', BasicCardName.ATTACK, CardSuit.SPADE, 1)]
        sjEnemy.hand = [card('ej-1', BasicCardName.ATTACK, CardSuit.SPADE, 1)]
        sjSelf.judgeZone = [card('aj-judge', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6, CardCategory.TRICK)]
        const judgePartner = bestMengmoPartner(sj, 0, 1)
        check('盟谟AI：自己判定区延时锦囊计入换牌收益（同牌值下也愿意换走）',
            judgePartner?.index === 3 && judgePartner.gain >= 1, judgePartner)
        // 目标判定区延时锦囊会随交换落到自己头上，应扣分而不再视为净赚
        sjSelf.judgeZone = []
        sjEnemy.judgeZone = [card('ej-judge', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6, CardCategory.TRICK)]
        const burdenPartner = bestMengmoPartner(sj, 0, 1)
        check('盟谟AI：目标判定区延时锦囊作为负面负担，不盲目交换',
            burdenPartner === undefined, burdenPartner)
    }
    check('盟谟AI：无懈窗口内 AI 会发动盟谟（显式传目标与弃牌）', (() => {
        s.negateWindow = {
            trickCardName: TrickCardName.OVERINDULGENCE, trickUserIndex: 3, trickTargetIndex: 1, trickTargetName: '孙权的队友',
            isCurrentlyNegated: false, hasFollowUpResponse: false, passedPlayerIds: [],
            startedAt: 0, anyoneHasNegate: true, negateCount: 0,
        } as any
        const acted = aiAct(s, ls.playerId)
        return acted && s.negateWindow?.isCurrentlyNegated === true && s.negateWindow?.lastNegateBySkill === true
            && s.discard.some(c => c.id === 'a-2')
            && ls.hand.some(c => c.id === 'enemy-1') && enemy.hand.some(c => c.id === 'a-1')
    })(), s.negateWindow)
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
