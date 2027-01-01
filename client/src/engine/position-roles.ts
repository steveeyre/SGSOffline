/**
 * 统率三军位置职责与武将定位。
 *
 * 位置职责来自实际行动次序，而不是“主帅一定辅助、前锋一定输出”：
 *   冷主 → 冷 A → 冷 B → 暖 B → 暖主 → 暖 A
 * - 冷主帅第一个行动，目标是限制暖二连，吃控制、阻断、拆牌与防御。
 * - 暖 B 第二个行动，冷主没干扰到位时形成暖二连，吃伤害、控制与距离。
 * - 冷 B 第三个行动，承接冷方连续行动，吃伤害、控制与持续作战。
 * - 暖主帅最后行动，重回合外支援与保护，而不是回合内主动进攻。
 * - 冷 A 是冷方先手边锋，暖 A 是暖方后手边锋，分别沿用两边的边锋职责。
 *
 * 布阵职责默认由流派大类（general-archetypes.ts）投影得到，见 POSITION_ROLE_BY_ARCHETYPE；
 * 只有坐位职责偏离流派默认时才在 POSITION_ROLE_BY_ID 登记覆盖条目。
 */

import { archetypeOf, type ArchetypeCategory } from './general-archetypes'

export type PositionRole = 'support' | 'card' | 'blade' | 'burst' | 'control' | 'tank' | 'heal'

export const POSITION_ROLE_LABEL: Record<PositionRole, string> = {
    support: '辅助',
    card: '牌差',
    blade: '菜刀',
    burst: '直伤',
    control: '控制',
    tank: '肉盾',
    heal: '回复',
}

export interface RoleTraits {
    survive: number
    offense: number
    control: number
    support: number
    tempo: number
    reach: number
    fragile: number
    anchor: number
}

/** 七类定位的基础能力向量；技能与体力只做小幅修正，不覆盖定位。 */
export const ROLE_TRAITS: Record<PositionRole, RoleTraits> = {
    support: { survive: 4, offense: 1, control: 4, support: 9, tempo: 4, reach: 1, fragile: 3, anchor: 7 },
    card: { survive: 4, offense: 2, control: 5, support: 6, tempo: 8, reach: 2, fragile: 3, anchor: 4 },
    blade: { survive: 5, offense: 9, control: 3, support: 1, tempo: 7, reach: 4, fragile: 4, anchor: 2 },
    burst: { survive: 3, offense: 9, control: 4, support: 1, tempo: 7, reach: 6, fragile: 6, anchor: 2 },
    control: { survive: 5, offense: 3, control: 9, support: 3, tempo: 6, reach: 3, fragile: 4, anchor: 5 },
    tank: { survive: 9, offense: 2, control: 4, support: 3, tempo: 2, reach: 1, fragile: 1, anchor: 7 },
    heal: { survive: 7, offense: 1, control: 2, support: 8, tempo: 3, reach: 1, fragile: 2, anchor: 8 },
}

/**
 * 布阵定位的**覆盖表**：只登记「偏离流派默认投影」的条目，派生得出的值与表里一致的条目不应写。
 *
 * 解析只有一处——`positionRoleOf`：
 * `POSITION_ROLE_BY_ID[id] ?? POSITION_ROLE_BY_ARCHETYPE[archetypeOf(id).category] ?? 'card'`。
 * 覆盖条目分两类：
 *   1. 坐位职责比流派默认值更细（如流派菜刀默认 `blade`，坐位更适合 `burst`），
 *      行尾注释写「流派 X（派生 Y）→ 此处按 Z」，可逐条核对；
 *   2. 完全没有流派数据的显式指定（历史遗留，保留但不再新增）。
 *
 * 与流派默认投影一致的条目已清掉（2027-01-01，161 → 71 条），表里现在只剩真正的偏离。
 *
 * 分区标题（辅助/牌差/…）是历史分组，按当时的**主分类**划分，不再与条目值严格对应；
 * 保留它们只为让 diff 能对齐，别按标题统计定位值人数。
 */
