/**
 * 单机引擎回归检查：npm run check --workspace=client
 * 全部用例使用固定随机种子，失败时退出码非 0。
 */
import {
    Faction, SeatRole, GamePhase, TurnPhase, CardSuit, CardCategory, ActionUnitType,
    BasicCardName, TrickCardName, TrickType, EquipSlot, EquipmentCardName, ResponseType,
} from 'sgs3v3-shared'
import { pendingCtx } from '../../src/engine/pending-context'
import { createGeneralInstance, getHandLimit, getAttackRange, toClientView, addLog, maybeChunlaoPickup } from '../../src/engine/game-state'
import { getGeneralById, getSkillDefById, BRAWL_POOL_IDS, BALANCE_POOL_IDS, BALANCE_EXT_POOL_IDS, CLASSIC_POOL_IDS, skillBaseId } from '../../src/engine/generals'
import { POSITION_ROLE_BY_ID } from '../../src/engine/position-roles'
import {
    dealDamage, handleRespond, handleUseCard, handleUseSkill, handleNegateRespond, negateWindowTimeout, processAutoExecutePending,
    triggerJiangJieDiscard, triggerQingzheng, triggerShuzhiChoose, loseHp, syncCardState, triggerGoude,
    markDaili, triggerDaili, maybeZhuri, kingdomOf, maybePingjian, performSkillJudge, maybeHongyuan,
    maybeZongxuan, triggerQiaojiChoose, tryResetChain, triggerKudu, triggerKuduDraw, triggerJueTu,
    triggerYuzhiRoundStart, triggerYuzhiRoundEnd, triggerJieliEnd,
    triggerJianjiTurnEnd, triggerJianyuanChenya, resolveLuoshenJudge,
    triggerCongshi, triggerLipanTurnEnd, triggerChumingTurnEnd,
    maybeBolanActionPhasePrompt, expireBolan, triggerShanKingdomChoose, triggerXuyouChengKingdomChoose,
    maybeXiongjinActionStart, maybeXiongjinDiscardPhase, maybeJinjinReturn, maybeShijiEnd, maybeSilunPrep,
    maybeShanduanPhase, maybeHuaiyuanLosses, maybeHuaiyuanDeathTransfer, maybeWeishuDraw, maybeWeishuDiscard,
    askLuoying, maybeTianfengSijian, noteExpansionCardUsed,
} from '../../src/engine/game-actions'
import { cardNameLength } from '../../src/engine/card-name-length'
import { restoreOriginalCard } from '../../src/engine/game-actions/responses/shared'
import { beginMatchLog, captureSnapshot, detectKeyEvents } from '../../src/engine/match-log'
import { ensureBattleStats, noteDeckDraws } from '../../src/engine/combat-stats'
import { createLocalMatch, localDeployGenerals, HUMAN_PLAYER_ID, HUMAN2_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { createPairMatch, pairPickGeneral } from '../../src/modes/HappyPair/pair-match'
import { createLandlordMatch, landlordPickGeneral } from '../../src/modes/FightTheLandlord/landlord-match'
import { skillUseBlocked } from '../../src/engine/skill-limit'
import {
    finishJudgePhaseAndContinue, handleEndTurn, finishTurn, chooseActionUnit, handleYieldChoice, handleDiscard,
    runTurnStart, enterDiscardPhaseOrSkip, beginActionPhase, startJudgePhase, judgeInterveneSkillName,
    continueEndPhase,
} from '../../src/engine/turn-manager'
import { generalHasSkill } from '../../src/engine/skill-state'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { aiAct, aiDraft, aiRespond, keepValueInContext, takePlayTrace } from '../../src/engine/local-ai'
import { classifyMistake } from './_mistakes'
import { atLeastOneChance, expectedSlashes, KEY_CARD_COUNTS } from '../../src/engine/deck-meta'
import { drawCards, ensureDeck } from '../../src/engine/deck'
import { bestGiftTarget, bestGiftTargetByNeed, cardFit, cardNeedScore, damageBackfire } from '../../src/engine/ai-synergy'
import { analyzeStrategy } from '../../src/engine/ai-strategy'
import { chainSplashValue, delayedSuccessChance, dodgeHoldValue, evaluateAoe, negateRisk, predictAoe, predictDuel, predictSlash, slashDamageAgainst, teamView } from '../../src/engine/ai-forecast'
import { judgeFavorable, planGuanxing } from '../../src/engine/ai-guanxing'
import { damageAppetite, damageSeverity, damageTriggerValue, effectiveDamage } from '../../src/engine/ai-damage'
import { duplicateKeepDelta, keepTieBreak, skillKeepDelta } from '../../src/engine/ai-keep'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { estimateAction, presetPriority, turnValueOf } from '../../src/engine/ai-policy'
import { detectObjective } from '../../src/engine/ai-objective'
import {
    enemyPlans, guessHand, handDodgeChance, knownHand, poolView, predictEnemyTurn, rememberCards,
    teamResource,
} from '../../src/engine/ai-memory'
import {
    activeAbility, healthState, identityValue, passiveAbility, tauntPresetOf, tauntScore, tauntVector,
} from '../../src/engine/ai-taunt'
import { noteDecline } from '../../src/engine/public-events'
import { GENERAL_IMAGE } from '../../src/data/generalImages'
import { check, finishChecks } from '../harness'

function card(id: string, name: any, suit: CardSuit, value: number, category = CardCategory.BASIC, extra: any = {}) {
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

const queue = (state: any) => state.pendingResponseQueue.map((p: any) => p.type + '/' + (pendingCtx(p).skillId ?? ''))
const findPending = (state: any, skillId: string) =>
    state.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === skillId)

console.log('[洛书池武将]')

const tableCardCount = (s: any): number => {
    let n = s.deck.length + s.discard.length + (s.harvestPool?.length ?? 0)
    for (const g of s.generals) {
        n += g.hand.length + g.judgeZone.length
        n += Object.values(g.equip ?? {}).filter(Boolean).length
        n += g.generalPile?.length ?? 0
    }
    return n
}

console.log('[响应失误]')
{
    const base = { seed: 1, step: 7, round: 2, activeIndex: 0 }
    const kindOf = (respond: any) => classifyMistake({ ...base, respond })?.kind ?? null
    check('低价值无懈仍打出 → wasted-negate',
        kindOf({ pendingType: 'negate', targetIndex: 3, chosen: 'negate:play',
            candidates: [], meta: { negateValue: 40, teamNegates: 2 } }) === 'wasted-negate')
    check('高价值无懈放弃 → missed-critical-negate',
        kindOf({ pendingType: 'negate', targetIndex: 3, chosen: 'negate:pass',
            candidates: [], meta: { negateValue: 95, teamNegates: 2 } }) === 'missed-critical-negate')
    check('有闪且非留闪却硬吃致死伤害 → dodge-decline-lethal',
        kindOf({ pendingType: ResponseType.DODGE, targetIndex: 0, chosen: `${ResponseType.DODGE}:decline`,
            candidates: [], meta: { dodgeAvailable: true, hold: { hold: false }, currentDamage: 1, hp: 1 } })
        === 'dodge-decline-lethal')
    check('主动留闪不算失误',
        kindOf({ pendingType: ResponseType.DODGE, targetIndex: 0, chosen: `${ResponseType.DODGE}:decline`,
            candidates: [], meta: { dodgeAvailable: true, hold: { hold: true }, currentDamage: 1, hp: 2 } }) === null)
    check('团队指定后位付桃的放弃不算失误',
        kindOf({ pendingType: ResponseType.PEACH_SAVE_ASK, targetIndex: 1, chosen: 'peach_save_ask:decline',
            candidates: [], meta: { payer: 2, options: [{ index: 2, label: '桃', cost: 100 }] } }) === null)
}

console.log('[结算修复]')
{
    // 骁果：目标体力健康时也要询问（旧实现只在体力<=2时问）
    const s = build(['sunquan', 'huatuo', 'guojia'], ['yuejin', 'caocao', 'zhenji'])
    s.generals[0].hand = [card('xg1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    for (const g of s.generals) g.hasActed = false
    s.activeGeneralIndex = 4
    s.activePlayerFaction = Faction.WARM
    s.generals[4].hand = []
    s.generals[4].hp = s.generals[4].maxHp
    handleEndTurn(s, HUMAN_PLAYER_ID)
    check('骁果在目标满血时也询问', !!findPending(s, 'yuejin_xiaoguo'), queue(s))
}

{
    // 拒战（阳）：询问要在【闪】之前
    const s = build(['yanyan', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    s.generals[3].juzhanYang = true
    s.generals[3].hand = []
    s.generals[2].hand = [card('jz1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'jz1', targetIndices: [3] } as any)
    check('拒战在出闪之前询问', queue(s)[0] === 'skill_activate_confirm/yanyan_juzhan', queue(s))
}

{
    // 铁索：一次属性伤害只沿链传导一轮
    const s = build(['caocao', 'zhenji', 'xiahoudun'], ['sunquan', 'huatuo', 'guojia'])
    for (const g of s.generals) { g.hp = g.maxHp; g.chained = true; g.hand = [] }
    dealDamage(s, null, s.generals[0], 1, undefined, { nature: 'thunder' })
    check('铁索连环只传导一轮', s.generals.every((g) => g.hp === g.maxHp - 1), s.generals.map((g) => g.hp))
    check('传导后全部重置', s.generals.every((g) => !g.chained))
}

{
    // 白银狮子：被拆掉时回复1点体力
    const s = build(['zhaoyun_jing', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    const zy = s.generals[3]
    zy.hp = zy.maxHp - 1
    zy.equip.armor = card('sl1', EquipmentCardName.SILVER_LION, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    zy.hand = []
    s.generals[2].hand = [card('sl2', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' })]
    s.activeGeneralIndex = 2
    s.activePlayerFaction = Faction.COOL
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'sl2', targetIndices: [3] } as any)
    negateWindowTimeout(s)
    processAutoExecutePending(s)
    const pick = s.pendingResponseQueue.find((p) => p.type === ResponseType.TRICK_TARGET_CARD_PICK)
    if (pick) handleRespond(s, AI_PLAYER_ID, { action: 'armor' } as any)
    check('失去白银狮子回复体力', zy.hp === zy.maxHp, `${zy.hp}/${zy.maxHp}`)
}

{
    // 谏计：摸到【杀】要询问受牌者，再由其选目标
    const s = build(['huangquan_jing', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.generals[3].hand = [card('jj0', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = [card('jj1', BasicCardName.ATTACK, CardSuit.SPADE, 9), card('jj2', BasicCardName.DODGE, CardSuit.HEART, 3)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'huangquan_jianji', targetIndices: [4], cardIds: [] } as any)
    check('谏计询问是否使用', !!findPending(s, 'huangquan_jianji'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('谏计确认后选杀的目标', s.pendingResponseQueue.some(
        (p) => p.type === ResponseType.SKILL_CHOOSE_TARGET && pendingCtx(p).skillId === 'huangquan_jianji'),
        queue(s))
}

{
    // 裸衣（界许褚）：亮三张拿基本牌/武器/决斗，不额外摸两张
    const s = build(['xuchu_jie', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    const xc = s.generals[3]
    xc.hand = []
    s.deck = [
        card('ly1', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('ly2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('ly3', TrickCardName.DUEL, CardSuit.CLUB, 9, CardCategory.TRICK, { trickType: 'instant' }),
        card('ly4', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('ly5', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.DRAW
    finishJudgePhaseAndContinue(s, xc, false, false)
    const ly = findPending(s, 'xuchu_jie_luoyi')
    if (ly) {
        s.pendingResponseQueue = [ly]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    }
    check('裸衣亮三张拿基本牌/武器/决斗', xc.hand.length === 3 && s.deck.length === 2,
        `${xc.hand.map((c) => c.name)} deck=${s.deck.length}`)
    check('裸衣进入伤害加成状态', (xc as any).luoyiActive === true)
}

{
    // 界马超铁骑：AI 不该放弃
    const s = build(['machao_jie', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.deck = [card('tq1', BasicCardName.PEACH, CardSuit.HEART, 5)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'machao_jie_tieqi', skillName: '铁骑', tieqiTargetIndex: 3 },
    }]
    aiAct(s, AI_PLAYER_ID)
    check('界马超铁骑会发动', !s.pendingResponseQueue.some(
        (p) => pendingCtx(p).skillId === 'machao_jie_tieqi'), queue(s))
}

{
    // 铁骑：借刀杀人逼着砍队友时不发动
    const s = build(['machao_jie', 'caocao', 'zhenji'], ['sunquan', 'huatuo', 'guojia'])
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.deck = [card('tq2', BasicCardName.PEACH, CardSuit.HEART, 5)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'machao_jie_tieqi', skillName: '铁骑', tieqiTargetIndex: 1, attackCardId: 'x' },
    }]
    aiAct(s, AI_PLAYER_ID)
    check('铁骑不对队友发动', s.deck.length === 1 && !s.log.some((l: any) => l.text.includes('【铁骑】判定')), queue(s))
}

{
    // 牌堆用尽时把弃牌堆洗回牌堆，判定阶段不能无提示卡住
    const s = build(['sunquan', 'huatuo', 'guojia'], ['caocao', 'zhenji', 'machao'])
    s.deck = []
    s.discard = [
        card('rs1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('rs2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    const ok = ensureDeck(s)
    check('牌堆空时弃牌堆洗回牌堆', ok && s.deck.length === 2 && s.discard.length === 0,
        `deck=${s.deck.length} discard=${s.discard.length}`)
}

console.log('[界黄盖]')
{
    const s = build(['huanggai_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const hg = s.generals[3]
    hg.hand = [
        card('hg1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('hg2', BasicCardName.ATTACK, CardSuit.HEART, 8),
    ]
    s.deck = Array.from({ length: 8 }, (_, i) => card('kd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    const noPay = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'huanggai_kurou', targetIndices: [], cardIds: [] } as any)
    check('界苦肉必须先弃一张牌', !!noPay && 'error' in noPay, noPay)
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'huanggai_kurou', targetIndices: [], cardIds: ['hg1'] } as any)
    check('弃1摸3并失去1体力', hg.hand.length === 4 && hg.hp === 3, `hand=${hg.hand.length} hp=${hg.hp}`)
    check('诈降给出红杀增益', (hg.extraSlashCount ?? 0) === 1 && !!hg.slashRedRangeTurn && !!hg.slashUnavoidableTurn)
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'huanggai_kurou', targetIndices: [], cardIds: [hg.hand[0].id] } as any)
    check('界苦肉限一次', !!again && 'error' in again, again)
    const redSlash = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'hg2', targetIndices: [0] } as any)
    check('诈降后红色【杀】无距离限制', !(redSlash && 'error' in redSlash), redSlash)
    const zdDodge = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.DODGE)
    check('诈降后红色【杀】不可被【闪】响应', pendingCtx(zdDodge).unavoidable === true, zdDodge?.context)
}

{
    const s = build(['huanggai', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'])
    const hg = s.generals[3]
    hg.hand = []
    s.deck = Array.from({ length: 8 }, (_, i) => card('kd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'huanggai_kurou', targetIndices: [], cardIds: [] } as any)
    check('原版苦肉无需弃牌、摸2张', hg.hand.length === 2 && hg.hp === 3, `hand=${hg.hand.length} hp=${hg.hp}`)
    check('原版苦肉不触发诈降', !hg.slashRedRangeTurn && !hg.slashUnavoidableTurn)
}

console.log('[界将分家]')
{
    const deckOf = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => card(prefix + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    // 张辽：基础放弃全部摸牌，界版少摸等量
    const base = build(['zhangliao', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const zlBase = base.generals[3]
    zlBase.hand = []
    base.generals[0].hand = [card('tx1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    base.deck = deckOf('txd', 4)
    base.pendingResponseQueue = [{ type: ResponseType.SKILL_TUXI_CHOOSE, targetGeneralIndex: 3, context: { remainingPicks: 2 } }]
    handleRespond(base, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    handleRespond(base, HUMAN_PLAYER_ID, {} as any)
    check('基础张辽突袭放弃全部摸牌', zlBase.hand.length === 1, `hand=${zlBase.hand.length}`)

    const jie = build(['zhangliao_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const zlJie = jie.generals[3]
    zlJie.hand = []
    jie.generals[0].hand = [card('tx2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    jie.deck = deckOf('txe', 4)
    jie.pendingResponseQueue = [{ type: ResponseType.SKILL_TUXI_CHOOSE, targetGeneralIndex: 3, context: { remainingPicks: 2 } }]
    handleRespond(jie, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    handleRespond(jie, HUMAN_PLAYER_ID, {} as any)
    check('界张辽突袭少摸1张补摸1张', zlJie.hand.length === 2, `hand=${zlJie.hand.length}`)
}

{
    // 貂蝉闭月：基础摸1张，界貂蝉无手牌摸2张
    const base = build(['diaochan', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    base.activeGeneralIndex = 3
    const dcBase = base.generals[3]
    dcBase.hand = []
    base.deck = Array.from({ length: 4 }, (_, i) => card('byd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    finishTurn(base)
    const byBase = findPending(base, 'diaochan_biyue')
    if (byBase) handleRespond(base, HUMAN_PLAYER_ID, { skillId: 'diaochan_biyue', action: 'confirm' } as any)
    check('基础貂蝉闭月摸1张', dcBase.hand.length === 1, `hand=${dcBase.hand.length} q=${queue(base)}`)

    const jie = build(['diaochan_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    jie.activeGeneralIndex = 3
    const dcJie = jie.generals[3]
    dcJie.hand = []
    jie.deck = Array.from({ length: 4 }, (_, i) => card('bye' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    finishTurn(jie)
    const byJie = findPending(jie, 'diaochan_biyue')
    if (byJie) handleRespond(jie, HUMAN_PLAYER_ID, { skillId: 'diaochan_biyue', action: 'confirm' } as any)
    check('界貂蝉无手牌时闭月摸2张', dcJie.hand.length === 2, `hand=${dcJie.hand.length}`)
}

{
    // 华佗：基础青囊，界华佗青囊（红色可重复）
    const baseHuatuo = getGeneralById('huatuo')!
    const jieHuatuo = getGeneralById('huatuo_jie')!
    check('基础华佗拥有青囊', baseHuatuo.skills.some(s => s.id === 'huatuo_qingnang'))
    check('界华佗拥有青囊（可重复发动）',
        jieHuatuo.skills.some(s => s.id === 'huatuo_jie_qingnang')
        && jieHuatuo.skills.some(s => s.description.includes('再次发动')))
}

{
    // 洛书版第十一批：文聘改版、界孙坚、界姜维、界孙乾
    const wenpin = getGeneralById('wenpin')!
    const wenpinJing = getGeneralById('wenpin_jing')!
    check('文聘镇卫改为转移/无效', wenpin.skills.some(s => s.id === 'wenpin_zhenwei'
        && s.description.includes('转移')))
    check('文聘-竞保留距离镇卫',
        wenpinJing.name === '文聘-竞' && wenpinJing.skills.some(s => s.id === 'wenpin_jing_zhenwei'))

    const jiangweiJie = getGeneralById('jiangwei_jie')!
    check('界姜维拥有挑衅与志继',
        jiangweiJie.name === '界姜维' && jiangweiJie.maxHp === 4
        && jiangweiJie.skills.some(s => s.id === 'jiangwei_jie_tiaoxin')
        && jiangweiJie.skills.some(s => s.id === 'jiangwei_jie_zhiji'))

    const sunqianJie = getGeneralById('sunqian_jie')!
    check('界孙乾说盟改为无中生有/过河拆桥',
        sunqianJie.name === '界孙乾'
        && sunqianJie.skills.some(s => s.id === 'sunqian_jie_shuomeng' && s.description.includes('无中生有')))

    const sunjianJie = getGeneralById('sunjian_jie')!
    check('界孙坚体力上限5、起始体力4，英魂不再开局失血',
        sunjianJie.maxHp === 5 && sunjianJie.startingHp === 4
        && sunjianJie.skills.some(s => s.id === 'sunjian_jie_yinghun' && !s.description.startsWith('游戏开始时')))

    const jushouJie = getGeneralById('jushou_jie')!
    check('界沮授体力上限3、起始体力2、开局3护甲，矢北不再开局失血',
        jushouJie.maxHp === 3 && jushouJie.startingHp === 2 && jushouJie.startingArmor === 3
        && jushouJie.skills.some(s => s.id === 'jushou_jie_shibei' && !s.description.startsWith('游戏开始时')))

    const ganningShen = getGeneralById('ganning_shen')!
    check('神甘宁体力上限6、起始体力3，魄袭不再开局失血',
        ganningShen.maxHp === 6 && ganningShen.startingHp === 3
        && ganningShen.skills.some(s => s.id === 'ganning_shen_poxi' && !s.description.startsWith('游戏开始时')))
}

{
    // 陈珪 / 谋沮授 / 承许攸：定义与乱斗池
    const chengui = getGeneralById('chengui')!
    const jushouMou = getGeneralById('jushou_mou')!
    const xuyouCheng = getGeneralById('xuyou_cheng')!
    check('陈珪3血群势力，营图+从势',
        chengui.maxHp === 3 && chengui.kingdom === 'qun'
        && chengui.skills.some(s => s.id === 'chengui_yingtu')
        && chengui.skills.some(s => s.id === 'chengui_congshi'))
    check('谋沮授3血群势力，佐军+暮往',
        jushouMou.maxHp === 3 && jushouMou.kingdom === 'qun'
        && jushouMou.skills.some(s => s.id === 'jushou_mou_zuojun')
        && jushouMou.skills.some(s => s.id === 'jushou_mou_muwang'))
    check('承许攸3血魏势力，离叛+轻袭+烬灭',
        xuyouCheng.maxHp === 3 && xuyouCheng.kingdom === 'wei'
        && xuyouCheng.skills.length === 3
        && xuyouCheng.skills.some(s => s.id === 'xuyou_cheng_lipan'))
    check('乱斗池含三名新武将',
        ['chengui', 'jushou_mou', 'xuyou_cheng'].every(id => BRAWL_POOL_IDS.includes(id)))
}

{
    // 从势（陈珪）：使用装备结算后，装备数为全场最多时陈珪摸一张
    const s = build(['chengui', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 91)
    s.deck = [
        card('cs-1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('cs-2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    const csUser = s.generals[4]
    csUser.equip.weapon = card('cs-w', 'qinggang_sword', CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    const csChen = s.generals[3]
    const csBefore = csChen.hand.length
    triggerCongshi(s, csUser)
    check('从势：装备数为全场最多时陈珪摸一张', csChen.hand.length === csBefore + 1,
        csChen.hand.length - csBefore)
}

{
    // 佐军（谋沮授）：目标摸三张，选择标记后这些牌不计入手牌上限
    const s = build(['jushou_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 92)
    s.deck = [1, 2, 3, 4].map((n) =>
        card(`zj-${n}`, BasicCardName.DODGE, CardSuit.HEART, n))
    const zjOwner = s.generals[3]
    const zjTarget = s.generals[4]
    const zjBefore = zjTarget.hand.length
    const zjOut = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'jushou_mou_zuojun', targetIndices: [4] } as any)
    check('佐军：发动成功并令目标摸三张',
        (!zjOut || !('error' in zjOut)) && zjTarget.hand.length === zjBefore + 3, zjOut)
    check('佐军：询问目标选择标记/使用', !!findPending(s, 'jushou_mou_zuojun_choose'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'tag' } as any)
    const zjTagged = zjTarget.hand.filter(c => c.zuojunTagged).length
    check('佐军：选择标记后三张牌不计入手牌上限',
        zjTagged === 3 && getHandLimit(zjTarget) >= zjTagged, { tagged: zjTagged })
    check('佐军：本阶段不能重复发动',
        !!zjOwner && !!handleUseSkill(s, HUMAN_PLAYER_ID,
            { skillId: 'jushou_mou_zuojun', targetIndices: [4] } as any)?.error)
}

{
    // 离叛（承许攸）：变更势力、摸同势力其他角色数张牌并获得额外出牌阶段
    const s = build(['huatuo'], ['xuyou_cheng', 'caocao', 'zhenji'], 93)
    s.turnSerial = 5
    s.deck = [
        card('lp-1', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('lp-2', BasicCardName.ATTACK, CardSuit.SPADE, 9),
    ]
    s.activeGeneralIndex = 0
    s.generals[3].hand = [card('lp-h', BasicCardName.ATTACK, CardSuit.CLUB, 3)]
    const lpOwner = s.generals[0]
    const lpTriggered = triggerLipanTurnEnd(s, lpOwner)
    check('离叛：回合结束可发动并询问变更势力',
        lpTriggered && !!findPending(s, 'xuyou_cheng_lipan'), queue(s))
    const lpBefore = lpOwner.hand.length
    handleRespond(s, AI_PLAYER_ID, { action: 'qun' } as any)
    check('离叛：变更势力并摸X张（X为同势力其他角色数）',
        kingdomOf(lpOwner) === 'qun' && lpOwner.hand.length === lpBefore + 1
        && lpOwner.lipanExtraPhase === true,
        { kingdom: kingdomOf(lpOwner), hand: lpOwner.hand.length - lpBefore })
    enterDiscardPhaseOrSkip(s, lpOwner)
    check('离叛：额外出牌阶段结束触发同势力反噬',
        !!findPending(s, 'xuyou_cheng_lipan_backfire')
        && findPending(s, 'xuyou_cheng_lipan_backfire')!.targetGeneralIndex === 3,
        { queue: queue(s), extra: lpOwner.lipanExtraPhase })
}

{
    // 营图（陈珪）：距离1的角色于摸牌阶段外获得牌后，询问是否抢一张再交出一张
    const s = build(['chengui', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 94)
    s.turnSerial = 1
    syncCardState(s)
    const ytGainer = s.generals[2]
    ytGainer.hand.push(card('yt-1', BasicCardName.ATTACK, CardSuit.SPADE, 4))
    syncCardState(s)
    const ytPending = findPending(s, 'chengui_yingtu')
    check('营图：相邻角色获得牌后询问',
        !!ytPending && ytPending.targetGeneralIndex === 3
        && pendingCtx(ytPending).yingtuGainerIndex === 2, queue(s))
    if (ytPending) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('营图：确认后进入抢牌询问',
            !!s.pendingResponseQueue.find(p => p.type === ResponseType.TRICK_TARGET_CARD_PICK
                && pendingCtx(p).skillId === 'chengui_yingtu'), queue(s))
    }
}

{
    // 暮往（谋沮授）：基本牌首次进入弃牌堆后收回，再次失去时弃一张牌
    const s = build(['jushou_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 95)
    s.turnSerial = 1
    const mwOwner = s.generals[3]
    const mwCard = card('mw-1', BasicCardName.ATTACK, CardSuit.HEART, 6)
    mwOwner.hand = [mwCard]
    syncCardState(s)
    mwOwner.hand = []
    s.discard.push(mwCard)
    syncCardState(s)
    check('暮往：基本牌进入弃牌堆后收回手牌',
        mwOwner.hand.some(c => c.id === 'mw-1') && mwCard.muwangTagged === true,
        mwOwner.hand.map(c => c.id))
    mwOwner.hand = mwOwner.hand.filter(c => c.id !== 'mw-1')
    mwOwner.hand.push(card('mw-2', BasicCardName.DODGE, CardSuit.DIAMOND, 3))
    s.discard.push(mwCard)
    syncCardState(s)
    check('暮往：再次失去收回的牌后弃置一张',
        !mwOwner.hand.some(c => c.id === 'mw-2') && mwOwner.muwangCardId === undefined,
        mwOwner.hand.map(c => c.id))
}

{
    // 说盟（界孙乾）：没赢时视为对孙乾使用【过河拆桥】，由对方选择拆哪张牌
    const tm = build(['sunqian_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 250)
    const tmSq = tm.generals[3]
    tmSq.hand = [
        card('sm-peach2', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('sm-attack2', BasicCardName.ATTACK, CardSuit.SPADE, 2),
    ]
    tm.generals[4].hand = [card('sm-king2', BasicCardName.ATTACK, CardSuit.SPADE, 13)]
    tm.pendingResponseQueue = [{
        type: ResponseType.SKILL_SHUOMENG_CARD,
        targetGeneralIndex: 4,
        context: { phase: 'second', firstCard: tmSq.hand[1], firstOwnerIndex: 3, atActionEnd: false },
    }]
    handleRespond(tm, HUMAN_PLAYER_ID, { cardId: 'sm-king2' } as any)
    const smPrompt = tm.pendingResponseQueue.find(
        (p) => p.type === ResponseType.TRICK_TARGET_CARD_PICK)
    check('界孙乾说盟没赢时由对方选择拆牌',
        !!smPrompt && smPrompt.targetGeneralIndex === 4
        && pendingCtx(smPrompt).targetIndex === 3,
        queue(tm))
    if (smPrompt) {
        tm.pendingResponseQueue = [smPrompt]
        handleRespond(tm, HUMAN_PLAYER_ID, { action: 'hand', cardId: 'sm-peach2' } as any)
        check('界孙乾说盟拆牌按对方选择结算',
            !tmSq.hand.some(c => c.id === 'sm-peach2') && tmSq.hand.some(c => c.id === 'sm-attack2'),
            tmSq.hand.map(c => c.id))
    }
}

{
    // 缓释（诸葛瑾）：由判定角色选择诸葛瑾的一张手牌替换判定牌
    const s = build(['sunquan', 'zhugejin', 'huatuo'], ['caocao', 'zhenji', 'machao'], 260)
    s.deck = [card('hs-judge', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const judge = s.generals[3]
    const zj = s.generals[4]
    zj.hand = [card('hs-card', BasicCardName.PEACH, CardSuit.HEART, 3)]
    check('缓释介入技能名为缓释', judgeInterveneSkillName(zj) === '缓释', judgeInterveneSkillName(zj))
    const sj = build(['sunquan', 'zhugejin_jing', 'huatuo'], ['caocao', 'zhenji', 'machao'], 261)
    const zjJing = sj.generals[4]
    check('诸葛瑾-竞缓释介入技能名为缓释',
        judgeInterveneSkillName(zjJing) === '缓释', judgeInterveneSkillName(zjJing))
    performSkillJudge(s, judge, 'ganglie', '刚烈', {
        attackerGeneralIndex: 0, ganglieSourceIndex: 3,
    })
    check('缓释判定日志写缓释',
        s.log.some(l => l.text.includes('【缓释】')),
        s.log.slice(-3).map(l => l.text))
    const hsPrompt = s.pendingResponseQueue.find(p => p.type === ResponseType.JUDGE_INTERVENE)
    check('缓释由判定角色选择诸葛瑾手牌',
        hsPrompt?.targetGeneralIndex === 3
        && pendingCtx(hsPrompt).huanshiOwnerIndex === 4, queue(s))
    if (hsPrompt) {
        const hsRes = handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'hs-card' } as any)
        // 出牌阶段外失去红色牌触发基础诸葛瑾【明哲】（锁定技，摸一张）
        check('缓释消耗诸葛瑾手牌替换判定',
            !(hsRes && 'error' in hsRes)
            && !zj.hand.some(c => c.id === 'hs-card')
            && s.log.some(l => l.text.includes('【明哲】')),
            { res: hsRes, hand: zj.hand.map(c => c.id) })
    }
    const cross = build(['sunquan', 'zhugejin', 'huatuo'], ['caocao', 'zhenji', 'machao'], 262)
    const crossJudge = cross.generals[0]
    const crossZj = cross.generals[4]
    crossZj.hand = [card('hs-cross', BasicCardName.PEACH, CardSuit.HEART, 6)]
    cross.deck = [card('hs-cross-judge', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    performSkillJudge(cross, crossJudge, 'ganglie', '刚烈', {
        attackerGeneralIndex: 3, ganglieSourceIndex: 0,
    })
    const crossPrompt = cross.pendingResponseQueue.find(p => p.type === ResponseType.JUDGE_INTERVENE)
    check('缓释可介入其他阵营角色的判定',
        !!crossPrompt && pendingCtx(crossPrompt).huanshiOwnerIndex === 4, queue(cross))

    const eq = build(['sunquan', 'zhugejin', 'huatuo'], ['caocao', 'zhenji', 'machao'], 263)
    const eqJudge = eq.generals[3]
    const eqZj = eq.generals[4]
    eqZj.hand = []
    eqZj.equip[EquipSlot.ARMOR] = card('hs-eq', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2)
    eq.deck = [card('hs-eq-judge', BasicCardName.ATTACK, CardSuit.SPADE, 4)]
    performSkillJudge(eq, eqJudge, 'ganglie', '刚烈', {
        attackerGeneralIndex: 0, ganglieSourceIndex: 3,
    })
    const eqPrompt = eq.pendingResponseQueue.find(p => p.type === ResponseType.JUDGE_INTERVENE)
    check('缓释可介入装备区有牌的诸葛瑾',
        !!eqPrompt && pendingCtx(eqPrompt).huanshiOwnerIndex === 4, queue(eq))
    if (eqPrompt) {
        const eqRes = handleRespond(eq, HUMAN_PLAYER_ID, { cardId: 'hs-eq' } as any)
        check('缓释可用装备区的牌替换判定',
            !(eqRes && 'error' in eqRes)
            && !eqZj.equip[EquipSlot.ARMOR]
            && eq.discard.some(c => c.id === 'hs-eq'), eqRes)
    }
}

{
    // 无双 / 奇袭 / 龙胆：同名同机制变体共用一份定义，避免 getSkillDefById 取首定义时文本不一致
    const variantShapes = (id: string, generalIds: string[]) => generalIds.map(gid => {
        const skill = getGeneralById(gid)?.skills.find(s => s.id === id)
        return JSON.stringify({
            name: skill?.name, description: skill?.description,
            type: skill?.type, trigger: skill?.trigger,
        })
    })
    for (const [id, generalIds] of [
        ['lvbu_wushuang', ['lvbu', 'lvbu_jie']],
        ['ganning_qixi', ['ganning', 'ganning_jie', 'ganning_jing']],
        ['zhaoyun_longdan', ['zhaoyun_jing', 'zhaoyun_sp']],
    ] as const) {
        const shapes = variantShapes(id, [...generalIds])
        check(`${id} 变体定义一致`, new Set(shapes).size === 1, shapes)
        check(`${id} 取首定义文本`, getSkillDefById(id)?.description === JSON.parse(shapes[0]).description)
    }
}

{
    // 弘援（诸葛瑾）：一次获得至少两张牌后，由诸葛瑾选择交牌角色与牌
    const s = build(['zhugejin', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 270)
    s.pendingResponseQueue = []
    const zj = s.generals[3]
    zj.hand = [
        card('hy1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('hy2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    maybeHongyuan(s, zj, 2)
    const hyConfirm = s.pendingResponseQueue.find(p => pendingCtx(p).skillId === 'zhugejin_hongyuan')
    check('弘援在一次获得两张牌后询问', !!hyConfirm, queue(s))
    if (hyConfirm) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const hyTargets = s.pendingResponseQueue.find(p => pendingCtx(p).skillId === 'zhugejin_hongyuan')
        check('弘援由诸葛瑾选择交牌角色',
            hyTargets?.type === ResponseType.SKILL_CHOOSE_TARGET
            && pendingCtx(hyTargets).multi === true, queue(s))
        if (hyTargets) {
            handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [4, 5] } as any)
            const give1 = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_GIVE_CARDS)
            check('弘援依次询问第一名角色的交牌',
                pendingCtx(give1).toIndex === 4, queue(s))
            if (give1) {
                handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['hy1'] } as any)
                const give2 = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_GIVE_CARDS)
                check('弘援继续询问第二名角色的交牌',
                    pendingCtx(give2).toIndex === 5, queue(s))
                if (give2) handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['hy2'] } as any)
                check('弘援把牌交给所选角色',
                    s.generals[4].hand.some(c => c.id === 'hy1')
                    && s.generals[5].hand.some(c => c.id === 'hy2'),
                    `4:${s.generals[4].hand.map(c => c.id)} 5:${s.generals[5].hand.map(c => c.id)}`)
            }
        }
    }
}

console.log('[3v3限技]')
{
    // 忠义：两名队友都有杀且够得着敌人时，用掉限定技让全队杀伤害+1
    const s = build(['caocao', 'zhenji', 'xiahoudun'], ['guanyu', 'machao', 'zhangfei'], 415)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    const bow = (id: string) => card(id, EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    s.generals[0].hand = [card('zy-red', TrickCardName.NEGATE, CardSuit.HEART, 2, CardCategory.TRICK)]
    s.generals[0].equip[EquipSlot.WEAPON] = bow('zy-bow0')
    for (const i of [1, 2]) {
        s.generals[i].hand = [card('zy-slash' + i, BasicCardName.ATTACK, CardSuit.SPADE, 7)]
        s.generals[i].equip[EquipSlot.WEAPON] = bow('zy-bow' + i)
    }
    aiAct(s, AI_PLAYER_ID)
    const zyTrace = takePlayTrace()
    check('忠义：队友能出杀时 AI 会发动',
        !!zyTrace?.candidates.some((c) => c.key === 'skill:zhongyi' && c.chosen),
        zyTrace?.candidates.map((c) => `${c.key}${c.chosen ? '*' : ''}`))

    // 队友手里没有杀：限定技救不了这一轮，不该空放
    const s2 = build(['caocao', 'zhenji', 'xiahoudun'], ['guanyu', 'machao', 'zhangfei'], 416)
    s2.activeGeneralIndex = 0
    s2.activePlayerFaction = Faction.COOL
    s2.attackUsedThisTurn = 0
    s2.pendingResponseQueue = []
    s2.generals[0].hand = [card('zy2-red', TrickCardName.NEGATE, CardSuit.HEART, 2, CardCategory.TRICK)]
    s2.generals[1].hand = []
    s2.generals[2].hand = []
    aiAct(s2, AI_PLAYER_ID)
    const zyTrace2 = takePlayTrace()
    check('忠义：队友无杀时不空放',
        !zyTrace2?.candidates.some((c) => c.key === 'skill:zhongyi' && c.chosen),
        zyTrace2?.candidates.map((c) => c.key))
}

{
    // 弘援（诸葛瑾-竞）：两名队友都能受益才发动，自己少摸一张、队友各摸一张
    const s = build(['caocao', 'zhenji', 'machao'], ['zhugejin_jing', 'sunquan', 'huatuo'], 417)
    for (const g of s.generals) g.hand = []
    s.deck = Array.from({ length: 12 }, (_, i) => card('hyjd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'zhugejin_jing_hongyuan' },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    const hyPrompt = s.pendingResponseQueue.find((p) =>
        p.type === ResponseType.SKILL_CHOOSE_TARGET && pendingCtx(p).skillId === 'zhugejin_jing_hongyuan')
    check('弘援：两名队友都能受益时发动', !!hyPrompt, queue(s))
    if (hyPrompt) {
        aiRespond(s, AI_PLAYER_ID)
        check('弘援：自己摸一张、两名队友各摸一张',
            s.generals[0].hand.length === 1 && s.generals[1].hand.length === 1 && s.generals[2].hand.length === 1,
            s.generals.map((g) => g.hand.length))
    }

    // 一名队友空手空城：给他摸牌会拆掉空城，只有一名受益者时不发动
    const s2 = build(['caocao', 'zhenji', 'machao'], ['zhugejin_jing', 'zhugeliang', 'sunquan'], 418)
    for (const g of s2.generals) g.hand = []
    s2.deck = Array.from({ length: 12 }, (_, i) => card('hykd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    s2.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'zhugejin_jing_hongyuan' },
    } as any]
    aiRespond(s2, AI_PLAYER_ID)
    check('弘援：不拆空手空城的队友',
        !s2.pendingResponseQueue.some((p) => pendingCtx(p).skillId === 'zhugejin_jing_hongyuan')
        && s2.generals[0].hand.length === 2,
        `${queue(s2)} hand=${s2.generals[0].hand.length} deck=${s2.deck.length} log=${JSON.stringify(s2.log.slice(-3).map(l => l.text))}`)
}

{
    // 弘援（诸葛瑾）：给牌时不塞给空手空城的队友，宁可少给一名
    const s = build(['caocao', 'zhenji', 'machao'], ['zhugejin', 'zhugeliang', 'sunquan'], 419)
    const zj = s.generals[0]
    zj.hand = [
        card('hy-skip', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('hy-give', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    s.generals[1].hand = []
    s.generals[2].hand = []
    s.pendingResponseQueue = []
    maybeHongyuan(s, zj, 2)
    for (let i = 0; i < 4; i++) {
        if (!aiRespond(s, AI_PLAYER_ID)) break
    }
    check('弘援：不把牌交给空手空城的队友',
        s.generals[1].hand.length === 0 && s.generals[2].hand.length === 1,
        `1:${s.generals[1].hand.length} 2:${s.generals[2].hand.length} ${queue(s)}`)
}

{
    // 救主：队友濒死时，失去 1 体力 + 弃 1 牌比交出一张桃更便宜
    const s = build(['caocao', 'zhenji', 'machao'], ['zhaoyun_jing', 'sunquan', 'huatuo'], 421)
    const zy = s.generals[0]
    const dying = s.generals[1]
    zy.hand = [
        card('jz-junk', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jz-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    dying.hp = 0
    s.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 0,
        context: {
            dyingGeneralIndex: 1,
            attackerGeneralIndex: 3,
            remainingAskers: [2],
            neededHp: 1,
            dyingFromDamage: true,
        },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    check('救主：优先于交桃，失去1体力弃1牌救人',
        dying.hp === 1 && zy.hp === zy.maxHp - 1 && zy.hand.some((c) => c.id === 'jz-peach'),
        `dying=${dying.hp} zy=${zy.hp}/${zy.maxHp} hand=${zy.hand.map((c) => c.id)}`)
}

{
    // 缓释：诸葛瑾有明哲时，红牌失去后能补摸一张，改判成本更低
    const s = build(['caocao', 'zhenji', 'machao'], ['zhugejin', 'sunquan', 'huatuo'], 420)
    const zj = s.generals[0]
    zj.hand = [
        card('hs-black', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('hs-red', BasicCardName.ATTACK, CardSuit.DIAMOND, 8),
    ]
    s.deck = [card('hs-judge', BasicCardName.PEACH, CardSuit.HEART, 3)]
    performSkillJudge(s, zj, 'ganglie', '刚烈', { attackerGeneralIndex: 3, ganglieSourceIndex: 0 })
    aiRespond(s, AI_PLAYER_ID)
    check('缓释：明哲红牌优先用于改判',
        !zj.hand.some((c) => c.id === 'hs-red') && zj.hand.some((c) => c.id === 'hs-black'),
        zj.hand.map((c) => c.id))
}

{
    // 界缓释：与经典缓释同一套判定介入流程，技能 id 不同也必须能触发
    const s = build(['caocao', 'zhenji', 'machao'], ['zhugejin_jing', 'sunquan', 'huatuo'], 425)
    const zj = s.generals[0]
    zj.hand = [
        card('jhs-black', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jhs-red', BasicCardName.ATTACK, CardSuit.DIAMOND, 8),
    ]
    s.deck = [card('jhs-judge', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const intervened = performSkillJudge(s, zj, 'ganglie', '刚烈', { attackerGeneralIndex: 3, ganglieSourceIndex: 0 })
    const prompted = s.pendingResponseQueue.some((p) => p.type === ResponseType.JUDGE_INTERVENE)
    aiRespond(s, AI_PLAYER_ID)
    check('界缓释：判定介入使用诸葛瑾-竞的牌',
        intervened && prompted && zj.hand.length === 1
        && s.log.some((l) => l.text.includes('发动【缓释】')),
        `intervened=${intervened} prompted=${prompted} hand=${zj.hand.map((c) => c.id)} ${queue(s)}`)
}

console.log('[斗地主飞扬]')
{
    const mk = (seed: number) => build(['caocao', 'zhenji', 'machao'], ['sunquan', 'huatuo', 'guojia'], seed)
    const feiyangPrompt = (s: any) => s.pendingResponseQueue.find((p: any) =>
        p.type === ResponseType.SKILL_PICK_CARD && pendingCtx(p).skillId === 'doudizhu_feiyang')
    const ask = (s: any) => {
        s.pendingResponseQueue = [{
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: 0,
            context: { skillId: 'doudizhu_feiyang', skillName: '飞扬' },
        }]
        aiRespond(s, AI_PLAYER_ID)
    }

    const weak = mk(422)
    const wg = weak.generals[0]
    wg.hp = 1
    wg.hand = [
        card('fy-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('fy-junk', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    wg.judgeZone = [card('fy-le', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK)]
    ask(weak)
    check('飞扬：濒死时不弃掉最后一张桃清判定', !feiyangPrompt(weak), queue(weak))

    const weak2 = mk(423)
    const wg2 = weak2.generals[0]
    wg2.hp = 1
    wg2.hand = [
        card('fy-p1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('fy-p2', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
    ]
    wg2.judgeZone = [card('fy-le2', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK)]
    ask(weak2)
    check('飞扬：多出来的桃可以拿来清判定', !!feiyangPrompt(weak2), queue(weak2))

    const safe = mk(424)
    const sg = safe.generals[0]
    sg.hp = sg.maxHp
    sg.hand = [
        card('fy-peach3', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('fy-junk3', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    sg.judgeZone = [card('fy-le3', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK)]
    ask(safe)
    check('飞扬：体力安全时用废牌清判定', !!feiyangPrompt(safe), queue(safe))
}

{
    // 界华佗青囊：弃红牌可再次发动，但每名角色每阶段限一次
    const s = build(['huatuo_jie', 'sunquan', 'guojia'], ['caocao', 'zhenji', 'machao'])
    const ht = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.COOL
    ht.hand = [
        card('qn1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('qn2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.generals[0].hp = 2
    const qnFirst = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'huatuo_qingnang', targetIndices: [0], cardIds: ['qn1'],
    } as any)
    check('界华佗青囊弃红牌回复并可再次发动',
        !(qnFirst && 'error' in qnFirst) && s.generals[0].hp === 3, qnFirst)
    const qnSame = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'huatuo_qingnang', targetIndices: [0], cardIds: ['qn2'],
    } as any)
    check('界华佗青囊每名角色每阶段限一次', !!qnSame && 'error' in qnSame, qnSame)
}

{
    // 镇卫（文聘）：另一角色成为【杀】的唯一目标时可转移
    const s = build(['wenpin', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'])
    const wp = s.generals[3]
    const victim = s.generals[5]
    victim.hp = 3
    wp.hand = [
        card('zw1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zw2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    s.generals[0].hand = [card('zw-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.deck = [card('zw-d', BasicCardName.PEACH, CardSuit.CLUB, 3)]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    const zwBefore = wp.hand.length
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'zw-slash', targetIndices: [5] } as any)
    check('镇卫在目标体力低于文聘时询问', !!findPending(s, 'wenpin_zhenwei'), queue(s))
    s.pendingResponseQueue = [findPending(s, 'wenpin_zhenwei')!].filter(Boolean)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'transfer' } as any)
    const zwPick = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_PICK_CARD)
    check('镇卫询问弃置哪张牌', !!zwPick, queue(s))
    if (zwPick) {
        s.pendingResponseQueue = [zwPick]
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zw2'] } as any)
        check('镇卫转移后文聘摸一张牌', wp.hand.length === zwBefore, `${zwBefore} -> ${wp.hand.length}`)
        check('镇卫转移后【杀】的目标改为文聘',
            s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE && p.targetGeneralIndex === 3),
            queue(s))
    }
}

{
    // 镇卫（文聘-竞）：距离光环只属于竞版，普通文聘保留转移/无效
    const s = build(['wenpin_jing', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 171)
    const attacker = s.generals[0]
    const auraOwner = s.generals[3]
    const ally = s.generals[4]
    const shielded = getAttackRange(attacker, ally, s.generals)
    check('文聘-竞镇卫光环 +1',
        shielded.modifiers.some(m => m.label === '镇卫' && m.value === 1), shielded.modifiers)
    check('文聘-竞自身不受镇卫光环',
        !getAttackRange(attacker, auraOwner, s.generals).modifiers.some(m => m.label === '镇卫'))
    check('文聘-竞拥有独立镇卫 id', generalHasSkill(auraOwner, 'wenpin_jing_zhenwei'))
    check('文聘-竞镇卫 id 不参与 _jing_ 归一',
        skillBaseId('wenpin_jing_zhenwei') === 'wenpin_jing_zhenwei')
    check('文聘-竞不拥有转移镇卫', !generalHasSkill(auraOwner, 'wenpin_zhenwei'))

    const base = build(['wenpin', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 172)
    const baseShielded = getAttackRange(base.generals[0], base.generals[4], base.generals)
    check('普通文聘不再提供距离光环',
        !baseShielded.modifiers.some(m => m.label === '镇卫'), baseShielded.modifiers)
    check('普通文聘保留转移镇卫', generalHasSkill(base.generals[3], 'wenpin_zhenwei'))
    check('普通文聘不拥有竞版镇卫', !generalHasSkill(base.generals[3], 'wenpin_jing_zhenwei'))
}

{
    // 挑衅（界姜维）：可选择攻击范围外的角色，但对方不能出杀
    const s = build(['jiangwei_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'])
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'jiangwei_tiaoxin', targetIndices: [0],
    } as any)
    check('界姜维挑衅可选攻击范围外的角色', !(res && 'error' in res), res)
    const tx = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_TIAOXIN_RESPONSE)
    check('界姜维挑衅标记范围外不能出杀', pendingCtx(tx).tiaoxinCanSlash === false, tx?.context)
    const bad = handleRespond(s, AI_PLAYER_ID, { cardId: 'not-there' } as any)
    check('界姜维挑衅：范围外出杀被拒', !!bad && 'error' in bad, bad)
}

{
    // 挑衅（界姜维）：目标出【杀】时按其【无双】要求两张【闪】
    const s = build(['jiangwei_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'lvbu_jie'], 266)
    const lj = s.generals[2]
    lj.hand = [card('tx-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.activeGeneralIndex = 3
    // 回合外响应出的【杀】不受出牌阶段次数限制
    s.attackUsedThisTurn = 5
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'jiangwei_tiaoxin', targetIndices: [2],
    } as any)
    const prompt = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_TIAOXIN_RESPONSE)
    check('挑衅：相邻武将达到出杀条件', !(res && 'error' in res) && !!prompt, res)
    if (prompt) {
        const respondRes = handleRespond(s, AI_PLAYER_ID, { cardId: 'tx-slash' } as any)
        const dodge = s.pendingResponseQueue.find(p => p.type === ResponseType.DODGE)
        check('挑衅目标【杀】计入无双，需两张【闪】',
            !(respondRes && 'error' in respondRes) && pendingCtx(dodge).requiredDodges === 2,
            respondRes ?? dodge?.context)
        check('挑衅回合外的【杀】不受次数限制且不计入次数',
            s.attackUsedThisTurn === 5, s.attackUsedThisTurn)
        check('挑衅目标出的【杀】进入弃牌堆', s.discard.some(c => c.id === 'tx-slash'))
    }
}

{
    // 挑衅：目标出的【杀】走完整用牌管线（烈弓等技能生效）
    const s = build(['jiangwei_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'huangzhong_jie'], 267)
    s.generals[2].hand = [card('tx-liegong', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    s.activeGeneralIndex = 3
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'jiangwei_tiaoxin', targetIndices: [2] } as any)
    const prompt = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_TIAOXIN_RESPONSE)
    check('挑衅：烈弓角色达到出杀条件', !!prompt)
    if (prompt) {
        const r = handleRespond(s, AI_PLAYER_ID, { cardId: 'tx-liegong' } as any)
        check('挑衅目标出【杀】走完整管线（触发烈弓）',
            !(r && 'error' in r)
            && s.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'huangzhong_liegong'),
            r)
    }
}

{
    // 刚烈（夏侯惇）：基础与竞版各只发起一次询问，竞版优先
    const jing = build(['caocao', 'zhenji', 'machao'], ['xiahoudun_jing', 'sunquan', 'huatuo'], 264)
    const xdj = jing.generals[0]
    jing.deck = [card('gl-j1', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    dealDamage(jing, jing.generals[3], xdj, 1)
    const jingPrompts = jing.pendingResponseQueue.filter(p =>
        p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && pendingCtx(p).skillId === 'xiahoudun_jing_ganglie')
    check('竞夏侯惇刚烈只询问一次且不叠基础版',
        jingPrompts.length === 1
        && !jing.pendingResponseQueue.some(p =>
            pendingCtx(p).skillId === 'xiahoudun_ganglie'),
        jing.pendingResponseQueue.map(p => pendingCtx(p).skillId))

    const base = build(['caocao', 'zhenji', 'machao'], ['xiahoudun', 'sunquan', 'huatuo'], 265)
    const xdb = base.generals[0]
    base.deck = [card('gl-b1', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    dealDamage(base, base.generals[3], xdb, 1)
    const basePrompts = base.pendingResponseQueue.filter(p =>
        p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && pendingCtx(p).skillId === 'xiahoudun_ganglie')
    check('基础夏侯惇刚烈仍只询问基础版',
        basePrompts.length === 1
        && !base.pendingResponseQueue.some(p =>
            pendingCtx(p).skillId === 'xiahoudun_jing_ganglie'),
        base.pendingResponseQueue.map(p => pendingCtx(p).skillId))
}

{
    // 郭嘉遗计与贾诩帷幕的界限版本独立
    const baseGuojia = getGeneralById('guojia')!
    const jieGuojia = getGeneralById('guojia_jie')!
    check('郭嘉遗计分家为独立技能',
        baseGuojia.skills.some(s => s.id === 'guojia_yiji')
        && jieGuojia.skills.some(s => s.id === 'guojia_jie_yiji'))
}

console.log('[第四类：界限突破效果]')
{
    // 帷幕②（界贾诩）：自己回合内受到伤害时防止并摸2倍
    const base = build(['jiaxu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    base.activeGeneralIndex = 3
    const jxBase = base.generals[3]
    jxBase.hp = 3
    dealDamage(base, null, jxBase, 1)
    check('基础贾诩帷幕不防止回合内伤害', jxBase.hp === 2, `hp=${jxBase.hp}`)

    const jie = build(['jiaxu_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    jie.activeGeneralIndex = 3
    const jxJie = jie.generals[3]
    jxJie.hp = 3
    jxJie.hand = []
    jie.deck = Array.from({ length: 6 }, (_, i) => card('wmd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    dealDamage(jie, null, jxJie, 1)
    check('界贾诩帷幕②防止伤害并摸2张', jxJie.hp === 3 && jxJie.hand.length === 2, `hp=${jxJie.hp} hand=${jxJie.hand.length}`)
}

{
    // 激昂②（界孙策）：失去1点体力，获得因弃置进入弃牌堆的红色【杀】
    const s = build(['sunce_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const sc = s.generals[3]
    sc.hp = 4
    sc.hand = []
    const redSlash = card('jj1', BasicCardName.ATTACK, CardSuit.HEART, 7)
    s.discard = [redSlash]
    triggerJiangJieDiscard(s, [redSlash])
    const pend = findPending(s, 'sunce_jiang_jie')
    check('界孙策激昂②触发询问', !!pend, queue(s))

    const s2 = build(['sunce', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const sc2 = s2.generals[3]
    const redSlash2 = card('jj2', BasicCardName.ATTACK, CardSuit.HEART, 8)
    s2.discard = [redSlash2]
    triggerJiangJieDiscard(s2, [redSlash2])
    check('基础孙策没有激昂②', !findPending(s2, 'sunce_jiang_jie'))
}

{
    // 魂姿②（界孙策）：觉醒回合的结束阶段选择摸两张或回复1点体力
    const s = build(['sunce_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    s.activeGeneralIndex = 3
    const sc = s.generals[3]
    sc.hp = 2
    sc.hand = []
    sc.hunziEndChoice = true
    s.deck = Array.from({ length: 6 }, (_, i) => card('hzd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    finishTurn(s)
    const pend = findPending(s, 'sunce_hunzi_end')
    check('魂姿②在结束阶段给出选项', !!pend, queue(s))
    const handBefore = sc.hand.length
    if (pend) handleRespond(s, HUMAN_PLAYER_ID, { skillId: 'sunce_hunzi_end', action: 'draw' } as any)
    check('魂姿②选择摸两张牌', sc.hand.length === handBefore + 2, `hand=${sc.hand.length}`)
}

{
    // 观星②（界诸葛亮）：全部置底后本回合结束阶段可再次观星
    const s = build(['zhugeliang_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const zg = s.generals[3]
    s.deck = Array.from({ length: 5 }, (_, i) => card('gx' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    const viewed = s.deck.splice(0, 5)
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_GUANXING_ARRANGE,
        targetGeneralIndex: 3,
        context: { guanxingCards: viewed },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { topCardIds: [], bottomCardIds: viewed.map(c => c.id) } as any)
    check('界诸葛亮全部置底后获得再次观星', zg.guanxingEndAgain === true && s.deck.length === 5)
}

{
    // 完杀②（界贾诩）：濒死期间其他角色的非锁定技失效
    const jie = build(['jiaxu_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    jie.activeGeneralIndex = 3
    jie.generals[0].hp = 0
    jie.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 4,
        context: { dyingGeneralIndex: 0, attackerGeneralIndex: 3, remainingAskers: [], neededHp: 1 },
    }]
    const res = handleRespond(jie, HUMAN_PLAYER_ID, { action: 'jijiu', cardId: 'x' } as any)
    check('完杀②压制其他角色的非锁定技', !!res && 'error' in res && res.error.includes('完杀'), res)

    const base = build(['jiaxu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    base.activeGeneralIndex = 3
    base.generals[0].hp = 0
    base.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE_ASK,
        targetGeneralIndex: 4,
        context: { dyingGeneralIndex: 0, attackerGeneralIndex: 3, remainingAskers: [], neededHp: 1 },
    }]
    const resBase = handleRespond(base, HUMAN_PLAYER_ID, { action: 'jijiu', cardId: 'x' } as any)
    check('基础贾诩不压制技能（仅限制桃）', !resBase || !String((resBase as any).error ?? '').includes('完杀'), resBase)
}

{
    // 乱武②（界贾诩）：结算结束后可视为使用一张无距离限制的【杀】
    const s = build(['jiaxu_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_LUANWU_EXTRA_SLASH,
        targetGeneralIndex: 3,
        context: { candidateIndices: [0, 1, 2] },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('乱武②可视为使用无距离限制的【杀】',
        s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE))
}

{
    // 明策②（界陈宫）：选择摸牌时陈宫与其各摸一张
    const s = build(['chengong_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const cg = s.generals[3]
    const receiver = s.generals[0]
    cg.hand = []
    receiver.hand = []
    s.deck = Array.from({ length: 6 }, (_, i) => card('mcd' + i, BasicCardName.PEACH, CardSuit.CLUB, 3))
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 0,
        context: { skillId: 'chengong_mingce', skillName: '明策', mingceSlashTargetIndex: -1, mingceFromIndex: 3 },
    }]
    handleRespond(s, AI_PLAYER_ID, { action: 'mingce_draw' } as any)
    check('界陈宫明策双方各摸一张', cg.hand.length === 1 && receiver.hand.length === 1,
        `cg=${cg.hand.length} receiver=${receiver.hand.length}`)
}

{
    // 断粮②（界徐晃）：对手牌数不少于自己的角色无距离限制
    const jie = build(['xuhuang_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const xhJie = jie.generals[3]
    xhJie.hand = Array.from({ length: 4 }, (_, i) => card('dl' + i, BasicCardName.ATTACK, CardSuit.SPADE, 7))
    jie.generals[0].hand = Array.from({ length: 4 }, (_, i) => card('dd' + i, BasicCardName.DODGE, CardSuit.HEART, 2))
    const jieRes = handleUseSkill(jie, HUMAN_PLAYER_ID, { skillId: 'xuhuang_jie_duanliang', targetIndices: [0], cardIds: ['dl0'] } as any)
    check('界徐晃断粮对手牌不少于自己的角色无距离限制', !(jieRes && 'error' in jieRes), jieRes)

    const base = build(['xuhuang_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const xh = base.generals[3]
    xh.hand = Array.from({ length: 4 }, (_, i) => card('dm' + i, BasicCardName.ATTACK, CardSuit.SPADE, 7))
    base.generals[0].hand = Array.from({ length: 2 }, (_, i) => card('dn' + i, BasicCardName.DODGE, CardSuit.HEART, 2))
    const baseRes = handleUseSkill(base, HUMAN_PLAYER_ID, { skillId: 'xuhuang_jie_duanliang', targetIndices: [0], cardIds: ['dm0'] } as any)
    check('界徐晃断粮对手牌少于自己的角色仍受距离限制', !!baseRes && 'error' in baseRes && baseRes.error.includes('距离'), baseRes)
}

{
    // 集智②（界黄月英）：摸到的基本牌可弃置换取手牌上限+1
    const jie = build(['huangyueying_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const hyyJie = jie.generals[3]
    hyyJie.hand = [card('jc1', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' })]
    jie.generals[0].hand = [card('jct', BasicCardName.DODGE, CardSuit.HEART, 2)]
    jie.deck = [card('jcd1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    handleUseCard(jie, HUMAN_PLAYER_ID, { cardId: 'jc1', targetIndices: [0] } as any)
    check('界黄月英集智②摸到基本牌可弃置换上限', !!findPending(jie, 'huangyueying_jizhi'), queue(jie))

    const base = build(['huangyueying', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const hyy = base.generals[3]
    hyy.hand = [card('jc2', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' })]
    base.generals[0].hand = [card('jcu', BasicCardName.DODGE, CardSuit.HEART, 2)]
    base.deck = [card('jcd2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    handleUseCard(base, HUMAN_PLAYER_ID, { cardId: 'jc2', targetIndices: [0] } as any)
    check('基础黄月英集智无②选项', !findPending(base, 'huangyueying_jizhi'), queue(base))
}

{
    // 激昂②（界孙策）：确认后失去1点体力并获得该牌
    const s = build(['sunce_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'])
    const sc = s.generals[3]
    sc.hp = 4
    sc.hand = []
    const redSlash = card('jj3', BasicCardName.ATTACK, CardSuit.DIAMOND, 9)
    s.discard = [redSlash]
    triggerJiangJieDiscard(s, [redSlash])
    handleRespond(s, HUMAN_PLAYER_ID, { skillId: 'sunce_jiang_jie', action: 'confirm' } as any)
    check('界孙策激昂②失去1点体力并获得该牌',
        sc.hp === 3 && sc.hand.some(c => c.id === 'jj3') && !s.discard.some(c => c.id === 'jj3'),
        `hp=${sc.hp} hand=${sc.hand.map(c => c.id).join(',')}`)
}

console.log('[述志]')
{
    const s = build(['caocao_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 61)
    const cc = s.generals[3]
    cc.hand = [
        card('sz1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('sz2', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    s.generals[0].hand = [card('sz3', BasicCardName.ATTACK, CardSuit.CLUB, 8)]
    triggerShuzhiChoose(s)
    const prompt = findPending(s, 'caocao_jie_shuzhi')
    check('开局询问述志', !!prompt, queue(s))
    check('述志不可放弃', pendingCtx(prompt).mandatory === true)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'qingzheng' } as any)
    check('述志可选择清正', cc.shuzhiLimited === 'caocao_jie_qingzheng')
    check('述志询问已结算', !findPending(s, 'caocao_jie_shuzhi'), queue(s))
}

{
    const s = build(['sunquan', 'huatuo', 'guojia'], ['caocao_jie', 'zhenji', 'xiahoudun'], 67)
    const cc = s.generals[0]
    cc.hand = [
        card('sz4', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('sz5', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    s.generals[3].hand = [card('sz6', BasicCardName.DODGE, CardSuit.CLUB, 3)]
    triggerShuzhiChoose(s)
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    check('述志不可放弃，放弃时默认保留奸雄', cc.shuzhiLimited === 'caocao_jie_jianxiong', cc.shuzhiLimited)
}

{
    const s = build(['sunquan', 'huatuo', 'guojia'], ['caocao_jie', 'zhenji', 'xiahoudun'], 68)
    const cc = s.generals[0]
    cc.hand = [
        card('sz7', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('sz8', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    s.generals[3].hand = [card('sz9', BasicCardName.DODGE, CardSuit.CLUB, 3)]
    triggerShuzhiChoose(s)
    aiAct(s, AI_PLAYER_ID)
    check('规则 AI 会自动完成述志', !!cc.shuzhiLimited && !findPending(s, 'caocao_jie_shuzhi'),
        `${cc.shuzhiLimited} ${queue(s)}`)
}

{
    // 统率三军：述志尚未结算时先完成让先/行动单元选择，述志结算后回合要能继续
    const s = build(['caocao_jie', 'sunquan', 'huatuo'], ['guojia', 'xiahoudun', 'zhenji'], 69)
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = -1
    s.roundState = {
        roundNumber: 0, firstMover: Faction.COOL, waitingForYield: true, currentActionStep: 0,
    }
    s.deck = Array.from({ length: 10 }, (_, i) => card('szd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    triggerShuzhiChoose(s)
    handleYieldChoice(s, AI_PLAYER_ID, false)
    const unitChoice = chooseActionUnit(s, AI_PLAYER_ID, ActionUnitType.COMMANDER)
    check('述志未结算也能选择行动单元', !unitChoice || !('error' in unitChoice), unitChoice)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'jianxiong' } as any)
    check('述志结算后继续已选中的回合',
        s.activeGeneralIndex === 1 && String(s.turnPhase) === TurnPhase.ACTION && s.generals[1].hand.length === 2,
        `active=${s.activeGeneralIndex} phase=${s.turnPhase} hand=${s.generals[1].hand.length} ${queue(s)}`)
}

{
    const s = build(['caocao_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 62)
    const cc = s.generals[3]
    cc.hand = [card('qz1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[0].hand = [card('qz2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    triggerQingzheng(s, cc)
    check('未使用的限定清正仍可发动', !!findPending(s, 'caocao_jie_qingzheng'), queue(s))
    s.pendingResponseQueue = []
    cc.shuzhiLimited = 'caocao_jie_qingzheng'
    cc.usedLimitedSkills = ['caocao_jie_qingzheng']
    triggerQingzheng(s, cc)
    check('限定清正用过后不再询问', !findPending(s, 'caocao_jie_qingzheng'), queue(s))
}

{
    const s = build(['caocao_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 63)
    const cc = s.generals[3]
    cc.shuzhiLimited = 'caocao_jie_jianxiong'
    cc.usedLimitedSkills = []
    s.deck = [card('jx1', BasicCardName.PEACH, CardSuit.HEART, 5)]
    dealDamage(s, s.generals[0], cc, 1, 'dmg1')
    check('限定奸雄首次可发动', !!findPending(s, 'caocao_jianxiong'), queue(s))
    const jx = findPending(s, 'caocao_jianxiong')
    if (jx) {
        s.pendingResponseQueue = [jx]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    }
    check('奸雄发动后标记限定技已用', cc.usedLimitedSkills.includes('caocao_jie_jianxiong'), cc.usedLimitedSkills)
    s.pendingResponseQueue = []
    dealDamage(s, s.generals[0], cc, 1, 'dmg2')
    check('限定奸雄用过后不再询问', !findPending(s, 'caocao_jianxiong'), queue(s))
}

{
    const s = build(['zhangliao_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 64)
    const zl = s.generals[3]
    zl.hand = []
    s.generals[0].hand = [card('tx1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.deck = [card('txd1', BasicCardName.PEACH, CardSuit.HEART, 1), card('txd2', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'zhangliao_tuxi', skillName: '突袭', skipAction: false },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [0] } as any)
    check('突袭直接获得选定目标的手牌', zl.hand.some(c => c.id === 'tx1'), zl.hand.map(c => c.id))
    check('突袭不再二次询问目标', !s.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_TUXI_CHOOSE), queue(s))
    check('界张辽按已选目标数少摸并补摸', zl.hand.length === 2, zl.hand.map(c => c.id))
    check('突袭后进入出牌阶段', s.turnPhase === TurnPhase.ACTION)
}

{
    const s = build(['zhangliao', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 65)
    const zl = s.generals[3]
    zl.hand = []
    s.generals[0].hand = [card('tx2', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    s.deck = [card('txd3', BasicCardName.PEACH, CardSuit.HEART, 1)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'zhangliao_tuxi', skillName: '突袭', skipAction: false },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [0] } as any)
    check('基础张辽放弃摸牌不补摸', zl.hand.length === 1 && zl.hand[0].id === 'tx2', zl.hand.map(c => c.id))
}

{
    const s = build(['sunjian', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 66)
    const sj = s.generals[3]
    sj.hp = 4
    sj.usedLimitedSkills = []
    s.pendingResponseQueue = [
        {
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: 3,
            context: { skillId: 'sunjian_wulie', skillName: '武烈', endPhaseSkill: true, targetSelectOnActivate: true, maxTargets: 3 },
        },
        { type: ResponseType.SKILL_ACTIVATE_CONFIRM, targetGeneralIndex: 0, context: { skillId: 'dummy' } },
    ]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [1] } as any)
    check('武烈只给选定角色“烈”',
        s.generals[1].lieMarks === 1 && !s.generals[0].lieMarks && !s.generals[2].lieMarks,
        s.generals.map(g => g.lieMarks ?? 0))
    check('武烈按目标数失去体力', sj.hp === 3, sj.hp)
    check('武烈标记限定技已用', sj.usedLimitedSkills.includes('sunjian_wulie'), sj.usedLimitedSkills)
}

console.log('[技能发动时一并选目标/选牌]')
{
    // 陷嗣（刘封）：确认时已选好目标 → 直接结算，不再弹出选目标询问
    const s = build(['liufeng_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 67)
    const lf = s.generals[3]
    lf.hand = []
    s.generals[0].hand = [card('xs1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'liufeng_xiansi', skillName: '陷嗣' },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [0] } as any)
    check('陷嗣直接结算选定目标', (lf.generalPile?.length ?? 0) === 1, lf.generalPile?.map(c => c.id))
    check('陷嗣不再二次询问目标',
        !s.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_CHOOSE_TARGET), queue(s))
}

{
    // 巧变（张郃）：确认时已选好手牌 → 直接弃置并跳过阶段
    const s = build(['zhanghe_jing', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 68)
    const zh = s.generals[3]
    zh.hand = [card('qb1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.deck = [card('qbd1', BasicCardName.PEACH, CardSuit.CLUB, 4), card('qbd2', BasicCardName.PEACH, CardSuit.CLUB, 5)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'zhanghe_qiaobian', skillName: '巧变', qiaobianPhase: 'draw', qiaobianSkipAction: false },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['qb1'] } as any)
    check('巧变直接用已选牌弃置', s.discard.some((c: any) => c.id === 'qb1'), s.discard.map((c: any) => c.id))
    check('巧变不再二次询问选牌',
        !s.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_PICK_CARD), queue(s))
}

{
    // 视图层声明：界面据此在“是否发动”时就允许点角色/手牌
    const s = build(['zhangliao', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 69)
    s.generals[0].hand = [card('vt1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'zhangliao_tuxi', skillName: '突袭' },
    }]
    const view = toClientView(s, HUMAN_PLAYER_ID) as any
    const ctx = view.pendingResponse?.context ?? {}
    check('突袭询问声明可提前选目标',
        ctx.targetSelectOnActivate === true && ctx.targetCandidates?.includes(0), ctx)
    check('突袭询问给出目标数上限', ctx.maxTargets === 2, ctx.maxTargets)

    const s2 = build(['zhanghe_jing', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 70)
    s2.generals[3].hand = [card('vt2', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s2.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'zhanghe_qiaobian', skillName: '巧变', qiaobianPhase: 'draw' },
    }]
    const ctx2 = ((toClientView(s2, HUMAN_PLAYER_ID) as any).pendingResponse?.context) ?? {}
    check('巧变询问声明可提前选牌',
        ctx2.cardSelectOnActivate === true && ctx2.maxCards === 1, ctx2)
}

{
    // 下书（阚泽）：确认时选好受牌者 → 直接交牌
    const s = build(['kanze', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 71)
    const kz = s.generals[3]
    kz.hand = [
        card('xs1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('xs2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    s.generals[0].hand = []
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'kanze_xiashu', skillName: '下书' },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [0] } as any)
    check('下书直接把所有手牌交给选定角色', s.generals[0].hand.length === 2, s.generals[0].hand.map((c: any) => c.id))
    check('下书不再二次询问目标',
        !s.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_CHOOSE_TARGET), queue(s))
}

{
    // 推锋（李通）：确认时选好手牌 → 直接置于武将牌上
    const s = build(['litong', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 72)
    const lt = s.generals[3]
    lt.hand = [card('tf1', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'litong_tuifeng', skillName: '推锋' },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['tf1'] } as any)
    check('推锋直接用已选牌置于武将牌上',
        (lt.generalPile ?? []).some((c: any) => c.id === 'tf1'), lt.generalPile?.map((c: any) => c.id))
    check('推锋不再二次询问选牌',
        !s.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_PICK_CARD), queue(s))
}

{
    // 天香（洛书版）：确认时同时给出♥牌与转移目标 → 不再二次询问
    const s = build(['xiaoqiao', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 74)
    const xq = s.generals[3]
    xq.hand = [card('txh', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'xiaoqiao_tianxiang', skillName: '天香', damageAmount: 1, attackerIndex: 0 },
    }]
    const txCtx = ((toClientView(s, HUMAN_PLAYER_ID) as any).pendingResponse?.context) ?? {}
    check('天香询问声明可提前选牌与目标',
        txCtx.cardSelectOnActivate === true && txCtx.targetSelectOnActivate === true, txCtx)
    check('天香候选牌只列♥',
        Array.isArray(txCtx.candidateCardIds) && txCtx.candidateCardIds.length === 1
        && txCtx.candidateCardIds[0] === 'txh', txCtx.candidateCardIds)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['txh'], targetIndices: [0] } as any)
    check('天香弃掉所选的♥牌', s.discard.some((c: any) => c.id === 'txh'), s.discard.map((c: any) => c.id))
    check('天香直接进入转移后续选择',
        s.pendingResponseQueue[0]?.type === ResponseType.SKILL_TIANXIANG_LUOSHU_OPTION, queue(s))
    check('天香不再二次询问转移目标',
        !s.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_TIANXIANG_CHOOSE), queue(s))
}

{
    // 强识（界张松）：确认时选好目标 → 直接观看并记录类别
    const s = build(['zhangsong_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 75)
    const zs = s.generals[3]
    s.generals[0].hand = [card('qs1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'zhangsong_qiangshi', skillName: '强识' },
    }]
    const qsCtx = ((toClientView(s, HUMAN_PLAYER_ID) as any).pendingResponse?.context) ?? {}
    check('强识询问声明可提前选目标', qsCtx.targetSelectOnActivate === true, qsCtx)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [0] } as any)
    check('强识观看手牌后由张松选择展示的牌',
        s.pendingResponseQueue[0]?.type === ResponseType.SKILL_PICK_CARD, queue(s))
    check('强识展示候选为该角色的手牌',
        ((s.pendingResponseQueue[0]?.context as any)?.candidateCardIds ?? [])[0] === 'qs1',
        (s.pendingResponseQueue[0]?.context as any)?.candidateCardIds)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['qs1'] } as any)
    check('强识展示所选牌并记录类别', zs.qiangshiCategory === CardCategory.BASIC, zs.qiangshiCategory)
    check('强识不再二次询问目标',
        !s.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_CHOOSE_TARGET), queue(s))
}

{
    // 献图（界张松）：选项询问上先选好交牌 → 摸牌后直接交出
    const s = build(['zhangsong_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 76)
    const zs = s.generals[3]
    zs.hand = [card('xt1', BasicCardName.ATTACK, CardSuit.SPADE, 3), card('xt2', BasicCardName.DODGE, CardSuit.HEART, 4)]
    s.deck = [card('xtd1', BasicCardName.PEACH, CardSuit.CLUB, 5), card('xtd2', BasicCardName.PEACH, CardSuit.CLUB, 6)]
    const before = s.generals[0].hand.length
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: {
            skillId: 'zhangsong_xiantu', skillName: '献图', xiantuTargetIndex: 0,
            options: [{ action: 'one', label: '摸一张' }, { action: 'two', label: '摸两张' }],
        },
    }]
    const xtCtx = ((toClientView(s, HUMAN_PLAYER_ID) as any).pendingResponse?.context) ?? {}
    check('献图选项询问声明可提前选交牌', xtCtx.cardSelectOnActivate === true, xtCtx)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'two', cardIds: ['xt1', 'xt2'] } as any)
    check('献图把已选牌直接交给目标', s.generals[0].hand.length === before + 2,
        { before, after: s.generals[0].hand.length })
    check('献图不再二次询问选牌',
        !s.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_PICK_CARD), queue(s))
}

{
    // 燕语（夏侯氏）：结束阶段询问本身就是“点目标即结算”
    const s = build(['xiahoushi', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 77)
    const yyTarget = s.generals[0]
    s.deck = [card('yyd1', BasicCardName.PEACH, CardSuit.CLUB, 5), card('yyd2', BasicCardName.PEACH, CardSuit.CLUB, 6)]
    const before = yyTarget.hand.length
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: 3,
        context: {
            skillId: 'xiahoushi_yanyu_end', skillName: '燕语',
            description: '令一名男性角色摸两张牌', candidateIndices: [0, 1, 2, 4, 5],
        },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('燕语点选目标即结算摸牌', yyTarget.hand.length === before + 2,
        { before, after: yyTarget.hand.length })
}

console.log('[好施与缔盟（界鲁肃）]')
{
    // 好施：给牌后记录受益者，受益者成为普通锦囊牌的目标后可交给鲁肃一张手牌
    const s = build(['lusu_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 90)
    const lsj = s.generals[3]
    const hsBeneficiary = s.generals[4]
    lsj.hand = [
        card('lj1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('lj2', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    hsBeneficiary.hand = []
    s.generals[1].hand = [card('ljb1', BasicCardName.PEACH, CardSuit.CLUB, 1), card('ljb2', BasicCardName.PEACH, CardSuit.CLUB, 2)]
    s.generals[2].hand = [card('ljc1', BasicCardName.PEACH, CardSuit.CLUB, 3), card('ljc2', BasicCardName.PEACH, CardSuit.CLUB, 4)]
    s.generals[0].hand = [card('ljd1', BasicCardName.PEACH, CardSuit.DIAMOND, 5), card('ljd2', BasicCardName.PEACH, CardSuit.DIAMOND, 6), card('ljd3', BasicCardName.PEACH, CardSuit.DIAMOND, 7)]
    s.generals[5].hand = [card('lje1', BasicCardName.PEACH, CardSuit.SPADE, 8), card('lje2', BasicCardName.PEACH, CardSuit.SPADE, 9), card('lje3', BasicCardName.PEACH, CardSuit.SPADE, 1)]
    s.deck = [
        card('ljd5', BasicCardName.PEACH, CardSuit.SPADE, 2),
        card('ljd6', BasicCardName.PEACH, CardSuit.SPADE, 3),
        card('ljd7', BasicCardName.PEACH, CardSuit.SPADE, 4),
        card('ljd8', BasicCardName.PEACH, CardSuit.SPADE, 5),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'lusu_jie_haoshi', skillName: '好施' },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const hsGive = s.pendingResponseQueue[0]
    check('好施（界）唯一最少目标时直接进入选牌',
        hsGive?.type === ResponseType.SKILL_PICK_CARD && pendingCtx(hsGive).haoshiReceiverIndex === 4,
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: lsj.hand.slice(-3).map(c => c.id) } as any)
    check('好施（界）交出指定张数', hsBeneficiary.hand.length === 3, hsBeneficiary.hand.length)
    check('好施（界）记录受益者', lsj.haoshiGuardReceiver === 4, lsj.haoshiGuardReceiver)

    // 鲁肃使用【杀】指定受益者 → 触发反哺询问
    lsj.hand.push(card('ljslash', BasicCardName.ATTACK, CardSuit.SPADE, 7))
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ljslash', targetIndices: [4] } as any)
    const guardAsk = findPending(s, 'lusu_jie_haoshi_guard')
    check('成为【杀】的目标后询问反哺', !!guardAsk, queue(s))
    {
        const ownerHand = lsj.hand.length
        s.pendingResponseQueue = [guardAsk!]
        // 反哺由受益者（同为暖方，玩家座位）决定是否交牌
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('反哺交给鲁肃一张手牌',
            lsj.hand.length === ownerHand + 1 && hsBeneficiary.hand.length === 2,
            `${ownerHand} -> ${lsj.hand.length}, 受益者 ${hsBeneficiary.hand.length}`)
    }
}

{
    // 缔盟（界）：交换手牌不立即弃牌，代价延后到本阶段结束
    const s = build(['lusu_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 91)
    const lsj = s.generals[3]
    const dmRich = s.generals[4]
    const dmPoor = s.generals[5]
    lsj.hand = [
        card('dm1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('dm2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('dm3', BasicCardName.ATTACK, CardSuit.CLUB, 5),
    ]
    dmRich.hand = [
        card('dmr1', BasicCardName.PEACH, CardSuit.CLUB, 1),
        card('dmr2', BasicCardName.PEACH, CardSuit.CLUB, 2),
        card('dmr3', BasicCardName.PEACH, CardSuit.CLUB, 3),
    ]
    dmPoor.hand = [card('dmp1', BasicCardName.DODGE, CardSuit.DIAMOND, 9)]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    const dmRes = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'lusu_jie_dimeng', targetIndices: [4, 5],
    } as any)
    check('缔盟（界）可以发动', !(dmRes && 'error' in dmRes), dmRes)
    check('缔盟（界）交换双方手牌',
        dmRich.hand.length === 1 && dmPoor.hand.length === 3,
        `${dmRich.hand.length}/${dmPoor.hand.length}`)
    check('缔盟（界）发动时不立即弃牌', lsj.hand.length === 3, lsj.hand.length)
    check('缔盟（界）记录延后弃牌数', lsj.dimengDebt === 2, lsj.dimengDebt)
    lsj.hand.push(card('dm9', BasicCardName.PEACH, CardSuit.HEART, 1))
    enterDiscardPhaseOrSkip(s, lsj)
    check('缔盟（界）阶段结束时弃置等量牌', lsj.hand.length === 2, lsj.hand.length)
    check('缔盟（界）代价结算后清零', (lsj.dimengDebt ?? 0) === 0, lsj.dimengDebt)
}

{
    // 好施（界）：自己下个回合开始时受益者标记作废
    const s = build(['lusu_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 92)
    const lsj = s.generals[3]
    lsj.haoshiGuardReceiver = 0
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    runTurnStart(s)
    check('好施（界）受益者标记在自己回合开始时作废',
        lsj.haoshiGuardReceiver === undefined, lsj.haoshiGuardReceiver)
}

console.log('[晏如（费祎）]')
{
    // 奇数：先摸三张，再弃置至少半数
    const s = build(['feiyi', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 93)
    const fy = s.generals[3]
    fy.hand = [
        card('yr1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('yr2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('yr3', BasicCardName.ATTACK, CardSuit.CLUB, 5),
    ]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 6 }, (_, i) => card('yrd' + i, BasicCardName.PEACH, CardSuit.SPADE, (i % 9) + 1))
    const oddRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'feiyi_yanru' } as any)
    check('晏如奇数形态可以发动', !(oddRes && 'error' in oddRes), oddRes)
    check('晏如奇数形态先摸三张', fy.hand.length === 6, fy.hand.length)
    check('晏如询问弃置至少半数', !!findPending(s, 'feiyi_yanru_discard'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: fy.hand.slice(0, 3).map(c => c.id) } as any)
    check('晏如奇数形态弃置后剩三张', fy.hand.length === 3, fy.hand.length)
    const oddAgain = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'feiyi_yanru' } as any)
    check('晏如奇数形态本阶段限一次', !!(oddAgain && 'error' in oddAgain), oddAgain)
}

{
    // 偶数：先弃置至少半数，再摸三张
    const s = build(['feiyi', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 94)
    const fy = s.generals[3]
    fy.hand = [
        card('ys1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('ys2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('ys3', BasicCardName.ATTACK, CardSuit.CLUB, 5),
        card('ys4', BasicCardName.ATTACK, CardSuit.CLUB, 6),
    ]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 6 }, (_, i) => card('ysd' + i, BasicCardName.PEACH, CardSuit.SPADE, (i % 9) + 1))
    const evenRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'feiyi_yanru' } as any)
    check('晏如偶数形态可以发动', !(evenRes && 'error' in evenRes), evenRes)
    check('晏如偶数形态先不摸牌', fy.hand.length === 4, fy.hand.length)
    const evenAsk = findPending(s, 'feiyi_yanru_discard')
    check('晏如偶数形态询问弃置至少半数', !!evenAsk, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ys1', 'ys2'] } as any)
    check('晏如偶数形态弃牌后摸三张',
        fy.hand.length === 5, fy.hand.length)
}

console.log('[和衷（费祎）]')
{
    const s = build(['feiyi', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 95)
    const fy = s.generals[3]
    fy.hand = [
        card('hz1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('hz2', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 8 }, (_, i) => card('hzd' + i, BasicCardName.PEACH, CardSuit.SPADE, (i % 9) + 1))
    // 建立基线（2 张），再减到 1 张 → 手牌数变化为 1
    syncCardState(s)
    fy.hand.splice(1, 1)
    syncCardState(s)
    const hzAsk = findPending(s, 'feiyi_hezhong')
    check('手牌数变化为1后询问和衷', !!hzAsk, queue(s))
    {
        const beforeDraw = fy.hand.length
        s.pendingResponseQueue = [hzAsk!]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('和衷展示后摸一张牌', fy.hand.length === beforeDraw + 1, fy.hand.length)
        const modeAsk = findPending(s, 'feiyi_hezhong_mode')
        check('和衷随后询问额外结算方向', !!modeAsk, queue(s))
        {
            s.pendingResponseQueue = [modeAsk!]
            handleRespond(s, HUMAN_PLAYER_ID, { action: 'greater' } as any)
            check('和衷记录展示牌点数',
                fy.hezhongValue === 2 && fy.hezhongMode === 'greater',
                `${fy.hezhongValue}/${fy.hezhongMode}`)
            fy.hand.push(card('hzwz', TrickCardName.DRAW_TWO, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' }))
            const beforeUse = fy.hand.length
            handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'hzwz', targetIndices: [] } as any)
            // 额外结算会另开一次无懈可击窗口，逐次关闭
            for (let i = 0; i < 3; i++) negateWindowTimeout(s)
            check('和衷让满足点数条件的普通锦囊额外结算一次',
                s.log.some(l => l.text.includes('和衷') && l.text.includes('额外结算一次')),
                s.log.slice(-4).map(l => l.text))
            check('和衷额外结算至少多摸一次牌',
                fy.hand.length >= beforeUse - 1 + 2, fy.hand.length)
            check('和衷额外结算后清除标记',
                fy.hezhongValue === undefined && fy.hezhongMode === undefined,
                `${fy.hezhongValue}/${fy.hezhongMode}`)
        }
    }
}

console.log('[督粮与腹鳞（李严）]')
{
    const s = build(['liyan', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 96)
    const ly = s.generals[3]
    ly.hp = 3
    ly.gainedCardsThisTurn = 2
    check('腹鳞让回合内获得的牌不计入手牌上限', getHandLimit(ly) === 5, getHandLimit(ly))
    ly.gainedCardsThisTurn = 0
    s.generals[0].hand = [card('dl1', BasicCardName.PEACH, CardSuit.HEART, 5)]
    s.deck = [
        card('dld1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('dld2', TrickCardName.DISMANTLE, CardSuit.CLUB, 3, CardCategory.TRICK, { trickType: 'instant' }),
    ]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    const dlRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'liyan_duliang', targetIndices: [0] } as any)
    check('督粮可以发动', !(dlRes && 'error' in dlRes), dlRes)
    check('督粮获得目标一张牌', s.generals[0].hand.length === 0, s.generals[0].hand.length)
    const dlAsk = findPending(s, 'liyan_duliang_choice')
    check('督粮询问二选一', !!dlAsk, queue(s))
    if (dlAsk) {
        s.pendingResponseQueue = [dlAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'peek' } as any)
        check('督粮把牌堆顶基本牌交给目标',
            s.generals[0].hand.some(c => c.id === 'dld1'), s.generals[0].hand.map(c => c.id))
        check('督粮非基本牌留在牌堆顶', s.deck[0]?.id === 'dld2', s.deck.map(c => c.id).slice(0, 2))
    }
}

{
    const s = build(['liyan', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 97)
    s.generals[0].hand = [card('db1', BasicCardName.PEACH, CardSuit.HEART, 5)]
    s.deck = [card('dbd1', BasicCardName.PEACH, CardSuit.CLUB, 3)]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'liyan_duliang', targetIndices: [0] } as any)
    const dbAsk = findPending(s, 'liyan_duliang_choice')
    if (dbAsk) {
        s.pendingResponseQueue = [dbAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'draw' } as any)
        check('督粮令目标下个回合摸牌阶段多摸一张',
            s.generals[0].duliangDrawBonus === true, s.generals[0].duliangDrawBonus)
    }
}

console.log('[治严（星徐晃）]')
{
    const s = build(['xuhuang_xing', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 98)
    const zy = s.generals[3]
    zy.hand = [card('zy1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.deck = [
        card('zyd1', BasicCardName.PEACH, CardSuit.CLUB, 1),
        card('zyd2', BasicCardName.PEACH, CardSuit.CLUB, 2),
        card('zyd3', BasicCardName.PEACH, CardSuit.CLUB, 3),
    ]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    const fillRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xuhuang_xing_zhiyan' } as any)
    check('治严可以补至体力上限', !(fillRes && 'error' in fillRes), fillRes)
    check('治严补牌到体力上限', zy.hand.length === zy.maxHp, `${zy.hand.length}/${zy.maxHp}`)
    const fillAgain = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xuhuang_xing_zhiyan' } as any)
    check('治严补牌形态本阶段限一次', !!(fillAgain && 'error' in fillAgain), fillAgain)
}

{
    const s = build(['xuhuang_xing', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 99)
    const zy = s.generals[3]
    zy.hp = 4
    zy.maxHp = 4
    zy.hand = [
        card('zg1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zg2', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('zg3', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('zg4', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('zg5', BasicCardName.PEACH, CardSuit.HEART, 7),
    ]
    const ally = s.generals[4]
    const allyBefore = ally.hand.length
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    const giveRes = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'xuhuang_xing_zhiyan', targetIndices: [4],
    } as any)
    check('治严可以交出手牌', !(giveRes && 'error' in giveRes), giveRes)
    check('治严把超出体力值的手牌交给目标',
        zy.hand.length === 4 && ally.hand.length === allyBefore + 1,
        `${zy.hand.length}/${ally.hand.length}`)
}

console.log('[过论与展骥（SP庞统）]')
{
    const s = build(['pangtong_sp', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 100)
    const pt = s.generals[3]
    pt.hand = [card('gl1', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    const glFoe = s.generals[0]
    glFoe.hand = [card('gl2', BasicCardName.PEACH, CardSuit.HEART, 12)]
    s.deck = [
        card('gld1', BasicCardName.PEACH, CardSuit.CLUB, 5),
        card('gld2', BasicCardName.PEACH, CardSuit.CLUB, 6),
    ]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    const glRes = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'pangtong_sp_guolun', targetIndices: [0],
    } as any)
    check('过论可以发动', !(glRes && 'error' in glRes), glRes)
    // 展示后不直接交换：先问是否交换、用哪张牌
    check('过论展示后询问是否交换',
        !pt.hand.some(c => c.id === 'gl2') && !!findPending(s, 'pangtong_sp_guolun_swap'), queue(s))
    const glAsk = findPending(s, 'pangtong_sp_guolun_swap')
    if (glAsk) {
        s.pendingResponseQueue = [glAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['gl1'] } as any)
    }
    check('过论交换双方各一张牌',
        pt.hand.some(c => c.id === 'gl2') && glFoe.hand.some(c => c.id === 'gl1'),
        `${pt.hand.map(c => c.id)}/${glFoe.hand.map(c => c.id)}`)
    // 交换前点数 3 < 12：庞统摸 1 张，展骥再摸 1 张
    check('过论交换前点数小的一方摸一张（含展骥）', pt.hand.length === 3, pt.hand.length)
}

{
    // 过论交换是可选的：放弃时双方手牌都不动
    const s = build(['pangtong_sp', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 101)
    const pt = s.generals[3]
    pt.hand = [card('gn1', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    const foe = s.generals[0]
    foe.hand = [card('gn2', BasicCardName.PEACH, CardSuit.HEART, 12)]
    s.deck = [card('gnd1', BasicCardName.PEACH, CardSuit.CLUB, 5)]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'pangtong_sp_guolun', targetIndices: [0] } as any)
    const skipAsk = findPending(s, 'pangtong_sp_guolun_swap')
    if (skipAsk) {
        s.pendingResponseQueue = [skipAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    }
    check('过论可以放弃交换，双方手牌不变',
        pt.hand.some(c => c.id === 'gn1') && foe.hand.some(c => c.id === 'gn2'),
        `${pt.hand.map(c => c.id)}/${foe.hand.map(c => c.id)}`)
}

{
    // 送丧：其他角色死亡时回复体力并获得展骥
    const s = build(['pangtong_sp', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 102)
    const pt = s.generals[3]
    pt.hp = 2
    const victim = s.generals[0]
    victim.hp = 1
    dealDamage(s, s.generals[1], victim, 1)
    // 先响应濒死等询问，遇到送丧询问就停下由本人确认
    for (let i = 0; i < 10 && s.pendingResponseQueue.length > 0; i++) {
        const head = s.pendingResponseQueue[0]
        if (pendingCtx(head).skillId === 'pangtong_sp_songsang') break
        const responder = s.generals[head.targetGeneralIndex]?.playerId === HUMAN_PLAYER_ID
            ? HUMAN_PLAYER_ID : AI_PLAYER_ID
        handleRespond(s, responder, { action: 'decline' } as any)
    }
    const songsangAsk = s.pendingResponseQueue.find((p: any) =>
        pendingCtx(p).skillId === 'pangtong_sp_songsang')
    check('其他角色死亡时询问送丧', !!songsangAsk, queue(s))
    if (songsangAsk) {
        s.pendingResponseQueue = [songsangAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('送丧确认后回复体力并获得展骥',
            pt.hp === 3 && (pt.acquiredSkills ?? []).includes('pangtong_sp_zhanji'),
            `${pt.hp}/${pt.acquiredSkills}`)
    }
}

console.log('[巧说与纵适（界简雍）]')
{
    const s = build(['jianyong', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 103)
    const jy = s.generals[3]
    const foe = s.generals[0]
    jy.hand = [card('qs1', BasicCardName.ATTACK, CardSuit.SPADE, 13)]
    foe.hand = [card('qs2', BasicCardName.PEACH, CardSuit.HEART, 2)]
    s.deck = [card('qsd1', BasicCardName.PEACH, CardSuit.CLUB, 5)]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 5
    const qsRes = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'jianyong_qiaoshuo', targetIndices: [0],
    } as any)
    check('巧说可以发动', !(qsRes && 'error' in qsRes), qsRes)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['qs1'] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['qs2'] } as any)
    check('巧说拼点赢后进入生效状态', jy.qiaoshuoWin === true, jy.qiaoshuoWin)
    check('纵适获得点数较小的拼点牌', jy.hand.some(c => c.id === 'qs2'), jy.hand.map(c => c.id))
    jy.hand = [card('qs-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    jy.qiaoshuoWin = true
    const slashRes = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'qs-slash', targetIndices: [4, 2] } as any)
    check('巧说赢后【杀】可以增加一个目标', !(slashRes && 'error' in slashRes), slashRes)
}

{
    const s = build(['jianyong', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 104)
    const jy = s.generals[3]
    const foe = s.generals[0]
    jy.hand = [card('ql1', BasicCardName.PEACH, CardSuit.HEART, 2)]
    foe.hand = [card('ql2', BasicCardName.ATTACK, CardSuit.SPADE, 13)]
    s.deck = [card('qld1', BasicCardName.PEACH, CardSuit.CLUB, 5)]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 5
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'jianyong_qiaoshuo', targetIndices: [0] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ql1'] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['ql2'] } as any)
    check('巧说没赢后本回合不能使用锦囊牌',
        jy.cannotUseTrickTurn !== undefined, jy.cannotUseTrickTurn)
    check('纵适没赢收回自己的拼点牌', jy.hand.some(c => c.id === 'ql1'), jy.hand.map(c => c.id))
    jy.hand.push(card('ql-trick', TrickCardName.DRAW_TWO, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' }))
    const trickRes = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ql-trick', targetIndices: [] } as any)
    check('巧说没赢时锦囊被拒绝', !!(trickRes && 'error' in trickRes), trickRes)
}

console.log('[巧说·增加目标]')
{
    const s = build(['jianyong', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 105)
    const jy = s.generals[3]
    jy.hand = [card('et1', TrickCardName.DISMANTLE, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' })]
    jy.qiaoshuoWin = true
    s.generals[4].hand = [card('et2', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.generals[2].hand = [card('et3', BasicCardName.PEACH, CardSuit.CLUB, 4)]
    s.deck = [card('etd', BasicCardName.PEACH, CardSuit.CLUB, 5)]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    const etRes = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'et1', targetIndices: [4, 2] } as any)
    check('巧说赢后单个目标锦囊可以增加一个目标', !(etRes && 'error' in etRes), etRes)
}

console.log('[群体锦囊取消目标]')
{
    const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'], 106)
    const user = s.generals[3]
    user.hand = [card('aoe1', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' })]
    s.deck = [card('aoed', BasicCardName.PEACH, CardSuit.CLUB, 5)]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnPhase = TurnPhase.ACTION
    handleUseCard(s, HUMAN_PLAYER_ID, {
        cardId: 'aoe1', targetIndices: [], extra: { excludeTargetIndices: [0] },
    } as any)
    const aoeTargets = s.pendingResponseQueue
        .filter(p => p.type === ResponseType.AOE_ATTACK)
        .map(p => p.targetGeneralIndex)
    check('群体锦囊可以取消一个目标', aoeTargets.length > 0 && !aoeTargets.includes(0), aoeTargets)
}

console.log('[屯储与视为使用杀]')
{
    const setup = (withLiang: boolean) => {
        const s = build(['lisu', 'sunquan', 'huatuo'], ['lifeng', 'zhenji', 'xiahoudun'], 75)
        const lf = s.generals[0]
        lf.liangCards = withLiang ? [card('liang1', BasicCardName.PEACH, CardSuit.HEART, 3)] : []
        s.generals[4].hand = [card('vd2', BasicCardName.DODGE, CardSuit.HEART, 2)]
        s.deck = [card('vd1', BasicCardName.DODGE, CardSuit.HEART, 2)]
        s.pendingResponseQueue = [{
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: 3,
            context: { skillId: 'lisu_xianzhu', skillName: '献珠', candidateIndices: [0, 1, 2, 4, 5] },
        }]
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        // 李肃攻击范围内、且不是李丰自己的角色（座位距离 1）
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
        return s
    }
    const withLiang = setup(true)
    check('屯储有“粮”时视为使用的杀不生效',
        !withLiang.pendingResponseQueue.some(p => p.type === ResponseType.DODGE)
        && withLiang.log.some(l => l.text.includes('屯储')), queue(withLiang))
    const noLiang = setup(false)
    check('没有“粮”时视为使用的杀正常结算',
        noLiang.pendingResponseQueue.some(p => p.type === ResponseType.DODGE), queue(noLiang))
}

console.log('[清正 AI]')
{
    // 候选只有队友时，规则 AI 应放弃而不是留下空负载（旧实现会让这一步无进展）
    const s = build(['caocao_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 76)
    s.generals[0].hand = [card('qz1', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.generals[1].hand = [card('qz2', BasicCardName.DODGE, CardSuit.CLUB, 5)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: 0,
        context: { skillId: 'caocao_jie_qingzheng', skillName: '清正', candidateIndices: [1] },
    }]
    aiRespond(s, AI_PLAYER_ID)
    check('清正没有敌方目标时 AI 放弃并移除询问', s.pendingResponseQueue.length === 0, queue(s))
}

{
    // 候选里有敌方时仍应正常选人
    const s = build(['caocao_jie', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 77)
    s.generals[0].hand = [card('qz1', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.generals[3].hand = [card('qz2', BasicCardName.DODGE, CardSuit.CLUB, 5)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: 0,
        context: { skillId: 'caocao_jie_qingzheng', skillName: '清正', candidateIndices: [1, 3] },
    }]
    aiRespond(s, AI_PLAYER_ID)
    const head = s.pendingResponseQueue[0]
    check('清正有敌方目标时 AI 选择敌方',
        head?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && pendingCtx(head).qingzhengTargetIndex === 3, queue(s))
}

console.log('[珠只在李肃武将牌上]')
{
    // 巧言：有“珠”时来源获得该牌（进手牌），李肃武将牌上不再有它
    const s = build(['lisu', 'sunquan', 'huatuo'], ['dianwei_jie', 'zhenji', 'xiahoudun'], 78)
    const lisu = s.generals[3]
    const dw = s.generals[0]
    dw.hand = []
    lisu.generalPile = [card('pearl1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    lisu.pearlMarks = 1
    s.activeGeneralIndex = 0
    dealDamage(s, dw, lisu, 1)
    check('巧言让来源获得李肃武将牌上的那张牌',
        dw.hand.some(c => c.id === 'pearl1'), dw.hand.map(c => c.id))
    check('巧言转移后李肃武将牌上不再有“珠”',
        (lisu.generalPile ?? []).length === 0, lisu.generalPile)
}

{
    // 献珠：同样从李肃武将牌取牌给获得者
    const s = build(['lisu', 'sunquan', 'huatuo'], ['dianwei_jie', 'zhenji', 'xiahoudun'], 79)
    const lisu = s.generals[3]
    const dw = s.generals[0]
    dw.hand = []
    lisu.generalPile = [card('pearl2', BasicCardName.DODGE, CardSuit.HEART, 3)]
    lisu.pearlMarks = 1
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: 3,
        context: { skillId: 'lisu_xianzhu', skillName: '献珠', candidateIndices: [0, 1, 2, 4, 5] },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('献珠把李肃武将牌上的“珠”交给获得者',
        dw.hand.some(c => c.id === 'pearl2'), dw.hand.map(c => c.id))
}

console.log('[蒺藜]')
{
    // 攻击范围按“使用这张牌时”算：装备麒麟弓（范围5）这一张牌本身要按装备前的朱雀羽扇（范围4）判断
    const weapon = (id: string, name: any, suit: CardSuit, value: number, range: number) =>
        card(id, name, suit, value, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: range })
    const s = build(['shamoke', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 98)
    const smk = s.generals[3]
    smk.equip.weapon = weapon('eq-zhuque', EquipmentCardName.ZHUQUE_FAN, CardSuit.DIAMOND, 1, 4)
    smk.cardsUsedTurnCount = 3
    smk.hand = [
        weapon('eq-kylin', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5, 5),
        card('sl-4', BasicCardName.ATTACK, CardSuit.CLUB, 11),
    ]
    s.deck = Array.from({ length: 12 }, (_, i) => card('jd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    const equipRes = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'eq-kylin', targetIndices: [] } as any)
    check('装备麒麟弓可以使用', !(equipRes && 'error' in equipRes), equipRes)
    const jili4 = findPending(s, 'shamoke_jili')
    check('第4张装备牌按朱雀羽扇的范围4触发蒺藜',
        !!jili4 && pendingCtx(jili4).jiliCount === 4,
        jili4 ? pendingCtx(jili4).jiliCount : queue(s))
    if (jili4) {
        const before = smk.hand.length
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('蒺藜摸4张牌', smk.hand.length === before + 4, `${before} -> ${smk.hand.length}`)
    }
    const slashRes = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sl-4', targetIndices: [0] } as any)
    check('第5张【杀】可以使用', !(slashRes && 'error' in slashRes), slashRes)
    const jili5 = findPending(s, 'shamoke_jili')
    check('第5张牌按麒麟弓的范围5触发蒺藜',
        !!jili5 && pendingCtx(jili5).jiliCount === 5,
        jili5 ? pendingCtx(jili5).jiliCount : queue(s))
}

{
    // 打出【闪】同样计入“本回合使用或打出的第 X 张牌”
    const s = build(['sunquan', 'huatuo', 'caocao'], ['shamoke', 'zhenji', 'xiahoudun'], 99)
    const smk = s.generals[0]
    smk.cardsUsedTurnCount = 0
    smk.hand = [card('jd-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 0,
        context: {
            attackerGeneralIndex: 3,
            requiredDodges: 1,
            dodgesReceived: 0,
            attackCard: card('jd-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        },
    }]
    handleRespond(s, AI_PLAYER_ID, { cardId: 'jd-dodge' } as any)
    const jiliPlayed = findPending(s, 'shamoke_jili')
    check('打出【闪】也触发蒺藜（无武器时范围1）',
        !!jiliPlayed && pendingCtx(jiliPlayed).jiliCount === 1, queue(s))
}

{
    // 使用【杀】后蒺藜应先于出闪/伤害结算询问
    const s = build(['shamoke', 'sunquan', 'huatuo'], ['zhenji', 'xiahoudun', 'simayi_jing'], 100)
    const smk = s.generals[3]
    smk.cardsUsedTurnCount = 0
    smk.hand = [card('jd-sl', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[2].hand = [card('jd-dd', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jd-sl', targetIndices: [2] } as any)
    check('沙摩柯对司马懿-竞使用【杀】', !(res && 'error' in res), res)
    check('蒺藜在出闪之前询问',
        pendingCtx(s.pendingResponseQueue[0]).skillId === 'shamoke_jili'
        && s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE), queue(s))
}

console.log('[胆守：弃置装备]')
{
    const s = build(['zhuran_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 101)
    const zr = s.generals[3]
    s.activeGeneralIndex = 3
    zr.hand = []
    zr.equip.weapon = card('ds-eq', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    s.generals[0].hand = [card('ds-t', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: {
            skillId: 'zhuran_danshou', skillName: '胆守',
            options: [{ action: '1', label: '①弃置其一张牌' }],
            danshouTargetIndex: 0,
        },
    }]
    handleRespond(s, HUMAN_PLAYER_ID, { action: '1' } as any)
    const pick = findPending(s, 'zhuran_danshou_cost')
    check('胆守的弃牌代价可选装备',
        !!pick && (pendingCtx(pick).candidateCardIds ?? []).includes('ds-eq'), queue(s))
    if (pick) {
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['ds-eq'] } as any)
        check('胆守弃置了装备区的牌',
            !zr.equip.weapon && s.discard.some(c => c.id === 'ds-eq'),
            `weapon=${zr.equip.weapon?.name ?? 'none'}`)
    }
}

console.log('[留闪]')
{
    const slashSetup = (opts: { hp?: number; wineCard?: boolean; crossbow?: boolean }) => {
        const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'], 110)
        const atk = s.generals[3]
        const me = s.generals[0]
        me.hp = opts.hp ?? 4
        atk.hand = [card('ah0', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
        if (opts.wineCard) atk.hand.push(card('ah1', BasicCardName.WINE, CardSuit.DIAMOND, 9))
        if (opts.crossbow) {
            atk.equip.weapon = card('eq-cb', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
        }
        return { s, atk, me }
    }

    // 普通一刀：正常出闪
    {
        const { s, me } = slashSetup({ hp: 4 })
        const v = dodgeHoldValue(s, HUMAN_PLAYER_ID, s.generals.indexOf(me), 3)
        check('普通一刀不省闪', !v.hold && v.currentDamage === 1, v)
    }
    // 这一刀就是酒杀：必须闪
    {
        const { s, atk, me } = slashSetup({ hp: 4 })
        atk.wineDrunk = true
        const v = dodgeHoldValue(s, HUMAN_PLAYER_ID, s.generals.indexOf(me), 3)
        check('酒杀这一刀必须闪', !v.hold && v.currentDamage === 2, v)
    }
    // 体力厚、对方手里还留着酒 + 连弩，且自己有桃兜底：留闪给之后的酒杀
    {
        const { s, me } = slashSetup({ hp: 4, wineCard: true, crossbow: true })
        me.hand.push(card('me-peach', BasicCardName.PEACH, CardSuit.HEART, 3))
        const v = dodgeHoldValue(s, HUMAN_PLAYER_ID, s.generals.indexOf(me), 3)
        check('有桃时留闪给之后的酒杀', v.hold && v.futureDamage >= 2 && v.futureRisk >= 0.5, v)
    }
    // 同场景但没有桃：不能为了留闪送命
    {
        const { s, me } = slashSetup({ hp: 4, wineCard: true, crossbow: true })
        const v = dodgeHoldValue(s, HUMAN_PLAYER_ID, s.generals.indexOf(me), 3)
        check('没有救援资源时不拿命留闪', !v.hold, v)
    }
    // 1 血、对方连弩 + 明牌酒，但自己有桃：先吃这一刀，濒死用桃救，闪留给下一刀
    {
        const { s, me } = slashSetup({ hp: 1, wineCard: true, crossbow: true })
        me.hand.push(card('me-peach-low', BasicCardName.PEACH, CardSuit.HEART, 3))
        const v = dodgeHoldValue(s, HUMAN_PLAYER_ID, s.generals.indexOf(me), 3)
        check('1 血有桃时也留闪', v.hold && v.currentDamage === 1, v)
    }
    // 体力只剩 2：不能为了留闪送命
    {
        const { s, me } = slashSetup({ hp: 2 })
        const v = dodgeHoldValue(s, HUMAN_PLAYER_ID, s.generals.indexOf(me), 3)
        check('体力不足时不冒险留闪', !v.hold, v)
    }
    // 对方只有一张杀、没连弩、没明牌酒：没有能再出一刀的证据，照常出闪
    {
        const { s, me } = slashSetup({ hp: 4 })
        const v = dodgeHoldValue(s, HUMAN_PLAYER_ID, s.generals.indexOf(me), 3)
        check('没有二次出杀证据时不留闪', !v.hold, v)
    }
}

console.log('[情境牌值]')
{
    const dodgeCard = () => card('kv-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)
    const slashCard = () => card('kv-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const peachCard = () => card('kv-peach', BasicCardName.PEACH, CardSuit.HEART, 3)
    const wineCard = () => card('kv-wine', BasicCardName.WINE, CardSuit.DIAMOND, 9)

    const setup = (opts: { hp?: number; enemyHand?: number; crossbow?: boolean; weakFoe?: boolean } = {}) => {
        const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhenji', 'xiahoudun'], 120)
        const me = s.generals[0]
        me.hp = opts.hp ?? me.maxHp
        me.hand = []
        for (const g of s.generals) g.hand = []
        // 相邻座位的敌人（0 号的邻座是 5 号），保证在攻击范围内
        const foe = s.generals[5]
        if (opts.enemyHand) {
            foe.hand = Array.from({ length: opts.enemyHand }, (_, i) =>
                card('kv-eh' + i, BasicCardName.DODGE, CardSuit.CLUB, i + 2))
        }
        if (opts.crossbow) {
            foe.equip.weapon = card('kv-cb', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
        }
        if (opts.weakFoe) foe.hp = 1
        return { s, me, foe }
    }
    const value = (s: any, c: any) => keepValueInContext(s, AI_PLAYER_ID, 0, c)

    // 满血、没人打得到：闪可以给杀让路
    {
        const { s } = setup({ hp: 4 })
        check('无威胁时闪低于杀', value(s, dodgeCard()) < value(s, slashCard()),
            `${value(s, dodgeCard())} vs ${value(s, slashCard())}`)
    }
    // 对方连弩压境：闪重新变成硬通货
    {
        const { s } = setup({ hp: 4, enemyHand: 4, crossbow: true })
        check('连弩压境时闪高于杀', value(s, dodgeCard()) > value(s, slashCard()),
            `${value(s, dodgeCard())} vs ${value(s, slashCard())}`)
    }
    // 手里已有的闪会抵消压力：两张闪配一个普通敌人，压力归零
    {
        const { s, me } = setup({ hp: 4, enemyHand: 7 })
        me.hand = [dodgeCard(), card('kv-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 4)]
        const withDodges = value(s, dodgeCard())
        me.hand = []
        const withoutDodges = value(s, dodgeCard())
        check('已有闪会抵消敌方压力', withDodges < withoutDodges, `${withDodges} vs ${withoutDodges}`)
    }
    // 斩杀窗口：杀和酒都能终结残血敌人
    {
        const { s } = setup({ hp: 4, weakFoe: true })
        check('斩杀窗口里杀高于闪', value(s, slashCard()) > value(s, dodgeCard()),
            `${value(s, slashCard())} vs ${value(s, dodgeCard())}`)
        check('斩杀窗口里酒跟着升值', value(s, wineCard()) > 60, value(s, wineCard()))
    }
    // 残血且只有一张桃：桃比闪更金贵
    {
        const { s, me } = setup({ hp: 2 })
        me.hand = [peachCard()]
        check('残血独桃优先保留', value(s, peachCard()) > value(s, dodgeCard()),
            `${value(s, peachCard())} vs ${value(s, dodgeCard())}`)
        check('残血时酒可以救命', value(s, wineCard()) > 60, value(s, wineCard()))
    }
    // 满血、队里桃够分：这张桃可以弃
    {
        const { s, me } = setup({ hp: 4 })
        me.hand = [peachCard()]
        s.generals[1].hand = [peachCard()]
        check('满血桃多时桃可以弃', value(s, peachCard()) < 90, value(s, peachCard()))
    }
}

console.log('[留牌模型]')
{
    const trickCard = () => card('kp-trick', TrickCardName.DRAW_TWO, CardSuit.HEART, 3, CardCategory.TRICK)
    const slashCard = () => card('kp-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const dodgeCard = (id: string) => card(id, BasicCardName.DODGE, CardSuit.DIAMOND, 2)
    const peachCard = (id: string) => card(id, BasicCardName.PEACH, CardSuit.HEART, 3)
    const negateCard = () => card('kp-negate', TrickCardName.NEGATE, CardSuit.SPADE, 3, CardCategory.TRICK)

    const skillSetup = (aiId: string, seed: number) => build(
        ['sunquan', 'huatuo', 'caocao'], [aiId, 'guojia', 'zhenji'], seed).generals[0]

    check('集智：锦囊保留价值 +5',
        skillKeepDelta(trickCard(), skillSetup('huangyueying', 121)) === 5,
        skillKeepDelta(trickCard(), skillSetup('huangyueying', 121)))
    check('集智：杀不额外加值',
        skillKeepDelta(slashCard(), skillSetup('huangyueying', 121)) === 0)
    check('苦肉：酒 +7、桃 +3',
        skillKeepDelta(card('kp-wine', BasicCardName.WINE, CardSuit.SPADE, 9), skillSetup('huanggai', 122)) === 7
        && skillKeepDelta(peachCard('kp-peach-hg'), skillSetup('huanggai', 122)) === 3)
    check('龙魂：非基本牌可转化，保留价值 +4',
        skillKeepDelta(trickCard(), skillSetup('shenzhaoyun', 123)) === 4)
    check('火计/看破：红黑散牌都能转化',
        skillKeepDelta(card('kp-eq', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.HEART, 1,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }), skillSetup('wolong', 124)) === 4
        && skillKeepDelta(card('kp-club', TrickCardName.DISMANTLE, CardSuit.CLUB, 3,
            CardCategory.TRICK), skillSetup('wolong', 124)) === 4)

    // 重复牌：第二张 -9，第三张 -18，第四张封顶 -24；桃衰减更慢
    const d1 = dodgeCard('kp-d1'), d2 = dodgeCard('kp-d2'), d3 = dodgeCard('kp-d3'), d4 = dodgeCard('kp-d4')
    check('第 2 张闪 -9', duplicateKeepDelta(d2, [d1, d2]) === -9, duplicateKeepDelta(d2, [d1, d2]))
    check('第 3 张闪 -18', duplicateKeepDelta(d3, [d1, d2, d3]) === -18)
    check('第 4 张闪封顶 -24', duplicateKeepDelta(d4, [d1, d2, d3, d4]) === -24,
        duplicateKeepDelta(d4, [d1, d2, d3, d4]))
    const p1 = peachCard('kp-p1'), p2 = peachCard('kp-p2'), p3 = peachCard('kp-p3')
    check('第 3 张桃 -10', duplicateKeepDelta(p3, [p1, p2, p3]) === -10,
        duplicateKeepDelta(p3, [p1, p2, p3]))
    check('不同牌型不互相衰减', duplicateKeepDelta(slashCard(), [d1, d2]) === 0)

    // 稳定排序：同点数红桃比黑桃更值得留
    check('同点数红桃优先于黑桃',
        keepTieBreak(card('kp-h2', BasicCardName.DODGE, CardSuit.HEART, 2))
        > keepTieBreak(card('kp-s2', BasicCardName.DODGE, CardSuit.SPADE, 2)))

    // 集智开关：同一张锦囊在模型开启后保留价值提高
    {
        const s = build(['sunquan', 'huatuo', 'caocao'], ['huangyueying', 'guojia', 'zhenji'], 125)
        const me = s.generals[0]
        const trick = trickCard()
        me.hand = [trick]
        loadPatchBank({ cool: { id: 'keep-skill-off', rules: [], experiments: { keep_skill_model: false } } })
        const before = keepValueInContext(s, AI_PLAYER_ID, 0, trick)
        loadPatchBank(null)
        const after = keepValueInContext(s, AI_PLAYER_ID, 0, trick)
        check('集智：开关打开后锦囊保留价值提高', after >= before + 4.9, `${before} -> ${after}`)
    }
    // 队友被延时锦囊压着且他手里没有无懈：自己留无懈
    {
        const s = build(['sunquan', 'huatuo', 'caocao'], ['liubei', 'guojia', 'zhenji'], 126)
        const me = s.generals[0]
        const negate = negateCard()
        me.hand = [negate, dodgeCard('kp-n1'), dodgeCard('kp-n2'), dodgeCard('kp-n3')]
        s.generals[1].hand = []
        s.generals[1].judgeZone = [card('kp-judge', TrickCardName.SUPPLY_SHORTAGE, CardSuit.SPADE, 3, CardCategory.TRICK)]
        loadPatchBank({ cool: { id: 'keep-skill-off', rules: [], experiments: { keep_skill_model: false } } })
        const before = keepValueInContext(s, AI_PLAYER_ID, 0, negate)
        loadPatchBank(null)
        const after = keepValueInContext(s, AI_PLAYER_ID, 0, negate)
        check('队友被延时锦囊压着时无懈更值得留', after >= before + 11.9, `${before} -> ${after}`)
    }
    // 相邻的界马岱可能发动潜袭：闪的保留价值提高
    {
        const s = build(['sunquan', 'huatuo', 'madai'], ['liubei', 'guojia', 'zhenji'], 127)
        const me = s.generals[0]
        const dodge = dodgeCard('kp-q1')
        me.hand = [dodge]
        loadPatchBank({ cool: { id: 'keep-skill-off', rules: [], experiments: { keep_skill_model: false } } })
        const before = keepValueInContext(s, AI_PLAYER_ID, 0, dodge)
        loadPatchBank(null)
        const after = keepValueInContext(s, AI_PLAYER_ID, 0, dodge)
        check('相邻潜袭威胁下闪更值得留', after >= before + 5.9, `${before} -> ${after}`)
    }
}

console.log('[牌堆估计]')
{
    check('两张未知牌摸到杀约 50%', Math.abs(atLeastOneChance(2, KEY_CARD_COUNTS.slash) - 0.49) < 0.03)
    check('两张未知牌摸到桃约 15%', Math.abs(atLeastOneChance(2, KEY_CARD_COUNTS.peach) - 0.148) < 0.02)
    check('四张手牌期望杀数约 1.1', Math.abs(expectedSlashes(4) - 1.13) < 0.02)
}

console.log('[自对弈]')
{
    const a = runSelfPlayGame(20251023, Faction.WARM)
    const b = runSelfPlayGame(20251023, Faction.WARM)
    const fingerprint = (r: typeof a) => `${r.winner}/${r.steps}/${r.state.log.length}/${r.state.deck.length}`
    check('同种子对局完全一致', fingerprint(a) === fingerprint(b), `${fingerprint(a)} vs ${fingerprint(b)}`)
    check('对局能正常结束', a.ok, `steps=${a.steps}`)
    const c = runSelfPlayGame(1010, Faction.COOL)
    check('换边后对局能正常结束', c.ok, `steps=${c.steps}`)
}

console.log('[戮连]')
{
    const make = (seed: number) => {
        const s = build(['sunchen_shi', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], seed)
        s.deck = Array.from({ length: 12 }, (_, i) => card('ld' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        return s
    }
    // ① 有目标体力值不大于孙綝 → 此牌所有目标横置；② 有目标装备区牌数不大于孙綝 → 摸一张
    // 两项都满足 → 由孙綝选择一名体力值不为最小的角色，造成 1 点火焰伤害
    {
        const s = make(71)
        const sc = s.generals[3]
        sc.hp = 4
        s.generals[0].hp = 5
        s.generals[1].hp = 3
        s.generals[2].hp = 3
        sc.hand = [
            card('ld-nm', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: 'instant' }),
            card('ld-eq', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5, CardCategory.EQUIPMENT,
                { equipSlot: EquipSlot.WEAPON, attackRange: 5 }),
        ]
        const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ld-nm', targetIndices: [0, 1, 2] } as any)
        check('南蛮入侵可以使用', !(res && 'error' in res), res)
        check('体力值高于孙綝的目标也进入连环状态', s.generals.slice(0, 3).every((g) => g.chained),
            s.generals.slice(0, 3).map((g) => `${g.generalId}:${g.hp}/${g.chained}`))
        check('装备区条件满足时摸一张牌', sc.hand.some((c) => c.id === 'ld0'), sc.hand.map((c) => c.id))
        const ask = findPending(s, 'sunchen_shi_lulian')
        check('两项都满足时询问火焰伤害目标', !!ask, queue(s))
        if (ask) {
            s.pendingResponseQueue = [ask]
            const before = s.generals[1].hp
            handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
            check('对所选角色造成1点火焰伤害', s.generals[1].hp <= before - 1,
                `${before} -> ${s.generals[1].hp}`)
        }
    }
    {
        const s = make(72)
        s.generals[3].hp = 4
        s.generals[3].hand = [
            card('ld-a1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('ld-a2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        ]
        handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'ld-a1', targetIndices: [2] } as any)
        check('同类手牌仍有剩余时不发动戮连',
            !s.generals[2].chained && !findPending(s, 'sunchen_shi_lulian'), queue(s))
    }
}

console.log('[纵玄]')
{
    const s = build(['yufan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 73)
    s.turnPhase = TurnPhase.DISCARD
    const yf = s.generals[3]
    yf.hp = 2
    yf.hand = [
        card('zx1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zx2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('zx3', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('zx4', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ]
    s.deck = [card('zxk', BasicCardName.PEACH, CardSuit.CLUB, 1)]
    handleDiscard(s, HUMAN_PLAYER_ID, ['zx1', 'zx2'])
    const ask = s.pendingResponseQueue.find((p: any) => ['yufan_zongxuan', 'yufan_jie_zongxuan'].includes(pendingCtx(p).skillId ?? ''))
    check('弃牌后询问纵玄', !!ask, queue(s))
    if (ask) {
        s.pendingResponseQueue = [ask]
        const res = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zx1'] } as any)
        check('纵玄结算成功', !(res && 'error' in res), res)
        check('所选牌置于牌堆顶', s.deck[0]?.id === 'zx1', s.deck.map((c) => c.id))
        check('未选择的牌留在弃牌堆', s.discard.some((c) => c.id === 'zx2'), s.discard.map((c) => c.id))
        check('虞翻没有获得这些牌', !yf.hand.some((c) => c.id === 'zx1' || c.id === 'zx2'),
            yf.hand.map((c) => c.id))
        check('纵玄结算后不再停在弃牌阶段', s.turnPhase !== TurnPhase.DISCARD, `phase=${s.turnPhase}`)
    }
}

console.log('[纵玄：其他弃置来源]')
{
    // 过河拆桥弃置虞翻的手牌：不在弃牌阶段也要询问纵玄
    const s = build(['huatuo', 'sunquan', 'yufan'], ['zhenji', 'caocao', 'guojia'], 74)
    const yf = s.generals[5]
    yf.hand = [card('zx-dm', BasicCardName.PEACH, CardSuit.HEART, 3)]
    s.generals[0].hand = [card('dm-trick', TrickCardName.DISMANTLE, CardSuit.SPADE, 3,
        CardCategory.TRICK, { trickType: 'instant' })]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    const res = handleUseCard(s, AI_PLAYER_ID, { cardId: 'dm-trick', targetIndices: [5] } as any)
    check('过河拆桥可以使用', !(res && 'error' in res), res)
    negateWindowTimeout(s)
    const pick = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.TRICK_TARGET_CARD_PICK)
    check('进入拆牌选择', !!pick, queue(s))
    if (pick) {
        s.pendingResponseQueue = [pick]
        handleRespond(s, AI_PLAYER_ID, { action: 'hand' } as any)
        const ask = s.pendingResponseQueue.find((p: any) => ['yufan_zongxuan', 'yufan_jie_zongxuan'].includes(pendingCtx(p).skillId ?? ''))
        check('拆掉虞翻的牌后询问纵玄', !!ask, queue(s))
        if (ask) {
            s.pendingResponseQueue = [ask]
            handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zx-dm'] } as any)
            check('拆掉的牌被置于牌堆顶', s.deck[0]?.id === 'zx-dm', s.deck.map((c) => c.id))
            check('该牌已离开弃牌堆', !s.discard.some((c) => c.id === 'zx-dm'), s.discard.map((c) => c.id))
        }
    }
}

{
    // 上家的牌每回合第一次因弃置进入弃牌堆时询问（甄姬是虞翻的上家）
    const s = build(['huatuo', 'sunquan', 'zhenji', 'yufan_jie', 'guojia', 'caocao'], [], 75)
    const zj = s.generals[2]
    const yf = s.generals[3]
    s.activeGeneralIndex = 2
    s.turnPhase = TurnPhase.DISCARD
    s.turnSerial = 5
    zj.hp = 2
    zj.hand = [
        card('zj1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zj2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('zj3', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('zj4', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ]
    s.deck = [card('d1', BasicCardName.PEACH, CardSuit.CLUB, 1), card('d2', BasicCardName.PEACH, CardSuit.CLUB, 2)]
    handleDiscard(s, HUMAN_PLAYER_ID, ['zj1', 'zj2'])
    const ask = s.pendingResponseQueue.find((p: any) => ['yufan_zongxuan', 'yufan_jie_zongxuan'].includes(pendingCtx(p).skillId ?? ''))
    check('上家的弃置询问纵玄', !!ask && ask.targetGeneralIndex === 3, queue(s))
    if (ask) {
        s.pendingResponseQueue = [ask]
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zj1', 'zj2'] } as any)
        check('上家弃置的牌置于牌堆顶', s.deck.slice(0, 2).map((c) => c.id).join() === 'zj1,zj2',
            s.deck.map((c) => c.id))
    }
    check('虞翻没有获得上家的牌', !yf.hand.some((c) => c.id === 'zj1' || c.id === 'zj2'),
        yf.hand.map((c) => c.id))
}

{
    // 虞翻由 AI 操作时也要能自行结算纵玄
    const s = build(['huatuo', 'sunquan', 'zhenji'], ['yufan_jie', 'guojia', 'caocao'], 76)
    const yf = s.generals[0]
    s.activeGeneralIndex = 5
    s.turnPhase = TurnPhase.DISCARD
    s.turnSerial = 9
    s.generals[5].hp = 2
    s.generals[5].hand = [
        card('ca1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('ca2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('ca3', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('ca4', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ]
    s.deck = [card('dd1', BasicCardName.PEACH, CardSuit.CLUB, 1)]
    handleDiscard(s, HUMAN_PLAYER_ID, ['ca1', 'ca2'])
    const ask = s.pendingResponseQueue.find((p: any) => ['yufan_zongxuan', 'yufan_jie_zongxuan'].includes(pendingCtx(p).skillId ?? ''))
    check('AI 的虞翻也会被询问纵玄', !!ask, queue(s))
    if (ask) {
        s.pendingResponseQueue = [ask]
        aiRespond(s, AI_PLAYER_ID)
        check('AI 成功后纵玄询问已结算', !s.pendingResponseQueue.some(
            (p: any) => ['yufan_zongxuan', 'yufan_jie_zongxuan'].includes(pendingCtx(p).skillId ?? '')), queue(s))
        check('AI 把牌放回牌堆顶', s.deck.slice(0, 2).map((c) => c.id).sort().join() === 'ca1,ca2',
            s.deck.map((c) => c.id))
        check('AI 没有把牌留在手里', !yf.hand.some((c) => c.id === 'ca1' || c.id === 'ca2'),
            yf.hand.map((c) => c.id))
    }
}

console.log('[良助]')
{
    // SP孙尚香在自己出牌阶段用【桃】回复体力，也要询问良助
    const s = build(['sunshangxiang_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 81)
    const sp = s.generals[3]
    sp.hp = 2
    sp.hand = [
        card('lz-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('lz-dodge', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    s.deck = Array.from({ length: 12 }, (_, i) => card('lzd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'lz-peach', targetIndices: [] } as any)
    check('使用桃可以使用', !(res && 'error' in res), res)
    const ask = findPending(s, 'sp_sunshangxiang_liangzhu')
    check('SP孙尚香自己回血也询问良助', !!ask, queue(s))
    if (ask) {
        check('良助给出两个选项', (pendingCtx(ask).options ?? []).length === 2, pendingCtx(ask).options)
        s.pendingResponseQueue = [ask]
        const before = sp.hand.length
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'target' } as any)
        check('选择摸两张时摸2张', sp.hand.length === before + 2, `${before} -> ${sp.hand.length}`)
    }
}

console.log('[英魂]')
{
    const s = build(['sunjian_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 80)
    const sj = s.generals[3]
    sj.hp = sj.maxHp - 2
    s.deck = Array.from({ length: 12 }, (_, i) => card('yh' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    runTurnStart(s)
    const ask = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_YINGHUN_CHOOSE)
    check('已受伤的孙坚准备阶段询问英魂', !!ask && pendingCtx(ask).lostHp === 2, queue(s))
    if (ask) {
        s.pendingResponseQueue = [ask]
        const victim = s.generals[1]
        victim.hand = [
            card('yh-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('yh-b', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        ]
        const handBefore = victim.hand.length
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'modeB', targetIndex: 1 } as any)
        check('模式B先令目标摸1张', victim.hand.length === handBefore + 1,
            `${handBefore} -> ${victim.hand.length}`)
        const discardAsk = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_YINGHUN_DISCARD)
        check('模式B再要求目标弃X张', !!discardAsk && pendingCtx(discardAsk).discardCount === 2,
            discardAsk ? pendingCtx(discardAsk).discardCount : queue(s))
    }
}

console.log('[武烈的“烈”]')
{
    const s = build(['sunjian', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 82)
    const marked = s.generals[4]
    marked.lieMarks = 1
    const hpBefore = marked.hp
    dealDamage(s, s.generals[0], marked, 2)
    check('有“烈”时伤害被防止', marked.hp === hpBefore, `${hpBefore} -> ${marked.hp}`)
    check('结算后移去1个“烈”', (marked.lieMarks ?? 0) === 0, marked.lieMarks)
    dealDamage(s, s.generals[0], marked, 1)
    check('“烈”用掉后伤害正常结算', marked.hp === hpBefore - 1, `${hpBefore} -> ${marked.hp}`)
}

console.log('[乱武：结算完再问下一人]')
{
    const s = build(['jiaxu', 'guanyu', 'huatuo'], ['huanggai', 'zhangfei', 'sunquan'], 83)
    s.activeGeneralIndex = 3
    s.generals.forEach((g, i) => { g.hand = [card('lw' + i, BasicCardName.ATTACK, CardSuit.SPADE, 7)] })
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, {
        skillId: 'jiaxu_luanwu', cardIds: [], targetIndices: [],
    } as any)
    check('乱武可以发动', !(res && 'error' in res), res)
    const pidFor = (idx: number) => s.generals[idx].playerId
    const firstAsk = s.pendingResponseQueue[0]
    check('先询问第一名角色', firstAsk?.type === ResponseType.SKILL_LUANWU_RESPONSE, queue(s))
    const firstIdx = firstAsk.targetGeneralIndex
    handleRespond(s, pidFor(firstIdx), { cardId: 'lw' + firstIdx } as any)
    const pick = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_LUANWU_PICK_TARGET)
    check('多人最近时进入选目标', !!pick, queue(s))
    check('选目标阶段没有提前询问下一名角色',
        !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.SKILL_LUANWU_RESPONSE), queue(s))
    if (pick) {
        const victimIdx = (pendingCtx(pick).candidateIndices as number[])[0]
        handleRespond(s, pidFor(firstIdx), { targetIndex: victimIdx } as any)
        check('选完目标后队列里只剩出【闪】询问',
            s.pendingResponseQueue.length === 1
            && s.pendingResponseQueue[0].type === ResponseType.DODGE, queue(s))
        const logFrom = s.log.length
        handleRespond(s, pidFor(victimIdx), {} as any)
        const damageAt = s.log.findIndex((l: any, i: number) => i >= logFrom
            && l.text.includes('受到 1 点伤害'))
        const nextAskAt = s.log.findIndex((l: any, i: number) => i >= logFrom
            && l.text.includes('距离最近的角色为'))
        check('【杀】结算完才询问下一名角色', damageAt >= 0 && nextAskAt > damageAt,
            { damageAt, nextAskAt, tail: s.log.slice(-4).map((l: any) => l.text) })
    }
}

console.log('[失去体力进濒死不触发遗计]')
{
    // 乱武放弃出杀 = 失去体力，不是受到伤害：濒死被救回后不应询问遗计
    const setup = (seed: number) => {
        const s = build(['jiaxu', 'guojia', 'sunquan'], ['huanggai', 'huatuo', 'zhangfei'], seed)
        const gj = s.generals[4]
        gj.hp = 1
        gj.hand = [card('yj-peach', BasicCardName.PEACH, CardSuit.HEART, 3)]
        s.deck = Array.from({ length: 12 }, (_, i) => card('yjd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        return { s, gj }
    }
    {
        const { s, gj } = setup(84)
        loseHp(s, gj, 1)
        const ask = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.PEACH_SAVE_ASK)
        check('失去体力濒死会询问救援', !!ask, queue(s))
        if (ask) {
            const rescueRes = handleRespond(s, HUMAN_PLAYER_ID, { action: 'peach', cardId: 'yj-peach' } as any)
            check('救援结算成功', !(rescueRes && 'error' in rescueRes), rescueRes)
            check('失去体力濒死被救回后不询问遗计',
                !s.pendingResponseQueue.some((p: any) => pendingCtx(p).skillId === 'guojia_yiji'),
                queue(s))
        }
    }
    {
        // 对照：真正受到伤害后（濒死被救回）仍然询问遗计
        const { s, gj } = setup(85)
        dealDamage(s, s.generals[0], gj, 1)
        const ask = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.PEACH_SAVE_ASK)
        check('受到伤害濒死也会询问救援', !!ask, queue(s))
        if (ask) {
            handleRespond(s, HUMAN_PLAYER_ID, { action: 'peach', cardId: 'yj-peach' } as any)
            check('受到伤害后正常询问遗计',
                s.pendingResponseQueue.some((p: any) => ['guojia_yiji', 'guojia_jie_yiji'].includes(pendingCtx(p).skillId ?? '')),
                queue(s))
        }
    }
}

console.log('[濒死询问：轮转换对象 + 兜底结算]')
{
    const s = build(['sunquan', 'huatuo', 'jiangwei'], ['zhangfei', 'guojia', 'zhenji'], 86)
    const zf = s.generals[0]
    const jw = s.generals[5]
    s.activeGeneralIndex = 5
    zf.hp = 2
    zf.hand = []
    jw.hand = [
        card('dy-w', BasicCardName.WINE, CardSuit.DIAMOND, 9),
        card('dy-s', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    s.deck = Array.from({ length: 12 }, (_, i) => card('dyd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dy-w', targetIndices: [] } as any)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'dy-s', targetIndices: [0] } as any)
    handleRespond(s, AI_PLAYER_ID, {} as any)   // 张飞不出闪 → 2 点伤害 → 濒死
    const firstAsk = s.pendingResponseQueue[0]
    check('酒杀造成濒死并询问救援',
        firstAsk?.type === ResponseType.PEACH_SAVE_ASK && zf.hp <= 0,
        { type: firstAsk?.type, hp: zf.hp })
    const before = s.pendingResponseQueue[0]
    const beforeAsker = before?.targetGeneralIndex
    handleRespond(s, AI_PLAYER_ID, {} as any)   // 张飞放弃
    const after = s.pendingResponseQueue[0]
    check('放弃后轮转给下一名角色', !!after && after.type === ResponseType.PEACH_SAVE_ASK
        && after.targetGeneralIndex !== beforeAsker,
        { before: beforeAsker, after: after?.targetGeneralIndex })
    check('轮转时换成新的询问对象（调用方靠身份判断推进）', after !== before, 'same object')

    // 模拟旧 bug：濒死询问被外部丢弃
    s.pendingResponseQueue = s.pendingResponseQueue.filter((p: any) => p.type !== ResponseType.PEACH_SAVE_ASK)
    processAutoExecutePending(s)
    check('濒死询问丢失时兜底判定阵亡', !zf.alive, `alive=${zf.alive} hp=${zf.hp}`)
}

console.log('[嘲讽向量]')
{
    const hand = (n: number) => Array.from({ length: n }, (_, i) =>
        card(`tv-h${i}`, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 1))

    const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'lusu_jie', 'zhangfei'], 120)
    const gj = s.generals[0]
    const ls = s.generals[1]
    const zf = s.generals[2]
    check('郭嘉：主动低、被动强（负值）', activeAbility(s, gj) < 40 && passiveAbility(s, gj) < -60,
        { active: activeAbility(s, gj), passive: passiveAbility(s, gj) })
    check('鲁肃：主动高、无被动防御', activeAbility(s, ls) > 80 && passiveAbility(s, ls) === 0,
        { active: activeAbility(s, ls), passive: passiveAbility(s, ls) })
    check('指定武将近战预设生效',
        tauntPresetOf('lusu_jie').active === 95 && tauntPresetOf('lusu_jie').hand === 9 &&
        tauntPresetOf('shenlusu').active === 90 && tauntPresetOf('shenlusu').hand === 9 &&
        tauntPresetOf('lvbu').active === 40 && tauntPresetOf('lvbu_jing').active === 40 &&
        tauntPresetOf('zhangfei').hand === 7 && tauntPresetOf('zhangfei_jie').hand === 7,
        [tauntPresetOf('lusu_jie'), tauntPresetOf('shenlusu'), tauntPresetOf('lvbu'), tauntPresetOf('zhangfei')])
    check('无防御被动为 0，防御被动为负',
        tauntPresetOf('lusu_jie').passive === 0 && tauntPresetOf('shenlusu').passive === 0 &&
        tauntPresetOf('guojia').passive < 0 && tauntPresetOf('xiahoudun').passive < 0)

    const zfBase = activeAbility(s, zf)
    zf.hand = hand(6)
    check('张飞手牌越多主动能力越高', activeAbility(s, zf) > zfBase + 10,
        { before: zfBase, after: activeAbility(s, zf) })
    zf.hand = []

    const activeBase = activeAbility(s, gj)
    gj.judgeZone = [card('tv-le', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6,
        CardCategory.TRICK, { trickType: 'delayed' })]
    const withLe = activeAbility(s, gj)
    gj.judgeZone = [card('tv-bing', TrickCardName.SUPPLY_SHORTAGE, CardSuit.CLUB, 6,
        CardCategory.TRICK, { trickType: 'delayed' })]
    const withBing = activeAbility(s, gj)
    gj.judgeZone = []
    check('乐不思蜀明显降低主动能力', withLe < activeBase - 20, { base: activeBase, withLe })
    check('兵粮寸断降低主动能力但弱于乐', withBing < activeBase && withBing > withLe,
        { withBing, withLe })
    gj.flipped = true
    check('翻面降低主动能力', activeAbility(s, gj) < activeBase - 30, activeAbility(s, gj))
    gj.flipped = false

    const s2 = build(['sunquan', 'huatuo', 'caocao'], ['weiyan', 'lusu_jie', 'zhangfei'], 121)
    const wy = s2.generals[0]
    const wyBase = activeAbility(s2, wy)
    wy.usedLimitedSkills = ['weiyan_qimou']
    check('限定技用掉后主动能力下降', activeAbility(s2, wy) < wyBase - 15,
        { before: wyBase, after: activeAbility(s2, wy) })

    const s3 = build(['sunquan', 'huatuo', 'caocao'], ['sunce', 'lusu_jie', 'zhangfei'], 122)
    const sc = s3.generals[0]
    const scBase = activeAbility(s3, sc)
    sc.awakened = true
    check('觉醒后主动能力提升', activeAbility(s3, sc) > scBase + 10,
        { before: scBase, after: activeAbility(s3, sc) })

    const s4 = build(['sunquan', 'huatuo', 'caocao'], ['zhangfei', 'lusu_jie', 'guojia'], 123)
    const t = s4.generals[0]
    t.hp = t.maxHp
    t.hand = hand(4)
    t.equip.armor = card('tv-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    t.equip.plus_horse = card('tv-horse', EquipmentCardName.PLUS_HORSE, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE })
    const healthy = healthState(s4, t)
    t.hp = 1
    t.hand = []
    delete t.equip.armor
    delete t.equip.plus_horse
    const weak = healthState(s4, t)
    check('体力/手牌/防具越差健康状态越低', healthy > weak + 30, { healthy, weak })

    const commander = s4.generals[1]
    check('主帅身份单独计价', identityValue(commander) === 100 && identityValue(t) === 0,
        { commander: identityValue(commander), flank: identityValue(t) })

    // 同一健康状态下，主动高的鲁肃比卖血的郭嘉更该先压
    const gja = s4.generals[2]
    const lsa = s4.generals[1]
    for (const g of [gja, lsa]) {
        g.seatRole = SeatRole.FLANK_A
        g.hp = g.maxHp
        g.hand = hand(2)
        g.equip = {}
    }
    check('主动高的目标嘲讽更高',
        tauntScore(tauntVector(s4, lsa)) > tauntScore(tauntVector(s4, gja)) + 50,
        { lusu: tauntScore(tauntVector(s4, lsa)), guojia: tauntScore(tauntVector(s4, gja)) })

    // 连携：郭嘉 + 小乔比郭嘉 + 无关武将更能放大主动/被动
    const withSynergy = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'xiaoqiao', 'zhangfei'], 124)
    const alone = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'lusu_jie', 'zhangfei'], 124)
    check('队友连携使郭嘉的被动更负',
        activeAbility(withSynergy, withSynergy.generals[0]) > activeAbility(alone, alone.generals[0]) + 3 &&
        passiveAbility(withSynergy, withSynergy.generals[0]) < passiveAbility(alone, alone.generals[0]) - 2)
}

console.log('[曹髦]')
{
    // 忿肆：锁定的【杀】走完整结算（距离、闪），不是直接扣血
    const fs = build(['caomao', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 90)
    const fsCao = fs.generals[3]
    fs.generals[0].hp = 2
    fs.generals[1].hp = 2
    fs.generals[2].hp = 3
    fs.generals[4].hp = 1
    fs.generals[5].hp = 1
    const fsVictim = fs.generals[2]
    fsVictim.hand = []
    fs.activeGeneralIndex = 3
    fs.activePlayerFaction = Faction.WARM
    fs.turnPhase = TurnPhase.TURN_START
    fs.deck = Array.from({ length: 8 }, (_, i) =>
        card('fsd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    const fsHp = fsCao.hp
    const fsVictimHp = fsVictim.hp
    runTurnStart(fs)
    check('忿肆令体力最高者受到1点伤害', fsVictim.hp === fsVictimHp - 1, `${fsVictimHp} -> ${fsVictim.hp}`)
    const fsDodge = fs.pendingResponseQueue.find((p: any) => p.type === ResponseType.DODGE)
    check('忿肆的【杀】进入闪响应结算', !!fsDodge, queue(fs))
    if (fsDodge) {
        fs.pendingResponseQueue = [fsDodge]
        handleRespond(fs, HUMAN_PLAYER_ID, {} as any)
        check('忿肆的【杀】命中后曹髦受到伤害', fsCao.hp === fsHp - 1, `${fsHp} -> ${fsCao.hp}`)
    }

    // 决讨：出牌阶段开始时询问，确认后依次使用牌堆底的牌直到不能使用
    check('忿肆的视为【杀】不计入曹髦本回合的【杀】次数',
        fs.attackUsedThisTurn === 0, fs.attackUsedThisTurn)

    // 潜龙：普通受伤（非濒死）也要询问
    const ql = build(['caomao', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 93)
    const qlCao = ql.generals[3]
    ql.deck = Array.from({ length: 6 }, (_, i) =>
        card('qld' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    dealDamage(ql, ql.generals[0], qlCao, 1)
    const qlAsk = findPending(ql, 'caomao_qianlong')
    check('潜龙：普通受伤后询问', !!qlAsk, queue(ql))
    if (qlAsk) {
        const qlDeckBefore = ql.deck.length
        ql.pendingResponseQueue = [qlAsk]
        handleRespond(ql, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['qld2'] } as any)
        check('潜龙：按选择获得一张，其余置于牌堆底',
            qlCao.hand.some((c: any) => c.id === 'qld2') && ql.deck.length === qlDeckBefore - 1,
            `${qlCao.hand.map((c: any) => c.id)}/${ql.deck.map((c: any) => c.id)}`)
    }

    const jt = build(['caomao', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 91)
    const jtCao = jt.generals[3]
    jtCao.hp = 1
    jt.generals[2].hand = []
    jt.deck = [
        card('jt-top', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('jt-bottom', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    beginActionPhase(jt, jtCao)
    const jtAsk = findPending(jt, 'caomao_juetao')
    check('体力为1时出牌阶段开始询问决讨', !!jtAsk, queue(jt))
    if (jtAsk) {
        jt.pendingResponseQueue = [jtAsk]
        const jtDeckBefore = jt.deck.length
        handleRespond(jt, HUMAN_PLAYER_ID, { action: 'confirm', targetIndex: 2 } as any)
        check('决讨从牌堆底取牌使用', jt.deck.length === jtDeckBefore - 1 && jt.deck[0]?.id === 'jt-top',
            jt.deck.map((c: any) => c.id))
        check('决讨标记为已发动', jtCao.usedLimitedSkills.includes('caomao_juetao'), jtCao.usedLimitedSkills)
        const jtDodge = jt.pendingResponseQueue.find((p: any) => p.type === ResponseType.DODGE)
        check('决讨使用的【杀】正常询问闪', !!jtDodge, queue(jt))
        if (jtDodge) {
            jt.pendingResponseQueue = [jtDodge]
            handleRespond(jt, AI_PLAYER_ID, { action: 'pass' } as any)
            check('决讨使用的【杀】照常结算伤害', jt.generals[2].hp === 3, jt.generals[2].hp)
        }
    }

    // 决讨：牌堆底是不能主动使用的【闪】时立刻停止，牌留在牌堆底
    const jt2 = build(['caomao', 'huatuo', 'sunquan'], ['guojia', 'zhenji', 'xiahoudun'], 92)
    const jt2Cao = jt2.generals[3]
    jt2Cao.hp = 1
    jt2.deck = [card('jt2-bottom', BasicCardName.DODGE, CardSuit.HEART, 4)]
    jt2.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: { skillId: 'caomao_juetao', skillName: '决讨', juetaoCandidates: [0, 1, 2] },
    }]
    handleRespond(jt2, HUMAN_PLAYER_ID, { action: 'confirm', targetIndex: 0 } as any)
    check('不能使用的牌留在牌堆底并停止',
        jt2.deck.length === 1 && jt2.deck[0].id === 'jt2-bottom' && jt2Cao.hand.length === 0,
        { deck: jt2.deck.map((c: any) => c.id), hand: jt2Cao.hand.map((c: any) => c.id) })
}

finishChecks('检查')
