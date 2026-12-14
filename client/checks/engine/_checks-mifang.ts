/**
 * 糜芳（火厄 / 贪惰）检查：npm run check --workspace=client
 *
 * 火厄：结束阶段视为对至多四名其他角色使用【火攻】——逐个目标展示一张手牌；
 *   糜芳有同花色牌就必须弃一张造成 1 点火焰伤害并取消剩余目标，没有则当前目标观看糜芳手牌。
 *   展示的牌进入展示区由糜芳逐张分配；点数之和小于 13 时糜芳失去 1 点体力。
 * 贪惰：需要弃牌的弃牌阶段改为摸牌阶段（摸 2 张）。
 */
import { BasicCardName, CardSuit, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond } from '../../src/engine/game-actions'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { maybeMifangHuoeEnd, tryMifangTanduo } from '../../src/engine/game-actions/mifang-skills'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { runEndPhaseSkills } from '../../src/engine/turn-end-phase'
import { enterDiscardPhaseOrSkip } from '../../src/engine/turn-manager'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

console.log('[糜芳：火厄 / 贪惰]')

const spadeDodge = (id: string, value = 5) => card(id, BasicCardName.DODGE, CardSuit.SPADE, value)
const clubDodge = (id: string, value = 3) => card(id, BasicCardName.DODGE, CardSuit.CLUB, value)
const heartDodge = (id: string, value = 9) => card(id, BasicCardName.DODGE, CardSuit.HEART, value)

// ── ①：定义与入池
{
    const def = getGeneralById('mifang')
    check('糜芳：体力上限 3', def?.maxHp === 3, def?.maxHp)
    check('糜芳：蜀·男', def?.kingdom === 'shu' && def?.gender === 'male',
        { kingdom: def?.kingdom, gender: def?.gender })
    check('糜芳：登记了火厄与贪惰',
        !!def?.skills.some(s => s.id === 'mifang_huoe')
        && !!def?.skills.some(s => s.id === 'mifang_tanduo'),
        def?.skills.map(s => s.id))
    check('糜芳：已进乱斗池', BRAWL_POOL_IDS.includes('mifang'))
}

/** 糜芳在 3 号位（人类），敌方 0/1/2 号位（AI） */
function huoeMatch(ccCard: any, gjCard: any) {
    const s: any = build(['mifang', 'liubei', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const mf = s.generals[3]
    const cc = s.generals[0]
    const gj = s.generals[1]
    cc.hand = ccCard ? [ccCard] : []
    gj.hand = gjCard ? [gjCard] : []
    mf.hand = []
    for (const i of [2, 4, 5]) s.generals[i].hand = []
    s.turnSerial = 21
    return { s, mf, cc, gj }
}

/** 让火厄走完询问链时停在原地（resumeEndPhase 见到队列非空就返回） */
const hold = (s: any) => s.pendingResponseQueue.push({
    type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0, context: { skillId: '__hold' },
} as any)

// ── ②：没有可展示手牌的角色时不询问
{
    const { s, mf } = huoeMatch(null, null)
    check('火厄：其他角色都没有手牌时不询问', maybeMifangHuoeEnd(s, mf) === false)
    check('火厄：不询问时不挂标记', queue(s).length === 0, queue(s))
}

// ── ③：询问、候选、上限
{
    const { s, mf } = huoeMatch(spadeDodge('cc1'), clubDodge('gj1'))
    s.generals[2].hand = [heartDodge('zj1', 7)]
    s.generals[4].hand = [heartDodge('lb1', 4)]
    check('火厄：结束阶段可发动', maybeMifangHuoeEnd(s, mf) === true)
    const ask: any = findPending(s, 'mifang_huoe')
    check('火厄：询问选择目标', !!ask, queue(s))
    check('火厄：候选是其余有手牌的角色', JSON.stringify(ask?.context?.candidateIndices) === '[0,1,2,4]',
        ask?.context?.candidateIndices)
    check('火厄：候选不含自己', !ask?.context?.candidateIndices.includes(3))
    check('火厄：可多选且最多四人', ask?.context?.multi === true && ask?.context?.maxPicks === 4,
        { multi: ask?.context?.multi, maxPicks: ask?.context?.maxPicks })
    check('火厄：同一回合不重复询问', maybeMifangHuoeEnd(s, mf) === false)
}

// ── ④：放弃发动
{
    const { s, mf } = huoeMatch(spadeDodge('cc1'), null)
    maybeMifangHuoeEnd(s, mf)
    hold(s)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('火厄：放弃后队列只剩占位询问', queue(s).length === 1, queue(s))
    check('火厄：放弃后对方手牌不变', s.generals[0].hand.length === 1)
}

// ── ⑤：展示流程（糜芳无同花色 → 依次两个目标）
{
    const { s, mf, cc } = huoeMatch(spadeDodge('cc1', 5), clubDodge('gj1', 3))
    maybeMifangHuoeEnd(s, mf)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0, 1] } as any)
    const show1: any = findPending(s, 'mifang_huoe_show')
    check('火厄：先由第一个目标展示手牌', !!show1, queue(s))
    check('火厄：展示的候选是目标手牌', JSON.stringify(show1?.context?.candidateCardIds) === '["cc1"]',
        show1?.context?.candidateCardIds)
    check('火厄：展示询问指向 0 号位', show1?.targetGeneralIndex === 0)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['cc1'] } as any)
    check('火厄：展示的牌离开原主人手牌', cc.hand.length === 0, cc.hand.length)
    const show2: any = findPending(s, 'mifang_huoe_show')
    check('火厄：糜芳无同花色时继续下一个目标', !!show2 && show2.targetGeneralIndex === 1, queue(s))
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['gj1'] } as any)
    const give: any = findPending(s, 'mifang_huoe_give')
    check('火厄：展示完进入分配', !!give, queue(s))
    check('火厄：两张展示牌等待分配', (give?.context?.mifang_huoe_pool ?? []).length === 2,
        (give?.context?.mifang_huoe_pool ?? []).length)
}

