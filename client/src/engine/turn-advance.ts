/**
 * 行动单元推进与回合间续接：单元选择执行、特殊插入行动、回合/大回合切换、
 * 停滞回合的续接（resumeStalledTurn）与跨模式（斗地主/欢乐成双）的座位推进。
 *
 * 与保留的公共入口（startNewRound / chooseActionUnit /
 * finishTurn）只有单向调用；注入项共 6 个。
 */
import {
    ActionUnitType,
    Faction,
    GameMode,
    GameState,
    GeneralInstance,
    ResponseType,
    SeatRole,
    TurnPhase,
    isSpireVariant,
} from 'sgsoffline-shared'
import { addLog, getActiveGeneral, getAttackRange } from './game-state'
import { cardFullName } from './card-utils'
import { drawCards } from './deck'
import { getGeneralName } from './generals'
import { generalHasSkill as hasSkillById } from './skill-state'
import { randomInt } from './rng'
import { dealDamage } from './game-actions/damage'
import { flushCentralZone } from './game-actions/base'
import { beginActionPhase, beginExtraActionPhase } from './turn-action-phase'
import { finishJudgePhaseAndContinue } from './turn-phase-flow'
import { runTurnStart } from './turn-start-phase'
import { resolveNishouSwaps } from './turn-discard-phase'
import { maybeLvbosheQingjunTurnEnd } from './game-actions/lvboshe-skills'
import { takeDongyunXingBishiExtraTurn } from './game-actions/xing-dongyun-huangzhong-zhangrang-skills'
import { beginQueuedShensuExtraTurn, maybeShensuTurnEnd } from './game-actions/xiahouyuan-sp-skills'
import { consumeFangquanDraw, maybeDongzhaoYingjia } from './game-actions/dongzhao-skills'
import { maybeTangzhouXieji } from './game-actions/tangzhou-skills'
import { bumpLandlordRound, nextLandlordSeat } from '../modes/FightTheLandlord/landlord-turn'
import { bumpPairRound, nextPairSeat } from '../modes/HappyPair/pair-turn'
import { bumpFourRound, nextFourSeat } from '../modes/FourVFour/four-turn'
import { bumpRogueRound, nextRogueSeat } from '../modes/Roguelike/rogue-turn'
import { bumpTdRound, isTdBattle, nextTdSeat } from '../modes/TowerDefense/td-turn'
import { duduanContinue } from './turn-duduan'
import { continueYangyiQueues } from './game-actions/yangyi-skills'
import { runFourStartOfGame } from '../modes/FourVFour/four-start'
import { advanceBloodyBattleTurn, finishBloodyAbortedTurn } from '../modes/BloodyBattle/bloody-turn'

export interface TurnAdvanceDeps {
    startNewRound: typeof import('./turn-manager').startNewRound
    factionName: typeof import('./turn-manager').factionName
    maybeFeiyang: typeof import('./turn-manager').maybeFeiyang
    expirePingjian: typeof import('./game-actions/index').expirePingjian
    maybeZhuri: typeof import('./game-actions/skill-core').maybeZhuri
    syncCardState: typeof import('./game-actions/skill-core').syncCardState
}

let startNewRound: TurnAdvanceDeps['startNewRound']
let factionName: TurnAdvanceDeps['factionName']
let maybeFeiyang: TurnAdvanceDeps['maybeFeiyang']
let expirePingjian: TurnAdvanceDeps['expirePingjian']
let maybeZhuri: TurnAdvanceDeps['maybeZhuri']
let syncCardState: TurnAdvanceDeps['syncCardState']

export function initTurnAdvance(deps: TurnAdvanceDeps): void {
    startNewRound = deps.startNewRound
    factionName = deps.factionName
    maybeFeiyang = deps.maybeFeiyang
    expirePingjian = deps.expirePingjian
    maybeZhuri = deps.maybeZhuri
    syncCardState = deps.syncCardState
}

