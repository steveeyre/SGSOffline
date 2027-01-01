/**
 * 预测层：一次出牌的期望结果、对手关键牌的持有概率、双方剩余行动数。
 * 全部基于公开信息（手牌数、装备、体力、日志）与牌堆比例做估计。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, EquipmentCardName, GameMode, GameState, SeatRole, TrickCardName,
} from 'sgsoffline-shared'
import { getGeneralById, skillMatches } from './generals'
import { getAttackRange } from './game-state'
import { generalHasSkill as hasSkill } from './skill-state'
import { atMostChance, DECK_SIZE, deckMetaOf, KEY_CARD_COUNTS } from './deck-meta'
import { guessHand, poolView, teamResource } from './ai-memory'
import { damageSeverity, damageTriggerValue, effectiveDamage, type DamageNature } from './ai-damage'
import { slashDamageBonus } from './general-playbook'
import { armorIgnoredByHook } from './game-actions/damage-hooks'
import { currentRound, hasWeimu, xianzhenIgnoresArmor } from './game-actions/base'
import { experimentOn, noteExperiment } from './ai-variant'
import { focusMargin } from './ai-taunt'
import { isBlackCard, isSlashCard } from './card-utils'
import { isLordRole } from './lord-role'
import {
    aiArmorName, aiHasArmor, aiHasBaguaArmor, aiHasWeapon, aiWeaponHolder, aiWeaponName,
} from './ai-equip'

export type GeneralView = GameState['generals'][number]

const DODGE_RATE = KEY_CARD_COUNTS.dodge / DECK_SIZE

/** n 张未知牌里至少有一张指定牌的概率 */
function atLeastOne(rate: number, count: number): number {
    if (count <= 0) return 0
    return 1 - Math.pow(1 - rate, count)
}

/** 己方全部手牌 + 本大回合还剩几次行动 */
export interface TeamView {
    slashes: number
    dodges: number
    peaches: number
    negates: number
    ourRemainingTurns: number
    enemyRemainingTurns: number
}

export function teamView(state: GameState, playerId: string): TeamView {
    const faction = state.players[playerId]?.faction
    const ours = state.generals.filter((g) => g.alive && g.faction === faction)
    const theirs = state.generals.filter((g) => g.alive && g.faction !== faction)
    const count = (pred: (c: Card) => boolean) =>
        ours.reduce((sum, g) => sum + g.hand.filter(pred).length, 0)
    return {
        slashes: count((c) => isSlashCard(c)),
        dodges: count((c) => c.category === CardCategory.BASIC && c.name === BasicCardName.DODGE),
        peaches: count((c) => c.category === CardCategory.BASIC && c.name === BasicCardName.PEACH),
        negates: count((c) => c.name === TrickCardName.NEGATE),
        ourRemainingTurns: ours.filter((g) => !g.hasActed).length,
        enemyRemainingTurns: theirs.filter((g) => !g.hasActed).length,
    }
}

export interface DoomedFlankInfo {
    targetIndex: number
    doomed: boolean
    /** 目标下次行动前会行动的敌方下标 */
    upcomingEnemies: number[]
    /** 预计伤害：已知/期望【杀】扣掉目标一张【闪】后的命中 + 下回合摸牌与伤害锦囊期望 */
    incomingDamage: number
    /** 目标体力 + 己方已知【桃】 + 目标手中【酒】（目标能撑住的伤害上限） */
    capacity: number
    slashAttempts: number
    dodgeCards: number
    rescuePeaches: number
}

/**
 * 统率三军（3v3）里己方边锋是否在下次行动前必死。
 *
 * 口径：把所有会在目标下次行动前出手的敌人**合起来**算——已知/期望【杀】次数
 * （受诸葛连弩/咆哮次数上限与【乐】影响）减去目标手里的【闪】只扣一次，再加上
 * 这些敌人下回合摸牌的【杀】期望与伤害锦囊期望。体力 + 己方已知【桃】 +
 * 目标自己的【酒】撑不住这份伤害时，目标就属于「必死且无行动价值」，
 * 可以主动收掉，拿击杀奖励（摸 2 张）并避免敌方收掉后摸牌。
 * 非统率三军模式、非己方边锋、主帅或没有后续敌人时返回 null。
 */
