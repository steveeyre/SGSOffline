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
import { currentRound } from './game-actions/base'
import { chizhangBlocksCard, xiahuiLocksCard } from './game-actions/legal-gates'
import { wanshaSpApplies, wanshaSpConvertsCard } from './game-actions/jiaxu-sp-skills'
import { hasRole, rolesOf, synergyWeight } from './general-meta'
import { positionScore, type TagSlot } from './position-score'
import { enemyRankScore, equipmentScore, type Tempo } from './ai-policy'
import { threatLevel } from './ai-taunt'
import { isBlackCard, canPlayAsNegate } from './card-utils'
import { damageSeverity } from './ai-damage'
import { chainSplashValue, predictSlash, slashDamageAgainst, slashNature } from './ai-forecast'
import { handDodgeChance } from './ai-memory'
import { getAttackRange } from './game-state'
import { getGeneralById } from './generals'
import { damageBackfire, cardNeedScore } from './ai-synergy'
import { isLordRole } from './lord-role'
import { generalHasSkillMaybe as knowsSkill } from './skill-state'
import { keepValue } from './ai-keep-context'
import { pickYijiReceiver } from './general-playbook'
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

/**
 * 阵容缺口：主帅（辅助/盾）一席、边锋（输出/核心）两席，
 * 缺哪个位置就补哪个位置，凑齐后同定位继续堆叠边际收益递减。
 */
export function compositionBonus(generalId: string, myPicked: GeneralDefinition[]): number {
    if (myPicked.length === 0) return 0
    const owned = myPicked.map((g) => rolesOf(g.id))
    const damageCount = owned.filter((roles) => roles.includes('damage') || roles.includes('core')).length
    const supportCount = owned.filter((roles) => roles.includes('support') || roles.includes('tank')).length
    const canDamage = hasRole(generalId, 'damage') || hasRole(generalId, 'core')
    const canSupport = hasRole(generalId, 'support') || hasRole(generalId, 'tank')
    const bonus = Math.max(damageCount < 2 && canDamage ? 14 : 0, supportCount < 1 && canSupport ? 14 : 0)
    const overlap = rolesOf(generalId).filter((role) => owned.some((roles) => roles.includes(role))).length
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
    return enemyRankScore(g, { threat: threatLevel(state, g) })
}

/**
 * 出【杀】的目标价值：无手牌几乎必中、可斩杀优先，再叠加威胁分。
 * 黑色【杀】对仁王盾无效，直接压到最低。
 */
