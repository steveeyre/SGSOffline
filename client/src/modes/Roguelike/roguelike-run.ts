/**
 * 爬塔单局：难度修正、地图推进、节点结算、经济、队伍养成。
 *
 * 本文件是"局外"的一层：它决定下一场战斗的敌人、我方入场状态（体力 / 技能 / 战法 / 消耗品）
 * 以及关卡胜负条件，战斗本身交给 roguelike-battle。
 */
import { Card, SkillType } from 'sgsoffline-shared'
import { cardDisplayName, valueName } from '../../engine/card-utils'
import { GENERALS, getGeneralById, getGeneralPool, getSkillDefById, type GeneralPoolVersion } from '../../engine/generals'
import { archetypeOf, type ArchetypeCategory } from '../../engine/general-archetypes'
import { randomInt, setRandomSeed, shuffleInPlace } from '../../engine/rng'
import {
    addCardToDeck,
    ADD_POOL,
    createRoguelikeDeck,
    DECK_MIN,
    removeFromDeck,
    upgradeDeckCard,
    upgradesFor,
} from './roguelike-cards'
import type { EnemyMods, PhaseShiftSpec, TacticEffects, VictoryKind, VictorySpec } from './roguelike-battle'
import { ENEMY_TACTICS, KILL_VICTORY } from './roguelike-battle'
import { ActMap, generateActMap, MapNode, nextNodes, nodeById, progressOf } from './roguelike-map'

export type Difficulty = 0 | 1 | 2 | 3 | 4 | 5 | 6

/** 开局难度说明：从 0 起逐级累积，界面与大厅难度弹窗共用 */
export const DIFFICULTY_DESC: Record<Difficulty, string> = {
    0: '每场战斗结束后，己方所有武将回复 1 点体力',
    1: '敌人初始手牌 +1',
    2: '追加：敌方摸牌阶段 +1',
    3: '追加：敌全体体力上限 +1',
    4: '追加：精英与首领多一个随机战法',
    5: '追加：狂暴阈值提前 1 轮',
    6: '追加：首领战封印我方一个技能',
}

export interface DifficultyModifiers {
    enemyExtraHand: number
    enemyExtraDraw: number
    enemyExtraMaxHp: number
    eliteBossExtraTactic: boolean
    /** 狂暴阈值提前的轮次数 */
    frenzyThresholdDelta: number
    sealOneSkill: boolean
}

/** 难度修正累积生效（§7.1） */
export function difficultyModifiers(difficulty: Difficulty): DifficultyModifiers {
    return {
        enemyExtraHand: difficulty >= 1 ? 1 : 0,
        enemyExtraDraw: difficulty >= 2 ? 1 : 0,
        enemyExtraMaxHp: difficulty >= 3 ? 1 : 0,
        eliteBossExtraTactic: difficulty >= 4,
        frenzyThresholdDelta: difficulty >= 5 ? 1 : 0,
        sealOneSkill: difficulty >= 6,
    }
}

/** 狂暴阈值：第 8 个己方轮次起叠层（难度 5 提前 1 轮） */
export function frenzyThreshold(difficulty: Difficulty): number {
    return 8 - difficultyModifiers(difficulty).frenzyThresholdDelta
}

/** 节点金币收入：多打战斗一层约 500，避战约 340–480（§11.1） */
export const GOLD_BY_NODE = {
    battle: 30,
    elite: 70,
    boss: 120,
    event: 30,
    camp: 0,
    shop: 0,
    chest: 0,
} as const

/** 商店价目（§11.2）：普通 50–120，稀有 160–260；战法单价已上调，事件求策同价 */
export const PRICES = {
    remove: 60,
    removeFirst: 48,
    add: 50,
    upgrade: 90,
    tactic: 120,
    rareTactic: 200,
    skill: 180,
    rareSkill: 260,
    recruit: 100,
    rareRecruit: 160,
    equip: 60,
    rareEquip: 100,
    hand: 50,
    rareHand: 90,
} as const

export interface Consumable {
    /** 对应加牌牌池的 key，用于构造实际牌 */
    key: string
    label: string
    /** 剩余可用战斗次数 */
    charges: number
}

export type ConsumableKind = 'equip' | 'hand'

/** 开局装备（战斗开始时已在装备区，次数耗尽后损毁） */
export const START_EQUIP_KEYS = ['fangtian', 'zhuque', 'kylin', 'qinglong'] as const
/** 开局额外手牌（战斗开始时已入手，打出后进弃牌区，次数耗尽后损毁） */
export const START_HAND_KEYS = [
    'bingsha', 'cisha', 'huosha', 'leisha', 'wuzhong', 'juedou', 'huogong', 'tao', 'jiu', 'shan',
] as const

function consumableLabel(key: string): string {
    return ADD_POOL.find(c => c.key === key)?.label ?? key
}

/** 把消耗品 key 变成一张实际牌；牌池里没有该 key 时返回 undefined */
export function makeConsumableCard(key: string): Card | undefined {
    return ADD_POOL.find(c => c.key === key)?.make()
}

/** 获得一件消耗品：装备默认 2 场，额外手牌默认 4 场 */
export function grantConsumable(run: RunState, kind: ConsumableKind, key?: string): Consumable {
    const pool: readonly string[] = kind === 'equip' ? START_EQUIP_KEYS : START_HAND_KEYS
    const picked = key && pool.includes(key) ? key : pool[randomInt(pool.length)]
    const item: Consumable = {
        key: picked,
        label: consumableLabel(picked),
        charges: kind === 'equip' ? 2 : 4,
    }
    ;(kind === 'equip' ? run.equipment : run.extraHand).push(item)
    const kindLabel = kind === 'equip' ? '开局装备' : '开局额外手牌'
    run.log.push(`获得${kindLabel}【${item.label}】（可用 ${item.charges} 场）`)
    return item
}

/** 每场战斗结束后扣一次消耗品次数，耗尽则移除 */
function consumeOneBattle(run: RunState): void {
    for (const [list, kindLabel] of [
        [run.equipment, '开局装备'],
        [run.extraHand, '开局额外手牌'],
    ] as const) {
        const used = list.find(c => c.charges > 0)
        if (!used) continue
        used.charges -= 1
        if (used.charges <= 0) {
            const at = list.indexOf(used)
            if (at >= 0) list.splice(at, 1)
            run.log.push(`${kindLabel}【${used.label}】次数耗尽，已损毁`)
        } else {
            run.log.push(`${kindLabel}【${used.label}】剩余 ${used.charges} 场`)
        }
    }
}

/** 战法六类：开局流派倾向与构筑短板都按这一维加权 */
export type TacticCategory = '输出' | '防御' | '续航' | '控制' | '牌堆' | '经济'

export const TACTIC_CATEGORIES: TacticCategory[] = ['输出', '防御', '续航', '控制', '牌堆', '经济']

/** 开局流派：由主将的既有流派与初始战法隐式推导；均衡不加成 */
export type TacticBias = TacticCategory | '均衡'

/** 主将既有流派 → 战法流派。不新增第二套武将标签，直接复用 general-archetypes。 */
const ARCHETYPE_TACTIC: Record<ArchetypeCategory, TacticBias> = {
    菜刀: '输出',
    直伤: '输出',
    控制: '控制',
    防御: '防御',
    回复: '续航',
    牌差: '牌堆',
    辅助: '牌堆',
    特殊: '均衡',
}

/** 主将的隐性流派倾向；没有流派数据的武将按均衡处理 */
export function tacticAffinityOf(generalId: string): TacticBias {
    const archetype = archetypeOf(generalId)
    return archetype ? ARCHETYPE_TACTIC[archetype.category] : '均衡'
}

/** 战法（§5.3）。稀有度决定商店定价：普通 120，稀有 200 */
export interface Tactic {
    key: string
    label: string
    desc: string
    category: TacticCategory
    rarity?: 'common' | 'rare'
}

export const TACTICS: Tactic[] = [
    { key: 'danliang', label: '胆量剥夺', desc: '敌方每名角色每回合出【杀】次数 -1（最低 1 次）', category: '控制' },
    { key: 'geshan', label: '隔山打牛', desc: '敌方防具对我方的【杀】失效', category: '输出' },
    { key: 'yizhan', label: '以战养战', desc: '击杀一名敌方角色后回复 1 点体力', category: '续航' },
    { key: 'shiqiduo', label: '士气剥夺', desc: '全体敌人最大体力 -1（至少保留 1 点）', category: '控制' },
    { key: 'houqin', label: '招募后勤', desc: '起始手牌 -2，每回合摸牌阶段额外摸 1 张', category: '牌堆' },
    { key: 'qianlong', label: '潜龙在渊', desc: '每有一个空装备区，出【杀】次数 +1（最多 +5）', category: '输出' },
    { key: 'cuixue', label: '淬血', desc: '每轮首次【杀】造成伤害后摸 1 张牌', category: '续航' },
    { key: 'tunliang', label: '屯粮积草', desc: '每场战斗开始时，我方全体各摸 1 张牌', category: '牌堆' },
    { key: 'pofu', label: '破釜沉舟', desc: '我方体力为 1 的角色造成的伤害 +1', category: '输出', rarity: 'rare' },
    { key: 'kongcheng', label: '空城之计', desc: '我方没有手牌的角色受到的伤害 -1', category: '防御', rarity: 'rare' },
    { key: 'yanxing', label: '严刑峻法', desc: '每名敌方角色首次受伤时，该伤害 +1', category: '输出', rarity: 'rare' },
    { key: 'anbing', label: '按兵不动', desc: '第一轮内敌方不能使用【杀】', category: '控制', rarity: 'rare' },
    { key: 'fanke', label: '反客为主', desc: '敌方角色阵亡时，我方全体各摸 1 张牌', category: '牌堆', rarity: 'rare' },
    { key: 'aibing', label: '哀兵必胜', desc: '我方角色阵亡时，其余我方角色各摸 2 张牌', category: '牌堆', rarity: 'rare' },
    { key: 'jianbi', label: '坚壁清野', desc: '我方有防具的角色受到的【杀】伤害 -1', category: '防御', rarity: 'rare' },
    { key: 'weiwu', label: '围魏救赵', desc: '伤害来源手牌不少于 3 张时，我方受到的伤害 -1', category: '防御', rarity: 'rare' },
    { key: 'yiyi', label: '以逸待劳', desc: '我方角色回合内未出【杀】，回合结束摸 1 张牌', category: '牌堆' },
    { key: 'jiaobing', label: '骄兵之计', desc: '敌方角色回合内首次造成伤害后，本回合手牌上限 -1', category: '控制', rarity: 'rare' },
    { key: 'binggui', label: '兵贵神速', desc: '第一轮我方【杀】无距离限制', category: '输出' },
    { key: 'huogong', label: '火烧连营', desc: '我方【火杀】造成伤害时，对另一名敌方造成 1 点火焰伤害', category: '输出', rarity: 'rare' },
    { key: 'beishui', label: '背水一战', desc: '整局我方全体体力上限 -1，但【杀】伤害 +1', category: '输出', rarity: 'rare' },
    { key: 'caomu', label: '草木皆兵', desc: '敌方摸牌阶段 +1，但初始手牌 -1', category: '牌堆', rarity: 'rare' },
    { key: 'kaoshang', label: '犒赏三军', desc: '每轮结束时，手牌最少的我方角色摸 1 张牌', category: '牌堆' },
    { key: 'dongfeng', label: '借东风', desc: '战斗开始时，我方全体各获得 1 张【闪】', category: '防御' },
    { key: 'jiaguang', label: '甲光向日', desc: '我方装备区有防具的角色摸牌阶段多摸 1 张', category: '牌堆' },
    { key: 'fuxu', label: '抚恤', desc: '有休整机制的战役里，休整回合数 -1', category: '经济' },
    { key: 'jianzheng', label: '简政', desc: '商店所有商品价格 -20%', category: '经济' },
    { key: 'tuntian', label: '屯田', desc: '每场战斗胜利额外获得 15 金币', category: '经济' },
    { key: 'beicheng', label: '背城借一', desc: '我方全体手牌上限 -1，但每轮首次【杀】伤害 +1', category: '输出', rarity: 'rare' },
    { key: 'kongying', label: '空营', desc: '我方角色阵亡时，对敌方全体各造成 1 点伤害', category: '输出', rarity: 'rare' },
    { key: 'xianzhen', label: '陷阵', desc: '我方对体力值高于自己的敌方使用【杀】伤害 +1', category: '输出', rarity: 'rare' },
    { key: 'duanliang', label: '断粮', desc: '敌方摸牌阶段摸牌数 -1（最低 1 张）', category: '控制', rarity: 'rare' },
    { key: 'yibing', label: '疑兵之计', desc: '敌方每回合首张【杀】需弃 1 张牌，否则该【杀】无效', category: '控制', rarity: 'rare' },
    { key: 'chenhuo', label: '趁火打劫', desc: '敌方受到火焰伤害时，我方手牌最少者摸 1 张牌', category: '牌堆', rarity: 'rare' },
    { key: 'xiansheng', label: '先声夺人', desc: '战斗开始时，敌方每名角色随机弃 1 张手牌', category: '控制', rarity: 'rare' },
    { key: 'jieying', label: '结营', desc: '我方角色受伤后，其下个回合开始回复 1 点体力', category: '续航' },
    { key: 'yexi', label: '夜袭', desc: '第 1 个己方轮次内，我方【杀】伤害 +1', category: '输出' },
    { key: 'junxie', label: '军械整备', desc: '装备区有武器的我方角色回合开始摸 1 张牌', category: '牌堆' },
    { key: 'haoling', label: '号令三军', desc: '手牌少于体力值的我方角色回合开始摸 1 张牌', category: '牌堆' },
    { key: 'fenghuo', label: '烽火', desc: '我方【杀】造成伤害后，目标随机弃 1 张手牌', category: '控制', rarity: 'rare' },
    { key: 'kaojun', label: '犒军', desc: '每场战斗胜利后，我方全体回复 1 点体力', category: '续航' },
    { key: 'shuiyan', label: '水淹七军', desc: '造成伤害时，若目标有防具则该伤害 +1 并弃置其防具', category: '输出', rarity: 'rare' },
    { key: 'yisha', label: '以杀止杀', desc: '我方【杀】被【闪】抵消后摸 1 张牌（每个己方轮次限一次）', category: '牌堆', rarity: 'rare' },
    { key: 'wengzhong', label: '瓮中捉鳖', desc: '对没有手牌的敌方造成的伤害 +1', category: '输出', rarity: 'rare' },
    { key: 'tiesuo', label: '铁索横江', desc: '我方【铁索连环】结算后，额外横置一名敌方角色', category: '控制', rarity: 'rare' },
    { key: 'bingbuyanzha', label: '兵不厌诈', desc: '我方【无懈可击】成功抵消或反制后摸 1 张牌', category: '牌堆' },
    { key: 'wangmei', label: '望梅止渴', desc: '我方角色回合开始时，若体力未满则摸 1 张牌', category: '牌堆' },
    { key: 'tuibi', label: '退避三舍', desc: '第一轮内，敌方角色对我方角色使用【杀】的距离 +1', category: '防御' },
    { key: 'paozhuan', label: '抛砖引玉', desc: '我方角色成功闪避【杀】后摸 1 张牌', category: '牌堆' },
    { key: 'lianhuan', label: '连环计', desc: '我方使用【铁索连环】结算后摸 1 张牌', category: '牌堆' },
    { key: 'zengbing', label: '增兵减灶', desc: '我方手牌上限 +1，但摸牌阶段 -1', category: '牌堆' },
    { key: 'fudi', label: '釜底抽薪', desc: '每个敌方角色的首个回合，其摸牌阶段 -2', category: '控制' },
    { key: 'lidai', label: '李代桃僵', desc: '我方角色阵亡时，体力最低的另一名我方角色回复 1 点体力', category: '续航' },
    { key: 'siliang', label: '四两拨千斤', desc: '我方角色闪避【杀】后，该【杀】的使用者弃 1 张手牌（每己方轮次一次）', category: '控制', rarity: 'rare' },
    { key: 'qinzei', label: '擒贼擒王', desc: '对敌方体力上限最高的角色造成的伤害 +1', category: '输出', rarity: 'rare' },
    { key: 'diaohu', label: '调虎离山', desc: '第一轮内，座次最靠前的一名敌方角色使用牌只能以自己为目标', category: '控制', rarity: 'rare' },
    { key: 'simian', label: '四面楚歌', desc: '敌方角色回合开始时若没有手牌，受到 1 点伤害', category: '控制', rarity: 'rare' },
    { key: 'guanmen', label: '关门捉贼', desc: '每个己方角色限一次，己方角色使用【杀】不能被【闪】响应', category: '输出', rarity: 'rare' },
    { key: 'andu', label: '暗度陈仓', desc: '每场战斗首次【杀】无距离限制且不计入次数', category: '输出', rarity: 'rare' },
    { key: 'woxin', label: '卧薪尝胆', desc: '己方角色于回合外每受到 1 次伤害，己方角色下一次造成的伤害 +1（可累计）', category: '防御', rarity: 'rare' },
    { key: 'renrubofu', label: '忍辱负重', desc: '我方全体体力上限 -1；此后每胜一场战斗，随机一名我方武将体力上限永久 +1（不超过 5）', category: '续航', rarity: 'rare' },
    { key: 'qingbing', label: '轻兵疾进', desc: '己方角色的手牌数小于体力值时，造成的伤害 +1', category: '输出' },
    { key: 'juechu', label: '绝处逢生', desc: '己方角色于回合外失去最后一张手牌后，摸 1 张牌', category: '牌堆' },
    { key: 'yushi', label: '玉石俱焚', desc: '每轮首次有己方角色受到伤害后，对所有敌方角色各造成 1 点伤害', category: '输出', rarity: 'rare' },
    { key: 'houji', label: '厚积薄发', desc: '己方角色手牌上限 +X（X 为本回合摸牌阶段摸牌数的一半，向下取整，至少 1）', category: '牌堆' },
    { key: 'kunshou', label: '困兽犹斗', desc: '己方角色体力值小于等于 2 时，造成的伤害 +1', category: '输出' },
    { key: 'liaoshi', label: '料事如神', desc: '敌方角色于判定阶段判定时，所有己方角色摸 1 张牌', category: '牌堆', rarity: 'rare' },
    { key: 'yinshi', label: '因势利导', desc: '己方角色的技能直接造成伤害时，此伤害 +1', category: '输出', rarity: 'rare' },
    { key: 'yizhi', label: '以夷制夷', desc: '己方角色的【南蛮入侵】伤害 +1', category: '输出' },
    { key: 'yongguan', label: '勇冠三军', desc: '己方角色的【决斗】伤害 +1', category: '输出' },
    { key: 'suojiang', label: '锁江连舟', desc: '己方角色使用【铁索连环】可以指定任意名角色为目标', category: '控制', rarity: 'rare' },
    { key: 'juxian', label: '据险观变', desc: '敌方角色于其回合没有对其他角色使用过牌时，所有己方角色摸 1 张牌', category: '牌堆' },
    { key: 'yangjing', label: '养精蓄锐', desc: '己方角色回复体力后，摸 1 张牌', category: '续航' },
    { key: 'yixue', label: '以血还血', desc: '己方角色回复体力后，对随机一名敌方角色造成 1 点伤害', category: '输出' },
    { key: 'cangfeng', label: '藏锋敛锐', desc: '己方角色满体力时可以使用【桃】，改为增加 1 点护甲；手牌上限 +护甲数', category: '防御', rarity: 'rare' },
    { key: 'jishiyu', label: '及时雨', desc: '己方角色于回合外失去最后一张手牌后，摸 2 张牌', category: '牌堆', rarity: 'rare' },
    { key: 'shoucainu', label: '守财奴', desc: '金币大于 500 时，己方初始手牌 +2', category: '经济' },
    { key: 'huiyuan', label: '会员', desc: '每间商店可消耗 100 金币刷新一次货架', category: '经济' },
    { key: 'leiming', label: '雷鸣', desc: '所有角色于判定阶段各进行一次【闪电】判定（支持改判与天妒）', category: '控制', rarity: 'rare' },
    { key: 'cedingtianxia', label: '策定天下', desc: '每名己方角色的出牌阶段限一次，使用锦囊牌造成伤害后摸 2 张牌', category: '牌堆', rarity: 'rare' },
    { key: 'leizhen', label: '雷震', desc: '战斗开始时，全场所有角色各受到 1 点雷电伤害', category: '输出', rarity: 'rare' },
    { key: 'pianzhuanjia', label: '偏转甲', desc: '己方角色每次受到伤害后，对随机一名敌方角色造成 1 点伤害', category: '输出', rarity: 'rare' },
    { key: 'jiyi', label: '技艺', desc: '己方角色的技能直接造成伤害时，此伤害 +1', category: '输出' },
]

