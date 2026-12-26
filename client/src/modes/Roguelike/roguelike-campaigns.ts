/**
 * 爬塔战役配置：章节 / 特殊战役 / 战役敌人池与战役到节点的解析规则。
 */

import type { BattleSpec, RunState, Consumable } from './roguelike-run'

import { getGeneralById, getGeneralPool, type GeneralPoolVersion } from '../../engine/generals'
import { randomInt, shuffleInPlace } from '../../engine/rng'
import { PhaseShiftSpec, TacticEffects, VictorySpec } from './roguelike-battle'
import { ENEMY_TACTICS, KILL_VICTORY } from './roguelike-battle'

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
export const CAMPAIGNS: Record<number, Campaign[]> = {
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
export function campaignFor(run: RunState): Campaign {
    const list = actCampaigns(run.act)
    const hash = Math.abs((run.seed * 1103515245 + run.act * 12345) % 2147483647)
    return list[hash % list.length]
}

export function existing(id: string): boolean {
    return getGeneralById(id) !== undefined
}

export function fillFromPool(ids: string[], count: number): string[] {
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
export function dedupeEnemiesAgainst(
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

/** 普通战斗的敌人池：第一幕用 2013 经典池，第二幕混入中原战役武将，第三幕直接用魏晋战役池 */export const ACT_BATTLE_SCALE: Record<number, {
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

export function weakEnemyIds(count: number, act = 1): string[] {
    return shuffleInPlace([...actBattleEnemyPool(act)]).slice(0, count)
}

export function consumableFor(list: Consumable[]): { index: number; key: string } | undefined {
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
export interface SpecialCampaignDef {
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
            ['pangtong_jie_lianhuan'],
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
