/**
 * 武将操作手册：按武将/技能登记的专属操作事实。
 *
 * 通用规则 AI 只读这里的结论，不再在各处重复写技能名判断；
 * 新增武将时在此登记一条即可被拆牌、弃牌、选目标等逻辑共用。
 * 这里的每条结论都必须与 game-actions/index.ts 的实际结算一致，否则 AI 会做出引擎拒绝的操作。
 *
 * 已登记：奇才（拆牌目标过滤）、杀伤害加成来源、青囊（主动治疗）、拆牌位选择、
 * 断粮（合法目标）、解烦（目标阵营）、崩坏与将驰（选项取舍）、胆守（牌差取舍）。
 */
import { BasicCardName, Card, CardCategory, CardSuit, EquipSlot, EquipmentCardName, Faction, GameState, SeatRole, TrickCardName, TrickType } from 'sgsoffline-shared'
import { cardNeedScore } from './ai-synergy'
import { damageAppetite, damageSeverity, effectiveDamage } from './ai-damage'
import { generalHasSkillMaybe } from './skill-state'
import { activeAbility, focusMargin } from './ai-taunt'
import { getAttackRange } from './game-state'
import { isSlashName } from './card-utils'
import { getGeneralById } from './generals'
import { isLordRole } from './lord-role'
import { getCentralCards, kingdomOf } from './game-actions/base'
import { aiHasWeapon } from './ai-equip'

export type GeneralView = GameState['generals'][number]

/**
 * 奇才（黄月英/界黄月英）：其他角色弃置其装备区里的防具牌时，取消之。
 *
 * 判定只看技能 id：game-actions/index.ts 的 TRICK_TARGET_CARD_PICK 对拥有【奇才】的角色
 * 一律取消防具的弃置（removeCardFromHandOrEquip 那条路径另加了界黄月英限定，两处不一致）。
 * 手册按更宽的那条走，否则 AI 选防具会被引擎拒绝，整张拆/顺锦囊白费。
 */
function hasQicaiArmorShield(g: GeneralView): boolean {
    return generalHasSkillMaybe(g, 'huangyueying_qicai')
}

/**
 * 该武将装备区里的某个牌位能否被对手拆/顺/弃置。
 * 返回 false 表示技能会取消这次弃置，AI 不应把它作为目标。
 */
export function equipSlotIsStealable(g: GeneralView, slot: EquipSlot): boolean {
    if (slot === EquipSlot.ARMOR && hasQicaiArmorShield(g)) return false
    return true
}

/** 该武将装备区里所有可被对手拆/顺的牌位（按武器→防具→坐骑顺序） */
export function stealableEquipSlots(g: GeneralView): EquipSlot[] {
    return [EquipSlot.WEAPON, EquipSlot.ARMOR, EquipSlot.PLUS_HORSE, EquipSlot.MINUS_HORSE, EquipSlot.TREASURE]
        .filter((slot) => !!g.equip[slot] && equipSlotIsStealable(g, slot))
}

/**
 * 拆/顺/寒冰剑该拿走哪个牌位：按牌的价值挑最高的那一张，而不是固定取第一个。
 * 目标有八卦阵时先拆防具，比固定先拆武器更划算。
 */
export function bestStealSlot(g: GeneralView, valueOf: (card: Card) => number): EquipSlot | undefined {
    let best: EquipSlot | undefined
    let bestValue = -Infinity
    for (const slot of stealableEquipSlots(g)) {
        const card = g.equip[slot]
        if (!card) continue
        const value = valueOf(card)
        if (value > bestValue) {
            bestValue = value
            best = slot
        }
    }
    return best
}

/** 【杀】伤害加成的公开来源 */
export interface SlashBonus {
    amount: number
    reasons: string[]
}

/**
 * 该角色打出【杀】时能吃到的伤害加成，只算公开可判断的来源。
 *
 * 必须与 game-actions/index.ts 的 calcKillDamage 对齐，否则 AI 会误判「这一刀痛不痛」，
 * 从而错判该不该留【闪】。
 *
 * 酒只绑定紧跟着的那一张【杀】。结算 current 时酒还没被 consumeWineBonus 清掉，
 * 所以酒要看 wineDrunk / wineBonusAttackNo；future 不含酒——之后还能不能吃到酒杀，
 * 取决于对手手里还有没有【酒】，由调用方按明牌另判。
 *
 * @param which current = 正在结算的这一刀；future = 之后还能打出的下一刀
 */
export function slashDamageBonus(
    state: GameState,
    attacker: GeneralView | undefined,
    target: GeneralView | undefined,
    which: 'current' | 'future',
): SlashBonus {
    let amount = 0
    const reasons: string[] = []
    // 伤害来源不可知（例如从日志推断出的结算）时按无加成处理
    if (!attacker) return { amount, reasons }
    const add = (label: string): void => {
        amount += 1
        reasons.push(label)
    }

    // 忠义（关羽）：武将有“忠义”牌的角色使用【杀】无视防具且伤害+1
    if ((attacker.zhongyiCards?.length ?? 0) > 0) add('忠义')
    if (which === 'current') {
        const wine = attacker.wineDrunk === true
            || (attacker.wineBonusAttackNo !== undefined && attacker.wineBonusAttackNo === state.slashUsedThisTurn)
        if (wine) add('酒')
    }
    if (attacker.luoyiActive) add('裸衣')
    if ((attacker.wangyueSlashDamageBonus ?? 0) > 0 && generalHasSkillMaybe(attacker, 'wangyue_jiandao')) {
        amount += attacker.wangyueSlashDamageBonus!
        reasons.push('剑道')
    }
    if (attacker.longhunBonus) add('龙魂')
    if (target) {
        if (aiHasWeapon(state, attacker, EquipmentCardName.GUDING_BLADE) && target.hand.length === 0) {
            add('古锦刀')
        }
        if ((attacker.liegongBonusTargets ?? []).includes(state.generals.indexOf(target))) add('烈弓')
    }
    if (attacker.paoxiaoBonus) add('咆哮')
    return { amount, reasons }
}

/**
 * 青囊（华佗）：出牌阶段限一次，弃一张手牌令一名已受伤角色回复 1 点体力。
 *
 * 引擎（handleUseSkillImpl 的 huatuo_qingnang）要求 cardIds 恰好 1 张、targets 恰好 1 名且未满血，
 * 弃的是手牌（不含装备区），限一次由 skillsUsedThisTurn 记录。
 * 通用出牌表此前没有为它生成候选，自对弈 400 局里华佗 1354 次出牌决策一次都没发动过青囊。
 */
export function canUseQingnang(general: GeneralView, currentTurn?: number): boolean {
    if (!generalHasSkillMaybe(general, 'huatuo_qingnang') || general.hand.length === 0) return false
    // 界华佗：弃置红色牌才能在本阶段再发动一次，否则本回合已用掉
    if (general.generalId === 'huatuo_jie') {
        return !(general.qingnangTurn === currentTurn && !general.qingnangRepeat)
    }
    return !general.skillsUsedThisTurn.includes('huatuo_qingnang')
}

export interface QingnangPlan {
    targetIndex: number
    cardId: string
}

/**
 * 青囊给敌人回血的极少数例外：对方 1 点体力且未觉醒，回成 2 点正好阻止其觉醒
 * （魂姿：准备阶段体力值为 1 时觉醒获得英姿+英魂——孙策/界孙策/孙翊）。
 * 其余给敌人回血一律视为净亏。
 */
function qingnangEnemyHealDeniesBenefit(g: GeneralView): boolean {
    if (g.hp !== 1 || g.awakened) return false
    return generalHasSkillMaybe(g, 'sunce_hunzi')
        || generalHasSkillMaybe(g, 'sunce_jie_hunzi')
        || generalHasSkillMaybe(g, 'sunyi_hunzi')
}

/**
 * 选出青囊的最优目标（用户校准）：
 * - 通常只对己方使用；敌方仅「给他回血反而能阻止他获得收益」时例外（魂姿 1 血将觉醒）。
 * - 自己不加血就要弃牌（手牌 > 体力，回合结束要弃牌、留不住更多用于急救的红牌）时，自己优先。
 * - 然后己方优先，其中主帅/主公优先（统率三军里主帅阵亡即负）。
 * - 同为己方非主公时，体力最低的优先（最危险的人先回）。
 * - 先过牌再青囊由出牌评分侧（cyclePending / 报价上限）保证，这里只选目标与弃牌。
 */
