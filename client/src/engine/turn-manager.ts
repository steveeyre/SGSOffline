import { triggerHulieChuanyuRoundEnd, triggerHulieChuanyuRoundStart } from './game-actions/brawl-phase-skills'
import { triggerHuangchengyanZecaiRoundEnd } from './game-actions/jiangwei-sp-skills'
import { clearZhugeguoPackRound } from './game-actions/zhugeguo-skills'
import { runPhaseEndHooks } from './game-actions/phase-end-hooks'
import {
    GameState,
    Faction,
    GameMode,
    TurnPhase,
    ActionUnitType,
    SeatRole,
    GeneralInstance,
    Card,
    CardSuit,
    TrickCardName,
    ResponseType,
    EquipSlot,
    isSpireVariant,
} from 'sgsoffline-shared'
import { drawCards, ensureDeck } from './deck'
import { addLog, getActiveGeneral, getHandLimit, getAttackRange, resetActedFlags, maybeChunlaoPickup, isSlashLikeCard } from './game-state'
import { getGeneralById, getGeneralName, getSkillDefById, skillMatches } from './generals'
import { DUFENG_SLOTS, initTurnActionPhase, beginActionPhase, beginExtraActionPhase, resetActionPhaseQuota, isHpMaxOverall } from './turn-action-phase'
import { initTurnPhaseFlow, finishJudgePhaseAndContinue, finishDrawPhaseTail, drawForTurn, notifyDrawPhaseSkipped, hasYingziSkill, isHandMaxOverall } from './turn-phase-flow'
import { initTurnStartPhase, maybeHuanleFeiyang, runTurnStart, triggerFrontFlipSkills } from './turn-start-phase'
import { initTurnAdvance, executeCurrentStep, advanceStep, takeSpecialAction, restoreAfterSpecialAction, specialExcludedSeats, getUnitCandidates, advanceAfterTurn, resumeAdvanceAfterTurn, resumeStalledTurn, expireYuheng, advanceLandlordTurn, advancePairTurn, triggerDianjun, triggerTuweiReturn, maybeTianfengGanggengEnd } from './turn-advance'
import { finishTurn, finishTurnTail, initTurnFinish } from './turn-finish'
export { finishTurn } from './turn-finish'
export { advanceAfterTurn, resumeAdvanceAfterTurn, resumeStalledTurn } from './turn-advance'
export { runTurnStart } from './turn-start-phase'
export { finishJudgePhaseAndContinue, notifyDrawPhaseSkipped } from './turn-phase-flow'
export { beginActionPhase, beginExtraActionPhase } from './turn-action-phase'
import { initTurnDiscardPhase, maybeSkipDiscardPhase, enterDiscardPhaseOrSkip, continueAfterYanyu, continueAfterZhouxuan, proceedAfterShuomeng, enterDiscardPhase, handleDiscard, finishDiscardPhaseTail, maybeQiaobian, resolveNishouSwaps, swapQingzhongHands, isEquipMaxOverall, equipCountOf } from './turn-discard-phase'
import { notifyLordJucaiOnSkip } from './game-actions/lord-skills'
export { enterDiscardPhaseOrSkip, continueAfterYanyu, continueAfterZhouxuan, proceedAfterShuomeng, enterDiscardPhase, handleDiscard, finishDiscardPhaseTail, finishDiscardPhaseIfSettled, swapQingzhongHands } from './turn-discard-phase'
import { initTurnJudgePhase, maybeChigang, startJudgePhase, maybeGuixiang, runJudgePhase, processNextJudge, continueDelayedTrickJudge, nextJudgeReceiver, maybeQinxue, resolveJudge, hasBlackCard, judgeInterveneSkillName, findJudgeIntervenor, continueJudgePhase, checkTiandu } from './turn-judge-phase'
export { startJudgePhase, continueDelayedTrickJudge, judgeInterveneSkillName, findJudgeIntervenor, continueJudgePhase } from './turn-judge-phase'
import { initTurnEndPhase, runEndPhaseSkills } from './turn-end-phase'
import { maybeMuruiRoundStart } from './game-actions/zhangyi-skills'
import { maybeKuizhuPhaseEnd } from './game-actions/sunliang-jie-skills'
import { yanjingPhaseSkips } from './game-actions/huangfusong-skills'
import { maybeXumouJudge } from './game-actions/simayi-sp-skills'
import { generalHasSkill as hasSkillById, skillBlockedReason, skillKingdomAllowed } from './skill-state'
import { pendingCtx, type PendingContext } from './pending-context'
import { duduanContinue, maybeDuduanTurnStart } from './turn-duduan'
import { anyoneHasNegate, cardDisplayName, cardFullName, isBlackCard, isSlashCard, valueName } from './card-utils'
import { resetSkillUses } from './skill-limit'
import { applyZhenxianPhaseEnd } from './game-actions/sunquan-zhi-skills'
import { maybeShuomengPhaseEnd } from './shuomeng'
import { maybeZongshiJudge, maybeZongshiTurnStart } from './game-actions/liubiao-skills'
import { maybePianchongPhaseEnd } from './pianchong'
import { maybeJianlouGain } from './game-actions/wangjun-shan-skills'
import { maybeCuibingActionEnd } from './game-actions/zhugedan-shan-skills'
import { randomInt } from './rng'
import { noteDeckDraws } from './combat-stats'
import { applyDrawPhaseHooks } from './rule-hooks'
import {
    dealDamage, triggerQingzheng, triggerXiashu, triggerKuanshi, triggerLizhan,
    triggerShenduan, triggerYonglueQueue, triggerZhendanDraw, triggerJuejing,
    triggerJiangJieDiscard,
    resolveYonglueAttack, checkTuntian, markCardStateBaseline, syncCardState, triggerXuanfeng,
    triggerBifa, triggerBifaTurnStart, triggerZhendu, triggerQiluan, triggerMeibu,
    triggerMumu, triggerShanjia, triggerChenqing, triggerMoshi, triggerGuanwei,
    triggerYimou, triggerShefu, triggerTunchu, triggerShuliang, triggerShuliangDraw, triggerYongsiDiscard, triggerXianfuChoose,
    maybeLiyanFuhanStart,
    triggerXianfuDamage, triggerXianfuHeal, triggerLingjuFenxin, maybeZongxuan, triggerZhimeng,
    triggerFensi, startJuetao, triggerPitian, restoreChuanwu, triggerGoude, triggerDaili, maybeZhuri, maybeJianbaiEnd, triggerGaoshi, triggerKudu, triggerKuduDraw, triggerJueTu,
    maybePingjian, expirePingjian, resolveNishouPendingSwap, maybeHongyuan, checkZhuwei, cardKeepValue,
    triggerJianzhuanPhaseEnd, triggerFanshiAwaken, applyJianzhuanOption, jianzhuanAvailableOptions,
    chainGeneral, loseHp, refillYingmenVisitors, grantJilue, expireXuehenCards,
    triggerYuzhiRoundStart, triggerYuzhiRoundEnd, triggerJieliEnd, triggerJianjiTurnEnd,
    triggerMuyinTurnStart,
    resolveLuoshenJudge,
    performSkillJudge,
    resolveMoukuiJingAfter,
    clearEquipSlot, pushReplacedEquip, triggerXiaoji, triggerNishou,
    virtualSlashTargetIndices,
    maybeSunquanShenDianli, triggerLipanTurnEnd, startLipanBackfirePhase, triggerChumingTurnEnd,
    maybeBolanActionPhasePrompt, expireBolan,
    maybeXiongjinActionStart, maybeXiongjinDiscardPhase,
    maybeShijiEnd, maybeJinjinReturn, maybeSilunPrep, maybeXianyingPrep, maybeXianyingEnd,
    maybeMingfangTurnStart, maybeMingfangAction, maybeMingfangEndPindian,
    maybeTongxie, expireTongxieMarks,
    maybeShanduanPhase,
    askLuoying,
    maybeTianfengSijian,
} from './game-actions'
import { bumpLandlordRound, nextLandlordSeat } from '../modes/FightTheLandlord/landlord-turn'
import { bumpPairRound, nextPairSeat } from '../modes/HappyPair/pair-turn'

