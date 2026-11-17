/**
 * 出牌阶段的「这张牌现在能不能用」查询。
 *
 * 同一条规则原本被写了三遍：引擎在 handleUseCardImpl 里校验、AI 靠「真执行一次再看
 * 是否报错」试错、界面又是两张手写表（GamePage 的 dragTargetAllowed 与
 * hasUsableCardInAction）。三份实现会漂移，玩家的体感就是「按钮亮着却打不出去」
 * 或者反过来「明明能打却点不动」。
 *
 * 这里给出唯一的查询入口。范围有明确边界：只回答手牌层面的可用性与可选目标，
 * 覆盖基本牌、装备与常用锦囊；少数只在结算瞬间生效的个体技能（弼昏、款塞、设伏、
 * 作废等）不在此列——那些本来就无法在出牌前静态判断。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, EquipmentCardName, GameState, GeneralInstance,
    TrickCardName, TrickType, TurnPhase,
} from 'sgs3v3-shared'
import { getActiveGeneral, getAttackRange, isSlashLikeCard } from './game-state'
import { isBlackCard } from './card-utils'
import { expansionCardUseBlocked, hasSkill } from './game-actions/base'

export interface CardUseInfo {
    /** 这张牌此刻能否使用 */
    usable: boolean
    /** 可指定的目标座位；空数组表示无目标牌或目标由引擎展开 */
    targets: number[]
    /** 不能使用的原因，可直接展示给玩家 */
    reason?: string
    /** 牌面本身只能用于响应，但技能转化后仍可用（闪、无懈）：AI 过滤时不要据此排除 */
    responseOnly?: boolean
}

/** 目标由引擎内部展开、玩家不需要点选的锦囊 */
const ENGINE_TARGET_TRICKS = new Set<string>([
    TrickCardName.PEACH_GARDEN,
    TrickCardName.HARVEST,
    TrickCardName.BARBARIANS,
    TrickCardName.ARROWS,
    TrickCardName.DRAW_TWO,
    TrickCardName.LIGHTNING,
])

/** 目标由引擎内部展开、但「只能指定自己」时仍会被整张拒绝的群体锦囊 */
const SELF_ONLY_FORBIDDEN_TRICKS = new Set<string>([
    TrickCardName.BARBARIANS,
    TrickCardName.ARROWS,
    TrickCardName.PEACH_GARDEN,
    TrickCardName.HARVEST,
    TrickCardName.IRON_CHAIN,
])

/** 需要指定「其他角色」为目标的锦囊 */
const OTHER_TARGET_TRICKS = new Set<string>([
    TrickCardName.DISMANTLE,
    TrickCardName.STEAL,
    TrickCardName.DUEL,
    TrickCardName.FIRE_ATTACK,
    TrickCardName.OVERINDULGENCE,
    TrickCardName.SUPPLY_SHORTAGE,
])

/**
 * 本回合还能用几张【杀】。
 *
 * 必须与 game-actions 的 handleBasicCard 计算次数上限的方式对齐，否则「提示可用」
 * 与「引擎接受」会分叉（自对弈里曾出现 108 次高分【杀】被执行端拒绝，整回合空过）。
 */
export function slashQuota(state: GameState, active: GeneralInstance): number {
    if (active.cannotSlashTurn) return 0
    let max = 1
    const unlimitedCap = state.skillLimitRule === 'limited' ? 5 : 999
    if (hasSkill(active, 'zhangfei_paoxiao')) max = unlimitedCap
    else if (active.equip.weapon?.name === EquipmentCardName.CROSSBOW) {
        max = state.weaponEnhance === true ? 4 : unlimitedCap
    }
    max += (active.dufengBonus ?? 0) + (active.extraSlashCount ?? 0)
        + (active.qimouSlashBonus ?? 0)
        + (active.slashLimitDelta ?? 0)
        + (active.mingjianBonus ? 1 : 0)
        + (hasSkill(active, 'doudizhu_bahu') ? 1 : 0)
    return Math.max(0, max)
}

