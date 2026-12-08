




import { GameState, GeneralInstance, Card, TurnPhase, ResponseType, BasicCardName, TrickCardName, TrickType, EquipSlot, CardSuit, IntentUseCard, IntentUseSkill, IntentRespond, CardCategory, SkillType, SkillTrigger } from 'sgsoffline-shared'
import { addLog, getAttackRange } from '../game-state'
import { drawCards, ensureDeck } from '../deck'
import { cardDisplayName, cardFullName, suitSymbol } from '../card-utils'
import { cardNameLength } from '../card-name-length'
import { getGeneralById, getGeneralName, getSkillDefById } from '../generals'
import '../position-score'
import '../ai-memory'
import '../public-events'
import { randomInt } from '../rng'
import '../skill-limit'
import '../combat-stats'
import '../general-metrics'
import { registerSkillHandler, resolveTargets, registerSkillResponse, registerSkillResponseMatched, registerSkillOption, ResponseHandler, SkillHandler, SkillOptionHandler } from '../skill-registry'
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
import { KINGDOM_NAMES, applyFieldMove, discardCardsOf, cardKeepValue, checkTuntian, clearEquipSlot, currentPhaseKey, currentRound, detachCardFromHandOrEquip, findCardInHandOrEquip, hasCardInArea, hasSkill, indexOfGeneral, kingdomOf, maybeTianfengSijian, registerDiscardBatchHook, renjieMarksOf, sameClan, spendRenjie, triggerLianying, triggerXiaoji, tryResetChain, pushReplacedEquip, wineUsableThisTurn } from './base'
import { askChooseTarget, askLuoying, chainGeneral, checkKuanshiPrevent, dealDamage, drawForGeneral, expireXushaoJiePassive, loseHp, maybeHuaiyuanDeathTransfer, maybePingjian, maybeShanduanDamage, maybeWeishuDiscard, maybeZongxuan, registerDamageHook, registerDamageInterceptHook, removeCardFromHandOrEquip, triggerChenqing, triggerJiangJieDiscard, triggerJuejing, triggerLingjuFenxin, triggerNishou, triggerXianfuDamage, triggerYimou, triggerZhendanDraw } from './damage'
import { jizhiDrawOnce, triggerDamagePassiveSkills } from './damage'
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
import { ARCHETYPE_RESPONSE_TABLES } from './responses'
// 选项类技能的第二阶段处理器在 ./options；依赖由这个模块注入，保持 index → options 单向
import { createOptionHandlers } from './options'
import { triggerBifaTurnStart } from './responses/card-advantage'
import './responses/control'
import { LIESHI_OPTIONS, askPickCard, markCardStateBaseline } from './responses/shared'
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
import { initRespondBatch, runZhuzhiAnguoStep, askZhuzhiAnguoSlash, resolveZhuzhiAnguoSlashChoice, confirmDengzhiSujian } from './respond-batch'
import { GOUDE_KINGDOM, GOUDE_SLASH, ZHENLIE_TRICK_NAMES, advanceTurnGuarded, applyKaigongSwap, applyShize, cannotUseHandCards, drawTwoCount, equippedCount, fuqiBlocksResponse, isZhichiImmune, maybeCongjian, maybeShize, pushFenchengStep, resolveNegateWindow, resolveXiantuCost, triggerChongzhen, triggerFenji, triggerJianying } from './skill-core'
import { binglinResume, binglinStep, confirmXushuJianyanKind, consumeWineBonus, countTuishiFailures, dispatchCardUse, gainRandomCardFrom, getDirectionalTargets, handleBasicCard, handleEquipCard, handleSlashUse, handleTrickCard, handleWushengAttack, isCardUsableAsAttack, markBasicUsed, maybeDoubleSwords, maybeJuewei, maybeQianya, maybeWenyangQuedi, maybeXiaceExtraResolve, maybeZhongyong, noteSlashTargetResolved, resolveGanningShenPoxiPick, resolveMoukuiJingAfter, resolveTrickBorrowSword, resolveTrickDismantle, respondXushuJianyanTarget, resumeSheyanExtra, runDuwuSkill, runFanJianSkill, runQiangyiSkill, runZhanJueSkill, runZhendanSkill, slashDamageOpts, slashQuotaThisTurn, startBinglin, swapSeats, triggerJianjiang, useVirtualSlash, virtualSlashTargetIndices, zhongxinAvailableOf, slashTargetsInRange } from './card-play'
import { AOE_VIRTUAL_TRICKS, MOUYI_OPTIONS, applyJianzhuanOption, applyJieming, applyMouyiSlashDamage, applyXuanzhuResponse, applyZhendanRespond, blockedByQianxi, calcKillDamage, confirmCaseYangzhongJueTuKeep, discardRandomHandCardOf, executeVirtualTrick, flipGeneral, gainRandomTrickCard, handAndEquipOf, handleDodgeSucceededAfterRemoval, markPlayedBasic, maybeLiyanDuliangFailure, pushFieldMoveCardPick, pushFieldMoveDest, pushJieQingxiChoice, putDelayedTrickAs, recastAllHand, resolveBorrowSwordSlashUse, resolveJiandjiangTarget, resolveMoukui, resolveSkillOption, resolveXieshu, resolveZhuimingReveal, resumeMituPindian, sameCardColor, settleXuanzhu, startXiaofanResponse, useVirtualDuel, xiaofanCategoryCount, zhenshanRequiredBasic, zhongxinOptionLabel } from './respond'
import { handleUseSkillImpl, jianyingSlashTargets, pingjianVisitorSkills, slashLimitReached } from './skill-use'
import { applyDongxuForm, borrowHolderCandidates, chooseBaoxiTarget, chooseBingjiCard, chooseBingjiTarget, chooseDaoshuTarget, chooseJinjinCards, chooseJinjinName, chooseJinjinReturnTarget, chooseJinmieTarget, chooseMingfangEndTarget, chooseMingfangRevealTarget, chooseMingfangTarget, chooseQingxiTarget, chooseSilunField, chooseSilunPlace, chooseTongxieTargets, chooseVirtualTrickHolder, chooseVirtualTrickSingleTarget, chooseWenkanTargets, chooseXianyingEndHolder, chooseXianyingEndTarget, chooseXiaofanCard, chooseXiaofanHolder, chooseXiaofanResponse, chooseXiaofanTarget, chooseXinchuanTarget, chooseXuanzhuDiscard, chooseXuanzhuHolder, chooseXuanzhuName, chooseXuanzhuPlace, chooseXuanzhuSlashTarget, chooseXuanzhuTrickTarget, chooseXuanzhuVictim, chooseZuojunOption, chooseZuojunTarget, confirmBaoxi, confirmBolan, confirmCaiwenjiJieBeige, confirmCaiwenjiJieDuanchang, confirmCaomaoJuetao, confirmCaomaoQianlong, confirmDengzhiXiuhao, confirmDongchengChengzhao, confirmDongxuPierce, confirmDuojing, confirmFeiyiHezhong, confirmFeiyiHezhongMode, confirmFuning, confirmGuanpingLongyin, confirmGuojiaTiandu, confirmJiangqinJianyi, confirmLifengShuliangDraw, confirmLingshuPick, confirmLisuKuizhu, confirmLisuKuizhuOption, confirmLiuyanTushe, confirmLiyanDuliangChoice, confirmLiyanFuhan, confirmLiyanFuhanPick, confirmLiyanFuhanSkill, confirmLiyanYongsiDiscard, confirmLukangKeshou, confirmLukangZhuwei, confirmLukangZhuweiBuff, confirmLusuJieHaoshiGuard, confirmLuzhiQingzhong, confirmLvbuJieLiyu, confirmLvbuJingZhanshen, confirmLvfanDiancai, confirmLvfanDiaodu, confirmLvfanDiaoduUse, confirmLvmengJieBotu, confirmLvmengMouKeji, confirmMenghuoSpManwangItem, confirmMenghuoSpPanqin, confirmPangtongSpGuolunSwap, confirmPangtongSpSongsang, confirmQiaozhouXingbu, confirmShanduanChoice, confirmShiji, confirmSilun, confirmSunquanShenDianli, confirmSunshaoBizheng, confirmTongxie, confirmTongxieDamage, confirmWankang, confirmWeicheng, confirmWuguotaiBuyi, confirmWuyanLanjiang, confirmXianying, confirmXianyingEnd, confirmXinchuan, confirmXiongjinOther, confirmXiongjinSelf, confirmXushuZhuhai, confirmYingtu, confirmYujinMouXiayuan, confirmZhouchuYiliePick, confirmZhoutaiFenji, consumeTuishiBuff, expTakeAreaCard, finishGezhiDiscard, finishShandao, finishXianyingEnd, gainArmorPoints, juetaoStep, lanjiangDrawStep, lingshuNoDamageThisTurn, maybeXianyingEnd, pickBaoxiCard, pickBolanSkill, pickCaorenMouJushouCard, pickDaoshuGive, pickFuningDiscard, pickJieTianxiangCard, pickJieXuanhuoGive, pickJueTuDiscard, pickLisuKuizhuDiscard, pickLisuKuizhuGain, pickLisuLixunDiscard, pickLvfanDiaodu, pickLvmengMouKejiCard, pickPiaolingDiscard, pickShijiCard, pickSilunCard, pickSunquanShenYuheng, pickSunshaoBizhengDiscard, pickWenkanDiscard, pickXianyingDiscard, pickXinchuanDiscard, pushGezhiGive, resumeAfterBizheng, virtualTrickTargetCandidates, xiaofanAfter } from './skill-asks'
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


export { triggerBifaTurnStart } from './responses/card-advantage'
export { markCardStateBaseline } from './responses/shared'
export { triggerXianfuHeal } from './responses/support'

/**
 * 翦灭（界张春华）：双方同时选色，先选一方的颜色暂存在这里，
 * 等双方都选完才公开——不允许从日志或待响应上下文里读出对方颜色。
 */
const jianmiePendingColors = new WeakMap<GameState, Map<number, string>>()

function setJianmieColor(state: GameState, generalIndex: number, color: string): void {
    let bag = jianmiePendingColors.get(state)
    if (!bag) {
        bag = new Map()
        jianmiePendingColors.set(state, bag)
    }
    bag.set(generalIndex, color)
}

export function takeJianmieColor(state: GameState, generalIndex: number): string | undefined {
    const bag = jianmiePendingColors.get(state)
    const color = bag?.get(generalIndex)
    bag?.delete(generalIndex)
    return color
}

/** 翦灭暂存色：断点续局时随局面落盘，否则恢复后先选方的颜色会丢 */
export function exportJianmieColors(state: GameState): Array<[number, string]> {
    const bag = jianmiePendingColors.get(state)
    return bag ? [...bag] : []
}

export function importJianmieColors(state: GameState, entries: Array<[number, string]> | null | undefined): void {
    if (!entries || entries.length === 0) return
    jianmiePendingColors.set(state, new Map(entries))
}

/** 所有需要“牌区变化”检测的入口统一调用 */
const gainedHandBaseline = new WeakMap<GameState, Map<number, Set<string>>>()

/**
 * 记录每名角色本回合获得的牌（自书/素俭）。
 * 摸牌、获得、取回的入口太多，统一按动作前后的手牌差集判定。
 * 同一处差集也用于“补牌”：队友的牌进入其手牌记一次辅助。
 */
const ownershipBaseline = new WeakMap<GameState, Map<number, Set<string>>>()

/** 距离最近的其余角色下标（矫诏用） */
function nearestOtherIndexes(state: GameState, general: GeneralInstance): number[] {
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && g !== general)
    if (candidates.length === 0) return []
    const dist = (g: GeneralInstance) => getAttackRange(general, g, state.generals).distance
    const min = Math.min(...candidates.map(({ g }) => dist(g)))
    return candidates.filter(({ g }) => dist(g) === min).map(({ idx }) => idx)
}

/**
 * 晖云（胡班）：【火攻】结算结束后，选择一个本轮尚未用过的选项
 */
