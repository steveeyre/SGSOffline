/**
 * 对局状态：玩家、选将与布阵、回合、战场统计、无懈窗口。
 */
import { ActionUnitType, CardCategory, Faction, GameMode, GamePhase, SkillType, TurnPhase, type Card, type GeneralDefinition, type SkillLimitRule } from './cards'
import type { GeneralInstance } from './general'
import type { FxEvent, LogEntry, PendingResponse } from './protocol'

export interface Player {
    id: string
    nickname: string
    faction?: Faction
}

// ─────────────────────────────────────────────────────────────
// 选将
// ─────────────────────────────────────────────────────────────

/** 1-2-2-2-2-2-2-2-1 选将顺序（16步） */
export const PICK_SEQUENCE: Faction[] = [
    Faction.WARM,
    Faction.COOL, Faction.COOL,
    Faction.WARM, Faction.WARM,
    Faction.COOL, Faction.COOL,
    Faction.WARM, Faction.WARM,
    Faction.COOL, Faction.COOL,
    Faction.WARM, Faction.WARM,
    Faction.COOL, Faction.COOL,
    Faction.WARM,
]

export interface GeneralPickState {
    pool: GeneralDefinition[]
    pickStep: number
    warmPicked: GeneralDefinition[]
    coolPicked: GeneralDefinition[]
    /** 暖色方是否正在选择先选/让先（选将前） */
    waitingForPickYield?: boolean
    /** 暖色方让先：冷色方先选将（选将顺序反转） */
    yieldedPick?: boolean
}

export interface DeployState {
    warmDeployed: boolean
    coolDeployed: boolean
}

/** 奇技候选：从乱斗池武将技能中随机抽出的额外技能 */
export interface OddityOption {
    /** 技能 id，选定后写入武将的 acquiredSkills */
    skillId: string
    skillName: string
    description: string
    type: SkillType
    /** 技能原属武将，仅用于界面展示 */
    sourceGeneralId: string
    sourceGeneralName: string
}

/** 斗地主选将态：三池互不重复，地主 6 选 1、农民各 5 选 1，同时进行 */
export interface LandlordPickState {
    /** [地主池, 农民一池, 农民二池] */
    pools: GeneralDefinition[][]
    /** 各池已选武将 id，null 表示还没选 */
    picked: (string | null)[]
    /** 奇技模式：各席位的奇技候选，未开启奇技时为 undefined */
    oddities?: OddityOption[][]
    /** 奇技模式：各席位已选奇技的 skillId，null 表示还没选 */
    oddityPicked?: (string | null)[]
}

/** 4v4 阵型 id */
export type FourFormationId = 'warm23_cold45' | 'warm23_cold67' | 'warm23' | 'warm45' | 'none'

export type FourDraftPhase = 'ban' | 'pick' | 'deploy'

export interface FourPickRecord {
    faction: Faction
    generalId: string
}

export interface FourDeployRecord {
    faction: Faction
    seat: number
    generalId: string
}

/** 4v4 顺序禁将 / 选将 / 布阵态 */
export interface FourDraftState {
    formationId: FourFormationId
    /** 1–8 号位阵营（下标 0 = 1 号位） */
    seatFactions: Faction[]
    /** [暖方主公座位下标, 冷方主公座位下标] */
    lordSeats: number[]
    phase: FourDraftPhase
    /** 翻开供禁选的 24 个候选武将 id */
    candidates: string[]
    /** 按顺序记录的已禁武将 id（暖冷交替各 3 个） */
    banned: string[]
    /** 按顺序记录的选将结果（每方 9 将） */
    picks: FourPickRecord[]
    /** 8 个座位最终上阵武将 id，null 表示尚未布阵 */
    deploy: (string | null)[]
    /** 按顺序记录的布阵结果 */
    deployLog: FourDeployRecord[]
}

/** 血战到底：禁选与同时布阵态（下标 0–3 分别对应 1–4 号位 / 5–8 号位） */
export interface BloodyDraftState {
    /** 翻开的 24 名候选武将 id */
    candidates: string[]
    /** 按顺序记录的已禁武将 id（暖先手 1-1-1-1-1-1，每方 3 个） */
    banned: string[]
    /** 已完成的禁将步数（0–6） */
    banCursor: number
    /** 各方已选武将 id（各 9 个） */
    picked: Record<Faction, string[]>
    /** 已完成的选将步数（0–17） */
    pickCursor: number
    /** 各方提交的 4 席布阵，未提交为空数组；亮出前对对方隐藏 */
    deploy: Record<Faction, string[]>
    /** 各方是否已提交布阵 */
    deployReady: Record<Faction, boolean>
}

