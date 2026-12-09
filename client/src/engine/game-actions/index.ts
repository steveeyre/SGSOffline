

import { GameState, GeneralInstance, Card, TurnPhase, BasicCardName, TrickCardName, TrickType, EquipSlot, CardSuit, C2S_UseCard, C2S_UseSkill, C2S_Respond, CardCategory, SkillType, SkillTrigger } from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { drawCards, ensureDeck } from '../deck'
import { cardDisplayName, suitSymbol } from '../card-utils'
import { cardNameLength } from '../card-name-length'
import { getGeneralById, getGeneralName, getSkillDefById } from '../generals'
import '../position-score'
import '../ai-memory'
import '../public-events'
import { randomInt } from '../rng'
import '../skill-limit'
import '../combat-stats'
import '../general-metrics'
import { registerSkillHandler, registerSkillResponse, registerSkillResponseMatched, registerSkillOption, SkillHandler, SkillOptionHandler } from '../skill-registry'
import '../skill-state'
import { pendingCtx, PendingContext } from '../pending-context'
import '../legal-actions'
import { askJibianIfNeeded, initPindian, pindianStart, pindianStartWithCard, respondJibian, tianbianValue } from './pindian'

export { tianbianValue } from './pindian'
import '../transient-marks'
import '../damage-opts'
import { DeferredTrickEffect } from '../negate'
import '../rule-hooks'
import { continueJudgePhase, continueTurnFromJudge, continueFromPrepPhase, findJudgeIntervenor, judgeInterveneSkillName, finishTurn, beginActionPhase, finishDrawPhaseAfterXunxun, proceedAfterShuomeng, finishJudgePhaseAndContinue, enterDiscardPhaseOrSkip, startJudgePhase, continueEndPhase, finishDiscardPhaseTail, resumeShuomengPhase } from '../turn-manager'
import { KINGDOM_NAMES, applyFieldMove, discardCardsOf, cardKeepValue, checkTuntian, clearEquipSlot, currentPhaseKey, currentRound, detachCardFromHandOrEquip, hasCardInArea, hasSkill, indexOfGeneral, kingdomOf, maybeTianfengSijian, registerDiscardBatchHook, renjieMarksOf, sameClan, spendRenjie, triggerLianying, triggerXiaoji, tryResetChain, pushReplacedEquip, wineUsableThisTurn } from './base'
import { dropLuoyingAskFor, gainedHandBaseline, ownershipBaseline, pushHuiyunOptions, tuxiPickCap, tuxiShownCard } from './respond-helpers'
import { askChooseTarget, askLuoying, chainGeneral, checkKuanshiPrevent, dealDamage, drawForGeneral, expireXushaoJiePassive, loseHp, maybeHuaiyuanDeathTransfer, maybePingjian, maybeShanduanDamage, maybeWeishuDiscard, maybeZongxuan, registerDamageHook, registerDamageInterceptHook, removeCardFromHandOrEquip, triggerChenqing, triggerJiangJieDiscard, triggerJuejing, triggerLingjuFenxin, triggerNishou, triggerXianfuDamage, triggerYimou, triggerZhendanDraw } from './damage'
import { triggerDamagePassiveSkills } from './damage'
import { initDamageJudge, initDiaochanSpSizhi } from './damage'
import './dying'
export { triggerDamagePassiveSkills } from './damage'
import { markDaili, maybeJianbaiEnd, noteExpansionCardUsed, settleJianbaiKeep, settleJiewuShow, settleJiewuTop } from './expansion-cards'
import { initDuelResponse } from './duel-response'
import { initJudge, performSkillJudge, resolveLuoshenJudge } from './judge'
export { performSkillJudge, resolveLuoshenJudge } from './judge'
import { initDodgeResponse } from './dodge-response'
import { initAutoExecute, registerAutoExecute } from './auto-execute'
import { handleUseCardImpl, initCardUse } from './card-use'
import { initNewBrawlSkills } from './new-brawl-skills'
import { initBrawl2Skills } from './brawl2-skills'
import { initBrawl3Skills } from './brawl3-skills'
import './brawl4-skills'
import { initBrawl5Skills } from './brawl5-skills'
import './brawl6-skills'
import { initWangyuanjiSkills } from './brawl8-skills'
import { initBrawl9Skills } from './brawl9-skills'
import { initClassicExtraSkills } from './classic-extra-skills'
import { finishDrawPhaseTail } from '../turn-phase-flow'
import './brawl11-skills'
import './brawl12-skills'
// 死志（SP貂蝉）受伤后的询问：本文件要用 pindian，只能按注入口径把回调交给 damage
import { maybeDiaochanSpSizhi } from './brawl12-skills'
import './brawl13-skills'
// 侧效应导入：SP蒋干的「对辩」把拦截钩子挂到 dealDamage 上
import './jianggan-sp-skills'
// 侧效应导入：卞玥的「庇族」主动技与「无胁」回合结束询问
import './bianyue-skills'
// 侧效应导入：SP刘备「乘变」的响应处理与延时拼点扣置监听
import { resolveChengbianDuel } from './liubei-sp-skills'
import { initDelayedPindianStart } from './delayed-pindian-start'
import { registerSkillPackages, type SkillPackageDeps } from './skill-packages'
import { onGameActionsInit } from './lifecycle'
import { initWenqinSkills } from './wenqin-skills'
import { maybeKuangaoDefer } from './wenqin-kuangao'
import './xusheng-skills'
import { initXingganningSkills } from './xingganning-skills'
import { initXiahourongSkills } from './xiahourong-skills'
import { initCaomaoSpSkills } from './caomao-sp-skills'
import { initShenpeiSkills } from './shenpei-skills'
import { initBrawl15Skills, maybeCangxinPrevent, maybeZhandingHit } from './brawl15-skills'
import './brawl16-skills'
import { initBrawl17Skills, recordYujinRestriction } from './brawl17-skills'
import { zhangyuPreventDamage } from './brawl18-skills'
import { initBrawl19Skills } from './brawl19-skills'
import { initBrawl20Skills } from './brawl20-skills'
import { initBrawl21Skills, maybeGuanhaiYouqueHit } from './brawl21-skills'
import { guanyuSpYijuePrevent, initBrawl22Skills } from './brawl22-skills'
import { initBrawl23Skills } from './brawl23-skills'
import { initBrawl26Skills, setJudgeRunner } from './brawl26-skills'
import { huanshiDamageBonus, initBrawl24Skills } from './brawl24-skills'
import './target-registry'
import { initBrawl10Skills } from './brawl10-skills'
export { handleUseCardImpl } from './card-use'
// 本回合【杀】的次数上限：怀兵（SP刘封）的「改为」也在这里生效，检查脚本要能量到
export { slashQuotaThisTurn }
export { markDaili, maybeJianbaiEnd, noteExpansionCardUsed, settleJianbaiKeep, settleJiewuShow, settleJiewuTop } from './expansion-cards'
export { cardKeepValue, currentPhaseKey, currentRound, kingdomOf, renjieMarksOf, spendRenjie, tryResetChain } from './base'
export { askLuoying, chainGeneral, checkKuanshiPrevent, dealDamage, expireXuehenCards, expireXushaoJiePassive, loseHp, maybeHuaiyuanDeathTransfer, maybePingjian, maybeShanduanDamage, maybeWeishuDiscard, maybeZongxuan, triggerChenqing, triggerJiangJieDiscard, triggerJuejing, triggerLingjuFenxin, triggerNishou, triggerXianfuDamage, triggerYimou, triggerZhendanDraw } from './damage'

