/**
 * 客户端视图与协议：GeneralClientView / GameStateClientView、响应类型、待响应上下文、
 * 特效与日志条目、客户端意图（`Intent*`：本地对局里玩家这一步要做什么，由 dispatch 消费）。
 */
import { ActionUnitType, CardCategory, CardSuit, EquipSlot, Faction, GameMode, GamePhase, SeatRole, TurnPhase, type Card, type EquipZone } from './cards'
import type { BloodyBattleClientView, BloodyDraftClientView, DeployState, FourDraftState, GameVariant, GeneralPoolVersion, GeneralPickState, LandlordPickState, NegateWindowClientView, PairPickState, RoundState } from './state'

export interface GeneralClientView {
    generalId: string
    /** 当前势力（含变更势力的结果），界面据此判断势力技是否可用 */
    kingdom?: 'wei' | 'shu' | 'wu' | 'qun'
    faction: Faction
    seatRole: SeatRole
    hp: number
    maxHp: number
    handCount: number
    hand?: Card[]
    /** 因技能公开亮出、所有角色可见的手牌（火攻等，UI 直接展示） */
    revealedCards?: Card[]
    equip: EquipZone
    judgeZone: Card[]
    alive: boolean
    hasActed: boolean
    awakened: boolean
    /** 忠义（关羽）：武将牌上的“忠义”牌 */
    zhongyiCards?: Card[]
    /** 集军（张梁）：武将牌上的“方” */
    zhangliangFang?: Card[]
    skillsUsedThisTurn?: string[]
    usedLimitedSkills?: string[]
    /** 强易（斗地主）：已发动过的目标座位（按目标各限一次，UI 判断可否再发动） */
    qiangyiUsedSeats?: number[]
    /** 述志（界曹操）：被修改为限定技的技能 ID（UI 展示用） */
    shuzhiLimited?: string
    /** 本回合【杀】可指定的目标数加成（UI 选择目标用） */
    extraSlashTargets?: number
    chained: boolean
    wineDrunk: boolean
    /** 酒的加成已绑定到的那张【杀】的本回合序号（UI 标记用） */
    wineBonusAttackNo?: number
    /** 置于武将牌上的牌（UI 展示用） */
    generalPile?: Card[]
    /** 箜声（周妃）：武将牌上的牌尚未在结束阶段结算（UI 标记用） */
    kongshengActive?: boolean
    /** 屯储（李丰）：武将牌上的“粮”数量（UI 标记用） */
    liangCards?: number
    /** 已废除的装备栏（UI 展示用） */
    abolishedSlots?: EquipSlot[]
    /** 智迟（陈宫）：当前回合【杀】与普通锦囊牌对其无效（UI 标记用） */
    zhichiImmune?: boolean
    /** 拒战（严颜）：true/undefined=阳，false=阴（UI 标记用） */
    juzhanYang?: boolean
    /** 奋钺（皇甫嵩）：true/undefined=阳，false=阴（UI 标记用） */
    fenyueYang?: boolean
    /** 斗阵（李异谢旌）：true/undefined=阳，false=阴（UI 标记用） */
    douzhenYang?: boolean
    /** 评骘（庞宏）：true/undefined=阳，false=阴（UI 标记用） */
    panghongPingzhiYang?: boolean
    /** 其余转换技当前形态（true/undefined=阳，false=阴；审时用 shenshiYin 的阴标记）——武将卡与技能按钮显示阴阳用 */
    tianduYang?: boolean
    longnuYang?: boolean
    chigangYang?: boolean
    jiexuanYang?: boolean
    miaoyanYang?: boolean
    zhangliao_xing_weifeng_yang?: boolean
    luxun_sp_congfeng_yang?: boolean
    shenshiYin?: boolean
    chengwangYang?: boolean
    fuyaoYang?: boolean
    pangtongShenFengliaoYang?: boolean
    guanguYang?: boolean
    feibaiYang?: boolean
    chenzhiQuanShiYang?: boolean
    luxunMouJunmouYang?: boolean
    yangfengXuetuYang?: boolean
    guojiaSpXianmouYang?: boolean
    pangtongMouYinmouYang?: boolean
    /** 觉醒/转化获得的技能 id（UI 技能列表用） */
    acquiredSkills?: string[]
    /** 已失去的技能 id（UI 技能列表用） */
    lostSkills?: string[]
    /** 怀橘（陆绩）：“橘”标记数（UI 展示用） */
    orangeMarks?: number
    /** 袭爵（张虎乐綝）：“爵”标记数（UI 展示用） */
    jueMarks?: number
    /** 翻面状态（UI 展示用） */
    flipped?: boolean
    /** 护甲点数（UI 展示用） */
    armorPoints?: number
    /** 吉平：“指”标记数（UI 武将牌展示用） */
    zhishiMarks?: number
    /** 渐营（界沮授）：本阶段最后使用的牌的花色与点数（UI 技能按钮展示用） */
    lastUsedCard?: { suit: string; value: number }
    /** 本回合造成的伤害值（领戍等时机技的 UI 判断用） */
    damageDealtThisTurn?: number
    /** 本回合受到的伤害值（领戍等时机技的 UI 判断用） */
    damageTakenThisTurn?: number
    /** 武烈：“烈”标记数（UI 展示用） */
    lieMarks?: number
    /** 成略（许攸）：true = 阳 */
    chenglueYang?: boolean
    /** 矫诏（司马懿-竞）：展示的牌与声明的牌名（UI 展示用） */
    jiaozhaoCardId?: string
    jiaozhaoAs?: string
    /** 矫诏（司马懿-竞）：修改等级（UI 按钮解锁用） */
    jiaozhaoUpgrade?: number
    /** 矫诏（界司马懿）：修改一/修改二已发动的大回合号（UI 按钮禁用用） */
    jiaozhaoMod1Round?: number
    jiaozhaoMod2Round?: number
    /** 醇醪（界程普）：本轮以此法使用【酒】需移去的“醇”数量（UI 展示用） */
    chunlaoCost?: number
    /** 珠（李肃）标记数（UI 展示用） */
    pearlMarks?: number
    /** “毒”标记数（UI 展示用）：每个回合结束时弃置全部并失去等量体力 */
    poisonMarks?: number
    /** 志孙权：“志”标记数（UI 展示用） */
    zhiMarks?: number
    /** 谋淳于琼：“抗”标记数（UI 展示用） */
    wankangMarks?: number
    /** 兀突骨：“燃”标记数（UI 展示用） */
    ranshangMarks?: number
    /** 蹋顿：“乱战”标记数（UI 展示用） */
    luanzhanMarks?: number
    /** 神吕布 / SP诸葛亮授予：“暴怒”标记数（UI 展示用） */
    fanxinBaoNu?: number
    /** 夏侯杰：“裂”标记数（UI 展示用） */
    xiahoujieLieMarks?: number
    /** 来莺儿：“沙”标记数（UI 展示用） */
    laiyingerSha?: number
    /** 神貂蝉：“迷朦”可发动次数（UI 展示用） */
    mimengCount?: number
    /** 劫营（神甘宁）：是否持有“营”标记（UI 展示用） */
    yingMark?: boolean
    /** 同协（赵俨）：是否持有“协”标记（UI 展示用） */
    tongxieMarked?: boolean
    /** 宴诛（界孙休）：是否持有“诛”标记（UI 展示用） */
    yanzhuMarked?: boolean
    /** 怀远（羊祜）：仍在手牌中的“绥”数（UI 展示用） */
    huaiyuanSuiMarks?: number
    /** 盈门（界许劭）：“访客”武将牌数（UI 展示用） */
    yingmenVisitors?: number
    /** 点虎（黄权）：“筹进”标记（UI 展示用） */
    choujinMarked?: boolean
    /** 抚悼（丁夫人）：“决裂”标记数（UI 展示用） */
    juelieMarks?: number
    /** 蠹害（星张让）：“蠹”花色标记数（UI 展示用） */
    duhaiMarks?: number
    /** 设伏：“伏兵”牌数（UI 展示用） */
    fubingCount?: number
    /** 伺锋（势曹真）：武将牌上的“伺锋”牌数（UI 展示用） */
    shifengCards?: number
    /** 激峭（孙翊）：武将牌上的“激峭”牌数（UI 展示用） */
    jiqiaoCards?: number
    /** 灵犀（曹宪）：武将牌上的“翼”牌数（UI 展示用） */
    yiCards?: number
    /** 佛宗（笮融）：武将牌上的“佛”牌数（UI 展示用） */
    fozongCards?: number
    /** 忍戒（神司马懿）：“忍”标记数（UI 展示用；极略每发动 1 次移去 1 枚，拜印需 ≥4 枚） */
    renjieMarks?: number
    /** 判定区已废除（雄乱 / 烈誓，UI 展示用） */
    abolishedJudgeZone?: boolean
    /** 废除判定区的技能名（UI 提示用，如「雄乱」「烈誓」） */
    abolishedJudgeZoneSource?: string
    /** 嚣翻（彭羕）：失效的大回合号（UI 按钮禁用用） */
    xiaofanDisabledTurn?: number
    /** 联诛（吴匡）：本回合因联诛无法整理手牌（UI 禁用整理按钮用） */
    wukuangNoArrange?: boolean
    /** 排异（界钟会）：本阶段已发动次数（UI 按钮禁用用） */
    paiyiUsesPhase?: number
    /** 排异（界钟会）：本阶段发动次数上限（UI 按钮禁用用） */
    paiyiLimitPhase?: number
    /** 怀异（界公孙渊）：本阶段已发动次数（UI 按钮禁用用） */
    huaiyiUsesPhase?: number
    /** 怀异（界公孙渊）：本阶段发动次数上限（UI 按钮禁用用） */
    huaiyiLimitPhase?: number
    /** 称象（界曹冲）：下次亮出的牌数加成（UI 展示用） */
    chengxiangBonus?: number
    /** 镇胆（闪赵云）：本轮已使用过的基本牌（UI 展示用） */
    basicUsedThisRound?: string[]
    /** 镇胆（闪赵云）：本轮失效的大回合号（UI 展示用） */
    zhendanDisabledRound?: number
    /** 宽释（阚泽）：施加者座位（UI 展示用） */
    kuanshiSourceIndex?: number
    /** 龙怒（神刘备）：本阶段红色手牌可当火【杀】（转换技阳形态，UI/自对弈用） */
    longnuFirePhase?: boolean
    /** 龙怒（神刘备）：本阶段锦囊牌可当雷【杀】（转换技阴形态） */
    longnuThunderPhase?: boolean
    /** 动虚（族陈泰）：转换技当前形态，true（或缺省）= 阳 */
    dongxuYang?: boolean
    /** 奋剑（族陈泰）：本阶段已使用的比较项 */
    fenjianUsed?: string[]
    /** 奋剑（族陈泰）：本回合攻击范围减值 */
    fenjianRangePenalty?: number
    /** 士则：攻击范围加成 */
    shizeBonus?: number
    /** 善断（周处）：本回合攻击范围基数 */
    shanduanRange?: number
    /** 怀远（羊祜）：攻击范围加值 */
    huaiyuanRange?: number
    /** 革制（族陈群）：本回合只能使用的牌的类别 */
    gezhiLockCategories?: CardCategory[]
    /** 卫境（界周泰）：本视为使用【闪】的回合序号（UI 据此禁掉重复点击） */
    weijingRound?: number
    /** 玄注（陆凯）：转换技当前形态，false = 阴；缺省为阳 */
    xuanzhuYang?: boolean
    /** 玄注（陆凯）：本回合是否已发动（UI 据此禁用响应按钮） */
    xuanzhuUsed?: boolean
    /** 整兵（闪张辽）：本阶段已发动次数（UI 按钮禁用用） */
    zhengbinCount?: number
    /** 整兵：已触发过的选项（sha/dodge/peach_jiu） */
    zhengbinOptions?: string[]
    /** 穷途（闪张郃）：本回合已发动过（UI 无懈窗口按钮禁用用） */
    qiongtuUsed?: boolean
    /** 先著（闪张郃）：本阶段已弃置过的牌的类别（UI 按钮禁用用） */
    xianzhuCategories?: string[]
    /** 镇御（谋朱然）：本轮已发动后是否仍处于失效状态（UI 按钮禁用用） */
    zhenyuDisabled?: boolean
    /** 点盏（族荀采）：本轮已经使用过的花色（UI 技能标注用） */
    dianzhanSuits?: CardSuit[]
    /** 三恇（族荀谌）：本轮已经使用过的牌的类别（UI 技能标注用） */
    sankuangCategories?: CardCategory[]
    /** 恃才（许攸）/ 定叛（步骘）：本回合已经使用过的牌的类别（UI 技能标注用） */
    usedCardCategories?: CardCategory[]
    /** 滔乱（张让）：本局已声明过的牌名、本回合已用过的花色（UI 技能标注用） */
    taoluanNames?: string[]
    taoluanSuitsThisTurn?: CardSuit[]
    /** 拾昔（鲁毓生·族）：本局已记录的花色与牌名（UI 技能标注用） */
    shixiRecords?: { suit: string; name: string }[]
    /** 明典（族陈群）：本轮已重铸过的牌名（UI 技能标注用） */
    mingdianNamesThisRound?: string[]
    /** 尊谏（星诸葛瑾）：本阶段已使用过的花色（UI 技能标注用） */
    zunjianSuitsThisPhase?: CardSuit[]
    /** 渐专（谋曹爽）：本阶段已使用 / 已删除的选项（UI 技能标注用） */
    jianzhuanUsedOptions?: number[]
    jianzhuanRemovedOptions?: number[]
    /** 胆守（界朱然）：本阶段已执行过的选项（UI 技能标注用） */
    danshouItems?: number[]
    /** 忠允（卫瓘）：本回合是否已触发过体力 / 手牌项（UI 技能标注用） */
    zhongyunHpUsed?: boolean
    zhongyunHandUsed?: boolean
    /** 济乡（闪甄姬）：本回合已使用过的牌名（UI 技能标注用） */
    jixiangNamesThisTurn?: string[]
    /** 远虑（势诸葛亮）：本轮已获得过的牌名（UI 技能标注用） */
    yuanlvNamesThisRound?: string[]
    /** 十计（周不易）：本轮已声明过的牌名（UI 技能标注用） */
    shijiNamesThisRound?: string[]
    /** 相赴（柳兰芝）：本回合已发动过的项 1~4（UI 技能标注用） */
    xiangfuUsedThisTurn?: number[]
    /** 舰楼（山王浚）：本回合已获得过的装备副类别（UI 技能标注用） */
    jianlouSubtypesThisTurn?: string[]
    /** 笔心（族张芝）：每种类别整局已声明次数（UI 技能标注用） */
    bixinDeclaredCounts?: Record<string, number>
    /** 笔心（族张芝）：洗墨修改进度 0~3（UI 判断何时可按主动技按钮） */
    bixinStage?: number
    /** 同裳（向宠）：本轮共享装备的伙伴座位（界面据此显示共享的武器 / 宝物按钮） */
    tongshangPartner?: number
    /** 断拒（傅肜）：已发动过的回合序号（UI 判断响应按钮是否可用） */
    futongDuanjuTurn?: number
}