export function executeCurrentStep(state: GameState): void {
    const rs = state.roundState
    const secondMover = rs.firstMover === Faction.WARM ? Faction.COOL : Faction.WARM

    let faction: Faction
    let unit: ActionUnitType
    let flankOrder: number[] | undefined

    switch (rs.currentActionStep) {
        case 1:
            faction = rs.firstMover
            unit = rs.firstMoverChoice!
            flankOrder = rs.firstMoverFlankOrder
            break
        case 3:
            faction = secondMover
            unit = rs.secondMoverChoice!
            flankOrder = rs.secondMoverFlankOrder
            break
        case 4:
            faction = rs.firstMover
            unit = rs.firstMoverChoice === ActionUnitType.COMMANDER
                ? ActionUnitType.FLANKS : ActionUnitType.COMMANDER
            flankOrder = rs.firstMoverFlankOrder
            break
        case 5:
            faction = secondMover
            unit = rs.secondMoverChoice === ActionUnitType.COMMANDER
                ? ActionUnitType.FLANKS : ActionUnitType.COMMANDER
            flankOrder = rs.secondMoverFlankOrder
            break
        default:
            // 所有步骤执行完毕
            startNewRound(state)
            return
    }

    // 如果该单元没有存活角色，直接跳过
    const candidates = getUnitCandidates(state, faction, unit, flankOrder)
    if (candidates.length === 0) {
        advanceStep(state)
        return
    }

    // step 4/5 的边锋行动：如果有多个存活边锋且没有 flankOrder，需要让用户选择顺序
    if ((rs.currentActionStep === 4 || rs.currentActionStep === 5) && unit === ActionUnitType.FLANKS) {
        const aliveFlanks = state.generals.filter(
            g => g.faction === faction &&
                (g.seatRole === SeatRole.FLANK_A || g.seatRole === SeatRole.FLANK_B) &&
                g.alive
        )
        if (aliveFlanks.length > 1 && !flankOrder) {
            // 暂停，等待用户选择边锋顺序
            state.activePlayerFaction = faction
            state.currentActionUnit = undefined
            state.activeGeneralIndex = -1
            addLog(state, `${factionName(faction)}请选择边锋行动顺序`)
            return
        }
    }

    state.activePlayerFaction = faction
    state.currentActionUnit = unit
    state.activeGeneralIndex = state.generals.indexOf(candidates[0])

    addLog(state, `${factionName(faction)}的${unit === ActionUnitType.COMMANDER ? '主帅' : '边锋'}行动`)
    runTurnStart(state)
}

export function advanceStep(state: GameState): void {
    const rs = state.roundState

    if (rs.currentActionStep === 1) {
        // 先手第一单元结束 → 等待后手选择
        rs.currentActionStep = 2
        const secondMover = rs.firstMover === Faction.WARM ? Faction.COOL : Faction.WARM
        state.activePlayerFaction = secondMover
        state.currentActionUnit = undefined
        state.activeGeneralIndex = -1
        addLog(state, `${factionName(secondMover)}请选择行动单元`)
        return
    }

    // 其他步骤直接递进
    rs.currentActionStep++
    executeCurrentStep(state)
}

export function takeSpecialAction(state: GameState): boolean {
    const rules = state.specialActions
    if (!rules || rules.length === 0) return false
    const ending = state.generals[state.activeGeneralIndex]
    if (!ending) return false
    for (const rule of rules) {
        if (rule.limit !== undefined && rule.used >= rule.limit) continue
        if (ending.faction !== rule.afterFaction) continue
        if (rule.actorIndex === state.activeGeneralIndex) continue
        const actor = state.generals[rule.actorIndex]
        if (!actor?.alive) continue
        rule.counter++
        if (rule.counter < rule.every) continue
        rule.counter = 0
        rule.used++
        addLog(state, `【特殊行动】【${getGeneralName(actor)}】插入行动（第 ${rule.used} 次）`)
        // 记录触发插入的常规座次，插入行动结束后从这里继续
        rule.returnIndex = state.activeGeneralIndex
        state.activePlayerFaction = actor.faction
        state.activeGeneralIndex = rule.actorIndex
        runTurnStart(state)
        return true
    }
    return false
}