export function pickQingnangPlan(
    general: GeneralView,
    selfIndex: number,
    generals: GameState['generals'],
    playerFaction: string | undefined,
    currentTurn?: number,
): QingnangPlan | null {
    if (!canUseQingnang(general, currentTurn) || !playerFaction) return null
    // 界华佗本回合已青囊过的角色不能再选（引擎按 qingnangTurn + qingnangTargets 拦截）
    const treated = general.qingnangTurn === currentTurn ? (general.qingnangTargets ?? []) : []
    const selfOverflow = (index: number): boolean => index === selfIndex
        && general.hp < general.maxHp && general.hand.length > general.hp
    const wounded = generals
        .map((g, index) => ({ g, index }))
        .filter(({ g, index }) => g.alive && g.hp < g.maxHp && !treated.includes(index)
            && (g.faction === playerFaction || qingnangEnemyHealDeniesBenefit(g)))
        .sort((a, b) => {
            const aSelf = selfOverflow(a.index) ? 1 : 0
            const bSelf = selfOverflow(b.index) ? 1 : 0
            if (aSelf !== bSelf) return bSelf - aSelf
            const aAlly = a.g.faction === playerFaction
            const bAlly = b.g.faction === playerFaction
            if (aAlly !== bAlly) return aAlly ? -1 : 1
            const aCmd = isLordRole(a.g.seatRole) ? 1 : 0
            const bCmd = isLordRole(b.g.seatRole) ? 1 : 0
            if (aCmd !== bCmd) return bCmd - aCmd
            if (a.g.hp !== b.g.hp) return a.g.hp - b.g.hp
            return a.index === selfIndex ? -1 : b.index === selfIndex ? 1 : a.index - b.index
        })
    const best = wounded[0]
    if (!best) return null
    const card = [...general.hand].sort((a, b) => a.value - b.value)[0]
    if (!card) return null
    return { targetIndex: best.index, cardId: card.id }
}

export interface JieyinPaymentOptions {
    /** 敌方场上是否有【古锭刀】（目标空手时杀伤害 +1） */
    enemyHasGuding: boolean
    selfHp: number
    selfMaxHp: number
}

/**
 * 结姻（经典孙尚香）：弃两张手牌，自己与一名已受伤男性各回复 1 点。
 *
 * 支付按当前局面的保留值取最低的两张——用户口径：
 * 「非桃低价值牌」的说法很怪，低价值是相对的，特定时候桃也可能是低价值牌
 * （例如自己满血、队友桃够分时，桃并不比其他牌更该留）。所以不再一律排除【桃】。
 * 通常 2 牌换 2 血是赚的，但要避免因此严重削弱防御：
 *   - 敌方有【古锭刀】时，付完若自己空手，下一刀杀伤害 +1（见 slashDamageBonus）；
 *   - 付完一张手牌都不剩且自己体力 ≤ 2（残血裸奔）。
 * 命中防御红线时返回 null（不发动）。
 */
export function pickJieyinPayment(
    hand: readonly Card[],
    keepOf: (card: Card) => number,
    options: JieyinPaymentOptions,
): Card[] | null {
    if (hand.length < 2) return null
    const paid = [...hand].sort((a, b) => keepOf(a) - keepOf(b)).slice(0, 2)
    const remaining = hand.length - 2
    if (remaining === 0 && options.enemyHasGuding) return null
    if (remaining === 0 && options.selfHp <= 2) return null
    return paid
}

export interface RendeOpportunityOptions {
    state?: GameState
    selfIndex?: number
    /** 与 allies 对齐的座位下标（用于行动顺序与集火判断） */
    allyIndices?: number[]
}

export interface RendeOpportunity {
    trigger: boolean
    wantHeal: boolean
    wantRelief: boolean
    /** 刘备不是集火目标时，被集火且手牌厚度不足的队友 */
    focusAllyIndex?: number
    /** 下一位连续行动的队友：可将延时锦囊交给他决定何时使用 */
    deferAllyIndex?: number
    deferCardIds: string[]
}

function nextAliveAfter(state: GameState, selfIndex: number): number | undefined {
    const n = state.generals.length
    for (let step = 1; step < n; step++) {
        const i = (selfIndex + step) % n
        if (state.generals[i]?.alive) return i
    }
    return undefined
}


/**
 * 队友给牌 / 给资源的对象限制：
 * 空城诸葛亮在没有轮到他行动时会因收到牌而失去空城，除非他马上行动（当前行动者或下一位存活角色）。
 */
export function kongchengGiftBlocked(state: GameState | undefined, receiverIndex: number): boolean {
    if (!state || receiverIndex < 0) return false
    const g = state.generals[receiverIndex]
    if (!g?.alive || g.hand.length !== 0 || !generalHasSkillMaybe(g, 'zhugeliang_kongcheng')) return false
    const active = state.activeGeneralIndex
    if (typeof active !== 'number' || receiverIndex === active) return false
    return nextAliveAfter(state, active) !== receiverIndex
}

function isDeferrableCard(card: Card): boolean {
    return card.trickType === TrickType.DELAYED
        || card.name === TrickCardName.OVERINDULGENCE
        || card.name === TrickCardName.SUPPLY_SHORTAGE
        || card.name === TrickCardName.LIGHTNING
}

/**
 * 仁德（刘备）：给牌换回血 / 牌差 / 保护集火队友 / 把后发牌交给连续行动的队友。
 *
 * 给牌按需分配，不把【桃】特殊排除；手牌超过体力时给出以避免弃牌，
 * 集火队友手牌厚度不足时即使废牌也能挡一次拆顺。
 */
export function rendeOpportunity(
    active: GeneralView,
    allies: GeneralView[],
    healedThisTurn: boolean,
    options: RendeOpportunityOptions = {},
): RendeOpportunity {
    const { state, selfIndex } = options
    const wantHeal = active.hp < active.maxHp && !healedThisTurn
    const wantRelief = active.hand.length > active.hp
    const allyShort = allies.some((g) => g.alive && g.hand.length <= 1)
    const selfFocused = !!state && selfIndex !== undefined && focusMargin(state, selfIndex) > 0
    const allyEntries = allies.map((g, i) => ({ g, index: options.allyIndices?.[i] ?? -1 }))
    const focusAllyIndex = state && !selfFocused
        ? allyEntries
            .filter(({ g, index }) => index >= 0 && g.alive
                && focusMargin(state, index) > 0 && g.hand.length <= 2)
            .sort((a, b) => focusMargin(state, b.index) - focusMargin(state, a.index)
                || a.g.hand.length - b.g.hand.length || a.index - b.index)[0]?.index
        : undefined
    const nextIndex = state && selfIndex !== undefined ? nextAliveAfter(state, selfIndex) : undefined
    const nextAlly = nextIndex !== undefined
        ? allyEntries.find(({ g, index }) => index === nextIndex && g.alive)
        : undefined
    const deferCards = active.hand.filter(isDeferrableCard)
    const deferAllyIndex = nextAlly && deferCards.length > 0 ? nextAlly.index : undefined
    const canGive = active.hand.length >= 2
    return {
        trigger: canGive && (wantHeal || wantRelief || allyShort
            || focusAllyIndex !== undefined || deferAllyIndex !== undefined),
        wantHeal,
        wantRelief,
        focusAllyIndex,
        deferAllyIndex,
        deferCardIds: deferCards.map((card) => card.id),
    }
}

export interface YijiPickerOptions {
    state?: GameState
    cards?: readonly Card[]
}

function isYijiUsableBySelf(card: Card): boolean {
    return isSlashName(card.name)
        || card.category === CardCategory.EQUIPMENT
        || card.name === BasicCardName.DODGE
        || card.name === BasicCardName.PEACH
        || card.name === BasicCardName.WINE
}

/** 正在行动 +24；下一位存活角色 +14；再下一位 +6。 */
function yijiActionOrderBonus(state: GameState | undefined, index: number): number {
    if (!state?.generals?.length) return 0
    const active = state.activeGeneralIndex
    if (index === active) return 24
    const n = state.generals.length
    let rank = 0
    for (let step = 1; step < n; step++) {
        const i = (active + step) % n
        if (!state.generals[i]?.alive) continue
        rank++
        if (i === index) return rank === 1 ? 14 : rank === 2 ? 6 : 0
    }
    return 0
}

function yijiLordUnderPressure(state: GameState | undefined, g: GeneralView, index: number): boolean {
    if (!isLordRole(g.seatRole)) return false
    if (g.hp <= 2) return true
    if (g.hp < g.maxHp && g.hand.length <= 2) return true
    return !!state && focusMargin(state, index) > 0 && g.hand.length <= 2
}

function yijiFocusThicknessBonus(state: GameState | undefined, g: GeneralView, index: number): number {
    if (!state || focusMargin(state, index) <= 0) return 0
    return Math.max(0, 3 - g.hand.length) * 6
}

/**
 * 遗计（郭嘉）：摸到的两张牌交给需求最高的人。
 * 正在/即将行动的队友优先；主帅只在面临生存压力时优先；
 * 缺牌和手牌厚度不足（尤其是集火目标）都算需求，郭嘉自己只留能用上的牌。
 */