/** 血战到底：阵亡替补尚未完成的选择 */
export interface BloodyReplacePending {
    seatIndex: number
    side: Faction
    /** 该方备选池中可选的新武将 id */
    candidates: string[]
    /** 阵亡时定格的原有全部手牌 id（手牌 >5 时由选手从中选至多 5 张保留） */
    handCardIds: string[]
    stage: 'general' | 'hand'
    chosenGeneralId?: string
}

/** 血战到底：对局进行态 */
export interface BloodyBattleState {
    /** 各方备选池（9 选 − 4 上阵），阵亡时按序消耗 */
    reserves: Record<Faction, string[]>
    /** 各方累计阵亡数（达到 6 即失败） */
    deaths: Record<Faction, number>
    /** 本行动轮已行动过的座位下标 */
    actedSeats: number[]
    /** 当前等待哪一方选择未行动角色行动 */
    waitingActorSide?: Faction
    /** 最近一次被选为正常行动角色的阵营（额外回合不改写它） */
    lastSelectedSide?: Faction
    /** 正在进行的阵亡替补 */
    pendingReplace?: BloodyReplacePending
    /** 当前行动角色在自己回合内阵亡，替补完成后中止该回合 */
    turnAbortedByDeath?: boolean
}

/** 血战到底布阵的客户端视图：对方未亮出的布阵不下发 */
export interface BloodyDraftClientView {
    candidates: string[]
    banned: string[]
    banCursor: number
    picked: Record<Faction, string[]>
    pickCursor: number
    deployReady: Record<Faction, boolean>
    deploy: Partial<Record<Faction, string[]>>
}

/** 血战到底对局态的客户端视图：对方备选池与待选武将按需脱敏 */
export interface BloodyBattleClientView {
    reserves: Partial<Record<Faction, string[]>>
    deaths: Record<Faction, number>
    actedSeats: number[]
    waitingActorSide?: Faction
    pendingReplace?: BloodyReplacePending
    turnAbortedByDeath?: boolean
}

/** 欢乐成双选将态：四个座位各一个池，同时进行 */
export interface PairPickState {
    /** [1号位池, 2号位池, 3号位池, 4号位池] */
    pools: GeneralDefinition[][]
    /** 各池已选武将 id，null 表示还没选 */
    picked: (string | null)[]
    /** 奇技模式：各座位的奇技候选，未开启奇技时为 undefined */
    oddities?: OddityOption[][]
    /** 奇技模式：各座位已选奇技的 skillId，null 表示还没选 */
    oddityPicked?: (string | null)[]
}

// ─────────────────────────────────────────────────────────────
// 大回合状态
// ─────────────────────────────────────────────────────────────

export interface RoundState {
    /** 当前大回合编号（从 1 开始） */
    roundNumber: number
    /** 先手方（由冷色方的先手/让先选择确定，之后保持不变） */
    firstMover: Faction
    /** 是否让先（冷色方选择让先→暖色方永久先手） */
    yieldedFirst?: boolean
    /** 是否正在等待冷色方选择先手/让先（仅第1大回合前） */
    waitingForYield?: boolean
    /** 先手方选择的行动单元（commander / flanks），undefined 表示尚未选择 */
    firstMoverChoice?: ActionUnitType
    /** 后手方选择的行动单元 */
    secondMoverChoice?: ActionUnitType
    /** 先手方选边锋时的顺序（[先动边锋index, 后动边锋index]） */
    firstMoverFlankOrder?: number[]
    /** 后手方选边锋时的顺序 */
    secondMoverFlankOrder?: number[]
    /** 当前执行到第几个行动单元（0~3） */
    currentActionStep: number
    /** 本轮已执行过的回合数（镇胆 X 值） */
    turnsThisRound?: number
}

// ─────────────────────────────────────────────────────────────
// 游戏核心状态
// ─────────────────────────────────────────────────────────────

/**
 * 模式自定义的特殊行动：某名角色不按常规座次行动，而是在指定阵营的角色回合结束后插入。
 * 虎牢关的吕布即用它实现"每名玩家角色行动后插入一次"。
 */
