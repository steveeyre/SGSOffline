/**
 * 角色嘲讽向量：主动能力 / 被动能力 / 健康状态 / 身份。
 *
 * 四个维度各自独立估计，再按 `TAUNT_MODEL.weights` 加权成一个标量：
 *  - active：放任不管时，这名角色能持续制造的收益（伤害、牌差、控制、回复）；
 *  - passive：攻击他时，他会反过来带来的收益（卖血、反击、防御、让敌人无法集火），
 *    以 0 为「无防」，负值表示防御强度；
 *  - health：当前体力、手牌 + 装备、距离、防具构成的生存状态；
 *  - identity：主帅这类直接决定胜负的特殊身份。
 *
 * 符号约定：active / health / identity 越大越「值得先打」，passive 越负越「不该先碰」，
 * 因此健康状态的权重在总分里取负号。`tauntBreakdown` 会逐项列出加减分来源，便于复盘。
 */
import {
    EquipmentCardName, GameState, SeatRole, SkillType, TrickCardName,
} from 'sgsoffline-shared'
import { getAttackRange } from './game-state'
import { getGeneralById } from './generals'
import { synergyWeight } from './general-meta'
import { isLordRole } from './lord-role'
import { aiArmorName, aiHasHorse } from './ai-equip'

export type GeneralView = GameState['generals'][number]

export interface TauntPreset {
    /** 主动能力基础值 0..100 */
    active: number
    /** 被动能力基础值 -100..0；0 为无防御，越负表示越难啃 */
    passive: number
    /** 每多一张手牌，主动能力增加多少（百分制；用牌型武将更高） */
    hand: number
    /** 觉醒后的主动能力增量，默认取 `TAUNT_MODEL.awakenGain` */
    awaken?: number
}

export interface TauntVector {
    /** 0..100 */
    active: number
    /** -100..0 */
    passive: number
    /** 0..100 */
    health: number
    /** 0..100 */
    identity: number
}

/** 四个维度合成总分时的权重；改动这里即可整体调参，不用再翻公式 */
export interface TauntWeights {
    /** 主动能力：正向 */
    active: number
    /** 被动能力：作用于负值，越大越保守 */
    passive: number
    /** 健康状态：作用于正值，公式里取负号 */
    health: number
    /** 身份：正向 */
    identity: number
}

export const TAUNT_WEIGHTS: TauntWeights = {
    active: 1,
    passive: 0.65,
    health: 0.45,
    /** 主帅/主公身份：统一并入嘲讽总分（100 × 1.5 = +150），供选目标直接使用 */
    identity: 1.5,
}

/**
 * 模型里的全部系数。原来散落在各个函数里的魔数集中到这里，
 * 调参时只改这一处，计算结果仍由 `tauntBreakdown` 逐项复核。
 */
export const TAUNT_MODEL = {
    /** 手牌修正：2 张以内视为基准，不奖励空手 */
    handFree: 2,
    handCap: 35,
    /** 判定区 / 翻面：主动能力发挥不充分的折减 */
    judgeOverindulgence: 25,
    judgeSupplyShortage: 15,
    flipped: 35,
    /** 限定技已用掉后的最大折减 */
    limitedCap: 20,
    /** 觉醒成长：已觉醒与「接近觉醒」两档 */
    awakenGain: 15,
    awakenReadyGain: 10,
    /** 存活队友的技能连携 */
    synergyCap: 25,
    synergyScale: 1.2,
    passiveSynergyScale: 0.7,
    /** 健康状态：体力项，主帅按更高权重计 */
    hpCommander: 60,
    hpFlank: 45,
    /** 手牌 + 装备区 */
    cardPer: 3.5,
    cardCap: 25,
    /** 防具 */
    armorEightTrigrams: 18,
    armorNioh: 15,
    armorVine: 14,
    armorOther: 12,
    /** 坐骑 */
    horsePlus: 6,
    horseMinus: 3,
    /** 距离：所有敌人都够不到 = 满额 */
    distanceCap: 30,
    /** 威胁度 0..3 的线性折算；被动防御按同比例反向折算（越难啃威胁越低） */
    threatBase: 1,
    threatPerActive: 0.018,
    threatPerPassive: 0.005,
    threatPerHealth: 0.008,
    threatCap: 3,
} as const

const clamp = (v: number, min: number, max: number): number =>
    Math.max(min, Math.min(max, v))

/**
 * 每名武将的基础预设。数值为体验向估计，不是官方数据；
 * 主动/被动只描述「技能本身」，手牌、判定区、翻面、觉醒、连携等由下面的函数动态修正。
 */
