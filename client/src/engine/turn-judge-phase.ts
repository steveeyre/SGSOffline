import { enterDiscardPile } from './game-actions/card-loss-hooks'
import { extraJudgeSuit, noteJudgeFinishedHooks } from './game-actions/judge-extra-hooks'
/**
 * 判定阶段：发起判定、延时锦囊逐个结算、改判介入者挑选与判定结果分支。
 *
 * 这一组互相调用（startJudgePhase → runJudgePhase →
 * processNextJudge → resolveJudge → continueJudgePhase），但与回合推进主干只有
 * 两个交接点（beginActionPhase / finishJudgePhaseAndContinue），由
 * initTurnJudgePhase(deps) 注入；结算原语（askLuoying / checkZhuwei /
 * resolveMoukuiJingAfter）同样只能注入，dealDamage 从 game-actions/damage 直接 import。
 */
import {
    Card,
    CardSuit,
    GameState,
    GeneralInstance,
    ResponseType,
    TrickCardName,
    TurnPhase,
} from 'sgsoffline-shared'
import { addFx, addLog, getActiveGeneral, getHandLimit } from './game-state'
import { anyoneHasNegate, cardFullName, isBlackCard } from './card-utils'
import { ensureDeck } from './deck'
import { getGeneralById, getGeneralName } from './generals'
import { generalHasSkill as hasSkillById } from './skill-state'
import { dealDamage } from './game-actions/damage'
import { hongyanSuit, markCentralCard } from './game-actions/base'
import { maybeZhurongMouYalian } from './game-actions/wangyun-zu-skills'

export interface TurnJudgePhaseDeps {
    beginActionPhase: (state: GameState, general: GeneralInstance) => void
    beginExtraActionPhase: (state: GameState, general: GeneralInstance) => void
    finishJudgePhaseAndContinue: (state: GameState, general: GeneralInstance, skipAction: boolean, skipDraw: boolean) => void
    /** 蓄谋（SP司马懿 / 王必）：判定阶段入口处理蓄谋牌，返回 true 表示已排队等回答 */
    maybeXumouJudge?: (state: GameState, general: GeneralInstance) => boolean
    askLuoying: (state: GameState, ...args: any[]) => any
    checkZhuwei: (state: GameState, ...args: any[]) => any
    resolveMoukuiJingAfter: (state: GameState, ...args: any[]) => any
}

let beginActionPhase: TurnJudgePhaseDeps['beginActionPhase']
let beginExtraActionPhase: TurnJudgePhaseDeps['beginExtraActionPhase']
let finishJudgePhaseAndContinue: TurnJudgePhaseDeps['finishJudgePhaseAndContinue']
let askLuoying: TurnJudgePhaseDeps['askLuoying']
let checkZhuwei: TurnJudgePhaseDeps['checkZhuwei']
let resolveMoukuiJingAfter: TurnJudgePhaseDeps['resolveMoukuiJingAfter']
let maybeXumouJudge: TurnJudgePhaseDeps['maybeXumouJudge']

export function initTurnJudgePhase(deps: TurnJudgePhaseDeps): void {
    beginActionPhase = deps.beginActionPhase
    beginExtraActionPhase = deps.beginExtraActionPhase
    finishJudgePhaseAndContinue = deps.finishJudgePhaseAndContinue
    askLuoying = deps.askLuoying
    checkZhuwei = deps.checkZhuwei
    resolveMoukuiJingAfter = deps.resolveMoukuiJingAfter
    maybeXumouJudge = deps.maybeXumouJudge
}

/** 归乡②（陈群-竞）进行中：避免把同一批牌重复询问 */
let guixiangBusy = false

export function maybeChigang(state: GameState, general: GeneralInstance): boolean {
    if (!hasSkillById(general, 'sunquan_shen_chigang')) return false
    const chigangYang = general.chigangYang !== false
    general.chigangYang = !chigangYang
    if (chigangYang) {
        addLog(state, `【${getGeneralName(general)}】【持纲】（阳）判定阶段改为摸牌阶段`)
        finishJudgePhaseAndContinue(state, general, false, false)
    } else {
        addLog(state, `【${getGeneralName(general)}】【持纲】（阴）判定阶段改为出牌阶段`)
        beginActionPhase(state, general)
    }
    return true
}

