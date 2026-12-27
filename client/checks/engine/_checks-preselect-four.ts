/**
 * 「可直接发起」第四批：问计（刘琦 / SP刘琦）、秘计（王异 / 界王异）、
 * 克己（SP吕蒙）、烈刃（界祝融）。
 *
 * 口径：能提前选中目标和/或手牌，点一次确认（选项即确认键）就结算，不再被引擎追问第二次。
 * - 问计（刘琦）：确认询问上带目标前置，确认时一并提交目标 → 直接进入目标交牌询问。
 * - 问计（SP刘琦）：点技能后直接选目标（属「首问即选目标」一族），确认 → 目标交牌询问。
 * - 秘计：确认询问上带目标 + 手牌前置（手牌可选 0~X 张）；确认时一并提交目标/预选手牌 →
 *   摸牌后直接交牌，不再弹 SKILL_MIJI_GIVE 的 target / cards 两步；只提交目标则只省掉选目标。
 * - 克己：弃牌阶段的选项就是确认键，先点好要弃的牌（手牌或装备）再点「改为摸牌阶段」→
 *   直接弃牌摸牌并结束回合，不再弹 lvmeng_sp_keji_pick。
 * - 烈刃：确认询问上带 1 张拼点牌前置，确认时一并提交 → 发起方直接落牌并轮到对方选拼点牌，
 *   不再弹发起方的 pindian_pick。
 */
