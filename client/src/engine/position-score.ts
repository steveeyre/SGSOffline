/**
 * 位置评分：把“武将能力”与“座位职责”拆开，供抓将、部署与复盘共用。
 *
 * 数据来源分两层：
 * 1. **标签层**（默认）：`docs/general-tags/generals-tags.xlsx` 的十维能力向量 + 13 个座位权重，
 *    由 `npm run tags:gen` 生成到 `general-tags.ts`。位置分 = 10 × Σ(w·d) / 40，
 *    分母统一到 40 是为了让不同座位的位置分可以直接相加（布阵要枚举三人 × 三座位）。
 * 2. **回退层**：四池之外的武将（表内没有标签行）按七类定位 + 八维向量估算
 *    （`position-roles.ts` 的 `ROLE_TRAITS` / `SLOT_OVERRIDE`）。回退层只在 `hasTags(id)` 为假时生效，
 *    不会和标签层混算。
 *
 * 座位事实（引擎座次）：
 *   冷 A(0) → 冷主(1) → 冷 B(2) → 暖 B(3) → 暖主(4) → 暖 A(5)
 *
 * 位置职责按实际行动次序定义，而不是“主帅一定辅助、前锋一定输出”：
 * - 冷主帅第一个行动，目标是限制暖二连：阻断、拆牌、防御优先。
 * - 暖 B 第二个行动，形成暖二连：伤害、控制、距离优先。
 * - 冷 B 第三个行动，承接冷方连续行动：伤害、控制、持续作战。
 * - 暖主帅最后行动：回合外支援与保护优先，回合内主动进攻权重低。
 * - 冷 A / 暖 A 分别沿用两边的边锋职责，只按先手/后手做小幅修正。
 */
import { Faction, GeneralDefinition, SkillType } from 'sgsoffline-shared'
import { synergyWeight } from './general-meta'
import {
    POSITION_ROLE_LABEL,
    ROLE_SLOT_BIAS,
    ROLE_TRAITS,
    SLOT_OVERRIDE,
    positionRoleOf,
    type PositionRole,
    type RoleTraits,
    type SlotKey,
} from './position-roles'
import {
    TAG_SLOT_LABELS,
    commanderGuardOf,
    hasTags,
    seatShapeOf,
    tagAbilityOf,
    tagSlotFit,
    tagSlotScore,
    type SeatShape,
    type TagSlot,
} from './tag-score'

export type Position = 'commander' | 'flankA' | 'flankB'
export type GeneralTraits = RoleTraits
export type { PositionRole, SlotKey, TagSlot }

/** 标签层位置分的系数：分母统一到 40 后的 0–70 分压到 0–35，与回退层同量级 */
export const TAG_POSITION_SCALE = 0.5

export interface PositionContext {
    faction: Faction
    /** 抓将步数，0 为首抓 */
    pickStep?: number
    /** 己方已选武将（含候选前） */
    team?: GeneralDefinition[]
    /** 对手已选武将，用于估算对位压力 */
    rival?: GeneralDefinition[]
    /**
     * 对位聚合方式。默认按对手平均能力；`worst` 按对手每一项的最大值，
     * 即假设对手会摆出最克我方的座次，用于布阵阶段的 minimax。
     */
    matchupModel?: 'average' | 'worst'
    /**
     * 显式座位：欢乐成双 / 斗地主这类“座位固定、不部署”的模式用。
     * 缺省时按 faction + position 推统率三军的六个座位。
     */
    slot?: TagSlot
}

export interface PositionScore {
    position: Position
    slot: TagSlot
    /** tags：用 xlsx 标签表；traits：表里没有该武将时的八维回退 */
    source: 'tags' | 'traits'
    role: PositionRole
    total: number
    base: number
    traitFit: number
    roleBias: number
    override: number
    synergy: number
    matchup: number
    faction: number
    reasons: string[]
    /** 表内口径的位置分（0–100），回退层为 undefined */
    tagScore?: number
}

