import { enterDiscardPile } from './card-loss-hooks'
/**
 * 确认/拒绝、延时锦囊结算与求桃响应处理器
 *
 * 仍留在主干的私有函数与 turn-manager 入口由 initRespondConfirm(deps) 注入。
 */
import { cardDisplayName, cardFullName } from '../card-utils'
import { xiahuiLocksCard, jileiLocksCard } from './legal-gates'
import { noteDeckDraws } from '../combat-stats'
import { drawCards } from '../deck'
import { addLog, getActiveGeneral, getAttackRange, getHandLimit } from '../game-state'
import { getGeneralName } from '../generals'
import { DeferredTrickEffect, pushNegateCheck } from '../negate'
import { PendingContext, pendingCtx } from '../pending-context'
import { noteDecline } from '../public-events'
import { randomInt } from '../rng'
import { applyIronChainHooks } from '../rule-hooks'
import { isSkillSuppressedByWansha } from '../skill-state'
import { anranCardBlocked, checkTuntian, clearCentralMark, clearEquipSlot, clearZhenyuOnHandBasic, findCardAnywhere, findCardInHandOrEquip, getCentralCards, gezhiBlocksCategory, hasCardInArea, hasSkill, indexOfGeneral, luansuoBlocksHandDiscard, markCentralCard, markZhenyuUsed, pickZhenyuChainTarget, recoverHp, renjieMarksOf, spendRenjie, triggerLianying, triggerXiaoji, tryResetChain, virtualCardRegistry, zhenyuBlockedReason , hasWushuangSkill } from './base'
import { shushangCandidates } from './rogue-skills'
import { runDyingDeathInterceptHooks } from './dying-hooks'
import { chainGeneral, checkMingzhe, dealDamage, drawForGeneral, handleDeath, loseHp, maybeZongxuan, removeCardFromHandOrEquip, triggerDamagePassiveSkills, triggerJuejing, triggerNishou } from './damage'
import { drawAfterLoss } from './shangshi-timing'
import { triggerQingjian } from './xiahoudun-skills'
import { handleDodgeSucceeded } from './dodge-response'
import { pushPindianInitiatorPick } from './pindian'
import { maybeHuatuoJiePuji } from './huatuo-jie-skills'
import { respondXuanbeiPick } from './respond-simple'
import { resolveLonghunPairCards } from './longhun-utils'
import { consumeZhaoyunMouLongdan, zhaoyunMouLongdanCan } from './zhaoyun-mou-skills'
import { executeDeferredMantian } from './dongzhao-skills'
import { restoreOriginalCard } from './responses/shared'
import { startYiyiSequence } from './ex-tricks'
import { noteRecoverUseTracked } from './card-use-tracker'
import { startDouzhenDuel } from './liyixiejing-skills'
import { askCaofangJingjuResponsePick } from './caofang-jingju-response'
import { continueKaijiAfterDiscard } from './wang-yang-zu-skills'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { danlaoInvalid, maybeDanlaoDeferredTrick } from './yangxiu-yanbaihu-skills'
import { BasicCardName, IntentRespond, Card, CardCategory, CardSuit, GameState, GeneralInstance, PendingResponse, ResponseType, TrickCardName, TurnPhase } from 'sgsoffline-shared'

export interface InitRespondConfirmDeps {
    ZHENLIE_TRICK_NAMES: typeof import('./skill-core').ZHENLIE_TRICK_NAMES
    advanceTurnGuarded: typeof import('./skill-core').advanceTurnGuarded
    applyXuanzhuResponse: typeof import('./respond-tail').applyXuanzhuResponse
    beginActionPhase: typeof import('../turn-action-phase').beginActionPhase
    blockedByQianxi: typeof import('./respond-tail').blockedByQianxi
    calcKillDamage: typeof import('./respond-tail').calcKillDamage
    confirmCaseYangzhongJueTuKeep: typeof import('./respond').confirmCaseYangzhongJueTuKeep
    continueFromPrepPhase: typeof import('../turn-manager').continueFromPrepPhase
    continueTurnFromJudge: typeof import('../turn-manager').continueTurnFromJudge
    /** 营图交出牌后的续接：用类型位置引用，避免为一行签名引入运行期环 */
    continueYingtuGive: typeof import('./chengui-skills').continueYingtuGive
    drawTwoCount: typeof import('./skill-core').drawTwoCount
    enterDiscardPhaseOrSkip: typeof import('../turn-discard-phase').enterDiscardPhaseOrSkip
    finishDiscardPhaseTail: typeof import('../turn-discard-phase').finishDiscardPhaseTail
    finishDrawPhaseAfterXunxun: typeof import('../turn-manager').finishDrawPhaseAfterXunxun
    finishJudgePhaseAndContinue: typeof import('../turn-phase-flow').finishJudgePhaseAndContinue
    finishTurn: typeof import('../turn-finish').finishTurn
    fuqiBlocksResponse: typeof import('./skill-core').fuqiBlocksResponse
    markBasicUsed: typeof import('./card-play-tail').markBasicUsed
    maybeDoubleSwords: typeof import('./card-play').maybeDoubleSwords
    maybeWenyangQuedi: typeof import('./card-play').maybeWenyangQuedi
    proceedAfterShuomeng: typeof import('../turn-discard-phase').proceedAfterShuomeng
    resumeShuomengPhase: typeof import('../turn-manager').resumeShuomengPhase
    resolveSkillOption: typeof import('./respond').resolveSkillOption
    slashDamageOpts: typeof import('./card-play').slashDamageOpts
    startBinglin: typeof import('./card-play').startBinglin
    startJudgePhase: typeof import('../turn-judge-phase').startJudgePhase
    startXiaofanResponse: typeof import('./respond-tail').startXiaofanResponse
    triggerJianjiang: typeof import('./card-play-tail').triggerJianjiang
}

let ZHENLIE_TRICK_NAMES: InitRespondConfirmDeps['ZHENLIE_TRICK_NAMES']
let advanceTurnGuarded: InitRespondConfirmDeps['advanceTurnGuarded']
let applyXuanzhuResponse: InitRespondConfirmDeps['applyXuanzhuResponse']
let beginActionPhase: InitRespondConfirmDeps['beginActionPhase']
let blockedByQianxi: InitRespondConfirmDeps['blockedByQianxi']
let calcKillDamage: InitRespondConfirmDeps['calcKillDamage']
let confirmCaseYangzhongJueTuKeep: InitRespondConfirmDeps['confirmCaseYangzhongJueTuKeep']
let continueFromPrepPhase: InitRespondConfirmDeps['continueFromPrepPhase']
let continueTurnFromJudge: InitRespondConfirmDeps['continueTurnFromJudge']
let continueYingtuGive: InitRespondConfirmDeps['continueYingtuGive']
let drawTwoCount: InitRespondConfirmDeps['drawTwoCount']
let enterDiscardPhaseOrSkip: InitRespondConfirmDeps['enterDiscardPhaseOrSkip']
let finishDiscardPhaseTail: InitRespondConfirmDeps['finishDiscardPhaseTail']
let finishDrawPhaseAfterXunxun: InitRespondConfirmDeps['finishDrawPhaseAfterXunxun']
let finishJudgePhaseAndContinue: InitRespondConfirmDeps['finishJudgePhaseAndContinue']
let finishTurn: InitRespondConfirmDeps['finishTurn']
let fuqiBlocksResponse: InitRespondConfirmDeps['fuqiBlocksResponse']
let markBasicUsed: InitRespondConfirmDeps['markBasicUsed']
let maybeDoubleSwords: InitRespondConfirmDeps['maybeDoubleSwords']
let maybeWenyangQuedi: InitRespondConfirmDeps['maybeWenyangQuedi']
let proceedAfterShuomeng: InitRespondConfirmDeps['proceedAfterShuomeng']
let resumeShuomengPhase: InitRespondConfirmDeps['resumeShuomengPhase']
let resolveSkillOption: InitRespondConfirmDeps['resolveSkillOption']
let slashDamageOpts: InitRespondConfirmDeps['slashDamageOpts']
let startBinglin: InitRespondConfirmDeps['startBinglin']
let startJudgePhase: InitRespondConfirmDeps['startJudgePhase']
let startXiaofanResponse: InitRespondConfirmDeps['startXiaofanResponse']
let triggerJianjiang: InitRespondConfirmDeps['triggerJianjiang']

export function initRespondConfirm(deps: InitRespondConfirmDeps): void {
    ZHENLIE_TRICK_NAMES = deps.ZHENLIE_TRICK_NAMES
    advanceTurnGuarded = deps.advanceTurnGuarded
    applyXuanzhuResponse = deps.applyXuanzhuResponse
    beginActionPhase = deps.beginActionPhase
    blockedByQianxi = deps.blockedByQianxi
    calcKillDamage = deps.calcKillDamage
    confirmCaseYangzhongJueTuKeep = deps.confirmCaseYangzhongJueTuKeep
    continueFromPrepPhase = deps.continueFromPrepPhase
    continueTurnFromJudge = deps.continueTurnFromJudge
    continueYingtuGive = deps.continueYingtuGive
    drawTwoCount = deps.drawTwoCount
    enterDiscardPhaseOrSkip = deps.enterDiscardPhaseOrSkip
    finishDiscardPhaseTail = deps.finishDiscardPhaseTail
    finishDrawPhaseAfterXunxun = deps.finishDrawPhaseAfterXunxun
    finishJudgePhaseAndContinue = deps.finishJudgePhaseAndContinue
    finishTurn = deps.finishTurn
    fuqiBlocksResponse = deps.fuqiBlocksResponse
    markBasicUsed = deps.markBasicUsed
    maybeDoubleSwords = deps.maybeDoubleSwords
    maybeWenyangQuedi = deps.maybeWenyangQuedi
    proceedAfterShuomeng = deps.proceedAfterShuomeng
    resumeShuomengPhase = deps.resumeShuomengPhase
    resolveSkillOption = deps.resolveSkillOption
    slashDamageOpts = deps.slashDamageOpts
    startBinglin = deps.startBinglin
    startJudgePhase = deps.startJudgePhase
    startXiaofanResponse = deps.startXiaofanResponse
    triggerJianjiang = deps.triggerJianjiang
}