export interface GameStateClientView {
    variant: GameVariant
    phase: GamePhase
    mode?: GameMode
    /** 奇技模式：选将页据此显示奇技候选与确认按钮 */
    oddityMode?: boolean
    /** 本局武将池：斗地主 / 欢乐成双的点将池据此取范围 */
    poolVersion?: GeneralPoolVersion
    /** 牌堆优化开关：界面据此展示强化武器的目标数等规则 */
    weaponEnhance?: boolean
    landlordPick?: LandlordPickState
    landlordHumanSide?: 'landlord' | 'farmers'
    pairPick?: PairPickState
    pairHumanSide?: Faction
    fourDraft?: FourDraftState
    fourHumanSide?: Faction
    bloodyDraft?: BloodyDraftClientView
    bloodyHumanSide?: Faction
    bloodyBattle?: BloodyBattleClientView
    myPlayerId: string
    myFaction: Faction
    pickState?: GeneralPickState
    deployState?: DeployState
    generals: GeneralClientView[]
    deckCount: number
    discardTop?: Card
    discard?: Card[]
    turnPhase: TurnPhase
    activePlayerFaction: Faction
    currentActionUnit?: ActionUnitType
    activeGeneralIndex: number
    /** 当前回合序号；界面用于判断“同一回合内的连续击杀” */
    turnSerial?: number
    /**
     * 当前轮次（每名存活角色各行动一次 +1）。
     * 「每轮限一次」类技能的状态判断必须用它；`roundState.roundNumber` 是行动单元大回合编号，粒度不同。
     */
    roundSerial?: number
    attackUsedThisTurn: number
    /** 本回合使用过的【杀】张数（含「不计入次数限制」的【杀】）；酒的加伤绑定到这个序号 */
    slashUsedThisTurn?: number
    pendingResponse?: PendingResponse
    negateWindow?: NegateWindowClientView
    roundState: RoundState
    harvestPool?: Card[]
    /** 延时拼点：已扣置、尚未公开的拼点对（只暴露参与者与技能名，不暴露牌面） */
    delayedPindianPairs?: Array<{ initiatorIndex: number; opponentIndex: number; skillName: string }>
    /** 本局复盘 ID，界面据此拼出可复制的日志 ID */
    matchId?: string
    log: LogEntry[]
    /** 最近的动效事件，界面据此直接播放，不必解析日志 */
    fx?: FxEvent[]
    isSpectator?: boolean
}