// ── ⑥：糜芳有同花色牌 → 强制弃牌、造成 1 点火焰伤害、取消剩余目标
{
    const { s, mf, cc, gj } = huoeMatch(spadeDodge('cc1', 5), clubDodge('gj1', 3))
    mf.hand = [spadeDodge('mf_s', 8)]
    maybeMifangHuoeEnd(s, mf)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0, 1] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['cc1'] } as any)
    // 同花色的牌由糜芳自己点（不再由引擎代选）
    const huoePick: any = findPending(s, 'mifang_huoe_discard')
    check('火厄：同花色弃哪张由糜芳自选', !!huoePick, queue(s))
    if (huoePick) {
        s.pendingResponseQueue = [huoePick]
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['mf_s'] } as any)
    }
    check('火厄：同花色时弃置糜芳的牌', mf.hand.length === 0, mf.hand.length)
    check('火厄：弃置的牌进弃牌堆', s.discard.some((c: any) => c.id === 'mf_s'),
        s.discard.map((c: any) => c.id))
    check('火厄：造成 1 点火焰伤害', cc.hp === cc.maxHp - 1, { hp: cc.hp, maxHp: cc.maxHp })
    check('火厄：取消剩余目标（第二个目标不展示）', gj.hand.length === 1, gj.hand.length)
    check('火厄：取消后直接进入分配', !!findPending(s, 'mifang_huoe_give'), queue(s))
}

// ── ⑦：分配与点数结算
{
    const { s, mf } = huoeMatch(spadeDodge('cc1', 5), clubDodge('gj1', 3))
    maybeMifangHuoeEnd(s, mf)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0, 1] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['cc1'] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['gj1'] } as any)
    const give: any = findPending(s, 'mifang_huoe_give')
    check('火厄：分配候选是所有存活角色',
        (give?.context?.candidateIndices ?? []).length === 6, give?.context?.candidateIndices)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
    check('火厄：第一张收进糜芳手里', mf.hand.some((c: any) => c.id === 'cc1'),
        mf.hand.map((c: any) => c.id))
    check('火厄：剩下的一张继续分配', !!findPending(s, 'mifang_huoe_give'), queue(s))
    const hpBefore = mf.hp
    hold(s)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
    check('火厄：点数之和小于 13 失去 1 点体力', mf.hp === hpBefore - 1, { before: hpBefore, hp: mf.hp })
}

