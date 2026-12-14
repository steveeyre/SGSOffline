/**
 * 局面特征的「公开信息扩展包」：在 15 维基础差分之外，补四族信息。
 *
 * 为什么要拆出来：`ai-value.ts` 只依赖 shared 与牌堆元数据，特征全是「数张数」；
 * 后验关键牌要读 `ai-memory` 的 `guessHand`、威胁分级要读 `ai-taunt` 的 `tauntVector`、
 * 剩余行动数要读 `ai-forecast` 的 `teamView`——这些模块又反过来依赖引擎状态，
 * 直接塞进 `ai-value.ts` 会把「价值模型」和「推理模块」编成一张乱网。这里单向依赖它们，
 * `ai-value.ts` 只 import 本模块，依赖图仍然是一棵树。
 *
 * 口径三条（写死在这里，避免以后各加各的）：
 * 1. 只读公开信息：自己的手牌算公开（对本人），敌人的手牌只用后验，不读暗牌；
 * 2. 全部归一到 [-1, 1]，与 15 维基础特征同量纲，权重才可比较；
 * 3. 全部按「越大越好」排向，只有 `foe_*_risk` 四维是「越大越糟」（留符号由拟合决定，
 *    所以不进 `NON_NEGATIVE_VALUE_DIMS`）。
 *
 * 权重默认全 0：本模块只是把量算出来，改行为要走 `value:promote` 两道门。
 */
import {
    BasicCardName, CardCategory, Faction, SeatRole, TrickCardName, type GameState,
} from 'sgsoffline-shared'
import { guessHand } from './ai-memory'
import { teamView } from './ai-forecast'
import { threatLevel } from './ai-taunt'
import { getGeneralById } from './generals'

/** 与 `ai-value.ts` 的 VALUE_FEATURES 尾部对应，顺序即下标 */
export const PUBLIC_VALUE_FEATURES = [
    // 威胁分级：谁的场面更有压迫感（不只数血量和手牌）
    'threat_sum_gap',
    'threat_max_gap',
    // 剩余行动数：本大回合还剩几个人能动
    'actions_left_gap',
    // 我方手牌里的关键牌存量（防守资源，与 hand_diff 的张数不同）
    'our_slash_supply',
    'our_dodge_supply',
    'our_peach_supply',
    'our_negate_supply',
    // 敌方关键牌后验：斩杀窗口、杀的命中率、锦囊能不能落地
    'foe_slash_risk',
    'foe_dodge_risk',
    'foe_peach_risk',
    'foe_negate_risk',
    // 信息量：敌人手牌里已确知的比例（越高越敢做精确决策）
    'known_foe_ratio',
    // 牌堆质量：残局摸到的牌是杀还是闪，直接决定还能不能推进
    'deck_slash_density',
    'deck_defense_density',
    // 距离与防护：攻击范围、残血角色身上的甲
    'attack_range_gap',
    'armor_on_wounded_gap',
    'hand_per_hp_gap',
    // 武将本身的技能价值（静态强度差，与局面无关的那一层）
    'skill_value_gap',
    // 敌方手牌被压到体力以下的程度（防御资源枯竭）
    'foe_hand_deficit',
] as const

/** 技能数缓存：`getGeneralById` 是线性扫全表，特征是要按决策点反复取的 */
const skillCountCache = new Map<string, number>()

function skillCountOf(generalId: string, acquired: readonly string[] = []): number {
    let base = skillCountCache.get(generalId)
    if (base === undefined) {
        base = getGeneralById(generalId)?.skills?.length ?? 0
        skillCountCache.set(generalId, base)
    }
    return base + acquired.length
}

function clampUnit(value: number): number {
    return Math.max(-1, Math.min(1, value))
}

/** 该阵营对应的玩家 id（两方模式下一一对映） */
function playerIdOf(state: GameState, faction: Faction): string | undefined {
    for (const id of Object.keys(state.players ?? {})) {
        if (state.players[id]?.faction === faction) return id
    }
    return undefined
}

/**
 * 19 维公开信息特征，顺序与 `PUBLIC_VALUE_FEATURES` 一致。
 * 没有对应玩家（观战 / 未开局）时全 0，与「未知即中性」一致。
 */