export function pickYijiReceiver(
    generals: GameState['generals'],
    selfIndex: number,
    faction: Faction | undefined,
    options: YijiPickerOptions = {},
): number {
    const { state, cards } = options
    const receivers = generals
        .map((g, index) => ({ g, index }))
        .filter(({ g, index }) => g.alive && g.faction === faction && !kongchengGiftBlocked(state, index))
    const pickedCards = cards ?? []
    const hasCards = pickedCards.length > 0
    const selfUsable = hasCards && pickedCards.some(isYijiUsableBySelf)
    const need = ({ g, index }: { g: GeneralView; index: number }): number => {
        const base = hasCards
            ? pickedCards.reduce((sum, card) =>
                sum + cardNeedScore(g, card) - (isLordRole(g.seatRole) ? 12 : 0), 0) / pickedCards.length
            : Math.max(0, 3 - g.hand.length) * 6 + (g.maxHp - g.hp) * 8
        const lordBonus = yijiLordUnderPressure(state, g, index) ? 28 : 0
        const orderBonus = yijiActionOrderBonus(state, index)
        const focusBonus = yijiFocusThicknessBonus(state, g, index)
        const selfPenalty = index === selfIndex ? (hasCards ? (selfUsable ? 0 : -14) : -6) : 0
        return base + lordBonus + orderBonus + focusBonus + selfPenalty
    }
    const best = [...receivers].sort((a, b) => need(b) - need(a) || a.index - b.index)[0]
    return best ? best.index : -1
}

/**
 * 天香（小乔/界小乔）：把伤害转移给谁，以及界天香的后续二选一。
 *
 * 经典版：转移后目标「受到这份伤害」并「摸X张牌」（X=目标已损失体力）——
 * 受伤与摸牌是两个连续、都会发生的动作，不存在二选一；小乔只要有♥牌通常都会转移伤害保自己的血线。
 * 界天香是防止伤害后二选一：
 *   damage：来源对其造成 1 点伤害（结算防具/受伤技能），存活则摸已损失体力张（至多 5）；
 *   lose：失去 1 点体力（不触发受伤技能、不摸牌），并获得小乔弃置的牌。
 * 界版对敌方通常选 lose 绕开卖血与摸牌；能击杀或避免送高价值牌时选 damage；
 * 卖血队友（郭嘉/曹操等）则相反，damage 触发卖血与摸牌，通常优于 lose。
 */
const TIANXIANG_CARD_VALUE = 7

export interface TianxiangTargetOptions {
    attackerIndex?: number
    damageAmount?: number
    jie?: boolean
    discardedCard?: Card
}

export interface TianxiangTargetChoice {
    targetIndex: number
    score: number
}

function tianxiangDamageScore(
    target: GeneralView,
    isEnemyTarget: boolean,
    state: GameState | undefined,
    attacker: GeneralView | null | undefined,
    amount: number,
    ignoresArmor: boolean,
    drawCap?: number,
): number {
    const ctx = {
        state,
        source: attacker ?? undefined,
        amount,
        ...(ignoresArmor ? { ignoresArmor: true } : {}),
    }
    const severity = damageSeverity(target, ctx)
    const damage = ignoresArmor ? Math.max(0, amount) : effectiveDamage(target, ctx)
    let score = isEnemyTarget ? severity : -severity
    if (target.hp > damage) {
        let lost = Math.max(0, target.maxHp - (target.hp - damage))
        if (drawCap !== undefined) lost = Math.min(drawCap, lost)
        const drawValue = lost * TIANXIANG_CARD_VALUE
        score += isEnemyTarget ? -drawValue : drawValue
    }
    return score
}

function tianxiangHpLossScore(target: GeneralView, isEnemyTarget: boolean): number {
    const loss = target.hp <= 1
        ? (isLordRole(target.seatRole) ? 500 : 100)
        : 14 * (1 - 0.45 * damageAppetite(target))
    return isEnemyTarget ? loss : -loss
}

function tianxiangOptionScores(
    state: GameState,
    self: GeneralView,
    target: GeneralView,
    options: { attackerIndex?: number; discardedCard?: Card } = {},
): { damage: number; lose: number } {
    const isEnemyTarget = target.faction !== self.faction
    const attacker = options.attackerIndex !== undefined && options.attackerIndex >= 0
        ? state.generals[options.attackerIndex]
        : undefined
    const damage = tianxiangDamageScore(target, isEnemyTarget, state, attacker, 1, false, 5)
    const cardValue = options.discardedCard ? TIANXIANG_CARD_VALUE : 0
    const lose = tianxiangHpLossScore(target, isEnemyTarget)
        + (isEnemyTarget ? -cardValue : cardValue)
    return { damage, lose }
}

export function tianxiangTargetScore(
    state: GameState,
    self: GeneralView,
    target: GeneralView,
    options: TianxiangTargetOptions = {},
): number {
    const isEnemyTarget = target.faction !== self.faction
    const amount = Math.max(1, options.damageAmount ?? 1)
    const attacker = options.attackerIndex !== undefined && options.attackerIndex >= 0
        ? state.generals[options.attackerIndex]
        : undefined
    if (!options.jie) {
        return tianxiangDamageScore(target, isEnemyTarget, state, attacker, amount, true)
    }
    const scores = tianxiangOptionScores(state, self, target, {
        attackerIndex: options.attackerIndex,
        discardedCard: options.discardedCard,
    })
    return Math.max(scores.damage, scores.lose)
}

export function pickTianxiangTarget(
    state: GameState,
    selfIndex: number,
    options: TianxiangTargetOptions = {},
): TianxiangTargetChoice | null {
    const self = state.generals[selfIndex]
    if (!self?.alive) return null
    const candidates = state.generals
        .map((g, index) => ({ g, index }))
        .filter(({ g, index }) => g.alive && index !== selfIndex)
        .map(({ g, index }) => ({
            g,
            index,
            score: tianxiangTargetScore(state, self, g, options),
        }))
    if (candidates.length === 0) return null
    const best = [...candidates].sort((a, b) =>
        b.score - a.score
        || (a.g.faction !== self.faction ? 0 : 1) - (b.g.faction !== self.faction ? 0 : 1)
        || a.index - b.index)[0]
    return { targetIndex: best.index, score: best.score }
}

export function pickTianxiangOption(
    state: GameState,
    selfIndex: number,
    chosenIndex: number,
    options: { attackerIndex?: number; discardedCard?: Card } = {},
): 'damage' | 'lose' {
    const self = state.generals[selfIndex]
    const target = state.generals[chosenIndex]
    if (!self || !target) return 'lose'
    const { damage, lose } = tianxiangOptionScores(state, self, target, options)
    if (target.faction !== self.faction) return lose >= damage ? 'lose' : 'damage'
    return damage >= lose ? 'damage' : 'lose'
}

/**
 * 断粮（徐晃）：能否对目标合法使用。
 *
 * 引擎要求距离 1 以内；徐晃对距离 2 的角色无距离限制，界徐晃改为对手牌数不少于自己的角色无限制；
 * 黄月英的奇才同样无距离。判定区已废除或已有兵粮寸断时会被引擎拒绝，AI 不应出价。
 */
export function duanliangTargetLegal(active: GeneralView, target: GeneralView, distance: number): boolean {
    if (!target.alive || target.abolishedJudgeZone) return false
    if (target.judgeZone.some((c) => c.name === TrickCardName.SUPPLY_SHORTAGE)) return false
    if (generalHasSkillMaybe(active, 'huangyueying_qicai')) return true
    // 界徐晃：基 id 查询同样命中，先按形态分流
    if (generalHasSkillMaybe(active, 'xuhuang_jie_duanliang')) {
        return target.hand.length >= active.hand.length || distance <= 1
    }
    if (generalHasSkillMaybe(active, 'xuhuang_duanliang')) return distance <= 2
    return distance <= 1
}

export interface JiefanPlan {
    targetIndex: number
    enemies: number
}

/**
 * 解烦（韩当）：限定技的目标必须是己方。
 *
 * 目标为敌人时，己方角色会弃武器或让敌人摸牌，等于白送；目标为队友时，
 * 敌人只能弃武器或让队友摸牌。至少两名敌人在其攻击范围内才值得用。
 */
export function pickJiefanTarget(
    generals: GameState['generals'],
    faction: string | undefined,
    enemiesInRange: (targetIndex: number) => number,
): JiefanPlan | null {
    if (!faction) return null
    const plans = generals
        .map((g, index) => ({ g, index }))
        .filter(({ g }) => g.alive && g.faction === faction)
        .map(({ g, index }) => ({ g, index, enemies: enemiesInRange(index) }))
        .filter(({ enemies }) => enemies >= 2)
        .sort((a, b) => b.enemies - a.enemies
            || (isLordRole(b.g.seatRole) ? 1 : 0) - (isLordRole(a.g.seatRole) ? 1 : 0)
            || a.g.hand.length - b.g.hand.length
            || a.index - b.index)
    const best = plans[0]
    return best ? { targetIndex: best.index, enemies: best.enemies } : null
}