export interface DeploymentScore {
    assignment: Record<Position, GeneralDefinition | null>
    total: number
    positions: PositionScore[]
}

export interface PickValue {
    deployGain: number
    bestPosition: Position | null
    before: number
    after: number
    reasons: string[]
}

const POSITIONS: Position[] = ['commander', 'flankA', 'flankB']

/** 冷方先行动 A，暖方先行动 B */
export function firstFlankOf(faction: Faction): 'flankA' | 'flankB' {
    return faction === Faction.COOL ? 'flankA' : 'flankB'
}

export function secondFlankOf(faction: Faction): 'flankA' | 'flankB' {
    return firstFlankOf(faction) === 'flankA' ? 'flankB' : 'flankA'
}

export function slotOf(faction: Faction, position: Position): SlotKey {
    if (position === 'commander') {
        return faction === Faction.COOL ? 'coldCommander' : 'warmCommander'
    }
    if (faction === Faction.COOL) {
        return position === 'flankA' ? 'coldFlankA' : 'coldFlankB'
    }
    return position === 'flankA' ? 'warmFlankA' : 'warmFlankB'
}

const SKILL_HINTS: Array<[RegExp, Partial<GeneralTraits>]> = [
    [/yiji|rende|jieyin|qingnang|mingce|zhichi|qice|zhiyu|huituo|mingjian|ziyuan|jujia|xianzhou|qieting|shenxing|bingyi|renxin|xianzhu|qiaoyan|qingjian/, { support: 1, anchor: 1 }],
    [/wusheng|paoxiao|tieqi|wushuang|mengjin|jianchu|qiangxi|duwu|liegong|juece|mieji|fencheng|xiongluan|quanji|jiangchi|zhanshen|lihuo|qingxi|duanbing|juedi|qiaobian/, { offense: 1 }],
    [/qixi|tuxi|guose|luoshen|fanjian|luanwu|wansha|duanliang|qianxi|tiaoxin|zongxuan|zhiyan|bingyi|weimu|kongcheng|fangzhu|yinfeng|juejing|qianxun|zhenwei/, { control: 1 }],
    [/qingguo|jijiu|longdan|jiuzhu|tianxiang|liuli|weimu|kongcheng|fangzhu|yinfeng|renxin|qiaoyan|xianzhu|juejing|buqu|ganglie|jueqing/, { survive: 1 }],
    [/mashu|shensu|qianju|feijun|duanbing|liegong|qimou/, { reach: 1 }],
    [/zhiheng|guanxing|qice|tunjian|jixi|zaoxian|shefu|yuxu|shijian|qianya/, { tempo: 1 }],
]

/**
 * 武将级量化分修正：`traitsOf` 只按「定位基础向量 + 技能名关键词 + 体力」推导，
 * 两条信息它拿不到 —— 技能的收益落在哪条轴上、技能要付什么代价。定位校验时被推翻的
 * 判断大多属于这两类（例如享乐只挡【杀】、佐军摸到的牌锁到下回合结束），
 * 不在这里掰回来，强弱分和位置分就会按「有这项能力」继续虚高或虚低。
 *
 * 按武将 id 登记而不是技能 id：同名技能（奇袭）会出现在不同武将身上，
 * 技能 id 匹配会把一处修正带到另一名武将头上。
 */
