/**
 * AI 决策检查续片：技能决策、白板技能、弃牌与推断、配置与自对弈。
 */

/**
 * 单机引擎回归检查：npm run check --workspace=client
 * 全部用例使用固定随机种子，失败时退出码非 0。
 */
import {
    Faction, SeatRole, GamePhase, TurnPhase, CardSuit, CardCategory, ActionUnitType,
    BasicCardName, TrickCardName, TrickType, EquipSlot, EquipmentCardName, ResponseType,
} from 'sgsoffline-shared'
import { createGeneralInstance, getHandLimit, getAttackRange, toClientView, addLog, maybeChunlaoPickup } from '../../src/engine/game-state'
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
    askLuoying, maybeTianfengSijian, noteExpansionCardUsed
} from '../../src/engine/game-actions'
import { createLocalMatch, localDeployGenerals, pickSequenceFor, HUMAN_PLAYER_ID, HUMAN2_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { cardUseInfo, skillUseInfo, borrowSwordPairOk } from '../../src/engine/legal-actions'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { aiAct, aiDraft, aiRespond, decideNegateByValue, decidePickYield, discardKeepDelta, draftScore, keepValueInContext, listPlayOptions, optionKeyOfCard, predictRivalPick, publicViolations, runPlayOption, takeDiscardTrace, takePlayTrace, takeRespondTrace, DEFAULT_SKILL_SCORE, SKILL_SCORE, skillScoreOf, COMMANDER_FIT } from '../../src/engine/local-ai'
import { aiPlayOne } from '../../src/engine/local-ai-play'
import { aiState } from '../../src/engine/local-ai-state'
import { roleFitOf, deployRoleTerm, ROLE_FIT_WEIGHT } from '../../src/engine/ai-draft'
import { rolesOf } from '../../src/engine/general-meta'
import { fendiDodgeLimit, pickDodge, pickYiliePair } from '../../src/engine/ai-respond-helpers'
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
import {
    decideUnregisteredSkill, scoreSkillOption,
} from '../../src/engine/ai-skill'
import {
    enemyPlans, exportDeckTop, guessHand, handDodgeChance, importDeckTop, knownDeckTop, knownHand,
    poolView, predictEnemyTurn, rememberCards, rememberDeckTop, teamResource, groupAtLeastOne,
} from '../../src/engine/ai-memory'
import {
    activeAbility, focusMargin, healthState, identityValue, overallTaunt, passiveAbility,
    tauntBreakdown, tauntPresetOf, tauntScore, tauntVector, TAUNT_MODEL, TAUNT_WEIGHTS,
} from '../../src/engine/ai-taunt'
import { noteDecline, noteSurplusDiscard, surplusWeightOf } from '../../src/engine/public-events'
import { buildMatch as build, card, check, finishChecks, findPending, queue } from '../harness'
import { ganggengPayCards, jiusiSlashTarget, shenxingComboPay } from '../../src/engine/general-playbook'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import { respondChooseTarget, respondSkillActivateConfirm, respondSkillPickCard } from '../../src/engine/ai-respond-branches'
import { beginActionPhase } from '../../src/engine/turn-action-phase'
import { pendingCtx } from '../../src/engine/pending-context'
import { LEAF_SCALE, VALUE_WEIGHTS, leafScore, logistic, scoreToWinProb, setCandidateValueWeights, valueOf, valueWeightsFor, winProbToScore } from '../../src/engine/ai-value'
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
    check('颂词：引擎记下已发动的座位，报价据此跳过同一座位',
        (sc.generals[0].songciUsedSeats ?? []).includes(4), sc.generals[0].songciUsedSeats)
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

    // 伪溃：失去 1 点体力看手牌；目标无【闪】就弃其最值钱的一张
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
    check('伪溃：AI 指定最值钱的【桃】弃掉，询问被消化',
        wkVictim.hand.map((c: any) => c.id).join(',') === 'wk-a'
        && wk.discard.some((c: any) => c.id === 'wk-b')
        && !findPending(wk, 'caoren_weikui_pick'),
        `hand=${wkVictim.hand.map((c: any) => c.id)} queue=${queue(wk)}`)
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
    check('秉正：AI 选「弃一张」把队友手牌推回体力值，自己也摸一张',
        bz.generals[2].hand.length === 3 && bz.generals[0].hand.length === 3
        && bz.log.some((l: any) => l.text.includes('弃置一张牌')),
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
    check('周旋：弃的是小点【闪】、把【桃】和【杀】留下，并弹出记录询问',
        zx.generals[0].hand.some((c: any) => c.id === 'zxpeach')
        && zx.generals[0].hand.some((c: any) => c.id === 'zxslash')
        && zx.discard.some((c: any) => c.id === 'zxdodge')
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
console.log('[白板技能技能实现：国色（谋大乔）/ 荐言（界徐庶）]')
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

    // 国色（谋大乔）：拆自己判定区的乐是零成本净赚一张，必须最高优先级。
    const gs = prep(['sunquan', 'guojia', 'zhenji'], ['daqiao_mou', 'caocao', 'huatuo'], 951)
    gs.deck = [mk('gsd1', 0), mk('gsd2', 1)]
    gs.generals[0].hand = [mk('gsh1', 5), mk('gsh2', 6)]
    gs.generals[0].judgeZone = [card('gsle', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 3, CardCategory.TRICK)]
    check('国色（谋大乔）：自己判定区有【乐不思蜀】时进入候选',
        optsOf(gs).includes('skill:guose_mou_discard'), optsOf(gs))
    check('国色（谋大乔）：拆乐报价能执行', play(gs, 'skill:guose_mou_discard'),
        gs.log.map((l: any) => l.text).join(' || '))
    check('国色（谋大乔）：拆乐后判定区清空、还摸了一张（手牌 2→3）',
        gs.generals[0].judgeZone.length === 0 && gs.generals[0].hand.length === 3,
        `judgeZone=${gs.generals[0].judgeZone.length} hand=${gs.generals[0].hand.length}`)

    // 放乐模式：手里有废牌、敌人判定区干净时，把废牌变成乐不思蜀。
    const gsp = prep(['sunquan', 'guojia', 'zhenji'], ['daqiao_mou', 'caocao', 'huatuo'], 952)
    gsp.deck = [mk('gpd1', 0), mk('gpd2', 1)]
    gsp.generals[0].hand = [card('gpslash', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('gpdodge', BasicCardName.DODGE, CardSuit.DIAMOND, 9),
        card('gpslash2', BasicCardName.ATTACK, CardSuit.CLUB, 4)]
    check('国色（谋大乔）：敌人没有乐、手里有废牌时进入候选',
        optsOf(gsp).includes('skill:guose_mou'), optsOf(gsp))
    check('国色（谋大乔）：放乐报价能执行', play(gsp, 'skill:guose_mou'),
        gsp.log.map((l: any) => l.text).join(' || '))
    const gspTarget = gsp.generals.slice(3, 6).find((g: any) => g.judgeZone.length > 0)
    check('国色（谋大乔）：把牌变成【乐不思蜀】放进敌人判定区，且弃一张摸一张（手牌数不变）',
        !!gspTarget && gspTarget.judgeZone[0]?.name === TrickCardName.OVERINDULGENCE
        && gsp.generals[0].hand.length === 3,
        `target=${gspTarget?.generalId} zone=${JSON.stringify(gspTarget?.judgeZone?.map((c: any) => `${c.name}/${c.originalName}`))} hand=${gsp.generals[0].hand.map((c: any) => c.id)}`)

    // 出牌阶段两次用完就不再报价（引擎按 skillsUsedThisTurn 计数拦截）。
    const gsx = prep(['sunquan', 'guojia', 'zhenji'], ['daqiao_mou', 'caocao', 'huatuo'], 953)
    gsx.generals[0].hand = [mk('gsx1', 1), mk('gsx2', 2)]
    gsx.generals[0].judgeZone = [card('gsxle', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 3, CardCategory.TRICK)]
    gsx.generals[0].skillsUsedThisTurn = ['daqiao_mou_guose', 'daqiao_mou_guose']
    check('国色（谋大乔）：本阶段两次用完后不再报价',
        !optsOf(gsx).includes('skill:guose_mou_discard') && !optsOf(gsx).includes('skill:guose_mou'), optsOf(gsx))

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
    check('多目标杀：有威抚标记时一杀打两名敌人（其中一名原本在范围外）',
        dodgeAsked(wf) === 2 && wf.log.some((l: any) => /对【郭嘉】、【孙权】使用了/.test(l.text)),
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
            context: { candidateSlots: [EquipSlot.ARMOR] },
        }]
        aiRespond(s2, AI_PLAYER_ID)
        return takeRespondTrace()
    }
    const rich = dufeng(3)
    check('互斥动作都进候选表', rich?.candidates.length === 2, rich?.candidates.map((c) => c.key))
    check('体力充裕时选失去体力',
        rich?.chosen === `${ResponseType.SKILL_DUFENG_CHOICE}:loseHp`, rich?.chosen)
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
}

console.log('[技能权重覆盖]')
{
    // SKILL_SCORE 是选将唯一的强度来源；未登记的技能一律落默认 6 分，等于「这武将没技能」。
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
    const daqiao = getGeneralById('daqiao_mou')!
    const zhanghe = getGeneralById('zhanghe_xing')!
    check('支援将主帅先验高于输出/控制将',
        roleFitOf(daqiao, 'commander', cool) > roleFitOf(zhanghe, 'commander', cool),
        `${roleFitOf(daqiao, 'commander', cool)} vs ${roleFitOf(zhanghe, 'commander', cool)}`)
    check('前锋位先验与主帅位互补',
        roleFitOf(zhanghe, 'flank', cool) >= roleFitOf(daqiao, 'flank', cool),
        `${roleFitOf(zhanghe, 'flank', cool)} vs ${roleFitOf(daqiao, 'flank', cool)}`)
    check('角色先验折算后不超过 ±1.5 分',
        Math.abs(deployRoleTerm(daqiao, 'commander', cool)) <= ROLE_FIT_WEIGHT * 6
        && Math.abs(deployRoleTerm(zhanghe, 'commander', cool)) <= ROLE_FIT_WEIGHT * 6,
        `${deployRoleTerm(daqiao, 'commander', cool)} / ${deployRoleTerm(zhanghe, 'commander', cool)}`)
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
    check('两张未知牌摸到杀约 50%', Math.abs(atLeastOneChance(2, KEY_CARD_COUNTS.slash) - 0.49) < 0.03)
    check('两张未知牌摸到桃约 15%', Math.abs(atLeastOneChance(2, KEY_CARD_COUNTS.peach) - 0.148) < 0.02)
    check('四张手牌期望杀数约 1.09（161 张牌堆 44 张杀）', Math.abs(expectedSlashes(4) - 1.093) < 0.02)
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
    check('总分等于四维按权重加权',
        bd.score === expectedScore && bd.score === overallTaunt(bd.vector),
        { vector: bd.vector, weights: TAUNT_WEIGHTS, score: bd.score, expectedScore })
    check('tauntScore 只是去掉身份项的总分',
        Math.abs(tauntScore(bd.vector) + bd.vector.identity * TAUNT_WEIGHTS.identity - bd.score) <= 1,
        { tauntScore: tauntScore(bd.vector), score: bd.score })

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
        pickDodge(s, 0) === 'fd-hidden2', pickDodge(s, 0))
    check('对照：攻击牌对不上分敌标记时不加限制',
        fendiDodgeLimit(s, 0, 'fd-atk2') === null, fendiDodgeLimit(s, 0, 'fd-atk2'))
    check('对照：对不上标记时不显示别人的展示牌',
        pickDodge(s, 0, fendiDodgeLimit(s, 0, 'fd-atk2')) === 'fd-hidden2')
}
{
    // 鸱张（黄祖）：候选层必须与结算层同口径，不能把被同色封锁的【闪】报成可出
    const s = build(['caocao', 'sunquan', 'huatuo'], ['huangzu', 'zhenji', 'guojia'], 4325)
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
        pickDodge(s, 0, undefined, 'cz-other-atk') === 'cz-red-dodge')
}

