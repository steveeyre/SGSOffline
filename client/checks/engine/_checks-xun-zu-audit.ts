/**
 * 族荀氏第二轮攻略复核：补齐内化漏洞的断言。
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-xun-zu-audit.ts
 */
import {
    BasicCardName, CardSuit, CardCategory, TrickCardName, EquipSlot, Faction, TurnPhase,
} from 'sgsoffline-shared'
import { card, check, buildMatch as build, findPending, finishChecks } from '../harness'
import {
    handleRespond, handleUseCard, loseHp, negateWindowTimeout,
} from '../../src/engine/game-actions'
import { pendingCtx } from '../../src/engine/pending-context'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { aiRespond } from '../../src/engine/local-ai'
import { runResponseCardUseHooks } from '../../src/engine/game-actions/response-card-use-hooks'
import { settleSankuang } from '../../src/engine/game-actions/responses/shared'
import { maybeXunshuangBanjiPhaseEnd, maybeXunshuangBanjiPrep } from '../../src/engine/game-actions/zu-xun-lu-skills'
import { DUNJI } from '../../src/engine/game-actions/xunshu-zu-skills'

console.log('[族荀氏第二轮复核]')

// 佯疾：蹈节失去体力（loseHp）也算已损体力变化，阶段结束可触发
{
    const s = build(['xunshuang_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4401)
    const xs = s.generals[3]
    s.pendingResponseQueue = []
    s.turnSerial = 71
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    xs.hp = 3
    xs.maxHp = 3
    xs.banjiPhaseKey = undefined
    xs.banjiLossChangedPhase = undefined
    xs.hand = [card('bj-hand', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    loseHp(s, xs, 1)
    check('佯疾：失去体力后记录已损体力变化阶段',
        String(xs.banjiLossChangedPhase ?? '').startsWith(`${s.turnSerial}:action`), xs.banjiLossChangedPhase)
    s.pendingResponseQueue = []
    maybeXunshuangBanjiPhaseEnd(s, xs)
    check('佯疾：经蹈节失去体力后阶段结束可触发', !!findPending(s, 'xunshuang_zu_banji'))
}

// 抚宁：每轮首次体力变化即消耗机会（即使当时手牌不足也不补发）
{
    const s = build(['xunyu_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4402)
    const xy = s.generals[3]
    s.pendingResponseQueue = []
    s.roundSerial = 5
    xy.hp = 3
    xy.maxHp = 3
    xy.funingRound = undefined
    xy.hand = []
    loseHp(s, xy, 1)
    check('抚宁：首次体力变化时手牌不足仍消耗本轮机会',
        xy.funingRound === 5 && !findPending(s, 'xunyu_zu_funing'),
        `round=${xy.funingRound} queue=${s.pendingResponseQueue.map(p => pendingCtx(p).skillId)}`)
    xy.hand = [
        card('fn-a', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('fn-b', BasicCardName.DODGE, CardSuit.HEART, 6),
    ]
    loseHp(s, xy, 1)
    check('抚宁：本轮再次体力变化不再补发', !findPending(s, 'xunyu_zu_funing'))
}

// 三恇：回合外响应牌（闪/桃等）也触发；目标空手空装时拿不到所用牌
{
    const s = build(['xunchen_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4403)
    const xch = s.generals[3]
    const target = s.generals[0]
    s.pendingResponseQueue = []
    s.turnSerial = 15
    s.roundSerial = 3
    xch.sankuangRound = undefined
    xch.sankuangCategories = []
    target.hp = 2 // 已受伤：满足至少一项条件，X>=1
    target.maxHp = 4
    target.hand = [card('sk-target', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const usedDodge = card('sk-resp-dodge', BasicCardName.DODGE, CardSuit.HEART, 4)
    s.discard = [usedDodge]
    runResponseCardUseHooks(s, xch, usedDodge)
    check('三恇：响应牌【闪】也触发并锁定类别',
        !!findPending(s, 'xunchen_zu_sankuang_target')
        && (xch.sankuangCategories ?? []).includes(CardCategory.BASIC),
        `${s.pendingResponseQueue.map(p => pendingCtx(p).skillId)}/${xch.sankuangCategories}`)
    handleRespond(s, xch.playerId, { targetIndex: 0 } as any)
    check('三恇：选定目标后进入交牌询问', !!findPending(s, 'xunchen_zu_sankuang_give'))
    aiRespond(s, AI_PLAYER_ID)
    check('三恇：响应牌路径下目标交出牌并获得弃牌堆中的所用牌',
        xch.hand.some(c => c.id === 'sk-target')
        && target.hand.some(c => c.id === 'sk-resp-dodge')
        && !s.discard.some(c => c.id === 'sk-resp-dodge'),
        `xch=${xch.hand.map(c => c.id)} target=${target.hand.map(c => c.id)} discard=${s.discard.map(c => c.id)}`)
}

{
    const s = build(['xunchen_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4404)
    const owner = s.generals[3]
    const target = s.generals[1]
    target.hand = []
    for (const slot of Object.values(EquipSlot)) target.equip[slot] = undefined
    s.discard = [card('sk-used-empty', BasicCardName.DODGE, CardSuit.SPADE, 2)]
    owner.beishiDesignated = true
    settleSankuang(s, owner, target, [], { x: 0, cardId: 'sk-used-empty', preHand: 0 })
    check('三恇：目标手牌装备区都为空时拿不到所用牌',
        target.hand.length === 0 && s.discard.some(c => c.id === 'sk-used-empty'),
        `target=${target.hand.map(c => c.id)} discard=${s.discard.map(c => c.id)}`)
}

// 点盏：回合外响应牌也记录花色并重铸
{
    const s = build(['xuncai_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4405)
    const xc = s.generals[3]
    s.pendingResponseQueue = []
    s.turnSerial = 16
    s.roundSerial = 2
    xc.daojieTurn = 16
    xc.dianzhanRound = undefined
    xc.dianzhanSuits = []
    xc.hand = [
        card('dz-heart', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('dz-spade', BasicCardName.DODGE, CardSuit.SPADE, 6),
    ]
    const usedDodge = card('dz-resp', BasicCardName.DODGE, CardSuit.HEART, 2)
    s.discard = [usedDodge]
    s.deck = [card('dz-draw', BasicCardName.ATTACK, CardSuit.CLUB, 7)]
    runResponseCardUseHooks(s, xc, usedDodge)
    check('点盏：响应牌花色计入本轮并重铸同花色手牌',
        (xc.dianzhanSuits ?? []).includes(CardSuit.HEART)
        && !xc.hand.some(c => c.id === 'dz-heart')
        && s.discard.some(c => c.id === 'dz-heart')
        && xc.hand.length === 2,
        `suits=${xc.dianzhanSuits} hand=${xc.hand.map(c => c.id)} discard=${s.discard.map(c => c.id)}`)
}

// 神君 / 遁迹 / 萦香：响应牌路径补触发
{
    const s = build(['xunshu_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4406)
    const xs = s.generals[3]
    s.pendingResponseQueue = []
    s.turnSerial = 17
    xs.hand = [card('sj-hand', TrickCardName.NEGATE, CardSuit.SPADE, 12, CardCategory.TRICK, { trickType: 'instant' })]
    runResponseCardUseHooks(s, s.generals[0], card('sj-used', TrickCardName.NEGATE, CardSuit.CLUB, 12, CardCategory.TRICK, { trickType: 'instant' }))
    check('神君：其他角色响应【无懈可击】也强制展示并记为神君',
        (xs.shenjunCards ?? []).includes('sj-hand')
        && (xs.shenjunNames ?? []).includes(String(TrickCardName.NEGATE)),
        `cards=${xs.shenjunCards} names=${xs.shenjunNames}`)
}

{
    const s = build(['xunguan_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4407)
    const xg = s.generals[3]
    s.pendingResponseQueue = []
    s.turnSerial = 18
    xg.dunjiTurn = undefined
    xg.hand = []
    const blackDodge = card('dj-resp', BasicCardName.DODGE, CardSuit.SPADE, 8)
    s.discard = [blackDodge]
    runResponseCardUseHooks(s, xg, blackDodge)
    check('遁迹：回合外响应黑色牌也触发', !!findPending(s, DUNJI))
}

{
    const s = build(['xunshi_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4408)
    const owner = s.generals[3]
    const user = s.generals[0]
    s.pendingResponseQueue = []
    s.roundSerial = 2
    owner.hand = []
    user.hand = []
    const used = card('yx-resp', BasicCardName.DODGE, CardSuit.HEART, 5)
    used.yingxiangOwnerIndex = 3
    s.discard = [used]
    s.deck = [
        card('yx-d1', BasicCardName.ATTACK, CardSuit.CLUB, 2),
        card('yx-d2', BasicCardName.ATTACK, CardSuit.CLUB, 3),
        card('yx-d3', BasicCardName.ATTACK, CardSuit.CLUB, 4),
    ]
    runResponseCardUseHooks(s, user, used)
    check('萦香：响应牌被使用后原持有者与使用者各摸一张',
        owner.hand.length === 1 && user.hand.length === 1 && used.yingxiangOwnerIndex === undefined,
        `owner=${owner.hand.length} user=${user.hand.length}`)
}

// 定安：回合外的闪 / 桃 / 无懈也计入「一个牌名的牌每回合第二次被使用」
{
    const s = build(['xunyu_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4409)
    s.pendingResponseQueue = []
    s.turnSerial = 19
    s.cardNameUses = undefined
    s.dyingTurnSerial = undefined
    const first = card('da-1', BasicCardName.DODGE, CardSuit.HEART, 2)
    const second = card('da-2', BasicCardName.DODGE, CardSuit.HEART, 3)
    s.discard = [first]
    runResponseCardUseHooks(s, s.generals[0], first)
    check('定安：响应牌第一次被使用不触发', !findPending(s, 'xunyu_zu_dingan'))
    s.discard = [second]
    runResponseCardUseHooks(s, s.generals[1], second)
    check('定安：响应牌第二次被使用触发', !!findPending(s, 'xunyu_zu_dingan'))
}

// 蹈节：可失去其他锁定技（族荀粲优先放弃【分钗】）
{
    const s = build(['xuncan_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4410)
    const xc = s.generals[3]
    s.pendingResponseQueue = []
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnSerial = 20
    xc.hand = [card('dj-fenchai', TrickCardName.DRAW_TWO, CardSuit.CLUB, 4, CardCategory.TRICK, { trickType: 'instant' })]
    s.deck = Array.from({ length: 6 }, (_, i) => card('dj-d' + i, BasicCardName.PEACH, CardSuit.HEART, 3))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dj-fenchai', targetIndices: [] } as any)
    negateWindowTimeout(s)
    const ask = findPending(s, 'xuncan_zu_daojie')
    const actions = ((pendingCtx(ask).options as any[]) ?? []).map((o: any) => o.action)
    check('蹈节：提供失去【分钗】的选项',
        !!ask && actions.includes('loseSkill:xuncan_zu_fenchai')
        && pendingCtx(ask).daojieLockedSkillId === 'xuncan_zu_daojie',
        `actions=${actions} default=${pendingCtx(ask).daojieLockedSkillId}`)
    if (ask) {
        s.pendingResponseQueue = [ask]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'loseSkill:xuncan_zu_fenchai' } as any)
        check('蹈节：选择放弃【分钗】后保留【蹈节】',
            (xc.lostSkills ?? []).includes('xuncan_zu_fenchai')
            && !(xc.lostSkills ?? []).includes('xuncan_zu_daojie'),
            xc.lostSkills)
    }
}

// 遁迹：转化多张实体牌 linkedCardIds 整体交换
{
    const s = build(['xunguan_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4411)
    const xg = s.generals[3]
    const target = s.generals[0]
    s.pendingResponseQueue = []
    s.turnSerial = 21
    xg.dunjiTurn = undefined
    xg.hand = []
    target.hand = [card('dj-multi-pick', BasicCardName.PEACH, CardSuit.HEART, 4)]
    const vc = card('dj-multi-used', TrickCardName.DISMANTLE, CardSuit.SPADE, 9, CardCategory.TRICK, { trickType: 'instant' })
    vc.linkedCardIds = ['dj-multi-a', 'dj-multi-b']
    const a = card('dj-multi-a', BasicCardName.ATTACK, CardSuit.SPADE, 5)
    const b = card('dj-multi-b', BasicCardName.ATTACK, CardSuit.CLUB, 6)
    s.discard = [a, b]
    runResponseCardUseHooks(s, xg, vc)
    handleRespond(s, xg.playerId, { targetIndex: 0 } as any)
    handleRespond(s, target.playerId, { cardIds: ['dj-multi-pick'] } as any)
    check('遁迹：转化牌的多张实体牌整体交换给目标',
        xg.hand.some(c => c.id === 'dj-multi-pick')
        && target.hand.some(c => c.id === 'dj-multi-a')
        && target.hand.some(c => c.id === 'dj-multi-b')
        && target.hand.some(c => c.id === 'dj-multi-a')
        && !s.discard.some(c => c.id === 'dj-multi-a' || c.id === 'dj-multi-b'),
        `xg=${xg.hand.map(c => c.id)} target=${target.hand.map(c => c.id)} discard=${s.discard.map(c => c.id)}`)
}

// 佯疾：需要目标的牌交给玩家选择目标（不再自动取首个其他角色）
{
    const s = build(['xunshuang_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4412)
    const xs = s.generals[3]
    s.pendingResponseQueue = []
    s.turnSerial = 22
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.JUDGE
    xs.banjiTurn = undefined
    xs.banjiPhaseKey = undefined
    xs.banjiLossChangedPhase = undefined
    xs.hand = [card('bj-pick', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    maybeXunshuangBanjiPrep(s, xs)
    handleRespond(s, xs.playerId, { action: 'confirm' } as any)
    handleRespond(s, xs.playerId, { cardIds: ['bj-pick'] } as any)
    const targetAsk = findPending(s, 'xunshuang_zu_banji_target')
    const cands = ((pendingCtx(targetAsk).candidateIndices as number[]) ?? [])
    check('佯疾：使用需要目标的牌时询问目标而非自动指定',
        !!targetAsk && cands.length > 1, `queue=${s.pendingResponseQueue.map(p => pendingCtx(p).skillId)} cands=${cands}`)
    if (targetAsk && cands.length > 0) {
        handleRespond(s, xs.playerId, { targetIndex: cands[0] } as any)
        check('佯疾：选定目标后实际使用所选牌',
            !xs.hand.some(c => c.id === 'bj-pick')
            && s.log.some((l: any) => String(l.text ?? '').includes('【佯疾】使用')),
            `hand=${xs.hand.map(c => c.id)}`)
    }
}

finishChecks('族荀氏第二轮复核')