export function startJudgePhase(state: GameState): void {
    const general = getActiveGeneral(state)
    if (!general) return
    state.turnPhase = TurnPhase.JUDGE
    // 牙镰（谋祝融）：准备阶段结束时结算
    maybeZhurongMouYalian(state, general, 'turn_start')
    if (maybeChigang(state, general)) return
    // 贵相（族吴苋）：第 X 个阶段改为出牌阶段
    if (maybeGuixiang(state, general, 'judge')) return
    // 蓄谋（SP司马懿 / 王必）：判定阶段开始时处理判定区内的蓄谋牌
    if (maybeXumouJudge?.(state, general)) return
    const { skipAction, skipDraw } = runJudgePhase(state, general)

    // 如果判定被鬼才/缓释中断 或 延时锦囊正在询问无懈可击，等待结算
    if ((state.pendingResponseQueue.length > 0 && state.pendingResponseQueue[0].type === ResponseType.JUDGE_INTERVENE)
        || state.negateWindow) {
        return
    }

    // ── 判定完毕，进入后续阶段
    finishJudgePhaseAndContinue(state, general, skipAction, skipDraw)
}

/** 贵相统计的阶段顺序：官方回合六阶段（准备 → 判定 → 摸牌 → 出牌 → 弃牌 → 结束） */
const GUIXIANG_PHASE_SLOTS: Record<string, number> = {
    prep: 1, judge: 2, draw: 3, action: 4, discard: 5, end: 6,
}

/**
 * 贵相（族吴苋）：你本回合的第X个阶段开始前，将此阶段改为出牌阶段（X 为手牌上限）。
 * 返回 true 表示该阶段已被替换，调用方应立即返回。
 *
 * 序数取「阶段在官方六阶段里的位置」，不按「本回合实际经过的阶段数」累加：
 * 被跳过的阶段（兵粮寸断 / 乐不思蜀 / 星卜 / 巧变…）仍占对应序号，后续阶段不整体前移；
 * 出牌阶段入口的重入（善断 / 巧变 / 放权 等询问后再次进入）也不会让序号虚增。
 * 被跳过的阶段本身不触发改写（跳过优先），口径说明见报告 §13.5。
 */
export function maybeGuixiang(state: GameState, general: GeneralInstance, phaseKey: string): boolean {
    if (!general.alive || !hasSkillById(general, 'wuxian_zu_guixiang')) return false
    const slot = GUIXIANG_PHASE_SLOTS[phaseKey]
    if (!slot) return false
    if (general.guixiangTurn !== state.turnSerial) {
        general.guixiangTurn = state.turnSerial
        general.guixiangPhases = 0
        general.guixiangResumePhase = undefined
    }
    // 改写后进入的出牌阶段与被替换的阶段是同一个阶段，不再推进序数
    if (guixiangBusy) return false
    general.guixiangPhases = Math.max(general.guixiangPhases ?? 0, slot)
    // 出牌阶段本身就是出牌阶段，改写无意义；仍然计入序数
    if (phaseKey === 'action') return false
    const limit = getHandLimit(general, state.generals)
    if (limit <= 0 || slot !== limit) return false
    addLog(state, `【${getGeneralName(general)}】【贵相】本回合第${slot}个阶段改为出牌阶段`)
    general.guixiangResumePhase = phaseKey as GeneralInstance['guixiangResumePhase']
    guixiangBusy = true
    try {
        beginExtraActionPhase(state, general)
    } finally {
        guixiangBusy = false
    }
    return true
}

export function runJudgePhase(
    state: GameState,
    general: GeneralInstance
): { skipAction: boolean; skipDraw: boolean } {
    if (general.judgeZone.length === 0) return { skipAction: false, skipDraw: false }

    const toJudge = [...general.judgeZone].reverse()
    return processNextJudge(state, general, toJudge, 0, false, false)
}

