/**
 * 爬塔战斗：把一场战斗接到现有引擎上。
 *
 * 共用牌堆天然成立——引擎的 `GameState.deck` / `discard` 本就是双方共用一副。
 * 本文件负责：按座次建局、发初始手牌、注入技能 / 战法 / 消耗品、在每步 AI 行动前
 * 施加爬塔规则（轮次狂暴、己方轮次计数、休整回场），并判定关卡胜负。
 */
import {
    BasicCardName,
    Card,
    EquipmentCardName,
    Faction,
    GameMode,
    GamePhase,
    GameState,
    Player,
    SeatRole,
    TrickCardName,
    TrickType,
    TurnPhase,
} from 'sgsoffline-shared'
import { drawCards as drawCardsRaw } from '../../engine/deck'
import { addLog, createGeneralInstance, getAttackRange, hasSkillOnGeneral } from '../../engine/game-state'
import { chainGeneral, dealDamage, registerDamageHook } from '../../engine/game-actions/damage'
import {
    registerDrawPhaseHook,
    registerIronChainHook,
    registerNegateResolvedHook,
    registerSlashDodgedHook,
    registerSlashPreHook,
} from '../../engine/rule-hooks'
import { cardFullName } from '../../engine/card-utils'
import { getGeneralById, getPoolPreference } from '../../engine/generals'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../engine/local-match'
import { setRandomSeed, randomInt, shuffleInPlace } from '../../engine/rng'
import { runSelfPlayLoop } from '../../engine/selfplay-loop'
import { resetSkillUses } from '../../engine/skill-limit'
import { runTurnStart } from '../../engine/turn-manager'

/** 牌堆与弃牌区都空时跳过摸牌并记日志（§2 公用牌堆） */
function drawCards(state: GameState, count: number) {
    const drawn = drawCardsRaw(state, count)
    if (count > 0 && drawn.length < count && state.deck.length === 0 && state.discard.length === 0) {
        addLog(state, '公用牌堆与弃牌区均已耗尽，本次摸牌中断')
    }
    return drawn
}

/** 休整：己方角色阵亡后第 3 个己方轮次回到战斗 */
export const REST_ROUNDS = 3
export const REST_HP = 3
export const REST_HAND = 3

export type VictoryKind = 'kill' | 'survive' | 'guard' | 'tieUp' | 'decapitate'
export type BattleOutcome = 'win' | 'lose' | 'timeout'

/** 关卡胜利条件（§8.1） */
export interface VictorySpec {
    kind: VictoryKind
    /** survive / guard：坚持到的己方轮次 */
    rounds?: number
    /** tieUp：连续几个敌方行动轮未造成伤害即胜 */
    streak?: number
    /** 失败条件：我方被击破达到该次数即败（虎牢关 X=2） */
    loseOnBroken?: number
    /** decapitate：斩将目标；原型只支持 'highest'（敌方体力上限最高者） */
    decapitate?: 'highest'
    /** 混合条件（§8.1）：除主条件外，坚守到该己方轮次同样算胜 */
    orSurvive?: number
}

export const KILL_VICTORY: VictorySpec = { kind: 'kill' }

/**
 * 首领阶段的强制转换（§6.2 虎牢关）：体力降到阈值时立即暴怒，
 * 回血、行动序重置、伤害加成，用于打断玩家即将完成的牵制条件。
 */
export interface PhaseShiftSpec {
    /** 首领体力 ≤ 该值时触发 */
    hpAt: number
    /** 转换后体力回复到（不超过上限） */
    healTo: number
    /** 暴怒形态：敌方造成的伤害 +N */
    damageBonus: number
    /** 转换时重置插入行动的计数与已用次数 */
    resetOrder?: boolean
}

/**
 * 敌人自带战法落到战斗结算的效果。字段双向：正向是敌方增益，`warm*` 是对我方的压制。
 * 敌方只能拿 `ENEMY_TACTICS` 里的战法，每条都映射到真实结算的机械效果。
 */
export interface EnemyMods {
    /** 敌方造成的伤害 +N */
    damage?: number
    /** 敌方摸牌阶段 +N */
    draw?: number
    /** 敌方出【杀】次数 +N */
    slashPlus?: number
    /** 敌方起始手牌 +N（可为负） */
    startHand?: number
    /** 敌方体力上限 +N（可为负） */
    maxHp?: number
    /** 敌方【杀】无视我方防具 */
    ignoreWarmArmor?: boolean
    /** 我方体力上限 -N */
    warmMaxHpMinus?: number
    /** 我方起始手牌 -N */
    warmHandMinus?: number
    /** 我方出【杀】次数 -N（最低 1 次） */
    warmSlashMinus?: number
    /** 第 N 轮内我方不能出【杀】 */
    holdWarmRounds?: number
    /** 我方角色阵亡时敌方全体摸 N 张 */
    warmDownDraw?: number
    /** 我方空手回合开始受到 N 点伤害 */
    emptyHandBurn?: number
}

/** 战法池里敌方也能拿的那部分（其余战法依赖「我方」视角，不进敌方池） */
export const ENEMY_TACTICS: Record<string, EnemyMods> = {
    胆量剥夺: { warmSlashMinus: 1 },
    隔山打牛: { ignoreWarmArmor: true },
    士气剥夺: { warmMaxHpMinus: 1 },
    招募后勤: { draw: 1, startHand: -2 },
    潜龙在渊: { slashPlus: 1 },
    屯粮积草: { startHand: 1 },
    按兵不动: { holdWarmRounds: 1 },
    四面楚歌: { emptyHandBurn: 1 },
    反客为主: { warmDownDraw: 1 },
}

/** 把敌方战法组合成一份建局修正 */
export function enemyModsOf(tactics: string[]): EnemyMods {
    const out: EnemyMods = {}
    for (const label of tactics) {
        const mod = ENEMY_TACTICS[label]
        if (!mod) continue
        out.damage = (out.damage ?? 0) + (mod.damage ?? 0)
        out.draw = (out.draw ?? 0) + (mod.draw ?? 0)
        out.slashPlus = (out.slashPlus ?? 0) + (mod.slashPlus ?? 0)
        out.startHand = (out.startHand ?? 0) + (mod.startHand ?? 0)
        out.maxHp = (out.maxHp ?? 0) + (mod.maxHp ?? 0)
        out.warmMaxHpMinus = (out.warmMaxHpMinus ?? 0) + (mod.warmMaxHpMinus ?? 0)
        out.warmHandMinus = (out.warmHandMinus ?? 0) + (mod.warmHandMinus ?? 0)
        out.warmSlashMinus = (out.warmSlashMinus ?? 0) + (mod.warmSlashMinus ?? 0)
        out.holdWarmRounds = Math.max(out.holdWarmRounds ?? 0, mod.holdWarmRounds ?? 0)
        out.warmDownDraw = (out.warmDownDraw ?? 0) + (mod.warmDownDraw ?? 0)
        out.emptyHandBurn = (out.emptyHandBurn ?? 0) + (mod.emptyHandBurn ?? 0)
        out.ignoreWarmArmor = out.ignoreWarmArmor || mod.ignoreWarmArmor
    }
    return out
}

/** 战法落到战斗结算的效果（§5.3） */
export interface TacticEffects {
    /** 士气剥夺：敌方全体体力上限 -1 */
    enemyMaxHp?: number
    /** 招募后勤：我方起始手牌 -2 */
    warmHand?: number
    /** 以战养战：每击破一名敌人，我方受伤最重者回复该点数体力 */
    onKillHeal?: number
    /** 敌方每名角色每回合摸牌 +N（难度 2 与战法共用） */
    enemyDraw?: number
    /** 胆量剥夺：敌方每名角色每回合出【杀】次数 -N（最低 1 次） */
    enemySlashMinus?: number
    /** 潜龙在渊：我方每名角色每回合出【杀】次数 +N */
    warmSlashPlus?: number
    /** 隔山打牛：我方的【杀】无视敌方防具 */
    ignoreEnemyArmor?: boolean
    /** 淬血：每个己方轮次首次【杀】造成伤害后摸 N 张 */
    cuixueDraw?: number
    /** 我方每名角色每回合摸牌 +N（招募后勤的第二半） */
    warmDraw?: number
    /** 屯粮积草：开局我方全体手牌 +N（与招募后勤叠加） */
    stockpile?: number
    /** 破釜沉舟：我方体力为 1 的角色造成伤害 +N */
    lastStandDamage?: number
    /** 空城之计：我方无手牌角色受到伤害 -N */
    emptyHandGuard?: number
    /** 严刑峻法：每名敌方角色首次受到伤害 +N（每场战斗每人只触发一次） */
    firstHitBonus?: number
    /** 按兵不动：第 N 轮内敌方不能使用【杀】（原型取 1，即第一轮） */
    holdFireRounds?: number
    /** 反客为主：敌方减员时我方全体摸 N 张 */
    onEnemyDeathDraw?: number
    /** 哀兵必胜：我方角色阵亡时其余我方角色摸 N 张 */
    onWarmDownDraw?: number
    /** 坚壁清野：我方有防具的角色受到的【杀】伤害 -N */
    fortifySlash?: number
    /** 围魏救赵：伤害来源手牌 ≥3 时，我方受到的伤害 -N */
    intervene?: number
    /** 以逸待劳：我方角色回合内未出【杀】，回合结束摸 N 张 */
    restraintDraw?: number
    /** 骄兵之计：敌方角色回合内首次造成伤害后，本回合手牌上限 -N */
    overconfidence?: number
    /** 兵贵神速：第 1 轮我方【杀】无距离限制 */
    rapidMarch?: boolean
    /** 火烧连营：我方【火杀】造成伤害时，对另一名敌方造成 N 点火焰伤害 */
    fireLink?: number
    /** 背水一战：我方全体体力上限 -N（仅战斗层直接传参时用；整局走 warmMaxHp） */
    lastStandMaxHp?: number
    /** 背水一战：我方【杀】伤害 +N */
    lastStandSlash?: number
    /** 草木皆兵：敌方初始手牌 -N */
    enemyHandPenalty?: number
    /** 犒赏三军：每轮结束时我方手牌最少者摸 N 张 */
    bountyDraw?: number
    /** 借东风：战斗开始时我方全体各获得 N 张【闪】 */
    dodgeGift?: number
    /** 甲光向日：有防具的我方角色摸牌阶段多摸 N 张 */
    armorDraw?: number
    /** 抚恤：休整回合数 -N */
    restRoundsMinus?: number
    /** 背城借一：我方全体手牌上限 -N */
    handLimitPenalty?: number
    /** 背城借一：每轮首次【杀】伤害 +N */
    firstSlashBonus?: number
    /** 空营：我方角色阵亡时对敌方全体各造成 N 点伤害 */
    deathBlast?: number
    /** 陷阵：对体力值高于自己的敌方使用【杀】伤害 +N */
    higherHpSlash?: number
    /** 断粮：敌方摸牌阶段摸牌数 -N（最低 1 张） */
    enemyDrawMinus?: number
    /** 疑兵之计：敌方每回合首次【杀】须弃 N 张牌，否则该【杀】无效 */
    ambush?: number
    /** 趁火打劫：敌方受到火焰伤害时，我方手牌最少者摸 N 张 */
    fireReward?: number
    /** 先声夺人：战斗开始时敌方每名角色随机弃 N 张手牌 */
    preemptDiscard?: number
    /** 结营：我方角色受伤后，其下个回合开始回复 N 点体力 */
    campHeal?: number
    /** 夜袭：第 1 个己方轮次内我方【杀】伤害 +N */
    nightRaid?: number
    /** 军械整备：装备区有武器的我方角色回合开始摸 N 张牌 */
    armory?: number
    /** 号令三军：手牌少于体力值的我方角色回合开始摸 1 张牌 */
    rally?: boolean
    /** 烽火：我方【杀】造成伤害后，目标随机弃 N 张手牌 */
    beacon?: number
    /** 水淹七军：目标有防具时伤害 +N 并弃置其防具 */
    floodSeven?: number
    /** 以杀止杀：我方【杀】被【闪】抵消后摸 N 张（每个己方轮次限一次） */
    counterDraw?: number
    /** 瓮中捉鳖：对无手牌的敌方造成的伤害 +N */
    emptyTrap?: number
    /** 铁索横江：我方【铁索连环】结算后额外横置 N 名敌方角色 */
    chainExtra?: number
    /** 兵不厌诈：我方【无懈可击】生效后摸 N 张牌 */
    negateDraw?: number
    /** 望梅止渴：体力未满的我方角色回合开始摸 N 张 */
    plumDraw?: number
    /** 退避三舍：第一轮内敌方【杀】距离 +N */
    retreatRange?: number
    /** 抛砖引玉：我方角色闪避【杀】后摸 N 张 */
    brickDraw?: number
    /** 四两拨千斤：我方闪避【杀】后攻击者弃 N 张（每己方轮次一次） */
    deflectDiscard?: number
    /** 连环计：我方使用【铁索连环】后摸 N 张 */
    chainDraw?: number
    /** 增兵减灶：我方全体手牌上限 +N */
    handLimitBonus?: number
    /** 增兵减灶：我方摸牌阶段 -N */
    warmDrawMinus?: number
    /** 釜底抽薪：敌方每名角色首个回合摸牌 -N */
    enemyFirstDrawMinus?: number
    /** 李代桃僵：我方阵亡时体力最低者回复 N 点 */
    lastGaspHeal?: number
    /** 擒贼擒王：对敌方体力上限最高者伤害 +N */
    kingSlayer?: number
    /** 调虎离山：第一轮内座次最靠前的敌方只能指定自己 */
    tigerTrick?: boolean
    /** 四面楚歌：敌方空手回合开始受到 N 点伤害 */
    emptyHandBurn?: number
    /** 关门捉贼：每个己方轮次限一次，我方【杀】不能被响应 */
    lockGate?: boolean
    /** 暗度陈仓：每场战斗首次【杀】无距离且不计次数 */
    secretPass?: boolean
    /** 轻兵疾进：手牌数少于体力值时造成的伤害 +N */
    lowHandDamage?: number
    /** 困兽犹斗：体力 ≤2 时造成的伤害 +N */
    woundedDamage?: number
    /** 因势利导：技能（无牌来源）直接造成的伤害 +N */
    skillDamage?: number
    /** 以夷制夷：【南蛮入侵】伤害 +N */
    barbarianDamage?: number
    /** 勇冠三军：【决斗】伤害 +N */
    duelDamage?: number
    /** 玉石俱焚：每轮首次受到伤害后，对所有敌方各造成 N 点伤害 */
    reboundDamage?: number
    /** 绝处逢生：回合外失去最后一张手牌后摸 N 张 */
    lastHandLostDraw?: number
    /** 厚积薄发：手牌上限 + 本回合摸牌阶段摸牌数的一半 */
    drawHandLimit?: boolean
    /** 料事如神：敌方角色于判定阶段判定时，我方全体摸 N 张 */
    judgeDraw?: number
    /** 据险观变：敌方角色于其回合没有使用过牌时，我方全体摸 N 张 */
    idleRoundDraw?: number
    /** 养精蓄锐：己方角色回复体力后摸 N 张 */
    healDraw?: number
    /** 以血还血：己方角色回复体力后，对随机一名敌方造成 N 点伤害 */
    healBlast?: number
    /** 锁江连舟：己方使用【铁索连环】可指定任意名角色为目标 */
    chainAnyTargets?: boolean
    /** 藏锋敛锐：满体力时可以用【桃】改为获得 1 点护甲，手牌上限 +护甲数 */
    peachArmor?: boolean
}

