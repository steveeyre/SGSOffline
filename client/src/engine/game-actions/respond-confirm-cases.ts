/**
 * 确认类技能的结算函数（从 respond.ts 抽出）。
 *
 * 这些 `confirmCase*` 是 handleSkillActivateConfirm 里 switch 的各分支实现：
 * 入参统一是 ConfirmCaseArgs，调用点留在 respond.ts 的 switch 里。
 * 反向依赖 respond.ts 的公共助手（startHongju / resolveSkillOption 等），
 * 这是纯函数级循环引用，两边都没有顶层副作用。
 */

/**
 * 响应链：对杀的闪响应、无懈可击窗口、技能选目标与选牌询问的受理。
 * 依赖 card-play / skill-core 与引擎下层模块，不反向引用 index.ts。
 */

import {
    GameState,
    GeneralInstance,
    Card,
    TurnPhase,
    GameMode,
    ResponseType,
    PendingResponse,
    BasicCardName,
    TrickCardName,
    TrickType,
    EquipSlot,
    EQUIP_SLOT_ORDER,
    CardSuit,
    Faction,
    GamePhase,
    IntentUseCard,
    IntentUseSkill,
    IntentRespond,
    CardCategory,
    EquipmentCardName,
    SeatRole,
    SkillType,
    SkillTrigger,
    NegateWindow,
} from 'sgsoffline-shared'
import { addLog, addFx, cardNameById, getActiveGeneral, checkGameOver, getAttackRange, getHandLimit, getSeatDistance, isSlashLikeCard, maybeChunlaoPickup } from '../game-state'
import { drawCards, ensureDeck } from '../deck'
import { anyoneHasNegate, canRespondNegate, canUseQiongtu, cardDisplayName, cardFullName, hasBaguaArmor, isSlashCard, isStabSlash, suitSymbol, SUIT_SYMBOL, valueName } from '../card-utils'
import { cardNameLength, cardNameLengthOf } from '../card-name-length'
import { GENERALS, getGeneralById, getGeneralName, getSkillDefById, skillBaseId, skillMatches } from '../generals'
import { traitsOf } from '../position-score'
import { rememberCards } from '../ai-memory'
import { noteDecline } from '../public-events'
import { randomInt, shuffleInPlace } from '../rng'
import { consumeSkillUse, SKILL_USE_LIMIT, skillUseBlocked } from '../skill-limit'
import { claimDeckDraws, noteDeckDraws, noteSkillUsed, recordDamage, recordDraws, recordHeal, recordKill } from '../combat-stats'
import { syncGeneralMetrics } from '../general-metrics'
import { getSkillHandler, registerSkillHandler, resolveTargets, getSkillResponse, resolveSkillResponse, registerSkillResponse, registerSkillResponseMatched, getSkillOption, registerSkillOption, type ResponseHandler, type SkillHandler, type SkillOptionHandler } from '../skill-registry'
import { generalHasSkill, isSkillSuppressedByWansha, skillBlockedReason, skillKingdomAllowed } from '../skill-state'
import { pendingCtx, skillPendingCtx, type PendingContext, type SkillJudgeType } from '../pending-context'
import { cardUseInfoOutsideAction } from '../legal-actions'
import { kongshengCandidateIds } from './zhoufei-kongsheng'
import { askJibianIfNeeded, autoPindian, initPindian, pindianPoolOf, pindianStart, pushPindianInitiatorPick, resolvePindian, respondJibian, tianbianValue } from './pindian'
import type { MoukuiJingMark } from '../transient-marks'
import type { DamageOpts } from '../damage-opts'
import { pushNegateCheck, type DeferredTrickEffect } from '../negate'
import { applyIronChainHooks, applyNegateResolvedHooks, applySlashDodgedHooks, applySlashPreHooks } from '../rule-hooks'
import { continueJudgePhase, continueTurnFromJudge, continueFromPrepPhase, findJudgeIntervenor, judgeInterveneSkillName, finishTurn, continueDelayedTrickJudge, beginActionPhase, beginExtraActionPhase, advanceAfterTurn, resolveDufeng, swapQingzhongHands, resolveXiaoguo, finishDrawPhaseAfterXunxun, proceedAfterShuomeng, continueAfterYanyu, continueAfterZhouxuan, finishJudgePhaseAndContinue, notifyDrawPhaseSkipped, enterDiscardPhaseOrSkip, enterDiscardPhase, startJudgePhase, continueEndPhase, runTurnStart, finishDiscardPhaseTail, finishDiscardPhaseIfSettled, resumeShuomengPhase } from '../turn-manager'
import { GOUDE_DISCARD_HAND, GOUDE_DRAW, KINGDOM_NAMES, applyFieldMove, baozuSkillOf, changeMaxHp, discardCardsOf, cardCategoryLabel, cardKeepValue, checkTuntian, clearEquipSlot, currentPhaseKey, currentRound, detachCardFromHandOrEquip, equipCardsOf, aliveGeneralIndices, expansionCardUseBlocked, generalAttackRange, fenjiActiveLoss, findCardAnywhere, findCardInHandOrEquip, hasCardInArea, hasSkill, hasWeimu, indexOfGeneral, isHongyanHeart, isLimitedSkillSpent, isUniqueHandMax, isWithinDistanceOne, kingdomCount, kingdomOf, lowValueCard, markGoude, maybeTianfengSijian, movableFieldCards, noteCardLoss, noteFenjiActiveLoss, recoverHp, registerDiscardBatchHook, renjieMarksOf, sameClan, seatOrderFrom, slashQuota, spendRenjie, triggerLianying, triggerXiaoji, tryResetChain, pushReplacedEquip, virtualCardRegistry, zhanshenEffect, clearZhenyuOnHandBasic, limuNoLimit, markZhenyuUsed, pickZhenyuChainTarget, slashIgnoresQuota, wenkanNoLimit, wineUsableThisTurn, xianzhenExtraTarget, xianzhenIgnoresArmor, xianzhenNoLimit, zhenyuBlockedReason , hasWushuangSkill } from './base'
import { askChooseTarget, askJiushiAfterDamage, askLuoying, askSkill, chainGeneral, checkKuanshiPrevent, checkMingzhe, dealDamage, drawForGeneral, expireXushaoJiePassive, handleDeath, loseHp, maybeHuaiyuanDeathTransfer, maybePingjian, maybeShanduanDamage, maybeShangshi, maybeWeishuDiscard, maybeZongxuan, mingdianCandidates, pingjianSkillPool, pushTongxieDamageAsk, registerDamageHook, registerDamageInterceptHook, removeCardFromHandOrEquip, resolvePangtongNiepan, tongxieMarkActive, triggerChenqing, triggerJiangJieDiscard, triggerJuejing, triggerLingjuFenxin, triggerNishou, triggerXianfuDamage, triggerYimou, triggerZhendanDraw, type TongxieDamageQueue } from './damage'
import { askJizhiOnTrickUse, jizhiDrawOnce, triggerDamagePassiveSkills } from './damage'
import { initDamageJudge } from './damage'
import { pushPickOwnCardAsk, takePickedCardIds } from './pick-card-ask'
import { clearDyingRescuePrompts } from './dying'
import { markDaili, maybeJianbaiEnd, noteExpansionCardUsed, settleJianbaiKeep, settleJiewuShow, settleJiewuTop } from './expansion-cards'
import { handleDuelResponse, initDuelResponse } from './duel-response'
import { initJudge, performSkillJudge, resolveLuoshenJudge, resolveSkillJudge, maybeTriggerLeiji, maybeJieLeijiAfterJudge } from './judge'
import { handleDodgeResponse, handleDodgeSucceeded, dodgeDeclineWeight, isCardUsableAsDodge, initDodgeResponse, jianECannotNegate, markJianENegate } from './dodge-response'
import { AUTO_EXECUTE_HANDLERS, initAutoExecute, registerAutoExecute } from './auto-execute'
import { handleUseCardImpl, initCardUse } from './card-use'
import {
    initWangyunZuSkills, maybeCangzhuoNullify, maybeCaoshuangShanzhuanEnd, maybeKuangbiUse,
    maybeMingjieEndUse, maybeMingjieExtraTarget, maybeQinlangSpHaochong, maybeSunjianShanJuelie,
    maybeZhujunShanFendi, maybeWangaiQinliEnd, maybeZhujunCuipo,
} from './wangyun-zu-skills'
import {
    initHuanjieSkills, maybeChendengZhouxuanOnCard, maybeDaqiaoMouLiuli, maybeWenpinShouyu,
} from './huanjie-skills'
import {
    initLiujinliupeiSkills, maybeGuanyuMouDuoshouUse, maybeLiujinQixinUse, maybeZhongyuZhidui,
    maybeZhurongSpTanluanNegated,
} from './liujinliupei-skills'
import {
    applyPindiChain, maybeCaoyingLingrenUse, maybeXingshangOnDeath, noteYanyuSlashLost,
} from './caoying-skills'
import {
    applyQiangwuOnSlash, initZhangheXingSkills, maybeMachaoSpZhuiji, maybeShichouResolved,
    maybeXujingBoming, maybeXujingEjian, maybeXujingEjianLoss, maybeZhangliaoXingWeifeng, sweepXujingEjianLoss,
    noteShichouSlash, triggerBinglueDiscard, triggerZhangxingcaiShenxian,
} from './zhanghe-xing-skills'
import {
    initXujingShangyuState, maybeXujingShangyuPass, noteXujingSpCaixiaCardUsed,
} from './xujing-sp-skills'
import { initWangyuanjiSkills } from './wangyuanji-skills'
import { initZhangliaoMouSkills } from './zhangliao-mou-skills'
import { initClassicExtraSkills } from './classic-extra-skills'
import { finishDrawPhaseTail, runDrawPhase } from '../turn-phase-flow'
import './skill-packs-load'
import { wanshaSpAllowsSlash, wanshaSpConvertsCard } from './jiaxu-sp-skills'
import { maybeCongfeng, maybeDinganNameUsed } from './xunyu-zu-luxun-skills'
// 侧效应导入：SP蒋干的「对辩」把拦截钩子挂到 dealDamage 上
// 侧效应导入：卞玥的「庇族」主动技与「无胁」回合结束询问
// 侧效应导入：SP刘备「乘变」的响应处理与延时拼点扣置监听
import { resolveChengbianDuel } from './liubei-sp-skills'
import { initDelayedPindianStart } from './delayed-pindian-start'
import { initWenqinSkills } from './wenqin-skills'
import { maybeKuangaoDefer } from './wenqin-kuangao'
import { initXingganningSkills, syncJinfanLing } from './xingganning-skills'
import { initXiahourongSkills } from './xiahourong-skills'
import { initCaomaoSpSkills, syncQianlongCardGains } from './caomao-sp-skills'
import { initShenpeiSkills } from './shenpei-skills'
import { initBuzhiSkills, maybeBuzhiHongde, maybeCangxinPrevent, maybeZhandingHit } from './buzhi-skills'
import { applyHuoshou, maybeLiubaZhubi, maybeLiubaLiuzhuanCapture } from './weizi-skills'
import { initLuxunMouSkills, noteHandEmptied, recordYujinRestriction } from './luxun-mou-skills'
import { zhangyuPreventDamage } from './zhangyu-skills'
import { initZhaoyunJieSkills } from './zhaoyun-jie-skills'
import { initWangchenZuSkills } from './wangchen-zu-skills'
import { initGuanhaiSkills, maybeGuanhaiYouqueHit } from './guanhai-skills'
import {
    guanyuSpSlashFree, guanyuSpYijuePrevent, initGuanyuSpSkills, maybeGuanyuSpWushengResolved,
} from './guanyu-sp-skills'
import { initWenyangSpSkills, maybeFuzhenResolved } from './wenyang-sp-skills'
import { initGuojiaMouSkills, setJudgeRunner, tianduTrickCandidates } from './guojia-mou-skills'
import {
    huanshiDamageBonus, huanshiWineBlocked, initZhujiSkills, maybeHuanshiMission,
    maybeJiezhuResolved, noteHuanshiSlash,
} from './zhuji-skills'
import { noteCardTargets } from './target-registry'
import {
    initSunquanZhiSkills, applyChenqunShiFaenExtra, maybeChenqunShiFaen,
    maybeLiwanLiandui, chengfanNoLimit, triggerChenqunSpFaen,
} from './sunquan-zhi-skills'
// 选项类技能的第二阶段处理器在 ./options；依赖由这个模块注入，保持 index → options 单向
import { createOptionHandlers } from './options'
import { triggerBifaTurnStart } from './responses/card-advantage'
import { maybeBeishi } from './responses/control'
import { LIESHI_OPTIONS, askPickCard, cardAreaIds, categoryNameOf, drawCardsForGeneral, equipCountOf, hasAnyCardInAreas, markCardStateBaseline, restoreOriginalCard, settleSankuang, tuntianBaseline } from './responses/shared'
import { askShefuPlace, initShefu, shefuNegateOnUse, shefuNegateOnUseWithResume, type ShefuResume } from './shefu'
import { chengongSpMangfuTurnEnd, initChengongSpSkills, xiaceExtraTimes } from './chengong-sp-skills'
import { initLvboshe, lvbosheQingjunAdvance } from './lvboshe-skills'
import { initHuatuoSp, maybeMiehaiSlashResolved } from './huatuo-sp-skills'
import { initCaorenSkills, maybeCaorenBangbeiTargetAsk } from './caoren-skills'
import { initLiufengSp } from './liufeng-sp-skills'
import { initYanfurenSkills, isChangzuiWinePersist, maybeYanfurenBaocheng } from './yanfuren-skills'
import { initMifangSkills } from './mifang-skills'
import { initWangjiJie, syncWangjiJieDiscardOwners, triggerQizhiJie } from './wangji-jie-skills'
import { applyShanjiaBonus } from './responses/slash'
import { triggerXianfuHeal } from './responses/support'
import { initRespondSimple, respondSkillFankuiPick, applyQiaobianSkip, useCaseSimayiJieJiaozhao, respondSkillGuanxingArrange, respondFireAttackShow, respondSkillTuxiChoose, respondJudgeIntervene, respondSkillMijiGive, respondSkillLuanwuResponse, respondSkillShuomengCard, respondXuanbeiPick, resolveLuanwuSlashUse } from './respond-simple'
import { initRespondConfirm, handleConfirmDecline, respondTrickTargetCardPick, respondPeachSaveAsk, executeDeferredTrickEffect } from './respond-confirm'
// 爬塔模式专属锦囊的响应处理器：注册表是模块级副作用，import 即生效
import { initRespondBatch, handleNegateRespondImpl, resolveTrickArrows, processAutoExecutePendingImpl, tryAoeVirtualDodge, confirmCaseZhangliaoTuxi, useCaseZhuzhiAnguo, runZhuzhiAnguoStep, askZhuzhiAnguoSlash, resolveZhuzhiAnguoSlashChoice, confirmDengzhiSujian, useCaseEquipZhangbaSpear, useCaseLiubeiRende, confirmCaseDaqiaoLiuli, applyZhenshanResponse, noteGainedHandCards } from './respond-batch'
import {
    ZHENLIE_TRICK_NAMES, advanceTurnGuarded, applyKaigongSwap, cannotUseHandCards,
    continueXingxue, discardOneCardOf, isZhichiImmune, maybeShize,
    negateWindowTimeoutImpl, pushFenchengStep, resumeLuanwuIfIdle, syncCardState,
    triggerChongzhen, triggerFenji, triggerJianying, triggerLiangyin,
} from './skill-core'
import {
    countTuishiFailures, dispatchCardUse, fenweiOptions, gainRandomCardFrom,
    handleBasicCard, handleEquipCard, handleSlashUse, handleTrickCard,
    isCardUsableAsAttack, markBasicUsed, maybeDoubleSwords, maybeZhongyong,
    noteSlashTargetResolved, pushToGeneralPile, resumeSheyanUse, slashConvertSkill,
    slashDamageOpts, useVirtualSlash,
} from './card-play'

import {
    startHongju,
    resolveTuntian,
    tryFreeUse,
    discardRandomHandCardOf,
    resolveSkillOption,
    resolveMoukui,
    ConfirmCaseArgs,
    settleZhuiyi,
    MOUYI_OPTIONS,
    applyFenweiNegate,
    applyFenweiAllFriends,
    pushTianxiangChoose,
    resumeAfterJieXuanhuo,
    resolveJiandjiangTarget,
    handleSkillActivateConfirm,
    resumeMituPindian,
    pushQianliuArrange,
    calcKillDamage,
    resolveQiangshiView,
    flipGeneral,
    drawToHandSize,
    pileCount,
    useVirtualDuel,
    qiaobianPhaseLabel,
    autoMoveEquip,
    applyJieming,
    resolveYonglueAttack,
    triggerKudu,
} from './respond'
import { kongchengBlocksTarget } from '../target-predicates'

