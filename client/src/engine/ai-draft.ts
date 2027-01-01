import { beginDecision, endDecision } from './ai-audit'
/**
 * 选将阶段评分：武将评分、让先判定、对手下一抓预测。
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
import { canPlayAsNegate, isBlackCard } from './card-utils'
import { cardNameLength } from './card-name-length'
import { chooseActionUnit, handleDiscard, handleEndTurn, handleYieldChoice } from './turn-manager'
import { AI_PLAYER_ID, currentPickFaction, handlePickYield, localDeployGenerals, localPickGeneral } from './local-match'
import { getRandomCursor, randomInt, setRandomCursor } from './rng'
import { synergyWeight } from './general-meta'
import { archetypeOf } from './general-archetypes'
import { bestDeployment, pickValue, positionScore, rankDeployments, type TagSlot } from './position-score'
import { hasTags, tagGeneralScore } from './tag-score'
import { expectedSlashes } from './deck-meta'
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
import { duplicateKeepDelta, keepTieBreak, skillKeepDelta, situationalKeepDelta } from './ai-keep'
import { macroBudget, macroScore, macroSearchPlan, pickMacroReps, sequentialStop, macroOf, MACRO_MARGIN, MACRO_REP_SPREAD, MACRO_SEQUENTIAL_FLOOR, expectimaxBudget, opponentWeights, combineBranches, responseBeliefKind, ismctsBudget, type MacroRepFunnel, type OpponentModel } from './ai-pimc'
import { ismcts, type IsmctsResult } from './ai-ismcts'
import { leafScore, valueOf } from './ai-value'
import { enemyPlans, exportDeckTop, exportMemory, guessHand, handDodgeChance, importDeckTop, importMemory, knownDeckTop, knownHand, knownSuits, rememberDeckTop } from './ai-memory'
import { declineOf, exportDeclines, importDeclines } from './public-events'
import { handTendencyOf, type HandTendency } from './hand-tendency'
import { lethalLine, responseOdds } from './lethal'
import { determinizeUnknown, publicViolations } from './ai-determinize'
// 旧的导出位置保持不变：checks 与批处理脚本仍从 local-ai 取这些函数
import { COMMANDER_FIT, FLANK_SKILL_SCORE, PRESSURE_COMMANDERS, SUPPORT_COMMANDERS, setDraftTrace, skillScoreOf } from './local-ai'
import { CORE_FLOOR, CORE_GAP, CORE_PARTNER_BONUS, CORE_PARTNER_WEIGHT, RIVAL_STEP_WEIGHT, compositionBonus, counterBonus, denialBonus, synergyBonus } from './ai-respond-helpers'

export type DraftScore = { base: number; synergy: number; denial: number; composition: number; counter: number; position: number; total: number }

export interface DraftContext {
    faction: Faction
    pickStep: number
    /**
     * 固定席位（欢乐成双 / 斗地主）：选将只决定“这名武将坐我这个座位好不好”，
     * 不做三人部署枚举，位置项直接取该座位的标签位置分。
     * 统率三军不传，位置项按“加入后最佳三人部署的提升”计算。
     */
    slot?: TagSlot
}

/**
 * 抓将评分拆解：base 看武将本身，position 看位置价值，其余看局势。
 * - 统率三军：position = 加入该武将后最佳三人部署价值的提升（`pickValue().deployGain`）
 * - 固定席位：position = 该席位的标签位置分（0–35，含配合与对位）
 */

export function draftScore(
    def: GeneralDefinition,
    myPicked: GeneralDefinition[],
    rivalPicked: GeneralDefinition[],
    ctx?: DraftContext,
): DraftScore {
    const base = scoreGeneral(def)
    const synergy = synergyBonus(def.id, myPicked)
    const denial = denialBonus(def.id, rivalPicked)
    const composition = compositionBonus(def.id, myPicked)
    const faction = ctx?.faction ?? Faction.COOL
    const counter = counterBonus(def, rivalPicked, faction, ctx?.slot)
    const position = ctx?.slot
        ? positionScore(def, 'commander', {
            faction,
            team: myPicked,
            rival: rivalPicked,
            slot: ctx.slot,
        }).total
        : pickValue(def, {
            faction,
            pickStep: ctx?.pickStep ?? 0,
            team: myPicked,
            rival: rivalPicked,
        }).deployGain
    // 位置项只做同强度下的排序修正；系数压到 0.5，避免位置先验盖过抢人与武将强度
    return {
        base, synergy, denial, composition, counter, position,
        total: base + synergy + denial + composition + counter + position * 0.5,
    }
}