export function handleConfirmDecline(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
    ctx: PendingContext,
    action: string | undefined,
): { error: string } | void {
    addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【${ctx.skillName}】`);
    state.pendingResponseQueue.shift();
    // 圣质在技能被放弃时不生效（发动入口已预置，这里撤回）
    if (targetGeneral.shengzhiNext && hasSkill(targetGeneral, 'sunquan_shen_shengzhi')) {
        targetGeneral.shengzhiNext = undefined;
    }
    if (ctx.skillId === "hanhaoshihuan_yonglue") {
        if (!state.pendingResponseQueue.some((p) => p.context?.skillId === "hanhaoshihuan_yonglue")) {
            startJudgePhase(state);
        }
        return;
    }
    if (ctx.skillId === "dengai_tuntian") {
        // 弃牌阶段里弃【杀】触发的屯田：玩家放弃判定也要把弃牌阶段收尾
        if (ctx.dengai_tuntian_discardPhase && state.pendingResponseQueue.length === 0) {
            const discarder = getActiveGeneral(state)
            if (discarder && discarder.alive && discarder.hand.length <= getHandLimit(discarder, state.generals)) {
                finishDiscardPhaseTail(state)
            }
        } else if (state.turnPhase === TurnPhase.TURN_START) {
            // 准备阶段（如英魂弃牌）触发的屯田：放弃判定也要继续准备阶段
            continueFromPrepPhase(state)
        }
        return
    }
    if (ctx.skillId === "yangzhong_zu_juetu_keep") {
        // 绝途是锁定技，玩家点了放弃也照常结算：按花色各留一张，然后继续问弃牌者
        confirmCaseYangzhongJueTuKeep({
            state, targetGeneral, pending, data: { action: 'confirm' } as IntentRespond, ctx, action, name: getGeneralName(targetGeneral),
        });
        return;
    }
    if (ctx.endPhaseSkill) {
        advanceTurnGuarded(state);
        return;
    }
    if (ctx.skillId === "zhugejin_jie_hongyuan") {
        // 弘援已改为获得牌后触发，放弃时不需补摸
        return
    }
    if (ctx.skillId === "zhugejin_hongyuan") {
        // 少摸一张是发动代价；放弃时按正常摸牌阶段摸两张并继续
        finishDrawPhaseAfterXunxun(state, targetGeneral, !!ctx.skipAction)
        return
    }
    if (ctx.skillId === "lusu_haoshi" || ctx.skillId === "yanliang_shuangxiong") {
        const plainDrawn = drawForGeneral(state, targetGeneral, 2);
        targetGeneral.hand.push(...plainDrawn);
        addLog(state, `【${getGeneralName(targetGeneral)}】摸了 ${plainDrawn.length} 张牌`);
        if (ctx.skipAction) {
            state.turnPhase = TurnPhase.DISCARD;
            if (targetGeneral.hand.length <= targetGeneral.hp) finishTurn(state);
        } else {
            beginActionPhase(state, targetGeneral);
        }
        return;
    }
    if (ctx.skillId === "zhangliao_tuxi") {
        let drawCount = 2;
        if (hasSkill(targetGeneral, "zhouyu_yingzi") || hasSkill(targetGeneral, "zhouyu_jie_yingzi")) drawCount = 3;
        const drawn = drawCards(state, drawCount);
        targetGeneral.hand.push(...drawn);
        addLog(state, `【${getGeneralName(targetGeneral)}】摸了 ${drawn.length} 张牌`);
        if (ctx.skipAction) {
            state.turnPhase = TurnPhase.DISCARD;
            if (targetGeneral.hand.length <= targetGeneral.hp) {
                finishTurn(state);
            }
        } else {
            state.turnPhase = TurnPhase.ACTION;
            addLog(state, `【${getGeneralName(targetGeneral)}】进入出牌阶段`);
        }
    }
    if (ctx.skillId === "daqiao_liuli") {
        const atkCtx = ctx;
        const attackerIdx = atkCtx.attackerIndex;
        if (attackerIdx === undefined) return;
        const attacker = state.generals[attackerIdx];
        state.pendingResponseQueue.unshift({
            type: ResponseType.DODGE,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                attackerGeneralIndex: attackerIdx,
                requiredDodges: atkCtx.requiredDodges || 1,
                dodgesReceived: 0,
                attackCard: atkCtx.attackCard
            }
        });
        maybeDoubleSwords(state, attackerIdx, state.generals.indexOf(targetGeneral), atkCtx.attackCard);
    }
    if (ctx.skillId === "xiaoqiao_tianxiang" || ctx.skillId === "xiaoqiao_jie_tianxiang") {
        const txCtx = ctx;
        const atkIdx = txCtx.attackerIndex;
        const atk = atkIdx === undefined ? null : state.generals[atkIdx];
        dealDamage(state, atk, targetGeneral, txCtx.damageAmount ?? 1, txCtx.damageCardId,
            txCtx.xiaoqiao_tianxiang_resumeOpts
                ?? { skipArmor: true, skipTianxiang: true })
    }
    if (ctx.skillId === "chengong_mingce") {
        const drawn = drawCards(state, 1);
        targetGeneral.hand.push(...drawn);
        addLog(state, `【${getGeneralName(targetGeneral)}】选择摸 ${drawn.length} 张牌（明策）`);
    }
    if (ctx.skillId === "xiahouyuan_shensu_1") {
        continueTurnFromJudge(state, false, false, false);
    }
    if (ctx.skillId === "equip_ice_sword") {
        const isCtx = ctx;
        const iceTarget = state.generals[isCtx.targetIndex ?? -1];
        if (iceTarget) {
            // 放弃寒冰剑才结算伤害，必须按当前局面重算：询问里的 killDamage 只是占位
            // （发动时伤害被完全防止），酒 / 忠义 / 古锭刀 / 烈弓等加成都在 calcKillDamage 里。
            const killDamage = calcKillDamage(state, targetGeneral, iceTarget, isCtx.attackCard);
            dealDamage(state, targetGeneral, iceTarget, killDamage, isCtx.attackCard?.id, slashDamageOpts(targetGeneral, isCtx.attackCard, false, state));
        }
    }
    if (ctx.skillId === "equip_kylin_bow" || ctx.skillId === "equip_kylin_bow_auto") {
        const kbCtx = ctx;
        const kbTarget = state.generals[kbCtx.targetIndex ?? -1];
        if (kbTarget?.alive) {
            // 放弃麒麟弓也照常造成伤害；询问里的 killDamage 只是预览，结算时按当前局面重算
            const killDamage = calcKillDamage(state, targetGeneral, kbTarget, kbCtx.attackCard);
            dealDamage(state, targetGeneral, kbTarget, killDamage, kbCtx.attackCard?.id, slashDamageOpts(targetGeneral, kbCtx.attackCard, false, state));
        }
    }
    if (ctx.skillId === "xuchu_jie_luoyi") {
        const drawn = drawCards(state, 2);
        targetGeneral.hand.push(...drawn);
        addLog(state, `【${getGeneralName(targetGeneral)}】摸了 ${drawn.length} 张牌`);
        beginActionPhase(state, targetGeneral);
        return;
    }
    if (ctx.skillId === "wangyi_zhenlie" || ctx.skillId === "wangyi_jie_zhenlie") {
        const zlCtx = ctx;
        if (zlCtx.wangyi_zhenlie_effect) {
            const eff = zlCtx.wangyi_zhenlie_effect;
            eff.extra = { ...eff.extra ?? {}, wangyi_zhenlie_declined: true };
            executeDeferredTrickEffect(state, eff);
            return;
        }
        if (zlCtx.wangyi_zhenlie_aoe) {
            const aoe = zlCtx.wangyi_zhenlie_aoe;
            state.pendingResponseQueue.unshift({
                type: aoe.responseType,
                targetGeneralIndex: state.generals.indexOf(targetGeneral),
                context: {
                    sourceGeneralIndex: aoe.sourceIndex,
                    sourceCardId: aoe.cardId,
                    needsNegate: true,
                    trickCardName: aoe.cardName,
                    trickTargetName: getGeneralName(targetGeneral)
                }
            });
            return;
        }
        state.pendingResponseQueue.unshift({
            type: ResponseType.DODGE,
            targetGeneralIndex: state.generals.indexOf(targetGeneral),
            context: {
                attackerGeneralIndex: zlCtx.attackerIndex,
                requiredDodges: zlCtx.requiredDodges ?? 1,
                dodgesReceived: 0,
                attackCard: zlCtx.attackCard
            }
        });
        return;
    }
    if (ctx.skillId === "zhanghe_qiaobian") {
        const zbDeclinePhase = ctx.zhanghe_qiaobian_phase;
        const zbDeclineSkip = !!ctx.zhanghe_qiaobian_draw_skipAction;
        if (zbDeclinePhase === "judge") continueTurnFromJudge(state, false, false, zbDeclineSkip);
        else if (zbDeclinePhase === "draw") finishJudgePhaseAndContinue(state, targetGeneral, zbDeclineSkip, false);
        else if (zbDeclinePhase === "action") beginActionPhase(state, targetGeneral);
        else {
            // 前面技能（如屯田）的询问还没结算完时，先排队续接，否则回合停住
            if (state.pendingResponseQueue.length > 0) {
                state.pendingResponseQueue.push({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: indexOfGeneral(state, targetGeneral),
                    context: { skillId: 'zhanghe_qiaobian_resume', autoExecute: true },
                })
            } else {
                enterDiscardPhaseOrSkip(state, targetGeneral);
            }
        }
        return;
    }
    if (ctx.skillId === "taishici_hanzhan") {
        const hzPin = state.pindian;
        if (hzPin) {
            hzPin.extra = { ...hzPin.extra ?? {}, hanzhanAsked: true };
            const hzOpp = state.generals[hzPin.opponentIndex];
            if (hzOpp) pushPindianInitiatorPick(state, targetGeneral, hzOpp, hzPin.skillName);
        }
        return;
    }
    if (ctx.skillId === "caifuren_xianzhou") {
        const xzCtx = ctx;
        const x = xzCtx.caifuren_xianzhou_count ?? 0;
        const xzUser = state.generals[xzCtx.caifuren_xianzhou_userIndex ?? -1];
        const within = state.generals.filter((g) => g.alive && g.faction !== targetGeneral.faction && getAttackRange(targetGeneral, g, state.generals).inRange);
        const victims = within.slice(0, x);
        for (const v of victims) dealDamage(state, targetGeneral, v, 1);
        addLog(state, `【${getGeneralName(targetGeneral)}】选择令【${getGeneralName(xzUser)}】造成 ${victims.length} 点伤害（献州）`);
        return;
    }
    if (ctx.skillId === "wangyi_miji") {
        advanceTurnGuarded(state);
        return;
    }
    if (ctx.skillId === "wangyi_miji_give") {
        advanceTurnGuarded(state);
        return;
    }
    if (ctx.skillId === "diaochan_biyue" || ctx.skillId === "zumao_yinbing" || ctx.skillId === "guyong_bingyi" || ctx.skillId === "yufan_zhiyan" || ctx.skillId === "yufan_jie_zhiyan" || ctx.skillId === "caifuren_qieting") {
        advanceTurnGuarded(state);
        return;
    }
    if (ctx.skillId === "yuejin_xiaoguo") {
        // 骁果既能挂在结束阶段（乐进 / 张虎乐綝），也能挂在回合开始（界乐进反制其他角色）。
        // 回合开始这一支放弃后必须回到准备阶段续接，直接 advanceTurnGuarded 会让 runTurnStart
        // 重新开一遍同一个人的回合（turnSerial / roundSerial 一路自增），自对弈里表现为死循环。
        if (state.turnPhase === TurnPhase.TURN_START) {
            continueFromPrepPhase(state);
        } else {
            advanceTurnGuarded(state);
        }
        return;
    }
    if (ctx.skillId === "lidian_xunxun") {
        finishDrawPhaseAfterXunxun(state, targetGeneral, !!ctx.skipAction);
        return;
    }
    if (ctx.skillId === "lingtong_xuanfeng" && ctx.lingtong_xuanfeng_discardPhase) {
        if (state.pendingResponseQueue.length === 0) finishTurn(state);
        return;
    }
    if (ctx.skillId === "wangji_jinqu") {
        advanceTurnGuarded(state);
        return;
    }
    if (ctx.skillId === "luxun_jie_lianying" && ctx.luxun_jie_lianying_discardPhase) {
        finishTurn(state);
        return;
    }
    if (ctx.skillId === "zhangchunhua_shangshi" && ctx.zhangchunhua_shangshi_discardPhase) {
        finishDiscardPhaseTail(state);
        return;
    }
    if (ctx.skillId === "masu_zhiman") {
        const zhimanVictim = state.generals[ctx.masu_zhiman_targetIndex ?? -1];
        if (zhimanVictim) {
            dealDamage(
                state,
                targetGeneral,
                zhimanVictim,
                ctx.masu_zhiman_amount ?? 1,
                ctx.masu_zhiman_cardId,
                { ...ctx.masu_zhiman_resumeOpts ?? {}, skipZhiman: true }
            );
        }
        return;
    }
    if (ctx.skillId === "luji_zhenglun") {
        const zlCount = hasSkill(targetGeneral, "zhouyu_yingzi") || hasSkill(targetGeneral, "zhouyu_jie_yingzi") ? 3 : 2;
        const zlDrawn = drawForGeneral(state, targetGeneral, zlCount);
        targetGeneral.hand.push(...zlDrawn);
        addLog(state, `【${getGeneralName(targetGeneral)}】摸了${zlDrawn.length}张牌`);
        beginActionPhase(state, targetGeneral);
        return;
    }
    if (ctx.skillId === "guohuai_jingce") {
        const jcActiveGen = getActiveGeneral(state);
        if (jcActiveGen) enterDiscardPhaseOrSkip(state, jcActiveGen);
        return;
    }
    if (ctx.skillId === "zhuhuan_fenli_draw") {
        finishJudgePhaseAndContinue(
            state,
            targetGeneral,
            !!ctx.zhuhuan_fenli_skipAction,
            false
        );
        return;
    }
    if (ctx.skillId === "zhuhuan_fenli_action") {
        beginActionPhase(state, targetGeneral);
        return;
    }
    if (ctx.skillId === "liushan_jie_fangquan_skip") {
        beginActionPhase(state, targetGeneral);
        return;
    }
    if (ctx.skillId === "zhuhuan_fenli_discard") {
        enterDiscardPhaseOrSkip(state, targetGeneral);
        return;
    }
    if (ctx.skillId === "zhonghui_zili") {
        return resolveSkillOption(state, targetGeneral, pending, "heal");
    }
    if (ctx.skillId === "doudizhu_feiyang") {
        targetGeneral.skillsUsedThisTurn.push("doudizhu_feiyang");
        addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【飞扬】`);
        continueTurnFromJudge(state, false, false, false);
        return;
    }
    if (ctx.skillId === "huanle_feiyang") {
        addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【飞扬】`);
        continueFromPrepPhase(state);
        return;
    }
    continueFromPrepPhase(state);
    return;
}

export function respondTrickTargetCardPick(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx<Required<Pick<PendingContext, 'targetIndex'>>>(pending)
    const pickTarget = state.generals[ctx.targetIndex]
    if (!pickTarget?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    // 选备（杨艳）：取走所选牌并令其当【杀】使用
    if (ctx.trickType === 'xuanbei') {
        return respondXuanbeiPick(state, targetGeneral, pending, data)
    }
    const pickerName = getGeneralName(targetGeneral)
    const targetName = getGeneralName(pickTarget)
    // 日志标签：谋溃等技能复用本协议时用自定义标签
    const trickLabel = (ctx.label as string | undefined)
        ?? (ctx.trickType === 'dismantle' ? '过河拆桥' : '顺手牵羊')
    // 本协议实际移除的牌（谋溃需判断是否为【闪】）
    let pickedCard: Card | undefined

    // 奇才（界黄月英②）：其他角色「弃置」其防具牌时取消之。顺手牵羊是获得，不取消。
    const armorCancel = ctx.trickType === 'dismantle'
        && pickTarget.generalId === 'huangyueying_jie'
        && hasSkill(pickTarget, 'huangyueying_qicai')
        && state.generals[state.activeGeneralIndex] !== pickTarget
    // 拆/顺必须结算：收到「放弃」或无法识别的选项时由引擎替其挑一个合法目标。
    // 直接返回 error 时队列停在原地，调用方兜底的 decline 会再撞一次「无效选择」，
    // 最终被强制跳过，整次待响应事件就此丢掉。
    const slotOrder = ['weapon', 'armor', 'plus_horse', 'minus_horse'] as const
    // 黠慧（董白）：带“黠慧”标记的牌在持有人体力值减少前不能弃置。
    // 只有拆（dismantle）受限；顺手牵羊是“获得”，不受此限。
    const xiahuiBlocksPick = (card: Card | undefined | null): boolean =>
        ctx.trickType === 'dismantle' && xiahuiLocksCard(pickTarget, card)
    const handPickable = ctx.trickType === 'dismantle'
        ? (luansuoBlocksHandDiscard(state) ? [] : pickTarget.hand.filter((c) => !xiahuiLocksCard(pickTarget, c) && !jileiLocksCard(pickTarget, c)))
        : pickTarget.hand
    const autoSlot = slotOrder.find((s) => !!pickTarget.equip[s]
        && !(s === 'armor' && armorCancel) && !xiahuiBlocksPick(pickTarget.equip[s]))
    const rawAction = data.action as string | undefined
    // 判定区的牌不属于该角色：文本写「弃置/获得其一张牌」的技能置 noJudge，不能拿判定区顶替
    const judgePickable = ctx.noJudge !== true
    // 动作名合法还不够，该区域必须真的有牌可拿。只校验名字时，
    // AI 发出 hand（目标已空手）会落到下面的「目标没有手牌」错误分支，
    // 绕过这里的兜底；队列停在原地 → 放弃也非法 → 整次拆/顺被强制跳过。
    const actionHasCards = (a: string | undefined): boolean => {
        if (a === 'hand') return handPickable.length > 0
        if (a === 'judge') return judgePickable && pickTarget.judgeZone.length > 0
        return slotOrder.some((s) => s === a && !!pickTarget.equip[s]
            && !(s === 'armor' && armorCancel) && !xiahuiBlocksPick(pickTarget.equip[s]))
    }
    const action = ctx.onlyHand === true
        ? (handPickable.length > 0 ? 'hand' : '')
        : actionHasCards(rawAction)
            ? rawAction as string
            : handPickable.length > 0 ? 'hand'
                : autoSlot ?? (judgePickable && pickTarget.judgeZone.length > 0 ? 'judge' : '')
    const hasAnyCard = ctx.onlyHand === true
        ? handPickable.length > 0
        : handPickable.length > 0
            || Object.entries(pickTarget.equip).some(([slot, card]) => !!card
                && !(slot === 'armor' && armorCancel) && !xiahuiBlocksPick(card))
            || (judgePickable && pickTarget.judgeZone.length > 0)
    if (!hasAnyCard) {
        state.pendingResponseQueue.shift()
        return
    }

    if (action === 'hand') {
        // 统率：同阵营可精确指定 cardId，敌方仍随机
        if (handPickable.length === 0) {
            return { error: ctx.trickType === 'dismantle' ? '目标手牌都带“黠慧”标记' : '目标没有手牌' }
        }
        const wantCardId = data.cardId as string | undefined
        let card: Card | undefined
        if (wantCardId && targetGeneral.faction === pickTarget.faction) {
            const exactIdx = handPickable.findIndex((c) => c.id === wantCardId)
            if (exactIdx === -1) return { error: '目标没有此手牌' }
            const targetIdxInHand = pickTarget.hand.findIndex((c) => c.id === wantCardId)
            card = pickTarget.hand.splice(targetIdxInHand, 1)[0]
        } else {
            const randIdx = randomInt(handPickable.length)
            const cardId = handPickable[randIdx].id
            const targetIdxInHand = pickTarget.hand.findIndex((c) => c.id === cardId)
            card = pickTarget.hand.splice(targetIdxInHand, 1)[0]
        }
        pickedCard = card
        checkTuntian(state, pickTarget)
        triggerLianying(state, pickTarget)
        if (ctx.trickType === 'dismantle') {
            enterDiscardPile(state, card)
            markCentralCard(state, card)
            addLog(state, `【${pickerName}】【${trickLabel}】弃了【${targetName}】的手牌${cardFullName(card)}`)
            checkMingzhe(state, pickTarget, card)
            maybeZongxuan(state, pickTarget, [card])
        } else {
            targetGeneral.hand.push(card)
            addLog(state, `【${pickerName}】【${trickLabel}】从【${targetName}】处拿了一张手牌${cardFullName(card)}`)
        }
    } else if (['weapon', 'armor', 'plus_horse', 'minus_horse'].includes(action)) {
        const slot = action as keyof typeof pickTarget.equip
        const equipCard = pickTarget.equip[slot]
        if (!equipCard) return { error: '目标该装备栏为空' }
        if (xiahuiBlocksPick(equipCard)) {
            return { error: '【黠慧】：体力值减少前不能弃置此牌' }
        }
        // 奇才（界黄月英②）：取消防具的弃置
        if (slot === 'armor' && armorCancel) {
            addLog(state, `【${targetName}】【奇才】取消了防具的弃置`)
            return { error: '【奇才】取消了防具的弃置' }
        }
        clearEquipSlot(state, pickTarget, slot)
        triggerXiaoji(state, pickTarget)
        checkTuntian(state, pickTarget)
        pickedCard = equipCard
        if (ctx.trickType === 'dismantle') {
            enterDiscardPile(state, equipCard)
            markCentralCard(state, equipCard)
            triggerNishou(state, pickTarget, equipCard)
            addLog(state, `【${pickerName}】【${trickLabel}】弃了【${targetName}】的装备${cardFullName(equipCard)}`)
            checkMingzhe(state, pickTarget, equipCard)
            maybeZongxuan(state, pickTarget, [equipCard])
        } else {
            targetGeneral.hand.push(equipCard)
            addLog(state, `【${pickerName}】【${trickLabel}】从【${targetName}】处拿了装备${cardFullName(equipCard)}`)
        }
    } else if (action === 'judge') {
        // 判定区的牌
        const judgeCardId = data.cardId as string | undefined
        if (!judgeCardId) return { error: '请指定判定区的牌' }
        const judgeIdx = pickTarget.judgeZone.findIndex((c: Card) => c.id === judgeCardId)
        if (judgeIdx === -1) return { error: '目标判定区没有此牌' }
        const judgeCard = pickTarget.judgeZone.splice(judgeIdx, 1)[0]
        const judgeName = judgeCard.name === TrickCardName.OVERINDULGENCE ? '乐不思蜀'
            : judgeCard.name === TrickCardName.LIGHTNING ? '闪电' : '兵粮寸断'
        // 恢复原始身份（断粮/国色/默识转换的牌离开判定区后恢复原貌）
        restoreOriginalCard(judgeCard)
        pickedCard = judgeCard
        if (ctx.trickType === 'dismantle') {
            enterDiscardPile(state, judgeCard)
            markCentralCard(state, judgeCard)
            addLog(state, `【${pickerName}】【${trickLabel}】弃了【${targetName}】判定区的【${judgeName}】`)
            maybeZongxuan(state, pickTarget, [judgeCard])
        } else {
            targetGeneral.hand.push(judgeCard)
            addLog(state, `【${pickerName}】【${trickLabel}】从【${targetName}】判定区拿了【${judgeName}】`)
        }
    } else {
        return { error: '无效选择' }
    }

    state.pendingResponseQueue.shift()

    // 斗阵（李异谢旌）：阳面获得区域牌后继续结算【决斗】
    if (ctx.skillId === 'liyixiejing_douzhen') {
        const targetIdx = ctx.targetIndex
        if (targetIdx !== undefined) startDouzhenDuel(state, targetGeneral, targetIdx)
        return
    }

    // 开济（族王昶）：被选角色弃置王昶的手牌后，询问王昶是否使用之
    if (ctx.skillId === 'wangchang_zu_kaiji') {
        if (pickedCard && pickTarget?.alive) continueKaijiAfterDiscard(state, pickTarget, pickedCard)
        return
    }

    // 营图（陈珪）：获得牌后，交给其另一侧相邻角色一张牌
    if (ctx.skillId === 'chengui_yingtu' && pickedCard) {
        const recipientIdx = ctx.chengui_yingtu_recipientIndex as number | undefined
        const recipient = recipientIdx === undefined ? undefined : state.generals[recipientIdx]
        if (recipient?.alive && recipient !== targetGeneral) {
            continueYingtuGive(state, targetGeneral, recipientIdx as number)
        }
        return
    }

    // 旋风（凌统）：本次弃置后若仍有额度，继续选择角色弃牌
    const lingtong_xuanfeng_remaining = ctx.lingtong_xuanfeng_remaining as number | undefined
    if (lingtong_xuanfeng_remaining !== undefined) {
        const left = lingtong_xuanfeng_remaining - 1
        const xfCandidates = state.generals
            .map((g, idx) => ({ g, idx }))
            .filter(({ g }) => g.alive && g !== targetGeneral &&
                (g.hand.length > 0 || Object.values(g.equip).some(Boolean)))
            .map(({ idx }) => idx)
        if (left > 0 && xfCandidates.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: state.generals.indexOf(targetGeneral),
                context: {
                    skillId: 'lingtong_xuanfeng',
                    skillName: '旋风',
                    description: '继续选择一名其他角色弃置其一张牌（或结束）',
                    candidateIndices: xfCandidates,
                    remaining: left,
                    lingtong_xuanfeng_discardPhase: ctx.lingtong_xuanfeng_discardPhase,
                },
            })
        } else if (ctx.lingtong_xuanfeng_discardPhase && state.pendingResponseQueue.length === 0) {
            finishTurn(state)
        }
    }

    // 谋溃（伏完）：弃到【闪】→ 此【杀】被抵消（走闪避成功的现有结算路径）
    const fuwan_moukui_slashInfo = ctx.fuwan_moukui_slashInfo as {
        attackerGeneralIndex: number
        attackCard?: Card
        requiredDodges?: number
        targetIndex: number
    } | undefined
    if (fuwan_moukui_slashInfo && pickedCard?.name === BasicCardName.DODGE
        && fuwan_moukui_slashInfo.targetIndex === ctx.targetIndex) {
        addLog(state, `【${targetName}】被弃置了【闪】，【杀】被抵消（谋溃）`)
        handleDodgeSucceeded(state, pickTarget, fuwan_moukui_slashInfo)
    }

    // 鞬出（庞德）：弃到装备则目标不能出闪，否则目标获得此【杀】
    if (ctx.pangde_jianchu_userIndex !== undefined && pickedCard) {
        const userIdx = ctx.pangde_jianchu_userIndex as number
        const jcUser = state.generals[userIdx]
        if (jcUser?.alive) {
            // 界庞德：非基本牌即封锁【闪】并令本回合【杀】次数上限+1；基础庞德同样按非基本牌封锁
            const jcIsJie = jcUser.generalId === 'pangde_jie'
            const jcBlockDodge = pickedCard.category !== CardCategory.BASIC
            if (jcBlockDodge) {
                const dodgeIdx = state.pendingResponseQueue.findIndex(
                    p => p.type === ResponseType.DODGE && p.targetGeneralIndex === ctx.targetIndex
                )
                if (dodgeIdx >= 0) state.pendingResponseQueue.splice(dodgeIdx, 1)
                if (jcIsJie) jcUser.extraSlashCount = (jcUser.extraSlashCount ?? 0) + 1
                addLog(state, `【${getGeneralName(jcUser)}】【鞬出】弃到非基本牌，【${targetName}】不能出【闪】`)
                const killDmg = calcKillDamage(state, jcUser, pickTarget)
                dealDamage(state, jcUser, pickTarget, killDmg, ctx.attackCardId,
                    slashDamageOpts(jcUser, ctx.attackCard, false, state))
            } else {
                const slashId = ctx.attackCardId as string | undefined
                const slashIdx = slashId ? state.discard.findIndex(c => c.id === slashId) : -1
                if (slashIdx >= 0) {
                    pickTarget.hand.push(state.discard.splice(slashIdx, 1)[0])
                }
                addLog(state, `【${getGeneralName(jcUser)}】【鞬出】弃到手牌，【${targetName}】获得此【杀】`)
            }
        }
        return
    }

    // 奇制（王基）：弃牌后该角色摸一张牌
    if (ctx.wangji_qizhi_userIndex !== undefined && pickedCard) {
        const qzUser = state.generals[ctx.wangji_qizhi_userIndex as number]
        if (qzUser) {
            qzUser.qizhiCount = (qzUser.qizhiCount ?? 0) + 1
            const qizhiLog = `【${getGeneralName(pickTarget)}】因【奇制】摸 {n} 张牌`
            if (!drawAfterLoss(state, pickTarget, 1, { mode: 'raw', log: qizhiLog })) {
                const drawn = drawCards(state, 1)
                pickTarget.hand.push(...drawn)
                addLog(state, `【${getGeneralName(pickTarget)}】因【奇制】摸 ${drawn.length} 张牌`)
            }
        }
    }
    // 说盟（孙乾）：对方拆完牌后回到发起询问的那个阶段结束流程
    if (ctx.sunqian_shuomeng_resume !== undefined) {
        resumeShuomengPhase(state, ctx.sunqian_shuomeng_resume as string | undefined, {
            skipAction: !!ctx.sunqian_shuomeng_skipAction,
            skipDraw: !!ctx.sunqian_shuomeng_skipDraw,
        })
        return
    }
    return
}

/**
 * 极略·完杀（神司马懿）：非濒死角色于其回合内使用【桃】时，可移去 1 枚“忍”取消之。
 * 返回 true 表示已插入询问，这次用【桃】（含“视为使用”）先不结算。
 *
 * `resumeAction` / `resumeCardId` 用来在「不取消」时把原分支原样续跑；
 * `realCard` 决定取消时是否要把它当已使用的实体牌放进弃牌堆（虚拟桃不付牌）。
 */
type WanshaCancelOpts = {
    key: string
    resumeAction: string
    resumeCardId?: string
    resumeCardIds?: string[]
    realCard: boolean
    skillLabel?: string
}

/** 虚拟【桃】没有牌 id 的（镇御）：每次发动给一个递增键，避免同一濒死里重复弹窗 */
let wanshaUseSeq = 0

function maybeSimayiWanshaCancel(
    state: GameState,
    rescuer: GeneralInstance,
    dying: GeneralInstance,
    ask: PendingResponse,
    opts: WanshaCancelOpts,
): boolean {
    if (rescuer === dying) return false
    const owner = state.generals[state.activeGeneralIndex]
    if (!owner?.alive || !hasSkill(owner, 'simayi_shen_wansha')) return false
    // 发动要移去 1 枚“忍”；没有“忍”就只能放行
    if (renjieMarksOf(owner) <= 0) return false
    if (pendingCtx(ask).simayiWanshaCheckedKey === opts.key) return false
    const via = opts.skillLabel
        ? `【${getGeneralName(rescuer)}】发动【${opts.skillLabel}】，视为使用【桃】救援【${getGeneralName(dying)}】`
        : `【${getGeneralName(rescuer)}】使用【桃】救援【${getGeneralName(dying)}】`
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.activeGeneralIndex,
        context: {
            skillId: 'simayi_shen_wansha', skillName: '完杀',
            description: `${via}，是否移去1枚“忍”取消之？`,
            options: [{ action: 'cancel', label: '移去1枚“忍”，取消之' }, { action: 'decline', label: '不取消' }],
            wanshaUseKey: opts.key,
            wanshaResumeAction: opts.resumeAction,
            wanshaResumeCardId: opts.resumeCardId,
            wanshaResumeCardIds: opts.resumeCardIds,
            wanshaRealCard: opts.realCard,
            wanshaUserIndex: indexOfGeneral(state, rescuer),
            wanshaDyingIndex: indexOfGeneral(state, dying),
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【完杀】取消【${getGeneralName(rescuer)}】的【桃】`)
    return true
}

