/**
 * 武将对局实例 GeneralInstance：牌区、技能状态、回合标记与战斗标记。
 *
 * ── 以 Turn / Round 结尾的字段，按名字表意（checks/repo/_skill-dualkey-check.ts 依赖这条约定）──
 *   `*Used*` / `*Uses`（结尾） —— **限次计数**：这一回合/轮已经用掉几次。
 *   `*Asked*` / `*Prompt*` / `*Gate*` / `*Skip*` / `*Done*` / `*Immune*` / `*Lock*` —— **防重入 / 一次性标记**：
 *        只回答「这一刻是否已经问过、已经结算过」，不表示次数。把这类当次数用，就会少发动。
 *   其余裸 `*Turn*` / `*Round*` —— **周期归属标记**：这条状态属于哪一回合/轮（常在跨阶段传递时配对使用）。
 * 若一个字段字面像标记、实际承担限次，必须登记到 `client/checks/data/skill-field-class.tsv`；
 * 同一技能内出现两个**不同基名**的限次字段（如雄进的①与②各一套 `*Round`），就是「两套限次」，
 * 必须补一条「互不吞并」的断言，否则合并成一个计数器时没有任何检查会红。
 */
import { EquipSlot, Faction, SeatRole, CardCategory, CardSuit, type Card, type EquipZone } from './cards'

/** 核心字段：身份、体力、牌区与基础技能列表 */

/** 核心字段：身份、体力、牌区与基础技能列表 */
export interface GeneralCoreState {
    generalId: string
    playerId: string
    faction: Faction
    /** 势力（魏/蜀/吴/群）：默认取武将定义，可被技能改写 */
    kingdomOverride?: 'wei' | 'shu' | 'wu' | 'qun'
    seatRole: SeatRole
    hp: number
    maxHp: number
    hand: Card[]
    equip: EquipZone
    judgeZone: Card[]
    alive: boolean
    usedLimitedSkills: string[]

    /** 强易（斗地主地主技）：已发动过的目标座位（对每名其他角色各限一次，不占整局限定） */
    qiangyiUsedSeats?: number[]

    /** 述志（界曹操）：被修改为限定技的技能 ID */
    shuzhiLimited?: string

    hasActed: boolean
    /** 觉醒技是否已触发 */
    awakened: boolean

    /** 忠义牌（关羽限定技）：置于该角色武将牌上，使用【杀】后并入弃牌堆 */
    zhongyiCards?: Card[]

    /** 本回合已使用的技能（限一次的技能追踪） */
    skillsUsedThisTurn: string[]
    /** 本回合各技能/武器效果的发动次数（开局“限五次”规则用） */
    skillUseCountsThisTurn?: Record<string, number>
    /** 各技能在**当前阶段**的发动次数，键为 `${currentPhaseKey()}|${技能id}`。
     *  文本写「出牌阶段限 N 次」，而同一回合可能有第二个出牌阶段（殿军/贵相/观微），
     *  按回合计数会把第二段误判成超额。回合开始时清空。 */
    skillUsesByPhase?: Record<string, number>

    /** 弘援（诸葛瑾）：本阶段已触发过的阶段标识 */
    hongyuanPhaseKey?: string
    /** 弘援（诸葛瑾）：待依次交牌的目标下标 */
    hongyuanGiveQueue?: number[]
    /** 觉醒后获得的额外技能 ID */
    acquiredSkills: string[]
    /** 结算期临时继承的技能 ID（诈夺）：只在本次结算内视为拥有，结算结束即清除 */
    tempSkills?: string[]

    /** 仁德本回合已给出的牌数 */
    rendeGivenThisTurn: number
    /** 仁德本回合是否已回复过体力 */
    rendeHealedThisTurn: boolean
    /** 仁德（界刘备）：本阶段已获得过“仁德”牌的角色下标 */
    rendeReceivedThisPhase?: number[]
    /** 仁德（界刘备）：本阶段第二张“仁德”牌的基本牌奖励是否已触发 */
    rendeSecondGivenThisTurn?: boolean

    /** 铁索连环：是否横置 */
    chained: boolean

    /** 本回合是否已饮酒（酒杀加伤标记） */
    wineDrunk: boolean
    /** 酒的加成已绑定到的那张【杀】的本回合序号，用掉即失效 */
    wineBonusAttackNo?: number
}

/**
 * 2013 经典版武将的状态位。
 * 字段顺序与 `client/src/engine/generals.ts` 的 `GENERALS` 顺序一致（同一武将的标记相邻）。
 */
export interface GeneralClassicMarks {
    /** 天妒（戏志才）：判定牌来源标记 */
    tianbianJudge?: boolean

    /** 洛神（界甄姬）：本次洛神所在回合、已获得的牌数与颜色序列 */
    luoshenTurn?: number

    /** 英姿：手牌上限等于体力上限 */
    handLimitEqualsMaxHp?: boolean

    /** 咆哮（界张飞）：本回合下一次【杀】造成伤害+1 */
    paoxiaoBonus?: boolean

    /** 神速（界夏侯渊）：已选②且未选①时，待出牌阶段入口再跳过 */
    shensuSkipActionPending?: boolean

    /** 铁骑（界马超）：非锁定技失效，持续到目标下回合开始 */
    skillsDisabled?: boolean

    /** 观星（界诸葛亮）：本回合结束阶段可再次观星 */
    guanxingEndAgain?: boolean

    /** 激昂②（界孙策）：本回合已因弃置获得过红色【杀】或【决斗】 */
    jiangJieTurn?: number

    /** 青囊（界华佗）：本回合已使用过的目标下标 */
    qingnangTargets?: number[]
    /** 青囊（界华佗）：上一次弃置的牌为红色，本阶段可再次发动 */
    qingnangRepeat?: boolean
}

/**
 * 平衡版武将的状态位。
 * 字段顺序与 `client/src/engine/generals.ts` 的 `GENERALS` 顺序一致（同一武将的标记相邻）。
 */
export interface GeneralBalanceMarks {
    /**
     * 智迟（陈宫）：免疫【杀】与普通锦囊牌的回合标识。
     * 记录“受到伤害时所处的回合”（= 当时行动武将的下标）；
     * 当前行动武将与之相同才免疫，回合切换时由 runTurnStart 清零。
     */
    zhichiImmuneTurn?: number

    /** 矫诏（司马懿-竞）：展示的牌与声明的牌名 */
    jiaozhaoCardId?: string
    /** 藏器（司马懿-竞）：矫诏强化次数 0–2，由藏器每次 +1 */
    jiaozhaoUpgrade?: number
    // ── 乱斗版第三批（界将升级）状态位（均可选） ──
    /** 矫诏（司马懿-竞）：修改一发动时的大回合号（每轮限一次） */
    jiaozhaoMod1Round?: number
    /** 矫诏（司马懿-竞）：修改二发动时的大回合号（每轮限一次） */
    jiaozhaoMod2Round?: number

    /** 点虎（黄权）：拥有“筹进”标记的角色下标 */
    dianhuTargetIndex?: number
    /** 点虎（黄权）：是否已询问过选择目标 */
    dianhuPrompted?: boolean
    /** 点虎（黄权）：本回合已因“筹进”摸牌的次数与所属回合序号 */
    dianhuDrawCount?: number
    dianhuCountTurn?: number

    // ── 界顾雍 / 界甄姬 ──
    /** 秉壹（界顾雍）：本阶段已发动过的阶段标识 */
    guyong_bingyi_phaseKey?: string

    /** 纵玄（界虞翻）：各角色本回合第一次因弃置触发过纵玄时的回合序号（座位下标 → 回合序号） */
    zongxuanAskedTurns?: Record<number, number>

    // ── 自用平衡版新武将状态位（均可选） ──
    /** 裸衣（界许褚）：本回合【杀】/【决斗】伤害+1，持续到自己下回合开始 */
    luoyiActive?: boolean

    /** 战神（吕布-竞）：已获得的效果编号（1~4） */
    zhanshenEffects?: number[]

    /** 强袭（界典韦）：本阶段已发动次数 */
    qiangxiUsesPhase?: number
    /** 强袭（界典韦）：本阶段已指定过的目标下标 */
    qiangxiTargetsPhase?: number[]
    /** 本回合受到的伤害次数（狞恶） */
    damageTimesThisTurn?: number

    /** 奋威（界甘宁）：限定技，整局只能发动一次 */
    fenweiUsed?: boolean

    /** 清俭：已发动过的回合（每回合限一次） */
    qingjianTurn?: number

    /** 武烈：受到的“烈”标记数 */
    lieMarks?: number
}

/**
 * 平衡拓展版武将的状态位。
 * 字段顺序与 `client/src/engine/generals.ts` 的 `GENERALS` 顺序一致（同一武将的标记相邻）。
 */
export interface GeneralBalanceExtMarks {
    // ── 通用状态位（新武将技能用，均可选） ──
    /** 置于武将牌上的牌（谦逊/引兵/屯田等） */
    generalPile?: Card[]
    /** 谦逊（界陆逊）：置于武将牌上的手牌返还回合 */
    qianxunPileTurn?: number

    // ── 乱斗版第十一批（武将池更新）状态位（均可选） ──
    /** 谦雅（孙乾 / 界孙乾）：本阶段已因谦雅摸牌的阶段键（回合序号:阶段） */
    qianyaDrawPhase?: string
    /** 说盟（孙乾）：上一个阶段结束时记录的牌 id，用于统计「本阶段失去过」的牌数 */
    shuomengPhaseIds?: string[]
    /** 说盟（孙乾）：上次刷新快照所属的阶段键（同一阶段只评估一次） */
    shuomengSnapshotPhase?: string
    /** 潜龙（SP曹髦）：持有的“决”数量（不超过 20） */
    jueMarks?: number

    /** 良助（SP孙尚香）：曾令其摸牌的角色 generalId 列表 */
    liangzhuHelped?: string[]
    /** 已失去的技能（SP孙尚香返乡） */
    lostSkills?: string[]

    /** 奇制（王基）：本回合发动次数 */
    qizhiCount?: number

    /** 本回合最后使用的牌的花色与点数（渐营） */
    lastUsedCard?: { suit: CardSuit; value: number }

    /** 飞军（王平）：兵略已结算过的角色下标 */
    feijunTargets?: number[]

    /** 奋迅：本回合无视与其距离的目标下标 */
    fenxunTargetIndex?: number
    /** 奋迅：本回合是否已对该目标造成过伤害 */
    fenxunDamagedTarget?: boolean
    /** 奋迅（界丁奉）：界版没有「未造成伤害则弃牌」的代价 */
    fenxunNoPenalty?: boolean

    /** 短兵（界丁奉）：本回合上一张使用牌的目标下标与回合序号 */
    duanbingPrevTargets?: number[]
    duanbingPrevTurn?: number

    /** 潜袭（马岱）：本回合不能使用/打出该颜色的手牌 */
    qianxiColor?: 'red' | 'black'
    /** 潜袭（界马岱）：展示的牌与本回合序号 */
    qianxiCardId?: string

    /** 推锋（李通）：本回合额外的【杀】次数上限 */
    extraSlashCount?: number

    /** 独锋（凌操）：本阶段攻击范围与杀次数加成 */
    dufengBonus?: number

    /** 黩武：本阶段是否已锁定 */
    duwuLockedThisPhase?: boolean

    /** 本回合使用过的牌数（蔡夫人窃听） */
    cardsUsedThisTurn?: number

    /** 本弃牌阶段已弃置的手牌数（旋风） */
    discardedHandThisPhase?: number

    /** 智愚（界荀攸）：本回合【奇策】额外发动次数上限 */
    qiceBonusThisTurn?: number

    /** 秘计（界王异）：本回合结束阶段额外发动一次【秘计】 */
    mijiExtraThisTurn?: boolean

    /** 拒战（严颜）：true=阳，false=阴 */
    juzhanYang?: boolean
    /** 严颜拒战：本回合不能对其使用牌的目标下标（同一回合可累加多个，不互相覆盖） */
    forbiddenTargetIndices?: number[]
    /** @deprecated 旧单槽位字段，已被 forbiddenTargetIndices 取代；仅保留给 .batch/opponents 历史快照的类型检查 */
    forbiddenTargetIndex?: number

    /** 疠火（程普）：本次【杀】由疠火转化为火【杀】 */
    lihuoFirePhase?: boolean
    /** 疠火（程普）：本次转化【杀】是否造成过伤害 */
    lihuoDamaged?: boolean
    /** 醇醪（界程普）：本轮以此法使用【酒】的次数与所属大回合号 */
    chunlaoWineRound?: number
}

/**
 * 乱斗版武将的状态位。
 * 字段顺序与 `client/src/engine/generals.ts` 的 `GENERALS` 顺序一致（同一武将的标记相邻）。
 */
export interface GeneralBrawlMarks {
    /** 泄机（唐周）：本技能最近触发的回合序号 */
    tangzhouXiejiLastTurn?: number
    /** 泄机（唐周）：当前触发正在扫描的下一项（0-3 对应 1-4） */
    tangzhouXiejiNextItem?: number
    /** 泄机（唐周）：当前触发已执行的项数 */
    tangzhouXiejiExecuted?: number
    /** 盈门（界许劭）：“访客”武将 id 列表（游戏开始时置 4 张，回合开始时补至 4 张） */
    yingmenVisitors?: string[]
    /** 评鉴（界许劭）：已选定、等待于对应时机发动的“访客”技能 id（不进入 acquiredSkills，最多一个） */
    xushaoJieGrants?: string[]
    /** 评鉴（界许劭）：本轮已选定、尚未发动的“访客”技能来源武将 id（用于触发后移去该访客） */
    xushaoJieGrantVisitor?: string[]

    /** 谮毁（界孙鲁班）：本回合已因选项2失效 */
    sunlubanJieZenglingInvalidTurn?: number

    /** 评荐（许劭）：已获得过的技能 ID */
    pingjianGained?: string[]
    /** 评荐（许劭）：本次获得技能的回合（回合结束时移除） */
    pingjianTurn?: number
    /** 评荐（许劭）：本次获得的技能 ID（时机结束时移除） */
    pingjianGranted?: string
    /** 评荐（许劭）：本次技能的时机（出牌阶段末端 / 回合结束 / 伤害结算完成） */
    xushao_pingjian_timing?: 'action' | 'end' | 'damage'
    /** 评荐（许劭）：已获得过的技能 id、本次获得技能与失效阶段 */
    pingjianSkills?: string[]

    /** 好施（界鲁肃）：获得牌的受益者下标，直到鲁肃下个回合开始前其可在鲁肃成为目标后交牌 */
    haoshiGuardReceiver?: number
    /** 缔盟（界鲁肃）：出牌阶段结束时须弃置的牌数 */
    dimengDebt?: number

    /** 强识（界张松）：本阶段展示的牌类别（使用该类别的牌后可摸一张） */
    qiangshiCategory?: string
    /** 献图（界张松）：以此法交给牌的角色下标 */
    zhangsong_xiantu_targetIndex?: number
    /** 献图（界张松）：以此法交给的牌数 */
    xiantuCount?: number
    /** 献图（界张松）：发动时的回合序号（阶段结束时结算失血） */
    xiantuTurn?: number
    /** 献图（界张松）：发动时目标已造成的伤害基线 */
    xiantuDamageBaseline?: number

    /** 明鉴（界曹叡）：下个回合手牌上限与【杀】次数上限+1 */
    mingjianBonus?: boolean
    /** 明鉴（界曹叡）：其下个回合首次造成伤害后可发动一次“恢拓”（存界曹叡的座位下标） */
    mingjianHuituoOwner?: number

    /** 誉虚（许靖）：本阶段下一次用牌结算后不能发动誉虚且须弃置一张牌 */
    yuxuPenalty?: boolean
    /** 誉虚（许靖）：本回合因【实荐】获得【誉虚】的回合序号 */
    yuxuGrantedTurn?: number

    /** 宽释（阚泽）：施加者座位下标 */
    kuanshiSourceIndex?: number
    /** 宽释（阚泽）：跳过下个摸牌阶段 */
    skipDrawNextTurn?: boolean
    /** 跳过下个摸牌阶段的来源技能名（宽释 / 猝袭）：日志按它归因 */
    skipDrawReason?: string
    /** 下书（阚泽）：展示的牌 id 与领取方向 */
    kanze_xiashu_gain_shownIds?: string[]
    /** 下书（阚泽）：本回合已发动过的回合序号 */
    xiashuTurn?: number

    /** 修好（邓芝）：本技能最近发动的回合序号 */
    xiuhaoTurn?: number
    /** 本回合获得的牌的 id（自书/素俭） */
    gainedCardIdsThisTurn?: string[]

    /** 晖云（胡班）：各选项最近一次使用的轮次 */
    huiyunUsedRound?: Record<string, number>
    /** 晖云（胡班）：以晖云使用【火攻】的回合序号 */
    huiyunTurn?: number
    /** 晖云（胡班）：【火攻】目标下标 */
    huban_huiyun_targetIndex?: number
    /** 晖云（胡班）：本次【火攻】由晖云转化，等待结算后选择 */
    huiyunPending?: boolean
    /** 晖云（胡班）：目标展示的牌 id */
    huban_huiyun_shownCardId?: string

    /** 自书（马良）：正在由自书摸牌，避免递归 */
    zishuDrawing?: boolean

    // ── 乱斗版第十批（武将池更新）状态位（均可选） ──
    /** 抚蛮（马忠）：本阶段已指定的角色下标 */
    fumanTargetsPhase?: number[]
    /** 抚蛮（马忠）：给出的牌 id 与所属回合序号 */
    mazhong_fuman_cardId?: string
    fumanTurn?: number
    /** 抚蛮（马忠）：以此牌造成伤害时需发牌的马忠下标 */
    fumanDamageOwner?: number

    /** 佐军（谋沮授）：本阶段已发动过的阶段键 */
    zuojunPhaseKey?: string
    /** 佐军：有被标记的牌待清除（目标自己的回合结束时清） */
    zuojunTagged?: boolean
    /** 佐军：标记时若正处于目标自己的回合，跳过该回合结束时的清除 */
    zuojunSkipTurn?: number
    /** 暮往（谋沮授）：本回合已收回过牌的回合序号 */
    muwangTurn?: number
    /** 暮往：本回合收回、尚未失去的牌 id */
    muwangCardId?: string

    /** 先辅（戏志才）：选定角色下标 */
    xianfuIndex?: number

    /** 活墨（钟繇）：本回合已使用过的基本牌牌名（属性杀归并为 attack） */
    basicUsedThisTurn?: string[]

    /** 【酒】的「每阶段限一次」记账键：	urnSerial:turnPhase:actionPhaseSerial（换出牌阶段即重新给额度） */
    wineUsedPhaseKey?: string

    /** 品第：本回合发动次数、已选角色与已用类别 */
    pindiCount?: number

    /** 箜声：本回合置于武将牌上的牌（结束阶段处理） */
    kongshengActive?: boolean

    /** 燕语（夏侯氏）：本阶段重铸【杀】数 */
    yanyuRecast?: number
    /** 燕语（界夏侯氏）：本回合重铸非【杀】牌数 */
    yanyuNonSlashRecasts?: number
    /** 燕语（界夏侯氏）：技能失效的回合序号 */
    yanyuDisabledTurn?: number

    /** 雅俊（崔琰）：本阶段是否已发动②（出牌阶段开始的拼点） */
    cuiyanYajunUsedPhase?: boolean
    /** 尊嫡（崔琰）：本阶段是否已发动 */
    zundiUsedPhase?: boolean

    // ── 乱斗池剩余技能状态位（均可选） ──
    /** 卫境（鲁芝）：本技能最近发动的大回合号（每轮限一次） */
    weijingRound?: number

    // ── 族陈群 / 族陈泰：新增武将状态位（均可选） ──
    /** 革制（族陈群）：本回合已发动所处回合序号 */
    gezhiTurn?: number
    /** 革制：本回合只能使用的牌的类别（与伤害来源共同受限） */
    gezhiLockTurn?: number
    gezhiLockCategories?: CardCategory[]
    /** 革制：待分配的牌（弃牌堆中的牌 id） */
    gezhiDistributeIds?: string[]
    /** 明典（族陈群）：本轮已重铸过的基本牌牌名 */
    mingdianNames?: string[]
    /** 明典：上述记录所属的轮次（大回合号） */
    mingdianRound?: number
    /** 明典：本回合使用过的牌名 */
    usedCardNamesThisTurn?: string[]
    /** 士则（族陈群 / 族陈泰）：本回合已发动所处回合序号 */
    shizeTurn?: number
    /** 士则：攻击范围加成（直到其下次受到伤害） */
    shizeBonus?: number

    // ── 族王浑 / 族王沦 / 族王广 ──
    /** 本阶段开始时的手牌数（抚循的“仅以此法变化过”判定用） */
    phaseStartHandCount?: number
    /** 本阶段开始时的手牌 id 快照（抚循：识别被使用/弃置/其他方式换牌导致的隐性变化） */
    phaseStartHandIds?: string[]
    /** 间难（族杨彪）：本阶段最近一次检查时手牌非空的角色下标，用于识别“失去最后的手牌”事件 */
    jiannanNonEmptyIndices?: number[]

    /** 刚鲠（势田丰）：本阶段是否已发动 */
    ganggengPhaseKey?: string
    /** 刚鲠：回合结束时比较手牌数的目标下标 */
    ganggengTargetIndex?: number
    /** 刚鲠：上述记录对应的回合序号 */
    ganggengTurn?: number
    /** 死谏（势田丰）：发动计数所属的回合序号 */
    sijianTurn?: number
    /** 死谏：本回合已发动次数 */
    sijianUsed?: number
    /** 死谏：本局已发动“背水”的次数 */
    sijianBeishuiCount?: number
    /** 死谏：使用下一张牌后需弃置一张牌的标记 */
    sijianMarked?: boolean

    /** 金烬（谋戏志才）：移出的牌 */
    jinjinCards?: Card[]
    /** 金烬：下次受到伤害的回合序号（该回合结束时归还） */
    jinjinReturnArmed?: number

    /** 定州（鲁肃-竞）：本回合已发动过的回合序号 */
    dingzhouTurn?: number

    /** 观微（潘濬）：本阶段使用过的牌的花色 */
    guanweiSuits?: CardSuit[]
    /** 观微（潘濬）：本回合已发动过的回合序号 */
    guanweiTurn?: number
    /** 观微（潘濬）：额外的出牌阶段 */
    extraActionPhase?: boolean

    /** 博览（钟琰）：本阶段已发动博览的阶段键 */
    bolanPhaseKey?: string
    /** 博览：本阶段令当前回合角色视为拥有的技能 id */
    bolanGranted?: string

    /** 同协（赵俨）：自己选择的“协”角色下标 */
    tongxieSeats?: number[]
    /** 同协：该角色身上的“协”来自哪名角色（座位下标） */
    tongxieBy?: number
    /** 同协：本回合失去过体力的回合序号 */
    tongxieLostHpTurn?: number
    /** 本回合最后失去体力的回合序号（loseHp 统一记录；同协②「本回合未失去过体力」用） */
    hpLostTurn?: number
    /** 失去体力（loseHp）累计次数：供忠允等「失去体力除外」的体力变化判定区分来源 */
    loseHpSeq?: number
    /** 同协：本次【杀】为同协后续，不再触发同协 */
    tongxieFollowupCardId?: string