export interface BattleOptions {
    seed: number
    /** 本局共用牌堆（会被洗牌，调用方不必保留顺序） */
    deck: Card[]
    warmIds: string[]
    coolIds: string[]
    /** 护卫目标：作为我方额外角色入场，不参与养成 */
    npcId?: string
    /** 与我方武将一一对应的入场体力（不足时按体力上限） */
    warmStartHp?: number[]
    /** 与我方武将一一对应的入场体力上限（整局修正，如背水一战） */
    warmMaxHp?: number[]
    /** 与我方武将一一对应的额外技能 */
    warmSkills?: string[][]
    /** 开局装备（下标对应 warmIds） */
    warmEquip?: { index: number; card: Card }[]
    /** 开局额外手牌（下标对应 warmIds） */
    warmExtraHand?: { index: number; card: Card }[]
    initialHand?: number
    /** 从第几个己方轮次开始获得〖狂暴〗 */
    frenzyThreshold?: number
    enemyExtraHand?: number
    enemyExtraMaxHp?: number
    /** 敌方每回合额外摸牌（难度 2） */
    enemyExtraDraw?: number
    /** 本战役是否用休整替代阵亡；true 才有人回场 */
    restEnabled?: boolean
    /** 休整回场所需的己方轮次（默认 3，战法「抚恤」可减） */
    restRounds?: number
    /** 敌方波次：场上敌人被清空后按顺序补位（过五关斩六将） */
    waves?: string[]
    /** 波次补位时的登场手牌数（缺省 4） */
    waveHand?: number
    /** 敌方开局全部横置（赤壁·联军视角） */
    enemyChained?: boolean
    /** 敌方先手（逍遥津·孙权 / 乌巢·曹操） */
    enemyFirst?: boolean
    /** 我方主将开局装备【八卦阵】（街亭·蜀军据山） */
    warmArmorGift?: number
    /** 敌方全体手牌上限 -N（街亭·魏军断汲道） */
    enemyHandLimitMinus?: number
    /** 敌方【杀】指定我方后，我方全体摸 N 张（草船借箭·孔明） */
    enemySlashDraw?: number
    /** 我方全体体力上限 +N（乌巢·袁绍守粮待援） */
    warmMaxHpBonus?: number
    /** 赤壁·曹操：连环（满血者以 1 点体力换队友 1 点回复） */
    warmChain?: boolean
    /** 定军山·黄忠 / 下邳·吕布：我方【杀】无距离限制 */
    warmSlashNoRange?: boolean
    /** 界桥·麴义 / 下邳·吕布：每个己方轮次首张【杀】不能被【闪】响应 */
    warmAvoidSlash?: boolean
    /** 夷陵·刘备：连营（每名我方角色每场首次阵亡改为保留 1 点体力） */
    lastStandSave?: boolean
    /** 夷陵·陆逊：火攻（我方火焰伤害 +N 并横置目标） */
    fireBonus?: number
    /** 下邳·曹操：水淹（每个己方轮次结束时敌方全体随机弃 N 张） */
    roundEndDiscard?: number
    /** 定军山·夏侯渊：分兵（轮末手牌最多者弃 1 张、最少者摸 1 张） */
    shareHand?: boolean
    /** 潼关·马超：我方【杀】造成伤害后，目标下一回合不能使用【杀】 */
    hitSilence?: boolean
    /** 潼关·曹操：每个己方轮次开始时，敌方手牌最多者随机弃 N 张 */
    roundStartDiscardMost?: number
    /** 五丈原·孔明：我方无人受伤的轮次结束时全体摸 N 张 */
    calmRoundDraw?: number
    /** 五丈原·司马懿：我方受伤后反击来源 N 点伤害（每人每轮一次） */
    damageReflect?: number
    /** 石亭·陆逊：敌方减员时我方全体摸 N 张 */
    killDraw?: number
    /** 东兴·丁奉：手牌 ≤2 的我方角色回合开始摸 N 张 */
    lowHandDraw?: number
    /** 陈仓·孔明：我方【杀】伤害 +N */
    warmSlashBonus?: number
    /** 陈仓·郝昭：每名我方角色每场首次受伤减免 */
    firstDamageGuard?: number
    /** 白狼山·张辽：开战先制伤害 */
    openingStrike?: number
    /** 石亭·曹休：我方残血时受到的伤害减免 */
    lowHpGuard?: number
    /** 濡须口·朱桓：敌方全体体力上限 -N */
    enemyMaxHpMinus?: number
    /** 濡须口·曹仁：轮初抽敌一手牌、补我方最穷者 */
    roundStartDrain?: boolean
    /** 洮西·姜维：击杀后本回合【杀】不计次数 */
    killRampage?: boolean
    /** 段谷·邓艾：轮初查看并弃置敌方一张【杀】 */
    scoutDiscard?: boolean
    /** 兴势·王平：手牌不亏时本回合首张【杀】不可响应 */
    bulwark?: number
    /** 南郡·周瑜：受伤后手牌最少者摸 N 张（每己方轮次一次） */
    hurtDraw?: number
    /** 兴势·曹爽：轮初破坏敌方装备 */
    breakSupply?: boolean
    /** 段谷·姜维：缺员加伤 */
    lonelySlash?: number
    /** 特殊行动：该武将不参与常规座次，而是在我方角色回合结束后插入行动 */
    specialActorId?: string
    /** 特殊行动每累计几次我方角色回合后插入一次（缺省 1） */
    specialEvery?: number
    /** 特殊行动最多插入几次（缺省不限） */
    specialLimit?: number
    /** 敌方开局装备（下标对应 coolIds） */
    enemyEquip?: { index: number; card: Card }[]
    /** 敌方自带战法（难度 4 的额外战法 / 战役敌人组合），按 label 传入 */
    enemyTactics?: string[]
    /** 界面顶部简报的来源文本（战役名 / 环境 / 胜��条件 / 我方战法） */
    brief?: { label: string; env?: string; victory: string; warmTactics: string[] }
    victory?: VictorySpec
    /** 首领阶段转换（虎牢关） */
    phaseShift?: PhaseShiftSpec
    tactic?: TacticEffects
    maxSteps?: number
    maxRounds?: number
    /** 交互式建局：规则钩子装好后把控制权交给调用方，本函数不跑循环、不释放钩子 */
    handoff?: (session: BattleHandoff) => void
}

export interface BattleHandoff {
    state: GameState
    ctx: RogueContext
    /** 释放本场注册的全部钩子（结束或放弃战斗时必须调用） */
    dispose: () => void
}

/** 战斗界面顶部简报（爬塔模式专用；其他模式没有） */
export interface RogueBrief {
    /** 战役 / 节点名 */
    label: string
    /** 战役环境说明 */
    env?: string
    /** 胜利条件（人话） */
    victory: string
    /** 敌方战法 */
    enemyTactics: string[]
    /** 敌方开局装备 */
    enemyEquip: string[]
    /** 我方战法 */
    warmTactics: string[]
    /** 狂暴从第几个己方轮次开始 */
    frenzyThreshold: number
    /** 本战是否用休整替代阵亡 */
    restEnabled: boolean
}

/** 胜利条件的人话描述（界面与战前���报共用） */
export function victoryLabel(v: VictorySpec): string {
    switch (v.kind) {
        case 'survive': return `坚守至第 ${v.rounds ?? 6} 个己方轮次`
        case 'guard': return `护卫目标存活至第 ${v.rounds ?? 5} 个己方轮次`
        case 'tieUp': return `连续 ${v.streak ?? 2} 个敌方行动轮未对我方造成伤害，或在敌方判定区放 2 张延时锦囊`
        case 'decapitate': return '斩将：击破敌方体力上限最高的角色'
        default: return '击破敌方全体'
    }
}

/** 交互式战斗：由界面逐出牌 / 逐步驱动，胜负仍按关卡条件判定 */
export interface BattleSession {
    state: GameState
    ctx: RogueContext
    /** 界面顶部展示的关键信息（战役、战法、胜利条件、狂暴阈值） */
    brief: RogueBrief
    /** 每步引擎推进前调用：记录阵亡并结算轮次规则 */
    beforeAct: () => void
    /** 本场是否已分出胜负 */
    finished: () => boolean
    /** 场上敌人清空且仍有待命波次时补位 */
    nextWave: () => boolean
    /** 结束本场：补记阵亡、释放钩子并产出结果 */
    finish: () => BattleResult
}

export interface BattleResult {
    ok: boolean
    winner?: Faction
    outcome: BattleOutcome
    reason: string
    rounds: number
    ownRounds: number
    steps: number
    /** 我方被击破次数（虎牢关式失败条件的计数口径） */
    broken: number
    /** 休整结束、重新回到战斗的人次 */
    revived: number
    frenzyLevel: number
    /** 战斗结束时的我方体力（与 warmIds 对齐，NPC 不在此列） */
    warmHp: number[]
    state: GameState
}

function seatRoles(count: number): SeatRole[] {
    const roles: SeatRole[] = [SeatRole.COMMANDER, SeatRole.FLANK_A, SeatRole.FLANK_B]
    return roles.slice(0, count)
}

function nameOf(g: GameState['generals'][number]): string {
    return getGeneralById(g.generalId)?.name ?? g.generalId
}

/** 从共用牌堆（优先）或弃牌区取一张指定牌名的牌 */
function takeCardByName(state: GameState, name: Card['name']): Card | undefined {
    let i = state.deck.findIndex(c => c.name === name)
    if (i >= 0) return state.deck.splice(i, 1)[0]
    i = state.discard.findIndex(c => c.name === name)
    if (i >= 0) return state.discard.splice(i, 1)[0]
    return undefined
}

/** 建局：按座次放武将、发初始手牌、开始第 1 大回合 */
export function createRoguelikeBattle(opts: BattleOptions): GameState {
    setRandomSeed(opts.seed)
    const tactic = opts.tactic ?? {}
    const mods = { extraHand: opts.enemyExtraHand ?? 0, extraMaxHp: opts.enemyExtraMaxHp ?? 0 }
    const enemyMods = enemyModsOf(opts.enemyTactics ?? [])
    const players: Record<string, Player> = {
        [HUMAN_PLAYER_ID]: { id: HUMAN_PLAYER_ID, nickname: '我方', faction: Faction.WARM, connected: true },
        [AI_PLAYER_ID]: { id: AI_PLAYER_ID, nickname: '敌方', faction: Faction.COOL, connected: true },
    }
    const state: GameState = {
        roomId: 'roguelike',
        phase: GamePhase.PLAYING,
        mode: GameMode.CLASSIC,
        poolVersion: getPoolPreference(),
        players,
        warmPlayerId: HUMAN_PLAYER_ID,
        coolPlayerId: AI_PLAYER_ID,
        generals: [],
        deck: [],
        discard: [],
        turnPhase: TurnPhase.TURN_START,
        activePlayerFaction: Faction.WARM,
        activeGeneralIndex: -1,
        attackUsedThisTurn: 0,
        pendingResponseQueue: [],
        roundState: { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 0 },
        log: [],
    }

    const warmIds = opts.npcId ? [...opts.warmIds, opts.npcId] : [...opts.warmIds]
    for (const [ids, faction, playerId] of [
        [warmIds, Faction.WARM, HUMAN_PLAYER_ID],
        [opts.coolIds, Faction.COOL, AI_PLAYER_ID],
    ] as const) {
        const roles = seatRoles(ids.length)
        ids.forEach((id, i) => {
            const def = getGeneralById(id)
            if (!def) return
            state.generals.push(createGeneralInstance(def, playerId, faction, roles[i] ?? SeatRole.FLANK_B))
        })
    }

    // 入场体力：跨战斗保留上次的剩余体力，阵亡者以一半上限登场
    const warmInstances = state.generals.filter(g => g.faction === Faction.WARM)
    warmInstances.forEach((g, i) => {
        const max = opts.warmMaxHp?.[i]
        if (max !== undefined) g.maxHp = Math.max(1, Math.min(g.maxHp, max))
        const hp = opts.warmStartHp?.[i]
        if (hp !== undefined) g.hp = Math.max(1, Math.min(g.maxHp, hp))
        g.hp = Math.min(g.hp, g.maxHp)
    })

    // 战役「乌巢·袁绍」：守粮待援，我方全体体力上限 +N
    if ((opts.warmMaxHpBonus ?? 0) > 0) {
        for (const g of warmInstances) {
            g.maxHp += opts.warmMaxHpBonus as number
            g.hp += opts.warmMaxHpBonus as number
        }
        addLog(state, `【守粮待援】我方全体体力上限 +${opts.warmMaxHpBonus}`)
    }

    // 背水一战：我方全体体力上限 -N（只影响本场战斗）
    if (tactic.lastStandMaxHp) {
        for (const g of warmInstances) {
            g.maxHp = Math.max(1, g.maxHp - tactic.lastStandMaxHp)
            g.hp = Math.min(g.hp, g.maxHp)
        }
        addLog(state, `【背水一战】我方全体体力上限 -${tactic.lastStandMaxHp}`)
    }

    // 敌方战法「士气剥夺」：我方全体体力上限 -N
    if ((enemyMods.warmMaxHpMinus ?? 0) > 0) {
        for (const g of warmInstances) {
            g.maxHp = Math.max(1, g.maxHp - (enemyMods.warmMaxHpMinus as number))
            g.hp = Math.min(g.hp, g.maxHp)
        }
        addLog(state, `【敌方战法·士气剥夺】我方全体体力上限 -${enemyMods.warmMaxHpMinus}`)
    }

    // 技能：首领战三选一换来的技能写进 acquiredSkills
    warmInstances.forEach((g, i) => {
        for (const skill of opts.warmSkills?.[i] ?? []) {
            if (!g.acquiredSkills.includes(skill)) g.acquiredSkills.push(skill)
        }
    })

    // 难度 3 / 战法「士气剥夺」/ 战役「诱敌分兵」/ 敌方战法：敌方体力上限增减
    const maxHpDelta = mods.extraMaxHp + (tactic.enemyMaxHp ?? 0) - (opts.enemyMaxHpMinus ?? 0) + (enemyMods.maxHp ?? 0)
    if (maxHpDelta !== 0) {
        for (const g of state.generals) {
            if (g.faction !== Faction.COOL) continue
            g.maxHp = Math.max(1, g.maxHp + maxHpDelta)
            g.hp = Math.max(1, Math.min(g.hp, g.maxHp))
        }
    }

    // 战役「街亭·魏军」：绝其汲道，敌方全体手牌上限 -N
    if ((opts.enemyHandLimitMinus ?? 0) > 0) {
        for (const g of state.generals) {
            if (g.faction !== Faction.COOL) continue
            g.handLimitPenalty = (g.handLimitPenalty ?? 0) + (opts.enemyHandLimitMinus as number)
        }
        addLog(state, `【绝其汲道】敌方全体手牌上限 -${opts.enemyHandLimitMinus}`)
    }

    state.deck = shuffleInPlace([...opts.deck])

    // 战役「街亭·蜀军」：据山扎营，主将开局装备【八卦阵】（共用牌堆里只有一张）
    if ((opts.warmArmorGift ?? 0) > 0) {
        const holder = warmInstances[0]
        const armor = takeCardByName(state, EquipmentCardName.EIGHT_TRIGRAMS as Card['name'])
        if (holder && armor && !holder.equip.armor) {
            holder.equip.armor = armor
            addLog(state, `【据山扎营】【${nameOf(holder)}】开局装备【八卦阵】`)
        }
    }
    const baseHand = Math.max(0, (opts.initialHand ?? 4) + (tactic.warmHand ?? 0) + (tactic.stockpile ?? 0)
        - (enemyMods.warmHandMinus ?? 0))
    const enemyPenalty = tactic.enemyHandPenalty ?? 0
    for (const g of state.generals) {
        const extra = g.faction === Faction.COOL ? mods.extraHand + (enemyMods.startHand ?? 0) - enemyPenalty : 0
        g.hand = drawCards(state, Math.max(0, baseHand + extra))
    }

    // 消耗品：开局装备已在装备区，开局额外手牌直接入手
    for (const { index, card } of opts.warmEquip ?? []) {
        const g = warmInstances[index]
        if (g && card.equipSlot) g.equip[card.equipSlot] = card
    }
    for (const { index, card } of opts.warmExtraHand ?? []) {
        warmInstances[index]?.hand.push(card)
    }

    // 敌方开局装备：从战役配置里取，装备槽由牌本身决定
    const coolInstances = state.generals.filter(g => g.faction === Faction.COOL)
    for (const { index, card } of opts.enemyEquip ?? []) {
        const g = coolInstances[index]
        if (!g || !card.equipSlot) continue
        g.equip[card.equipSlot] = card
        addLog(state, `【${nameOf(g)}】开局装备${cardFullName(card)}`)
    }
    if (opts.enemyTactics && opts.enemyTactics.length > 0) {
        addLog(state, `敌方战法：${opts.enemyTactics.join('、')}`)
    }

    // 战法「借东风」：开场我方全体各获得 N 张【闪】（从共用牌堆 / 弃牌区取，取不到就跳过）
    if ((tactic.dodgeGift ?? 0) > 0) {
        let given = 0
        for (const g of warmInstances) {
            for (let i = 0; i < (tactic.dodgeGift ?? 0); i++) {
                const card = takeCardByName(state, BasicCardName.DODGE)
                if (!card) break
                g.hand.push(card)
                given++
            }
        }
        if (given > 0) addLog(state, `【借东风】我方共获得 ${given} 张【闪】`)
    }

    // 战法「先声夺人」：战斗开始时敌方每人随机弃 N 张手牌
    if ((tactic.preemptDiscard ?? 0) > 0) {
        for (const g of state.generals) {
            if (g.faction !== Faction.COOL) continue
            for (let i = 0; i < (tactic.preemptDiscard ?? 0) && g.hand.length > 0; i++) {
                const [card] = g.hand.splice(randomInt(g.hand.length), 1)
                state.discard.push(card)
            }
        }
        addLog(state, `【先声夺人】敌方每人随机弃 ${tactic.preemptDiscard} 张手牌`)
    }

    // 战法「背城借一」：我方全体手牌上限 -N（代价，由【杀】加伤换回来）
    if ((tactic.handLimitPenalty ?? 0) > 0) {
        for (const g of warmInstances) {
            g.handLimitPenalty = (g.handLimitPenalty ?? 0) + (tactic.handLimitPenalty ?? 0)
        }
        addLog(state, `【背城借一】我方全体手牌上限 -${tactic.handLimitPenalty}`)
    }

    // 战法「增兵减灶」：我方全体手牌上限 +N（handLimitPenalty 为负即上限增加）
    if ((tactic.handLimitBonus ?? 0) > 0) {
        for (const g of warmInstances) {
            g.handLimitPenalty = (g.handLimitPenalty ?? 0) - (tactic.handLimitBonus ?? 0)
        }
        addLog(state, `【增兵减灶】我方全体手牌上限 +${tactic.handLimitBonus}`)
    }

    // 战役「兴势·王平」：多张旗帜，我方全体手牌上限 +2
    if ((opts.bulwark ?? 0) > 0) {
        for (const g of warmInstances) {
            g.handLimitPenalty = (g.handLimitPenalty ?? 0) - 2
        }
        addLog(state, '【多张旗帜】我方全体手牌上限 +2')
    }

    // 战法「隔山打牛」：我方的【杀】无视敌方防具。防具只提供被动减伤，
    // 把敌方防具移出装备区与“我方每次用【杀】都无视它”等价。
    if (tactic.ignoreEnemyArmor) {
        for (const g of state.generals) {
            if (g.faction !== Faction.COOL) continue
            const armor = g.equip.armor
            if (!armor) continue
            state.discard.push(armor)
            g.equip.armor = undefined
            addLog(state, `【隔山打牛】【${getGeneralById(g.generalId)?.name ?? g.generalId}】的【${armor.name}】失效`)
        }
    }

    // 敌方战法「隔山打牛」：我方的防具对敌方的【杀】失效（与我方同名战法对称）
    if (enemyMods.ignoreWarmArmor) {
        for (const g of warmInstances) {
            const armor = g.equip.armor
            if (!armor) continue
            state.discard.push(armor)
            g.equip.armor = undefined
            addLog(state, `【敌方战法·隔山打牛】【${nameOf(g)}】的${cardFullName(armor)}被穿透`)
        }
    }

    // 锁江连舟：我方【铁索连环】可指定任意名角色为目标（引擎侧开关 ironChainAnyTargets）
    if (tactic.chainAnyTargets) {
        for (const g of warmInstances) g.ironChainAnyTargets = true
        addLog(state, '【锁江连舟】我方【铁索连环】可指定任意名角色为目标')
    }
    // 藏锋敛锐：满体力时可以用【桃】，改为获得 1 点护甲
    if (tactic.peachArmor) {
        for (const g of warmInstances) g.peachToArmor = true
        addLog(state, '【藏锋敛锐】我方满体力时可以用【桃】改为获得护甲')
    }

    state.generals.forEach(g => resetSkillUses(g))

    // 虎牢关的特殊行动：吕布不参与常规座次，在我方每名角色行动后插入一次
    if (opts.specialActorId) {
        const actorIndex = state.generals.findIndex(g => g.generalId === opts.specialActorId)
        if (actorIndex >= 0) {
            state.specialActions = [{
                actorIndex,
                afterFaction: Faction.WARM,
                every: opts.specialEvery ?? 1,
                counter: 0,
                used: 0,
                limit: opts.specialLimit,
                excludeFromSeats: true,
            }]
            const actorName = getGeneralById(opts.specialActorId)?.name ?? opts.specialActorId
            addLog(state, `【特殊行动】【${actorName}】不参与常规座次，每名我方角色行动后插入一次`)
        }
    }

    // 战役「赤壁」：敌方开局全部横置
    if (opts.enemyChained) {
        for (const g of state.generals) {
            if (g.faction === Faction.COOL) g.chained = true
        }
        addLog(state, '【赤壁】敌方全体开局横置')
    }

    // 战役「合肥逍遥津」：敌方先手
    if (opts.enemyFirst) {
        const firstEnemy = state.generals.findIndex(g => g.faction === Faction.COOL)
        state.roundState.firstMover = Faction.COOL
        state.activePlayerFaction = Faction.COOL
        state.activeGeneralIndex = firstEnemy >= 0 ? firstEnemy : 0
        addLog(state, `═══ 第 1 大回合开始 ═══ 敌方先手（狂暴阈值第 ${opts.frenzyThreshold ?? 8} 轮）`)
        if (state.pendingResponseQueue.length === 0) runTurnStart(state)
        return state
    }

    state.activeGeneralIndex = 0
    state.activePlayerFaction = Faction.WARM
    addLog(state, `═══ 第 1 大回合开始 ═══ 我方先手（狂暴阈值第 ${opts.frenzyThreshold ?? 8} 轮）`)
    if (state.pendingResponseQueue.length === 0) runTurnStart(state)
    return state
}

