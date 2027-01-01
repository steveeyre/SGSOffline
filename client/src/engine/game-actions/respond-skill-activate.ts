/**
 * 技能发动确认的引擎侧结算（`handleSkillActivateConfirm`，含支付与取消）与迷途归属判断。
 */
import { maybeShengzhiAfterSkill } from './respond-tail'
import type { ConfirmCaseArgs } from './respond-common'
import { confirmCaseSunceJiangJie, confirmCaseFuhuanghouSpMituPindian, confirmCaseFuhuanghouSpQianliu, confirmCaseFuhuanghouSpQianliuGain, confirmCaseHanhaoshihuanShenduan, confirmCaseHanhaoshihuanYonglue, confirmCaseZhaoyunShanZhendanDraw, confirmCaseZhaoyunShanLonglin, confirmCaseZhaoyunShanLonglinDuel, confirmCaseCaoangKangkai, confirmCaseCaoangKangkaiUse, confirmCaseQinmiJianzheng, confirmCaseQinmiZhuanduiAtk, confirmCaseQinmiZhuanduiDef, confirmCaseKanzeXiashu, confirmCaseDoudizhuFeiyang, confirmCaseHuanleFeiyang, confirmCaseXunyuJieming, confirmCaseXunyuJiemingDraw, confirmCaseWujingHeji, confirmCaseChenqunFaen, confirmCaseCaorenMouJieweiFront, confirmCaseXiahouyuanShebian, confirmCaseZhurongLierend, confirmCaseSunjianWulie, confirmCaseBulianshiZhuiyi, confirmCaseBulianshiZhuiyiDie, confirmCaseZhoufangYoudi, confirmCaseYangzhongKudu, confirmCaseXuezongJiexun, confirmCaseYanliangShuangxiong, confirmCaseLusuHaoshi, confirmCaseZhoufeiKongsheng, confirmCaseCaocaoJianxiong, confirmCaseSimayiFankui, confirmCaseGuojiaYiji, confirmCaseCaoxingLiushiPenalty, confirmCaseXiahoudunGanglie, confirmCaseZhangjiaoJieLeiji, confirmCaseXiahoudunJingGanglie, confirmCaseMachaoTieqi, confirmCaseMachaoJieTieqi, confirmCaseMachaoMouTieqi, confirmCaseWangyiZhenlie, confirmCaseWangyiMiji, confirmCaseWangjiQizhi, confirmCaseWangjiJinqu, confirmCaseLuxunJieLianying, confirmCaseHuangquanJianji, confirmCaseXuchuJieLuoyi, confirmCaseSunshangxiangXiaoji, confirmCaseTaishiciHanzhan, confirmCaseTaishiciHanzhanGain, confirmCaseZhangfeiTishen, confirmCaseDengaiTuntian, confirmCaseSpSunshangxiangLiangzhu, confirmCaseLuxunJieQianxun, confirmCaseSunqianQianya, confirmCaseLidianWangxi, confirmCaseLidianJieWangxi, confirmCaseXunyouZhiyu, confirmCaseLitongTuifeng, confirmCaseYanyanJuzhan, confirmCaseYanyanJieJuzhan, confirmCaseGanningJieFenwei, finishFenweiExtraSettle, confirmCaseXuyouShicai, confirmCaseGuotuJigong, confirmCaseLujiZhenglun, confirmCaseXiahoushiQiaoshi, confirmCaseMasuZhiman, confirmCaseCaifurenQieting, confirmCaseJushouJianying, confirmCaseGuanqiujianHongju, confirmCaseYuejinXiaoguo, confirmCaseDiaochanBiyue, confirmCaseZhangheSpZhouxuan, confirmCaseZumaoYinbing, confirmCaseMadaiQianxi, confirmCaseLidianXunxun, confirmCaseLingtongXuanfeng, confirmCasePangdeJianchu, confirmCaseCaifurenXianzhou, confirmCaseYuejinXiaoguoApply, confirmCaseChengongMingce, confirmCaseFuwanMoukui, confirmCaseZhenjiLuoshenContinue, confirmCaseZhugejinMingzhe, confirmCaseZhugejinHongyuan, confirmCaseZhugejinJieHongyuan, confirmCaseJiangweiZhijiChoice, confirmCaseXiaoqiaoTianxiang, confirmCaseFazhengJieXuanhuo, confirmCaseXiahouyuanShensu1, confirmCaseXiahouyuanShensu2, confirmCaseEquipGreenDragon, confirmCaseEquipIceSword, confirmCaseEquipStoneAxe, confirmCaseEquipDoubleSwords, confirmCaseEquipZhuqueChain, confirmCaseEquipKylinBow, confirmCaseEquipKylinBowAuto, confirmCaseKuailiangJiandjiang, confirmCaseZhoufeiLiangyinOut, confirmCaseZhoufeiLiangyinIn, confirmCaseXiahoudunQingjian, confirmCaseGuohuaiJingce, confirmCaseZhuhuanFenliDraw, confirmCaseZhuhuanFenliAction, confirmCaseZhuhuanFenliDiscard, confirmCaseZhugezhanZuilun, confirmCaseZhangxiuCongjian, confirmCaseCaochongChengxiang, confirmCaseCaoruiHuituo, confirmCaseZhonghuiQuanji, confirmCaseZhangchunhuaShangshi, confirmCaseZhangsongQiangshi, confirmCaseFuhuanghouZhuikong, confirmCaseCaochongRenxin, confirmCaseQinlangSpJinjin, confirmCaseZhaoyunZhaduo, confirmCaseLiufengXiansi, confirmCaseZhangheQiaobian, confirmCaseLiufengXiansiUse, confirmCaseXuezongFunan, confirmCaseXuezongFunanGive } from './respond-confirm-cases'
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