export type { DeferredTrickEffect } from '../negate'
export { checkTuntian, clearEquipSlot, hasSkill, maybeTianfengSijian, pushReplacedEquip, triggerXiaoji } from './base'
export { discardCardsOf } from './base'
// 选项类技能的第二阶段处理器在 ./options；依赖由这个模块注入，保持 index → options 单向
import { createOptionHandlers } from './options'
import { triggerBifaTurnStart } from './responses/card-advantage'
import './responses/control'
import { markCardStateBaseline } from './responses/shared'
import { guardSkill, LIESHI_OPTIONS, askPickCard, expTakeAreaCard } from './skill-primitives'
import { continueYingtuGive } from './chengui-skills'
import './machao-mou-skills'
import './jianggan-skills'
import './zhaoyan-sp-skills'
import './zhangjiao-zhi-skills'
import './pengyang-skills'
export { applyXiubeiGain, isRedCardSuit, expirePingjian, resumeXuanqiuExtra, expShefuNegateAvailable, dropSlashDodgePrompts, applyLingshuResponse, applyDongxuDodge, zuojunCleanupUse, scheduleZuojunCleanup, zuojunTryUse, zuojunTargetsFor, zuojunPickEnemy, zuojunUseNextStep } from './stage-impls'
import { applyXiubeiGain, isRedCardSuit, expirePingjian, resumeXuanqiuExtra, expShefuNegateAvailable, dropSlashDodgePrompts, applyLingshuResponse, applyDongxuDodge, zuojunCleanupUse, scheduleZuojunCleanup, zuojunTryUse, zuojunTargetsFor, zuojunPickEnemy, zuojunUseNextStep } from './stage-impls'
import './wanglun-zu-skills'
import './chengui-skills'
import { initShefu, shefuNegateOnUse, ShefuResume } from './shefu'
import { initChengongSpSkills } from './chengong-sp-skills'
import { initLvboshe } from './lvboshe-skills'
import { initHuatuoSp } from './huatuo-sp-skills'
import { initCaorenSkills } from './caoren-skills'
// 侧效应导入：乱斗池第八批 14 个技能的响应注册
import './brawl28-skills'
// 侧效应导入：神吕布（狂暴/无谋/无前/神愤）与郝昭「整备」
import './brawl29-skills'
// 侧效应导入：阮瑀（兴作 / 妙弦）
import './ruanyu-skills'
import './brawl32-skills'
import './brawl33-skills'
import './zhangyi-skills'
// 侧效应导入：兀突骨（燃殇/悍勇）、谋黄权（巧对/推诚）、族荀莳（清绝/萦香/蹈节）
import './brawl30-skills'
// 侧效应导入：孟获（蛮王/叛侵）、族钟琰（观骨/啸咏/保族）、张芝（笔心/洗墨/飞白）
import './brawl31-skills'
// 侧效应导入：袁绍（会盟/雄望）、公孙瓒（义从）、袁术（倾鼎）
import './brawl34-skills'
// 侧效应导入：吴匡（联诛）、势诸葛亮（空城/远虑）、向宠（维律/同裳）
import './brawl35-skills'
import './brawl36-skills'
import './brawl37-skills'
import './brawl39-skills'
import './brawl40-skills'
import './brawl41-skills'
import './brawl42-skills'
import './brawl44-skills'
import './brawl38-skills'
import './brawl43-skills'
import './brawl45-skills'
import './brawl46-skills'
import { initLiufengSp } from './liufeng-sp-skills'
import { initYanfurenSkills } from './yanfuren-skills'
import { initMifangSkills } from './mifang-skills'
import { initWangjiJie } from './wangji-jie-skills'
import './responses/slash'
import { triggerXianfuHeal } from './responses/support'
// 死志（SP貂蝉）的选目标与拼点分支：依赖 pindian → responses/shared → responses/control，
// 必须排在响应表模块之后加载，否则 index 的 RESPONSE_TABLES 会读到未初始化的表。
import './diaochan-sp-sizhi'
import { initRespondSimple, resolveLuanwuSlashUse } from './respond-simple'
import { initRespondConfirm } from './respond-confirm'
// 爬塔模式专属锦囊的响应处理器：注册表是模块级副作用，import 即生效
import './rogue-skills'
// 红毅（brawl7）与界夏侯渊（征资）的注册原由 turn-start-phase / damage 带进来，
// 这里显式引一次，保证只从 game-actions 入口进来也全部注册
import './brawl7-skills'
import './xiahouyuan-jie-skills'
// 谋庞统（覆火）与谋淳于琼（领戍）的伤害侧实现，从 damage.ts 搬出的注册原语
import './pangtong-skills'
import './chunyuqiong-mou-skills'
import './simayi-shen-skills'
import './zhoutai-skills'
// 受伤后收尾段（狭援 / 悲歌 / 酒池 / 耀武），从 damage.ts 搬出的注册原语
import './yujin-mou-skills'
import './caiwenji-jie-skills'
import './dongzhuo-jie-skills'
import './huaxiong-jie-skills'
import './litong-skills'
// 存活且未濒死段尾部（忘隙 / 点虎 / 智愚 / 引兵），从 damage.ts 搬出的注册原语
import './lidian-skills'
import './huangquan-skills'
import './xunyou-skills'
import './zumao-skills'
// 存活且未濒死段的询问三块（反馈 / 遗计 / 流矢），从 damage.ts 搬出的注册原语
import './simayi-skills'
import './guojia-skills'
import './caoxing-skills'
// 「造成或受到伤害后」段（恩怨 / 权计 / 称象 / 恢拓·明鉴 / 邀名），从 damage.ts 搬出的注册原语
import './fazheng-skills'
import './zhonghui-skills'
import './caochong-skills'
import './caorui-skills'
import './quancong-skills'
// 阵亡结算段（断肠 / 追忆 / 绝烈 / 仇决 / 连破），从 dying.ts 搬出的注册原语
import './bulianshi-skills'
import './sunjian-shan-skills'
import './wenyang-skills'
// 濒死入口段（赍志 / 还阴 / 完杀），从 dying.ts 搬出的注册原语
import './jiaxu-skills'
import './xuncai-zu-skills'
import './xunyu-sp-skills'
// 其他角色的救援询问与劝封前失去技能（仁心 / 补益 / 弘仪），从 dying.ts 搬出的注册原语
import './wuguotai-skills'
import './yanghuiyu-skills'
import './weiyan-skills'
import './chengong-skills'
// 阵亡询问（送丧 / 托孤），从 dying.ts 搬出的注册原语
import './pangtong-sp-skills'
import './caoshuang-skills'
// 伤害后效（抚蛮 / 御策 / 辟田 / 穿屋），从 damage.ts 搬出的注册原语
import './mazhong-skills'
import './manchong-skills'
import './zhenghun-skills'
import './zhanghua-skills'
// 伤害后询问（先著 / 利驭），从 damage.ts 搬出的注册原语；奸雄并入 brawl4
import './zhanghe-shan-skills'
import './lvbu-jie-skills'
// 受伤后的询问（潜龙 / 刚烈），从 damage.ts 搬出的注册原语
import './caomao-skills'
import './xiahoudun-skills'
// 矜谨（SP秦朗）：存活段两处询问，从 damage.ts 搬出
import './qinlang-sp-skills'
// 矢北（沮授）在 damageTakenThisTurn 累加前；诈降（界黄盖）挂在失去体力钩子上
import './jushou-skills'
import './huanggai-skills'
// 分敌（闪朱儁）：擅专之后、存活牌类询问之前
import './zhujun-shan-skills'
// 倾袭（界曹休）：使用【杀】的分支从本包直接引用（无注册副作用）
import './caoxiu-skills'
// 结算前段防止 / 改判（绝情 / 利熏 / 制蛮）：钩子按结算位置接回，核心不再判断技能 id
import './zhangchunhua-skills'
import './lisu-skills'
import './masu-skills'
// 结算中段伤害值修正（链祸 / 骄恣 / 畜鸣）：串行 +1，核心只按位置跑一次
import './cenhun-skills'
import './quyi-skills'
import './chengji-skills'
// 天香（小乔 / 界小乔）：弘仪之后、别君之前
import './xiaoqiao-skills'
// 进谏（骆统）：最前段可能中断、可能改值的钩子
import './luotong-skills'
// 存活段早段：亢锐（SP张翼 10）/ 失路（王瓘 20）/ 勤励（王皑 30），均在 `damageTakenThisTurn` 累加之前
import './zhangyi-sp-skills'
import './wangguan-skills'
// 扣血前中段：修好（邓芝，同协之后）/ 公清（潘濬，逆固之前）/ 无双②（谋吕布，在 brawl2-skills 内）
import './dengzhi-skills'
import './panjun-skills'
// 扣血中段的两个询问型：恪守（陆抗，绝烈之后）/ 竭缘（灵雎，恪守之后）
import './lukang-skills'
import './lingju-skills'
// 扣血尾部记账：狞恶（界典韦，濒死之前）/ 覆斗（谋曹爽，本回合受伤累加之后）
import './dianwei-jie-skills'
import './caoshuang-mou-skills'
// 整函数下沉：明哲（诸葛瑾）/ 泥首（屈晃）/ 评荐（许劭）——核心只留出口，包自注册实现
import './zhugejin-skills'
import './quhuang-skills'
import './xushao-skills'
// 共用 helper 内联：奇才②（界黄月英，装备区失牌否决）/ 寸目（许攸、彭羕，摸牌来源）
import './huangyueying-skills'
import './xuyou-skills'
// 合法目标：空城（诸葛亮，指定目标层面的限制）/ 流转（刘巴，仅锦囊目标）
import './zhugeliang-skills'
import './liuba-skills'
import { runZhuzhiAnguoStep, askZhuzhiAnguoSlash, resolveZhuzhiAnguoSlashChoice, confirmDengzhiSujian } from './respond-batch'
import { GOUDE_KINGDOM, GOUDE_SLASH, ZHENLIE_TRICK_NAMES, advanceTurnGuarded, applyKaigongSwap, applyShize, cannotUseHandCards, drawTwoCount, equippedCount, fuqiBlocksResponse, isZhichiImmune, maybeCongjian, maybeShize, pushFenchengStep, resolveNegateWindow, resolveXiantuCost, triggerChongzhen, triggerFenji, triggerJianying } from './skill-core'
import { binglinResume, binglinStep, confirmXushuJianyanKind, consumeWineBonus, countTuishiFailures, dispatchCardUse, gainRandomCardFrom, getDirectionalTargets, handleBasicCard, handleEquipCard, handleSlashUse, handleTrickCard, handleWushengAttack, isCardUsableAsAttack, markBasicUsed, maybeDoubleSwords, maybeJuewei, maybeQianya, maybeWenyangQuedi, maybeXiaceExtraResolve, maybeZhongyong, noteSlashTargetResolved, resolveGanningShenPoxiPick, resolveMoukuiJingAfter, resolveTrickBorrowSword, resolveTrickDismantle, respondXushuJianyanTarget, resumeSheyanExtra, runDuwuSkill, runFanJianSkill, runQiangyiSkill, runZhanJueSkill, runZhendanSkill, slashDamageOpts, slashQuotaThisTurn, startBinglin, swapSeats, triggerJianjiang, useVirtualSlash, virtualSlashTargetIndices, zhongxinAvailableOf, slashTargetsInRange } from './card-play'
import { AOE_VIRTUAL_TRICKS, MOUYI_OPTIONS, applyJianzhuanOption, applyJieming, applyMouyiSlashDamage, applyXuanzhuResponse, applyZhendanRespond, blockedByQianxi, calcKillDamage, confirmCaseYangzhongJueTuKeep, discardRandomHandCardOf, executeVirtualTrick, flipGeneral, gainRandomTrickCard, handAndEquipOf, handleDodgeSucceededAfterRemoval, markPlayedBasic, maybeLiyanDuliangFailure, pushFieldMoveCardPick, pushFieldMoveDest, pushJieQingxiChoice, putDelayedTrickAs, recastAllHand, resolveBorrowSwordSlashUse, resolveJiandjiangTarget, resolveMoukui, resolveSkillOption, resolveXieshu, resolveZhuimingReveal, resumeMituPindian, sameCardColor, settleXuanzhu, startXiaofanResponse, useVirtualDuel, xiaofanCategoryCount, zhenshanRequiredBasic, zhongxinOptionLabel } from './respond'
import { handleUseSkillImpl, jianyingSlashTargets, pingjianVisitorSkills, slashLimitReached } from './skill-use'
import { applyDongxuForm, borrowHolderCandidates, chooseBaoxiTarget, chooseBingjiCard, chooseBingjiTarget, chooseDaoshuTarget, chooseJinjinCards, chooseJinjinName, chooseJinjinReturnTarget, chooseJinmieTarget, chooseMingfangEndTarget, chooseMingfangRevealTarget, chooseMingfangTarget, chooseQingxiTarget, chooseSilunField, chooseSilunPlace, chooseTongxieTargets, chooseVirtualTrickHolder, chooseVirtualTrickSingleTarget, chooseWenkanTargets, chooseXianyingEndHolder, chooseXianyingEndTarget, chooseXiaofanCard, chooseXiaofanHolder, chooseXiaofanResponse, chooseXiaofanTarget, chooseXinchuanTarget, chooseXuanzhuDiscard, chooseXuanzhuHolder, chooseXuanzhuName, chooseXuanzhuPlace, chooseXuanzhuSlashTarget, chooseXuanzhuTrickTarget, chooseXuanzhuVictim, chooseZuojunOption, chooseZuojunTarget, confirmBaoxi, confirmBolan, confirmCaiwenjiJieBeige, confirmCaiwenjiJieDuanchang, confirmCaomaoJuetao, confirmCaomaoQianlong, confirmDengzhiXiuhao, confirmDongchengChengzhao, confirmDongxuPierce, confirmDuojing, confirmFeiyiHezhong, confirmFeiyiHezhongMode, confirmFuning, confirmGuanpingLongyin, confirmGuojiaTiandu, confirmJiangqinJianyi, confirmLifengShuliangDraw, confirmLingshuPick, confirmLisuKuizhu, confirmLisuKuizhuOption, confirmLiuyanTushe, confirmLiyanDuliangChoice, confirmLiyanFuhan, confirmLiyanFuhanPick, confirmLiyanFuhanSkill, confirmLiyanYongsiDiscard, confirmLukangKeshou, confirmLukangZhuwei, confirmLukangZhuweiBuff, confirmLusuJieHaoshiGuard, confirmLuzhiQingzhong, confirmLvbuJieLiyu, confirmLvbuJingZhanshen, confirmLvfanDiancai, confirmLvfanDiaodu, confirmLvfanDiaoduUse, confirmLvmengJieBotu, confirmLvmengMouKeji, confirmMenghuoSpManwangItem, confirmMenghuoSpPanqin, confirmPangtongSpGuolunSwap, confirmPangtongSpSongsang, confirmQiaozhouXingbu, confirmShanduanChoice, confirmShiji, confirmSilun, confirmSunquanShenDianli, confirmSunshaoBizheng, confirmTongxie, confirmTongxieDamage, confirmWankang, confirmWeicheng, confirmWuguotaiBuyi, confirmWuyanLanjiang, confirmXianying, confirmXianyingEnd, confirmXinchuan, confirmXiongjinOther, confirmXiongjinSelf, confirmXushuZhuhai, confirmYingtu, confirmYujinMouXiayuan, confirmZhouchuYiliePick, confirmZhoutaiFenji, consumeTuishiBuff, finishGezhiDiscard, finishShandao, finishXianyingEnd, gainArmorPoints, juetaoStep, lanjiangDrawStep, lingshuNoDamageThisTurn, maybeXianyingEnd, pickBaoxiCard, pickBolanSkill, pickCaorenMouJushouCard, pickDaoshuGive, pickFuningDiscard, pickJieTianxiangCard, pickJieXuanhuoGive, pickJueTuDiscard, pickLisuKuizhuDiscard, pickLisuKuizhuGain, pickLisuLixunDiscard, pickLvfanDiaodu, pickLvmengMouKejiCard, pickPiaolingDiscard, pickShijiCard, pickSilunCard, pickSunquanShenYuheng, pickSunshaoBizhengDiscard, pickWenkanDiscard, pickXianyingDiscard, pickXinchuanDiscard, pushGezhiGive, resumeAfterBizheng, virtualTrickTargetCandidates, xiaofanAfter } from './skill-asks'
import { maybeHongyuan, maybePangtongLianhuanDefer, maybeWeishuDraw, maybeXuanqiu, maybeYidianDefer, maybeYingtuTrigger, triggerWujingDuelResolved, weishuSelfDrawIds } from './skill-hooks'
import {
    lipanBackfireNext, respondDanyi, respondDaoshuSuit, respondJieXuanhuoTarget,
    respondJueTuTarget, respondLipanBackfire, respondLipanConfirm, respondLisuKuizhuDamage,
    respondLisuKuizhuTarget, respondLvfanDiaoduTarget, respondMingfangShow, respondPangtongFuhuoConvert,
    respondPangtongLianhuan, respondPiaolingTarget, respondStabDiscard, respondSunshaoBizhengTarget,
    respondSunshaoYidian, respondTianfengSijianTarget, respondTongxieSlash, respondWankangSlash,
    respondWenkanChoice, respondWuyanLanjiangAsk, respondWuyanLanjiangDamage, respondWuyanLanjiangDraw,
} from './skill-response'
import {
    CHENGQI_AOE_NAMES, CHENGQI_NAMES, handleChengqi, handleFenjian,
    handleLingjuJieyuanConfirm, isChengqiSlash, performChengqiUse, pushShandaoPick,
    resolveBaozu, resolveFenjianChoice, resolveHuanghan, resolveJianji,
    resolveJiaozhaoVirtual, resolveLilunRecast, resolveMingdian, resolveMoukuiJing,
    resolveYuzhiReveal, runBaoxinTaotao, runCaorenMouJushou, runChengjiTousui,
    runChenlinSongci, runChunyuqiongMouLingshu, runCuiyanZundi, runDuyuPozhou,
    runDuyuSanchen, runGaolanJungong, runLiuxieMizhao, runLiuyanLimu,
    runLukaiXuanzhu, runLushuJingDingzhou, runLushuJingTamo, runLvmengMouKeji,
    runManchongJunxing, runMazhongFuman, runPeixiuJuezhi, runQianzhaoWeifu,
    runQiuxinTrick, runZhangheShanXianzhu, runZhangliaoShanZhengbing, runSunchenShiNigu,
    runSunchenZigu, runTianchouShandao, runTianfengGanggeng, runWuguotaiGanlu,
    runWuxianZuYirong, runXizhengWenkan, runYanghuChongxin, runYangyanXianwan,
    runYangyanXuanbei, runZhanghuaJianhe, runZhenghunQiangzhi, runZhouchuYilie,
    runZhuranMouJielu, useJinjin, useJinmie, useLilunCard,
    useLujingTanfeng, useLukangGucheng, useLuyushengShixi, useQingxi,
    useShixiRecord, useVirtualSlashMulti, useWanglingBolong, useYangxiuJiewu,
    useZuojun,
} from './skill-resolve'
export * from './skill-resolve'