export interface SpecialActionRule {
    /** 插入行动的角色下标 */
    actorIndex: number
    /** 在哪个阵营的角色回合结束后计数 */
    afterFaction: Faction
    /** 每累计 N 次该阵营角色回合结束后插入一次 */
    every: number
    /** 已累计次数（引擎维护） */
    counter: number
    /** 已插入次数（引擎维护） */
    used: number
    /** 最多插入次数，缺省不限 */
    limit?: number
    /** 该角色不参与常规座次，只通过插入行动行动 */
    excludeFromSeats?: boolean
    /**
     * 插入行动结束后的返回座次（引擎维护）。
     * 纯座次模式下必须回到触发插入的常规角色下标，再从该下标继续推进；
     * 否则会从插入角色的下标继续跳，整条座次顺序会错位。
     */
    returnIndex?: number
}

/** 武将池版本：决定本局可选武将，也决定“从将池抽取技能/武将”类技能的取值范围 */
export type GeneralPoolVersion = 'classic2013' | 'balance' | 'balance_ext' | 'brawl'

/**
 * 对局变体：与 `mode` 正交。
 *
 * `mode` 决定玩法布局（统率三军 / 斗地主 / 欢乐成双），`variant` 决定「这一局是不是
 * 爬塔类战斗」——塔防是肉鸽战斗的一种座次接管形态，二者共用同一套爬塔特判。
 * 代替了联机时代的 `roomId`（单机只有一种房间，该字段实际被当成模式标志使用）。
 */
export type GameVariant = 'standard' | 'roguelike' | 'tower_defense'

/** 是否属于爬塔类战斗（肉鸽与塔防）：原来 15 处 `roomId === 'roguelike'` 的统一口径 */
export function isSpireVariant(variant: GameVariant | undefined): boolean {
    return variant === 'roguelike' || variant === 'tower_defense'
}

export interface PendingDamageTail {
    attackerIndex: number
    targetIndex: number
    amount: number
    damageCardId?: string
    nature: 'normal' | 'fire' | 'thunder'
    /** damage-opts 的 DamageOpts（纯数据，可随存档序列化） */
    opts?: Record<string, unknown>
    jiushiFlippedAtDamage: boolean
    preAdjustAmount: number
    armorBroken: number
    /** 此次伤害使目标进入了濒死状态（伤害尾在濒死结算结束后续接） */
    enteredDying?: boolean
    /** 黩武（界诸葛恪）：伤害来源下标；濒死结算后目标存活时触发后续 */
    duwuJieOwnerIndex?: number
}

export interface GameState {
    variant: GameVariant
    phase: GamePhase
    /** 对局模式，缺省为统率三军 */
    mode?: GameMode
    /** 本局使用的武将池；缺省时回退玩家本地偏好 */
    poolVersion?: GeneralPoolVersion
    /** 奇技模式：选将时每名角色额外获得 3 个奇技候选，须一并选定 */
    oddityMode?: boolean
    /** 开局技能规则：缺省按无限制处理 */
    skillLimitRule?: SkillLimitRule
    /** 牌堆优化：开启后五把强化武器按 EX 规则结算，五张宝物、五张【毒】与两张 EX 锦囊进入牌堆 */
    weaponEnhance?: boolean
    /** 斗地主选将态 */
    landlordPick?: LandlordPickState
    /** 斗地主：本地玩家执哪一方 */
    landlordHumanSide?: 'landlord' | 'farmers'
    /** 欢乐成双选将态 */
    pairPick?: PairPickState
    /** 欢乐成双：本地玩家执哪个阵营（两个座位同属该阵营） */
    pairHumanSide?: Faction
    /** 4v4 顺序禁选布阵态 */
    fourDraft?: FourDraftState
    /** 4v4：本地玩家执哪个阵营（四个座位同属该阵营） */
    fourHumanSide?: Faction
    /** 4v4：7/8 号位手牌置换尚未结束，队列清空后补跑开局技能与首回合 */
    fourSetupResume?: boolean
    /** 血战到底：禁选 / 同时布阵态 */
    bloodyDraft?: BloodyDraftState
    /** 血战到底：本地玩家执哪个阵营 */
    bloodyHumanSide?: Faction
    /** 血战到底：对局进行态（备选池、阵亡数、行动轮） */
    bloodyBattle?: BloodyBattleState
    /** 4v4 造王：敌方忠臣被己方击杀后，立即判此阵营获胜 */
    fourZaowangWinFaction?: Faction
    /** 游戏结束时由引擎（主公/主帅阵亡）或路由写入的胜方 */
    winnerFaction?: Faction
    /** 游戏结束原因（用于结算页文案与日志） */
    gameOverReason?: string
    /** 本地路由是否已把本局结束写入战绩/对局日志 */
    gameOverSettled?: boolean
    /**
     * 伤害扣血后、进入濒死时暂存的剩余结算：
     * 濒死（求桃/阵亡）完整结算后才继续触发「受到伤害后」等时点。
     */
    pendingDamageTails?: PendingDamageTail[]