export const GENERAL_TAUNT: Record<string, TauntPreset> = {
    caocao: { active: 30, passive: -80, hand: 3 },
    simayi: { active: 40, passive: -80, hand: 3 },
    zhangliao: { active: 70, passive: 0, hand: 5 },
    guojia: { active: 25, passive: -90, hand: 2 },
    zhenji: { active: 65, passive: -45, hand: 6 },
    xiahouyuan: { active: 70, passive: 0, hand: 4 },
    xuhuang: { active: 70, passive: 0, hand: 5 },
    xiahoudun: { active: 25, passive: -95, hand: 1 },
    xiahoudun_jing: { active: 35, passive: -85, hand: 2 },
    xiahoudun_mou: { active: 45, passive: -80, hand: 2 },
    wenpin: { active: 40, passive: -70, hand: 3 },
    wenpin_jing: { active: 40, passive: -70, hand: 3 },
    liubei: { active: 70, passive: -40, hand: 5 },
    liubei_jie: { active: 70, passive: -40, hand: 5 },
    guanyu: { active: 75, passive: 0, hand: 5 },
    zhangfei: { active: 80, passive: 0, hand: 7 },
    zhugeliang: { active: 65, passive: -35, hand: 5 },
    zhaoyun_jing: { active: 75, passive: -50, hand: 4 },
    machao: { active: 75, passive: 0, hand: 3 },
    huangyueying: { active: 80, passive: 0, hand: 6 },
    jiangwei: { active: 70, passive: 0, hand: 6 },
    jiangwei_jie: { active: 70, passive: 0, hand: 6 },
    sunquan: { active: 80, passive: 0, hand: 8 },
    ganning: { active: 70, passive: 0, hand: 4 },
    huanggai: { active: 70, passive: 0, hand: 4 },
    zhouyu: { active: 75, passive: 0, hand: 5 },
    daqiao: { active: 70, passive: -40, hand: 4 },
    sunshangxiang: { active: 70, passive: 0, hand: 5 },
    sunjian: { active: 70, passive: 0, hand: 4 },
    xiaoqiao: { active: 40, passive: -75, hand: 4 },
    sunce: { active: 65, passive: -50, hand: 5 },
    zhugejin_jie: { active: 60, passive: 0, hand: 4 },
    huatuo: { active: 80, passive: -20, hand: 5 },
    lvbu: { active: 40, passive: 0, hand: 3 },
    diaochan: { active: 70, passive: 0, hand: 3 },
    pangde: { active: 75, passive: 0, hand: 3 },
    jiaxu: { active: 70, passive: -40, hand: 4 },
    chengong: { active: 65, passive: -30, hand: 4 },
    jushou: { active: 65, passive: -35, hand: 4 },
    fuwan: { active: 65, passive: 0, hand: 4 },
    zhangjiao: { active: 70, passive: -35, hand: 4 },
    zhangjiao_jie: { active: 80, passive: -50, hand: 4 },
    lidian_jie: { active: 65, passive: -25, hand: 3 },
    simayi_jing: { active: 45, passive: -80, hand: 3 },
    xuchu_jie: { active: 80, passive: 0, hand: 2 },
    dengai: { active: 70, passive: 0, hand: 7 },
    xunyou: { active: 75, passive: -35, hand: 6 },
    xunyou_jie: { active: 75, passive: -35, hand: 6 },
    wangyi: { active: 65, passive: -50, hand: 4 },
    wangji: { active: 70, passive: 0, hand: 6 },
    yuejin: { active: 70, passive: 0, hand: 3 },
    litong: { active: 70, passive: -30, hand: 4 },
    litong_jie: { active: 70, passive: -30, hand: 4 },
    caocao_jie: { active: 35, passive: -85, hand: 3 },
    dianwei_jie: { active: 75, passive: -35, hand: 3 },
    machao_jie: { active: 80, passive: 0, hand: 3 },
    machao_mou: { active: 80, passive: 0, hand: 3 },
    madai: { active: 70, passive: 0, hand: 3 },
    sunshangxiang_sp: { active: 60, passive: 0, hand: 3 },
    zhoucang: { active: 70, passive: 0, hand: 4 },
    dongyun: { active: 60, passive: -40, hand: 4 },
    yanyan: { active: 70, passive: -40, hand: 3 },
    wangping: { active: 65, passive: 0, hand: 4 },
    huangquan: { active: 60, passive: 0, hand: 4 },
    sunqian: { active: 60, passive: 0, hand: 3 },
    sunqian_jie: { active: 65, passive: 0, hand: 3 },
    lingtong: { active: 70, passive: -45, hand: 5 },
    ganning_jie: { active: 75, passive: 0, hand: 4 },
    zhouyu_jie: { active: 80, passive: 0, hand: 5 },
    luxun_jie: { active: 75, passive: -40, hand: 6 },
    guyong: { active: 65, passive: 0, hand: 6 },
    guyong_jie: { active: 65, passive: 0, hand: 6 },
    dingfeng: { active: 75, passive: 0, hand: 4 },
    dingfeng_jie: { active: 75, passive: 0, hand: 4 },
    yufan: { active: 65, passive: 0, hand: 4 },
    yufan_jie: { active: 65, passive: 0, hand: 4 },
    zumao: { active: 40, passive: -65, hand: 2 },
    zhugeke: { active: 75, passive: -30, hand: 4 },
    lingcao: { active: 70, passive: 0, hand: 5 },
    caifuren: { active: 60, passive: 0, hand: 4 },
    lvbu_jing: { active: 40, passive: 0, hand: 3 },
    liuchen: { active: 70, passive: 0, hand: 3 },
    huaxiong_jie: { active: 60, passive: -60, hand: 3 },
    weiyan: { active: 75, passive: 0, hand: 4 },
    luji: { active: 50, passive: -48, hand: 2 },
    haozhao: { active: 60, passive: 0, hand: 4 },
    xuyou: { active: 80, passive: 0, hand: 8 },
    handang_jie: { active: 70, passive: 0, hand: 5 },
    fazheng_jie: { active: 65, passive: -50, hand: 4 },
    masu_jie: { active: 65, passive: 0, hand: 4 },
    zhongyao: { active: 70, passive: 0, hand: 6 },
    chengpu: { active: 65, passive: -25, hand: 3 },
    cenhun: { active: 60, passive: 0, hand: 5 },
    guotu_jie: { active: 65, passive: -35, hand: 5 },
    xiahoushi: { active: 65, passive: 0, hand: 3 },
    gongsunyuan_jie: { active: 65, passive: 0, hand: 3 },
    quancong: { active: 60, passive: -33, hand: 3 },
    xiahouyuan_jie: { active: 75, passive: 0, hand: 4 },
    caoren_mou: { active: 40, passive: -60, hand: 4 },
    caoren_sp: { active: 45, passive: -75, hand: 3 },
    guanyinping: { active: 70, passive: 0, hand: 5 },
    chenqun: { active: 60, passive: 0, hand: 6 },
    xunyu: { active: 68, passive: -28, hand: 3 },
    zhurong_jie: { active: 65, passive: 0, hand: 3 },
    liushan_jie: { active: 50, passive: -30, hand: 3 },
    zhangzhaozhanghong_jie: { active: 60, passive: 0, hand: 3 },
    dongzhuo: { active: 50, passive: 0, hand: 3 },
    pangtong_jie: { active: 65, passive: -40, hand: 4 },
    yanliangwenchou_jie: { active: 75, passive: 0, hand: 4 },
    wolong: { active: 70, passive: -40, hand: 5 },
    zhoufei_jie: { active: 60, passive: 0, hand: 5 },
    lusu_jie: { active: 95, passive: 0, hand: 9 },
    bulianshi_jie: { active: 60, passive: 0, hand: 5 },
    kuailiangkuaiyue: { active: 65, passive: -35, hand: 5 },
    gaoshun_jie: { active: 80, passive: 0, hand: 3 },
    zhoufang: { active: 65, passive: 0, hand: 4 },
    zhugeliang_jie: { active: 70, passive: -45, hand: 5 },
    sunjian_jie: { active: 75, passive: -45, hand: 4 },
    sunce_jie: { active: 70, passive: -50, hand: 5 },
    guojia_jie: { active: 30, passive: -90, hand: 2 },
    huatuo_jie: { active: 85, passive: -20, hand: 6 },
    diaochan_jie: { active: 75, passive: 0, hand: 3 },
    xuhuang_jie: { active: 75, passive: 0, hand: 5 },
    huangyueying_jie: { active: 85, passive: 0, hand: 7 },
    zhangliao_jie: { active: 75, passive: 0, hand: 5 },
    zhangliao_mou: { active: 78, passive: 0, hand: 6 },
    zhenji_jie: { active: 70, passive: -45, hand: 6 },
    huanggai_jie: { active: 70, passive: 0, hand: 4 },
    pangde_jie: { active: 80, passive: 0, hand: 3 },
    jiaxu_jie: { active: 75, passive: -40, hand: 4 },
    chengong_jie: { active: 70, passive: -30, hand: 4 },
    sunshangxiang_jie: { active: 75, passive: 0, hand: 5 },
    xuezong: { active: 65, passive: 0, hand: 5 },
    jiangqin: { active: 60, passive: 0, hand: 5 },
    zhoucang_jie: { active: 65, passive: 0, hand: 4 },
    daqiao_jie: { active: 75, passive: -40, hand: 4 },
    chengpu_jie: { active: 65, passive: -25, hand: 3 },
    caifuren_jie: { active: 65, passive: 0, hand: 4 },
    caoxiu_jie: { active: 75, passive: 0, hand: 4 },
    wangyi_jie: { active: 50, passive: -50, hand: 2 },
    zhangfei_jie: { active: 85, passive: 0, hand: 7 },
    taishici_jie: { active: 65, passive: 0, hand: 3 },
    guohuai_jie: { active: 60, passive: 0, hand: 5 },
    sunxiu_jie: { active: 60, passive: 0, hand: 3 },
    zhuhuan: { active: 70, passive: 0, hand: 4 },
    huangzhong_jie: { active: 75, passive: 0, hand: 4 },
    zhuzhi_jie: { active: 60, passive: -50, hand: 4 },
    zhugezhan: { active: 65, passive: -35, hand: 4 },
    zhangxiu: { active: 75, passive: 0, hand: 3 },
    liru: { active: 70, passive: 0, hand: 3 },
    lisu: { active: 35, passive: -55, hand: 4 },
    xujing: { active: 60, passive: 0, hand: 4 },
    quyi: { active: 70, passive: 0, hand: 3 },
    zhonghui_jie: { active: 70, passive: -50, hand: 6 },
    zhangchunhua_jie: { active: 70, passive: -40, hand: 5 },
    zhangsong_jie: { active: 65, passive: 0, hand: 6 },
    fuhuanghou_jie: { active: 60, passive: -60, hand: 4 },
    zhuran_jie: { active: 70, passive: -40, hand: 5 },
    caochong_jie: { active: 45, passive: -75, hand: 3 },
    mizhu: { active: 60, passive: -40, hand: 6 },
    caorui: { active: 60, passive: -45, hand: 5 },
    guanqiujian: { active: 65, passive: 0, hand: 4 },
    hanhaoshihuan: { active: 65, passive: 0, hand: 4 },
    zhaoyun_shen: { active: 75, passive: -85, hand: 6 },
    zhaoyun_shan: { active: 70, passive: -75, hand: 6 },
    caoang: { active: 60, passive: -70, hand: 4 },
    qinmi: { active: 60, passive: -60, hand: 4 },
    kanze: { active: 60, passive: -40, hand: 5 },
    zhanghuyuechen: { active: 65, passive: 0, hand: 5 },
    chenlin: { active: 70, passive: 0, hand: 5 },
    hetaihou: { active: 60, passive: 0, hand: 4 },
    sunluyu: { active: 60, passive: -60, hand: 4 },
    shamoke: { active: 75, passive: 0, hand: 8 },
    caochun: { active: 75, passive: 0, hand: 3 },
    caiwenji_sp: { active: 50, passive: -70, hand: 4 },
    lusu_shen: { active: 90, passive: 0, hand: 9 },
    sunchen: { active: 70, passive: 0, hand: 5 },
    peixiu: { active: 65, passive: 0, hand: 5 },
    panjun: { active: 60, passive: -45, hand: 4 },
    lingju: { active: 65, passive: 0, hand: 4 },
    baoxin: { active: 60, passive: -50, hand: 4 },
    chengyu: { active: 55, passive: -70, hand: 4 },
    chengyu_sp: { active: 55, passive: -75, hand: 4 },
    xizhicai: { active: 55, passive: -80, hand: 4 },
    liuxie: { active: 50, passive: -50, hand: 4 },
    lifeng: { active: 50, passive: 0, hand: 4 },
    wuguotai_jie: { active: 55, passive: -45, hand: 4 },
    zhuran_mou: { active: 65, passive: -50, hand: 4 },
    // ── 乱斗池新增（按定位给基础预设，手牌/体力/装备的动态修正仍由下面的函数叠加）──
    // 辅助
    bianyue: { active: 55, passive: -25, hand: 4 },
    buzhi: { active: 60, passive: 0, hand: 5 },
    caomao_sp: { active: 65, passive: -20, hand: 4 },
    diaochan_sp: { active: 60, passive: -20, hand: 4 },
    luyusheng: { active: 60, passive: -20, hand: 5 },
    shenpei: { active: 60, passive: -50, hand: 4 },
    weizi: { active: 60, passive: -20, hand: 4 },
    xunyu_zu: { active: 65, passive: -40, hand: 4 },
    guojia_mou: { active: 35, passive: -85, hand: 3 },
    liuba: { active: 65, passive: 0, hand: 6 },
    wangchen_zu: { active: 70, passive: 0, hand: 6 },
    wangji_jie: { active: 70, passive: 0, hand: 6 },
    // 控制
    caopi_jie: { active: 60, passive: -30, hand: 4 },
    chengong_sp: { active: 65, passive: -35, hand: 4 },
    fuhuanghou_sp: { active: 65, passive: -25, hand: 5 },
    jianggan_sp: { active: 65, passive: 0, hand: 5 },
    liufeng_sp: { active: 65, passive: -40, hand: 4 },
    luxun_shan: { active: 70, passive: -30, hand: 5 },
    luxun_mou: { active: 70, passive: -20, hand: 5 },
    yangfeng: { active: 55, passive: -15, hand: 4 },
    luxun_sp: { active: 65, passive: -30, hand: 5 },
    lvboshe: { active: 65, passive: -30, hand: 4 },
    xusheng: { active: 70, passive: 0, hand: 4 },
    zhangjiao_zhi: { active: 70, passive: -35, hand: 4 },
    zhangyu: { active: 70, passive: 0, hand: 5 },
    // 菜刀 / 肉盾
    dianwei_mou: { active: 80, passive: 0, hand: 5 },
    guanhai: { active: 75, passive: 0, hand: 4 },
    guanyu_sp: { active: 80, passive: 0, hand: 5 },
    huatuo_sp: { active: 80, passive: 0, hand: 4 },
    madai_xing: { active: 80, passive: 0, hand: 3 },
    wenqin: { active: 75, passive: 0, hand: 4 },
    wenyang_sp: { active: 80, passive: 0, hand: 4 },
    wuban_zu: { active: 75, passive: 0, hand: 4 },
    zhaoyun: { active: 75, passive: -40, hand: 4 },
    zhuji: { active: 75, passive: 0, hand: 4 },
    yanfuren: { active: 70, passive: -20, hand: 3 },
    caoren: { active: 60, passive: -55, hand: 3 },
    zhaoyun_jie: { active: 45, passive: -70, hand: 4 },
    xingganning: { active: 75, passive: 0, hand: 4 },
    // 直伤
    jiaxu_sp: { active: 80, passive: -40, hand: 4 },
    liubei_sp: { active: 70, passive: 0, hand: 4 },
    mifang: { active: 65, passive: -30, hand: 3 },
    menghuo_jie: { active: 70, passive: -40, hand: 3 },
    xiahourong: { active: 70, passive: 0, hand: 4 },
    xunyu_sp: { active: 75, passive: -30, hand: 4 },
    yuejin_jie: { active: 70, passive: 0, hand: 4 },
    zhugeke_jie: { active: 75, passive: -30, hand: 4 },
}