interface RogueContext {
    threshold: number
    /* istanbul ignore next */
    lastRound: number
    frenzyLevel: number
    broken: number
    revived: number
    /** 只有带休整机制的战役才会排回场时间 */
    restEnabled: boolean
    /** 已计入击破的武将下标（避免反复计数） */
    deadSeen?: Set<number>
    /** 武将下标 → 预计回场的己方轮次 */
    restAt: Map<number, number>
    /** 己方轮次：我方全体各行动一次算一轮 */
    ownRound: number
    lastFaction?: Faction
    victory: VictorySpec
    /** 敌方自带战法的效果（难度 4 / 战役组合） */
    enemyMods: EnemyMods
    /** 首领阶段转换（虎牢关） */
    phaseShift?: PhaseShiftSpec
    /** 阶段转换是否已触发 */
    phaseDone: boolean
    /** 暴怒形态的伤害加成 */
    phaseDamage: number
    /** 护卫目标在 generals 里的下标 */
    npcIndex?: number
    /** 本次敌方行动轮是否已对我方造成伤害（牵制条件的计数） */
    enemyDamaged: boolean
    tieStreak: number
    /** 战法「以战养战」：每击破一名敌人回血量 */
    onKillHeal: number
    /** 上一次结算时的敌方存活数 */
    enemyAlive: number
    /** 敌方每人每回合额外摸牌（难度 2） */
    enemyDraw: number
    /** 我方每人每回合额外摸牌（招募后勤） */
    warmDraw: number
    /** 胆量剥夺：敌方出【杀】次数 -1 */
    danliang: boolean
    /** 潜龙在渊：我方出【杀】次数 +1 */
    qianlong: boolean
    /** 淬血：每轮首次【杀】造成伤害后摸牌数 */
    cuixueDraw: number
    /** 淬血本轮是否已触发 */
    cuixueRound: number
    /** 已按回合结算过的 turnSerial，避免每步重复 */
    lastTurnSerial: number
    /** 破釜沉舟：我方 1 血角色造成伤害 +N */
    lastStandDamage: number
    /** 空城之计：我方无手牌角色受到伤害 -N */
    emptyHandGuard: number
    /** 严刑峻法：敌方每名角色首次受伤 +N（整场战斗只触发一次） */
    firstHitBonus: number
    /** 严刑峻法已生效的角色下标 */
    firstHitSeen: Set<string>
    /** 按兵不动：第 N 轮内敌方不能出【杀】（ownRound < N 时生效） */
    holdFireRounds: number
    /** 反客为主：敌方减员时我方全体摸 N 张 */
    onEnemyDeathDraw: number
    /** 哀兵必胜：我方阵亡时其余我方角色摸 N 张 */
    onWarmDownDraw: number
    /** 坚壁清野：我方有防具角色受到的【杀】伤害 -N */
    fortifySlash: number
    /** 围魏救赵：来源手牌 ≥3 时我方受到伤害 -N */
    intervene: number
    /** 以逸待劳：我方未出【杀】时回合结束摸牌数 */
    restraintDraw: number
    /** 骄兵之计：敌方可加的手牌上限惩罚 */
    overconfidence: number
    /** 骄兵之计本回合已生效（turnSerial:下标） */
    overconfidenceSeen: Set<string>
    /** 骄兵之计本回合已加的手牌上限惩罚：下标 → 数值 */
    overconfidenceMarks: Map<number, number>
    /** 兵贵神速：第 1 轮我方【杀】无距离限制 */
    rapidMarch: boolean
    /** 火烧连营：【火杀】溅射伤害 */
    fireLink: number
    /** 背水一战：【杀】伤害加成 */
    lastStandSlash: number
    /** 以逸待劳：上一个行动者下标 */
    lastActorIndex: number
    /** 以逸待劳：本回合记录的我方出【杀】情况 */
    warmSlashUsed: Map<number, boolean>
    /** 犒赏三军：每轮结束时手牌最少者摸牌数 */
    bountyDraw: number
    /** 背城借一：每轮首次【杀】伤害加成 */
    firstSlashBonus: number
    /** 背城借一：已兑现首杀的轮次 */
    firstSlashRound: number
    /** 空营：我方阵亡时对敌方全体的伤害 */
    deathBlast: number
    /** 陷阵：对体力高于自己者【杀】加伤 */
    higherHpSlash: number
    /** 断粮：敌方摸牌阶段摸牌数减量 */
    enemyDrawMinus: number
    /** 甲光向日：有防具我方摸牌阶段加摸 */
    armorDraw: number
    /** 疑兵之计：敌方每回合首张【杀】须弃的牌数 */
    ambush: number
    /** 疑兵之计已生效的「回合:下标」 */
    ambushSeen: Set<string>
    /** 趁火打劫：敌方受火焰伤害时我方摸牌数 */
    fireReward: number
    /** 抚恤：休整回合数减免 */
    restRoundsMinus: number
    /** 结营：受伤后回复的体力 */
    campHeal: number
    /** 结营：上一回合受过伤、待回合开始回复的我方角色 */
    campWounded: Set<number>
    /** 夜袭：首轮【杀】伤害加成 */
    nightRaid: number
    /** 军械整备：有武器的我方回合开始摸牌数 */
    armory: number
    /** 号令三军：手牌少于体力值时摸牌 */
    rally: boolean
    /** 烽火：【杀】伤害后目标弃牌数 */
    beacon: number
    /** 水淹七军：对有防具目标的加伤 */
    floodSeven: number
    /** 以杀止杀：【杀】被闪避后摸牌数 */
    counterDraw: number
    /** 以杀止杀：最近一次生效的己方轮次 */
    counterRound: number
    /** 瓮中捉鳖：对无手牌目标加伤 */
    emptyTrap: number
    /** 铁索横江：额外横置的敌方人数 */
    chainExtra: number
    /** 兵不厌诈：无懈生效后摸牌数 */
    negateDraw: number
    /** 望梅止渴：受伤角色回合开始摸牌数 */
    plumDraw: number
    /** 退避三舍：第一轮敌方【杀】距离加成 */
    retreatRange: number
    /** 抛砖引玉：我方闪避后摸牌数 */
    brickDraw: number
    /** 四两拨千斤：我方闪避后攻击者弃牌数 */
    deflectDiscard: number
    /** 四两拨千斤：最近一次生效的己方轮次 */
    deflectRound: number
    /** 连环计：我方铁索后摸牌数 */
    chainDraw: number
    /** 增兵减灶：我方摸牌阶段减量 */
    warmDrawMinus: number
    /** 釜底抽薪：敌方首个回合摸牌减量 */
    enemyFirstDrawMinus: number
    /** 釜底抽薪：已结算过首个回合的敌方下标 */
    enemyFirstSeen: Set<number>
    /** 李代桃僵：阵亡时体力最低者回复量 */
    lastGaspHeal: number
    /** 擒贼擒王：对最高体力上限目标的加伤 */
    kingSlayer: number
    /** 调虎离山：第一轮限定最靠前的敌方 */
    tigerTrick: boolean
    /** 四面楚歌：敌方空手回合开始伤害 */
    emptyHandBurn: number
    /** 关门捉贼：我方【杀】不可响应 */
    lockGate: boolean
    /** 关门捉贼：最近一次生效的己方轮次 */
    lockGateRound: number
    /** 暗度陈仓：每场首杀无距离且不计次数 */
    secretPass: boolean
    /** 暗度陈仓：本场是否已兑现 */
    secretUsed: boolean
    /** 待补位的敌方波次 */
    pendingWaves: string[]
    /** 波次补位登场手牌数 */
    waveHand: number
    /** 草船借箭：敌方【杀】后我方全体摸牌数 */
    enemySlashDraw: number
    /** 草船借箭：本己方轮次是否已触发 */
    enemySlashDrawRound: number
    /** 赤壁·曹操：连环 */
    warmChain: boolean
    /** 我方【杀】无距离限制 */
    warmSlashNoRange: boolean
    /** 每个己方轮次首张【杀】不能被【闪】响应 */
    warmAvoidSlash: boolean
    /** 不可闪避已生效的己方轮次 */
    avoidSlashRound: number
    /** 连营：每场每人首次阵亡改为保留 1 点体力 */
    lastStandSave: boolean
    /** 连营：已用掉保命名额的角色下标 */
    lastStandSaved: Set<number>
    /** 火攻：火焰伤害加成 */
    fireBonus: number
    /** 水淹：轮末敌方随机弃牌数 */
    roundEndDiscard: number
    /** 分兵：轮末交换手牌 */
    shareHand: boolean
    /** 潼关·马超：命中后令目标下一回合不能出【杀】 */
    hitSilence: boolean
    /** 潼关·曹操：轮初敌方手牌最多者弃牌数 */
    roundStartDiscardMost: number
    /** 五丈原·孔明：无伤轮次结束时的摸牌数 */
    calmRoundDraw: number
    /** 五丈原·司马懿：受伤反击伤害 */
    damageReflect: number
    /** 五丈原：最近一次我方受伤的己方轮次 */
    warmHurtRound: number
    /** 五丈原：已反击过的角色与轮次 */
    reflectRound: Map<number, number>
    /** 石亭·陆逊：敌方减员时我方摸牌数 */
    killDraw: number
    /** 东兴·丁奉：低手牌补牌数 */
    lowHandDraw: number
    /** 陈仓·孔明：我方【杀】伤害加成 */
    warmSlashBonus: number
    /** 陈仓·郝昭：每名我方角色每场首次受伤减免 */
    firstDamageGuard: number
    /** 陈仓：已用掉首伤减免的角色下标 */
    firstDamageGuarded: Set<number>
    /** 石亭·曹休：我方体力 ≤2 时的受伤减免 */
    lowHpGuard: number
    /** 濡须口·曹仁：轮初抽敌一手牌、补我方最穷者 */
    roundStartDrain: boolean
    /** 洮西·姜维：击杀后本回合【杀】不计次数 */
    killRampage: boolean
    /** 洮西·姜维：被临时放开出杀次数的角色下标 → 赋予时的 turnSerial */
    rampageMarks: Map<number, number>
    /** 段谷·邓艾：轮初查看并弃置敌方一张【杀】 */
    scoutDiscard: boolean
    /** 兴势·王平：手牌不亏时本回合首张【杀】不可响应 */
    bulwark: number
    /** 兴势·王平：不可响应已生效的己方轮次 */
    bulwarkRound: number
    /** 石亭·曹休：每名角色已享减伤的己方轮次 */
    lowHpGuardRound: Map<number, number>
    /** 南郡·周瑜：受伤后补牌数（每己方轮次一次） */
    hurtDraw: number
    /** 南郡·周瑜：本轮是否已触发 */
    hurtDrawRound: number
    /** 兴势·曹爽：轮初破坏敌方装备 */
    breakSupply: boolean
    /** 段谷·姜维：缺员加伤 */
    lonelySlash: number
    /** 玉石俱焚：已反伤的己方轮次 */
    reboundRound: number
    /** 厚积薄发：各角色上次从摸牌阶段获得的手牌上限（按下标，用于撤销） */
    drawLimitMarks: Map<number, number>
    /** 绝处逢生：上一步各角色手牌数（按下标） */
    handSnap: Map<number, number>
    /** 养精蓄锐 / 以血还血：上一步各角色体力（按下标） */
    hpSnap: Map<number, number>
    /** 料事如神：已结算过判定的 turnSerial */
    judgeSeen: Set<number>
    /** 轻兵疾进：手牌少于体力值时的加伤 */
    lowHandDamage: number
    /** 困兽犹斗：体力 ≤2 时的加伤 */
    woundedDamage: number
    /** 因势利导：技能伤害加伤 */
    skillDamage: number
    /** 以夷制夷：【南蛮入侵】加伤 */
    barbarianDamage: number
    /** 勇冠三军：【决斗】加伤 */
    duelDamage: number
    /** 玉石俱焚：每轮首次受伤后的反伤 */
    reboundDamage: number
    /** 绝处逢生：回合外失去最后一张手牌后摸牌数 */
    lastHandLostDraw: number
    /** 厚积薄发：手牌上限随摸牌阶段增长 */
    drawHandLimit: boolean
    /** 料事如神：敌方判定时我方摸牌数 */
    judgeDraw: number
    /** 据险观变：敌方本回合未出牌时我方摸牌数 */
    idleRoundDraw: number
    /** 养精蓄锐：回复体力后摸牌数 */
    healDraw: number
    /** 以血还血：回复体力后的反伤 */
    healBlast: number
    /** 锁江连舟：铁索可指定任意名 */
    chainAnyTargets: boolean
    /** 藏锋敛锐：桃可转护甲、手牌上限随护甲 */
    peachArmor: boolean
    /** 藏甲：各角色上一次计入的手牌上限（按下标） */
    armorLimitMarks: Map<number, number>
    /** 斩将目标下标 */
    decapTargetIndex?: number
    /** 通过特殊行动队列行动的角色下标（不计入己方轮次） */
    specialIndices: Set<number>
    /** 本己方轮次已行动过的角色下标 */
    actedThisRound: Set<number>
    outcome?: BattleOutcome
    reason: string
}