/** 战法组合落到建局参数的效果（战法以 label 入队） */
export function tacticEffects(tactics: string[], gold = 0): TacticEffects {
    const out: TacticEffects = {}
    if (tactics.includes('士气剥夺')) out.enemyMaxHp = (out.enemyMaxHp ?? 0) - 1
    if (tactics.includes('招募后勤')) {
        out.allyHand = (out.allyHand ?? 0) - 2
        out.allyDraw = (out.allyDraw ?? 0) + 1
    }
    if (tactics.includes('以战养战')) out.onKillHeal = (out.onKillHeal ?? 0) + 1
    if (tactics.includes('胆量剥夺')) out.enemySlashMinus = (out.enemySlashMinus ?? 0) + 1
    if (tactics.includes('隔山打牛')) out.ignoreEnemyArmor = true
    if (tactics.includes('潜龙在渊')) out.allySlashPlus = (out.allySlashPlus ?? 0) + 1
    if (tactics.includes('淬血')) out.cuixueDraw = (out.cuixueDraw ?? 0) + 1
    if (tactics.includes('屯粮积草')) out.stockpile = (out.stockpile ?? 0) + 1
    if (tactics.includes('破釜沉舟')) out.lastStandDamage = (out.lastStandDamage ?? 0) + 1
    if (tactics.includes('空城之计')) out.emptyHandGuard = (out.emptyHandGuard ?? 0) + 1
    if (tactics.includes('严刑峻法')) out.firstHitBonus = (out.firstHitBonus ?? 0) + 1
    if (tactics.includes('按兵不动')) out.holdFireRounds = (out.holdFireRounds ?? 0) + 1
    if (tactics.includes('反客为主')) out.onEnemyDeathDraw = (out.onEnemyDeathDraw ?? 0) + 1
    if (tactics.includes('哀兵必胜')) out.onAllyDownDraw = (out.onAllyDownDraw ?? 0) + 2
    if (tactics.includes('坚壁清野')) out.fortifySlash = (out.fortifySlash ?? 0) + 1
    if (tactics.includes('围魏救赵')) out.intervene = (out.intervene ?? 0) + 1
    if (tactics.includes('以逸待劳')) out.restraintDraw = (out.restraintDraw ?? 0) + 1
    if (tactics.includes('骄兵之计')) out.overconfidence = (out.overconfidence ?? 0) + 1
    if (tactics.includes('兵贵神速')) out.rapidMarch = true
    if (tactics.includes('火烧连营')) out.fireLink = (out.fireLink ?? 0) + 1
    if (tactics.includes('背水一战')) {
        // 体力上限的扣减在单局层（chooseTactic）生效，战斗层只接管【杀】伤害
        out.lastStandSlash = (out.lastStandSlash ?? 0) + 1
    }
    if (tactics.includes('草木皆兵')) {
        out.enemyDraw = (out.enemyDraw ?? 0) + 1
        out.enemyHandPenalty = (out.enemyHandPenalty ?? 0) + 1
    }
    if (tactics.includes('犒赏三军')) out.bountyDraw = (out.bountyDraw ?? 0) + 1
    if (tactics.includes('借东风')) out.dodgeGift = (out.dodgeGift ?? 0) + 1
    if (tactics.includes('甲光向日')) out.armorDraw = (out.armorDraw ?? 0) + 1
    if (tactics.includes('抚恤')) out.restRoundsMinus = (out.restRoundsMinus ?? 0) + 1
    if (tactics.includes('背城借一')) {
        out.handLimitPenalty = (out.handLimitPenalty ?? 0) + 1
        out.firstSlashBonus = (out.firstSlashBonus ?? 0) + 1
    }
    if (tactics.includes('空营')) out.deathBlast = (out.deathBlast ?? 0) + 1
    if (tactics.includes('陷阵')) out.higherHpSlash = (out.higherHpSlash ?? 0) + 1
    if (tactics.includes('断粮')) out.enemyDrawMinus = (out.enemyDrawMinus ?? 0) + 1
    if (tactics.includes('疑兵之计')) out.ambush = (out.ambush ?? 0) + 1
    if (tactics.includes('趁火打劫')) out.fireReward = (out.fireReward ?? 0) + 1
    if (tactics.includes('先声夺人')) out.preemptDiscard = (out.preemptDiscard ?? 0) + 1
    if (tactics.includes('结营')) out.campHeal = (out.campHeal ?? 0) + 1
    if (tactics.includes('夜袭')) out.nightRaid = (out.nightRaid ?? 0) + 1
    if (tactics.includes('军械整备')) out.armory = (out.armory ?? 0) + 1
    if (tactics.includes('号令三军')) out.rally = true
    if (tactics.includes('烽火')) out.beacon = (out.beacon ?? 0) + 1
    if (tactics.includes('水淹七军')) out.floodSeven = (out.floodSeven ?? 0) + 1
    if (tactics.includes('以杀止杀')) out.counterDraw = (out.counterDraw ?? 0) + 1
    if (tactics.includes('瓮中捉鳖')) out.emptyTrap = (out.emptyTrap ?? 0) + 1
    if (tactics.includes('铁索横江')) out.chainExtra = (out.chainExtra ?? 0) + 1
    if (tactics.includes('兵不厌诈')) out.negateDraw = (out.negateDraw ?? 0) + 1
    if (tactics.includes('望梅止渴')) out.plumDraw = (out.plumDraw ?? 0) + 1
    if (tactics.includes('退避三舍')) out.retreatRange = (out.retreatRange ?? 0) + 1
    if (tactics.includes('抛砖引玉')) out.brickDraw = (out.brickDraw ?? 0) + 1
    if (tactics.includes('连环计')) out.chainDraw = (out.chainDraw ?? 0) + 1
    if (tactics.includes('增兵减灶')) {
        out.handLimitBonus = (out.handLimitBonus ?? 0) + 1
        out.allyDrawMinus = (out.allyDrawMinus ?? 0) + 1
    }
    if (tactics.includes('釜底抽薪')) out.enemyFirstDrawMinus = (out.enemyFirstDrawMinus ?? 0) + 2
    if (tactics.includes('李代桃僵')) out.lastGaspHeal = (out.lastGaspHeal ?? 0) + 1
    if (tactics.includes('四两拨千斤')) out.deflectDiscard = (out.deflectDiscard ?? 0) + 1
    if (tactics.includes('擒贼擒王')) out.kingSlayer = (out.kingSlayer ?? 0) + 1
    if (tactics.includes('调虎离山')) out.tigerTrick = true
    if (tactics.includes('四面楚歌')) out.emptyHandBurn = (out.emptyHandBurn ?? 0) + 1
    if (tactics.includes('关门捉贼')) out.lockGate = true
    if (tactics.includes('暗度陈仓')) out.secretPass = true
    if (tactics.includes('轻兵疾进')) out.lowHandDamage = (out.lowHandDamage ?? 0) + 1
    if (tactics.includes('绝处逢生')) out.lastHandLostDraw = (out.lastHandLostDraw ?? 0) + 1
    if (tactics.includes('玉石俱焚')) out.reboundDamage = (out.reboundDamage ?? 0) + 1
    if (tactics.includes('厚积薄发')) out.drawHandLimit = true
    if (tactics.includes('困兽犹斗')) out.woundedDamage = (out.woundedDamage ?? 0) + 1
    if (tactics.includes('料事如神')) out.judgeDraw = (out.judgeDraw ?? 0) + 1
    if (tactics.includes('因势利导')) out.skillDamage = (out.skillDamage ?? 0) + 1
    if (tactics.includes('以夷制夷')) out.barbarianDamage = (out.barbarianDamage ?? 0) + 1
    if (tactics.includes('勇冠三军')) out.duelDamage = (out.duelDamage ?? 0) + 1
    if (tactics.includes('锁江连舟')) out.chainAnyTargets = true
    if (tactics.includes('据险观变')) out.idleRoundDraw = (out.idleRoundDraw ?? 0) + 1
    if (tactics.includes('养精蓄锐')) out.healDraw = (out.healDraw ?? 0) + 1
    if (tactics.includes('以血还血')) out.healBlast = (out.healBlast ?? 0) + 1
    if (tactics.includes('藏锋敛锐')) out.peachArmor = true
    if (tactics.includes('卧薪尝胆')) out.revengeDamage = (out.revengeDamage ?? 0) + 1
    if (tactics.includes('及时雨')) out.timelyRainDraw = (out.timelyRainDraw ?? 0) + 2
    if (tactics.includes('守财奴') && gold > 500) out.allyHand = (out.allyHand ?? 0) + 2
    if (tactics.includes('雷鸣')) out.thunderJudge = true
    if (tactics.includes('策定天下')) out.strategyDraw = (out.strategyDraw ?? 0) + 2
    if (tactics.includes('雷震')) out.thunderStart = (out.thunderStart ?? 0) + 1
    if (tactics.includes('偏转甲')) out.deflectArmor = (out.deflectArmor ?? 0) + 1
    if (tactics.includes('技艺')) out.craftDamage = (out.craftDamage ?? 0) + 1
    return out
}

export interface RunState {
    seed: number
    difficulty: Difficulty
    act: number
    /** 当前所在节点 id；null 表示还没进图 */
    current: string | null
    gold: number
    deck: Card[]
    /** 上阵武将（roster[0] 固定为主将） */
    roster: string[]
    /** 预备席：招募时名额已满才进入这里，有空位则直接上阵 */
    bench: string[]
    /** 武将槽上限：初始 1，每胜一名首领 +1，上限 3 */
    maxSlots: number
    /** 已获得的技能（按武将 id 归集，每名武将最多额外携带 2 个） */
    generalSkills: Record<string, string[]>
    /** 技能包裹：武将被替换时其携带的技能回到这里，可再装配给其他武将 */
    skillPackage: string[]
    /** 难度 6：本场首领战被封印的技能（战后清空） */
    sealed: { generalId: string; skillId: string } | null
    /** 因封印技能而暂缓开战的节点 id */
    pendingBattle?: string
    /** 首领战后待三选一的技能 */
    skillChoices: string[] | null
    /** 宝箱 / 战斗奖励待三选一的战法 */
    tacticChoices: string[] | null
    tactics: string[]
    /** 开局流派倾向：影响战法三选一与商店的权重；老存档缺省按均衡 */
    tacticBias?: TacticBias
    /** 初始战法三选一尚未完成；完成后按主将 / 初始战法隐式确定流派 */
    initialTactic?: boolean
    equipment: Consumable[]
    extraHand: Consumable[]
    /** 队伍体力（跨战斗保留；缺省按满血） */
    teamHp: Record<string, number>
    /** 整局体力上限惩罚（背水一战），对所有武将生效并随招募继承 */
    maxHpPenalty: number
    /** 整局体力上限加成（卧薪尝胆），按武将记录 */
    maxHpBonus: Record<string, number>
    frenzyThreshold: number
    brokenCount: number
    nodesCleared: number
    battlesWon: number
    actMap: ActMap
    /** 三幕首领全部击败，本局通关 */
    cleared: boolean
    /** 本局是否已失败 */
    defeated: boolean
    /** 本次商店已购商品 key（每店每件限购一次；删牌最多两次） */
    shopBought: string[]
    /** 本次商店已用会员刷新次数（每店一次） */
    shopRefresh: number
    /** 本次商店的固定货架；购买后保留原货位并置灰，不重新抽货 */
    shopOffer?: ShopItem[]
    /** 斗将（KOF）进行中的队列；胜利或失败后清空 */
    duel?: DuelState
    /** 待执行的精简次数（营地一次给两次；其余渠道为 0） */
    deckTrims: number
    /** 交互模式：节点与奖励的待决选择写入 pending，由 UI 调用 resolvePending 兑换 */
    interactive: boolean
    /** 待玩家作出的选择 */
    pending?: PendingChoice
    /** 已经排队的后续奖励（战法三选一之后的牌堆精简 / 加牌等） */
    rewardQueue?: PendingChoice[]
    log: string[]
}

const MAX_SKILLS_PER_GENERAL = 2

/** 主将三选一只从平衡扩展池取人；乱斗池武将留给稀有招募 */
export const MAIN_GENERAL_POOL: GeneralPoolVersion = 'balance_ext'
/** 普通招募的三张底池：2013 经典 / 平衡 / 平衡扩展，按 id 去重 */
export const NORMAL_RECRUIT_POOLS: readonly GeneralPoolVersion[] = ['classic2013', 'balance', 'balance_ext']
/** 稀有招募只从乱斗池取人 */
export const RARE_RECRUIT_POOL: GeneralPoolVersion = 'brawl'

function poolIdsOf(versions: readonly GeneralPoolVersion[]): string[] {
    const ids: string[] = []
    const seen = new Set<string>()
    for (const version of versions) {
        for (const g of getGeneralPool(version)) {
            if (seen.has(g.id)) continue
            seen.add(g.id)
            ids.push(g.id)
        }
    }
    return ids
}

/** 普通招募候选池（经典 / 平衡 / 平衡扩展的并集） */
export function normalRecruitPoolIds(): string[] {
    return poolIdsOf(NORMAL_RECRUIT_POOLS)
}

/** 稀有招募候选池（乱斗池） */
export function rareRecruitPoolIds(): string[] {
    return poolIdsOf([RARE_RECRUIT_POOL])
}

/** 主将三选一：从平衡扩展池随机三名 */
export function mainGeneralCandidates(seed: number, count = 3): string[] {
    setRandomSeed(seed)
    const pool = poolIdsOf([MAIN_GENERAL_POOL])
    return shuffleInPlace([...pool]).slice(0, count)
}

export function startingHpOf(run: RunState, generalId: string): number {
    const def = getGeneralById(generalId)
    const base = def ? (def.startingHp ?? def.maxHp) : 4
    const bonus = run.maxHpBonus?.[generalId] ?? 0
    const raw = base - (run.maxHpPenalty ?? 0) + bonus
    return Math.max(1, Math.min(maxHpOf(run, generalId), raw))
}

export function maxHpOf(run: RunState, generalId: string): number {
    const base = getGeneralById(generalId)?.maxHp ?? 4
    const bonus = run.maxHpBonus?.[generalId] ?? 0
    // 忍辱负重的加成最多把上限抬到 5，且不会压低原本就高于 5 的武将
    const withBonus = bonus > 0 ? Math.max(base, Math.min(5, base + bonus)) : base
    return Math.max(1, withBonus - (run.maxHpPenalty ?? 0))
}

function skillLabel(skillId: string): string {
    return getSkillDefById(skillId)?.name ?? skillId
}

export function createRun(
    seed: number,
    difficulty: Difficulty,
    mainGeneralId?: string,
    interactive = false,
    tacticBias?: TacticBias,
): RunState {
    setRandomSeed(seed)
    const candidates = mainGeneralCandidates(seed)
    const main = mainGeneralId && getGeneralById(mainGeneralId) ? mainGeneralId : candidates[0]
    const affinity = tacticAffinityOf(main)
    const run: RunState = {
        seed,
        difficulty,
        act: 1,
        current: null,
        gold: 0,
        deck: createRoguelikeDeck(),
        roster: [main],
        bench: [],
        maxSlots: 1,
        generalSkills: {},
        skillPackage: [],
        sealed: null,
        skillChoices: null,
        tacticChoices: null,
        tactics: [],
        tacticBias: tacticBias ?? (affinity === '均衡' ? '均衡' : affinity),
        initialTactic: false,
        equipment: [],
        extraHand: [],
        teamHp: {},
        maxHpPenalty: 0,
        maxHpBonus: {},
        frenzyThreshold: frenzyThreshold(difficulty),
        brokenCount: 0,
        nodesCleared: 0,
        battlesWon: 0,
        actMap: generateActMap(seed, 1),
        defeated: false,
        cleared: false,
        shopBought: [],
        shopRefresh: 0,
        deckTrims: 0,
        interactive,
        log: [],
    }
    const name = getGeneralById(main)?.name ?? main
    run.log.push(`种子 ${seed}，难度 ${difficulty}，主将【${name}】，牌堆 ${run.deck.length} 张`)
    return run
}

/** 当前可选节点 */
export function nextChoices(run: RunState): MapNode[] {
    return nextNodes(run.actMap, run.current)
}

/**
 * 开局初始战法三选一（§5.3）：从全池抽取，不按主将流派加权。
 * 选择完成后由 chooseTactic 把主将 / 初始战法合成隐性的 tacticBias。
 */
export function beginInitialTactic(run: RunState): void {
    if (!run.interactive || run.initialTactic) return
    const options = draftTacticChoices(run, 3, '均衡')
    run.initialTactic = true
    run.tacticChoices = options
    run.pending = { kind: 'tactic', label: '初始战法：战法三选一', options }
}

export interface DeckBriefEntry {
    label: string
    count: number
}

export interface TacticBriefEntry {
    label: string
    description: string
    category: string
    rarity?: 'common' | 'rare'
}

export interface BattleSpec {
    enemies: string[]
    boss: boolean
    /** 敌方主将（boss 战的首领 id）；斩首 / 生擒据此锁定目标 */
    leaderId?: string
    extraMaxHp: number
    extraHand: number
    /** 难度 2：敌方摸牌阶段摸牌数 +1 */
    extraDraw: number
    /** 本战役是否用休整替代阵亡（虎牢关 / 剑阁 / 逍遥津） */
    rest: boolean
    /** 关卡胜利条件 */
    victory: VictorySpec
    /** 护卫目标（作为我方额外角色入场） */
    npcId?: string
    /** 我放入场体力（与 roster 对齐） */
    startHp: number[]
    /** 我放入场体力上限（与 roster 对齐；背水一战等整局修正已计入） */
    maxHp: number[]
    /** 我放入场技能（与 roster 对齐） */
    skills: string[][]
    /** 敌方额外技能（与 enemies 对齐；只用于固定敌人包） */
    enemySkills?: string[][]
    /** 判定前公开牌堆顶（雷狱·雷云） */
    judgeReveal?: boolean
    /** 固定敌方包的开局手牌（index 对应 enemies） */
    enemyStartCards?: { index: number; card: Card }[]
    /** 开局装备（消耗一次次数） */
    equip: { index: number; card: Card }[]
    /** 开局额外手牌（消耗一次次数） */
    extraHandCards: { index: number; card: Card }[]
    /** 战法落到建局参数的效果 */
    tactic: TacticEffects
    /** 战斗内可查看的公有牌堆摘要 */
    publicDeck: DeckBriefEntry[]
    /** 战斗内可查看的我方战法详情 */
    allyTacticDetails: TacticBriefEntry[]
    /** 精英特殊战役 id（过五关斩六将 / 斗将等） */
    campaignId?: string
    /** 波次：首波之后的守将（过五关斩六将） */
    waves?: string[]
    /** 过五关斩六将：只上阵这��名武将 */
    soloHero?: string
    /** 单人战役的候选上阵名单（缺省为整支队伍） */
    soloPool?: string[]
    /** 实际参战的我方武将；缺省为整支队伍（只派 1 人时与 roster 不同） */
    deploy?: string[]
    /** 敌方开局横置（赤壁·联军） */
    enemyChained?: boolean
    /** 开局横置的战斗日志标签（缺省「赤壁」） */
    enemyChainedLabel?: string
    /** 敌方先手（逍遥津·孙权 / 乌巢·曹操） */
    enemyFirst?: boolean
    /** 我方主将开局装备【八卦阵】（街亭·蜀军） */
    allyArmorGift?: number
    /** 敌方全体手牌上限 -N（街亭·魏军） */
    enemyHandLimitMinus?: number
    /** 敌方【杀】指定我方后我方全体摸 N（草船借箭·孔明） */
    enemySlashDraw?: number
    /** 我方全体体力上限 +N（乌巢·袁绍） */
    allyMaxHpBonus?: number
    /** 赤壁·曹操：连环 */
    allyChain?: boolean
    /** 定军山·黄忠 / 下邳·吕布：我方【杀】无距离限制 */
    allySlashNoRange?: boolean
    /** 界桥·麴义 / 下邳·吕布：每轮首杀不可闪避 */
    allyAvoidSlash?: boolean
    /** 夷陵·刘备：连营（每场每人首次阵亡变为 1 点体力） */
    lastStandSave?: boolean
    /** 夷陵·陆逊：火焰伤害 +N 并横置目标 */
    fireBonus?: number
    /** 下邳·曹操：轮末敌方随机弃 N 张 */
    roundEndDiscard?: number
    /** 定军山·夏侯渊：轮末分兵 */
    shareHand?: boolean
    /** 潼关·马超：命中后目标下一回合不能出【杀】 */
    hitSilence?: boolean
    /** 潼关·曹操：轮初敌方手牌最多者弃 N 张 */
    roundStartDiscardMost?: number
    /** 五丈原·孔明：无伤轮次结束摸 N 张 */
    calmRoundDraw?: number
    /** 五丈原·司马懿：受伤反击 N */
    damageReflect?: number
    /** 石亭·陆逊：敌方减员时我方摸 N 张 */
    killDraw?: number
    /** 东兴·丁奉：低手牌补牌数 */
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
    /** 濡须口·曹仁：轮初抽敌一手牌 */
    roundStartDrain?: boolean
    /** 洮西·姜维：击杀后本回合【杀】不计次数 */
    killRampage?: boolean
    /** 段谷·邓艾：轮初弃敌一张【杀】 */
    scoutDiscard?: boolean
    /** 兴势·王平：手牌不亏时受伤减免 */
    bulwark?: number
    /** 兴势·曹爽：轮初破坏敌方装备 */
    breakSupply?: boolean
    /** 段谷·姜维：缺员加伤 */
    lonelySlash?: number
    /** 南郡·周瑜：受伤后手牌最少者摸 N 张 */
    hurtDraw?: number
    /** 战役环境说明（直接展示给玩家） */
    env?: string
    /** 敌方开局装备（按敌人下标） */
    enemyEquip?: { index: number; card: Card }[]
    /** 敌方自带战法（难度 4 / 战役组合），建成后直接生效 */
    enemyTactics?: string[]
    /** 首领阶段转换（§6.2 虎牢关） */
    phaseShift?: PhaseShiftSpec
    label: string
}