/** 通用的「本回合不能使用这张牌」拦截：与 handleUseCardImpl 的前置判断保持一致 */
function useBlockReason(state: GameState, active: GeneralInstance, card: Card): string | undefined {
    // 止息 / 屯储（与 handleUseCardImpl 共用同一份判据）
    const expansionBlocked = expansionCardUseBlocked(active, card)
    if (expansionBlocked) return expansionBlocked
    // 燃己（谋姜维）：杀死角色前不能回复体力，【桃】打出去也是无效
    if (card.name === BasicCardName.PEACH && active.noRecoverUntilKill) {
        return '【燃己】：杀死角色前不能回复体力'
    }
    if (card.zuojunTagged) return '【佐军】：这些牌暂时不能使用'
    if (active.gezhiLockTurn === state.turnSerial && (active.gezhiLockCategories?.length ?? 0) > 0
        && !active.gezhiLockCategories!.includes(card.category)) {
        return '【革制】：本回合只能使用指定类别的牌'
    }
    if (active.funanSealedTurn === state.turnSerial && active.funanSealedCards?.includes(card.id)) {
        return '【复难】：本回合不能使用这张牌'
    }
    if (active.qianxiColor) {
        const isRed = card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
        if ((active.qianxiColor === 'red') === isRed) return `【潜袭】：本回合不能使用${isRed ? '红' : '黑'}色手牌`
    }
    if (active.handForbiddenTurn !== undefined && active.handForbiddenTurn === state.turnSerial) {
        return '【雄乱】：本回合不能使用或打出手牌'
    }
    if (active.mumuNoSlashPhase && isSlashLikeCard(card)) return '【穆穆】：本阶段不能使用【杀】'
    // 惴恐（界伏皇后）/ 龙临（闪赵云）：本回合（阶段）只能指定自己，群体锦囊引擎也会整张拒绝
    const onlySelf = (active.useOnlySelfTurn !== undefined && active.useOnlySelfTurn === state.turnSerial)
        || !!active.onlySelfTargetPhase
    if (onlySelf && SELF_ONLY_FORBIDDEN_TRICKS.has(card.name)) {
        return '【惴恐】：本回合使用牌只能指定自己为目标'
    }
    if (active.cannotUseTrickTurn !== undefined && active.cannotUseTrickTurn === state.turnSerial
        && card.category === CardCategory.TRICK) {
        return '【巧说】：本回合不能使用锦囊牌'
    }
    return undefined
}

/** 智迟（陈宫）此刻是否处于免疫：引擎按「受伤时的行动武将下标」判定 */
export function zhichiImmuneNow(state: GameState, index: number): boolean {
    const target = state.generals[index]
    return !!target && target.zhichiImmuneTurn !== undefined
        && target.zhichiImmuneTurn === state.activeGeneralIndex
}

/** 该角色能否被这张牌指定（帷幕 / 空城 / 拒战这类「指定目标」层面的限制） */
function targetAllowed(state: GameState, active: GeneralInstance, card: Card, index: number): boolean {
    const target = state.generals[index]
    if (!target?.alive) return false
    if (card.category === CardCategory.TRICK && isBlackCard(card) && hasSkill(target, 'jiaxu_weimu')) return false
    if (target.hand.length === 0 && hasSkill(target, 'zhugeliang_kongcheng')
        && (isSlashLikeCard(card) || card.name === TrickCardName.DUEL)) return false
    if (active.forbiddenTargetIndex === index && active.forbiddenTargetTurn === state.activeGeneralIndex) return false
    // 智迟（陈宫）：本回合【杀】与普通锦囊牌对其无效
    if (zhichiImmuneNow(state, index)
        && (isSlashLikeCard(card)
            || (card.category === CardCategory.TRICK && card.trickType !== TrickType.DELAYED))) {
        return false
    }
    // 判定区已废除（雄乱）：不能再指定延时锦囊
    if (target.abolishedJudgeZone
        && (card.name === TrickCardName.OVERINDULGENCE || card.name === TrickCardName.SUPPLY_SHORTAGE)) {
        return false
    }
    const selfOnly = (active.useOnlySelfTurn !== undefined && active.useOnlySelfTurn === state.turnSerial)
        || !!active.onlySelfTargetPhase
    if (selfOnly && index !== state.activeGeneralIndex) return false
    return true
}

/** 顺手牵羊 / 兵粮寸断的距离限制（奇才无视） */
function nearOnly(state: GameState, active: GeneralInstance, targetIndex: number): boolean {
    if (hasSkill(active, 'huangyueying_qicai')) return true
    const target = state.generals[targetIndex]
    if (!target) return false
    return getAttackRange(active, target, state.generals).distance <= 1
}