export interface RivalPickPrediction {
    def: GeneralDefinition
    score: number
}

/**
 * 对手下一抓的预测：对手视角看「强度 + 与已选的配合 + 拆我方搭档」。
 * 不走 draftScore：抓将阶段每个候选都要预测一次，336 种布阵枚举会把决策拖慢一个量级。
 */
export function predictRivalPick(
    pool: GeneralDefinition[],
    rivalPicked: GeneralDefinition[],
    myPicked: GeneralDefinition[],
): RivalPickPrediction | null {
    let best: RivalPickPrediction | null = null
    for (const def of pool) {
        const score = scoreGeneral(def)
            + synergyBonus(def.id, rivalPicked)
            + denialBonus(def.id, myPicked)
        if (!best || score > best.score) best = { def, score }
    }
    return best
}

/**
 * 旧启发式评分（体力×10 + 技能权重/类型，3 血 −6）。只给标签表里还没有行的武将兜底，
 * 数值口径与标签表（0–100 位置分）不同，必须乘 LEGACY_GENERAL_SCORE_SCALE 再回传。
 */
export function legacyScoreGeneral(def: GeneralDefinition): number {
    if (!def) return 0
    let score = def.maxHp * 10
    // 衍生技（觉醒/发动后获得）也是武将战力的一部分，只算原生技能会把界邓艾这类武将算低
    for (const skill of [...(def.skills ?? []), ...(def.grantedSkills ?? [])]) {
        score += skillScoreOf(skill.id)
        if (skill.type === SkillType.ACTIVE) score += 5
        else if (skill.type === SkillType.LOCKED) score += 4
        else if (skill.type === SkillType.LIMITED) score += 2
        else if (skill.type === SkillType.AWAKENED) score += 1
        else score += 3
    }
    // 3 血武将容错更低，适当扣分
    if (def.maxHp <= 3) score -= 6
    return score
}

/**
 * 旧启发式 → 标签表口径的换算系数：四池标签将旧口径均值约 66、标签口径均值约 35，
 * ×0.5 后两者同量纲（约 33 vs 35），未补表的新批次武将不会因口径不同被系统性抬高或压低。
 */
export const LEGACY_GENERAL_SCORE_SCALE = 0.5

/**
 * 武将评分：有标签表的武将取 generals-tags.xlsx 的「统率三军六位置最高位置分」（0–100）；
 * 表内暂无标签的武将回退旧启发式并按 LEGACY_GENERAL_SCORE_SCALE 对齐口径。
 */
export function scoreGeneral(def: GeneralDefinition): number {
    if (!def) return 0
    const tagged = tagGeneralScore(def.id)
    if (tagged !== undefined) return tagged
    return legacyScoreGeneral(def) * LEGACY_GENERAL_SCORE_SCALE
}

/**
 * 位置角色先验（相对 `scoreGeneral` 的增量）：主帅要活到中后期，辅助/盾将适配、纯输出往后站；
 * 前锋位偏输出。量级约 ±40，不可直接叠加到布阵总分，只在 `deployRoleTerm` 里折算后使用。
 */
export function roleFitOf(def: GeneralDefinition, role: 'commander' | 'flank', faction: Faction): number {
    const category = archetypeOf(def.id)?.category
    if (role === 'commander') {
        let fit = COMMANDER_FIT[def.id] ?? 0
        if (faction === Faction.COOL && PRESSURE_COMMANDERS.includes(def.id)) fit += 6
        if (faction === Faction.WARM && SUPPORT_COMMANDERS.includes(def.id)) fit += 6
        if (category === '辅助' || category === '回复') fit += 8
        if (category === '防御') fit += 6
        if (category === '菜刀' || category === '直伤') fit -= 6
        return fit
    }
    let flankFit = 0
    if (category === '菜刀' || category === '直伤') flankFit += 6
    if (category === '控制') flankFit += 3
    if (category === '辅助' || category === '回复') flankFit -= 3
    return flankFit + (def.skills ?? []).reduce((sum, skill) => sum + (FLANK_SKILL_SCORE[skill.id] ?? FLANK_SKILL_SCORE[skillBaseId(skill.id)] ?? 0), 0)
}

