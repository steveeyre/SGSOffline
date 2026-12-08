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
 * 同一武将的经典版与界/竞版分别登记；乱斗池实际使用界版 ID。
 *
 * 分档标题只写定位名、不写人数：表里本体与界/竞版混排，逐段行数既不等于
 * 定位值人数、也不等于任何单个将池的规模，写死只会漂（2026-12-04 重排时已清掉）。
 */
export const POSITION_ROLE_BY_ID: Record<string, PositionRole> = {
    // 辅助
    shenpei: 'support',
    buzhi: 'support',
    luyusheng: 'support',
    wuban_zu: 'blade',
    weizi: 'support',
    luxun_mou: 'control',
    zhangyu: 'control',
    zhaoyun_jie: 'tank',
    wangchen_zu: 'card',
    guanhai: 'blade',
    guanyu_sp: 'blade',
    wenyang_sp: 'blade',
    zhuji: 'blade',
    guojia_mou: 'support',
    liuba: 'support',
    menghuo_jie: 'burst',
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
    // SP许靖：赏誉把标记【杀】交给队友并双摸，才瑕受伤后补牌
    xujing_sp: 'support',
    liushan_jie: 'support',
    chengong_jie: 'support',
    chengong: 'support',
    xiaoqiao: 'support',
    xiaoqiao_jie: 'support',
    zhoufei_jie: 'support',
    xiahoushi: 'support',
    sunshangxiang_sp: 'support',
    guyong: 'support',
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
    zhugejin_jie: 'support',
    zhugejin: 'support',
    simayi: 'support',
    // 主分类改判为 辅助/条件补牌，定位跟随：
    // 黄权（谏计令其他角色摸 1）、蒯良蒯越（荐降让手牌最少者摸 1）
    huangquan: 'support',
    kuailiangkuaiyue: 'support',
    // 新增武将：田畴（善刀全场发牌后压制）、崔琰（雅俊/尊嫡补牌与移装备）
    tianchou: 'support',
    cuiyan: 'support',
    // 乱斗扩充：周旋/百出偏过牌，龙怒与追命偏进攻，盈门/渐专/忍戒偏控制与续航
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

    // 牌差
    // 新增武将：郤正（耽意按相同目标补牌、文灿限制敌方用牌）
    xizheng: 'card',
    lidian: 'card',
    lidian_jie: 'card',
    wangji: 'card',
    wangji_jie: 'card',
    sunquan: 'card',
    sunquan_jing: 'card',
    lingtong: 'card',
    huangyueying_jie: 'card',
    huangyueying: 'card',
    wangping: 'card',
    zhenji_jie: 'card',
    zhenji: 'card',
    sunjian_jie: 'card',
    zhouyu_jie: 'card',
    sunqian: 'card',
    sunqian_jie: 'card',
    zumao: 'card',
    jushou: 'card',
    handang_jie: 'card',
    fazheng_jie: 'card',
    guotu_jie: 'card',
    quancong: 'card',
    zhangzhaozhanghong_jie: 'card',
    bulianshi_jie: 'card',
    zhoufang: 'card',
    guohuai_jie: 'card',
    sunxiu_jie: 'card',
    zhuzhi_jie: 'card',
    zhuran_jie: 'card',
    guanqiujian: 'card',
    xuezong: 'card',
    jiangqin: 'card',
    shamoke: 'card',
    qiaozhou: 'support',
    liuyan: 'burst',
    lvbu_jie: 'blade',
    lifeng: 'card',
    jushou_jie: 'card',
    pangtong_sp: 'card',
    feiyi: 'card',
    liyan: 'card',
    lvmeng_jie: 'card',
    // 谋吕蒙：克己累积护甲叠手牌上限，主分类为牌差/少弃牌
    lvmeng_mou: 'card',
    // SP吕蒙：克己换摸牌阶段 + 博图额外回合，归牌差
    lvmeng_sp: 'card',
    // SP孙权：制衡按本回合弃牌堆数量调整手牌
    sunquan_sp: 'card',
    zhangni: 'card',
    malun: 'card',
    wangjun: 'card',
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

    // 菜刀
    xuchu_jie: 'blade',
    zhangfei_jie: 'blade',
    zhangfei: 'blade',
    machao_jie: 'blade',
    machao_mou: 'blade',
    machao: 'blade',
    litong: 'blade',
    litong_jie: 'blade',
    zhoucang: 'blade',
    zhoucang_jie: 'blade',
    madai: 'blade',
    madai_xing: 'blade',
    zhangjiao_zhi: 'control',
    jiaxu_sp: 'control',
    diaochan_sp: 'support',
    lvboshe: 'control',
    chengong_sp: 'control',
    fuhuanghou_sp: 'control',
    zhaoyun: 'blade',
    dingfeng: 'blade',
    dingfeng_jie: 'blade',
    lingcao: 'blade',
    lvbu_jing: 'blade',
    lvbu: 'blade',
    pangde_jie: 'blade',
    pangde: 'blade',
    fuwan: 'blade',
    fuwan_jie: 'blade',
    guanyu: 'blade',
    weiyan: 'blade',
    caoxiu_jie: 'blade',
    xiahouyuan_jie: 'blade',
    xiahouyuan: 'blade',
    zhurong_jie: 'blade',
    taishici_jie: 'blade',
    gaoshun_jie: 'blade',
    lisu: 'blade',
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
    wujing: 'blade',
    // 新增武将：高览（峻攻视为使用【杀】、等力补牌）
    gaolan: 'blade',

    // 直伤
    dianwei_jie: 'burst',
    huanggai_jie: 'burst',
    yuejin: 'burst',
    yuejin_jie: 'burst',
    zhugeke_jie: 'burst',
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
    // 陈琳：笔伐以 loseHp 结算，主分类改判 直伤/技能直伤，定位跟随
    chenlin: 'burst',

    // 控制
    // 新增武将：陆凯（玄注转化用牌、謇谔封锁抵消与目标）
    lukai: 'control',
    daqiao_jie: 'control',
    daqiao: 'control',
    fuhuanghou_jie: 'control',
    xuhuang_jie: 'control',
    xuhuang: 'control',
    hanhaoshihuan: 'control',
    ganning_jie: 'control',
    ganning: 'control',
    wenpin: 'control',
    wenpin_jing: 'control',
    zhugeliang_jie: 'control',
    zhugeliang: 'control',
    xuyou: 'control',
    zhugezhan: 'control',
    gongsunyuan: 'control',
    masu_jie: 'control',
    zhanghuyuechen: 'control',
    zhangliao_jie: 'control',
    zhangliao_mou: 'control',
    zhangliao: 'control',
    liufeng_jie: 'control',
    zhanghe_jie: 'control',
    caoren_mou: 'control',
    caoren_sp: 'control',
    // 曹仁：佯北翻面摸三张、阴锋压制受伤者的体力上限，偏控制
    caoren: 'control',
    caomao_sp: 'control',
    caopi_jie: 'control',
    // SP刘封：怀兵改写对方的摸牌数 / 出杀次数 / 手牌上限，偏控制
    liufeng_sp: 'control',
    // 严夫人：保城把队友的【杀】改成【兵临城下】并回收♥牌，偏辅助
    yanfuren: 'support',
    // 糜芳：火厄在结束阶段铺火攻，偏直伤
    mifang: 'burst',
    xunyu_sp: 'burst',
    xunyu_zu: 'support',
    luxun_sp: 'control',
    jianggan_sp: 'control',
    bianyue: 'support',
    liubei_sp: 'burst',
    wenqin: 'blade',
    xusheng: 'control',
    xingganning: 'blade',
    // 夏侯荣：奋剑把「自己受到的伤害+1」换成一张无中生有的【决斗】，偏直伤
    xiahourong: 'burst',
    dongyun: 'control',
    simayi_jing: 'control',
    xunyou: 'control',
    // 界荀攸（乱斗池）：奇策 + 界智愚，定位与本体一致
    xunyou_jie: 'control',
    haozhao: 'control',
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
    xiahoudun: 'tank',
    xiahoudun_mou: 'tank',
    qinmi: 'tank',
    caoang: 'tank',
    dengai: 'tank',
    wangyi_jie: 'tank',
    caocao_jie: 'tank',
    caocao: 'tank',
    xiahoudun_jing: 'tank',
    yanyan: 'tank',
    zhugeke: 'tank',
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
    // 新增武将：张翼（暮锐 / 鏖刃，4 血：三时机主动用牌 + 按删项数回收基本牌）
    zhangyi: 'tank',
    // 谋淳于琼：领戍卖血摸牌、顽抗濒死反复回血，5 血肉盾
    chunyuqiong_mou: 'tank',

    // 吕范（调度换装备、典财补牌）辅助，孙邵（弼政补牌、佚典扩大目标）辅助，
    // 吾彦（澜疆按手牌数交换牌差）牌差
    lvfan: 'support',
    sunshao: 'support',
    wuyan: 'card',
    // 神孙权：驭衡临时获得技能，帝力觉醒后靠圣质/权道/持纲持续制造牌差
    sunquan_shen: 'card',

    // 志孙权：承帆按点数区间检索牌、区间外的牌不计入次数限制，属牌差
    sunquan_zhi: 'card',
    // 李婉：联对双向摸牌、别君收牌并翻面防伤，属辅助
    liwan: 'support',
    // SP陈群：定品按已损失体力补牌，属辅助
    chenqun_sp: 'support',
    // 势陈群：定品令失去牌最多者补牌，属辅助
    chenqun_shi: 'support',
    // SP华佗：两张牌当无距离与次数限制的刺【杀】，属菜刀
    huatuo_sp: 'blade',

    // 回复
    zhaoyun_jing: 'heal',
    zhaoyun_shen: 'heal',
    zhaoyun_shan: 'heal',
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

    // SP张翼：殿军额外行动+亢锐续航，坐得住但输出有限
    zhangyi_sp: 'tank',
    // 闪张辽：整兵换牌、突围抢牌，偏控制与牌差
    zhangliao_shan: 'control',
    // 闪张郃：穷途无懈、先著多刀，偏控制与直伤
    zhanghe_shan: 'control',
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
    duyu: 'card',
    // 秦朗：贤膺摸二弃牌并可复用同名牌，牌差定位
    qinlang: 'card',
    // 谋蒋干：明访标记加伤、拼点压制，偏控制
    jianggan_mou: 'control',
    // 蒋干：伪诚补牌、盗书看花色夺牌，偏控制
    jianggan: 'control',
    // SP赵俨：抚宁过牌、秉纪无次数杀，偏菜刀
    zhaoyan_sp: 'blade',
    // 赵俨：同协联动队友出杀与挡伤，辅助定位
    zhaoyan: 'support',
    // 彭羕：嚣翻从牌堆底取牌、侻失限制，牌差定位
    pengyang: 'card',
    // 界吴国太：甘露调度装备、补益濒死救援，回复定位；谋朱然：镇御免费用基本牌、截路拆牌，控制兼肉盾
    wuguotai_jie: 'heal',
    zhuran_mou: 'control',

    // 族王允：解悬偷牌/拆牌，铭戒延长目标，控制定位
    wangyun_zu: 'control',
    // 闪孙坚：平讨逼牌/借刀、绝烈弃牌加伤，先手边锋
    sunjian_shan: 'blade',
    // 朱儁：摧破按牌名字数加伤，直伤
    zhujun: 'burst',
    // 闪朱儁：分敌展示手牌、拒降加出杀次数，菜刀
    zhujun_shan: 'blade',
    // 曹爽：托孤继承技能、擅专控判定区，控制
    caoshuang: 'control',
    // 谋祝融：刃掣弃牌、牙镰火杀，直伤
    zhurong_mou: 'burst',
    // 王瓘：谬焰火攻、失路转化手牌为杀，直伤
    wangguan: 'burst',
    // 王皑：勤励摸牌换伤害，肉盾兼输出
    wangai: 'tank',
    // SP秦朗：昊宠摸至手牌上限、矜谨调手牌上限，牌差
    qinlang_sp: 'card',
    // 界卧龙诸葛：八阵火计看破加藏拙封锁，控制
    wolong_jie: 'control',
    // 界孙登：匡弼按花色回收牌，辅助
    sundeng_jie: 'support',

    // 谋大乔：国色限乐/拆乐、流离转移并给标记，控制
    daqiao_mou: 'control',
    // 谋吕布：无双双闪与伤害+1、利驭夺牌决斗，菜刀
    lvbu_mou: 'blade',
    // 桓阶：谏立给牌逼伤害、清政三选一，辅助
    huanjie: 'support',
    // 势桓阶：共谋换牌授奇策、正朔全场重置，辅助
    huanjie_shi: 'support',
    // 阳球：扫奸令其反复弃置至五张，控制
    yangqiu: 'control',
    // 陈登：周旋记录牌名分配牌堆顶、丰积摸牌，辅助
    chendeng: 'support',
    // 神张辽：猝袭逼阶段、夺锐废装备栏、止啼弃牌，控制
    zhangliao_shen: 'control',

    // 谋关羽：威临转化杀或酒并令目标同色手牌视为杀，夺首首牌增益，菜刀
    guanyu_mou: 'blade',
    // SP祝融：蛮后摸四换弃置、探乱复用本回合弃牌，牌差
    zhurong_sp: 'card',
    // 刘衿刘佩：契心摸牌或出基本牌，纠思翻面视为基本牌，牌差
    liujinliupei: 'card',
    // 骆统：仁政被减伤后摸两张、进谏调整伤害，肉盾
    luotong: 'tank',
    // 钟毓：智对连续同名牌摸牌、捷思按牌名字数取牌，牌差
    zhongyu: 'card',

    // 谋鲁肃：独断重排阶段、英略调体力与摸牌、盟势调平体力，辅助
    lusu_mou: 'support',
    // 曹婴：凌人猜手牌类别加伤并补牌，菜刀
    caoying: 'blade',

    // 星张郃：知略视为普通【杀】且可移动场上牌，菜刀
    zhanghe_xing: 'blade',
    // 星张辽：威风加伤/偷牌，菜刀
    zhangliao_xing: 'blade',
    // 张星彩：枪舞不可响应、甚贤弃基本牌摸牌，菜刀
    zhangxingcai: 'blade',

    // 羊徽瑜：弘仪令伤害来源判定（红摸牌/黑减伤）、劝封加体力上限，辅助
    yanghuiyu: 'support',

    // 王元姬：识预猜测并夺牌+防伤、率俭压缩手牌/装备最多的角色，控制
    wangyuanji: 'control',

    // ── 2026-12-06 新增武将（原画补齐后随 generals.ts 一并登记） ──
    // SP诸葛亮：并驱把双方手牌当声明锦囊用、燔心给他人狂暴无谋并摸牌，偏辅助
    zhugeliang_sp: 'support',
    // 谋周瑜：醉锋弃花色唯一手牌展示并打火伤、顾曲限制“阙”的使用，输出兼控制
    zhouyu_mou: 'burst',
    // 界左慈：役魂按花色取牌并摸牌，牌差
    zuoci_jie: 'card',
    // SP甘宁：奇袭一牌当过河拆桥、奋威回收弃牌堆【杀】，控制
    ganning_sp: 'control',
    // 星丁奉：荡尘令他人交牌并额外结算、翦羽失去装备摸牌，控制
    dingfeng_xing: 'control',
    // 星诸葛瑾：尊谏弃牌令他人摸牌、弘雅重铸免伤，辅助
    zhugejin_xing: 'support',
    // 始赵云：武翊叠基本牌牌名数解锁龙胆/龙魂与无次数限制，输出
    zhaoyun_shi: 'blade',
    // 神吕布：狂暴标记转无前/神愤，群体伤害与多刀，输出
    lvbu_shen: 'blade',
    // 阮瑀：兴作换手牌质量、妙弦把最后一张黑色手牌当任意锦囊，辅助/控制
    ruanyu: 'control',
    // 兀突骨：15 体力肉盾，燃殇按“燃”换体力、悍勇受伤后加伤，坦克
    wutugu: 'tank',
    // 谋黄权：巧对交牌换额外结算/无效，推诚交牌后回牌或补牌，辅助
    huangquan_mou: 'support',
    // 族荀莳：清绝单花色手牌不计上限、萦香把给出的牌变成摸牌，辅助
    xunshi_zu: 'support',
    // 孟获：蛮王摸牌/回血、叛侵把“蛮”当南蛮入侵群伤，输出
    menghuo: 'blade',
    // 族荀淑：神君转化同名牌、八龙按类别摸至角色数，辅助
    xunshu_zu: 'support',
    // 族荀灌：云影把黑手牌当无距离【杀】，输出
    xunguan_zu: 'blade',
    // 荀粲：灼然按条件把场上的牌/半数手牌转成锦囊，辅助
    xuncan: 'support',
    // 刘兰芝：相赴按手牌差变化视为使用基本牌，辅助
    liulanzhi: 'support',
    // 袁绍：会盟转移目标、雄望把锦囊转【无中生有】，输出
    yuanshao: 'blade',
    // 公孙瓒：义从每次用牌明置并摸牌，输出
    gongsunzan: 'blade',
    // 袁术：倾鼎在摸牌/回复/伤害之间循环改写，控制
    yuanshu: 'control',
    // 族钟琰：观骨查看牌堆顶与手牌后取用，控制
    zhongyan_zu: 'control',
    // 张芝：笔心按类别摸牌并把同类手牌转基本牌，辅助
    zhangzhi: 'support',
    // 吴匡：联诛反复调整手牌张数并给最中间的牌开距离/次数，控制
    wukuang: 'control',
    // 势诸葛亮：空城改写伤害牌、远虑回收弃牌，控制
    zhugeliang_shi: 'control',
    // 向宠：维律废栏换装备回血、同裳共享装备，辅助
    xiangchong: 'support',
    // SP钟繇：活墨转换基本牌、佐定保护黑桃牌目标，辅助
    zhongyao_sp: 'support',
    lusu_sp: 'control',
    simayi_sp: 'control',
    wangbi: 'control',
    feishi: 'support',
    xumu: 'control',
    xuhuang_sp: 'control',
    lijue_guosi: 'burst',
    caozhang: 'control',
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