export function cardUseInfo(state: GameState, playerId: string, cardId: string): CardUseInfo {
    const active = getActiveGeneral(state)
    if (!active || active.playerId !== playerId) {
        return { usable: false, targets: [], reason: '现在不是你的出牌阶段' }
    }
    if (state.turnPhase !== TurnPhase.ACTION) {
        return { usable: false, targets: [], reason: '当前不是出牌阶段' }
    }
    const card = active.hand.find((c) => c.id === cardId)
    if (!card) return { usable: false, targets: [], reason: '手牌里没有这张牌' }

    const blocked = useBlockReason(state, active, card)
    if (blocked) return { usable: false, targets: [], reason: blocked }

    // 龙怒（神刘备）阳形态：红色手牌均视为火【杀】，仍计【杀】的次数。
    // 次数用完时这些红牌（含红桃/方块锦囊）也出不去，不能按原牌名推荐。
    const longnuRed = card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
    if (active.longnuFirePhase && longnuRed
        && card.category !== CardCategory.EQUIPMENT
        && card.name !== BasicCardName.PEACH && card.name !== BasicCardName.WINE
        && state.attackUsedThisTurn >= slashQuota(state, active)) {
        return { usable: false, targets: [], reason: '【龙怒】：红牌视为火【杀】，【杀】的次数已用完' }
    }

    // 龙怒（神刘备）阴形态：锦囊牌均视为雷【杀】，只能按【杀】指定一名攻击范围内的其他角色，
    // 群体/多目标锦囊（铁索连环等）与远距离锦囊都出不去。
    if (active.longnuThunderPhase && card.category === CardCategory.TRICK
        && card.name !== TrickCardName.NEGATE) {
        const targets = state.generals
            .map((_, i) => i)
            .filter((i) => i !== state.activeGeneralIndex
                && targetAllowed(state, active, card, i)
                && getAttackRange(active, state.generals[i], state.generals).inRange)
        return targets.length > 0
            ? { usable: true, targets }
            : { usable: false, targets: [], reason: '【龙怒】：锦囊视为雷【杀】，攻击范围内没有目标' }
    }

    if (card.category === CardCategory.EQUIPMENT) return { usable: true, targets: [] }

    if (isSlashLikeCard(card)) {
        if (state.attackUsedThisTurn >= slashQuota(state, active)) {
            return { usable: false, targets: [], reason: '本回合使用【杀】的次数已用完' }
        }
        const targets = state.generals
            .map((_, i) => i)
            .filter((i) => i !== state.activeGeneralIndex
                && targetAllowed(state, active, card, i)
                && getAttackRange(active, state.generals[i], state.generals).inRange)
        return targets.length > 0
            ? { usable: true, targets }
            : { usable: false, targets: [], reason: '攻击范围内没有可选目标' }
    }

    if (card.name === BasicCardName.PEACH) {
        return active.hp < active.maxHp
            ? { usable: true, targets: [] }
            : { usable: false, targets: [], reason: '体力已满，不能使用【桃】' }
    }
    if (card.name === BasicCardName.WINE) {
        return active.wineDrunk
            ? { usable: false, targets: [], reason: '本回合已经喝过【酒】' }
            : { usable: true, targets: [] }
    }
    if (card.name === BasicCardName.DODGE) {
        return { usable: false, targets: [], reason: '【闪】只能在响应时使用', responseOnly: true }
    }
    if (card.name === TrickCardName.NEGATE) {
        return { usable: false, targets: [], reason: '【无懈可击】只能在响应时使用', responseOnly: true }
    }
    if (ENGINE_TARGET_TRICKS.has(card.name)) return { usable: true, targets: [] }

    if (card.name === TrickCardName.IRON_CHAIN) {
        const targets = state.generals
            .map((_, i) => i)
            .filter((i) => targetAllowed(state, active, card, i))
        return targets.length > 0
            ? { usable: true, targets }
            : { usable: false, targets: [], reason: '没有可选角色' }
    }

    if (OTHER_TARGET_TRICKS.has(card.name)) {
        const near = card.name === TrickCardName.STEAL || card.name === TrickCardName.SUPPLY_SHORTAGE
        const targets = state.generals
            .map((_, i) => i)
            .filter((i) => i !== state.activeGeneralIndex
                && targetAllowed(state, active, card, i)
                && (!near || nearOnly(state, active, i)))
        return targets.length > 0
            ? { usable: true, targets }
            : { usable: false, targets: [], reason: near ? '距离 1 以内没有可选目标' : '没有可选目标' }
    }

    // 未列入的锦囊交给引擎判断，默认按可用处理，避免误禁用
    return { usable: true, targets: [] }
}

/** 出牌阶段所有「现在就能用」的手牌 id */
export function usableCardIds(state: GameState, playerId: string): string[] {
    const active = getActiveGeneral(state)
    if (!active || active.playerId !== playerId) return []
    return active.hand
        .filter((card) => cardUseInfo(state, playerId, card.id).usable)
        .map((card) => card.id)
}
