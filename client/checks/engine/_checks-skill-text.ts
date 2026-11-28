/**
 * 文本与实现一致性检查（2026-11-22 修复批次）。
 *
 * 覆盖：殿军 / 贵相 的额外出牌阶段（多刀）、恩怨①、骁果基本牌限制、
 * 拾昔的火攻与铁索连环、承启的借刀杀人与铁索连环、送丧授予展骥、素俭弃牌对象自选。
 * 全部使用固定随机种子，失败时退出码非 0。
 */
import {
    Faction, SeatRole, GamePhase, TurnPhase, CardSuit, CardCategory,
    BasicCardName, TrickCardName, TrickType, ResponseType,
} from 'sgsoffline-shared'
import { createGeneralInstance, getHandLimit } from '../../src/engine/game-state'
import { getGeneralById } from '../../src/engine/generals'
import { generalHasSkill } from '../../src/engine/skill-state'
import { pendingCtx } from '../../src/engine/pending-context'
import {
    handleUseCard, handleUseSkill, handleRespond, negateWindowTimeout, syncCardState, useShixiRecord,
} from '../../src/engine/game-actions'
import { createLocalMatch, HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import {
    handleEndTurn, beginActionPhase, continueEndPhase, startJudgePhase, finishJudgePhaseAndContinue, runTurnStart,
} from '../../src/engine/turn-manager'
import { maybeGuixiang } from '../../src/engine/turn-judge-phase'
import { check, finishChecks } from '../harness'

function card(id: string, name: any, suit: CardSuit, value: number,
    category = CardCategory.BASIC, extra: any = {}) {
    return { id, name, suit, value, category, ...extra } as any
}

function build(humanIds: string[], aiIds: string[], seed = 7) {
    const state = createLocalMatch(Faction.WARM, seed)
    state.phase = GamePhase.PLAYING
    state.turnPhase = TurnPhase.ACTION
    state.deck = []
    const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
    state.generals = [
        ...aiIds.map((id, i) => createGeneralInstance(getGeneralById(id)!, AI_PLAYER_ID, Faction.COOL, roles[i])),
        ...humanIds.map((id, i) => createGeneralInstance(getGeneralById(id)!, HUMAN_PLAYER_ID, Faction.WARM, roles[i])),
    ]
    state.activeGeneralIndex = aiIds.length
    state.activePlayerFaction = Faction.WARM
    state.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
    state.log = []
    return state
}

const queue = (state: any) =>
    state.pendingResponseQueue.map((p: any) => p.type + '/' + (pendingCtx(p).skillId ?? ''))
const findPending = (state: any, skillId: string) =>
    state.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === skillId)