// ─────────────────────────────────────────────────────────────
// 大回合管理
// ─────────────────────────────────────────────────────────────
//
// currentActionStep 语义：
//   0 = 等待先手方选择行动单元
//   1 = 先手方第一行动单元执行中
//   2 = 等待后手方选择行动单元（先手第一单元刚结束）
//   3 = 后手方第一行动单元执行中
//   4 = 先手方剩余行动单元执行中
//   5 = 后手方剩余行动单元执行中
// ─────────────────────────────────────────────────────────────

/**
 * 冷色方选择 先手/让先（仅在第1大回合之前调用一次）
 */
export function handleYieldChoice(
    state: GameState,
    playerId: string,
    yieldFirst: boolean,
): { error: string } | void {
    const rs = state.roundState
    if (!rs.waitingForYield) return { error: '当前不是选择先手/让先的时机' }

    const player = state.players[playerId]
    if (!player) return { error: '玩家不存在' }
    if (player.faction !== Faction.COOL) return { error: '只有冷色方可以选择先手/让先' }

    rs.waitingForYield = false
    rs.yieldedFirst = yieldFirst

    if (yieldFirst) {
        rs.firstMover = Faction.WARM
        addLog(state, `冷色方选择【让先】，暖色方为先手方`)
    } else {
        rs.firstMover = Faction.COOL
        addLog(state, `冷色方选择【先手】，冷色方为先手方`)
    }

    startNewRound(state)
}

/**
 * 开始一个新的大回合 —— 等待先手方选择行动单元
 * 先手方由开局的先手/让先选择确定，之后保持不变
 */
export function startNewRound(state: GameState): void {
    const rs = state.roundState
    // 镇胆②（闪赵云）：每轮结束时摸X张牌，然后本轮此技能失效
    for (const g of state.generals) {
        if (g.alive && hasSkillById(g, 'zhaoyun_shan_zhendan')) triggerZhendanDraw(state, g)
    }
    // 迂志（族钟会）②：每轮结束时弃置标记牌，并按条件选择一项
    triggerYuzhiRoundEnd(state)
    // 传舆（胡烈）：每轮结束
    triggerHulieChuanyuRoundEnd(state)
  triggerHuangchengyanZecaiRoundEnd(state)
    clearZhugeguoPackRound(state)
    rs.turnsThisRound = 0
    rs.roundNumber++
    rs.currentActionStep = 0
    rs.firstMoverChoice = undefined
    rs.secondMoverChoice = undefined
    rs.firstMoverFlankOrder = undefined
    rs.secondMoverFlankOrder = undefined

    resetActedFlags(state, Faction.WARM)
    resetActedFlags(state, Faction.COOL)

    // 迂志（族钟会）①：每轮开始时展示一张手牌、标记并摸 X 张牌
    triggerYuzhiRoundStart(state)
    // 暮锐（张翼）①：每轮开始时可使用一张牌
    maybeMuruiRoundStart(state)
    // 传舆（胡烈）：每轮开始
    triggerHulieChuanyuRoundStart(state)

    addLog(state, `═══ 第 ${rs.roundNumber} 大回合开始 ═══ 先手方：${factionName(rs.firstMover)}`)

    // 等待先手方选择
    state.activePlayerFaction = rs.firstMover
    state.currentActionUnit = undefined
    state.activeGeneralIndex = -1
    state.turnPhase = TurnPhase.TURN_START
}

/**
 * 玩家选择行动单元
 *
 * Step 0 → 先手选择 → 进入 step 1（先手第一单元执行）
 * Step 2 → 后手选择 → 进入 step 3（后手第一单元执行）
 */
