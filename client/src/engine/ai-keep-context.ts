import { experimentOn, noteExperiment } from './ai-variant'
import { aiHasWeapon } from './ai-equip'
import { focusMargin } from './ai-taunt'
import { generalHasSkillMaybe as knowsSkill } from './skill-state'
/**
 * 手牌保留价值：KeepContext 的构建与应用。
 *
 * 依赖方向：与 local-ai.ts 互相引用（函数体延迟求值），不参与模块顶层计算。
 */
import {
    ActionUnitType,
    BasicCardName,
    Card,
    CardCategory,
    CardSuit,
    EquipmentCardName,
    EquipSlot,
    Faction,
    GamePhase,
    GameMode,
    GameState,
    GeneralDefinition,
    ResponseType,
    SeatRole,
    SkillType,
    TrickCardName,
    TurnPhase,
} from 'sgsoffline-shared'
import { getActiveGeneral, checkGameOver, getAttackRange, getHandLimit } from './game-state'
import { getGeneralById, getSkillDefById, skillBaseId, skillMatches } from './generals'
import { canPlayAsNegate, isBlackCard, isDodgeCard, isPeachCard, isSlashCard } from './card-utils'
import { cardNameLength } from './card-name-length'
import { chooseActionUnit, handleDiscard, handleEndTurn, handleYieldChoice } from './turn-manager'
import { AI_PLAYER_ID, currentPickFaction, handlePickYield, localDeployGenerals, localPickGeneral } from './local-match'
import { getRandomCursor, randomInt, setRandomCursor } from './rng'
import { synergyWeight } from './general-meta'
import { bestDeployment, pickValue, positionScore, rankDeployments } from './position-score'
import { deckMetaOf } from './deck-meta'
import {
    BASE_SCORE, NEGATE_THRESHOLD, PASS_SCORE, PLAN_BONUS, choosePlan, deckInfo, equipmentScore,
    estimateAction, holdPenalty, isWeak, matchTempo, negateScore, presetPriority, targetScore, enemyRankScore,
    reachableFocus, viableActions,
    turnValueOf, type ActionEstimate, type PlanKind,
} from './ai-policy'
import { OBJECTIVE_TARGET_BONUS, detectObjective, objectiveFocusIndex, type ObjectivePlan } from './ai-objective'
import { decideUnregisteredSkill } from './ai-skill'
import { threatLevel } from './ai-taunt'
import { bestGiftTarget, bestGiftTargetByNeed, cardFit, cardNeedScore, damageBackfire, lossBenefit, suitAffinity } from './ai-synergy'
import { analyzeStrategy } from './ai-strategy'
import { chainSplashValue, dodgeHoldValue, delayedSuccessChance, evaluateAoe, negateRisk, predictAoe, predictDuel, predictSlash, slashDamageAgainst, slashNature, teamView } from './ai-forecast'
import { damageAppetite, damageSeverity } from './ai-damage'
import { planGuanxing } from './ai-guanxing'
import { duplicateEquipPenalty, duplicateKeepDelta, isAttributeSlash, keepBaseOf, keepTieBreak, longdanTheftDelta, skillKeepDelta, situationalKeepDelta } from './ai-keep'
import { macroBudget, macroScore, macroSearchPlan, pickMacroReps, sequentialStop, macroOf, MACRO_MARGIN, MACRO_REP_SPREAD, MACRO_SEQUENTIAL_FLOOR, expectimaxBudget, opponentWeights, combineBranches, responseBeliefKind, ismctsBudget, type MacroRepFunnel, type OpponentModel } from './ai-pimc'
import { ismcts, type IsmctsResult } from './ai-ismcts'
import { leafScore, valueOf } from './ai-value'
import { enemyPlans, exportDeckTop, exportMemory, guessHand, handDodgeChance, importDeckTop, importMemory, knownDeckTop, knownHand, knownSuits, rememberDeckTop } from './ai-memory'
import { declineOf, exportDeclines, importDeclines } from './public-events'
import { handTendencyOf, type HandTendency } from './hand-tendency'
import { lethalLine, responseOdds } from './lethal'
import { determinizeUnknown, publicViolations } from './ai-determinize'
// 旧的导出位置保持不变：checks 与批处理脚本仍从 local-ai 取这两个函数
import { GeneralView, discardContext, discardContextDelta, enemySlashAttempts, isDamageCardLike, junkCardIds, keepCtx, surplusCardIds } from './local-ai'

