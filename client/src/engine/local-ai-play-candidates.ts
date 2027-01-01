/**
 * aiPlayOne 的候选生成中段：剩余【杀】与【决斗】的收尾、群体锦囊、爬塔专属锦囊等分支。
 * 从 local-ai-play.ts 整段搬出，入参只有 aiPlayOne 已建好的局面快照与闭包；候选分支只「报价」，
 * 不写局面、不改局部变量，因此整体外移不改变任何决策。
 */
import './game-actions/xiaofan-usable'
import './local-ai-state'
import { aiArmorCard, aiArmorName, aiHasArmor, aiHasWeapon, aiWeaponCard } from './ai-equip'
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
    TrickType,
    TurnPhase,
} from 'sgsoffline-shared'
import { getAttackRange, getHandLimit, getSeatDistance, isSlashLikeCard } from './game-state'
import { huojunSkillBudget, qiaosiSideOf, qiaosiSides, XUFUREN_DONGGANG, XUFUREN_ZHIRU, xufurenSkillUsable } from './game-actions/zaozhi-skills'
import { getGeneralById } from './generals'
import { isLordRole } from './lord-role'
import { isBlackCard, isDodgeCard, isPeachCard, isRedCard, isSlashCard, longnuConvertedSlash } from './card-utils'
// 必须起别名：wangbi / card-play-tail 也各导出一份同名 isDamageCard，
// 打包时同名导出会被改名，裸名引用在批量子进程里会变成 `isDamageCard is not defined`。
import { cardsDiscardedThisTurn, isDamageCard as isDamageCardShared } from './game-actions/generals-shared'
import { zhuweiBlockedReason } from './game-actions/lukang-shan-skills'
import { wumouConvertsToSlash } from './game-actions/lvbu-shen-skills'
import { fuyaoAvailableNames, fuyaoShownCardIds } from './game-actions/zu-zhuge-misc-skills'
import { virtualTrickUsable } from './game-actions/skill-candidates'
import './card-name-length'
import './game-actions/target-registry'
import { getCentralCards, getDiscardPileCards, wineUsableThisTurn, wukuangMiddleNoLimit } from './game-actions/base'
import './game-actions/skill-packs-load'
import './turn-manager'
import './game-actions/skill-core'
import './game-actions/card-play-tail'
import './game-actions/respond-tail'
import './game-actions/skill-resolve'
import './game-actions/skill-use'
import { currentPhaseKey, currentRound, kingdomOf, slashQuota } from './game-actions/base'
import './game-actions/respond'
import './local-match'
import { slashMaxTargets } from './game-actions/card-play'
import './rng'
import './general-meta'
import './position-score'
import { deckMetaOf } from './deck-meta'
import {
    BASE_SCORE, NEGATE_THRESHOLD, PASS_SCORE, PLAN_BONUS, choosePlan, deckInfo, equipmentScore,
    estimateAction, holdPenalty, isWeak, matchTempo, negateCounterDirection, negateScore, presetPriority, targetScore, enemyRankScore,
    reachableFocus, viableActions,
    turnValueOf, type ActionEstimate, type PlanKind,
} from './ai-policy'
import './ai-objective'
import './ai-objective-hint'
import './ai-skill'
import { tauntScore, tauntVector } from './ai-taunt'
import './ai-synergy'
import { analyzeStrategy } from './ai-strategy'
import { chainSplashValue, delayedSuccessChance, doomedFlankInfo, aoeImmune, evaluateAoe, negateRisk, predictAoe, predictDuel, predictSlash, slashDamageAgainst, slashNature, teamView } from './ai-forecast'
import { damageBackfire } from './ai-synergy'
import { damageAppetite, damageSeverity, damageTriggerValue } from './ai-damage'
import './ai-guanxing'
import {
    duplicateEquipPenalty, duplicateKeepDelta, equipKeepValue, keepBaseOf, keepTieBreak,
    skillKeepDelta, situationalKeepDelta, trickKeepValue,
} from './ai-keep'
import './ai-pimc'
import './ai-ismcts'
import './ai-value'
import { enemyPlans, guessHand, handDodgeChance, predictEnemyTurn } from './ai-memory'
import './public-events'
import './hand-tendency'
import { killEndsGame, lethalLine, responseOdds } from './lethal'
import './ai-determinize'
import './ai-draft'
import './ai-draft'
import { keepValue } from './ai-keep-context'
import './ai-keep-context'
import {
    ROLLOUT_MAX_CANDIDATES, ROLLOUT_PLIES, ROLLOUT_SAMPLES, ROLLOUT_TIE_WINDOW,
    VALUE_MAX_CANDIDATES, VALUE_SWAP_MARGIN, VALUE_TIE_WINDOW,
    aiChooseUnit, applyPlayAction, applyRespondPatches, distanceTo, expectimaxRollout, finishRespond,
    initAiMcts, ismctsSearch, pickDirection, respondKeyOf, rolloutAction, rolloutNegate, rolloutRespond,
    sampleWorld, spareDraws, stealSlotOf, withSampledWorld,
} from './ai-sim'
import type { PlayAction } from './ai-sim'
import './local-ai-play-tail'
import { borrowSwordPairOk, canCardTarget, zhichiImmuneNow } from './legal-actions'
import { findFangzongBlock } from './game-actions/huaman-skills'
import { generalHasSkillMaybe as knowsSkill, tiaoxinSkillIdOf } from './skill-state'
import './pending-context'
import './ai-audit'
import './ai-teach'
import { noteExperiment } from './ai-variant'
import {
    EQUIP_SLOTS,
    blockedByKongcheng,
    blockedByWeimu,
    canWeijing,
    cardRiches,
    cardRichness,
    enemyTargetScore,
    evaluateBorrowAlly,
    firstFilledSlot,
    firstHandEquipCard,
    holdsLastHandForAoe,
    hongyuanDrawWorth,
    hongyuanPicks,
    negateOptions,
    otherAliveIndex,
    pickDimengPair,
    pickDodge,
    pickHarvestCard,
    fendiDodgeLimit,
    pickSlash,
    pickYijiReceiverByNeed,    pickYiliePair,
    pickZhenshanPartner,
    planPeachSave,
    rankEnemies,
    slashTargetValue,
    takeAoeDamageByChoice,
    weaponValueForGeneral,
    deckTopGoesToFriend,
    initAiRespondHelpers,
} from './ai-respond-helpers'
import type { GeneralView } from './ai-respond-helpers'
import { armorIgnoredAgainst } from './ai-respond-helpers'
import './ai-skill-option'
import {
    initAiRespondBranches,
    respondChooseTarget,
    respondDodgeOrAoe,
    respondPeachSave,
    respondSkillActivateConfirm,
    respondSkillInteractions,
    respondSkillPickCard,
    respondSlashOrAoe,
} from './ai-respond-branches'
import { dismantleTargetScore, duanliangTargetLegal, duanliangTargetPriority, findRennengLord, rennengSlotRanking, sunceSlashColorBonus } from './general-playbook'
import './general-playbook'
import { myGenerals, skillAction } from './local-ai'
import { JUEZHI_MIN_GAIN, planJuezhi } from './ai-quote-rules'
import './local-ai-play'
import type { GeneralInstance } from 'sgsoffline-shared'

type OfferFn = (
    key: string,
    score: number,
    plans: PlanKind[],
    run: () => unknown,
    value?: ActionEstimate | PlayAction,
    act?: PlayAction,
    actSearchEligible?: boolean,
) => void

/** 候选生成需要的入参：全部来自 aiPlayOne 的局面快照与闭包 */
export interface PlayCandidateDeps {
    state: GameState
    playerId: string
    collectOnly: boolean
    active: GeneralInstance
    hand: Card[]
    self: number
    use: (card: Card, targetIndices: number[], extra?: Record<string, unknown>) => boolean
    useSkill: (skillId: string, targetIndices?: number[], cardIds?: string[], extra?: Record<string, unknown>) => boolean
    strategy: ReturnType<typeof analyzeStrategy>
    planOf: (index: number) => ReturnType<typeof enemyPlans>[number] | undefined
    enemies: ReturnType<typeof rankEnemies>
    allies: ReturnType<typeof myGenerals>
    otherAllies: number[]
    hasCard: (g: GeneralView) => boolean
    guessByIndex: Map<number, ReturnType<typeof guessHand>>
    onceUsed: (skillId: string) => boolean
    offer: OfferFn
    slashesInHand: Card[]
    wineCard: Card
    wineReady: boolean
    inRangeFoes: ReturnType<typeof rankEnemies>
    canAttack: boolean
    xianzhenBlocked: number | undefined
    slashFoes: ReturnType<typeof rankEnemies>
    avoidKillIndex: number | undefined
    lethalOf: (index: number) => ReturnType<typeof lethalLine>
    killTarget: ReturnType<typeof rankEnemies>[number] | undefined
    aggressive: boolean
    useKillExpectimax: boolean
    killExpectimaxTarget: (targetIndex: number, block: number) => number
    tempo: ReturnType<typeof matchTempo>
    peaches: number
    dodges: number
    danger: boolean
    terms: (target: GeneralView, extra: { defense?: number; killChance?: number; armorMatch?: boolean; ally?: boolean; allyRisk?: number }) => number
    dodgeRisk: (target: GeneralView) => number
    focusBias: (index: number) => number
    wantsChainFirst: boolean
    chainRecastPending: boolean
    cyclePending: boolean
    backfire: (g: GeneralView) => number
    disruptFoe: ReturnType<typeof rankEnemies>[number] | undefined
    /** 队友作为铁索传导点火点的方案：先连再火杀/雷杀 */
    allyConduit?: AllyConduitPlan
    /** 铁索自绑 + 火攻自己的传导方案：先横置自己与敌人，再火攻自己触发连环伤害 */
    selfFireConduit?: SelfFireConduitPlan
    /** 乱武应先于这些牌结算时，本回合暂时不报对应牌 */
    deferForLuanwu?: ReadonlySet<string>
}

/** 铁索自绑 + 火攻自己的传导方案：先横置自己与敌人，再火攻自己触发连环伤害 */
export interface SelfFireConduitPlan {
    /** 需要先用【铁索连环】横置的目标（自己 + 敌人）；已就绪时为空数组 */
    chainTargets: number[]
    /** 传导到横置敌人的净收益（已扣除自身火焰伤害） */
    netSplash: number
    /** 是否能把横置敌人直接打进濒死 */
    lethal: boolean
}

/** 队友作为铁索传导点火点的方案：先连再火杀/雷杀 */
export interface AllyConduitPlan {
    allyIndex: number
    slash: Card
    damage: number
    nature: 'fire' | 'thunder'
    needChain: boolean
    chainTargets: number[]
    /** 击杀范围外残血敌人的白板队友传导，先于“连两个敌人” */
    preferBeforeFoeChain?: boolean
}

function enemiesBeforeNextTurn(state: GameState, self: number, allyIndex: number): number[] {
    const n = state.generals.length
    const ally = state.generals[allyIndex]
    if (!ally || n <= 0) return []
    const out: number[] = []
    for (let step = 1; step < n; step++) {
        const idx = (self + step) % n
        if (idx === allyIndex) break
        const g = state.generals[idx]
        if (g?.alive && g.faction !== ally.faction) out.push(idx)
    }
    return out
}

/** 敌人下回合开始先摸两张：补上这两张里伤害牌的期望输出，连同已有的【乐】/【兵】压制一起折算 */
function expectedEnemyDrawDamage(
    state: GameState, playerId: string, enemyIndex: number, targetIndex: number, reaches: boolean,
): number {
    const enemy = state.generals[enemyIndex]
    const target = state.generals[targetIndex]
    if (!enemy?.alive || !target?.alive) return 0
    const meta = deckMetaOf(state)
    const size = Math.max(1, meta.size)
    const targetGuess = guessHand(state, playerId, targetIndex)
    const knownDodges = targetGuess.known.filter((c) => c.name === BasicCardName.DODGE).length
    const armor = aiArmorName(state, target)
    const hitFactor = armor === EquipmentCardName.VINE ? 0
        : armor === EquipmentCardName.EIGHT_TRIGRAMS ? 0.5 : 1
    let extra = 0
    if (reaches) {
        const drawSlashes = 2 * (meta.counts.slash / size)
        extra += Math.max(0, drawSlashes - knownDodges * 0.5) * hitFactor
    }
    const trickRate = (meta.counts.duel + meta.counts.fire_attack + meta.counts.barbarians + meta.counts.arrows) / size
    // 伤害锦囊多数不看距离，但命中还要过无懈/响应，按半额估
    extra += 2 * trickRate * 0.5
    if (enemy.judgeZone.some((c) => c.name === TrickCardName.OVERINDULGENCE)) extra *= 0.25
    if (enemy.judgeZone.some((c) => c.name === TrickCardName.SUPPLY_SHORTAGE)) extra *= 0.5
    return extra
}

/** 流矢（曹性）AI：挑♥牌与叠流矢目标（优先同一手牌将超上限的敌人，避开送给敌方的好牌，留一张防御） */
export function planCaoxingLiushi(
    state: GameState,
    active: GeneralInstance,
    hand: Card[],
    enemies: { index: number; g: GeneralInstance }[],
): { targetIndex: number; cardId: string } | null {
    if (enemies.length === 0 || hand.length < 2) return null
    const lsActiveIdx = state.generals.indexOf(active)
    let lsNext: GeneralInstance | undefined
    for (let step = 1; step < state.generals.length; step++) {
        const cand = state.generals[(lsActiveIdx + step) % state.generals.length]
        if (cand?.alive) { lsNext = cand; break }
    }
    const lsNextAlly = !!lsNext && lsNext.faction === active.faction
    const lsDefenseIds = new Set(hand.filter(c => isDodgeCard(c) || isPeachCard(c)).map(c => c.id))
    const lsCandidates = hand.filter((c) => {
        if (c.suit !== CardSuit.HEART) return false
        // 下家是己方时，置顶的♥牌会被己方摸到，唯一的桃/闪也可以拿来当杀（团队不亏牌）
        if (!lsNextAlly && lsDefenseIds.has(c.id) && lsDefenseIds.size <= 1) return false
        if (!lsNextAlly && (isPeachCard(c) || isDodgeCard(c)
            || c.name === TrickCardName.NEGATE || c.name === TrickCardName.DRAW_TWO)) return false
        if (!lsNextAlly && !(c.category === CardCategory.BASIC || c.category === CardCategory.EQUIPMENT
            || keepValue(c) <= 60)) return false
        return true
    }).sort((a, b) => lsNextAlly ? keepValue(b) - keepValue(a) : keepValue(a) - keepValue(b))
    const lsHeart = lsCandidates[0]
    if (!lsHeart) return null
    const lsTarget = [...enemies].sort((a, b) => {
        const aOver = Math.max(0, a.g.hand.length - getHandLimit(a.g, state.generals))
        const bOver = Math.max(0, b.g.hand.length - getHandLimit(b.g, state.generals))
        return ((b.g.liushiPenalty ?? 0) * 5 + bOver * 4 + b.g.hand.length - b.g.hp)
            - ((a.g.liushiPenalty ?? 0) * 5 + aOver * 4 + a.g.hand.length - a.g.hp)
    })[0]
    return lsTarget ? { targetIndex: lsTarget.index, cardId: lsHeart.id } : null
}

/**
 * 宴诛（界孙休）选目标。未修改：目标须手里有牌或穿有装备；修改后：无代价直接贴“诛”。
 * 两版统一按 装备数 → 手牌数 → 体力低（诛标记更易在后续伤害里兑现）→ 座次排序，
 * 不再继承集火顺位首项。
 */
export function yanzhuTargetIndex(
  foes: readonly { g: GeneralInstance; index: number }[],
  modified: boolean,
): number | undefined {
  const equipCount = (g: GeneralInstance) => Object.values(g.equip ?? {}).filter(Boolean).length
  const best = foes
    .filter(({ g }) => g.alive && (modified || g.hand.length > 0 || equipCount(g) > 0))
    .sort((a, b) =>
      equipCount(b.g) - equipCount(a.g)
      || b.g.hand.length - a.g.hand.length
      || a.g.hp - b.g.hp
      || a.index - b.index)
    [0]
  return best?.index
}

/** 长标（界祝融）作材料的废牌：70 分以下，杀/闪/桃是核心牌不交；取保留价值最低的一张 */
export function changbiaoJunkCard(hand: readonly Card[]): Card | undefined {
  return hand
    .filter((c) => !isSlashCard(c) && !isDodgeCard(c) && !isPeachCard(c) && keepValue(c) <= 70)
    .sort((a, b) => keepValue(a) - keepValue(b))[0]
}