export function restoreAfterSpecialAction(state: GameState): void {
    const rules = state.specialActions
    if (!rules || rules.length === 0) return
    const rule = rules.find(r => r.actorIndex === state.activeGeneralIndex)
    if (rule) {
        state.activePlayerFaction = rule.afterFaction
        if (isSpireVariant(state.variant) && rule.returnIndex !== undefined) {
            state.activeGeneralIndex = rule.returnIndex
            rule.returnIndex = undefined
        }
    }
}

export function specialExcludedSeats(state: GameState): Set<number> {
    const out = new Set<number>()
    for (const rule of state.specialActions ?? []) {
        if (rule.excludeFromSeats) out.add(rule.actorIndex)
    }
    return out
}

export function getUnitCandidates(
    state: GameState,
    faction: Faction,
    unit: ActionUnitType,
    flankOrder?: number[]
): GeneralInstance[] {
    const excluded = specialExcludedSeats(state)
    if (unit === ActionUnitType.COMMANDER) {
        return state.generals.filter(
            g => g.faction === faction && g.seatRole === SeatRole.COMMANDER && g.alive && !g.hasActed
                && !excluded.has(state.generals.indexOf(g))
        )
    }

    const flanks = state.generals.filter(
        g => g.faction === faction &&
            (g.seatRole === SeatRole.FLANK_A || g.seatRole === SeatRole.FLANK_B) &&
            g.alive && !g.hasActed &&
            !excluded.has(state.generals.indexOf(g))
    )

    if (flankOrder && flankOrder.length > 0) {
        flanks.sort((a, b) => {
            const ai = flankOrder.indexOf(state.generals.indexOf(a))
            const bi = flankOrder.indexOf(state.generals.indexOf(b))
            return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi)
        })
    }

    return flanks
}

export function advanceAfterTurn(state: GameState): void {
    // 独断（谋鲁肃）：本回合还有被换到后面的阶段没跑完时，先续跑计划而不是切到下一名角色
    const duduanOwner = state.generals[state.activeGeneralIndex]
    if (duduanOwner?.alive && duduanOwner.duduanPlan) {
        duduanContinue(state, duduanOwner)
        return
    }
    // 回合切换前按“当前回合角色”补一次失去牌检测：弃牌阶段的弃牌就发生在这之前，
    // 等下一回合的界面刷新再检测会把回合内的失去牌误判成回合外（屯田等技能依赖这个归属）
    syncCardState(state, state.activeGeneralIndex)
    // 回合完全结束：本回合中央区（使用/打出/弃置/判定离场）的牌归入弃牌堆
    flushCentralZone(state)
    // 评荐（许劭）：回合结束，失去此时机获得的技能
    const endingGeneral = state.generals[state.activeGeneralIndex]
    if (endingGeneral) {
        resolveNishouSwaps(state)
        if (endingGeneral.alive) maybeZhuri(state, endingGeneral, true)
        expirePingjian(state, endingGeneral, 'end')
        expireYuheng(state, endingGeneral)
        // 圣质（神孙权）：未使用的“下一张牌”加成只在获得它的回合有效
        endingGeneral.shengzhiNext = undefined
    }
    // 泄机（唐周）：每回合结束后，依次执行前两个可完全执行项（可能依次触发两次询问）
    if (maybeTangzhouXieji(state)) return
    // 连破（神司马懿）：本回合杀死过角色 → 询问是否执行一个额外回合。
    // 标记先清掉，避免拒绝后再次进入本分支形成重复询问。
    for (const lp of state.generals) {
        if (!lp.alive || !hasSkillById(lp, 'simayi_shen_lianpo')) continue
        if (lp.lianpoKillTurn === undefined || lp.lianpoKillTurn !== state.turnSerial) continue
        lp.lianpoKillTurn = undefined
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(lp),
            context: {
                skillId: 'simayi_shen_lianpo', skillName: '连破',
                description: '你可以执行一个额外的回合',
            },
        })
        addLog(state, `【${getGeneralName(lp)}】【连破】本回合杀死过角色，可执行一个额外的回合`)
        return
    }
    // 神速（SP夏侯渊）：每轮开始时答应的额外回合，放在本轮首个正常回合结束后执行；
    // 该额外回合结束时翻面，同样在这里收尾
    if (beginQueuedShensuExtraTurn(state)) {
        runTurnStart(state)
        return
    }
    maybeShensuTurnEnd(state)
    // 请君（吕伯奢）：额外回合结束时移去所有“伏兵”，未于该回合受到伤害的“设伏”角色
    // 各视为对其使用一张【杀】；有【杀】要结算时先停在这里，队列清空后会再进本函数
    if (maybeLvbosheQingjunTurnEnd(state)) return
    // 迎驾（董昭）：一名角色的回合结束后，本回合用过至少两张同名锦囊牌则可令一名角色执行额外回合
    if (maybeDongzhaoYingjia(state)) return
    resumeAdvanceAfterTurn(state)
}