// ─────────────────────────────────────────────────────────────
// 响应
// ─────────────────────────────────────────────────────────────

export enum ResponseType {
    DODGE = 'dodge',
    NEGATE = 'negate',
    ATTACK_DUEL = 'attack_duel',
    PEACH_SAVE = 'peach_save',
    BARBARIANS_RESPONSE = 'barbarians_response',
    ARROWS_RESPONSE = 'arrows_response',
    // ── 技能交互 ──
    SKILL_YIJI_DISTRIBUTE = 'skill_yiji_distribute',       // 遗计：选择分配2张牌给谁
    SKILL_GANGLIE_CHOICE = 'skill_ganglie_choice',         // 刚烈：来源选弃2牌或受1伤
    SKILL_FANJIAN_SUIT = 'skill_fanjian_suit',             // 反间(周瑜)：目标选花色
    SKILL_FANKUI_PICK = 'skill_fankui_pick',               // 反馈(司马懿)：选来源一张牌
    SKILL_TIAOXIN_RESPONSE = 'skill_tiaoxin_response',     // 挑衅：目标出杀或放弃
    SKILL_TIANXIANG_CHOOSE = 'skill_tianxiang_choose',      // 天香(小乔)：选转移目标
    SKILL_TIANXIANG_OPTION = 'skill_tianxiang_option',      // 天香(小乔)：选择后续效果
    SKILL_KUANGGU_CHOICE = 'skill_kuanggu_choice',          // 狂骨(魏延)：回血或摸牌
    SKILL_QIMOU_HP = 'skill_qimou_hp',                      // 奇谋(魏延)：选择失去的体力数
    SKILL_QIANLONG_JUE = 'skill_qianlong_jue',              // 潜龙(SP曹髦)：选择失去的“决”数
    SKILL_GUANXING_ARRANGE = 'skill_guanxing_arrange',     // 观星：排列牌堆顶/底
    SKILL_TUXI_CHOOSE = 'skill_tuxi_choose',               // 突袭(张辽)：选偷谁的牌
    SKILL_SHENSU_TARGET = 'skill_shensu_target',           // 神速：选杀的目标
    SKILL_SHENSU_EQUIP = 'skill_shensu_equip',             // 神速二：选弃哪件装备
    SKILL_LUANWU_RESPONSE = 'skill_luanwu_response',       // 乱武：出杀或失血
    SKILL_LUANWU_PICK_TARGET = 'skill_luanwu_pick_target', // 乱武：选择出杀目标（多个最近）
    SKILL_LUANWU_EXTRA_SLASH = 'skill_luanwu_extra_slash', // 乱武②(界贾诩)：结算结束后视为使用一张无距离限制的【杀】
    SKILL_YINGHUN_CHOOSE = 'skill_yinghun_choose',         // 英魂(孙坚)：选目标+模式
    SKILL_YINGHUN_DISCARD = 'skill_yinghun_discard',       // 英魂(孙坚)：目标弃牌
    SKILL_LIULI_REDIRECT = 'skill_liuli_redirect',         // 流离(大乔)：重定向杀
    HARVEST_PICK = 'harvest_pick',                         // 五谷丰登：选择一张牌
    AOE_DODGE = 'aoe_dodge',                               // 万箭齐发：出闪或受伤
    AOE_ATTACK = 'aoe_attack',                             // 南蛮入侵：出杀或受伤
    PEACH_GARDEN_HEAL = 'peach_garden_heal',               // 桃园结义：回复体力（逐目标无懈）
    EQUIP_DOUBLE_SWORDS_CHOICE = 'equip_double_swords_choice', // 雌雄双股剑：目标选弃牌或让对方摸牌
    EQUIP_KYLIN_BOW_CHOICE = 'equip_kylin_bow_choice',     // 麒麟弓：选择弃哪匹马
    NEGATE_CHANCE = 'negate_chance',                       // 无懈可击：询问是否打出
    TRICK_TARGET_CARD_PICK = 'trick_target_card_pick',     // 过河拆桥/顺手牵羊：选目标的牌
    EQUIP_ICE_SWORD_PICK = 'equip_ice_sword_pick',         // 寒冰剑：选弃目标的牌
    BORROW_SWORD_RESPONSE = 'borrow_sword_response',       // 借刀杀人：出杀或交武器
    FIRE_ATTACK_SHOW = 'fire_attack_show',                 // 火攻：展示手牌/弃同花色牌
    // ── 濒死询问 ──
    PEACH_SAVE_ASK = 'peach_save_ask',                     // 逐人询问是否出桃/救主/急救
    // ── 判定介入 ──
    JUDGE_INTERVENE = 'judge_intervene',                   // 鬼才/缓释/鬼道：打出牌替换判定牌
    // ── 雷击（张角）──
    SKILL_LEIJI_TARGET = 'skill_leiji_target',             // 雷击：选择令哪名角色判定（可放弃）
    // ── 技能确认 ──
    SKILL_ACTIVATE_CONFIRM = 'skill_activate_confirm',     // 通用：确认是否发动某技能
    // ── 自用平衡版新武将 ──
    SKILL_QICE_PICK = 'skill_qice_pick',                   // 奇策(荀攸)：选择当作哪张普通锦囊
    SKILL_FANJIAN_CHOICE = 'skill_fanjian_choice',          // 反间(界周瑜)：弃同花色或失去1点体力
    SKILL_QIANXI_PICK = 'skill_qianxi_pick',                // 潜袭(马岱)：弃一张牌并选距离1的目标
    SKILL_GANGLIE_TARGET = 'skill_ganglie_target',          // 刚烈(夏侯惇-竞)：选择令哪名敌方角色判定
    SKILL_DIANHU_TARGET = 'skill_dianhu_target',            // 点虎(黄权)：选择一名其他角色
    SKILL_ZHONGYONG_GIVE = 'skill_zhongyong_give',          // 忠勇(周仓)：将杀/闪交给另一名角色
    SKILL_ZHONGYONG_SLASH = 'skill_zhongyong_slash',        // 忠勇：受牌者视为使用一张【杀】
    SKILL_SHUOMENG_TARGET = 'skill_shuomeng_target',        // 说盟(孙乾)：选择拼点对象
    SKILL_SHUOMENG_CARD = 'skill_shuomeng_card',            // 说盟(孙乾)：选择拼点用的手牌
    SKILL_MIJI_GIVE = 'skill_miji_give',                    // 秘计(王异)：选交牌对象与手牌
    SKILL_QIZHI_TARGET = 'skill_qizhi_target',              // 奇制(王基)：选择弃牌目标
    SKILL_DUFENG_CHOICE = 'skill_dufeng_choice',            // 独锋(凌操)：失去体力或废除装备栏
    SKILL_JINQU_DISCARD = 'skill_jinqu_discard',            // 进趋(王基)：选择弃置到X张
    SKILL_CHOOSE_TARGET = 'skill_choose_target',            // 通用：技能选择目标（谦雅/旋风/弘援等）
    SKILL_GIVE_CARDS = 'skill_give_cards',                  // 通用：选择交给指定角色的手牌
    SKILL_PICK_CARD = 'skill_pick_card',                    // 通用：选择自己的一张牌（弃置/置于武将牌上）
    SKILL_SHANGYI_PICK = 'skill_shangyi_pick',              // 尚义(蒋钦)：观看目标手牌并选一张获得
    SKILL_AREA_PICK = 'skill_area_pick',                    // 通用：从指定角色区域内（手牌/装备/判定）选一张获得
    // ── 斗地主 ──
    LANDLORD_REWARD = 'landlord_reward',                    // 农民阵亡奖励：存活农民二选一（摸2张 / 回复1点体力）
    // ── 4v4 ──
    FOUR_MULLIGAN = 'four_mulligan',                        // 7/8 号位：可选任意张手牌置换一次
    // ── 血战到底 ──
    BLOODY_REPLACE_GENERAL = 'bloody_replace_general',      // 阵亡替补：从备选池选择新武将
    BLOODY_KEEP_HAND = 'bloody_keep_hand',                  // 阵亡替补：手牌超过 5 张时选择保留至多 5 张
}