function pushHuiyunOptions(state: GameState, owner: GeneralInstance): void {
    if (!owner.alive || !hasSkill(owner, 'huban_huiyun')) return
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'huban_huiyun')) return
    const target = state.generals[owner.huiyunTargetIndex ?? -1]
    if (!target?.alive) return
    const round = currentRound(state)
    const used = owner.huiyunUsedRound ?? {}
    const options = [
        ...(used['shown'] !== round
            ? [{ action: 'shown', label: '令目标使用其展示的牌，然后重铸你的所有手牌' }] : []),
        ...(used['hand'] !== round && target.hand.length > 0
            ? [{ action: 'hand', label: '令目标使用一张手牌，然后重铸展示牌' }] : []),
        ...(used['draw'] !== round
            ? [{ action: 'draw', label: '令目标摸一张牌' }] : []),
    ]
    if (options.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(owner),
        context: {
            skillId: 'huban_huiyun', skillName: '晖云',
            description: `【火攻】结算结束，令【${getGeneralName(target)}】选择一项`,
            options,
            huiyunTargetIndex: state.generals.indexOf(target),
            huiyunShownCardId: owner.huiyunShownCardId,
        },
    })
}

/** 评荐：时机结束时失去刚获得的技能（timing 传 undefined 则无条件移除） */
export function expirePingjian(
    state: GameState,
    owner: GeneralInstance,
    timing?: 'action' | 'end' | 'damage',
): void {
    const granted = owner.pingjianGranted
    if (!granted) return
    if (timing && owner.pingjianTiming !== timing) return
    owner.acquiredSkills = (owner.acquiredSkills ?? []).filter(id => id !== granted)
    owner.pingjianGranted = undefined
    owner.pingjianTiming = undefined
    owner.pingjianTurn = undefined
    addLog(state, `【${getGeneralName(owner)}】【评荐】时机结束，失去技能【${getSkillDefById(granted)?.name ?? granted}】`)
}

/** 晖云：该牌是否能被目标“使用” */
function canHuiyunUse(card: Card): boolean {
    if (card.category === CardCategory.BASIC) return card.name !== BasicCardName.DODGE
    return card.category === CardCategory.TRICK || card.category === CardCategory.EQUIPMENT
}

/**
 * 访客的强弱：分越低越强。“移去另一张访客”时留强的、去弱的，下回合才可能补到更好的武将。
 * 负面技能（止息/叛杀等）与大体力武将计为更“弱”（更应被移去）。
 */
function visitorWeakness(generalId: string): number {
    const def = getGeneralById(generalId)
    if (!def) return 100
    const negativeSkills = ['sunluyu_zhixi', 'dingyuan_pansha', 'sunluyu_mumu']
    let score = 0
    for (const s of def.skills) {
        if (negativeSkills.includes(s.id)) score += 40
        else if (s.type === SkillType.LOCKED) score += 4
        else if (s.trigger === SkillTrigger.ACTIVE) score += 10
        else score += 16
    }
    if (def.maxHp >= 4) score += 3
    return score
}

/** 拜印（神司马懿·觉醒技）：授予【极略】及五个子技能 */
export function grantJilue(state: GameState, general: GeneralInstance): void {
    const granted = [
        'simayi_shen_jilue', 'simayi_shen_guicai', 'simayi_shen_fangzhu',
        'simayi_shen_jizhi', 'simayi_shen_zhiheng', 'simayi_shen_wansha',
    ]
    const owned = general.acquiredSkills ?? []
    general.acquiredSkills = [...owned.filter(id => !granted.includes(id)), ...granted]
    addLog(state, `【${getGeneralName(general)}】获得【极略】（鬼才 / 放逐 / 集智 / 制衡 / 完杀）`)
}

/** 集智询问回答后，重新进入用牌流程（skipDraw = 玩家放弃发动） */
function resumeJizhiUse(state: GameState, ctx: PendingContext, skipDraw: boolean): void {
    const caster = state.generals[(ctx.jizhiCasterIndex as number) ?? -1]
    if (!caster?.alive) return
    const cardIdx = caster.hand.findIndex((c) => c.id === ctx.jizhiCardId)
    if (cardIdx === -1) return
    const card = caster.hand[cardIdx]
    const targets = resolveTargets(state, { targetIndices: (ctx.jizhiTargetIndices as number[]) ?? [] })
    dispatchCardUse(state, caster, card, cardIdx, targets, {
        ...((ctx.jizhiExtra as Record<string, unknown>) ?? {}),
        __jizhiResume: true,
        __jizhiSkip: skipDraw,
    })
}

// ─── 基本牌 ──────────────────────────────────────────────────

/**
 * 突袭拿到的牌要不要写进日志：拿的是自己人的牌时牌面本来就在我方视野里，
 * 敌方互相偷牌则只记“一张手牌”。
 */
function tuxiShownCard(state: GameState, taker: GeneralInstance, victim: GeneralInstance, card: Card): string {
    const viewer = state.players['human']?.faction
    const visible = !viewer || taker.faction === viewer || victim.faction === viewer
    return visible ? cardFullName(card) : '一张手牌'
}

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'masu_sanyao_target', ((state, general, pending, data) => {
    const syCtx = (pending as { context: Record<string, any> }).context
    state.pendingResponseQueue.shift()
    const syCands = (syCtx.candidateIndices as number[]) ?? []
    const syMax = Math.max(1, (syCtx.maxPicks as number) ?? 1)
    const syPicks = [...new Set((data.targetIndices ?? (data.targetIndex !== undefined ? [data.targetIndex] : []))
        .filter((i: number) => syCands.includes(i)))].slice(0, syMax)
    if (syPicks.length === 0) return
    for (const idx of syPicks) {
        const victim = state.generals[idx]
        if (!victim?.alive) continue
        addLog(state, `【${getGeneralName(general)}】【散谣】对【${getGeneralName(victim)}】造成1点伤害`)
        dealDamage(state, general, victim, 1)
    }
}) as ResponseHandler)

    // ── 蹈节（族荀攸 / 族荀采 / 族荀谌）：失去1点体力或失去一个锁定技，然后令一名同族角色获得此牌
const xunyouZuDaojieOption: SkillOptionHandler = (state, general, pending, action) => {
    const ctx = pendingCtx(pending)
    const name = getGeneralName(general)
    state.pendingResponseQueue.shift()
    if (action === 'loseSkill') {
        const djLostId = ctx.daojieLockedSkillId as string | undefined
        if (!djLostId) return
        general.lostSkills = [...(general.lostSkills ?? []), djLostId]
        addLog(state, `【${name}】【蹈节】失去锁定技【${getSkillDefById(djLostId)?.name ?? djLostId}】`)
    } else {
        loseHp(state, general, 1)
        addLog(state, `【${name}】【蹈节】失去1点体力`)
    }
    const djCardId = ctx.daojieCardId as string
    const djIdx = state.discard.findIndex(c => c.id === djCardId)
    if (djIdx < 0) return
    const djCard = state.discard.splice(djIdx, 1)[0]
    // 同族 = 同姓氏且拥有宗族技（如【蹈节】）的角色；没有同族时自己收回此牌
    const djAlly = state.generals.find(g =>
        g.alive && g !== general && sameClan(general, g)
        && (getGeneralById(g.generalId)?.skills ?? []).some(s => s.id.endsWith('_daojie')))
    const djRecipient = djAlly ?? general
    djRecipient.hand.push(djCard)
    addLog(state, `【${name}】【蹈节】令【${getGeneralName(djRecipient)}】获得${cardFullName(djCard)}`)
    return
}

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

// 拼点流程在 ./pindian；结算依赖（伤害、虚拟杀、修备收益）在这里注入，保持 index → pindian 单向
initDelayedPindianStart(pindianStart)


initPindian({
    applyXiubeiGain, calcKillDamage, dropSlashDodgePrompts,
    gainRandomCardFrom, handAndEquipOf, slashDamageOpts, useVirtualSlash,
    continueMitu: resumeMituPindian,
    recordYujinRestriction,
})

// 决斗响应在 ./duel-response；结算依赖在这里注入，保持 index → duel-response 单向
initDuelResponse({
    triggerChengbianDuelResolved: resolveChengbianDuel,
    applyXuanzhuResponse, applyZhendanRespond, applyLingshuResponse, blockedByQianxi, isCardUsableAsAttack,
    markPlayedBasic, maybeShize, startXiaofanResponse, triggerChongzhen, triggerWujingDuelResolved,
})

// 判定流程在 ./judge；结算依赖在这里注入，保持 index → judge 单向
initJudge({
    advanceTurnGuarded,
    calcKillDamage, flipGeneral, handleDodgeSucceededAfterRemoval, maybeShize, slashDamageOpts,
})

// 弘仪（羊徽瑜）在伤害时机发起判定：judge.ts 依赖 damage.ts，反过来注入以免成环
initDamageJudge(performSkillJudge)

// 死志（SP貂蝉）：受伤后的询问由 brawl12 提供，damage 只持有回调
initDiaochanSpSizhi((state, general) => maybeDiaochanSpSizhi(state, general, 'damage'))

// 闪/杀响应在 ./dodge-response；结算依赖在这里注入，保持 index → dodge-response 单向
initDodgeResponse({
    applyDongxuDodge,
    applyLingshuResponse,
    applyXuanzhuResponse, applyZhendanRespond, blockedByQianxi, calcKillDamage, discardRandomHandCardOf,
    handleDodgeSucceededAfterRemoval, markPlayedBasic, maybeZhongyong, noteSlashTargetResolved,
    slashDamageOpts, startXiaofanResponse, triggerChongzhen,
})

// autoExecute 型 pending 的处理表在 ./auto-execute；结算依赖在这里注入
// 设伏放弃时要重放被扣住的用牌，重放入口在本文件，注入给 shefu.ts（依赖方向守卫不允许反向 import）
// 设伏的扣置链走完后要接回回合推进 / 准备阶段，入口都在本文件与 turn-manager，注入进去
initShefu({ handleUseCardImpl, advanceTurnGuarded, continueFromPrepPhase })
initLvboshe({ useVirtualSlash, advanceTurnGuarded })
initWangjiJie({ useVirtualSlash, handleTrickCard, advanceTurnGuarded })
initHuatuoSp({ useVirtualSlash })

initAutoExecute({
    advanceTurnGuarded, drawTwoCount, expirePingjian, handleTrickCard, juetaoStep, lanjiangDrawStep,
    maybeXianyingEnd, resolveMoukuiJingAfter, resolveXiantuCost, resumeAfterBizheng, resumeSheyanExtra,
    resumeXuanqiuExtra, useVirtualDuel, xiaofanAfter, zuojunCleanupUse, zuojunUseNextStep,
    binglinResume,
    // const 声明在文件后段，这里用惰性转发，避免模块顶层求值时命中 TDZ
    respondSunshaoBizhengTarget: (state, general, pending, data) =>
        respondSunshaoBizhengTarget(state, general, pending, data),
})

// 用牌入口在 ./card-use；下游分发在这里注入
initCardUse({
    cannotUseHandCards, consumeTuishiBuff, dispatchCardUse, expShefuNegateAvailable,
    // 狭策（SP陈宫）：武圣 / 龙怒 / 朱雀羽扇等转化牌分支直接调这个入口，不经 dispatchCardUse，
    // 额外结算在这里补齐
    handleBasicCard: (state: GameState, general: GeneralInstance, card: Card, cardIdx: number, targets: GeneralInstance[]) => {
        const outcome = handleBasicCard(state, general, card, cardIdx, targets)
        if (!(outcome && 'error' in outcome)) maybeXiaceExtraResolve(state, general, card, targets)
        return outcome
    },
    handleTrickCard, handleUseSkillImpl, handleWushengAttack, isCardUsableAsAttack, maybeJuewei,
    maybeXuanqiu, maybeYidianDefer, maybePangtongLianhuanDefer, triggerJianying,
    maybeKuangaoDefer,
})

/** 双方各选一项的秘密选择：第二个人提交前不得看到第一个人的结果 */
const mouyiChoices = new WeakMap<GameState, { self?: string; other?: string }>()