function confirmInlineZhangjiaoZhiTianqiDraw({ state, ctx, name }: ConfirmCaseArgs): { error: string } | void {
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

function confirmInlineQinmiTianbian({ state, name }: ConfirmCaseArgs): { error: string } | void {
    if (applyTianbianTopCard(state)) return
    addLog(state, `【${name}】【天辩】牌堆为空，改为用一张手牌拼点`)
    resumePindianAfterTianbian(state)
    return
}

function confirmInlineSunqianJieQianyaDraw({ state, targetGeneral, name }: ConfirmCaseArgs): { error: string } | void {
    const phaseKey = currentPhaseKey(state)
    if (targetGeneral.qianyaDrawPhase === phaseKey || !targetGeneral.alive) return
    targetGeneral.qianyaDrawPhase = phaseKey
    const drawn = drawCards(state, 1)
    targetGeneral.hand.push(...drawn)
    addLog(state, `【${name}】发动【谦雅】摸${drawn.length}张牌`)
    return
}

function confirmInlineLiushanJieFangquanSkip({ state, targetGeneral, name }: ConfirmCaseArgs): { error: string } | void {
    targetGeneral.fangquanTurn = state.turnSerial
    targetGeneral.handLimitOverride = targetGeneral.maxHp
    addLog(state, `【${name}】发动【放权】，跳过出牌阶段；本回合手牌上限等于体力上限（${targetGeneral.maxHp}）`)
    enterDiscardPhaseOrSkip(state, targetGeneral)
    return
}

function confirmInlineSunceJieJiang({ state, targetGeneral, name }: ConfirmCaseArgs): { error: string } | void {
    const jiangDrawn = drawCards(state, 1)
    targetGeneral.hand.push(...jiangDrawn)
    addLog(state, `【${name}】发动【激昂】摸${jiangDrawn.length}张牌`)
    return
}

function confirmInlinePangtongJieNiepan({ state, targetGeneral }: ConfirmCaseArgs): { error: string } | void {
    resolvePangtongNiepan(state, targetGeneral)
    return
}

// 确认型技能分支统一查表：与响应注册表共用 skillId 路由，避免新增时两层各写一份
const CONFIRM_CASE_HANDLERS: Record<string, (args: ConfirmCaseArgs) => { error: string } | void> = {
    'sunce_jiang_jie': confirmCaseSunceJiangJie,
    'fuhuanghou_sp_mitu_ask': confirmCaseFuhuanghouSpMituPindian,
    'fuhuanghou_sp_qianliu': confirmCaseFuhuanghouSpQianliu,
    'fuhuanghou_sp_qianliu_gain': confirmCaseFuhuanghouSpQianliuGain,
    'hanhaoshihuan_shenduan': confirmCaseHanhaoshihuanShenduan,
    'hanhaoshihuan_yonglue': confirmCaseHanhaoshihuanYonglue,
    'zhaoyun_shan_zhendan_draw': confirmCaseZhaoyunShanZhendanDraw,
    'zhaoyun_shan_longlin': confirmCaseZhaoyunShanLonglin,
    'zhaoyun_shan_longlin_duel': confirmCaseZhaoyunShanLonglinDuel,
    'caoang_kangkai': confirmCaseCaoangKangkai,
    'caoang_kangkai_use': confirmCaseCaoangKangkaiUse,
    'qinmi_jianzheng': confirmCaseQinmiJianzheng,
    'qinmi_zhuandui_atk': confirmCaseQinmiZhuanduiAtk,
    'qinmi_zhuandui_def': confirmCaseQinmiZhuanduiDef,
    'kanze_xiashu': confirmCaseKanzeXiashu,
    'doudizhu_feiyang': confirmCaseDoudizhuFeiyang,
    'huanle_feiyang': confirmCaseHuanleFeiyang,
    'xunyu_jieming': confirmCaseXunyuJieming,
    'xunyu_jieming_draw': confirmCaseXunyuJiemingDraw,
    'wujing_heji': confirmCaseWujingHeji,
    'chenqun_faen': confirmCaseChenqunFaen,
    'caoren_mou_jiewei_front': confirmCaseCaorenMouJieweiFront,
    'xiahouyuan_shebian': confirmCaseXiahouyuanShebian,
    'zhurong_lierend': confirmCaseZhurongLierend,
    'sunjian_wulie': confirmCaseSunjianWulie,
    'bulianshi_zhuiyi': confirmCaseBulianshiZhuiyi,
    'bulianshi_zhuiyi_die': confirmCaseBulianshiZhuiyiDie,
    'zhoufang_youdi': confirmCaseZhoufangYoudi,
    'yangzhong_zu_kudu': confirmCaseYangzhongKudu,
    'xuezong_jiexun': confirmCaseXuezongJiexun,
    'yangzhong_zu_juetu_keep': confirmCaseYangzhongJueTuKeep,
    'yanliang_shuangxiong': confirmCaseYanliangShuangxiong,
    'lusu_haoshi': confirmCaseLusuHaoshi,
    'lusu_jie_haoshi': confirmCaseLusuHaoshi,
    'zhoufei_kongsheng': confirmCaseZhoufeiKongsheng,
    'caocao_jianxiong': confirmCaseCaocaoJianxiong,
    'simayi_fankui': confirmCaseSimayiFankui,
    'guojia_yiji': confirmCaseGuojiaYiji,
    'guojia_jie_yiji': confirmCaseGuojiaYiji,
    'caoxing_liushi_penalty': confirmCaseCaoxingLiushiPenalty,
    'xiahoudun_ganglie': confirmCaseXiahoudunGanglie,
    'zhangjiao_jie_leiji': confirmCaseZhangjiaoJieLeiji,
    'xiahoudun_jing_ganglie': confirmCaseXiahoudunJingGanglie,
    'machao_tieqi': confirmCaseMachaoTieqi,
    'machao_jie_tieqi': confirmCaseMachaoJieTieqi,
    'machao_mou_tieqi': confirmCaseMachaoMouTieqi,
    'wangyi_zhenlie': confirmCaseWangyiZhenlie,
    'wangyi_jie_zhenlie': confirmCaseWangyiZhenlie,
    'wangyi_miji': confirmCaseWangyiMiji,
    'wangji_qizhi': confirmCaseWangjiQizhi,
    'wangji_jinqu': confirmCaseWangjiJinqu,
    'luxun_jie_lianying': confirmCaseLuxunJieLianying,
    'huangquan_jianji': confirmCaseHuangquanJianji,
    'xuchu_jie_luoyi': confirmCaseXuchuJieLuoyi,
    'sunshangxiang_xiaoji': confirmCaseSunshangxiangXiaoji,
    'sunshangxiang_jie_xiaoji': confirmCaseSunshangxiangXiaoji,
    'taishici_hanzhan': confirmCaseTaishiciHanzhan,
    'taishici_hanzhan_gain': confirmCaseTaishiciHanzhanGain,
    'zhangfei_tishen': confirmCaseZhangfeiTishen,
    'dengai_tuntian': confirmCaseDengaiTuntian,
    'sp_sunshangxiang_liangzhu': confirmCaseSpSunshangxiangLiangzhu,
    'luxun_jie_qianxun': confirmCaseLuxunJieQianxun,
    'sunqian_qianya': confirmCaseSunqianQianya,
    'sunqian_qianya_draw': confirmInlineSunqianJieQianyaDraw,
    'lidian_wangxi': confirmCaseLidianWangxi,
    'lidian_jie_wangxi': confirmCaseLidianJieWangxi,
    'xunyou_zhiyu': confirmCaseXunyouZhiyu,
    'xunyou_jie_zhiyu': confirmCaseXunyouZhiyu,
    'litong_tuifeng': confirmCaseLitongTuifeng,
    'litong_jie_tuifeng': confirmCaseLitongTuifeng,
    'yanyan_juzhan': confirmCaseYanyanJuzhan,
    'yanyan_jie_juzhan': confirmCaseYanyanJieJuzhan,
    'ganning_jie_fenwei': confirmCaseGanningJieFenwei,
    'xuyou_shicai': confirmCaseXuyouShicai,
    'guotu_jigong': confirmCaseGuotuJigong,
    'guotu_jie_jigong': confirmCaseGuotuJigong,
    'luji_zhenglun': confirmCaseLujiZhenglun,
    'xiahoushi_qiaoshi': confirmCaseXiahoushiQiaoshi,
    'masu_zhiman': confirmCaseMasuZhiman,
    'caifuren_qieting': confirmCaseCaifurenQieting,
    'jushou_jianying': confirmCaseJushouJianying,
    'guanqiujian_hongju': confirmCaseGuanqiujianHongju,
    'yuejin_xiaoguo': confirmCaseYuejinXiaoguo,
    'diaochan_biyue': confirmCaseDiaochanBiyue,
    'zhanghe_sp_zhouxuan': confirmCaseZhangheSpZhouxuan,
    'zumao_yinbing': confirmCaseZumaoYinbing,
    'madai_qianxi': confirmCaseMadaiQianxi,
    'lidian_xunxun': confirmCaseLidianXunxun,
    'lingtong_xuanfeng': confirmCaseLingtongXuanfeng,
    'pangde_jianchu': confirmCasePangdeJianchu,
    'caifuren_xianzhou': confirmCaseCaifurenXianzhou,
    'yuejin_xiaoguo_apply': confirmCaseYuejinXiaoguoApply,
    'chengong_mingce': confirmCaseChengongMingce,
    'fuwan_moukui': confirmCaseFuwanMoukui,
    'zhenji_luoshen_continue': confirmCaseZhenjiLuoshenContinue,
    'zhangliao_tuxi': confirmCaseZhangliaoTuxi,
    'zhangliao_jie_tuxi': confirmCaseZhangliaoTuxi,
    'zhugejin_mingzhe': confirmCaseZhugejinMingzhe,
    'zhugejin_hongyuan': confirmCaseZhugejinHongyuan,
    'zhugejin_jie_hongyuan': confirmCaseZhugejinJieHongyuan,
    'jiangwei_zhiji_choice': confirmCaseJiangweiZhijiChoice,
    'daqiao_liuli': confirmCaseDaqiaoLiuli,
    'xiaoqiao_tianxiang': confirmCaseXiaoqiaoTianxiang,
    'xiaoqiao_jie_tianxiang': confirmCaseXiaoqiaoTianxiang,
    'fazheng_jie_xuanhuo': confirmCaseFazhengJieXuanhuo,
    'xiahouyuan_shensu_1': confirmCaseXiahouyuanShensu1,
    'xiahouyuan_shensu_2': confirmCaseXiahouyuanShensu2,
    'equip_green_dragon': confirmCaseEquipGreenDragon,
    'equip_ice_sword': confirmCaseEquipIceSword,
    'equip_stone_axe': confirmCaseEquipStoneAxe,
    'equip_double_swords': confirmCaseEquipDoubleSwords,
    'equip_zhuque_chain': confirmCaseEquipZhuqueChain,
    'equip_kylin_bow': confirmCaseEquipKylinBow,
    'equip_kylin_bow_auto': confirmCaseEquipKylinBowAuto,
    'kuailiang_jiandjiang': confirmCaseKuailiangJiandjiang,
    'zhoufei_liangyin_out': confirmCaseZhoufeiLiangyinOut,
    'zhoufei_liangyin_in': confirmCaseZhoufeiLiangyinIn,
    'xiahoudun_qingjian': confirmCaseXiahoudunQingjian,
    'guohuai_jingce': confirmCaseGuohuaiJingce,
    'zhuhuan_fenli_draw': confirmCaseZhuhuanFenliDraw,
    'zhuhuan_fenli_action': confirmCaseZhuhuanFenliAction,
    'zhuhuan_fenli_discard': confirmCaseZhuhuanFenliDiscard,
    'zhugezhan_zuilun': confirmCaseZhugezhanZuilun,
    'zhangxiu_congjian': confirmCaseZhangxiuCongjian,
    'caochong_chengxiang': confirmCaseCaochongChengxiang,
    'caorui_huituo': confirmCaseCaoruiHuituo,
    'zhonghui_quanji': confirmCaseZhonghuiQuanji,
    'zhangchunhua_shangshi': confirmCaseZhangchunhuaShangshi,
    'zhangsong_qiangshi': confirmCaseZhangsongQiangshi,
    'fuhuanghou_zhuikong': confirmCaseFuhuanghouZhuikong,
    'caochong_renxin': confirmCaseCaochongRenxin,
    'caochong_shu_renxin': confirmCaseCaochongRenxin,
    'qinlang_sp_jinjin': confirmCaseQinlangSpJinjin,
    'xuezong_funan': confirmCaseXuezongFunan,
    'xuezong_funan_give': confirmCaseXuezongFunanGive,
    'zhaoyun_zhaduo': confirmCaseZhaoyunZhaduo,
    'liufeng_xiansi': confirmCaseLiufengXiansi,
    'zhanghe_qiaobian': confirmCaseZhangheQiaobian,
    'liufeng_xiansi_use': confirmCaseLiufengXiansiUse,
    'zhangjiao_zhi_tianqi_draw': confirmInlineZhangjiaoZhiTianqiDraw,
    'qinmi_tianbian': confirmInlineQinmiTianbian,
    'sunqian_jie_qianya_draw': confirmInlineSunqianJieQianyaDraw,
    'liushan_jie_fangquan_skip': confirmInlineLiushanJieFangquanSkip,
    'sunce_jiang': confirmInlineSunceJieJiang,
    'sunce_jie_jiang': confirmInlineSunceJieJiang,
    'pangtong_jie_niepan': confirmInlinePangtongJieNiepan,
}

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
        // 复难·强化版第二步放弃：不清空已获得的响应牌，只结束原牌回赠选择
        if (ctx.skillId === 'xuezong_funan_give') {
            state.pendingResponseQueue.shift()
            targetGeneral.funanLastCard = undefined
            targetGeneral.funanLastCardTurn = undefined
            return
        }
        // 复难·强化版第一步放弃：不再获得响应牌，也不进入第二步
        if (ctx.skillId === 'xuezong_funan' && ctx.xuezong_funan_upgraded) {
            state.pendingResponseQueue.shift()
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
    const confirmHandler = CONFIRM_CASE_HANDLERS[ctx.skillId ?? '']
    if (confirmHandler) {
        return confirmHandler({ state, targetGeneral, pending, data, ctx, action, name })
    }
    addLog(state, `【${name}】发动了【${ctx.skillName}】`)
    return
}

// ── 密图（SP伏皇后） ──────────────────────────────────────────
// 准备阶段：令至多三名角色各摸一张牌并展示，这些角色可与伏皇后指定的一名角色拼点，
// 赢的角色视为对没赢的角色使用一张【杀】，然后伏皇后减 X 点体力上限（X 为未拼点人数）。

/** 正在结算密图的伏皇后（同一时点只会有一人处于结算中） */
export function mituOwnerOf(state: GameState): GeneralInstance | undefined {
    return state.generals.find(g => g.alive && hasSkill(g, 'fuhuanghou_sp_mitu')
        && g.mituParticipants !== undefined)
}