// ── ⑧：点数之和不小于 13 不失去体力
{
    const { s, mf } = huoeMatch(spadeDodge('cc1', 7), clubDodge('gj1', 8))
    maybeMifangHuoeEnd(s, mf)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0, 1] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['cc1'] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['gj1'] } as any)
    const hpBefore = mf.hp
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
    // 最后一张分完才会结算点数，此时让续接停在占位询问上
    hold(s)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
    check('火厄：点数之和达到 13 不失去体力', mf.hp === hpBefore, { before: hpBefore, hp: mf.hp })
    check('火厄：两张都收进糜芳手里', mf.hand.length === 2, mf.hand.length)
}

// ── ⑨：贪惰
{
    const s: any = build(['mifang', 'liubei', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const mf = s.generals[3]
    mf.hand = [spadeDodge('m1'), spadeDodge('m2'), spadeDodge('m3'), spadeDodge('m4')]
    const drew = [heartDodge('d1', 2), heartDodge('d2', 3)]
    let called = 0
    const ok = tryMifangTanduo(s, mf, 3, () => { called++; return drew })
    check('贪惰：需要弃牌时接手弃牌阶段', ok === true)
    check('贪惰：改为摸 2 张牌', called === 1 && mf.hand.length === 6, { called, hand: mf.hand.length })
    check('贪惰：摸到的牌进了手牌',
        mf.hand.some((c: any) => c.id === 'd1') && mf.hand.some((c: any) => c.id === 'd2'))
}
{
    const s: any = build(['mifang', 'liubei', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const mf = s.generals[3]
    mf.hand = [spadeDodge('n1')]
    let called = 0
    const ok = tryMifangTanduo(s, mf, 4, () => { called++; return [] })
    check('贪惰：不需要弃牌时不发动', ok === false && called === 0, { ok, called })
}
{
    const s: any = build(['mifang', 'liubei', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const lb = s.generals[4]
    lb.hand = [spadeDodge('l1'), spadeDodge('l2'), spadeDodge('l3'), spadeDodge('l4'), spadeDodge('l5')]
    let called = 0
    const ok = tryMifangTanduo(s, lb, 1, () => { called++; return [] })
    check('贪惰：其他角色不触发', ok === false && called === 0, { ok, called })
}

// ── ⑩：锁定技不产生额外询问
{
    const { s, mf } = huoeMatch(spadeDodge('cc1'), null)
    tryMifangTanduo(s, mf, 0, () => [])
    check('贪惰：不挂任何询问', queue(s).length === 0, queue(s))
}

// ── ⑪：挂在真实流程上（结束阶段钩子 / 弃牌阶段钩子）
{
    const { s, mf } = huoeMatch(spadeDodge('cc1'), clubDodge('gj1'))
    runEndPhaseSkills(s, mf)
    check('火厄：结束阶段流程会推到火厄询问', !!findPending(s, 'mifang_huoe'), queue(s))
}
{
    const s: any = build(['mifang', 'liubei', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const mf = s.generals[3]
    s.activeGeneralIndex = 3
    mf.hand = [spadeDodge('p1'), spadeDodge('p2'), spadeDodge('p3'), spadeDodge('p4'), spadeDodge('p5')]
    s.deck = [heartDodge('dk1', 2), heartDodge('dk2', 3), heartDodge('dk3', 4)]
    enterDiscardPhaseOrSkip(s, mf)
    check('贪惰：弃牌阶段改为摸两张', mf.hand.length === 7, mf.hand.length)
    check('贪惰：不再停在弃牌阶段', s.turnPhase !== TurnPhase.DISCARD, s.turnPhase)
}

{
    const def = getGeneralById('mifang')
    check('糜芳：贪惰是锁定技',
        def?.skills.find(s => s.id === 'mifang_tanduo')?.type === 'locked',
        def?.skills.find(s => s.id === 'mifang_tanduo')?.type)
    check('糜芳：火厄与贪惰共两个技能', def?.skills.length === 2, def?.skills.map(s => s.id))
}

finishChecks('糜芳·火厄/贪惰')