export function resumeAdvanceAfterTurn(state: GameState): void {
    // 模式自定义的特殊行动：插入行动优先于常规座次
    if (takeSpecialAction(state)) return
    restoreAfterSpecialAction(state)
    // 苦渡（族杨众）：目标以此法获得最后一张牌后，执行一个额外回合
    for (const kd of state.generals) {
        if (kd.kuduExtraTurn === undefined) continue
        const kuduIdx = kd.kuduExtraTurn
        kd.kuduExtraTurn = undefined
        const kuduExtra = state.generals[kuduIdx]
        if (kuduExtra?.alive) {
            addLog(state, `【${getGeneralName(kuduExtra)}】因【苦渡】执行一个额外回合`)
            state.activeGeneralIndex = kuduIdx
            runTurnStart(state)
            return
        }
    }
    // 弼士（星董允）：手牌数与体力值相等时于此回合结束后执行额外出牌阶段
    {
        const bishiIdx = takeDongyunXingBishiExtraTurn(state)
        if (bishiIdx !== undefined) {
            state.activeGeneralIndex = bishiIdx
            runTurnStart(state)
            return
        }
    }
    // 灭虢（闪周瑜）：额定回合结束后执行额外回合（不能对其指定角色使用牌）
    for (let mi = 0; mi < state.generals.length; mi++) {
        const mg = state.generals[mi]
        if (!mg?.zhouyuShanMieguoPendingExtra) continue
        mg.zhouyuShanMieguoPendingExtra = false
        if (!mg.alive) continue
        mg.zhouyuShanMieguoExtraActive = true
        mg.zhouyuShanMieguoCardUsed = false
        addLog(state, `【${getGeneralName(mg)}】因【灭虢】执行一个额外回合`)
        state.activeGeneralIndex = mi
        runTurnStart(state)
        return
    }
    // 蜕骨（闪司马懿）：本回合因翻面被跳过 → 执行一个额外回合
    if (state.tuiguExtraTurnIdx !== undefined) {
        const tuiguIdx = state.tuiguExtraTurnIdx
        state.tuiguExtraTurnIdx = undefined
        const tuiguExtra = state.generals[tuiguIdx]
        if (tuiguExtra?.alive) {
            addLog(state, `【${getGeneralName(tuiguExtra)}】因【蜕骨】执行一个额外回合`)
            state.activeGeneralIndex = tuiguIdx
            runTurnStart(state)
            return
        }
    }
    // 神速（SP夏侯渊）：每轮开始时答应的额外回合，放在本轮首个正常回合结束后执行
    if (beginQueuedShensuExtraTurn(state)) {
        runTurnStart(state)
        return
    }
    // 诏图（曹芳）：本回合结束后，目标执行手牌上限-2的额外回合
    if (state.zhaotuExtraFor !== undefined) {
        const ztIdx = state.zhaotuExtraFor
        state.zhaotuExtraFor = undefined
        const ztExtra = state.generals[ztIdx]
        if (ztExtra?.alive) {
            ztExtra.zhaotuPenaltyPending = true
            addLog(state, `【${getGeneralName(ztExtra)}】因【诏图】执行一个手牌上限-2的额外回合`)
            state.activeGeneralIndex = ztIdx
            runTurnStart(state)
            return
        }
    }
    // 泄机（唐周）：本回合结束后由唐周执行一个额外回合
    if (state.tangzhouXiejiExtraFor !== undefined) {
        const xiejiIdx = state.tangzhouXiejiExtraFor
        state.tangzhouXiejiExtraFor = undefined
        const xiejiExtra = state.generals[xiejiIdx]
        if (xiejiExtra?.alive) {
            addLog(state, `【${getGeneralName(xiejiExtra)}】因【泄机】执行一个额外回合`)
            state.activeGeneralIndex = xiejiIdx
            runTurnStart(state)
            return
        }
    }
    // 放权（刘禅）：本回合结束后，令一名其他角色执行一个额外回合
    if (state.fangquanFor !== undefined) {
        const extraIdx = state.fangquanFor
        state.fangquanFor = undefined
        const extra = state.generals[extraIdx]
        if (extra?.alive) {
            addLog(state, `【${getGeneralName(extra)}】因【${state.fangquanLabel ?? '放权'}】执行一个额外回合`)
            // 迎驾：额外回合开始时其先摸两张牌
            consumeFangquanDraw(state, extra)
            state.fangquanLabel = undefined
            state.activeGeneralIndex = extraIdx
            runTurnStart(state)
            return
        }
        // 额外回合的角色已阵亡：迎驾的摸牌一并作废，防止漏给下一个额外回合
        state.fangquanDraw = undefined
    }

    // 塔防：沿用 roguelike 的既有特判，但座次改由速度接管
    if (isSpireVariant(state.variant) && isTdBattle(state)) {
        advanceTowerDefenseTurn(state)
        return
    }

    // 爬塔：没有行动单元，按存活座次逆时针逐个行动
    if (isSpireVariant(state.variant)) {
        advanceRoguelikeTurn(state)
        return
    }

    // 斗地主：不按行动单元轮转，按 1→2→3 号位依次各走一个完整回合
    if (state.mode === GameMode.DOUDIZHU) {
        advanceLandlordTurn(state)
        return
    }

    // 欢乐成双：不按行动单元轮转，按 1→2→3→4 号位依次各走一个完整回合
    if (state.mode === GameMode.HUANLE_SHUANG) {
        advancePairTurn(state)
        return
    }

    // 4v4：不按行动单元轮转，按 1→8 号位依次各走一个完整回合
    if (state.mode === GameMode.FOUR_VS_FOUR) {
        advanceFourTurn(state)
        return
    }

    // 血战到底：双方交替从未行动角色中选角；额外回合结束后仍回到原选角方次
    if (state.mode === GameMode.BLOODY_BATTLE) {
        advanceBloodyBattleTurn(state)
        return
    }

    const faction = state.activePlayerFaction
    const unit = state.currentActionUnit!

    // 边锋行动单元：检查还有无未行动的边锋
    if (unit === ActionUnitType.FLANKS) {
        const rs = state.roundState
        const flankOrder =
            rs.currentActionStep === 1 ? rs.firstMoverFlankOrder :
                rs.currentActionStep === 3 ? rs.secondMoverFlankOrder :
                    undefined

        const nexts = getUnitCandidates(state, faction, unit, flankOrder)
        if (nexts.length > 0) {
            state.activeGeneralIndex = state.generals.indexOf(nexts[0])
            runTurnStart(state)
            return
        }
    }

    // 行动单元结束，推进到下一步
    advanceStep(state)
}