export function confirmCaseSunceJiangJie({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const jjId = ctx.sunce_jiang_jieCardId as string | undefined
    const jjIdx = jjId ? state.discard.findIndex(c => c.id === jjId) : -1
    if (jjIdx < 0) {
        addLog(state, "【激昂】的牌已不在弃牌堆")
        return
    }
    const jjCard = state.discard.splice(jjIdx, 1)[0]
    loseHp(state, targetGeneral, 1)
    if (targetGeneral.hp > 0) {
        targetGeneral.hand.push(jjCard)
        addLog(state, `【${name}】发动【激昂】，失去1点体力并获得${cardFullName(jjCard)}`)
    } else {
        // 濒死优先结算，救回后再获得此牌
        state.discard.push(jjCard)
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                skillId: "sunce_jiang_jie_gain",
                autoExecute: true,
                sunce_jiang_jieCardId: jjCard.id,
            },
        })
    }
    return
}

export function confirmCaseHanhaoshihuanShenduan({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const sdSelfIdx = state.generals.indexOf(targetGeneral);
    const sdCandidates = state.generals.map((g, i) => ({ g, i })).filter(({ g, i }) => g.alive && i !== sdSelfIdx).map(({ i }) => i);
    if (!state.discard.some((c) => c.id === ctx.hanhaoshihuan_shenduan_cardId)) {
        addLog(state, "【慎断】的牌已不在弃牌堆");
        return;
    }
    if (sdCandidates.length === 0) {
        addLog(state, "【慎断】没有其他角色可选");
        return;
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: sdSelfIdx,
        context: {
            skillId: "hanhaoshihuan_shenduan",
            skillName: "慎断",
            description: "选择一名角色，将【兵粮寸断】置入其判定区",
            candidateIndices: sdCandidates,
            hanhaoshihuan_shenduan_cardId: ctx.hanhaoshihuan_shenduan_cardId
        }
    });
    return;
}