    players: Record<string, Player>
    /** 各阵营当前的操作玩家 id（本地玩家 / AI / 热座） */
    factionPlayerIds: Record<Faction, string>

    pickState?: GeneralPickState
    deployState?: DeployState

    generals: GeneralInstance[]

    deck: Card[]
    discard: Card[]
    /** 本回合开始时弃牌堆的牌 id 快照（远虑 / 赈济：判断「本回合进入弃牌堆的牌」） */
    turnDiscardBaseline?: string[]
    /** 本回合开始时存活角色数（力激：小于 5 时除数改为 4） */
    aliveCountAtTurnStart?: number
    /** 本回合有角色受到过属性伤害的回合序号（奋钺：每回合结束时的发动条件之一） */
    elementalDamageTurn?: number
    /** 黠慧（董白）：本回合开始时各角色手牌里“黠慧”牌的张数（座位下标 → 张数） */
    xiahuiHandBase?: Record<string, number>
    /**
     * 开局牌堆构成（总张数 + 按牌型统计的张数）。
     * AI 用它估计“未知牌里还剩几张杀/闪/桃/无懈”，必须按本局实际牌堆来，
     * 156 统率、160 军争（欢乐成双/斗地主）、108 标准、肉鸽自定义牌堆各不相同。
     * 缺省时由 `deck-meta.ts` 按模式回退。
     */
    deckMeta?: { size: number; counts: Record<string, number> }

    // 回合状态
    turnPhase: TurnPhase
    /** 出牌阶段实例序号：同一回合的额外出牌阶段（殿军/贵相/观微）靠它区分 */
    actionPhaseSerial?: number
    activePlayerFaction: Faction
    currentActionUnit?: ActionUnitType
    activeGeneralIndex: number

    /** 大回合状态 */
    roundState: RoundState

    attackUsedThisTurn: number
    /** 本回合使用过的【杀】张数（含「不计入次数限制」的【杀】）；酒的加伤绑定到这个序号 */
    slashUsedThisTurn?: number
    /** 模式自定义的特殊行动队列（爬塔虎牢关的吕布插入行动等） */
    specialActions?: SpecialActionRule[]
    /** 待响应队列（队首为当前需响应的事件） */
    pendingResponseQueue: PendingResponse[]
    /** 开局/换人时被“游戏开始时”技能询问挡住，队列清空后需补跑被跳过的回合开始 */
    turnStartResume?: boolean

    /** 五谷丰登可选牌池 */
    harvestPool?: Card[]

    /** 无懈可击独立窗口 */
    negateWindow?: NegateWindow

    /** 本出牌阶段内已造成的伤害总量（佐定判定用） */
    damageThisActionPhase?: number

    /** 鸱张（黄祖）：此牌指定目标后被弃置手牌的颜色封锁（其他角色不能以同色牌响应此牌） */
    chizhangBan?: { cardId: string; userIndex: number; colors: string[]; turn?: number }