export function doomedFlankInfo(
    state: GameState,
    playerId: string,
    targetIndex: number,
): DoomedFlankInfo | null {
    if (state.mode !== GameMode.CLASSIC) return null
    const target = state.generals[targetIndex]
    const playerFaction = state.players[playerId]?.faction
    if (!target?.alive || target.seatRole === SeatRole.COMMANDER) return null
    if (!playerFaction || target.faction !== playerFaction) return null
    const hasCommander = (faction: string) => state.generals.some(
        (g) => g.alive && g.faction === faction && g.seatRole === SeatRole.COMMANDER,
    )
    if (!hasCommander(target.faction)
        || !state.generals.some((g) => g.alive && g.faction !== target.faction && g.seatRole === SeatRole.COMMANDER)) {
        return null
    }
    const upcomingEnemies = state.generals
        .map((g, index) => ({ g, index }))
        .filter(({ g }) => g.alive && g.faction !== target.faction && (target.hasActed || !g.hasActed))
        .map(({ index }) => index)
    if (upcomingEnemies.length === 0) return null
    const meta = deckMetaOf(state)
    const size = Math.max(1, meta.size)
    const targetGuess = guessHand(state, playerId, targetIndex)
    const dodgeCards = targetGuess.known.filter(
        (c) => c.category === CardCategory.BASIC && c.name === BasicCardName.DODGE,
    ).length
    const armor = aiArmorName(state, target)
    const hitFactor = armor === EquipmentCardName.VINE ? 0
        : armor === EquipmentCardName.EIGHT_TRIGRAMS ? 0.5 : 1
    const trickRate = (meta.counts.duel + meta.counts.fire_attack
        + meta.counts.barbarians + meta.counts.arrows) / size
    let slashAttempts = 0
    let slashDamage = 0
    let trickDamage = 0
    let wineDamage = 0
    for (const enemyIndex of upcomingEnemies) {
        const enemy = state.generals[enemyIndex]
        if (!enemy?.alive) continue
        const reaches = getAttackRange(enemy, target, state.generals).inRange
        if (!reaches) continue
        const guess = guessHand(state, playerId, enemyIndex)
        const crossbow = aiHasWeapon(state, enemy, EquipmentCardName.CROSSBOW)
        const paoxiao = hasSkill(enemy, 'zhangfei_paoxiao')
        const unlimitedCap = state.skillLimitRule === 'limited' ? 5 : 99
        const slashCap = paoxiao ? unlimitedCap
            : crossbow ? (state.weaponEnhance === true ? Math.max(1, enemy.maxHp) : unlimitedCap)
            : 1
        const overindulged = enemy.judgeZone.some((c) => c.name === TrickCardName.OVERINDULGENCE)
        const shortSupplied = enemy.judgeZone.some((c) => c.name === TrickCardName.SUPPLY_SHORTAGE)
        const playScale = overindulged ? 0.25 : 1
        const drawScale = playScale * (shortSupplied ? 0 : 1)
        let handAttempts = Math.min(guess.expected.slash, slashCap)
        if (enemy.hand.length > 0 && (hasSkill(enemy, 'zhurong_changbiao')
            || hasSkill(enemy, 'liufeng_qinling'))) {
            handAttempts = Math.min(slashCap, Math.max(handAttempts, 1))
        }
        if (hasSkill(enemy, 'taishici_tianyi') && enemy.hand.length > 0 && target.hand.length > 0) {
            handAttempts = Math.min(slashCap, handAttempts + 0.5)
        }
        const drawAttempts = 2 * (meta.counts.slash / size)
        const attempts = handAttempts * playScale + drawAttempts * drawScale
        const perHit = 1 + slashDamageBonus(state, enemy, target, 'future').amount
            + (hasSkill(enemy, 'xuchu_jie_luoyi') && !enemy.luoyiActive ? 1 : 0)
        slashAttempts += attempts
        slashDamage += attempts * perHit
        trickDamage += 2 * trickRate * 0.5 * drawScale
        // 【酒】只加成第一张杀；手里未知牌才可能有
        wineDamage += Math.min(1, attempts) * guess.atLeastOneKey('wine')
    }
    const hits = Math.max(0, slashAttempts - dodgeCards)
    const avgHit = slashAttempts > 0 ? slashDamage / slashAttempts : 1
    const incomingDamage = hits * avgHit * hitFactor + trickDamage + wineDamage
    const rescuePeaches = teamView(state, playerId).peaches
    const ownWines = target.hand.filter(
        (c) => c.category === CardCategory.BASIC && c.name === BasicCardName.WINE,
    ).length
    const capacity = Math.max(0, target.hp) + rescuePeaches + ownWines
    return {
        targetIndex,
        doomed: incomingDamage >= capacity - 1e-9,
        upcomingEnemies,
        incomingDamage,
        capacity,
        slashAttempts,
        dodgeCards,
        rescuePeaches,
    }
}

// ─────────────────────────────────────────────────────────────
// 单张牌的后果
// ─────────────────────────────────────────────────────────────

/**
 * 一张锦囊**落地**的概率（无懈之外的三层响应里只算「目标能不能自己挡住」）。
 *
 * P5 的后验口径要用它：同样是一发【万箭齐发】，队友手里有闪和没闪是两件完全不同的事，
 * 而分级常数只能给出同一个 `aoeNonLethal = 10`。这里按 `guessHand` 的后验算，
 * 与 `predictSlash` 用同一套手牌推断，避免两处口径打架。
 */
export function trickLandChance(
    state: GameState,
    playerId: string,
    trickName: string,
    targetIndex: number,
): number {
    const target = state.generals[targetIndex]
    if (!target?.alive) return 0
    const guess = guessHand(state, playerId, targetIndex)
    const holds = (kind: 'slash' | 'dodge'): number => guess.atLeastOne(kind)
    switch (trickName) {
        case TrickCardName.BARBARIANS: return 1 - holds('slash')
        case TrickCardName.ARROWS: return 1 - holds('dodge')
        // 决斗按目标手里的杀估：连一张【杀】都没有的人，决斗必吃伤害
        case TrickCardName.DUEL: return 1 - holds('slash')
        // 火攻要求目标展示一张同花色牌，命中率与手牌数相关；这里只做粗估，
        // 精确的「花色覆盖」在 lethalLine 里单独算过
        case TrickCardName.FIRE_ATTACK: return target.hand.length === 0 ? 0 : 0.75
        // 拆/顺/乐/兵粮/无中/五谷：无懈之外没有别的响应，落地概率为 1
        default: return 1
    }
}

/**
 * 无懈的「后果价值」：这发锦囊真的落地，对某一侧意味着多少分（0–100，与 `negateScore` 同量纲）。
 * 只表达「后果有多重」，与「落不落地」分开，两者相乘才是 P5 的取值。
 */