/**
 * 崩坏（董卓）：失去 1 点体力或减 1 点体力上限。
 *
 * 减上限只在当前体力高于新上限时才连带扣当前体力；已受伤时减上限不疼，
 * 满血时减上限等于双重损失，此时应选择失去体力。
 */
export function pickBanghuaiChoice(hp: number, maxHp: number): 'loseHp' | 'reduceMaxHp' {
    return hp < maxHp ? 'reduceMaxHp' : 'loseHp'
}

/**
 * 胆守（界朱然）：四项各只能执行一次，执行后须弃置「本次序号」张牌
 * （game-actions/index.ts 的 dsCost = min(dsItem, 手牌 + 装备)）。
 *
 * 代价与收益必须按相对牌差算，否则会高估③的价值：
 *   ① 弃敌方一张（lowValueCard 取敌方最低价值牌） / 弃自己 1 张 → 牌差 0
 *   ② 获得敌方一张（gainRandomCardFrom 随机）      / 弃自己 2 张 → 牌差 0
 *   ③ 对敌方造成 1 点伤害                          / 弃自己 3 张 → 牌差 -3
 *   ④ 双方各摸两张                                 / 弃自己 4 张 → 牌差 -4
 *
 * 所以①②是零牌差的纯收益，任何时候都优于③；③只留给斩杀线
 * （统率三军主帅阵亡即负，一点伤害换三张牌在斩杀上是划算的）。
 *
 * 统计上量不出差异：A/B 3000 种子 × 4 座位共 12000 局，Δ=+0.03%、p=0.80，
 * 因为胆守只占全部决策 0.29%。本条结论来自引擎结算的牌差推导，不是统计结论。
 */
export function pickDanshouChoice(
    options: readonly { action: string }[],
    targetIsEnemy: boolean,
    targetHp: number,
    cardCount: number,
): string {
    const has = (action: string): boolean => options.some((o) => o.action === action)
    if (targetIsEnemy) {
        if (targetHp <= 1 && has('3')) return '3'
        if (has('2') && cardCount >= 2) return '2'
        if (has('1') && cardCount >= 1) return '1'
        // ③要弃3张：手牌不足3张时只有斩杀才值得，平时别把自己打空
        if (has('3') && cardCount >= 3) return '3'
        // ④对敌人发动会白送其两张牌，没有可压制的选项时宁可不用
        return 'decline'
    }
    // 对队友：④各摸两张，是给核心队友补牌的主要手段（低手牌也可配合②先腾出收益）
    if (has('4') && cardCount >= 1) return '4'
    return 'decline'
}

/**
 * 禁酒（界高顺）：自己的【酒】一律视为点数为 K 的【杀】，且必须指定目标。
 *
 * 引擎在 handleBasicCard 的 WINE 分支里先判禁酒再判「已饮过酒」，所以持有禁酒时
 * 按【酒】喝掉必然报「请选择【杀】的目标」。自对弈 80 局里有 2 次整回合因此空过。
 */
export function jinjiuTurnsWineIntoSlash(general: GeneralView): boolean {
    return generalHasSkillMaybe(general, 'gaoshun_jinjiu')
}

/**
 * 矫诏（司马懿-竞）：被声明的牌仍留在手里，但只能通过矫诏本身打出。
 *
 * 引擎在 handleUseCardImpl 里对 jiaozhaoCardId 命中的牌先做矫诏分支，
 * 且该分支拒绝以自己为目标。若 AI 的常规出牌表把这牌当装备/锦囊打，
 * 就会撞上「【矫诏】不能指定自己为目标」而整张作废（自对弈 80 局 13 次）。
 */
export function isJiaozhaoSealed(general: GeneralView, cardId: string): boolean {    return !!general.jiaozhaoAs && general.jiaozhaoCardId === cardId
}

/**
 * 惴恐（界伏皇后）/ 龙临（闪赵云）：本回合或本阶段使用牌只能指定自己为目标。
 *
 * 引擎在 handleUseCardImpl 里对二者一视同仁（useOnlySelfTurn 按回合计、
 * onlySelfTargetPhase 按阶段计），任何指向他人的牌都会被整张拒绝。
 * AI 此前照常给杀、偷、拆、延时锦囊打分，被拒后该阶段直接空过。
 */
export function selfTargetOnly(state: GameState, general: GeneralView): boolean {
    if (general.onlySelfTargetPhase) return true
    return general.useOnlySelfTurn !== undefined && general.useOnlySelfTurn === state.turnSerial
}

/**
 * 拒战（严颜）：本回合不能对指定角色使用牌。
 *
 * 引擎在 handleUseCardImpl 里比对 general.forbiddenTargetIndices 与
 * forbiddenTargetTurn（记录的是"当前行动者"），命中其中任一角色就整张拒绝。
 * 只拦显式指定目标的牌：群体锦囊的 targetIndices 为空，引擎不会触发这条。
 */
export function juzhanForbiddenIndices(state: GameState, general: GeneralView): number[] {
    if (!general.forbiddenTargetIndices?.length) return []
    if (general.forbiddenTargetTurn !== state.activeGeneralIndex) return []
    return general.forbiddenTargetIndices
}

/**
 * 刚鲠（势田丰）：交出哪两张、能不能交。
 *
 * 牌只是从自己手里挪到队友手里，团队总数不变，所以**不需要是废牌**——
 * 旧口径只肯给 keepValue < 60 的牌，3 血武将常常一张都拿不出来，整局零触发。
 * 真正要守的两条：
 *   1. 交完以后回合结束时该队友仍要是「手牌数全场最多」，否则结算会变成弃他一张；
 *   2. 桃 / 闪 / 无懈这类关键牌（keepValue ≥ 80）不交，避免把一个战力点白送出去。
 */
export function ganggengPayCards(
    hand: readonly Card[],
    keepOf: (card: Card) => number,
    allyHandCount: number,
    topHandCount: number,
): Card[] | null {
    if (hand.length < 2) return null
    if (allyHandCount + 2 < topHandCount) return null
    const pay = [...hand].sort((a, b) => keepOf(a) - keepOf(b)).slice(0, 2)
    if (pay.length < 2) return null
    return pay.some((card) => keepOf(card) >= 80) ? null : pay
}

/**
 * 纠思（刘衿刘佩）：翻面换一张【杀】该打谁——**只有手里本来没有杀时才值得翻**。
 *
 * 翻面等于放弃下一个回合，成本极高。既然手上有杀时正常出牌就能做到同一件事，
 * 那纠思的唯一价值就是「没有杀，却差这一刀」。旧条件只要求距离内有 1 血敌人，
 * 于是同一次决策里真【杀】以更高分排在前面，纠思永远选不中（探针整局零触发）。
 *
 * 返回该打的敌人下标；没有值得翻的目标时返回 undefined。
 */
export function jiusiSlashTarget(
    foes: readonly { index: number; hp: number }[],
    slashDamage: number,
    handHasSlash: boolean,
): number | undefined {
    if (handHasSlash || slashDamage <= 0) return undefined
    const lethal = foes.filter((foe) => foe.hp > 0 && foe.hp <= slashDamage)
        .sort((a, b) => a.hp - b.hp)
    return lethal[0]?.index
}

/** 牌的红黑（秉壹 / 慎行 只看颜色，不看花色点数） */
function isRedSuitOf(card: Card): boolean {
    return card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
}

/**
 * 慎行（顾雍 / 界顾雍）弃哪两张：弃两张摸一张本身是 **净亏一张**，唯一的正收益是把
 * 「剩余手牌变成同色」交给秉壹（界秉壹：弃置后手牌同色 → 你与至多手牌数名角色各摸一张）。
 *
 * 所以这里只回答一个问题：**弃掉哪两张能让剩下的手牌同色**（且不为空）。
 * 手牌本来同色 ⇒ 弃最便宜的两张（由调用方按 keepValue 排序后传入）。
 * 混色时只有「异色牌不超过两张」才救得回来：先弃光异色，再用同色废牌补足两张。
 *
 * 返回 null 表示这手牌救不回同色——那就不要发动慎行（净亏一张换不来秉壹）。
 */