export function playCandidates(deps: PlayCandidateDeps): boolean | undefined {
    const {
        state, playerId, collectOnly, active,
        hand, self, use, useSkill,
        strategy, planOf, enemies, allies,
        otherAllies, hasCard, guessByIndex, onceUsed,
        offer, slashesInHand, wineCard, wineReady,
        inRangeFoes, canAttack, xianzhenBlocked, slashFoes,
        avoidKillIndex, lethalOf, killTarget, aggressive,
        useKillExpectimax, killExpectimaxTarget,
        tempo, peaches, dodges, danger,
        terms, dodgeRisk, focusBias, wantsChainFirst,
        chainRecastPending, cyclePending, backfire, disruptFoe, allyConduit,
        selfFireConduit,
        deferForLuanwu,
    } = deps
    // 层 3：不消耗杀次数的输出先打，杀留到最后
    const mySlashes = slashesInHand.length
    // 剑道①（王越）：伤害类锦囊牌均视为【决斗】，候选里按【决斗】报价，不能再当群体/火攻锦囊使用
    const wangyueDuelTrick = (c: Card) => knowsSkill(active, 'wangyue_jiandao')
        && c.category === CardCategory.TRICK && c.name !== TrickCardName.DUEL && isDamageCardShared(c)
    const duels = hand.filter((c) => c.name === TrickCardName.DUEL || wangyueDuelTrick(c))
    if (duels.length > 0 && !deferForLuanwu?.has('duel')) {
        // 对手手里已知的杀直接算数：明牌没杀时这一决斗几乎白拿。
        // 门槛只留 predictDuel 的胜面：斩杀线的决斗路径用的是同一个判据，
        // 这里再额外加条件（例如“自己手里得有杀”）会让斩杀线声称能杀、候选却整条不报价
        // （自对弈 seed 3 step 160：对方只剩一张【无懈】，我方无杀，决斗必胜却不报价）。
        // 先【决斗】再【南蛮】：决斗胜出会耗光目标的【杀】，让手里的【南蛮】从被响应变成必中；
        // 这部分后续收益要计入决斗的目标排序与得分，否则会先打直接伤害或决斗无杀目标。
        const barbariansCard = hand.find((c) => c.name === TrickCardName.BARBARIANS && !wangyueDuelTrick(c))
        const duelAoeSynergy = (index: number, winChance: number) => {
            if (!barbariansCard) return 0
            const target = state.generals[index]
            if (!target || aoeImmune(state, target, 'barbarians', barbariansCard)) return 0
            const guess = guessByIndex.get(index) ?? guessHand(state, playerId, index)
            return winChance * guess.atLeastOne('slash')
        }
        const duelTarget = enemies
            .filter(({ g, index }) => !blockedByKongcheng(g) && duels.some((c) => !blockedByWeimu(g, c) && canCardTarget(state, active, c, index)) &&
                !(index === avoidKillIndex && g.hp <= 1) &&
                predictDuel(state, playerId, mySlashes, g).winChance >= 0.6)
            // 能靠决斗直接收人时优先收人，其次看期望伤害与【南蛮】联动
            .sort((a, b) => {
                const oa = predictDuel(state, playerId, mySlashes, a.g)
                const ob = predictDuel(state, playerId, mySlashes, b.g)
                const va = (a.g.hp <= 1 ? 20 : 0) + oa.expectedDamage + duelAoeSynergy(a.index, oa.winChance)
                const vb = (b.g.hp <= 1 ? 20 : 0) + ob.expectedDamage + duelAoeSynergy(b.index, ob.winChance)
                return vb - va || a.index - b.index
            })[0]
        if (duelTarget) {
            const duel = duels.find((c) => !blockedByWeimu(duelTarget.g, c)
                && canCardTarget(state, active, c, duelTarget.index))!
            const outlook = predictDuel(state, playerId, mySlashes, duelTarget.g)
            const aoeSynergy = duelAoeSynergy(duelTarget.index, outlook.winChance)
            // 斩杀期望：锦囊伤害还要过敌方无懈这一层，默认关闭时只看决斗本身的胜面
            const killChance = duelTarget.g.hp <= 1
                ? (useKillExpectimax
                    ? outlook.winChance * (1 - responseOdds(state, playerId, duelTarget.index, { trick: true }).negate)
                    : outlook.winChance)
                : 0
            const value = estimateAction({
                preset: BASE_SCORE.duel,
                gain: Math.max(0, Math.round(outlook.expectedDamage * 6 + aoeSynergy * 14)),
                risk: (strategy.enemySaving ? 8 : 0)
                    // 决斗输了是自己掉 1 血：胜率不是 1 时，失败面要按自伤计入风险。
                    + Math.round((1 - outlook.winChance) * 16)
                    // 敌方钟繇【佐定】：本阶段尚未造成伤害时，我方用♠牌指定目标后，
                    // 钟繇可以令其中一名目标摸一张牌（对单目标决斗就是给目标补一张，
                    // 新摸到的【杀】还能直接接决斗）；按“补牌 + 可能接住”计风险。
                    + (duel.suit === CardSuit.SPADE && (state.damageThisActionPhase ?? 0) === 0
                        && enemies.some(({ g }) => g.alive && knowsSkill(g, 'zhongyao_zuoding')) ? 35 : 0),
                strategic: tempo.output +
                    terms(duelTarget.g, { defense: (1 - outlook.winChance) * 0.5, killChance }),
            })
            offer('duel', value.immediate, ['burst', 'value'], () => use(duel, [duelTarget.index]), value,
                { kind: 'card', cardId: duel.id, targetIndices: [duelTarget.index] })
        }
    }
    // 群体锦囊：按双方期望掉血估算净收益，只有净赚（或持平但有后续）才开
    const aoeEstimate = (kind: 'barbarians' | 'arrows', card: Card): ActionEstimate | null => {
        // 芳踪①/②：群体伤害牌同样不能指定攻击范围内的花鬘/被花鬘覆盖的牌手，整张牌非法
        const allOthers = state.generals.filter((g) => g.alive && g !== active)
        if (findFangzongBlock(state, active, card, allOthers)) return null
        // 生擒目标只剩 1 血时，任何群体伤害都可能把他打死：整张 AOE 不打
        const captureTarget = avoidKillIndex !== undefined ? state.generals[avoidKillIndex] : undefined
        if (captureTarget?.alive && captureTarget.hp <= 1) return null
        // 底账沿用 predictAoe 的“敌方期望命中 − 己方期望命中”，只额外扣掉受伤即得利技能
        // （死志摸二拼点、抚宁交牌回血）折算的命中价值：1 点体力≈14 分，不能把敌方卖血当净赚。
        const aoe = predictAoe(state, playerId, kind, card)
        const evaluatedAoe = evaluateAoe(state, playerId, kind, card)
        const triggerAdjust = evaluatedAoe.targets.reduce((sum, target) => {
            const saved = Math.min(1, target.triggerValue / 14) * target.hitChance
            return sum + (target.ally ? saved : -saved)
        }, 0)
        // 能直接打死「阵亡即结束对局」的角色时，净收益不再是准入门槛：这一发赢下整局。
        // 只看敌方：自己的主帅被这一发打死反而是负收益，仍走下面的净收益判断。
        // 必须同时满足“确实只剩 1 血”“不被藤甲/帷幕等免疫”“可能没有响应”，
        // 否则任何满血敌方主帅都会被当成可斩杀，AOE 直接拿到 +120 的保底分。
        const answerKind = kind === 'barbarians' ? 'slash' : 'dodge'
        const wins = state.generals.some((g, index) => g.alive && g.faction !== state.players[playerId]?.faction
            && g.hp <= 1
            && !aoeImmune(state, g, kind, card)
            && killEndsGame(state, index, state.players[playerId]?.faction)
            && 1 - guessHand(state, playerId, index).atLeastOne(answerKind) > 0)
        // 队友被这一发打进濒死的团队成本：只按期望掉血算账会漏掉「还要不要救、救了亏不亏、会不会少一个回合」。
        // 队友马上行动和还要过 1~2 个敌人再动价值不同：欢乐成双按座位顺序数出下次行动前还会行动的敌人，
        // 用他们当前手牌 + 下回合摸两张的期望输出，估算队友从 1 血活到自己回合的概率。
        // 队里留着桃时还得额外算耗桃救人的成本，否则 1 血无响应的队友会变成刷敌方血量的代价（考题 4）；
        // 已经行动过、要从多个敌人手里求生且队里没桃的低血队友只剩很低的未来价值，残血敌人可收时仍可放（考题 4.1）。
        const teamPeaches = teamView(state, playerId).peaches
        let allyDyingPenalty = 0
        let allyFinishingPenalty = 0
        for (const index of otherAllies) {
            const ally = state.generals[index]
            if (!ally?.alive || aoeImmune(state, ally, kind, card)) continue
            const hitChance = 1 - guessHand(state, playerId, index).atLeastOne(answerKind)
            if (hitChance <= 0) continue
            if (ally.hp > 1) {
                // 未当场濒死也可能被这一发推进敌方下轮补刀线：队友原本能扛住，
                // 挨了这一下后下次行动前就会倒（考题20：A 3→2 进入 D 的酒杀线，
                // C 2→1 却不致命且马上行动，人数对等仍是净亏）。
                let incoming = 0
                for (const enemyIndex of enemiesBeforeNextTurn(state, self, index)) {
                    const plan = predictEnemyTurn(state, playerId, enemyIndex, index)
                    incoming += plan.damage + expectedEnemyDrawDamage(state, playerId, enemyIndex, index, plan.reachesCommander)
                }
                if (ally.hp - 1 <= incoming && incoming < ally.hp) {
                    const futureValue = state.mode === GameMode.HUANLE_SHUANG ? 2.0 : (ally.hasActed ? 0 : 1.5)
                    allyFinishingPenalty += hitChance * (futureValue + (teamPeaches > 0 ? 0.8 : 0))
                }
                continue
            }
            let futureLoss = ally.hasActed ? 0 : 1.5
            if (state.mode === GameMode.HUANLE_SHUANG) {
                let incoming = 0
                for (const enemyIndex of enemiesBeforeNextTurn(state, self, index)) {
                    const plan = predictEnemyTurn(state, playerId, enemyIndex, index)
                    incoming += plan.damage + expectedEnemyDrawDamage(state, playerId, enemyIndex, index, plan.reachesCommander)
                }
                const survival = Math.max(0, 1 - incoming)
                futureLoss = 2.0 * survival
            }
            const cost = futureLoss + (teamPeaches > 0 ? 0.8 : 0)
            allyDyingPenalty += hitChance * cost
        }
        const net = aoe.net + triggerAdjust - allyDyingPenalty - allyFinishingPenalty
        // 净收益不足 0.65 个期望命中时，AOE 不值得把牌丢进弃牌堆赌响应/卖血；
        // 但场上有 1 血敌人时，这一发能直接收人（即使账面只小赚）仍放行。
        if (net < 0.65 && !wins) {
            const canFinishOneHp = net >= 0 && enemies.some(({ g, index }) => g.alive && g.hp <= 1
                && !aoeImmune(state, g, kind, card)
                && 1 - guessHand(state, playerId, index).atLeastOne(answerKind) > 0)
            if (!canFinishOneHp && !(net === 0 && enemies.length > otherAllies.length && hand.length >= 3)) {
                return null
            }
        }
        return estimateAction({
            preset: kind === 'barbarians' ? BASE_SCORE.barbarians : BASE_SCORE.arrows,
            gain: wins ? 120 : Math.round(net * 14),
            risk: Math.round(negateRisk(state, playerId) * 6),
            strategic: wins ? 60 : aggressive ? 3 : 0,
        })
    }
    const barbarians = deferForLuanwu?.has('barbarians') ? undefined
        : hand.find((c) => c.name === TrickCardName.BARBARIANS && !wangyueDuelTrick(c))
    if (barbarians) {
        const value = aoeEstimate('barbarians', barbarians)
        if (value) {
            const direction = pickDirection(state, self, false)
            offer('barbarians', value.immediate, ['value'],
                () => use(barbarians, [], { direction }), value,
                { kind: 'card', cardId: barbarians.id, targetIndices: [], extra: { direction } })
        }
    }
    const arrows = hand.find((c) => c.name === TrickCardName.ARROWS && !wangyueDuelTrick(c))
    if (arrows) {
        const value = aoeEstimate('arrows', arrows)
        if (value) {
            const direction = pickDirection(state, self, false)
            offer('arrows', value.immediate, ['value'],
                () => use(arrows, [], { direction }), value,
                { kind: 'card', cardId: arrows.id, targetIndices: [], extra: { direction } })
        }
    }
    const fireAttack = hand.find((c) => c.name === TrickCardName.FIRE_ATTACK && !wangyueDuelTrick(c))
    if (fireAttack) {
        // 火攻要先看对方展示的牌，再弃一张同花色手牌：
        // 已知明牌的花色是确定命中，未知部分按手牌数与花色覆盖估
        // 火攻先弃【火攻】本身进处理区，再弃一张同花色手牌；算花色覆盖时必须排除这张牌，
        // 否则会把手牌里唯一一张该花色的牌算进去，高估命中率。
        const mySuits = new Set(hand.filter((c) => c.id !== fireAttack.id).map((c) => c.suit))
        const suitCover = mySuits.size / 4
        // 目标排序与【杀】同一口径：命中率 × 这一点的实际价值，再给本回合集火目标加权。
        // 只看命中率会让“明牌花色正好齐”的卖血将（郭嘉）排到集火目标前面。
        const fireTargetScore = (entry: { chance: number; severity: number; targetValue: number; index: number }) =>
            entry.chance * (entry.severity + entry.targetValue) + focusBias(entry.index)
        // 目标不知道我方手牌，我们也不知道目标手牌：目标展示哪张牌不会按我方花色覆盖来挑，
        // 不能把“我方缺某个花色”当成必然落空；命中率按我方手牌花色覆盖比例估。
        const fireChance = suitCover
        // 迫切需要伤害（自己或敌人已到 1 血）时，即使不是高命中也会赌火攻；
        // 其余情况仍要求覆盖过半、手里付得起牌，避免平白浪费两张牌。
        const fireUrgent = active.hp <= 1 || enemies.some(({ g }) => g.alive && g.hp <= 1)
        const canTryFire = fireChance > 0
            && (fireUrgent ? hand.length >= 2 : fireChance >= 0.5 && hand.length >= 3)
        const fireTargets = canTryFire ? enemies
            .filter(({ g, index }) => g.hand.length > 0 && !blockedByWeimu(g, fireAttack) &&
                canCardTarget(state, active, fireAttack, index) &&
                !(index === avoidKillIndex && g.hp <= 1))
            .map((entry) => {
                // 非斩杀目标按“打他到底亏不亏”估值，走【杀】同一套 backfire 口径：
                // 否则满血郭嘉的遗计会让火攻被当成一份满值伤害。
                const severity = entry.g.hp <= 1
                    ? 14
                    : Math.max(0, 14 - damageBackfire(entry.g))
                const chain = entry.g.chained
                    ? chainSplashValue(state, active, entry.index, 1, 'fire')
                    : 0
                // 与【杀】同一目标口径：除了这一点的伤害/反击，还要计入主帅/嘲讽/斩杀等目标价值。
                const targetValue = terms(entry.g, { defense: (1 - fireChance) * 0.4 })
                return { ...entry, chance: fireChance, severity: severity + chain, targetValue, chain }
            })
            .sort((a, b) => fireTargetScore(b) - fireTargetScore(a) || a.index - b.index)
            : []
        const fireTarget = fireTargets[0]
        if (fireTarget) {
            const backfire = fireTarget.g.hp > 1
                ? Math.max(0, 14 - fireTarget.severity) * fireTarget.chance
                : 0
            const value = estimateAction({
                preset: BASE_SCORE.fire_attack,
                gain: Math.max(0, Math.round(fireTarget.chance * (24 + fireTarget.chain) - backfire)),
                risk: 0,
                strategic: tempo.output +
                    terms(fireTarget.g, { defense: (1 - fireTarget.chance) * 0.4 }),
            })
            offer('fire_attack', value.immediate, ['burst', 'value'],
                () => use(fireAttack, [fireTarget.index]), value,
                { kind: 'card', cardId: fireAttack.id, targetIndices: [fireTarget.index] })
        }
        // 铁索自绑 + 火攻自己：自己既是使用者又是目标，展示牌与弃置同花色牌都由自己完成，
        // 伤害确定命中后经铁索把 1 点火焰伤害传给所有横置敌人。
        if (selfFireConduit && active.chained && selfFireConduit.chainTargets.length === 0
            && hand.length >= 2) {
            const lethalBonus = selfFireConduit.lethal ? 60 : 0
            const selfValue = estimateAction({
                preset: BASE_SCORE.fire_attack,
                gain: Math.max(0, Math.round(selfFireConduit.netSplash)) + lethalBonus,
                risk: 0,
                strategic: tempo.output + (selfFireConduit.lethal ? 30 : 0),
            })
            offer('fire_attack_self', selfValue.immediate, ['burst', 'value'],
                () => use(fireAttack, [self]), selfValue,
                { kind: 'card', cardId: fireAttack.id, targetIndices: [self] })
        }
    }

    // ── 爬塔模式专属锦囊（加牌池）──
    // 这六张牌只会出现在爬塔共用牌堆里，报价只依赖公开信息（装备区、手牌数、体力）
    const rogueTrickOk = (card: Card) => (entry: { index: number; g: GeneralView }) =>
        !blockedByWeimu(entry.g, card) && canCardTarget(state, active, card, entry.index)
    const equipCountOf = (g: GeneralView): number => Object.values(g.equip).filter(Boolean).length

    const binglin = hand.find((c) => c.name === TrickCardName.BINGLIN)
    if (binglin) {
        // 牌堆顶四张里约四分之一的【杀】：目标越怕挨杀越值得打
        const foe = enemies.filter(rogueTrickOk(binglin))
            .sort((a, b) => (b.g.hp - a.g.hp) || a.index - b.index)[0]
        if (foe) {
            const value = estimateAction({
                preset: BASE_SCORE.binglin,
                gain: 10,
                risk: 0,
                strategic: tempo.output + terms(foe.g, { defense: dodgeRisk(foe.g) * 0.3 }),
            })
            offer('binglin', value.immediate, ['burst'], () => use(binglin, [foe.index]), value,
                { kind: 'card', cardId: binglin.id, targetIndices: [foe.index] })
        }
    }

    const chuyi = hand.find((c) => c.name === TrickCardName.CHUYI)
    if (chuyi) {
        // 花色不同即造成 1 点伤害：四分之三命中，优先收残血
        const foe = enemies.filter(rogueTrickOk(chuyi))
            .filter(({ g }) => g.hand.length > 0)
            .sort((a, b) => a.g.hp - b.g.hp || a.index - b.index)[0]
        if (foe) {
            const value = estimateAction({
                preset: BASE_SCORE.chuyi,
                gain: foe.g.hp <= 1 ? 40 : 12,
                risk: 0,
                strategic: tempo.output,
            })
            offer('chuyi', value.immediate, ['value'], () => use(chuyi, [foe.index]), value,
                { kind: 'card', cardId: chuyi.id, targetIndices: [foe.index] })
        }
    }

    const shushang = hand.find((c) => c.name === TrickCardName.SHUSHANG)
    if (shushang) {
        // 弃两张废牌换两张：只有手里确实压着废牌、或手牌溢出时才划算
        const junk = hand.filter((c) => c.id !== shushang.id)
            .sort((a, b) => keepValue(a) - keepValue(b))
            .slice(0, 2)
        const worthCycling = junk.length > 0
            && (keepValue(junk[0]) <= 55 || hand.length >= getHandLimit(active, state.generals))
        if (worthCycling) {
            const value = estimateAction({ preset: BASE_SCORE.shushang, gain: 8, risk: 0, strategic: 0 })
            offer('shushang', value.immediate, ['value'], () => use(shushang, []), value)
        }
    }

    const shuiyan = hand.find((c) => c.name === TrickCardName.SHUIYAN)
    if (shuiyan) {
        // 逼目标在「丢掉全部装备」与「掉 1 点血」之间二选一，装备越多的目标越亏
        const foe = enemies.filter(rogueTrickOk(shuiyan))
            .filter(({ g }) => equipCountOf(g) > 0)
            .sort((a, b) => equipCountOf(b.g) - equipCountOf(a.g) || a.index - b.index)[0]
        if (foe) {
            const value = estimateAction({
                preset: BASE_SCORE.shuiyan,
                gain: 8 + equipCountOf(foe.g) * 6,
                risk: 0,
                strategic: tempo.output,
            })
            offer('shuiyan', value.immediate, ['control'], () => use(shuiyan, [foe.index]), value,
                { kind: 'card', cardId: shuiyan.id, targetIndices: [foe.index] })
        }
    }

    const chenhuo = hand.find((c) => c.name === TrickCardName.CHENHUO)
    if (chenhuo) {
        // 交牌还是掉血由目标自己选：对手牌多、血少的敌人最难受
        const foe = enemies.filter(rogueTrickOk(chenhuo))
            .filter(({ g }) => g.hand.length > 0)
            .sort((a, b) => a.g.hp - b.g.hp || b.g.hand.length - a.g.hand.length || a.index - b.index)[0]
        if (foe) {
            const value = estimateAction({
                preset: BASE_SCORE.chenhuo,
                gain: foe.g.hp <= 1 ? 40 : 14,
                risk: 0,
                strategic: tempo.output,
            })
            offer('chenhuo', value.immediate, ['value'], () => use(chenhuo, [foe.index]), value,
                { kind: 'card', cardId: chenhuo.id, targetIndices: [foe.index] })
        }
    }

    const tuixin = hand.find((c) => c.name === TrickCardName.TUIXIN)
    if (tuixin) {
        // 拿目标装备区的牌再还手牌：只在目标有装备、且自己有富余手牌时做
        const qicaiRange = knowsSkill(active, 'huangyueying_qicai')
        const foe = enemies.filter(rogueTrickOk(tuixin))
            .filter(({ g }) => hasCard(g) && equipCountOf(g) > 0)
            .filter(({ g }) => qicaiRange || distanceTo(state, active, g) <= 1)
            .sort((a, b) => equipCountOf(b.g) - equipCountOf(a.g) || a.index - b.index)[0]
        if (foe && hand.length >= 3) {
            const value = estimateAction({
                preset: BASE_SCORE.tuixin,
                gain: 6 + equipCountOf(foe.g) * 5,
                risk: 0,
                strategic: tempo.output,
            })
            offer('tuixin', value.immediate, ['control'], () => use(tuixin, [foe.index]), value,
                { kind: 'card', cardId: tuixin.id, targetIndices: [foe.index] })
        }
    }

    // 瞒天过海（董昭）：拿走对手一张牌、还回一张，净收益看对手牌的质量差距
    const mantian = hand.find((c) => c.name === TrickCardName.MANTIAN_GUOHAI)
    if (mantian) {
        const foe = enemies
            .filter(({ g }) => hasCard(g))
            .filter(({ g }) => g.hand.length > 0)
            .sort((a, b) => b.g.hand.length - a.g.hand.length || a.g.hp - b.g.hp || a.index - b.index)[0]
        // 手里至少要有两张：一张骗走、一张还回去，否则等于单纯送牌
        if (foe && hand.length >= 2) {
            const value = estimateAction({
                preset: BASE_SCORE.mantian_guohai,
                gain: 6 + Math.min(6, foe.g.hand.length),
                risk: 0,
                strategic: tempo.output,
            })
            offer('mantian', value.immediate, ['control'], () => use(mantian, [foe.index]), value,
                { kind: 'card', cardId: mantian.id, targetIndices: [foe.index] })
        }
    }

    // 层 2：斩杀准备——酒只在下一张杀值得加伤时喝，分数高于杀以保证先喝。
    // 集火目标且酒杀大概率命中时不再限制对方体力；手牌溢出时酒本来也要弃，喝掉换伤害。
    // 强命（无双 / 铁骑等）：有这些技能时对方有【闪】也按能命中处理。
    const wineStrongHit = knowsSkill(active, 'lvbu_wushuang')
        || knowsSkill(active, 'lvbu_mou_wushuang')
        || knowsSkill(active, 'machao_tieqi')
        || knowsSkill(active, 'machao_mou_tieqi')
    const wineWorthTarget = (g: GeneralView): boolean => {
        // 没有武器时攻击范围只有 1：够不到的目标这一刀落空，酒就是白喝。
        // 集火目标也一样——够不到就是够不到，交给下面的命中率判断没有意义。
        if (!aiWeaponCard(state, active) && !getAttackRange(active, g, state.generals).inRange) return false
        const sample = slashesInHand[0]
        const normalDamage = sample ? slashDamageAgainst(state, active, g, sample) : 1
        const wineDamage = sample ? slashDamageAgainst(state, active, g, sample, 1) : 2
        if (wineDamage <= normalDamage) return false // 白银狮子把酒杀压回 1 点
        const idx = state.generals.indexOf(g)
        const hit = sample
            ? predictSlash(g, sample, {
                state,
                damage: wineDamage,
                ignoresArmor: armorIgnoredAgainst(state, active, g),
                cannotDodge: wineStrongHit
                    // 界黄忠【烈弓】强命：先喝【酒】再出【杀】，两次各少 1 张手牌
                    || (knowsSkill(active, 'huangzhong_liegong')
                        && Math.max(0, active.hand.length - 2) >= g.hand.length),
                dodgeChance: handDodgeChance(state, playerId, idx),
            }).hitChance
            : 0
        // 不喝酒原因 1：杀不中——自己无强中，对方有【闪】/防具把这一刀挡掉；
        // 贞烈（王异/界王异）可失去 1 点体力直接令此【杀】无效，强中也不能绕过，同样算杀不中。
        const slashInvalidatedBySkill = knowsSkill(g, 'wangyi_zhenlie') || knowsSkill(g, 'wangyi_jie_zhenlie')
        if (hit <= 0 || slashInvalidatedBySkill) return false
        // 能打死时不再考虑目标受伤后的收益：哪怕对方 2 血有【桃】，能杀中也先用酒杀。
        if (g.hp <= wineDamage) return true
        // 不喝酒原因 2：对方被杀有收益（卖血将、酒杀留 1 血会觉醒/能力更强等）。
        const damageGain = damageTriggerValue(g, { state, source: active, amount: 1 }) > 0
            || knowsSkill(g, 'caomao_sp_qianlong')
        if (damageGain || damageAppetite(g) > 0.2) return false
        return true
    }
    // 藏诸葛连弩诱闪（考题31）：诸葛连弩还在手里未装备、手里有【酒】和至少两张【杀】、
    // 首张杀未出且目标手里有牌时，先打普通杀（不装诸葛连弩、不喝酒）诱出【闪】；
    // 被闪后再装诸葛连弩、喝酒、用第二张杀命中，避免酒加成被第一张【闪】白吃。
    const baitBeforeCrossbow = (g: GeneralView): boolean =>
        hand.some((c) => c.name === EquipmentCardName.CROSSBOW)
        && !aiHasWeapon(state, active, EquipmentCardName.CROSSBOW)
        && slashesInHand.length >= 2
        && state.attackUsedThisTurn < slashQuota(state, active)
        && getAttackRange(active, g, state.generals).inRange
        && g.hand.length > 0
    // 还施（朱绩）：非濒死时引擎不接受【酒】，干脆不报价（重铸那条单独报）
    const hsWineBlocked = knowsSkill(active, 'zhuji_huanshi') && active.hp > 0
    // 斗阵（李异谢旌）阳面：黑色基本牌只能当【决斗】使用，这口酒喝不下去——
    // 反正引擎会把「酒→自己」接管成决斗并判「目标无效」，这里先不报。
    const douzhenWineBlocked = !!wineCard && knowsSkill(active, 'liyixiejing_douzhen')
        && active.douzhenActive === true && active.douzhenYang !== false && isBlackCard(wineCard)
    // 酒要等实际选出的【杀】目标确定后再报价（见下方 canAttack 块），
    // 否则会按 focusIndex/第一个敌人判断“值得喝酒”，最后一刀却砍到另一个目标
    // （例如空手但受伤害会攒“决”的 SP 曹髦），白白把酒喝掉。

    // 长醉（严夫人）：手牌里没有真【酒】时，拿装备牌当【酒】——反正这个回合的每一刀都吃酒
    if (!wineCard && canAttack && slashesInHand.length > 0
        && knowsSkill(active, 'yanfuren_changzui')
        && wineUsableThisTurn(state, active)) {
        const equipWine = hand.find((c) => c.category === CardCategory.EQUIPMENT)
        const worthEquipWine = !!equipWine && inRangeFoes.some(({ g }) => wineWorthTarget(g))
        if (worthEquipWine) {
            offer('yanfuren_changzui', BASE_SCORE.wine + 40 + tempo.burst, ['burst'],
                () => useSkill('yanfuren_changzui', [], [equipWine.id]),
                undefined, skillAction('yanfuren_changzui', [], [equipWine.id]), false)
        }
    }

    // 酒色（界董卓）：手里没有真【酒】时，用最不值钱的手牌或敌方女性角色装备区的牌当【酒】。
    // 优先扒敌方女性装备（拆牌+爆发），其次才弃自己的低保留价值手牌；不碰队友装备。
    if (!wineCard && canAttack && slashesInHand.length > 0
        && knowsSkill(active, 'dongzhuo_jiuse')
        && wineUsableThisTurn(state, active)
        && inRangeFoes.some(({ g }) => wineWorthTarget(g))) {
        const jcPool: Array<{ id: string; cost: number }> = []
        for (const c of hand) jcPool.push({ id: c.id, cost: keepValue(c) })
        for (const { g } of enemies) {
            if (!g.alive || getGeneralById(g.generalId)?.gender !== 'female') continue
            for (const ec of Object.values(g.equip)) {
                if (ec) jcPool.push({ id: ec.id, cost: keepValue(ec) - 12 })
            }
        }
        jcPool.sort((a, b) => a.cost - b.cost)
        const jcPick = jcPool[0]
        if (jcPick && jcPick.cost <= 70) {
            offer('skill:dongzhuo_jiuse', BASE_SCORE.wine + 40 + tempo.burst, ['burst'],
                () => useSkill('dongzhuo_jiuse', [], [jcPick.id]),
                undefined, skillAction('dongzhuo_jiuse', [], [jcPick.id]), false)
        }
    }

    // 精弓（黄祖）：将一张装备牌当无距离【杀】使用，伤害等于与目标的距离（至多 3）。
    // 有杀次数且有装备牌时报出候选，优先挑能斩杀或高伤害的敌人；具体选牌/选目标由响应层 AI 决定。
    if (canAttack && knowsSkill(active, 'huangzu_jinggong')
        && (hand.some(c => c.category === CardCategory.EQUIPMENT)
            || Object.values(active.equip ?? {}).some(c => !!c && c.category === CardCategory.EQUIPMENT))
        && enemies.some(({ g }) => g.alive)) {
        const hzBestDmg = enemies.reduce((best, { g }) => {
            const dist = getAttackRange(active, g, state.generals).distance
            const dmg = Math.min(3, Math.max(1, dist))
            const val = (dmg >= g.hp ? 60 : 0) + dmg * 8 - g.hp
            return Math.max(best, val)
        }, 0)
        offer('huangzu_jinggong', 38 + hzBestDmg, ['burst', 'value'],
            () => useSkill('huangzu_jinggong', []),
            undefined, skillAction('huangzu_jinggong', []), false)
    }    // 回驾（夏侯霸）：出牌阶段限一次，弃场上一张装备牌当无距离无次数限制【杀】。
    // 场上存在装备且仍有敌方存活时报出候选；选装备与目标交给响应层 AI
    if (knowsSkill(active, 'xiahouba_huijia')
        && active.xiahoubaHuijiaPhaseKey !== currentPhaseKey(state)
        && enemies.some(({ g }) => g.alive)
        && state.generals.some(g => g.alive && Object.values(g.equip ?? {}).some(c => !!c))) {
        const hjTarget = enemies
            .filter(({ g }) => g.alive)
            .sort((a, b) => a.g.hand.length - b.g.hand.length || a.g.hp - b.g.hp || a.index - b.index)[0]
        offer('xiahouba_huijia', 36 + (hjTarget && hjTarget.g.hand.length === 0 ? 14 : 0), ['burst', 'value'],
            () => useSkill('xiahouba_huijia', []),
            undefined, skillAction('xiahouba_huijia', []), false)
    }
    // 管亥的【卸尾】/【诱阙】报价已由 local-ai-play.ts 的外价层统一给出，这里不重复报。
    // 饮战（SP太史慈）：出牌阶段限一次，将一张手牌当【酒】；优先用最不值钱的手牌
    if (canAttack && slashesInHand.length > 0
        && knowsSkill(active, 'taishici_sp_yinzhan')
        && wineUsableThisTurn(state, active)
        && active.taishiciSpYinzhanPhase !== currentPhaseKey(state)) {
        const nonSlash = hand
            .filter((c) => c.name !== BasicCardName.ATTACK)
            .sort((a, b) => keepValue(a) - keepValue(b))
        const slashChoices = [...slashesInHand].sort((a, b) => keepValue(a) - keepValue(b))
        const yinzhanCard = nonSlash[0] ?? (slashChoices.length >= 2 ? slashChoices[0] : undefined)
        const worthYinzhan = !!yinzhanCard && inRangeFoes.some(({ g }) => wineWorthTarget(g))
        if (worthYinzhan && yinzhanCard) {
            const yc = yinzhanCard
            offer('taishici_sp_yinzhan', BASE_SCORE.wine + 40 + tempo.burst, ['burst'],
                () => useSkill('taishici_sp_yinzhan', [], [yc.id]),
                undefined, skillAction('taishici_sp_yinzhan', [], [yc.id]), false)
        }
    }
    // 讽言 / 营说 / 赋绘（主动技）
    if (knowsSkill(active, 'dingfuren_fengyan')) {
        const fyTurn = state.turnSerial ?? 0
        // 与 brawl-active-skills 的 runFengyan 同口径：两种模式各自限一次且都要有合法目标
        const fyHand = active.dingfurenFengyanHandTurn !== fyTurn
            && state.generals.some((g) => g.alive && g !== active && g.hp <= active.hp)
        const fySlash = active.dingfurenFengyanSlashTurn !== fyTurn
            && state.generals.some((g) => g.alive && g !== active && g.hand.length <= hand.length)
        if (fyHand || fySlash) {
            offer('dingfuren_fengyan', 40, ['value'], () => useSkill('dingfuren_fengyan', [], []),
                undefined, skillAction('dingfuren_fengyan', [], []), false)
        }
    }
    // 谦吞 / 威肆（司马昭）：出牌阶段限一次，有手牌且有敌方/其他目标时报价，由目标 AI 挑选
    if (knowsSkill(active, 'simazhao_qiantun') && active.hand.length > 0
        && active.qiantunUsedPhaseKey !== currentPhaseKey(state)
        && state.generals.some((g) => g.alive && g !== active && g.hand.length > 0)) {
        offer('simazhao_qiantun', 34, ['value'], () => useSkill('simazhao_qiantun', [], []),
            undefined, skillAction('simazhao_qiantun', [0], []), false)
    }
    if (knowsSkill(active, 'simazhao_weisi') && active.hand.length > 0
        && active.weisiUsedPhaseKey !== currentPhaseKey(state)
        && state.generals.some((g) => g.alive && g !== active)) {
        offer('simazhao_weisi', 36, ['value'], () => useSkill('simazhao_weisi', [], []),
            undefined, skillAction('simazhao_weisi', [0], []), false)
    }
    // 惠民（界曹节）：先用牌把手牌压到≤体力，再尽量选满手牌≤体力的其他角色一起摸牌
    if (knowsSkill(active, 'caojie_jie_huimin') && !onceUsed('caojie_jie_huimin')
        && active.hand.length <= active.hp
        && state.generals.some((g) => g.alive && g !== active && g.hand.length <= g.hp)) {
        offer('caojie_jie_huimin', 38, ['value'], () => useSkill('caojie_jie_huimin', [], []),
            undefined, skillAction('caojie_jie_huimin', [], []), false)
    }
    if (knowsSkill(active, 'chendeng_sp_yingshuo') && hand.length > 0
        && enemies.some(({ g }) => g.alive && getAttackRange(active, g, state.generals).inRange)
        && hand.some((c) => !isPeachCard(c) && !isDodgeCard(c))) {
        offer('chendeng_sp_yingshuo', 36, ['value'], () => useSkill('chendeng_sp_yingshuo', [], []),
            undefined, skillAction('chendeng_sp_yingshuo', [], []), false)
    }
    if (knowsSkill(active, 'xuwen_fuhui') && hand.length >= 2 && (active.xuwenFuhuiTurn !== (state.turnSerial ?? 0) || (active.xuwenFuhuiNames?.length ?? 0) < 16)) {
        offer('xuwen_fuhui', 34, ['value'], () => useSkill('xuwen_fuhui', [], []),
            undefined, skillAction('xuwen_fuhui', [], []), false)
    }
    // 安国（SP朱治）：把目标装备区的牌收回其手牌；收走武器/±1马使其攻击范围内角色数减少时，SP朱治摸一张。
    if (knowsSkill(active, 'zhuzhi_sp_anguo') && !onceUsed('zhuzhi_sp_anguo')) {
        const agTarget = state.generals
            .map((g, index) => ({ g, index }))
            .filter(({ g }) => g.alive && !!((g.equip.weapon || g.equip.plus_horse || g.equip.minus_horse)))
            .sort((a, b) => {
                const aFriendly = a.g === active || otherAllies.includes(a.index) ? 1 : 0
                const bFriendly = b.g === active || otherAllies.includes(b.index) ? 1 : 0
                return bFriendly - aFriendly
            })[0]
        if (agTarget) {
            offer('zhuzhi_sp_anguo', 36, ['value'], () => useSkill('zhuzhi_sp_anguo', [agTarget.index]),
                undefined, skillAction('zhuzhi_sp_anguo', [agTarget.index]), false)
        }
    }
    // 闪袭（势贺齐）：将一张“应机”牌当【决斗】对敌人使用；出牌阶段每名角色限一次（可换目标重复）
    if (knowsSkill(active, 'heqi_shi_shanxi')) {
        const sxPhaseKey = currentPhaseKey(state)
        const sxUsed = active.heqiShiShanxiPhaseKey === sxPhaseKey ? (active.heqiShiShanxiTargets ?? []) : []
        const sxTarget = enemies
            .filter(({ g, index }) => g.alive && !sxUsed.includes(index))
            .sort((a, b) => a.g.hand.length - b.g.hand.length || a.g.hp - b.g.hp || a.index - b.index)[0]
        // 应机牌优先用非【杀】素材，保留【杀】来源的应机牌配合绮胄摸两张
        const yingjiCard = [...hand.filter((c) => c.yingji)]
            .sort((a, b) => Number(isSlashCard(a)) - Number(isSlashCard(b))
                || keepValue(a) - keepValue(b))[0]
        if (yingjiCard && sxTarget) {
            const sxScore = 34 + (sxTarget.g.hand.length <= 1 ? 10 : 0)
            offer('heqi_shi_shanxi', sxScore, ['value'], () => useSkill('heqi_shi_shanxi', [sxTarget.index], [yingjiCard.id]),
                undefined, skillAction('heqi_shi_shanxi', [sxTarget.index], [yingjiCard.id]), false)
        }
    }
    // 绡舞（来莺儿）：出牌阶段限一次，依次令上/下家选择摸牌；走自定义询问，AI 在确认层选方向
    if (knowsSkill(active, 'laiyinger_xiaowu') && !onceUsed('laiyinger_xiaowu')) {
        offer('laiyinger_xiaowu', 30, ['value'], () => useSkill('laiyinger_xiaowu', []),
            undefined, skillAction('laiyinger_xiaowu', []), false)
    }
    // 乱击（界袁绍）：两张同花色手牌当【万箭齐发】，手上有对子且场上有敌人时报价
    if (knowsSkill(active, 'yuanshao_jie_luanji') && !onceUsed('yuanshao_jie_luanji')) {
        const bySuit = new Map<string, Card[]>()
        for (const c of hand) {
            if (!bySuit.has(c.suit)) bySuit.set(c.suit, [])
            bySuit.get(c.suit)!.push(c)
        }
        const pair = [...bySuit.values()].filter((cs) => cs.length >= 2)
            .map((cs) => cs.sort((a, b) => keepValue(a) - keepValue(b)).slice(0, 2))
            .sort((a, b) => (keepValue(a[0]) + keepValue(a[1])) - (keepValue(b[0]) + keepValue(b[1])))[0]
        if (pair && enemies.length > 0) {
            const ids = pair.map((c) => c.id)
            offer('yuanshao_jie_luanji', 52, ['value'], () => useSkill('yuanshao_jie_luanji', [], ids),
                undefined, skillAction('yuanshao_jie_luanji', [], ids), false)
        }
    }
    // 乱斗池主动技
    if (knowsSkill(active, 'heyan_qingtan') && !onceUsed('heyan_qingtan')) {
        offer('heyan_qingtan', 30, ['value'], () => useSkill('heyan_qingtan', []),
            undefined, skillAction('heyan_qingtan', []), false)
    }
    if (knowsSkill(active, 'wufu_zhonge') && !onceUsed('wufu_zhonge') && (enemies[0] ?? inRangeFoes[0])) {
        // 状态好找敌方对爆压血：显式按杀目标价值挑残血/空手/高威胁敌人，不继承集火顺位首项；
        // 残血找队友选摸牌稳过牌。
        const ztEnemyPool = enemies.length > 0 ? enemies : inRangeFoes
        const ztEnemy = ztEnemyPool
            .filter(({ g }) => g.alive)
            .sort((a, b) => slashTargetValue(state, b.g) - slashTargetValue(state, a.g) || a.index - b.index)[0]
        const ztAlly = active.hp <= 2
            ? allies.filter(({ g, index }) => index !== self && g.alive)
                .sort((a, b) => a.g.hand.length - b.g.hand.length || a.index - b.index)[0]
            : undefined
        const zt = ztAlly ? ztAlly : ztEnemy
        if (zt) {
            offer('wufu_zhonge', 46, ['value'], () => useSkill('wufu_zhonge', [zt.index]),
                undefined, skillAction('wufu_zhonge', [zt.index]), false)
        }
    }
    if (knowsSkill(active, 'wufu_juekai') && !active.usedLimitedSkills.includes('wufu_juekai') && !onceUsed('wufu_juekai')) {
        // 忠锷本回合已发动过时，绝忾相当于把限一次的忠锷重置成第二次：给足分数，别为了贴闪电把限定技留烂。
        const resetsZhonge = onceUsed('wufu_zhonge')
        offer('wufu_juekai', resetsZhonge ? 62 : 36, ['value'], () => useSkill('wufu_juekai', []),
            undefined, skillAction('wufu_juekai', []), false)
    }
    if (knowsSkill(active, 'huangchengyan_jiezhen') && !onceUsed('huangchengyan_jiezhen') && enemies.length > 0) {
        // 攻略：解阵优先封印敌方技能核心/爆发将，按可替换技能数（排除锁定/限定/主公技）挑目标
        const jzSkillCount = (g: GeneralInstance) => (getGeneralById(g.generalId)?.skills ?? [])
            .filter((s: any) => s.type !== SkillType.LOCKED && s.type !== SkillType.LIMITED && !s.commanderOnly).length
        const jt = [...enemies]
            .sort((a, b) => jzSkillCount(b.g) - jzSkillCount(a.g)
                || enemyRankScore(b.g) - enemyRankScore(a.g) || a.index - b.index)[0]
        if (jt) {
            offer('huangchengyan_jiezhen', 34 + (jzSkillCount(jt.g) >= 2 ? 4 : 0), ['value'],
                () => useSkill('huangchengyan_jiezhen', [jt.index]),
                undefined, skillAction('huangchengyan_jiezhen', [jt.index]), false)
        }
    }
    if (knowsSkill(active, 'yanfuren_sp_channi') && !onceUsed('yanfuren_sp_channi') && hand.length > 0) {
        // 攻略：谗逆配高爆发/强命菜刀队友（吕布、曹休、麴义类）；自己手牌少时别把保命牌交光
        const burstKeywords = ['无双', '铁骑', '必中', '强命', '决斗', '杀', '伤害', '咆哮', '龙胆']
        const burstScore = (g: GeneralInstance) => (getGeneralById(g.generalId)?.skills ?? [])
            .reduce((sum: number, s: any) => sum + (burstKeywords.some((k) => String(s.name ?? '').includes(k) || String(s.description ?? '').includes(k)) ? 1 : 0), 0)
        const ct = allies.filter(({ g, index }) => g.alive && index !== state.generals.indexOf(active))
            .map(({ g, index }) => ({ g, index }))
            .sort((a, b) => burstScore(b.g) - burstScore(a.g)
                || a.g.hand.length - b.g.hand.length || a.index - b.index)[0]
        if (ct) {
            const sortedLow = [...hand].sort((a, b) => keepValue(a) - keepValue(b))
            const giveCount = Math.min(3, Math.max(1, hand.length - 1))
            const giveCards = sortedLow.slice(0, Math.min(giveCount, Math.max(1, sortedLow.length)))
            offer('yanfuren_sp_channi', 40, ['value'], () => useSkill('yanfuren_sp_channi', [ct.index], giveCards.map((c) => c.id)),
                undefined, skillAction('yanfuren_sp_channi', [ct.index], giveCards.map((c) => c.id)), false)
        }
    }
    if (knowsSkill(active, 'zhanghe_xing_zhilue')) {
        const zlKey = currentPhaseKey(state)
        const zlUsed: string[] = active.zhiluePhaseKey === zlKey ? ((active as any).zhilueUsed ?? []) : []
        const zlSecond = zlUsed.length >= 1
        const zlSafe = !zlSecond || active.hp >= 3 || (active.hp === 2 && hand.some((c) => isPeachCard(c)))
        const zlEnemySet = new Set(enemies.map((x) => x.index))
        const zlEnemyTarget = [...enemies].sort((a, b) => a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.index - b.index)[0]
        const zlHasAllyJudge = state.generals.some((g, i) => g.alive && !zlEnemySet.has(i) && g.judgeZone.length > 0)
        const zlHasEnemyEquip = state.generals.some((g, i) => g.alive && zlEnemySet.has(i) && Object.values(g.equip).some(Boolean))
        if (!zlUsed.includes('move') && zlSafe && (zlHasAllyJudge || zlHasEnemyEquip)) {
            const zlScore = zlHasAllyJudge ? 58 : 48
            offer('zhanghe_xing_zhilue_move', zlScore, ['control'], () => useSkill('zhanghe_xing_zhilue', [], [], { mode: 'move' }),
                undefined, skillAction('zhanghe_xing_zhilue', [], [], { mode: 'move' }), false)
        }
        if (!zlUsed.includes('slash') && zlSafe && zlEnemyTarget) {
            const zlScore = zlEnemyTarget.g.hp <= 1 ? 60 : 46
            offer('zhanghe_xing_zhilue_slash', zlScore, ['burst'], () => useSkill('zhanghe_xing_zhilue', [], [], { mode: 'slash' }),
                undefined, skillAction('zhanghe_xing_zhilue', [], [], { mode: 'slash' }), false)
        }
    }    if (knowsSkill(active, 'zhangfei_sp_xushi') && !onceUsed('zhangfei_sp_xushi') && hand.length >= 2) {
        // 虚势：把多余的低价值牌分给手牌最少的队友换两倍“影”；避开桃/闪/无懈并至少留一张手牌
        const xsAllies = allies
            .filter(({ g, index }) => g.alive && index !== self)
            .sort((a, b) => a.g.hand.length - b.g.hand.length || a.index - b.index)
        const xsGive = [...hand]
            .filter((c) => !isPeachCard(c) && !isDodgeCard(c) && String(c.name) !== 'negate')
            .sort((a, b) => (a.isShadow ? -1 : 0) - (b.isShadow ? -1 : 0)
                || keepValue(a) - keepValue(b) || a.id.localeCompare(b.id))
        const xsN = Math.min(xsAllies.length, xsGive.length, hand.length - 1, 3)
        if (xsN > 0) {
            const xsCards = xsGive.slice(0, xsN).map((c) => c.id)
            const xsTargets = xsAllies.slice(0, xsN).map((x) => x.index)
            offer('zhangfei_sp_xushi', 42, ['value'], () => useSkill('zhangfei_sp_xushi', xsTargets, xsCards),
                undefined, skillAction('zhangfei_sp_xushi', xsTargets, xsCards), false)
        }
    }    if (knowsSkill(active, 'zhangmancheng_luecheng') && !onceUsed('zhangmancheng_luecheng')) {
        // 掠城：只给敌方且手里有可标记的【杀】；优先压残血 / 少手牌目标争取回合内击杀，减少被反打
        const hasMarkedSlash = hand.some((c) => isSlashCard(c))
        const ltPool = (inRangeFoes.length > 0 ? inRangeFoes : enemies)
            .filter(({ g, index }) => g.alive && index !== self)
        const lt = [...ltPool].sort((a, b) => a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.index - b.index)[0]
        if (hasMarkedSlash && lt) {
            const score = lt.g.hp <= 1 ? 56 : 42
            offer('zhangmancheng_luecheng', score, ['value'], () => useSkill('zhangmancheng_luecheng', [lt.index]),
                undefined, skillAction('zhangmancheng_luecheng', [lt.index]), false)
        }
    }
    if (knowsSkill(active, 'weifeng_huozhong') && !onceUsed('weifeng_huozhong') && hand.length > 0) {
        const targets = inRangeFoes.length > 0 ? inRangeFoes.map((f) => f.index) : []
        if (targets.length > 0) {
            const lowCard = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
            if (lowCard) {
                offer('weifeng_huozhong', 38, ['value'], () => useSkill('weifeng_huozhong', targets, [lowCard.id]),
                    undefined, skillAction('weifeng_huozhong', targets, [lowCard.id]), false)
            }
        }
    }
    // 乱斗池主动技（按技能 id 直接报价，具体结算由技能包负责）
    if (knowsSkill(active, 'linglie_shouhu') && !onceUsed('linglie_shouhu') && inRangeFoes.length > 0) {
        // 狩虎：虚拟杀不耗牌，优先打空手（无闪）/残血目标以争取濒死摸牌
        const foe = [...inRangeFoes].sort((a, b) => a.g.hand.length - b.g.hand.length || a.g.hp - b.g.hp)[0]
        offer('linglie_shouhu', 58, ['burst'], () => useSkill('linglie_shouhu', [foe.index]),
            undefined, skillAction('linglie_shouhu', [foe.index]), false)
    }
    if (knowsSkill(active, 'pangyu_fujian') && hand.length === 1) {
        // 伏剑：最后一张手牌当【无中生有】使用，净摸两张
        offer('pangyu_fujian', 46, ['value'], () => useSkill('pangyu_fujian', []),
            undefined, skillAction('pangyu_fujian', []), false)
    }
    if (knowsSkill(active, 'xiahoushang_wenfeng') && !onceUsed('xiahoushang_wenfeng') && hand.length > 0) {
        // 问锋：令所有敌人猜手牌；有杀时可把猜“否”的敌人追加为杀目标，无杀时拆猜“是”的敌人并摸牌
        const wfTargets = enemies.filter(({ g }) => g.alive).map(({ index }) => index)
        if (wfTargets.length > 0) {
            const wfScore = hand.some((c) => isSlashCard(c)) ? 48 : 40
            offer('xiahoushang_wenfeng', wfScore, ['value'], () => useSkill('xiahoushang_wenfeng', wfTargets),
                undefined, skillAction('xiahoushang_wenfeng', wfTargets), false)
        }
    }
    // 血途（杨奉）：普通 / 失败形态用阶段键；使命成功后回复、摸牌两项各自限一次
    if (knowsSkill(active, 'yangfeng_xuetu')) {
        const xuetuPhase = currentPhaseKey(state)
        const xuetuResult = active.yangfengWeimingResult
        const allyWounded = allies.some(({ g }) => g.alive && g.hp < g.maxHp)
        let xuetuUsable = false
        let xuetuScore = 40
        if (xuetuResult === 'success') {
            const healAvail = active.yangfengXuetuHealPhaseKey !== xuetuPhase
            const drawAvail = active.yangfengXuetuDrawPhaseKey !== xuetuPhase
            xuetuUsable = drawAvail || (healAvail && allyWounded)
            xuetuScore = 44
        } else if (active.yangfengXuetuUsedPhaseKey !== xuetuPhase) {
            const xuetuYang = active.yangfengXuetuYang ?? true
            if (xuetuResult === 'failure') {
                xuetuUsable = xuetuYang ? (active.hp < active.maxHp || enemies.length > 0) : enemies.length > 0
                xuetuScore = xuetuYang ? 34 : 46
            } else {
                xuetuUsable = xuetuYang ? allyWounded : true
                xuetuScore = xuetuYang ? 36 : 42
            }
        }
        if (xuetuUsable) {
            offer('yangfeng_xuetu', xuetuScore, ['value'], () => useSkill('yangfeng_xuetu', [], []),
                undefined, skillAction('yangfeng_xuetu', [], []), false)
        }
    }
    if (knowsSkill(active, 'zhangrang_taoluan') && !onceUsed('zhangrang_taoluan')
        && active.zhangrangTaoluanDisabledTurn !== (state.turnSerial ?? 0)
        && !(active.zhangrangTaoluanNames ?? []).includes(BasicCardName.ATTACK)
        && state.attackUsedThisTurn < slashQuota(state, active)) {
        const tlTurn = state.turnSerial ?? 0
        const tlSuitKeys = active.zhangrangTaoluanSuitTurnKeys ?? []
        const low = [...hand]
            .filter((c) => !tlSuitKeys.includes(`${tlTurn}:${c.suit}`))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const foe = [...inRangeFoes]
            .filter(({ g }) => g.alive)
            .sort((a, b) => slashTargetValue(state, b.g) - slashTargetValue(state, a.g) || a.index - b.index)[0]
        if (low && foe) {
            offer('zhangrang_taoluan', 45, ['value'], () => useSkill('zhangrang_taoluan', [foe.index], [low.id], { taoluanName: BasicCardName.ATTACK }),
                undefined, skillAction('zhangrang_taoluan', [foe.index], [low.id], { taoluanName: BasicCardName.ATTACK }), false)
        }
    }
    if (knowsSkill(active, 'zhangrang_xing_lingse') && !onceUsed('zhangrang_xing_lingse')) {
        const low = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        // 同类型牌不足两张会被对方视为出【杀】，优先挑牌富度高的敌人压低这个风险
        const foe = enemies.filter(({ g }) => g.hand.length > 0)
            .sort((a, b) => cardRichness(b.g) - cardRichness(a.g) || a.index - b.index)[0]
            ?? enemies[0]
        if (low && foe) {
            offer('zhangrang_xing_lingse', 38, ['value'], () => useSkill('zhangrang_xing_lingse', [foe.index], [low.id]),
                undefined, skillAction('zhangrang_xing_lingse', [foe.index], [low.id]), false)
        }
    }
    if (knowsSkill(active, 'duyu_sp_jianguo') && !onceUsed('duyu_sp_jianguo')) {
        // 弃置一半手牌：挑牌富度高的敌人，逼弃的牌差最大
        const foe = enemies.filter(({ g }) => g.hand.length > 0)
            .sort((a, b) => cardRichness(b.g) - cardRichness(a.g) || a.index - b.index)[0]
        if (foe) {
            offer('duyu_sp_jianguo', 36, ['value'], () => useSkill('duyu_sp_jianguo', [foe.index], [], { jianguoMode: 'discard' }),
                undefined, skillAction('duyu_sp_jianguo', [foe.index], [], { jianguoMode: 'discard' }), false)
        } else if (hand.length > 0) {
            offer('duyu_sp_jianguo', 30, ['value'], () => useSkill('duyu_sp_jianguo', [self], [], { jianguoMode: 'draw' }),
                undefined, skillAction('duyu_sp_jianguo', [self], [], { jianguoMode: 'draw' }), false)
        }
    }
    if (knowsSkill(active, 'gongsundu_anliao') && !onceUsed('gongsundu_anliao')) {
        const low = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (low) {
            offer('gongsundu_anliao', 32, ['value'], () => useSkill('gongsundu_anliao', [self], [low.id]),
                undefined, skillAction('gongsundu_anliao', [self], [low.id]), false)
        }
    }
    if (knowsSkill(active, 'chenlin_mou_yaozuo')
        && active.chenlinMouYaozuoPhaseKey !== currentPhaseKey(state)
        && hand.length > 0 && enemies.length > 0) {
        offer('chenlin_mou_yaozuo', 42, ['value'], () => useSkill('chenlin_mou_yaozuo', [], []),
            undefined, skillAction('chenlin_mou_yaozuo', [], []), false)
    }
    if (knowsSkill(active, 'dianwei_mou_kuangzhan')
        && active.dianweiMouKuangzhanPhaseKey !== currentPhaseKey(state)
        && hand.length < active.maxHp
        && enemies.some(({ g }) => g.alive && g.hand.length > 0)) {
        // 手牌越少摸得越多、拼点轮次越多：先把手里的牌打出去再用，分随缺口升高；
        // 没有带手牌的敌人时不空拼（避免把拼点反杀/送牌给队友之外的角色）。
        const kzGain = active.maxHp - hand.length
        offer('dianwei_mou_kuangzhan', 30 + kzGain * 5, ['value'], () => useSkill('dianwei_mou_kuangzhan', [], []),
            undefined, skillAction('dianwei_mou_kuangzhan', [], []), false)
    }
    if (knowsSkill(active, 'luxun_mou_zhanyan')
        && !active.usedLimitedSkills.includes('luxun_mou_zhanyan')
        && (active.hp < active.maxHp
            || (active.luxunMouZhanyanDamagedBy?.length ?? 0) > 0
            || state.generals.some((g) => g.alive && g !== active && g.chained))) {
        offer('luxun_mou_zhanyan', 55, ['value'], () => useSkill('luxun_mou_zhanyan', [], []),
            undefined, skillAction('luxun_mou_zhanyan', [], []), false)
    }
    if (knowsSkill(active, 'guanyu_mou_juao')
        && active.guanyuMouJuaoPhaseKey !== currentPhaseKey(state)
        && (hand.length + Object.values(active.equip ?? {}).filter(Boolean).length) > 0 && inRangeFoes.length > 0) {
        offer('guanyu_mou_juao', 46, ['burst'], () => useSkill('guanyu_mou_juao', [], []),
            undefined, skillAction('guanyu_mou_juao', [], []), false)
    }
    if (knowsSkill(active, 'liuyong_zhuning')
        && !(active.liuyongZhuningPhaseKeys ?? []).includes(currentPhaseKey(state))) {
        // 诛佞：把“隙”交给己方核心队友做封乡回血锚点，自己留防御牌；印出的杀打敌人
        const zSafe = hand.filter(c => !isPeachCard(c) && !isDodgeCard(c)
            && c.name !== TrickCardName.NEGATE)
        const low = [...(zSafe.length > 0 ? zSafe : hand)]
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const zAlly = allies
            .filter(({ g }) => g.alive && g !== active)
            .sort((a, b) => b.g.hand.filter(c => c.liuyongXi).length
                - a.g.hand.filter(c => c.liuyongXi).length
                || b.g.hand.length - a.g.hand.length || a.index - b.index)[0]
        const zFoePool = inRangeFoes.length > 0 ? inRangeFoes : enemies
        const foe = [...zFoePool]
            .sort((a, b) => slashTargetValue(state, b.g) - slashTargetValue(state, a.g)
                || a.index - b.index)[0]
        const zKeepDefense = zSafe.length === 0
        if (low && zAlly && foe && !zKeepDefense) {
            offer('liuyong_zhuning', 46, ['value'],
                () => useSkill('liuyong_zhuning', [zAlly.index, foe.index], [low.id], { zhuningUse: 'slash' }),
                undefined, skillAction('liuyong_zhuning', [zAlly.index, foe.index], [low.id], { zhuningUse: 'slash' }), false)
        }
    }
    if (knowsSkill(active, 'xunxu_boqia') && !onceUsed('xunxu_boqia') && hand.length >= 3) {
        const bqTurn = state.turnSerial ?? 0
        const bqNames = active.xunxuBoqiaTurn === bqTurn ? (active.xunxuBoqiaNames ?? []) : []
        const three = [...hand].sort((a, b) => keepValue(a) - keepValue(b)).slice(0, 3)
        // 显式按杀目标价值挑残血/空手/高威胁敌人，不继承集火顺位首项。
        const foe = [...inRangeFoes]
            .filter(({ g }) => g.alive)
            .sort((a, b) => slashTargetValue(state, b.g) - slashTargetValue(state, a.g) || a.index - b.index)[0]
        if (three.length === 3 && foe
            && active.xunxuBoqiaBannedTurn !== bqTurn
            && !bqNames.includes(BasicCardName.ATTACK)
            && state.attackUsedThisTurn < slashQuota(state, active)) {
            const ids = three.map(c => c.id)
            offer('xunxu_boqia', 44, ['value'], () => useSkill('xunxu_boqia', [foe.index], ids, { boqiaName: BasicCardName.ATTACK }),
                undefined, skillAction('xunxu_boqia', [foe.index], ids, { boqiaName: BasicCardName.ATTACK }), false)
        }
    }
    if (knowsSkill(active, 'renwan_juanji') && !onceUsed('renwan_juanji')) {
        offer('renwan_juanji', 34, ['value'], () => useSkill('renwan_juanji', [], [], { juanjiMode: '3' }),
            undefined, skillAction('renwan_juanji', [], [], { juanjiMode: '3' }), false)
    }
    // 乱斗池主动技：骁决 / 通绝
    if (knowsSkill(active, 'yanliang_xing_xiaojue') && (enemies[0] ?? inRangeFoes[0])) {
        // 决斗无距离限制：显式按杀目标价值挑残血/空手/高威胁敌人，不继承集火顺位首项。
        const xjPool = enemies.length > 0 ? enemies : inRangeFoes
        const xjFoe = xjPool
            .filter(({ g }) => g.alive)
            .sort((a, b) => slashTargetValue(state, b.g) - slashTargetValue(state, a.g) || a.index - b.index)[0]
        if (xjFoe) {
            offer('yanliang_xing_xiaojue', 44, ['value'], () => useSkill('yanliang_xing_xiaojue', [xjFoe.index]),
                undefined, skillAction('yanliang_xing_xiaojue', [xjFoe.index]), false)
        }
    }
    if (knowsSkill(active, 'liuyan_tongjue') && !onceUsed('liuyan_tongjue') && hand.length > 0) {
        const low = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        const qunAlly = state.generals
            .map((g, index) => ({ g, index }))
            .find(({ g, index }) => g.alive && g !== active && kingdomOf(g) === 'qun'
                && g.faction === active.faction)
        if (low && qunAlly) {
            offer('liuyan_tongjue', 22, ['value'], () => useSkill('liuyan_tongjue', [qunAlly.index], [low.id]),
                undefined, skillAction('liuyan_tongjue', [qunAlly.index], [low.id]), false)
        }
    }
    // 勤王（界刘谌）：有蜀势力队友持【杀】时，对攻击范围内的敌人视为出杀
    if (knowsSkill(active, 'liuchen_qinwang')) {
        const qwAlly = state.generals.some((g) => g.alive && g !== active
            && kingdomOf(g) === 'shu' && g.hand.some(isSlashCard))
        const qwFoe = enemies
            .filter(({ g }) => g.alive && getAttackRange(active, g, state.generals).inRange)
            .sort((a, b) => a.g.hp - b.g.hp || a.index - b.index)[0]
        if (qwAlly && qwFoe) {
            offer('liuchen_qinwang', 42, ['value'], () => useSkill('liuchen_qinwang', [qwFoe.index]),
                undefined, skillAction('liuchen_qinwang', [qwFoe.index]), false)
        }
    }
    // 黄天（界张角）：群势力角色把【闪电】/【闪】交给己方张角主公，每阶段限一次
    if (kingdomOf(active) === 'qun'
        && (active as any).zhangjiaoHuangtianPhaseKey !== currentPhaseKey(state)) {
        const htLord = state.generals.find((g) => g.alive && g !== active
            && knowsSkill(g, 'zhangjiao_jie_huangtian'))
        const htCards = hand.filter((c) => c.name === BasicCardName.DODGE
            || c.name === TrickCardName.LIGHTNING)
        const htCard = [...htCards].sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (htLord && htCard && htLord.faction === active.faction) {
            offer('zhangjiao_jie_huangtian', 24, ['value'],
                () => useSkill('zhangjiao_jie_huangtian', [], [htCard.id]),
                undefined, skillAction('zhangjiao_jie_huangtian', [], [htCard.id]), false)
        }
    }
    if (knowsSkill(active, 'xuelingyun_anzhi') && !onceUsed('xuelingyun_anzhi')
        && active.xuelingyunAnzhiDisabledTurn !== (state.turnSerial ?? 0)) {
        offer('xuelingyun_anzhi', 26, ['value'], () => useSkill('xuelingyun_anzhi', [], []),
            undefined, skillAction('xuelingyun_anzhi', [], []), false)
    }
    if (knowsSkill(active, 'xuelingyun_sp_qiaozhi')) {
        const gained = active.xuelingyunSpQiaozhiGainedId
        const stillOwns = !!gained && (
            active.hand.some(c => c.id === gained)
            || Object.values(active.equip).some(c => c?.id === gained)
            || (active.judgeZone ?? []).some(c => c.id === gained)
        )
        const low = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (!stillOwns && low) {
            offer('xuelingyun_sp_qiaozhi', 30, ['value'], () => useSkill('xuelingyun_sp_qiaozhi', [], [low.id], { qiaozhiDiscardCardId: low.id }),
                undefined, skillAction('xuelingyun_sp_qiaozhi', [], [low.id], { qiaozhiDiscardCardId: low.id }), false)
        }
    }
    // 评骘（庞宏）：转换技，能再发动时同样报价（按上一次结算结果判断）
    if (knowsSkill(active, 'panghong_pingzhi')) {
        const phaseKey = currentPhaseKey(state)
        const turn = state.turnSerial ?? 0
        const canAgain = active.panghongPingzhiWatchTurn === turn
            && state.pendingResponseQueue.length === 0 && !state.negateWindow
            && ((active.panghongPingzhiWatchMode === 'yang' && active.panghongPingzhiWatchDamaged !== true)
                || (active.panghongPingzhiWatchMode === 'yin' && active.panghongPingzhiWatchDamaged === true))
        const canUse = active.panghongPingzhiLastPhaseKey !== phaseKey || canAgain
        const pingzhiFoe = enemies
            .filter(({ g }) => g.alive && g.hand.length > 0)
            .sort((a, b) => cardRichness(b.g) - cardRichness(a.g)
                || b.g.hand.length - a.g.hand.length || a.index - b.index)[0]
        if (canUse && pingzhiFoe) {
            offer('panghong_pingzhi', 42, ['value'],
                () => useSkill('panghong_pingzhi', [pingzhiFoe.index], []),
                undefined, skillAction('panghong_pingzhi', [pingzhiFoe.index], []), false)
        }
    }
    // 杀通常最后出：此时对手的防御结构已被前面的牌改变。
    // 例外是“破坏手牌窗口”（disruptFoe）：先杀逼出闪，再让拆/顺收掉剩下的牌。
    // 疠火②（程普）：把普通【杀】改成火【杀】，对藤甲/连环目标收益明显。
    // 结算后必定失去1点体力（hp=1 时会自杀，所以只在自己能扛时报价）。
    // 界程普已换成【殷鉴】，不再有这条转化。
    if (canAttack
        && knowsSkill(active, 'chengpu_lihuo')
        && active.hp > 1) {
        const plainSlash = slashesInHand.find((c) => c.name === BasicCardName.ATTACK)
        const lihuoFoe = inRangeFoes.find(({ g }) => aiHasArmor(state, g, EquipmentCardName.VINE))
            ?? inRangeFoes.find(({ g }) => g.chained)
        if (plainSlash && lihuoFoe) {
            offer('lihuo', BASE_SCORE.slash + 10 + tempo.output, ['burst'],
                () => use(plainSlash, [lihuoFoe.index], { lihuo: true }))
        }
    }
    if (canAttack) {
        // 与 predictSlash / slashDamageOpts 同一口径：只有非普通性质的【杀】能穿藤甲；
        // 朱雀羽扇只在开启牌堆优化且牌面为普通【杀】时把普通杀视为火杀
        const bypassVineBySlash = (c?: Card): boolean => !!c && (slashNature(c) !== 'normal' ||
            (state.weaponEnhance === true && aiHasWeapon(state, active, EquipmentCardName.ZHUQUE_FAN)
                && c.name === BasicCardName.ATTACK))
        // 青釭剑 / 陷阵拼点赢后 / 无前等 armorIgnore 钩子：目标防具对该次使用无效
        const ignoresArmorFor = (g: GeneralView) => armorIgnoredAgainst(state, active, g)
        const foesForSlashCard = (c: Card) => {
            const base = c && (active.weifuTurn === state.turnSerial
                && active.weifuCategory === c.category
                || active.slashNoRangeTurn === true
                || wukuangMiddleNoLimit(state, active, c))
                ? enemies.filter(({ g, index }) => g.alive && !blockedByKongcheng(g) && index !== xianzhenBlocked)
                : slashFoes
            return base.filter(({ g, index }) => g.alive && canCardTarget(state, active, c, index))
        }
        const slashHasLegalTarget = (c: Card): boolean => foesForSlashCard(c).some(({ g }) => {
            const armor = aiArmorName(state, g)
            if (armor === EquipmentCardName.NIOH_SHIELD && isBlackCard(c) && !ignoresArmorFor(g)) return false
            if (armor === EquipmentCardName.VINE && !bypassVineBySlash(c)
                && !ignoresArmorFor(g)) return false
            return true
        })
        // 每一杀的伤害按目标单独算：酒/裸衣/古锭刀/忠义/藤甲/白银狮子都会改变点数
        const damageOf = (target: GeneralView, source: Card | undefined) => slashDamageAgainst(
            state, active, target, source ?? ({ name: BasicCardName.ATTACK } as Card),
        )
        // 1 点额外伤害（如火杀打藤甲）要能压过集火加权（12）与属性杀保留差价（6），
        // 否则 2 点伤害的藤甲目标会输给集火对象身上 1 点的普通杀。
        const SLASH_DAMAGE_WEIGHT = 20
        const strongHitFocus = knowsSkill(active, 'lvbu_wushuang')
            || knowsSkill(active, 'lvbu_mou_wushuang')
            || knowsSkill(active, 'machao_tieqi')
            || knowsSkill(active, 'machao_mou_tieqi')
        const slashScoreAgainst = (c: Card | undefined, g: GeneralView, index: number): number => {
            const armor = aiArmorName(state, g)
            const armorIgnored = ignoresArmorFor(g)
            if (armor === EquipmentCardName.VINE && !bypassVineBySlash(c) && !armorIgnored) return -Infinity
            if (armor === EquipmentCardName.NIOH_SHIELD && c && isBlackCard(c) && !armorIgnored) return -Infinity
            const dmg = damageOf(g, c)
            if (index === avoidKillIndex && g.hp <= dmg) return -Infinity
            const targetValue = slashTargetValue(state, g, c, dmg, armorIgnored)
            if (targetValue <= -50) return -Infinity
            // 集火加权沿用战略层的 focusIndex（旧 `focusFoe` 口径），不跟目标层
            // 的「限制下回合威胁」走：白银狮子把伤害压成 1 时，别为多 1 点伤害改打满血敌人。
            // 伤害按封顶 2 点计分：3 点以上多为溢伤，避免酒+古锭刀把目标从残血集火位拉走。
            // 无双 / 铁骑的价值在强命：该拿来压低集火目标，而不是看谁防御弱去另开战场。
            const focus = index === strategy.focusIndex
                ? (strongHitFocus ? 200 : 12)
                : 0
            // 谋吕布无双②：本回合首次伤害且目标没有【闪】可出时 +1；优先挑断闪目标吃满加伤。
            const wsPending = knowsSkill(active, 'lvbu_mou_wushuang')
                && active.wushuangBonusTurn !== state.turnSerial
            const wsNoDodge = wsPending
                ? Math.max(0, 1 - (guessByIndex.get(index) ?? guessHand(state, playerId, index)).atLeastOne('dodge'))
                : 0
            const wsBonus = wsPending ? wsNoDodge * 18 : 0
            const jiangColor = sunceSlashColorBonus(state, state.generals.indexOf(active), index, c)
            // 星黄忠【势敌】：自己回合内黑色【杀】不能被响应，同价时优先黑杀（不可闪避的稳定命中）。
            const shidiBlack = knowsSkill(active, 'huangzhong_xing_shidi') && c && isBlackCard(c) ? 18 : 0
            // 界于禁【毅重②】：你使用黑色【杀】指定手牌数不大于你的角色后，其不能响应，同价优先黑杀。
            const yizhongBlack = knowsSkill(active, 'yujin_jie_yizhong') && c && isBlackCard(c)
                && g.hand.length <= active.hand.length ? 18 : 0
            // 闪邓艾【骤临】：回合开始时不在目标攻击范围内，本回合对其【杀】伤害 +1，优先挑这类目标。
            const zhuolinBonus = knowsSkill(active, 'dengai_shan_zhoushuo')
                && (active as any).zhuolinTurn === state.turnSerial
                && !((active as any).zhuolinInRange ?? []).includes(index) ? 22 : 0
            // 闪陆逊【逐北①】：本回合受过伤害/失去最后手牌的角色，伤害 +1 且用牌无次数限制。
            const zhubeiBonus = knowsSkill(active, 'luxun_shan_zhubei')
                && (((g as any).damageTakenThisTurn ?? 0) > 0
                    || (g as any).handEmptiedTurn === state.turnSerial) ? 22 : 0
            return targetValue + Math.min(dmg, 2) * SLASH_DAMAGE_WEIGHT + focus + jiangColor + wsBonus
                + shidiBlack + yizhongBlack + zhuolinBonus + zhubeiBonus
        }
        // 手里有多张不同【杀】时：默认打出去换牌代价最低的那张（普通杀 < 火杀/雷杀），
        // 只有属性杀对当前目标多出的伤害/连环传导收益压过保留差价时，才改用属性杀；
        // 对所有目标都无效的牌（黑杀遇仁王盾、普通杀遇藤甲）不参与。
        // 行图（裴秀）：出牌顺序沿点数链走，上一张的约数（摸牌）优先于普通牌，倍数的【杀】次之
        const xingtuChainBonus = (c: Card): number => {
            if (!knowsSkill(active, 'peixiu_xingtu')) return 0
            const prev = active.xingtuLastPoint
            if (!(typeof prev === 'number' && prev > 0) || !((c.value ?? 0) > 0)) return 0
            if (prev % c.value === 0) return 16
            if (c.value % prev === 0) return 10
            return 0
        }
        const slashOptionValue = (c: Card): number => {
            let best = -Infinity
            for (const { g, index } of foesForSlashCard(c)) {
                best = Math.max(best, slashScoreAgainst(c, g, index))
            }
            // 无谋：南蛮/万箭转【杀】可按原锦囊目标数同时打多个敌人，多目标收益要计入选牌比较。
            if (Number.isFinite(best) && knowsSkill(active, 'lvbu_shen_wumou')
                && wumouConvertsToSlash(active, c)
                && (c.name === TrickCardName.BARBARIANS || c.name === TrickCardName.ARROWS)) {
                const wmFoes = foesForSlashCard(c).filter(({ g }) => {
                    const armor = aiArmorName(state, g)
                    if (armor === EquipmentCardName.NIOH_SHIELD && isBlackCard(c) && !ignoresArmorFor(g)) return false
                    if (armor === EquipmentCardName.VINE && !bypassVineBySlash(c) && !ignoresArmorFor(g)) return false
                    return true
                })
                if (wmFoes.length > 1) best += (wmFoes.length - 1) * 22
            }
            return Number.isFinite(best) ? best - keepBaseOf(c) + xingtuChainBonus(c) : -Infinity
        }
        const legalSlashes = slashesInHand.filter(slashHasLegalTarget)
        const slash = (legalSlashes.length > 0
            ? legalSlashes.slice().sort((a, b) => {
                const va = slashOptionValue(a)
                const vb = slashOptionValue(b)
                return va === vb ? keepBaseOf(a) - keepBaseOf(b) : vb - va
            })[0]
            : slashesInHand[0])
        // 无效目标直接排除：仁王盾黑杀、藤甲普通杀（青釭剑/属性杀除外）
        // 威抚（牵招）：与判定牌同类别的那张【杀】无距离限制，所以要把攻击范围外的敌人也纳入候选，
        // 否则 AI 拿到「无距离」也不会用，只会打身边的人。
        const slashFoesForCard = slash ? foesForSlashCard(slash) : slashFoes
        const slashCandidates = slashFoesForCard.filter(({ g, index }) => {
            const armor = aiArmorName(state, g)
            const armorIgnored = ignoresArmorFor(g)
            const armorMatch = armor === EquipmentCardName.VINE && bypassVineBySlash(slash)
            const vineBlocked = armor === EquipmentCardName.VINE && !armorMatch && !armorIgnored
            return !vineBlocked && !(index === avoidKillIndex && g.hp <= damageOf(g, slash))
                && slashTargetValue(state, g, slash, damageOf(g, slash), armorIgnored) > -50
        })
        // 目标与选牌同一口径评分：斩杀/目标价值/额外伤害都参与，集火加权只作加成，
        // 不再无条件把已选中的【杀】改打到集火目标身上（会浪费火杀打藤甲的 2 点伤害）。
        const slashTarget = slashCandidates
            .slice()
            .sort((a, b) => slashScoreAgainst(slash, b.g, b.index) - slashScoreAgainst(slash, a.g, a.index)
                || a.index - b.index)[0]
        // 酒按“这刀实际要砍的人”判断（与下方 needsWineFirst 同口径），不再拿 focusIndex 顶替。
        if (wineReady && slash && slashTarget && !cyclePending && !hsWineBlocked && !douzhenWineBlocked
            && wineWorthTarget(slashTarget.g) && !baitBeforeCrossbow(slashTarget.g)) {
            offer('wine', BASE_SCORE.wine + 60 + tempo.burst, ['burst'], () => use(wineCard, [self]), undefined,
                { kind: 'card', cardId: wineCard.id, targetIndices: [self] })
        }
        // 这一杀实际被闪开的概率：手牌里的闪 + 防具（青釭剑无视防具）
        const slashOdds = (target: GeneralView, source: Card | undefined) => predictSlash(
            target,
            source ?? ({ name: BasicCardName.ATTACK } as Card),
            {
                state,
                damage: damageOf(target, source),
                ignoresArmor: ignoresArmorFor(target),
                // 明牌里已经看到闪，这一杀就是必被闪；反过来没看到闪就近乎必中
                dodgeChance: handDodgeChance(state, playerId, state.generals.indexOf(target)),
            },
        )
        // 目标数上限 ≥2 时补第二个目标：威抚、天义、犷骜、方天画戟、疠火都走这条上限。
        // 额外目标不额外付牌，但每个目标各自过【闪】/防具，所以只挑命中率不低的第二个目标。
        const slashCap = slash ? slashMaxTargets(state, active, slash) : 1
        const wfNoRangeNow = !!slash && active.weifuTurn === state.turnSerial
            && active.weifuCategory === slash.category
        // 「+1」的来源不同，第二个目标的额外约束也不同：陷阵只能指定拼点对手、
        // 短兵要求距离1、其余（方天/疠火/天义/誓仇）超距仍会被引擎拒。
        // 这里按来源先筛一遍，免得一条不合法的目标把整张【杀】带下水。
        const xianzhenExtraIdx = knowsSkill(active, 'gaoshun_xianzhen')
            && active.xianzhenTurn === state.turnSerial
            && typeof active.extraTargetIndex === 'number'
            ? active.extraTargetIndex
            : undefined
        const secondFoeExtraOk = (index: number) => {
            if (xianzhenExtraIdx !== undefined) return index === xianzhenExtraIdx
            if (wfNoRangeNow) return true
            if (active.slashNoRangeTurn === true) return true
            if (knowsSkill(active, 'dingfeng_duanbing')) {
                return getAttackRange(active, state.generals[index], state.generals).distance <= 1
            }
            return slashFoes.some((f) => f.index === index)
        }
        // 誓仇（SP马超）：已损失体力 X = 可额外指定 X 名目标，按目标数上限铺满（不只取第二个）；
        // 其余多目标来源维持既有的只补一个第二目标行为
        const extraFoeLimit = knowsSkill(active, 'machao_sp_shicou')
            ? Math.max(0, slashCap - 1)
            : 1
        const extraFoes = slashCap >= 2 && slash && slashTarget && extraFoeLimit > 0
            ? slashCandidates
                .filter(({ index }) => index !== slashTarget.index && secondFoeExtraOk(index))
                .map((c) => ({ ...c, odds: slashOdds(c.g, slash!) }))
                .filter(({ odds }) => odds.hitChance >= 0.45)
                .sort((a, b) => (b.odds.expectedDamage - a.odds.expectedDamage)
                    || (a.g.hp - b.g.hp) || a.index - b.index)
                .slice(0, extraFoeLimit)
            : []
        // 铁索还能免费重铸时先重铸再出杀：换来的那张未知牌可能直接改变该杀谁、要不要喝酒。
        // 斩杀也一样——重铸不占出杀次数，先看牌再杀不会亏。（无中生有不在此列：它本来就
        // 排在杀之前，压掉杀反而会把三线采样的宏观候选砍掉一条。）
        if (slash && slashTarget && !chainRecastPending) {
            const odds = slashOdds(slashTarget.g, slash)
            const targetDamage = damageOf(slashTarget.g, slash)
            // 斩杀概率按“不被闪”折算；主帅被杀直接获胜，边锋被杀顺带摸牌
            const lethalChance = slashTarget.g.hp <= targetDamage
                ? (useKillExpectimax
                    ? killExpectimaxTarget(slashTarget.index, 1 - odds.hitChance)
                    : odds.hitChance)
                : 0
            // 属性杀命中横置目标还会把伤害传导给其他横置角色
            const chainBonus = slashTarget.g.chained
                ? chainSplashValue(state, active, slashTarget.index, targetDamage, slashNature(slash)) * odds.hitChance
                : 0
            // 下一回合就要出手的敌人：现在打不死，回头就是他打我们
            const slashPlan = planOf(slashTarget.index)
            const urgency = slashPlan?.actsThisRound
                ? Math.min(8, Math.round(slashPlan.threat * 0.8))
                : 0
            const killBonus = lethalChance *
                (isLordRole(slashTarget.g.seatRole) ? 40 : 12) + urgency * lethalChance
            // 酒与铁索是杀的前置动作，未完成时压后出杀；藏弩诱闪时这一张先用普通杀
            const needsWineFirst = wineReady && !baitBeforeCrossbow(slashTarget.g)
                && wineWorthTarget(slashTarget.g)
            const armorMatch = aiArmorName(state, slashTarget.g) === EquipmentCardName.VINE &&
                bypassVineBySlash(slash)
            // 藤甲免疫普通杀：没有火杀/雷杀/朱雀扇、也没青釭剑时这一杀完全浪费
            const vineBlocked = aiArmorName(state, slashTarget.g) === EquipmentCardName.VINE && !armorMatch &&
                !aiHasWeapon(state, active, EquipmentCardName.QINGGANG_SWORD)
            // 集火对象手里还有牌、这一刀又不是斩杀：提前出手逼闪，为后面的拆/顺开路
            const disruptBonus = disruptFoe && slashTarget.index === disruptFoe.index &&
                disruptFoe.g.hand.length >= 2 && disruptFoe.g.hp > targetDamage &&
                !vineBlocked ? 22 : 0
            // 收益：期望伤害 + 空手目标的压制 + 铁索传导；风险：藤甲/前置动作造成的浪费
            const value = estimateAction({
                preset: BASE_SCORE.slash,
                gain: Math.round((odds.expectedDamage - 0.5) * 8) +
                    Math.round(chainBonus) +
                    (slashTarget.g.hand.length === 0 ? 10 : 0) +
                    // 第二个目标的期望伤害也算进收益：不额外付牌，只是多冒一次被闪
                    extraFoes.reduce((sum, f) => sum + Math.round(f.odds.expectedDamage * 6), 0),
                risk: (vineBlocked ? 32 : 0) + (wantsChainFirst ? 14 : 0) + (needsWineFirst ? 22 : 0),
                strategic: tempo.output +
                    terms(slashTarget.g, { defense: odds.dodgeChance, killChance: lethalChance, armorMatch }) +
                    killBonus + disruptBonus +
                    // 图射（刘焉）：先用掉手里最后一张基本牌，后续非装备牌才能稳定触发摸牌
                    (knowsSkill(active, 'liuyan_tuyi')
                        && hand.filter(c => c.category === CardCategory.BASIC).every(c => c.id === slash.id)
                        && hand.some(c => c.category !== CardCategory.BASIC && c.category !== CardCategory.EQUIPMENT)
                        ? 18 : 0),
            })
            let slashTargets = [slashTarget.index, ...extraFoes.map((f) => f.index)]
            // 无谋：南蛮/万箭转【杀】时可把攻击范围内的多个敌人一起指定（目标数按原锦囊展开）
            if (knowsSkill(active, 'lvbu_shen_wumou') && wumouConvertsToSlash(active, slash)
                && (slash.name === TrickCardName.BARBARIANS || slash.name === TrickCardName.ARROWS)) {
                const wmTargets = slashCandidates.map(c => c.index)
                if (wmTargets.length > 1) slashTargets = wmTargets
            }
            offer('slash', value.immediate, ['burst', 'value'], () => use(slash, slashTargets), value,
                { kind: 'card', cardId: slash.id, targetIndices: slashTargets })
        }
        // 统率三军：己方边锋在下次行动前必死（敌方联动可击杀）时，主动用【杀】收掉：
        // 击杀奖励 2 张留在己方、敌方少摸 2 张，里外里 4 张牌差；边锋自己不出【闪】、
        // 濒死时也不救（见 dodge-or-aoe / peach-save）。不选八卦阵目标，避免判定不确定。
        for (const allyIndex of [...otherAllies].sort((a, b) => state.generals[a].hp - state.generals[b].hp || a - b)) {
            const ally = state.generals[allyIndex]
            if (!ally?.alive || allyIndex === xianzhenBlocked || allyIndex === avoidKillIndex) continue
            if (!getAttackRange(active, ally, state.generals).inRange) continue
            if (!doomedFlankInfo(state, playerId, allyIndex)?.doomed) continue
            const armor = aiArmorName(state, ally)
            if (armor === EquipmentCardName.EIGHT_TRIGRAMS) continue
            const allyArmorIgnored = ignoresArmorFor(ally)
            const sacrificeSlash = slashesInHand.find((c) => {
                if (armor === EquipmentCardName.NIOH_SHIELD && isBlackCard(c) && !allyArmorIgnored) return false
                if (armor === EquipmentCardName.VINE && !bypassVineBySlash(c) && !allyArmorIgnored) return false
                return slashDamageAgainst(state, active, ally, c) >= ally.hp
            })
            if (!sacrificeSlash) continue
            let value = estimateAction({
                preset: BASE_SCORE.slash,
                gain: 40,
                risk: 0,
                strategic: Math.max(0, tempo.output) + 24,
            })
            // 有可杀的敌人时，自收必死边锋只能作为低优先兜底，不能压过对敌出杀：
            // 标尺 brawl-1003-124 中收 4 张手牌的己方边锋 148 分压过对敌杀 85 / 借刀 68，
            // 评测差 357（收己方边牌 = 只换 2 张，还白送刀；对敌杀才有压制）。
            if (slashTarget) {
                const capped = Math.min(value.immediate, 45)
                if (capped < value.immediate) {
                    value = { ...value, immediate: capped, strategic: value.strategic - (value.immediate - capped) }
                }
            }
            offer('slash_ally', value.immediate, ['value', 'burst'],
                () => use(sacrificeSlash, [allyIndex]), value,
                { kind: 'card', cardId: sacrificeSlash.id, targetIndices: [allyIndex] })
            break
        }
        // 队友已横置：火杀/雷杀打在队友身上触发铁索，把同点数属性伤害传给所有已横置的敌人；
        // 对手手里的【闪】挡不住传导伤害。藤甲只是让火伤 +1，白板队友也能作为传导点。
        if (allyConduit && !allyConduit.needChain) {
            const conduitAlly = state.generals[allyConduit.allyIndex]
            const conduitSlash = allyConduit.slash
            const handHasSlash = hand.some((c) => c.id === conduitSlash.id)
            if (conduitAlly?.alive && conduitAlly.chained && handHasSlash) {
                // 队友自己会放弃出【闪】（见 dodge-or-aoe 的铁索传导分支），命中不看队友手牌里的闪
                const odds = predictSlash(conduitAlly, conduitSlash, {
                    state,
                    damage: allyConduit.damage,
                    ignoresArmor: ignoresArmorFor(conduitAlly),
                    dodgeChance: 0,
                })
                const splash = chainSplashValue(
                    state, active, allyConduit.allyIndex, allyConduit.damage, allyConduit.nature,
                )
                if (splash > 0) {
                    const allyCost = damageSeverity(conduitAlly, {
                        state, source: active, amount: allyConduit.damage, nature: allyConduit.nature,
                    })
                    const value = estimateAction({
                        preset: BASE_SCORE.slash,
                        gain: Math.round((splash - allyCost) * odds.hitChance),
                        risk: 0,
                        strategic: tempo.output +
                            terms(conduitAlly, { ally: true, allyRisk: 0.4, defense: odds.dodgeChance }),
                    })
                    offer('slash_conduit', value.immediate, ['burst'],
                        () => use(conduitSlash, [allyConduit.allyIndex]), value,
                        { kind: 'card', cardId: conduitSlash.id, targetIndices: [allyConduit.allyIndex] })
                }
            }
        }
        // 龙胆（闪当杀）/ 武圣（红牌当杀）补刀
        const mouLongdanCanSlash = knowsSkill(active, 'zhaoyun_mou_longdan')
            && (active as any).zhaoyunMouLongdanUsed !== true
            && ((active as any).zhaoyunMouLongdanOutput ?? [BasicCardName.ATTACK, BasicCardName.DODGE])
                .map(String).includes(String(BasicCardName.ATTACK))
        if (!slash && slashTarget && (knowsSkill(active, 'zhaoyun_longdan') || mouLongdanCanSlash)) {
            const mouInput: string[] = ((active as any).zhaoyunMouLongdanInput ?? [BasicCardName.ATTACK, BasicCardName.DODGE]).map(String)
            const dodge = [...hand]
                .filter((c) => knowsSkill(active, 'zhaoyun_longdan')
                    ? isDodgeCard(c)
                    : mouLongdanCanSlash && mouInput.includes(String(c.name)) && String(c.name) !== String(BasicCardName.ATTACK))
                .sort((a, b) => keepValue(a) - keepValue(b))[0]
            if (dodge) {
                const odds = slashOdds(slashTarget.g, dodge)
                const score = BASE_SCORE.slash - 6 + tempo.output +
                    terms(slashTarget.g, {
                        defense: odds.dodgeChance,
                        killChance: odds.killChance,
                    }) - holdPenalty(dodge, { peaches, dodges, danger })
                offer('longdan', score, ['burst', 'value'], () => use(dodge, [slashTarget.index]),
                    { kind: 'card', cardId: dodge.id, targetIndices: [slashTarget.index] })
            }
        }
        if (!slash && slashTarget && knowsSkill(active, 'zhongyao_huomo')
            && !(active.basicUsedThisTurn ?? []).includes(BasicCardName.ATTACK)) {
            // 活墨置顶的黑色牌由下家摸到：下家是己方给价值最高的，下家是敌人给最没用的
            const hmSlashIdx = state.generals.indexOf(active)
            const hmSlashToFriend = hmSlashIdx >= 0 && deckTopGoesToFriend(state, hmSlashIdx, playerId)
            const blackForSlash = [...hand]
                .filter((c) => c.category !== CardCategory.BASIC &&
                    (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB))
                .sort((a, b) => hmSlashToFriend ? keepValue(b) - keepValue(a) : keepValue(a) - keepValue(b))[0]
            if (blackForSlash) {
                const odds = slashOdds(slashTarget.g, blackForSlash)
                const score = BASE_SCORE.slash - 10 + tempo.output +
                    terms(slashTarget.g, {
                        defense: odds.dodgeChance,
                        killChance: odds.killChance,
                    }) - holdPenalty(blackForSlash, { peaches, dodges, danger })
                offer('huomo_slash', score, ['burst', 'value'],
                    () => use(blackForSlash, [slashTarget.index], { huomo: 'attack' }))
            }
        }
        if (!slash && slashTarget && (knowsSkill(active, 'guanyu_wusheng')
            || knowsSkill(active, 'guanping_sp_yiji') || knowsSkill(active, 'guanyu_sp_wusheng'))) {
            const spWusheng = knowsSkill(active, 'guanyu_sp_wusheng')
            const wushengCard = [...hand]
                .filter((c) => (spWusheng || isRedCard(c)) && keepValue(c) <= 70)
                .sort((a, b) => keepValue(a) - keepValue(b))[0]
            if (wushengCard) {
                const odds = slashOdds(slashTarget.g, wushengCard)
                const score = BASE_SCORE.slash - 8 + tempo.output +
                    terms(slashTarget.g, {
                        defense: odds.dodgeChance,
                        killChance: odds.killChance,
                    }) - holdPenalty(wushengCard, { peaches, dodges, danger })
                offer(knowsSkill(active, 'guanping_sp_yiji') ? 'yiji' : 'wusheng', score, ['burst', 'value'],
                    () => use(wushengCard, [slashTarget.index], knowsSkill(active, 'guanping_sp_yiji')
                        ? { yiji: true } : { wusheng: true }))
            }
        }
        // 竭勇（界关平）：手牌里最后一张红色牌当【杀】——【桃】/【闪】留着救命，不当【杀】扔
        if (!slash && slashTarget && canAttack && knowsSkill(active, 'guanping_jie_jieyong')) {
            const jyReds = hand.filter((c) => isRedCard(c))
            const jy = jyReds.length === 1 && !isPeachCard(jyReds[0]) && jyReds[0].name !== BasicCardName.DODGE
                ? jyReds[0]
                : undefined
            if (jy) {
                const odds = slashOdds(slashTarget.g, jy)
                const score = BASE_SCORE.slash - 9 + tempo.output +
                    terms(slashTarget.g, {
                        defense: odds.dodgeChance,
                        killChance: odds.killChance,
                    }) - holdPenalty(jy, { peaches, dodges, danger })
                offer('jieyong', score, ['burst', 'value'],
                    () => use(jy, [slashTarget.index], { jieyong: true }))
            }
        }
        // 龙怒（神刘备）：阳→红色手牌当火【杀】（无距离限制，但仍计次数）；阴→锦囊牌当雷【杀】（不计入次数限制）
        if (knowsSkill(active, 'liubei_shen_longnu')) {
            const isLongnuFire = !!active.longnuFirePhase
            const canLongnuAct = isLongnuFire ? canAttack : (active.longnuThunderPhase && !slash && !!slashTarget)
            if (canLongnuAct) {
                const lnPool = isLongnuFire
                    ? [...hand].filter((c) => isRedCard(c) && !isPeachCard(c) && keepValue(c) <= 80)
                    : [...hand].filter((c) => c.category === CardCategory.TRICK && keepValue(c) <= 76)
                const lnCard = lnPool.sort((a, b) => keepValue(a) - keepValue(b))[0]
                const lnPlay = lnCard ? longnuConvertedSlash(active, lnCard) : undefined
                if (lnCard && lnPlay) {
                    // 阳形态无距离：候选覆盖全部存活敌人，不能只看 slashFoes（否则远位无目标直接不出牌）
                    const lnFoes = isLongnuFire
                        ? enemies.filter(({ g, index }) => g.alive && index !== avoidKillIndex
                            && !blockedByKongcheng(g)
                            && slashTargetValue(state, g, lnPlay, damageOf(g, lnPlay), ignoresArmorFor(g)) > -50)
                        : slashCandidates
                    const lnTarget = lnFoes.slice()
                        .sort((a, b) => slashScoreAgainst(lnPlay, b.g, b.index)
                            - slashScoreAgainst(lnPlay, a.g, a.index) || a.index - b.index)[0]
                    if (lnTarget) {
                        const odds = slashOdds(lnTarget.g, lnPlay)
                        const score = BASE_SCORE.slash - 6 + tempo.output +
                            terms(lnTarget.g, {
                                defense: odds.dodgeChance,
                                killChance: odds.killChance,
                            }) - holdPenalty(lnCard, { peaches, dodges, danger })
                        offer('longnu', score, ['burst', 'value'],
                            () => use(lnCard, [lnTarget.index], { longnu: true }))
                    }
                }
            }
        }
    }

    // 借刀杀人：在持刀者→被杀者配对里挑收益最高的一对。
    // 被拒绝时我方得到持刀者的武器；要让武器由我方拿到，所以按我方装备后的实际用途估价，
    // 而不是只看敌人武器攻击范围。方天画戟的特效要求最后一张手牌为【杀】（加强版敌众我寡），
    // 借刀杀人支付后当前手牌不满足时只剩攻击范围，不能按爆发武器计价（题22）。
    // 持刀者也可以是队友：队友的武器交给我方能发挥更大价值、且队友不该为这点伤害出杀时，
    // 同样用【借刀杀人】把武器传过来（题23：B 的诸葛连弩交给有三张杀的 A）。
    const borrowWeaponValue = (weapon: Card | undefined, paying: Card): number =>
        weaponValueForGeneral(state, self, weapon, {
            hand: hand.filter((c) => c.id !== paying.id),
            tempo,
            burst: wantsChainFirst || tempo.burst > 0,
        })
    const bestBorrowPair = (card: Card): { holderIndex: number; killTargetIndex: number; offerScore: number } | undefined => {
        const afterHand = hand.filter((c) => c.id !== card.id)
        let best: {
            holderIndex: number; killTargetIndex: number; rank: number; victimScore: number; offerScore: number
        } | undefined
        const consider = (
            holderIndex: number, killTargetIndex: number, rank: number, victimScore: number, offerScore: number,
        ) => {
            if (!best || rank > best.rank || (rank === best.rank && victimScore > best.victimScore)) {
                best = { holderIndex, killTargetIndex, rank, victimScore, offerScore }
            }
        }
        for (const holder of enemies) {
            for (const killTarget of enemies) {
                if (holder.index === killTarget.index) continue
                if (!borrowSwordPairOk(state, active, card, holder.index, killTarget.index)) continue
                const victimScore = enemyTargetScore(state, killTarget.g)
                const score = borrowWeaponValue(holder.g.equip.weapon, card) + victimScore
                consider(holder.index, killTarget.index, score, victimScore, BASE_SCORE.borrow_sword + 8)
            }
        }
        for (const holder of allies) {
            if (holder.index === self || !holder.g.alive || !holder.g.equip.weapon) continue
            for (const killTarget of enemies) {
                if (holder.index === killTarget.index) continue
                if (!borrowSwordPairOk(state, active, card, holder.index, killTarget.index)) continue
                const verdict = evaluateBorrowAlly(state, holder.index, self, killTarget.index, {
                    userHand: afterHand,
                    tempo,
                    burst: wantsChainFirst || tempo.burst > 0,
                })
                if (!verdict.refuse || verdict.transferGain <= 0) continue
                consider(
                    holder.index, killTarget.index, verdict.transferGain,
                    enemyTargetScore(state, killTarget.g),
                    BASE_SCORE.borrow_sword + 8 + Math.round(verdict.transferGain * 0.5),
                )
            }
        }
        return best
            ? { holderIndex: best.holderIndex, killTargetIndex: best.killTargetIndex, offerScore: best.offerScore }
            : undefined
    }
    const borrowSword = hand.find((c) => c.name === TrickCardName.BORROW_SWORD)
    if (borrowSword) {
        // 双目标合法性交给 legal-actions：持刀者要有武器、两人都能被这张牌指定
        // （帷幕/空城/智迟/拒战/流转），且被杀者在持刀者攻击范围内。
        // 手写四个条件会漏掉流转，报出必被拒的候选；合法性一律交给 legal-actions。
        const pair = bestBorrowPair(borrowSword)
        if (pair) {
            offer('borrow_sword', pair.offerScore, ['control'],
                () => use(borrowSword, [pair.holderIndex, pair.killTargetIndex]), undefined,
                { kind: 'card', cardId: borrowSword.id, targetIndices: [pair.holderIndex, pair.killTargetIndex] })
        }
    }

    // 帷幕（SP贾诩）：手里没有【借刀杀人】时，把黑色非锦囊牌当【借刀杀人】用
    if (!borrowSword && knowsSkill(active, 'jiaxu_sp_weimu')) {
        const wmCard = [...hand]
            .filter((c) => (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
                && c.category !== CardCategory.TRICK && keepValue(c) <= 60)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (wmCard) {
            const wmPair = bestBorrowPair(wmCard)
            if (wmPair) {
                offer('weimu_borrow', wmPair.offerScore - 6, ['control'],
                    () => use(wmCard, [wmPair.holderIndex, wmPair.killTargetIndex], { weimu: true }), undefined,
                    { kind: 'card', cardId: wmCard.id, targetIndices: [wmPair.holderIndex, wmPair.killTargetIndex] })
            }
        }
    }

    // 层 1：延时控制。判定区"后到先判"——本次贴上的那张最先判定，
    // 所以要乐先判就直接贴乐；要兵粮先判（对手手牌已见底时更痛）就贴兵粮。
    // 能斩杀的目标不贴，避免刚贴上就被打死。
    const hasJudge = (g: GeneralView, name: string) => g.judgeZone.some((c) => c.name === name)
    // 能斩杀的目标不贴，避免刚贴上就被打死；空手残血的目标也大概率被后续伤害带走
    const likelyDeadThisTurn = (index: number): boolean => {
        if (lethalOf(index).lethal) return true
        const g = state.generals[index]
        return canAttack && slashesInHand.length > 0 && g.hp <= 2 && g.hand.length === 0
            && getAttackRange(active, g, state.generals).inRange
    }
    const delayedFoes = enemies.filter(({ index }) => !likelyDeadThisTurn(index))
    const byThreat = (
        a: (typeof delayedFoes)[number],
        b: (typeof delayedFoes)[number],
    ) => (planOf(b.index)?.threat ?? 0) - (planOf(a.index)?.threat ?? 0) || a.index - b.index
    const overCards = hand.filter((c) => c.name === TrickCardName.OVERINDULGENCE)
    let over: Card | undefined
    let overTarget: (typeof delayedFoes)[number] | undefined
    if (overCards.length > 0) {
        // 贴给下一回合最危险的那个人：手里的杀、诸葛连弩、能否够到主帅都算在内。
        // 同名多副本（黑/红乐不思蜀）时按目标挑合法副本，避免第一张黑牌遮蔽红牌。
        overTarget = delayedFoes
            .filter(({ g, index }) => !hasJudge(g, TrickCardName.OVERINDULGENCE)
                && overCards.some((c) => !blockedByWeimu(g, c) && canCardTarget(state, active, c, index)))
            .sort(byThreat)[0]
        if (overTarget) {
            const target = overTarget
            over = overCards.find((c) => !blockedByWeimu(target.g, c)
                && canCardTarget(state, active, c, target.index))!
            const usedOver = over
            const starved = target.g.hand.length <= 2
            const plan = planOf(target.index)
            // 判红心即解除；对方有改判将时收益打折，敌方还留着无懈也要扣
            const success = delayedSuccessChance(state, target.g, { kind: 'overindulgence', playerId })
            offer('overindulgence', BASE_SCORE.overindulgence + tempo.control -
                (starved ? 6 : 0) - (strategy.enemySaving ? 6 : 0) +
                Math.round((success - 0.75) * 24) - Math.round(negateRisk(state, playerId) * 8) +
                Math.min(12, Math.round((plan?.threat ?? 0) * (plan?.actsThisRound ? 1 : 0.5))) +
                terms(target.g, { defense: 0.3 }),
                ['control'], () => use(usedOver, [target.index]), undefined,
                { kind: 'card', cardId: usedOver.id, targetIndices: [target.index] })
        }
    }
    const supply = hand.find((c) => c.name === TrickCardName.SUPPLY_SHORTAGE)
    if (supply) {
        // 兵粮寸断断的是摸牌：手牌见底、又马上要行动的目标最疼
        const reachableSupply = delayedFoes
            .filter(({ g, index }) => !hasJudge(g, TrickCardName.SUPPLY_SHORTAGE)
                && duanliangTargetLegal(active, g, distanceTo(state, active, g))
                && !blockedByWeimu(g, supply)
                && canCardTarget(state, active, supply, index))
        // 乐不思蜀已经落在/即将落在某名敌人头上时，先把兵粮贴给在他之前行动的敌人：
        // 断掉该敌人摸牌，降低其摸到拆/顺/无懈破坏乐的概率（考题30）。
        const overGuarded = overTarget ?? enemies
            .filter(({ g }) => g.judgeZone.some((c) => c.name === TrickCardName.OVERINDULGENCE))
            .sort(byThreat)[0]
        const selfIdx = state.generals.indexOf(active)
        const turnOrder: number[] = []
        for (let step = 1; step < state.generals.length; step++) {
            const idx = (selfIdx + step) % state.generals.length
            if (idx !== selfIdx) turnOrder.push(idx)
        }
        const guardedPos = overGuarded ? turnOrder.indexOf(overGuarded.index) : -1
        const guards = guardedPos > 0
            ? reachableSupply
                .filter(({ index }) => {
                    const pos = turnOrder.indexOf(index)
                    return pos >= 0 && pos < guardedPos
                })
                .sort(byThreat)
            : []
        const bySupplyPriority = (a: (typeof reachableSupply)[number], b: (typeof reachableSupply)[number]) =>
            duanliangTargetPriority(state, b.index) - duanliangTargetPriority(state, a.index)
            || byThreat(a, b)
        const supplyTarget = guards[0] ?? [...reachableSupply].sort(bySupplyPriority)[0]
        if (supplyTarget) {
            const starved = supplyTarget.g.hand.length <= 2
            const plan = planOf(supplyTarget.index)
            const success = delayedSuccessChance(state, supplyTarget.g, { kind: 'supply_shortage', playerId })
            offer('supply_shortage', BASE_SCORE.supply_shortage + tempo.control +
                (starved ? 10 : 0)
                + Math.round((success - 0.75) * 24) -
                Math.round(negateRisk(state, playerId) * 8) +
                Math.min(12, Math.round(plan?.threat ?? 0)) +
                terms(supplyTarget.g, { defense: 0.3 }),
                ['control'], () => use(supply, [supplyTarget.index]), undefined,
                { kind: 'card', cardId: supply.id, targetIndices: [supplyTarget.index] })
        }
    }

    // 闪电：只能贴给自己，判定区干净时放上去博概率。
    // 它把胜负交给判定，只有己方明确劣势（人均体力低于敌方）才值得赌一把；
    // 均势/小优时它是废牌，留在手里被顺走反而可能成为对面的翻盘点（考题 2.2）。
    const lightning = hand.find((c) => c.name === TrickCardName.LIGHTNING)
    if (lightning) {
        const selfIdx = state.generals.indexOf(active)
        const selfHasLightning = active.judgeZone.some((c) => c.name === TrickCardName.LIGHTNING)
        const allyHpRate = allies.length > 0 ? allies.reduce((sum, { g }) => sum + g.hp, 0) / allies.length : 0
        const enemyHpRate = enemies.length > 0 ? enemies.reduce((sum, { g }) => sum + g.hp, 0) / enemies.length : 0
        if (selfIdx >= 0 && !selfHasLightning && enemyHpRate > allyHpRate
            && canCardTarget(state, active, lightning, selfIdx)) {
            offer('lightning', 54, ['control'], () => use(lightning, [selfIdx]), undefined,
                { kind: 'card', cardId: lightning.id, targetIndices: [selfIdx] })
        }
    }

    // ── 乱斗版扩展（二）：主动技按“牌换收益”的顺序进入候选表
    // 虎啸：对体力值不小于你的角色造成1点火焰伤害，本回合用牌无距离限制
    if (knowsSkill(active, 'guanyinping_huxiao') && !onceUsed('guanyinping_huxiao')) {
        const hxFoe = enemies
            .filter(({ g }) => g.hp >= active.hp)
            .sort((a, b) => a.g.hp - b.g.hp)[0]
        if (hxFoe) {
            offer('guanyinping_huxiao', 58, ['burst'], () =>
                useSkill('guanyinping_huxiao', [hxFoe.index]),
                undefined, skillAction('guanyinping_huxiao', [hxFoe.index]), false)
        }
    }
    // 武继：修改雪恨直到本阶段结束（后续以雪恨牌造成伤害时摸牌）
    if (knowsSkill(active, 'guanyinping_wuji')
        && !active.usedLimitedSkills.includes('guanyinping_wuji')) {
        offer('guanyinping_wuji', 34, ['value'], () => useSkill('guanyinping_wuji'), skillAction('guanyinping_wuji'))
    }
    // 长标：把手里的废牌整体当一张杀
    if (knowsSkill(active, 'zhurong_changbiao') && !onceUsed('zhurong_changbiao') && canAttack) {
        const cbJunk = changbiaoJunkCard(hand)
        // 长标当【杀】：显式按杀目标价值挑残血/空手/高威胁敌人，不继承集火顺位首项。
        const cbFoe = [...slashFoes]
            .filter(({ g }) => g.alive)
            .sort((a, b) => slashTargetValue(state, b.g) - slashTargetValue(state, a.g) || a.index - b.index)[0]
        if (cbJunk && cbFoe) {
            offer('zhurong_changbiao', 58, ['burst'], () =>
                useSkill('zhurong_changbiao', [cbFoe.index], [cbJunk.id]),
                skillAction('zhurong_changbiao', [cbFoe.index], [cbJunk.id]))
        }
    }
    // 魄袭（神甘宁）：弃四张不同花色换资源，目标手牌够多时才值得
    if (knowsSkill(active, 'ganning_shen_poxi') && !onceUsed('ganning_shen_poxi')
        && hand.length >= 2 && enemies.length > 0) {
        const pxFoe = enemies.filter(({ g }) => g.hand.length >= 3)
            .sort((a, b) => b.g.hand.length - a.g.hand.length || a.index - b.index)[0]
        if (pxFoe) {
            offer('ganning_shen_poxi', 52, ['control'], () =>
                useSkill('ganning_shen_poxi', [pxFoe.index]),
                { kind: 'skill', skillId: 'ganning_shen_poxi', targetIndices: [pxFoe.index] })
        }
    }
    // 爵制（裴秀）：弃至少两张牌换一张牌堆里「点数和 mod 13」那一档的牌（0 记 13），净亏一张牌。
    // 旧条件是「手牌超上限 2 张 + 两张 keepValue<60 的废牌」，两条件相乘实战几乎撞不上
    // （S3 探针 18 将 ×4 局里唯一一条 0 触发）。改成按净值判，口径见 planJuezhi：
    // 刚超上限时交出去的是本来就要扔的牌，成本归零；没超上限则按一个牌位计价。
    if (knowsSkill(active, 'peixiu_juezhi') && hand.length >= 3) {
        const jzPlan = planJuezhi(active, state.deck, hand)
        if (jzPlan && jzPlan.gain >= JUEZHI_MIN_GAIN) {
            offer('peixiu_juezhi', 25, ['control'], () => useSkill('peixiu_juezhi'))
        }
    }
    // 维律（向宠）：废除自己一个空装备栏，换队友一件牌堆里的装备 + 1 点回复。
    // 代价是永久的栏位，所以只挑「自己没穿、牌堆里真有」的那种栏，且必须有受伤的队友。
    if (knowsSkill(active, 'xiangchong_weilv')) {
        const wlAbolished = ((active as { abolishedSlots?: unknown }).abolishedSlots as string[] | undefined) ?? []
        const wlSlot = state.deck.find((c) => c.category === CardCategory.EQUIPMENT && c.equipSlot
            && !wlAbolished.includes(c.equipSlot)
            && !(active.equip as Record<string, unknown> | undefined)?.[c.equipSlot])
        const wlAlly = otherAllies
            .map((index) => ({ index, g: state.generals[index] }))
            .filter(({ g }) => !!g && g.alive && g.hp < g.maxHp)
            .sort((a, b) => (a.g.maxHp - a.g.hp) - (b.g.maxHp - b.g.hp))[0]
        if (wlSlot && wlAlly) {
            offer('xiangchong_weilv', 30, ['value'], () => useSkill('xiangchong_weilv'),
                skillAction('xiangchong_weilv', []))
        }
    }
    // 笔心（张芝·洗墨③后）：出牌阶段「需要使用基本牌时」声明类别，摸 1 张并把该类别手牌当一张基本牌用。
    // 在还有可声明次数（每种类别整局 3 次）且存在「手里没有该类别牌」的空类别时白摸一张，价值明确才发。
    if (knowsSkill(active, 'zhangzhi_bixin') && (active.zhangzhi_bixin_stage ?? 0) >= 3) {
        const bxCounts = active.bixinDeclaredCounts ?? {}
        const bxCats = [CardCategory.BASIC, CardCategory.TRICK, CardCategory.EQUIPMENT]
        const bxFree = bxCats.some((cat) => (bxCounts[String(cat)] ?? 0) < 3
            && !hand.some((c) => c.category === cat))
        if (bxFree) {
            offer('zhangzhi_bixin', 22, ['value'], () => useSkill('zhangzhi_bixin'), skillAction('zhangzhi_bixin', []))
        }
    }
    // 稽疑（管辂）：花自己一张手牌与敌人拼点，赢了还能继续攒拼点牌，
    // 最后把「目标 × 效果」组合成一张基本牌/普通锦囊用出去。手牌只剩一张时
    // 拼完就没牌了，收益抵不上，直接不发（每次发动至少消耗自己一张、对方一张，天然收敛）。
    if (knowsSkill(active, 'guanlu_jiyi') && hand.length >= 2) {
        const jyFoe = enemies
            .filter(({ g }) => g.hand.length > 0)
            .sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
        if (jyFoe) {
            offer('guanlu_jiyi', 46, ['value'], () => useSkill('guanlu_jiyi', [jyFoe.index]),
                skillAction('guanlu_jiyi', [jyFoe.index]))
        }
    }
    // 野破（刘繇）：已受伤角色数 = 手牌数时，把最便宜的一张牌当【桃】（自己受伤）或【杀】（有敌人在范围内）用。
    // 结算后若仍相等，引擎会接着问「重铸另一牌名」与「分配等量点伤害」，走通用响应分支。
    if (knowsSkill(active, 'liuyao_yepo') && !onceUsed('liuyao_yepo')
        && state.generals.filter((g) => g.alive && g.hp < g.maxHp).length === hand.length && hand.length > 0) {
        const lyaCard = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        // 野破当【杀】同样受杀次数限制；次数用尽时只考虑当【桃】自救。
        // 显式按杀目标价值挑残血/空手/高威胁敌人，不继承集火顺位首项。
        const lyaFoe = canAttack ? [...slashFoes]
            .filter(({ g }) => g.alive)
            .sort((a, b) => slashTargetValue(state, b.g) - slashTargetValue(state, a.g) || a.index - b.index)[0]
            : undefined
        if (lyaFoe) {
            offer('liuyao_yepo', 46, ['value'], () =>
                useSkill('liuyao_yepo', [lyaFoe.index], [lyaCard.id]),
                skillAction('liuyao_yepo', [lyaFoe.index], [lyaCard.id]))
        } else if (active.hp < active.maxHp) {
            offer('liuyao_yepo', 40, ['value'], () =>
                useSkill('liuyao_yepo', [], [lyaCard.id]),
                skillAction('liuyao_yepo', [], [lyaCard.id]))
        }
    }
    // 狭局（刘繇）：令上一名回复牌使用者摸一张、上一名伤害牌使用者弃至少一张；
    // 二者手牌数大小关系不变时结束本回合、还能用弃牌堆里的弃置牌（每次至少耗掉伤害牌使用者一张牌，天然收敛）。
    if (knowsSkill(active, 'liuyao_xiaju')) {
        const lxHeal = state.lastRecoverCardUserIndex === undefined ? undefined : state.generals[state.lastRecoverCardUserIndex]
        const lxDmg = state.lastDamageCardUserIndex === undefined ? undefined : state.generals[state.lastDamageCardUserIndex]
        const lxDmgCards = lxDmg ? lxDmg.hand.length + Object.values(lxDmg.equip).filter(Boolean).length : 0
        if (lxHeal?.alive && lxDmg?.alive && lxDmgCards > 0) {
            offer('liuyao_xiaju', 30, ['value'], () => useSkill('liuyao_xiaju'), skillAction('liuyao_xiaju', []))
        }
    }
    // 辩眉（马伦）：与「手牌恰好比你多 1 张」的角色拼点，赢家摸牌，赢了还能再开一次。
    // 只在自己手上有一张高点牌（≥11）时发——否则等于送一张牌让对方摸。
    if (knowsSkill(active, 'malun_bianmei') && !onceUsed('malun_bianmei')
        && (active.bianmeiPhase ?? '') !== currentPhaseKey(state)
        && hand.some((c) => c.value >= 11)) {
        const bmPool = [
            ...enemies.map(({ g, index }) => ({ g, index, foe: true })),
            ...otherAllies.map((index) => ({ g: state.generals[index], index, foe: false })),
        ].filter(({ g }) => !!g && g.alive && g.hand.length === hand.length + 1)
        const bmTarget = bmPool.find((p) => p.foe) ?? bmPool[0]
        if (bmTarget) {
            offer('malun_bianmei', 30, ['control'], () => useSkill('malun_bianmei'),
                skillAction('malun_bianmei'))
        }
    }
    // 逆固（势孙綝）：弃 1 张牌，换本回合下 X 次伤害 +1（X = 不交牌的角色数）。
    // 花色唯一性只限制重复花色，弃 1 张必然合法；只要攻击范围内有敌人就值得发。
    if (knowsSkill(active, 'sunchen_shi_nigu') && !onceUsed('sunchen_shi_nigu') && hand.length > 0) {
        const ngFoes = enemies.filter(({ g }) => g.alive && getAttackRange(active, g, state.generals).inRange)
        if (ngFoes.length > 0) {
            offer('sunchen_shi_nigu', 35, ['control'], () => useSkill('sunchen_shi_nigu'),
                skillAction('sunchen_shi_nigu'))
        }
    }
    // 募讨（鲍信）：把目标的【杀】从其下家起逐张散给每人，最后一名接 X 点伤害（X ≤ 2）。
    // 只在「预期最后一名是自己人」时发——否则是替对面分发武器。
    if (knowsSkill(active, 'baoxin_taotao') && !onceUsed('baoxin_taotao')) {
        // 【杀】按牌名族算（普通杀 / 火杀 / 雷杀 / 冰杀 / 刺杀），与引擎 `isSlashName` 同口径——
        // 用户 2026-12-09 确认。目标可能在本回合前一步被消耗，所以执行那一刻重算一次，
        // 算不出来就让 playTail 落到下一个动作。
        const ttAlive = state.generals.filter((g) => g.alive)
        const slashCount = (g: (typeof state.generals)[number]) => g.hand.filter(isSlashCard).length
        const pickTaotaoTarget = () => {
            const scored: { index: number; score: number }[] = []
            for (const { index, g } of enemies) {
                if (!g.alive) continue
                const n = slashCount(g)
                if (n <= 0) continue
                const start = ttAlive.indexOf(g)
                const last = ttAlive[(start + n) % ttAlive.length]
                if (last && last !== active && last.faction === active.faction) {
                    scored.push({ index, score: 100 + n * 10 })
                }
            }
            // 自己仅 1 张杀或自己手牌杀数落在下家敌人时，自用可稳定把伤害导向敌方；
            // 若最后一名会轮到自己/队友则不报，避免反噬。
            const selfN = slashCount(active)
            if (selfN > 0) {
                const start = ttAlive.indexOf(active)
                const last = ttAlive[(start + selfN) % ttAlive.length]
                const lastIsFoe = !!last && last !== active
                    && (enemies.some(({ g }) => g === last) || last.faction !== active.faction)
                if (lastIsFoe) scored.push({ index: state.generals.indexOf(active), score: 60 + selfN * 5 })
            }
            scored.sort((a, b) => b.score - a.score || a.index - b.index)
            const bestIdx = scored[0]?.index
            return bestIdx === undefined ? undefined : { index: bestIdx, g: state.generals[bestIdx] }
        }
        // act 只能写报价那一刻的目标：run 里重算一次是为了跟随「执行时」的局面变化，
        // 若两者不一致，重放会指向已失效的目标并返回 false，被记成「不可重放」而不是静默改语义。
        const ttQuoted = pickTaotaoTarget()
        if (ttQuoted) {
            offer('baoxin_taotao', 40, ['control'], () => {
                const now = pickTaotaoTarget()
                return now ? useSkill('baoxin_taotao', [now.index]) : false
            }, { kind: 'skill', skillId: 'baoxin_taotao', targetIndices: [ttQuoted.index] })
        }
    }
    // 谏立（桓阶）：把一张【杀】塞给「射程里有敌人」的队友，让他替我们补一刀；
    // 收牌的人若不用牌，就得对你造成 1 点伤害。每阶段限两次；优先给能打到敌人的队友，
    // 手牌≥3 时附带一张非防御废牌凑到 1 张手牌触发清政；残局不交光防御牌。
    if (knowsSkill(active, 'huanjie_jianli') && hand.length >= 2) {
        const jlUses = active.skillsUsedThisTurn.filter((id) => id === 'huanjie_jianli').length
        const jlSlash = hand.find(isSlashCard)
        if (jlUses < 2 && jlSlash) {
            const jlAlly = otherAllies
                .map((index) => ({ index, g: state.generals[index] }))
                .filter(({ g }) => !!g && g.alive
                    && enemies.some(({ g: foe }) => foe.alive && getAttackRange(g, foe, state.generals).inRange))
                .sort((a, b) => {
                    const reachA = enemies.filter(({ g: foe }) => foe.alive
                        && getAttackRange(a.g, foe, state.generals).inRange).length
                    const reachB = enemies.filter(({ g: foe }) => foe.alive
                        && getAttackRange(b.g, foe, state.generals).inRange).length
                    return reachB - reachA || b.g.hand.length - a.g.hand.length || a.index - b.index
                })[0]
            if (jlAlly) {
                const jlExtra = hand.length >= 3
                    ? hand.filter((c) => !isSlashCard(c) && !isPeachCard(c) && !isDodgeCard(c)
                        && c.name !== TrickCardName.NEGATE)
                        .sort((a, b) => keepValue(a) - keepValue(b))[0]
                    : undefined
                const jlGive = jlExtra ? [jlSlash.id, jlExtra.id] : [jlSlash.id]
                offer(`huanjie_jianli:${jlUses}`, 40, ['control'],
                    () => useSkill('huanjie_jianli', [jlAlly.index], jlGive),
                    undefined, skillAction('huanjie_jianli', [jlAlly.index], jlGive), false)
            }
        }
    }
    // 佐练（蔡瑁）：无代价——挑敌人各展示一张手牌，用牌堆里的火【杀】顶替。
    // 被换走的是随机牌（可能是桃/闪/装备），换回来的只是【杀】，对敌人只赚不亏；绝不用在队友身上。
    if (knowsSkill(active, 'caimao_zuolian') && (active.zuolianUsesPhase ?? 0) === 0) {
        const zlFoes = enemies
            .filter(({ g }) => g.alive && g.hand.length > 0)
            .sort((a, b) => cardRiches(b.g) - cardRiches(a.g))
            .slice(0, Math.max(1, active.hp))
        if (zlFoes.length > 0) {
            offer('caimao_zuolian', 30, ['control'], () => useSkill('caimao_zuolian', zlFoes.map(({ index }) => index)),
                skillAction('caimao_zuolian', zlFoes.map(({ index }) => index)))
        }
    }
    // 密诏（刘协）：整手牌交给己方，让他去和仇家拼点，赢的一方视为对输家出一张【杀】。
    // 不是斩杀专用：拼点本身就在消耗对面的牌、赢了还白打一张【杀】；而且刘协手牌清空后
    // 【天命】变成「弃 0 摸 2」，被【杀】时是纯赚 —— 常规回合也值得发。
    if (knowsSkill(active, 'liuxie_mizhao') && !onceUsed('liuxie_mizhao') && hand.length > 0) {
        const mzVictim = enemies
            .filter(({ g }) => g.alive)
            .sort((a, b) => (a.g.hp - b.g.hp) || (cardRiches(b.g) - cardRiches(a.g)))[0]
        if (mzVictim && otherAllies.length > 0) {
            // 接收者取手牌最多的队友：他要拿我们的整手牌去拼点，牌越多越可能拿到高点数。
            const mzAlly = otherAllies
                .map((index) => ({ index, g: state.generals[index] }))
                .sort((a, b) => cardRiches(b.g) - cardRiches(a.g))[0]
            offer('liuxie_mizhao', 45, ['control'], () => useSkill('liuxie_mizhao', [mzAlly.index, mzVictim.index]),
                { kind: 'skill', skillId: 'liuxie_mizhao', targetIndices: [mzAlly.index, mzVictim.index] })
        }
    }
    // 安国（界朱治）：给己方连做几项小补——先补【闪】并让自己摸一张，再拿护甲/装备。
    // 选项策略已在 ai-skill-option（敌人显式不同路径），缺的只是报价。
    if (knowsSkill(active, 'zhuzhi_anguo') && !onceUsed('zhuzhi_anguo')) {
        // 攻略：优先给团队需要补牌的角色（核心/残血/缺杀闪），不要无脑给自己
        const agDiscardEquip = getDiscardPileCards(state).some((c: Card) =>
            c.category === CardCategory.EQUIPMENT && !!c.equipSlot)
        const agTarget = [...allies]
            .map(({ g, index }) => {
                let score = 0
                if (g.hp <= 2) score += 30
                if (!g.hand.some((c: Card) => isDodgeCard(c))) score += 18
                if (!g.hand.some((c: Card) => isSlashCard(c))) score += 12
                if (agDiscardEquip && Object.values(g.equip ?? {}).filter(Boolean).length < 4) score += 6
                if (g.hand.length === 0) score += 10
                if (index === state.activeGeneralIndex) score -= 8
                return { g, index, score }
            })
            .sort((a, b) => b.score - a.score || a.index - b.index)[0]
        if (agTarget) {
            offer('zhuzhi_anguo', 40 + (agTarget.g.hp <= 2 ? 6 : 0), ['value'],
                () => useSkill('zhuzhi_anguo', [agTarget.index]),
                skillAction('zhuzhi_anguo', [agTarget.index]))
        }
    }
    // 宴诛（界孙休）：逼对方「弃一张牌并吃“诛”（下次受伤 +1）」或「把装备全交给我」。
    // 装备越多的人越难受，两边都是净赚；技能改过之后则无代价直接贴“诛”。
    if (knowsSkill(active, 'sunxiu_yanzhu') && !onceUsed('sunxiu_yanzhu')) {
        const yzTargetIdx = yanzhuTargetIndex(enemies, active.yanzhuModified === true)
        if (yzTargetIdx !== undefined) {
            offer('sunxiu_yanzhu', 45, ['control'], () => useSkill('sunxiu_yanzhu', [yzTargetIdx]),
                skillAction('sunxiu_yanzhu', [yzTargetIdx]))
        }
    }
    // 义绝（界关羽）：弃一张牌看对方一张手牌。红则白拿一张牌（顺带给他回血），
    // 黑则对面非锁定技全失效且不能用手牌，自己的♥【杀】伤害 +1 —— 手牌多的人最值得打。
    if (knowsSkill(active, 'guanyu_jie_yijue') && !onceUsed('guanyu_jie_yijue')) {
        const yjTarget = enemies
            .filter(({ g }) => g.hand.length > 0)
            .sort((a, b) => cardRiches(b.g) - cardRiches(a.g))[0]
        const yjCost = hand.find(isSlashCard) ?? hand.find(isDodgeCard) ?? hand[0]
        if (yjTarget && yjCost) {
            offer('guanyu_jie_yijue', 55, ['control'], () => useSkill('guanyu_jie_yijue', [yjTarget.index], [yjCost.id]),
                skillAction('guanyu_jie_yijue', [yjTarget.index], [yjCost.id]))
        }
    }
    // 灭计（界李儒）：把一张黑色锦囊压在牌堆顶，逼对方「交锦囊」或「弃两张非锦囊」。
    // 代价是暂失一张黑锦囊（下回合照样摸回来），换确定的牌差与破坏。
    if (knowsSkill(active, 'liru_mieji') && !onceUsed('liru_mieji')) {
        // 优先把低价值黑锦囊压顶（无懈等关键锦囊不轻易交），目标优先有锦囊且手牌多的敌人
        const mjCard = hand
            .filter((c) => c.category === CardCategory.TRICK
                && (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB))
            .sort((a, b) => keepValue(a) - keepValue(b) || a.id.localeCompare(b.id))[0]
        const mjTargetScore = (g: any) => {
            const trickCount = g.hand.filter((c: any) => c.category === CardCategory.TRICK).length
            return trickCount * 10 + g.hand.length * 4 + cardRiches(g) - (g.hp <= 1 ? 6 : 0)
        }
        const mjFoe = enemies
            .filter(({ g }) => g.hand.length > 0 || Object.values(g.equip ?? {}).some(Boolean))
            .sort((a, b) => mjTargetScore(b.g) - mjTargetScore(a.g) || a.index - b.index)[0]
        if (mjCard && mjFoe) {
            offer('liru_mieji', 50, ['control'], () => useSkill('liru_mieji', [mjFoe.index], [mjCard.id]))
        }
    }
    // 焚城（界李儒）：限定技，开局不交；至少两名敌人残血/空牌可压时才开，自己血低或手牌不足不开
    if (knowsSkill(active, 'liru_fencheng') && !(active.usedLimitedSkills ?? []).includes('liru_fencheng')
        && !onceUsed('liru_fencheng')) {
        const fcVulnerable = enemies.filter(({ g }) => {
            const avail = g.hand.length + Object.values(g.equip ?? {}).filter(Boolean).length
            return g.hp <= 2 || avail <= 1
        }).length
        const fcSelfSafe = active.hp >= 2 && hand.length >= 2
        if (fcSelfSafe && enemies.length >= 2 && fcVulnerable >= 2) {
            const fcScore = 54 + (fcVulnerable - 2) * 6 + (active.hp >= 3 ? 4 : 0)
            offer('liru_fencheng', fcScore, ['burst', 'control'], () => useSkill('liru_fencheng'))
        }
    }
    // 晖云（胡班）：手牌/装备区一张牌当【火攻】。优先打残血敌人；更多时候对卡手/缺牌的队友发动做汰换，
    // 自己手牌紧张时用冗余牌或装备，素材避开闪/桃/无懈；也可对自己发动（需保留至少一张手牌）
    if (knowsSkill(active, 'huban_huiyun') && (active.huiyunTurn ?? -1) !== (state.turnSerial ?? 0)) {
        const hyEquips = Object.values(active.equip ?? {}).filter((c): c is Card => !!c)
        const hyMaterials = [...hand, ...hyEquips]
        const hyIsDef = (c: Card) => isPeachCard(c) || isDodgeCard(c) || c.name === TrickCardName.NEGATE
        const hyCard = [...hyMaterials].sort((a, b) =>
            (hyIsDef(a) ? 1000 : 0) - (hyIsDef(b) ? 1000 : 0)
            || keepValue(a) - keepValue(b) || a.id.localeCompare(b.id))[0]
        if (hyCard) {
            const hyFromHand = hand.some(c => c.id === hyCard.id)
            const hyCands: Array<{ index: number; score: number; foe: boolean }> = []
            for (const { g, index } of enemies) {
                if (g.alive && g.hand.length > 0 && g.hp <= 2
                    && !zhichiImmuneNow(state, index) && !blockedByWeimu(g, hyCard)) {
                    hyCands.push({ index, score: 44 + (g.hp === 1 ? 8 : 0), foe: true })
                }
            }
            for (const { g, index } of allies) {
                if (index === self || !g.alive || g.hand.length === 0) continue
                if (blockedByWeimu(g, hyCard)) continue
                const stuck = g.hand.length <= 1 ? 8 : 0
                const noSlash = g.hand.some(c => isSlashCard(c)) ? 0 : 4
                hyCands.push({ index, score: 40 + stuck + noSlash, foe: false })
            }
            const hySelfOk = hyFromHand ? hand.length >= 3 : hand.length >= 2
            if (hySelfOk && !blockedByWeimu(active, hyCard)) {
                hyCands.push({ index: self, score: 28, foe: false })
            }
            const hyBest = hyCands.sort((a, b) => b.score - a.score || a.index - b.index)[0]
            if (hyBest) {
                offer('huban_huiyun', hyBest.score, hyBest.foe ? ['burst'] : ['value'], () =>
                    useSkill('huban_huiyun', [hyBest.index], [hyCard.id]),
                undefined, skillAction('huban_huiyun', [hyBest.index], [hyCard.id]))
            }
        }
    }
    // 联诛（吴匡）：手牌不到 5 张时把张数调到 5 等于纯白摸（内层只挑比自己当前手牌大的档）。
    if (knowsSkill(active, 'wukuang_lianzhu')) {
        const ljPhase = currentPhaseKey(state)
        const ljUsed = active.wukuangUsedPhaseKey === ljPhase ? (active.wukuangUsed ?? []) : []
        const ljSizes = [1, 3, 5]
            .filter((n) => !ljUsed.includes(n))
            .filter((n) => n > active.hand.length)
        if (ljSizes.length > 0) {
            const ljBest = Math.max(...ljSizes)
            offer('wukuang_lianzhu', 50 + Math.min(12, (ljBest - active.hand.length) * 4), ['value'], () =>
                useSkill('wukuang_lianzhu'), undefined, skillAction('wukuang_lianzhu'), false)
        }
    }
    // 严教（徐母）：亮牌堆顶 4 张，等分两组，自己一组、目标一组。目标只能选自己人——
    // 指向敌人等于白送一半牌。选谁由应答分支挑「手牌最少的队友」。
    if (knowsSkill(active, 'xumu_yanjiao') && (active.yanjiaoTurn ?? -1) !== (state.turnSerial ?? 0)) {
        if (allies.length > 0) offer('xumu_yanjiao', 48, ['value'], () => useSkill('xumu_yanjiao'),
            skillAction('xumu_yanjiao'))
    }
    // 舌耕（徐母）：受伤后可用一次免费严教，收益高，满足条件即主动发动（目标由应答分支选队友）
    if (knowsSkill(active, 'xumu_shegeng') && active.shegengPendingTurn !== undefined
        && state.generals.some((g, i) => g.alive && i !== state.activeGeneralIndex && i !== active.shegengSourceIndex)) {
        offer('xumu_shegeng', 55, ['value'], () => useSkill('xumu_shegeng'), skillAction('xumu_shegeng'))
    }
    // 活墨（SP钟繇）：把一张黑色牌扣到牌堆顶，视为同花色的基本牌（杀/桃/酒），再从牌堆底摸一张。
    // 牌数上是「一换一」，所以只在缺牌时用：手里没有【杀】但砍得到人，或者自己残血且手里没有桃。
    if (knowsSkill(active, 'zhongyao_sp_huomo') && (active.huomoSpTurn ?? -1) !== (state.turnSerial ?? 0)) {
        const hmBlack = [...hand]
            .filter((c) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const hmSlashFoes = enemies.filter(({ g }) => g.alive && getAttackRange(active, g, state.generals).inRange)
        const hmNeedSlash = !hand.some(isSlashCard) && hmSlashFoes.length > 0
            && (active.hp <= 2 || hmSlashFoes.some(({ g }) => g.hp <= 2))
        const hmNeedPeach = active.hp <= 2 && !hand.some(isPeachCard)
        if (hmBlack && (hmNeedSlash || hmNeedPeach)) {
            offer('zhongyao_sp_huomo', 54, ['burst'], () => useSkill('zhongyao_sp_huomo'),
                skillAction('zhongyao_sp_huomo'))
        }
    }
    // 断发（周鲂）：弃任意张黑色牌再摸等量，本阶段总张数受体力上限约束。
    // 等价于「只换废牌」的制衡：只把 60~70 分的黑牌换掉，桃/无懈/杀这些留牌基准之上的绝不碰。
    if (knowsSkill(active, 'zhoufang_duanfa')) {
        const dfLeft = Math.max(0, active.maxHp - (active.duanfaCount ?? 0))
        const dfJunk = [...hand]
            .filter((c) => (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB) && keepValue(c) <= 70)
            .sort((a, b) => keepValue(a) - keepValue(b))
            .slice(0, dfLeft)
        if (dfJunk.length > 0) {
            const dfIds = dfJunk.map((c) => c.id)
            offer('zhoufang_duanfa', 26 + dfJunk.length * 3, ['value'], () =>
                useSkill('zhoufang_duanfa', undefined, dfIds), skillAction('zhoufang_duanfa'))
        }
    }
    // 平讨（闪孙坚）：令一名敌人二选一——交给我们一张牌（我们下一张【杀】多一个目标），
    // 或者我们视为对他使用一张【杀】。对高威胁、手牌多、缺闪的敌人最痛；
    // 队友有关键牌（酒/连弩/延时锦囊）时也可对队友发动拿牌直接联动。
    // 限一次由引擎的 `skillsUsedThisTurn` 判定，上层用 onceUsed 对齐。
    if (knowsSkill(active, 'sunjian_shan_pingtao') && !onceUsed('sunjian_shan_pingtao')
        && state.attackUsedThisTurn < slashQuota(state, active)) {
        const ptKeyCard = (c: Card) => c.name === BasicCardName.WINE
            || c.name === EquipmentCardName.CROSSBOW
            || (c.category === CardCategory.TRICK && c.trickType === TrickType.DELAYED)
        const ptTarget = enemies
            .filter(({ g }) => g.alive && (g.hand.length > 0 || g.hp <= 2))
            .sort((a, b) => {
                const scoreOf = ({ g }: { g: typeof a.g }) =>
                    g.hand.length * 8 + enemyTargetScore(state, g) * 2
                    - g.hand.filter(isDodgeCard).length * 5
                return scoreOf(b) - scoreOf(a) || a.g.hp - b.g.hp || a.index - b.index
            })[0]
        const ptCanUseKey = (c: Card) => c.name !== BasicCardName.WINE && c.name !== EquipmentCardName.CROSSBOW
            || hand.some(isSlashCard)
        const ptAlly = allies
            .filter(({ g, index }) => g.alive && index !== self && g.hand.some(ptKeyCard))
            .map(({ g, index }) => ({
                g, index,
                key: g.hand.filter(ptKeyCard).sort((a, b) => keepValue(b) - keepValue(a))[0],
            }))
            .filter((x) => ptCanUseKey(x.key))
            .sort((a, b) => keepValue(b.key) - keepValue(a.key) || a.index - b.index)[0]
        if (ptAlly && ptAlly.key) {
            offer('sunjian_shan_pingtao:ally', 56 + keepValue(ptAlly.key) / 10, ['value', 'control'], () =>
                useSkill('sunjian_shan_pingtao', [ptAlly.index]),
                skillAction('sunjian_shan_pingtao', [ptAlly.index]))
        }
        if (ptTarget) {
            const ptScore = 46 + (hand.some(isSlashCard) ? 6 : 0)
                + (ptTarget.g.hand.length === 0 ? 8 : 0)
            offer('sunjian_shan_pingtao', ptScore, ['control'], () =>
                useSkill('sunjian_shan_pingtao', [ptTarget.index]),
                skillAction('sunjian_shan_pingtao', [ptTarget.index]))
        }
    }
    // 定叛（步骘）：令一名装备区有牌的角色摸一张，然后他二选一——让我们弃他两张，或收回全部装备并吃 1 点伤害。
    // 本阶段可用次数 = 本回合使用过的类别数，所以只有已经出过牌才报价。目标挑装备最肥的敌人。
    if (knowsSkill(active, 'buzhi_dingpan')) {
        const dpLimit = (active.usedCardCategories ?? []).length
        const dpPhase = `${currentPhaseKey(state)}`
        const dpUsed = active.dingpanPhase === dpPhase ? (active.dingpanCount ?? 0) : 0
        const equipWorth = (g: (typeof state.generals)[number]) =>
            Object.values(g.equip ?? {}).reduce((sum, c) => sum + (c ? keepValue(c) : 0), 0)
        const dpFoe = enemies
            .filter(({ g }) => g.alive && Object.values(g.equip ?? {}).some(Boolean))
            .sort((a, b) => equipWorth(b.g) - equipWorth(a.g))[0]
        if (dpLimit > dpUsed && dpFoe) {
            offer('buzhi_dingpan', 40, ['control'], () => useSkill('buzhi_dingpan', [dpFoe.index]))
        }
    }
    // 斩钉（族吴班）：任意张牌当一张【杀】。攻略口径：
    // - 手牌富余时把多余废牌压出去打伤害，避免回合结束弃牌；手里有真【杀】且手牌不溢出时不必拿牌换刀；
    // - 本回合【杀】次数已用尽就不能再出（命中后仍占一次次数，只有未造成伤害才不计）；
    // - 低血线、手牌少时不把牌全砍空；目标优先满血或能集火的敌人。
    const zdLimit = getHandLimit(active, state.generals)
    const zdSurplus = hand.length - zdLimit
    if (knowsSkill(active, 'wuban_zu_zhanding')
        && hand.length > 0
        && (state.attackUsedThisTurn ?? 0) < slashQuota(state, active)
        && (!hand.some(isSlashCard) || zdSurplus > 0)
        && (active.hp >= 2 || zdSurplus > 0)) {
        const zdTarget = enemies
            .filter(({ g }) => g.alive && getAttackRange(active, g, state.generals).inRange)
            .sort((a, b) => {
                const scoreA = (a.g.hp >= a.g.maxHp ? 8 : 0)
                    + (a.g.hand.length === 0 ? 4 : 0)
                    + tauntScore(tauntVector(state, a.g))
                const scoreB = (b.g.hp >= b.g.maxHp ? 8 : 0)
                    + (b.g.hand.length === 0 ? 4 : 0)
                    + tauntScore(tauntVector(state, b.g))
                return (scoreB - scoreA) || a.index - b.index
            })[0]
        const zdJunk = [...hand]
            .filter((c) => keepValue(c) <= 70)
            .sort((a, b) => keepValue(a) - keepValue(b))
        if (zdTarget && zdJunk.length > 0) {
            const zdPayCount = Math.max(1, Math.min(zdJunk.length, zdSurplus > 0 ? zdSurplus : 1))
            const zdPicks = zdJunk.slice(0, zdPayCount)
            const zdIds = zdPicks.map((c) => c.id)
            offer('wuban_zu_zhanding', 36, ['burst'], () =>
                useSkill('wuban_zu_zhanding', [zdTarget.index], zdIds),
                skillAction('wuban_zu_zhanding', [zdTarget.index], zdIds))
        }
    }
    // 长标（祝融）：任意张手牌当一张无距离限制的【杀】。只在「没有真【杀】」或「敌人在射程外」时才值，
    // 材料只用 70 分以下的牌；造成伤害时本阶段结束还能摸回等量，所以成本是「先垫一张废牌」。
    // 它仍然占【杀】的次数额度（引擎按普通杀结算），额度用完再报就是必然被拒。
    if (knowsSkill(active, 'zhurong_changbiao') && !onceUsed('zhurong_changbiao') && hand.length > 0
        && state.attackUsedThisTurn < slashQuota(state, active)) {
        const cbOutOfRange = enemies.filter(({ g }) => g.alive
            && !getAttackRange(active, g, state.generals).inRange)
        const cbPool = cbOutOfRange.length > 0
            ? cbOutOfRange
            : enemies.filter(({ g }) => g.alive)
        const cbTarget = cbPool
            .sort((a, b) => (tauntScore(tauntVector(state, b.g)) - tauntScore(tauntVector(state, a.g))) || a.index - b.index)[0]
        const cbJunk = [...hand].filter((c) => keepValue(c) <= 70).sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (cbTarget && cbJunk && (!hand.some(isSlashCard) || cbOutOfRange.length > 0)) {
            offer('zhurong_changbiao', 42, ['burst'], () =>
                useSkill('zhurong_changbiao', [cbTarget.index], [cbJunk.id]),
                skillAction('zhurong_changbiao', [cbTarget.index], [cbJunk.id]))
        }
    }
    // 挑衅（徐母的 ☆挑衅）：目标「除非对你出【杀】，否则你弃其一张牌」。空手但有装备的敌人
    // 只能白白掉一件装备，这是零风险的拆牌；手牌少且我们手里有【闪】时也值（他出杀我们躲掉，
    // 他不出就白拆一张）。徐母只有 3 血，没有闪时不为 1~2 张手牌冒这一刀。
    if (knowsSkill(active, 'tiaoxin') && !onceUsed(tiaoxinSkillIdOf(active))) {
        const txPool = enemies.filter(({ g }) => {
            if (!g.alive || !getAttackRange(g, active, state.generals).inRange) return false
            if (g.hand.length === 0) return true
            return g.hand.length <= 2 && hand.some(isDodgeCard)
        })
        const txFoe = txPool
            .sort((a, b) => {
                const tierA = a.g.hand.length === 0 ? 0 : 1
                const tierB = b.g.hand.length === 0 ? 0 : 1
                return tierA - tierB || a.g.hand.length - b.g.hand.length
                    || cardRichness(b.g) - cardRichness(a.g) || a.index - b.index
            })[0]
        if (txFoe) {
            offer('tiaoxin', 38 - txFoe.g.hand.length * 3, ['control'], () => useSkill('tiaoxin', [txFoe.index]),
                skillAction(tiaoxinSkillIdOf(active), [txFoe.index]))
        }
    }
    // 营盈（马伦）：把手牌数调到上限，视为使用一张【杀】。调高＝白摸牌再白送一刀，
    // 调低＝把溢出的牌当【杀】打出去，两者都划算。杀的目标由引擎弹面板（`malun_yingying_target`），
    // 出牌阶段只报「有敌人可打」这一条闸，真正的集火目标在回应面板里挑。
    if (knowsSkill(active, 'malun_yingying')) {
        const yyLimit = getHandLimit(active, state.generals)
        if (enemies.some(({ g }) => g.alive) && hand.length !== yyLimit) {
            const yyDrawn = active.yingyingDraw ?? 0
            const yyDumped = active.yingyingDiscard ?? 0
            if (hand.length < yyLimit && yyDrawn <= yyDumped) {
                // 摸到上限：净赚「上限 − 手牌」张牌，再白送一刀
                offer('malun_yingying', 72, ['value'], () => useSkill('malun_yingying'),
                    skillAction('malun_yingying'))
            } else if (hand.length > yyLimit) {
                // 弃到上限：代价是末尾这几张牌，全是废牌时才换这一刀
                const yyExcess = hand.length - yyLimit
                const yyTail = hand.slice(-yyExcess)
                const yyTailAvg = yyTail.reduce((sum, c) => sum + keepValue(c), 0) / Math.max(1, yyTail.length)
                if (yyTailAvg <= 60) {
                    offer('malun_yingying', 54, ['value'], () => useSkill('malun_yingying'),
                        skillAction('malun_yingying'))
                }
            }
        }
    }
    // 辩眉（马伦）：和「手牌恰好比我多一张」的角色拼点，赢了摸 1（或摸 2 让对方收回拼点牌），
    // 输了本轮链断（只损失一张拼点牌）。本质是用最便宜的一张牌换 1~2 张牌，
    // 所以只要手里有 75 分以下的牌、且找得到对手就报。
    if (knowsSkill(active, 'malun_bianmei') && (active.bianmeiChain ?? 0) < 5) {
        const bmReopen = active.bianmeiPhase !== currentPhaseKey(state) || (active.bianmeiChain ?? 0) > 0
        const bmPool = [...allies, ...enemies].filter(({ g, index }) =>
            index !== self && g.alive && g.hand.length === hand.length + 1)
        const bmCheap = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (bmReopen && bmPool.length > 0 && bmCheap && keepValue(bmCheap) <= 75) {
            offer('malun_bianmei', 46, ['value'], () => useSkill('malun_bianmei'),
                skillAction('malun_bianmei'))
        }
    }
    // 捐往（张嶷）：出牌阶段限一次，拼点；输家用拼点牌里的伤害牌打对手或失 1 血，**流程重复至张嶷赢**。
    // 口径（用户定）：主动拼输是收益——每次输都能拿拼点牌对对手补一刀，所以只要手里有伤害牌
    // （交给拼点的是「点数最小的伤害牌」，既保证有刀可打、又尽量拼输），且场上还有能吃刀的敌人就发。
    if (knowsSkill(active, 'zhangni_juanwang') && active.juanwangPhase !== currentPhaseKey(state)
        && active.hp >= 2) {
        const jwDamage = hand
            .filter((c) => isSlashCard(c) || c.name === TrickCardName.DUEL || c.name === TrickCardName.BARBARIANS
                || c.name === TrickCardName.ARROWS || c.name === TrickCardName.FIRE_ATTACK)
            .sort((a, b) => a.value - b.value)[0]
        const jwFoe = enemies.filter(({ g }) => g.alive && g.hand.length > 0).sort((a, b) => a.g.hp - b.g.hp)[0]
        if (jwDamage && jwFoe) {
            offer('zhangni_juanwang', 52, ['burst'], () => useSkill('zhangni_juanwang', [jwFoe.index]),
                undefined, skillAction('zhangni_juanwang', [jwFoe.index]), false)
        }
    }
    // 嚣獚（徐母）：对「手牌数 > 体力值」的角色发动挑衅，若他因此出【杀】，下次【严教】多亮一张。
    // 收益是逼他弃牌/出杀 + 严教多亮一张；代价是可能被打一刀，所以只在敌人差额为正时发，
    // 且自己不能只剩 1 血（挑衅出去那刀躲不掉）。每回合限一次由引擎的 xiaohuangTurn 判定。
    if (knowsSkill(active, 'xumu_xiaohuang') && active.xiaohuangTurn !== (state.turnSerial ?? 0) && active.hp >= 2) {
        const xhFoe = enemies
            .filter(({ g }) => g.alive && g.hand.length > g.hp)
            .sort((a, b) => (b.g.hand.length - b.g.hp) - (a.g.hand.length - a.g.hp) || a.index - b.index)[0]
        if (xhFoe) {
            offer('xumu_xiaohuang', 34 + (xhFoe.g.hand.length - xhFoe.g.hp), ['control'], () =>
                useSkill('xumu_xiaohuang', [xhFoe.index]),
                skillAction('xumu_xiaohuang', [xhFoe.index]))
        }
    }
    // 崇信（羊祜）：双方各重铸一张，收益是「把手里的废牌换掉」。对手也换牌，所以先找队友；
    // 只有队友全灭时才考虑对手，且要求自己手里确实有 60 分以下的牌。
    if (knowsSkill(active, 'yanghu_chongxin') && !onceUsed('yanghu_chongxin')
        && active.chongxinPhaseKey !== currentPhaseKey(state)) {
        const cxJunk = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (cxJunk && keepValue(cxJunk) <= 60) {
            // myGenerals 把自己也算进来，必须排掉——发给「自己」会被引擎判成
            // 「请选择一名有手牌的其他角色」，这条候选整条作废（seed 3404 连拒 1 次就是这么来的）。
            const cxPartners = [...allies, ...enemies].filter(({ g, index }) =>
                index !== self && g.alive && g.hand.length > 0)
            const cxAlly = cxPartners.find((p) => allies.some((a) => a.index === p.index))
            const cxPartner = cxAlly ?? cxPartners[0]
            if (cxPartner) {
                offer('yanghu_chongxin', 40 + (cxAlly ? 6 : 0),
                    ['value'], () => useSkill('yanghu_chongxin', [cxPartner.index], [cxJunk.id]))
            }
        }
    }
    // 奋剑（族陈泰）：每阶段三个比较项（目标攻击范围小于/等于/大于你）各一次，视为不计次数的【杀】。
    // 攻略要点：先出真【杀】再补奋剑虚拟杀；优先打攻击范围较大的目标；手牌紧张尽量连续同一目标省弃牌。
    if (knowsSkill(active, 'chentai_zu_fenjian')) {
        const fjPhase = currentPhaseKey(state)
        const fjUsed = active.fenjianPhaseKey === fjPhase ? (active.fenjianUsed ?? []) : []
        const fjMine = getAttackRange(active, active, state.generals).range
        const fjRealSlashReady = canAttack && hand.some(isSlashCard)
            && enemies.some(({ g }) => g.alive && getAttackRange(active, g, state.generals).inRange)
        if (!fjRealSlashReady) {
            const fjFodder = [...hand].sort((a, b) =>
                (isPeachCard(a) ? 1 : 0) - (isPeachCard(b) ? 1 : 0) || keepValue(a) - keepValue(b))[0]
            const fjPool = enemies
                .filter(({ g }) => g.alive)
                .map(({ g, index }) => {
                    const theirs = getAttackRange(g, g, state.generals).range
                    const kind = theirs < fjMine ? 'lt' : theirs === fjMine ? 'eq' : 'gt'
                    if (fjUsed.includes(kind)) return null
                    const changed = active.fenjianLastTarget !== undefined && active.fenjianLastTarget !== index
                    const fodder = changed ? fjFodder : undefined
                    if (changed && !fodder) return null
                    const lethal = g.hp <= 1 ? 26 : 0
                    const rangePriority = theirs * 3
                    const taunt = tauntScore(tauntVector(state, g)) * 0.5
                    const same = !changed ? 6 : 0
                    const costPenalty = fodder ? keepValue(fodder) * 0.3 : 0
                    return {
                        g, index, kind, changed, fodder,
                        score: BASE_SCORE.slash - 4 + tempo.output + lethal + rangePriority + taunt + same - costPenalty,
                    }
                })
                .filter((c): c is NonNullable<typeof c> => !!c)
                .sort((a, b) => b.score - a.score || a.index - b.index)
            const fjPick = fjPool[0]
            if (fjPick) {
                const fjCostIds = fjPick.fodder ? [fjPick.fodder.id] : []
                offer('skill:chentai_zu_fenjian', fjPick.score, ['burst', 'value'], () =>
                    useSkill('chentai_zu_fenjian', [fjPick.index], fjCostIds),
                    undefined, skillAction('chentai_zu_fenjian', [fjPick.index], fjCostIds), false)
            }
        }
    }
    // 明典（族陈群）：重铸基本牌换基本牌，每轮每个牌名限一次；重铸本回合使用过的牌名还能额外获得一张
    // 手牌未拥有牌名的基本牌。优先重铸本回合用过的牌名；断杀时重铸富余的桃/酒/闪找杀；无收益不硬发。
    if (knowsSkill(active, 'chenqun_zu_mingdian')) {
        const mdRound = currentRound(state)
        const mdUsedNames = active.mingdianRound === mdRound ? (active.mingdianNames ?? []) : []
        const mdUsedThisTurn = active.usedCardNamesThisTurn ?? []
        const mdSeen = new Set<string>()
        const mdCands = hand.filter((c) => {
            if (c.category !== CardCategory.BASIC) return false
            const name = String(c.name)
            if (mdUsedNames.includes(name) || mdSeen.has(name)) return false
            mdSeen.add(name)
            return true
        })
        const mdLackingSlash = !hand.some(isSlashCard)
        const mdBasicCount = hand.filter(c => c.category === CardCategory.BASIC).length
        const mdRated = mdCands.map((c) => {
            const name = String(c.name)
            const copies = hand.filter(x => x.name === c.name).length
            const usedName = mdUsedThisTurn.includes(name)
            let priority = usedName ? 24 : 0
            if (mdLackingSlash && (name === BasicCardName.PEACH || name === BasicCardName.WINE || name === BasicCardName.DODGE)) {
                priority += 10
            }
            if (copies >= 2) priority += 7
            // 保留关键基本牌：唯一的闪/桃/杀不轻易重铸（除非是本回合刚用过的牌名）
            if (copies === 1 && !usedName) {
                if (name === BasicCardName.ATTACK) priority -= 22
                if (name === BasicCardName.DODGE) priority -= 10
                if (name === BasicCardName.PEACH && active.hp <= 2) priority -= 14
            }
            return { card: c, priority }
        }).sort((a, b) => b.priority - a.priority || keepValue(a.card) - keepValue(b.card))
        const mdPick = mdRated[0]
        const mdHasUsedPick = !!mdPick && mdRated.some(r => mdUsedThisTurn.includes(String(r.card.name)))
        const mdWorth = !!mdPick && (mdPick.priority >= 8)
            && (mdHasUsedPick || mdBasicCount >= 3 || (mdLackingSlash && mdBasicCount >= 2))
        if (mdWorth && mdPick) {
            const mdScore = 30 + (mdPick.priority > 0 ? Math.min(12, mdPick.priority * 0.4) : 0)
                + (mdLackingSlash ? 6 : 0)
            offer('chenqun_zu_mingdian', mdScore, ['value'], () =>
                useSkill('chenqun_zu_mingdian', [], [mdPick.card.id]),
                undefined, skillAction('chenqun_zu_mingdian', [], [mdPick.card.id]))
        }
    }
    // 扶摇（族诸葛果）：阳展示至同数、阴弃置至同数，然后视为使用本阶段未用过的单目标普通锦囊并重铸。
    // 阳只在手牌偶数且未展示牌足够时可行；阴按最少弃牌数估算，弃牌过多或没有可印锦囊时不硬发。
    if (knowsSkill(active, 'zhugeguo_zu_fuyao')) {
        const fyNames = fuyaoAvailableNames(state, active)
        if (fyNames.length > 0 && hand.length > 0) {
            const fyYang = active.fuyaoYang !== false
            const fyShown = fuyaoShownCardIds(active)
            const fyShownCount = hand.filter(c => fyShown.has(c.id)).length
            const fyUnshownCount = hand.length - fyShownCount
            let fyFeasible = false
            let fyCost = 0
            if (fyYang) {
                if (hand.length % 2 === 0) {
                    const need = hand.length / 2 - fyShownCount
                    if (need >= 1 && need <= fyUnshownCount) {
                        fyFeasible = true
                        fyCost = 0
                    }
                }
            } else {
                const diff = Math.abs(fyShownCount - fyUnshownCount)
                if (diff > 0) {
                    fyFeasible = true
                    fyCost = diff
                } else if (fyShownCount > 0 && fyUnshownCount > 0) {
                    fyFeasible = true
                    fyCost = 2
                } else {
                    fyFeasible = true
                    fyCost = hand.length
                }
            }
            if (fyFeasible && fyCost <= 2) {
                const fyBest = fyNames.includes(TrickCardName.DRAW_TWO) ? 12
                    : fyNames.includes(TrickCardName.STEAL) ? 10
                        : fyNames.includes(TrickCardName.DISMANTLE) ? 8
                            : fyNames.includes(TrickCardName.BORROW_SWORD) ? 6 : 5
                offer('zhugeguo_zu_fuyao', 34 + fyBest - fyCost * 3, ['value'], () =>
                    useSkill('zhugeguo_zu_fuyao', []))
            }
        }
    }
    // 代价 = 多出来的那几张（引擎按牌价值从低到高挑），所以只在「多出来的张数少」或「差额都是废牌」时发。
    if (knowsSkill(active, 'xuyou_sp_qingxi') && kingdomOf(active) === 'qun') {
        const qxPhase = `${currentPhaseKey(state)}`
        const qxUsed = active.qingxiPhaseKey === qxPhase ? (active.qingxiTargets ?? []) : []
        const qxFoe = enemies
            .filter(({ g, index }) => g.alive && !qxUsed.includes(index) && g.hand.length < hand.length)
            .sort((a, b) => (b.g.hand.length - a.g.hand.length) || a.g.hp - b.g.hp || a.index - b.index)[0]
        if (qxFoe) {
            const qxGap = hand.length - qxFoe.g.hand.length
            const qxCost = [...hand].sort((a, b) => keepValue(a) - keepValue(b))
                .slice(0, qxGap)
                .reduce((sum, c) => sum + keepValue(c), 0)
            // 一张刺杀的真实收益按 55 分算：差额越贵越不值，一次弃 3 张以上基本等于自断手脚
            if (qxGap <= 3 && qxCost <= 150) {
                offer('xuyou_sp_qingxi', 46 + (qxFoe.g.hp <= 2 ? 6 : 0), ['burst'], () =>
                    useSkill('xuyou_sp_qingxi', [qxFoe.index]))
            }
        }
    }
    // 金烬（谋戏志才）：从本回合弃牌堆移出不同花色的牌，视为使用一张普通锦囊，代价是永久失去技能。
    // 牌是捡回来的，真正的成本是「一次性」——只在能换到实打实的伤害/牌差时才发：
    // 本回合弃牌堆得有牌，且有一条现在就有合法目标的强力锦囊（决斗 / 过河拆桥 / 顺手牵羊 / 无中生有）。
    // 群体锦囊（南蛮 / 万箭）不进这张表：它们同样会打到己方。
    if (knowsSkill(active, 'xizhicai_mou_jinjin')) {
        const jjPool = cardsDiscardedThisTurn(state)
        const jjTrick = [TrickCardName.DUEL, TrickCardName.DISMANTLE, TrickCardName.STEAL, TrickCardName.DRAW_TWO]
            .find((name) => virtualTrickUsable(state, active, name, false))
        if (jjPool.length > 0 && jjTrick) {
            offer('xizhicai_mou_jinjin', 44, ['value'], () => useSkill('xizhicai_mou_jinjin', []))
        }
    }
    // 奋迅（丁奉 / 界丁奉）：本回合与一名其他角色的距离视为 1，用一张【杀】够得着本来够不到的人。
    // 非界版若这一回合没对他造成伤害，回合结束要弃一张牌——所以只在「手里有【杀】、他又在射程外」时发。
    for (const fxId of ['dingfeng_fenxun', 'dingfeng_jie_fenxun'] as const) {
        if (!knowsSkill(active, fxId) || onceUsed(fxId) || !hand.some(isSlashCard)) continue
        const fxTarget = enemies
            .filter(({ g }) => g.alive && !getAttackRange(active, g, state.generals).inRange)
            .sort((a, b) => a.g.hp - b.g.hp || a.index - b.index)[0]
        if (fxTarget) {
            offer(fxId, 40, ['control'], () => useSkill(fxId, [fxTarget.index]))
        }
        break
    }
    // 任能（孙权系列主公技）：吴势力其他角色在出牌阶段将一张装备交给主公。
    // 只报最低价值的装备，避免拆掉关键装备；没有主公或没有装备则不报。
    if (kingdomOf(active) === 'wu') {
        const rnLord = findRennengLord(state, state.generals.indexOf(active))
        const rnLordIdx = rnLord ? state.generals.indexOf(rnLord) : -1
        const rnRank = rnLordIdx >= 0 ? rennengSlotRanking(state, state.generals.indexOf(active), rnLordIdx) : []
        const rnBest = rnRank[0]
        if (rnLord && rnBest) {
            const rnScore = 24 + Math.max(0, Math.min(30, Math.round(rnBest.score - 18)))
            offer('sunquan_renneng', rnScore, ['value'], () =>
                useSkill('sunquan_renneng', [], [], { equipSlot: rnBest.slot }),
                undefined, skillAction('sunquan_renneng', [], []), false)
        }
    }
    // 制衡（SP孙权）：本回合弃牌堆张数比手牌还多时，发动就是纯白摸（摸至弃牌堆张数）。
    // 反过来「弃到弃牌堆张数」是纯丢牌，不报——只有外层报价知道该不该亏牌，内层只认「摸」。
    // 「摸向」每阶段各限一次（`spZhihengUp`），发过之后弃牌堆张数没变也照样会报价 → 引擎拒绝。
    if (knowsSkill(active, 'sunquan_sp_zhiheng')
        && (active as { spZhihengUp?: boolean }).spZhihengUp !== true) {
        const spPile = getCentralCards(state).length
        const spGap = spPile - active.hand.length
        if (spGap > 0) {
            offer('sunquan_sp_zhiheng', 58 + Math.min(24, spGap * 4), ['value'], () =>
                useSkill('sunquan_sp_zhiheng'), skillAction('sunquan_sp_zhiheng'))
        }
    }
    // 奇袭（界甘宁）：拆一张牌本身不花牌，有黑手牌时再弃一张复原、本阶段还能再拆一次。
    // 之前这张表里给了 14 分却没有候选生成器 → 2 局探针零次发动（P1 高置信清单头一条）。
    if (knowsSkill(active, 'ganning_jie_qixi') && active.ganningJieQixiPhase !== currentPhaseKey(state)) {
        const qxBlack = [...hand]
            .filter((c) => (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB) && keepValue(c) <= 70)
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const qxTrouble = allies.filter(({ index }) => index !== self)
            .find(({ g }) => g.judgeZone.some((c) => c.name === TrickCardName.OVERINDULGENCE
                || c.name === TrickCardName.SUPPLY_SHORTAGE))
        if (qxTrouble) {
            offer('ganning_jie_qixi_ally', 76 + (isLordRole(qxTrouble.g.seatRole) ? 8 : 0), ['control'], () =>
                useSkill('ganning_jie_qixi', [qxTrouble.index]))
        } else {
            const qxFoe = enemies
                .filter(({ g }) => hasCard(g))
                .sort((a, b) => dismantleTargetScore(state, self, b.index) - dismantleTargetScore(state, self, a.index)
                    || (cardRiches(b.g) - cardRiches(a.g)) || a.index - b.index)[0]
            if (qxFoe) {
                const qxEquipGain = (qxFoe.g.equip.armor ? 8 : 0) + (qxFoe.g.equip.weapon ? 5 : 0)
                    + (qxFoe.g.equip.plus_horse ? 5 : 0) + (qxFoe.g.equip.minus_horse ? 2 : 0)
                // 有黑牌可复原时，本阶段能连拆两次，价值翻倍
                offer('ganning_jie_qixi', 52 + qxEquipGain + (qxBlack ? 12 : 0), ['control'], () =>
                    useSkill('ganning_jie_qixi', [qxFoe.index]))
            }
        }
    }
    // 攻心（界吕蒙·觉醒后）：观看敌方手牌并弃置其中一张♥
    if ((knowsSkill(active, 'lvmeng_jie_gongxin')
        || (active.acquiredSkills ?? []).includes('lvmeng_jie_gongxin'))
        && !onceUsed('lvmeng_jie_gongxin') && enemies.length > 0) {
        // 观牌弃♥：手牌多的敌人弃到一张♥的概率更高，优先挑牌富度高的
        const gxFoe = enemies.filter(({ g }) => g.hand.length > 0)
            .sort((a, b) => cardRichness(b.g) - cardRichness(a.g) || a.index - b.index)[0]
        if (gxFoe) {
            offer('lvmeng_jie_gongxin', 54, ['control'], () =>
                useSkill('lvmeng_jie_gongxin', [gxFoe.index]),
                skillAction('lvmeng_jie_gongxin', [gxFoe.index]))
        }
    }
    // 流矢（曹性）：拿一张♥牌换一张无距离限制的杀，顺带压目标手牌上限。
    // 下家是敌人时避开桃/闪/无懈/无中，下家是队友可放心送好牌；至少留一张防御牌保命；
    // 目标优先叠同一名手牌将超上限的敌人（弃牌阶段弃多张，斩腕摸更多）。
    if (knowsSkill(active, 'caoxing_liushi') && canAttack && enemies.length > 0) {
        const lsPlan = planCaoxingLiushi(state, active, hand, enemies)
        if (lsPlan) {
            offer('caoxing_liushi', 57, ['burst'], () =>
                useSkill('caoxing_liushi', [lsPlan.targetIndex], [lsPlan.cardId]))
        }
    }
    // 品第：对敌人弃牌，或给缺牌的队友补牌（同一类别/同一目标每回合只能用一次）
    if (knowsSkill(active, 'chenqun_pindi') && hand.length >= 2) {
        const pdUsedCats = active.pindiCategories ?? []
        const pdUsedTargets = active.pindiTargets ?? []
        const pdCard = [...hand].filter((c) => !pdUsedCats.includes(c.category))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        const pdCount = (active.pindiCount ?? 0) + 1
        const pdFoe = enemies.filter(({ g, index }) => !pdUsedTargets.includes(index)
            && g.hand.length >= pdCount).sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
        const pdAlly = allies.filter(({ g, index }) => index !== self && !pdUsedTargets.includes(index)
            && g.hand.length < pdCount && g.hp < g.maxHp)
            .sort((a, b) => a.g.hand.length - b.g.hand.length || a.index - b.index)[0]
        if (pdCard && pdFoe) {
            offer('chenqun_pindi_foe', 44, ['control'], () =>
                useSkill('chenqun_pindi', [pdFoe.index], [pdCard.id]),
                skillAction('chenqun_pindi', [pdFoe.index], [pdCard.id]))
        } else if (pdCard && pdAlly) {
            offer('chenqun_pindi_ally', 38, ['burst'], () =>
                useSkill('chenqun_pindi', [pdAlly.index], [pdCard.id]),
                skillAction('chenqun_pindi', [pdAlly.index], [pdCard.id]))
        }
    }
    // 镇舷（志孙权）：重铸低价值牌；剩余次数不用会在阶段结束时掉“志”，所以尽量用满；
    // 与本回合上次重铸点数相邻时优先（能拿一个“志”），否则会掉一个
    if (knowsSkill(active, 'sunquan_zhi_zhenxian')) {
        const cfPhase = currentPhaseKey(state)
        const cfUsedValues = active.chengfanRecastPhase === cfPhase
            ? (active.chengfanRecastValues ?? []) : []
        const cfUsedCount = active.chengfanRecastPhase === cfPhase
            ? (active.chengfanRecastCount ?? 0) : 0
        const cfLimit = active.chengfanRecastPhase === cfPhase
            ? (active.chengfanStartZhi ?? 0) : (active.zhiMarks ?? 0)
        if (cfLimit > 0 && cfUsedCount < cfLimit) {
            const cfPrev = active.chengfanLastRecastTurn === state.turnSerial
                ? active.chengfanLastRecastValue : undefined
            const cfAdjacent = (v: number) => (cfPrev !== undefined && Math.abs(cfPrev - v) === 1 ? 1 : 0)
            const cfCard = [...hand]
                .filter((c) => !cfUsedValues.includes(c.value))
                .sort((a, b) => cfAdjacent(b.value) - cfAdjacent(a.value) || keepValue(a) - keepValue(b))[0]
            if (cfCard) {
                offer('sunquan_zhi_zhenxian', 30, ['burst'], () =>
                    useSkill('sunquan_zhi_zhenxian', [], [cfCard.id]),
                    skillAction('sunquan_zhi_zhenxian', [], [cfCard.id]))
            }
        }
    }
    // 天启（志张角）：优先封置敌人手里“本回合被使用过牌名”的牌等同拆牌；
    // 队友/自己若因此触发摸至体力上限（全手牌或众信记录牌名）也可作为目标
    if (knowsSkill(active, 'zhangjiao_zhi_tianqi') && !onceUsed('zhangjiao_zhi_tianqi')) {
        const usedNames = new Set(state.usedCardNamesThisTurn ?? [])
        const tqRecorded = new Set(active.zhongxinNames ?? [])
        const tqScore = (g: GeneralInstance) => {
            const placed = g.hand.filter((c) => usedNames.has(c.name))
            if (placed.length === 0) return -1
            const allHand = placed.length === g.hand.length
            const drawGain = (allHand || placed.some((c) => tqRecorded.has(c.name))) && g.hp < g.maxHp
                ? g.maxHp - g.hand.length : 0
            if (enemies.some((e) => e.g === g)) return placed.length * 10 + (allHand ? 4 : 0)
            return drawGain * 10 - Math.min(6, placed.length)
        }
        const tqPool = [
            ...enemies.map(({ g, index }) => ({ g, index })),
            ...allies.filter(({ g }) => g.alive).map(({ g, index }) => ({ g, index })),
            { g: active, index: state.generals.indexOf(active) },
        ].filter(({ g }) => g.alive && tqScore(g) > 0)
        const tqTarget = tqPool.sort((a, b) => tqScore(b.g) - tqScore(a.g) || a.index - b.index)[0]
        if (tqTarget) {
            offer('zhangjiao_zhi_tianqi', 30, ['control'], () => useSkill('zhangjiao_zhi_tianqi', [tqTarget.index]))
        }
    }
    // 再砺（谋孟获）：本回合弃牌堆里的【杀】数正好等于已损体力，才能把这些【杀】收回来并重开【击虚】。
    // 收回来是纯赚（还能重置击虚），所以条件一满足就报。
    if (knowsSkill(active, 'menghuo_mou_zaili') && active.zailiTurn !== state.turnSerial) {
        const zlLost = Math.max(0, active.maxHp - active.hp)
        const zlSlash = cardsDiscardedThisTurn(state).filter(isSlashCard)
        if (zlLost > 0 && zlSlash.length === zlLost) {
            offer('menghuo_mou_zaili', 44, ['value'], () => useSkill('menghuo_mou_zaili', [self]))
        }
    }
    // 连诛（董白）：每阶段一次，交一张黑牌给敌人 → 他要么让我们摸两张、要么自己弃两张，
    // 两条路我们都不亏；手里有黑牌、且还有没被点过名的目标就报。
    if (knowsSkill(active, 'dongbai_lianzhu')
        && active.lianzhuPhaseKey !== currentPhaseKey(state)) {
        const lzBlackCards = [...hand]
            .filter((c) => (c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB) && keepValue(c) <= 70)
            .sort((a, b) => keepValue(a) - keepValue(b))
        const lzBlack = lzBlackCards[0]
        const lzBeen = active.lianzhuTargets ?? []
        const lzCandidates = [{ index: self, g: active }, ...allies, ...enemies]
            .filter(({ g, index }) => index !== self && g.alive && !lzBeen.includes(index))
        const lzTarget = [...lzCandidates]
            .sort((a, b) => (enemies.some((e) => e.index === b.index) ? 1 : 0)
                - (enemies.some((e) => e.index === a.index) ? 1 : 0) || b.g.hand.length - a.g.hand.length)[0]
        if (lzBlack && lzTarget) {
            // 连诛每次交给一张黑牌：目标手牌 <4 时通常宁可让董白摸两张，且未横置目标还能继续换人重复。
            // 手里黑牌/未点名目标越多，可重复次数越多（每次至少净赚 1 张），不能固定 46 分压不过普通出杀。
            const lzBudget = Math.min(lzBlackCards.length, lzCandidates.length)
            const lzScore = Math.min(118, 56 + 16 * lzBudget)
            offer('dongbai_lianzhu', lzScore, ['value', 'control'], () =>
                useSkill('dongbai_lianzhu', [lzTarget.index], [lzBlack.id]),
                skillAction('dongbai_lianzhu', [lzTarget.index], [lzBlack.id]))
        }
    }
    // 叛探（高定）：一张牌当【知己知彼】——看敌人手牌、牌名对上还能转【决斗】、满足两条就换势力。
    // 每阶段一次，手里有牌就值得（拿废牌换情报）。
    if (knowsSkill(active, 'gaoding_pantan') && active.pantanPhaseKey !== currentPhaseKey(state)
        && hand.length > 0 && enemies.length > 0) {
        const ptCard = [...hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
        const ptFoe = enemies.filter(({ g }) => g.alive)
            .sort((a, b) => b.g.hand.length - a.g.hand.length || a.index - b.index)[0]
        if (ptCard && ptFoe) {
            offer('gaoding_pantan', 34 + (keepValue(ptCard) <= 45 ? 8 : 0), ['control'], () =>
                useSkill('gaoding_pantan', [ptFoe.index], [ptCard.id]),
                skillAction('gaoding_pantan', [ptFoe.index], [ptCard.id]))
        }
    }
    // 筑围（闪陆抗）：移一张装备后可令「攻击范围内角色数为 0」的角色失去 2 点体力。
    // 能不能发完全交给引擎那份判定：AI 原来只判「场上有装备」，漏了「本阶段已发动过」，
    // 同一出牌阶段会反复报价、反复被拒（seed 2044）。
    if (knowsSkill(active, 'lukang_shan_zhuwei') && !zhuweiBlockedReason(state, active)) {
        const zwFoe = enemies.filter(({ g }) => g.alive).sort((a, b) => a.g.hp - b.g.hp || a.index - b.index)[0]
        if (zwFoe) {
            offer('lukang_shan_zhuwei', 38 + (zwFoe.g.hp <= 2 ? 14 : 0), ['burst'],
                () => useSkill('lukang_shan_zhuwei'), skillAction('lukang_shan_zhuwei'))
        }
    }
    // 匡谏（闪陆抗）：手牌里的装备牌当【杀】打出去（无距离无次数），敌人残血时优先
    if (knowsSkill(active, 'lukang_shan_kuangjian')) {
        const kjEquip = hand.find((c) => c.equipSlot)
        const kjFoe = enemies.filter(({ g }) => g.alive).sort((a, b) => a.g.hp - b.g.hp || a.index - b.index)[0]
        if (kjEquip && kjFoe) {
            offer('lukang_shan_kuangjian', 40 + (kjFoe.g.hp <= 2 ? 12 : 0), ['burst'],
                () => useSkill('lukang_shan_kuangjian'), skillAction('lukang_shan_kuangjian'))
        }
    }
    // 摧锋（闪黄忠）：一局一次的免费伤害牌，无距离无次数——有残血敌人就当斩杀用
    if (knowsSkill(active, 'huangzhong_shan_cuifeng')
        && !active.usedLimitedSkills.includes('huangzhong_shan_cuifeng')) {
        const cfFoe = enemies.filter(({ g }) => g.alive).sort((a, b) => a.g.hp - b.g.hp || a.index - b.index)[0]
        if (cfFoe) {
            offer('huangzhong_shan_cuifeng', 58 + (cfFoe.g.hp <= 2 ? 12 : 0), ['burst'],
                () => useSkill('huangzhong_shan_cuifeng'), skillAction('huangzhong_shan_cuifeng'))
        }
    }
    // 登难（闪黄忠）：白嫖一张非伤害锦囊，无中生有优先（纯赚两张）
    if (knowsSkill(active, 'huangzhong_shan_dennan')
        && !active.usedLimitedSkills.includes('huangzhong_shan_dennan')) {
        offer('huangzhong_shan_dennan', 46, ['value'],
            () => useSkill('huangzhong_shan_dennan'), skillAction('huangzhong_shan_dennan'))
    }
    // 以下五个限定技原先没有报价入口：AI 拿到武将也永不发动（F-386）。
    // 揭江（SP吕蒙）：减 1 点体力上限把「克己」「博图」的计数从 1 拉到 2——纯自我强化，上限还有余量就发
    if (knowsSkill(active, 'lvmeng_sp_jiejiang')
        && !active.usedLimitedSkills.includes('lvmeng_sp_jiejiang')
        && active.maxHp > 1) {
        offer('skill:jiejiang', 40, ['value'],
            () => useSkill('lvmeng_sp_jiejiang'), skillAction('lvmeng_sp_jiejiang'))
    }
    // 按祚（费诗）：给一名角色 +1 体力上限，只给自家人，选已损失体力最多的那个
    if (knowsSkill(active, 'feishi_anzuo')
        && !active.usedLimitedSkills.includes('feishi_anzuo')) {
        const azPick = [self, ...otherAllies]
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
            .sort((a, b) => (a.g.maxHp - a.g.hp) - (b.g.maxHp - b.g.hp) || a.i - b.i)[0]
        if (azPick) {
            offer('skill:anzuo', 36, ['value'],
                () => useSkill('feishi_anzuo', [azPick.i]), skillAction('feishi_anzuo', [azPick.i]))
        }
    }
    // 正朔（韩杰）：全场弃光手牌各摸四张——自己手牌少才净赚，且敌方手牌总量要压得住
    if (knowsSkill(active, 'huanjie_shi_zhengshuo')
        && !active.usedLimitedSkills.includes('huanjie_shi_zhengshuo')) {
        const zsFoeHand = enemies.reduce((n, { g }) => n + g.hand.length, 0)
        if (hand.length <= 3 && zsFoeHand >= 6) {
            offer('skill:zhengshuo', 38, ['control'],
                () => useSkill('huanjie_shi_zhengshuo'), skillAction('huanjie_shi_zhengshuo'))
        }
    }
    // 雄乱（张绣）：废掉判定区与装备区换本回合对一名残血敌人的无限距离次数 + 封手牌。
    // 装备多的时候废掉太亏，只在装备不超过 1 张、手里还有两张牌时当斩杀用。
    if (knowsSkill(active, 'zhangxiu_xiongluan')
        && !active.usedLimitedSkills.includes('zhangxiu_xiongluan')) {
        const xlEquip = Object.values(active.equip ?? {}).filter(Boolean).length
        const xlFoe = enemies
            .filter(({ g }) => g.alive && g.hp <= 2)
            .sort((a, b) => a.g.hp - b.g.hp || a.index - b.index)[0]
        if (xlEquip <= 1 && xlFoe && hand.length >= 2) {
            offer('skill:xiongluan', 62, ['burst'],
                () => useSkill('zhangxiu_xiongluan', [xlFoe.index]), skillAction('zhangxiu_xiongluan', [xlFoe.index]))
        }
    }
    // 决仇（星马岱）：限定技，距离 1 以内所有角色体力上限压到当前体力。
    // 攻略：残局压敌方残血上限、或一次改多名角色上限借【陇骁】摸牌；开局满血/无收益不交。
    // 自己已损失体力时（同样会被压上限）要求敌方净损失更大才交，避免白掉自己上限。
    if (knowsSkill(active, 'madai_xing_juechou')
        && !active.usedLimitedSkills.includes('madai_xing_juechou')) {
        const jcTargets = enemies
            .filter(({ g }) => g.alive && g.hp < g.maxHp && distanceTo(state, active, g) <= 1)
        const jcSelfLoss = Math.max(0, active.maxHp - active.hp)
        const jcTotalLoss = jcTargets.reduce((sum, { g }) => sum + (g.maxHp - g.hp), 0)
        const jcWorth = jcTargets.length > 0 && jcTotalLoss > jcSelfLoss
            && (jcTotalLoss >= 2 || jcTargets.some(({ g }) => g.hp <= 1))
        if (jcWorth) {
            const jcFoe = jcTargets
                .slice()
                .sort((a, b) => (b.g.maxHp - b.g.hp) - (a.g.maxHp - a.g.hp) || a.index - b.index)[0]
            offer('skill:juechou', jcFoe && jcFoe.g.hp <= 2 ? 54 : 44, ['control', 'value'],
                () => useSkill('madai_xing_juechou'), skillAction('madai_xing_juechou'))
        }
    }
    // 铭戒（族王允）：给一名敌人挂「额外目标」标记，之后单目标牌可以多打一个。
    // 选项走 pickSkillOption 兜底选第一项（extra），与文本里更有价值的那一项一致。
    if (knowsSkill(active, 'wangyun_zu_mingjie')
        && !active.usedLimitedSkills.includes('wangyun_zu_mingjie')) {
        const mjFoe = enemies
            .filter(({ g }) => g.alive)
            .sort((a, b) => a.g.hp - b.g.hp || a.index - b.index)[0]
        if (mjFoe && hand.length > 0) {
            offer('skill:mingjie', 40, ['control'],
                () => useSkill('wangyun_zu_mingjie', [mjFoe.index]), skillAction('wangyun_zu_mingjie', [mjFoe.index]))
        }
    }
    // 尽瘁（蒋琬）：与一名其他角色交换座次，代价是失去 (当前体力 - 生息次数) 点体力。
    // 这个技能的价值在各个模式里都是「抢动」——换到更靠前的位置先手行动，
    // 所以只在代价为 0（生息次数已经攒够）且换完还剩 2 点体力时交，不会把自己换死。
    if (knowsSkill(active, 'jiangwan_jing_jincui')
        && !active.usedLimitedSkills.includes('jiangwan_jing_jincui')) {
        const jcCost = Math.max(0, active.hp - (active.jiangwan_jing_shengxi_count ?? 0))
        const jcLen = state.generals.length
        const jcSeats = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => g.alive && i !== self)
            .sort((a, b) => ((a.i - self + jcLen) % jcLen) - ((b.i - self + jcLen) % jcLen))
        const jcNext = jcSeats[0]
        const jcNextIsFoe = !!jcNext && enemies.some((e: any) => e.index === jcNext.i)
        // 攻略：换位用于把下家敌人压后 / 给下下家队友抢动；若下家是队友，换位反而会把队友推到后面，不换。
        if (jcNext && jcNextIsFoe && jcCost === 0 && active.hp - jcCost >= 2) {
            offer('skill:jincui', 34, ['control'],
                () => useSkill('jiangwan_jing_jincui', [jcNext.i]), skillAction('jiangwan_jing_jincui', [jcNext.i]))
        }
    }
    // 力激（留赞）：本阶段可发 X 次（本回合进弃牌堆的牌数 / 6），弃一张打一点。
    // 弃牌堆还没攒够就报 0 次，这里按引擎同一口径算上限。
    if (knowsSkill(active, 'liuzan_liji') && hand.length > 0) {
        const ljPhase = currentPhaseKey(state)
        const ljUsed = active.lijiPhaseKey === ljPhase ? (active.lijiCount ?? 0) : 0
        const ljLimit = Math.floor(cardsDiscardedThisTurn(state).length / 6)
        const ljFoe = enemies.filter(({ g }) => g.alive).sort((a, b) => a.g.hp - b.g.hp || a.index - b.index)[0]
        if (ljUsed < ljLimit && ljFoe) {
            offer('liuzan_liji', 52 + (ljFoe.g.hp <= 2 ? 8 : 0), ['burst'], () =>
                useSkill('liuzan_liji', [ljFoe.index]), skillAction('liuzan_liji', [ljFoe.index]))
        }
    }
    // 授符（张宝）：出牌阶段限一次，摸一张并把一张手牌明置为敌方“箓”封锁其同类别牌
    if (knowsSkill(active, 'zhangbao_shoufu')
        && active.zhangbaoShoufuPhaseKey !== currentPhaseKey(state)
        && state.generals.some((g, i) => g.alive && i !== state.activeGeneralIndex && !g.zhangbaoLuCard)) {
        offer('zhangbao_shoufu', 38, ['control'],
            () => useSkill('zhangbao_shoufu', []), skillAction('zhangbao_shoufu', []))
    }
    // 缮垣（张特）：基本牌最多且有两张未用花色手牌、距离 1 内有可拿牌的敌人时，两张手牌当【顺手牵羊】
    if (knowsSkill(active, 'zhangte_shanyuan') && active.hand.length >= 2) {
        const zsBasic = active.hand.filter(c => c.category === CardCategory.BASIC).length
        const zsTrick = active.hand.filter(c => c.category === CardCategory.TRICK).length
        const zsEquip = active.hand.filter(c => c.category === CardCategory.EQUIPMENT).length
        if (zsBasic > 0 && zsBasic >= zsTrick && zsBasic >= zsEquip) {
            const zsUsed = active.zhangteShanyuanSuitTurn === (state.turnSerial ?? 0)
                ? new Set(active.zhangteShanyuanUsedSuits ?? [])
                : new Set<string>()
            const zsCandidates = active.hand.filter(c => !zsUsed.has(String(c.suit)))
            const zsHasTarget = state.generals.some((g, i) => g.alive && i !== state.activeGeneralIndex
                && g.faction !== active.faction
                && g.hand.length + Object.values(g.equip ?? {}).filter(Boolean).length > 0
                && getSeatDistance(active, g, state.generals) <= 1)
            if (zsCandidates.length >= 2 && zsHasTarget) {
                offer('zhangte_shanyuan', 40, ['control'],
                    () => useSkill('zhangte_shanyuan', []), skillAction('zhangte_shanyuan', []))
            }
        }
    }
    // 量资（张特）：出牌阶段限一次，弃一张手牌随机获得其他类别各一张；弃最低价值牌换牌差
    if (knowsSkill(active, 'zhangte_liangzi')
        && active.zhangteLiangziPhaseKey !== currentPhaseKey(state)
        && hand.length > 0) {
        offer('zhangte_liangzi', 34, ['value'],
            () => useSkill('zhangte_liangzi', []), skillAction('zhangte_liangzi', []))
    }
    // 竭御（霍峻）：预算≥1 时，把价值最低的手牌当【杀】（有敌人可打且本回合出杀次数未满）或【无中生有】使用
    if (knowsSkill(active, 'huojun_jieyu') && hand.length > 0 && huojunSkillBudget(state, active) + 1e-9 >= 1) {
        const jyCost = [...hand].sort((a, b) => keepValue(a, active) - keepValue(b, active))[0]
        if (jyCost) {
            if (canAttack) {
                const jyFoe = enemies.filter(({ g }) => g.alive)
                    .sort((a, b) => a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.index - b.index)[0]
                if (jyFoe) {
                    offer('skill:huojun_jieyu:slash', 46 + (jyFoe.g.hp <= 1 ? 8 : 0), ['burst'],
                        () => useSkill('huojun_jieyu', [jyFoe.index], [jyCost.id]),
                        skillAction('huojun_jieyu', [jyFoe.index], [jyCost.id]))
                }
            }
            offer('skill:huojun_jieyu:draw', 36, ['value'],
                () => useSkill('huojun_jieyu', [], [jyCost.id]),
                skillAction('huojun_jieyu', [], [jyCost.id]))
        }
    }
    // 巧思（马钧）：受伤且手牌中有【桃】所在另一侧的牌时，可将其中一张当【桃】使用回复 1 点体力
    if (knowsSkill(active, 'majun_qiaosi') && active.hp < active.maxHp) {
        const qsSides = qiaosiSides(active)
        const qsPeachSide = qiaosiSideOf(qsSides, BasicCardName.PEACH)
        if (qsPeachSide) {
            const qsSrc = hand
                .filter((c) => {
                    const side = qiaosiSideOf(qsSides, String(c.name))
                    return !!side && side !== qsPeachSide
                })
                .sort((a, b) => keepValue(a, active) - keepValue(b, active))[0]
            if (qsSrc) {
                const qsExtra = { majunTo: BasicCardName.PEACH }
                offer('majun_qiaosi', 42, ['defense', 'value'],
                    () => useSkill('majun_qiaosi', [state.activeGeneralIndex], [qsSrc.id], qsExtra),
                    skillAction('majun_qiaosi', [state.activeGeneralIndex], [qsSrc.id], qsExtra))
            }
        }
    }
    // 至柔（徐夫人）：把一张【闪】按文本转成任意基本牌/普通锦囊；按局面报价并选择失效对象
    if (knowsSkill(active, XUFUREN_ZHIRU) && xufurenSkillUsable(active, XUFUREN_ZHIRU)) {
        const zrDodge = hand.find((c) => c.name === BasicCardName.DODGE)
        if (zrDodge) {
            const zrQuotaOk = (state.attackUsedThisTurn ?? 0) < slashQuota(state, active)
            const zrFoePool = inRangeFoes.length > 0 ? inRangeFoes : enemies.filter(({ g }) => g.alive)
            const zrFoe = zrFoePool[0]
            const zrEnemies = enemies.filter(({ g }) => g.alive)
            const zrHasPeach = hand.some((c) => c.name === BasicCardName.PEACH)
            const zrTop = getCentralCards(state).slice(-1)[0] ?? getDiscardPileCards(state).slice(-1)[0]
            const zrTopUseful = !!zrTop && (isSlashLikeCard(zrTop) || [
                BasicCardName.PEACH, BasicCardName.DODGE, BasicCardName.WINE,
                TrickCardName.DRAW_TWO, TrickCardName.DUEL, TrickCardName.DISMANTLE, TrickCardName.STEAL,
            ].includes(String(zrTop.name) as any))
            const zrMoreDodge = hand.some((c) => c.id !== zrDodge.id && c.name === BasicCardName.DODGE)
            // 失效对象按局面：牌堆顶有用且有动刚/后续还有【闪】时不封至柔 → 封动刚；否则封至柔保留动刚
            const zrDisable = zrTopUseful && !zrMoreDodge ? XUFUREN_ZHIRU : XUFUREN_DONGGANG
            // 口径：「之前」常规限制动刚；手里还有多张【闪】需连续爆发时用「之后」，保留前 X 张的技能可用
            const zrMode: 'before' | 'after' = zrMoreDodge ? 'after' : 'before'
            const zrOffer = (suffix: string, asName: string, targets: number[], score: number, tags: string[]) => {
                const extra = { xufurenAs: asName, xufurenDisableSkill: zrDisable, xufurenDisableMode: zrMode }
                offer(`skill:${XUFUREN_ZHIRU}:${suffix}`, score, tags as any,
                    () => useSkill(XUFUREN_ZHIRU, targets, [zrDodge.id], extra),
                    skillAction(XUFUREN_ZHIRU, targets, [zrDodge.id], extra))
            }
            if (zrFoe && zrQuotaOk) zrOffer('slash', BasicCardName.ATTACK, [zrFoe.index], 46, ['burst'])
            if (active.hp < active.maxHp && !zrHasPeach) {
                zrOffer('peach', BasicCardName.PEACH, [state.activeGeneralIndex], 42, ['defense', 'value'])
            }
            zrOffer('draw', TrickCardName.DRAW_TWO, [state.activeGeneralIndex], 36, ['value'])
            // 酒：手里另有多张【杀】且敌人残血、有可达目标时，闪转酒为下一张杀增伤
            const zrHasSlash = hand.some((c) => isSlashCard(c) && c.id !== zrDodge.id)
            if (zrHasSlash && inRangeFoes.some(({ g }) => g.hp <= 2)) {
                zrOffer('wine', BasicCardName.WINE, [state.activeGeneralIndex], 45, ['burst'])
            }
            // 决斗：敌方手牌少或残血时收益高
            const zrDuelFoe = [...zrEnemies]
                .filter(({ g }) => g.hand.length <= 1 || g.hp <= 2)
                .sort((a, b) => a.g.hp - b.g.hp)[0]
            if (zrDuelFoe) zrOffer('duel', TrickCardName.DUEL, [zrDuelFoe.index], 40, ['burst', 'control'])
            // 过河拆桥：拆敌方手牌/装备最多的目标
            const zrCardCount = (g: any) => g.hand.length + Object.values(g.equip ?? {}).filter(Boolean).length
            const zrDismantleFoe = [...zrEnemies].filter(({ g }) => zrCardCount(g) > 0)
                .sort((a, b) => zrCardCount(b.g) - zrCardCount(a.g))[0]
            if (zrDismantleFoe) {
                zrOffer('dismantle', TrickCardName.DISMANTLE, [zrDismantleFoe.index], 38, ['control'])
            }
            // 顺手牵羊：距离 1 且有牌可拿的敌人
            const zrStealFoe = [...zrEnemies]
                .filter(({ g }) => distanceTo(state, active, g) <= 1 && zrCardCount(g) > 0)
                .sort((a, b) => zrCardCount(b.g) - zrCardCount(a.g))[0]
            if (zrStealFoe) zrOffer('steal', TrickCardName.STEAL, [zrStealFoe.index], 39, ['control'])
            // 借刀杀人：敌方带武器且另有其他敌人可作被杀目标
            const zrBorrowOwner = zrEnemies.find(({ g }) => !!g.equip?.weapon && zrEnemies.length >= 2)
            if (zrBorrowOwner) {
                const zrBorrowVictim = zrEnemies.filter(({ g }) => g !== zrBorrowOwner.g)
                    .sort((a, b) => a.g.hp - b.g.hp)[0]
                if (zrBorrowVictim) {
                    zrOffer('borrow', TrickCardName.BORROW_SWORD,
                        [zrBorrowOwner.index, zrBorrowVictim.index], 41, ['burst', 'control'])
                }
            }
        }
    }
    // 益烈（傅肜）：所有手牌当无视距离的多目标【杀】；有可击杀敌人时优先，手牌多时作额外群杀
    if (knowsSkill(active, 'furong_yilie') && hand.length > 0 && canAttack) {
        const fyFoes = enemies.filter(({ g }) => g.alive)
        if (fyFoes.length > 0) {
            const fyKill = fyFoes.some(({ g }) => g.hp <= 1)
            const fyScore = fyKill ? 54 : hand.length >= 3 ? 38 : hand.length === 2 ? 28 : 16
            offer('furong_yilie', fyScore, ['burst'],
                () => useSkill('furong_yilie', [], hand.map((c) => c.id)),
                skillAction('furong_yilie', [], hand.map((c) => c.id)))
        }
    }
    // 铸兵（祖逖）：弃牌堆有【杀】时发动，把杀洗回牌堆后摸到非杀牌为止；至少摸 1 张，弃牌堆杀越多收益越高。
    if (knowsSkill(active, 'zuti_zhubing')
        && active.zutiZhubingPhaseKey !== currentPhaseKey(state)) {
        const zbSlashes = getDiscardPileCards(state).filter((c) => isSlashLikeCard(c))
        if (zbSlashes.length > 0) {
            const zbScore = 30 + Math.min(12, zbSlashes.length * 3) + (state.deck.length <= 2 ? 8 : 0)
            offer('zuti_zhubing', zbScore, ['value'],
                () => useSkill('zuti_zhubing', []), skillAction('zuti_zhubing', []))
        }
    }
    // 尾段（排序 / 执行 / 记账）在 local-ai-play-tail.ts：这里只把局面快照交过去
    return undefined
}





