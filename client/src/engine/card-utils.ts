import { BasicCardName, Card, CardCategory, CardSuit, EquipmentCardName, GameState, GeneralInstance, TrickCardName } from 'sgsoffline-shared'
// 与 card-name-length 互相引用：两边都只在函数体里用对方的导出，不在模块顶层求值
import { cardNameLength, cardNameLengthOf } from './card-name-length'
import { generalHasSkill as hasSkillId, kingdomOfGeneral, skillKingdomAllowed } from './skill-state'
import { xiahuiLocksCard, jileiLocksCard } from './game-actions/legal-gates'
import { currentPhaseKey } from './game-actions/base'

const CARD_DISPLAY: Record<string, string> = {
    attack: '杀', fire_slash: '火杀', thunder_slash: '雷杀', ice_slash: '冰杀', assassinate: '刺杀',
    dodge: '闪', peach: '桃', wine: '酒', poison: '毒', shadow: '影',
    draw_two: '无中生有', dismantle: '过河拆桥', steal: '顺手牵羊',
    duel: '决斗', barbarians: '南蛮入侵', arrows: '万箭齐发',
    peach_garden: '桃园结义', harvest: '五谷丰登', negate: '无懈可击',
    borrow_sword: '借刀杀人', overindulgence: '乐不思蜀',
    supply_shortage: '兵粮寸断', fire_attack: '火攻', iron_chain: '铁索连环', lightning: '闪电',
    candle: '洞烛先机', near_far: '逐近弃远', far_reach: '远交近攻',
    binglin: '兵临城下', chuyi: '出其不意', shushang: '树上开花',
    shuiyan: '水淹七军', chenhuo: '趁火打劫', tuixin: '推心置腹',
    mantian_guohai: '瞒天过海',
    diaohu_lishan: '调虎离山', yiyi_dailao: '以逸待劳',
    crossbow: '诸葛连弩',
    green_dragon: '青龙偃月刀', zhangba_spear: '丈八蛇矛',
    fangtian_halberd: '方天画戟', kylin_bow: '麒麟弓',
    double_swords: '雌雄双股剑', qinggang_sword: '青釭剑',
    ice_sword: '寒冰剑', stone_axe: '贯石斧',
    guding_blade: '古锭刀', zhuque_fan: '朱雀羽扇',
    eight_trigrams: '八卦阵', nioh_shield: '仁王盾',
    vine: '藤甲', silver_lion: '白银狮子',
    plus_horse: '+1马', minus_horse: '-1马',
    // 宝物
    muniu_liuma: '木牛流马', yuxi: '玉玺', dinglan_pearl: '定澜夜明珠',
    liulong_canjia: '六龙骖驾', zhaogu_mirror: '照骨镜',
}

export function cardDisplayName(card: { name: string }): string {
    return CARD_DISPLAY[card.name] ?? card.name
}

/**
 * 龙怒（神刘备）锁定转化的统一口径：
 * 阳形态红色手牌均视为火【杀】（无距离限制）；阴形态锦囊牌均视为雷【杀】（不计次数）。
 * 转化不依赖是否已有目标：红色装备 / 桃 / 无中生有同样视为【杀】，必须按【杀】指定目标。
 */
export function longnuConvertedSlash(
    general: { longnuFirePhase?: boolean; longnuThunderPhase?: boolean },
    card: Card,
): Card | undefined {
    if (general.longnuFirePhase
        && (card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND)) {
        return {
            ...card, name: BasicCardName.FIRE_SLASH, nature: 'fire',
            category: CardCategory.BASIC, trickType: undefined, noRange: true,
        } as Card
    }
    if (general.longnuThunderPhase && card.category === CardCategory.TRICK) {
        return {
            ...card, name: BasicCardName.THUNDER_SLASH, nature: 'thunder',
            category: CardCategory.BASIC, trickType: undefined, noAttackLimit: true,
        } as Card
    }
    return undefined
}