export type { RogueContext }

export function createRogueContext(
    threshold: number,
    startRound: number,
    restEnabled = true,
    victory: VictorySpec = KILL_VICTORY,
    npcIndex?: number,
    enemyMods: EnemyMods = {},
    phaseShift?: PhaseShiftSpec,
): RogueContext {
    return {
        threshold,
        lastRound: startRound,
        frenzyLevel: 0,
        broken: 0,
        revived: 0,
        restEnabled,
        restAt: new Map(),
        ownRound: 0,
        victory,
        enemyMods,
        phaseShift,
        phaseDone: false,
        phaseDamage: 0,
        npcIndex,
        enemyDamaged: false,
        tieStreak: 0,
        onKillHeal: 0,
        enemyAlive: 0,
        enemyDraw: 0,
        warmDraw: 0,
        danliang: false,
        qianlong: false,
        cuixueDraw: 0,
        cuixueRound: 0,
        lastTurnSerial: -1,
        lastStandDamage: 0,
        emptyHandGuard: 0,
        firstHitBonus: 0,
        firstHitSeen: new Set<string>(),
        holdFireRounds: 0,
        onEnemyDeathDraw: 0,
        onWarmDownDraw: 0,
        fortifySlash: 0,
        intervene: 0,
        restraintDraw: 0,
        overconfidence: 0,
        overconfidenceSeen: new Set<string>(),
        overconfidenceMarks: new Map<number, number>(),
        rapidMarch: false,
        fireLink: 0,
        lastStandSlash: 0,
        lastActorIndex: -1,
        warmSlashUsed: new Map<number, boolean>(),
        bountyDraw: 0,
        firstSlashBonus: 0,
        firstSlashRound: -1,
        deathBlast: 0,
        higherHpSlash: 0,
        enemyDrawMinus: 0,
        armorDraw: 0,
        ambush: 0,
        ambushSeen: new Set<string>(),
        fireReward: 0,
        restRoundsMinus: 0,
        campHeal: 0,
        campWounded: new Set<number>(),
        nightRaid: 0,
        armory: 0,
        rally: false,
        beacon: 0,
        floodSeven: 0,
        counterDraw: 0,
        counterRound: -1,
        emptyTrap: 0,
        chainExtra: 0,
        negateDraw: 0,
        plumDraw: 0,
        retreatRange: 0,
        brickDraw: 0,
        deflectDiscard: 0,
        deflectRound: -1,
        chainDraw: 0,
        warmDrawMinus: 0,
        enemyFirstDrawMinus: 0,
        enemyFirstSeen: new Set<number>(),
        lastGaspHeal: 0,
        kingSlayer: 0,
        tigerTrick: false,
        emptyHandBurn: 0,
        lockGate: false,
        lockGateRound: -1,
        secretPass: false,
        secretUsed: false,
        pendingWaves: [],
        waveHand: 4,
        enemySlashDraw: 0,
        enemySlashDrawRound: -1,
        warmChain: false,
        warmSlashNoRange: false,
        warmAvoidSlash: false,
        avoidSlashRound: -1,
        lastStandSave: false,
        lastStandSaved: new Set<number>(),
        fireBonus: 0,
        roundEndDiscard: 0,
        shareHand: false,
        hitSilence: false,
        roundStartDiscardMost: 0,
        calmRoundDraw: 0,
        damageReflect: 0,
        warmHurtRound: -1,
        reflectRound: new Map<number, number>(),
        killDraw: 0,
        lowHandDraw: 0,
        warmSlashBonus: 0,
        firstDamageGuard: 0,
        firstDamageGuarded: new Set<number>(),
        lowHpGuard: 0,
        roundStartDrain: false,
        killRampage: false,
        rampageMarks: new Map<number, number>(),
        scoutDiscard: false,
        bulwark: 0,
        bulwarkRound: -1,
        lowHpGuardRound: new Map<number, number>(),
        hurtDraw: 0,
        hurtDrawRound: -1,
        breakSupply: false,
        lonelySlash: 0,
        reboundRound: -1,
        drawLimitMarks: new Map<number, number>(),
        handSnap: new Map<number, number>(),
        hpSnap: new Map<number, number>(),
        judgeSeen: new Set<number>(),
        lowHandDamage: 0,
        woundedDamage: 0,
        skillDamage: 0,
        barbarianDamage: 0,
        duelDamage: 0,
        reboundDamage: 0,
        lastHandLostDraw: 0,
        drawHandLimit: false,
        judgeDraw: 0,
        idleRoundDraw: 0,
        healDraw: 0,
        healBlast: 0,
        chainAnyTargets: false,
        peachArmor: false,
        armorLimitMarks: new Map<number, number>(),
        specialIndices: new Set<number>(),
        actedThisRound: new Set<number>(),
        reason: '',
    }
}

function finish(state: GameState, ctx: RogueContext, outcome: BattleOutcome, reason: string): void {
    if (ctx.outcome) return
    ctx.outcome = outcome
    ctx.reason = reason
    addLog(state, `${outcome === 'win' ? '【胜利】' : outcome === 'lose' ? '【失败】' : '【超时】'}${reason}`)
}

function delayedTricksOn(state: GameState, index: number): number {
    const g = state.generals[index]
    if (!g) return 0
    return g.judgeZone.filter(c => c.trickType === TrickType.DELAYED).length
}

/** 每步行动前的爬塔规则：己方轮次、狂暴、休整、关卡胜负（导出供单元检查使用） */
export function applyRoundRules(state: GameState, ctx: RogueContext): void {
    settleStep(state, ctx)
}

/** 己方轮次开始：狂暴叠层 + 生存 / 护卫的轮次判定。导出供外部驱动与检查使用 */
export function beginOwnRound(state: GameState, ctx: RogueContext): void {
    if (ctx.outcome) return
    ctx.ownRound++
    const round = ctx.ownRound

    // 上一轮结束时的环境结算
    if (round > 1) {
        if (ctx.roundEndDiscard > 0) {
            for (const g of state.generals) {
                if (g.faction !== Faction.COOL || !g.alive) continue
                for (let i = 0; i < ctx.roundEndDiscard && g.hand.length > 0; i++) {
                    const [card] = g.hand.splice(randomInt(g.hand.length), 1)
                    state.discard.push(card)
                }
            }
            addLog(state, `【水淹】下邳水涨，敌方每人随机弃 ${ctx.roundEndDiscard} 张手牌`)
        }
        if (ctx.shareHand) {
            const warm = state.generals.filter(g => g.faction === Faction.WARM && g.alive
                && !ctx.specialIndices.has(state.generals.indexOf(g)))
            const richest = [...warm].sort((a, b) => b.hand.length - a.hand.length)[0]
            const poorest = [...warm].sort((a, b) => a.hand.length - b.hand.length)[0]
            if (richest && poorest && richest !== poorest && richest.hand.length > 0) {
                const [given] = richest.hand.splice(randomInt(richest.hand.length), 1)
                poorest.hand.push(given)
                addLog(state, `【分兵】${nameOf(richest)} 把 ${cardFullName(given)} 交给 ${nameOf(poorest)}`)
            }
        }
        // 五丈原「屯田久驻」：上一轮我方无人受伤，本轮开始前全体补牌
        if (ctx.calmRoundDraw > 0 && ctx.warmHurtRound !== round - 1) {
            for (const g of state.generals) {
                if (g.faction !== Faction.WARM || !g.alive) continue
                g.hand.push(...drawCards(state, ctx.calmRoundDraw))
            }
            addLog(state, `【屯田久驻】上一轮我方无伤，全体各摸 ${ctx.calmRoundDraw} 张牌`)
        }
    }

    // 潼关「渭南离间」：轮初挑敌方手牌最多的角色弃牌
    if (ctx.roundStartDiscardMost > 0) {
        const handRichest = state.generals
            .filter(g => g.faction === Faction.COOL && g.alive && g.hand.length > 0)
            .sort((a, b) => b.hand.length - a.hand.length)[0]
        if (handRichest) {
            const drop = Math.min(ctx.roundStartDiscardMost, handRichest.hand.length)
            for (let i = 0; i < drop; i++) {
                const [card] = handRichest.hand.splice(randomInt(handRichest.hand.length), 1)
                state.discard.push(card)
            }
            addLog(state, `【渭南离间】${nameOf(handRichest)} 手握最多牌，随机弃 ${drop} 张`)
        }
    }

    // 濡须口「声东击西」：轮初抽敌方最多者一张牌，交给手牌最少的我方
    if (ctx.roundStartDrain) {
        const richest = state.generals
            .filter(g => g.faction === Faction.COOL && g.alive && g.hand.length > 0)
            .sort((a, b) => b.hand.length - a.hand.length)[0]
        const poorest = state.generals
            .filter(g => g.faction === Faction.WARM && g.alive)
            .sort((a, b) => a.hand.length - b.hand.length)[0]
        if (richest && poorest) {
            const [taken] = richest.hand.splice(randomInt(richest.hand.length), 1)
            poorest.hand.push(taken)
            addLog(state, `【声东击西】从【${nameOf(richest)}】抽走 1 张牌，交给【${nameOf(poorest)}】`)
        }
    }

    // 段谷「料敌先机」：轮初看穿敌方一路，弃掉其中一张【杀】
    if (ctx.scoutDiscard) {
        const foes = state.generals.filter(g => g.faction === Faction.COOL && g.alive)
        const mark = foes[randomInt(Math.max(1, foes.length))]
        if (mark) {
            const slashAt = mark.hand.findIndex(c => c.name === BasicCardName.ATTACK)
            if (slashAt >= 0) {
                const [card] = mark.hand.splice(slashAt, 1)
                state.discard.push(card)
                addLog(state, `【料敌先机】看穿【${nameOf(mark)}】的${cardFullName(card)}，已弃置`)
            } else {
                addLog(state, `【料敌先机】看穿【${nameOf(mark)}】手牌 ${mark.hand.length} 张，其中没有【杀】`)
            }
        }
    }

    // 兴势「谷道转运」：轮初破坏敌方一件装备，无装备则受 1 点伤害
    if (ctx.breakSupply) {
        const foes = state.generals.filter(g => g.faction === Faction.COOL && g.alive)
        const mark = foes[randomInt(Math.max(1, foes.length))]
        if (mark) {
            const slot = (['weapon', 'armor', 'minus_horse', 'plus_horse'] as const)
                .find(s => mark.equip[s])
            if (slot) {
                const card = mark.equip[slot]
                if (card) {
                    state.discard.push(card)
                    mark.equip[slot] = undefined
                    addLog(state, `【谷道转运】【${nameOf(mark)}】的${cardFullName(card)}被抛下，装备失效`)
                }
            } else {
                addLog(state, `【谷道转运】【${nameOf(mark)}】无车仅仗，受到 1 点伤害`)
                dealDamage(state, null, mark, 1)
            }
        }
    }

    if (round >= ctx.threshold) {
        ctx.frenzyLevel++
        addLog(state, `【狂暴】第 ${ctx.frenzyLevel} 层：敌方伤害 +1、摸牌 +1`)
        for (const g of state.generals) {
            if (g.faction !== Faction.COOL || !g.alive) continue
            g.hand.push(...drawCards(state, 1))
        }
    }

    // 混合胜利条件：除主条件外，坚守到指定轮次同样算胜
    if (ctx.victory.orSurvive !== undefined && round >= ctx.victory.orSurvive) {
        finish(state, ctx, 'win', `坚守至第 ${round} 个己方轮次`)
        return
    }
    if (ctx.victory.kind === 'survive' && round >= (ctx.victory.rounds ?? 6)) {
        finish(state, ctx, 'win', `坚守至第 ${round} 个己方轮次`)
        return
    }
    if (ctx.victory.kind === 'guard') {
        const npc = ctx.npcIndex !== undefined ? state.generals[ctx.npcIndex] : undefined
        if (!npc || !npc.alive) {
            finish(state, ctx, 'lose', '护卫目标阵亡')
            return
        }
        if (round >= (ctx.victory.rounds ?? 5)) {
            finish(state, ctx, 'win', `护卫目标存活至第 ${round} 个己方轮次`)
        }
    }

    // 犒赏三军：每轮结束时手牌最少的我方角色摸牌
    if (ctx.bountyDraw > 0) {
        const weakest = state.generals
            .filter(g => g.faction === Faction.WARM && g.alive
                && !ctx.specialIndices.has(state.generals.indexOf(g)))
            .sort((a, b) => a.hand.length - b.hand.length)[0]
        if (weakest) {
            weakest.hand.push(...drawCards(state, ctx.bountyDraw))
            addLog(state, `【犒赏三军】【${nameOf(weakest)}】手牌最少，摸 ${ctx.bountyDraw} 张牌`)
        }
    }

    reviveResting(state, ctx)
}