const FALLBACK_PRESET: TauntPreset = { active: 60, passive: 0, hand: 3 }

export function tauntPresetOf(generalId: string): TauntPreset {
    return GENERAL_TAUNT[generalId] ?? FALLBACK_PRESET
}

function skillsOf(g: GeneralView) {
    return getGeneralById(g.generalId)?.skills ?? []
}

/** 觉醒条件的种类：按武将静态技能表决定一次，之后每次只比动态数值 */
type AwakenKind =
    | 'none' | 'jiangwei' | 'sunce_jie' | 'sunce' | 'dengai' | 'sp_sunshangxiang'
    | 'lvbu_jing' | 'zhonghui' | 'guanqiujian' | 'hp_line'

/**
 * 一名武将「不会变」的那部分：嘲讽基础值、技能表、限定技 id、觉醒种类。
 *
 * 嘲讽向量每次调用都在重扫技能数组（`filter` 找限定技、`find` 找觉醒技、`some` 判觉醒），
 * 而推演里一局几万个世界、每个决策几十条候选，这些数组扫描纯属重复劳动——
 * 它们只跟武将 id 有关，跟局面无关。剖面里主动维度这一条链占 11.9%。
 * 按 generalId 建档，一次算完，之后只查表。
 *
 * 注意：这里刻意沿用原来「只看静态武将表」的口径，不读角色实例上的 acquired/temp 技能。
 * 换句话说这是一次纯性能改动，嘲讽口径一个字节都不动。
 */
