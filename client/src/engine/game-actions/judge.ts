import { enterDiscardPile } from './card-loss-hooks'
/**
 * 判定流程：技能判定的发起、判定牌结算与各技能的判定结果分支
 * （洛神 / 天妒 / 雷击 / 鬼道 / 铁骑 / 观星类判定的结果处理）。
 *
 * 依赖方向：本文件不 import index；用到的 index 私有结算函数由 index.ts
 * 用 initJudge 注入，保持 index → judge 单向（依赖方向守卫会检查）。
 */
import { extraJudgeSuit, noteJudgeFinishedHooks } from './judge-extra-hooks'
import { maybeHuangchengyanBaguaJudge } from './jiangwei-sp-skills'

import { Card, CardSuit, CardCategory, BasicCardName, GameState, GeneralInstance, ResponseType, type IntentRespond, type PendingResponse } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { ensureDeck } from '../deck'
import { cardFullName, suitSymbol, valueName } from '../card-utils'
import { getGeneralById, getGeneralName } from '../generals'
import { pendingCtx, type PendingContext, type SkillJudgeType } from '../pending-context'
import { findJudgeIntervenor, judgeInterveneSkillName } from '../turn-manager'
import { checkTiandu } from '../turn-judge-phase'
import { cardCategoryLabel, aliveGeneralIndices, findCardAnywhere, hasCardInHandOrEquip, hasSkill, hongyanSuit, lowValueCard, markCentralCard, recoverHp, virtualCardRegistry } from './base'
import { askLuoying, dealDamage, drawForGeneral, loseHp, removeCardFromHandOrEquip } from './damage'
import { noteExpansionCardUsed } from './expansion-cards'
import { hasAnyCardInAreas } from './responses/shared'
import { registerSkillResponse, type ResponseHandler } from '../skill-registry'
import { ownPickableIds, pushPickOwnCardAsk, takePickedCardIds } from './pick-card-ask'

/** 判定流程用到的 index.ts 结算函数 */
export interface JudgeDeps {
    advanceTurnGuarded: (state: GameState) => void
    calcKillDamage: (state: GameState, attacker: GeneralInstance | null, target?: GeneralInstance | null, attackCard?: Card) => number
    flipGeneral: (state: GameState, general: GeneralInstance, ...args: any[]) => void
    /**
     * 判定成功视为出闪之后的后续。八卦阵属于「视为使用一张【闪】」，必须和真手里打出的
     * 那张走同一份后续（刺【杀】的弃牌、分敌清理、謇谔② 都在里面），不能只跳到武器效果。
     */
    afterDodgeCancelled: (state: GameState, general: GeneralInstance, ctx: any) => void
    maybeShize: (state: GameState, user: GeneralInstance | null | undefined) => void
    slashDamageOpts: (attacker: GeneralInstance | null, attackCard?: Card, enhanced?: boolean, state?: GameState) => any
}

let deps: JudgeDeps

/** index.ts 在模块末尾注入依赖；判定只在运行期被调用，晚于注入 */
export function initJudge(d: JudgeDeps): void {
    deps = d
}

export function resolveLuoshenJudge(state: GameState, general: GeneralInstance, judgeCard: Card): boolean {
    const name = getGeneralName(general)
    const jie = hasSkill(general, 'zhenji_jie_luoshen')
    // 红颜：♠判定牌对红颜拥有者算♥，洛神按转换后的颜色判读
    const judgedSuit = hongyanSuit(general, judgeCard.suit)
    const isRed = judgedSuit === CardSuit.HEART || judgedSuit === CardSuit.DIAMOND
    if (!jie && isRed) {
        addLog(state, `【${name}】【洛神】判定红色（${cardFullName(judgeCard)}），停止`)
        checkTiandu(state, general, judgeCard)
        return false
    }
    // 获得生效后的判定牌（界甄姬不要求黑色）
    const discardIdx = state.discard.indexOf(judgeCard)
    if (discardIdx >= 0) state.discard.splice(discardIdx, 1)
    general.hand.push(judgeCard)
    if (!jie) {
        addLog(state, `【${name}】【洛神】判定黑色！获得${cardFullName(judgeCard)}`)
    } else {
        if (general.luoshenTurn !== state.turnSerial) {
            general.luoshenTurn = state.turnSerial
            general.luoshenGainedCount = 0
            general.luoshenColors = []
        }
        general.luoshenColors = [...(general.luoshenColors ?? []), isRed ? 'red' : 'black']
        general.luoshenGainedCount = (general.luoshenGainedCount ?? 0) + 1
        addLog(state, `【${name}】【洛神】获得${cardFullName(judgeCard)}（本回合洛神已获得${general.luoshenGainedCount}张）`)
        // 界版：手牌上限 +X（X 为本回合洛神获得的牌数），逐张累加，下个回合开始时清零
        general.handLimitDelta = (general.handLimitDelta ?? 0) + 1
    }
    if (state.deck.length === 0) return false
    if (!jie) return true
    const colors = general.luoshenColors ?? []
    return colors.every((c) => c === colors[0])
}

export function performSkillJudge(
    state: GameState,
    judgingGeneral: GeneralInstance,
    judgeType: SkillJudgeType,
    judgeName: string,
    extraContext: Record<string, any>,
): boolean {
    if (!ensureDeck(state)) return false

    const judgeCard = state.deck.shift()!
    enterDiscardPile(state, judgeCard)
    markCentralCard(state, judgeCard)

    const name = getGeneralName(judgingGeneral)
    addLog(state, `【${name}】的【${judgeName}】判定：${cardFullName(judgeCard)}`)

    // 检查鬼才/缓释
    const intervenor = findJudgeIntervenor(state, judgingGeneral)
    if (intervenor) {
        // 缓释：先问诸葛瑾是否发动；发动后由判定者从他手牌/装备里挑一张
        const zhugejin_huanshi_ownerIndex = hasSkill(intervenor, 'zhugejin_huanshi')
            ? state.generals.indexOf(intervenor) : undefined
        state.pendingResponseQueue.unshift({
            type: ResponseType.JUDGE_INTERVENE,
            targetGeneralIndex: state.generals.indexOf(intervenor),
            context: {
                judgeType,
                judgingGeneralIndex: state.generals.indexOf(judgingGeneral),
                judgeCardId: judgeCard.id,
                judgeCard,
                judgeName,
                zhugejin_huanshi_ownerIndex,
                zhugejin_huanshi_stage: zhugejin_huanshi_ownerIndex !== undefined ? 'ask' : undefined,
                ...extraContext,
            },
        })
        const skillName = judgeInterveneSkillName(intervenor)
        addLog(state, zhugejin_huanshi_ownerIndex !== undefined
            ? `【${getGeneralName(intervenor)}】可发动【${skillName}】，由判定者从其手牌或装备区选一张牌修改判定`
            : `【${getGeneralName(intervenor)}】可发动【${skillName}】修改判定`)
        return true // 被介入，等待
    }

    // 无人介入 → 直接结算
    resolveSkillJudge(state, judgingGeneral, judgeCard, judgeType, extraContext)
    return false
}

