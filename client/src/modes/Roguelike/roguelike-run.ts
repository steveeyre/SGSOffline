/**
 * 爬塔单局：难度修正、地图推进、节点结算、经济、队伍养成。
 *
 * 本文件是"局外"的一层：它决定下一场战斗的敌人、我方入场状态（体力 / 技能 / 战法 / 消耗品）
 * 以及关卡胜负条件，战斗本身交给 roguelike-battle。
 */
import { Card } from 'sgsoffline-shared'
import { GENERALS, getGeneralById, getGeneralPool, getSkillDefById } from '../../engine/generals'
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

export type Difficulty = 1 | 2 | 3 | 4 | 5 | 6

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

/** 节点金币收入：多打战斗一层约 400–500，避战约 200–300 */
export const GOLD_BY_NODE = {
    battle: 50,
    elite: 100,
    boss: 150,
    event: 30,
    camp: 0,
    shop: 0,
    chest: 0,
} as const

/** 营地 / 商店的价目：大件 180–300，小件 50–150 */
export const PRICES = {
    remove: 50,
    add: 100,
    upgrade: 100,
    tactic: 100,
    rareTactic: 200,
    skill: 200,
    recruit: 100,
    rareRecruit: 200,
    equip: 100,
    hand: 100,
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

/** 战法（§5.3）。稀有度决定商店定价：普通 100，稀有 200 */
export interface Tactic {
    key: string
    label: string
    desc: string
    rarity?: 'common' | 'rare'
}

export const TACTICS: Tactic[] = [
    { key: 'danliang', label: '胆量剥夺', desc: '敌方每名角色每回合出【杀】次数 -1（最低 1 次）' },
    { key: 'geshan', label: '隔山打牛', desc: '敌方防具对我方的【杀】失效' },
    { key: 'yizhan', label: '以战养战', desc: '击杀一名敌方角色后回复 1 点体力' },
    { key: 'shiqiduo', label: '士气剥夺', desc: '全体敌人最大体力 -1（至少保留 1 点）' },
    { key: 'houqin', label: '招募后勤', desc: '起始手牌 -2，每回合摸牌阶段额外摸 1 张' },
    { key: 'qianlong', label: '潜龙在渊', desc: '每有一个空战法槽，出【杀】次数 +1（原型按常驻 +1 结算）' },
    { key: 'cuixue', label: '淬血', desc: '每轮首次【杀】造成伤害后摸 1 张牌' },
    { key: 'tunliang', label: '屯粮积草', desc: '每场战斗开始时，我方全体各摸 1 张牌' },
    { key: 'pofu', label: '破釜沉舟', desc: '我方体力为 1 的角色造成的伤害 +1', rarity: 'rare' },
    { key: 'kongcheng', label: '空城之计', desc: '我方没有手牌的角色受到的伤害 -1', rarity: 'rare' },
    { key: 'yanxing', label: '严刑峻法', desc: '每名敌方角色首次受伤时，该伤害 +1', rarity: 'rare' },
    { key: 'anbing', label: '按兵不动', desc: '第一轮内敌方不能使用【杀】', rarity: 'rare' },
    { key: 'fanke', label: '反客为主', desc: '敌方角色阵亡时，我方全体各摸 1 张牌', rarity: 'rare' },
    { key: 'aibing', label: '哀兵必胜', desc: '我方角色阵亡时，其余我方角色各摸 2 张牌', rarity: 'rare' },
    { key: 'jianbi', label: '坚壁清野', desc: '我方有防具的角色受到的【杀】伤害 -1', rarity: 'rare' },
    { key: 'weiwu', label: '围魏救赵', desc: '伤害来源手牌不少于 3 张时，我方受到的伤害 -1', rarity: 'rare' },
    { key: 'yiyi', label: '以逸待劳', desc: '我方角色回合内未出【杀】，回合结束摸 1 张牌' },
    { key: 'jiaobing', label: '骄兵之计', desc: '敌方角色回合内首次造成伤害后，本回合手牌上限 -1', rarity: 'rare' },
    { key: 'binggui', label: '兵贵神速', desc: '第一轮我方【杀】无距离限制' },
    { key: 'huogong', label: '火烧连营', desc: '我方【火杀】造成伤害时，对另一名敌方造成 1 点火焰伤害', rarity: 'rare' },
    { key: 'beishui', label: '背水一战', desc: '整局我方全体体力上限 -1，但【杀】伤害 +1', rarity: 'rare' },
    { key: 'caomu', label: '草木皆兵', desc: '敌方摸牌阶段 +1，但初始手牌 -1', rarity: 'rare' },
    { key: 'kaoshang', label: '犒赏三军', desc: '每轮结束时，手牌最少的我方角色摸 1 张牌' },
    { key: 'dongfeng', label: '借东风', desc: '战斗开始时，我方全体各获得 1 张【闪】' },
    { key: 'jiaguang', label: '甲光向日', desc: '我方装备区有防具的角色摸牌阶段多摸 1 张' },
    { key: 'fuxu', label: '抚恤', desc: '有休整机制的战役里，休整回合数 -1' },
    { key: 'jianzheng', label: '简政', desc: '商店所有商品价格 -20%' },
    { key: 'tuntian', label: '屯田', desc: '每场战斗胜利额外获得 15 金币' },
    { key: 'beicheng', label: '背城借一', desc: '我方全体手牌上限 -1，但每轮首次【杀】伤害 +1', rarity: 'rare' },
    { key: 'kongying', label: '空营', desc: '我方角色阵亡时，对敌方全体各造成 1 点伤害', rarity: 'rare' },
    { key: 'xianzhen', label: '陷阵', desc: '我方对体力值高于自己的敌方使用【杀】伤害 +1', rarity: 'rare' },
    { key: 'duanliang', label: '断粮', desc: '敌方摸牌阶段摸牌数 -1（最低 1 张）', rarity: 'rare' },
    { key: 'yibing', label: '疑兵之计', desc: '敌方每回合首张【杀】需弃 1 张牌，否则该【杀】无效', rarity: 'rare' },
    { key: 'chenhuo', label: '趁火打劫', desc: '敌方受到火焰伤害时，我方手牌最少者摸 1 张牌', rarity: 'rare' },
    { key: 'xiansheng', label: '先声夺人', desc: '战斗开始时，敌方每名角色随机弃 1 张手牌', rarity: 'rare' },
    { key: 'jieying', label: '结营', desc: '我方角色受伤后，其下个回合开始回复 1 点体力' },
    { key: 'yexi', label: '夜袭', desc: '第 1 个己方轮次内，我方【杀】伤害 +1' },
    { key: 'junxie', label: '军械整备', desc: '装备区有武器的我方角色回合开始摸 1 张牌' },
    { key: 'haoling', label: '号令三军', desc: '手牌少于体力值的我方角色回合开始摸 1 张牌' },
    { key: 'fenghuo', label: '烽火', desc: '我方【杀】造成伤害后，目标随机弃 1 张手牌', rarity: 'rare' },
    { key: 'kaojun', label: '犒军', desc: '每场战斗胜利后，我方全体回复 1 点体力' },
    { key: 'shuiyan', label: '水淹七军', desc: '造成伤害时，若目标有防具则该伤害 +1 并弃置其防具', rarity: 'rare' },
    { key: 'yisha', label: '以杀止杀', desc: '我方【杀】被【闪】抵消后摸 1 张牌（每个己方轮次限一次）', rarity: 'rare' },
    { key: 'wengzhong', label: '瓮中捉鳖', desc: '对没有手牌的敌方造成的伤害 +1', rarity: 'rare' },
    { key: 'tiesuo', label: '铁索横江', desc: '我方【铁索连环】结算后，额外横置一名敌方角色', rarity: 'rare' },
    { key: 'bingbuyanzha', label: '兵不厌诈', desc: '我方【无懈可击】成功抵消或反制后摸 1 张牌' },
    { key: 'wangmei', label: '望梅止渴', desc: '我方角色回合开始时，若体力未满则摸 1 张牌' },
    { key: 'tuibi', label: '退避三舍', desc: '第一轮内，敌方对我方使用【杀】时距离 +1' },
    { key: 'paozhuan', label: '抛砖引玉', desc: '我方角色成功闪避【杀】后摸 1 张牌' },
    { key: 'lianhuan', label: '连环计', desc: '我方使用【铁索连环】结算后摸 1 张牌' },
    { key: 'zengbing', label: '增兵减灶', desc: '我方手牌上限 +1，但摸牌阶段 -1' },
    { key: 'fudi', label: '釜底抽薪', desc: '每个敌方角色的首个回合，其摸牌阶段 -2' },
    { key: 'lidai', label: '李代桃僵', desc: '我方角色阵亡时，体力最低的另一名我方角色回复 1 点体力' },
    { key: 'siliang', label: '四两拨千斤', desc: '我方角色闪避【杀】后，该【杀】的使用者弃 1 张手牌（每己方轮次一次）', rarity: 'rare' },
    { key: 'qinzei', label: '擒贼擒王', desc: '对敌方体力上限最高的角色造成的伤害 +1', rarity: 'rare' },
    { key: 'diaohu', label: '调虎离山', desc: '第一轮内，座次最靠前的一名敌方角色使用牌只能以自己为目标', rarity: 'rare' },
    { key: 'simian', label: '四面楚歌', desc: '敌方角色回合开始时若没有手牌，受到 1 点伤害', rarity: 'rare' },
    { key: 'guanmen', label: '关门捉贼', desc: '每个己方轮次限一次：我方【杀】不能被【闪】响应', rarity: 'rare' },
    { key: 'andu', label: '暗度陈仓', desc: '每场战斗首次【杀】无距离限制且不计入次数', rarity: 'rare' },
    { key: 'woxin', label: '卧薪尝胆', desc: '我方全体体力上限 -1；此后每胜一场战斗，随机一名我方武将体力上限永久 +1（不超过 5）', rarity: 'rare' },
    { key: 'qingbing', label: '轻兵疾进', desc: '己方角色的手牌数小于体力值时，造成的伤害 +1' },
    { key: 'juechu', label: '绝处逢生', desc: '己方角色于回合外失去最后一张手牌后，摸 1 张牌' },
    { key: 'yushi', label: '玉石俱焚', desc: '每轮首次有己方角色受到伤害后，对所有敌方角色各造成 1 点伤害', rarity: 'rare' },
    { key: 'houji', label: '厚积薄发', desc: '己方角色手牌上限 +X（X 为本回合摸牌阶段摸牌数的一半）' },
    { key: 'kunshou', label: '困兽犹斗', desc: '己方角色体力值小于等于 2 时，造成的伤害 +1' },
    { key: 'liaoshi', label: '料事如神', desc: '敌方角色于判定阶段判定时，所有己方角色摸 1 张牌', rarity: 'rare' },
    { key: 'yinshi', label: '因势利导', desc: '己方角色的技能直接造成伤害时，此伤害 +1', rarity: 'rare' },
    { key: 'yizhi', label: '以夷制夷', desc: '己方角色的【南蛮入侵】伤害 +1' },
    { key: 'yongguan', label: '勇冠三军', desc: '己方角色的【决斗】伤害 +1' },
    { key: 'suojiang', label: '锁江连舟', desc: '己方角色使用【铁索连环】可以指定任意名角色为目标', rarity: 'rare' },
    { key: 'juxian', label: '据险观变', desc: '敌方角色于其回合没有对其他角色使用过牌时，所有己方角色摸 1 张牌' },
    { key: 'yangjing', label: '养精蓄锐', desc: '己方角色回复体力后，摸 1 张牌' },
    { key: 'yixue', label: '以血还血', desc: '己方角色回复体力后，对随机一名敌方角色造成 1 点伤害' },
    { key: 'cangfeng', label: '藏锋敛锐', desc: '己方角色满体力时可以使用【桃】，改为增加 1 点护甲；手牌上限 +护甲数', rarity: 'rare' },
]

/** 战法组合落到建局参数的效果（战法以 label 入队） */
export function tacticEffects(tactics: string[]): TacticEffects {
    const out: TacticEffects = {}
    if (tactics.includes('士气剥夺')) out.enemyMaxHp = (out.enemyMaxHp ?? 0) - 1
    if (tactics.includes('招募后勤')) {
        out.warmHand = (out.warmHand ?? 0) - 2
        out.warmDraw = (out.warmDraw ?? 0) + 1
    }
    if (tactics.includes('以战养战')) out.onKillHeal = (out.onKillHeal ?? 0) + 1
    if (tactics.includes('胆量剥夺')) out.enemySlashMinus = (out.enemySlashMinus ?? 0) + 1
    if (tactics.includes('隔山打牛')) out.ignoreEnemyArmor = true
    if (tactics.includes('潜龙在渊')) out.warmSlashPlus = (out.warmSlashPlus ?? 0) + 1
    if (tactics.includes('淬血')) out.cuixueDraw = (out.cuixueDraw ?? 0) + 1
    if (tactics.includes('屯粮积草')) out.stockpile = (out.stockpile ?? 0) + 1
    if (tactics.includes('破釜沉舟')) out.lastStandDamage = (out.lastStandDamage ?? 0) + 1
    if (tactics.includes('空城之计')) out.emptyHandGuard = (out.emptyHandGuard ?? 0) + 1
    if (tactics.includes('严刑峻法')) out.firstHitBonus = (out.firstHitBonus ?? 0) + 1
    if (tactics.includes('按兵不动')) out.holdFireRounds = (out.holdFireRounds ?? 0) + 1
    if (tactics.includes('反客为主')) out.onEnemyDeathDraw = (out.onEnemyDeathDraw ?? 0) + 1
    if (tactics.includes('哀兵必胜')) out.onWarmDownDraw = (out.onWarmDownDraw ?? 0) + 2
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
        out.warmDrawMinus = (out.warmDrawMinus ?? 0) + 1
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
    /** 预备席：招募到的武将一律先到这里，上阵与否由玩家决定 */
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
    /** 本次商店已购商品 key（每店每件限购一次） */
    shopBought: string[]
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

/** 主将三选一：从将池随机三名 */
export function mainGeneralCandidates(seed: number, count = 3): string[] {
    setRandomSeed(seed)
    const pool = getGeneralPool().map(g => g.id)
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
    // 卧薪尝胆的加成最多把上限抬到 5，且不会压低原本就高于 5 的武将
    const withBonus = bonus > 0 ? Math.max(base, Math.min(5, base + bonus)) : base
    return Math.max(1, withBonus - (run.maxHpPenalty ?? 0))
}

function skillLabel(skillId: string): string {
    return getSkillDefById(skillId)?.name ?? skillId
}

export function createRun(seed: number, difficulty: Difficulty, mainGeneralId?: string, interactive = false): RunState {
    setRandomSeed(seed)
    const candidates = mainGeneralCandidates(seed)
    const main = mainGeneralId && getGeneralById(mainGeneralId) ? mainGeneralId : candidates[0]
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
        deckTrims: 0,
        interactive,
        log: [],
    }
    const name = getGeneralById(main)?.name ?? main
    run.log.push(`难度 ${difficulty}，主将【${name}】，牌堆 ${run.deck.length} 张`)
    return run
}

/** 当前可选节点 */
export function nextChoices(run: RunState): MapNode[] {
    return nextNodes(run.actMap, run.current)
}

export interface BattleSpec {
    enemies: string[]
    boss: boolean
    extraMaxHp: number
    extraHand: number
    /** 难度 2：敌方摸牌阶段摸牌数 +1 */
    extraDraw: number
    /** 本战役是否用休整替代阵亡（虎牢关 / 剑阁 / 逍遥津） */
    rest: boolean
    /** 特殊行动：该首领不参与常规座次，在我方每名角色行动后插入一次 */
    special?: string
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
    /** 开局装备（消耗一次次数） */
    equip: { index: number; card: Card }[]
    /** 开局额外手牌（消耗一次次数） */
    extraHandCards: { index: number; card: Card }[]
    /** 战法落到建局参数的效果 */
    tactic: TacticEffects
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
    /** 敌方先手（逍遥津·孙权 / 乌巢·曹操） */
    enemyFirst?: boolean
    /** 我方主将开局装备【八卦阵】（街亭·蜀军） */
    warmArmorGift?: number
    /** 敌方全体手牌上限 -N（街亭·魏军） */
    enemyHandLimitMinus?: number
    /** 敌方【杀】指定我方后我方全体摸 N（草船借箭·孔明） */
    enemySlashDraw?: number
    /** 我方全体体力上限 +N（乌巢·袁绍） */
    warmMaxHpBonus?: number
    /** 赤壁·曹操：连环 */
    warmChain?: boolean
    /** 定军山·黄忠 / 下邳·吕布：我方【杀】无距离限制 */
    warmSlashNoRange?: boolean
    /** 界桥·麴义 / 下邳·吕布：每轮首杀不可闪避 */
    warmAvoidSlash?: boolean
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
    warmSlashBonus?: number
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

interface Campaign {
    name: string
    boss: string
    pool: string[]
    /** 该战役是否用休整替代阵亡；其余战役阵亡即减员，不回场 */
    rest: boolean
    /** 首领关的胜利条件 */
    bossVictory: VictorySpec
    /** 护卫目标（NPC） */
    npcId?: string
    /** 首领拥有插入行动（虎牢关的吕布） */
    specialActor?: string
    /** 首领阶段转换：体力降到阈值时暴怒（虎牢关） */
    bossPhase?: PhaseShiftSpec
    /** 首领的开局装备（加牌池 key） */
    bossEquip?: string[]
    /** 首领自带的战法 */
    bossTactics?: string[]
}

/**
 * 每幕对应的真实战役。只使用将池里真实存在的武将；
 * 原本缺员的战役用同阵营参战武将顶替，不新增武将。
 */
const CAMPAIGNS: Record<number, Campaign> = {
    1: {
        name: '虎牢关',
        boss: 'lvbu',
        // 董卓军（190）：吕布是本关首领，池里不再放其高级形态
        pool: ['huaxiong_jie', 'lisu', 'zhangliao', 'jiaxu'],
        rest: true,
        // 牵制：连续 2 个吕布行动轮未对我方造成伤害；吕布累计 2 次击破则失败
        bossVictory: { kind: 'tieUp', streak: 2, loseOnBroken: 2, rounds: 12 },
        specialActor: 'lvbu',
        // 体力降到 3 立即暴怒：回复至 5、行动序重置、伤害 +1
        bossPhase: { hpAt: 3, healTo: 5, damageBonus: 1, resetOrder: true },
        bossEquip: ['fangtian'],
        bossTactics: ['潜龙在渊'],
    },
    2: {
        name: '宛城',
        boss: 'zhangxiu',
        // 张绣军 + 刘表援军；张绣本身是本关首领，池里不重复
        pool: ['jiaxu', 'wenpin'],
        rest: false,
        // 护卫：曹操存活 5 个己方轮次
        bossVictory: { kind: 'guard', rounds: 5, loseOnBroken: 3 },
        npcId: 'caocao',
    },
    3: {
        name: '守卫剑阁',
        boss: 'dengai',
        // 守剑阁：玩家守蜀，敌方是钟会伐蜀的魏军；邓艾是本关首领，池里不重复
        pool: ['zhonghui_zu', 'wangji', 'zhongyu_zu', 'wenyang', 'zhonghui_jie'],
        rest: true,
        // 坚守：撑到第 6 个己方轮次
        bossVictory: { kind: 'survive', rounds: 6, loseOnBroken: 3 },
    },
}

function campaignFor(act: number): Campaign {
    return CAMPAIGNS[act] ?? CAMPAIGNS[1]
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

/** 普通战斗的敌人池：2013 经典版里强度一般的武将，给玩家开局发育空间 */
function weakEnemyIds(count: number): string[] {
    const pool = getGeneralPool('classic2013').map(g => g.id)
    return shuffleInPlace([...pool]).slice(0, count)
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
    warmArmorGift?: number
    enemyHandLimitMinus?: number
    enemySlashDraw?: number
    warmMaxHpBonus?: number
    warmChain?: boolean
    /** 我方【杀】无距离限制 */
    warmSlashNoRange?: boolean
    /** 每轮首杀不可闪避 */
    warmAvoidSlash?: boolean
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
    warmSlashBonus?: number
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
        warmChain: true,
    },
    // 街亭：蜀军上山扎营，魏军断其汲道
    jieting_shu: {
        name: '街亭·蜀军',
        env: '据山扎营：我方主将开局装备【八卦阵】',
        squad: 'squad',
        victory: KILL_VICTORY,
        warmArmorGift: 1,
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
        warmMaxHpBonus: 1,
    },
    // 定军山：黄忠居高临下斩将；夏侯渊分兵救火
    dingshan_huangzhong: {
        name: '定军山·黄忠',
        env: '居高临下：我方【杀】无距离限制；击破敌方体力上限最高的武将即胜',
        squad: 'squad',
        victory: { kind: 'decapitate', decapitate: 'highest', loseOnBroken: 3 },
        warmSlashNoRange: true,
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
        warmSlashNoRange: true,
        warmAvoidSlash: true,
    },
    // 界桥：麴义弩兵破骑，公孙瓒白马突阵
    jieqiao_quyi: {
        name: '界桥·麴义',
        env: '强弩伏盾：每个己方轮次首张【杀】不能被【闪】响应',
        squad: 'squad',
        victory: KILL_VICTORY,
        warmAvoidSlash: true,
    },
    jieqiao_gongsun: {
        name: '界桥·公孙瓒',
        env: '白马义从：我方【杀】无距离限制；第 1 个己方轮次我方伤害 +1',
        squad: 'squad',
        victory: KILL_VICTORY,
        warmSlashNoRange: true,
        mods: t => ({ ...t, nightRaid: (t.nightRaid ?? 0) + 1 }),
    },
    // 潼关：马超铁骑冲阵，曹操渭南离间
    tongguan_machao: {
        name: '潼关·马超',
        env: '铁骑冲阵：我方【杀】无距离限制，命中后令目标下一回合不能使用【杀】',
        squad: 'squad',
        victory: KILL_VICTORY,
        warmSlashNoRange: true,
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
        warmSlashBonus: 1,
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
        mods: t => ({ ...t, onWarmDownDraw: (t.onWarmDownDraw ?? 0) + 2 }),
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
        warmMaxHpBonus: 1,
    },
    // 晋灭吴：王濬楼船顺江而下
    jinguow_wangjun: {
        name: '晋灭吴·王濬',
        env: '楼船顺流：我方【杀】无距离限制；敌方每减员一人，我方全体摸 1 张牌',
        squad: 'squad',
        victory: KILL_VICTORY,
        warmSlashNoRange: true,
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
            onWarmDownDraw: (t.onWarmDownDraw ?? 0) + 1,
        }),
    },
    yanzhou_lvbu: {
        name: '兖州·吕布',
        env: '濮阳反复：每个己方轮次首张【杀】不能被【闪】响应',
        squad: 'squad',
        victory: KILL_VICTORY,
        warmAvoidSlash: true,
    },
    sunce_jiangdong: {
        name: '平江东·孙策',
        env: '转斗千里：我方【杀】无距离限制；敌方每减员一人，我方全体摸 1 张牌',
        squad: 'squad',
        victory: KILL_VICTORY,
        warmSlashNoRange: true,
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
        warmSlashBonus: 1,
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
        warmSlashNoRange: true,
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
    yiling_luxun: ['liubei', 'zhaoyun_jing', 'weiyan', 'machao', 'huangquan_jing', 'maliang'],
    xiapi_caocao: ['lvbu', 'chengong', 'chengong_sp', 'diaochan', 'zhangliao', 'gaoshun_jie'],
    xiapi_lvbu: ['caocao', 'yujin_mou', 'xiahoudun_jing', 'xuchu_jie', 'xunyu', 'yuejin'],
    jieqiao_quyi: ['zhaoyun_jing', 'liubei', 'guanyu', 'zhangfei', 'tianchou', 'qianzhao'],
    jieqiao_gongsun: ['quyi', 'yanliangwenchou_jie', 'gaolan', 'jushou_jie', 'tianfeng_shi', 'guotu_jie'],
    tongguan_machao: ['caocao', 'xuhuang_xing', 'xuchu_jie', 'jiaxu', 'zhanghe_jie', 'caoren_mou'],
    tongguan_caocao: ['machao_mou', 'machao_zhuan', 'machao_sp', 'pangde', 'madai', 'madai_xing'],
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
    taoxi_wangjing: ['jiangwei', 'zhangyi', 'zhangyi_jing', 'luoxian', 'qiaozhou', 'zhugezhan'],
    duangu_dengai: ['jiangwei', 'zhangyi', 'zhangyi_jing', 'zhugezhan', 'luoxian', 'qiaozhou'],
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
    yizhou_liubei: ['fazheng_jie', 'liyan', 'xujing', 'huangquan_jing', 'mengda', 'zhangsong_jie'],
    wancheng_sunquan: ['zhangliao', 'lidian_jie', 'yuejin', 'yujin_mou', 'xiahoudun_jing', 'manchong_jie'],
    hanzhong_liubei: ['caocao', 'xiahouyuan', 'zhanghe_sp', 'xuhuang_xing', 'guohuai_jie', 'manchong_jie'],
    xiangfan_guanyu: ['caoren_mou', 'pangde', 'yujin_mou', 'xuhuang_xing', 'manchong_jie', 'zhanghe_jie'],
    xiangfan_caoren: ['guanyu', 'guanping', 'zhoucang', 'mizhu', 'zhangfei', 'zhaoyun_jing'],
    jingzhou_lvmeng: ['guanyu', 'guanping', 'zhoucang', 'mizhu', 'zhangfei', 'zhaoyun_jing'],
    jingzhou_guanyu: ['lvmeng_jie', 'luxun_jie', 'zhuran_jie', 'jiangqin', 'handang_jie', 'zhoutai'],
    nanzhong_kongming: ['menghuo_sp', 'zhurong_sp', 'zhurong_jie', 'shamoke', 'yanyan', 'mengda'],
    liaodong_simayi: ['gongsunyuan', 'guotu_jie', 'tianfeng_shi', 'yanliangwenchou_jie', 'chunyuqiong_mou', 'quyi'],
    huainan_simazhao: ['wangling_zu', 'guanqiujian', 'zhongyu_zu', 'dingfeng', 'quancong', 'sunchen'],
    huainan_zhugedan: ['wangji', 'wangji_jie', 'zhonghui_zu', 'zhongyu_zu', 'chentai_zu', 'wenyang'],
    xincheng_zhugeke: ['wangji', 'wangji_jie', 'guanqiujian', 'zhongyu_zu', 'zhonghui_zu', 'chentai_zu'],
    xincheng_zhangte: ['zhugeke', 'quancong', 'dingfeng', 'zhuran_jie', 'lukai', 'lukang'],
    houhe_dengai: ['jiangwei', 'zhangyi', 'zhangyi_jing', 'zhugezhan', 'luoxian', 'qiaozhou'],
    houhe_jiangwei: ['dengai', 'zhonghui_zu', 'wangyi', 'zhongyu_zu', 'chentai_zu', 'zhonghui_jie'],
    weimieshu_dengai: ['jiangwei', 'zhangyi', 'zhangyi_jing', 'zhugezhan', 'luoxian', 'liushan_jie'],
    weimieshu_jiangwei: ['dengai', 'zhonghui_zu', 'wangyi', 'chentai_zu', 'zhongyu_zu', 'wenyang'],
    xiling_lukang: ['yanghu', 'duyu', 'wanghun_zu', 'zhanghua', 'yanghuiyu', 'wenyang'],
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

/** 敌人配置：普通战斗取弱池，精英 / 首领取战役池；人数跟随队伍规模 */
export function battleSpecFor(run: RunState, node: MapNode, opts: BattleSetupOptions = {}): BattleSpec {
    const mods = difficultyModifiers(run.difficulty)
    const campaign = campaignFor(run.act)
    const boss = node.kind === 'boss'
    const count = Math.max(1, Math.min(3, run.roster.length))
    const base = node.kind === 'battle'
        ? weakEnemyIds(count)
        : boss
            ? [campaign.boss, ...shuffleInPlace([...campaign.pool])]
            : shuffleInPlace([...campaign.pool])
    let enemies = fillFromPool(base, count)
    if (boss && enemies.length > 0) enemies[0] = existing(campaign.boss) ? campaign.boss : enemies[0]

    // 精英特殊战役（§10 战役池）
    const specialCampaign = specialEliteFor(run, node)
    let waves: string[] | undefined
    let soloHero: string | undefined
    let soloPool: string[] | undefined
    let enemyChained = false
    let enemyFirst = false
    let warmArmorGift = 0
    let enemyHandLimitMinus = 0
    let enemySlashDraw = 0
    let warmMaxHpBonus = 0
    let warmChain = false
    let warmSlashNoRange = false
    let warmAvoidSlash = false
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
    let warmSlashBonus = 0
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
    let env: string | undefined
    let victory = boss ? campaign.bossVictory : KILL_VICTORY
    let rest = campaign.rest
    let label = `${campaign.name}·${node.kind}`
    let tactic = tacticEffects(run.tactics)
    let startHpOverride: number[] | undefined
    let specialNpcId: string | undefined
    // 敌方战法：战役首领自带 + 战役配置 + 难度 4 的额外一条
    const enemyTactics: string[] = boss ? [...(campaign.bossTactics ?? [])] : []
    const enemyEquip: { index: number; card: Card }[] = []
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
        const guards = fillFromPool(shuffleInPlace([...foePool]), 8)
        label = `精英·${def.name}`
        rest = def.rest ?? false
        victory = def.victory
        env = def.env
        enemyFirst = def.enemyFirst ?? false
        enemyChained = def.enemyChained ?? false
        warmArmorGift = def.warmArmorGift ?? 0
        enemyHandLimitMinus = def.enemyHandLimitMinus ?? 0
        enemySlashDraw = def.enemySlashDraw ?? 0
        warmMaxHpBonus = def.warmMaxHpBonus ?? 0
        warmChain = def.warmChain ?? false
        warmSlashNoRange = def.warmSlashNoRange ?? false
        warmAvoidSlash = def.warmAvoidSlash ?? false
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
        warmSlashBonus = def.warmSlashBonus ?? 0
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

        if (specialCampaign === 'duel') {
            // 斗将：双方各派一人 1v1，胜者留场，直到一方队列打空
            enemies = guards.slice(0, 3)
            run.duel ??= createDuel(run, enemies)
            const pair = nextDuelBattle(run.duel)
            if (pair) {
                enemies = [pair.coolId]
                soloHero = pair.warmId
                startHpOverride = [pair.warmHp]
            }
        }
    }

    // 难度 4：精英 / 首领额外获得一条随机战法（从敌方可结算的战法池抽）
    if (specialCampaign) enemyTactics.push(...SPECIAL_CAMPAIGNS[specialCampaign].enemyTactics ?? [])
    if (mods.eliteBossExtraTactic && (boss || node.kind === 'elite')) {
        const pool = Object.keys(ENEMY_TACTICS).filter(l => !run.tactics.includes(l))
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

    return {
        enemies,
        boss,
        extraMaxHp: mods.enemyExtraMaxHp,
        extraHand: mods.enemyExtraHand,
        extraDraw: mods.enemyExtraDraw,
        rest,
        special: boss ? campaign.specialActor : undefined,
        victory,
        npcId,
        startHp: startHpOverride ?? deploy.map(id => run.teamHp[id] ?? startingHpOf(run, id)),
        maxHp: deploy.map(id => maxHpOf(run, id)),
        skills: deploy.map(id => (run.generalSkills[id] ?? []).filter(s =>
            !(run.sealed && run.sealed.generalId === id && run.sealed.skillId === s))),
        equip: equipCard ? [{ index: 0, card: equipCard }] : [],
        extraHandCards: handCard ? [{ index: 0, card: handCard }] : [],
        tactic,
        campaignId: specialCampaign,
        waves,
        soloHero,
        enemyChained,
        enemyFirst,
        warmArmorGift,
        enemyHandLimitMinus,
        enemySlashDraw,
        warmMaxHpBonus,
        warmChain,
        warmSlashNoRange,
        warmAvoidSlash,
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
        warmSlashBonus,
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
            if (run.interactive) {
                run.pending = { kind: 'tactic', label: '宝箱：战法三选一', options: ensureTacticChoices(run) }
                return { kind: 'resolved', text: '宝箱：等待选择战法' }
            }
            ensureTacticChoices(run)
            const picked = chooseTactic(run, 0)
            return { kind: 'resolved', text: `宝箱：${picked}` }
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

/** 招募：一律进入预备席，绝不自动顶替上阵武将 */
function recruit(run: RunState, preferred?: string): string {
    const taken = new Set([...run.roster, ...run.bench])
    const candidates = [...(preferred ? [preferred] : []), ...getGeneralPool().map(g => g.id)]
        .filter(id => existing(id) && !taken.has(id))
    if (candidates.length === 0) return '没有可招募的武将'
    const picked = candidates[0]
    run.bench.push(picked)
    const name = getGeneralById(picked)?.name ?? picked
    run.log.push(`招募【${name}】进入预备席（上阵 ${run.roster.length}/${run.maxSlots}）`)
    return `招募【${name}】，进入预备席`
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
export function skillPool(run: RunState): string[] {
    const owned = new Set(Object.values(run.generalSkills).flat())
    const ids: string[] = []
    for (const def of GENERALS) {
        for (const skill of def.skills ?? []) {
            if (owned.has(skill.id)) continue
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

export function ensureTacticChoices(run: RunState): string[] {
    if (run.tacticChoices && run.tacticChoices.length > 0) return run.tacticChoices
    setRandomSeed(run.seed + run.nodesCleared * 131 + run.battlesWon * 17)
    const pool = TACTICS.map(t => t.label).filter(label => !run.tactics.includes(label))
    run.tacticChoices = shuffleInPlace([...pool]).slice(0, 3)
    return run.tacticChoices
}

export function chooseTactic(run: RunState, index: number): string {
    const choices = run.tacticChoices ?? ensureTacticChoices(run)
    const label = choices[index]
    if (!label) return '没有这个选项'
    if (!run.tactics.includes(label)) {
        run.tactics.push(label)
        if (label === '背水一战') applyWholeRunMaxHpPenalty(run, 1, '背水一战')
        if (label === '卧薪尝胆') applyWholeRunMaxHpPenalty(run, 1, '卧薪尝胆')
    }
    run.tacticChoices = null
    const text = `获得战法【${label}】`
    run.log.push(text)
    return text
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
            // 删牌 / 升级 / 加牌会进入二级选择，此时不能把 pending 重置回商品列表
            if (res.ok && !run.pending) {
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
    return `${suit}${card.value} ${card.name}`
}

/** 可删的牌（牌堆快照；真正删除按实例 id） */
export function deckRemoveCards(run: RunState): Card[] {
    return [...run.deck]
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
        run.pending = { kind: 'deckRemove', label: `${label}：选择要移除的牌`, cards: deckRemoveCards(run) }
        return '选择要移除的牌'
    }
    const entries = deckUpgradeEntries(run)
    if (entries.length === 0) return '牌堆里没有可改造的牌'
    run.pending = { kind: 'deckUpgrade', label: `${label}：选择要升级的牌`, entries }
    return '选择要升级的牌'
}

/** 整局体力上限惩罚（背水一战 / 卧薪尝胆），并把当前体力压到新上限 */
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
    kind: 'remove' | 'add' | 'upgrade' | 'tactic' | 'rareTactic' | 'skill' | 'recruit' | 'rareRecruit' | 'equip' | 'hand'
}

/** 商店实际价格：简政后全场 -20% */
export function priceOf(run: RunState, base: number): number {
    if (!run.tactics.includes('简政')) return base
    return Math.max(1, Math.round(base * 0.8))
}

/** 商店库存：牌堆精简 / 加牌各一件（每店限购一次），普通与稀有战法各一，技能一，招募两档 */
export function shopStock(run: RunState): ShopItem[] {
    setRandomSeed(run.seed + run.nodesCleared * 131)
    const stock: ShopItem[] = [
        { key: 'remove', label: '删牌：从共用牌堆移除一张', price: priceOf(run, PRICES.remove), kind: 'remove' },
        { key: 'upgrade', label: '升级：把一张基础牌换成升级版', price: priceOf(run, PRICES.upgrade), kind: 'upgrade' },
        { key: 'add', label: '加牌：牌堆加入一张无中生有', price: priceOf(run, PRICES.add), kind: 'add' },
    ]
    const common = TACTICS.find(t => t.rarity !== 'rare' && !run.tactics.includes(t.label))
    if (common) {
        stock.push({ key: `tactic:${common.label}`, label: `普通战法【${common.label}】`, price: priceOf(run, PRICES.tactic), kind: 'tactic' })
    }
    const rare = TACTICS.find(t => t.rarity === 'rare' && !run.tactics.includes(t.label))
    if (rare) {
        stock.push({ key: `rareTactic:${rare.label}`, label: `稀有战法【${rare.label}】`, price: priceOf(run, PRICES.rareTactic), kind: 'rareTactic' })
    }
    const pool = skillPool(run)
    if (pool.length > 0) {
        const skill = shuffleInPlace([...pool])[0]
        stock.push({ key: `skill:${skill}`, label: `技能【${skillLabel(skill)}】`, price: priceOf(run, PRICES.skill), kind: 'skill' })
    }
    stock.push({ key: 'recruit', label: '招募一名武将（普通）', price: priceOf(run, PRICES.recruit), kind: 'recruit' })
    stock.push({ key: 'rareRecruit', label: '招募一名战役武将（稀有）', price: priceOf(run, PRICES.rareRecruit), kind: 'rareRecruit' })
    stock.push({ key: 'equip', label: '开局装备（随机一件）', price: priceOf(run, PRICES.equip), kind: 'equip' })
    stock.push({ key: 'hand', label: '开局额外手牌（随机一张）', price: priceOf(run, PRICES.hand), kind: 'hand' })
    return stock.filter(i => !run.shopBought.includes(i.key))
}

/** 购买：返回是否成功，失败时给出原因；每店每件商品限购一次 */
export function buy(run: RunState, key: string): { ok: boolean; text: string } {
    if (run.shopBought.includes(key)) return { ok: false, text: '本店已购买过这件商品' }
    const stock = shopStock(run)
    const item = stock.find(i => i.key === key)
    if (!item) return { ok: false, text: '商店没有这件商品' }
    if (run.gold < item.price) return { ok: false, text: `金币不足（${item.price}）` }

    let detail = ''
    switch (item.kind) {
        case 'remove': {
            if (run.deck.length <= DECK_MIN) return { ok: false, text: `牌堆不能少于 ${DECK_MIN} 张` }
            run.deckTrims = 0
            run.pending = {
                kind: 'deckRemove', label: '商店：选择要移除的牌',
                cards: deckRemoveCards(run), refund: item.price, returnToShop: true,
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
        case 'recruit':
            detail = recruit(run)
            break
        case 'rareRecruit': {
            const campaign = campaignFor(run.act)
            const preferred = campaign.pool.find(id => !run.roster.includes(id) && existing(id))
            detail = recruit(run, preferred)
            break
        }
        case 'equip':
            detail = `获得开局装备【${grantConsumable(run, 'equip').label}】`
            break
        case 'hand':
            detail = `获得开局额外手牌【${grantConsumable(run, 'hand').label}】`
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
    const affordable = stock.filter(i => i.price <= run.gold)
    if (affordable.length === 0) return '金币不足，什么都没买'
    const picked = affordable.sort((a, b) => b.price - a.price)[0]
    const res = buy(run, picked.key)
    return res.ok ? res.text : res.text
}

// ── 事件 ──

/** 事件内容池：以代价换资源（§4.2） */
export function resolveEvent(run: RunState): string {
    setRandomSeed(run.seed + run.nodesCleared * 613)
    const roll = randomInt(6)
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
    // 拾得新兵：花 30 金币往共用牌堆里加一张牌
    if (run.gold < GOLD_BY_NODE.event) {
        run.gold += GOLD_BY_NODE.event
        return '金币不足，改为获得 30 金币'
    }
    run.gold -= GOLD_BY_NODE.event
    if (run.interactive) {
        run.pending = deckAddChoice(run, '事件：拾得新兵')
        return '事件：选择要加入的牌'
    }
    return grantDeckAdd(run, '拾得新兵')
}

/** 战斗结算：胜利后发金币、回写体力、推进节点；首领额外加槽并进入下一幕 */
export type BattleReport = {
    outcome: 'win' | 'lose' | 'timeout'
    warmHp?: number[]
    broken?: number
}

export function applyBattleResult(run: RunState, nodeId: string, result: BattleReport | boolean): void {
    const node = nodeById(run.actMap, nodeId)
    if (!node) return
    const outcome = typeof result === 'boolean' ? (result ? 'win' : 'lose') : result.outcome
    const warmHp = typeof result === 'boolean' ? undefined : result.warmHp
    const broken = typeof result === 'boolean' ? 0 : (result.broken ?? 0)

    // 消耗品：每场战斗结束扣一次次数，耗尽即损毁
    consumeOneBattle(run)
    // 封印只作用于刚结束的这一场
    run.sealed = null

    // 斗将：每场 1v1 单独结算，打完整条队伍才算拿下节点
    let duelSettled = false
    const duel = run.duel
    if (duel && !duel.winner && specialEliteFor(run, node) === 'duel') {
        const warmId = duel.warmAlive[0]
        const hp = warmHp?.[0] ?? (warmId ? duel.warmHp[warmId] ?? 1 : 1)
        applyDuelResult(duel, outcome === 'win' ? 'warm' : 'cool', hp)
        if (warmId) {
            const max = maxHpOf(run, warmId)
            run.teamHp[warmId] = outcome === 'win'
                ? Math.min(max, Math.max(1, duel.warmHp[warmId] ?? hp))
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
    if (warmHp && !duelSettled) {
        run.roster.forEach((id, i) => {
            const hp = warmHp[i]
            if (hp === undefined) return
            run.teamHp[id] = hp > 0 ? hp : Math.max(1, Math.floor(maxHpOf(run, id) / 2))
        })
    }
    run.brokenCount += broken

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

    // 战斗奖励：精英 / 首领必给一件消耗品，普通战斗偶尔给
    if (node.kind === 'elite' || node.kind === 'boss') {
        grantConsumable(run, randomInt(2) === 0 ? 'equip' : 'hand')
    } else if (node.kind === 'battle' && randomInt(3) === 0) {
        grantConsumable(run, randomInt(2) === 0 ? 'equip' : 'hand')
    }

    // 普通战斗的额外战利：低概率给战法三选一或一次招募
    if (node.kind === 'battle') {
        if (randomInt(4) === 0) {
            const options = ensureTacticChoices(run)
            if (run.interactive) run.pending = { kind: 'tactic', label: '战斗战利：战法三选一', options }
            else chooseTactic(run, 0)
        } else if (randomInt(5) === 0) {
            recruit(run)
        }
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

    // 卧薪尝胆：每胜一场，随机一名我方武将体力上限永久 +1（不超过 5）
    if (run.tactics.includes('卧薪尝胆') && run.roster.length > 0) {
        const lucky = run.roster[randomInt(run.roster.length)]
        const before = maxHpOf(run, lucky)
        if (before < 5) {
            run.maxHpBonus = run.maxHpBonus ?? {}
            run.maxHpBonus[lucky] = (run.maxHpBonus[lucky] ?? 0) + 1
            const after = maxHpOf(run, lucky)
            if (after > before) {
                run.log.push(`【卧薪尝胆】【${getGeneralById(lucky)?.name ?? lucky}】体力上限 ${before} → ${after}`)
            }
        }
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
        if (run.act >= 3) {
            run.cleared = true
            run.log.push('第三幕首领击败，本局通关')
            return
        }
        run.act++
        run.actMap = generateActMap(run.seed, run.act)
        run.current = null
        run.log.push(`进入第 ${run.act} 幕：${campaignFor(run.act).name}`)
        return
    }

    if (node.kind === 'elite') {
        if (run.interactive) {
            run.pending = { kind: 'tactic', label: '精英战利：战法三选一', options: ensureTacticChoices(run) }
        } else {
            ensureTacticChoices(run)
        }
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
    return { kind: 'deckRemove', label: `${label}：选择要移除的牌`, cards: deckRemoveCards(run) }
}

function deckAddChoice(run: RunState, label: string): PendingChoice {
    return { kind: 'deckAdd', label: `${label}：选择要加入的牌`, pool: deckAddPool() }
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
    warmAlive: string[]
    coolAlive: string[]
    warmHp: Record<string, number>
    coolHp: Record<string, number>
    turn: number
    winner?: 'warm' | 'cool'
}

/** 斗将开局：双方各 3 人（按 roster / 敌方列表顺序上阵） */
export function createDuel(run: RunState, enemies: string[]): DuelState {
    const warmHp: Record<string, number> = {}
    for (const id of run.roster) warmHp[id] = run.teamHp[id] ?? startingHpOf(run, id)
    return {
        warmAlive: [...run.roster],
        coolAlive: [...enemies],
        warmHp,
        coolHp: {},
        turn: 0,
    }
}

/** 取下一场 1v1 的对阵；某方无人可上时结算斗将胜负 */
export function nextDuelBattle(duel: DuelState): { warmId: string; coolId: string; warmHp: number } | undefined {
    const warmId = duel.warmAlive[0]
    const coolId = duel.coolAlive[0]
    if (!warmId || !coolId) {
        duel.winner = warmId ? 'warm' : 'cool'
        return undefined
    }
    return { warmId, coolId, warmHp: duel.warmHp[warmId] ?? 4 }
}

/** 结算一场 1v1：我方胜者留场并回复 1 点体力，败者淘汰 */
export function applyDuelResult(duel: DuelState, winner: 'warm' | 'cool', warmHp: number): void {
    if (duel.winner) return
    const warmId = duel.warmAlive[0]
    const coolId = duel.coolAlive[0]
    if (!warmId || !coolId) return
    duel.turn++
    if (winner === 'warm') {
        duel.warmHp[warmId] = Math.max(1, warmHp) + 1
        duel.coolAlive.shift()
    } else {
        duel.warmAlive.shift()
    }
    if (duel.coolAlive.length === 0) duel.winner = 'warm'
    else if (duel.warmAlive.length === 0) duel.winner = 'cool'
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