{
    // 逐北（谋陆逊）：次数用尽后，只有「本回合受过伤/被清空手牌」的目标还能吃这一刀。
    // 拿全部候选目标去问豁免，会在「只有一个目标符合」时把整张牌报成可用
    const s = build(['caocao', 'guojia', 'zhenji'], ['luxun_mou', 'sunquan', 'huatuo'], 4331)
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

// ── 借刀双目标与追击拆牌 ────────────────────
{
    // 借刀要两名目标（持刀者 + 被杀者），先被流转（刘巴）静默剔掉一人就只剩一名，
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
    check('借刀：被流转封锁的刘巴不作为持刀者候选',
        !blocked.targets.includes(3), blocked)
    const blockedPair = borrowSwordPairOk(s, actor, borrow, 3, 4)
    ;(borrow as any).liubaBlockTurn = undefined
    const open = cardUseInfo(s, AI_PLAYER_ID, 'f93-borrow')
    const openPair = borrowSwordPairOk(s, actor, borrow, 3, 4)
    check('借刀：同局面下没被流转封锁时刘巴照常报为持刀者',
        open.usable && open.targets.includes(3), open)
    check('借刀：持刀者+被杀者的搭档判据与流转封锁同口径',
        !blockedPair && openPair, { blockedPair, openPair })
    ;(borrow as any).liubaBlockTurn = 51
    const deniedBorrow = handleUseCard(s, AI_PLAYER_ID, { cardId: 'f93-borrow', targetIndices: [3, 4] } as any)
    check('借刀：结算层确实会把流转目标剔成一人并拒绝，候选层不能报这张牌',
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
    for (const id of ['zhangliao_xing', 'pangtong', 'caimao', 'tianchou']) {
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
        ['gongsunyuan', 'colorPair', -1], ['gongsunyuan', 'other', 1],
        ['caoshuang_mou', 'other', 1], ['liufeng_jie', 'slash', -1],
        ['lidian_ji', 'suitPair', -1], ['chengong_sp', 'colorPair', -1],
        ['manchong_jie', 'other', 1], ['sunluyu', 'other', 1], ['hanhaoshihuan', 'black', 1],
        ['zhanghe_jie', 'other', 1], ['luxun_mou', 'other', -1], ['zhangliao_shen', 'other', 1],
        ['daqiao_mou', 'heart', 1],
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

finishChecks('检查')