export function shenxingComboPay(hand: readonly Card[]): Card[] | null {
    if (hand.length < 3) return null
    const reds = hand.filter(isRedSuitOf)
    const blacks = hand.filter((card) => !isRedSuitOf(card))
    for (const [keepColor, dropColor] of [[reds, blacks], [blacks, reds]] as const) {
        // 弃掉异色后必须还剩至少一张同色牌，秉壹才有手牌可展示
        if (dropColor.length > 2) continue
        if (keepColor.length < 1) continue
        const paid = [...dropColor]
        // 异色不足两张时用同色牌补足；补足后仍要留至少一张
        const spare = keepColor.length - (2 - paid.length)
        if (spare < 1) continue
        paid.push(...keepColor.slice(0, 2 - paid.length))
        return paid
    }
    return null
}

/**
 * 拆牌目标（过河拆桥 / 奇袭 / 顺手的敌方目标）优先级。
 * 己方集火目标的防御牌（手牌、防具）最先；其次是能打到己方残血角色、打断敌方集火的距离牌；
 * 再次是用牌能力强的敌方武将。
 */
export function dismantleTargetScore(state: GameState, selfIndex: number, targetIndex: number): number {
    const g = state.generals[targetIndex]
    const self = state.generals[selfIndex]
    if (!g?.alive || !self) return -Infinity
    let score = 0
    if (focusMargin(state, targetIndex) > 0) {
        if (g.hand.length > 0) score += 30 + Math.min(12, g.hand.length * 4)
        if (g.equip.armor) score += 28
        if (g.equip.plus_horse) score += 12
        if (g.equip.weapon) score += 8
    }
    const allies = state.generals.filter((a) => a.alive && a.faction === self.faction)
    const lowAllies = allies.filter((a) => a.hp <= 2)
    const weapon = g.equip.weapon
    if (weapon) {
        if (lowAllies.some((a) => getAttackRange(g, a, state.generals).inRange)) {
            score += weapon.name === EquipmentCardName.CROSSBOW ? 55 : 38
        } else if (allies.some((a) => getAttackRange(g, a, state.generals).inRange)) {
            score += 10
        }
    } else if (g.equip.minus_horse
        && lowAllies.some((a) => getAttackRange(g, a, state.generals).inRange)) {
        score += 30
    }
    score += activeAbility(state, g) * 0.45
    const equipped = Object.values(g.equip ?? {}).filter(Boolean).length
    score += Math.min(18, (g.hand.length + equipped) * 2.5)
    return score
}

/** 摸牌阶段预计多摸的张数（不含固定摸 2）：用来判断断粮该兵谁、是否值得先兵。 */
export function drawPhaseDrawEstimate(state: GameState, g: GeneralView): number {
    const raw = g as any
    if (numberField(raw.juntunDrawCount) > 0) return numberField(raw.juntunDrawCount)
    if (numberField(raw.shanduanDraw) > 0) return numberField(raw.shanduanDraw)
    if (numberField(raw.huaibingCount) > 0) return numberField(raw.huaibingCount)
    let extra = numberField(raw.drawPhaseBonus)
    if (generalHasSkillMaybe(g, 'zhouyu_yingzi') || generalHasSkillMaybe(g, 'zhouyu_jie_yingzi')) extra += 1
    if (generalHasSkillMaybe(g, 'lvlingqi_shenwei')) extra += 2
    if (generalHasSkillMaybe(g, 'lvbu_jing_zhanshen') && Array.isArray(raw.zhanshenEffects)
        && raw.zhanshenEffects.includes(1)) extra += 1
    if (generalHasSkillMaybe(g, 'cuiyan_yajun')) extra += 1
    if (generalHasSkillMaybe(g, 'heqi_shi_qizhou')) extra += 2
    extra += numberField(raw.duliangDrawBonusCount)
    extra += numberField(raw.yingMark)
    extra += numberField(raw.yinglueDrawBonus)
    if (generalHasSkillMaybe(g, 'liyan_yongsi')) {
        const kingdom = kingdomLabel(g)
        extra += state.generals.filter((x) => x.alive && x.faction === g.faction
            && kingdomLabel(x) === kingdom).length
    }
    return Math.max(0, extra)
}

function numberField(v: unknown): number {
    return typeof v === 'number' && Number.isFinite(v) ? v : 0
}

function kingdomLabel(g: GeneralView): string {
    return kingdomOf(g)
}

/** 断粮目标优先：手牌越少越优先，摸牌阶段有额外收益的再加权。 */
export function duanliangTargetPriority(state: GameState, targetIndex: number): number {
    const g = state.generals[targetIndex]
    if (!g?.alive) return -Infinity
    const handScore = Math.max(0, 8 - g.hand.length * 2)
    const drawBonus = Math.min(6, drawPhaseDrawEstimate(state, g))
    return handScore + drawBonus * 4
}

/** 英魂（孙坚/界孙坚，孙策觉醒后也获得）：选择目标与模式。 */
export interface YinghunPlan {
    action: 'modeA' | 'modeB' | 'skip'
    targetIndex?: number
}

/**
 * 英魂（孙坚/界孙坚，孙策觉醒后也获得）：准备阶段，若已受伤令一名其他角色
 *   模式A：目标摸 X 张然后弃 1 张（净 +(X-1) 张）
 *   模式B：目标摸 1 张然后弃 X 张（净 -(X-1) 张）
 * X = 孙坚已损失体力；界孙坚满血 X=0 也能发动（模式B 摸1弃0，纯赚一张）。
 *
 * 口径（用户校准）：
 * 1. 优先给队友：模式A 让队友净赚 X-1 张，X=0 时模式B 让队友白摸一张；
 *    空城诸葛亮在不能马上行动时不能被塞牌。
 * 2. 让敌人摸1弃2（X=2）并不赚——敌人挑两张废牌弃掉就规避了；
 *    只有当 X≥3（摸1弃3、摸1弃4）才明显赚，且只在没有可给队友时才转给敌人。
 * 3. 敌人目标选牌最多的那位：弃牌数取 min(X, 手牌+装备)，牌多才弃得满。
 */
export function pickYinghunPlan(state: GameState, selfIndex: number, lostHp: number): YinghunPlan {
    const self = state.generals[selfIndex]
    if (!self?.alive) return { action: 'skip' }
    const x = Math.max(0, lostHp)
    const allies = state.generals
        .map((g, index) => ({ g, index }))
        .filter(({ g, index }) => g.alive && index !== selfIndex && g.faction === self.faction
            && !kongchengGiftBlocked(state, index))
        .sort((a, b) => a.g.hand.length - b.g.hand.length || a.index - b.index)
    if (allies.length > 0) {
        const pick = allies[0]
        // X=0 时模式A 是「摸0弃1」（纯亏），只能走模式B 的摸1弃0
        return { action: x >= 1 ? 'modeA' : 'modeB', targetIndex: pick.index }
    }
    if (x < 3) return { action: 'skip' }
    const enemies = state.generals
        .map((g, index) => ({ g, index }))
        .filter(({ g, index }) => g.alive && index !== selfIndex && g.faction !== self.faction)
        .sort((a, b) => {
            const ac = a.g.hand.length + Object.values(a.g.equip ?? {}).filter(Boolean).length
            const bc = b.g.hand.length + Object.values(b.g.equip ?? {}).filter(Boolean).length
            return bc - ac || a.index - b.index
        })
    if (enemies.length === 0) return { action: 'skip' }
    return { action: 'modeB', targetIndex: enemies[0].index }
}

/** 任能：找到当前角色可给的主公（其他拥有任能的吴势力/同阵营角色）。 */
export function findRennengLord(state: GameState, giverIndex: number): GeneralView | undefined {
    const giver = state.generals[giverIndex]
    if (!giver?.alive) return undefined
    return state.generals.find((g) => g.alive && g !== giver && g.faction === giver.faction
        && (generalHasSkillMaybe(g, 'sunquan_renneng')
            || generalHasSkillMaybe(g, 'sunquan_jing_renneng')
            || generalHasSkillMaybe(g, 'sunquan_sp_renneng')))
}

/**
 * 任能给哪件装备的收益：玩装备的吴势力忠臣（枭姬/旋风）优先把装备送出去触发技能；
 * 其他忠臣只传主公真需要的装备，最低也接受「给主公加一张手牌」的保底收益。
 * 献州（蔡夫人）不算：献州是把装备「交出去」的技能、且蔡夫人是群势力，不能发动吴势力主公技任能。
 */
export function rennengEquipScore(state: GameState, giverIndex: number, lordIndex: number, card: Card): number {
    const giver = state.generals[giverIndex]
    const lord = state.generals[lordIndex]
    if (!giver || !lord) return -Infinity
    let score = cardNeedScore(lord, card)
    if (lord.hand.length <= 1) score += 6
    else if (lord.hand.length <= 2) score += 3
    if (generalHasSkillMaybe(giver, 'sunshangxiang_jie_xiaoji')) score += 18
    else if (generalHasSkillMaybe(giver, 'sunshangxiang_xiaoji')) score += 14
    if (generalHasSkillMaybe(giver, 'lingtong_xuanfeng')) score += 12
    return score
}