export * from './skill-response'

export * from './skill-hooks'

export * from './skill-asks'

export * from './skill-use'

export * from './respond'

export * from './card-play'

export * from './skill-core'

export * from './respond-batch'

export { triggerBifaTurnStart } from './responses/card-advantage'
export { markCardStateBaseline } from './responses/shared'
export { triggerXianfuHeal } from './responses/support'

// 技能登记表：只放"处理器在别的模块"的 register* 调用，实现按武将留在各自包里。
// 放在所有 import / 再导出之后，保证它执行时依赖模块都已求值。
import './skill-wiring'
// 自注册的技能包：登记与实现在包内，加载即登记
import './wanghun-zu-skills'
import './chenlin-skills'
import './sunluyu-skills'
import './wangguang-zu-skills'

import { setJianmieColor, takeJianmieColor } from './jianmie-colors'
import { nearestOtherIndexes, visitorWeakness, xunyouZuDaojieOption } from './skill-side-effects'
export { grantJilue } from './skill-side-effects'




// ─── 基本牌 ──────────────────────────────────────────────────

    
/** 技能第二阶段处理器：键为 skillId，表项即原 switch 的 case */

for (const [skillId, handler] of Object.entries(createOptionHandlers({
    advanceTurnGuarded, applyJianzhuanOption, applyJieming, discardRandomHandCardOf, flipGeneral,
    gainRandomCardFrom, grantJieQingxiBonus, handleBasicCard, isCardUsableAsAttack, jianyingSlashTargets,
    markBasicUsed, pindianStart, pingjianVisitorSkills, pushFenchengStep, pushJieQingxiChoice,
    resolveJiaozhaoVirtual, resolveMoukui, resolveMoukuiJing, resolveZhuimingReveal,
    setJianmieColor, takeJianmieColor, triggerFenji, triggerJianying,
    useVirtualDuel, useVirtualSlash, visitorWeakness, xunyouZuDaojieOption,
    runZhuzhiAnguoStep, askZhuzhiAnguoSlash, resolveZhuzhiAnguoSlashChoice,
}))) registerSkillOption(skillId, handler)

