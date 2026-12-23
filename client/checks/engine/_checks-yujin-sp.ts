/**
 * SP 于禁 · 厉行 / 贪生（第二十六批，2026-12-14）。
 *
 * 覆盖：定义与池成员；厉行①黑色基本/装备牌当【兵粮寸断】（无距离限制、可对自己、红牌与锦囊被拒）；
 * 厉行②目标判定区有同色牌时可取消此牌对其的效果（确认后不结算、放弃则照常）；
 * 贪生：有人跳过摸牌阶段后，于禁与其各摸一张。
 */
import { BasicCardName, CardCategory, CardSuit, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { notifyDrawPhaseSkipped } from '../../src/engine/turn-phase-flow'
import { runCardUseInterceptHooks } from '../../src/engine/game-actions/card-use-intercept'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { pendingCtx } from '../../src/engine/pending-context'

const slash = (id: string, suit: CardSuit = CardSuit.SPADE, value = 9) =>
    card(id, BasicCardName.ATTACK, suit, value)
const blackBasic = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.CLUB, 5)
const redBasic = (id: string) => card(id, BasicCardName.ATTACK, CardSuit.HEART, 5)

/** SP于禁在 generals[3]（human 侧第一个）；generals[0] 是敌方，generals[1] 是队友 */
const setup = (seed: number) => {
    const s = build(['yujin_sp', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'guojia'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 6
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    const yj = s.generals[3]
    const foe = s.generals[0]
    const mate = s.generals[1]
    return { s, yj, foe, mate }
}

// ── ①：定义与池成员 ────────────────────────────────────────
{
    const def = getGeneralById('yujin_sp')!
    check('SP于禁：体力上限4、势力魏', def?.maxHp === 4 && def?.kingdom === 'wei', `${def?.maxHp}/${def?.kingdom}`)
    check('SP于禁：两个技能', def?.skills.map(s => s.id).join(',') === 'yujin_sp_lixing,yujin_sp_tansheng',
        def?.skills.map(s => s.id))
    check('SP于禁在乱斗池', BRAWL_POOL_IDS.includes('yujin_sp'))
}

// ── ②：厉行① 黑色牌当兵粮寸断，无距离限制 ─────────────────
{
    const { s, yj, foe } = setup(9501)
    s.activeGeneralIndex = 3
    yj.hand = [blackBasic('lx-b1')]
    const r = handleUseSkill(s, yj.playerId, { skillId: 'yujin_sp_lixing', cardIds: ['lx-b1'], targetIndices: [0] } as any)
    check('厉行：距离 3 也能放兵粮寸断（文本无距离限制）', !r || !(r as any).error, r)
    check('厉行：目标判定区里出现兵粮寸断',
        foe.judgeZone.some(c => c.name === 'supply_shortage'), foe.judgeZone.map(c => c.name))
}

// ── ③：厉行① 可以对自己用 ─────────────────────────────────
{
    const { s, yj } = setup(9502)
    s.activeGeneralIndex = 3
    yj.hand = [blackBasic('lx-b2')]
    const r = handleUseSkill(s, yj.playerId, { skillId: 'yujin_sp_lixing', cardIds: ['lx-b2'], targetIndices: [3] } as any)
    check('厉行：可以对自己使用兵粮寸断', !r || !(r as any).error, r)
    check('厉行：自己的判定区里出现兵粮寸断',
        yj.judgeZone.some(c => c.name === 'supply_shortage'), yj.judgeZone.map(c => c.name))
}

// ── ④：厉行① 红牌 / 锦囊被拒 ──────────────────────────────
{
    const { s, yj, foe } = setup(9503)
    s.activeGeneralIndex = 3
    yj.hand = [redBasic('lx-r1'), card('lx-t1', 'duel', CardSuit.CLUB, 4, CardCategory.TRICK)]
    const red = handleUseSkill(s, yj.playerId, { skillId: 'yujin_sp_lixing', cardIds: ['lx-r1'], targetIndices: [0] } as any)
    check('厉行：红牌不能转（须黑色牌）', !!red && /须为黑色牌/.test(String(red.error)), red)
    const trick = handleUseSkill(s, yj.playerId, { skillId: 'yujin_sp_lixing', cardIds: ['lx-t1'], targetIndices: [0] } as any)
    check('厉行：锦囊牌不能转', !!trick && /基本牌或装备牌/.test(String(trick.error)), trick)
    check('厉行：两次失败都没动目标判定区', foe.judgeZone.length === 0, foe.judgeZone.length)
}

// ── ⑤：厉行② 目标判定区有同色牌 → 可取消此牌对其的效果 ─────
{
    const { s, foe, mate } = setup(9504)
    // 曹操用红色【杀】杀甄姬，甄姬判定区里有一张红牌
    foe.hand = [slash('lx-slash-h', CardSuit.HEART, 9)]
    mate.judgeZone = [{ ...card('lx-jz-h', 'overindulgence', CardSuit.HEART, 3, CardCategory.TRICK) }]
    handleUseCard(s, foe.playerId, { cardId: 'lx-slash-h', targetIndices: [1] } as any)
    const ask = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'yujin_sp_lixing')
    check('厉行②：同色判定区会询问于禁是否取消', !!ask, queue(s))
    check('厉行②：询问里带上被取消的目标下标', !!ask && (pendingCtx(ask).yujin_sp_lixing_voidIndices ?? []).includes(1),
        ask && pendingCtx(ask).yujin_sp_lixing_voidIndices)
    handleRespond(s, s.generals[3].playerId, { action: 'confirm' } as any)
    check('厉行②：取消后不再排【闪】询问',
        !s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE), queue(s))
    check('厉行②：取消后这张【杀】进了弃牌堆',
        s.discard.some(c => c.id === 'lx-slash-h'), s.discard.map(c => c.id))
}