export function chooseActionUnit(
    state: GameState,
    playerId: string,
    unit: ActionUnitType,
    flankOrder?: number[]
): { error: string } | void {
    // 爬塔按存活座次逐个行动，没有统率三军的行动单元选择
    if (isSpireVariant(state.variant)) return { error: '爬塔没有行动单元选择' }
    const rs = state.roundState
    const player = state.players[playerId]
    if (!player?.faction) return { error: '玩家不存在' }

    const faction = player.faction
    const secondMover = rs.firstMover === Faction.WARM ? Faction.COOL : Faction.WARM

    // ── 先手方选择（step 0）
    if (rs.currentActionStep === 0) {
        if (faction !== rs.firstMover) return { error: '等待先手方选择' }

        const pick = resolveUnitChoice(state, faction, unit)
        if ('error' in pick) return pick
        unit = pick.unit

        rs.firstMoverChoice = unit
        if (unit === ActionUnitType.FLANKS && flankOrder) {
            rs.firstMoverFlankOrder = flankOrder
        }

        addLog(state, `${factionName(faction)}选择${unit === ActionUnitType.COMMANDER ? '主帅' : '边锋'}先行动`)

        // 进入 step 1：执行先手第一单元
        rs.currentActionStep = 1
        executeCurrentStep(state)
        return
    }

    // ── 后手方选择（step 2）
    if (rs.currentActionStep === 2) {
        if (faction !== secondMover) return { error: '等待后手方选择' }

        const pick = resolveUnitChoice(state, faction, unit)
        if ('error' in pick) return pick
        unit = pick.unit

        rs.secondMoverChoice = unit
        if (unit === ActionUnitType.FLANKS && flankOrder) {
            rs.secondMoverFlankOrder = flankOrder
        }

        addLog(state, `${factionName(faction)}选择${unit === ActionUnitType.COMMANDER ? '主帅' : '边锋'}先行动`)

        // 进入 step 3：执行后手第一单元
        rs.currentActionStep = 3
        executeCurrentStep(state)
        return
    }

    // ── step 4/5：剩余单元是边锋时的边锋顺序选择
    if (rs.currentActionStep === 4 || rs.currentActionStep === 5) {
        const expectedFaction = rs.currentActionStep === 4 ? rs.firstMover : secondMover
        if (faction !== expectedFaction) return { error: '等待对方选择' }

        // 此时 unit 应该是 FLANKS（从客户端传来的是 FLANKS + flankOrder）
        if (unit === ActionUnitType.FLANKS && flankOrder) {
            if (rs.currentActionStep === 4) {
                rs.firstMoverFlankOrder = flankOrder
            } else {
                rs.secondMoverFlankOrder = flankOrder
            }
        }

        addLog(state, `${factionName(faction)}选择了边锋行动顺序`)
        executeCurrentStep(state)
        return
    }

    return { error: '当前不是选择行动单元的时机' }
}

/**
 * 选定的单元没有可行动角色时改用另一个单元。
 * 客户端只剩一个“继续”按钮，若它总是发 FLANKS，边锋全灭的那一侧就会
 * 反复被拒绝、界面停在这一步（表现为“没有按钮可点”）。
 * @returns 实际采用的单元，或错误信息
 */
function resolveUnitChoice(
    state: GameState,
    faction: Faction,
    unit: ActionUnitType,
): { unit: ActionUnitType } | { error: string } {
    const err = validateUnitChoice(state, faction, unit)
    if (!err) return { unit }
    const alt = unit === ActionUnitType.COMMANDER ? ActionUnitType.FLANKS : ActionUnitType.COMMANDER
    if (!validateUnitChoice(state, faction, alt)) return { unit: alt }
    return { error: err.error }
}

/** 验证行动单元选择是否有效 */
function validateUnitChoice(
    state: GameState,
    faction: Faction,
    unit: ActionUnitType
): { error: string } | undefined {
    const rs = state.roundState

    // 第1大回合，先手方只能选主帅
    if (rs.roundNumber === 1 && faction === rs.firstMover && unit === ActionUnitType.FLANKS) {
        return { error: '第一大回合先手方只能选择主帅先行动' }
    }

    if (unit === ActionUnitType.FLANKS) {
        const flanks = state.generals.filter(
            g => g.faction === faction &&
                (g.seatRole === SeatRole.FLANK_A || g.seatRole === SeatRole.FLANK_B) &&
                g.alive
        )
        if (flanks.length === 0) return { error: '没有存活的边锋，只能选主帅' }
    } else {
        const cmd = state.generals.find(
            g => g.faction === faction && g.seatRole === SeatRole.COMMANDER && g.alive
        )
        if (!cmd) return { error: '主帅已阵亡' }
    }
    return undefined
}

/**
 * 根据当前 step 执行对应的行动单元
 *
 *   step 1 → 先手方第一选择单元
 *   step 3 → 后手方第一选择单元
 *   step 4 → 先手方剩余单元
 *   step 5 → 后手方剩余单元
 */
/**
 * 当前行动单元完成后推进到下一步
 * step 1 结束 → step 2（等待后手选择）
 * step 3 结束 → step 4（先手剩余）
 * step 4 结束 → step 5（后手剩余）
 * step 5 结束 → 下一大回合
 */
/**
 * 特殊行动队列：某阵营的角色回合结束后，按规则把指定角色插入行动序。
 * 插入期间不改变 currentActionUnit，插入者结束后归还该阵营，继续其未完成的行动单元。
 */
/** 插入行动结束后把行动权归还触发阵营 */
/** 只通过特殊行动队列行动的角色下标（不参与常规座次） */
/** 获取行动单元内的候选武将（按顺序，排除已行动的） */
// ─────────────────────────────────────────────────────────────
// 武将回合管理
// ─────────────────────────────────────────────────────────────

/** 武将回合开始：准备 → 判定 → 摸牌 → 出牌 */
/** 判定阶段主流程（勇略等技能的响应结束后由此恢复） */
/**
 * 持纲（神孙权·转换技，锁定）：判定阶段开始前，阳→改为摸牌阶段；阴→改为出牌阶段。
 * 返回 true 表示判定阶段已被改写，调用方应直接返回。
 */
/** 从背面翻至正面时的触发（法恩 / 解围②） */
/** 摸牌（寸目：许攸改为从牌堆底摸） */
/**
 * 判定阶段全部完成后，继续推进摸牌→出牌→弃牌。
 * 被 startTurn、continueJudgePhase、continueDelayedTrickJudge 调用。
 */