/** machao_mou_tieqi_mouyi 的选项结算（谋马超铁骑的谋弈） */
const machaoMouyiOption: SkillOptionHandler = (state, general, pending, action) => {
    const ctx = pendingCtx(pending)
    const attackerIdx = (ctx.mouyiAttackerIndex as number) ?? -1
    const victimIdx = (ctx.mouyiVictimIndex as number) ?? -1
    const attacker = state.generals[attackerIdx]
    const victim = state.generals[victimIdx]
    const pick = action === 'mouyi_gain' ? 'gain' : 'draw'
    state.pendingResponseQueue.shift()
    const store = mouyiChoices.get(state) ?? {}
    const labelOf = (value: string): string => (value === 'gain' ? '直取敌营' : '扰阵疲敌')
    if (ctx.mouyiSide !== 'other') {
        store.self = pick
        mouyiChoices.set(state, store)
        addLog(state, `【谋弈】【${getGeneralName(attacker)}】已选择`)
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: victimIdx,
            context: {
                skillId: 'machao_mou_tieqi_mouyi',
                skillName: '谋弈',
                description: '与对方各选一项，所选相同则无事发生',
                options: MOUYI_OPTIONS,
                mouyiSide: 'other',
                mouyiAttackerIndex: attackerIdx,
                mouyiVictimIndex: victimIdx,
                attackCardId: ctx.attackCardId,
            },
        })
        return
    }
    store.other = pick
    mouyiChoices.delete(state)
    if (!attacker?.alive || !victim?.alive) return
    addLog(state, `【谋弈】【${getGeneralName(attacker)}】选${labelOf(store.self ?? '')}，【${getGeneralName(victim)}】选${labelOf(pick)}`)
    if (store.self === pick) {
        addLog(state, '【谋弈】双方所选相同，谋弈失败')
    } else if (store.self === 'gain') {
        if (hasCardInArea(victim)) {
            addLog(state, `【谋弈】【${getGeneralName(attacker)}】执行【直取敌营】`)
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_FANKUI_PICK,
                targetGeneralIndex: attackerIdx,
                context: {
                    sourceGeneralIndex: victimIdx,
                    skillName: '谋弈',
                    mouyiGain: true,
                    mouyiAttackerIndex: attackerIdx,
                    mouyiVictimIndex: victimIdx,
                    attackCardId: ctx.attackCardId,
                },
            })
            return
        }
        addLog(state, `【谋弈】【${getGeneralName(victim)}】没有牌可拿`)
    } else {
        const drawn = drawCards(state, 2)
        attacker.hand.push(...drawn)
        addLog(state, `【谋弈】【${getGeneralName(attacker)}】执行【扰阵疲敌】，摸${drawn.length}张牌`)
    }
    applyMouyiSlashDamage(state, attackerIdx, victimIdx, ctx.attackCardId as string | undefined)
}
registerSkillOption('machao_mou_tieqi_mouyi', machaoMouyiOption)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'pangtong_fuhuo_convert', respondPangtongFuhuoConvert)

/** 突袭：可获取的手牌数上限（放弃全部摸牌者为 2，界张辽为摸牌阶段的摸牌数） */
function tuxiPickCap(general: GeneralInstance, skipAllDraw: boolean): number {
    if (skipAllDraw) return 2
    const yingzi = hasSkill(general, 'zhouyu_yingzi') || hasSkill(general, 'zhouyu_jie_yingzi')
    return yingzi ? 3 : 2
}

/** 进谏（骆统）：确认/放弃后带标记继续原伤害结算，避免静态修正重跑 */
function resumeLuotongJinjian(
    state: GameState,
    ctx: any,
    side: 'atk' | 'def',
    activate: boolean,
): void {
    const ljAttacker = state.generals[(ctx.luotongAttackerIndex as number) ?? -1]
    const ljTarget = state.generals[(ctx.luotongTargetIndex as number) ?? -1]
    if (!ljTarget?.alive) return
    const ljAmount = Math.max(1, Number(ctx.luotongAmount ?? 1))
    const ljOpts = { ...((ctx.luotongOpts as Record<string, unknown> | undefined) ?? {}) }
    const ljApplied = new Set((ljOpts.staticApplied as string[] | undefined) ?? [])
    ljApplied.add(side === 'atk' ? 'jinjian_atk' : 'jinjian_def')
    if (activate && side === 'atk' && ljAttacker?.alive) {
        ljAttacker.jinjianPenalty = 'atk'
        ljAttacker.jinjianTurn = state.turnSerial ?? 0
        addLog(state, `【${getGeneralName(ljAttacker)}】【进谏】此伤害+1，本回合下次造成伤害时-1`)
        dealDamage(state, ljAttacker, ljTarget, ljAmount + 1, ctx.luotongCardId as string | undefined,
            { ...ljOpts, staticApplied: [...ljApplied] })
        return
    }
    if (activate && side === 'def') {
        ljTarget.jinjianPenalty = 'def'
        ljTarget.jinjianTurn = state.turnSerial ?? 0
        addLog(state, `【${getGeneralName(ljTarget)}】【进谏】此伤害-1，本回合下次受到伤害时+1`)
        dealDamage(state, ljAttacker?.alive ? ljAttacker : null, ljTarget, Math.max(1, ljAmount - 1),
            ctx.luotongCardId as string | undefined, { ...ljOpts, staticApplied: [...ljApplied] })
        return
    }
    dealDamage(state, ljAttacker?.alive ? ljAttacker : null, ljTarget, ljAmount,
        ctx.luotongCardId as string | undefined, { ...ljOpts, staticApplied: [...ljApplied] })
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'luotong_jinjian_atk', ((state, _general, pending, data) => {
    const ljCtx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    resumeLuotongJinjian(state, ljCtx, 'atk', String(data.action ?? '') !== 'decline')
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'luotong_jinjian_def', ((state, _general, pending, data) => {
    const ljCtx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    resumeLuotongJinjian(state, ljCtx, 'def', String(data.action ?? '') !== 'decline')
}) as ResponseHandler)

/** 众信②：张角获得对方手里所有“众信记录牌名”的牌 */
function applyZhongxinGainRecorded(state: GameState, recipient: GeneralInstance, owner: GeneralInstance): Card[] {
    const names = new Set(owner.zhongxinNames ?? [])
    const picked = recipient.hand.filter(c => names.has(c.name))
    if (picked.length === 0) return []
    recipient.hand = recipient.hand.filter(c => !picked.includes(c))
    owner.hand.push(...picked)
    return picked
}

/** 众信·强攻之后：须选择除强攻外的一项将其删除 */
function pushZhongxinDelete(state: GameState, owner: GeneralInstance): void {
    const deletable = zhongxinAvailableOf(owner).filter(o => o !== 4)
    if (deletable.length === 0) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'zhangjiao_zhi_zhongxin_remove', skillName: '众信',
            description: '须选择除强攻外的一项将其删除',
            options: deletable.map(o => ({ action: String(o), label: `删除${zhongxinOptionLabel(o)}` })),
        },
    })
}

registerSkillOption('zhangjiao_zhi_zhongxin', (state, recipient, pending, action) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const owner = state.generals[(ctx.zhongxinOwnerIndex as number) ?? -1]
    const usedName = String(ctx.zhongxinCardName ?? '')
    const opt = Number(action)
    if (!owner?.alive || !recipient.alive || ![1, 2, 3, 4].includes(opt)) return
    // “本回合未选择过的一项”记在张角身上，同一回合内不能重复挑
    owner.zhongxinChosenTurn = [...new Set([...(owner.zhongxinChosenTurn ?? []), opt])]
    const ownerName = getGeneralName(owner)
    const name = getGeneralName(recipient)

    if (opt === 2) {
        const gained = applyZhongxinGainRecorded(state, recipient, owner)
        addLog(state, `【${name}】【众信】选择②，【${ownerName}】`
            + (gained.length > 0 ? `获得${gained.map(c => cardFullName(c)).join('、')}` : '没有可获得的记录牌名手牌'))
        return
    }
    if (opt === 3) {
        recipient.zhongxinDamageTurn = state.turnSerial
        addLog(state, `【${name}】【众信】选择③，本回合受到的伤害+1`)
        return
    }
    if (opt === 1) {
        const pool = recipient.hand.filter(c => c.name !== usedName)
        if (pool.length === 0) {
            addLog(state, `【${name}】【众信】选择①，但没有牌名不同的手牌`)
            return
        }
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: indexOfGeneral(state, recipient),
            context: {
                skillId: 'zhangjiao_zhi_zhongxin_pick', skillName: '众信',
                description: `选择一张牌名不同的手牌交给【${ownerName}】`,
                count: 1, mode: 'discard',
                candidateCardIds: pool.map(c => c.id),
                zhongxinOwnerIndex: indexOfGeneral(state, owner),
            },
        })
        return
    }
    // ④强攻：记录一个基本牌名
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, recipient),
        context: {
            skillId: 'zhangjiao_zhi_zhongxin_name', skillName: '众信',
            description: '强攻：记录一个基本牌名',
            options: [
                { action: BasicCardName.ATTACK, label: '杀' },
                { action: BasicCardName.DODGE, label: '闪' },
                { action: BasicCardName.PEACH, label: '桃' },
                { action: BasicCardName.WINE, label: '酒' },
            ],
            zhongxinOwnerIndex: indexOfGeneral(state, owner),
            zhongxinCardName: usedName,
        },
    })
})

registerSkillOption('zhangjiao_zhi_zhongxin_name', (state, recipient, pending, action) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const owner = state.generals[(ctx.zhongxinOwnerIndex as number) ?? -1]
    if (!owner?.alive || !recipient.alive) return
    owner.zhongxinNames = [...new Set([...(owner.zhongxinNames ?? []), String(action)])]
    addLog(state, `【${getGeneralName(recipient)}】【众信】强攻：记录基本牌名【${cardDisplayName({ name: action })}】`)
    // 强攻之后依次执行其余选项：②③直接结算，①需要对方挑牌
    owner.zhongxinChosenTurn = [...new Set([...(owner.zhongxinChosenTurn ?? []), 2, 3])]
    const gained = applyZhongxinGainRecorded(state, recipient, owner)
    if (gained.length > 0) {
        addLog(state, `【${getGeneralName(owner)}】因【众信】强攻顺带获得${gained.map(c => cardFullName(c)).join('、')}`)
    }
    recipient.zhongxinDamageTurn = state.turnSerial
    addLog(state, `【${getGeneralName(recipient)}】【众信】强攻顺带：本回合受到的伤害+1`)
    const usedName = String(ctx.zhongxinCardName ?? '')
    const pool = recipient.hand.filter(c => c.name !== usedName)
    const ownerIdx = indexOfGeneral(state, owner)
    if (pool.length > 0) {
        owner.zhongxinChosenTurn = [...new Set([...(owner.zhongxinChosenTurn ?? []), 1])]
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: indexOfGeneral(state, recipient),
            context: {
                skillId: 'zhangjiao_zhi_zhongxin_pick', skillName: '众信',
                description: `选择一张牌名不同的手牌交给【${getGeneralName(owner)}】`,
                count: 1, mode: 'discard',
                candidateCardIds: pool.map(c => c.id),
                zhongxinOwnerIndex: ownerIdx,
                zhongxinDeleteAfter: true,
            },
        })
        return
    }
    pushZhongxinDelete(state, owner)
})

registerSkillOption('zhangjiao_zhi_zhongxin_remove', (state, owner, pending, action) => {
    state.pendingResponseQueue.shift()
    const opt = Number(action)
    const avail = zhongxinAvailableOf(owner)
    const at = avail.indexOf(opt)
    if (at < 0) return
    avail.splice(at, 1)
    addLog(state, `【${getGeneralName(owner)}】【众信】删除选项${zhongxinOptionLabel(opt)}`)
})

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhangjiao_zhi_zhongxin_pick', (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const ids = (data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : [])
    const picked = ids.length > 0 ? general.hand.find(c => c.id === ids[0]) : undefined
    const owner = state.generals[(ctx.zhongxinOwnerIndex as number) ?? -1]
    if (!picked) return { error: '请选择一张手牌' }
    if (!owner?.alive) {
        state.pendingResponseQueue.shift()
        return
    }
    state.pendingResponseQueue.shift()
    general.hand = general.hand.filter(c => c !== picked)
    owner.hand.push(picked)
    addLog(state, `【${getGeneralName(general)}】【众信】将${cardFullName(picked)}交给【${getGeneralName(owner)}】`)
    if (ctx.zhongxinDeleteAfter) pushZhongxinDelete(state, owner)
})

// ── 天启（志张角） ─────────────────────────────────────────

registerSkillHandler('zhangjiao_zhi_tianqi', (state, general) => {
    if (!general.alive || !hasSkill(general, 'zhangjiao_zhi_tianqi')) return { error: '未拥有【天启】' }
    // 出牌阶段限一次
    if ((general.skillsUsedThisTurn ?? []).includes('zhangjiao_zhi_tianqi')) {
        return { error: '【天启】本回合已发动过' }
    }
    general.skillsUsedThisTurn = [...(general.skillsUsedThisTurn ?? []), 'zhangjiao_zhi_tianqi']
    const cands = state.generals.map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive && g.hand.length > 0)
        .map(({ idx }) => idx)
    if (cands.length === 0) return { error: '没有可以放置手牌的角色' }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'zhangjiao_zhi_tianqi', skillName: '天启',
            description: '选择一名角色：将其手牌中本回合被使用过牌名的牌置于其武将牌上，直到其下一次受到伤害',
            candidateIndices: cands,
        },
    })
})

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