export function resumeStalledTurn(state: GameState): boolean {
    if (state.phase !== 'playing') return false
    if (state.pendingResponseQueue.length > 0) return false
    if (state.negateWindow) return false
    // 血战到底：行动角色在自己的回合内阵亡且替补已完成 → 中止原回合，转下一次选角
    if (state.mode === GameMode.BLOODY_BATTLE && state.bloodyBattle?.turnAbortedByDeath) {
        finishBloodyAbortedTurn(state)
        return true
    }
    const general = getActiveGeneral(state)
    if (!general) return false
    // 角色在自己的回合内阵亡：其回合立即结束，跳完剩余阶段直接进入回合收尾
    if (!general.alive) {
        advanceAfterTurn(state)
        return true
    }
    // 4v4 开局先等 7/8 号位置换手牌，再补跑全部“游戏开始时”钩子与准备阶段
    if (state.mode === GameMode.FOUR_VS_FOUR && state.fourSetupResume) {
        state.fourSetupResume = false
        runFourStartOfGame(state)
        return true
    }
    // 开局被“游戏开始时”技能（藏拙等）的询问挡住，结算完要补跑准备阶段
    if (state.turnPhase === TurnPhase.TURN_START && state.turnStartResume) {
        state.turnStartResume = false
        runTurnStart(state)
        return true
    }
    // 摸牌阶段被技能的出牌/伤害结算打断后没有回到回合流程（如眩惑令他人出杀）：
    // 队列为空说明没有待结算项，直接进入出牌阶段，避免回合永久停在 DRAW
    if (state.turnPhase === TurnPhase.DRAW) {
        beginActionPhase(state, general)
        return true
    }
    // 判定阶段被别的牌的结算打断（如离叛的【决斗】结算完、放逐选完目标）后，
    // 没有任何 handler 会回头续接判定流程，回合就永久停在 JUDGE。正常流程里
    // runJudgePhase → finishJudgePhaseAndContinue 是同步跑完的，所以停在这里且
    // 队列为空必定是被打断：按判定阶段已结束处理，继续推进到摸牌/出牌阶段。
    if (state.turnPhase === TurnPhase.JUDGE) {
        finishJudgePhaseAndContinue(state, general, false, false)
        return true
    }
    // 殿军的伤害询问（亢锐 / 濒死救援）结算完：队列已空，补上额外出牌阶段。
    // 必须在下面的 TURN_END 分支之前处理，否则会直接把回合推进掉、额外阶段永远拿不到。
    if (general.dianjunPending) {
        general.dianjunPending = false
        if (general.alive) {
            addLog(state, `【${getGeneralName(general)}】因【殿军】执行一个额外的出牌阶段`)
            beginExtraActionPhase(state, general)
            return true
        }
    }
    if (state.turnPhase !== TurnPhase.TURN_END) return false
    // 狷狭（杨仪）：结束阶段的「依次使用多张虚拟锦囊 / 欠账【杀】」是自定义队列，
    // 询问清空后由这里推进一步，否则一张结算完就停在 TURN_END 不会再往下用。
    if (continueYangyiQueues(state)) return true
    advanceAfterTurn(state)
    return true
}