    /** 拼点进行中 */
    pindian?: {
        initiatorIndex: number
        opponentIndex: number
        skillId: string
        skillName: string
        stage: 'initiator' | 'opponent'
        sunqian_shuomeng_firstCard?: Card
        extra?: Record<string, unknown>
    }
    /**
     * 乱武（贾诩）：待询问的后续角色。
     * 上一名角色的【杀】结算（出闪 / 造成伤害 / 濒死）全部完成后，
     * 再从这里创建下一次询问，避免下一名角色的提示插在本次结算中间。
     */
    pendingLuanwu?: {
        jiaxu_luanwu_userIndex: number
        jiaxu_luanwu_remainingIndices: number[]
    }
    /** 放权：本回合结束后由该下标角色执行额外回合 */
    fangquanFor?: number
    /** 泄机（唐周）：本回合结束后由该下标角色执行额外回合 */
    tangzhouXiejiExtraFor?: number
    /** 神速（SP夏侯渊）：额外回合结束后恢复的原行动者下标 */
    shensuReturnIndex?: number
    /** 蜕骨（闪司马懿）：本回合结束后由该下标角色执行额外回合 */
    tuiguExtraTurnIdx?: number
    /** 诏图（曹芳）：本回合结束后由该下标角色执行手牌上限-2的额外回合 */
    zhaotuExtraFor?: number
    /** 匡谏（闪陆抗）：当前回合角色下一张牌可额外指定的目标 */
    kuangjianExtraTargetIdx?: number
    /** 额外回合的技能来源（放权/博图等），仅用于日志 */
    fangquanLabel?: string
    /** 迎驾（董昭）：额外回合开始前先由该角色摸的张数，消费后清零 */
    fangquanDraw?: number
    /** 回合序号（每回合开始自增，用于“每回合限一次”判定） */
    turnSerial?: number
    /**
     * 上一张被使用的牌的牌名字数与类别（钟毓【智对】判定用）。
     * 记在场上而不是武将身上：文本说的是“上一张被使用的牌”，别的角色用牌也算。
     */
    lastUsedCardLen?: number
    lastUsedCardCategory?: string
    /**
     * 上一张被使用的牌的使用者下标（李婉【联对】、势陈群【法恩】判定用）。
     * 与 lastUsedCardLen 一样记在场上：文本说的是“上一张牌的使用者”，别的角色用牌也算。
     */
    lastCardUserIndex?: number
    /**
     * 上一名使用回复牌（【桃】/【桃园结义】，以及濒死时当【桃】用的【酒】）的角色下标（刘繇【狭局】）。
     * 记在场上：别的角色使用回复牌也算“上一名”。
     */
    lastRecoverCardUserIndex?: number
    /** 上一名使用伤害牌（杀类 / 【决斗】/【南蛮入侵】/【万箭齐发】/【火攻】）的角色下标（刘繇【狭局】） */
    lastDamageCardUserIndex?: number
    /** 英博（谋吕蒙）：本轮已被使用过的伤害牌牌名与对应轮次 */
    yingboUsedNames?: string[]
    yingboUsedRound?: number
    /**
     * 赏誉（SP许靖）：“赏誉”标记的【杀】牌 id。牌会在角色间流动，所以记在场上而不是武将身上。
     */
    shangyuCardId?: string
    /** 赏誉：本回合已以此法拿到这张【杀】的角色下标 */
    shangyuRecipients?: number[]
    /** 赏誉：上一条记录对应的回合序号，换回合即清空 */
    shangyuTurn?: number
    /** 轮次序号（每名存活角色各行动一次记为一轮，用于“每轮限一次”） */
    roundSerial?: number
    /** 本轮已行动过的角色下标 */
    roundSeen?: number[]
    /** 本回合被使用过的牌名（天启：本回合被使用过牌名的牌） */
    usedCardNamesThisTurn?: string[]
    /** 本回合是否有角色进入过濒死状态（定安：有则本回合不再发动） */
    dyingTurnSerial?: number
    /** 犷骜（文钦）：用【杀】被暂时挂起、等待追加目标 / 无效目标确认的那次用牌 */
    pendingKuangaoUse?: {
        playerId: string
        cardId: string
        baseTargets: number[]
        extra?: Record<string, unknown>
        extraTarget?: number
        invalid?: number[]
    }
    /** 称象（SP曹冲）：用牌被暂时挂起、等待「弃牌取消目标」确认的那次用牌 */
    pendingChengxiangSpUse?: {
        playerId: string
        /** 使用者的座位下标（同一势力有多名角色，playerId 不唯一，恢复时必须按下标取人） */
        userIndex: number
        cardId: string
        baseTargets: number[]
        extra?: Record<string, unknown>
        ownerIndex: number
        /** 这张牌的点数：称象的算式必须算出这个数 */
        value?: number
        /** 算式已通过、正逐张向玩家要牌时的进度 */
        payPlan?: {
            values: number[]
            chosen: string[]
            index: number
        }
    }
    /** 龙吟（SP关平）：本回合结束阶段要结算的摸牌欠账（回合结束后清空） */
    longyinSpEndDraws?: { index: number; count: number }[]
    /** 丰姿（王荣）：用牌被暂时挂起、等待「弃同类型手牌」确认的那次用牌 */
    pendingWangrongFengziUse?: {
        playerId: string
        userIndex: number
        cardId: string
        baseTargets: number[]
        extra?: Record<string, unknown>
        ownerIndex: number
        category: CardCategory
    }
    /** 秘备（王凌）：扣置的手牌与“密”牌（结算完毕即清空） */
    /** 问计（SP刘琦）选项1：本回合使用此类别牌不能被其他角色响应 */
    wenjiNoRespond?: { ownerIdx: number; category: string; turnSerial: number }
    /** 谦吞（司马昭）：展示与拼点过程 */
    pendingSimazhaoQiantun?: { ownerIdx: number; targetIdx: number; shownIds: string[]; ownerCardId?: string }
    /** 威肆（司马昭）：移出游戏的手牌与结算 */
    pendingSimazhaoWeisi?: { ownerIdx: number; targetIdx: number; removed: Card[]; duelCardId?: string }
    pendingWanglingMibei?: {
        ownerIdx: number
        targetIdx: number
        ownerCard?: Card
        targetCard?: Card
        miCard?: Card
        stage?: string
    }
    /** 才鉴（辛宪英）：双方扣置的手牌与当前轮到谁猜 */
    pendingXinxianyingCaijian?: {
        ownerIdx: number
        targetIdx: number
        ownerCard?: Card
        targetCard?: Card
        turn?: 'owner' | 'target'
        round?: number
    }
    /** 本回合成为过牌的目标的角色下标（彗企 / 偕举判定用） */
    targetedIndices?: number[]
    /** 上面那组记录对应的回合序号 */
    targetedTurn?: number
    /** 本回合各牌名被使用的次数（定安：一个牌名每回合第二次被使用） */
    cardNameUses?: { turn: number; counts: Record<string, number> }
    /**
     * 延时拼点：拼点牌扣置并移出游戏，满足条件时才公开结果。
     * 回合结束时仍未公开的，在 finishTurnMeta 里移回弃牌堆且不执行后续。
     */
    delayedPindians?: Array<{
        initiatorIndex: number
        opponentIndex: number
        initiatorCard: Card
        opponentCard: Card
        skillId: string
        skillName: string
        extra?: Record<string, unknown>
    }>
    /** 本回合各角色击杀数（按下标）与死亡总数（戚乱） */
    turnKillCounts?: number[]
    turnDeathCount?: number