    /** 去惑（族杨修 / 族杨众）：本回合已发动 */
    quhuoTurn?: number
    /** 绝途（族杨众）：本回合已发动 */
    jueTuTurn?: number
    /** 苦渡（族杨众）：已发动（限定技） */
    kuduUsed?: boolean
    /** 苦渡：目标下标与剩余以此法摸牌次数 */
    kuduTargetIndex?: number
    kuduRemaining?: number
    /** 苦渡：额外回合待执行 */
    kuduExtraTurn?: number

    /** 蜕骨（闪司马懿）：本回合因翻面被跳过的轮次号（轮结束补一个额外回合） */
    tuiguSkippedRound?: number
    /** 背誓（闪司马懿）：下次受到的伤害 +1 */
    beishiMark?: boolean

    /** 相濡（闪张角）：本回合发动过（未觉醒的「交一张 / 弃两张」计数） */
    xiangruCountTurn?: number
    /** 相濡（觉醒后）：本回合已替其他角色发动过 */
    xiangruTurn?: number
    /** 相濡（觉醒后）：本回合已为保护自己发动过 */
    xiangruSelfTurn?: number
    /** 悟道（闪张角）：已觉醒，相濡改为弃置两张 */
    xiangruAwakened?: boolean

    /** 筑围（闪陆抗）：本阶段已发动（阶段键） */
    zhuweiPhaseKey?: string
    /** 筑围（闪陆抗）：本回合已因他人多目标出牌发动 */
    zhuweiMultiTurn?: number

    /** 突围（闪张辽）：本阶段键 / 本阶段已拿过牌的角色 / 待结算「未受伤还牌」的目标 */
    tuweiPhaseKey?: string
    tuweiUsed?: number[]
    tuweiDebt?: number[]
    /** 突围：本回合下一张使用的牌无次数限制（用掉即清除，记回合序号防跨回合残留） */
    tuweiFreeNextCardTurn?: number

    /** 殿军（张翼-竞）：本回合已触发过殿军的回合序号 */
    dianjunTurn?: number
    /** 殿军：1点伤害的响应尚未结算完毕，结束后仍需执行额外出牌阶段 */
    dianjunPending?: boolean
    /** 亢锐（张翼-竞）：本回合已触发过亢锐的回合序号（记在受伤角色上） */
    kangruiTurn?: number
    /** 亢锐：本回合下次造成的伤害+1 */
    kangruiBonus?: boolean
    /** 亢锐：本回合造成伤害后，手牌上限为0（任一选项都会挂上该标记） */
    kangruiWatch?: boolean
    /** 亢锐：本回合造成伤害后，手牌上限为0 */
    kangruiHandLimitZero?: boolean

    /** 移荣（族吴苋）：本阶段已发动次数 */
    yirongUsesPhase?: number
    /** 贵相（族吴苋）：本回合已到达的阶段序数（准备1 / 判定2 / 摸牌3 / 出牌4 / 弃牌5 / 结束6） */
    guixiangPhases?: number
    /** 贵相（族吴苋）：被替换为出牌阶段的阶段键，额外出牌阶段结束后据此续接后续阶段 */
    guixiangResumePhase?: 'prep' | 'judge' | 'draw' | 'action' | 'discard' | 'end'
    // ── 族吴苋 / 族荀采 / 族荀谌 ──
    /** 穆荫（族吴苋）：手牌上限加成（可叠加） */
    muyinBonus?: number

    /** 驭衡（神孙权）：本回合临时获得的技能 id（回合结束时失去并摸等量牌） */
    yuhengSkills?: string[]

    /** 本回合使用过的牌数（不含打出/响应；捷谏的“第X张牌”与诫厉的 Y 用） */
    usedCardsTurnNoResponse?: number
    /** 惶汗（族钟毓）：本回合发动次数与所属回合序号 */
    huanghanCount?: number

    /** 承启（族钟繇）：本次转化的牌名字数之和 X 与所选牌名 */
    zhongyao_zu_chengqi_nameLength?: number

    /** 孤城（族陆康）：本阶段拼点次数 */
    guchengCount?: number
    /** 孤城：本阶段已发动 */
    guchengPhaseKey?: string
    /** 泽烈：失去场上最后一张牌的记录（版面牌数） */
    fieldCardCount?: number
    /** 泽烈：本回合已发动 */
    zelieTurn?: number
    /** 泽烈：本回合下一次摸牌后额外摸一张 */
    zelieBonusTurn?: number

    // ── 族陆郁生 / 族陆景 / 族陆康 ──
    /** 拾昔（族陆郁生）：已记录的花色与牌名（每局每个花色限一次） */
    shixiRecords?: { suit: string; name: string }[]
    /** 坚白（族陆郁生）：本回合已发动过的牌的类别 */
    jianbaiUsedCategories?: string[]
    /** 坚白：已发动类别按哪个回合记账（跨回合自动清空） */
    jianbaiUsedTurn?: number
    /** 坚白：本回合是否发动过 */
    jianbaiTriggeredTurn?: number
    /** 坚白：本回合每张牌被保留的次数（牌 id → 次数） */
    jianbaiKept?: Record<string, number>

    /** 追忆（界步练师）：结束阶段发动时指定的角色下标（死亡时对其再次发动） */
    zhuiyiTargetSeat?: number

    /** 弓骑（韩当）：本阶段攻击范围无限 */
    infiniteRangePhase?: boolean

    /** 本回合手牌上限的覆盖值（急攻：等于本阶段造成的伤害） */
    handLimitOverride?: number
    /** 急攻（郭图逢纪）：本回合手牌上限等于本阶段造成的伤害 */
    jigongActive?: boolean
    /** 急攻：本阶段以此法摸的牌数（阶段结束时据此判断是否回复） */
    jigongDrawn?: number

    /** 镇御（谋朱然）：本轮以此法使用的基本牌牌名（失效判定） */
    zhenyuUsedName?: string
    /** 镇御：上述记录所属的轮号 */
    zhenyuUsedRound?: number

    /** 截路（谋朱然）：待观察的弃牌堆事件 */
    jieluTurn?: number
    jieluTargetIndex?: number
    jieluValue?: number

    /** 邀名（界全琮）：最近一次发动所在回合序号 */
    yaomingTurn?: number
    /** 赈赡（界全琮）：最近一次发动所在回合序号 */
    zhenshanUseTurn?: number
    /** 邀名授予的“其回合内赈赡无次数限制”标记（记录该角色座位） */
    zhenshanFreeSeat?: number

    /** 断发：本阶段已弃置的黑色牌数 */
    duanfaCount?: number

    // ── 乱斗版第四批（新增武将）状态位（均可选） ──
    /** 精策（界郭淮）：本回合使用过的牌的类别 */
    jinceCategories?: string[]
    /** 精策（界郭淮）：本回合已使用过牌的花色 */
    jinceSuits?: CardSuit[]

    /** 胆守（界朱然）：本阶段已执行过的项（1~4） */
    danshouItems?: number[]

    /** 薛综【复难】：最近使用的牌与本回合序号 */
    funanLastCard?: Card
    /** 薛综【复难】：本回合被封印、不能使用或打出的牌 */
    funanSealedCards?: string[]
    /** 薛综【诫训】：此前发动次数 */
    jiexunUses?: number
    /** 薛综【复难】：是否已升级 */
    funanUpgraded?: boolean

    // ── 乱斗版第九批（新增武将）状态位（均可选） ──
    /** 笔伐（陈琳）：置于该角色武将牌上的“笔伐”牌 */
    bifaCards?: Card[]
    /** 笔伐（陈琳）：放置者座位下标 */
    bifaSourceIndex?: number
    /** 颂词（陈琳）：本阶段已发动过的选项（draw=摸牌项 / discard=弃牌项，按阶段重置） */
    songciUsedOptions?: string[]
    /** 颂词（陈琳）：上述记录所属的阶段键 */
    songciPhaseKey?: string
    /** 历史对手快照 v0-2026-12-15 仍使用按目标座位记录的旧字段（当前引擎改用 songciUsedOptions） */
    songciUsedSeats?: number[]

    /** 展骥（SP庞统）：正在由展骥自身摸牌，避免递归 */
    zhanjiDrawing?: boolean

    /** 和衷（费祎）：展示牌的点数与下一张普通锦囊额外结算的方向 */
    hezhongValue?: number

    /** 苟得（孟达）：本回合已执行项的位掩码与回合序号 */
    goudeMask?: number

    /** 带砺（罗宪）：被展示而标记的手牌 id */
    dailiCardIds?: string[]

    /** 督粮（李严）：下个回合摸牌阶段多摸的牌数 */
    duliangDrawBonusCount?: number

    /** 督粮（李严）：本局因“督粮”使其他角色获得的牌数（使命成功判定） */
    duliangGivenCards?: number

    /** 督粮（李严）：使命结果，成功获得“辅汉”、失败获得“庸肆” */
    duliangMission?: 'success' | 'failed'

    /** 督粮（李严）：曾经持有过手牌（判定“失去最后一张手牌”） */
    liyanHadHand?: boolean

    /** 屯储（李丰）：武将牌上的“粮” */
    liangCards?: Card[]

    /** 输粮（李丰）：本次摸牌阶段已被“粮”替换，不再摸牌 */
    shuliangReplaced?: boolean

    /** 本回合使用或打出的牌数（蒺藜） */
    cardsUsedTurnCount?: number
    /** 蒺藜（沙摩柯）：本回合已触发过的回合序号 */
    jiliTurn?: number

    // ── 吕范 / 孙邵 / 吾彦 ──
    /** 典财（吕范）：本阶段开始时手牌与装备区的牌 id，用于统计“失去过”的牌数 */
    diancaiPhaseIds?: string[]

    /** 怀远（羊祜）：仍在手牌里的“绥”牌 id */
    huaiyuanSui?: string[]
    /** 怀远：以此法累计获得的手牌上限加值 */
    huaiyuanHandLimit?: number
    /** 怀远：以此法累计获得的攻击范围加值 */
    huaiyuanRange?: number
    /** 崇信（羊祜）：本阶段是否已发动 */
    chongxinPhaseKey?: string

    /** 百出（族荀攸）：已记录过的“花色+类别”组合键（如 spade:basic） */
    baichuCombos?: string[]
    /** 百出（族荀攸）：已记录的普通锦囊牌名 */
    baichuNames?: string[]
    /** 百出（族荀攸）：视为拥有【奇策】的大回合号（本轮内有效） */
    baichuQiceRound?: number
    /** 蹈节（族荀攸）：已发动过的回合序号 */
    daojieTurn?: number

    /** 周旋（SP张郃）：置入“旋”时的回合序号（下个出牌阶段结束时收回） */
    zhouxuanTurn?: number
    /** 周旋（SP张郃）：已询问过弃牌阶段放置“旋”的回合序号 */
    zhouxuanAskedTurn?: number

    /** 选备（杨艳）：本阶段已发动选备的阶段键 */
    xuanbeiPhaseKey?: string
    /** 选备：本次视为使用的【杀】牌 id */
    xuanbeiSlashId?: string
    /** 选备：此【杀】是否对杨艳造成了伤害（结算摸一张或两张） */
    xuanbeiDamaged?: boolean

    // ── 陈珪 / 谋沮授 / 承许攸 ──
    /** 营图（陈珪）：本回合已发动过的回合序号 */
    yingtuTurn?: number

    /** 三陈（杜预）：本阶段已发动次数 */
    sanchenUsed?: number
    /** 三陈：计数所属阶段键 */
    sanchenPhaseKey?: string
    /** 三陈：本阶段额外次数上限 */
    sanchenBonus?: number
    /** 三陈：本阶段不能再选择的目标下标 */
    sanchenForbidden?: number[]
    /** 三陈：本局累计发动次数（昭讨觉醒条件） */
    sanchenTotal?: number

    /** 贤膺（秦朗）：本轮已以此法弃置的牌数记录 */
    qinlang_xianying_discardCounts?: number[]
    /** 贤膺：上述记录所属的轮号 */
    xianyingRound?: number
    /** 贤膺：准备阶段已询问过的回合序号 */
    xianyingPromptTurn?: number
    /** 贤膺：可在当前回合结束时视为使用的牌 */
    xianyingEndCards?: Card[]
    /** 贤膺：上述牌可使用的回合序号 */
    xianyingEndTurn?: number

    /** 嚣翻（彭羕）：本回合此技能失效的回合序号 */
    xiaofanDisabledTurn?: number
    /** 嚣翻：本回合使用过牌的类别与所属回合序号 */
    xiaofanCategories?: CardCategory[]
    xiaofanTurn?: number
    /**
     * 嚣翻：本阶段已经放弃过的阶段键。
     *
     * 嚣翻是「需要使用牌时」的被动，引擎不限发动次数，于是「发动→看牌→
     * 没有合法目标→放弃」这一串不改变任何状态，AI 会立刻再次报价，自对弈里
     * 表现为同一个出牌阶段空转上万步。放弃一次就记下来，本阶段不再询问。
     */
    xiaofanDeclinedPhaseKey?: string
    /** 侻失（彭羕）：下一次由手牌数小于你的角色使用的牌无距离与次数限制 */
    tuishiBuff?: boolean
    /** 侻失：本回合使用伤害牌未造成伤害的次数与所属回合序号 */
    tuishiFailCount?: number
    tuishiFailTurn?: number
    /** 侻失：本回合使用过的伤害牌 id（是否造成伤害记录在牌上） */
    tuishiDmgCards?: string[]

    /** 耽意（郤正）：上一张使用的牌的目标下标 */
    danyiLastTargets?: number[]
    /** 文灿（郤正）：本阶段是否已发动 */
    wenkanUsedPhase?: boolean
    /** 文灿（郤正）：本回合对其使用牌无距离与次数限制的角色下标 */
    wenkanTargets?: number[]
    /** 文灿（郤正）：上述豁免生效的回合序号 */
    wenkanTurn?: number

    /** 善断（周处）：可选数值池（初始 1,2,3,4） */
    shanduanValues?: number[]
    /** 善断：本回合首次进入阶段时保存的数值快照 */
    shanduanTurnValues?: number[]
    /** 善断：快照对应的回合序号 */
    shanduanTurn?: number
    /** 善断：本回合摸牌阶段的摸牌数 */
    shanduanDraw?: number
    /** 善断：本回合攻击范围基数 */
    shanduanRange?: number
    /** 善断：本回合【杀】次数上限数值 */
    shanduanShaValue?: number
    /** 善断：本回合手牌上限数值 */
    shanduanHandLimit?: number
    /** 义烈（周处）：本轮已使用过的基本牌牌名 */
    yilieNames?: string[]
    /** 义烈：上述记录对应的轮号 */
    yilieRound?: number

    // ── 族杨修 / 族杨众 / 族王凌 ──
    /** 捷悟（族杨修）：本阶段手牌可见的角色下标与发动回合 */
    jiewuTargetIndex?: number
    /** 捷悟：本阶段已展示次数与本回合已展示的牌 id */
    jiewuCount?: number
    /** 高视（族杨修）：本回合已发动 */
    gaoshiTurn?: number
    /** 高视：本次亮出的总张数（判定「使用了所有亮出的牌」） */
    gaoshiRevealedCount?: number
    /** 高视：待询问是否使用的亮出牌 id（从上往下处理） */
    gaoshiPendingIds?: string[]
    /** 高视：本次已使用的亮出牌数 */
    gaoshiUsedCount?: number

    // ── 族钟会 / 族钟毓 / 族钟繇 ──
    /** 迂志（族钟会）：本轮被标记的手牌 id（每轮开始展示并标记，每轮结束弃置） */
    yuzhiMarkedCardId?: string
    /** 迂志：本轮标记牌的牌名字数 X（= 本轮因此技能摸的牌数） */
    yuzhiX?: number
    /** 迂志：上一轮因此技能摸的牌数（缺省/负数表示没有上一轮，不参与判定） */
    yuzhiPrevDraw?: number
    /** 迂志：本轮使用过的牌数（每轮开始清零） */
    roundCardsUsed?: number
    /** 挟术（族钟会）：技能失效的回合序号（本回合有角色进入过濒死时置位） */
    xieshuDisabledTurn?: number
    /** 挟术：最近一次发动所在的回合序号 */
    xieshuUsedTurn?: number

    /** 博图（界吕蒙）：本轮已发动次数与大回合号 */
    botuUses?: number
    /** 回合开始时弃牌堆的牌 id 快照（博图判断本回合置入弃牌堆的花色） */
    discardBaseline?: string[]

    /** 成章（界曹植）：本局累计造成的伤害值 */
    damageDealtTotal?: number
    /** 成章：本局累计受到的伤害值 */
    damageTakenTotal?: number
    /** 酒诗（界曹植）：成章觉醒后改为“翻面后随机获得一张锦囊牌” */
    jiushiModified?: boolean

    /** 奋励（朱桓）：本回合跳过的阶段数（平寇用） */
    fenliSkips?: number

    /** 离论：本阶段已发动的阶段键（区分同一回合的多个出牌阶段） */
    lilunPhaseKey?: string
    /** 离论（族王广）：本回合已重铸过的牌名与所属回合序号 */
    lilunNames?: string[]
    /** 见机（族王广）：本回合使用过牌的回合序号（判断相邻角色本回合是否用过牌） */
    usedCardTurnSerial?: number
    /** 见机（族王广）：本回合成为【杀】或【决斗】目标的回合序号 */
    targetedBySlashDuelTurn?: number

    /** 义绝（界关羽）：非锁定技失效的回合序号 */
    yijueNoSkillTurn?: number
    /** 义绝（界关羽）：♥【杀】伤害+1 的回合序号 */
    yijueHeartBonusTurn?: number
    /** 义绝（界关羽）：♥【杀】伤害+1 的目标角色下标 */
    yijueHeartTarget?: number

    /** 倾袭（界曹休）：本次【杀】获得伤害+1的目标下标 */
    qingxiBonusTargets?: number[]
    /** 倾袭（界曹休）：上述标记绑定的牌 id */
    qingxiBonusCardId?: string

    /** 焚心（灵雎）：已获得过阵亡角色技能 */
    fenxinGained?: boolean

    /** 驳龙（族王凌）：本阶段已发动 */
    bolongPhaseKey?: string

    /** 本回合【杀】无距离限制（天义/诈降/长标） */
    slashNoRangeTurn?: boolean
    /** 天义/诈降：红色【杀】不可被【闪】响应 */
    slashUnavoidableTurn?: boolean
    /** 诈降：本阶段红色【杀】无距离限制（黑色【杀】不受影响） */
    slashRedRangeTurn?: boolean

    /** 立牧（刘焉）：本阶段已以此法使用过【乐不思蜀】 */
    limuUsedPhase?: boolean
    /** 图射（刘焉，射读 yì）：本回合已发动过 */
    tuyiTurn?: number

    /** 峻攻（高览）：本阶段此前的发动次数（X = 次数 + 1） */
    jungongCount?: number
    /** 峻攻（高览）：本次视为使用的【杀】牌 id，造成伤害后令技能失效 */
    jungongSlashId?: string
    /** 峻攻（高览）：技能失效的回合序号（造成伤害后失效至本回合结束） */
    jungongDisabledTurn?: number

    /** 奇谋（魏延）：本回合与其他角色计算距离的减少值 */
    qimouDistanceReduce?: number
    /** 奇谋（魏延）：本回合【杀】次数上限加成 */
    qimouSlashBonus?: number

    /** 本回合【杀】可指定的目标数加成（天义/陷阵） */
    extraSlashTargets?: number
    /** 本回合不能使用【杀】（天义败/陷阵败） */
    cannotSlashTurn?: boolean

    /** 陷阵：无视该角色防具 */
    ignoreArmorTargetIndex?: number
    /** 陷阵：对该角色使用牌无距离与次数限制 */
    unlimitedTargetIndex?: number
    /** 陷阵：使用牌可额外指定该角色为目标 */
    extraTargetIndex?: number
    /** 陷阵拼点没赢：本回合不能对其使用【杀】 */
    xianzhenLoseIndex?: number
    /** 陷阵拼点没赢：本回合使用的下一张牌被取消（值为此标记生效的回合序号） */
    xianzhenCancelTurn?: number
    /** 陷阵拼点赢的三条标记（无视防具 / 无距离与次数限制 / 额外目标）生效的回合序号 */
    xianzhenTurn?: number

    /** 缮甲（曹纯）：本阶段使用【杀】次数上限+1 */
    shanjiaFreeSlashPhase?: boolean
    /** 缮甲（曹纯）：本阶段使用牌无距离限制 */
    shanjiaNoRangePhase?: boolean
    /** 缮甲（曹纯）：已失去的装备牌数（使用装备牌除外） */
    shanjiaLostEquip?: number

    /** 将驰（界曹彰）：本回合【杀】的次数上限增减 */
    slashLimitDelta?: number
    /** 将驰（界曹彰）：本回合【杀】不计入手牌上限 */
    slashNotInHandLimit?: boolean

    /** 行图（裴秀）：上一张使用牌的点数 */
    xingtuLastPoint?: number
    /** 行图（裴秀）：本张牌不计入次数限制 */
    xingtuFreeCardId?: string

    /** 默识（SP蔡文姬）：本回合出牌阶段使用的第一/第二张基本牌或普通锦囊 */
    moshiCards?: { name: string; category: string }[]
    /** 默识（SP蔡文姬）：本阶段已用其转化的手牌数（0~2） */
    moshiUseIndex?: number
    /** 陈情（SP蔡文姬）：本轮已发动的大回合号 */
    chenqingRound?: number

    /** 螽集（张曼成）：本回合发动次数与所属回合序号 */
    zhongjiUses?: number
    /** 掠城（张曼成）：被标记的【杀】id */
    luechengSlashIds?: string[]
    /** 掠城（张曼成）：目标角色下标 */
    luechengTarget?: number
    /** 掠城（张曼成）：标记所属的回合序号 */
    luechengTurn?: number

    /** 手牌上限的永久修正（负数为减，如流矢/魄袭；回合开始不清零） */
    handLimitPenalty?: number
    /** 流矢（曹性）：本次视为使用的【杀】的虚拟牌 id */
    liushiAttackId?: string
    /** 流矢（曹性）：因流矢累计减少的手牌上限（斩腕恢复用） */
    liushiPenalty?: number
    /** 流矢②（曹性）：本回合的手牌上限减量（回合结束时清零） */
    liushiTurnPenalty?: number

    /** 燃己（谋姜维）：本回合使用过牌的阶段键 */
    usedCardPhases?: string[]
    /** 燃己（谋姜维）：不能回复体力，直到杀死角色 */
    noRecoverUntilKill?: boolean
    /** 逐日（谋姜维）：阶段开始时的手牌数、手牌牌名快照、阶段键与本回合所属回合序号 */
    zhuriPhaseHand?: number
    /** 燃己（谋姜维）：不能回复体力直到杀死角色 */
    ranjiNoHeal?: boolean

    /** 执义（张翼）：已询问过的回合序号，避免同一结束阶段重复询问 */
    yiyiTurn?: number
    /** 执义（张翼）：本回合使用或打出过的基本牌原始牌名（火杀/雷杀单独记录） */
    basicUsedActualThisTurn?: string[]