export function confirmCaseHanhaoshihuanYonglue({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    resolveYonglueAttack(state, ctx.hanhaoshihuan_yonglue_ownerIndex ?? -1, ctx.hanhaoshihuan_yonglue_targetIndex ?? -1);
    if (!state.pendingResponseQueue.some((p) => p.context?.skillId === "hanhaoshihuan_yonglue")) {
        startJudgePhase(state);
    }
    return;
}

export function confirmCaseZhaoyunShanZhendanDraw({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const zdCount = ctx.zhaoyun_shan_zhendan_drawCount ?? 1;
    const zdDrawn = drawForGeneral(state, targetGeneral, zdCount);
    targetGeneral.hand.push(...zdDrawn);
    // 镇胆「本轮此技能失效」：轮 = roundSerial
    targetGeneral.zhendanDisabledRound = state.roundSerial ?? 0;
    addLog(state, `【${name}】发动【镇胆】，摸${zdDrawn.length}张牌，本轮此技能失效`);
    return;
}

export function confirmCaseZhaoyunShanLonglin({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    askPickCard(
        state,
        targetGeneral,
        "zhaoyun_shan_longlin",
        "龙临",
        "弃置一张牌，令此【杀】无效",
        {
            count: 1,
            candidateCardIds: [
                ...targetGeneral.hand.map(c => c.id),
                ...equipCardsOf(targetGeneral).map(c => c.id),
            ],
            extra: { zhaoyun_shan_longlin_userIndex: ctx.zhaoyun_shan_longlin_userIndex, attackCardId: ctx.attackCardId },
        }
    );
    return;
}

export function confirmCaseZhaoyunShanLonglinDuel({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const llUser = state.generals[ctx.zhaoyun_shan_longlin_userIndex ?? -1];
    if (llUser?.alive) {
        // 「只能指定自己为目标」在因这张【决斗】受到伤害后才施加给受伤的一方
        useVirtualDuel(state, llUser, state.generals.indexOf(targetGeneral), "龙临", false, true);
    }
    return;
}

export function confirmCaseCaoangKangkai({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const kkDrawn = drawForGeneral(state, targetGeneral, 1);
    targetGeneral.hand.push(...kkDrawn);
    const kkPromptIds = [
        ...targetGeneral.hand.map((c) => c.id),
        ...Object.values(targetGeneral.equip).filter(Boolean).map((c) => c.id)
    ];
    const kkTarget = state.generals[ctx.caoang_kangkai_targetIndex ?? -1];
    if (!kkTarget || kkPromptIds.length === 0) return;
    askPickCard(
        state,
        targetGeneral,
        "caoang_kangkai",
        "慷忾",
        `选择一张牌交给【${getGeneralName(kkTarget)}】并展示`,
        { count: 1, mode: "kangkai", candidateCardIds: kkPromptIds, extra: { caoang_kangkai_targetIndex: ctx.caoang_kangkai_targetIndex } }
    );
    return;
}

export function confirmCaseCaoangKangkaiUse({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const kuCard = targetGeneral.hand.find((c) => c.id === ctx.caoang_kangkai_equipId);
    if (!kuCard || kuCard.category !== CardCategory.EQUIPMENT || !kuCard.equipSlot) return;
    targetGeneral.hand.splice(targetGeneral.hand.indexOf(kuCard), 1);
    const kuOld = targetGeneral.equip[kuCard.equipSlot];
    if (kuOld) {
        clearEquipSlot(state, targetGeneral, kuCard.equipSlot);
        pushReplacedEquip(state, kuOld);
        triggerXiaoji(state, targetGeneral);
        triggerNishou(state, targetGeneral, kuOld);
    }
    targetGeneral.equip[kuCard.equipSlot] = kuCard;
    addLog(state, `【${getGeneralName(targetGeneral)}】使用了【慷忾】获得的${cardFullName(kuCard)}`);
    return;
}

export function confirmCaseQinmiJianzheng({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    if (targetGeneral.hand.length === 0) return;
    askPickCard(
        state,
        targetGeneral,
        "qinmi_jianzheng",
        "谏征",
        "将一张手牌置于牌堆顶，取消此【杀】的所有目标",
        { count: 1, mode: "topdeck", immediate: true, extra: {
            qinmi_jianzheng_attackerIndex: ctx.qinmi_jianzheng_attackerIndex,
            attackCardId: ctx.attackCardId,
            attackCard: ctx.attackCard
        } }
    );
    return;
}

export function confirmCaseQinmiZhuanduiAtk({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const qzAtkTarget = state.generals[ctx.qinmi_zhuandui_duiTargetIndex ?? -1];
    if (qzAtkTarget?.alive && targetGeneral.hand.length > 0 && qzAtkTarget.hand.length > 0) {
        pindianStart(state, targetGeneral, qzAtkTarget, "qinmi_zhuandui_atk", "专对", {
            attackCardId: ctx.attackCardId,
            targetIndex: ctx.qinmi_zhuandui_duiTargetIndex,
            attackerIndex: state.generals.indexOf(targetGeneral)
        });
    }
    return;
}

export function confirmCaseQinmiZhuanduiDef({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const qzAtk = state.generals[ctx.qinmi_zhuandui_duiAttackerIndex ?? -1];
    if (qzAtk?.alive && targetGeneral.hand.length > 0 && qzAtk.hand.length > 0) {
        pindianStart(state, targetGeneral, qzAtk, "qinmi_zhuandui_def", "专对", {
            attackCardId: ctx.attackCardId,
            targetIndex: ctx.qinmi_zhuandui_duiTargetIndex,
            attackerIndex: ctx.qinmi_zhuandui_duiAttackerIndex
        });
    }
    return;
}

export function confirmCaseKanzeXiashu({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const xsSelfIdx = state.generals.indexOf(targetGeneral);
    const xsCandidates = state.generals.map((g, i) => ({ g, i })).filter(({ g, i }) => g.alive && i !== xsSelfIdx).map(({ i }) => i);
    if (xsCandidates.length === 0) return;
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: xsSelfIdx,
        context: {
            skillId: "kanze_xiashu",
            skillName: "下书",
            description: "选择一名其他角色，将所有手牌交给其",
            candidateIndices: xsCandidates
        }
    });
    return;
}

export function confirmCaseDoudizhuFeiyang({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    if (targetGeneral.hand.length < 2) {
        addLog(state, `【${name}】【飞扬】：手牌不足，无法发动`);
        continueTurnFromJudge(state, false, false, false);
        return;
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            skillId: "doudizhu_feiyang",
            skillName: "飞扬",
            description: "弃置两张手牌，然后弃置自己判定区内的一张牌",
            count: 2,
            mode: "discard"
        }
    });
    return;
}

export function confirmCaseHuanleFeiyang({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    if (targetGeneral.hand.length < 2) {
        addLog(state, `【${name}】【飞扬】：手牌不足，无法发动`);
        continueFromPrepPhase(state);
        return;
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            skillId: "huanle_feiyang",
            skillName: "飞扬",
            description: "弃置两张手牌，然后弃置自己判定区内的一张牌",
            count: 2,
            mode: "discard"
        }
    });
    return;
}

export function confirmCaseXunyuJieming({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const jmIdx = (ctx.xunyu_jieming_candidates ?? []).filter((i) => state.generals[i]?.alive);
    if (jmIdx.length === 0) return;
    const jmMode = action === 'mode2' ? 2 : 1;
    const jmSelfIdx = state.generals.indexOf(targetGeneral);
    if (jmIdx.length === 1) {
        applyJieming(state, state.generals[jmIdx[0]], jmMode, jmSelfIdx);
        return;
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: jmSelfIdx,
        context: {
            skillId: "xunyu_jieming",
            skillName: "节命",
            description: jmMode === 2
                ? "选择一名角色：其摸两张牌，然后若其手牌数小于体力上限，你可以摸一张牌"
                : "选择一名角色：其摸X张牌，然后将手牌弃置至X张（X为其体力上限，至多5）",
            candidateIndices: jmIdx,
            xunyu_jieming_mode: jmMode,
        }
    });
    return;
}

export function confirmCaseXunyuJiemingDraw({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const jmDrawn = drawForGeneral(state, targetGeneral, 1);
    targetGeneral.hand.push(...jmDrawn);
    addLog(state, `【${name}】因【节命】摸${jmDrawn.length}张牌`);
    return;
}

export function confirmCaseWujingHeji({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const hjTargetIdx = ctx.wujing_heji_targetIndex as number;
    const hjTarget = state.generals[hjTargetIdx];
    if (!hjTarget?.alive) return;
    const hjIds = ((ctx.wujing_heji_cardIds as string[]) ?? [])
        .filter((id) => targetGeneral.hand.some((c) => c.id === id));
    if (hjIds.length === 0) return;
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            skillId: 'wujing_heji', skillName: '合击', count: 1, mode: 'use',
            description: `选择一张【杀】或【决斗】对【${getGeneralName(hjTarget)}】使用（无距离与次数限制）`,
            candidateCardIds: hjIds,
            wujing_heji_targetIndex: hjTargetIdx,
        },
    });
    return;
}

export function confirmCaseChenqunFaen({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const faenTarget = state.generals[ctx.chenqun_faen_targetIndex ?? -1];
    if (faenTarget?.alive) {
        const feDrawn = drawForGeneral(state, faenTarget, 1);
        faenTarget.hand.push(...feDrawn);
        addLog(state, `【${name}】发动【法恩】，【${getGeneralName(faenTarget)}】摸一张牌`);
    }
    return;
}

export function confirmCaseCaorenMouJieweiFront({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const jwArmor = Math.max(0, targetGeneral.armorPoints ?? 0);
    if (jwArmor > 0) {
        const jwDrawn = drawForGeneral(state, targetGeneral, jwArmor);
        targetGeneral.hand.push(...jwDrawn);
        addLog(state, `【${name}】【解围】摸${jwDrawn.length}张牌（护甲 ${jwArmor}）`);
    }
    // 「弃置一张牌」由本人挑；弃完再结算装备区
    if (pushPickOwnCardAsk(state, targetGeneral, {
        skillId: 'caoren_mou_jiewei_discard',
        skillName: '解围',
        description: `【${name}】【解围】：选择一张牌弃置（手牌或装备区）`,
        extraContext: { caoren_mou_jiewei_moveEquip: true },
    })) return;
    autoMoveEquip(state, targetGeneral, targetGeneral, "解围");
    return;
}

// 解围的弃牌落地：牌由本人自选，弃完继续把装备区挪正
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'caoren_mou_jiewei_discard', ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data);
    if ('error' in picked) return picked;
    state.pendingResponseQueue.shift();
    const removed = removeCardFromHandOrEquip(state, general, picked.ids[0]);
    if ('error' in removed) return removed;
    // 移除函数已把牌放进弃牌堆；再 push 会让同一张牌在弃牌堆出现两份，洗牌后变成重牌
    addLog(state, `【${getGeneralName(general)}】【解围】弃置${cardFullName(removed)}`);
    autoMoveEquip(state, general, general, "解围");
}) as ResponseHandler)

export function confirmCaseXiahouyuanShebian({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    autoMoveEquip(state, targetGeneral, targetGeneral, "设变");
    return;
}

export function confirmCaseZhurongLierend({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const lrOpponent = state.generals[ctx.zhurong_lierend_targetIndex ?? -1];
    if (lrOpponent?.alive) autoPindian(state, targetGeneral, lrOpponent, "zhurong_lierend", "烈刃");
    return;
}

export function confirmCaseSunjianWulie({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const wlDirect = data.targetIndices as number[] | undefined;
    const wlUnique = Array.isArray(wlDirect) ? [...new Set(wlDirect)] : [];
    const wlMax = Math.max(1, targetGeneral.hp - 1);
    let wlIndices: number[];
    if (wlUnique.length > 0) {
        if (wlUnique.length > wlMax) return { error: `最多选择${wlMax}名角色` };
        for (const tIdx of wlUnique) {
            const t = state.generals[tIdx];
            if (!t?.alive) return { error: "目标不存在" };
            if (t === targetGeneral) return { error: "不能选择自己" };
        }
        wlIndices = wlUnique;
    } else {
        // AI 或旧界面未传目标：烈是“防止一次伤害”，给自己人挡刀才有价值，优先己方
        const autoCount = Math.max(1, Math.min(2, wlMax));
        wlIndices = state.generals.map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive && g !== targetGeneral)
            .sort((a, b) => Number(b.g.faction === targetGeneral.faction) - Number(a.g.faction === targetGeneral.faction)
                || a.g.hp - b.g.hp)
            .slice(0, autoCount)
            .map(({ i }) => i);
    }
    if (wlIndices.length === 0) return { error: "没有可选择的角色" };
    const loseCount = Math.max(1, Math.min(wlMax, wlIndices.length));
    targetGeneral.usedLimitedSkills = [...targetGeneral.usedLimitedSkills, "sunjian_wulie"];
    loseHp(state, targetGeneral, loseCount);
    const wlMarked: string[] = [];
    for (const tIdx of wlIndices.slice(0, loseCount)) {
        const g = state.generals[tIdx];
        if (!g?.alive) continue;
        g.lieMarks = (g.lieMarks ?? 0) + 1;
        wlMarked.push(`【${getGeneralName(g)}】`);
    }
    addLog(state, `【${name}】发动【武烈】，失去${loseCount}点体力，令${wlMarked.join("、")}各获得1个“烈”`);
    advanceTurnGuarded(state);
    return;
}

export function confirmCaseBulianshiZhuiyi({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const zyDirect = Array.isArray(data.targetIndices) && data.targetIndices.length > 0
        ? data.targetIndices
        : typeof data.targetIndex === "number" ? [data.targetIndex] : [];
    let zySeat: number | undefined;
    if (zyDirect.length > 0) {
        const zyChosen = state.generals[zyDirect[0]];
        if (!zyChosen) return { error: "目标不存在" };
        if (zyChosen === targetGeneral) return { error: "不能选择自己" };
        if (!zyChosen.alive) return { error: "目标已阵亡" };
        zySeat = zyDirect[0];
    } else {
        // AI / 旧界面未传目标：退化为“已损失体力最多的其他角色”
        zySeat = state.generals.map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive && g !== targetGeneral)
            .sort((a, b) => (a.g.hp - a.g.maxHp) - (b.g.hp - b.g.maxHp))[0]?.i;
    }
    if (zySeat === undefined) return { error: "没有可以选择的角色" };
    targetGeneral.usedLimitedSkills = [...targetGeneral.usedLimitedSkills, "bulianshi_zhuiyi"];
    // 记录目标：界步练师死亡时可对其再次发动追忆
    targetGeneral.zhuiyiTargetSeat = zySeat;
    settleZhuiyi(state, state.generals[zySeat], name);
    advanceTurnGuarded(state);
    return;
}

export function confirmCaseBulianshiZhuiyiDie({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const zySeat = targetGeneral.zhuiyiTargetSeat;
    const zyTarget = zySeat === undefined ? undefined : state.generals[zySeat];
    if (!zyTarget?.alive) return;
    settleZhuiyi(state, zyTarget, name);
    return;
}

export function confirmCaseZhoufangYoudi({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const ydDirect = Array.isArray(data.targetIndices) && data.targetIndices.length > 0
        ? data.targetIndices
        : typeof data.targetIndex === "number" ? [data.targetIndex] : [];
    let ydTarget: GeneralInstance | undefined;
    if (ydDirect.length > 0) {
        const ydChosen = state.generals[ydDirect[0]];
        if (!ydChosen) return { error: "目标不存在" };
        if (ydChosen === targetGeneral) return { error: "不能选择自己" };
        if (!ydChosen.alive) return { error: "目标已阵亡" };
        ydTarget = ydChosen;
    } else {
        // AI / 旧界面未传目标：退化为「手牌最多的其他角色」
        ydTarget = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive && g !== targetGeneral)
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]?.g;
    }
    if (ydTarget) {
        // 「令一名其他角色弃置你的一张手牌」：手牌对它是暗牌，随机取一张，并走完整的弃牌钩子
        const ydCard = discardRandomHandCardOf(state, ydTarget, targetGeneral);
        if (ydCard) {
            if (ydCard.name !== BasicCardName.ATTACK) {
                gainRandomCardFrom(state, targetGeneral, ydTarget);
                addLog(state, `【${name}】【诱敌】获得【${getGeneralName(ydTarget)}】一张牌`);
            }
            if (ydCard.suit === CardSuit.SPADE || ydCard.suit === CardSuit.CLUB) {
                const ydDrawn = drawForGeneral(state, targetGeneral, 1);
                targetGeneral.hand.push(...ydDrawn);
                addLog(state, `【${name}】【诱敌】摸一张牌`);
            }
        }
    }
    advanceTurnGuarded(state);
    return;
}

export function confirmCaseYangzhongKudu({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const kdIds = data.cardIds ?? (data.cardId ? [data.cardId] : []);
    if (kdIds.length > 0 && (kdIds.length !== 2 || new Set(kdIds).size !== 2)) {
        return { error: "苦渡须重铸两张手牌" };
    }
    const kdPicks = kdIds
        .map(id => targetGeneral.hand.find(c => c.id === id))
        .filter((c): c is Card => !!c);
    if (kdIds.length > 0 && kdPicks.length !== 2) return { error: "重铸的牌不在手牌中" };
    const kdIdx = typeof data.targetIndex === "number"
        ? data.targetIndex
        : Array.isArray(data.targetIndices) ? data.targetIndices[0] : undefined;
    let kdTarget: GeneralInstance | undefined;
    if (kdIdx !== undefined) {
        const kdChosen = state.generals[kdIdx];
        if (!kdChosen?.alive) return { error: "请选择一名存活角色" };
        kdTarget = kdChosen;
    }
    triggerKudu(state, targetGeneral, kdPicks.length === 2 ? kdPicks : undefined, kdTarget);
    advanceTurnGuarded(state);
    return;
}

/** 双雄的后半段：摸两张并进入出牌阶段（选牌询问回来之后也走这一份） */
function finishShuangxiong(state: GameState, general: GeneralInstance, skipAction: boolean): void {
    const drawn = drawForGeneral(state, general, 2);
    general.hand.push(...drawn);
    addLog(state, `【${getGeneralName(general)}】【双雄】摸了 ${drawn.length} 张牌`);
    if (skipAction) {
        state.turnPhase = TurnPhase.DISCARD;
        if (general.hand.length <= general.hp) finishTurn(state);
    } else {
        beginActionPhase(state, general);
    }
}

export function confirmCaseYanliangShuangxiong({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 弃哪张手牌由本人挑（弃牌颜色决定本回合能把哪种颜色的手牌当【决斗】）
    if (targetGeneral.hand.length > 0 && pushPickOwnCardAsk(state, targetGeneral, {
        skillId: 'yanliang_shuangxiong_discard',
        skillName: '双雄',
        description: `【${name}】【双雄】：选择一张手牌弃置（弃牌颜色决定本回合可当【决斗】使用的手牌颜色）`,
        allowEquip: false,
        extraContext: { yanliang_shuangxiong_skipAction: !!ctx.skipAction },
    })) return;
    finishShuangxiong(state, targetGeneral, !!ctx.skipAction);
    return;
}

// 双雄的弃牌落地：定颜色 → 摸两张 → 进阶段
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'yanliang_shuangxiong_discard', ((state, general, pending, data) => {
    const picked = takePickedCardIds(general, pending, data, false);
    if ('error' in picked) return picked;
    const ctx = (pending.context ?? {}) as Record<string, any>;
    state.pendingResponseQueue.shift();
    const at = general.hand.findIndex((c) => c.id === picked.ids[0]);
    if (at < 0) return { error: "手牌中没有此牌" };
    const [card] = general.hand.splice(at, 1);
    state.discard.push(card);
    const isRed = card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND;
    general.shuangxiongColor = isRed ? "black" : "red";
    addLog(state, `【${getGeneralName(general)}】【双雄】弃置${cardFullName(card)}，本回合可将${isRed ? "黑" : "红"}色手牌当【决斗】使用`);
    finishShuangxiong(state, general, !!ctx.yanliang_shuangxiong_skipAction);
}) as ResponseHandler)

export function confirmCaseLusuHaoshi({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const hsDrawn = drawForGeneral(state, targetGeneral, 4);
    targetGeneral.hand.push(...hsDrawn);
    addLog(state, `【${name}】发动【好施】，摸了${hsDrawn.length}张牌`);
    const pushHaoshiPhase = () => {
        if (ctx.skipAction) {
            state.turnPhase = TurnPhase.DISCARD;
            if (targetGeneral.hand.length <= targetGeneral.hp) finishTurn(state);
        } else {
            beginActionPhase(state, targetGeneral);
        }
    };
    if (targetGeneral.hand.length > 5) {
        const giveCount = Math.floor(targetGeneral.hand.length / 2);
        const others = state.generals.map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive && g !== targetGeneral);
        const minHand = Math.min(...others.map(({ g }) => g.hand.length));
        const candidates = others.filter(({ g }) => g.hand.length === minHand).map(({ i }) => i);
        if (candidates.length > 1) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: state.generals.indexOf(targetGeneral),
                context: {
                    skillId: 'lusu_haoshi', skillName: '好施',
                    description: `选择手牌最少的一名其他角色，交给其${giveCount}张手牌`,
                    candidateIndices: candidates,
                    lusu_haoshi_count: giveCount,
                    lusu_jie_haoshi_skipAction: ctx.skipAction,
                    mandatory: true,
                },
            });
            return;
        }
        if (candidates.length === 1) {
            askPickCard(state, targetGeneral, 'lusu_haoshi_give', '好施',
                `交给【${getGeneralName(others.find(({ i }) => i === candidates[0])!.g)}】${giveCount}张手牌`,
                {
                    count: giveCount, mode: 'give',
                    extra: {
                        lusu_jie_haoshi_receiverIndex: candidates[0],
                        lusu_jie_haoshi_skipAction: ctx.skipAction,
                        exactCount: true,
                    },
                });
            return;
        }
    }
    pushHaoshiPhase();
    return;
}

export function confirmCaseZhoufeiKongsheng({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 箜声（界周妃）：将「当前回合角色」的任意张牌（手牌 + 装备区）扣置于其武将牌上
    const holderIdx = (ctx.zhoufei_kongsheng_holderIndex as number | undefined) ?? indexOfGeneral(state, targetGeneral)
    const holder = state.generals[holderIdx]
    const resume = (ctx.zhoufei_kongsheng_resume as string | undefined) ?? 'prep'
    const candIds = holder ? kongshengCandidateIds(holder) : []
    if (!holder || candIds.length === 0) {
        addLog(state, `【${name}】【箜声】${holder ? `【${getGeneralName(holder)}】没有可扣置的牌` : '没有当前回合角色'}`)
        if (resume === 'prep') continueFromPrepPhase(state)
        return
    }
    askPickCard(state, targetGeneral, 'zhoufei_kongsheng', '箜声',
        `将【${getGeneralName(holder)}】的任意张牌扣置于其武将牌上，本回合结束阶段你可以使用其中一张，然后其获得其余的牌`,
        { count: candIds.length, mode: 'kongsheng', candidateCardIds: candIds,
            extra: { zhoufei_kongsheng_prep: resume === 'prep', zhoufei_kongsheng_resume: resume, zhoufei_kongsheng_holderIndex: holderIdx, allowEquip: true } })
    return;
}

export function confirmCaseCaocaoJianxiong({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    if (hasSkill(targetGeneral, "caocao_jie_jianxiong")
        && targetGeneral.shuzhiLimited === "caocao_jie_jianxiong"
        && !targetGeneral.usedLimitedSkills.includes("caocao_jie_jianxiong")) {
        targetGeneral.usedLimitedSkills.push("caocao_jie_jianxiong")
    }
    const dmgCardId = ctx.damageCardId;
    if (dmgCardId) {
        const idx = state.discard.findIndex((c) => c.id === dmgCardId);
        if (idx >= 0) {
            const card2 = state.discard.splice(idx, 1)[0];
            targetGeneral.hand.push(card2);
            addLog(state, `【${name}】发动【奸雄】，获得造成伤害的牌（${suitSymbol(card2.suit)}${valueName(card2.value)} ${card2.name}）`);
        }
    }
    // 界曹操：再获得一张本回合进入弃牌堆的牌（由玩家选，可放弃）
    if (hasSkill(targetGeneral, "caocao_jie_jianxiong")) {
        const pool = state.discard.filter((c) => c.discardTurn === state.turnSerial
            && c.id !== dmgCardId)
        if (pool.length > 0) {
            askPickCard(state, targetGeneral, 'caocao_jie_jianxiong_pick', '奸雄',
                '再获得一张本回合进入弃牌堆的牌', {
                    mode: 'discard',
                    candidateCardIds: pool.map((c) => c.id),
                })
        } else {
            addLog(state, `【${name}】发动【奸雄】（界），本回合弃牌堆里没有可获得的牌`)
        }
    }
    return;
}

export function confirmCaseSimayiFankui({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    if (ctx.simayi_jing_cangqi_upgradeOwnerIndex) {
        targetGeneral.jiaozhaoUpgrade = Math.min(2, (targetGeneral.jiaozhaoUpgrade ?? 0) + 1)
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【藏器】，修改一次【矫诏】（${targetGeneral.jiaozhaoUpgrade}）`)
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_FANKUI_PICK,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            sourceGeneralIndex: ctx.sourceGeneralIndex
        }
    });
    addLog(state, `【${name}】发动【${ctx.simayi_jing_cangqi_upgradeOwnerIndex ? '藏器' : '反馈'}】，选择获取一张牌`);
    return;
}

export function confirmCaseGuojiaYiji({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const yijiCards = state.deck.splice(0, Math.min(2, state.deck.length));
    if (yijiCards.length > 0) {
        targetGeneral.hand.push(...yijiCards);
        addLog(state, `【${name}】发动【遗计】，摸了 ${yijiCards.length} 张牌`);
        // 界郭嘉是「至多两张手牌」，任意手牌都能交出去；经典郭嘉只能分配刚观看的两张
        const anyHand = hasSkill(targetGeneral, 'guojia_jie_yiji') || hasSkill(targetGeneral, 'guojia_mou_yiji')
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_YIJI_DISTRIBUTE,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                guojia_yiji_cardIds: yijiCards.map((c) => c.id),
                remaining: yijiCards.length,
                ...(anyHand ? { guojia_yiji_anyHand: true } : {}),
            }
        });
        addLog(state, anyHand
            ? `请将至多 ${yijiCards.length} 张手牌分配给任意角色（给自己=保留）`
            : `请将 ${yijiCards.length} 张牌分配给任意角色（给自己=保留）`);
    }
    return;
}

export function confirmCaseCaoxingLiushiPenalty({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const cur = state.generals[state.activeGeneralIndex]
    if (!cur?.alive) return
    cur.liushiTurnPenalty = (cur.liushiTurnPenalty ?? 0) + 1
    addLog(state, `【${name}】【流矢】令【${getGeneralName(cur)}】本回合手牌上限-1`)
    return
}

export function confirmCaseXiahoudunGanglie({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    performSkillJudge(state, targetGeneral, "ganglie", "刚烈", {
        attackerGeneralIndex: ctx.attackerGeneralIndex
    });
    return;
}

export function confirmCaseZhangjiaoJieLeiji({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    performSkillJudge(state, targetGeneral, "leiji_jie", "雷击", {});
    return;
}

export function confirmCaseXiahoudunJingGanglie({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== targetGeneral)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            skillId: 'xiahoudun_jing_ganglie',
            skillName: '刚烈',
            description: '选择一名其他角色进行判定：红色你对其造成1点伤害；黑色你弃置其一张牌',
            candidateIndices: candidates,
        },
    })
    addLog(state, `【${name}】发动【刚烈】，选择一名其他角色进行判定`)
    return;
}

export function confirmCaseMachaoTieqi({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const tieqiCtx = ctx;
    performSkillJudge(state, targetGeneral, "tieqi", "铁骑", {
        machao_tieqi_targetIndex: tieqiCtx.machao_tieqi_targetIndex,
        attackCardId: tieqiCtx.attackCardId
    });
    return;
}

export function confirmCaseMachaoJieTieqi({
    state, targetGeneral, ctx, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 「令其本回合所有非锁定技失效」在发动时生效，与判定花色无关
    const victim = state.generals[(ctx.machao_tieqi_targetIndex as number) ?? -1]
    if (victim?.alive) victim.yijueNoSkillTurn = state.turnSerial
    performSkillJudge(state, targetGeneral, "tieqi_jie", "铁骑", {
        machao_tieqi_targetIndex: ctx.machao_tieqi_targetIndex,
        attackCardId: ctx.attackCardId,
    })
    return;
}

export function confirmCaseMachaoMouTieqi({
    state, targetGeneral, ctx, name,
}: ConfirmCaseArgs): { error: string } | void {
    const victimIdx = (ctx.machao_tieqi_targetIndex as number) ?? -1
    const victim = state.generals[victimIdx]
    if (!victim?.alive) return
    victim.yijueNoSkillTurn = state.turnSerial
    const dodgeIdx = state.pendingResponseQueue.findIndex(
        (p) => p.type === ResponseType.DODGE && p.targetGeneralIndex === victimIdx)
    if (dodgeIdx >= 0) state.pendingResponseQueue.splice(dodgeIdx, 1)
    addLog(state, `【${name}】【铁骑】令【${getGeneralName(victim)}】不能使用【闪】响应此【杀】，且其非锁定技失效直到回合结束`)
    startTieqiReveal(state, targetGeneral, victim)
}

/** 铁骑（谋马超）：双方各展示一张手牌判颜色（双红摸两张 / 双黑获得其一张） */
function startTieqiReveal(state: GameState, machao: GeneralInstance, victim: GeneralInstance): void {
    machao.machao_mou_tieqi_victimIndex = state.generals.indexOf(victim)
    machao.tieqiSelfCardId = undefined
    victim.tieqiFoeCardId = undefined
    if (machao.hand.length === 0 || victim.hand.length === 0) {
        addLog(state, `【${getGeneralName(machao)}】【铁骑】：${machao.hand.length === 0 ? '自己' : `【${getGeneralName(victim)}】`}没有手牌可展示，不比较颜色`)
        machao.machao_mou_tieqi_victimIndex = undefined
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: state.generals.indexOf(machao),
        context: {
            skillId: 'machao_mou_tieqi_self',
            skillName: '铁骑',
            description: '展示一张手牌（与目标比较颜色：双红你摸两张，双黑你获得其一张）',
            count: 1,
            mode: 'show',
            candidateCardIds: machao.hand.map((c) => c.id),
        },
    })
}

const tieqiRed = (card: Card | undefined): boolean =>
    !!card && (card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND)
const tieqiBlack = (card: Card | undefined): boolean =>
    !!card && (card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB)

// 义绝（界关羽）：目标自己选择展示哪张手牌，红色归关羽（并可选令其回血），
// 黑色则其非锁定技失效且不能使用/打出手牌、关羽的♥【杀】对其伤害+1。
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'guanyu_jie_yijue_show', ((state, general, pending, data) => {
    const ids = (data.cardIds as string[]) ?? (data.cardId ? [data.cardId as string] : [])
    if (ids.length !== 1) return { error: '请展示 1 张手牌' }
    const shown = general.hand.find((c) => c.id === ids[0])
    if (!shown) return { error: '手牌中没有这张牌' }
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, 'guanyu_jie_yijue')
    const ownerIdx = Number(ctx.guanyu_jie_yijue_ownerIndex ?? -1)
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    addLog(state, `【${getGeneralName(general)}】展示${cardFullName(shown)}（【义绝】）`)
    const red = shown.suit === CardSuit.HEART || shown.suit === CardSuit.DIAMOND
    if (red) {
        general.hand.splice(general.hand.indexOf(shown), 1)
        owner.hand.push(shown)
        addLog(state, `【义绝】展示牌为红色，${getGeneralName(owner)}获得${cardFullName(shown)}`)
        if (general.hp < general.maxHp) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: ownerIdx,
                context: {
                    skillId: 'guanyu_jie_yijue_heal',
                    skillName: '义绝',
                    description: `令【${getGeneralName(general)}】回复1点体力？`,
                    guanyu_jie_yijue_healIndex: state.generals.indexOf(general),
                    options: [{ action: 'heal', label: '令其回复1点体力' }],
                },
            })
        }
    } else {
        general.yijueNoSkillTurn = state.turnSerial
        general.cannotUseHandTurn = state.activeGeneralIndex
        owner.yijueHeartBonusTurn = state.turnSerial
        owner.yijueHeartTarget = state.generals.indexOf(general)
        addLog(state, `【义绝】展示牌为黑色：【${getGeneralName(general)}】非锁定技失效且不能使用或打出手牌，${getGeneralName(owner)}的♥【杀】对其伤害+1`)
    }
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'machao_mou_tieqi_self', ((state, general, _pending, data) => {
    const ids = (data.cardIds as string[]) ?? (data.cardId ? [data.cardId as string] : [])
    if (ids.length !== 1) return { error: '请选择 1 张手牌展示' }
    const card = general.hand.find((c) => c.id === ids[0])
    if (!card) return { error: '手牌中没有这张牌' }
    state.pendingResponseQueue.shift()
    general.tieqiSelfCardId = card.id
    addLog(state, `【${getGeneralName(general)}】【铁骑】展示${cardFullName(card)}`)
    const victim = state.generals[general.machao_mou_tieqi_victimIndex ?? -1]
    if (!victim?.alive || victim.hand.length === 0) {
        general.machao_mou_tieqi_victimIndex = undefined
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: state.generals.indexOf(victim),
        context: {
            skillId: 'machao_mou_tieqi_opp',
            skillName: '铁骑',
            description: '展示一张手牌，与【谋马超】比较颜色',
            count: 1,
            mode: 'show',
            candidateCardIds: victim.hand.map((c) => c.id),
            machao_mou_tieqi_ownerIndex: state.generals.indexOf(general),
        },
    })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'machao_mou_tieqi_opp', ((state, general, pending, data) => {    const ids = (data.cardIds as string[]) ?? (data.cardId ? [data.cardId as string] : [])
    if (ids.length !== 1) return { error: '请选择 1 张手牌展示' }
    const card = general.hand.find((c) => c.id === ids[0])
    if (!card) return { error: '手牌中没有这张牌' }
    state.pendingResponseQueue.shift()
    const ctx = skillPendingCtx(pending, 'machao_mou_tieqi')
    const ownerIdx = Number(ctx.machao_mou_tieqi_ownerIndex ?? -1)
    const owner = state.generals[ownerIdx]
    if (!owner?.alive) return
    general.tieqiFoeCardId = card.id
    addLog(state, `【${getGeneralName(general)}】【铁骑】展示${cardFullName(card)}`)
    const selfCard = owner.hand.find((c) => c.id === owner.tieqiSelfCardId)
    owner.machao_mou_tieqi_victimIndex = undefined
    owner.tieqiSelfCardId = undefined
    general.tieqiFoeCardId = undefined
    if (tieqiRed(selfCard) && tieqiRed(card)) {
        const drawn = drawForGeneral(state, owner, 2)
        owner.hand.push(...drawn)
        addLog(state, `【${getGeneralName(owner)}】【铁骑】双方展示牌均为红色，摸${drawn.length}张牌`)
        return
    }
    if (tieqiBlack(selfCard) && tieqiBlack(card)) {
        if (general.hand.length === 0) return
        // 「你获得其一张牌」由马超来挑：询问发给发动者，候选是目标的手牌。
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: ownerIdx,
            context: {
                skillId: 'machao_mou_tieqi_gain',
                skillName: '铁骑',
                description: `选择【${getGeneralName(general)}】的一张牌获得`,
                count: 1,
                mode: 'tieqi_gain',
                candidateCardIds: general.hand.map((c) => c.id),
                machao_mou_tieqi_victimIndex: state.generals.indexOf(general),
            },
        })
        return
    }
    addLog(state, `【${getGeneralName(owner)}】【铁骑】双方展示牌颜色不同，无额外效果`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'machao_mou_tieqi_gain', ((state, general, pending, data) => {
    const ids = (data.cardIds as string[]) ?? (data.cardId ? [data.cardId as string] : [])
    if (ids.length !== 1) return { error: '请选择 1 张牌' }
    // 响应者是马超；被拿牌的是 machao_mou_tieqi_victimIndex 指向的目标
    const victimIdx = Number(skillPendingCtx(pending, 'machao_mou_tieqi').machao_mou_tieqi_victimIndex ?? -1)
    const victim = state.generals[victimIdx]
    if (!victim?.alive) return { error: '目标不存在' }
    const idx = victim.hand.findIndex((c) => c.id === ids[0])
    if (idx === -1) return { error: '目标手牌中没有这张牌' }
    state.pendingResponseQueue.shift()
    const moved = victim.hand.splice(idx, 1)[0]
    general.hand.push(moved)
    addLog(state, `【${getGeneralName(general)}】【铁骑】获得【${getGeneralName(victim)}】的${cardFullName(moved)}`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'caocao_jie_jianxiong_pick', ((state, general, pending, data) => {
    const ids = (data.cardIds as string[]) ?? (data.cardId ? [data.cardId as string] : [])
    if (ids.length !== 1) return { error: '请选择 1 张牌' }
    const card = state.discard.find((c) => c.id === ids[0] && c.discardTurn === state.turnSerial)
    if (!card) return { error: '只能获得一张本回合进入弃牌堆的牌' }
    state.pendingResponseQueue.shift()
    state.discard.splice(state.discard.indexOf(card), 1)
    general.hand.push(card)
    addLog(state, `【${getGeneralName(general)}】【奸雄】获得本回合进入弃牌堆的${cardFullName(card)}`)
}) as ResponseHandler)

export function confirmCaseWangyiZhenlie({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const zlCtx = ctx;
    const zlJie = ctx.skillId === "wangyi_jie_zhenlie";
    loseHp(state, targetGeneral, 1);
    const source = (zlCtx.attackerIndex ?? -1) >= 0 ? state.generals[zlCtx.attackerIndex ?? -1] : undefined;
    const discarded = !zlJie && source?.alive ? discardOneCardOf(state, source) : undefined;
    const zlTail = zlJie ? "" : discarded ? `，弃置【${getGeneralName(source!)}】一张牌` : "";
    if (zlCtx.wangyi_zhenlie_effect) {
        const eff = zlCtx.wangyi_zhenlie_effect;
        eff.extra = { ...eff.extra ?? {}, zhenlieCancelled: true };
        addLog(state, `【${name}】发动【贞烈】，令【${ZHENLIE_TRICK_NAMES[eff.type] ?? "锦囊"}】对其无效${zlTail}`);
    } else if (zlCtx.wangyi_zhenlie_aoe) {
        addLog(state, `【${name}】发动【贞烈】，令【${zlCtx.wangyi_zhenlie_aoe.cardName}】对其无效${zlTail}`);
    } else {
        const dodgeIdx = state.pendingResponseQueue.findIndex(
            (p) => p.type === ResponseType.DODGE && p.targetGeneralIndex === state.generals.indexOf(targetGeneral)
        );
        if (dodgeIdx >= 0) state.pendingResponseQueue.splice(dodgeIdx, 1);
        addLog(state, discarded ? `【${name}】发动【贞烈】，弃置【${getGeneralName(source!)}】一张牌` : `【${name}】发动【贞烈】，令此【杀】无效`);
    }
    if (zlJie) {
        const zlOptions = [];
        const canGain = !!source?.alive && (source.hand.length > 0 || Object.values(source.equip).some(Boolean));
        if (canGain) zlOptions.push({ action: "gain", label: `获得【${getGeneralName(source)}】一张牌` });
        zlOptions.push({ action: "miji", label: "于本回合的结束阶段发动一次“秘计”" });
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                skillId: "wangyi_jie_zhenlie_choice",
                skillName: "贞烈",
                description: "令此牌对你无效，然后选择一项",
                options: zlOptions,
                wangyi_jie_zhenlie_choice_sourceIndex: zlCtx.attackerIndex
            }
        });
    }
    return;
}

export function confirmCaseWangyiMiji({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const x = Math.max(0, ctx.wangyi_miji_drawCount ?? targetGeneral.maxHp - targetGeneral.hp);
    const drawn = drawCards(state, x);
    targetGeneral.hand.push(...drawn);
    addLog(state, `【${name}】发动【秘计】，摸了 ${drawn.length} 张牌`);
    const candidates = state.generals.map((g, idx) => ({ g, idx })).filter(({ g }) => g.alive && g !== targetGeneral).map(({ idx }) => idx);
    if (drawn.length > 0 && candidates.length > 0) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_MIJI_GIVE,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                phase: "target",
                count: drawn.length,
                candidateIndices: candidates
            }
        });
        addLog(state, `【${name}】选择交给手牌的对象`);
    } else {
        advanceTurnGuarded(state);
    }
    return;
}

export function confirmCaseWangjiQizhi({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_QIZHI_TARGET,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            candidateIndices: ctx.wangji_qizhi_candidates ?? [],
            description: "选择弃置一名非目标角色的一张牌"
        }
    });
    return;
}

export function confirmCaseWangjiJinqu({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const qizhiCount = Math.max(0, ctx.wangji_jinqu_qizhiLimit ?? 0);
    const drawn = drawCards(state, 2);
    targetGeneral.hand.push(...drawn);
    addLog(state, `【${name}】发动【进趋】摸了 ${drawn.length} 张牌`);
    const overflow = targetGeneral.hand.length - qizhiCount;
    if (overflow > 0) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_JINQU_DISCARD,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                skillId: 'wangji_jinqu',
                discardCount: overflow,
                wangji_jinqu_qizhiTarget: qizhiCount,
            },
        });
        return;
    }
    advanceTurnGuarded(state);
    return;
}

export function confirmCaseLuxunJieLianying({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const max = Math.max(1, ctx.luxun_jie_lianying_max ?? 1);
    const picked = (data.targetIndices ?? [])
        .map((i) => state.generals[i])
        .filter((g): g is GeneralInstance => !!g?.alive)
        .slice(0, max);
    const targets = picked.length > 0 ? picked : [targetGeneral];
    for (const g of targets) {
        const drawn = drawCards(state, 1);
        g.hand.push(...drawn);
    }
    addLog(state, `【${name}】发动【连营】，${targets.map((g) => `【${getGeneralName(g)}】`).join("")}各摸一张牌`);
    if (ctx.luxun_jie_lianying_discardPhase) finishTurn(state);
    return;
}

export function confirmCaseHuangquanJianji({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const jjCardId = ctx.huangquan_jianji_cardId;
    const jjCard = targetGeneral.hand.find((c) => c.id === jjCardId);
    if (!jjCard) return;
    if (ctx.huangquan_jianji_canSlash) {
        const jjSelfIdx = state.generals.indexOf(targetGeneral);
        const candidates = state.generals.map((g, i) => ({ g, i })).filter(({ g, i }) => g.alive && i !== jjSelfIdx && getAttackRange(targetGeneral, g, state.generals).inRange).map(({ i }) => i);
        if (candidates.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: jjSelfIdx,
                context: {
                    skillId: "huangquan_jianji",
                    skillName: "谏计",
                    candidateIndices: candidates,
                    huangquan_jianji_cardId: jjCard.id
                }
            });
            return;
        }
    }
    if (tryFreeUse(state, targetGeneral, jjCard)) {
        addLog(state, `【${getGeneralName(targetGeneral)}】使用${cardFullName(jjCard)}（谏计）`);
    }
    return;
}

export function confirmCaseXuchuJieLuoyi({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // X = 空白装备栏数（武器/防具/+1马/-1马/宝物，共 5 个槽）
    const emptySlots = EQUIP_SLOT_ORDER.filter((slot) => !targetGeneral.equip[slot]).length
    const revealed = state.deck.splice(0, Math.min(emptySlots, state.deck.length));
    const gained = revealed.filter(
        (c) => c.category === CardCategory.BASIC || c.category === CardCategory.EQUIPMENT && c.equipSlot === EquipSlot.WEAPON || c.name === TrickCardName.DUEL
    );
    const rest = revealed.filter((c) => !gained.includes(c));
    targetGeneral.hand.push(...gained);
    state.discard.push(...rest);
    targetGeneral.luoyiActive = true;
    addLog(state, `【${name}】发动【裸衣】，亮出${revealed.map((c) => cardFullName(c)).join("、")}，获得其中 ${gained.length} 张牌，本回合【杀】和【决斗】伤害+1`);
    rememberCards(state, state.generals.indexOf(targetGeneral), gained, "裸衣");
    const tm = state.generals[state.activeGeneralIndex];
    if (tm) beginActionPhase(state, tm);
    return;
}

export function confirmCaseSunshangxiangXiaoji({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const drawn = drawCards(state, 2);
    targetGeneral.hand.push(...drawn);
    addLog(state, `【${name}】发动【枭姬】摸 ${drawn.length} 张牌`);
    return;
}

export function confirmCaseTaishiciHanzhan({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const pin = state.pindian;
    if (!pin) return;
    const pinOpp = state.generals[pin.opponentIndex];
    pin.extra = { ...pin.extra ?? {}, hanzhanAsked: true, hanzhanRandom: true };
    addLog(state, `【${name}】发动【酣战】，令【${pinOpp ? getGeneralName(pinOpp) : "对方"}】改为用随机的一张手牌拼点`);
    if (pinOpp) pushPindianInitiatorPick(state, targetGeneral, pinOpp, pin.skillName);
    return;
}

export function confirmCaseTaishiciHanzhanGain({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const hzId = ctx.taishici_hanzhan_cardId;
    const hzIdx = state.discard.findIndex((c) => c.id === hzId);
    if (hzIdx >= 0) {
        const hzCard = state.discard.splice(hzIdx, 1)[0];
        targetGeneral.hand.push(hzCard);
        addLog(state, `【${name}】发动【酣战】，获得${cardFullName(hzCard)}`);
    }
    return;
}

export function confirmCaseZhangfeiTishen({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const tsRecover = Math.max(0, ctx.zhangfei_tishen_recoverCount ?? targetGeneral.maxHp - targetGeneral.hp);
    targetGeneral.usedLimitedSkills.push("zhangfei_tishen");
    targetGeneral.hp = targetGeneral.maxHp;
    const tsDrawn = drawForGeneral(state, targetGeneral, tsRecover);
    targetGeneral.hand.push(...tsDrawn);
    addLog(state, `【${name}】发动【替身】，体力回复至 ${targetGeneral.hp}/${targetGeneral.maxHp}，摸${tsDrawn.length}张牌`);
    continueFromPrepPhase(state);
    return;
}

export function confirmCaseDengaiTuntian({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    resolveTuntian(state, targetGeneral);
    // 弃牌阶段里弃【杀】触发的屯田：判定完要回到弃牌阶段收尾，否则留在「还需弃 0 张」的死局
    if (ctx.dengai_tuntian_discardPhase) finishDiscardPhaseIfSettled(state);
    // 准备阶段（如英魂弃牌）触发的屯田：判定完要接着走准备阶段，进入判定阶段
    else if (state.turnPhase === TurnPhase.TURN_START) continueFromPrepPhase(state);
    return;
}

export function confirmCaseSpSunshangxiangLiangzhu({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const healerIdx = ctx.sp_sunshangxiang_liangzhu_healerIndex;
    const healer = state.generals[healerIdx ?? -1];
    if (action === "target" && healer) {
        // 返乡要求「发动过良助令其摸牌」的角色：只有选项二才算，选项一是自己摸牌
        targetGeneral.liangzhuHelped = [...targetGeneral.liangzhuHelped ?? [], healer.generalId];
        const drawn = drawCards(state, 2);
        healer.hand.push(...drawn);
        addLog(state, `【${name}】发动【良助】，令【${getGeneralName(healer)}】摸 ${drawn.length} 张牌`);
    } else {
        const drawn = drawCards(state, 1);
        targetGeneral.hand.push(...drawn);
        addLog(state, `【${name}】发动【良助】，摸了 ${drawn.length} 张牌`);
    }
    return;
}

export function confirmCaseLuxunJieQianxun({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const count = targetGeneral.hand.length;
    (targetGeneral.generalPile ??= []).push(...targetGeneral.hand);
    targetGeneral.hand = [];
    targetGeneral.qianxunPileTurn = state.activeGeneralIndex;
    triggerLiangyin(state, "out");
    addLog(state, `【${name}】发动【谦逊】，将 ${count} 张手牌置于武将牌上`);
    return;
}

export function confirmCaseSunqianQianya({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            skillId: "sunqian_qianya",
            skillName: "谦雅",
            description: "选择一名其他角色，将任意张牌交给其",
            candidateIndices: ctx.candidateIndices ?? []
        }
    });
    return;
}

export function confirmCaseLidianJieWangxi({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const otherIdx = ctx.otherIndex;
    const other = state.generals[otherIdx ?? -1];
    const drawn = drawCards(state, 2);
    targetGeneral.hand.push(...drawn);
    addLog(state, `【${name}】发动【忘隙】，摸了 ${drawn.length} 张牌`);
    if (other?.alive && targetGeneral.hand.length > 0) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_GIVE_CARDS,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: { skillId: "lidian_jie_wangxi", skillName: "忘隙", toIndex: otherIdx, count: 1 }
        });
    }
    return;
}

export function confirmCaseLidianWangxi({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const other = state.generals[ctx.otherIndex ?? -1];
    const ownDrawn = drawCards(state, 1);
    targetGeneral.hand.push(...ownDrawn);
    const otherDrawn = other?.alive ? drawCards(state, 1) : [];
    if (other?.alive) other.hand.push(...otherDrawn);
    addLog(state, `【${name}】发动【忘隙】，与【${getGeneralName(other)}】各摸${ownDrawn.length}张牌`);
    return;
}

export function confirmCaseXunyouZhiyu({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const drawn = drawCards(state, 1);
    targetGeneral.hand.push(...drawn);
    const reds = targetGeneral.hand.filter((c) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length;
    const allSame = targetGeneral.hand.length > 0 && (reds === targetGeneral.hand.length || reds === 0);
    const atkIdx = ctx.attackerIndex;
    const atk = (atkIdx ?? -1) >= 0 ? state.generals[atkIdx ?? -1] : undefined;
    // 界荀攸的“智愚”无论颜色都令伤害来源弃一张手牌；本体荀攸只在颜色均相同时弃
    const zhiyuJie = ctx.skillId === 'xunyou_jie_zhiyu';
    addLog(state, `【${name}】发动【智愚】，摸 ${drawn.length} 张牌并展示手牌`);
    rememberCards(state, state.generals.indexOf(targetGeneral), targetGeneral.hand, "智愚");
    markDaili(state, targetGeneral, targetGeneral.hand);
    if (atk?.alive && atkIdx !== undefined && atk !== targetGeneral && atk.hand.length > 0
        && (zhiyuJie || allSame)) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: atkIdx,
            context: {
                skillId: zhiyuJie ? "xunyou_jie_zhiyu" : "xunyou_zhiyu",
                skillName: "智愚",
                mode: "discard",
                count: 1,
                description: "智愚：弃置一张手牌",
                xunyou_jie_zhiyu_allSame: allSame,
                xunyou_zhiyu_ownerIndex: state.generals.indexOf(targetGeneral)
            }
        });
    }
    return;
}

export function confirmCaseLitongTuifeng({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 界李通：先摸一张牌，再从手牌 / 装备区选一张置于武将牌上
    const jie = ctx.skillId === "litong_jie_tuifeng"
    if (jie) {
        const drawn = drawCards(state, 1)
        targetGeneral.hand.push(...drawn)
        addLog(state, `【${getGeneralName(targetGeneral)}】【推锋】摸${drawn.length}张牌`)
        // 牌堆已空且手牌 / 装备都空：没有可置的牌，直接结束（连发时前一“锋”已把牌放上去）
        if (targetGeneral.hand.length === 0 && !Object.values(targetGeneral.equip).some(Boolean)) return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            skillId: jie ? "litong_jie_tuifeng" : "litong_tuifeng",
            skillName: "推锋",
            mode: "pile",
            count: 1,
            description: "选择一张牌置于武将牌上（锋）"
        }
    });
    return;
}

export function confirmCaseYanyanJuzhan({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const jzPhase = ctx.yanyan_juzhan_phase;
    const slashTargetIdx = ctx.slashTargetIndex;
    const slashSourceIdx = ctx.slashSourceIndex;
    if (jzPhase === "yin") {
        targetGeneral.juzhanYang = true;
        targetGeneral.forbiddenTargetIndex = slashTargetIdx;
        targetGeneral.forbiddenTargetTurn = slashSourceIdx;
        const victim = state.generals[slashTargetIdx ?? -1];
        if (victim?.alive && (victim.hand.length > 0 || Object.values(victim.equip).some(Boolean))) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.TRICK_TARGET_CARD_PICK,
                targetGeneralIndex: state.generals.indexOf(targetGeneral),
                context: {
                    trickType: "steal",
                    targetIndex: slashTargetIdx,
                    label: "拒战"
                }
            });
        }
        addLog(state, `【${name}】发动【拒战】（阴）`);
    } else {
        targetGeneral.juzhanYang = false;
        const jzSrc = state.generals[slashSourceIdx ?? -1];
        if (jzSrc?.alive) {
            // 限制记在来源身上：“其本回合不能再对你使用牌”
            jzSrc.forbiddenTargetIndex = state.generals.indexOf(targetGeneral);
            jzSrc.forbiddenTargetTurn = slashSourceIdx;
        }
        const d1 = drawCards(state, 1);
        targetGeneral.hand.push(...d1);
        if (jzSrc?.alive) {
            const d2 = drawCards(state, 1);
            jzSrc.hand.push(...d2);
        }
        addLog(state, `【${name}】发动【拒战】（阳），与其各摸一张牌`);
    }
    return;
}

export function confirmCaseYanyanJieJuzhan({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    state.pendingResponseQueue.shift()
    if (action === 'decline') return
    const jjTargetIdx = (ctx.slashTargetIndex as number) ?? -1
    const jjSourceIdx = (ctx.slashSourceIndex as number) ?? -1
    if (ctx.yanyan_juzhan_phase === 'yang') {
        // 成为【杀】的目标：与其各摸一张，然后其本回合不能再对你使用牌
        const jjSelf = drawForGeneral(state, targetGeneral, 1)
        targetGeneral.hand.push(...jjSelf)
        const jjSrc = state.generals[jjSourceIdx]
        if (jjSrc?.alive) {
            const jjOther = drawForGeneral(state, jjSrc, 1)
            jjSrc.hand.push(...jjOther)
            jjSrc.forbiddenTargetIndex = state.generals.indexOf(targetGeneral)
            jjSrc.forbiddenTargetTurn = jjSourceIdx
        }
        addLog(state, `【${name}】发动【拒战】，与【${jjSrc ? getGeneralName(jjSrc) : '对方'}】各摸一张牌，其本回合不能再对你使用牌`)
    } else {
        // 使用【杀】指定目标：获得其一张牌，然后本回合不能再对其使用牌
        targetGeneral.forbiddenTargetIndex = jjTargetIdx
        targetGeneral.forbiddenTargetTurn = state.generals.indexOf(targetGeneral)
        const jjVictim = state.generals[jjTargetIdx]
        addLog(state, `【${name}】发动【拒战】，本回合不能再对【${jjVictim ? getGeneralName(jjVictim) : '对方'}】使用牌`)
        if (jjVictim?.alive && hasCardInArea(jjVictim)) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.TRICK_TARGET_CARD_PICK,
                targetGeneralIndex: state.generals.indexOf(targetGeneral),
                context: {
                    trickType: "steal",
                    targetIndex: jjTargetIdx,
                    label: "拒战",
                },
            })
        }
    }
    return
}

/**
 * 奋威（界甘宁）：本条锦囊结算完成后，给「其余目标」（没有被判无效的）各补一次结算。
 * 额外结算由通用的 extra_target_use 自动执行事件完成（与巧说 / 陷阵同一通道）。
 */
export function finishFenweiExtraSettle(
    state: GameState,
    owner: GeneralInstance,
    ctx: Record<string, unknown>,
    negated: number[],
): void {
    const all = (ctx.ganning_jie_fenwei_allIndices as number[] | undefined) ?? (ctx.ganning_jie_fenwei_candidates as number[] | undefined) ?? []
    const rest = all.filter((i) => !negated.includes(i) && state.generals[i]?.alive)
    const srcIdx = (ctx.ganning_jie_fenwei_sourceIndex as number | undefined) ?? -1
    const src = state.generals[srcIdx]
    if (!src?.alive || rest.length === 0) return
    addLog(state, `【${getGeneralName(owner)}】【奋威】：${rest.map((i) => `【${getGeneralName(state.generals[i])}】`).join('')}在该牌结算后再结算一次`)
    for (const idx of rest) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(owner),
            context: {
                autoExecute: true,
                skillId: 'extra_target_use',
                skillName: '奋威',
                extraCardId: ctx.ganning_jie_fenwei_cardId as string,
                extraSourceIndex: srcIdx,
                extraTargetIndex: idx,
            },
        })
    }
}

export function confirmCaseGanningJieFenwei({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const ganning_jie_fenwei_candidates = (ctx.ganning_jie_fenwei_candidates as number[] | undefined) ?? []
    const negated = (ctx.ganning_jie_fenwei_negated as number[] | undefined) ?? []
    const fenweiCard = ctx.ganning_jie_fenwei_cardId as string
    const fenweiSource = (ctx.ganning_jie_fenwei_sourceIndex as number | undefined) ?? -1

    // 放弃：第一次询问之前放弃就是不发动；已经选过目标后的「结束」才补算其余目标
    if (action === 'decline') {
        if (negated.length > 0) finishFenweiExtraSettle(state, targetGeneral, ctx, negated)
        return
    }

    if (action === 'allFriendly') {
        targetGeneral.fenweiUsed = true
        const friends = ganning_jie_fenwei_candidates
        const left = applyFenweiAllFriends(state, targetGeneral, ganning_jie_fenwei_candidates, fenweiTrickNameOf(ctx), fenweiCard)
        const nextNegated = [...negated, ...friends]
        if (left.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(targetGeneral),
                context: {
                    skillId: 'ganning_jie_fenwei',
                    skillName: '奋威',
                    description: '可继续令此牌对其他目标无效，或结束',
                    options: fenweiOptions(state, targetGeneral, left, true),
                    ganning_jie_fenwei_cardId: ctx.ganning_jie_fenwei_cardId,
                    ganning_jie_fenwei_trickName: ctx.ganning_jie_fenwei_trickName,
                    ganning_jie_fenwei_candidates: left,
                    ganning_jie_fenwei_allIndices: ctx.ganning_jie_fenwei_allIndices,
                    ganning_jie_fenwei_negated: nextNegated,
                    ganning_jie_fenwei_sourceIndex: fenweiSource,
                },
            })
        } else {
            finishFenweiExtraSettle(state, targetGeneral, ctx, nextNegated)
        }
        return
    }
    const chosenIdx = action ? Number(action) : undefined
    if (chosenIdx === undefined || Number.isNaN(chosenIdx)) return
    if (!ganning_jie_fenwei_candidates.includes(chosenIdx)) return
    targetGeneral.fenweiUsed = true
    applyFenweiNegate(state, chosenIdx, fenweiTrickNameOf(ctx), fenweiCard)
    addLog(state, `【${name}】发动【奋威】，令【${getGeneralName(state.generals[chosenIdx])}】不受该锦囊影响`)
    negated.push(chosenIdx)
    const remaining = ganning_jie_fenwei_candidates.filter(i => i !== chosenIdx)
    if (remaining.length > 0) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                skillId: 'ganning_jie_fenwei',
                skillName: '奋威',
                description: '可继续令此牌对其他目标无效，或结束',
                options: fenweiOptions(state, targetGeneral, remaining, true),
                ganning_jie_fenwei_cardId: ctx.ganning_jie_fenwei_cardId,
                ganning_jie_fenwei_trickName: ctx.ganning_jie_fenwei_trickName,
                ganning_jie_fenwei_candidates: remaining,
                ganning_jie_fenwei_allIndices: ctx.ganning_jie_fenwei_allIndices,
                ganning_jie_fenwei_negated: negated,
                ganning_jie_fenwei_sourceIndex: fenweiSource,
            },
        })
    } else {
        finishFenweiExtraSettle(state, targetGeneral, ctx, negated)
    }
    return
}

/** 奋威的锦囊牌名（上下文里读，缺省为空串） */
function fenweiTrickNameOf(ctx: Record<string, unknown>): string {
    return String(ctx.ganning_jie_fenwei_trickName ?? '')
}

export function confirmCaseXuyouShicai({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const shicaiId = ctx.xuyou_shicai_cardId;
    let shicaiCard: Card | undefined;
    if (shicaiId) {
        const shicaiIdx = state.discard.findIndex((c) => c.id === shicaiId);
        if (shicaiIdx >= 0) {
            shicaiCard = state.discard.splice(shicaiIdx, 1)[0];
        } else {
            // 装备牌结算后已进入装备区，需先从手牌/装备区取出
            const detached = detachCardFromHandOrEquip(state, targetGeneral, shicaiId);
            if (!('error' in detached)) shicaiCard = detached;
        }
    }
    if (shicaiCard) {
        state.deck.unshift(shicaiCard);
        addLog(state, `【${name}】发动【恃才】，将${cardFullName(shicaiCard)}置于牌堆顶`);
    }
    const shicaiDrawn = drawForGeneral(state, targetGeneral, 1);
    targetGeneral.hand.push(...shicaiDrawn);
    addLog(state, `【${name}】【恃才】摸了${shicaiDrawn.length}张牌`);
    return;
}

export function confirmCaseGuotuJigong({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const jgCount = action === 'draw1' ? 1 : action === 'draw3' ? 3 : 2;
    const jgDrawn = drawForGeneral(state, targetGeneral, jgCount);
    targetGeneral.hand.push(...jgDrawn);
    targetGeneral.jigongActive = true;
    targetGeneral.jigongDrawn = jgDrawn.length;
    addLog(state, `【${name}】发动【急攻】，摸${jgDrawn.length}张牌，本回合手牌上限等于本阶段造成的伤害`);
    return;
}

export function confirmCaseLujiZhenglun({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    targetGeneral.orangeMarks = (targetGeneral.orangeMarks ?? 0) + 1;
    const zlMarks = targetGeneral.orangeMarks ?? 0;
    // 「然后将手牌摸至X」：X 为“橘”的数量（含刚获得的这个），手牌已够则不摸
    const zlNeed = Math.max(0, zlMarks - targetGeneral.hand.length);
    if (zlNeed > 0) {
        const zlDrawn = drawForGeneral(state, targetGeneral, zlNeed);
        targetGeneral.hand.push(...zlDrawn);
    }
    addLog(state, `【${name}】发动【整论】，跳过摸牌阶段并获得1个“橘”（共${zlMarks}个），`
        + `手牌摸至${zlMarks}张${zlNeed > 0 ? `（摸${zlNeed}张）` : '（手牌已达到，不摸）'}`);
    notifyDrawPhaseSkipped(state, targetGeneral);
    // 摸牌阶段是被「替换」而不是正常走完：先把 turnPhase 推出去，
    // 否则 beginActionPhase 里那条「怀橘：有橘的角色摸牌阶段多摸一张」会按旧的 DRAW 再发一次
    state.turnPhase = TurnPhase.ACTION;
    beginActionPhase(state, targetGeneral);
    return;
}

export function confirmCaseXiahoushiQiaoshi({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const qsPartner = state.generals[ctx.xiahoushi_qiaoshi_partnerIndex ?? -1];
    const qsFirst = drawForGeneral(state, targetGeneral, 1);
    targetGeneral.hand.push(...qsFirst);
    if (qsPartner?.alive && qsPartner !== targetGeneral) {
        const qsSecond = drawForGeneral(state, qsPartner, 1);
        qsPartner.hand.push(...qsSecond);
    }
    addLog(state, `【${name}】发动【樵拾】，其与【${qsPartner ? getGeneralName(qsPartner) : '对方'}】各摸一张牌`);
    // 然后若其与你手牌数不相等，此技能本轮失效
    if (qsPartner?.alive && qsPartner !== targetGeneral
        && qsPartner.hand.length !== targetGeneral.hand.length) {
        targetGeneral.qiaoshiDisabledRound = state.roundSerial ?? 0
        addLog(state, `【${name}】【樵拾】手牌数不相等，本轮失效`)
    }
    return;
}

export function confirmCaseMasuZhiman({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const zhimanVictimIdx = ctx.masu_zhiman_targetIndex;
    const zhimanVictim = state.generals[zhimanVictimIdx ?? -1];
    if (zhimanVictim?.alive && hasCardInArea(zhimanVictim)) {
        addLog(state, `【${name}】发动【制蛮】，防止伤害并获得其一张牌`);
        state.pendingResponseQueue.unshift({
            type: ResponseType.TRICK_TARGET_CARD_PICK,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                trickType: "steal",
                targetIndex: zhimanVictimIdx,
                label: "制蛮"
            }
        });
    }
    return;
}

export function confirmCaseCaifurenQieting({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const drawn = drawCards(state, 1);
    targetGeneral.hand.push(...drawn);
    addLog(state, `【${name}】发动【窃听】摸 ${drawn.length} 张牌`);
    return;
}

export function confirmCaseJushouJianying({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const drawn = drawCards(state, 1);
    targetGeneral.hand.push(...drawn);
    addLog(state, `【${name}】发动【渐营】摸 ${drawn.length} 张牌`);
    return;
}

export function confirmCaseGuanqiujianHongju({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    startHongju(state, targetGeneral)
    return
}

export function confirmCaseYuejinXiaoguo({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 候选是询问入队那一刻的区域快照，但同一阶段里排在后面的结算可能已经换过牌
    // （结束阶段的各种摸弃、回合开始的拼点等）。这里按当前区域重算候选，
    // 否则 AI 会照着过期候选选牌，引擎再判「找不到该牌」，整条询问被拒。
    const xgAreaPick = ctx.yuejin_xiaoguo_areaPick === true
    const xgBasicOnly = ctx.yuejin_xiaoguo_basicOnly === true
    const xgCandidates = xgAreaPick
        ? [
            ...targetGeneral.hand.map(c => c.id),
            ...Object.values(targetGeneral.equip).filter(Boolean).map(c => c!.id),
        ]
        : targetGeneral.hand
            .filter(c => !xgBasicOnly || c.category === CardCategory.BASIC)
            .map(c => c.id)
    if (xgCandidates.length === 0) {
        // 一张都拿不出来就不能发动（「爵」也不能白花，所以放在扣爵之前）
        addLog(state, `【${name}】没有可弃置的牌，【骁果】无法发动`);
        if (state.turnPhase === TurnPhase.TURN_START) continueFromPrepPhase(state)
        else advanceTurnGuarded(state);
        return;
    }
    if (ctx.xijueCost) {
        if ((targetGeneral.jueMarks ?? 0) <= 0) {
            addLog(state, `【${name}】没有“爵”，无法发动【骁果】`);
            advanceTurnGuarded(state);
            return;
        }
        targetGeneral.jueMarks = (targetGeneral.jueMarks ?? 0) - 1;
        addLog(state, `【${name}】移去1个“爵”（剩${targetGeneral.jueMarks}个），发动【骁果】`);
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            skillId: "yuejin_xiaoguo",
            skillName: "骁果",
            mode: "discard",
            count: 1,
            candidateCardIds: xgCandidates,
            yuejin_xiaoguo_targetIndex: ctx.yuejin_xiaoguo_targetIndex,
            yuejin_xiaoguo_areaPick: ctx.yuejin_xiaoguo_areaPick,
            allowEquip: ctx.yuejin_xiaoguo_areaPick ? true : undefined,
            description: ctx.yuejin_xiaoguo_areaPick ? "选择一张牌弃置" : "选择一张手牌弃置"
        }
    });
    return;
}

export function confirmCaseDiaochanBiyue({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const drawn = drawCards(state, 1);
    targetGeneral.hand.push(...drawn);
    if ((ctx.diaochan_biyue_count as number) === 2 && targetGeneral.alive) {
        const biyueExtra = drawCards(state, 1)
        targetGeneral.hand.push(...biyueExtra)
        addLog(state, `【${name}】【闭月】没有手牌，额外摸 ${biyueExtra.length} 张牌`)
    }
    addLog(state, `【${name}】发动【闭月】摸 ${drawn.length} 张牌`);
    advanceTurnGuarded(state);
    return;
}

export function confirmCaseZhangheSpZhouxuan({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    state.pendingResponseQueue.shift();
    if (action !== 'confirm') {
        continueAfterZhouxuan(state);
        return;
    }
    const zxMax = Math.max(1, ctx.zhanghe_sp_zhouxuan_max ?? 1);
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            skillId: "zhanghe_sp_zhouxuan",
            skillName: "周旋",
            mode: "pile",
            count: zxMax,
            zhanghe_sp_zhouxuan_resume: true,
            candidateCardIds: ctx.candidateCardIds ?? [],
            description: `选择至多 ${zxMax} 张手牌置于武将牌上（“旋”）`
        }
    });
    return;
}

export function confirmCaseZumaoYinbing({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    state.pendingResponseQueue.shift();
    if (action !== 'confirm') {
        enterDiscardPhaseOrSkip(state, targetGeneral);
        return;
    }
    const maxCards = Math.max(1, ctx.zumao_yinbing_max ?? 1);
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            skillId: "zumao_yinbing",
            skillName: "引兵",
            mode: "pile",
            count: maxCards,
            endPhase: true,
            candidateCardIds: ctx.candidateCardIds ?? [],
            description: `选择至多 ${maxCards} 张非基本牌置于武将牌上`
        }
    });
    return;
}

export function confirmCaseMadaiQianxi({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    addLog(state, `【${name}】发动【潜袭】，展示一张手牌`);
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_QIANXI_PICK,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            candidateCardIds: targetGeneral.hand.map((c) => c.id),
        }
    });
    return;
}

export function confirmCaseLidianXunxun({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const top = state.deck.splice(0, Math.min(4, state.deck.length));
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_GUANXING_ARRANGE,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            guanxingCards: top,
            mode: "xunxun",
            skipAction: ctx.skipAction
        }
    });
    addLog(state, `【${name}】发动【恂恂】，观看牌堆顶 ${top.length} 张牌`);
    return;
}

export function confirmCaseLingtongXuanfeng({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const candidates = ctx.lingtong_xuanfeng_candidates ?? [];
    if (candidates.length === 0) {
        if (ctx.lingtong_xuanfeng_discardPhase && state.pendingResponseQueue.length === 0) finishTurn(state);
        return;
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            skillId: "lingtong_xuanfeng",
            skillName: "旋风",
            description: "选择一名其他角色弃置其一张牌",
            candidateIndices: candidates,
            remaining: 2,
            lingtong_xuanfeng_discardPhase: ctx.lingtong_xuanfeng_discardPhase
        }
    });
    return;
}

export function confirmCasePangdeJianchu({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const jcCtx = ctx;
    const jcTargetIdx = jcCtx.pangde_jianchu_targetIndex;
    const jcTarget = state.generals[jcTargetIdx ?? -1];
    if (!jcTarget?.alive) return;
    state.pendingResponseQueue.unshift({
        type: ResponseType.TRICK_TARGET_CARD_PICK,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            skillId: 'pangde_jianchu',
            targetIndex: jcTargetIdx,
            trickType: "dismantle",
            label: "鞬出",
            pangde_jianchu_userIndex: state.generals.indexOf(targetGeneral),
            attackCardId: jcCtx.attackCardId,
            attackCard: jcCtx.attackCard,
        },
    });
    addLog(state, `【${name}】发动【鞬出】，选择弃置【${getGeneralName(jcTarget)}】的一张牌`);
    return;
}

export function confirmCaseCaifurenXianzhou({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const xzCtx = ctx;
    const xzUser = state.generals[xzCtx.caifuren_xianzhou_userIndex ?? -1];
    const x = xzCtx.caifuren_xianzhou_count;
    if (xzUser) {
        recoverHp(state, xzUser, x ?? 0);
        addLog(state, `【${name}】选择令【${getGeneralName(xzUser)}】回复 ${x} 点体力（献州）`);
    }
    return;
}

export function confirmCaseYuejinXiaoguoApply({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const xgCtx = ctx;
    const src = state.generals[xgCtx.yuejin_xiaoguo_apply_sourceIndex ?? -1];
    const tgt = state.generals[xgCtx.yuejin_xiaoguo_targetIndex ?? -1];
    if (tgt?.alive) dealDamage(state, src ?? null, tgt, 1);
    return;
}

export function confirmCaseChengongMingce({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const mingceCtx = ctx;
    const slashTargetIdx = mingceCtx.chengong_mingce_slashTargetIndex;
    const slashTarget = (slashTargetIdx ?? -1) >= 0 ? state.generals[slashTargetIdx ?? -1] : undefined;
    const canSlash = action === "mingce_slash" && !!slashTarget?.alive && !isZhichiImmune(state, slashTarget);
    const mingceOwner = state.generals[mingceCtx.chengong_mingce_fromIndex as number];
    // 明策②（界陈宫）：造成伤害后陈宫与受牌者各摸一张
    const mingceJieOwnerIndex = mingceOwner?.generalId === 'chengong_jie'
        ? (mingceCtx.chengong_mingce_fromIndex as number) : -1;
    if (canSlash && slashTarget && slashTargetIdx !== undefined) {
        addLog(state, `【${name}】选择视为对【${getGeneralName(slashTarget)}】使用一张【杀】（明策）`);
        state.pendingResponseQueue.unshift({
            type: ResponseType.DODGE,
            targetGeneralIndex: slashTargetIdx,
            context: {
                attackerGeneralIndex: state.generals.indexOf(targetGeneral),
                requiredDodges: hasWushuangSkill(targetGeneral) ? 2 : 1,
                dodgesReceived: 0,
                mingceJieOwnerIndex
            }
        });
        return;
    }
    const mingceDrawn = drawCards(state, 1);
    targetGeneral.hand.push(...mingceDrawn);
    if (mingceJieOwnerIndex >= 0 && mingceOwner?.alive) {
        const mingceOwnerDrawn = drawCards(state, 1);
        mingceOwner.hand.push(...mingceOwnerDrawn);
        addLog(state, `【${name}】选择摸牌（明策），【${getGeneralName(mingceOwner)}】与其各摸一张牌`);
        return;
    }
    addLog(state, `【${name}】选择摸 ${mingceDrawn.length} 张牌（明策）`);
    return;
}

export function confirmCaseFuwanMoukui({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    resolveMoukui(state, targetGeneral, ctx, action ?? '');
    return;
}

export function confirmCaseZhenjiLuoshenContinue({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 洛神继续判定
    const interrupted = performSkillJudge(state, targetGeneral, 'luoshen', '洛神', {})
    if (!interrupted) {
        // 判定直接结算（无介入），需要推进回合
        continueFromPrepPhase(state)
    }
    return
}

export function confirmCaseZhugejinMingzhe({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    state.pendingResponseQueue.shift()
    if (action !== 'confirm') return
    const mingzheDrawn = drawCards(state, 1)
    targetGeneral.hand.push(...mingzheDrawn)
    addLog(state, `【${getGeneralName(targetGeneral)}】发动【明哲】，摸${mingzheDrawn.length}张牌`)
    return
}

export function confirmCaseZhugejinHongyuan({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    state.pendingResponseQueue.shift()
    if (action !== 'confirm') {
        finishDrawPhaseAfterXunxun(state, targetGeneral, !!ctx.skipAction)
        return
    }
    const selfIdx = indexOfGeneral(state, targetGeneral)
    // 弘援-竞的受益人没有选择空间：只能是两名队友各摸一张，所以不再单独询问目标。
    // 缺牌多、缺体力多的队友排前面；空手空城的不选（摸牌会亲手拆掉空城）。
    const picks = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && g.faction === targetGeneral.faction
            && !(kongchengBlocksTarget(g)))
        .sort((a, b) => (b.g.maxHp - b.g.hp) - (a.g.maxHp - a.g.hp)
            || a.g.hand.length - b.g.hand.length
            || a.i - b.i)
        .slice(0, 2)
        .map(({ i }) => i)
    const ownDrawn = drawCards(state, 1)
    targetGeneral.hand.push(...ownDrawn)
    for (const idx of picks) {
        const g = state.generals[idx]
        if (!g?.alive) continue
        const d = drawCards(state, 1)
        g.hand.push(...d)
    }
    addLog(state, picks.length > 0
        ? `【${getGeneralName(targetGeneral)}】发动【弘援】，少摸一张牌，${picks.length}名其他角色各摸一张牌`
        : `【${getGeneralName(targetGeneral)}】发动【弘援】，少摸一张牌，摸了${ownDrawn.length}张牌`)
    if (ctx.skipAction) enterDiscardPhaseOrSkip(state, targetGeneral)
    else beginActionPhase(state, targetGeneral)
    return
}

export function confirmCaseZhugejinJieHongyuan({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    state.pendingResponseQueue.shift()
    if (action !== 'confirm') return
    const hyCandidates = (ctx.zhugejin_hongyuan_candidates as number[]) ?? []
    if (hyCandidates.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, targetGeneral),
        context: {
            skillId: 'zhugejin_jie_hongyuan',
            skillName: '弘援',
            description: '选择至多两名其他角色，各交给其一张手牌',
            candidateIndices: hyCandidates,
            multi: true,
        },
    })
    return
}

export function confirmCaseJiangweiZhijiChoice({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 志继：回血或摸牌二选一（不可放弃）
    if (action === 'heal' || action === 'confirm') {
        recoverHp(state, targetGeneral, 1)
        addLog(state, `【${name}】选择回复1点体力（${targetGeneral.hp}/${targetGeneral.maxHp}）`)
    } else {
        const drawn = drawCards(state, 2)
        targetGeneral.hand.push(...drawn)
        addLog(state, `【${name}】选择摸2张牌`)
    }
    continueFromPrepPhase(state)
    return
}

export function confirmCaseXiaoqiaoTianxiang({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const txCtx = ctx
    const isJie = txCtx.skillId === 'xiaoqiao_jie_tianxiang'
    const dmgAmount = (txCtx.damageAmount as number) || 1
    const atkIdx = txCtx.attackerIndex as number
    const atk = (atkIdx ?? -1) >= 0 ? state.generals[atkIdx] : null
    const isHeart = (c: Card) => isHongyanHeart(targetGeneral, c)
    const others = state.generals.filter(g => g.alive && g !== targetGeneral)
    const txCardId = ((data.cardIds as string[] | undefined)?.[0]) ?? data.cardId
    const hurtNormally = () => dealDamage(state, atk, targetGeneral, dmgAmount, txCtx.damageCardId,
        txCtx.xiaoqiao_tianxiang_resumeOpts ?? { skipArmor: true, skipTianxiang: true })

    if (isJie && !txCardId) {
        const pool = [...targetGeneral.hand,
            ...Object.values(targetGeneral.equip).filter((c): c is Card => !!c)]
            .filter(isHeart).map(c => c.id)
        if (pool.length === 0 || others.length === 0) {
            hurtNormally()
            return
        }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                skillId: 'xiaoqiao_jie_tianxiang',
                skillName: '天香',
                description: '弃置一张♥牌（手牌或装备区）',
                count: 1,
                minCount: 1,
                mode: 'discard',
                allowEquip: true,
                candidateCardIds: pool,
                xiaoqiao_tianxiang_damageAmount: dmgAmount,
                xiaoqiao_tianxiang_attackerIndex: atkIdx,
                xiaoqiao_tianxiang_damageCardId: txCtx.damageCardId,
                xiaoqiao_tianxiang_resumeOpts: txCtx.xiaoqiao_tianxiang_resumeOpts,
            },
        })
        return
    }

    const txCard = isJie
        ? (txCardId ? findCardInHandOrEquip(targetGeneral, txCardId) : undefined)
        : (txCardId ? targetGeneral.hand.find(c => c.id === txCardId) : undefined)
    if (!txCard || !isHeart(txCard) || others.length === 0) {
        hurtNormally()
        return
    }
    let discarded: Card
    if (isJie) {
        const removed = removeCardFromHandOrEquip(state, targetGeneral, txCard.id)
        if ('error' in removed) {
            hurtNormally()
            return
        }
        discarded = removed
    } else {
        discarded = targetGeneral.hand.splice(targetGeneral.hand.indexOf(txCard), 1)[0]
        state.discard.push(discarded)
    }
    pushTianxiangChoose(state, targetGeneral, dmgAmount, atkIdx, txCtx.damageCardId, discarded.id,
        ((data.targetIndices as number[] | undefined) ?? [])[0], name)
    return
}

export function confirmCaseFazhengJieXuanhuo({
    state, targetGeneral, ctx, action,
}: ConfirmCaseArgs): { error: string } | void {
    const selfIdx = state.generals.indexOf(targetGeneral)
    const skipAction = ctx.skipAction === true
    if (action !== 'confirm') {
        resumeAfterJieXuanhuo(state, selfIdx, skipAction)
        return
    }
    const others = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx)
        .map(({ i }) => i)
    if (others.length < 2 || targetGeneral.hand.length < 2) {
        resumeAfterJieXuanhuo(state, selfIdx, skipAction)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'fazheng_jie_xuanhuo', skillName: '眩惑',
            description: '选择一名其他角色，将两张手牌交给其',
            candidateIndices: others,
            fazheng_jie_xuanhuo_stage: 'give',
            fazheng_jie_xuanhuo_skipAction: skipAction,
        },
    })
}

export function confirmCaseXiahouyuanShensu1({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 神速一：跳过判定+摸牌，让玩家选杀目标
    addLog(state, `【${name}】发动【神速一】，跳过判定和摸牌阶段`)
    continueTurnFromJudge(state, true, true, false)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_SHENSU_TARGET,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: { xiahouyuan_shensu_phase: 1 },
    })
    return
}

export function confirmCaseXiahouyuanShensu2({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 神速二：先选弃装备牌（已装备或手牌中的），再选杀目标
    const equipSlots = [EquipSlot.WEAPON, EquipSlot.ARMOR, EquipSlot.PLUS_HORSE, EquipSlot.MINUS_HORSE, EquipSlot.TREASURE] as const
    const validSlots = equipSlots.filter(s => targetGeneral.equip[s] != null)
    const handEquips = targetGeneral.hand.filter(c => c.category === CardCategory.EQUIPMENT)
    if (validSlots.length === 0 && handEquips.length === 0) {
        // 询问时还有装备，响应时已被拆掉/换走（如【过河拆桥】响应链里弃光了）。
        // 此时 pending 已由 handleSkillActivateConfirm 出队，不能再返回 error：
        // 调用方补发的 decline 会撞「当前没有待响应的事件」，进而被强制跳过，
        // 出牌阶段就再没人续接了。按放弃处理即可，与界面点「取消」等价。
        addLog(state, `【${name}】【神速二】：没有装备牌可弃，发动取消`)
        return
    }
    addLog(state, `【${name}】发动【神速二】，选择弃一张装备牌`)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_SHENSU_EQUIP,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {},
    })
    return
}

export function confirmCaseEquipGreenDragon({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 青龙偃月刀追杀：玩家选择一张杀牌
    const gdCtx = ctx
    const killTargetIdx = gdCtx.targetIndex as number
    const killTarget = state.generals[killTargetIdx]
    if (!killTarget?.alive) return { error: '目标不存在' }

    // 使用玩家选择的杀牌
    if (!data.cardId) return { error: '请选择一张杀牌' }
    const killIdx = targetGeneral.hand.findIndex(c => c.id === data.cardId)
    if (killIdx < 0) return { error: '手牌中找不到此牌' }
    const killCard = targetGeneral.hand[killIdx]
    if (!isCardUsableAsAttack(targetGeneral, killCard) && !wanshaSpAllowsSlash(state, targetGeneral, killCard)) return { error: '此牌不能当杀使用' }
    targetGeneral.hand.splice(killIdx, 1)
    state.discard.push(killCard)

    addLog(state, `【${name}】发动【青龙偃月刀】对【${getGeneralName(killTarget)}】追杀`)
    state.pendingResponseQueue.unshift({
        type: ResponseType.DODGE,
        targetGeneralIndex: killTargetIdx,
        context: {
            attackerGeneralIndex: state.generals.indexOf(targetGeneral),
            attackCard: killCard,
            requiredDodges: 1,
            dodgesReceived: 0,
        },
    })
    return
}

export function confirmCaseEquipIceSword({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 寒冰剑：弃目标2张牌，不造成伤害 → 推交互选牌
    const isCtx = ctx
    const iceTarget = state.generals[isCtx.targetIndex as number]
    if (!iceTarget) return { error: '目标不存在' }

    state.pendingResponseQueue.unshift({
        type: ResponseType.EQUIP_ICE_SWORD_PICK,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            iceTargetIndex: isCtx.targetIndex as number,
            remainingPicks: 2,
        },
    })
    addLog(state, `【${name}】发动【寒冰剑】，请选择弃【${getGeneralName(iceTarget)}】的牌`)
    noteSlashTargetResolved(state, isCtx.attackCard)
    return
}

export function confirmCaseEquipStoneAxe({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 贯石斧：弃2张牌（手牌或装备，不含贯石斧自身），使杀仍然命中
    const saCtx = ctx
    const saTarget = state.generals[saCtx.targetIndex as number]
    if (!saTarget?.alive) return { error: '目标不存在' }

    const cardIds = data.cardIds as string[] | undefined
    if (!cardIds || cardIds.length !== 2) return { error: '请选择2张牌弃置' }

    // 不能弃贯石斧自身
    const axeId = targetGeneral.equip.weapon?.id
    if (cardIds.includes(axeId!)) return { error: '不能弃置正在使用的贯石斧' }

    // 验证牌存在
    for (const cid of cardIds) {
        const card = findCardInHandOrEquip(targetGeneral, cid)
        if (!card) return { error: '找不到选择的牌' }
    }
    // 逐张弃牌
    for (const cid of cardIds) {
        removeCardFromHandOrEquip(state, targetGeneral, cid)
    }

    const axeDiscarded = cardIds.map(cid => state.discard.find(c => c.id === cid)).filter(Boolean) as Card[]
    addLog(state, `【${name}】发动【贯石斧】弃${axeDiscarded.map(c => cardFullName(c)).join('、')}，【杀】仍然命中`)

    // 造成伤害
    const killDamage = calcKillDamage(state, targetGeneral, saTarget)
    dealDamage(state, targetGeneral, saTarget, killDamage, saCtx.attackCard?.id, slashDamageOpts(targetGeneral, saCtx.attackCard, state.weaponEnhance === true))
    noteSlashTargetResolved(state, saCtx.attackCard)
    return
}

export function confirmCaseEquipDoubleSwords({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 雌雄双股剑：令目标选择弃1牌或让攻击者摸1牌
    const dsCtx = ctx
    const dsTargetIdx = dsCtx.targetIndex as number
    const dsTarget = state.generals[dsTargetIdx]
    if (!dsTarget?.alive) return { error: '目标不存在' }

    state.pendingResponseQueue.unshift({
        type: ResponseType.EQUIP_DOUBLE_SWORDS_CHOICE,
        targetGeneralIndex: dsTargetIdx,
        context: {
            attackerGeneralIndex: state.generals.indexOf(targetGeneral),
        },
    })
    addLog(state, `【${name}】发动【雌雄双股剑】`)
    return
}

export function confirmCaseEquipZhuqueChain({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 朱雀羽扇（加强）：令目标横置
    const zqTarget = state.generals[ctx.zhuqueTargetIndex as number]
    if (zqTarget?.alive && !zqTarget.chained) {
        chainGeneral(state, zqTarget, '朱雀羽扇')
    }
    return
}

export function confirmCaseEquipKylinBow({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 麒麟弓：两匹马 / 加强版任意装备：推选择
    const kbCtx = ctx
    const kbTargetIdx = kbCtx.targetIndex as number
    const kbTarget = state.generals[kbTargetIdx]
    if (!kbTarget?.alive) {
        // 目标已死，直接造伤：询问里的 killDamage 只是预览，这里按当前局面重算
        const killDamage = calcKillDamage(state, targetGeneral, kbTarget, kbCtx.attackCard)
        dealDamage(state, targetGeneral, kbTarget, killDamage, kbCtx.attackCard?.id, slashDamageOpts(targetGeneral, kbCtx.attackCard, state.weaponEnhance === true))
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.EQUIP_KYLIN_BOW_CHOICE,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            targetIndex: kbTargetIdx,
            attackCard: kbCtx.attackCard,
            anyEquip: kbCtx.anyEquip === true,
            equipSlots: kbCtx.equipSlots,
        },
    })
    return
}

export function confirmCaseEquipKylinBowAuto({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 麒麟弓（只有一匹马）：自动弃那匹马
    const kaCtx = ctx
    const kaTargetIdx = kaCtx.targetIndex as number
    const kaTarget = state.generals[kaTargetIdx]
    if (!kaTarget?.alive) {
        // 目标已经离场：没有马可弃，也不能再对他结算伤害
        return
    }
    const equip_kylin_bow_auto_horseType = kaCtx.equip_kylin_bow_auto_horseType as 'plus' | 'minus'
    const slot = equip_kylin_bow_auto_horseType === 'plus' ? 'plus_horse' : 'minus_horse'
    const horseCard = kaTarget.equip[slot as keyof typeof kaTarget.equip]
    if (horseCard) {
        clearEquipSlot(state, kaTarget, slot as keyof typeof kaTarget.equip)
        state.discard.push(horseCard)
        triggerXiaoji(state, kaTarget)
        addLog(state, `【${name}】发动【麒麟弓】弃了【${getGeneralName(kaTarget)}】的坐骑`)
    }
    // 询问里的 killDamage 只是预览：伤害在弃马后按当前局面重算，保证只消耗一次加成
    const killDamage = calcKillDamage(state, targetGeneral, kaTarget, kaCtx.attackCard)
    dealDamage(state, targetGeneral, kaTarget, killDamage, kaCtx.attackCard?.id, slashDamageOpts(targetGeneral, kaCtx.attackCard, state.weaponEnhance === true))
    noteSlashTargetResolved(state, kaCtx.attackCard)
    return
}

export function confirmCaseKuailiangJiandjiang({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    // 候选必须是 state.generals 的真下标：先 filter 会把阵亡角色挤掉，候选整体偏移，
    // AI 传来的 targetIndex 会被 resolveJiandjiangTarget 判为非法并无限重试
    const jjAlive = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive)
    if (jjAlive.length === 0) return
    const jjMinHand = Math.min(...jjAlive.map(({ g }) => g.hand.length))
    const jjCandidates = jjAlive
        .filter(({ g }) => g.hand.length === jjMinHand)
        .map(({ i }) => i)
    // 并列最少时由蒯良蒯越自己选，只有唯一候选才直接给牌
    if (jjCandidates.length > 1) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                skillId: 'kuailiang_jiandjiang_target', skillName: '荐降',
                description: '选择手牌数并列最少的一名角色，令其摸一张牌',
                candidateIndices: jjCandidates,
            },
        })
        addLog(state, `【${name}】发动【荐降】，选择并列手牌最少的角色`)
        return
    }
    const poorest = state.generals[jjCandidates[0]]
    if (poorest) {
        const drawn = drawCards(state, 1)
        poorest.hand.push(...drawn)
        addLog(state, `【${name}】发动【荐降】，【${getGeneralName(poorest)}】摸${drawn.length}张牌`)
    }
    return
}

export function confirmCaseXuezongJiexun({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const jxDirect = Array.isArray(data.targetIndices) && data.targetIndices.length > 0
        ? data.targetIndices
        : typeof data.targetIndex === "number" ? [data.targetIndex] : [];
    let jxTarget: GeneralInstance | undefined;
    if (jxDirect.length > 0) {
        const jxChosen = state.generals[jxDirect[0]];
        if (!jxChosen) return { error: "目标不存在" };
        if (jxChosen === targetGeneral) return { error: "不能选择自己" };
        if (!jxChosen.alive) return { error: "目标已阵亡" };
        jxTarget = jxChosen;
    } else {
        // AI / 旧界面未传目标：首次给己方、之后给敌方，取区域里牌最多者
        const jxCardCount = (g: GeneralInstance) => g.hand.length + Object.values(g.equip).filter(Boolean).length
        const jxUses = targetGeneral.jiexunUses ?? 0
        const jxPool = state.generals.filter(g => g.alive && g !== targetGeneral
            && (jxUses === 0 ? g.faction === targetGeneral.faction : g.faction !== targetGeneral.faction))
        const jxFallback = jxPool.length > 0 ? jxPool : state.generals.filter(g => g.alive && g !== targetGeneral)
        jxTarget = [...jxFallback].sort((a, b) => jxCardCount(b) - jxCardCount(a))[0]
    }
    if (!jxTarget) return { error: "没有可以选择的角色" };
    const diamondCount = state.generals.reduce((sum, g) => {
        const cards = [...g.hand, ...Object.values(g.equip).filter((c): c is Card => !!c), ...g.judgeZone]
        return sum + cards.filter((c) => c.suit === CardSuit.DIAMOND).length
    }, 0)
    const uses = targetGeneral.jiexunUses ?? 0
    if (diamondCount > 0) {
        const drawn = drawCards(state, diamondCount)
        jxTarget.hand.push(...drawn)
        const discarded = [...jxTarget.hand]
            .sort((a, b) => cardKeepValue(a) - cardKeepValue(b))
            .slice(0, Math.max(0, uses))
        for (const card of discarded) {
            const idx = jxTarget.hand.findIndex((c) => c.id === card.id)
            if (idx >= 0) {
                jxTarget.hand.splice(idx, 1)
                state.discard.push(card)
            }
        }
        targetGeneral.jiexunUses = uses + 1
        addLog(state, `【${name}】发动【诫训】，令【${getGeneralName(jxTarget)}】摸 ${drawn.length} 张牌并弃置 ${discarded.length} 张牌`)
        if (discarded.length > 0 && jxTarget.hand.length === 0) {
            targetGeneral.lostSkills = [...(targetGeneral.lostSkills ?? []), 'xuezong_jiexun']
            targetGeneral.funanUpgraded = true
            addLog(state, `【${name}】的【诫训】弃光了【${getGeneralName(jxTarget)}】的牌，失去【诫训】并强化【复难】`)
        }
    }
    advanceTurnGuarded(state)
    return
}

export function confirmCaseZhoufeiLiangyinOut({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const pickedIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const helper = state.generals[pickedIdx ?? -1]
    if (helper?.alive) {
        const drawn = drawCards(state, 1)
        helper.hand.push(...drawn)
        addLog(state, `【${name}】发动【良姻】，【${getGeneralName(helper)}】摸${drawn.length}张牌`)
    }
    targetGeneral.skillsUsedThisTurn.push('zhoufei_liangyin_out')
    return
}

export function confirmCaseZhoufeiLiangyinIn({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const pickedIdx = (data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)
    const victim = state.generals[pickedIdx ?? (ctx.zhoufei_liangyin_victimIndex as number)]
    const vCard = victim ? discardRandomHandCardOf(state, targetGeneral, victim) : undefined
    if (vCard) addLog(state, `【${name}】发动【良姻】，【${getGeneralName(victim)}】弃置${cardFullName(vCard)}`)
    targetGeneral.skillsUsedThisTurn.push('zhoufei_liangyin_in')
    return
}

export function confirmCaseXiahoudunQingjian({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const cid = ctx.xiahoudun_qingjian_cardId as string
    const idx = ctx.xiahoudun_qingjian_targetIndex as number
    const giftIdx = targetGeneral.hand.findIndex(c => c.id === cid)
    const recipient = state.generals[idx]
    if (giftIdx >= 0 && recipient?.alive) {
        const [gift] = targetGeneral.hand.splice(giftIdx, 1)
        recipient.hand.push(gift)
        const turnGeneral = state.generals[state.activeGeneralIndex]
        if (turnGeneral) turnGeneral.handLimitDelta = (turnGeneral.handLimitDelta ?? 0) + 1
        addLog(state, `【${name}】发动【清俭】，将${cardFullName(gift)}交给【${getGeneralName(recipient)}】`)
    }
    targetGeneral.skillsUsedThisTurn.push('xiahoudun_qingjian')
    return
}

export function confirmCaseGuohuaiJingce({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const jcCount = Math.max(0, (ctx.guohuai_jingce_count as number) ?? 0)
    if (jcCount > 0) {
        const jcDrawn = drawForGeneral(state, targetGeneral, jcCount)
        targetGeneral.hand.push(...jcDrawn)
        addLog(state, `【${name}】发动【精策】，摸了${jcDrawn.length}张牌`)
    }
    const jcActive = getActiveGeneral(state)
    if (jcActive) enterDiscardPhaseOrSkip(state, jcActive)
    return
}

export function confirmCaseZhuhuanFenliDraw({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    targetGeneral.fenliSkips = (targetGeneral.fenliSkips ?? 0) + 1
    addLog(state, `【${name}】发动【奋励】，跳过摸牌阶段`)
    finishJudgePhaseAndContinue(state, targetGeneral,
        !!ctx.zhuhuan_fenli_skipAction, true)
    return
}

export function confirmCaseZhuhuanFenliAction({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    targetGeneral.fenliSkips = (targetGeneral.fenliSkips ?? 0) + 1
    addLog(state, `【${name}】发动【奋励】，跳过出牌阶段`)
    enterDiscardPhaseOrSkip(state, targetGeneral)
    return
}

export function confirmCaseZhuhuanFenliDiscard({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    targetGeneral.fenliSkips = (targetGeneral.fenliSkips ?? 0) + 1
    addLog(state, `【${name}】发动【奋励】，跳过弃牌阶段`)
    finishTurn(state)
    return
}

export function confirmCaseZhugezhanZuilun({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const zlMetCount = ((ctx.zhugezhan_zuilun_met as string[]) ?? []).length
    if (zlMetCount === 0) {
        // 均不满足：你与一名其他角色各失去1点体力
        const zlOthers = state.generals
            .map((g, idx) => ({ g, idx }))
            .filter(({ g, idx }) => g.alive && idx !== state.generals.indexOf(targetGeneral))
            .map(({ idx }) => idx)
        if (zlOthers.length === 0) {
            loseHp(state, targetGeneral, 1)
            advanceTurnGuarded(state)
            return
        }
        addLog(state, `【${name}】【罪论】：均不满足，与一名其他角色各失去1点体力`)
        askChooseTarget(state, targetGeneral, 'zhugezhan_zuilun_hp', '罪论',
            '选择一名其他角色：你与其各失去1点体力', zlOthers,
            { endPhaseSkill: true })
        return
    }
    const zlCards = drawCards(state, 3)
    if (zlCards.length === 0) {
        advanceTurnGuarded(state)
        return
    }
    const zlGain = Math.min(zlMetCount, zlCards.length)
    addLog(state, `【${name}】发动【罪论】，观看牌堆顶${zlCards.length}张牌，可获得其中${zlGain}张`)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_GUANXING_ARRANGE,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            skillId: 'zhugezhan_zuilun',
            guanxingCards: zlCards,
            mode: 'zuilun',
            zhugezhan_zuilun_gainCount: zlGain,
            guanxingTopLabel: `获得（${zlGain}张）`,
            guanxingBottomLabel: '以任意顺序放回牌堆顶',
        },
    })
    return
}

export function confirmCaseZhangxiuCongjian({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const cjCandidates = ((ctx.zhangxiu_congjian_candidates as number[]) ?? [])
        .filter(i => state.generals[i]?.alive)
    if (cjCandidates.length === 0 || targetGeneral.hand.length === 0) return
    askChooseTarget(state, targetGeneral, 'zhangxiu_congjian', '从谏',
        '选择一名其他目标角色，交给其一张牌', cjCandidates)
    return
}

export function confirmCaseCaochongChengxiang({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    return resolveSkillOption(state, targetGeneral, pending, 'confirm')
}

export function confirmCaseCaoruiHuituo({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    state.pendingResponseQueue.shift()
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            skillId: 'caorui_huituo',
            skillName: '恢拓',
            description: '令一名角色判定：红色其回复1点体力；黑色其摸X张牌',
            candidateIndices: state.generals
                .map((g, idx) => ({ g, idx }))
                .filter(({ g }) => g.alive)
                .map(({ idx }) => idx),
            caorui_huituo_amount: ctx.caorui_huituo_amount,
        },
    })
    return
}

export function confirmCaseZhonghuiQuanji({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const qjDrawn = drawForGeneral(state, targetGeneral, 1)
    targetGeneral.hand.push(...qjDrawn)
    addLog(state, `【${name}】发动【权计】，摸了${qjDrawn.length}张牌`)
    const qjPayer = getActiveGeneral(state)
    if (qjPayer && qjPayer.alive && qjPayer.hand.length > 0) {
        askPickCard(state, qjPayer, 'zhonghui_quanji', '权计',
            `将一张手牌置于【${name}】的武将牌上，称为“权”`, {
            count: 1,
            mode: 'discard',
            extra: { zhonghui_quanji_ownerIndex: state.generals.indexOf(targetGeneral) },
        })
    } else if (qjPayer) {
        addLog(state, `【权计】：【${getGeneralName(qjPayer)}】没有手牌，无法放置“权”`)
    }
    return
}

export function confirmCaseZhangchunhuaShangshi({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const ssNeed = (ctx.zhangchunhua_shangshi_target as number) ?? 0
    const ssDrawn = drawToHandSize(state, targetGeneral, ssNeed)
    addLog(state, `【${name}】发动【伤逝】，摸了${ssDrawn}张牌`)
    if (ctx.zhangchunhua_shangshi_discardPhase) finishDiscardPhaseTail(state)
    return
}

export function confirmCaseZhangsongQiangshi({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const qsCandidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== state.generals.indexOf(targetGeneral)
            && g.hand.length > 0)
        .map(({ idx }) => idx)
    if (qsCandidates.length === 0) {
        addLog(state, `【${name}】【强识】：没有可观看手牌的其他角色`)
        return
    }
    const qsPicked = ((data.targetIndices as number[] | undefined) ?? [])[0]
    if (qsPicked !== undefined && qsCandidates.includes(qsPicked)) {
        resolveQiangshiView(state, targetGeneral, qsPicked)
        return
    }
    askChooseTarget(state, targetGeneral, 'zhangsong_qiangshi', '强识',
        '观看一名其他角色的手牌并展示其中一张牌', qsCandidates)
    return
}

export function confirmCaseFuhuanghouZhuikong({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const ckOpp = state.generals[ctx.fuhuanghou_zhuikong_opponentIndex as number]
    if (!ckOpp?.alive) return
    if (!pindianStart(state, targetGeneral, ckOpp, 'fuhuanghou_zhuikong', '惴恐')) {
        addLog(state, `【${name}】【惴恐】：拼点双方须均有手牌，发动取消`)
    }
    return
}

export function confirmCaseCaochongRenxin({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const rxTargetIdx = Number(ctx.caochong_renxin_targetIndex ?? ctx.caochong_shu_renxin_targetIndex ?? -1)
    const rxTarget = state.generals[rxTargetIdx]
    if (!rxTarget || !rxTarget.alive) return
    const rxEquips: Card[] = [
        ...Object.values(targetGeneral.equip).filter((c): c is Card => !!c),
        ...targetGeneral.hand.filter(c => c.category === CardCategory.EQUIPMENT),
    ]
    if (rxEquips.length === 0) {
        addLog(state, `【${name}】【仁心】：没有装备牌可弃置`)
        return
    }
    flipGeneral(state, targetGeneral, '仁心')
    const rxSkillId = String(ctx.skillId ?? 'caochong_renxin')
    askPickCard(state, targetGeneral, rxSkillId, '仁心', '弃置一张装备牌', {
        count: 1,
        mode: 'discard',
        candidateCardIds: rxEquips.map(c => c.id),
        extra: rxSkillId === 'caochong_shu_renxin'
            ? { caochong_shu_renxin_targetIndex: rxTargetIdx }
            : { caochong_renxin_targetIndex: rxTargetIdx },
    })
    // 先让曹冲选牌，再进入求桃询问
    const rxPick = state.pendingResponseQueue.pop()
    if (rxPick) state.pendingResponseQueue.unshift(rxPick)
    return
}

export function confirmCaseQinlangSpJinjin({
    state, targetGeneral, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const owner = targetGeneral
    if (owner.jinjinUsesTurn !== state.turnSerial) {
        owner.jinjinUsesTurn = state.turnSerial
        owner.jinjinUses = 0
    }
    if ((owner.jinjinUses ?? 0) >= 2) return
    owner.jinjinUses = (owner.jinjinUses ?? 0) + 1
    const limit = getHandLimit(owner, state.generals)
    const x = Math.max(1, Number(ctx.qinlang_sp_jinjin_handLimitGap ?? Math.max(1, Math.abs(limit - owner.hp))))
    owner.handLimitDelta = (owner.handLimitDelta ?? 0) + (owner.hp - limit)
    const srcIdx = (ctx.qinlang_sp_jinjin_sourceIndex as number) ?? -1
    const src = srcIdx >= 0 ? state.generals[srcIdx] : undefined
    if (!src?.alive || (src.hand.length === 0 && !Object.values(src.equip).some((c) => !!c))) {
        const drawn = drawForGeneral(state, owner, x)
        owner.hand.push(...drawn)
        addLog(state, `【${name}】【矜谨】手牌上限调整为${owner.hp}（${limit}→${owner.hp}），没有牌可弃，摸${drawn.length}张牌`)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: srcIdx,
        context: {
            skillId: 'qinlang_sp_jinjin_pick',
            skillName: '矜谨',
            description: `弃置至多${x}张牌（放弃视为0张）`,
            count: x,
            minCount: 1,
            mode: 'discard',
            allowEquip: true,
            jinjinPickOwnerIndex: indexOfGeneral(state, owner),
            qinlang_sp_jinjin_handLimitGap: x,
        },
    })
    addLog(state, `【${name}】【矜谨】手牌上限调整为${owner.hp}（${limit}→${owner.hp}），请【${getGeneralName(src)}】选择弃置至多${x}张牌`)
}

export function confirmCaseZhaoyunZhaduo({
    state, targetGeneral, name,
}: ConfirmCaseArgs): { error: string } | void {
    const zdCandidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && g !== targetGeneral && hasCardInArea(g))
        .map(({ idx }) => idx)
    if (zdCandidates.length < 2) {
        addLog(state, `【${name}】【诈夺】：可以获牌的其他角色不足两名，发动取消`)
        advanceTurnGuarded(state)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            skillId: 'zhaoyun_zhaduo',
            skillName: '诈夺',
            description: '选择两名其他角色，各获得其一张牌',
            candidateIndices: zdCandidates,
            multi: true,
            maxPicks: 2,
        },
    })
    return
}

export function confirmCaseLiufengXiansi({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const xsCandidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== state.generals.indexOf(targetGeneral)
            && hasCardInArea(g))
        .map(({ idx }) => idx)
    if (xsCandidates.length === 0) {
        addLog(state, `【${name}】【陷嗣】：没有可获得牌的其他角色`)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: state.generals.indexOf(targetGeneral),
        context: {
            skillId: 'liufeng_xiansi',
            skillName: '陷嗣',
            description: '将至多两名角色的各一张牌置于你的武将牌上，称为“逆”',
            candidateIndices: xsCandidates,
            multi: true,
            maxPicks: 2,
        },
    })
    return
}

export function confirmCaseZhangheQiaobian({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    if (targetGeneral.hand.length === 0) return
    askPickCard(state, targetGeneral, 'zhanghe_qiaobian', '巧变',
        `弃置一张手牌，跳过${qiaobianPhaseLabel(ctx.zhanghe_qiaobian_phase as string)}阶段`, {
        count: 1,
        mode: 'discard',
        extra: {
            zhanghe_qiaobian_phase: ctx.zhanghe_qiaobian_phase,
            zhanghe_qiaobian_draw_skipAction: ctx.zhanghe_qiaobian_draw_skipAction,
        },
    })
    return
}

export function confirmCaseLiufengXiansiUse({
    state, targetGeneral, pending, data, ctx, action, name,
}: ConfirmCaseArgs): { error: string } | void {
    const lfOwner = state.generals[ctx.liufeng_xiansi_ownerIndex as number]
    if (!lfOwner?.alive || pileCount(lfOwner) < 2) {
        continueFromPrepPhase(state)
        return
    }
    const lfRemoved = lfOwner.generalPile!.splice(0, 2)
    state.discard.push(...lfRemoved)
    addLog(state, `【${name}】移去【${getGeneralName(lfOwner)}】的两张“逆”（剩余${pileCount(lfOwner)}），视为对其使用一张【杀】`)
    // 先推进准备阶段（此时队列为空则进入判定阶段），再压入【杀】的响应
    continueFromPrepPhase(state)
    useVirtualSlash(state, targetGeneral, state.generals.indexOf(lfOwner), { noRange: true, noLimit: true, label: '（陷嗣）' })
    return
}

export function confirmCaseFuhuanghouSpMituPindian(args: {
    state: GameState; targetGeneral: GeneralInstance; pending: PendingResponse
    data: IntentRespond; ctx: PendingContext; action?: string; name: string
}): { error: string } | void {
    const { state, targetGeneral, ctx } = args
    const owner = state.generals[(ctx.fuhuanghou_sp_mitu_ask_ownerIndex as number) ?? -1]
    const opp = state.generals[(ctx.fuhuanghou_sp_mitu_opponentIndex as number) ?? -1]
    if (!owner) return
    owner.mituCursor = (owner.mituCursor ?? 0) + 1
    if (!opp?.alive || !targetGeneral.alive
        || targetGeneral.hand.length === 0 || opp.hand.length === 0) {
        owner.mituSkips = (owner.mituSkips ?? 0) + 1
        resumeMituPindian(state)
        return
    }
    autoPindian(state, targetGeneral, opp, 'fuhuanghou_sp_mitu', '密图')
}

export function confirmCaseFuhuanghouSpQianliu(args: {
    state: GameState; targetGeneral: GeneralInstance; pending: PendingResponse
    data: IntentRespond; ctx: PendingContext; action?: string; name: string
}): { error: string } | void {
    const { state, targetGeneral, name } = args
    if (!ensureDeck(state) || state.deck.length === 0) {
        addLog(state, `【${name}】【潜流】牌堆没有牌，取消发动`)
        return
    }
    const count = Math.min(4, state.deck.length)
    const cards = state.deck.splice(state.deck.length - count, count)
    addLog(state, `【${name}】发动【潜流】，观看牌堆底${count}张：${cards.map(c => cardFullName(c)).join('、')}`)
    const suits = new Set(cards.map(c => c.suit))
    if (suits.size === cards.length) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: indexOfGeneral(state, targetGeneral),
            context: {
                skillId: 'fuhuanghou_sp_qianliu_gain', skillName: '潜流',
                description: `这${count}张牌花色各不相同，可展示并获得之`,
                fuhuanghou_sp_qianliu_gain_cards: cards,
            },
        })
        return
    }
    pushQianliuArrange(state, targetGeneral, cards)
}

export function confirmCaseFuhuanghouSpQianliuGain(args: {
    state: GameState; targetGeneral: GeneralInstance; pending: PendingResponse
    data: IntentRespond; ctx: PendingContext; action?: string; name: string
}): { error: string } | void {
    const { state, targetGeneral, ctx, name } = args
    const cards = (ctx.fuhuanghou_sp_qianliu_gain_cards as Card[] | undefined) ?? []
    if (cards.length === 0 || !targetGeneral.alive) return
    targetGeneral.hand.push(...cards)
    addLog(state, `【${name}】【潜流】展示并获得${cards.length}张牌：${cards.map(c => cardFullName(c)).join('、')}`)
}