    /** 复盘用对局 ID，由 match-log 在开局时写入 */
    matchId?: string
    /** 日志序号计数（不依赖 log 数组长度，避免日志裁切后重号） */
    logSeq?: number
    /** 动效事件序号计数 */
    fxSeq?: number

    log: LogEntry[]
    /** 最近的动效事件（只保留尾部若干条） */
    fx?: FxEvent[]
    /** 本局累计战绩（赛后统计） */
    battleStats?: BattleStats

    /**
     * 用牌拦截钩子已经问过的技能（「这张牌 + 这批钩子下标」）。
     *
     * 续跑（带 `__xxxResume` 重新进入 dispatchCardUse）时保留：同一张牌的一次使用链里，
     * 每个拦截钩子最多接管一次；否则佐定与伏枭会互相把对方再触发一次，直到步数耗尽。
     */
    cardUseInterceptAsked?: { cardId: string; hooks: number[] }
    /** 厉行②：已问过「取消目标」的（使用者:牌 id:目标集合）键，避免同一动作被反复询问 */
    lixingAskedKeys?: string[]
    /** 延祸（何进）：本局内全场【杀】伤害 +1 的光环效果 */
    hejinYanhuoAura?: boolean
}

/** 单方（暖/冷）的本局累计战绩 */
export interface BattleSideStats {
    /** 主动/被动技能发动次数 */
    skillUses: number
    /** 各技能 / 武器效果分别发动的次数（键为技能或武器名） */
    skillUsesByName: Record<string, number>
    /** 补牌：交给队友的牌，或让队友从牌堆获得的牌（体现对队友的辅助） */
    assists: number
    /** 过牌：自身因技能从牌堆获得的牌（不含摸牌阶段的保底2张） */
    selfDraws: number
    /** 造成的总伤害 */
    damageDealt: number
    /** 对敌方造成的伤害 */
    damageToEnemy: number
    /** 击杀数 */
    kills: number
    /** 承受的伤害 */
    damageTaken: number
    /** 回复的体力 */
    healing: number
}

/** 单个座位的本局高光数据（用于结算页武将个人展示） */
export interface BattleSeatStats {
    seat: number
    kills: number
    damageToEnemy: number
    healing: number
    assists: number
    selfDraws: number
    skillUses: number
}