export const POSITION_ROLE_BY_ID: Record<string, PositionRole> = {
    // 辅助
    menghuo_jie: 'burst', // 流派防御（派生 tank）→ 此处按 bursturst
    xujing: 'support', // 流派牌差（派生 card）→ 此处按 supportupport
    kanze: 'support',
    baoxin: 'support',
    dengzhi: 'support',
    xushao: 'support',
    // 主分类改判为 辅助/条件补牌，定位跟随：
    // 新增武将：田畴（善刀全场发牌后压制）、崔琰（雅俊/尊嫡补牌与移装备）
    tianchou: 'support',
    // 乱斗扩充：周旋/百出偏过牌，龙怒与追命偏进攻，盈门/渐专/忍戒偏控制与续航
    luyusheng_zu: 'support',
    yangxiu_zu: 'control',
    yangzhong_zu: 'control',
    xushao_jie: 'support',
    simayi_shen: 'control',
    // 族钟氏：迂志/挟术偏控制与续航，捷谏/承启/诫厉偏过牌
    zhonghui_zu: 'control',
    // 族王氏：抚循换牌辅助、求心压制、离论过牌
    // 族荀采 / 族荀谌：烈誓直伤、点盏过牌；三恇控制

    // 牌差
    // 新增武将：郤正（耽意按相同目标补牌、文灿限制敌方用牌）
    lingtong: 'card', // 流派控制（派生 control）→ 此处按 cardard
    sunqian: 'card', // 流派辅助（派生 support）→ 此处按 cardard
    sunqian_jie: 'card', // 流派辅助（派生 support）→ 此处按 cardard
    fazheng_jie: 'card', // 流派辅助（派生 support）→ 此处按 cardard
    sunxiu_jie: 'card', // 流派控制（派生 control）→ 此处按 cardard
    zhuran_jie: 'card', // 流派控制（派生 control）→ 此处按 cardard
    guanqiujian: 'card', // 流派派生 control → 历史兜底按 card，待定位表作者复核
    jiangqin: 'card', // 流派控制（派生 control）→ 此处按 cardard
    liuyan: 'burst', // 流派菜刀（派生 blade）→ 此处按 bursturst
    // 谋吕蒙：克己累积护甲叠手牌上限，主分类为牌差/少弃牌
    lidian_ji: 'card', // 流派派生 control → 历史兜底按 card，待定位表作者复核
    sunchen_shi: 'card', // 流派派生 blade → 历史兜底按 card，待定位表作者复核
    zhenghun: 'card', // 流派派生 control → 历史兜底按 card，待定位表作者复核
    sunshangxiang: 'card', // 流派回复（派生 heal）→ 此处按 cardard
    jiangwei_jie: 'card', // 流派控制（派生 control）→ 此处按 cardard

    // 菜刀
    jiaxu_sp: 'control', // 流派直伤（派生 burst）→ 此处按 controlontrol
    lisu: 'blade', // 流派辅助（派生 support）→ 此处按 bladelade
    // 新增武将：高览（峻攻视为使用【杀】、等力补牌）

    // 直伤
    huanggai_jie: 'burst', // 流派菜刀（派生 blade）→ 此处按 bursturst
    yufan: 'burst', // 流派牌差（派生 card）→ 此处按 bursturst
    zhuhuan: 'burst', // 流派牌差（派生 card）→ 此处按 bursturst
    huangzhong_jie: 'burst', // 流派菜刀（派生 blade）→ 此处按 bursturst
    caomao: 'burst',
    huban: 'burst',
    zhouyu: 'burst', // 流派牌差（派生 card）→ 此处按 bursturst
    // 陈琳：笔伐以 loseHp 结算，主分类改判 直伤/技能直伤，定位跟随
    chenlin: 'burst',

    // 控制
    // 新增武将：陆凯（玄注转化用牌、謇谔封锁抵消与目标）
    lukai: 'control',
    masu_jie: 'control', // 流派直伤（派生 burst）→ 此处按 controlontrol
    caoren_mou: 'control', // 流派防御（派生 tank）→ 此处按 controlontrol
    // 曹仁：佯北翻面摸三张、阴锋压制受伤者的体力上限，偏控制
    caoren: 'control', // 流派牌差（派生 card）→ 此处按 controlontrol
    // 糜芳：火厄在结束阶段铺火攻，偏直伤
    // 夏侯荣：奋剑把「自己受到的伤害+1」换成一张无中生有的【决斗】，偏直伤
    dongyun: 'control',
    xunyou: 'control', // 流派防御（派生 tank）→ 此处按 controlontrol
    // 界荀攸（乱斗池）：奇策 + 界智愚，定位与本体一致
    xunyou_jie: 'control', // 流派防御（派生 tank）→ 此处按 controlontrol
    chengyu: 'control',
    chengyu_sp: 'control',
    zhangfei_mou: 'burst',
    caimao: 'control',
    qianzhao: 'control',
    zhanghua: 'control',

    // 肉盾
    lukang: 'tank',
    // 新增武将：张翼（暮锐 / 鏖刃，4 血：三时机主动用牌 + 按删项数回收基本牌）
    zhangyi: 'tank',

    // 吕范（调度换装备、典财补牌）辅助，孙邵（弼政补牌、佚典扩大目标）辅助，
    // 吾彦（澜疆按手牌数交换牌差）牌差
    lvfan: 'support',
    // 神孙权：驭衡临时获得技能，帝力觉醒后靠圣质/权道/持纲持续制造牌差


    // 回复
    caiwenji_jie: 'heal',

    // 未在用户表中、但属于现有池的旧定位补全
    chengpu: 'support', // 流派回复（派生 heal）→ 此处按 supportupport
    guyong_jie: 'card', // 流派辅助（派生 support）→ 此处按 cardard
    yufan_jie: 'card', // 流派直伤（派生 burst）→ 此处按 cardard

    // SP张翼：殿军额外行动+亢锐续航，坐得住但输出有限
    zhangyi_sp: 'tank',
    // 闪张辽：整兵换牌、突围抢牌，偏控制与牌差
    // 闪张郃：穷途无懈、先著多刀，偏控制与直伤
    zhanghe_shan: 'control',
    // 成济：透髓多闪杀、畜鸣增伤，直伤定位
    chengji: 'burst',
    // 杨艳：选备送杀过牌、娴婉自带杀闪，偏牌差
    // 钟琰：博览共享技能、仪法压制手牌上限，辅助定位
    zhongyan: 'support',
    // 陈珪：营图抢牌、从势摸牌，偏牌差
    // 谋沮授：佐军爆发/蓄牌、暮往回收，偏辅助
    // SP许攸：离叛额外回合、轻袭/烬灭强攻，爆发定位
    xuyou_sp: 'burst',
    // 星董卓：雄进过牌、镇边收花色涨上限，暴袭以体力换输出，肉盾定位
    dongzhuo_xing: 'tank',
    // 谋戏志才：薪传补牌、金烬移出弃牌堆视为锦囊，偏辅助
    // 周不疑：十计借他人之牌、四论反复调度，偏控制
    zhoubuyi: 'control',
    // 周处：善断随阶段调数值、义烈同色转化基本牌，偏菜刀
    zhouchu: 'burst',
    // 羊祜：怀远初始牌加成、崇信重铸、德彰卫戍续航，辅助定位
    yanghu: 'support',
    // 界曹植：落英捡判定弃牌、酒诗翻面换酒，偏控制
    caozhi_jie: 'control',
    // 势田丰：刚鲠给牌拆牌、死谏背水，偏辅助
    // 杜预：三陈过牌、昭讨破竹直伤，牌差兼输出
    // 秦朗：贤膺摸二弃牌并可复用同名牌，牌差定位
    // 谋蒋干：明访标记加伤、拼点压制，偏控制
    jianggan_mou: 'control',
    // 蒋干：伪诚补牌、盗书看花色夺牌，偏控制
    // SP赵俨：抚宁过牌、秉纪无次数杀，偏菜刀
    // 赵俨：同协联动队友出杀与挡伤，辅助定位
    // 彭羕：嚣翻从牌堆底取牌、侻失限制，牌差定位
    // 界吴国太：甘露调度装备、补益濒死救援，回复定位；谋朱然：镇御免费用基本牌、截路拆牌，控制兼肉盾

    // 朱儁：摧破按牌名字数加伤，直伤
    // 谋祝融：刃掣弃牌、牙镰火杀，直伤
    // 王瓘：谬焰火攻、失路转化手牌为杀，直伤


    // SP祝融：蛮后摸四换弃置、探乱复用本回合弃牌，牌差
    // 刘衿刘佩：契心摸牌或出基本牌，纠思翻面视为基本牌，牌差





    // ── 2026-12-06 新增武将（原画补齐后随 generals.ts 一并登记） ──
    // 谋周瑜：醉锋弃花色唯一手牌展示并打火伤、顾曲限制“阙”的使用，输出兼控制
    zhouyu_mou: 'burst', // 流派控制（派生 control）→ 此处按 bursturst
    // 界左慈：役魂按花色取牌并摸牌，牌差
    // 始赵云：武翊叠基本牌牌名数解锁龙胆/龙魂与无次数限制，输出
    // 阮瑀：兴作换手牌质量、妙弦把最后一张黑色手牌当任意锦囊，辅助/控制
    ruanyu: 'control', // 流派辅助（派生 support）→ 此处按 controlontrol
    // 兀突骨：15 体力肉盾，燃殇按“燃”换体力、悍勇受伤后加伤，坦克
    lusu_sp: 'control', // 流派辅助（派生 support）→ 此处按 controlontrol
}