export function expireYuheng(state: GameState, general: GeneralInstance): void {
    const granted = general.yuhengSkills
    if (!granted || granted.length === 0) return
    let lost = 0
    for (const id of granted) {
        if ((general.acquiredSkills ?? []).includes(id)) {
            general.acquiredSkills = general.acquiredSkills.filter(s => s !== id)
            lost++
        }
    }
    general.yuhengSkills = undefined
    if (lost > 0 && general.alive) {
        const drawn = drawCards(state, lost)
        general.hand.push(...drawn)
        addLog(state, `【${getGeneralName(general)}】【驭衡】失去${lost}个临时技能，摸${drawn.length}张牌`)
    }
}

export function advanceLandlordTurn(state: GameState): void {
    const seat = nextLandlordSeat(state)
    if (!seat) return
    if (seat.wrapped) bumpLandlordRound(state)
    const next = state.generals[seat.index]
    if (!next?.alive) return
    state.activeGeneralIndex = seat.index
    state.activePlayerFaction = next.faction
    state.currentActionUnit = undefined
    // 轮初钩子可能压入询问：先挂起，队列清空后由 resumeStalledTurn 补跑准备阶段
    if (state.pendingResponseQueue.length > 0) {
        state.turnPhase = TurnPhase.TURN_START
        state.turnStartResume = true
        return
    }
    runTurnStart(state)
}