export function trickImpactValue(flags: {
    lethalOnAlly: boolean
    allyKeyDelayed: boolean
    allyLosingKeyCard: boolean
    mediumOnAlly: boolean
    enemyLowHandDraw: boolean
    enemyGreedyValue: boolean
    aoeNonLethal: boolean
}): number {
    if (flags.allyKeyDelayed) return 85
    if (flags.lethalOnAlly) return 95
    if (flags.allyLosingKeyCard) return 55
    if (flags.mediumOnAlly) return 60
    if (flags.enemyLowHandDraw || flags.enemyGreedyValue) return 35
    if (flags.aoeNonLethal) return 25
    return 0
}

export interface SlashPrediction {
    dodgeChance: number
    hitChance: number
    expectedDamage: number
    killChance: number
}

/**
 * 一次【杀】的期望结果：手牌里凑出【闪】的概率 + 防具 + 不可闪避。
 * 青釭剑无视防具由调用方传 ignoresArmor。
 */
export function predictSlash(
    target: GeneralView,
    slash: Card,
    opts: {
        damage?: number; ignoresArmor?: boolean; cannotDodge?: boolean; dodgeChance?: number
        /** 传入 state 时按同裳共享后的生效防具估算（目标可能借伙伴的防具） */
        state?: GameState
    } = {},
): SlashPrediction {
    const damage = opts.damage ?? 1
    // dodgeChance 由记忆层给出：明牌里有闪就是 1，其余按剩余牌池密度估
    let dodge = opts.cannotDodge ? 0 : (opts.dodgeChance ?? atLeastOne(DODGE_RATE, target.hand.length))
    const armor = opts.state ? aiArmorName(opts.state, target) : target.equip.armor?.name
    if (!opts.ignoresArmor && !opts.cannotDodge) {
        if (armor === EquipmentCardName.NIOH_SHIELD && isBlackCard(slash)) dodge = 1
        else if (armor === EquipmentCardName.VINE && slashNature(slash) === 'normal') dodge = 1
        else if (armor === EquipmentCardName.EIGHT_TRIGRAMS) dodge = dodge + (1 - dodge) * 0.5
    }
    const hitChance = Math.max(0, Math.min(1, 1 - dodge))
    return {
        dodgeChance: dodge,
        hitChance,
        expectedDamage: hitChance * damage,
        killChance: target.hp <= damage ? hitChance : 0,
    }
}

/** 【杀】的伤害属性（火杀/雷杀/普通杀） */
export function slashNature(card: Card): DamageNature {
    if (card.name === BasicCardName.FIRE_SLASH || card.nature === 'fire') return 'fire'
    if (card.name === BasicCardName.THUNDER_SLASH || card.nature === 'thunder') return 'thunder'
    return 'normal'
}

/** 一次【杀】命中后的实际伤害：技能加成 + 酒（extra）+ 藤甲/白银狮子修正 */
export function slashDamageAgainst(
    state: GameState,
    attacker: GeneralView | undefined,
    target: GeneralView,
    slash: Card,
    extra = 0,
): number {
    const bonus = slashDamageBonus(state, attacker, target, 'current')
    const ignoresArmor = aiHasWeapon(state, attacker, EquipmentCardName.QINGGANG_SWORD)
        || xianzhenIgnoresArmor(state, attacker as any, target as any)
        || armorIgnoredByHook(state, target as any)
    return effectiveDamage(target, {
        amount: 1 + bonus.amount + extra,
        nature: slashNature(slash),
        ignoresArmor,
    })
}

/**
 * 属性伤害命中横置目标后的传导收益：铁索会把同点数伤害传给每一名横置角色。
 * 只用于目标排序，不含命中概率。
 */
export function chainSplashValue(
    state: GameState,
    source: GeneralView | undefined,
    excludeIndex: number,
    amount: number,
    nature: DamageNature,
): number {
    if (!source || nature === 'normal' || amount <= 0) return 0
    let value = 0
    state.generals.forEach((g, index) => {
        if (index === excludeIndex || !g.alive || !g.chained) return
        const severity = damageSeverity(g, { state, source, amount, nature })
        value += (g.faction === source.faction ? -1 : 1) * severity
    })
    return value
}

/** 决斗：按“目标先出杀”的规则，用目标手牌里杀的数量分布估计胜负 */
export function predictDuel(
    state: GameState, playerId: string, ourSlashes: number, target: GeneralView,
): { winChance: number; expectedDamage: number } {
    const guess = guessHand(state, playerId, state.generals.indexOf(target))
    const known = guess.known.filter((c) => isSlashCard(c)).length
    const unknownRate = guess.unknown > 0
        ? Math.max(0, guess.expected.slash - known) / guess.unknown
        : 0
    // 无双：技能持有者发起/成为【决斗】目标时，对方每次需连续打出两张【杀】。
    // 任意一方有无双都会把对方的每轮消耗从 1 张提高到 2 张；双方都有则各自都是 2 张。
    const hasWushuang = (g: GeneralView | undefined) => !!g && (
        hasSkill(g, 'lvbu_wushuang')
        || hasSkill(g, 'lvbu_mou_wushuang')
        || hasSkill(g, 'lvlingqi_wushuang')
    )
    const active = state.generals[state.activeGeneralIndex]
    const targetNeed = hasWushuang(active) ? 2 : 1
    const activeNeed = hasWushuang(target) ? 2 : 1
    // 目标先响应：目标能完整响应 floor(t / targetNeed) 轮，我方只能响应 floor(ourSlashes / activeNeed) 轮。
    // 目标在下一轮先接不上则我方赢；若双方都能撑同样轮数，目标先耗尽同样由我方赢。
    const ourRounds = Math.floor(ourSlashes / activeNeed)
    const maxUnknown = targetNeed * (ourRounds + 1) - 1 - known
    const winChance = atMostChance(guess.unknown, unknownRate, maxUnknown)
    // 谋吕布无双②：本回合首次伤害且对方全程未出杀/闪时 +1。
    // 决斗里目标若连第一张杀都拿不出（无杀概率 1 - atLeastOne('slash')），伤害期望要多 1 点。
    const wushuangBonusPending = hasSkill(active, 'lvbu_mou_wushuang')
        && active.wushuangBonusTurn !== state.turnSerial
    const bonus = wushuangBonusPending ? Math.max(0, 1 - guess.atLeastOne('slash')) : 0
    return { winChance, expectedDamage: winChance + bonus }
}