/** 按卡牌 name 取中文名：界面统一走这里，避免各处自建映射表漏项 */
export function cardNameOf(name: string): string {
    return CARD_DISPLAY[name] ?? name
}

/** 全部牌面中文名：日志精简时用来分辨【牌名】与角色名 / 技能名 */
export const CARD_DISPLAY_NAMES: ReadonlySet<string> = new Set(Object.values(CARD_DISPLAY))

export function suitSymbol(suit: CardSuit): string {
    return { spade: '♠', heart: '♥', club: '♣', diamond: '♦', none: '' }[suit] ?? suit
}

/** 花色符号表：日志与选项文案按花色下标取符号（无色为空串，只显示点数） */
export const SUIT_SYMBOL: Record<string, string> = {
    [CardSuit.SPADE]: '♠', [CardSuit.HEART]: '♥',
    [CardSuit.CLUB]: '♣', [CardSuit.DIAMOND]: '♦',
    [CardSuit.NONE]: '',
}

export function valueName(value: number): string {
    return { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[value] ?? String(value)
}

/** 黑色花色（♠/♣）：帷幕、仁王盾、看破等判定共用 */
export function isBlackCard(card: Pick<Card, 'suit'>): boolean {
    return card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB
}

/** 红色花色（♥/♦）：火计、红颜、忠义等判定共用 */
export function isRedCard(card: Pick<Card, 'suit'>): boolean {
    return card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
}

/** 实体【闪】 */
export function isDodgeCard(card: Pick<Card, 'name' | 'category'>): boolean {
    return card.category === CardCategory.BASIC && card.name === BasicCardName.DODGE
}

/** 实体【桃】 */
export function isPeachCard(card: Pick<Card, 'name' | 'category'>): boolean {
    return card.category === CardCategory.BASIC && card.name === BasicCardName.PEACH
}

/**
 * 八卦阵 / 卧龙八阵：能否把这次【闪】的要求交给判定。
 * 装备位有空防具时只看装备，没有防具才看技能——两处（引擎结算与 AI 预测）共用这一份。
 */
export function hasBaguaArmor(general: GeneralInstance): boolean {
    if (general.equip.armor) return general.equip.armor.name === EquipmentCardName.EIGHT_TRIGRAMS
    return hasSkillId(general, 'wolong_bazhen')
}

/** 【杀】系牌名：普通杀 / 火杀 / 雷杀 / 冰杀 / 刺杀。全仓只此一份，AI 与引擎共用 */
export const SLASH_CARD_NAMES: readonly string[] = [
    BasicCardName.ATTACK,
    BasicCardName.FIRE_SLASH,
    BasicCardName.THUNDER_SLASH,
    BasicCardName.ICE_SLASH,
    BasicCardName.ASSASSINATE,
]

/** 牌名是否属于【杀】系（不看牌类；响应链与虚拟杀判定用这个） */
export function isSlashName(name: string): boolean {
    return SLASH_CARD_NAMES.includes(name)
}

/** 实体【杀】牌（普通杀 / 火杀 / 雷杀 / 冰杀 / 刺杀）；技能转化出的虚拟杀不在此列 */
export function isSlashCard(card: Pick<Card, 'name' | 'category'>): boolean {
    return card.category === CardCategory.BASIC && isSlashName(card.name)
}

/** 刺【杀】类：被【闪】抵消后目标须弃一张手牌，否则仍造成伤害 */
export function isStabSlash(card: (Pick<Card, 'name'> & { stab?: boolean }) | undefined | null): boolean {
    return !!card && (card.stab === true || card.name === BasicCardName.ASSASSINATE)
}

/** 完整牌名，如 "♠A【杀】" */
export function cardFullName(card: Pick<Card, 'suit' | 'value' | 'name'>): string {
    return `${suitSymbol(card.suit as CardSuit)}${valueName(card.value as number)}【${cardDisplayName(card as Pick<Card, 'name'>)}】`
}

/** 能否将这张牌当【无懈可击】打出（看破 / 龙魂♠） */
export function canPlayAsNegate(general: GeneralInstance, card: Card): boolean {
    // 黠慧（董白）：带标记的黑牌在体力值减少前既不能使用也不能打出，含看破/龙魂这些转化出口
    if (xiahuiLocksCard(general, card)) return false
    // 鸡肋（杨修）：被声明的此类手牌不能使用或打出
    if (jileiLocksCard(general, card)) return false
    // 侻失（彭羕）：你不能使用【无懈可击】
    if (hasSkillId(general, 'pengyang_tuishi')) return false
    if (card.name === TrickCardName.NEGATE) return true
    if (hasSkillId(general, 'wolong_kanpo')
        && (card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB)) return true
    if (hasSkillId(general, 'zhaoyun_shen_longhun') && card.suit === CardSuit.SPADE) return true
    return false
}

/** 穷途（闪张郃）：群势力、本回合未发动时可视为使用【无懈可击】 */
export function canUseQiongtu(state: GameState, general: GeneralInstance): boolean {
    return general.alive
        && hasSkillId(general, 'zhanghe_shan_qiongtu')
        && skillKingdomAllowed(general, 'zhanghe_shan_qiongtu')
        && (general.qiongtuTurn === undefined || general.qiongtuTurn !== state.turnSerial)
}

/**
 * 承启（族钟繇）：能否用至少两张手牌当【无懈可击】响应。
 * 条件与主动发动一致：牌名字数之和 X 要 ≥ 【无懈可击】的 4 字，且本回合未使用过【无懈可击】。
 * 取手中字数最大的两张估算上限（多选只会让 X 更大，所以两张就够判可行性）。
 */
export function canUseChengqiAsNegate(general: GeneralInstance): boolean {
    if (!general.alive) return false
    if (!hasSkillId(general, 'zhongyao_zu_chengqi')) return false
    if (general.hand.length < 2) return false
    if ((general.usedCardNamesThisTurn ?? []).includes(TrickCardName.NEGATE)) return false
    const maxX = general.hand
        .map(c => cardNameLength(c))
        .sort((a, b) => b - a)
        .slice(0, 2)
        .reduce((sum, n) => sum + n, 0)
    return maxX >= cardNameLengthOf(TrickCardName.NEGATE)
}

/** 据守②（谋曹仁）：装备区里有牌即可当【无懈可击】使用 */
export function canUseJushouAsNegate(general: GeneralInstance): boolean {
    if (!general.alive) return false
    if (!hasSkillId(general, 'caoren_mou_jushou')) return false
    if (hasSkillId(general, 'pengyang_tuishi')) return false
    return Object.values(general.equip).some(c => !!c)
}

function cardColorOf(card: Card): 'red' | 'black' | undefined {
    if (card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND) return 'red'
    if (card.suit === CardSuit.SPADE || card.suit === CardSuit.CLUB) return 'black'
    return undefined
}

/**
 * 坠庭（刘协主公技）：一张锦囊牌对主公刘协生效前，其他群势力角色可用一张同色手牌当【无懈可击】。
 * 仅对目标为拥有【坠庭】的主公本人的锦囊窗口生效。
 */
export function canLiuxieZhuitingNegateCard(state: GameState, general: GeneralInstance, card: Card): boolean {
    if (!general.alive || card.name === TrickCardName.NEGATE) return false
    const nw = state.negateWindow
    if (!nw?.trickCardColor) return false
    const lord = state.generals.find(g => g.alive && hasSkillId(g, 'liuxie_zhuiting'))
    if (!lord || nw.trickTargetIndex !== state.generals.indexOf(lord)) return false
    if (general === lord) return false
    if (kingdomOfGeneral(general) !== 'qun') return false
    return cardColorOf(card) === nw.trickCardColor
}

/**
 * 论世（SP郭嘉）：普通锦囊即将对除使用者以外的目标角色生效时，若黑色手牌数等于红色手牌数，
 * 可将一张手牌当不可响应的【无懈可击】使用。
 */
export function canUseGuojiaSpLunshiAsNegate(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive) return false
    if (!hasSkillId(general, 'guojia_sp_lunshi')) return false
    if (hasSkillId(general, 'pengyang_tuishi')) return false
    if (!state.negateWindow?.lunshiEligible) return false
    if (general.hand.length === 0) return false
    let black = 0
    let red = 0
    for (const card of general.hand) {
        const color = cardColorOf(card)
        if (color === 'black') black++
        else if (color === 'red') red++
    }
    return black === red
}