/**
 * 结算技能判定结果（被介入后也用此函数，传入替换后的牌）
 */
export function resolveSkillJudge(
    state: GameState,
    judgingGeneral: GeneralInstance,
    judgeCard: Card,
    judgeType: SkillJudgeType,
    extraContext: Record<string, any>,
): void {
    const name = getGeneralName(judgingGeneral)
    // 红颜：判定牌在判定过程中算判定者的牌，所有“判定结果”都按转换后的花色判读（牌面本身不变）
    const judgeSuit = extraJudgeSuit(state, judgingGeneral, judgeCard) ?? hongyanSuit(judgingGeneral, judgeCard.suit)
    noteJudgeFinishedHooks(state, judgingGeneral)

    switch (judgeType) {
        case 'yangci_jiandzhi': {
            // 谏直：走通用判定流程（可被鬼道/缓释/鬼才/神品改判）。
            // 使用过花色的判定牌由发动者分配给任意角色；未使用花色受 1 点无来源雷伤。
            const remaining = Math.max(0, Number(extraContext.yangci_zu_jiandzhi_remaining ?? 0))
            const usedSuits = (extraContext.yangci_zu_jiandzhi_usedSuits as string[] | undefined) ?? []
            if (usedSuits.includes(judgeSuit)) {
                const cands = state.generals
                    .map((g, i) => ({ g, i }))
                    .filter(({ g }) => g.alive)
                    .map(({ i }) => i)
                if (cands.length > 0) {
                    state.pendingResponseQueue.unshift({
                        type: ResponseType.SKILL_CHOOSE_TARGET,
                        targetGeneralIndex: state.generals.indexOf(judgingGeneral),
                        context: {
                            skillId: 'yangci_zu_jiandzhi_give',
                            skillName: '谏直',
                            description: `将判定牌${cardFullName(judgeCard)}分配给一名角色`,
                            candidateIndices: cands,
                            yangci_zu_jiandzhi_cardId: judgeCard.id,
                            yangci_zu_jiandzhi_remaining: remaining - 1,
                            yangci_zu_jiandzhi_usedSuits: usedSuits,
                        },
                    })
                }
            } else {
                addLog(state, `【${getGeneralName(judgingGeneral)}】【谏直】判定牌${cardFullName(judgeCard)}为未使用过的花色，受到1点无来源雷电伤害`)
                dealDamage(state, null, judgingGeneral, 1, undefined, { nature: 'thunder' })
                if (judgingGeneral.alive && remaining > 1) {
                    performSkillJudge(state, judgingGeneral, 'yangci_jiandzhi', '谏直', {
                        yangci_zu_jiandzhi_remaining: remaining - 1,
                        yangci_zu_jiandzhi_usedSuits: usedSuits,
                    })
                }
            }
            break
        }
        case 'baonue': {
            const baonueLord = state.generals[Number(extraContext.dongzhuo_baonue_lord_index ?? -1)]
            if (baonueLord?.alive) {
                if (judgeSuit === CardSuit.SPADE) {
                    const healed = recoverHp(state, baonueLord, 1)
                    addLog(state, `【${getGeneralName(baonueLord)}】【暴虐】判定为♠️，回复${healed}点体力`)
                } else {
                    addLog(state, `【${getGeneralName(baonueLord)}】【暴虐】判定不为♠️，不回复体力`)
                }
            }
            checkTiandu(state, judgingGeneral, judgeCard)
            break
        }
        case 'xiahouhui_shidu': {
            checkTiandu(state, judgingGeneral, judgeCard)
            const sdValue = judgeCard.value
            const sdPool = [
                ...judgingGeneral.hand,
                ...Object.values(judgingGeneral.equip).filter((c): c is Card => !!c),
            ]
            const dp = new Set<number>([0])
            for (const c of sdPool) {
                for (const s of [...dp]) dp.add(s + c.value)
            }
            if (sdPool.length > 0 && dp.has(sdValue)) {
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_PICK_CARD,
                    targetGeneralIndex: state.generals.indexOf(judgingGeneral),
                    context: {
                        skillId: 'xiahouhui_shidu',
                        skillName: '识度',
                        description: `弃置若干张点数之和为${sdValue}的牌，然后回复1点体力`,
                        mode: 'discard',
                        count: sdPool.length,
                        minCount: 1,
                        candidateCardIds: sdPool.map(c => c.id),
                        allowEquip: true,
                        mandatory: false,
                        exactCount: false,
                        xiahouhui_shidu_value: sdValue,
                    },
                })
            } else {
                addLog(state, `【${name}】【识度】判定结果${sdValue}，没有点数之和为${sdValue}的牌可弃置`)
            }
            break
        }
        case 'weifu': {
            const weifuCostCategory = extraContext.weifuCostCategory as string
            judgingGeneral.weifuCategory = judgeCard.category
            judgingGeneral.weifuTurn = state.turnSerial
            addLog(state, `【${name}】【威抚】判定为${cardCategoryLabel(judgeCard.category)}，本回合下一张同类别的牌无距离限制且可多指定一个目标`)
            if (weifuCostCategory === judgeCard.category) {
                const weifuDrawn = drawForGeneral(state, judgingGeneral, 1)
                judgingGeneral.hand.push(...weifuDrawn)
                addLog(state, `【${name}】【威抚】弃置牌与判定牌类别相同，摸${weifuDrawn.length}张牌`)
            }
            checkTiandu(state, judgingGeneral, judgeCard)
            break
        }
        case 'lixun': {
            const pearls = judgingGeneral.pearlMarks ?? 0
            if (judgeCard.value >= pearls) {
                addLog(state, `【${name}】【利熏】判定${cardFullName(judgeCard)}（${judgeCard.value}），不小于“珠”数（${pearls}），无效果`)
            } else if (judgingGeneral.hand.length === 0) {
                addLog(state, `【${name}】【利熏】判定${cardFullName(judgeCard)}（${judgeCard.value}）小于“珠”数（${pearls}），没有手牌可弃，失去${pearls}点体力`)
                loseHp(state, judgingGeneral, pearls)
            } else {
                const maxDiscard = Math.min(pearls, judgingGeneral.hand.length)
                addLog(state, `【${name}】【利熏】判定${cardFullName(judgeCard)}（${judgeCard.value}）小于“珠”数（${pearls}），可弃置至多${maxDiscard}张手牌`)
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_PICK_CARD,
                    targetGeneralIndex: state.generals.indexOf(judgingGeneral),
                    context: {
                        skillId: 'lisu_lixun_discard',
                        skillName: '利熏',
                        description: `弃置任意张手牌（至多${maxDiscard}张），然后失去X点体力（X为“珠”数减去弃置牌数）`,
                        mode: 'discard',
                        count: maxDiscard,
                        minCount: 0,
                        candidateCardIds: judgingGeneral.hand.map(c => c.id),
                        lisu_lixun_discard_marks: pearls,
                    },
                })
            }
            checkTiandu(state, judgingGeneral, judgeCard)
            break
        }
        case 'ganglie': {
            const attackerIdx = extraContext.attackerGeneralIndex as number
            if (judgeSuit !== CardSuit.HEART) {
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_GANGLIE_CHOICE,
                    targetGeneralIndex: attackerIdx,
                    context: {
                        xiahoudun_ganglie_sourceIndex: extraContext.xiahoudun_ganglie_sourceIndex
                            ?? state.generals.indexOf(judgingGeneral),
                    },
                })
                const atkName = getGeneralName(state.generals[attackerIdx])
                addLog(state, `【刚烈】判定非♥！【${atkName}】须弃2张手牌或受1点伤害`)
            } else {
                addLog(state, `【刚烈】判定为♥，无效果`)
            }
            checkTiandu(state, judgingGeneral, judgeCard)
            break
        }
        case 'ganglie_jing': {
            // 目标由夏侯惇在确认后自行选定（不一定是伤害来源）
            const glTargetIdx = extraContext.ganglieJingTargetIndex as number | undefined
            const glTarget = glTargetIdx === undefined ? undefined : state.generals[glTargetIdx]
            const glRed = judgeSuit === CardSuit.HEART || judgeSuit === CardSuit.DIAMOND
            checkTiandu(state, judgingGeneral, judgeCard)
            if (!glTarget?.alive || glTargetIdx === undefined) {
                addLog(state, `【${name}】【刚烈】选定的角色已不在场，无效果`)
                break
            }
            const glTargetName = getGeneralName(glTarget)
            if (glRed) {
                addLog(state, `【${name}】【刚烈】判定红色，对【${glTargetName}】造成1点伤害`)
                dealDamage(state, judgingGeneral, glTarget, 1)
            } else if (hasCardInHandOrEquip(glTarget)) {
                state.pendingResponseQueue.unshift({
                    type: ResponseType.TRICK_TARGET_CARD_PICK,
                    targetGeneralIndex: state.generals.indexOf(judgingGeneral),
                    context: {
                        trickType: 'dismantle',
                        noJudge: true,
                        targetIndex: glTargetIdx,
                        label: '刚烈',
                    },
                })
                addLog(state, `【${name}】【刚烈】判定黑色，选择弃置【${glTargetName}】的一张牌`)
            } else {
                addLog(state, `【${name}】【刚烈】判定黑色，但【${glTargetName}】没有牌可弃`)
            }
            break
        }
        case 'tieqi': {
            const isRed = judgeSuit === CardSuit.HEART || judgeSuit === CardSuit.DIAMOND
            const tieqiTargetIdx = extraContext.machao_tieqi_targetIndex as number
            const tieqiTarget = state.generals[tieqiTargetIdx]
            if (isRed) {
                addLog(state, `【${name}】【铁骑】判定（${suitSymbol(judgeCard.suit)}${valueName(judgeCard.value)}）红色！【${getGeneralName(tieqiTarget)}】不能出闪`)
                // 移除紧跟的 DODGE 响应
                const dodgeIdx = state.pendingResponseQueue.findIndex(
                    p => p.type === ResponseType.DODGE && p.targetGeneralIndex === tieqiTargetIdx
                )
                if (dodgeIdx >= 0) {
                    state.pendingResponseQueue.splice(dodgeIdx, 1)
                }
                // 直接造伤（保留【火杀】/【雷杀】属性与“杀伤害”标记）
                const killDmg = deps.calcKillDamage(state, judgingGeneral, tieqiTarget)
                const tieqiCard = extraContext.attackCardId
                    ? (findCardAnywhere(state, extraContext.attackCardId as string)
                        ?? virtualCardRegistry.get(extraContext.attackCardId as string))
                    : undefined
                dealDamage(state, judgingGeneral, tieqiTarget, killDmg, extraContext.attackCardId as string,
                    deps.slashDamageOpts(judgingGeneral, tieqiCard, false, state))
            } else {
                addLog(state, `【${name}】【铁骑】判定（${suitSymbol(judgeCard.suit)}${valueName(judgeCard.value)}）黑色，无效`)
            }
            checkTiandu(state, judgingGeneral, judgeCard)
            break
        }
        case 'tieqi_jie': {
            const tieqiTargetIdx = extraContext.machao_tieqi_targetIndex as number
            const tieqiTarget = state.generals[tieqiTargetIdx]
            if (tieqiTarget?.alive) {
                const sameSuit = tieqiTarget.hand.filter(c => c.suit === judgeCard.suit)
                const suitText = `${suitSymbol(judgeCard.suit)}`
                if (sameSuit.length > 0) {
                    // 由目标自己决定是否弃牌抵消，不能替其操作
                    state.pendingResponseQueue.unshift({
                        type: ResponseType.SKILL_PICK_CARD,
                        targetGeneralIndex: tieqiTargetIdx,
                        context: {
                            skillId: 'machao_jie_tieqi_keep',
                            skillName: '铁骑',
                            description: `弃置一张${suitText}牌以抵消【铁骑】，否则不能使用【闪】响应此【杀】`,
                            candidateCardIds: sameSuit.map(c => c.id),
                            machao_jie_tieqi_keep_suit: judgeCard.suit,
                            attackerGeneralIndex: state.generals.indexOf(judgingGeneral),
                            attackCardId: extraContext.attackCardId,
                        },
                    })
                    addLog(state, `【${name}】【铁骑】判定（${suitText}${valueName(judgeCard.value)}）：【${getGeneralName(tieqiTarget)}】可弃置一张${suitText}牌抵消`)
                } else {
                    const dodgeIdx = state.pendingResponseQueue.findIndex(
                        p => p.type === ResponseType.DODGE && p.targetGeneralIndex === tieqiTargetIdx
                    )
                    if (dodgeIdx >= 0) state.pendingResponseQueue.splice(dodgeIdx, 1)
                    addLog(state, `【${name}】【铁骑】判定（${suitText}${valueName(judgeCard.value)}）：【${getGeneralName(tieqiTarget)}】无同花色牌，不能出闪`)
                    const killDmg = deps.calcKillDamage(state, judgingGeneral, tieqiTarget)
                    const tieqiCard = extraContext.attackCardId
                        ? (findCardAnywhere(state, extraContext.attackCardId as string)
                            ?? virtualCardRegistry.get(extraContext.attackCardId as string))
                        : undefined
                    dealDamage(state, judgingGeneral, tieqiTarget, killDmg, extraContext.attackCardId as string,
                        deps.slashDamageOpts(judgingGeneral, tieqiCard, false, state))
                }
            }
            checkTiandu(state, judgingGeneral, judgeCard)
            break
        }
        case 'luoshen': {
            if (resolveLuoshenJudge(state, judgingGeneral, judgeCard)) {
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: state.generals.indexOf(judgingGeneral),
                    context: {
                        skillId: 'zhenji_luoshen_continue',
                        skillName: '洛神',
                        description: '继续判定',
                    },
                })
            }
            break
        }
        case 'eight_trigrams': {
            const isRed = judgeSuit === CardSuit.HEART || judgeSuit === CardSuit.DIAMOND
            const isAoe = extraContext.pendingType === 'AOE_DODGE'
            if (isRed) {
                addLog(state, `【${name}】【八卦阵】判定红色！视为出闪`)
                if (isAoe) {
                    // 万箭齐发：shift 掉 AOE_DODGE pending
                    const aoePendingIdx = state.pendingResponseQueue.findIndex(
                        p => p.type === ResponseType.AOE_DODGE && p.targetGeneralIndex === state.generals.indexOf(judgingGeneral)
                    )
                    if (aoePendingIdx >= 0) {
                        const aoeSourceIdx = pendingCtx(state.pendingResponseQueue[aoePendingIdx]).sourceGeneralIndex
                        state.pendingResponseQueue.splice(aoePendingIdx, 1)
                        // 士则（族陈群 / 族陈泰）：使用牌被响应
                        deps.maybeShize(state, aoeSourceIdx === undefined ? undefined : state.generals[aoeSourceIdx])
                    }
                    addLog(state, `【${name}】抵挡万箭齐发`)
                } else {
                    // 杀：八卦阵成功视为打出一张【闪】，同样计入无双等需要多张闪的技能
                    const dodgePendingIdx = state.pendingResponseQueue.findIndex(
                        p => p.type === ResponseType.DODGE && p.targetGeneralIndex === state.generals.indexOf(judgingGeneral)
                    )
                    if (dodgePendingIdx >= 0) {
                        const dodgePending = state.pendingResponseQueue[dodgePendingIdx]
                        const dodgeCtx = pendingCtx(dodgePending)
                        dodgeCtx.dodgesReceived = (dodgeCtx.dodgesReceived || 0) + 1
                        const required = dodgeCtx.requiredDodges ?? 1
                        if (dodgeCtx.dodgesReceived >= required) {
                            // 先用 splice 精确移除 DODGE pending，避免 shift 移除错误元素
                            state.pendingResponseQueue.splice(dodgePendingIdx, 1)
                            addLog(state, `【${name}】成功防御【杀】`)
                            // 处理武器效果（贯石斧/青龙偃月刀/猛进等）
                            deps.afterDodgeCancelled(state, judgingGeneral, dodgeCtx)
                        } else {
                            addLog(state, `【${name}】【八卦阵】视为出闪（${dodgeCtx.dodgesReceived}/${required}），还需继续响应`)
                        }
                    }
                }
            } else {
                addLog(state, `【${name}】【八卦阵】判定黑色，判定失败`)
                // 玩家仍可继续出闪或放弃
            }
            if (isRed) {
                // 八卦阵判红「视为使用/打出【闪】」：补上统一用牌记账，并触发「使用或打出闪时」技能（雷击）。
                // 响应【杀】按规则属于使用【闪】；响应【万箭齐发】属于打出【闪】。
                const baguaDodge: Card = {
                    id: `bagua-dodge-${state.turnSerial ?? 0}-${state.generals.indexOf(judgingGeneral)}-${state.log.length}`,
                    suit: CardSuit.NONE,
                    value: 0,
                    category: CardCategory.BASIC,
                    name: BasicCardName.DODGE,
                    virtual: true,
                }
                noteExpansionCardUsed(state, judgingGeneral, baguaDodge, [], undefined, isAoe)
                maybeTriggerLeiji(state, judgingGeneral)
            }
            maybeHuangchengyanBaguaJudge(state, judgingGeneral, judgeCard)
            checkTiandu(state, judgingGeneral, judgeCard)
            break
        }
        case 'leiji': {
            // ♠：2点雷电伤害；♣：张角回复1点体力，然后造成1点雷电伤害
            const sourceIdx = extraContext.leijiSourceIndex as number
            const source = state.generals[sourceIdx]
            const leijiTargetIdx = (extraContext.zhangjiao_leiji_targetIndex as number) ?? state.generals.indexOf(judgingGeneral)
            const leijiTarget = state.generals[leijiTargetIdx]
            if (source && leijiTarget) {
                if (judgeSuit === CardSuit.SPADE) {
                    addLog(state, `【${name}】【雷击】判定${cardFullName(judgeCard)}！【${getGeneralName(source)}】对【${getGeneralName(leijiTarget)}】造成2点雷电伤害`)
                    dealDamage(state, source, leijiTarget, 2, undefined, { nature: 'thunder' })
                } else if (judgeSuit === CardSuit.CLUB) {
                    addLog(state, `【${name}】【雷击】判定${cardFullName(judgeCard)}！【${getGeneralName(source)}】回复1点体力，并对【${getGeneralName(leijiTarget)}】造成1点雷电伤害`)
                    if (source.alive && source.hp > 0 && source.hp < source.maxHp) {
                        recoverHp(state, source, 1)
                    }
                    dealDamage(state, source, leijiTarget, 1, undefined, { nature: 'thunder' })
                } else {
                    addLog(state, `【${name}】【雷击】判定${cardFullName(judgeCard)}，无效果`)
                }
            }
            checkTiandu(state, judgingGeneral, judgeCard)
            break
        }
        case 'leiji_jie': {
            addLog(state, `【${name}】【雷击】判定${cardFullName(judgeCard)}`)
            checkTiandu(state, judgingGeneral, judgeCard)
            break
        }
        case 'thunder': {
            // 战法【雷鸣】：每位角色判定阶段各作一次【闪电】判定，♠2–9 受到 3 点雷电伤害
            const hit = judgeSuit === CardSuit.SPADE && judgeCard.value >= 2 && judgeCard.value <= 9
            if (hit) {
                addLog(state, `【${name}】【闪电】判定${cardFullName(judgeCard)}命中，受到 3 点雷电伤害`)
                dealDamage(state, null, judgingGeneral, 3, undefined, { nature: 'thunder' })
            } else {
                addLog(state, `【${name}】【闪电】判定${cardFullName(judgeCard)}，未命中`)
            }
            checkTiandu(state, judgingGeneral, judgeCard)
            break
        }
        case 'shangshen': {
            // 伤神（族荀粲）：执行一次【闪电】判定，然后令本次受属性伤害的角色将手牌摸至四张。
            // judgeSuit 已包含【分钗】的 ♥/♠ 改写；这里按改写后的花色判读。
            const ssTargetIdx = extraContext.xuncan_zu_shangshen_targetIndex as number | undefined
            const ssTarget = ssTargetIdx === undefined ? undefined : state.generals[ssTargetIdx]
            const ssHit = judgeSuit === CardSuit.SPADE && judgeCard.value >= 2 && judgeCard.value <= 9
            const ssActual = suitSymbol(judgeCard.suit)
            const ssShown = suitSymbol(judgeSuit)
            if (ssHit) {
                addLog(state, `【${name}】【伤神】判定${cardFullName(judgeCard)}（按${ssShown}结算，牌面${ssActual}）命中，受到3点无来源雷电伤害`)
                dealDamage(state, null, judgingGeneral, 3, undefined, { nature: 'thunder' })
            } else {
                addLog(state, `【${name}】【伤神】判定${cardFullName(judgeCard)}（按${ssShown}结算，牌面${ssActual}）未命中`)
            }
            if (ssTarget?.alive) {
                const ssNeed = 4 - ssTarget.hand.length
                if (ssNeed > 0) {
                    const ssDrawn = drawForGeneral(state, ssTarget, ssNeed)
                    ssTarget.hand.push(...ssDrawn)
                    addLog(state, `【${name}】【伤神】令【${getGeneralName(ssTarget)}】摸${ssDrawn.length}张牌至四张`)
                }
            }
            checkTiandu(state, judgingGeneral, judgeCard)
            break
        }
        case 'huituo': {
            // 恢拓（曹叡）：红色其回复1点体力；黑色其摸X张牌（X 为此伤害的伤害值）
            const htIdx = extraContext.huituoOwnerIndex as number | undefined
            const htTarget = htIdx !== undefined ? state.generals[htIdx] : undefined
            if (!htTarget?.alive) break
            const htRed = judgeSuit === CardSuit.HEART || judgeSuit === CardSuit.DIAMOND
            if (htRed) {
                if (htTarget.hp < htTarget.maxHp) {
                    recoverHp(state, htTarget, 1)
                    addLog(state, `【${getGeneralName(htTarget)}】因【恢拓】回复1点体力（${htTarget.hp}/${htTarget.maxHp}）`)
                } else {
                    addLog(state, `【${getGeneralName(htTarget)}】因【恢拓】判定红色，但体力已满`)
                }
            } else {
                const htAmount = Math.max(1, (extraContext.caorui_huituo_amount as number) ?? 1)
                const htDrawn = drawForGeneral(state, htTarget, htAmount)
                htTarget.hand.push(...htDrawn)
                addLog(state, `【${getGeneralName(htTarget)}】因【恢拓】判定黑色，摸${htDrawn.length}张牌`)
            }
            checkTiandu(state, judgingGeneral, judgeCard)
            break
        }
        case 'beige': {
            // 悲歌（界蔡文姬）：判定花色决定效果；蔡文姬弃一张牌作代价（弃哪张由她本人点）
            // 拥有【曲终】时，本次悲歌判定的「其」与「伤害来源」互换
            const beigeOwnerIdx = extraContext.caiwenji_jie_beige_ownerIndex as number
            const beigeOwner = state.generals[beigeOwnerIdx]
            const beigeCtx: PendingContext = {
                caiwenji_jie_beige_ownerIndex: beigeOwnerIdx,
                caiwenji_jie_beige_victimIndex: extraContext.caiwenji_jie_beige_victimIndex as number,
                caiwenji_jie_beige_sourceIndex: extraContext.caiwenji_jie_beige_sourceIndex as number,
                caiwenji_jie_beige_qvzhong: extraContext.caiwenji_jie_beige_qvzhong === true,
                caiwenji_jie_beige_suit: judgeSuit,
            }
            if (beigeOwner?.alive) {
                // 四种花色各判过一次后获得【曲终】
                const judged = beigeOwner.beigeSuits ?? []
                if (judgeSuit !== CardSuit.NONE && !judged.includes(judgeSuit)) {
                    judged.push(judgeSuit)
                    beigeOwner.beigeSuits = judged
                }
                if (judged.length >= 4 && !hasSkill(beigeOwner, 'caiwenji_jie_qvzhong')) {
                    beigeOwner.acquiredSkills = [...(beigeOwner.acquiredSkills ?? []), 'caiwenji_jie_qvzhong']
                    addLog(state, `【${getGeneralName(beigeOwner)}】【悲歌】已判定过四种花色，获得技能【曲终】`)
                }
                // 本次判定获得【曲终】后，这次判定的效果即按「已拥有曲终」互换
                beigeCtx.caiwenji_jie_beige_qvzhong = hasSkill(beigeOwner, 'caiwenji_jie_qvzhong')
            }
            checkTiandu(state, judgingGeneral, judgeCard)
            // 「弃置一张牌」的代价可以是手牌或装备区牌，付哪一张由蔡文姬自己选
            if (beigeOwner?.alive && pushPickOwnCardAsk(state, beigeOwner, {
                skillId: 'caiwenji_jie_beige_pay',
                skillName: '悲歌',
                description: `【悲歌】：选择一张牌弃置（判定花色${suitSymbol(judgeSuit)}）`,
                allowEquip: true,
                mandatory: true,
                extraContext: beigeCtx,
            })) break
            // 没有牌可弃：按旧口径不收代价，效果照常结算
            applyBeigeSuitEffects(state, beigeCtx, judgeSuit)
            break
        }
        case 'chouce': {
            const chouceOwner = (extraContext.chouceIndex as number)
            const isBlack = judgeSuit === CardSuit.SPADE || judgeSuit === CardSuit.CLUB
            if (isBlack) {
                const cands = aliveGeneralIndices(state, g => hasAnyCardInAreas(g))
                if (cands.length > 0) {
                    state.pendingResponseQueue.unshift({
                        type: ResponseType.SKILL_CHOOSE_TARGET,
                        targetGeneralIndex: chouceOwner,
                        context: {
                            skillId: 'xizhicai_chouce_black', skillName: '筹策',
                            description: '选择一名角色，弃置其区域里的一张牌',
                            candidateIndices: cands
                        },
                    })
                }
                addLog(state, `【${name}】【筹策】判定黑色：弃置一名角色区域里的一张牌`)
            } else {
                const cands = aliveGeneralIndices(state)
                if (cands.length > 0) {
                    state.pendingResponseQueue.unshift({
                        type: ResponseType.SKILL_CHOOSE_TARGET,
                        targetGeneralIndex: chouceOwner,
                        context: {
                            skillId: 'xizhicai_chouce_red', skillName: '筹策',
                            description: '选择一名角色，令其摸一张牌（先辅角色改为摸两张）',
                            candidateIndices: cands,
                        },
                    })
                }
                addLog(state, `【${name}】【筹策】判定红色：令一名角色摸一张牌`)
            }
            checkTiandu(state, judgingGeneral, judgeCard)
            break
        }
        case 'zundi': {
            // 尊嫡（崔琰）：判定黑色（♠♣）目标摸三张牌；红色（♥♦）目标可以移动场上的一张牌
            const zdIdx = extraContext.zundiTargetIndex as number | undefined
            const zdTarget = zdIdx !== undefined ? state.generals[zdIdx] : undefined
            const zdBlack = judgeSuit === CardSuit.SPADE || judgeSuit === CardSuit.CLUB
            if (zdBlack) {
                if (zdTarget?.alive) {
                    const zdDrawn = drawForGeneral(state, zdTarget, 3)
                    zdTarget.hand.push(...zdDrawn)
                    addLog(state, `【${name}】【尊嫡】判定${cardFullName(judgeCard)}（黑色），【${getGeneralName(zdTarget)}】摸${zdDrawn.length}张牌`)
                } else {
                    addLog(state, `【${name}】【尊嫡】判定${cardFullName(judgeCard)}（黑色），但目标已不在场`)
                }
            } else if (!zdTarget?.alive) {
                addLog(state, `【${name}】【尊嫡】判定${cardFullName(judgeCard)}（红色），但目标已不在场`)
            } else if (!state.generals.some(g => g.alive
                && (Object.values(g.equip).some(Boolean) || g.judgeZone.length > 0))) {
                addLog(state, `【${name}】【尊嫡】判定${cardFullName(judgeCard)}（红色），场上没有可移动的牌`)
            } else {
                addLog(state, `【${name}】【尊嫡】判定${cardFullName(judgeCard)}（红色），【${getGeneralName(zdTarget)}】可以移动场上的一张牌`)
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: zdIdx!,
                    context: {
                        skillId: 'cuiyan_zundi_move',
                        skillName: '尊嫡',
                        description: '判定为红色：你可以移动场上的一张牌',
                    },
                })
            }
            checkTiandu(state, judgingGeneral, judgeCard)
            break
        }
        case 'keshou': {
            const isRed = judgeSuit === CardSuit.HEART || judgeSuit === CardSuit.DIAMOND
            if (isRed) {
                const khDrawn = drawForGeneral(state, judgingGeneral, 1)
                judgingGeneral.hand.push(...khDrawn)
                addLog(state, `【${name}】【恪守】判定红色（${cardFullName(judgeCard)}），摸${khDrawn.length}张牌`)
            }
            checkTiandu(state, judgingGeneral, judgeCard)
            const resume = extraContext.keshouResume as
                { attackerIndex: number; targetIndex: number; amount: number; cardId?: string; opts?: Record<string, unknown> } | undefined
            if (resume && resume.amount > 0) {
                const kAttacker = state.generals[resume.attackerIndex]
                const kTarget = state.generals[resume.targetIndex]
                if (kTarget?.alive) dealDamage(state, kAttacker ?? null, kTarget, resume.amount, resume.cardId, resume.opts)
            }
            break
        }
        case 'hongyi': {
            const hyResume = extraContext.hongyiResume as
                { attackerIndex: number; targetIndex: number; amount: number; cardId?: string; opts?: Record<string, unknown> } | undefined
            const hyAttacker = hyResume ? state.generals[hyResume.attackerIndex] : undefined
            const hyTarget = hyResume ? state.generals[hyResume.targetIndex] : undefined
            const hongyiJudgeRed = judgeSuit === CardSuit.HEART || judgeSuit === CardSuit.DIAMOND
            checkTiandu(state, judgingGeneral, judgeCard)
            if (!hyResume || !hyTarget) break
            let hyAmount = hyResume.amount
            if (hongyiJudgeRed) {
                if (hyTarget.alive) {
                    const hyDrawn = drawForGeneral(state, hyTarget, 1)
                    hyTarget.hand.push(...hyDrawn)
                    addLog(state, `【${name}】【弘仪】判定红色，受伤角色【${getGeneralName(hyTarget)}】摸${hyDrawn.length}张牌`)
                }
            } else {
                hyAmount = Math.max(0, hyAmount - 1)
                addLog(state, `【${name}】【弘仪】判定黑色，此伤害-1（${hyResume.amount} → ${hyAmount}）`)
            }
            if (hyAmount > 0 && hyTarget.alive) {
                dealDamage(state, hyAttacker ?? null, hyTarget, hyAmount, hyResume.cardId, hyResume.opts as any)
            }
            break
        }
        case 'tiandu_mou': {
            // 天妒（谋郭嘉）阴：获得判定牌；花色与以此技能弃置过的牌相同则受到1点无来源伤害
            const tdIdx = state.discard.findIndex(c => c.id === judgeCard.id)
            if (tdIdx >= 0) {
                state.discard.splice(tdIdx, 1)
                judgingGeneral.hand.push(judgeCard)
                addLog(state, `【${getGeneralName(judgingGeneral)}】【天妒】获得判定牌${cardFullName(judgeCard)}`)
            }
            const tdSuits = judgingGeneral.tianduDiscardedSuits ?? []
            if (tdSuits.includes(String(judgeCard.suit))) {
                addLog(state, `【${getGeneralName(judgingGeneral)}】【天妒】判定花色与以此法弃置过的牌相同，受到1点伤害`)
                dealDamage(state, null, judgingGeneral, 1)
            }
            break
        }
        case 'dingpin_sp': {
            // 定品（SP陈群）：黑色则该角色摸已损失体力张牌并封锁，红色则陈群翻面
            checkTiandu(state, judgingGeneral, judgeCard)
            const dpOwner = state.generals[extraContext.dingpinSpOwnerIndex ?? -1]
            if (!dpOwner?.alive) break
            const dpBlack = judgeSuit === CardSuit.SPADE || judgeSuit === CardSuit.CLUB
            if (dpBlack) {
                const dpLost = Math.max(0, judgingGeneral.maxHp - judgingGeneral.hp)
                const dpDrawn = dpLost > 0 ? drawForGeneral(state, judgingGeneral, dpLost) : []
                judgingGeneral.hand.push(...dpDrawn)
                const dpTargetIdx = state.generals.indexOf(judgingGeneral)
                dpOwner.dingpinSpBlocked = [...(dpOwner.dingpinSpBlocked ?? []), dpTargetIdx]
                addLog(state, `【${getGeneralName(judgingGeneral)}】【定品】判定${cardFullName(judgeCard)}为黑色，`
                    + `摸${dpDrawn.length}张牌（已损失${dpLost}点体力），本回合不能再对其发动`)
            } else {
                addLog(state, `【${getGeneralName(judgingGeneral)}】【定品】判定${cardFullName(judgeCard)}为红色，`
                    + `【${getGeneralName(dpOwner)}】翻面`)
                deps.flipGeneral(state, dpOwner, '定品判定为红色')
            }
            break
        }
        case 'zhangliang_jijun': {
            // 集军（张梁）：判定牌生效后，可选择获得或置于武将牌上作为“方”
            const zlIdx = Number(extraContext.zhangliang_jijun_ownerIndex ?? -1)
            const zlOwner = state.generals[zlIdx]
            if (zlOwner?.alive) {
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: zlIdx,
                    context: {
                        skillId: 'zhangliang_jijun_place',
                        skillName: '集军',
                        description: '获得判定牌，或将判定牌置于武将牌上，称为“方”',
                        options: [
                            { action: 'gain', label: '获得判定牌' },
                            { action: 'fang', label: '置于武将牌上，称为“方”' },
                        ],
                        zhangliang_jijun_placeId: judgeCard.id,
                    },
                })
            }
            break
        }
    }
    maybeJieLeijiAfterJudge(state, judgingGeneral, judgeCard)
    // 落英（界曹植）：判定牌生效后仍在弃牌堆时，其他角色的判定牌可被获得
    askLuoying(state, [judgeCard], judgingGeneral)
}