export interface AoePrediction {
    enemyLoss: number
    allyLoss: number
    net: number
}

/** 南蛮入侵 / 万箭齐发：双方各自的期望掉血（藤甲免疫，按手牌估计能否响应） */
export function predictAoe(
    state: GameState, playerId: string, kind: 'barbarians' | 'arrows', card?: Card,
    sourceIndex: number = state.activeGeneralIndex ?? -1,
): AoePrediction {
    const faction = state.players[playerId]?.faction
    const answerKind = kind === 'barbarians' ? 'slash' : 'dodge'
    let enemyLoss = 0
    let allyLoss = 0
    state.generals.forEach((g, index) => {
        if (!g.alive) return
        // 施放者本人不在群体锦囊的目标范围内：旧版把施放者算进己方，己方没有响应牌时净收益会少算 1。
        if (index === sourceIndex) return
        // 与 evaluateAoe 共用同一免疫表：藤甲、祝融巨象、黑色 AOE 遇帷幕、智迟、不能被牌指定等
        if (aoeImmune(state, g, kind, card)) return
        // 己方手牌本就是明的，敌方用记忆层折算：明牌有杀/闪就一定挡得住
        const answer = guessHand(state, playerId, index).atLeastOne(answerKind)
        const loss = 1 - answer
        if (g.faction === faction) allyLoss += loss
        else enemyLoss += loss
    })
    return { enemyLoss, allyLoss, net: enemyLoss - allyLoss }
}

export interface AoeTargetEvaluation {
    index: number
    ally: boolean
    commander: boolean
    immune: boolean
    answerChance: number
    hitChance: number
    lethal: boolean
    triggerValue: number
    severity: number
    contribution: number
}

export interface AoeEvaluation {
    targets: AoeTargetEvaluation[]
    enemyLoss: number
    allyLoss: number
    net: number
    /** 团队总价值，单位与 1 点体力同量级（约 14 分） */
    score: number
    expectedHits: number
    ownCommanderLethal: number
    enemyCommanderLethal: number
    allImmune: boolean
}

function weijingReady(g: GeneralView, state: GameState): boolean {
    if (!hasSkill(g, 'luzhi_weijing')) return false
    // 与引擎记账口径一致（引擎用 currentRound = roundSerial 写 weijingRound），
    // 否则候选评估会反复认为还能发动【卫境】，而提交时被拒。
    const round = currentRound(state)
    return g.weijingRound === undefined || g.weijingRound !== round
}

/** n 张未知牌里至少有一张的概率；单张上限 0.95，避免“必中”的假精确 */
function unknownAtLeastOne(rate: number, count: number): number {
    if (count <= 0) return 0
    return Math.min(0.95, 1 - Math.pow(1 - Math.max(0, Math.min(0.95, rate)), count))
}

/** 目标实际手牌里能打出【杀】/【闪】的确定答案（只用于己方明牌） */
function exactAoeAnswer(g: GeneralView, kind: 'barbarians' | 'arrows', state: GameState): boolean {
    if (weijingReady(g, state)) return true
    if (kind === 'arrows') {
        if (g.hand.some((c) => c.name === BasicCardName.DODGE)) return true
        if (hasSkill(g, 'zhaoyun_longdan') && g.hand.some(isSlashCard)) return true
        if (hasSkill(g, 'zhenji_qingguo') && g.hand.some(isBlackCard)) return true
        if (hasSkill(g, 'zhaoyun_shen_longhun') && g.hand.some((c) => c.suit === CardSuit.CLUB)) return true
        return false
    }
    if (g.hand.some(isSlashCard)) return true
    if (hasSkill(g, 'zhaoyun_longdan') && g.hand.some((c) => c.name === BasicCardName.DODGE)) return true
    if ((hasSkill(g, 'guanyu_wusheng') || hasSkill(g, 'guanyu_jie_wusheng'))
        && g.hand.some((c) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND)) return true
    if (hasSkill(g, 'guanyu_sp_wusheng') && g.hand.length > 0) return true
    if (hasSkill(g, 'zhaoyun_shen_longhun') && g.hand.some((c) => c.suit === CardSuit.DIAMOND)) return true
    return false
}

