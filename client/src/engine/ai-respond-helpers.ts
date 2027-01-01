/**
 * 响应期候选构造：选【闪】/【杀】/求桃/无懈与拿牌判定的候选排序。
 *
 * 依赖方向单向：本模块不 import local-ai。需要读引擎判定的九个函数
 * （isSlash / isDodge / isPeach / isRedCard / isEnemy / aliveEnemies /
 * equippedCards / isDelayedTrickInJudgeZone / lowestValueCardsWithEquip）
 * 由 initAiRespondHelpers 注入，模块顶层不做任何求值。
 */
import {
    BasicCardName,
    Card,
    CardCategory,
    CardSuit,
    EquipmentCardName,
    EquipSlot,
    Faction,
    GameState,
    GeneralDefinition,
    SeatRole,
    TrickCardName,
    TrickType,
} from 'sgsoffline-shared'
import { currentRound, kingdomOf, xianzhenIgnoresArmor } from './game-actions/base'
import { chizhangBlocksCard, handCardGateReason, xiaojueRestrictsCard, xiahuiLocksCard, jileiLocksCard } from './game-actions/legal-gates'
import { zhaoyunMouLongdanCan, zhaoyunMouLongdanInput, zhaoyunMouLongdanOutput } from './game-actions/zhaoyun-mou-skills'
import { armorIgnoredByHook } from './game-actions/damage-hooks'
import { wanshaSpApplies, wanshaSpConvertsCard } from './game-actions/jiaxu-sp-skills'
import { synergyWeight } from './general-meta'
import { archetypeOf, type ArchetypeCategory } from './general-archetypes'
import { positionScore, type TagSlot } from './position-score'
import { enemyRankScore, equipmentScore, type Tempo } from './ai-policy'
import { tauntPresetOf, tauntScore, tauntVector } from './ai-taunt'
import { isBlackCard, canPlayAsNegate, canLiuxieZhuitingNegateCard, isDodgeCard, isSlashCard } from './card-utils'
import { damageSeverity } from './ai-damage'
import { aiArmorCard, aiHasArmor, aiHasHorse, aiHasWeapon } from './ai-equip'
import { chainSplashValue, predictSlash, slashDamageAgainst, slashNature } from './ai-forecast'
import { guessHand, handDodgeChance } from './ai-memory'
import { controlsGeneral, getAttackRange } from './game-state'
import { getGeneralById } from './generals'
import { damageBackfire, cardNeedScore } from './ai-synergy'
import { isLordRole } from './lord-role'
import { generalHasSkillMaybe as knowsSkill } from './skill-state'
import { keepValue } from './ai-keep-context'
import { pickYijiReceiver, sunceSlashColorBonus } from './general-playbook'
import type { PendingContext } from './pending-context'

export interface AiRespondHelperDeps {
    aliveEnemies: (state: GameState, playerId: string) => Array<{ g: GeneralView; index: number }>
    equippedCards: (g: GeneralView | undefined) => Card[]
    isDelayedTrickInJudgeZone: (card: Card) => boolean
    isDodge: (card: Card) => boolean
    isEnemy: (state: GameState, g: { faction: Faction }, playerId: string) => boolean
    isPeach: (card: Card) => boolean
    isRedCard: (card: Card) => boolean
    isSlash: (card: Card) => boolean
    lowestValueCardsWithEquip: (g: GeneralView | undefined, count: number, excludeIds?: string[]) => string[]
}

let aliveEnemies: AiRespondHelperDeps['aliveEnemies']
let equippedCards: AiRespondHelperDeps['equippedCards']
let isDelayedTrickInJudgeZone: AiRespondHelperDeps['isDelayedTrickInJudgeZone']
let isDodge: AiRespondHelperDeps['isDodge']
let isEnemy: AiRespondHelperDeps['isEnemy']
let isPeach: AiRespondHelperDeps['isPeach']
let isRedCard: AiRespondHelperDeps['isRedCard']
let isSlash: AiRespondHelperDeps['isSlash']
let lowestValueCardsWithEquip: AiRespondHelperDeps['lowestValueCardsWithEquip']

export function initAiRespondHelpers(deps: AiRespondHelperDeps): void {
    aliveEnemies = deps.aliveEnemies
    equippedCards = deps.equippedCards
    isDelayedTrickInJudgeZone = deps.isDelayedTrickInJudgeZone
    isDodge = deps.isDodge
    isEnemy = deps.isEnemy
    isPeach = deps.isPeach
    isRedCard = deps.isRedCard
    isSlash = deps.isSlash
    lowestValueCardsWithEquip = deps.lowestValueCardsWithEquip
}

/** 与已选武将的组合协同加成（按真实联动权重累加，封顶 12） */
export function synergyBonus(generalId: string, picked: GeneralDefinition[]): number {
    let bonus = 0
    for (const g of picked) bonus += synergyWeight(generalId, g.id)
    return Math.min(bonus, 12)
}

/** 拆对方组合：对手已有搭档时，抢走其缺的那一半；抢核心搭档的价值高于普通同定位补位 */
export function denialBonus(generalId: string, rivalPicked: GeneralDefinition[]): number {
    let best = 0
    for (const g of rivalPicked) best = Math.max(best, synergyWeight(generalId, g.id))
    return Math.min(10, Math.round(best * 1.2))
}

/** 流派大类 → 抓将阵容的两侧：输出侧（菜刀/直伤/牌差/特殊）与辅守侧（辅助/回复/防御） */
const isDamageSide = (category: ArchetypeCategory | undefined): boolean =>
    category === '菜刀' || category === '直伤' || category === '牌差' || category === '特殊'
const isSupportSide = (category: ArchetypeCategory | undefined): boolean =>
    category === '辅助' || category === '回复' || category === '防御'

/**
 * 阵容缺口：主帅（辅守侧）一席、边锋（输出侧）两席，
 * 缺哪个位置就补哪个位置，凑齐后同流派继续堆叠边际收益递减。
 */
export function compositionBonus(generalId: string, myPicked: GeneralDefinition[]): number {
    if (myPicked.length === 0) return 0
    const owned = myPicked.map((g) => archetypeOf(g.id)?.category)
    const damageCount = owned.filter(isDamageSide).length
    const supportCount = owned.filter(isSupportSide).length
    const category = archetypeOf(generalId)?.category
    const canDamage = isDamageSide(category)
    const canSupport = isSupportSide(category)
    const bonus = Math.max(damageCount < 2 && canDamage ? 14 : 0, supportCount < 1 && canSupport ? 14 : 0)
    const overlap = category !== undefined && owned.includes(category) ? 1 : 0
    return bonus - overlap * 3
}

export const DRAFT_POSITIONS = ['commander', 'flankA', 'flankB'] as const

/**
 * 克制：候选人在对位修正（双方能力向量）下最好的一席。
 * 压制敌方输出、又扛得住敌方伤害的武将得正分，被敌方克制得负分。
 */
export function counterBonus(def: GeneralDefinition, rivalPicked: GeneralDefinition[], faction: Faction, slot?: TagSlot): number {
    if (rivalPicked.length === 0) return 0
    // 固定席位（欢乐成双 / 斗地主）直接用该座位的对位修正，不再按统率六座位取最大
    if (slot) return positionScore(def, 'commander', { faction, rival: rivalPicked, slot }).matchup * 1.5
    const best = Math.max(...DRAFT_POSITIONS.map((position) =>
        positionScore(def, position, { faction, rival: rivalPicked }).matchup))
    return best * 1.5
}

/** 抓将一步前瞻的权重：抢走对手首选时，按对手损失的 40% 计价 */
export const RIVAL_STEP_WEIGHT = 0.4

/** 武将综合评分：体力 + 技能数量/类型 + 强技能权重 */
/** 按座位职责评分：主帅看体力与主帅适配度，前锋看输出/控制；保留作 A/B 对照 */
/**
 * 让先判定：暖色方在选将前决定先选还是让先。
 *
 * 序列是 1-2-2-2…：先选方拿第 1 抓，让先方拿第 2、3 抓。
 * 所以池里只有一个核心时必须先选（否则白送）；有两个以上核心时让先更赚——
 * 对手只能拿走一个，己方可以连拿两个。
 */
export const CORE_PARTNER_WEIGHT = 5
export const CORE_PARTNER_BONUS = 4
// 口径：武将评分已改为标签表「统率三军六位置最高位置分」（0–100）。原 60 是旧技能加权口径
// （均值约 66）的明显核心线；新口径四池均值约 35，45 相当于同一相对位置（约 +1.4σ）。
export const CORE_GAP = 12
export const CORE_FLOOR = 45

/** 核心度：自身强度 + 与池内其他武将的强协同密度（能和多数武将组队的人才是核心） */
/**
 * 敌方基础分：与 ai-strategy 的集火目标共用 ai-policy.enemyRankScore（同一口径）。
 * 卖血反击与“已投入火力”由调用方按需补入。
 */
export function enemyTargetScore(state: GameState, g: GeneralView): number {
    return enemyRankScore(g, { taunt: tauntScore(tauntVector(state, g)) })
}

/**
 * 出【杀】的目标价值：无手牌几乎必中、可斩杀优先，再叠加威胁分。
 * 黑色【杀】对仁王盾无效，直接压到最低。
 */
export function slashTargetValue(
    state: GameState, g: GeneralView, slash?: Card, damage = 1, ignoresArmor = false,
): number {
    if (slash && !ignoresArmor && aiHasArmor(state, g, EquipmentCardName.NIOH_SHIELD)
        && isBlackCard(slash)) return -100
    let score = enemyTargetScore(state, g)
    if (g.hand.length === 0) score += 35
    else if (g.hand.length === 1) score += 8
    // 一击必杀优先：主帅倒地直接赢，边锋倒地有击杀奖励（摸2张），
    // 价值高于继续压一个血还厚的目标
    if (g.hp <= damage) score += isLordRole(g.seatRole) ? 70 : 50
    else if (g.hp === 2) score += 10
    if (aiHasArmor(state, g, EquipmentCardName.EIGHT_TRIGRAMS)) score -= 5
    if (g.hp > damage) {
        // 卖血将的“这一下未必是损失”模型（原 appetite 分支）从没有 A/B 证据，已删除；
        // 仍按 backfire 口径扣分
        score -= damageBackfire(g)
    }
    // 势魏延【饮战】：优先打体力/牌数都不少于自己的目标，吃满加伤、拆牌与乘势回血
    const yzSrc = state.generals[state.activeGeneralIndex]
    if (yzSrc && yzSrc.alive && knowsSkill(yzSrc, 'weiyan_shi_yinzhan')) {
        const srcCards = yzSrc.hand.length + Object.values(yzSrc.equip ?? {}).filter(Boolean).length
        const tgtCards = g.hand.length + Object.values(g.equip ?? {}).filter(Boolean).length
        if (yzSrc.hp <= g.hp) score += 8
        if (srcCards <= tgtCards) score += 8
        if (yzSrc.hp <= g.hp && srcCards <= tgtCards && yzSrc.hp < yzSrc.maxHp) score += 4
    }
    // 界黄忠【烈弓】：手牌数≥目标→强命（不能用闪）、体力≤目标→伤害+1。
    // 使用【杀】时先扣掉这张杀本身，再按结算时的真实手牌数判断。
    if (yzSrc && yzSrc.alive && knowsSkill(yzSrc, 'huangzhong_liegong')) {
        const afterSlashHand = Math.max(0, yzSrc.hand.length - 1)
        const lgNoDodge = afterSlashHand >= g.hand.length
        const lgBonus = yzSrc.hp <= g.hp
        if (lgNoDodge) score += 14
        if (lgBonus) score += 10
        if (lgNoDodge && lgBonus) score += 4
    }
    // 属性【杀】命中横置目标会把同点数伤害传导给所有横置角色，按敌我净收益加权
    if (slash && g.chained && damage > 0) {
        const source = state.generals[state.activeGeneralIndex]
        score += chainSplashValue(state, source, state.generals.indexOf(g), damage, slashNature(slash)) * 0.6
    }
    return score
}