/** 整将评分：强度 + 三血容错调整 + 位置角色先验（选将/让先阶段用） */
export function scoreGeneralForRole(def: GeneralDefinition, role: 'commander' | 'flank', faction: Faction): number {
    const base = scoreGeneral(def)
    return role === 'commander'
        ? base + def.maxHp * 4 + roleFitOf(def, role, faction)
        : base + roleFitOf(def, role, faction)
}

/**
 * 布阵时角色先验的折算系数：先归一化到 ±6，再乘以 0.25，最大只摆动 ±1.5 分。
 * 位置适配由标签分（`positionScore`）主导，这里只做近似并列时的取舍。
 */
export const ROLE_FIT_WEIGHT = 0.25

export function deployRoleTerm(def: GeneralDefinition, position: Parameters<typeof positionScore>[1], faction: Faction): number {
    const fit = roleFitOf(def, position === 'commander' ? 'commander' : 'flank', faction)
    return Math.max(-6, Math.min(6, fit / 4)) * ROLE_FIT_WEIGHT
}

export interface PickYieldDecision {
    yield: boolean
    coreCount: number
    topScore: number
    reason: string
}

export function coreScoreOf(def: GeneralDefinition, pool: GeneralDefinition[]): number {
    let score = scoreGeneral(def)
    let partners = 0
    for (const other of pool) {
        if (other.id === def.id) continue
        const weight = synergyWeight(def.id, other.id)
        if (weight >= CORE_PARTNER_WEIGHT) partners += 1
        score += Math.min(4, Math.max(0, weight)) * 0.5
    }
    return score + partners * CORE_PARTNER_BONUS
}

export function decidePickYield(
    pool: GeneralDefinition[],
    scoreOf: (def: GeneralDefinition) => number = (def) => coreScoreOf(def, pool),
): PickYieldDecision {
    if (pool.length === 0) return { yield: false, coreCount: 0, topScore: 0, reason: '空池' }
    const ranked = pool
        .map((def) => ({ def, score: scoreOf(def) }))
        .sort((a, b) => b.score - a.score || a.def.id.localeCompare(b.def.id))
    const topScore = ranked[0].score
    const coreCount = ranked.filter((entry) => entry.score >= topScore - CORE_GAP).length
    if (topScore < CORE_FLOOR) {
        return { yield: false, coreCount, topScore, reason: '池内没有明显核心，先选' }
    }
    if (coreCount >= 2) {
        return { yield: true, coreCount, topScore, reason: `${coreCount} 个核心，让先锁定两个` }
    }
    return { yield: false, coreCount, topScore, reason: '仅一个核心，先选' }
}