/**
 * 张角使用或打出【闪】后开雷击窗口（可选，目标为任意存活角色，含自己与敌方）。
 * 判定由被指定的角色承担（可被鬼才/缓释/鬼道改判，并按该角色触发天妒）。
 */
export function maybeTriggerLeiji(state: GameState, general: GeneralInstance): void {
    if (!general.alive) return
    const isJieLeiji = hasSkill(general, 'zhangjiao_jie_leiji')
    if (!hasSkill(general, 'zhangjiao_leiji') && !isJieLeiji) return
    // 没有牌可判定时不开窗口，避免卡住 pending
    if (state.deck.length === 0) return
    const selfIdx = state.generals.indexOf(general)

    // 界雷击①：使用/打出【闪】或使用【闪电】时，自己进行一次判定
    if (isJieLeiji) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: selfIdx,
            context: {
                skillId: 'zhangjiao_jie_leiji',
                skillName: '雷击',
                description: '你可以进行一次判定',
            },
        })
        addLog(state, `【${getGeneralName(general)}】可发动【雷击】进行一次判定`)
        return
    }

    const candidateIndices = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g, idx }) => g.alive && idx !== selfIdx)
        .map(({ idx }) => idx)
    if (candidateIndices.length === 0) return

    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_LEIJI_TARGET,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'zhangjiao_leiji',
            skillName: '雷击',
            description: '令一名其他角色判定：♠则你对其造成2点雷电伤害；♣则你回复1点体力并对其造成1点雷电伤害',
            candidateIndices,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【雷击】，令一名其他角色判定`)
}

/**
 * 界雷击②：张角的判定牌生效后，若为黑色，可令一名角色承担花色效果。
 * 作为独立函数导出，延时锦囊判定也可复用。
 */
export function maybeJieLeijiAfterJudge(state: GameState, general: GeneralInstance, judgeCard: Card): void {
    if (!general.alive || !hasSkill(general, 'zhangjiao_jie_leiji')) return
    if (judgeCard.suit !== CardSuit.SPADE && judgeCard.suit !== CardSuit.CLUB) return
    const candidates = state.generals
        .map((g, idx) => ({ g, idx }))
        .filter(({ g }) => g.alive)
        .map(({ idx }) => idx)
    if (candidates.length === 0) return
    const selfIdx = state.generals.indexOf(general)
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'zhangjiao_jie_leiji_after',
            skillName: '雷击',
            description: '判定为黑色：选择一名角色，♠造成2点雷电伤害；♣你回复1点体力并对其造成1点雷电伤害',
            candidateIndices: candidates,
            judgeCard,
        },
    })
    addLog(state, `【${getGeneralName(general)}】【雷击】判定${cardFullName(judgeCard)}为黑色，可选择一名角色`)
}

/**
 * 悲歌的花色效果结算。抽成函数是为了「弃一张牌的代价」能交给玩家先选：
 * 选完再回到这里按判定花色结算（梅花那一支还要再问伤害来源弃两张）。
 */
function applyBeigeSuitEffects(state: GameState, ctx: PendingContext, suit: CardSuit): void {
    const beigeVictim = state.generals[ctx.caiwenji_jie_beige_victimIndex as number]
    const beigeSourceIdx = (ctx.caiwenji_jie_beige_sourceIndex as number) ?? -1
    const beigeSource = beigeSourceIdx >= 0 ? state.generals[beigeSourceIdx] : undefined
    const beigeSwap = ctx.caiwenji_jie_beige_qvzhong === true
    const beigeHealTarget = beigeSwap ? beigeSource : beigeVictim
    const beigeDrawTarget = beigeSwap ? beigeSource : beigeVictim
    const beigeDiscardSource = beigeSwap ? beigeVictim : beigeSource
    const beigeFlipSource = beigeSwap ? beigeVictim : beigeSource
    if (suit === CardSuit.HEART) {
        if (beigeHealTarget?.alive && beigeHealTarget.hp < beigeHealTarget.maxHp) {
            recoverHp(state, beigeHealTarget, 1)
            addLog(state, `【${getGeneralName(beigeHealTarget)}】因【悲歌】回复1点体力（${beigeHealTarget.hp}/${beigeHealTarget.maxHp}）`)
        }
    } else if (suit === CardSuit.DIAMOND) {
        if (beigeDrawTarget?.alive) {
            const bd = drawForGeneral(state, beigeDrawTarget, 3)
            beigeDrawTarget.hand.push(...bd)
            addLog(state, `【${getGeneralName(beigeDrawTarget)}】因【悲歌】摸${bd.length}张牌`)
        }
    } else if (suit === CardSuit.CLUB) {
        if (!beigeDiscardSource?.alive) return
        // 「弃置两张牌」同样由被要求弃牌的人自己点，可以从手牌或装备区弃，不够两张就有几张弃几张
        const want = Math.min(2, ownPickableIds(beigeDiscardSource, true).length)
        if (want > 0 && pushPickOwnCardAsk(state, beigeDiscardSource, {
            skillId: 'caiwenji_jie_beige_discard',
            skillName: '悲歌',
            description: `【悲歌】：选择 ${want} 张牌弃置`,
            count: want,
            allowEquip: true,
            mandatory: true,
        })) return
        addLog(state, `【${getGeneralName(beigeDiscardSource)}】因【悲歌】没有牌可弃`)
    } else {
        if (beigeFlipSource?.alive) deps.flipGeneral(state, beigeFlipSource, '悲歌')
    }
}

// 悲歌代价：蔡文姬弃一张牌，弃哪张由她本人点
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'caiwenji_jie_beige_pay', ((
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
) => {
    const picked = takePickedCardIds(general, pending, data, true)
    if ('error' in picked) return picked
    const ctx = pendingCtx(pending)
    state.pendingResponseQueue.shift()
    const removed = removeCardFromHandOrEquip(state, general, picked.ids[0])
    if ('error' in removed) return removed
    // 移除函数自己已经把牌放进弃牌堆。这里再 push 一次会让「悲歌」每次弃牌都把
    // 同一张牌塞进弃牌堆两份，洗牌后牌堆里出现重牌，进而变成「弃两张」询问付不出
    // 的连锁故障（可复现：悲歌梅花 → 负载 [x, x] → 引擎拒 → 强制跳过）。
    addLog(state, `【${getGeneralName(general)}】【悲歌】弃置${cardFullName(removed)}`)
    applyBeigeSuitEffects(state, ctx, ctx.caiwenji_jie_beige_suit ?? CardSuit.NONE)
}) as ResponseHandler)

// 悲歌梅花：被要求弃牌的来源自己挑要弃的牌
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'caiwenji_jie_beige_discard', ((
    state: GameState,
    general: GeneralInstance,
    pending: PendingResponse,
    data: IntentRespond,
) => {
    const picked = takePickedCardIds(general, pending, data, true)
    if ('error' in picked) return picked
    state.pendingResponseQueue.shift()
    const cards: Card[] = []
    for (const id of picked.ids) {
        const removed = removeCardFromHandOrEquip(state, general, id)
        if ('error' in removed) return removed
        // 同上：移除函数已入弃牌堆，这里只收集日志用的牌
        cards.push(removed)
    }
    addLog(state, `【${getGeneralName(general)}】因【悲歌】弃置${cards.length}张手牌`)
}) as ResponseHandler)