/** 恂恂结算完成后继续摸牌阶段（正常摸牌并进入出牌/弃牌阶段） */
export function finishDrawPhaseAfterXunxun(
    state: GameState,
    general: GeneralInstance,
    skipAction: boolean,
): void {
    const drawCount = hasYingziSkill(general) ? 3 : 2
    const drawn = drawForTurn(state, general, drawCount)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】摸了 ${drawn.length} 张牌`)
    if (!skipAction) {
        beginActionPhase(state, general)
        return
    }
    if (maybeSkipDiscardPhase(state, general)) return
    enterDiscardPhase(state, general)
    if (state.pendingResponseQueue.length === 0 && general.hand.length <= getHandLimit(general, state.generals)) finishTurn(state)
}

const DUFENG_SLOT_NAMES: Record<string, string> = {
    weapon: '武器', armor: '防具', plus_horse: '+1马', minus_horse: '-1马', treasure: '宝物',
}

/** 独锋（凌操）：结算失去1点体力／废除一个装备栏（可两项都执行），然后摸X张牌 */
export function resolveDufeng(
    state: GameState,
    general: GeneralInstance,
    choice: 'loseHp' | 'abolish' | 'both',
    slot?: EquipSlot,
): void {
    if (choice === 'abolish' || choice === 'both') {
        const available = DUFENG_SLOTS.filter(s => !(general.abolishedSlots ?? []).includes(s))
        const target = slot && (available as EquipSlot[]).includes(slot) ? slot : available[0]
        if (target) {
            general.abolishedSlots = [...(general.abolishedSlots ?? []), target]
            const card = general.equip[target]
            if (card) {
                clearEquipSlot(state, general, target)
                state.discard.push(card)
                triggerXiaoji(state, general)
                triggerNishou(state, general, card)
            }
            addLog(state, `【${getGeneralName(general)}】【独锋】废除${DUFENG_SLOT_NAMES[target] ?? ''}装备栏`)
        }
    }
    if (choice === 'loseHp' || choice === 'both') {
        general.hp -= 1
        addLog(state, `【${getGeneralName(general)}】发动【独锋】，失去1点体力`)
    }
    const x = Math.min(general.maxHp,
        (general.maxHp - general.hp) + (general.abolishedSlots?.length ?? 0))
    if (x > 0) {
        const drawn = drawCards(state, x)
        general.hand.push(...drawn)
        general.dufengBonus = Math.max(0, x - 1)
        addLog(state, `【${getGeneralName(general)}】【独锋】摸了 ${drawn.length} 张牌，本阶段攻击范围与【杀】次数上限+${general.dufengBonus}`)
    }
}

/** 清忠（鲁芝）：与目标交换全部手牌 */
/** 进入出牌阶段（独锋等“出牌阶段开始时”技能在此结算） */
/**
 * 从判定阶段开始继续执行回合（用于神速等跳阶段技能）
 * @param skipJudge 是否跳过判定阶段
 * @param skipDraw 是否跳过摸牌阶段
 * @param skipAction 是否跳过出牌阶段
 */
export function continueTurnFromJudge(
    state: GameState,
    skipJudge: boolean,
    extraSkipDraw: boolean,
    extraSkipAction: boolean,
): void {
    const general = getActiveGeneral(state)
    if (!general) return

    // 焰靖（皇甫嵩）：准备阶段结算后从这里消费「本回合下 X 个阶段 / 下回合第 X 个阶段」
    // （自身与目标两笔都在这一步统一转成 skipJudge / skipDraw / skipAction 与弃牌、结束跳过）
    const yanjing = yanjingPhaseSkips(state, general)
    if (yanjing.judge) skipJudge = true
    if (yanjing.draw) extraSkipDraw = true
    if (yanjing.action) extraSkipAction = true
    if (skipJudge) notifyLordJucaiOnSkip(state, general, 'phase')

    // 独断（谋鲁肃）：回合开始时摸牌并重排本回合的阶段
    if (maybeDuduanTurnStart(state)) return
    if (general.duduanPlan) {
        duduanContinue(state, general)
        return
    }

    let skipAction = extraSkipAction
    let skipDraw = extraSkipDraw

    // 持纲（神孙权）：准备阶段技能结束后由此续接时同样改写判定阶段
    if (!skipJudge && maybeChigang(state, general)) return

    // 巧变（张郃）：判定阶段入口询问是否弃一张手牌跳过判定阶段
    if (!skipJudge && maybeQiaobian(state, general, 'judge', { zhanghe_qiaobian_draw_skipAction: skipAction })) {
        return
    }

    // 飞扬（斗地主地主技）：判定阶段开始时弃2张手牌弃置判定区一张牌
    if (!skipJudge && maybeFeiyang(state, general)) return

    // 宗室（刘表）：判定阶段的效果改为重铸一张牌（不结算判定区的延时锦囊）
    if (!skipJudge && maybeZongshiJudge(state, general)) return

    // ── 判定阶段
    if (!skipJudge) {
        state.turnPhase = TurnPhase.JUDGE
        // 贵相（族吴苋）：准备阶段技能结算完由本路径进入判定阶段时，同样要过阶段序数
        if (maybeGuixiang(state, general, 'judge')) return
        const judgeResult = runJudgePhase(state, general)

        if ((state.pendingResponseQueue.length > 0 && state.pendingResponseQueue[0].type === ResponseType.JUDGE_INTERVENE)
            || state.negateWindow) {
            return
        }

        if (judgeResult.skipAction) skipAction = true
        if (judgeResult.skipDraw) skipDraw = true
    }

    finishJudgePhaseAndContinue(state, general, skipAction, skipDraw)
}

/**
 * 准备阶段技能全部完成后，继续推进回合到判定阶段。
 * 由各准备阶段响应 handler（观星、洛神、英魂等）在 shift() 后调用。
 */
/**
 * 巧变（张郃）：各阶段入口询问“弃一张手牌跳过该阶段”。
 * @returns true 表示已压入询问，调用方应直接返回等待响应
 */
/**
 * 知命（谯周）：准备阶段或弃牌阶段结束时摸一张牌，然后可将一张牌置于牌堆顶。
 * 返回 true 表示已入队“置顶”询问，当前流程需等待响应。
 */
export function triggerZhiming(
    state: GameState,
    general: GeneralInstance,
    timing: 'prep' | 'discard',
): boolean {
    if (!general.alive || !hasSkillById(general, 'qiaozhou_zhiming')) return false
    const key = `qiaozhou_zhiming_${timing}`
    if (general.skillsUsedThisTurn.includes(key)) return false
    general.skillsUsedThisTurn.push(key)
    const drawn = drawCards(state, 1)
    general.hand.push(...drawn)
    addLog(state, `【${getGeneralName(general)}】发动【知命】，摸${drawn.length}张牌`)
    if (general.hand.length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'qiaozhou_zhiming_top', skillName: '知命',
            description: '你可以将一张手牌置于牌堆顶（不选则放弃）',
            count: 1, mode: 'top', qiaozhou_zhiming_timing: timing,
        },
    })
    return true
}

/** 星卜（谯周）不大于1：准备阶段弃置一张手牌 */
export function triggerXingbuPrepDiscard(state: GameState, general: GeneralInstance): boolean {
    if ((general.prepDiscardPending ?? 0) <= 0) return false
    general.prepDiscardPending = 0
    addLog(state, `【${getGeneralName(general)}】的【星卜】生效：弃置一张手牌`)
    if (general.hand.length === 0) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'qiaozhou_xingbu_discard', skillName: '星卜',
            description: '弃置一张手牌', count: 1, mode: 'discard',
        },
    })
    return true
}

export function continueFromPrepPhase(state: GameState): void {
    // 队列中还有其他准备阶段技能待处理，不推进
    if (state.pendingResponseQueue.length > 0) return
    // 只在准备阶段调用此函数
    if (state.turnPhase !== TurnPhase.TURN_START) return

    const general = getActiveGeneral(state)
    if (!general) return

    // 宗室（刘表）：回合开始时，可防止本回合造成的伤害、把判定/弃牌阶段改为重铸一张牌
    if (maybeZongshiTurnStart(state, general)) return
    // 星卜（谯周）：准备阶段弃置一张手牌
    if (triggerXingbuPrepDiscard(state, general)) return
    // 知命（谯周）：准备阶段摸一张，然后可置顶一张
    if (triggerZhiming(state, general, 'prep')) return
    // 四论（周不疑）：准备阶段
    if (maybeSilunPrep(state, general)) return
    // 贤膺（秦朗）：准备阶段
    if (maybeXianyingPrep(state, general)) return

    // 神速（夏侯渊）：准备阶段技能结束后，仍需询问神速
    if (hasSkillById(general, 'xiahouyuan_shensu') && !general.skillsUsedThisTurn.includes('xiahouyuan_shensu')) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'xiahouyuan_shensu_1',
                skillName: '神速一',
                description: '跳过判定和摸牌阶段，视为对一名角色使用一张杀',
            },
        })
        return // 等待神速响应，后续由 handler 继续推进回合
    }

    // 飞扬（欢乐成双 4 号位限定技）：准备阶段的询问放在准备工作收尾处
    if (maybeHuanleFeiyang(state, general)) return

    // 说盟（孙乾）/ 偏宠（闪郭照）：准备阶段结束的检查点
    if (maybePianchongPhaseEnd(state, 'prep') || maybeShuomengPhaseEnd(state, 'prep')) return
    // 溃诛（界孙亮）：准备阶段结束时
    runPhaseEndHooks(state)
    if (maybeKuizhuPhaseEnd(state, getActiveGeneral(state))) return

    // 直接进入判定阶段
    continueTurnFromJudge(state, false, false, false)
}

/** 判定阶段：处理判定区延时锦囊（后放先判）
 * 如果有鬼才/缓释可介入，会设置 PendingResponse 中断流程，
 * 后续由 continueJudgePhase 继续结算。
 */
/** 处理一张延时锦囊的判定（递归逻辑拆分，支持中断+继续） */
/**
 * 延时锦囊无懈结算后，继续判定流程。
 * negated=true → 锦囊被无懈，跳过判定，移除该锦囊
 * negated=false → 锦囊未被无懈，正常翻牌判定
 */
/** 从 idx 之后（不含）按座次找下一个存活角色 */
/**
 * 延时锦囊移交（闪电）：按座次找下一个可以接收的角色。
 * 判定区已废除（雄乱）或已有同名延时锦囊的角色不能接收。
 */
/** 结算一张延时锦囊的判定效果 */
/** 截輜（界徐晃·锁定技）：一名其他角色跳过摸牌阶段后，你摸一张牌 */
/** 勤学（界吕蒙·觉醒技）：准备阶段或结束阶段，手牌数减体力值至少为 2 时觉醒 */
/** 手牌或装备区是否有黑色牌 */
/** 判定介入者实际发动的技能名（鬼才 / 鬼道 / 缓释） */
/** 查找可以介入判定的角色（鬼才/缓释/鬼道），从判定者开始逆时针询问，excludeIndices 是已拒绝者的下标列表 */
/**
 * 判定介入处理完成后，继续判定流程
 * 由 handleRespond 的 JUDGE_INTERVENE case 调用
 */
/** 天妒（郭嘉 / 界郭嘉 / 戏志才）：判定牌生效后，可选择获得该牌 */
/** 结束出牌阶段，进入弃牌 */
export function handleEndTurn(
    state: GameState,
    playerId: string
): { error: string } | void {
    const general = getActiveGeneral(state)
    if (!general || general.playerId !== playerId) return { error: '不是你的回合' }
    if (state.turnPhase !== TurnPhase.ACTION) return { error: '当前不是出牌阶段' }

    // 镇舷（志孙权）：出牌阶段结束时，每有一次未使用的重铸次数，失去一个“志”（锁定）
    for (const zx of state.generals) {
        if (!zx.alive) continue
        applyZhenxianPhaseEnd(state, zx)
    }

    // 典财（吕范）：其他角色的出牌阶段结束时，本阶段失去过至少体力值数张牌 → 摸至体力上限并可再次调度
    for (const dc of state.generals) {
        if (!dc.alive || dc === general || !hasSkillById(dc, 'lvfan_diancai')) continue
        const baseline = dc.diancaiPhaseIds
        dc.diancaiPhaseIds = undefined
        if (!baseline) continue
        const current = new Set([
            ...dc.hand.map(c => c.id),
            ...Object.values(dc.equip).filter((c): c is Card => !!c).map(c => c.id),
        ])
        const lost = baseline.filter(id => !current.has(id)).length
        if (lost < dc.hp) continue
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(dc),
            context: {
                skillId: 'lvfan_diancai',
                skillName: '典财',
                description: `你本阶段失去了${lost}张牌：将手牌摸至体力上限（至多摸至五）？`,
            },
        })
        addLog(state, `【${getGeneralName(dc)}】可发动【典财】`)
    }
    if (state.pendingResponseQueue.length > 0) return

    // 燕语（界夏侯氏）：出牌阶段结束时，本阶段失去过至少两张【杀】则令一名男性角色摸两张牌
    if (hasSkillById(general, 'xiahoushi_yanyu') && (general.yanyuLostSlashes ?? 0) >= 2) {
        const yyCandidates = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive && g !== general && getGeneralById(g.generalId)?.gender === 'male')
            .map(({ i }) => i)
        if (yyCandidates.length > 0) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'xiahoushi_yanyu_end',
                    skillName: '燕语',
                    description: '令一名男性角色摸两张牌',
                    candidateIndices: yyCandidates,
                },
            })
            addLog(state, `【${getGeneralName(general)}】可发动【燕语】`)
        }
    }

    // 燕语结算完成后（或放弃）继续弃牌阶段
    if (state.pendingResponseQueue.length > 0) return

    // 精策①（界郭淮）：一名角色的出牌阶段结束时，可摸本回合使用过的牌的类别数张牌
    for (const gc of state.generals) {
        if (!gc.alive || !hasSkillById(gc, 'guohuai_jingce')) continue
        if (gc.skillsUsedThisTurn.includes('guohuai_jingce')) continue
        const guohuai_jingce_count = (gc.jinceCategories ?? []).length
        if (guohuai_jingce_count === 0) continue
        gc.skillsUsedThisTurn.push('guohuai_jingce')
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(gc),
            context: {
                skillId: 'guohuai_jingce',
                skillName: '精策',
                description: `摸${guohuai_jingce_count}张牌（你本回合使用过的牌的类别数）`,
                guohuai_jingce_count,
            },
        })
        addLog(state, `【${getGeneralName(gc)}】可发动【精策】摸${guohuai_jingce_count}张牌`)
    }
    if (state.pendingResponseQueue.length > 0) return

    // 献图（界张松）：此阶段结束时，若其造成的伤害小于你以此法交给其的牌数，你失去1点体力
    for (const xs of state.generals) {
        if (!xs.alive || !hasSkillById(xs, 'zhangsong_xiantu')) continue
        if (xs.xiantuTurn !== state.turnSerial) continue
        if (xs.zhangsong_xiantu_targetIndex !== state.activeGeneralIndex) continue
        const xsGiven = xs.xiantuCount ?? 0
        const xsDamaged = (general.damageDealtThisTurn ?? 0) - (xs.xiantuDamageBaseline ?? 0)
        xs.zhangsong_xiantu_targetIndex = undefined
        xs.xiantuCount = undefined
        xs.xiantuTurn = undefined
        xs.xiantuDamageBaseline = undefined
        if (xsDamaged < xsGiven) {
            addLog(state, `【${getGeneralName(xs)}】【献图】：【${getGeneralName(general)}】本阶段造成${xsDamaged}点伤害，小于交给其的${xsGiven}张牌，失去1点体力`)
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(xs),
                context: {
                    skillId: 'zhangsong_xiantu_cost',
                    skillName: '献图',
                    description: '失去1点体力（献图的代价）',
                    autoExecute: true,
                },
            })
        } else {
            addLog(state, `【${getGeneralName(xs)}】【献图】：【${getGeneralName(general)}】本阶段造成${xsDamaged}点伤害，不小于交给其的${xsGiven}张牌`)
        }
    }
    if (state.pendingResponseQueue.length > 0) return
    if (state.pendingResponseQueue.length > 0) return

    // 说盟（孙乾）/ 偏宠（闪郭照）：出牌阶段结束的检查点放在整条阶段结束链的最后，
    // 免得一句“要不要拼点”把精策 / 献图这些同阶段结束的技能挤掉
    if (maybePianchongPhaseEnd(state, 'action') || maybeShuomengPhaseEnd(state, 'action')) return
    // 溃诛（界孙亮）：出牌阶段结束时
    runPhaseEndHooks(state)
    if (maybeKuizhuPhaseEnd(state, general)) return

    maybeJianlouGain(state)
    enterDiscardPhaseOrSkip(state, general)
}

/**
 * 出牌阶段结束后的弃牌阶段入口：
 * 奋励（朱桓）可跳过弃牌阶段，手牌未超限则直接结束回合
 */
/**
 * 星卜（谯周）为2：跳过弃牌阶段。返回 true 表示已直接结束回合。
 */
/** 燕语结算结束后继续：进入弃牌阶段，手牌未超限则直接结束 */
/** 周旋①结算完成后继续：进入弃牌阶段，手牌未超限则直接结束 */
/** 说盟结算结束后继续结束回合：进入弃牌阶段，手牌未超限则直接结束 */
/**
 * 进入弃牌阶段（唯一重置点：本阶段弃牌计数只在这里清零一次，
 * 分批弃牌过程中不会重复重置）
 */
/** 弃牌处理 */
/**
 * 弃牌阶段收尾：等剩余询问结算、处理叛侵（SP孟获），然后结束回合。
 * 伤逝摸牌后手牌可能超过上限，因此这里不再重复检查手牌上限。
 */
/**
 * 贵相（族吴苋）：本回合第 X 个阶段开始前，将此阶段改为出牌阶段（X 为手牌上限）。
 * 返回 true 表示该阶段已被替换，调用方应直接返回。
 */
/**
 * 结束阶段技能结算（在回合结束前统一处理）。
 * 说明：部分技能按“玩家会同意的最优选择”自动结算，以免打断单机节奏。
 */
/** 泥首（屈晃）：阶段结束时统一结算待交换的手牌 */
/** 骁果结算：目标弃置装备牌（乐进摸一张），否则受到1点伤害；界乐进弃装备时不摸牌 */
export function resolveXiaoguo(state: GameState, yuejin: GeneralInstance, target: GeneralInstance, drawOnEquip = true): void {
    const equipSlot = (['weapon', 'armor', 'plus_horse', 'minus_horse'] as const).find(s => target.equip[s])
    if (equipSlot) {
        const card = target.equip[equipSlot]!
        clearEquipSlot(state, target, equipSlot)
        state.discard.push(card)
        triggerXiaoji(state, target)
        triggerNishou(state, target, card)
        if (!drawOnEquip) {
            addLog(state, `【${getGeneralName(yuejin)}】发动【骁果】，【${getGeneralName(target)}】弃置装备牌`)
            return
        }
        const drawn = drawCards(state, 1)
        yuejin.hand.push(...drawn)
        addLog(state, `【${getGeneralName(yuejin)}】发动【骁果】，【${getGeneralName(target)}】弃置装备牌，乐进摸一张牌`)
        return
    }
    addLog(state, `【${getGeneralName(yuejin)}】发动【骁果】，【${getGeneralName(target)}】须受到1点伤害`)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(yuejin),
        context: {
            skillId: 'yuejin_xiaoguo_apply',
            skillName: '骁果',
            autoExecute: true,
            yuejin_xiaoguo_apply_sourceIndex: state.generals.indexOf(yuejin),
            yuejin_xiaoguo_targetIndex: state.generals.indexOf(target),
        },
    })
}


/**
 * 殿军（SP张翼）：回合结束时受到1点伤害，然后执行一个额外出牌阶段。
 * @returns true 表示已接管本回合的收尾流程
 */
/** 突围（闪张辽）：回合结束时，本回合未受到伤害的目标各获得一张你的手牌。 */
/**
 * 刚鲠（势田丰）：回合结束时比较目标手牌数——为全场最多则田丰摸一张，
 * 否则田丰弃置其区域里的一张牌（交给拆牌询问，由引擎的回合推进收尾）。
 */
/**
 * 飞扬（斗地主地主技）：判定阶段开始时，若判定区有牌，可弃2张手牌再弃置判定区一张牌。
 * @returns true 表示已压入询问，调用方应直接返回等待响应
 */
export function maybeFeiyang(state: GameState, general: GeneralInstance): boolean {
    if (state.mode !== GameMode.DOUDIZHU) return false
    if (!hasSkillById(general, 'doudizhu_feiyang')) return false
    if (general.judgeZone.length === 0) return false
    if (general.hand.length < 2) return false
    if (general.skillsUsedThisTurn.includes('doudizhu_feiyang')) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'doudizhu_feiyang',
            skillName: '飞扬',
            description: '弃置两张手牌，然后弃置自己判定区内的一张牌',
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【飞扬】`)
    return true
}