/** 任能候选装备排序（返回牌位与分数，便于报价与确认共用）。 */
export function rennengSlotRanking(
    state: GameState, giverIndex: number, lordIndex: number,
): Array<{ slot: EquipSlot; card: Card; score: number }> {
    const giver = state.generals[giverIndex]
    if (!giver) return []
    const out: Array<{ slot: EquipSlot; card: Card; score: number }> = []
    for (const slot of Object.values(EquipSlot)) {
        const card = giver.equip[slot]
        if (!card) continue
        out.push({ slot, card, score: rennengEquipScore(state, giverIndex, lordIndex, card) })
    }
    return out.sort((a, b) => b.score - a.score || cardNeedScore(state.generals[lordIndex], b.card) - cardNeedScore(state.generals[lordIndex], a.card))
}

function cardIsRed(card: Card): boolean {
    return card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
}

/**
 * 激昂（孙策 / 界孙策）：队友用【杀】打孙策时优先红杀（孙策摸牌），
 * 敌人用【杀】打孙策时优先黑杀（不让孙策摸牌）。
 */
export function sunceSlashColorBonus(
    state: GameState, attackerIndex: number, targetIndex: number, card: Card | undefined,
): number {
    if (!card || !isSlashName(card.name)) return 0
    const attacker = state.generals[attackerIndex]
    const target = state.generals[targetIndex]
    if (!attacker || !target) return 0
    const hasJiang = generalHasSkillMaybe(target, 'sunce_jiang')
        || generalHasSkillMaybe(target, 'sunce_jie_jiang')
    if (!hasJiang) return 0
    const friendly = attacker.faction === target.faction
    const red = cardIsRed(card)
    return friendly ? (red ? 8 : -8) : (red ? -8 : 8)
}

// ── 族荀氏第一批：运行期操作技巧（攻略内化） ─────────────────────────

export type LieshiAction = 'lieshi_judge' | 'lieshi_dodge' | 'lieshi_slash'

export interface LieshiPlan {
    action: LieshiAction
    targetIndex: number
    score: number
}

type HandLike = { hand: Card[]; hp: number; maxHp: number; judgeZone: Card[]; abolishedJudgeZone?: boolean }

export function lieshiCardCounts(g: { hand: Card[] }): { dodge: number; slash: number } {
    return {
        dodge: g.hand.filter((c) => c.name === BasicCardName.DODGE).length,
        slash: g.hand.filter((c) => isSlashName(c.name)).length,
    }
}

/** 目标面对烈誓剩余选项时会选损失最小的一项；返回其期望损失。 */
export function lieshiTargetLoss(target: GeneralView, remaining: readonly string[]): number {
    const { dodge, slash } = lieshiCardCounts(target)
    const losses: number[] = []
    if (remaining.includes('lieshi_judge') && !target.abolishedJudgeZone) {
        // 评测按 1 点火焰伤害计：1 血致命、2 血危险、3 血以上普通
        losses.push(target.hp <= 1 ? 4 : target.hp === 2 ? 1.7 : 1.0)
    }
    if (remaining.includes('lieshi_dodge') && dodge > 0) {
        losses.push(dodge * (target.hp <= 2 ? 0.48 : 0.34) + (dodge >= 2 ? 0.12 : 0))
    }
    if (remaining.includes('lieshi_slash') && slash > 0) {
        losses.push(slash * (target.hp <= 1 ? 0.42 : 0.28) + (slash >= 2 ? 0.1 : 0))
    }
    return losses.length > 0 ? Math.min(...losses) : 0
}

function lieshiOwnCost(self: HandLike, action: LieshiAction): number {
    const { dodge, slash } = lieshiCardCounts(self)
    if (action === 'lieshi_judge') {
        if (self.hp <= 2) return Infinity
        // 判定区有牌时废除判定区是额外收益
        return self.judgeZone.length > 0 ? 0.25 : 1.05
    }
    if (action === 'lieshi_dodge') return dodge === 0 ? 0 : dodge * (self.hp <= 2 ? 0.55 : 0.38)
    return slash === 0 ? 0 : slash * 0.32
}

function lieshiRemaining(action: LieshiAction): LieshiAction[] {
    return (['lieshi_judge', 'lieshi_dodge', 'lieshi_slash'] as LieshiAction[]).filter((a) => a !== action)
}

/**
 * 烈誓（族荀采）：三选一后让敌人从剩余两项里选，因此先枚举自己三种动作，
 * 对每个敌人算「他被迫选最小损失」的收益，再扣掉自己的成本。
 * 规则要点：自身 3 血才允许卖 1 血废判定区；已废除或残血时绝不重复自废；
 * 优先挑「缺对应杀/闪」的敌人，让其只能吃 1 点火焰伤害。
 */
export function planLieshi(state: GameState, selfIndex: number, foeIndices: number[]): LieshiPlan | null {
    const self = state.generals[selfIndex]
    if (!self?.alive) return null
    const foes = foeIndices
        .filter((i) => i !== selfIndex)
        .map((i) => ({ i, g: state.generals[i] }))
        .filter(({ g }) => !!g?.alive)
    if (foes.length === 0) return null
    const ownCounts = lieshiCardCounts(self)
    let best: LieshiPlan | null = null
    for (const action of ['lieshi_judge', 'lieshi_dodge', 'lieshi_slash'] as LieshiAction[]) {
        // 引擎会把手里没有对应牌的弃牌项置灰：AI 不能报价自己点不动的选项。
        if (action === 'lieshi_judge' && (self.abolishedJudgeZone || self.hp <= 2)) continue
        if (action === 'lieshi_dodge' && ownCounts.dodge === 0) continue
        if (action === 'lieshi_slash' && ownCounts.slash === 0) continue
        const ownCost = lieshiOwnCost(self, action)
        if (!Number.isFinite(ownCost)) continue
        const remaining = lieshiRemaining(action)
        let targetIndex = -1
        let targetLoss = -Infinity
        for (const { i, g } of foes) {
            const loss = lieshiTargetLoss(g, remaining)
            if (loss > targetLoss) {
                targetLoss = loss
                targetIndex = i
            }
        }
        if (targetIndex < 0) continue
        const score = targetLoss - ownCost
        if (!best || score > best.score) best = { action, targetIndex, score }
    }
    return best && best.score > 0.15 ? best : null
}

/** 族荀采自己是烈誓目标时二选一：比较掉血与弃光某类牌的成本。 */
export function pickLieshiChoice(
    self: GeneralView,
    options: readonly { action: string; disabled?: boolean }[],
): string | null {
    const { dodge, slash } = lieshiCardCounts(self)
    let bestAction: string | null = null
    let bestCost = Infinity
    for (const o of options) {
        if (o.disabled) continue
        let cost = Infinity
        if (o.action === 'lieshi_judge') {
            cost = self.hp <= 1 ? 99 : self.hp === 2 ? 2.0 : 1.0
            if (self.judgeZone.length > 0) cost -= 0.35
        } else if (o.action === 'lieshi_dodge' && dodge > 0) {
            cost = dodge * (self.hp <= 2 ? 0.55 : 0.38)
        } else if (o.action === 'lieshi_slash' && slash > 0) {
            cost = slash * (self.hp <= 1 ? 0.45 : 0.3)
        }
        if (cost < bestCost) {
            bestCost = cost
            bestAction = o.action
        }
    }
    return bestAction
}

/** 烈誓选目标：按剩余选项下目标的期望损失排序，优先能斩杀或被迫吃火的敌人。 */
export function pickLieshiTarget(
    state: GameState,
    candidates: readonly number[],
    remaining: readonly string[],
): number | null {
    const pool = candidates
        .map((i) => ({ i, g: state.generals[i] }))
        .filter(({ g }) => !!g?.alive)
        .sort((a, b) => lieshiTargetLoss(b.g, remaining) - lieshiTargetLoss(a.g, remaining)
            || a.g.hp - b.g.hp
            || a.i - b.i)
    return pool[0]?.i ?? null
}

/** 三恇（族荀谌）：选条件满足多、手牌刚好够交且容易被打空的敌人；首次还优先可触发卑势者。 */
export function sankuangTargetScore(target: GeneralView, ownerFaction: string, firstBeishi: boolean): number {
    // 三恇的「场上有牌」在引擎里按装备/判定区算，这里与 sankuangConditionCount 口径对齐
    const equipOrJudge = Object.values(target.equip ?? {}).filter(Boolean).length + target.judgeZone.length
    const x = (equipOrJudge > 0 ? 1 : 0)
        + (target.hp < target.maxHp ? 1 : 0)
        + (target.hp < target.hand.length ? 1 : 0)
    const enemyBonus = target.faction !== ownerFaction ? 14 : -18
    const canPay = x > 0 && target.hand.length >= x
    const emptyAfter = Math.max(0, target.hand.length - x)
    const firstBeishiBonus = firstBeishi && canPay && target.hand.length > 0 && emptyAfter === 0 ? 14 : 0
    return enemyBonus + x * 12 + (canPay ? 5 : -4) - emptyAfter * 1.4 + firstBeishiBonus
}