/** 倾袭（界曹休）：记录该目标本次【杀】伤害+1 */
export function grantJieQingxiBonus(attacker: GeneralInstance, cardId: string, targetIdx: number): void {
    if (!cardId) return
    if (attacker.qingxiBonusCardId !== cardId) {
        attacker.qingxiBonusCardId = cardId
        attacker.qingxiBonusTargets = []
    }
    const list = attacker.qingxiBonusTargets ?? (attacker.qingxiBonusTargets = [])
    if (!list.includes(targetIdx)) list.push(targetIdx)
}

/** 建局询问（述志 / 巧计 / 闪张辽势力）与盈门访客：实现在 ./setup，此处聚合导出供检查脚本与既有调用方使用 */
export { refillYingmenVisitors, triggerKingdomChoose, triggerQiaojiChoose, triggerShuzhiChoose } from './setup'




// ─────────────────────────────────────────────────────────────
// 界曹植：落英 / 酒诗 / 成章
// ─────────────────────────────────────────────────────────────

/** 族王浑 / 族王沦 / 族王广技能响应：技能响应处理器，键为 `响应类型|skillId` */

// ─────────────────────────────────────────────────────────────
// 主动技注册表：新技能只需在这里注册，不必再往 switch 里加 case
// ─────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────
// 技能响应注册表：按（响应类型 + skillId）查表
// ─────────────────────────────────────────────────────────────
import { buildResponseTables, registerResponseTables } from './response-assembly'

