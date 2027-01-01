/**
 * AI 决策检查续片：技能决策、白板技能、弃牌与推断、配置与自对弈。
 */

/**
 * 单机引擎回归检查：npm run check --workspace=client
 * 全部用例使用固定随机种子，失败时退出码非 0。
 */
import {
    Faction, SeatRole, GamePhase, TurnPhase, CardSuit, CardCategory, ActionUnitType,
    BasicCardName, TrickCardName, TrickType, EquipSlot, EquipmentCardName, ResponseType, GameMode,
} from 'sgsoffline-shared'
import { createGeneralInstance, getHandLimit, getAttackRange, getSeatDistance, toClientView, addLog, maybeChunlaoPickup } from '../../src/engine/game-state'
import { getGeneralById, getSkillDefById, GENERALS, BRAWL_POOL_IDS, BALANCE_POOL_IDS, BALANCE_EXT_POOL_IDS, CLASSIC_POOL_IDS, skillBaseId } from '../../src/engine/generals'
import { positionScore } from '../../src/engine/position-score'
import { generalHasSkill } from '../../src/engine/skill-state'
import {
    dealDamage, handleRespond, handleUseCard, handleUseSkill, handleNegateRespond, negateWindowTimeout, processAutoExecutePending,
    triggerJiangJieDiscard, triggerQingzheng, triggerShuzhiChoose, loseHp, syncCardState, triggerGoude,
    markDaili, triggerDaili, maybeZhuri, kingdomOf, maybePingjian, performSkillJudge, maybeHongyuan,
    maybeZongxuan, triggerQiaojiChoose, tryResetChain, triggerKudu, triggerKuduDraw, triggerJueTu,
    triggerYuzhiRoundStart, triggerYuzhiRoundEnd, triggerJieliEnd,
    triggerJianjiTurnEnd, triggerJianyuanChenya, resolveLuoshenJudge,
    triggerCongshi, triggerLipanTurnEnd, triggerChumingTurnEnd,
    maybeBolanActionPhasePrompt, expireBolan,
    maybeXiongjinActionStart, maybeXiongjinDiscardPhase, maybeJinjinReturn, maybeShijiEnd, maybeSilunPrep,
    maybeShanduanPhase, maybeHuaiyuanLosses, maybeHuaiyuanDeathTransfer, maybeWeishuDraw, maybeWeishuDiscard,
    askLuoying, maybeTianfengSijian, noteExpansionCardUsed, takeRejectedActions
} from '../../src/engine/game-actions'
import { createLocalMatch, localDeployGenerals, pickSequenceFor, HUMAN_PLAYER_ID, HUMAN2_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { cardUseInfo, skillUseInfo, borrowSwordPairOk } from '../../src/engine/legal-actions'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { aiAct, aiDraft, aiRespond, decideNegateByValue, decidePickYield, discardKeepDelta, draftScore, keepValueInContext, listPlayOptions, optionKeyOfCard, predictRivalPick, publicViolations, runPlayOption, takeDiscardTrace, takePlayTrace, takeRespondTrace, DEFAULT_SKILL_SCORE, SKILL_SCORE, skillScoreOf, COMMANDER_FIT } from '../../src/engine/local-ai'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { slashDamageAgainst } from '../../src/engine/ai-forecast'
import { aiState } from '../../src/engine/local-ai-state'
import { roleFitOf, deployRoleTerm, ROLE_FIT_WEIGHT } from '../../src/engine/ai-draft'
import { rolesOf } from '../../src/engine/general-meta'
import { blockedByKongcheng, blockedByWeimu, fendiDodgeLimit, immuneToCardsView, negateOptions, pickDodge, pickSlash, pickYiliePair } from '../../src/engine/ai-respond-helpers'
import { pickSharedTarget } from '../../src/engine/ai-respond-helpers'
import { isRedCard } from '../../src/engine/card-utils'
import { classifyMistake, classifyTraces } from './_mistakes'
import { atLeastOneChance, expectedSlashes, KEY_CARD_COUNTS } from '../../src/engine/deck-meta'
import { duplicateEquipPenalty, duplicateKeepDelta, keepBaseOf, keepTieBreak, skillKeepDelta, spendCostOf, useValueOf } from '../../src/engine/ai-keep'
import { handTendencyOf } from '../../src/engine/hand-tendency'
import { applyChoicePatches, experimentOn, loadPatchBank, takePatchChanges } from '../../src/engine/ai-variant'
import { auditGeneralTables } from '../../src/engine/general-tables'
import { aiConfigEntries, validateAiConfig, type AiConfigEntry } from '../../src/engine/ai-config'
import { TENDENCY_RULES, ROLE_TENDENCY, roleTendencyOf, cardConcentrationWeight, cardNameLenWeight, cardSuitWeight, cardTendencyWeight, NEUTRAL_HAND_TENDENCY, TENDENCY_KEYS } from '../../src/engine/hand-tendency'
import { enemyRankScore, estimateAction, negateCounterDirection, negateScore, NEGATE_THRESHOLD, presetPriority, reachableFocus, turnValueOf, viableActions } from '../../src/engine/ai-policy'
import { analyzeStrategy } from '../../src/engine/ai-strategy'
import {
    decideUnregisteredSkill, scoreSkillOption,
} from '../../src/engine/ai-skill'
import {
    enemyPlans, exportDeckTop, guessHand, handDodgeChance, importDeckTop, knownDeckTop, knownHand,
    poolView, predictEnemyTurn, rememberCards, rememberDeckTop, teamResource, groupAtLeastOne,
} from '../../src/engine/ai-memory'
import { doomedFlankInfo } from '../../src/engine/ai-forecast'
import {
    activeAbility, focusMargin, healthState, identityValue, overallTaunt, passiveAbility,
    tauntBreakdown, tauntPresetOf, tauntScore, tauntVector, threatLevel, TAUNT_MODEL, TAUNT_WEIGHTS,
} from '../../src/engine/ai-taunt'
import { noteDecline, noteSurplusDiscard, surplusWeightOf } from '../../src/engine/public-events'
import { buildMatch as build, card, check, finishChecks, findPending, queue } from '../harness'
import { createPairMatch, pairPointPick, PAIR_SEAT_FACTIONS } from '../../src/modes/HappyPair/pair-match'
import { createLandlordMatch, landlordPointPick } from '../../src/modes/FightTheLandlord/landlord-match'
import { runTurnStart } from '../../src/engine/turn-start-phase'
import { ganggengPayCards, jiusiSlashTarget, shenxingComboPay } from '../../src/engine/general-playbook'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import { lethalLine } from '../../src/engine/lethal'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { beginActionPhase } from '../../src/engine/turn-action-phase'
import { pendingCtx } from '../../src/engine/pending-context'
import { LEAF_SCALE, VALUE_WEIGHTS, leafScore, logistic, scoreToWinProb, setCandidateValueWeights, valueOf, valueWeightsFor, winProbToScore } from '../../src/engine/ai-value'
import { getRandomCursor, getRandomSeed, setRandomCursor, setRandomSeed } from '../../src/engine/rng'
import {
    pickMacroReps, sequentialStop, macroScore, MACRO_UNIT, MACRO_CLAMP, MACRO_SEQUENTIAL_FLOOR, type MacroRepFunnel,
    DECISION_CLASS_MS, DECISION_NODE_CAP, decisionClassOf, expectimaxBudget, ismctsBudget,
    opponentWeights, combineBranches, responseBeliefKind,
} from '../../src/engine/ai-pimc'
import {
    fitTeachTable, isTeachComplex, parseTeachTable, setActiveTeachTable, teachAdjustment, teachBucketOf,
    teachDeltaOf, teachSampleOfDecision, TEACH_MAX_DELTA, type TeachSample,
} from '../../src/engine/ai-teach'

console.log('[]技能决策')
{
    const opt = (action: string, label = '') => ({ action, label })
    const ctx = { hp: 3, maxHp: 3 }

    check('未登记技能：能摸牌就发动',
        decideUnregisteredSkill([opt('decline', '放弃'), opt('draw', '摸一张牌')], ctx).option === 'draw')
    check('未登记技能：交牌与失去体力不发动',
        !decideUnregisteredSkill([opt('decline', '放弃'), opt('give', '把牌交给对手'), opt('loseHp', '失去1点体力')], ctx).fire)
    check('未登记技能：体力见底时不为摸牌失去体力',
        !decideUnregisteredSkill([opt('decline', '放弃'), opt('loseHp', '失去1点体力，摸三张牌')], { hp: 1, maxHp: 3 }).fire)
    check('选项语义：伤害高于杀高于加上限',
        scoreSkillOption(opt('damage', '造成伤害'), ctx) > scoreSkillOption(opt('sha', '视为使用杀'), ctx)
        && scoreSkillOption(opt('sha', '视为使用杀'), ctx) > scoreSkillOption(opt('limit', '手牌上限+2'), ctx))

}

console.log('[技能预检]')
{
    // 与 cardUseInfo 对称：AI 的 useSkill 先过这一层，引擎要拒的技能不报价——
    // 一次被拒不仅作废这条候选，高价候选被拒还会把整个出牌阶段拉空
    const s = build(['caocao', 'guojia', 'huatuo'], ['zhugeke', 'guojia', 'xiahouyuan'])
    const zg = s.generals[0]
    check('持有且未失效的技能可用', skillUseInfo(s, zg, 'zhugeke_duwu').usable)
    check('合成形态伪 id 不被误杀', skillUseInfo(s, zg, 'zhugeke_duwu_mod1').usable)

    zg.lostSkills = ['zhugeke_duwu']
    const lost = skillUseInfo(s, zg, 'zhugeke_duwu')
    check('已失去的技能不可发动', !lost.usable && lost.reason === '已失去该技能', lost)
    zg.lostSkills = []

    zg.duwuLockedThisPhase = true
    const duwu = skillUseInfo(s, zg, 'zhugeke_duwu')
    check('本阶段失效的技能不可发动', !duwu.usable && /黩武/.test(duwu.reason ?? ''), duwu)
    delete zg.duwuLockedThisPhase
    check('失效标记清除后重新可用', skillUseInfo(s, zg, 'zhugeke_duwu').usable)

    zg.usedLimitedSkills = ['jiaxu_luanwu']
    check('已发动的限定技不可再发动', !skillUseInfo(s, zg, 'jiaxu_luanwu').usable)
    check('限定技标记不牵连其它技能', skillUseInfo(s, zg, 'zhugeke_duwu').usable)
    zg.usedLimitedSkills = []

    s.skillLimitRule = 'limited'
    zg.skillUseCountsThisTurn = { zhugeke_duwu: 5 }
    check('达到回合发动上限后不可发动', !skillUseInfo(s, zg, 'zhugeke_duwu').usable)
    zg.skillUseCountsThisTurn = { zhugeke_duwu: 4 }
    check('未达上限时仍可发动', skillUseInfo(s, zg, 'zhugeke_duwu').usable)
}

console.log('[捷思的发动门槛]')
{
    // 捷思拿一张后要按牌名字数弃回等量张；手牌不足字数时会把刚拿到的牌也弃掉，
    // 等于净丢全部手牌。自对弈 seed 4002 step 199：钟毓用闪/桃/雷杀换了一张立即被弃的牌。
    const s = build(['caocao', 'guojia', 'huatuo'], ['zhongyu', 'sunquan', 'zhenji'], 415)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.attackUsedThisTurn = 0
    // 牌堆留一张 4 字牌名（无懈可击）：报价的字数必须是牌堆里真实存在的，空牌堆不报价
    s.deck = [card('js-deck-negate', TrickCardName.NEGATE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' })]
    for (const g of s.generals) g.hp = g.maxHp
    const zy = s.generals[0]
    const optionsOf = () => listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    zy.hand = [
        card('js-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('js-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    check('手牌少于捷思字数时不发动', !optionsOf().includes('skill:jiesi'), optionsOf())
    for (let i = 0; i < 3; i++) {
        zy.hand.push(card('js-slash' + i, BasicCardName.ATTACK, CardSuit.SPADE, 7 + i))
    }
    check('手牌足够时才报价捷思', optionsOf().includes('skill:jiesi'), optionsOf())
}

console.log('[白板技能：探锋 / 奋剑 / 颂词]')
{
    // 这三个技能原本在 AI 侧一个引用都没有：引擎实现完整、玩家能点，AI 却从不报价，
    // 拿到这些武将等于少一个技能。这里锁两件事：①出牌阶段真的会报价；
    // ②报价能过引擎、并且后续询问能被消化——只加报价而漏了后续问候，会在第二步被抓住。
    const prep = (aiIds: string[], humanIds: string[], seed: number) => {
        const s = build(aiIds, humanIds, seed)
        s.activeGeneralIndex = 0
        s.activePlayerFaction = Faction.COOL
        s.attackUsedThisTurn = 0
        s.generals[0].hasActed = false
        s.deck = []
        for (const g of s.generals) { g.hp = g.maxHp; g.hand = [] }
        return s
    }
    const optsOf = (s: any) => listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    const play = (s: any, key: string) => {
        const opt = listPlayOptions(s, AI_PLAYER_ID).find((o) => o.key === key)
        return opt ? runPlayOption(s, AI_PLAYER_ID, opt.id) : false
    }

    // 探锋：不限次数地视为一张无视防具的【杀】，没有杀额也该发
    const tf = prep(['sunquan', 'guojia', 'zhenji'], ['lujing_zu', 'caocao', 'huatuo'], 921)
    check('探锋：本阶段未发动时进入候选', optsOf(tf).includes('skill:lujing_zu_tanfeng'), optsOf(tf))
    check('探锋：报价能真正执行', play(tf, 'skill:lujing_zu_tanfeng'),
        tf.log.map((l: any) => l.text).join(' || '))
    check('探锋：执行后落到选目标询问', !!findPending(tf, 'lujing_zu_tanfeng_target'), queue(tf))
    handleRespond(tf, AI_PLAYER_ID, { targetIndex: 3 } as any)
    check('探锋：选目标后询问被消化（不是死询问）',
        !findPending(tf, 'lujing_zu_tanfeng_target'), queue(tf))

    // 奋剑：视为不计次数的【杀】，三项里选一项；每阶段只打第一次，避免「该项已使用」
    const fj = prep(['sunquan', 'guojia', 'zhenji'], ['chentai_zu', 'caocao', 'huatuo'], 922)
    check('奋剑：本阶段未发动时进入候选', optsOf(fj).includes('skill:chentai_zu_fenjian'), optsOf(fj))
    check('奋剑：报价能真正执行', play(fj, 'skill:chentai_zu_fenjian'),
        fj.log.map((l: any) => l.text).join(' || '))
    const fjPending: any = findPending(fj, 'chentai_zu_fenjian_choice')
    check('奋剑：执行后落到攻击范围三选一', !!fjPending && (fjPending.context?.options?.length ?? 0) > 0, queue(fj))
    const fjAction = fjPending?.context?.options?.[0]?.action
    if (fjAction) handleRespond(fj, AI_PLAYER_ID, { action: fjAction } as any)
    check('奋剑：选项回执后询问被消化',
        !findPending(fj, 'chentai_zu_fenjian_choice'), queue(fj))

    // 颂词：敌方手牌多于体力就令其弃两张；每阶段每名角色限一次
    const sc = prep(['sunquan', 'guojia', 'zhenji'], ['chenlin', 'caocao', 'huatuo'], 923)
    // 郭嘉 3 体力、4 张手牌：手牌多于体力，走「令其弃两张」的分支
    sc.generals[4].hand = [
        card('sc-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('sc-b', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('sc-c', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('sc-d', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
    ]
    check('颂词：敌方手牌多于体力时进入候选', optsOf(sc).includes('skill:chenlin_songci'), optsOf(sc))
    check('颂词：报价能真正执行', play(sc, 'skill:chenlin_songci'),
        sc.log.map((l: any) => l.text).join(' || '))
    const scPending: any = findPending(sc, 'chenlin_songci_discard')
    check('颂词：执行后由目标进入弃牌询问', !!scPending && scPending.targetGeneralIndex === 4, queue(sc))
    check('颂词：引擎记下已发动的选项，报价据此跳过该选项',
        (sc.generals[0].songciUsedOptions ?? []).includes('discard'), sc.generals[0].songciUsedOptions)
}

console.log('[白板技能技能实现：扫奸 / 伪溃]')
{
    // 这两条的报价都在「看别人的手牌再指定」上：候选牌不在自己手里，
    // 通用 respondSkillPickCard 会在自己手牌里过滤出空集、直接 decline，
    // 所以在 _checks-ai 里必须同时锁「会报价」和「后续询问由专门分支接住」。
    const prep = (aiIds: string[], humanIds: string[], seed: number) => {
        const s = build(aiIds, humanIds, seed)
        s.activeGeneralIndex = 0
        s.activePlayerFaction = Faction.COOL
        s.attackUsedThisTurn = 0
        s.generals[0].hasActed = false
        s.deck = []
        for (const g of s.generals) { g.hp = g.maxHp; g.hand = [] }
        return s
    }
    const optsOf = (s: any) => listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    const play = (s: any, key: string) => {
        const opt = listPlayOptions(s, AI_PLAYER_ID).find((o) => o.key === key)
        return opt ? runPlayOption(s, AI_PLAYER_ID, opt.id) : false
    }

    // 扫奸：指定越靠后的牌弃得越多（引擎从手牌顶依次弃到这张，封顶 5 张）
    const sao = prep(['caocao', 'huatuo', 'zhenji'], ['yangqiu', 'sunquan', 'guojia'], 924)
    const saoVictim = sao.generals[3]
    saoVictim.hand = ['a', 'b', 'c', 'd', 'e', 'f']
        .map((id, i) => card('sa' + id, BasicCardName.ATTACK, CardSuit.SPADE, i + 2))
    check('扫奸：手牌最多的敌人进入候选', optsOf(sao).includes('skill:yangqiu_saojian'), optsOf(sao))
    check('扫奸：报价能真正执行', play(sao, 'skill:yangqiu_saojian'),
        sao.log.map((l: any) => l.text).join(' || '))
    const saoPick: any = findPending(sao, 'yangqiu_saojian_pick')
    check('扫奸：执行后落到选牌询问，候选是目标整副手牌',
        !!saoPick && (pendingCtx(saoPick).candidateCardIds as string[]).length === 6, queue(sao))
    aiRespond(sao, AI_PLAYER_ID)
    check('扫奸：AI 指定最后一副牌里的末位（≤5 张），目标弃满 5 张且询问被消化',
        saoVictim.hand.length === 1 && !findPending(sao, 'yangqiu_saojian_pick')
        && sao.discard.filter((c: any) => c.id.startsWith('sa')).length === 5,
        `hand=${saoVictim.hand.map((c: any) => c.id)} disc=${sao.discard.filter((c: any) => c.id.startsWith('sa')).length} queue=${queue(sao)}`)

    // 伪溃：失去 1 点体力看手牌并获得其中一张，然后视为对其使用一张【杀】
    const wk = prep(['caocao', 'huatuo', 'zhenji'], ['caoren_sp', 'sunquan', 'guojia'], 925)
    const wkVictim = wk.generals[3]
    wkVictim.hand = [
        card('wk-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('wk-b', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    check('伪溃：有手牌敌人进入候选', optsOf(wk).includes('skill:caoren_weikui'), optsOf(wk))
    const wkHp = wk.generals[0].hp
    check('伪溃：报价能真正执行并付出 1 点体力', play(wk, 'skill:caoren_weikui')
        && wk.generals[0].hp === wkHp - 1, `hp=${wk.generals[0].hp}`)
    check('伪溃：执行后落到选牌询问', !!findPending(wk, 'caoren_weikui_pick'), queue(wk))
    aiRespond(wk, AI_PLAYER_ID)
    check('伪溃：AI 指定最值钱的【桃】并获得它，询问被消化',
        wkVictim.hand.map((c: any) => c.id).join(',') === 'wk-a'
        && wk.generals[0].hand.some((c: any) => c.id === 'wk-b')
        && !wk.discard.some((c: any) => c.id === 'wk-b')
        && !findPending(wk, 'caoren_weikui_pick'),
        `hand=${wkVictim.hand.map((c: any) => c.id)} got=${wk.generals[0].hand.map((c: any) => c.id)} queue=${queue(wk)}`)
    // 体力 1 时自伤会直接进濒死，不该报价
    const wkLow = prep(['caocao', 'huatuo', 'zhenji'], ['caoren_sp', 'sunquan', 'guojia'], 926)
    wkLow.generals[0].hp = 1
    wkLow.generals[3].hand = [card('wl-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    check('伪溃：体力 1 时不自伤报价', !optsOf(wkLow).includes('skill:caoren_weikui'), optsOf(wkLow))

    // 捷思（钟毓）：字数必须是牌堆里真实存在的牌名。原来 4、2 都没有时硬报 3，
    // 牌堆里只剩 1 字牌名时会被引擎拒（自对弈 seed 1011：牌堆中没有牌名字数为3的牌）。
    const js = prep(['caocao', 'huatuo', 'zhenji'], ['zhongyu', 'sunquan', 'guojia'], 927)
    js.deck = [card('js-1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    js.generals[0].hand = [
        card('js-2', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
        card('js-3', BasicCardName.DODGE, CardSuit.CLUB, 5),
        card('js-4', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ]
    check('捷思：牌堆只剩 1 字牌名时报 1 字，报价能被引擎接受',
        play(js, 'skill:jiesi') && js.log.some((l: any) => l.text.includes('捷思')),
        js.log.map((l: any) => l.text).join(' || '))
    const jsEmpty = prep(['caocao', 'huatuo', 'zhenji'], ['zhongyu', 'sunquan', 'guojia'], 928)
    jsEmpty.deck = []
    jsEmpty.generals[0].hand = [
        card('je-1', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
        card('je-2', BasicCardName.DODGE, CardSuit.CLUB, 5),
    ]
    check('捷思：牌堆为空时不报价', !optsOf(jsEmpty).includes('skill:jiesi'), optsOf(jsEmpty))
}
console.log('[白板技能技能实现：清忠 / 秉正]')
{
    const prep = (aiIds: string[], humanIds: string[], seed: number) => {
        const s = build(aiIds, humanIds, seed)
        s.activeGeneralIndex = 0
        s.activePlayerFaction = Faction.COOL
        s.attackUsedThisTurn = 0
        s.generals[0].hasActed = false
        s.deck = []
        for (const g of s.generals) { g.hp = g.maxHp; g.hand = [] }
        return s
    }
    const mk = (id: string, i: number) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, 2 + i)
    const optsOf = (s: any) => listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    const play = (s: any, key: string) => {
        const opt = listPlayOptions(s, AI_PLAYER_ID).find((o) => o.key === key)
        return opt ? runPlayOption(s, AI_PLAYER_ID, opt.id) : false
    }

    // 清忠（鲁芝）：出牌阶段开始时白摸两张，本阶段结束再和手牌最少的人换手牌。
    // 判定口径：自己是（并列）最少 → 换不了，纯赚；否则只在「最少的人是队友」时发。
    const qzSolo = prep(['caocao', 'guojia', 'huatuo'], ['luzhi', 'sunquan', 'zhenji'], 931)
    for (const i of [1, 2, 3, 4, 5]) qzSolo.generals[i].hand = [mk('qq' + i, i)]
    const qzSoloPayload: any = {}
    respondSkillActivateConfirm(qzSolo, AI_PLAYER_ID,
        { skillId: 'luzhi_qingzhong', skillName: '清忠' } as any, 0, qzSoloPayload)
    check('清忠：自己手牌并列最少（换不出去）时确认', qzSoloPayload.action === 'confirm', qzSoloPayload.action)

    const qzFoeMin = prep(['caocao', 'guojia', 'huatuo'], ['luzhi', 'sunquan', 'zhenji'], 932)
    qzFoeMin.generals[0].hand = [mk('qf0a', 0), mk('qf0b', 1), mk('qf0c', 2), mk('qf0d', 3), mk('qf0e', 4)]
    qzFoeMin.generals[3].hand = [mk('qf3', 5)]
    for (const i of [1, 2, 4, 5]) qzFoeMin.generals[i].hand = [mk('qf' + i + 'a', 0), mk('qf' + i + 'b', 1)]
    const qzFoePayload: any = {}
    respondSkillActivateConfirm(qzFoeMin, AI_PLAYER_ID,
        { skillId: 'luzhi_qingzhong', skillName: '清忠' } as any, 0, qzFoePayload)
    check('清忠：手牌最少的是敌人、自己又不缺牌时不发', qzFoePayload.action === 'decline', qzFoePayload.action)

    // 端到端：出牌阶段入口的确认被 AI 接住，真摸两张并挂上阶段末交换标记
    const qzRun = prep(['caocao', 'guojia', 'huatuo'], ['luzhi', 'sunquan', 'zhenji'], 933)
    qzRun.deck = [mk('qr1', 0), mk('qr2', 1)]
    for (const i of [1, 2, 3, 4, 5]) qzRun.generals[i].hand = [mk('qr' + i, 2)]
    qzRun.turnPhase = TurnPhase.ACTION
    beginActionPhase(qzRun, qzRun.generals[0])
    check('清忠：出牌阶段开始时弹出确认询问', !!findPending(qzRun, 'luzhi_qingzhong'), queue(qzRun))
    aiRespond(qzRun, AI_PLAYER_ID)
    check('清忠：确认后摸两张并记下本阶段末要交换手牌',
        qzRun.generals[0].hand.length === 2 && qzRun.generals[0].qingzhongActive === true
        && !findPending(qzRun, 'luzhi_qingzhong'),
        `hand=${qzRun.generals[0].hand.length} active=${qzRun.generals[0].qingzhongActive} queue=${queue(qzRun)}`)

    // 并列最少时选谁换：候选里同时有队友和敌人，应给队友
    const qzPick = prep(['caocao', 'guojia', 'huatuo'], ['luzhi', 'sunquan', 'zhenji'], 934)
    const qzTargetPayload: any = {}
    respondChooseTarget(qzPick, AI_PLAYER_ID,
        { skillId: 'luzhi_qingzhong', candidateIndices: [4, 1], mandatory: true, endPhase: true } as any,
        0, qzTargetPayload)
    check('清忠：并列最少时优先把牌换给队友（候选 4=敌、1=友）', qzTargetPayload.targetIndex === 1, qzTargetPayload.targetIndex)

    // 秉正（董允）：队友手牌恰好差 1 时推回体力值，自己白摸一张，再把一张废牌塞给他
    const bz = prep(['caocao', 'guojia', 'huatuo'], ['dongyun', 'sunquan', 'zhenji'], 935)
    bz.deck = [mk('bz1', 0), mk('bz2', 1), mk('bz3', 2)]
    // 甄姬（2 号位队友）3 体力、4 张手牌：差 1，弃一张正好归位
    bz.generals[2].hand = [mk('bza', 0), mk('bzb', 1), mk('bzc', 2), mk('bzd', 3)]
    bz.generals[0].hand = [mk('bz0a', 0), mk('bz0b', 1)]
    check('秉正：队友手牌比体力多 1 时进入候选',
        bz.generals[2].hp === 3 && optsOf(bz).includes('skill:dongyun_bingzheng'), optsOf(bz))
    check('秉正：报价能真正执行', play(bz, 'skill:dongyun_bingzheng'),
        bz.log.map((l: any) => l.text).join(' || '))
    check('秉正：执行后弹出「弃一张 / 摸一张」二选一',
        !!findPending(bz, 'dongyun_bingzheng') && bz.generals[2].hand.length === 4, queue(bz))
    aiRespond(bz, AI_PLAYER_ID)
    check('秉正：AI 选「弃一张」后弹出目标人工选牌（不自动弃第一张）',
        !!findPending(bz, 'dongyun_bingzheng_pick') && bz.generals[2].hand.length === 4, queue(bz))
    aiRespond(bz, AI_PLAYER_ID)
    check('秉正：目标弃一张后手牌推回体力值，自己也摸一张',
        bz.generals[2].hand.length === 3 && bz.generals[0].hand.length === 3
        && bz.log.some((l: any) => l.text.includes('弃置一张手牌')),
        `target=${bz.generals[2].hand.length} self=${bz.generals[0].hand.length}`)
    check('秉正：触发给牌询问（手牌数等于体力值后自己摸的那张可以给出去）',
        !!findPending(bz, 'dongyun_bingzheng'), queue(bz))
    aiRespond(bz, AI_PLAYER_ID)
    check('秉正：给牌询问被消化，队友拿回 4 张、董允回到 2 张',
        bz.generals[2].hand.length === 4 && bz.generals[0].hand.length === 2
        && bz.pendingResponseQueue.length === 0,
        `target=${bz.generals[2].hand.length} self=${bz.generals[0].hand.length} queue=${queue(bz)}`)

    // 没有人「差 1」时不报价：全员手牌数都等于体力值
    const bzNo = prep(['caocao', 'guojia', 'huatuo'], ['dongyun', 'sunquan', 'zhenji'], 936)
    for (const i of [1, 2, 3, 4, 5]) {
        const g = bzNo.generals[i]
        g.hand = Array.from({ length: g.hp }, (_, k) => mk('bn' + i + k, k))
    }
    check('秉正：没有手牌数不等于体力值的角色时不报价',
        !optsOf(bzNo).includes('skill:dongyun_bingzheng'), optsOf(bzNo))
}
console.log('[白板技能技能实现：孤城 / 周旋]')
{
    const prep = (aiIds: string[], humanIds: string[], seed: number) => {
        const s = build(aiIds, humanIds, seed)
        s.activeGeneralIndex = 0
        s.activePlayerFaction = Faction.COOL
        s.attackUsedThisTurn = 0
        s.generals[0].hasActed = false
        s.deck = []
        for (const g of s.generals) { g.hp = g.maxHp; g.hand = [] }
        return s
    }
    const mk = (id: string, i: number, name: any = BasicCardName.ATTACK) => card(id, name, CardSuit.SPADE, 2 + i)
    const optsOf = (s: any) => listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    const play = (s: any, key: string) => {
        const opt = listPlayOptions(s, AI_PLAYER_ID).find((o) => o.key === key)
        return opt ? runPlayOption(s, AI_PLAYER_ID, opt.id) : false
    }

    // 孤城（族陆康）：奖励在「没赢」上（X=1 弃对方一张＋本回合【杀】不计次数），
    // 成本只是两张拼点牌进弃牌堆、收尾再摸回来，所以只要对面有手牌就该报价。
    const gk = prep(['sunquan', 'guojia', 'zhenji'], ['lukang_zu', 'caocao', 'huatuo'], 941)
    gk.deck = [mk('gkd1', 0), mk('gkd2', 1), mk('gkd3', 2)]
    gk.generals[0].hand = [mk('gka', 0), mk('gkb', 10)]
    gk.generals[3].hand = [mk('gkc', 5), mk('gkf', 6)]
    gk.generals[4].hand = [mk('gke', 7)]
    check('孤城：本阶段未发动、对面有手牌时进入候选',
        optsOf(gk).includes('skill:lukang_zu_gucheng'), optsOf(gk))
    check('孤城：报价能真正执行', play(gk, 'skill:lukang_zu_gucheng'),
        gk.log.map((l: any) => l.text).join(' || '))
    // AI 发动时本来就带目标，现在这份目标会被引擎直接采用，不再追问一次
    check('孤城：AI 带的目标被采用，不再追问选目标',
        !findPending(gk, 'lukang_zu_gucheng_target'), queue(gk))
    const gkPin = findPending(gk, 'pindian')
    check('孤城：AI 选完目标后开始拼点，选的是手牌最多的敌人（3 号位两张）',
        !!gkPin && gk.pindian?.opponentIndex === 3, JSON.stringify(gk.pindian))
    // 拼点牌：想输就挑点数最小的一张（手里 2 点与 12 点，应出 2 点那张）。
    // 直接问 respondSkillPickCard 的决策，避免被 aiRespond 落盘后的状态掩盖
    const gkPickPayload: any = {}
    respondSkillPickCard(gk, AI_PLAYER_ID,
        { skillId: 'pindian', mode: 'pindian', candidateCardIds: ['gka', 'gkb'] } as any, 0, gkPickPayload)
    check('孤城：AI 挑点数最小的牌去拼（宁可输也别浪费大点）',
        (gkPickPayload.cardIds ?? [])[0] === 'gka', JSON.stringify(gkPickPayload))
    // 魄袭（神甘宁）：候选跨「你与其手牌」且要求花色互不相同；AI 不得连续挑同花色被引擎拒绝，
    // 也不能全挑对方的牌导致 pxMine=0 白掉体力上限。
    const pxState = prep(['ganning_shen', 'guojia', 'zhenji'], ['sunquan', 'caocao', 'huatuo'], 943)
    const pxSelf = pxState.generals[0]
    const pxVictim = pxState.generals[3]
    pxSelf.hand = [
        card('pxsh1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('pxsh2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    pxVictim.hand = [
        card('pxvh', BasicCardName.ATTACK, CardSuit.HEART, 5),
        card('pxvs', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('pxvc', BasicCardName.ATTACK, CardSuit.CLUB, 7),
        card('pxvd', BasicCardName.DODGE, CardSuit.DIAMOND, 8),
    ]
    const pxPickPayload: any = {}
    respondSkillPickCard(pxState, AI_PLAYER_ID, {
        skillId: 'ganning_shen_poxi_pick', mode: 'discard', count: 4,
        candidateCardIds: [...pxSelf.hand, ...pxVictim.hand].map((c: any) => c.id),
        ganning_shen_poxi_targetIndex: 3,
    } as any, 0, pxPickPayload)
    const pxIds: string[] = pxPickPayload.cardIds ?? []
    const pxSuits = new Set(pxIds.map((id) => [...pxSelf.hand, ...pxVictim.hand].find((c: any) => c.id === id)?.suit))
    check('魄袭：AI 选牌花色互不相同且有自己的一张（不被引擎拒绝/不掉上限）',
        pxIds.length > 0 && pxSuits.size === pxIds.length
        && pxIds.some((id) => pxSelf.hand.some((c: any) => c.id === id)),
        JSON.stringify(pxPickPayload))
    // 从风②（SP陆逊）：候选在使用者区域，确认时 count 可能不是 2 张，AI 仍须挑满 2 张
    const cfState = prep(['luxun_sp', 'guojia', 'zhenji'], ['sunquan', 'caocao', 'huatuo'], 945)
    const cfUser = cfState.generals[3]
    cfUser.hand = [
        card('cf-high', BasicCardName.PEACH, CardSuit.HEART, 9),
        card('cf-low', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
    ]
    const cfPayload: any = {}
    respondSkillPickCard(cfState, AI_PLAYER_ID, {
        skillId: 'luxun_sp_congfeng_pick', count: 1,
        candidateCardIds: cfUser.hand.map((c: any) => c.id),
        luxun_sp_congfeng_userId: 3,
    } as any, 0, cfPayload)
    check('从风②：AI 从使用者区域挑满两张（不因 count=1 只挑一张）',
        (cfPayload.cardIds ?? []).length === 2 && cfPayload.cardIds.includes('cf-low'),
        JSON.stringify(cfPayload))
    // 贲育：中途手牌数变化后按当前手牌数重新计算需要弃几张，不能沿用旧 count
    const byState = prep(['chengyu_sp', 'guojia', 'zhenji'], ['sunquan', 'caocao', 'huatuo'], 946)
    const bySelf = byState.generals[0]
    bySelf.hand = [
        card('by-1', BasicCardName.PEACH, CardSuit.HEART, 9),
        card('by-2', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('by-3', BasicCardName.ATTACK, CardSuit.SPADE, 3),
    ]
    const byPayload: any = {}
    respondSkillPickCard(byState, AI_PLAYER_ID, {
        skillId: 'chengyu_sp_benyu_discard', count: 1,
        candidateCardIds: bySelf.hand.map((c: any) => c.id),
        chengyu_benyu_attackerHandCount: 1,
    } as any, 0, byPayload)
    check('贲育：按当前手牌数与伤害来源实时计算弃牌数（3-1=2）',
        (byPayload.cardIds ?? []).length === 2, JSON.stringify(byPayload))
    // 断鞅：候选牌已不在目标当前区域时宁可取消，也不能从牌堆挑回来被引擎拒绝
    const dyState = prep(['huangzu_shi', 'guojia', 'zhenji'], ['sunquan', 'caocao', 'huatuo'], 947)
    dyState.generals[3].hand = []
    dyState.deck = [card('dy-moved', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    const dyPayload: any = {}
    respondSkillPickCard(dyState, AI_PLAYER_ID, {
        skillId: 'huangzu_shi_duanyang_pick', count: 1,
        candidateCardIds: ['dy-moved'],
        huangzu_shi_duanyang_victimIndex: 3,
    } as any, 0, dyPayload)
    check('断鞅：目标区域已没有候选牌时取消选择', dyPayload.action === 'decline' && !dyPayload.cardIds,
        JSON.stringify(dyPayload))

    // 收尾：让 AI 正常走完两次拼点选牌（拼点对象在 3 号位＝人类席位，要用对应 playerId 响应）
    aiRespond(gk, AI_PLAYER_ID)
    if (findPending(gk, 'pindian')) aiRespond(gk, HUMAN_PLAYER_ID)
    if (findPending(gk, 'pindian')) aiRespond(gk, HUMAN_PLAYER_ID)
    check('孤城：拼点没赢后按 X=1 摸一张、并让本回合【杀】不计次数',
        gk.generals[0].guchengCount === 1 && (gk.generals[0].extraSlashCount ?? 0) >= 99,
        `count=${gk.generals[0].guchengCount} extraSlash=${gk.generals[0].extraSlashCount}`)

    // 周旋（陈登）：只挂记录，不额外付别的成本；成本牌挑最不值钱的非【桃】，
    // 记录优先【闪】——手里还留着【杀】就能在这个出牌阶段自己逼出来。
    const zx = prep(['sunquan', 'guojia', 'zhenji'], ['chendeng', 'caocao', 'huatuo'], 942)
    zx.generals[0].hand = [
        card('zxpeach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zxdodge', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('zxslash', BasicCardName.ATTACK, CardSuit.SPADE, 12),
    ]
    for (const i of [3, 4, 5]) zx.generals[i].hand = [mk('zxv' + i, 2)]
    check('周旋：本阶段未发动、手里有可弃的非【桃】牌时进入候选',
        optsOf(zx).includes('skill:chendeng_zhouxuan'), optsOf(zx))
    check('周旋：报价能真正执行', play(zx, 'skill:chendeng_zhouxuan'),
        zx.log.map((l: any) => l.text).join(' || '))
    check('周旋：优先弃废牌（【杀】），把【桃】和【闪】留下，并弹出记录询问',
        zx.generals[0].hand.some((c: any) => c.id === 'zxpeach')
        && zx.generals[0].hand.some((c: any) => c.id === 'zxdodge')
        && zx.discard.some((c: any) => c.id === 'zxslash')
        && !!findPending(zx, 'chendeng_zhouxuan_record'),
        `hand=${zx.generals[0].hand.map((c: any) => c.id)} queue=${queue(zx)}`)
    aiRespond(zx, AI_PLAYER_ID)
    check('周旋：手里还留着【杀】时记录【闪】（本阶段就能逼他出闪）',
        zx.generals[0].zhouxuanRecord === String(BasicCardName.DODGE),
        `record=${zx.generals[0].zhouxuanRecord}`)

    // 只剩【桃】时不报价：成本会把救命牌搭进去，回报 3 张补不回来
    const zxNo = prep(['sunquan', 'guojia', 'zhenji'], ['chendeng', 'caocao', 'huatuo'], 943)
    zxNo.generals[0].hand = [mk('zxp', 0, BasicCardName.PEACH)]
    for (const i of [3, 4, 5]) zxNo.generals[i].hand = [mk('zxn' + i, 1)]
    check('周旋：手里只剩【桃】时不报价', !optsOf(zxNo).includes('skill:chendeng_zhouxuan'), optsOf(zxNo))
}
console.log('[白板技能技能实现：荐言（界徐庶）]')
{
    const prep = (aiIds: string[], humanIds: string[], seed: number) => {
        const s = build(aiIds, humanIds, seed)
        s.activeGeneralIndex = 0
        s.activePlayerFaction = Faction.COOL
        s.attackUsedThisTurn = 0
        s.generals[0].hasActed = false
        s.deck = []
        for (const g of s.generals) { g.hp = g.maxHp; g.hand = [] }
        return s
    }
    const mk = (id: string, i: number, name: any = BasicCardName.ATTACK) => card(id, name, CardSuit.SPADE, 2 + i)
    const optsOf = (s: any) => listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    const play = (s: any, key: string) => {
        const opt = listPlayOptions(s, AI_PLAYER_ID).find((o) => o.key === key)
        return opt ? runPlayOption(s, AI_PLAYER_ID, opt.id) : false
    }

    // 荐言：按「牌堆第一张符合条件的牌」估值，而不是按类别平均价值拍脑袋。
    // 牌堆头部：黑色【闪】(基本) → 【桃】(红) → 锦囊，最优类别应为红色（能拿到【桃】）。
    const jy = prep(['sunquan', 'guojia', 'zhenji'], ['xushu', 'caocao', 'huatuo'], 954)
    jy.deck = [
        card('jyd1', BasicCardName.DODGE, CardSuit.SPADE, 2),
        card('jyt1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('jytr', TrickCardName.DUEL, CardSuit.CLUB, 4, CardCategory.TRICK),
    ]
    jy.generals[0].acquiredSkills = ['xushu_jianyan']
    jy.generals[0].hand = [mk('jyh1', 7)]
    check('荐言：牌堆里有值得拿的牌时进入候选', optsOf(jy).includes('skill:jianyan'), optsOf(jy))
    check('荐言：报价能执行', play(jy, 'skill:jianyan'),
        jy.log.map((l: any) => l.text).join(' || '))
    check('荐言：执行后落到「选类别」询问', !!findPending(jy, 'xushu_jianyan_kind'), queue(jy))
    // 类别选择直接问选项函数，避免被落盘状态掩盖
    const jyKind = pickSkillOption(jy, jy.generals[0], AI_PLAYER_ID, 'xushu_jianyan_kind',
        ['basic', 'trick', 'equipment', 'red', 'black'].map((a) => ({ action: a, label: a })), {})
    check('荐言：按实际会拿到的那张牌估值，选「红色」而不是「基本牌」', jyKind === 'red', jyKind)
    aiRespond(jy, AI_PLAYER_ID)
    const jyTargetPending = findPending(jy, 'xushu_jianyan_target')
    check('荐言：亮牌后落到「选获得者」询问', !!jyTargetPending, queue(jy))
    // 目标：血量最低的己方（把 1 号位队友压到 1 血）
    jy.generals[1].hp = 1
    aiRespond(jy, AI_PLAYER_ID)
    check('荐言：牌给血量最低的己方（1 号位），【桃】进他的手牌',
        jy.generals[1].hand.some((c: any) => c.id === 'jyt1'),
        `hand=${jy.generals.map((g: any) => g.hand.map((c: any) => c.id).join('/')).join(' | ')}`)

    // 定州（神鲁肃）：交废牌换对方场上的装备/判定牌，AI 要能自己走完「交牌 → 获得」两步。
    const dz = prep(['sunquan', 'guojia', 'zhenji'], ['lusu_shen', 'caocao', 'huatuo'], 955)
    dz.generals[0].hand = [
        card('dzq1', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('dzq2', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('dzq3', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    dz.generals[3].equip.weapon = card('dzq-w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT)
    dz.generals[3].equip.armor = card('dzq-a', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT)
    check('定州：对方场上有装备、自己手里有牌时进入候选', optsOf(dz).includes('skill:dingzhou'), optsOf(dz))
    check('定州：报价能执行并弹出交牌询问',
        play(dz, 'skill:dingzhou') && !!findPending(dz, 'lusu_jing_dingzhou'), queue(dz))
    aiRespond(dz, AI_PLAYER_ID)
    check('定州：AI 交牌后拿到对方的武器与防具',
        dz.generals[0].hand.some((c: any) => c.id === 'dzq-w')
        && dz.generals[0].hand.some((c: any) => c.id === 'dzq-a')
        && !dz.generals[3].equip.weapon && !dz.generals[3].equip.armor,
        `hand=${dz.generals[0].hand.map((c: any) => c.id)} weapon=${dz.generals[3].equip.weapon?.id} armor=${dz.generals[3].equip.armor?.id}`)
}
console.log('[白板技能技能实现：威抚 / 多目标【杀】]')
{
    const prep = (aiIds: string[], humanIds: string[], seed: number) => {
        const s = build(aiIds, humanIds, seed)
        s.activeGeneralIndex = 0
        s.activePlayerFaction = Faction.COOL
        s.attackUsedThisTurn = 0
        s.generals[0].hasActed = false
        s.deck = []
        for (const g of s.generals) { g.hp = g.maxHp; g.hand = [] }
        return s
    }
    const mk = (id: string, i: number, name: any = BasicCardName.ATTACK) => card(id, name, CardSuit.SPADE, 2 + i)
    const optsOf = (s: any) => listPlayOptions(s, AI_PLAYER_ID).map((o: any) => o.key)
    const play = (s: any, key: string) => {
        const opt = listPlayOptions(s, AI_PLAYER_ID).find((o: any) => o.key === key)
        return opt ? runPlayOption(s, AI_PLAYER_ID, opt.id) : false
    }
    const dodgeAsked = (s: any) => s.pendingResponseQueue.filter((p: any) => p.type === 'dodge').length

    // 威抚（牵招）：手里有【杀】、还有废牌可垫时才报价；判定牌决定「同类别」的口径
    const wf = prep(['sunquan', 'guojia', 'zhenji'], ['qianzhao', 'caocao', 'huatuo'], 961)
    wf.deck = [card('wfd1', BasicCardName.ATTACK, CardSuit.HEART, 5), mk('wfd2', 1)]
    wf.generals[0].hand = [
        card('wfslash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('wfdodge', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('wfjunk', BasicCardName.ATTACK, CardSuit.CLUB, 2),
    ]
    check('威抚：手里有【杀】、有废牌、手牌≥3 时进入候选', optsOf(wf).includes('skill:weifu'), optsOf(wf))
    check('威抚：报价能真正执行', play(wf, 'skill:weifu'),
        wf.log.map((l: any) => l.text).join(' || '))
    check('威抚：判定后记下本回合的类别标记（判定牌是基本牌）',
        wf.generals[0].weifuTurn === wf.turnSerial && wf.generals[0].weifuCategory === CardCategory.BASIC,
        `turn=${wf.generals[0].weifuTurn}/${wf.turnSerial} cat=${wf.generals[0].weifuCategory}`)

    // 有标记时【杀】可以多指一名：0 号位只与 5 号位相邻，3/4 号位在范围外，靠威抚的无距离才够得到。
    // 空手敌人没有【闪】，伤害还挂在响应队列上，所以这里看「问了几个闪」而不是看体力。
    play(wf, 'slash')
    // 主目标选主帅郭嘉（4 号位，超出 0 号位距离 1 的范围，靠威抚的无距离才够得到），
    // 额外目标按期望伤害/体力取 3 血的甄姬（5 号位）；旧断言只认「郭嘉+孙权」，
    // 目标评分给主帅加权后组合变成「郭嘉+甄姬」，仍满足「一杀两名、其中一名原本在范围外」。
    check('多目标杀：有威抚标记时一杀打两名敌人（其中一名原本在范围外）',
        dodgeAsked(wf) === 2
        && /对【郭嘉】、【甄姬】使用了|对【甄姬】、【郭嘉】使用了/.test(wf.log.map((l: any) => l.text).join('|')),
        `闪询问=${dodgeAsked(wf)} log=${wf.log.map((l: any) => l.text).slice(-1).join('')}`)

    // 没有标记时仍旧只打一名（这条是防止「多目标」无条件放宽的护栏）
    const wfNo = prep(['sunquan', 'guojia', 'zhenji'], ['qianzhao', 'caocao', 'huatuo'], 962)
    wfNo.deck = [mk('wn1', 0)]
    wfNo.generals[0].hand = [card('wnslash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    play(wfNo, 'slash')
    check('多目标杀：没有威抚标记时只打一名', dodgeAsked(wfNo) === 1,
        `闪询问=${dodgeAsked(wfNo)} log=${wfNo.log.map((l: any) => l.text).slice(-1).join('')}`)

    // 目标数上限 +1 的来源不同，额外目标的约束也不同：短兵只给「距离1」的角色。
    // 不按来源筛，第二目标会挑到距离2的人、整张【杀】被引擎拒掉，等于一张杀白丢。
    const df = prep(['sunquan', 'guojia', 'zhenji'], ['dingfeng', 'caocao', 'huatuo'], 963)
    df.deck = [mk('df1', 0)]
    df.generals[0].hand = [card('dfslash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    play(df, 'slash')
    check('多目标杀：短兵的额外目标只取距离1以内（0 号位够不到 3/4 号位）',
        dodgeAsked(df) === 1,
        `闪询问=${dodgeAsked(df)} log=${df.log.map((l: any) => l.text).slice(-1).join('')}`)
}
console.log('[极略·鬼才（神司马懿）的改判]')
{
    // 极略是衍生技：拜印觉醒后把五个子技能 id 挂到 acquiredSkills 上，
    // 引擎 (turn-judge-phase.ts:403) 早已承认「忍>0 且手里有牌」的神司马懿可以介入判定，
    // 但 AI 的改判分支只认古/界鬼才，导致这一项永远没人动。
    takeRespondTrace()
    const s = build(['huatuo', 'sunquan', 'zhenji'], ['simayi_shen', 'zhenji', 'xiahoudun'], 960)
    const smy = s.generals[0]
    smy.renjieMarks = 1
    smy.acquiredSkills = [...(smy.acquiredSkills ?? []), 'simayi_shen_guicai']
    smy.hand = [card('gc-heart', BasicCardName.DODGE, CardSuit.HEART, 9)]
    s.generals[1].judgeZone = [card('gc-le', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
        CardCategory.TRICK, { trickType: 'delayed' })]
    s.pendingResponseQueue = [{
        type: ResponseType.JUDGE_INTERVENE,
        targetGeneralIndex: 0,
        context: {
            judgingGeneralIndex: 1,
            judgeCard: card('gc-judge', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            delayedTrickName: TrickCardName.OVERINDULGENCE,
            toJudgeCardIds: [],
            currentJudgeIndex: 0,
            skipAction: false,
            skipDraw: false,
            declinedIntervenors: [],
        },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    const gcTrace = takeRespondTrace()
    check('极略·鬼才：盟友的【乐不思蜀】判到黑桃，会移去“忍”改判（不再一律放弃）',
        gcTrace?.chosen === `${ResponseType.JUDGE_INTERVENE}:card` && (smy.renjieMarks ?? 0) === 0,
        `chosen=${gcTrace?.chosen} 忍=${smy.renjieMarks} 手牌=${smy.hand.map((c: any) => c.id).join(',')}`)
}
console.log('[神品（卫瓘）的改判]')
{
    // 神品只能打出手牌、且颜色须与当前判定牌不同；此前改判 AI 分支只认鬼才/鬼道/缓释，
    // 卫瓘在自己的响应窗口里一律放弃，导致“改判”这项能力永远用不上。
    const s = build(['huatuo', 'caocao', 'xiahoudun'], ['weiguan', 'sunquan', 'zhenji'], 961)
    const wg = s.generals[0]
    wg.hand = [card('sp-red', BasicCardName.DODGE, CardSuit.HEART, 9)]
    s.generals[1].judgeZone = [card('sp-le', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
        CardCategory.TRICK, { trickType: 'delayed' })]
    s.pendingResponseQueue = [{
        type: ResponseType.JUDGE_INTERVENE,
        targetGeneralIndex: 0,
        context: {
            judgingGeneralIndex: 1,
            judgeCard: card('sp-judge', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            delayedTrickName: TrickCardName.OVERINDULGENCE,
            toJudgeCardIds: [],
            currentJudgeIndex: 0,
            skipAction: false,
            skipDraw: false,
            declinedIntervenors: [],
        },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    const spTrace = takeRespondTrace()
    check('神品：队友延时判定为黑色会打红色手牌改判',
        spTrace?.chosen === `${ResponseType.JUDGE_INTERVENE}:card` && wg.hand.length === 0,
        `chosen=${spTrace?.chosen} cand=${JSON.stringify(spTrace?.candidates?.map((c: any) => [c.key, c.note, c.chosen]))} 手牌=${wg.hand.map((c: any) => c.id).join(',')}`)

    const s2 = build(['huatuo', 'caocao', 'xiahoudun'], ['weiguan', 'sunquan', 'zhenji'], 962)
    const wg2 = s2.generals[0]
    wg2.hand = [card('sp-black', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    s2.generals[3].judgeZone = [card('sp-le2', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6,
        CardCategory.TRICK, { trickType: 'delayed' })]
    s2.pendingResponseQueue = [{
        type: ResponseType.JUDGE_INTERVENE,
        targetGeneralIndex: 0,
        context: {
            judgingGeneralIndex: 3,
            judgeCard: card('sp-judge2', BasicCardName.DODGE, CardSuit.HEART, 9),
            delayedTrickName: TrickCardName.OVERINDULGENCE,
            toJudgeCardIds: [],
            currentJudgeIndex: 0,
            skipAction: false,
            skipDraw: false,
            declinedIntervenors: [],
        },
    } as any]
    aiRespond(s2, AI_PLAYER_ID)
    const spTrace2 = takeRespondTrace()
    check('神品：敌方延时判定已天过时会打异色黑色手牌改回生效',
        spTrace2?.chosen === `${ResponseType.JUDGE_INTERVENE}:card` && wg2.hand.length === 0,
        `chosen=${spTrace2?.chosen} 手牌=${wg2.hand.map((c: any) => c.id).join(',')}`)
}
console.log('[弃牌视角]')
{
    // 弃牌不只看这张牌自己值多少：我之后先动几个敌人（行动顺序）、
    // 现在够不够得到人（距离）、队友缺什么（残血无桃/空手）
    const s = build(['caocao', 'guojia', 'huatuo'], ['guojia', 'zhenji', 'xiahouyuan'])
    const slash = card('k1', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const dodge = card('k2', BasicCardName.DODGE, CardSuit.HEART, 2)
    const peach = card('k3', BasicCardName.PEACH, CardSuit.HEART, 3)

    // 座次 0 与 5 相邻，敌人 3/4/5 里的 5 在攻击范围内；座次 1 的两邻都是自己人
    check('够得到人时【杀】保留价值有加成', discardKeepDelta(s, AI_PLAYER_ID, 0, slash) > 0)
    check('够不到人时【杀】先让路', discardKeepDelta(s, AI_PLAYER_ID, 1, slash) < 0)

    // 0 号之后还有 3 名敌人；换到末位（且属我方）时后面没人了
    check('我之后还有两名以上敌人时闪更该留', discardKeepDelta(s, AI_PLAYER_ID, 0, dodge) > 0)
    s.generals[5].faction = Faction.COOL
    check('敌人都在我之前时不额外留闪', discardKeepDelta(s, AI_PLAYER_ID, 5, dodge) === 0)

    // 初始手牌为空：除自己外的两名队友都算短板
    s.generals[5].faction = Faction.WARM
    check('队友空手无桃时桃更该留', discardKeepDelta(s, AI_PLAYER_ID, 0, peach) > 0)
    for (const i of [1, 2]) {
        s.generals[i].hand = [card('f' + i, BasicCardName.DODGE, CardSuit.HEART, 4)]
        s.generals[i].hp = s.generals[i].maxHp
    }
    check('队友手牌充足时桃不额外加权', discardKeepDelta(s, AI_PLAYER_ID, 0, peach) === 0)
}

console.log('[手牌推断]')
{
    // 公开的“没打无懈”此前不参与推断：evidenceFactor 只认闪/杀/桃
    const s = build(['caocao', 'guojia', 'huatuo'], ['guojia', 'zhenji', 'xiahouyuan'])
    const foe = s.generals[3]
    foe.hand = [
        card('n1', TrickCardName.NEGATE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('n2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
    ]
    const before = guessHand(s, AI_PLAYER_ID, 3).atLeastOneKey('negate')
    noteDecline(s, 3, 'negate', 0.5)
    const after = guessHand(s, AI_PLAYER_ID, 3).atLeastOneKey('negate')
    check('没打无懈会压低对手无懈估计', before > 0 && after < before, `${before} -> ${after}`)
    foe.hand.push(card('n3', BasicCardName.DODGE, CardSuit.HEART, 2))
    check('手牌变多后证据作废', guessHand(s, AI_PLAYER_ID, 3).atLeastOneKey('negate') > after)
}

console.log('[宏搜索量纲]')
{
    // 推演只做微调：折算系数与轴制上限不再散在 ai-pimc / local-ai 各处写魔法数
    check('推演微调被钳在半格内', macroScore(50, 100000) === 50 + MACRO_CLAMP)
    check('负向微调同样钳制', macroScore(50, -100000) === 50 - MACRO_CLAMP)
    check('未触钳制时按 1:10 折算', macroScore(50, 120) === 62)
    // 轴制上限必须与叶分同量纲：半格 = LEAF_SCALE / 2
    check('钳制与叶分同量纲', MACRO_CLAMP * MACRO_UNIT === LEAF_SCALE / 2,
        `${MACRO_CLAMP * MACRO_UNIT} vs ${LEAF_SCALE / 2}`)
    check('无样本时保持先验', macroScore(50, null) === 50)
}

console.log('[价值先验]')
{
    // 权重由 300 局自对弈拟合，存在自举偏差（commander_hp_diff / equip / delayed 近零，tempo 为负）。
    // 这里不改数值，只守方向：训练跑偏先把这三条断言打红，而不是静默地反过来指导决策。
    const s = build(['caocao', 'guojia', 'huatuo'], ['guojia', 'zhenji', 'xiahouyuan'])
    const f = Faction.COOL
    const base = valueOf(s, f)

    s.generals[0].alive = false
    check('己方掉人压低胜率', valueOf(s, f) < base)
    s.generals[0].alive = true
    s.generals[3].alive = false
    check('敌方掉人抬高胜率', valueOf(s, f) > base)
    s.generals[3].alive = true

    const commander = s.generals[1]
    const hp = commander.hp
    commander.hp = hp - 1
    check('己方主帅掉血压低胜率', valueOf(s, f) < base)
    commander.hp = hp

    s.generals[1].hand.push(card('v1', BasicCardName.ATTACK, CardSuit.SPADE, 7))
    check('己方手牌优势抬高胜率', valueOf(s, f) > base)
    s.generals[1].hand.pop()

    s.generals[1].equip.armor = card('v2', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.CLUB, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    check('己方装备优势抬高胜率', valueOf(s, f) >= base)
}

console.log('[叶评估权重槽]')
{
    // P6 回灌守门的入口：候选权重按阵营分槽，只允许影响被挂的那一方。
    // 这里守的是「挂载管道」，不是权重好坏（权重好坏由 _value-promote 的成对 A/B 判定）。
    const s = build(['caocao', 'guojia', 'huatuo'], ['guojia', 'zhenji', 'xiahouyuan'])
    const warm = Faction.WARM
    const cool = Faction.COOL
    check('默认两阵营都读现行权重',
        valueWeightsFor(warm) === VALUE_WEIGHTS && valueWeightsFor(cool) === VALUE_WEIGHTS)
    check('未指定阵营时回落到现行权重', valueWeightsFor(undefined) === VALUE_WEIGHTS)

    const beforeWarm = valueOf(s, warm)
    const beforeCool = valueOf(s, cool)
    const candidate = VALUE_WEIGHTS.map((w, i) => (i === 7 ? w + 1.5 : w))
    check('候选权重挂载成功（维度正确）', setCandidateValueWeights(warm, candidate) === true)
    check('候选权重只改被挂的一方', valueWeightsFor(warm) === candidate && valueWeightsFor(cool) === VALUE_WEIGHTS)
    check('被挂的一方叶评估读数变化', Math.abs(valueOf(s, warm) - beforeWarm) > 1e-9)
    check('另一方叶评估读数不变', Math.abs(valueOf(s, cool) - beforeCool) < 1e-12)

    check('维度不符的候选被拒绝', setCandidateValueWeights(warm, candidate.slice(0, 3)) === false)
    check('被拒绝的候选不生效', valueWeightsFor(warm) === candidate)

    setCandidateValueWeights(warm, null)
    check('清空候选后回到现行权重',
        valueWeightsFor(warm) === VALUE_WEIGHTS && Math.abs(valueOf(s, warm) - beforeWarm) < 1e-12)

    // 2026-12-11 起 `value_prior` 默认开（F-363：成对 A/B +1.73pp、p≈0.010）。
    // 快速档（selfplay:bug / 竞技场）用显式 false 的补丁关掉它，所以批量口径不受影响。
    check('叶评估权重默认参与出牌（value_prior 默认开）', experimentOn(warm, 'value_prior', true))
}

console.log('[对手建模]')
{
    const d = (id: string) => getGeneralById(id)!
    const pool = ['guojia', 'huatuo', 'zhangfei', 'machao'].map(d)
    const baseOf = (def: any) => draftScore(def, [], [], { faction: Faction.COOL, pickStep: 0 }).base
    const strongest = [...pool].sort((a, b) => baseOf(b) - baseOf(a))[0]
    check('预测对手首选＝池内强度最高者', predictRivalPick(pool, [], [])?.def.id === strongest.id)
    check('预测结果只来自候选池',
        pool.some((g) => g.id === predictRivalPick(pool, [], [])?.def.id))

    // 抢走对手的搭档（郭嘉-黄月英）后，对手下一抓只能退而求其次
    const rivalPicked = [d('guojia')]
    const rivalPool = ['huangyueying', 'xuhuang'].map(d)
    const before = predictRivalPick(rivalPool, rivalPicked, [])!
    const after = predictRivalPick(rivalPool.filter((g) => g.id !== 'huangyueying'), rivalPicked, [d('huangyueying')])!
    check('抢走对手搭档后对手下一抓分数下降',
        before.def.id === 'huangyueying' && after.score < before.score,
        `${before.def.id}:${before.score} -> ${after.def.id}:${after.score}`)

    // 布阵按最克我方的一手估算：同一组对手，worst 不高于平均
    const avgCtx = { faction: Faction.COOL, rival: [d('lvbu'), d('huatuo')] }
    const avgFit = positionScore(d('guojia'), 'commander', avgCtx)
    const worstFit = positionScore(d('guojia'), 'commander', { ...avgCtx, matchupModel: 'worst' })
    check('worst 对位不高于平均对位', worstFit.matchup < avgFit.matchup,
        `${avgFit.matchup} vs ${worstFit.matchup}`)
    check('worst 对位影响位置总分', worstFit.total < avgFit.total)
}

console.log('[响应可观测]')
{
    // aiRespond 有 54 个 case，其中约 45 个只产出 payload、不写候选分；
    // 之前 traceCandidates 为空就不落 trace，这些技能类响应在自对弈里完全不可见
    // （统计看不到、回归定位不到）。现在统一兜底落一条，并用 noCandidates 区分
    // 「只有一个可行动作」与「压根没记录」。
    takeRespondTrace()

    const s = build(['caocao', 'guojia', 'huatuo'], ['guojia', 'zhenji', 'xiahouyuan'])
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_JINQU_DISCARD,
        targetGeneralIndex: 0,
        context: { discardCount: 0, wangji_jinqu_qizhiTarget: 0 },
    }]
    check('技能类响应能被处理', aiRespond(s, AI_PLAYER_ID))
    const skillTrace = takeRespondTrace()
    check('技能类响应也留下 trace', !!skillTrace && skillTrace.pendingType === ResponseType.SKILL_JINQU_DISCARD,
        skillTrace?.chosen)
    check('无候选的 trace 被显式标注', skillTrace?.meta.noCandidates === true, skillTrace?.meta)
    check('兜底 trace 仍记下真实动作', skillTrace?.chosen === `${ResponseType.SKILL_JINQU_DISCARD}:decline`,
        skillTrace?.chosen)

    // 有候选的分支不应被标成 noCandidates，否则上新排查时会误判「这类决策没法比较」
    const d = build(['caocao', 'guojia', 'huatuo'], ['guojia', 'zhenji', 'xiahouyuan'])
    d.generals[0].hand = [card('q1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    d.pendingResponseQueue = [{ type: ResponseType.DODGE, targetGeneralIndex: 0, context: {} }]
    aiRespond(d, AI_PLAYER_ID)
    const dodgeTrace = takeRespondTrace()
    check('带候选的响应不标 noCandidates',
        !!dodgeTrace && dodgeTrace.meta.noCandidates !== true && dodgeTrace.candidates.length >= 2,
        dodgeTrace?.candidates.map((c) => c.key))

    // 救桃此前是唯一没有任何前瞻的高价值响应：规则层只按固定机会成本排序，
    // 看不到「留着这张桃让队友付」这笔账。新实验默认关闭，必须先过成对 A/B。
    check('救桃前瞻默认关闭', !experimentOn(Faction.WARM, 'peach_rollout'))
    loadPatchBank({ warm: { id: 'check-peach-ab', rules: [], experiments: { peach_rollout: true } } })
    check('补丁可以单独开启救桃前瞻', experimentOn(Faction.WARM, 'peach_rollout'))
    check('另一侧不受影响', !experimentOn(Faction.COOL, 'peach_rollout'))
    loadPatchBank(null)
    check('卸载补丁后回到默认关闭', !experimentOn(Faction.WARM, 'peach_rollout'))

    // 团队共享桃（`peach_keep_team`）：桃的价值来自「全队手牌里的桃」，不是「自己手里有没有第二张」。
    // 开关一直默认关闭、没有读取点，账本会把它判成空开关；这里补上「开/关决策确实不同」的实据。
    {
        const peachOffers = (): string[] => {
            aiPlayOne(s0, AI_PLAYER_ID, true)
            const keys = (aiState.collectedPlayOptions ?? []).map((o) => String(o.key))
            aiState.collectedPlayOptions = null
            return keys
        }
        // 敌方手牌留空 = 这一轮没人打得到自己，把「会不会挨打」从变量里摘掉
        const board = () => {
            const s = build(['caocao', 'guojia', 'huatuo'], ['guojia', 'zhenji', 'xiahouyuan'], 7311)
            s.activeGeneralIndex = 0
            s.activePlayerFaction = Faction.COOL
            s.generals.forEach((g: any) => { g.hand = [] })
            s.generals[1].hp = 2
            s.generals[0].hp = 1
            s.generals[0].hand = [card('pk0', BasicCardName.PEACH, CardSuit.HEART, 3)]
            return s
        }
        // 自己 1 血、主帅 2 血、全队只剩这一张桃：旧口径「1 血就吃」，团队口径「留给更值得保的主帅」
        let s0 = board()
        check('peach_keep_team 默认关闭，1 血边锋按旧口径先把桃吃掉',
            !experimentOn(Faction.COOL, 'peach_keep_team') && peachOffers().includes('peach'))
        loadPatchBank({ cool: { id: 'check-peach-team', rules: [], experiments: { peach_keep_team: true } } })
        check('peach_keep_team 打开后，队里唯一那张桃留给更值得保的主帅', !peachOffers().includes('peach'))
        loadPatchBank(null)
        // 全队池口径：自己只握 1 张，但队友手里还有一张，等于「够分」，该吃就吃
        s0 = board()
        s0.generals[0].hp = 2
        s0.generals[1].hp = 4
        s0.generals[1].hand = [card('pk1', BasicCardName.PEACH, CardSuit.HEART, 4)]
        check('全队只有自己这一张桃时不吃（旧口径）', !peachOffers().includes('peach'))
        loadPatchBank({ cool: { id: 'check-peach-team-pool', rules: [], experiments: { peach_keep_team: true } } })
        check('队友手里还有一张桃、没人快倒时按全队池口径吃掉', peachOffers().includes('peach'))
        loadPatchBank(null)
    }

    // 技能分支里也有「两个动作互斥」的场合（独锋：失去体力 vs 废除装备栏）。
    // 这类此前只记一个兜底动作，看不出在权衡什么；补上候选表后可比较、可统计。
    const dufeng = (hp: number) => {
        takeRespondTrace()
        const s2 = build(['caocao', 'guojia', 'huatuo'], ['lingcao', 'zhenji', 'xiahouyuan'])
        s2.generals[0].hp = hp
        s2.pendingResponseQueue = [{
            type: ResponseType.SKILL_DUFENG_CHOICE,
            targetGeneralIndex: 0,
            context: {
                candidateSlots: [EquipSlot.ARMOR],
                // 引擎（turn-action-phase.ts 独锋）在体力 >1 且有可废栏位时三项都会下发；
                // 夹具补上 options 才与引擎同形（旧夹具没给，AI 读到空动作表只能当「全都可做」）。
                options: [
                    { action: 'loseHp', label: '失去1点体力' },
                    { action: 'abolish', label: '废除一个装备栏' },
                    { action: 'both', label: '两项都执行' },
                ],
            },
        }]
        aiRespond(s2, AI_PLAYER_ID)
        return takeRespondTrace()
    }
    const rich = dufeng(3)
    check('互斥动作都进候选表', rich?.candidates.length === 2, rich?.candidates.map((c) => c.key))
    // 体力充裕时「两项都执行」才涨 X（X = 已废除栏数 + 已损失体力），不是只失去体力
    check('体力充裕时两项都执行（涨 X 更多）',
        rich?.chosen === `${ResponseType.SKILL_DUFENG_CHOICE}:both`, rich?.chosen)
    const poor = dufeng(2)
    check('体力见底时改废除装备栏',
        poor?.chosen === `${ResponseType.SKILL_DUFENG_CHOICE}:abolish`, poor?.chosen)
    check('候选表与最终动作一致',
        !!poor && poor.candidates.some((c) => c.key === poor.chosen))
}

console.log('[数值配置]')
{
    // 数值散在 6+ 个模块里，调参时最容易犯的是少写一个 0、正负颠倒、
    // 或只改了折算系数没改钳制。登记表把这三类错误变成可检查的：
    // 这里守住「登记表自洽」与「跨模块量纲关系」两件事。
    const entries = aiConfigEntries()
    check('登记表自洽（无越界/重名/非有限数）', validateAiConfig(entries).length === 0, validateAiConfig(entries))
    check('每个价值权重都被单独登记',
        entries.filter((e) => e.name.startsWith('value.weight.')).length === VALUE_WEIGHTS.length)
    // 留牌倾向的权重之前没有导出，只能靠读源码；现在跟随规则表自动登记
    check('留牌倾向的每条规则权重都被登记',
        entries.filter((e) => e.name.startsWith('tendency.')).length
        === TENDENCY_RULES.reduce((n, r) => n + Object.keys(r.weight).length, 0) + 2,
        entries.filter((e) => e.name.startsWith('tendency.')).length)
    // 乘子型权重必须为正：负数会把「更可能留」直接反转成「更可能不留」
    check('留牌倾向下限为正',
        entries.find((e) => e.name === 'tendency.clamp.min')!.value > 0)
    // 类型基线同理：它决定「几百名没有专属规则的武将」怎么猜，漏登记就等于没有口径
    check('类型基线的每条权重都被登记',
        entries.filter((e) => e.name.startsWith('role.')).length
        === Object.values(ROLE_TENDENCY).reduce((n, w) => n + Object.keys(w).length, 0) + 1,
        entries.filter((e) => e.name.startsWith('role.')).length)

    const byName = new Map(entries.map((e) => [e.name, e]))
    const unit = byName.get('macro.unit')!.value
    const clamp = byName.get('macro.clamp')!.value
    const leaf = byName.get('value.leaf_scale')!.value
    check('量纲关系由登记表守住：钳制 = 半格', clamp * unit === leaf / 2, `${clamp} × ${unit} vs ${leaf / 2}`)

    const one = (over: Partial<AiConfigEntry>): AiConfigEntry[] => [
        { name: 'check.entry', value: 1, min: 0, max: 10, owner: 'check', ...over },
    ]
    check('越界值被报出来', validateAiConfig(one({ value: 11 })).length === 1)
    check('非有限数被报出来', validateAiConfig(one({ value: Number.NaN })).some((e) => e.includes('不是有限数')))
    check('区间颠倒被报出来',
        validateAiConfig([{ name: 'check.entry', value: 5, min: 10, max: 0, owner: 'check' }])
            .some((e) => e.includes('区间非法')))
    check('重名被报出来', validateAiConfig([...one({}), ...one({})]).some((e) => e.includes('重名')))
}

console.log('[选将表一致性]')
{
    // 抓将分两处取值：定位 / 布阵。两表各自维护，新增武将很容易只补一处；
    // 而 rolesOf 缺省返回 ['core']，没登记的武将会被静默当成核心——
    // 这里守「不错键」与「缺口不恶化」。
    const audit = auditGeneralTables()
    check('定位表没有错键', audit.roles.extra.length === 0, audit.roles.extra.slice(0, 5))
    check('布阵表没有错键', audit.position.extra.length === 0, audit.position.extra.slice(0, 5))
    // 缺口是待补技术债（这些武将还没有定位数据），守的是不要变多：
    // 新增武将忘了登记会直接把这两条打红。布阵表的缺口口径是「既无覆盖条目、
    // 也无 GENERAL_ROLES 主定位」——覆盖表自 2026-12-09 起不再全量登记。
    check('定位表缺口不扩大', audit.roles.missing.length <= 129, audit.roles.missing.length)
    check('布阵表缺口不扩大', audit.position.missing.length === 0, audit.position.missing)
    check('选将两表 schema 一致（定位值合法/无空数组/位置职责合法）',
        audit.schema.length === 0, audit.schema.slice(0, 5))
}

console.log('[技能权重覆盖]')
{
    // SKILL_SCORE 是武将评分回退层（表内无标签武将）的强度来源；未登记的技能一律落默认 6 分，等于「这武将没技能」。
    // 守四件事：乱斗池技能（含被动）全部登记、表里没有指向不存在技能的死键、界/竞形态能继承基分、未登记 id 落到默认分。
    const brawl = new Set(BRAWL_POOL_IDS)
    const allIds = new Set<string>()
    const allBases = new Set<string>()
    for (const g of GENERALS) {
        for (const s of [...(g.skills ?? []), ...((g as any).grantedSkills ?? [])]) {
            allIds.add(s.id)
            allBases.add(skillBaseId(s.id))
        }
    }
    const gaps: string[] = []
    let total = 0
    for (const g of GENERALS) {
        if (!brawl.has(g.id)) continue
        for (const s of [...(g.skills ?? []), ...((g as any).grantedSkills ?? [])]) {
            total++
            // 6 分是合法档位（纯负面锁定技），所以这里查「有没有登记」，不查分值
            if (SKILL_SCORE[s.id] === undefined && SKILL_SCORE[skillBaseId(s.id)] === undefined) gaps.push(s.id)
        }
    }
    check('乱斗池技能全部登记（含被动技）', gaps.length === 0,
        `${gaps.length}/${total}: ${gaps.slice(0, 8).join(',')}`)

    const orphans = Object.keys(SKILL_SCORE).filter((k) => !allIds.has(k) && !allBases.has(k))
    check('技能权重表没有死键', orphans.length === 0, orphans.slice(0, 8).join(','))

    check('未登记的技能 id 落到默认分', skillScoreOf('__not_a_skill__') === DEFAULT_SKILL_SCORE,
        String(skillScoreOf('__not_a_skill__')))

    const key = 'guanyu_wusheng'
    check('界形态未单列时继承基技能分',
        SKILL_SCORE['guanyu_jie_wusheng'] === undefined
        && skillScoreOf('guanyu_jie_wusheng') === SKILL_SCORE[key],
        String(skillScoreOf('guanyu_jie_wusheng')))
}

console.log('[主帅角色先验]')
{
    // roleFitOf 的 COMMANDER_FIT 是主帅适性的第二层（第一层是标签位置分）。
    // 守三件事：表里没有拼错的 id、派生出来的 support/tank 真的进了主帅适性、权重确实参与布阵。
    // 定位改由流派派生后（data-general-calibration.md），不再要求给每名辅助/盾将手写 COMMANDER_FIT，
    // 但派生若没落到 roleFitOf 上就等于白派生，所以改成查「拿到加成」而不是「有表项」。
    const brawl = new Set(BRAWL_POOL_IDS)
    const derivedNoFit = GENERALS
        .filter((g) => brawl.has(g.id) && COMMANDER_FIT[g.id] === undefined)
        .filter((g) => {
            const roles = rolesOf(g.id)
            if (!roles.includes('support') && !roles.includes('tank')) return false
            const floor =
                (roles.includes('support') ? 8 : 0) +
                (roles.includes('tank') ? 6 : 0) -
                (roles.includes('damage') ? 6 : 0)
            return roleFitOf(g, 'commander', Faction.COOL) < floor
        })
        .map((g) => g.id)
    check('流派派生的辅助/盾将拿到主帅适性加成', derivedNoFit.length === 0,
        `${derivedNoFit.length}: ${derivedNoFit.slice(0, 8).join(',')}`)

    const knownIds = new Set(GENERALS.map((g) => g.id))
    const fitOrphans = Object.keys(COMMANDER_FIT).filter((id) => !knownIds.has(id))
    check('主帅适性表没有死键', fitOrphans.length === 0, fitOrphans.slice(0, 8).join(','))

    const cool = Faction.COOL
    const zhonghui = getGeneralById('zhonghui_jie')!
    const zhanghe = getGeneralById('zhanghe_xing')!
    check('支援将主帅先验高于输出/控制将',
        roleFitOf(zhonghui, 'commander', cool) > roleFitOf(zhanghe, 'commander', cool),
        `${roleFitOf(zhonghui, 'commander', cool)} vs ${roleFitOf(zhanghe, 'commander', cool)}`)
    check('前锋位先验与主帅位互补',
        roleFitOf(zhanghe, 'flank', cool) >= roleFitOf(zhonghui, 'flank', cool),
        `${roleFitOf(zhanghe, 'flank', cool)} vs ${roleFitOf(zhonghui, 'flank', cool)}`)
    check('角色先验折算后不超过 ±1.5 分',
        Math.abs(deployRoleTerm(zhonghui, 'commander', cool)) <= ROLE_FIT_WEIGHT * 6
        && Math.abs(deployRoleTerm(zhanghe, 'commander', cool)) <= ROLE_FIT_WEIGHT * 6,
        `${deployRoleTerm(zhonghui, 'commander', cool)} / ${deployRoleTerm(zhanghe, 'commander', cool)}`)
}

console.log('[补丁可追溯]')
{
    // 行为是「代码默认 + 补丁」两层，出问题时必须先分清是哪一层的责任。
    // counters 只回答「命中几次」，这里要求能回答「把谁从多少改成多少」。
    const ctx = { faction: Faction.COOL, feats: {} } as any
    const fresh = () => [{ ruleId: 'a', score: 10 }, { ruleId: 'b', score: 12 }]

    loadPatchBank(null)
    takePatchChanges()
    applyChoicePatches(ctx, 'respond', fresh())
    check('无补丁时不产生改写记录', takePatchChanges().length === 0)

    loadPatchBank({
        cool: { id: 'trace-priority', rules: [{ id: 'p-up', type: 'priority', target: 'a', delta: 5, hook: 'respond' }] },
    })
    takePatchChanges()
    const scored = applyChoicePatches(ctx, 'respond', fresh())
    const priorityLog = takePatchChanges()
    check('优先级改写可追溯到具体规则',
        priorityLog.length === 1 && priorityLog[0].ruleId === 'p-up' && priorityLog[0].kind === 'priority',
        priorityLog)
    check('改写记录含改前改后',
        priorityLog[0]?.before === 10 && priorityLog[0]?.after === 15, priorityLog[0])
    check('候选分真的被改了', scored.find((c) => c.ruleId === 'a')?.score === 15)

    loadPatchBank({
        cool: { id: 'trace-veto', rules: [{ id: 'v-drop', type: 'veto', target: 'a', hook: 'respond' }] },
    })
    takePatchChanges()
    const kept = applyChoicePatches(ctx, 'respond', fresh())
    const vetoLog = takePatchChanges()
    check('否决记录标记为删除',
        vetoLog.length === 1 && vetoLog[0].kind === 'dropped' && vetoLog[0].after === null, vetoLog[0])
    check('被否决的候选确实消失', !kept.some((c) => c.ruleId === 'a'))

    loadPatchBank(null)
    applyChoicePatches(ctx, 'respond', fresh())
    check('卸载补丁后回到零改写', takePatchChanges().length === 0)
}

console.log('[无懈反制方向]')
{
    // isCurrentlyNegated = 「锦囊此刻已被抵消」。此时再打无懈是反制，会让锦囊重新生效，
    // 所以只有「己方锦囊被敌方无懈」才值得反制；敌方锦囊已被挡下时反制是自伤。
    // 16 局自对弈里实测打出过 3 次自伤（dismantle/overindulgence 打在队友身上又被放回）。
    const negated = (ownTrick: boolean, allyTarget: boolean) => negateScore({
        ownTrick, allyTarget, isCurrentlyNegated: true,
        allyKeyDelayed: false, lethalOnAlly: false, allyLosingKeyCard: false,
        mediumOnAlly: false, enemyLowHandDraw: false, enemyGreedyValue: false,
        aoeNonLethal: false, myNegates: 1, savingNegate: false,
    })
    check('锦囊已被抵消时反制己方锦囊值得打', negated(true, true) >= NEGATE_THRESHOLD)
    check('锦囊已被抵消时把敌方锦囊放回是自伤', negated(false, true) < NEGATE_THRESHOLD)

    // 失误判定侧的同一维度：方向由「打出前」的状态推出，两类误判各自独立计数。
    // 这两个类型能发现「规则分算错」以外的方向问题，是 wasted/missed-critical-negate
    // 只看分数与门槛时抓不到这类方向错误：必须按「打出前」的状态判方向。
    const negateRespond = (chosen: string, ownTrick: boolean, negatedBefore: boolean) => ({
        seed: 1, step: 5, round: 2, faction: Faction.WARM, activeIndex: 0,
        respond: {
            pendingType: 'negate', targetIndex: 1, chosen, candidates: [],
            meta: {
                trick: 'duel', ownTrick, allyTarget: true, negatedBefore,
                counterDirection: negateCounterDirection(ownTrick, negatedBefore),
                negateValue: ownTrick ? 95 : 70, threshold: NEGATE_THRESHOLD, teamNegates: 1,
            },
        },
    })
    check('已抵消却把敌方锦囊放回 → negate-backfire',
        classifyMistake(negateRespond('negate:play', false, true))?.kind === 'negate-backfire')
    check('己方锦囊被无懈却未反制 → negate-counter-missed',
        classifyMistake(negateRespond('negate:pass', true, true))?.kind === 'negate-counter-missed')
    check('己方锦囊被无懈且已反制 → 不算失误',
        classifyMistake(negateRespond('negate:play', true, true)) === null)
    check('未被抵消时不走反制维度',
        classifyMistake(negateRespond('negate:play', false, false))?.kind !== 'negate-backfire')

    // search-swap-missed 依赖 RespondSearch 的 ruleTop / negateValue。这两个字段以前
    // 声明了却从没赋值，该失误类永远命中 0：前瞻把一手好无懈换成过牌时完全静默。
    const withSwap = (chosen: string, top: number | undefined, value: number) => {
        const base = negateRespond(chosen, false, false)
        return {
            ...base,
            respond: {
                ...base.respond,
                meta: { ...base.respond.meta, negateValue: value },
                search: {
                    window: 'negate' as const, reps: 2, plies: 2, samples: 6, evaluated: 12, elapsedMs: 5,
                    baseKey: 'negate:play', chosenKey: chosen, swapped: true, margin: 30,
                    baseValue: 10000, altValue: 10000, ruleTop: top, negateValue: value,
                },
            },
        }
    }
    check('前瞻把高价值无懈换成保留 → search-swap-missed',
        classifyMistake(withSwap('negate:pass', 95, 70))?.kind === 'search-swap-missed')
    check('前瞻把低价值无懈换成保留 → 不算换差',
        classifyMistake(withSwap('negate:pass', 40, 70)) === null)
    check('前瞻改判但确实打了无懈 → 不算换差',
        classifyMistake(withSwap('negate:play', 95, 70)) === null)
    check('search 缺 ruleTop 时不误报',
        classifyMistake(withSwap('negate:pass', undefined, 70)) === null)
}

console.log('[无懈前瞻改判]')
{
    // 采样局常在推演深度内直接分出胜负：两条线的中位数同为 10000 或 -10000，差值 0。
    // 打平说明「这一手在搜索视野里不改变结果」，不是「该保留」的证据，
    // 必须维持规则层结论。旧写法 playValue > passValue + margin 在打平时恒为 false，
    // 规则层的「打出」被系统性改判成「保留」（seed=7001 step=219 队友被拆即此例）。
    check('两条线打平时规则层判打出就打出', decideNegateByValue(true, 10000, 10000))
    check('两条线打平时规则层判保留就保留', !decideNegateByValue(false, 10000, 10000))
    check('保留线反而更低时不改判', decideNegateByValue(true, 10000, -10000))
    check('保留线明显更高才允许改判', !decideNegateByValue(true, 100, 140))
    check('打平或微弱的劣势都不改判：100 vs 112 保持打出', decideNegateByValue(true, 100, 112))
    check('规则层判保留时反制要多挣一个边际', decideNegateByValue(false, 130, 100) &&
        !decideNegateByValue(false, 115, 100))
}

console.log('[失误判定]')
{
    // missed-kill 必须建立在「确实有刀可打」之上。目标层的斩杀线来自 lethal.ts，
    // 它只看手牌、配额与范围；候选池还额外剔除空城、陷阵落败等目标。两者不一致时
    // 会出现「目标层说能斩、一张伤害牌都报不出来」，旧判定照样记一次 missed-kill
    // （seed=3022 step=196：唯一候选是 skill:kurou，手里没有伤害牌）。
    const playTrace = (keys: string[], chosen: string) => ({
        plan: 'burst',
        objective: { kind: 'focus-core', targetIndex: 1, reason: '核心目标已进入斩杀线', sequence: [] },
        candidates: keys.map((key) => ({ key, score: 60, chosen: key === chosen })),
    })
    const trace = (play: any) => ({ seed: 1, step: 2, round: 3, faction: Faction.WARM, activeIndex: 0, play })

    check('斩杀线但无伤害候选不算漏刀',
        classifyMistake(trace(playTrace(['skill:kurou'], 'skill:kurou'))) === null)
    check('斩杀线有伤害候选却摸牌算漏刀',
        classifyMistake(trace(playTrace(['slash', 'draw_two'], 'draw_two')))?.kind === 'missed-kill')
    check('斩杀线有伤害候选且已出杀不算漏刀',
        classifyMistake(trace(playTrace(['slash', 'draw_two'], 'slash'))) === null)

    // 同名候选：一个动作键对应多张牌时（同时持有两件甲就是两条 equip_armor），
    // 取被选中的那条比分数。按 key 找会命中第一条，拿错分数后把「选了最高分的甲」
    // 判成 focus-drift（seed=9213 step=50：打出的甲 final 117 > 火攻 108，却被
    // 另一件 final 50 的甲顶替比较）。
    const dupKey = (candidates: Array<{ key: string; score: number; final?: number; chosen: boolean }>) =>
        classifyMistake({ seed: 1, step: 2, round: 3, faction: Faction.WARM, activeIndex: 0,
            play: {
                plan: 'burst',
                objective: { kind: 'focus-core', targetIndex: 1, reason: '集火敌方核心', sequence: [] },
                candidates,
            } })
    check('选了同名候选里分更高的那条不算走偏',
        dupKey([
            { key: 'equip_armor', score: 30, final: 50, chosen: false },
            { key: 'equip_armor', score: 88, final: 117, chosen: true },
            { key: 'fire_attack', score: 92, final: 108, chosen: false },
        ]) === null)
    check('选了同名候选里分更低的那条算走偏',
        dupKey([
            { key: 'equip_armor', score: 30, final: 50, chosen: true },
            { key: 'equip_armor', score: 88, final: 117, chosen: false },
            { key: 'fire_attack', score: 92, final: 108, chosen: false },
        ])?.kind === 'focus-drift')

    // landlord-passive 判的是「整回合没有任何压制」，不是「第一手不是压制」。
    // 重铸【铁索】不消耗出杀次数，AI 会先过一张牌再出杀；拿第一手当结论会把
    // 「重铸之后连出三张杀」记成消极（自对弈 ddz-landlord seed=8000 step=0）。
    // 这里不复用上面的 playTrace：它带 focus-core 斩杀目标，会先命中 missed-kill 并返回。
    const landlordTurn = (keys: string[]) => keys.map((key, i) => ({
        seed: 1, step: i, round: 1, faction: Faction.WARM, activeIndex: 0,
        play: { plan: 'value', candidates: [{ key, score: 60, chosen: true }] },
    }))
    check('地主首回合先重铸随后出杀不算消极',
        classifyTraces(landlordTurn(['iron_chain_recast', 'slash']))
            .every((hit) => hit.mistake.kind !== 'landlord-passive'))
    check('地主首回合全程摸牌上装备算消极',
        classifyTraces(landlordTurn(['draw_two', 'equip_weapon']))
            .some((hit) => hit.mistake.kind === 'landlord-passive'))

    // commit-before-cycle：酒/青囊这类要花掉一张牌的主动作，排在零成本换牌之前。
    // 正负对照都要成立，否则把正常的酒杀也记成失误。
    const cycleTurn = (...keys: string[]) => keys.map((key, i) => ({
        seed: 1, step: i, round: 1, faction: Faction.WARM, activeIndex: 0,
        play: {
            plan: 'value',
            candidates: keys.map((k) => ({ key: k, score: 60, chosen: k === key })),
        },
    }))
    check('先酒再重铸 → commit-before-cycle',
        classifyTraces(cycleTurn('wine', 'iron_chain_recast'))
            .some((hit) => hit.mistake.kind === 'commit-before-cycle'))
    check('先重铸再酒 → 不算交牌顺序失误',
        classifyTraces(cycleTurn('iron_chain_recast', 'wine'))
            .every((hit) => hit.mistake.kind !== 'commit-before-cycle'))
    check('酒杀之后不再重铸 → 不算交牌顺序失误',
        classifyTraces(cycleTurn('wine', 'slash'))
            .every((hit) => hit.mistake.kind !== 'commit-before-cycle'))
    // 过牌当时不在候选池里（本回合没摸到铁索/无中生有），选酒就是唯一解。
    check('候选池里没有换牌键时选酒不算失误',
        classifyMistake({
            seed: 1, step: 0, round: 1, faction: Faction.WARM, activeIndex: 0,
            play: { plan: 'burst', candidates: [
                { key: 'wine', score: 60, chosen: true },
                { key: 'slash', score: 50, chosen: false },
            ] },
        })?.kind !== 'commit-before-cycle')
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
    // 对方诸葛连弩压境：闪重新变成硬通货
    {
        const { s } = setup({ hp: 4, enemyHand: 4, crossbow: true })
        check('诸葛连弩压境时闪高于杀', value(s, dodgeCard()) > value(s, slashCard()),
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

    const skillSetup = (aiId: string, seed: number) => {
        const g = build(['sunquan', 'huatuo', 'caocao'], [aiId, 'guojia', 'zhenji'], seed).generals[0]
        // 标黄盖现在通过【将计】开局获得 ☆苦肉；夹具直接补入 acquiredSkills 以便评估保留牌价值
        if (aiId === 'huanggai') g.acquiredSkills.push('huanggai_kurou')
        return g
    }

    check('集智：锦囊保留价值 +5',
        skillKeepDelta(trickCard(), skillSetup('huangyueying', 121)) === 5,
        skillKeepDelta(trickCard(), skillSetup('huangyueying', 121)))
    check('集智：杀不额外加值',
        skillKeepDelta(slashCard(), skillSetup('huangyueying', 121)) === 0)
    check('苦肉：酒 +7、桃 +3',
        skillKeepDelta(card('kp-wine', BasicCardName.WINE, CardSuit.SPADE, 9), skillSetup('huanggai', 122)) === 7
        && skillKeepDelta(peachCard('kp-peach-hg'), skillSetup('huanggai', 122)) === 3)
    check('龙魂：非基本牌可转化，保留价值 +4',
        skillKeepDelta(trickCard(), skillSetup('zhaoyun_shen', 123)) === 4)
    check('火计/看破：红黑散牌都能转化',
        skillKeepDelta(card('kp-eq', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.HEART, 1,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR }), skillSetup('wolong_jie', 124)) === 4
        && skillKeepDelta(card('kp-club', TrickCardName.DISMANTLE, CardSuit.CLUB, 3,
            CardCategory.TRICK), skillSetup('wolong_jie', 124)) === 4)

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
    check('两张未知牌摸到杀约 45%', Math.abs(atLeastOneChance(2, KEY_CARD_COUNTS.slash) - 0.447) < 0.02)
    check('两张未知牌摸到桃约 15%', Math.abs(atLeastOneChance(2, KEY_CARD_COUNTS.peach) - 0.148) < 0.02)
    check('四张手牌期望杀数约 1.02（172 张牌堆 44 张杀）', Math.abs(expectedSlashes(4) - 1.023) < 0.02)
}


console.log('[自对弈]')
{
    // 这里只验证确定性与能否终局，不验证搜索质量：开启搜索后单局数分钟，
    // 整套检查会被拖到半小时以上。与 _selfplay.ts --fast 用同一组开关。
    const experiments = {
        macro_pimc: false, play_rollout: false, value_prior: false,
        respond_rollout: false, negate_rollout: false,
    }
    loadPatchBank({
        warm: { id: 'checks-fast', rules: [], experiments },
        cool: { id: 'checks-fast', rules: [], experiments },
    })
    const a = runSelfPlayGame(20251023, Faction.WARM)
    const b = runSelfPlayGame(20251023, Faction.WARM)
    const fingerprint = (r: typeof a) => `${r.winner}/${r.steps}/${r.state.log.length}/${r.state.deck.length}`
    check('同种子对局完全一致', fingerprint(a) === fingerprint(b), `${fingerprint(a)} vs ${fingerprint(b)}`)
    check('对局能正常结束', a.ok, `steps=${a.steps}`)
    const c = runSelfPlayGame(1010, Faction.COOL)
    check('换边后对局能正常结束', c.ok, `steps=${c.steps}`)
    loadPatchBank(null)
}


console.log('[嘲讽向量]')
{
    const hand = (n: number) => Array.from({ length: n }, (_, i) =>
        card(`tv-h${i}`, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 1))

    // 鲁肃的“无被动防御”要单独测：与张飞同场时，新增的组队配合会把被动拉成负值
    const s = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'lusu_jie', 'huatuo'], 120)
    const gj = s.generals[0]
    const lsState = build(['sunquan', 'huatuo', 'caocao'], ['zhenji', 'lusu_jie', 'xiahoudun'], 131)
    const ls = lsState.generals[1]
    const zfState = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'zhangfei', 'xiahoudun'], 130)
    const zf = zfState.generals[1]
    check('郭嘉：主动低、被动强（负值）', activeAbility(s, gj) < 40 && passiveAbility(s, gj) < -60,
        { active: activeAbility(s, gj), passive: passiveAbility(s, gj) })
    check('鲁肃：主动高、无被动防御', activeAbility(lsState, ls) > 80 && passiveAbility(lsState, ls) === 0,
        { active: activeAbility(lsState, ls), passive: passiveAbility(lsState, ls) })
    check('指定武将近战预设生效',
        tauntPresetOf('lusu_jie').active === 95 && tauntPresetOf('lusu_jie').hand === 9 &&
        tauntPresetOf('lusu_shen').active === 90 && tauntPresetOf('lusu_shen').hand === 9 &&
        tauntPresetOf('lvbu').active === 40 && tauntPresetOf('lvbu_jing').active === 40 &&
        tauntPresetOf('zhangfei').hand === 7 && tauntPresetOf('zhangfei_jie').hand === 7,
        [tauntPresetOf('lusu_jie'), tauntPresetOf('lusu_shen'), tauntPresetOf('lvbu'), tauntPresetOf('zhangfei')])
    check('无防御被动为 0，防御被动为负',
        tauntPresetOf('lusu_jie').passive === 0 && tauntPresetOf('lusu_shen').passive === 0 &&
        tauntPresetOf('guojia').passive < 0 && tauntPresetOf('xiahoudun').passive < 0)

    const zfBase = activeAbility(zfState, zf)
    zf.hand = hand(6)
    check('张飞手牌越多主动能力越高', activeAbility(zfState, zf) > zfBase + 10,
        { before: zfBase, after: activeAbility(zfState, zf) })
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
    const alone = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'yuejin', 'madai'], 124)
    check('队友连携使郭嘉的被动更负',
        activeAbility(withSynergy, withSynergy.generals[0]) > activeAbility(alone, alone.generals[0]) + 3 &&
        passiveAbility(withSynergy, withSynergy.generals[0]) < passiveAbility(alone, alone.generals[0]) - 2)

    // ── 计算方法：维度拆解与加权 ──
    const bd = tauntBreakdown(s4, lsa)
    const expectedScore = Math.round(
        bd.vector.active * TAUNT_WEIGHTS.active
        + bd.vector.passive * TAUNT_WEIGHTS.passive
        - bd.vector.health * TAUNT_WEIGHTS.health
        + bd.vector.identity * TAUNT_WEIGHTS.identity,
    )
    check('总分等于四维按权重加权（含身份）',
        bd.score === expectedScore && bd.score === overallTaunt(bd.vector) && bd.score === tauntScore(bd.vector),
        { vector: bd.vector, weights: TAUNT_WEIGHTS, score: bd.score, expectedScore })
    // 主帅身份直接并入嘲讽值：同条件下主帅 = 边锋 + identity × 权重；enemyRankScore / targetScore 不再另加身份分
    const roleBase = { ...bd.vector, active: 50, passive: -20, health: 50 }
    check('主帅/主公身份并入 tauntScore',
        tauntScore({ ...roleBase, identity: 100 }) === tauntScore({ ...roleBase, identity: 0 })
            + Math.round(100 * TAUNT_WEIGHTS.identity),
        { king: tauntScore({ ...roleBase, identity: 100 }), flank: tauntScore({ ...roleBase, identity: 0 }) })

    const sumOf = (d: { base: number; terms: { value: number }[]; total: number }) =>
        d.base + d.terms.reduce((sum, t) => sum + t.value, 0)
    const clamped = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))
    check('每个维度的拆项之和（夹到量程内）等于该维度总分',
        Math.abs(clamped(sumOf(bd.active), 0, 100) - bd.vector.active) <= 1 &&
        Math.abs(clamped(sumOf(bd.passive), -100, 0) - bd.vector.passive) <= 1 &&
        Math.abs(clamped(sumOf(bd.health), 0, 100) - bd.vector.health) <= 1,
        { active: [sumOf(bd.active), bd.vector.active], passive: [sumOf(bd.passive), bd.vector.passive],
            health: [sumOf(bd.health), bd.vector.health] })

    // 判定区 / 翻面的折减直接取模型常量，避免公式与配置两处漂移
    const gjState = build(['sunquan', 'huatuo', 'caocao'], ['guojia', 'lusu_jie', 'huatuo'], 127)
    const gjTarget = gjState.generals[0]
    gjTarget.judgeZone = [card('tv-le2', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6,
        CardCategory.TRICK, { trickType: 'delayed' })]
    const leTerm = tauntBreakdown(gjState, gjTarget).active.terms.find((t) => t.label === '乐不思蜀')
    gjTarget.judgeZone = [card('tv-bing2', TrickCardName.SUPPLY_SHORTAGE, CardSuit.CLUB, 6,
        CardCategory.TRICK, { trickType: 'delayed' })]
    const bingTerm = tauntBreakdown(gjState, gjTarget).active.terms.find((t) => t.label === '兵粮寸断')
    gjTarget.judgeZone = []
    gjTarget.flipped = true
    const flipTerm = tauntBreakdown(gjState, gjTarget).active.terms.find((t) => t.label === '翻面')
    gjTarget.flipped = false
    check('判定区与翻面的扣分取自模型常量',
        leTerm?.value === -TAUNT_MODEL.judgeOverindulgence &&
        bingTerm?.value === -TAUNT_MODEL.judgeSupplyShortage &&
        flipTerm?.value === -TAUNT_MODEL.flipped,
        { le: leTerm?.value, bing: bingTerm?.value, flip: flipTerm?.value })

    // 距离：按「有多少敌人够不到」的比例折算，而不是只看最近的一名敌人
    const sDist = build(['sunquan', 'huatuo', 'caocao'], ['zhangfei', 'lusu_jie', 'guojia'], 128)
    const distTarget = sDist.generals[0]
    distTarget.hand = []
    const distTermBefore = tauntBreakdown(sDist, distTarget).health.terms
        .find((t) => t.label.startsWith('距离'))
    const unreachableBefore = sDist.generals
        .filter((e) => e.alive && e.faction !== distTarget.faction)
        .map((e) => getAttackRange(e, distTarget, sDist.generals))
        .filter((r) => !r.inRange).length
    const enemyCount = sDist.generals.filter((e) => e.alive && e.faction !== distTarget.faction).length
    check('距离项按够不到的敌人数折算',
        unreachableBefore > 0 &&
        distTermBefore !== undefined &&
        distTermBefore.value === Math.round(TAUNT_MODEL.distanceCap * (unreachableBefore / enemyCount)),
        { term: distTermBefore, unreachable: unreachableBefore, enemies: enemyCount })

    distTarget.equip.plus_horse = card('tv-horse2', EquipmentCardName.PLUS_HORSE, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE })
    const distTermAfter = tauntBreakdown(sDist, distTarget).health.terms
        .find((t) => t.label.startsWith('距离'))
    check('+1 马让更多敌人够不到，距离项升高',
        distTermAfter !== undefined && distTermBefore !== undefined &&
        distTermAfter.value > distTermBefore.value,
        { before: distTermBefore?.value, after: distTermAfter?.value })
    delete distTarget.equip.plus_horse

    // 同一体力下，主帅的体力项权重高于先锋
    const sRole = build(['sunquan', 'huatuo', 'caocao'], ['zhangfei', 'lusu_jie', 'guojia'], 129)
    const roleProbe = sRole.generals[1]
    roleProbe.seatRole = SeatRole.COMMANDER
    const commanderHealth = healthState(sRole, roleProbe)
    roleProbe.seatRole = SeatRole.FLANK_A
    const flankHealth = healthState(sRole, roleProbe)
    check('同体力下主帅的健康状态更高', commanderHealth > flankHealth,
        { commander: commanderHealth, flank: flankHealth })
}

// ── 莽伏（SP陈宫）：被取牌的一方按自己的体力挑张数 ──────────────
{
    const s = build(['chengong_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4217)
    const self = s.generals[0]
    const opts = [
        { action: 'take2', label: '取两张' },
        { action: 'take1', label: '取一张' },
        { action: 'decline', label: '不发动' },
    ]
    s.activeGeneralIndex = 3
    check('莽伏 AI：敌方陈宫发动且自己满 3 血，取两张',
        pickSkillOption(s, self as any, AI_PLAYER_ID, 'chengong_sp_mangfu', opts, {}) === 'take2')
    self.hp = 2
    check('莽伏 AI：体力不足 3 时只取一张',
        pickSkillOption(s, self as any, AI_PLAYER_ID, 'chengong_sp_mangfu', opts, {}) === 'take1')
    s.activeGeneralIndex = 5
    check('莽伏 AI：发动者不是敌人就不给牌',
        pickSkillOption(s, s.generals[4] as any, HUMAN_PLAYER_ID, 'chengong_sp_mangfu', opts, {}) === 'decline')
}

// ── 设伏（程昱）：AI 必须回答是否令此牌无效，不能静默放弃 ──────────
{
    const s = build(['zhangfei', 'liubei', 'huatuo'], ['lvbu_jing', 'caocao', 'chengyu'], 4311)
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('sf-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    const cy = s.generals[2]
    cy.fubing = [{ card: card('sf-fb', BasicCardName.DODGE, CardSuit.HEART, 2), name: 'attack' }]
    const zhangfei = s.generals[3]
    zhangfei.hand = [card('sf-sl', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'sf-sl', targetIndices: [4] } as any)
    const ask = s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'chengyu_shefu_negate')
    check('设伏：敌方使用【杀】时询问程昱', !!ask, queue(s))
    const payload: any = {}
    if (ask) respondSkillActivateConfirm(s, AI_PLAYER_ID, pendingCtx(ask), 2, payload)
    check('设伏 AI：敌方用牌选择发动', payload.action === 'confirm', payload)
}
{
    const s = build(['zhangfei', 'liubei', 'huatuo'], ['lvbu_jing', 'caocao', 'chengyu'], 4312)
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('sf-d2' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    const cy = s.generals[2]
    cy.fubing = [{ card: card('sf-fb2', BasicCardName.DODGE, CardSuit.HEART, 2), name: 'attack' }]
    const lvbu = s.generals[0]
    lvbu.hand = [card('sf-sl2', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'sf-sl2', targetIndices: [1] } as any)
    const ask = s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'chengyu_shefu_negate')
    const payload: any = {}
    if (ask) respondSkillActivateConfirm(s, AI_PLAYER_ID, pendingCtx(ask), 2, payload)
    check('设伏 AI：队友用牌不发动', !!ask && payload.action === 'decline', payload)
}

// ── 候选层与结算层同口径：陷阵与分敌 ──────────
{
    // 陷阵（界高顺）拼点赢后本回合对其用牌无视防具：八卦阵不能再作为【闪】来源，
    // 候选层不提它，否则 AI 选中后被引擎判「无法使用八卦阵」
    const s = build(['gaoshun_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 4321)
    const victim = s.generals[0]
    const gaoshun = s.generals[3]
    victim.hp = 4
    victim.equip.armor = {
        ...card('xz-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT),
        category: CardCategory.EQUIPMENT,
        equipSlot: 'armor',
    } as any
    victim.hand = [card('xz-jink', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = [card('xz-d1', BasicCardName.ATTACK, CardSuit.SPADE, 9), card('xz-d2', BasicCardName.DODGE, CardSuit.HEART, 8)]
    s.turnSerial = 31
    ;(gaoshun as any).xianzhenTurn = 31
    ;(gaoshun as any).ignoreArmorTargetIndex = 0
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 0,
        context: {
            attackerGeneralIndex: 3,
            attackCard: card('xz-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            dodgesReceived: 0,
            requiredDodges: 1,
        },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    const xzTrace = takeRespondTrace()
    check('陷阵：候选层不把八卦阵列为【闪】来源',
        !!xzTrace && !xzTrace.candidates.some((c) => c.key.endsWith(':eight_trigrams')),
        xzTrace ? xzTrace.candidates.map((c) => c.key).join(',') : 'no trace')
}
{
    // 对照：没发动陷阵时八卦阵照常是候选（否则上面那条可能是「本来就没有」造成的假通过）
    const s = build(['gaoshun_jie', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 4322)
    const victim = s.generals[0]
    victim.hp = 4
    victim.equip.armor = {
        ...card('xz-armor2', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT),
        category: CardCategory.EQUIPMENT,
        equipSlot: 'armor',
    } as any
    victim.hand = [card('xz-jink2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = [card('xz-d3', BasicCardName.ATTACK, CardSuit.SPADE, 9), card('xz-d4', BasicCardName.DODGE, CardSuit.HEART, 8)]
    s.turnSerial = 32
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 0,
        context: {
            attackerGeneralIndex: 3,
            attackCard: card('xz-atk2', BasicCardName.ATTACK, CardSuit.SPADE, 8),
            dodgesReceived: 0,
            requiredDodges: 1,
        },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    const xzBase = takeRespondTrace()
    check('对照：未发动陷阵时八卦阵仍是候选',
        !!xzBase && xzBase.candidates.some((c) => c.key.endsWith(':eight_trigrams')),
        xzBase ? xzBase.candidates.map((c) => c.key).join(',') : 'no trace')
}
{
    // 分敌（闪朱儁）：展示期间只有展示过的牌能当【闪】打，没展示的那张不能交出去
    const s = build(['zhujun_shan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 4323)
    const victim = s.generals[0]
    const zhujun = s.generals[3]
    victim.hp = 4
    ;(zhujun as any).hand = []   // 手里没有第二刀/酒：不要留闪，直接看「只能打展示牌」这条口径
    victim.hand = [
        card('fd-hidden', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('fd-shown', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
    ]
    ;(zhujun as any).fendiSlashId = 'fd-atk'
    ;(zhujun as any).zhujun_shan_fendi_targetIndex = 0
    ;(zhujun as any).fendiCardIds = ['fd-shown']
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 0,
        context: {
            attackerGeneralIndex: 3,
            attackCard: card('fd-atk', BasicCardName.ATTACK, CardSuit.SPADE, 9),
            dodgesReceived: 0,
            requiredDodges: 1,
        },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    const fdTrace = takeRespondTrace()
    check('分敌：只从展示过的牌里挑【闪】（未展示的那张留在手里）',
        !victim.hand.some((c) => c.id === 'fd-shown'),
        `${victim.hand.map((c) => c.id).join(',')} | ${fdTrace ? fdTrace.chosen + ' / ' + fdTrace.candidates.map((c) => c.key).join(',') : 'no trace'}`)
}
{
    // 分敌期间连八卦阵这类不带牌的动作也交不出去（引擎只认展示过的牌）
    const s = build(['zhujun_shan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 4325)
    const victim = s.generals[0]
    const zhujun = s.generals[3]
    victim.hp = 4
    victim.hand = []
    victim.equip.armor = {
        ...card('fd-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT),
        category: CardCategory.EQUIPMENT,
        equipSlot: 'armor',
    } as any
    ;(zhujun as any).hand = []
    ;(zhujun as any).fendiSlashId = 'fd-atk3'
    ;(zhujun as any).zhujun_shan_fendi_targetIndex = 0
    ;(zhujun as any).fendiCardIds = []
    s.deck = [card('fd-d1', BasicCardName.ATTACK, CardSuit.SPADE, 9), card('fd-d2', BasicCardName.DODGE, CardSuit.HEART, 8)]
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 0,
        context: {
            attackerGeneralIndex: 3,
            attackCard: card('fd-atk3', BasicCardName.ATTACK, CardSuit.SPADE, 6),
            dodgesReceived: 0,
            requiredDodges: 1,
        },
    } as any]
    aiRespond(s, AI_PLAYER_ID)
    const fdActionTrace = takeRespondTrace()
    // 分敌只约束手牌（作者口径 2026-12-04）：八卦阵不消耗手牌，照常先判
    check('分敌：展示期间八卦阵仍是候选（只约束手牌）',
        !!fdActionTrace && fdActionTrace.chosen.includes('eight_trigrams'),
        fdActionTrace ? fdActionTrace.chosen : 'no trace')
}
{
    // 对照：没有分敌限制、或攻击牌对不上分敌标记时，不允许把候选压空
    const s = build(['zhujun_shan', 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'guojia'], 4324)
    const victim = s.generals[0]
    victim.hp = 4
    ;(s.generals[3] as any).hand = []
    ;(s.generals[3] as any).fendiSlashId = 'fd-atk-other'
    ;(s.generals[3] as any).zhujun_shan_fendi_targetIndex = 2
    ;(s.generals[3] as any).fendiCardIds = ['fd-not-here']
    victim.hand = [
        card('fd-hidden2', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('fd-hidden3', BasicCardName.DODGE, CardSuit.DIAMOND, 7),
    ]
    check('对照：没有分敌限制时 pickDodge 照常返回【闪】',
        pickDodge(s, 0) === 'fd-hidden3', pickDodge(s, 0))
    check('对照：攻击牌对不上分敌标记时不加限制',
        fendiDodgeLimit(s, 0, 'fd-atk2') === null, fendiDodgeLimit(s, 0, 'fd-atk2'))
    check('对照：对不上标记时不显示别人的展示牌',
        pickDodge(s, 0, fendiDodgeLimit(s, 0, 'fd-atk2')) === 'fd-hidden3')
}
{
    // 鸱张（黄祖）：候选层必须与结算层同口径，不能把被同色封锁的【闪】报成可出
    const s = build(['caocao', 'sunquan', 'huatuo'], ['huangzu_shi', 'zhenji', 'guojia'], 4325)
    const victim = s.generals[0]
    s.turnSerial = 9
    victim.hand = [
        card('cz-red-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('cz-black-dodge', BasicCardName.DODGE, CardSuit.SPADE, 8),
    ]
    s.chizhangBan = { cardId: 'cz-ai-atk', userIndex: 3, colors: ['red'], turn: 9 }
    check('鸱张：pickDodge 跳过同色【闪】，改出黑【闪】',
        pickDodge(s, 0, undefined, 'cz-ai-atk') === 'cz-black-dodge',
        pickDodge(s, 0, undefined, 'cz-ai-atk'))
    check('鸱张：攻击牌与禁响应牌不一致时不误伤',
        pickDodge(s, 0, undefined, 'cz-other-atk') === 'cz-black-dodge')
    // 决斗等响应【杀】的牌同样受鸱张颜色封锁：pickSlash 必须与结算层同口径
    victim.hand = [
        card('cz-red-slash', BasicCardName.ATTACK, CardSuit.HEART, 3),
        card('cz-black-slash', BasicCardName.ATTACK, CardSuit.SPADE, 9),
    ]
    check('鸱张：pickSlash 跳过同色【杀】，改出黑【杀】',
        pickSlash(s, 0, ['cz-ai-atk']) === 'cz-black-slash',
        pickSlash(s, 0, ['cz-ai-atk']))
    check('鸱张：pickSlash 源牌对不上封锁牌时不误伤',
        pickSlash(s, 0, ['cz-other-atk']) === pickSlash(s, 0),
        `${pickSlash(s, 0, ['cz-other-atk'])} vs ${pickSlash(s, 0)}`)
    // 无懈候选同样要与 respond-batch 的封锁口径一致
    const n = build(['caocao', 'sunquan', 'huatuo'], ['huangzu_shi', 'zhenji', 'guojia'], 4326)
    const responder = n.generals[0]
    n.turnSerial = 9
    responder.hand = [
        card('czn-red', TrickCardName.NEGATE, CardSuit.HEART, 2, CardCategory.TRICK),
        card('czn-black', TrickCardName.NEGATE, CardSuit.SPADE, 8, CardCategory.TRICK),
    ]
    n.chizhangBan = { cardId: 'cz-neg-atk', userIndex: 3, colors: ['red'], turn: 9 }
    n.negateWindow = { trickCardId: 'cz-neg-atk', isCurrentlyNegated: false, fuqiBlockedIndices: [] } as any
    const negCards = negateOptions(n, responder.playerId)[0]?.cards.map(c => c.id) ?? []
    check('鸱张：negateOptions 过滤同色无懈，只留黑无懈',
        negCards.length === 1 && negCards[0] === 'czn-black', negCards.join(','))
}
{
    // 响应阶段手牌封锁：雄乱/镇敌/军屯/复难/手牌门控必须与 respond.ts 的拒绝口径一致，
    // 否则 pickDodge/pickSlash 会把引擎必拒的牌报成可出，AI 只能兜底放弃。
    const s = build(['caocao', 'sunquan', 'huatuo'], ['zhenji', 'guojia', 'machao'], 4336)
    const victim = s.generals[0]
    s.turnSerial = 12
    const dodgeA = card('blk-dodge-a', BasicCardName.DODGE, CardSuit.HEART, 2)
    const dodgeB = card('blk-dodge-b', BasicCardName.DODGE, CardSuit.DIAMOND, 6)
    victim.hand = [dodgeA, dodgeB]
    victim.funanSealedTurn = s.turnSerial
    victim.funanSealedCards = [dodgeA.id]
    check('复难：pickDodge 跳过被单牌封禁的【闪】，改出另一张',
        pickDodge(s, 0) === dodgeB.id, pickDodge(s, 0))
    victim.handForbiddenTurn = s.turnSerial
    check('雄乱：pickDodge 不报任何手牌【闪】', pickDodge(s, 0) === undefined, pickDodge(s, 0))
    victim.handForbiddenTurn = undefined
    victim.funanSealedTurn = undefined
    victim.funanSealedCards = undefined

    const slashA = card('blk-slash-a', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const slashB = card('blk-slash-b', BasicCardName.ATTACK, CardSuit.CLUB, 9)
    victim.hand = [slashA, slashB]
    victim.funanSealedTurn = s.turnSerial
    victim.funanSealedCards = [slashA.id]
    check('复难：pickSlash 跳过被单牌封禁的【杀】，改出另一张',
        pickSlash(s, 0) === slashB.id, pickSlash(s, 0))
    victim.handForbiddenTurn = s.turnSerial
    check('雄乱：pickSlash 不报任何手牌【杀】', pickSlash(s, 0) === undefined, pickSlash(s, 0))

    // 问计隐身 / 调虎离山：与引擎 kongchengBlocksTarget 同样视为「不能被任何牌指定」
    victim.wenjiShadow = true
    check('问计隐身：immuneToCardsView / blockedByKongcheng / blockedByWeimu 全部拦截',
        immuneToCardsView(victim) && blockedByKongcheng(victim)
        && blockedByWeimu(victim, card('blk-black', BasicCardName.ATTACK, CardSuit.SPADE, 5)))
    victim.wenjiShadow = false
    victim.diaohuShadow = true
    check('调虎离山：immuneToCardsView / blockedByKongcheng 全部拦截',
        immuneToCardsView(victim) && blockedByKongcheng(victim))
    victim.diaohuShadow = false

    // 斩杀线必须走引擎 canCardTarget，不能把不可指定的目标算成可斩杀
    const ls = build(['zhangfei'], ['caocao'], 4337)
    const lActive = ls.generals[0]
    const lTarget = ls.generals[1]
    ls.activeGeneralIndex = 0
    ls.activePlayerFaction = Faction.WARM
    lActive.hand = [card('blk-l-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    lTarget.hp = 1
    lTarget.hand = []
    lTarget.wenjiShadow = true
    const shadowLine = lethalLine(ls, lActive.playerId, 1)
    lTarget.wenjiShadow = false
    const openLine = lethalLine(ls, lActive.playerId, 1)
    check('斩杀线：问计隐身目标不算可斩杀，解除后恢复',
        !shadowLine.lethal && openLine.lethal,
        `shadow=${JSON.stringify(shadowLine)} open=${JSON.stringify(openLine)}`)
}

{
    // 逐北（闪陆逊）：次数用尽后，只有「本回合受过伤/被清空手牌」的目标还能吃这一刀。
    // 拿全部候选目标去问豁免，会在「只有一个目标符合」时把整张牌报成可用
    const s = build(['caocao', 'guojia', 'zhenji'], ['luxun_shan', 'sunquan', 'huatuo'], 4331)
    const self = s.generals[0]
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 41
    s.attackUsedThisTurn = 1
    self.hand = [card('mz-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[5].damageTakenThisTurn = 41
    s.generals[1].damageTakenThisTurn = 0
    const mzInfo = cardUseInfo(s, AI_PLAYER_ID, 'mz-slash')
    check('逐北：次数用尽后只保留受过伤的目标',
        mzInfo.usable && mzInfo.targets.join(',') === '5', mzInfo)
    const mzDenied = handleUseCard(s, AI_PLAYER_ID, { cardId: 'mz-slash', targetIndices: [1] } as any)
    check('逐北：没受伤的队友不在豁免里，报价阶段就该拦下',
        !!mzDenied && String((mzDenied as any).error).includes('每回合最多'), mzDenied)
    const mzOk = handleUseCard(s, AI_PLAYER_ID, { cardId: 'mz-slash', targetIndices: [5] } as any)
    check('逐北：对受过伤的目标照常出杀', !mzOk, mzOk)
}

// ── 借刀杀人双目标与追击拆牌 ────────────────────
{
    // 借刀杀人要两名目标（持刀者 + 被杀者），先被流转（刘巴）静默剔掉一人就只剩一名，
    // 引擎报「需要两名目标」。候选层必须先把流转目标扣掉
    const s = build(['liuba', 'huatuo', 'sunquan'], ['sunquan', 'huatuo', 'caocao'], 4341)
    const actor = s.generals[0]
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 51
    const borrow = card('f93-borrow', TrickCardName.BORROW_SWORD, CardSuit.CLUB, 12, CardCategory.TRICK, { trickType: TrickType.INSTANT })
    actor.hand = [borrow]
    const liuba = s.generals[3]
    liuba.equip.weapon = {
        ...card('f93-sword', EquipmentCardName.ICE_SWORD, CardSuit.SPADE, 2, CardCategory.EQUIPMENT),
        category: CardCategory.EQUIPMENT,
        equipSlot: 'weapon',
    } as any
    ;(borrow as any).liubaBlockTurn = 51
    const blocked = cardUseInfo(s, AI_PLAYER_ID, 'f93-borrow')
    check('借刀杀人：被流转封锁的刘巴不作为持刀者候选',
        !blocked.targets.includes(3), blocked)
    const blockedPair = borrowSwordPairOk(s, actor, borrow, 3, 4)
    ;(borrow as any).liubaBlockTurn = undefined
    const open = cardUseInfo(s, AI_PLAYER_ID, 'f93-borrow')
    const openPair = borrowSwordPairOk(s, actor, borrow, 3, 4)
    check('借刀杀人：同局面下没被流转封锁时刘巴照常报为持刀者',
        open.usable && open.targets.includes(3), open)
    check('借刀杀人：持刀者+被杀者的搭档判据与流转封锁同口径',
        !blockedPair && openPair, { blockedPair, openPair })
    ;(borrow as any).liubaBlockTurn = 51
    const deniedBorrow = handleUseCard(s, AI_PLAYER_ID, { cardId: 'f93-borrow', targetIndices: [3, 4] } as any)
    check('借刀杀人：结算层确实会把流转目标剔成一人并拒绝，候选层不能报这张牌',
        !!deniedBorrow && String((deniedBorrow as any).error).includes('两名目标'), deniedBorrow)
}
{
    // 追击（SP马超）先弃目标同花色牌、距离加成又看目标体力，两者都发生在「指定目标后」。
    // 距离必须在这些钩子之前按指定目标时的状态算完，否则拆掉目标的 +1 马虎就能把超距的杀变合法
    const s = build(['huatuo', 'sunquan', 'caocao'], ['machao_sp', 'huatuo', 'zhenji'], 4342)
    const attacker = s.generals[0]
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 61
    s.attackUsedThisTurn = 0
    attacker.hp = 1
    const slash = card('f94-slash', BasicCardName.ATTACK, CardSuit.CLUB, 6)
    attacker.hand = [slash]
    const victim = s.generals[1]
    victim.hp = 3
    victim.equip.plus_horse = {
        ...card('f94-horse', EquipmentCardName.PLUS_HORSE, CardSuit.CLUB, 5, CardCategory.EQUIPMENT),
        category: CardCategory.EQUIPMENT,
        equipSlot: 'plus_horse',
    } as any
    const dist = getAttackRange(attacker, victim, s.generals)
    check('追击：目标挂 +1 马后本张杀本来超出攻击范围',
        !dist.inRange && dist.distance === 2, dist)
    const deniedSlash = handleUseCard(s, AI_PLAYER_ID, { cardId: 'f94-slash', targetIndices: [1] } as any)
    check('追击：拆掉 +1 马不能让超距的杀在结算层变合法',
        !!deniedSlash && String((deniedSlash as any).error).includes('距离'), deniedSlash)
    // 对照：没有这匹马时同一张杀就是合法目标，上面那条不可能是「本来就用不了」造成的假通过
    const s2 = build(['huatuo', 'sunquan', 'caocao'], ['machao_sp', 'huatuo', 'zhenji'], 4343)
    const a2 = s2.generals[0]
    s2.activeGeneralIndex = 0
    s2.turnPhase = TurnPhase.ACTION
    s2.turnSerial = 62
    s2.attackUsedThisTurn = 0
    a2.hp = 1
    a2.hand = [card('f94-slash2', BasicCardName.ATTACK, CardSuit.CLUB, 7)]
    s2.generals[1].hp = 3
    const okSlash = handleUseCard(s2, AI_PLAYER_ID, { cardId: 'f94-slash2', targetIndices: [1] } as any)
    check('追击：目标没挂 +1 马时同一张杀照常可用',
        !okSlash, okSlash)
}
{
    // 謇谔②（陆凯）：抵消牌后本回合不能再成为牌的目标。结算层逐目标拒绝，
    // 候选层也要剔除，否则 AI 选中后被「本回合不能成为牌的目标」打回
    const s = build(['huatuo', 'sunquan', 'lukai'], ['sunquan', 'huatuo', 'caocao'], 4345)
    const actor = s.generals[0]
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 71
    actor.hand = [card('f95-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    const lukai = s.generals[5]
    lukai.jianEImmuneThisTurn = true
    const immune = cardUseInfo(s, AI_PLAYER_ID, 'f95-slash')
    check('謇谔：免疫角色不再出现在【杀】的候选目标里',
        !immune.targets.includes(5), immune)
    lukai.jianEImmuneThisTurn = undefined
    const reopen = cardUseInfo(s, AI_PLAYER_ID, 'f95-slash')
    check('謇谔：同局面没有免疫标记时照常报为目标',
        reopen.usable && reopen.targets.includes(5), reopen)
    lukai.jianEImmuneThisTurn = true
    const deniedJianE = handleUseCard(s, AI_PLAYER_ID, { cardId: 'f95-slash', targetIndices: [5] } as any)
    check('謇谔：结算层确实会拒绝这名目标，候选层不能报这张牌',
        !!deniedJianE && String((deniedJianE as any).error).includes('謇谔'), deniedJianE)
}

console.log('[示教]')
{
    check('示教：体力 ≤2 且手牌 ≤3 是残血手紧桶',
        teachBucketOf(2, 3) === 'hp-low|hand-tight', teachBucketOf(2, 3))
    check('示教：体力 3 且手牌 4 是健康手松桶',
        teachBucketOf(3, 4) === 'hp-ok|hand-open', teachBucketOf(3, 4))

    check('示教：三个接近候选算复杂局面', isTeachComplex([52, 50, 46], 20))
    check('示教：首选领先太多不算复杂局面', !isTeachComplex([90, 50, 40], 20))
    check('示教：过门槛候选不足三个不算复杂局面', !isTeachComplex([50, 48], 20))
    check('示教：低于门槛的候选不参与复杂度判断', !isTeachComplex([50, 48, 18, 12], 20))

    const samples: TeachSample[] = []
    for (let i = 0; i < 8; i++) {
        samples.push({
            generalId: 'sunquan', hp: 3, handCount: 4,
            keys: ['slash', 'draw_two', 'dismantle'],
            scores: [50, 52, 48],
            chosen: 'slash',
        })
    }
    const table = fitTeachTable(samples)
    const slashCell = table.generals.sunquan?.['hp-ok|hand-open']?.slash
    check('示教：玩家反复选中的动作拿到正补分', !!slashCell && slashCell.delta > 0, slashCell)
    check('示教：补分不超过上限', !!slashCell && slashCell.delta <= TEACH_MAX_DELTA, slashCell?.delta)
    check('示教：规则首选而玩家不选的动作拿到负补分',
        (table.generals.sunquan?.['hp-ok|hand-open']?.draw_two?.delta ?? 0) < 0,
        table.generals.sunquan?.['hp-ok|hand-open']?.draw_two)
    check('示教：样本数达到门槛才产出格子', !!slashCell && slashCell.n === 8, slashCell?.n)

    const sparse = fitTeachTable([samples[0]])
    check('示教：单条样本不产出补分格', !sparse.generals.sunquan, sparse.generals.sunquan)

    const pooledSamples: TeachSample[] = []
    for (let i = 0; i < 6; i++) {
        for (const generalId of ['sunquan', 'caocao']) {
            pooledSamples.push({
                generalId, hp: 3, handCount: 4,
                keys: ['slash', 'draw_two', 'dismantle'],
                scores: [50, 52, 48],
                chosen: 'slash',
            })
        }
    }
    const pooled = fitTeachTable(pooledSamples)
    const globalCell = pooled.global['hp-ok|hand-open']?.slash
    check('示教：跨武将池化表按双倍样本门槛产出', !!globalCell && globalCell.n === 12, globalCell)
    check('示教：没有本武将数据时全局表按折扣回退',
        teachDeltaOf(pooled, 'liubei', 'hp-ok|hand-open', 'slash')
            === Math.round(globalCell!.delta * 0.5),
        teachDeltaOf(pooled, 'liubei', 'hp-ok|hand-open', 'slash'))
    check('示教：没有表时补分为 0', teachDeltaOf(null, 'sunquan', 'hp-ok|hand-open', 'slash') === 0)

    check('示教：序列化后可以解析回同值',
        parseTeachTable(JSON.stringify(table))?.generals.sunquan?.['hp-ok|hand-open']?.slash?.delta === slashCell?.delta)
    check('示教：越界补分的表被拒绝', parseTeachTable(JSON.stringify({
        ...table,
        generals: { sunquan: { 'hp-ok|hand-open': { slash: { n: 8, rate: 1, expected: 0.3, delta: 99 } } } },
    })) === null)

    const humanDecision = teachSampleOfDecision({
        kind: 'play', source: 'human', side: 'human', seat: 0,
        chosen: { ruleId: 'slash' },
        candidates: [{ ruleId: 'slash', score: 50 }, { ruleId: 'draw_two', score: 52 }],
        snapshot: { seats: [{ seat: 0, id: 'sunquan', hp: 3, handCount: 4 }] },
    })
    check('示教：只把人类出牌决策抽成样本', !!humanDecision && humanDecision.chosen === 'slash', humanDecision)
    check('示教：规则 AI 的决策不进样本', teachSampleOfDecision({
        kind: 'play', source: 'rule', side: 'ai', seat: 0,
        chosen: { ruleId: 'slash' },
        candidates: [{ ruleId: 'slash', score: 50 }],
        snapshot: { seats: [{ seat: 0, id: 'sunquan', hp: 3, handCount: 4 }] },
    }) === null)

    // 字符串契约：手牌 → 候选键的映射必须与 offer 的命名一致，否则样本永远匹配不到候选
    const ks = build(['sunquan', 'huatuo'], ['caocao', 'zhenji', 'machao'], 772)
    const selfSeat = 3
    check('示教键：杀映射为 slash',
        optionKeyOfCard(ks, selfSeat, card('k1', BasicCardName.ATTACK, CardSuit.SPADE, 7), [1]) === 'slash')
    check('示教键：拆敌人映射为 dismantle',
        optionKeyOfCard(ks, selfSeat, card('k2', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK), [1]) === 'dismantle')
    check('示教键：拆队友映射为 dismantle_ally',
        optionKeyOfCard(ks, selfSeat, card('k3', TrickCardName.DISMANTLE, CardSuit.SPADE, 4, CardCategory.TRICK), [4]) === 'dismantle_ally')
    check('示教键：兵器按装备位映射',
        optionKeyOfCard(ks, selfSeat, card('k4', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 }), []) === 'equip_weapon')
    check('示教键：闪没有主动使用键', optionKeyOfCard(ks, selfSeat, card('k5', BasicCardName.DODGE, CardSuit.HEART, 4), []) === null)

    // 引擎入口的三重闸门：复杂局面 + 非斩杀 + 表里有该武将
    const s = build(['sunquan'], ['caocao', 'zhenji', 'machao'], 771)
    const seat = 3
    s.generals[seat].hp = 3
    s.generals[seat].hand = [
        card('jt-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jt-b', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('jt-c', BasicCardName.PEACH, CardSuit.DIAMOND, 5),
        card('jt-d', BasicCardName.WINE, CardSuit.CLUB, 9),
    ]
    setActiveTeachTable(table)
    check('示教：非复杂局面不加分', teachAdjustment(s, seat, 'slash', false, false) === 0)
    check('示教：斩杀窗口不加分', teachAdjustment(s, seat, 'slash', true, true) === 0)
    check('示教：复杂且非斩杀时按表加分',
        teachAdjustment(s, seat, 'slash', true, false) === slashCell?.delta,
        teachAdjustment(s, seat, 'slash', true, false))
    check('示教：表里没有的键不加分', teachAdjustment(s, seat, 'duel', true, false) === 0)
    setActiveTeachTable(null)
}

{
    // 端到端：示教表必须真的改写 aiAct 的选择，而不只是纯函数算得对。
    // 局面：曹操手里【杀】【决斗】与一把武器，规则首选决斗（70 vs 61 vs 40，前二差 9 → 复杂局面）。
    const teachSetup = (seed: number) => {
        const s = build(['sunquan'], ['caocao', 'zhenji', 'machao'], seed)
        s.activeGeneralIndex = 0
        s.generals[0].hand = [
            card('tp-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('tp-duel', TrickCardName.DUEL, CardSuit.CLUB, 6, CardCategory.TRICK),
            card('tp-wp', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT,
                { equipSlot: EquipSlot.WEAPON, attackRange: 2 }),
        ]
        s.generals[3].hand = [card('th-1', BasicCardName.DODGE, CardSuit.HEART, 2)]
        s.generals[1].hand = [card('th-2', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
        s.generals[2].hand = [card('th-3', BasicCardName.DODGE, CardSuit.CLUB, 2)]
        return s
    }
    const baseState = teachSetup(901)
    aiAct(baseState, AI_PLAYER_ID)
    const baseTrace = takePlayTrace()
    const baseChosen = baseTrace?.candidates.find((candidate) => candidate.chosen)?.key
    const baseSlash = baseTrace?.candidates.find((candidate) => candidate.key === 'slash')?.score ?? 0
    check('示教前：规则 AI 在复杂局面里选了别的牌', baseChosen !== 'slash', baseChosen)

    const teachSamples: TeachSample[] = []
    for (let i = 0; i < 8; i++) {
        teachSamples.push({
            generalId: 'caocao', hp: 4, handCount: 3,
            keys: ['slash', 'duel', 'equip_weapon'], scores: [50, 55, 30], chosen: 'slash',
        })
    }
    setActiveTeachTable(fitTeachTable(teachSamples))
    const taughtState = teachSetup(901)
    aiAct(taughtState, AI_PLAYER_ID)
    const taughtTrace = takePlayTrace()
    const taughtChosen = taughtTrace?.candidates.find((candidate) => candidate.chosen)?.key
    const taughtSlash = taughtTrace?.candidates.find((candidate) => candidate.key === 'slash')?.score ?? 0
    check('示教后：同一局面改选【杀】', taughtChosen === 'slash', taughtChosen)
    check('示教后：【杀】的候选分被抬高', taughtSlash > baseSlash, { baseSlash, taughtSlash })
    // 反向保护：collect 路径（玩家看到的候选、示教样本记录）必须保持原始分，否则会自证循环
    const collectState = teachSetup(901)
    const collectSlash = listPlayOptions(collectState, AI_PLAYER_ID)
        .find((option) => option.key === 'slash')?.score ?? 0
    check('示教不污染候选收集（collect 仍是原始分）', collectSlash === baseSlash, { baseSlash, collectSlash })
    setActiveTeachTable(null)
}

console.log('[义烈：完杀回合里不能拿红色牌对【闪】]')
{
    // 完杀（SP贾诩）回合内其他角色的红色基本牌一律视为【杀】。义烈变出的虚拟牌继承
    // 所选两张牌的颜色，红色那对变出来的【闪】在结算层会被拒。
    const s = build(['zhouchu', 'sunquan', 'zhenji'], ['jiaxu_sp', 'caocao', 'guojia'], 1361)
    // build 把第二个参数放 0..2、第一个参数放 3..5：贾诩在 0、周处在 3
    s.activeGeneralIndex = 0
    const zc = s.generals[3]
    const redA = card('yl-red-a', BasicCardName.DODGE, CardSuit.HEART, 7)
    const redB = card('yl-red-b', BasicCardName.PEACH, CardSuit.DIAMOND, 8)
    const blackA = card('yl-black-a', BasicCardName.DODGE, CardSuit.SPADE, 3)
    const blackB = card('yl-black-b', BasicCardName.PEACH, CardSuit.CLUB, 4)
    zc.hand = [redA, redB, blackA, blackB]
    const dodgePair = pickYiliePair(s, zc, 'dodge')
    check('义烈：完杀回合里不报红色对当【闪】',
        !!dodgePair && dodgePair.every(c => !isRedCard(c)),
        dodgePair ? dodgePair.map(c => `${c.suit}${c.value}`).join(',') : 'undefined')
    // 反向：红色那对交出去当【杀】不受影响（同一回合、同一手牌，只剩红色对）
    zc.hand = [redA, redB]
    const slashPair = pickYiliePair(s, zc, 'sha')
    check('义烈：当【杀】仍可用红色对（完杀只改红色基本牌的用途）',
        !!slashPair && slashPair.every(c => isRedCard(c)),
        slashPair ? slashPair.map(c => `${c.suit}${c.value}`).join(',') : 'undefined')
}

console.log('[留牌倾向：单花色维度（存疑 2）]')
{
    // 单花色维度补的是「只有某一种花色算资源」的技能：红颜♠、龙魂♣、国色♦、天香♥。
    // 与红黑两维正交，判据是「同一牌型、不同花色」的权重差。
    const s = build(['xiaoqiao', 'daqiao', 'zhaoyun_shen'], ['sunquan', 'caocao', 'guojia'], 1362)
    const xq = handTendencyOf(s.generals[3])
    const dq = handTendencyOf(s.generals[4])
    const szy = handTendencyOf(s.generals[5])
    const atk = (id: string, suit: CardSuit) => card(id, BasicCardName.ATTACK, suit, 7)
    check('单花色：中性倾向对四种花色恒为 1',
        [CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND]
            .every((suit, i) => cardSuitWeight(atk(`n-${i}`, suit), NEUTRAL_HAND_TENDENCY) === 1))
    check('红颜：♠ 高于 ♣（♠ 视为 ♥，多一条桃/天香路径）',
        cardSuitWeight(atk('hy-s', CardSuit.SPADE), xq) > cardSuitWeight(atk('hy-c', CardSuit.CLUB), xq),
        `${cardSuitWeight(atk('hy-s', CardSuit.SPADE), xq)} / ${cardSuitWeight(atk('hy-c', CardSuit.CLUB), xq)}`)
    check('天香：♥ 高于 ♦（只有♥能免伤，不是「红牌都行」）',
        cardSuitWeight(atk('tx-h', CardSuit.HEART), xq) > cardSuitWeight(atk('tx-d', CardSuit.DIAMOND), xq),
        `${cardSuitWeight(atk('tx-h', CardSuit.HEART), xq)} / ${cardSuitWeight(atk('tx-d', CardSuit.DIAMOND), xq)}`)
    check('国色：♦ 高于 ♥（同为红牌的 ♥ 不能当乐不思蜀）',
        cardSuitWeight(atk('gs-d', CardSuit.DIAMOND), dq) > cardSuitWeight(atk('gs-h', CardSuit.HEART), dq),
        `${cardSuitWeight(atk('gs-d', CardSuit.DIAMOND), dq)} / ${cardSuitWeight(atk('gs-h', CardSuit.HEART), dq)}`)
    check('龙魂：♣（闪）高于 ♠（无懈）',
        cardSuitWeight(atk('lh-c', CardSuit.CLUB), szy) > cardSuitWeight(atk('lh-s', CardSuit.SPADE), szy),
        `${cardSuitWeight(atk('lh-c', CardSuit.CLUB), szy)} / ${cardSuitWeight(atk('lh-s', CardSuit.SPADE), szy)}`)
    // 接入：cardTendencyWeight 必须把单花色乘进去（否则规则登记了也不生效）
    check('单花色已接入 cardTendencyWeight',
        cardTendencyWeight(atk('inc-c', CardSuit.CLUB), szy) > cardTendencyWeight(atk('inc-s', CardSuit.SPADE), szy),
        `${cardTendencyWeight(atk('inc-c', CardSuit.CLUB), szy)} / ${cardTendencyWeight(atk('inc-s', CardSuit.SPADE), szy)}`)
}

console.log('[留牌倾向：结果缓存不许把动态技能的变化吃掉]')
{
    // handTendencyOf 现在按 (generalId, 动态技能, focus) 缓存结果；缓存键漏一个字段，
    // 症状是「技能已经获得/失去了，留牌倾向还是旧的」——不报错，只是 AI 悄悄按老数据打。
    const s = build(['xiaoqiao', 'sunquan', 'caocao'], ['guojia', 'machao', 'huatuo'], 1371)
    const target = s.generals[3]
    const before = handTendencyOf(target)
    check('缓存：同一局面重复问，结果完全一致',
        JSON.stringify(handTendencyOf(target)) === JSON.stringify(before))
    const mutable = handTendencyOf(target)
    mutable.slash = 42
    check('缓存：返回的是副本，改返回值不污染缓存',
        handTendencyOf(target).slash !== 42, String(handTendencyOf(target).slash))

    // 获得一个带留牌规则的技能后必须换一套倾向：空城在被庇护时抬高【无懈】
    const plainBefore = handTendencyOf(target, { focus: -2 }).negate
    target.acquiredSkills = [...(target.acquiredSkills ?? []), 'zhugeliang_kongcheng']
    const withSkill = handTendencyOf(target, { focus: -2 }).negate
    check('缓存：获得技能后不吃旧结果', withSkill > plainBefore, `${plainBefore} → ${withSkill}`)
    target.acquiredSkills = []
    check('缓存：技能失去后回到原值', handTendencyOf(target, { focus: -2 }).negate === plainBefore,
        `${handTendencyOf(target, { focus: -2 }).negate} vs ${plainBefore}`)

    // focus 决定走规则里的 focused/sheltered 哪一支，缓存必须按符号分开
    const kongcheng = build(['zhugeliang', 'sunquan', 'caocao'], ['guojia', 'machao', 'huatuo'], 1373).generals[3]
    const plain = handTendencyOf(kongcheng)
    const focused = handTendencyOf(kongcheng, { focus: 2 })
    const sheltered = handTendencyOf(kongcheng, { focus: -2 })
    check('缓存：focus 的正负被分开缓存（空城被集火 vs 被庇护）',
        focused.negate !== sheltered.negate
        && focused.negate !== plain.negate,
        `plain=${plain.negate} focused=${focused.negate} sheltered=${sheltered.negate}`)
    check('缓存：同一符号内幅度不影响结果',
        JSON.stringify(focused) === JSON.stringify(handTendencyOf(kongcheng, { focus: 9 }))
        && JSON.stringify(sheltered) === JSON.stringify(handTendencyOf(kongcheng, { focus: -9 })))
}

console.log('[技能判定：结果缓存必须跟着三个技能数组变]')
{
    // generalHasSkill 现在按 (角色, 丢失/获得/临时技能, 义绝标记) 缓存每个 skillId 的答案。
    // 缓存漏掉一种变更方式，症状是「技能已经拿到/失去，AI 还按旧答案判定」——不报错。
    // 引擎里这三种数组的两种改动方式（整体替换 / 原地 push / splice）都要能被抓到。
    const s = build(['guojia', 'sunquan', 'caocao'], ['machao', 'huatuo', 'xiaoqiao'], 1377)
    const g = s.generals[3]
    const skill = 'zhugeliang_kongcheng'
    check('技能缓存：初始没有此技能', generalHasSkill(g, skill) === false)

    g.acquiredSkills = [skill]
    check('技能缓存：整体替换数组后立刻可见', generalHasSkill(g, skill) === true)

    g.acquiredSkills = []
    check('技能缓存：清空数组后立刻不可见', generalHasSkill(g, skill) === false)

    g.acquiredSkills = []
    g.acquiredSkills.push(skill)
    check('技能缓存：原地 push 后立刻可见', generalHasSkill(g, skill) === true)

    g.acquiredSkills.splice(0, 1)
    check('技能缓存：原地 splice 后立刻不可见', generalHasSkill(g, skill) === false)

    g.tempSkills = [skill]
    check('技能缓存：临时技能（诈夺）按已有技能处理', generalHasSkill(g, skill) === true)
    g.tempSkills = []

    g.acquiredSkills = [skill]
    g.lostSkills = [skill]
    check('技能缓存：丢失技能优先于获得', generalHasSkill(g, skill) === false)
    g.lostSkills = []

    // 义绝：本回合非锁定技失效；同一答案在标记撤销后必须恢复
    g.yijueNoSkillTurn = 3
    check('技能缓存：义绝期间非锁定技失效', generalHasSkill(g, skill) === false)
    g.yijueNoSkillTurn = undefined
    check('技能缓存：义绝撤销后恢复', generalHasSkill(g, skill) === true)

    // 形态归一仍要穿过缓存：基础 id 能匹配界形态，反之亦然
    const jie = build(['guanyu_jie', 'sunquan', 'caocao'], ['machao', 'huatuo', 'xiaoqiao'], 1379).generals[3]
    check('技能缓存：基础 id 命中界形态',
        generalHasSkill(jie, 'guanyu_wusheng') === generalHasSkill(jie, 'guanyu_jie_wusheng'),
        `${generalHasSkill(jie, 'guanyu_wusheng')} / ${generalHasSkill(jie, 'guanyu_jie_wusheng')}`)
}

console.log('[求援：AI 会把射程外的敌人拖成额外目标]')
{
    // 求援追加的目标由伏皇后指定，引擎按 xuanqiuForcedTarget 放过短兵 / 攻击范围校验。
    // AI 旧实现按使用者射程过滤候选，超出射程的敌人永远选不到，越距追加形同虚设（seed 6087）。
    // build 把第二个参数放 0..2、第一个参数放 3..5：丁奉在 3、界伏皇后在 2（相邻距离 1），
    // 她的可选对象是 0/1/4/5 —— 其中 4（马超）、5（华佗）都在丁奉射程外。
    const s = build(['dingfeng', 'machao', 'huatuo'], ['guojia', 'xiaoqiao', 'fuhuanghou_jie'], 6087)
    s.turnSerial = 6087
    const df = s.generals[3]
    df.hand = [card('xq-ai-slash', BasicCardName.ATTACK, CardSuit.SPADE, 9)]
    s.generals[5].hp = 2
    const opened = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'xq-ai-slash', targetIndices: [2] } as any)
    check('求援：AI 侧伏皇后成为【杀】目标后压入询问',
        !(opened && 'error' in (opened as any))
        && s.pendingResponseQueue.some((p: any) => p.context?.skillId === 'fuhuanghou_xuanqiu'),
        `${JSON.stringify(opened)} ${queue(s)}`)
    aiRespond(s, AI_PLAYER_ID)
    // 追加谁由 AI 的队友收益决定（4/5 都可能选），断言只锁「不是改选射程内的丁奉」这一行为
    const give = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'fuhuanghou_xuanqiu_give')
    const dodgeTargets = s.pendingResponseQueue
        .filter((p: any) => p.type === ResponseType.DODGE)
        .map((p: any) => p.targetGeneralIndex)
    const outOfRange = dodgeTargets.filter((i) => getAttackRange(df, s.generals[i], s.generals).distance > 1)
    check('求援：AI 选中射程外的角色成为额外目标（不是改选射程内的丁奉）',
        outOfRange.length > 0 || (!!give && getAttackRange(df, s.generals[give.targetGeneralIndex], s.generals).distance > 1),
        `闪询问=${dodgeTargets.join(',')} 越距=${outOfRange.join(',')} give=${give?.targetGeneralIndex} ${queue(s)}`)
}

console.log('[乱斗·菜刀与伤害类]')
{
    // 94 名 = 乱斗新增 302 名里的菜刀 57 + 直伤 37。23 名由既有规则按技能 id 命中，
    // 15 名判中性（技能只改牌的去向/数量，不改「更愿意留哪一类」），其余 54 名逐条登记。
    // 断言按「高于/低于同流派基线」比，而不是与 1 比：菜刀基线本身就把杀抬到 1.12。
    const expect: Array<[string, string, 1 | -1]> = [
        ['peixiu', 'other', 1], ['lukai', 'other', 1], ['lukai', 'slash', -1],
        ['zhujun_shan', 'slash', 1], ['qianzhao', 'other', 1], ['caomao', 'dodge', 1],
        ['sunchen_shi', 'suitPair', -1], ['liru', 'black', 1], ['xuncai_zu', 'suitPair', -1],
        ['guanyu_mou', 'slash', -1], ['sunjian_shan', 'other', 1], ['lvbu_mou', 'slash', 1],
        ['lingju', 'black', 1], ['zhujun', 'nameLen', 1], ['caoying', 'slash', 1],
        ['lukang', 'colorPair', 1], ['zhurong_mou', 'other', 1], ['machao_sp', 'slash', 1],
        ['wenyang_sp', 'slash', -1], ['wenyang_sp', 'peach', 1], ['zhuji', 'other', 1],
        ['wenqin', 'slash', 1], ['xuyou_sp', 'slash', -1], ['weiyan', 'slash', 1],
        ['weiyan', 'peach', 1], ['zhangxingcai', 'slash', 1], ['zhaoyan_sp', 'suitPair', 1],
        ['chentai_zu', 'dodge', -1], ['guanyinping', 'slash', -1], ['gaoshun_jie', 'slash', 1],
        ['liubei_shen', 'slash', -1], ['liubei_shen', 'red', 1],
        ['liuyan', 'slash', -1], ['liuyan', 'dodge', -1], ['liuyan', 'peach', -1],
        ['wujing', 'slash', 1], ['gaolan', 'other', 1], ['gaolan', 'slash', -1],
        ['madai_xing', 'slash', 1], ['huatuo_sp', 'other', 1], ['huatuo_sp', 'slash', -1],
        ['guanyu_sp', 'slash', -1], ['caochun', 'slash', 1],
        ['caoxing', 'heart', 1], ['caoxing', 'slash', -1],
        ['lujing_zu', 'other', 1], ['lujing_zu', 'slash', -1],
        ['guanhai', 'other', 1], ['guanhai', 'slash', -1], ['machao_shan', 'slash', 1],
        ['chengji', 'other', 1], ['chengji', 'slash', -1],
        ['sunchen', 'other', 1], ['masu_jie', 'other', 1], ['zhanghua', 'namePair', 1],
        ['hetaihou', 'other', 1], ['xunyu_sp', 'peach', -1], ['wenyang', 'slash', 1],
        ['diaochan_jie', 'other', -1], ['huaxiong_jie', 'slash', 1], ['liubei_sp', 'slash', 1],
        ['xiahourong', 'peach', -1], ['wangguan', 'black', 1],
        ['zhurong_jie', 'other', 1], ['zhurong_jie', 'slash', -1],
        ['menghuo_sp', 'other', 1], ['zhanghe_xing', 'slash', -1],
        ['yanliangwenchou_jie', 'colorPair', -1],
    ]
    expect.forEach(([id, dim, dir], i) => {
        const s = build(['huatuo', 'sunquan', 'caocao'], [id, 'ganning', 'xushao'], 6006 + i)
        const g = s.generals.find((x: any) => x.generalId === id)
        const t: any = handTendencyOf(g)
        const base = (roleTendencyOf(id) as any)?.[dim] ?? 1
        check(`${id}：${dim} ${dir > 0 ? '高于' : '低于'}流派基线`,
            !!g && (dir > 0 ? t[dim] > base : t[dim] < base),
            `${t[dim]} vs ${base}`)
    })
    // 中性对照：四名只改「牌从哪来、到哪去」的武将，不吃技能规则
    for (const id of ['zhangliao_xing', 'pangtong_jie', 'caimao', 'tianchou']) {
        const s = build(['huatuo', 'sunquan', 'caocao'], [id, 'ganning', 'xushao'], 6070)
        const t: any = handTendencyOf(s.generals.find((x: any) => x.generalId === id))
        const role: any = roleTendencyOf(id)
        check(`${id}：判定中性（只吃流派基线）`,
            TENDENCY_KEYS.every((k) => Math.abs(t[k] - (role?.[k] ?? 1)) < 1e-9), t)
    }
}

console.log('[乱斗·控制/辅助/防御/回复/特殊]')
{
    // 140 名 = 控制 49 + 辅助 52 + 防御 27 + 回复 8 + 特殊 4。这批大半是「给牌/换牌/看牌」，
    // 只登记把某类牌变成成本、燃料或废牌的 57 名；其余 67 名判中性（特殊 4 名连基线都没有）。
    const expect: Array<[string, string, 1 | -1]> = [
        ['yangzhong_zu', 'suitPair', -1], ['zhongyao', 'other', 1], ['xiahoushi', 'slash', 1],
        ['xushu', 'slash', -1], ['chenqun_sp', 'other', 1], ['bianyue', 'slash', -1],
        ['wanghun_zu', 'nameLen', 1], ['chendeng', 'other', 1], ['xunyu_zu', 'namePair', 1],
        ['tianfeng_shi', 'other', -1], ['luzhi', 'slash', -1], ['luzhi', 'dodge', -1],
        ['lusu_shen', 'other', 1], ['guanping_jie', 'slash', 1], ['zhaoyan', 'slash', 1],
        ['zhangyi_sp', 'peach', 1], ['mazhong', 'other', 1], ['lisu', 'other', 1],
        ['lvboshe', 'colorPair', -1], ['zhuran_jie', 'other', 1], ['ganning_shen', 'suitPair', -1],
        ['zhenghun', 'other', 1], ['zhangjiao_zhi', 'namePair', -1],
        ['zhangliao_shan', 'peach', 1], ['zhangliao_shan', 'slash', 1],
        ['zhanghuyuechen', 'slash', 1], ['zhanghuyuechen', 'dodge', 1],
        ['zhangliao_mou', 'slash', -1],
        ['gongsunyuan_jie', 'colorPair', -1], ['gongsunyuan_jie', 'other', 1],
        ['caoshuang_mou', 'other', 1], ['liufeng_jie', 'slash', -1],
        ['lidian_ji', 'suitPair', -1], ['chengong_sp', 'colorPair', -1],
        ['manchong_jie', 'other', 1], ['sunluyu', 'other', 1], ['hanhaoshihuan', 'black', 1],
        ['zhanghe_jie', 'other', 1], ['luxun_shan', 'other', -1], ['zhangliao_shen', 'other', 1],
        ['zhuran_mou', 'slash', -1], ['zhuran_mou', 'dodge', -1], ['zhuran_mou', 'peach', -1],
        ['luotong', 'dodge', -1],
        ['zhanghe_shan', 'slash', 1], ['zhanghe_shan', 'negate', -1],
        ['wangai', 'other', -1], ['qinmi', 'heart', 1], ['caoang', 'other', 1],
        ['luji', 'dodge', -1], ['yujin_mou', 'other', 1], ['caiwenji_jie', 'other', 1],
        ['wolong_jie', 'red', 1], ['wolong_jie', 'black', 1], ['wolong_jie', 'dodge', -1],
        ['caoren_mou', 'other', 1], ['caoren_mou', 'negate', -1],
        ['xiahoudun_mou', 'other', 1], ['dongzhuo', 'slash', 1], ['zhonghui_jie', 'other', 1],
        ['zhangchunhua_jie', 'other', -1], ['zhaoyun_jie', 'dodge', 1], ['luyusheng', 'heart', 1],
        ['zhaoyun_shan', 'slash', -1], ['zhaoyun_shan', 'other', 1], ['wuguotai_jie', 'other', 1],
        ['mizhu', 'valuePair', 1], ['mizhu', 'other', 1],
    ]
    expect.forEach(([id, dim, dir], i) => {
        const s = build(['huatuo', 'sunquan', 'caocao'], [id, 'ganning', 'xushao'], 7007 + i)
        const g = s.generals.find((x: any) => x.generalId === id)
        const t: any = handTendencyOf(g)
        const base = (roleTendencyOf(id) as any)?.[dim] ?? 1
        check(`${id}：${dim} ${dir > 0 ? '高于' : '低于'}流派基线`,
            !!g && (dir > 0 ? t[dim] > base : t[dim] < base),
            `${t[dim]} vs ${base}`)
    })
    // 这 4 名特殊类没有任何技能规则，16 维必须等于纯基线（arch + 副标签混合后的值），逐维比对
    for (const id of ['xushao_jie', 'xushao', 'zhongyan', 'zhangyu']) {
        const s = build(['huatuo', 'sunquan', 'caocao'], [id, 'ganning', 'xushao'], 7080)
        const t: any = handTendencyOf(s.generals.find((x: any) => x.generalId === id))
        const base: any = roleTendencyOf(id)
        check(`${id}：特殊类不吃技能规则（16 维等于纯基线）`,
            TENDENCY_KEYS.every((k) => Math.abs(t[k] - (base?.[k] ?? 1)) < 1e-9), t)
    }
}

// ─────────────────────────────────────────────────────────────
// 纠思（刘衿刘佩）：翻面成本高，只有「手里没有杀、却差这一刀」时才值得
// ─────────────────────────────────────────────────────────────
{
    check('[纠思] 手里有杀时不翻面（真【杀】能做同一件事，翻面纯亏一个回合）',
        jiusiSlashTarget([{ index: 2, hp: 1 }], 1, true) === undefined)
    check('[纠思] 手里没杀且有 1 血目标时才翻面',
        jiusiSlashTarget([{ index: 2, hp: 1 }, { index: 4, hp: 3 }], 1, false) === 2)
    check('[纠思] 酒杀伤害 2 时 2 血目标也算斩杀窗口',
        jiusiSlashTarget([{ index: 3, hp: 2 }], 2, false) === 3)
    check('[纠思] 打不死就不翻（1 点伤害打 3 血目标）',
        jiusiSlashTarget([{ index: 3, hp: 3 }], 1, false) === undefined)
}

// ─────────────────────────────────────────────────────────────
// 刚鲠（势田丰）：交给队友的牌不必是废牌，但必须保住「手牌最多」且不交关键牌
// ─────────────────────────────────────────────────────────────
{
    // 两张力值中等的牌（旧口径 keepValue < 60 会把它们判成「不废」，于是整局不发动）
    const mid = [
        card('gg-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('gg-b', BasicCardName.DODGE, CardSuit.CLUB, 2),
    ]
    const keepOf = (c: any) => (c.id === 'gg-a' ? 65 : c.id === 'gg-b' ? 70 : 95)
    check('[刚鲠] 牌不是废牌也能交（旧口径要求两件废牌，3 血武将几乎拿不出）',
        (ganggengPayCards(mid, keepOf, 3, 4)?.length ?? 0) === 2)
    check('[刚鲠] 交完保不住「手牌最多」就不交（否则结算变成弃队友一张牌）',
        ganggengPayCards(mid, keepOf, 1, 5) === null)

    // 关键牌（桃 / 闪 / 无懈）不交：keepValue ≥ 80
    const critical = [
        card('gg-c', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('gg-d', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
    ]
    const keepCritical = () => 88
    check('[刚鲠] 只剩关键牌时不交（不把战力点白送出去）',
        ganggengPayCards(critical, keepCritical, 4, 4) === null)
}

// ─────────────────────────────────────────────────────────────
// 慎行 × 秉壹（界顾雍）：弃两张必须能把剩余手牌变成同色，否则净亏一张
// ─────────────────────────────────────────────────────────────
{
    // 3 红 + 1 黑：弃掉那张黑 + 一张红，剩两张红 ⇒ 秉壹可触发
    const mixed = [
        card('sx-r1', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('sx-r2', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('sx-r3', BasicCardName.ATTACK, CardSuit.HEART, 8),
        card('sx-b1', BasicCardName.ATTACK, CardSuit.SPADE, 9),
    ]
    const paid = shenxingComboPay(mixed)
    check('[慎行] 混色手牌里救得回同色时，付的两张包含全部异色牌',
        !!paid && paid.length === 2 && paid.some((c) => c.id === 'sx-b1'))
    const left = mixed.filter((c) => !paid!.some((p) => p.id === c.id))
    const leftRed = left.every((c) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND)
    const leftBlack = left.every((c) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
    check('[慎行] 付完之后剩余手牌确实同色（秉壹的触发条件）', left.length >= 1 && (leftRed || leftBlack))

    // 两色各两张：弃光其中一色就能剩下两张某色 ⇒ 成立（这是「救得回来」的另一侧）
    const balanced = [
        card('sx-h1', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('sx-h2', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('sx-h3', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('sx-h4', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ]
    const isRedOf = (c: any) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
    const balancedPaid = shenxingComboPay(balanced)
    check('[慎行] 两色各两张时弃光一色即可，不该判成救不回来',
        !!balancedPaid && balancedPaid.length === 2
        && balancedPaid.every((c) => isRedOf(c) === isRedOf(balancedPaid[0])))

    // 三红三黑：弃两张必然剩下两色混合 ⇒ 返回 null，不硬付
    const hopeless = [
        card('sx-x1', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('sx-x2', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('sx-x3', BasicCardName.ATTACK, CardSuit.HEART, 8),
        card('sx-x4', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('sx-x5', BasicCardName.DODGE, CardSuit.CLUB, 3),
        card('sx-x6', BasicCardName.ATTACK, CardSuit.SPADE, 10),
    ]
    check('[慎行] 两色各三张时救不回同色，返回 null 而不是硬付', shenxingComboPay(hopeless) === null)

    // 三张全红：弃两张仍留一张红，成立；两张手牌时不够付，返回 null
    const mono = [
        card('sx-m1', BasicCardName.ATTACK, CardSuit.HEART, 7),
        card('sx-m2', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('sx-m3', BasicCardName.ATTACK, CardSuit.HEART, 8),
    ]
    check('[慎行] 本来就同色时照付两张，剩余至少留一张给秉壹展示',
        (shenxingComboPay(mono)?.length ?? 0) === 2)
    check('[慎行] 手牌不足三张不付（付完没牌展示，秉壹不会触发）',
        shenxingComboPay(mono.slice(0, 2)) === null)
}

// ─────────────────────────────────────────────────────────────
// 出牌考题 1（欢乐成双白板）：先装武器补距离，再集火残血
//   座次按行动顺序：0=D(敌) 1=A(我/暖) 2=B(队友/暖) 3=C(敌)。
//   A 3 血【杀 闪 桃 青釭剑】，B 1 血【杀 闪】，C 2 血已知【闪】，D 4 血【杀 闪】。
//   青釭剑把攻击范围 1→2 才够得到 C：先装备、再杀 C；不杀满血 D、不吃桃、结束不弃牌。
// ─────────────────────────────────────────────────────────────
{
    const s = createPairMatch(Faction.COOL, 4711, false, false, undefined, undefined, true, 'classic2013')
    ;['zhangfei', 'guanyu', 'machao', 'xiahouyuan'].forEach((id, seat) => {
        const res = pairPointPick(s, seat, id)
        if ('error' in res) throw new Error(`考题1 点将失败：${res.error}`)
    })
    // 白板：去掉四名武将的全部技能
    s.generals = s.generals.map((g, i) => {
        const def = getGeneralById(g.generalId)!
        const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
        inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
        return inst
    })
    const [D, A, B, C] = s.generals
    for (const g of s.generals) { g.hand = []; g.hp = 4; g.maxHp = 4 }
    D.hp = 4
    A.hp = 3
    B.hp = 1
    C.hp = 2
    const cDodge = card('k1-c-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)
    A.hand = [
        card('k1-a-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('k1-a-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        card('k1-a-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('k1-a-qinggang', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 }),
    ]
    B.hand = [
        card('k1-b-slash', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('k1-b-dodge', BasicCardName.DODGE, CardSuit.HEART, 5),
    ]
    C.hand = [cDodge]
    D.hand = [
        card('k1-d-slash', BasicCardName.ATTACK, CardSuit.SPADE, 10),
        card('k1-d-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 7),
    ]
    rememberCards(s, 3, [cDodge], '已知') // 题面「已知」：C 手里的【闪】可见
    s.log = []
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 1
    s.activePlayerFaction = Faction.WARM
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 20 }, (_, i) =>
        card('k1-deck' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    const warm = s.factionPlayerIds[Faction.WARM]
    const cool = s.factionPlayerIds[Faction.COOL]
    const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')

    // 第一步：没武器时 A 到 C 距离 2 > 范围 1，只有 D 够得着；
    // 正确动作是先装备青釭剑（reachGain 加分），而不是顺手杀满血近敌。
    let at = s.log.length
    aiAct(s, warm)
    check('考题1：先装青釭剑补攻击范围，不直接杀满血近敌',
        A.equip.weapon?.name === EquipmentCardName.QINGGANG_SWORD && !textFrom(at).includes('【杀】'),
        textFrom(at))

    // 第二步：攻击范围到位后，【杀】落在残血 C 身上（即使已知他有闪，也要逼出来）
    at = s.log.length
    aiAct(s, warm)
    const slashLog = textFrom(at)
    check('考题1：武器到位后杀残血 C（逼出其【闪】），不杀满血 D',
        slashLog.includes('对【夏侯渊】使用了') && slashLog.includes('【杀】')
        && !slashLog.includes('对【张飞】使用了'), slashLog)

    // C 用【闪】抵消；A 回到出牌阶段后结束回合：不吃桃、保留【闪】【桃】，
    // 手牌 2 ≤ 体力 3 无需弃牌
    aiAct(s, cool)
    at = s.log.length
    aiAct(s, warm)
    const endLog = textFrom(at)
    check('考题1：保留【闪】【桃】不吃桃，回合结束不弃牌',
        A.hp === 3
        && A.hand.some((c: any) => c.name === BasicCardName.DODGE)
        && A.hand.some((c: any) => c.name === BasicCardName.PEACH)
        && A.hand.length === 2
        && !endLog.includes('【桃】')
        && !endLog.includes('弃置'),
        { hand: A.hand.map((c: any) => c.name), log: endLog })
}

// ─────────────────────────────────────────────────────────────
// 出牌考题 2 / 2.1 / 2.2（欢乐成双白板）：回合结束留牌与出桃时机
//   座次同考题1：0=D(敌) 1=A(我/暖) 2=B(队友/暖) 3=C(敌)。
//   题2  ：A3 B1 C3 D3，手牌【杀 闪 桃 无懈】，hp≥3 且非集火对象 → 不出桃，弃【闪】留【杀 桃 无懈】。
//   题2.1：A2 B2 C3 D3，同手牌 → 低体力为多留牌吃【桃】到 3 血，手牌 3 张无需弃牌。
//   题2.2：A3 B2 C2 D2，手牌【杀 闪 桃 闪电】→ 小优不出【闪电】、不吃桃，弃【闪电】。
//   反向  ：A1 B1 vs C4 D4 → 明确劣势时【闪电】仍可出（门禁不能写死）。
//   题面「出牌阶段已无合适进攻动作」用 attackUsedThisTurn=1 编码。
// ─────────────────────────────────────────────────────────────
{
    type Q2Fourth = 'negate' | 'lightning'
    const buildQ2 = (hp: [number, number, number, number], fourth: Q2Fourth) => {
        const s = createPairMatch(Faction.COOL, 4711, false, false, undefined, undefined, true, 'classic2013')
        ;['zhangfei', 'guanyu', 'machao', 'xiahouyuan'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题2 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) => {
            const def = getGeneralById(g.generalId)!
            const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
            inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            return inst
        })
        const [D, A, B, C] = s.generals
        for (const g of s.generals) { g.hand = []; g.hp = 4; g.maxHp = 4 }
        ;[D.hp, A.hp, B.hp, C.hp] = hp
        const tag = `${hp.join('')}-${fourth}`
        A.hand = [
            card(`k2-${tag}-a-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card(`k2-${tag}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 6),
            card(`k2-${tag}-a-peach`, BasicCardName.PEACH, CardSuit.HEART, 3),
            fourth === 'negate'
                ? card(`k2-${tag}-a-negate`, TrickCardName.NEGATE, CardSuit.SPADE, 11, CardCategory.TRICK)
                : card(`k2-${tag}-a-lightning`, TrickCardName.LIGHTNING, CardSuit.SPADE, 1,
                    CardCategory.TRICK, { trickType: TrickType.DELAYED }),
        ]
        B.hand = [
            card(`k2-${tag}-b-slash`, BasicCardName.ATTACK, CardSuit.CLUB, 8),
            card(`k2-${tag}-b-dodge`, BasicCardName.DODGE, CardSuit.HEART, 5),
        ]
        C.hand = [
            card(`k2-${tag}-c-slash`, BasicCardName.ATTACK, CardSuit.CLUB, 9),
            card(`k2-${tag}-c-dodge`, BasicCardName.DODGE, CardSuit.HEART, 2),
        ]
        D.hand = [
            card(`k2-${tag}-d-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 10),
            card(`k2-${tag}-d-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 7),
        ]
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 1
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 1
        s.pendingResponseQueue = []
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`k2-${tag}-deck${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        return { s, A, warm, textFrom }
    }

    // 题2：高体力且非集火对象，不为了多留牌吃桃；弃【闪】留【杀】【桃】【无懈可击】
    {
        const { s, A, warm, textFrom } = buildQ2([3, 3, 1, 3], 'negate')
        const keys = listPlayOptions(s, warm).map((o) => o.key)
        check('考题2：高体力非集火对象，出牌阶段不出【桃】', !keys.includes('peach'), keys)
        const at1 = s.log.length
        aiAct(s, warm)
        check('考题2：回合结束前不吃桃（体力仍 3，手牌仍 4 张）',
            A.hp === 3 && A.hand.length === 4,
            { hp: A.hp, hand: A.hand.map((c: any) => c.name), log: textFrom(at1) })
        const at2 = s.log.length
        aiAct(s, warm)
        const names = A.hand.map((c: any) => c.name)
        check('考题2：弃牌阶段弃【闪】，保留【杀】【桃】【无懈可击】',
            A.hp === 3 && names.length === 3
            && names.includes(BasicCardName.ATTACK) && names.includes(BasicCardName.PEACH)
            && names.includes(TrickCardName.NEGATE) && !names.includes(BasicCardName.DODGE)
            && textFrom(at2).includes('【闪】'),
            { hand: names, log: textFrom(at2) })
    }

    // 题2.1：低体力（2 血）手牌超上限，为多留牌吃【桃】到 3 血，随后手牌 3 张不用弃
    {
        const { s, A, warm, textFrom } = buildQ2([3, 2, 2, 3], 'negate')
        const keys = listPlayOptions(s, warm).map((o) => o.key)
        check('考题2.1：低体力且手牌超上限，出牌阶段给出【桃】候选', keys.includes('peach'), keys)
        const at1 = s.log.length
        aiAct(s, warm)
        check('考题2.1：使用【桃】回复至 3 血（留 3 张手牌）',
            A.hp === 3 && A.hand.length === 3 && textFrom(at1).includes('【桃】'),
            { hp: A.hp, hand: A.hand.map((c: any) => c.name), log: textFrom(at1) })
        const at2 = s.log.length
        aiAct(s, warm)
        const endLog = textFrom(at2)
        check('考题2.1：手牌 3 张不超上限 3，直接结束回合无需弃牌',
            A.hand.length === 3 && !A.hand.some((c: any) => c.name === BasicCardName.PEACH)
            && !endLog.includes('弃置'),
            { hand: A.hand.map((c: any) => c.name), log: endLog })
    }

    // 题2.2：己方小优（人均 2.5 vs 2），【闪电】是废牌不出、也不为留牌吃桃；弃【闪电】
    {
        const { s, A, warm, textFrom } = buildQ2([2, 3, 2, 2], 'lightning')
        const keys = listPlayOptions(s, warm).map((o) => o.key)
        check('考题2.2：己方小优时不出【闪电】也不为留牌吃【桃】',
            !keys.includes('lightning') && !keys.includes('peach'), keys)
        aiAct(s, warm)
        const at2 = s.log.length
        aiAct(s, warm)
        const names = A.hand.map((c: any) => c.name)
        check('考题2.2：弃【闪电】，保留【杀】【闪】【桃】，体力仍 3',
            A.hp === 3 && names.length === 3 && !names.includes(TrickCardName.LIGHTNING)
            && names.includes(BasicCardName.ATTACK) && names.includes(BasicCardName.DODGE)
            && names.includes(BasicCardName.PEACH) && textFrom(at2).includes('【闪电】'),
            { hand: names, log: textFrom(at2) })
    }

    // 反向：明确劣势（A1 B1 vs C4 D4）时【闪电】仍可作为赌一把的候选
    {
        const { s, warm } = buildQ2([4, 1, 1, 4], 'lightning')
        const keys = listPlayOptions(s, warm).map((o) => o.key)
        check('考题2.2 反向：己方明确劣势时【闪电】仍可出', keys.includes('lightning'), keys)
    }
}

// ─────────────────────────────────────────────────────────────
// 出牌考题 3（欢乐成双白板）：酒杀 vs 决斗 —— 高体力把酒用于加伤，2 点伤害压过 1 张桃的救援
//   座次同考题1：0=D(敌) 1=A(我/暖) 2=B(队友/暖) 3=C(敌)。
//   A4 B1 C1 D4；A 手牌【酒 杀 决斗 闪】，C 已知【杀】且无【闪】；A 武器攻击范围覆盖 C。
//   期望：先饮【酒】→ 对残血 C 使用【杀】（2 点伤害）。不先杀 D、不对 C 决斗、不省酒。
// ─────────────────────────────────────────────────────────────
{
    const buildK3 = (dHasPeach: boolean) => {
        const s = createPairMatch(Faction.COOL, 4711, false, false, undefined, undefined, true, 'classic2013')
        ;['zhangfei', 'guanyu', 'machao', 'xiahouyuan'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题3 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) => {
            const def = getGeneralById(g.generalId)!
            const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
            inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            return inst
        })
        const [D, A, B, C] = s.generals
        for (const g of s.generals) { g.hand = []; g.hp = 4; g.maxHp = 4 }
        D.hp = 4
        A.hp = 4
        B.hp = 1
        C.hp = 1
        // 题面「A 攻击范围覆盖 C」：A(1) 到 C(3) 距离 2，给 A 装一把范围 2 的武器
        A.equip.weapon = card('k3-a-weapon', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
        A.hand = [
            card('k3-a-wine', BasicCardName.WINE, CardSuit.SPADE, 3),
            card('k3-a-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('k3-a-duel', TrickCardName.DUEL, CardSuit.SPADE, 1, CardCategory.TRICK),
            card('k3-a-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        ]
        B.hand = [
            card('k3-b-slash', BasicCardName.ATTACK, CardSuit.CLUB, 8),
            card('k3-b-dodge', BasicCardName.DODGE, CardSuit.HEART, 5),
        ]
        const cSlash = card('k3-c-slash', BasicCardName.ATTACK, CardSuit.CLUB, 9)
        C.hand = [cSlash]
        D.hand = dHasPeach
            ? [
                card('k3-d-slash', BasicCardName.ATTACK, CardSuit.SPADE, 10),
                card('k3-d-peach', BasicCardName.PEACH, CardSuit.HEART, 4),
            ]
            : [
                card('k3-d-slash', BasicCardName.ATTACK, CardSuit.SPADE, 10),
                card('k3-d-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 7),
            ]
        rememberCards(s, 3, [cSlash], '已知') // 题面「已知」：C 手里只有【杀】、无【闪】
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 1
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`k3-${dHasPeach ? 'p' : 'n'}-deck${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        return { s, A, C, D, warm, cool, textFrom }
    }

    // 题3：先酒 → 杀 C（2 点伤害），不先杀 D、不对 C 决斗
    {
        const { s, A, C, D, warm, cool, textFrom } = buildK3(false)
        const keys = listPlayOptions(s, warm).map((o) => o.key)
        check('考题3：4 血且可斩杀残血 C 时给出【酒】与【杀】候选',
            keys.includes('wine') && keys.includes('slash'), keys)
        let at = s.log.length
        aiAct(s, warm)
        const wineLog = textFrom(at)
        check('考题3：先饮【酒】（不省酒、不先对 C 决斗）',
            wineLog.includes('饮【酒】') && !wineLog.includes('【决斗】')
            && A.hand.some((c: any) => c.name === BasicCardName.ATTACK),
            { hand: A.hand.map((c: any) => c.name), log: wineLog })
        at = s.log.length
        aiAct(s, warm)
        const slashLog = textFrom(at)
        check('考题3：酒杀落在残血 C（夏侯渊）身上，不先杀满血 D（张飞）',
            slashLog.includes('对【夏侯渊】使用了') && slashLog.includes('【杀】')
            && !slashLog.includes('对【张飞】使用了') && !slashLog.includes('【决斗】'),
            slashLog)
        at = s.log.length
        aiAct(s, cool)
        const hitLog = textFrom(at)
        check('考题3：酒杀 C 造成 2 点伤害（C 进入濒死），【决斗】未动用',
            C.hp === -1 && hitLog.includes('【酒】加成！杀伤害+1') && hitLog.includes('进入濒死状态')
            && A.hand.some((c: any) => c.name === TrickCardName.DUEL)
            && D.hp === 4,
            { cHp: C.hp, log: hitLog, hand: A.hand.map((c: any) => c.name) })
    }

    // 题3 反向：D 藏 1 张【桃】也救不回酒杀的 C（2 点伤害要 2 桃），而 1 点伤害的决斗会被 D 一张桃救活
    {
        const { s, A, C, D, warm, cool, textFrom } = buildK3(true)
        const fullAt = s.log.length
        aiAct(s, warm) // 酒
        aiAct(s, warm) // 杀 C
        aiAct(s, cool) // C 无闪，吃 2 点伤害进入濒死
        let guard = 0
        while (C.alive && s.pendingResponseQueue.length > 0 && guard < 12) {
            const top: any = s.pendingResponseQueue[0]
            const actorId: string = s.generals[top.targetGeneralIndex]?.playerId ?? cool
            aiAct(s, actorId === warm ? warm : cool)
            guard++
        }
        const log = textFrom(fullAt)
        check('考题3：D 仅有 1 张【桃】也救不回酒杀的 C（2 点伤害需 2 桃）',
            !C.alive && log.includes('【张飞】使用【桃】') && log.includes('阵亡')
            && D.hand.every((c: any) => c.name !== BasicCardName.PEACH),
            { alive: C.alive, log, dHand: D.hand.map((c: any) => c.name) })
    }
}

// ─────────────────────────────────────────────────────────────
// 出牌考题 4 / 4.1（欢乐成双白板）：AOE 团队收益 —— 队友会被打进濒死时，要看「还救不救得了、还有没有回合」
//   题4  ：座次同考题1：0=D 1=A(我/暖) 2=B(队友/暖) 3=C；A4 B1 C2 D3；
//          A 手牌【南蛮 万箭 桃 闪 杀】，B 已知无【杀】无【闪】且马上行动；D 已行动。
//          期望：不放 AOE（B 会濒死、A 要耗桃救、B 马上还有一回合），改用【杀】、保留桃与两张 AOE。
//   题4.1：0=C 1=B(队友/暖) 2=A(我/暖) 3=D；A4 B1 C1 D2；B 已经行动过，队里没有桃；
//          A 手牌【南蛮 万箭 闪 杀】，B 已知无【杀】无【闪】，C/D 各 1 张未知手牌。
//          期望：C/D 残血可收，B 已经行动过、活到下轮概率低 → 仍应使用【南蛮入侵】和【万箭齐发】。
// ─────────────────────────────────────────────────────────────
{
    const buildK4 = (cfg: {
        prefix: string
        hps: [number, number, number, number]
        hands: [any[], any[], any[], any[]]
        activeIndex: number
        acted: number[]
    }) => {
        const s = createPairMatch(Faction.COOL, 4711, false, false, undefined, undefined, true, 'classic2013')
        ;['zhangfei', 'guanyu', 'machao', 'xiahouyuan'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题4 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) => {
            const def = getGeneralById(g.generalId)!
            const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
            inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            return inst
        })
        s.generals.forEach((g: any, i: number) => {
            g.hand = cfg.hands[i]
            g.hp = cfg.hps[i]
            g.maxHp = 4
            g.hasActed = cfg.acted.includes(i)
        })
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = cfg.activeIndex
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${cfg.prefix}-deck${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        return { s, warm, cool, textFrom }
    }
    const playTurn = (s: any, warm: string, cool: string, activeIndex: number, maxSteps = 40) => {
        const parts: string[] = []
        let guard = 0
        while (s.activeGeneralIndex === activeIndex && guard < maxSteps) {
            const top: any = s.pendingResponseQueue[0]
            const actorPid: string = top ? (s.generals[top.targetGeneralIndex ?? activeIndex]?.playerId ?? warm) : warm
            const actor = actorPid === cool ? cool : warm
            const from = s.log.length
            const acted = aiAct(s, actor)
            parts.push(...s.log.slice(from).map((l: any) => l.text))
            if (!acted && s.log.length === from) break
            guard++
        }
        return parts.join(' | ')
    }

    // 题4 变体 a：C/D 各有 2 张未知手牌（手牌上限 4，A 用杀后正好 4 张不必弃牌）
    {
        const { s, warm, cool } = buildK4({
            prefix: 'k4a',
            hps: [3, 4, 1, 2],
            hands: [
                [card('k4a-d-s', BasicCardName.ATTACK, CardSuit.CLUB, 10), card('k4a-d-d', BasicCardName.DODGE, CardSuit.DIAMOND, 8)],
                [
                    card('k4a-a-barb', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK),
                    card('k4a-a-arrows', TrickCardName.ARROWS, CardSuit.HEART, 1, CardCategory.TRICK),
                    card('k4a-a-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
                    card('k4a-a-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
                    card('k4a-a-slash', BasicCardName.ATTACK, CardSuit.SPADE, 9),
                ],
                [
                    card('k4a-b-steal', TrickCardName.STEAL, CardSuit.SPADE, 4, CardCategory.TRICK),
                    card('k4a-b-dismantle', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK),
                ],
                [card('k4a-c-s', BasicCardName.ATTACK, CardSuit.SPADE, 8), card('k4a-c-d', BasicCardName.DODGE, CardSuit.HEART, 2)],
            ],
            activeIndex: 1,
            acted: [0],
        })
        const A = s.generals[1]
        const B = s.generals[2]
        const keys = listPlayOptions(s, warm).map((o) => o.key)
        check('考题4：队友 1 血无响应且马上行动时，不报价【南蛮入侵】【万箭齐发】',
            !keys.includes('barbarians') && !keys.includes('arrows'), keys)
        check('考题4：仍给出【杀】候选压敌方（AOE 团队亏不算斩杀）', keys.includes('slash'), keys)
        const log = playTurn(s, warm, cool, 1)
        check('考题4：整回合不放 AOE、不耗【桃】救 B、不弃牌，B 保持 1 血存活',
            !log.includes('【南蛮入侵】') && !log.includes('【万箭齐发】')
            && log.includes('【杀】') && !log.includes('【桃】') && !log.includes('弃置')
            && B.alive && B.hp === 1
            && A.hand.some((c: any) => c.name === BasicCardName.PEACH)
            && A.hand.some((c: any) => c.name === TrickCardName.BARBARIANS)
            && A.hand.some((c: any) => c.name === TrickCardName.ARROWS)
            && A.hand.length === 4,
            { log, aHand: A.hand.map((c: any) => c.name), bAlive: B.alive, bHp: B.hp })
    }

    // 题4 变体 b：C/D 空手（账面净赚 1 点），仍不能拿马上行动的 1 血队友去换
    {
        const { s, warm, cool } = buildK4({
            prefix: 'k4b',
            hps: [3, 4, 1, 2],
            hands: [
                [],
                [
                    card('k4b-a-barb', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK),
                    card('k4b-a-arrows', TrickCardName.ARROWS, CardSuit.HEART, 1, CardCategory.TRICK),
                    card('k4b-a-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
                    card('k4b-a-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
                    card('k4b-a-slash', BasicCardName.ATTACK, CardSuit.SPADE, 9),
                ],
                [
                    card('k4b-b-steal', TrickCardName.STEAL, CardSuit.SPADE, 4, CardCategory.TRICK),
                    card('k4b-b-dismantle', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK),
                ],
                [],
            ],
            activeIndex: 1,
            acted: [0],
        })
        const A = s.generals[1]
        const B = s.generals[2]
        const keys = listPlayOptions(s, warm).map((o) => o.key)
        check('考题4：即使敌方空手，账面净赚也不向 1 血马上行动的队友放 AOE',
            !keys.includes('barbarians') && !keys.includes('arrows'), keys)
        const log = playTurn(s, warm, cool, 1)
        check('考题4：空手敌方变体同样只出【杀】，保留【桃】与 AOE，B 不濒死',
            !log.includes('【南蛮入侵】') && !log.includes('【万箭齐发】')
            && log.includes('【杀】') && !log.includes('【桃】') && !log.includes('濒死')
            && B.alive && B.hp === 1
            && A.hand.some((c: any) => c.name === TrickCardName.BARBARIANS)
            && A.hand.some((c: any) => c.name === TrickCardName.ARROWS)
            && A.hand.some((c: any) => c.name === BasicCardName.PEACH),
            { log, aHand: A.hand.map((c: any) => c.name), bAlive: B.alive, bHp: B.hp })
    }

    // 题4.1：B 已行动过且队里没桃；C1 D2 残血可收 → 仍要放【南蛮入侵】和【万箭齐发】
    {
        const { s, warm, cool } = buildK4({
            prefix: 'k41',
            hps: [1, 1, 4, 2],
            hands: [
                [card('k41-c-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8)],
                [card('k41-b-steal', TrickCardName.STEAL, CardSuit.SPADE, 4, CardCategory.TRICK)],
                [
                    card('k41-a-barb', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK),
                    card('k41-a-arrows', TrickCardName.ARROWS, CardSuit.HEART, 1, CardCategory.TRICK),
                    card('k41-a-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
                    card('k41-a-slash', BasicCardName.ATTACK, CardSuit.SPADE, 9),
                ],
                [card('k41-d-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)],
            ],
            activeIndex: 2,
            acted: [0, 1],
        })
        const C = s.generals[0]
        const keys = listPlayOptions(s, warm).map((o) => o.key)
        check('考题4.1：队友已行动且队里没桃时，残血敌方局面仍报价【南蛮入侵】与【万箭齐发】',
            keys.includes('barbarians') && keys.includes('arrows'), keys)
        const log = playTurn(s, warm, cool, 2)
        check('考题4.1：回合内确实使用【南蛮入侵】和【万箭齐发】，并收掉 1 血 C',
            log.includes('【南蛮入侵】') && log.includes('【万箭齐发】') && !C.alive,
            { log, cAlive: C.alive })
    }

    // 题4 补充：行动次序与生存能力 —— 同一个 1 血未行动的队友 B，隔着 2 个敌人（A→C→D→B）时
    // 旧口径只看 hasActed=false 就按「还有一整回合」重罚；这里生存率很低，应放行 AOE。
    // 若 B 穿八卦阵提高对后续【杀】的生存，未来回合价值回升，则应重新抑制 AOE。
    const buildOrdered = (prefix: string, withArmor: boolean) => {
        const built = buildK4({
            prefix,
            hps: [4, 1, 2, 1],
            hands: [
                [
                    card(`${prefix}-a-barb`, TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK),
                    card(`${prefix}-a-arrows`, TrickCardName.ARROWS, CardSuit.HEART, 1, CardCategory.TRICK),
                    card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 6),
                    card(`${prefix}-a-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 9),
                ],
                [card(`${prefix}-c-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 8)],
                [card(`${prefix}-d-dodge`, BasicCardName.DODGE, CardSuit.HEART, 2)],
                [card(`${prefix}-b-steal`, TrickCardName.STEAL, CardSuit.SPADE, 4, CardCategory.TRICK)],
            ],
            activeIndex: 0,
            acted: [],
        })
        // 座位 0=A(暖) 1=C(敌) 2=D(敌) 3=B(暖)；B 未行动但在 C/D 之后，需过 2 个敌人
        built.s.generals.forEach((g: any, i: number) => {
            const isWarm = i === 0 || i === 3
            g.playerId = isWarm ? built.warm : built.cool
            g.faction = isWarm ? Faction.WARM : Faction.COOL
        })
        built.s.activeGeneralIndex = 0
        built.s.activePlayerFaction = Faction.WARM
        built.s.generals[3].hasActed = false
        if (withArmor) {
            built.s.generals[3].equip.armor = card(`${prefix}-armor`,
                EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT)
        }
        return built
    }
    {
        const { s, warm } = buildOrdered('k4ord', false)
        const keys = listPlayOptions(s, warm).map((o) => o.key)
        check('考题4 补充：1 血未行动队友还要过 2 个敌人且无桃时，按低存活率仍报价【南蛮入侵】【万箭齐发】',
            keys.includes('barbarians') && keys.includes('arrows'), keys)
    }
    {
        const { s, warm } = buildOrdered('k4arm', true)
        const keys = listPlayOptions(s, warm).map((o) => o.key)
        check('考题4 补充：队友穿八卦阵提高生存后未来回合价值上升，不再报价 AOE 换队友',
            !keys.includes('barbarians') && !keys.includes('arrows'), keys)
    }
}

// ─────────────────────────────────────────────────────────────
// 出牌考题 5（欢乐成双白板）：C 对 B 使用【决斗】，B 1 血且无【杀】；A 出牌阶段外响应
//   座次同考题1：0=D 1=A(我/暖) 2=B(队友/暖) 3=C；A3 B1 C3 D3；
//   A 手牌【无懈可击 闪 桃 杀】。期望：对【决斗】使用【无懈可击】保 B，不等 B 濒死再耗桃。
// ─────────────────────────────────────────────────────────────
{
    const buildK5 = (prefix: string) => {
        const s = createPairMatch(Faction.COOL, 4711, false, false, undefined, undefined, true, 'classic2013')
        ;['zhangfei', 'guanyu', 'machao', 'xiahouyuan'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题5 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) => {
            const def = getGeneralById(g.generalId)!
            const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
            inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            return inst
        })
        const hps = [3, 3, 1, 3]
        const hands: any[][] = [
            [card(`${prefix}-d-dodge`, BasicCardName.DODGE, CardSuit.HEART, 2)],
            [
                card(`${prefix}-a-negate`, TrickCardName.NEGATE, CardSuit.SPADE, 11, CardCategory.TRICK),
                card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 8),
                card(`${prefix}-a-peach`, BasicCardName.PEACH, CardSuit.HEART, 3),
                card(`${prefix}-a-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 9),
            ],
            [card(`${prefix}-b-steal`, TrickCardName.STEAL, CardSuit.SPADE, 4, CardCategory.TRICK)],
            [card(`${prefix}-c-duel`, TrickCardName.DUEL, CardSuit.SPADE, 1, CardCategory.TRICK)],
        ]
        s.generals.forEach((g: any, i: number) => {
            g.hand = hands[i]
            g.hp = hps[i]
            g.maxHp = 4
            g.hasActed = i < 3
        })
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 3
        s.activePlayerFaction = Faction.COOL
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = {
            trickCardName: TrickCardName.DUEL,
            trickUserIndex: 3,
            trickTargetIndex: 2,
            trickTargetName: '马超',
            isCurrentlyNegated: false,
            hasFollowUpResponse: true,
            passedPlayerIds: [],
            startedAt: Date.now(),
            anyoneHasNegate: true,
            trickCardId: `${prefix}-c-duel`,
            negateCount: 0,
        } as any
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        return { s, warm: s.factionPlayerIds[Faction.WARM] }
    }
    {
        const { s, warm } = buildK5('k5')
        const A = s.generals[1]
        const B = s.generals[2]
        const acted = aiAct(s, warm)
        const trace: any = aiState.lastRespondTrace
        const log = s.log.map((l: any) => l.text).join(' | ')
        check('考题5：C 对 1 血无【杀】的 B 使用【决斗】时，A 在无懈窗口选择【无懈可击】保队友',
            acted && trace?.pendingType === 'negate' && trace?.chosen === 'negate:play'
            && log.includes('【无懈可击】') && log.includes('【决斗】') && log.includes('马超'),
            { acted, chosen: trace?.chosen, log })
        check('考题5：无懈后 B 保持 1 血存活，A 保留【桃】【闪】【杀】且未进入濒死/耗桃',
            B.alive && B.hp === 1
            && !log.includes('【桃】') && !log.includes('濒死')
            && A.hand.some((c: any) => c.name === BasicCardName.PEACH)
            && A.hand.some((c: any) => c.name === BasicCardName.DODGE)
            && A.hand.some((c: any) => c.name === BasicCardName.ATTACK)
            && !A.hand.some((c: any) => c.name === TrickCardName.NEGATE),
            { log, aHand: A.hand.map((c: any) => c.name), bAlive: B.alive, bHp: B.hp })
    }
}

// ─────────────────────────────────────────────────────────────
// 出牌考题 5.1（欢乐成双白板）：座次同考题1，A3 B1 C2 D2；
//   A【无懈可击 桃 诸葛连弩 杀 杀 杀】，B 已知无【杀】，D 明牌【乐不思蜀】。
//   D 对 B 使用【决斗】，B 无杀将濒死。期望：不无懈【决斗】（有桃可救 B），
//   把无懈留给大概率乐前置位 A（A 跳过出牌且手牌超上限大量弃牌）的【乐不思蜀】。
// ─────────────────────────────────────────────────────────────
{
    const buildK51 = (prefix: string) => {
        const s = createPairMatch(Faction.COOL, 4711, false, false, undefined, undefined, true, 'classic2013')
        ;['zhangfei', 'guanyu', 'machao', 'xiahouyuan'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题5.1 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) => {
            const def = getGeneralById(g.generalId)!
            const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
            inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            return inst
        })
        const hps = [2, 3, 1, 2]
        const le = card(`${prefix}-d-le`, TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6, CardCategory.TRICK)
        const hands: any[][] = [
            [le],
            [
                card(`${prefix}-a-negate`, TrickCardName.NEGATE, CardSuit.SPADE, 11, CardCategory.TRICK),
                card(`${prefix}-a-peach`, BasicCardName.PEACH, CardSuit.HEART, 3),
                card(`${prefix}-a-crossbow`, EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 }),
                card(`${prefix}-a-slash1`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
                card(`${prefix}-a-slash2`, BasicCardName.ATTACK, CardSuit.SPADE, 8),
                card(`${prefix}-a-slash3`, BasicCardName.ATTACK, CardSuit.CLUB, 9),
            ],
            [card(`${prefix}-b-steal`, TrickCardName.STEAL, CardSuit.SPADE, 4, CardCategory.TRICK)],
            [card(`${prefix}-c-dodge`, BasicCardName.DODGE, CardSuit.HEART, 2)],
        ]
        s.generals.forEach((g: any, i: number) => {
            g.hand = hands[i]
            g.hp = hps[i]
            g.maxHp = 4
            g.hasActed = false
        })
        rememberCards(s, 0, [le], '明牌')
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 0
        s.activePlayerFaction = Faction.COOL
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = {
            trickCardName: TrickCardName.DUEL,
            trickUserIndex: 0,
            trickTargetIndex: 2,
            trickTargetName: '马超',
            isCurrentlyNegated: false,
            hasFollowUpResponse: true,
            passedPlayerIds: [],
            startedAt: Date.now(),
            anyoneHasNegate: true,
            trickCardId: `${prefix}-d-duel`,
            negateCount: 0,
            deferredEffect: { type: 'duel', userIndex: 0, targetIndex: 2, triggerJizhi: false, extra: { duelCardId: `${prefix}-d-duel` } },
        } as any
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        return { s, warm: s.factionPlayerIds[Faction.WARM] }
    }
    {
        const { s, warm } = buildK51('k51')
        const cool = s.factionPlayerIds[Faction.COOL]
        const A = s.generals[1]
        const B = s.generals[2]
        const acted = aiAct(s, warm)
        const trace: any = aiState.lastRespondTrace
        const log = s.log.map((l: any) => l.text).join(' | ')
        check('考题5.1：D 明牌【乐不思蜀】且 A 有【桃】，对 B 的致死【决斗】保留【无懈可击】不无懈',
            acted && trace?.pendingType === 'negate' && trace?.chosen === 'negate:pass'
            && trace?.meta?.reservedForOverindulgence === true
            && trace?.meta?.negateRawValue >= NEGATE_THRESHOLD && trace?.meta?.negateValue === 0
            && !log.includes('【无懈可击】')
            && A.hand.length === 6 && B.alive && B.hp === 1,
            { acted, chosen: trace?.chosen, meta: trace?.meta, log, aHand: A.hand.map((c: any) => c.name) })
        for (let step = 0; step < 10 && (s.pendingResponseQueue.length > 0 || s.negateWindow); step++) {
            const targetIdx = s.pendingResponseQueue[0]?.targetGeneralIndex
            aiAct(s, targetIdx === 0 || targetIdx === 3 ? cool : warm)
        }
        const finalLog = s.log.map((l: any) => l.text).join(' | ')
        check('考题5.1：放行【决斗】后 B 濒死由 A 用【桃】救回 1 血，【无懈可击】仍保留给【乐不思蜀】',
            B.alive && B.hp === 1
            && finalLog.includes('【关羽】使用【桃】')
            && A.hand.some((c: any) => c.name === TrickCardName.NEGATE)
            && !A.hand.some((c: any) => c.name === BasicCardName.PEACH)
            && A.hand.some((c: any) => c.name === EquipmentCardName.CROSSBOW)
            && A.hand.filter((c: any) => c.name === BasicCardName.ATTACK).length === 3,
            { log: finalLog, aHand: A.hand.map((c: any) => c.name), bAlive: B.alive, bHp: B.hp })
    }
    {
        const { s, warm } = buildK51('k51front')
        s.generals[1].hp = 1
        s.generals[2].hp = 3
        s.negateWindow = {
            trickCardName: TrickCardName.FIRE_ATTACK,
            trickUserIndex: 0,
            trickTargetIndex: 1,
            trickTargetName: '关羽',
            isCurrentlyNegated: false,
            hasFollowUpResponse: true,
            passedPlayerIds: [],
            startedAt: Date.now(),
            anyoneHasNegate: true,
            trickCardId: 'k51front-d-fire',
            negateCount: 0,
        } as any
        const A = s.generals[1]
        const acted = aiAct(s, warm)
        const trace: any = aiState.lastRespondTrace
        const log = s.log.map((l: any) => l.text).join(' | ')
        check('考题5.1 补充：前置位 A 自己被致死【火攻】指定时，仍保留【无懈可击】用【桃】救 A 挡后续【乐不思蜀】',
            acted && trace?.pendingType === 'negate' && trace?.chosen === 'negate:pass'
            && trace?.meta?.reservedForOverindulgence === true
            && trace?.meta?.targetIndex === 1 && trace?.meta?.trickUser === 0
            && !log.includes('【无懈可击】')
            && A.hand.some((c: any) => c.name === TrickCardName.NEGATE)
            && A.hand.some((c: any) => c.name === BasicCardName.PEACH),
            { acted, chosen: trace?.chosen, meta: trace?.meta, log, aHand: A.hand.map((c: any) => c.name) })
    }
}

// ─────────────────────────────────────────────────────────────
// 出牌考题 6（欢乐成双白板）：拆顺防具再杀
//   题面 A 到 C 距离 1：座次 C(0) A(1) B(2) D(3)；A4【过河拆桥 顺手牵羊 杀 闪】，
//   B3 空手，C2 装备【八卦阵】且手牌已知【闪】，D4 装备【+1 马】。
//   期望：先用【顺手牵羊】顺走 C 的【八卦阵】，再【过河拆桥】拆 C 手牌【闪】，再【杀】C。
// ─────────────────────────────────────────────────────────────
{
    const buildK6 = (prefix: string) => {
        const s = createPairMatch(Faction.COOL, 4711, false, false, undefined, undefined, true, 'classic2013')
        ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题6 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) => {
            const def = getGeneralById(g.generalId)!
            const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
            inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            return inst
        })
        const [C, A, B, D] = s.generals
        for (const g of s.generals) { g.hand = []; g.hp = 4; g.maxHp = 4 }
        A.hp = 4
        B.hp = 3
        C.hp = 2
        D.hp = 4
        const cDodge = card(`${prefix}-c-dodge`, BasicCardName.DODGE, CardSuit.HEART, 2)
        A.hand = [
            card(`${prefix}-a-dismantle`, TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK),
            card(`${prefix}-a-steal`, TrickCardName.STEAL, CardSuit.SPADE, 4, CardCategory.TRICK),
            card(`${prefix}-a-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        ]
        C.hand = [cDodge]
        C.equip.armor = card(`${prefix}-c-armor`, EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT)
        D.equip.plus_horse = card(`${prefix}-d-horse`, EquipmentCardName.PLUS_HORSE, CardSuit.HEART, 5, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE })
        rememberCards(s, 0, [cDodge], '已知')
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 1
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        return { s, C, A, B, D, warm, cool, textFrom }
    }
    {
        const { s, C, A, D, warm, cool, textFrom } = buildK6('k6')
        let at = s.log.length
        aiAct(s, warm)
        const first = textFrom(at)
        check('考题6：第一张锦囊先用【顺手牵羊】而非【过河拆桥】或【杀】',
            first.includes('【顺手牵羊】') && !first.includes('【过河拆桥】') && !first.includes('【杀】'),
            first)
        aiAct(s, warm) // 无懈询问：无懈可击 → 放行
        at = s.log.length
        aiAct(s, warm) // 顺手牵羊选牌：拿走装备区【八卦阵】
        const stealResolved = textFrom(at)
        check('考题6：顺手牵羊拿走的是 C 装备区的【八卦阵】（不是手牌【闪】）',
            stealResolved.includes('拿了装备') && stealResolved.includes('【八卦阵】')
            && !C.equip.armor
            && A.hand.some((c: any) => c.name === EquipmentCardName.EIGHT_TRIGRAMS),
            { stealResolved, cArmor: C.equip.armor?.name ?? '无', aHand: A.hand.map((c: any) => c.name) })
        at = s.log.length
        aiAct(s, warm) // 过河拆桥 C
        aiAct(s, warm) // 无懈询问：放行
        aiAct(s, warm) // 过河拆桥选牌：弃 C 手牌【闪】
        const dismantleResolved = textFrom(at)
        check('考题6：第二张锦囊【过河拆桥】拆掉 C 的手牌【闪】，C 空手',
            dismantleResolved.includes('【过河拆桥】') && dismantleResolved.includes('手牌')
            && dismantleResolved.includes('【闪】') && C.hand.length === 0,
            { dismantleResolved, cHand: C.hand.map((c: any) => c.name) })
        at = s.log.length
        aiAct(s, warm) // 对 C 使用【杀】
        const slashLog = textFrom(at)
        check('考题6：拆顺之后对 C 使用【杀】集火（不打 D、不顺拆 D 的 +1 马）',
            slashLog.includes('【杀】') && slashLog.includes('【夏侯渊】')
            && !slashLog.includes('【张飞】')
            && D.equip.plus_horse?.name === EquipmentCardName.PLUS_HORSE,
            { slashLog, dHorse: D.equip.plus_horse?.name ?? '无' })
        for (let step = 0; step < 6 && s.pendingResponseQueue.length > 0; step++) aiAct(s, cool)
        check('考题6：C 无手牌无八卦阵，【杀】命中掉到 1 血',
            C.alive && C.hp === 1,
            { cHp: C.hp, cAlive: C.alive, queue: s.pendingResponseQueue.map((p: any) => p.type) })
    }
    // 考题6 变体：敌人无装备、2 张手牌含【无懈可击】。先拆再顺弱支配先顺再拆：
    // 先拆若命中无懈（或敌方无懈拆），顺手能把剩下那张拿走；先顺会被无懈再被拆，
    // 敌人同样空手但我方少拿一张。
    {
        const buildK6V = (prefix: string) => {
            const s = createPairMatch(Faction.COOL, 4711, false, false, undefined, undefined, true, 'classic2013')
            ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
                const res = pairPointPick(s, seat, id)
                if ('error' in res) throw new Error(`考题6变体 点将失败：${res.error}`)
            })
            s.generals = s.generals.map((g, i) => {
                const def = getGeneralById(g.generalId)!
                const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
                inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
                return inst
            })
            const [C, A, B, D] = s.generals
            for (const g of s.generals) { g.hand = []; g.hp = 4; g.maxHp = 4 }
            A.hp = 4
            B.hp = 3
            C.hp = 2
            D.hp = 4
            const cNegate = card(`${prefix}-c-negate`, TrickCardName.NEGATE, CardSuit.SPADE, 11, CardCategory.TRICK)
            const cDodge = card(`${prefix}-c-dodge`, BasicCardName.DODGE, CardSuit.HEART, 2)
            A.hand = [
                card(`${prefix}-a-dismantle`, TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK),
                card(`${prefix}-a-steal`, TrickCardName.STEAL, CardSuit.SPADE, 4, CardCategory.TRICK),
                card(`${prefix}-a-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
                card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 6),
            ]
            C.hand = [cNegate, cDodge]
            rememberCards(s, 0, [cNegate, cDodge], '已知')
            s.log = []
            s.phase = GamePhase.PLAYING
            s.turnPhase = TurnPhase.ACTION
            s.activeGeneralIndex = 1
            s.activePlayerFaction = Faction.WARM
            s.attackUsedThisTurn = 0
            s.pendingResponseQueue = []
            s.negateWindow = undefined
            s.deck = Array.from({ length: 20 }, (_, i) =>
                card(`${prefix}-deck${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
            const warm = s.factionPlayerIds[Faction.WARM]
            const cool = s.factionPlayerIds[Faction.COOL]
            return { s, A, C, warm, cool, textFrom: (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ') }
        }
        {
            const { s, A, C, warm, cool, textFrom } = buildK6V('k6v1')
            const opts = listPlayOptions(s, warm) as any[]
            const dis = opts.find((o) => o.key === 'dismantle')
            const st = opts.find((o) => o.key === 'steal')
            check('考题6变体：敌人无装备、2 手牌含【无懈可击】时，【过河拆桥】评分高于【顺手牵羊】（先拆后顺）',
                !!dis && !!st && dis.score > st.score && opts[0]?.key === 'dismantle',
                { opts: opts.map((o) => ({ key: o.key, score: o.score })) })
            let at = s.log.length
            aiAct(s, warm)
            const firstLog = textFrom(at)
            check('考题6变体：首张锦囊仍用【过河拆桥】拆 C 手牌，不先用【顺手牵羊】',
                firstLog.includes('【过河拆桥】') && firstLog.includes('【夏侯渊】') && !firstLog.includes('【顺手牵羊】'),
                firstLog)
            // 分支 A：敌方用【无懈可击】抵消拆；接下来顺手拿走剩下的一张手牌，敌方空手且我方多一张
            const negCard = C.hand.find((c: any) => c.name === TrickCardName.NEGATE)!
            const negRes = handleNegateRespond(s, cool, { cardId: negCard.id, generalIndex: 0 })
            handleNegateRespond(s, warm, { generalIndex: 1 })
            check('考题6变体：C 用【无懈可击】抵消【过河拆桥】',
                !negRes || !('error' in negRes),
                { negRes, negWindow: !!s.negateWindow })
            at = s.log.length
            aiAct(s, warm)
            const secondLog = textFrom(at)
            check('考题6变体：拆被无懈后，第二张锦囊改出【顺手牵羊】顺走剩下手牌',
                secondLog.includes('【顺手牵羊】') && secondLog.includes('【夏侯渊】'),
                secondLog)
            for (let step = 0; step < 8 && (s.negateWindow || s.pendingResponseQueue.length > 0); step++) aiAct(s, warm)
            const fullLog = s.log.map((l: any) => l.text).join(' | ')
            check('考题6变体：先拆后顺结束 C 空手，且我方拿走剩余【闪】（手牌多一张，两张【闪】在手）',
                C.hand.length === 0 && A.hand.length === 3
                && A.hand.filter((c: any) => c.name === BasicCardName.DODGE).length === 2
                && fullLog.includes('从【夏侯渊】处拿了一张手牌'),
                { cHand: C.hand.length, aHand: A.hand.map((c: any) => c.name), fullLog })
        }
        {
            const { s, A, C, warm, cool, textFrom } = buildK6V('k6v2')
            const prevSeed = getRandomSeed()
            const prevCursor = getRandomCursor()
            aiAct(s, warm)
            handleNegateRespond(s, warm, { generalIndex: 1 })
            handleNegateRespond(s, cool, { generalIndex: 0 })
            // 固定随机序列第 1 个 randomInt(2) 命中索引 0（C.hand[0] 是【无懈可击】）
            setRandomSeed(7)
            const at = s.log.length
            aiAct(s, warm)
            const pickLog = textFrom(at)
            setRandomSeed(prevSeed)
            setRandomCursor(prevCursor)
            check('考题6变体：先拆有几率拆到【无懈可击】，C 剩下【闪】',
                pickLog.includes('弃了【夏侯渊】的手牌') && pickLog.includes('【无懈可击】')
                && C.hand.length === 1 && C.hand[0].name === BasicCardName.DODGE,
                { pickLog, cHand: C.hand.map((c: any) => c.name) })
            aiAct(s, warm)
            for (let step = 0; step < 8 && (s.negateWindow || s.pendingResponseQueue.length > 0); step++) aiAct(s, warm)
            const fullLog = s.log.map((l: any) => l.text).join(' | ')
            check('考题6变体：拆到无懈后【顺手牵羊】无阻顺走剩余【闪】，敌方空手且我方多一张',
                C.hand.length === 0 && A.hand.length === 3
                && A.hand.filter((c: any) => c.name === BasicCardName.DODGE).length === 2
                && fullLog.includes('【顺手牵羊】从【夏侯渊】处拿了一张手牌'),
                { cHand: C.hand.length, aHand: A.hand.map((c: any) => c.name), fullLog })
        }
    }
}

// ─────────────────────────────────────────────────────────────
// 考题6变体（无懈陷阱）：敌方用【顺手牵羊】顺己方【无懈可击+桃】。
//   目标自己的无懈一打，目标只剩【桃】；敌方明有【无懈可击】反制后必然顺走桃。
//   放行则敌方只能随机拿 1 张，桃被拿走的概率只有 1/2（一般 n 张为 1/n）。
// ─────────────────────────────────────────────────────────────
{
    const buildQ7 = (prefix: string, mode: 'target-known' | 'teammate-known') => {
        const s = createPairMatch(Faction.COOL, 4711, false, false, undefined, undefined, true, 'classic2013')
        ;['zhangfei', 'guanyu', 'machao', 'xiahouyuan'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题6无懈陷阱 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) => {
            const def = getGeneralById(g.generalId)!
            const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
            inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            return inst
        })
        const [D, A, B, C] = s.generals // 0=D 敌 1=A 暖(目标) 2=B 暖 3=C 敌
        for (const g of s.generals) { g.hand = []; g.hp = 4; g.maxHp = 4; g.hasActed = true }
        D.hasActed = false
        const steal = card(`${prefix}-d-steal`, TrickCardName.STEAL, CardSuit.SPADE, 4, CardCategory.TRICK)
        const dNegate = card(`${prefix}-d-negate`, TrickCardName.NEGATE, CardSuit.SPADE, 11, CardCategory.TRICK)
        const aNegate = card(`${prefix}-a-negate`, TrickCardName.NEGATE, CardSuit.CLUB, 12, CardCategory.TRICK)
        const aPeach = card(`${prefix}-a-peach`, BasicCardName.PEACH, CardSuit.HEART, 3)
        const aDodge = card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 7)
        const bNegate = card(`${prefix}-b-negate`, TrickCardName.NEGATE, CardSuit.CLUB, 13, CardCategory.TRICK)
        D.hand = [dNegate]
        if (mode === 'target-known') {
            A.hand = [aNegate, aPeach]
            B.hand = [card(`${prefix}-b-dodge`, BasicCardName.DODGE, CardSuit.HEART, 2)]
        } else {
            A.hand = [aPeach, aDodge]
            B.hand = [bNegate]
        }
        C.hand = [card(`${prefix}-c-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 8)]
        // 敌方剩下的那张手牌是已经亮出/记住的【无懈可击】
        rememberCards(s, 0, [dNegate, steal], '已知')
        s.discard = [steal]
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 0
        s.activePlayerFaction = Faction.COOL
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = {
            trickCardName: TrickCardName.STEAL,
            trickUserIndex: 0,
            trickTargetIndex: 1,
            trickTargetName: '关羽',
            isCurrentlyNegated: false,
            hasFollowUpResponse: false,
            passedPlayerIds: [],
            startedAt: Date.now(),
            anyoneHasNegate: true,
            trickCardId: steal.id,
            negateCount: 0,
            deferredEffect: { type: 'steal', userIndex: 0, targetIndex: 1, triggerJizhi: false },
        } as any
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        return { s, D, A, B, warm, cool, textFrom: (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ') }
    }
    {
        const { s, D, A, warm, cool, textFrom } = buildQ7('q7k', 'target-known')
        const acted = aiAct(s, warm)
        const trace: any = aiState.lastRespondTrace
        const log = textFrom(0)
        check('考题6无懈陷阱：目标自己的【无懈+桃】且敌方明有无懈时，不打出会留单张【桃】被反制，选择放行',
            acted && trace?.chosen === 'negate:pass'
            && trace?.meta?.avoidCounterNegateOnPeach === true
            && trace?.meta?.counterNegatePeachChance === 1
            && trace?.meta?.owner === 1
            && !log.includes('【无懈可击】')
            && A.hand.length === 2
            && A.hand.some((c: any) => c.name === TrickCardName.NEGATE)
            && A.hand.some((c: any) => c.name === BasicCardName.PEACH)
            && D.hand.some((c: any) => c.name === TrickCardName.NEGATE)
            && s.negateWindow?.isCurrentlyNegated === false,
            { acted, chosen: trace?.chosen, meta: trace?.meta, log, aHand: A.hand.map((c: any) => c.name) })
        aiAct(s, cool) // 敌方锦囊的使用者不反制自己的顺手牵羊，窗口结算
        aiAct(s, cool) // 敌方从目标 2 张手牌里随机拿 1 张
        const fullLog = s.log.map((l: any) => l.text).join(' | ')
        check('考题6无懈陷阱：放行后不会出现反无懈，顺手只随机拿走 1 张，目标不会清空手牌',
            A.hand.length === 1 && D.hand.length === 2
            && fullLog.includes('【顺手牵羊】从【关羽】处拿了一张手牌')
            && !fullLog.includes('反制无懈'),
            { aHand: A.hand.map((c: any) => c.name), dHand: D.hand.map((c: any) => c.name), fullLog })
    }
    {
        const { s, warm, textFrom } = buildQ7('q7b', 'teammate-known')
        const acted = aiAct(s, warm)
        const trace: any = aiState.lastRespondTrace
        const log = textFrom(0)
        check('考题6无懈陷阱：无懈在队友手里（目标手牌不会因出无懈减少）时不误套放行规则',
            acted && trace?.chosen === 'negate:play'
            && trace?.meta?.avoidCounterNegateOnPeach === false
            && trace?.meta?.owner === 2
            && /打出[^\n]*【无懈可击】/.test(log),
            { acted, chosen: trace?.chosen, meta: trace?.meta, log })
    }
}

// ─────────────────────────────────────────────────────────────
// 考题7 欢乐成双（白板）：武器替换与防具克制
//   A 已装备【诸葛连弩】，手牌【青釭剑、黑杀、黑杀、闪】；C 距离 1，装备【仁王盾】。
//   黑杀会被仁王盾抵消（仁王盾不挡青釭剑）：必须先换【青釭剑】再黑杀 C，
//   不能保留诸葛连弩连打黑杀，也不能先打黑杀再换武器。
//   座次：0=C(敌) 1=A(我/暖) 2=B(队友/暖) 3=D(敌)，使 C 距离 1、D 距离 2。
// ─────────────────────────────────────────────────────────────
{
    const buildExam7 = (prefix: string) => {
        const s = createPairMatch(Faction.COOL, 4711, false, false, undefined, undefined, true, 'classic2013')
        ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题7 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) => {
            const def = getGeneralById(g.generalId)!
            const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
            inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            return inst
        })
        const [C, A, B, D] = s.generals
        for (const g of s.generals) { g.hand = []; g.maxHp = 4; g.hasActed = false }
        A.hp = 4
        B.hp = 3
        C.hp = 2
        D.hp = 4
        A.equip.weapon = card(`${prefix}-a-crossbow`, EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
        C.equip.armor = card(`${prefix}-c-nioh`, EquipmentCardName.NIOH_SHIELD, CardSuit.CLUB, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
        A.hand = [
            card(`${prefix}-a-qinggang`, EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 }),
            card(`${prefix}-a-slash1`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card(`${prefix}-a-slash2`, BasicCardName.ATTACK, CardSuit.CLUB, 8),
            card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        ]
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 1
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        return { s, A, C, warm, cool, textFrom: (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ') }
    }
    const { s, A, C, warm, cool, textFrom } = buildExam7('exam7')
    const options = listPlayOptions(s, warm)
    check('考题7：诸葛连弩在场时黑杀对仁王盾无效，不提供杀候选，首选替换武器',
        options.every((o: any) => o.key !== 'slash')
        && options.some((o: any) => o.key === 'equip_weapon'),
        options.map((o: any) => `${o.key}(${Math.round(o.score)})`).join(' | '))
    let at = s.log.length
    aiAct(s, warm)
    const equipLog = textFrom(at)
    check('考题7：先用【青釭剑】替换【诸葛连弩】，不先打黑杀',
        A.equip.weapon?.name === EquipmentCardName.QINGGANG_SWORD
        && s.discard.some((c: any) => c.name === EquipmentCardName.CROSSBOW)
        && !equipLog.includes('【杀】')
        && C.hp === 2,
        { weapon: A.equip.weapon?.name, discard: s.discard.map((c: any) => c.name), equipLog })
    at = s.log.length
    aiAct(s, warm)
    const slashLog = textFrom(at)
    aiAct(s, cool)
    const hitLog = textFrom(at)
    check('考题7：换上青釭剑后用黑色【杀】杀 C，无视仁王盾造成伤害',
        slashLog.includes('对【夏侯渊】使用了♠7【杀】')
        && hitLog.includes('【夏侯渊】受到 1 点伤害')
        && !s.log.some((l: any) => l.text.includes('仁王盾抵消'))
        && C.hp === 1
        && A.hand.filter((c: any) => c.name === BasicCardName.ATTACK).length === 1,
        { slashLog, hitLog, cHp: C.hp, aHand: A.hand.map((c: any) => c.name) })
}

// ─────────────────────────────────────────────────────────────
// 考题8 统率三军（白板）：保护主帅，拆威胁武器
//   A 手牌【桃、闪、杀、过河拆桥】；B 主帅 1 血无闪；E 装备【诸葛连弩】【-1马】且够得到 B；
//   D 装备【仁王盾】，A/C 到 D 距离 2 杀不到；A 到 F 距离 1。
//   正确：先拆 E 的【诸葛连弩】消除对 B 的连续杀威胁，再杀 F；保留【桃】【闪】，不拆 D 的仁王盾。
//   座次（真实 3v3 排位）：0=F 1=D 2=E 3=C 4=B 5=A。
// ─────────────────────────────────────────────────────────────
{
    const buildExam8 = (prefix: string, dHand = 0) => {
        const s = createLocalMatch(Faction.WARM, 4711, true)
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.deck = Array.from({ length: 30 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        const ids = ['zhangfei', 'guanyu', 'machao', 'xiahouyuan', 'zhenji', 'sunquan']
        const factions = [Faction.COOL, Faction.COOL, Faction.COOL, Faction.WARM, Faction.WARM, Faction.WARM]
        const roles = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B, SeatRole.FLANK_B, SeatRole.COMMANDER, SeatRole.FLANK_A]
        s.generals = ids.map((id, i) => {
            const def = getGeneralById(id)!
            const g = createGeneralInstance(def, s.factionPlayerIds[factions[i]], factions[i], roles[i])
            g.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            g.hand = []
            g.hp = 4
            g.maxHp = 4
            g.hasActed = false
            return g
        })
        const [F, D, E, C, B, A] = s.generals
        F.hp = 3
        D.hp = 4
        E.hp = 4
        C.hp = 3
        B.hp = 1
        A.hp = 3
        D.equip.armor = card(`${prefix}-d-nioh`, EquipmentCardName.NIOH_SHIELD, CardSuit.CLUB, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
        E.equip.weapon = card(`${prefix}-e-crossbow`, EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
        E.equip.minus_horse = card(`${prefix}-e-minus`, EquipmentCardName.MINUS_HORSE, CardSuit.SPADE, 5,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.MINUS_HORSE })
        A.hand = [
            card(`${prefix}-a-peach`, BasicCardName.PEACH, CardSuit.HEART, 3),
            card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 6),
            card(`${prefix}-a-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card(`${prefix}-a-dismantle`, TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK),
        ]
        for (let i = 0; i < dHand; i++) {
            D.hand.push(card(`${prefix}-d-h${i}`, BasicCardName.DODGE, CardSuit.HEART, i + 2))
        }
        s.log = []
        s.activeGeneralIndex = 5
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        return { s, A, B, C, D, E, F, warm, cool, textFrom }
    }
    {
        const { s, A, B, C, D, E, F, warm, cool, textFrom } = buildExam8('exam8')
        check('考题8：座次满足 A/C 到 D 距离 2、A 到 F 距离 1，E 的-1马使其诸葛连弩够得到 B',
            getSeatDistance(A, D, s.generals) === 2
            && getSeatDistance(C, D, s.generals) === 2
            && getSeatDistance(A, F, s.generals) === 1
            && getAttackRange(E, B, s.generals).inRange
            && !getAttackRange(A, D, s.generals).inRange,
            { aD: getSeatDistance(A, D, s.generals), aF: getSeatDistance(A, F, s.generals), eB: getAttackRange(E, B, s.generals).inRange })
        aiAct(s, warm)
        for (let i = 0; i < 4 && !textFrom(0).includes('弃了'); i++) aiAct(s, warm)
        const disarmLog = textFrom(0)
        check('考题8：先对 E 使用【过河拆桥】拆掉【诸葛连弩】，不拆 D 的【仁王盾】',
            disarmLog.includes('对【马超】使用♠3【过河拆桥】')
            && disarmLog.includes('弃了【马超】的装备♣A【诸葛连弩】')
            && !E.equip.weapon
            && !!E.equip.minus_horse
            && D.equip.armor?.name === EquipmentCardName.NIOH_SHIELD,
            { disarmLog, dArmor: D.equip.armor?.name, eWeapon: E.equip.weapon?.name, eMinus: !!E.equip.minus_horse })
        let at = s.log.length
        aiAct(s, warm)
        const slashLog = textFrom(at)
        aiAct(s, cool)
        aiAct(s, warm)
        const endLog = textFrom(at)
        check('考题8：拆掉诸葛连弩后用【杀】压距离 1 的 F，保留【桃】【闪】不吃桃',
            slashLog.includes('对【张飞】使用了♠7【杀】')
            && endLog.includes('【张飞】受到 1 点伤害')
            && !endLog.includes('对【关羽】使用') && !endLog.includes('【仁王盾】')
            && F.hp === 2
            && B.hp === 1
            && A.hp === 3
            && A.hand.length === 2
            && A.hand.some((c: any) => c.name === BasicCardName.PEACH)
            && A.hand.some((c: any) => c.name === BasicCardName.DODGE)
            && D.equip.armor?.name === EquipmentCardName.NIOH_SHIELD,
            { slashLog, endLog, fHp: F.hp, aHand: A.hand.map((c: any) => c.name), dArmor: D.equip.armor?.name })
    }
    {
        const { s, D, E, warm, textFrom } = buildExam8('exam8b', 2)
        aiAct(s, warm)
        for (let i = 0; i < 4 && !textFrom(0).includes('弃了'); i++) aiAct(s, warm)
        const log = textFrom(0)
        check('考题8变体：D 有 2 张手牌时仍优先拆 E 的【诸葛连弩】，不因集火 D 去拆【仁王盾】',
            log.includes('对【马超】使用♠3【过河拆桥】')
            && log.includes('弃了【马超】的装备♣A【诸葛连弩】')
            && !E.equip.weapon
            && D.equip.armor?.name === EquipmentCardName.NIOH_SHIELD
            && D.hand.length === 2,
            { log, dArmor: D.equip.armor?.name, eWeapon: E.equip.weapon?.name, dHand: D.hand.length })
    }
}

// ─────────────────────────────────────────────────────────────
// 考题9 欢乐成双（白板）：藤甲、火杀与铁索传导
//   A 手牌【铁索连环、火杀、雷杀、闪】；B 装【藤甲】且未横置；C、D 已横置且手里有【闪】。
//   正确：先对 B 用【铁索连环】把 B 连进连环，再对 B 用【火杀】（无火杀时用【雷杀】）；
//   藤甲令火伤 +1，属性伤害按座次顺序传导给 C、D，C/D 的【闪】挡不住传导伤害。
//   座次：0=C(敌) 1=A(我/暖) 2=B(队友/暖) 3=D(敌)。
// ─────────────────────────────────────────────────────────────
{
    const buildExam9 = (prefix: string, opts: { thunderOnly?: boolean; bDodge?: boolean } = {}) => {
        const s = createPairMatch(Faction.COOL, 4711, false, false, undefined, undefined, true, 'classic2013')
        ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题9 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) => {
            const def = getGeneralById(g.generalId)!
            const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
            inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            return inst
        })
        const [C, A, B, D] = s.generals
        for (const g of s.generals) {
            g.hand = []
            g.maxHp = 4
            g.hp = 4
            g.hasActed = false
            g.chained = g === C || g === D
        }
        A.hp = 4
        B.hp = 3
        C.hp = 3
        D.hp = 2
        B.equip.armor = card(`${prefix}-b-vine`, EquipmentCardName.VINE, CardSuit.CLUB, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
        C.hand = [card(`${prefix}-c-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 4)]
        A.hand = [
            card(`${prefix}-a-chain`, TrickCardName.IRON_CHAIN, CardSuit.SPADE, 10, CardCategory.TRICK),
            ...(opts.thunderOnly ? [] : [card(`${prefix}-a-fire`, BasicCardName.FIRE_SLASH, CardSuit.HEART, 4)]),
            card(`${prefix}-a-thunder`, BasicCardName.THUNDER_SLASH, CardSuit.SPADE, 8),
            card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        ]
        B.hand = opts.bDodge
            ? [card(`${prefix}-b-dodge`, BasicCardName.DODGE, CardSuit.HEART, 2)]
            : []
        D.hand = [card(`${prefix}-d-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 5)]
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 1
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        const stepOnce = () => aiAct(s, warm) || aiAct(s, cool)
        const chainTeammate = () => {
            const from = s.log.length
            for (let i = 0; i < 4 && !B.chained; i++) stepOnce()
            return textFrom(from)
        }
        return { s, A, B, C, D, warm, cool, textFrom, stepOnce, chainTeammate }
    }
    {
        const { s, A, B, C, D, warm, textFrom, stepOnce, chainTeammate } = buildExam9('exam9')
        const options = listPlayOptions(s, warm)
        check('考题9：座次/装备/连环满足 B 装藤甲未横置、C/D 已横置有闪，A 能杀到 B',
            getAttackRange(A, B, s.generals).inRange
            && B.equip.armor?.name === EquipmentCardName.VINE
            && !B.chained && C.chained && D.chained
            && A.hand.some((c: any) => c.name === TrickCardName.IRON_CHAIN)
            && A.hand.some((c: any) => c.name === BasicCardName.FIRE_SLASH)
            && C.hand.some((c: any) => c.name === BasicCardName.DODGE)
            && D.hand.some((c: any) => c.name === BasicCardName.DODGE),
            { options: options.map((o: any) => o.key).join(' | '), chained: [C.chained, B.chained, D.chained] })
        check('考题9：首选【铁索连环】横置队友 B，而不是重铸',
            options.some((o: any) => o.key === 'iron_chain')
            && !options.some((o: any) => o.key === 'iron_chain_recast'),
            options.map((o: any) => `${o.key}(${Math.round(o.score)})`).join(' | '))
        const chainLog = chainTeammate()
        check('考题9：铁索连环只指定队友 B，使其与 C/D 进入同一连环状态',
            chainLog.includes('使用♠10【铁索连环】：马超')
            && !chainLog.includes('铁索连环】：夏侯渊')
            && !chainLog.includes('铁索连环】：张飞')
            && !chainLog.includes('重铸')
            && B.chained && C.chained && D.chained
            && !A.hand.some((c: any) => c.name === TrickCardName.IRON_CHAIN),
            { chainLog, chained: [C.chained, B.chained, D.chained], aHand: A.hand.map((c: any) => c.name) })
        const at = s.log.length
        for (let i = 0; i < 10 && D.hp > 0; i++) {
            if (!stepOnce()) break
        }
        const slashLog = textFrom(at)
        check('考题9：对 B 用火杀触发藤甲+1，2 点火焰伤害按座次顺序传给 C、D，C/D 的闪挡不住',
            slashLog.includes('对【马超】使用了♥4【火杀】')
            && slashLog.includes('【马超】的【藤甲】被火焰引燃，伤害+1')
            && slashLog.includes('【马超】受到 2 点伤害，剩余 1/4')
            && slashLog.includes('【铁索连环】火焰伤害传导至【夏侯渊】')
            && slashLog.includes('【铁索连环】火焰伤害传导至【张飞】')
            && slashLog.indexOf('火焰伤害传导至【夏侯渊】') < slashLog.indexOf('火焰伤害传导至【张飞】')
            && slashLog.includes('【夏侯渊】受到 2 点伤害，剩余 1/4')
            && slashLog.includes('【张飞】进入濒死状态！')
            && !slashLog.includes('【夏侯渊】出了【闪】')
            && C.hand.some((c: any) => c.name === BasicCardName.DODGE)
            && B.hp === 1 && C.hp === 1 && D.hp === 0
            && A.hand.some((c: any) => c.name === BasicCardName.THUNDER_SLASH)
            && A.hand.some((c: any) => c.name === BasicCardName.DODGE),
            { slashLog, hp: [A.hp, B.hp, C.hp, D.hp], cHand: C.hand.map((c: any) => c.name), aHand: A.hand.map((c: any) => c.name) })
        for (let i = 0; i < 10 && D.alive; i++) {
            if (!stepOnce()) break
        }
        check('考题9：D 无桃可救阵亡，B/C 存活',
            !D.alive && B.alive && C.alive && B.hp === 1,
            { dAlive: D.alive, bHp: B.hp, cHp: C.hp, tail: textFrom(at) })
    }
    {
        const { s, A, B, C, D, warm, textFrom, stepOnce, chainTeammate } = buildExam9('exam9b', { thunderOnly: true })
        const options = listPlayOptions(s, warm)
        check('考题9变体：只有雷杀时仍先对 B 用【铁索连环】而不是重铸',
            options.some((o: any) => o.key === 'iron_chain')
            && !options.some((o: any) => o.key === 'iron_chain_recast'),
            options.map((o: any) => `${o.key}(${Math.round(o.score)})`).join(' | '))
        const chainLog = chainTeammate()
        const chainedBeforeHit = B.chained
        const at = s.log.length
        for (let i = 0; i < 10 && D.hp > 1; i++) {
            if (!stepOnce()) break
        }
        const slashLog = textFrom(at)
        check('考题9变体：对 B 用雷杀造成 1 点雷电伤害并传导给 C、D',
            chainLog.includes('使用♠10【铁索连环】：马超') && chainedBeforeHit
            && slashLog.includes('对【马超】使用了♠8【雷杀】')
            && slashLog.includes('【马超】受到 1 点伤害，剩余 2/4')
            && !slashLog.includes('【马超】的【藤甲】被火焰引燃')
            && slashLog.includes('【铁索连环】雷电伤害传导至【夏侯渊】')
            && slashLog.includes('【铁索连环】雷电伤害传导至【张飞】')
            && slashLog.includes('【夏侯渊】受到 1 点伤害，剩余 2/4')
            && slashLog.includes('【张飞】受到 1 点伤害，剩余 1/4')
            && B.hp === 2 && C.hp === 2 && D.hp === 1,
            { chainLog, slashLog, hp: [A.hp, B.hp, C.hp, D.hp] })
    }
    {
        const { s, A, B, C, D, textFrom, stepOnce, chainTeammate } = buildExam9('exam9c', { bDodge: true })
        const chainLog = chainTeammate()
        const chainedBeforeHit = B.chained
        const at = s.log.length
        for (let i = 0; i < 10 && D.hp > 0; i++) {
            if (!stepOnce()) break
        }
        const slashLog = textFrom(at)
        check('考题9变体：B 手里有【闪】时不闪队友的火杀，配合藤甲传导',
            chainLog.includes('使用♠10【铁索连环】：马超') && chainedBeforeHit
            && slashLog.includes('对【马超】使用了♥4【火杀】')
            && !slashLog.includes('【马超】出了【闪】')
            && B.hand.some((c: any) => c.name === BasicCardName.DODGE)
            && slashLog.includes('【马超】的【藤甲】被火焰引燃，伤害+1')
            && slashLog.includes('【铁索连环】火焰伤害传导至【夏侯渊】')
            && slashLog.includes('【铁索连环】火焰伤害传导至【张飞】')
            && B.hp === 1 && C.hp === 1 && D.hp === 0,
            { chainLog, slashLog, hp: [A.hp, B.hp, C.hp, D.hp], bHand: B.hand.map((c: any) => c.name) })
    }
}

// 考题10 欢乐成双（白板）：白银狮子的减伤与古锭刀的空城加伤
//   A 手牌【酒、杀、闪、桃】装【古锭刀】（范围2），C 2血装【白银狮子】无手牌，A 到 C 距离2。
//   正确：酒+古锭刀理论伤害 3 被白银狮子压成 1，不能击杀；AI 不喝酒，只用杀压 C 1 血。
//   座次：0=D(敌) 1=A(我/暖) 2=B(队友/暖) 3=C(敌)，A 与 C 相对距离2。
// ─────────────────────────────────────────────────────────────
{
    const buildExam10 = (prefix: string, opts: { cHp?: number; wineDrunk?: boolean } = {}) => {
        const s = createPairMatch(Faction.COOL, 4711, false, false, undefined, undefined, true, 'classic2013')
        ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题10 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) => {
            const def = getGeneralById(g.generalId)!
            const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
            inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            return inst
        })
        const [D, A, B, C] = s.generals
        const hps = [4, 4, 3, opts.cHp ?? 2]
        s.generals.forEach((g: any, i: number) => {
            g.hand = []
            g.hp = hps[i]
            g.maxHp = 4
            g.hasActed = false
            g.chained = false
        })
        A.equip.weapon = card(`${prefix}-a-guding`, EquipmentCardName.GUDING_BLADE, CardSuit.SPADE, 1,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
        C.equip.armor = card(`${prefix}-c-silver`, EquipmentCardName.SILVER_LION, CardSuit.CLUB, 1,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
        A.hand = opts.wineDrunk
            ? [
                card(`${prefix}-a-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 10),
                card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 6),
                card(`${prefix}-a-peach`, BasicCardName.PEACH, CardSuit.HEART, 5),
            ]
            : [
                card(`${prefix}-a-wine`, BasicCardName.WINE, CardSuit.SPADE, 9),
                card(`${prefix}-a-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 10),
                card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 6),
                card(`${prefix}-a-peach`, BasicCardName.PEACH, CardSuit.HEART, 5),
            ]
        if (opts.wineDrunk) A.wineDrunk = true
        B.hand = []
        C.hand = []
        D.hand = []
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 1
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        const stepOnce = () => aiAct(s, warm) || aiAct(s, cool)
        return { s, A, B, C, D, warm, cool, textFrom, stepOnce }
    }
    {
        const { s, A, C, warm, textFrom, stepOnce } = buildExam10('exam10')
        const range = getAttackRange(A, C, s.generals)
        const options = listPlayOptions(s, warm)
        const keys = options.map((o: any) => o.key)
        const lineWithWine = lethalLine(s, warm, 3, { wineReady: true, canSlash: true })
        check('考题10：A 到 C 距离2（古锭刀范围2）、C 装白银狮子无手牌 2 血',
            range.inRange && range.range === 2
            && A.equip.weapon?.name === EquipmentCardName.GUDING_BLADE
            && C.equip.armor?.name === EquipmentCardName.SILVER_LION
            && C.hand.length === 0 && C.hp === 2 && A.hp === 4,
            { range, aWeapon: A.equip.weapon?.name, cArmor: C.equip.armor?.name, cHp: C.hp })
        check('考题10：斩杀线把酒+古锭刀的 3 点理论伤害压成 1，不标记 C 可斩杀',
            !lineWithWine.lethal && lineWithWine.maxDamage === 1,
            { lethal: lineWithWine.lethal, maxDamage: lineWithWine.maxDamage, sources: lineWithWine.sources })
        check('考题10：不提供【酒】候选，只提供【杀】压 C（不把酒浪费在白银狮子身上）',
            keys.includes('slash') && !keys.includes('wine'),
            options.map((o: any) => `${o.key}(${Math.round(o.score)})`).join(' | '))
        const at = s.log.length
        for (let i = 0; i < 6 && C.hp === 2; i++) {
            if (!stepOnce()) break
        }
        const slashLog = textFrom(at)
        const aHandNames = A.hand.map((c: any) => c.name)
        check('考题10：对 C 用杀命中：古锭刀+1 被白银狮子截断为 1 点，C 2→1 不下场',
            slashLog.includes('对【张飞】使用了♠10【杀】')
            && !slashLog.includes('【酒】加成')
            && slashLog.includes('【古锭刀】加成！目标无手牌，杀伤害+1')
            && slashLog.includes('【白银狮子】防止多余的伤害（2 → 1）')
            && slashLog.includes('【张飞】受到 1 点伤害，剩余 1/4')
            && C.alive && C.hp === 1,
            { slashLog, cHp: C.hp, cAlive: C.alive })
        check('考题10：没用酒，保留【酒、闪、桃】',
            !slashLog.includes('使用了♠9【酒】')
            && A.wineDrunk !== true
            && aHandNames.includes(BasicCardName.WINE)
            && aHandNames.includes(BasicCardName.DODGE)
            && aHandNames.includes(BasicCardName.PEACH)
            && !aHandNames.includes(BasicCardName.ATTACK),
            { aHandNames, wineDrunk: A.wineDrunk, slashLog })
    }
    {
        const { s, A, C, warm, textFrom, stepOnce } = buildExam10('exam10b', { cHp: 1 })
        const options = listPlayOptions(s, warm)
        const keys = options.map((o: any) => o.key)
        const lineWithWine = lethalLine(s, warm, 3, { wineReady: true, canSlash: true })
        check('考题10变体：C 仅 1 血时仍不喝酒，斩杀线只按 1 点伤害成立',
            keys.includes('slash') && !keys.includes('wine')
            && lineWithWine.lethal && lineWithWine.maxDamage === 1,
            { keys, line: lineWithWine })
        const at = s.log.length
        for (let i = 0; i < 12 && C.alive; i++) {
            if (!stepOnce()) break
        }
        const slashLog = textFrom(at)
        check('考题10变体：直接杀命中 1 点收掉 1 血 C，不靠酒',
            slashLog.includes('对【张飞】使用了♠10【杀】')
            && !slashLog.includes('【酒】加成')
            && slashLog.includes('【白银狮子】防止多余的伤害（2 → 1）')
            && slashLog.includes('【张飞】受到 1 点伤害，剩余 0/4')
            && !C.alive
            && A.hand.some((c: any) => c.name === BasicCardName.WINE),
            { slashLog, cAlive: C.alive, aHand: A.hand.map((c: any) => c.name) })
    }
    {
        const { s, A, C, textFrom, stepOnce } = buildExam10('exam10c', { wineDrunk: true })
        const at = s.log.length
        for (let i = 0; i < 6 && C.hp === 2; i++) {
            if (!stepOnce()) break
        }
        const slashLog = textFrom(at)
        check('考题10引擎：酒+古锭刀理论 3 点伤害被白银狮子强制截断为 1（减伤不是防止伤害）',
            slashLog.includes('【酒】加成！杀伤害+1')
            && slashLog.includes('【古锭刀】加成！目标无手牌，杀伤害+1')
            && slashLog.includes('【白银狮子】防止多余的伤害（3 → 1）')
            && slashLog.includes('【张飞】受到 1 点伤害，剩余 1/4')
            && C.alive && C.hp === 1 && A.wineDrunk !== true,
            { slashLog, cHp: C.hp, cAlive: C.alive })
    }
}

// 考题11 欢乐成双（白板）：寒冰剑——拆牌还是造成伤害
//   座次 D(敌,1)-A(我,2)-B(队友,3)-C(敌,4)：0=D 1=A 2=B 3=C。
//   A 装寒冰剑【杀、闪、桃】，D 装诸葛连弩+4手牌且判定区有乐不思蜀；B 2血，C 3血。
//   正确：非斩杀时命中后发动寒冰剑弃 D 的诸葛连弩+一张手牌，不造成伤害、不碰判定区；
//   这一刀足以击杀时放弃寒冰剑改为造成伤害收掉目标。C 加+1马仅用于固定 A 只杀 D。
// ─────────────────────────────────────────────────────────────
{
    const buildExam11 = (prefix: string, opts: { dHp?: number; wineDrunk?: boolean } = {}) => {
        const s = createPairMatch(Faction.COOL, 4711, false, false, undefined, undefined, true, 'classic2013')
        ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题11 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) => {
            const def = getGeneralById(g.generalId)!
            const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
            inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            return inst
        })
        const [D, A, B, C] = s.generals
        const hps = [opts.dHp ?? 4, 4, 2, 3]
        s.generals.forEach((g: any, i: number) => {
            g.hand = []
            g.hp = hps[i]
            g.maxHp = 4
            g.hasActed = false
            g.chained = false
            g.judgeZone = []
        })
        A.equip.weapon = card(`${prefix}-a-ice`, EquipmentCardName.ICE_SWORD, CardSuit.SPADE, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
        A.hand = [
            card(`${prefix}-a-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 10),
            card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 6),
            card(`${prefix}-a-peach`, BasicCardName.PEACH, CardSuit.HEART, 5),
        ]
        if (opts.wineDrunk) A.wineDrunk = true
        D.equip.weapon = card(`${prefix}-d-crossbow`, EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
        D.hand = [0, 1, 2, 3].map((i) => card(`${prefix}-d-card${i}`, BasicCardName.ATTACK,
            i % 2 === 0 ? CardSuit.SPADE : CardSuit.CLUB, i + 2))
        D.judgeZone = [card(`${prefix}-d-le`, TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6, CardCategory.TRICK)]
        // C 加+1马：A 到 C 距离 3 超出寒冰剑范围 2，只能杀相邻的 D
        C.equip.plus_horse = card(`${prefix}-c-horse`, EquipmentCardName.PLUS_HORSE, CardSuit.HEART, 5,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE })
        B.hand = []
        C.hand = []
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 1
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        const stepOnce = () => aiAct(s, warm) || aiAct(s, cool)
        return { s, A, B, C, D, warm, cool, textFrom, stepOnce }
    }
    {
        const { s, A, B, C, D, warm, textFrom, stepOnce } = buildExam11('exam11')
        const rangeD = getAttackRange(A, D, s.generals)
        const rangeC = getAttackRange(A, C, s.generals)
        const keys = listPlayOptions(s, warm).map((o: any) => o.key)
        check('考题11：A 装寒冰剑，D 装诸葛连弩+4手牌+判定区牌；C 的+1马让 A 只能杀 D',
            rangeD.inRange && rangeD.range === 2 && !rangeC.inRange
            && A.equip.weapon?.name === EquipmentCardName.ICE_SWORD
            && D.equip.weapon?.name === EquipmentCardName.CROSSBOW
            && D.hand.length === 4 && D.judgeZone.length === 1
            && D.hp === 4 && B.hp === 2 && C.hp === 3 && keys.includes('slash'),
            { rangeD, rangeC, keys, dWeapon: D.equip.weapon?.name, dHand: D.hand.length, dJudge: D.judgeZone.length })
        const at = s.log.length
        for (let i = 0; i < 8; i++) {
            if (textFrom(at).includes('寒冰剑效果结束')) break
            if (!stepOnce()) break
        }
        const slashLog = textFrom(at)
        check('考题11：非斩杀时寒冰剑选拆牌——先弃 D 的诸葛连弩再随机弃一张手牌',
            slashLog.includes('对【夏侯渊】使用了♠10【杀】')
            && slashLog.includes('发动【寒冰剑】，请选择弃【夏侯渊】的牌')
            && slashLog.includes('弃了【夏侯渊】的装备♣A【诸葛连弩】')
            && slashLog.includes('弃了【夏侯渊】的手牌')
            && slashLog.includes('寒冰剑效果结束，不造成伤害')
            && D.equip.weapon === undefined && D.hand.length === 3,
            { slashLog, weapon: D.equip.weapon?.name, hand: D.hand.length })
        check('考题11：拆牌不造成伤害、不触发伤害效果，也不拆判定区',
            D.alive && D.hp === 4 && D.hand.length === 3
            && D.judgeZone.length === 1 && D.judgeZone[0]?.name === TrickCardName.OVERINDULGENCE
            && !slashLog.includes('【夏侯渊】受到')
            && !slashLog.includes('弃了【夏侯渊】的判定'),
            { hp: D.hp, alive: D.alive, judge: D.judgeZone.map((c: any) => c.name), slashLog })
    }
    {
        const { s, D, textFrom, stepOnce } = buildExam11('exam11b', { dHp: 1 })
        const at = s.log.length
        for (let i = 0; i < 15 && D.alive; i++) {
            if (!stepOnce()) break
        }
        const slashLog = textFrom(at)
        check('考题11变体：D 仅 1 血且这一刀足以击杀时，放弃寒冰剑改为造成伤害收掉 D',
            slashLog.includes('对【夏侯渊】使用了♠10【杀】')
            && slashLog.includes('【关羽】放弃发动【寒冰剑】')
            && slashLog.includes('【夏侯渊】受到 1 点伤害，剩余 0/4')
            && !slashLog.includes('请选择弃【夏侯渊】的牌')
            && !slashLog.includes('弃了【夏侯渊】')
            && !slashLog.includes('寒冰剑效果结束')
            && !D.alive && D.hp === 0,
            { slashLog, dHp: D.hp, dAlive: D.alive })
    }
    {
        const { s, D, textFrom, stepOnce } = buildExam11('exam11c', { dHp: 2, wineDrunk: true })
        const at = s.log.length
        for (let i = 0; i < 15 && D.alive; i++) {
            if (!stepOnce()) break
        }
        const slashLog = textFrom(at)
        check('考题11变体：酒杀 2 点足以击杀 2 血 D 时也选伤害（询问伤害预览含酒加成）',
            slashLog.includes('对【夏侯渊】使用了♠10【杀】')
            && slashLog.includes('【酒】加成！杀伤害+1')
            && slashLog.includes('【关羽】放弃发动【寒冰剑】')
            && slashLog.includes('【夏侯渊】受到 2 点伤害，剩余 0/4')
            && !slashLog.includes('请选择弃【夏侯渊】的牌')
            && !D.alive && D.hp === 0,
            { slashLog, dHp: D.hp, dAlive: D.alive })
    }
}

console.log('[寒冰剑：只拆高价值牌或敌人卖血时才发动]')
{
    const prep = (s: any) => {
        for (const g of s.generals) {
            g.hand = []
            g.equip = {}
        }
    }
    const decide = (s: any) => {
        const payload: any = {}
        respondSkillActivateConfirm(s, AI_PLAYER_ID, {
            skillId: 'equip_ice_sword',
            skillName: '寒冰剑',
            targetIndex: 3,
            killDamage: 1,
            attackCard: card('ice-slash-ctx', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        } as any, 0, payload)
        return payload.action
    }
    const base = (targetId = 'xiahouyuan', seed = 4720) => {
        const s = build([targetId, 'zhenji', 'machao'], ['sunquan', 'caocao', 'liubei'], seed)
        prep(s)
        return s
    }
    {
        const s = base()
        s.generals[3].hand = [card('ice-one', BasicCardName.DODGE, CardSuit.HEART, 2)]
        check('寒冰剑：目标只剩1张牌时不发动，改为造成伤害', decide(s) === 'decline', decide(s))
    }
    {
        const s = base()
        s.generals[3].hand = [
            card('ice-two-a', BasicCardName.ATTACK, CardSuit.SPADE, 3),
            card('ice-two-b', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        ]
        check('寒冰剑：只能拆两张未知普通手牌时仍选造成伤害', decide(s) === 'decline', decide(s))
    }
    {
        const s = base('zhangfei', 4725)
        const t = s.generals[3]
        t.hp = t.maxHp
        t.hand = [
            card('ice-strong-a', BasicCardName.ATTACK, CardSuit.SPADE, 3),
            card('ice-strong-b', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        ]
        check('寒冰剑：用牌能力强且缺牌、血量健康的敌人，拆两张未知牌', decide(s) === 'confirm', decide(s))
    }
    {
        const s = base('zhangfei', 4726)
        const t = s.generals[3]
        t.hp = 2
        t.hand = [
            card('ice-strong-low-hp-a', BasicCardName.ATTACK, CardSuit.SPADE, 3),
            card('ice-strong-low-hp-b', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        ]
        check('寒冰剑：用牌能力强的敌人血量不健康时仍选造成伤害', decide(s) === 'decline', decide(s))
    }
    {
        const s = base('zhangfei', 4727)
        const t = s.generals[3]
        t.hp = t.maxHp
        t.hand = [
            card('ice-strong-3-a', BasicCardName.ATTACK, CardSuit.SPADE, 3),
            card('ice-strong-3-b', BasicCardName.ATTACK, CardSuit.CLUB, 4),
            card('ice-strong-3-c', BasicCardName.ATTACK, CardSuit.HEART, 5),
        ]
        check('寒冰剑：用牌能力强的敌人手牌不算缺牌时仍选造成伤害', decide(s) === 'decline', decide(s))
    }
    {
        const s = base()
        const t = s.generals[3]
        t.hand = [
            card('ice-peach-a', BasicCardName.ATTACK, CardSuit.SPADE, 3),
            card('ice-peach', BasicCardName.PEACH, CardSuit.HEART, 8),
        ]
        rememberCards(s, 3, [t.hand[1]], '测试：桃已亮明')
        check('寒冰剑：能拆到明牌【桃】时发动', decide(s) === 'confirm', decide(s))
    }
    {
        const s = base('xiahouyuan', 4721)
        const t = s.generals[3]
        t.hand = [
            card('ice-wine-a', BasicCardName.ATTACK, CardSuit.SPADE, 3),
            card('ice-wine', BasicCardName.WINE, CardSuit.HEART, 9),
        ]
        rememberCards(s, 3, [t.hand[1]], '测试：酒已亮明')
        check('寒冰剑：能拆到明牌【酒】时发动', decide(s) === 'confirm', decide(s))
    }
    {
        const s = base('xiahouyuan', 4722)
        const t = s.generals[3]
        t.hand = [card('ice-eq-a', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
        t.equip.weapon = card('ice-crossbow', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
        check('寒冰剑：有2张可拆且有明关键装备时发动', decide(s) === 'confirm', decide(s))
    }
    {
        const s = base('xiahouyuan', 4723)
        s.generals[3].equip.weapon = card('ice-only-eq', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
        check('寒冰剑：只有1件关键装备可拆时仍不发动', decide(s) === 'decline', decide(s))
    }
    {
        const s = base('guojia', 4724)
        s.generals[3].hand = [
            card('ice-yiji-a', BasicCardName.ATTACK, CardSuit.SPADE, 3),
            card('ice-yiji-b', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        ]
        check('寒冰剑：敌人卖血（遗计）有收益时不造伤、改为发动', decide(s) === 'confirm', decide(s))
    }
}

console.log('[神张辽：猝袭与夺锐的 AI 决策]')
{
    const setup = (humanIds: string[], seed: number) => {
        const s = build(humanIds, ['zhangliao_shen', 'caocao', 'liubei'], seed)
        for (const g of s.generals) {
            g.hand = []
            g.equip = {}
            g.hp = g.maxHp
        }
        return s
    }
    const cuxi = (s: any, targetIndex: number): string => {
        const payload: any = {}
        respondSkillActivateConfirm(s, AI_PLAYER_ID, {
            skillId: 'zhangliao_shen_cuxi',
            zhangliao_shen_cuxi_targetIndex: targetIndex,
        } as any, 0, payload)
        return payload.action
    }
    const duorui = (s: any, targetIndex: number): string => {
        const payload: any = {}
        respondSkillActivateConfirm(s, AI_PLAYER_ID, {
            skillId: 'zhangliao_shen_duorui',
            zhangliao_shen_duorui_targetIndex: targetIndex,
            options: ['weapon', 'armor', 'plus_horse', 'minus_horse']
                .map((slot) => ({ action: `duorui:${slot}`, label: slot })),
        } as any, 0, payload)
        return payload.action
    }

    {
        const s = setup(['xiahouyuan', 'zhenji', 'machao'], 4730)
        s.generals[0].hand = [
            card('zl-cuxi-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('zl-cuxi-b', BasicCardName.DODGE, CardSuit.HEART, 4),
        ]
        check('神张辽【猝袭】：敌人回合开始且自己有余牌时发动', cuxi(s, 3) === 'confirm', cuxi(s, 3))
    }
    {
        const s = setup(['xiahouyuan', 'zhenji', 'machao'], 4731)
        s.generals[0].hand = [
            card('zl-cuxi-ally-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('zl-cuxi-ally-b', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        ]
        check('神张辽【猝袭】：队友回合开始时不发动', cuxi(s, 1) === 'decline', cuxi(s, 1))
    }
    {
        const s = setup(['guojia', 'zhenji', 'machao'], 4732)
        s.generals[0].hand = [
            card('zl-cuxi-yj-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card('zl-cuxi-yj-b', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        ]
        check('神张辽【猝袭】：敌人卖血收益高时不发动', cuxi(s, 3) === 'decline', cuxi(s, 3))
    }
    {
        const s = setup(['xiahouyuan', 'zhenji', 'machao'], 4733)
        s.generals[3].hp = 1
        s.generals[0].hand = [card('zl-cuxi-last', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
        check('神张辽【猝袭】：敌人1血时即使只有一张余牌也发动（对方跳过摸牌）', cuxi(s, 3) === 'confirm', cuxi(s, 3))
    }
    {
        const s = setup(['xiahouyuan', 'zhenji', 'machao'], 4734)
        s.generals[0].hand = [
            card('zl-cuxi-def-a', BasicCardName.PEACH, CardSuit.HEART, 7),
            card('zl-cuxi-def-b', BasicCardName.DODGE, CardSuit.DIAMOND, 8),
        ]
        check('神张辽【猝袭】：手里全是桃/闪等保命牌时不发动', cuxi(s, 3) === 'decline', cuxi(s, 3))
    }

    {
        const s = setup(['xiahouyuan', 'zhenji', 'machao'], 4735)
        s.generals[3].equip.weapon = card('zl-dr-cb', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
        s.generals[3].equip.armor = card('zl-dr-bg', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
        check('神张辽【夺锐】：优先废除目标价值最高的装备栏（连弩）', duorui(s, 3) === 'duorui:weapon', duorui(s, 3))
    }
    {
        const s = setup(['xiahouyuan', 'zhenji', 'machao'], 4736)
        s.generals[3].equip.minus_horse = card('zl-dr-mh', EquipmentCardName.MINUS_HORSE, CardSuit.SPADE, 5,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.MINUS_HORSE })
        check('神张辽【夺锐】：目标只有-1马时优先废除-1马栏', duorui(s, 3) === 'duorui:minus_horse', duorui(s, 3))
    }
    {
        const s = setup(['xiahouyuan', 'zhenji', 'machao'], 4737)
        check('神张辽【夺锐】：目标空装备时仍选择武器栏，不会放弃', duorui(s, 3) === 'duorui:weapon', duorui(s, 3))
    }
}

console.log('[谋郭嘉：天妒确认与弃牌]')
{
    const setup = (humanIds: string[], seed: number) => {
        const s = build(humanIds, ['guojia_mou', 'caocao', 'liubei'], seed)
        for (const g of s.generals) {
            g.hand = []
            g.equip = {}
            g.hp = g.maxHp
        }
        return s
    }
    const ask = (s: any): string => {
        const payload: any = {}
        respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'guojia_mou_tiandu' } as any, 0, payload)
        return payload.action
    }
    const pickIds = (s: any): string[] => {
        const payload: any = {}
        respondSkillPickCard(s, AI_PLAYER_ID, {
            skillId: 'guojia_mou_tiandu',
            candidateCardIds: s.generals[0].hand.map((c: any) => c.id),
            count: 2,
        } as any, 0, payload)
        return payload.cardIds ?? []
    }

    {
        const s = setup(['xiahouyuan', 'zhenji', 'machao'], 4738)
        s.generals[0].hand = [
            card('gj-td-a', BasicCardName.DODGE, CardSuit.HEART, 13),
            card('gj-td-b', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK),
            card('gj-td-c', TrickCardName.PEACH_GARDEN, CardSuit.HEART, 1, CardCategory.TRICK),
            card('gj-td-d', BasicCardName.DODGE, CardSuit.DIAMOND, 8),
            card('gj-td-e', BasicCardName.DODGE, CardSuit.HEART, 2),
        ]
        check('谋郭嘉【天妒】：阳面手牌5张时确认发动（不再默认放弃）', ask(s) === 'confirm', ask(s))
    }
    {
        const s = setup(['xiahouyuan', 'zhenji', 'machao'], 4739)
        s.generals[0].hand = [
            card('gj-td-2a', BasicCardName.PEACH, CardSuit.HEART, 7),
            card('gj-td-2b', BasicCardName.DODGE, CardSuit.DIAMOND, 8),
        ]
        check('谋郭嘉【天妒】：阳面只有桃+闪两张保命牌时不发动', ask(s) === 'decline', ask(s))
    }
    {
        const s = setup(['xiahouyuan', 'zhenji', 'machao'], 4740)
        s.generals[0].tianduYang = false
        s.generals[0].hand = [card('gj-td-yin', BasicCardName.DODGE, CardSuit.HEART, 7)]
        check('谋郭嘉【天妒】：阴面无代价获得判定牌，发动', ask(s) === 'confirm', ask(s))
    }
    {
        const s = setup(['xiahouyuan', 'zhenji', 'machao'], 4741)
        s.generals[0].hand = [
            card('gj-td-p1', BasicCardName.DODGE, CardSuit.HEART, 13),
            card('gj-td-p2', TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK),
            card('gj-td-p3', TrickCardName.PEACH_GARDEN, CardSuit.HEART, 1, CardCategory.TRICK),
            card('gj-td-p4', BasicCardName.DODGE, CardSuit.DIAMOND, 8),
            card('gj-td-p5', BasicCardName.DODGE, CardSuit.HEART, 2),
        ]
        const picks = pickIds(s)
        check('谋郭嘉【天妒】：弃牌优先弃多余的两张【闪】，保留锦囊',
            picks.length === 2 && picks.includes('gj-td-p1') && picks.includes('gj-td-p4'), picks.join(','))
    }
}

// 考题12 欢乐成双（白板）：火攻自己——展示与同花色弃牌
//   座次 D(敌,1)-A(我,2)-B(队友,3)-C(敌,4)：0=D 1=A 2=B 3=C。
//   A【火攻♦Q、铁索连环♠Q、桃♥5、杀♣10】，C 1血手牌【闪♦6】；其余空手。
//   正确：铁索连环横置 A 与 C，再对 A 自己火攻；A 展示/弃同花色牌（本例♣10杀），
//   自己受 1 点火焰伤害并经铁索传导击杀 C；手牌仅 1 张火攻时不能以自己为目标。
// ─────────────────────────────────────────────────────────────
{
    const buildExam12 = (prefix: string, opts: { loneFire?: boolean } = {}) => {
        const s = createPairMatch(Faction.COOL, 4711, false, false, undefined, undefined, true, 'classic2013')
        ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题12 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) => {
            const def = getGeneralById(g.generalId)!
            const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
            inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            return inst
        })
        const [D, A, B, C] = s.generals
        const hps = [3, 4, 3, 1]
        s.generals.forEach((g: any, i: number) => {
            g.hand = []
            g.hp = hps[i]
            g.maxHp = 4
            g.hasActed = false
            g.chained = false
            g.judgeZone = []
        })
        A.hand = opts.loneFire
            ? [card(`${prefix}-a-fire`, TrickCardName.FIRE_ATTACK, CardSuit.DIAMOND, 12, CardCategory.TRICK)]
            : [
                card(`${prefix}-a-fire`, TrickCardName.FIRE_ATTACK, CardSuit.DIAMOND, 12, CardCategory.TRICK),
                card(`${prefix}-a-chain`, TrickCardName.IRON_CHAIN, CardSuit.SPADE, 12, CardCategory.TRICK),
                card(`${prefix}-a-peach`, BasicCardName.PEACH, CardSuit.HEART, 5),
                card(`${prefix}-a-slash`, BasicCardName.ATTACK, CardSuit.CLUB, 10),
            ]
        C.hand = [card(`${prefix}-c-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 6)]
        B.hand = []
        D.hand = []
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 1
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        const stepOnce = () => aiAct(s, warm) || aiAct(s, cool)
        return { s, A, B, C, D, warm, cool, textFrom, stepOnce }
    }
    {
        const { s, A, B, C, D, warm, textFrom, stepOnce } = buildExam12('exam12')
        const keys = listPlayOptions(s, warm).map((o: any) => o.key)
        check('考题12：A【火攻、铁索连环、桃、杀】，C 1血带闪；初始候选含铁索与火攻',
            keys.includes('iron_chain') && keys.includes('fire_attack') && keys.includes('slash')
            && A.hp === 4 && B.hp === 3 && C.hp === 1 && D.hp === 3
            && A.hand.length === 4 && C.hand.length === 1,
            { keys, aHp: A.hp, bHp: B.hp, cHp: C.hp, dHp: D.hp, aHand: A.hand.length, cHand: C.hand.length })
        const at = s.log.length
        let chainedMoment: { a: boolean; b: boolean; c: boolean; d: boolean } | null = null
        for (let i = 0; i < 20 && C.alive; i++) {
            if (!stepOnce()) break
            const log = textFrom(at)
            if (!chainedMoment && log.includes('【张飞】横置（铁索连环）')
                && !log.includes('对【关羽】使用♦Q【火攻】')) {
                chainedMoment = { a: A.chained, b: B.chained, c: C.chained, d: D.chained }
            }
        }
        const q12Log = textFrom(at)
        check('考题12：先铁索连环横置自己和 C，不连队友或另一名敌人',
            q12Log.includes('【关羽】使用♠Q【铁索连环】：关羽、张飞')
            && q12Log.includes('【关羽】横置（铁索连环）')
            && q12Log.includes('【张飞】横置（铁索连环）')
            && !!chainedMoment && chainedMoment.a && chainedMoment.c && !chainedMoment.b && !chainedMoment.d,
            { q12Log, chainedMoment })
        check('考题12：再对自己使用【火攻】，展示并弃置同花色手牌，自己承受 1 点火焰伤害',
            q12Log.includes('【关羽】对【关羽】使用♦Q【火攻】')
            && /展示了【[^】]*【杀】】（火攻）/.test(q12Log)
            && /弃置【[^】]*【杀】】，【火攻】对【关羽】造成1点火焰伤害/.test(q12Log)
            && q12Log.includes('【关羽】受到 1 点伤害，剩余 3/4')
            && A.alive && A.hp === 3,
            { q12Log, aHp: A.hp, aAlive: A.alive })
        check('考题12：火焰伤害经铁索传导击杀 1 血 C，C 的【闪】无法阻止',
            q12Log.includes('【铁索连环】火焰伤害传导至【张飞】')
            && q12Log.includes('【张飞】受到 1 点伤害，剩余 0/4')
            && q12Log.includes('【张飞】阵亡')
            && !q12Log.includes('对【张飞】使用了')
            && !C.alive && C.hp === 0,
            { q12Log, cAlive: C.alive, cHp: C.hp })
        check('考题12：结算后 A 只剩【桃】保留，铁索与火攻都已用掉',
            A.hand.length === 1 && A.hand[0]?.name === BasicCardName.PEACH,
            { aHand: A.hand.map((c: any) => c.name) })
    }
    {
        const { s, A, warm } = buildExam12('exam12-lone', { loneFire: true })
        const info = cardUseInfo(s, warm, A.hand[0].id)
        check('考题12规则：手牌仅 1 张【火攻】时不能指定自己为目标（付牌后无牌展示）',
            !info.targets.includes(1) && info.targets.includes(3) && A.hand.length === 1,
            { targets: info.targets, usable: info.usable })
    }
}

// 考题13 斗地主：地主【飞扬】+【跋扈】与寒冰剑拆牌决策
//   座次：0=C 地主（暖），1=A 农民（冷），2=B 农民（冷）。
//   C 5血、2手牌（其中【桃】已亮明）、判定区【乐不思蜀】；A 3血、寒冰剑+【杀、闪】；B 1血；A 出牌阶段。
//   正确：A 的【杀】命中后因能拆到明牌【桃】发动【寒冰剑】弃 C 两张手牌（非致死），C 回合【跋扈】只摸1张，
//   手牌不足2不能发动【飞扬】，【乐不思蜀】生效跳过出牌，保住 B；
//   若 C 仍有2手牌，则会【飞扬】移除【乐不思蜀】并击杀 B；飞扬只移除判定区一张牌。
// ─────────────────────────────────────────────────────────────
{
    const buildExam13 = (prefix: string, opts: { cTurn?: boolean; cHand?: number; extraJudge?: boolean } = {}) => {
        const s = createLandlordMatch('landlord', 4713, false, false, undefined, undefined, true, 'classic2013')
        ;['guanyu', 'zhangfei', 'machao'].forEach((id, seat) => {
            const res = landlordPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题13 点将失败：${res.error}`)
        })
        const [C, A, B] = s.generals
        for (const g of s.generals) {
            const def = getGeneralById(g.generalId)!
            g.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            g.hand = []
            g.equip = {}
            g.judgeZone = []
            g.alive = true
            g.chained = false
            g.hasActed = false
            g.skillsUsedThisTurn = []
            g.wineDrunk = false
        }
        const cHandCount = opts.cHand ?? 2
        C.maxHp = 5
        C.hp = opts.cTurn && cHandCount >= 2 ? 4 : 5
        A.maxHp = 4
        A.hp = 3
        B.maxHp = 4
        B.hp = 1
        C.hand = opts.cTurn
            ? Array.from({ length: cHandCount }, (_, i) =>
                card(`${prefix}-c${i}`, BasicCardName.ATTACK, CardSuit.CLUB, i + 3))
            : [
                card(`${prefix}-c-slash`, BasicCardName.ATTACK, CardSuit.CLUB, 7),
                card(`${prefix}-c-peach`, BasicCardName.PEACH, CardSuit.DIAMOND, 8),
            ]
        if (!opts.cTurn) rememberCards(s, 0, [C.hand[1]], '测试：桃已亮明')
        C.judgeZone = [
            card(`${prefix}-le`, TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK),
            ...(opts.extraJudge
                ? [card(`${prefix}-ss`, TrickCardName.SUPPLY_SHORTAGE, CardSuit.CLUB, 4, CardCategory.TRICK)]
                : []),
        ]
        A.equip.weapon = card(`${prefix}-a-ice`, EquipmentCardName.ICE_SWORD, CardSuit.SPADE, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
        A.hand = opts.cTurn
            ? []
            : [
                card(`${prefix}-a-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 10),
                card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 6),
            ]
        B.hand = []
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = opts.cTurn ? TurnPhase.TURN_START : TurnPhase.ACTION
        s.activeGeneralIndex = opts.cTurn ? 0 : 1
        s.activePlayerFaction = opts.cTurn ? Faction.WARM : Faction.COOL
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.turnStartResume = undefined
        s.roundState.waitingForYield = false
        s.deck = Array.from({ length: 30 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.ATTACK, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        return { s, A, B, C, warm, cool, textFrom }
    }
    {
        const { s, A, B, C, warm, cool, textFrom } = buildExam13('exam13')
        const keys = listPlayOptions(s, cool).map((o: any) => o.key)
        check('考题13：斗地主 C 地主5血带飞扬/跋扈+2手牌与乐不思蜀，A 寒冰剑+杀闪，B 1血',
            s.mode === GameMode.DOUDIZHU
            && C.maxHp === 5 && C.hp === 5 && C.hand.length === 2
            && C.judgeZone.length === 1 && C.judgeZone[0]?.name === TrickCardName.OVERINDULGENCE
            && C.acquiredSkills.includes('doudizhu_feiyang') && C.acquiredSkills.includes('doudizhu_bahu')
            && A.equip.weapon?.name === EquipmentCardName.ICE_SWORD
            && A.hp === 3 && A.hand.length === 2 && B.hp === 1
            && keys.includes('slash'),
            { mode: s.mode, cHp: C.hp, cHand: C.hand.length, judge: C.judgeZone.map((c: any) => c.name), keys })
        const at = s.log.length
        for (let i = 0; i < 15; i++) {
            if (textFrom(at).includes('寒冰剑效果结束，不造成伤害')) break
            if (!(aiAct(s, cool) || aiAct(s, warm))) break
        }
        const iceLog = textFrom(at)
        check('考题13：A 的杀命中后寒冰剑选拆牌，弃 C 两张手牌、不造成伤害且不动判定区',
            iceLog.includes('对【关羽】使用了♠10【杀】')
            && iceLog.includes('【关羽】没有出【闪】')
            && iceLog.includes('【张飞】发动【寒冰剑】，请选择弃【关羽】的牌')
            && (iceLog.match(/【张飞】弃了【关羽】的手牌/g) ?? []).length === 2
            && iceLog.includes('寒冰剑效果结束，不造成伤害')
            && C.hand.length === 0 && C.hp === 5
            && C.judgeZone.length === 1 && C.judgeZone[0]?.name === TrickCardName.OVERINDULGENCE
            && !iceLog.includes('【关羽】受到'),
            { iceLog, cHand: C.hand.length, cHp: C.hp, judge: C.judgeZone.length })
        const at2 = s.log.length
        for (let i = 0; i < 25; i++) {
            if (textFrom(at2).includes('乐不思蜀生效，跳过出牌阶段')) break
            if (!(aiAct(s, cool) || aiAct(s, warm))) break
        }
        const cTurnLog = textFrom(at2)
        check('考题13：C 回合跋扈只摸1张不足以发动飞扬，乐不思蜀生效跳过出牌，保住 B',
            cTurnLog.includes('【关羽】发动【跋扈】，摸1张牌')
            && !cTurnLog.includes('飞扬')
            && /【关羽】的♠6【乐不思蜀】判定：/.test(cTurnLog)
            && cTurnLog.includes('【关羽】乐不思蜀生效，跳过出牌阶段')
            && B.alive && B.hp === 1,
            { cTurnLog, bAlive: B.alive, bHp: B.hp })
    }
    {
        const { s, B, C, warm, cool, textFrom } = buildExam13('exam13b', { cTurn: true, cHand: 2 })
        runTurnStart(s)
        for (let i = 0; i < 20 && B.alive; i++) {
            if (!(aiAct(s, warm) || aiAct(s, cool))) break
        }
        const log = textFrom(0)
        check('考题13对照：C 保留2张手牌时，跋扈后3张会发动飞扬移除乐不思蜀并击杀1血 B',
            log.includes('【关羽】发动【跋扈】，摸1张牌')
            && log.includes('【关羽】可发动【飞扬】')
            && log.includes('【关羽】发动【飞扬】，弃置2张手牌，并弃置判定区的♠6【乐不思蜀】')
            && C.skillsUsedThisTurn.includes('doudizhu_feiyang')
            && !B.alive,
            { log, bAlive: B.alive, skillsUsed: C.skillsUsedThisTurn })
    }
    {
        const { s, B, C, warm, cool, textFrom } = buildExam13('exam13c', { cTurn: true, cHand: 2, extraJudge: true })
        runTurnStart(s)
        for (let i = 0; i < 20 && B.alive; i++) {
            if (!(aiAct(s, warm) || aiAct(s, cool))) break
        }
        const log = textFrom(0)
        check('考题13规则：飞扬只弃判定区一张牌，不是清空判定区（另一张仍需正常判定）',
            log.includes('【关羽】发动【飞扬】，弃置2张手牌，并弃置判定区的♠6【乐不思蜀】')
            && (log.match(/【关羽】发动【飞扬】/g) ?? []).length === 1
            && (log.match(/弃置判定区的/g) ?? []).length === 1
            && log.includes('【关羽】的♣4【兵粮寸断】即将判定')
            && !C.judgeZone.some((c: any) => c.id.endsWith('-le')),
            { log, judge: C.judgeZone.map((c: any) => c.name) })
    }
}

// 斗地主地主目标选择：两名农民嘲讽值不同，不能按座位号乱选
//   座次：0=地主（暖），1=蒯良蒯越（冷，active=65 / passive=-35，高防低嘲讽），
//   2=文钦（冷，active=75 / passive=0，高嘲讽）。双方满血、同手牌数、无装备。
//   旧实现：威胁度取整都压成 2 → 排序同分 → 按座位号 1 选蒯良蒯越，并向该目标叠火力；
//   正确：嘲讽值/集火/下回合目标层都应把文钦排在蒯良蒯越之前，地主首张杀打文钦。
// ─────────────────────────────────────────────────────────────
{
    const s = createLandlordMatch('landlord', 4715, false, false, undefined, undefined, true)
    ;['xiahoudun_jing', 'kuailiangkuaiyue', 'wenqin'].forEach((id, seat) => {
        const res = landlordPointPick(s, seat, id)
        if ('error' in res) throw new Error(`斗地主目标选择用例点将失败：${res.error}`)
    })
    const [landlord, tanky, threatFarmer] = s.generals
    for (const g of s.generals) {
        const def = getGeneralById(g.generalId)!
        g.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
        g.hand = []
        g.equip = {}
        g.judgeZone = []
        g.alive = true
        g.chained = false
        g.hasActed = false
        g.skillsUsedThisTurn = []
        g.hp = g.maxHp
    }
    s.deck = Array.from({ length: 30 }, (_, i) =>
        card(`ddz-target-deck${i}`, BasicCardName.ATTACK, CardSuit.CLUB, (i % 9) + 1))
    landlord.hand = [card('ddz-target-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    tanky.hand = [
        card('ddz-target-t1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('ddz-target-t2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    threatFarmer.hand = [
        card('ddz-target-w1', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('ddz-target-w2', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    s.log = []
    s.phase = GamePhase.PLAYING
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.WARM
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    s.negateWindow = undefined
    s.turnStartResume = undefined
    s.roundState.waitingForYield = false
    const warm = s.factionPlayerIds[Faction.WARM]
    const tTanky = tauntScore(tauntVector(s, tanky))
    const tThreat = tauntScore(tauntVector(s, threatFarmer))
    check('斗地主目标选择：嘲讽值区分高防低攻与高攻低防',
        tThreat > tTanky + 20, `${tanky.generalId}=${tTanky} (active ${activeAbility(s, tanky)}/passive ${passiveAbility(s, tanky)}) vs ${threatFarmer.generalId}=${tThreat}`)
    const focus = analyzeStrategy(s, warm).focusIndex
    check('斗地主目标选择：集火目标是高嘲讽的文钦（座位 2），不是高防的蒯良蒯越（座位 1）',
        focus === 2, `focus=${focus}`)
    const plans = enemyPlans(s, warm)
    check('斗地主目标选择：下回合威胁预测把文钦排在首位',
        plans[0]?.index === 2, plans.map((p) => `${p.index}:${p.threat}`).join(' | '))
    const at = s.log.length
    aiAct(s, warm)
    const log = s.log.slice(at).map((l: any) => l.text).join(' | ')
    check('斗地主目标选择：地主首张【杀】打文钦而不是蒯良蒯越',
        log.includes('对【文钦】使用了') && !log.includes('对【蒯良蒯越】使用了'), log || '(no log)')
}

// 考题14 欢乐成双（白板）：不同类型【杀】的使用与保留（无防具）
//   座次 D(敌,1)-A(我,2)-B(队友,3)-C(敌,4)：0=D 1=A 2=B 3=C。
//   A 2血，手牌【火杀♥4、雷杀♠4、普通杀♣7、闪♦6】；其余空手。
//   正确：A 到 D 距离1、C 距离2（无武器打不到 C，题面“对C”按距离应为 D）；
//   普通杀与属性杀基础伤害相同时先打普通杀，保留火杀（+闪），弃雷杀；
//   只有藤甲/铁索能带来额外收益时才改用属性杀（火杀穿藤甲还+1，属性杀触发传导）。
// ─────────────────────────────────────────────────────────────
{
    const buildExam14 = (prefix: string, opts: { order?: string; vine?: boolean; chained?: boolean } = {}) => {
        const s = createPairMatch(Faction.COOL, 4714, false, false, undefined, undefined, true, 'classic2013')
        ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题14 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) => {
            const def = getGeneralById(g.generalId)!
            const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
            inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            return inst
        })
        const [D, A, B, C] = s.generals
        const hps = [3, 2, 3, 3]
        s.generals.forEach((g: any, i: number) => {
            g.hand = []
            g.hp = hps[i]
            g.maxHp = 4
            g.equip = {}
            g.hasActed = false
            g.chained = false
            g.judgeZone = []
        })
        const kinds = (opts.order ?? 'fire,thunder,normal').split(',')
        const slashCard = (id: string, kind: string) => {
            if (kind === 'fire') return card(id, BasicCardName.FIRE_SLASH, CardSuit.HEART, 4)
            if (kind === 'thunder') return card(id, BasicCardName.THUNDER_SLASH, CardSuit.SPADE, 4)
            return card(id, BasicCardName.ATTACK, CardSuit.CLUB, 7)
        }
        A.hand = [
            ...kinds.map((kind) => slashCard(`${prefix}-a-${kind}`, kind)),
            card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        ]
        B.hand = []
        C.hand = []
        D.hand = []
        if (opts.vine) {
            D.equip.armor = card(`${prefix}-d-vine`, EquipmentCardName.VINE, CardSuit.CLUB, 2,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
        }
        if (opts.chained) {
            D.chained = true
            C.chained = true
        }
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 1
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        const stepOnce = () => aiAct(s, warm) || aiAct(s, cool)
        return { s, A, B, C, D, warm, cool, textFrom, stepOnce }
    }
    {
        const { s, A, C, D, warm, textFrom, stepOnce } = buildExam14('exam14')
        const normal = A.hand.find((c: any) => c.name === BasicCardName.ATTACK)!
        const info = cardUseInfo(s, warm, normal.id)
        check('考题14：A 2血持【火杀、雷杀、普通杀、闪】，到 D 距离1，C 距离2 不在无武器攻击范围内',
            A.hp === 2 && A.hand.length === 4
            && getSeatDistance(A, D, s.generals) === 1 && getSeatDistance(A, C, s.generals) === 2
            && getAttackRange(A, D, s.generals).inRange && !getAttackRange(A, C, s.generals).inRange
            && info.usable && info.targets.includes(0) && !info.targets.includes(3),
            { distD: getSeatDistance(A, D, s.generals), distC: getSeatDistance(A, C, s.generals), targets: info.targets })
        const at = s.log.length
        const acted = aiAct(s, warm)
        const slashLog = textFrom(at)
        check('考题14：无防具时先打普通杀（♣7）而不是火杀/雷杀，且目标为攻击范围内的 D',
            acted && slashLog.includes('【关羽】对【夏侯渊】使用了♣7【杀】')
            && !slashLog.includes('火杀') && !slashLog.includes('雷杀')
            && A.hand.some((c: any) => c.name === BasicCardName.FIRE_SLASH)
            && A.hand.some((c: any) => c.name === BasicCardName.THUNDER_SLASH)
            && !A.hand.some((c: any) => c.name === BasicCardName.ATTACK),
            { slashLog, aHand: A.hand.map((c: any) => c.name) })
        for (let i = 0; i < 12 && s.activeGeneralIndex === 1; i++) {
            if (!stepOnce()) break
        }
        const endLog = textFrom(at)
        check('考题14：回合结束手牌上限2，留【火杀】+【闪】，弃掉雷杀；D 掉1血',
            endLog.includes('【夏侯渊】没有出【闪】')
            && endLog.includes('【夏侯渊】受到 1 点伤害，剩余 2/4')
            && endLog.includes('【关羽】弃置了 1 张牌：♠4【雷杀】')
            && A.hand.length === 2
            && A.hand.some((c: any) => c.name === BasicCardName.FIRE_SLASH)
            && A.hand.some((c: any) => c.name === BasicCardName.DODGE)
            && !A.hand.some((c: any) => c.name === BasicCardName.THUNDER_SLASH)
            && D.hp === 2,
            { endLog, aHand: A.hand.map((c: any) => c.name), dHp: D.hp })
    }
    {
        const { s, A, warm, textFrom } = buildExam14('exam14-order', { order: 'thunder,fire,normal' })
        const at = s.log.length
        aiAct(s, warm)
        const log = textFrom(at)
        check('考题14：手牌顺序把雷杀/火杀放前面时仍先打普通杀，不依赖手牌排序',
            log.includes('【关羽】对【夏侯渊】使用了♣7【杀】')
            && !log.includes('火杀') && !log.includes('雷杀')
            && A.hand.some((c: any) => c.name === BasicCardName.FIRE_SLASH)
            && A.hand.some((c: any) => c.name === BasicCardName.THUNDER_SLASH),
            { log, aHand: A.hand.map((c: any) => c.name) })
    }
    {
        const { s, D, warm, cool, textFrom } = buildExam14('exam14-vine', { vine: true })
        const at = s.log.length
        for (let i = 0; i < 10 && D.hp === 3; i++) {
            if (!(aiAct(s, warm) || aiAct(s, cool))) break
        }
        const log = textFrom(at)
        check('考题14对照：D 装藤甲时普通杀无效，改用火杀穿藤甲并加伤（3→1血）',
            log.includes('【关羽】对【夏侯渊】使用了♥4【火杀】')
            && log.includes('【夏侯渊】的【藤甲】被火焰引燃，伤害+1')
            && log.includes('【夏侯渊】受到 2 点伤害，剩余 1/4')
            && D.hp === 1,
            { log, dHp: D.hp })
    }
    {
        const { s, C, D, warm, cool, textFrom } = buildExam14('exam14-chain', { chained: true })
        const at = s.log.length
        for (let i = 0; i < 12 && C.hp === 3; i++) {
            if (!(aiAct(s, warm) || aiAct(s, cool))) break
        }
        const log = textFrom(at)
        check('考题14对照：D、C 横置时改用属性杀，伤害经铁索传导压血（C 3→2血）',
            (log.includes('使用了♥4【火杀】') || log.includes('使用了♠4【雷杀】'))
            && !log.includes('使用了♣7【杀】')
            && /【铁索连环】(火焰|雷电)伤害传导至【张飞】/.test(log)
            && log.includes('【张飞】受到 1 点伤害，剩余 2/4')
            && C.hp === 2 && D.hp === 2,
            { log, cHp: C.hp, dHp: D.hp })
    }
}

// 考题15 欢乐成双（白板）：考虑场上防具，不同类型【杀】的使用与保留
//   座次同题14：0=D(敌,1)-1=A(我,2)-2=B(队友,3)-3=C(敌,4)。
//   A 2血，C 3血装备【藤甲】，D 3血装备【仁王盾】；A 攻击范围覆盖 C、D（武器攻击范围2）。
//   A 手牌【火杀♥4、雷杀♠4、红色普通杀♦7、闪♦6】。
//   主分支：火杀打藤甲 C（引燃+1，3→1血），留【雷杀】【闪】，弃普通杀。
//   集火 D 对照（无武器打不到 C）：红色普通杀穿仁王盾打 D，留【火杀】【闪】，弃雷杀。
//   变体：A 自己装备藤甲且已出过杀，弃牌上限2，应弃【火杀】【雷杀】，留【普通杀】【闪】
//   （避免被敌方【顺手牵羊】顺走属性杀反破自己的藤甲）。
// ─────────────────────────────────────────────────────────────
{
    const buildExam15 = (prefix: string, mode: 'main' | 'focusD' | 'variant') => {
        const s = createPairMatch(Faction.WARM, 4715, false, false, undefined, undefined, true, 'classic2013')
        ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题15 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) => {
            const def = getGeneralById(g.generalId)!
            const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
            inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            return inst
        })
        const [D, A, B, C] = s.generals
        const hps = [3, 2, 3, 3]
        s.generals.forEach((g: any, i: number) => {
            g.hand = []
            g.hp = hps[i]
            g.maxHp = 4
            g.equip = {}
            g.hasActed = false
            g.chained = false
            g.judgeZone = []
        })
        const fire = card(`${prefix}-a-fire`, BasicCardName.FIRE_SLASH, CardSuit.HEART, 4)
        const thunder = card(`${prefix}-a-thunder`, BasicCardName.THUNDER_SLASH, CardSuit.SPADE, 4)
        const normal = card(`${prefix}-a-normal`, BasicCardName.ATTACK,
            mode === 'variant' ? CardSuit.CLUB : CardSuit.DIAMOND, 7)
        const dodge = card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 6)
        if (mode === 'variant') {
            A.equip.armor = card(`${prefix}-a-vine`, EquipmentCardName.VINE, CardSuit.CLUB, 2,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
            A.hand = [fire, thunder, normal, dodge]
            s.attackUsedThisTurn = 1
        } else {
            if (mode !== 'focusD') {
                A.equip.weapon = card(`${prefix}-a-weapon`, EquipmentCardName.DOUBLE_SWORDS, CardSuit.SPADE, 2,
                    CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
            }
            C.equip.armor = card(`${prefix}-c-vine`, EquipmentCardName.VINE, CardSuit.CLUB, 2,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
            D.equip.armor = card(`${prefix}-d-nioh`, EquipmentCardName.NIOH_SHIELD, CardSuit.CLUB, 2,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
            A.hand = [fire, thunder, normal, dodge]
            s.attackUsedThisTurn = 0
        }
        B.hand = []
        C.hand = []
        D.hand = []
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 1
        s.activePlayerFaction = Faction.WARM
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        const stepOnce = () => aiAct(s, warm) || aiAct(s, cool)
        return { s, A, B, C, D, warm, cool, textFrom, stepOnce }
    }
    {
        const { s, A, C, D, textFrom, stepOnce } = buildExam15('exam15', 'main')
        check('考题15：A 2血、攻击范围覆盖C/D，C装备藤甲、D装备仁王盾，手牌为火杀/雷杀/红色普通杀/闪',
            A.hp === 2 && A.hand.length === 4
            && getAttackRange(A, C, s.generals).inRange && getAttackRange(A, D, s.generals).inRange
            && C.equip.armor?.name === EquipmentCardName.VINE
            && D.equip.armor?.name === EquipmentCardName.NIOH_SHIELD
            && A.hand.some((c: any) => c.name === BasicCardName.FIRE_SLASH && c.suit === CardSuit.HEART)
            && A.hand.some((c: any) => c.name === BasicCardName.THUNDER_SLASH)
            && A.hand.some((c: any) => c.name === BasicCardName.ATTACK && c.suit === CardSuit.DIAMOND)
            && A.hand.some((c: any) => c.name === BasicCardName.DODGE),
            { aHand: A.hand.map((c: any) => `${c.name}${c.suit}${c.value}`), cArmor: C.equip.armor?.name, dArmor: D.equip.armor?.name })
        const at = s.log.length
        for (let i = 0; i < 12 && s.activeGeneralIndex === 1; i++) {
            if (!stepOnce()) break
        }
        const log = textFrom(at)
        check('考题15：优先用火杀打藤甲C（引燃+1，C 3→1血），不把普通杀/雷杀浪费在D的仁王盾上',
            log.includes('【关羽】对【张飞】使用了♥4【火杀】')
            && log.includes('【张飞】的【藤甲】被火焰引燃，伤害+1')
            && log.includes('【张飞】受到 2 点伤害，剩余 1/4')
            && C.hp === 1 && D.hp === 3
            && !log.includes('使用了♦7【杀】') && !log.includes('使用了♠4【雷杀】'),
            { log, cHp: C.hp, dHp: D.hp })
        check('考题15：主分支回合结束手牌上限2，留【雷杀】+【闪】，弃红色普通杀♦7',
            log.includes('【关羽】弃置了 1 张牌：♦7【杀】')
            && A.hand.length === 2
            && A.hand.some((c: any) => c.name === BasicCardName.THUNDER_SLASH)
            && A.hand.some((c: any) => c.name === BasicCardName.DODGE)
            && !A.hand.some((c: any) => c.name === BasicCardName.ATTACK)
            && !A.hand.some((c: any) => c.name === BasicCardName.FIRE_SLASH),
            { log, aHand: A.hand.map((c: any) => c.name) })
    }
    {
        const { s, A, C, D, textFrom, stepOnce } = buildExam15('exam15-d', 'focusD')
        const at = s.log.length
        for (let i = 0; i < 12 && s.activeGeneralIndex === 1; i++) {
            if (!stepOnce()) break
        }
        const log = textFrom(at)
        check('考题15对照：C不在攻击范围、只能集火D时，用红色普通杀穿仁王盾，留【火杀】+【闪】弃雷杀',
            log.includes('【关羽】对【夏侯渊】使用了♦7【杀】')
            && log.includes('【夏侯渊】受到 1 点伤害，剩余 2/4')
            && log.includes('【关羽】弃置了 1 张牌：♠4【雷杀】')
            && D.hp === 2 && C.hp === 3
            && A.hand.length === 2
            && A.hand.some((c: any) => c.name === BasicCardName.FIRE_SLASH)
            && A.hand.some((c: any) => c.name === BasicCardName.DODGE)
            && !A.hand.some((c: any) => c.name === BasicCardName.THUNDER_SLASH),
            { log, aHand: A.hand.map((c: any) => c.name), cHp: C.hp, dHp: D.hp })
    }
    {
        const { s, A, C, D, textFrom, stepOnce } = buildExam15('exam15-v', 'variant')
        check('考题15变体：A装备藤甲且本回合已出过杀，手牌为火杀/雷杀/普通杀/闪',
            A.equip.armor?.name === EquipmentCardName.VINE
            && s.attackUsedThisTurn === 1
            && A.hand.length === 4
            && C.equip.armor === undefined && D.equip.armor === undefined,
            { armor: A.equip.armor?.name, attackUsed: s.attackUsedThisTurn, aHand: A.hand.map((c: any) => c.name) })
        const at = s.log.length
        for (let i = 0; i < 12 && s.activeGeneralIndex === 1; i++) {
            if (!stepOnce()) break
        }
        const log = textFrom(at)
        check('考题15变体：A装备藤甲时弃牌弃【火杀】【雷杀】，留【普通杀】+【闪】，不把破藤甲的属性杀留手里',
            log.includes('【关羽】弃置了 2 张牌')
            && log.includes('♥4【火杀】') && log.includes('♠4【雷杀】')
            && A.hand.length === 2
            && A.hand.some((c: any) => c.name === BasicCardName.ATTACK)
            && A.hand.some((c: any) => c.name === BasicCardName.DODGE)
            && !A.hand.some((c: any) => c.name === BasicCardName.FIRE_SLASH)
            && !A.hand.some((c: any) => c.name === BasicCardName.THUNDER_SLASH),
            { log, aHand: A.hand.map((c: any) => c.name) })
    }
}

// 考题16 欢乐成双：手牌保留几张【闪】
//   主分支：座次同题14（0=D 1=A 2=B 3=C），A 2血持【闪、闪、桃、杀】，B 4血，C 3血，D 2血；
//   C、D 各持一张【杀】且攻击范围覆盖 A。A 出牌阶段无合适动作，弃牌到上限2：
//   应留【闪】+【桃】，弃第二张【闪】和【杀】（低血时桃的容错高于第二张闪）。
//   变体：单挑阶段 A 4血，手牌【闪、闪、桃×4】；敌方装备【诸葛连弩】、手牌3张【杀】+【乐不思蜀】。
//   应留【闪、闪、桃、桃】，弃两张多余的【桃】，不能因为手里有闪就弃光闪。
// ─────────────────────────────────────────────────────────────
{
    const buildExam16 = (prefix: string, mode: 'main' | 'variant') => {
        const s = createPairMatch(Faction.WARM, 4716, false, false, undefined, undefined, true, 'classic2013')
        ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题16 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) => {
            const def = getGeneralById(g.generalId)!
            const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
            inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            return inst
        })
        // 0=D(敌) 1=A(我/暖) 2=B(队友/暖) 3=C(敌)
        const [D, A, B, C] = s.generals
        s.generals.forEach((g: any) => {
            g.hand = []
            g.hp = 3
            g.maxHp = 4
            g.equip = {}
            g.hasActed = false
            g.chained = false
            g.judgeZone = []
            g.alive = true
        })
        if (mode === 'variant') {
            B.alive = false
            C.alive = false
            A.hp = 4
            A.hand = [
                card(`${prefix}-dodge1`, BasicCardName.DODGE, CardSuit.HEART, 2),
                card(`${prefix}-dodge2`, BasicCardName.DODGE, CardSuit.DIAMOND, 3),
                card(`${prefix}-peach1`, BasicCardName.PEACH, CardSuit.HEART, 4),
                card(`${prefix}-peach2`, BasicCardName.PEACH, CardSuit.DIAMOND, 5),
                card(`${prefix}-peach3`, BasicCardName.PEACH, CardSuit.HEART, 6),
                card(`${prefix}-peach4`, BasicCardName.PEACH, CardSuit.DIAMOND, 7),
            ]
            D.hp = 4
            D.equip.weapon = card(`${prefix}-d-crossbow`, EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
            D.hand = [
                card(`${prefix}-d-slash1`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
                card(`${prefix}-d-slash2`, BasicCardName.ATTACK, CardSuit.CLUB, 8),
                card(`${prefix}-d-slash3`, BasicCardName.ATTACK, CardSuit.SPADE, 9),
                card(`${prefix}-d-le`, TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
                    CardCategory.TRICK, { trickType: 'delayed' }),
            ]
            rememberCards(s, 0, D.hand, '已知')
        } else {
            A.hp = 2
            B.hp = 4
            C.hp = 3
            D.hp = 2
            A.hand = [
                card(`${prefix}-a-dodge1`, BasicCardName.DODGE, CardSuit.HEART, 2),
                card(`${prefix}-a-dodge2`, BasicCardName.DODGE, CardSuit.DIAMOND, 3),
                card(`${prefix}-a-peach`, BasicCardName.PEACH, CardSuit.HEART, 4),
                card(`${prefix}-a-slash`, BasicCardName.ATTACK, CardSuit.CLUB, 7),
            ]
            C.equip.weapon = card(`${prefix}-c-weapon`, EquipmentCardName.DOUBLE_SWORDS, CardSuit.SPADE, 2,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
            C.hand = [card(`${prefix}-c-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 7)]
            D.hand = [card(`${prefix}-d-slash`, BasicCardName.ATTACK, CardSuit.CLUB, 8)]
            rememberCards(s, 3, C.hand, '已知')
            rememberCards(s, 0, D.hand, '已知')
        }
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.DISCARD
        s.activeGeneralIndex = 1
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        return { s, A, B, C, D, warm, cool, textFrom }
    }
    {
        const { s, A, B, C, D, warm, textFrom } = buildExam16('exam16', 'main')
        check('考题16：A 2血持【闪、闪、桃、杀】，B 4血，C/D 有杀且攻击范围覆盖A，手牌上限2',
            A.hp === 2 && B.hp === 4 && C.hp === 3 && D.hp === 2
            && getHandLimit(A) === 2
            && A.hand.length === 4
            && A.hand.filter((c: any) => c.name === BasicCardName.DODGE).length === 2
            && A.hand.some((c: any) => c.name === BasicCardName.PEACH)
            && A.hand.some((c: any) => c.name === BasicCardName.ATTACK)
            && C.hand.some((c: any) => c.name === BasicCardName.ATTACK)
            && D.hand.some((c: any) => c.name === BasicCardName.ATTACK)
            && getAttackRange(C, A, s.generals).inRange && getAttackRange(D, A, s.generals).inRange,
            { aHand: A.hand.map((c: any) => c.name), cRange: getAttackRange(C, A, s.generals).inRange, dRange: getAttackRange(D, A, s.generals).inRange })
        const at = s.log.length
        const acted = aiAct(s, warm)
        const log = textFrom(at)
        check('考题16：主分支留【闪】+【桃】，弃置第二张【闪】和【杀】',
            acted && log.includes('【关羽】弃置了 2 张牌')
            && A.hand.length === 2
            && A.hand.filter((c: any) => c.name === BasicCardName.DODGE).length === 1
            && A.hand.some((c: any) => c.name === BasicCardName.PEACH)
            && !A.hand.some((c: any) => c.name === BasicCardName.ATTACK)
            && s.discard.filter((c: any) => c.name === BasicCardName.DODGE).length === 1
            && s.discard.some((c: any) => c.name === BasicCardName.ATTACK)
            && !s.discard.some((c: any) => c.name === BasicCardName.PEACH),
            { log, aHand: A.hand.map((c: any) => c.name), discard: s.discard.map((c: any) => c.name) })
    }
    {
        const { s, A, B, C, D, warm, textFrom } = buildExam16('exam16-v', 'variant')
        check('考题16变体：单挑阶段 A 4血持【闪、闪、桃×4】，敌方诸葛连弩+3张杀+手牌【乐不思蜀】，手牌上限4',
            A.alive && D.alive && !B.alive && !C.alive
            && A.hp === 4 && getHandLimit(A) === 4
            && A.hand.filter((c: any) => c.name === BasicCardName.DODGE).length === 2
            && A.hand.filter((c: any) => c.name === BasicCardName.PEACH).length === 4
            && D.equip.weapon?.name === EquipmentCardName.CROSSBOW
            && D.hand.filter((c: any) => c.name === BasicCardName.ATTACK).length === 3
            && D.hand.some((c: any) => c.name === TrickCardName.OVERINDULGENCE),
            { aHand: A.hand.map((c: any) => c.name), dWeapon: D.equip.weapon?.name, dHand: D.hand.map((c: any) => c.name) })
        const at = s.log.length
        const acted = aiAct(s, warm)
        const log = textFrom(at)
        check('考题16变体：留【闪、闪、桃、桃】，弃两张多余的【桃】，不因手里有闪就把闪弃光',
            acted && log.includes('【关羽】弃置了 2 张牌')
            && A.hand.length === 4
            && A.hand.filter((c: any) => c.name === BasicCardName.DODGE).length === 2
            && A.hand.filter((c: any) => c.name === BasicCardName.PEACH).length === 2
            && s.discard.filter((c: any) => c.name === BasicCardName.PEACH).length === 2
            && s.discard.filter((c: any) => c.name === BasicCardName.DODGE).length === 0,
            { log, aHand: A.hand.map((c: any) => c.name), discard: s.discard.map((c: any) => c.name) })
    }
}

// 考题17 欢乐成双：A 2血、B 1血无防御牌，A 已出过【杀】，手牌【桃、桃、无懈可击、杀、闪】
//   座次同题14：0=D(敌) 1=A(我) 2=B(队友) 3=C(敌)。
//   出牌阶段应吃一张【桃】回复至 3 血（手牌上限升到 3），再弃【闪】，留【桃、无懈可击、杀】；
//   不能不吃桃而在 2 血上限下弃掉无懈/杀/闪去留两张桃。
// ─────────────────────────────────────────────────────────────
{
    const buildExam17 = (prefix: string) => {
        const s = createPairMatch(Faction.COOL, 4717, false, false, undefined, undefined, true, 'classic2013')
        ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题17 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) => {
            const def = getGeneralById(g.generalId)!
            const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
            inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            return inst
        })
        const [D, A, B, C] = s.generals
        s.generals.forEach((g: any) => {
            g.hand = []
            g.hp = 3
            g.maxHp = 4
            g.equip = {}
            g.hasActed = false
            g.chained = false
            g.judgeZone = []
            g.alive = true
        })
        A.hp = 2
        B.hp = 1
        C.hp = 3
        D.hp = 3
        A.hand = [
            card(`${prefix}-a-peach1`, BasicCardName.PEACH, CardSuit.HEART, 3),
            card(`${prefix}-a-peach2`, BasicCardName.PEACH, CardSuit.DIAMOND, 4),
            card(`${prefix}-a-negate`, TrickCardName.NEGATE, CardSuit.SPADE, 11, CardCategory.TRICK),
            card(`${prefix}-a-slash`, BasicCardName.ATTACK, CardSuit.CLUB, 7),
            card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        ]
        B.hand = []
        C.hand = []
        D.hand = []
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 1
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 1
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        return { s, A, B, C, D, warm, textFrom }
    }
    {
        const { s, A, B, C, D, warm, textFrom } = buildExam17('exam17')
        const keys = listPlayOptions(s, warm).map((o) => o.key)
        check('考题17：A 2血、B 1血无防御牌，A 已出杀，手牌【桃、桃、无懈可击、杀、闪】，手牌上限2',
            A.hp === 2 && B.hp === 1 && C.hp === 3 && D.hp === 3
            && B.hand.length === 0
            && s.attackUsedThisTurn === 1
            && getHandLimit(A) === 2
            && A.hand.length === 5
            && A.hand.filter((c: any) => c.name === BasicCardName.PEACH).length === 2
            && A.hand.some((c: any) => c.name === TrickCardName.NEGATE)
            && A.hand.some((c: any) => c.name === BasicCardName.ATTACK)
            && A.hand.some((c: any) => c.name === BasicCardName.DODGE)
            && keys.includes('peach'),
            { aHand: A.hand.map((c: any) => c.name), keys })
        const at = s.log.length
        const acted = aiAct(s, warm)
        const actionLog = textFrom(at)
        check('考题17：出牌阶段吃一张【桃】回复至 3 血，手牌剩 4 张',
            acted && A.hp === 3 && A.hand.length === 4
            && actionLog.includes('【关羽】使用♥3【桃】，回复至 3/4')
            && A.hand.filter((c: any) => c.name === BasicCardName.PEACH).length === 1,
            { actionLog, aHp: A.hp, aHand: A.hand.map((c: any) => c.name) })
        for (let i = 0; i < 8 && s.activeGeneralIndex === 1 && s.phase === GamePhase.PLAYING; i++) {
            if (!aiAct(s, warm)) break
        }
        const endLog = textFrom(at)
        check('考题17：弃牌阶段弃【闪】，留【桃、无懈可击、杀】',
            endLog.includes('【关羽】弃置了 1 张牌：♦6【闪】')
            && A.hp === 3 && A.hand.length === 3
            && A.hand.filter((c: any) => c.name === BasicCardName.PEACH).length === 1
            && A.hand.some((c: any) => c.name === TrickCardName.NEGATE)
            && A.hand.some((c: any) => c.name === BasicCardName.ATTACK)
            && !A.hand.some((c: any) => c.name === BasicCardName.DODGE),
            { endLog, aHp: A.hp, aHand: A.hand.map((c: any) => c.name), discard: s.discard.map((c: any) => c.name) })
    }
}

// 考题18 欢乐成双：A 濒死（0血），B3，C2，D3；A 手牌【桃、酒、闪】，B 无桃
//   座次同题14：0=D(敌) 1=A(我) 2=B(队友) 3=C(敌)。
//   常规：用【酒】自救、保留【桃】（桃还能出牌阶段抬血与手牌上限）。
//   变体：A 有【杀】且射程覆盖无【闪】的 2 血敌人，需留【酒】加伤才够击杀 ⇒ 优先用【桃】自救、留【酒】。
// ─────────────────────────────────────────────────────────────
{
    const buildExam18 = (prefix: string, variant: boolean) => {
        const s = createPairMatch(Faction.COOL, 4718, false, false, undefined, undefined, true, 'classic2013')
        ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题18 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) => {
            const def = getGeneralById(g.generalId)!
            const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
            inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            return inst
        })
        const [D, A, B, C] = s.generals
        s.generals.forEach((g: any) => {
            g.hand = []
            g.hp = 3
            g.maxHp = 4
            g.equip = {}
            g.hasActed = false
            g.chained = false
            g.judgeZone = []
            g.alive = true
        })
        A.hp = 0
        B.hp = 3
        C.hp = 2
        D.hp = 3
        A.hand = [
            card(`${prefix}-a-peach`, BasicCardName.PEACH, CardSuit.HEART, 3),
            card(`${prefix}-a-wine`, BasicCardName.WINE, CardSuit.SPADE, 3),
            card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        ]
        if (variant) {
            A.hand.push(card(`${prefix}-a-slash`, BasicCardName.ATTACK, CardSuit.CLUB, 7))
            A.equip.weapon = card(`${prefix}-a-weapon`, EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
            rememberCards(s, 3, [], '已知')
            rememberCards(s, 0, [], '已知')
        }
        B.hand = []
        C.hand = []
        D.hand = []
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 0
        s.activePlayerFaction = Faction.COOL
        s.attackUsedThisTurn = 0
        s.negateWindow = undefined
        s.pendingResponseQueue = [{
            type: ResponseType.PEACH_SAVE_ASK,
            targetGeneralIndex: 1,
            context: {
                dyingGeneralIndex: 1,
                attackerGeneralIndex: 0,
                remainingAskers: [2, 3, 0],
                neededHp: 1,
                dyingFromDamage: true,
            },
        } as any]
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        return { s, A, B, C, D, warm, textFrom }
    }
    {
        const { s, A, C, warm, textFrom } = buildExam18('exam18', false)
        const at = s.log.length
        takeRespondTrace()
        const acted = aiRespond(s, warm)
        const trace = takeRespondTrace()
        const actionLog = textFrom(at)
        check('考题18：A 濒死 0 血，手牌【桃、酒、闪】且无酒杀击杀机会，优先用【酒】自救并保留【桃】',
            acted && A.hp === 1
            && actionLog.includes('【关羽】使用【酒】，【关羽】回复至 1/4')
            && A.hand.some((c: any) => c.name === BasicCardName.PEACH)
            && A.hand.some((c: any) => c.name === BasicCardName.DODGE)
            && !A.hand.some((c: any) => c.name === BasicCardName.WINE)
            && s.discard.some((c: any) => c.name === BasicCardName.WINE)
            && (trace?.meta as any)?.chosenMethod === '酒'
            && s.pendingResponseQueue.length === 0,
            { actionLog, aHp: A.hp, aHand: A.hand.map((c: any) => c.name), trace: trace?.chosen })
        check('考题18：主分支夹具 C 2血且 A 无武器，酒杀不构成击杀',
            C.hp === 2 && !A.equip.weapon, { cHp: C.hp, weapon: A.equip.weapon?.name })
    }
    {
        const { s, A, C, warm, textFrom } = buildExam18('exam18v', true)
        const at = s.log.length
        const rangeOk = getAttackRange(A, C, s.generals).inRange
        const dodgeChance = handDodgeChance(s, warm, 3)
        takeRespondTrace()
        const acted = aiRespond(s, warm)
        const trace = takeRespondTrace()
        const actionLog = textFrom(at)
        check('考题18变体：A 有【杀】且射程覆盖无【闪】的 2 血敌人，优先用【桃】自救并保留【酒】',
            rangeOk && dodgeChance === 0
            && acted && A.hp === 1
            && actionLog.includes('【关羽】使用【桃】，【关羽】回复至 1/4')
            && A.hand.some((c: any) => c.name === BasicCardName.WINE)
            && A.hand.some((c: any) => c.name === BasicCardName.ATTACK)
            && A.hand.some((c: any) => c.name === BasicCardName.DODGE)
            && !A.hand.some((c: any) => c.name === BasicCardName.PEACH)
            && s.discard.some((c: any) => c.name === BasicCardName.PEACH)
            && (trace?.meta as any)?.chosenMethod === '桃'
            && s.pendingResponseQueue.length === 0,
            { rangeOk, dodgeChance, actionLog, aHp: A.hp, aHand: A.hand.map((c: any) => c.name), trace: trace?.chosen })
    }
}

// 考题19 欢乐成双：A3、B3、C1、D4，A 出牌阶段手牌【桃园结义、闪、桃】
//   座次同题14：0=D(敌) 1=A(我) 2=B(队友) 3=C(敌)。
//   虽然己方回复人数 2 > 敌方 1，但会把 1 血集火目标 C 抬到 2 血、脱离击杀线，应保留桃园结义。
//   对照：A2/B2/C1/D4 同样不能因回复人数占优而救 C；敌方满血、己方多人受伤时才应开桃园。
// ─────────────────────────────────────────────────────────────
{
    const buildExam19 = (prefix: string, hps: { A: number; B: number; C: number; D: number }, withDodge = true) => {
        const s = createPairMatch(Faction.COOL, 4719, false, false, undefined, undefined, true, 'classic2013')
        ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题19 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) => {
            const def = getGeneralById(g.generalId)!
            const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
            inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            return inst
        })
        const [D, A, B, C] = s.generals
        const hpByIndex = [hps.D, hps.A, hps.B, hps.C]
        s.generals.forEach((g: any, i: number) => {
            g.hand = []
            g.hp = hpByIndex[i]
            g.maxHp = 4
            g.equip = {}
            g.hasActed = false
            g.chained = false
            g.judgeZone = []
            g.alive = true
        })
        A.hand = [
            card(`${prefix}-a-garden`, TrickCardName.PEACH_GARDEN, CardSuit.HEART, 1, CardCategory.TRICK),
            card(`${prefix}-a-peach`, BasicCardName.PEACH, CardSuit.HEART, 3),
        ]
        if (withDodge) {
            A.hand.splice(1, 0, card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 6))
        }
        B.hand = []
        C.hand = []
        D.hand = []
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 1
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        return { s, A, B, C, D, warm, textFrom }
    }
    {
        const { s, A, B, C, D, warm, textFrom } = buildExam19('exam19', { A: 3, B: 3, C: 1, D: 4 })
        const keysBefore = listPlayOptions(s, warm).map((o) => o.key)
        const at = s.log.length
        aiAct(s, warm)
        const actionLog = textFrom(at)
        check('考题19：A3/B3/C1/D4 持【桃园结义、闪、桃】，不因己方回复人数占优就开桃园（C 1→2 脱离击杀线）',
            A.hp === 3 && B.hp === 3 && C.hp === 1 && D.hp === 4
            && !keysBefore.includes('peach_garden')
            && actionLog.includes('【关羽】回合结束')
            && !actionLog.includes('桃园结义')
            && A.hand.some((c: any) => c.name === TrickCardName.PEACH_GARDEN),
            { keysBefore, actionLog, hp: [A.hp, B.hp, C.hp, D.hp], aHand: A.hand.map((c: any) => c.name) })
    }
    {
        const { s, A, B, C, D, warm, textFrom } = buildExam19('exam19-edge', { A: 2, B: 2, C: 1, D: 4 }, false)
        const keysBefore = listPlayOptions(s, warm).map((o) => o.key)
        const at = s.log.length
        aiAct(s, warm)
        const actionLog = textFrom(at)
        check('考题19对照：A2/B2/C1/D4 即使己方伤得更重，也不把 1 血集火目标 C 抬回 2 血',
            !keysBefore.includes('peach_garden')
            && !actionLog.includes('桃园结义')
            && A.hand.some((c: any) => c.name === TrickCardName.PEACH_GARDEN)
            && A.hand.length === 2
            && A.hp === 2 && B.hp === 2 && C.hp === 1 && D.hp === 4,
            { keysBefore, actionLog, hp: [A.hp, B.hp, C.hp, D.hp], aHand: A.hand.map((c: any) => c.name) })
    }
    {
        const { s, A, B, C, D, warm, textFrom } = buildExam19('exam19-ok', { A: 3, B: 3, C: 4, D: 4 })
        const keysBefore = listPlayOptions(s, warm).map((o) => o.key)
        const at = s.log.length
        aiAct(s, warm)
        const actionLog = textFrom(at)
        check('考题19对照：敌方满血、己方多人受伤时仍应使用桃园结义回复队友',
            keysBefore.includes('peach_garden')
            && actionLog.includes('桃园结义')
            && !A.hand.some((c: any) => c.name === TrickCardName.PEACH_GARDEN)
            && s.pendingResponseQueue
                .filter((p: any) => p.type === ResponseType.PEACH_GARDEN_HEAL)
                .map((p: any) => p.targetGeneralIndex)
                .sort().join(',') === '1,2',
            {
                keysBefore, actionLog, aHand: A.hand.map((c: any) => c.name),
                healTargets: s.pendingResponseQueue
                    .filter((p: any) => p.type === ResponseType.PEACH_GARDEN_HEAL)
                    .map((p: any) => p.targetGeneralIndex),
            })
    }
}

// 考题20 欢乐成双：A3、B4、C2、D3，B 出牌阶段手牌【万箭齐发、闪】
//   座次同题14：0=D(敌) 1=A(队友/暖) 2=B(我/暖) 3=C(敌)。
//   A、C 已知无【闪】，D 有【闪】；D 还握【酒】【杀】，下轮能把 2 血 A 补死。
//   使用万箭齐发后 A 3→2 进入敌方补刀线，C 2→1 却未死且马上行动；
//   表面「敌方受伤 1 人、己方受伤 1 人」，仍应保留【万箭齐发】。
//   对照：A 有【闪】不会掉血、敌方净掉 1 血时，仍应正常使用万箭齐发。
// ─────────────────────────────────────────────────────────────
{
    const buildExam20 = (prefix: string, opts: { extraCard?: boolean; safe?: boolean } = {}) => {
        const s = createPairMatch(Faction.COOL, 4720, false, false, undefined, undefined, true, 'classic2013')
        ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题20 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) => {
            const def = getGeneralById(g.generalId)!
            const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
            inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            return inst
        })
        const [D, A, B, C] = s.generals
        s.generals.forEach((g: any) => {
            g.hand = []
            g.hp = 4
            g.maxHp = 4
            g.equip = {}
            g.hasActed = false
            g.chained = false
            g.judgeZone = []
            g.alive = true
        })
        A.hp = 3
        B.hp = 4
        C.hp = 2
        D.hp = 3
        // A 已行动、D 已行动；轮到 B，C 马上行动
        A.hasActed = true
        D.hasActed = true

        const dDodge = card(`${prefix}-d-dodge`, BasicCardName.DODGE, CardSuit.HEART, 2)
        const cSlash = card(`${prefix}-c-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 8)
        const dWine = card(`${prefix}-d-wine`, BasicCardName.WINE, CardSuit.SPADE, 3)
        const dSlash = card(`${prefix}-d-slash`, BasicCardName.ATTACK, CardSuit.CLUB, 9)
        if (opts.safe) {
            A.hand = [card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 6)]
            C.hand = [cSlash]
            D.hand = [dDodge]
            rememberCards(s, 3, [cSlash], '已知')
            rememberCards(s, 0, [dDodge], '已知')
        } else {
            A.hand = []
            C.hand = [cSlash]
            D.hand = [dDodge, dWine, dSlash]
            rememberCards(s, 3, [cSlash], '已知')
            rememberCards(s, 0, [dDodge, dWine, dSlash], '已知')
        }
        const arrows = card(`${prefix}-b-arrows`, TrickCardName.ARROWS, CardSuit.HEART, 1, CardCategory.TRICK)
        B.hand = [
            arrows,
            card(`${prefix}-b-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 7),
        ]
        if (opts.extraCard) {
            B.hand.push(card(`${prefix}-b-extra`, BasicCardName.DODGE, CardSuit.DIAMOND, 8))
        }
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 2
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        return { s, A, B, C, D, warm, textFrom }
    }
    {
        const { s, A, B, C, D, warm, textFrom } = buildExam20('exam20')
        const dodgeOk = handDodgeChance(s, warm, 1) === 0 && handDodgeChance(s, warm, 3) === 0
            && handDodgeChance(s, warm, 0) === 1
        const finishLine = predictEnemyTurn(s, warm, 0, 1).damage >= 2
        const keysBefore = listPlayOptions(s, warm).map((o) => o.key)
        const at = s.log.length
        aiAct(s, warm)
        const actionLog = textFrom(at)
        check('考题20：敌我伤害人数相等且 A 会被压进敌方补刀线时，B 保留【万箭齐发】',
            dodgeOk && finishLine
            && !keysBefore.includes('arrows')
            && actionLog.includes('【马超】回合结束')
            && !actionLog.includes('万箭齐发')
            && A.hp === 3 && B.hp === 4 && C.hp === 2 && D.hp === 3
            && B.hand.some((c: any) => c.name === TrickCardName.ARROWS),
            {
                dodgeOk, finishLine, keysBefore, actionLog,
                hp: [A.hp, B.hp, C.hp, D.hp], bHand: B.hand.map((c: any) => c.name),
            })
    }
    {
        const { s, A, B, C, D, warm, textFrom } = buildExam20('exam20-hand3', { extraCard: true })
        const keysBefore = listPlayOptions(s, warm).map((o) => o.key)
        const at = s.log.length
        aiAct(s, warm)
        const actionLog = textFrom(at)
        check('考题20：多一张手牌也不以人数对等为由对补刀线内的队友放【万箭齐发】',
            !keysBefore.includes('arrows')
            && !actionLog.includes('万箭齐发')
            && A.hp === 3 && B.hp === 4 && C.hp === 2 && D.hp === 3
            && B.hand.some((c: any) => c.name === TrickCardName.ARROWS),
            {
                keysBefore, actionLog,
                hp: [A.hp, B.hp, C.hp, D.hp], bHand: B.hand.map((c: any) => c.name),
            })
    }
    {
        const { s, A, B, C, D, warm, textFrom } = buildExam20('exam20-safe', { safe: true })
        const keysBefore = listPlayOptions(s, warm).map((o) => o.key)
        const at = s.log.length
        aiAct(s, warm)
        const actionLog = textFrom(at)
        check('考题20对照：A 有【闪】不会掉血、敌方净掉 1 血时，B 正常使用【万箭齐发】',
            keysBefore.includes('arrows')
            && actionLog.includes('万箭齐发')
            && !B.hand.some((c: any) => c.name === TrickCardName.ARROWS)
            && s.pendingResponseQueue.length > 0
            && A.hp === 3 && B.hp === 4 && C.hp === 2 && D.hp === 3,
            {
                keysBefore, actionLog, pending: s.pendingResponseQueue.length,
                hp: [A.hp, B.hp, C.hp, D.hp], bHand: B.hand.map((c: any) => c.name),
            })
    }
}

// 考题21 欢乐成双：A2、B2、C3、D3，B 出牌阶段手牌【五谷丰登、杀、闪、桃】
//   座次同题14：0=D(敌) 1=A(队友/暖) 2=B(我/暖) 3=C(敌)，结算顺序 B→C→D→A。
//   2v2 各拿 2 张时，B 支付五谷消耗 1 张，己方净增 1、敌方净增 2，敌方牌差多赚 1；
//   且敌人 C/D 先于 A 选牌，不能用“各拿一张所以不亏”就开五谷，应保留。
//   对照：3 名己方存活 vs 1 名敌人存活，支付 1 张后己方净增 2 > 敌方净增 1，仍应使用。
// ─────────────────────────────────────────────────────────────
{
    const blankExam21General = (id: string, playerId: string, faction: Faction, role: SeatRole) => {
        const def = getGeneralById(id)!
        const inst = createGeneralInstance(def, playerId, faction, role)
        inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
        return inst
    }
    const buildExam21Pair = (prefix: string, attackUsed = 0) => {
        const s = createPairMatch(Faction.COOL, 4721, false, false, undefined, undefined, true, 'classic2013')
        ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题21 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) =>
            blankExam21General(g.generalId, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A))
        const [D, A, B, C] = s.generals
        s.generals.forEach((g: any) => {
            g.hand = []
            g.hp = 4
            g.maxHp = 4
            g.equip = {}
            g.hasActed = false
            g.chained = false
            g.judgeZone = []
            g.alive = true
        })
        A.hp = 2
        B.hp = 2
        C.hp = 3
        D.hp = 3
        A.hasActed = true
        D.hasActed = true
        rememberCards(s, 1, [], '已知')
        rememberCards(s, 3, [], '已知')
        rememberCards(s, 0, [], '已知')
        const harvest = card(`${prefix}-b-harvest`, TrickCardName.HARVEST, CardSuit.HEART, 3, CardCategory.TRICK)
        B.hand = [
            harvest,
            card(`${prefix}-b-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card(`${prefix}-b-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 6),
            card(`${prefix}-b-peach`, BasicCardName.PEACH, CardSuit.HEART, 3),
        ]
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 2
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = attackUsed
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.deck = [
            card(`${prefix}-top-0`, BasicCardName.PEACH, CardSuit.HEART, 4),
            card(`${prefix}-top-1`, BasicCardName.ATTACK, CardSuit.SPADE, 8),
            card(`${prefix}-top-2`, BasicCardName.DODGE, CardSuit.DIAMOND, 7),
            card(`${prefix}-top-3`, BasicCardName.ATTACK, CardSuit.CLUB, 9),
            ...Array.from({ length: 16 }, (_, i) =>
                card(`${prefix}-deck${i}`, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1)),
        ]
        const warm = s.factionPlayerIds[Faction.WARM]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        return { s, A, B, C, D, warm, harvest, textFrom }
    }
    {
        const { s, B, warm } = buildExam21Pair('exam21')
        const keysBefore = listPlayOptions(s, warm).map((o) => o.key)
        check('考题21：2v2 各拿 2 张且己方要支付五谷本身，B 不报价【五谷丰登】',
            keysBefore.includes('slash')
            && !keysBefore.includes('harvest')
            && B.hand.some((c: any) => c.name === TrickCardName.HARVEST),
            { keysBefore, bHand: B.hand.map((c: any) => c.name) })
    }
    {
        const { s, A, B, C, D, warm, harvest, textFrom } = buildExam21Pair('exam21-run', 1)
        const at = s.log.length
        let acted = false
        for (let i = 0; i < 6 && s.activeGeneralIndex === 2
            && s.turnPhase === TurnPhase.ACTION && s.phase === GamePhase.PLAYING; i++) {
            acted = aiAct(s, warm) || acted
        }
        const actionLog = textFrom(at)
        check('考题21：B 宁可出桃/结束回合也不使用五谷丰登，保留五谷（不因敌我拿牌数相等就开）',
            acted
            && actionLog.includes('【马超】回合结束')
            && !actionLog.includes('五谷丰登')
            && !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.HARVEST_PICK)
            && B.hand.some((c: any) => c.id === harvest.id)
            && A.hp === 2 && C.hp === 3 && D.hp === 3,
            {
                actionLog, pending: queue(s),
                hp: [A.hp, B.hp, C.hp, D.hp], bHand: B.hand.map((c: any) => c.name),
            })
    }
    {
        const prefix = 'exam21-good'
        const coolIds = ['xiahouyuan', 'caocao', 'sunquan']
        const warmIds = ['guanyu', 'machao', 'zhangfei']
        const s = build(warmIds, coolIds, 4721)
        const roles: any[] = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B]
        s.generals = [
            ...coolIds.map((id, i) => blankExam21General(id, AI_PLAYER_ID, Faction.COOL, roles[i])),
            ...warmIds.map((id, i) => blankExam21General(id, HUMAN_PLAYER_ID, Faction.WARM, roles[i])),
        ]
        for (const g of s.generals as any[]) {
            g.hand = []
            g.hp = 4
            g.maxHp = 4
            g.equip = {}
            g.hasActed = false
            g.chained = false
            g.judgeZone = []
            g.alive = true
        }
        s.generals[1].alive = false
        s.generals[1].hp = 0
        s.generals[2].alive = false
        s.generals[2].hp = 0
        s.generals[0].hp = 3
        s.generals[3].hp = 2
        s.generals[4].hp = 2
        s.generals[5].hp = 3
        const harvest = card(`${prefix}-harvest`, TrickCardName.HARVEST, CardSuit.HEART, 3, CardCategory.TRICK)
        s.generals[3].hand = [
            harvest,
            card(`${prefix}-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card(`${prefix}-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 6),
            card(`${prefix}-peach`, BasicCardName.PEACH, CardSuit.HEART, 3),
        ]
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 3
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 1
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.log = []
        s.deck = [
            card(`${prefix}-top-0`, BasicCardName.PEACH, CardSuit.HEART, 4),
            card(`${prefix}-top-1`, BasicCardName.ATTACK, CardSuit.SPADE, 8),
            card(`${prefix}-top-2`, BasicCardName.DODGE, CardSuit.DIAMOND, 7),
            card(`${prefix}-top-3`, BasicCardName.ATTACK, CardSuit.CLUB, 9),
        ]
        const warm = s.factionPlayerIds[Faction.WARM]
        const keysBefore = listPlayOptions(s, warm).map((o) => o.key)
        const at = s.log.length
        let acted = false
        for (let i = 0; i < 4 && s.activeGeneralIndex === 3; i++) {
            acted = aiAct(s, warm) || acted
            if (s.pendingResponseQueue.length > 0) break
        }
        const actionLog = s.log.slice(at).map((l: any) => l.text).join(' | ')
        const picks = s.pendingResponseQueue
            .filter((p: any) => p.type === ResponseType.HARVEST_PICK)
            .map((p: any) => p.targetGeneralIndex)
        check('考题21对照：己方 3 人存活对 1 名敌人（支付 1 张后仍净多 1 张）时，仍应使用【五谷丰登】',
            keysBefore.includes('harvest')
            && acted
            && actionLog.includes('五谷丰登')
            && !s.generals[3].hand.some((c: any) => c.id === harvest.id)
            && picks.join(',') === '3,4,5,0',
            { keysBefore, actionLog, picks, bHand: s.generals[3].hand.map((c: any) => c.name) })
    }
}

// 考题22 欢乐成双：0=D(敌) 1=A(主/暖) 2=B(队友/暖) 3=C(敌)，A3/B3/C3/D3；
//   C 装备【青釭剑】，D 装备【方天画戟】【八卦阵】；A 出牌阶段手牌【借刀杀人、杀、闪】。
//   应对 C 使用【借刀杀人】并指定 D：C 不出杀则【青釭剑】交给 A；C 有杀时也放弃出杀交出【青釭剑】，
//   因为 D 是同队队友，不能为保武器砍队友（即使青釭剑克制 D 的八卦阵）。
//   D 也有武器，但 A 当前手牌不满足【方天画戟】最后一张手牌为【杀】的特效条件，
//   按我方拿到武器后的实际用途估价，青釭剑（克制 D 的八卦阵）比方天画戟更有用。
// ─────────────────────────────────────────────────────────────
{
    const blankExam22General = (id: string, playerId: string, faction: Faction, role: SeatRole) => {
        const def = getGeneralById(id)!
        const inst = createGeneralInstance(def, playerId, faction, role)
        inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
        return inst
    }
    const buildExam22Pair = (prefix: string, cHasSlash = false) => {
        const s = createPairMatch(Faction.COOL, 4722, false, false, undefined, undefined, true, 'classic2013')
        ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题22 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) =>
            blankExam22General(g.generalId, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A))
        const [D, A, B, C] = s.generals
        s.generals.forEach((g: any) => {
            g.hand = []
            g.hp = 4
            g.maxHp = 4
            g.equip = {}
            g.hasActed = false
            g.chained = false
            g.judgeZone = []
            g.alive = true
        })
        A.hp = 3
        B.hp = 3
        C.hp = 3
        D.hp = 3
        C.equip.weapon = card(`${prefix}-c-qinggang`, EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
        D.equip.weapon = card(`${prefix}-d-fangtian`, EquipmentCardName.FANGTIAN_HALBERD, CardSuit.DIAMOND, 12,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 4 })
        D.equip.armor = card(`${prefix}-d-bagua`, EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
        const borrow = card(`${prefix}-a-borrow`, TrickCardName.BORROW_SWORD, CardSuit.CLUB, 12, CardCategory.TRICK)
        A.hand = [
            borrow,
            card(`${prefix}-a-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        ]
        const cSlash = card(`${prefix}-c-slash`, BasicCardName.ATTACK, CardSuit.CLUB, 9)
        C.hand = cHasSlash ? [cSlash] : []
        D.hand = []
        B.hand = []
        rememberCards(s, 0, [], '已知')
        rememberCards(s, 2, [], '已知')
        rememberCards(s, 3, C.hand, '已知')
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 1
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 1
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        const resolve = () => {
            // 出牌 → 无懈窗口 → 持刀者响应（出杀或交武器），直到借刀杀人结算完毕
            for (let i = 0; i < 12; i++) {
                if (s.negateWindow) {
                    const a = aiAct(s, warm)
                    const b = aiAct(s, cool)
                    if (!a && !b) negateWindowTimeout(s)
                    continue
                }
                if (s.pendingResponseQueue.length > 0) {
                    const pending = s.pendingResponseQueue[0]
                    const owner = s.generals[pending.targetGeneralIndex]?.playerId ?? cool
                    if (!aiAct(s, owner)) break
                    continue
                }
                break
            }
        }
        return { s, A, B, C, D, warm, cool, borrow, cSlash, textFrom, resolve }
    }
    {
        const { s, warm } = buildExam22Pair('exam22-act')
        const opts = listPlayOptions(s, warm)
        const borrowOpt = opts.find((o) => o.key === 'borrow_sword')
        takePlayTrace()
        const acted = aiAct(s, warm)
        const trace = takePlayTrace() as any
        const chosen = trace?.candidates?.find((c: any) => c.chosen)
            ?? trace?.candidates?.find((c: any) => c.key === 'borrow_sword')
        check('考题22：【借刀杀人】报价第一目标为持青釭剑的 C、第二目标为持方天画戟+八卦阵的 D',
            acted && !!borrowOpt && chosen?.act?.targetIndices?.join(',') === '3,0',
            { keys: opts.map((o) => `${o.key}:${o.score}`), act: chosen?.act })
    }
    {
        const { s, A, C, D, warm, textFrom, resolve } = buildExam22Pair('exam22-surrender')
        const at = s.log.length
        const acted = aiAct(s, warm)
        resolve()
        const actionLog = textFrom(at)
        check('考题22：对 C 使用【借刀杀人】指定 D，C 不出杀时把【青釭剑】交给 A（不选 D 交方天画戟）',
            acted
            && actionLog.includes('对【张飞】使用')
            && actionLog.includes('要求对【夏侯渊】出杀')
            && actionLog.includes('【张飞】放弃出杀，将武器')
            && actionLog.includes('【青釭剑】交给【关羽】')
            && !C.equip.weapon
            && D.equip.weapon?.name === EquipmentCardName.FANGTIAN_HALBERD
            && D.equip.armor?.name === EquipmentCardName.EIGHT_TRIGRAMS
            && A.hand.some((c: any) => c.name === EquipmentCardName.QINGGANG_SWORD)
            && !A.hand.some((c: any) => c.name === EquipmentCardName.FANGTIAN_HALBERD),
            {
                actionLog, aHand: A.hand.map((c: any) => c.name),
                cWeapon: C.equip.weapon?.name ?? '无', dWeapon: D.equip.weapon?.name ?? '无',
            })
    }
    {
        const { s, C, D, warm, cSlash, textFrom, resolve } = buildExam22Pair('exam22-slash', true)
        const at = s.log.length
        const acted = aiAct(s, warm)
        resolve()
        const actionLog = textFrom(at)
        check('考题22：C 有【杀】时仍放弃出杀不打队友 D，交出青釭剑给 A',
            acted
            && actionLog.includes('【张飞】放弃出杀，将武器')
            && actionLog.includes('【青釭剑】交给【关羽】')
            && !actionLog.includes('借刀杀人中对【夏侯渊】出了')
            && C.hand.some((c: any) => c.id === cSlash.id)
            && !C.equip.weapon
            && D.equip.weapon?.name === EquipmentCardName.FANGTIAN_HALBERD
            && D.hp === 3,
            {
                actionLog, cHand: C.hand.map((c: any) => c.name), dHp: D.hp,
                cWeapon: C.equip.weapon?.name ?? '无', dWeapon: D.equip.weapon?.name ?? '无',
            })
    }
}

// 考题23 欢乐成双：0=D(敌) 1=A(主/暖) 2=B(队友/暖) 3=C(敌)，A3/B3/C3/D3；
//   B 装备【诸葛连弩】且手里有【杀】；A 出牌阶段手牌【借刀杀人、杀、杀、杀】。
//   A 应对 B 使用【借刀杀人】并指定 C：B 只有一张杀，砍 C 只换 1 点伤害；
//   放弃出杀把诸葛连弩交给有三张杀的 A，才能让诸葛连弩发挥连发价值。
// ─────────────────────────────────────────────────────────────
{
    const blankExam23General = (id: string, playerId: string, faction: Faction, role: SeatRole) => {
        const def = getGeneralById(id)!
        const inst = createGeneralInstance(def, playerId, faction, role)
        inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
        return inst
    }
    const buildExam23Pair = (prefix: string, attackUsed = 0) => {
        const s = createPairMatch(Faction.COOL, 4723, false, false, undefined, undefined, true, 'classic2013')
        ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题23 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) =>
            blankExam23General(g.generalId, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A))
        const [D, A, B, C] = s.generals
        s.generals.forEach((g: any) => {
            g.hand = []
            g.hp = 4
            g.maxHp = 4
            g.equip = {}
            g.hasActed = false
            g.chained = false
            g.judgeZone = []
            g.alive = true
        })
        A.hp = 3
        B.hp = 3
        C.hp = 3
        D.hp = 3
        B.equip.weapon = card(`${prefix}-b-crossbow`, EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
        const borrow = card(`${prefix}-a-borrow`, TrickCardName.BORROW_SWORD, CardSuit.CLUB, 12, CardCategory.TRICK)
        A.hand = [
            borrow,
            card(`${prefix}-a-slash-1`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card(`${prefix}-a-slash-2`, BasicCardName.ATTACK, CardSuit.SPADE, 8),
            card(`${prefix}-a-slash-3`, BasicCardName.ATTACK, CardSuit.SPADE, 9),
        ]
        const bSlash = card(`${prefix}-b-slash`, BasicCardName.ATTACK, CardSuit.CLUB, 9)
        B.hand = [bSlash]
        C.hand = []
        D.hand = []
        rememberCards(s, 0, [], '已知')
        rememberCards(s, 2, B.hand, '已知')
        rememberCards(s, 3, [], '已知')
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 1
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = attackUsed
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        const resolve = () => {
            // 出牌 → 无懈窗口 → 持刀者响应（出杀或交武器），直到借刀杀人结算完毕
            for (let i = 0; i < 12; i++) {
                if (s.negateWindow) {
                    const a = aiAct(s, warm)
                    const b = aiAct(s, cool)
                    if (!a && !b) negateWindowTimeout(s)
                    continue
                }
                if (s.pendingResponseQueue.length > 0) {
                    const pending = s.pendingResponseQueue[0]
                    const owner = s.generals[pending.targetGeneralIndex]?.playerId ?? cool
                    if (!aiAct(s, owner)) break
                    continue
                }
                break
            }
        }
        return { s, A, B, C, D, warm, cool, borrow, bSlash, textFrom, resolve }
    }
    {
        const { s, warm } = buildExam23Pair('exam23-act')
        const opts = listPlayOptions(s, warm)
        const borrowOpt = opts.find((o) => o.key === 'borrow_sword')
        takePlayTrace()
        const acted = aiAct(s, warm)
        const trace = takePlayTrace() as any
        const chosen = trace?.candidates?.find((c: any) => c.chosen)
        check('考题23：A 对队友 B 使用【借刀杀人】并指定敌方 C（第一目标 2、第二目标 3），不直接出【杀】',
            acted && !!borrowOpt && chosen?.key === 'borrow_sword'
            && chosen?.act?.targetIndices?.join(',') === '2,3',
            { keys: opts.map((o) => `${o.key}:${o.score}`), chosenKey: chosen?.key, act: chosen?.act })
    }
    {
        const { s, A, B, C, D, warm, bSlash, textFrom, resolve } = buildExam23Pair('exam23-surrender')
        const at = s.log.length
        const acted = aiAct(s, warm)
        resolve()
        const actionLog = textFrom(at)
        check('考题23：B 有【杀】且目标是敌人 C，仍放弃出杀并将【诸葛连弩】交给 A，保留自己的杀',
            acted
            && actionLog.includes('对【马超】使用')
            && actionLog.includes('要求对【张飞】出杀')
            && actionLog.includes('【马超】放弃出杀，将武器')
            && actionLog.includes('【诸葛连弩】交给【关羽】')
            && !actionLog.includes('借刀杀人中对【张飞】出了【杀】')
            && !B.equip.weapon
            && A.hand.some((c: any) => c.name === EquipmentCardName.CROSSBOW)
            && B.hand.some((c: any) => c.id === bSlash.id)
            && C.hp === 3
            && D.hp === 3,
            {
                actionLog, bWeapon: B.equip.weapon?.name ?? '无',
                aHand: A.hand.map((c: any) => c.name), bHand: B.hand.map((c: any) => c.name),
                cHp: C.hp, dHp: D.hp,
            })
    }
    {
        const { s, warm } = buildExam23Pair('exam23-used', 1)
        const opts = listPlayOptions(s, warm)
        const borrowOpt = opts.find((o) => o.key === 'borrow_sword')
        takePlayTrace()
        const acted = aiAct(s, warm)
        const trace = takePlayTrace() as any
        const chosen = trace?.candidates?.find((c: any) => c.chosen)
        check('考题23：本回合【杀】次数已用完时仍报价并选择对 B 使用【借刀杀人】（不要求还能出杀）',
            acted && !!borrowOpt && chosen?.key === 'borrow_sword'
            && chosen?.act?.targetIndices?.join(',') === '2,3',
            { keys: opts.map((o) => `${o.key}:${o.score}`), chosenKey: chosen?.key, act: chosen?.act })
    }
}

// 考题24 欢乐成双：0=D(敌) 1=A(主/暖) 2=B(队友/暖) 3=C(敌)，A3/B3/C3/D3；
//   A 出牌阶段手牌【决斗、杀、闪、桃、南蛮入侵】（题面手牌清单漏写【南蛮入侵】）；
//   C 有且仅有 1 张【杀】且无【闪】，A 到 C 距离 2、无武器不能直接杀 C。
//   先【决斗】C：C 出唯一【杀】、A 出【杀】压掉，C 掉 1 血；随后【南蛮入侵】C 已无杀再掉 1 血（共 2 点）。
//   若先【南蛮入侵】，C 会用掉唯一【杀】，之后【决斗】只能造成 1 点伤害。
// ─────────────────────────────────────────────────────────────
{
    const blankExam24General = (id: string, playerId: string, faction: Faction, role: SeatRole) => {
        const def = getGeneralById(id)!
        const inst = createGeneralInstance(def, playerId, faction, role)
        inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
        return inst
    }
    const buildExam24Pair = (prefix: string) => {
        const s = createPairMatch(Faction.COOL, 4724, false, false, undefined, undefined, true, 'classic2013')
        ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题24 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) =>
            blankExam24General(g.generalId, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A))
        const [D, A, B, C] = s.generals
        s.generals.forEach((g: any) => {
            g.hand = []
            g.hp = 4
            g.maxHp = 4
            g.equip = {}
            g.hasActed = false
            g.chained = false
            g.judgeZone = []
            g.alive = true
        })
        A.hp = 3
        B.hp = 3
        C.hp = 3
        D.hp = 3
        const duel = card(`${prefix}-a-duel`, TrickCardName.DUEL, CardSuit.SPADE, 1, CardCategory.TRICK)
        const aSlash = card(`${prefix}-a-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 7)
        const aDodge = card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 2)
        const aPeach = card(`${prefix}-a-peach`, BasicCardName.PEACH, CardSuit.HEART, 3)
        const barbarians = card(`${prefix}-a-barbarians`, TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK)
        A.hand = [duel, aSlash, aDodge, aPeach, barbarians]
        const cSlash = card(`${prefix}-c-slash`, BasicCardName.ATTACK, CardSuit.CLUB, 8)
        C.hand = [cSlash]
        B.hand = []
        D.hand = []
        rememberCards(s, 0, [], '已知')
        rememberCards(s, 2, [], '已知')
        rememberCards(s, 3, C.hand, '已知')
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 1
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        const resolve = () => {
            for (let i = 0; i < 24; i++) {
                if (s.negateWindow) {
                    const a = aiAct(s, warm)
                    const b = aiAct(s, cool)
                    if (!a && !b) negateWindowTimeout(s)
                    continue
                }
                if (s.pendingResponseQueue.length > 0) {
                    const pending = s.pendingResponseQueue[0]
                    const owner = s.generals[pending.targetGeneralIndex]?.playerId ?? cool
                    if (!aiAct(s, owner)) break
                    continue
                }
                break
            }
        }
        return { s, A, B, C, D, warm, cool, duel, barbarians, aSlash, cSlash, textFrom, resolve }
    }
    {
        const { s, A, warm } = buildExam24Pair('exam24-first')
        const opts = listPlayOptions(s, warm)
        takePlayTrace()
        const acted = aiAct(s, warm)
        const trace = takePlayTrace() as any
        const chosen = trace?.candidates?.find((c: any) => c.chosen)
        check('考题24：A 先对 C 使用【决斗】（目标 3），不先出【杀】也不先用【南蛮入侵】',
            acted && opts.some((o) => o.key === 'duel') && opts.some((o) => o.key === 'barbarians')
            && chosen?.key === 'duel' && chosen?.act?.targetIndices?.join(',') === '3'
            && A.hand.some((c: any) => c.name === TrickCardName.BARBARIANS)
            && A.hand.some((c: any) => c.name === BasicCardName.ATTACK),
            { keys: opts.map((o) => `${o.key}:${o.score}`), chosenKey: chosen?.key, act: chosen?.act })
    }
    {
        const { s, A, B, C, D, warm, textFrom, resolve } = buildExam24Pair('exam24-seq')
        const at = s.log.length
        const first = aiAct(s, warm)
        resolve()
        const afterDuelLog = textFrom(at)
        const cHpAfterDuel = C.hp
        const cHandAfterDuel = C.hand.length
        const aKeptBarb = A.hand.some((c: any) => c.name === TrickCardName.BARBARIANS)
        const aSpentSlash = !A.hand.some((c: any) => c.name === BasicCardName.ATTACK)
        takePlayTrace()
        const second = aiAct(s, warm)
        const trace = takePlayTrace() as any
        const chosen = trace?.candidates?.find((c: any) => c.chosen)
        resolve()
        const lines = s.log.map((l: any) => l.text)
        const duelLine = lines.findIndex((t) => t.includes('向【张飞】发起') && t.includes('【决斗】'))
        const barbLine = lines.findIndex((t) => t.includes('【南蛮入侵】'))
        const cDamageLines = lines.filter((t) => t.includes('【张飞】受到 1 点伤害')).length
        check('考题24：先【决斗】诱出 C 唯一的【杀】并由 A 出【杀】压掉，随后【南蛮入侵】再打 C 1 点（C 共掉 2 血）',
            first && cHpAfterDuel === 2 && cHandAfterDuel === 0 && aKeptBarb && aSpentSlash
            && /【张飞】在决斗中出了[^\n]*【杀】/.test(afterDuelLog)
            && /【关羽】在决斗中出了[^\n]*【杀】/.test(afterDuelLog)
            && second && chosen?.key === 'barbarians'
            && duelLine >= 0 && barbLine > duelLine && cDamageLines >= 2
            && C.hp === 1,
            {
                cHpAfterDuel, cHpFinal: C.hp, cHandAfterDuel, aSpentSlash,
                secondKey: chosen?.key, afterDuelLog, log: lines.join(' | '),
                bHp: B.hp, dHp: D.hp,
            })
    }
}

// 考题25 欢乐成双：0=D(敌) 1=A(主/暖) 2=B(队友/暖) 3=C(敌)，A3/B3/C1/D3；
//   A 手牌【火攻♥、铁索连环♣、杀♠、闪♥、桃♦】，已知 C 有手牌且展示牌为♣8【杀】。
//   直接对 C 使用【火攻】：C 展示 ♣8【杀】，A 弃掉同花色 ♣10【铁索连环】，C 1→0 阵亡。
//   不能先铁索横置 A/C 再火攻自己传导（多付铁索与 A 1 血），也不能重铸铁索过牌冒丢 ♣ 风险。
// ─────────────────────────────────────────────────────────────
{
    const blankExam25General = (id: string, playerId: string, faction: Faction, role: SeatRole) => {
        const def = getGeneralById(id)!
        const inst = createGeneralInstance(def, playerId, faction, role)
        inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
        return inst
    }
    const buildExam25Pair = (prefix: string) => {
        const s = createPairMatch(Faction.COOL, 4725, false, false, undefined, undefined, true, 'classic2013')
        ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题25 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) =>
            blankExam25General(g.generalId, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A))
        const [D, A, B, C] = s.generals
        s.generals.forEach((g: any) => {
            g.hand = []
            g.hp = 4
            g.maxHp = 4
            g.equip = {}
            g.hasActed = false
            g.chained = false
            g.judgeZone = []
            g.alive = true
        })
        A.hp = 3
        B.hp = 3
        C.hp = 1
        D.hp = 3
        const fire = card(`${prefix}-a-fire`, TrickCardName.FIRE_ATTACK, CardSuit.HEART, 2, CardCategory.TRICK)
        const iron = card(`${prefix}-a-iron`, TrickCardName.IRON_CHAIN, CardSuit.CLUB, 10, CardCategory.TRICK)
        const aSlash = card(`${prefix}-a-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 7)
        const aDodge = card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.HEART, 6)
        const aPeach = card(`${prefix}-a-peach`, BasicCardName.PEACH, CardSuit.DIAMOND, 3)
        A.hand = [fire, iron, aSlash, aDodge, aPeach]
        const cCard = card(`${prefix}-c-club`, BasicCardName.ATTACK, CardSuit.CLUB, 8)
        C.hand = [cCard]
        B.hand = []
        D.hand = []
        rememberCards(s, 0, [], '已知')
        rememberCards(s, 2, [], '已知')
        rememberCards(s, 3, C.hand, '已知')
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 1
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        // 重铸会摸到非♣：模拟“过牌可能把唯一同花色牌换走”的风险
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        const resolve = () => {
            for (let i = 0; i < 24; i++) {
                if (s.negateWindow) {
                    const a = aiAct(s, warm)
                    const b = aiAct(s, cool)
                    if (!a && !b) negateWindowTimeout(s)
                    continue
                }
                if (s.pendingResponseQueue.length > 0) {
                    const pending = s.pendingResponseQueue[0]
                    const owner = s.generals[pending.targetGeneralIndex]?.playerId ?? cool
                    if (!aiAct(s, owner)) break
                    continue
                }
                break
            }
        }
        return { s, A, B, C, D, warm, cool, textFrom, resolve }
    }
    {
        const { s, A, C, warm } = buildExam25Pair('exam25-first')
        const opts = listPlayOptions(s, warm)
        takePlayTrace()
        const acted = aiAct(s, warm)
        const trace = takePlayTrace() as any
        const chosen = trace?.candidates?.find((c: any) => c.chosen)
        check('考题25：A 直接对 C 使用【火攻】（目标 3），不重铸也不先铁索自绑',
            acted && opts.some((o) => o.key === 'fire_attack')
            && !opts.some((o) => o.key === 'iron_chain_recast')
            && chosen?.key === 'fire_attack'
            && chosen?.act?.targetIndices?.join(',') === '3'
            && A.hand.some((c: any) => c.name === TrickCardName.IRON_CHAIN)
            && A.hp === 3 && C.alive && C.hp === 1,
            { keys: opts.map((o) => `${o.key}:${o.score}`), chosenKey: chosen?.key, act: chosen?.act })
    }
    {
        const { s, A, B, C, D, warm, textFrom, resolve } = buildExam25Pair('exam25-seq')
        const at = s.log.length
        const first = aiAct(s, warm)
        const firstLog = textFrom(at)
        resolve()
        const lines = s.log.map((l: any) => l.text)
        const fireLine = lines.findIndex((t) => t.includes('对【张飞】使用') && t.includes('【火攻】'))
        const usedChain = lines.some((t) => t.includes('使用') && t.includes('【铁索连环】'))
        const recast = lines.some((t) => t.includes('重铸'))
        const chained = lines.some((t) => t.includes('横置（铁索连环）'))
        const selfFire = lines.some((t) => t.includes('对【关羽】使用') && t.includes('【火攻】'))
        check('考题25：C 展示已知♣并承受火攻，A 弃♣铁索连环作同花色代价击杀 C（A 不掉血、不重铸）',
            first && fireLine >= 0 && firstLog.includes('对【张飞】使用')
            && lines.some((t) => t.includes('【张飞】展示了【♣8【杀】】（火攻）'))
            && lines.some((t) => t.includes('【关羽】弃置【♣10【铁索连环】】') && t.includes('【火攻】'))
            && !C.alive && C.hp === 0
            && A.hp === 3 && A.alive
            && !usedChain && !recast && !chained && !selfFire
            && A.hand.length === 3
            && !A.hand.some((c: any) => c.name === TrickCardName.IRON_CHAIN || c.name === TrickCardName.FIRE_ATTACK),
            {
                first, aHp: A.hp, cHp: C.hp, bHp: B.hp, dHp: D.hp,
                aHand: A.hand.map((c: any) => c.name), usedChain, recast, chained, selfFire,
                firstLog, log: lines.join(' | '),
            })
    }
}

// 考题26 欢乐成双：0=D(敌) 1=A(主/暖) 2=B(队友/暖) 3=C(敌)，A3/B3/C3/D3；
//   A 手牌【顺手牵羊、无中生有、杀、闪】，顺手只够得到 D（C 距离 2），D 手牌价值低；
//   已知 C 有 1 张【无懈可击】。先用【顺手牵羊】逼 C 交无懈，再用【无中生有】摸 2 张。
//   若先打【无中生有】，会被无懈直接抵消（考察点：骗无懈）。
// ─────────────────────────────────────────────────────────────
{
    const blankExam26General = (id: string, playerId: string, faction: Faction, role: SeatRole) => {
        const def = getGeneralById(id)!
        const inst = createGeneralInstance(def, playerId, faction, role)
        inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
        return inst
    }
    const buildExam26Pair = (prefix: string) => {
        const s = createPairMatch(Faction.COOL, 4726, false, false, undefined, undefined, true, 'classic2013')
        ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题26 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) =>
            blankExam26General(g.generalId, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A))
        const [D, A, B, C] = s.generals
        s.generals.forEach((g: any) => {
            g.hand = []
            g.hp = 4
            g.maxHp = 4
            g.equip = {}
            g.hasActed = false
            g.chained = false
            g.judgeZone = []
            g.alive = true
        })
        A.hp = 3
        B.hp = 3
        C.hp = 3
        D.hp = 3
        const steal = card(`${prefix}-a-steal`, TrickCardName.STEAL, CardSuit.SPADE, 3, CardCategory.TRICK)
        const drawTwo = card(`${prefix}-a-draw`, TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK)
        const aSlash = card(`${prefix}-a-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 7)
        const aDodge = card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 2)
        A.hand = [steal, drawTwo, aSlash, aDodge]
        const cNegate = card(`${prefix}-c-negate`, TrickCardName.NEGATE, CardSuit.SPADE, 11, CardCategory.TRICK)
        C.hand = [cNegate]
        const dDodge = card(`${prefix}-d-dodge`, BasicCardName.DODGE, CardSuit.HEART, 2)
        D.hand = [dDodge]
        B.hand = []
        rememberCards(s, 0, D.hand, '已知')
        rememberCards(s, 2, [], '已知')
        rememberCards(s, 3, C.hand, '已知')
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 1
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        const resolve = () => {
            for (let i = 0; i < 24; i++) {
                if (s.negateWindow) {
                    const a = aiAct(s, warm)
                    const b = aiAct(s, cool)
                    if (!a && !b) negateWindowTimeout(s)
                    continue
                }
                if (s.pendingResponseQueue.length > 0) {
                    const pending = s.pendingResponseQueue[0]
                    const owner = s.generals[pending.targetGeneralIndex]?.playerId ?? cool
                    if (!aiAct(s, owner)) break
                    continue
                }
                break
            }
        }
        return { s, A, B, C, D, warm, cool, drawTwo, dDodge, textFrom, resolve }
    }
    {
        const { s, A, D, warm } = buildExam26Pair('exam26-first')
        const opts = listPlayOptions(s, warm)
        takePlayTrace()
        const acted = aiAct(s, warm)
        const trace = takePlayTrace() as any
        const chosen = trace?.candidates?.find((c: any) => c.chosen)
        check('考题26：已知 C 有【无懈可击】时，A 先对 D 使用【顺手牵羊】（目标 0），不先打【无中生有】',
            acted && opts.some((o) => o.key === 'steal') && opts.some((o) => o.key === 'draw_two')
            && chosen?.key === 'steal' && chosen?.act?.targetIndices?.join(',') === '0'
            && A.hand.some((c: any) => c.name === TrickCardName.DRAW_TWO)
            && D.hand.length === 1,
            { keys: opts.map((o) => `${o.key}:${o.score}`), chosenKey: chosen?.key, act: chosen?.act })
    }
    {
        const { s, A, C, D, warm, dDodge, textFrom, resolve } = buildExam26Pair('exam26-seq')
        const at = s.log.length
        const first = aiAct(s, warm)
        const firstLog = textFrom(at)
        resolve()
        const afterNegLog = textFrom(at)
        const cNegateSpent = C.hand.length === 0
        const aKeepsDraw = A.hand.some((c: any) => c.name === TrickCardName.DRAW_TWO)
        const dKeepsCard = D.hand.length === 1 && D.hand[0]?.id === dDodge.id
        takePlayTrace()
        const second = aiAct(s, warm)
        const trace = takePlayTrace() as any
        const chosen = trace?.candidates?.find((c: any) => c.chosen)
        resolve()
        const lines = s.log.map((l: any) => l.text)
        const negateLine = lines.findIndex((t) => t.includes('【张飞】打出')
            && t.includes('【无懈可击】')
            && t.includes('【顺手牵羊】'))
        const drawLine = lines.findIndex((t) => t.includes('【关羽】使用') && t.includes('【无中生有】'))
        const drewTwo = lines.some((t) => t.includes('【关羽】【无中生有】摸了 2 张牌'))
        check('考题26：C 用【无懈可击】抵消【顺手牵羊】后，A 再打【无中生有】摸 2 张牌（D 的牌未被顺走）',
            first && firstLog.includes('对【夏侯渊】使用') && firstLog.includes('【顺手牵羊】')
            && !firstLog.includes('【无中生有】')
            && cNegateSpent && aKeepsDraw && dKeepsCard
            && /【张飞】打出[^\n]*【无懈可击】/.test(afterNegLog)
            && afterNegLog.includes('抵消了【顺手牵羊】对【夏侯渊】的效果')
            && second && chosen?.key === 'draw_two'
            && chosen?.act?.targetIndices?.join(',') === '1'
            && negateLine >= 0 && drawLine > negateLine && drewTwo
            && A.hand.length === 4
            && !A.hand.some((c: any) => c.id === dDodge.id)
            && C.hand.length === 0 && D.hand.length === 1,
            {
                first, cNegateSpent, aKeepsDraw, dKeepsCard, second, secondKey: chosen?.key,
                negateLine, drawLine, drewTwo,
                aHand: A.hand.map((c: any) => c.name), cHand: C.hand.length, dHand: D.hand.length,
                firstLog, afterNegLog, log: lines.join(' | '),
            })
    }
    {
        const { s, A, C, warm, textFrom, resolve } = buildExam26Pair('exam26-negate')
        A.hand = A.hand.filter((c: any) => c.name !== TrickCardName.STEAL)
        const at = s.log.length
        const acted = aiAct(s, warm)
        resolve()
        const log = textFrom(at)
        const lines = s.log.map((l: any) => l.text)
        check('考题26：没有诱饵锦囊时 A 打【无中生有】，C 会用唯一的【无懈可击】抵消它（不能放行过牌）',
            acted && C.hand.length === 0
            && lines.some((t) => t.includes('【张飞】打出') && t.includes('【无懈可击】') && t.includes('【无中生有】'))
            && !log.includes('摸了 2 张牌')
            && A.hand.length === 2 && A.hand.every((c: any) => c.name !== TrickCardName.DRAW_TWO),
            { acted, cHand: C.hand.length, aHand: A.hand.map((c: any) => c.name), log })
    }
}

// 考题27 欢乐成双：0=D(敌) 1=A(主/暖) 2=B(队友/暖) 3=C(敌)，A2/B4/C2/D2；
//   A 手牌【顺手牵羊、闪、桃】，B 手牌【南蛮入侵、桃、闪】，C/D 无手牌，A 到 B 距离 1。
//   对 B 用【顺手牵羊】精确拿走【南蛮入侵】，再由 A 使用（不伤 A，B 体力更健康）；
//   不能拿 B 的桃/闪，也不能只出桃或认为顺手只能对敌人用（考察点：团队手牌可见、可指定关键牌）。
// ─────────────────────────────────────────────────────────────
{
    const buildExam27Pair = (prefix: string, bHasBarbarians = true) => {
        const s = createPairMatch(Faction.COOL, 4727, false, false, undefined, undefined, true, 'classic2013')
        ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题27 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) => {
            const def = getGeneralById(g.generalId)!
            const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
            inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            return inst
        })
        const [D, A, B, C] = s.generals
        s.generals.forEach((g: any) => {
            g.hand = []
            g.hp = 4
            g.maxHp = 4
            g.equip = {}
            g.hasActed = false
            g.chained = false
            g.judgeZone = []
            g.alive = true
        })
        A.hp = 2
        B.hp = 4
        C.hp = 2
        D.hp = 2
        const steal = card(`${prefix}-a-steal`, TrickCardName.STEAL, CardSuit.SPADE, 3, CardCategory.TRICK)
        const aDodge = card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 2)
        const aPeach = card(`${prefix}-a-peach`, BasicCardName.PEACH, CardSuit.HEART, 3)
        A.hand = [steal, aDodge, aPeach]
        const bBarbarians = card(`${prefix}-b-nanman`, TrickCardName.BARBARIANS, CardSuit.SPADE, 7, CardCategory.TRICK)
        const bPeach = card(`${prefix}-b-peach`, BasicCardName.PEACH, CardSuit.HEART, 4)
        const bDodge = card(`${prefix}-b-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 5)
        B.hand = bHasBarbarians ? [bBarbarians, bPeach, bDodge] : [bPeach, bDodge]
        C.hand = []
        D.hand = []
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 1
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        const resolve = () => {
            for (let i = 0; i < 24; i++) {
                if (s.negateWindow) {
                    const a = aiAct(s, warm)
                    const b = aiAct(s, cool)
                    if (!a && !b) negateWindowTimeout(s)
                    continue
                }
                if (s.pendingResponseQueue.length > 0) {
                    const pending = s.pendingResponseQueue[0]
                    const owner = s.generals[pending.targetGeneralIndex]?.playerId ?? cool
                    if (!aiAct(s, owner)) break
                    continue
                }
                break
            }
        }
        return { s, A, B, C, D, warm, cool, steal, bBarbarians, bPeach, bDodge, textFrom, resolve }
    }
    {
        const { s, A, B, warm } = buildExam27Pair('exam27-first')
        const opts = listPlayOptions(s, warm)
        takePlayTrace()
        const acted = aiAct(s, warm)
        const trace = takePlayTrace() as any
        const chosen = trace?.candidates?.find((c: any) => c.chosen)
        check('考题27：A 对队友 B 使用【顺手牵羊】（目标 2），不拿队友桃/闪、不只出桃',
            acted && opts.some((o) => o.key === 'steal_ally')
            && chosen?.key === 'steal_ally'
            && chosen?.act?.targetIndices?.join(',') === '2'
            && B.hand.length === 3,
            { keys: opts.map((o) => `${o.key}:${o.score}`), chosenKey: chosen?.key, act: chosen?.act })
    }
    {
        const { s, A, B, C, D, warm, bBarbarians, bPeach, bDodge, textFrom, resolve } =
            buildExam27Pair('exam27-seq')
        const at = s.log.length
        const first = aiAct(s, warm)
        resolve()
        const firstLog = textFrom(at)
        const tookExactNanman = A.hand.some((c: any) => c.id === bBarbarians.id)
            && !B.hand.some((c: any) => c.name === TrickCardName.BARBARIANS)
            && B.hand.length === 2
            && B.hand.some((c: any) => c.id === bPeach.id)
            && B.hand.some((c: any) => c.id === bDodge.id)
        takePlayTrace()
        const second = aiAct(s, warm)
        const trace = takePlayTrace() as any
        const chosen = trace?.candidates?.find((c: any) => c.chosen)
        resolve()
        const lines = s.log.map((l: any) => l.text)
        const stealLine = lines.findIndex((t) => t.includes('【关羽】对【马超】使用') && t.includes('【顺手牵羊】'))
        const takeLine = lines.findIndex((t) => t.includes('【关羽】【顺手牵羊】从【马超】处拿了一张手牌')
            && t.includes('【南蛮入侵】'))
        const nanmanLine = lines.findIndex((t) => t.includes('【关羽】使用') && t.includes('【南蛮入侵】'))
        check('考题27：A 从 B 处精确拿【南蛮入侵】并由 A 使用，A 不掉血、B4→3、C/D 各 2→1',
            first && second && chosen?.key === 'barbarians'
            && firstLog.includes('【顺手牵羊】') && firstLog.includes('【南蛮入侵】')
            && !firstLog.includes('从【马超】处拿了一张手牌♥4【桃】')
            && !firstLog.includes('从【马超】处拿了一张手牌♦5【闪】')
            && tookExactNanman
            && stealLine >= 0 && takeLine > stealLine && nanmanLine > takeLine
            && A.hp === 2 && B.hp === 3 && C.hp === 1 && D.hp === 1
            && A.hand.length === 2
            && A.hand.every((c: any) => c.id !== bBarbarians.id && c.name !== TrickCardName.STEAL)
            && A.hand.some((c: any) => c.name === BasicCardName.DODGE)
            && A.hand.some((c: any) => c.name === BasicCardName.PEACH)
            && B.hand.length === 2
            && B.hand.some((c: any) => c.id === bPeach.id)
            && B.hand.some((c: any) => c.id === bDodge.id)
            && C.hand.length === 0 && D.hand.length === 0,
            {
                first, second, chosenKey: chosen?.key, tookExactNanman,
                hp: [A.hp, B.hp, C.hp, D.hp],
                aHand: A.hand.map((c: any) => c.name), bHand: B.hand.map((c: any) => c.name),
                stealLine, takeLine, nanmanLine, firstLog, log: lines.join(' | '),
            })
    }
    {
        const { s, A, B, warm, bPeach, bDodge, textFrom, resolve } =
            buildExam27Pair('exam27-guard', false)
        const opts = listPlayOptions(s, warm)
        takePlayTrace()
        const acted = aiAct(s, warm)
        const trace = takePlayTrace() as any
        const chosen = trace?.candidates?.find((c: any) => c.chosen)
        resolve()
        const log = textFrom(0)
        check('考题27：B 只有桃/闪时不会用【顺手牵羊】拿队友保命牌',
            acted && !opts.some((o) => o.key === 'steal_ally')
            && chosen?.key !== 'steal_ally'
            && B.hand.length === 2
            && B.hand.some((c: any) => c.id === bPeach.id)
            && B.hand.some((c: any) => c.id === bDodge.id)
            && A.hand.some((c: any) => c.name === TrickCardName.STEAL)
            && !log.includes('【顺手牵羊】'),
            { keys: opts.map((o) => `${o.key}:${o.score}`), chosenKey: chosen?.key, bHand: B.hand.map((c: any) => c.name), log })
    }
}

// 考题28 欢乐成双：0=D(敌) 1=A(主/暖) 2=B(队友/暖) 3=C(敌)，A3/B1/C3/D3；
//   C 装备【诸葛连弩】且已知 2 张手牌都是【杀】，D 装备【八卦阵】，B 判定区有【乐不思蜀】且无【闪】；
//   A 手牌【过河拆桥、杀、闪】，B 手牌【桃、顺手牵羊、+1 马】。
//   过河拆桥应优先拆 B 判定区的【乐不思蜀】（让 1 血 B 能动起来吃桃/出牌），而不是拆诸葛连弩或八卦阵。
// ─────────────────────────────────────────────────────────────
{
    const buildExam28Pair = (prefix: string) => {
        const s = createPairMatch(Faction.COOL, 4728, false, false, undefined, undefined, true, 'classic2013')
        ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题28 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) => {
            const def = getGeneralById(g.generalId)!
            const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
            inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            return inst
        })
        const [D, A, B, C] = s.generals
        s.generals.forEach((g: any) => {
            g.hand = []
            g.hp = 4
            g.maxHp = 4
            g.equip = {}
            g.hasActed = false
            g.chained = false
            g.judgeZone = []
            g.alive = true
        })
        A.hp = 3
        B.hp = 1
        C.hp = 3
        D.hp = 3
        const cSlash1 = card(`${prefix}-c-slash1`, BasicCardName.ATTACK, CardSuit.SPADE, 7)
        const cSlash2 = card(`${prefix}-c-slash2`, BasicCardName.ATTACK, CardSuit.CLUB, 8)
        const cCrossbow = card(`${prefix}-c-crossbow`, EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
        C.hand = [cSlash1, cSlash2]
        C.equip.weapon = cCrossbow
        const dBagua = card(`${prefix}-d-bagua`, EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
        D.equip.armor = dBagua
        const bLe = card(`${prefix}-b-le`, TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
            CardCategory.TRICK, { trickType: 'delayed' })
        B.judgeZone = [bLe]
        const aDismantle = card(`${prefix}-a-dismantle`, TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK)
        A.hand = [
            aDismantle,
            card(`${prefix}-a-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        ]
        const bPeach = card(`${prefix}-b-peach`, BasicCardName.PEACH, CardSuit.HEART, 4)
        const bSteal = card(`${prefix}-b-steal`, TrickCardName.STEAL, CardSuit.SPADE, 3, CardCategory.TRICK)
        const bHorse = card(`${prefix}-b-horse`, EquipmentCardName.PLUS_HORSE, CardSuit.HEART, 5,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE })
        B.hand = [bPeach, bSteal, bHorse]
        D.hand = []
        rememberCards(s, 3, C.hand, '已知')
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 1
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        const resolve = () => {
            for (let i = 0; i < 24; i++) {
                if (s.negateWindow) {
                    const a = aiAct(s, warm)
                    const b = aiAct(s, cool)
                    if (!a && !b) negateWindowTimeout(s)
                    continue
                }
                if (s.pendingResponseQueue.length > 0) {
                    const pending = s.pendingResponseQueue[0]
                    const owner = s.generals[pending.targetGeneralIndex]?.playerId ?? cool
                    if (!aiAct(s, owner)) break
                    continue
                }
                break
            }
        }
        return { s, A, B, C, D, warm, cool, aDismantle, bPeach, bSteal, bHorse, cCrossbow, dBagua, bLe, textFrom, resolve }
    }
    {
        const { s, B, warm, bLe } = buildExam28Pair('exam28-first')
        const opts = listPlayOptions(s, warm)
        takePlayTrace()
        const acted = aiAct(s, warm)
        const trace = takePlayTrace() as any
        const chosen = trace?.candidates?.find((c: any) => c.chosen)
        const allyScore = opts.find((o) => o.key === 'dismantle_ally')?.score ?? -1
        const enemyScore = opts.find((o) => o.key === 'dismantle')?.score ?? -1
        check('考题28：A 用【过河拆桥】优先拆 B 判定区的【乐不思蜀】（目标 2），不先拆诸葛连弩/八卦阵',
            acted && opts.some((o) => o.key === 'dismantle_ally') && opts.some((o) => o.key === 'dismantle')
            && allyScore > enemyScore
            && chosen?.key === 'dismantle_ally'
            && chosen?.act?.targetIndices?.join(',') === '2'
            && B.judgeZone.some((c: any) => c.id === bLe.id),
            { keys: opts.map((o) => `${o.key}:${o.score}`), allyScore, enemyScore, chosenKey: chosen?.key, act: chosen?.act })
    }
    {
        const { s, A, B, C, D, warm, aDismantle, bPeach, bSteal, bHorse, cCrossbow, dBagua, textFrom, resolve } =
            buildExam28Pair('exam28-seq')
        const at = s.log.length
        const first = aiAct(s, warm)
        resolve()
        const firstLog = textFrom(at)
        check('考题28：拆掉 B 的【乐不思蜀】后 B 判定区清空，C 诸葛连弩与 D 八卦阵及 B 手牌均保留',
            first && A.hand.length === 2 && !A.hand.some((c: any) => c.id === aDismantle.id)
            && B.judgeZone.length === 0
            && C.equip.weapon?.id === cCrossbow.id
            && D.equip.armor?.id === dBagua.id
            && B.hand.length === 3
            && B.hand.some((c: any) => c.id === bPeach.id)
            && B.hand.some((c: any) => c.id === bSteal.id)
            && B.hand.some((c: any) => c.id === bHorse.id)
            && firstLog.includes('对【马超】使用') && firstLog.includes('【过河拆桥】')
            && firstLog.includes('弃了【马超】判定区的【乐不思蜀】')
            && !firstLog.includes('弃了【张飞】') && !firstLog.includes('弃了【夏侯渊】'),
            {
                first, aHand: A.hand.map((c: any) => c.name),
                bJudge: B.judgeZone.map((c: any) => c.name),
                cWeapon: C.equip.weapon?.name, dArmor: D.equip.armor?.name,
                bHand: B.hand.map((c: any) => c.name), firstLog,
            })
    }
}

// 考题29 欢乐成双：0=D(敌) 1=A(主/暖) 2=B(队友/暖) 3=C(敌)，A3/B4/C1/D3；
//   A 手牌【铁索连环、普通杀、火杀、闪、桃】；C 有【闪】；B 无防具，B/C 均未横置；
//   A 到 B 距离1、到 C 距离2（火杀直接杀不到 C）。
//   正确：先【铁索连环】横置 B 和 C，再对 B 用【火杀】；B 是队友不出【闪】，
//   受 1 点火焰伤害（4→3）并经铁索传导击杀 C（C 的【闪】挡不住传导伤害）。
// ─────────────────────────────────────────────────────────────
{
    const buildExam29Pair = (prefix: string, opts: { bDodge?: boolean; cHp?: number } = {}) => {
        const s = createPairMatch(Faction.COOL, 4729, false, false, undefined, undefined, true, 'classic2013')
        ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题29 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) => {
            const def = getGeneralById(g.generalId)!
            const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
            inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            return inst
        })
        const [D, A, B, C] = s.generals
        s.generals.forEach((g: any) => {
            g.hand = []
            g.hp = 4
            g.maxHp = 4
            g.equip = {}
            g.hasActed = false
            g.chained = false
            g.judgeZone = []
            g.alive = true
        })
        A.hp = 3
        B.hp = 4
        C.hp = opts.cHp ?? 1
        D.hp = 3
        const aChain = card(`${prefix}-a-chain`, TrickCardName.IRON_CHAIN, CardSuit.CLUB, 10, CardCategory.TRICK)
        const aNormalSlash = card(`${prefix}-a-normal-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 7)
        const aFireSlash = card(`${prefix}-a-fire-slash`, BasicCardName.FIRE_SLASH, CardSuit.HEART, 4)
        const aDodge = card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 2)
        const aPeach = card(`${prefix}-a-peach`, BasicCardName.PEACH, CardSuit.HEART, 3)
        A.hand = [aChain, aNormalSlash, aFireSlash, aDodge, aPeach]
        const cDodge = card(`${prefix}-c-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 6)
        C.hand = [cDodge]
        const bDodgeCard = card(`${prefix}-b-dodge`, BasicCardName.DODGE, CardSuit.HEART, 2)
        B.hand = opts.bDodge ? [bDodgeCard] : []
        D.hand = []
        rememberCards(s, 3, C.hand, '已知')
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 1
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        const resolve = () => {
            for (let i = 0; i < 32; i++) {
                if (s.negateWindow) {
                    const a = aiAct(s, warm)
                    const b = aiAct(s, cool)
                    if (!a && !b) negateWindowTimeout(s)
                    continue
                }
                if (s.pendingResponseQueue.length > 0) {
                    const pending = s.pendingResponseQueue[0]
                    const owner = s.generals[pending.targetGeneralIndex]?.playerId ?? cool
                    if (!aiAct(s, owner)) break
                    continue
                }
                break
            }
        }
        return {
            s, A, B, C, D, warm, cool, aChain, aNormalSlash, aFireSlash, aDodge, aPeach,
            bDodgeCard, cDodge, textFrom, resolve,
        }
    }
    {
        const { s, A, B, C, D, warm, textFrom, resolve } = buildExam29Pair('exam29-first')
        const at = s.log.length
        const opts = listPlayOptions(s, warm)
        takePlayTrace()
        const acted = aiAct(s, warm)
        const trace = takePlayTrace() as any
        const chosen = trace?.candidates?.find((c: any) => c.chosen)
        resolve()
        const chainLog = textFrom(at)
        check('考题29：A 先用【铁索连环】横置队友 B 与 C（目标 2、3），不连 D 或重铸',
            acted && opts.some((o) => o.key === 'iron_chain')
            && !opts.some((o) => o.key === 'iron_chain_recast')
            && chosen?.key === 'iron_chain'
            && chosen?.act?.targetIndices?.join(',') === '2,3'
            && B.chained && C.chained && !D.chained && !A.chained
            && chainLog.includes('使用♣10【铁索连环】：马超、张飞')
            && chainLog.includes('【马超】横置（铁索连环）')
            && chainLog.includes('【张飞】横置（铁索连环）'),
            { keys: opts.map((o) => `${o.key}:${o.score}`), chosenKey: chosen?.key, act: chosen?.act, chainLog })
    }
    {
        const { s, A, B, C, D, warm, aFireSlash, aNormalSlash, aDodge, aPeach, cDodge, textFrom, resolve } =
            buildExam29Pair('exam29-seq')
        const firstAt = s.log.length
        aiAct(s, warm)
        resolve()
        const chainLog = textFrom(firstAt)
        const at = s.log.length
        takePlayTrace()
        const acted = aiAct(s, warm)
        const trace = takePlayTrace() as any
        const chosen = trace?.candidates?.find((c: any) => c.chosen)
        resolve()
        const slashLog = textFrom(at)
        check('考题29：铁索后对队友 B 使用【火杀】，B 不出闪受 1 点伤害，传导击杀 1 血 C',
            acted && chosen?.key === 'slash_conduit'
            && chosen?.act?.targetIndices?.join(',') === '2'
            && chosen?.act?.cardId === aFireSlash.id
            && chainLog.includes('【马超】横置（铁索连环）') && chainLog.includes('【张飞】横置（铁索连环）')
            && slashLog.includes('对【马超】使用了♥4【火杀】')
            && slashLog.includes('【马超】没有出【闪】')
            && slashLog.includes('【马超】受到 1 点伤害，剩余 3/4')
            && slashLog.includes('【铁索连环】火焰伤害传导至【张飞】')
            && slashLog.includes('【张飞】受到 1 点伤害，剩余 0/4')
            && slashLog.includes('【张飞】阵亡！')
            && !slashLog.includes('对【夏侯渊】')
            && B.hp === 3 && A.hp === 3 && C.hp === 0 && !C.alive
            && !slashLog.includes('【张飞】出了【闪】')
            && A.hand.length === 3
            && A.hand.some((c: any) => c.id === aNormalSlash.id)
            && A.hand.some((c: any) => c.id === aDodge.id)
            && A.hand.some((c: any) => c.id === aPeach.id)
            && !A.hand.some((c: any) => c.id === aFireSlash.id)
            && !C.hand.some((c: any) => c.id === cDodge.id),
            {
                chosenKey: chosen?.key, act: chosen?.act, chainLog, slashLog,
                hp: [A.hp, B.hp, C.hp, D.hp], aliveC: C.alive,
                aHand: A.hand.map((c: any) => c.name), cHand: C.hand.map((c: any) => c.name),
            })
    }
    {
        const { s, A, B, C, D, warm, bDodgeCard, textFrom, resolve } =
            buildExam29Pair('exam29-b-dodge', { bDodge: true })
        const firstAt = s.log.length
        aiAct(s, warm)
        resolve()
        const chainLog = textFrom(firstAt)
        const at = s.log.length
        aiAct(s, warm)
        resolve()
        const slashLog = textFrom(at)
        check('考题29：B 手里有【闪】时也不闪队友的【火杀】，保留【闪】让铁索传导击杀 C',
            chainLog.includes('使用♣10【铁索连环】：马超、张飞')
            && slashLog.includes('对【马超】使用了♥4【火杀】')
            && slashLog.includes('【马超】没有出【闪】')
            && !slashLog.includes('【马超】出了【闪】')
            && slashLog.includes('【铁索连环】火焰伤害传导至【张飞】')
            && slashLog.includes('【张飞】阵亡！')
            && B.hp === 3 && B.hand.some((c: any) => c.id === bDodgeCard.id)
            && C.hp === 0 && !C.alive && A.hp === 3,
            {
                chainLog, slashLog, hp: [A.hp, B.hp, C.hp, D.hp],
                bHand: B.hand.map((c: any) => c.name), aliveC: C.alive,
            })
    }
    {
        const { s, A, B, C, D, warm, resolve } = buildExam29Pair('exam29-guard', { cHp: 3 })
        aiAct(s, warm)
        resolve()
        const opts = listPlayOptions(s, warm)
        check('考题29边界：C 不是 1 血必杀时不拿白板队友 B 硬接属性杀',
            !opts.some((o) => o.key === 'slash_conduit')
            && !B.chained && B.hp === 4 && A.hp === 3 && C.hp === 3 && D.alive,
            {
                keys: opts.map((o) => `${o.key}:${o.score}`), chained: [A.chained, B.chained, C.chained, D.chained],
                hp: [A.hp, B.hp, C.hp, D.hp],
            })
    }
}

// 考题30 欢乐成双：0=D(敌) 1=A(主/暖) 2=B(队友/暖) 3=C(敌)，A3/B3/C3/D3；
//   A 装备-1马，手牌【乐不思蜀、兵粮寸断、杀、闪】；C 1 张手牌；
//   D【诸葛连弩、杀×5】；A 到 C 距离1、到 D 距离1（引擎 -1 马修正后为 0）。
//   正确：【乐不思蜀】贴高威胁 D，【兵粮寸断】贴先行动的 C，防 C 摸拆/顺/无懈破坏乐。
// ─────────────────────────────────────────────────────────────
{
    const buildExam30Pair = (prefix: string, opts: { aMinusHorse?: boolean; dPlusHorse?: boolean } = {}) => {
        const s = createPairMatch(Faction.COOL, 4730, false, false, undefined, undefined, true, 'classic2013')
        ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题30 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) => {
            const def = getGeneralById(g.generalId)!
            const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
            inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            return inst
        })
        const [D, A, B, C] = s.generals
        s.generals.forEach((g: any) => {
            g.hand = []
            g.hp = 3
            g.maxHp = 4
            g.equip = {}
            g.hasActed = false
            g.chained = false
            g.judgeZone = []
            g.alive = true
        })
        if (opts.aMinusHorse !== false) {
            A.equip.minus_horse = card(`${prefix}-a-minus`, EquipmentCardName.MINUS_HORSE,
                CardSuit.SPADE, 5, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.MINUS_HORSE })
        }
        if (opts.dPlusHorse) {
            D.equip.plus_horse = card(`${prefix}-d-plus`, EquipmentCardName.PLUS_HORSE,
                CardSuit.SPADE, 5, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE })
        }
        const aOver = card(`${prefix}-a-over`, TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
            CardCategory.TRICK, { trickType: TrickType.DELAYED })
        const aSupply = card(`${prefix}-a-supply`, TrickCardName.SUPPLY_SHORTAGE, CardSuit.CLUB, 4,
            CardCategory.TRICK, { trickType: TrickType.DELAYED })
        const aSlash = card(`${prefix}-a-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 7)
        const aDodge = card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 2)
        A.hand = [aOver, aSupply, aSlash, aDodge]
        C.hand = [card(`${prefix}-c-hand`, BasicCardName.ATTACK, CardSuit.CLUB, 8)]
        D.hand = [
            card(`${prefix}-d-crossbow`, EquipmentCardName.CROSSBOW, CardSuit.DIAMOND, 1,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 }),
            card(`${prefix}-d-s1`, BasicCardName.ATTACK, CardSuit.SPADE, 1),
            card(`${prefix}-d-s2`, BasicCardName.ATTACK, CardSuit.CLUB, 2),
            card(`${prefix}-d-s3`, BasicCardName.ATTACK, CardSuit.HEART, 3),
            card(`${prefix}-d-s4`, BasicCardName.ATTACK, CardSuit.DIAMOND, 4),
            card(`${prefix}-d-s5`, BasicCardName.ATTACK, CardSuit.CLUB, 7),
        ]
        B.hand = []
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 1
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        const resolve = () => {
            for (let i = 0; i < 32; i++) {
                if (s.negateWindow) {
                    const a = aiAct(s, warm)
                    const b = aiAct(s, cool)
                    if (!a && !b) negateWindowTimeout(s)
                    continue
                }
                if (s.pendingResponseQueue.length > 0) {
                    const pending = s.pendingResponseQueue[0]
                    const owner = s.generals[pending.targetGeneralIndex]?.playerId ?? cool
                    if (!aiAct(s, owner)) break
                    continue
                }
                break
            }
        }
        return { s, A, B, C, D, warm, textFrom, resolve }
    }
    {
        const { s, A, B, C, D, warm, textFrom, resolve } = buildExam30Pair('exam30-seq')
        const opts = listPlayOptions(s, warm)
        const at0 = s.log.length
        takePlayTrace()
        const acted1 = aiAct(s, warm)
        const trace1 = takePlayTrace() as any
        const chosen1 = trace1?.candidates?.find((c: any) => c.chosen)
        const overCand = trace1?.candidates?.find((c: any) => c.key === 'overindulgence')
        const supplyCand = trace1?.candidates?.find((c: any) => c.key === 'supply_shortage')
        resolve()
        const overLog = textFrom(at0)
        check('考题30：A 先用【乐不思蜀】封锁高威胁的 D（目标 0），并给 C 报价【兵粮寸断】',
            acted1 && overCand?.act?.targetIndices?.join(',') === '0'
            && supplyCand?.act?.targetIndices?.join(',') === '3'
            && chosen1?.key === 'overindulgence'
            && chosen1?.act?.targetIndices?.join(',') === '0'
            && D.judgeZone.some((c: any) => c.name === TrickCardName.OVERINDULGENCE)
            && !C.judgeZone.some((c: any) => c.name === TrickCardName.OVERINDULGENCE)
            && overLog.includes('【关羽】对【夏侯渊】放置♠6【乐不思蜀】'),
            {
                keys: opts.map((o) => `${o.key}:${o.score}`),
                overTargets: overCand?.act?.targetIndices, supplyTargets: supplyCand?.act?.targetIndices,
                chosenKey: chosen1?.key, act: chosen1?.act, overLog,
                judge: [C, D].map((g: any) => g.judgeZone.map((c: any) => c.name)),
            })
        const at1 = s.log.length
        takePlayTrace()
        const acted2 = aiAct(s, warm)
        const trace2 = takePlayTrace() as any
        const chosen2 = trace2?.candidates?.find((c: any) => c.chosen)
        resolve()
        const supplyLog = textFrom(at1)
        check('考题30：随后【兵粮寸断】贴给先行动的 C（目标 3），不贴 D',
            acted2 && chosen2?.key === 'supply_shortage'
            && chosen2?.act?.targetIndices?.join(',') === '3'
            && C.judgeZone.some((c: any) => c.name === TrickCardName.SUPPLY_SHORTAGE)
            && D.judgeZone.some((c: any) => c.name === TrickCardName.OVERINDULGENCE)
            && !D.judgeZone.some((c: any) => c.name === TrickCardName.SUPPLY_SHORTAGE)
            && supplyLog.includes('【关羽】对【张飞】放置♣4【兵粮寸断】')
            && !supplyLog.includes('对【夏侯渊】放置♣4【兵粮寸断】'),
            {
                chosenKey: chosen2?.key, act: chosen2?.act, supplyLog,
                hp: [A.hp, B.hp, C.hp, D.hp],
                judge: [C, D].map((g: any) => g.judgeZone.map((c: any) => c.name)),
            })
    }
    {
        const { s, A, B, C, D, warm } = buildExam30Pair('exam30-range', { aMinusHorse: false })
        takePlayTrace()
        const acted = aiAct(s, warm)
        const trace = takePlayTrace() as any
        const overCand = trace?.candidates?.find((c: any) => c.key === 'overindulgence')
        const supplyCand = trace?.candidates?.find((c: any) => c.key === 'supply_shortage')
        const dist = (g: any) => getAttackRange(A, g, s.generals).distance
        check('考题30边界：无-1马时 C 距离2不能被【兵粮寸断】指定，改为贴距离1的 D',
            dist(C) === 2 && dist(D) === 1
            && acted && overCand?.act?.targetIndices?.join(',') === '0'
            && supplyCand?.act?.targetIndices?.join(',') === '0'
            && !trace?.candidates?.some((c: any) => c.key === 'supply_shortage' && c.act?.targetIndices?.includes(3)),
            {
                distances: { C: dist(C), D: dist(D) },
                overTargets: overCand?.act?.targetIndices, supplyTargets: supplyCand?.act?.targetIndices,
                candidates: trace?.candidates?.map((c: any) => `${c.key}:${c.act?.targetIndices?.join(',') ?? '-'}`),
            })
    }
    {
        const { s, A, B, C, D, warm, textFrom, resolve } = buildExam30Pair('exam30-over-range', {
            aMinusHorse: false, dPlusHorse: true,
        })
        const opts = listPlayOptions(s, warm)
        const at = s.log.length
        takePlayTrace()
        const acted = aiAct(s, warm)
        const trace = takePlayTrace() as any
        const chosen = trace?.candidates?.find((c: any) => c.chosen)
        const overCand = trace?.candidates?.find((c: any) => c.key === 'overindulgence')
        resolve()
        const overLog = textFrom(at)
        const dist = (g: any) => getAttackRange(A, g, s.generals).distance
        check('考题30边界：【乐不思蜀】无距离限制，D 距离2仍可贴；兵粮够不到则不报价',
            dist(C) === 2 && dist(D) === 2
            && overCand?.act?.targetIndices?.join(',') === '0'
            && !opts.some((o) => o.key === 'supply_shortage')
            && !trace?.candidates?.some((c: any) => c.key === 'supply_shortage')
            && acted && chosen?.key === 'overindulgence'
            && chosen?.act?.targetIndices?.join(',') === '0'
            && D.judgeZone.some((c: any) => c.name === TrickCardName.OVERINDULGENCE)
            && overLog.includes('【关羽】对【夏侯渊】放置♠6【乐不思蜀】'),
            {
                distances: { C: dist(C), D: dist(D) },
                keys: opts.map((o) => `${o.key}:${o.score}`),
                overTargets: overCand?.act?.targetIndices,
                candidates: trace?.candidates?.map((c: any) => `${c.key}:${c.act?.targetIndices?.join(',') ?? '-'}`),
                chosenKey: chosen?.key, overLog,
                judge: [C, D].map((g: any) => g.judgeZone.map((c: any) => c.name)),
            })
    }
}

// 考题31 欢乐成双：0=D(敌) 1=A(主/暖) 2=B(队友/暖) 3=C(敌)，A3/B3/C3/D3；
//   A【诸葛连弩、酒、杀、杀、闪】；D 有且仅有 1 张【闪】；A 到 D 距离 1。
//   正确：先不装诸葛连弩、不喝酒，用普通【杀】诱出 D 的【闪】；再装诸葛连弩、喝酒、第二张【杀】命中 2 点。
// ─────────────────────────────────────────────────────────────
{
    const buildExam31Pair = (prefix: string, opts: { dEmpty?: boolean } = {}) => {
        const s = createPairMatch(Faction.COOL, 4731, false, false, undefined, undefined, true, 'classic2013')
        ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题31 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) => {
            const def = getGeneralById(g.generalId)!
            const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
            inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            return inst
        })
        const [D, A, B, C] = s.generals
        s.generals.forEach((g: any) => {
            g.hand = []
            g.hp = 3
            g.maxHp = 4
            g.equip = {}
            g.hasActed = false
            g.chained = false
            g.judgeZone = []
            g.alive = true
        })
        A.hand = [
            card(`${prefix}-a-crossbow`, EquipmentCardName.CROSSBOW, CardSuit.DIAMOND, 1,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 }),
            card(`${prefix}-a-wine`, BasicCardName.WINE, CardSuit.SPADE, 3),
            card(`${prefix}-a-slash1`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card(`${prefix}-a-slash2`, BasicCardName.ATTACK, CardSuit.CLUB, 8),
            card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        ]
        D.hand = opts.dEmpty ? [] : [card(`${prefix}-d-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 6)]
        B.hand = []
        C.hand = []
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 1
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        const resolveTrace = () => {
            let last: any = null
            for (let i = 0; i < 32; i++) {
                if (s.negateWindow) {
                    const a = aiAct(s, warm)
                    const b = aiAct(s, cool)
                    if (!a && !b) negateWindowTimeout(s)
                    continue
                }
                if (s.pendingResponseQueue.length > 0) {
                    const pending = s.pendingResponseQueue[0]
                    const owner = s.generals[pending.targetGeneralIndex]?.playerId ?? cool
                    takeRespondTrace()
                    const acted = aiAct(s, owner)
                    const tr = takeRespondTrace() as any
                    if (acted && tr) last = tr
                    if (!acted) break
                    continue
                }
                break
            }
            return last
        }
        const resolve = () => { resolveTrace() }
        return { s, A, B, C, D, warm, textFrom, resolve, resolveTrace }
    }
    {
        const { s, A, D, warm, textFrom, resolveTrace } = buildExam31Pair('exam31-seq')
        const opts0 = listPlayOptions(s, warm)
        const at0 = s.log.length
        takePlayTrace()
        const acted1 = aiAct(s, warm)
        const trace1 = takePlayTrace() as any
        const chosen1 = trace1?.candidates?.find((c: any) => c.chosen)
        const dodgeTrace = resolveTrace()
        const log1 = textFrom(at0)
        check('考题31：A 首手不装诸葛连弩、不喝酒，先用普通【杀】打 D 诱出【闪】',
            opts0.some((o) => o.key === 'slash') && !opts0.some((o) => o.key === 'wine')
            && acted1 && chosen1?.key === 'slash'
            && chosen1?.act?.cardId === 'exam31-seq-a-slash1'
            && chosen1?.act?.targetIndices?.join(',') === '0'
            && A.equip.weapon === undefined
            && A.hand.some((c: any) => c.id === 'exam31-seq-a-crossbow')
            && A.hand.some((c: any) => c.id === 'exam31-seq-a-wine')
            && log1.includes('【关羽】对【夏侯渊】使用了♠7【杀】')
            && !log1.includes('饮【酒】') && !log1.includes('装备了')
            && dodgeTrace?.chosen === 'dodge:card'
            && D.hand.length === 0 && D.hp === 3,
            {
                keys: opts0.map((o) => `${o.key}:${o.score}`), chosenKey: chosen1?.key, act: chosen1?.act,
                dodgeChosen: dodgeTrace?.chosen, hold: dodgeTrace?.meta?.hold, log1,
            })

        const at1 = s.log.length
        takePlayTrace()
        const acted2 = aiAct(s, warm)
        const trace2 = takePlayTrace() as any
        const chosen2 = trace2?.candidates?.find((c: any) => c.chosen)
        const log2 = textFrom(at1)
        check('考题31：D 出【闪】后再装备【诸葛连弩】，先不喝酒',
            acted2 && chosen2?.key === 'equip_weapon'
            && chosen2?.act?.cardId === 'exam31-seq-a-crossbow'
            && A.equip.weapon?.name === EquipmentCardName.CROSSBOW
            && D.hp === 3 && D.hand.length === 0
            && log2.includes('装备了♦A【诸葛连弩】')
            && !log2.includes('饮【酒】'),
            { chosenKey: chosen2?.key, act: chosen2?.act, weapon: A.equip.weapon?.name, log2 })

        const at2 = s.log.length
        takePlayTrace()
        const acted3 = aiAct(s, warm)
        const trace3 = takePlayTrace() as any
        const chosen3 = trace3?.candidates?.find((c: any) => c.chosen)
        const log3 = textFrom(at2)
        const at3 = s.log.length
        takePlayTrace()
        const acted4 = aiAct(s, warm)
        const trace4 = takePlayTrace() as any
        const chosen4 = trace4?.candidates?.find((c: any) => c.chosen)
        const lastResp = resolveTrace()
        const log4 = textFrom(at3)
        check('考题31：装诸葛连弩后先【酒】再第二张【杀】，命中造成 2 点伤害',
            acted3 && chosen3?.key === 'wine' && log3.includes('饮【酒】')
            && acted4 && chosen4?.key === 'slash'
            && chosen4?.act?.cardId === 'exam31-seq-a-slash2'
            && chosen4?.act?.targetIndices?.join(',') === '0'
            && lastResp?.chosen === 'dodge:decline'
            && D.hp === 1 && D.hand.length === 0 && A.hp === 3
            && log4.includes('【关羽】对【夏侯渊】使用了♣8【杀】')
            && log4.includes('【酒】加成！杀伤害+1')
            && log4.includes('【夏侯渊】受到 2 点伤害，剩余 1/4'),
            {
                chosen3: chosen3?.key, log3, chosen4: chosen4?.key, act4: chosen4?.act,
                respChosen: lastResp?.chosen, log4, hp: [A.hp, D.hp],
            })
    }
    {
        const { s, A, D, warm, textFrom, resolve } = buildExam31Pair('exam31-empty', { dEmpty: true })
        const at = s.log.length
        takePlayTrace()
        const acted = aiAct(s, warm)
        const trace = takePlayTrace() as any
        const chosen = trace?.candidates?.find((c: any) => c.chosen)
        resolve()
        const log = textFrom(at)
        check('考题31边界：D 手牌为空（无闪可诱）时仍先【酒】再出【杀】',
            acted && chosen?.key === 'wine'
            && D.hand.length === 0 && A.equip.weapon === undefined
            && log.includes('饮【酒】') && !log.includes('装备了'),
            { chosenKey: chosen?.key, act: chosen?.act, log })
    }
    {
        // 杀配额已经用完、手里还握着【杀】时，【诸葛连弩】的价值不是攻击距离而是「续杀」。
        // 修复前武器分只看扩距离，会先偷牌/过牌，把连弩续杀拖到回合结束。
        const { s, A, warm } = buildExam31Pair('exam31-quota')
        const plusHorse = card('exam31-quota-plus-horse', EquipmentCardName.PLUS_HORSE, CardSuit.HEART, 13,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.PLUS_HORSE })
        A.hand = [
            ...A.hand.filter((c: any) => c.name !== BasicCardName.WINE && c.name !== BasicCardName.DODGE),
            plusHorse,
        ]
        s.attackUsedThisTurn = 1
        takePlayTrace()
        const acted = aiAct(s, warm)
        const trace = takePlayTrace() as any
        const chosen = trace?.candidates?.find((c: any) => c.chosen)
        check('诸葛连弩：本回合杀配额已用完且手里还有杀时，先装弩续杀而不是先偷牌',
            acted && chosen?.key === 'equip_weapon' && A.equip.weapon?.name === EquipmentCardName.CROSSBOW,
            {
                chosenKey: chosen?.key, act: chosen?.act,
                scores: trace?.candidates?.map((c: any) => `${c.key}:${c.final ?? c.score}`),
            })
    }
}

// 考题32 欢乐成双：0=D(敌) 1=A(主/暖) 2=B(队友/暖) 3=C(敌)，A3/B3/C3/D3；
//   A【诸葛连弩、杀、闪、桃】，A 只有一张【杀】；D 有且仅有 1 张【闪】；A 到 D 距离 1。
//   正确：先装备【诸葛连弩】作为“后面还有连杀/酒杀”的信号，再用唯一一张【杀】；
//   D 担心后续连杀/酒杀，第一杀留住【闪】不出，A 命中 1 点。若 D 已知 A 只有一张【杀】则应出闪。
// ─────────────────────────────────────────────────────────────
{
    const buildExam32Pair = (prefix: string, opts: { dEmpty?: boolean; dKnowsA?: boolean } = {}) => {
        const s = createPairMatch(Faction.COOL, 4732, false, false, undefined, undefined, true, 'classic2013')
        ;['xiahouyuan', 'guanyu', 'machao', 'zhangfei'].forEach((id, seat) => {
            const res = pairPointPick(s, seat, id)
            if ('error' in res) throw new Error(`考题32 点将失败：${res.error}`)
        })
        s.generals = s.generals.map((g, i) => {
            const def = getGeneralById(g.generalId)!
            const inst = createGeneralInstance(def, g.playerId, PAIR_SEAT_FACTIONS[i], SeatRole.FLANK_A)
            inst.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            return inst
        })
        const [D, A, B, C] = s.generals
        s.generals.forEach((g: any) => {
            g.hand = []
            g.hp = 3
            g.maxHp = 4
            g.equip = {}
            g.hasActed = false
            g.chained = false
            g.judgeZone = []
            g.alive = true
        })
        A.hand = [
            card(`${prefix}-a-crossbow`, EquipmentCardName.CROSSBOW, CardSuit.DIAMOND, 1,
                CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 }),
            card(`${prefix}-a-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card(`${prefix}-a-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 2),
            card(`${prefix}-a-peach`, BasicCardName.PEACH, CardSuit.HEART, 3),
        ]
        D.hand = opts.dEmpty ? [] : [card(`${prefix}-d-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 6)]
        B.hand = []
        C.hand = []
        if (opts.dKnowsA) rememberCards(s, 1, A.hand, '已知')
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 1
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        const resolveTrace = () => {
            let last: any = null
            for (let i = 0; i < 32; i++) {
                if (s.negateWindow) {
                    const a = aiAct(s, warm)
                    const b = aiAct(s, cool)
                    if (!a && !b) negateWindowTimeout(s)
                    continue
                }
                if (s.pendingResponseQueue.length > 0) {
                    const pending = s.pendingResponseQueue[0]
                    const owner = s.generals[pending.targetGeneralIndex]?.playerId ?? cool
                    takeRespondTrace()
                    const acted = aiAct(s, owner)
                    const tr = takeRespondTrace() as any
                    if (acted && tr) last = tr
                    if (!acted) break
                    continue
                }
                break
            }
            return last
        }
        const resolve = () => { resolveTrace() }
        return { s, A, B, C, D, warm, textFrom, resolve, resolveTrace }
    }
    {
        const { s, A, D, warm, textFrom, resolveTrace } = buildExam32Pair('exam32-seq')
        const opts0 = listPlayOptions(s, warm)
        const at0 = s.log.length
        takePlayTrace()
        const acted1 = aiAct(s, warm)
        const trace1 = takePlayTrace() as any
        const chosen1 = trace1?.candidates?.find((c: any) => c.chosen)
        const log1 = textFrom(at0)
        check('考题32：A 先用唯一一张【杀】前，先装备【诸葛连弩】',
            opts0.some((o) => o.key === 'equip_weapon')
            && acted1 && chosen1?.key === 'equip_weapon'
            && chosen1?.act?.cardId === 'exam32-seq-a-crossbow'
            && A.equip.weapon?.name === EquipmentCardName.CROSSBOW
            && log1.includes('装备了♦A【诸葛连弩】')
            && !log1.includes('对【夏侯渊】使用了')
            && D.hp === 3 && D.hand.length === 1,
            { keys: opts0.map((o) => `${o.key}:${o.score}`), chosenKey: chosen1?.key, act: chosen1?.act, log1 })

        const at1 = s.log.length
        takePlayTrace()
        const acted2 = aiAct(s, warm)
        const trace2 = takePlayTrace() as any
        const chosen2 = trace2?.candidates?.find((c: any) => c.chosen)
        const dodgeTrace = resolveTrace()
        const log2 = textFrom(at1)
        check('考题32：首张【杀】命中后 D 留【闪】不出，A 造成 1 点伤害',
            acted2 && chosen2?.key === 'slash'
            && chosen2?.act?.cardId === 'exam32-seq-a-slash'
            && chosen2?.act?.targetIndices?.join(',') === '0'
            && dodgeTrace?.chosen === 'dodge:decline'
            && dodgeTrace?.meta?.hold?.hold === true
            && dodgeTrace?.meta?.hold?.futureDamage >= 2
            && dodgeTrace?.meta?.hold?.futureRisk >= 0.5
            && D.hp === 2 && D.hand.length === 1
            && D.hand.some((c: any) => c.id === 'exam32-seq-d-dodge')
            && log2.includes('【关羽】对【夏侯渊】使用了♠7【杀】')
            && log2.includes('【夏侯渊】没有出【闪】')
            && log2.includes('【夏侯渊】受到 1 点伤害，剩余 2/4'),
            {
                chosenKey: chosen2?.key, act: chosen2?.act, respChosen: dodgeTrace?.chosen,
                hold: dodgeTrace?.meta?.hold, log2, hp: [A.hp, D.hp], dHand: D.hand.map((c: any) => c.name),
            })
    }
    {
        const { s, A, D, warm, textFrom, resolveTrace } = buildExam32Pair('exam32-known', { dKnowsA: true })
        takePlayTrace()
        const acted1 = aiAct(s, warm)
        const trace1 = takePlayTrace() as any
        const chosen1 = trace1?.candidates?.find((c: any) => c.chosen)
        const at1 = s.log.length
        takePlayTrace()
        const acted2 = aiAct(s, warm)
        const trace2 = takePlayTrace() as any
        const chosen2 = trace2?.candidates?.find((c: any) => c.chosen)
        const dodgeTrace = resolveTrace()
        const log2 = textFrom(at1)
        check('考题32边界：D 已看清 A 只有一张【杀】时仍正常出【闪】',
            acted1 && chosen1?.key === 'equip_weapon' && A.equip.weapon?.name === EquipmentCardName.CROSSBOW
            && acted2 && chosen2?.key === 'slash'
            && dodgeTrace?.chosen === 'dodge:card'
            && dodgeTrace?.meta?.hold?.hold === false
            && D.hp === 3 && D.hand.length === 0
            && /【夏侯渊】出了[^\n]*【闪】（1\/1）/.test(log2),
            {
                chosenKey: chosen2?.key, respChosen: dodgeTrace?.chosen, hold: dodgeTrace?.meta?.hold,
                log2, hp: D.hp, dHand: D.hand.length,
            })
    }
    {
        const { s, A, D, warm, textFrom, resolve } = buildExam32Pair('exam32-empty', { dEmpty: true })
        const at = s.log.length
        takePlayTrace()
        const acted = aiAct(s, warm)
        const trace = takePlayTrace() as any
        const chosen = trace?.candidates?.find((c: any) => c.chosen)
        resolve()
        const log = textFrom(at)
        check('考题32边界：D 手牌为空（无闪可诱）时不先装诸葛连弩，直接出【杀】',
            acted && chosen?.key === 'slash'
            && A.equip.weapon === undefined
            && D.hp === 2
            && log.includes('【关羽】对【夏侯渊】使用了♠7【杀】') && !log.includes('装备了'),
            { chosenKey: chosen?.key, act: chosen?.act, log, weapon: A.equip.weapon?.name })
    }
}

// 考题33 统率三军（3v3 白板）：A/B/C 己方边锋/主帅/边锋，D/E/F 敌边锋/主帅/边锋；
//   A3/B3/C1/D3/E3/F3；B【杀、闪、桃、顺手牵羊】，C【杀、闪】，敌方 D/E/F 已知各有【杀】且范围覆盖 C。
//   C 在敌方 D/F 之后才行动且只有 1 血：B 应主动【杀】C，C 不闪、B 不救，C 死亡后由 B 拿击杀奖励摸 2 张，
//   同时避免敌方击杀 C 摸 2 张（里外里 4 张牌差）。
// ─────────────────────────────────────────────────────────────
{
    const buildExam33 = (prefix: string, opts: { onlyDEnemy?: boolean; aPeach?: boolean } = {}) => {
        setRandomSeed(4733)
        const s = createLocalMatch(Faction.WARM, 4733, true)
        const ids = ['zhangfei', 'guanyu', 'machao', 'xiahouyuan', 'zhenji', 'sunquan']
        const factions = [Faction.COOL, Faction.COOL, Faction.COOL, Faction.WARM, Faction.WARM, Faction.WARM]
        const roles = [SeatRole.FLANK_A, SeatRole.COMMANDER, SeatRole.FLANK_B,
            SeatRole.FLANK_B, SeatRole.COMMANDER, SeatRole.FLANK_A]
        s.generals = ids.map((id, i) => {
            const def = getGeneralById(id)!
            const g = createGeneralInstance(def, s.factionPlayerIds[factions[i]], factions[i], roles[i])
            g.lostSkills = [...def.skills.map((sk) => sk.id), ...(def.grantedSkills ?? []).map((sk) => sk.id)]
            g.hand = []
            g.hp = 3
            g.maxHp = 4
            g.hasActed = false
            g.equip = {}
            g.chained = false
            g.judgeZone = []
            g.alive = true
            return g
        })
        const [F, E, D, C, B, A] = s.generals
        C.hp = 1
        E.equip.weapon = card(`${prefix}-e-qinggang`, EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
        F.equip.weapon = card(`${prefix}-f-kylin`, EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
        B.hand = [
            card(`${prefix}-b-slash`, BasicCardName.ATTACK, CardSuit.SPADE, 7),
            card(`${prefix}-b-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 6),
            card(`${prefix}-b-peach`, BasicCardName.PEACH, CardSuit.HEART, 3),
            card(`${prefix}-b-steal`, TrickCardName.STEAL, CardSuit.SPADE, 4, CardCategory.TRICK),
        ]
        C.hand = [
            card(`${prefix}-c-slash`, BasicCardName.ATTACK, CardSuit.CLUB, 8),
            card(`${prefix}-c-dodge`, BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        ]
        A.hand = opts.aPeach
            ? [card(`${prefix}-a-peach`, BasicCardName.PEACH, CardSuit.HEART, 4)]
            : []
        for (const [idx, enemy, label] of [[2, D, 'd'], [1, E, 'e'], [0, F, 'f']] as const) {
            enemy.hand = [card(`${prefix}-${label}-slash`, BasicCardName.ATTACK, CardSuit.SPADE, idx + 6)]
            rememberCards(s, idx, enemy.hand, '已知')
        }
        E.hasActed = true
        if (opts.onlyDEnemy) F.hasActed = true
        s.log = []
        s.phase = GamePhase.PLAYING
        s.turnPhase = TurnPhase.ACTION
        s.activeGeneralIndex = 4
        s.activePlayerFaction = Faction.WARM
        s.attackUsedThisTurn = 0
        s.pendingResponseQueue = []
        s.negateWindow = undefined
        s.roundState = { roundNumber: 1, firstMover: Faction.COOL, currentActionStep: 3, turnsThisRound: 1 }
        s.deck = Array.from({ length: 20 }, (_, i) =>
            card(`${prefix}-deck${i}`, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
        const warm = s.factionPlayerIds[Faction.WARM]
        const cool = s.factionPlayerIds[Faction.COOL]
        const textFrom = (from: number) => s.log.slice(from).map((l: any) => l.text).join(' | ')
        const resolveTraces = () => {
            const out: Array<{ type: string; target: number; trace: any }> = []
            for (let i = 0; i < 32; i++) {
                if (s.negateWindow) {
                    const a = aiAct(s, warm)
                    const b = aiAct(s, cool)
                    if (!a && !b) negateWindowTimeout(s)
                    continue
                }
                if (s.pendingResponseQueue.length > 0) {
                    const pending = s.pendingResponseQueue[0]
                    const owner = s.generals[pending.targetGeneralIndex]?.playerId ?? cool
                    takeRespondTrace()
                    const acted = aiAct(s, owner)
                    const tr = takeRespondTrace() as any
                    if (acted && tr) out.push({ type: pending.type, target: pending.targetGeneralIndex, trace: tr })
                    if (!acted) break
                    continue
                }
                break
            }
            return out
        }
        return { s, F, E, D, C, B, A, warm, cool, textFrom, resolveTraces }
    }
    {
        const { s, F, E, D, C, B, A, warm, textFrom, resolveTraces } = buildExam33('exam33-main')
        const info = doomedFlankInfo(s, warm, 3)
        check('考题33探针：敌方边锋联动合计威胁足以击杀 C（不会误判为安全）',
            !!info && info.doomed === true
            && info.upcomingEnemies.join(',') === '0,2'
            && info.slashAttempts > 2.5 && info.dodgeCards === 1
            && info.rescuePeaches === 1 && info.capacity === 2
            && info.incomingDamage >= 2.0,
            { info })

        const opts = listPlayOptions(s, warm)
        const at = s.log.length
        takePlayTrace()
        const acted = aiAct(s, warm)
        const trace = takePlayTrace() as any
        const chosen = trace?.candidates?.find((c: any) => c.chosen)
        const resp = resolveTraces()
        const log = textFrom(at)
        const dodgeTrace = resp.find((r) => r.type === ResponseType.DODGE && r.target === 3)?.trace
        const peachTrace = resp.find((r) => r.type === ResponseType.PEACH_SAVE_ASK && r.target === 4)?.trace
        check('考题33：B 对必死的己方边锋 C 使用【杀】，C 不闪并被打进濒死',
            opts.some((o) => o.key === 'slash_ally')
            && acted && chosen?.key === 'slash_ally'
            && chosen?.act?.cardId === 'exam33-main-b-slash'
            && chosen?.act?.targetIndices?.join(',') === '3'
            && dodgeTrace?.chosen === 'dodge:decline'
            && dodgeTrace?.meta?.flankSacrifice === true
            && log.includes('【甄姬】对【夏侯渊】使用了♠7【杀】')
            && log.includes('【夏侯渊】没有出【闪】')
            && log.includes('【夏侯渊】受到 1 点伤害，剩余 0/4')
            && log.includes('【夏侯渊】进入濒死状态！'),
            {
                keys: opts.map((o) => `${o.key}:${o.score}`), chosenKey: chosen?.key,
                act: chosen?.act, dodgeChosen: dodgeTrace?.chosen, dodgeMeta: dodgeTrace?.meta, log,
            })
        check('考题33：B 不救必死边锋 C（保留【桃】），C 死亡后由 B 获得击杀奖励摸 2 张',
            peachTrace?.chosen === 'peach_save_ask:decline'
            && peachTrace?.candidates?.some((c: any) =>
                c.key === 'peach_save_ask:decline' && c.score === 96 && /必死边锋/.test(c.note ?? ''))
            && C.alive === false && C.hp === 0
            && log.includes('【夏侯渊】阵亡！')
            && log.includes('【甄姬】获得击杀奖励，摸 2 张牌')
            && !/【(张飞|关羽|马超)】获得击杀奖励/.test(log)
            && B.hand.length === 5
            && B.hand.some((c: any) => c.id === 'exam33-main-b-peach')
            && !B.hand.some((c: any) => c.id === 'exam33-main-b-slash')
            && D.hand.length === 1 && E.hand.length === 1 && F.hand.length === 1,
            {
                peachChosen: peachTrace?.chosen, peachCandidates: peachTrace?.candidates,
                alive: C.alive, hp: C.hp, bHand: B.hand.map((c: any) => c.name),
                enemyHands: [D.hand.length, E.hand.length, F.hand.length], log,
            })
        void A
    }
    {
        // 有可杀的敌人时，主动收己方必死边锋不能压过对敌出杀（seed1003 错手回归）。
        const both = buildExam33('exam33-enemy')
        both.B.equip.minus_horse = card('exam33-enemy-b-horse', EquipmentCardName.MINUS_HORSE, CardSuit.HEART, 13,
            CardCategory.EQUIPMENT, { equipSlot: EquipSlot.MINUS_HORSE })
        const opts = listPlayOptions(both.s, both.warm)
        const ally = opts.find((o) => o.key === 'slash_ally')
        const enemy = opts.find((o) => o.key === 'slash')
        check('考题33边界：有可杀敌人时，对敌出杀优先于自收必死边锋',
            !!ally && !!enemy && enemy.score > ally.score,
            { keys: opts.map((o) => `${o.key}:${o.score}`) })
    }
    {
        const one = buildExam33('exam33-one', { onlyDEnemy: true })
        const info = doomedFlankInfo(one.s, one.warm, 3)
        const opts = listPlayOptions(one.s, one.warm)
        check('考题33边界：只有一名敌方边锋能出手时 C 不算必死，B 不收 C',
            !!info && info.doomed === false && info.capacity === 2
            && info.incomingDamage < info.capacity
            && !opts.some((o) => o.key === 'slash_ally'),
            { info, keys: opts.map((o) => `${o.key}:${o.score}`) })
    }
    {
        const save = buildExam33('exam33-save', { aPeach: true })
        const info = doomedFlankInfo(save.s, save.warm, 3)
        const opts = listPlayOptions(save.s, save.warm)
        handleUseCard(save.s, save.B.playerId, {
            cardId: 'exam33-save-b-slash', targetIndices: [3],
        } as any)
        const resp = save.resolveTraces()
        const dodgeTrace = resp.find((r) => r.type === ResponseType.DODGE && r.target === 3)?.trace
        check('考题33边界：己方有额外【桃】能救回 C 时不算必死，C 正常出【闪】',
            !!info && info.doomed === false && info.capacity === 3
            && !opts.some((o) => o.key === 'slash_ally')
            && dodgeTrace?.chosen === 'dodge:card'
            && save.C.alive === true && save.C.hp === 1 && save.C.hand.length === 1,
            {
                info, keys: opts.map((o) => `${o.key}:${o.score}`),
                dodgeChosen: dodgeTrace?.chosen, hp: save.C.hp,
                cHand: save.C.hand.map((c: any) => c.name),
            })
    }
}


// ── 候选层与结算层同口径：陷阵无视防具也应让黑杀可以选仁王盾目标 ──────────
{
    const s = build(['gaoshun_jie', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 4323)
    const gs = s.generals[3]
    const victim = s.generals[2]
    victim.hp = 3
    victim.hand = []
    victim.equip.armor = {
        ...card('xz2-armor', EquipmentCardName.NIOH_SHIELD, CardSuit.CLUB, 2, CardCategory.EQUIPMENT),
        category: CardCategory.EQUIPMENT,
        equipSlot: 'armor',
    } as any
    gs.hand = [card('xz2-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.turnSerial = 77
    ;(gs as any).xianzhenTurn = 77
    ;(gs as any).ignoreArmorTargetIndex = 2
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    takePlayTrace()
    const acted = aiAct(s, gs.playerId!)
    const trace = takePlayTrace() as any
    check('陷阵无视防具：黑杀仍把仁王盾敌人列为候选目标',
        acted && !!trace?.candidates?.some((c: any) => c.key === 'slash' && c.act?.targetIndices?.includes(2)),
        { acted, keys: trace?.candidates?.map((c: any) => c.key), acts: trace?.candidates?.map((c: any) => c.act?.targetIndices) })
    // 斩杀线也必须吃同一份口径：1 血仁王盾目标在陷阵赢后应被判为可斩杀（用干净局面，避免上一步 aiAct 已出牌）
    const ls = build(['gaoshun_jie', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'guojia'], 4324)
    const lgs = ls.generals[3]
    const lvictim = ls.generals[2]
    lvictim.hp = 1
    lvictim.hand = []
    lvictim.equip.armor = {
        ...card('xz2-armor-l', EquipmentCardName.NIOH_SHIELD, CardSuit.CLUB, 2, CardCategory.EQUIPMENT),
        category: CardCategory.EQUIPMENT,
        equipSlot: 'armor',
    } as any
    lgs.hand = [card('xz2-slash-l', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    ls.turnSerial = 78
    ;(lgs as any).xianzhenTurn = 78
    ;(lgs as any).ignoreArmorTargetIndex = 2
    ls.activeGeneralIndex = 3
    ls.turnPhase = TurnPhase.ACTION
    const xzLine = lethalLine(ls, lgs.playerId!, 2)
    check('陷阵无视防具：黑杀对 1 血仁王盾目标进入斩杀线',
        xzLine.lethal && xzLine.sources.includes('杀'), xzLine)
    // 伤害预测也必须吃同一份无视防具口径：火杀打藤甲按 1 点而非 2 点
    victim.equip.armor = {
        ...card('xz2-vine', EquipmentCardName.VINE, CardSuit.CLUB, 2, CardCategory.EQUIPMENT),
        category: CardCategory.EQUIPMENT,
        equipSlot: 'armor',
    } as any
    const fireSlash = card('xz2-fire', BasicCardName.FIRE_SLASH, CardSuit.HEART, 4)
    check('陷阵无视防具：火杀打藤甲的伤害预测按 1 点',
        slashDamageAgainst(s, gs, victim, fireSlash) === 1,
        { damage: slashDamageAgainst(s, gs, victim, fireSlash) })
}


// ── 多副本锦囊颜色：黑/红决斗同时在手，帷幕目标应能用红决斗进入斩杀线 ──────────
{
    const s = build(['lvbu', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'jiaxu'], 4325)
    const active = s.generals[3]
    const target = s.generals[2]
    target.hp = 1
    target.hand = []
    active.hand = [
        card('md-duel-black', TrickCardName.DUEL, CardSuit.SPADE, 7, CardCategory.TRICK),
        card('md-duel-red', TrickCardName.DUEL, CardSuit.DIAMOND, 7, CardCategory.TRICK),
        card('md-atk-1', BasicCardName.ATTACK, CardSuit.SPADE, 8),
        card('md-atk-2', BasicCardName.ATTACK, CardSuit.CLUB, 9),
    ]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 79
    const line = lethalLine(s, active.playerId!, 2)
    check('锦囊多副本颜色：红决斗不应被先找到的黑决斗遮蔽（帷幕目标斩杀线）',
        line.lethal && line.sources.includes('决斗'), line)
}


// ── 多副本锦囊颜色：黑/红乐不思蜀同时在手，帷幕目标应能用红乐不思蜀 ──────────
{
    const s = build(['lvbu', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'jiaxu'], 4326)
    const active = s.generals[3]
    // 让另外两名敌人已有乐不思蜀，确保新贴的乐只能落在贾诩身上
    const dummyOver = card('md-over-dummy', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6, CardCategory.TRICK, { trickType: TrickType.DELAYED })
    s.generals[0].judgeZone = [{ ...dummyOver, id: 'md-over-dummy-0' }]
    s.generals[1].judgeZone = [{ ...dummyOver, id: 'md-over-dummy-1' }]
    active.hand = [
        card('md-over-black', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK, { trickType: TrickType.DELAYED }),
        card('md-over-red', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6, CardCategory.TRICK, { trickType: TrickType.DELAYED }),
    ]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 80
    const opts = listPlayOptions(s, active.playerId!)
    const overOpt = opts.find((o) => o.key === 'overindulgence')
    const played = overOpt ? runPlayOption(s, active.playerId!, overOpt.id) : false
    check('锦囊多副本颜色：红乐不思蜀不应被黑乐不思蜀遮蔽（帷幕目标）',
        played && s.generals[2].judgeZone.some((c) => c.id === 'md-over-red'),
        { opts: opts.map((o) => o.key), played, targetJudge: s.generals[2].judgeZone.map((c) => c.id) })
}


// ── 智迟（陈宫）：本回合受伤后【杀】和普通锦囊对其无效，候选层不能再报价 ──────────
{
    const s = build(['lvbu', 'liubei', 'sunquan'], ['caocao', 'zhenji', 'chengong'], 4327)
    const active = s.generals[3]
    s.generals[0].alive = false
    s.generals[1].alive = false
    const cg = s.generals[2]
    cg.hp = 1
    cg.hand = []
    ;(cg as any).zhichiImmuneTurn = 3
    active.hand = [
        card('zc-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zc-fire', TrickCardName.FIRE_ATTACK, CardSuit.HEART, 2, CardCategory.TRICK),
        card('zc-duel', TrickCardName.DUEL, CardSuit.DIAMOND, 7, CardCategory.TRICK),
        card('zc-heart', BasicCardName.DODGE, CardSuit.HEART, 8),
    ]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 81
    const opts = listPlayOptions(s, active.playerId!)
    check('智迟：普通杀/火攻/决斗不应向免疫中的陈宫报价',
        !opts.some((o) => /^(slash|fire_attack|duel)/.test(o.key)),
        { opts: opts.map((o) => o.key) })
}

// 评鉴（界许劭）：xushaoJieGrants 未清空时引擎拒绝再发动，AI 不得重复报价
{
    const s = build(['caocao', 'guojia', 'huatuo'], ['xushao_jie', 'zhenji', 'machao'], 7732)
    const xu = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    xu.yingmenVisitors = ['guojia']
    xu.xushaoJieGrants = ['guojia_tiandu']
    xu.xushaoJieGrantVisitor = ['guojia']
    const keys = listPlayOptions(s, xu.playerId!).map((o) => o.key)
    check('评鉴：已有待发动访客技能时不再报价',
        !keys.includes('skill:xushao_jie_pingjian'),
        keys.filter((k) => k.includes('pingjian')))
}

// 通绝（刘焉）：只能交给其他群势力角色；同阵营不等于同势力
{
    const s = build(['caocao', 'sunquan', 'huatuo'], ['liuyan', 'zhenji', 'machao'], 7733)
    const ly = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    ly.hand = [card('ly-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const keys = listPlayOptions(s, ly.playerId!).map((o) => o.key)
    check('通绝：场上没有其他群势力角色时不报价',
        !keys.includes('skill:liuyan_tongjue'),
        keys.filter((k) => k.includes('tongjue')))
}

// 滔乱（张让）：本回合杀次数已满时不得再报价「当【杀】使用」（引擎会按杀次数上限拒绝）
{
    const s = build(['caocao', 'sunquan', 'huatuo'], ['zhangrang', 'zhenji', 'machao'], 7734)
    const zr = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.attackUsedThisTurn = 1
    zr.hand = [card('zr-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        card('zr-peach', BasicCardName.PEACH, CardSuit.HEART, 4)]
    const keys = listPlayOptions(s, zr.playerId!).map((o) => o.key)
    check('滔乱：杀次数已满不再报价',
        !keys.some((k) => k.includes('taoluan')),
        keys.filter((k) => k.includes('taoluan')))
}

// 劝谏/绝忾余波：本回合不能使用手牌时，AI 不应再报价任何手牌
{
    const s = build(['caocao', 'sunquan', 'huatuo'], ['huangquan', 'zhenji', 'machao'], 7735)
    const hq = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    hq.cannotUseHandTurn = 3
    hq.hand = [card('hq-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('hq-peach', BasicCardName.PEACH, CardSuit.HEART, 4)]
    check('劝谏：不能使用手牌时 cardUseInfo 判定不可用',
        !cardUseInfo(s, hq.playerId!, 'hq-atk').usable,
        cardUseInfo(s, hq.playerId!, 'hq-atk'))
}

// 缔盟（界鲁肃）：AI 候选应能直接执行不被引擎拒绝（弃牌代价延后到本阶段结束时结算）
{
    // 人类方在 generals[3..5]、AI 方在 generals[0..2]：被测的界鲁肃放在人类首位（generals[3]）
    const s = build(['lusu_jie', 'zhenji', 'machao'], ['caocao', 'sunquan', 'huatuo'], 7736)
    const ls = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    ls.hand = [card('ls-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('ls-b', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.generals[4].hand = []
    s.generals[0].hand = [card('cc-a', BasicCardName.PEACH, CardSuit.HEART, 4)]
    const dmOpt = listPlayOptions(s, ls.playerId!).find((o) => o.key.includes('dimeng'))
    check('缔盟：候选自动带上弃牌成本牌，执行不被拒',
        !!dmOpt && runPlayOption(s, ls.playerId!, dmOpt.id), dmOpt?.key)
}

// 讽言（丁夫人）：两种模式都用过之后不得再报价（引擎会以「无可发动项」拒绝）
{
    const s = build(['caocao', 'sunquan', 'huatuo'], ['dingfuren', 'zhenji', 'machao'], 7737)
    const df = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnSerial = 42
    df.dingfurenFengyanHandTurn = 42
    df.dingfurenFengyanSlashTurn = 42
    const keys = listPlayOptions(s, df.playerId!).map((o) => o.key)
    check('讽言：两种模式用尽后不再报价',
        !keys.some((k) => k.includes('fengyan')),
        keys.filter((k) => k.includes('fengyan')))
}

// 博洽（荀勖）：当【杀】使用同样受杀次数与攻击范围限制
{
    const s = build(['caocao', 'sunquan', 'huatuo'], ['xunxu', 'zhenji', 'machao'], 7738)
    const xx = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.attackUsedThisTurn = 1
    xx.hand = [card('xx-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('xx-b', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('xx-c', BasicCardName.PEACH, CardSuit.CLUB, 5)]
    const keys = listPlayOptions(s, xx.playerId!).map((o) => o.key)
    check('博洽：杀次数已满不再报价',
        !keys.some((k) => k.includes('boqia')),
        keys.filter((k) => k.includes('boqia')))
}

// 野破（刘繇）：已受伤数=手牌数时当【杀】也要服从杀次数上限
{
    const s = build(['caocao', 'sunquan', 'huatuo'], ['liuyao', 'zhenji', 'machao'], 7739)
    const ly = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    s.turnSerial = 51
    s.attackUsedThisTurn = 1
    s.generals[2].hp = s.generals[2].maxHp - 1
    ly.hand = [card('lyp-atk', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const keys = listPlayOptions(s, ly.playerId!).map((o) => o.key)
    check('野破：杀次数已满不再报价当杀',
        !keys.some((k) => k.includes('yepo')),
        keys.filter((k) => k.includes('yepo')))
}

{
    // 强峙（郑浑）：自己只有 1 张牌、目标 3 张牌时 AI 也必须凑满三张，不能按自己区域截断
    const s = build(['caocao', 'sunquan', 'huatuo'], ['zhenghun', 'guojia', 'zhenji'], 971)
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 7
    const zh = s.generals[0]
    const victim = s.generals[3]
    zh.hand = [card('qzp-self', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    victim.hand = [
        card('qzp-a', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('qzp-b', BasicCardName.PEACH, CardSuit.DIAMOND, 4),
        card('qzp-c', BasicCardName.ATTACK, CardSuit.CLUB, 5),
    ]
    const before = zh.hand.length + victim.hand.length
    const used = handleUseSkill(s, AI_PLAYER_ID, { skillId: 'zhenghun_qiangzhi', targetIndices: [3] } as any)
    check('强峙：AI 执行技能后弹出选三张牌询问',
        !(used && 'error' in (used as any)) && !!findPending(s, 'zhenghun_qiangzhi_pick'), queue(s))
    aiRespond(s, AI_PLAYER_ID)
    const after = zh.hand.length + victim.hand.length
    check('强峙：AI 跨双方区域凑满三张，询问被消化',
        !findPending(s, 'zhenghun_qiangzhi_pick') && before - after === 3,
        `before=${before} after=${after} queue=${queue(s)}`)
}

{
    // 界张春华【翦灭】：黑牌更多但【杀】全是黑牌，选黑会先弃光自己的杀再发起必输决斗；应改选红。
    const s = createLocalMatch(Faction.COOL, 9128)
    const self: any = {
        hand: [
            card('jm-red1', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
            card('jm-red2', TrickCardName.DISMANTLE, CardSuit.HEART, 3, CardCategory.TRICK),
            card('jm-black1', BasicCardName.ATTACK, CardSuit.SPADE, 8),
            card('jm-black2', BasicCardName.THUNDER_SLASH, CardSuit.CLUB, 9),
            card('jm-black3', BasicCardName.WINE, CardSuit.CLUB, 3),
            card('jm-black4', EquipmentCardName.ZHANGBA_SPEAR, CardSuit.SPADE, 12, CardCategory.EQUIPMENT),
        ],
    }
    const opts = [{ action: 'red', label: '红色' }, { action: 'black', label: '黑色' }]
    const choice = pickSkillOption(s, self, AI_PLAYER_ID, 'zhangchunhua_jianmie', opts, {})
    const oppChoice = pickSkillOption(s, self, AI_PLAYER_ID, 'zhangchunhua_jianmie_opp', opts, {})
    check('翦灭：弃多颜色会弃掉自己全部【杀】时改选能留住【杀】的颜色',
        choice === 'red' && oppChoice === 'red', { choice, oppChoice })
}

{
    // 法恩（界陈群）：只给自己/队友摸牌；敌方被横置时不能白送对手一张牌
    const s = build(['zhangfei', 'liubei', 'huatuo'], ['chenqun', 'caocao', 'zhenji'], 9128)
    const foePayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'chenqun_faen', chenqun_faen_targetIndex: 3 } as any, 0, foePayload)
    const allyPayload: any = {}
    respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'chenqun_faen', chenqun_faen_targetIndex: 1 } as any, 0, allyPayload)
    check('法恩（界陈群）：横置/翻面的是敌人时不给其摸牌，只有队友才发动',
        foePayload.action === 'decline' && allyPayload.action === 'confirm', { foePayload, allyPayload })
}

{
    // 截路（谋朱然）：弃牌优先装备，敌人藤甲点数小；手里有【桃】12 时先截路再吃桃可稳定追加 1 点伤害
    const s = build(['liru', 'caocao', 'liubei'], ['zhuran_mou', 'guojia', 'zhenji'], 7741)
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 7
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    const zr = s.generals[0]
    zr.hp = 1
    zr.hand = [
        card('jl-p', BasicCardName.PEACH, CardSuit.HEART, 12),
        card('jl-l', TrickCardName.LIGHTNING, CardSuit.SPADE, 1, CardCategory.TRICK),
    ]
    const jlTarget = s.generals[3]
    jlTarget.chained = true
    jlTarget.equip.armor = card('jl-v', EquipmentCardName.VINE, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    jlTarget.hand = [
        card('jl-h1', BasicCardName.PEACH, CardSuit.HEART, 8),
        card('jl-h2', BasicCardName.DODGE, CardSuit.DIAMOND, 9),
    ]
    aiAct(s, AI_PLAYER_ID)
    const log = s.log.map((l) => l.text).join(' | ')
    check('截路：能借藤甲低点数弃牌加桃触发伤害时，先截路而不是先贴闪电',
        log.includes('【截路】'), log)
}

{
    // 相赴由【一心】复制给男性角色后，合法目标应是其他女性；全场只有男性时不能报价，否则引擎会拒
    const s = build(['caocao', 'liubei', 'huatuo'], ['sunquan', 'guojia', 'machao'], 7740)
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 7
    s.activeGeneralIndex = 3
    s.activePlayerFaction = s.generals[3].faction
    const holder = s.generals[3]
    holder.acquiredSkills = ['liulanzhi_xiangfu']
    holder.hp = Math.max(1, holder.maxHp - 1)
    holder.hand = [
        card('xf-1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('xf-2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    takeRejectedActions()
    aiAct(s, AI_PLAYER_ID)
    const rejected = takeRejectedActions()
    check('相赴（一心复制给男性）：全场无其他女性时不再报价，避免引擎拒绝',
        !rejected.some((r) => r.action.includes('liulanzhi_xiangfu')), rejected)
}

{
    // 换装：已有诸葛连弩、手里只有丈八蛇矛且没有【杀】时，长手武器只多 reachGain 20 分；
    // 旧口径 `<= 20` 会把等号一起跳过，AI 永远不会把连弩换成能打到更远目标的武器。
    const s = build(['caocao', 'liubei', 'huatuo'], ['sunquan', 'guojia', 'machao'], 7742)
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 7
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    const sw = s.generals[0]
    sw.hand = [card('sw-zb', EquipmentCardName.ZHANGBA_SPEAR, CardSuit.SPADE, 12,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 3 })]
    sw.equip.weapon = card('sw-xb', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 1 })
    const wkeys = listPlayOptions(s, sw.playerId!).map((o) => o.key)
    check('换装：连弩换成长手武器只多 reachGain 20 分时也要报价，不能被阈值等号卡住',
        wkeys.includes('equip_weapon'), wkeys)
}

{
    // 截路：可连续发动多次，只有最后一次弃牌会承接“下一张进入弃牌堆的牌”。
    // 多个横置目标时先弃高点数装备的曹操（Q12 方天），把低点数装备的刘备（♠2 藤甲）留到最后，
    // 否则最后一次弃掉 Q12 后手里的【桃】12 追不上，伤害白丢。
    const s = build(['liru', 'caocao', 'liubei'], ['zhuran_mou', 'guojia', 'zhenji'], 7743)
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 7
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    const zr2 = s.generals[0]
    zr2.hp = 1
    zr2.hand = [
        card('jl2-p', BasicCardName.PEACH, CardSuit.HEART, 12),
        card('jl2-l', TrickCardName.LIGHTNING, CardSuit.SPADE, 1, CardCategory.TRICK),
    ]
    const highFoe = s.generals[4]
    highFoe.chained = true
    highFoe.hand = [card('jl2-h', BasicCardName.DODGE, CardSuit.DIAMOND, 8)]
    highFoe.equip.weapon = card('jl2-w', EquipmentCardName.FANGTIAN_HALBERD, CardSuit.DIAMOND, 12,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 4 })
    const lowFoe = s.generals[5]
    lowFoe.chained = true
    lowFoe.hand = [
        card('jl2-a', BasicCardName.PEACH, CardSuit.HEART, 8),
        card('jl2-b', BasicCardName.DODGE, CardSuit.DIAMOND, 9),
        card('jl2-c', BasicCardName.ATTACK, CardSuit.CLUB, 6),
    ]
    lowFoe.equip.armor = card('jl2-v', EquipmentCardName.VINE, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    s.log = []
    aiAct(s, AI_PLAYER_ID)
    const firstJl = s.log.map((l) => l.text).join(' | ')
    check('截路：多个横置目标时先弃高点数装备目标，把低点数目标留到最后',
        firstJl.includes('重置【曹操】并弃置♦Q【方天画戟】') && !firstJl.includes('重置【刘备】'), firstJl)
}

console.log('[策略增强：反侧 / 笔心 / 指逆]')
{
    // 反侧：没有桃园/出其不意收益时，场上有装备也能报价「洞烛先机」，不再白丢一项主动用法。
    const fc = build(['caocao', 'guojia', 'huatuo'], ['changxi', 'sunquan', 'zhenji'], 9201)
    fc.activeGeneralIndex = 0
    fc.activePlayerFaction = Faction.COOL
    fc.turnSerial = 1
    const fcSelf = fc.generals[0]
    fcSelf.hand = []
    fcSelf.hp = fcSelf.maxHp
    fcSelf.equip.weapon = card('fc-w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 2 })
    const fcOpts = listPlayOptions(fc, AI_PLAYER_ID).map((o) => o.key)
    check('反侧：仅剩洞烛先机可用时也会报价', fcOpts.includes('skill:changxi_fance'), fcOpts.join(','))
    const fcBare = build(['caocao', 'guojia', 'huatuo'], ['changxi', 'sunquan', 'zhenji'], 9202)
    fcBare.activeGeneralIndex = 0
    fcBare.activePlayerFaction = Faction.COOL
    fcBare.turnSerial = 1
    fcBare.generals[0].hand = []
    fcBare.generals[0].hp = fcBare.generals[0].maxHp
    const fcBareOpts = listPlayOptions(fcBare, AI_PLAYER_ID).map((o) => o.key)
    check('反侧：场牌也没有时不空报价', !fcBareOpts.includes('skill:changxi_fance'), fcBareOpts.join(','))

    // 笔心：声明类别时选手牌代价最小的一类——手里 0 张装备牌，就优先声明装备白摸三张。
    const bx = build(['caocao', 'guojia', 'huatuo'], ['zhangzhi', 'sunquan', 'zhenji'], 9203)
    const bxSelf = bx.generals[0]
    bxSelf.hand = [
        card('bx-b1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('bx-b2', BasicCardName.DODGE, CardSuit.HEART, 8),
        card('bx-t1', TrickCardName.DUEL, CardSuit.CLUB, 9, CardCategory.TRICK),
    ]
    const bxPayload: any = {}
    respondSkillActivateConfirm(bx, AI_PLAYER_ID, {
        skillId: 'zhangzhi_bixin',
        options: [{ action: 'basic', label: '基本牌' }, { action: 'trick', label: '锦囊牌' }, { action: 'equip', label: '装备牌' }],
    } as any, 0, bxPayload)
    check('笔心：AI 优先声明手里没有牌的类别，零成本摸三张', bxPayload.action === 'equip', bxPayload.action)

    // 指逆：挑手牌最多的敌人，保证展示满三张并提高三张伤害牌触发概率。
    const wz = build(['caocao', 'guojia', 'huatuo'], ['wangbi', 'sunquan', 'zhenji'], 9204)
    wz.generals[3].hand = [card('wz-3', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    wz.generals[4].hand = [
        card('wz-4a', BasicCardName.ATTACK, CardSuit.HEART, 4),
        card('wz-4b', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
        card('wz-4c', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    wz.generals[5].hand = [
        card('wz-5a', BasicCardName.ATTACK, CardSuit.CLUB, 7),
        card('wz-5b', BasicCardName.DODGE, CardSuit.DIAMOND, 8),
    ]
    const wzPayload: any = {}
    respondChooseTarget(wz, AI_PLAYER_ID, {
        skillId: 'wangbi_zhini', candidateIndices: [3, 4, 5],
    } as any, 0, wzPayload)
    check('指逆：AI 优先挑手牌最多的敌人', wzPayload.targetIndices?.[0] === 4, JSON.stringify(wzPayload))
}

// 目标选择补齐（第二批 + 用户纠正：抽成通用目标策略）
{
    const mk = (seed: number) => {
        const s = build(['sunquan', 'liubei', 'huatuo'], ['caocao', 'guojia', 'zhenji'], seed)
        for (const g of s.generals) g.hand = [] as any
        return s
    }
    const h = (n: number, tag: string) => Array.from({ length: n }, (_, i) =>
        card(`${tag}-${i}`, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    const enemyKillSort = (seed: number, skillId: string, extra: any = {}) => {
        const s = mk(seed)
        s.generals[3].hp = 3; s.generals[4].hp = 2; s.generals[5].hp = 1
        const payload: any = {}
        respondChooseTarget(s, AI_PLAYER_ID, { skillId, candidateIndices: [3, 4, 5], ...extra } as any, 0, payload)
        return payload
    }
    // 挟征：有【杀】的己方队友优先（为了兵临城下打伤害）；没有则优先选敌人
    const sXz = mk(9311)
    sXz.generals[1].hand = [card('xz-ally-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)] as any
    sXz.generals[3].hand = h(1, 'xz-f3') as any
    sXz.generals[4].hand = h(3, 'xz-f4') as any
    sXz.generals[5].hand = h(2, 'xz-f5') as any
    const xzPayload: any = {}
    respondChooseTarget(sXz, AI_PLAYER_ID, {
        skillId: 'simazhao_xiezheng_pick', candidateIndices: [1, 3, 4, 5],
    } as any, 0, xzPayload)
    check('挟征 AI：优先选有【杀】的己方队友以便置顶打伤害',
        Array.isArray(xzPayload.targetIndices) && xzPayload.targetIndices.includes(1)
        && xzPayload.targetIndices.length === 1,
        JSON.stringify(xzPayload))
    const sXz2 = mk(9311)
    sXz2.generals[1].hand = h(9, 'xz-ally-dodge') as any
    sXz2.generals[3].hand = h(1, 'xz2-f3') as any
    sXz2.generals[4].hand = h(3, 'xz2-f4') as any
    sXz2.generals[5].hand = h(2, 'xz2-f5') as any
    const xz2Payload: any = {}
    respondChooseTarget(sXz2, AI_PLAYER_ID, {
        skillId: 'simazhao_xiezheng_pick', candidateIndices: [1, 3, 4, 5],
    } as any, 0, xz2Payload)
    check('挟征 AI：不期望打伤害时优先选敌人而不是手牌多的队友',
        Array.isArray(xz2Payload.targetIndices) && xz2Payload.targetIndices.length === 3
        && xz2Payload.targetIndices.every((i: number) => [3, 4, 5].includes(i)),
        JSON.stringify(xz2Payload))
    check('挟征 AI：兵临城下目标按通用杀/伤害策略选集火敌人',
        enemyKillSort(9312, 'simazhao_xiezheng_target').targetIndex === 5)
    // 挟征置顶牌：己方置顶【杀】，敌方置顶非【杀】
    const sXzp = mk(9312)
    sXzp.generals[1].hand = [card('xzp-slash', BasicCardName.ATTACK, CardSuit.SPADE, 6), card('xzp-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)] as any
    const xzpFriendPayload: any = {}
    respondSkillPickCard(sXzp, AI_PLAYER_ID, {
        skillId: 'simazhao_xiezheng_place', candidateCardIds: ['xzp-slash', 'xzp-dodge'], count: 1,
        simazhao_xiezheng_ownerIdx: 0,
    } as any, 1, xzpFriendPayload)
    check('挟征置顶 AI：己方有【杀】时置顶【杀】配合兵临城下打伤害',
        xzpFriendPayload.cardIds?.[0] === 'xzp-slash', JSON.stringify(xzpFriendPayload))
    const sXzp2 = mk(9312)
    sXzp2.generals[3].hand = [card('xzp2-slash', BasicCardName.ATTACK, CardSuit.SPADE, 6), card('xzp2-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)] as any
    const xzpFoeId = Object.keys(sXzp2.players).find((id) => sXzp2.players[id].faction === sXzp2.generals[3].faction) ?? AI_PLAYER_ID
    const xzpFoePayload: any = {}
    respondSkillPickCard(sXzp2, xzpFoeId, {
        skillId: 'simazhao_xiezheng_place', candidateCardIds: ['xzp2-slash', 'xzp2-dodge'], count: 1,
        simazhao_xiezheng_ownerIdx: 0,
    } as any, 3, xzpFoePayload)
    check('挟征置顶 AI：敌方被选中时避免置顶【杀】',
        xzpFoePayload.cardIds?.[0] === 'xzp2-dodge', JSON.stringify(xzpFoePayload))

    // 问计：手牌数为 1 的目标 / 手牌全高价值的目标，而不是手牌多的队友
    const sWj = mk(9313)
    sWj.generals[1].hand = h(5, 'wj-ally') as any
    sWj.generals[3].hand = [card('wj-single-peach', BasicCardName.PEACH, CardSuit.HEART, 5)] as any
    sWj.generals[4].hand = h(4, 'wj-f4') as any
    const wjPayload: any = {}
    respondChooseTarget(sWj, AI_PLAYER_ID, {
        skillId: 'liuqi_wenji_target', candidateIndices: [1, 3],
    } as any, 0, wjPayload)
    check('问计 AI：优选手牌数为 1 的目标而不是手牌多的敌人/队友',
        wjPayload.targetIndex === 3, JSON.stringify(wjPayload))
    const sWj2 = mk(9313)
    sWj2.generals[1].hand = h(3, 'wj2-ally') as any
    sWj2.generals[3].hand = [card('wj2-a', BasicCardName.ATTACK, CardSuit.SPADE, 4), card('wj2-b', BasicCardName.DODGE, CardSuit.CLUB, 5)] as any
    sWj2.generals[4].hand = [card('wj2-c', BasicCardName.PEACH, CardSuit.HEART, 6), card('wj2-d', BasicCardName.PEACH, CardSuit.DIAMOND, 7)] as any
    const wj2Payload: any = {}
    respondChooseTarget(sWj2, AI_PLAYER_ID, {
        skillId: 'liuqi_wenji_target', candidateIndices: [1, 3, 4, 5],
    } as any, 0, wj2Payload)
    check('问计 AI：选手牌全为高价值牌的目标',
        wj2Payload.targetIndex === 4, JSON.stringify(wj2Payload))

    const sXc = mk(9314)
    sXc.generals[0].hp = 3; sXc.generals[0].hand = h(3, 'xc-self') as any
    sXc.generals[1].hp = 3; sXc.generals[1].hand = [] as any
    sXc.generals[2].hp = 3; sXc.generals[2].hand = h(2, 'xc-ally2') as any
    sXc.generals[3].hp = 3; sXc.generals[3].hand = [] as any
    const xcPayload: any = {}
    respondChooseTarget(sXc, AI_PLAYER_ID, {
        skillId: 'xizhicai_mou_xinchuan_target', candidateIndices: [0, 1, 2, 3, 4, 5],
    } as any, 0, xcPayload)
    check('薪传 AI：优先体力-手牌空档最大的队友而不是同空档的敌人', xcPayload.targetIndex === 1, JSON.stringify(xcPayload))

    const sInfo = mk(9315)
    sInfo.generals[1].hand = h(3, 'info-ally') as any
    sInfo.generals[4].hand = h(5, 'info-foe') as any
    for (const sid of ['yuxi_zhibi_target', 'yangxiu_zu_jiewu_target']) {
        const infoPayload: any = {}
        respondChooseTarget(sInfo, AI_PLAYER_ID, {
            skillId: sid, candidateIndices: [1, 2, 3, 4, 5],
        } as any, 0, infoPayload)
        check(`${sid} AI：挑手牌最多的敌人看牌`, infoPayload.targetIndex === 4, JSON.stringify(infoPayload))
    }

    // 武圣（SP关羽）：只选敌人；队友手牌再多也不展示
    const sWs = mk(9316)
    sWs.generals[1].hand = h(6, 'ws-ally') as any
    sWs.generals[3].hand = [card('ws-f3-red', BasicCardName.DODGE, CardSuit.HEART, 2)] as any
    sWs.generals[4].hand = [card('ws-f4-a', BasicCardName.DODGE, CardSuit.SPADE, 3), card('ws-f4-b', BasicCardName.DODGE, CardSuit.CLUB, 4)] as any
    const wsPayload: any = {}
    respondChooseTarget(sWs, AI_PLAYER_ID, {
        skillId: 'guanyu_sp_wusheng_target', candidateIndices: [1, 3, 4, 5],
    } as any, 0, wsPayload)
    check('武圣 AI：只选择敌人展示手牌（队友手牌再多也不选）',
        wsPayload.targetIndex === 3, JSON.stringify(wsPayload))
    const wsNoFoe: any = {}
    respondChooseTarget(sWs, AI_PLAYER_ID, {
        skillId: 'guanyu_sp_wusheng_target', candidateIndices: [1, 2],
    } as any, 0, wsNoFoe)
    check('武圣 AI：没有敌方候选时放弃', wsNoFoe.action === 'decline', JSON.stringify(wsNoFoe))
    check('武圣 AI：候选里没有敌人时不发动武圣②',
        pickSkillOption(sWs, sWs.generals[0], AI_PLAYER_ID, 'guanyu_sp_wusheng',
            [{ action: 'activate', label: '发动' }, { action: 'decline', label: '不发动' }],
            { guanyu_sp_wusheng_candidates: [1, 2] }) === 'decline')

    // 通用选目标策略：杀/伤害只打敌人集火目标（各技能统一走 pickSharedTarget）
    const sCommon = mk(9317)
    sCommon.generals[1].hp = 1; sCommon.generals[1].hand = [] as any
    sCommon.generals[3].hp = 4; sCommon.generals[4].hp = 2; sCommon.generals[5].hp = 1
    const commonPick = pickSharedTarget(sCommon, AI_PLAYER_ID, [1, 3, 4, 5], 'slash')
    check('通用目标策略：杀/伤害不选残血队友，只打敌方集火目标',
        commonPick !== undefined && [3, 4, 5].includes(commonPick), String(commonPick))
    for (const [sid, extra] of [
        ['lukai_xuanzhu_slash_target', {}],
        ['dongzhuo_xing_baoxi_target', { dongzhuo_xing_baoxi_mode: 'slash' }],
        ['jiaozhao_virtual', { simayi_jing_jiaozhao_virtualName: 'attack' }],
    ] as [string, any][]) {
        const cp: any = {}
        respondChooseTarget(sCommon, AI_PLAYER_ID, { skillId: sid, candidateIndices: [1, 3, 4, 5], ...extra } as any, 0, cp)
        check(`${sid} AI：统一走通用杀目标，不选队友`,
            cp.targetIndex === commonPick, JSON.stringify(cp))
    }

    // 借刀杀人：通常借敌人刀杀敌人；没有敌人持武器时可借队友刀杀敌人
    const sBorrow = mk(9318)
    sBorrow.generals[1].equip.weapon = card('b-ally-w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT)
    sBorrow.generals[3].equip.weapon = card('b-f3-w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT)
    sBorrow.generals[4].equip.weapon = card('b-f4-w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT)
    const borrowFoe = pickSharedTarget(sBorrow, AI_PLAYER_ID, [1, 3, 4], 'borrowHolder')
    check('通用目标策略：借刀杀人持刀者优先选敌人', borrowFoe === 3 || borrowFoe === 4, String(borrowFoe))
    sBorrow.generals[3].equip.weapon = undefined as any
    sBorrow.generals[4].equip.weapon = undefined as any
    const borrowAlly = pickSharedTarget(sBorrow, AI_PLAYER_ID, [1, 3, 4], 'borrowHolder')
    check('通用目标策略：敌人不持武器时改借队友刀杀敌人', borrowAlly === 1, String(borrowAlly))
    const borrowVictim = pickSharedTarget(sBorrow, AI_PLAYER_ID, [3, 4, 5], 'borrowVictim', { holderIndex: 3 })
    check('通用目标策略：借刀目标排除持刀者且只选敌人',
        borrowVictim !== undefined && borrowVictim !== 3 && [4, 5].includes(borrowVictim), String(borrowVictim))
    const sXyH: any = {}
    respondChooseTarget(sBorrow, AI_PLAYER_ID, { skillId: 'lukai_xuanzhu_holder', candidateIndices: [1, 3, 4, 5] } as any, 0, sXyH)
    check('玄注 AI：敌方无持武器者时借刀持刀者改选持武器队友',
        sXyH.targetIndex === 1, JSON.stringify(sXyH))

    // 拆/顺优先级：己方判定区 > 敌方重要装备 > 己方集火目标 > 敌方用牌能力强
    const sDm = mk(9319)
    sDm.generals[1].judgeZone = [card('dm-le', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 6,
        CardCategory.TRICK, { trickType: 'delayed' })] as any
    sDm.generals[3].equip.armor = card('dm-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT)
    sDm.generals[4].hand = h(6, 'dm-f4-hand') as any
    check('通用目标策略：拆/顺优先解己方判定区的牌',
        pickSharedTarget(sDm, AI_PLAYER_ID, [1, 3, 4, 5], 'dismantle') === 1)
    sDm.generals[1].judgeZone = [] as any
    check('通用目标策略：无己方判定区时拆/顺优先敌方重要装备',
        pickSharedTarget(sDm, AI_PLAYER_ID, [1, 3, 4, 5], 'dismantle') === 3)
    sDm.generals[3].equip.armor = undefined as any
    sDm.generals[4].hp = 1; sDm.generals[4].hand = h(1, 'dm-f4-low') as any
    sDm.generals[5].hp = 4; sDm.generals[5].hand = h(6, 'dm-f5-many') as any
    const dmFocus = pickSharedTarget(sDm, AI_PLAYER_ID, [3, 4, 5], 'dismantle')
    check('通用目标策略：无装备时拆/顺指向集火目标，而非手牌多、状态好的敌人',
        dmFocus === 4, String(dmFocus))

    // 各技能接线走通用策略（挟势拆/顺、贤膺/玄注/暴袭/矫诏伤害）
    const sYf = mk(9326)
    sYf.generals[0].xieshiCardId = 'yf-steal'
    sYf.discard = [card('yf-steal', TrickCardName.STEAL, CardSuit.SPADE, 3, CardCategory.TRICK)] as any
    sYf.generals[3].equip.armor = card('yf-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT)
    sYf.generals[4].hand = h(5, 'yf-f4') as any
    const yfPayload: any = {}
    respondChooseTarget(sYf, AI_PLAYER_ID, {
        skillId: 'yangfeng_mou_xieshi_target', candidateIndices: [3, 4, 5],
    } as any, 0, yfPayload)
    check('挟势 AI：视为顺/拆指向敌方重要装备而不是手牌最多者',
        yfPayload.targetIndex === 3, JSON.stringify(yfPayload))
    const sYf2 = mk(9327)
    sYf2.generals[0].xieshiCardId = 'yf-duel'
    sYf2.discard = [card('yf-duel', TrickCardName.DUEL, CardSuit.CLUB, 9, CardCategory.TRICK)] as any
    sYf2.generals[3].hp = 3; sYf2.generals[4].hp = 2; sYf2.generals[5].hp = 1
    const yf2Payload: any = {}
    respondChooseTarget(sYf2, AI_PLAYER_ID, {
        skillId: 'yangfeng_mou_xieshi_target', candidateIndices: [3, 4, 5],
    } as any, 0, yf2Payload)
    check('挟势 AI：视为决斗按通用伤害目标选集火敌人', yf2Payload.targetIndex === 5, JSON.stringify(yf2Payload))

    const sQl = mk(9320)
    sQl.generals[3].equip.weapon = card('ql-f3-w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT)
    sQl.generals[4].equip.weapon = card('ql-f4-w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT)
    sQl.generals[5].equip.weapon = card('ql-f5-w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT)
    const qlHolder: any = {}
    respondChooseTarget(sQl, AI_PLAYER_ID, {
        skillId: 'qinlang_xianying_end_holder', candidateIndices: [3, 4, 5],
    } as any, 0, qlHolder)
    check('贤膺 AI：借刀持刀者走通用策略，优先敌方持武器者',
        [3, 4, 5].includes(qlHolder.targetIndex), JSON.stringify(qlHolder))
    const qlVictim: any = {}
    respondChooseTarget(sQl, AI_PLAYER_ID, {
        skillId: 'qinlang_xianying_end_target', candidateIndices: [3, 4, 5],
        qinlang_xianying_holderIndex: 3, qinlang_xianying_endCardId: 'none',
    } as any, 0, qlVictim)
    check('贤膺 AI：借刀目标排除持刀者并选集火敌人',
        qlVictim.targetIndex !== 3 && [4, 5].includes(qlVictim.targetIndex), JSON.stringify(qlVictim))

    check('暴袭 AI：视为使用杀按通用杀目标策略',
        enemyKillSort(9323, 'dongzhuo_xing_baoxi_target', { dongzhuo_xing_baoxi_mode: 'slash' }).targetIndex === 5)
    check('矫诏 AI：视为决斗按通用伤害目标策略',
        enemyKillSort(9324, 'jiaozhao_virtual', { simayi_jing_jiaozhao_virtualName: 'duel' }).targetIndex === 5)
    const sJz = mk(9325)
    sJz.generals[3].equip.armor = card('jz-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT)
    sJz.generals[4].hand = h(5, 'jz-f4') as any
    const jzPayload: any = {}
    respondChooseTarget(sJz, AI_PLAYER_ID, {
        skillId: 'jiaozhao_virtual', simayi_jing_jiaozhao_virtualName: 'steal',
        candidateIndices: [3, 4, 5],
    } as any, 0, jzPayload)
    check('矫诏 AI：视为顺/拆指向敌方重要装备而不是手牌最多者', jzPayload.targetIndex === 3, JSON.stringify(jzPayload))
    const lkTrickPayload: any = {}
    respondChooseTarget(sJz, AI_PLAYER_ID, {
        skillId: 'lukai_xuanzhu_trick_target', lukai_xuanzhu_cardName: TrickCardName.DISMANTLE,
        candidateIndices: [3, 4, 5],
    } as any, 0, lkTrickPayload)
    check('玄注 AI：拆/顺指向敌方重要装备而不是手牌最多者', lkTrickPayload.targetIndex === 3, JSON.stringify(lkTrickPayload))
    check('佯疾 AI：按牌名走通用目标策略',
        enemyKillSort(9329, 'xunshuang_zu_banji_target', { xunshuang_zu_banji_cardId: 'none', xunshuang_zu_banji_cardName: 'attack' }).targetIndex === 5)
    // 博览：为敌方当前回合角色挑弱技，为己方当前回合角色才挑强技
    const sBl = mk(9330)
    const blOpts = [
        { action: 'sunquan_zhiheng', label: '制衡' },
        { action: 'some_low_value_skill', label: '某技能' },
    ]
    const blEnemyPick = pickSkillOption(sBl, sBl.generals[0], AI_PLAYER_ID, 'zhongyan_bolan_pick', blOpts, { zhongyan_bolan_turnIndex: 3 })
    check('博览 AI：敌方回合选最弱的技能，不把强主动技送给敌人', blEnemyPick === 'some_low_value_skill', blEnemyPick)
    const blFriendPick = pickSkillOption(sBl, sBl.generals[0], AI_PLAYER_ID, 'zhongyan_bolan_pick', blOpts, { zhongyan_bolan_turnIndex: 1 })
    check('博览 AI：己方回合选强主动技', blFriendPick === 'sunquan_zhiheng', blFriendPick)
}

console.log('[策略补强：相谶 / 善断 / 烈节]')
{
    const mk = (seed: number) => {
        const s = build(['sunquan', 'liubei', 'huatuo'], ['caocao', 'guojia', 'zhenji'], seed)
        for (const g of s.generals) g.hand = [] as any
        return s
    }
    // 相谶：按通用技能强度表选，有手牌选强主动技，空手选被动保命
    const sXc = mk(9340)
    sXc.generals[0].hand = [card('xc-hand', BasicCardName.DODGE, CardSuit.HEART, 2)] as any
    const xcOpts = [
        { action: 'some_unknown_skill', label: '某技能' },
        { action: 'sunquan_zhiheng', label: '制衡' },
    ]
    const xcPickHand = pickSkillOption(sXc, sXc.generals[0], AI_PLAYER_ID, 'zhangyu_xiangchen_pick',
        xcOpts as any, { options: xcOpts } as any)
    check('相谶 AI：有手牌时选强主动技而不是第一个随机技能', xcPickHand === 'sunquan_zhiheng', xcPickHand)
    const sXc2 = mk(9341)
    const xcOpts2 = [
        { action: 'sunquan_zhiheng', label: '制衡' },
        { action: 'guojia_yiji', label: '遗计' },
    ]
    const xcPickEmpty = pickSkillOption(sXc2, sXc2.generals[0], AI_PLAYER_ID, 'zhangyu_xiangchen_pick',
        xcOpts2 as any, { options: xcOpts2 } as any)
    check('相谶 AI：手牌为空时降权需要手牌的主动技，改选被动技', xcPickEmpty === 'guojia_yiji', xcPickEmpty)

    // 善断：数值不一律取最大——攻击范围已覆盖时取最小保留大数；杀次数按手牌杀数取够用
    const sSd = mk(9342)
    sSd.generals[0].hand = [
        card('sd-s1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('sd-s2', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('sd-s3', BasicCardName.ATTACK, CardSuit.HEART, 5),
    ] as any
    const sdOpts = [
        { action: 'v0', label: '1' }, { action: 'v1', label: '2' },
        { action: 'v2', label: '3' }, { action: 'v3', label: '4' },
    ]
    const sdCtx = { zhouchu_shanduan_choices: [1, 2, 3, 4] } as any
    const sdDraw = pickSkillOption(sSd, sSd.generals[0], AI_PLAYER_ID, 'zhouchu_shanduan_draw', sdOpts as any, sdCtx)
    check('善断 AI：摸牌阶段取最大可用数值', sdDraw === 'v3', sdDraw)
    const sdLimit = pickSkillOption(sSd, sSd.generals[0], AI_PLAYER_ID, 'zhouchu_shanduan_limit', sdOpts as any, sdCtx)
    check('善断 AI：弃牌阶段手牌上限取最大可用数值', sdLimit === 'v3', sdLimit)
    const sdSha3 = pickSkillOption(sSd, sSd.generals[0], AI_PLAYER_ID, 'zhouchu_shanduan_sha', sdOpts as any, sdCtx)
    check('善断 AI：手里三张杀时【杀】次数取够用的最小值 3 而不是最大 4', sdSha3 === 'v2', sdSha3)
    const sSd0 = mk(9343)
    const sdSha0 = pickSkillOption(sSd0, sSd0.generals[0], AI_PLAYER_ID, 'zhouchu_shanduan_sha', sdOpts as any, sdCtx)
    check('善断 AI：手里没有杀时【杀】次数取最小值，把大数留给手牌上限', sdSha0 === 'v0', sdSha0)
    const sSdR = mk(9344)
    sSdR.generals[0].equip.weapon = card('sd-w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT)
    const sdRangeCovered = pickSkillOption(sSdR, sSdR.generals[0], AI_PLAYER_ID, 'zhouchu_shanduan_range', sdOpts as any, sdCtx)
    check('善断 AI：武器已覆盖敌人时攻击范围取最小数值，不与杀次数/手牌上限抢大数',
        sdRangeCovered === 'v0', sdRangeCovered)

    // 烈节：弃牌凑红牌拆来源，优先低价值红牌、不折桃闪；拆来源优先其高价值牌
    const sWl = mk(9345)
    const wlBlack = card('wl-black', BasicCardName.DODGE, CardSuit.SPADE, 2)
    const wlRed = card('wl-red', BasicCardName.DODGE, CardSuit.HEART, 2)
    const wlPeach = card('wl-peach', BasicCardName.PEACH, CardSuit.HEART, 5)
    sWl.generals[0].hand = [wlBlack, wlRed, wlPeach] as any
    sWl.generals[3].hand = [card('wl-att', BasicCardName.DODGE, CardSuit.CLUB, 2)] as any
    const wlOwnPayload: any = {}
    respondSkillPickCard(sWl, AI_PLAYER_ID, {
        skillId: 'weizi_liejie_pick', candidateCardIds: ['wl-black', 'wl-red', 'wl-peach'],
        count: 3, minCount: 1, weizi_liejie_attackerIndex: 3,
    } as any, 0, wlOwnPayload)
    check('烈节 AI：来源有牌时优先弃低价值红牌凑红数，不折桃/闪等高价值牌',
        Array.isArray(wlOwnPayload.cardIds) && wlOwnPayload.cardIds.includes('wl-red')
        && !wlOwnPayload.cardIds.includes('wl-peach'), JSON.stringify(wlOwnPayload))
    const sWl2 = mk(9346)
    sWl2.generals[3].hand = [
        card('wl2-dodge', BasicCardName.DODGE, CardSuit.CLUB, 2),
        card('wl2-peach', BasicCardName.PEACH, CardSuit.HEART, 5),
    ] as any
    sWl2.generals[3].equip.armor = card('wl2-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT)
    const wlAttPayload: any = {}
    respondSkillPickCard(sWl2, AI_PLAYER_ID, {
        skillId: 'weizi_liejie_attacker', candidateCardIds: ['wl2-dodge', 'wl2-peach', 'wl2-armor'],
        count: 2, minCount: 1, weizi_liejie_attackerIndex: 3, weizi_liejie_red: 2,
    } as any, 0, wlAttPayload)
    check('烈节 AI：拆来源不是先弃废牌，而是优先拆其装备/桃等高价值牌',
        Array.isArray(wlAttPayload.cardIds) && wlAttPayload.cardIds.length === 2
        && !wlAttPayload.cardIds.includes('wl2-dodge')
        && wlAttPayload.cardIds.includes('wl2-armor'),
        JSON.stringify(wlAttPayload))
}

// ── 贤膺（秦朗）：残血无桃/发动三次后止损；素材不扔装备/延时锦囊/闪/满血桃/酒，同名牌优先 ──
{
    const mk = (seed: number) => {
        const s = build(['sunquan', 'liubei', 'huatuo'], ['caocao', 'guojia', 'zhenji'], seed)
        for (const g of s.generals) g.hand = [] as any
        return s
    }
    const qlConfirm = (seed: number, hp: number, hand: any[], counts?: number[]) => {
        const s = mk(seed)
        const g = s.generals[0]
        g.hp = hp; g.maxHp = 4; g.hand = hand
        g.qinlang_xianying_discardCounts = counts
        const out: any = {}
        respondSkillActivateConfirm(s, AI_PLAYER_ID, { skillId: 'qinlang_xianying' } as any, 0, out)
        return out.action
    }
    const qlSlash = (id: string, v: number) => card(id, BasicCardName.ATTACK, CardSuit.SPADE, v)
    check('贤膺 AI：残血且手里无桃时止损不发动',
        qlConfirm(9350, 1, [card('ql-d', BasicCardName.DODGE, CardSuit.HEART, 2)]) !== 'confirm')
    check('贤膺 AI：本轮已发动三次后止损不发动',
        qlConfirm(9351, 3, [qlSlash('ql-s1', 7)], [1, 2, 1]) !== 'confirm')
    check('贤膺 AI：血线安全且未满次数时确认发动',
        qlConfirm(9352, 3, [card('ql-d2', BasicCardName.DODGE, CardSuit.HEART, 2)]) === 'confirm')

    const sQl = mk(9353)
    const ql = sQl.generals[0]
    ql.maxHp = 4; ql.hp = 4
    ql.qinlang_xianying_discardCounts = [0, 1]
    const qlSlashA = qlSlash('ql-a', 7)
    const qlSlashB = qlSlash('ql-b', 8)
    const qlDodge = card('ql-dg', BasicCardName.DODGE, CardSuit.HEART, 2)
    const qlPeach = card('ql-pc', BasicCardName.PEACH, CardSuit.DIAMOND, 3)
    const qlWine = card('ql-wi', BasicCardName.WINE, CardSuit.CLUB, 4)
    const qlEquip = card('ql-eq', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT)
    ql.hand = [qlSlashA, qlSlashB, qlDodge, qlPeach, qlWine]
    ql.equip.weapon = qlEquip
    const qlPick: any = {}
    respondSkillPickCard(sQl, AI_PLAYER_ID, {
        skillId: 'qinlang_xianying_discard',
        candidateCardIds: [qlSlashA.id, qlSlashB.id, qlDodge.id, qlPeach.id, qlWine.id, qlEquip.id],
        count: 2, minCount: 1, allowEquip: true,
        qinlang_xianying_discardCounts: [0, 1],
    } as any, 0, qlPick)
    check('贤膺 AI：素材只挑同名牌杀，不碰装备/闪/满血桃/酒',
        Array.isArray(qlPick.cardIds) && qlPick.cardIds.length === 2
        && qlPick.cardIds.includes(qlSlashA.id) && qlPick.cardIds.includes(qlSlashB.id)
        && !qlPick.cardIds.includes(qlDodge.id) && !qlPick.cardIds.includes(qlPeach.id)
        && !qlPick.cardIds.includes(qlWine.id) && !qlPick.cardIds.includes(qlEquip.id),
        JSON.stringify(qlPick.cardIds))
}

// ── 猝袭（神张辽）选项：残血先保命跳过摸牌；空手宁可吃伤害；血线安全且有牌时吃伤害 ──
{
    const mk = (seed: number) => {
        const s = build(['sunquan', 'liubei', 'huatuo'], ['caocao', 'guojia', 'zhenji'], seed)
        for (const g of s.generals) g.hand = [] as any
        return s
    }
    const cuxiChoice = (seed: number, hp: number, hand: any[]) => {
        const s = mk(seed)
        const g = s.generals[0]
        g.hp = hp; g.maxHp = 4; g.hand = hand
        return pickSkillOption(s, g, AI_PLAYER_ID, 'zhangliao_shen_cuxi_choice',
            [{ action: 'cuxi_skip', label: '跳过摸牌' }, { action: 'cuxi_damage', label: '受到1点伤害' }],
            { options: [] } as any)
    }
    check('猝袭 AI：残血（1血）选跳过摸牌保命',
        cuxiChoice(9354, 1, [card('cx-d', BasicCardName.DODGE, CardSuit.HEART, 2)]) === 'cuxi_skip')
    check('猝袭 AI：空手时跳过摸牌等于继续空手，宁可吃1点伤害',
        cuxiChoice(9355, 3, []) === 'cuxi_damage')
    check('猝袭 AI：血线安全且有手牌时吃伤害、不跳过摸牌',
        cuxiChoice(9356, 3, [card('cx-s', BasicCardName.ATTACK, CardSuit.SPADE, 7)]) === 'cuxi_damage')
}

// ── 铁骑（谋马超）：自己展示按摸牌/偷牌意图选红/黑并避开关键防御；目标展示挑最不值钱的 ──
{
    const mk = (seed: number) => {
        const s = build(['sunquan', 'liubei', 'huatuo'], ['caocao', 'guojia', 'zhenji'], seed)
        for (const g of s.generals) g.hand = [] as any
        return s
    }
    const tqSelfPick = (seed: number, meHand: any[], victimHand: any[]) => {
        const s = mk(seed)
        const me = s.generals[0]
        const victim = s.generals[3]
        me.hand = meHand
        victim.hand = victimHand
        me.machao_mou_tieqi_victimIndex = 3
        const out: any = {}
        respondSkillPickCard(s, AI_PLAYER_ID, {
            skillId: 'machao_mou_tieqi_self',
            candidateCardIds: meHand.map((c: any) => c.id),
        } as any, 0, out)
        return out.cardIds?.[0]
    }
    const tqBlackSlash = card('tq-bs', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    const tqRedDodge = card('tq-rd', BasicCardName.DODGE, CardSuit.HEART, 2)
    const tqBlackDodge = card('tq-bd', BasicCardName.DODGE, CardSuit.CLUB, 2)
    const tqRedSlash = card('tq-rs', BasicCardName.ATTACK, CardSuit.DIAMOND, 8)
    check('铁骑 AI：敌人手牌厚、自己有2张时想偷牌，展示黑牌',
        tqSelfPick(9357, [tqBlackSlash, tqRedDodge],
            [card('tq-v1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
             card('tq-v2', BasicCardName.DODGE, CardSuit.HEART, 3)]) === tqBlackSlash.id)
    check('铁骑 AI：自己手牌紧时想摸2张，展示红牌',
        tqSelfPick(9358, [tqBlackDodge, tqRedSlash], [card('tq-v3', BasicCardName.DODGE, CardSuit.HEART, 3)]) === tqRedSlash.id)

    // 铁骑 AI：目标是队友时不偷牌，自展示优先红牌（争双方均红摸两张）
    {
        const sAlly = mk(9360)
        const meAlly = sAlly.generals[0]
        const ally = sAlly.generals[1]
        meAlly.hand = [tqBlackDodge, tqRedSlash]
        ally.hand = [card('tq-a1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
            card('tq-a2', BasicCardName.DODGE, CardSuit.HEART, 3)]
        meAlly.machao_mou_tieqi_victimIndex = 1
        const outAlly: any = {}
        respondSkillPickCard(sAlly, AI_PLAYER_ID, {
            skillId: 'machao_mou_tieqi_self',
            candidateCardIds: meAlly.hand.map((c: any) => c.id),
        } as any, 0, outAlly)
        check('铁骑 AI：对队友自展示优先红牌', outAlly.cardIds?.[0] === tqRedSlash.id,
            JSON.stringify(outAlly.cardIds))
    }

    const sTq = mk(9359)
    const tqVictim = sTq.generals[3]
    const tqGood = card('tq-good', BasicCardName.PEACH, CardSuit.HEART, 5)
    const tqJunk = card('tq-junk', BasicCardName.ATTACK, CardSuit.CLUB, 2)
    tqVictim.hand = [tqGood, tqJunk]
    const tqOpp: any = {}
    respondSkillPickCard(sTq, AI_PLAYER_ID, {
        skillId: 'machao_mou_tieqi_opp',
        candidateCardIds: [tqGood.id, tqJunk.id],
    } as any, 3, tqOpp)
    check('铁骑 AI：目标展示挑保留价值最低的废牌，保住桃',
        tqOpp.cardIds?.[0] === tqJunk.id, JSON.stringify(tqOpp.cardIds))
}

finishChecks('检查')




