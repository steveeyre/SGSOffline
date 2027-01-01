/**
 * 基础枚举与卡牌定义：阵营 / 阶段 / 花色 / 牌名 / 装备槽，以及 Card、装备区、技能与武将定义。
 */
// ============================================================
// 三国杀单机版 — 共享类型定义
// ============================================================

// ─────────────────────────────────────────────────────────────
// 基础枚举
// ─────────────────────────────────────────────────────────────

/** 阵营 */
export enum Faction {
    WARM = 'warm',
    COOL = 'cool',
}

/** 座位角色 */
export enum SeatRole {
    COMMANDER = 'commander',
    FLANK_A = 'flank_a',
    FLANK_B = 'flank_b',
    /** 爬塔等非统率三军模式的主将位：不是 3v3 主帅，不享受主帅专属规则 */
    LEADER = 'leader',
    /** 4v4 主公：阵营核心，主公阵亡即败，不享受 3v3 主帅专属规则 */
    FOUR_LORD = 'four_lord',
    /** 血战到底：双阵营 8 席的普通角色，无主公/主帅位 */
    BLOODY_FIGHTER = 'bloody_fighter',
}

/** 游戏阶段 */
export enum GamePhase {
    WAITING = 'waiting',
    GENERAL_PICK = 'general_pick',
    DEPLOY = 'deploy',
    PLAYING = 'playing',
    GAME_OVER = 'game_over',
}

/** 对局模式 */
export enum GameMode {
    CLASSIC = 'classic',
    DOUDIZHU = 'doudizhu',
    HUANLE_SHUANG = 'huanle_shuang',
    FOUR_VS_FOUR = 'four_vs_four',
    /** 血战到底：8 席双阵营，冷色 1–4 号位 / 暖色 5–8 号位 */
    BLOODY_BATTLE = 'bloody_battle',
}

/** 开局技能规则：limited=同一武将技能/武器效果每回合至多发动五次，unlimited=无限制 */
export type SkillLimitRule = 'limited' | 'unlimited'

/** 回合阶段 */
export enum TurnPhase {
    TURN_START = 'turn_start',
    JUDGE = 'judge',
    DRAW = 'draw',
    ACTION = 'action',
    DISCARD = 'discard',
    TURN_END = 'turn_end',
}

/** 行动单元类型 */
export enum ActionUnitType {
    COMMANDER = 'commander',
    FLANKS = 'flanks',
}

/** 卡牌花色 */
export enum CardSuit {
    SPADE = 'spade',
    HEART = 'heart',
    CLUB = 'club',
    DIAMOND = 'diamond',
    /**
     * 无色：凭空“视为使用”的虚拟牌（驳龙、矫诏、虚拟决斗等）没有实体来源，
     * 既不算黑也不算红——仁王盾只挡黑【杀】、红颜只改红牌，都不能作用在它上面。
     * 由实体牌转化出来的虚拟牌（龙魂、义烈、竭勇）沿用原牌花色，不使用这个值。
     */
    NONE = 'none',
}

/** 卡牌类型大类 */
export enum CardCategory {
    BASIC = 'basic',
    TRICK = 'trick',
    EQUIPMENT = 'equipment',
}

/** 基本牌名 */
export enum BasicCardName {
    ATTACK = 'attack',
    FIRE_SLASH = 'fire_slash',
    THUNDER_SLASH = 'thunder_slash',
    /** 冰杀（爬塔模式）：造成伤害时防止该伤害，改为弃置目标两张牌 */
    ICE_SLASH = 'ice_slash',
    /** 刺杀（爬塔模式）：被【闪】抵消时需弃一张牌，否则仍造成伤害 */
    ASSASSINATE = 'assassinate',
    DODGE = 'dodge',
    PEACH = 'peach',
    WINE = 'wine',
    /**
     * 毒（加强版牌堆专属，♥5 / ♣5 / ♠5 / ♣K / ♠K）：出牌阶段，对你使用，你获得一枚“毒”；
     * 当你正面失去【毒】时，你获得一枚“毒”；每个回合结束时，所有角色各弃置其所有“毒”并失去等量的体力
     */
    POISON = 'poison',
    /** 影：无效果的牌，属于基本牌，花色均为 ♠A；只能从游戏外获得，进弃牌堆后销毁 */
    SHADOW = 'shadow',
}