/**
 * 反侧（昌豨）：无懈窗口可将场上一张牌当【无懈可击】使用。
 * 条件按当前前半句排列取值：默认排列看 A 组「本阶段没有角色使用/获得牌」，
 * 交换后看效果组 0 所映射到的条件组（攻击范围外的 B/C 组条件也可能满足）。
 * 「使用/获得牌」按字面计入当前正在结算的牌，不做排除。
 */
export function canUseFanceAsNegate(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive) return false
    if (!hasSkillId(general, 'changxi_fance')) return false
    const phaseKey = currentPhaseKey(state)
    if (general.fancePhase === phaseKey) return false
    const quiet = general.fanceActivityUsedPhase !== phaseKey && general.fanceActivityGainedPhase !== phaseKey
    const hpFull = general.hp >= general.maxHp
    const handFull = general.hand.length >= Math.max(0, general.hp + (general.handLimitDelta ?? 0))
    const noWeapon = !state.generals.some(g => g.alive && !!g.equip?.weapon)
    const noOtherFaction = !state.generals.some(g => g.alive && g !== general && g.faction !== general.faction)
    const p = general.fanceConditionPerm
    const perm = Array.isArray(p) && p.length === 3 && new Set(p).size === 3 ? p : [0, 1, 2]
    const identity = perm[0] === 0 && perm[1] === 1 && perm[2] === 2
    const condGroup = [quiet, hpFull || handFull, noWeapon || noOtherFaction]
    const ok = identity ? quiet : condGroup[perm[0]]
    if (!ok) return false
    const hasField = Object.values(general.equip ?? {}).some(c => !!c) || general.judgeZone.length > 0
    return hasField
}