interface GeneralProfile {
    preset: TauntPreset
    skills: ReturnType<typeof skillsOf>
    limitedIds: string[]
    awaken?: ReturnType<typeof skillsOf>[number]
    awakenKind: AwakenKind
}

const PROFILE_CACHE = new Map<string, GeneralProfile>()

const AWAKEN_KIND_BY_SKILL: Record<string, AwakenKind> = {
    jiangwei_zhiji: 'jiangwei',
    sunce_jie_hunzi: 'sunce_jie',
    sunce_hunzi: 'sunce',
    dengai_zaoxian: 'dengai',
    sp_sunshangxiang_fanxiang: 'sp_sunshangxiang',
    lvbu_jing_zhanshen: 'lvbu_jing',
    zhonghui_zili: 'zhonghui',
    guanqiujian_hongju: 'guanqiujian',
}

function profileOf(generalId: string): GeneralProfile {
    const hit = PROFILE_CACHE.get(generalId)
    if (hit) return hit
    const skills = skillsOf({ generalId } as GeneralView)
    const awaken = skills.find((s) => s.type === SkillType.AWAKENED)
    const profile: GeneralProfile = {
        preset: tauntPresetOf(generalId),
        skills,
        limitedIds: skills.filter((s) => s.type === SkillType.LIMITED).map((s) => s.id),
        awaken,
        awakenKind: !awaken ? 'none' : (AWAKEN_KIND_BY_SKILL[awaken.id] ?? 'hp_line'),
    }
    PROFILE_CACHE.set(generalId, profile)
    return profile
}

