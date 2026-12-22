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
    CardSuit,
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
import { deckMetaFromDeck } from '../../engine/deck-meta'
import { addLog, createGeneralInstance, getAttackRange, hasSkillOnGeneral } from '../../engine/game-state'
import { applyLordSkillModeRule } from '../../engine/lord-skill-rules'
import { chainGeneral, dealDamage, registerDamageHook } from '../../engine/game-actions/damage'
import { performSkillJudge } from '../../engine/game-actions/judge'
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
import { registerAiObjectiveProvider, type AiObjectiveHint } from '../../engine/ai-objective-hint'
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

export type VictoryKind = 'kill' | 'survive' | 'guard' | 'tieUp' | 'decapitate' | 'capture'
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
    /**
     * decapitate（斩首）：击破指定敌方目标。
     * `highest` 取敌方体力上限最高者（定军山·斩将）；`leader` 取敌方主将（boss 战）。
     */
    decapitate?: 'highest' | 'leader'
    /**
     * capture（生擒）：目标存活且体力被压到阈值以内，同时失去行动能力
     * （手牌为空 / 被横置 / 判定区有【乐不思蜀】或【兵粮寸断】）。
     * 目标阵亡即判负，所以不能靠打死完成。
     */
    capture?: { hpAt?: number }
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
 * 敌人自带战法落到战斗结算的效果。字段双向：正向是敌方增益，`ally*` 是对我方的压制。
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
    ignoreAllyArmor?: boolean
    /** 我方体力上限 -N */
    allyMaxHpMinus?: number
    /** 我方起始手牌 -N */
    allyHandMinus?: number
    /** 我方出【杀】次数 -N（最低 1 次） */
    allySlashMinus?: number
    /** 第 N 轮内我方不能出【杀】 */
    holdAllyRounds?: number
    /** 我方角色阵亡时敌方全体摸 N 张 */
    allyDownDraw?: number
    /** 我方空手回合开始受到 N 点伤害 */
    emptyHandBurn?: number
    /** 敌方体力为 1 时造成的伤害 +N（破釜沉舟·敌） */
    lastStandDamage?: number
    /** 敌方体力 ≤2 时造成的伤害 +N（困兽犹斗·敌） */
    lowHpDamage?: number
    /** 敌方手牌少于体力时造成的伤害 +N（轻兵疾进·敌） */
    lowHandDamage?: number
    /** 敌方对体力上限最高的我方角色伤害 +N（擒贼擒王·敌） */
    highMaxHpDamage?: number
    /** 敌方空手时受到的伤害 -N（空城之计·敌） */
    emptyHandGuard?: number
    /** 敌方有防具时受到的【杀】伤害 -N（坚壁清野·敌） */
    armorGuard?: number
    /** 本场敌方实际持有的战法 label，供战斗内逐条钩子读取 */
    labels?: string[]
}

/** 战法池里敌方也能拿的那部分（除简易经济三件外，敌我共用同一套 71 条战法） */
export const ENEMY_TACTICS: Record<string, EnemyMods> = {
    胆量剥夺: { allySlashMinus: 1 },
    隔山打牛: { ignoreAllyArmor: true },
    士气剥夺: { allyMaxHpMinus: 1 },
    招募后勤: { draw: 1, startHand: -2 },
    潜龙在渊: { slashPlus: 1 },
    屯粮积草: { startHand: 1 },
    按兵不动: { holdAllyRounds: 1 },
    四面楚歌: { emptyHandBurn: 1 },
    反客为主: { allyDownDraw: 1 },
    破釜沉舟: { lastStandDamage: 1 },
    困兽犹斗: { lowHpDamage: 1 },
    轻兵疾进: { lowHandDamage: 1 },
    擒贼擒王: { highMaxHpDamage: 1 },
    空城之计: { emptyHandGuard: 1 },
    坚壁清野: { armorGuard: 1 },
}

/** 与玩家战法池共同的 71 条；没有专门建局修正的条目仍需战斗内钩子 */
const SHARED_ENEMY_LABELS = [
    '胆量剥夺', '隔山打牛', '以战养战', '士气剥夺', '招募后勤', '潜龙在渊', '淬血', '屯粮积草',
    '破釜沉舟', '空城之计', '严刑峻法', '按兵不动', '反客为主', '哀兵必胜', '坚壁清野',
    '围魏救赵', '以逸待劳', '骄兵之计', '兵贵神速', '火烧连营', '背水一战', '草木皆兵',
    '犒赏三军', '借东风', '甲光向日', '背城借一', '空营', '陷阵', '断粮', '疑兵之计',
    '趁火打劫', '先声夺人', '结营', '夜袭', '军械整备', '号令三军', '烽火', '犒军',
    '水淹七军', '以杀止杀', '瓮中捉鳖', '铁索横江', '兵不厌诈', '望梅止渴', '退避三舍',
    '抛砖引玉', '连环计', '增兵减灶', '釜底抽薪', '李代桃僵', '四两拨千斤', '擒贼擒王',
    '调虎离山', '四面楚歌', '关门捉贼', '暗度陈仓', '卧薪尝胆', '轻兵疾进', '绝处逢生',
    '玉石俱焚', '厚积薄发', '困兽犹斗', '料事如神', '因势利导', '以夷制夷', '勇冠三军',
    '锁江连舟', '据险观变', '养精蓄锐', '以血还血', '藏锋敛锐',
    '卧薪尝胆', '及时雨', '雷鸣', '策定天下', '雷震', '偏转甲', '技艺',
] as const

for (const label of SHARED_ENEMY_LABELS) {
    if (!ENEMY_TACTICS[label]) ENEMY_TACTICS[label] = {}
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
        out.allyMaxHpMinus = (out.allyMaxHpMinus ?? 0) + (mod.allyMaxHpMinus ?? 0)
        out.allyHandMinus = (out.allyHandMinus ?? 0) + (mod.allyHandMinus ?? 0)
        out.allySlashMinus = (out.allySlashMinus ?? 0) + (mod.allySlashMinus ?? 0)
        out.holdAllyRounds = Math.max(out.holdAllyRounds ?? 0, mod.holdAllyRounds ?? 0)
        out.allyDownDraw = (out.allyDownDraw ?? 0) + (mod.allyDownDraw ?? 0)
        out.emptyHandBurn = (out.emptyHandBurn ?? 0) + (mod.emptyHandBurn ?? 0)
        out.ignoreAllyArmor = out.ignoreAllyArmor || mod.ignoreAllyArmor
        out.lastStandDamage = (out.lastStandDamage ?? 0) + (mod.lastStandDamage ?? 0)
        out.lowHpDamage = (out.lowHpDamage ?? 0) + (mod.lowHpDamage ?? 0)
        out.lowHandDamage = (out.lowHandDamage ?? 0) + (mod.lowHandDamage ?? 0)
        out.highMaxHpDamage = (out.highMaxHpDamage ?? 0) + (mod.highMaxHpDamage ?? 0)
        out.emptyHandGuard = (out.emptyHandGuard ?? 0) + (mod.emptyHandGuard ?? 0)
        out.armorGuard = (out.armorGuard ?? 0) + (mod.armorGuard ?? 0)
    }
    out.labels = [...tactics]
    return out
}

/** 战法落到战斗结算的效果（§5.3） */
export interface TacticEffects {
    /** 士气剥夺：敌方全体体力上限 -1 */
    enemyMaxHp?: number
    /** 招募后勤：我方起始手牌 -2 */
    allyHand?: number
    /** 以战养战：每击破一名敌人，我方受伤最重者回复该点数体力 */
    onKillHeal?: number
    /** 敌方每名角色每回合摸牌 +N（难度 2 与战法共用） */
    enemyDraw?: number
    /** 胆量剥夺：敌方每名角色每回合出【杀】次数 -N（最低 1 次） */
    enemySlashMinus?: number
    /** 潜龙在渊：我方每名角色每回合出【杀】次数 +N */
    allySlashPlus?: number
    /** 隔山打牛：我方的【杀】无视敌方防具 */
    ignoreEnemyArmor?: boolean
    /** 淬血：每个己方轮次首次【杀】造成伤害后摸 N 张 */
    cuixueDraw?: number
    /** 我方每名角色每回合摸牌 +N（招募后勤的第二半） */
    allyDraw?: number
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
    onAllyDownDraw?: number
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
    /** 背水一战：我方全体体力上限 -N（仅战斗层直接传参时用；整局走 allyMaxHp） */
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
    allyDrawMinus?: number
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
    /** 关门捉贼：每场战斗每名己方角色限一次，我方【杀】不能被响应 */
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
    /** 卧薪尝胆：己方回合外每受到 1 次伤害，下一次己方伤害 +N */
    revengeDamage?: number
    /** 及时雨：己方角色回合外失去最后一张手牌后摸 N 张 */
    timelyRainDraw?: number
    /** 雷鸣：所有角色判定阶段各进行一次闪电判定 */
    thunderJudge?: boolean
    /** 策定天下：己方角色使用锦囊牌造成伤害后摸 N 张（每名角色出牌阶段一次） */
    strategyDraw?: number
    /** 雷震：战斗开始时全场各受到 N 点雷电伤害 */
    thunderStart?: number
    /** 偏转甲：己方角色每次受伤后对随机敌人造成 N 点伤害 */
    deflectArmor?: number
    /** 技艺：己方技能直接造成伤害 +N */
    craftDamage?: number
}