/** 盟谟（SP鲁肃）：无懈窗口里可弃至与一名其他角色等量，视为使用【无懈可击】并与其交换区域内牌（手牌/装备区/判定区） */
export function canUseMengmoAsNegate(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive) return false
    if (!hasSkillId(general, 'lusu_sp_mengmo')) return false
    if (hasSkillId(general, 'pengyang_tuishi')) return false
    const selfIdx = state.generals.indexOf(general)
    return state.generals.some((other, idx) => other.alive && idx !== selfIdx
        && other.hand.length <= general.hand.length)
}

/** 该角色能否响应本次无懈询问（实体牌 / 转化 / 穷途 / 承启 / 盟谟 / 据守 / 坠庭 / 论世） */
export function canRespondNegate(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive) return false
    if (general.hand.some(c => canPlayAsNegate(general, c))) return true
    if (general.hand.some(c => canLiuxieZhuitingNegateCard(state, general, c))) return true
    // 辟奇（闪邓艾）：被授权的目标及相邻角色可用【闪】当【无懈可击】
    if (state.negateWindow?.pibiSeats?.includes(state.generals.indexOf(general))
        && general.hand.some(c => c.name === BasicCardName.DODGE)) return true
    return canUseQiongtu(state, general) || canUseChengqiAsNegate(general)
        || canUseFanceAsNegate(state, general)
        || canUseMengmoAsNegate(state, general)
        || canUseJushouAsNegate(general) || canUseGuojiaSpLunshiAsNegate(state, general)
}

/** 检查所有武将中是否有人持有（或可转化出）无懈可击 */
export function anyoneHasNegate(state: GameState): boolean {
    return state.generals.some(g => canRespondNegate(state, g))
}