/** 结束阶段技能结算完毕：队列为空时推进到下一行动单元 */
export function continueEndPhase(state: GameState): void {
    if (state.pendingResponseQueue.length > 0) return
    // 殿军：受伤结算被询问打断，队列清空后补上额外出牌阶段。
    // 这条判定必须放在「是否处于 TURN_END」之前——询问可能是在弃牌阶段/出牌阶段
    // 直接结束时挂起的，回合阶段还没走到收尾。
    const general = getActiveGeneral(state)
    if (general?.dianjunPending) {
        general.dianjunPending = false
        if (general.alive) {
            addLog(state, `【${getGeneralName(general)}】因【殿军】执行一个额外的出牌阶段`)
            beginExtraActionPhase(state, general)
            return
        }
    }
    if (state.turnPhase !== TurnPhase.TURN_END) return
    advanceAfterTurn(state)
}

/**
 * 贵相（族吴苋）：被替换阶段的额外出牌阶段结束，从该阶段的下一个阶段继续。
 * 回合推进是一条调用链（准备 → 判定 → 摸牌 → 出牌 → 弃牌 → 结束），没有可回退的阶段
 * 列表，所以每个被替换的阶段在这里各自显式续接；「跳过该阶段」与「结束本阶段」分开，
 * 否则被替换的摸牌阶段会连正常的出牌阶段也一起吞掉。
 */