export interface PendingResponse {
    type: ResponseType
    /** 需要响应的武将下标（或列表中当前响应者） */
    targetGeneralIndex: number
    /** 上下文 */
    context?: Record<string, unknown>
    /** 可使用的卡牌过滤 */
    validCardIds?: string[]
}

// ─────────────────────────────────────────────────────────────
// 日志
// ─────────────────────────────────────────────────────────────

/**
 * 表现层结构化事件：引擎在关键动作点发出，界面据此播放动效，不再依赖日志文本解析。
 * `respond` 专指「响应阶段打出/使用的牌」（闪、决斗/南蛮里的杀、救人的桃）——
 * 这类牌不走 use_card，日志也不写成「使用」，靠日志反查会整片漏掉。
 * `nullify` 专指「防具把一张牌整个挡掉」（藤甲挡普通【杀】/【万箭齐发】、仁王盾挡黑色【杀】）——
 * 这类牌没有结算、也不产生伤害事件，界面只能在结算前挂一版「无效」演出。
 * `judge` / `heal` / `lose_hp` / `phase_skip` / `status` / `pindian` / `dying` 用于「最近行动」
 * 记录判定、回复/失去体力、跳过阶段、翻面横置、拼点与濒死；它们不承担原日志动效。
 */
export type FxEventKind = 'use' | 'skill' | 'damage' | 'death' | 'respond' | 'nullify' | 'awaken'
    | 'turn_end' | 'judge' | 'heal' | 'lose_hp' | 'phase_skip' | 'status' | 'pindian' | 'dying'