// ── ⑥：厉行② 异色判定区不询问 ─────────────────────────────
{
    const { s, foe, mate } = setup(9505)
    foe.hand = [slash('lx-slash-s', CardSuit.SPADE, 8)]
    mate.judgeZone = [{ ...card('lx-jz-h2', 'overindulgence', CardSuit.HEART, 3, CardCategory.TRICK) }]
    handleUseCard(s, foe.playerId, { cardId: 'lx-slash-s', targetIndices: [1] } as any)
    const ask = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'yujin_sp_lixing')
    check('厉行②：异色判定区不询问', !ask, queue(s))
}

// ── ⑦：厉行② 放弃则照常结算 ───────────────────────────────
{
    const { s, foe, mate } = setup(9506)
    foe.hand = [slash('lx-slash-h2', CardSuit.HEART, 7)]
    mate.judgeZone = [{ ...card('lx-jz-h3', 'overindulgence', CardSuit.HEART, 4, CardCategory.TRICK) }]
    handleUseCard(s, foe.playerId, { cardId: 'lx-slash-h2', targetIndices: [1] } as any)
    check('厉行②：先问于禁', !!findPending(s, 'yujin_sp_lixing'), queue(s))
    handleRespond(s, s.generals[3].playerId, { action: 'decline' } as any)
    check('厉行②：放弃后照常排【闪】询问',
        s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE), queue(s))
    check('厉行②：放弃时不写「取消」日志', !s.log.some(l => String((l as any).text ?? l).includes('【厉行】取消【')),
        s.log.map(l => (l as any).text).slice(-3))
}

// ── ⑧：贪生 —— 有人跳过摸牌阶段，于禁与其各摸一张 ───────────
{
    const { s, yj, foe } = setup(9507)
    s.deck = [
        card('ts-d1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('ts-d2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    const before = yj.hand.length
    const foeBefore = foe.hand.length
    notifyDrawPhaseSkipped(s, foe)
    const ask = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'yujin_sp_tansheng')
    check('贪生：有人跳过摸牌阶段时询问', !!ask, queue(s))
    handleRespond(s, yj.playerId, { action: 'confirm' } as any)
    check('贪生：于禁摸了一张', yj.hand.length === before + 1, `${before}→${yj.hand.length}`)
    check('贪生：跳过摸牌的角色也摸了一张', foe.hand.length === foeBefore + 1, `${foeBefore}→${foe.hand.length}`)
}

// ── ⑨：贪生 —— 放弃则谁都不摸 ─────────────────────────────
{
    const { s, yj, foe } = setup(9508)
    s.deck = [card('ts2-d1', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    const before = yj.hand.length
    const foeBefore = foe.hand.length
    notifyDrawPhaseSkipped(s, foe)
    handleRespond(s, yj.playerId, { action: 'decline' } as any)
    check('贪生：放弃时不摸牌', yj.hand.length === before && foe.hand.length === foeBefore,
        `${yj.hand.length}/${foe.hand.length}`)
}

// ── ⑩：同一张牌不会重复询问（否则 AI 重试同一动作时整局空转） ──
{
    const { s, foe, mate } = setup(9509)
    const c = slash('lx-loop-c', CardSuit.HEART, 4)
    foe.hand = [c]
    mate.judgeZone = [{ ...card('lx-jz-loop', 'overindulgence', CardSuit.HEART, 2, CardCategory.TRICK) }]
    const first = runCardUseInterceptHooks(s, foe, c, 0, [mate])
    check('厉行②：第一次用牌会接管', first === true, first)
    const second = runCardUseInterceptHooks(s, foe, c, 0, [mate])
    check('厉行②：同一张牌同一组目标第二次不再接管', second === false, second)
    const otherResume = runCardUseInterceptHooks(s, foe, c, 0, [mate], { __otherResume: true })
    check('厉行②：别的技能续跑时不重复接管', otherResume === false, otherResume)
    const notInHand = runCardUseInterceptHooks(s, foe, c, -1, [mate])
    check('厉行②：不是手牌时不接管', notInHand === false, notInHand)
}

finishChecks('SP于禁·厉行/贪生')