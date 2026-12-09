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
 * 布阵定位的**覆盖表**：只登记「不能由主定位派生」或「没有主定位可派生」的条目。
 *
 * 职责的第一来源是 `GENERAL_ROLES`（主定位），`roleOfGeneral` 按
 * `POSITION_ROLE_BY_ID[id] ?? LEGACY_ROLE_MAP[主定位] ?? 'card'` 解析。所以本表只剩三类：
 *   1. 偏离派生：位置职责比主定位细（如主定位 damage 但坐位更适合直伤 `burst`），
 *      行尾注释写「主定位 X（派生 Y）→ 此处按 Z」，可逐条核对；
 *   2. `GENERAL_ROLES` 缺主定位：派生无从下手，本表是唯一来源（行尾注明「无主定位」）；
 *   3. 两者都对不上的显式指定（历史遗留，保留但不再新增）。
 * 与派生结果完全等价的 179 条已于 2026-12-09 清掉（416 → 237）；
 * 口径与判定见 `docs/log/2026-12-08-git-history-audit.md` §15。
 *
 * 分区标题（辅助/牌差/…）是历史分组，按当时的**主分类**划分，不再与条目值严格对应；
 * 保留它们只为让 diff 能对齐，别按标题统计定位值人数。
 */
export const POSITION_ROLE_BY_ID: Record<string, PositionRole> = {
    // 辅助
    menghuo_jie: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
    guojia_jie: 'support', // 主定位 core（派生 card）→ 此处按 support
    guojia: 'support', // 主定位 core（派生 card）→ 此处按 support
    luxun_jie: 'support', // 主定位 core（派生 card）→ 此处按 support
    xunyu: 'support', // 主定位 core（派生 card）→ 此处按 support
    xujing: 'support', // 主定位 core（派生 card）→ 此处按 support
    xiaoqiao: 'support', // 主定位 tank（派生 tank）→ 此处按 support
    xiaoqiao_jie: 'support', // 主定位 tank（派生 tank）→ 此处按 support
    kanze: 'support',
    lusu_shen: 'support',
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
    simayi: 'support', // 主定位 control（派生 control）→ 此处按 support
    // 主分类改判为 辅助/条件补牌，定位跟随：
    kuailiangkuaiyue: 'support', // 主定位 control（派生 control）→ 此处按 support
    // 新增武将：田畴（善刀全场发牌后压制）、崔琰（雅俊/尊嫡补牌与移装备）
    tianchou: 'support',
    cuiyan: 'support',
    // 乱斗扩充：周旋/百出偏过牌，龙怒与追命偏进攻，盈门/渐专/忍戒偏控制与续航
    xunyou_zu: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    chenqun_zu: 'support',
    chentai_zu: 'blade',
    luyusheng_zu: 'support',
    lujing_zu: 'blade',
    lukang_zu: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    yangxiu_zu: 'control',
    yangzhong_zu: 'control',
    wangling_zu: 'blade',
    zhanghe_sp: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    xushao_jie: 'support',
    machao_zhuan: 'blade',
    liubei_shen: 'blade',
    caoshuang_mou: 'control',
    simayi_shen: 'control',
    yanyan_jie: 'tank',
    // 族钟氏：迂志/挟术偏控制与续航，捷谏/承启/诫厉偏过牌
    zhonghui_zu: 'control',
    zhongyu_zu: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    zhongyao_zu: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    // 族王氏：抚循换牌辅助、求心压制、离论过牌
    // 族荀采 / 族荀谌：烈誓直伤、点盏过牌；三恇控制
    xuncai_zu: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst

    // 牌差
    // 新增武将：郤正（耽意按相同目标补牌、文灿限制敌方用牌）
    xizheng: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    lidian: 'card', // 主定位 support（派生 support）→ 此处按 card
    lidian_jie: 'card', // 主定位 support（派生 support）→ 此处按 card
    sunquan_jing: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    lingtong: 'card', // 主定位 damage（派生 blade）→ 此处按 card
    huangyueying_jie: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    huangyueying: 'card', // 主定位 damage（派生 blade）→ 此处按 card
    wangping: 'card', // 主定位 control（派生 control）→ 此处按 card
    zhenji_jie: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    zhenji: 'card', // 主定位 damage（派生 blade）→ 此处按 card
    zhouyu_jie: 'card', // 主定位 damage（派生 blade）→ 此处按 card
    sunqian: 'card', // 主定位 support（派生 support）→ 此处按 card
    sunqian_jie: 'card', // 主定位 support（派生 support）→ 此处按 card
    zumao: 'card', // 主定位 tank（派生 tank）→ 此处按 card
    handang_jie: 'card', // 主定位 damage（派生 blade）→ 此处按 card
    fazheng_jie: 'card', // 主定位 control（派生 control）→ 此处按 card
    guotu_jie: 'card', // 主定位 control（派生 control）→ 此处按 card
    quancong: 'card', // 主定位 support（派生 support）→ 此处按 card
    zhangzhaozhanghong_jie: 'card', // 主定位 support（派生 support）→ 此处按 card
    bulianshi_jie: 'card', // 主定位 support（派生 support）→ 此处按 card
    zhoufang: 'card', // 主定位 control（派生 control）→ 此处按 card
    sunxiu_jie: 'card', // 主定位 control（派生 control）→ 此处按 card
    zhuzhi_jie: 'card', // 主定位 support（派生 support）→ 此处按 card
    zhuran_jie: 'card', // 主定位 damage（派生 blade）→ 此处按 card
    guanqiujian: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    xuezong: 'card', // 主定位 control（派生 control）→ 此处按 card
    jiangqin: 'card', // 主定位 control（派生 control）→ 此处按 card
    shamoke: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    liuyan: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
    lifeng: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    jushou_jie: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    pangtong_sp: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    feiyi: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    liyan: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    lvmeng_jie: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    // 谋吕蒙：克己累积护甲叠手牌上限，主分类为牌差/少弃牌
    lvmeng_mou: 'card', // 主定位 tank（派生 tank）→ 此处按 card
    zhangni: 'card', // 主定位 damage（派生 blade）→ 此处按 card
    malun: 'card', // 主定位 support（派生 support）→ 此处按 card
    lidian_ji: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    mengda: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    luoxian: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    wuxian_zu: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    sunchen_shi: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    zhenghun: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    lingtong_jie: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    huanggai: 'card', // 主定位 damage（派生 blade）→ 此处按 card
    sunshangxiang: 'card', // 主定位 support（派生 support）→ 此处按 card
    jiangwei: 'card', // 主定位 control（派生 control）→ 此处按 card
    jiangwei_jie: 'card', // 主定位 control（派生 control）→ 此处按 card

    // 菜刀
    jiaxu_sp: 'control', // 主定位 damage（派生 blade）→ 此处按 control
    fuwan_jie: 'blade',
    lisu: 'blade', // 主定位 tank（派生 tank）→ 此处按 blade
    caochun: 'blade',
    lingju: 'blade',
    peixiu: 'blade',
    caiwenji_sp: 'blade',
    guanyu_jie: 'blade',
    caoxing: 'blade',
    dongcheng: 'blade',
    zhaoyun_sp: 'blade',
    machao_sp: 'blade',
    jiangwei_mou: 'blade',
    wenyang: 'blade',
    // 新增武将：高览（峻攻视为使用【杀】、等力补牌）
    gaolan: 'blade',

    // 直伤
    dianwei_jie: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
    huanggai_jie: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
    yuejin: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
    yuejin_jie: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
    zhugeke_jie: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
    zhangjiao: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
    zhangjiao_jie: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
    jiaxu_jie: 'burst', // 主定位 control（派生 control）→ 此处按 burst
    jiaxu: 'burst', // 主定位 control（派生 control）→ 此处按 burst
    diaochan_jie: 'burst',
    diaochan: 'burst', // 主定位 control（派生 control）→ 此处按 burst
    caifuren_jie: 'burst', // 主定位 support（派生 support）→ 此处按 burst
    liuchen: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
    huaxiong_jie: 'burst', // 主定位 tank（派生 tank）→ 此处按 burst
    cenhun: 'burst', // 主定位 core（派生 card）→ 此处按 burst
    guanyinping: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
    pangtong: 'burst', // 主定位 core（派生 card）→ 此处按 burst
    yanliangwenchou_jie: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
    yufan: 'burst', // 主定位 support（派生 support）→ 此处按 burst
    zhuhuan: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
    huangzhong_jie: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
    zhangxiu: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
    liru: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
    quyi: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
    hetaihou: 'burst',
    sunchen: 'burst',
    caomao: 'burst',
    menghuo_sp: 'burst',
    huban: 'burst',
    zhouyu: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
    // 陈琳：笔伐以 loseHp 结算，主分类改判 直伤/技能直伤，定位跟随
    chenlin: 'burst',

    // 控制
    // 新增武将：陆凯（玄注转化用牌、謇谔封锁抵消与目标）
    lukai: 'control',
    wenpin: 'control', // 主定位 tank（派生 tank）→ 此处按 control
    wenpin_jing: 'control', // 主定位 tank（派生 tank）→ 此处按 control
    xuyou: 'control', // 主定位 core（派生 card）→ 此处按 control
    masu_jie: 'control', // 主定位 damage（派生 blade）→ 此处按 control
    zhanghuyuechen: 'control',
    liufeng_jie: 'control',
    zhanghe_jie: 'control',
    caoren_mou: 'control', // 主定位 tank（派生 tank）→ 此处按 control
    caoren_sp: 'control',
    // 曹仁：佯北翻面摸三张、阴锋压制受伤者的体力上限，偏控制
    caoren: 'control', // 主定位 tank（派生 tank）→ 此处按 control
    // 糜芳：火厄在结束阶段铺火攻，偏直伤
    mifang: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
    xunyu_sp: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
    liubei_sp: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
    // 夏侯荣：奋剑把「自己受到的伤害+1」换成一张无中生有的【决斗】，偏直伤
    xiahourong: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
    dongyun: 'control',
    xunyou: 'control', // 主定位 core（派生 card）→ 此处按 control
    // 界荀攸（乱斗池）：奇策 + 界智愚，定位与本体一致
    xunyou_jie: 'control', // 主定位 core（派生 card）→ 此处按 control
    sunluyu: 'control',
    chengyu: 'control',
    ganning_shen: 'control',
    jianyong: 'control',
    caimao: 'control',
    manchong_jie: 'control',
    qianzhao: 'control',
    zhanghua: 'control',
    quhuang: 'control',

    // 肉盾
    qinmi: 'tank',
    caoang: 'tank',
    wangyi_jie: 'tank', // 主定位 control（派生 control）→ 此处按 tank
    zhugeke: 'tank', // 主定位 damage（派生 blade）→ 此处按 tank
    sunce_jie: 'tank', // 主定位 core（派生 card）→ 此处按 tank
    luji: 'tank', // 主定位 support（派生 support）→ 此处按 tank
    sunjian: 'tank', // 主定位 damage（派生 blade）→ 此处按 tank
    zhonghui_jie: 'tank', // 主定位 core（派生 card）→ 此处按 tank
    zhangchunhua_jie: 'tank', // 主定位 damage（派生 blade）→ 此处按 tank
    yujin_mou: 'tank',
    zhoutai: 'tank',
    lukang: 'tank',
    // 新增武将：张翼（暮锐 / 鏖刃，4 血：三时机主动用牌 + 按删项数回收基本牌）
    zhangyi: 'tank',

    // 吕范（调度换装备、典财补牌）辅助，孙邵（弼政补牌、佚典扩大目标）辅助，
    // 吾彦（澜疆按手牌数交换牌差）牌差
    lvfan: 'support',
    sunshao: 'support',
    wuyan: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    // 神孙权：驭衡临时获得技能，帝力觉醒后靠圣质/权道/持纲持续制造牌差
    sunquan_shen: 'card', // GENERAL_ROLES 无主定位 → 显式按 card


    // 回复
    zhaoyun_jing: 'heal', // 主定位 damage（派生 blade）→ 此处按 heal
    zhaoyun_shen: 'heal',
    zhaoyun_shan: 'heal',
    huatuo_jie: 'heal',
    huatuo: 'heal', // 主定位 support（派生 support）→ 此处按 heal
    sunshangxiang_jie: 'heal', // 主定位 support（派生 support）→ 此处按 heal
    chengpu_jie: 'heal', // 主定位 damage（派生 blade）→ 此处按 heal
    mizhu: 'heal', // 主定位 support（派生 support）→ 此处按 heal
    jiangwan_jing: 'heal',
    caiwenji_jie: 'heal',

    // 未在用户表中、但属于现有池的旧定位补全
    caifuren: 'control', // 主定位 support（派生 support）→ 此处按 control
    chengpu: 'support', // 主定位 damage（派生 blade）→ 此处按 support
    guyong_jie: 'card', // 主定位 support（派生 support）→ 此处按 card
    yufan_jie: 'card', // 主定位 support（派生 support）→ 此处按 card

    // SP张翼：殿军额外行动+亢锐续航，坐得住但输出有限
    zhangyi_sp: 'tank',
    // 闪张辽：整兵换牌、突围抢牌，偏控制与牌差
    zhangliao_shan: 'control',
    // 闪张郃：穷途无懈、先著多刀，偏控制与直伤
    zhanghe_shan: 'control',
    // 成济：透髓多闪杀、畜鸣增伤，直伤定位
    chengji: 'burst',
    // 杨艳：选备送杀过牌、娴婉自带杀闪，偏牌差
    yangyan: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    // 钟琰：博览共享技能、仪法压制手牌上限，辅助定位
    zhongyan: 'support',
    // 陈珪：营图抢牌、从势摸牌，偏牌差
    chengui: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    // 谋沮授：佐军爆发/蓄牌、暮往回收，偏辅助
    jushou_mou: 'support',
    // SP许攸：离叛额外回合、轻袭/烬灭强攻，爆发定位
    xuyou_sp: 'burst',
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
    duyu: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    // 秦朗：贤膺摸二弃牌并可复用同名牌，牌差定位
    qinlang: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    // 谋蒋干：明访标记加伤、拼点压制，偏控制
    jianggan_mou: 'control',
    // 蒋干：伪诚补牌、盗书看花色夺牌，偏控制
    jianggan: 'control',
    // SP赵俨：抚宁过牌、秉纪无次数杀，偏菜刀
    zhaoyan_sp: 'blade',
    // 赵俨：同协联动队友出杀与挡伤，辅助定位
    zhaoyan: 'support',
    // 彭羕：嚣翻从牌堆底取牌、侻失限制，牌差定位
    pengyang: 'card', // GENERAL_ROLES 无主定位 → 显式按 card
    // 界吴国太：甘露调度装备、补益濒死救援，回复定位；谋朱然：镇御免费用基本牌、截路拆牌，控制兼肉盾
    wuguotai_jie: 'heal', // 主定位 support（派生 support）→ 此处按 heal
    zhuran_mou: 'control', // 主定位 tank（派生 tank）→ 此处按 control

    // 朱儁：摧破按牌名字数加伤，直伤
    zhujun: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
    // 谋祝融：刃掣弃牌、牙镰火杀，直伤
    zhurong_mou: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
    // 王瓘：谬焰火攻、失路转化手牌为杀，直伤
    wangguan: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst


    // SP祝融：蛮后摸四换弃置、探乱复用本回合弃牌，牌差
    zhurong_sp: 'card', // 主定位 damage（派生 blade）→ 此处按 card
    // 刘衿刘佩：契心摸牌或出基本牌，纠思翻面视为基本牌，牌差
    liujinliupei: 'card', // 主定位 support（派生 support）→ 此处按 card





    // ── 2026-12-06 新增武将（原画补齐后随 generals.ts 一并登记） ──
    // 谋周瑜：醉锋弃花色唯一手牌展示并打火伤、顾曲限制“阙”的使用，输出兼控制
    zhouyu_mou: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
    // 界左慈：役魂按花色取牌并摸牌，牌差
    zuoci_jie: 'card', // 主定位 support（派生 support）→ 此处按 card
    // 始赵云：武翊叠基本牌牌名数解锁龙胆/龙魂与无次数限制，输出
    // 阮瑀：兴作换手牌质量、妙弦把最后一张黑色手牌当任意锦囊，辅助/控制
    ruanyu: 'control', // 主定位 support（派生 support）→ 此处按 control
    // 兀突骨：15 体力肉盾，燃殇按“燃”换体力、悍勇受伤后加伤，坦克
    wutugu: 'tank', // 主定位 damage（派生 blade）→ 此处按 tank
    lusu_sp: 'control', // 主定位 support（派生 support）→ 此处按 control
    lijue_guosi: 'burst', // 主定位 damage（派生 blade）→ 此处按 burst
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

/**
 * 这名武将有「明确的布阵职责来源」吗：显式覆盖，或 `GENERAL_ROLES` 有主定位。
 * 两者都没有时 `roleOfGeneral` 只能落到 `'card'` 兜底——那是缺数据，不是判定。
 * 检查与报表用它守「新增武将忘了登记定位」，而不是守「覆盖表里必须有这个键」。
 */
export function hasPositionRoleSource(id: string): boolean {
    if (POSITION_ROLE_BY_ID[id]) return true
    return !!GENERAL_ROLES[id]?.[0]
}



