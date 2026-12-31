/**
 * 技能实现：阮瑀（兴作 / 妙弦）。
 *
 * 断言目标：每条技能至少一条「修复前会失败」的行为断言，而不是只查文本。
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-ruanyu.ts
 */
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { card, check, finishChecks, buildMatch as build, findPending, queue } from '../harness'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { maybeXingzuoEnd, maybeXingzuoStart } from '../../src/engine/game-actions/ruanyu-skills'

console.log('[阮瑀]')

{
    const def = getGeneralById('ruanyu')
    check('阮瑀登记为 3 血魏势力男性',
        !!def && def.maxHp === 3 && def.kingdom === 'wei' && def.gender === 'male',
        def && `${def.maxHp}/${def.kingdom}/${def.gender}`)
    check('阮瑀原生技能为兴作/妙弦',
        !!def && ['ruanyu_xingzuo', 'ruanyu_miaoxian'].every((id) => def.skills.some((s) => s.id === id)),
        def?.skills.map((s) => s.id))
    check('阮瑀已进乱斗池', BRAWL_POOL_IDS.includes('ruanyu'), BRAWL_POOL_IDS.length)
}

{
    // 兴作①：观看牌堆底三张，用两张手牌换回其中靠牌堆顶方向的两张
    const s = build(['ruanyu', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'zhangfei'])
    const ry = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []
    const b1 = card('xz-b1', BasicCardName.ATTACK, CardSuit.DIAMOND, 6)
    const b2 = card('xz-b2', BasicCardName.PEACH, CardSuit.HEART, 3)
    const b3 = card('xz-b3', BasicCardName.DODGE, CardSuit.CLUB, 7)
    const top = card('xz-top', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    s.deck = [top, b1, b2, b3]
    const h1 = card('xz-h1', BasicCardName.DODGE, CardSuit.HEART, 2)
    const h2 = card('xz-h2', BasicCardName.DODGE, CardSuit.DIAMOND, 4)
    const h3 = card('xz-h3', BasicCardName.ATTACK, CardSuit.CLUB, 8)
    ry.hand = [h1, h2, h3]

    maybeXingzuoStart(s, ry)
    const ask = findPending(s, 'ruanyu_xingzuo')
    check('兴作：出牌阶段开始时询问', !!ask && ask.type === ResponseType.SKILL_ACTIVATE_CONFIRM, queue(s))
    check('兴作：询问的是阮瑀', ask?.targetGeneralIndex === 3, ask?.targetGeneralIndex)

    const confirm = handleRespond(s, ry.playerId, { action: 'confirm' } as any)
    check('兴作：确认发动成功', confirm === undefined, JSON.stringify(confirm))
    const pick = findPending(s, 'ruanyu_xingzuo')
    check('兴作：确认后进入换牌选择',
        !!pick && pick.type === ResponseType.SKILL_PICK_CARD && (pick.context as any).count === 3,
        `${pick?.type}/${(pick.context as any)?.count}`)
    check('兴作：候选是手牌，观看的是牌堆底三张',
        (pick?.context as any).candidateCardIds?.length === 3
            && JSON.stringify((pick?.context as any).ruanyu_xingzuo_viewedIds) === JSON.stringify([b1.id, b2.id, b3.id]),
        JSON.stringify((pick?.context as any).ruanyu_xingzuo_viewedIds))

    const swap = handleRespond(s, ry.playerId, { cardIds: [h1.id, h3.id] } as any)
    check('兴作：换两张结算成功', swap === undefined, JSON.stringify(swap))
    check('兴作：换回观看三张里靠牌堆顶方向的两张',
        ry.hand.some((c) => c.id === b1.id) && ry.hand.some((c) => c.id === b2.id),
        ry.hand.map((c) => c.id))
    check('兴作：未换的第三张仍在牌堆底',
        ry.hand.every((c) => c.id !== b3.id) && s.deck[s.deck.length - 3]?.id === b3.id,
        s.deck.map((c) => c.id))
    check('兴作：选中的手牌压到牌堆底（先选的更靠上）',
        JSON.stringify(s.deck.slice(-2).map((c) => c.id)) === JSON.stringify([h1.id, h3.id]),
        s.deck.slice(-2).map((c) => c.id))
    check('兴作：手牌数不变（出两张换两张）', ry.hand.length === 3, ry.hand.length)
    check('兴作：同一出牌阶段不再重复询问',
        (maybeXingzuoStart(s, ry), findPending(s, 'ruanyu_xingzuo') === undefined), queue(s))
}

{
    // 兴作①：描述写「若干张手牌」= 至少 1 张；选 0 张被拒绝，不想替换应在确认阶段点不发动
    const s = build(['ruanyu', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'zhangfei'])
    const ry = s.generals[3]
    s.actionPhaseSerial = 1
    s.turnSerial = 7
    ry.xingzuoSerial = undefined
    const b1 = card('xz0-b1', BasicCardName.ATTACK, CardSuit.DIAMOND, 6)
    const b2 = card('xz0-b2', BasicCardName.PEACH, CardSuit.HEART, 3)
    const b3 = card('xz0-b3', BasicCardName.DODGE, CardSuit.CLUB, 7)
    s.deck = [b1, b2, b3]
    const h1 = card('xz0-h1', BasicCardName.DODGE, CardSuit.HEART, 2)
    ry.hand = [h1]
    maybeXingzuoStart(s, ry)
    handleRespond(s, ry.playerId, { action: 'confirm' } as any)
    const xzPick = findPending(s, 'ruanyu_xingzuo') as any
    check('兴作：选牌询问要求至少 1 张（若干张）',
        xzPick?.type === ResponseType.SKILL_PICK_CARD && xzPick.context?.minCount === 1
        && xzPick.context?.mandatory === true, JSON.stringify(xzPick?.context ?? null))
    const res = handleRespond(s, ry.playerId, { cardIds: [] } as any)
    check('兴作：若干张≥1，选 0 张被拒绝', !!res && 'error' in res, JSON.stringify(res))
    check('兴作：拒绝 0 张时手牌不动', ry.hand.length === 1 && ry.hand[0].id === h1.id, ry.hand.map((c) => c.id))
    check('兴作：拒绝 0 张时牌堆不动',
        JSON.stringify(s.deck.map((c) => c.id)) === JSON.stringify([b1.id, b2.id, b3.id]),
        s.deck.map((c) => c.id))
    check('兴作：拒绝 0 张后询问仍在队列里', !!findPending(s, 'ruanyu_xingzuo'), queue(s))
    const ok = handleRespond(s, ry.playerId, { cardIds: [h1.id] } as any)
    check('兴作：至少换 1 张后正常结算', ok === undefined, JSON.stringify(ok))
    check('兴作：换 1 张后手牌与牌堆正确',
        ry.hand.length === 1 && ry.hand[0].id === b1.id && s.deck[s.deck.length - 1]?.id === h1.id,
        { hand: ry.hand.map(c => c.id), deck: s.deck.map(c => c.id) })
    check('兴作：替换后仍记下本回合发动过（结束阶段还能用）', ry.xingzuoActiveTurn === s.turnSerial,
        `${ry.xingzuoActiveTurn}/${s.turnSerial}`)
}

{
    // 兴作②：目标手牌 > 3，整批换到牌堆底，阮瑀失去 1 点体力
    const s = build(['ruanyu', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'zhangfei'])
    const ry = s.generals[3]
    ry.hp = 3
    ry.maxHp = 3
    s.turnSerial = 12
    ry.xingzuoActiveTurn = s.turnSerial
    ry.xingzuoEndTurn = undefined
    const target = s.generals[0]
    target.hand = [
        card('xz2-t1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('xz2-t2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('xz2-t3', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('xz2-t4', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    ry.hand = [card('xz2-r1', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    for (const i of [1, 2, 4, 5]) {
        s.generals[i].hand = [card(`xz2-o${i}`, BasicCardName.DODGE, CardSuit.HEART, 2)]
    }
    const b1 = card('xz2-b1', BasicCardName.ATTACK, CardSuit.DIAMOND, 10)
    const b2 = card('xz2-b2', BasicCardName.PEACH, CardSuit.HEART, 1)
    const b3 = card('xz2-b3', BasicCardName.DODGE, CardSuit.CLUB, 5)
    s.deck = [card('xz2-top', BasicCardName.ATTACK, CardSuit.SPADE, 3), b1, b2, b3]

    maybeXingzuoEnd(s, ry)
    const ask = findPending(s, 'ruanyu_xingzuo')
    check('兴作②：结束阶段提供目标选择',
        !!ask && ask.type === ResponseType.SKILL_CHOOSE_TARGET, queue(s))
    check('兴作②：候选是有手牌的存活角色（含自己）',
        [0, 1, 2, 3, 4, 5].every((i) => ((ask?.context as any).candidateIndices ?? []).includes(i)),
        (ask?.context as any)?.candidateIndices)

    const res = handleRespond(s, ry.playerId, { targetIndex: 0 } as any)
    check('兴作②：选目标结算成功', res === undefined, JSON.stringify(res))
    check('兴作②：目标手牌整批换成牌堆底三张',
        target.hand.length === 3
            && JSON.stringify(target.hand.map((c) => c.id)) === JSON.stringify([b1.id, b2.id, b3.id]),
        target.hand.map((c) => c.id))
    check('兴作②：目标原手牌进牌堆底',
        JSON.stringify(s.deck.slice(-4).map((c) => c.id))
            === JSON.stringify(['xz2-t1', 'xz2-t2', 'xz2-t3', 'xz2-t4']),
        s.deck.slice(-4).map((c) => c.id))
    check('兴作②：替换前手牌数大于 3，阮瑀失去 1 点体力', ry.hp === 2, ry.hp)
    check('兴作②：同一回合结束阶段不再询问',
        (maybeXingzuoEnd(s, ry), findPending(s, 'ruanyu_xingzuo') === undefined), queue(s))
}

{
    // 兴作②：目标手牌 <= 3 时阮瑀不掉血
    const s = build(['ruanyu', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'zhangfei'])
    const ry = s.generals[3]
    ry.hp = 3
    ry.maxHp = 3
    s.turnSerial = 12
    ry.xingzuoActiveTurn = s.turnSerial
    const target = s.generals[1]
    target.hand = [
        card('xz3-t1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('xz3-t2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    ry.hand = []
    const b1 = card('xz3-b1', BasicCardName.ATTACK, CardSuit.DIAMOND, 10)
    const b2 = card('xz3-b2', BasicCardName.PEACH, CardSuit.HEART, 1)
    const b3 = card('xz3-b3', BasicCardName.DODGE, CardSuit.CLUB, 5)
    s.deck = [card('xz3-top', BasicCardName.ATTACK, CardSuit.SPADE, 3), b1, b2, b3]
    maybeXingzuoEnd(s, ry)
    handleRespond(s, ry.playerId, { targetIndex: 1 } as any)
    check('兴作②：目标只有两张手牌时也能替换', target.hand.length === 3, target.hand.length)
    check('兴作②：手牌数不大于 3 时不失去体力', ry.hp === 3, ry.hp)
}

console.log('[妙弦]')

{
    // 妙弦①：使用最后一张红色手牌后摸一张
    const s = build(['ruanyu', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'zhangfei'])
    const ry = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []
    const red = card('mx-r', 'draw_two', CardSuit.HEART, 8, CardCategory.TRICK, { trickType: 'instant' })
    const black = card('mx-b', BasicCardName.DODGE, CardSuit.CLUB, 6)
    ry.hand = [red, black]
    const top = card('mx-d1', BasicCardName.DODGE, CardSuit.SPADE, 5)
    s.deck = [top, card('mx-d2', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('mx-d3', BasicCardName.ATTACK, CardSuit.DIAMOND, 1)]
    const use = handleUseCard(s, ry.playerId, { cardId: red.id, targetIndices: [] } as any)
    check('妙弦①：使用【无中生有】结算成功', use === undefined, JSON.stringify(use))
    // 【无中生有】本体要过【无懈可击】窗口，摸牌被压后；妙弦①的摸牌是立即结算的
    check('妙弦①：使用最后一张红色手牌后立即摸一张',
        ry.hand.some((c) => c.id === top.id) && ry.hand.length === 2,
        `${ry.hand.length}/${ry.hand.map((c) => c.id)}`)
}

{
    // 妙弦①：手里还有别的红牌时不算「最后一张」，不摸
    const s = build(['ruanyu', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'zhangfei'])
    const ry = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []
    const red = card('mx2-r', 'draw_two', CardSuit.DIAMOND, 9, CardCategory.TRICK, { trickType: 'instant' })
    const red2 = card('mx2-r2', BasicCardName.PEACH, CardSuit.HEART, 3)
    ry.hand = [red, red2]
    const top = card('mx2-d1', BasicCardName.DODGE, CardSuit.SPADE, 5)
    s.deck = [top, card('mx2-d2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    handleUseCard(s, ry.playerId, { cardId: red.id, targetIndices: [] } as any)
    check('妙弦①：手里还有红牌时不额外摸牌',
        !ry.hand.some((c) => c.id === top.id) && ry.hand.length === 1,
        `${ry.hand.length}/${ry.hand.map((c) => c.id)}`)
}

{
    // 妙弦②：唯一一张黑色手牌当【无中生有】
    const s = build(['ruanyu', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'zhangfei'])
    const ry = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    s.discard = []
    for (const g of s.generals) g.hand = []
    const black = card('mxq-b', BasicCardName.DODGE, CardSuit.SPADE, 7)
    ry.hand = [black, card('mxq-r', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const top = card('mxq-d1', BasicCardName.ATTACK, CardSuit.CLUB, 6)
    s.deck = [top, card('mxq-d2', BasicCardName.PEACH, CardSuit.DIAMOND, 2),
        card('mxq-d3', BasicCardName.DODGE, CardSuit.HEART, 1)]

    const use = handleUseSkill(s, ry.playerId, { skillId: 'ruanyu_miaoxian', cardIds: [black.id] } as any)
    check('妙弦②：可以发动', use === undefined, JSON.stringify(use))
    const pick = findPending(s, 'ruanyu_miaoxian')
    check('妙弦②：进入选锦囊面板', !!pick && pick.type === ResponseType.SKILL_QICE_PICK, queue(s))
    check('妙弦②：被转化的黑牌进弃牌堆且离开手牌',
        s.discard.some((c) => c.id === black.id) && !ry.hand.some((c) => c.id === black.id),
        `${s.discard.map((c) => c.id)}/${ry.hand.map((c) => c.id)}`)

    const res = handleRespond(s, ry.playerId, { action: 'draw_two' } as any)
    check('妙弦②：【无中生有】结算成功', res === undefined, JSON.stringify(res))
    // 摸牌要过【无懈可击】窗口：此处只断言「视为使用的牌已正确进入结算窗口」
    check('妙弦②：视为使用的【无中生有】进入结算',
        (s as any).negateWindow?.trickCardName === 'draw_two',
        (s as any).negateWindow?.trickCardName)
    check('妙弦②：被转化的黑牌仍只弃一张', ry.hand.length === 1, ry.hand.map((c) => c.id))
    check('妙弦②：结算后没有残留询问', findPending(s, 'ruanyu_miaoxian') === undefined, queue(s))
    check('妙弦②：本回合限一次',
        (handleUseSkill(s, ry.playerId,
            { skillId: 'ruanyu_miaoxian', cardIds: [ry.hand[0]?.id].filter(Boolean) } as any) as any)?.error
            === '本回合已使用过此技能')
}

{
    // 妙弦②：手里不止一张黑牌时不能转化；借刀杀人（需两目标）不在开放列表里
    const s = build(['ruanyu', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'zhangfei'])
    const ry = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []
    const b1 = card('mxb-1', BasicCardName.DODGE, CardSuit.SPADE, 7)
    const b2 = card('mxb-2', BasicCardName.ATTACK, CardSuit.CLUB, 9)
    ry.hand = [b1, b2]
    const bad = handleUseSkill(s, ry.playerId, { skillId: 'ruanyu_miaoxian', cardIds: [b1.id] } as any)
    check('妙弦②：手里不止一张黑牌时不能发动', !!bad && (bad as any).error, JSON.stringify(bad))

    const s2 = build(['ruanyu', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'zhangfei'])
    const ry2 = s2.generals[3]
    s2.turnPhase = TurnPhase.ACTION
    s2.activeGeneralIndex = 3
    s2.pendingResponseQueue = []
    for (const g of s2.generals) g.hand = []
    const kb = card('mxk-b', BasicCardName.DODGE, CardSuit.SPADE, 7)
    ry2.hand = [kb]
    s2.generals[0].equip.weapon = card('mxk-w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT)
    s2.generals[1].hand = [card('mxk-v', BasicCardName.DODGE, CardSuit.HEART, 2)]
    handleUseSkill(s2, ry2.playerId, { skillId: 'ruanyu_miaoxian', cardIds: [kb.id] } as any)
    const borrow = handleRespond(s2, ry2.playerId, { action: 'borrow_sword' } as any)
    check('妙弦②：借刀杀人已开放并进入选持有武器角色', borrow === undefined, JSON.stringify(borrow))
    const holderAsk = findPending(s2, 'ruanyu_miaoxian')
    check('妙弦②：借刀杀人第一步候选是持武器的其他角色',
        holderAsk?.type === ResponseType.SKILL_CHOOSE_TARGET
            && ((holderAsk.context as any).candidateIndices ?? []).includes(0)
            && !((holderAsk.context as any).candidateIndices ?? []).includes(3),
        JSON.stringify(holderAsk?.context?.candidateIndices ?? null))
    handleRespond(s2, ry2.playerId, { targetIndex: 0 } as any)
    const victimAsk = findPending(s2, 'ruanyu_miaoxian')
    check('妙弦②：借刀杀人第二步选攻击范围内的另一名角色',
        victimAsk?.type === ResponseType.SKILL_CHOOSE_TARGET
            && ((victimAsk.context as any).candidateIndices ?? []).includes(1)
            && !((victimAsk.context as any).candidateIndices ?? []).includes(0),
        JSON.stringify(victimAsk?.context?.candidateIndices ?? null))
    const vres = handleRespond(s2, ry2.playerId, { targetIndex: 1 } as any)
    check('妙弦②：借刀杀人第二步确认后视为使用成功', vres === undefined && findPending(s2, 'ruanyu_miaoxian') === undefined, JSON.stringify(vres))
}

{
    // 妙弦②：需要目标的锦囊（过河拆桥）走目标选择
    const s = build(['ruanyu', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'zhangfei'])
    const ry = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []
    const black = card('mxt-b', BasicCardName.DODGE, CardSuit.CLUB, 7)
    ry.hand = [black]
    s.generals[0].hand = [card('mxt-t', BasicCardName.PEACH, CardSuit.HEART, 3)]
    handleUseSkill(s, ry.playerId, { skillId: 'ruanyu_miaoxian', cardIds: [black.id] } as any)
    const pick = findPending(s, 'ruanyu_miaoxian')
    handleRespond(s, ry.playerId, { action: 'dismantle' } as any)
    const choose = findPending(s, 'ruanyu_miaoxian')
    check('妙弦②：过河拆桥进入目标选择',
        !!choose && choose.type === ResponseType.SKILL_CHOOSE_TARGET, queue(s))
    check('妙弦②：目标候选包含有手牌的敌方',
        ((choose?.context as any).candidateIndices ?? []).includes(0),
        (choose?.context as any)?.candidateIndices)
    check('妙弦②：先出现选锦囊面板', pick?.type === ResponseType.SKILL_QICE_PICK, pick?.type)
}

finishChecks('阮瑀检查')