/** 供 responses/ 各流派响应表使用的内部结算函数；不属于对外接口 */
export { CHENGQI_AOE_NAMES, CHENGQI_NAMES, CHENGQI_SELF_NAMES, GOUDE_KINGDOM, GOUDE_SLASH, KINGDOM_NAMES, applyFieldMove, applyJieli, applyKaigongSwap, applyShize, askJibianIfNeeded, canHuiyunUse, chengqiTargetsOf, discardRandomHandCardOf, dispatchCardUse, finishGezhiDiscard, finishShandao, flipGeneral, gainRandomTrickCard, handleLingjuJieyuanConfirm, performChengqiUse, pindianStart, pushFieldMoveCardPick, pushFieldMoveDest, pushGezhiGive, pushJungongTarget, pushShandaoPick, putDelayedTrickAs, recastAllHand, resolveBaozu, resolveFenjianChoice, resolveHuanghan, resolveJianji, resolveLilunRecast, resolveMingdian, resolveTrickBorrowSword, resolveTrickDismantle, resolveXieshu, runQiuxinTrick, startGezhi, swapSeats, takeShandaoCard, useLilunCard, useShixiRecord, useVirtualSlash, weishuSelfDrawIds, xianzhuReuseTargets }



import { xiaofanCardUsable } from './xiaofan-usable'
import { CHENGQI_SELF_NAMES, continuePlayPhaseEnd, applyJieli, chengqiTargetsOf, xianzhuReuseTargets, takeShandaoCard, pushJungongTarget, canHuiyunUse, startGezhi } from './response-impls'
export { continuePlayPhaseEnd } from './response-impls'