export function pickSankuangTarget(
    state: GameState,
    ownerIndex: number,
    candidates: readonly number[],
): number | null {
    const owner = state.generals[ownerIndex]
    if (!owner) return null
    const pool = candidates
        .map((i) => ({ i, g: state.generals[i] }))
        .filter(({ g }) => !!g?.alive && g !== owner)
        .sort((a, b) => sankuangTargetScore(b.g, owner.faction, !owner.beishiDesignated)
            - sankuangTargetScore(a.g, owner.faction, !owner.beishiDesignated)
            || a.i - b.i)
    return pool[0]?.i ?? null
}

/** 定安（族荀彧）：给非目标角色摸牌优先队友里手牌最少的。 */
export function pickDinganPartner(
    state: GameState,
    selfIndex: number,
    candidates: readonly number[],
): number | null {
    const self = state.generals[selfIndex]
    if (!self) return null
    const pool = candidates
        .map((i) => ({ i, g: state.generals[i] }))
        .filter(({ i, g }) => !!g?.alive && i !== selfIndex)
        .sort((a, b) => {
            const ae = a.g.faction === self.faction ? 0 : 1
            const be = b.g.faction === self.faction ? 0 : 1
            if (ae !== be) return ae - be
            return a.g.hand.length - b.g.hand.length || a.i - b.i
        })
    return pool[0]?.i ?? null
}

/** 定安后续二选一：同名牌多就令其弃牌，否则打 1 点伤害（残血优先斩杀）。 */
export function pickDinganFollowUpChoice(
    victim: GeneralView | undefined,
    options: readonly { action: string; disabled?: boolean }[],
): string | null {
    const usable = options.filter((o) => !o.disabled).map((o) => o.action)
    if (usable.length === 0) return null
    if (!victim || !victim.alive) return usable.includes('damage') ? 'damage' : usable[0]
    if (!usable.includes('discard')) return usable[0]
    if (!usable.includes('damage')) return 'discard'
    if (victim.hp <= 1) return 'damage'
    const counts = new Map<string, number>()
    for (const c of victim.hand) counts.set(String(c.name), (counts.get(String(c.name)) ?? 0) + 1)
    const maxSame = Math.max(0, ...counts.values())
    // 能弃掉 2 张以上同名牌，或残血时，弃牌比 1 点伤害更值
    if (maxSame >= 3 || (maxSame >= 2 && victim.hp <= 2)) return 'discard'
    if (maxSame >= 2 && victim.hand.length >= 4) return 'discard'
    return 'damage'
}

export interface FuningPlan {
    targetIndex: number
    cardIds: string[]
    willHeal: boolean
    willRefill: boolean
}

function funingUniformColorPick(hand: readonly Card[], min: number): Card[] | null {
    for (const red of [true, false]) {
        const pool = hand
            .filter((c) => cardIsRed(c) === red)
            .sort((a, b) => a.value - b.value)
        if (pool.length >= min) return pool.slice(0, min)
    }
    return null
}

/**
 * 抚宁（族荀彧）：每轮体力首次变化后至少交 X 张。
 * 交给自己同样合法：选同色牌交给自己可回 1 血；交牌数 > 本回合受伤角色数时还能把手牌补到上限。
 * 触发不了回血/补牌时，才把最少张数交给手牌最少的队友。
 */
export function pickFuningPlan(state: GameState, selfIndex: number): FuningPlan | null {
    const self = state.generals[selfIndex]
    if (!self?.alive) return null
    const min = self.maxHp - self.hp
    if (min <= 0 || self.hand.length < min) return null
    const damagedCount = state.generals.filter((g) => g.alive && (g.damageTakenThisTurn ?? 0) > 0).length
    const needRefill = Math.max(min, damagedCount + 1)
    const canRefill = self.hand.length >= needRefill && self.hand.length < self.maxHp
    // 同色牌既是回血条件，也是补到上限的张数门槛：有一名角色受伤时会给到 2 张同色牌，
    // 同时满足「同色回血」与「交牌数 > 受伤角色数」。
    const uniformFull = canRefill ? funingUniformColorPick(self.hand, needRefill) : null
    if (uniformFull) {
        return {
            targetIndex: selfIndex,
            cardIds: uniformFull.map((c) => c.id),
            willHeal: self.hp < self.maxHp,
            willRefill: true,
        }
    }
    const uniformMin = funingUniformColorPick(self.hand, min)
    if (uniformMin) {
        return {
            targetIndex: selfIndex,
            cardIds: uniformMin.map((c) => c.id),
            willHeal: self.hp < self.maxHp,
            willRefill: min > damagedCount && self.hand.length - min < self.maxHp,
        }
    }
    if (canRefill) {
        // 不同色也能交给自己：交 needRefill 张，手牌补到上限后相当于无成本重抽
        const cards = [...self.hand].sort((a, b) => a.value - b.value).slice(0, needRefill)
        return {
            targetIndex: selfIndex,
            cardIds: cards.map((c) => c.id),
            willHeal: false,
            willRefill: true,
        }
    }
    const ally = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIndex && g.faction === self.faction)
        .sort((a, b) => a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
    if (!ally) return null
    const cards = [...self.hand].sort((a, b) => a.value - b.value).slice(0, min)
    return { targetIndex: ally.i, cardIds: cards.map((c) => c.id), willHeal: false, willRefill: false }
}

/** 抚宁选牌分支：按目标（自己/队友）挑同色回血或凑够补牌阈值的最低价牌。 */
export function pickFuningCards(
    state: GameState,
    selfIndex: number,
    recipientIndex: number,
    min: number,
): string[] {
    const self = state.generals[selfIndex]
    if (!self) return []
    const damagedCount = state.generals.filter((g) => g.alive && (g.damageTakenThisTurn ?? 0) > 0).length
    const needRefill = Math.max(min, damagedCount + 1)
    const refillUseful = recipientIndex === selfIndex
        && self.hand.length >= needRefill && self.hand.length < self.maxHp
    const sameColor = funingUniformColorPick(self.hand, refillUseful ? needRefill : min)
    if (sameColor) return sameColor.map((c) => c.id)
    const want = recipientIndex === selfIndex
        ? Math.min(self.hand.length, needRefill)
        : Math.min(self.hand.length, min)
    return [...self.hand].sort((a, b) => a.value - b.value).slice(0, want).map((c) => c.id)
}

/** 清绝（族荀莳）：重复花色牌是燃料，尽量弃全部可弃牌以触发「获得缺花色」，并优先给缺牌队友。 */
export function pickQingjueCardIds(hand: readonly Card[]): string[] {
    const counts = new Map<CardSuit, number>()
    for (const c of hand) counts.set(c.suit, (counts.get(c.suit) ?? 0) + 1)
    return hand.filter((c) => (counts.get(c.suit) ?? 0) !== 1).map((c) => c.id)
}

export function pickQingjueReceiver(
    state: GameState,
    selfIndex: number,
    candidates: readonly number[],
): number | null {
    const self = state.generals[selfIndex]
    if (!self) return null
    const pool = candidates
        .map((i) => ({ i, g: state.generals[i] }))
        .filter(({ i, g }) => !!g?.alive && i !== selfIndex)
        .sort((a, b) => {
            const ae = a.g.faction === self.faction ? 0 : 1
            const be = b.g.faction === self.faction ? 0 : 1
            if (ae !== be) return ae - be
            return a.g.hand.length - b.g.hand.length || a.i - b.i
        })
    return pool[0]?.i ?? null
}

/** 熨身（族荀粲）：优先给受伤队友回血；其次自己手少时借队友冰杀自己触伤神；最后才冰杀敌人。 */
export function pickFushenTarget(
    state: GameState,
    selfIndex: number,
    candidates: readonly number[],
): number | null {
    const self = state.generals[selfIndex]
    if (!self?.alive || self.hp <= 1) return null
    const selfDef = getGeneralById(self.generalId)
    const wantFenchaiTarget = generalHasSkillMaybe(self, 'xuncan_zu_fenchai') && !self.fenchaiSeen
    const scored = candidates
        .map((i) => ({ i, g: state.generals[i] }))
        .filter(({ i, g }) => !!g?.alive && i !== selfIndex)
        .map(({ i, g }) => {
            const ally = g.faction === self.faction
            const oppositeSex = !!selfDef && getGeneralById(g.generalId)?.gender !== selfDef.gender
            let score: number
            if (ally && g.hp < g.maxHp) score = 100 + (g.maxHp - g.hp) * 12 - g.hand.length
            else if (ally && (self.hand.length < 4 || (wantFenchaiTarget && oppositeSex))) score = 52
            else if (!ally) score = (g.hp <= 2 ? 44 : 30) - g.hand.length * 1.5
            else score = 10
            // 分钗首次目标：优先挂到存活异性队友身上，保证后续判定牌视为红桃
            if (wantFenchaiTarget && oppositeSex) score += ally ? 55 : 8
            return { i, score }
        })
        .sort((a, b) => b.score - a.score || a.i - b.i)
    return scored[0]?.i ?? null
}

