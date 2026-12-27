/**
 * 技能发动确认的引擎侧结算（`handleSkillActivateConfirm`，含支付与取消）与迷途归属判断。
 */
import { maybeShengzhiAfterSkill, resolveFunan } from './respond-tail'
import { confirmCaseSunceJiangJie, confirmCaseFuhuanghouSpMituPindian, confirmCaseFuhuanghouSpQianliu, confirmCaseFuhuanghouSpQianliuGain, confirmCaseHanhaoshihuanShenduan, confirmCaseHanhaoshihuanYonglue, confirmCaseZhaoyunShanZhendanDraw, confirmCaseZhaoyunShanLonglin, confirmCaseZhaoyunShanLonglinDuel, confirmCaseCaoangKangkai, confirmCaseCaoangKangkaiUse, confirmCaseQinmiJianzheng, confirmCaseQinmiZhuanduiAtk, confirmCaseQinmiZhuanduiDef, confirmCaseKanzeXiashu, confirmCaseDoudizhuFeiyang, confirmCaseHuanleFeiyang, confirmCaseXunyuJieming, confirmCaseXunyuJiemingDraw, confirmCaseWujingHeji, confirmCaseChenqunFaen, confirmCaseCaorenMouJieweiFront, confirmCaseXiahouyuanShebian, confirmCaseZhurongLierend, confirmCaseSunjianWulie, confirmCaseBulianshiZhuiyi, confirmCaseBulianshiZhuiyiDie, confirmCaseZhoufangYoudi, confirmCaseYangzhongKudu, confirmCaseXuezongJiexun, confirmCaseYanliangShuangxiong, confirmCaseLusuHaoshi, confirmCaseZhoufeiKongsheng, confirmCaseCaocaoJianxiong, confirmCaseSimayiFankui, confirmCaseGuojiaYiji, confirmCaseCaoxingLiushiPenalty, confirmCaseXiahoudunGanglie, confirmCaseZhangjiaoJieLeiji, confirmCaseXiahoudunJingGanglie, confirmCaseMachaoTieqi, confirmCaseMachaoJieTieqi, confirmCaseMachaoMouTieqi, confirmCaseWangyiZhenlie, confirmCaseWangyiMiji, confirmCaseWangjiQizhi, confirmCaseWangjiJinqu, confirmCaseLuxunJieLianying, confirmCaseHuangquanJianji, confirmCaseXuchuJieLuoyi, confirmCaseSunshangxiangXiaoji, confirmCaseTaishiciHanzhan, confirmCaseTaishiciHanzhanGain, confirmCaseZhangfeiTishen, confirmCaseDengaiTuntian, confirmCaseSpSunshangxiangLiangzhu, confirmCaseLuxunJieQianxun, confirmCaseSunqianQianya, confirmCaseLidianWangxi, confirmCaseLidianJieWangxi, confirmCaseXunyouZhiyu, confirmCaseLitongTuifeng, confirmCaseYanyanJuzhan, confirmCaseYanyanJieJuzhan, confirmCaseGanningJieFenwei, finishFenweiExtraSettle, confirmCaseXuyouShicai, confirmCaseGuotuJigong, confirmCaseLujiZhenglun, confirmCaseXiahoushiQiaoshi, confirmCaseMasuZhiman, confirmCaseCaifurenQieting, confirmCaseJushouJianying, confirmCaseGuanqiujianHongju, confirmCaseYuejinXiaoguo, confirmCaseDiaochanBiyue, confirmCaseZhangheSpZhouxuan, confirmCaseZumaoYinbing, confirmCaseMadaiQianxi, confirmCaseLidianXunxun, confirmCaseLingtongXuanfeng, confirmCasePangdeJianchu, confirmCaseCaifurenXianzhou, confirmCaseYuejinXiaoguoApply, confirmCaseChengongMingce, confirmCaseFuwanMoukui, confirmCaseZhenjiLuoshenContinue, confirmCaseZhugejinMingzhe, confirmCaseZhugejinHongyuan, confirmCaseZhugejinJieHongyuan, confirmCaseJiangweiZhijiChoice, confirmCaseXiaoqiaoTianxiang, confirmCaseFazhengJieXuanhuo, confirmCaseXiahouyuanShensu1, confirmCaseXiahouyuanShensu2, confirmCaseEquipGreenDragon, confirmCaseEquipIceSword, confirmCaseEquipStoneAxe, confirmCaseEquipDoubleSwords, confirmCaseEquipZhuqueChain, confirmCaseEquipKylinBow, confirmCaseEquipKylinBowAuto, confirmCaseKuailiangJiandjiang, confirmCaseZhoufeiLiangyinOut, confirmCaseZhoufeiLiangyinIn, confirmCaseXiahoudunQingjian, confirmCaseGuohuaiJingce, confirmCaseZhuhuanFenliDraw, confirmCaseZhuhuanFenliAction, confirmCaseZhuhuanFenliDiscard, confirmCaseZhugezhanZuilun, confirmCaseZhangxiuCongjian, confirmCaseCaochongChengxiang, confirmCaseCaoruiHuituo, confirmCaseZhonghuiQuanji, confirmCaseZhangchunhuaShangshi, confirmCaseZhangsongQiangshi, confirmCaseFuhuanghouZhuikong, confirmCaseCaochongRenxin, confirmCaseQinlangSpJinjin, confirmCaseZhaoyunZhaduo, confirmCaseLiufengXiansi, confirmCaseZhangheQiaobian, confirmCaseLiufengXiansiUse } from './respond-confirm-cases'
import { GameState, GeneralInstance, Card, TurnPhase, ResponseType, PendingResponse, BasicCardName, TrickCardName, TrickType, EquipSlot, CardSuit, IntentRespond, CardCategory, EquipmentCardName, SkillType } from 'sgsoffline-shared'
import { addLog, getActiveGeneral, getAttackRange, getHandLimit, maybeChunlaoPickup } from '../game-state'
import { drawCards, ensureDeck } from '../deck'
import { cardDisplayName, cardFullName, hasBaguaArmor, suitSymbol, SUIT_SYMBOL, valueName } from '../card-utils'
import '../card-name-length'
import { getGeneralById, getGeneralName, getSkillDefById, skillBaseId } from '../generals'
import '../position-score'
import { rememberCards } from '../ai-memory'
import { noteDecline } from '../public-events'
import { randomInt } from '../rng'
import { consumeSkillUse, skillUseBlocked } from '../skill-limit'
import { noteDeckDraws, noteSkillUsed } from '../combat-stats'
import '../general-metrics'
import { resolveTargets, resolveSkillResponse, registerSkillResponse, getSkillOption } from '../skill-registry'
import { skillBlockedReason } from '../skill-state'
import { pendingCtx, PendingContext } from '../pending-context'
import '../legal-actions'
import { applyTianbianTopCard, autoPindian, pindianPoolOf, resolvePindian, resumePindianAfterTianbian } from './pindian'
import '../transient-marks'
import '../damage-opts'
import '../negate'
import { applySlashDodgedHooks } from '../rule-hooks'
import { continueTurnFromJudge, continueFromPrepPhase, finishTurn, beginActionPhase, advanceAfterTurn, resolveDufeng, swapQingzhongHands, resolveXiaoguo, continueAfterYanyu, continueAfterZhouxuan, finishJudgePhaseAndContinue, enterDiscardPhaseOrSkip, resumeShuomengPhase } from '../turn-manager'
import { GOUDE_DISCARD_HAND, applyFieldMove, changeMaxHp, discardCardsOf, cardCategoryLabel, cardKeepValue, checkTuntian, clearEquipSlot, currentPhaseKey, currentRound, detachCardFromHandOrEquip, equipCardsOf, findCardAnywhere, findCardInHandOrEquip, hasSkill, indexOfGeneral, markGoude, movableFieldCards, noteFenjiActiveLoss, recoverHp, renjieMarksOf, spendRenjie, triggerLianying, triggerXiaoji, tryResetChain, pushReplacedEquip, virtualCardRegistry, clearZhenyuOnHandBasic, limuNoLimit, markZhenyuUsed, pickZhenyuChainTarget, xianzhenIgnoresArmor, zhenyuBlockedReason } from './base'
import { askChooseTarget, askSkill, chainGeneral, checkMingzhe, dealDamage, drawForGeneral, loseHp, maybeWeishuDiscard, maybeZongxuan, removeCardFromHandOrEquip, resolvePangtongNiepan, triggerNishou } from './damage'
import './damage'
import './damage'
import './dying'
import { markDaili, noteExpansionCardUsed, settleJiewuShow, settleJiewuTop } from './expansion-cards'
import { handleDuelResponse } from './duel-response'
import { performSkillJudge, maybeTriggerLeiji } from './judge'
import { handleDodgeResponse, isCardUsableAsDodge, jianECannotNegate, markJianENegate } from './dodge-response'
import { AUTO_EXECUTE_HANDLERS } from './auto-execute'
import './card-use'
import './skill-packs-load'
import '../turn-phase-flow'
import { wanshaSpAllowsSlash } from './jiaxu-sp-skills'
// 侧效应导入：SP蒋干的「对辩」把拦截钩子挂到 dealDamage 上
// 侧效应导入：卞玥的「庇族」主动技与「无胁」回合结束询问
// 侧效应导入：SP刘备「乘变」的响应处理与延时拼点扣置监听
import './delayed-pindian-start'
import { syncJinfanLing } from './xingganning-skills'
import { applyHuoshou } from './weizi-skills'
import { tianduTrickCandidates } from './guojia-mou-skills'
import './target-registry'
import { triggerChenqunSpFaen } from './sunquan-zhi-skills'
import './responses'
// 选项类技能的第二阶段处理器在 ./options；依赖由这个模块注入，保持 index → options 单向
import './options'
import './responses/card-advantage'
import './responses/control'
import { askPickCard, settleSankuang } from './responses/shared'
import { shefuNegateOnUseWithResume } from './shefu'
import './responses/slash'
import './responses/support'
// 箜声（界周妃）：准备阶段 / 失去或回复体力 / 结束阶段的询问处理器（依赖 card-play，放在此处避免与技能包加载成环）
import './zhoufei-kongsheng'
import { respondSkillFankuiPick, applyQiaobianSkip, respondSkillGuanxingArrange, respondFireAttackShow, respondSkillTuxiChoose, respondJudgeIntervene, respondSkillMijiGive, respondSkillLuanwuResponse, respondSkillShuomengCard } from './respond-simple'
import { handleConfirmDecline, respondTrickTargetCardPick, respondPeachSaveAsk } from './respond-confirm'
// 爬塔模式专属锦囊的响应处理器：注册表是模块级副作用，import 即生效
import { handleNegateRespondImpl, tryAoeVirtualDodge, confirmCaseZhangliaoTuxi, confirmCaseDaqiaoLiuli, applyZhenshanResponse } from './respond-batch'
import { advanceTurnGuarded, applyKaigongSwap, cannotUseHandCards, continueXingxue, maybeShize, negateWindowTimeoutImpl, pushFenchengStep, resumeLuanwuIfIdle, syncCardState, triggerChongzhen, triggerFenji, triggerJianying, triggerLiangyin } from './skill-core'
import { countTuishiFailures, dispatchCardUse, gainRandomCardFrom, handleBasicCard, handleEquipCard, handleSlashUse, handleTrickCard, isCardUsableAsAttack, markBasicUsed, maybeDoubleSwords, maybeZhongyong, noteSlashTargetResolved, pushToGeneralPile, resumeSheyanUse, slashConvertSkill, slashDamageOpts, useVirtualSlash } from './card-play'
import { respondSkillChooseTarget, respondSkillPickCard } from './respond-target-pick'
import { applySkillOptionChoice, runAutoExecuteConfirm, confirmCaseYangzhongJueTuKeep, confirmSkillName, resumeMituPindian, pushQianliuArrange } from './respond'

