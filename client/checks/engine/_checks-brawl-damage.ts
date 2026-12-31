
import { dealDamage, handleRespond, handleUseCard, handleUseSkill, negateWindowTimeout, chainGeneral, discardRandomHandCardOf, processAutoExecutePending, syncCardState } from '../../src/engine/game-actions'
import { CardSuit, TurnPhase, BasicCardName, ResponseType, CardCategory, EquipSlot, TrickCardName, Card, TrickType, EquipmentCardName } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById, getGeneralName } from '../../src/engine/generals'
import { extraJudgeSuit, noteJudgeFinishedHooks } from '../../src/engine/game-actions/judge-extra-hooks'
import { maybeWeiguanZhongyun } from '../../src/engine/game-actions/zu-zhuge-misc-skills'
import { chizhangBlocksCard } from '../../src/engine/game-actions/legal-gates'
import { runCardUsedHooks } from '../../src/engine/game-actions/card-used-hooks'
import { maybeLutanKuquStart, maybeXunshuangBanjiPrep, maybeXunshuangQingliAll, maybeXunshuangBanjiPhaseEnd } from '../../src/engine/game-actions/zu-xun-lu-skills'
import { maybeYangciQieyiStart, maybeYangciJiandzhiEnd, maybeYangbiaoJiannanStart } from '../../src/engine/game-actions/wang-yang-zu-skills'
import { findJudgeIntervenor, judgeInterveneSkillName } from '../../src/engine/turn-judge-phase'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { drawForGeneral, loseHp } from '../../src/engine/game-actions/damage'
import { runDyingEntryHooks } from '../../src/engine/game-actions/dying-hooks'
import { advanceQiaomengRemaining, chizhenAllows, maybeLvdaiQinguo, resolveLvdaiQinguo, resolveZhugeshanJunsheng } from '../../src/engine/game-actions/lvdai-zhugeshan-skills'
import { qiaomengBlockReason } from '../../src/engine/game-actions/qiaomeng-predicates'
import '../../src/engine/game-actions/skill-core'
import { markPlayedBasic, flipGeneral } from '../../src/engine/game-actions/respond-tail'
import { maybeLechenEmpowerExtraTrick, maybeLechenPoruiEnd } from '../../src/engine/game-actions/lechen-zhanghu-skills'
import { lechenGonghuEmpowered, zhanghuTongyuanEmpowered } from '../../src/engine/game-actions/lechen-zhanghu-state'
import { slashMaxTargets } from '../../src/engine/game-actions/card-play'
import { recoverHp, currentRound, changeMaxHp, luansuoSuitActive, syncLuansuoReleasedSuits } from '../../src/engine/game-actions/base'
import { maybeGanfurenZhijieActionStart, maybeGanfurenZhijiePhaseEnd } from '../../src/engine/game-actions/ganfuren-skills'
import { triggerDingfurenFudaoStart } from '../../src/engine/game-actions/brawl-state-skills'
import { maybeHulieYitouActionStart, triggerHulieChuanyuRoundStart, triggerHulieChuanyuRoundEnd, maybeXuwenMohuaTurnEnd, maybeWenpinSpJintangTurnEnd } from '../../src/engine/game-actions/brawl-phase-skills'
import { handleDiscard } from '../../src/engine/turn-discard-phase'
import { cardUseInfo } from '../../src/engine/legal-actions'
import { maybePangtongShenFengliao, notifyLejiuCuijinNullified } from '../../src/engine/game-actions/brawl-card-skills'
import { maybePangtongShenLuansuoTurnStart } from '../../src/engine/game-actions/brawl-phase-skills'
import { resolvePangtongShenKunyu } from '../../src/engine/game-actions/brawl-damage-skills'
import { maybeXushiFuzhuEnd } from '../../src/engine/game-actions/brawl-phase-skills'
import { maybeXushiWenguaGive } from '../../src/engine/game-actions/brawl-hand-skills'