/** 求援的额外目标：在首目标结算完成后单独结算一次 */
function resumeXuanqiuExtra(state: GameState, ctx: PendingContext): void {
    const caster = state.generals[(ctx.xuanqiuCasterIndex as number)]
    const target = state.generals[(ctx.xuanqiuExtraTarget as number)]
    if (!caster?.alive || !target?.alive) return
    const card = state.discard.find(c => c.id === ctx.xuanqiuCardId)
        ?? caster.hand.find(c => c.id === ctx.xuanqiuCardId)
    if (!card) return
    const outcome = handleTrickCard(state, caster, card, -1, [target], {
        __sheyanResume: true,
        __sheyanSecond: true,
        __sheyanAdded: true,
    })
    if (outcome && 'error' in outcome) addLog(state, `【求援】${outcome.error}`)
}

const sunluyuMumuMatched: ResponseHandler = (state, general, pending, data) => {
    const action = data.action as string | undefined
    const ctx = pendingCtx(pending)
    const cardIds = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    state.pendingResponseQueue.shift()
    if (action === 'decline') return
    const ownerIdx = ctx.areaOwnerIndex as number
    const owner = state.generals[ownerIdx]
    if (!owner || cardIds.length === 0) return
    const taken = expTakeAreaCard(state, owner, cardIds[0])
    if (!taken) return
    addLog(state, `【${getGeneralName(general)}】【穆穆】弃置【${getGeneralName(owner)}】的${cardFullName(taken)}`)
    return
}

registerSkillResponseMatched(ResponseType.SKILL_PICK_CARD, 'sunluyu_mumu',
    (pending) => { const ctx = pendingCtx(pending); return ctx.mumuMode === 'discard' },
    sunluyuMumuMatched)


/** 选目标类响应：按「响应类型|skillId」注册 */
const chenlinBifaMatched: ResponseHandler = (state, general, pending, data) => {
    const action = data.action as string | undefined
    const selfIdx = indexOfGeneral(state, general)
    const chosenIdx = data.targetIndex as number | undefined
    const targetIdx = chosenIdx ?? (pending.context?.targetIndex as number | undefined)
    const chosen = typeof targetIdx === 'number' ? state.generals[targetIdx] : undefined
    state.pendingResponseQueue.shift()
    if (action === 'decline' || !chosen) return
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'chenlin_bifa', skillName: '笔伐',
            description: `选择一张手牌扣置于【${getGeneralName(chosen)}】的武将牌上`,
            count: 1, mode: 'bifa', bifaTargetIndex: targetIdx as number,
        },
    })
    return
}

registerSkillResponseMatched(ResponseType.SKILL_CHOOSE_TARGET, 'chenlin_bifa',
    (pending) => { const ctx = pendingCtx(pending); return ctx.bifaStage === 'target' },
    chenlinBifaMatched)

/** 设伏②：其他角色于你的回合外使用牌时，可令此牌无效（两版共用，差异见 shefu.ts） */
function expShefuNegateAvailable(
    state: GameState,
    user: GeneralInstance,
    card: Card,
    useData: IntentUseCard,
): boolean {
    return shefuNegateOnUse(state, user, card, useData)
}

// 设伏之后续接乱武 / 借刀：放弃则按原流程执行，无效则只推进收尾
registerAutoExecute('shefu_resume', (state, _general, _pending, ctx) => {
    const resume = ctx.shefuResume as ShefuResume | undefined
    if (!resume) return
    const negated = !!ctx.shefuNegated
    if (resume.kind === 'luanwu_slash') {
        if (negated) {
            state.pendingLuanwu = {
                luanwuUserIndex: resume.luanwuUserIndex,
                remainingIndices: resume.remainingIndices,
            }
            return
        }
        resolveLuanwuSlashUse(state, resume.userIndex, resume.cardId,
            resume.luanwuUserIndex, resume.remainingIndices, resume.nearestIndices)
    } else if (resume.kind === 'borrow_slash') {
        if (negated) return
        resolveBorrowSwordSlashUse(state, resume.userIndex, resume.cardId,
            resume.bladeUserIndex, resume.killTargetIndex)
    }
})

/** 出牌阶段结束时的询问结算完毕：继续进入弃牌阶段（屯储等技能用） */
export function continuePlayPhaseEnd(state: GameState, general: GeneralInstance): void {
    if (!general.alive || state.pendingResponseQueue.length > 0) return
    enterDiscardPhaseOrSkip(state, general)
}

/** 移除某张【杀】对某目标的响应询问（用于“此杀无效”类效果） */
function dropSlashDodgePrompts(state: GameState, cardId: string, targetIdx: number): boolean {
    const before = state.pendingResponseQueue.length
    state.pendingResponseQueue = state.pendingResponseQueue.filter(p => !(
        p.type === ResponseType.DODGE && p.targetGeneralIndex === targetIdx
        && pendingCtx(p).attackCard?.id === cardId))
    return state.pendingResponseQueue.length !== before
}

/** 建局询问（述志 / 巧计 / 闪张辽势力）与盈门访客：实现在 ./setup，此处聚合导出供检查脚本与既有调用方使用 */
export { refillYingmenVisitors, triggerKingdomChoose, triggerQiaojiChoose, triggerShuzhiChoose } from './setup'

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
function takeShandaoCard(state: GameState, owner: GeneralInstance, cardId?: string): Card | undefined {
    owner.lostCardTurn = state.turnSerial
    if (cardId) {
        for (const slot of Object.values(EquipSlot)) {
            if (owner.equip[slot]?.id !== cardId) continue
            const card = owner.equip[slot]!
            clearEquipSlot(state, owner, slot)
            triggerXiaoji(state, owner)
            checkTuntian(state, owner)
            return card
        }
    }
    if (owner.hand.length === 0) return undefined
    const idx = cardId ? owner.hand.findIndex(c => c.id === cardId) : randomInt(owner.hand.length)
    if (idx < 0) return undefined
    const [card] = owner.hand.splice(idx, 1)
    checkTuntian(state, owner)
    triggerLianying(state, owner)
    return card
}