export const GENERAL_TRAIT_ADJUST: ReadonlyArray<readonly [string, Partial<GeneralTraits>]> = [
    // 刘禅：享乐是【杀】的定向防御，残局好用但挡不住直伤 / 失去体力 → 生存按弱防御计（§12.2）
    ['liushan_jie', { survive: -1, fragile: 1 }],
    // 刘协：天命是成为【杀】目标后弃两张（回合外常空手，即弃 0）摸两张，属自保续牌，不是给队友补牌（§3.1-3）
    ['liuxie', { survive: 1 }],
    // 谋沮授：佐军的三张牌默认锁到其下个回合结束（另一分支要失去 1 点体力），即期支援打折、手牌容载上升（§3.1-1）
    ['jushou_mou', { support: -1, anchor: 0.5 }],
    // 谋戏志才：薪传是己方摸 X、敌方弃 X，属团队净牌差，原判「目标净手牌不变」（§11.6-8）
    ['xizhicai_mou', { support: 0.5, control: 0.5 }],
    // 界法正：眩惑改为令他人摸两张，主分类已改辅助 / 条件补牌，支援权重跟随（§3.1-4）
    ['fazheng_jie', { support: 1.5 }],
    // 界曹植：落英收的是「其他角色」判定 / 弃置进弃牌堆的牌（含队友的梅花无懈），是团队牌流；本身没有限制对手的手段（§3.1-5）
    ['caozhi_jie', { support: 1.5, control: -1 }],
    // SP张翼：殿军每回合自伤 1 点换一个额外出牌阶段（真多刀），亢锐再把首次受伤转成摸 1 / 下一刀 +1（§13.1）
    ['zhangyi_sp', { offense: 2, tempo: 1, survive: -1 }],
    // 族吴苋：贵相把第 X 个阶段改写为出牌阶段，同样是真多刀（§13.1）
    ['wuxian_zu', { offense: 1.5, tempo: 1 }],
    // 李肃：利熏①把伤害存成「珠」，②在出牌阶段开始按珠数弃牌 / 失血 —— 是延迟付账，不是真免伤（§3.2-26、§12.4）
    ['lisu', { survive: -1.5, fragile: 1 }],
    // 潘濬：3 血无防，且公清对攻击范围 < 3 的来源把伤害调为 1、> 3 的来源反而 +1，是双刃（§3.2-21）
    ['panjun', { survive: -1, fragile: 1 }],
    // 夏侯氏 / 星董卓：台账已登记「3 血无防」（起始 3 体力、无有效减伤），量化分跟着打折；
    // 星董卓吃的是肉盾基础向量（9 + 4 体力 1.5），所以扣得更狠（§7.6、§12.7 的遗留项按此口径落地）
    ['xiahoushi', { survive: -1, fragile: 1 }],
    ['dongzhuo_xing', { survive: -1.5, fragile: 1 }],
    // SP 陈群：3 血无防，且定品判定为红时自己翻面（额外代价）
    ['chenqun_sp', { survive: -1.5, fragile: 1 }],
    // 界曹叡 / 界郭嘉 / 界荀彧：肉盾指「受伤后收益」的威慑，不减免伤害，但受伤即换价值、撑住阵线（§3.2-13 / 2 / 3）
    ['caorui', { anchor: 1 }],
    ['guojia_jie', { anchor: 1 }],
    ['xunyu', { anchor: 1 }],
    // 陈群：品第每种类别的牌、每名角色每回合各限一次，单回合可多次发动（§3.2-5）
    ['chenqun', { tempo: 1 }],
    // 戏志才：先辅让团队回血时自己也回一份（一桃两吃），属团队续航（§3.2-4）
    ['xizhicai', { support: 0.5 }],
    // 界孙休：宴诛给目标挂「诛」，该角色受到伤害时 +1（加伤），另逼其弃牌 / 交装备；§3.1-7 复核推翻了原先「不加伤」的判断
    ['sunxiu_jie', { offense: 0.5 }],
    // 秦朗：回合结束时「视为使用」的【杀】不占用出牌阶段次数，实际是多刀（§3.2-36，与 §14.4 的出杀次数口径一致）
    ['qinlang', { offense: 1 }],
    // 刘巴：3 血无防，流转 / 铸币都不减免伤害也不自保，被针对时只能靠手牌硬扛（§12.2 的口径）
    ['liuba', { survive: -1, fragile: 1 }],
    // 谋郭嘉 / 界赵云：遗计卖血换牌、龙烬濒死时接管（体力回到 2 并撑住阵线），属受伤后收益的威慑
    ['guojia_mou', { anchor: 1 }],
    ['zhaoyun_jie', { anchor: 1 }],
    // SP文鸯 / 朱绩 / 族吴班 / 关海 / 闪陆逊：「视为使用」的【杀】不占出牌阶段次数，实际是多刀
    // （与 qinlang 的口径一致；关海靠“饵”转化、族吴班未造成伤害时不计次数）
    ['wenyang_sp', { offense: 1 }],
    ['zhuji', { offense: 1 }],
    ['wuban_zu', { offense: 1 }],
    ['guanhai', { offense: 1 }],
    ['luxun_shan', { offense: 1 }],
    ['luxun_mou', { offense: 1 }],
    ['dianwei_mou', { offense: 1 }],
]