/** 敌人未知手牌里由技能转化出答案的概率 */
function conversionAnswerChance(
    g: GeneralView,
    kind: 'barbarians' | 'arrows',
    guess: ReturnType<typeof guessHand>,
): number {
    const known = guess.known
    const unknown = guess.unknown
    const knownRate = (kindOf: (c: Card) => boolean, expected: number): number => {
        if (known.some(kindOf)) return 1
        const knownCount = known.filter(kindOf).length
        const rate = unknown > 0 ? Math.max(0, expected - knownCount) / unknown : 0
        return unknownAtLeastOne(rate, unknown)
    }
    let chance = 0
    const add = (value: number) => {
        chance = 1 - (1 - chance) * (1 - value)
    }
    if (kind === 'arrows') {
        if (hasSkill(g, 'zhaoyun_longdan')) {
            add(knownRate(isSlashCard, guess.expected.slash))
        }
        if (hasSkill(g, 'zhenji_qingguo')) {
            add(knownRate(isBlackCard, known.length * 0.5 + unknown * 0.5))
        }
        if (hasSkill(g, 'zhaoyun_shen_longhun')) {
            add(knownRate((c) => c.suit === CardSuit.CLUB, known.length * 0.25 + unknown * 0.25))
        }
    } else {
        if (hasSkill(g, 'zhaoyun_longdan')) {
            add(knownRate((c) => c.name === BasicCardName.DODGE, guess.expected.dodge))
        }
        if (hasSkill(g, 'guanyu_wusheng') || hasSkill(g, 'guanyu_jie_wusheng')) {
            add(knownRate((c) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND,
                known.length * 0.5 + unknown * 0.5))
        }
        if (hasSkill(g, 'guanyu_sp_wusheng') && known.length + unknown > 0) add(1)
        if (hasSkill(g, 'zhaoyun_shen_longhun')) {
            add(knownRate((c) => c.suit === CardSuit.DIAMOND, known.length * 0.25 + unknown * 0.25))
        }
    }
    return chance
}

function aoeAnswerChance(
    state: GameState,
    playerId: string,
    index: number,
    kind: 'barbarians' | 'arrows',
    ally: boolean,
): number {
    const g = state.generals[index]
    if (weijingReady(g, state)) return 1
    if (ally) {
        if (exactAoeAnswer(g, kind, state)) return 1
        return kind === 'arrows' && aiHasBaguaArmor(state, g) ? 0.5 : 0
    }
    const guess = guessHand(state, playerId, index)
    let chance = guess.atLeastOne(kind === 'barbarians' ? 'slash' : 'dodge')
    chance = 1 - (1 - chance) * (1 - conversionAnswerChance(g, kind, guess))
    if (kind === 'arrows' && aiHasBaguaArmor(state, g)) {
        chance = 1 - (1 - chance) * 0.5
    }
    return Math.min(1, chance)
}

export function aoeImmune(
    state: GameState,
    g: GeneralView,
    kind: 'barbarians' | 'arrows',
    card: Card | undefined,
): boolean {
    if (aiHasArmor(state, g, EquipmentCardName.VINE)) return true
    if (kind === 'barbarians' && hasSkill(g, 'zhurong_juxiang')) return true
    if (card && isBlackCard(card) && hasWeimu(g)) return true
    if ((hasSkill(g, 'chengong_zhichi') || hasSkill(g, 'chengong_jie_zhichi'))
        && g.zhichiImmuneTurn !== undefined
        && g.zhichiImmuneTurn === state.activeGeneralIndex) return true
    return false
}

/**
 * 群体锦囊的团队价值：逐目标判断能否响应、是否免疫、挨打后谁赚谁亏，
 * 并把主帅濒死与卖血将收益单独计价。老版 `predictAoe` 把施放者自己也当成
 * 目标，也没有技能转化与技能收益，只保留给回归检查做对照。
 */
export function evaluateAoe(
    state: GameState,
    playerId: string,
    kind: 'barbarians' | 'arrows',
    card?: Card,
    sourceIndex: number = state.activeGeneralIndex,
): AoeEvaluation {
    const faction = state.players[playerId]?.faction
    const source = state.generals[sourceIndex]
    const targets: AoeTargetEvaluation[] = []
    let enemyLoss = 0
    let allyLoss = 0
    let score = 0
    let expectedHits = 0
    let ownCommanderLethal = 0
    let enemyCommanderLethal = 0
    let allImmune = true

    state.generals.forEach((g, index) => {
        if (!g.alive || index === sourceIndex) return
        const ally = g.faction === faction
        const commander = isLordRole(g.seatRole)
        const immune = aoeImmune(state, g, kind, card)
        if (!immune) allImmune = false
        const answerChance = immune ? 1 : aoeAnswerChance(state, playerId, index, kind, ally)
        const hitChance = immune ? 0 : 1 - answerChance
        const lethal = g.hp <= 1
        const triggerValue = lethal ? 0 : damageTriggerValue(g, { state, source, card })
        const severity = lethal ? 0 : damageSeverity(g, { state, source, card })
        let contribution = 0
        if (hitChance > 0) {
            expectedHits += hitChance
            if (lethal) {
                if (ally) {
                    contribution = commander ? -500 : -100
                    if (commander) ownCommanderLethal += hitChance
                } else {
                    contribution = commander ? 500 : 100
                    if (commander) enemyCommanderLethal += hitChance
                }
            } else {
                // 打到 1 体力会为下一次收人铺路，轻微加权
                const next = g.hp === 2 ? 3 : 0
                contribution = (severity + next) * (ally ? -1 : 1)
            }
            if (ally) allyLoss += hitChance
            else enemyLoss += hitChance
        }
        score += hitChance * contribution
        targets.push({
            index, ally, commander, immune, answerChance, hitChance, lethal,
            triggerValue, severity, contribution,
        })
    })

    return {
        targets,
        enemyLoss,
        allyLoss,
        net: enemyLoss - allyLoss,
        score,
        expectedHits,
        ownCommanderLethal,
        enemyCommanderLethal,
        allImmune,
    }
}