/** 锦囊牌子类型 */
export enum TrickType {
    INSTANT = 'instant',
    DELAYED = 'delayed',
}

/** 锦囊牌名 */
export enum TrickCardName {
    DRAW_TWO = 'draw_two',
    DISMANTLE = 'dismantle',
    STEAL = 'steal',
    DUEL = 'duel',
    BARBARIANS = 'barbarians',
    ARROWS = 'arrows',
    PEACH_GARDEN = 'peach_garden',
    HARVEST = 'harvest',
    NEGATE = 'negate',
    BORROW_SWORD = 'borrow_sword',
    OVERINDULGENCE = 'overindulgence',
    SUPPLY_SHORTAGE = 'supply_shortage',
    FIRE_ATTACK = 'fire_attack',
    IRON_CHAIN = 'iron_chain',
    LIGHTNING = 'lightning',
    /** 洞烛先机（爬塔模式）：卜算 2，然后摸 2 张 */
    CANDLE = 'candle',
    /** 逐近弃远（爬塔模式）：距离大于 1 弃置其一张牌，距离等于 1 获得其一张牌 */
    NEAR_FAR = 'near_far',
    /** 远交近攻（国战）：目标角色摸一张牌，然后你摸三张牌 */
    FAR_REACH = 'far_reach',
    /** 兵临城下（爬塔模式）：展示牌堆顶四张牌，依次对目标使用其中的【杀】，其余按原顺序放回牌堆顶 */
    BINGLIN = 'binglin',
    /** 出其不意（爬塔模式）：展示目标一张手牌，花色与自身不同则造成 1 点伤害 */
    CHUYI = 'chuyi',
    /** 树上开花（爬塔模式）：弃置至多两张牌后摸等量的牌，弃置装备牌则额外多摸一张 */
    SHUSHANG = 'shushang',
    /** 水淹七军（爬塔模式）：目标弃置装备区所有牌，或受到 1 点伤害 */
    SHUIYAN = 'shuiyan',
    /** 趁火打劫（爬塔模式）：展示目标一张手牌，其交给你或受到你造成的 1 点伤害 */
    CHENHUO = 'chenhuo',
    /** 推心置腹（爬塔模式）：获得距离 1 目标区域内至多两张牌，然后交给其等量手牌 */
    TUIXIN = 'tuixin',
    /** 瞒天过海（董昭·妙略的衍生牌）：对一至两名区域内有牌的其他角色，依次获得其一张牌再交给其一张牌 */
    MANTIAN_GUOHAI = 'mantian_guohai',
    /** 调虎离山（EX 牌）：出牌阶段，对一至两名其他角色使用；目标不计入距离和座次、不能使用牌且不能成为牌的目标直到回合结束，你摸一张牌 */
    DIAOHU_LISHAN = 'diaohu_lishan',
    /** 以逸待劳（EX 牌）：出牌阶段，对己方所有角色使用；每名目标角色各摸两张牌，然后弃置两张牌 */
    YIYI_DAILAO = 'yiyi_dailao',
}

/** 装备区槽位（5 个：武器 / 防具 / +1马 / -1马 / 宝物） */
export enum EquipSlot {
    WEAPON = 'weapon',
    ARMOR = 'armor',
    PLUS_HORSE = 'plus_horse',
    MINUS_HORSE = 'minus_horse',
    TREASURE = 'treasure',
}

/** 装备区槽位展示顺序（界面与「空白栏数」统计共用；宝物栏在最后） */
export const EQUIP_SLOT_ORDER: readonly EquipSlot[] = [
    EquipSlot.WEAPON,
    EquipSlot.ARMOR,
    EquipSlot.PLUS_HORSE,
    EquipSlot.MINUS_HORSE,
    EquipSlot.TREASURE,
]