export function aiDraftRaw(state: GameState, playerId: string = AI_PLAYER_ID): boolean {
    const aiFaction = state.players[playerId]?.faction
    if (!aiFaction) return false

    if (state.phase === GamePhase.GENERAL_PICK) {
        if (state.pickState?.waitingForPickYield) {
            // 暖色方决定选将顺序：核心数量决定先选/让先（见 decidePickYield）
            if (aiFaction === Faction.WARM) {
                const decision = decidePickYield(state.pickState.pool)
                handlePickYield(state, Faction.WARM, decision.yield)
                return true
            }
            return false
        }
        if (currentPickFaction(state) !== aiFaction) return false
        const pick = state.pickState
        if (!pick) return false
        const taken = new Set([...pick.warmPicked, ...pick.coolPicked].map((g) => g.id))
        const candidates = pick.pool.filter((g) => !taken.has(g.id))
        if (candidates.length === 0) return false

        // 我方已选（用于补齐组合）与对手已选（用于抢人）
        const myPicked = aiFaction === Faction.WARM ? pick.warmPicked : pick.coolPicked
        const rivalPicked = aiFaction === Faction.WARM ? pick.coolPicked : pick.warmPicked

        // 对手下一抓的预测：我拿走这个候选后，对手只能退而求其次，差额算作我方收益
        const rivalNow = predictRivalPick(candidates, rivalPicked, myPicked)
        let best = candidates[0]
        let bestScore = -Infinity
        const graded: Array<{ id: string; score: number }> = []
        // 拆解只给审计用：`--draft-audit` 要回答「这个选择是被 base 还是被抢人步决定的」，
        // 只有总分时无法归因，只能靠猜。
        const partsOf: Array<{ id: string; parts: Record<string, number> }> = []
        for (const def of candidates) {
            // 武将本身强度 + 位置价值 + 己方配合 + 拆对方配合 + 阵容缺口
            const scoreParts = draftScore(def, myPicked, rivalPicked, {
                faction: aiFaction,
                pickStep: pick.pickStep,
            })
            const base = scoreParts.total
            const rivalAfter = predictRivalPick(
                candidates.filter((c) => c.id !== def.id),
                rivalPicked,
                [...myPicked, def],
            )
            // 对手还没选人时谈不上“预判下一抓”，抢人价值由 denial/阵容缺口项表达
            const denialStep = rivalPicked.length > 0 && rivalNow && rivalAfter
                ? rivalNow.score - rivalAfter.score
                : 0
            const score = base + denialStep * RIVAL_STEP_WEIGHT
            graded.push({ id: def.id, score: Math.round(score) })
            partsOf.push({
                id: def.id,
                parts: {
                    base: scoreParts.base,
                    synergy: scoreParts.synergy,
                    denial: scoreParts.denial,
                    composition: scoreParts.composition,
                    counter: scoreParts.counter,
                    position: scoreParts.position,
                    rivalStep: denialStep * RIVAL_STEP_WEIGHT,
                },
            })
            if (score > bestScore) {
                bestScore = score
                best = def
            }
        }
        setDraftTrace({
            phase: 'pick',
            candidates: graded.map((g) => ({ ...g, chosen: g.id === best.id })),
            chosenId: best.id,
            pickParts: partsOf,
        })
        return !('error' in localPickGeneral(state, aiFaction, best.id))
    }

    if (state.phase === GamePhase.DEPLOY) {
        const deployed = state.generals.some((g) => g.playerId === playerId)
        if (deployed) return false
        const pick = state.pickState
        if (!pick) return false
        const picked = aiFaction === Faction.WARM ? pick.warmPicked : pick.coolPicked
        if (picked.length < 3) return false

        const rivalPicked = aiFaction === Faction.WARM ? pick.coolPicked : pick.warmPicked
        const ctx = { faction: aiFaction, pickStep: 16, team: picked, rival: rivalPicked }
        // 阵容按位置选：三人与座次一起枚举，只按位置适配取最优。
        // 先加武将强度会把“选哪三人”退化成先挑三个最强的、再排主帅和边锋。
        // 对手座次未知，按最克我方的一手估算（minimax），不用对手平均能力
        const ranked = rankDeployments(picked, ctx, (def, position, groupCtx) =>
            positionScore(def, position, { ...groupCtx, matchupModel: 'worst' }).total
            + deployRoleTerm(def, position, aiFaction))
        const best = ranked[0]
        if (!best) return false
        const { commander, flankA, flankB } = best.assignment
        if (!commander || !flankA || !flankB) return false
        const seatScore = (id: string) => {
            const seat = best.positions.find((p) => best.assignment[p.position]?.id === id)
            return seat ? Math.round(seat.total) : 0
        }
        setDraftTrace({
            phase: 'deploy',
            candidates: picked.map((g) => ({
                id: g.id,
                score: seatScore(g.id),
                chosen: g.id === commander.id,
            })),
            chosenId: commander.id,
        })
        return !('error' in localDeployGenerals(state, aiFaction, commander.id, flankA.id, flankB.id))
    }

    return false
}

export function aiDraft(state: GameState, playerId: string = AI_PLAYER_ID): boolean {
    const dc = beginDecision(state, playerId, 'draft')
    const progressed = aiDraftRaw(state, playerId)
    if (progressed && dc) {
        const pick = state.pickState
        endDecision(dc, 'draft', 'draft', [], {
            phase: String(state.phase),
            picked: pick ? [...pick.warmPicked, ...pick.coolPicked].map((g) => g.id) : [],
        })
    }
    return progressed
}
