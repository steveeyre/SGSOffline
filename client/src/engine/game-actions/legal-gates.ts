/**
 * 读牌期的合法性判据注册表。
 *
 * `legal-actions` 只做「这张手牌此刻能不能用 / 能不能当【杀】」的预测，
 * 不应该认识具体武将；技能包在模块求值时把自己的判据登记进来。
 * 与 `skill-registry` 同构，但不依赖结算层，避免 `legal-actions ↔ 技能包` 成环
 * （那条环曾让「诱进把整手牌封住时待劳仍可发动」这种候选层与结算层不一致的 bug 藏了很久）。
 *
 * 判据按 id 注册、按 id 取用：调用点位置保持原样，多条件同时成立时的报错优先级不变。
 */
import { CardCategory, CardSuit, TurnPhase, type Card, type GameState, type GeneralInstance } from 'sgsoffline-shared'
import { pendingCtx } from '../pending-context'

/** 手牌封锁判据的稳定 id（裸字符串契约，新增一处要同时补 legal-actions 的调用点） */
export type HandCardGateId = 'yujin' | 'xiace' | 'guqu' | 'zhouyu_shan_xianger'

/** 返回封锁原因表示此刻不能用；返回 undefined 表示放行 */
export type HandCardGate = (
    state: GameState,
    general: GeneralInstance,
    card: Card,
) => string | undefined

/**
 * 黠慧（董白）：带“黠慧”标记的牌，持有人体力值减少前不能使用 / 打出 / 弃置。
 *
 * 放在这里而不是技能包里，是因为「使用 / 打出 / 弃置」三条路的调用点分属
 * card-use、respond、turn-discard-phase 与 respond-confirm，
 * 而 P2 收敛后的 respond.ts 不允许再新增对具体武将包的 value 依赖（_import-guard-check 基线）。
 * 牌面只带 `xiahuiTagged` / `xiahuiHp` 两个裸字段，判定不依赖任何技能包状态。
 */
export function xiahuiLocksCard(
    holder: GeneralInstance | null | undefined,
    card: (Pick<Card, 'xiahuiTagged' | 'xiahuiHp'>) | null | undefined,
): boolean {
    if (!holder || !card || !card.xiahuiTagged) return false
    // 体力一旦低于打标值就永久解锁：清标记后不再拦任何一途
    if (holder.hp < (card.xiahuiHp ?? 0)) {
        card.xiahuiTagged = false
        card.xiahuiHp = undefined
        return false
    }
    return true
}

/** 鸡肋（杨修）：被声明类别的手牌不能使用、打出或弃置，直到来源自己的下个回合开始 */
export function jileiLocksCard(
    holder: GeneralInstance | null | undefined,
    card: (Pick<Card, 'category'>) | null | undefined,
): boolean {
    if (!holder || !card || !holder.jileiCategory) return false
    return holder.jileiCategory === card.category
}

/** 授符（张宝）：有“箓”的角色不能使用或打出与“箓”同类型的牌 */
export function zhangbaoLocksCard(
    holder: GeneralInstance | null | undefined,
    card: (Pick<Card, 'category'>) | null | undefined,
): boolean {
    if (!holder || !card || !holder.zhangbaoLuCard) return false
    return holder.zhangbaoLuCard.category === card.category
}

/** 司敌（SP曹真）：本阶段不能使用或打出与此前移去的“司”颜色相同的牌 */
export function caozhenSpSidiBlocksCard(
    holder: GeneralInstance | null | undefined,
    card: Pick<Card, 'suit'> | null | undefined,
): boolean {
    if (!holder || !card || !holder.caozhenSpSidiBanColor || card.suit === CardSuit.NONE) return false
    const isRed = card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
    return (holder.caozhenSpSidiBanColor === 'red') === isRed
}

/** 取书（袁涣）：发动后的那个出牌阶段内不能使用基本牌 */
export function yuanhuanQushuBlocksBasic(
    holder: GeneralInstance | null | undefined,
    card: Pick<Card, 'category'> | null | undefined,
    state: GameState,
): boolean {
    if (!holder || !card || card.category !== CardCategory.BASIC) return false
    if (!holder.yuanhuanQushuPhaseKey) return false
    if (state.turnPhase !== TurnPhase.ACTION) return false
    return state.turnSerial === holder.yuanhuanQushuTurnSerial
        && (state.actionPhaseSerial ?? 0) === (holder.yuanhuanQushuActionPhaseSerial ?? 0)
}

/**
 * 骁决（星颜良）：本回合只能使用或打出「因骁决重铸获得的牌」。
 * 生效条件：角色带有本回合的 xiaojueRestrictTurn；放行条件是牌 id 在 xiaojueAllowedCardIds 中。
 */