/**
 * 保留价值的静态底价：只由牌本身决定。
 * 数值的唯一来源在 `ai-keep.keepBaseOf`（保留值与使用值同表），这里只保留旧导出名。
 */
export function staticKeepValue(card: Card): number {
    return keepBaseOf(card)
}

/**
 * 当前决策的情境。同一张牌在不同局面下价值不同：
 * 残血时闪/酒更值钱，满血且没人打得到时闪可以让路，
 * 能斩杀时杀/酒/武器更值钱。
 */
export interface KeepContext {
    self?: GeneralView
    /** 敌方下一轮预计能落到自己身上的【杀】（已扣除手里已有的闪） */
    hpPressure: number
    /** 自己这回合是否能直接砍到一个残血敌人 */
    killWindow: boolean
    /** 我方（含自己）手里的桃数 */
    teamPeaches: number
    /** 技能留牌模型：按武将偏好、延时锦囊与潜袭威胁调整 */
    skillModel: boolean
    /** 重复牌衰减：第 3 张闪/杀开始降值 */
    duplicateModel: boolean
    allyJudgeNeedsNegate: boolean
    qianxiPressure: boolean
    /**
     * 敌方整体更想要【杀】(>0) 还是更想要【闪】(<0)：按敌人手牌倾向 slash − dodge 求和。
     * 只给龙胆武将做杀/闪等价取舍用：杀闪在自己手里一样，就别留敌人更想拿走的那张。
     */
    theftBias: number
    /**
     * 队内集火余量：>0 自己最该挨打，<0 队友更该挨打。
     * 只用于「留牌会不会自毁」的判断（空城留无懈、将来类似的空手型技能）。
     */
    teamFocus: number
    /**
     * 支付能不能按「本回合目标」定价（`experiments.pay_intent`，默认关）。
     * 关着时支付路径仍是纯底价，只有爵制/制衡这类显式调用 `payCostList` 的地方走目标定价。
     */
    payIntent: boolean
    /** 「废牌」判定线（xperiments.junk_line_70 时 70，否则 60） */
    junkLine: number
}

export function buildKeepContext(state: GameState, playerId: string, selfIndex?: number): KeepContext {
    const faction = state.players[playerId]?.faction
    const self = selfIndex !== undefined && selfIndex >= 0 ? state.generals[selfIndex] : undefined
    const skillModel = experimentOn(faction, 'keep_skill_model', true)
    const duplicateModel = experimentOn(faction, 'keep_duplicate_decay', true)
    let hpPressure = 0
    let teamPeaches = 0
    let killWindow = false
    let allyJudgeNeedsNegate = false
    let qianxiPressure = false
    let theftBias = 0
    if (faction) {
        for (const g of state.generals) {
            if (!g.alive) continue
            if (g.faction === faction) {
                teamPeaches += g.hand.filter(isPeachCard).length
                continue
            }
            if (self && getAttackRange(self, g, state.generals).inRange && g.hp <= 1) killWindow = true
        }
        if (self) {
            // 己方手牌是明牌：手里有几张闪就抵消几刀，剩下的才是真压力
            let attempts = 0
            for (let index = 0; index < state.generals.length; index++) {
                const g = state.generals[index]
                if (!g.alive || g.faction === faction) continue
                // 够不到的敌人出不了杀
                if (!getAttackRange(g, self, state.generals).inRange) continue
                let slashes = enemySlashAttempts(g, deckMetaOf(state), state)
                // 已知手牌里的【杀】不是猜测：诸葛连弩/咆哮能突破每回合一张的限制，
                // 手里攥着多张杀时不能只按手牌张数的期望值算威胁。
                const knownSlashes = knownHand(state, index).filter(isSlashCard).length
                if (knownSlashes > 0) {
                    const multiSlash = aiHasWeapon(state, g, EquipmentCardName.CROSSBOW)
                        || knowsSkill(g, 'zhangfei_paoxiao')
                    slashes = multiSlash ? Math.max(slashes, knownSlashes) : Math.max(slashes, 1)
                }
                attempts += slashes
            }
            hpPressure = Math.max(0, attempts - self.hand.filter(isDodgeCard).length)
            if (skillModel) {
                const judgedAllies = state.generals.filter((g) =>
                    g.alive && g.faction === faction && (g.judgeZone?.length ?? 0) > 0)
                allyJudgeNeedsNegate = self.hand.length > 3
                    && judgedAllies.some((g) => !g.hand.some((c) => canPlayAsNegate(g, c)))
                qianxiPressure = state.generals.some((g) =>
                    g.alive && g.faction !== faction && knowsSkill(g, 'madai_qianxi')
                    && getAttackRange(g, self, state.generals).distance <= 1)
                // 龙胆武将（杀/闪等价）：看敌人整体更想要【杀】还是【闪】，
                // 别把敌人更想拿走利用的那张留在手里（见 longdanTheftDelta）
                if (knowsSkill(self, 'zhaoyun_longdan')) {
                    for (const g of state.generals) {
                        if (!g.alive || g.faction === faction) continue
                        const t = handTendencyOf(g)
                        theftBias += t.slash - t.dodge
                    }
                }
            }
        }
    }
    if (skillModel && self
        && (allyJudgeNeedsNegate || qianxiPressure || self.hand.some((c) => skillKeepDelta(c, self) !== 0))) {
        noteExperiment('keep_skill_model')
    }
    if (duplicateModel && self && self.hand.some((c) => duplicateKeepDelta(c, self.hand) < 0)) {
        noteExperiment('keep_duplicate_decay')
    }
    return {
        self,
        hpPressure: Math.min(3, hpPressure),
        killWindow,
        teamPeaches,
        skillModel,
        duplicateModel,
        allyJudgeNeedsNegate,
        qianxiPressure,
        theftBias,
        teamFocus: selfIndex !== undefined && selfIndex >= 0 ? focusMargin(state, selfIndex) : 0,
        payIntent: faction ? experimentOn(faction, 'pay_intent', false) : false,
        junkLine: faction && experimentOn(faction, 'junk_line_70', false) ? 70 : 60,
    }
}