export function processNextJudge(
    state: GameState,
    general: GeneralInstance,
    toJudge: Card[],
    judgeIndex: number,
    skipAction: boolean,
    skipDraw: boolean,
): { skipAction: boolean; skipDraw: boolean } {
    if (judgeIndex >= toJudge.length) return { skipAction, skipDraw }
    // 牌堆用尽时洗回弃牌堆；实在无牌可判就清掉剩余延时锦囊，避免判定阶段无提示卡死
    if (!ensureDeck(state)) {
        for (let i = judgeIndex; i < toJudge.length; i++) {
            const remaining = toJudge[i]
            if (general.judgeZone.some(c => c.id === remaining.id)) {
                general.judgeZone = general.judgeZone.filter(c => c.id !== remaining.id)
                enterDiscardPile(state, remaining)
            }
        }
        addLog(state, '牌堆与弃牌堆都没有牌，剩余的延时锦囊不再判定')
        return { skipAction, skipDraw }
    }

    const card = toJudge[judgeIndex]
    const name = getGeneralName(general)
    const gIdx = state.generals.indexOf(general)

    // ── 延时锦囊判定前，询问无懈可击 ──
    // 【作威】（孙綝）等「此牌不能被响应」：判定前的无懈询问也一并跳过，直接判
    if (card.unavoidable === true) {
        continueDelayedTrickJudge(state, {
            judgingGeneralIndex: gIdx,
            delayedTrickCardId: card.id,
            toJudgeCardIds: toJudge.map(c => c.id),
            currentJudgeIndex: judgeIndex,
            skipAction,
            skipDraw,
        }, false)
        return { skipAction, skipDraw }
    }
    const hasNegate = anyoneHasNegate(state)
    state.negateWindow = {
        trickCardName: card.name,
        trickUserIndex: -1, // 延时锦囊没有"使用者"
        trickTargetIndex: gIdx,
        trickTargetName: name,
        isCurrentlyNegated: false,
        hasFollowUpResponse: false,
        passedPlayerIds: [],
        startedAt: Date.now(),
        anyoneHasNegate: hasNegate,
        negateCount: 0,
        delayedTrickJudgeContext: {
            judgingGeneralIndex: gIdx,
            delayedTrickCardId: card.id,
            toJudgeCardIds: toJudge.map(c => c.id),
            currentJudgeIndex: judgeIndex,
            skipAction,
            skipDraw,
        },
    }
    addLog(state, `【${name}】的${cardFullName(card)}即将判定，询问无懈可击...`)
    return { skipAction, skipDraw } // 暂时返回，由 resolveNegateWindow 继续
}

export function continueDelayedTrickJudge(
    state: GameState,
    ctx: NonNullable<import('sgsoffline-shared').NegateWindow['delayedTrickJudgeContext']>,
    negated: boolean,
): void {
    const general = state.generals[ctx.judgingGeneralIndex]
    if (!general) return

    const toJudge = ctx.toJudgeCardIds
        .map(id => general.judgeZone.find(c => c.id === id))
        .filter((c): c is Card => c != null)

    const card = toJudge[ctx.currentJudgeIndex]
    if (!card) return

    let { skipAction, skipDraw } = ctx

    if (negated) {
        // 锦囊被无懈 → 移除该延时锦囊，不执行判定
        addLog(state, `${cardFullName(card)}对【${getGeneralName(general)}】的效果被无懈可击抵消`)
        const gIdx = state.generals.indexOf(general)
        if (gIdx >= 0) {
            addFx(state, {
                kind: 'judge',
                actor: gIdx,
                judgeName: card.name,
                judgeOutcome: 'negated',
            })
        }
        general.judgeZone = general.judgeZone.filter(c => c.id !== card.id)
        enterDiscardPile(state, card)
        markCentralCard(state, card)
        resolveMoukuiJingAfter(state, card)
    } else {
        // 锦囊未被无懈 → 正常翻牌判定
        if (!ensureDeck(state)) {
            finishJudgePhaseAndContinue(state, general, skipAction, skipDraw)
            return
        }

        const judgeCard = state.deck.shift()!
        enterDiscardPile(state, judgeCard)
        markCentralCard(state, judgeCard)
        const name = getGeneralName(general)
        addLog(state, `【${name}】的${cardFullName(card)}判定：${cardFullName(judgeCard)}`)

        // 检查是否有鬼才/缓释可介入
        const intervenor = findJudgeIntervenor(state, general)
        if (intervenor) {
            const zhugejin_huanshi_ownerIndex = hasSkillById(intervenor, 'zhugejin_huanshi')
                ? state.generals.indexOf(intervenor) : undefined
            state.pendingResponseQueue.unshift({
                type: ResponseType.JUDGE_INTERVENE,
                targetGeneralIndex: state.generals.indexOf(intervenor),
                context: {
                    judgingGeneralIndex: ctx.judgingGeneralIndex,
                    judgeCardId: judgeCard.id,
                    judgeCard,
                    delayedTrickCardId: card.id,
                    delayedTrickName: card.name,
                    toJudgeCardIds: ctx.toJudgeCardIds,
                    currentJudgeIndex: ctx.currentJudgeIndex,
                    skipAction,
                    skipDraw,
                    zhugejin_huanshi_ownerIndex,
                    zhugejin_huanshi_stage: zhugejin_huanshi_ownerIndex !== undefined ? 'ask' : undefined,
                },
            })
            addLog(state, `【${getGeneralName(intervenor)}】可发动【${judgeInterveneSkillName(intervenor)}】修改判定`)
            return // 等待介入结果
        }

        // 无人介入 → 直接结算
        const result = resolveJudge(state, general, card, judgeCard, skipAction, skipDraw)
        skipAction = result.skipAction
        skipDraw = result.skipDraw
        resolveMoukuiJingAfter(state, card)
    }

    // 继续下一张延时锦囊
    // 从原始列表中取当前索引之后的牌ID，再从judgeZone中查找仍存在的牌
    const nextCardIds = ctx.toJudgeCardIds.slice(ctx.currentJudgeIndex + 1)
    const nextToJudge = nextCardIds
        .map(id => general.judgeZone.find(c => c.id === id))
        .filter((c): c is Card => c != null)

    if (nextToJudge.length > 0) {
        // 还有下一张延时锦囊，递归调用 processNextJudge 开新的无懈窗口
        processNextJudge(state, general, nextToJudge, 0, skipAction, skipDraw)
    } else {
        // 所有延时锦囊处理完毕，进入后续阶段
        finishJudgePhaseAndContinue(state, general, skipAction, skipDraw)
    }
}