const TRAIT_CACHE = new Map<string, GeneralTraits>()

function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value))
}

/**
 * 能力向量以定位为基础，体力与技能只做小幅修正。
 * 这样同一武将的位置分可解释为“定位适配 + 个体偏差”，而不是关键词堆叠。
 */
export function traitsOf(def: GeneralDefinition): GeneralTraits {
    const cached = TRAIT_CACHE.get(def.id)
    if (cached) return cached

    const traits: GeneralTraits = { ...ROLE_TRAITS[positionRoleOf(def.id).role] }
    traits.survive += Math.max(0, def.maxHp - 3) * 1.5
    if (def.maxHp <= 3) traits.fragile += 1.5

    for (const skill of def.skills ?? []) {
        for (const [pattern, delta] of SKILL_HINTS) {
            if (!pattern.test(skill.id)) continue
            for (const [key, value] of Object.entries(delta)) {
                traits[key as keyof GeneralTraits] += value ?? 0
            }
            break
        }
        if (skill.type === SkillType.ACTIVE) traits.tempo += 0.5
        else if (skill.type === SkillType.LOCKED) traits.anchor += 0.5
        else if (skill.type === SkillType.LIMITED) traits.offense += 0.5
        else if (skill.type === SkillType.AWAKENED) traits.survive += 0.5
    }

    for (const [generalId, delta] of GENERAL_TRAIT_ADJUST) {
        if (def.id !== generalId) continue
        for (const [key, value] of Object.entries(delta)) {
            traits[key as keyof GeneralTraits] += value ?? 0
        }
    }

    for (const key of Object.keys(traits) as Array<keyof GeneralTraits>) {
        traits[key] = clamp(traits[key], 0, 10)
    }
    TRAIT_CACHE.set(def.id, traits)
    return traits
}

export type WeightProfile = Record<keyof GeneralTraits, number>

export const POSITION_WEIGHTS: Record<SlotKey, WeightProfile> = {
    coldCommander: {
        survive: 0.95, offense: 0.15, control: 1.15, support: 0.35,
        tempo: 0.65, reach: 0.15, fragile: -0.95, anchor: 0.60,
    },
    coldFlankA: {
        survive: 0.50, offense: 1.05, control: 0.80, support: 0.15,
        tempo: 0.85, reach: 0.55, fragile: -0.50, anchor: 0.15,
    },
    coldFlankB: {
        survive: 0.65, offense: 1.10, control: 0.75, support: 0.20,
        tempo: 0.55, reach: 0.60, fragile: -0.50, anchor: 0.20,
    },
    warmCommander: {
        survive: 0.95, offense: 0.10, control: 0.50, support: 1.20,
        tempo: 0.10, reach: 0.10, fragile: -0.85, anchor: 1.00,
    },
    warmFlankA: {
        survive: 0.55, offense: 1.00, control: 0.75, support: 0.20,
        tempo: 0.55, reach: 0.60, fragile: -0.50, anchor: 0.20,
    },
    warmFlankB: {
        survive: 0.45, offense: 1.20, control: 0.90, support: 0.15,
        tempo: 0.85, reach: 0.65, fragile: -0.50, anchor: 0.10,
    },
}