/** 本局双方累计战绩：赛后统计页直接读取 */
export interface BattleStats {
    warm: BattleSideStats
    cool: BattleSideStats
    /**
     * 按座位持续累计的权威账本（与阵营统计同点累加）。
     * 必须随 GameState 序列化：AI 一步步在 Worker 克隆局面上结算，若只放在模块级 WeakMap 会丢失。
     */
    seatLedger?: Record<number, Partial<Omit<BattleSeatStats, 'seat'>>>
    /** 按座位拆分的个人数据（终局时写入存档，刷新结算页也能取到） */
    bySeat?: Record<number, BattleSeatStats>
}

/** 无懈可击窗口（服务端完整版） */
export interface NegateWindow {
    trickCardName: string
    trickUserIndex: number
    trickTargetIndex: number
    trickTargetName: string
    /** 被响应锦囊的颜色（坠庭：其他群势力角色可用同色手牌当【无懈可击】） */
    trickCardColor?: 'red' | 'black'
    isCurrentlyNegated: boolean
    deferredEffect?: any
    hasFollowUpResponse: boolean
    passedPlayerIds: string[]
    startedAt: number
    anyoneHasNegate: boolean
    /** 伏骑（麹义）：与使用者距离为 1 的其他角色不能打出【无懈可击】响应此牌 */
    fuqiBlockedIndices?: number[]
    /** 被响应的牌 id（穷途：无懈生效后置于武将牌上） */
    trickCardId?: string
    /** 最后一次无懈响应的角色下标（穷途判定是否由自己的无懈生效） */
    lastNegateByIdx?: number
    /** 最后一次无懈响应是否来自技能视为使用（穷途） */
    lastNegateBySkill?: boolean
    /** 最后一次无懈响应打出的实体牌 id（反制无懈时作为“被响应牌”） */
    lastNegateCardId?: string
    /** 本窗口内已经打出的【无懈可击】次数（反制链编号；每打出一张无懈 +1，缺省视为 0） */
    negateCount?: number
    /** 辟奇（闪邓艾）：本次结算中可用【闪】当【无懈可击】的角色座位（目标及其相邻角色） */
    pibiSeats?: number[]
    /** 承启（族钟繇）：无懈窗口结束后要由该下标角色选择一名角色摸一张牌（承启②） */
    zhongyao_zu_chengqi_negate_drawOwner?: number
    /** 龙魂（神赵云）：窗口内双♠转化后待结算的“弃当前回合角色一张牌”人工选牌 */
    longhunDiscardPending?: Array<{ userIndex: number; targetIndex: number }>
    /** 论世（SP郭嘉）：本次窗口是普通锦囊即将对除使用者以外的目标生效（可用手牌当不可响应无懈） */
    lunshiEligible?: boolean
    /** 延时锦囊判定上下文：无懈结算后继续/跳过判定 */
    delayedTrickJudgeContext?: {
        judgingGeneralIndex: number
        delayedTrickCardId: string
        toJudgeCardIds: string[]
        currentJudgeIndex: number
        skipAction: boolean
        skipDraw: boolean
    }
    /**
     * 同一张牌的后续结算窗口（额外结算一次 / 两次：和衷、纷势、丰姿、狭策）。
     * 每张牌的无懈窗口是单槽；主结算窗口未决时再次为同一张牌开窗会覆盖前一个窗口，
     * 导致主牌 deferredEffect 丢失。改为把后续结算窗口排在这里，主窗口结算完再逐个激活。
     */
    chainedWindows?: NegateWindow[]
}

/** 无懈可击窗口（客户端脱敏版） */
export interface NegateWindowClientView {
    trickCardName: string
    trickTargetName: string
    isCurrentlyNegated: boolean
    anyoneHasNegate: boolean
    startedAt: number
    /** 最后一名打出【无懈可击】的座位（用于面板区分“己方/对方”） */
    lastNegateByIdx?: number
    /** 本窗口内已经打出的【无懈可击】次数（反制链编号：0 = 首次询问，1 = 第一次反制……） */
    negateCount?: number
    /** 论世（SP郭嘉）：本次窗口满足普通锦囊对除使用者以外目标生效的条件 */
    lunshiEligible?: boolean
}

// ─────────────────────────────────────────────────────────────
// 客户端视图
// ─────────────────────────────────────────────────────────────