/** 被跳过的阶段（「最近行动」阶段事件） */
export type FxPhase = 'judge' | 'draw' | 'action' | 'discard' | 'turn'
/** 翻面 / 横置状态变化 */
export type FxStatusChange = 'flip' | 'unflip' | 'chain' | 'unchain'
/** 判定结果：延时锦囊生效/解除、闪电命中/转移、被无懈可击抵消 */
export type FxJudgeOutcome = 'effect' | 'dismiss' | 'hit' | 'miss' | 'transfer' | 'negated'

export interface FxEvent {
    /** 单调递增序号，界面按它消费 */
    seq: number
    kind: FxEventKind
    /** 发起者座位下标 */
    actor?: number
    /** 目标座位下标 */
    targets?: number[]
    /** 使用的牌名（kind === 'use'）；响应阶段实际打出的牌（kind === 'respond'，如 dodge / attack / peach）；
     *  挡掉这张牌的防具（kind === 'nullify'，如 nioh_shield / vine） */
    cardName?: string
    /** 技能 id（kind === 'skill'） */
    skillName?: string
    /** 伤害值（kind === 'damage'） */
    amount?: number
    /** 本次用牌是否在反制另一张牌（目前只用于「无懈可击」反制无懈，界面据此放更醒目的特效） */
    counter?: boolean
    /** 本次用牌是否为重铸（弃置摸牌，不做牌面结算；语音据此处播「重铸」而非牌名台词） */
    recast?: boolean
    /** 技能转化出的牌名（如【奇策】转化【顺手牵羊】）；界面显示「发动【奇策】，转化【顺手牵羊】」 */
    transformCardName?: string
    /** 无懈可击所抵消的锦囊牌名（界面目标位显示锦囊而非角色） */
    targetCardName?: string
    /** 判定来源：延时锦囊牌名（overindulgence / supply_shortage / lightning）或技能名（八卦阵、铁骑…） */
    judgeName?: string
    /** 翻出的判定牌（含花色点数，如 ♠7【杀】） */
    judgeCardName?: string
    /** 判定结果；技能判定只翻牌时缺省 */
    judgeOutcome?: FxJudgeOutcome
    /** 被跳过的阶段（kind === 'phase_skip'） */
    phases?: FxPhase[]
    /** 阶段跳过 / 状态变化的原因技能名或来源 */
    reason?: string
    /** 翻面、横置状态变化（kind === 'status'） */
    statusChange?: FxStatusChange
    /** 拼点：双方点数（0 表示无牌），以及发起方是否赢（kind === 'pindian'） */
    pindianValues?: [number, number]
    pindianWon?: boolean
}