export type NodeResolution =
    | { kind: 'battle'; spec: BattleSpec }
    | { kind: 'resolved'; text: string }

export interface Campaign {
    name: string
    boss: string
    pool: string[]
    /** 该战役是否用休整替代阵亡；其余战役阵亡即减员，不回场 */
    rest: boolean
    /** 首领关的胜利条件 */
    bossVictory: VictorySpec
    /** 首领单骑入场：首领战只出该首领一人，不补战役池副将（虎牢关） */
    bossAlone?: boolean
    /** 护卫目标（NPC） */
    npcId?: string
    /** 首领阶段转换：体力降到阈值时暴怒（虎牢关） */
    bossPhase?: PhaseShiftSpec
    /** 首领的开局装备（加牌池 key） */
    bossEquip?: string[]
    /** 首领自带的战法 */
    bossTactics?: string[]
    /** 战前简报里的战役环境说明 */
    env?: string
}

/**
 * 每幕对应的真实战役。只使用将池里真实存在的武将；
 * 原本缺员的战役用同阵营参战武将顶替，不新增武将。
 *
 * 每幕给 3 个首领候选，按「种子 + 幕」稳定抽取：同一局重开前不会变，
 * 不同种子会打到不同战役。三个候选各挂一种胜利条件（牵制 / 斩首 / 生存 / 护卫 / 生擒），
 * 避免重开十次都在打同一关。
 */
const CAMPAIGNS: Record<number, Campaign[]> = {
    1: [
        {
            name: '虎牢关',
            boss: 'lvbu',
            // 董卓军（190）：吕布是本关首领，池里不再放其高级形态
            pool: ['huaxiong_jie', 'lisu', 'zhangliao', 'jiaxu'],
            rest: true,
            // 单骑守关：首领战只有吕布一人，三名我方角色轮流行动
            bossAlone: true,
            // 牵制：连续 2 个吕布行动轮未对我方造成伤害；吕布累计 2 次击破则失败
            bossVictory: { kind: 'tieUp', streak: 2, loseOnBroken: 2, rounds: 12 },
            // 体力降到 3 立即暴怒：回复至上限（4）、此后伤害 +1
            bossPhase: { hpAt: 3, healTo: 4, damageBonus: 1 },
            bossEquip: ['fangtian'],
            bossTactics: ['潜龙在渊'],
            env: '吕布单骑守关，按正常座次每轮行动一次；体力首次降到 3 时暴怒，回复至 4（上限）、伤害 +1，并清空牵制进度',
        },
        {
            name: '汜水关',
            boss: 'huaxiong_jie',
            pool: ['lisu', 'zhangliao', 'jiaxu'],
            rest: true,
            // 斩首：击破华雄即胜；被他各个击破 2 次则败
            bossVictory: { kind: 'decapitate', decapitate: 'leader', loseOnBroken: 2 },
            bossTactics: ['士气剥夺'],
            env: '华雄坐镇汜水关，联军诸侯观望不前；击破华雄即可破关',
        },
        {
            name: '洛阳·董卓',
            boss: 'dongzhuo',
            pool: ['lisu', 'jiaxu', 'zhangliao'],
            rest: true,
            // 生存：董卓焚洛阳西迁，联军追击受挫，撑过 7 个己方轮次即胜
            bossVictory: { kind: 'survive', rounds: 7, loseOnBroken: 3 },
            bossTactics: ['四面楚歌'],
            env: '董卓挟天子西迁，坚壁清野；撑过 7 个己方轮次即为追击成功',
        },
    ],
    2: [
        {
            name: '宛城',
            boss: 'zhangxiu',
            // 张绣军 + 刘表援军；张绣本身是本关首领，池里不重复
            pool: ['jiaxu', 'wenpin'],
            rest: false,
            // 护卫：曹操存活 5 个己方轮次
            bossVictory: { kind: 'guard', rounds: 5, loseOnBroken: 3 },
            npcId: 'caocao',
            env: '曹操中军遇袭，护卫他撑过 5 个己方轮次；本关阵亡不回场',
        },
        {
            name: '下邳',
            boss: 'lvbu_jie',
            pool: ['chengong', 'zhangliao', 'jiaxu'],
            rest: false,
            // 生擒：把吕布压到 1 点体力并令其失去行动能力；打死他判负
            bossVictory: { kind: 'capture', capture: { hpAt: 1 }, loseOnBroken: 3 },
            bossTactics: ['反客为主'],
            env: '水淹下邳：吕布困守孤城。要生擒，不能击杀',
        },
        {
            name: '徐州',
            boss: 'liubei',
            pool: ['guanyu', 'zhangfei'],
            rest: false,
            // 斩首：击破刘备即胜；关羽、张飞在场时他能不断获得掩护
            bossVictory: { kind: 'decapitate', decapitate: 'leader', loseOnBroken: 3 },
            bossTactics: ['潜龙在渊'],
            env: '刘备据徐州，关羽张飞护其左右；直接击破刘备即可瓦解徐州军',
        },
    ],
    3: [
        {
            name: '守卫剑阁',
            boss: 'dengai',
            // 守剑阁：玩家守蜀，敌方是钟会伐蜀的魏军；邓艾是本关首领，池里不重复
            pool: ['zhonghui_zu', 'wangji', 'zhongyu_zu', 'wenyang', 'zhonghui_jie'],
            rest: true,
            // 坚守：撑到第 6 个己方轮次
            bossVictory: { kind: 'survive', rounds: 6, loseOnBroken: 3 },
            env: '钟会大军压境，坚守剑阁 6 个己方轮次；阵亡者 3 轮后归队',
        },
        {
            name: '绵竹',
            boss: 'zhugezhan',
            pool: ['zhangyi', 'qiaozhou', 'liushan_jie'],
            rest: false,
            // 斩首：击破诸葛瞻即破成都最后一道防线
            bossVictory: { kind: 'decapitate', decapitate: 'leader', loseOnBroken: 3 },
            bossTactics: ['士气剥夺'],
            env: '邓艾偷渡阴平，诸葛瞻父子死守绵竹；击破主将即可长驱成都',
        },
        {
            name: '成都',
            boss: 'liushan_jie',
            pool: ['qiaozhou', 'zhangyi'],
            rest: false,
            // 生擒：把刘禅压到 1 点体力并令其失去行动能力，逼其出降
            bossVictory: { kind: 'capture', capture: { hpAt: 1 }, loseOnBroken: 3 },
            bossTactics: ['四面楚歌'],
            env: '兵临成都：要生擒刘禅逼其出降，不能把他打死',
        },
    ],
}

/** 一幕里的首领候选（每幕 3 个，各带一种胜利条件） */
export function actCampaigns(act: number): Campaign[] {
    return CAMPAIGNS[act] ?? CAMPAIGNS[1]
}

/** 按「种子 + 幕」稳定抽取本局该幕的首领战役 */
function campaignFor(run: RunState): Campaign {
    const list = actCampaigns(run.act)
    const hash = Math.abs((run.seed * 1103515245 + run.act * 12345) % 2147483647)
    return list[hash % list.length]
}

function existing(id: string): boolean {
    return getGeneralById(id) !== undefined
}

function fillFromPool(ids: string[], count: number): string[] {
    const out = ids.filter(existing)
    if (out.length >= count) return out.slice(0, count)
    const pool = getGeneralPool().map(g => g.id).filter(id => !out.includes(id))
    shuffleInPlace(pool)
    while (out.length < count && pool.length > 0) out.push(pool.pop() as string)
    return out
}

/**
 * 敌方阵容不得与我方上阵（含战役 NPC）重复。
 *
 * 同一个武将在双方会引出互激死循环（双【盟谟】互顶、双【放权】互顶），3v3 选将
 * 早就有「武将已被选走」守卫，爬塔的敌人生成原来没守。随机池来源的敌人换成池内
 * 其他武将；`protect` 里的下标不能替换——特殊战役的 `enemySkills` / `enemyEquip`
 * 是按敌方下标对齐的。
 */
function dedupeEnemiesAgainst(
    ids: string[],
    allies: readonly string[],
    protect: ReadonlySet<number> = new Set<number>(),
): string[] {
    const ally = new Set(allies)
    const used = new Set<string>()
    const out: string[] = []
    for (const [i, id] of ids.entries()) {
        const free = !protect.has(i) && !ally.has(id) && !used.has(id)
        if (free) {
            out.push(id)
            used.add(id)
            continue
        }
        if (protect.has(i)) {
            out.push(id)
            used.add(id)
            continue
        }
        const spare = getGeneralPool().map(g => g.id).filter(x => !ally.has(x) && !used.has(x))
        const pick = spare.length > 0 ? spare[randomInt(spare.length)] : id
        out.push(pick)
        used.add(pick)
    }
    return out
}

/** 普通战斗的敌人池：第一幕用 2013 经典池，第二幕混入中原战役武将，第三幕直接用魏晋战役池 */const ACT_BATTLE_SCALE: Record<number, {
    poolNames: string[]
    ids: string[]
    /** 额外体力上限 */
    maxHp: number
    /** 额外初始手牌 */
    startHand: number
    /** 额外敌方战法条数 */
    tactics: number
}> = {
    1: { poolNames: ['classic2013'], ids: [], maxHp: 0, startHand: 0, tactics: 0 },
    2: {
        poolNames: ['classic2013'],
        ids: ['wenpin', 'jiaxu', 'zhangliao', 'lisu', 'chengong', 'guanyu', 'zhangfei'],
        maxHp: 1, startHand: 0, tactics: 1,
    },
    3: {
        poolNames: [],
        ids: [
            'zhonghui_zu', 'wangji', 'zhongyu_zu', 'wenyang', 'dengai',
            'zhangyi', 'qiaozhou', 'madai', 'wangping', 'zhugezhan',
        ],
        maxHp: 2, startHand: 1, tactics: 2,
    },
}

/** 普通战斗可抽的敌人（按幕分层；池子不够时由 fillFromPool 回落全局池） */
export function actBattleEnemyPool(act: number): string[] {
    const scale = ACT_BATTLE_SCALE[act] ?? ACT_BATTLE_SCALE[1]
    const ids = [...scale.ids]
    for (const poolName of scale.poolNames) {
        ids.push(...getGeneralPool(poolName as GeneralPoolVersion).map(g => g.id))
    }
    return ids
}

function weakEnemyIds(count: number, act = 1): string[] {
    return shuffleInPlace([...actBattleEnemyPool(act)]).slice(0, count)
}

function consumableFor(list: Consumable[]): { index: number; key: string } | undefined {
    const alive = list.find(c => c.charges > 0)
    if (!alive) return undefined
    return { index: 0, key: alive.key }
}

/** 精英节点的特殊战役（§6.6 战役池）：按节点 id 与种子稳定选取 */
export type SpecialCampaignId =
    | 'fiveGates' | 'duel'
    | 'hefei_sunquan' | 'hefei_zhangliao'
    | 'chibi_lianjun' | 'chibi_caocao'
    | 'jieting_shu' | 'jieting_wei'
    | 'caochuan_kongming' | 'caochuan_caocao'
    | 'changban_zhaoyun' | 'changban_zhangfei'
    | 'wuchao_caocao' | 'wuchao_yuanshao'
    | 'dingshan_huangzhong' | 'dingshan_xiahou'
    | 'yiling_liubei' | 'yiling_luxun'
    | 'xiapi_caocao' | 'xiapi_lvbu'
    | 'jieqiao_quyi' | 'jieqiao_gongsun'
    | 'tongguan_machao' | 'tongguan_caocao'
    | 'wuzhang_kongming' | 'wuzhang_simayi'
    | 'shiting_luxun'
    | 'chencang_zhugeliang' | 'chencang_haozhao'
    | 'bailang_zhangliao'
    | 'dongxing_dingfeng' | 'dongxing_simazhao'
    | 'shiting_caoxiu'
    | 'ruxukou_zhuhuan' | 'ruxukou_caoren'
    | 'taoxi_jiangwei' | 'taoxi_wangjing'
    | 'duangu_dengai' | 'duangu_jiangwei'
    | 'xingshi_wangping' | 'xingshi_caoshuang'
    | 'yijing_gongsun'
    | 'jinguow_wangjun'
    | 'taodong_caocao'
    | 'yanzhou_caocao' | 'yanzhou_lvbu'
    | 'sunce_jiangdong'
    | 'yijing_yuanshao'
    | 'guandu_caocao' | 'guandu_yuanshao'
    | 'cangting_caocao'
    | 'pingyang_zhongyao'
    | 'bowang_liubei'
    | 'nanjun_zhouyu'
    | 'yizhou_liubei'
    | 'wancheng_sunquan'
    | 'hanzhong_liubei'
    | 'xiangfan_guanyu' | 'xiangfan_caoren'
    | 'jingzhou_lvmeng' | 'jingzhou_guanyu'
    | 'nanzhong_kongming'
    | 'liaodong_simayi'
    | 'huainan_simazhao' | 'huainan_zhugedan'
    | 'xincheng_zhugeke' | 'xincheng_zhangte'
    | 'houhe_dengai' | 'houhe_jiangwei'
    | 'weimieshu_dengai' | 'weimieshu_jiangwei'
    | 'xiling_lukang'
    | 'leiyu'
    | 'tengjia'
    | 'miaoshou'
    | 'huozhou'
    | 'tieqi'
    | 'shuiyan'
    | 'huchi'

/**
 * 一场战役可以拆成两个视角：玩家扮演其中一方，敌人、胜利条件与建局修正
 * 都跟着视角变。同一个 id 在两个视角下是两条独立条目，互不影响。
 */
interface SpecialCampaignDef {
    name: string
    /** 我方上场人数：squad 整队，solo 随机一名 */
    squad: 'squad' | 'solo'
    /** 首波敌人数量；缺省跟随队伍规模 */
    enemyCount?: number
    /** 首波之后依次补位的守将数（过五关斩六将） */
    waveCount?: number
    victory: VictorySpec
    /** 战役环境：一句话说明本视角给玩家什么能力/限制 */
    env: string
    /** 本战役是否用休整替代阵亡（虎牢关 / 剑阁 / 逍遥津） */
    rest?: boolean
    enemyFirst?: boolean
    enemyChained?: boolean
    /** 开局横置的战斗日志标签（缺省「赤壁」） */
    enemyChainedLabel?: string
    allyArmorGift?: number
    enemyHandLimitMinus?: number
    enemySlashDraw?: number
    allyMaxHpBonus?: number
    allyChain?: boolean
    /** 我方【杀】无距离限制 */
    allySlashNoRange?: boolean
    /** 每轮首杀不可闪避 */
    allyAvoidSlash?: boolean
    /** 连营：每场每人首次阵亡变为 1 点体力 */
    lastStandSave?: boolean
    /** 火焰伤害 +N 并横置目标 */
    fireBonus?: number
    /** 轮末敌方随机弃 N 张 */
    roundEndDiscard?: number
    /** 轮末分兵 */
    shareHand?: boolean
    /** 命中后目标下一回合不能出【杀】 */
    hitSilence?: boolean
    /** 轮初敌方手牌最多者弃 N 张 */
    roundStartDiscardMost?: number
    /** 无伤轮次结束摸 N 张 */
    calmRoundDraw?: number
    /** 受伤反击 N 点伤害 */
    damageReflect?: number
    /** 敌方减员时我方摸 N 张 */
    killDraw?: number
    /** 低手牌补牌数 */
    lowHandDraw?: number
    /** 我方【杀】伤害 +N */
    allySlashBonus?: number
    /** 每名我方角色每场首次受伤减免 */
    firstDamageGuard?: number
    /** 开战先制伤害 */
    openingStrike?: number
    /** 敌方登场人数加成 */
    enemyCountBonus?: number
    /** 我方残血时受到的伤害减免（石亭·曹休） */
    lowHpGuard?: number
    /** 敌方全体体力上限 -N（濡须口·朱桓） */
    enemyMaxHpMinus?: number
    /** 轮初敌方最多者弃 1、我方最少者摸 1（濡须口·曹仁） */
    roundStartDrain?: boolean
    /** 击杀后本回合【杀】不计次数（洮西·姜维） */
    killRampage?: boolean
    /** 轮初查看并弃置敌方一张【杀】（段谷·邓艾） */
    scoutDiscard?: boolean
    /** 手牌数不少于体力值时受伤减免（兴势·王平） */
    bulwark?: number
    /** 轮初弃敌方装备，无装备则受伤害（兴势·曹爽） */
    breakSupply?: boolean
    /** 单人上阵时每缺一名队友的【杀】加伤（段谷·姜维） */
    lonelySlash?: boolean
    /** 受伤后手牌最少者摸 N 张（南郡·周瑜） */
    hurtDraw?: number
    /** 护卫目标，作为我方额外角色入场 */
    npcId?: string
    /** 在既有战法效果上叠加的建局修正 */
    mods?: (t: TacticEffects) => TacticEffects
    /** 敌人自带的战法（取自 ENEMY_TACTICS，必须是敌方能真实结算的那几条） */
    enemyTactics?: string[]
    /** 固定敌方阵容（按顺序生效；缺省则从敌人池随机） */
    fixedEnemies?: string[]
    /** 与 fixedEnemies 一一对应的额外技能 */
    enemySkills?: string[][]
    /** 判定前公开牌堆顶（雷狱·雷云） */
    judgeReveal?: boolean
    /** 固定敌方包的开局手牌（按敌人下标，从加牌池 key 构造） */
    enemyStartCards?: { index: number; key: string }[]
    /** 首领阶段转换（体力降到阈值时暴怒） */
    phaseShift?: PhaseShiftSpec
    /** 敌人开局装备（加牌池 key） */
    enemyEquip?: string[]
}