    /** 本回合获得的手牌数（董承·承诏） */
    gainedCardsThisTurn?: number

    /** 威抚（牵招）：本回合获得加成的牌类别与所属回合序号 */
    weifuCategory?: string
    /** 款塞（牵招）：本回合已发动 */
    kuansaiTurn?: number

    /** 龙怒（神刘备）：转换技当前形态，true（或缺省）= 阳 */
    longnuYang?: boolean
    /** 龙怒（神刘备）：本阶段红色手牌可当火【杀】使用且火【杀】无距离限制 */
    longnuFirePhase?: boolean
    /** 龙怒（神刘备）：本阶段锦囊牌可当雷【杀】使用且雷【杀】不计入次数限制 */
    longnuThunderPhase?: boolean
    /** 结营（神刘备）：已横置且获得手牌上限+2 的标记（重置武将牌时清除） */
    jieyingBonus?: boolean

    /** 奋剑（族陈泰）：本阶段已使用的比较项（lt / eq / gt） */
    fenjianUsed?: string[]
    /** 奋剑：上述记录所属的阶段键（回合序号:阶段） */
    fenjianPhaseKey?: string
    /** 奋剑：上一次选择的目标下标 */
    fenjianLastTarget?: number
    /** 奋剑：视为使用的【杀】牌 id */
    fenjianCardId?: string
    /** 奋剑：本回合攻击范围减值 */
    fenjianRangePenalty?: number
    /** 动虚（族陈泰）：转换技当前形态，true（或缺省）= 阳 */
    dongxuYang?: boolean
    /** 动虚：本阶段已发动（阶段键） */
    dongxuPhaseKey?: string
    /** 动虚：被抵消的【杀】依然造成伤害所属回合 */
    dongxuPierceTurn?: number

    /** 探锋（族陆景）：视为使用的【杀】牌 id */
    tanfengCardId?: string
    /** 探锋：未造成伤害时，可选反杀的技能拥有者下标 */
    lujing_zu_tanfeng_missOwner?: number
    /** 探锋：本阶段已发动 */
    tanfengPhaseKey?: string
    /** 绝围（族陆景）：本回合已发动 */
    jueweiTurn?: number
    /** 绝围：结算结束后重复使用的牌 id */
    lujing_zu_juewei_repeatCardId?: string
    /** 绝围：可重复使用此牌的原目标下标 */
    jueweiRepeatTargets?: number[]
    /** 绝围：被令无效的牌 id */
    jueweiVoidCardId?: string

    /** 抚宁（赵俨-竞）：本回合发动次数与所属回合序号 */
    funingCount?: number
    /** 秉纪（赵俨-竞）：本阶段已发动过的花色与阶段键 */
    bingjiSuits?: CardSuit[]

    /** 离叛（承许攸）：本回合已发动过的回合序号 */
    lipanUsedTurn?: number
    /** 离叛：额外出牌阶段尚未完成（阶段结束时要结算反噬） */
    lipanExtraPhase?: boolean
    /** 离叛：反噬询问已排入队列 */
    lipanBackfireQueued?: boolean
    /** 轻袭（承许攸）：每名角色每阶段限一次，记录阶段键与已选目标 */
    qingxiPhaseKey?: string
    qingxiTargets?: number[]
    /** 烬灭（承许攸）：本阶段已发动过的阶段键 */
    jinmiePhaseKey?: string

    /** 烈弓（界黄忠）：旧单目标字段（保留兼容读取，新逻辑用列表） */
    liegongBonusTarget?: number
    /** 烈弓（界黄忠）：本回合【杀】对其伤害+1的目标下标列表（多目标【杀】逐目标记录） */
    liegongBonusTargets?: number[]

    /** 利驭（界吕布）：本次【杀】的伤害来源与目标 */
    liyuTurn?: number

    // ── 乱斗扩充：新增武将状态位（均可选） ──
    /** 追命（转马超）：声明颜色命中、获得加成的【杀】牌 id（伤害结算时比对） */
    zhuimingBonusCardId?: string

    /** 畜鸣（成济）：待结算的实体牌伤害债务 */
    chumingDebts?: { turn: number; sourceIndex: number; cardId: string }[]

    // ── 新增武将状态位：陆凯 / 郤正（均可选） ──
    /** 玄注（陆凯）：转换技当前形态，true（或缺省）= 阳，false = 阴 */
    xuanzhuYang?: boolean
    /** 玄注（陆凯）：已发动的回合序号（每回合限一次） */
    xuanzhuTurn?: number
    /** 謇谔（陆凯）①：本回合不能再抵消牌 */
    jianEBlockNegateThisTurn?: boolean
    /** 謇谔（陆凯）①：不受限制的那张牌（正在结算、尚未生效的牌） */
    jianEBlockExemptCardId?: string
    /** 謇谔（陆凯）②：本回合不能再成为牌的目标 */
    jianEImmuneThisTurn?: boolean

    // ── 文鸯状态位（均可选） ──
    /** 却敌：本回合的发动次数、上限加成与所属回合序号 */
    quediCount?: number
    /** 却敌：已选择“伤害+1”、等待结算的那张牌 */
    quediBonusCardId?: string
    /** 椎锋：本次视为使用的【决斗】牌 id，若因此受伤则防止并视为未发动过 */
    zhuifengDuelCardId?: string
    /** 椎锋：旧版“本阶段失效”字段，保留兼容读取 */
    zhuifengDisabledTurn?: number

    /** 戮连（孙綝）：已触发过的回合序号 */
    lulianTurn?: number
    /** 逆固（孙綝）：本回合后续伤害+1的次数 */
    niguBonus?: number

    /** 自固（势孙綝）：本回合已发动 */
    ziguTurn?: number
    /** 作威（势孙綝）：本回合已发动摸牌项的回合序号 */
    zuoweiDrawTurn?: number

    /** 虎啸/长标等：本阶段结束时要摸的牌数 */
    phaseEndDraw?: number

    /** 雄乱（张绣）：本回合使用牌无距离与次数限制的目标下标 */
    xiongluanTarget?: number
    /** 雄乱（张绣）：上述限制生效的回合序号 */
    xiongluanTurn?: number
    /** 雄乱（张绣）：本回合不能使用或打出手牌的回合序号 */
    handForbiddenTurn?: number
    /** 判定区已废除（雄乱 / 烈誓） */
    abolishedJudgeZone?: boolean
    /** 废除判定区的技能名（用于提示文案，如「雄乱」「烈誓」） */
    abolishedJudgeZoneSource?: string

    /** 绝策（界李儒）：最近一次失去牌的回合序号 */
    lostCardTurn?: number

    /** 固政（界张昭张纮）：本阶段已发动过的阶段键（每阶段限一次） */
    guzhengPhaseKey?: string

    /** 泽烈（族陆郁生）：本回合下一次弃牌后额外弃一张 */
    zeliePenaltyTurn?: number

    /** 势斩（华雄）：本出牌阶段已用次数与所属阶段键（额外出牌阶段重新给两次） */
    shizhanPhaseKey?: string
    shizhanCount?: number

    /** 剑合（张华）：本阶段已指定的角色下标 */
    jianheTargetsPhase?: number[]
    /** 剑合（张华）：上面那份名单属于哪个出牌阶段（阶段变了就重置） */
    jianhePhaseKey?: string
    /** 穿屋（张华）：本回合失去的技能与回合序号 */
    chuanwuLost?: string[]

    /** 谬焰（王瓘）：本次【火攻】等待结算伤害的牌 id（伤害落地后才判阳/阴） */
    miaoyanAwaitCardId?: string

    /** 鸩毒（何太后）：本次【酒】来自鸩毒 */
    zhenduWine?: boolean

    /** 点盏（族荀采）：本轮已触发过的花色与所属轮次 */
    dianzhanSuits?: CardSuit[]

    /** 长标：本阶段造成的伤害数（结束时摸等量牌） */
    changbiaoDamaged?: number

    /** 蛮王（SP孟获）：本阶段已执行的项数 */
    menghuo_sp_manwang_step?: number
    /** 叛侵（SP孟获）：是否拥有【叛侵】 */
    panqinOwned?: boolean
    /** 叛侵（SP孟获）：本阶段弃置的牌 id */
    panqinDiscardIds?: string[]
    /** 叛侵（SP孟获）：上述记录所属的阶段标识 */
    panqinPhaseKey?: string
    /** 叛侵（SP孟获）：已询问过【叛侵】的阶段 */
    panqinAskedPhase?: string

    // ── 新增武将状态位：田畴 / 高览 / 崔琰 / 张翼（均可选） ──
    /** 善刀（田畴）：本阶段是否已发动 */
    shandaoUsedPhase?: boolean

    // ── 乱斗版新武将状态位（均可选） ──
    /** 战绝（刘谌）：本阶段以此法摸牌数，达到 2 后本阶段失效 */
    zhanjueDrawnThisPhase?: number

    /** 双雄：本回合可将与此颜色不同的牌当【决斗】使用 */
    shuangxiongColor?: 'red' | 'black'
    /** 本回合对你造成伤害的牌 id（双雄②） */
    damagedCardIds?: string[]

    /** 巧计（界貂蝉）：游戏开始时选择获得的技能 ID */
    qiaojiSkill?: string
    /** 妙略（董昭）：游戏开始获得两张【瞒天过海】是否已结算（替补登场补跑开局钩子时防重复发放） */
    miaolueStarted?: boolean
    /** 巧变（界张郃）：游戏开始时额外摸两张是否已结算 */
    qiaobianStartDrawn?: boolean

    // ── 界庞统 / 界吕布 / 刘焉 / 谯周 ──
    /** 铁索连环可指定任意名目标（仅爬塔「锁江连舟」战法写入，与武将技能无关） */
    ironChainAnyTargets?: boolean
    /** 连环（界庞统）：本回合已发动过“增加目标”的回合序号 */
    lianhuanTurn?: number

    /** 佐练（蔡瑁）：本阶段已发动次数 */
    zuolianUsesPhase?: number

    /** 本回合手牌上限的增减（极奢） */
    handLimitDelta?: number
    /** 诏图（曹芳）：目标下次回合开始时手牌上限-2（仅该额外回合） */
    zhaotuPenaltyPending?: boolean
    /**
     * 永久手牌上限加值：不随回合开始清零。
     * 只给文本里没写期限的「你的手牌上限+1」（精策②）这类技能用。
     */
    permanentHandLimit?: number
    /** 极奢（岑昏）：本阶段已发动次数 */
    jisheCount?: number

    /** 惴恐（界伏皇后）：使用牌只能指定自己为目标的回合序号 */
    useOnlySelfTurn?: number
    /** 与该闸门配套的技能名（自守 / 惴恐 / 龙临），只用于提示文案 */
    useOnlySelfSkillName?: string

    /** 自守（刘表）：本回合已发动过自守的回合序号（记为发动次数，未获得牌时不写） */
    zishouTurn?: number
    /** 宗室（刘表）：本回合防止自己造成伤害、判定/弃牌阶段改为重铸的回合序号 */
    zongshiTurn?: number
    /** 宗室（刘表）：本回合已询问过宗室的回合序号（避免重复问） */
    zongshiAskedTurn?: number

    /** 魅步（孙鲁育）：本阶段计算与此座位距离视为1 */
    meibuSeat?: number
    /** 魅步（孙鲁育）：本阶段被授予【止息】 */
    meibuZhixi?: boolean
    /** 穆穆（孙鲁育）：本阶段不能使用【杀】 */
    mumuNoSlashPhase?: boolean

    /** 星卜（谯周）：下个回合按红牌数执行的效果 */
    qiaozhou_xingbu_mode?: 'three' | 'two' | 'low'
    /** 星卜（谯周）：摸牌阶段额外摸牌 */
    drawPhaseBonus?: number
    /** 星卜（谯周）：跳过弃牌阶段 */
    skipDiscardPhase?: boolean
    /** 星卜（谯周）：准备阶段须弃置一张手牌 */
    prepDiscardPending?: number

    // ── 乱斗扩充 第三批：新增武将状态位（均可选） ──
    /** 忍戒（神司马懿）：“忍”标记数量（极略每发动 1 次消耗 1 枚） */
    renjieMarks?: number
    /** 连破（神司马懿）：杀死过角色的回合序号（回合结束时据此获得额外回合） */
    lianpoKillTurn?: number

    /** 勇略（韩浩史涣）：等待确认“未造成伤害”的目标下标 */
    yonglueWatchIndex?: number
    /** 勇略（韩浩史涣）：视为使用的【杀】所属回合序号 */
    yonglueTurn?: number

    /** 强峙（郑浑）：本回合已发动 */
    qiangzhiTurn?: number
    /** 辟田（郑浑）：累计的手牌上限加值 */
    pitianBonus?: number

    /** 袭爵（张虎乐綝）/ 潜龙（SP曹髦）：持有“爵”/“决”标记数 */
    jueMarks?: number
    /** 决讨（SP曹髦）：本出牌阶段已发动标记（阶段键，出牌阶段限一次） */
    caomaoSpJuetaoPhase?: string
    /** @deprecated 旧版潜龙③字段，仅为历史快照编译保留 */
    qianlongJuePhase?: string
    /** 骁果（界乐进）：已询问过的回合标识（当前回合角色 + 轮次；runTurnStart 重入时不变） */
    xiaoguoAskedKey?: string
    /** 备战（审配）：施加者下标；持有者回合开始时按手牌数决定是否受「只能指定自己」限制 */
    beizhanBy?: number
    /** 定叛（步骘）：本阶段已发动次数所在的阶段键 */
    dingpanPhase?: string
    /** 定叛（步骘）：本阶段已发动次数 */
    dingpanCount?: number
    /** 斩钉（族吴班）：以此法转化出的【杀】牌 id，命中后据此计数并整理手牌 */
    zhandingCardIds?: string[]
    /** 润微（陆郁生）：本阶段手牌上限修正（弃牌阶段结束时清零） */
    runweiDelta?: number

    /** 援资（卫兹）：本轮交牌对象的角色下标 / 所在回合序号 / 所属轮次 */
    weiziYuanziTarget?: number
    weiziYuanziTurn?: number
    weiziYuanziRound?: number
    /** 援资（卫兹）：本轮“其造成伤害后摸两张”是否已结算 */
    weiziYuanziDone?: boolean

    /** 诱进（闪陆逊）：本回合的拼点点数下限适用回合序号与点数（不满足则不能使用 / 打出） */
    yujinMinTurn?: number
    yujinMinValue?: number
    /** 本回合最后一次把手牌打空的回合序号（逐北：使用牌无次数限制） */
    handEmptiedTurn?: number

    /** 相谶（张裕）：本阶段已发动过的阶段键 / 上一次发动选中的角色下标 */
    zhangyuPhaseKey?: string
    zhangyuLastTarget?: number
    /** 相谶（张裕）：以此法获得、回合结束时失去的技能 */
    zhangyuGainedSkills?: string[]
    /** 命定（张裕）：累计以此法获得过的技能数（决定命定摸牌数）与免疫伤害标记 */
    zhangyuGainedCount?: number
    zhangyuImmune?: boolean
    zhangyuImmuneArmedTurn?: number
    /** 命定（张裕）：已发动过（回合结束时按此失去体力） */
    mingdingUsed?: boolean

    /** 竭战（界赵云）：本次询问对应的出牌阶段归属的回合序号（同一回合只问一次） */
    jiezhanTurn?: number
    /** 龙烬（界赵云）：觉醒后剩余回合数（>0 时计算与其他角色的距离视为 1） */
    longjinTurnsLeft?: number

    /** 岸然（族王沈）：已发动次数与本次询问所在的阶段键 */
    anranCount?: number
    anranPhaseKey?: string
    /** 卸尾（管亥）：置于武将牌上的“饵” */
    erCards?: Card[]
    /** 诱阙（管亥）：本次拼点后“没赢者”视为使用的那张【杀】的牌 id（造成伤害后管亥摸两张） */
    youqueSlashIds?: string[]
    /** 武圣②（SP关羽）：本阶段指定角色与其剩余“无距离 / 不计次数且结算后摸一张”的【杀】次数 */
    guanyuSpTarget?: number
    guanyuSpLeft?: number
    guanyuSpTurn?: number
    /** 义绝（SP关羽）：本回合以此法交给其牌的角色下标，以及已被防止过【杀】伤害的目标 */
    yijueGivers?: number[]
    yijueGiversTurn?: number
    yijuePrevented?: number[]

    /** 竭逐（朱绩）：本回合是否已发动（每回合限一次） */
    jiezhuTurn?: number
    /** 还施（朱绩）：本回合已计入「第一张【杀】」的回合序号 */
    huanshiSlashTurn?: number
    /** 还施（朱绩）：使命是否已成功（成功即失去【还施】） */
    huanshiDone?: boolean
    /** 兼虑（朱绩）：已触发次数（X = 次数 + 1） */
    jianlvCount?: number
    /** 天妒（谋郭嘉）：当前是否为阳面（转换技），以及本局以此法弃置过的花色 */
    tianduYang?: boolean
    tianduDiscardedSuits?: string[]
    /** 天妒：本回合已经问过（beginActionPhase 重入时不再问） */
    tianduTurn?: number
    /** 遗计②（谋郭嘉）：本轮已触发过濒死摸牌 */
    yijiDyingRound?: number



    /** 三恇（族荀谌）：本轮已触发过的牌的类别与所属轮次 */
    sankuangCategories?: CardCategory[]
    /** 卑势（族荀谌）：首次三恇点名的目标（永久保留）与观测到的手牌数 */
    beishiDesignated?: boolean

    /** 慨公（骥李典）：本回合已发动 */
    kaigongTurn?: number

    /** 镇骨（郝昭）：回合结束时需结算的目标下标 */
    zhenguTargets?: number[]
    /** 镇骨：施加者下标（被镇骨者的下个回合结束时结算） */
    zhenguBy?: number

    // ── 乱斗扩充 第二批：新增武将状态位（均可选） ──
    /** 渐专（谋曹爽）：本阶段发动次数（即选项里的 X） */
    jianzhuanCount?: number
    /** 渐专（谋曹爽）：上一次发动所属的阶段键（回合序号:阶段，变化时重置次数与已选项） */
    jianzhuanPhaseKey?: string
    /** 渐专（谋曹爽）：本阶段已选择过的选项（1.令他人弃牌 2.摸牌 3.重铸 4.弃牌） */
    jianzhuanUsedOptions?: number[]
    /** 渐专（谋曹爽）：已被删除的选项（删除后不可再选） */
    jianzhuanRemovedOptions?: number[]

    /** 整兵（闪张辽）：本阶段已发动整兵的阶段键 */
    zhengbinPhaseKey?: string
    /** 整兵：本阶段已发动次数（限三次） */
    zhengbinCount?: number
    /** 整兵：已触发过的选项（sha/dodge/peach_jiu） */
    zhengbinOptions?: string[]
    /** 整兵：因重铸【杀】累计获得的手牌上限 */
    zhengbinHandLimit?: number
    /** 整兵：本回合结束时要执行的额外出牌阶段 */
    zhengbinExtraPhase?: boolean
    /** 突围（闪张辽）：本回合获得过其牌的角色下标 */
    tuweiTargets?: number[]
    /** 突围：本回合已发动过的回合序号 */
    tuweiTurn?: number

    /** 隐锋（星马岱）：本回合无法回复体力的回合序号 */
    noRecoverTurn?: number
    /** 隐锋（星马岱）：已询问过的这次伤害（回合|来源|目标|伤害牌），防止濒死救回后重复触发 */
    yinfengKey?: string

    /** 密图（SP伏皇后）：本次密图中未用展示牌拼点的人数，结算时据此减体力上限 */
    mituSkips?: number

    /** 密图（SP伏皇后）：本次密图选中的角色下标与询问进度 */
    mituParticipants?: number[]
    mituCursor?: number
    /** 密图（SP伏皇后）：本次密图指定的拼点对象下标 */
    fuhuanghou_sp_mitu_opponentIndex?: number

    /** 众信（志张角）：剩余可选选项 / 本回合已选选项 / 已记录的牌名 */
    zhongxinAvailable?: number[]
    zhongxinChosenTurn?: number[]
    zhongxinNames?: string[]
    /** 众信③（志张角）：本回合受到的伤害+1 的回合序号 */
    zhongxinDamageTurn?: number
    /** 天启（志张角）：置于武将牌上、直到其下一次受到伤害的牌 */
    tianqiCards?: Card[]

    /** 突袭（谋张辽）：本回合已发动次数与所属回合序号 */
    tuxiMouUses?: number
    tuxiMouTurn?: number
    /** 突袭（谋张辽）：因本技能获得、不应再次触发本技能的牌 id */
    tuxiMouIgnoreIds?: string[]
    /** 登锋（谋张辽）：准备阶段选定的目标下标 */
    zhangliao_mou_dengfeng_targetIndex?: number

    /** 雄进（星董卓）：本轮已发动①（自己摸牌）的轮号 */
    xiongjinSelfRound?: number
    /** 雄进：本轮已发动②（令他人摸牌）的轮号 */
    xiongjinOtherRound?: number
    /** 雄进：本次弃牌阶段须弃置的牌类别（basic=基本牌 / nonbasic=非基本牌） */
    xiongjinDiscardKind?: 'basic' | 'nonbasic'
    /** 雄进：上述弃牌要求对应的回合序号 */
    xiongjinDiscardTurn?: number
    /** 镇边（星董卓）：已记录的花色 */
    zhenbianSuits?: CardSuit[]
    /** 暴袭（星董卓）：本轮已发动①（决斗）的轮号 */
    baoxiDuelRound?: number
    /** 暴袭：本轮已发动②（杀）的轮号 */
    baoxiSlashRound?: number

    /** 劫营（神甘宁）：是否持有“营”标记 */
    yingMark?: boolean

    /** 伪溃（SP曹仁）：本回合视为距离1的目标座位 */
    weikuiTargetSeat?: number
    /** 励战（曹仁）：结束阶段发动过的回合序号 */
    lizhanTurn?: number

    /** 成略（许攸）：本回合无距离与次数限制的花色 */
    chenglueSuits?: CardSuit[]
    /** 成略（许攸）：转换技当前形态，true = 阳 */
    chenglueYang?: boolean
    /** 恃才（许攸）：本回合已使用过的牌的类别 */
    usedCardCategories?: string[]

    /** 罪论（诸葛瞻）：本回合是否弃置过牌 */
    discardedCardThisTurn?: boolean

