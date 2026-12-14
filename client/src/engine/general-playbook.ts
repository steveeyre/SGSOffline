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
import { BasicCardName, Card, CardSuit, EquipSlot, EquipmentCardName, Faction, GameState, SeatRole, TrickCardName } from 'sgsoffline-shared'
import { hasSkillOf } from './ai-synergy'

export type GeneralView = GameState['generals'][number]

/**
 * 奇才（黄月英/界黄月英）：其他角色弃置其装备区里的防具牌时，取消之。
 *
 * 判定只看技能 id：game-actions/index.ts 的 TRICK_TARGET_CARD_PICK 对拥有【奇才】的角色
 * 一律取消防具的弃置（removeCardFromHandOrEquip 那条路径另加了界黄月英限定，两处不一致）。
 * 手册按更宽的那条走，否则 AI 选防具会被引擎拒绝，整张拆/顺锦囊白费。
 */
function hasQicaiArmorShield(g: GeneralView): boolean {
    return hasSkillOf(g, 'huangyueying_qicai')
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
    if (attacker.longhunBonus) add('龙魂')
    if (target) {
        if (attacker.equip.weapon?.name === EquipmentCardName.GUDING_BLADE && target.hand.length === 0) {
            add('古锦刀')
        }
        if (attacker.liegongBonusTarget === state.generals.indexOf(target)) add('烈弓')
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
    if (!hasSkillOf(general, 'huatuo_qingnang') || general.hand.length === 0) return false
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
 * 选出青囊的最优目标：优先己方，其中主帅权重最高（统率三军里主帅阵亡即负），
 * 其次看已损失体力。敌方满血外不救——替对手回血是净亏。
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
    const wounded = generals
        .map((g, index) => ({ g, index }))
        .filter(({ g, index }) => g.alive && g.hp < g.maxHp && !treated.includes(index))
        .sort((a, b) => {
            const aAlly = a.g.faction === playerFaction
            const bAlly = b.g.faction === playerFaction
            if (aAlly !== bAlly) return aAlly ? -1 : 1
            const aCmd = a.g.seatRole === SeatRole.COMMANDER ? 1 : 0
            const bCmd = b.g.seatRole === SeatRole.COMMANDER ? 1 : 0
            if (aCmd !== bCmd) return bCmd - aCmd
            const aLost = a.g.maxHp - a.g.hp
            const bLost = b.g.maxHp - b.g.hp
            if (aLost !== bLost) return bLost - aLost
            return a.index === selfIndex ? -1 : b.index === selfIndex ? 1 : a.index - b.index
        })
    const best = wounded[0]
    if (!best) return null
    // 对手只有在濒死边缘（1 点体力）时才值得用青囊续住，避免误伤己方阵型
    if (best.g.faction !== playerFaction && best.g.hp > 1) return null
    const card = [...general.hand].sort((a, b) => a.value - b.value)[0]
    if (!card) return null
    return { targetIndex: best.index, cardId: card.id }
}

export interface RendeOpportunity {
    trigger: boolean
    wantHeal: boolean
}

/**
 * 仁德（刘备）：给两张牌换回血或牌差。
 * 受伤时优先回血；手牌明显溢出或队友手牌见底时也值得给牌。
 */
export function rendeOpportunity(
    active: GeneralView,
    allies: GeneralView[],
    healedThisTurn: boolean,
): RendeOpportunity {
    const wantHeal = active.hp < active.maxHp && !healedThisTurn
    const wantRelief = active.hand.length > active.hp + 1
    const allyShort = allies.some((g) => g.alive && g.hand.length <= 1)
    return { trigger: wantHeal || wantRelief || allyShort, wantHeal }
}

/**
 * 遗计（郭嘉）：摸到的两张牌交给需求最高的人。
 * 主帅优先，其次缺牌与已受伤；自己只有在确实最缺牌时才留牌。
 */
export function pickYijiReceiver(
    generals: GameState['generals'],
    selfIndex: number,
    faction: Faction | undefined,
): number {
    const receivers = generals
        .map((g, index) => ({ g, index }))
        .filter(({ g }) => g.alive && g.faction === faction)
    const need = ({ g, index }: { g: GeneralView; index: number }): number =>
        (g.seatRole === SeatRole.COMMANDER ? 30 : 0) +
        Math.max(0, 3 - g.hand.length) * 6 +
        (g.maxHp - g.hp) * 8 +
        (index === selfIndex ? -6 : 0)
    const best = [...receivers].sort((a, b) => need(b) - need(a))[0]
    return best ? best.index : -1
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
    if (hasSkillOf(active, 'huangyueying_qicai')) return true
    // 界徐晃：基 id 查询同样命中，先按形态分流
    if (hasSkillOf(active, 'xuhuang_jie_duanliang')) {
        return target.hand.length >= active.hand.length || distance <= 1
    }
    if (hasSkillOf(active, 'xuhuang_duanliang')) return distance <= 2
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
            || (b.g.seatRole === SeatRole.COMMANDER ? 1 : 0) - (a.g.seatRole === SeatRole.COMMANDER ? 1 : 0)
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
        if (has('3')) return '3'
        if (has('4')) return '4'
        return options[0]?.action ?? 'decline'
    }
    if (has('4') && cardCount >= 5) return '4'
    return 'decline'
}

/**
 * 禁酒（界高顺）：自己的【酒】一律视为点数为 K 的【杀】，且必须指定目标。
 *
 * 引擎在 handleBasicCard 的 WINE 分支里先判禁酒再判「已饮过酒」，所以持有禁酒时
 * 按【酒】喝掉必然报「请选择【杀】的目标」。自对弈 80 局里有 2 次整回合因此空过。
 */
export function jinjiuTurnsWineIntoSlash(general: GeneralView): boolean {
    return hasSkillOf(general, 'gaoshun_jinjiu')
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
 * 引擎在 handleUseCardImpl 里比对 general.forbiddenTargetIndex 与
 * forbiddenTargetTurn（记录的是"当前行动者"），命中且目标含该角色就整张拒绝。
 * 只拦显式指定目标的牌：群体锦囊的 targetIndices 为空，引擎不会触发这条。
 */
export function juzhanForbiddenIndex(state: GameState, general: GeneralView): number | undefined {
    if (general.forbiddenTargetIndex === undefined) return undefined
    if (general.forbiddenTargetTurn !== state.activeGeneralIndex) return undefined
    return general.forbiddenTargetIndex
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