/** 休整：只计己方轮次，3 轮后以 3 点体力、3 张手牌回到战斗 */
function reviveResting(state: GameState, ctx: RogueContext): void {
    for (const g of state.generals) {
        if (g.faction !== Faction.WARM || g.alive) continue
        const idx = state.generals.indexOf(g)
        const returnAt = ctx.restAt.get(idx)
        if (returnAt === undefined) continue
        if (ctx.ownRound < returnAt) continue
        g.alive = true
        g.hp = Math.min(REST_HP, g.maxHp)
        g.hand.push(...drawCards(state, REST_HAND))
        ctx.restAt.delete(idx)
        ctx.revived++
        const name = getGeneralById(g.generalId)?.name ?? g.generalId
        addLog(state, `【休整结束】【${name}】回到战斗：体力 ${g.hp}、手牌 ${g.hand.length}`)
    }
}

/** 【杀】的基础配额（不含技能与状态加成），用于判断胆量剥夺能否再减 */
function slashQuotaBase(g: GameState['generals'][number]): number {
    if (hasSkillOnGeneral(g, 'zhangfei_paoxiao')) return 999
    if (g.equip.weapon?.name === EquipmentCardName.CROSSBOW) return 999
    return 1
}

/** 每名角色回合开始的战法与难度规则，按 turnSerial 幂等 */
function applyTurnStartRules(state: GameState, ctx: RogueContext): void {
    const serial = state.turnSerial ?? 0
    if (serial === ctx.lastTurnSerial) return
    ctx.lastTurnSerial = serial
    // 骄兵之计：上一回合的临时手牌上限惩罚到期
    for (const [idx, amount] of ctx.overconfidenceMarks) {
        const markTarget = state.generals[idx]
        if (markTarget) markTarget.handLimitPenalty = Math.max(0, (markTarget.handLimitPenalty ?? 0) - amount)
    }
    ctx.overconfidenceMarks.clear()
    // 洮西「乘胜追击」的放开只维持当回合，下一个行动者的回合开始前收回
    for (const [idx, serial] of [...ctx.rampageMarks]) {
        if (serial === (state.turnSerial ?? 0)) continue
        const marked = state.generals[idx]
        if (marked) marked.extraSlashCount = 0
        ctx.rampageMarks.delete(idx)
    }
    const g = state.generals[state.activeGeneralIndex]
    if (!g || !g.alive) return
    const name = getGeneralById(g.generalId)?.name ?? g.generalId

    if (g.faction === Faction.COOL) {
        if (ctx.enemyDraw > 0) {
            g.hand.push(...drawCards(state, ctx.enemyDraw))
            addLog(state, `【${name}】摸牌阶段额外摸 ${ctx.enemyDraw} 张`)
        }
        // 敌方自带战法：摸牌与出【杀】次数
        if ((ctx.enemyMods.draw ?? 0) > 0) {
            g.hand.push(...drawCards(state, ctx.enemyMods.draw as number))
            addLog(state, `【敌方战法·招募后勤】【${name}】摸牌阶段额外摸 ${ctx.enemyMods.draw} 张`)
        }
        if ((ctx.enemyMods.slashPlus ?? 0) > 0) {
            g.extraSlashCount = (g.extraSlashCount ?? 0) + (ctx.enemyMods.slashPlus as number)
            addLog(state, `【敌方战法·潜龙在渊】【${name}】本回合出【杀】次数 +${ctx.enemyMods.slashPlus}`)
        }
        // 最低 1 次：基础配额为 1 的角色不再受胆量剥夺影响
        if (ctx.danliang && slashQuotaBase(g) === 1 && (g.extraSlashCount ?? 0) > 0) {
            g.extraSlashCount = (g.extraSlashCount ?? 0) - 1
            addLog(state, `【胆量剥夺】【${name}】本回合出【杀】次数 -1`)
        }
        // 按兵不动：第一轮内敌方不能出【杀】（ownRound 从 0 开始，第 1 轮结束时变 1）
        if (ctx.holdFireRounds > 0 && ctx.ownRound < ctx.holdFireRounds) {
            g.cannotSlashTurn = true
            addLog(state, `【按兵不动】【${name}】第一轮不能使用【杀】`)
        }
        // 调虎离山：第一轮内，座次最靠前的敌方本回合使用牌只能以自己为目标
        if (ctx.tigerTrick && ctx.ownRound < 1) {
            const front = state.generals.find(x => x.faction === Faction.COOL && x.alive)
            if (front === g) {
                g.useOnlySelfTurn = state.turnSerial
                addLog(state, `【调虎离山】【${name}】本回合使用牌只能以自己为目标`)
            }
        }
        // 四面楚歌：没有手牌的敌方回合开始受到伤害
        if (ctx.emptyHandBurn > 0 && g.hand.length === 0) {
            addLog(state, `【四面楚歌】【${name}】没有手牌，受到 ${ctx.emptyHandBurn} 点伤害`)
            dealDamage(state, null, g, ctx.emptyHandBurn)
        }
        return
    }
    if (g.faction !== Faction.WARM) return
    // 敌方自带战法对我方的压制
    if ((ctx.enemyMods.warmSlashMinus ?? 0) > 0 && slashQuotaBase(g) > 1) {
        g.extraSlashCount = Math.max(0, (g.extraSlashCount ?? 0) - (ctx.enemyMods.warmSlashMinus as number))
        addLog(state, `【敌方战法·胆量剥夺】【${name}】本回合出【杀】次数 -${ctx.enemyMods.warmSlashMinus}`)
    }
    if ((ctx.enemyMods.holdWarmRounds ?? 0) > 0 && ctx.ownRound < (ctx.enemyMods.holdWarmRounds as number)) {
        g.cannotSlashTurn = true
        addLog(state, `【敌方战法·按兵不动】【${name}】第一轮不能使用【杀】`)
    }
    if ((ctx.enemyMods.emptyHandBurn ?? 0) > 0 && g.hand.length === 0) {
        addLog(state, `【敌方战法·四面楚歌】【${name}】没有手牌，受到 ${ctx.enemyMods.emptyHandBurn} 点伤害`)
        dealDamage(state, null, g, ctx.enemyMods.emptyHandBurn as number)
    }
    if (ctx.warmDraw > 0) {
        g.hand.push(...drawCards(state, ctx.warmDraw))
        addLog(state, `【${name}】摸牌阶段额外摸 ${ctx.warmDraw} 张`)
    }
    if (ctx.qianlong) g.extraSlashCount = (g.extraSlashCount ?? 0) + 1
    // 东兴「雪中奋短兵」：手牌不足时补牌
    if (ctx.lowHandDraw > 0 && g.hand.length <= 2) {
        g.hand.push(...drawCards(state, ctx.lowHandDraw))
        addLog(state, `【雪中奋短兵】【${name}】手牌不足，摸 ${ctx.lowHandDraw} 张牌`)
    }
    // 赤壁·曹操「连环」：满血者以 1 点体力换体力最低的队友 1 点回复
    if (ctx.warmChain && g.hp >= g.maxHp) {
        const weakest = state.generals
            .filter(x => x !== g && x.faction === Faction.WARM && x.alive && x.hp < x.maxHp)
            .sort((a, b) => a.hp - b.hp)[0]
        if (weakest) {
            g.hp -= 1
            weakest.hp = Math.min(weakest.maxHp, weakest.hp + 1)
            addLog(state, `【连环】【${name}】以 1 点体力令【${nameOf(weakest)}】回复 1 点体力`)
        }
    }
    // 兵贵神速：第 1 轮我方【杀】无距离限制
    if (ctx.rapidMarch && ctx.ownRound < 1) {
        g.slashNoRangeTurn = true
        addLog(state, `【兵贵神速】【${name}】第一轮【杀】无距离限制`)
    }
    // 军械整备：装备区有武器的我方角色回合开始摸牌
    if (ctx.armory > 0 && g.equip.weapon) {
        g.hand.push(...drawCards(state, ctx.armory))
        addLog(state, `【军械整备】【${name}】手握${cardFullName(g.equip.weapon)}，摸 ${ctx.armory} 张牌`)
    }
    // 号令三军：手牌少于体力值则摸牌
    if (ctx.rally && g.hand.length < g.hp) {
        g.hand.push(...drawCards(state, 1))
        addLog(state, `【号令三军】【${name}】手牌少于体力值，摸 1 张牌`)
    }
    // 结营：上回合受过伤的角色回合开始回复体力
    if (ctx.campHeal > 0 && ctx.campWounded.has(state.generals.indexOf(g))) {
        ctx.campWounded.delete(state.generals.indexOf(g))
        const heal = Math.min(ctx.campHeal, g.maxHp - g.hp)
        if (heal > 0) {
            g.hp += heal
            addLog(state, `【结营】【${name}】整顿营寨，回复 ${heal} 点体力`)
        }
    }
    // 望梅止渴：体力未满的角色回合开始摸牌
    if (ctx.plumDraw > 0 && g.hp < g.maxHp) {
        g.hand.push(...drawCards(state, ctx.plumDraw))
        addLog(state, `【望梅止渴】【${name}】体力未满，摸 ${ctx.plumDraw} 张牌`)
    }
}

/**
 * 己方轮次计数：我方存活角色各行动一次算一个完整轮次。
 * 阵亡 / 休整中的角色不再行动，因此不计入分母，否则轮次永远推不满。
 */
function countOwnRound(state: GameState, ctx: RogueContext): void {
    const idx = state.activeGeneralIndex
    const g = state.generals[idx]
    if (!g || g.faction !== Faction.WARM || !g.alive) return
    if (ctx.specialIndices.has(idx)) return
    if (ctx.actedThisRound.has(idx)) return
    ctx.actedThisRound.add(idx)
    const active = state.generals
        .map((x, i) => ({ x, i }))
        .filter(({ x, i }) => x.alive && x.faction === Faction.WARM && !ctx.specialIndices.has(i))
        .map(({ i }) => i)
    if (active.length === 0) return
    if (active.some(i => !ctx.actedThisRound.has(i))) return
    ctx.actedThisRound.clear()
    beginOwnRound(state, ctx)
}

/** 以逸待劳：上一名我方角色回合内未出【杀】，回合结束时摸牌 */
function settleRestraint(state: GameState, ctx: RogueContext): void {
    if (ctx.restraintDraw <= 0) return
    const prev = ctx.lastActorIndex
    if (prev < 0) return
    const g = state.generals[prev]
    if (!g || g.faction !== Faction.WARM || !g.alive) return
    if (ctx.specialIndices.has(prev)) return
    if (ctx.warmSlashUsed.get(prev)) return
    g.hand.push(...drawCards(state, ctx.restraintDraw))
    const name = getGeneralById(g.generalId)?.name ?? g.generalId
    addLog(state, `【以逸待劳】【${name}】回合内未出【杀】，摸 ${ctx.restraintDraw} 张牌`)
}

/** 料事如神：敌方角色于判定阶段判定时，我方全体摸牌 */
export function settleJudgeDraw(state: GameState, ctx: RogueContext): void {
    if (ctx.judgeDraw <= 0) return
    if (state.turnPhase !== TurnPhase.JUDGE) return
    const general = state.generals[state.activeGeneralIndex]
    if (!general || general.faction !== Faction.COOL) return
    const serial = state.turnSerial ?? 0
    if (ctx.judgeSeen.has(serial)) return
    ctx.judgeSeen.add(serial)
    for (const g of state.generals) {
        if (g.faction !== Faction.WARM || !g.alive) continue
        g.hand.push(...drawCards(state, ctx.judgeDraw))
    }
    addLog(state, `【料事如神】【${nameOf(general)}】判定，我方全体各摸 ${ctx.judgeDraw} 张牌`)
}

/** 据险观变：敌方角色整回合没有对其他角色使用过牌时，我方全体摸牌 */
export function settleIdleEnemy(state: GameState, ctx: RogueContext, endedIndex: number): void {
    if (ctx.idleRoundDraw <= 0 || endedIndex < 0) return
    const ended = state.generals[endedIndex]
    if (!ended || ended.faction !== Faction.COOL) return
    if ((ended.cardsUsedOnOthersThisTurn ?? 0) > 0) return
    for (const g of state.generals) {
        if (g.faction !== Faction.WARM || !g.alive) continue
        g.hand.push(...drawCards(state, ctx.idleRoundDraw))
    }
    addLog(state, `【据险观变】【${nameOf(ended)}】整回合没有对其他角色使用过牌，我方全体各摸 ${ctx.idleRoundDraw} 张牌`)
}

/** 藏锋敛锐：手牌上限 + 护甲数（护甲被打掉后回落） */
function settleArmorLimit(state: GameState, ctx: RogueContext): void {
    if (!ctx.peachArmor) return
    state.generals.forEach((g, idx) => {
        if (g.faction !== Faction.WARM) return
        const prev = ctx.armorLimitMarks.get(idx) ?? 0
        const cur = g.armorPoints ?? 0
        if (prev === cur) return
        g.handLimitPenalty = (g.handLimitPenalty ?? 0) - (cur - prev)
        ctx.armorLimitMarks.set(idx, cur)
    })
}

/** 绝处逢生 / 养精蓄锐 / 以血还血：按步比对快照触发 */
export function settleTraces(state: GameState, ctx: RogueContext): void {
    const activeIdx = state.activeGeneralIndex
    state.generals.forEach((g, idx) => {
        const prevHand = ctx.handSnap.get(idx)
        if (ctx.lastHandLostDraw > 0 && g.faction === Faction.WARM && g.alive
            && prevHand !== undefined && prevHand > 0 && g.hand.length === 0 && activeIdx !== idx) {
            g.hand.push(...drawCards(state, ctx.lastHandLostDraw))
            addLog(state, `【绝处逢生】【${nameOf(g)}】回合外失去最后一张手牌，摸 ${ctx.lastHandLostDraw} 张牌`)
        }
        ctx.handSnap.set(idx, g.hand.length)

        const prevHp = ctx.hpSnap.get(idx)
        if (g.faction === Faction.WARM && g.alive && prevHp !== undefined && g.hp > prevHp) {
            const healed = g.hp - prevHp
            if (ctx.healDraw > 0) {
                g.hand.push(...drawCards(state, ctx.healDraw))
                addLog(state, `【养精蓄锐】【${nameOf(g)}】回复 ${healed} 点体力，摸 ${ctx.healDraw} 张牌`)
            }
            if (ctx.healBlast > 0) {
                const foes = state.generals.filter(x => x.faction === Faction.COOL && x.alive)
                const victim = foes[randomInt(Math.max(1, foes.length))]
                if (victim) {
                    addLog(state, `【以血还血】【${nameOf(g)}】回复体力，【${nameOf(victim)}】受到 ${ctx.healBlast} 点伤害`)
                    dealDamage(state, null, victim, ctx.healBlast)
                }
            }
        }
        ctx.hpSnap.set(idx, g.hp)
    })
}