    /** 巧说（界简雍）：拼点赢后，本回合下一张基本牌可增加一个目标 */
    qiaoshuoWin?: boolean
    /** 巧说（界简雍）：本回合不能使用锦囊牌的回合序号 */
    cannotUseTrickTurn?: number
    /** 刚谏（田丰）：本回合不能使用锦囊牌的回合序号（因刚谏的【杀】未造成伤害） */
    gangjianNoTrickTurn?: number
    /** 刚谏（田丰）：本次刚谏询问所属的准备阶段（防重入） */
    gangjianAskedKey?: string
    /** 镇敌（曹真）：被限制「不能使用和打出牌」的回合序号；与被限制时的体力一同判定是否已解除 */
    zhendiBlockedTurn?: number
    /** 镇敌（曹真）：限制生效时的体力值——体力一旦改变，限制立即解除 */
    zhendiHpMark?: number
    /** 军屯（SP邓艾）：额定摸牌数（摸牌阶段摸牌数；未调整过按默认 2 计） */
    juntunDrawCount?: number
    /** 军屯：本回合已失去的牌数（手牌 + 装备区，判定区不计） */
    juntunLostCount?: number
    /** 军屯：本回合计数对应的回合序号 */
    juntunTurn?: number
    /** 军屯：本回合已触发过的回合序号（每回合至多一次） */
    juntunTriggeredTurn?: number
    /** 军屯：本回合不能使用牌的回合序号 */
    juntunBlockedTurn?: number
    /** 明伐（曹真）：技能失效期间的目标下标 / 该目标被明伐后的体力，目标死亡或回复体力即解除 */
    mingfaLockTargetIndex?: number
    mingfaLockTargetHp?: number
    /** 问计（SP刘琦）：选了「隐身」——不计入距离和座次、不能使用牌、不能成为任何牌的目标，直到其回合开始 */
    wenjiShadow?: boolean
    /** 暴喝（SP张飞）：出牌阶段结束已询问的阶段键 */
    baoheEndKey?: string
    /** 虚势（SP张飞）：本阶段已发动的阶段键 */
    xushiUsedPhaseKey?: string
    /** 闺忌（星孙尚香）：本回合已发动的回合序号 */
    guijiUsedTurn?: number
    /** 闺忌：待在其下个出牌阶段结束时再次交换手牌的原发动者下标 */
    guijiPendingOwnerIdx?: number
    /** 闺忌：其出牌阶段结束已询问的阶段键 */
    guijiBackAskedKey?: string
    /** 伏匿（张任）：每轮开始已发放影的轮次 */
    funiRound?: number
    /** 穿心（张任）：结束阶段已询问的阶段键 */
    chuanxinEndKey?: string
    /** 诏图（曹芳）：本轮已发动的轮次 */
    zhaotuUsedRound?: number
    /** 蓄逆（SP司马懿）：本次回复跳过改为蓄谋 */
    xuyingHealBypass?: boolean
    /** 谦吞（司马昭）：本阶段已发动的阶段键 */
    qiantunUsedPhaseKey?: string
    /** 挟征（司马昭）：是否发动过 */
    xiezhengUsed?: boolean
    xiezhengEndKey?: string
    /** 昭凶（司马昭）：限定技是否已发动 */
    zhaoxiongUsed?: boolean
    /** 威肆（司马昭）：本阶段已发动的阶段键 */
    weisiUsedPhaseKey?: string
    /** 荡异（司马昭）：剩余可加伤次数 */
    dangyiLeft?: number
    /** 谦吞（司马昭）：已选中的拼点牌 id */
    qiantunOwnerCardId?: string
    /** 威肆（司马昭）：移出游戏直到回合结束的手牌 */
    weisiExiled?: Card[]
    /** 集军（张梁）：置于武将牌上的判定牌，称为“方” */
    zhangliangFang?: Card[]
    /** 方统（张梁）：结束阶段已询问的阶段键 */
    zhangliangFangtongEndKey?: string
    /** 调虎离山：不计入距离和座次、不能使用牌、不能成为任何牌的目标，直到当前回合结束（下回合开始时清除） */
    diaohuShadow?: boolean
    /** 诈降（界黄盖）②：本回合使用的牌数（记录所属回合） */
    huanggaiZhaxiangTurn?: number
    /** 诈降（界黄盖）②：本回合已使用的牌数（用于判定前 X 张牌） */
    huanggaiZhaxiangUsed?: number
    /** 壮誓（势魏延）①：本阶段还剩几张牌可以「无距离限制且不可被响应」 */
    zhuangshiNoRange?: number
    /** 壮誓②：本阶段还剩几张牌可以「不计入次数」 */
    zhuangshiNoLimit?: number
    /** 壮誓：本阶段已经问过一次（记回合序号，避免重复询问） */
    zhuangshiPhaseKey?: number
    /** 饮战（势魏延）：这张【杀】是他用【杀】造成的伤害，用于加伤与弃牌判定 */
    yinzhanCardId?: string
    /** 识变（吴懿）：本轮选定的角色下标 */
    shibianAllyIndex?: number
    /** 识变：选定时的轮次（跨轮失效） */
    shibianRound?: number
    /** 庇部①：本回合已经改过一次目标（记回合序号） */
    pibuRedirectKey?: number
    /** 庇部②：本回合已经摸过一次牌（记回合序号） */
    pibuCopyKey?: number
    /** 本次使用的群体锦囊要取消的目标下标 */
    aoeExclude?: number[]

    /** 泥首（屈晃）：已使用交换选项的阶段键（回合序号:阶段） */
    nishouSwapPhase?: string
    /** 泥首（屈晃）：待本阶段结束时交换手牌的阶段键 */
    nishouPendingSwap?: string
    /** 切谏（屈晃）：本轮不能对其发动的角色下标与大回合号 */
    qiejianForbidden?: number[]
    qiejianRound?: number

    /** 求心（族王沦）：目标下标与目标声明的牌类别 */
    qiuxinTargetIndex?: number

    /** 明访（谋蒋干）：被展示且在目标手牌中的牌 id（该角色受到的伤害+1） */
    mingfangCardId?: string
    /** 明访：被展示且仍在手牌中的牌（多张可叠加伤害加值） */
    mingfangCardIds?: string[]
    /** 明访：展示者座位下标 */
    mingfangBy?: number
    /** 明访：本回合结束阶段可再次拼点 */
    mingfangExtraPindian?: boolean
    /** 急辩（谋蒋干）：本次拼点自己的牌点数减少值 */
    jibianReduction?: number

    /** 盗书（蒋干）：本阶段已发动盗书的阶段键（同花色时清除） */
    jianggan_daoshu_phaseKey?: string

    /** 侵凌（界刘封）：本回合发动所在回合序号 */
    qinlingTurn?: number
    /** 侵凌（界刘封）：视为使用的【杀】牌 id 与弃置的牌 id */
    qinlingCardId?: string
    qinlingDiscardId?: string

    // ── 竞版调整：界伏完 / 界刘封 / 界貂蝉 / 张郃-竞（均可选） ──
    /** 巧变（张郃-竞）：本回合被跳过的阶段 */
    skippedPhasesThisTurn?: string[]

    /** 已废弃（谏征现无每回合限一次）：保留字段仅兼容 .batch 历史快照的类型检查 */
    jianzhengTurn?: number
    /** 慷忾（曹昂）：本次【杀】的用牌者与目标 */
    kangkaiSlashTurn?: number

    // ── 乱斗版第二批武将状态位（均可选） ──
    /** 怀橘（陆绩）：持有“橘”标记数 */
    orangeMarks?: number

    /** 穷途（闪张郃）：本回合已发动过的回合序号 */
    qiongtuTurn?: number
    /** 穷途：等待无懈窗口结算，之后取回响应牌或变更势力 */
    qiongtuPending?: boolean
    /** 穷途：本次视为使用的【无懈可击】所响应的牌 id */
    qiongtuNegateCardId?: string
    /** 先著（闪张郃）：本阶段已发动先著的阶段键 */
    xianzhuPhaseKey?: string
    /** 先著：本阶段已弃置过的牌的类别（basic/trick/equip） */
    xianzhuCategories?: string[]
    /** 先著：本次视为使用【杀】所弃置的牌 id（造成伤害后可使用） */
    xianzhuDiscardCardId?: string
    /** 先著：本次视为使用的【杀】牌 id（伤害结算时据此挂钩） */
    xianzhuSlashId?: string

    /** 舍宴（董允）：本回合被舍宴取消的锦囊 */
    sheyanTrick?: { name: string; turn: number }

    /** 设伏（程昱 / SP程昱等）：扣置于武将牌上的“伏兵”；程昱版只记录牌名、没有实体牌 */
    fubing?: { card: Card; name: string }[]

    /** 贲育（SP程昱）：所有技能无效直至本回合结束 */
    allSkillsDisabled?: boolean

    /** 熊扰（牛辅）：本回合所有非锁定、非限定技能无效（回合结束时清理） */
    xiongRaoBan?: boolean

    /** 长袖（SP孙鲁班）：被固定为常数的技能 X 值，键为 skillId:key */
    fixedSkillX?: Record<string, number>
    /** 党伐（SP孙鲁班）：本回合已发动/已询问的回合号 */
    dangfaTurn?: number
    /** 党伐：本回合因本技能弃牌后的延迟摸牌记录（回合结束时结算） */
    dangfaMarkTurn?: number
    dangfaMarkCount?: number
    /** 党伐：阶段结束询问挂起时记录续接的阶段标签与跳过标记 */
    dangfaResumeKey?: string
    dangfaResumeSkipAction?: boolean
    dangfaResumeSkipDraw?: boolean
    /** 党伐：询问过程中已选的候选下标与剩余 X */
    dangfaSelected?: number[]
    dangfaRemaining?: number

    /** 狭援（谋于禁）：本轮已发动的大回合号 */
    xiayuanRound?: number

    /** 称象（界曹冲）：下一次发动此技能时亮出的牌数加成 */
    chengxiangBonus?: number

    /** 十计（周不疑）：本轮已声明过的牌名 */
    shijiNames?: string[]
    /** 十计：上述记录对应的轮号 */
    shijiRound?: number
    /** 十计：本回合已询问过（每名角色回合仅一次） */
    shijiTurn?: number
    /** 四论（周不疑）：准备阶段是否已询问（防重入） */
    silunPrepTurn?: number
    /** 四论：本次发动剩余待放置的牌数 */
    zhoubuyi_silun_remaining?: number

    /** 龙魂（神赵云）：两张红色牌转化的伤害/回复 +1（结算一次） */
    longhunBonus?: boolean
    /** 龙魂：两张红色牌转化出的那张【杀】的牌 id（加伤只属于这张杀，不泄漏给下一张杀、且对其所有目标生效） */
    longhunSlashCardId?: string

    // ── 谋典韦 ──
    /** 狂战：本阶段已发动的阶段键 */
    dianweiMouKuangzhanPhaseKey?: string
    /** 狂战：本回合剩余拼点次数 */
    dianweiMouKuangzhanRemaining?: number
    /** 狂战：本回合拼点未赢的其他角色（座位号，累计） */
    dianweiMouKuangzhanLosers?: number[]
    /** 狂战：上述记录的回合序号 */
    dianweiMouKuangzhanTurn?: number
    /** 亢勇：回合开始回复的体力数 */
    dianweiMouKangyongLoss?: number
    /** 亢勇：上述记录的回合序号 */
    dianweiMouKangyongTurn?: number

    // ── 谋陆逊 ──
    /** 隽谋：当前是否为阳（undefined 时按阳处理） */
    luxunMouJunmouYang?: boolean
    /** 隽谋：失效到的阶段键（本阶段内不再触发） */
    luxunMouJunmouDisabledPhaseKey?: string
    /** 隽谋：选牌后等待结算的火【杀】手牌 id */
    luxunMouJunmouPendingCardId?: string
    /** 隽谋：阴效果下不计入手牌上限的手牌 id（只含发动当时已有的手牌） */
    luxunMouJunmouNoLimitCardIds?: string[]
    /** 绽炎：本局对你造成过伤害的其他角色座位号 */
    luxunMouZhanyanDamagedBy?: number[]
    /** 绽炎：结算进行中（期间每失去一张牌摸一张） */
    luxunMouZhanyanResolving?: boolean
    /** 绽炎：当前所选角色座位号 */
    luxunMouZhanyanSelected?: number[]
    /** 绽炎：本轮展示信息 */
    luxunMouZhanyanReveal?: Array<{ index: number; cardId: string; suit: string }>
    /** 绽炎：本轮已受到伤害的所选角色座位号 */
    luxunMouZhanyanRoundDamaged?: number[]
    /** 绝境（神赵云）：濒死状态标记 */
    juejingDying?: boolean

    /** 龙临：因龙临视为使用的【决斗】牌 id，受伤者本阶段只能指定自己为目标 */
    longlinDuelCardId?: string
    // ── 乱斗版第七批状态位（均可选） ──
    /** 镇胆（闪赵云）：本轮已使用过的基本牌牌名 */
    basicUsedThisRound?: string[]
    /** 镇胆（闪赵云）：basicUsedThisRound 所属大回合号 */
    basicUsedRound?: number
    /** 镇胆（闪赵云）：本轮已因受伤/轮末失效的大回合号 */
    zhendanDisabledRound?: number
    /** 龙临（闪赵云）：本阶段已发动的回合序号（用于“出牌阶段内第一次使用杀”） */
    longlinUsedSerial?: number
    /** 龙临（闪赵云）：本阶段使用的下一张牌只能指定自己 */
    onlySelfTargetPhase?: boolean
    /** 镇胆（闪赵云）：待转化使用的手牌 id */
    zhendanCardId?: string

    /** 巨贾（糜竺）：游戏开始时多摸的牌是否已发放 */
    jujiaDrawn?: boolean

    /** 离魂（界貂蝉）：阶段结束时须交还手牌的目标下标与张数 */
    lihunTargetIndex?: number
    /** 持纲（神孙权）：true/undefined = 阳，false = 阴 */
    chigangYang?: boolean
    /** 圣质（神孙权）：本回合下一张牌无距离和次数限制 */
    shengzhiNext?: boolean
    /** 困奋（谋姜维）：已发动过的回合序号 */
    kunfenTurn?: number
    /** 翻面：true 表示背面朝上（下个回合跳过） */
    flipped?: boolean
    /** 护甲：受到伤害时先抵扣，完全抵扣则不视为受到伤害（谋于禁/神甘宁等） */
    armorPoints?: number
    /** 爬塔战法「藏锋敛锐」：满体力时可以用【桃】，改为获得 1 点护甲 */
    peachToArmor?: boolean
    // ── 乱斗版第五批（新增武将）状态位（均可选） ──
    /** 排异（界钟会）：本阶段已发动次数 */
    paiyiUsesPhase?: number
    /** 排异（界钟会）：本阶段发动次数上限（默认 1，执行“另一项”后改为 2） */
    paiyiLimitPhase?: number
    /** 怀异（界公孙渊）：本阶段已发动次数 */
    huaiyiUsesPhase?: number
    /** 已废弃（界公孙渊怀异改为视为未发动过）；保留字段供历史快照兼容 */
    huaiyiLimitPhase?: number
    /** 覆斗（谋曹爽）：已对你造成过伤害的角色下标 */
    fudouDamagedBy?: number[]
    /** 卫戍（羊祜）：防止自身效果递归触发 */
    weishuBusy?: boolean
    /** 破竹（杜预）：本回合此技能失效的回合序号 */
    pozhouDisabledTurn?: number
    /** 弓骑（界韩当）：本阶段使用【杀】不计入次数限制的花色 */
    gongqiSuit?: CardSuit
    /** 解烦（界韩当）：第一轮发动后待复原的回合序号 */
    jiefanRestoreTurn?: number
    /** 征荣（毌丘俭）：本阶段对其他角色使用过的牌数 */
    zhengrongUsedThisPhase?: number
    /** 征荣（毌丘俭）：计数所属阶段键 */
    zhengrongPhaseKey?: string
    /** 诛（界孙休）：受到伤害时移去并令此伤害+1 */
    yanzhuMarked?: boolean
    /** 宴诛（界孙休）：技能是否已修改 */
    yanzhuModified?: boolean

    /** 解悬（族王允）：true/undefined = 阳（顺手牵羊），false = 阴（过河拆桥） */
    jiexuanYang?: boolean
    /** 解悬（族王允）：限定技是否已发动 */
    jiexuanSpent?: boolean
    /** 铭戒（族王允）：选定角色下标 */
    mingjieTargetIndex?: number
    /** 铭戒（族王允）：1 = 额外目标，2 = 弃牌堆取回 */
    mingjieMode?: number
    /** 铭戒（族王允）：限定技是否已发动 */
    mingjieSpent?: boolean
    /** 铭戒（族王允）：本回合可额外指定的角色下标 */
    mingjieExtraIndex?: number
    /** 平讨（闪孙坚）：本回合下一张【杀】可多指定的目标数 */
    pingtaoExtraTargets?: number
    pingtaoTurn?: number
    /** 绝烈（闪孙坚）：伤害+1 对应的【杀】id */
    juelieBonusCardId?: string
    /** 绝烈（闪孙坚）：因【杀】杀死角色的回合序号 */
    juelieKillTurn?: number
    /** 分敌（闪朱儁）：展示的手牌 id */
    fendiCardIds?: string[]
    /** 分敌（闪朱儁）：展示对象下标 */
    zhujun_shan_fendi_targetIndex?: number
    /** 分敌（闪朱儁）：本次【杀】id */
    fendiSlashId?: string
    /** 拒降（闪朱儁）：本回合已发动 */
    jujiangTurn?: number
    /** 托孤（曹爽）：上次以此法获得的技能 id */
    tuoguSkillId?: string
    /** 刃掣（谋祝融）：本出牌阶段（currentPhaseKey）已发动次数 */
    renchePhaseKey?: string
    renchePhaseUses?: number
    /** @deprecated 刃掣旧字段（按回合计数），仅 .batch 快照引用，引擎已改用 renchePhaseKey */
    rencheUsesTurn?: number
    rencheUses?: number
    /** 牙镰（谋祝融）：本阶段已发动 */
    yalianPhaseKey?: string
    /** 谬焰（王瓘）：true/undefined = 阳，false = 阴 */
    miaoyanYang?: boolean
    /** 谬焰（王瓘）：失效至本轮结束 */
    miaoyanDisabledRound?: number
    /** 谬焰（王瓘）：本阶段展示过的牌 id */
    miaoyanShownIds?: string[]
    /** 失路（王瓘）：本回合视为【杀】的手牌 id */
    shiluCardId?: string
    /** 勤励（王皑）：勤励牌 id */
    qinliCardIds?: string[]
    /** 擅专（曹爽）：本回合未造成伤害的标记回合序号 */
    shanzhuanNoDamageTurn?: number
    /** 矜谨（SP秦朗）：本回合已发动次数 */
    jinjinUsesTurn?: number
    jinjinUses?: number
    /** 藏拙（界卧龙诸葛）：记录的牌名 */
    cangzhuoNames?: string[]
    /** 藏拙（界卧龙诸葛）：记录所属轮号 */
    cangzhuoRound?: number
    /** 匡弼（界孙登）：置牌角色下标 */
    kuangbiJieTargetIndex?: number
    /** 匡弼（界孙登）：置于武将牌上的牌 id */
    kuangbiJieCardIds?: string[]
    /** 匡弼（界孙登）：开启本阶段匡弼的回合序号 */
    kuangbiJieTurn?: number
    /** 摧破（朱儁）：本回合第 X 张牌的牌 id 与伤害加成（X 为牌名字数，该牌结算结束清除） */
    cuipoBonus?: { cardId: string; amount: number }
    /** 谬焰（王瓘）：本次【火攻】的目标下标 */
    miaoyanPendingIndex?: number
    /** 谬焰（王瓘）：本次【火攻】结算前的目标体力 */
    miaoyanHpBefore?: number

    /** 已删除谋大乔；以下字段仅保留供历史快照类型兼容，无运行时引用 */
    daqiaoMouGuoseUses?: number
    daqiaoMouLiuliTurn?: number
    liuliMarkSeat?: number
    liuliMarkTurn?: number
    /** 无双（谋吕布）：本回合已触发伤害+1 的回合序号 */
    wushuangBonusTurn?: number
    /** 谋吕布·无双②：目标已对哪张【杀】/【决斗】使用或打出过【闪】/【杀】（该牌不再加伤） */
    wushuangRespondedKey?: string
    /** 利驭（谋吕布）：造成伤害后待结算的【杀】id */
    liyuSlashId?: string
    /** 利驭（谋吕布）：伤害来源下标与可获得的牌数 */
    lvbu_liyu_targetIndex?: number
    liyuGainCount?: number
    /** 谏立（桓阶）：本阶段已发动次数 */
    jianliUses?: number
    /** 谏立（桓阶）：受牌者下标、发动回合与伤害基线 */
    jianliTargetIndex?: number
    jianliTurn?: number
    jianliDamageBaseline?: number
    /** 清政（桓阶）：上次观察到的 X */
    qingzhengLastX?: number
    /** 清政（桓阶）：本回合已发动过的选项 */
    qingzhengItems?: number[]
    /** 清政（桓阶）：X=3 时本回合使用当前手牌无次数限制（记录设置时的回合序号） */
    qingzhengFreeHandTurn?: number
    /** 共谋（势桓阶）：本回合已发动过的回合序号 */
    gongmouTurn?: number
    /** 共谋（势桓阶）：本回合因此被授予临时技能（奇策 / 看破）的回合序号，回合结束据此收回 */
    gongmouGrantTurn?: number
    /** 跋扈（斗地主地主技）延后到共谋结算完之后再摸牌的回合序号（准备阶段同同时机，先换牌再摸牌） */
    bahuDeferredTurn?: number
    /** 扫奸（阳球）：本阶段已发动 */
    saojianUsed?: boolean
    /** 周旋（陈登）：记录的目标下标与牌名/类别 */
    zhouxuanTargetIndex?: number
    zhouxuanRecord?: string
    zhouxuanPendingCards?: Card[]
    /** 丰积（陈登）：上个回合结束时的整数手牌数 */
    fengjiHandCount?: number
    /** 猝袭（神张辽）：本回合已发动过的回合序号 */
    cuxiTurn?: number
    /** 荐才（司马徽）：开局选择阶段（1=待选火计目标，2=待选连环目标，3=已完成） */
    simaHuiJiancaiStage?: number
    /** 隐士（司马徽）：观看牌堆顶后待分配的牌 */
    simaHuiPendingCards?: Card[]
    /** 夺锐（神张辽）：被废除装备栏的角色下标、栏位与恢复回合 */
    duoruiSeats?: { seat: number; slots: string[]; restoreTurn: number }[]
    /** 止啼（神张辽）：本回合已结算过弃牌阶段的回合序号 */
    zhitiTurn?: number
    /** 才瑕（SP许靖）：还要再使用这么多张牌，此技能才恢复 */
    caixiaRemaining?: number
    /** 守御（文聘 / 文聘-竞）：本回合已发动过的回合序号 */
    shouyuTurn?: number
    /** 箜声（界周妃）：扣置牌的所有者下标与牌 id */
    kongshengOwnerIndex?: number
    kongshengCardIds?: string[]
    /** 荐言（界徐庶）：已用过的类别/颜色项 */
    jianyanUsed?: string[]