export function resumeGuixiangPhase(state: GameState, general: GeneralInstance): void {
    const replaced = general.guixiangResumePhase
    general.guixiangResumePhase = undefined
    if (!replaced || !general.alive) {
    enterDiscardPhaseOrSkip(state, general)
        return
    }
    switch (replaced) {
        case 'prep':
            // 准备阶段被替换：回合初始化已在回合开始时完成，接着就是判定阶段
            resetActionPhaseQuota(state, general)
            startJudgePhase(state)
            return
        case 'judge':
            // 判定阶段被替换：继续摸牌 → 出牌 → 弃牌 → 结束
            resetActionPhaseQuota(state, general)
            finishJudgePhaseAndContinue(state, general, false, false)
            return
        case 'draw':
            // 摸牌阶段被替换：紧接着就是本回合正常的出牌阶段（新阶段重新计出杀次数）
            beginExtraActionPhase(state, general)
            return
        case 'discard':
            // 弃牌阶段被替换：直接进入结束阶段
            finishTurn(state)
            return
        case 'end':
            // 结束阶段被替换：结束阶段技能已结算完，只走收尾
            finishTurnTail(state)
            return
        default:
    enterDiscardPhaseOrSkip(state, general)
    }
}

/** 斗地主：按存活座次轮转；一轮走完则进入新的大回合 */
/** 欢乐成双：按存活座次轮转；一圈走完则进入新的大回合 */
/**
 * 安全推进：回合已进入 TURN_END 且没有待响应/无懈窗口时，说明收尾技能已结算完，
 * 推进到下一个行动单元（或斗地主的下一个座次）。避免收尾技能不带推进导致卡死。
 */