/**
 * 濒死救援的外壳：任何一条救回路径（【桃】/【酒】/技能视为【桃】）都经过这里，
 * 统一把「上一名使用回复牌的角色」记到救援者头上（刘繇【狭局】）。真正的分支在 respondPeachSaveAskInner。
 */
export function respondPeachSaveAsk(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx<{ dyingGeneralIndex?: number }>(pending)
    const dying = ctx.dyingGeneralIndex === undefined ? undefined : state.generals[ctx.dyingGeneralIndex]
    const hpBefore = dying?.hp ?? 0
    const out = respondPeachSaveAskInner(state, targetGeneral, pending, data)
    if (dying && dying.hp > hpBefore) noteRecoverUseTracked(state, targetGeneral)
    return out
}

/**
 * 惊惧（曹芳）在濒死求桃响应里完成「视为使用【桃】/【酒】」：
 * 选牌与选项窗口已经走完，当前 pending 应为原来的 PEACH_SAVE_ASK。
 */
export function resolveCaofangJingjuPeach(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    basic: BasicCardName,
): { error: string } | void {
    if (basic !== BasicCardName.PEACH && basic !== BasicCardName.WINE) {
        return { error: '【惊惧】只能视为使用【桃】或【酒】' }
    }
    const ctx = pendingCtx<Required<Pick<PendingContext, 'attackerGeneralIndex' | 'dyingGeneralIndex'>>>(pending)
    const dyingGeneral = state.generals[ctx.dyingGeneralIndex]
    if (!dyingGeneral || dyingGeneral.hp > 0) {
        if (state.pendingResponseQueue[0] === pending) state.pendingResponseQueue.shift()
        return
    }
    if (basic === BasicCardName.WINE && targetGeneral !== dyingGeneral) {
        return { error: '只有濒死角色可以视为使用【酒】自救' }
    }
    const attacker = ctx.attackerGeneralIndex >= 0 ? state.generals[ctx.attackerGeneralIndex] : null
    const hpBefore = dyingGeneral.hp
    markBasicUsed(targetGeneral, basic)
    recoverHp(state, dyingGeneral, 1)
    if (dyingGeneral.hp > 0) triggerJuejing(state, dyingGeneral, 'leave')
    if (dyingGeneral.hp > hpBefore) noteRecoverUseTracked(state, targetGeneral)
    addLog(state, `【${getGeneralName(targetGeneral)}】【惊惧】视为使用【${basic === BasicCardName.WINE ? '酒' : '桃'}】，【${getGeneralName(dyingGeneral)}】回复至 ${dyingGeneral.hp}/${dyingGeneral.maxHp}`)
    if (dyingGeneral.hp > 0) {
        state.pendingResponseQueue.shift()
        if (ctx.dyingFromDamage !== false) {
            triggerDamagePassiveSkills(state, attacker, dyingGeneral, ctx.damageCardId, ctx.damageAmount ?? 1, ctx.damageFlippedAt)
        }
    } else {
        ctx.neededHp = 1 - dyingGeneral.hp
    }
}

