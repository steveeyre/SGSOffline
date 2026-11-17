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
 * 定位表由使用者划定；未登记的武将回退到旧定位表或按牌差处理。
 */

import { GENERAL_ROLES, type GeneralRole } from './general-meta'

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
 * 使用者划定的统率三军定位。
 * 同一武将的经典版与界/竞版分别登记；洛书池实际使用界版 ID。
 */
export const POSITION_ROLE_BY_ID: Record<string, PositionRole> = {
    // 辅助（37）
    liubei: 'support',
    liubei_jie: 'support',
    guojia_jie: 'support',
    guojia: 'support',
    caorui: 'support',
    luxun_jie: 'support',
    zhangsong_jie: 'support',
    zhongyao: 'support',
    chenqun: 'support',
    xunyu: 'support',
    xujing: 'support',
    liushan: 'support',
    chengong_jie: 'support',
    chengong: 'support',
    xiaoqiao: 'support',
    zhoufei: 'support',
    xiahoushi: 'support',
    sunshangxiang_sp: 'support',
    guyong: 'support',
    kanze: 'support',
    shenlusu: 'support',
    baoxin: 'support',
    xizhicai: 'support',
    liuxie: 'support',
    panjun: 'support',
    lusu_jie: 'support',
    xuhuang_xing: 'support',
    dengzhi: 'support',
    maliang: 'support',
    guanping: 'support',
    xushu: 'support',
    luzhi: 'support',
    mazhong: 'support',
    xushao: 'support',
    zhugejin: 'support',
    zhugejin_jing: 'support',
    simayi: 'support',
    // 新增武将：田畴（善刀全场发牌后压制）、崔琰（雅俊/尊嫡补牌与移装备）
    tianchou: 'support',
    cuiyan: 'support',
    // 洛书扩充（2026-11）：周旋/百出偏过牌，龙怒与追命偏进攻，盈门/渐专/忍戒偏控制与续航
    xunyou_zu: 'card',
    chenqun_zu: 'support',
    chentai_zu: 'blade',
    luyusheng_zu: 'support',
    lujing_zu: 'blade',
    lukang_zu: 'card',
    yangxiu_zu: 'control',
    yangzhong_zu: 'control',
    wangling_zu: 'blade',
    zhanghe_sp: 'card',
    xushao_jie: 'support',
    machao_zhuan: 'blade',
    liubei_shen: 'blade',
    caoshuang_mou: 'control',
    simayi_shen: 'control',
    yanyan_jie: 'tank',
    // 族钟氏：迂志/挟术偏控制与续航，捷谏/承启/诫厉偏过牌
    zhonghui_zu: 'control',
    zhongyu_zu: 'card',
    zhongyao_zu: 'card',
    // 族王氏：抚循换牌辅助、求心压制、离论过牌
    wanghun_zu: 'support',
    wanglun_zu: 'control',
    wangguang_zu: 'card',
    // 族荀采 / 族荀谌：烈誓直伤、点盏过牌；三恇控制
    xuncai_zu: 'burst',
    xunchen_zu: 'control',

    // 牌差（48）
    // 新增武将：郤正（耽意按相同目标补牌、文灿限制敌方用牌）
    xizheng: 'card',
    lidian_jie: 'card',
    wangji: 'card',
    sunquan: 'card',
    sunquan_jing: 'card',
    lingtong: 'card',
    huangyueying_jie: 'card',
    huangyueying: 'card',
    wangping: 'card',
    zhenji_jie: 'card',
    zhenji: 'card',
    huangquan_jing: 'card',
    sunjian_jie: 'card',
    zhouyu_jie: 'card',
    sunqian: 'card',
    sunqian_jie: 'card',
    zumao: 'card',
    jushou: 'card',
    handang: 'card',
    fazheng: 'card',
    sundeng: 'card',
    guotu: 'card',
    quancong: 'card',
    zhangzhaozhanghong_jie: 'card',
    bulianshi_jie: 'card',
    kuailiangkuaiyue: 'card',
    zhoufang: 'card',
    guohuai_jie: 'card',
    sunxiu: 'card',
    zhuzhi: 'card',
    zhuran_jie: 'card',
    guanqiujian: 'card',
    xuezong: 'card',
    jiangqin: 'card',
    shamoke: 'card',
    chenlin: 'card',
    qiaozhou: 'support',
    liuyan: 'burst',
    lvbu_jie: 'blade',
    lifeng: 'card',
    jushou_jie: 'card',
    pangtong_sp: 'card',
    feiyi: 'card',
    liyan: 'card',
    lvmeng_jie: 'card',
    lidian_ji: 'card',
    mengda: 'card',
    luoxian: 'card',
    wuxian_zu: 'card',
    sunchen_shi: 'card',
    zhenghun: 'card',
    lingtong_jie: 'card',
    huanggai: 'card',
    sunshangxiang: 'card',
    jiangwei: 'card',
    jiangwei_jie: 'card',

    // 菜刀（38）
    xuchu_jie: 'blade',
    zhangfei_jie: 'blade',
    zhangfei: 'blade',
    machao_jie: 'blade',
    machao: 'blade',
    litong: 'blade',
    zhoucang: 'blade',
    zhoucang_jie: 'blade',
    madai: 'blade',
    dingfeng: 'blade',
    lingcao: 'blade',
    lvbu_jing: 'blade',
    lvbu: 'blade',
    pangde_jie: 'blade',
    pangde: 'blade',
    fuwan: 'blade',
    fuwan_jing: 'blade',
    guanyu: 'blade',
    weiyan: 'blade',
    caoxiu_jie: 'blade',
    xiahouyuan_jie: 'blade',
    xiahouyuan: 'blade',
    zhurong_jie: 'blade',
    taishici_jie: 'blade',
    gaoshun_jie: 'blade',
    lisu: 'blade',
    caozhang_jie: 'blade',
    caochun: 'blade',
    lingju: 'blade',
    peixiu: 'blade',
    caiwenji_sp: 'blade',
    guanyu_jie: 'blade',
    zhangmancheng: 'blade',
    caoxing: 'blade',
    dongcheng: 'blade',
    zhaoyun_sp: 'blade',
    machao_sp: 'blade',
    jiangwei_mou: 'blade',
    wenyang: 'blade',
    wujing: 'blade',
    // 新增武将：高览（峻攻视为使用【杀】、等力补牌）
    gaolan: 'blade',

    // 直伤（28）
    dianwei_jie: 'burst',
    huanggai_jie: 'burst',
    yuejin: 'burst',
    zhugeke: 'burst',
    zhangjiao: 'burst',
    zhangjiao_jie: 'burst',
    jiaxu_jie: 'burst',
    jiaxu: 'burst',
    diaochan_jie: 'burst',
    diaochan: 'burst',
    caifuren_jie: 'burst',
    liuchen: 'burst',
    huaxiong_jie: 'burst',
    cenhun: 'burst',
    guanyinping: 'burst',
    pangtong: 'burst',
    yanliangwenchou_jie: 'burst',
    yufan: 'burst',
    zhuhuan: 'burst',
    huangzhong_jie: 'burst',
    zhangxiu: 'burst',
    liru: 'burst',
    quyi: 'burst',
    hetaihou: 'burst',
    sunchen: 'burst',
    caomao: 'burst',
    menghuo_sp: 'burst',
    huban: 'burst',
    zhouyu: 'burst',

    // 控制（36）
    // 新增武将：陆凯（玄注转化用牌、謇谔封锁抵消与目标）
    lukai: 'control',
    daqiao_jie: 'control',
    daqiao: 'control',
    fuhuanghou_jie: 'control',
    xuhuang_jie: 'control',
    xuhuang_jing: 'control',
    hanhaosihuan: 'control',
    ganning_jie: 'control',
    ganning: 'control',
    ganning_jing: 'control',
    wenpin: 'control',
    wenpin_jing: 'control',
    zhugeliang_jie: 'control',
    zhugeliang: 'control',
    xuyou: 'control',
    zhugezhan: 'control',
    gongsunyuan: 'control',
    masu: 'control',
    zhanghulelin: 'control',
    zhangliao_jie: 'control',
    zhangliao: 'control',
    liufeng_jie: 'control',
    zhanghe_jing: 'control',
    wolong: 'control',
    caoren: 'control',
    caoren_sp: 'control',
    dongyun: 'control',
    simayi_jing: 'control',
    xunyou: 'control',
    haozhao: 'control',
    sunluyu: 'control',
    chengyu: 'control',
    ganning_shen: 'control',
    jianyong: 'control',
    caimao: 'control',
    manchong: 'control',
    qianzhao: 'control',
    zhanghua: 'control',
    quhuang: 'control',

    // 肉盾（18）
    qinmi: 'tank',
    caoang: 'tank',
    dengai: 'tank',
    wangyi_jie: 'tank',
    caocao_jie: 'tank',
    caocao: 'tank',
    xiahoudun_jing: 'tank',
    yanyan: 'tank',
    sunce_jie: 'tank',
    sunce: 'tank',
    luji: 'tank',
    dongzhuo: 'tank',
    sunjian: 'tank',
    zhonghui_jie: 'tank',
    zhangchunhua_jie: 'tank',
    caochong_jie: 'tank',
    yujin_mou: 'tank',
    zhoutai: 'tank',
    lukang: 'tank',
    // 新增武将：张翼（执义，4 血稳定摸牌/复用基本牌）
    zhangyi: 'tank',

    // 2026-11-14：吕范（调度换装备、典财补牌）辅助，孙邵（弼政补牌、佚典扩大目标）辅助，
    // 吾彦（澜疆按手牌数交换牌差）牌差
    lvfan: 'support',
    sunshao: 'support',
    wuyan: 'card',
    // 神孙权：驭衡临时获得技能，帝力觉醒后靠圣质/权道/持纲持续制造牌差
    sunquan_shen: 'card',

    // 回复（10）
    zhaoyun_jing: 'heal',
    shenzhaoyun: 'heal',
    shanzhaoyun: 'heal',
    huatuo_jie: 'heal',
    huatuo: 'heal',
    sunshangxiang_jie: 'heal',
    chengpu_jie: 'heal',
    mizhu: 'heal',
    jiangwan_jing: 'heal',
    caiwenji_jie: 'heal',

    // 未在用户表中、但属于现有池的旧定位补全
    wangyi: 'control',
    caifuren: 'control',
    chengpu: 'support',
    guyong_jie: 'card',
    yufan_jie: 'card',

    // 乱斗池扩充（2026-11-16）
    // 张翼-竞：殿军额外行动+亢锐续航，坐得住但输出有限
    zhangyi_jing: 'tank',
    // 闪张辽：整兵换牌、突围抢牌，偏控制与牌差
    shanzhangliao: 'control',
    // 闪张郃：穷途无懈、先著多刀，偏控制与直伤
    shanzhanghe: 'control',
    // 成济：透髓多闪杀、畜鸣增伤，直伤定位
    chengji: 'burst',
    // 杨艳：选备送杀过牌、娴婉自带杀闪，偏牌差
    yangyan: 'card',
    // 钟琰：博览共享技能、仪法压制手牌上限，辅助定位
    zhongyan: 'support',
    // 陈珪：营图抢牌、从势摸牌，偏牌差
    chengui: 'card',
    // 谋沮授：佐军爆发/蓄牌、暮往回收，偏辅助
    jushou_mou: 'support',
    // 承许攸：离叛额外回合、轻袭/烬灭强攻，爆发定位
    xuyou_cheng: 'burst',
    // 星董卓：雄进过牌、镇边收花色涨上限，暴袭以体力换输出，肉盾定位
    dongzhuo_xing: 'tank',
    // 谋戏志才：薪传补牌、金烬移出弃牌堆视为锦囊，偏辅助
    xizhicai_mou: 'support',
    // 周不疑：十计借他人之牌、四论反复调度，偏控制
    zhoubuyi: 'control',
    // 周处：善断随阶段调数值、义烈同色转化基本牌，偏菜刀
    zhouchu: 'burst',
    // 羊祜：怀远初始牌加成、崇信重铸、德彰卫戍续航，辅助定位
    yanghu: 'support',
    // 界曹植：落英捡判定弃牌、酒诗翻面换酒，偏控制
    caozhi_jie: 'control',
    // 势田丰：刚鲠给牌拆牌、死谏背水，偏辅助
    tianfeng_shi: 'support',
    // 杜预：三陈过牌、昭讨破竹直伤，牌差兼输出
    duyu: 'card',
    // 秦朗：贤膺摸二弃牌并可复用同名牌，牌差定位
    qinlang: 'card',
    // 谋蒋干：明访标记加伤、拼点压制，偏控制
    jianggan_mou: 'control',
    // 蒋干：伪诚补牌、盗书看花色夺牌，偏控制
    jianggan: 'control',
    // 赵俨-竞：抚宁过牌、秉纪无次数杀，偏菜刀
    zhaoyan_jing: 'blade',
    // 赵俨：同协联动队友出杀与挡伤，辅助定位
    zhaoyan: 'support',
    // 彭羕：嚣翻从牌堆底取牌、侻失限制，牌差定位
    pengyang: 'card',
}