export const SPECIAL_CAMPAIGNS: Record<SpecialCampaignId, SpecialCampaignDef> = {
    fiveGates: {
        name: '过五关斩六将',
        env: '单人闯关，守将按波次车轮战',
        squad: 'solo',
        enemyCount: 1,
        waveCount: 5,
        victory: { kind: 'kill', loseOnBroken: 1 },
    },
    duel: {
        name: '斗将',
        env: '双方逐人上阵，胜者留场',
        squad: 'squad',
        victory: { kind: 'kill', loseOnBroken: 1 },
    },
    // 逍遥津：孙权视角是“被突袭但亲卫护主”，张辽视角是“八百破十万”
    hefei_sunquan: {
        name: '逍遥津·孙权',
        env: '亲卫死战：开局我方每人获得 1 张【闪】；敌方先手',
        squad: 'squad',
        victory: KILL_VICTORY,
        rest: true,
        enemyFirst: true,
        mods: t => ({ ...t, dodgeGift: (t.dodgeGift ?? 0) + 1 }),
    },
    hefei_zhangliao: {
        name: '逍遥津·张辽',
        env: '八百先登：单人打 3 人；首轮【杀】无距离限制，每名敌方首次受伤 +1',
        squad: 'solo',
        enemyCount: 3,
        victory: { kind: 'kill', loseOnBroken: 1 },
        rest: true,
        mods: t => ({
            ...t,
            rapidMarch: true,
            firstHitBonus: (t.firstHitBonus ?? 0) + 1,
        }),
    },
    // 赤壁：联军把敌船锁在一起烧；曹操则靠铁索连环互救
    chibi_lianjun: {
        name: '赤壁·联军',
        env: '铁索连环：敌方全体开局横置',
        squad: 'squad',
        victory: KILL_VICTORY,
        enemyChained: true,
    },
    chibi_caocao: {
        name: '赤壁·曹操',
        env: '连环：我方满血角色回合开始可失 1 点体力，令体力最低的队友回 1 点',
        squad: 'squad',
        victory: KILL_VICTORY,
        allyChain: true,
    },
    // 街亭：蜀军上山扎营，魏军断其汲道
    jieting_shu: {
        name: '街亭·蜀军',
        env: '据山扎营：我方主将开局装备【八卦阵】',
        squad: 'squad',
        victory: KILL_VICTORY,
        allyArmorGift: 1,
    },
    jieting_wei: {
        name: '街亭·魏军',
        env: '绝其汲道：敌方全体手牌上限 -1',
        squad: 'squad',
        victory: KILL_VICTORY,
        enemyHandLimitMinus: 1,
    },
    // 草船借箭：孔明让敌人的箭都射在草人上；曹操则困于大雾
    caochuan_kongming: {
        name: '草船借箭·孔明',
        env: '草人受箭：敌方每次出【杀】，我方全体各摸 1 张（每轮限一次）',
        squad: 'squad',
        victory: KILL_VICTORY,
        enemySlashDraw: 1,
    },
    caochuan_caocao: {
        name: '草船借箭·曹操',
        env: '大雾弥江：第 1 轮敌方不能使用【杀】',
        squad: 'squad',
        victory: KILL_VICTORY,
        mods: t => ({ ...t, holdFireRounds: (t.holdFireRounds ?? 0) + 1 }),
    },
    // 长坂坡：赵云单骑救主（护卫），张飞据水断桥（喝退追兵）
    changban_zhaoyun: {
        name: '长坂坡·赵云',
        env: '单骑救主：单人上阵，护卫刘备',
        squad: 'solo',
        enemyCount: 3,
        victory: { kind: 'guard', rounds: 5, loseOnBroken: 1 },
        npcId: 'liubei',
    },
    changban_zhangfei: {
        name: '长坂坡·张飞',
        env: '据水断桥：敌方每名角色每回合首张【杀】须弃 1 张牌，否则无效',
        squad: 'squad',
        victory: { kind: 'survive', rounds: 4, loseOnBroken: 3 },
        mods: t => ({ ...t, ambush: (t.ambush ?? 0) + 1 }),
    },
    // 乌巢：曹操奇袭要快（首轮加伤），袁绍只要拖住就有胜机
    wuchao_caocao: {
        name: '乌巢·曹操',
        env: '火烧乌巢：第 1 个己方轮次内我方伤害 +1；敌方先手',
        squad: 'squad',
        victory: KILL_VICTORY,
        enemyFirst: true,
        mods: t => ({ ...t, nightRaid: (t.nightRaid ?? 0) + 1 }),
    },
    wuchao_yuanshao: {
        name: '乌巢·袁绍',
        env: '守粮待援：我方全体体力上限 +1',
        squad: 'squad',
        victory: { kind: 'survive', rounds: 5, loseOnBroken: 3 },
        allyMaxHpBonus: 1,
    },
    // 定军山：黄忠居高临下斩将；夏侯渊分兵救火
    dingshan_huangzhong: {
        name: '定军山·黄忠',
        env: '居高临下：我方【杀】无距离限制；击破敌方体力上限最高的武将即胜',
        squad: 'squad',
        victory: { kind: 'decapitate', decapitate: 'highest', loseOnBroken: 3 },
        allySlashNoRange: true,
    },
    dingshan_xiahou: {
        name: '定军山·夏侯渊',
        env: '分兵救火：每个己方轮次结束时，手牌最多的我方角色分 1 张牌给手牌最少的队友',
        squad: 'squad',
        victory: KILL_VICTORY,
        shareHand: true,
    },
    // 夷陵：刘备靠连营续命，陆逊靠火攻扩大优势
    yiling_liubei: {
        name: '夷陵·刘备',
        env: '七百里连营：我方每名角色每场战斗首次阵亡时，改为保留 1 点体力留在场上',
        squad: 'squad',
        victory: KILL_VICTORY,
        lastStandSave: true,
    },
    yiling_luxun: {
        name: '夷陵·陆逊',
        env: '火攻：我方造成的火焰伤害 +1，并把目标横置',
        squad: 'squad',
        victory: KILL_VICTORY,
        fireBonus: 1,
    },
    // 下邳：曹操水淹围城，吕布偪仗飞将
    xiapi_caocao: {
        name: '下邳·曹操',
        env: '水淹下邳：每个己方轮次结束时，敌方全体随机弃 1 张手牌',
        squad: 'squad',
        victory: KILL_VICTORY,
        roundEndDiscard: 1,
    },
    xiapi_lvbu: {
        name: '下邳·吕布',
        env: '飞将：我方【杀】无距离限制，且每个己方轮次首张【杀】不能被【闪】响应',
        squad: 'squad',
        victory: KILL_VICTORY,
        allySlashNoRange: true,
        allyAvoidSlash: true,
    },
    // 界桥：麴义弩兵破骑，公孙瓒白马突阵
    jieqiao_quyi: {
        name: '界桥·麴义',
        env: '强弩伏盾：每个己方轮次首张【杀】不能被【闪】响应',
        squad: 'squad',
        victory: KILL_VICTORY,
        allyAvoidSlash: true,
    },
    jieqiao_gongsun: {
        name: '界桥·公孙瓒',
        env: '白马义从：我方【杀】无距离限制；第 1 个己方轮次我方伤害 +1',
        squad: 'squad',
        victory: KILL_VICTORY,
        allySlashNoRange: true,
        mods: t => ({ ...t, nightRaid: (t.nightRaid ?? 0) + 1 }),
    },
    // 潼关：马超铁骑冲阵，曹操渭南离间
    tongguan_machao: {
        name: '潼关·马超',
        env: '铁骑冲阵：我方【杀】无距离限制，命中后令目标下一回合不能使用【杀】',
        squad: 'squad',
        victory: KILL_VICTORY,
        allySlashNoRange: true,
        hitSilence: true,
    },
    tongguan_caocao: {
        name: '潼关·曹操',
        env: '渭南离间：每个己方轮次开始时，敌方手牌最多的角色随机弃 1 张牌',
        squad: 'squad',
        victory: KILL_VICTORY,
        roundStartDiscardMost: 1,
    },
    // 五丈原：孔明屯田久驻，司马懿坚壁反击
    wuzhang_kongming: {
        name: '五丈原·孔明',
        env: '屯田久驻：我方无人受伤的轮次结束时，全体摸 1 张牌',
        squad: 'squad',
        victory: KILL_VICTORY,
        calmRoundDraw: 1,
    },
    wuzhang_simayi: {
        name: '五丈原·司马懿',
        env: '坚守不出：我方角色受伤后对伤害来源造成 1 点伤害（每人每轮一次）',
        squad: 'squad',
        victory: KILL_VICTORY,
        damageReflect: 1,
    },
    // 石亭：陆逊断敌归路，曹休以十万之众压境
    shiting_luxun: {
        name: '石亭·陆逊',
        env: '断其归路：敌方角色阵亡后，我方全体摸 2 张牌',
        squad: 'squad',
        victory: KILL_VICTORY,
        killDraw: 2,
    },
    // 陈仓：孔明云梯强攻，郝昭孤城死守
    chencang_zhugeliang: {
        name: '陈仓·孔明',
        env: '云梯强攻：我方【杀】伤害 +1',
        squad: 'squad',
        victory: KILL_VICTORY,
        allySlashBonus: 1,
    },
    chencang_haozhao: {
        name: '陈仓·郝昭',
        env: '孤城死守：我方每名角色每场首次受到的伤害 -1',
        squad: 'squad',
        victory: { kind: 'survive', rounds: 4, loseOnBroken: 3 },
        firstDamageGuard: 1,
    },
    // 白狼山：张辽轻兵奇袭
    bailang_zhangliao: {
        name: '白狼山·张辽',
        env: '轻兵奇袭：开战先对随机一名敌方造成 1 点伤害；第 1 个己方轮次【杀】无距离限制',
        squad: 'squad',
        victory: KILL_VICTORY,
        openingStrike: 1,
        mods: t => ({ ...t, rapidMarch: true }),
    },
    // 东兴：丁奉雪中短兵，司马昭三路并进
    dongxing_dingfeng: {
        name: '东兴·丁奉',
        env: '雪中奋短兵：手牌不超过 2 张的我方角色，回合开始摸 2 张牌',
        squad: 'squad',
        victory: KILL_VICTORY,
        lowHandDraw: 2,
    },
    dongxing_simazhao: {
        name: '东兴·司马昭',
        env: '三路并进：敌方登场人数 +1',
        squad: 'squad',
        enemyCountBonus: 1,
        victory: KILL_VICTORY,
    },
    // 石亭：曹休一面受降一面被夹击，靠的是残兵死战而非援军
    shiting_caoxiu: {
        name: '石亭·曹休',
        env: '死里求生：我方角色体力不高于 2 点时，受到的伤害 -1',
        squad: 'squad',
        victory: { kind: 'survive', rounds: 4, loseOnBroken: 3 },
        lowHpGuard: 1,
    },
    // 濡须口：朱桓以五千守坞，曹仁分兵佯攻
    ruxukou_zhuhuan: {
        name: '濡须口·朱桓',
        env: '诱敌分兵：敌方登场 +1，但敌方全体体力上限 -1',
        squad: 'squad',
        enemyCountBonus: 1,
        victory: { kind: 'survive', rounds: 5, loseOnBroken: 3 },
        enemyMaxHpMinus: 1,
    },
    ruxukou_caoren: {
        name: '濡须口·曹仁',
        env: '声东击西：每个己方轮次开始时，敌方手牌最多者弃 1 张，我方手牌最少者摸 1 张',
        squad: 'squad',
        victory: KILL_VICTORY,
        roundStartDrain: true,
    },
    // 洮西：姜维乘胜追击，王经残卒死守狄道
    taoxi_jiangwei: {
        name: '洮西·姜维',
        env: '乘胜追击：我方击破一名敌方后，本回合我方【杀】不计次数',
        squad: 'squad',
        victory: KILL_VICTORY,
        killRampage: true,
    },
    taoxi_wangjing: {
        name: '洮西·王经',
        env: '残卒死战：我方角色阵亡时，其余我方角色各摸 2 张牌',
        squad: 'squad',
        victory: { kind: 'survive', rounds: 4, loseOnBroken: 3 },
        mods: t => ({ ...t, onAllyDownDraw: (t.onAllyDownDraw ?? 0) + 2 }),
    },
    // 段谷：邓艾预判进军路线，姜维孤军深入
    duangu_dengai: {
        name: '段谷·邓艾',
        env: '料敌先机：每个己方轮次开始时，查看敌方随机一人的手牌，并弃置其中一张【杀】',
        squad: 'squad',
        victory: KILL_VICTORY,
        scoutDiscard: true,
    },
    duangu_jiangwei: {
        name: '段谷·姜维',
        env: '孤军深入：单人上阵，每有一名队友未能上阵，【杀】伤害 +1',
        squad: 'solo',
        enemyCount: 3,
        victory: { kind: 'kill', loseOnBroken: 1 },
        lonelySlash: true,
    },
    // 兴势：王平多张旗帜据险，曹爽谷道转运不继
    xingshi_wangping: {
        name: '兴势·王平',
        env: '多张旗帜：我方全体手牌上限 +2；手牌数不少于体力值时，受到的伤害 -1',
        squad: 'squad',
        victory: { kind: 'survive', rounds: 5, loseOnBroken: 3 },
        bulwark: 1,
    },
    xingshi_caoshuang: {
        name: '兴势·曹爽',
        env: '谷道转运：每个己方轮次开始时，敌方随机一人弃 1 张装备牌；无装备则受到 1 点伤害',
        squad: 'squad',
        victory: KILL_VICTORY,
        breakSupply: true,
    },
    // 易京：公孙瓒筑高楼自固，袁绍掘地道焚楼
    yijing_gongsun: {
        name: '易京·公孙瓒',
        env: '高楼自固：我方全体体力上限 +1',
        squad: 'squad',
        victory: { kind: 'survive', rounds: 5, loseOnBroken: 3 },
        allyMaxHpBonus: 1,
    },
    // 晋灭吴：王濬楼船顺江而下
    jinguow_wangjun: {
        name: '晋灭吴·王濬',
        env: '楼船顺流：我方【杀】无距离限制；敌方每减员一人，我方全体摸 1 张牌',
        squad: 'squad',
        victory: KILL_VICTORY,
        allySlashNoRange: true,
        killDraw: 1,
    },
    // 讨董：曹操追击至荥阳，遭徐荣伏兵
    taodong_caocao: {
        name: '讨董·曹操',
        env: '伏兵突起：敌方全体开局横置',
        squad: 'squad',
        victory: { kind: 'survive', rounds: 4, loseOnBroken: 3 },
        enemyChained: true,
    },
    // 兖州：曹操仅余三城，吕布反复来攻
    yanzhou_caocao: {
        name: '兖州·曹操',
        env: '三城苦守：我方角色阵亡时，其余我方角色回复 1 点体力并摸 1 张牌',
        squad: 'squad',
        victory: { kind: 'survive', rounds: 5, loseOnBroken: 3 },
        mods: t => ({
            ...t,
            lastGaspHeal: (t.lastGaspHeal ?? 0) + 1,
            onAllyDownDraw: (t.onAllyDownDraw ?? 0) + 1,
        }),
    },
    yanzhou_lvbu: {
        name: '兖州·吕布',
        env: '濮阳反复：每个己方轮次首张【杀】不能被【闪】响应',
        squad: 'squad',
        victory: KILL_VICTORY,
        allyAvoidSlash: true,
    },
    sunce_jiangdong: {
        name: '平江东·孙策',
        env: '转斗千里：我方【杀】无距离限制；敌方每减员一人，我方全体摸 1 张牌',
        squad: 'squad',
        victory: KILL_VICTORY,
        allySlashNoRange: true,
        killDraw: 1,
    },
    yijing_yuanshao: {
        name: '易京·袁绍',
        env: '掘地焚楼：敌方防具失效',
        squad: 'squad',
        victory: KILL_VICTORY,
        mods: t => ({ ...t, ignoreEnemyArmor: true }),
    },
    guandu_caocao: {
        name: '官渡·曹操',
        env: '许攸夜投：开战敌方每人随机弃 1 张手牌',
        squad: 'squad',
        victory: KILL_VICTORY,
        mods: t => ({ ...t, preemptDiscard: (t.preemptDiscard ?? 0) + 1 }),
    },
    guandu_yuanshao: {
        name: '官渡·袁绍',
        env: '乌巢火起：敌方每名角色首次受到伤害时，该伤害 +1',
        squad: 'squad',
        victory: KILL_VICTORY,
        mods: t => ({ ...t, firstHitBonus: (t.firstHitBonus ?? 0) + 1 }),
    },
    cangting_caocao: {
        name: '仓亭·曹操',
        env: '诱敌深入：第 1 轮敌方不能使用【杀】',
        squad: 'squad',
        victory: KILL_VICTORY,
        mods: t => ({ ...t, holdFireRounds: (t.holdFireRounds ?? 0) + 1 }),
    },
    pingyang_zhongyao: {
        name: '平阳·钟繇',
        env: '关中援军：开场我方全体各摸 1 张牌；敌方先手',
        squad: 'squad',
        victory: { kind: 'survive', rounds: 4, loseOnBroken: 3 },
        enemyFirst: true,
        mods: t => ({ ...t, stockpile: (t.stockpile ?? 0) + 1 }),
    },
    bowang_liubei: {
        name: '博望坡·刘备',
        env: '烧屯伪退：敌方先手；第 1 轮敌方不能使用【杀】',
        squad: 'squad',
        victory: KILL_VICTORY,
        enemyFirst: true,
        mods: t => ({ ...t, holdFireRounds: (t.holdFireRounds ?? 0) + 1 }),
    },
    nanjun_zhouyu: {
        name: '南郡·周瑜',
        env: '中箭督战：我方角色受伤后，手牌最少者摸 1 张牌（每己方轮次一次）',
        squad: 'squad',
        victory: KILL_VICTORY,
        hurtDraw: 1,
    },
    yizhou_liubei: {
        name: '益州·刘备',
        env: '围成都：敌方全体体力上限 -1',
        squad: 'squad',
        victory: KILL_VICTORY,
        enemyMaxHpMinus: 1,
    },
    wancheng_sunquan: {
        name: '皖城·孙权',
        env: '拂晓先登：第 1 个己方轮次我方【杀】伤害 +1、无距离限制',
        squad: 'squad',
        victory: KILL_VICTORY,
        mods: t => ({ ...t, nightRaid: (t.nightRaid ?? 0) + 1, rapidMarch: true }),
    },
    hanzhong_liubei: {
        name: '汉中·刘备',
        env: '敛众据险：我方角色回合内未出【杀】，回合结束摸 1 张牌',
        squad: 'squad',
        victory: { kind: 'survive', rounds: 5, loseOnBroken: 3 },
        mods: t => ({ ...t, restraintDraw: (t.restraintDraw ?? 0) + 1 }),
    },
    xiangfan_guanyu: {
        name: '襄樊·关羽',
        env: '水淹七军：目标有防具时，我方造成的伤害 +1 并弃置其防具',
        squad: 'squad',
        victory: KILL_VICTORY,
        mods: t => ({ ...t, floodSeven: (t.floodSeven ?? 0) + 1 }),
    },
    xiangfan_caoren: {
        name: '襄樊·曹仁',
        env: '死守樊城：每个己方轮次开始时，我方手牌最少者摸 1 张牌',
        squad: 'squad',
        victory: { kind: 'survive', rounds: 4, loseOnBroken: 3 },
        mods: t => ({ ...t, bountyDraw: (t.bountyDraw ?? 0) + 1 }),
    },
    jingzhou_lvmeng: {
        name: '荆州·吕蒙',
        env: '白衣渡江：敌方初始手牌 -2',
        squad: 'squad',
        victory: KILL_VICTORY,
        mods: t => ({ ...t, enemyHandPenalty: (t.enemyHandPenalty ?? 0) + 2 }),
    },
    jingzhou_guanyu: {
        name: '荆州·关羽',
        env: '回救荆州：我方【杀】伤害 +1；每名我方角色每场首次阵亡保留 1 点体力',
        squad: 'squad',
        victory: KILL_VICTORY,
        allySlashBonus: 1,
        lastStandSave: true,
    },
    nanzhong_kongming: {
        name: '南中·诸葛亮',
        env: '七擒七纵：敌方每减员一人，我方全体回复 1 点体力',
        squad: 'squad',
        victory: KILL_VICTORY,
        mods: t => ({ ...t, onKillHeal: (t.onKillHeal ?? 0) + 1 }),
    },
    liaodong_simayi: {
        name: '辽东·司马懿',
        env: '雨夜合围：开战我方每人获得 1 张【闪】；敌方先手',
        squad: 'squad',
        victory: KILL_VICTORY,
        enemyFirst: true,
        mods: t => ({ ...t, dodgeGift: (t.dodgeGift ?? 0) + 1 }),
    },
    huainan_simazhao: {
        name: '淮南三叛·司马昭',
        env: '诸军合围：每个己方轮次开始时，敌方手牌最多者随机弃 2 张牌',
        squad: 'squad',
        victory: KILL_VICTORY,
        roundStartDiscardMost: 2,
    },
    huainan_zhugedan: {
        name: '淮南三叛·诸葛诞',
        env: '死守寿春：敌方登场 +1，但每名我方角色每场首次阵亡保留 1 点体力',
        squad: 'squad',
        enemyCountBonus: 1,
        victory: { kind: 'survive', rounds: 5, loseOnBroken: 3 },
        lastStandSave: true,
    },
    xincheng_zhugeke: {
        name: '新城·诸葛恪',
        env: '暑疫相持：敌方全体手牌上限 -1',
        squad: 'squad',
        victory: KILL_VICTORY,
        enemyHandLimitMinus: 1,
    },
    xincheng_zhangte: {
        name: '新城·张特',
        env: '诈降缓兵：我方角色受伤后，其下个回合开始回复 1 点体力',
        squad: 'squad',
        victory: { kind: 'survive', rounds: 5, loseOnBroken: 3 },
        mods: t => ({ ...t, campHeal: (t.campHeal ?? 0) + 1 }),
    },
    houhe_dengai: {
        name: '侯和·邓艾',
        env: '先据要地：开战先对随机一名敌方造成 2 点伤害',
        squad: 'squad',
        victory: KILL_VICTORY,
        openingStrike: 2,
    },
    houhe_jiangwei: {
        name: '侯和·姜维',
        env: '沓中屯田：每个己方轮次开始时，我方手牌最少者摸 1 张牌',
        squad: 'squad',
        victory: { kind: 'survive', rounds: 4, loseOnBroken: 3 },
        mods: t => ({ ...t, bountyDraw: (t.bountyDraw ?? 0) + 1 }),
    },
    weimieshu_dengai: {
        name: '魏灭蜀·邓艾',
        env: '偷渡阴平：开战先制 2 点伤害；我方【杀】无距离限制',
        squad: 'squad',
        victory: KILL_VICTORY,
        openingStrike: 2,
        allySlashNoRange: true,
    },
    weimieshu_jiangwei: {
        name: '魏灭蜀·姜维',
        env: '诈降钟会：我方角色阵亡时，对敌方全体各造成 1 点伤害',
        squad: 'squad',
        victory: KILL_VICTORY,
        mods: t => ({ ...t, deathBlast: (t.deathBlast ?? 0) + 1 }),
    },
    xiling_lukang: {
        name: '西陵·陆抗',
        env: '先破援军：敌方登场 +1；敌方每减员一人，我方全体摸 1 张牌',
        squad: 'squad',
        enemyCountBonus: 1,
        victory: KILL_VICTORY,
        killDraw: 1,
    },
    leiyu: {
        name: '雷狱',
        env: '雷云：判定牌全程公开；小乔【红颜】使自己的黑桃判定变红桃，司马懿【鬼才】为全队改判',
        squad: 'squad',
        enemyCount: 3,
        fixedEnemies: ['xiaoqiao', 'zhangjiao', 'simayi'],
        enemySkills: [['guojia_tiandu'], [], []],
        enemyTactics: ['雷鸣'],
        enemyEquip: ['bagua_add', 'silver_lion_add'],
        judgeReveal: true,
        victory: KILL_VICTORY,
    },
    tengjia: {
        name: '藤甲壁',
        env: '藤甲壁：敌方全体装备【藤甲】，普通【杀】无效、火焰伤害 +1；敌方以【南蛮入侵】为链，孟获【祸首】、祝融【巨象】交叉接牌，【以夷制夷】使南蛮伤害 +1',
        squad: 'squad',
        enemyCount: 3,
        fixedEnemies: ['menghuo_jie', 'zhurong_jie', 'zhurong_sp'],
        enemySkills: [
            ['zhurong_juxiang'],
            ['menghuo_jie_huoshou'],
            ['zhurong_juxiang'],
        ],
        enemyTactics: ['以夷制夷'],
        enemyEquip: ['vine_add', 'vine_add', 'vine_add'],
        enemyStartCards: [{ index: 0, key: 'nanman' }],
        enemyFirst: true,
        victory: KILL_VICTORY,
    },
    miaoshou: {
        name: '妙手回春',
        env: '妙手回春：敌方三人互为回血；每次敌方回复体力，回复者摸 1 张牌，我方随机一人受到 1 点伤害。华佗【青囊】、孙尚香【结姻】、刘备【仁德】形成回血链',
        squad: 'squad',
        enemyCount: 3,
        fixedEnemies: ['huatuo_jie', 'sunshangxiang_jie', 'liubei_jie'],
        enemySkills: [
            ['sunshangxiang_jie_jieyin'],
            [],
            ['huatuo_jie_qingnang'],
        ],
        enemyTactics: ['以血还血', '养精蓄锐'],
        enemyFirst: true,
        victory: KILL_VICTORY,
    },
    huozhou: {
        name: '连营火舟',
        env: '火舟相连：敌方全体开局横置，三人各持【朱雀羽扇】，可将普通【杀】转为火【杀】；【火烧连营】令火杀溅射，【连环计】让铁索额外摸牌。周瑜【诈降】、黄盖【英姿】、陆逊【连营】互相续火',
        squad: 'squad',
        enemyCount: 3,
        fixedEnemies: ['zhouyu', 'huanggai_jie', 'luxun_jie'],
        enemySkills: [
            ['huanggai_zhaxiang'],
            ['zhouyu_yingzi'],
            ['pangtong_lianhuan'],
        ],
        enemyTactics: ['火烧连营', '连环计'],
        enemyEquip: ['zhuque', 'zhuque', 'zhuque'],
        enemyStartCards: [
            { index: 0, key: 'huogong' },
            { index: 1, key: 'huosha' },
            { index: 2, key: 'tiesuo' },
        ],
        enemyChained: true,
        enemyChainedLabel: '火舟',
        enemyFirst: true,
        victory: KILL_VICTORY,
    },
    tieqi: {
        name: '夜袭铁骑',
        env: '月黑风高：敌方先手；首轮【杀】无距离限制且伤害 +1；手牌少于体力时伤害 +1。张辽【神速】、夏侯渊【缮甲】、曹纯【突袭】交叉成骑阵',
        squad: 'squad',
        enemyCount: 3,
        fixedEnemies: ['zhangliao', 'xiahouyuan_jie', 'caochun'],
        enemySkills: [
            ['xiahouyuan_jie_shensu'],
            ['caochun_shanjia'],
            ['zhangliao_jie_tuxi'],
        ],
        enemyTactics: ['夜袭', '兵贵神速', '轻兵疾进'],
        enemyEquip: ['qinggang', 'crossbow_add', 'qinggang'],
        enemyStartCards: [
            { index: 0, key: 'juedou' },
            { index: 1, key: 'cisha' },
            { index: 2, key: 'guohe' },
        ],
        enemyFirst: true,
        victory: KILL_VICTORY,
    },
    shuiyan: {
        name: '水淹七军',
        env: '秋水暴涨：我方主将开局【八卦阵】，但敌方【水淹七军】会冲毁防具并加伤；【背水一战】使敌方【杀】伤害 +1。关羽【武圣】、庞德【鞬出】负责破阵，于禁持【水淹七军】开局',
        squad: 'squad',
        enemyCount: 3,
        fixedEnemies: ['guanyu', 'yujin_mou', 'pangde'],
        enemySkills: [
            ['pangde_jianchu'],
            ['guanyu_wusheng'],
            [],
        ],
        enemyTactics: ['水淹七军', '背水一战'],
        allyArmorGift: 1,
        enemyStartCards: [
            { index: 0, key: 'shuiyan' },
            { index: 1, key: 'shuiyan' },
            { index: 2, key: 'juedou' },
        ],
        victory: KILL_VICTORY,
    },
    huchi: {
        name: '虎痴卫队',
        env: '虎卫环伺：许褚【裸衣】、典韦【强袭】、曹操【奸雄】互相喂牌；【勇冠三军】令【决斗】伤害 +1，开局【决斗】直接压阵；三把武器分别提供多目标、连射与破甲',
        squad: 'squad',
        enemyCount: 3,
        fixedEnemies: ['xuchu_jie', 'dianwei_jie', 'caocao_jie'],
        enemySkills: [
            ['dianwei_jie_qiangxi'],
            ['xuchu_jie_luoyi'],
            ['dianwei_jie_ninge'],
        ],
        enemyTactics: ['勇冠三军', '以杀止杀'],
        enemyEquip: ['fangtian', 'crossbow_add', 'qinggang'],
        enemyStartCards: [
            { index: 0, key: 'juedou' },
            { index: 1, key: 'juedou' },
            { index: 2, key: 'wuzhong' },
        ],
        enemyFirst: true,
        victory: KILL_VICTORY,
    },
}