/**
 * 驭衡（神孙权）：回合结束时失去本回合临时获得的技能，摸失去的技能数张牌。
 * 已被帝力提前失去的技能不再重复计数。
 */
/** finishTurn 中推进到下一个行动单元/大回合的收尾部分 */
/**
 * 连破的额外回合询问结束后继续收尾推进。
 * 询问期间回合停在 TURN_END，必须由响应处理器显式接回这里，否则「放弃」会把回合推进吞掉。
 */
// ─────────────────────────────────────────────────────────────
// 工具函数
// ─────────────────────────────────────────────────────────────

/** 手牌数是否为全场最多（并列最多也算，奋励） */
/** 体力值是否为全场最多（并列最多也算，奋励） */
/** 装备区里牌的数量 */
/** 装备区有牌且数量为全场最多（奋励） */
/** 手牌数是否为全场最少（并列最少也算，罪论） */
/** 检查武将是否拥有某技能（含原生技能 + 觉醒后获得的技能） */
export function factionName(f: Faction): string {
    return f === Faction.WARM ? '暖色方' : '冷色方'
}

function suitName(suit: CardSuit): string {
    const map: Record<string, string> = {
        spade: '♠', heart: '♥', club: '♣', diamond: '♦',
    }
    return map[suit] ?? suit
}