/** 存活队友带来的技能连携增幅，封顶 `synergyCap` */
function allySynergy(state: GameState, g: GeneralView): number {
    let sum = 0
    for (const ally of state.generals) {
        if (ally === g || !ally.alive || ally.faction !== g.faction) continue
        sum += synergyWeight(g.generalId, ally.generalId)
    }
    return Math.min(TAUNT_MODEL.synergyCap, sum * TAUNT_MODEL.synergyScale)
}

/** 觉醒条件是否已经接近完成；不同武将的触发条件不同，不能用统一的血线代替 */
function awakeningReady(state: GameState, g: GeneralView): boolean {
    switch (profileOf(g.generalId).awakenKind) {
        case 'none': return false
        case 'jiangwei': return g.hand.length === 0
        case 'sunce_jie': return g.hp <= 2
        case 'sunce': return g.hp === 1
        case 'dengai': return (g.generalPile?.length ?? 0) >= 3
        case 'sp_sunshangxiang': {
            return state.generals.some((a) => a.alive && a.hp < a.maxHp &&
                (g.liangzhuHelped ?? []).includes(a.generalId))
        }
        case 'lvbu_jing': {
            return g.hp < g.maxHp && state.generals.some((a) => !a.alive && a.faction === g.faction)
        }
        case 'zhonghui': return (g.generalPile?.length ?? 0) >= 3
        case 'guanqiujian': return (g.generalPile?.length ?? 0) >= 2
        default: return g.hp <= 2
    }
}

