/**
 * 技能实现：孟获 / 族钟琰 / 张芝。
 *
 * 断言目标：每条技能至少一条「修复前会失败」的行为断言，而不是只查文本。
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-zhongyan-zu.ts
 */
import { BasicCardName, CardSuit, ResponseType, TurnPhase, TrickCardName } from 'sgsoffline-shared'
import { card, check, buildMatch as build, findPending, finishChecks } from '../harness'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { dealDamage, handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { recoverHp } from '../../src/engine/game-actions/base'
import { runCardUsedHooks } from '../../src/engine/game-actions/card-used-hooks'
import { BAOZU_SKILL_IDS } from '../../src/engine/game-actions/base'
import { aiRespond } from '../../src/engine/local-ai'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import {
    BIXIN, FEIBAI, GUANGU, MANWANG, PANQIN, XIMUO,
    bixinUsedBasicNames, maybeBixinEnd, maybeBixinPrep,
} from '../../src/engine/game-actions/zhongyan-zu-skills'

console.log('[孟获 / 族钟琰 / 张芝]')

{
    const mh = getGeneralById('menghuo')
    check('孟获登记为 4 血群势力男性', !!mh && mh.maxHp === 4 && mh.kingdom === 'qun' && mh.gender === 'male',
        mh && `${mh.maxHp}/${mh.kingdom}/${mh.gender}`)
    check('孟获原生技能只有蛮王，叛侵在 grantedSkills',
        !!mh && mh.skills.length === 1 && mh.skills[0].id === MANWANG
        && (mh.grantedSkills ?? []).some(s => s.id === PANQIN),
        mh?.skills.map(s => s.id))
    const zy = getGeneralById('zhongyan_zu')
    check('族钟琰登记为 3 血魏势力女性', !!zy && zy.maxHp === 3 && zy.kingdom === 'wei' && zy.gender === 'female',
        zy && `${zy.maxHp}/${zy.kingdom}/${zy.gender}`)
    check('族钟琰原生技能为观骨/啸咏/保族',
        !!zy && ['zhongyan_zu_guangu', 'zhongyan_zu_xiaoyong', 'zhongyan_zu_baozu']
            .every(id => zy.skills.some(s => s.id === id)))
    const zz = getGeneralById('zhangzhi')
    check('张芝登记为 3 血群势力男性', !!zz && zz.maxHp === 3 && zz.kingdom === 'qun' && zz.gender === 'male',
        zz && `${zz.maxHp}/${zz.kingdom}/${zz.gender}`)
    check('张芝原生技能为笔心/洗墨，飞白只在 grantedSkills',
        !!zz && ['zhangzhi_bixin', 'zhangzhi_ximuo'].every(id => zz.skills.some(s => s.id === id))
        && !zz.skills.some(s => s.id === FEIBAI)
        && (zz.grantedSkills ?? []).some(s => s.id === FEIBAI),
        zz?.skills.map(s => s.id))
    check('三名武将都在乱斗池',
        ['menghuo', 'zhongyan_zu', 'zhangzhi'].every(id => BRAWL_POOL_IDS.includes(id)))
    check('保族统一登记进 BAOZU_SKILL_IDS', BAOZU_SKILL_IDS.includes('zhongyan_zu_baozu'), BAOZU_SKILL_IDS)
}

{
    // ── 蛮王：置 X 张牌为「蛮」后依次执行前 X 项（1 得叛侵、2 摸一） ──
    const s = build(['menghuo', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3201)
    s.pendingResponseQueue = []
    s.turnSerial = 3
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const mh = s.generals[3]
    mh.hand = [
        card('mw-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('mw-b', BasicCardName.DODGE, CardSuit.CLUB, 4),
    ]
    s.deck = [card('mw-d1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const res = handleUseSkill(s, mh.playerId, {
        skillId: MANWANG, cardIds: ['mw-a', 'mw-b'], targetIndices: [], useCard: false,
    } as any)
    check('蛮王：发动成功', !(res && 'error' in res), res)
    check('蛮王：两张牌进入“蛮”区', (mh.mangCards ?? []).length === 2, mh.mangCards?.length)
    check('蛮王：X=2 时执行第1项获得【叛侵】', (mh.acquiredSkills ?? []).includes(PANQIN), mh.acquiredSkills)
    check('蛮王：第2项摸一张牌', mh.hand.length === 1,
        { hand: mh.hand.map(c => c.name) })
    // 文本没有次数限制：同一出牌阶段再置 1 张（只执行第 1 项）应当照常成功
    mh.manwangItems = [1, 2, 3, 4]
    const again = handleUseSkill(s, mh.playerId, {
        skillId: MANWANG, cardIds: [mh.hand[0].id], targetIndices: [], useCard: false,
    } as any)
    check('蛮王：同一出牌阶段可再次发动（不是每回合限一次）',
        !(again && 'error' in again) && (mh.mangCards ?? []).length === 3, again)
}

{
    // ── 观骨：取出的牌走正常用牌流程；用不出去/放弃时按原下标放回 ──
    const s = build(['zhongyan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3205)
    s.pendingResponseQueue = []
    s.turnSerial = 7
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const zy = s.generals[3]
    zy.hand = []
    s.deck = [
        card('gg2-1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('gg2-2', BasicCardName.DODGE, CardSuit.CLUB, 4),
        card('gg2-3', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('gg2-4', BasicCardName.WINE, CardSuit.DIAMOND, 6),
    ]
    handleUseSkill(s, zy.playerId, { skillId: GUANGU, cardIds: [], targetIndices: [], useCard: false } as any)
    const countAsk = findPending(s, 'zhongyan_zu_guangu_count')
    check('观骨：阳面先选择观看张数（至多四张）', !!countAsk, s.pendingResponseQueue.map(q => (q.context as any)?.skillId))
    handleRespond(s, zy.playerId, { action: 'guangu_view_4' } as any)
    const ask = findPending(s, GUANGU)
    check('观骨：不可使用的牌（满血的桃、闪）不进入候选',
        JSON.stringify(((ask?.context as any)?.candidateCardIds ?? [])) === JSON.stringify(['gg2-3', 'gg2-4']),
        (ask?.context as any)?.candidateCardIds)
    // 选【杀】：先临时进手，再询问目标；此时放弃应把牌放回牌堆原来的位置
    handleRespond(s, zy.playerId, { cardId: 'gg2-3' } as any)
    const targetAsk = s.pendingResponseQueue.find(q => (q.context as any)?.skillId === `${GUANGU}_use`)
    check('观骨：选【杀】后询问目标', !!targetAsk, s.pendingResponseQueue.map(q => (q.context as any)?.skillId))
    check('观骨：取出的牌临时进入手牌', zy.hand.some(c => c.id === 'gg2-3'), zy.hand.map(c => c.id))
    handleRespond(s, zy.playerId, { action: 'decline' } as any)
    check('观骨：放弃使用后牌按原下标放回牌堆', s.deck[2]?.id === 'gg2-3',
        s.deck.map(c => c.id))
    check('观骨：放回后手牌里没有这张牌', !zy.hand.some(c => c.id === 'gg2-3'), zy.hand.map(c => c.id))
}

{
    // ── 观骨·阳：观看牌堆顶 4 张，使用其中一张（酒），形态翻到阴 ──
    const s = build(['zhongyan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3203)
    s.pendingResponseQueue = []
    s.turnSerial = 5
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const zy = s.generals[3]
    zy.hand = []
    s.deck = [
        card('gg-1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('gg-2', BasicCardName.DODGE, CardSuit.CLUB, 4),
        card('gg-3', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('gg-4', BasicCardName.WINE, CardSuit.DIAMOND, 6),
        card('gg-5', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    const res = handleUseSkill(s, zy.playerId, {
        skillId: GUANGU, cardIds: [], targetIndices: [], useCard: false,
    } as any)
    check('观骨：阳面发动成功', !(res && 'error' in res), res)
    check('观骨：排上观看张数确认',
        !!findPending(s, 'zhongyan_zu_guangu_count'),
        s.pendingResponseQueue.map(q => (q.context as any)?.skillId))
    handleRespond(s, zy.playerId, { action: 'guangu_view_4' } as any)
    const ask = findPending(s, GUANGU)
    check('观骨：排上选牌询问', !!ask, s.pendingResponseQueue.map(q => (q.context as any)?.skillId))
    check('观骨：候选为牌堆顶四张里可用的牌',
        JSON.stringify(((ask?.context as any)?.candidateCardIds ?? [])) === JSON.stringify(['gg-3', 'gg-4']),
        (ask?.context as any)?.candidateCardIds)
    const deckBefore = s.deck.length
    handleRespond(s, zy.playerId, { cardId: 'gg-4' } as any)
    check('观骨：选中的【酒】真正用出（不是收进手牌）', zy.wineDrunk === true, zy.wineDrunk)
    check('观骨：用出的牌离开手牌', !zy.hand.some(c => c.id === 'gg-4'), zy.hand.map(c => c.id))
    check('观骨：用出的牌进入弃牌堆', s.discard.some(c => c.id === 'gg-4'), s.discard.map(c => c.id))
    check('观骨：观看的牌数记入 viewedCount', zy.guanguViewedCount === 4, zy.guanguViewedCount)
    check('观骨：牌堆少一张', s.deck.length === deckBefore - 1, s.deck.length)
    check('观骨：形态由阳翻为阴', zy.guanguYang === false, zy.guanguYang)
}

{
    // ── 观骨·阳：观看张数可选 1..4；只从选中的牌里取；剩余牌按原顺序留顶 ──
    const s = build(['zhongyan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3210)
    s.pendingResponseQueue = []
    s.turnSerial = 9
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const zy = s.generals[3]
    zy.hand = []
    s.generals[2].hand = []
    s.deck = [
        card('ggs-1', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        card('ggs-2', BasicCardName.WINE, CardSuit.DIAMOND, 5),
        card('ggs-3', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('ggs-4', BasicCardName.DODGE, CardSuit.CLUB, 7),
    ]
    handleUseSkill(s, zy.playerId, { skillId: GUANGU, cardIds: [], targetIndices: [], useCard: false } as any)
    const countAsk = findPending(s, 'zhongyan_zu_guangu_count')
    const opts = ((countAsk?.context as any)?.options ?? []).map((o: any) => o.amount)
    check('观骨：阳面观看张数可选 1..4',
        JSON.stringify(opts) === JSON.stringify([1, 2, 3, 4]), opts)
    handleRespond(s, zy.playerId, { action: 'guangu_view_2' } as any)
    const ask2 = findPending(s, GUANGU)
    check('观骨：选看2张时只从牌堆顶2张里给出候选',
        JSON.stringify(((ask2?.context as any)?.candidateCardIds ?? [])) === JSON.stringify(['ggs-1', 'ggs-2']),
        (ask2?.context as any)?.candidateCardIds)
    check('观骨：观看张数记入 viewedCount=2', zy.guanguViewedCount === 2, zy.guanguViewedCount)
    handleRespond(s, zy.playerId, { cardId: 'ggs-1' } as any)
    handleRespond(s, zy.playerId, { targetIndex: 2 } as any)
    if (s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE)) {
        handleRespond(s, s.generals[2].playerId, { action: 'decline' } as any)
    }
    check('观骨：用掉其中一张后其余牌按原顺序留在牌堆顶',
        s.deck[0]?.id === 'ggs-2' && s.deck[1]?.id === 'ggs-3'
        && s.discard.some((c: any) => c.id === 'ggs-1'),
        s.deck.map((c: any) => c.id))
}

{
    // ── 观骨·阴：可观看自己的手牌；自己的【杀】不计普通出杀次数，可一回合多杀 ──
    const s = build(['zhongyan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3211)
    s.pendingResponseQueue = []
    s.turnSerial = 10
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.attackUsedThisTurn = 1
    const zy = s.generals[3]
    zy.guanguYang = false
    zy.guanguUsedTurn = undefined
    zy.hand = [
        card('ggh-1', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('ggh-2', BasicCardName.ATTACK, CardSuit.HEART, 9),
    ]
    for (const i of [0, 1, 2]) s.generals[i].hand = []
    s.generals[2].hp = 4
    s.deck = [
        card('ggh-d1', BasicCardName.DODGE, CardSuit.CLUB, 2),
        card('ggh-d2', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ]
    handleUseSkill(s, zy.playerId, { skillId: GUANGU, cardIds: [], targetIndices: [], useCard: false } as any)
    const handAsk = findPending(s, `${GUANGU}_hand`)
    const handCands = ((handAsk?.context as any)?.candidateIndices ?? [])
    check('观骨：阴面可以观看自己的手牌（自己进入候选）',
        handCands.includes(3), handCands)
    handleRespond(s, zy.playerId, { targetIndex: 3 } as any)
    const countAsk = findPending(s, 'zhongyan_zu_guangu_count')
    const countOpts = ((countAsk?.context as any)?.options ?? []).map((o: any) => o.amount)
    check('观骨：阴面观看张数不超过其手牌数',
        JSON.stringify(countOpts) === JSON.stringify([1, 2]), countOpts)
    zy.guanguViewedCount = 1
    // 模拟手牌 2 张、本回合普通出杀次数已用完：选看 1 张仍应能选【杀】
    handleRespond(s, zy.playerId, { action: 'guangu_view_1' } as any)
    const pickAsk = findPending(s, GUANGU)
    check('观骨：普通出杀次数已用完，观看自己手牌的【杀】仍在候选',
        ((pickAsk?.context as any)?.candidateCardIds ?? []).includes('ggh-1'),
        (pickAsk?.context as any)?.candidateCardIds)
    handleRespond(s, zy.playerId, { cardId: 'ggh-1' } as any)
    check('观骨：选自己的【杀】后询问目标', !!findPending(s, `${GUANGU}_use`))
    const hpBefore = s.generals[2].hp
    handleRespond(s, zy.playerId, { targetIndex: 2 } as any)
    if (s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE)) {
        handleRespond(s, s.generals[2].playerId, { action: 'decline' } as any)
    }
    check('观骨：自己的手牌出杀不占普通出杀次数并真正造成伤害',
        !zy.hand.some((c: any) => c.id === 'ggh-1') && s.generals[2].hp === hpBefore - 1,
        `${zy.hand.map((c: any) => c.id)}/${hpBefore}->${s.generals[2].hp}`)
}

{
    // ── 叛侵：蛮 1 张、造成 1 点伤害 → 执行并移除“蛮王”最后一项 ──
    const s = build(['menghuo', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3202)
    s.pendingResponseQueue = []
    s.turnSerial = 4
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const mh = s.generals[3]
    mh.acquiredSkills = [PANQIN]
    mh.mangCards = [card('p q-m', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    mh.manwangItems = [1, 2, 3, 4]
    mh.hp = 2
    const res = handleUseSkill(s, mh.playerId, {
        skillId: PANQIN, cardIds: [], targetIndices: [], useCard: false,
    } as any)
    check('叛侵：发动成功（蛮 1 张当南蛮入侵）', !(res && 'error' in res), res)
    check('叛侵：蛮全部置入弃牌堆', (mh.mangCards ?? []).length === 0, mh.mangCards?.length)
    check('叛侵：同一出牌阶段限一次', (() => {
        const second = handleUseSkill(s, mh.playerId, {
            skillId: PANQIN, cardIds: [], targetIndices: [], useCard: false,
        } as any)
        return !!(second && 'error' in second)
    })())
}

{
    // ── 观骨·AI：候选在牌堆顶、不在自己手牌里，AI 仍能挑牌并给出目标 ──
    const s = build(['caocao', 'guojia', 'zhenji'], ['zhongyan_zu', 'huatuo', 'sunquan'], 3206)
    s.pendingResponseQueue = []
    s.turnSerial = 8
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    const zy = s.generals[0]
    zy.hand = []
    s.deck = [
        card('ai-1', BasicCardName.DODGE, CardSuit.CLUB, 4),
        card('ai-2', BasicCardName.ATTACK, CardSuit.SPADE, 9),
    ]
    s.attackUsedThisTurn = 0
    handleUseSkill(s, AI_PLAYER_ID, { skillId: GUANGU, cardIds: [], targetIndices: [], useCard: false } as any)
    // 先回应“看几张”，AI 没有手牌时选满（2 张）
    aiRespond(s, AI_PLAYER_ID)
    aiRespond(s, AI_PLAYER_ID)
    check('观骨·AI：牌堆顶的候选能选中（通用选牌池只认自己手牌会放弃）',
        zy.hand.some(c => c.id === 'ai-2'), zy.hand.map(c => c.id))
    aiRespond(s, AI_PLAYER_ID)
    check('观骨·AI：选【杀】后自动给出目标并用出这张牌',
        !zy.hand.some(c => c.id === 'ai-2'), zy.hand.map(c => c.id))
}

{
    // ── 啸咏：观骨看过 4 张后使用牌名字数为 4 的牌，观骨视为未发动过 ──
    const s = build(['zhongyan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3204)
    s.pendingResponseQueue = []
    s.turnSerial = 6
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const zy = s.generals[3]
    zy.guanguViewedCount = 4
    zy.guanguUsedTurn = s.turnSerial
    runCardUsedHooks(s, zy, card('xy-3', BasicCardName.ATTACK, CardSuit.SPADE, 2))
    check('啸咏：牌名字数不为 X 时不刷新', zy.guanguUsedTurn === s.turnSerial, zy.guanguUsedTurn)
    runCardUsedHooks(s, zy, card('xy-4', TrickCardName.DISMANTLE, CardSuit.SPADE, 3))
    check('啸咏：牌名字数为 X 时观骨视为未发动过', zy.guanguUsedTurn === undefined, zy.guanguUsedTurn)
    check('啸咏：本回合已占用字数为 1、4', (zy.xiaoyongLengths ?? []).includes(1) && (zy.xiaoyongLengths ?? []).includes(4), zy.xiaoyongLengths)
    // 每个字数的首次使用本回合只触发一次：再次使用 4 字牌（即使观骨已再次发动过）也不刷新
    zy.guanguUsedTurn = s.turnSerial
    runCardUsedHooks(s, zy, card('xy-5', TrickCardName.DISMANTLE, CardSuit.HEART, 4))
    check('啸咏：同一字数本回合只触发一次', zy.guanguUsedTurn === s.turnSerial, zy.guanguUsedTurn)
    // 不同字数的首次使用仍可刷新：换成 2 字牌
    zy.guanguViewedCount = 2
    runCardUsedHooks(s, zy, card('xy-6', TrickCardName.DUEL, CardSuit.SPADE, 6))
    check('啸咏：不同字数的首次使用可再次刷新', zy.guanguUsedTurn === undefined, zy.guanguUsedTurn)
    // 判定阶段无懈等用牌也占用该字数的首次机会
    const s2 = build(['zhongyan_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3214)
    s2.pendingResponseQueue = []
    s2.turnSerial = 11
    s2.turnPhase = TurnPhase.ACTION
    s2.activeGeneralIndex = 3
    const zy2 = s2.generals[3]
    zy2.hand = []
    zy2.guanguViewedCount = 4
    zy2.guanguUsedTurn = s2.turnSerial
    runCardUsedHooks(s2, zy2, card('xy-wx1', TrickCardName.DUEL, CardSuit.SPADE, 2))
    zy2.guanguViewedCount = 2
    runCardUsedHooks(s2, zy2, card('xy-wx2', TrickCardName.DUEL, CardSuit.CLUB, 3))
    check('啸咏：先前用过的字数（如无懈）占用首次，之后同字数不再刷新',
        zy2.guanguUsedTurn === s2.turnSerial, zy2.guanguUsedTurn)
}

{
    // ── 笔心：准备阶段询问 → 声明基本牌 → 摸三张 → 洗墨推进到第 1 项 ──
    const s = build(['zhangzhi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3205)
    s.pendingResponseQueue = []
    s.turnSerial = 7
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    const zz = s.generals[3]
    zz.hand = []
    s.deck = [
        card('bx-1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('bx-2', BasicCardName.ATTACK, CardSuit.CLUB, 3),
        card('bx-3', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('bx-4', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    check('笔心：准备阶段排上询问', maybeBixinPrep(s, zz))
    const ask = findPending(s, BIXIN)
    check('笔心：询问里给出三种类别',
        ((ask?.context as any)?.options ?? []).filter((o: any) => o.action !== 'decline').length === 3,
        (ask?.context as any)?.options)
    const handBefore = zz.hand.length
    handleRespond(s, zz.playerId, { action: 'basic' } as any)
    check('笔心：声明基本牌后摸三张', zz.hand.length === handBefore + 3, zz.hand.length)
    const basicAsk = findPending(s, `${BIXIN}_basic`)
    check('笔心：摸牌后排上基本牌种类询问', !!basicAsk,
        s.pendingResponseQueue.map(q => (q.context as any)?.skillId))
    zz.hp = zz.maxHp - 1
    handleRespond(s, zz.playerId, { action: 'peach' } as any)
    check('笔心：当【桃】使用后回复 1 点体力', zz.hp === zz.maxHp, zz.hp)
    check('洗墨：第一次发动后 stage=1', zz.zhangzhi_bixin_stage === 1, zz.zhangzhi_bixin_stage)

    // 同类别每局限一次
    s.pendingResponseQueue = []
    maybeBixinPrep(s, zz)
    const again = handleRespond(s, zz.playerId, { action: 'basic' } as any)
    check('笔心：同类别本局限声明一次', !!(again && 'error' in again), again)
}

{
    // ── 笔心：「你本轮使用过的基本牌除外」 ──
    const s = build(['zhangzhi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3215)
    s.pendingResponseQueue = []
    s.turnSerial = 21
    s.roundSerial = 4
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    const zz = s.generals[3]
    zz.hand = [card('bx-u1', BasicCardName.ATTACK, CardSuit.SPADE, 6)]
    s.deck = [card('bx-u2', BasicCardName.ATTACK, CardSuit.CLUB, 7)]
    // 本轮正常使用过【桃】→ 记入本轮已用基本牌
    runCardUsedHooks(s, zz, card('bx-used-peach', BasicCardName.PEACH, CardSuit.HEART, 5))
    check('笔心：本轮使用过的基本牌被记录', bixinUsedBasicNames(s, zz).includes(BasicCardName.PEACH),
        bixinUsedBasicNames(s, zz))
    check('笔心：准备阶段排上询问', maybeBixinPrep(s, zz))
    handleRespond(s, zz.playerId, { action: 'basic' } as any)
    const bxAsk = findPending(s, `${BIXIN}_basic`)
    const bxOpts = ((bxAsk?.context as any)?.options ?? []) as { action: string }[]
    check('笔心：转化选项剔除本轮已使用的【桃】', !!bxAsk && bxOpts.length > 0
        && !bxOpts.some(o => o.action === 'peach') && bxOpts.some(o => o.action === 'slash'),
        bxOpts.map(o => o.action))
    const bxBad = handleRespond(s, zz.playerId, { action: 'peach' } as any)
    check('笔心：直接提交本轮用过的基本牌被拒绝且询问保留',
        !!(bxBad && 'error' in bxBad) && !!findPending(s, `${BIXIN}_basic`), bxBad)
    // 换到下一轮：本轮记录清空
    s.roundSerial = 5
    check('笔心：换轮后已用基本牌记录清空', bixinUsedBasicNames(s, zz).length === 0,
        bixinUsedBasicNames(s, zz))
}

{
    // ── 洗墨第三项：删掉结束阶段并交换数字，失去洗墨得到飞白 ──
    const s = build(['zhangzhi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3206)
    s.pendingResponseQueue = []
    s.turnSerial = 9
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const zz = s.generals[3]
    zz.zhangzhi_bixin_stage = 2
    zz.acquiredSkills = [XIMUO]
    zz.hand = [card('bx-x', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    s.deck = [card('bx-y', BasicCardName.ATTACK, CardSuit.HEART, 9)]
    // stage=2 文本只剩「结束阶段」：准备阶段不应再询问
    maybeBixinPrep(s, zz)
    check('洗墨：stage=2 时准备阶段不再询问', !findPending(s, BIXIN),
        s.pendingResponseQueue.map(q => (q.context as any)?.skillId))
    check('洗墨：stage=2 时改为自己的结束阶段询问', maybeBixinEnd(s, zz))
    const ask = findPending(s, BIXIN)
    check('洗墨：stage=2 时机只在结束阶段', !!ask && ask.targetGeneralIndex === 3,
        ask?.targetGeneralIndex)
    handleRespond(s, zz.playerId, { action: 'basic' } as any)
    if (findPending(s, `${BIXIN}_basic`)) handleRespond(s, zz.playerId, { action: 'decline' } as any)
    check('洗墨：第三次发动后进入 stage=3', zz.zhangzhi_bixin_stage === 3, zz.zhangzhi_bixin_stage)
    check('洗墨：stage=3 时失去洗墨、获得飞白',
        !(zz.acquiredSkills ?? []).includes(XIMUO) && (zz.acquiredSkills ?? []).includes(FEIBAI),
        zz.acquiredSkills)
}

{
    // ── 飞白·阳：使用非黑色牌造成伤害时 +1 ──
    const s = build(['zhangzhi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3207)
    s.pendingResponseQueue = []
    const zz = s.generals[3]
    zz.acquiredSkills = [FEIBAI]
    zz.feibaiYang = true
    const target = s.generals[0]
    const redCard = card('fb-red', BasicCardName.ATTACK, CardSuit.HEART, 6)
    zz.hand.push(redCard)
    const hpBefore = target.hp
    dealDamage(s, zz, target, 1, redCard.id)
    check('飞白·阳：红色牌伤害 +1', target.hp === hpBefore - 2, { before: hpBefore, after: target.hp })
    check('飞白·阳：结算后转为阴', Boolean(zz.feibaiYang) === false, zz.feibaiYang)

    // 黑色牌不再加伤（已经是阴面）
    const blackCard = card('fb-black', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    zz.hand.push(blackCard)
    zz.feibaiYang = true
    const hp2 = target.hp
    dealDamage(s, zz, target, 1, blackCard.id)
    check('飞白·阳：黑色牌不加伤', target.hp === hp2 - 1, { before: hp2, after: target.hp })
}

{
    // ── 飞白·阴：使用非红色牌令角色回复体力时 +1 ──
    const s = build(['zhangzhi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3208)
    s.pendingResponseQueue = []
    const zz = s.generals[3]
    zz.acquiredSkills = [FEIBAI]
    zz.feibaiYang = false
    zz.feibaiLastSuit = CardSuit.CLUB
    const ally = s.generals[4]
    ally.hp = 1
    recoverHp(s, ally, 1)
    check('飞白·阴：非红色牌回复 +1（共回复 2 点）', ally.hp === 3, ally.hp)
    check('飞白·阴：结算后转为阳', Boolean(zz.feibaiYang) === true, zz.feibaiYang)
}

{
    // ── 笔心：任意基本牌包含火【杀】/雷【杀】 ──
    const s = build(['zhangzhi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3210)
    s.pendingResponseQueue = []
    s.turnSerial = 11
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    const zz = s.generals[3]
    zz.hand = [card('bx-f1', BasicCardName.ATTACK, CardSuit.HEART, 5)]
    s.deck = [
        card('bx-f2', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('bx-f3', BasicCardName.PEACH, CardSuit.DIAMOND, 7),
        card('bx-f4', BasicCardName.DODGE, CardSuit.CLUB, 8),
    ]
    maybeBixinPrep(s, zz)
    handleRespond(s, zz.playerId, { action: 'basic' } as any)
    const basicAsk = findPending(s, `${BIXIN}_basic`)
    const acts = (((basicAsk?.context as any)?.options ?? []) as Array<{ action: string }>).map(o => o.action)
    check('笔心：基本牌选项含火【杀】与雷【杀】', acts.includes('fire_slash') && acts.includes('thunder_slash'), acts.join(','))
    handleRespond(s, zz.playerId, { action: 'fire_slash' } as any)
    const slashAsk = s.pendingResponseQueue.find(q => (q.context as any)?.skillId === `${BIXIN}_slash`)
    check('笔心：选择火【杀】后进入选目标窗口', !!slashAsk,
        s.pendingResponseQueue.map(q => (q.context as any)?.skillId ?? q.type))
    check('笔心：视为火【杀】的虚拟牌名保留火杀', JSON.stringify(s.log ?? []).includes('火【杀】'),
        JSON.stringify(s.log ?? []).slice(-200))
}

{
    // ── 笔心：每种类别整局限声明（stage<3 时 1 次；洗墨③交换数字后 3 次） ──
    const s = build(['zhangzhi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3211)
    s.pendingResponseQueue = []
    s.turnSerial = 12
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const zz = s.generals[3]
    zz.hand = [card('bx-l1', BasicCardName.ATTACK, CardSuit.SPADE, 6)]
    s.deck = [
        card('bx-l2', BasicCardName.ATTACK, CardSuit.CLUB, 7),
        card('bx-l3', BasicCardName.ATTACK, CardSuit.HEART, 8),
        card('bx-l4', BasicCardName.ATTACK, CardSuit.DIAMOND, 9),
        card('bx-l5', BasicCardName.ATTACK, CardSuit.SPADE, 10),
    ]
    maybeBixinPrep(s, zz)
    handleRespond(s, zz.playerId, { action: 'basic' } as any)
    if (findPending(s, `${BIXIN}_basic`)) handleRespond(s, zz.playerId, { action: 'decline' } as any)
    check('笔心：整局已声明次数记在 bixinDeclaredCounts（basic=1）',
        (zz.bixinDeclaredCounts ?? {}).basic === 1, zz.bixinDeclaredCounts)
    // 换轮也不清空（整局限一次）
    s.roundSerial = 9
    s.pendingResponseQueue = []
    maybeBixinPrep(s, zz)
    const again = handleRespond(s, zz.playerId, { action: 'basic' } as any)
    check('笔心：同一类别跨轮仍不能再次声明（整局限一次）', !!(again && 'error' in again), again)

    // stage=3：交换数字后每种类别限 3 次
    zz.zhangzhi_bixin_stage = 3
    s.pendingResponseQueue = []
    zz.hand = [card('bx-m1', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    s.deck = [
        card('bx-m2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('bx-m3', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    // 第 2 次声明 basic（整局计数 1 → 2）
    check('笔心：stage=3 时准备阶段不再询问', !maybeBixinPrep(s, zz), s.pendingResponseQueue.length)
    s.pendingResponseQueue = []
    handleUseSkill(s, zz.playerId, { skillId: BIXIN } as any)
    const st3Ask = findPending(s, BIXIN)
    check('笔心：stage=3 出牌阶段可主动发动（需要基本牌时）', !!st3Ask,
        s.pendingResponseQueue.map(q => (q.context as any)?.skillId))
    handleRespond(s, zz.playerId, { action: 'basic' } as any)
    check('笔心：stage=3 第二次声明 basic（计数 2/3）',
        (zz.bixinDeclaredCounts ?? {}).basic === 2, zz.bixinDeclaredCounts)
    if (findPending(s, `${BIXIN}_basic`)) handleRespond(s, zz.playerId, { action: 'decline' } as any)
    s.pendingResponseQueue = []
    handleUseSkill(s, zz.playerId, { skillId: BIXIN } as any)
    handleRespond(s, zz.playerId, { action: 'basic' } as any)
    check('笔心：stage=3 第三次声明 basic（计数 3/3）',
        (zz.bixinDeclaredCounts ?? {}).basic === 3, zz.bixinDeclaredCounts)
    if (findPending(s, `${BIXIN}_basic`)) handleRespond(s, zz.playerId, { action: 'decline' } as any)
    // 第 4 次 basic 不再可选，直接提交报错
    s.pendingResponseQueue = []
    handleUseSkill(s, zz.playerId, { skillId: BIXIN } as any)
    const st3Ask2 = findPending(s, BIXIN)
    const st3Opts = (((st3Ask2?.context as any)?.options ?? []) as Array<{ action: string }>).map(o => o.action)
    check('笔心：stage=3 同一类别满 3 次后不再列出', !!st3Ask2 && !st3Opts.includes('basic'), st3Opts.join(','))
    const over = handleRespond(s, zz.playerId, { action: 'basic' } as any)
    check('笔心：stage=3 第 4 次声明 basic 被拒', !!(over && 'error' in over), over)
}

{
    // ── 笔心（洗墨③）：响应窗口「需要使用基本牌时」声明类别摸 1 张，把该类别手牌当所需基本牌使用 ──
    const s = build(['zhangzhi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3212)
    s.pendingResponseQueue = []
    s.turnSerial = 21
    s.roundSerial = 7
    const zz = s.generals[3]
    zz.zhangzhi_bixin_stage = 3
    zz.hp = 1
    zz.hand = [
        card('bx-r1', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('bx-r2', BasicCardName.ATTACK, CardSuit.CLUB, 7),
    ]
    s.deck = [card('bx-r3', BasicCardName.DODGE, CardSuit.HEART, 3)]
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 3,
        context: {
            attackerGeneralIndex: 0,
            attackCard: card('bx-atk', BasicCardName.ATTACK, CardSuit.SPADE, 9),
            dodgesReceived: 0,
            requiredDodges: 1,
        },
    } as any]
    const bxRes = handleRespond(s, zz.playerId, { action: 'bixin', bixinCategory: 'basic' } as any)
    check('笔心响应：声明基本牌摸 1 张，两张手牌当【闪】使用',
        !(bxRes && 'error' in bxRes) && (zz.bixinDeclaredCounts ?? {}).basic === 1
        && !zz.hand.some(c => c.id === 'bx-r1' || c.id === 'bx-r2')
        && s.discard.some(c => c.id === 'bx-r1') && s.discard.some(c => c.id === 'bx-r2')
        && s.pendingResponseQueue.length === 0,
        { res: bxRes, counts: zz.bixinDeclaredCounts, hand: zz.hand.map(c => c.id), queue: s.pendingResponseQueue.length })
}

{
    // ── 笔心响应：本轮已用过【闪】则不能转化【闪】；声明类别错误报错且询问保留 ──
    const s = build(['zhangzhi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3213)
    s.pendingResponseQueue = []
    s.turnSerial = 22
    s.roundSerial = 8
    const zz = s.generals[3]
    zz.zhangzhi_bixin_stage = 3
    zz.hand = [card('bx-s1', BasicCardName.ATTACK, CardSuit.SPADE, 6)]
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 3,
        context: {
            attackerGeneralIndex: 0,
            attackCard: card('bx-atk2', BasicCardName.ATTACK, CardSuit.SPADE, 9),
            dodgesReceived: 0,
            requiredDodges: 1,
        },
    } as any]
    // 本轮已使用过【闪】
    runCardUsedHooks(s, zz, card('bx-used-dodge', BasicCardName.DODGE, CardSuit.HEART, 2))
    const bad = handleRespond(s, zz.playerId, { action: 'bixin', bixinCategory: 'basic' } as any)
    check('笔心响应：本轮用过【闪】时不能转化【闪】（报错且响应保留）',
        !!(bad && 'error' in bad) && s.pendingResponseQueue.length === 1
        && (zz.bixinDeclaredCounts ?? {}).basic === undefined,
        { bad, counts: zz.bixinDeclaredCounts, queue: s.pendingResponseQueue.length })
    const badCat = handleRespond(s, zz.playerId, { action: 'bixin', bixinCategory: 'nope' } as any)
    check('笔心响应：非法类别被拒', !!(badCat && 'error' in badCat), badCat)
}

finishChecks('孟获 / 族钟琰 / 张芝检查')