export interface LogEntry {
    timestamp: number
    text: string
    /** 对局内单调递增的日志序号；与操作/决策序号一起组成复盘 ID */
    seq?: number
    /** 本局复盘 ID（仅离线对局生成；在线对局缺省） */
    matchId?: string
    /** 产生这条日志的操作序号（对应 MatchLogRecord.actions[].seq） */
    actionSeq?: number
    /** 产生这条日志的决策序号（对应 MatchLogRecord.decisions[].seq） */
    decisionSeq?: number
    /** 结构化事件：界面动效、复盘标记与赛后统计都读这里，不再解析中文日志 */
    meta?: LogMeta
    /** 私密日志：只对指定 playerId 的视图可见（如程昱【设伏】扣置的牌与记录的牌名） */
    privateTo?: string
}

/** 日志的结构化事件（由日志写入边界统一生成） */
export interface LogMeta {
    /** 界面动效类型：用牌 / 发动技能 / 受到伤害 */
    visual?: 'use' | 'skill' | 'damage'
    /** 发起者座位 */
    actorSeat?: number
    /** 目标座位（按日志中出现的顺序） */
    targetSeats?: number[]
    /** 技能名（visual === 'skill'） */
    skillName?: string
    /** 技能名来自“【角色】【技能】…”这类结算明细日志，而非明确的“发动【技能】” */
    skillDetail?: boolean
    /** 技能转化出的牌名（如奇策「视为使用【顺手牵羊】」） */
    transformCardName?: string
    /** 牌面名（去掉书名号后的第一段，如“♠7杀”） */
    cardName?: string
    /** 复盘关键事件标签，可多个，如 death / dying / commander_hit / trick:决斗 */
    flags?: string[]
    /**
     * 该日志所属的大回合号。
     *
     * 给「本回合队友已经打过谁」这类时序判断用：同一方连续行动（暖二连 / 冷四连）时，
     * 第二个出手的人必须知道第一个人把资源投在了哪个目标上，否则配合无从谈起。
     */
    round?: number
}