/**
 * 通用选目标策略（与具体武将、技能无关）：
 * - slash / damage：只打敌人，取己方集火目标（与出【杀】共用 slashTargetValue 口径）；
 * - dismantle（拆/顺）：己方判定区 > 敌方重要装备 > 己方集火目标 > 敌方用牌能力强；
 * - borrowHolder / borrowVictim（借刀杀人）：通常借敌人刀杀敌人，没有敌人持有武器时也可借队友刀杀敌人。
 */
export type SharedTargetPurpose = 'slash' | 'damage' | 'dismantle' | 'borrowHolder' | 'borrowVictim'

export interface SharedTargetOptions {
    card?: Card
    cardName?: string
    holderIndex?: number
}

export function sharedTargetScore(
    state: GameState,
    playerId: string,
    g: GeneralView,
    purpose: SharedTargetPurpose,
    opts: SharedTargetOptions = {},
): number {
    if (!g?.alive) return -Infinity
    const foe = isEnemy(state, g, playerId)
    if (purpose === 'slash' || purpose === 'damage') {
        if (!foe) return -Infinity
        const slash = purpose === 'slash' && opts.card && isSlash(opts.card) ? opts.card : undefined
        return slashTargetValue(state, g, slash)
    }
    if (purpose === 'borrowHolder') {
        const weapon = g.equip?.weapon
        if (!weapon) return -Infinity
        if (foe) return 2000 + keepValue(weapon, g) + enemyTargetScore(state, g)
        // 队友持有武器：手牌越多越可能真的有【杀】可借，否则也能拿到武器
        return 1000 + Math.min(g.hand.length, 4) * 10 + keepValue(weapon, g)
    }
    if (purpose === 'borrowVictim') {
        if (!foe) return -Infinity
        return slashTargetValue(state, g)
    }
    // dismantle（过河拆桥 / 顺手牵羊）
    const judge = g.judgeZone ?? []
    if (!foe) {
        return judge.length > 0 ? 4000 + judge.length * 20 : -Infinity
    }
    const eq = equippedCards(g)
    const equipImportance = eq.reduce((sum, c) => {
        const slot = String((c as any).slot ?? '')
        const base = slot === 'armor' ? 80 : slot === 'weapon' ? 70 : slot.includes('horse') ? 40 : 30
        return sum + base + keepValue(c, g)
    }, 0)
    if (eq.length > 0 && equipImportance > 0) return 3000 + equipImportance
    const foes = state.generals.filter((x) => x.alive && isEnemy(state, x, playerId))
    const focusScore = foes.length > 0
        ? Math.max(...foes.map((x) => enemyTargetScore(state, x as GeneralView)))
        : -Infinity
    const mine = enemyTargetScore(state, g)
    if (Math.abs(mine - focusScore) < 1e-6) return 2000 + mine
    const tv = tauntVector(state, g)
    // 用牌能力：主动技能威胁 + 被动威胁（tauntVector.passive 为负值），不再按手牌多/状态好挑
    return 1000 + Math.max(0, tv.active) * 3 + Math.max(0, -tv.passive) * 2
}

export function pickSharedTarget(
    state: GameState,
    playerId: string,
    candidates: number[],
    purpose: SharedTargetPurpose,
    opts: SharedTargetOptions = {},
): number | undefined {
    let best: { index: number; score: number } | undefined
    for (const i of candidates) {
        if (purpose === 'borrowVictim' && opts.holderIndex !== undefined && i === opts.holderIndex) continue
        const g = state.generals[i]
        if (!g?.alive) continue
        const score = sharedTargetScore(state, playerId, g as GeneralView, purpose, opts)
        if (!Number.isFinite(score)) continue
        if (!best || score > best.score) best = { index: i, score }
    }
    return best?.index
}

/** 武器落到指定角色手里的价值：攻击范围增量、爆发计划与目标装备一起交给 equipmentScore。
 *  诸葛连弩自带“手里至少两张杀即可连发”的爆发语义，不依赖当前回合节奏标志（题23）。 */
export function weaponValueForGeneral(
    state: GameState,
    index: number,
    weapon: Card | undefined,
    opts: { hand?: Card[]; tempo?: Tempo; burst?: boolean } = {},
): number {
    if (!weapon) return 0
    const g = state.generals[index]
    if (!g) return 0
    const hand = opts.hand ?? g.hand
    const slashes = hand.filter((c) => isSlash(c)).length
    const equipped = { ...g, equip: { ...g.equip, weapon } }
    const simGenerals = state.generals.map((x) => (x === g ? equipped : x))
    const foes = state.generals.filter((x) => x.alive && isEnemy(state, x, g.playerId))
    const reachGain = foes.some((x) => {
        const before = getAttackRange(g, x, state.generals).inRange
        const after = getAttackRange(equipped, x, simGenerals).inRange
        return !before && after
    })
    const fangtianReady = weapon.name !== EquipmentCardName.FANGTIAN_HALBERD || (
        slashes > 0 && (
            state.weaponEnhance === true
                ? state.generals.filter((x) => x.alive && x.faction === g.faction).length
                    < state.generals.filter((x) => x.alive && x.faction !== g.faction).length
                : hand.length === 1 && hand.some(isSlash)
        )
    )
    const burst = fangtianReady
        && (opts.burst === true || (weapon.name === EquipmentCardName.CROSSBOW && slashes >= 2))
    return equipmentScore(weapon, {
        active: g,
        tempo: opts.tempo ?? { aggressive: false, burst: 0, control: 0, output: 0, defense: 0, hold: 0 },
        slashes,
        reachGain,
        burst,
        enemyFire: false,
        aoeHeavy: false,
        needFire: false,
        targetArmor: foes.some((x) => !!aiArmorCard(state, x)),
        targetHorse: foes.some((x) => aiHasHorse(state, x, 'plus') || aiHasHorse(state, x, 'minus')),
        targetBare: foes.some((x) => x.hand.length === 0),
        targetOppositeGender: foes.some((x) =>
            getGeneralById(x.generalId)?.gender !== getGeneralById(g.generalId)?.gender),
    })
}

/** 借刀杀人找队友持刀者：把队友武器交给我方使用者后，武器在我方增值 vs 队友出杀收益。
 *  只有队友应放弃出杀、且武器转给我方确实更值钱时才建议放弃；否则维持原来的出杀判断。 */
export function evaluateBorrowAlly(
    state: GameState,
    holderIndex: number,
    userIndex: number,
    victimIndex: number,
    opts: { userHand?: Card[]; tempo?: Tempo; burst?: boolean } = {},
): { refuse: boolean; transferGain: number; slashValue: number } {
    const holder = state.generals[holderIndex]
    const user = state.generals[userIndex]
    const victim = state.generals[victimIndex]
    const weapon = holder?.equip.weapon
    if (!holder?.alive || !user?.alive || !victim?.alive || !weapon) {
        return { refuse: false, transferGain: 0, slashValue: 0 }
    }
    const transferGain = weaponValueForGeneral(state, userIndex, weapon, {
        hand: opts.userHand ?? user.hand,
        tempo: opts.tempo,
        burst: opts.burst,
    }) - weaponValueForGeneral(state, holderIndex, weapon)
    const slashId = pickSlash(state, holderIndex)
    const slashCard = slashId ? holder.hand.find((c) => c.id === slashId) : undefined
    const slashValue = slashCard ? Math.max(0, slashTargetValue(state, victim, slashCard)) : 0
    return { refuse: transferGain > 0 && transferGain > slashValue, transferGain, slashValue }
}

/** 敌方按嘲讽降序；传入集火目标时给它加权，避免伤害摊薄 */
export function rankEnemies(state: GameState, playerId: string, focusIndex = -1) {
    const value = (e: { g: GeneralView; index: number }) =>
        enemyRankScore(e.g, {
            taunt: tauntScore(tauntVector(state, e.g)),
            focus: e.index === focusIndex,
        })
    return aliveEnemies(state, playerId).sort(
        (a, b) => value(b) - value(a) || a.index - b.index
    )
}

/** 敌方“可拆价值”：装备与判定区延时锦囊越多越值得拆 */
export function cardRiches(g: GeneralView): number {
    const equipCount = equippedCards(g).length
    const delayed = g.judgeZone.filter(isDelayedTrickInJudgeZone).length
    return equipCount * 2 + delayed * 3
}

/**
 * 牌富度：手牌 + 装备区 + 判定区延时锦囊的总规模（拆/换/逼弃/夺牌类挑目标的通用口径）。
 * 装备与延时锦囊权重高于手牌；只比手牌厚薄的分支仍可用 hand.length 直接排序。
 */
export function cardRichness(g: GeneralView): number {
    return g.hand.length + equippedCards(g).length * 2
        + (g.judgeZone ?? []).filter(isDelayedTrickInJudgeZone).length * 3
}

/** 謇谔/问计/调虎离山：不能成为任何牌的目标（AI 侧的目标过滤，与引擎 targetAllowed 同口径） */
export function immuneToCardsView(g: GeneralView): boolean {
    return g.jianEImmuneThisTurn === true || g.wenjiShadow === true || g.diaohuShadow === true
}

/** 帷幕：黑色锦囊不能指定贾诩 */
export function blockedByWeimu(g: GeneralView, card: Card): boolean {
    if (immuneToCardsView(g)) return true
    return isBlackCard(card) && (knowsSkill(g, 'jiaxu_weimu') || knowsSkill(g, 'jiaxu_jie_weimu') || knowsSkill(g, 'jiaxu_sp_weimu'))
}

/** 空城：诸葛亮无手牌时不能被【杀】/【决斗】指定 */
export function blockedByKongcheng(g: GeneralView): boolean {
    return immuneToCardsView(g) || (knowsSkill(g, 'zhugeliang_kongcheng') && g.hand.length === 0)
}