function settleStep(state: GameState, ctx: RogueContext): void {
    if (ctx.outcome) return
    const idx = state.activeGeneralIndex
    if (idx !== ctx.lastActorIndex) {
        settleRestraint(state, ctx)
        settleIdleEnemy(state, ctx, ctx.lastActorIndex)
        ctx.lastActorIndex = idx
    }
    const cur = state.generals[idx]
    if (cur && cur.faction === Faction.WARM && !ctx.specialIndices.has(idx)) {
        ctx.warmSlashUsed.set(idx, state.attackUsedThisTurn > 0)
    }
    applyTurnStartRules(state, ctx)
    settleJudgeDraw(state, ctx)
    const faction = state.activePlayerFaction

    if (faction !== ctx.lastFaction) {
        // 敌方行动轮结束：结算牵制（连续 N 个敌方行动轮未造成伤害 或 判定区 2 张延时锦囊）
        if (ctx.lastFaction === Faction.COOL && ctx.victory.kind === 'tieUp') {
            const bossIndex = state.generals.findIndex(g => g.faction === Faction.COOL)
            if (delayedTricksOn(state, bossIndex) >= 2) {
                finish(state, ctx, 'win', '牵制条件达成：敌方判定区 2 张延时锦囊')
                return
            }
            if (ctx.enemyDamaged) {
                ctx.tieStreak = 0
            } else {
                ctx.tieStreak++
                addLog(state, `【牵制】连续 ${ctx.tieStreak} 个敌方行动轮未对我方造成伤害`)
            }
            if (ctx.tieStreak >= (ctx.victory.streak ?? 2)) {
                finish(state, ctx, 'win', '牵制条件达成：连续 2 个敌方行动轮未造成伤害')
                return
            }
            ctx.enemyDamaged = false
        }
        ctx.lastFaction = faction
    }

    // 己方轮次：我方参战角色各行动一次算一轮；插入行动不计入
    countOwnRound(state, ctx)
    if (ctx.outcome) return

    // 休整回场与己方轮次同步；胜负条件里也用到最新的回场结果
    reviveResting(state, ctx)

    // 首领阶段转换（虎牢关）：体力降到阈值立即暴怒，回血、重置插入行动、伤害加成
    if (ctx.phaseShift && !ctx.phaseDone) {
        const boss = state.generals.find(x => x.faction === Faction.COOL && x.alive)
        if (boss && boss.hp <= ctx.phaseShift.hpAt) {
            ctx.phaseDone = true
            ctx.phaseDamage = ctx.phaseShift.damageBonus
            boss.hp = Math.min(boss.maxHp, ctx.phaseShift.healTo)
            if (ctx.phaseShift.resetOrder) {
                for (const rule of state.specialActions ?? []) {
                    rule.counter = 0
                    rule.used = 0
                }
            }
            // 转换会打断正在累计的牵制条件，逼玩家在第二阶段重新组织
            ctx.tieStreak = 0
            ctx.enemyDamaged = false
            addLog(state, `【阶段转换】【${nameOf(boss)}】暴怒：体力回复至 ${boss.hp}，行动序重置，伤害 +${ctx.phaseShift.damageBonus}`)
        }
    }

    const loseAt = ctx.victory.loseOnBroken
    if (ctx.victory.kind === 'decapitate' && ctx.decapTargetIndex !== undefined) {
        const target = state.generals[ctx.decapTargetIndex]
        if (target && !target.alive) {
            finish(state, ctx, 'win', `斩将：${nameOf(target)} 阵亡`)
            return
        }
    }
    if (ctx.broken >= (loseAt ?? Number.POSITIVE_INFINITY)) {
        finish(state, ctx, 'lose', `我方被击破 ${ctx.broken} 次`)
        return
    }

    // 场上无存活角色即判负（含三人同时处于休整中）；主帅阵亡不单独判负
    if (!state.generals.some(g => g.faction === Faction.WARM && g.alive)) {
        finish(state, ctx, 'lose', '我方三人全部阵亡')
        return
    }

    settleKillHeal(state, ctx)
    settleTraces(state, ctx)
    settleArmorLimit(state, ctx)

    // 敌方全灭：尚有待命波次时交给外层补位，否则直接判胜
    if (ctx.pendingWaves.length === 0
        && !state.generals.some(g => g.faction === Faction.COOL && g.alive)) {
        finish(state, ctx, 'win', '敌方全灭')
    }
}

/** 战法「以战养战」「反客为主」：敌方减员时的结算 */
function settleKillHeal(state: GameState, ctx: RogueContext): void {
    const alive = state.generals.filter(g => g.faction === Faction.COOL && g.alive).length
    const killed = Math.max(0, ctx.enemyAlive - alive)
    ctx.enemyAlive = alive
    if (killed <= 0) return
    // 反客为主：敌方减员时我方全体摸牌
    if (ctx.onEnemyDeathDraw > 0) {
        for (const g of state.generals) {
            if (g.faction !== Faction.WARM || !g.alive) continue
            g.hand.push(...drawCards(state, ctx.onEnemyDeathDraw))
        }
        addLog(state, `【反客为主】敌方减员 ${killed} 人，我方全体各摸 ${ctx.onEnemyDeathDraw} 张牌`)
    }
    // 石亭「断其归路」：敌方减员后我方全体摸牌
    if (ctx.killDraw > 0) {
        for (const g of state.generals) {
            if (g.faction !== Faction.WARM || !g.alive) continue
            g.hand.push(...drawCards(state, ctx.killDraw))
        }
        addLog(state, `【断其归路】敌方减员 ${killed} 人，我方全体各摸 ${ctx.killDraw} 张牌`)
    }
    // 洮西「乘胜追击」：击破敌将后，我方本回合【杀】不计次数
    if (ctx.killRampage) {
        state.generals.forEach((g, i) => {
            if (g.faction !== Faction.WARM || !g.alive) return
            g.extraSlashCount = Math.max(g.extraSlashCount ?? 0, 99)
            ctx.rampageMarks.set(i, state.turnSerial ?? 0)
        })
        addLog(state, '【乘胜追击】击破敌将，我方本回合【杀】不计次数')
    }
    if (ctx.onKillHeal <= 0) return
    const wounded = state.generals
        .filter(g => g.faction === Faction.WARM && g.alive && g.hp < g.maxHp)
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]
    if (!wounded) return
    const heal = Math.min(ctx.onKillHeal * killed, wounded.maxHp - wounded.hp)
    wounded.hp += heal
    addLog(state, `【以战养战】【${getGeneralById(wounded.generalId)?.name ?? wounded.generalId}】回复 ${heal} 点体力`)
}

/** 波次战役（过五关斩六将）：场上敌人清空后，待命守将依次补位 */
export function spawnNextWave(state: GameState, ctx: RogueContext): boolean {
    if (ctx.pendingWaves.length === 0) return false
    if (state.generals.some(g => g.faction === Faction.COOL && g.alive)) return false
    const waveId = ctx.pendingWaves.shift()
    if (!waveId) return false
    const def = getGeneralById(waveId)
    if (!def) return spawnNextWave(state, ctx)
    const enemy = createGeneralInstance(def, AI_PLAYER_ID, Faction.COOL, SeatRole.FLANK_A)
    enemy.hand = drawCards(state, ctx.waveHand)
    state.generals.push(enemy)
    ctx.enemyAlive = 1
    addLog(state, `【援军】守将【${def.name}】登场（剩余 ${ctx.pendingWaves.length} 波）`)
    return true
}

export function recordDeaths(state: GameState, ctx: RogueContext): void {
    // 夷陵「连营」：每名我方角色每场首次阵亡改为保留 1 点体力
    if (ctx.lastStandSave) {
        state.generals.forEach((g, idx) => {
            if (g.faction !== Faction.WARM || g.alive) return
            if (ctx.lastStandSaved.has(idx)) return
            ctx.lastStandSaved.add(idx)
            g.alive = true
            g.hp = 1
            addLog(state, `【连营】【${nameOf(g)}】营垒未破，以 1 点体力留在场上`)
        })
    }
    state.generals.forEach((g, idx) => {
        if (g.faction !== Faction.WARM || g.alive) return
        if (ctx.restAt.has(idx)) return
        if (ctx.deadSeen?.has(idx)) return
        ctx.deadSeen = ctx.deadSeen ?? new Set<number>()
        ctx.deadSeen.add(idx)
        ctx.broken++
        // 哀兵必胜：我方有人阵亡，其余角色摸牌
        if (ctx.onWarmDownDraw > 0) {
            for (const ally of state.generals) {
                if (ally.faction !== Faction.WARM || !ally.alive) continue
                ally.hand.push(...drawCards(state, ctx.onWarmDownDraw))
            }
            addLog(state, `【哀兵必胜】我方有人倒下，其余角色各摸 ${ctx.onWarmDownDraw} 张牌`)
        }
        const name = getGeneralById(g.generalId)?.name ?? g.generalId
        // 敌方战法「反客为主」：我方减员时敌方全体摸牌
        if ((ctx.enemyMods.warmDownDraw ?? 0) > 0) {
            for (const foe of state.generals) {
                if (foe.faction !== Faction.COOL || !foe.alive) continue
                foe.hand.push(...drawCards(state, ctx.enemyMods.warmDownDraw as number))
            }
            addLog(state, `【敌方战法·反客为主】【${name}】倒下，敌方全体各摸 ${ctx.enemyMods.warmDownDraw} 张牌`)
        }
        // 李代桃僵：减员时体力最低的另一名我方角色回复体力
        if (ctx.lastGaspHeal > 0) {
            const weakest = state.generals
                .filter(x => x !== g && x.faction === Faction.WARM && x.alive && x.hp < x.maxHp)
                .sort((a, b) => a.hp - b.hp)[0]
            if (weakest) {
                const heal = Math.min(ctx.lastGaspHeal, weakest.maxHp - weakest.hp)
                weakest.hp += heal
                addLog(state, `【李代桃僵】【${nameOf(weakest)}】替【${name}】承受，回复 ${heal} 点体力`)
            }
        }
        // 空营：我方减员时对敌方全体反伤
        if (ctx.deathBlast > 0) {
            for (const enemy of state.generals) {
                if (enemy.faction !== Faction.COOL || !enemy.alive) continue
                dealDamage(state, null, enemy, ctx.deathBlast)
            }
            addLog(state, `【空营】【${name}】倒下，敌方全体受到 ${ctx.deathBlast} 点伤害`)
        }
        if (!ctx.restEnabled) {
            addLog(state, `【击破】我方【${name}】阵亡（本战役无休整，不再回到战斗）`)
            return
        }
        const restRounds = Math.max(1, REST_ROUNDS - ctx.restRoundsMinus)
        ctx.restAt.set(idx, ctx.ownRound + restRounds)
        addLog(state, `【击破】我方【${name}】阵亡，进入休整（第 ${ctx.ownRound + restRounds} 个己方轮次回场）`)
    })
}