/**
 * 牌价值的第一层：**静态底价**。只由牌本身决定，跟局面无关（桃 100 / 闪 90 / 杀 80 …）。
 * 拆出这一层是为了让「目标修正」能被单独观测：底价相同的两张牌，修正后可以差出一个量级。
 */
export function keepBaseValue(card: Card): number {
    return staticKeepValue(card)
}

/**
 * 牌价值的第二层：**目标修正**。同一张牌在这回合值多少，取决于要达成什么：
 * 被压着打要留闪、能斩杀要留杀与酒、满血且队里桃够时桃可以让路。
 */
export function keepObjectiveDelta(
    card: Card,
    self: GeneralView | undefined,
    ctx: Pick<KeepContext, 'hpPressure' | 'killWindow' | 'teamPeaches'>,
): number {
    const base = keepBaseValue(card)
    return applyKeepContext(base, card, self, ctx) - base
}

export function applyKeepContext(
    base: number,
    card: Card,
    self: GeneralView | undefined,
    ctx: Pick<KeepContext, 'hpPressure' | 'killWindow' | 'teamPeaches'>,
): number {
    if (!self) return base
    const lowHp = self.hp <= 2
    const fullHp = self.hp >= self.maxHp
    const pressured = ctx.hpPressure >= 0.9
    const quiet = ctx.hpPressure < 0.4
    let v = base
    if (isPeachCard(card)) {
        // 残血且队里只有这一张桃：比什么都金贵
        if (lowHp && ctx.teamPeaches <= 1) v += 8
        // 满血、队里桃够分：这张桃可以当成普通资源弃掉
        else if (fullHp && ctx.teamPeaches >= 2) v -= 12
    } else if (isDodgeCard(card)) {
        if (lowHp) v += 8
        if (pressured) v += 10
        else if (quiet && self.hp >= 3) v -= 14
    } else if (isSlashCard(card)) {
        if (ctx.killWindow) {
            // 一回合只能出一张杀（除非诸葛连弩）：斩杀窗口的加成按手里杀数摊薄，
            // 否则第二张普通杀也会压过残血时的闪，弃牌阶段反而把闪丢掉。
            const slashCount = self.hand.filter(isSlashCard).length
            v += Math.round(23 / Math.max(1, slashCount))
        }
        // 自己穿【藤甲】时，属性杀留在手里可能被【顺手牵羊】顺走反破自己的藤甲：
        // 弃牌阶段优先弃属性杀、留普通杀，避免给对手递刀。
        if (self.equip?.armor?.name === EquipmentCardName.VINE && isAttributeSlash(card)) v -= 14
    } else if (card.name === BasicCardName.WINE) {
        // 酒既能配合斩杀，也能在自己濒死时当桃
        if (ctx.killWindow) v += 18
        if (lowHp) v += 12
    } else if (card.category === CardCategory.EQUIPMENT) {
        if (card.equipSlot === EquipSlot.ARMOR && pressured) v += 6
        else if (card.equipSlot === EquipSlot.PLUS_HORSE && pressured) v += 5
        else if (card.equipSlot === EquipSlot.WEAPON && ctx.killWindow) v += 5
        else if (card.equipSlot === EquipSlot.MINUS_HORSE && ctx.killWindow) v += 3
    }
    return v
}