export function xiaojueRestrictsCard(
    state: GameState,
    holder: GeneralInstance | null | undefined,
    card: Pick<Card, 'id'> | null | undefined,
): boolean {
    if (!holder || !card) return false
    if (holder.xiaojueRestrictTurn === undefined || holder.xiaojueRestrictTurn !== state.turnSerial) return false
    return !(holder.xiaojueAllowedCardIds ?? []).includes(card.id)
}

/** 愎果（逄纪）：迸点没赢的角色本回合不能使用或打出与双方迸点牌类型相同的牌 */
export function pangjiBiguoBlocksCard(
    holder: GeneralInstance | null | undefined,
    card: Pick<Card, 'category'> | null | undefined,
    state?: GameState,
): boolean {
    if (!holder || !card || holder.pangjiBiguoBanTurn === undefined) return false
    if (state && holder.pangjiBiguoBanTurn !== state.turnSerial) return false
    return (holder.pangjiBiguoBanCategories ?? []).includes(String(card.category))
}

const handCardGates = new Map<HandCardGateId, HandCardGate>()

/** 登记一条手牌封锁判据（同一 id 重复登记视为初始化错误） */
export function registerHandCardGate(id: HandCardGateId, gate: HandCardGate): void {
    if (handCardGates.has(id)) throw new Error(`手牌封锁判据重复登记：${id}`)
    handCardGates.set(id, gate)
}

/** 取某条判据的封锁原因；未登记时按「不封锁」处理 */
export function handCardGateReason(
    id: HandCardGateId,
    state: GameState,
    general: GeneralInstance,
    card: Card,
): string | undefined {
    return handCardGates.get(id)?.(state, general, card)
}

/** 把某张手牌当【杀】使用的转化（判定与换牌面拆开，避免调用点各写一份） */
export interface SlashConversion {
    matches: (general: GeneralInstance, card: Card) => boolean
    convert: (card: Card) => Card
}

const slashConversions: SlashConversion[] = []

/** 登记一条「当【杀】使用」的转化 */
export function registerSlashConversion(conversion: SlashConversion): void {
    if (slashConversions.includes(conversion)) return
    slashConversions.push(conversion)
}

/** 这张手牌若可当【杀】使用，返回换过牌面的卡；否则 undefined */
export function slashConversionFor(general: GeneralInstance, card: Card): Card | undefined {
    for (const conversion of slashConversions) {
        if (conversion.matches(general, card)) return conversion.convert(card)
    }
    return undefined
}

/** 可主动当【杀】使用的基本牌转化（如谋赵云龙胆）；与「打出」转化分开，避免拦截桃 / 酒的原用途 */
export interface SlashUseConversion {
    matches: (general: GeneralInstance, card: Card) => boolean
    convert: (card: Card) => Card
    onUsed?: (state: GameState, general: GeneralInstance, card: Card, converted: Card) => void
}

const slashUseConversions: SlashUseConversion[] = []

export function registerSlashUseConversion(conversion: SlashUseConversion): void {
    if (slashUseConversions.includes(conversion)) return
    slashUseConversions.push(conversion)
}

export function slashUseConversionFor(general: GeneralInstance, card: Card): SlashUseConversion | undefined {
    for (const conversion of slashUseConversions) {
        if (conversion.matches(general, card)) return conversion
    }
    return undefined
}


/** 鸱张（黄祖）：responder 能否以 played 响应牌（源牌 id 为 cardKey） */
export function chizhangBlocksCard(state: GameState, cardKey: string | undefined, responder: GeneralInstance, played: Card): boolean {
    const ban = state.chizhangBan
    if (!ban || !cardKey || ban.cardId !== cardKey) return false
    if (ban.turn !== state.turnSerial) return false
    if (state.generals[ban.userIndex] === responder) return false
    const color = played.suit === CardSuit.HEART || played.suit === CardSuit.DIAMOND ? 'red' : 'black'
    return ban.colors.includes(color)
}

/** 鸱张（黄祖）：按待响应上下文推断源牌并判断颜色封锁 */
export function chizhangBlocks(state: GameState, pending: Parameters<typeof pendingCtx>[0], responder: GeneralInstance, played: Card): boolean {
    const ctx = pendingCtx(pending)
    const attackCard = ctx.attackCard
    const legacyCardId: unknown = Reflect.get(ctx, 'cardId')
    const keys = [ctx.sourceCardId, ctx.attackCardId, ctx.duelCardId, legacyCardId, attackCard?.id]
        .filter((x): x is string => typeof x === 'string')
    return keys.some(k => chizhangBlocksCard(state, k, responder, played))
}