export type SlotKey = 'coldCommander' | 'coldFlankA' | 'coldFlankB' | 'warmCommander' | 'warmFlankA' | 'warmFlankB'

/** 只记录定位表无法表达、且反复被验证的个体偏离。 */
export const SLOT_OVERRIDE: Record<string, Partial<Record<SlotKey, number>>> = {
    // 冷主帅：阻断、拆牌、防御三类点名武将
    daqiao_jie: { coldCommander: 4 },
    ganning_jie: { coldCommander: 3 },
    xuhuang_jie: { coldCommander: 3 },
    wenpin: { coldCommander: 4 },
    wenpin_jing: { coldCommander: 4 },
    qinmi: { coldCommander: 3 },
    caoang: { coldCommander: 3 },
    zhugeliang_jie: { coldCommander: 2 },
    zhugeliang: { coldCommander: 1 },
    caoren_mou: { coldCommander: 1 },
    caoren_sp: { coldCommander: 1 },
    haozhao: { coldCommander: 1 },
    fuhuanghou_jie: { coldCommander: 1 },

    // 张辽的突袭直接压制手牌，符合冷主限制暖二连；只保留边锋的小幅加成
    zhangliao: { coldFlankB: 1 },
    zhangliao_jie: { coldFlankB: 1 },
    // 谋张辽：突袭改在获得牌后发动，登锋额外拆装备，仍偏控制；冬边锋小加成
    zhangliao_mou: { coldFlankB: 1 },

    // 暖主帅：回合外支援与保护
    guojia: { warmCommander: 4 },
    guojia_jie: { warmCommander: 4 },
    huatuo: { warmCommander: 3 },
    huatuo_jie: { warmCommander: 3 },
    liubei: { warmCommander: 2 },
    liubei_jie: { warmCommander: 2 },
    caorui: { warmCommander: 3 },
    xunyu: { warmCommander: 2 },
    luxun_jie: { warmCommander: 2 },
    sunshangxiang_jie: { warmCommander: 2 },
    sunshangxiang_sp: { warmCommander: 2 },

    // 暖 B 的先手爆发：能直接击杀冷主或破坏冷边锋
    zhangfei_jie: { warmFlankB: 2 },
    lvbu_jing: { warmFlankB: 2 },
    machao_jie: { warmFlankB: 1 },
    machao_mou: { warmFlankB: 1 },
    xuchu_jie: { warmFlankB: 2 },
    huanggai_jie: { warmFlankB: 1 },
    dianwei_jie: { warmFlankB: 1 },
    huangzhong_jie: { warmFlankB: 1 },
    zhangxiu: { warmFlankB: 1 },
    quyi: { warmFlankB: 1 },
}