console.log('[殿军：额外出牌阶段可以再出一刀]')
{
    const s = build(['zhangyi_jing', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3101)
    const zyj = s.generals[3]
    s.pendingResponseQueue = []
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    zyj.hand = [
        card('dj1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('dj2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ]
    s.generals[4].hand = []
    const first = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dj1', targetIndices: [4] } as any)
    check('殿军：出牌阶段第一刀可用', !first, first)
    check('殿军：出牌阶段计一刀', s.attackUsedThisTurn === 1, s.attackUsedThisTurn)
    handleRespond(s, HUMAN_PLAYER_ID, {} as any)
    handleEndTurn(s, HUMAN_PLAYER_ID)
    const kr = findPending(s, 'zhangyi_jing_kangrui')
    check('殿军：受伤询挂在回合结束时', !!kr && (s.turnPhase as TurnPhase) === TurnPhase.TURN_END,
        `${s.turnPhase}/${queue(s)}`)
    if (kr) handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    continueEndPhase(s)
    check('殿军：询问结算后进入额外出牌阶段',
        s.turnPhase === TurnPhase.ACTION && s.attackUsedThisTurn === 0,
        `${s.turnPhase}/${s.attackUsedThisTurn}`)
    const second = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dj2', targetIndices: [4] } as any)
    check('殿军：额外出牌阶段可以再出一刀',
        !(second && 'error' in second), second)
}

console.log('[贵相：第 3 个阶段（摸牌）改为出牌阶段]')
{
    const s = build(['wuxian_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3102)
    const wx = s.generals[3]
    s.pendingResponseQueue = []
    s.turnSerial = 2
    s.turnPhase = TurnPhase.TURN_START
    s.generals[4].hand = []
    wx.hand = []
    s.deck = [
        card('gxa1', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('gxa2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        card('gxa3', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('gxa4', BasicCardName.PEACH, CardSuit.SPADE, 5),
    ]
    check('贵相：手牌上限 3', getHandLimit(wx) === 3, getHandLimit(wx))
    // 真实回合：准备阶段先问【穆荫】，放弃后由准备阶段续接路径进入判定阶段
    runTurnStart(s)
    check('贵相：准备阶段记为第 1 个阶段', wx.guixiangPhases === 1, wx.guixiangPhases)
    const muyin = findPending(s, 'wuxian_zu_muyin_target')
    check('贵相：准备阶段询问【穆荫】', !!muyin, queue(s))
    if (muyin) {
        s.pendingResponseQueue = [muyin]
        handleRespond(s, HUMAN_PLAYER_ID, {} as any)
    }
    // 判定阶段是第 2 个阶段（不改写），摸牌阶段是第 3 个阶段 → 改写
    check('贵相：第 3 个阶段（摸牌）改为出牌阶段',
        (s.turnPhase as TurnPhase) === TurnPhase.ACTION && wx.guixiangPhases === 3 && wx.hand.length === 0,
        { phase: s.turnPhase, phases: wx.guixiangPhases, hand: wx.hand.length, queue: queue(s) })
    wx.hand = [card('gx1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const first = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'gx1', targetIndices: [4] } as any)
    check('贵相：额外出牌阶段第一刀可用', !first, first)
    check('贵相：额外出牌阶段计一刀', s.attackUsedThisTurn === 1, s.attackUsedThisTurn)
    handleRespond(s, HUMAN_PLAYER_ID, {} as any)
    s.generals[4].hand = []
    handleEndTurn(s, HUMAN_PLAYER_ID)
    check('贵相：额外出牌阶段结束后回到本回合正常的出牌阶段',
        (s.turnPhase as TurnPhase) === TurnPhase.ACTION && s.attackUsedThisTurn === 0 && wx.guixiangPhases === 4,
        { phase: s.turnPhase, attack: s.attackUsedThisTurn, phases: wx.guixiangPhases })
    wx.hand.push(card('gx2', BasicCardName.ATTACK, CardSuit.CLUB, 8))
    s.pendingResponseQueue = []
    const second = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'gx2', targetIndices: [4] } as any)
    check('贵相：正常的出牌阶段仍可再出一刀', !(second && 'error' in second), second)
    handleRespond(s, HUMAN_PLAYER_ID, {} as any)
    s.pendingResponseQueue = []
    handleEndTurn(s, HUMAN_PLAYER_ID)
    check('贵相：正常回合走完弃牌 / 结束阶段（第 5、6 个阶段）且只改写一次',
        wx.guixiangPhases === 6
        && s.log.filter((l: any) => l.text.includes('【贵相】')).length === 1,
        { phases: wx.guixiangPhases, logs: s.log.filter((l: any) => l.text.includes('【贵相】')).length })
}

console.log('[贵相：第 2 个阶段（判定）改为出牌阶段后继续摸牌]')
{
    const s = build(['wuxian_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3112)
    const wx = s.generals[3]
    s.pendingResponseQueue = []
    s.turnSerial = 6
    s.turnPhase = TurnPhase.TURN_START
    wx.hp = 2
    wx.hand = []
    s.deck = [
        card('gxb1', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('gxb2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        card('gxb3', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('gxb4', BasicCardName.PEACH, CardSuit.SPADE, 5),
    ]
    check('贵相：受伤后手牌上限 2', getHandLimit(wx) === 2, getHandLimit(wx))
    maybeGuixiang(s, wx, 'prep')
    check('贵相：准备阶段记为第 1 个阶段（未达 X）', wx.guixiangPhases === 1, wx.guixiangPhases)
    startJudgePhase(s)
    check('贵相：第 2 个阶段（判定）改为出牌阶段',
        (s.turnPhase as TurnPhase) === TurnPhase.ACTION && wx.guixiangPhases === 2,
        { phase: s.turnPhase, phases: wx.guixiangPhases, queue: queue(s) })
    handleEndTurn(s, HUMAN_PLAYER_ID)
    check('贵相：额外出牌阶段结束后继续摸牌阶段',
        wx.hand.length === 2 && wx.guixiangPhases === 4,
        { hand: wx.hand.length, phases: wx.guixiangPhases, phase: s.turnPhase })
    check('贵相：摸牌后进入本回合正常的出牌阶段',
        (s.turnPhase as TurnPhase) === TurnPhase.ACTION, `${s.turnPhase}/${queue(s)}`)
}

console.log('[贵相：被跳过的阶段按位置计数且不改写]')
{
    const s = build(['wuxian_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3113)
    const wx = s.generals[3]
    s.pendingResponseQueue = []
    s.turnSerial = 7
    s.turnPhase = TurnPhase.JUDGE
    maybeGuixiang(s, wx, 'prep')
    // 兵粮寸断判定生效：跳过摸牌阶段，摸牌阶段入口不会进入
    finishJudgePhaseAndContinue(s, wx, false, true)
    check('贵相：摸牌阶段被跳过时仍按位置计为第 3 个阶段',
        wx.guixiangPhases === 4 && (s.turnPhase as TurnPhase) === TurnPhase.ACTION,
        { phases: wx.guixiangPhases, phase: s.turnPhase, queue: queue(s) })
    check('贵相：被跳过的阶段不触发改写',
        s.log.filter((l: any) => l.text.includes('【贵相】')).length === 0,
        s.log.filter((l: any) => l.text.includes('【贵相】')).map((l: any) => l.text))
}

console.log('[贵相：出牌阶段入口重入不虚增序数]')
{
    const s = build(['wuxian_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3114)
    const wx = s.generals[3]
    s.pendingResponseQueue = []
    s.turnSerial = 8
    s.turnPhase = TurnPhase.JUDGE
    wx.handLimitDelta = 1
    check('贵相：手牌上限 4', getHandLimit(wx) === 4, getHandLimit(wx))
    maybeGuixiang(s, wx, 'prep')
    finishJudgePhaseAndContinue(s, wx, false, true)
    check('贵相：出牌阶段是第 4 个阶段，不改写',
        wx.guixiangPhases === 4 && (s.turnPhase as TurnPhase) === TurnPhase.ACTION
        && s.log.filter((l: any) => l.text.includes('【贵相】')).length === 0,
        { phases: wx.guixiangPhases, phase: s.turnPhase })
    // 善断 / 巧变 / 放权 等入口询问答完后会重入 beginActionPhase：序数不能虚增
    beginActionPhase(s, wx)
    check('贵相：出牌阶段入口重入后序数仍是 4', wx.guixiangPhases === 4, wx.guixiangPhases)
}

console.log('[贵相：第 6 个阶段（结束）改为出牌阶段并正常收尾]')
{
    const s = build(['wuxian_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3115)
    const wx = s.generals[3]
    s.pendingResponseQueue = []
    s.turnSerial = 9
    s.turnPhase = TurnPhase.ACTION
    wx.handLimitDelta = 3
    wx.hand = [card('gx6', BasicCardName.PEACH, CardSuit.HEART, 2)]
    check('贵相：手牌上限 6', getHandLimit(wx) === 6, getHandLimit(wx))
    handleEndTurn(s, HUMAN_PLAYER_ID)
    check('贵相：第 6 个阶段（结束）改为出牌阶段',
        (s.turnPhase as TurnPhase) === TurnPhase.ACTION && wx.guixiangPhases === 6 && s.attackUsedThisTurn === 0,
        { phase: s.turnPhase, phases: wx.guixiangPhases, queue: queue(s) })
    handleEndTurn(s, HUMAN_PLAYER_ID)
    check('贵相：结束阶段的额外出牌阶段结束后收尾，不再重开结束阶段',
        wx.guixiangResumePhase === undefined
        && s.log.filter((l: any) => l.text.includes('【贵相】')).length === 1,
        { resume: wx.guixiangResumePhase, phase: s.turnPhase, active: s.activeGeneralIndex })
}

console.log('[恩怨①：一次性获得至少两张牌]')
{
    const s = build(['fazheng', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3103)
    const fz = s.generals[3]
    const donor = s.generals[0]
    s.pendingResponseQueue = []
    s.turnSerial = 3
    donor.hand = [
        card('ey1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('ey2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    // 先建立手牌基线（首次调用只记录，不触发）
    syncCardState(s)
    for (const c of donor.hand.splice(0)) fz.hand.push(c)
    syncCardState(s)
    const ask = findPending(s, 'fazheng_enyuan_gain')
    check('恩怨①：获得两张牌后询问', !!ask, queue(s))
    if (ask) {
        s.deck = [card('ey-d', BasicCardName.PEACH, CardSuit.CLUB, 9)]
        const before = donor.hand.length
        s.pendingResponseQueue = [ask]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('恩怨①：令其摸一张牌', donor.hand.length === before + 1,
            `${before}→${donor.hand.length}`)
    }
    // 只获得一张：不触发
    const s2 = build(['fazheng', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3104)
    s2.pendingResponseQueue = []
    const fz2 = s2.generals[3]
    const donor2 = s2.generals[0]
    donor2.hand = [card('ey3', BasicCardName.PEACH, CardSuit.HEART, 3)]
    syncCardState(s2)
    const moved = donor2.hand.splice(0, 1)[0]
    fz2.hand.push(moved)
    syncCardState(s2)
    check('恩怨①：只获得一张牌不询问', !findPending(s2, 'fazheng_enyuan_gain'), queue(s2))
}

console.log('[骁果：张虎乐綝要求基本牌]')
{
    const s = build(['sunquan', 'huatuo', 'caocao'], ['zhanghulelin', 'guojia', 'zhenji'], 3105)
    const zhl = s.generals[0]
    zhl.hand = [
        card('xg1', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('xg2', TrickCardName.DISMANTLE, CardSuit.SPADE, 6, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    handleEndTurn(s, HUMAN_PLAYER_ID)
    const ask = findPending(s, 'yuejin_xiaoguo')
    check('骁果：结束阶段询问', !!ask, queue(s))
    const cands = ((ask && pendingCtx(ask).candidateCardIds) ?? []) as string[]
    check('骁果：候选只剩基本牌', cands.length === 1 && cands[0] === 'xg1', cands)
}

console.log('[拾昔：火攻 / 铁索连环 可再次视为使用]')
{
    const s = build(['luyusheng_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3106)
    const lys = s.generals[3]
    s.pendingResponseQueue = []
    s.turnSerial = 4
    lys.hand = [card('sx1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.generals[0].hand = [card('sx2', BasicCardName.DODGE, CardSuit.SPADE, 4)]
    lys.shixiRecords = [{ suit: 'heart', name: 'fire_attack' }]
    const fireRes = useShixiRecord(s, lys, 'heart', 0)
    check('拾昔：火攻可以视为使用', !(fireRes && 'error' in fireRes), fireRes)
    check('拾昔：火攻进入展示手牌询问',
        s.pendingResponseQueue.some((p: any) => p.type === ResponseType.FIRE_ATTACK_SHOW), queue(s))

    const s2 = build(['luyusheng_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3107)
    const lys2 = s2.generals[3]
    s2.pendingResponseQueue = []
    lys2.hand = [card('sx3', BasicCardName.PEACH, CardSuit.HEART, 3)]
    lys2.shixiRecords = [{ suit: 'heart', name: 'iron_chain' }]
    const chainRes = useShixiRecord(s2, lys2, 'heart', 1)
    check('拾昔：铁索连环可以视为使用', !(chainRes && 'error' in chainRes), chainRes)
    check('拾昔：铁索连环令目标横置', s2.generals[1].chained === true,
        s2.generals.map((g: any) => g.chained))
}

console.log('[承启：借刀杀人 / 铁索连环 可选]')
{
    const s = build(['zhongyao_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3108)
    const zy = s.generals[3]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    zy.hand = [
        card('cq1', TrickCardName.DUEL, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('cq2', TrickCardName.STEAL, CardSuit.CLUB, 4, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'zhongyao_zu_chengqi', cardIds: ['cq1', 'cq2'],
    } as any)
    check('承启：可以发动', !(res && 'error' in res), res)
    const ask = findPending(s, 'zhongyao_zu_chengqi')
    const actions = (((ask && pendingCtx(ask).options) ?? []) as { action: string }[]).map(o => o.action)
    check('承启：可选铁索连环', actions.includes(TrickCardName.IRON_CHAIN), actions)
    check('承启：可选借刀杀人', actions.includes(TrickCardName.BORROW_SWORD), actions)

    if (ask) {
        // 借刀杀人：先选持武器者，再选被要求出杀者
        s.generals[0].equip = {
            weapon: card('cqw', 'qinggang_sword' as any, CardSuit.SPADE, 6,
                CardCategory.EQUIPMENT, { equipSlot: 'weapon', attackRange: 2 }),
        }
        s.generals[4].hand = [card('cqh', BasicCardName.PEACH, CardSuit.HEART, 3)]
        s.pendingResponseQueue = [ask]
        handleRespond(s, HUMAN_PLAYER_ID, { action: TrickCardName.BORROW_SWORD } as any)
        const holderAsk = findPending(s, 'zhongyao_zu_chengqi_target')
        check('承启：借刀杀人先选持武器者',
            !!holderAsk && ((pendingCtx(holderAsk).candidateIndices as number[]) ?? []).includes(0),
            queue(s))
        if (holderAsk) {
            s.pendingResponseQueue = [holderAsk]
            handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
            const victimAsk = findPending(s, 'zhongyao_zu_chengqi_victim')
            check('承启：再选被要求出杀的角色', !!victimAsk, queue(s))
            if (victimAsk) {
                const victims = (pendingCtx(victimAsk).candidateIndices as number[]) ?? []
                s.pendingResponseQueue = [victimAsk]
                handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: victims[0] } as any)
                negateWindowTimeout(s)
                check('承启：借刀杀人进入响应',
                    s.pendingResponseQueue.some((p: any) =>
                        p.type === ResponseType.BORROW_SWORD_RESPONSE),
                    `${queue(s)}/${s.log.slice(-2).map((l: any) => l.text).join('|')}`)
            }
        }
    }
}

console.log('[送丧：展骥由送丧授予]')
{
    const s = build(['pangtong_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3109)
    const pt = s.generals[3]
    check('送丧：发动前没有展骥', !generalHasSkill(pt, 'pangtong_sp_zhanji'), pt.acquiredSkills)
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'pangtong_sp_songsang', skillName: '送丧' },
    }] as any
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('送丧：确认后写入展骥',
        (pt.acquiredSkills ?? []).filter(id => id === 'pangtong_sp_zhanji').length === 1, pt.acquiredSkills)
    check('送丧：确认后拥有展骥', generalHasSkill(pt, 'pangtong_sp_zhanji'),
        pt.acquiredSkills)
}

console.log('[素俭：弃牌对象由邓芝选]')
{
    const s = build(['dengzhi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3110)
    const dz = s.generals[3]
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.DISCARD
    s.turnSerial = 5
    dz.hand = [card('sj1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.generals[0].hand = [card('sj2', BasicCardName.ATTACK, CardSuit.SPADE, 4)]
    s.generals[1].hand = [card('sj3', BasicCardName.ATTACK, CardSuit.CLUB, 5)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: {
            skillId: 'dengzhi_sujian', skillName: '素俭',
            options: [
                { action: 'sujian_give', label: '分配给其他角色' },
                { action: 'sujian_discard', label: '弃置并令一名其他角色弃等量牌' },
            ],
            sujianEligibleIds: ['sj1'],
        },
    }] as any
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'sujian_discard', cardIds: ['sj1'] } as any)
    const pickAsk = findPending(s, 'dengzhi_sujian_target')
    check('素俭：弃置后询问弃哪名角色的牌', !!pickAsk, queue(s))
    if (pickAsk) {
        const cands = (pendingCtx(pickAsk).candidateIndices as number[]) ?? []
        check('素俭：候选为有手牌的其他角色（不含自己）',
            cands.length === 2 && !cands.includes(3), cands)
        s.pendingResponseQueue = [pickAsk]
        const before = s.generals[1].hand.length
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
        check('素俭：被选中角色弃等量张牌', s.generals[1].hand.length === before - 1,
            `${before}→${s.generals[1].hand.length}`)
    }
}

finishChecks('文本与实现一致性检查')