/** 判定解除/生效对应的花色：乐不思蜀判♥解除、兵粮寸断判♣解除 */
export type DelayedKind = 'overindulgence' | 'supply_shortage'

const DELAYED_ESCAPE_SUIT: Record<DelayedKind, CardSuit> = {
    overindulgence: CardSuit.HEART,
    supply_shortage: CardSuit.CLUB,
}

export interface DelayedChanceOptions {
    /** 延时锦囊的种类（决定看哪个花色的密度）；缺省乐不思蜀（♥） */
    kind?: DelayedKind
    /** 观察者（出牌方）playerId：给出且 `suit_density_judge` 实验打开时才按未知牌池花色密度折算 */
    playerId?: string
}

/**
 * 延时锦囊真正生效的概率：判定花纹会解除，且对方有改判将时更容易被改掉。
 * 乐不思蜀判定♥解除、兵粮寸断判定♣解除。
 *
 * 默认口径：四色在牌堆里大致均分，基础解除率 1/4，改判将每张手牌按 3/4 算摸不到解除花色。
 * 实验 `suit_density_judge`（默认关，规则取自 noname-ai `deckPredict`）：把这两个常数换成未知牌池的
 * 实际花色密度（`poolView.suitRate`：牌堆四色均分 − 已公开的同花色牌，扣置牌按均分折），
 * 乐看♥、兵看♣——已见牌偏了花色时，解除率跟着偏，不再一律 1/4。
 * 每名改判将按“手里至少有一张该花色”的概率折算。
 */
export function delayedSuccessChance(
    state: GameState,
    target: GeneralView,
    opts: DelayedChanceOptions = {},
): number {
    const faction = opts.playerId ? state.players[opts.playerId]?.faction : undefined
    const dense = !!opts.playerId && experimentOn(faction, 'suit_density_judge', false)
    let escapeRate = 0.25
    if (dense) {
        noteExperiment('suit_density_judge')
        // 夹在 [0.05, 0.95]：单测/极端局面（花色被扣空）下不把解除率推到 0 或 1
        escapeRate = Math.max(0.05, Math.min(0.95,
            poolView(state, opts.playerId!).suitRate(DELAYED_ESCAPE_SUIT[opts.kind ?? 'overindulgence'])))
    }
    const helpers = judgeHelpers(state, target.faction)
    const helperEscape = 1 - helpers.reduce(
        (miss, g) => miss * Math.pow(1 - escapeRate, g.hand.length), 1)
    const escape = Math.min(0.95, 1 - (1 - escapeRate) * (1 - helperEscape))
    return 1 - escape
}

/**
 * 敌方全队还有【无懈可击】的概率。
 * 无懈可由任一存活队友打出，按团队资源合并；单看某个人会系统性低估。
 */
export function negateRisk(state: GameState, playerId: string): number {
    return teamResource(state, playerId, 'negate').atLeastOne
}

// ─────────────────────────────────────────────────────────────
// 留【闪】的权衡
// ─────────────────────────────────────────────────────────────

/** 留闪的收益拆项，供审计与自对弈解释用 */
export interface DodgeHoldValue {
    /** 这一刀硬吃会掉多少体力 */
    currentDamage: number
    /** 之后还可能吃到的那一刀有多痛（已含酒等加成） */
    futureDamage: number
    /** 之后那一刀真的会打过来的概率 0..1 */
    futureRisk: number
    /** 这一刀命中是否附带额外负面（弃牌、弃坐骑等） */
    extraLoss: boolean
    /** 留闪是否值得：true 表示宁可吃这一下也要留住闪 */
    hold: boolean
    /** 结论来源，写进日志便于复核 */
    reason: string
}

/**
 * 酒杀将面：这名敌人这一刀之后还能不能再来一次「酒 + 杀」。
 *
 * 三条证据，从硬到软：
 *  1. 明牌【酒】——已经看到过他手里的酒，几乎当真；
 *  2. 转酒将面（界曹植【酒诗】、董卓【酒色】）——暗牌里的黑桃也算酒，只要手里还有一张牌就凑得出；
 *  3. 牌池密度——酒只剩少量，手牌厚度决定摸到的概率；敌方全队只剩一两张牌时，酒杀只是想象。
 */
const WINE_FACE_SKILLS = ['caozhi_jie_jiushi', 'dongzhuo_jiuse']

export interface WineSlashFace {
    /** 敌方全队手牌总数（凑「酒 + 杀」要两张） */
    spare: number
    /** 有转酒能力的敌人 id */
    faces: string[]
    /** 0..1：下一次挨刀吃到酒杀的大致概率 */
    risk: number
    /** 轮次上接下来要行动的敌人 id（-1 表示算不出来） */
    nextToAct: string
}