/** 潜袭：该角色本回合不能使用/打出指定颜色的手牌（无色虚拟牌不受限） */
export function blockedByQianxiView(g: GeneralView, c: Card): boolean {
    if (c.suit === CardSuit.NONE) return false
    const isRed = c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
    if (g.qianxiColor && (g.qianxiColor === 'red') === isRed) return true
    const sidi = (g as { caozhenSpSidiBanColor?: 'red'|'black' }).caozhenSpSidiBanColor
    return sidi ? (sidi === 'red') === isRed : false
}

/**
 * 手牌「使用 / 打出」被封锁（AI 候选层用，与 respond.ts / card-use.ts 的拒绝口径对齐）：
 * - 整手封锁：雄乱（handForbiddenTurn）、镇敌（zhendiBlockedTurn，体力未变）、军屯（juntunBlockedTurn）
 * - 单牌封锁：潜袭颜色、黠慧标记、复难封牌、诱进 / 狭策 / 顾躯手牌门控
 * 候选层不滤掉的话，AI 报出的 payload 会被引擎整张拒绝并兜底成「放弃」。
 */
export function handCardBlocked(state: GameState, g: GeneralView, c: Card): boolean {
    if (c.anranBlockTurn !== undefined && c.anranBlockTurn === state.turnSerial) return true
    if (g.handForbiddenTurn !== undefined && g.handForbiddenTurn === state.turnSerial) return true
    if (g.zhendiBlockedTurn !== undefined && g.zhendiBlockedTurn === state.turnSerial && g.hp === g.zhendiHpMark) return true
    if (g.juntunBlockedTurn !== undefined && g.juntunBlockedTurn === state.turnSerial) return true
    if (blockedByQianxiView(g, c) || xiahuiLocksCard(g, c) || jileiLocksCard(g, c)) return true
    if (xiaojueRestrictsCard(state, g as any, c)) return true
    if (g.funanSealedTurn === state.turnSerial && !!g.funanSealedCards?.includes(c.id)) return true
    return !!(handCardGateReason('yujin', state, g, c) || handCardGateReason('xiace', state, g, c)
        || handCardGateReason('guqu', state, g, c))
}

/**
 * 分敌（闪朱儁）：展示期间，只有展示过的牌能当【闪】使用或打出。
 *
 * 返回 `null` 表示这次响应不受分敌限制；返回数组表示「只允许这些牌 id」，
 * 空数组即「他这刀只能硬吃」。判定与引擎 `handleDodgeResponse` 同一条口径：
 * 攻击方的 `fendiSlashId` 指向当前这张【杀】、且目标就是本人。
 */
export function fendiDodgeLimit(
    state: GameState,
    targetIndex: number,
    attackCardId: string | undefined,
): string[] | null {
    if (!attackCardId) return null
    const owner = state.generals.find((g) => g.alive && g.fendiSlashId === attackCardId
        && g.zhujun_shan_fendi_targetIndex === targetIndex)
    return owner ? owner.fendiCardIds ?? [] : null
}

/**
 * 普通【闪】代价分：越低越不值得保留、越该先打出。
 *
 * 口径沿用 `ai-keep.keepTieBreak` 的既有保留偏好，不另造权重：
 * - 花色：保留优先序 红桃 > 方片 > 黑桃 > 梅花（红桃闪多一条红色转化/回复出口，
 *   见 ai-synergy.suitAffinity 的急救/武圣红牌加成）；代价分反过来：梅花 < 黑桃 < 方片 < 红桃。
 * - 点数：拼点/判定都吃高点数（ai-respond-skill-pick 各拼点分支留大点），
 *   高点数先留、低点数先出；代价分随点数升高而升高。
 * - 同分由 `pickDodge` 按 `card.id` 兜底，保证排序确定。
 */
export function normalDodgeCost(card: Card): number {
    const suitCost = card.suit === CardSuit.HEART ? 3
        : card.suit === CardSuit.DIAMOND ? 2
            : card.suit === CardSuit.SPADE ? 1 : 0
    const value = Math.max(1, Math.min(13, card.value ?? 1))
    return suitCost * 100 + value
}

/** 找一张可当【闪】用的牌（含倾国 / 龙胆转换） */
export function pickDodge(
    state: GameState,
    index: number,
    allowed?: readonly string[] | null,
    attackCardId?: string,
): string | undefined {
    const g = state.generals[index]
    if (!g) return undefined
    // 分敌展示期间只能从展示过的牌里挑，别把没展示的牌交出去（引擎会直接拒）
    const pool = allowed ? g.hand.filter((c) => allowed.includes(c.id)) : g.hand
    if (pool.length === 0) return undefined
    // 完杀（SP贾诩）：其回合内红色基本牌视为【杀】，红色【闪】不能再当【闪】打出。
    // 鸱张（黄祖）：与弃置牌颜色相同的牌不能响应此牌——候选层必须与结算层同口径。
    // 手牌封锁（雄乱/镇敌/军屯/复难/诱进/狭策/顾躯/黠慧/潜袭）与只封锁某张牌的情形统一走
    // handCardBlocked——与 respond.ts 的拒绝口径对齐；再叠加完杀与鸱张两条响应期专用限制。
    const unusable = (c: Card) => handCardBlocked(state, g, c)
        || wanshaSpConvertsCard(state, g, c) || chizhangBlocksCard(state, attackCardId, g, c)
    // 普通闪按代价分升序取最便宜的一张（花色/点数口径见 normalDodgeCost），同分按 id 兜底
    const dodge = [...pool].filter((c) => isDodge(c) && !unusable(c))
        .sort((a, b) => normalDodgeCost(a) - normalDodgeCost(b) || a.id.localeCompare(b.id))[0]
    if (dodge) return dodge.id
    // 倾国：黑色手牌当闪
    if (knowsSkill(g, 'zhenji_qingguo')) {
        const black = [...pool].filter((c) => isBlackCard(c) && !unusable(c)).sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (black) return black.id
    }
    // 龙胆：任意【杀】当闪（普通杀与火杀/雷杀等属性杀均可）
    if (knowsSkill(g, 'zhaoyun_longdan')) {
        const slash = [...pool]
            .filter((c) => isSlashCard(c) && !unusable(c))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (slash) return slash.id
    }
    // 龙魂（神赵云）：♣牌当【闪】
    if (knowsSkill(g, 'zhaoyun_shen_longhun')) {
        const club = [...pool]
            .filter((c) => c.suit === CardSuit.CLUB && !unusable(c))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (club) return club.id
    }
    return undefined
}

/** 龙魂（神赵云）：从手牌挑两张最便宜的同花色牌（用于双牌响应/救援报价） */
export function pickLonghunPair(
    state: GameState,
    g: GeneralView | undefined,
    suit: CardSuit,
    unusable?: (c: Card) => boolean,
): Card[] | undefined {
    if (!g?.alive || !knowsSkill(g, 'zhaoyun_shen_longhun')) return undefined
    const cards = g.hand
        .filter((c) => c.suit === suit && !handCardBlocked(state, g, c) && !(unusable?.(c)))
        .sort((a, b) => keepValue(a) - keepValue(b))
    return cards.length >= 2 ? [cards[0], cards[1]] : undefined
}

/** 瑰杰（田丰）：挑两张最便宜的同色手牌当【闪】（没有每轮限次，只看有没有两张同色） */
export function pickGuijiePair(
    g: GeneralView | undefined,
    state?: GameState,
): Card[] | undefined {
    if (!g?.alive || !knowsSkill(g, 'tianfeng_guijie')) return undefined
    const usable = (c: Card) => !blockedByQianxiView(g, c) && (!state || !handCardBlocked(state, g, c))
    const reds = g.hand.filter((c) => isRedCard(c) && usable(c)).sort((a, b) => keepValue(a) - keepValue(b))
    const blacks = g.hand.filter((c) => isBlackCard(c) && usable(c)).sort((a, b) => keepValue(a) - keepValue(b))
    const pairs = [reds, blacks]
        .filter((arr) => arr.length >= 2)
        .map((arr) => [arr[0], arr[1]])
        .sort((a, b) => (keepValue(a[0]) + keepValue(a[1])) - (keepValue(b[0]) + keepValue(b[1])))
    return pairs[0]
}

/** 卸尾（管亥）防御响应选牌：至少留一张手牌，优先把黑桃牌放进“饵”激活诱阙，其次弃最便宜的牌 */
export function pickXiewanDodgePair(
    g: GeneralView | undefined,
    unusable?: (c: Card) => boolean,
): Card[] | undefined {
    if (!g?.alive || !knowsSkill(g, 'guanhai_xiewan')) return undefined
    if (g.hand.length < 3) return undefined
    const usable = g.hand.filter((c) => !blockedByQianxiView(g, c) && !unusable?.(c))
    if (usable.length < 2) return undefined
    const byValue = (a: Card, b: Card) => keepValue(a) - keepValue(b)
    const erHasSpade = ((g as unknown as { erCards?: Card[] }).erCards ?? []).some((c) => c.suit === CardSuit.SPADE)
    if (!erHasSpade) {
        const spade = usable.filter((c) => c.suit === CardSuit.SPADE).sort(byValue)[0]
        if (spade) {
            const rest = usable.filter((c) => c.id !== spade.id).sort(byValue)[0]
            if (rest) return [spade, rest]
        }
    }
    const sorted = [...usable].sort(byValue)
    return sorted.length >= 2 ? [sorted[0], sorted[1]] : undefined
}

/**
 * 这张牌对目标的防具是否失效：青釭剑、陷阵拼点赢后的指定目标、无前等 armorIgnore 钩子共用一份口径。
 * 候选层过滤目标、命中率与 scoring 必须与引擎结算一致，否则会出现「本来能打却不敢打」。
 */
export function armorIgnoredAgainst(
    state: GameState,
    attacker: GeneralView | undefined,
    target: GeneralView | undefined,
): boolean {
    if (!attacker || !target) return false
    if (aiHasWeapon(state, attacker, EquipmentCardName.QINGGANG_SWORD)) return true
    if (xianzhenIgnoresArmor(state, attacker as any, target as any)) return true
    if (armorIgnoredByHook(state, target as any)) return true
    return false
}

/** 义烈（周处）：挑两张最便宜的同色手牌，本轮该牌名还没用过时返回 */
export function pickYiliePair(
    state: GameState,
    g: GeneralView | undefined,
    name: string,
): Card[] | undefined {
    if (!g?.alive || !knowsSkill(g, 'zhouchu_yilie')) return undefined
    // 义烈的每轮限次以 roundSerial 为基准（实现侧同口径）
    const round = state.roundSerial ?? 0
    if (g.yilieRound === round && (g.yilieNames ?? []).includes(name)) return undefined
    const usable = (c: Card) => !handCardBlocked(state, g, c)
    const reds = g.hand.filter((c) => isRedCard(c) && usable(c)).sort((a, b) => keepValue(a) - keepValue(b))
    const blacks = g.hand.filter((c) => isBlackCard(c) && usable(c)).sort((a, b) => keepValue(a) - keepValue(b))
    // 义烈变出的虚拟牌继承所选两张牌的颜色。完杀（SP贾诩）回合里红色基本牌一律视为【杀】，
    // 所以红色牌对出来的【闪】/【桃】在结算层会被拒——候选层就不该报这一对。
    const redBasicBlocked = (name === 'dodge' || name === 'peach')
        && wanshaSpApplies(state, g as unknown as Parameters<typeof wanshaSpApplies>[1])
    const colorPools = redBasicBlocked ? [blacks] : [reds, blacks]
    const pairs = colorPools
        .filter((arr) => arr.length >= 2)
        .map((arr) => [arr[0], arr[1]])
        .sort((a, b) => (keepValue(a[0]) + keepValue(a[1])) - (keepValue(b[0]) + keepValue(b[1])))
    return pairs[0]
}