export function nextJudgeReceiver(state: GameState, fromIdx: number, cardName: string): GeneralInstance | undefined {
    const n = state.generals.length
    for (let step = 1; step < n; step++) {
        const g = state.generals[(fromIdx + step) % n]
        if (!g?.alive || g.abolishedJudgeZone) continue
        if (g.judgeZone.some((c) => c.name === cardName)) continue
        return g
    }
    return undefined
}

export function maybeQinxue(state: GameState, general: GeneralInstance): void {
    if (!hasSkillById(general, 'lvmeng_jie_qinxue') || general.awakened) return
    if (general.hand.length - general.hp < 2) return
    general.awakened = true
    general.maxHp = Math.max(0, general.maxHp - 1)
    if (general.hp > general.maxHp) general.hp = general.maxHp
    addLog(state, `【${getGeneralName(general)}】【勤学】觉醒！减1点体力上限`)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'lvmeng_jie_qinxue',
            skillName: '勤学',
            description: '觉醒：选择一项',
            options: [
                { action: 'draw', label: '摸两张牌' },
                { action: 'recover', label: '回复1点体力' },
            ],
        },
    })
}

export function resolveJudge(
    state: GameState,
    general: GeneralInstance,
    delayedCard: Card,
    judgeCard: Card,
    skipAction: boolean,
    skipDraw: boolean,
): { skipAction: boolean; skipDraw: boolean } {
    // 红颜（小乔/界小乔）：判定牌在判定过程中算判定者的牌，♠ 视为 ♥ 后再判读结果
    const judgeSuit = extraJudgeSuit(state, general, judgeCard) ?? hongyanSuit(general, judgeCard.suit)
    noteJudgeFinishedHooks(state, general)
    const isHeart = judgeSuit === CardSuit.HEART
    const isClub = judgeSuit === CardSuit.CLUB
    const name = getGeneralName(general)
    let judgeOutcome: 'effect' | 'dismiss' | 'hit' | 'miss' | 'transfer' | undefined
    let judgeTargets: number[] = []
    let judgeFxEmitted = false
    const judgeSeat = state.generals.indexOf(general)
    const emitJudgeFx = (outcome: NonNullable<typeof judgeOutcome>, targets: number[] = []): void => {
        if (judgeSeat < 0) return
        addFx(state, {
            kind: 'judge',
            actor: judgeSeat,
            targets,
            judgeName: delayedCard.name,
            judgeCardName: cardFullName(judgeCard),
            judgeOutcome: outcome,
        })
        judgeFxEmitted = true
    }
    if (judgeSuit !== judgeCard.suit) {
        addLog(state, `【${name}】【红颜】将${cardFullName(judgeCard)}的♠视为♥`)
    }

    if (delayedCard.name === TrickCardName.OVERINDULGENCE) {
        if (!isHeart) {
            addLog(state, `【${name}】乐不思蜀生效，跳过出牌阶段`)
            skipAction = true
            judgeOutcome = 'effect'
        } else {
            addLog(state, `【${name}】乐不思蜀判定♥，解除`)
            judgeOutcome = 'dismiss'
        }
        general.judgeZone = general.judgeZone.filter(c => c.id !== delayedCard.id)
        enterDiscardPile(state, delayedCard)
        checkTiandu(state, general, judgeCard)
    } else if (delayedCard.name === TrickCardName.SUPPLY_SHORTAGE) {
        if (!isClub) {
            addLog(state, `【${name}】兵粮寸断生效，跳过摸牌阶段`)
            skipDraw = true
            judgeOutcome = 'effect'
        } else {
            addLog(state, `【${name}】兵粮寸断判定♣，解除`)
            judgeOutcome = 'dismiss'
        }
        general.judgeZone = general.judgeZone.filter(c => c.id !== delayedCard.id)
        enterDiscardPile(state, delayedCard)
        checkTiandu(state, general, judgeCard)
    } else if (delayedCard.name === TrickCardName.LIGHTNING) {
        // 闪电：判定♠2~♠9 则受到3点雷电伤害，否则移到下家的判定区
        const hit = judgeSuit === CardSuit.SPADE && judgeCard.value >= 2 && judgeCard.value <= 9
        general.judgeZone = general.judgeZone.filter(c => c.id !== delayedCard.id)
        if (hit) {
            enterDiscardPile(state, delayedCard)
            addLog(state, `【${name}】闪电判定${cardFullName(judgeCard)}，受到3点雷电伤害`)
            // 判定结果事件先于伤害事件写入，动作流顺序才是「判定 → 伤害」
            emitJudgeFx('hit')
            dealDamage(state, null, general, 3, delayedCard.id, { nature: 'thunder' })
        } else {
            const fromIdx = state.generals.indexOf(general)
            const nextHolder = nextJudgeReceiver(state, fromIdx, delayedCard.name)
            if (nextHolder) {
                nextHolder.judgeZone.push(delayedCard)
                addLog(state, `【${name}】闪电判定${cardFullName(judgeCard)}，未生效，移至【${getGeneralName(nextHolder)}】的判定区`)
                judgeOutcome = 'transfer'
                judgeTargets = [state.generals.indexOf(nextHolder)]
            } else {
                enterDiscardPile(state, delayedCard)
                judgeOutcome = 'miss'
            }
        }
        checkTiandu(state, general, judgeCard)
    }

    if (!judgeFxEmitted && judgeOutcome) emitJudgeFx(judgeOutcome, judgeTargets)

    // 落英（界曹植）：其他角色的判定牌生效后仍在弃牌堆时，可询问获得
    askLuoying(state, [judgeCard], general)

    return { skipAction, skipDraw }
}