/**
 * 各视角的敌对武将池：玩家扮演该视角时，敌人从这张表里取，
 * 不再借用本幕的 `campaign.pool`。缺少史实武将的战役用同阵营参战武将顶替。
 * 斗将（duel）不设：双方队列取自本幕战役池。
 */
export const CAMPAIGN_FOES: Partial<Record<SpecialCampaignId, string[]>> = {
    fiveGates: ['xiahoudun_jing', 'zhangliao', 'xuhuang_xing', 'lidian_jie', 'yuejin', 'caoren_mou'],
    hefei_sunquan: ['zhangliao', 'lidian_jie', 'yuejin', 'yujin_mou', 'xiahoudun_jing', 'manchong_jie'],
    hefei_zhangliao: ['sunquan', 'ganning', 'lingtong', 'chengpu', 'zhoutai', 'jiangqin'],
    chibi_lianjun: ['caocao', 'xuhuang_xing', 'yuejin', 'caoren_mou', 'zhangliao', 'xuchu_jie'],
    chibi_caocao: ['zhouyu', 'chengpu', 'huanggai', 'lusu_jie', 'guanyu', 'zhaoyun_jing'],
    jieting_shu: ['zhanghe_sp', 'simayi_jing', 'guohuai_jie', 'caoxiu_jie', 'manchong_jie', 'caorui'],
    jieting_wei: ['zhugeliang', 'wangping', 'zhaoyun_jing', 'masu_jie', 'weiyan', 'dengzhi'],
    caochuan_kongming: ['caocao', 'xuhuang_xing', 'yuejin', 'caoren_mou', 'zhangliao', 'xuchu_jie'],
    caochuan_caocao: ['zhouyu', 'chengpu', 'huanggai', 'lusu_jie', 'liubei', 'guanyu'],
    changban_zhaoyun: ['caocao', 'caochun', 'caoren_mou', 'yuejin', 'lidian_jie', 'xuchu_jie'],
    changban_zhangfei: ['caocao', 'caochun', 'caoren_mou', 'xuchu_jie', 'yuejin', 'lidian_jie'],
    wuchao_caocao: ['chunyuqiong_mou', 'jushou_jie', 'tianfeng_shi', 'guotu_jie', 'yanliangwenchou_jie', 'gaolan'],
    wuchao_yuanshao: ['caocao', 'xunyou', 'xunyu', 'xuchu_jie', 'yuejin', 'zhangliao'],
    dingshan_huangzhong: ['xiahouyuan', 'caocao', 'xuhuang_xing', 'guohuai_jie', 'zhanghe_sp', 'jiaxu'],
    dingshan_xiahou: ['zhaoyun_jing', 'huangzhong_jie', 'machao', 'weiyan', 'fazheng_jie', 'liubei'],
    yiling_liubei: ['luxun_jie', 'zhuran_jie', 'handang_jie', 'zhoutai', 'quancong', 'luotong'],
    yiling_luxun: ['liubei', 'zhaoyun_jing', 'weiyan', 'machao', 'huangquan', 'maliang'],
    xiapi_caocao: ['lvbu', 'chengong', 'chengong_sp', 'diaochan', 'zhangliao', 'gaoshun_jie'],
    xiapi_lvbu: ['caocao', 'yujin_mou', 'xiahoudun_jing', 'xuchu_jie', 'xunyu', 'yuejin'],
    jieqiao_quyi: ['zhaoyun_jing', 'liubei', 'guanyu', 'zhangfei', 'tianchou', 'qianzhao'],
    jieqiao_gongsun: ['quyi', 'yanliangwenchou_jie', 'gaolan', 'jushou_jie', 'tianfeng_shi', 'guotu_jie'],
    tongguan_machao: ['caocao', 'xuhuang_xing', 'xuchu_jie', 'jiaxu', 'zhanghe_jie', 'caoren_mou'],
    tongguan_caocao: ['machao_mou', 'machao_shan', 'machao_sp', 'pangde', 'madai', 'madai_xing'],
    wuzhang_kongming: ['simayi_jing', 'guohuai_jie', 'caorui', 'dengai', 'wangyi', 'chenqun'],
    wuzhang_simayi: ['zhugeliang', 'jiangwei', 'weiyan', 'wangping', 'madai', 'feiyi'],
    shiting_luxun: ['caoxiu_jie', 'simayi_jing', 'guohuai_jie', 'manchong_jie', 'wangji', 'caorui'],
    chencang_zhugeliang: ['haozhao', 'zhanghe_sp', 'simayi_jing', 'guohuai_jie', 'caoxiu_jie', 'caorui'],
    chencang_haozhao: ['zhugeliang', 'weiyan', 'wangping', 'jiangwei', 'madai', 'feiyi'],
    bailang_zhangliao: ['guotu_jie', 'tianfeng_shi', 'jushou_jie', 'yanliangwenchou_jie', 'chunyuqiong_mou', 'gaolan'],
    dongxing_dingfeng: ['wangji', 'wangji_jie', 'guanqiujian', 'zhongyu_zu', 'zhongyu', 'wenyang'],
    dongxing_simazhao: ['zhugeke', 'dingfeng', 'lukai', 'lukang', 'wuyan', 'quancong'],
    shiting_caoxiu: ['luxun_jie', 'quancong', 'zhoufang', 'zhuran_jie', 'handang_jie', 'lukai'],
    ruxukou_zhuhuan: ['caoren_mou', 'xuhuang_xing', 'manchong_jie', 'wangji', 'caoxiu_jie', 'simayi_jing'],
    ruxukou_caoren: ['zhuhuan', 'lukai', 'luotong', 'sunquan', 'quancong', 'zhuran_jie'],
    taoxi_jiangwei: ['dengai', 'chentai_zu', 'wangyi', 'zhongyu_zu', 'wangji', 'guohuai_jie'],
    taoxi_wangjing: ['jiangwei', 'zhangyi', 'zhangyi_sp', 'luoxian', 'qiaozhou', 'zhugezhan'],
    duangu_dengai: ['jiangwei', 'zhangyi', 'zhangyi_sp', 'zhugezhan', 'luoxian', 'qiaozhou'],
    duangu_jiangwei: ['dengai', 'chentai_zu', 'wangyi', 'zhongyu_zu', 'wangji', 'yanghu'],
    xingshi_wangping: ['caoshuang', 'caoshuang_mou', 'guohuai_jie', 'simayi_jing', 'wangji', 'wangyi'],
    xingshi_caoshuang: ['wangping', 'feiyi', 'jiangwan_jing', 'jiangwei', 'zhangyi', 'mazhong'],
    yijing_gongsun: ['yanliangwenchou_jie', 'chunyuqiong_mou', 'gaolan', 'jushou_jie', 'tianfeng_shi', 'guotu_jie'],
    jinguow_wangjun: ['wuyan', 'zhouchu', 'lukai', 'sunchen_shi', 'cenhun', 'lukang'],
    taodong_caocao: ['dongzhuo', 'lvbu', 'zhangliao', 'huaxiong_jie', 'lisu', 'jiaxu'],
    yanzhou_caocao: ['lvbu', 'chengong', 'chengong_sp', 'diaochan', 'zhangliao', 'gaoshun_jie'],
    yanzhou_lvbu: ['caocao', 'yujin_mou', 'xiahoudun_jing', 'xunyu', 'yuejin', 'lidian_jie'],
    sunce_jiangdong: ['taishici_jie', 'jiangqin', 'zhoutai', 'lvfan', 'zhuzhi_jie', 'zumao'],
    yijing_yuanshao: ['zhaoyun_jing', 'liubei', 'guanyu', 'zhangfei', 'tianchou', 'qianzhao'],
    guandu_caocao: ['yanliangwenchou_jie', 'chunyuqiong_mou', 'gaolan', 'jushou_jie', 'tianfeng_shi', 'guotu_jie'],
    guandu_yuanshao: ['caocao', 'xunyou', 'xunyu', 'xuchu_jie', 'yuejin', 'zhangliao'],
    cangting_caocao: ['tianfeng_shi', 'guotu_jie', 'jushou_jie', 'yanliangwenchou_jie', 'chunyuqiong_mou', 'gaolan'],
    pingyang_zhongyao: ['gaolan', 'yanliangwenchou_jie', 'guotu_jie', 'tianfeng_shi', 'jushou_jie', 'chunyuqiong_mou'],
    bowang_liubei: ['xiahoudun_jing', 'yujin_mou', 'lidian_jie', 'caoren_mou', 'yuejin', 'xuchu_jie'],
    nanjun_zhouyu: ['caoren_mou', 'xuhuang_xing', 'yuejin', 'lidian_jie', 'jiaxu', 'xuchu_jie'],
    yizhou_liubei: ['fazheng_jie', 'liyan', 'xujing', 'huangquan', 'mengda', 'zhangsong_jie'],
    wancheng_sunquan: ['zhangliao', 'lidian_jie', 'yuejin', 'yujin_mou', 'xiahoudun_jing', 'manchong_jie'],
    hanzhong_liubei: ['caocao', 'xiahouyuan', 'zhanghe_sp', 'xuhuang_xing', 'guohuai_jie', 'manchong_jie'],
    xiangfan_guanyu: ['caoren_mou', 'pangde', 'yujin_mou', 'xuhuang_xing', 'manchong_jie', 'zhanghe_jie'],
    xiangfan_caoren: ['guanyu', 'guanping_jie', 'zhoucang', 'mizhu', 'zhangfei', 'zhaoyun_jing'],
    jingzhou_lvmeng: ['guanyu', 'guanping_jie', 'zhoucang', 'mizhu', 'zhangfei', 'zhaoyun_jing'],
    jingzhou_guanyu: ['lvmeng_jie', 'luxun_jie', 'zhuran_jie', 'jiangqin', 'handang_jie', 'zhoutai'],
    nanzhong_kongming: ['menghuo_sp', 'zhurong_sp', 'zhurong_jie', 'shamoke', 'yanyan', 'mengda'],
    liaodong_simayi: ['gongsunyuan_jie', 'guotu_jie', 'tianfeng_shi', 'yanliangwenchou_jie', 'chunyuqiong_mou', 'quyi'],
    huainan_simazhao: ['wangling_zu', 'guanqiujian', 'zhongyu_zu', 'dingfeng', 'quancong', 'sunchen'],
    huainan_zhugedan: ['wangji', 'wangji_jie', 'zhonghui_zu', 'zhongyu_zu', 'chentai_zu', 'wenyang'],
    xincheng_zhugeke: ['wangji', 'wangji_jie', 'guanqiujian', 'zhongyu_zu', 'zhonghui_zu', 'chentai_zu'],
    xincheng_zhangte: ['zhugeke', 'quancong', 'dingfeng', 'zhuran_jie', 'lukai', 'lukang'],
    houhe_dengai: ['jiangwei', 'zhangyi', 'zhangyi_sp', 'zhugezhan', 'luoxian', 'qiaozhou'],
    houhe_jiangwei: ['dengai', 'zhonghui_zu', 'wangyi', 'zhongyu_zu', 'chentai_zu', 'zhonghui_jie'],
    weimieshu_dengai: ['jiangwei', 'zhangyi', 'zhangyi_sp', 'zhugezhan', 'luoxian', 'liushan_jie'],
    weimieshu_jiangwei: ['dengai', 'zhonghui_zu', 'wangyi', 'chentai_zu', 'zhongyu_zu', 'wenyang'],
    xiling_lukang: ['yanghu', 'duyu', 'wanghun_zu', 'zhanghua', 'yanghuiyu', 'wenyang'],
    leiyu: ['xiaoqiao', 'zhangjiao', 'simayi'],
    tengjia: ['menghuo_jie', 'zhurong_jie', 'zhurong_sp'],
    miaoshou: ['huatuo_jie', 'sunshangxiang_jie', 'liubei_jie'],
    huozhou: ['zhouyu', 'huanggai_jie', 'luxun_jie', 'lusu_jie', 'chengpu', 'ganning_jie'],
    tieqi: ['zhangliao', 'xiahouyuan_jie', 'caochun', 'caocao_jie', 'yuejin', 'lidian_jie'],
    shuiyan: ['guanyu', 'yujin_mou', 'pangde', 'caocao_jie', 'xuchu_jie', 'zhangliao'],
    huchi: ['xuchu_jie', 'dianwei_jie', 'caocao_jie', 'xiahoudun_jing', 'yuejin', 'zhangliao'],
}

export const SPECIAL_CAMPAIGN_NAMES = Object.fromEntries(
    Object.entries(SPECIAL_CAMPAIGNS).map(([id, def]) => [id, def.name]),
) as Record<SpecialCampaignId, string>

export const SPECIAL_CAMPAIGN_ORDER: SpecialCampaignId[] = [
    'fiveGates', 'duel',
    'hefei_sunquan', 'hefei_zhangliao',
    'chibi_lianjun', 'chibi_caocao',
    'jieting_shu', 'jieting_wei',
    'caochuan_kongming', 'caochuan_caocao',
    'changban_zhaoyun', 'changban_zhangfei',
    'wuchao_caocao', 'wuchao_yuanshao',
    'dingshan_huangzhong', 'dingshan_xiahou',
    'yiling_liubei', 'yiling_luxun',
    'xiapi_caocao', 'xiapi_lvbu',
    'jieqiao_quyi', 'jieqiao_gongsun',
    'tongguan_machao', 'tongguan_caocao',
    'wuzhang_kongming', 'wuzhang_simayi',
    'shiting_luxun',
    'chencang_zhugeliang', 'chencang_haozhao',
    'bailang_zhangliao',
    'dongxing_dingfeng', 'dongxing_simazhao',
    'shiting_caoxiu',
    'ruxukou_zhuhuan', 'ruxukou_caoren',
    'taoxi_jiangwei', 'taoxi_wangjing',
    'duangu_dengai', 'duangu_jiangwei',
    'xingshi_wangping', 'xingshi_caoshuang',
    'yijing_gongsun',
    'jinguow_wangjun',
    'taodong_caocao',
    'yanzhou_caocao', 'yanzhou_lvbu',
    'sunce_jiangdong',
    'yijing_yuanshao',
    'guandu_caocao', 'guandu_yuanshao',
    'cangting_caocao',
    'pingyang_zhongyao',
    'bowang_liubei',
    'nanjun_zhouyu',
    'yizhou_liubei',
    'wancheng_sunquan',
    'hanzhong_liubei',
    'xiangfan_guanyu', 'xiangfan_caoren',
    'jingzhou_lvmeng', 'jingzhou_guanyu',
    'nanzhong_kongming',
    'liaodong_simayi',
    'huainan_simazhao', 'huainan_zhugedan',
    'xincheng_zhugeke', 'xincheng_zhangte',
    'houhe_dengai', 'houhe_jiangwei',
    'weimieshu_dengai', 'weimieshu_jiangwei',
    'xiling_lukang',
    'leiyu',
    'tengjia',
    'miaoshou',
    'huozhou',
    'tieqi',
    'shuiyan',
    'huchi',
]

/** 一半的精英节点仍是普通精英，另一半换成特殊战役 */
export function specialEliteFor(run: RunState, node: MapNode): SpecialCampaignId | undefined {
    if (node.kind !== 'elite') return undefined
    const key = String(node.id)
    let hash = run.seed + run.act * 31
    for (const ch of key) hash = (hash + ch.charCodeAt(0)) % 9973
    if (hash % 2 === 0) return undefined
    // 第二个哈希决定具体打哪一场；同一节点必须稳定
    let pick = Math.floor(hash / 2)
    for (const ch of key) pick = (pick * 7 + ch.charCodeAt(0)) % 9973
    return SPECIAL_CAMPAIGN_ORDER[pick % SPECIAL_CAMPAIGN_ORDER.length]
}

/** 建局时的玩家选择（单人战役指定上阵者） */
export interface BattleSetupOptions {
    soloHero?: string
}