/** 找一张可当【杀】用的牌（含龙胆 / 武圣转换）；sourceCardIds 用于鸱张同色封锁 */
export function pickSlash(
    state: GameState,
    index: number,
    sourceCardIds?: readonly (string | undefined)[],
): string | undefined {
    const g = state.generals[index]
    if (!g) return undefined
    // 穆穆（孙鲁育）②：本阶段不能使用或打出【杀】，任何转化出口一并封死
    if (g.mumuNoSlashPhase) return undefined
    // 与 pickDodge 同口径：被封锁/被单牌封禁/受手牌门控的牌不能报成可响应，避免引擎整张拒绝
    const unusable = (c: Card) => handCardBlocked(state, g, c)
        || (!!sourceCardIds && sourceCardIds.some((id) => chizhangBlocksCard(state, id, g, c)))
    const slash = [...g.hand].filter((c) => isSlash(c) && !unusable(c))
        .sort((a, b) => keepValue(a) - keepValue(b))[0]
    if (slash) return slash.id
    if (knowsSkill(g, 'zhaoyun_longdan')) {
        const dodge = [...g.hand].filter((c) => isDodge(c) && !unusable(c)).sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (dodge) return dodge.id
    }
    if (knowsSkill(g, 'guanyu_wusheng') || knowsSkill(g, 'guanping_sp_yiji')) {
        const red = [...g.hand]
            .filter((c) => isRedCard(c) && keepValue(c) <= 70 && !unusable(c))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (red) return red.id
    }
    // SP关羽【武圣】：任意一张手牌都可当【杀】打出（不限颜色）
    if (knowsSkill(g, 'guanyu_sp_wusheng')) {
        const anyCard = [...g.hand]
            .filter((c) => !unusable(c))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (anyCard) return anyCard.id
    }
    // 龙魂（神赵云）：♦牌当火【杀】打出
    if (knowsSkill(g, 'zhaoyun_shen_longhun')) {
        const diamond = [...g.hand]
            .filter((c) => c.suit === CardSuit.DIAMOND && !unusable(c))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (diamond) return diamond.id
    }
    // 无谋（神吕布）：普通锦囊牌只能当【杀】使用或打出
    if (knowsSkill(g, 'lvbu_shen_wumou')) {
        const trick = [...g.hand]
            .filter((c) => c.category === CardCategory.TRICK && c.trickType !== TrickType.DELAYED && !unusable(c))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (trick) return trick.id
    }
    // 威临（谋关羽）：本回合目标角色同色手牌视为【杀】
    if (g.weilinColor) {
        const sameColor = [...g.hand]
            .filter((c) => c.suit !== CardSuit.NONE
                && (g.weilinColor === 'red') === isRedCard(c) && !unusable(c))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (sameColor) return sameColor.id
    }
    // 竭勇（界关平）：手里仅剩一张红色牌时可当【杀】打出
    if (knowsSkill(g, 'guanping_jie_jieyong')) {
        const reds = g.hand.filter((c) => isRedCard(c) && !unusable(c))
        if (reds.length === 1) return reds[0].id
    }
    return undefined
}

/** 遗计（郭嘉）给牌：沿用 general-playbook 的超时选人（行动顺序 / 生存压力 / 牌型需求） */
export function pickYijiReceiverByNeed(
    state: GameState, selfIndex: number, faction: Faction | undefined, cardIds: string[],
): number {
    const cards: Card[] = []
    for (const id of cardIds) {
        for (const g of state.generals) {
            const found = g.hand.find((c) => c.id === id)
            if (found) { cards.push(found); break }
        }
    }
    return pickYijiReceiver(state.generals, selfIndex, faction, { state, cards })
}

/**
 * 赈赡（界全琮）换牌净收益（纯函数，便于断言对账）。
 *
 * 交换后自己拿到 partner 的整副手牌、partner 拿到自己的整副手牌；
 * 牌质口径与缔盟 `pickDimengPair` 同一条 `keepValue`：
 *   自己拿到的牌价值 − 自己让出的牌价值。
 * 正数 = 换到更值钱的牌；负数 = 自己贴牌给对方。不含阵营 / 残血修正。
 */
export function zhenshanSwapGain(state: GameState, selfIndex: number, partnerIndex: number): number {
    const self = state.generals[selfIndex]
    const partner = state.generals[partnerIndex]
    if (!self?.alive || !partner?.alive) return -Infinity
    const take = partner.hand.reduce((sum, c) => sum + keepValue(c), 0)
    const give = self.hand.reduce((sum, c) => sum + keepValue(c), 0)
    return take - give
}

/** 赈赡换牌：敌方净收益下限（keepValue 口径）；低于此线属于把好牌资敌，不换敌人 */
const ZHENSHAN_ENEMY_MIN_GAIN = 20
/** 赈赡换牌：队友净收益下限；牌留在队内侧边近似守恒，小幅贴牌可接受，明显贴牌不走 */
const ZHENSHAN_ALLY_MIN_GAIN = -15
/** 赈赡换牌：敌方候选要压过队友候选的边际分（队友近中性优先，敌方必须多赚一截） */
const ZHENSHAN_ENEMY_BEAT_MARGIN = 6

/**
 * 赈赡（界全琮）：按换牌净收益选人。
 *
 * 口径（作者拍板：「若有收益，可以与敌人换牌」）：
 *  - 队友候选：牌留在队内，净收益近中性即可选；残血 / 手牌见底的队友更值得接牌。
 *  - 敌方候选：自己净赚必须过 `ZHENSHAN_ENEMY_MIN_GAIN`，且综合分还要压过最佳队友
 *    `ZHENSHAN_ENEMY_BEAT_MARGIN`，避免资敌；不满足就回退到队友候选。
 *  - 既有过滤（存活 / 手牌数少于自己 / 本回合限一次闸门 / 邀名 freeSeat 豁免）保持不变。
 */
export function pickZhenshanPartner(state: GameState, selfIdx: number, playerId: string): number | undefined {
    const self = state.generals[selfIdx]
    if (!self || !knowsSkill(self, 'quancong_zhenshan')) return undefined
    if (self.zhenshanFreeSeat !== state.activeGeneralIndex && self.zhenshanUseTurn === state.turnSerial) return undefined

    let bestAlly: { i: number; score: number } | undefined
    let bestEnemy: { i: number; score: number } | undefined
    for (const [i, g] of state.generals.entries()) {
        if (!g.alive || i === selfIdx || g.hand.length >= self.hand.length) continue
        const enemy = isEnemy(state, g, playerId)
        const handGain = zhenshanSwapGain(state, selfIdx, i)
        // 残血保命：自己血线低时换牌响应的优先级抬高；队友残血 / 缺牌时把牌留给队友更值。
        let score = handGain
        if (self.hp <= 2) score += 6
        if (!enemy) {
            if (g.hp <= 2) score += 4
            if (g.hand.length <= 1) score += 4
        }
        // 手牌数差 tie-break：旧口径偏好手牌更薄的对象（换完自己手牌冗余更小），保留为并列次序。
        score += (self.hand.length - g.hand.length) * 0.5
        if (enemy) {
            if (handGain < ZHENSHAN_ENEMY_MIN_GAIN) continue
            if (!bestEnemy || score > bestEnemy.score) bestEnemy = { i, score }
        } else {
            if (handGain < ZHENSHAN_ALLY_MIN_GAIN) continue
            if (!bestAlly || score > bestAlly.score) bestAlly = { i, score }
        }
    }
    if (bestEnemy && (!bestAlly || bestEnemy.score >= bestAlly.score + ZHENSHAN_ENEMY_BEAT_MARGIN)) {
        return bestEnemy.i
    }
    return bestAlly?.i
}

/** 诿解（郭图）：回合外需要基本牌时，挑一名距离 1、有手牌的其他角色弃其手牌；优先敌方 */
export function pickWeijieTarget(state: GameState, selfIdx: number, playerId: string): number | undefined {
    const self = state.generals[selfIdx]
    if (!self?.alive || !knowsSkill(self, 'guotu_weijie')) return undefined
    if (state.activeGeneralIndex === selfIdx) return undefined
    if (self.guotuWeijieTurn === state.turnSerial) return undefined
    const ranked = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && g.hand.length > 0
            && getAttackRange(self, g, state.generals).distance === 1)
        .sort((a, b) => (isEnemy(state, b.g, playerId) ? 1 : 0) - (isEnemy(state, a.g, playerId) ? 1 : 0)
            || b.g.hand.length - a.g.hand.length || a.i - b.i)
    return ranked[0]?.i
}

/** 卫境（鲁芝）：每轮限一次的视为【杀】/【闪】是否仍可用 */
export function canWeijing(g: GeneralView | undefined, state: GameState): boolean {
    if (!g?.alive || !knowsSkill(g, 'luzhi_weijing')) return false
    // 必须与引擎的记账口径一致：引擎（dodge-response / duel-response / respond-batch
    // / index.ts）统一用 currentRound = state.roundSerial 写 weijingRound，
    // 这里原先读 roundState.roundNumber（另一个计数器，不同步），AI 会以为还能发动，
    // 提交时被引擎以「本轮已发动过【卫境】」拒绝，本该出【闪】/【杀】的场合白丢一次防御。
    const roundNo = currentRound(state)
    return g.weijingRound === undefined || g.weijingRound !== roundNo
}

/**
 * 顺队友手牌的唯一场景：队友拿着【南蛮入侵】/【万箭齐发】，
 * 由更健康的己方角色来放能少吃一次群体伤害（例如 A2 血、B4 血、双方都不能响应）。
 * 返回最值得拿的那张牌与收益差；收益不够就不拿 peach/dodge 这类队友保命牌。
 */