export const POSITION_TRAIT_SCALE = 0.85
export const POSITION_BASE: Record<SlotKey, number> = {
    coldCommander: 4,
    coldFlankA: 2,
    coldFlankB: 1.5,
    warmCommander: 4.5,
    warmFlankA: 1.5,
    warmFlankB: 2.5,
}

function seatText(slot: TagSlot): string {
    switch (slot) {
        case 'coldCommander': return '冷主帅：先手限制暖二连，控制/阻断/防御优先'
        case 'coldFlankA': return '冷先手边锋：建立冷方连续行动，输出/控制优先'
        case 'coldFlankB': return '冷后手边锋：承接冷四连，输出/减员优先'
        case 'warmCommander': return '暖主帅：最后行动，回合外支援/保护优先'
        case 'warmFlankA': return '暖后手边锋：收尾并配合暖二连'
        case 'warmFlankB': return '暖先手边锋：直接击杀冷主或破坏冷边锋'
        case 'pairSeat1': return '欢乐成双 1 号位：先手压制，回合内牌差与控制并重'
        case 'pairSeat2': return '欢乐成双 2 号位：承伤位，生存权重最高'
        case 'pairSeat3': return '欢乐成双 3 号位：爆发位，牌差与输出并重'
        case 'pairSeat4': return '欢乐成双 4 号位：续航位，生存与配合供给并重'
        case 'landlord': return '斗地主地主：单核，牌差与伤害权重最高'
        case 'farmerFirst': return '斗地主农民先动：压制与承伤均衡'
        case 'farmerSecond': return '斗地主农民后动：收尾与持续输出'
    }
}

/**
 * 对位用的四项能力：有标签读标签（O/C/S/G），没有标签回退八维向量。
 * `matchupModel: 'worst'` 取对手每一项的最大值——公式里除己方 offense/guard 外都是减项，
 * 取最大值就是对我方最不利的一手。
 */
function abilityOf(def: GeneralDefinition) {
    const tagged = tagAbilityOf(def.id)
    if (tagged) return tagged
    const traits = traitsOf(def)
    return { offense: traits.offense, control: traits.control, survive: traits.survive, support: traits.support }
}