/** 敌人配置：普通战斗取弱池，精英 / 首领取战役池；人数至少 2，避免前期全是单挑 */
export function battleSpecFor(run: RunState, node: MapNode, opts: BattleSetupOptions = {}): BattleSpec {
    const mods = difficultyModifiers(run.difficulty)
    const campaign = campaignFor(run)
    const boss = node.kind === 'boss'
    const count = Math.min(3, Math.max(2, run.roster.length))
    const enemyCount = boss && campaign.bossAlone ? 1 : count
    const normal = node.kind === 'battle'
    const actScale = ACT_BATTLE_SCALE[run.act] ?? ACT_BATTLE_SCALE[1]
    const base = normal
        ? weakEnemyIds(count, run.act)
        : boss
            ? [campaign.boss, ...shuffleInPlace([...campaign.pool])]
            : shuffleInPlace([...campaign.pool])
    let enemies = fillFromPool(base, enemyCount)
    if (boss && enemies.length > 0) enemies[0] = existing(campaign.boss) ? campaign.boss : enemies[0]

    // 精英特殊战役（§10 战役池）
    const specialCampaign = specialEliteFor(run, node)
    let waves: string[] | undefined
    let soloHero: string | undefined
    let soloPool: string[] | undefined
    let enemyChained = false
    let enemyChainedLabel: string | undefined
    let enemyFirst = false
    let allyArmorGift = 0
    let enemyHandLimitMinus = 0
    let enemySlashDraw = 0
    let allyMaxHpBonus = 0
    let allyChain = false
    let allySlashNoRange = false
    let allyAvoidSlash = false
    let lastStandSave = false
    let fireBonus = 0
    let roundEndDiscard = 0
    let shareHand = false
    let hitSilence = false
    let roundStartDiscardMost = 0
    let calmRoundDraw = 0
    let damageReflect = 0
    let killDraw = 0
    let lowHandDraw = 0
    let allySlashBonus = 0
    let firstDamageGuard = 0
    let openingStrike = 0
    let hurtDraw = 0
    let lowHpGuard = 0
    let enemyMaxHpMinus = 0
    let roundStartDrain = false
    let killRampage = false
    let scoutDiscard = false
    let bulwark = 0
    let breakSupply = false
    let lonelySlash = 0
    let env: string | undefined = boss ? campaign.env : undefined
    let victory = boss ? campaign.bossVictory : KILL_VICTORY
    let rest = campaign.rest
    let label = normal ? '普通战斗' : boss ? campaign.name : `精英·${campaign.name}`
    let tactic = tacticEffects(run.tactics, run.gold)
    let startHpOverride: number[] | undefined
    let specialNpcId: string | undefined
    // 敌方战法：战役首领自带 + 战役配置 + 难度 4 的额外一条 + 普通战斗的幕次加成
    const enemyTactics: string[] = boss ? [...(campaign.bossTactics ?? [])] : []
    if (normal && actScale.tactics > 0) {
        const pool = Object.keys(ENEMY_TACTICS).filter(l => !enemyTactics.includes(l))
        for (let i = 0; i < actScale.tactics && pool.length > 0; i++) {
            enemyTactics.push(pool.splice(randomInt(pool.length), 1)[0])
        }
    }
    const enemyEquip: { index: number; card: Card }[] = []
    const enemyStartCards: { index: number; card: Card }[] = []
    let enemySkills: string[][] = []
    let judgeReveal = false
    let phaseShift: PhaseShiftSpec | undefined = boss ? campaign.bossPhase : undefined
    if (boss) {
        for (const [i, key] of (campaign.bossEquip ?? []).entries()) {
            const card = makeConsumableCard(key)
            if (card) enemyEquip.push({ index: i, card })
        }
    }
    if (specialCampaign) {
        const def = SPECIAL_CAMPAIGNS[specialCampaign]
        // 战役专属敌人池；未配置时回落到本幕战役池（斗将）
        const foePool = CAMPAIGN_FOES[specialCampaign] ?? [...campaign.pool]
        const guards = def.fixedEnemies
            ? def.fixedEnemies.filter(existing)
            : fillFromPool(shuffleInPlace([...foePool]), 8)
        label = `精英·${def.name}`
        rest = def.rest ?? false
        victory = def.victory
        env = def.env
        enemyFirst = def.enemyFirst ?? false
        enemyChained = def.enemyChained ?? false
        enemyChainedLabel = def.enemyChainedLabel
        allyArmorGift = def.allyArmorGift ?? 0
        enemyHandLimitMinus = def.enemyHandLimitMinus ?? 0
        enemySlashDraw = def.enemySlashDraw ?? 0
        allyMaxHpBonus = def.allyMaxHpBonus ?? 0
        allyChain = def.allyChain ?? false
        allySlashNoRange = def.allySlashNoRange ?? false
        allyAvoidSlash = def.allyAvoidSlash ?? false
        lastStandSave = def.lastStandSave ?? false
        fireBonus = def.fireBonus ?? 0
        roundEndDiscard = def.roundEndDiscard ?? 0
        shareHand = def.shareHand ?? false
        hitSilence = def.hitSilence ?? false
        roundStartDiscardMost = def.roundStartDiscardMost ?? 0
        calmRoundDraw = def.calmRoundDraw ?? 0
        damageReflect = def.damageReflect ?? 0
        killDraw = def.killDraw ?? 0
        lowHandDraw = def.lowHandDraw ?? 0
        allySlashBonus = def.allySlashBonus ?? 0
        firstDamageGuard = def.firstDamageGuard ?? 0
        openingStrike = def.openingStrike ?? 0
        hurtDraw = def.hurtDraw ?? 0
        lowHpGuard = def.lowHpGuard ?? 0
        enemyMaxHpMinus = def.enemyMaxHpMinus ?? 0
        roundStartDrain = def.roundStartDrain ?? false
        killRampage = def.killRampage ?? false
        scoutDiscard = def.scoutDiscard ?? false
        bulwark = def.bulwark ?? 0
        breakSupply = def.breakSupply ?? false
        // 孤军深入：上阵 1 人，队伍里剩下的每名队友换 1 点【杀】伤害
        if (def.lonelySlash) lonelySlash = Math.max(0, run.roster.length - 1)
        specialNpcId = def.npcId
        enemies = guards.slice(0, (def.enemyCount ?? count) + (def.enemyCountBonus ?? 0))
        if (def.squad === 'solo' && specialCampaign !== 'duel') {
            // 单人战役由玩家指定上阵者，缺省用主将
            soloPool = [...run.roster]
            soloHero = opts.soloHero && soloPool.includes(opts.soloHero) ? opts.soloHero : run.roster[0]
        }
        if (def.waveCount) waves = guards.slice(1, 1 + def.waveCount)
        if (def.mods) tactic = def.mods(tactic)
        if (def.phaseShift) phaseShift = def.phaseShift
        for (const [i, key] of (def.enemyEquip ?? []).entries()) {
            const card = makeConsumableCard(key)
            if (card) enemyEquip.push({ index: i, card })
        }
        enemySkills = [...(def.enemySkills ?? [])]
        judgeReveal = def.judgeReveal ?? false
        for (const { index, key } of def.enemyStartCards ?? []) {
            const card = makeConsumableCard(key)
            if (card) enemyStartCards.push({ index, card })
        }

        if (specialCampaign === 'duel') {
            // 斗将：双方各派一人 1v1，胜者留场，直到一方队列打空
            // 敌方队列先剔掉我方上阵者：斗将按队列逐个配对，同名会变成自己打自己
            enemies = dedupeEnemiesAgainst(guards.slice(0, 3), run.roster)
            run.duel ??= createDuel(run, enemies)
            const pair = nextDuelBattle(run.duel)
            if (pair) {
                enemies = [pair.coolId]
                soloHero = pair.allyId
                startHpOverride = [pair.allyHp]
            }
        }
    }

    // 难度 4：精英 / 首领额外获得一条随机战法（从敌方可结算的战法池抽）
    if (specialCampaign) enemyTactics.push(...SPECIAL_CAMPAIGNS[specialCampaign].enemyTactics ?? [])
    if (mods.eliteBossExtraTactic && (boss || node.kind === 'elite')) {
        const pool = Object.keys(ENEMY_TACTICS).filter(l => !enemyTactics.includes(l))
        if (pool.length > 0) enemyTactics.push(pool[randomInt(pool.length)])
    }

    const npcId = specialNpcId && !run.roster.includes(specialNpcId)
        ? specialNpcId
        : boss && campaign.npcId && !run.roster.includes(campaign.npcId) ? campaign.npcId : undefined

    const equip = consumableFor(run.equipment)
    const hand = consumableFor(run.extraHand)
    const equipCard = equip ? makeConsumableCard(equip.key) : undefined
    const handCard = hand ? makeConsumableCard(hand.key) : undefined
    // 过五关斩六将只派 soloHero 上场；其余战役整队入场
    const deploy = soloHero ? [soloHero] : [...run.roster]
    // 敌方阵容不与我方上阵 / 战役 NPC 重复（同一个武将在双方会引出互激死循环）。
    // 特殊战役的固定敌人按下标对齐 `enemySkills` / `enemyEquip`，这里不替换：
    // 既定口径是「战役允许同名武将」，招募池也不为此排除任何武将。
    const allyLineup = npcId ? [...deploy, npcId] : [...deploy]
    const enemyLineup = specialCampaign ? enemies : dedupeEnemiesAgainst(enemies, allyLineup)

    return {
        enemies: enemyLineup,
        boss,
        leaderId: boss && existing(campaign.boss) && enemyLineup.includes(campaign.boss) ? campaign.boss : undefined,
        extraMaxHp: mods.enemyExtraMaxHp + (normal ? actScale.maxHp : 0),
        extraHand: mods.enemyExtraHand + (normal ? actScale.startHand : 0),
        extraDraw: mods.enemyExtraDraw,
        rest,
        victory,
        npcId,
        startHp: startHpOverride ?? deploy.map(id => run.teamHp[id] ?? startingHpOf(run, id)),
        maxHp: deploy.map(id => maxHpOf(run, id)),
        skills: deploy.map(id => (run.generalSkills[id] ?? []).filter(s =>
            !(run.sealed && run.sealed.generalId === id && run.sealed.skillId === s))),
        equip: equipCard ? [{ index: 0, card: equipCard }] : [],
        extraHandCards: handCard ? [{ index: 0, card: handCard }] : [],
        tactic,
        publicDeck: deckBrief(run.deck),
        allyTacticDetails: run.tactics.map(label => {
            const def = TACTICS.find(t => t.label === label)
            return {
                label,
                description: def?.desc ?? '',
                category: def?.category ?? '未分类',
                rarity: def?.rarity,
            }
        }),
        campaignId: specialCampaign,
        waves,
        soloHero,
        enemyChained,
        enemyChainedLabel,
        enemyFirst,
        allyArmorGift,
        enemyHandLimitMinus,
        enemySlashDraw,
        allyMaxHpBonus,
        allyChain,
        allySlashNoRange,
        allyAvoidSlash,
        lastStandSave,
        fireBonus,
        roundEndDiscard,
        shareHand,
        hitSilence,
        roundStartDiscardMost,
        calmRoundDraw,
        damageReflect,
        killDraw,
        lowHandDraw,
        allySlashBonus,
        firstDamageGuard,
        openingStrike,
        hurtDraw,
        lowHpGuard,
        enemyMaxHpMinus,
        roundStartDrain,
        killRampage,
        scoutDiscard,
        bulwark,
        breakSupply,
        lonelySlash,
        env,
        soloPool,
        deploy: soloHero ? deploy : undefined,
        enemyTactics,
        enemySkills: enemySkills.length > 0 ? enemySkills : undefined,
        judgeReveal: judgeReveal || undefined,
        enemyStartCards: enemyStartCards.length > 0 ? enemyStartCards : undefined,
        enemyEquip: enemyEquip.length > 0 ? enemyEquip : undefined,
        phaseShift,
        label,
    }
}

/** 进入节点：战斗返回敌方配置，其余节点当场结算 */
export function enterNode(run: RunState, nodeId: string): NodeResolution {
    const node = nodeById(run.actMap, nodeId)
    if (!node) return { kind: 'resolved', text: '节点不存在' }
    if (!nextChoices(run).some(n => n.id === nodeId)) return { kind: 'resolved', text: '不能跳到这个节点' }
    run.current = nodeId
    run.nodesCleared++

    switch (node.kind) {
        case 'battle':
        case 'elite':
            return { kind: 'battle', spec: battleSpecFor(run, node) }
        case 'boss': {
            // 难度 6：首领战前由玩家选一个技能封印至战斗结束
            if (difficultyModifiers(run.difficulty).sealOneSkill && !run.sealed) {
                const options = sealOptions(run)
                if (options.length > 0) {
                    if (run.interactive) {
                        run.pending = { kind: 'seal', label: '难度 6：选择封印一个技能（本场不可用）', options }
                        run.pendingBattle = node.id
                        return { kind: 'resolved', text: '等待选择要封印的技能' }
                    }
                    run.sealed = { generalId: options[0].generalId, skillId: options[0].skillId }
                    run.log.push(`难度 6：【${options[0].generalName}】的技能【${options[0].skillName}】被封印`)
                }
            }
            return { kind: 'battle', spec: battleSpecFor(run, node) }
        }
        case 'chest': {
            return { kind: 'resolved', text: `宝箱：${grantTacticReward(run, '宝箱：战法三选一')}` }
        }
        case 'camp': {
            if (run.interactive) {
                run.pending = { kind: 'camp', label: '营地：回复体力 或 两次牌堆精简', options: ['heal', 'remove'] }
                return { kind: 'resolved', text: '营地：等待二选一' }
            }
            const healed = campHeal(run, 2)
            if (healed) return { kind: 'resolved', text: `营地：${healed}` }
            return { kind: 'resolved', text: `营地：${campRemove(run)}；${campRemove(run)}` }
        }
        case 'shop': {
            run.shopBought = []
            run.shopRefresh = 0
            run.shopOffer = undefined
            if (run.interactive) {
                run.pending = { kind: 'shop', label: '商店：选择要买的商品', items: shopStock(run) }
                return { kind: 'resolved', text: '商店：等待购买' }
            }
            const bought = buyBest(run)
            return { kind: 'resolved', text: `商店：${bought}` }
        }
        case 'event': {
            return { kind: 'resolved', text: `事件：${resolveEvent(run)}` }
        }
        default:
            return { kind: 'resolved', text: '未实现的节点类型' }
    }
}

/**
 * 招募：有空余上阵名额就直接上阵，满员才进入预备席。
 * `rare` 决定抽哪张池：普通招募走 2013 经典 / 平衡 / 平衡扩展，稀有招募走乱斗池。
 */
function recruit(run: RunState, preferred?: string, rare = false): string {
    const taken = new Set([...run.roster, ...run.bench])
    const pool = rare ? rareRecruitPoolIds() : normalRecruitPoolIds()
    const candidates = [
        ...(preferred && pool.includes(preferred) ? [preferred] : []),
        ...pool,
    ].filter(id => existing(id) && !taken.has(id))
    if (candidates.length === 0) return '没有可招募的武将'
    const picked = candidates[0]
    const name = getGeneralById(picked)?.name ?? picked
    if (run.roster.length < run.maxSlots) {
        run.roster.push(picked)
        run.teamHp[picked] = Math.min(maxHpOf(run, picked), startingHpOf(run, picked))
        run.log.push(`招募【${name}】直接上阵（上阵 ${run.roster.length}/${run.maxSlots}）`)
        return `招募【${name}】，直接上阵`
    }
    run.bench.push(picked)
    run.log.push(`招募【${name}】进入预备席（上阵 ${run.roster.length}/${run.maxSlots}）`)
    return `招募【${name}】，进入预备席`
}

/**
 * 调整己方行动顺序：1 号位固定为主将，其余上阵武将可与相邻席位交换。
 * 返回空字符串表示已经到头，界面据此禁用按钮。
 */
export function moveRosterOrder(run: RunState, generalId: string, delta: number): string {
    const from = run.roster.indexOf(generalId)
    if (from < 0) return '这名武将不在上阵名单里'
    if (from === 0) return '主将固定在 1 号位，不能调整'
    const to = from + delta
    if (to <= 0 || to >= run.roster.length) return ''
    const other = run.roster[to]
    run.roster[to] = generalId
    run.roster[from] = other
    const name = getGeneralById(generalId)?.name ?? generalId
    const otherName = getGeneralById(other)?.name ?? other
    const text = `行动顺序：${name} 与 ${otherName} 交换席位`
    run.log.push(text)
    return text
}

/**
 * 预备席上阵：有名额就直接上阵；满员时必须指定一名武将下场（主将除外）。
 * 下场的武将回到预备席，体力与技能随人保留，整局仍可再换回来。
 */
export function deployFromBench(run: RunState, generalId: string, replaceId?: string): string {
    const at = run.bench.indexOf(generalId)
    if (at < 0) return '预备席里没有这个武将'
    const name = getGeneralById(generalId)?.name ?? generalId
    if (run.roster.includes(generalId)) return `【${name}】已经上阵`
    if (run.roster.length < run.maxSlots) {
        run.bench.splice(at, 1)
        run.roster.push(generalId)
        run.teamHp[generalId] = Math.min(maxHpOf(run, generalId),
            run.teamHp[generalId] ?? startingHpOf(run, generalId))
        run.log.push(`【${name}】上阵（${run.roster.length}/${run.maxSlots}）`)
        return `【${name}】上阵（${run.roster.length}/${run.maxSlots}）`
    }
    if (!replaceId) return '上阵名额已满，先选一名武将下场'
    const idx = run.roster.indexOf(replaceId)
    if (idx < 0) return '要下场的武将不在阵中'
    if (idx === 0) return '主将不能下场'
    const out = run.roster[idx]
    const benchSkills = run.generalSkills[out] ?? []
    for (const skillId of benchSkills) {
        if (!run.skillPackage.includes(skillId)) run.skillPackage.push(skillId)
    }
    if (benchSkills.length > 0) {
        run.log.push(`【${getGeneralById(out)?.name ?? out}】下场，${benchSkills.map(skillLabel).join('、')}回到包裹`)
    }
    delete run.generalSkills[out]
    run.roster[idx] = generalId
    run.bench.splice(at, 1)
    run.bench.push(out)
    run.teamHp[generalId] = Math.min(maxHpOf(run, generalId),
        run.teamHp[generalId] ?? startingHpOf(run, generalId))
    const outName = getGeneralById(out)?.name ?? out
    run.log.push(`【${name}】上阵替换【${outName}】，${outName}回到预备席`)
    return `【${name}】上阵，${outName}回到预备席`
}

export function removeCheapest(run: RunState): string {
    const target = run.deck[0]
    if (!target) return '牌堆为空'
    const res = removeFromDeck(run.deck, target.id)
    run.log.push(res.ok ? `删牌：牌堆剩 ${run.deck.length} 张` : `删牌失败：${res.error}`)
    return res.ok ? `删掉一张${target.name}，牌堆剩 ${run.deck.length} 张` : (res.error ?? '删牌失败')
}

/** 营地回复：全队回 2 点，不超上限；无人受伤时不回血 */
export function campHeal(run: RunState, amount = 2): string {
    let changed = false
    const names: string[] = []
    for (const id of run.roster) {
        const cur = run.teamHp[id] ?? startingHpOf(run, id)
        const max = maxHpOf(run, id)
        if (cur >= max) continue
        run.teamHp[id] = Math.min(max, cur + amount)
        changed = true
        names.push(`${getGeneralById(id)?.name ?? id} ${run.teamHp[id]}/${max}`)
    }
    if (!changed) return ''
    run.log.push(`营地回血：${names.join('、')}`)
    return `回复体力：${names.join('、')}`
}

/** 营地 / 商店的删牌选项（非交互路径用） */
export function campRemove(run: RunState): string {
    return `牌堆精简：${removeCheapest(run)}`
}

// ── 技能 ──

/** 技能池：将池里真实存在的技能，排除已携带与同名重复 */
export function skillRarityOf(skillId: string): 'common' | 'rare' {
    const def = getSkillDefById(skillId)
    if (!def) return 'common'
    if (def.rarity) return def.rarity
    return def.type === SkillType.LIMITED || def.type === SkillType.AWAKENED ? 'rare' : 'common'
}

export function skillPool(run: RunState, rarity?: 'common' | 'rare'): string[] {
    const owned = new Set(Object.values(run.generalSkills).flat())
    const ids: string[] = []
    for (const def of GENERALS) {
        for (const skill of def.skills ?? []) {
            if (owned.has(skill.id)) continue
            if (rarity && skillRarityOf(skill.id) !== rarity) continue
            if (ids.includes(skill.id)) continue
            ids.push(skill.id)
        }
    }
    return ids
}

/** 首领战后的技能三选一 */
export function ensureSkillChoices(run: RunState): string[] {
    if (run.skillChoices && run.skillChoices.length > 0) return run.skillChoices
    setRandomSeed(run.seed + run.act * 977 + run.battlesWon)
    const pool = skillPool(run)
    run.skillChoices = shuffleInPlace([...pool]).slice(0, 3)
    return run.skillChoices
}

/** 选择技能：默认给主将，也可指定武将；每名武将最多 2 个 */
export function chooseSkill(run: RunState, index: number, generalIndex = 0): string {
    const choices = run.skillChoices ?? ensureSkillChoices(run)
    const skillId = choices[index]
    if (!skillId) return '没有这个选项'
    const target = run.roster[generalIndex]
    if (!target) return '没有这个武将'
    const list = run.generalSkills[target] ?? []
    if (list.length >= MAX_SKILLS_PER_GENERAL) {
        return `【${getGeneralById(target)?.name ?? target}】的技能槽已满（${MAX_SKILLS_PER_GENERAL}）`
    }
    list.push(skillId)
    run.generalSkills[target] = list
    run.skillChoices = null
    const text = `【${getGeneralById(target)?.name ?? target}】获得技能【${skillLabel(skillId)}】`
    run.log.push(text)
    return text
}