export function pickAllyStealCard(
    state: GameState,
    playerId: string,
    pickerIndex: number,
    holderIndex: number,
): { card: Card; gain: number } | undefined {
    const picker = state.generals[pickerIndex]
    const holder = state.generals[holderIndex]
    if (!picker?.alive || !holder?.alive || pickerIndex === holderIndex) return undefined
    if (holder.faction !== picker.faction || isEnemy(state, holder, playerId)) return undefined
    const canAnswer = (g: GeneralView, card: Card, skipId?: string): boolean => {
        const isDodgeKind = card.name === TrickCardName.ARROWS
        return g.hand.some((c) => c.id !== skipId && (isDodgeKind ? isDodge(c) : isSlash(c)))
    }
    const hitCost = (g: GeneralView, card: Card): number => {
        const severity = damageSeverity(g, { state, card })
        if (severity <= 0) return 0
        const wounded = Math.max(0, 12 * (1 - g.hp / Math.max(1, g.maxHp)))
        const danger = g.hp <= 2 ? 10 : 0
        const commander = isLordRole(g.seatRole) ? 10 : 0
        return severity + wounded + danger + commander
    }
    let best: { card: Card; gain: number } | undefined
    for (const card of holder.hand) {
        if (card.name !== TrickCardName.BARBARIANS && card.name !== TrickCardName.ARROWS) continue
        if (picker.hand.some((c) => c.name === card.name)) continue
        const allyUsesCost = canAnswer(picker, card) ? 0 : hitCost(picker, card)
        const pickerUsesCost = canAnswer(holder, card, card.id) ? 0 : hitCost(holder, card)
        const gain = allyUsesCost - pickerUsesCost
        if (gain <= 4) continue
        if (!best || gain > best.gain || (gain === best.gain && keepValue(card) > keepValue(best.card))) {
            best = { card, gain }
        }
    }
    return best
}

const TUXI_EXTRA_CARD_VALUES: Record<string, number> = {
    wine: 62,
    overindulgence: 82,
    supply_shortage: 80,
    crossbow: 60,
    barbarians: 72,
    arrows: 72,
    harvest: 68,
    peach_garden: 68,
    duel: 76,
    fire_attack: 74,
}

function tuxiExpectedCardValue(guess: ReturnType<typeof guessHand>): number {
    if (guess.size <= 0) return 0
    let total = guess.expected.slash * 72
        + guess.expected.dodge * 88
        + guess.expected.peach * 96
        + guess.expected.negate * 94
    for (const [kind, value] of Object.entries(TUXI_EXTRA_CARD_VALUES)) {
        total += ((guess.keyCardOdds as Record<string, number>)[kind] ?? 0) * value
    }
    return total / guess.size
}

function tuxiPublicCardIds(g: GeneralView): string[] {
    return g.revealedCardIds?.length ? g.revealedCardIds : (g.dailiCardIds ?? [])
}

function tuxiReachGain(state: GameState, index: number, card: Card, playerId: string): boolean {
    const g = state.generals[index]
    const slot = card.equipSlot
    if (!g || !slot) return false
    const equip = { ...g.equip }
    if (slot === EquipSlot.WEAPON) equip.weapon = card
    else if (slot === EquipSlot.ARMOR) equip.armor = card
    else if (slot === EquipSlot.PLUS_HORSE) equip.plus_horse = card
    else if (slot === EquipSlot.MINUS_HORSE) equip.minus_horse = card
    else if (slot === EquipSlot.TREASURE) equip.treasure = card
    const equipped = { ...g, equip }
    const simGenerals = state.generals.map((x) => (x === g ? equipped : x))
    return aliveEnemies(state, playerId).some(({ g: foe }) => {
        const before = getAttackRange(g, foe, state.generals).inRange
        const after = getAttackRange(equipped, foe, simGenerals).inRange
        return !before && after
    })
}

export interface TuxiPlanPick {
    targetIndex: number
    cardId?: string
    score: number
}

/**
 * 突袭目标优先级：未行动的敌方好牌 → 集火目标防御牌 → 用牌能力强的敌方手牌 →
 * 队友手里的关键牌（距离/杀，竞技模式可见，可精确指定）。
 */
export function planTuxi(
    state: GameState,
    playerId: string,
    takerIndex: number,
    opts: { excludeIndices?: number[]; maxPicks?: number } = {},
): TuxiPlanPick[] {
    const taker = state.generals[takerIndex]
    if (!taker?.alive) return []
    const excluded = new Set(opts.excludeIndices ?? [])
    const maxPicks = Math.max(0, opts.maxPicks ?? 2)
    if (maxPicks === 0) return []
    const focusIndex = rankEnemies(state, playerId)[0]?.index ?? -1
    const picks: TuxiPlanPick[] = []
    state.generals.forEach((target, index) => {
        if (!target.alive || index === takerIndex || target.hand.length === 0 || excluded.has(index)) return
        const allyPick = target.faction === taker.faction
            ? planTuxiAllyPick(state, playerId, takerIndex, index)
            : planTuxiEnemyPick(state, playerId, index, focusIndex)
        if (allyPick) picks.push(allyPick)
    })
    return picks
        .sort((a, b) => b.score - a.score || a.targetIndex - b.targetIndex)
        .slice(0, maxPicks)
}

function planTuxiEnemyPick(
    state: GameState,
    playerId: string,
    targetIndex: number,
    focusIndex: number,
): TuxiPlanPick | undefined {
    const target = state.generals[targetIndex]
    if (!target?.alive || target.hand.length === 0 || !isEnemy(state, target, playerId)) return undefined
    const guess = guessHand(state, playerId, targetIndex)
    const expectedDefense = guess.expected.dodge + guess.expected.peach + guess.expected.negate
    const unactedBonus = target.hasActed ? 0 : 18
    const freshBonus = Math.min(12, guess.unknown * 2)
    const cardBonus = (tuxiExpectedCardValue(guess) - 70) * 0.6
    const focusBonus = targetIndex === focusIndex && expectedDefense > 0.15
        ? 12 + expectedDefense * 16
        : 0
    const strongBonus = Math.min(18, Math.max(0, target.hand.length - 1) * 5)
        + Math.max(0, enemyTargetScore(state, target) - 30) * 0.25
    const score = 35 + unactedBonus + freshBonus + cardBonus + focusBonus + strongBonus
    const publicIds = tuxiPublicCardIds(target)
    const publicBest = publicIds.length > 0
        ? target.hand
            .filter((c) => publicIds.includes(c.id))
            .sort((a, b) => keepValue(b) - keepValue(a) || a.id.localeCompare(b.id))[0]
        : undefined
    return { targetIndex, cardId: publicBest?.id, score }
}

function planTuxiAllyPick(
    state: GameState,
    playerId: string,
    takerIndex: number,
    allyIndex: number,
): TuxiPlanPick | undefined {
    const taker = state.generals[takerIndex]
    const ally = state.generals[allyIndex]
    if (!taker?.alive || !ally?.alive || taker.faction !== ally.faction) return undefined
    const hasSlash = taker.hand.some(isSlashCard)
    let best: { card: Card; score: number } | undefined
    const consider = (card: Card, score: number) => {
        if (score <= 0) return
        if (!best || score > best.score
            || (score === best.score && keepValue(card) > keepValue(best.card))
            || (score === best.score && keepValue(card) === keepValue(best.card) && card.id.localeCompare(best.card.id) < 0)) {
            best = { card, score }
        }
    }
    for (const card of ally.hand) {
        if (isSlashCard(card)) {
            if (!hasSlash) consider(card, 45)
            continue
        }
        if (card.category !== CardCategory.EQUIPMENT) continue
        if (card.equipSlot === EquipSlot.WEAPON) {
            if (taker.equip.weapon) continue
            let score = 10 + Math.max(0, weaponValueForGeneral(state, takerIndex, card, { hand: taker.hand }))
            if (tuxiReachGain(state, takerIndex, card, playerId)) score += 30
            if (card.name === EquipmentCardName.CROSSBOW
                && taker.hand.filter(isSlashCard).length >= 2) score += 25
            if (tuxiReachGain(state, allyIndex, card, playerId)) score -= 15
            consider(card, score)
        } else if (card.equipSlot === EquipSlot.MINUS_HORSE) {
            if (!taker.equip.minus_horse && tuxiReachGain(state, takerIndex, card, playerId)) {
                consider(card, tuxiReachGain(state, allyIndex, card, playerId) ? 22 : 40)
            }
        }
    }
    return best ? { targetIndex: allyIndex, cardId: best.card.id, score: best.score } : undefined
}

export const EQUIP_SLOTS = [EquipSlot.WEAPON, EquipSlot.ARMOR, EquipSlot.PLUS_HORSE, EquipSlot.MINUS_HORSE, EquipSlot.TREASURE] as const

export type GeneralView = GameState['generals'][number]

export function firstFilledSlot(g: GeneralView | undefined): string | undefined {
    if (!g) return undefined
    return EQUIP_SLOTS.find((slot) => !!g.equip[slot])
}

export function firstHandEquipCard(g: GeneralView | undefined): string | undefined {
    return g?.hand.find((c) => c.category === CardCategory.EQUIPMENT)?.id
}

/** 优先选敌方，其次任意其他存活角色 */
export function otherAliveIndex(state: GameState, excludeIndex: number, playerId: string): number | undefined {
    const others = state.generals
        .map((g, index) => ({ g, index }))
        .filter(({ g, index }) => g.alive && index !== excludeIndex)
    const foes = others.filter(({ g }) => isEnemy(state, g, playerId))
    if (foes.length > 0) {
        return foes
            .sort((a, b) => enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g) || a.index - b.index)[0]
            .index
    }
    return others[0]?.index
}

/**
 * 诈夺（赵云）：评估一名角色作为【决斗】发起者对赵云的反伤风险。
 * 规避无双、卖血反伤（夏侯惇/曹操/法正/司马懿/郭嘉）以及手牌多（更可能有【杀】）的对象。
 */
export function zhaduoDuelDanger(g: GeneralView | undefined): number {
    if (!g?.alive) return 0
    let risk = Math.min(3, Math.floor(g.hand.length / 2))
    const dangerSkills = [
        'lvbu_wushuang', 'lvbu_jie_wushuang', 'lvbu_sp_wushuang',
        'xiahoudun_ganglie', 'xiahoudun_jie_ganglie', 'xiahoudun_sp_ganglie',
        'caocao_jianxiong', 'caocao_jie_jianxiong',
        'fazheng_enyuan', 'fazheng_jie_enyuan',
        'simayi_fankui', 'simayi_jie_fankui',
        'guojia_yiji', 'guojia_jie_yiji',
        'wolong_bazhen', 'sunce_jiangba',
    ]
    for (const sid of dangerSkills) if (knowsSkill(g, sid)) risk += 2
    return risk
}

// ─────────────────────────────────────────────────────────────
// 求桃的团队协同：先算清每个己方角色“最便宜”的救援方式，
// 只让全局最便宜的人付账，其余人依次放弃。
// ─────────────────────────────────────────────────────────────

export interface SaveMethod {
    action: string
    cardId?: string
    cardIds?: string[]
    targetIndex?: number
    label: string
    /** 机会成本：越低越该由这个人救 */
    cost: number
}

export interface SaveOption {
    index: number
    method: SaveMethod
}

/**
 * 保留【酒】自救的机会成本：若手里有【杀】、射程内有敌人要靠酒加伤才够击杀
 * 且对方无【闪】，留酒下回合能换来一条命，此时应优先用更通用的【桃】自救。
 */