export function handleSkillActivateConfirm(
    state: GameState,
    targetGeneral: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
): { error: string } | void {
    const ctx = pendingCtx(pending);
    const action = data.action;
    // 前置链（按 skillId 的发动确认结算）已全部迁移到响应注册表：registerSkillResponse(SKILL_ACTIVATE_CONFIRM, ...)
    const ctxOptions = ctx.options;
    // 奋威的选项只是「目标下标 / 不发动」，真正的结算在下面的通用分支；
    // 若被这里的选项分发接手，它会返回「未知技能选项」且不推进队列，
    // 调用方的兜底放弃又撞上同一个错误，最后被强制跳过而丢掉整个待响应事件。
    const fenweiLike = ctx.skillId === 'ganning_jie_fenwei'
    if (ctxOptions && ctxOptions.length > 0 && !fenweiLike) {
        return applySkillOptionChoice(state, targetGeneral, pending, ctx, action, data)
    }
    if (ctx.autoExecute) {
        return runAutoExecuteConfirm(state, targetGeneral, pending, ctx)
    }
    // 密图（SP伏皇后）：被选中的角色放弃拼点 → 计入“未用展示牌拼点”，继续询问下一位
    if (ctx.skillId === 'fuhuanghou_sp_mitu_ask'
        && (action === "decline" || (!action && !data.cardId))) {
        state.pendingResponseQueue.shift()
        const mtuOwner = state.generals[(ctx.fuhuanghou_sp_mitu_ask_ownerIndex as number) ?? -1]
        if (mtuOwner) {
            const mtuOpp = state.generals[(ctx.fuhuanghou_sp_mitu_opponentIndex as number) ?? -1]
            mtuOwner.mituSkips = (mtuOwner.mituSkips ?? 0) + 1
            mtuOwner.mituCursor = (mtuOwner.mituCursor ?? 0) + 1
            addLog(state, `【${getGeneralName(targetGeneral)}】放弃与【${mtuOpp ? getGeneralName(mtuOpp) : '对手'}】拼点`)
        }
        resumeMituPindian(state)
        return
    }
    // 潜流（SP伏皇后）：放弃获得 → 改为把观看的这些牌在牌堆顶/底之间分配
    if (ctx.skillId === 'fuhuanghou_sp_qianliu_gain'
        && (action === "decline" || (!action && !data.cardId))) {
        state.pendingResponseQueue.shift()
        pushQianliuArrange(state, targetGeneral, (ctx.fuhuanghou_sp_qianliu_gain_cards as Card[] | undefined) ?? [])
        return
    }
    if (action === "decline" || (!action && !data.cardId)) {
        // 升级后的复难：放弃令其获得你使用的牌，但「获得其响应牌」仍结算
        if (ctx.skillId === 'xuezong_funan' && ctx.xuezong_funan_upgraded) {
            state.pendingResponseQueue.shift()
            resolveFunan(state, targetGeneral, (ctx.xuezong_funan_responderIndex as number) ?? -1,
                (ctx.xuezong_funan_responseCardId as string) ?? '', false)
            return
        }
        // 奋威（界甘宁）：多步选择中「结束」＝停止继续判无效，其余目标仍要补一次结算
        if (ctx.skillId === "ganning_jie_fenwei"
            && ((ctx.ganning_jie_fenwei_negated as number[] | undefined) ?? []).length > 0) {
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(targetGeneral)}】结束【奋威】的目标选择`)
            finishFenweiExtraSettle(state, targetGeneral, ctx as Record<string, unknown>,
                (ctx.ganning_jie_fenwei_negated as number[]) ?? [])
            return
        }
        // 天辩（秦宓）：放弃用牌堆顶拼点 → 回到正常选牌流程，不能就这么把拼点挂在半路
        if (ctx.skillId === "qinmi_tianbian") {
            state.pendingResponseQueue.shift()
            addLog(state, `【${getGeneralName(targetGeneral)}】放弃发动【天辩】，改为用一张手牌拼点`)
            resumePindianAfterTianbian(state)
            return
        }
        return handleConfirmDecline(state, targetGeneral, pending, data, ctx, action)
    }
    state.pendingResponseQueue.shift();
    const name = getGeneralName(targetGeneral);
    // 统一钩子：确认型技能走到这里就是发动了（放弃在前面已返回）。
    // 只用能解析成真实技能定义的 id，合成 id（_draw/_apply/_choice 等二次确认）不重复计数。
    noteSkillUsed(state, targetGeneral, confirmSkillName(ctx), 'confirm');
    maybeShengzhiAfterSkill(state, targetGeneral, ctx.skillId as string | undefined);
    switch (ctx.skillId) {
        // 激昂②（界孙策）：失去1点体力，获得因弃置进弃牌堆的红色【杀】/【决斗】
        case "sunce_jiang_jie":
            return confirmCaseSunceJiangJie({ state, targetGeneral, pending, data, ctx, action, name })
        // 密图（SP伏皇后）：被选中的角色与指定角色拼点
        case "fuhuanghou_sp_mitu_ask":
            return confirmCaseFuhuanghouSpMituPindian({ state, targetGeneral, pending, data, ctx, action, name })
        // 天启（志张角）：令目标将手牌摸至体力上限
        case "zhangjiao_zhi_tianqi_draw": {
            const tqIdx = ctx.zhangjiao_zhi_tianqi_targetIndex as number | undefined
            const tqVictim = tqIdx === undefined ? undefined : state.generals[tqIdx]
            if (!tqVictim?.alive) return
            const tqNeed = Math.max(0, tqVictim.maxHp - tqVictim.hand.length)
            if (tqNeed > 0) {
                const tqDrawn = drawCards(state, tqNeed)
                tqVictim.hand.push(...tqDrawn)
                addLog(state, `【${name}】【天启】令【${getGeneralName(tqVictim)}】摸${tqDrawn.length}张牌，手牌补至体力上限`)
            }
            return
        }
        // 潜流（SP伏皇后）：观看牌堆底四张
        case "fuhuanghou_sp_qianliu":
            return confirmCaseFuhuanghouSpQianliu({ state, targetGeneral, pending, data, ctx, action, name })
        // 潜流：花色各不相同时展示并获得
        case "fuhuanghou_sp_qianliu_gain":
            return confirmCaseFuhuanghouSpQianliuGain({ state, targetGeneral, pending, data, ctx, action, name })
        // 慎断（韩浩史涣）：选择【兵粮寸断】的目标
        case "hanhaoshihuan_shenduan":
            return confirmCaseHanhaoshihuanShenduan({ state, targetGeneral, pending, data, ctx, action, name })
        // 勇略（韩浩史涣）：弃其判定牌并视为使用【杀】
        case "hanhaoshihuan_yonglue":
            return confirmCaseHanhaoshihuanYonglue({ state, targetGeneral, pending, data, ctx, action, name })
        // 镇胆②（闪赵云）：摸X张牌，然后本轮此技能失效
        case "zhaoyun_shan_zhendan_draw":
            return confirmCaseZhaoyunShanZhendanDraw({ state, targetGeneral, pending, data, ctx, action, name })
        // 龙临（闪赵云）：弃一张牌令此【杀】无效
        case "zhaoyun_shan_longlin":
            return confirmCaseZhaoyunShanLonglin({ state, targetGeneral, pending, data, ctx, action, name })
        // 龙临：视为对闪赵云使用【决斗】
        case "zhaoyun_shan_longlin_duel":
            return confirmCaseZhaoyunShanLonglinDuel({ state, targetGeneral, pending, data, ctx, action, name })
        // 慷忾（曹昂）：摸一张牌，然后交给其一张牌
        case "caoang_kangkai":
            return confirmCaseCaoangKangkai({ state, targetGeneral, pending, data, ctx, action, name })
        // 慷忾：获得的装备牌可以使用
        case "caoang_kangkai_use":
            return confirmCaseCaoangKangkaiUse({ state, targetGeneral, pending, data, ctx, action, name })
        // 天辩（秦宓）：改用牌堆顶的一张牌拼点
        case "qinmi_tianbian": {
            if (applyTianbianTopCard(state)) return
            addLog(state, `【${name}】【天辩】牌堆为空，改为用一张手牌拼点`)
            resumePindianAfterTianbian(state)
            return
        }
        // 谏征（秦宓）：将一张手牌置于牌堆顶
        case "qinmi_jianzheng":
            return confirmCaseQinmiJianzheng({ state, targetGeneral, pending, data, ctx, action, name })
        // 专对（秦宓）：使用【杀】指定目标后与其拼点
        case "qinmi_zhuandui_atk":
            return confirmCaseQinmiZhuanduiAtk({ state, targetGeneral, pending, data, ctx, action, name })
        // 专对（秦宓）：成为【杀】目标后与其拼点
        case "qinmi_zhuandui_def":
            return confirmCaseQinmiZhuanduiDef({ state, targetGeneral, pending, data, ctx, action, name })
        // 下书（阚泽）：选择一名其他角色
        case "kanze_xiashu":
            return confirmCaseKanzeXiashu({ state, targetGeneral, pending, data, ctx, action, name })
        // ══ 斗地主地主技 ══
        case "doudizhu_feiyang":
            return confirmCaseDoudizhuFeiyang({ state, targetGeneral, pending, data, ctx, action, name })
        // 欢乐成双 4 号位限定技
        case "huanle_feiyang":
            return confirmCaseHuanleFeiyang({ state, targetGeneral, pending, data, ctx, action, name })
        case "xunyu_jieming":
            return confirmCaseXunyuJieming({ state, targetGeneral, pending, data, ctx, action, name })
        case "xunyu_jieming_draw":
            return confirmCaseXunyuJiemingDraw({ state, targetGeneral, pending, data, ctx, action, name })
        case "wujing_heji":
            return confirmCaseWujingHeji({ state, targetGeneral, pending, data, ctx, action, name })
        case "chenqun_faen":
            return confirmCaseChenqunFaen({ state, targetGeneral, pending, data, ctx, action, name })
        case "caoren_mou_jiewei_front":
            return confirmCaseCaorenMouJieweiFront({ state, targetGeneral, pending, data, ctx, action, name })
        case "xiahouyuan_shebian":
            return confirmCaseXiahouyuanShebian({ state, targetGeneral, pending, data, ctx, action, name })
        case "zhurong_lierend":
            return confirmCaseZhurongLierend({ state, targetGeneral, pending, data, ctx, action, name })
        case "sunjian_wulie":
            return confirmCaseSunjianWulie({ state, targetGeneral, pending, data, ctx, action, name })
        case "bulianshi_zhuiyi":
            return confirmCaseBulianshiZhuiyi({ state, targetGeneral, pending, data, ctx, action, name })
        case "bulianshi_zhuiyi_die":
            return confirmCaseBulianshiZhuiyiDie({ state, targetGeneral, pending, data, ctx, action, name })
        case "zhoufang_youdi":
            return confirmCaseZhoufangYoudi({ state, targetGeneral, pending, data, ctx, action, name })
        case "yangzhong_zu_kudu":
            return confirmCaseYangzhongKudu({ state, targetGeneral, pending, data, ctx, action, name })
        case "xuezong_jiexun":
            return confirmCaseXuezongJiexun({ state, targetGeneral, pending, data, ctx, action, name })
        case "yangzhong_zu_juetu_keep":
            return confirmCaseYangzhongJueTuKeep({ state, targetGeneral, pending, data, ctx, action, name })
        case "yanliang_shuangxiong":
            return confirmCaseYanliangShuangxiong({ state, targetGeneral, pending, data, ctx, action, name })
        case "lusu_haoshi":
        case "lusu_jie_haoshi":
            return confirmCaseLusuHaoshi({ state, targetGeneral, pending, data, ctx, action, name })
        case "zhoufei_kongsheng":
            return confirmCaseZhoufeiKongsheng({ state, targetGeneral, pending, data, ctx, action, name })
        case "caocao_jianxiong":
            return confirmCaseCaocaoJianxiong({ state, targetGeneral, pending, data, ctx, action, name })
        case "simayi_fankui":
            return confirmCaseSimayiFankui({ state, targetGeneral, pending, data, ctx, action, name })
        case "guojia_yiji":
        case "guojia_jie_yiji":
            return confirmCaseGuojiaYiji({ state, targetGeneral, pending, data, ctx, action, name })
        // 流矢②（曹性）：令当前回合角色本回合手牌上限-1
        case "caoxing_liushi_penalty":
            return confirmCaseCaoxingLiushiPenalty({ state, targetGeneral, pending, data, ctx, action, name })
        case "xiahoudun_ganglie":
            return confirmCaseXiahoudunGanglie({ state, targetGeneral, pending, data, ctx, action, name })
        case "zhangjiao_jie_leiji":
            return confirmCaseZhangjiaoJieLeiji({ state, targetGeneral, pending, data, ctx, action, name })
        case "xiahoudun_jing_ganglie":
            return confirmCaseXiahoudunJingGanglie({ state, targetGeneral, pending, data, ctx, action, name })
        case "machao_tieqi":
            return confirmCaseMachaoTieqi({ state, targetGeneral, pending, data, ctx, action, name })
        case "machao_jie_tieqi":
            return confirmCaseMachaoJieTieqi({ state, targetGeneral, pending, data, ctx, action, name })
        case "machao_mou_tieqi":
            return confirmCaseMachaoMouTieqi({ state, targetGeneral, pending, data, ctx, action, name })
        case "wangyi_zhenlie":
        case "wangyi_jie_zhenlie":
            return confirmCaseWangyiZhenlie({ state, targetGeneral, pending, data, ctx, action, name })
        case "wangyi_miji":
            return confirmCaseWangyiMiji({ state, targetGeneral, pending, data, ctx, action, name })
        case "wangji_qizhi":
            return confirmCaseWangjiQizhi({ state, targetGeneral, pending, data, ctx, action, name })
        case "wangji_jinqu":
            return confirmCaseWangjiJinqu({ state, targetGeneral, pending, data, ctx, action, name })
        case "luxun_jie_lianying":
            return confirmCaseLuxunJieLianying({ state, targetGeneral, pending, data, ctx, action, name })
        // 谏计：目标决定是否使用刚摸到的牌
        case "huangquan_jianji":
            return confirmCaseHuangquanJianji({ state, targetGeneral, pending, data, ctx, action, name })
        case "xuchu_jie_luoyi":
            return confirmCaseXuchuJieLuoyi({ state, targetGeneral, pending, data, ctx, action, name })
        case "sunshangxiang_xiaoji":
        case "sunshangxiang_jie_xiaoji":
            return confirmCaseSunshangxiangXiaoji({ state, targetGeneral, pending, data, ctx, action, name })
        case "taishici_hanzhan":
            return confirmCaseTaishiciHanzhan({ state, targetGeneral, pending, data, ctx, action, name })
        case "taishici_hanzhan_gain":
            return confirmCaseTaishiciHanzhanGain({ state, targetGeneral, pending, data, ctx, action, name })
        case "zhangfei_tishen":
            return confirmCaseZhangfeiTishen({ state, targetGeneral, pending, data, ctx, action, name })
        case "dengai_tuntian":
            return confirmCaseDengaiTuntian({ state, targetGeneral, pending, data, ctx, action, name })
        case "sp_sunshangxiang_liangzhu":
            return confirmCaseSpSunshangxiangLiangzhu({ state, targetGeneral, pending, data, ctx, action, name })
        case "luxun_jie_qianxun":
            return confirmCaseLuxunJieQianxun({ state, targetGeneral, pending, data, ctx, action, name })
        case "sunqian_qianya":
            return confirmCaseSunqianQianya({ state, targetGeneral, pending, data, ctx, action, name })
        // 谦雅②（孙乾 / 界孙乾）：条件满足后，可以摸一张牌
        case "sunqian_qianya_draw":
        case "sunqian_jie_qianya_draw": {
            const phaseKey = currentPhaseKey(state)
            if (targetGeneral.qianyaDrawPhase === phaseKey || !targetGeneral.alive) return
            targetGeneral.qianyaDrawPhase = phaseKey
            const drawn = drawCards(state, 1)
            targetGeneral.hand.push(...drawn)
            addLog(state, `【${name}】发动【谦雅】摸${drawn.length}张牌`)
            return
        }
        case "lidian_wangxi":
            return confirmCaseLidianWangxi({ state, targetGeneral, pending, data, ctx, action, name })
        case "lidian_jie_wangxi":
            return confirmCaseLidianJieWangxi({ state, targetGeneral, pending, data, ctx, action, name })
        case "xunyou_zhiyu":
        case "xunyou_jie_zhiyu":
            return confirmCaseXunyouZhiyu({ state, targetGeneral, pending, data, ctx, action, name })
        case "litong_tuifeng":
        case "litong_jie_tuifeng":
            return confirmCaseLitongTuifeng({ state, targetGeneral, pending, data, ctx, action, name })
        case "yanyan_juzhan":
            return confirmCaseYanyanJuzhan({ state, targetGeneral, pending, data, ctx, action, name })
        // ── 拒战（界严颜）：①成为【杀】目标后与其各摸一张牌 ②使用【杀】指定目标后获得其一张牌
        case "yanyan_jie_juzhan":
            return confirmCaseYanyanJieJuzhan({ state, targetGeneral, pending, data, ctx, action, name })
        case "ganning_jie_fenwei":
            return confirmCaseGanningJieFenwei({ state, targetGeneral, pending, data, ctx, action, name })
        case "xuyou_shicai":
            return confirmCaseXuyouShicai({ state, targetGeneral, pending, data, ctx, action, name })
        case "guotu_jigong":
        case "guotu_jie_jigong":
            return confirmCaseGuotuJigong({ state, targetGeneral, pending, data, ctx, action, name })
        case "luji_zhenglun":
            return confirmCaseLujiZhenglun({ state, targetGeneral, pending, data, ctx, action, name })
        case "xiahoushi_qiaoshi":
            return confirmCaseXiahoushiQiaoshi({ state, targetGeneral, pending, data, ctx, action, name })
        case "masu_zhiman":
            return confirmCaseMasuZhiman({ state, targetGeneral, pending, data, ctx, action, name })
        case "caifuren_qieting":
            return confirmCaseCaifurenQieting({ state, targetGeneral, pending, data, ctx, action, name })
        case "jushou_jianying":
            return confirmCaseJushouJianying({ state, targetGeneral, pending, data, ctx, action, name })
        case "guanqiujian_hongju":
            return confirmCaseGuanqiujianHongju({ state, targetGeneral, pending, data, ctx, action, name })
        case "yuejin_xiaoguo":
            return confirmCaseYuejinXiaoguo({ state, targetGeneral, pending, data, ctx, action, name })
        case "diaochan_biyue":
            return confirmCaseDiaochanBiyue({ state, targetGeneral, pending, data, ctx, action, name })
        // 周旋①（SP张郃）：确认后选择至多五张手牌置于武将牌上
        case "zhanghe_sp_zhouxuan":
            return confirmCaseZhangheSpZhouxuan({ state, targetGeneral, pending, data, ctx, action, name })
        case "zumao_yinbing":
            return confirmCaseZumaoYinbing({ state, targetGeneral, pending, data, ctx, action, name })
        case "madai_qianxi":
            return confirmCaseMadaiQianxi({ state, targetGeneral, pending, data, ctx, action, name })
        case "lidian_xunxun":
            return confirmCaseLidianXunxun({ state, targetGeneral, pending, data, ctx, action, name })
        case "lingtong_xuanfeng":
            return confirmCaseLingtongXuanfeng({ state, targetGeneral, pending, data, ctx, action, name })
        case "pangde_jianchu":
            return confirmCasePangdeJianchu({ state, targetGeneral, pending, data, ctx, action, name })
        case "caifuren_xianzhou":
            return confirmCaseCaifurenXianzhou({ state, targetGeneral, pending, data, ctx, action, name })
        case "yuejin_xiaoguo_apply":
            return confirmCaseYuejinXiaoguoApply({ state, targetGeneral, pending, data, ctx, action, name })
        case "chengong_mingce":
            return confirmCaseChengongMingce({ state, targetGeneral, pending, data, ctx, action, name })
        case "fuwan_moukui":
            return confirmCaseFuwanMoukui({ state, targetGeneral, pending, data, ctx, action, name })
        case 'zhenji_luoshen_continue':
            return confirmCaseZhenjiLuoshenContinue({ state, targetGeneral, pending, data, ctx, action, name })
        case 'zhangliao_tuxi':
        case 'zhangliao_jie_tuxi':
            return confirmCaseZhangliaoTuxi({ state, targetGeneral, pending, data, ctx, action, name })
        case 'zhugejin_mingzhe':
            return confirmCaseZhugejinMingzhe({ state, targetGeneral, pending, data, ctx, action, name })
        case 'zhugejin_hongyuan':
            return confirmCaseZhugejinHongyuan({ state, targetGeneral, pending, data, ctx, action, name })
        case 'zhugejin_jie_hongyuan':
            return confirmCaseZhugejinJieHongyuan({ state, targetGeneral, pending, data, ctx, action, name })
        case 'jiangwei_zhiji_choice':
            return confirmCaseJiangweiZhijiChoice({ state, targetGeneral, pending, data, ctx, action, name })
        case 'daqiao_liuli':
            return confirmCaseDaqiaoLiuli({ state, targetGeneral, pending, data, ctx, action, name })
        case 'xiaoqiao_tianxiang':
            return confirmCaseXiaoqiaoTianxiang({ state, targetGeneral, pending, data, ctx, action, name })
        case 'xiaoqiao_jie_tianxiang':
            return confirmCaseXiaoqiaoTianxiang({ state, targetGeneral, pending, data, ctx, action, name })
        case 'fazheng_jie_xuanhuo':
            return confirmCaseFazhengJieXuanhuo({ state, targetGeneral, pending, data, ctx, action, name })
        case 'xiahouyuan_shensu_1':
            return confirmCaseXiahouyuanShensu1({ state, targetGeneral, pending, data, ctx, action, name })
        case 'xiahouyuan_shensu_2':
            return confirmCaseXiahouyuanShensu2({ state, targetGeneral, pending, data, ctx, action, name })
        case 'equip_green_dragon':
            return confirmCaseEquipGreenDragon({ state, targetGeneral, pending, data, ctx, action, name })
        case 'equip_ice_sword':
            return confirmCaseEquipIceSword({ state, targetGeneral, pending, data, ctx, action, name })
        case 'equip_stone_axe':
            return confirmCaseEquipStoneAxe({ state, targetGeneral, pending, data, ctx, action, name })
        case 'equip_double_swords':
            return confirmCaseEquipDoubleSwords({ state, targetGeneral, pending, data, ctx, action, name })
        case 'equip_zhuque_chain':
            return confirmCaseEquipZhuqueChain({ state, targetGeneral, pending, data, ctx, action, name })
        case 'equip_kylin_bow':
            return confirmCaseEquipKylinBow({ state, targetGeneral, pending, data, ctx, action, name })
        case 'equip_kylin_bow_auto':
            return confirmCaseEquipKylinBowAuto({ state, targetGeneral, pending, data, ctx, action, name })
        case 'kuailiang_jiandjiang':
            return confirmCaseKuailiangJiandjiang({ state, targetGeneral, pending, data, ctx, action, name })
        case 'zhoufei_liangyin_out':
            return confirmCaseZhoufeiLiangyinOut({ state, targetGeneral, pending, data, ctx, action, name })
        case 'zhoufei_liangyin_in':
            return confirmCaseZhoufeiLiangyinIn({ state, targetGeneral, pending, data, ctx, action, name })
        case 'xiahoudun_qingjian':
            return confirmCaseXiahoudunQingjian({ state, targetGeneral, pending, data, ctx, action, name })
        // ══ 确认型技能 ══
        // 精策①（界郭淮）：摸本回合使用过的牌的类别数张牌
        case 'guohuai_jingce':
            return confirmCaseGuohuaiJingce({ state, targetGeneral, pending, data, ctx, action, name })
        // 奋励（朱桓）：跳过摸牌阶段
        case 'zhuhuan_fenli_draw':
            return confirmCaseZhuhuanFenliDraw({ state, targetGeneral, pending, data, ctx, action, name })
        // 放权（刘禅）：跳过出牌阶段，本回合手牌上限等于体力上限
        case 'liushan_jie_fangquan_skip': {
            targetGeneral.fangquanTurn = state.turnSerial
            targetGeneral.handLimitOverride = targetGeneral.maxHp
            addLog(state, `【${name}】发动【放权】，跳过出牌阶段；本回合手牌上限等于体力上限（${targetGeneral.maxHp}）`)
            enterDiscardPhaseOrSkip(state, targetGeneral)
            return
        }
        // 奋励（朱桓）：跳过出牌阶段
        case 'zhuhuan_fenli_action':
            return confirmCaseZhuhuanFenliAction({ state, targetGeneral, pending, data, ctx, action, name })
        // 奋励（朱桓）：跳过弃牌阶段
        case 'zhuhuan_fenli_discard':
            return confirmCaseZhuhuanFenliDiscard({ state, targetGeneral, pending, data, ctx, action, name })
        // 罪论（诸葛瞻）：观看牌堆顶三张，获得其中X张，其余任意顺序放回
        case 'zhugezhan_zuilun':
            return confirmCaseZhugezhanZuilun({ state, targetGeneral, pending, data, ctx, action, name })
        // 从谏（张绣）：选择交给牌的其他目标角色
        case 'zhangxiu_congjian':
            return confirmCaseZhangxiuCongjian({ state, targetGeneral, pending, data, ctx, action, name })
        // ══ 确认型技能 ══
        // ── 称象（界曹冲）：亮出牌堆顶四张，获得点数之和不大于13的任意张
        case 'caochong_chengxiang':
            return confirmCaseCaochongChengxiang({ state, targetGeneral, pending, data, ctx, action, name })
        // ── 恢拓（曹叡）：选择一名角色进行判定
        case 'caorui_huituo':
            return confirmCaseCaoruiHuituo({ state, targetGeneral, pending, data, ctx, action, name })
        // ── 权计（界钟会）：摸一张牌，然后当前回合角色将一张手牌置于你的武将牌上
        case 'zhonghui_quanji':
            return confirmCaseZhonghuiQuanji({ state, targetGeneral, pending, data, ctx, action, name })
        // ── 伤逝（界张春华）：将手牌摸至已损失的体力值
        case 'zhangchunhua_shangshi':
            return confirmCaseZhangchunhuaShangshi({ state, targetGeneral, pending, data, ctx, action, name })
        // ── 强识（界张松）：选择观看手牌的其他角色
        case 'zhangsong_qiangshi':
            return confirmCaseZhangsongQiangshi({ state, targetGeneral, pending, data, ctx, action, name })
        // ── 惴恐（界伏皇后）：与回合角色拼点
        case 'fuhuanghou_zhuikong':
            return confirmCaseFuhuanghouZhuikong({ state, targetGeneral, pending, data, ctx, action, name })
        // ── 仁心（界曹冲 / SP曹冲）：翻面并弃置一张装备牌，令濒死角色回复
        case 'caochong_renxin':
        case 'caochong_shu_renxin':
            return confirmCaseCaochongRenxin({ state, targetGeneral, pending, data, ctx, action, name })
        // ── 矜谨（SP秦朗）：调整手牌上限后，由伤害来源选择弃置张数
        case 'qinlang_sp_jinjin':
            return confirmCaseQinlangSpJinjin({ state, targetGeneral, pending, data, ctx, action, name })
        // ── 涅槃（界庞统）：限定技，弃置区域内所有牌，摸两张，体力回复至2点，复原武将牌并修改【连环】
        case 'pangtong_jie_niepan':
            resolvePangtongNiepan(state, targetGeneral)
            return
        // ── 激昂（孙策 / 界孙策）：使用或被指定为红色【杀】/【决斗】的目标后摸一张牌
        case 'sunce_jiang':
        case 'sunce_jie_jiang': {
            const jiangDrawn = drawCards(state, 1)
            targetGeneral.hand.push(...jiangDrawn)
            addLog(state, `【${name}】发动【激昂】摸${jiangDrawn.length}张牌`)
            return
        }
        // ── 复难（薛综）：与响应者交换这两张牌
        case 'xuezong_funan':
            resolveFunan(state, targetGeneral, (ctx.xuezong_funan_responderIndex as number) ?? -1,
                (ctx.xuezong_funan_responseCardId as string) ?? '')
            return
        // ── 陷嗣（刘封）：选择至多两名角色，各取一张牌置于武将牌上
        case 'zhaoyun_zhaduo':
            return confirmCaseZhaoyunZhaduo({ state, targetGeneral, pending, data, ctx, action, name })
        case 'liufeng_xiansi':
            return confirmCaseLiufengXiansi({ state, targetGeneral, pending, data, ctx, action, name })
        // ── 巧变（张郃）：弃一张手牌跳过对应阶段
        case 'zhanghe_qiaobian':
            return confirmCaseZhangheQiaobian({ state, targetGeneral, pending, data, ctx, action, name })
        // ── 陷嗣②（刘封）：移去两张“逆”，视为对刘封使用一张【杀】
        case 'liufeng_xiansi_use':
            return confirmCaseLiufengXiansiUse({ state, targetGeneral, pending, data, ctx, action, name })
        default:
            addLog(state, `【${name}】发动了【${ctx.skillName}】`)
            return
    }
}

// ── 密图（SP伏皇后） ──────────────────────────────────────────
// 准备阶段：令至多三名角色各摸一张牌并展示，这些角色可与伏皇后指定的一名角色拼点，
// 赢的角色视为对没赢的角色使用一张【杀】，然后伏皇后减 X 点体力上限（X 为未拼点人数）。

/** 正在结算密图的伏皇后（同一时点只会有一人处于结算中） */
export function mituOwnerOf(state: GameState): GeneralInstance | undefined {
    return state.generals.find(g => g.alive && hasSkill(g, 'fuhuanghou_sp_mitu')
        && g.mituParticipants !== undefined)
}