/** 把包裹里的技能装配给指定武将；槽位已满或同名技能已携带时拒绝 */
export function attachSkillFromPackage(run: RunState, skillId: string, generalIndex: number): string {
    const at = run.skillPackage.indexOf(skillId)
    if (at < 0) return '包裹里没有这个技能'
    const target = run.roster[generalIndex]
    if (!target) return '没有这个武将'
    const list = run.generalSkills[target] ?? []
    if (list.length >= MAX_SKILLS_PER_GENERAL) {
        return `【${getGeneralById(target)?.name ?? target}】的技能槽已满（${MAX_SKILLS_PER_GENERAL}）`
    }
    if (list.includes(skillId)) return '该武将已携带同名技能'
    list.push(skillId)
    run.generalSkills[target] = list
    run.skillPackage.splice(at, 1)
    const text = `【${getGeneralById(target)?.name ?? target}】装上包裹中的【${skillLabel(skillId)}】`
    run.log.push(text)
    return text
}

/** 难度 6 可选的封印目标：每名武将已携带的技能 */
export interface SealOption {
    generalId: string
    generalName: string
    skillId: string
    skillName: string
}

export function sealOptions(run: RunState): SealOption[] {
    const out: SealOption[] = []
    for (const id of run.roster) {
        for (const skillId of run.generalSkills[id] ?? []) {
            out.push({
                generalId: id,
                generalName: getGeneralById(id)?.name ?? id,
                skillId,
                skillName: skillLabel(skillId),
            })
        }
    }
    return out
}

/** 把包裹里的技能装给第一个有空位的武将；全满时返回提示 */
export function attachSkillToAny(run: RunState, skillId: string): string {
    if (!run.skillPackage.includes(skillId)) return '包裹里没有这个技能'
    for (let i = 0; i < run.roster.length; i++) {
        const id = run.roster[i]
        const list = run.generalSkills[id] ?? []
        if (list.length >= MAX_SKILLS_PER_GENERAL || list.includes(skillId)) continue
        return attachSkillFromPackage(run, skillId, i)
    }
    return '所有武将的技能槽都已满'
}

// ── 战法 ──

/** 战法抽取的输入：只取加权真正用到的字段，便于单测不建整局 */
export interface TacticDraftContext {
    bias: TacticBias
    /** 已拥有的战法 label */
    tactics: string[]
    /** 队伍当前体力 / 上限（0–1） */
    teamHpRatio: number
    gold: number
    deckSize: number
    act: number
}

export function tacticCategoryOf(label: string): TacticCategory | undefined {
    return TACTICS.find(t => t.label === label)?.category
}

/** 构筑短板与流派倾向合成一条权重；数值只影响抽取概率，不改战法本身 */
export function tacticDraftWeight(ctx: TacticDraftContext, tactic: Tactic): number {
    const owned = ctx.tactics.filter(label => tacticCategoryOf(label) === tactic.category).length
    let weight = 1
    if (ctx.bias === tactic.category) weight *= 3
    // 短板：这一类还没拿到时优先补，堆到第 3 个开始明显降权
    if (owned === 0) weight *= 1.35
    else weight *= Math.max(0.55, 1 - 0.12 * owned)
    if (ctx.teamHpRatio < 0.55 && (tactic.category === '防御' || tactic.category === '续航')) weight *= 1.4
    if (ctx.teamHpRatio < 0.35 && tactic.category === '防御') weight *= 1.3
    if (ctx.gold < 80 && tactic.category === '经济') weight *= 1.5
    if (ctx.deckSize > 56 && tactic.category === '牌堆') weight *= 1.35
    if (ctx.act >= 2
        && ctx.tactics.filter(label => tacticCategoryOf(label) === '输出').length === 0
        && tactic.category === '输出') weight *= 1.4
    if (ctx.bias === '均衡' && owned === 0) weight *= 1.1
    // 稀有战法更强，出现率压低；普通战法承担流派骨架
    if (tactic.rarity === 'rare') weight *= 0.7
    return weight
}

export function tacticDraftContext(run: RunState): TacticDraftContext {
    const maxTotal = run.roster.reduce((sum, id) => sum + maxHpOf(run, id), 0)
    const curTotal = run.roster.reduce((sum, id) => sum + (run.teamHp[id] ?? maxHpOf(run, id)), 0)
    return {
        bias: run.tacticBias ?? '均衡',
        tactics: run.tactics,
        teamHpRatio: maxTotal > 0 ? curTotal / maxTotal : 1,
        gold: run.gold,
        deckSize: run.deck.length,
        act: run.act,
    }
}

/** 按权重抽一条；pool 必须非空。bias 可覆盖本局倾向（初始战法三选一用均衡） */
function pickWeightedTactic(run: RunState, pool: Tactic[], bias?: TacticBias): Tactic {
    const ctx = { ...tacticDraftContext(run), bias: bias ?? run.tacticBias ?? '均衡' }
    const weights = pool.map(t => tacticDraftWeight(ctx, t))
    const total = weights.reduce((a, b) => a + b, 0)
    let roll = (randomInt(1_000_000) / 1_000_000) * total
    for (let i = 0; i < pool.length; i++) {
        roll -= weights[i]
        if (roll < 0) return pool[i]
    }
    return pool[pool.length - 1]
}

/** 三选一的候选；同一批不重复，且排除已拥有 */
export function draftTacticChoices(run: RunState, count = 3, bias?: TacticBias): string[] {
    const pool = TACTICS.filter(t => !run.tactics.includes(t.label))
    const picked: Tactic[] = []
    while (picked.length < Math.min(count, pool.length)) {
        const choice = pickWeightedTactic(run, pool, bias)
        picked.push(choice)
        pool.splice(pool.indexOf(choice), 1)
    }
    return picked.map(t => t.label)
}

export function ensureTacticChoices(run: RunState): string[] {
    if (run.tacticChoices && run.tacticChoices.length > 0) return run.tacticChoices
    setRandomSeed(run.seed + run.nodesCleared * 131 + run.battlesWon * 17)
    run.tacticChoices = draftTacticChoices(run, 3)
    return run.tacticChoices
}

export function chooseTactic(run: RunState, index: number): string {
    const choices = run.tacticChoices ?? ensureTacticChoices(run)
    const label = choices[index]
    if (!label) return '没有这个选项'
    const wasInitial = run.initialTactic === true
    if (!run.tactics.includes(label)) {
        run.tactics.push(label)
        if (label === '背水一战') applyWholeRunMaxHpPenalty(run, 1, '背水一战')
        if (label === '忍辱负重') applyWholeRunMaxHpPenalty(run, 1, '忍辱负重')
    }
    if (wasInitial) {
        // §5.3：初始战法与主将不同流派时以主将为准；主将无倾向时由初始战法决定
        const affinity = tacticAffinityOf(run.roster[0])
        const chosen = tacticCategoryOf(label) ?? '均衡'
        run.tacticBias = affinity === '均衡' ? chosen : affinity
        run.initialTactic = false
    }
    run.tacticChoices = null
    const text = `获得战法【${label}】`
    run.log.push(text)
    return text
}

/**
 * 战法奖励：精英 / 宝箱 / 事件求策共用一条发放路径。
 * 交互模式写 pending 等玩家三选一，非交互模式直接选第一项；
 * 全池已收齐时改发金币，避免弹出一个没有选项的空三选一。
 */
function grantTacticReward(run: RunState, label: string): string {
    const options = ensureTacticChoices(run)
    if (options.length === 0) {
        run.gold += 30
        const text = '战法已全部收集，改发 30 金币'
        run.log.push(`${label}：${text}`)
        return text
    }
    if (run.interactive) {
        run.pending = { kind: 'tactic', label, options }
        return '等待选择战法'
    }
    return chooseTactic(run, 0)
}

/** 一张牌的一个升级形态，直接摆在待选列表里 */
export interface UpgradeEntry {
    cardId: string
    cardLabel: string
    upgrade: string
}

/** 待玩家作出的选择：宝箱 / 营地 / 商店 / 战斗奖励共用一份 */
export type PendingChoice =
    | { kind: 'tactic'; label: string; options: string[] }
    | { kind: 'skill'; label: string; options: string[] }
    | { kind: 'seal'; label: string; options: SealOption[] }
    | { kind: 'camp'; label: string; options: Array<'heal' | 'remove'> }
    | { kind: 'shop'; label: string; items: ShopItem[] }
    | { kind: 'deckRemove'; label: string; cards: Card[]; refund?: number; returnToShop?: boolean }
    | { kind: 'deckUpgrade'; label: string; entries: UpgradeEntry[]; refund?: number; returnToShop?: boolean }
    | { kind: 'deckAdd'; label: string; pool: Array<{ key: string; label: string }>; refund?: number; returnToShop?: boolean }

/** 当前待选择内容（没有则为 undefined） */
export function pendingChoice(run: RunState): PendingChoice | undefined {
    return run.pending
}

/** 额外奖励排队：当前没有待决选择时立刻弹出，否则等上一个处理完 */
export function pushReward(run: RunState, choice: PendingChoice): void {
    if (!run.interactive) return
    if (!run.pending) {
        run.pending = choice
        return
    }
    run.rewardQueue = run.rewardQueue ?? []
    run.rewardQueue.push(choice)
}

/** 队列里的下一项奖励（没有则返回 undefined） */
export function shiftReward(run: RunState): PendingChoice | undefined {
    return run.rewardQueue && run.rewardQueue.length > 0 ? run.rewardQueue.shift() : undefined
}

/** 兟现待决选择：index 对应 options / items 的下标；商店购买后仍留在店内 */
export function resolvePending(run: RunState, index: number): string {
    const text = resolveOne(run, index)
    // 一个奖励兑换完，队列里还有就直接接着弹出
    if (!run.pending) run.pending = shiftReward(run)
    return text
}

/** 单个待决选择的兑换实现 */
function resolveOne(run: RunState, index: number): string {
    const pending = run.pending
    if (!pending) return '没有待选择的内容'
    switch (pending.kind) {
        case 'tactic': {
            const label = pending.options[index]
            if (!label) return '没有这个选项'
            run.pending = undefined
            run.tacticChoices = [label]
            return chooseTactic(run, 0)
        }
        case 'skill': {
            const id = pending.options[index]
            if (!id) return '没有这个选项'
            run.pending = undefined
            run.skillChoices = [id]
            return chooseSkill(run, 0)
        }
        case 'seal': {
            const opt = pending.options[index]
            if (!opt) return '没有这个选项'
            run.sealed = { generalId: opt.generalId, skillId: opt.skillId }
            run.pending = undefined
            const text = `难度 6：【${opt.generalName}】的技能【${opt.skillName}】被封印，本场不可用`
            run.log.push(text)
            return text
        }
        case 'camp':
            run.pending = undefined
            if (pending.options[index] === 'heal') {
                const healed = campHeal(run, 2)
                if (healed) return healed
            }
            // 营地给两次精简：先进入选择，做完一次再自动接下一次
            run.deckTrims = 2
            return enterDeckTrim(run, '营地精简（1/2）')
        case 'shop': {
            const item = pending.items[index]
            if (!item) return '没有这件商品'
            const res = buy(run, item.key)
            // 删牌 / 升级 / 加牌会进入二级选择，此时不能把 pending 重置回商品列表；
            // 直接购买后必须刷新同一份货架，让已购货位显示为售罄
            if (res.ok && run.pending === pending) {
                run.pending = { kind: 'shop', label: pending.label, items: shopStock(run) }
            }
            return res.text
        }
        case 'deckRemove': {
            const card = pending.cards[index]
            if (!card) return '没有这张牌'
            const res = removeFromDeck(run.deck, card.id)
            if (!res.ok) return res.error ?? '删牌失败'
            const text = `移除【${cardLabel(card)}】，牌堆剩 ${run.deck.length} 张`
            run.log.push(`删牌：${text}`)
            return finishDeckOp(run, pending, text)
        }
        case 'deckUpgrade': {
            const entry = pending.entries[index]
            if (!entry) return '没有这个选项'
            const res = upgradeDeckCard(run.deck, entry.cardId, entry.upgrade)
            if (!res.ok) return res.error ?? '升级失败'
            const text = `【${entry.cardLabel}】升级为【${entry.upgrade}】`
            run.log.push(`升级：${text}`)
            return finishDeckOp(run, pending, text)
        }
        case 'deckAdd': {
            const item = pending.pool[index]
            if (!item) return '没有这张牌'
            const res = addCardToDeck(run.deck, item.key)
            if (!res.ok) return res.error ?? '加牌失败'
            const text = `加入【${item.label}】，牌堆 ${run.deck.length} 张`
            run.log.push(`加牌：${text}`)
            return finishDeckOp(run, pending, text)
        }
    }
}

/** 关闭当前选择（商店离开 / 放弃宝箱等）；已付钱的改造原路退款，来自商店的改造退回商品列表 */
export function clearPending(run: RunState): void {
    const pending = run.pending
    const refund = pending && 'refund' in pending ? pending.refund : undefined
    run.pending = undefined
    if (refund && refund > 0) {
        run.gold += refund
        run.log.push(`放弃牌堆改造，退回 ${refund} 金币`)
    }
    if (pending && 'returnToShop' in pending && pending.returnToShop) {
        run.pending = { kind: 'shop', label: '商店：选择要买的商品', items: shopStock(run) }
    }
    if (!run.pending) run.pending = shiftReward(run)
}

/** 改造完成后回到商店；来自营地的改造接下一次精简 */
function finishDeckOp(
    run: RunState,
    pending: { returnToShop?: boolean },
    text: string,
): string {
    if (pending.returnToShop) {
        run.pending = shopAfter(pending, run)
        return text
    }
    const left = Math.max(0, (run.deckTrims ?? 0) - 1)
    run.deckTrims = left
    if (left <= 0) {
        run.pending = undefined
        return text
    }
    enterDeckTrim(run, `营地精简（还剩 ${left} 次）`)
    return `${text}；还剩 ${left} 次精简`
}

/** 改造完成后回到商店；非商店渠道的改造直接关闭弹窗 */
function shopAfter(
    pending: { returnToShop?: boolean },
    run: RunState,
): PendingChoice | undefined {
    return pending.returnToShop
        ? { kind: 'shop', label: '商店：选择要买的商品', items: shopStock(run) }
        : undefined
}

const SUIT_SYMBOL: Record<string, string> = { spade: '♠', heart: '♥', club: '♣', diamond: '♦' }

/** 牌的展示名：花色点数在前，方便在长列表里扫读 */
export function cardLabel(card: Card): string {
    const suit = SUIT_SYMBOL[String(card.suit)] ?? ''
    return `${suit}${valueName(card.value)}【${cardDisplayName(card)}】`
}

/** 公有牌堆摘要：按牌名合并计数（战斗内查看用） */
export function deckBrief(cards: Card[]): DeckBriefEntry[] {
    const counts = new Map<string, number>()
    for (const card of cards) {
        const label = cardLabel(card)
        counts.set(label, (counts.get(label) ?? 0) + 1)
    }
    return [...counts.entries()]
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'zh-CN'))
}

/**
 * 按玩家调整后的上阵顺序重排 BattleSpec 的我方数组。
 *
 * 战前简报里的敌人、战法、装备已经抽定；开战时不能再调一次 battleSpecFor，
 * 否则随机数会重新滚一遍，弹窗与实际战斗对不上。这里只把 startHp / maxHp /
 * skills 及带下标的开局装备 / 额外手牌按旧顺序映射到新顺序。
 */
export function reorderBattleSpec(spec: BattleSpec, oldOrder: string[], newOrder: string[]): BattleSpec {
    if (spec.deploy || oldOrder.length !== newOrder.length) return spec
    if (oldOrder.every((id, i) => id === newOrder[i])) return spec
    const oldAt = new Map(oldOrder.map((id, i) => [id, i]))
    if (newOrder.some(id => !oldAt.has(id))) return spec
    const move = <T,>(list: T[]): T[] => newOrder.map(id => list[oldAt.get(id)!])
    const remapIndexed = <T extends { index: number }>(list: T[]): T[] => list
        .map(entry => {
            const id = oldOrder[entry.index]
            return id === undefined ? entry : { ...entry, index: newOrder.indexOf(id) }
        })
        .filter(entry => entry.index >= 0)
    return {
        ...spec,
        startHp: move(spec.startHp),
        maxHp: move(spec.maxHp),
        skills: move(spec.skills),
        equip: remapIndexed(spec.equip),
        extraHandCards: remapIndexed(spec.extraHandCards),
    }
}

/** 可删的牌（牌堆快照；真正删除按实例 id） */
export function deckRemoveCards(run: RunState): Card[] {
    return [...run.deck]
}

/** 牌堆精简的候选：按牌名去重后随机取 3 个，避免三张同名【杀】占满选项 */
export function deckTrimCards(run: RunState): Card[] {
    const byName = new Map<string, Card>()
    for (const card of run.deck) {
        if (!byName.has(card.name)) byName.set(card.name, card)
    }
    const unique = [...byName.values()]
    if (unique.length <= 3) return unique
    return shuffleInPlace([...unique]).slice(0, 3)
}

/** 可升级的牌 × 每个升级形态（扁平化，界面直接列成一行一项） */
export function deckUpgradeEntries(run: RunState): UpgradeEntry[] {
    const out: UpgradeEntry[] = []
    for (const card of run.deck) {
        for (const option of upgradesFor(card)) {
            if (!option.supported) continue
            out.push({ cardId: card.id, cardLabel: cardLabel(card), upgrade: option.name })
        }
    }
    return out
}

/** 加牌候选 */
export function deckAddPool(): Array<{ key: string; label: string }> {
    return ADD_POOL.map(c => ({ key: c.key, label: c.label }))
}

/** 进入牌堆改造的选择；牌堆到下限或指定升级时直接给升级列表 */
function enterDeckTrim(run: RunState, label: string, preferUpgrade = false): string {
    if (!preferUpgrade && run.deck.length > DECK_MIN) {
        run.pending = { kind: 'deckRemove', label: `${label}：选择要移除的牌`, cards: deckTrimCards(run) }
        return '选择要移除的牌'
    }
    const entries = deckUpgradeEntries(run)
    if (entries.length === 0) return '牌堆里没有可改造的牌'
    run.pending = { kind: 'deckUpgrade', label: `${label}：选择要升级的牌`, entries }
    return '选择要升级的牌'
}

/** 整局体力上限惩罚（背水一战 / 忍辱负重），并把当前体力压到新上限 */
function applyWholeRunMaxHpPenalty(run: RunState, amount: number, reason: string): void {
    run.maxHpPenalty += amount
    for (const id of run.roster) {
        const max = maxHpOf(run, id)
        const cur = run.teamHp[id] ?? max
        run.teamHp[id] = Math.min(cur, max)
    }
    run.log.push(`【${reason}】整局生效：我方全体体力上限 -${run.maxHpPenalty}`)
}

// ── 商店 ──

export interface ShopItem {
    key: string
    label: string
    price: number
    kind: 'remove' | 'add' | 'upgrade' | 'tactic' | 'rareTactic' | 'skill' | 'rareSkill' | 'recruit' | 'rareRecruit' | 'equip' | 'rareEquip' | 'hand' | 'rareHand'
    /** 已售罄：界面保留货位但置灰，不可再买 */
    sold?: boolean
    /** 删牌剩余次数（仅 remove 使用） */
    remaining?: number
}

/** 商店实际价格：简政后全场 -20% */
export function priceOf(run: RunState, base: number): number {
    if (!run.tactics.includes('简政')) return base
    return Math.max(1, Math.round(base * 0.8))
}

/** 删牌每店最多两次；第一次 8 折，第二次原价（§11.2） */
export const SHOP_REMOVE_LIMIT = 2

/** 会员刷新商店：每店一次，100 金币；删牌已用次数与价格进度保留 */
export const SHOP_REFRESH_COST = 100

export function refreshShop(run: RunState): { ok: boolean; text: string } {
    if (!run.tactics.includes('会员')) return { ok: false, text: '没有【会员】战法' }
    if ((run.shopRefresh ?? 0) >= 1) return { ok: false, text: '本店已经刷新过一次' }
    if (run.gold < SHOP_REFRESH_COST) return { ok: false, text: `金币不足（${SHOP_REFRESH_COST}）` }
    run.gold -= SHOP_REFRESH_COST
    run.shopRefresh = (run.shopRefresh ?? 0) + 1
    // 删牌次数按“本店”累计，不因刷新重置；其余已购货位随旧货架一起换掉
    run.shopBought = run.shopBought.filter(key => key === 'remove')
    run.shopOffer = undefined
    if (run.pending?.kind === 'shop') {
        run.pending = { kind: 'shop', label: run.pending.label, items: shopStock(run) }
    }
    run.log.push(`【会员】消耗 ${SHOP_REFRESH_COST} 金币刷新商店`)
    return { ok: true, text: '商店已刷新' }
}

/** 商店库存：删牌每店最多两次，其余货位每店限购一次；已购货位保留并置灰 */
export function shopStock(run: RunState): ShopItem[] {
    if (!run.shopOffer) {
        run.shopOffer = buildShopStock(run)
    }
    const removeBuys = run.shopBought.filter(key => key === 'remove').length
    return run.shopOffer.map(item => {
        if (item.kind === 'remove') {
            return {
                ...item,
                price: priceOf(run, removeBuys === 0 ? PRICES.removeFirst : PRICES.remove),
                remaining: Math.max(0, SHOP_REMOVE_LIMIT - removeBuys),
                sold: removeBuys >= SHOP_REMOVE_LIMIT,
            }
        }
        return { ...item, sold: run.shopBought.includes(item.key) }
    })
}