/** 装备牌名 */
export enum EquipmentCardName {
    // 武器
    CROSSBOW = 'crossbow',               // 诸葛连弩
    DOUBLE_SWORDS = 'double_swords',     // 雌雄双股剑
    QINGGANG_SWORD = 'qinggang_sword',   // 青釭剑
    ICE_SWORD = 'ice_sword',             // 寒冰剑
    ZHANGBA_SPEAR = 'zhangba_spear',     // 丈八蛇矛
    GREEN_DRAGON = 'green_dragon',       // 青龙偃月刀
    STONE_AXE = 'stone_axe',             // 贯石斧
    FANGTIAN_HALBERD = 'fangtian_halberd', // 方天画戟
    KYLIN_BOW = 'kylin_bow',             // 麒麟弓
    GUDING_BLADE = 'guding_blade',       // 古锭刀
    ZHUQUE_FAN = 'zhuque_fan',           // 朱雀羽扇
    // 防具
    EIGHT_TRIGRAMS = 'eight_trigrams',    // 八卦阵
    NIOH_SHIELD = 'nioh_shield',         // 仁王盾
    VINE = 'vine',                       // 藤甲
    SILVER_LION = 'silver_lion',         // 白银狮子
    // 坐骑
    PLUS_HORSE = 'plus_horse',           // +1 马
    MINUS_HORSE = 'minus_horse',         // -1 马
    // 宝物
    MUNIU_LIUMA = 'muniu_liuma',         // 木牛流马
    YUXI = 'yuxi',                       // 玉玺
    DINGLAN_PEARL = 'dinglan_pearl',     // 定澜夜明珠
    LIULONG_CANJIA = 'liulong_canjia',   // 六龙骖驾
    ZHAOGU_MIRROR = 'zhaogu_mirror',     // 照骨镜
}

/** 武将技能类型 */
export enum SkillType {
    ACTIVE = 'active',
    PASSIVE = 'passive',
    LOCKED = 'locked',
    LIMITED = 'limited',
    AWAKENED = 'awakened',
}

/** 技能触发时机 */
export enum SkillTrigger {
    ON_GAME_START = 'on_game_start',
    ON_TURN_START = 'on_turn_start',
    ON_ACTION_START = 'on_action_start',
    ON_DRAW_CARDS = 'on_draw_cards',
    ON_USE_CARD = 'on_use_card',
    ON_USED_AS_TARGET = 'on_used_as_target',
    ON_DAMAGE_DEALT = 'on_damage_dealt',
    ON_DAMAGE_RECEIVED = 'on_damage_received',
    ON_HP_CHANGED = 'on_hp_changed',
    ON_DYING = 'on_dying',
    ON_KILLED = 'on_killed',
    ON_TURN_END = 'on_turn_end',
    ON_JUDGE = 'on_judge',
    ON_DISCARD = 'on_discard',
    ON_LOSE_EQUIP = 'on_lose_equip',
    ACTIVE = 'active',
}

// ─────────────────────────────────────────────────────────────
// 卡牌
// ─────────────────────────────────────────────────────────────

