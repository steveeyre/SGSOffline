/**
 * 乱斗池第三十九批（2026-12-17）：乐綝 / 张虎。
 * 覆盖定义与乱斗池成员，破锐（结束阶段、X 上限、X+1 张杀、交牌）、共护（失去基本牌/伤害点数、最终增益）、
 * 摧坚（收取闪与防具/回给等量/同援①摸牌/同援②删描述/阶段限一次）与同援（红牌记录与最终增益）。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipSlot, ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { processAutoExecutePending, syncCardState } from '../../src/engine/game-actions/skill-core'
import { dealDamage } from '../../src/engine/game-actions/damage'
import { markPlayedBasic } from '../../src/engine/game-actions/respond-tail'
import {
    maybeLechenEmpowerExtraTrick, maybeLechenPoruiEnd,
} from '../../src/engine/game-actions/lechen-zhanghu-skills'
import { lechenGonghuEmpowered, zhanghuTongyuanEmpowered } from '../../src/engine/game-actions/lechen-zhanghu-state'
import { slashMaxTargets } from '../../src/engine/game-actions/card-play'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

function basic(id: string, name: any = BasicCardName.DODGE, suit: CardSuit = CardSuit.HEART): any {
    return card(id, name, suit, 2, CardCategory.BASIC)
}

function armorCard(id: string, suit: CardSuit = CardSuit.SPADE): any {
    return card(id, 'baguazhen', suit, 2, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
}

function redSlash(id: string): any {
    return card(id, BasicCardName.ATTACK, CardSuit.HEART, 7, CardCategory.BASIC)
}

function redDismantle(id: string): any {
    return card(id, TrickCardName.DISMANTLE, CardSuit.HEART, 3, CardCategory.TRICK, { trickType: 'instant' })
}

/** 用目标手里的【闪】响应当前杀，其余响应放弃（用于避免虚拟杀造成伤害触发共护②） */
function playDodgesFromHand(state: any): void {
    for (let guard = 0; guard < 40 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            const dodge = g?.hand?.find((c: any) => String(c.name) === String(BasicCardName.DODGE))
            if (dodge) {
                handleRespond(state, g.playerId, { cardId: dodge.id } as any)
                continue
            }
        }
        if (p.type === ResponseType.NEGATE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? AI_PLAYER_ID, { action: 'decline' } as any)
            continue
        }
        break
    }
}

/** 把当前队列里的闪/无懈等响应询问全部放弃，直到遇到技能询问或队列清空 */
function declineResponses(state: any): void {
    for (let guard = 0; guard < 40 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE || p.type === ResponseType.NEGATE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? AI_PLAYER_ID, { action: 'decline' } as any)
            continue
        }
        break
    }
}

// ── 定义与池成员 ───────────────────────────────────────────────────
{
    const lechen = getGeneralById('lechen')
    check('乐綝：定义（4 体力 · 魏 · 男）',
        lechen?.name === '乐綝' && lechen.maxHp === 4 && lechen.kingdom === 'wei' && lechen.gender === 'male',
        { name: lechen?.name, hp: lechen?.maxHp, kingdom: lechen?.kingdom })
    check('乐綝：技能 id 与顺序',
        lechen?.skills.map(s => s.id).join(',') === 'lechen_porui,lechen_gonghu',
        lechen?.skills.map(s => s.id))
    check('乐綝：已在乱斗池', BRAWL_POOL_IDS.includes('lechen'))
    check('共护：技能 id lechen_gonghu 已注册',
        !!lechen?.skills.some(s => s.id === 'lechen_gonghu' && s.name === '共护'),
        lechen?.skills.map(s => `${s.id}:${s.name}`))

    const zhanghu = getGeneralById('zhanghu')
    check('张虎：定义（4 体力 · 魏 · 男）',
        zhanghu?.name === '张虎' && zhanghu.maxHp === 4 && zhanghu.kingdom === 'wei' && zhanghu.gender === 'male',
        { name: zhanghu?.name, hp: zhanghu?.maxHp, kingdom: zhanghu?.kingdom })
    check('张虎：技能 id 与顺序',
        zhanghu?.skills.map(s => s.id).join(',') === 'zhanghu_cuijian,zhanghu_tongyuan',
        zhanghu?.skills.map(s => s.id))
    check('张虎：已在乱斗池', BRAWL_POOL_IDS.includes('zhanghu'))
}