import { BasicCardName, CardSuit, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, finishChecks } from '../harness'
import { handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { toClientView } from '../../src/engine/game-state'
import { pendingCtx } from '../../src/engine/pending-context'
import { runEndPhaseSkills } from '../../src/engine/turn-end-phase'
import { maybeLiuqiWenjiStart } from '../../src/engine/game-actions/liuqi-skills'
import { maybeLvmengSpKeji } from '../../src/engine/game-actions/sunquan-sp-skills'
import { PRESELECT_USE_TARGET_SKILL_IDS } from '../../src/engine/activation-preselect'

const viewCtx = (s: any) => pendingCtx(toClientView(s, HUMAN_PLAYER_ID).pendingResponse)

console.log('[问计（刘琦）]')
{
    const s = build(['liuqi', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 2611)
    const lq = s.generals[3]
    const target = s.generals[4]
    s.pendingResponseQueue = []
    s.turnSerial = 5
    s.actionPhaseSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    lq.hand = []
    target.hand = [card('lq-t', BasicCardName.DODGE, CardSuit.HEART, 2)]
    maybeLiuqiWenjiStart(s, lq)
    const ctx = viewCtx(s)
    check('问计（刘琦）：确认询问可提前选目标，候选为有牌的其他角色',
        ctx?.skillId === 'liuqi_wenji' && ctx?.targetSelectOnActivate === true
        && ctx?.minTargets === 1 && ctx?.maxTargets === 1
        && ((ctx?.targetCandidates as number[] | undefined) ?? []).includes(4)
        && !((ctx?.targetCandidates as number[] | undefined) ?? []).includes(3),
        { targets: ctx?.targetCandidates, min: ctx?.minTargets, max: ctx?.maxTargets })
    const r = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [4] } as never)
    check('问计（刘琦）：确认时一并提交目标即直接进入交牌询问（不再弹选目标）',
        !r && !s.pendingResponseQueue.some((p: any) => (p.context as any)?.skillId === 'liuqi_wenji_target')
        && s.pendingResponseQueue[0]?.type === ResponseType.SKILL_PICK_CARD
        && (s.pendingResponseQueue[0].context as any)?.skillId === 'liuqi_wenji_give'
        && s.pendingResponseQueue[0].targetGeneralIndex === 4,
        { err: r, queue: s.pendingResponseQueue.map((p: any) => `${p.type}/${(p.context as any)?.skillId ?? ''}`) })
}
{
    const s = build(['liuqi', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 2612)
    const lq = s.generals[3]
    s.pendingResponseQueue = []
    s.turnSerial = 5
    s.actionPhaseSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    lq.hand = []
    s.generals[4].hand = [card('lq-t2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    maybeLiuqiWenjiStart(s, lq)
    // 预选的自己不在候选内：保留原询问，回落成两段式
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [3] } as never)
    check('问计（刘琦）：预选目标不合法时回落为原来的选目标询问',
        s.pendingResponseQueue[0]?.type === ResponseType.SKILL_CHOOSE_TARGET
        && (s.pendingResponseQueue[0].context as any)?.skillId === 'liuqi_wenji_target',
        s.pendingResponseQueue.map((p: any) => `${p.type}/${(p.context as any)?.skillId ?? ''}`))
}

console.log('[问计（SP刘琦）]')
{
    check('SP刘琦问计：列入「首问即选目标」一族（点技能后直接提示选目标）',
        PRESELECT_USE_TARGET_SKILL_IDS.has('liuqi_sp_wenji'))
    const s = build(['liuqi_sp', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 2613)
    const lq = s.generals[3]
    const foe = s.generals[0]
    s.pendingResponseQueue = []
    s.turnSerial = 9
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    foe.hand = [card('sp-wj', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const r = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'liuqi_sp_wenji', targetIndices: [0] } as never)
    check('SP刘琦问计：点技能时先选好目标再确认，直接进入目标交牌询问',
        !r && !s.pendingResponseQueue.some((p: any) => (p.context as any)?.skillId === 'liuqi_sp_wenji_target')
        && s.pendingResponseQueue[0]?.type === ResponseType.SKILL_PICK_CARD
        && (s.pendingResponseQueue[0].context as any)?.skillId === 'liuqi_sp_wenji_give'
        && s.pendingResponseQueue[0].targetGeneralIndex === 0,
        { err: r, queue: s.pendingResponseQueue.map((p: any) => `${p.type}/${(p.context as any)?.skillId ?? ''}`) })
}

console.log('[秘计（王异）]')
{
    const s = build(['wangyi', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 2614)
    const wy = s.generals[3]
    const receiver = s.generals[4]
    s.pendingResponseQueue = []
    wy.hp = wy.maxHp - 1
    wy.hand = [
        card('mj-a', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('mj-b', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    for (let i = 0; i < 4; i++) s.deck.push(card(`mj-d${i}`, BasicCardName.DODGE, CardSuit.CLUB, i + 5))
    runEndPhaseSkills(s, wy)
    const ctx = viewCtx(s)
    check('秘计（王异）：确认询问可提前选交牌目标与手牌',
        ctx?.skillId === 'wangyi_miji' && ctx?.targetSelectOnActivate === true
        && ctx?.minTargets === 1 && ctx?.maxTargets === 1
        && ((ctx?.targetCandidates as number[] | undefined) ?? []).includes(4)
        && ctx?.cardSelectOnActivate === true && ctx?.minCards === 0 && ctx?.maxCards === 1
        && ((ctx?.candidateCardIds as string[] | undefined) ?? []).includes('mj-a'),
        { targets: ctx?.targetCandidates, minCards: ctx?.minCards, maxCards: ctx?.maxCards, cards: ctx?.candidateCardIds })
    const r = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [4], cardIds: ['mj-a'] } as never)
    check('秘计（王异）：确认时一并提交目标与手牌即直接交牌结算（不再弹二次询问）',
        !r && receiver.hand.some((c: any) => c.id === 'mj-a')
        && !wy.hand.some((c: any) => c.id === 'mj-a')
        && !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.SKILL_MIJI_GIVE),
        {
            err: r, hand: wy.hand.map((c: any) => c.id), to: receiver.hand.map((c: any) => c.id),
            queue: s.pendingResponseQueue.map((p: any) => p.type),
        })
    check('秘计（王异）：摸牌与交牌同步结算（手牌数 2-1+1=2）', wy.hand.length === 2, wy.hand.map((c: any) => c.id))
}
{
    // 只预选目标：摸牌后仍保留选牌询问，交牌对象已经选好
    const s = build(['wangyi', 'huatuo', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 2615)
    const wy = s.generals[3]
    s.pendingResponseQueue = []
    wy.hp = wy.maxHp - 1
    wy.hand = [card('mj2-a', BasicCardName.DODGE, CardSuit.HEART, 3)]
    for (let i = 0; i < 3; i++) s.deck.push(card(`mj2-d${i}`, BasicCardName.DODGE, CardSuit.CLUB, i + 5))
    runEndPhaseSkills(s, wy)
    const r = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [4] } as never)
    const head = s.pendingResponseQueue[0]
    check('秘计（王异）：只预选目标时直接进入选牌阶段，不再问交给谁',
        !r && head?.type === ResponseType.SKILL_MIJI_GIVE
        && (head.context as any)?.phase === 'cards'
        && (head.context as any)?.wangyi_miji_receiverIndex === 4,
        { err: r, queue: s.pendingResponseQueue.map((p: any) => `${p.type}/${(p.context as any)?.phase ?? ''}`) })
}

console.log('[克己（SP吕蒙）]')
{
    const s = build(['lvmeng_sp', 'caocao', 'guojia'], ['zhenji', 'simayi', 'xiahoudun'], 2616)
    const me = s.generals[3]
    s.pendingResponseQueue = []
    me.hand = [
        card('kj-1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('kj-2', BasicCardName.DODGE, CardSuit.HEART, 8),
        card('kj-3', BasicCardName.PEACH, CardSuit.DIAMOND, 9),
    ]
    s.attackUsedThisTurn = 0
    for (let i = 0; i < 3; i++) s.deck.push(card(`kj-d${i}`, BasicCardName.DODGE, CardSuit.CLUB, 4 + i))
    let finished = 0
    maybeLvmengSpKeji(s, me, () => { finished++ })
    const ctx = viewCtx(s)
    check('克己（SP吕蒙）：确认选项要求先点好要弃的牌',
        ctx?.skillId === 'lvmeng_sp_keji_use' && ctx?.cardSelectOnActivate === true
        && ctx?.minCards === 1 && ctx?.maxCards === 1
        && (ctx?.optionCardCounts as Record<string, number> | undefined)?.keji_yes === 1
        && ((ctx?.candidateCardIds as string[] | undefined) ?? []).includes('kj-2'),
        { optionCardCounts: ctx?.optionCardCounts, minCards: ctx?.minCards, cards: ctx?.candidateCardIds })
    const r = handleRespond(s, HUMAN_PLAYER_ID, { action: 'keji_yes', cardIds: ['kj-2'] } as never)
    check('克己（SP吕蒙）：点选项时一并提交牌即弃牌摸牌并结束回合（不再弹选牌）',
        !r && finished === 1 && !me.hand.some((c: any) => c.id === 'kj-2')
        && s.discard.some((c: any) => c.id === 'kj-2') && me.hand.length === 4
        && !s.pendingResponseQueue.some((p: any) => (p.context as any)?.skillId === 'lvmeng_sp_keji_pick'),
        {
            err: r, finished, hand: me.hand.map((c: any) => c.id),
            queue: s.pendingResponseQueue.map((p: any) => `${p.type}/${(p.context as any)?.skillId ?? ''}`),
        })
}

console.log('[烈刃（界祝融）]')
{
    const s: any = build(['zhurong_jie'], ['caocao', 'guojia', 'zhenji'], 2617)
    const zr = s.generals[3]
    const foe = s.generals[0]
    s.pendingResponseQueue = []
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    zr.hand = [
        card('lr-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('lr-hi', BasicCardName.DODGE, CardSuit.SPADE, 13),
        card('lr-low', BasicCardName.ATTACK, CardSuit.HEART, 2),
    ]
    foe.hand = [
        card('lr-foe-a', BasicCardName.DODGE, CardSuit.CLUB, 5),
        card('lr-foe-b', BasicCardName.ATTACK, CardSuit.HEART, 9),
    ]
    s.pindian = undefined
    const used = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'lr-slash', targetIndices: [0] } as never)
    const ctx = viewCtx(s)
    check('烈刃（界祝融）：确认询问可提前选 1 张拼点牌',
        !(used && 'error' in used) && ctx?.skillId === 'zhurong_lierend'
        && ctx?.cardSelectOnActivate === true && ctx?.minCards === 1 && ctx?.maxCards === 1
        && ((ctx?.candidateCardIds as string[] | undefined) ?? []).includes('lr-hi'),
        { err: used, min: ctx?.minCards, max: ctx?.maxCards, cards: ctx?.candidateCardIds })
    const r = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['lr-hi'] } as never)
    const head = s.pendingResponseQueue[0]
    check('烈刃（界祝融）：确认时一并提交拼点牌即由发起方落牌，直接轮到对方选牌',
        !r && s.pindian?.stage === 'opponent' && s.pindian?.sunqian_shuomeng_firstCard?.id === 'lr-hi'
        && head?.type === ResponseType.SKILL_PICK_CARD
        && (head.context as any)?.skillId === 'pindian_pick' && head.targetGeneralIndex === 0
        && !zr.hand.some((c: any) => c.id === 'lr-hi'),
        {
            err: r, stage: s.pindian?.stage, first: s.pindian?.sunqian_shuomeng_firstCard?.id,
            queue: s.pendingResponseQueue.map((p: any) => `${p.type}/${(p.context as any)?.skillId ?? ''}/${p.targetGeneralIndex}`),
        })
}

finishChecks('可直接发起第四批（问计 / 秘计 / 克己 / 烈刃）')