/** 嘲讽向量的一个加分项：标签 + 数值，单位与所在维度一致 */
export interface TauntTerm {
    label: string
    value: number
}

export interface TauntDimension {
    base: number
    terms: TauntTerm[]
    total: number
}

/** 主动能力：放任不管时能持续制造的收益（伤害 / 牌差 / 控制 / 回复的综合强度） */
function activeDetail(state: GameState, g: GeneralView): TauntDimension {
    const profile = profileOf(g.generalId)
    const preset = profile.preset
    const terms: TauntTerm[] = []

    // 用牌能力强的武将，手牌越多越能发挥；TAUNT_MODEL.handFree 张以内是基准，不奖励空手
    const handBonus = Math.min(
        TAUNT_MODEL.handCap,
        preset.hand * Math.max(0, g.hand.length - TAUNT_MODEL.handFree),
    )
    if (handBonus > 0) terms.push({ label: '手牌充足', value: handBonus })

    // 乐不思蜀直接废掉出牌阶段，兵粮寸断只削摸牌
    if (g.judgeZone.some((c) => c.name === TrickCardName.OVERINDULGENCE)) {
        terms.push({ label: '乐不思蜀', value: -TAUNT_MODEL.judgeOverindulgence })
    }
    if (g.judgeZone.some((c) => c.name === TrickCardName.SUPPLY_SHORTAGE)) {
        terms.push({ label: '兵粮寸断', value: -TAUNT_MODEL.judgeSupplyShortage })
    }
    if (g.flipped) terms.push({ label: '翻面', value: -TAUNT_MODEL.flipped })

    // 限定技用掉后，持续收益下降；按剩余限定技比例折算
    const limitedIds = profile.limitedIds
    if (limitedIds.length > 0) {
        let used = 0
        for (const id of limitedIds) if (g.usedLimitedSkills.includes(id)) used += 1
        const penalty = -TAUNT_MODEL.limitedCap * (used / limitedIds.length)
        if (penalty !== 0) terms.push({ label: '限定技已用', value: penalty })
    }

    // 觉醒后能力提升；尚未觉醒但条件已经接近时，对手会更急着处理
    if (profile.awaken) {
        if (g.awakened) {
            terms.push({ label: '已觉醒', value: preset.awaken ?? TAUNT_MODEL.awakenGain })
        } else if (awakeningReady(state, g)) {
            terms.push({ label: '接近觉醒', value: TAUNT_MODEL.awakenReadyGain })
        }
    }

    const synergy = allySynergy(state, g)
    if (synergy > 0) terms.push({ label: '队友连携', value: synergy })

    const raw = preset.active + terms.reduce((sum, t) => sum + t.value, 0)
    return { base: preset.active, terms, total: Math.round(clamp(raw, 0, 100)) }
}