export function advancePairTurn(state: GameState): void {
    const seat = nextPairSeat(state)
    if (!seat) return
    if (seat.wrapped) bumpPairRound(state)
    const next = state.generals[seat.index]
    if (!next?.alive) return
    state.activeGeneralIndex = seat.index
    state.activePlayerFaction = next.faction
    state.currentActionUnit = undefined
    // 轮初钩子可能压入询问：先挂起，队列清空后由 resumeStalledTurn 补跑准备阶段
    if (state.pendingResponseQueue.length > 0) {
        state.turnPhase = TurnPhase.TURN_START
        state.turnStartResume = true
        return
    }
    runTurnStart(state)
}

export function advanceFourTurn(state: GameState): void {
    const seat = nextFourSeat(state)
    if (!seat) return
    if (seat.wrapped) bumpFourRound(state)
    const next = state.generals[seat.index]
    if (!next?.alive) return
    state.activeGeneralIndex = seat.index
    state.activePlayerFaction = next.faction
    state.currentActionUnit = undefined
    // 轮末 / 轮初钩子可能压入询问（如【迂志】轮末选项、【传舆】/【呈策】轮初询问）：
    // 先把下一位行动者记好并挂起，待队列清空后由 resumeStalledTurn 补跑准备阶段
    if (state.pendingResponseQueue.length > 0) {
        state.turnPhase = TurnPhase.TURN_START
        state.turnStartResume = true
        return
    }
    runTurnStart(state)
}

export function advanceRoguelikeTurn(state: GameState): void {
    const seat = nextRogueSeat(state, specialExcludedSeats(state))
    if (!seat) return
    if (seat.wrapped) bumpRogueRound(state)
    const next = state.generals[seat.index]
    if (!next?.alive) return
    state.activeGeneralIndex = seat.index
    state.activePlayerFaction = next.faction
    state.currentActionUnit = undefined
    // 爬塔不使用统率三军的行动单元步骤
    // 轮末 / 轮初钩子可能压入询问（如【迂志】轮末选项、【传舆】/【呈策】轮初询问）：
    // 先把下一位行动者记好并挂起，待队列清空后由 resumeStalledTurn 补跑准备阶段
    if (state.pendingResponseQueue.length > 0) {
        state.turnPhase = TurnPhase.TURN_START
        state.turnStartResume = true
        return
    }
    runTurnStart(state)
}

/** 塔防：按速度座次推进（同速星级高者先 → 我方先 → 登场顺序） */
export function advanceTowerDefenseTurn(state: GameState): void {
    const seat = nextTdSeat(state, specialExcludedSeats(state))
    if (!seat) return
    if (seat.wrapped) bumpTdRound(state)
    const next = state.generals[seat.index]
    if (!next?.alive) return
    state.activeGeneralIndex = seat.index
    state.activePlayerFaction = next.faction
    state.currentActionUnit = undefined
    // 轮末 / 轮初钩子可能压入询问：先把下一位行动者记好并挂起，待队列清空后由 resumeStalledTurn 补跑准备阶段
    if (state.pendingResponseQueue.length > 0) {
        state.turnPhase = TurnPhase.TURN_START
        state.turnStartResume = true
        return
    }
    runTurnStart(state)
}