export { xiaofanCardUsable } from './xiaofan-usable'
export { exportJianmieColors, importJianmieColors } from './jianmie-colors'

// ── 渡江（谋吕蒙）──
// 实现在 lvmeng-mou-skills.ts：turn-start-phase 也要用同一份判定，不能从 index 反向引用
export { maybeLvmengMouDujiang } from './lvmeng-mou-skills'

// ─────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────
/** 技能包的引擎回调：由 index 组装一次，交给 registerSkillPackages 分发 */
const SKILL_PACKAGE_DEPS: SkillPackageDeps = {
    useVirtualSlash,
    flipGeneral,
    removeCardFromHandOrEquip,
    finishTurn,
    drawForGeneral,
    handleBasicCard,
    handleTrickCard,
    putDelayedTrickAs,
    askPickCard,
    advanceTurnGuarded,
    continueFromPrepPhase,
    loseHp,
// 长醉②：装备牌当【酒】——与酒池同一入口，次数与「本回合已饮过酒」都由 handleBasicCard 卡
        useCardAsWine: (state, general, card) => {
        const idx = general.hand.indexOf(card)
        if (idx < 0) return { error: '手牌中没有此牌' }
        const converted: Card = {
            ...card, name: BasicCardName.WINE, category: CardCategory.BASIC, nature: undefined,
        }
        return handleBasicCard(state, general, converted, idx, [general])
    },
// 保城②：♥回收链走完后，接着逐张使用展示区里的【杀】
        resumeBinglin: (state, caster, targetIdx, revealed) =>
        binglinStep(state, caster, targetIdx, revealed, 0, []),
    noteSlashTargetResolved: (state, card) => noteSlashTargetResolved(state, card),
    dealDamage: (state, attacker, target, amount, cardId, opts) =>
        dealDamage(state, attacker, target, amount, cardId, opts as any),
    performSkillJudge,
    pindianStart,
    pindianStartWithCard,
    resumeActionPhase: (state, general) => beginActionPhase(state, general),
    endTurnAfterDailao: (state, general) => enterDiscardPhaseOrSkip(state, general),
    useVirtualSlashMulti,
    executeVirtualTrick: (state, user, trick, suit, value, targetIndices, isVirtual) =>
        executeVirtualTrick(state, user, trick as TrickCardName, suit, value, targetIndices, isVirtual),
    useHandCard: (state, general, cardId) => handleUseCardImpl(state, general.playerId, { cardId, targetIndices: [] }),
    // 弘雅（星诸葛瑾）：询问结束后带 __hongyaResume 重新执行这次用牌
    resumeCardUse: (state, playerId, data) => handleUseCardImpl(state, playerId, data as any),
    finishDrawPhaseTail,
    isCardUsableAsAttack,
    // 观骨（族钟琰）：从牌堆顶/他人手牌取一张当手牌使用，目标询问与嚣翻同一套口径
    dispatchCardUse,
    askChooseTarget,
    slashTargetIndices: (state, general) => virtualSlashTargetIndices(state, general),
    // 「真正打得到」的【杀】目标：凶算 / 将驰 询问「使用一张【杀】」时用它，避免候选里出现范围外的人
    slashTargetsInRange: (state, general) => slashTargetsInRange(state, general),
    isUsableAsAttack: (general, card) => isCardUsableAsAttack(general, card),
    trickTargetIndices: (state, general, name) => virtualTrickTargetCandidates(state, general, name, false),
    borrowHolders: (state, general) => borrowHolderCandidates(state, general, false),
    aoeTricks: AOE_VIRTUAL_TRICKS,
    cardUsableNow: (state, general, card) => xiaofanCardUsable(state, general, card),
    // 巧对（谋黄权）：额外结算一次走与狭策同一套入口
    handleSlashUse,
}