/** 被动能力：攻击他时，他会反过来带来的收益；越负越不该先碰 */
function passiveDetail(state: GameState, g: GeneralView): TauntDimension {
    const preset = profileOf(g.generalId).preset
    const terms: TauntTerm[] = []
    // 连携让小乔+郭嘉这类组合更难啃，因此继续向负方向叠加
    const synergy = allySynergy(state, g) * TAUNT_MODEL.passiveSynergyScale
    if (synergy > 0) terms.push({ label: '队友连携', value: -synergy })

    const raw = preset.passive + terms.reduce((sum, t) => sum + t.value, 0)
    return { base: preset.passive, terms, total: Math.round(clamp(raw, -100, 0)) }
}

/**
 * 健康状态：体力、手牌 + 装备、距离、防具；越高越难啃。
 * 距离按「有多少敌人根本够不到」折算，而不是只看最近的一名敌人。
 */
function healthDetail(state: GameState, g: GeneralView): TauntDimension {
    const commander = isLordRole(g.seatRole)
    const terms: TauntTerm[] = []

    const hpPart = (commander ? TAUNT_MODEL.hpCommander : TAUNT_MODEL.hpFlank)
        * (g.hp / Math.max(1, g.maxHp))
    terms.push({ label: commander ? '体力（主帅）' : '体力', value: hpPart })

    let equipped = 0
    for (const key in g.equip) if (g.equip[key as keyof typeof g.equip]) equipped += 1
    const cards = g.hand.length + equipped
    const cardPart = Math.min(TAUNT_MODEL.cardCap, cards * TAUNT_MODEL.cardPer)
    terms.push({ label: '手牌与装备', value: cardPart })

    const armor = aiArmorName(state, g)
    const armorPart = armor === EquipmentCardName.EIGHT_TRIGRAMS ? TAUNT_MODEL.armorEightTrigrams
        : armor === EquipmentCardName.NIOH_SHIELD ? TAUNT_MODEL.armorNioh
            : armor === EquipmentCardName.VINE ? TAUNT_MODEL.armorVine
                : armor ? TAUNT_MODEL.armorOther : 0
    if (armorPart > 0) terms.push({ label: '防具', value: armorPart })

    const horsePart = (aiHasHorse(state, g, 'plus') ? TAUNT_MODEL.horsePlus : 0)
        + (aiHasHorse(state, g, 'minus') ? TAUNT_MODEL.horseMinus : 0)
    if (horsePart > 0) terms.push({ label: '坐骑', value: horsePart })

    // 部分敌人无法触及（杀 / 顺手牵羊 / 兵粮寸断 / 定向技能），就少一路火力
    const enemies = state.generals.filter((e) => e.alive && e.faction !== g.faction)
    if (enemies.length > 0) {
        const ranges = enemies.map((e) => getAttackRange(e, g, state.generals))
        const unreachable = ranges.filter((r) => !r.inRange).length
        const ratio = unreachable / enemies.length
        if (ratio > 0) {
            terms.push({
                label: `距离（${unreachable}/${enemies.length} 够不到）`,
                value: TAUNT_MODEL.distanceCap * ratio,
            })
        }
    }

    const raw = terms.reduce((sum, t) => sum + t.value, 0)
    return { base: 0, terms, total: Math.round(clamp(raw, 0, 100)) }
}

/** 主动能力：放任不管时能持续制造的收益 */
export function activeAbility(state: GameState, g: GeneralView): number {
    return activeDetail(state, g).total
}