export function publicValueFeatures(state: GameState, faction: Faction): number[] {
    const zeros = new Array<number>(PUBLIC_VALUE_FEATURES.length).fill(0)
    const playerId = playerIdOf(state, faction)
    if (!playerId) return zeros

    let ourThreatSum = 0
    let foeThreatSum = 0
    let ourThreatMax = 0
    let foeThreatMax = 0
    let ourWoundedArmor = 0
    let foeWoundedArmor = 0
    let ourHand = 0
    let foeHand = 0
    let ourHp = 0
    let foeHp = 0
    let ourRange = 0
    let foeRange = 0
    let ourSkills = 0
    let foeSkills = 0
    let foeHandWeighted = 0
    let foeHpWeighted = 0
    const foes: number[] = []
    for (let index = 0; index < state.generals.length; index++) {
        const g = state.generals[index]
        if (!g?.alive) continue
        const mine = g.faction === faction
        const threat = threatLevel(state, g)
        const range = g.equip.weapon?.attackRange ?? 1
        const skills = skillCountOf(g.generalId, g.acquiredSkills ?? [])
        const wounded = g.hp < g.maxHp && !!g.equip.armor
        if (mine) {
            ourThreatSum += threat
            ourThreatMax = Math.max(ourThreatMax, threat)
            ourWoundedArmor += wounded ? 1 : 0
            ourHand += g.hand.length
            ourHp += Math.max(1, g.hp)
            ourRange = Math.max(ourRange, range)
            ourSkills += skills
        } else {
            foeThreatSum += threat
            foeThreatMax = Math.max(foeThreatMax, threat)
            foeWoundedArmor += wounded ? 1 : 0
            foeHand += g.hand.length
            foeHp += Math.max(1, g.hp)
            foeRange = Math.max(foeRange, range)
            foeSkills += skills
            foeHandWeighted += Math.max(0, g.hand.length - Math.max(0, g.hp))
            foeHpWeighted += Math.max(1, g.hp)
            foes.push(index)
        }
    }

    // 我方关键牌存量与剩余行动数：teamView 是同一份口径，直接复用
    const view = teamView(state, playerId)

    // 敌方关键牌后验：只取「最危险的那一个」，因为一次结算只打一个目标
    let foeSlash = 0
    let foeDodge = 0
    let foePeach = 0
    let foeNegate = 0
    let knownRatio = 0
    for (const index of foes) {
        const guess = guessHand(state, playerId, index)
        foeSlash = Math.max(foeSlash, guess.atLeastOneKey('slash'))
        foeDodge = Math.max(foeDodge, guess.atLeastOneKey('dodge'))
        foePeach = Math.max(foePeach, guess.atLeastOneKey('peach'))
        foeNegate = Math.max(foeNegate, guess.atLeastOneKey('negate'))
        knownRatio += guess.knownRatio
    }
    if (foes.length > 0) knownRatio /= foes.length

    // 牌堆质量：残局靠摸牌推进，摸到杀和摸到闪是两种命运
    let deckSlash = 0
    let deckDefense = 0
    for (const card of state.deck) {
        if (card.category === CardCategory.BASIC && card.name === BasicCardName.ATTACK) deckSlash += 1
        else if (card.category === CardCategory.BASIC
            && (card.name === BasicCardName.DODGE || card.name === BasicCardName.PEACH)) deckDefense += 1
    }
    const deckSize = Math.max(1, state.deck.length)

    return [
        clampUnit((ourThreatSum - foeThreatSum) / 12),
        clampUnit((ourThreatMax - foeThreatMax) / 3),
        clampUnit((view.ourRemainingTurns - view.enemyRemainingTurns) / 6),
        clampUnit(view.slashes / 4),
        clampUnit(view.dodges / 4),
        clampUnit(view.peaches / 3),
        clampUnit(view.negates / 2),
        clampUnit(foeSlash),
        clampUnit(foeDodge),
        clampUnit(foePeach),
        clampUnit(foeNegate),
        clampUnit(knownRatio),
        clampUnit(deckSlash / deckSize),
        clampUnit(deckDefense / deckSize),
        clampUnit((ourRange - foeRange) / 4),
        clampUnit((ourWoundedArmor - foeWoundedArmor) / 2),
        clampUnit((ourHand / ourHp) - (foeHand / Math.max(1, foeHp))),
        clampUnit((ourSkills - foeSkills) / 8),
        clampUnit(foeHandWeighted / Math.max(1, foeHpWeighted)),
    ]
}