export function keepValue(card: Card, subject?: GeneralView): number {
    const ctx = keepCtx
    if (!ctx) return staticKeepValue(card) + keepTieBreak(card)
    return contextualKeepValue(card, subject ?? ctx.self, ctx)
}

export function contextualKeepValue(card: Card, subject: GeneralView | undefined, ctx: KeepContext): number {
    // 两层：静态底价 + 目标修正；其后的技能/潜袭/同名衰减仍是「同目标下的细分偏好」
    let value = keepBaseValue(card) + keepObjectiveDelta(card, subject, ctx)
    if (subject) {
        if (ctx.skillModel) {
            value += skillKeepDelta(card, subject)
            // 延时锦囊/潜袭威胁只看自己手里的牌，替别人选弃牌时不套用
            if (subject === ctx.self) {
                value += situationalKeepDelta(card, ctx)
                value += longdanTheftDelta(card, subject, ctx)
                value += kongchengFocusDelta(card, subject, ctx)
            }
        }
        if (ctx.duplicateModel) {
            value += duplicateKeepDelta(card, subject.hand)
            // 同一栏已经穿着更强的装备：手里这件只剩换装料价值
            value += duplicateEquipPenalty(card, subject)
        }
    }
    return value + keepTieBreak(card)
}

/**
 * 空城诸葛的留牌取舍。
 *
 * 空城是「没有手牌才生效」，所以留牌天然与空城冲突。但要不要留不只看他自己：
 *  - 队友嘲讽更高（`teamFocus < 0`）：没人打他，空城本来就用不上；这时手里的无懈能替队友
 *    解【乐不思蜀】/挡【决斗】，桃是团队资源，杀和其他牌是下回合的行动力——留着更值钱。
 *  - 他本人就是集火对象（`teamFocus >= 0`）：把牌打空才是最好的防御，无懈和散牌先出掉；
 *    但桃仍要留最后一张（空城只挡【杀】和【决斗】，南蛮/万箭/火攻照样掉血）。
 */
export function kongchengFocusDelta(
    card: Card,
    self: GeneralView | undefined,
    ctx: Pick<KeepContext, 'teamFocus'>,
): number {
    if (!self || !knowsSkill(self, 'zhugeliang_kongcheng')) return 0
    const sheltered = ctx.teamFocus < 0
    if (card.name === TrickCardName.NEGATE) return sheltered ? 8 : -10
    if (card.name === BasicCardName.PEACH) return sheltered ? 6 : 2
    if (isSlashCard(card)) return sheltered ? 4 : -4
    return sheltered ? 2 : -6
}

/**
 * 制衡（孙权 / 界孙权）该交哪几张。
 *
 * - 桃、无懈是团队牌：受压/残血（或队友被判延时锦囊）保留；安全进攻窗口只留一张保底，
 *   多余份可以换掉。
 * - 闪通常换掉：只在被压制或残血时保留，否则优先作为支付料。
 * - 废牌与超量核心牌优先；制衡张数已经较大（至少两张）时，可再拿低价值【杀】补足——
 *   大过牌拿回【杀】的概率高，不必死攥。伤害锦囊（决斗/火攻/AOE）仍不交。
 */