/** 跑一场战斗；胜负由 victory 指定的关卡条件判定 */
export function runRoguelikeBattle(opts: BattleOptions): BattleResult {
    const state = createRoguelikeBattle(opts)
    const npcIndex = opts.npcId ? state.generals.length - 1 : undefined
    const ctx = createRogueContext(
        opts.frenzyThreshold ?? 8,
        state.roundState.roundNumber,
        opts.restEnabled ?? true,
        opts.victory ?? KILL_VICTORY,
        npcIndex,
        enemyModsOf(opts.enemyTactics ?? []),
        opts.phaseShift,
    )
    // 斩将：锁定敌方体力上限最高的那名武将
    if (ctx.victory.kind === 'decapitate') {
        let best = -1
        let bestMax = -1
        state.generals.forEach((g, i) => {
            if (g.faction !== Faction.COOL) return
            if (g.maxHp > bestMax) { bestMax = g.maxHp; best = i }
        })
        ctx.decapTargetIndex = best >= 0 ? best : undefined
        if (best >= 0) addLog(state, `【斩将】目标：${nameOf(state.generals[best])}`)
    }
    // 白狼山「轻兵奇袭」：开战先制一击
    if ((opts.openingStrike ?? 0) > 0) {
        const aliveEnemies = state.generals.filter(g => g.faction === Faction.COOL && g.alive)
        const victim = aliveEnemies[randomInt(aliveEnemies.length)]
        if (victim) {
            dealDamage(state, null, victim, opts.openingStrike as number)
            addLog(state, `【轻兵奇袭】开战先制，【${nameOf(victim)}】受到 ${opts.openingStrike} 点伤害`)
        }
    }
    // 狂暴的伤害 +1：用伤害钩子接入，不改引擎原有结算
    const disposeHook = registerDamageHook((s, attacker, target, amount, info) => {
        let dmg = amount
        if (attacker?.faction === Faction.COOL) {
            if (target.faction === Faction.WARM) ctx.enemyDamaged = true
            dmg += ctx.frenzyLevel + (ctx.enemyMods.damage ?? 0) + ctx.phaseDamage
            // 陈仓「孤城死守」：每名我方角色每场首次受伤 -N
            if (ctx.firstDamageGuard > 0 && target.faction === Faction.WARM) {
                const idx = s.generals.indexOf(target)
                if (!ctx.firstDamageGuarded.has(idx)) {
                    ctx.firstDamageGuarded.add(idx)
                    dmg = Math.max(0, dmg - ctx.firstDamageGuard)
                    addLog(s, `【孤城死守】【${nameOf(target)}】首次受伤，伤害 -${ctx.firstDamageGuard}`)
                }
            }
            // 空城之计：我方无手牌角色受到的伤害 -N
            if (ctx.emptyHandGuard > 0 && target.faction === Faction.WARM && target.hand.length === 0) {
                dmg = Math.max(0, dmg - ctx.emptyHandGuard)
                addLog(s, `【空城之计】【${nameOf(target)}】没有手牌，伤害 -${ctx.emptyHandGuard}`)
            }
            // 坚壁清野：我方有防具的角色受到的【杀】伤害 -N
            if (ctx.fortifySlash > 0 && info?.fromSlash && target.faction === Faction.WARM && target.equip.armor) {
                dmg = Math.max(0, dmg - ctx.fortifySlash)
                addLog(s, `【坚壁清野】【${nameOf(target)}】有防具，伤害 -${ctx.fortifySlash}`)
            }
            // 围魏救赵：伤害来源手牌 ≥3 时伤害 -N
            if (ctx.intervene > 0 && target.faction === Faction.WARM && attacker.hand.length >= 3) {
                dmg = Math.max(0, dmg - ctx.intervene)
                addLog(s, `【围魏救赵】【${nameOf(attacker)}】手牌过多，伤害 -${ctx.intervene}`)
            }
            // 骄兵之计：敌方角色回合内首次造成伤害后手牌上限 -N
            if (ctx.overconfidence > 0 && target.faction === Faction.WARM) {
                const atkIdx = s.generals.indexOf(attacker)
                const key = `${s.turnSerial ?? 0}:${atkIdx}`
                if (!ctx.overconfidenceSeen.has(key)) {
                    ctx.overconfidenceSeen.add(key)
                    attacker.handLimitPenalty = (attacker.handLimitPenalty ?? 0) + ctx.overconfidence
                    ctx.overconfidenceMarks.set(atkIdx, (ctx.overconfidenceMarks.get(atkIdx) ?? 0) + ctx.overconfidence)
                    addLog(s, `【骄兵之计】【${nameOf(attacker)}】本回合手牌上限 -${ctx.overconfidence}`)
                }
            }
            // 五丈原「坚守不出」：受伤后反击来源，每人每轮一次
            if (ctx.damageReflect > 0 && target.faction === Faction.WARM) {
                const idx = s.generals.indexOf(target)
                if (ctx.reflectRound.get(idx) !== ctx.ownRound) {
                    ctx.reflectRound.set(idx, ctx.ownRound)
                    addLog(s, `【坚守不出】【${nameOf(target)}】受击反击，【${nameOf(attacker)}】受到 ${ctx.damageReflect} 点伤害`)
                    dealDamage(s, target, attacker, ctx.damageReflect)
                }
            }
            // 石亭「死里求生」：残血角色每轮首次受到的伤害 -N
            if (ctx.lowHpGuard > 0 && target.faction === Faction.WARM && target.hp <= 2) {
                const idx = s.generals.indexOf(target)
                if (ctx.lowHpGuardRound.get(idx) !== ctx.ownRound) {
                    ctx.lowHpGuardRound.set(idx, ctx.ownRound)
                    dmg = Math.max(0, dmg - ctx.lowHpGuard)
                    addLog(s, `【死里求生】【${nameOf(target)}】残血死战，本轮首次受伤 -${ctx.lowHpGuard}`)
                }
            }
            // 南郡「中箭督战」：我方受伤后，手牌最少者摸牌（每己方轮次一次）
            if (ctx.hurtDraw > 0 && target.faction === Faction.WARM && dmg > 0
                && ctx.hurtDrawRound !== ctx.ownRound) {
                const weakest = s.generals
                    .filter(g => g.faction === Faction.WARM && g.alive)
                    .sort((a, b) => a.hand.length - b.hand.length)[0]
                if (weakest) {
                    ctx.hurtDrawRound = ctx.ownRound
                    weakest.hand.push(...drawCards(s, ctx.hurtDraw))
                    addLog(s, `【中箭督战】有人负伤仍不退，【${nameOf(weakest)}】摸 ${ctx.hurtDraw} 张牌`)
                }
            }
            // 五丈原「屯田久驻」：记录我方受伤的轮次
            if (target.faction === Faction.WARM && dmg > 0) ctx.warmHurtRound = ctx.ownRound
            // 玉石俱焚：每轮首次受到伤害后，对所有敌方各造成 N 点伤害
            if ((ctx.reboundDamage ?? 0) > 0 && target.faction === Faction.WARM && dmg > 0
                && ctx.reboundRound !== ctx.ownRound) {
                ctx.reboundRound = ctx.ownRound
                for (const foe of s.generals) {
                    if (foe.faction !== Faction.COOL || !foe.alive) continue
                    dealDamage(s, null, foe, ctx.reboundDamage, undefined)
                }
                addLog(s, `【玉石俱焚】【${nameOf(target)}】受创，本轮首次反击：敌方全体各受 ${ctx.reboundDamage} 点伤害`)
            }
            // 结营：记下受伤的我方角色，下个回合开始回血
            if (ctx.campHeal > 0 && target.faction === Faction.WARM && dmg > 0) {
                ctx.campWounded.add(s.generals.indexOf(target))
            }
            return dmg
        }
        if (attacker?.faction === Faction.WARM) {
            // 轻兵疾进：手牌数少于体力值时伤害 +N
            if ((ctx.lowHandDamage ?? 0) > 0 && attacker.hand.length < attacker.hp) {
                dmg += ctx.lowHandDamage
                addLog(s, `【轻兵疾进】【${nameOf(attacker)}】手牌少于体力，伤害 +${ctx.lowHandDamage}`)
            }
            // 困兽犹斗：体力 ≤2 时伤害 +N
            if ((ctx.woundedDamage ?? 0) > 0 && attacker.hp <= 2) {
                dmg += ctx.woundedDamage
                addLog(s, `【困兽犹斗】【${nameOf(attacker)}】残血死战，伤害 +${ctx.woundedDamage}`)
            }
            // 因势利导：技能直接造成的伤害（无牌来源）
            if ((ctx.skillDamage ?? 0) > 0 && !info?.cardId) {
                dmg += ctx.skillDamage
                addLog(s, `【因势利导】【${nameOf(attacker)}】的技能造成伤害，伤害 +${ctx.skillDamage}`)
            }
            // 以夷制夷：【南蛮入侵】伤害 +N
            if ((ctx.barbarianDamage ?? 0) > 0 && info?.cardName === TrickCardName.BARBARIANS) {
                dmg += ctx.barbarianDamage
                addLog(s, `【以夷制夷】【南蛮入侵】伤害 +${ctx.barbarianDamage}`)
            }
            // 勇冠三军：【决斗】伤害 +N
            if ((ctx.duelDamage ?? 0) > 0 && info?.fromDuel) {
                dmg += ctx.duelDamage
                addLog(s, `【勇冠三军】【决斗】伤害 +${ctx.duelDamage}`)
            }
            // 夷陵「火攻」：我方火焰伤害 +N，并把目标横置
            if (ctx.fireBonus > 0 && info?.nature === 'fire' && target.faction === Faction.COOL) {
                dmg += ctx.fireBonus
                if (!target.chained) chainGeneral(s, target, '火攻')
                addLog(s, `【火攻】【${nameOf(target)}】被火焰烧到，伤害 +${ctx.fireBonus}`)
            }
            // 陈仓「云梯强攻」：我方【杀】伤害 +N
            if (ctx.warmSlashBonus > 0 && info?.fromSlash) {
                dmg += ctx.warmSlashBonus
                addLog(s, `【云梯强攻】${nameOf(attacker)} 的【杀】伤害 +${ctx.warmSlashBonus}`)
            }
            // 背水一战：【杀】伤害 +N
            if (ctx.lastStandSlash > 0 && info?.fromSlash) {
                dmg += ctx.lastStandSlash
                addLog(s, `【背水一战】【${nameOf(attacker)}】的【杀】伤害 +${ctx.lastStandSlash}`)
            }
            // 段谷「孤军深入」：缺少队友而上阵，【杀】伤害 +N
            if (ctx.lonelySlash > 0 && info?.fromSlash) {
                dmg += ctx.lonelySlash
                addLog(s, `【孤军深入】【${nameOf(attacker)}】无援而战，伤害 +${ctx.lonelySlash}`)
            }
            // 火烧连营：火杀造成伤害时对另一名敌方造成火焰伤害
            if (ctx.fireLink > 0 && info?.fromSlash && info.nature === 'fire') {
                const targetIdx = s.generals.indexOf(target)
                const other = s.generals.find((g, i) => g.faction === Faction.COOL && g.alive && i !== targetIdx)
                if (other) {
                    dealDamage(s, attacker, other, ctx.fireLink, undefined, { nature: 'fire' })
                    addLog(s, `【火烧连营】火焰蔓延到【${nameOf(other)}】`)
                }
            }
            // 潼关「铁骑冲阵」：命中后令目标下一回合不能出【杀】
            if (ctx.hitSilence && info?.fromSlash && target.faction === Faction.COOL) {
                target.cannotSlashTurn = true
                addLog(s, `【铁骑冲阵】【${nameOf(target)}】阵形被冲散，下一回合不能使用【杀】`)
            }
            // 破釜沉舟：体力为 1 的我方角色造成伤害 +N
            if (ctx.lastStandDamage > 0 && attacker.hp <= 1) {
                dmg += ctx.lastStandDamage
                addLog(s, `【破釜沉舟】【${nameOf(attacker)}】体力为 1，伤害 +${ctx.lastStandDamage}`)
            }
            // 严刑峻法：每名敌方角色首次受伤 +N（整场战斗一次）
            if (ctx.firstHitBonus > 0 && target.faction === Faction.COOL) {
                const key = String(s.generals.indexOf(target))
                if (!ctx.firstHitSeen.has(key)) {
                    ctx.firstHitSeen.add(key)
                    dmg += ctx.firstHitBonus
                    addLog(s, `【严刑峻法】【${nameOf(target)}】首次受伤，伤害 +${ctx.firstHitBonus}`)
                }
            }
            // 淬血：每个己方轮次首次【杀】造成伤害后摸牌
            if (info?.fromSlash && ctx.cuixueDraw > 0 && ctx.cuixueRound !== ctx.ownRound) {
                ctx.cuixueRound = ctx.ownRound
                const drawn = drawCards(s, ctx.cuixueDraw)
                attacker.hand.push(...drawn)
                addLog(s, `【淬血】【${nameOf(attacker)}】的【杀】造成伤害，摸 ${drawn.length} 张牌`)
            }
            // 背城借一：每轮首次【杀】伤害 +N
            if (info?.fromSlash && ctx.firstSlashBonus > 0 && ctx.firstSlashRound !== ctx.ownRound) {
                ctx.firstSlashRound = ctx.ownRound
                dmg += ctx.firstSlashBonus
                addLog(s, `【背城借一】【${nameOf(attacker)}】本轮首张【杀】，伤害 +${ctx.firstSlashBonus}`)
            }
            // 陷阵：对体力值高于自己的目标使用【杀】伤害 +N
            if (info?.fromSlash && ctx.higherHpSlash > 0 && target.faction === Faction.COOL && target.hp > attacker.hp) {
                dmg += ctx.higherHpSlash
                addLog(s, `【陷阵】【${nameOf(attacker)}】攻击体力更高的【${nameOf(target)}】，伤害 +${ctx.higherHpSlash}`)
            }
            // 趁火打劫：敌方受到火焰伤害时，我方手牌最少者摸牌
            if (ctx.fireReward > 0 && target.faction === Faction.COOL && info?.nature === 'fire') {
                const weakest = s.generals
                    .filter(g => g.faction === Faction.WARM && g.alive)
                    .sort((a, b) => a.hand.length - b.hand.length)[0]
                if (weakest) {
                    weakest.hand.push(...drawCards(s, ctx.fireReward))
                    addLog(s, `【趁火打劫】火焰伤害，【${nameOf(weakest)}】摸 ${ctx.fireReward} 张牌`)
                }
            }
            // 夜袭：第 1 个己方轮次内【杀】加伤
            if (ctx.nightRaid > 0 && info?.fromSlash && ctx.ownRound <= 1) {
                dmg += ctx.nightRaid
                addLog(s, `【夜袭】首轮突袭，伤害 +${ctx.nightRaid}`)
            }
            // 烽火：【杀】造成伤害后目标随机弃牌
            if (ctx.beacon > 0 && info?.fromSlash && target.faction === Faction.COOL && target.hand.length > 0) {
                const drop = Math.min(ctx.beacon, target.hand.length)
                for (let i = 0; i < drop; i++) {
                    const [discarded] = target.hand.splice(randomInt(target.hand.length), 1)
                    s.discard.push(discarded)
                }
                addLog(s, `【烽火】【${nameOf(target)}】因【杀】伤害随机弃 ${drop} 张手牌`)
            }
            // 水淹七军：目标有防具时加伤并冲毁防具
            if (ctx.floodSeven > 0 && target.faction === Faction.COOL && target.equip.armor) {
                const armor = target.equip.armor
                target.equip.armor = undefined
                s.discard.push(armor)
                dmg += ctx.floodSeven
                addLog(s, `【水淹七军】冲毁【${nameOf(target)}】的${cardFullName(armor)}，伤害 +${ctx.floodSeven}`)
            }
            // 瓮中捉鳖：对无手牌敌方加伤
            if (ctx.emptyTrap > 0 && target.faction === Faction.COOL && target.hand.length === 0) {
                dmg += ctx.emptyTrap
                addLog(s, `【瓮中捉鳖】【${nameOf(target)}】没有手牌，伤害 +${ctx.emptyTrap}`)
            }
            // 擒贼擒王：敌方体力上限最高者受到的伤害 +N
            if (ctx.kingSlayer > 0 && target.faction === Faction.COOL) {
                const topMax = Math.max(...s.generals
                    .filter(x => x.faction === Faction.COOL && x.alive)
                    .map(x => x.maxHp))
                if (target.maxHp === topMax) {
                    dmg += ctx.kingSlayer
                    addLog(s, `【擒贼擒王】【${nameOf(target)}】体力上限最高，伤害 +${ctx.kingSlayer}`)
                }
            }
        }
        return dmg
    })

    ctx.onKillHeal = opts.tactic?.onKillHeal ?? 0
    ctx.enemyDraw = (opts.enemyExtraDraw ?? 0) + (opts.tactic?.enemyDraw ?? 0)
    ctx.warmDraw = opts.tactic?.warmDraw ?? 0
    ctx.danliang = (opts.tactic?.enemySlashMinus ?? 0) > 0
    ctx.qianlong = (opts.tactic?.warmSlashPlus ?? 0) > 0
    ctx.cuixueDraw = opts.tactic?.cuixueDraw ?? 0
    ctx.lastStandDamage = opts.tactic?.lastStandDamage ?? 0
    ctx.emptyHandGuard = opts.tactic?.emptyHandGuard ?? 0
    ctx.firstHitBonus = opts.tactic?.firstHitBonus ?? 0
    ctx.holdFireRounds = opts.tactic?.holdFireRounds ?? 0
    ctx.onEnemyDeathDraw = opts.tactic?.onEnemyDeathDraw ?? 0
    ctx.onWarmDownDraw = opts.tactic?.onWarmDownDraw ?? 0
    ctx.fortifySlash = opts.tactic?.fortifySlash ?? 0
    ctx.intervene = opts.tactic?.intervene ?? 0
    ctx.restraintDraw = opts.tactic?.restraintDraw ?? 0
    ctx.overconfidence = opts.tactic?.overconfidence ?? 0
    ctx.rapidMarch = opts.tactic?.rapidMarch ?? false
    ctx.fireLink = opts.tactic?.fireLink ?? 0
    ctx.lastStandSlash = opts.tactic?.lastStandSlash ?? 0
    ctx.bountyDraw = opts.tactic?.bountyDraw ?? 0
    ctx.firstSlashBonus = opts.tactic?.firstSlashBonus ?? 0
    ctx.deathBlast = opts.tactic?.deathBlast ?? 0
    ctx.higherHpSlash = opts.tactic?.higherHpSlash ?? 0
    ctx.enemyDrawMinus = opts.tactic?.enemyDrawMinus ?? 0
    ctx.armorDraw = opts.tactic?.armorDraw ?? 0
    ctx.ambush = opts.tactic?.ambush ?? 0
    ctx.fireReward = opts.tactic?.fireReward ?? 0
    ctx.restRoundsMinus = opts.tactic?.restRoundsMinus ?? 0
    ctx.campHeal = opts.tactic?.campHeal ?? 0
    ctx.nightRaid = opts.tactic?.nightRaid ?? 0
    ctx.armory = opts.tactic?.armory ?? 0
    ctx.rally = opts.tactic?.rally ?? false
    ctx.beacon = opts.tactic?.beacon ?? 0
    ctx.floodSeven = opts.tactic?.floodSeven ?? 0
    ctx.counterDraw = opts.tactic?.counterDraw ?? 0
    ctx.emptyTrap = opts.tactic?.emptyTrap ?? 0
    ctx.chainExtra = opts.tactic?.chainExtra ?? 0
    ctx.negateDraw = opts.tactic?.negateDraw ?? 0
    ctx.plumDraw = opts.tactic?.plumDraw ?? 0
    ctx.retreatRange = opts.tactic?.retreatRange ?? 0
    ctx.brickDraw = opts.tactic?.brickDraw ?? 0
    ctx.deflectDiscard = opts.tactic?.deflectDiscard ?? 0
    ctx.chainDraw = opts.tactic?.chainDraw ?? 0
    ctx.warmDrawMinus = opts.tactic?.warmDrawMinus ?? 0
    ctx.enemyFirstDrawMinus = opts.tactic?.enemyFirstDrawMinus ?? 0
    ctx.lastGaspHeal = opts.tactic?.lastGaspHeal ?? 0
    ctx.kingSlayer = opts.tactic?.kingSlayer ?? 0
    ctx.enemySlashDraw = opts.enemySlashDraw ?? 0
    ctx.warmChain = opts.warmChain ?? false
    ctx.warmSlashNoRange = opts.warmSlashNoRange ?? false
    ctx.warmAvoidSlash = opts.warmAvoidSlash ?? false
    ctx.lastStandSave = opts.lastStandSave ?? false
    ctx.fireBonus = opts.fireBonus ?? 0
    ctx.roundEndDiscard = opts.roundEndDiscard ?? 0
    ctx.shareHand = opts.shareHand ?? false
    ctx.hitSilence = opts.hitSilence ?? false
    ctx.roundStartDiscardMost = opts.roundStartDiscardMost ?? 0
    ctx.calmRoundDraw = opts.calmRoundDraw ?? 0
    ctx.damageReflect = opts.damageReflect ?? 0
    ctx.killDraw = opts.killDraw ?? 0
    ctx.lowHandDraw = opts.lowHandDraw ?? 0
    ctx.warmSlashBonus = opts.warmSlashBonus ?? 0
    ctx.firstDamageGuard = opts.firstDamageGuard ?? 0
    ctx.lowHpGuard = opts.lowHpGuard ?? 0
    ctx.roundStartDrain = opts.roundStartDrain ?? false
    ctx.killRampage = opts.killRampage ?? false
    ctx.scoutDiscard = opts.scoutDiscard ?? false
    ctx.bulwark = opts.bulwark ?? 0
    ctx.hurtDraw = opts.hurtDraw ?? 0
    ctx.breakSupply = opts.breakSupply ?? false
    ctx.lonelySlash = opts.lonelySlash ?? 0
    ctx.tigerTrick = opts.tactic?.tigerTrick ?? false
    ctx.emptyHandBurn = opts.tactic?.emptyHandBurn ?? 0
    ctx.lockGate = opts.tactic?.lockGate ?? false
    ctx.secretPass = opts.tactic?.secretPass ?? false
    ctx.lowHandDamage = opts.tactic?.lowHandDamage ?? 0
    ctx.woundedDamage = opts.tactic?.woundedDamage ?? 0
    ctx.skillDamage = opts.tactic?.skillDamage ?? 0
    ctx.barbarianDamage = opts.tactic?.barbarianDamage ?? 0
    ctx.duelDamage = opts.tactic?.duelDamage ?? 0
    ctx.reboundDamage = opts.tactic?.reboundDamage ?? 0
    ctx.lastHandLostDraw = opts.tactic?.lastHandLostDraw ?? 0
    ctx.drawHandLimit = opts.tactic?.drawHandLimit ?? false
    ctx.judgeDraw = opts.tactic?.judgeDraw ?? 0
    ctx.idleRoundDraw = opts.tactic?.idleRoundDraw ?? 0
    ctx.healDraw = opts.tactic?.healDraw ?? 0
    ctx.healBlast = opts.tactic?.healBlast ?? 0
    ctx.chainAnyTargets = opts.tactic?.chainAnyTargets ?? false
    ctx.peachArmor = opts.tactic?.peachArmor ?? false
    for (const rule of state.specialActions ?? []) ctx.specialIndices.add(rule.actorIndex)
    ctx.enemyAlive = state.generals.filter(g => g.faction === Faction.COOL && g.alive).length

    // 断粮 / 釜底抽薪 / 甲光向日 / 增兵减灶：摸牌阶段数量修正
    const disposeDrawHook = registerDrawPhaseHook((s, g, count) => {
        if (g.faction === Faction.COOL) {
            let next = count
            if (ctx.enemyDrawMinus > 0) {
                next = Math.max(1, next - ctx.enemyDrawMinus)
                addLog(s, `【断粮】【${nameOf(g)}】摸牌阶段 ${count} → ${next}`)
            }
            const idx = s.generals.indexOf(g)
            if (ctx.enemyFirstDrawMinus > 0 && !ctx.enemyFirstSeen.has(idx)) {
                ctx.enemyFirstSeen.add(idx)
                const after = Math.max(1, next - ctx.enemyFirstDrawMinus)
                addLog(s, `【釜底抽薪】【${nameOf(g)}】首个回合摸牌阶段 ${next} → ${after}`)
                next = after
            }
            return next
        }
        let next = count
        if (ctx.warmDrawMinus > 0) next = Math.max(0, next - ctx.warmDrawMinus)
        if (ctx.armorDraw > 0 && g.equip.armor) {
            addLog(s, `【甲光向日】【${nameOf(g)}】有防具，摸牌阶段多摸 ${ctx.armorDraw} 张`)
            next += ctx.armorDraw
        }
        // 厚积薄发：手牌上限 + 本回合摸牌阶段摸牌数的一半（每回合重新计算）
        if (ctx.drawHandLimit) {
            const gIdx = s.generals.indexOf(g)
            const prev = ctx.drawLimitMarks.get(gIdx) ?? 0
            if (prev > 0) g.handLimitPenalty = (g.handLimitPenalty ?? 0) + prev
            const gain = Math.floor(next / 2)
            if (gain > 0) {
                g.handLimitPenalty = (g.handLimitPenalty ?? 0) - gain
                ctx.drawLimitMarks.set(gIdx, gain)
                addLog(s, `【厚积薄发】【${nameOf(g)}】本回合摸 ${next} 张，手牌上限 +${gain}`)
            } else {
                ctx.drawLimitMarks.delete(gIdx)
            }
        }
        return next
    })

    // 退避三舍 / 关门捉贼 / 暗度陈仓：出【杀】前的距离与响应规则
    const disposeSlashRulesHook = registerSlashPreHook((s, attacker, targets, card) => {
        // 草船借箭·孔明「草人受箭」：敌方射出【杀】，我方全体各摸牌（每个己方轮次一次）
        if (ctx.enemySlashDraw > 0 && attacker.faction === Faction.COOL
            && ctx.enemySlashDrawRound !== ctx.ownRound) {
            ctx.enemySlashDrawRound = ctx.ownRound
            for (const g of s.generals) {
                if (g.faction !== Faction.WARM || !g.alive) continue
                g.hand.push(...drawCards(s, ctx.enemySlashDraw))
            }
            addLog(s, `【草人受箭】敌方射出${cardFullName(card)}，我方全体各摸 ${ctx.enemySlashDraw} 张牌`)
        }
        if (ctx.retreatRange > 0 && attacker.faction === Faction.COOL && ctx.ownRound < 1) {
            for (const t of targets) {
                if (t.faction !== Faction.WARM || !t.alive) continue
                const info = getAttackRange(attacker, t, s.generals)
                if (info.distance + ctx.retreatRange > info.range) {
                    addLog(s, `【退避三舍】第一轮【${nameOf(t)}】距离过远，${cardFullName(card)}不能使用`)
                    return false
                }
            }
        }
        if (attacker.faction === Faction.WARM) {
            // 居高临下 / 飞将：我方【杀】无距离限制
            if (ctx.warmSlashNoRange) card.noRange = true
            // 兴势「多张旗帜」：手牌数不少于体力值时，每轮首张【杀】声势浩大、不可响应
            if (ctx.bulwark > 0 && attacker.hand.length >= attacker.hp
                && ctx.bulwarkRound !== ctx.ownRound) {
                ctx.bulwarkRound = ctx.ownRound
                card.unavoidable = true
                addLog(s, `【多张旗帜】${cardFullName(card)}声势浩大，不能被【闪】响应`)
            }
            // 强弩 / 飞将：每个己方轮次首张【杀】不能被【闪】响应
            if (ctx.warmAvoidSlash && ctx.avoidSlashRound !== ctx.ownRound) {
                ctx.avoidSlashRound = ctx.ownRound
                card.unavoidable = true
                addLog(s, `【强弩】${cardFullName(card)}不能被【闪】响应`)
            }
        }
        if (attacker.faction !== Faction.WARM) return true
        // 关门捉贼：每个己方轮次限一次，我方【杀】不能被响应
        if (ctx.lockGate && ctx.lockGateRound !== ctx.ownRound) {
            ctx.lockGateRound = ctx.ownRound
            card.unavoidable = true
            addLog(s, `【关门捉贼】${cardFullName(card)}不能被【闪】响应`)
        }
        // 暗度陈仓：每场战斗首次【杀】无距离限制且不计次数
        if (ctx.secretPass && !ctx.secretUsed) {
            ctx.secretUsed = true
            card.noRange = true
            card.noAttackLimit = true
            addLog(s, `【暗度陈仓】本场首张【杀】无距离限制且不计次数`)
        }
        return true
    })

    // 疑兵之计：敌方每回合第一张【杀】必须弃牌，弃不出则整张【杀】无效
    const disposeSlashHook = registerSlashPreHook((s, attacker, _targets, card) => {
        if (ctx.ambush <= 0) return true
        if (attacker.faction !== Faction.COOL) return true
        const key = `${s.turnSerial ?? 0}:${s.generals.indexOf(attacker)}`
        if (ctx.ambushSeen.has(key)) return true
        ctx.ambushSeen.add(key)
        const pool = attacker.hand.filter(c => c.id !== card.id)
        if (pool.length < ctx.ambush) {
            addLog(s, `【疑兵之计】【${nameOf(attacker)}】没有可弃的牌，${cardFullName(card)}无效`)
            return false
        }
        for (let i = 0; i < ctx.ambush; i++) {
            const given = pool.splice(randomInt(pool.length), 1)[0]
            const at = attacker.hand.indexOf(given)
            if (at >= 0) attacker.hand.splice(at, 1)
            s.discard.push(given)
        }
        addLog(s, `【疑兵之计】【${nameOf(attacker)}】为${cardFullName(card)}弃 ${ctx.ambush} 张牌`)
        return true
    })

    // 以杀止杀：我方【杀】被【闪】抵消后摸牌（每个己方轮次限一次）
    const disposeDodgeHook = registerSlashDodgedHook((s, attacker, target, card) => {
        if (ctx.counterDraw <= 0) return
        if (attacker?.faction !== Faction.WARM) return
        if (ctx.counterRound === ctx.ownRound) return
        ctx.counterRound = ctx.ownRound
        attacker.hand.push(...drawCards(s, ctx.counterDraw))
        addLog(s, `【以杀止杀】${card ? cardFullName(card) : '【杀】'}被【${nameOf(target)}】闪避，【${nameOf(attacker)}】摸 ${ctx.counterDraw} 张牌`)
    })

    // 抛砖引玉 / 四两拨千斤：我方角色闪避【杀】后的收益
    const disposeWarmDodgeHook = registerSlashDodgedHook((s, attacker, target) => {
        if (target.faction !== Faction.WARM) return
        if (ctx.brickDraw > 0) {
            target.hand.push(...drawCards(s, ctx.brickDraw))
            addLog(s, `【抛砖引玉】【${nameOf(target)}】成功闪避，摸 ${ctx.brickDraw} 张牌`)
        }
        if (ctx.deflectDiscard > 0 && attacker?.faction === Faction.COOL
            && ctx.deflectRound !== ctx.ownRound && attacker.hand.length > 0) {
            ctx.deflectRound = ctx.ownRound
            const drop = Math.min(ctx.deflectDiscard, attacker.hand.length)
            for (let i = 0; i < drop; i++) {
                const [discarded] = attacker.hand.splice(randomInt(attacker.hand.length), 1)
                s.discard.push(discarded)
            }
            addLog(s, `【四两拨千斤】【${nameOf(attacker)}】弃 ${drop} 张手牌`)
        }
    })

    // 铁索横江：我方【铁索连环】结算后额外横置敌方角色
    const disposeChainHook = registerIronChainHook((s, user, targets) => {
        if (user.faction !== Faction.WARM) return
        // 连环计：使用【铁索连环】后摸牌
        if (ctx.chainDraw > 0) {
            user.hand.push(...drawCards(s, ctx.chainDraw))
            addLog(s, `【连环计】【${nameOf(user)}】使用【铁索连环】，摸 ${ctx.chainDraw} 张牌`)
        }
        if (ctx.chainExtra <= 0) return
        let extra = 0
        for (const g of s.generals) {
            if (extra >= ctx.chainExtra) break
            if (g.faction !== Faction.COOL || !g.alive || g.chained) continue
            if (targets.includes(g)) continue
            chainGeneral(s, g, '铁索横江')
            extra++
        }
        if (extra > 0) addLog(s, `【铁索横江】额外横置 ${extra} 名敌方角色`)
    })

    // 兵不厌诈：我方【无懈可击】生效后摸牌
    const disposeNegateHook = registerNegateResolvedHook((s, user) => {
        if (ctx.negateDraw <= 0 || user.faction !== Faction.WARM) return
        user.hand.push(...drawCards(s, ctx.negateDraw))
        addLog(s, `【兵不厌诈】【${nameOf(user)}】的【无懈可击】生效，摸 ${ctx.negateDraw} 张牌`)
    })

    const disposeAll = (): void => {
        disposeHook()
        disposeDrawHook()
        disposeSlashHook()
        disposeDodgeHook()
        disposeWarmDodgeHook()
        disposeChainHook()
        disposeNegateHook()
        disposeSlashRulesHook()
    }

    // 交互式：钩子已装好，接下来由界面接管推进
    if (opts.handoff) {
        opts.handoff({ state, ctx, dispose: disposeAll })
        return {
            ok: true,
            outcome: 'timeout',
            reason: '由调用方接管',
            rounds: state.roundState.roundNumber,
            ownRounds: ctx.ownRound,
            steps: 0,
            broken: ctx.broken,
            revived: ctx.revived,
            frenzyLevel: ctx.frenzyLevel,
            warmHp: state.generals
                .filter(g => g.faction === Faction.WARM)
                .slice(0, opts.warmIds.length)
                .map(g => (g.alive ? Math.max(1, g.hp) : 0)),
            state,
        }
    }

    const runLoop = (from: GameState, seed: number) => runSelfPlayLoop(seed, from, {
        maxSteps: opts.maxSteps ?? 60000,
        maxRounds: opts.maxRounds ?? 40,
        resumeStalledOnStuck: true,
        shouldStop: () => ctx.outcome !== undefined,
        ignoreGameOver: true,
        step: {
            onBeforeAct: (s: GameState) => {
                if (ctx.outcome) return
                recordDeaths(s, ctx)
                if (ctx.outcome) return
                settleStep(s, ctx)
            },
        },
    })

    recordDeaths(state, ctx)
    let loop = runLoop(state, opts.seed)
    let waveRuns = 0
    while (!ctx.outcome && waveRuns < 12 && ctx.pendingWaves.length > 0
        && !loop.state.generals.some(g => g.faction === Faction.COOL && g.alive)) {
        if (loop.state.phase !== GamePhase.PLAYING) loop.state.phase = GamePhase.PLAYING
        if (!spawnNextWave(loop.state, ctx)) break
        waveRuns++
        loop = runLoop(loop.state, opts.seed + waveRuns)
    }

    disposeAll()
    // 收尾时补记最后一次阵亡：若这一击直接终结战斗，循环会在钩子之前退出
    recordDeaths(loop.state, ctx)

    const result = collectBattleResult(loop.state, ctx, opts)
    return { ...result, ok: loop.ok, steps: loop.steps }
}