/** 被动能力：攻击他时，他会反过来带来的收益；越负越不该先碰 */
export function passiveAbility(state: GameState, g: GeneralView): number {
    return passiveDetail(state, g).total
}

/** 健康状态：体力、手牌 + 装备、距离、防具；越高越难啃 */
export function healthState(state: GameState, g: GeneralView): number {
    return healthDetail(state, g).total
}

/** 身份：主帅直接决定胜负，单独视为最高一档 */
export function identityValue(g: GeneralView): number {
    return isLordRole(g.seatRole) ? 100 : 0
}

export function tauntVector(state: GameState, g: GeneralView): TauntVector {
    return {
        active: activeAbility(state, g),
        passive: passiveAbility(state, g),
        health: healthState(state, g),
        identity: identityValue(g),
    }
}

/**
 * 完整嘲讽值：四个维度按 `TAUNT_WEIGHTS` 加权成一个标量（含主帅/主公身份）。
 * 选目标统一只看这个总分，调用方不要再单独加身份分。
 */
export function tauntScore(
    v: TauntVector, weights: TauntWeights = TAUNT_WEIGHTS,
): number {
    return Math.round(
        v.active * weights.active
        + v.passive * weights.passive
        - v.health * weights.health
        + v.identity * weights.identity,
    )
}

/** 兼容别名：与 `tauntScore` 同一个总分 */
export function overallTaunt(v: TauntVector, weights: TauntWeights = TAUNT_WEIGHTS): number {
    return tauntScore(v, weights)
}

/**
 * 0..3 的压缩威胁度：只是嘲讽向量里的主动/被动/健康三维修正后的一个子维度，
 * 不用于选目标主排序；保留给公共价值模型特征与复盘诊断。
 * 输出连续到两位小数，避免满血武将都被取整成同一个 2。
 */
export function threatLevel(state: GameState, g: GeneralView): number {
    const v = tauntVector(state, g)
    return Math.round(clamp(
        TAUNT_MODEL.threatBase
        + v.active * TAUNT_MODEL.threatPerActive
        + v.passive * TAUNT_MODEL.threatPerPassive
        - v.health * TAUNT_MODEL.threatPerHealth,
        0,
        TAUNT_MODEL.threatCap,
    ) * 100) / 100
}

/** 一名角色在「谁更该挨打」上的排序分：完整嘲讽值（身份已并入） */
function focusScore(state: GameState, g: GeneralView): number {
    return tauntScore(tauntVector(state, g))
}

/**
 * 队内集火余量：本人排序分 − 存活队友里的最高分。
 *
 * - `> 0`：他自己就是队内最该挨打的人（被集火对象，别人先打他）；
 * - `< 0`：队友的嘲讽更高，他处在相对安全的位置。
 *
 * 这不是「他现在会不会被打」的预测（那由 hpPressure 负责），
 * 而是「他按道理该不该为自保而改变留牌结构」的定位判断：
 * 被集火的人要清手牌保命，躲在后面的人更有本钱留功能牌（无懈）去救队友。
 */
export function focusMargin(state: GameState, index: number): number {
    const self = state.generals[index]
    if (!self) return 0
    const selfScore = focusScore(state, self)
    let bestAlly = -Infinity
    state.generals.forEach((g, i) => {
        if (i === index || !g.alive || g.faction !== self.faction) return
        bestAlly = Math.max(bestAlly, focusScore(state, g))
    })
    // 没有队友 = 所有火力都只能落在他身上
    return bestAlly === -Infinity ? 1000 : selfScore - bestAlly
}


/**
 * 完整拆解：四个维度的基础值与逐项加减分，外加权重与总分。
 * 只用于诊断 / 日志 / 检查，正常决策走 `tauntVector` + `tauntScore`。
 */
export interface TauntBreakdown {
    active: TauntDimension
    passive: TauntDimension
    health: TauntDimension
    identity: TauntDimension
    vector: TauntVector
    weights: TauntWeights
    score: number
}

export function tauntBreakdown(state: GameState, g: GeneralView): TauntBreakdown {
    const active = activeDetail(state, g)
    const passive = passiveDetail(state, g)
    const health = healthDetail(state, g)
    const identity: TauntDimension = { base: 0, terms: [], total: identityValue(g) }
    const vector: TauntVector = {
        active: active.total,
        passive: passive.total,
        health: health.total,
        identity: identity.total,
    }
    return {
        active, passive, health, identity, vector,
        weights: TAUNT_WEIGHTS,
        score: overallTaunt(vector),
    }
}