export function zhihengPayCards(hand: Card[], ctx: KeepContext, subject?: GeneralView): string[] {
    const who = subject ?? ctx.self
    const pressured = ctx.hpPressure > 0 || (who ? who.hp <= 2 : false)
    const safeWindow = !pressured && ctx.killWindow
    const byKeep = (cards: Card[]) => [...cards].sort((a, b) =>
        contextualKeepValue(b, who, ctx) - contextualKeepValue(a, who, ctx))
    const keepIds = new Set<string>()

    const peaches = byKeep(hand.filter(isPeachCard))
    const keepPeach = pressured ? peaches.length : Math.min(1, peaches.length)
    peaches.slice(0, keepPeach).forEach((c) => keepIds.add(c.id))

    const negates = byKeep(hand.filter((c) => c.name === TrickCardName.NEGATE))
    const keepNegate = pressured || ctx.allyJudgeNeedsNegate || !safeWindow
        ? negates.length : Math.min(1, negates.length)
    negates.slice(0, keepNegate).forEach((c) => keepIds.add(c.id))

    if (pressured) {
        for (const c of hand.filter(isDodgeCard)) keepIds.add(c.id)
    }
    // 伤害锦囊不是普通牌差：换掉就是自断一刀；【杀】只在大制衡时补位
    for (const c of hand.filter((card) => isDamageCardLike(card) && !isSlashCard(card))) {
        keepIds.add(c.id)
    }

    const payIds = payCostList(hand, ctx, 3, who, [...keepIds], 80).map((card) => card.id)
    const paid = new Set<string>([
        ...junkCardIds(hand, 3, who),
        ...surplusCardIds(hand),
        ...payIds.filter((id) => !keepIds.has(id)),
    ])
    let result = [...paid].slice(0, 3)
    if (result.length >= 2) {
        const slashes = byKeep(hand.filter(isSlashCard))
        for (const slash of slashes) {
            if (result.length >= 3) break
            if (!result.includes(slash.id)) result.push(slash.id)
        }
    }
    return result.slice(0, 3)
}

export function keepValueInContext(state: GameState, playerId: string, selfIndex: number, card: Card): number {
    const ctx = buildKeepContext(state, playerId, selfIndex)
    return contextualKeepValue(card, ctx.self, ctx)
}

/**
 * 「为某个技能支付牌」时的候选顺序：同一张牌的代价取决于这回合想干什么。
 *
 * 静态保留值把桃/无懈按纯价值排到最高，但只要能砍到残血敌人（`killWindow`），
 * 多出来的防守牌就换不来这一刀的收益：留一张桃、留一张无懈就够挡关键一刀/关键锦囊，
 * 多余的份该让位给能打出去的牌（杀、伤害锦囊）。
 *
 * 只有「多余的份」贬值（第 2 张起），所以不会出现「为了支付把桃交光」。
 * 没有进攻窗口、或正被砍（`hpPressure > 0`）时不改，保留值原样返回。
 */
export function payCostList(
    hand: Card[],
    ctx: KeepContext,
    count: number,
    subject?: GeneralView,
    excludeIds: string[] = [],
    maxValue = Number.POSITIVE_INFINITY,
): Card[] {
    const who = subject ?? ctx.self
    const seen = new Map<string, number>()
    const ordinals = new Map<string, number>()
    for (const card of hand) {
        const nth = (seen.get(card.name) ?? 0) + 1
        seen.set(card.name, nth)
        ordinals.set(card.id, nth)
    }
    const scored = hand
        .filter((card) => !excludeIds.includes(card.id))
        .map((card) => {
            const nth = ordinals.get(card.id) ?? 1
            let value = contextualKeepValue(card, who, ctx)
            if (ctx.killWindow && nth >= 2 && ctx.hpPressure === 0) {
                if (isPeachCard(card)) value -= 24
                else if (card.name === TrickCardName.NEGATE && !ctx.allyJudgeNeedsNegate) value -= 18
            }
            return { card, value }
        })
        .filter(({ value }) => value < maxValue)
        .sort((a, b) => a.value - b.value)
        .slice(0, Math.max(0, count))
    return scored.map(({ card }) => card)
}

export function discardKeepDelta(state: GameState, playerId: string, selfIndex: number, card: Card): number {
    return discardContextDelta(card, discardContext(state, playerId, selfIndex))
}