export function slashTargetValue(
    state: GameState, g: GeneralView, slash?: Card, damage = 1, ignoresArmor = false,
): number {
    if (slash && !ignoresArmor && g.equip.armor?.name === EquipmentCardName.NIOH_SHIELD
        && isBlackCard(slash)) return -100
    let score = enemyTargetScore(state, g)
    if (g.hand.length === 0) score += 35
    else if (g.hand.length === 1) score += 8
    // 一击必杀优先：主帅倒地直接赢，边锋倒地有击杀奖励（摸2张），
    // 价值高于继续压一个血还厚的目标
    if (g.hp <= damage) score += isLordRole(g.seatRole) ? 70 : 50
    else if (g.hp === 2) score += 10
    if (g.equip.armor?.name === EquipmentCardName.EIGHT_TRIGRAMS) score -= 5
    if (g.hp > damage) {
        // 卖血将的“这一下未必是损失”模型（原 appetite 分支）从没有 A/B 证据，已删除；
        // 仍按 backfire 口径扣分
        score -= damageBackfire(g)
    }
    // 属性【杀】命中横置目标会把同点数伤害传导给所有横置角色，按敌我净收益加权
    if (slash && g.chained && damage > 0) {
        const source = state.generals[state.activeGeneralIndex]
        score += chainSplashValue(state, source, state.generals.indexOf(g), damage, slashNature(slash)) * 0.6
    }
    return score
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
        targetArmor: foes.some((x) => !!x.equip.armor),
        targetHorse: foes.some((x) => !!(x.equip.plus_horse || x.equip.minus_horse)),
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

/** 敌方按威胁降序；传入集火目标时给它加权，避免伤害摊薄 */
export function rankEnemies(state: GameState, playerId: string, focusIndex = -1) {
    const value = (e: { g: GeneralView; index: number }) =>
        enemyRankScore(e.g, {
            threat: threatLevel(state, e.g),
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

/** 謇谔（陆凯）②：本回合不能再成为牌的目标（AI 侧的目标过滤） */
export function immuneToCardsView(g: GeneralView): boolean {
    return g.jianEImmuneThisTurn === true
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
    if (!g.qianxiColor || c.suit === CardSuit.NONE) return false
    const isRed = c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
    return (g.qianxiColor === 'red') === isRed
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
    const unusable = (c: Card) => blockedByQianxiView(g, c) || wanshaSpConvertsCard(state, g, c)
        || xiahuiLocksCard(g, c) || chizhangBlocksCard(state, attackCardId, g, c)
    const dodge = pool.find((c) => isDodge(c) && !unusable(c))
    if (dodge) return dodge.id
    // 倾国：黑色手牌当闪
    if (knowsSkill(g, 'zhenji_qingguo')) {
        const black = [...pool].filter((c) => isBlackCard(c) && !unusable(c)).sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (black) return black.id
    }
    // 龙胆：普通【杀】当闪（火杀/雷杀不可）
    if (knowsSkill(g, 'zhaoyun_longdan')) {
        const slash = [...pool]
            .filter((c) => c.name === BasicCardName.ATTACK && !unusable(c))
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

/** 瑰杰（田丰）：挑两张最便宜的同色手牌当【闪】（没有每轮限次，只看有没有两张同色） */
export function pickGuijiePair(g: GeneralView | undefined): Card[] | undefined {
    if (!g?.alive || !knowsSkill(g, 'tianfeng_guijie')) return undefined
    const usable = (c: Card) => !blockedByQianxiView(g, c)
    const reds = g.hand.filter((c) => isRedCard(c) && usable(c)).sort((a, b) => keepValue(a) - keepValue(b))
    const blacks = g.hand.filter((c) => isBlackCard(c) && usable(c)).sort((a, b) => keepValue(a) - keepValue(b))
    const pairs = [reds, blacks]
        .filter((arr) => arr.length >= 2)
        .map((arr) => [arr[0], arr[1]])
        .sort((a, b) => (keepValue(a[0]) + keepValue(a[1])) - (keepValue(b[0]) + keepValue(b[1])))
    return pairs[0]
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
    const usable = (c: Card) => !blockedByQianxiView(g, c)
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

/** 找一张可当【杀】用的牌（含龙胆 / 武圣转换） */
export function pickSlash(state: GameState, index: number): string | undefined {
    const g = state.generals[index]
    if (!g) return undefined
    // 穆穆（孙鲁育）②：本阶段不能使用或打出【杀】，任何转化出口一并封死
    if (g.mumuNoSlashPhase) return undefined
    // 黠慧（董白）：带标记的黑牌在体力值减少前不能打出（含龙胆/武圣这些转化出口）
    const unusable = (c: Card) => blockedByQianxiView(g, c) || xiahuiLocksCard(g, c)
    const slash = g.hand.find((c) => isSlash(c) && !unusable(c))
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

/** 遗计（郭嘉）给牌：按“这两张牌对谁最有用”选人，而不是只看谁手牌少 */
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
    if (cards.length === 0) return pickYijiReceiver(state.generals, selfIndex, faction)
    const receivers = state.generals
        .map((g, index) => ({ g, index }))
        .filter(({ g }) => g.alive && g.faction === faction)
    const value = ({ g, index }: { g: GeneralView; index: number }) =>
        cards.reduce((sum, card) => sum + cardNeedScore(g, card), 0) / cards.length +
        (index === selfIndex ? -6 : 0)
    const best = receivers.sort((a, b) => value(b) - value(a) || a.index - b.index)[0]
    return best ? best.index : -1
}

/** 赈赡（界全琮）：可交换手牌的最优对象（己方手牌最少者优先，其次敌方手牌最少者） */
export function pickZhenshanPartner(state: GameState, selfIdx: number, playerId: string): number | undefined {
    const self = state.generals[selfIdx]
    if (!self || !knowsSkill(self, 'quancong_zhenshan')) return undefined
    if (self.zhenshanFreeSeat !== state.activeGeneralIndex && self.zhenshanUseTurn === state.turnSerial) return undefined
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx && g.hand.length < self.hand.length)
        .sort((a, b) => {
            const ea = isEnemy(state, a.g, playerId) ? 1 : 0
            const eb = isEnemy(state, b.g, playerId) ? 1 : 0
            return ea - eb || a.g.hand.length - b.g.hand.length
        })
    return candidates[0]?.i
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
    const enemy = others.find(({ g }) => isEnemy(state, g, playerId))
    return (enemy ?? others[0])?.index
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
    const slashes = asker.hand.filter((c) => isSlash(c) && !xiahuiLocksCard(asker, c))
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
                damage: wineDamage,
                ignoresArmor: asker.equip.weapon?.name === EquipmentCardName.QINGGANG_SWORD,
                dodgeChance,
            }).hitChance
            if (hit >= 0.99) return 112
        }
    }
    return 46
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
    const peaches = asker.hand.filter(isPeach)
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
    // 黠慧的黑酒不能打出，别拿它去凑自救（引擎会整张拒绝）。
    if (askerIndex === dyingIndex) {
        const wine = asker.hand.find((c) => c.name === BasicCardName.WINE && !xiahuiLocksCard(asker, c))
        if (wine) {
            const cost = peaches.length > 0 ? wineKeepCost(state, asker, playerId) : 46
            methods.push({ action: 'peach', cardId: wine.id, label: '酒', cost })
        }
    }
    // 龙魂（神赵云）：红桃当桃，保留价值高于桃的红桃才轮得到它
    if (knowsSkill(asker, 'zhaoyun_shen_longhun')) {
        const heart = asker.hand
            .filter((c) => c.suit === CardSuit.HEART && !isPeach(c) && c.name !== BasicCardName.WINE
                && !xiahuiLocksCard(asker, c))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (heart) methods.push({ action: 'peach', cardId: heart.id, label: '龙魂', cost: keepValue(heart) + 10 })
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
            .filter((c) => c.category !== CardCategory.BASIC && isBlackCard(c) && !xiahuiLocksCard(asker, c))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (hmName && black) {
            methods.push({ action: 'huomo', cardId: black.id, label: '活墨', cost: keepValue(black) + 10 })
        }
    }
    // 救主：失去 1 体力再弃 1 牌；体力见底时这一下可能把自己送进濒死
    if (knowsSkill(asker, 'zhaoyun_jiuzhu') && askerIndex !== dyingIndex && asker.hp > 1) {
        const cardId = lowestValueCardsWithEquip(asker, 2)
            .find((id) => {
                const c = asker.hand.find((h) => h.id === id)
                return !c || !xiahuiLocksCard(asker, c)
            })
        if (cardId) {
            const card = [...asker.hand, ...equippedCards(asker)].find((c) => c.id === cardId)
            methods.push({
                action: 'jiuzhu',
                cardId,
                label: '救主',
                cost: 74 + (card ? keepValue(card) : 70) * 0.25 + (asker.hp <= 2 ? 16 : 0),
            })
        }
    }
    // 急救：回合外红色牌当桃
    if (knowsSkill(asker, 'huatuo_jijiu') && state.activeGeneralIndex !== askerIndex) {
        const red = [...asker.hand, ...equippedCards(asker)]
            .filter((c) => isRedCard(c) && !isPeach(c))
            .sort((a, b) => keepValue(a) - keepValue(b))[0]
        if (red) methods.push({ action: 'jijiu', cardId: red.id, label: '急救', cost: keepValue(red) + 12 })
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
        if (!g?.alive || g.playerId !== playerId) continue
        const method = bestSaveMethod(state, index, dyingIndex, playerId)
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
    return state.generals
        .map((g, index) => ({
            index,
            g,
            cards: g.alive && g.playerId === playerId
                && !(state.negateWindow?.fuqiBlockedIndices ?? []).includes(index)
                ? g.hand.filter((c) => canPlayAsNegate(g, c) && !blockedByQianxiView(g, c)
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
export function pickDimengPair(
    allies: { g: { hand: unknown[] }; index: number }[],
    enemies: { g: { hand: unknown[] }; index: number }[],
    self: number,
    handCount: number,
): { ally: number; foe: number } | undefined {
    let best: { ally: number; foe: number; x: number } | undefined
    for (const al of allies) {
        if (al.index === self) continue
        for (const fo of enemies) {
            const x = fo.g.hand.length - al.g.hand.length
            if (x <= 0 || x > handCount) continue
            if (!best || x > best.x) best = { ally: al.index, foe: fo.index, x }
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
