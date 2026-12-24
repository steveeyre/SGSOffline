/**
 * 技能登记表：谁在什么时候被登记进注册表。
 *
 * 这里只有 `register*` 调用，没有实现——实现按武将放在各自的 `*-skills.ts` / 分包里。
 * 由 `index.ts` 以副作用方式导入一次，保证"从 game-actions 入口进来"时全部登记完成。
 *
 * 只收「一行、处理器在别的模块」的登记；绑定本文件内实现的登记与内联闭包仍留在 index.ts，
 * 因为它们和实现写在一起更好读。搬出与否的统计见 docs/log/2026-12-09-index-wiring.md。
 */
import { ResponseType } from 'sgsoffline-shared'
import { registerSkillResponse, registerSkillResponseMatched, registerSkillOption } from '../skill-registry'
import { applyStabSlashHit, respondSunshaoBizhengTarget } from './skill-response'
import { maybeJiaodiDefer } from './gongsunzan-mou-skills'

// 发动确认结算：从 handleSkillActivateConfirm 前置链迁移而来

// ─────────────────────────────────────────────────────────────
// 注册
// ─────────────────────────────────────────────────────────────

import { ResponseHandler } from '../skill-registry'
import { Card } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { dealDamage, initDamageJudge, initDiaochanSpSizhi, drawForGeneral } from './damage'
import { initDelayedPindianStart } from './delayed-pindian-start'
import { pindianStart } from './pindian'
import { initJudge, performSkillJudge } from './judge'
import { advanceTurnGuarded, maybeShize } from './skill-core'
import { calcKillDamage, flipGeneral, handleDodgeSucceededAfterRemoval, resolveBorrowSwordSlashUse, settleXuanzhu, resolveJiandjiangTarget, startXiaofanResponse } from './respond'
import { slashDamageOpts, useVirtualSlash, handleTrickCard, handleSlashUse, isCardUsableAsAttack, maybeQianya } from './card-play'
import { maybeDiaochanSpSizhi } from './jiaxu-sp-skills'
import { initShefu, ShefuResume } from './shefu'
import { handleUseCardImpl } from './card-use'
import { continueFromPrepPhase, enterDiscardPhaseOrSkip, continueEndPhase, continueJudgePhase, continueTurnFromJudge, findJudgeIntervenor, finishDrawPhaseAfterXunxun, finishJudgePhaseAndContinue, finishTurn, judgeInterveneSkillName, proceedAfterShuomeng, resumeShuomengPhase } from '../turn-manager'
import { initLvboshe } from './lvboshe-skills'
import { initWangjiJie } from './wangji-jie-skills'
import { initCaiwenjiJie } from './caiwenji-jie-skills'
import { initHuatuoSp } from './huatuo-sp-skills'
import { currentRound } from './base'
import { registerAutoExecute } from './auto-execute'
import { resolveLuanwuSlashUse, initRespondSimple } from './respond-simple'
import { confirmShanduanChoice } from './skill-asks'
import { resolveYuzhiReveal } from './skill-resolve'
import { dropLuoyingAskFor, pushHuiyunOptions, tuxiShownCard, validateTuxiRequestedCard } from './respond-helpers'
import { initLiufengSp } from './liufeng-sp-skills'
import { setJudgeRunner } from './guojia-mou-skills'
import { cardDisplayName } from '../card-utils'
import { pendingCtx } from '../pending-context'

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'masu_sanyao_target', ((state, general, pending, data) => {
    const syCtx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const syCands = syCtx.candidateIndices ?? []
    const syMax = Math.max(1, syCtx.maxPicks ?? 1)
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

// 拼点流程在 ./pindian；结算依赖（伤害、虚拟杀、修备收益）在这里注入，保持 index → pindian 单向
initDelayedPindianStart(pindianStart)

// 判定流程在 ./judge；结算依赖在这里注入，保持 index → judge 单向
initJudge({
    advanceTurnGuarded,
    calcKillDamage, flipGeneral, afterDodgeCancelled, maybeShize, slashDamageOpts,
})

// 弘仪（羊徽瑜）在伤害时机发起判定：judge.ts 依赖 damage.ts，反过来注入以免成环
initDamageJudge(performSkillJudge)

// 死志（SP貂蝉）：受伤后的询问由 jiaxu-sp 提供，damage 只持有回调
initDiaochanSpSizhi((state, general) => maybeDiaochanSpSizhi(state, general, 'damage'))

// autoExecute 型 pending 的处理表在 ./auto-execute；结算依赖在这里注入
// 设伏放弃时要重放被扣住的用牌，重放入口在本文件，注入给 shefu.ts（依赖方向守卫不允许反向 import）
// 设伏的扣置链走完后要接回回合推进 / 准备阶段，入口都在本文件与 turn-manager，注入进去
initShefu({ handleUseCardImpl, advanceTurnGuarded, continueFromPrepPhase })

initLvboshe({ useVirtualSlash, advanceTurnGuarded })

initWangjiJie({ useVirtualSlash, handleTrickCard, advanceTurnGuarded })

initCaiwenjiJie({ useVirtualSlash, advanceTurnGuarded })

initHuatuoSp({ useVirtualSlash })

// 天启（志张角）的主动技登记已在 zhangjiao-zhi-skills.ts 求值时自登记

// 设伏之后续接乱武 / 借刀杀人：放弃则按原流程执行，无效则只推进收尾
registerAutoExecute('shefu_resume', (state, _general, _pending, ctx) => {
    const resume = ctx.shefuResume as ShefuResume | undefined
    if (!resume) return
    const negated = !!ctx.shefuNegated
    if (resume.kind === 'luanwu_slash') {
        if (negated) {
            state.pendingLuanwu = {
                jiaxu_luanwu_userIndex: resume.jiaxu_luanwu_userIndex,
                jiaxu_luanwu_remainingIndices: resume.jiaxu_luanwu_remainingIndices,
            }
            return
        }
        resolveLuanwuSlashUse(state, resume.userIndex, resume.cardId,
            resume.jiaxu_luanwu_userIndex, resume.jiaxu_luanwu_remainingIndices, resume.jiaxu_luanwu_nearestIndices)
    } else if (resume.kind === 'borrow_slash') {
        if (negated) return
        resolveBorrowSwordSlashUse(state, resume.userIndex, resume.cardId,
            resume.bladeUserIndex, resume.killTargetIndex)
    }
})

// ── 陆凯 / 郤正：响应、阶段收尾与“指定目标后”的分派 ──
registerAutoExecute('lukai_xuanzhu_settle', (state, general) => settleXuanzhu(state, general))

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhouchu_shanduan_draw',
    (state, general, pending, data) => confirmShanduanChoice(state, general, pending, data, 'draw'))

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhouchu_shanduan_range',
    (state, general, pending, data) => confirmShanduanChoice(state, general, pending, data, 'action'))

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhouchu_shanduan_sha',
    (state, general, pending, data) => confirmShanduanChoice(state, general, pending, data, 'action'))

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhouchu_shanduan_limit',
    (state, general, pending, data) => confirmShanduanChoice(state, general, pending, data, 'discard'))

registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'zhonghui_zu_yuzhi_reveal',
    (state, general, pending, data) => {
        state.pendingResponseQueue.shift()
        const picked = (data.cardIds as string[] | undefined)?.[0] ?? (data.cardId as string | undefined)
        resolveYuzhiReveal(state, general, picked)
    })

registerAutoExecute('lisu_kuizhu_resume', (state, general) => enterDiscardPhaseOrSkip(state, general))

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, 'kuailiang_jiandjiang_target',
    (state, general, _pending, data) => {
        state.pendingResponseQueue.shift()
        return resolveJiandjiangTarget(state, general, data.targetIndex as number | undefined)
    })

registerAutoExecute('yangzhong_zu_juetu_resume', (state, general) => {
    enterDiscardPhaseOrSkip(state, general)
})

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
    validateTuxiRequestedCard,
    continueAfterBusuan: (state, general, ctx) =>
        continueGuoyiAfterBusuan(state, general, Number(ctx.luoxian_sp_guoyi_kinds ?? 0)),
})

initLiufengSp({ continueFromPrepPhase })

// 督粮（李严）的弃牌批次钩子已在 respond-common.ts 求值时自登记

setJudgeRunner(performSkillJudge)

// 斩钉（族吴班）、诱阙（管亥）、还施（朱绩）、义绝（SP关羽）、命定（张裕）的伤害钩子
// 已迁回各自技能包的 init*Skills 自登记（顺序见 skill-packages.ts）
// 藏心②（陆郁生）的伤害拦截钩子同样已迁回 initBuzhiSkills