export interface Card {
    id: string
    suit: CardSuit
    value: number           // 1(A) ~ 13(K)
    category: CardCategory
    name: BasicCardName | TrickCardName | EquipmentCardName
    /** 装备区槽位（武器 / 防具 / 坐骑 / 宝物） */
    equipSlot?: EquipSlot
    /**
     * 扣置在装备牌下的牌（木牛流马）：随装备牌一起移动，
     * 装备牌离开装备区时一并置入弃牌堆。
     */
    underCards?: Card[]
    trickType?: TrickType
    attackRange?: number    // 武器专属
    /** 杀的属性：普通 / 火 / 雷 / 冰（仅杀类基本牌） */
    nature?: 'normal' | 'fire' | 'thunder' | 'ice'
    // 技能转换牌在判定区时保存原始身份（断粮/国色等）
    originalName?: BasicCardName | TrickCardName | EquipmentCardName
    originalCategory?: CardCategory
    /** 被改写前的锦囊子类型：素材本身是延时锦囊时，恢复后仍是延时锦囊 */
    originalTrickType?: TrickType
    /** 虚视为的牌（如神速/长标），不进入弃牌堆 */
    virtual?: boolean
    /** 【影】：从游戏外生成的牌，进入弃牌堆后销毁 */
    isShadow?: boolean
    /** 进入弃牌堆的回合序号（俭衣：本回合因弃置置入的防具牌） */
    discardTurn?: number
    /**
     * 中央区标记：本回合因使用、打出、弃置、判定而离场的牌进入中央区，
     * 回合完全结束时才归入弃牌堆。值为进入中央区的回合序号。
     * 注意：仍存放在 state.discard 数组中，查询弃牌堆/中央区必须走对应 helper。
     */
    centralTurn?: number
    /** 舰楼（闪王濬）已检视过这张进入弃牌堆的装备牌 */
    jianlouSeen?: boolean
    /** 舰楼②即时触发用：该装备牌进入弃牌堆时的回合序号 */
    jianlouDiscardTurn?: number
    /** 因装备替换进入弃牌堆的回合序号：不算作“弃置” */
    replacedEquipTurn?: number
    /** 弃置这张牌的角色下标（进趋：本回合弃置过非伤害牌的角色） */
    discardedByIndex?: number
    /**
     * 流转（刘巴）：其他角色于其回合摸牌阶段外获得此牌的回合序号与获得者下标。
     * 本回合内此牌不能指定刘巴为目标；本回合进入弃牌堆后刘巴获得之。
     */
    liubaBlockTurn?: number
    liubaBlockOwner?: number
    /**
     * 岸然（族王沈）：以「岸然」摸到的牌的回合序号。
     * 本回合获得者在下一张牌里不能使用它，因此本回合内直接拦截使用。
     */
    anranBlockTurn?: number
    /** 被使用的回合序号与使用者下标（暮往等“因使用进入弃牌堆”的判定用） */
    usedTurnSerial?: number
    usedByIndex?: number
    /** 刺【杀】：被【闪】抵消后须弃一张手牌，否则仍造成伤害 */
    stab?: boolean
    /** 佐军：不计入手牌上限，且不能使用或打出 */
    zuojunTagged?: boolean
    /** 赂存（谋张让）：被置为“赂”的手牌，回合结束时随机移去 */
    zhangrangMouLucunTag?: boolean
    /** 暮往：本回合收回的牌，下一次失去时须弃一张牌 */
    muwangTagged?: boolean
    /**
     * 黠慧（董白）：其他角色获得董白的黑色牌后打上的标记。
     * `xiahuiHp` 是打标时持有者的体力值：持有者体力值减少前不能使用、打出或弃置此牌。
     */
    xiahuiTagged?: boolean
    xiahuiHp?: number
    /** 烬灭：造成伤害后弃置目标手牌至与使用者相同 */
    jinmieUserIndex?: number
    /** 薪传（谋戏志才）：已触发过薪传的回合序号 */
    xinchuanFiredTurn?: number
    /** 连环（界庞统）：本牌以此技能额外增加的目标下标 */
    lianhuanExtraTargets?: number[]
    /** 忠义（关羽）：使用这张【杀】的角色下标（结算完毕后弃置其“忠义”牌） */
    zhongyiOwnerIndex?: number
    /** 忠义：这张【杀】还有几个目标没结算完 */
    zhongyiPending?: number
    /** 斩钉（族吴班）：以此法转化出的【杀】，命中时计入次数限制并整理手牌 */
    zhanding?: boolean
    /** 野破（刘繇）：以此法转化出的牌是【桃】还是【杀】 */
    liuyaoYepoMode?: 'peach' | 'slash'
    /** 野破：转化牌的使用者下标（结算完毕后由 card-used 钩子继续「重铸另一牌名」） */
    liuyaoYepoOwnerIndex?: number
    /** 野破：这张牌的重铸询问已经发出过（dispatch 与杀结算完毕都会通知，只处理一次） */
    liuyaoYepoResolved?: boolean
    /** 覆阵（SP文鸯）：这张【杀】的使用者下标 */
    fuzhenOwnerIndex?: number
    /** 覆阵：此【杀】指定的全部目标下标 */
    fuzhenTargets?: number[]
    /** 覆阵：指定目标后秘密选择的那名目标 */
    fuzhenSecretTarget?: number
    /** 覆阵：此【杀】实际造成过伤害的目标下标 */
    fuzhenDamaged?: number[]
    /** 竭逐（朱绩）：这张【杀】的使用者、目标、已造成伤害的目标与以此法弃置的牌数 */
    jiezhuOwnerIndex?: number
    jiezhuTargets?: number[]
    jiezhuDamaged?: number[]
    jiezhuX?: number
    /** 还施（朱绩）：此【杀】是本回合第一张，伤害 +1 */
    huanshiBonus?: boolean
    /** 悍勇（兀突骨）：此牌伤害 +1 的剩余次数（群体牌每个目标各 +1） */
    hanyongBonus?: number
    /** 悍勇：这张牌已经询问过是否发动 */
    hanyongAsked?: boolean
    /** 萦香（族荀莳）：此牌的原持有者下标（其他角色获得后打上） */
    yingxiangOwnerIndex?: number
    /** 巧对（谋黄权）：此牌已被“令此牌无效”（伤害侧按 0 结算） */
    qiaoduiVoid?: boolean
    /** 刚谏（田丰）：此【杀】由刚谏生成，造成伤害时要撤掉使用者的「不能用锦囊」 */
    gangjianOwnerIndex?: number
    /** 问计（SP刘琦）：这张牌是经「问计」从哪名角色手里交过来的——屯江按它继承来源角色的技能 */
    wenjiSourceGeneralId?: string
    /** 问计（SP刘琦）：标记为“问计”牌，回合结束由屯江弃置 */
    wenjiCard?: boolean
    /** 叛侵（孟获）：这张虚拟【南蛮入侵】由几张“蛮”转化而来 */
    panqinManCount?: number
    /** 叛侵：发动者下标 */
    menghuo_panqin_ownerIndex?: number
    /** 叛侵：伤害已攒够、最后一项已执行（每次使用只结算一次） */
    panqinDone?: boolean
    /**
     * 目标数上限覆盖：无谋（神吕布）把普通锦囊当【杀】使用时，
     * 目标数等于转化前锦囊指定的目标数（借刀杀人 2 个、南蛮/万箭对全场），
     * 不能被方天画戟那套「默认 1 个目标」的上限卡住。
     */
    slashMaxTargetsOverride?: number
    /** 举策 / 倨傲：本牌被强制追加的目标下标，单目标锦囊按额外目标单独再结算一次 */
    forcedExtraTargetIndex?: number
    /** 振锋（SP太史慈）：本【杀】的使用者下标与触发的目标下标 */
    taishiciSpZhenfengOwnerIndex?: number
    taishiciSpZhenfengTargets?: number[]
    /** 振锋：在指定目标时因「目标手牌数≤你」而伤害+1的目标下标 */
    taishiciSpZhenfengBonusTargets?: number[]
    /** 本【杀】使用后是否计入了出牌阶段次数限制（用于「此杀不计入次数」退回） */
    attackCountedThisTurn?: boolean
    /** 饮战（SP太史慈）：本【杀】的伤害修正（下一张-1 / 下下张+1） */
    taishiciSpYinzhanDelta?: number
    /** 酖毒（吉平）：此牌是在摸牌阶段之外被其持有者获得的 */
    jipingGainedOutsideDraw?: boolean
    /** 酖毒（吉平）：被“视为【毒】”前的原牌名；进入弃牌堆时恢复 */
    jipingDanduOriginalName?: BasicCardName | TrickCardName | EquipmentCardName
    /** 英博（谋吕蒙）：本轮已有角色使用过同名牌，伤害改为火属性且 +1 */
    yingboFire?: boolean
    yingboBonus?: boolean
    /** 英博：本轮首次使用此牌名，结算后可交给一名其他角色 */
    yingboGiveOwner?: number
    /** 心战（谋马谡）：本次猜测的发动者、目标与猜测结果 */
    mashuMouXinzhanOwnerIndex?: number
    mashuMouXinzhanTargetIndex?: number
    mashuMouXinzhanGuess?: boolean
    /** 心战：此牌结算中是否被响应 */
    mashuMouXinzhanResponded?: boolean
    /** 并才（谋黄月英）：第一张基本牌再结算一次标记与发动者下标 */
    mashuMouBingcaiExtra?: boolean
    mashuMouBingcaiOwnerIndex?: number
    mashuMouBingcaiResolved?: boolean
    /** 寅谋（谋庞统）：被标记为阳牌 / 阴牌 */
    pangtongMouMark?: 'yang' | 'yin'
    /** 宏策（谋庞统）：这些牌不计入手牌上限 */
    pangtongMouNoHandLimit?: boolean
    /** 宜室（夏侯徽）：以此法摸到的黑色牌，本回合无距离和次数限制 */
    xiahouhuiYishiFreeTurn?: number
    /** 无距离限制（牌面临时标记） */
    noRange?: boolean
    /** 不计入使用次数限制（牌面临时标记） */
    noAttackLimit?: boolean
    /** 虚拟牌消耗的实体牌 id（族荀攸【奇策】全部手牌转化后供【蹈节】回收） */
    linkedCardIds?: string[]
    /** 执谏（谋田丰）：此牌被称为“谏” */
    tianfengMouJian?: boolean
    /** 效竭（谋田丰）：令此【杀】对其不可响应的角色下标 */
    tianfengMouXiaojieChoosers?: number[]
    /** 愎果（逄纪）：已因成为此牌目标触发过拼点的角色下标 */
    pangjiBiguoAskedTargets?: number[]
}