    /** 威临（谋关羽）：本回合手牌视为【杀】的颜色（回合结束清除） */
    weilinColor?: 'red' | 'black'
    /** 夺首（谋关羽）：本回合已触发的项（位掩码：1 红色牌无距离 / 2 基本牌不计次 / 4 伤害后摸牌） */
    duoshouMask?: number
    duoshouTurn?: number
    /** 蛮后（SP祝融）：本阶段已发动过的回合序号 */
    manhouTurn?: number
    /** 探乱（SP祝融）：是否已失去 */
    tanluanLost?: boolean
    /** 探乱：本回合以此法使用过的牌 id 与所属回合 */
    tanluanUsedIds?: string[]
    tanluanTurn?: number
    /** 探乱：本次使用是否已对其他角色造成伤害（用于重置蛮后） */
    tanluanHitTurn?: number
    /** 探乱：本次使用的牌 id 与所属回合（被【无懈可击】抵消时用于重置蛮后） */
    tanluanCardId?: string
    tanluanCardTurn?: number
    /** 契心（刘衿刘佩）：本回合已发动次数与所属回合 */
    qixinUses?: number
    qixinTurn?: number
    /** 契心②正在使用基本牌：“不因此技能”判定用，此时不再触发契心① */
    qixinCardUsing?: boolean
    /** 纠思（刘衿刘佩）：本回合已发动过的回合序号 */
    jiusiTurn?: number
    /** 进谏（骆统）：本回合待返还的一次修正方向与所属回合 */
    jinjianPenalty?: 'atk' | 'def'
    jinjianTurn?: number
    /** 智对（钟毓）：本回合失效标记（“上一张被使用的牌”记在 GameState 上，是全场共享的） */
    zhiduiDisabledTurn?: number
    /** 捷思（钟毓）：本阶段发动次数/上限、已获得的牌名与阶段键 */
    jiesiUses?: number
    jiesiLimit?: number
    jiesiPhaseKey?: string
    jiesiNames?: string[]

    /** 独断（谋鲁肃）：本回合已询问过的回合序号 */
    duduanAskedTurn?: number
    /** 独断（谋鲁肃）：本回合的阶段执行计划（order 为 judge/draw/action/discard 的重排结果） */
    /** 秘会（SP貂蝉）：每轮一次的询问记录 / 分摊额外回合的搭档 / 各自的阶段计划 */
    mihuiRound?: number
    mihuiPartnerIdx?: number
    mihuiPlanPending?: TurnPlanPhase[]
    mihuiComplOrder?: TurnPlanPhase[]
    /** 死志（SP貂蝉）：本回合拼点没赢的次数 / 触发所在回合序号（结束阶段按此扣体力） */
    sizhiFailCount?: number
    sizhiTurn?: number
    /** 据土（谋刘璋）：①本次伤害已询问过（恢复结算时不再重复问）；②本回合已询问摸牌 */
    jutuSkipToken?: number
    jutuDrawTurn?: number
    /** 仁善（谋刘璋）：本回合发动次数 / 计数所在回合序号（上限 X = 体力值） */
    renshanCount?: number
    renshanTurn?: number
    /** 逐波（谋杨奉）：造成 / 受到（歧抉改写后）· 是否免除失去体力（歧抉救的是自己） */
    zhuoboMode?: 'dealt' | 'taken'
    zhuoboFree?: boolean
    /** 逐波：本回合已发动过的回合序号 */
    zhuoboTurn?: number
    /** 挟势（谋杨奉）：本回合开始时的手牌数 / 本次结束阶段已询问 */
    xieshiHandStart?: number
    xieshiAskedTurn?: number
    /** 挟势：选好但还缺目标的牌 */
    xieshiCardId?: string
    /** 回合阶段计划：独断（谋鲁肃）重排四阶段、秘会（SP貂蝉）分摊六阶段共用 */
    duduanPlan?: {
        order: TurnPlanPhase[]
        idx: number
        /** 秘会：六阶段计划（准备 / 结束阶段也可被裁给别人），与独断的四阶段计划区分 */
        sixPhases?: boolean
        /** 判定阶段（乐不思蜀 / 兵粮寸断）给出的跳过，落到对应阶段时生效 */
        skipAction?: boolean
        skipDraw?: boolean
    }
    /** 秘会（SP貂蝉）：本回合没有结束阶段，回合收尾时跳过整段结束阶段 */
    skipEndPhaseThisTurn?: boolean
    /** 请君（吕伯奢）：本轮询问过的轮次序号（每轮一次） */
    qingjunRound?: number
    /** 请君：正在执行的额外回合目标下标（结算完成前存在） */
    qingjunTargetIdx?: number
    /** 请君：额外回合开始前摸两张牌并发动“设伏”的参与者 */
    qingjunParticipants?: number[]
    /** 请君：额外回合中已受到伤害的参与者（这些角色回合结束时不视为使用【杀】） */
    qingjunDamaged?: number[]
    /** 请君：尚未询问“发动设伏”的参与者（询问链在此收尾） */
    qingjunShefuQueue?: number[]
    /** 奇制（界王基）：本次奇制选定的搭档下标（两步弃置之间传值） */
    wangji_jie_qizhi_partner?: number
    /** 狭策（SP陈宫）：已选定、等其下个回合开始时装上“只能使用一张手牌” */
    xiaceAwait?: boolean
    /** 狭策：限制生效的回合序号（等于 state.turnSerial 时本回合出牌阶段只能使用一张手牌） */
    xiaceTurn?: number
    /** 狭策：本阶段用过的那一张手牌 id（结算时额外结算两次） */
    xiaceCardId?: string
    /** 狭策：施加者下标 */
    xiaceOwnerIndex?: number
    /** 莽伏（SP陈宫）：发动所在的回合序号，该回合结束时移去剩余“伏兵”并失去等量体力 */
    chengongMangfuTurn?: number
    /** 英略（谋鲁肃）：本阶段已发动过的选项与阶段键 */
    yingluePhaseKey?: string
    yinglueUsed?: ('hp' | 'draw')[]
    /** 英略②：目标下个弃牌阶段的手牌上限惩罚（结算后清除） */
    yinglueDiscardPenalty?: number
    /** 英略①：目标下个摸牌阶段的额外摸牌数（摸牌阶段结算后清除） */
    yinglueDrawBonus?: number
    /** 盟势（谋鲁肃）：是否处于“每回合结束时摸牌回复”的持续状态 */
    mengshiActive?: boolean
    /** 盟势：选定的两名角色下标（任一死亡则持续效果结束） */
    mengshiTargets?: number[]
    /** 盟势：本回合已结算过“回合结束时”效果的回合序号 */
    mengshiTurn?: number
    /** 凌人（曹婴）：本阶段已发动过的阶段键 */
    lingrenPhaseKey?: string
    /** 凌人：猜中的目标下标与此牌 id（伤害+1 只对这名目标生效） */
    lingrenBonusCardId?: string
    lingrenBonusTargetIndex?: number
    /** 凌人：本回合因三项全中获得的临时技能（下个回合开始时移除） */
    lingrenGranted?: string[]
    /** 伏间（曹婴）：本回合已观看过的回合序号 */
    fujianTurn?: number
    /** 樵拾（界夏侯氏）：本轮失效的轮号 */
    qiaoshiDisabledRound?: number
    /** 燕语（界夏侯氏）：本阶段失去的【杀】数 */
    yanyuLostSlashes?: number
    /** 燕语（界夏侯氏）：失去【杀】计数所属阶段键 */
    yanyuPhaseKey?: string
    /** 品第（界陈群）：本阶段已选过的角色（记录 `阶段键:下标`） */
    pindiTargetPhaseKeys?: string[]

    /** 知略（星张郃）：本阶段已发动过的选项、次数与阶段键 */
    zhiluePhaseKey?: string
    zhilueUsed?: ('move' | 'slash')[]
    zhilueCount?: number
    /** 威风（星张辽）：true/undefined = 阳，false = 阴 */
    zhangliao_xing_weifeng_yang?: boolean
    /** 威风：下次受到的伤害+1（记下施加者下标，施加者下回合开始时清除） */
    weifengBonus?: number
    /** 枪舞（张星彩）：本阶段的弃置点数与阶段键 */
    qiangwuPhaseKey?: string
    qiangwuValue?: number
    /** 枪舞：乘势加伤对应的【杀】id */
    qiangwuBonusCardId?: string
    /** 飞军（王平）：本阶段发动键与上次目标 */
    feijunPhaseKey?: string
    feijunLastTarget?: number
    /** 审时（蒯良蒯越）：本阶段发动键 */
    shenshiPhaseKey?: string
    /** 博名（许靖）：上次展示的牌名 */
    bomingLastNames?: string[]
    /** 恶荐（许靖）：因此法获得的牌 id */
    ejianCardIds?: string[]
    /** 誓仇（SP马超）：当前【杀】的牌 id 与其累计造成的伤害 */
    shichouCardId?: string
    shichouDamage?: number

    // ── 状态位（均可选） ──
    /** 清俭（谋夏侯惇）：本轮已因哪些角色触发过（角色下标 → 轮次） */
    mouQingjianRounds?: Record<number, number>

    /** 竭缘（灵雎）：背水后只保留一个时机（atk 造成伤害 / def 受到伤害），数值翻倍 */
    jieyuanMode?: 'atk' | 'def'

    /** 弘仪（羊徽瑜）：本角色被标记为「造成伤害时判定」，值为施加者下标（按施加者的下个回合开始清除） */
    hongyiOwnerIndex?: number
    /** 弘仪：标记打上的回合序号 */
    hongyiOwnerTurn?: number

    /** 识预（王元姬）：本回合使用过的牌的类别（由被标记角色的用牌钩子记录） */
    shiyuUsedCategories?: string[]
    /** 识预：标记施加者下标（0 起算，-1 表示无） */
    shiyuOwnerIndex?: number
    /** 识预：施加者对其三项类别的猜测（yes/no） */
    wangyuanji_shiyu_guesses?: string[]
    /** 识预：标记所属轮次 */
    shiyuMarkRound?: number
    /** 识预：本轮已发动次数与“额外上限”所属轮次 */
    shiyuUsedRound?: number
    shiyuUsedCount?: number
    shiyuBonusRound?: number
    shiyuBonus?: number
    /** 识预：本轮下一次该角色对王元姬的伤害被防止（值为王元姬下标） */
    shiyuGuardOwner?: number
    shiyuGuardRound?: number
    /** 率俭（王元姬）：本回合开始/结束时已询问过的回合序号 */
    shuaijianStartTurn?: number
    shuaijianEndTurn?: number

    // ── 志孙权 · 承帆 ──
    /** 承帆：持有的“志”数量（不超过 8） */
    zhiMarks?: number
    /** 承帆：本出牌阶段已重铸的点数（阶段内不能重铸同一点数） */
    chengfanRecastValues?: number[]
    /** 承帆：本出牌阶段已重铸次数 */
    chengfanRecastCount?: number
    /** 承帆：重铸记录所属阶段键 */
    chengfanRecastPhase?: string
    /** 镇舷：本出牌阶段的重铸次数上限（= 出牌阶段开始时的“志”数） */
    chengfanStartZhi?: number
    /** 承帆：本回合上次重铸的点数与所属回合（相邻判定） */
    chengfanLastRecastValue?: number
    chengfanLastRecastTurn?: number

    // ── 李婉 · 联对 / 别君 ──
    /** 别君①：本回合以此法交给李婉的牌 id 与所属回合（别君②判定“手牌中没有这些牌”） */
    biejunGivenIds?: string[]
    biejunGivenTurn?: number
    /** 别君①：本阶段已交出过手牌的角色（记录 `阶段键:下标`） */
    biejunPhaseKeys?: string[]
    /** 别君②：本回合已翻面防止伤害的回合序号 */
    biejunPreventTurn?: number

    // ── SP陈群 · 定品 ──
    /** 定品（SP陈群）：本回合已弃置过的牌类别与所属回合 */
    dingpinSpCategories?: string[]
    dingpinSpTurn?: number
    /** 定品（SP陈群）：本回合判定为黑色、不能再对其发动的角色下标 */
    dingpinSpBlocked?: number[]
    /** 定品（SP陈群）：本回合因弃置进入弃牌堆的牌类别（含装备）与所属回合 */
    dingpinSpLostCategories?: string[]
    dingpinSpLostTurn?: number

    // ── 势陈群 · 定品 / 法恩 ──
    /** 定品（势陈群）：本轮已发动的轮次序号 */
    dingpinShiRound?: number
    /** 法恩（势陈群）：本回合已发动次数与所属回合 */
    faenShiUses?: number
    faenShiTurn?: number
    /** 法恩（势陈群）：下一张牌被使用时需额外执行的一项（draw 摸牌 / discard 弃牌） */
    faenShiExtra?: 'draw' | 'discard'
    /** 本回合失去的牌数（势陈群定品统计用）与所属回合 */
    cardLossCount?: number
    cardLossTurn?: number

    // ── 曹仁 · 佯北 / 阴锋 ──
    /** 佯北（曹仁）：被目标弃光手牌令其失效的回合序号 */
    bangbeiDisabledTurn?: number
    /** 阴锋（曹仁）：本回合已结算过“首次造成伤害”的回合序号 */
    yinfengDamageTurn?: number
    /** 阴锋（曹仁）：施加“伤害视为失去体力”的曹仁下标 */
    yinfengOwnerIndex?: number

    // ── SP刘封 · 怀兵 ──
    /** 怀兵（SP刘封）：本回合已询问过的回合序号 */
    huaibingUsedTurn?: number
    /** 怀兵（SP刘封）：下个回合的摸牌数 / 【杀】使用次数 / 手牌上限，取值为展示手牌中红色牌的数量 */
    huaibingCount?: number

    // ── 严夫人 · 保城 / 长醉 ──
    /** 保城（严夫人）：本回合已把谁改成过【兵临城下】的回合序号（每人每回合首次） */
    baochengTurn?: number

    // ── 糜芳 · 火厄 ──
    /** 火厄（糜芳）：本回合已发动过的回合序号 */
    huoeTurn?: number

    // ── SP荀彧 · 异合 / 赍志 ──
    /** 异合（SP荀彧）：本回合已触发过「伤害+1」的回合序号 */
    yiheDamageTurn?: number
    /** 异合（SP荀彧）：本回合已触发过「双方各摸两张」的回合序号 */
    yiheDrawTurn?: number
    /** 赍志（SP荀彧）：本回合已因首次濒死回复过的回合序号 */
    jizhiTurn?: number

    // ── 族荀彧 · 定安 / 抚宁 ──
    /** 定安（族荀彧）：本回合已因此摸过牌的角色下标 */
    xunyu_zu_dingan_drewIndices?: number[]
    /** 定安（族荀彧）：上面那组记录对应的回合序号 */
    dinganDrewTurn?: number
    /** 抚宁（族荀彧）：本轮已发动过的轮次序号 */
    funingRound?: number

    // ── SP陆逊 · 从风 ──
    /** 从风（SP陆逊）：转换技当前是否为①，缺省按①处理 */
    luxun_sp_congfeng_yang?: boolean

    // ── SP蒋干 · 对辩 ──
    /** 对辩（SP蒋干）：本回合已询问过的回合序号（每回合首次受伤） */
    duibianTurn?: number

    // ── 卞玥 · 庇族 ──
    /** 犷骜（文钦）：恢复用牌时临时放行「目标数 +1」 */
    kuangaoExtraAllowed?: boolean
    /** 犷骜（文钦）：恢复用牌被拒后，本回合不再挂起（防止「挂起—恢复—拒绝—重试」的死循环） */
    kuangaoSkipTurn?: number
    /** 称象（SP曹冲）：恢复用牌被拒后，本回合不再挂起（同犷骜，防「挂起—恢复—拒绝—重试」死循环） */
    chengxiangSkipTurn?: number
    /** 犷骜（文钦）：本回合已问过“是否成为额外目标”的回合序号（每回合只问一次） */
    kuangaoJoinTurn?: number

    // ── 徐盛 · 破军 ──
    /** 破军（徐盛）：置于自己武将牌上的「军」 */
    pojunCards?: Card[]
    /** 破军（徐盛）：置牌时的回合序号 */
    pojunTurn?: number
    /** 破军（徐盛）：回合结束时要交还「军」的目标下标 */
    pojunGiveIndex?: number
    /** 破军（徐盛）：回合结束时要交还的「军」张数（= 置牌时目标的体力值） */
    pojunGiveCount?: number
    /** 破军（徐盛）：本阶段已发动的阶段标识（出牌阶段限一次） */
    pojunPhaseKey?: string
    /** 破军（徐盛）：回合结束的还牌选牌询问已挂起 */
    pojunReturnPending?: boolean

    // ── 星甘宁 · 锦帆 ──
    /**
     * 锦帆（星甘宁）：置于武将牌上的“铃”。
     * 引擎里“铃”仍留在 hand（这样才能直接当手牌使用/打出），
     * 由 lingCards 标记归属：不进手牌上限（见 getHandLimit），离开 hand 时按同花色补牌。
     */
    lingCards?: Card[]
    /** 射却（星甘宁）：本回合询问过的目标序号，避免同一目标重复询问 */
    shequeVictims?: number[]

    /** 庇族（卞玥）：本回合已发动过的回合序号 */
    biyueTurn?: number
    /** 庇族（卞玥）：本回合每次发动时的目标下标集合（升序拼接） */
    biyueSets?: string[]
    /** 庇族（卞玥）：因目标重复而失效的回合序号 */
    biyueDisabledTurn?: number

    // ── 夏侯荣 · 奋剑 ──
    /** 奋剑（夏侯荣）：本回合受到的伤害+1 的生效回合序号（到回合结束为止） */
    fenjianPenaltyTurn?: number
    /** 奋剑（夏侯荣）：本回合已用过【决斗】分支的回合序号 */
    fenjianDuelTurn?: number
    /** 奋剑（夏侯荣）：本回合已用过【桃】分支的回合序号 */
    fenjianPeachTurn?: number

    // ── 乱斗池第八批（SP诸葛亮 / 谋周瑜 / 界左慈 / SP甘宁 / 星丁奉 / 星诸葛瑾 / 势赵云）──
    /** 并驱（SP诸葛亮）：被选中的另一方下标 */
    bingquTargetIndex?: number
    /** 并驱（SP诸葛亮）：自己声明的锦囊牌名 */
    bingquSelfTrick?: string
    /** 并驱（SP诸葛亮）：对方声明的锦囊牌名 */
    bingquOtherTrick?: string
    /** 燔心（SP诸葛亮）：当前被授予【狂暴】【无谋】的角色下标 */
    fanxinTargetIndex?: number
    /** 燔心 / 狂暴：该角色身上的“暴怒”标记数 */
    fanxinBaoNu?: number
    /** 醉锋（谋周瑜）：本阶段已发动次数 */
    zuifengUsesPhase?: number
    /** 顾曲（谋周瑜）：本回合被展示过、称为“阙”的手牌 id */
    quCardIds?: string[]
    /** 顾曲（谋周瑜）：“阙”的归属角色下标 */
    quOwnerIndex?: number
    /** 役魂（界左慈）：指定的花色 */
    yihunSuit?: CardSuit
    /** 新生（界左慈）：以此法获得的技能 id */
    xinshengGranted?: string[]
    /** 新生（界左慈）：本回合已回复过体力的回合序号 */
    xinshengHealTurn?: number
    /** 奇袭（SP甘宁）：首次发动时弃牌堆长度（用于数结算期间进堆的黑色牌） */
    qixiBaseline?: number
    /** 奇袭（SP甘宁）：本回合已发动次数 */
    qixiUsedThisTurn?: number
    /** 荡尘（星丁奉）：本阶段锁定的目标下标 */
    dangchenTargetIndex?: number
    /** 荡尘（星丁奉）：本阶段弃置的牌数 X */
    dangchenX?: number
    /** 荡尘（星丁奉）：上面的记录属于哪个阶段（currentPhaseKey） */
    dangchenPhaseKey?: string
    /** 尊谏（星诸葛瑾）：本阶段已用过的花色 */
    zunjianSuitsPhase?: CardSuit[]
    /** 尊谏（星诸葛瑾）：因目标手牌唯一最多而失效的回合序号 */
    zunjianDisabledTurn?: number
    /** 弘雅（星诸葛瑾）：本回合已发动过的回合序号（文本是「每回合限一次」，不是每轮） */
    hongyaTurn?: number
    /** 武翊（势赵云）：本局从手牌使用/打出过的基本牌牌名 */
    wuyiBasicNames?: string[]
    /** 武翊（势赵云）：基本牌牌名数达到 2 后基本牌无次数限制 */
    wuyiNoLimit?: boolean
    /** 武翊（势赵云）：已播报过的牌名数（避免重复写日志） */
    wuyiAnnounced?: number
    /** 振翼（势赵云）：本阶段已发动次数 */
    zhenyiUsesPhase?: number
    /** 振翼（势赵云）：本局从手牌使用/打出过的牌牌名 */
    zhanyiUsedNames?: string[]

    // ── 乱斗池第九批（神吕布 / 郝昭·整备）──
    /** 狂暴（神吕布）：是否已在游戏开始时获得过 2 枚“暴怒” */
    kuangbaoStarted?: boolean
    /** 无前（神吕布）：防具失效的角色下标 */
    wuqianArmorIndex?: number
    /** 无前（神吕布）：令此角色防具失效的神吕布下标（用于失效结束时清理） */
    wuqianArmorBy?: number
    /** 无前（神吕布）：由无前授予的【无双】是否仍生效（下一次伤害牌未造成伤害时移除） */
    wuqianWushuang?: boolean
    /** 神愤（神吕布）：本阶段已发动过的阶段键 */
    shenfenPhaseKey?: string
    /** 整备（郝昭）：本阶段已询问过的阶段键 */
    zhengbeiPhaseKey?: string

    // ── 乱斗池第十批（阮瑀）──
    /** 兴作（阮瑀）：出牌阶段开始时已询问过的阶段序号（actionPhaseSerial） */
    xingzuoSerial?: number
    /** 兴作（阮瑀）：发动兴作的回合数；结束阶段据此提供「全体手牌替换牌堆底」的选项 */
    xingzuoActiveTurn?: number
    /** 兴作（阮瑀）：结束阶段已询问过的回合数 */
    xingzuoEndTurn?: number

    // ── 乱斗池第十一批（界蔡文姬）──
    /** 悲歌（界蔡文姬）：已通过悲歌判定过的花色（集齐四种后获得【曲终】） */
    beigeSuits?: CardSuit[]
    /** 红颜（界小乔）：开局选择获得技能是否已结算（没有候选时也置位，避免重复询问） */
    hongyanSkillPicked?: boolean

    // ── 乱斗池第三十三批（刘繇）──
    /** 野破（刘繇）：重铸后尚待分配的伤害点数 */
    liuyaoYepoDamageLeft?: number
    /** 狭局（刘繇）：因手牌数大小关系未改变而可使用（或已放弃）的弃置牌 id */
    liuyaoXiajuCardIds?: string[]

    // ── 乱斗池第三十四批（阮籍）──
    /** 咏怀（阮籍）：最近一次记录「以阮籍为目标的牌」的回合序号 */
    yonghuaiTurn?: number
    /** 咏怀（阮籍）：本回合以阮籍为目标的牌（按牌 id 去重，记录牌名） */
    yonghuaiCards?: Array<{ cardId: string; cardName: string }>
    /** 咏怀（阮籍）：已发出过回合结束询问的回合序号（防重入） */
    yonghuaiAskedTurn?: number