function positionFit(
    def: GeneralDefinition,
    position: Position,
    ctx: PositionContext,
): PositionScore {
    const role = positionRoleOf(def.id).role
    const slot: TagSlot = ctx.slot ?? slotOf(ctx.faction, position)
    const shape: SeatShape = seatShapeOf(slot)
    const tagged = hasTags(def.id)

    let base = 0
    let traitFit = 0
    let roleBias = 0
    let override = 0
    let tagScore: number | undefined
    const reasons: string[] = [seatText(slot), `定位：${POSITION_ROLE_LABEL[role]}`]

    if (tagged) {
        // 标签层：位置分直接来自 xlsx（分母统一到 40，便于跨座位相加）
        tagScore = tagSlotScore(def.id, slot)
        traitFit = (tagSlotFit(def.id, slot) ?? 0) * TAG_POSITION_SCALE
        reasons.push(`标签位置分 ${tagScore!.toFixed(1)}/100（${TAG_SLOT_LABELS[slot]}）`)
        // 文聘（镇卫）：通常当主帅，敌方没有距离就够不着己方 3 人；
        // 特别情况下当边锋保护脆弱主帅（敌方更难打到主帅，代价是文聘会被敌方边锋打到）。
        if (def.id === 'wenpin' || def.id === 'wenpin_jing') {
            if (shape === 'commander') {
                override += 6
                reasons.push('镇卫主帅：通常站主帅位，敌方无距离够不着己方三人')
            } else {
                const fragileCore = (ctx.team ?? []).some((mate) => {
                    if (mate.id === def.id) return false
                    return mate.maxHp <= 3
                })
                if (fragileCore) {
                    override += 3
                    reasons.push('镇卫边锋：保护脆弱主帅，敌方更难打到主帅')
                }
            }
        }
    } else {
        // 回退层：四池之外、表里没有的武将按定位八维估算
        const legacySlot = slotOf(ctx.faction, position)
        const traits = traitsOf(def)
        const weights = POSITION_WEIGHTS[legacySlot]
        for (const key of Object.keys(weights) as Array<keyof GeneralTraits>) {
            traitFit += traits[key] * weights[key]
        }
        traitFit *= POSITION_TRAIT_SCALE
        base = POSITION_BASE[legacySlot]
        roleBias = ROLE_SLOT_BIAS[role]?.[legacySlot] ?? 0
        override = SLOT_OVERRIDE[def.id]?.[legacySlot] ?? 0
        reasons.push('表内无此武将，按定位八维回退')
    }

    let synergy = 0
    for (const mate of ctx.team ?? []) {
        if (mate.id === def.id) continue
        synergy += synergyWeight(def.id, mate.id) * (position === 'commander' ? 0.8 : 1)
    }
    synergy = Math.min(synergy, 12)

    let matchup = 0
    const rival = ctx.rival ?? []
    if (rival.length > 0) {
        const rivalAbilities = rival.map(abilityOf)
        const pick = (key: 'offense' | 'survive' | 'control') => ctx.matchupModel === 'worst'
            ? Math.max(...rivalAbilities.map((t) => t[key]))
            : rivalAbilities.reduce((sum, t) => sum + t[key], 0) / rivalAbilities.length
        const self = abilityOf(def)
        if (shape === 'commander') {
            const guard = commanderGuardOf(slot) === 'control' ? self.control : self.support
            matchup = clamp((guard + self.survive - pick('offense')) * 0.12, -2, 2)
        } else if (shape === 'firstFlank') {
            matchup = clamp((self.offense - pick('survive')) * 0.25, -2.5, 2.5)
        } else {
            matchup = clamp(
                (self.offense + self.control * 0.5 - pick('survive') - pick('control') * 0.5) * 0.18,
                -2.5,
                2.5,
            )
        }
    }

    const total = base + traitFit + roleBias + override + synergy + matchup
    if (roleBias !== 0) reasons.push(`定位适配 ${roleBias > 0 ? '+' : ''}${roleBias}`)
    if (override > 0) reasons.push(`位置先验 +${override}`)
    if (override < 0) reasons.push(`位置先验 ${override}`)
    if (synergy > 0) reasons.push(`与已选配合 +${synergy.toFixed(1)}`)
    if (matchup !== 0) reasons.push(`对位修正 ${matchup > 0 ? '+' : ''}${matchup.toFixed(1)}`)
    if (slot === 'coldCommander') reasons.push('冷方主帅第 1 回合先动、起手 4 牌')
    if (slot === 'warmCommander') reasons.push('暖方主帅起手 5 牌，但第一轮最后行动')

    return {
        position,
        slot,
        source: tagged ? 'tags' : 'traits',
        role,
        total,
        base,
        traitFit,
        roleBias,
        override,
        synergy,
        matchup,
        faction: 0,
        reasons,
        tagScore,
    }
}

export function positionScore(
    def: GeneralDefinition,
    position: Position,
    ctx: PositionContext,
): PositionScore {
    return positionFit(def, position, ctx)
}

function positionAssignments(count: number): Position[][] {
    const out: Position[][] = []
    const walk = (prefix: Position[], used: Set<Position>) => {
        if (prefix.length === count) { out.push(prefix); return }
        for (const position of POSITIONS) {
            if (used.has(position)) continue
            used.add(position)
            walk([...prefix, position], used)
            used.delete(position)
        }
    }
    walk([], new Set())
    return out
}

function combinations<T>(items: T[], count: number): T[][] {
    const out: T[][] = []
    const walk = (start: number, prefix: T[]) => {
        if (prefix.length === count) { out.push(prefix); return }
        for (let i = start; i < items.length; i++) {
            walk(i + 1, [...prefix, items[i]])
        }
    }
    walk(0, [])
    return out
}