// ── 破锐：其他角色的结束阶段、目标排除自己与结束角色 ────────────────
{
    const s = build(['lechen', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 391)
    s.turnSerial = 0
    const lc = s.generals[3]
    s.activeGeneralIndex = 0
    lc.hand = [basic('lp-cost', BasicCardName.DODGE, CardSuit.HEART), basic('lp-give1'), basic('lp-give2')] as never
    const ended = s.generals[0]
    const target = s.generals[1]
    const other = s.generals[2]
    target.hand = [
        basic('td1', BasicCardName.DODGE, CardSuit.HEART), basic('td2', BasicCardName.DODGE, CardSuit.DIAMOND),
        basic('td3', BasicCardName.DODGE, CardSuit.CLUB),
    ] as never
    ended.cardLossTurn = 0; ended.cardLossCount = 3   // 结束角色本身不进入候选
    target.cardLossTurn = 0; target.cardLossCount = 2 // 合法目标
    other.cardLossTurn = 0; other.cardLossCount = 0
    maybeLechenPoruiEnd(s, ended)
    const ask = findPending(s, 'lechen_porui')
    const cands = ((ask?.context as any)?.lechen_porui_candidates ?? []) as number[]
    check('破锐：其他角色结束阶段询问且仅列出失去过牌的第三名角色',
        !!ask && cands.join(',') === '1',
        { asks: s.pendingResponseQueue.length, cands })
    check('破锐：其他角色结束阶段先确认再选弃牌',
        !!ask && !findPending(s, 'lechen_empower_extra'))

    handleRespond(s, HUMAN_PLAYER_ID, { action: 'activate' } as any)
    const cost = findPending(s, 'lechen_porui_cost')
    check('破锐：发动后进入弃置一张牌的选牌', !!cost, s.pendingResponseQueue.map((p: any) => p.type))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['lp-cost'], cardId: 'lp-cost' } as any)
    const pick = findPending(s, 'lechen_porui_target')
    check('破锐：弃牌后进入选择失去过牌的另一名角色', !!pick, s.pendingResponseQueue.map((p: any) => p.type))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    playDodgesFromHand(s)
    check('破锐：X=2 时视为使用 3 张【杀】', target.hp === 4 && target.hand.length === 0, { hp: target.hp, hand: target.hand.length })
    const give = findPending(s, 'lechen_porui_give')
    const giveIds = (lc.hand.map(c => c.id))
    check('破锐：全部【杀】结算后进入交给其 X 张手牌的选牌',
        !!give && lc.hand.length === 2,
        { pending: s.pendingResponseQueue.map((p: any) => p.type), hand: lc.hand.map(c => c.name) })
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: giveIds, cardId: giveIds[0] } as any)
    check('破锐：交给其 2 张手牌后目标获得对应牌',
        lc.hand.length === 0 && target.hand.length === 2,
        { lc: lc.hand.length, target: target.hand.length })
}