    // ── 乱斗池 13 将批次 ──
    /** 弹雀（族王明山）：本局记录过的点数（按使用顺序） */
    dianquePoints?: number[]
    /** 弹雀：本回合已造成过伤害 */
    dianqueTurn?: number
    /** 剩墨（族王明山）：本轮已发动 */
    shengmoRound?: number
    /** 剩墨：以此法选择过的点数 */
    shengmoUsedPoints?: number[]
    /** 剩墨：以此法视为使用过的基本牌牌名 */
    shengmoUsedBasics?: string[]
    /** 开济（族王昶）：每名角色每轮限一次的记录（下标 → 轮） */
    kaijiTargetsRound?: Record<string, number>
    /** 开济：等待「是否使用之」确认的手牌 id / 目标下标 */
    kaijiPendingCardId?: string
    /** 开济：选择的目标下标 */
    kaijiTargetIndex?: number
    /** 切议（族杨赐）：本回合发动过 */
    qieyiTurn?: number
    /** 切议：观看的牌堆顶两张牌（颜色|类别） */
    qieyiViewed?: string[]
    /** 切议：本回合已触发过的花色 */
    qieyiSuitsTurn?: string[]
    /** 切议：本回合实际触发次数 */
    qieyiTriggersTurn?: number
    /** 谏直：本回合使用过的花色 */
    jiandzhiSuitsTurn?: string[]
    /** 间难（族杨彪）：本回合发动过 */
    jiannanTurn?: number
    /** 间难：本阶段已执行过的选项（1-4） */
    jiannanOptionsTurn?: number[]
    /** 间难：本回合实际发动次数 */
    jiannanCountTurn?: number
    /** 间难：「间难牌」牌 id */
    jiannanCardIds?: string[]
    /** 间难：本阶段是否处于发动后的待触发窗口 */
    jiannanActivePhaseKey?: string
    /** 佯疾（族荀爽）：上一次看到的已损体力值 / 阶段键 */
    banjiHpLossBaseline?: number
    /** 佯疾：准备阶段已发动回合 */
    banjiTurn?: number
    /** 佯疾：本回合已发动次数 */
    banjiCountTurn?: number
    /** 耽道（族荀爽）：本局首次判定过的角色 id */
    dandaoSeen?: string[]
    /** 清励（族荀爽）：本回合已摸牌 */
    qingliTurn?: number
    /** 熨身（族荀粲）：目标下标 / 模式 */
    fushenTarget?: number
    /** 熨身：模式 self/other */
    fushenMode?: string
    /** 伤神（族荀粲）：本回合已发动 */
    shangshenTurn?: number
    /** 分钗（族荀粲）：首个成为技能目标的异性角色下标 */
    fenchaiFirst?: number
    /** 分钗：是否已记录过 */
    fenchaiSeen?: boolean
    /** 款曲（族陆昙）：本回合发动过 */
    kuquTurn?: number
    /** 款曲：已执行过的项目 */
    kuquItemsTurn?: number[]
    /** 暗流（族陆昙）：每回合限一次记录 */
    anliuTurn?: number
    /** 矫节（族诸葛诞）：本回合被使用首张牌的类型 */
    jiaojieFirstTypeTurn?: number
    /** 矫节：首张牌类型 */
    jiaojieFirstType?: string
    /** 矫节：本回合已触发（文本无每回合限一次，已不使用；保留字段兼容旧存档） */
    jiaojieUsedTurn?: number
    /** 抚驭（族诸葛诞）：本回合已发动 */
    fuyuTurn?: number
    /** 杂势/纷势：本回合已发动 */
    fenshiTurn?: number
    /** 承望（族诸葛瞻）：转换态（true=阳） */
    chengwangYang?: boolean
    /** 承望：本轮已用过的花色（文本「每轮你首次使用一个花色的牌后」） */
    chengwangSuitsRound?: string[]
    /** 承望：本轮记录（roundSerial；旧存档字段 chengwangTurn / chengwangSuitsTurn 不再读取） */
    chengwangRound?: number
    /** @deprecated 旧「按回合」字段，改按轮后不再读写 */
    chengwangSuitsTurn?: string[]
    /** @deprecated 旧「按回合」字段，改按轮后不再读写 */
    chengwangTurn?: number
    /** 扶摇（族诸葛果）：转换态（true=阳） */
    fuyaoYang?: boolean
    /** 扶摇：本阶段已用过的单目标普通锦囊名 */
    fuyaoUsedTurn?: string[]
    /** 扶摇：上次重置「本阶段已用锦囊」的阶段键（文本为「本阶段」而非本回合） */
    fuyaoPhaseKey?: string
    /** 扶摇：本回合已发动 */
    fuyaoTurn?: number
    /** 忠允（卫瓘）：体力/手牌变化项本回合已发动 */
    zhongyunHpTurn?: number
    /** 忠允：手牌变化项本回合已发动 */
    zhongyunHandTurn?: number
    /** 厚德（谋诸葛瑾）：本回合红杀/黑锦囊已询问 */
    houdeRedSlashTurn?: number
    /** 厚德：黑色普通锦囊已询问 */
    houdeBlackTrickTurn?: number
    /** 讨州（谋诸葛瑾）：当前选择的数字与是否有效 */
    taozhouNumber?: number
    /** 讨州：技能冷却（失效中） */
    taozhouBroken?: boolean
    /** 讨州：目标下标 */
    taozhouTargetIndex?: number
    /** 讨州：下一次结算是否进行 */
    taozhouPending?: boolean
    /** 鸱张（黄祖）：本回合已发动 */
    chizhangTurn?: number
    /** 断鞅（黄祖）：本回合已发动 */
    duanyangTurn?: number
    /** 断鞅：本阶段待使用的【杀】牌 id 列表（旧字段，保留兼容读取） */
    duanyangPendingIds?: string[]
    /** 断鞅：物理移出并暂存在武将牌上的【杀】实体牌 */
    duanyangCards?: Card[]
    /** 讨州（谋诸葛瑾）：失效至该轮（roundSerial 基准） */
    taozhouUntilRound?: number
    /** 讨州：下 X 次受到的伤害 +1 */
    taozhouDamageUp?: number
    /** 扶摇（族诸葛果）：手牌中展示过的牌 id */
    fuyaoShownIds?: string[]
    /** 佯疾（族荀爽）：已损体力值变化所在的阶段键 */
    banjiLossChangedPhase?: string
    /** 佯疾：阶段结束时已询问的阶段键 */
    banjiPhaseKey?: string
    /** 勤国（吕岱）：本回合剩余的「项」：hp / hand / range / quota */
    qinguoRemaining?: string[]
    /** 勤国：上次记录的四项数值 */
    qinguoSnapHp?: number
    qinguoSnapHand?: number
    qinguoSnapRange?: number
    qinguoSnapQuota?: number
    /** 勤国：攻击范围加值（本回合） */
    qinguoRangeBonus?: number
    /** 勤国：本轮初始化/重置所在回合 */
    qinguoTurn?: number
    /** 趫猛（SP公孙瓒）：下次使用牌须满足的剩余项 */
    qiaomengRemaining?: string[]
    /** 趫猛：已明置的牌 id */
    qiaomengRevealedIds?: string[]
    /** 趫猛：记录所在回合 */
    qiaomengTurn?: number
    /** 驰阵（诸葛尚）：下次被禁用/限制的转化方式（three / last） */
    chizhenForbidMode?: string
    /** 驰阵：下次被限制的牌名（slash / duel） */
    chizhenForbidName?: string
    /** 死地（诸葛尚）：本回合已发动 */
    dyingSidiUsedTurn?: number
    /** 至柔（徐夫人）：被封禁的技能 id */
    xufurenDisableSkill?: string
    /** 至柔：封禁还需再使用牌的张数 */
    xufurenDisableRemaining?: number
    /** 至柔：失效口径——before=再使用 X 张牌之前失效（立即失效，用满 X 张后恢复）；
     *  after=再使用 X 张牌之后失效（前 X 张仍可用，用满后失效） */
    xufurenDisableMode?: 'before' | 'after'
    /** 至柔（after 口径）：计数已耗尽、技能已进入失效状态 */
    xufurenDisableArmed?: boolean
    /** 巧思（马钧）：左侧牌名组 */
    qiaosiLeft?: string[]
    /** 巧思：右侧牌名组 */
    qiaosiRight?: string[]
    /** 继锋（霍弋）：最近两次使用的基本牌/普通锦囊牌名 */
    huoyiLastNames?: string[]
    /** 竭御（霍峻）：技能限制次数基础值（初始 0.5，可被翻倍） */
    huojunJieyuValue?: number
    /** 伺攻（霍峻）：每张牌增加数值基础值（初始 0.1，可被翻倍） */
    huojunSigongValue?: number
    /** 伺攻：技能限制次数累计加值（初始随每张使用牌 +0.1，可被翻倍） */
    huojunBonus?: number
    /** 伺攻：攻击范围累计加值（每张使用牌 +0.1） */
    huojunRangeBonus?: number
    /** 伺攻：出牌阶段【杀】限制次数累计加值（每张使用牌 +0.1） */
    huojunSlashBonus?: number
    /** 竭御：已结算的轮次 */
    huojunRoundKey?: number
    /** 竭御：本轮已用技能次数 */
    huojunUsedThisRound?: number
    /** 当先（廖化）：本回合已触发 */
    liaohuaDangxianTurn?: number
    /** 伏枥（廖化）：准备/结束阶段本回合已触发 */
    liaohuaFuxiPrepTurn?: number
    liaohuaFuxiEndTurn?: number
    /** 破锐（乐綝）：本轮已发动次数 / 已询问轮次 */
    lechenPoruiRound?: number
    lechenPoruiCount?: number
    lechenPoruiAskedTurn?: number
    /** 共护（乐綝）：回合外本回合失去基本牌计数 / 已触发 */
    lechenGonghuBasicTurn?: number
    lechenGonghuBasicCount?: number
    lechenGonghuBasicDone?: boolean
    /** 共护（乐綝）：回合外本回合造成或受到伤害点数 / 已触发 */
    lechenGonghuDamageTurn?: number
    lechenGonghuDamageCount?: number
    lechenGonghuDamageDone?: boolean
    /** 共护：双效果触发后的最终增益已记录 */
    lechenGonghuEmpoweredLogged?: boolean
    /** 乐綝：暂存本次结算新失去的基本牌数，由常驻钩子消费 */
    lechenBasicLossPending?: number
    /** 摧坚（张虎）：出牌阶段已发动 key */
    zhanghuCuijianPhaseKey?: string
    /** 同援（张虎）：① / ② 已触发 */
    zhanghuTongyuanTrickDone?: boolean
    zhanghuTongyuanBasicDone?: boolean
    zhanghuTongyuanEmpoweredLogged?: boolean
    /** 智诫（甘夫人）：本轮已发动轮次 */
    ganfurenZhijieRound?: number
    /** 忠节（赵昂）：本轮已发动轮次 */
    zhaoangZhongjieRound?: number
    /** 智诫：本阶段展示牌所属角色 / 类别 / 阶段键 / 本阶段获得与弃置张数 */
    ganfurenZhijieTargetIndex?: number
    ganfurenZhijieCategory?: string
    ganfurenZhijiePhaseKey?: string
    ganfurenZhijieGainCount?: number
    ganfurenZhijieDiscardCount?: number
    /** 本回合各类别使用牌计数（智诫计算 X 用） */
    ganfurenUseTurn?: number
    ganfurenUseCounts?: Record<string, number>
    /** 淑慎（甘夫人）：本回合已询问「回复后」/「一次获得至少两张」 */
    ganfurenShushenHealTurn?: number
    ganfurenShushenGainTurn?: number
    /** 饮战（SP太史慈）：技能生效的阶段键与已使用的【杀】数（0=下一张-1，1=下下张+1） */
    taishiciSpYinzhanPhase?: string
    taishiciSpYinzhanSlashes?: number

    // ── 乱斗池第四十二批（2026-12-18）──
    /** 讽言（丁夫人）：本回合已发动交牌 / 视为杀 */
    dingfurenFengyanHandTurn?: number
    dingfurenFengyanSlashTurn?: number
    /** 抚悼（丁夫人）：同伴下标 / 每回合首次互指的回合 / 决裂标记来源与生效点 */
    fudaoPartnerIndex?: number
    fudaoPairTurn?: number
    fudaoBrokenSources?: number[]
    fudaoBrokenOwners?: number[]
    fudaoNoCardsTurn?: number
    /** 望族（SP陈登）：本回合已发动弃牌减伤 */
    chendengSpWangzuTurn?: number
    /** 营说（SP陈登）：本回合已发动 */
    chendengSpYingshuoTurn?: number
    /** 扶援（SP陈登）：成为红色牌目标的回合 / 扶援已触发 */
    redTargetTurn?: number
    fuyuanDoneTurn?: number
    /** 传舆（胡烈）：本回合获得过舆的回合与下标 / 本轮获得者 */
    hulieYuReceivedRound?: number
    hulieYuRecipientsRound?: number[]
    hulieYuRecipientsRoundNo?: number
    /** 倚投（胡烈）：获得你手牌的角色的本回合标记 */
    hulieYitouOwner?: number
    hulieYitouTurn?: number
    /** 赋绘（徐妏）：本回合已用的各牌名 / 花色组合 / 本回合首次组合 */
    xuwenFuhuiTurn?: number
    xuwenFuhuiNames?: string[]
    xuwenFuhuiPairs?: string[]
    /** 摹画（徐妏）：其他角色出牌阶段使用的牌记录 */
    xuwenMohuaRound?: number
    xuwenMohuaTurn?: number
    xuwenMohuaCards?: Array<{ name: string; suit: string; value: number; targets: number[]; category: string }>
    /** 庇部（SP文聘）：本回合已触发过的目标 / 本回合标记 */
    wenpinSpBibuTurn?: number
    wenpinSpBibuTargets?: number[]
    /** 金汤（SP文聘）：本回合已结算 */
    wenpinSpJintangTurn?: number
    /** 吴懿（新识变）：每回合首次触发过的角色与回合 */
    wuyiShibianCopyTurn?: number
    wuyiShibianCopyUsers?: number[]
    /** 最近一次受到伤害的回合（SP文聘金汤判定） */
    lastDamagedTurn?: number
    /** 鸾锁（神庞统）：本回合生效的回合序号 / 已进入弃牌堆的牌 id 基线 / 已失效的花色 */
    luanSuoActiveTurn?: number
    luanSuoDiscardSeen?: string[]
    luanSuoReleasedSuits?: string[]
    /** 凤燎（神庞统）：当前形态为阳（true / undefined）或阴（false） */
    pangtongShenFengliaoYang?: boolean
    /** 催进（乐就）：已加伤/已结算过的牌记录 */
    lejiuCuijinMarks?: Array<{ cardId: string; userIndex: number; targetIndices: number[]; penalized: number[] }>
    /** 权势（陈祗）：转换技形态，true=阳（默认），false=阴 */
    chenzhiQuanShiYang?: boolean
    /** 权势：本回合因条件未满足失效的回合序号 */
    chenzhiQuanShiFailedTurn?: number
    /** 仇隙（陈祗）：本轮发动次数 / 轮次序号 */
    chenzhiChouxiCount?: number
    chenzhiChouxiRound?: number
    /** 邀作（谋陈琳）：本阶段是否已发动 / 本回合拒绝交牌的角色 / 以此法获得且不计手牌上限的牌 */
    chenlinMouYaozuoPhaseKey?: string
    chenlinMouYaozuoRefused?: number[]
    chenlinMouYaozuoRefusedTurn?: number
    chenlinMouYaozuoFreeHandIds?: string[]
    /** 冠武（谋关羽）：本轮使用【杀】数 / 记录轮次 */
    guanyuMouGuanwuSlashCount?: number
    guanyuMouGuanwuRound?: number
    /** 威势（谋关羽）：两项各自本回合已发动 */
    guanyuMouWeishi1Turn?: number
    guanyuMouWeishi2Turn?: number
    /** 倨傲（谋关羽）：本阶段已发动 */
    guanyuMouJuaoPhaseKey?: string
    /** 倨傲：此角色下次使用【杀】/普通锦囊须额外指定该下标（谋关羽） */
    guanyuMouJuaoOwner?: number
    /** 举策（谋骆统）：本回合已发动 */
    luotongMouJuceTurn?: number
    /** 举策：目标的下个回合序号及须额外指定的谋骆统下标 */
    luotongMouJuceOwner?: number
    luotongMouJuceTurnSerial?: number
    /** 抗明（谋骆统）：本回合已展示过的牌名 / 失效回合 / 失效至自己的下个回合 */
    luotongMouKangmingShownTurn?: number
    luotongMouKangmingShownNames?: string[]
    luotongMouKangmingDisabledTurn?: number
    luotongMouKangmingDisabledUntilOwnTurn?: boolean
    /** 横野（谋吕蒙）：四项累计数值（各至多 3） */
    lvmengMouHengyeDraw?: number
    lvmengMouHengyeSha?: number
    lvmengMouHengyeRange?: number
    lvmengMouHengyeHandLimit?: number
}

/**
 * 未绑定到具体武将的通用标记（伤害统计、翻面、护甲、通用禁用等）。
 */
export interface GeneralCommonMarks {
    /** 本回合受到的伤害值 */
    damageTakenThisTurn?: number
    /** 本回合造成的伤害值 */
    damageDealtThisTurn?: number
    /** 已废除的装备栏（凌操） */
    abolishedSlots?: EquipSlot[]
    /** 劝谏（黄权）：本回合不能使用手牌 */
    cannotUseHandTurn?: number
    /** 劝谏（黄权）：本回合下一次受到的伤害+1 */
    damageTakenBonusTurn?: number
    /** 拒战（严颜）：禁限所属回合的行动者下标（等于 state.activeGeneralIndex 时禁限有效） */
    forbiddenTargetTurn?: number
    zhongjiTurn?: number
    quediExtra?: number
    quediTurn?: number
    lihunDebt?: number
    botuRound?: number
    hezhongMode?: 'greater' | 'less'
    pindiTargets?: number[]
    pindiCategories?: string[]
    jiaozhaoAs?: string
    /** 竊听（蔡夫人）：本回合对其他角色使用过的牌数 */
    cardsUsedOnOthersThisTurn?: number
    qianxiTurn?: number
    weikuiTurn?: number
    funanLastCardTurn?: number
    funanSealedTurn?: number
    chunlaoWineCount?: number
    /** 珠（李肃）标记数 */
    pearlMarks?: number
    /** “毒”标记数（加强版牌堆·毒）：每个回合结束时弃置全部并失去等量体力 */
    poisonMarks?: number
    /** 止息：本阶段不能再使用牌 */
    zhixiPhase?: boolean
    /** 本阶段使用或打出的牌数（止息） */
    cardsUsedPhaseCount?: number
    weifuTurn?: number
    /** 因技能公开亮出、对所有角色可见的手牌 id（火攻、会盟的“明置”等） */
    revealedCardIds?: string[]
    /** 会盟（SP袁绍）：本次成为目标时的明置牌与回合序号 */
    huimengTurn?: number
    huimengSelfReveal?: string[]
    huimengUserReveal?: string[]
    /** 雄望（SP袁绍）：使用基本牌的次数、摸两张牌的次数 */
    xiongwangBasic?: number
    xiongwangDrawTwo?: number
    /** 雄望：虚拟【无中生有】编号（防同一步多张锦囊 id 冲突） */
    xiongwangSeq?: number
    /** 义从（公孙瓒）：三个可执行项的数值（0 / 1 / 2） */
    yicongA?: number
    yicongB?: number
    yicongC?: number
    /** 倾鼎（袁术）：本轮序号、本轮已执行的项、本回合已触发、是否已“删除本行” */
    qingdingRound?: number
    qingdingItems?: string[]
    qingdingTurn?: number
    qingdingDeleted?: boolean
    /** 联诛（吴匡）：本回合发动过联诛的回合号；等于当前回合时「无法整理手牌」 */
    wukuangTurn?: number
    /** 联诛（吴匡）：当前出牌阶段（currentPhaseKey）已用过的数值（1 / 3 / 5，各限一次） */
    wukuangUsed?: number[]
    /** 联诛（吴匡）：`wukuangUsed` 所属的出牌阶段键；换出牌阶段即重置各档次数 */
    wukuangUsedPhaseKey?: string
    /** 联诛（吴匡）：「最中间的牌」的 id——本回合用这张牌无距离与次数限制 */
    wukuangMiddleId?: string
    /** 空城（势诸葛亮）：已宣告伤害+1 的那张牌 id */
    kongchengCardId?: string
    /** 空城（势诸葛亮）：宣告后等待「未受伤则其失去体力」结算的使用者座位 */
    kongchengUserId?: number
    /** 空城（势诸葛亮）：本次宣告后是否真的受到了伤害 */
    kongchengHit?: boolean
    /** 远虑（势诸葛亮）：本轮已获得的牌名 */
    yuanlvNames?: string[]
    /** 远虑（势诸葛亮）：本轮记录所属的轮次号 */
    yuanlvRound?: number
    /** 远虑（势诸葛亮）：本回合受到过伤害的回合号 */
    yuanlvDamagedTurn?: number
    /** 同裳（向宠）：本轮共享装备的伙伴座位 */
    tongshangPartner?: number
    /** 同裳（向宠）：本轮记录所属的轮次号 */
    tongshangRound?: number
    /** 活墨（SP钟繇）：本回合发动过的回合号 */
    huomoSpTurn?: number
    /** 挥毫（SP钟繇）：本局使用过的牌名 */
    zhongyaoSpUsed?: string[]
    /** 蓄谋（SP司马懿 / 王必）：判定区内的蓄谋牌 */
    xumouCards?: Card[]
    /** 蓄谋：本回合已处理过蓄谋牌的回合号（防止判定阶段重入时再问一次） */
    xumouDoneTurn?: number
    /** 蓄谋：本阶段已用过的蓄谋牌牌名（同阶段不能再用同名） */
    xumouUsedNames?: string[]
    /** 蓄逆：挂上【鬼才】的回合号，回合结束即收回 */
    xumouGrantGuicaiTurn?: number
    /** 炴营（王必）：本次被重铸、留在弃牌堆里可供王必用来响应的牌 id */
    yingyingRecastIds?: string[]
    /** 炴营：记录所属回合号（仅该回合内可用被重铸的牌响应） */
    yingyingRecastTurn?: number
    /** 攒和（费诗）：本轮失效的轮次 */
    feishiZanheRound?: number
    /** 攒和：本轮交换前的手牌数（判断「未减少」） */
    feishiZanheBaseline?: number
    /** 攒和：当前链式交换所处差值（1/2/3），0/undefined = 空闲 */
    feishiZanheStage?: number
    /** 攒和：本轮链式交换已完成次数 */
    feishiZanheSwaps?: number
    /** 攒和：链式交换结束后续跑原基本牌/响应所需的上下文 */
    feishiZanheResume?: Record<string, unknown>
    /** 按祚（费诗）：被标记「失去所有手牌后回血」 */
    feishiAnzuo?: boolean
    /** 按祚：①已触发 */
    feishiAnzuoDrained?: boolean
    /** 按祚：②已触发 */
    feishiAnzuoFull?: boolean
    /** 嚣獚（徐母）：本回合已发动的回合号 */
    xiaohuangTurn?: number
    /** 嚣獚/舌耕：下一次严教额外亮出的张数 */
    xumuRevealExtra?: number
    /** 舌耕：下一次挑衅额外弃置的张数 */
    xumuTiaoxinDiscard?: number
    /** 舌耕：本回合受到过伤害（待发动）的回合号 */
    shegengPendingTurn?: number
    /** 舌耕：伤害来源序号 */
    shegengSourceIndex?: number
    /** 严教：本回合已发动的回合号 */
    yanjiaoTurn?: number
    /** 长驱（SP徐晃）：本回合已发动的回合号 */
    changquTurn?: number
    /** 长驱：借牌结算期间的重入保护 */
    changquBusy?: boolean
    /** 将驰（曹彰）：本回合使用基本牌后翻面的回合号 */
    caozhangJiangchiTurn?: number
    goudeTurn?: number
    chuanwuTurn?: number
    pingjianSkill?: string
    pingjianPhase?: string
    zhuriPhaseIds?: string
    zhuriPhaseKey?: string
    zhuriTurn?: number
    guixiangTurn?: number
    qingnangTurn?: number
    jiewuTurn?: number
    jiewuRevealedIds?: string[]
    huanghanTurn?: number
    zhongyao_zu_chengqi_name?: string
    qiuxinDeclared?: 'slash' | 'trick'
    lilunTurn?: number
    dianzhanRound?: number
    sankuangRound?: number
    beishiChosenIndex?: number
    beishiWatchHandCount?: number
    luoshenGainedCount?: number
    luoshenColors?: ('red' | 'black')[]
    funingTurn?: number
    bingjiPhaseKey?: string