export function triggerDianjun(state: GameState, general: GeneralInstance): boolean {
    if (!hasSkillById(general, 'zhangyi_sp_dianjun')) return false
    if (general.dianjunTurn === state.turnSerial) return false
    general.dianjunTurn = state.turnSerial
    // 殿军是「回合结束时」的技能，但 finishTurn 在把回合标记为 TURN_END 之前就会调用它
    // （出牌阶段直接结束、弃牌阶段手牌未超限等路径）。伤害若压入询问，额外出牌阶段要等
    // 队列清空后才补，而 continueEndPhase / resumeStalledTurn 都以 TURN_END 为接力条件，
    // 不先标记就会把额外阶段丢掉——SP张翼因此整回合只能出一刀。
    state.turnPhase = TurnPhase.TURN_END
    addLog(state, `【${getGeneralName(general)}】发动【殿军】，受到1点伤害`)
    dealDamage(state, null, general, 1)
    // 伤害结算被濒死/受伤技能询问打断：等队列清空后由 continueEndPhase 补上额外出牌阶段
    if (state.pendingResponseQueue.length > 0 || state.negateWindow) {
        general.dianjunPending = true
        return true
    }
    if (!general.alive) return true
    addLog(state, `【${getGeneralName(general)}】因【殿军】执行一个额外的出牌阶段`)
    beginExtraActionPhase(state, general)
    return true
}

export function triggerTuweiReturn(state: GameState, general: GeneralInstance): void {
    const targets = general.tuweiTargets
    general.tuweiTargets = undefined
    if (!targets || targets.length === 0) return
    for (const idx of targets) {
        const target = state.generals[idx]
        if (!target?.alive || target === general) continue
        if ((target.damageTakenThisTurn ?? 0) > 0) continue
        if (general.hand.length === 0) break
        const card = general.hand.splice(randomInt(general.hand.length), 1)[0]
        target.hand.push(card)
        addLog(state, `【${getGeneralName(general)}】【突围】将${cardFullName(card)}交给【${getGeneralName(target)}】`)
    }
}

export function maybeTianfengGanggengEnd(state: GameState): void {
    for (const owner of state.generals) {
        const tgtIdx = owner.ganggengTargetIndex
        if (tgtIdx === undefined) continue
        const sameTurn = owner.ganggengTurn === state.turnSerial
        owner.ganggengTargetIndex = undefined
        owner.ganggengTurn = undefined
        if (!sameTurn || !owner.alive) continue
        const target = state.generals[tgtIdx]
        if (!target?.alive) continue
        const maxHand = Math.max(...state.generals.filter(g => g.alive).map(g => g.hand.length))
        if (target.hand.length >= maxHand) {
            const drawn = drawCards(state, 1)
            owner.hand.push(...drawn)
            addLog(state, `【${getGeneralName(owner)}】【刚鲠】【${getGeneralName(target)}】手牌数为全场最多，摸${drawn.length}张牌`)
        } else if (target.hand.length > 0 || target.judgeZone.length > 0
            || Object.values(target.equip).some(c => !!c)) {
            state.pendingResponseQueue.unshift({
                type: ResponseType.TRICK_TARGET_CARD_PICK,
                targetGeneralIndex: state.generals.indexOf(owner),
                context: {
                    trickType: 'dismantle',
                    label: '刚鲠',
                    targetIndex: tgtIdx,
                },
            })
            addLog(state, `【${getGeneralName(owner)}】【刚鲠】【${getGeneralName(target)}】手牌数不为全场最多，弃置其区域里的一张牌`)
        }
    }
}