function respondPeachSaveAskInner(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx<Required<Pick<PendingContext, 'attackerGeneralIndex' | 'dyingGeneralIndex' | 'remainingAskers'>>>(pending)
    const dyingGeneral = state.generals[ctx.dyingGeneralIndex]
    const attacker = ctx.attackerGeneralIndex >= 0 ? state.generals[ctx.attackerGeneralIndex] : null

    if (!dyingGeneral || dyingGeneral.hp > 0) {
        // 已被救，清除
        state.pendingResponseQueue.shift()
        return
    }

    const action = data.action

    // 岸然牌：本回合使用的下一张牌不能为「岸然」牌（含濒死求桃/酒等响应入口）
    for (const saveId of [data.cardId, ...(data.cardIds ?? [])]) {
        if (!saveId) continue
        const saveCard = targetGeneral.hand.find(c => c.id === saveId)
        if (saveCard && anranCardBlocked(state, saveCard)) {
            return { error: '【岸然】：这张牌本回合不能使用' }
        }
    }
    // 革制封牌覆盖自己/队友的濒死救援（含桃、酒与转化桃）；救援牌结算时均视为基本牌
    if ((data.cardId || (data.cardIds ?? []).length) && action && action !== 'decline' && action !== 'skip_all' && action !== 'cancel'
        && action !== 'wansha_cancel' && gezhiBlocksCategory(state, targetGeneral, CardCategory.BASIC)) {
        return { error: '【革制】：本回合只能使用指定类别的牌' }
    }

    // 完杀②（界贾诩）：濒死结算期间，除濒死者和其以外的角色非锁定技失效
    if (action && action !== 'peach' && action !== 'skip_all' && action !== 'decline'
        && isSkillSuppressedByWansha(state, targetGeneral)) {
        return { error: '【完杀】：此濒死结算期间你的非锁定技失效' }
    }

    // ── 惊惧（曹芳）：移走其他角色判定区的一张牌，随后视为使用【桃】/【酒】
    if (action === 'caofang_jingju') {
        return askCaofangJingjuResponsePick(state, targetGeneral, 'peach')
    }

    // ── 嚣翻（彭羕）：观看牌堆底，取一张【桃】/【酒】救援
    if (action === 'xiaofan') return startXiaofanResponse(state, targetGeneral, pending, 'peach')

    // ── 领戍①（谋淳于琼）：非基本手牌当【桃】使用
    if (action === 'lingshu' && data.cardId) {
        if (!hasSkill(targetGeneral, 'chunyuqiong_mou_lingshu')) return { error: '你没有【领戍】' }
        if ((targetGeneral.damageDealtThisTurn ?? 0) !== 0 || (targetGeneral.damageTakenThisTurn ?? 0) !== 0) {
            return { error: '你本回合已造成或受到过伤害' }
        }
        const lsIdx = targetGeneral.hand.findIndex(c => c.id === data.cardId)
        if (lsIdx === -1) return { error: '手牌中找不到此牌' }
        const lsCard = targetGeneral.hand[lsIdx]
        if (lsCard.category === CardCategory.BASIC) return { error: '须选择非基本牌' }
        if (blockedByQianxi(targetGeneral, lsCard)) return { error: '【潜袭】：不能使用该颜色的手牌' }
        if (maybeSimayiWanshaCancel(state, targetGeneral, dyingGeneral, pending, {
            key: 'lingshu:' + lsCard.id, resumeAction: 'lingshu', resumeCardId: lsCard.id,
            realCard: false, skillLabel: '领戍',
        })) return
        targetGeneral.hand.splice(lsIdx, 1)
        enterDiscardPile(state, lsCard)
        markCentralCard(state, lsCard)
        markBasicUsed(targetGeneral, BasicCardName.PEACH)
        recoverHp(state, dyingGeneral, 1); if (dyingGeneral.hp > 0) triggerJuejing(state, dyingGeneral, 'leave')
        addLog(state, `【${getGeneralName(targetGeneral)}】【领戍】将${cardFullName(lsCard)}当【桃】使用，【${getGeneralName(dyingGeneral)}】回复至 ${dyingGeneral.hp}/${dyingGeneral.maxHp}`)
        if (dyingGeneral.hp > 0) {
            state.pendingResponseQueue.shift()
            if (ctx.dyingFromDamage !== false) triggerDamagePassiveSkills(state, attacker, dyingGeneral, ctx.damageCardId, ctx.damageAmount ?? 1, ctx.damageFlippedAt)
        } else {
            ctx.neededHp = 1 - dyingGeneral.hp
        }
        return
    }

    // ── 剩墨（族王明山）：需要使用基本牌时，从本回合弃牌堆获得一张牌，视为使用一张未以此法使用过的基本牌（此处取【桃】）
    if (action === 'shengmo' && data.cardId) {
        if (!hasSkill(targetGeneral, 'wangmingshan_zu_shengmo')) return { error: '你没有【剩墨】' }
        const smRound = state.roundSerial ?? 0
        if (targetGeneral.shengmoRound === smRound) return { error: '本轮已发动过【剩墨】' }
        const di = state.discard.findIndex(c => c.id === data.cardId && c.centralTurn === state.turnSerial)
        if (di < 0) return { error: '【剩墨】：只能选择本回合弃牌堆中的牌' }
        const smCard = state.discard[di]
        if ((targetGeneral.shengmoUsedPoints ?? []).includes(smCard.value)) return { error: '【剩墨】：不能选择此前以此法选择过的点数' }
        if ((targetGeneral.shengmoUsedBasics ?? []).includes(String(BasicCardName.PEACH))) return { error: '【剩墨】：以此法未使用过的基本牌中没有【桃】' }
        const smVals = getCentralCards(state).map(c => c.value)
        const smMax = Math.max(...smVals)
        const smMin = Math.min(...smVals)
        targetGeneral.shengmoRound = smRound
        state.discard.splice(di, 1)
        clearCentralMark(smCard)
        targetGeneral.hand.push(smCard)
        targetGeneral.shengmoUsedPoints = [...(targetGeneral.shengmoUsedPoints ?? []), smCard.value]
        addLog(state, `【${getGeneralName(targetGeneral)}】【剩墨】获得${cardFullName(smCard)}`)
        if (smCard.value <= smMin || smCard.value >= smMax) {
            addLog(state, `【${getGeneralName(targetGeneral)}】【剩墨】此牌点数在弃牌堆中为最大或最小，不视为使用基本牌`)
            return
        }
        if (maybeSimayiWanshaCancel(state, targetGeneral, dyingGeneral, pending, {
            key: 'shengmo:' + smCard.id, resumeAction: 'shengmo', resumeCardId: smCard.id,
            realCard: false, skillLabel: '剩墨',
        })) return
        targetGeneral.shengmoUsedBasics = [...(targetGeneral.shengmoUsedBasics ?? []), String(BasicCardName.PEACH)]
        markBasicUsed(targetGeneral, BasicCardName.PEACH)
        recoverHp(state, dyingGeneral, 1); if (dyingGeneral.hp > 0) triggerJuejing(state, dyingGeneral, 'leave')
        addLog(state, `【${getGeneralName(targetGeneral)}】【剩墨】视为使用【桃】，【${getGeneralName(dyingGeneral)}】回复至 ${dyingGeneral.hp}/${dyingGeneral.maxHp}`)
        if (dyingGeneral.hp > 0) {
            state.pendingResponseQueue.shift()
            if (ctx.dyingFromDamage !== false) triggerDamagePassiveSkills(state, attacker, dyingGeneral, ctx.damageCardId, ctx.damageAmount ?? 1, ctx.damageFlippedAt)
        } else {
            ctx.neededHp = 1 - dyingGeneral.hp
        }
        return
    }

    // ── 龙魂（神赵云）：两张♥当【桃】使用，回复值 +1 ──
    if (action === 'peach' && !data.cardId && (data.cardIds ?? []).length === 2) {
        if (!hasSkill(targetGeneral, 'zhaoyun_shen_longhun')) return { error: '你没有此技能' }
        const pair = resolveLonghunPairCards(targetGeneral, data.cardIds, CardSuit.HEART)
        if ('error' in pair) return pair
        for (const card of pair.cards) {
            if (blockedByQianxi(targetGeneral, card)) return { error: '【潜袭】：不能使用该颜色的手牌' }
        }
        const pairIds = pair.cards.map(c => c.id)
        if (maybeSimayiWanshaCancel(state, targetGeneral, dyingGeneral, pending, {
            key: 'longhun:' + pairIds.join('+'), resumeAction: 'peach', resumeCardIds: pairIds,
            realCard: true, skillLabel: '龙魂',
        })) return
        for (const card of pair.cards) {
            const idx = targetGeneral.hand.findIndex(c => c.id === card.id)
            if (idx >= 0) targetGeneral.hand.splice(idx, 1)
            enterDiscardPile(state, card)
            checkMingzhe(state, targetGeneral, card)
            clearZhenyuOnHandBasic(targetGeneral, String(card.name))
        }
        recoverHp(state, dyingGeneral, 2); if (dyingGeneral.hp > 0) triggerJuejing(state, dyingGeneral, 'leave')
        markBasicUsed(targetGeneral, BasicCardName.PEACH)
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【龙魂】，将${cardFullName(pair.cards[0])}、${cardFullName(pair.cards[1])}当【桃】使用（回复值+1），【${getGeneralName(dyingGeneral)}】回复至 ${dyingGeneral.hp}/${dyingGeneral.maxHp}`)
        if (dyingGeneral.hp > 0) {
            maybeHuatuoJiePuji(state, targetGeneral, dyingGeneral)
            state.pendingResponseQueue.shift()
            if (ctx.dyingFromDamage !== false) triggerDamagePassiveSkills(state, attacker, dyingGeneral, ctx.damageCardId, ctx.damageAmount ?? 1, ctx.damageFlippedAt)
        } else {
            ctx.neededHp = 1 - dyingGeneral.hp
        }
        return
    }

    if (action === 'peach' && data.cardId) {
        // 使用桃
        const cardIdx = targetGeneral.hand.findIndex(c => c.id === data.cardId)
        if (cardIdx === -1) return { error: '手牌中找不到此牌' }
        const card = targetGeneral.hand[cardIdx]
        const isWineSave = card.name === BasicCardName.WINE && targetGeneral === dyingGeneral
        const lhHeartSave = hasSkill(targetGeneral, 'zhaoyun_shen_longhun') && card.suit === CardSuit.HEART
        const mdPeachSave = hasSkill(targetGeneral, 'zhaoyun_mou_longdan')
            && zhaoyunMouLongdanCan(targetGeneral, card, String(BasicCardName.PEACH))
        const mdWineSave = targetGeneral === dyingGeneral && hasSkill(targetGeneral, 'zhaoyun_mou_longdan')
            && zhaoyunMouLongdanCan(targetGeneral, card, String(BasicCardName.WINE))
        if (card.name !== BasicCardName.PEACH && !isWineSave && !lhHeartSave && !mdPeachSave && !mdWineSave) {
            return { error: '此牌不是【桃】' }
        }
        const mdSaveOutput = mdPeachSave ? BasicCardName.PEACH : mdWineSave ? BasicCardName.WINE : undefined
        if (blockedByQianxi(targetGeneral, card)) return { error: '【潜袭】：不能使用该颜色的手牌' }
        if (maybeSimayiWanshaCancel(state, targetGeneral, dyingGeneral, pending, {
            key: card.id, resumeAction: 'peach', resumeCardId: card.id, realCard: true,
            skillLabel: lhHeartSave && card.name !== BasicCardName.PEACH ? '龙魂'
                : mdSaveOutput ? '龙胆' : undefined,
        })) return
        targetGeneral.hand.splice(cardIdx, 1)
        enterDiscardPile(state, card)
        if (mdSaveOutput) consumeZhaoyunMouLongdan(state, targetGeneral, card, String(mdSaveOutput))
        checkMingzhe(state, targetGeneral, card)
        recoverHp(state, dyingGeneral, 1); if (dyingGeneral.hp > 0) triggerJuejing(state, dyingGeneral, 'leave')
        markBasicUsed(targetGeneral, isWineSave || mdWineSave ? BasicCardName.WINE : BasicCardName.PEACH)
        clearZhenyuOnHandBasic(targetGeneral, String(card.name))
        addLog(state, `【${getGeneralName(targetGeneral)}】${lhHeartSave && card.name !== BasicCardName.PEACH
            ? `发动【龙魂】，将${cardFullName(card)}当【桃】使用`
            : mdSaveOutput
                ? `发动【龙胆】，将${cardFullName(card)}当【${mdWineSave ? '酒' : '桃'}】使用`
                : `使用【${isWineSave ? '酒' : '桃'}】`}，【${getGeneralName(dyingGeneral)}】回复至 ${dyingGeneral.hp}/${dyingGeneral.maxHp}`)
        if (dyingGeneral.hp > 0) {
            // 普济（界华佗）：对本方/他人用【桃】救活后，令其选择重铸 / 展示手牌
            maybeHuatuoJiePuji(state, targetGeneral, dyingGeneral)
            state.pendingResponseQueue.shift()
            // 被救活后触发受伤被动技能
            if (ctx.dyingFromDamage !== false) triggerDamagePassiveSkills(state, attacker, dyingGeneral, ctx.damageCardId, ctx.damageAmount ?? 1, ctx.damageFlippedAt)
        } else {
            // 还需要更多桃
            ctx.neededHp = 1 - dyingGeneral.hp
        }
        return
    }

    if (action === 'huomo') {
        // 活墨（钟繇）：将一张黑色非基本牌置于牌堆顶，视为使用【桃】（自救也可用【酒】）
        if (!hasSkill(targetGeneral, 'zhongyao_huomo')) return { error: '你没有【活墨】' }
        if (!data.cardId) return { error: '请选择一张黑色非基本牌' }
        const hmIdx = targetGeneral.hand.findIndex(c => c.id === data.cardId)
        if (hmIdx === -1) return { error: '手牌中找不到此牌' }
        const hmCard = targetGeneral.hand[hmIdx]
        const hmBlack = hmCard.suit === CardSuit.SPADE || hmCard.suit === CardSuit.CLUB
        if (hmCard.category === CardCategory.BASIC || !hmBlack) {
            return { error: '【活墨】须将一张黑色非基本牌置于牌堆顶' }
        }
        const hmCandidates = targetGeneral === dyingGeneral
            ? [BasicCardName.PEACH, BasicCardName.WINE]
            : [BasicCardName.PEACH]
        const hmName = hmCandidates.find(n => !(targetGeneral.basicUsedThisTurn ?? []).includes(n))
        if (!hmName) return { error: '【活墨】本回合已经使用过【桃】与【酒】' }
        if (blockedByQianxi(targetGeneral, hmCard)) return { error: '【潜袭】：不能使用该颜色的手牌' }
        if (maybeSimayiWanshaCancel(state, targetGeneral, dyingGeneral, pending, {
            key: 'huomo:' + hmCard.id, resumeAction: 'huomo', resumeCardId: hmCard.id,
            realCard: false, skillLabel: '活墨',
        })) return
        targetGeneral.hand.splice(hmIdx, 1)
        state.deck.unshift(hmCard)
        markBasicUsed(targetGeneral, hmName)
        recoverHp(state, dyingGeneral, 1); if (dyingGeneral.hp > 0) triggerJuejing(state, dyingGeneral, 'leave')
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【活墨】，将${cardFullName(hmCard)}置于牌堆顶，视为使用【${cardDisplayName({ name: hmName })}】，【${getGeneralName(dyingGeneral)}】回复至 ${dyingGeneral.hp}/${dyingGeneral.maxHp}`)
        if (dyingGeneral.hp > 0) {
            state.pendingResponseQueue.shift()
            if (ctx.dyingFromDamage !== false) triggerDamagePassiveSkills(state, attacker, dyingGeneral, ctx.damageCardId, ctx.damageAmount ?? 1, ctx.damageFlippedAt)
        } else {
            ctx.neededHp = 1 - dyingGeneral.hp
        }
        return
    }

    if (action === 'lukai_xuanzhu') {
        // 玄注（陆凯·阳）：置一张牌，视为使用【桃】
        if (data.cardId && maybeSimayiWanshaCancel(state, targetGeneral, dyingGeneral, pending, {
            key: 'xuanzhu:' + data.cardId, resumeAction: 'lukai_xuanzhu', resumeCardId: data.cardId,
            realCard: false, skillLabel: '玄注',
        })) return
        const outcome = applyXuanzhuResponse(state, targetGeneral, data.cardId, '桃')
        if (outcome) return outcome
        markBasicUsed(targetGeneral, BasicCardName.PEACH)
        recoverHp(state, dyingGeneral, 1); if (dyingGeneral.hp > 0) triggerJuejing(state, dyingGeneral, 'leave')
        addLog(state, `【${getGeneralName(targetGeneral)}】视为使用【桃】，【${getGeneralName(dyingGeneral)}】回复至 ${dyingGeneral.hp}/${dyingGeneral.maxHp}`)
        if (dyingGeneral.hp > 0) {
            state.pendingResponseQueue.shift()
            if (ctx.dyingFromDamage !== false) triggerDamagePassiveSkills(state, attacker, dyingGeneral, ctx.damageCardId, ctx.damageAmount ?? 1, ctx.damageFlippedAt)
        } else {
            ctx.neededHp = 1 - dyingGeneral.hp
        }
        return
    }

    if (action === 'zhenyu_peach') {
        const zyReason = zhenyuBlockedReason(state, targetGeneral)
        if (zyReason) return { error: zyReason }
        const zyChain = pickZhenyuChainTarget(state, targetGeneral)
        if (!zyChain) return { error: '没有未横置的角色' }
        if (maybeSimayiWanshaCancel(state, targetGeneral, dyingGeneral, pending, {
            key: 'zhenyu:' + (ctx.wanshaSkillSeq ?? (ctx.wanshaSkillSeq = ++wanshaUseSeq)),
            resumeAction: 'zhenyu_peach', realCard: false, skillLabel: '镇御',
        })) return
        chainGeneral(state, zyChain, '镇御')
        markZhenyuUsed(state, targetGeneral, BasicCardName.PEACH)
        markBasicUsed(targetGeneral, BasicCardName.PEACH)
        recoverHp(state, dyingGeneral, 1); if (dyingGeneral.hp > 0) triggerJuejing(state, dyingGeneral, 'leave')
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【镇御】，横置【${getGeneralName(zyChain)}】，视为使用【桃】，【${getGeneralName(dyingGeneral)}】回复至 ${dyingGeneral.hp}/${dyingGeneral.maxHp}`)
        if (dyingGeneral.hp > 0) {
            state.pendingResponseQueue.shift()
            if (ctx.dyingFromDamage !== false) triggerDamagePassiveSkills(state, attacker, dyingGeneral, ctx.damageCardId, ctx.damageAmount ?? 1, ctx.damageFlippedAt)
        } else {
            ctx.neededHp = 1 - dyingGeneral.hp
        }
        return
    }

    if (action === 'chunlao') {
        // 醇醪（程普）：移去“醇”，令濒死角色视为使用一张【酒】
        // 界程普：移去 X 张（X 为本轮以此法使用【酒】的次数）
        if (!hasSkill(targetGeneral, 'chengpu_chunlao')) return { error: '你没有【醇醪】' }
        const chunPile = targetGeneral.generalPile ?? []
        if (chunPile.length === 0) return { error: '武将牌上没有“醇”' }
        const jieChunlao = hasSkill(targetGeneral, 'chengpu_jie_chunlao')
        // X 是「本轮」的次数：轮 = roundSerial（每名存活角色各行动一次），不是行动单元大回合 roundNumber
        const nowRound = state.roundSerial ?? 0
        const usedThisRound = jieChunlao && targetGeneral.chunlaoWineRound === nowRound
            ? (targetGeneral.chunlaoWineCount ?? 0) : 0
        const chunCost = jieChunlao ? usedThisRound : 1
        if (jieChunlao && usedThisRound > chunPile.length) {
            return { error: `【醇醪】需移去 ${usedThisRound} 张“醇”，数量不足` }
        }
        const chunRemoved = chunPile.splice(0, chunCost)
        enterDiscardPile(state, ...chunRemoved)
        if (jieChunlao) {
            targetGeneral.chunlaoWineRound = nowRound
            targetGeneral.chunlaoWineCount = usedThisRound + 1
        }
        recoverHp(state, dyingGeneral, 1); if (dyingGeneral.hp > 0) triggerJuejing(state, dyingGeneral, 'leave')
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【醇醪】，移去${chunRemoved.length}张“醇”，【${getGeneralName(dyingGeneral)}】视为使用一张【酒】`)
        if (dyingGeneral.hp > 0) {
            state.pendingResponseQueue.shift()
            if (ctx.dyingFromDamage !== false) triggerDamagePassiveSkills(state, attacker, dyingGeneral, ctx.damageCardId, ctx.damageAmount ?? 1, ctx.damageFlippedAt)
        } else {
            ctx.neededHp = 1 - dyingGeneral.hp
        }
        return
    }

    if (action === 'jiuzhu') {
        // 赵云救主：失去1血弃1牌（手牌或装备），救回濒死角色
        if (!hasSkill(targetGeneral, 'zhaoyun_jiuzhu')) return { error: '你没有【救主】技能' }
        if (targetGeneral === dyingGeneral) return { error: '不能对自己使用救主' }
        if (targetGeneral.faction !== dyingGeneral.faction) return { error: '只能救己方角色' }
        if (targetGeneral.hp <= 1) return { error: '体力不足（需>1）' }
        const totalCards = targetGeneral.hand.length + Object.values(targetGeneral.equip).filter(Boolean).length
        if (totalCards === 0) return { error: '没有牌可弃' }
        // 弃1张牌（手牌或装备）
        if (!data.cardId) return { error: '请选择一张牌弃置' }
        const removed = removeCardFromHandOrEquip(state, targetGeneral, data.cardId)
        if ('error' in removed) return removed
        recoverHp(state, dyingGeneral, 1)
        addLog(state, `【${getGeneralName(targetGeneral)}】发动【救主】，弃1牌，救回【${getGeneralName(dyingGeneral)}】`)
        loseHp(state, targetGeneral, 1)
        state.pendingResponseQueue.shift()
        // 被救活后触发受伤被动技能
        if (ctx.dyingFromDamage !== false) triggerDamagePassiveSkills(state, attacker, dyingGeneral, ctx.damageCardId, ctx.damageAmount ?? 1, ctx.damageFlippedAt)
        return
    }

    if (action === 'jijiu' && data.cardId) {
        // 华佗急救：红色牌当桃（支持手牌和装备牌）
        if (!hasSkill(targetGeneral, 'huatuo_jijiu')) return { error: '你没有【急救】技能' }
        // 规则：急救只能在回合外使用。回合内（华佗即当前回合角色）兜底拒绝，
        // 不返回 error（避免调用方重试造成卡死），而是回退到下方的「放弃」逻辑
        const activeGeneral = getActiveGeneral(state)
        if (activeGeneral === targetGeneral) {
            addLog(state, `【${getGeneralName(targetGeneral)}】回合内不能发动【急救】，视为放弃救援`)
        } else {
            const card = findCardInHandOrEquip(targetGeneral, data.cardId)
            if (!card) return { error: '找不到此牌' }
            if (card.suit !== CardSuit.HEART && card.suit !== CardSuit.DIAMOND) return { error: '急救需要红色牌' }
            if (maybeSimayiWanshaCancel(state, targetGeneral, dyingGeneral, pending, {
                key: 'jijiu:' + card.id, resumeAction: 'jijiu', resumeCardId: card.id,
                realCard: false, skillLabel: '急救',
            })) return
            removeCardFromHandOrEquip(state, targetGeneral, data.cardId)
            recoverHp(state, dyingGeneral, 1); if (dyingGeneral.hp > 0) triggerJuejing(state, dyingGeneral, 'leave')
            addLog(state, `【${getGeneralName(targetGeneral)}】发动【急救】，【${getGeneralName(dyingGeneral)}】回复至 ${dyingGeneral.hp}/${dyingGeneral.maxHp}`)
            if (dyingGeneral.hp > 0) {
                // 普济（界华佗）：【急救】当【桃】救活他人后同样触发
                maybeHuatuoJiePuji(state, targetGeneral, dyingGeneral)
                state.pendingResponseQueue.shift()
                // 被救活后触发受伤被动技能
                if (ctx.dyingFromDamage !== false) triggerDamagePassiveSkills(state, attacker, dyingGeneral, ctx.damageCardId, ctx.damageAmount ?? 1, ctx.damageFlippedAt)
            }
            return
        }
    }

    // 全部跳过：不再逐个询问，直接判定阵亡
    if (action === 'skip_all') {
        ctx.remainingAskers.length = 0
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(dyingGeneral)}】无人救援`)
        if (!runDyingDeathInterceptHooks(state, dyingGeneral)) handleDeath(state, attacker, dyingGeneral)
        return
    }

    // 公开的“放弃救援”：本人拒救几乎能确定没有桃/酒；拒救队友则可能是在等更便宜的队友出桃
    if (dyingGeneral.hp <= 0) {
        noteDecline(state, state.generals.indexOf(targetGeneral), 'peach',
            targetGeneral === dyingGeneral ? 0.85 : 0.35)
    }

    // 跳过 → 轮转到下一个角色
    if (ctx.remainingAskers.length > 0) {
        const nextAskerIdx = ctx.remainingAskers.shift()!
        // 换成新对象：调用方靠对象身份判断这一步是否真的推进了（原地改下标会被当成卡死）
        state.pendingResponseQueue.shift()
        state.pendingResponseQueue.unshift({
            type: ResponseType.PEACH_SAVE_ASK,
            targetGeneralIndex: nextAskerIdx,
            context: { ...pendingCtx(pending) },
        })
        addLog(state, `请【${getGeneralName(state.generals[nextAskerIdx])}】选择是否使用【桃】救援【${getGeneralName(dyingGeneral)}】`)
    } else {
        // 全部跳过 → 死亡
        state.pendingResponseQueue.shift()
        if (!runDyingDeathInterceptHooks(state, dyingGeneral)) handleDeath(state, attacker, dyingGeneral)
    }
    return
}

/** 极略·完杀：神司马懿自己决定是否花 1 枚“忍”取消这张【桃】；放弃就把原求桃询问接着按原分支结算 */
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'simayi_shen_wansha', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const useKey = ctx.wanshaUseKey as string | undefined
    const resumeAction = ctx.wanshaResumeAction as string | undefined
    const userIdx = ctx.wanshaUserIndex as number | undefined
    const dyingIdx = ctx.wanshaDyingIndex as number | undefined
    if (!useKey || !resumeAction || userIdx === undefined || dyingIdx === undefined) return
    state.pendingResponseQueue.shift()
    const ask = state.pendingResponseQueue.find(p => p.type === ResponseType.PEACH_SAVE_ASK
        && p.targetGeneralIndex === userIdx)
    const user = state.generals[userIdx]
    const dying = state.generals[dyingIdx]
    if (!ask || !user?.alive || !dying) return
    // 标记这次“用桃”已经问过：续跑时不再弹第二次
    pendingCtx(ask).simayiWanshaCheckedKey = useKey
    if (String(data.action) === 'cancel') {
        const marks = renjieMarksOf(general)
        if (marks <= 0) {
            addLog(state, `【${getGeneralName(general)}】【完杀】没有“忍”，无法取消`)
            return
        }
        spendRenjie(state, general)
        if (ctx.wanshaRealCard) {
            const resumeIds = [
                ...((ctx.wanshaResumeCardIds as string[] | undefined) ?? []),
                ...(ctx.wanshaResumeCardId ? [ctx.wanshaResumeCardId as string] : []),
            ]
            for (const cardId of resumeIds) {
                const i = user.hand.findIndex(c => c.id === cardId)
                if (i >= 0) {
                    const card = user.hand.splice(i, 1)[0]
                    enterDiscardPile(state, card)
                }
            }
        }
        addLog(state, `【${getGeneralName(general)}】【完杀】移去1枚“忍”，取消【${getGeneralName(user)}】的【桃】`)
        return
    }
    respondPeachSaveAsk(state, user, ask, {
        action: resumeAction,
        cardId: ctx.wanshaResumeCardId as string | undefined,
        cardIds: ctx.wanshaResumeCardIds as string[] | undefined,
    } as IntentRespond)
}) as ResponseHandler)

/**
 * 调虎离山逐个目标推进：当前目标结算（applyCurrent=true）或已被无懈/奋威抵消（false）后，
 * 对剩余每个目标各开一次无懈可击窗口；全部处理完后使用者摸一张牌。
 */
export function advanceDiaohuSequence(state: GameState, effect: DeferredTrickEffect, applyCurrent: boolean): void {
    const user = state.generals[effect.userIndex]
    const queue = (effect.extra?.targetIndices ?? [effect.targetIndex]).filter((i): i is number => typeof i === 'number')
    let rest = queue
    if (rest[0] === effect.targetIndex) {
        if (applyCurrent) {
            const t = state.generals[effect.targetIndex]
            if (t && t.alive && t !== user && !t.diaohuShadow) {
                t.diaohuShadow = true
                addLog(state, `【${getGeneralName(user)}】【调虎离山】令【${getGeneralName(t)}】暂时离场，不计入距离和座次`)
            }
        }
        rest = rest.slice(1)
    }
    if (rest.length > 0) {
        const next = rest[0]
        const nextEffect: DeferredTrickEffect = {
            ...effect,
            targetIndex: next,
            extra: { ...effect.extra, targetIndices: rest },
        }
        const nextTarget = state.generals[next]
        const opened = pushNegateCheck(
            state,
            TrickCardName.DIAOHU_LISHAN,
            effect.userIndex,
            next,
            nextTarget ? getGeneralName(nextTarget) : '',
            nextEffect,
            undefined,
            effect.extra?.sourceCardId,
            effect.extra?.unavoidable === true,
        )
        if (!opened) executeDeferredTrickEffect(state, nextEffect)
        return
    }
    if (!user?.alive) return
    const drawn = drawCards(state, 1)
    noteDeckDraws(state, drawn, { cause: 'card' })
    user.hand.push(...drawn)
    addLog(state, `【${getGeneralName(user)}】【调虎离山】摸了 ${drawn.length} 张牌`)
    triggerQingjian(state, user)
}

export function executeDeferredTrickEffect(state: GameState, effect: DeferredTrickEffect): void {
    const user = state.generals[effect.userIndex]
    const target = effect.targetIndex >= 0 ? state.generals[effect.targetIndex] : null

    if (target) triggerJianjiang(state, target, user)

    // 贞烈（王异）：成为其他角色使用普通锦囊牌的目标后，可失去1点体力令此牌无效
    const zhenlieTrickName = effect.extra?.effectLabel ?? ZHENLIE_TRICK_NAMES[effect.type]
    if (target && target.alive && target !== user && zhenlieTrickName
        && (hasSkill(target, 'wangyi_zhenlie') || hasSkill(target, 'wangyi_jie_zhenlie'))
        && !effect.extra?.zhenlieCancelled
        && !effect.extra?.wangyi_zhenlie_declined) {
        const zhenlieJie = hasSkill(target, 'wangyi_jie_zhenlie')
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: effect.targetIndex,
            context: {
                skillId: zhenlieJie ? 'wangyi_jie_zhenlie' : 'wangyi_zhenlie',
                skillName: '贞烈',
                description: zhenlieJie
                    ? `失去1点体力，令【${zhenlieTrickName}】对你无效，然后获得其一张牌或于本回合结束阶段发动“秘计”`
                    : `失去1点体力，令【${zhenlieTrickName}】对你无效，然后弃置来源一张牌`,
                attackerIndex: effect.userIndex,
                wangyi_zhenlie_effect: effect,
            },
        })
        return
    }

    // 舍宴（董允）：此牌对选定目标无效
    const sheyanTrickName = effect.extra?.effectLabel ?? ZHENLIE_TRICK_NAMES[effect.type]
    if (target && sheyanTrickName && target.sheyanTrick
        && target.sheyanTrick.name === sheyanTrickName
        && target.sheyanTrick.turn === (state.turnSerial ?? 0)) {
        target.sheyanTrick = undefined
        addLog(state, `【${getGeneralName(target)}】受到【舍宴】影响，${cardDisplayName({ name: sheyanTrickName })}对其无效`)
        return
    }

    // 啖酪（杨修）：成为普通锦囊牌的目标后，若不是唯一目标，可摸一张并令此牌对其无效
    const danlaoCardId = effect.extra?.sourceCardId
        ?? effect.extra?.duelCardId
        ?? effect.extra?.fireAttackCardId
    const danlaoCard = danlaoCardId
        ? (findCardAnywhere(state, danlaoCardId) ?? virtualCardRegistry.get(danlaoCardId))
        : undefined
    if (maybeDanlaoDeferredTrick(state, effect, danlaoCard)) return

    switch (effect.type) {
        case 'far_reach': {
            if (target && target.alive) {
                const tDrawn = drawForGeneral(state, target, 1)
                target.hand.push(...tDrawn)
                addLog(state, `【${getGeneralName(target)}】因【远交近攻】摸了 ${tDrawn.length} 张牌`)
            }
            if (user.alive) {
                const uDrawn = drawForGeneral(state, user, 3)
                user.hand.push(...uDrawn)
                addLog(state, `【${getGeneralName(user)}】【远交近攻】摸了 ${uDrawn.length} 张牌`)
            }
            break
        }
        case 'candle': {
            const top = state.deck.splice(0, Math.min(2, state.deck.length))
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_GUANXING_ARRANGE,
                targetGeneralIndex: effect.userIndex,
                context: { guanxingCards: top, mode: 'busuan' },
            })
            addLog(state, `【${getGeneralName(user)}】【洞烛先机】卜算 ${top.length} 张牌`)
            break
        }
        case 'draw_two': {
            const drawCount = drawTwoCount(state, user)
            const drewExtra = drawCount > 2
            const drawn = drawCards(state, drawCount)
            noteDeckDraws(state, drawn, { cause: 'card' })
            user.hand.push(...drawn)
            addLog(state, `【${getGeneralName(user)}】【无中生有】摸了 ${drawCount} 张牌${drewExtra ? '（对方人多，额外+1）' : ''}`)
            triggerQingjian(state, user)
            break
        }
        case 'dismantle': {
            if (target && target.alive) {
                // 「区域里有牌」含判定区：只有一张【乐不思蜀】在判定区时也能拆
                const totalCards = target.hand.length + target.judgeZone.length +
                    Object.values(target.equip).filter(e => e != null).length
                if (totalCards > 0) {
                    state.pendingResponseQueue.unshift({
                        type: ResponseType.TRICK_TARGET_CARD_PICK,
                        targetGeneralIndex: effect.userIndex,
                        context: {
                            trickType: 'dismantle',
                            targetIndex: effect.targetIndex,
                        },
                    })
                }
            }
            break
        }
        case 'steal': {
            if (target && target.alive) {
                // 顺手牵羊是「获得其区域内的一张牌」：区域含判定区
                const totalCards = target.hand.length + target.judgeZone.length +
                    Object.values(target.equip).filter(e => e != null).length
                if (totalCards > 0) {
                    state.pendingResponseQueue.unshift({
                        type: ResponseType.TRICK_TARGET_CARD_PICK,
                        targetGeneralIndex: effect.userIndex,
                        context: {
                            trickType: 'steal',
                            targetIndex: effect.targetIndex,
                        },
                    })
                }
            }
            // 辟奇（闪邓艾）：此牌结算结束后，再视为对原目标及一名如此做的角色使用【杀】。
            // 排在选牌询问之后（push），让顺手牵羊先结算完
            if (user?.alive && hasSkill(user, 'dengai_shan_piqi') && user.piqiPending) {
                user.piqiPending = false
                const extra = user.piqiResponder !== undefined && user.piqiResponder !== effect.targetIndex
                    ? [user.piqiResponder] : []
                user.piqiResponder = undefined
                state.pendingResponseQueue.push({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: effect.userIndex,
                    context: {
                        skillId: 'dengai_shan_piqi_slash',
                        skillName: '辟奇',
                        description: '视为对原目标及一名以此法打出【闪】的角色使用【杀】',
                        autoExecute: true,
                        dengai_shan_piqi_target: effect.targetIndex,
                        dengai_shan_piqi_extra: extra,
                    },
                })
            }
            break
        }
        case 'duel': {
            if (target && target.alive) {
                // 不能被响应（如问计）：目标不能打出【杀】响应【决斗】，直接结算伤害
                if (effect.extra?.unavoidable) {
                    addLog(state, `【${getGeneralName(user)}】的【决斗】不能被响应，【${getGeneralName(target)}】直接受到1点伤害`)
                    dealDamage(state, user, target, 1, effect.extra?.duelCardId)
                    break
                }
                // 伏骑（麹义）：距离为1的目标不能打出【杀】响应，直接结算伤害
                if (fuqiBlocksResponse(state, effect.userIndex, effect.targetIndex)) {
                    addLog(state, `【${getGeneralName(user)}】发动【伏骑】，【${getGeneralName(target)}】不能响应【决斗】`)
                    dealDamage(state, user, target, 1, effect.extra?.duelCardId)
                    break
                }
                const requiredAttacks = hasWushuangSkill(user) ? 2 : 1
                state.pendingResponseQueue.unshift({
                    type: ResponseType.ATTACK_DUEL,
                    targetGeneralIndex: effect.targetIndex,
                    context: {
                        initiatorGeneralIndex: effect.userIndex,
                        duelTargetIndex: effect.targetIndex,
                        requiredAttacks,
                        attacksReceived: 0,
                        duelCardId: effect.extra?.duelCardId,
                        zhanjueUserIndex: effect.extra?.zhanjueUserIndex,
                    },
                })
                addLog(state, `【${getGeneralName(user)}】对【${getGeneralName(target)}】发起【决斗】`)
                // 却敌（文鸯）：决斗指定唯一目标后（放在出杀响应之前询问）
                maybeWenyangQuedi(state, user, effect.extra?.duelCardId, target, 'duel')
            }
            break
        }
        case 'borrow_sword': {
            if (target && target.alive) {
                const killTargetIndex = effect.extra?.killTargetIndex as number
                state.pendingResponseQueue.unshift({
                    type: ResponseType.BORROW_SWORD_RESPONSE,
                    targetGeneralIndex: effect.targetIndex,
                    context: {
                        userIndex: effect.userIndex,
                        killTargetIndex,
                    },
                })
            }
            break
        }
        case 'iron_chain': {
            const idxs = ((effect.extra?.targetIndices as number[]) ?? [effect.targetIndex])
                .filter(idx => !(danlaoCard && danlaoInvalid(danlaoCard, idx)))
            if (idxs.length === 0) break
            const chained: GeneralInstance[] = []
            for (const idx of idxs) {
                const chainedTarget = state.generals[idx]
                if (!chainedTarget || !chainedTarget.alive) continue
                chained.push(chainedTarget)
                if (chainedTarget.chained) {
                    tryResetChain(state, chainedTarget, '铁索连环')
                } else {
                    chainGeneral(state, chainedTarget, '铁索连环')
                }
            }
            // 模式层可在结算后追加横置目标（爬塔战法：铁索横江）
            applyIronChainHooks(state, user, chained)
            break
        }
        case 'fire_attack': {
            const target = state.generals[effect.targetIndex]
            if (!target || !target.alive) break
            if (target.hand.length === 0) {
                addLog(state, `【${getGeneralName(target)}】没有手牌，【火攻】未造成伤害`)
                break
            }
            state.pendingResponseQueue.unshift({
                type: ResponseType.FIRE_ATTACK_SHOW,
                targetGeneralIndex: effect.targetIndex,
                context: {
                    stage: 'show',
                    userIndex: effect.userIndex,
                    fireAttackCardId: effect.extra?.fireAttackCardId,
                },
            })
            break
        }
        // ── 爬塔模式专属锦囊 ──
        case 'binglin': {
            if (!target || !target.alive) break
            startBinglin(state, user, effect.targetIndex)
            break
        }
        case 'chuyi': {
            if (!target || !target.alive) break
            if (target.hand.length === 0) {
                addLog(state, `【${getGeneralName(target)}】没有手牌，【出其不意】未造成伤害`)
                break
            }
            // 手牌不可见：随机展示一张（等价于使用者随机点一张）
            const chuyiShown = target.hand[randomInt(target.hand.length)]
            addLog(state, `【${getGeneralName(user)}】【出其不意】展示了【${getGeneralName(target)}】的${cardFullName(chuyiShown)}`)
            const trickSuit = effect.extra?.trickSuit as CardSuit | undefined
            if (trickSuit && chuyiShown.suit !== trickSuit) {
                dealDamage(state, user, target, 1, effect.extra?.sourceCardId as string | undefined)
            } else {
                addLog(state, `花色相同，【出其不意】未造成伤害`)
            }
            break
        }
        case 'shushang': {
            const candidates = shushangCandidates(user)
            if (candidates.length === 0) {
                addLog(state, `【${getGeneralName(user)}】【树上开花】没有牌可弃置`)
                break
            }
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_PICK_CARD,
                targetGeneralIndex: effect.userIndex,
                context: {
                    skillId: 'rogue_shushang',
                    skillName: '树上开花',
                    description: '弃置至多两张牌，然后摸等量的牌（弃置装备牌则额外多摸一张）',
                    count: Math.min(2, candidates.length),
                    candidateCardIds: candidates,
                },
            })
            break
        }
        case 'shuiyan': {
            if (!target || !target.alive) break
            const equips = (['weapon', 'armor', 'plus_horse', 'minus_horse'] as const)
                .map(slot => target.equip[slot])
                .filter((c): c is Card => !!c)
            if (equips.length === 0) {
                addLog(state, `【${getGeneralName(target)}】装备区没有牌，【水淹七军】未造成伤害`)
                break
            }
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: effect.targetIndex,
                context: {
                    skillId: 'rogue_shuiyan',
                    skillName: '水淹七军',
                    description: '弃置装备区所有牌，或受到 1 点伤害',
                    sourceGeneralIndex: effect.userIndex,
                    sourceCardId: effect.extra?.sourceCardId,
                    // 文本是二选一，没有"不发动"：mandatory 让界面不渲染「放弃」
                    mandatory: true,
                    options: [
                        { action: 'discard_equips', label: `弃置装备区的${equips.length}张牌` },
                        { action: 'take_damage', label: '受到 1 点伤害' },
                    ],
                },
            })
            break
        }
        case 'chenhuo': {
            if (!target || !target.alive) break
            if (target.hand.length === 0) {
                addLog(state, `【${getGeneralName(target)}】没有手牌，【趁火打劫】未造成伤害`)
                break
            }
            const chenhuoShown = target.hand[randomInt(target.hand.length)]
            addLog(state, `【${getGeneralName(user)}】【趁火打劫】展示了【${getGeneralName(target)}】的${cardFullName(chenhuoShown)}`)
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: effect.targetIndex,
                context: {
                    skillId: 'rogue_chenhuo',
                    skillName: '趁火打劫',
                    description: `将被展示的${cardFullName(chenhuoShown)}交给【${getGeneralName(user)}】，或受到 1 点伤害`,
                    sourceGeneralIndex: effect.userIndex,
                    sourceCardId: effect.extra?.sourceCardId,
                    rogue_chenhuo_cardId: chenhuoShown.id,
                    // 二选一，没有"不发动"
                    mandatory: true,
                    options: [
                        { action: 'give', label: `交出${cardFullName(chenhuoShown)}` },
                        { action: 'take_damage', label: '受到 1 点伤害' },
                    ],
                },
            })
            break
        }
        case 'tuixin': {
            if (!target || !target.alive) break
            if (!hasCardInArea(target)) {
                addLog(state, `【${getGeneralName(target)}】区域里没有牌，【推心置腹】无事发生`)
                break
            }
            state.pendingResponseQueue.unshift({
                type: ResponseType.TRICK_TARGET_CARD_PICK,
                targetGeneralIndex: effect.userIndex,
                context: {
                    skillId: 'rogue_tuixin',
                    trickType: 'steal',
                    label: '推心置腹',
                    targetIndex: effect.targetIndex,
                    rogue_tuixin_gained: 0,
                    description: '获得其区域内一张牌（至多两张，可放弃）',
                },
            })
            break
        }
        case 'mantian': {
            // 瞒天过海（董昭）：取一张 → 交一张，逐个目标进行；被【啖酪】判无效的目标直接跳过
            const allTargets = [effect.targetIndex, ...(effect.extra?.mantianRest ?? [])]
            const kept = allTargets.filter(idx => idx >= 0 && !(danlaoCard && danlaoInvalid(danlaoCard, idx)))
            if (kept.length > 0) executeDeferredMantian(state, user, kept[0], kept.slice(1))
            break
        }
        case 'diaohu': {
            // 调虎离山：逐目标各开一次无懈窗口；当前目标结算/被抵消/被啖酪无效后推进下一个，全部结束后摸一张牌
            advanceDiaohuSequence(state, effect, !(danlaoCard && danlaoInvalid(danlaoCard, effect.targetIndex)))
            break
        }
        case 'yiyi': {
            // 以逸待劳：己方所有目标逐个摸两张牌并弃置两张牌；被【啖酪】判无效的目标跳过
            const targetIndices = (effect.extra?.targetIndices ?? (effect.targetIndex >= 0 ? [effect.targetIndex] : []))
                .filter(idx => !(danlaoCard && danlaoInvalid(danlaoCard, idx)))
            if (targetIndices.length > 0) startYiyiSequence(state, effect.userIndex, targetIndices, 0)
            break
        }
        default: {
            // 其余延迟锦囊：目标被【啖酪】判为无效时直接跳过结算
            if (danlaoCard && effect.targetIndex >= 0 && danlaoInvalid(danlaoCard, effect.targetIndex)) break
        }
    }
}