    /** 克己（谋吕蒙）：本阶段已发动“弃牌得护甲”的阶段键 */
    kejiDiscardPhase?: string
    /** 克己（谋吕蒙）：本阶段已发动“失体得护甲”的阶段键 */
    kejiHpPhase?: string
    /** 克己（谋吕蒙）：AI 规划时用于避免重复报价的阶段键 */
    kejiAiPhase?: string

    /** 领戍（谋淳于琼）：本回合已因伤害获得过弃牌堆牌的回合序号 */
    lingshuTurn?: number
    /** 领戍（谋淳于琼）：AI 规划时用于避免重复报价的回合序号 */
    lingshuAiTurn?: number
    /** 顽抗（谋淳于琼）：持有的“抗”数 */
    wankangMarks?: number
    /** 顽抗：获得“抗”的回合序号（该回合结束时结算） */
    wankangTurn?: number
    /** 顽抗：本回合对其造成过伤害的角色下标 */
    wankangSources?: number[]

    // ── 乱斗版第十批武将状态位（均可选） ──
    /** 燃殇（兀突骨）：持有的“燃”标记数 */
    ranshangMarks?: number

    /** 巧对（谋黄权）：本回合已发动过的回合序号（两半共用一次） */
    qiaoduiTurn?: number
    /** 巧对：正在等待交牌的牌 id */
    qiaoduiPendingCardId?: string
    /** 巧对：正在等待交牌的原目标下标 */
    qiaoduiPendingTargets?: number[]
    /** 巧对：本次交牌属于哪一半（extra=自己用牌额外结算 / void=成为目标令此牌无效） */
    qiaoduiPendingKind?: string
    /** 巧对：本次交牌的目标下标 */
    qiaoduiPendingToIndex?: number
    /** 巧对②前置无效：原使用者下标 / 原牌手牌下标 / 原目标下标 */
    qiaoduiPendingUserIndex?: number
    qiaoduiPendingCardIdx?: number
    qiaoduiPendingTargetIndices?: number[]

    /** 推诚（谋黄权）：本回合的记录回合序号 */
    tuichengTurn?: number
    /** 推诚：本回合交给各角色的牌 id（键为角色下标） */
    tuichengGiven?: Record<string, string[]>

    /** 清绝（族荀莳）：本回合体力首次变化已结算的回合序号 */
    qingjueHpTurn?: number
    /** 清绝：萦香不因使用而失去时补发清绝的「每轮限一次」记录（轮序号）。
     *  与下面的 `qingjueHpTurn` 是两套口径（轮 vs 回合），不要合并成一个计数器。 */
    qingjueRound?: number
    /** 清绝：等待选牌/选人时暂存的牌 id 与项数 */
    qingjueCards?: string[]
    qingjueItems?: number

    /** 蛮王（孟获）：置于武将牌上的“蛮” */
    mangCards?: Card[]
    /** 蛮王：尚未被“叛侵”移除的项（默认 [1,2,3,4]） */
    manwangItems?: number[]
    /** 叛侵：本阶段发动过的回合序号（出牌阶段限一次） */
    panqinUsedTurn?: number
    /** 叛侵：本次虚拟【南蛮入侵】已造成的伤害合计与需要达到的“蛮”数 */
    panqinDamage?: number
    panqinManCount?: number

    /** 血途（杨奉）：当前形态是否阳（转换技） */
    yangfengXuetuYang?: boolean
    /** 血途：普通 / 失败形态本阶段已发动的阶段键 */
    yangfengXuetuUsedPhaseKey?: string
    /** 血途（使命成功）：本阶段已发动回复 / 摸牌项的阶段键 */
    yangfengXuetuHealPhaseKey?: string
    yangfengXuetuDrawPhaseKey?: string
    /** 威命：使命结果与已记录角色下标 */
    yangfengWeimingResult?: 'success' | 'failure'
    yangfengWeimingRecorded?: number[]

    /** 观骨（族钟琰）：本回合发动过的回合序号（出牌阶段限一次） */
    guanguUsedTurn?: number
    /** 观骨：当前形态是否阳（转换技） */
    guanguYang?: boolean
    /** 观骨：上次观看的牌数，供啸咏判定 */
    guanguViewedCount?: number
    /** 观骨：等待使用的那张牌来自哪里 / 牌 id */
    guanguCardId?: string
    /** 观骨：阴半观看的手牌属于哪名角色 */
    zhongyan_zu_guangu_sourceIndex?: number
    /** 观骨：牌是从牌堆顶取走的（使用失败要放回） */
    guanguFromDeck?: boolean

    /** 啸咏（族钟琰）：本回合已触发/占用“首次使用”的牌名字数（每个字数每回合只算一次） */
    xiaoyongLengths?: number[]
    /** 啸咏（族钟琰）：本回合记录所属回合序号（用于跨回合清空上面的字数表） */
    xiaoyongTurn?: number

    /** 笔心（张芝）：洗墨的修改进度 0→3，决定触发时机、摸牌数与每种类别可声明次数 */
    zhangzhi_bixin_stage?: number
    /** 笔心：每种类别整局已声明次数（键为类别字符串；上限 stage<3 为 1，stage>=3 为 3） */
    bixinDeclaredCounts?: Record<string, number>
    /** @deprecated 旧逐轮声明记录（只保留类型兼容历史快照，逻辑已改用 bixinDeclaredCounts） */
    bixinDeclared?: string[]
    /** @deprecated 同上 */
    bixinRound?: number
    /** 笔心：本轮（大回合）已使用过的基本牌牌名（「你本轮使用过的基本牌除外」） */
    bixinUsedBasics?: string[]
    /** 笔心：bixinUsedBasics 所属的轮次号（roundSerial） */
    bixinUsedBasicsRound?: number
    /** 笔心：暂存抽到的类别与等待使用的基本牌 */
    zhangzhi_bixin_category?: string
    zhangzhi_bixin_cardIds?: string[]

    /** 飞白（张芝）：转换技当前形态是否阳 */
    feibaiYang?: boolean
    /** 飞白：最近一次由自己使用的牌花色（供回复加成判定） */
    feibaiLastSuit?: string

    // ── SP郭嘉（先谋 / 论世 / ☆遗计） ──
    /** 先谋：转换技当前形态是否阳（缺省视为阳） */
    guojiaSpXianmouYang?: boolean
    /** 先谋：本回合已经询问过的回合序号 */
    guojiaSpXianmouAskedTurn?: number

    // ── 乱斗池第十一批（族荀淑 / 族荀灌 / 昌豨 / 刘兰芝 / 张翼 / 步骘改版） ──
    /** 神君（族荀淑）：被记为“神君”的手牌 id */
    shenjunCards?: string[]
    /** 神君：已记录过的“神君”牌名 */
    shenjunNames?: string[]
    /** 神君：本阶段结束时已询问过的阶段键（阶段结束时可用） */
    shenjunPhaseKey?: string
    /** 八龙：本回合体力首次变化已结算的回合序号 */
    balongTurn?: number

    /** 遁迹（族荀灌）：本回合首次使用黑色牌已结算的回合序号 */
    dunjiTurn?: number
    /** 遁迹：上次目标下标（云影读取） */
    dunjiTargetIdx?: number
    /** 云影：该角色是荀灌“遁迹”的上次目标（记录荀灌下标） */
    dunjiOwnerIdx?: number
    /** 云影：本回合扣减过体力的回合序号 */
    yunyingHpTurn?: number
    /** 云影：本回合失去过手牌的回合序号 */
    yunyingHandLossTurn?: number

    /** 反侧（昌豨）：本阶段已发动过的阶段键 */
    fancePhase?: string
    /** 反侧：玩家交换后的「效果组 → 条件组」排列（默认 [0,1,2]） */
    fanceConditionPerm?: number[]
    /** 反侧：本阶段已使用过「交换前半句」的阶段键 */
    fanceExchangePhase?: string
    /** 反侧：本阶段最后一次「使用牌」/「获得牌」发生的阶段键（条件组 A 的判定依据） */
    fanceActivityUsedPhase?: string
    fanceActivityGainedPhase?: string

    /** 相赴（刘兰芝）：本轮每项已用记录（轮序号） */
    xiangfuRound?: number
    /** 相赴：本轮已用过的项（1 杀 / 2 酒 / 3 闪 / 4 桃） */
    xiangfuUsed?: number[]
    /** 一心：被“相赴”唯一选择的其他角色下标 */
    yixinTargetIdx?: number

    /** 暮锐（张翼）：已删除的时机项（1 每轮开始 / 2 死亡回合结束 / 3 自己回合开始） */
    muruiDeleted?: number[]
    /** 暮锐：本回合已询问过的时机项（避免同一时机重复询问） */
    muruiAsked?: string
    /** 暮锐：正在等待结算的那张牌 id */
    muruiCardId?: string
    /** 暮锐：本次用牌对应的时机项（1/2/3） */
    muruiSlot?: number
    /** 暮锐：本次用牌是否已造成伤害（防止重复摸牌） */
    muruiDamaged?: boolean
    /** 鏖刃：本轮计数 */
    aorenRound?: number
    /** 鏖刃：本轮已收回次数 */
    aorenCount?: number

    // ── SP孙权 / SP吕蒙 ──
    /** 制衡（SP孙权）：上一个发动阶段键（阶段变了就重置两项各限一次） */
    spZhihengPhase?: string
    /** 制衡：本阶段「弃至」是否已用 */
    spZhihengDown?: boolean
    /** 制衡：本阶段「摸至」是否已用 */
    spZhihengUp?: boolean
    /** 克己（SP吕蒙）：本回合已发动克己的回合序号 */
    kejiSpUsedTurn?: number
    /** 博图（SP吕蒙）：本轮已发动次数与对应的轮号 */
    spBotuUses?: number
    spBotuRound?: number
    /** 揭江（SP吕蒙）：是否已发动 / 发动后「1 改 2」的加成 */
    jiejiangUsed?: boolean
    jiejiangBoost?: number

    // ── 张嶷 / 马伦 / 王濬 ──
    /** 捐往（张嶷）：本阶段已发动的阶段键 */
    juanwangPhase?: string
    /** 矢志（张嶷）：本回合已触发的回合序号 */
    shizhiTurn?: number
    /** 辩眉（马伦）：本阶段已发动阶段键 / 当前连胜连开次数 */
    bianmeiPhase?: string
    bianmeiChain?: number
    /** 营盈（马伦）：因营盈累计摸牌数 / 弃牌数 */
    yingyingDraw?: number
    yingyingDiscard?: number

    // ── 谋马超（铁骑改版）──
    /** 铁骑：本次判色指定的目标下标 */
    machao_mou_tieqi_victimIndex?: number
    /** 铁骑：双方各自展示的那张手牌 id（比较颜色后清空） */
    tieqiSelfCardId?: string
    tieqiFoeCardId?: string

    /** 奇袭（界甘宁）：本阶段已发动过的阶段键（弃黑牌复原后清空） */
    ganningJieQixiPhase?: string

    // ── 乱斗池第十七批（2026-12-09）──

    /** 焰靖（皇甫嵩）：本回合还要跳过的阶段数（judge → end 顺序） */
    yanjingSelfSkip?: number
    /** 焰靖：上述跳过所在的回合序号（只在本回合有效） */
    yanjingSelfSkipTurn?: number
    /** 焰靖：目标下回合要跳过的阶段序号（1 判定 / 2 摸牌 / 3 出牌 / 4 弃牌 / 5 结束） */
    yanjingSkipAt?: number
    /** 焰靖：设定上述跳过时的回合序号（只在其下一次回合生效） */
    yanjingSkipSetTurn?: number

    /** 奋钺（皇甫嵩）：当前是否为阳面（转换技，缺省阳） */
    fenyueYang?: boolean
    /** 奋钺：已经询问过的回合序号（同一回合结束只问一次） */
    fenyueAskedTurn?: number

    /** 连诛（董白）：本阶段已发动过的阶段键（重复流程不改写） */
    lianzhuPhaseKey?: string
    /** 连诛：本回合已作为本技能目标过的角色下标 */
    lianzhuTargets?: number[]
    /** 连诛：本回合上一个目标的选择（1 你摸两张 / 2 其弃两张） */
    lianzhuLastChoice?: number
    /** 连诛：黠慧②允许在回合结束时发动的回合序号 */
    lianzhuFreeTurn?: number
    /** 连诛：重复流程的进度（已交出的牌 id / 当前目标下标 / 是否等待其选择） */
    lianzhuCardId?: string
    lianzhuTargetIndex?: number
    lianzhuAwaitChoice?: boolean

    /** 击虚（谋孟获）：本回合已发动的回合序号 */
    jixuTurn?: number
    /** 击虚：选定的伤害牌 / 目标下标 / 用于交换的自己的牌 */
    jixuCardId?: string
    jixuTargetIndex?: number
    jixuSwapCardId?: string
    /** 击虚：本次以此法使用的伤害牌 id 与是否已造成过伤害 */
    jixuDamageCardId?: string
    jixuDamageDone?: boolean
    /** 击虚：待逐张结算「视为使用【决斗】」的牌 id 队列 */
    jixuDuelCards?: string[]

    /** 再砺（谋孟获）：本回合已发动的回合序号 */
    zailiTurn?: number

    /** 叛探（高定）：本阶段已发动过的阶段键 */
    pantanPhaseKey?: string
    /** 叛探：本次叛探的牌 id 与目标下标（结算时比对牌名） */
    pantanCardId?: string
    pantanTargetIndex?: number
    /** 蛮异（高定）：背水后不能变更至的势力 */
    gaodingNoRevert?: string
    /** 蛮异：本回合开始时的势力（回合开始时记录） */
    gaodingTurnStartKingdom?: string
    /** 蛮异：本回合已发动的回合序号 */
    manyiTurn?: number

    /** 勤慎（孙资刘放）：本回合已发动的回合序号 */
    qinshenTurn?: number
    /** 伪谠（孙资刘放）：已经询问过的回合序号（同一角色的结束阶段只问一次） */
    weidangAskedTurn?: number
    /** 破虏（孙坚 / 界孙坚）：此前发动次数 */
    poluCount?: number

    /** 斗阵（李异谢旌）：当前是否为阳面（转换技，缺省阳） */
    douzhenYang?: boolean
    /** 斗阵：本回合是否为李异谢旌的回合（「你的回合内」才生效，回合结束清除） */
    douzhenActive?: boolean

    /** 奋音（留赞）：本回合已计入的花色、所属回合序号 */
    fenyinSuits?: string[]
    fenyinTurn?: number
    /** 力激（留赞）：本阶段已发动次数与阶段键 */
    lijiPhaseKey?: string
    lijiCount?: number

    /** 狷狭（杨仪）：待依次结算的虚拟锦囊牌名队列与目标下标 */
    xiaanQueue?: string[]
    xiaanTargetIndex?: number
    /** 狷狭：本轮已实际结算的锦囊张数（结算完记成目标的欠账） */
    xiaanUsedCount?: number
    /** 狷狭：被欠账的角色还欠杨仪几张【杀】，以及债主下标（记在被欠账的角色身上） */
    xiaanDebt?: number
    xiaanDebtOwnerIndex?: number
    /** 狷狭：本结束阶段还要依次视为使用的【杀】数与目标（债主）下标 */
    xiaanSlashLeft?: number
    xiaanSlashOwnerIndex?: number

    /** 定措（杨仪）：本回合已发动的回合序号 */
    dingcuoTurn?: number

    /** 摧锋（闪黄忠）：本次摧锋选定的伤害牌名 */
    cuifengPick?: string
    /** 登难（闪黄忠）：本次登难选定的锦囊名 */
    dennanPick?: string
    /** 登难（闪黄忠）：指定过的目标下标，以及其中已受过伤害的 */
    dennanTargets?: number[]
    dennanHit?: number[]
    /** 积善（闪刘备）：本回合是否已替人挡过伤害 / 挡过的人 / 本回合是否已回血 */
    jishanTurn?: number
    jishanSaved?: number[]
    jishanHealTurn?: number
    /** 飏驹（闪马超）：本回合已对其他角色使用牌的张数（用于距离 -1），以及记账的回合序号 */
    yangjuUsed?: number
    yangjuTurn?: number

    // ── 第十八批闪将（2026-12-10）──
    /** 辟奇（闪邓艾）：本阶段已发动的阶段键 / 本阶段已选择过的目标 / 已发动次数 */
    piqiPhaseKey?: string
    piqiTargets?: number[]
    piqiCount?: number
    /** 辟奇：本回合允许「【闪】当【无懈可击】」的角色座位（到本回合结束） */
    piqiNegateTurn?: number
    piqiNegateSeats?: number[]
    /** 辟奇：本次顺手牵羊的牌 id、是否等待无懈窗口、以此法打出过【闪】的角色 */
    piqiTrickCardId?: string
    piqiPending?: boolean
    piqiResponder?: number
    /** 骤临（闪邓艾）：回合开始时「在攻击范围内」的角色座位，以及记账的回合序号 */
    zhuolinTurn?: number
    zhuolinInRange?: number[]

    /** 乘流（闪王濬）：本回合已选择过的角色 / 本回合已发动的回合序号 */
    chengliuChosen?: number[]
    chengliuTurn?: number
    /** 乘流：正在结算的目标下标与是否等待其选择 */
    chengliuTargetIndex?: number
    chengliuPending?: boolean
    /** 舰楼（闪王濬）：本回合已获取过的装备副类别 / 本回合已获取次数 */
    jianlouSubtypes?: string[]
    jianlouTurn?: number
    jianlouCount?: number

    /** 坐瞻（闪诸葛诞）：坐瞻角色座位（含自己）/ 提供的攻击范围加值 */
    zuozhanSeats?: number[]
    zuozhanRange?: number
    /** 阑干（闪诸葛诞）：已因阑干减少的攻击范围 */
    langanPenalty?: number

    /** 济乡（闪甄姬）：本回合已代打过的牌名，以及记账的回合序号 */
    jixiangNames?: string[]
    jixiangTurn?: number
    /** 称贤（闪甄姬）：本阶段已发动次数 / 阶段键 / 本回合已用过的锦囊名 */
    chengxianPhaseKey?: string
    chengxianCount?: number
    chengxianBonus?: number
    chengxianUsedNames?: string[]

    /** 偏宠（闪郭照）：本回合已发动的回合序号 / 阶段键 / 本阶段初的区域与弃牌堆快照 */
    pianchongTurn?: number
    pianchongPhaseKey?: string
    pianchongPhaseIds?: string[]
    pianchongDiscardIds?: string[]
    /** 偏宠：本次判定后应摸的红/黑牌数，以及续接阶段 */
    pianchongRed?: number
    pianchongBlack?: number
    pianchongResume?: string
    /** 尊位（闪郭照）：本阶段已发动的阶段键 / 已移除的选项 */
    zunweiPhaseKey?: string
    zunweiRemoved?: number[]

    // ── 第十九批（2026-12-12）──
    /** 果毅（SP罗宪）：本回合失去过的牌类型 / 记账的回合序号 / 已询问的回合序号 */
    guoyiLostKinds?: string[]
    guoyiLostTurn?: number
    guoyiAskTurn?: number
    /** 辖命（刘辩）：出牌阶段开始 / 结束是否已问过（键为「回合序号:start|end」） */
    xiamingStartTurn?: string
    xiamingEndTurn?: string

    // ── 第二十一批（2026-12-13）──
    /** 镇军（界于禁）：本回合结束阶段待结算的「其摸X张牌」目标 */
    zhenjunEndDraws?: { index: number; count: number }[]
    /** 溃诛（界孙亮）：本阶段因不使用而进入弃牌堆的牌数（累计值）与已对账值 */
    kuizhuLostCount?: number
    kuizhuCheckedCount?: number
    /** 溃诛：伤害分支还可以选择的角色数 */
    kuizhuRemaining?: number
    /** 溃诛：伤害分支本次已点过的角色（「至多等量名角色各 1 点」，不能连点同一人） */
    kuizhuHitIndices?: number[]
    /** 去疾（司马朗）：已发动的出牌阶段键 */
    qujiPhaseKey?: string
    /** 去疾：还可以令其回复体力的角色数 */
    qujiRemaining?: number
    /** 备诛（孙峻）：记账的回合序号 / 本回合受到伤害值 / 弃置牌数 / 摸牌数 */
    beizhuTurn?: number
    beizhuDamage?: number
    beizhuDiscarded?: number
    beizhuDrawn?: number
    /** 备诛：本回合的选项排列（0/2 = 受到伤害、1 = 弃置、2 = 摸牌 的下标） */
    beizhuPlan?: number[]
    /** 备诛：本回合交换选项已询问过的回合序号 */
    beizhuSwapTurn?: number
    /** 神速（SP夏侯渊）：本轮已询问的轮次号（优先 roundState.roundNumber）/ 待执行的额外回合标记 / 额外回合的回合序号 */
    shensuUsedRound?: number
    shensuPending?: boolean
    shensuTurn?: number
    /** 神速：额外回合内使用牌无距离限制 */
    shensuNoRange?: boolean
    /** 神速：旧回合结束时询问的去重字段（改为每轮开始后不再使用，保留兼容旧存档） */
    shensuAskedTurn?: number
    /** 象阵（花鬘）：本张【南蛮入侵】已触发过②的牌 id */
    xiangzhenNamanIds?: string[]
    /** 芳踪（花鬘）：因嬉战弃牌而失效的回合序号 */
    fangzongOffTurn?: number
    /** 嬉战（花鬘）：已询问过的其他角色回合序号 */
    xizhanTurn?: number
    /** 剿狄（谋公孙瓒）：已按攻击范围比较加过伤害的【杀】牌 id */
    jiaodiSlashIds?: string[]
    /** 剿狄（谋公孙瓒）：上述【杀】原始（唯一）目标的下标 —— +1 只算这一位 */
    jiaodiOriginalIndex?: number
    /** 剿狄（谋公孙瓒）：追加目标恢复用牌时临时放行目标数上限 */
    jiaodiExtraAllowed?: boolean
    /** 保京（谋公孙瓒）：被调整的攻击范围增减值 / 施加者座位 / 失效的回合序号 */
    baojingMod?: number
    baojingOwner?: number
    baojingExpireTurn?: number
    /** 保京：已发动的出牌阶段键 */
    baojingPhaseKey?: string