// 经典 / 平衡池的补丁技能（界张辽突袭、界刘备激将）：注册表在 import 时生效，
// 只把 index 私有原语与摸牌阶段收尾注进去
/** 藏拙（界卧龙诸葛）：记录一个牌名；未满 X 个时继续询问 */
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'wolong_jie_cangzhuo', ((state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const max = ctx.wolong_jie_cangzhuo_max ?? 1
    // action 是"这次记录的牌名"，`done` 表示到此为止，`decline` 表示不发动。
    // 原来只排除了 done，于是点"不发动"会把字符串 decline 当牌名记进 cangzhuoNames，
    // 还写一条「记录【decline】」的日志，并继续追问（checks/engine/_decline-probe.ts 抓到）。
    const action = data.action as string | undefined
    const name = action && action !== 'done' && action !== 'decline' ? action : undefined
    const names = [...(general.cangzhuoNames ?? [])]
    if (name) {
        if (names.length >= max) return
        names.push(name)
        general.cangzhuoNames = names
        general.cangzhuoRound = currentRound(state)
        addLog(state, `【${getGeneralName(general)}】【藏拙】记录【${cardDisplayName({ name } as Card)}】`)
    }
    if (name && names.length < max) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: { ...ctx, wolong_jie_cangzhuo_max: max },
        })
    }
}) as ResponseHandler)
// 族系列：每个技能一个处理器，登记已在 skill-resolve.ts 模块求值时自登记
import { initPindian } from './pindian'
import { applyXiubeiGain, dropSlashDodgePrompts, applyLingshuResponse, applyDongxuDodge, expirePingjian, resumeXuanqiuExtra, zuojunCleanupUse, zuojunUseNextStep, shefuNegateApplies } from './stage-impls'
import { handAndEquipOf, resumeMituPindian, applyXuanzhuResponse, applyZhendanRespond, blockedByQianxi, markPlayedBasic, discardRandomHandCardOf, useVirtualDuel, confirmCaseYangzhongJueTuKeep, resolveSkillOption, zhenshanRequiredBasic } from './respond'
import { gainRandomCardFrom, maybeZhongyong, noteSlashTargetResolved, resolveMoukuiJingAfter, resumeSheyanExtra, binglinResume, dispatchCardUse, handleBasicCard, maybeXiaceExtraResolve, handleWushengAttack, maybeJuewei, markBasicUsed, maybeDoubleSwords, maybeWenyangQuedi, startBinglin, triggerJianjiang, consumeWineBonus, getDirectionalTargets } from './card-play'
import { recordYujinRestriction } from './luxun-shan-skills'
import { resumeWuyiShibianExtraTrick as resumeWuyiShibianExtraTrickFn } from './wuyi-skills'
import { initDuelResponse } from './duel-response'
import { resolveChengbianDuel } from './liubei-sp-skills'
import { triggerChongzhen, drawTwoCount, resolveXiantuCost, cannotUseHandCards, triggerJianying, ZHENLIE_TRICK_NAMES, fuqiBlocksResponse, equippedCount, isZhichiImmune, maybeCongjian, resolveNegateWindow } from './skill-core'
import { triggerWujingDuelResolved, maybeXuanqiu, maybeYidianDefer, maybePangtongLianhuanDefer, maybeHongyuan, maybeWeishuDraw, maybeYingtuTrigger } from './skill-hooks'
import { maybeShixieLixiaDefer } from './shixie-skills'
import { maybeXingwenchouLianzhanDefer } from './zhugeguo-skills'
import { afterDodgeCancelled, initDodgeResponse } from './dodge-response'
import { initAutoExecute } from './auto-execute'
import { juetaoStep, lanjiangDrawStep, maybeXianyingEnd, resumeAfterBizheng, xiaofanAfter, consumeTuishiBuff } from './skill-asks'
import { initCardUse } from './card-use'
import { GameState, GeneralInstance } from 'sgsoffline-shared'
import { handleUseSkillImpl, slashLimitReached } from './skill-use'
import { maybeKuangaoDefer } from './wenqin-kuangao'
import { maybeChengxiangSpDefer } from './caochong-sp-skills'
import { initRespondConfirm } from './respond-confirm'
import { beginActionPhase, finishDiscardPhaseTail, startJudgePhase } from '../turn-manager'
import { continueYingtuGive } from './chengui-skills'
import { initRespondBatch } from './respond-batch'
import { gainedHandBaseline, ownershipBaseline, tuxiPickCap } from './respond-helpers'
import { continueGuoyiAfterBusuan } from './luoxian-sp-skills'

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