export function pickFushenMode(
    state: GameState,
    selfIndex: number,
    targetIndex: number,
): 'self' | 'other' | null {
    const self = state.generals[selfIndex]
    const target = state.generals[targetIndex]
    if (!self?.alive || !target?.alive) return null
    if (self.hp <= 1) return null
    return target.faction === self.faction ? 'self' : 'other'
}

/** 遁迹（族荀灌）：按结束阶段云影的触发条件挑目标——本回合扣过血、失去过手牌者优先（不限敌我）。 */
export function pickDunjiTarget(
    state: GameState,
    selfIndex: number,
    candidates: readonly number[],
    enemyOnly = false,
): number | null {
    const self = state.generals[selfIndex]
    if (!self) return null
    const pool = candidates
        .map((i) => ({ i, g: state.generals[i] }))
        .filter(({ i, g }) => !!g?.alive && i !== selfIndex
            && (!enemyOnly || g.faction !== self.faction))
        .sort((a, b) => {
            const score = (g: GeneralView): number => {
                let s = g.faction !== self.faction ? 30 : -20
                // 本回合扣减过体力（受伤/失去体力）：云影①可把黑色手牌当无距离【杀】
                if (typeof state.turnSerial === 'number' && g.yunyingHpTurn === state.turnSerial) s += 20
                else if ((g.damageTakenThisTurn ?? 0) > 0) s += 14
                // 本回合失去过手牌：云影②可摸至本回合弃牌堆黑色牌数
                if (typeof state.turnSerial === 'number' && g.yunyingHandLossTurn === state.turnSerial) s += 12
                if (g.hp < g.maxHp) s += 6
                // 无手牌时不会发生交换，但指定即挂上遁迹标记；只有本回合已满足云影条件时才有即时价值
                if (g.hand.length === 0) s -= 25
                s -= g.hand.length * 1.2
                return s
            }
            return score(b.g) - score(a.g) || a.i - b.i
        })
    return pool[0]?.i ?? null
}

// ── 族王氏攻略内化 ──

/** 岸然（族王沈）：自己摸 X 张（本回合不能使用，但可打出）或令至多 X 名角色各摸一张（可含自己）。 */
export function pickAnranMode(state: GameState, selfIndex: number): 'anran_team' | 'anran_self' {
    const self = state.generals[selfIndex]
    if (!self?.alive) return 'anran_self'
    const x = Math.min(4, (self.anranCount ?? 0) + 1)
    const sameSide = state.generals.filter(g => g.alive && g.faction === self.faction).length
    if (sameSide >= 2 && x <= 2) return 'anran_team'
    return 'anran_self'
}

/** 岸然 team 目标：优先己方手牌最少者，至多 maxPicks 名，不选敌人 */
export function pickAnranTargets(
    state: GameState,
    selfIndex: number,
    candidates: readonly number[],
    maxPicks: number,
): number[] {
    const self = state.generals[selfIndex]
    if (!self) return candidates.slice(0, Math.max(1, maxPicks))
    const allies = candidates
        .map(i => ({ i, g: state.generals[i] }))
        .filter(({ g }) => !!g?.alive && g.faction === self.faction)
        .sort((a, b) => a.g.hand.length - b.g.hand.length || a.i - b.i)
    const pool = allies.length > 0 ? allies : candidates
            .map(i => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive)
    return pool.slice(0, Math.max(1, maxPicks)).map(c => c.i)
}

/** 告变：受害者选择使用弃牌堆的【杀】还是失去 1 点体力（按受害者自己阵营判断）。 */
export function pickGaobianChoice(
    state: GameState,
    victimIndex: number,
    slashId: string | undefined,
): 'gaobian_slash' | 'gaobian_lose_hp' {
    const victim = state.generals[victimIndex]
    if (!victim?.alive) return 'gaobian_lose_hp'
    const slash = slashId ? getCentralCards(state).find(c => c.id === slashId) : undefined
    if (!slash) return 'gaobian_lose_hp'
    if (victim.hp <= 1) return 'gaobian_slash'
    const canHitEnemy = state.generals.some(g => g.alive && g !== victim
        && g.faction !== victim.faction && getAttackRange(victim, g, state.generals).inRange)
    if (canHitEnemy) return 'gaobian_slash'
    if (victim.hp >= 2) return 'gaobian_lose_hp'
    return 'gaobian_slash'
}

/** 告变选目标：优先能打到的敌人（残血优先），否则候选里第一个 */
export function pickGaobianTarget(
    state: GameState,
    victimIndex: number,
    candidates: readonly number[],
): number | null {
    const victim = state.generals[victimIndex]
    if (!victim) return candidates[0] ?? null
    const pool = candidates
        .map(i => ({ i, g: state.generals[i] }))
        .filter(({ g }) => !!g?.alive)
    const foe = pool.filter(({ g }) => g.faction !== victim.faction)
        .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
    return (foe ?? pool[0])?.i ?? null
}

/** 驳龙（族王凌）目标：优先低手牌/低血的敌人；对手掏不出 X 张牌时只能吃雷杀 */
export function pickBolongTarget(
    state: GameState,
    selfIndex: number,
    candidates: readonly number[],
): number | null {
    const self = state.generals[selfIndex]
    if (!self) return candidates[0] ?? null
    const pool = candidates
        .map(i => ({ i, g: state.generals[i] }))
        .filter(({ g }) => !!g?.alive)
    const foes = pool.filter(({ g }) => g.faction !== self.faction)
    const ranked = (foes.length > 0 ? foes : pool)
        .sort((a, b) => (a.g.hand.length + Object.values(a.g.equip).filter(Boolean).length)
            - (b.g.hand.length + Object.values(b.g.equip).filter(Boolean).length)
            || a.g.hp - b.g.hp || a.i - b.i)
    return ranked[0]?.i ?? null
}

/** 驳龙（族王凌）被要求二选一的角色：给牌挨雷杀，还是交 X 张牌喂酒 */
export function pickBolongChoice(
    state: GameState,
    targetIndex: number,
    ownerIndex: number,
): 'give' | 'pay' {
    const target = state.generals[targetIndex]
    const owner = state.generals[ownerIndex]
    if (!target || !owner) return 'give'
    const x = owner.hand.length
    const cards = target.hand.length + Object.values(target.equip).filter(Boolean).length
    if (x <= 0 || cards < x) return 'give'
    if (target.hp <= 2) return 'pay'
    if (target.hand.length >= x + 2 && target.hp >= 3) return 'give'
    return 'pay'
}

export type FuxunPlan = { mode: 'gain' | 'give'; targetIndex: number; convert: boolean }

/** 抚循（族王浑）：找能让双方手牌数相等且本阶段仅因此法变化过的目标，否则常规偷/给 */
export function pickFuxunPlan(state: GameState, selfIndex: number): FuxunPlan | null {
    const self = state.generals[selfIndex]
    if (!self?.alive) return null
    const others = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIndex)
    const o = self.hand.length
    const giveConvert = others
        .filter(({ g }) => o >= 1 && o - g.hand.length === 2
            && g.hand.length > 0 && (g.phaseStartHandCount ?? g.hand.length) === g.hand.length)
        .sort((a, b) => (a.g.faction === self.faction ? 0 : 1) - (b.g.faction === self.faction ? 0 : 1)
            || a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
    const gainConvert = others
        .filter(({ g }) => g.hand.length >= 1 && g.hand.length - o === 2
            && (g.phaseStartHandCount ?? g.hand.length) === g.hand.length)
        .sort((a, b) => (a.g.faction === self.faction ? 1 : 0) - (b.g.faction === self.faction ? 1 : 0)
            || b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
    if (giveConvert) return { mode: 'give', targetIndex: giveConvert.i, convert: true }
    if (gainConvert) return { mode: 'gain', targetIndex: gainConvert.i, convert: true }
    const steal = others
        .filter(({ g }) => g.faction !== self.faction && g.hand.length > 0)
        .sort((a, b) => b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
    if (steal) return { mode: 'gain', targetIndex: steal.i, convert: false }
    if (o >= 1) {
        const ally = others
            .filter(({ g }) => g.faction === self.faction)
            .sort((a, b) => a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
        if (ally) return { mode: 'give', targetIndex: ally.i, convert: false }
    }
    return null
}