function wineKeepCost(
    state: GameState,
    asker: GeneralView,
    playerId: string,
): number {
    const slashes = asker.hand.filter((c) => isSlash(c) && !xiahuiLocksCard(asker, c) && !jileiLocksCard(asker, c))
    if (slashes.length === 0) return 46
    for (let idx = 0; idx < state.generals.length; idx++) {
        const foe = state.generals[idx]
        if (!foe?.alive || !isEnemy(state, foe, playerId)) continue
        if (!getAttackRange(asker, foe, state.generals).inRange) continue
        const dodgeChance = handDodgeChance(state, playerId, idx)
        for (const slash of slashes) {
            const normalDamage = slashDamageAgainst(state, asker, foe, slash)
            const wineDamage = slashDamageAgainst(state, asker, foe, slash, 1)
            if (foe.hp <= normalDamage || foe.hp > wineDamage) continue
            const hit = predictSlash(foe, slash, {
                state,
                damage: wineDamage,
                ignoresArmor: armorIgnoredAgainst(state, asker, foe),
                dodgeChance,
            }).hitChance
            if (hit >= 0.99) return 112
        }
    }
    return 46
}

/**
 * 惊惧（曹芳）响应链选牌：候选来自其他角色的判定区/蓄谋区。
 * 攻略口径：优先抢敌方蓄谋牌，其次拆敌方判定区延时牌；队友判定区可帮忙挪走，
 * 队友蓄谋牌（对其有利）只在没有别的来源时最后考虑。
 */
export function pickCaofangJingjuResponseCard(
    state: GameState,
    selfIndex: number,
    playerId: string,
    mode: 'dodge' | 'peach' = 'dodge',
    allowedIds?: string[],
): { cardId: string; ownerIndex: number; area: 'judge' | 'xumou'; enemy: boolean; score: number } | undefined {
    const self = state.generals[selfIndex]
    if (!self || !knowsSkill(self, 'caofang_jingju')) return undefined
    const allowed = allowedIds ? new Set(allowedIds) : undefined
    let best: { cardId: string; ownerIndex: number; area: 'judge' | 'xumou'; enemy: boolean; score: number } | undefined
    let bestCard: Card | undefined
    state.generals.forEach((g, i) => {
        if (i === selfIndex || !g.alive) return
        const enemy = isEnemy(state, g, playerId)
        const groups: Array<['xumou' | 'judge', Card[]]> = [
            ['xumou', g.xumouCards ?? []],
            ['judge', g.judgeZone ?? []],
        ]
        for (const [area, cards] of groups) {
            for (const card of cards) {
                if (allowed && !allowed.has(card.id)) continue
                let score = enemy
                    ? (area === 'xumou' ? 100 : 80)
                    : (area === 'judge' ? (mode === 'peach' ? 65 : 60) : 25)
                // 同分再按牌质：保留价值高者优先（敌方蓄谋/判定通常是要拆掉的高价值牌），同价才 id 兜底
                const better = !best
                    || score > best.score
                    || (score === best.score && bestCard !== undefined && keepValue(card) > keepValue(bestCard))
                    || (score === best.score && bestCard !== undefined && keepValue(card) === keepValue(bestCard) && card.id < best.cardId)
                if (better) {
                    best = { cardId: card.id, ownerIndex: i, area, enemy, score }
                    bestCard = card
                }
            }
        }
    })
    return best
}

/** 该角色救活濒死者所有可行方式中最便宜的一种 */
export function bestSaveMethod(
    state: GameState,
    askerIndex: number,
    dyingIndex: number,
    playerId: string,
): SaveMethod | undefined {
    const asker = state.generals[askerIndex]
    const dying = state.generals[dyingIndex]
    if (!asker?.alive || !dying) return undefined
    const methods: SaveMethod[] = []

    // 桃：多出来的第二、三张桃机会成本递减
    const peaches = asker.hand.filter((c) => isPeach(c) && !handCardBlocked(state, asker, c))
    if (peaches.length > 0) {
        const peach = [...peaches].sort((a, b) => keepValue(a) - keepValue(b))[0]
        methods.push({
            action: 'peach',
            cardId: peach.id,
            label: '桃',
            cost: 100 - Math.min(peaches.length - 1, 2) * 8,
        })
    }
    // 酒只能自救，常规比桃便宜；只有手里有明确酒杀击杀窗口时保留价值才反超桃。
    // 黠慧的黑酒不能打出，别拿它去凑自救（引擎会整张拒绝）；雄乱等整手封锁同理。
    if (askerIndex === dyingIndex) {
        const wine = [...asker.hand]
            .filter((c) => c.name === BasicCardName.WINE && !handCardBlocked(state, asker, c))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (wine) {
            const cost = peaches.length > 0 ? wineKeepCost(state, asker, playerId) : 46
            methods.push({ action: 'peach', cardId: wine.id, label: '酒', cost })
        }
    }
    // 龙魂（神赵云）：红桃当桃，保留价值高于桃的红桃才轮得到它
    if (knowsSkill(asker, 'zhaoyun_shen_longhun')) {
        // 两张♥当桃回复值 +1：濒死需要补至少 2 点体力时优先报双♥，单♥救不活还得再问一轮
        const pair = 1 - dying.hp >= 2
            ? pickLonghunPair(state, asker, CardSuit.HEART)
            : undefined
        if (pair) {
            methods.push({
                action: 'peach',
                cardIds: pair.map((c) => c.id),
                label: '龙魂(双♥)',
                cost: keepValue(pair[0]) + keepValue(pair[1]) + 8,
            })
        } else {
            // 红桃当桃，保留价值高于桃的红桃才轮得到它
            const heart = asker.hand
                .filter((c) => c.suit === CardSuit.HEART && !isPeach(c) && c.name !== BasicCardName.WINE
                    && !handCardBlocked(state, asker, c))
                .sort((a, b) => keepValue(a) - keepValue(b))[0]
            if (heart) methods.push({ action: 'peach', cardId: heart.id, label: '龙魂', cost: keepValue(heart) + 10 })
        }
    }
    // 龙胆（谋赵云）：转化后框含【桃】时，【杀】/【闪】可当【桃】救队友并摸一张牌
    if (knowsSkill(asker, 'zhaoyun_mou_longdan')) {
        const mdInput = zhaoyunMouLongdanInput(asker)
        const mdOutput = zhaoyunMouLongdanOutput(asker)
        const mdCandidate = (output: BasicCardName) => mdOutput.includes(String(output))
            ? asker.hand
                .filter((c) => mdInput.includes(String(c.name))
                    && zhaoyunMouLongdanCan(asker, c, String(output))
                    && !handCardBlocked(state, asker, c))
                .sort((a, b) => keepValue(a) - keepValue(b))[0]
            : undefined
        const mdPeach = mdCandidate(BasicCardName.PEACH)
        if (mdPeach) {
            methods.push({
                action: 'peach', cardId: mdPeach.id, label: '龙胆',
                cost: Math.max(4, keepValue(mdPeach) - 10),
            })
        }
        if (askerIndex === dyingIndex) {
            const mdWine = mdCandidate(BasicCardName.WINE)
            if (mdWine) methods.push({ action: 'peach', cardId: mdWine.id, label: '龙胆(酒)', cost: 42 })
        }
    }
    // 惊惧（曹芳）：移走其他角色判定区的一张牌，视为使用【桃】/【酒】；不消耗手牌
    if (knowsSkill(asker, 'caofang_jingju')) {
        const jdPick = pickCaofangJingjuResponseCard(state, askerIndex, playerId, 'peach')
        if (jdPick) {
            methods.push({
                action: 'caofang_jingju',
                label: '惊惧',
                cost: Math.max(10, 125 - jdPick.score),
            })
        }
    }
    // 醇醪：移去“醇”，不消耗手牌；界程普每轮成本递增
    if (knowsSkill(asker, 'chengpu_chunlao')) {
        const chunPile = asker.generalPile?.length ?? 0
        const chunCost = knowsSkill(asker, 'chengpu_jie_chunlao')
            ? Math.max(1, asker.chunlaoWineRound === (state.roundSerial ?? 0)
                ? (asker.chunlaoWineCount ?? 0) : 0)
            : 1
        if (chunPile >= chunCost) methods.push({ action: 'chunlao', label: '醇醪', cost: 8 + chunCost * 8 })
    }
    // 活墨：黑色非基本牌置于牌堆顶
    if (knowsSkill(asker, 'zhongyao_huomo')) {
        const hmName = (askerIndex === dyingIndex
            ? [BasicCardName.PEACH, BasicCardName.WINE]
            : [BasicCardName.PEACH])
            .find((n) => !(asker.basicUsedThisTurn ?? []).includes(n))
        const black = asker.hand
            .filter((c) => c.category !== CardCategory.BASIC && isBlackCard(c) && !handCardBlocked(state, asker, c))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (hmName && black) {
            methods.push({ action: 'huomo', cardId: black.id, label: '活墨', cost: keepValue(black) + 10 })
        }
    }
    // 救主：失去 1 体力再弃 1 牌。亏一张牌，但能保住己方核心——主帅/主公阵亡即负，
    // 边锋阵亡还会白送对面击杀奖励 2 张（见 dying.ts）。代价是「失去体力」而不是伤害：
    // 不产生击杀者，不存在「被击杀收人头牌」，且引擎要求体力 > 1（失去后至少剩 1 点），
    // 所以别因为赵云体力低就重罚、把救主让给更贵的桃。
    if (knowsSkill(asker, 'zhaoyun_jiuzhu') && askerIndex !== dyingIndex && asker.hp > 1) {
        const cardId = lowestValueCardsWithEquip(asker, 2)
            .find((id) => {
                const c = asker.hand.find((h) => h.id === id)
                return !c || !handCardBlocked(state, asker, c)
            })
        if (cardId) {
            const card = [...asker.hand, ...equippedCards(asker)].find((c) => c.id === cardId)
            const coreDiscount = isLordRole(dying.seatRole) ? 22 : 8
            methods.push({
                action: 'jiuzhu',
                cardId,
                label: '救主',
                cost: 62 + (card ? keepValue(card) : 70) * 0.2 + (asker.hp <= 2 ? 4 : 0) - coreDiscount,
            })
        }
    }
    // 急救：回合外红色牌当桃（手牌须未被封锁，装备牌不受手牌封锁影响）
    if (knowsSkill(asker, 'huatuo_jijiu') && state.activeGeneralIndex !== askerIndex) {
        const handIds = new Set(asker.hand.map((h) => h.id))
        const red = [...asker.hand, ...equippedCards(asker)]
            .filter((c) => isRedCard(c) && !isPeach(c)
                && (!handIds.has(c.id) || !handCardBlocked(state, asker, c)))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (red) methods.push({ action: 'jijiu', cardId: red.id, label: '急救', cost: keepValue(red) + 12 })
    }
    // 诿解（郭图）：回合外弃距离 1 角色一张手牌视为桃，作为无桃时的兜底
    const weijieTarget = pickWeijieTarget(state, askerIndex, playerId)
    if (weijieTarget !== undefined) {
        methods.push({ action: 'weijie', targetIndex: weijieTarget, label: '诿解', cost: 112 })
    }
    // 赈赡：交换手牌视为桃，手上没有桃时的兜底
    const partner = pickZhenshanPartner(state, askerIndex, playerId)
    if (partner !== undefined) methods.push({ action: 'zhenshan', targetIndex: partner, label: '赈赡', cost: 106 })
    // 义烈（周处）：两张同色手牌当【桃】
    const yiliePair = pickYiliePair(state, asker, 'peach')
    if (yiliePair) {
        methods.push({
            action: 'yilie',
            cardIds: yiliePair.map((c) => c.id),
            label: '义烈',
            cost: keepValue(yiliePair[0]) + keepValue(yiliePair[1]) + 10,
        })
    }

    return methods.sort((a, b) => a.cost - b.cost)[0]
}