/** 峻攻：支付代价后选择【杀】的目标（无距离/次数限制，仍受空城、智迟限制） */
function pushJungongTarget(state: GameState, general: GeneralInstance): void {
    const selfIdx = indexOfGeneral(state, general)
    const candidates = virtualSlashTargetIndices(state, general)
    if (candidates.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【峻攻】没有可以指定为目标的角色`)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'gaolan_jungong_target',
            skillName: '峻攻',
            description: '选择视为使用【杀】的目标（无距离与次数限制）',
            candidateIndices: candidates,
        },
    })
}

/** 先著造成伤害后可使用的弃置牌：能自动选目标的使用方式，其余返回原因 */
function xianzhuReuseTargets(card: Card, targetIdx: number | undefined): number[] | { error: string } {
    if (card.category === CardCategory.EQUIPMENT) return []
    if (card.name === BasicCardName.DODGE || card.name === TrickCardName.NEGATE) {
        return { error: '该牌不能主动使用' }
    }
    if (card.name === BasicCardName.PEACH || card.name === BasicCardName.WINE) return []
    if (card.category !== CardCategory.TRICK) return []
    const staged = [
        TrickCardName.PEACH_GARDEN, TrickCardName.HARVEST, TrickCardName.BARBARIANS,
        TrickCardName.ARROWS, TrickCardName.DRAW_TWO, TrickCardName.LIGHTNING,
    ]
    if (staged.includes(card.name as TrickCardName)) return []
    if (card.name === TrickCardName.BORROW_SWORD) return { error: '【借刀杀人】需要手动指定目标' }
    if (targetIdx === undefined) return { error: '没有可指定的目标' }
    return [targetIdx]
}

/** 本阶段结束：收回博览授予的技能 */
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

// ─────────────────────────────────────────────────────────────
// 界曹植：落英 / 酒诗 / 成章
// ─────────────────────────────────────────────────────────────

/** 抽出改判替换牌身上由弃牌逻辑提前排队的落英询问 */
function dropLuoyingAskFor(state: GameState, cardId: string): void {
    for (let i = state.pendingResponseQueue.length - 1; i >= 0; i--) {
        const p = state.pendingResponseQueue[i]
        const ctx = pendingCtx(p)
        if (ctx.skillId !== 'caozhi_jie_luoying') continue
        const ids = ctx.luoyingCardIds ?? []
        if (!ids.includes(cardId)) continue
        const rest = ids.filter((id) => id !== cardId)
        if (rest.length === 0) state.pendingResponseQueue.splice(i, 1)
        else ctx.luoyingCardIds = rest
    }
}

function startGezhi(state: GameState, owner: GeneralInstance, source: GeneralInstance): void {
    owner.gezhiTurn = state.turnSerial
    const ownCards = handAndEquipOf(owner)
    if (ownCards.length === 0) return
    if (ownCards.length === 1) {
        const removed = removeCardFromHandOrEquip(state, owner, ownCards[0].id)
        if ('error' in removed) return
        finishGezhiDiscard(state, owner, source, removed)
        return
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: state.generals.indexOf(owner),
        context: {
            skillId: 'chenqun_zu_gezhi_self',
            skillName: '革制',
            description: '弃置你的一张牌（革制）',
            count: 1,
            mode: 'discard',
            candidateCardIds: ownCards.map(c => c.id),
            gezhiSourceIndex: state.generals.indexOf(source),
        },
    })
}

// ── 动虚（族陈泰）──
// 改为响应时机触发，结算见文件末尾的 applyDongxuForm / applyDongxuDodge。

// ── 主动技与响应分派 ──

/** 族陈群 / 族陈泰技能响应：技能响应处理器，键为 `响应类型|skillId` */
function isRedCardSuit(card: Card): boolean {
    return card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
}

/** 修备：拼点没赢时从牌堆获得同色基本牌与装备牌各一张 */
export function applyXiubeiGain(state: GameState, owner: GeneralInstance, ownCard: Card | undefined): void {
    if (!owner.alive || !ownCard || !hasSkill(owner, 'lukang_zu_xiubei')) return
    const red = isRedCardSuit(ownCard)
    const basic = state.deck.find(c => c.category === CardCategory.BASIC && isRedCardSuit(c) === red)
    const equip = state.deck.find(c => c.category === CardCategory.EQUIPMENT && isRedCardSuit(c) === red)
    if (basic) {
        state.deck.splice(state.deck.indexOf(basic), 1)
        owner.hand.push(basic)
    }
    if (equip) {
        state.deck.splice(state.deck.indexOf(equip), 1)
        owner.hand.push(equip)
    }
    if (basic || equip) {
        addLog(state, `【${getGeneralName(owner)}】【修备】没赢，获得${[basic, equip].filter(Boolean).map(c => cardFullName(c!)).join('、')}`)
    }
}

/** 诫厉：选定角色后观看其牌名字数最大的手牌，并与牌堆顶交换等量张 */
function applyJieli(state: GameState, owner: GeneralInstance, targetIdx: number, y: number): void {
    const target = state.generals[targetIdx]
    if (!target?.alive || target.hand.length === 0) return
    const maxLen = Math.max(...target.hand.map(c => cardNameLength(c)))
    if (maxLen <= 0) return
    const viewed = target.hand.filter(c => cardNameLength(c) === maxLen)
    addLog(state, `【${getGeneralName(owner)}】【诫厉】观看【${getGeneralName(target)}】的${viewed.length}张牌名字数最大的手牌（${maxLen}字）`)
    const n = Math.min(viewed.length, Math.max(0, y), state.deck.length)
    if (n <= 0) {
        addLog(state, '【诫厉】没有可交换的牌')
        return
    }
    // 简化：交换的张数取上限（至多 Y 张、牌堆顶数量与实际最多者），由引擎自动挑牌
    const give = [...viewed].sort((a, b) => cardKeepValue(a) - cardKeepValue(b)).slice(0, n)
    const taken = state.deck.splice(0, n)
    for (const card of give) {
        const idx = target.hand.indexOf(card)
        if (idx >= 0) target.hand.splice(idx, 1)
    }
    state.deck.unshift(...give)
    target.hand.push(...taken)
    addLog(state, `【${getGeneralName(owner)}】【诫厉】将${give.map(c => cardFullName(c)).join('、')}置于牌堆顶，交换来${taken.map(c => cardFullName(c)).join('、')}`)
}

/** 承启：只能对自己使用的牌名 */
const CHENGQI_SELF_NAMES: string[] = [BasicCardName.PEACH, BasicCardName.WINE, TrickCardName.DRAW_TWO]

/** 承启：单目标牌名的合法目标 */
function chengqiTargetsOf(state: GameState, owner: GeneralInstance, name: string): number[] {
    // 铁索连环可以指定自己
    if (name === TrickCardName.IRON_CHAIN) {
        return state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive)
            .map(({ i }) => i)
    }
    // 借刀杀人：第一阶段选「持有武器的角色」，第二阶段再选被要求出杀的角色
    if (name === TrickCardName.BORROW_SWORD) return borrowHolderCandidates(state, owner, false)
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => {
            if (!g.alive || i === indexOfGeneral(state, owner)) return false
            if (isChengqiSlash(name)) return getAttackRange(owner, g, state.generals).inRange
            if (name === TrickCardName.DISMANTLE || name === TrickCardName.STEAL) {
                return g.hand.length > 0 || Object.values(g.equip).some(Boolean)
                    || (name === TrickCardName.DISMANTLE && g.judgeZone.length > 0)
            }
            return true
        })
        .map(({ i }) => i)
}

// ── 族钟氏：待响应分派 ─────────────────────────────────────────

/** 族钟会 / 族钟毓 / 族钟繇技能响应：技能响应处理器，键为 `响应类型|skillId` */
// ═════════════════════════════════════════════════════════════
// 族王浑 / 族王沦 / 族王广
// ═════════════════════════════════════════════════════════════

/** 抚循（族王浑）：选择获得/交给一张手牌，然后判定是否可转化基本牌 */
function startFuxun(state: GameState, general: GeneralInstance): { error: string } | void {
    if (!hasSkill(general, 'wanghun_zu_fuxun')) return { error: '你没有此技能' }
    if (general.skillsUsedThisTurn.includes('wanghun_zu_fuxun')) return { error: '本阶段【抚循】已发动过' }
    const others = state.generals.filter(g => g.alive && g !== general)
    if (others.length === 0) return { error: '没有其他角色' }
    const canGain = others.some(g => g.hand.length > 0)
    const canGive = general.hand.length > 0
    if (!canGain && !canGive) return { error: '没有可交出的手牌' }
    general.skillsUsedThisTurn.push('wanghun_zu_fuxun')
    const options: Array<{ action: string; label: string }> = []
    if (canGain) options.push({ action: 'fuxun_gain', label: '获得一名其他角色的一张手牌' })
    if (canGive) options.push({ action: 'fuxun_give', label: '交给一名其他角色一张手牌' })
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: { skillId: 'wanghun_zu_fuxun', skillName: '抚循', description: '选择一项', options },
    })
    addLog(state, `【${getGeneralName(general)}】发动【抚循】`)
}

/** 抚循：手牌数与目标相同，且双方手牌本阶段只因此法变化过（用阶段开始快照近似） */
function fuxunOnlyChangedByThis(owner: GeneralInstance, target: GeneralInstance, mode: 'gain' | 'give'): boolean {
    if (target.hand.length !== owner.hand.length) return false
    const ownerDelta = owner.hand.length - (owner.phaseStartHandCount ?? owner.hand.length)
    const targetDelta = target.hand.length - (target.phaseStartHandCount ?? target.hand.length)
    const expected = mode === 'gain' ? 1 : -1
    return ownerDelta === expected && targetDelta === -expected
}

/** 抚循：满足条件后询问是否将一张牌当基本牌使用 */
function offerFuxunConvert(state: GameState, owner: GeneralInstance, target: GeneralInstance, mode: 'gain' | 'give'): void {
    if (owner.hand.length === 0) return
    if (!fuxunOnlyChangedByThis(owner, target, mode)) return
    const options: Array<{ action: string; label: string }> = [
        { action: 'slash', label: '将一张牌当【杀】使用' },
    ]
    if (owner.hp < owner.maxHp) options.push({ action: 'peach', label: '将一张牌当【桃】使用' })
    options.push({ action: 'wine', label: '将一张牌当【酒】使用' })
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, owner),
        context: {
            skillId: 'wanghun_zu_fuxun_convert',
            skillName: '抚循',
            description: '双方手牌数相同，可将一张牌当基本牌使用',
            options,
        },
    })
    addLog(state, `【${getGeneralName(owner)}】【抚循】满足条件，可将一张牌当基本牌使用`)
}

/** 求心（族王沦）：令一名其他角色选择下一张牌的类型 */
function startQiuxin(state: GameState, general: GeneralInstance): { error: string } | void {
    if (!hasSkill(general, 'wanglun_zu_qiuxin')) return { error: '你没有此技能' }
    if (general.skillsUsedThisTurn.includes('wanglun_zu_qiuxin')) return { error: '本阶段【求心】已发动过' }
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general)
        .map(({ i }) => i)
    if (candidates.length === 0) return { error: '没有其他角色' }
    general.skillsUsedThisTurn.push('wanglun_zu_qiuxin')
    askChooseTarget(state, general, 'wanglun_zu_qiuxin_target', '求心',
        '选择一名其他角色，由其选择你下一张使用的牌类型', candidates)
    addLog(state, `【${getGeneralName(general)}】发动【求心】`)
}

/** 离论（族王广）：重铸两张同名牌，然后可以使用其中一张 */
function startLilun(state: GameState, general: GeneralInstance): { error: string } | void {
    if (!hasSkill(general, 'wangguang_zu_lilun')) return { error: '你没有此技能' }
    // 出牌阶段限一次：用阶段键判断，额外出牌阶段可以再发动
    const lilunKey = currentPhaseKey(state)
    if (general.lilunPhaseKey === lilunKey) return { error: '本阶段【离论】已发动过' }
    if (general.hand.length < 2) return { error: '至少需要两张手牌' }
    if (general.lilunTurn !== state.turnSerial) {
        general.lilunTurn = state.turnSerial
        general.lilunNames = []
    }
    const used = new Set(general.lilunNames ?? [])
    const byName = new Map<string, Card[]>()
    for (const card of general.hand) {
        const key = String(card.name)
        if (used.has(key)) continue
        const arr = byName.get(key) ?? []
        arr.push(card)
        byName.set(key, arr)
    }
    const candidates = [...byName.values()].filter(arr => arr.length >= 2).flat()
    if (candidates.length === 0) return { error: '没有两张牌名相同、且本回合未重铸过的牌' }
    general.lilunPhaseKey = lilunKey
    addLog(state, `【${getGeneralName(general)}】发动【离论】`)
    askPickCard(state, general, 'wangguang_zu_lilun_pick', '离论', '选择两张牌名相同的牌重铸', {
        count: 2,
        mode: 'recast',
        candidateCardIds: candidates.map(c => c.id),
    })
}

/** 族王浑 / 族王沦 / 族王广技能响应：技能响应处理器，键为 `响应类型|skillId` */
/** 烈誓（族荀采）：选择一项执行，然后令一名其他角色选择其余两项中的一项 */
function startLieshi(state: GameState, general: GeneralInstance): { error: string } | void {
    if (!hasSkill(general, 'xuncai_zu_lieshi')) return { error: '你没有此技能' }
    // 本阶段不限次。仍记一笔「已发动」，只给 AI 的每回合一次启发式用：AI 的发动条件是
    // 「手里缺闪或缺杀」，几乎长期成立，放开后在同一个出牌阶段里会反复发动
    // （自对弈 seed 8005 曾因此跑到 6 万步仍未结束）。
    general.skillsUsedThisTurn.push('xuncai_zu_lieshi')
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'xuncai_zu_lieshi',
            skillName: '烈誓',
            description: '选择一项执行，然后令一名其他角色选择其余两项中的一项',
            options: LIESHI_OPTIONS,
            lieshiOwnerIndex: indexOfGeneral(state, general),
        },
    })
    addLog(state, `【${getGeneralName(general)}】发动【烈誓】`)
}

// ─────────────────────────────────────────────────────────────
// 主动技注册表：新技能只需在这里注册，不必再往 switch 里加 case
// ─────────────────────────────────────────────────────────────

/** 包装：先确认角色仍拥有该技能（失去技能 / 义绝失效时统一拒绝） */
function guardSkill(
    skillId: string,
    impl: (state: GameState, general: GeneralInstance, data: IntentUseSkill) => { error: string } | void,
): SkillHandler {
    return (state, general, data) => {
        if (!hasSkill(general, skillId)) return { error: '你没有此技能' }
        return impl(state, general, data)
    }
}

registerSkillHandler('doudizhu_qiangyi', (state, general, data) =>
    runQiangyiSkill(state, general, getGeneralName(general), resolveTargets(state, data)))

registerSkillHandler('zhaoyun_shan_zhendan', (state, general, data) =>
    runZhendanSkill(state, general, data.cardIds ?? [], resolveTargets(state, data)))

registerSkillHandler('zhouyu_jie_fanjian', (state, general, data) =>
    runFanJianSkill(state, general, getGeneralName(general), data.cardIds ?? [], resolveTargets(state, data)))

registerSkillHandler('liuchen_zhanjue', (state, general, data) =>
    runZhanJueSkill(state, general, getGeneralName(general), resolveTargets(state, data)))

registerSkillHandler('zhugeke_duwu', (state, general, data) =>
    runDuwuSkill(state, general, getGeneralName(general), data.cardIds ?? [], resolveTargets(state, data)))

registerSkillHandler('liuyan_limu', runLiuyanLimu)

registerSkillHandler('chenlin_songci', runChenlinSongci)

registerSkillHandler('lusu_jing_tamo', runLushuJingTamo)

registerSkillHandler('lusu_jing_dingzhou', runLushuJingDingzhou)

registerSkillHandler('sunchen_shi_nigu', runSunchenShiNigu)

registerSkillHandler('peixiu_juezhi', runPeixiuJuezhi)

registerSkillHandler('baoxin_taotao', runBaoxinTaotao)

registerSkillHandler('liuxie_mizhao', runLiuxieMizhao)

registerSkillHandler('manchong_junxing', runManchongJunxing)

registerSkillHandler('mazhong_fuman', runMazhongFuman)

registerSkillHandler('zhanghua_jianhe', runZhanghuaJianhe)

registerSkillHandler('sunchen_zigu', runSunchenZigu)

registerSkillHandler('zhenghun_qiangzhi', runZhenghunQiangzhi)

registerSkillHandler('wuxian_zu_yirong', runWuxianZuYirong)

registerSkillHandler('qianzhao_weifu', runQianzhaoWeifu)

registerSkillHandler('tianchou_shandao', runTianchouShandao)

registerSkillHandler('gaolan_jungong', runGaolanJungong)

registerSkillHandler('cuiyan_zundi', runCuiyanZundi)

registerSkillHandler('lukai_xuanzhu', runLukaiXuanzhu)

registerSkillHandler('xizheng_wenkan', runXizhengWenkan)

// ── 陆凯 / 郤正：响应、阶段收尾与“指定目标后”的分派 ──
registerAutoExecute('lukai_xuanzhu_settle', (state, general) => settleXuanzhu(state, general))
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'lukai_xuanzhu_place', chooseXuanzhuPlace)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lukai_xuanzhu_name', chooseXuanzhuName)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'lukai_xuanzhu_slash_target', chooseXuanzhuSlashTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'lukai_xuanzhu_trick_target', chooseXuanzhuTrickTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'lukai_xuanzhu_holder', chooseXuanzhuHolder)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'lukai_xuanzhu_victim', chooseXuanzhuVictim)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'lukai_xuanzhu_discard', chooseXuanzhuDiscard)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xizheng_danyi', respondDanyi)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xizheng_wenkan_targets', chooseWenkanTargets)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xizheng_wenkan', respondWenkanChoice)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'xizheng_wenkan_discard', pickWenkanDiscard)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'ganning_shen_poxi_pick', resolveGanningShenPoxiPick)

registerSkillHandler('zhangliao_shan_zhengbing', runZhangliaoShanZhengbing)

registerSkillHandler('zhanghe_shan_xianzhu', runZhangheShanXianzhu)

registerSkillHandler('chengji_tousui', runChengjiTousui)

registerSkillHandler('yangyan_xuanbei', runYangyanXuanbei)

registerSkillHandler('yangyan_xianwan', runYangyanXianwan)

registerSkillHandler('zhouchu_yilie', runZhouchuYilie)
registerSkillHandler('yanghu_chongxin', runYanghuChongxin)
registerSkillHandler('tianfeng_shi_ganggeng', runTianfengGanggeng)
registerSkillHandler('duyu_sanchen', runDuyuSanchen)
registerSkillHandler('duyu_pozhou', runDuyuPozhou)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'tianfeng_shi_sijian_target', respondTianfengSijianTarget)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhongyan_bolan', confirmBolan)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhongyan_bolan_pick', pickBolanSkill)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhouchu_yilie_pick', confirmZhouchuYiliePick)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhouchu_shanduan_draw',
    (state, general, pending, data) => confirmShanduanChoice(state, general, pending, data, 'draw'))
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhouchu_shanduan_range',
    (state, general, pending, data) => confirmShanduanChoice(state, general, pending, data, 'action'))
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhouchu_shanduan_sha',
    (state, general, pending, data) => confirmShanduanChoice(state, general, pending, data, 'action'))
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhouchu_shanduan_limit',
    (state, general, pending, data) => confirmShanduanChoice(state, general, pending, data, 'discard'))

// 族系列：每个技能一个处理器，不再分组分派
registerSkillHandler('chenqun_zu_mingdian',
    guardSkill('chenqun_zu_mingdian', (state, general, data) => resolveMingdian(state, general, data.cardIds ?? [])))

registerSkillHandler('chentai_zu_fenjian', guardSkill('chentai_zu_fenjian', handleFenjian))

registerSkillHandler('luyusheng_zu_shixi', guardSkill('luyusheng_zu_shixi', useLuyushengShixi))

registerSkillHandler('lujing_zu_tanfeng', guardSkill('lujing_zu_tanfeng', useLujingTanfeng))

registerSkillHandler('lukang_zu_gucheng', guardSkill('lukang_zu_gucheng', useLukangGucheng))

registerSkillHandler('yangxiu_zu_jiewu', guardSkill('yangxiu_zu_jiewu', useYangxiuJiewu))

registerSkillHandler('wangling_zu_bolong', guardSkill('wangling_zu_bolong', useWanglingBolong))

registerSkillHandler('zhongyao_zu_chengqi', handleChengqi)

registerSkillHandler('wanghun_zu_fuxun', (state, general) => startFuxun(state, general))

registerSkillHandler('wanglun_zu_qiuxin', (state, general) => startQiuxin(state, general))

registerSkillHandler('wangguang_zu_lilun', (state, general) => startLilun(state, general))

registerSkillHandler('xuncai_zu_lieshi', (state, general) => startLieshi(state, general))

// ─────────────────────────────────────────────────────────────
// 技能响应注册表：按（响应类型 + skillId）查表
// ─────────────────────────────────────────────────────────────

/** 注册多张响应处理器表；同一个「类型|skillId」出现两次会在启动时直接报错 */
function registerResponseTables(tables: Array<Record<string, ResponseHandler>>): void {
    const seen = new Set<string>()
    for (const table of tables) {
        for (const [key, handler] of Object.entries(table)) {
            const [typeName, skillId] = key.split('|')
            const type = (ResponseType as unknown as Record<string, ResponseType>)[typeName]
            if (!type) throw new Error(`响应处理器表里的响应类型无效：${key}`)
            const owner = seen.has(key)
            if (owner) throw new Error(`响应处理器重复登记：${key}（已在另一张表里）`)
            seen.add(key)
            registerSkillResponse(type, skillId, handler)
        }
    }
}

/**
 * 响应处理器总表：按武将批次拆成多个字面量便于查找，注册时合并成一张。
 * 以前每加一个技能要在「批次的 id 集合」和「分派链」两处改，且两张表写同一个
 * `类型|skillId` 不会报错，只会默默登记两条、由先登记者生效。
 */
/** 乱斗版分类之外的武将响应：待归入对应流派 */
const UNCLASSIFIED_RESPONSES: Record<string, ResponseHandler> = {
    'SKILL_ACTIVATE_CONFIRM|huangyueying_jizhi': (state, general, pending, data) => {
        const action = data.action as string | undefined
        const ctx = pendingCtx(pending)
        // ①使用普通锦囊 / 打出无懈时的摸牌询问（可选技）
        if (ctx.jizhiPrompt || ctx.jizhiDrawAsk) {
            state.pendingResponseQueue.shift()
            if (action === 'confirm') {
                if (ctx.jizhiPrompt) resumeJizhiUse(state, ctx, false)
                else jizhiDrawOnce(state, general)
            } else {
                addLog(state, `【${getGeneralName(general)}】放弃发动【集智】`)
                // 放弃摸牌也要继续本次用牌——牌还压在手里等这个回答
                if (ctx.jizhiPrompt) resumeJizhiUse(state, ctx, true)
            }
            return
        }
        // ②（界黄月英）：弃置摸到的基本牌，本回合手牌上限+1
        state.pendingResponseQueue.shift()
        if (action !== 'confirm') return
        const jzCardId = ctx.jizhiCardId as string | undefined
        if (!jzCardId) return
        const jzCard = findCardInHandOrEquip(general, jzCardId)
        if (!jzCard) return
        if ('error' in removeCardFromHandOrEquip(state, general, jzCardId)) return
        general.handLimitDelta = (general.handLimitDelta ?? 0) + 1
        addLog(state, `【${getGeneralName(general)}】【集智】弃置${cardFullName(jzCard)}，本回合手牌上限+1`)
    },

    // 天命（刘协）：体力最高的另一名角色同样要进入选牌流程
}

const RESPONSE_TABLES: Array<Record<string, ResponseHandler>> = [
    ...ARCHETYPE_RESPONSE_TABLES,
    UNCLASSIFIED_RESPONSES,
]
registerResponseTables(RESPONSE_TABLES)

/** 供 responses/ 各流派响应表使用的内部结算函数；不属于对外接口 */
export { CHENGQI_AOE_NAMES, CHENGQI_NAMES, CHENGQI_SELF_NAMES, GOUDE_KINGDOM, GOUDE_SLASH, KINGDOM_NAMES, applyFieldMove, applyJieli, applyKaigongSwap, applyShize, askJibianIfNeeded, canHuiyunUse, chengqiTargetsOf, discardRandomHandCardOf, dispatchCardUse, finishGezhiDiscard, finishShandao, flipGeneral, gainRandomTrickCard, handleLingjuJieyuanConfirm, offerFuxunConvert, performChengqiUse, pindianStart, pushFieldMoveCardPick, pushFieldMoveDest, pushGezhiGive, pushJungongTarget, pushShandaoPick, putDelayedTrickAs, recastAllHand, resolveBaozu, resolveFenjianChoice, resolveHuanghan, resolveJianji, resolveLilunRecast, resolveMingdian, resolveTrickBorrowSword, resolveTrickDismantle, resolveXieshu, runQiuxinTrick, startGezhi, swapSeats, takeShandaoCard, useLilunCard, useShixiRecord, useVirtualSlash, weishuSelfDrawIds, xianzhuReuseTargets }


// 发动确认结算：从 handleSkillActivateConfirm 前置链迁移而来
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lusu_jie_haoshi_guard', confirmLusuJieHaoshiGuard)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'liyan_duliang_choice', confirmLiyanDuliangChoice)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'liyan_fuhan', confirmLiyanFuhan)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'liyan_fuhan_pick', confirmLiyanFuhanPick)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'liyan_fuhan_gain', confirmLiyanFuhanSkill)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'liyan_yongsi_discard', confirmLiyanYongsiDiscard)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lifeng_shuliang_draw', confirmLifengShuliangDraw)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'feiyi_hezhong_mode', confirmFeiyiHezhongMode)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'feiyi_hezhong', confirmFeiyiHezhong)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caomao_qianlong', confirmCaomaoQianlong)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xushu_jianyan_kind', confirmXushuJianyanKind)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xushu_jianyan_target', respondXushuJianyanTarget)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caomao_juetao', confirmCaomaoJuetao)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'pangtong_sp_guolun_swap', confirmPangtongSpGuolunSwap)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'pangtong_sp_songsang', confirmPangtongSpSongsang)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caiwenji_jie_duanchang', confirmCaiwenjiJieDuanchang)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvmeng_jie_botu', confirmLvmengJieBotu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lukang_zhuwei_buff', confirmLukangZhuweiBuff)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lukang_zhuwei', confirmLukangZhuwei)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lukang_keshou', confirmLukangKeshou)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvbu_jing_zhanshen', confirmLvbuJingZhanshen)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'caiwenji_jie_beige', confirmCaiwenjiJieBeige)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'dongcheng_chengzhao', confirmDongchengChengzhao)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'guanping_longyin', confirmGuanpingLongyin)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xushu_zhuhai', confirmXushuZhuhai)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhoutai_fenji', confirmZhoutaiFenji)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'luzhi_qingzhong', confirmLuzhiQingzhong)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'dengzhi_xiuhao', confirmDengzhiXiuhao)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'dengzhi_sujian', confirmDengzhiSujian)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'menghuo_sp_panqin', confirmMenghuoSpPanqin)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'menghuo_sp_manwang_item', confirmMenghuoSpManwangItem)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'yujin_mou_xiayuan', confirmYujinMouXiayuan)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'yujin_mou_jieyue', confirmYujinMouXiayuan)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhonghui_zu_yuzhi_reveal',
    (state, general, pending, data) => {
        state.pendingResponseQueue.shift()
        const picked = (data.cardIds as string[] | undefined)?.[0] ?? (data.cardId as string | undefined)
        resolveYuzhiReveal(state, general, picked)
    })
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'jiangqin_jianyi', confirmJiangqinJianyi)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'guojia_tiandu', confirmGuojiaTiandu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'guojia_jie_tiandu', confirmGuojiaTiandu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xizhicai_tiandu', confirmGuojiaTiandu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvbu_jie_liyu', confirmLvbuJieLiyu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'qiaozhou_xingbu', confirmQiaozhouXingbu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'liuyan_tushe', confirmLiuyanTushe)

// ── 李肃：利熏 / 馈珠 ──
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lisu_kuizhu', confirmLisuKuizhu)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'lisu_kuizhu', respondLisuKuizhuTarget)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'lisu_kuizhu_discard', pickLisuKuizhuDiscard)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'lisu_kuizhu_gain', pickLisuKuizhuGain)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lisu_kuizhu_option', confirmLisuKuizhuOption)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'lisu_kuizhu_damage', respondLisuKuizhuDamage)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'lisu_lixun_discard', pickLisuLixunDiscard)
registerAutoExecute('lisu_kuizhu_resume', (state, general) => enterDiscardPhaseOrSkip(state, general))
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'pangtong_lianhuan', respondPangtongLianhuan)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvfan_diaodu', confirmLvfanDiaodu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvfan_diaodu_use', confirmLvfanDiaoduUse)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvfan_diancai', confirmLvfanDiancai)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'sunshao_bizheng', confirmSunshaoBizheng)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wuyan_lanjiang', confirmWuyanLanjiang)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wuyan_lanjiang_ask', respondWuyanLanjiangAsk)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'lvfan_diaodu', respondLvfanDiaoduTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'sunshao_bizheng', respondSunshaoBizhengTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'sunshao_yidian', respondSunshaoYidian)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'wuyan_lanjiang_damage', respondWuyanLanjiangDamage)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'wuyan_lanjiang_draw', respondWuyanLanjiangDraw)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'kuailiang_jiandjiang_target',
    (state, general, _pending, data) => {
        state.pendingResponseQueue.shift()
        return resolveJiandjiangTarget(state, general, data.targetIndex as number | undefined)
    })
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'yangzhong_zu_juetu_target', respondJueTuTarget)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'yangzhong_zu_juetu_discard', pickJueTuDiscard)
registerAutoExecute('yangzhong_zu_juetu_resume', (state, general) => {
    enterDiscardPhaseOrSkip(state, general)
})
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'lvfan_diaodu', pickLvfanDiaodu)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'sunshao_bizheng_discard', pickSunshaoBizhengDiscard)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'xiaoqiao_jie_tianxiang', pickJieTianxiangCard)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xiaoqiao_jie_piaoling', respondPiaolingTarget)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'xiaoqiao_jie_piaoling', pickPiaolingDiscard)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'fazheng_jie_xuanhuo', respondJieXuanhuoTarget)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'fazheng_jie_xuanhuo', pickJieXuanhuoGive)

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'sunquan_shen_yuheng', pickSunquanShenYuheng)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'sunquan_shen_dianli', confirmSunquanShenDianli)

/** 营图第二步：陈珪从自己手牌 / 装备中选一张交给接收者 */
function continueYingtuGive(state: GameState, chen: GeneralInstance, recipientIdx: number): void {
    const recipient = state.generals[recipientIdx]
    if (!recipient?.alive) return
    const pool = [
        ...chen.hand.map(c => c.id),
        ...Object.values(chen.equip).filter((c): c is Card => !!c).map(c => c.id),
    ]
    if (pool.length === 0) return
    askPickCard(state, chen, 'chengui_yingtu_give', '营图',
        `交给【${getGeneralName(recipient)}】一张牌`,
        { count: 1, mode: 'give', candidateCardIds: pool, extra: { yingtuRecipientIndex: recipientIdx, allowEquip: true, exactCount: true } })
}

const giveYingtuCard: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const recipientIdx = ctx.yingtuRecipientIndex as number | undefined
    const recipient = recipientIdx === undefined ? undefined : state.generals[recipientIdx]
    state.pendingResponseQueue.shift()
    const action = data.action as string | undefined
    if (action === 'decline' || !recipient?.alive) return
    const id = (data.cardIds?.[0]) ?? (data.cardId as string | undefined)
    if (!id || id === 'decline') return
    const detached = detachCardFromHandOrEquip(state, general, id)
    if ('error' in detached) return
    recipient.hand.push(detached)
    addLog(state, `【${getGeneralName(general)}】【营图】将${cardFullName(detached)}交给【${getGeneralName(recipient)}】`)
    if (detached.category === CardCategory.EQUIPMENT) {
        const equipIdx = recipient.hand.indexOf(detached)
        if (equipIdx >= 0) {
            addLog(state, `【${getGeneralName(recipient)}】【营图】使用${cardFullName(detached)}`)
            handleEquipCard(state, recipient, detached, equipIdx)
        }
    }
}

function zuojunUseNextStep(state: GameState, general: GeneralInstance, ctx: PendingContext): void {
    const ids = (ctx.zuojunUseIds as string[] | undefined) ?? []
    const nextId = ids.find(id => general.hand.some(c => c.id === id))
    if (nextId === undefined) {
        scheduleZuojunCleanup(state, general, ids)
        return
    }
    const card = general.hand.find(c => c.id === nextId)!
    zuojunTryUse(state, general, card)
    const rest = ids.filter(id => id !== nextId)
    if (rest.length === 0) {
        scheduleZuojunCleanup(state, general, rest)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            autoExecute: true, skillId: 'jushou_mou_zuojun_use_next',
            skillName: '佐军', description: '继续使用此次摸到的牌',
            zuojunUseIds: rest,
        },
    })
}

function scheduleZuojunCleanup(state: GameState, general: GeneralInstance, ids: string[]): void {
    if (ids.length === 0) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            autoExecute: true, skillId: 'jushou_mou_zuojun_cleanup',
            skillName: '佐军', description: '弃置未使用的牌',
            zuojunUseIds: ids,
        },
    })
}

function zuojunCleanupUse(state: GameState, general: GeneralInstance, ctx: PendingContext): void {
    const ids = (ctx.zuojunUseIds as string[] | undefined) ?? []
    const dropped: Card[] = []
    for (const id of ids) {
        const removed = removeCardFromHandOrEquip(state, general, id)
        if (!('error' in removed)) dropped.push(removed)
    }
    if (dropped.length > 0) {
        addLog(state, `【${getGeneralName(general)}】【佐军】弃置未使用的${dropped.map(c => cardFullName(c)).join('、')}`)
    }
}

/** 佐军自动用牌：尽量选择合理目标；无法使用时留给收尾弃置 */
function zuojunTryUse(state: GameState, general: GeneralInstance, card: Card): boolean {
    const cardIdx = general.hand.findIndex(c => c.id === card.id)
    if (cardIdx < 0) return false
    const targets = zuojunTargetsFor(state, general, card)
    if (!targets) return false
    const deltaBefore = general.slashLimitDelta ?? 0
    general.slashLimitDelta = deltaBefore + 1
    const result = dispatchCardUse(state, general, card, cardIdx, targets)
    general.slashLimitDelta = deltaBefore
    return !(result && 'error' in result)
}

function zuojunPickEnemy(state: GameState, owner: GeneralInstance): GeneralInstance | undefined {
    const others = state.generals.filter(g => g.alive && g !== owner)
    const enemies = others.filter(g => kingdomOf(g) !== kingdomOf(owner))
    const pool = enemies.length > 0 ? enemies : others
    return [...pool].sort((a, b) => a.hp - b.hp)[0]
}

function zuojunTargetsFor(
    state: GameState,
    owner: GeneralInstance,
    card: Card,
): GeneralInstance[] | null {
    if (card.category === CardCategory.EQUIPMENT) return []
    if (card.category === CardCategory.BASIC) {
        if (card.name === BasicCardName.PEACH) return owner.hp < owner.maxHp ? [owner] : null
        if (card.name === BasicCardName.WINE) return [owner]
        if (card.name === BasicCardName.DODGE) return null
        const target = zuojunPickEnemy(state, owner)
        return target ? [target] : null
    }
    if (card.trickType === TrickType.DELAYED) {
        if (card.name === TrickCardName.LIGHTNING) return [owner]
        const target = zuojunPickEnemy(state, owner)
        return target ? [target] : null
    }
    if (card.name === TrickCardName.NEGATE) return null
    if (card.name === TrickCardName.DRAW_TWO) return [owner]
    if (card.name === TrickCardName.PEACH_GARDEN || card.name === TrickCardName.HARVEST
        || card.name === TrickCardName.BARBARIANS || card.name === TrickCardName.ARROWS) {
        return []
    }
    if (card.name === TrickCardName.BORROW_SWORD) return null
    const target = zuojunPickEnemy(state, owner)
    return target ? [target] : null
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

// ─────────────────────────────────────────────────────────────
// 注册
// ─────────────────────────────────────────────────────────────

registerSkillHandler('jushou_mou_zuojun', useZuojun)
registerSkillHandler('xuyou_sp_qingxi', useQingxi)
registerSkillHandler('xuyou_sp_jinmie', useJinmie)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chengui_yingtu', confirmYingtu)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'chengui_yingtu_give', giveYingtuCard)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'jushou_mou_zuojun_choose', chooseZuojunOption)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'jushou_mou_zuojun', chooseZuojunTarget)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xuyou_sp_lipan', respondLipanConfirm)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'xuyou_sp_lipan_backfire', respondLipanBackfire)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xuyou_sp_qingxi', chooseQingxiTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xuyou_sp_jinmie', chooseJinmieTarget)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'stab_discard', respondStabDiscard)

// 星董卓：雄进 / 暴袭
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'dongzhuo_xing_xiongjin_self', confirmXiongjinSelf)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'dongzhuo_xing_xiongjin_other', confirmXiongjinOther)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'dongzhuo_xing_baoxi', confirmBaoxi)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'dongzhuo_xing_baoxi_pick', pickBaoxiCard)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'dongzhuo_xing_baoxi_target', chooseBaoxiTarget)

// 谋戏志才：薪传 / 金烬
registerSkillHandler('xizhicai_mou_jinjin', useJinjin)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xizhicai_mou_xinchuan', confirmXinchuan)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xizhicai_mou_xinchuan_target', chooseXinchuanTarget)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'xizhicai_mou_xinchuan_discard', pickXinchuanDiscard)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xizhicai_mou_jinjin_name', chooseJinjinName)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'xizhicai_mou_jinjin_pick', chooseJinjinCards)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xizhicai_mou_jinjin_target', chooseVirtualTrickSingleTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xizhicai_mou_jinjin_holder', chooseVirtualTrickHolder)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'xizhicai_mou_jinjin_return', chooseJinjinReturnTarget)

// 周不疑：十计 / 四论
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhoubuyi_shiji', confirmShiji)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhoubuyi_shiji_use', pickShijiCard)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhoubuyi_shiji_target', chooseVirtualTrickSingleTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhoubuyi_shiji_holder', chooseVirtualTrickHolder)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhoubuyi_silun', confirmSilun)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhoubuyi_silun_pick', pickSilunCard)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhoubuyi_silun_place', chooseSilunPlace)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhoubuyi_silun_field', chooseSilunField)

/** 盗书（蒋干）：选择一种花色，获得其他角色的一张手牌 */
const daoshuHandler: SkillHandler = (state, general, data) => {
    const phaseKey = currentPhaseKey(state)
    if (general.daoshuPhaseKey === phaseKey) return { error: '本阶段已发动过【盗书】' }
    const selfIdx = indexOfGeneral(state, general)
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && g.hand.length > 0)
        .map(({ i }) => i)
    if (candidates.length === 0) return { error: '没有可获得手牌的其他角色' }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'jianggan_daoshu_suit',
            skillName: '盗书',
            description: '选择一种花色，然后获得其他角色的一张手牌',
            options: [
                { action: String(CardSuit.SPADE), label: '♠ 黑桃' },
                { action: String(CardSuit.HEART), label: '♥ 红桃' },
                { action: String(CardSuit.CLUB), label: '♣ 梅花' },
                { action: String(CardSuit.DIAMOND), label: '♦ 方块' },
            ],
            daoshuCandidates: candidates,
            daoshuPhaseKey: phaseKey,
        },
    })
}

/** 秉纪（赵俨-竞）：出牌阶段每种花色限一次，同花色手牌视为对一名其他角色使用【桃】或不计入次数限制的【杀】 */
const bingjiHandler: SkillHandler = (state, general) => {
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '出牌阶段才能发动【秉纪】' }
    }
    if (general.hand.length === 0) return { error: '没有手牌' }
    const suit = general.hand[0].suit
    if (general.hand.some(c => String(c.suit) !== String(suit))) return { error: '手牌花色不全相同' }
    const phaseKey = currentPhaseKey(state)
    if (general.bingjiPhaseKey !== phaseKey) {
        general.bingjiPhaseKey = phaseKey
        general.bingjiSuits = []
    }
    if ((general.bingjiSuits ?? []).some(s => String(s) === String(suit))) {
        return { error: `本阶段已发动过${suitSymbol(suit)}花色的【秉纪】` }
    }
    const selfIdx = indexOfGeneral(state, general)
    const peachTargets = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && g.hp < g.maxHp)
        .map(({ i }) => i)
    const slashTargets = virtualSlashTargetIndices(state, general)
        .filter(i => getAttackRange(general, state.generals[i], state.generals).inRange)
    const options: { action: string; label: string }[] = []
    if (peachTargets.length > 0) options.push({ action: 'peach', label: '视为使用【桃】' })
    if (slashTargets.length > 0) options.push({ action: 'slash', label: '视为使用【杀】（不计入次数限制）' })
    if (options.length === 0) return { error: '没有可选择的目标' }
    general.bingjiSuits = [...(general.bingjiSuits ?? []), suit]
    general.revealedCardIds = [...new Set([...(general.revealedCardIds ?? []), ...general.hand.map(c => c.id)])]
    addLog(state, `【${getGeneralName(general)}】发动【秉纪】，展示所有手牌（${suitSymbol(suit)}）`)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'zhaoyan_sp_bingji_choose',
            skillName: '秉纪',
            description: `展示的手牌均为${suitSymbol(suit)}：视为使用【桃】或【杀】`,
            options,
            bingjiSuit: suit,
        },
    })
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

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'qinlang_xianying', confirmXianying)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'qinlang_xianying_discard', pickXianyingDiscard)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'qinlang_xianying_end', confirmXianyingEnd)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'qinlang_xianying_end_finish', finishXianyingEnd)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'qinlang_xianying_end_target', chooseXianyingEndTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'qinlang_xianying_end_holder', chooseXianyingEndHolder)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'jianggan_mou_jibian', respondJibian)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'jianggan_mou_mingfang_choose', chooseMingfangRevealTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'jianggan_mou_mingfang_target', chooseMingfangTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'jianggan_mou_mingfang_end', chooseMingfangEndTarget)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'jianggan_mou_mingfang_show', respondMingfangShow)

registerSkillHandler('jianggan_daoshu', daoshuHandler)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'jianggan_weicheng', confirmWeicheng)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'jianggan_daoshu_suit', respondDaoshuSuit)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'jianggan_daoshu_target', chooseDaoshuTarget)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'jianggan_daoshu_give', pickDaoshuGive)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhaoyan_sp_funing', confirmFuning)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhaoyan_sp_funing_discard', pickFuningDiscard)
registerSkillHandler('zhaoyan_sp_bingji', bingjiHandler)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhaoyan_sp_bingji_choose', chooseBingjiCard)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhaoyan_sp_bingji_target', chooseBingjiTarget)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhaoyan_tongxie', confirmTongxie)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'zhaoyan_tongxie_targets', chooseTongxieTargets)
registerSkillResponse(ResponseType.BORROW_SWORD_RESPONSE, 'zhaoyan_tongxie_slash', respondTongxieSlash)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhaoyan_tongxie_damage', confirmTongxieDamage)

import { xiaofanCardUsable } from './xiaofan-usable'

export { xiaofanCardUsable } from './xiaofan-usable'

/** 嚣翻（彭羕）：出牌阶段主动发动，观看牌堆底 X+1 张牌并可使用其中一张 */
const xiaofanHandler: SkillHandler = (state, general) => {
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '出牌阶段才能发动【嚣翻】' }
    }
    if (general.xiaofanDisabledTurn === state.turnSerial) return { error: '本回合【嚣翻】已失效' }
    if (countTuishiFailures(state, general) >= 3) {
        general.xiaofanDisabledTurn = state.turnSerial
        addLog(state, `【${getGeneralName(general)}】【侻失】本回合第三次使用伤害牌未造成伤害，【嚣翻】失效`)
        return { error: '本回合【嚣翻】已失效' }
    }
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'pengyang_xiaofan_choose')) {
        return { error: '正在结算【嚣翻】' }
    }
    if (!ensureDeck(state) || state.deck.length === 0) return { error: '牌堆没有牌' }
    const x = xiaofanCategoryCount(state, general)
    const viewCount = Math.min(x + 1, state.deck.length)
    const viewed = state.deck.slice(-viewCount)
    const usable = viewed.filter(c => xiaofanCardUsable(state, general, c))
    if (usable.length === 0) return { error: '牌堆底没有可使用的牌' }
    addLog(state, `【${getGeneralName(general)}】发动【嚣翻】，观看牌堆底${viewCount}张牌：${viewed.map(c => cardFullName(c)).join('、')}`)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'pengyang_xiaofan_choose',
            skillName: '嚣翻',
            description: `观看牌堆底${viewCount}张牌（X=${x}），可使用其中一张`,
            options: [
                ...usable.map(c => ({ action: c.id, label: `使用${cardFullName(c)}` })),
                { action: 'decline', label: '不发动' },
            ],
            xiaofanCardIds: usable.map(c => c.id),
            xiaofanX: x,
        },
    })
}

registerSkillHandler('pengyang_xiaofan', xiaofanHandler)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'pengyang_xiaofan_choose', chooseXiaofanCard)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'pengyang_xiaofan_target', chooseXiaofanTarget)
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'pengyang_xiaofan_holder', chooseXiaofanHolder)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'pengyang_xiaofan_respond', chooseXiaofanResponse)


initRespondSimple({
    advanceTurnGuarded,
    continueEndPhase,
    continueFromPrepPhase,
    continueJudgePhase,
    continueTurnFromJudge,
    dropLuoyingAskFor,
    enterDiscardPhaseOrSkip,
    findJudgeIntervenor,
    finishDrawPhaseAfterXunxun,
    finishJudgePhaseAndContinue,
    finishTurn,
    handleSlashUse,
    isCardUsableAsAttack,
    judgeInterveneSkillName,
    maybeQianya,
    proceedAfterShuomeng,
    resumeShuomengPhase,
    pushHuiyunOptions,
    startXiaofanResponse,
    tuxiShownCard,
})


initRespondConfirm({
    ZHENLIE_TRICK_NAMES,
    advanceTurnGuarded,
    applyXuanzhuResponse,
    beginActionPhase,
    blockedByQianxi,
    calcKillDamage,
    confirmCaseYangzhongJueTuKeep,
    continueFromPrepPhase,
    continueTurnFromJudge,
    continueYingtuGive,
    drawTwoCount,
    enterDiscardPhaseOrSkip,
    finishDiscardPhaseTail,
    finishDrawPhaseAfterXunxun,
    finishJudgePhaseAndContinue,
    finishTurn,
    fuqiBlocksResponse,
    markBasicUsed,
    maybeDoubleSwords,
    maybeWenyangQuedi,
    proceedAfterShuomeng,
    resolveSkillOption,
    resumeShuomengPhase,
    slashDamageOpts,
    startBinglin,
    startJudgePhase,
    startXiaofanResponse,
    triggerJianjiang,
})


initRespondBatch({
    applyDongxuDodge,
    applyLingshuResponse,
    applyXuanzhuResponse,
    applyZhendanRespond,
    blockedByQianxi,
    cannotUseHandCards,
    consumeWineBonus,
    continueFromPrepPhase,
    equippedCount,
    finishTurn,
    fuqiBlocksResponse,
    gainedHandBaseline,
    getDirectionalTargets,
    isZhichiImmune,
    isCardUsableAsAttack,
    maybeCongjian,
    maybeDoubleSwords,
    maybeHongyuan,
    maybeQianya,
    maybeWeishuDraw,
    maybeYingtuTrigger,
    ownershipBaseline,
    resolveNegateWindow,
    slashLimitReached,
    triggerJianjiang,
    tuxiPickCap,
    tuxiShownCard,
    zhenshanRequiredBasic,
})

registerSkillHandler('lvmeng_mou_keji', runLvmengMouKeji)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvmeng_mou_keji', confirmLvmengMouKeji)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'lvmeng_mou_keji_discard', pickLvmengMouKejiCard)

// ── 据守 / 解围（谋曹仁）──

registerSkillHandler('caoren_mou_jushou', runCaorenMouJushou)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'caoren_mou_jushou', pickCaorenMouJushouCard)

/** 解围①（谋曹仁）：受伤后背面朝上时选择翻面或获得1点护甲 */
registerSkillOption('caoren_mou_jiewei', (state, general, pending, action) => {
    state.pendingResponseQueue.shift()
    if (!general.alive || !hasSkill(general, 'caoren_mou_jiewei')) return
    if (action === 'armor') {
        gainArmorPoints(state, general, 1, '解围')
        return
    }
    if (action === 'flip' && general.flipped) flipGeneral(state, general, '解围')
})

// ── 渡江（谋吕蒙）──
// 实现在 lvmeng-mou-skills.ts：turn-start-phase 也要用同一份判定，不能从 index 反向引用
export { maybeLvmengMouDujiang } from './lvmeng-mou-skills'

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'lvmeng_mou_duojing', confirmDuojing)

registerSkillHandler('chunyuqiong_mou_lingshu', runChunyuqiongMouLingshu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chunyuqiong_mou_lingshu_pick', confirmLingshuPick)

/**
 * 领戍①：响应时把一张非基本手牌当所需基本牌打出（由 dodge-response / duel-response 调用）。
 *
 * 这里自行完成「弃置原牌 + 弃牌堆」，不往手牌里塞虚拟牌，也不改写调用方的 data：
 * MCTS 推演会用同一个 payload 在克隆局面上反复回放，一旦 data.cardId 被改成
 * 只存在于某一局面里的虚拟 id，下一轮回放就会以「手牌中没有此牌」被拒。
 */
export function applyLingshuResponse(
    state: GameState,
    general: GeneralInstance,
    data: IntentRespond,
    need: BasicCardName,
): { error: string } | void {
    if (!hasSkill(general, 'chunyuqiong_mou_lingshu')) return { error: '你没有此技能' }
    if (!lingshuNoDamageThisTurn(general)) return { error: '你本回合已造成或受到过伤害' }
    if (need !== BasicCardName.DODGE && need !== BasicCardName.ATTACK) {
        return { error: '【领戍】只能当作【闪】或【杀】打出' }
    }
    const id = (data.cardId ?? (data.cardIds ?? [])[0]) as string | undefined
    if (!id) return { error: '请选择一张非基本手牌' }
    const card = general.hand.find(c => c.id === id)
    if (!card) return { error: '只能使用手牌' }
    if (card.category === CardCategory.BASIC) return { error: '须选择非基本牌' }
    const removed = removeCardFromHandOrEquip(state, general, id)
    if ('error' in removed) return removed
    addLog(state, `【${getGeneralName(general)}】【领戍】将${cardFullName(card)}当【${
        need === BasicCardName.DODGE ? '闪' : '杀'}】打出`)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chunyuqiong_mou_wankang', confirmWankang)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chunyuqiong_mou_wankang_slash', respondWankangSlash)

/** 出闪窗口的【动虚】：执行形态效果后视为使用【闪】 */
export function applyDongxuDodge(
    state: GameState,
    general: GeneralInstance,
    data: IntentRespond,
): { error: string } | void {
    if (!hasSkill(general, 'chentai_zu_dongxu')) return { error: '你没有此技能' }
    return applyDongxuForm(state, general, data.cardId, data.targetIndex)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'chentai_zu_dongxu_damage', confirmDongxuPierce)

registerSkillHandler('wuguotai_jie_ganlu', runWuguotaiGanlu)
registerSkillHandler('zhuran_mou_jielu', runZhuranMouJielu)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wuguotai_jie_buyi', confirmWuguotaiBuyi)

/** 急攻（界郭图逢纪）：选择摸牌数 */
registerSkillOption('guotu_jie_jigong', (state, general, pending, action) => {
    state.pendingResponseQueue.shift()
    if (action === 'decline') return
    const count = action === 'draw1' ? 1 : action === 'draw2' ? 2 : action === 'draw3' ? 3 : 0
    if (count <= 0) return
    const drawn = drawForGeneral(state, general, count)
    general.hand.push(...drawn)
    general.jigongActive = true
    general.jigongDrawn = drawn.length
    addLog(state, `【${getGeneralName(general)}】发动【急攻】，摸${drawn.length}张牌，本回合手牌上限等于本阶段造成的伤害`)
})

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
registerSkillPackages(SKILL_PACKAGE_DEPS)






initLiufengSp({ continueFromPrepPhase })















// 督粮（李严）：弃置类失去手牌（含弃牌阶段、技能弃置）后判定使命是否失败
registerDiscardBatchHook((state) => maybeLiyanDuliangFailure(state))

setJudgeRunner(performSkillJudge)
// 斩钉（族吴班）：命中时计入次数限制并整理手牌；藏心②（陆郁生）：红桃牌防伤
registerDamageHook(zhangyuPreventDamage)
registerDamageHook(guanyuSpYijuePrevent)
// 还施①（朱绩）：本回合第一张【杀】伤害 +1
registerDamageHook(huanshiDamageBonus)
registerDamageHook((state, _attacker, _target, amount, info) => {
    maybeZhandingHit(state, info?.cardId)
    // 诱阙（管亥）：拼点后那张【杀】造成伤害则管亥摸两张
    maybeGuanhaiYouqueHit(state, info?.cardId)
    return amount
})
registerDamageInterceptHook(({ state, target }) => maybeCangxinPrevent(state, target))

// 经典 / 平衡池的补丁技能（界张辽突袭、界刘备激将）：注册表在 import 时生效，
// 只把 index 私有原语与摸牌阶段收尾注进去


/** 藏拙（界卧龙诸葛）：记录一个牌名；未满 X 个时继续询问 */
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wolong_jie_cangzhuo', ((state, general, pending, data) => {
    const ctx = (pending as { context: Record<string, unknown> }).context
    state.pendingResponseQueue.shift()
    const max = (ctx.cangzhuoMax as number | undefined) ?? 1
    const action = data.action as string | undefined
    const names = [...(general.cangzhuoNames ?? [])]
    if (action && action !== 'done') {
        if (names.length >= max) return
        names.push(action)
        general.cangzhuoNames = names
        general.cangzhuoRound = currentRound(state)
        addLog(state, `【${getGeneralName(general)}】【藏拙】记录【${cardDisplayName({ name: action } as Card)}】`)
    }
    if (action && action !== 'done' && names.length < max) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: { ...ctx, cangzhuoMax: max },
        })
    }
}) as ResponseHandler)