// 闪/杀响应在 ./dodge-response；结算依赖在这里注入，保持 index → dodge-response 单向
initDodgeResponse({
    applyDongxuDodge,
    applyLingshuResponse,
    applyXuanzhuResponse, applyZhendanRespond, blockedByQianxi, calcKillDamage, discardRandomHandCardOf,
    applyStabSlashHit,
    handleDodgeSucceededAfterRemoval, markPlayedBasic, maybeZhongyong, noteSlashTargetResolved,
    slashDamageOpts, startXiaofanResponse, triggerChongzhen,
})

initAutoExecute({
    advanceTurnGuarded, drawTwoCount, expirePingjian, handleTrickCard, juetaoStep, lanjiangDrawStep,
    maybeXianyingEnd, resolveMoukuiJingAfter, resolveXiantuCost, resumeAfterBizheng, resumeSheyanExtra,
    resumeXuanqiuExtra, useVirtualDuel, xiaofanAfter, zuojunCleanupUse, zuojunUseNextStep,
    resumeWuyiShibianExtraTrick: resumeWuyiShibianExtraTrickFn,
    binglinResume,
    // const 声明在文件后段，这里用惰性转发，避免模块顶层求值时命中 TDZ
    respondSunshaoBizhengTarget: (state, general, pending, data) =>
        respondSunshaoBizhengTarget(state, general, pending, data),
})

// 用牌入口在 ./card-use；下游分发在这里注入
initCardUse({
    cannotUseHandCards, consumeTuishiBuff, dispatchCardUse, shefuNegateApplies,
    // 狭策（SP陈宫）：武圣 / 龙怒 / 朱雀羽扇等转化牌分支直接调这个入口，不经 dispatchCardUse，
    // 额外结算在这里补齐
    handleBasicCard: (state: GameState, general: GeneralInstance, card: Card, cardIdx: number, targets: GeneralInstance[]) => {
        const outcome = handleBasicCard(state, general, card, cardIdx, targets)
        if (!(outcome && 'error' in outcome)) maybeXiaceExtraResolve(state, general, card, targets)
        return outcome
    },
    handleTrickCard, handleUseSkillImpl, handleWushengAttack, isCardUsableAsAttack, maybeJuewei,
    maybeXuanqiu, maybeYidianDefer, maybeXingwenchouLianzhanDefer, maybePangtongLianhuanDefer, triggerJianying,
    maybeKuangaoDefer, maybeJiaodiDefer, maybeChengxiangSpDefer, maybeShixieLixiaDefer,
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
    validateTuxiRequestedCard,
    zhenshanRequiredBasic,
})