/**
 * 求桃的指定付款人：把当前及后续询问者都算一遍，只让最便宜的人出手。
 * 同价时先被问的人付，保证队列一定会结算出结果。
 */
export function planPeachSave(
    state: GameState,
    playerId: string,
    currentAsker: number,
    ctx: PendingContext,
): { payerIndex: number; method: SaveMethod; options: SaveOption[] } | undefined {
    const dyingIndex = ctx.dyingGeneralIndex
    if (typeof dyingIndex !== 'number') return undefined
    const dying = state.generals[dyingIndex]
    const myFaction = state.players[playerId]?.faction
    if (!dying || !myFaction || dying.faction !== myFaction) return undefined

    const queue = [currentAsker, ...(ctx.remainingAskers ?? [])]
    const options: SaveOption[] = []
    for (const index of queue) {
        const g = state.generals[index]
        if (!g?.alive || !controlsGeneral(state, playerId, g)) continue
        const method = bestSaveMethod(state, index, dyingIndex, g.playerId)
        if (method) options.push({ index, method })
    }
    if (options.length === 0) return undefined
    const payer = options.reduce((best, cur) => cur.method.cost < best.method.cost ? cur : best)
    return { payerIndex: payer.index, method: payer.method, options }
}

/**
 * 己方所有能打出无懈的角色及其可用的无懈牌。
 * 无懈是团队资源：优先让“牌最多、最便宜”的人出，而不是询问顺序里的第一个人。
 */
export function negateOptions(state: GameState, playerId: string): Array<{ index: number; g: GeneralView; cards: Card[] }> {
    const nw = state.negateWindow
    return state.generals
        .map((g, index) => ({
            index,
            g,
            cards: g.alive && controlsGeneral(state, playerId, g)
                && !(nw?.fuqiBlockedIndices ?? []).includes(index)
                ? g.hand.filter((c) => (canPlayAsNegate(g, c) || canLiuxieZhuitingNegateCard(state, g, c))
                    && !blockedByQianxiView(g, c)
                    // 鸱张（黄祖）：与结算层同一口径，被同色封锁的无懈不能报成候选
                    && !(nw && !nw.isCurrentlyNegated && chizhangBlocksCard(state, nw.trickCardId, g, c))
                    && g.jianEBlockNegateThisTurn !== true)
                : [],
        }))
        .filter((option) => option.cards.length > 0)
        .sort((a, b) => {
            const costA = Math.min(...a.cards.map((c) => keepValue(c)))
            const costB = Math.min(...b.cards.map((c) => keepValue(c)))
            return b.cards.length - a.cards.length || costA - costB || a.index - b.index
        })
}

/** 五谷丰登：先看自己的即时需求；下家是队友时留下他缺的牌，是敌人时拿走他最缺的牌 */
export function pickHarvestCard(state: GameState, selfIndex: number): Card | undefined {
    const pool = state.harvestPool ?? []
    if (pool.length <= 1) return pool[0]
    const self = state.generals[selfIndex]
    if (!self) return pool[0]
    let nextAlive: GeneralView | undefined
    for (let step = 1; step < state.generals.length; step++) {
        const g = state.generals[(selfIndex + step) % state.generals.length]
        if (g?.alive) { nextAlive = g; break }
    }
    const nextAlly = !!nextAlive && nextAlive.faction === self.faction
    // 五谷按座次依次选牌，下家会拿走剩余牌里对他最有价值的一张；
    // 所以本家选哪张，要连同“下家最终能拿到什么”一起算总账。
    const scored = pool.map((card) => {
        const ownValue = keepValue(card, self)
        const rest = pool.filter((c) => c.id !== card.id)
        const nextBest = nextAlive && rest.length > 0
            ? Math.max(...rest.map((c) => keepValue(c, nextAlive)))
            : 0
        const value = ownValue + (nextAlly ? nextBest : -nextBest)
        // 总账接近时，把队友更需要的那张留给他。
        const ownNeed = cardNeedScore(self, card)
        const leftNeed = nextAlive && rest.length > 0
            ? Math.max(...rest.map((c) => cardNeedScore(nextAlive, c)))
            : 0
        const tieBreak = nextAlly ? leftNeed - ownNeed : 0
        return { card, value, tieBreak }
    })
    return scored.sort((a, b) => b.value - a.value || b.tieBreak - a.tieBreak)[0]?.card ?? pool[0]
}

/** 空城且空手：此时给他牌/让他摸牌会亲手拆掉防线 */
export function isKongchengEmpty(g: GeneralView): boolean {
    return knowsSkill(g, 'zhugeliang_kongcheng') && g.hand.length === 0
}

/**
 * 弘援的受援者：摸牌版只帮队友（空手空城除外），给牌版同理；
 * 给牌版没有可给队友时，可以给“空手空城”的敌人，顺手破掉他的空城。
 */
/**
 * 缔盟 / 界缔盟的目标：弃置数等于两名目标手牌数之差，不能超过自己的手牌数；
 * 方向固定为“把手牌少的一方换成手牌多的一方”，差值为 0 时没有收益。
 */
/** 手牌保留价值合计；预览牌（无 name）等非真牌跳过，避免误计分。 */
function handKeepValue(hand: unknown[]): number {
    let total = 0
    for (const raw of hand) {
        const card = raw as Card | undefined
        if (!card || card.name === undefined) continue
        total += keepValue(card)
    }
    return total
}

export function pickDimengPair(
    allies: { g: { hand: unknown[] }; index: number }[],
    enemies: { g: { hand: unknown[] }; index: number }[],
    self: number,
    handCount: number,
): { ally: number; foe: number } | undefined {
    let best: { ally: number; foe: number; x: number; q: number } | undefined
    for (const al of allies) {
        if (al.index === self) continue
        for (const fo of enemies) {
            const x = fo.g.hand.length - al.g.hand.length
            if (x <= 0 || x > handCount) continue
            // 换牌后队友拿到敌人手牌：敌人牌质越高、队友手牌越差，净收益越大；
            // 手牌数差并列时按此牌质差 tie-break，仍相同则保持座次先后。
            const q = handKeepValue(fo.g.hand) - handKeepValue(al.g.hand)
            if (!best || x > best.x || (x === best.x && q > best.q)) {
                best = { ally: al.index, foe: fo.index, x, q }
            }
        }
    }
    return best ? { ally: best.ally, foe: best.foe } : undefined
}

export function hongyuanPicks(
    state: GameState, playerId: string, candidates: number[], give: boolean,
): number[] {
    const valid = candidates.filter((i) => state.generals[i]?.alive)
    const need = (i: number): number => {
        const g = state.generals[i]
        return (isLordRole(g.seatRole) ? 10 : 0)
            + Math.max(0, 3 - g.hand.length) * 6
            + Math.max(0, g.maxHp - g.hp) * 4
    }
    const allies = valid
        .filter((i) => !isEnemy(state, state.generals[i], playerId) && !isKongchengEmpty(state.generals[i]))
        .sort((a, b) => need(b) - need(a) || a - b)
        .slice(0, 2)
    if (!give) return allies
    // 给牌版：队友不够两人时，可以用一张牌破掉敌方空手的空城
    if (allies.length >= 2) return allies
    const sabotage = valid
        .filter((i) => isEnemy(state, state.generals[i], playerId) && isKongchengEmpty(state.generals[i]))
        .slice(0, 2 - allies.length)
    return [...allies, ...sabotage]
}

/** 弘援（少摸一张）是否值得发动：至少要有一名能正常受益的队友，两张才净赚 */
export function hongyuanDrawWorth(state: GameState, playerId: string, selfIndex: number): number {
    return state.generals.filter((g, i) =>
        i !== selfIndex && g.alive && !isEnemy(state, g, playerId) && !isKongchengEmpty(g)).length
}

/**
 * 弘援（诸葛瑾）是否发动：
 * - 己方 3 人以上：把一张牌让给队友，只要还有能正常受益的队友就发动；
 * - 己方仅 2 人：少摸一张换队友摸一张，只有另一名队友的用牌能力强于自己（把牌交给更会用牌的人）才发动；
 * - 受益者为 0（只剩空手空城队友）时不发动，否则白白少摸一张。
 * 用牌能力强弱取嘲讽表的 `hand` 系数：用牌型武将更高。
 */
export function hongyuanShouldActivate(state: GameState, playerId: string, selfIndex: number): boolean {
    const self = state.generals[selfIndex]
    if (!self?.alive) return false
    const eligible = state.generals.filter((g, i) =>
        i !== selfIndex && g.alive && !isEnemy(state, g, playerId) && !isKongchengEmpty(g))
    if (eligible.length === 0) return false
    const ownAlive = state.generals.filter((g) => g.alive && !isEnemy(state, g, playerId)).length
    if (ownAlive >= 3) return true
    if (ownAlive < 2) return false
    const selfAbility = tauntPresetOf(self.generalId).hand
    return eligible.some((g) => tauntPresetOf(g.generalId).hand > selfAbility)
}

/**
 * 反馈（司马懿/藏器）对队友发动时只拿真正需要的牌：
 * - 缺防御牌：没有【闪】时优先拿【闪】；连【酒】也没有（完全没有防御牌）时也可以拿【酒】；
 * - 杀多缺连弩：手里有至少两张【杀】且没有【诸葛连弩】时，拿队友的【诸葛连弩】。
 * 其余情况返回 undefined，让确认阶段放弃，避免为了拿牌而拆队友。
 */