export type PositionScoreOf = (def: GeneralDefinition, position: Position, ctx: PositionContext) => number

/**
 * 枚举“从队伍里选 min(3, 人数) 人，分配到三个位置”的全部方案。
 * 8 人池最多 336 种，选将阶段每个候选都重算也足够小。
 */
export function rankDeployments(
    team: GeneralDefinition[],
    ctx: PositionContext,
    scoreOf?: PositionScoreOf,
): DeploymentScore[] {
    const take = Math.min(3, team.length)
    if (take === 0) {
        return [{ assignment: { commander: null, flankA: null, flankB: null }, total: 0, positions: [] }]
    }

    const results: DeploymentScore[] = []
    for (const group of combinations(team, take)) {
        // 配合只在上阵的这三人之间计算；替补席不该给正选加成
        const groupCtx: PositionContext = ctx.team ? { ...ctx, team: group } : ctx
        for (const slots of positionAssignments(take)) {
            const assignment: Record<Position, GeneralDefinition | null> = {
                commander: null, flankA: null, flankB: null,
            }
            const positions: PositionScore[] = []
            let total = 0
            slots.forEach((position, index) => {
                const def = group[index]
                // 原先 score() 与 positions.push 各算一次 positionFit，同一组输入算了两遍
                const fit = positionFit(def, position, groupCtx)
                const value = scoreOf ? scoreOf(def, position, groupCtx) : fit.total
                assignment[position] = def
                positions.push({ ...fit, total: value })
                total += value
            })
            results.push({ assignment, total, positions })
        }
    }
    results.sort((a, b) => b.total - a.total)
    return results
}

export function bestDeployment(
    team: GeneralDefinition[],
    ctx: PositionContext,
    scoreOf?: PositionScoreOf,
): DeploymentScore {
    return rankDeployments(team, ctx, scoreOf)[0]
}

/**
 * 选将价值：最佳三人阵容的提升，加上替补席的小幅深度价值。
 * 替补价值不能按正选计价，否则第 4-8 抓会和前三抓抢同样的位置分。
 */
export function teamValue(
    team: GeneralDefinition[],
    ctx: PositionContext,
    scoreOf?: PositionScoreOf,
): number {
    const best = bestDeployment(team, ctx, scoreOf)
    const starters = new Set(Object.values(best.assignment).filter(Boolean).map((g) => g!.id))
    const score = (def: GeneralDefinition, position: Position, scoreCtx: PositionContext) =>
        scoreOf ? scoreOf(def, position, scoreCtx) : positionFit(def, position, scoreCtx).total
    let bench = 0
    for (const def of team) {
        if (starters.has(def.id)) continue
        bench += Math.max(...POSITIONS.map((position) => score(def, position, ctx))) * 0.12
    }
    return best.total + bench
}

/**
 * 抓将阶段用：加入该武将后，队伍最佳部署价值的提升。
 * 未进入最佳三人时提升可能为 0，此时由基础强度、配合与抢人项决定。
 */
export function pickValue(
    def: GeneralDefinition,
    ctx: PositionContext,
    scoreOf?: PositionScoreOf,
): PickValue {
    const team = ctx.team ?? []
    const before = teamValue(team, ctx, scoreOf)
    const afterTeam = [...team, def]
    const afterBest = bestDeployment(afterTeam, ctx, scoreOf)
    const after = teamValue(afterTeam, ctx, scoreOf)
    const bestPosition = POSITIONS.find((position) => afterBest.assignment[position]?.id === def.id) ?? null
    const reasons: string[] = []
    if (bestPosition) reasons.push(`最佳位置 ${bestPosition}`)
    const own = bestPosition ? positionFit(def, bestPosition, ctx) : null
    if (own) reasons.push(...own.reasons)
    return { deployGain: after - before, bestPosition, before, after, reasons }
}