/** 按关卡条件收尾：先补齐未判定的胜负，再汇总体力与计数 */
export function collectBattleResult(state: GameState, ctx: RogueContext, opts: BattleOptions): BattleResult {
    const warmAlive = state.generals.some(g => g.faction === Faction.WARM && g.alive)
    const coolAlive = state.generals.some(g => g.faction === Faction.COOL && g.alive)
    const engineWinner = coolAlive ? (warmAlive ? undefined : Faction.COOL) : Faction.WARM
    if (!ctx.outcome) {
        if (!coolAlive) finish(state, ctx, 'win', '敌方全灭')
        else if (!warmAlive) finish(state, ctx, 'lose', '我方三人全部阵亡')
        else finish(state, ctx, 'timeout', `达到轮次上限（第 ${ctx.ownRound} 个己方轮次）`)
    }

    const warmHp = state.generals
        .filter(g => g.faction === Faction.WARM)
        .slice(0, opts.warmIds.length)
        .map(g => (g.alive ? Math.max(1, g.hp) : 0))

    return {
        ok: true,
        winner: engineWinner,
        outcome: ctx.outcome ?? 'timeout',
        reason: ctx.reason,
        rounds: state.roundState.roundNumber,
        ownRounds: ctx.ownRound,
        steps: 0,
        broken: ctx.broken,
        frenzyLevel: ctx.frenzyLevel,
        revived: ctx.revived,
        warmHp,
        state,
    }
}

/**
 * 交互式建局：装好本场全部规则钩子后把控制权交给界面。
 * 调用方每步先 beforeAct、再驱动引擎；分出胜负后调用 finish 释放钩子并取结果。
 */
export function beginRoguelikeBattle(opts: BattleOptions): BattleSession {
    const box: { handoff?: BattleHandoff } = {}
    runRoguelikeBattle({ ...opts, handoff: (h) => { box.handoff = h } })
    const handoff = box.handoff
    if (!handoff) throw new Error('交互式战斗建局失败：未取得会话')
    let closed = false
    return {
        state: handoff.state,
        ctx: handoff.ctx,
        brief: {
            label: opts.brief?.label ?? '战斗',
            env: opts.brief?.env,
            victory: opts.brief?.victory ?? victoryLabel(opts.victory ?? KILL_VICTORY),
            enemyTactics: [...(opts.enemyTactics ?? [])],
            enemyEquip: (opts.enemyEquip ?? []).map(e => cardFullName(e.card)),
            warmTactics: [...(opts.brief?.warmTactics ?? [])],
            frenzyThreshold: opts.frenzyThreshold ?? 8,
            restEnabled: opts.restEnabled ?? true,
        },
        beforeAct: () => {
            if (handoff.ctx.outcome) return
            recordDeaths(handoff.state, handoff.ctx)
            if (handoff.ctx.outcome) return
            settleStep(handoff.state, handoff.ctx)
        },
        finished: () => {
            if (handoff.ctx.outcome) return true
            const warmAlive = handoff.state.generals.some(g => g.faction === Faction.WARM && g.alive)
            if (!warmAlive) return true
            const coolAlive = handoff.state.generals.some(g => g.faction === Faction.COOL && g.alive)
            return !coolAlive && handoff.ctx.pendingWaves.length === 0
        },
        nextWave: () => spawnNextWave(handoff.state, handoff.ctx),
        finish: () => {
            if (!closed) {
                closed = true
                recordDeaths(handoff.state, handoff.ctx)
                handoff.dispose()
            }
            return collectBattleResult(handoff.state, handoff.ctx, opts)
        },
    }
}