/**
 * 一次性装配：响应表与技能包的登记都在这里发生（模块体不再注册）。
 *
 * 必须在所有技能包 / 响应表模块求值完之后调用一次；漏调用的症状不是报错，
 * 而是响应处理器查不到、技能处理器为空 —— 也就是「这名武将永远白板」。
 * 调用点：engine/local-match.ts 的 createLocalMatch（应用与检查的共同建局入口）、
 * checks/harness.ts（不建局的用例）、engine/local-dispatch.ts、engine/selfplay-step.ts。
 * 幂等，重复调用无副作用。
 */

/** 穿屋（张华）：回合结束时恢复本回合失去的技能 */
export function restoreChuanwu(state: GameState): void {
    for (const g of state.generals) {
        if (!g.chuanwuLost?.length) continue
        if (g.chuanwuTurn !== state.turnSerial) continue
        const lost = new Set(g.chuanwuLost)
        g.lostSkills = (g.lostSkills ?? []).filter(id => !lost.has(id))
        g.chuanwuLost = []
    }
}

/**
 * 善刀取牌：只从手牌/装备区取。装备按“失去”结算（触发枭姬等，但不走奇才的弃置取消），
 * 手牌在双方信息不对称时由引擎随机抽一张。
 */
export function expireBolan(state: GameState): void {
    for (const general of state.generals) {
        const granted = general.bolanGranted
        if (!granted) continue
        general.acquiredSkills = (general.acquiredSkills ?? []).filter(id => id !== granted)
        general.bolanGranted = undefined
        addLog(state, `【${getGeneralName(general)}】【博览】结束，失去技能【${getSkillDefById(granted)?.name ?? granted}】`)
    }
}