export function wineSlashFace(
    state: GameState,
    playerId: string,
    defenderFaction: string | undefined,
    defenderIndex: number,
): WineSlashFace {
    const enemies = state.generals.filter((g) => g.alive && g.faction !== defenderFaction)
    const spare = enemies.reduce((sum, g) => sum + g.hand.length, 0)
    const faces = enemies
        .filter((g) => WINE_FACE_SKILLS.some((id) => hasSkill(g, id)))
        .map((g) => g.generalId)
    // 座位顺序上接下来要行动的那名敌人：他才是「下一次挨刀」的嫌疑人
    let nextIndex = -1
    for (let step = 1; step <= state.generals.length; step++) {
        const index = (defenderIndex + step) % state.generals.length
        const g = state.generals[index]
        if (g.alive && g.faction !== defenderFaction) { nextIndex = index; break }
    }
    let risk = 0
    for (const enemy of enemies) {
        const index = state.generals.indexOf(enemy)
        const guess = guessHand(state, playerId, index)
        // 座位上的先后只是加权：隔一个人的酒杀也可能轮到，只是没那么「接下来」
        const soon = index === nextIndex ? 1 : 0.6
        // 明牌酒：他手里就有，只差一张杀
        if (guess.known.some((c) => c.name === BasicCardName.WINE)) {
            risk = Math.max(risk, (enemy.hand.length >= 2 ? 0.9 : 0.6) * soon)
            continue
        }
        const wineChance = guess.atLeastOneKey('wine')
        // 转酒将：暗牌里的黑桃同样是酒，概率按「手里还有牌」估，不再乘牌池密度
        const face = WINE_FACE_SKILLS.some((id) => hasSkill(enemy, id))
        const wine = face && enemy.hand.length >= 1 ? Math.max(wineChance, 0.8) : wineChance
        // 酒杀要两张牌：有酒还要再有一张杀
        const slash = guess.atLeastOne('slash')
        risk = Math.max(risk, wine * Math.min(1, slash + 0.15) * soon)
    }
    if (faces.length > 0 && spare < 2) risk = Math.min(risk, 0.2)
    return {
        spare,
        faces,
        risk: Math.min(0.9, risk),
        nextToAct: nextIndex >= 0 ? state.generals[nextIndex].generalId : '',
    }
}

/** 一次【杀】命中时，除掉血外还会带走的牌数（含技能带来的期望牌差） */
function slashExtraLoss(state: GameState, attacker: GeneralView | undefined, target: GeneralView): number {
    if (!attacker) return 0
    // 同裳共享：攻击者可能借伙伴的寒冰剑 / 麒麟弓
    const weapon = aiWeaponName(state, attacker)
    // 寒冰剑：弃 2 张牌且不造伤
    if (weapon === EquipmentCardName.ICE_SWORD) {
        return Math.min(2, target.hand.length + Object.values(target.equip).filter(Boolean).length)
    }
    // 麒麟弓：拆坐骑（只能拆目标装备区里真实存在的坐骑，不拆同裳借来的）
    if (weapon === EquipmentCardName.KYLIN_BOW) {
        return (target.equip.plus_horse ? 1 : 0) + (target.equip.minus_horse ? 1 : 0)
    }
    // 烈刃（祝融/界祝融）：命中后拼点，赢则获得目标一张牌；按均势拼点估 0.5 张
    if (hasSkill(attacker, 'zhurong_lierend')) return 0.5
    return 0
}

/**
 * 该不该留住【闪】、硬吃这一刀。
 *
 *  1. 这一刀自身已经很痛（酒杀/忠义/裸衣等加成），或命中附带额外牌差 ⇒ 必须闪。
 *  2. 这一刀只是普通 1 点，但对方还捏着【酒】或本回合还能再出【杀】 ⇒ 留闪给更痛的那一刀。
 *  3. 致命时不再只看体力：手里或队友有确定的桃/酒/急救/救主，可以硬吃当前刀、
 *     濒死救回来后用闪挡下一刀。缺少救援资源时仍然必须闪。
 */