{

// 耽道（族荀爽）：每名角色首次判定后体力上限 +1
{
    const s = build(['xunshuang_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 42)
    const xs = s.generals[3]
    xs.dandaoSeen = []
    const before = xs.maxHp
    noteJudgeFinishedHooks(s, xs)
    check('耽道：首次判定后体力上限 +1', xs.maxHp === before + 1, { before, after: xs.maxHp })
    noteJudgeFinishedHooks(s, xs)
    check('耽道：同一角色再次判定不再加', xs.maxHp === before + 1, xs.maxHp)
}

// 耽道增加体力上限视为已损体力值变化：阶段结束时可触发佯疾
{
    const s = build(['xunshuang_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 420)
    const xs = s.generals[3]
    xs.dandaoSeen = []
    xs.banjiLossChangedPhase = undefined
    xs.banjiPhaseKey = undefined
    xs.hand = [card('bj-card', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.activeGeneralIndex = 3
    s.turnSerial = 70
    s.turnPhase = TurnPhase.JUDGE
    const maxBefore = xs.maxHp
    noteJudgeFinishedHooks(s, xs)
    check('耽道：体力上限+1后记录佯疾的已损体力变化阶段',
        xs.maxHp === maxBefore + 1 && xs.banjiLossChangedPhase === `${s.turnSerial}:judge`,
        { maxHp: xs.maxHp, phase: xs.banjiLossChangedPhase })
    s.pendingResponseQueue = []
    maybeXunshuangBanjiPhaseEnd(s, xs)
    check('佯疾：因耽道增加体力上限导致的已损体力变化，阶段结束时触发',
        !!findPending(s, 'xunshuang_zu_banji'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
}

// 忠允（卫瓘）：体力与手牌数相等且体力变化后触发回复
{
    const s = build(['weiguan', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 43)
    const wg = s.generals[3]
    wg.maxHp = 3
    wg.hp = 1
    wg.hand = [card('zyn-1', 'peach', CardSuit.HEART, 5), card('zyn-2', 'peach', CardSuit.HEART, 6)] as never
    wg.zhongyunHpTurn = undefined
    wg.zhongyunHandTurn = undefined
    s.turnSerial = 60
    maybeWeiguanZhongyun(s) // 记基线
    wg.hp = 2 // 体力变化后 2 = 手牌 2
    maybeWeiguanZhongyun(s)
    check('忠允：体力变化后体力值等于手牌数 ⇒ 回复1点体力', wg.hp === 3, { hp: wg.hp })

    // 失去体力导致体力变化：不触发体力变化项（即使变化后体力值等于手牌数）
    wg.maxHp = 3
    wg.hp = 2
    wg.hand = [card('zyn-3', 'peach', CardSuit.HEART, 7)] as never
    wg.zhongyunHpTurn = undefined
    wg.zhongyunHandTurn = undefined
    maybeWeiguanZhongyun(s)
    loseHp(s, wg, 1) // hp 2→1，手牌 1，相等但属于失去体力
    maybeWeiguanZhongyun(s)
    check('忠允：失去体力导致的体力变化不触发回复/伤害',
        wg.hp === 1 && wg.zhongyunHpTurn === undefined,
        { hp: wg.hp, hpTurn: wg.zhongyunHpTurn })
}

// 承望（族诸葛瞻）：出牌阶段前字段默认 && 回执照常
{
    const s = build(['zhugezhan_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 44)
    check('承望：转换技初始为阳（chengwangYang 未定义视为阳）', s.generals[3].chengwangYang === undefined)
    check('纷势：字段 fenshiTurn 初始为空', s.generals[3].fenshiTurn === undefined)
}

// 暗流（族陆昙）：受伤后按同手牌数角色数触发目标选择
{
    const s = build(['lutan_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 51)
    const lt = s.generals[3]
    lt.hp = lt.maxHp
    lt.hand = [card('al-self', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.generals[0].hand = [card('al-v0', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.generals[1].hand = [card('al-v1', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.turnSerial = 51
    s.pendingResponseQueue = []
    dealDamage(s, s.generals[0], lt, 1)
    const ask = findPending(s, 'lutan_zu_anliu_target')
    check('暗流：受到伤害后可按同手牌数角色数令其弃牌并摸牌',
        !!ask && (ask.context as any).candidateIndices?.length > 0,
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
}

{
    const s = build(['xuncan_zu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 58)
    const victim = s.generals[4]
    s.turnSerial = 58
    victim.hand = []
    s.deck = Array.from({ length: 6 }, (_, i) => card(`ss-${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 1))
    s.pendingResponseQueue = []
    dealDamage(s, s.generals[0], victim, 1, undefined, { nature: 'fire' })
    const ssOwner = s.generals.find(g => g.generalId === 'xuncan_zu')!
    const ssAsk = findPending(s, 'xuncan_zu_shangshen')
    check('伤神：首次属性伤害后先询问是否发动', !!ssAsk, s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, ssOwner.playerId, { action: 'confirm' } as any)
    check('伤神：确认后判定并令其摸至四张',
        victim.hand.length === 4 && s.log.some(l => l.text.includes('伤神')),
        { hand: victim.hand.length, tail: s.log.slice(-4).map(l => l.text) })
}

{
    // 伤神走统一判定：分钗把判定牌视为♥（不会命中♠2~9），且会触发耽道「首次判定」
    const s = build(['xuncan_zu', 'xunshuang_zu', 'huatuo'], ['diaochan', 'machao', 'lvmeng_jie'], 59)
    const xu = s.generals.find(g => g.generalId === 'xuncan_zu')!
    const xs = s.generals.find(g => g.generalId === 'xunshuang_zu')!
    const diao = s.generals.find(g => g.generalId === 'diaochan')!
    const victim = s.generals.find(g => g.generalId === 'machao')!
    s.turnSerial = 59
    s.pendingResponseQueue = []
    xu.fenchaiSeen = true
    xu.fenchaiFirst = s.generals.indexOf(diao)
    const xuHp = xu.hp
    const xsMax = xs.maxHp
    victim.hand = []
    s.deck = [
        card('ss-fen', BasicCardName.DODGE, CardSuit.SPADE, 7),
        ...Array.from({ length: 8 }, (_, i) => card(`ss-h${i}`, BasicCardName.PEACH, CardSuit.HEART, 3)),
    ]
    dealDamage(s, s.generals[0], victim, 1, undefined, { nature: 'fire' })
    handleRespond(s, xu.playerId, { action: 'confirm' } as any)
    check('伤神：分钗生效时♠7判定按♥结算，不反噬荀粲',
        xu.hp === xuHp && s.log.some(l => (l as any).text.includes('按♥结算')),
        `hp=${xuHp}->${xu.hp} log=${s.log.slice(-4).map(l => (l as any).text)}`)
    check('伤神：该判定计入耽道，荀爽体力上限+1', xs.maxHp === xsMax + 1, `${xsMax}->${xs.maxHp}`)
}
}

{

// 勤国：体力变化触发询问；改为另一项后删除该项，原项数值 +1
{
    const s = build(['lvdai', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 51)
    const lv = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.turnSerial = 5
    lv.maxHp = 4
    lv.hp = 3
    lv.hand = [card('qg-1', 'attack', CardSuit.SPADE, 7)] as never
    maybeLvdaiQinguo(s) // 初始化快照
    check('勤国：初始化快照不询问', s.pendingResponseQueue.length === 0, s.pendingResponseQueue.length)
    lv.hp = 2 // 体力值变化
    maybeLvdaiQinguo(s)
    const ask = s.pendingResponseQueue.find(p => (p.context as Record<string, unknown> | undefined)?.skillId === 'lvdai_qinguo_choose')
    check('勤国：四项之一变化时压入询问', !!ask)
    s.pendingResponseQueue.length = 0
    resolveLvdaiQinguo(s, lv, 'hp', 'hand')
    check('勤国：改为手牌并删除该项，原项体力 +1', lv.hp === 3 && (lv.qinguoRemaining ?? []).join(',') === 'hp,range,quota',
        { hp: lv.hp, remaining: lv.qinguoRemaining })
}

// 死地：进入濒死时摸至体力上限、横置两名角色并回复 1 点体力
{
    const s = build(['zhugeshan', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 54)
    const zs = s.generals[3]
    zs.hp = 0
    zs.hand = []
    s.deck = [card('sd-1', 'attack', CardSuit.SPADE, 3), card('sd-2', 'dodge', CardSuit.HEART, 4), card('sd-3', 'peach', CardSuit.DIAMOND, 5)] as never
    const resolved = runDyingEntryHooks({ state: s, dying: zs, drawForGeneral })
    check('死地：摸至体力上限（3 张）并回复 1 点体力', zs.hand.length === 3 && zs.hp === 1 && resolved,
        { hand: zs.hand.length, hp: zs.hp })
    check('死地：横置两名角色（含自己）', s.generals.filter(g => g.chained).length === 2,
        s.generals.filter(g => g.chained).length)
}
}

{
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
}

{
/** 把队首的闪/无懈等响应询问全部放弃，直到遇到技能询问或队列清空 */
function declineResponses(state: any): void {
    for (let guard = 0; guard < 10 && state.negateWindow; guard++) {
        negateWindowTimeout(state)
    }
    for (let guard = 0; guard < 40 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE || p.type === ResponseType.NEGATE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? HUMAN_PLAYER_ID, { action: 'decline' } as any)
            continue
        }
        break
    }
}

function deckCards(n: number, prefix = 'deck'): Card[] {
    return Array.from({ length: n }, (_, i) =>
        card(`${prefix}-${i}`, BasicCardName.DODGE, CardSuit.HEART, 2, CardCategory.BASIC) as any)
}

function trick(id: string, name: any = TrickCardName.DRAW_TWO, suit: any = CardSuit.HEART): any {
    return card(id, name, suit, 2, CardCategory.TRICK, { trickType: 'instant' })
}

// ── 淑慎：回复体力后令其他角色摸两张，每回合各限一次 ──
{
    const s = build(['ganfuren', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 404)
    s.turnSerial = 10
    s.deck = deckCards(30)
    const gf = s.generals[3]
    const ally = s.generals[4]
    gf.hp = 1
    ally.hand = [] as never
    recoverHp(s, gf, 1)
    const ask = findPending(s, 'ganfuren_shushen')
    check('淑慎：回复体力后询问发动',
        !!ask && (ask.context as any).ganfuren_shushen_kind === 'heal',
        { pending: s.pendingResponseQueue.map(p => p.type), ctx: ask?.context })
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const targetAsk = findPending(s, 'ganfuren_shushen_target')
    check('淑慎：选择一名其他角色', !!targetAsk, s.pendingResponseQueue.map(p => p.type))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    check('淑慎：回复后令一名其他角色摸两张牌',
        ally.hand.length === 2 && gf.ganfurenShushenHealTurn === 10,
        { allyHand: ally.hand.length, healTurn: gf.ganfurenShushenHealTurn })
    // 同一回合再次回复：已经发动过，不再询问
    gf.hp = 1
    recoverHp(s, gf, 1)
    check('淑慎：回复分支每回合限一次',
        !findPending(s, 'ganfuren_shushen'),
        s.pendingResponseQueue.map(p => p.type))
}
}

{
function basic(id: string, name: any = BasicCardName.PEACH, suit: CardSuit = CardSuit.HEART): any {
    return card(id, name, suit, 3, CardCategory.BASIC)
}

function slash(id: string, suit: CardSuit = CardSuit.SPADE): any {
    return card(id, BasicCardName.ATTACK, suit, 7, CardCategory.BASIC)
}

function deckCards(n: number, prefix = 'deck'): Card[] {
    return Array.from({ length: n }, (_, i) => basic(`${prefix}-${i}`, BasicCardName.DODGE) as Card)
}

function setup(ownerId: string, seed: number): any {
    const s = build([ownerId, 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], seed)
    s.turnSerial = 1
    s.roundSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    s.deck = deckCards(60)
    return s
}

function declineResponses(state: any): void {
    for (let guard = 0; guard < 10 && state.negateWindow; guard++) negateWindowTimeout(state)
    for (let guard = 0; guard < 40 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE || p.type === ResponseType.NEGATE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? state.generals[3].playerId, { action: 'decline' } as any)
            continue
        }
        break
    }
}

// ── SP陈登：望族 ──
{
    const s = setup('chendeng_sp', 4203)
    const cd = s.generals[3]
    const attacker = s.generals[0]
    cd.hand = [basic('wz-peach')] as never
    const hp0 = cd.hp
    dealDamage(s, attacker, cd, 1)
    const ask = findPending(s, 'chendeng_sp_wangzu')
    check('望族：受到其他角色伤害时询问', !!ask, s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    handleRespond(s, cd.playerId, { action: 'confirm' } as any)
    const pick = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_PICK_CARD && (p.context as any)?.skillId === 'chendeng_sp_wangzu')
    check('望族：弃一张手牌', !!pick, s.pendingResponseQueue.map((p: any) => p.type))
    handleRespond(s, cd.playerId, { cardIds: ['wz-peach'] } as any)
    check('望族：弃牌后伤害-1（1→0）', cd.hp === hp0 && cd.hand.length === 0, { hp: cd.hp, hand: cd.hand.length })
}
}

{
function basic(id: string, name: any = BasicCardName.PEACH, suit: CardSuit = CardSuit.HEART): any {
    return card(id, name, suit, 3, CardCategory.BASIC)
}

function slash(id: string, suit: CardSuit = CardSuit.SPADE, name: any = BasicCardName.ATTACK): any {
    return card(id, name, suit, 7, CardCategory.BASIC)
}

function duel(id: string, suit: CardSuit = CardSuit.SPADE): any {
    return card(id, TrickCardName.DUEL, suit, 7, CardCategory.TRICK, { trickType: 'instant' })
}

function dodge(id: string, suit: CardSuit = CardSuit.HEART): any {
    return basic(id, BasicCardName.DODGE, suit)
}

function deckCards(n: number, prefix = 'deck'): Card[] {
    return Array.from({ length: n }, (_, i) => basic(`${prefix}-${i}`, BasicCardName.PEACH, CardSuit.DIAMOND) as Card)
}

function setup(stateGenerals: any, seed: number): any {
    const s = stateGenerals
    s.turnSerial = 1
    s.roundSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    s.deck = deckCards(80)
    return s
}

function declineDodge(state: any): void {
    for (let guard = 0; guard < 10 && state.negateWindow; guard++) negateWindowTimeout(state)
    for (let guard = 0; guard < 20 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? '', { action: 'decline' } as any)
            continue
        }
        break
    }
}

// ── 神庞统：鹍浴 ──
{
    const s = setup(build(['pangtong_shen', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 4304), 4304)
    const pt = s.generals[3]
    changeMaxHp(s, pt, 2)
    check('鹍浴：体力上限始终为1', pt.maxHp === 1, pt.maxHp)
    s.deck.unshift(slash('ky-fire', CardSuit.HEART, BasicCardName.FIRE_SLASH) as any)
    pt.hp = 1
    dealDamage(s, s.generals[0], pt, 1)
    const ask = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.PEACH_SAVE_ASK)
    check('鹍浴：濒死求桃时进入询问', !!ask)
    if (ask) handleRespond(s, s.generals[ask.targetGeneralIndex].playerId, { action: 'skip_all' } as any)
    check('鹍浴：求桃结束未脱离濒死则移出火属性伤害牌并回复至1', pt.alive && pt.hp === 1
        && !s.deck.some((c: any) => c.id === 'ky-fire') && !s.discard.some((c: any) => c.id === 'ky-fire')
        && s.log.some((l: any) => String(l.text ?? '').includes('鹍浴')),
    { alive: pt.alive, hp: pt.hp, log: s.log.slice(-3).map((x: any) => x.text ?? x) })
    pt.hp = 0
    const ok = resolvePangtongShenKunyu(s, pt)
    check('鹍浴：无火属性伤害牌时仍将体力调整至1', ok && pt.hp === 1, pt.hp)
}
}

{
function basic(id: string, name: any = BasicCardName.DODGE, suit: CardSuit = CardSuit.HEART, value = 2): any {
    return card(id, name, suit, value, CardCategory.BASIC)
}

function trick(id: string, name: TrickCardName, suit: CardSuit = CardSuit.HEART, value = 7): any {
    return card(id, name, suit, value, CardCategory.TRICK, { trickType: 'instant' })
}

function baseSetup(humanIds: string[], seed: number, activeIdx = 3) {
    const s = build(humanIds, ['caocao', 'zhenji', 'guojia'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 10
    s.actionPhaseSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = activeIdx
    return s
}

// ── ⑧：张布·妄专：无实体牌伤害后摸一拍且当前回合角色非锁定技失效 ──
{
    const s = baseSetup(['zhangbu', 'huatuo', 'sunquan'], 9408, 3)
    s.deck = [basic('d1'), basic('d2')] as never
    const zhangbu = s.generals[3]
    const victim = s.generals[4]
    s.activeGeneralIndex = 4
    s.turnSerial = 12
    const handBefore = zhangbu.hand.length
    dealDamage(s, zhangbu, victim, 1, undefined)
    const ask = findPending(s, 'zhangbu_wangzhuan')
    check('妄专：无对应实体牌伤害后，作为伤害来源可发动',
        !!ask && ask.targetGeneralIndex === 3, queue(s))
    handleRespond(s, zhangbu.playerId, { action: 'confirm' } as any)
    check('妄专：摸一张牌，当前回合角色本回合非锁定技失效',
        zhangbu.hand.length === handBefore + 1 && victim.yijueNoSkillTurn === s.turnSerial,
        { hand: zhangbu.hand.length, yijue: victim.yijueNoSkillTurn, turn: s.turnSerial })
}

// ── ⑨：张布·妄专：作为受伤角色可发动；实体牌伤害不触发 ────────
{
    const s = baseSetup(['zhangbu', 'huatuo', 'sunquan'], 9409, 3)
    const zhangbu = s.generals[3]
    const attacker = s.generals[4]
    s.activeGeneralIndex = 4
    const before = zhangbu.hand.length
    dealDamage(s, attacker, zhangbu, 1, undefined)
    check('妄专：作为受伤角色也可发动', !!findPending(s, 'zhangbu_wangzhuan'), queue(s))
    handleRespond(s, zhangbu.playerId, { action: 'decline' } as any)
    check('妄专：放弃后不摸牌也不失效',
        zhangbu.hand.length === before && zhangbu.yijueNoSkillTurn === undefined,
        { hand: zhangbu.hand.length, yijue: zhangbu.yijueNoSkillTurn })

    const s2 = baseSetup(['zhangbu', 'huatuo', 'sunquan'], 9410, 3)
    const zb2 = s2.generals[3]
    const ag2 = s2.generals[4]
    const victim2 = s2.generals[5]
    const physical = basic('phys-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    ag2.hand = [physical] as never
    dealDamage(s2, ag2, victim2, 1, physical.id)
    check('妄专：有对应实体牌的伤害不触发',
        !s2.pendingResponseQueue.some((p: any) => (p.context as any)?.skillId === 'zhangbu_wangzhuan'), queue(s2))
}

// ── ⑩：仓慈·清约：伤害来源手牌数大于你时可摸一弃二防止此伤害 ──
{
    const s = baseSetup(['cangci', 'huatuo', 'sunquan'], 9450, 4)
    const cc = s.generals[3]
    const atk = s.generals[4]
    cc.hand = [basic('q-cc1')] as never
    atk.hand = [basic('q-a1'), basic('q-a2')] as never
    s.deck = [basic('q-d1'), basic('q-d2'), basic('q-d3')] as never
    s.pendingResponseQueue = []
    s.turnSerial = 70
    const hpBefore = cc.hp
    dealDamage(s, atk, cc, 1, undefined)
    const ask = findPending(s, 'cangci_qingyue')
    check('清约：受到伤害时若伤害来源手牌数大于你，可询问发动',
        !!ask && ask.type === ResponseType.SKILL_ACTIVATE_CONFIRM && ask.targetGeneralIndex === 3, queue(s))
    handleRespond(s, cc.playerId, { action: 'confirm' } as any)
    const pick = findPending(s, 'cangci_qingyue_discard')
    check('清约：确认后先摸一张牌，再询问弃置两张牌防止此伤害',
        cc.hp === hpBefore && cc.hand.length === 2 && !!pick && pick.targetGeneralIndex === 3
            && (pick.context as any).count === 2,
        { hp: cc.hp, hand: cc.hand.length, queue: queue(s) })
    const ids = cc.hand.map((c: any) => c.id)
    handleRespond(s, cc.playerId, { cardIds: ids } as any)
    check('清约：弃置两张牌后伤害被防止且本回合已发动',
        cc.hand.length === 0 && cc.hp === hpBefore && cc.cangciQingyueTurn === 70,
        { hand: cc.hand.length, hp: cc.hp, turn: cc.cangciQingyueTurn })
    // 同回合限一次：再次满足条件也不询问
    cc.hand = [basic('q-cc2')] as never
    syncCardState(s)
    dealDamage(s, atk, cc, 1, undefined)
    check('清约：每回合限一次（同回合再次受伤不再询问）',
        !findPending(s, 'cangci_qingyue') && cc.hp === hpBefore - 1,
        { hp: cc.hp, queue: queue(s) })
    // 下一回合恢复
    s.turnSerial = 71
    cc.hp = hpBefore
    cc.hand = [basic('q-cc3')] as never
    syncCardState(s)
    dealDamage(s, atk, cc, 1, undefined)
    check('清约：下一回合可再次发动', !!findPending(s, 'cangci_qingyue'), queue(s))
}

// ── ⑪：仓慈·清约：不发动则正常受伤，不占限次；条件不满足不询问 ──
{
    const s = baseSetup(['cangci', 'huatuo', 'sunquan'], 9451, 4)
    const cc = s.generals[3]
    const atk = s.generals[4]
    cc.hand = [basic('q2-cc1')] as never
    atk.hand = [basic('q2-a1'), basic('q2-a2')] as never
    s.pendingResponseQueue = []
    s.turnSerial = 72
    const hpBefore = cc.hp
    dealDamage(s, atk, cc, 1, undefined)
    handleRespond(s, cc.playerId, { action: 'decline' } as any)
    check('清约：不发动则正常受到伤害且不占本回合限次',
        cc.hp === hpBefore - 1 && cc.cangciQingyueTurn === undefined && cc.hand.length === 1,
        { hp: cc.hp, turn: cc.cangciQingyueTurn, hand: cc.hand.length })
}
{
    const s = baseSetup(['cangci', 'huatuo', 'sunquan'], 9452, 4)
    const cc = s.generals[3]
    const atk = s.generals[4]
    cc.hand = [basic('q3-cc1'), basic('q3-cc2')] as never
    atk.hand = [basic('q3-a1'), basic('q3-a2')] as never
    s.pendingResponseQueue = []
    s.turnSerial = 73
    const hpBefore = cc.hp
    dealDamage(s, atk, cc, 1, undefined)
    check('清约：伤害来源手牌数不大于你时不询问',
        !findPending(s, 'cangci_qingyue') && cc.hp === hpBefore - 1,
        { hp: cc.hp, queue: queue(s) })
}
{
    const s = baseSetup(['cangci', 'huatuo', 'sunquan'], 9453, 4)
    const cc = s.generals[3]
    const atk = s.generals[4]
    cc.hand = [] as never
    atk.hand = [basic('q4-a1')] as never
    s.pendingResponseQueue = []
    s.turnSerial = 74
    const hpBefore = cc.hp
    dealDamage(s, atk, cc, 1, undefined)
    check('清约：无牌可弃（摸一张后仍不足两张）时不询问',
        !findPending(s, 'cangci_qingyue') && cc.hp === hpBefore - 1,
        { hp: cc.hp, queue: queue(s) })
}
}

// ── 势程普·蔽扦：受到【杀】伤害时可令自己或受伤者弃手牌至体力值，然后伤害-1 ──
{
    const s = build(['chengpu_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 9426)
    s.pendingResponseQueue = []
    s.turnSerial = 26
    const cp = s.generals[3]
    const target = s.generals[4]
    const attacker = s.generals[0]
    cp.hp = 4
    cp.hand = [] as never
    target.hp = 3
    target.hand = [
        card('bq-t1', BasicCardName.DODGE, CardSuit.HEART, 1, CardCategory.BASIC),
        card('bq-t2', BasicCardName.DODGE, CardSuit.HEART, 2, CardCategory.BASIC),
        card('bq-t3', BasicCardName.DODGE, CardSuit.HEART, 3, CardCategory.BASIC),
        card('bq-t4', BasicCardName.DODGE, CardSuit.HEART, 4, CardCategory.BASIC),
        card('bq-t5', BasicCardName.DODGE, CardSuit.HEART, 5, CardCategory.BASIC),
    ] as never
    dealDamage(s, attacker, target, 1, undefined, { fromSlash: true } as any)
    check('蔽扦：受到【杀】伤害时询问势程普', !!findPending(s, 'chengpu_shi_biqian') && target.hp === 3, queue(s))
    const bqPending = findPending(s, 'chengpu_shi_biqian')!
    const bqOpts = ((bqPending.context as any)?.options ?? []).map((o: any) => o.action)
    check('蔽扦：受伤者手牌大于体力值时可选择令其弃置至体力值', bqOpts.includes('target') && bqOpts.includes('decline'), bqOpts)
    handleRespond(s, cp.playerId, { action: 'target' } as any)
    check('蔽扦：令受伤者弃牌时转为人工选牌，不自动弃置',
        !!findPending(s, 'chengpu_shi_biqian_pick') && target.hand.length === 5,
        { hand: target.hand.length, queue: queue(s) })
    handleRespond(s, target.playerId, { cardIds: ['bq-t4', 'bq-t5'] } as any)
    check('蔽扦：令受伤者弃置手牌至体力值，然后伤害-1（1点伤害减为0）',
        target.hand.length === 3 && target.hp === 3,
        { hand: target.hand.length, hp: target.hp, queue: queue(s) })
}
{
    const s = build(['chengpu_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 9427)
    s.pendingResponseQueue = []
    s.turnSerial = 27
    const cp = s.generals[3]
    const target = s.generals[4]
    const attacker = s.generals[0]
    cp.hp = 2
    cp.hand = [
        card('bq-s1', BasicCardName.DODGE, CardSuit.HEART, 1, CardCategory.BASIC),
        card('bq-s2', BasicCardName.DODGE, CardSuit.HEART, 2, CardCategory.BASIC),
        card('bq-s3', BasicCardName.DODGE, CardSuit.HEART, 3, CardCategory.BASIC),
        card('bq-s4', BasicCardName.DODGE, CardSuit.HEART, 4, CardCategory.BASIC),
    ] as never
    target.hp = 4
    target.hand = [] as never
    dealDamage(s, attacker, target, 2, undefined, { fromSlash: true } as any)
    const ask = findPending(s, 'chengpu_shi_biqian')!
    const opts = ((ask?.context as any)?.options ?? []).map((o: any) => o.action)
    check('蔽扦：受伤者手牌不大于体力值时不可选其，但可选自己', opts.includes('self') && !opts.includes('target'), opts)
    handleRespond(s, cp.playerId, { action: 'self' } as any)
    check('蔽扦：令自己弃牌时转为人工选牌，不自动弃置',
        !!findPending(s, 'chengpu_shi_biqian_pick') && cp.hand.length === 4,
        { hand: cp.hand.length, queue: queue(s) })
    handleRespond(s, cp.playerId, { cardIds: ['bq-s3', 'bq-s4'] } as any)
    check('蔽扦：令自己弃置至体力值，然后2点伤害减为1点',
        cp.hand.length === 2 && target.hp === 3,
        { hand: cp.hand.length, hp: target.hp, queue: queue(s) })
}
{
    const s = build(['chengpu_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 9428)
    s.pendingResponseQueue = []
    s.turnSerial = 28
    const cp = s.generals[3]
    const target = s.generals[4]
    const attacker = s.generals[0]
    cp.hp = 4
    cp.hand = [] as never
    target.hp = 4
    target.hand = [] as never
    dealDamage(s, attacker, target, 1, undefined, { fromSlash: true } as any)
    check('蔽扦：双方手牌均不大于体力值时不询问，伤害正常结算',
        !findPending(s, 'chengpu_shi_biqian') && target.hp === 3, { hp: target.hp, queue: queue(s) })
}
{
    const s = build(['chengpu_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 9429)
    s.pendingResponseQueue = []
    s.turnSerial = 29
    const cp = s.generals[3]
    const target = s.generals[4]
    const attacker = s.generals[0]
    cp.hp = 4
    cp.hand = [] as never
    target.hp = 4
    target.hand = [
        card('bq-n1', BasicCardName.DODGE, CardSuit.HEART, 1, CardCategory.BASIC),
        card('bq-n2', BasicCardName.DODGE, CardSuit.HEART, 2, CardCategory.BASIC),
        card('bq-n3', BasicCardName.DODGE, CardSuit.HEART, 3, CardCategory.BASIC),
        card('bq-n4', BasicCardName.DODGE, CardSuit.HEART, 4, CardCategory.BASIC),
        card('bq-n5', BasicCardName.DODGE, CardSuit.HEART, 5, CardCategory.BASIC),
    ] as never
    dealDamage(s, attacker, target, 1, undefined)
    check('蔽扦：非【杀】造成的伤害不触发', !findPending(s, 'chengpu_shi_biqian') && target.hp === 3, { hp: target.hp, queue: queue(s) })
}

finishChecks('乱斗池机制断言：伤害体力与濒死回复')