/** 从手牌里找出义烈可用的两张同色牌（AI / 界面提示用） */
export function yiliePair(general: GeneralInstance): Card[] | undefined {
    for (let i = 0; i < general.hand.length; i++) {
        for (let j = i + 1; j < general.hand.length; j++) {
            if (sameCardColor(general.hand[i], general.hand[j])) {
                return [general.hand[i], general.hand[j]]
            }
        }
    }
    return undefined
}

/** 额外出牌阶段结束：所有同势力其他角色依次可将一张牌当【决斗】对许攸使用 */
export function startLipanBackfirePhase(state: GameState, xuyou: GeneralInstance): void {
    const xIdx = indexOfGeneral(state, xuyou)
    const kingdom = kingdomOf(xuyou)
    const seats: number[] = []
    const n = state.generals.length
    for (let step = 1; step < n; step++) {
        const i = (xIdx + step) % n
        const g = state.generals[i]
        if (g?.alive && i !== xIdx && kingdomOf(g) === kingdom) seats.push(i)
    }
    addLog(state, `【${getGeneralName(xuyou)}】【离叛】额外出牌阶段结束，同势力角色可将其一张牌当【决斗】对其使用`)
    lipanBackfireNext(state, xIdx, seats, 0)
}

/** 同协：赵俨的下回合开始时，清除上一轮发放的“协”标记 */
export function expireTongxieMarks(state: GameState, general: GeneralInstance): void {
    const ownerIdx = indexOfGeneral(state, general)
    for (const g of state.generals) {
        if (g.tongxieBy !== ownerIdx) continue
        g.tongxieBy = undefined
        g.tongxieLostHpTurn = undefined
    }
}

onGameActionsInit(() => {
    registerResponseTables(buildResponseTables())
    registerSkillPackages(SKILL_PACKAGE_DEPS)
})