export type SlotKey = 'coldCommander' | 'coldFlankA' | 'coldFlankB' | 'warmCommander' | 'warmFlankA' | 'warmFlankB'

/** 只记录定位表无法表达、且反复被验证的个体偏离。 */
export const SLOT_OVERRIDE: Record<string, Partial<Record<SlotKey, number>>> = {
    // 冷主帅：阻断、拆牌、防御三类点名武将
    daqiao_jie: { coldCommander: 4 },
    ganning_jie: { coldCommander: 3 },
    xuhuang_jie: { coldCommander: 3 },
    wenpin: { coldCommander: 4 },
    qinmi: { coldCommander: 3 },
    caoang: { coldCommander: 3 },
    zhugeliang_jie: { coldCommander: 2 },
    zhugeliang: { coldCommander: 1 },
    wolong: { coldCommander: 1 },
    caoren: { coldCommander: 1 },
    caoren_sp: { coldCommander: 1 },
    haozhao: { coldCommander: 1 },
    fuhuanghou_jie: { coldCommander: 1 },

    // 张辽的突袭直接压制手牌，符合冷主限制暖二连；只保留边锋的小幅加成
    zhangliao: { coldFlankB: 1 },
    zhangliao_jie: { coldFlankB: 1 },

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

const LEGACY_ROLE_MAP: Record<GeneralRole, PositionRole> = {
    core: 'card',
    damage: 'blade',
    tank: 'tank',
    support: 'support',
    control: 'control',
}

/** 未登记时回退旧定位；旧表也没有则按牌差处理。 */
export function roleOfGeneral(id: string): PositionRole {
    const explicit = POSITION_ROLE_BY_ID[id]
    if (explicit) return explicit
    const legacy = GENERAL_ROLES[id]?.[0]
    return legacy ? LEGACY_ROLE_MAP[legacy] : 'card'
}