export function pickFankuiTransferCardId(
    state: GameState,
    selfIndex: number,
    sourceIndex: number,
): string | undefined {
    const self = state.generals[selfIndex]
    const source = state.generals[sourceIndex]
    if (!self?.alive || !source?.alive || sourceIndex === selfIndex) return undefined
    const pool = [
        ...source.hand,
        ...Object.values(source.equip).filter((c): c is Card => !!c),
    ]
    if (pool.length === 0) return undefined
    const hasDodge = self.hand.some(isDodgeCard)
    const hasWine = self.hand.some((c) => c.name === BasicCardName.WINE)
    const hasCrossbow = aiHasWeapon(state, self, EquipmentCardName.CROSSBOW)
        || self.hand.some((c) => c.name === EquipmentCardName.CROSSBOW)
    const slashCount = self.hand.filter(isSlashCard).length
    const score = (card: Card): number => {
        let value = 0
        if (!hasDodge && isDodgeCard(card)) value = Math.max(value, 30)
        if (!hasDodge && !hasWine && card.name === BasicCardName.WINE) value = Math.max(value, 25)
        if (slashCount >= 2 && !hasCrossbow && card.name === EquipmentCardName.CROSSBOW) {
            value = Math.max(value, 8 + Math.min(4, slashCount))
        }
        return value
    }
    const best = pool
        .map((card) => ({ card, value: score(card) }))
        .filter((entry) => entry.value > 0)
        .sort((a, b) => b.value - a.value
            || keepValue(b.card) - keepValue(a.card)
            || a.card.id.localeCompare(b.card.id))[0]
    return best?.card.id
}

/** 群体锦囊的响应牌（用于判断卖血收益） */
export function aoeSourceCard(state: GameState, ctx: PendingContext): Card | undefined {
    const id = ctx.sourceCardId
    if (!id) return undefined
    for (const g of state.generals) {
        const inHand = g.hand.find((c) => c.id === id)
        if (inHand) return inHand
        const inEquip = Object.values(g.equip).find((c): c is Card => !!c && c.id === id)
        if (inEquip) return inEquip
    }
    return state.discard.find((c) => c.id === id)
}

/** 卖血将是否宁可硬吃 1 点 AOE 伤害：只有体力安全时才换收益 */
export function takeAoeDamageByChoice(state: GameState, targetIndex: number, ctx: PendingContext): boolean {
    const g = state.generals[targetIndex]
    if (!g?.alive || g.hp <= 2) return false
    const sourceIndex = ctx.sourceGeneralIndex ?? ctx.attackerGeneralIndex ?? -1
    const source = sourceIndex >= 0 ? state.generals[sourceIndex] : undefined
    return damageSeverity(g, { state, source, card: aoeSourceCard(state, ctx) }) < 9
}

/** 仅为一张群体锦囊交出最后的手牌是否值得：只有关键防御牌才留 */
export function holdsLastHandForAoe(state: GameState, targetIndex: number, cardId: string): boolean {
    const g = state.generals[targetIndex]
    if (!g || g.hand.length !== 1) return false
    const only = g.hand[0]
    return only.id === cardId && keepValue(only, g) >= 70
}


/** 激将：敌方目标价值（给忠臣选杀谁用；与 slashTargetValue 口径保持一致的关键项） */
export function jijiangVictimScore(state: GameState, allyIndex: number, ownerIndex: number, victimIndex: number, slash: Card): number {
    const victim = state.generals[victimIndex]
    const ally = state.generals[allyIndex]
    if (!victim?.alive || !ally || victimIndex === allyIndex) return -Infinity
    if (victim.faction === ally.faction) return -Infinity
    const dmg = slashDamageAgainst(state, ally, victim, slash)
    let score = slashTargetValue(state, victim, slash, dmg)
    score += Math.min(dmg, 2) * 20
    score += sunceSlashColorBonus(state, allyIndex, victimIndex, slash)
    return score
}

/** 激将：忠臣是否出杀以及杀谁；没有值得的敌方目标就返回 undefined（应 skip） */
export function jijiangVictimChoice(
    state: GameState, allyIndex: number, ownerIndex: number, slashId?: string,
): number | undefined {
    const ally = state.generals[allyIndex]
    const owner = state.generals[ownerIndex]
    if (!ally?.alive || !owner?.alive || kingdomOf(ally) !== 'shu') return undefined
    const slash = (slashId ? ally.hand.find((c) => c.id === slashId && isSlashCard(c)) : undefined)
        ?? [...ally.hand].filter((c) => isSlashCard(c)).sort((a, b) => keepValue(a) - keepValue(b))[0]
    if (!slash) return undefined
    let best: { index: number; score: number } | undefined
    for (let i = 0; i < state.generals.length; i++) {
        const victim = state.generals[i]
        if (!victim?.alive || i === allyIndex) continue
        if (!getAttackRange(ally, victim, state.generals).inRange) continue
        const score = jijiangVictimScore(state, allyIndex, ownerIndex, i, slash)
        if (!Number.isFinite(score) || score <= -50) continue
        if (!best || score > best.score) best = { index: i, score }
    }
    return best?.index
}

/** 激将：主公选哪个有【杀】的蜀势力忠臣，出杀收益最大 */
export function jijiangOwnerChoice(state: GameState, ownerIndex: number): number | undefined {
    const owner = state.generals[ownerIndex]
    if (!owner?.alive) return undefined
    let best: { index: number; score: number } | undefined
    for (let i = 0; i < state.generals.length; i++) {
        const ally = state.generals[i]
        if (!ally?.alive || i === ownerIndex) continue
        if (kingdomOf(ally) !== 'shu') continue
        if (!ally.hand.some((c) => isSlashCard(c))) continue
        const victimIndex = jijiangVictimChoice(state, i, ownerIndex)
        if (victimIndex === undefined) continue
        const slash = [...ally.hand].filter((c) => isSlashCard(c)).sort((a, b) => keepValue(a) - keepValue(b))[0]!
        const score = jijiangVictimScore(state, i, ownerIndex, victimIndex, slash)
        if (!best || score > best.score) best = { index: i, score }
    }
    return best?.index
}

 /**
 * 刚烈卖血期望值是否值得吃这一下（基础/竞共用同一道闸）：
 * - 血线：2 血无狮子不硬吃；
 * - 判定（基础版）：剩余牌堆红桃占比过高时非♥大概率落空，不吃；
 * - 收益：来源空手（判定成后被迫受 1 伤）、或无闪且残血，反伤打得到人；
 *   来源牌厚又有防时刚烈多半只拆便宜牌，自己又不是满血就不吃。
 */
function ganglieDeclineWorth(
    state: GameState, self: GeneralView, source: GeneralView, variant: 'basic' | 'jing',
): boolean {
    if (self.hp <= 1) return false
    if (self.hp === 2 && !aiHasArmor(state, self, EquipmentCardName.SILVER_LION)) return false
    const deck = state.deck
    if (deck.length === 0) return false
    if (variant === 'basic') {
        const heartRatio = deck.filter((c) => c.suit === CardSuit.HEART).length / deck.length
        if (heartRatio >= 0.6) return false
    }
    const sourceCards = source.hand.length + equippedCards(source).length
    const sourceHasDodge = source.hand.some((c) => isDodge(c))
    if (sourceCards <= 1) return true
    if (!sourceHasDodge && source.hp <= 2) return true
    if (sourceCards >= 4 && sourceHasDodge) return false
    return self.hp >= 3
}

/**
 * 卖血主动放弃响应：曹操（奸雄拿高价值牌）、夏侯惇（刚烈反伤）面对敌方伤害牌时，
 * 在体力安全且响应牌有代价的前提下，宁可吃伤害换技能收益。
 */
export function intentionalDamageDecline(
    state: GameState, targetIndex: number, sourceIndex: number, card: Card | undefined,
): boolean {
    const self = state.generals[targetIndex]
    if (!self?.alive || self.hp <= 1) return false
    const source = sourceIndex >= 0 ? state.generals[sourceIndex] : undefined
    if (!source?.alive || source.faction === self.faction) return false
    const safe = self.hp >= 2 && (self.hp > 2 || aiHasArmor(state, self, EquipmentCardName.SILVER_LION))
    if (!safe) return false
    if (knowsSkill(self, 'caocao_jianxiong') || knowsSkill(self, 'caocao_jie_jianxiong')) {
        if (card && keepValue(card, self) >= 74) return true
    }
    if (knowsSkill(self, 'xiahoudun_ganglie')) {
        if (ganglieDeclineWorth(state, self, source, 'basic')) return true
    }
    if (knowsSkill(self, 'xiahoudun_jing_ganglie')) {
        if (ganglieDeclineWorth(state, self, source, 'jing')) return true
    }
    return false
}

/**
 * 动虚（族陈泰）阳形态：从自己装备区挑一张牌移给其他角色，并选目标。
 * 攻略口径：优先给队友挂装备（空槽/弱槽提升最大），其次替换敌人更强的装备降级；
 * 尽量保留自己的武器（影响攻击范围）与高价值装备。
 */
export function chooseDongxuYangMove(
    state: GameState,
    ownerIndex: number,
    playerId: string,
): { cardId: string; targetIndex: number } | null {
    const owner = state.generals[ownerIndex]
    if (!owner?.alive) return null
    const targets = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== ownerIndex)
    const equips = (Object.values(EquipSlot) as EquipSlot[])
        .map((slot) => ({ slot, card: owner.equip[slot] }))
        .filter((e): e is { slot: EquipSlot; card: Card } => !!e.card)
    if (targets.length === 0 || equips.length === 0) return null
    let best: { cardId: string; targetIndex: number; score: number } | null = null
    for (const { slot, card } of equips) {
        const cardVal = keepValue(card, owner)
        for (const { g: target, i: targetIndex } of targets) {
            const ally = !isEnemy(state, target, playerId)
            const replaced = target.equip[slot]
            const replacedVal = replaced ? keepValue(replaced, target) : 0
            let score = 0
            if (ally) {
                if (!replaced) score += cardVal * 0.75 + 16
                else if (cardVal > replacedVal) score += (cardVal - replacedVal) * 0.75
                else score -= (replacedVal - cardVal) * 0.5 + 8
                if (slot === EquipSlot.WEAPON && target.hand.some(isSlashCard)) score += 4
            } else {
                if (replaced && replacedVal > cardVal) score += (replacedVal - cardVal) * 0.8 + 6
                else score -= cardVal * 0.8 + 18
            }
            // 自己失去装备的成本：武器影响攻击范围，尽量不动
            score -= cardVal * 0.25
            if (slot === EquipSlot.WEAPON) score -= 4
            if (!best || score > best.score) best = { cardId: card.id, targetIndex, score }
        }
    }
    return best ? { cardId: best.cardId, targetIndex: best.targetIndex } : null
}

/**
 * 单牌置顶类技能的「下家」判定：当前角色（selfIndex）之后按座次的下一个存活角色。
 * 牌堆顶的牌通常由下家摸到，所以置顶类取舍按「下家是队友给好牌、下家是敌人给废牌」走。
 * 只有自己存活时返回自己。
 */
export function nextDrawerIndex(state: GameState, selfIndex: number): number {
    const n = state.generals.length
    for (let step = 1; step <= n; step++) {
        const j = ((selfIndex + step) % n + n) % n
        if (state.generals[j]?.alive) return j
    }
    return selfIndex
}

/** 牌堆顶的牌是否会落到「自己或队友」手里（单牌置顶类 AI 的取舍开关） */
export function deckTopGoesToFriend(state: GameState, selfIndex: number, playerId: string): boolean {
    const j = nextDrawerIndex(state, selfIndex)
    const g = state.generals[j]
    if (!g || j === selfIndex) return true
    return !isEnemy(state, g, playerId)
}