export function hasBlackCard(g: GeneralInstance): boolean {
    return g.hand.some(isBlackCard) || Object.values(g.equip).some((c) => !!c && isBlackCard(c))
}

export function judgeInterveneSkillName(g: GeneralInstance): '鬼才' | '缓释' | '鬼道' | '神品' {
    if (hasSkillById(g, 'simayi_guicai') || hasSkillById(g, 'simayi_jing_guicai')
        || hasSkillById(g, 'simayi_shen_guicai')) return '鬼才'
    if (hasSkillById(g, 'zhangjiao_guidao') || hasSkillById(g, 'zhangjiao_jie_guidao')) return '鬼道'
    if (hasSkillById(g, 'zhugejin_huanshi')) return '缓释'
    if (hasSkillById(g, 'weiguan_shenpin')) return '神品'
    return '鬼道'
}

export function findJudgeIntervenor(state: GameState, judgingGeneral: GeneralInstance, excludeIndices: number[] = []): GeneralInstance | null {
    const hasCards = (g: GeneralInstance) =>
        g.hand.length > 0 || Object.values(g.equip).some(Boolean)

    const active = getActiveGeneral(state)
    const startGeneral = active && active.alive ? active : judgingGeneral
    const startIdx = state.generals.indexOf(startGeneral)
    const n = state.generals.length

    // 同一时机的多角色响应统一从当前回合角色开始按逆时针遍历（规则集「结算原则」）。
    // 判定通常发生在当前回合角色的回合内，但技能判定（刚烈等）的判定者可能不是当前回合角色。
    for (let i = 0; i < n; i++) {
        const idx = (startIdx + i) % n
        const g = state.generals[idx]
        if (!g.alive) continue
        if (!hasCards(g)) continue
        if (excludeIndices.includes(idx)) continue

        // 鬼才：可以改任何人的判定
        if (hasSkillById(g, 'simayi_guicai') || hasSkillById(g, 'simayi_jing_guicai')) return g
        // 鬼才（极略·神司马懿）：要有“忍”才付得起发动代价，且只能用手牌
        if (hasSkillById(g, 'simayi_shen_guicai') && (g.renjieMarks ?? 0) > 0 && g.hand.length > 0) return g
        // 鬼道（张角）：可以改任何人的判定，但需有黑色牌（手牌或装备区）
        if ((hasSkillById(g, 'zhangjiao_guidao') || hasSkillById(g, 'zhangjiao_jie_guidao')) && hasBlackCard(g)) return g
        // 缓释：可以改任何角色的判定，手牌或装备区均可
        if (hasSkillById(g, 'zhugejin_huanshi')) return g
        // 神品（卫瓘）：打出一张与判定牌颜色不同的手牌代替之
        if (hasSkillById(g, 'weiguan_shenpin') && g.hand.length > 0) return g
    }
    return null
}