// ─────────────────────────────────────────────────────────────
// 玩家动作参数
// ─────────────────────────────────────────────────────────────

export interface IntentPickGeneral { generalId: string }
export interface IntentDeployGenerals { commander: string; flankA: string; flankB: string }

/** 选择行动单元（主帅 or 边锋） */
export interface IntentChooseActionUnit {
    unit: ActionUnitType
    /** 选边锋时指定行动顺序：[先动边锋 generalIndex, 后动边锋 generalIndex] */
    flankOrder?: number[]
}

export interface IntentUseCard {
    cardId: string
    targetIndices: number[]
    /** 额外参数：AOE 方向 ('clockwise' | 'counterclockwise') 等 */
    extra?: Record<string, unknown>
    /** 技能转换声明：如 'ganning_qixi' 表示此黑色牌当过河拆桥使用 */
    asSkill?: string
}

export interface IntentUseSkill {
    skillId: string
    targetIndices?: number[]
    cardIds?: string[]
    /** 技能附带的结构化参数（如荐言的亮牌筛选条件 category / suit） */
    extra?: Record<string, unknown>
}

export interface IntentRespond {
    cardId?: string
    /** 一次提交多张牌（技能发动时提前选好的手牌等） */
    cardIds?: string[]
    /** 用哪个武将的牌响应（无懈可击方案B需要） */
    generalIndex?: number
    /** 技能发动时提前选好的单个目标 */
    targetIndex?: number
    /** 血战到底替补：从备选池选中的武将 id */
    generalId?: string
    /** 技能发动时提前选好的多个目标 */
    targetIndices?: number[]
    /** 具体动作（如 'peach' / 'jiuzhu' / 'jijiu'） */
    action?: string
    /** 观星：置于牌堆顶的牌 id（按顶→底） */
    topCardIds?: string[]
    /** 观星：置于牌堆底的牌 id（按顶→底） */
    bottomCardIds?: string[]
    /** 反间等：选择的花色（CardSuit 的字符串值） */
    suit?: string
    /** 独锋：废除的装备栏（equip 的栏位名） */
    slot?: string
    /** 英魂等：弃置的装备栏（equip 的键名） */
    equipSlots?: string[]
    /** 奇谋等：选择的数值（如失去的体力数） */
    amount?: number
    /** 称象（SP曹冲）：玩家输入的算式，例如 `3+4` */
    expr?: string
}

export interface IntentDiscard { cardIds: string[] }
/** 整理手牌：把指定武将的手牌按新顺序同步回引擎（拖动或「整理手牌」按钮） */
export interface IntentReorderHand {
    generalIndex: number
    cardIds: string[]
}
export interface IntentYieldChoice {
    yield: boolean
    /** pick = 暖色方选将阶段的先选/让先；缺省为冷色方的先手/让先 */
    phase?: 'pick' | 'action'
}
export interface IntentNegateRespond {
    /** 无懈可击牌 ID（undefined = 放弃） */
    cardId?: string
    /** 出牌武将 index */
    generalIndex: number
    /** 不打出实体牌、改用技能视为使用【无懈可击】（穷途 / 承启 / 盟谟） */
    skillId?: string
    /** 承启 / 盟谟：当作【无懈可击】用的手牌（承启至少两张；盟谟为弃至与目标等量所选的牌） */
    cardIds?: string[]
    /** 盟谟：交换区域牌的对象（其手牌数必须不多于发动者） */
    targetIndex?: number
}