export interface BattleOptions {
    seed: number
    /** 本局共用牌堆（会被洗牌，调用方不必保留顺序） */
    deck: Card[]
    allyIds: string[]
    coolIds: string[]
    /** 敌方主将（boss）的武将 id；斩首 / 生擒的判定目标 */
    leaderId?: string
    /** 护卫目标：作为我方额外角色入场，不参与养成 */
    npcId?: string
    /** 与我方武将一一对应的入场体力（不足时按体力上限） */
    allyStartHp?: number[]
    /** 与我方武将一一对应的入场体力上限（整局修正，如背水一战） */
    allyMaxHp?: number[]
    /** 与我方武将一一对应的额外技能 */
    allySkills?: string[][]
    /** 与敌方武将一一对应的额外技能（敌方固定包） */
    enemySkills?: string[][]
    /** 判定阶段前公开牌堆顶（雷狱·雷云） */
    judgeReveal?: boolean
    /** 固定敌方包的开局手牌（index 对应 coolIds） */
    enemyStartCards?: { index: number; card: Card }[]
    /** 开局装备（下标对应 allyIds） */
    allyEquip?: { index: number; card: Card }[]
    /** 开局额外手牌（下标对应 allyIds） */
    allyExtraHand?: { index: number; card: Card }[]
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
    /** 开局横置战斗日志的标签（缺省「赤壁」） */
    enemyChainedLabel?: string
    /** 敌方先手（逍遥津·孙权 / 乌巢·曹操） */
    enemyFirst?: boolean
    /** 我方主将开局装备【八卦阵】（街亭·蜀军据山） */
    allyArmorGift?: number
    /** 敌方全体手牌上限 -N（街亭·魏军断汲道） */
    enemyHandLimitMinus?: number
    /** 敌方【杀】指定我方后，我方全体摸 N 张（草船借箭·孔明） */
    enemySlashDraw?: number
    /** 我方全体体力上限 +N（乌巢·袁绍守粮待援） */
    allyMaxHpBonus?: number
    /** 赤壁·曹操：连环（满血者以 1 点体力换队友 1 点回复） */
    allyChain?: boolean
    /** 定军山·黄忠 / 下邳·吕布：我方【杀】无距离限制 */
    allySlashNoRange?: boolean
    /** 界桥·麴义 / 下邳·吕布：每个己方轮次首张【杀】不能被【闪】响应 */
    allyAvoidSlash?: boolean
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
    allySlashBonus?: number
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
    brief?: {
        label: string
        env?: string
        victory: string
        allyTactics: string[]
        allyTacticDetails?: RogueBrief['allyTacticDetails']
        publicDeck?: RogueBrief['publicDeck']
    }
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
    allyTactics: string[]
    /** 我方战法详情（战斗内查看用） */
    allyTacticDetails?: {
        label: string
        description: string
        category: string
        rarity?: 'common' | 'rare'
    }[]
    /** 公有牌堆摘要（战斗内查看用） */
    publicDeck?: { label: string; count: number }[]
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
        case 'decapitate': return v.decapitate === 'leader'
            ? '斩首：击破敌方主将'
            : '斩将：击破敌方体力上限最高的角色'
        case 'capture': return `生擒：把敌方主将体力压到 ${v.capture?.hpAt ?? 1} 点以内，且其手牌为空 / 被横置 / 判定区有【乐不思蜀】或【兵粮寸断】；击杀目标即失败`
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
    /** 战斗结束时的我方体力（与 allyIds 对齐，NPC 不在此列） */
    allyHp: number[]
    state: GameState
}