    // ── 宝物牌（2026-12-12）──
    /** 定澜夜明珠：本回合是否已经因弃置摸过牌（记回合序号） */
    dinglanTurn?: number
    /** 木牛流马：本阶段是否已扣置过（记阶段键） */
    muniuPhaseKey?: string
    /** 照骨镜：本出牌阶段是否已问过（键为「回合序号:出牌阶段序号」） */
    zhaoguPhaseKey?: string

    // ── 董昭（2026-12-15）──
    /** 迎驾：本回合使用过的锦囊牌名及张数（`dongzhaoTrickTurn` 变号即重算） */
    dongzhaoTrickUses?: Record<string, number>
    /** 迎驾：上述记录的回合序号 */
    dongzhaoTrickTurn?: number
    /** 迎驾：限定技是否已发动 */
    yingjiaUsed?: boolean
    /** 迎驾：本回合是否已经问过（避免读档 / 重进后重复询问） */
    yingjiaLastTurn?: number

    // ── 管辂（2026-12-15）──
    /** 稽疑：本次发动收集到的拼点牌（双方各一张，复制件） */
    guanluJiyiCards?: Card[]
    /** 稽疑：本次发动是否还在拼点循环中 */
    guanluJiyiActive?: boolean
    /** 稽疑：最后一轮拼点的赢家（索引） */
    guanluJiyiLastWinnerIndex?: number
    /** 稽疑：组合时选定的「效果」拼点牌 id */
    guanluJiyiEffectCardId?: string
    /** 稽疑：闪电判定已组出的花色 */
    guanluJiyiJudgeSuit?: CardSuit

    // ── 2026-12-21 第三批（吉平 / 数张梁 / 王荣 / 数曹冲 / 闪孙坚）──
    /** 指誓（吉平）：“指”标记数量 */
    zhishiMarks?: number
    /** 丰姿（王荣）：本阶段已发动过的阶段键 */
    wangrongFengziPhaseKey?: string
    /** 丰姿（王荣）：本次用牌结算后需额外结算一次的牌 id */
    fengziExtraCardId?: string
    /** 吉占（王荣）：本次摸牌阶段已展示、尚未获得的牌 */
    wangrongJizhanCards?: Card[]
    /** 吉占：已展示牌的点数和 */
    wangrongJizhanSum?: number
    /** 称象（数曹冲）：出牌阶段主动项已发动过的阶段键 */
    chengxiangActivePhaseKey?: string
    /** 绝烈（闪孙坚）：本次发动绝烈的【杀】牌 id */
    juelieUsedCardId?: string
    /** 绝烈：因牌型小于你而伤害 +1 的目标下标 */
    juelieBonusTargets?: number[]

    // ── 2026-12-21 第四批（王凌 / 辛宪英）──
    /** 秘备（王凌）：本阶段已发动过的阶段键（获胜时清除视为未发动） */
    mibeiUsedPhaseKey?: string
    /** 诫节（辛宪英）：生效对象下标 */
    jiejiTargetIdx?: number
    /** 诫节：'deal' 造成伤害后其弃两张 / 'take' 受到伤害后其摸两张 */
    jiejiMode?: 'deal' | 'take'
    /** 诫节：生效的回合序号（到你的下个回合开始失效） */
    jiejiCastTurn?: number

    // ── 2026-12-25 界曹节 / SP孙鲁育 / 陈泰 / 董予安 / 刘兰芝相赴 ──
    /** 守玺（界曹节）：本回合已发动过的回合序号 */
    caojieJieShouxiUsedTurn?: number
    /** 守玺：正在等待结算的伤害牌 id */
    caojieJieShouxiCardId?: string
    /** 守玺：该伤害牌本回合实际对你造成过伤害 */
    caojieJieShouxiDamaged?: boolean
    /** 惠民（界曹节）：本阶段已发动过的阶段键 */
    caojieJieHuiminUsedPhase?: string
    /** 惠民：手牌上限加成（至你的下个回合开始） */
    caojieJieHuiminBonus?: number
    /** ☆止息（SP孙鲁育通过魅步授予）：生效阶段的阶段键 */
    sunluyuSpZhixiPhaseKey?: string
    /** ☆止息：授予者（SP孙鲁育）下标 */
    sunluyuSpZhixiOwnerIndex?: number
    /** ☆止息：发动魅步时弃置的牌的花色 */
    sunluyuSpZhixiSuit?: CardSuit
    /** 穆穆（SP孙鲁育）：本阶段已发动过的阶段键 */
    sunluyuSpMumuPhaseKey?: string
    /** 救陷（陈泰）：本阶段已发动过的阶段键 */
    chentaiJiuxianUsedPhase?: string
    /** 救陷：本次视为使用的【决斗】牌 id */
    chentaiJiuxianDuelCardId?: string
    /** 救陷：本次【决斗】的目标下标 */
    chentaiJiuxianDuelTargetIndex?: number
    /** 沉勇（陈泰）：本结束阶段已询问过的阶段键 */
    chentaiChenyongAskedPhase?: string
    /** 泽光（董予安）：本回合已发动过的回合序号 */
    dongyuanZeguangUsedTurn?: number
    /** 泽光：正在等待结算的伤害牌 id */
    dongyuanZeguangCardId?: string
    /** 泽光：本次重铸后摸到的牌 id（造成伤害后可交给一名角色） */
    dongyuanZeguangRecastIds?: string[]
    /** 承恩（董予安）：本回合结束时已询问过的回合序号 */
    dongyuanChengenAskedTurn?: number
    /** 相赴（刘兰芝）：本回合已发动过的回合序号（每回合每项限一次） */
    xiangfuTurn?: number

    // ── 张昌蒲（严教 / 省身） ──
    /** 严教（张昌蒲）：本回合已发动过的回合序号 */
    zhangchangpuYanjiaoTurn?: number
    /** 省身（张昌蒲）：下一次严教额外亮出的牌数 */
    zhangchangpuYanjiaoBonus?: number
    /** 严教：本回合因未分组牌数大于 1 造成的手牌上限 -1 */
    zhangchangpuTurnPenalty?: number

    // ── 谋马谡（呈策 / 心战） ──
    /** 呈策（谋马谡）：当前正在处理的两张牌堆顶牌 */
    mashuMouChengceTop?: Card[]
    /** 心战（谋马谡）：本回合首次【杀】的回合序号 */
    mashuMouXinzhanSlashTurn?: number
    /** 心战（谋马谡）：本回合首次普通锦囊的回合序号 */
    mashuMouXinzhanTrickTurn?: number
    /** 呈策：令目标获得心战到期的轮次 */
    mashuMouXinzhanRound?: number
    /** 呈策：本轮随机三张非伤害手牌视为【杀】的牌 id */
    mashuMouSlashCardIds?: string[]
    /** 呈策：上述视为【杀】的到期轮次 */
    mashuMouSlashRound?: number

    // ── 谋黄月英（理贤 / 并才） ──
    /** 理贤（谋黄月英）：并才已经添加过的锦囊牌名 */
    huangyueyingMouLixianNames?: string[]
    /** 理贤：已经以此法使用过的不同锦囊牌名 */
    huangyueyingMouLixianUsedNames?: string[]
    /** 理贤：本回合已询问过结束阶段发动的回合序号 */
    huangyueyingMouLixianEndTurn?: number
    /** 理贤：本回合已询问过准备阶段发动的回合序号 */
    huangyueyingMouLixianPrepTurn?: number
    /** 并才：本回合已处理过第一张基本牌的回合序号 */
    huangyueyingMouBingcaiTurn?: number

    // ── 张特（诳城 / 量资 / 缮垣） ──
    /** 诳城（张特）：令来源本阶段不能再发动诳城的阶段键 */
    zhangteKuangchengPhaseKey?: string
    /** 诳城：本阶段已封锁的伤害来源下标 */
    zhangteKuangchengBlockedIndices?: number[]
    /** 量资（张特）：本阶段已发动过的阶段键 */
    zhangteLiangziPhaseKey?: string
    /** 缮垣（张特）：本回合已用来发动过「两张手牌当顺手牵羊」的花色 */
    zhangteShanyuanSuitTurn?: number
    zhangteShanyuanUsedSuits?: string[]

    // ── 谋庞统（寅谋 / 宏策） ──
    /** 寅谋（谋庞统）：转换技当前形态，true=阳，false=阴，未初始化按阳 */
    pangtongMouYinmouYang?: boolean
    /** 寅谋：游戏开始时已经询问过阴阳选择 */
    pangtongMouYinmouInitAsked?: boolean
    /** 寅谋：本回合已询问过回合结束发动的回合序号 */
    pangtongMouYinmouAskedTurn?: number
    /** 寅谋：本回合失去过的手牌数统计 */
    pangtongMouLostHandTurn?: number
    pangtongMouLostHandCount?: number
    /** 宏策（谋庞统）：首轮选择的选项，确定后此技能改为出牌阶段限一次 */
    pangtongMouHongceMode?: 1 | 2 | 3
    /** 宏策：本阶段已发动过主动效果的阶段键 */
    pangtongMouHongcePhaseKey?: string

    // ── 王越（试锋 / 剑道） ──
    /** 试锋①：本回合已对伤害牌使用者视为使用【决斗】的回合序号 */
    wangyueShifengDuelTurn?: number
    /** 试锋②：本回合已获得【决斗】并改目标的回合序号 */
    wangyueShifengRetargetTurn?: number
    /** 剑道③：因【决斗】造成伤害后，下一张【杀】等待目标抉择 */
    wangyueJiandaoSlashReady?: boolean
    /** 剑道④：本局游戏累计造成伤害次数 */
    wangyueDamageDealtCount?: number
    /** 剑道④：本局游戏【杀】造成的伤害加成 */
    wangyueSlashDamageBonus?: number

    /** 散文：本回合发动过的回合序号 */
    wangcanSanwenTurn?: number

    // ── 蹋顿（乱战） ──
    /** 乱战（蹋顿）：持有的“乱战”标记数 */
    luanzhanMarks?: number

    // ── 杨修（鸡肋）/ 严白虎（雉盗） ──
    /** 鸡肋（杨修）：此处声明的牌类别手牌暂时不能使用、打出、弃置 */
    jileiCategory?: CardCategory
    /** 雉盗（严白虎）：本出牌阶段已触发过的阶段键 */
    yanbaihuZhidaoPhase?: string

    // ── 诸葛诞（功獒 / 举义 / 威重） ──
    /** 功獒（诸葛诞）：已经因首次进入濒死触发过功獒的其他角色下标 */
    zhugedanGongaoSeats?: number[]

    // ── 傅肜（益烈 / 断拒） ──
    /** 益烈（傅肜）：当前等待结算的虚拟【杀】id */
    futongYilieSlashId?: string
    /** 断拒（傅肜）：本回合已发动过的回合序号 */
    futongDuanjuTurn?: number

    // ── 谋黄盖（烈计 / 趋舟） ──
    /** 烈计（谋黄盖）：当前手牌伤害牌加成的回合序号 */
    huanggaiMouLiejiTurn?: number
    /** 烈计：手牌牌 id -> 本回合造成的伤害加成（可叠加） */
    huanggaiMouLiejiBonus?: Record<string, number>
    /** 趋舟（谋黄盖）：本阶段已发动过的阶段键 */
    huanggaiMouQuzhouPhaseKey?: string

    // ── 李肃（馈珠） ──
    /** 馈珠（李肃）：本阶段已询问过的阶段键 */
    lisuKuizhuPhaseKey?: string

    // ── 刘宏（鬻爵 / 执笏 / 图兴） ──
    /** 鬻爵（刘宏）：本阶段已发动过的阶段键 */
    liuhongYujuePhaseKey?: string
    /** 执笏（刘宏授予）：由哪名刘宏授予，用于其下回合开始时到期 */
    liuhongZhihuGrantedBy?: number
    /** 执笏：当前回合已摸牌的回合序号与次数（每回合限两次） */
    liuhongZhihuDrawTurn?: number
    liuhongZhihuDrawCount?: number
    /** 图兴（刘宏）：所有装备栏均已废除后的减上限与伤害+1 已结算 */
    liuhongTuxingAllDone?: boolean

    // ── 张宝（授符 / 咒缚） ──
    /** 授符（张宝）：本阶段已发动过的阶段键 */
    zhangbaoShoufuPhaseKey?: string
    /** 授符：置于该角色武将牌上的“箓” */
    zhangbaoLuCard?: Card

    // ── 夏侯霸（毁驾 / 托心） ──
    /** 毁驾（夏侯霸）：本阶段已发动过的阶段键 */
    xiahoubaHuijiaPhaseKey?: string
    /** 毁驾：当前等待结算的虚拟【杀】id 与弃置装备是否为自己所有 */
    xiahoubaHuijiaSlashId?: string
    xiahoubaHuijiaOwnEquip?: boolean
    /** 托心（夏侯霸）：生效回合序号与受益角色下标 */
    xiahoubaTuoxinTurn?: number
    xiahoubaTuoxinTargetIndex?: number

    // ── 祖逖（积谷 / 铸兵） ──
    /** 积谷（祖逖）：之后每个出牌阶段的出杀次数累加加成 */
    zutiJiguSlashBonus?: number
    /** 积谷：最近一个使用【杀】的回合序号 */
    zutiJiguSlashTurn?: number
    /** 铸兵（祖逖）：本阶段已发动过的阶段键 */
    zutiZhubingPhaseKey?: string

    // ── 卢植（克坚 / 溃蟒） ──
    /** 克坚（卢植）：本回合已发动过的回合序号 */
    luzhiLuKejianTurn?: number
    /** 克坚：上一张使用牌的目标下标 */
    luzhiLuLastTargets?: number[]
    /** 溃蟒（卢植）：对其造成过伤害的角色下标 */
    luzhiLuDamagedIndices?: number[]

    // ── 夏侯徽（宜室 / 识度 / 追德） ──
    /** 宜室（夏侯徽）：本阶段已发动过的阶段键 */
    xiahouhuiYishiPhaseKey?: string
    /** 宜室：本回合以此法摸到的红牌 id（不计入手牌上限，回合结束清理） */
    xiahouhuiYishiNoHandLimitIds?: string[]

    // ── SP郭淮（精策） ──
    /** 精策（SP郭淮）：已触发额外阶段的回合序号（防止重入） */
    guohuaiSpJingceTurn?: number
    /** 精策：本回合使用过的牌的花色集合 */
    guohuaiSpUsedSuits?: string[]

    // ── 韩馥（节应 / 危迫） ──
    /** 节应（韩馥）：目标下回合开始时激活 */
    hanfuJieyingPending?: boolean
    /** 节应：生效的回合序号（目标自己的下回合） */
    hanfuJieyingActiveTurn?: number
    /** 节应：目标造成伤害后本回合不能再使用牌的回合序号 */
    hanfuJieyingNoUseTurn?: number
    /** 节应：本阶段已询问过的结束阶段键 */
    hanfuJieyingEndPhaseKey?: string
    /** 危迫（韩馥）：失效直到你的下回合开始 */
    hanfuWeipoDisabled?: boolean
    /** 危迫：等待结算的牌记录（指定目标后摸牌时的手牌数基线） */
    hanfuWeipoRecords?: Array<{ cardId: string; userIndex: number; handCount: number }>
    // 严峻：潮汐阴阳状态（缺省阳）与准备阶段防重入键
    yanjunChaoxiYang?: boolean
    yanjunChaoxiPrepKey?: string
    // 闪周瑜：劫火 / 香饵 / 灭虢
    zhouyuShanJiehuoAskedTurn?: number
    zhouyuShanJiehuoActive?: boolean
    zhouyuShanJiehuoResolvedAttackerIndex?: number
    zhouyuShanXiangerPhaseKey?: string
    zhouyuShanXiangerOwner?: number
    zhouyuShanXiangerActive?: boolean
    zhouyuShanMieguoAskedTurn?: number
    zhouyuShanMieguoDone?: boolean
    zhouyuShanMieguoPendingExtra?: boolean
    zhouyuShanMieguoForbidden?: number[]
    zhouyuShanMieguoExtraActive?: boolean
    zhouyuShanMieguoCardUsed?: boolean

    // 星董允：弼士 / 正听
    dongyunXingBishiRound?: number
    dongyunXingBishiPendingExtra?: boolean
    dongyunXingBishiExtraOwner?: number
    dongyunXingBishiExtraActive?: boolean
    dongyunXingBishiExtraFirst?: boolean
    dongyunXingZhengtingKey?: string
    // 星黄忠：势敌（当前是否为自己回合）
    huangzhongXingOwnTurn?: boolean
    // 谋张让：赂存 / 蜕生
    zhangrangMouLucunRound?: number
    zhangrangMouLucunUsed?: string[]
    zhangrangMouLucunHistory?: string[]
    zhangrangMouTuishengUsed?: boolean

    // 段煨：狼灭
    duanweiUsedPhaseKey?: string
    duanweiUsedKinds?: Record<string, number>
    duanweiDamageTurn?: number
    duanweiDamageAmount?: number
    duanweiLangmieActionKey?: string
    duanweiLangmieEndTurn?: number
    // SP张春华：绝情（普通态 / 锁定态）
    zhangchunhuaSpJueqingMode?: string
    zhangchunhuaSpJueqingActive?: boolean

    // SP曹真：司敌
    caozhenSpSidiGameStartDone?: boolean
    caozhenSpSidiEndPhaseTurn?: number
    caozhenSpSidiAskActionKey?: string
    caozhenSpSidiBanColor?: 'red' | 'black'
    caozhenSpSidiBanOwnerIndex?: number
    caozhenSpSidiBanPhaseKey?: string
    caozhenSpSidiSlashPhaseKey?: string
    caozhenSpSidiTrickPhaseKey?: string
    caozhenSpSidiSlashCardId?: string
    caozhenSpSidiSlashResumeKey?: string

    // 界于禁：镇军（结束阶段触发记账）
    zhenjunEndTurn?: number
    zhenjunPrepareTurn?: number

    // 刘伶：酾醉 / 啸野
    liulingShizuiTurn?: number
    liulingWineTurn?: number
    liulingXiaoyeAskedTurn?: number
    liulingShizuiClubPending?: Array<{ cardId: string; turn: number }>
    // 袁涣：取书 / 厉名
    yuanhuanQushuPhaseKey?: string
    yuanhuanQushuTurnSerial?: number
    yuanhuanQushuActionPhaseSerial?: number
    yuanhuanQushuTurn?: number
    yuanhuanQushuDiscardIds?: string[]
    yuanhuanQushuAskedDiscardTurn?: number
    yuanhuanLimingTurn?: number
    yuanhuanLimingPenalty?: number
    yuanhuanLimingExemptNames?: string[]
    // 傅佥：破降 / 绝勇
    fuqianPojianPhaseKey?: string
    fuqianPojianDrawIds?: string[]
    fuqianPojianDrawTurn?: number
    fuqianJueCards?: Card[]
    fuqianJueOwnerIndices?: number[]
    fuqianJueyongEndTurn?: number
    fuqianJueyongResolving?: boolean
    // 杨芷：怀霜 / 婉嫕
    yangzhiHuaishuangTurn?: number
    yangzhiWanyiAskedTurn?: number
    yangzhiWanyiActive?: boolean
    yangzhiWanyiOwnerIndex?: number
    yangzhiWanyiTargetIndex?: number
    yangzhiRevealedCardIds?: string[]
    // 万年公主：枕戈 / 兴汉
    wannianZhengeRange?: number
    wannianFirstSlashTurn?: number
    wannianFirstSlashCardId?: string
    // 神姜维：天任 / 九伐 / 平襄
    tianrenMarks?: number
    tianrenDiscardIds?: string[]
    shenjiangweiJiufaNames?: string[]
    shenjiangweiJiufaRevealed?: Card[]
    shenjiangweiHandLimitMaxHp?: boolean
    // 界周仓：忠勇（本回合已因此获得牌的角色不再成为交牌目标）
    zhongyongJieGainTurn?: number
    // 夏侯尚：问锋（有【杀】时本阶段选择“否”的角色，持续本阶段）
    xiahoushangWenfengPhaseKey?: string
    xiahoushangWenfengNoTargets?: number[]

    // 谋许攸：谟猷 / 恃傲
    xuyouMouMouyouTurn?: number
    xuyouMouMouyouCount?: number
    xuyouMouMouyouNoRangeTurn?: number
    xuyouMouMouyouFreeBasicTurn?: number
    xuyouMouMouyouUnavTrickTurn?: number
    xuyouMouShiaoTurn?: number
    xuyouMouShiaoDelta?: number
    // 谋董昭：顺机 / 移势
    dongzhaoMouShunjiRound?: number
    dongzhaoMouShunjiUsed?: number[]
    dongzhaoMouShunjiLostNames?: string[]
    dongzhaoMouYishiPhaseKey?: string
    dongzhaoMouYishiSuit?: string
    dongzhaoMouYishiMarkTurn?: number
    dongzhaoMouYishiMarkSeat?: number
    // 郭图：趋势 / 诿解
    guotuQushiPhaseKey?: string
    guotuQushiCard?: Card
    guotuQushiOwnerIndex?: number
    guotuQushiEndTurn?: number
    guotuUsedTurn?: number
    guotuUsedCategories?: string[]
    guotuUsedTargetCount?: number
    guotuWeijieTurn?: number
    guotuWeijiePhaseKey?: string
    // 逄纪：愎果 / 斗誉
    pangjiBiguoActiveTurn?: number
    pangjiBiguoBanTurn?: number
    pangjiBiguoBanCategories?: string[]
    // 谋田丰：执谏 / 效竭
    tianfengMouZhijianTurn?: number
    tianfengMouZhijianCount?: number
    tianfengMouZhijianPhaseKey?: string
    tianfengMouZhijianRepeatIdx?: number
    tianfengMouZhijianWatchActive?: boolean
    tianfengMouZhijianWatchOwnerIdx?: number
    tianfengMouZhijianWatchTurn?: number
    tianfengMouLastNormalTrick?: string
}

/** 回合的六个阶段（秘会的阶段分摊以此为准） */
export type TurnPlanPhase = 'prep' | 'judge' | 'draw' | 'action' | 'discard' | 'end'

/**
 * 武将对局实例：由核心字段、各版本武将的状态位与通用标记组合而成。
 * 拆分与排序只为可读性，字段集合与原单接口完全一致。
 */
export interface GeneralInstance extends GeneralCoreState, GeneralClassicMarks, GeneralBalanceMarks, GeneralBalanceExtMarks, GeneralBrawlMarks, GeneralCommonMarks {}