// ─────────────────────────────────────────────────────────────
// 武将
// ─────────────────────────────────────────────────────────────

export interface SkillDefinition {
    id: string
    name: string
    description: string
    type: SkillType
    trigger?: SkillTrigger
    /** 技能池稀有度：普通 / 稀有；缺省时按限定技、觉醒技视为稀有 */
    rarity?: 'common' | 'rare'
    /** 势力技：仅在该势力下可用（闪张辽/闪张郃的群、魏双形态） */
    kingdomOnly?: 'wei' | 'shu' | 'wu' | 'qun'
    /** 主帅技：只有主帅位（SeatRole.COMMANDER）才能发动 */
    commanderOnly?: boolean
}

export interface GeneralDefinition {
    id: string
    name: string
    maxHp: number
    /** 起始体力（缺省等于体力上限），用于 3/5、2/3 这类武将 */
    startingHp?: number
    /** 起始护甲（缺省为 0） */
    startingArmor?: number
    gender: 'male' | 'female'
    kingdom: 'wei' | 'shu' | 'wu' | 'qun'
    skills: SkillDefinition[]
    /**
     * 衍生技：觉醒、限定技、转化等途径「获得」的技能，开局并不拥有。
     * 不能写进 `skills`——那会让 `generalHasSkill` 把它当成原生技能（展骥就曾这样错给）。
     */
    grantedSkills?: SkillDefinition[]
    /**
     * 可从「技能池」随机获得的技能 id（神孙权【驭衡】）。
     * 只记 id：定义仍属各技能原本的武将，不在这里复制一份文本。
     */
    obtainableSkills?: string[]
}

// ─────────────────────────────────────────────────────────────
// 武将实例（游戏中）
// ─────────────────────────────────────────────────────────────

export interface EquipZone {
    [EquipSlot.WEAPON]?: Card
    [EquipSlot.ARMOR]?: Card
    [EquipSlot.PLUS_HORSE]?: Card
    [EquipSlot.MINUS_HORSE]?: Card
    [EquipSlot.TREASURE]?: Card
}