/** 良姻②（周妃）：有牌从游戏外（武将牌上等）进入角色手牌区时询问 */
export function triggerLiangyinIn(state: GameState): void {
    for (const ly of state.generals) {
        if (!ly.alive || !hasSkillById(ly, 'zhoufei_liangyin')) continue
        if (ly.skillsUsedThisTurn.includes('zhoufei_liangyin_in')) continue
        // 同一动作里可能既被技能直接调用又被牌区差集命中，已在队列中就不再重复询问
        if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'zhoufei_liangyin_in'
            && p.targetGeneralIndex === state.generals.indexOf(ly))) continue
        const victim = state.generals
            .filter(o => o !== ly && o.alive && o.hand.length < ly.hand.length)
            .sort((a, b) => a.hand.length - b.hand.length)[0]
        if (!victim) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(ly),
            context: {
                skillId: 'zhoufei_liangyin_in',
                skillName: '良姻',
                description: `令【${getGeneralName(victim)}】弃置一张牌`,
                zhoufei_liangyin_victimIndex: state.generals.indexOf(victim),
            },
        })
    }
}


initTurnEndPhase({
    maybePingjian, triggerBifa, triggerDaili, triggerFanshiAwaken, triggerGoude,
    triggerJieliEnd, triggerKuanshi, triggerLizhan, triggerMoshi, triggerNishou,
    triggerPitian, triggerQiluan, triggerShefu, triggerShuliang, triggerXiaoji,
    virtualSlashTargetIndices, triggerLiangyinIn,
})


initTurnJudgePhase({
    beginActionPhase, beginExtraActionPhase, finishJudgePhaseAndContinue,
    askLuoying, checkZhuwei, resolveMoukuiJingAfter,
    maybeXumouJudge,
})


initTurnDiscardPhase({
    finishTurn,
    askLuoying,
    cardKeepValue,
    checkTuntian,
    expireBolan,
    expirePingjian,
    markCardStateBaseline,
    maybeShanduanPhase,
    maybeTianfengSijian,
    maybeXiongjinDiscardPhase,
    maybeZhuri,
    maybeZongxuan,
    startLipanBackfirePhase,
    triggerGuanwei,
    triggerJiangJieDiscard,
    triggerJianzhuanPhaseEnd,
    triggerJueTu,
    triggerShenduan,
    triggerTunchu,
    triggerXuanfeng,
    triggerYongsiDiscard,
    resolveNishouPendingSwap,
    resumeGuixiangPhase,
})


initTurnActionPhase({
    loseHp,
    maybeBolanActionPhasePrompt,
    maybeMingfangAction,
    maybeShanduanPhase,
    maybeTongxie,
    maybeXiongjinActionStart,
    maybeZhuri,
    maybeLiyanFuhanStart,
    performSkillJudge,
    triggerMeibu,
    triggerMumu,
    triggerQingzheng,
    triggerShanjia,
    triggerXiashu,
    triggerZhendu,
})


initTurnPhaseFlow({
    finishTurn,
    maybeHongyuan,
    maybeShanduanPhase,
    maybeZhuri,
    triggerShuliangDraw,
})


initTurnStartPhase({
    advanceAfterTurn,
    maybeFeiyang,
    triggerXingbuPrepDiscard,
    triggerZhiming,
    triggerLiangyinIn,
    askLuoying,
    expireTongxieMarks,
    grantJilue,
    maybeMingfangTurnStart,
    maybeSilunPrep,
    maybeSunquanShenDianli,
    maybeXianyingPrep,
    refillYingmenVisitors,
    resolveLuoshenJudge,
    triggerBifaTurnStart,
    triggerFensi,
    triggerMuyinTurnStart,
    triggerXianfuChoose,
    triggerYonglueQueue,
    expireXuehenCards,
})


initTurnAdvance({
    startNewRound,
    factionName,
    maybeFeiyang,
    expirePingjian,
    maybeZhuri,
    syncCardState,
})


/**
 * 说盟（孙乾）：询问结算完后，按检查点回到对应阶段的流程。
 * 各分支重入该阶段结束时的函数；shuomengSnapshotPhase 保证同一阶段只评估一次，
 * 因此重入不会重复询问。
 */
export function resumeShuomengPhase(
    state: GameState,
    resume?: string,
    extra: { skipAction?: boolean; skipDraw?: boolean } = {},
): void {
    const general = getActiveGeneral(state)
    if (!general) return
    switch (resume) {
        case 'prep':
            return continueFromPrepPhase(state)
        case 'judge':
            return finishJudgePhaseAndContinue(state, general, !!extra.skipAction, !!extra.skipDraw)
        case 'draw':
            return finishDrawPhaseTail(state, general, !!extra.skipAction)
        case 'action':
            return proceedAfterShuomeng(state)
        case 'discard':
            return finishDiscardPhaseTail(state)
        case 'end':
            return finishTurnTail(state)
        default:
            // 没带续接标签（早期存档 / 直调）按出牌阶段结束处理
            return proceedAfterShuomeng(state)
    }
}

initTurnFinish({
    triggerLiangyinIn,
    triggerZhiming,
    expireBolan,
    maybeJianbaiEnd,
    maybeJinjinReturn,
    maybeMingfangEndPindian,
    maybeShijiEnd,
    maybeXianyingEnd,
    maybeZhuri,
    restoreChuanwu,
    triggerChumingTurnEnd,
    triggerGaoshi,
    triggerJianjiTurnEnd,
    triggerKuduDraw,
    triggerLipanTurnEnd,
    triggerZhimeng,
})