/**
 * 定位与座位的固有适配。
 * 主帅要的是限制暖二连的控制与保护；肉盾只有生存、阵脚高，会在主帅权重下被系统性抬高，
 * 所以肉盾的主帅先验为负（暖主的支援/阵脚权重更高，扣得更多）。个体确有控制能力时由 SLOT_OVERRIDE 补回。
 */
export const ROLE_SLOT_BIAS: Partial<Record<PositionRole, Partial<Record<SlotKey, number>>>> = {
    tank: { coldCommander: -8, warmCommander: -11 },
    // 菜刀要有目标才能出【杀】，坐主帅等于把输出位空出来；马术/神速拉近距离也不改变这一点
    blade: { coldCommander: -4, warmCommander: -4 },
}

/** 流派大类 → 布阵职责的默认投影（特殊不单独设职责，并入牌差 `card`） */
const POSITION_ROLE_BY_ARCHETYPE: Record<ArchetypeCategory, PositionRole> = {
    辅助: 'support',
    牌差: 'card',
    菜刀: 'blade',
    直伤: 'burst',
    控制: 'control',
    防御: 'tank',
    回复: 'heal',
    特殊: 'card',
}

/** `positionRoleOf` 的定位从哪来：覆盖表 / 流派默认投影 / 两者皆无的兜底。 */
export type PositionRoleSource = 'explicit' | 'derived' | 'fallback'

/**
 * 布阵定位的唯一入口。解析顺序（只有这一处，别在别处再写一遍）：
 * `POSITION_ROLE_BY_ID` → 流派大类经 `POSITION_ROLE_BY_ARCHETYPE` 投影 → `'card'` 兜底。
 *
 * `source === 'fallback'` 表示这名武将既没登记覆盖、也没有流派大类——那是缺数据，不是判定，
 * 检查与报表用它守「新增武将忘了登记」，而不是守「覆盖表里必须有这个键」。
 */
export function positionRoleOf(id: string): { role: PositionRole; source: PositionRoleSource } {
    const explicit = POSITION_ROLE_BY_ID[id]
    if (explicit) return { role: explicit, source: 'explicit' }
    const arch = archetypeOf(id)
    if (arch) return { role: POSITION_ROLE_BY_ARCHETYPE[arch.category], source: 'derived' }
    return { role: 'card', source: 'fallback' }
}