/** 第一次进入商店时抽定货架；之后购买只改售罄状态，不重新抽货 */
function buildShopStock(run: RunState): ShopItem[] {
    setRandomSeed(run.seed + run.nodesCleared * 131 + (run.shopRefresh ?? 0) * 977)
    const stock: ShopItem[] = [
        { key: 'remove', label: '删牌：从公用牌堆移除一张', price: priceOf(run, PRICES.removeFirst), kind: 'remove' },
        { key: 'upgrade', label: '升级：把一张基础牌换成升级版', price: priceOf(run, PRICES.upgrade), kind: 'upgrade' },
        { key: 'add', label: '加牌：从加牌池加入一张', price: priceOf(run, PRICES.add), kind: 'add' },
    ]
    const commonPool = TACTICS.filter(t => t.rarity !== 'rare' && !run.tactics.includes(t.label))
    const common = commonPool.length > 0 ? pickWeightedTactic(run, commonPool) : undefined
    if (common) {
        stock.push({ key: `tactic:${common.label}`, label: `普通战法【${common.label}】`, price: priceOf(run, PRICES.tactic), kind: 'tactic' })
    }
    const rarePool = TACTICS.filter(t => t.rarity === 'rare' && !run.tactics.includes(t.label))
    const rare = rarePool.length > 0 ? pickWeightedTactic(run, rarePool) : undefined
    if (rare) {
        stock.push({ key: `rareTactic:${rare.label}`, label: `稀有战法【${rare.label}】`, price: priceOf(run, PRICES.rareTactic), kind: 'rareTactic' })
    }
    const pool = skillPool(run, 'common')
    if (pool.length > 0) {
        const skill = shuffleInPlace([...pool])[0]
        stock.push({ key: `skill:${skill}`, label: `普通技能【${skillLabel(skill)}】`, price: priceOf(run, PRICES.skill), kind: 'skill' })
    }
    const rareSkillPool = skillPool(run, 'rare').filter(id => !pool.includes(id))
    if (rareSkillPool.length > 0) {
        const skill = shuffleInPlace([...rareSkillPool])[0]
        stock.push({ key: `rareSkill:${skill}`, label: `稀有技能【${skillLabel(skill)}】`, price: priceOf(run, PRICES.rareSkill), kind: 'rareSkill' })
    }
    stock.push({ key: 'recruit', label: '招募一名普通武将', price: priceOf(run, PRICES.recruit), kind: 'recruit' })
    stock.push({ key: 'rareRecruit', label: '招募一名稀有武将', price: priceOf(run, PRICES.rareRecruit), kind: 'rareRecruit' })
    stock.push({ key: 'equip', label: '开局装备（随机一件）', price: priceOf(run, PRICES.equip), kind: 'equip' })
    stock.push({ key: 'rareEquip', label: '稀有开局装备（随机一件）', price: priceOf(run, PRICES.rareEquip), kind: 'rareEquip' })
    stock.push({ key: 'hand', label: '开局额外手牌（随机一张）', price: priceOf(run, PRICES.hand), kind: 'hand' })
    stock.push({ key: 'rareHand', label: '稀有开局额外手牌（随机一张）', price: priceOf(run, PRICES.rareHand), kind: 'rareHand' })
    return stock
}

/** 购买：返回是否成功，失败时给出原因；每店每件商品限购一次 */
export function buy(run: RunState, key: string): { ok: boolean; text: string } {
    const stock = shopStock(run)
    const item = stock.find(i => i.key === key)
    if (!item) return { ok: false, text: '商店没有这件商品' }
    if (item.sold) return { ok: false, text: item.kind === 'remove' ? '本店删牌次数已用完' : '本店已购买过这件商品' }
    if (run.gold < item.price) return { ok: false, text: `金币不足（${item.price}）` }

    let detail = ''
    switch (item.kind) {
        case 'remove': {
            if (run.deck.length <= DECK_MIN) return { ok: false, text: `牌堆不能少于 ${DECK_MIN} 张` }
            run.deckTrims = 0
            run.pending = {
                kind: 'deckRemove', label: '商店：选择要移除的牌',
                cards: deckTrimCards(run), refund: item.price, returnToShop: true,
            }
            detail = '进入删牌选择'
            break
        }
        case 'add': {
            run.deckTrims = 0
            run.pending = {
                kind: 'deckAdd', label: '商店：选择要加入的牌',
                pool: deckAddPool(), refund: item.price, returnToShop: true,
            }
            detail = '进入加牌选择'
            break
        }
        case 'upgrade': {
            const entries = deckUpgradeEntries(run)
            if (entries.length === 0) return { ok: false, text: '牌堆里没有可升级的牌' }
            run.deckTrims = 0
            run.pending = {
                kind: 'deckUpgrade', label: '商店：选择要升级的牌',
                entries, refund: item.price, returnToShop: true,
            }
            detail = '进入升级选择'
            break
        }
        case 'tactic': {
            run.tacticChoices = [item.key.slice('tactic:'.length)]
            detail = chooseTactic(run, 0)
            break
        }
        case 'rareTactic': {
            run.tacticChoices = [item.key.slice('rareTactic:'.length)]
            detail = chooseTactic(run, 0)
            break
        }
        case 'skill': {
            const skillId = item.key.slice('skill:'.length)
            run.skillChoices = [skillId]
            detail = chooseSkill(run, 0)
            break
        }
        case 'rareSkill': {
            const skillId = item.key.slice('rareSkill:'.length)
            run.skillChoices = [skillId]
            detail = chooseSkill(run, 0)
            break
        }
        case 'recruit':
            detail = recruit(run)
            break
        case 'rareRecruit': {
            // 稀有招募只从乱斗池取人；战役优先人选也要先落在乱斗池里
            const brawl = rareRecruitPoolIds()
            const campaign = campaignFor(run)
            const preferred = campaign.pool.find(id => brawl.includes(id) && !run.roster.includes(id) && existing(id))
            detail = recruit(run, preferred, true)
            break
        }
        case 'equip':
            detail = `获得开局装备【${grantConsumable(run, 'equip').label}】`
            break
        case 'rareEquip':
            detail = `获得稀有开局装备【${grantConsumable(run, 'equip').label}】`
            break
        case 'hand':
            detail = `获得开局额外手牌【${grantConsumable(run, 'hand').label}】`
            break
        case 'rareHand':
            detail = `获得稀有开局额外手牌【${grantConsumable(run, 'hand').label}】`
            break
        default:
            return { ok: false, text: '未实现的商品' }
    }
    run.gold -= item.price
    run.shopBought.push(item.key)
    run.log.push(`商店购买【${item.label}】：-${item.price} 金币`)
    return { ok: true, text: detail }
}

function buyBest(run: RunState): string {
    const stock = shopStock(run)
    const affordable = stock.filter(i => !i.sold && i.price <= run.gold)
    if (affordable.length === 0) return '金币不足，什么都没买'
    const picked = affordable.sort((a, b) => b.price - a.price)[0]
    const res = buy(run, picked.key)
    return res.ok ? res.text : res.text
}

// ── 事件 ──

/** 事件内容池：以代价换资源（§4.2） */
export function resolveEvent(run: RunState): string {
    setRandomSeed(run.seed + run.nodesCleared * 613)
    const roll = randomInt(7)
    if (roll === 0) {
        run.gold += GOLD_BY_NODE.event
        const res = addCardToDeck(run.deck, 'shan')
        return res.ok ? '获得 30 金币，牌堆多出一张【闪】' : '获得 30 金币'
    }
    if (roll === 1) {
        // 以体力换技能：主将掉 1 点体力，换一个随机技能
        const main = run.roster[0]
        const cur = run.teamHp[main] ?? startingHpOf(run, main)
        if (cur > 1) {
            run.teamHp[main] = cur - 1
            run.skillChoices = null
            const choices = ensureSkillChoices(run)
            return `献祭 1 点体力，${chooseSkill(run, 0)}（候选：${choices.map(skillLabel).join(' / ')}）`
        }
        run.gold += GOLD_BY_NODE.event
        return '体力不足，改为获得 30 金币'
    }
    if (roll === 2) {
        run.gold += GOLD_BY_NODE.event + 10
        return '拾得辎重，获得 40 金币'
    }
    if (roll === 3) {
        // 战利品：沿路收拢的军械
        const item = grantConsumable(run, randomInt(2) === 0 ? 'equip' : 'hand')
        return `收拢残兵与军械，获得【${item.label}】`
    }
    if (roll === 4) {
        // 整顿行装：删一张牌，代价是路上少走一段
        if (run.deck.length <= DECK_MIN) {
            run.gold += GOLD_BY_NODE.event
            return '牌堆已到下限，改为获得 30 金币'
        }
        if (run.interactive) {
            run.pending = deckTrimChoice(run, '事件：整顿行装')
            return '事件：选择要移除的牌'
        }
        return `整顿行装：${campRemove(run)}`
    }
    if (roll === 5) {
        // 拾得新兵：花 30 金币往共用牌堆里加一张牌
        if (run.gold < GOLD_BY_NODE.event) {
            run.gold += GOLD_BY_NODE.event
            return '金币不足，改为获得 30 金币'
        }
        run.gold -= GOLD_BY_NODE.event
        if (run.interactive) {
            run.pending = deckAddChoice(run, '事件：拾得新兵', 3)
            return '事件：选择要加入的牌'
        }
        return grantDeckAdd(run, '拾得新兵')
    }
    // 军师献策：按稀有战法的价格换一次战法三选一；金币不足时只当作拾得辎重
    const tacticPrice = PRICES.rareTactic
    if (run.gold < tacticPrice) {
        run.gold += GOLD_BY_NODE.event
        return `金币不足 ${tacticPrice}，改为获得 ${GOLD_BY_NODE.event} 金币`
    }
    const options = ensureTacticChoices(run)
    if (options.length === 0) {
        run.gold += GOLD_BY_NODE.event
        return '战法已全部收集，军师无策可献，改为获得 30 金币'
    }
    run.gold -= tacticPrice
    if (run.interactive) {
        run.pending = { kind: 'tactic', label: `事件：军师献策（-${tacticPrice} 金币）`, options }
        return '事件：选择要获得的战法'
    }
    return `军师献策：${chooseTactic(run, 0)}（-${tacticPrice} 金币）`
}

/** 战斗结算：胜利后发金币、回写体力、推进节点；首领额外加槽并进入下一幕 */
export type BattleReport = {
    outcome: 'win' | 'lose' | 'timeout'
    allyHp?: number[]
    broken?: number
}

export function applyBattleResult(run: RunState, nodeId: string, result: BattleReport | boolean): void {
    const node = nodeById(run.actMap, nodeId)
    if (!node) return
    const outcome = typeof result === 'boolean' ? (result ? 'win' : 'lose') : result.outcome
    const allyHp = typeof result === 'boolean' ? undefined : result.allyHp
    const broken = typeof result === 'boolean' ? 0 : (result.broken ?? 0)

    // 消耗品：每场战斗结束扣一次次数，耗尽即损毁
    consumeOneBattle(run)
    // 封印只作用于刚结束的这一场
    run.sealed = null

    // 斗将：每场 1v1 单独结算，打完整条队伍才算拿下节点
    let duelSettled = false
    const duel = run.duel
    if (duel && !duel.winner && specialEliteFor(run, node) === 'duel') {
        const allyId = duel.allyAlive[0]
        const hp = allyHp?.[0] ?? (allyId ? duel.allyHp[allyId] ?? 1 : 1)
        applyDuelResult(duel, outcome === 'win' ? 'warm' : 'cool', hp)
        if (allyId) {
            const max = maxHpOf(run, allyId)
            run.teamHp[allyId] = outcome === 'win'
                ? Math.min(max, Math.max(1, duel.allyHp[allyId] ?? hp))
                : Math.max(1, Math.floor(max / 2))
        }
        if (!duel.winner) {
            run.log.push(`斗将第 ${duel.turn} 场：${outcome === 'win' ? '我方守擂' : '我方败退换人'}，对手还剩 ${duel.coolAlive.length} 名`)
            return
        }
        if (duel.winner === 'cool') {
            run.defeated = true
            run.log.push('斗将：我方全员出局')
            return
        }
        run.duel = undefined
        duelSettled = true
        run.log.push(`斗将：连胜 ${duel.turn} 场，全歼对手`)
    }

    // 体力回写：阵亡者下场以体力上限一半登场
    if (allyHp && !duelSettled) {
        run.roster.forEach((id, i) => {
            const hp = allyHp[i]
            if (hp === undefined) return
            run.teamHp[id] = hp > 0 ? hp : Math.max(1, Math.floor(maxHpOf(run, id) / 2))
        })
    }
    run.brokenCount += broken

    // 难度 0：每场战斗结束后，己方所有武将回复 1 点体力（不超上限）
    if (run.difficulty === 0) {
        const healed: string[] = []
        for (const id of run.roster) {
            const max = maxHpOf(run, id)
            const cur = run.teamHp[id] ?? startingHpOf(run, id)
            if (cur >= max) continue
            run.teamHp[id] = Math.min(max, cur + 1)
            healed.push(`${getGeneralById(id)?.name ?? id} ${run.teamHp[id]}/${max}`)
        }
        if (healed.length > 0) run.log.push(`【难度 0】战斗结束，${healed.join('、')} 回复 1 点体力`)
    }

    // 忍辱负重：每胜一场，随机一名我方武将体力上限永久 +1（不超过 5）
    if (run.tactics.includes('忍辱负重') && run.roster.length > 0) {
        const lucky = run.roster[randomInt(run.roster.length)]
        const before = maxHpOf(run, lucky)
        if (before < 5) {
            run.maxHpBonus = run.maxHpBonus ?? {}
            run.maxHpBonus[lucky] = (run.maxHpBonus[lucky] ?? 0) + 1
            const after = maxHpOf(run, lucky)
            if (after > before) {
                run.log.push(`【忍辱负重】【${getGeneralById(lucky)?.name ?? lucky}】体力上限 ${before} → ${after}`)
            }
        }
    }

    if (outcome !== 'win') {
        run.defeated = true
        run.log.push(`战斗失败（${node.kind}）：${outcome === 'timeout' ? '超出轮次上限' : '我方全灭'}`)
        return
    }

    run.battlesWon++
    const goldKey = node.kind === 'boss' ? 'boss' : node.kind === 'elite' ? 'elite' : 'battle'
    let gold = GOLD_BY_NODE[goldKey]
    if (run.tactics.includes('屯田')) gold += 15
    run.gold += gold
    run.log.push(`战斗胜利（${node.kind}）：+${gold} 金币，敌人强度 ${progressOf(node).toFixed(2)}`)

    // 第三幕首领：只结算金币，跳过技能 / 招募 / 牌堆奖励，直接通关（§2、§5.2）
    if (node.kind === 'boss' && run.act >= 3) {
        run.cleared = true
        run.log.push('第三幕首领击败，本局通关（仅结算首领金币）')
        return
    }

    // 战斗奖励：精英 / 首领必给一件消耗品，普通战斗偶尔给
    if (node.kind === 'elite' || node.kind === 'boss') {
        grantConsumable(run, randomInt(2) === 0 ? 'equip' : 'hand')
    } else if (node.kind === 'battle' && randomInt(3) === 0) {
        grantConsumable(run, randomInt(2) === 0 ? 'equip' : 'hand')
    }

    // 普通战斗的额外战利：低概率给一次招募；战法只由精英 / 宝箱 / 商店 / 事件产出
    if (node.kind === 'battle' && randomInt(5) === 0) {
        recruit(run)
    }

    // 犒军：战斗胜利后我方全体回复 1 点体力（不超上限）
    if (run.tactics.includes('犒军')) {
        const healed: string[] = []
        for (const id of run.roster) {
            const max = maxHpOf(run, id)
            const cur = run.teamHp[id] ?? startingHpOf(run, id)
            if (cur >= max) continue
            run.teamHp[id] = Math.min(max, cur + 1)
            healed.push(`${getGeneralById(id)?.name ?? id} ${run.teamHp[id]}/${max}`)
        }
        if (healed.length > 0) run.log.push(`【犒军】战斗胜利，${healed.join('、')}`)
    }

    if (node.kind === 'boss') {
        run.maxSlots = Math.min(3, run.maxSlots + 1)
        if (run.interactive) {
            run.pending = { kind: 'skill', label: '首领战利：技能三选一', options: ensureSkillChoices(run) }
        } else {
            ensureSkillChoices(run)
            chooseSkill(run, 0)
        }
        recruit(run)
        // 首领奖励的第二项：牌堆精简 / 加牌（§4.2）
        grantDeckReward(run, '首领战利')
        run.act++
        run.actMap = generateActMap(run.seed, run.act)
        run.current = null
        run.log.push(`进入第 ${run.act} 幕：${campaignFor(run).name}`)
        return
    }

    if (node.kind === 'elite') {
        // 精英战斗必定给战法：非交互模式也要真正入手，不能只写候选
        grantTacticReward(run, '精英战利：战法三选一')
        recruit(run)
        // 精英奖励的第二项：牌堆精简 / 加牌（§4.2）
        grantDeckReward(run, '精英战利')
    }
}

/** 战斗奖励里的牌堆改造：交互模式排队弹窗，非交互模式当场结算 */
function grantDeckReward(run: RunState, label: string): void {
    const trim = randomInt(2) === 0
    if (run.interactive) {
        pushReward(run, trim ? deckTrimChoice(run, label) : deckAddChoice(run, label))
        return
    }
    run.log.push(trim ? grantDeckTrim(run, label) : grantDeckAdd(run, label))
}

function deckTrimChoice(run: RunState, label: string): PendingChoice {
    if (run.deck.length <= DECK_MIN) return { kind: 'deckAdd', label: `${label}：牌堆已到下限，改为加牌`, pool: deckAddPool() }
    return { kind: 'deckRemove', label: `${label}：选择要移除的牌`, cards: deckTrimCards(run) }
}

function deckAddChoice(run: RunState, label: string, limit = 0): PendingChoice {
    let pool = deckAddPool()
    // 事件只给少量候选；用当前随机游标抽取，保证同一存档可复现
    if (limit > 0 && pool.length > limit) pool = shuffleInPlace([...pool]).slice(0, limit)
    return { kind: 'deckAdd', label: `${label}：选择要加入的牌`, pool }
}

function grantDeckTrim(run: RunState, label: string): string {
    if (run.deck.length <= DECK_MIN) return `${label}：牌堆已到 ${DECK_MIN} 张下限，无法再删`
    run.deckTrims = 0
    return `${label}：${campRemove(run)}`
}

function grantDeckAdd(run: RunState, label: string): string {
    const picked = ADD_POOL[randomInt(ADD_POOL.length)]
    const res = addCardToDeck(run.deck, picked.key)
    return res.ok ? `${label}：加入【${picked.label}】，牌堆 ${run.deck.length} 张` : `${label}：加牌失败`
}

// ── 斗将（KOF） ──

export interface DuelState {
    allyAlive: string[]
    coolAlive: string[]
    allyHp: Record<string, number>
    coolHp: Record<string, number>
    turn: number
    winner?: 'warm' | 'cool'
}

/** 斗将开局：双方各 3 人（按 roster / 敌方列表顺序上阵） */
export function createDuel(run: RunState, enemies: string[]): DuelState {
    const allyHp: Record<string, number> = {}
    for (const id of run.roster) allyHp[id] = run.teamHp[id] ?? startingHpOf(run, id)
    return {
        allyAlive: [...run.roster],
        coolAlive: [...enemies],
        allyHp,
        coolHp: {},
        turn: 0,
    }
}

/** 取下一场 1v1 的对阵；某方无人可上时结算斗将胜负 */
export function nextDuelBattle(duel: DuelState): { allyId: string; coolId: string; allyHp: number } | undefined {
    const allyId = duel.allyAlive[0]
    const coolId = duel.coolAlive[0]
    if (!allyId || !coolId) {
        duel.winner = allyId ? 'warm' : 'cool'
        return undefined
    }
    return { allyId, coolId, allyHp: duel.allyHp[allyId] ?? 4 }
}

/** 结算一场 1v1：我方胜者留场并回复 1 点体力，败者淘汰 */
export function applyDuelResult(duel: DuelState, winner: 'warm' | 'cool', allyHp: number): void {
    if (duel.winner) return
    const allyId = duel.allyAlive[0]
    const coolId = duel.coolAlive[0]
    if (!allyId || !coolId) return
    duel.turn++
    if (winner === 'warm') {
        duel.allyHp[allyId] = Math.max(1, allyHp) + 1
        duel.coolAlive.shift()
    } else {
        duel.allyAlive.shift()
    }
    if (duel.coolAlive.length === 0) duel.winner = 'warm'
    else if (duel.allyAlive.length === 0) duel.winner = 'cool'
}

/** 斗将下一场：调用方在上一场结算后取新的建局参数；队列已结清时返回 undefined */
export function continueDuel(run: RunState): BattleSpec | undefined {
    if (!run.duel || run.duel.winner) return undefined
    if (!run.current) return undefined
    const node = nodeById(run.actMap, run.current)
    if (!node) return undefined
    return battleSpecFor(run, node)
}

export type { VictoryKind, VictorySpec }