export function continueJudgePhase(
    state: GameState,
    judgingGeneral: GeneralInstance,
    judgeCard: Card,
    delayedCard: Card,
    toJudgeCardIds: string[],
    currentJudgeIndex: number,
    skipAction: boolean,
    skipDraw: boolean,
): void {
    // 结算当前判定
    const result = resolveJudge(state, judgingGeneral, delayedCard, judgeCard, skipAction, skipDraw)
    resolveMoukuiJingAfter(state, delayedCard)

    // 从原始列表中取当前索引之后的牌，查找仍在judgeZone中的
    const nextCardIds = toJudgeCardIds.slice(currentJudgeIndex + 1)
    const nextToJudge = nextCardIds
        .map(id => judgingGeneral.judgeZone.find(c => c.id === id))
        .filter((c): c is Card => !!c)

    if (nextToJudge.length > 0) {
        // 继续下一张
        const finalResult = processNextJudge(
            state, judgingGeneral, nextToJudge, 0,
            result.skipAction, result.skipDraw
        )

        // 如果没有被新的介入或无懈窗口打断，继续回合流程
        if ((state.pendingResponseQueue.length === 0 || state.pendingResponseQueue[0].type !== ResponseType.JUDGE_INTERVENE)
            && !state.negateWindow) {
            finishJudgePhaseAndContinue(state, judgingGeneral, finalResult.skipAction, finalResult.skipDraw)
        }
    } else {
        // 所有延时锦囊处理完毕
        finishJudgePhaseAndContinue(state, judgingGeneral, result.skipAction, result.skipDraw)
    }
}

export function checkTiandu(state: GameState, general: GeneralInstance, judgeCard: Card): void {
    checkZhuwei(state, general, judgeCard)
    const tdCandidates = ['guojia_tiandu', 'guojia_jie_tiandu', 'xizhicai_tiandu']
    const nativeSkills = getGeneralById(general.generalId)?.skills.map((s) => s.id) ?? []
    const tdId = tdCandidates.find((id) =>
        nativeSkills.includes(id)
        || (general.acquiredSkills ?? []).includes(id)
        || (general.tempSkills ?? []).includes(id))
        ?? tdCandidates.find((id) => hasSkillById(general, id))
    if (!tdId) return
    if (!state.discard.some((c) => c.id === judgeCard.id)) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: tdId,
            skillName: '天妒',
            description: `获得判定牌${cardFullName(judgeCard)}`,
            tianduCardId: judgeCard.id,
        },
    })
}