export function dodgeHoldValue(
    state: GameState,
    playerId: string,
    targetIndex: number,
    attackerIndex: number,
): DodgeHoldValue {
    const target = state.generals[targetIndex]
    const attacker = attackerIndex >= 0 ? state.generals[attackerIndex] : undefined
    const current = slashDamageBonus(state, attacker, target, 'current')
    const currentDamage = 1 + current.amount
    const extraCards = slashExtraLoss(state, attacker, target)
    const extraLoss = extraCards > 0

    // 之后那一刀：先确认对手**真的能**再打出一刀，再谈那一刀有多痛
    const future = slashDamageBonus(state, attacker, target, 'future')
    let futureDamage = 1 + future.amount
    let futureRisk = 0
    let crossbowSignal = false
    if (attacker) {
        const guess = guessHand(state, playerId, attackerIndex)
        const crossbow = aiHasWeapon(state, attacker, EquipmentCardName.CROSSBOW)
        // 一回合一张杀是常态；要再出第二刀得有硬证据：诸葛连弩、咆哮，或明牌的【酒】
        const multiSlash = crossbow || hasSkill(attacker, 'zhangfei_paoxiao')
        const knownWine = guess.known.some((c) => c.name === BasicCardName.WINE)
        // 酒杀要花「酒 + 杀」两张牌，手里还得有余牌撑住这个消耗
        const spare = attacker.hand.length >= 2
        if (spare && (knownWine || multiSlash)) futureDamage += 1

        if (multiSlash) futureRisk += 0.6
        if (knownWine) futureRisk += 0.4
        // 既没有诸葛连弩也没有明牌酒时，“也许会有”不足以拿体力去赌
        if (!multiSlash && !knownWine) {
            futureRisk += Math.max(0, guess.atLeastOne('slash') - 0.5) * 0.4
        }
        futureRisk = Math.min(1, futureRisk)

        // 本回合刚亮出的【诸葛连弩】是“后面还有连杀/酒杀”的信号：只要对方手牌还没被看穿
        // （或明牌里确实还有【杀】/【酒】），就按可能留有一刀来处理；知道只剩当前这一张杀时照常出闪。
        // 刚亮出的连弩（自己的或同裳借伙伴的）都是“后面还有连杀/酒杀”的信号
        const crossbowHolder = aiWeaponHolder(state, attacker)
        const justEquippedCrossbow = crossbow && crossbowHolder?.weaponEquipTurn !== undefined
            && crossbowHolder.weaponEquipTurn === (state.turnSerial ?? 0)
        const knowsNoFollowUp = guess.unknown === 0
            && !guess.known.some((c) => isSlashCard(c) || c.name === BasicCardName.WINE)
        crossbowSignal = justEquippedCrossbow && spare && !knowsNoFollowUp
    }

    // 濒死时能确定救回来的资源：己方手上的桃、自己的酒，以及急救/救主这类不耗桃的救援。
    // 只统计确定性资源；未知手牌按密度赌救只会送命。
    const rescueChance = ((): number => {
        // 救援资源按“被打角色的阵营”统计；本地 AI 与真人观战的 playerId 不一定同阵营
        const faction = target.faction
        const allies = state.generals.filter((g) => g.alive && g.faction === faction)
        const peach = allies.some((g) => g.hand.some((c) => c.name === BasicCardName.PEACH))
        const wine = target.hand.some((c) => c.name === BasicCardName.WINE)
        const jijiu = allies.some((g) => g !== target && hasSkill(g, 'huatuo_jijiu') &&
            [...g.hand, ...Object.values(g.equip).filter((c): c is Card => !!c)]
                .some((c) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND))
        const jiuzhu = allies.some((g) => g !== target && hasSkill(g, 'zhaoyun_jiuzhu') && g.hp > 1 &&
            g.hand.length + Object.values(g.equip).filter(Boolean).length > 0)
        return peach || wine || jijiu || jiuzhu ? 1 : 0
    })()
    const canTradeForFuture = rescueChance >= 0.8 && futureRisk >= 0.5 &&
        futureDamage > currentDamage && !extraLoss

    const lethalNow = target.hp <= currentDamage
    const lethalFuture = target.hp <= futureDamage

    let hold = false
    let reason = ''
    if (lethalNow) {
        if (canTradeForFuture) {
            reason = `这一刀会打至濒死，但手里有救援；之后有 ${(futureRisk * 100).toFixed(0)}% 概率吃到 ` +
                `${futureDamage} 点的一刀，先用桃/酒救回、把闪留给下一刀`
            hold = true
        } else {
            reason = '这一刀直接致死，不能省闪'
        }
    } else if (currentDamage >= 2 || extraLoss) {
        const bits: string[] = []
        if (currentDamage >= 2) bits.push(`${currentDamage} 点伤害（${current.reasons.join('+')}）`)
        if (extraLoss) bits.push(`附带 ${extraCards} 张牌差`)
        reason = `这一刀已很重：${bits.join('，')}，闪出去更划算`
    } else if (lethalFuture) {
        if (canTradeForFuture) {
            reason = `之后那一刀 ${futureDamage} 点会致死，但当前只掉 ${currentDamage} 点且救得回来，` +
                '留闪挡下一刀'
            hold = true
        } else {
            reason = `之后那一刀 ${futureDamage} 点会直接致死，先把眼前扛过去`
        }
    } else if (canTradeForFuture) {
        reason = `留闪：之后有 ${(futureRisk * 100).toFixed(0)}% 概率吃到 ${futureDamage} 点的一刀，` +
            `现在只掉 ${currentDamage} 点还能扛`
        hold = true
    } else if (crossbowSignal) {
        reason = '对手本回合刚装备【诸葛连弩】，手牌还没被看穿，可能还有【杀】或酒杀；这一刀只掉 1 点，先留住【闪】'
        hold = true
    } else {
        reason = '普通一刀，正常出闪'
    }

    /**
     * 将面口径（实验 `dodge_hold_face`，默认关）：
     *  - 敌方全队手牌只剩一两张，凑不出「酒 + 杀」⇒ 留闪只会让闪烂在手里（进回合还要按上限弃）；
     *  - 敌方有转酒将（界曹植酒诗、董卓酒池）且牌够，同时自己是被集火对象 ⇒ 这一刀宁可硬吃。
     * 只在「这一刀就 1 点、且没有附带牌差」时改动上面已经算好的结论，避免覆盖更硬的判断。
     */
    if (experimentOn(target.faction, 'dodge_hold_face') && !lethalNow
        && currentDamage <= 1 && !extraLoss) {
        const before = hold
        const face = wineSlashFace(state, playerId, target.faction, targetIndex)
        if (face.spare <= 1) {
            hold = false
            reason = `不留闪：敌方全队只剩 ${face.spare} 张手牌，凑不出「酒 + 杀」`
        } else if (face.risk >= 0.3 && focusMargin(state, targetIndex) > 0) {
            hold = true
            reason = `留闪：敌方有 ${(face.risk * 100).toFixed(0)}% 可能凑出酒杀` +
                (face.faces.length > 0 ? `（${face.faces.join('/')} 转酒）` : '') +
                '，且自己是被集火对象，这一刀只掉 1 点'
        }
        if (hold !== before) noteExperiment('dodge_hold_face')
    }

    return { currentDamage, futureDamage, futureRisk, extraLoss, hold, reason }
}

/** 判定系武将（鬼才 / 鬼道 / 缓释）是否在指定阵营里 */
export function judgeHelpers(state: GameState, faction: string | undefined): GeneralView[] {
    return state.generals.filter((g) => g.alive && g.faction === faction && g.hand.length > 0 &&
        (hasSkill(g, 'simayi_guicai') ||
            hasSkill(g, 'zhangjiao_guidao') || hasSkill(g, 'zhugejin_huanshi')))
}