function rogueSeatRoles(count: number): SeatRole[] {
    // 爬塔的 1 号位是主将，但不是统率三军主帅：用 LEADER 避免主帅专属规则混入
    const roles: SeatRole[] = [SeatRole.LEADER, SeatRole.FLANK_A, SeatRole.FLANK_B]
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

/** 建局：按座次放武将、发初始手牌、开始第 1 轮 */
export function createRoguelikeBattle(opts: BattleOptions): GameState {
    setRandomSeed(opts.seed)
    const tactic = opts.tactic ?? {}
    const mods = { extraHand: opts.enemyExtraHand ?? 0, extraMaxHp: opts.enemyExtraMaxHp ?? 0 }
    const enemyMods = enemyModsOf(opts.enemyTactics ?? [])
    const players: Record<string, Player> = {
        [HUMAN_PLAYER_ID]: { id: HUMAN_PLAYER_ID, nickname: '我方', faction: Faction.WARM },
        [AI_PLAYER_ID]: { id: AI_PLAYER_ID, nickname: '敌方', faction: Faction.COOL },
    }
    const state: GameState = {
        variant: 'roguelike',
        phase: GamePhase.PLAYING,
        mode: GameMode.CLASSIC,
        poolVersion: getPoolPreference(),
        players,
        factionPlayerIds: {
            [Faction.WARM]: HUMAN_PLAYER_ID,
            [Faction.COOL]: AI_PLAYER_ID,
        },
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

    const allyIds = opts.npcId ? [...opts.allyIds, opts.npcId] : [...opts.allyIds]
    for (const [ids, faction, playerId] of [
        [allyIds, Faction.WARM, HUMAN_PLAYER_ID],
        [opts.coolIds, Faction.COOL, AI_PLAYER_ID],
    ] as const) {
        const roles = rogueSeatRoles(ids.length)
        ids.forEach((id, i) => {
            const def = getGeneralById(id)
            if (!def) return
            const rg = createGeneralInstance(def, playerId, faction, roles[i] ?? SeatRole.FLANK_B)
            applyLordSkillModeRule(rg, GameMode.CLASSIC)
            state.generals.push(rg)
        })
    }

    // 入场体力：跨战斗保留上次的剩余体力，阵亡者以一半上限登场
    const allyInstances = state.generals.filter(g => g.faction === Faction.WARM)
    allyInstances.forEach((g, i) => {
        const max = opts.allyMaxHp?.[i]
        if (max !== undefined) g.maxHp = Math.max(1, Math.min(g.maxHp, max))
        const hp = opts.allyStartHp?.[i]
        if (hp !== undefined) g.hp = Math.max(1, Math.min(g.maxHp, hp))
        g.hp = Math.min(g.hp, g.maxHp)
    })

    // 战役「乌巢·袁绍」：守粮待援，我方全体体力上限 +N
    if ((opts.allyMaxHpBonus ?? 0) > 0) {
        for (const g of allyInstances) {
            g.maxHp += opts.allyMaxHpBonus as number
            g.hp += opts.allyMaxHpBonus as number
        }
        addLog(state, `【守粮待援】我方全体体力上限 +${opts.allyMaxHpBonus}`)
    }

    // 背水一战：我方全体体力上限 -N（只影响本场战斗）
    if (tactic.lastStandMaxHp) {
        for (const g of allyInstances) {
            g.maxHp = Math.max(1, g.maxHp - tactic.lastStandMaxHp)
            g.hp = Math.min(g.hp, g.maxHp)
        }
        addLog(state, `【背水一战】我方全体体力上限 -${tactic.lastStandMaxHp}`)
    }

    // 敌方战法「士气剥夺」：我方全体体力上限 -N
    if ((enemyMods.allyMaxHpMinus ?? 0) > 0) {
        for (const g of allyInstances) {
            g.maxHp = Math.max(1, g.maxHp - (enemyMods.allyMaxHpMinus as number))
            g.hp = Math.min(g.hp, g.maxHp)
        }
        addLog(state, `【敌方战法·士气剥夺】我方全体体力上限 -${enemyMods.allyMaxHpMinus}`)
    }

    // 技能：首领战三选一换来的技能写进 acquiredSkills
    allyInstances.forEach((g, i) => {
        for (const skill of opts.allySkills?.[i] ?? []) {
            if (!g.acquiredSkills.includes(skill)) g.acquiredSkills.push(skill)
        }
    })
    // 固定敌方包的额外技能（与 enemies 顺序对齐）
    state.generals.filter(g => g.faction === Faction.COOL).forEach((g, i) => {
        for (const skill of opts.enemySkills?.[i] ?? []) {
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

    state.deckMeta = { size: opts.deck.length, counts: { ...deckMetaFromDeck(opts.deck).counts } }
    state.deck = shuffleInPlace([...opts.deck])

    // 战役「街亭·蜀军」：据山扎营，主将开局装备【八卦阵】（共用牌堆里只有一张）
    if ((opts.allyArmorGift ?? 0) > 0) {
        const holder = allyInstances[0]
        const armor = takeCardByName(state, EquipmentCardName.EIGHT_TRIGRAMS as Card['name'])
        if (holder && armor && !holder.equip.armor) {
            holder.equip.armor = armor
            addLog(state, `【据山扎营】【${nameOf(holder)}】开局装备【八卦阵】`)
        }
    }
    // 起始手牌：我方战法只改我方，敌方战法只改敌方；基础 4 张对双方相同
    const allyHand = Math.max(0, (opts.initialHand ?? 4)
        + (tactic.allyHand ?? 0) + (tactic.stockpile ?? 0)
        - (enemyMods.allyHandMinus ?? 0) - (enemyMods.labels?.includes('草木皆兵') ? 1 : 0))
    const coolHand = Math.max(0, (opts.initialHand ?? 4)
        + mods.extraHand + (enemyMods.startHand ?? 0) - (tactic.enemyHandPenalty ?? 0))
    for (const g of state.generals) {
        g.hand = drawCards(state, g.faction === Faction.COOL ? coolHand : allyHand)
    }
    const setupLabels = enemyMods.labels ?? []
    for (const g of state.generals) {
        if (g.faction !== Faction.COOL) continue
        if (setupLabels.includes('背城借一')) g.handLimitPenalty = (g.handLimitPenalty ?? 0) + 1
        if (setupLabels.includes('增兵减灶')) g.handLimitPenalty = (g.handLimitPenalty ?? 0) - 1
        if (setupLabels.includes('卧薪尝胆')) {
            g.maxHp = Math.max(1, g.maxHp - 1)
            g.hp = Math.min(g.hp, g.maxHp)
        }
    }

    // 消耗品：开局装备已在装备区，开局额外手牌直接入手
    for (const { index, card } of opts.allyEquip ?? []) {
        const g = allyInstances[index]
        if (g && card.equipSlot) g.equip[card.equipSlot] = card
    }
    for (const { index, card } of opts.allyExtraHand ?? []) {
        allyInstances[index]?.hand.push(card)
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
    // 固定敌方包的开局手牌：直接入手，日志公开，便于战前读懂套路
    for (const { index, card } of opts.enemyStartCards ?? []) {
        const g = coolInstances[index]
        if (!g) continue
        g.hand.push(card)
        addLog(state, `【${nameOf(g)}】开局手牌：${cardFullName(card)}`)
    }

    // 战法「借东风」：开场我方全体各获得 N 张【闪】（从共用牌堆 / 弃牌区取，取不到就跳过）
    if ((tactic.dodgeGift ?? 0) > 0) {
        let given = 0
        for (const g of allyInstances) {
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
    const enemyLabelsForSetup = enemyMods.labels ?? []
    if (enemyLabelsForSetup.includes('借东风')) {
        let given = 0
        for (const g of coolInstances) {
            const card = takeCardByName(state, BasicCardName.DODGE)
            if (!card) break
            g.hand.push(card)
            given++
        }
        if (given > 0) addLog(state, `【借东风·敌】敌方共获得 ${given} 张【闪】`)
    }
    if (enemyLabelsForSetup.includes('先声夺人')) {
        for (const g of allyInstances) {
            if (g.hand.length === 0) continue
            const [card] = g.hand.splice(randomInt(g.hand.length), 1)
            state.discard.push(card)
        }
        addLog(state, `【先声夺人·敌】我方每人随机弃 1 张手牌`)
    }

    // 战法「背城借一」：我方全体手牌上限 -N（代价，由【杀】加伤换回来）
    if ((tactic.handLimitPenalty ?? 0) > 0) {
        for (const g of allyInstances) {
            g.handLimitPenalty = (g.handLimitPenalty ?? 0) + (tactic.handLimitPenalty ?? 0)
        }
        addLog(state, `【背城借一】我方全体手牌上限 -${tactic.handLimitPenalty}`)
    }

    // 战法「增兵减灶」：我方全体手牌上限 +N（handLimitPenalty 为负即上限增加）
    if ((tactic.handLimitBonus ?? 0) > 0) {
        for (const g of allyInstances) {
            g.handLimitPenalty = (g.handLimitPenalty ?? 0) - (tactic.handLimitBonus ?? 0)
        }
        addLog(state, `【增兵减灶】我方全体手牌上限 +${tactic.handLimitBonus}`)
    }

    // 战役「兴势·王平」：多张旗帜，我方全体手牌上限 +2
    if ((opts.bulwark ?? 0) > 0) {
        for (const g of allyInstances) {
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
    if (enemyMods.ignoreAllyArmor) {
        for (const g of allyInstances) {
            const armor = g.equip.armor
            if (!armor) continue
            state.discard.push(armor)
            g.equip.armor = undefined
            addLog(state, `【敌方战法·隔山打牛】【${nameOf(g)}】的${cardFullName(armor)}被穿透`)
        }
    }

    // 锁江连舟：我方【铁索连环】可指定任意名角色为目标（引擎侧开关 ironChainAnyTargets）
    if (tactic.chainAnyTargets) {
        for (const g of allyInstances) g.ironChainAnyTargets = true
        addLog(state, '【锁江连舟】我方【铁索连环】可指定任意名角色为目标')
    }
    if (setupLabels.includes('锁江连舟')) {
        for (const g of state.generals) {
            if (g.faction === Faction.COOL) g.ironChainAnyTargets = true
        }
        addLog(state, '【锁江连舟·敌】敌方【铁索连环】可指定任意名角色为目标')
    }
    // 藏锋敛锐：满体力时可以用【桃】，改为获得 1 点护甲
    if (tactic.peachArmor) {
        for (const g of allyInstances) g.peachToArmor = true
        addLog(state, '【藏锋敛锐】我方满体力时可以用【桃】改为获得护甲')
    }
    if (setupLabels.includes('藏锋敛锐')) {
        for (const g of state.generals) {
            if (g.faction === Faction.COOL) g.peachToArmor = true
        }
        addLog(state, '【藏锋敛锐·敌】敌方满体力时可以用【桃】改为获得护甲')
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
        addLog(state, `【${opts.enemyChainedLabel ?? '赤壁'}】敌方全体开局横置`)
    }

    // 战役「合肥逍遥津」：敌方先手
    if (opts.enemyFirst) {
        const firstEnemy = state.generals.findIndex(g => g.faction === Faction.COOL)
        state.roundState.firstMover = Faction.COOL
        state.activePlayerFaction = Faction.COOL
        state.activeGeneralIndex = firstEnemy >= 0 ? firstEnemy : 0
        addLog(state, `═══ 战斗开始 ═══ 敌方先手（狂暴阈值第 ${opts.frenzyThreshold ?? 8} 轮）`)
        if (state.pendingResponseQueue.length === 0) runTurnStart(state)
        return state
    }

    state.activeGeneralIndex = 0
    state.activePlayerFaction = Faction.WARM
    addLog(state, `═══ 战斗开始 ═══ 我方先手（狂暴阈值第 ${opts.frenzyThreshold ?? 8} 轮）`)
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
    allyDraw: number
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
    onAllyDownDraw: number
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
    allySlashUsed: Map<number, boolean>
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
    allyDrawMinus: number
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
    /** 关门捉贼：已经用掉本次资格的角色键（playerId:generalId，每名角色每场限一次） */
    lockGateUsed: string[]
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
    allyChain: boolean
    /** 我方【杀】无距离限制 */
    allySlashNoRange: boolean
    /** 每个己方轮次首张【杀】不能被【闪】响应 */
    allyAvoidSlash: boolean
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
    allyHurtRound: number
    /** 五丈原：已反击过的角色与轮次 */
    reflectRound: Map<number, number>
    /** 石亭·陆逊：敌方减员时我方摸牌数 */
    killDraw: number
    /** 东兴·丁奉：低手牌补牌数 */
    lowHandDraw: number
    /** 陈仓·孔明：我方【杀】伤害加成 */
    allySlashBonus: number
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
    /** 及时雨：回合外失去最后一张手牌后摸牌数 */
    timelyRainDraw: number
    /** 卧薪尝胆：己方累计的下次伤害加成 */
    revengeCharges: number
    /** 卧薪尝胆：敌方累计的下次伤害加成 */
    enemyRevengeCharges: number
    /** 卧薪尝胆 / 偏转甲：加成值 */
    revengeDamage: number
    deflectArmor: number
    /** 策定天下：敌方锦囊伤害后摸牌数 */
    enemyStrategyDraw: number
    /** 策定天下：己方锦囊伤害后摸牌数 */
    strategyDraw: number
    /** 策定天下：已触发过的角色行动 */
    strategySeen: Set<string>
    /** 雷鸣：所有角色判定阶段的闪电判定是否已结算 */
    thunderJudge: boolean
    thunderSeen: Set<number>
    /** 雷云：判定前公开牌堆顶 */
    judgeReveal: boolean
    judgeRevealSeen: Set<number>
    /** 雷震：开场雷电伤害 */
    thunderStart: number
    /** 技艺：技能伤害加值 */
    craftDamage: number
    /** 偏转甲嵌套反伤保护 */
    deflectBusy: boolean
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
    /** 生擒目标下标 */
    captureTargetIndex?: number
    /** 通过特殊行动队列行动的角色下标（不计入己方轮次） */
    specialIndices: Set<number>
    /** 本己方轮次已经开始过回合的角色下标 */
    allyTurnsThisRound: Set<number>
    /** 上一次计数的回合序号（turnSerial），同一回合内的多次结算不重复计数 */
    lastAllyTurnSerial: number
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
        allyDraw: 0,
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
        onAllyDownDraw: 0,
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
        allySlashUsed: new Map<number, boolean>(),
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
        allyDrawMinus: 0,
        enemyFirstDrawMinus: 0,
        enemyFirstSeen: new Set<number>(),
        lastGaspHeal: 0,
        kingSlayer: 0,
        tigerTrick: false,
        emptyHandBurn: 0,
        lockGate: false,
        lockGateUsed: [],
        secretPass: false,
        secretUsed: false,
        pendingWaves: [],
        waveHand: 4,
        enemySlashDraw: 0,
        enemySlashDrawRound: -1,
        allyChain: false,
        allySlashNoRange: false,
        allyAvoidSlash: false,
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
        allyHurtRound: -1,
        reflectRound: new Map<number, number>(),
        killDraw: 0,
        lowHandDraw: 0,
        allySlashBonus: 0,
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
        timelyRainDraw: 0,
        revengeCharges: 0,
        enemyRevengeCharges: 0,
        revengeDamage: 0,
        deflectArmor: 0,
        enemyStrategyDraw: 0,
        strategyDraw: 0,
        strategySeen: new Set<string>(),
        thunderJudge: false,
        thunderSeen: new Set<number>(),
        judgeReveal: false,
        judgeRevealSeen: new Set<number>(),
        thunderStart: 0,
        craftDamage: 0,
        deflectBusy: false,
        drawHandLimit: false,
        judgeDraw: 0,
        idleRoundDraw: 0,
        healDraw: 0,
        healBlast: 0,
        chainAnyTargets: false,
        peachArmor: false,
        armorLimitMarks: new Map<number, number>(),
        specialIndices: new Set<number>(),
        allyTurnsThisRound: new Set<number>(),
        lastAllyTurnSerial: -1,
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

/** 生擒所需的「失去行动能力」：空手 / 被横置 / 判定区有【乐不思蜀】或【兵粮寸断】 */
function isTiedDown(state: GameState, index: number): boolean {
    const g = state.generals[index]
    if (!g) return false
    if (g.hand.length === 0) return true
    if (g.chained) return true
    return g.judgeZone.some(c =>
        c.name === TrickCardName.OVERINDULGENCE || c.name === TrickCardName.SUPPLY_SHORTAGE)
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
        if (ctx.calmRoundDraw > 0 && ctx.allyHurtRound !== round - 1) {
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
    if ((ctx.enemyMods.labels ?? []).includes('犒赏三军')) {
        const weakest = state.generals
            .filter(g => g.faction === Faction.COOL && g.alive)
            .sort((a, b) => a.hand.length - b.hand.length)[0]
        if (weakest) {
            weakest.hand.push(...drawCards(state, 1))
            addLog(state, `【犒赏三军·敌】【${nameOf(weakest)}】手牌最少，摸 1 张牌`)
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

/** 敌方自身战法在敌方回合开始的钩子 */
function applyEnemyHolderTurnStart(state: GameState, ctx: RogueContext, g: GameState['generals'][number], name: string): void {
    const labels = ctx.enemyMods.labels ?? []
    const has = (label: string) => labels.includes(label)
    if (has('军械整备') && g.equip.weapon) {
        g.hand.push(...drawCards(state, 1))
        addLog(state, `【军械整备·敌】【${name}】手握${cardFullName(g.equip.weapon)}，摸 1 张牌`)
    }
    if (has('号令三军') && g.hand.length < g.hp) {
        g.hand.push(...drawCards(state, 1))
        addLog(state, `【号令三军·敌】【${name}】手牌少于体力值，摸 1 张牌`)
    }
    if (has('望梅止渴') && g.hp < g.maxHp) {
        g.hand.push(...drawCards(state, 1))
        addLog(state, `【望梅止渴·敌】【${name}】体力未满，摸 1 张牌`)
    }
    if (has('结营') && g.hp < g.maxHp) {
        g.hp += 1
        addLog(state, `【结营·敌】【${name}】整顿营寨，回复 1 点体力`)
    }
    if (has('兵贵神速') && ctx.ownRound < 1) {
        g.slashNoRangeTurn = true
        addLog(state, `【兵贵神速·敌】【${name}】第一轮【杀】无距离限制`)
    }
}

/** 敌方战法在我方回合开始的压制钩子 */
function applyEnemyDebuffTurnStart(state: GameState, ctx: RogueContext, g: GameState['generals'][number], name: string): void {
    const labels = ctx.enemyMods.labels ?? []
    const has = (label: string) => labels.includes(label)
    if (has('调虎离山') && ctx.ownRound < 1) {
        const front = state.generals.find(x => x.faction === Faction.WARM && x.alive)
        if (front === g) {
            g.useOnlySelfTurn = state.turnSerial
            addLog(state, `【调虎离山·敌】【${name}】本回合使用牌只能以自己为目标`)
        }
    }
    if (has('四面楚歌') && g.hand.length === 0) {
        addLog(state, `【四面楚歌·敌】【${name}】没有手牌，受到 1 点伤害`)
        dealDamage(state, null, g, 1)
    }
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
            const emptyEquip = Math.max(0, 4 - Object.values(g.equip).filter(Boolean).length)
            const extra = Math.min(5, emptyEquip)
            if (extra > 0) {
                g.extraSlashCount = (g.extraSlashCount ?? 0) + extra
                addLog(state, `【敌方战法·潜龙在渊】【${name}】空装备区 ${emptyEquip} 个，本回合出【杀】次数 +${extra}`)
            }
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
        applyEnemyHolderTurnStart(state, ctx, g, name)
        return
    }
    if (g.faction !== Faction.WARM) return
    // 敌方自带战法对我方的压制
    if ((ctx.enemyMods.allySlashMinus ?? 0) > 0 && slashQuotaBase(g) > 1) {
        g.extraSlashCount = Math.max(0, (g.extraSlashCount ?? 0) - (ctx.enemyMods.allySlashMinus as number))
        addLog(state, `【敌方战法·胆量剥夺】【${name}】本回合出【杀】次数 -${ctx.enemyMods.allySlashMinus}`)
    }
    if ((ctx.enemyMods.holdAllyRounds ?? 0) > 0 && ctx.ownRound < (ctx.enemyMods.holdAllyRounds as number)) {
        g.cannotSlashTurn = true
        addLog(state, `【敌方战法·按兵不动】【${name}】第一轮不能使用【杀】`)
    }
    if ((ctx.enemyMods.emptyHandBurn ?? 0) > 0 && g.hand.length === 0) {
        addLog(state, `【敌方战法·四面楚歌】【${name}】没有手牌，受到 ${ctx.enemyMods.emptyHandBurn} 点伤害`)
        dealDamage(state, null, g, ctx.enemyMods.emptyHandBurn as number)
    }
    if (ctx.allyDraw > 0) {
        g.hand.push(...drawCards(state, ctx.allyDraw))
        addLog(state, `【${name}】摸牌阶段额外摸 ${ctx.allyDraw} 张`)
    }
    if (ctx.qianlong) {
        const emptyEquip = Math.max(0, 4 - Object.values(g.equip).filter(Boolean).length)
        const extra = Math.min(5, emptyEquip)
        if (extra > 0) {
            g.extraSlashCount = (g.extraSlashCount ?? 0) + extra
            addLog(state, `【潜龙在渊】【${name}】空装备区 ${emptyEquip} 个，本回合出【杀】次数 +${extra}`)
        }
    }
    // 东兴「雪中奋短兵」：手牌不足时补牌
    if (ctx.lowHandDraw > 0 && g.hand.length <= 2) {
        g.hand.push(...drawCards(state, ctx.lowHandDraw))
        addLog(state, `【雪中奋短兵】【${name}】手牌不足，摸 ${ctx.lowHandDraw} 张牌`)
    }
    // 赤壁·曹操「连环」：满血者以 1 点体力换体力最低的队友 1 点回复
    if (ctx.allyChain && g.hp >= g.maxHp) {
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
    applyEnemyDebuffTurnStart(state, ctx, g, name)
}

/**
 * 己方轮次计数：我方存活角色各开始过一个回合，才算一个完整轮次。
 *
 * 以 `turnSerial` 判定「回合开始」，而不是每次结算都记一次：
 * 一名角色在一个回合里可能出很多张牌，若按结算步计数，1 人队伍会把
 * 每个动作都算成一轮，狂暴在第 2 个引擎轮次就叠满。
 * 阵亡 / 休整中的角色不再行动，所以分母按存活角色算。
 */
function countOwnRound(state: GameState, ctx: RogueContext): void {
    const serial = state.turnSerial ?? 0
    if (serial !== ctx.lastAllyTurnSerial) {
        ctx.lastAllyTurnSerial = serial
        const idx = state.activeGeneralIndex
        const g = state.generals[idx]
        if (g && g.faction === Faction.WARM && g.alive && !ctx.specialIndices.has(idx)) {
            ctx.allyTurnsThisRound.add(idx)
        }
    }
    const active = state.generals
        .map((x, i) => ({ x, i }))
        .filter(({ x, i }) => x.alive && x.faction === Faction.WARM && !ctx.specialIndices.has(i))
        .map(({ i }) => i)
    if (active.length === 0) return
    if (active.some(i => !ctx.allyTurnsThisRound.has(i))) return
    ctx.allyTurnsThisRound.clear()
    beginOwnRound(state, ctx)
}

/** 以逸待劳：上一名我方角色回合内未出【杀】，回合结束时摸牌 */
function settleRestraint(state: GameState, ctx: RogueContext): void {
    const enemyLabels = ctx.enemyMods.labels ?? []
    const prevIndex = ctx.lastActorIndex
    if (prevIndex >= 0) {
        const prevGeneral = state.generals[prevIndex]
        if (prevGeneral && prevGeneral.faction === Faction.COOL && prevGeneral.alive
            && enemyLabels.includes('以逸待劳') && (state.attackUsedThisTurn ?? 0) === 0) {
            prevGeneral.hand.push(...drawCards(state, 1))
            addLog(state, `【以逸待劳·敌】【${nameOf(prevGeneral)}】回合内未出【杀】，摸 1 张牌`)
        }
    }
    if (ctx.restraintDraw <= 0) return
    const prev = ctx.lastActorIndex
    if (prev < 0) return
    const g = state.generals[prev]
    if (!g || g.faction !== Faction.WARM || !g.alive) return
    if (ctx.specialIndices.has(prev)) return
    if (ctx.allySlashUsed.get(prev)) return
    g.hand.push(...drawCards(state, ctx.restraintDraw))
    const name = getGeneralById(g.generalId)?.name ?? g.generalId
    addLog(state, `【以逸待劳】【${name}】回合内未出【杀】，摸 ${ctx.restraintDraw} 张牌`)
}

/** 料事如神：敌方角色于判定阶段判定时，我方全体摸牌 */
export function settleJudgeDraw(state: GameState, ctx: RogueContext): void {
    const enemyLabels = ctx.enemyMods.labels ?? []
    if (enemyLabels.includes('料事如神') && state.turnPhase === TurnPhase.JUDGE) {
        const active = state.generals[state.activeGeneralIndex]
        if (active?.faction === Faction.WARM) {
            const serial = `enemyJudge:${state.turnSerial ?? 0}`
            if (!ctx.ambushSeen.has(serial)) {
                ctx.ambushSeen.add(serial)
                for (const g of state.generals) {
                    if (g.faction !== Faction.COOL || !g.alive) continue
                    g.hand.push(...drawCards(state, 1))
                }
                addLog(state, `【料事如神·敌】【${nameOf(active)}】判定，敌方全体各摸 1 张牌`)
            }
        }
    }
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
    if (endedIndex < 0) return
    const ended = state.generals[endedIndex]
    if (!ended) return
    const enemyLabels = ctx.enemyMods.labels ?? []
    if (ended.faction === Faction.WARM && enemyLabels.includes('据险观变')
        && (ended.cardsUsedOnOthersThisTurn ?? 0) === 0) {
        for (const g of state.generals) {
            if (g.faction !== Faction.COOL || !g.alive) continue
            g.hand.push(...drawCards(state, 1))
        }
        addLog(state, `【据险观变·敌】【${nameOf(ended)}】整回合没有对其他角色使用过牌，敌方全体各摸 1 张牌`)
    }
    if (ctx.idleRoundDraw <= 0) return
    if (ended.faction !== Faction.COOL) return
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
    const enemyLabelsForTrace = ctx.enemyMods.labels ?? []
    state.generals.forEach((g, idx) => {
        const prevHand = ctx.handSnap.get(idx)
        if (enemyLabelsForTrace.includes('绝处逢生') && g.faction === Faction.COOL && g.alive
            && prevHand !== undefined && prevHand > 0 && g.hand.length === 0 && activeIdx !== idx) {
            g.hand.push(...drawCards(state, 1))
            addLog(state, `【绝处逢生·敌】【${nameOf(g)}】回合外失去最后一张手牌，摸 1 张牌`)
        }
        if (enemyLabelsForTrace.includes('及时雨') && g.faction === Faction.COOL && g.alive
            && prevHand !== undefined && prevHand > 0 && g.hand.length === 0 && activeIdx !== idx) {
            g.hand.push(...drawCards(state, 2))
            addLog(state, `【及时雨·敌】【${nameOf(g)}】回合外失去最后一张手牌，摸 2 张牌`)
        }
        if (ctx.lastHandLostDraw > 0 && g.faction === Faction.WARM && g.alive
            && prevHand !== undefined && prevHand > 0 && g.hand.length === 0 && activeIdx !== idx) {
            g.hand.push(...drawCards(state, ctx.lastHandLostDraw))
            addLog(state, `【绝处逢生】【${nameOf(g)}】回合外失去最后一张手牌，摸 ${ctx.lastHandLostDraw} 张牌`)
        }
        if (ctx.timelyRainDraw > 0 && g.faction === Faction.WARM && g.alive
            && prevHand !== undefined && prevHand > 0 && g.hand.length === 0 && activeIdx !== idx) {
            g.hand.push(...drawCards(state, ctx.timelyRainDraw))
            addLog(state, `【及时雨】【${nameOf(g)}】回合外失去最后一张手牌，摸 ${ctx.timelyRainDraw} 张牌`)
        }
        ctx.handSnap.set(idx, g.hand.length)

        const prevHp = ctx.hpSnap.get(idx)
        if (g.faction === Faction.COOL && g.alive && prevHp !== undefined && g.hp > prevHp) {
            const labels = ctx.enemyMods.labels ?? []
            if (labels.includes('养精蓄锐')) {
                g.hand.push(...drawCards(state, 1))
                addLog(state, `【养精蓄锐·敌】【${nameOf(g)}】回复体力，摸 1 张牌`)
            }
            if (labels.includes('以血还血')) {
                const foes = state.generals.filter(x => x.faction === Faction.WARM && x.alive)
                const victim = foes[randomInt(Math.max(1, foes.length))]
                if (victim) {
                    addLog(state, `【以血还血·敌】【${nameOf(g)}】回复体力，【${nameOf(victim)}】受到 1 点伤害`)
                    dealDamage(state, null, victim, 1)
                }
            }
        }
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

/** 雷云：判定阶段开始前公开牌堆顶（每个回合一次） */
export function settleJudgeReveal(state: GameState, ctx: RogueContext): void {
    if (!ctx.judgeReveal || state.turnPhase !== TurnPhase.JUDGE) return
    const serial = state.turnSerial ?? 0
    if (ctx.judgeRevealSeen.has(serial)) return
    ctx.judgeRevealSeen.add(serial)
    const top = state.deck[0]
    if (!top) return
    addLog(state, `【雷云】牌堆顶公开：${cardFullName(top)}`)
}

/** 雷鸣：所有角色于判定阶段各进行一次闪电判定（♠2–9 受 3 点雷电伤害） */
export function settleThunderJudge(state: GameState, ctx: RogueContext): void {
    if (!ctx.thunderJudge || state.turnPhase !== TurnPhase.JUDGE) return
    const active = state.generals[state.activeGeneralIndex]
    if (!active || !active.alive) return
    const serial = state.turnSerial ?? 0
    if (ctx.thunderSeen.has(serial)) return
    ctx.thunderSeen.add(serial)
    // 走完整技能判定链：鬼才 / 鬼道 / 缓释可改判，红颜按转换后花色结算，天妒可收判定牌
    performSkillJudge(state, active, 'thunder', '闪电', {})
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
        ctx.allySlashUsed.set(idx, state.attackUsedThisTurn > 0)
    }
    applyTurnStartRules(state, ctx)
    settleJudgeReveal(state, ctx)
    settleThunderJudge(state, ctx)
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
            const healed = boss.hp >= boss.maxHp ? `回复至 ${boss.hp}（上限）` : `回复至 ${boss.hp}`
            const tieHint = ctx.victory.kind === 'tieUp'
                ? `；牵制进度清零，需重新连续 ${ctx.victory.streak ?? 2} 个【${nameOf(boss)}】行动轮不造成伤害`
                : ''
            addLog(state, `【阶段转换】【${nameOf(boss)}】暴怒：体力首次降到 ${ctx.phaseShift.hpAt} 或以下触发，${healed}，此后造成的伤害 +${ctx.phaseShift.damageBonus}${tieHint}`)
        }
    }

    const loseAt = ctx.victory.loseOnBroken
    if (ctx.victory.kind === 'decapitate' && ctx.decapTargetIndex !== undefined) {
        const target = state.generals[ctx.decapTargetIndex]
        if (target && !target.alive) {
            finish(state, ctx, 'win', ctx.victory.decapitate === 'leader'
                ? `斩首：${nameOf(target)} 阵亡`
                : `斩将：${nameOf(target)} 阵亡`)
            return
        }
    }
    // 生擒：目标必须存活且体力被压到阈值以内，同时失去行动能力；打死目标判负
    if (ctx.victory.kind === 'capture' && ctx.captureTargetIndex !== undefined) {
        const target = state.generals[ctx.captureTargetIndex]
        if (!target) {
            finish(state, ctx, 'lose', '生擒目标不在场上')
            return
        }
        if (!target.alive) {
            finish(state, ctx, 'lose', `生擒目标【${nameOf(target)}】阵亡`)
            return
        }
        if (target.hp >= 1 && target.hp <= (ctx.victory.capture?.hpAt ?? 1)
            && isTiedDown(state, ctx.captureTargetIndex)) {
            finish(state, ctx, 'win', `生擒：${nameOf(target)} 剩 ${target.hp} 点体力，已失去行动能力`)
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
    const enemyLabels = ctx.enemyMods.labels ?? []
    if (enemyLabels.includes('以战养战')) {
        const wounded = state.generals
            .filter(g => g.faction === Faction.COOL && g.alive && g.hp < g.maxHp)
            .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]
        if (wounded) {
            const heal = Math.min(killed, wounded.maxHp - wounded.hp)
            wounded.hp += heal
            addLog(state, `【以战养战·敌】【${nameOf(wounded)}】回复 ${heal} 点体力`)
        }
    }
    if (enemyLabels.includes('哀兵必胜')) {
        for (const ally of state.generals) {
            if (ally.faction !== Faction.COOL || !ally.alive) continue
            ally.hand.push(...drawCards(state, 2))
        }
        addLog(state, `【哀兵必胜·敌】敌方有人倒下，其余角色各摸 2 张牌`)
    }
    if (enemyLabels.includes('李代桃僵')) {
        const weakest = state.generals
            .filter(g => g.faction === Faction.COOL && g.alive && g.hp < g.maxHp)
            .sort((a, b) => a.hp - b.hp)[0]
        if (weakest) {
            weakest.hp += 1
            addLog(state, `【李代桃僵·敌】【${nameOf(weakest)}】回复 1 点体力`)
        }
    }
    if (enemyLabels.includes('空营')) {
        for (const g of state.generals) {
            if (g.faction !== Faction.WARM || !g.alive) continue
            dealDamage(state, null, g, 1)
        }
        addLog(state, `【空营·敌】敌方有人倒下，我方全体受到 1 点伤害`)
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
    applyLordSkillModeRule(enemy, GameMode.CLASSIC)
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
        if (ctx.onAllyDownDraw > 0) {
            for (const ally of state.generals) {
                if (ally.faction !== Faction.WARM || !ally.alive) continue
                ally.hand.push(...drawCards(state, ctx.onAllyDownDraw))
            }
            addLog(state, `【哀兵必胜】我方有人倒下，其余角色各摸 ${ctx.onAllyDownDraw} 张牌`)
        }
        const name = getGeneralById(g.generalId)?.name ?? g.generalId
        // 敌方战法「反客为主」：我方减员时敌方全体摸牌
        if ((ctx.enemyMods.allyDownDraw ?? 0) > 0) {
            for (const foe of state.generals) {
                if (foe.faction !== Faction.COOL || !foe.alive) continue
                foe.hand.push(...drawCards(state, ctx.enemyMods.allyDownDraw as number))
            }
            addLog(state, `【敌方战法·反客为主】【${name}】倒下，敌方全体各摸 ${ctx.enemyMods.allyDownDraw} 张牌`)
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
    // 斩首 / 生擒：先锁定敌方主将（boss 战取 boss 的 id，缺省取第一名敌人）
    const leaderIndex = opts.leaderId
        ? state.generals.findIndex(g => g.faction === Faction.COOL && g.generalId === opts.leaderId)
        : state.generals.findIndex(g => g.faction === Faction.COOL)
    // 斩将：锁定敌方体力上限最高的那名武将
    if (ctx.victory.kind === 'decapitate') {
        if (ctx.victory.decapitate === 'leader') {
            if (leaderIndex >= 0) {
                ctx.decapTargetIndex = leaderIndex
                addLog(state, `【斩首】目标：${nameOf(state.generals[leaderIndex])}`)
            }
        } else {
            let best = -1
            let bestMax = -1
            state.generals.forEach((g, i) => {
                if (g.faction !== Faction.COOL) return
                if (g.maxHp > bestMax) { bestMax = g.maxHp; best = i }
            })
            ctx.decapTargetIndex = best >= 0 ? best : undefined
            if (best >= 0) addLog(state, `【斩将】目标：${nameOf(state.generals[best])}`)
        }
    }
    if (ctx.victory.kind === 'capture' && leaderIndex >= 0) {
        ctx.captureTargetIndex = leaderIndex
        addLog(state, `【生擒】目标：${nameOf(state.generals[leaderIndex])}`)
    }
    // 关卡目标提示：让 AI 按胜利条件选目标，而不是永远集火“当前最弱”
    const allyLeaderIndex = state.generals.findIndex(g => g.faction === Faction.WARM)
    const disposeObjectiveHint = registerAiObjectiveProvider((s, faction): AiObjectiveHint | null => {
        const v = ctx.victory
        if (v.kind === 'capture' && faction === Faction.WARM && ctx.captureTargetIndex !== undefined) {
            return {
                faction, aim: 'focus', targetIndex: ctx.captureTargetIndex, priority: 130,
                reason: '生擒目标：先控住，不要打死',
                sequence: ['dismantle', 'steal', 'overindulgence', 'supply_shortage', 'iron_chain', 'slash'],
                avoidKillIndex: ctx.captureTargetIndex,
            }
        }
        if (v.kind === 'decapitate' && ctx.decapTargetIndex !== undefined) {
            if (faction === Faction.WARM) {
                return {
                    faction, aim: 'focus', targetIndex: ctx.decapTargetIndex, priority: 115,
                    reason: '斩首目标：所有伤害往这里压',
                    sequence: ['wine', 'slash', 'duel', 'fire_attack', 'barbarians', 'arrows'],
                }
            }
            return {
                faction, aim: 'protect', targetIndex: ctx.decapTargetIndex, priority: 110,
                reason: '保住主将，别被斩首',
                sequence: ['peach_garden', 'harvest', 'equip_armor', 'equip_plus_horse'],
            }
        }
        if (v.kind === 'guard' && npcIndex !== undefined) {
            return faction === Faction.COOL
                ? {
                    faction, aim: 'focus', targetIndex: npcIndex, priority: 115,
                    reason: '击破护卫目标即可获胜',
                    sequence: ['wine', 'slash', 'duel', 'fire_attack', 'barbarians', 'arrows'],
                }
                : {
                    faction, aim: 'protect', targetIndex: npcIndex, priority: 110,
                    reason: '护卫目标不能倒',
                    sequence: ['peach_garden', 'harvest', 'equip_armor', 'equip_plus_horse'],
                }
        }
        if (v.kind === 'survive' && faction === Faction.WARM) {
            const target = allyLeaderIndex >= 0 ? allyLeaderIndex : s.generals.findIndex(g => g.faction === Faction.WARM)
            if (target >= 0) {
                return {
                    faction, aim: 'protect', targetIndex: target, priority: 105,
                    reason: '生存关：先保住主帅拖满轮次',
                    sequence: ['peach_garden', 'harvest', 'equip_armor', 'equip_plus_horse', 'steal_ally'],
                }
            }
        }
        if (v.kind === 'tieUp' && faction === Faction.WARM) {
            const boss = s.generals.findIndex(g => g.faction === Faction.COOL && g.alive)
            if (boss >= 0) {
                return {
                    faction, aim: 'focus', targetIndex: boss, priority: 110,
                    reason: '牵制关：用乐 / 兵粮 / 拆顺拖住敌方出手',
                    sequence: ['overindulgence', 'supply_shortage', 'dismantle', 'steal', 'iron_chain'],
                }
            }
        }
        return null
    })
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
            // 敌方战法的对称增伤：残血 / 少牌 / 一号目标
            if ((ctx.enemyMods.lastStandDamage ?? 0) > 0 && attacker.hp <= 1) {
                dmg += ctx.enemyMods.lastStandDamage as number
                addLog(s, `【破釜沉舟·敌】敌方残血死战，伤害 +${ctx.enemyMods.lastStandDamage}`)
            }
            if ((ctx.enemyMods.lowHpDamage ?? 0) > 0 && attacker.hp <= 2) {
                dmg += ctx.enemyMods.lowHpDamage as number
                addLog(s, `【困兽犹斗·敌】敌方残血，伤害 +${ctx.enemyMods.lowHpDamage}`)
            }
            if ((ctx.enemyMods.lowHandDamage ?? 0) > 0 && attacker.hand.length < attacker.hp) {
                dmg += ctx.enemyMods.lowHandDamage as number
                addLog(s, `【轻兵疾进·敌】敌方手牌少于体力，伤害 +${ctx.enemyMods.lowHandDamage}`)
            }
            if ((ctx.enemyMods.highMaxHpDamage ?? 0) > 0 && target.faction === Faction.WARM) {
                const top = Math.max(...s.generals
                    .filter(g => g.faction === Faction.WARM)
                    .map(g => g.maxHp))
                if (target.maxHp >= top) {
                    dmg += ctx.enemyMods.highMaxHpDamage as number
                    addLog(s, `【擒贼擒王·敌】敌方集火体力上限最高者，伤害 +${ctx.enemyMods.highMaxHpDamage}`)
                }
            }
            // 敌方战法的对称减伤：空手 / 有防具
            if ((ctx.enemyMods.emptyHandGuard ?? 0) > 0 && target.faction === Faction.WARM && target.hand.length === 0) {
                dmg = Math.max(0, dmg - (ctx.enemyMods.emptyHandGuard as number))
                addLog(s, `【空城之计·敌】目标没有手牌，伤害 -${ctx.enemyMods.emptyHandGuard}`)
            }
            if ((ctx.enemyMods.armorGuard ?? 0) > 0 && target.faction === Faction.WARM
                && info?.fromSlash && target.equip.armor) {
                dmg = Math.max(0, dmg - (ctx.enemyMods.armorGuard as number))
                addLog(s, `【坚壁清野·敌】目标有防具，伤害 -${ctx.enemyMods.armorGuard}`)
            }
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
            if (target.faction === Faction.WARM && dmg > 0) ctx.allyHurtRound = ctx.ownRound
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
            if (ctx.allySlashBonus > 0 && info?.fromSlash) {
                dmg += ctx.allySlashBonus
                addLog(s, `【云梯强攻】${nameOf(attacker)} 的【杀】伤害 +${ctx.allySlashBonus}`)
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
        // 敌方 71 条共用战法的伤害侧钩子（没有专门 EnemyMods 字段的条目走这里）
        const enemyLabels = ctx.enemyMods.labels ?? []
        const enemyHas = (label: string) => enemyLabels.includes(label)
        if (!attacker) return dmg
        {
            if (enemyHas('陷阵') && target.hp > attacker.hp) {
                dmg += 1
                addLog(s, `【陷阵·敌】【${nameOf(attacker)}】攻击体力更高的【${nameOf(target)}】，伤害 +1`)
            }
            if (enemyHas('夜袭') && info?.fromSlash && ctx.ownRound <= 1) {
                dmg += 1
                addLog(s, `【夜袭·敌】首轮突袭，伤害 +1`)
            }
            if (enemyHas('背水一战') && info?.fromSlash) {
                dmg += 1
                addLog(s, `【背水一战·敌】【${nameOf(attacker)}】的【杀】伤害 +1`)
            }
            if (enemyHas('水淹七军') && target.equip.armor) {
                dmg += 1
                const armor = target.equip.armor
                target.equip.armor = undefined
                s.discard.push(armor)
                addLog(s, `【水淹七军·敌】冲毁【${nameOf(target)}】的${cardFullName(armor)}，伤害 +1`)
            }
            if (enemyHas('瓮中捉鳖') && target.hand.length === 0) {
                dmg += 1
                addLog(s, `【瓮中捉鳖·敌】【${nameOf(target)}】没有手牌，伤害 +1`)
            }
            if (enemyHas('烽火') && info?.fromSlash && target.hand.length > 0) {
                const [discarded] = target.hand.splice(randomInt(target.hand.length), 1)
                s.discard.push(discarded)
                addLog(s, `【烽火·敌】【${nameOf(target)}】因【杀】伤害随机弃 1 张手牌`)
            }
            if (enemyHas('因势利导') && !info?.cardId) {
                dmg += 1
                addLog(s, `【因势利导·敌】技能造成伤害，伤害 +1`)
            }
            if (enemyHas('以夷制夷') && info?.cardName === TrickCardName.BARBARIANS) {
                dmg += 1
                addLog(s, `【以夷制夷·敌】【南蛮入侵】伤害 +1`)
            }
            if (enemyHas('勇冠三军') && info?.fromDuel) {
                dmg += 1
                addLog(s, `【勇冠三军·敌】【决斗】伤害 +1`)
            }
            if (enemyHas('火烧连营') && info?.fromSlash && info.nature === 'fire') {
                const another = s.generals.find(x => x.faction === Faction.WARM && x.alive && x !== target)
                if (another) {
                    addLog(s, `【火烧连营·敌】火焰蔓延到【${nameOf(another)}】`)
                    dealDamage(s, attacker, another, 1, undefined, { nature: 'fire' })
                }
            }
        }
        if (target.faction === Faction.COOL) {
            if (enemyHas('围魏救赵') && attacker && attacker.hand.length >= 3) {
                dmg = Math.max(0, dmg - 1)
                addLog(s, `【围魏救赵·敌】【${nameOf(target)}】受攻击者手牌过多，伤害 -1`)
            }
        }
        return dmg
    })

    // 新增战法：卧薪尝胆 / 及时雨（摸牌在 settleRestraint）/ 策定天下 / 偏转甲 / 技艺
    const disposeNewTacticsHook = registerDamageHook((s, attacker, target, amount, info) => {
        let dmg = amount
        const activeIdx = s.activeGeneralIndex
        const targetIdx = s.generals.indexOf(target)
        const outsideOwnTurn = targetIdx !== activeIdx
        const enemyLabels = ctx.enemyMods.labels ?? []

        // 卧薪尝胆：先消耗此前蓄下的伤害加成，再把本次受伤记到下一次
        if (attacker?.faction === Faction.WARM && ctx.revengeCharges > 0) {
            dmg += ctx.revengeCharges
            addLog(s, `【卧薪尝胆】蓄势待发，本次伤害 +${ctx.revengeCharges}`)
            ctx.revengeCharges = 0
        }
        if (attacker?.faction === Faction.COOL && ctx.enemyRevengeCharges > 0) {
            dmg += ctx.enemyRevengeCharges
            addLog(s, `【卧薪尝胆·敌】蓄势待发，本次伤害 +${ctx.enemyRevengeCharges}`)
            ctx.enemyRevengeCharges = 0
        }
        if (attacker?.faction === Faction.WARM && ctx.craftDamage > 0 && !info?.cardId) {
            dmg += ctx.craftDamage
            addLog(s, `【技艺】【${nameOf(attacker)}】的技能造成伤害，伤害 +${ctx.craftDamage}`)
        }
        if (attacker?.faction === Faction.COOL && enemyLabels.includes('技艺') && !info?.cardId) {
            dmg += 1
            addLog(s, `【技艺·敌】【${nameOf(attacker)}】的技能造成伤害，伤害 +1`)
        }

        // 策定天下：己方角色出牌阶段使用锦囊造成伤害后摸牌，每名角色每次出牌阶段一次
        if (attacker?.faction === Faction.WARM && ctx.strategyDraw > 0 && s.turnPhase === TurnPhase.ACTION
            && info?.cardName && !info?.fromSlash && dmg > 0) {
            const key = `warm:${s.turnSerial ?? 0}:${s.generals.indexOf(attacker)}`
            if (!ctx.strategySeen.has(key)) {
                ctx.strategySeen.add(key)
                attacker.hand.push(...drawCards(s, ctx.strategyDraw))
                addLog(s, `【策定天下】【${nameOf(attacker)}】锦囊造成伤害，摸 ${ctx.strategyDraw} 张牌`)
            }
        }
        if (attacker?.faction === Faction.COOL && enemyLabels.includes('策定天下')
            && s.turnPhase === TurnPhase.ACTION && info?.cardName && !info?.fromSlash && dmg > 0) {
            const key = `cool:${s.turnSerial ?? 0}:${s.generals.indexOf(attacker)}`
            if (!ctx.strategySeen.has(key)) {
                ctx.strategySeen.add(key)
                attacker.hand.push(...drawCards(s, ctx.enemyStrategyDraw > 0 ? ctx.enemyStrategyDraw : 2))
                addLog(s, `【策定天下·敌】【${nameOf(attacker)}】锦囊造成伤害，摸 2 张牌`)
            }
        }

        // 偏转甲：己方角色每次受伤后，对随机一名敌人造成 1 点伤害
        if (ctx.deflectArmor > 0 && target.faction === Faction.WARM && dmg > 0 && !ctx.deflectBusy) {
            const foes = s.generals.filter(g => g.faction === Faction.COOL && g.alive)
            const victim = foes[randomInt(Math.max(1, foes.length))]
            if (victim) {
                ctx.deflectBusy = true
                addLog(s, `【偏转甲】【${nameOf(target)}】受伤，${nameOf(victim)} 受到 ${ctx.deflectArmor} 点伤害`)
                dealDamage(s, null, victim, ctx.deflectArmor)
                ctx.deflectBusy = false
            }
        }
        if (enemyLabels.includes('偏转甲') && target.faction === Faction.COOL && dmg > 0 && !ctx.deflectBusy) {
            const foes = s.generals.filter(g => g.faction === Faction.WARM && g.alive)
            const victim = foes[randomInt(Math.max(1, foes.length))]
            if (victim) {
                ctx.deflectBusy = true
                addLog(s, `【偏转甲·敌】【${nameOf(target)}】受伤，${nameOf(victim)} 受到 1 点伤害`)
                dealDamage(s, null, victim, 1)
                ctx.deflectBusy = false
            }
        }

        // 卧薪尝胆：回合外每受到 1 次伤害，己方下一次伤害 +1（可累计）
        if (ctx.revengeDamage > 0 && target.faction === Faction.WARM && outsideOwnTurn && dmg > 0) {
            ctx.revengeCharges += ctx.revengeDamage
            addLog(s, `【卧薪尝胆】【${nameOf(target)}】回合外受伤，下次己方伤害 +${ctx.revengeDamage}`)
        }
        if (enemyLabels.includes('卧薪尝胆') && target.faction === Faction.COOL && outsideOwnTurn && dmg > 0) {
            ctx.enemyRevengeCharges += 1
            addLog(s, `【卧薪尝胆·敌】【${nameOf(target)}】回合外受伤，下次敌方伤害 +1`)
        }
        return dmg
    })

    // 敌方战法在「我方进攻 / 我方受伤」侧的钩子：骄兵、围魏、严刑、趁火
    const disposeEnemyDefenseHook = registerDamageHook((s, attacker, target, amount, info) => {
        let dmg = amount
        const labels = ctx.enemyMods.labels ?? []
        const has = (label: string) => labels.includes(label)
        if (attacker?.faction === Faction.COOL && has('淬血') && info?.fromSlash
            && ctx.cuixueRound !== ctx.ownRound) {
            ctx.cuixueRound = ctx.ownRound
            attacker.hand.push(...drawCards(s, 1))
            addLog(s, `【淬血·敌】【${nameOf(attacker)}】首次【杀】造成伤害，摸 1 张牌`)
        }
        if (attacker?.faction === Faction.WARM && has('骄兵之计') && info?.fromSlash) {
            const idx = s.generals.indexOf(attacker)
            const key = `jiao:${idx}`
            if (!ctx.overconfidenceSeen.has(key)) {
                ctx.overconfidenceSeen.add(key)
                attacker.handLimitPenalty = (attacker.handLimitPenalty ?? 0) + 1
                addLog(s, `【骄兵之计·敌】【${nameOf(attacker)}】首次造成伤害，本回合手牌上限 -1`)
            }
        }
        if (target.faction === Faction.COOL) {
            if (has('围魏救赵') && attacker && attacker.hand.length >= 3) {
                dmg = Math.max(0, dmg - 1)
                addLog(s, `【围魏救赵·敌】【${nameOf(target)}】受攻击者手牌过多，伤害 -1`)
            }
            if (has('玉石俱焚') && dmg > 0 && ctx.reboundRound !== ctx.ownRound) {
                ctx.reboundRound = ctx.ownRound
                for (const foe of s.generals) {
                    if (foe.faction !== Faction.WARM || !foe.alive) continue
                    dealDamage(s, null, foe, 1)
                }
                addLog(s, `【玉石俱焚·敌】【${nameOf(target)}】受创，本轮首次反击：我方全体各受 1 点伤害`)
            }
        }
        if (target.faction === Faction.WARM) {
            if (has('严刑峻法')) {
                const idx = s.generals.indexOf(target)
                const key = `yan:${idx}`
                if (!ctx.firstHitSeen.has(key)) {
                    ctx.firstHitSeen.add(key)
                    dmg += 1
                    addLog(s, `【严刑峻法·敌】【${nameOf(target)}】首次受伤，伤害 +1`)
                }
            }
            if (has('趁火打劫') && info?.nature === 'fire') {
                const weakest = s.generals
                    .filter(g => g.faction === Faction.COOL && g.alive)
                    .sort((a, b) => a.hand.length - b.hand.length)[0]
                if (weakest) {
                    weakest.hand.push(...drawCards(s, 1))
                    addLog(s, `【趁火打劫·敌】火焰伤害，【${nameOf(weakest)}】摸 1 张牌`)
                }
            }
        }
        return dmg
    })

    ctx.onKillHeal = opts.tactic?.onKillHeal ?? 0
    ctx.enemyDraw = (opts.enemyExtraDraw ?? 0) + (opts.tactic?.enemyDraw ?? 0)
    ctx.allyDraw = opts.tactic?.allyDraw ?? 0
    ctx.danliang = (opts.tactic?.enemySlashMinus ?? 0) > 0
    ctx.qianlong = (opts.tactic?.allySlashPlus ?? 0) > 0
    ctx.cuixueDraw = opts.tactic?.cuixueDraw ?? 0
    ctx.lastStandDamage = opts.tactic?.lastStandDamage ?? 0
    ctx.emptyHandGuard = opts.tactic?.emptyHandGuard ?? 0
    ctx.firstHitBonus = opts.tactic?.firstHitBonus ?? 0
    ctx.holdFireRounds = opts.tactic?.holdFireRounds ?? 0
    ctx.onEnemyDeathDraw = opts.tactic?.onEnemyDeathDraw ?? 0
    ctx.onAllyDownDraw = opts.tactic?.onAllyDownDraw ?? 0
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
    ctx.allyDrawMinus = opts.tactic?.allyDrawMinus ?? 0
    ctx.enemyFirstDrawMinus = opts.tactic?.enemyFirstDrawMinus ?? 0
    ctx.lastGaspHeal = opts.tactic?.lastGaspHeal ?? 0
    ctx.kingSlayer = opts.tactic?.kingSlayer ?? 0
    ctx.enemySlashDraw = opts.enemySlashDraw ?? 0
    ctx.allyChain = opts.allyChain ?? false
    ctx.allySlashNoRange = opts.allySlashNoRange ?? false
    ctx.allyAvoidSlash = opts.allyAvoidSlash ?? false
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
    ctx.allySlashBonus = opts.allySlashBonus ?? 0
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
    ctx.timelyRainDraw = opts.tactic?.timelyRainDraw ?? 0
    ctx.revengeDamage = opts.tactic?.revengeDamage ?? 0
    ctx.deflectArmor = opts.tactic?.deflectArmor ?? 0
    ctx.strategyDraw = opts.tactic?.strategyDraw ?? 0
    ctx.thunderJudge = opts.tactic?.thunderJudge ?? false
    ctx.thunderStart = opts.tactic?.thunderStart ?? 0
    ctx.judgeReveal = opts.judgeReveal ?? false
    ctx.craftDamage = opts.tactic?.craftDamage ?? 0
    if ((opts.enemyTactics ?? []).includes('雷鸣')) ctx.thunderJudge = true
    if ((opts.enemyTactics ?? []).includes('雷震')) ctx.thunderStart = Math.max(ctx.thunderStart, 1)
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
        const enemyLabels = ctx.enemyMods.labels ?? []
        if (g.faction === Faction.COOL) {
            let next = count
            if (enemyLabels.includes('增兵减灶')) next = Math.max(1, next - 1)
            if (enemyLabels.includes('甲光向日') && g.equip.armor) next += 1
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
            if (enemyLabels.includes('厚积薄发')) {
                const prev = ctx.drawLimitMarks.get(idx) ?? 0
                if (prev > 0) g.handLimitPenalty = (g.handLimitPenalty ?? 0) + prev
                const gain = Math.max(1, Math.floor(next / 2))
                g.handLimitPenalty = (g.handLimitPenalty ?? 0) - gain
                ctx.drawLimitMarks.set(idx, gain)
                addLog(s, `【厚积薄发·敌】【${nameOf(g)}】本回合摸 ${next} 张，手牌上限 +${gain}`)
            }
            return next
        }
        let next = count
        if (enemyLabels.includes('草木皆兵')) next += 1
        if (enemyLabels.includes('断粮')) next = Math.max(1, next - 1)
        if (ctx.allyDrawMinus > 0) next = Math.max(0, next - ctx.allyDrawMinus)
        if (enemyLabels.includes('釜底抽薪')) {
            const idx = s.generals.indexOf(g)
            if (!ctx.enemyFirstSeen.has(idx)) {
                ctx.enemyFirstSeen.add(idx)
                next = Math.max(1, next - 2)
                addLog(s, `【釜底抽薪·敌】【${nameOf(g)}】首个回合摸牌阶段 -2`)
            }
        }
        if (ctx.armorDraw > 0 && g.equip.armor) {
            addLog(s, `【甲光向日】【${nameOf(g)}】有防具，摸牌阶段多摸 ${ctx.armorDraw} 张`)
            next += ctx.armorDraw
        }
        // 厚积薄发：手牌上限 + 本回合摸牌阶段摸牌数的一半（每回合重新计算）
        if (ctx.drawHandLimit) {
            const gIdx = s.generals.indexOf(g)
            const prev = ctx.drawLimitMarks.get(gIdx) ?? 0
            if (prev > 0) g.handLimitPenalty = (g.handLimitPenalty ?? 0) + prev
            const gain = Math.max(1, Math.floor(next / 2))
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
        const enemyLabels = ctx.enemyMods.labels ?? []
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
        if (attacker.faction === Faction.COOL) {
            const attackerKey = `${attacker.playerId}:${attacker.generalId}`
            if (enemyLabels.includes('关门捉贼')
                && !ctx.lockGateUsed.includes(attackerKey)) {
                ctx.lockGateUsed.push(attackerKey)
                card.unavoidable = true
                addLog(s, `【关门捉贼·敌】${cardFullName(card)}不能被【闪】响应`)
            }
            if (enemyLabels.includes('暗度陈仓') && !ctx.secretUsed) {
                ctx.secretUsed = true
                card.noRange = true
                card.noAttackLimit = true
                addLog(s, `【暗度陈仓·敌】本场首张【杀】无距离限制且不计次数`)
            }
        }
        if (attacker.faction === Faction.WARM) {
            // 居高临下 / 飞将：我方【杀】无距离限制
            if (ctx.allySlashNoRange) card.noRange = true
            if (enemyLabels.includes('退避三舍') && ctx.ownRound < 1) {
                for (const t of targets) {
                    const info = getAttackRange(attacker, t, s.generals)
                    if (info.distance + 1 > info.range) {
                        addLog(s, `【退避三舍·敌】第一轮【${nameOf(t)}】距离过远，${cardFullName(card)}不能使用`)
                        return false
                    }
                }
            }
            // 兴势「多张旗帜」：手牌数不少于体力值时，每轮首张【杀】声势浩大、不可响应
            if (ctx.bulwark > 0 && attacker.hand.length >= attacker.hp
                && ctx.bulwarkRound !== ctx.ownRound) {
                ctx.bulwarkRound = ctx.ownRound
                card.unavoidable = true
                addLog(s, `【多张旗帜】${cardFullName(card)}声势浩大，不能被【闪】响应`)
            }
            // 强弩 / 飞将：每个己方轮次首张【杀】不能被【闪】响应
            if (ctx.allyAvoidSlash && ctx.avoidSlashRound !== ctx.ownRound) {
                ctx.avoidSlashRound = ctx.ownRound
                card.unavoidable = true
                addLog(s, `【强弩】${cardFullName(card)}不能被【闪】响应`)
            }
        }
        if (attacker.faction !== Faction.WARM) return true
        // 关门捉贼：每名己方角色每场限一次，该角色使用的【杀】不能被响应
        const attackerKey = `${attacker.playerId}:${attacker.generalId}`
        if (ctx.lockGate && !ctx.lockGateUsed.includes(attackerKey)) {
            ctx.lockGateUsed.push(attackerKey)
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
        const enemyLabels = ctx.enemyMods.labels ?? []
        if (attacker.faction === Faction.WARM && enemyLabels.includes('疑兵之计')) {
            const key = `enemy:${s.turnSerial ?? 0}:${s.generals.indexOf(attacker)}`
            if (ctx.ambushSeen.has(key)) return true
            ctx.ambushSeen.add(key)
            const pool = attacker.hand.filter(c => c.id !== card.id)
            if (pool.length < 1) {
                addLog(s, `【疑兵之计·敌】【${nameOf(attacker)}】没有可弃的牌，${cardFullName(card)}无效`)
                return false
            }
            const given = pool.splice(randomInt(pool.length), 1)[0]
            const at = attacker.hand.indexOf(given)
            if (at >= 0) attacker.hand.splice(at, 1)
            s.discard.push(given)
            addLog(s, `【疑兵之计·敌】【${nameOf(attacker)}】为${cardFullName(card)}弃 1 张牌`)
            return true
        }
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
        if (attacker?.faction === Faction.COOL && (ctx.enemyMods.labels ?? []).includes('以杀止杀')) {
            if (ctx.counterRound !== ctx.ownRound) {
                ctx.counterRound = ctx.ownRound
                attacker.hand.push(...drawCards(s, 1))
                addLog(s, `【以杀止杀·敌】${card ? cardFullName(card) : '【杀】'}被闪避，【${nameOf(attacker)}】摸 1 张牌`)
            }
            return
        }
        if (ctx.counterDraw <= 0) return
        if (attacker?.faction !== Faction.WARM) return
        if (ctx.counterRound === ctx.ownRound) return
        ctx.counterRound = ctx.ownRound
        attacker.hand.push(...drawCards(s, ctx.counterDraw))
        addLog(s, `【以杀止杀】${card ? cardFullName(card) : '【杀】'}被【${nameOf(target)}】闪避，【${nameOf(attacker)}】摸 ${ctx.counterDraw} 张牌`)
    })

    // 抛砖引玉 / 四两拨千斤：我方角色闪避【杀】后的收益
    const disposeWarmDodgeHook = registerSlashDodgedHook((s, attacker, target) => {
        const enemyLabels = ctx.enemyMods.labels ?? []
        if (target.faction === Faction.COOL) {
            if (enemyLabels.includes('抛砖引玉')) {
                target.hand.push(...drawCards(s, 1))
                addLog(s, `【抛砖引玉·敌】【${nameOf(target)}】成功闪避，摸 1 张牌`)
            }
            if (enemyLabels.includes('四两拨千斤') && attacker?.faction === Faction.WARM
                && ctx.deflectRound !== ctx.ownRound && attacker.hand.length > 0) {
                ctx.deflectRound = ctx.ownRound
                const [discarded] = attacker.hand.splice(randomInt(attacker.hand.length), 1)
                s.discard.push(discarded)
                addLog(s, `【四两拨千斤·敌】【${nameOf(attacker)}】弃 1 张手牌`)
            }
            return
        }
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
        const enemyLabels = ctx.enemyMods.labels ?? []
        if (user.faction === Faction.COOL) {
            if (enemyLabels.includes('连环计')) {
                user.hand.push(...drawCards(s, 1))
                addLog(s, `【连环计·敌】【${nameOf(user)}】使用【铁索连环】，摸 1 张牌`)
            }
            if (enemyLabels.includes('铁索横江')) {
                const extra = s.generals.find(g => g.faction === Faction.WARM && g.alive && !g.chained && !targets.includes(g))
                if (extra) {
                    chainGeneral(s, extra, '铁索横江·敌')
                    addLog(s, `【铁索横江·敌】额外横置【${nameOf(extra)}】`)
                }
            }
            return
        }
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
        if (user.faction === Faction.COOL && (ctx.enemyMods.labels ?? []).includes('兵不厌诈')) {
            user.hand.push(...drawCards(s, 1))
            addLog(s, `【兵不厌诈·敌】【${nameOf(user)}】的【无懈可击】生效，摸 1 张牌`)
            return
        }
        if (ctx.negateDraw <= 0 || user.faction !== Faction.WARM) return
        user.hand.push(...drawCards(s, ctx.negateDraw))
        addLog(s, `【兵不厌诈】【${nameOf(user)}】的【无懈可击】生效，摸 ${ctx.negateDraw} 张牌`)
    })

    const disposeAll = (): void => {
        disposeHook()
        disposeNewTacticsHook()
        disposeEnemyDefenseHook()
        disposeDrawHook()
        disposeSlashHook()
        disposeDodgeHook()
        disposeWarmDodgeHook()
        disposeChainHook()
        disposeNegateHook()
        disposeSlashRulesHook()
        disposeObjectiveHint()
    }

    // 雷震：开场全场各受 1 点雷电伤害（钩子已装好，可触发卧薪 / 偏转甲等后续战法）
    if (ctx.thunderStart > 0) {
        addLog(state, `【雷震】战斗开始，全场所有角色各受到 ${ctx.thunderStart} 点雷电伤害`)
        for (const g of state.generals) {
            if (g.alive) dealDamage(state, null, g, ctx.thunderStart, undefined, { nature: 'thunder' })
        }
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
            allyHp: state.generals
                .filter(g => g.faction === Faction.WARM)
                .slice(0, opts.allyIds.length)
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
    const allyAlive = state.generals.some(g => g.faction === Faction.WARM && g.alive)
    const coolAlive = state.generals.some(g => g.faction === Faction.COOL && g.alive)
    const engineWinner = coolAlive ? (allyAlive ? undefined : Faction.COOL) : Faction.WARM
    if (!ctx.outcome) {
        if (!coolAlive) finish(state, ctx, 'win', '敌方全灭')
        else if (!allyAlive) finish(state, ctx, 'lose', '我方三人全部阵亡')
        else finish(state, ctx, 'timeout', `达到轮次上限（第 ${ctx.ownRound} 个己方轮次）`)
    }

    const allyHp = state.generals
        .filter(g => g.faction === Faction.WARM)
        .slice(0, opts.allyIds.length)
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
        allyHp,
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
            allyTactics: [...(opts.brief?.allyTactics ?? [])],
            allyTacticDetails: opts.brief?.allyTacticDetails,
            publicDeck: opts.brief?.publicDeck,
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
            const allyAlive = handoff.state.generals.some(g => g.faction === Faction.WARM && g.alive)
            if (!allyAlive) return true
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