// ── 破锐：X 至多为 5 ───────────────────────────────────────────────
{
    const s = build(['lechen', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 392)
    s.turnSerial = 0
    const lc = s.generals[3]
    s.activeGeneralIndex = 0
    lc.hand = [basic('lp-cost'), basic('g1'), basic('g2'), basic('g3'), basic('g4'), basic('g5'),
        card('g6', BasicCardName.ATTACK, CardSuit.SPADE, 7), card('g7', BasicCardName.ATTACK, CardSuit.CLUB, 7)] as never
    const ended = s.generals[0]
    const target = s.generals[1]
    target.maxHp = 10; target.hp = 10
    target.hand = [] as never
    target.cardLossTurn = 0; target.cardLossCount = 7
    maybeLechenPoruiEnd(s, ended)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'activate' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['lp-cost'], cardId: 'lp-cost' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
    declineResponses(s)
    check('破锐：X 至多为 5，视为使用 6 张【杀】',
        target.hp === 4 && !findPending(s, 'lechen_porui_give')
            && (s.log ?? []).some((l: any) => String(l?.text ?? l).includes('已删去交牌描述')),
        { hp: target.hp, pending: s.pendingResponseQueue.map((p: any) => p.type), log: (s.log ?? []).slice(-5).map((l: any) => l?.text) })
}

// ── 共护①：回合外一回合内失去第二张基本牌 ─────────────────────────
{
    const s = build(['lechen', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 393)
    const lc = s.generals[3]
    s.activeGeneralIndex = 0
    lc.hand = [
        basic('lb1', BasicCardName.DODGE), basic('lb2', BasicCardName.ATTACK, CardSuit.SPADE),
        card('lb3', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ] as never
    syncCardState(s)
    lc.hand.pop() // 失去基本牌 1 张
    syncCardState(s)
    const oneLost = lc.lechenGonghuBasicDone === true
    lc.hand.shift() // 失去第二张基本牌
    syncCardState(s)
    check('共护：回合外一回合内失去第二张基本牌后“破锐”改为每轮限两次',
        !oneLost && lc.lechenGonghuBasicDone === true,
        { oneLost, done: lc.lechenGonghuBasicDone, log: (s.log ?? []).slice(-4).map((l: any) => l?.text) })
    check('共护：失去基本牌计数只记录回合外',
        (() => {
            const s2 = build(['lechen', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 394)
            const lc2 = s2.generals[3]
            s2.activeGeneralIndex = 3 // 自己的回合
            lc2.hand = [basic('own1'), basic('own2')] as never
            syncCardState(s2)
            lc2.hand = [] as never
            syncCardState(s2)
            return lc2.lechenGonghuBasicDone !== true
        })())
}

// ── 共护②：回合外一回合内造成或受到第 2 点伤害 ─────────────────────
{
    const s = build(['lechen', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 395)
    const lc = s.generals[3]
    s.activeGeneralIndex = 0
    const attacker = s.generals[0]
    dealDamage(s, null, lc, 1)
    const after1 = lc.lechenGonghuDamageDone === true
    dealDamage(s, null, lc, 1)
    check('共护：回合外受到第 2 点伤害后删去“破锐”交牌描述',
        !after1 && lc.lechenGonghuDamageDone === true,
        { after1, done: lc.lechenGonghuDamageDone, log: (s.log ?? []).slice(-5).map((l: any) => l?.text) })
    check('共护：造成伤害也计入同一累计口径',
        (() => {
            const s2 = build(['lechen', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 396)
            const lc2 = s2.generals[3]
            s2.activeGeneralIndex = 0
            dealDamage(s2, lc2, s2.generals[1], 2)
            return lc2.lechenGonghuDamageDone === true
        })())
    check('共护：回合内伤害不触发',
        (() => {
            const s3 = build(['lechen', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 397)
            const lc3 = s3.generals[3]
            s3.activeGeneralIndex = 3
            dealDamage(s3, attacker, lc3, 2)
            return lc3.lechenGonghuDamageDone !== true
        })())
}

// ── 共护最终增益：红基本不可被响应、红普通锦囊可额外指定目标 ────────
{
    const s = build(['lechen', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 398)
    const lc = s.generals[3]
    s.activeGeneralIndex = 3
    lc.lechenGonghuBasicDone = true
    lc.lechenGonghuDamageDone = true
    const rs = redSlash('lc-red-slash')
    lc.hand = [rs] as never
    check('共护：双效果均触发判定', lechenGonghuEmpowered(lc) === true)
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'lc-red-slash', targetIndices: [2] } as any)
    const inDiscard = s.discard.find(c => c.id === 'lc-red-slash') as any
    check('共护：红色基本牌不能被响应',
        (!res || !('error' in (res as any)))
            && inDiscard?.unavoidable === true
            && (s.log ?? []).some((l: any) => String(l?.text ?? l).includes('【共护】此红色基本牌不能被响应')),
        { res, unavoidable: inDiscard?.unavoidable, log: (s.log ?? []).slice(-4).map((l: any) => l?.text) })
}
{
    const s = build(['lechen', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 399)
    const lc = s.generals[3]
    s.activeGeneralIndex = 3
    lc.lechenGonghuBasicDone = true
    lc.lechenGonghuDamageDone = true
    const trick = redDismantle('lc-red-trick')
    lc.hand = [trick, card('lc-dummy', BasicCardName.ATTACK, CardSuit.SPADE, 9)] as never
    s.generals[0].hand = [basic('t0-card')] as never
    s.generals[1].hand = [basic('t1-card')] as never
    let asked = false
    let cands: number[] = []
    try {
        asked = maybeLechenEmpowerExtraTrick(s, lc, trick, [s.generals[0]]) 
        cands = ((findPending(s, 'lechen_empower_extra')?.context as any)?.candidateIndices ?? []) as number[]
        if (asked) {
            handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
            processAutoExecutePending(s)
        }
    } catch (e) {
        asked = false
    }
    check('共护：红色普通锦囊可额外指定一个目标（候选排除自己与原目标）',
        asked && cands.includes(1) && !cands.includes(3) && !cands.includes(0),
        { asked, cands })
}

// ── 张虎 · 摧坚：收取所有【闪】与防具牌，再回给等量手牌 ──────────────
{
    const s = build(['zhanghu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 3910)
    const zh = s.generals[3]
    const target = s.generals[0]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    zh.hand = [basic('zh1', BasicCardName.ATTACK, CardSuit.SPADE), basic('zh2', BasicCardName.DODGE)] as never
    target.hand = [basic('zdodge', BasicCardName.DODGE), armorCard('zarmor-hand'),
        card('znormal', BasicCardName.ATTACK, CardSuit.CLUB, 8)] as never
    target.equip = { armor: armorCard('zarmor-equip') } as any
    const useRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhanghu_cuijian' } as any)
    const pick = findPending(s, 'zhanghu_cuijian_target')
    check('摧坚：出牌阶段限一次，可选择一名有手牌的角色',
        (!useRes || !('error' in (useRes as any))) && !!pick,
        { useRes, queue: s.pendingResponseQueue.map((p: any) => p.type) })
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('摧坚：其将所有【闪】和防具牌交给你',
        zh.hand.length === 5 && target.hand.length === 1
            && zh.hand.some(c => c.id === 'zdodge') && zh.hand.some(c => c.id === 'zarmor-hand')
            && zh.hand.some(c => c.id === 'zarmor-equip'),
        { zh: zh.hand.map(c => c.id), target: target.hand.map(c => c.id) })
    const give = findPending(s, 'zhanghu_cuijian_give')
    const giveIds = zh.hand.slice(0, 3).map(c => c.id)
    check('摧坚：然后交给其等量的牌', !!give && giveIds.length === 3)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: giveIds, cardId: giveIds[0] } as any)
    check('摧坚：回给 3 张后双方手牌数回到等量',
        target.hand.length === 4 && zh.hand.length === 2,
        { target: target.hand.length, zh: zh.hand.length })
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhanghu_cuijian' } as any)
    check('摧坚：本出牌阶段再次发动被拒绝',
        !!again && 'error' in (again as any) && !findPending(s, 'zhanghu_cuijian_target'),
        again)
}

// ── 摧坚 + 同援①：目标无【闪】时摸两张牌 ────────────────────────────
{
    const s = build(['zhanghu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 3911)
    const zh = s.generals[3]
    s.activeGeneralIndex = 3
    zh.zhanghuTongyuanTrickDone = true
    zh.hand = [] as never
    s.generals[0].hand = [basic('no-dodge', BasicCardName.DODGE)]
    s.generals[0].hand = [card('no-dodge-attack', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as never
    s.deck = [basic('top1', BasicCardName.DODGE), basic('top2', BasicCardName.DODGE)] as never
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhanghu_cuijian' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('同援：①触发后【摧坚】对没有【闪】的目标摸两张牌',
        zh.hand.length === 2, zh.hand.map(c => c.id))
}

// ── 摧坚 + 同援②：删去回给等量牌的描述 ─────────────────────────────
{
    const s = build(['zhanghu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 3912)
    const zh = s.generals[3]
    const target = s.generals[0]
    s.activeGeneralIndex = 3
    zh.zhanghuTongyuanBasicDone = true
    zh.hand = [basic('zh-keep', BasicCardName.ATTACK, CardSuit.SPADE)] as never
    target.hand = [basic('zd2', BasicCardName.DODGE), armorCard('za2')] as never
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhanghu_cuijian' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('同援：②触发后【摧坚】不再回给等量牌',
        !findPending(s, 'zhanghu_cuijian_give') && zh.hand.length === 3 && target.hand.length === 0,
        { queue: s.pendingResponseQueue.map((p: any) => p.type), zh: zh.hand.length, target: target.hand.length })
}

// ── 同援：红锦囊 / 红基本牌记录与最终增益 ───────────────────────────
{
    const s = build(['zhanghu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 3913)
    const zh = s.generals[3]
    s.activeGeneralIndex = 3
    const rt = redDismantle('zh-red-trick')
    zh.hand = [rt] as never
    s.generals[0].hand = [basic('zh-target-card')] as never
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zh-red-trick', targetIndices: [0] } as any)
    declineResponses(s)
    check('同援：①使用红色锦囊牌后“摧坚”增加描述',
        zh.zhanghuTongyuanTrickDone === true,
        { trick: zh.zhanghuTongyuanTrickDone, log: (s.log ?? []).slice(-4).map((l: any) => l?.text) })
    const rb = redSlash('zh-red-basic')
    const sB = build(['zhanghu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 3914)
    const zhB = sB.generals[3]
    sB.activeGeneralIndex = 3
    zhB.zhanghuTongyuanTrickDone = true
    zhB.hand = [rb] as never
    const rbRes = handleUseCard(sB, HUMAN_PLAYER_ID, { cardId: 'zh-red-basic', targetIndices: [2] } as any)
    declineResponses(sB)
    check('同援：使用红色基本牌后删去摧坚交牌描述',
        zhB.zhanghuTongyuanBasicDone === true && zhanghuTongyuanEmpowered(zhB) === true,
        { res: rbRes, basic: zhB.zhanghuTongyuanBasicDone, log: (sB.log ?? []).slice(-5).map((l: any) => l?.text) })
    check('同援：打出红色基本牌也计入（独立状态）',
        (() => {
            const s2 = build(['zhanghu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 3915)
            const zh2 = s2.generals[3]
            markPlayedBasic(zh2, card('played-red', BasicCardName.DODGE, CardSuit.DIAMOND, 2))
            return zh2.zhanghuTongyuanBasicDone === true
        })())
    // 最终增益：红普通锦囊不能被响应；红基本牌可额外指定一个目标
    const sF = build(['zhanghu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 3916)
    const zhF = sF.generals[3]
    sF.activeGeneralIndex = 3
    zhF.zhanghuTongyuanTrickDone = true
    zhF.zhanghuTongyuanBasicDone = true
    const rt2 = redDismantle('zh-red-trick2')
    zhF.hand = [rt2] as never
    sF.generals[0].hand = [basic('zh-target-card2')] as never
    const rt2Res = handleUseCard(sF, HUMAN_PLAYER_ID, { cardId: 'zh-red-trick2', targetIndices: [0] } as any)
    const trickCard = sF.discard.find(c => c.id === 'zh-red-trick2') as any
    check('同援：红色普通锦囊牌不能被响应',
        (!rt2Res || !('error' in (rt2Res as any)))
            && trickCard?.unavoidable === true
            && (sF.log ?? []).some((l: any) => String(l?.text ?? l).includes('【同援】此红色普通锦囊不能被响应')),
        { res: rt2Res, unavoidable: trickCard?.unavoidable, log: (sF.log ?? []).slice(-5).map((l: any) => l?.text) })
    declineResponses(sF)
    const maxT = slashMaxTargets(sF, zhF, redSlash('zh-max-target'))
    check('同援：红色基本牌可以额外指定一个目标', maxT === 2, maxT)
}

finishChecks('第三十九批 2 将（乐綝 / 张虎）')