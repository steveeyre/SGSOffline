/**
 * 武将定位与配合表：供 AI 抓将、布阵与后续决策使用。
 * 定位取“该武将在统率三军里的主要职责”，一名武将可以有多个定位。
 */
import { archetypeOf, type ArchetypeCategory } from './general-archetypes'

export type GeneralRole = 'core' | 'damage' | 'tank' | 'support' | 'control'

/** 武将定位（按主要职责排序，首位即主定位） */
export const GENERAL_ROLES: Record<string, GeneralRole[]> = {
    // 魏
    guojia: ['core', 'support'],
    zhangliao: ['control'],
    zhangliao_mou: ['control'],
    zhangliao_jie: ['control'],
    zhenji: ['damage', 'tank'],
    wenpin: ['tank', 'control'],
    wenpin_jing: ['tank', 'control'],
    xiahoudun: ['tank'],
    xiahoudun_jing: ['tank', 'damage'],
    xiahoudun_mou: ['tank', 'damage'],
    lidian: ['support', 'damage'],
    lidian_jie: ['support', 'damage'],
    shenpei: ['support', 'tank'],
    buzhi: ['support', 'control'],
    luyusheng: ['support', 'control'],
    wuban_zu: ['damage', 'core'],
    weizi: ['support', 'control'],
    luxun_mou: ['control', 'damage'],
    zhangyu: ['control', 'core'],
    zhaoyun_jie: ['tank', 'damage'],
    wangchen_zu: ['core', 'support'],
    guanhai: ['damage', 'control'],
    guanyu_sp: ['damage', 'core'],
    wenyang_sp: ['damage', 'core'],
    zhuji: ['damage', 'control'],
    guojia_mou: ['support', 'core'],
    liuba: ['support', 'control'],
    menghuo_jie: ['damage', 'tank'],
    simayi: ['control', 'core'],
    simayi_jing: ['control', 'core'],
    xuchu_jie: ['damage'],
    dengai: ['tank', 'damage'],
    xunyou: ['core', 'control'],
    xunyou_jie: ['core', 'control'],
    wangyi: ['control', 'support'],
    wangji: ['core', 'control'],
    wangji_jie: ['core', 'control'],
    yuejin: ['damage'],
    yuejin_jie: ['damage'],
    litong: ['damage'],
    litong_jie: ['damage'],
    caocao: ['tank', 'core'],
    caocao_jie: ['tank', 'core'],
    dianwei_jie: ['damage'],
    xuhuang_jie: ['control'],
    xuhuang: ['control'],
    hanhaoshihuan: ['control'],
    xiahouyuan: ['damage'],
    // 蜀
    liubei: ['support', 'core'],
    liubei_jie: ['support', 'core'],
    guanyu: ['damage'],
    zhangfei: ['damage'],
    zhugeliang: ['control', 'support'],
    zhaoyun_jing: ['damage', 'tank'],
    huangyueying: ['damage', 'core'],
    machao: ['damage'],
    machao_jie: ['damage'],
    machao_mou: ['damage'],
    madai: ['damage', 'control'],
    madai_xing: ['damage', 'control'],
    zhangjiao_zhi: ['control', 'damage'],
    jiaxu_sp: ['damage', 'control'],
    diaochan_sp: ['support', 'control'],
    lvboshe: ['control', 'support'],
    chengong_sp: ['control'],
    fuhuanghou_sp: ['control', 'damage'],
    zhaoyun: ['damage'],
    jiangwei: ['control', 'damage'],
    jiangwei_jie: ['control', 'damage'],
    sunshangxiang_sp: ['support', 'control'],
    zhoucang: ['damage'],
    yanyan: ['tank', 'damage'],
    wangping: ['control'],
    huangquan: ['support', 'control'],
    sunqian: ['support'],
    sunqian_jie: ['support', 'core'],
    // 吴
    sunquan: ['core'],
    ganning: ['control'],
    ganning_jie: ['control'],
    huanggai: ['damage'],
    zhouyu: ['damage', 'control'],
    zhouyu_jie: ['damage', 'control'],
    daqiao: ['control'],
    xiaoqiao: ['tank', 'control'],
    xiaoqiao_jie: ['tank', 'control'],
    sunshangxiang: ['support'],
    sunjian: ['damage', 'control'],
    sunce: ['tank', 'damage'],
    zhugejin_jie: ['support'],
    zhugeke: ['damage', 'control'],
    zhugeke_jie: ['damage', 'control'],
    lingtong: ['damage', 'control'],
    luxun_jie: ['core'],
    guyong: ['support'],
    guyong_jie: ['support'],
    dingfeng: ['damage'],
    dingfeng_jie: ['damage'],
    yufan: ['support', 'control'],
    yufan_jie: ['support', 'control'],
    zumao: ['tank'],
    lingcao: ['damage'],
    wujing: ['damage', 'control'],
    lvmeng_mou: ['tank'],
    // 群
    huatuo: ['support'],
    lvbu: ['damage'],
    lvbu_jing: ['damage'],
    diaochan: ['control', 'damage'],
    pangde: ['damage'],
    jiaxu: ['control'],
    chengong: ['support', 'control'],
    jushou: ['core'],
    caifuren: ['support', 'control'],
    fuwan: ['damage', 'control'],
    zhangjiao: ['damage', 'control'],
    zhangjiao_jie: ['damage', 'control'],
    // 乱斗版扩展
    liuchen: ['damage', 'control'],
    huaxiong_jie: ['tank', 'damage'],
    chunyuqiong_mou: ['tank'],
    weiyan: ['damage'],
    luji: ['support', 'tank'],
    haozhao: ['control', 'tank'],
    xuyou: ['core', 'damage'],
    handang_jie: ['damage', 'control'],
    fazheng_jie: ['control', 'support'],
    masu_jie: ['damage', 'control'],
    zhongyao: ['support', 'control'],
    chengpu: ['damage', 'support'],
    cenhun: ['core', 'damage'],
    guotu_jie: ['control', 'support'],
    xiahoushi: ['support', 'damage'],
    gongsunyuan: ['control', 'damage'],
    gongsunyuan_jie: ['control', 'damage'],
    quancong: ['support', 'control'],
    // 乱斗版扩展（二）
    xiahouyuan_jie: ['damage'],
    caoren_mou: ['tank', 'core'],
    caoren: ['tank', 'control'],
    caomao_sp: ['control', 'damage'],
    caopi_jie: ['control'],
    liufeng_sp: ['control', 'support'],
    yanfuren: ['support', 'tank'],
    mifang: ['damage'],
    xunyu_sp: ['damage'],
    xunyu_zu: ['support', 'core'],
    luxun_sp: ['control', 'support'],
    jianggan_sp: ['control'],
    bianyue: ['support'],
    liubei_sp: ['damage'],
    wenqin: ['damage'],
    xusheng: ['control', 'support'],
    xingganning: ['damage', 'control'],
    xiahourong: ['damage'],
    guanyinping: ['damage', 'control'],
    chenqun: ['support', 'control'],
    xunyu: ['core', 'damage'],
    zhurong_jie: ['damage', 'control'],
    liushan_jie: ['support'],
    zhangzhaozhanghong_jie: ['support', 'control'],
    dongzhuo: ['tank', 'damage'],
    pangtong: ['core', 'damage'],
    yanliangwenchou_jie: ['damage', 'core'],
    zhoufei_jie: ['support', 'control'],
    bulianshi_jie: ['support'],
    kuailiangkuaiyue: ['control', 'support'],
    gaoshun_jie: ['damage', 'control'],
    zhoufang: ['control', 'support'],
    zhugeliang_jie: ['control', 'core'],
    sunjian_jie: ['core', 'support'],
    sunce_jie: ['core', 'damage'],
    guojia_jie: ['core', 'support'],
    huanggai_jie: ['damage'],
    pangde_jie: ['damage'],
    jiaxu_jie: ['control', 'damage'],
    chengong_jie: ['support', 'control'],
    // 乱斗版扩展（三）：界将升级
    sunshangxiang_jie: ['support', 'core'],
    daqiao_jie: ['control'],
    chengpu_jie: ['damage', 'support'],
    caifuren_jie: ['support', 'control'],
    caoxiu_jie: ['damage', 'control'],
    wangyi_jie: ['control', 'tank'],
    zhangfei_jie: ['damage'],
    taishici_jie: ['damage', 'control'],
    // 乱斗版扩展（四）：新增武将
    guohuai_jie: ['core', 'support'],
    sunxiu_jie: ['control', 'support'],
    zhuhuan: ['damage', 'tank'],
    huangzhong_jie: ['damage'],
    zhuzhi_jie: ['support', 'tank'],
    zhugezhan: ['control', 'core'],
    zhangxiu: ['damage', 'control'],
    liru: ['damage', 'control'],
    lisu: ['tank', 'support'],
    xujing: ['core', 'support'],
    xujing_sp: ['support', 'core'],
    quyi: ['damage', 'control'],
    // 乱斗版扩展（五）：新增武将
    zhonghui_jie: ['core', 'control'],
    zhangchunhua_jie: ['damage', 'control'],
    zhangsong_jie: ['support', 'control'],
    fuhuanghou_jie: ['control', 'tank'],
    zhuran_jie: ['damage', 'control'],
    caochong_jie: ['tank', 'support'],
    mizhu: ['support', 'core'],
    caorui: ['support', 'tank'],
    // 乱斗版扩展（六）
    xuezong: ['control', 'support'],
    jiangqin: ['control', 'support'],
    zhoucang_jie: ['damage', 'support'],
    // 乱斗版扩展（十）
    qiaozhou: ['support', 'core'],
    liuyan: ['damage', 'core'],
    lvbu_jie: ['damage'],
    // 族王氏
    wanghun_zu: ['support', 'core'],
    wanglun_zu: ['control', 'damage'],
    wangguang_zu: ['core', 'damage'],
    // 族荀采 / 族荀谌
    xuncai_zu: ['damage', 'core'],
    xunchen_zu: ['control', 'core'],
    wuguotai_jie: ['support', 'control'],
    zhuran_mou: ['tank', 'control'],
    wangyun_zu: ['control'],
    sunjian_shan: ['damage'],
    zhujun: ['damage'],
    zhujun_shan: ['damage'],
    caoshuang: ['control'],
    zhurong_mou: ['damage'],
    wangguan: ['damage'],
    wangai: ['tank', 'damage'],
    qinlang_sp: ['core', 'support'],
    wolong_jie: ['control', 'support'],
    sundeng_jie: ['support', 'core'],
    daqiao_mou: ['control'],
    lvbu_mou: ['damage'],
    huanjie: ['support', 'control'],
    huanjie_shi: ['support', 'control'],
    yangqiu: ['control'],
    chendeng: ['support', 'control'],
    zhangliao_shen: ['control', 'damage'],
    guanyu_mou: ['damage'],
    zhurong_sp: ['damage', 'control'],
    liujinliupei: ['support', 'core'],
    luotong: ['tank', 'support'],
    zhongyu: ['core', 'control'],
    lusu_mou: ['support', 'control'],
    caoying: ['damage', 'core'],
    zhanghe_xing: ['damage', 'core'],
    zhangliao_xing: ['damage', 'control'],
    zhangxingcai: ['damage'],
    yanghuiyu: ['support', 'tank'],
    wangyuanji: ['control', 'support'],
    sunquan_zhi: ['core', 'damage'],
    liwan: ['support'],
    chenqun_sp: ['support'],
    chenqun_shi: ['support'],
    huatuo_sp: ['damage', 'support'],
    zhugeliang_sp: ['support', 'control'],
    zhouyu_mou: ['damage', 'control'],
    zuoci_jie: ['support', 'damage'],
    ganning_sp: ['control', 'damage'],
    dingfeng_xing: ['control', 'damage'],
    zhugejin_xing: ['support', 'control'],
    zhaoyun_shi: ['damage', 'core'],
    lvbu_shen: ['damage'],
    ruanyu: ['support', 'control'],
    wutugu: ['damage', 'core'],
    huangquan_mou: ['support'],
    xunshi_zu: ['support', 'core'],
    menghuo: ['damage', 'core'],
    zhongyan_zu: ['control', 'core'],
    xunshu_zu: ['support', 'core'],
    xunguan_zu: ['damage'],
    xuncan: ['support', 'control'],
    liulanzhi: ['support'],
    yuanshao: ['damage'],
    gongsunzan: ['damage'],
    yuanshu: ['control'],
    wukuang: ['control'],
    zhugeliang_shi: ['control'],
    xiangchong: ['support'],
    zhongyao_sp: ['support'],
    lusu_sp: ['support', 'control'],
    simayi_sp: ['control', 'damage'],
    wangbi: ['control'],
    feishi: ['support'],
    xumu: ['control'],
    xuhuang_sp: ['control'],
    lijue_guosi: ['damage'],
    caozhang: ['control'],
    zhangzhi: ['support', 'damage'],
    sunquan_sp: ['core'],
    lvmeng_sp: ['core', 'support'],
    zhangni: ['damage'],
    malun: ['support'],
    wangjun: ['core'],
    huangfusong: ['damage', 'control'],
    dongbai: ['control', 'support'],
    menghuo_mou: ['damage'],
    gaoding: ['control', 'damage'],
    sunziliufang: ['support', 'core'],
    liyixiejing: ['damage'],
    liuzan: ['damage', 'support'],
}

/**
 * 流派 → 定位的默认映射：`GENERAL_ROLES` 没登记时按这条取，不再一律 `['core']`。
 *
 * 原来的兜底把「没登记定位」和「真的是核心」混成同一件事：`ai-strategy` 给 core 额外 +8，
 * `ai-respond-helpers` 把 core 当 `canDamage`，于是一个辅助型武将会被当成核心去抢、去出杀。
 * 一张武将只能有一个主分类，所以按主分类取一个主定位足够；确需第二定位的写进 `GENERAL_ROLES`。
 */
const ROLE_BY_ARCHETYPE: Record<ArchetypeCategory, GeneralRole[]> = {
    辅助: ['support'],
    回复: ['support'],
    防御: ['tank'],
    菜刀: ['damage'],
    直伤: ['damage'],
    控制: ['control'],
    牌差: ['core'],
    特殊: ['core'],
}

export function rolesOf(generalId: string): GeneralRole[] {
    const explicit = GENERAL_ROLES[generalId]
    if (explicit) return explicit
    const arch = archetypeOf(generalId)
    return arch ? ROLE_BY_ARCHETYPE[arch.category] : ['core']
}

export function hasRole(generalId: string, role: GeneralRole): boolean {
    return rolesOf(generalId).includes(role)
}

/**
 * 配合权重：抓到搭档后价值提升的量。
 * 只记录引擎里真实成立的联动（给牌、卖血、改判、弃牌触发等），不做想象。
 */
const SYNERGY: Array<[string, string, number]> = [
    // 郭嘉【遗计】给牌：惠及需要牌的武将
    ['guojia', 'huangyueying', 8], ['guojia', 'huatuo', 7], ['guojia', 'sunshangxiang', 6],
    ['guojia', 'huanggai', 6], ['guojia', 'caocao', 5], ['guojia', 'simayi', 6],
    ['guojia', 'xiaoqiao', 5], ['guojia', 'zhangfei', 5], ['guojia', 'luxun_jie', 6],
    // 刘备【仁德】给牌
    ['liubei', 'zhangfei', 7], ['liubei', 'guanyu', 6], ['liubei', 'huatuo', 6],
    ['liubei', 'huanggai', 5], ['liubei', 'huangyueying', 6], ['liubei', 'luxun_jie', 5],
    ['liubei', 'sunquan', 5],
    // 华佗【急救/青囊】保住卖血与低血武将
    ['huatuo', 'huanggai', 7], ['huatuo', 'huangyueying', 5], ['huatuo', 'sunshangxiang', 5],
    ['huatuo', 'xiahoudun', 5], ['huatuo', 'yanyan', 4],
    // 判定系：观星控顶 + 改判
    ['zhugeliang', 'zhangjiao', 6], ['zhugeliang', 'simayi', 5], ['zhugeliang', 'zhugejin_jie', 5],
    ['zhangjiao', 'simayi', 4], ['zhangjiao', 'zhenji', 4], ['simayi', 'zhenji', 5],
    // 弃牌/失去牌触发：奇制、旋风、连营、枭姬、屯田
    ['wangji', 'lingtong', 6], ['wangji', 'luxun_jie', 6], ['wangji', 'sunshangxiang', 5],
    ['dengai', 'wangyi', 5], ['dengai', 'sunshangxiang', 4],
    // 令队友出杀：忠勇、明策
    ['zhoucang', 'guanyu', 5], ['zhoucang', 'zhangfei', 5], ['zhoucang', 'machao_jie', 4], ['zhoucang', 'machao_mou', 4],
    ['chengong', 'lvbu', 6], ['chengong', 'lvbu_jing', 6], ['chengong', 'machao', 5],
    // 拆牌/控牌组合
    ['zhangliao', 'xuhuang', 4], ['ganning_jie', 'daqiao', 4], ['wangping', 'xuhuang', 4],
    ['fuwan', 'zhangliao', 4],
    // 回复/续航
    ['sunshangxiang', 'huanggai', 6], ['sunshangxiang', 'xiahoudun', 5],
    ['sunqian', 'liubei', 5], ['guyong', 'sunquan', 5], ['huangquan', 'sunquan', 4],
    // 改判 + 判定牌收益：鬼道/鬼才让洛神连续拿黑；华佗自疗触发良助
    ['zhangjiao_jie', 'zhenji_jie', 6], ['simayi_jing', 'zhenji_jie', 6],
    ['huatuo_jie', 'sunshangxiang_sp', 6],
    // 组队：刘备给牌 → 黄月英集智 / 张飞连杀（原有条目保留）
    // 组队：小乔天香把伤害转给曹操，曹操奸雄收回 AOE 牌再次使用；天香的♥牌靠郭嘉/荀彧补
    ['caocao', 'xiaoqiao', 6], ['caocao_jie', 'xiaoqiao', 6],
    ['xunyu', 'xiaoqiao', 5],
    // 组队：诸葛瑾缓释替甄姬改洛神判定
    ['zhugejin_jie', 'zhenji', 5], ['zhugejin', 'zhenji_jie', 5],
    // 组队：孙权/张飞吃补牌将
    ['guojia', 'sunquan', 5], ['xunyu', 'sunquan', 5], ['lusu_jie', 'sunquan', 5],
    ['xunyu', 'zhangfei', 5], ['lusu_jie', 'zhangfei', 5],
    // 组队：乱武逼出的杀 → 伏完/祝融/魏延的出杀收益
    ['jiaxu', 'fuwan', 5], ['jiaxu', 'zhurong_jie', 5], ['jiaxu', 'weiyan', 5],
    ['jiaxu_jie', 'fuwan_jie', 5], ['jiaxu_jie', 'zhurong_jie', 5], ['jiaxu_jie', 'weiyan', 5],
    // 组队：国色判定 → 改判武将
    ['daqiao', 'simayi', 4], ['daqiao', 'zhangjiao', 4], ['daqiao', 'zhugejin_jie', 4],
    ['daqiao_jie', 'simayi_jing', 5], ['daqiao_jie', 'zhangjiao_jie', 5], ['daqiao_jie', 'zhugejin', 5],
    // 组队：离间决斗 → 决斗收益将
    ['diaochan', 'lvbu', 5], ['diaochan', 'sunce', 4], ['diaochan', 'liuchen', 4],
    ['diaochan_jie', 'lvbu_jie', 5], ['diaochan_jie', 'yanliangwenchou_jie', 4],
    // 组队：甘宁拆队友界陆逊触发谦逊；钟繇佐定补牌，形成三人循环
    ['ganning', 'luxun_jie', 5], ['ganning', 'zhongyao', 5],
    ['ganning_jie', 'luxun_jie', 5], ['ganning_jie', 'zhongyao', 5],
    ['luxun_jie', 'zhongyao', 5],
    // 组队：偷牌/拆牌互相配合，更快打空对方手牌再进攻
    ['zhangliao', 'ganning', 4], ['zhangliao', 'zhanghe_jie', 4], ['ganning', 'zhanghe_jie', 4],
    ['zhangliao_jie', 'ganning_jie', 4], ['zhangliao_jie', 'zhanghe_jie', 4], ['ganning_jie', 'zhanghe_jie', 4],
    ['zhangliao_mou', 'ganning_jie', 4], ['zhangliao_mou', 'zhanghe_jie', 4],
    ['ganning', 'wangping', 4], ['zhangliao', 'gongsunyuan', 4], ['ganning_jie', 'haozhao', 4],
    // 组队：曹操奸雄回收伤害牌/AOE → 祝融巨象再拿、荀攸奇策转化
    ['caocao', 'zhurong_jie', 4], ['caocao_jie', 'zhurong_jie', 4],
    ['caocao', 'xunyou', 5], ['caocao_jie', 'xunyou', 5],
    // 组队：华佗保卖血将（界形态单独记一条，界/基不归一）；郭嘉与华佗沿用上面的 7 分
    ['huatuo', 'xunyu', 5],
    ['huatuo_jie', 'huanggai_jie', 7], ['huatuo_jie', 'xiahoudun_jing', 5],
    ['huatuo_jie', 'xiahoudun_mou', 5],
    ['huatuo_jie', 'guojia_jie', 5], ['huatuo_jie', 'xunyu', 5],
    // 组队：移动/调度装备 → 枭姬
    ['zhanghe_jie', 'sunshangxiang_jie', 6], ['lvfan', 'sunshangxiang_jie', 6],
    ['zhanghe_jie', 'sunshangxiang', 5],
    // 组队：李典忘隙与卖血将互相补牌
    ['lidian_jie', 'guojia_jie', 5], ['lidian_jie', 'xunyu', 5],
    ['lidian_jie', 'huanggai_jie', 5], ['lidian_jie', 'xiahoudun_jing', 4],
    // 组队：界黄盖诈降连杀 + 界周瑜英姿供牌/反间逼位
    ['huanggai_jie', 'zhouyu_jie', 5],
    // 组队：裸衣令【杀】/【决斗】伤害+1 → 供杀供牌、明策/明鉴/密诏逼出杀、离间逼决斗
    ['xuchu_jie', 'liubei', 5], ['xuchu_jie', 'caorui', 6], ['xuchu_jie', 'liuxie', 5],
    ['xuchu_jie', 'lusu_jie', 4], ['xuchu_jie', 'guojia', 4], ['xuchu_jie', 'xunyu', 4],
    ['xuchu_jie', 'chengong', 6], ['xuchu_jie', 'diaochan', 6], ['xuchu_jie', 'diaochan_jie', 6],
    // 组队：直谏/直言把装备送进孙尚香装备区，替换原装备即失去装备触发枭姬
    ['zhangzhaozhanghong_jie', 'sunshangxiang_jie', 6], ['zhangzhaozhanghong_jie', 'sunshangxiang', 5],
    ['yufan', 'sunshangxiang_jie', 5], ['yufan_jie', 'sunshangxiang_jie', 5],
    ['yufan', 'sunshangxiang', 4],
    // 组队：华佗保住其余卖血将，卖血将才敢持续卖（界形态单独记）
    ['huatuo', 'caocao', 5], ['huatuo', 'simayi', 4], ['huatuo', 'wangyi', 5],
    ['huatuo', 'fazheng_jie', 4],
    ['huatuo', 'caorui', 4], ['huatuo', 'xunyou', 4], ['huatuo', 'zhangchunhua_jie', 5],
    ['huatuo', 'huaxiong_jie', 5],
    ['huatuo_jie', 'caocao_jie', 5], ['huatuo_jie', 'simayi_jing', 4],
    ['huatuo_jie', 'wangyi_jie', 5], ['huatuo_jie', 'fazheng_jie', 4],
    ['huatuo_jie', 'caorui', 4], ['huatuo_jie', 'xunyou', 4], ['huatuo_jie', 'zhangchunhua_jie', 5],
    ['huatuo_jie', 'huaxiong_jie', 5],
    // 组队：李典忘隙给卖血将补牌
    ['lidian_jie', 'caocao_jie', 4], ['lidian_jie', 'xiahoudun', 4], ['lidian_jie', 'simayi', 4],
    ['lidian_jie', 'wangyi', 4], ['lidian_jie', 'fazheng_jie', 4],
    ['lidian_jie', 'caorui', 4],
    // 组队：王基奇制弃牌 → 邓艾回合外失去牌触发屯田
    ['wangji', 'dengai', 6],
    // 组队：界鲁肃好施/缔盟吃补牌与给牌（刘备、曹叡、刘协、张松）
    ['lusu_jie', 'guojia', 5], ['lusu_jie', 'xunyu', 5], ['lusu_jie', 'liubei', 5],
    ['lusu_jie', 'caorui', 4], ['lusu_jie', 'liuxie', 4], ['lusu_jie', 'zhangsong_jie', 4],
    // 组队：界法正恩怨/眩惑吃补牌
    ['fazheng_jie', 'guojia', 5], ['fazheng_jie', 'xunyu', 5], ['fazheng_jie', 'liubei', 5],
    ['fazheng_jie', 'lusu_jie', 4],
    // 组队：明鉴/密诏/放权 → 出杀收益（伏完谋溃、祝融烈刃、魏延狂骨）
    ['caorui', 'fuwan', 5], ['caorui', 'zhurong_jie', 5], ['caorui', 'weiyan', 5],
    ['liuxie', 'fuwan', 5], ['liuxie', 'zhurong_jie', 5], ['liuxie', 'weiyan', 5],
    ['liushan_jie', 'fuwan', 4], ['liushan_jie', 'zhurong_jie', 5], ['liushan_jie', 'weiyan', 5],
    // 组队：放权给回合内强将多打一整回合
    ['liushan_jie', 'sunquan', 5], ['liushan_jie', 'huangyueying', 5], ['liushan_jie', 'zhangfei', 5],
    ['liushan_jie', 'huanggai_jie', 5], ['liushan_jie', 'diaochan', 4],
    // 组队：观微令出牌阶段高收益武将再执行一个出牌阶段
    ['panjun', 'sunquan', 5], ['panjun', 'huangyueying', 5], ['panjun', 'zhugeke', 5],
    ['panjun', 'huanggai_jie', 5], ['panjun', 'lusu_jie', 4],
    // 组队：华佗/李典 + 更多卖血将（戏志才筹策、周不疑四论、钟会权计）
    ['huatuo', 'xizhicai', 5], ['huatuo', 'zhoubuyi', 5], ['huatuo', 'zhonghui_jie', 5],
    ['huatuo_jie', 'xizhicai', 5], ['huatuo_jie', 'zhoubuyi', 5], ['huatuo_jie', 'zhonghui_jie', 5],
    ['lidian_jie', 'xizhicai', 4], ['lidian_jie', 'zhoubuyi', 4], ['lidian_jie', 'zhonghui_jie', 4],
    // 组队：周妃良姻吃“置于武将牌上”的牌（屯田/权计/谦逊）
    ['zhoufei_jie', 'dengai', 5], ['zhoufei_jie', 'zhonghui_jie', 5], ['zhoufei_jie', 'luxun_jie', 5],
    ['zhoufei_jie', 'zumao', 5], ['zhoufei_jie', 'litong', 5], ['zhoufei_jie', 'chengpu', 5],
    ['zhoufei_jie', 'lisu', 5], ['zhoufei_jie', 'guanqiujian', 5], ['zhoufei_jie', 'chenlin', 5],
    ['zhoufei_jie', 'lifeng', 5], ['zhoufei_jie', 'zhanghe_sp', 5],
    ['zhoufei_jie', 'lukai', 5], ['zhoufei_jie', 'baoxin', 5], ['zhoufei_jie', 'liufeng_jie', 5],
    ['zhoufei_jie', 'zhanghe_shan', 5], ['zhoufei_jie', 'zhoutai', 5],
    // 组队：关平龙吟吃多摸牌武将（英姿/好施/巨贾）
    ['guanping', 'zhouyu_jie', 5], ['guanping', 'lusu_jie', 5], ['guanping', 'mizhu', 5],
    ['guanping', 'sunquan', 4],
    // 组队：孙休宴诛/兴学与孙尚香装备区、摸牌互动
    ['sunxiu_jie', 'sunshangxiang', 5], ['sunxiu_jie', 'sunshangxiang_jie', 5],
    // 组队：界朱然胆守吃补牌
    ['zhuran_jie', 'guojia', 5], ['zhuran_jie', 'xunyu', 5], ['zhuran_jie', 'liubei', 5],
    ['zhuran_jie', 'lusu_jie', 4], ['zhuran_jie', 'zhangsong_jie', 4],
    // 组队：满宠峻刑给队友翻面 → 翻面收益（酒诗/设变/带砺）
    ['manchong_jie', 'caozhi_jie', 5], ['manchong_jie', 'xiahouyuan_jie', 5], ['manchong_jie', 'luoxian', 5],
    // 组队：荀攸/族荀攸/SP孟获的南蛮与转化吃曹操奸雄、祝融巨象
    ['caocao', 'xunyou_zu', 5], ['caocao', 'menghuo_sp', 5],
    ['caocao_jie', 'xunyou_zu', 5], ['caocao_jie', 'menghuo_sp', 5],
    ['zhurong_jie', 'xunyou', 5], ['zhurong_jie', 'xunyou_zu', 5], ['zhurong_jie', 'menghuo_sp', 5],
    // 组队：界/谋吕蒙克己吃补牌
    ['lvmeng_jie', 'guojia', 5], ['lvmeng_jie', 'xunyu', 5], ['lvmeng_jie', 'liubei', 5],
    ['lvmeng_jie', 'lusu_jie', 5],
    ['lvmeng_mou', 'guojia', 5], ['lvmeng_mou', 'xunyu', 5], ['lvmeng_mou', 'liubei', 5],
    ['lvmeng_mou', 'lusu_jie', 5],
    // 组队：界凌统旋风吃杜预三陈 / 法正
    ['lingtong_jie', 'duyu', 5], ['lingtong_jie', 'fazheng_jie', 5],
    // 组队：SP蔡文姬/裴秀/张绣/麹义吃补牌
    ['caiwenji_sp', 'guojia', 5], ['caiwenji_sp', 'xunyu', 5],
    ['caiwenji_sp', 'liubei', 5], ['caiwenji_sp', 'lusu_jie', 4],
    ['peixiu', 'guojia', 5], ['peixiu', 'xunyu', 5],
    ['peixiu', 'liubei', 5], ['peixiu', 'lusu_jie', 4],
    ['zhangxiu', 'guojia', 5], ['zhangxiu', 'xunyu', 5],
    ['zhangxiu', 'liubei', 5], ['zhangxiu', 'lusu_jie', 4],
    ['quyi', 'guojia', 5], ['quyi', 'xunyu', 5],
    ['quyi', 'liubei', 5], ['quyi', 'lusu_jie', 4],
]

const SYNERGY_MAP = new Map<string, number>()
for (const [a, b, w] of SYNERGY) {
    SYNERGY_MAP.set(`${a}|${b}`, w)
    SYNERGY_MAP.set(`${b}|${a}`, w)
}

/** 界刘备与刘备共用同一套技能与配合；查询配合时归一到刘备。 */
function synergyId(generalId: string): string {
    return generalId === 'liubei_jie' ? 'liubei' : generalId
}

/** 两名武将之间的配合权重（无配合返回 0） */
export function synergyWeight(a: string, b: string): number {
    return SYNERGY_MAP.get(`${synergyId(a)}|${synergyId(b)}`) ?? 0
}

/**
 * 技能级配合：同一名角色同时拥有这两个技能时成立的闭环。
 *
 * 与上面的武将级 SYNERGY 并列。同一名角色同时拥有这两个技能时成立：
 * 奇技模式（武将 + 一个奇技）、双将（两个武将的技能集中在一个角色身上）、
 * 以及首领/敌人携带多个技能的设计。所以键用技能 id 而不是武将 id。
 * 只收录在引擎实现里真正成立的组合；
 * 权重按“每次触发多赚多少牌/伤害”估：6 是顺带收益，8–10 是常规过牌，12 以上是每回合稳定净赚。
 *
 * 界/竞形态按 skillBaseId 同口径归一（`_jie_` / `_jing_` 去掉），
 * 因此同一条记录对基础版、界版与奇技授予的技能都生效。
 */
const SKILL_SYNERGY: Array<[string, string, number]> = [
    // 弃牌/失血 → 伤逝补牌：黩武、制衡、离间、慎行、流离、天香、峻攻
    ['zhugeke_duwu', 'zhangchunhua_shangshi', 12],
    ['zhugeke_duwu', 'zhangchunhua_jueqing', 8],
    ['sunquan_zhiheng', 'zhangchunhua_shangshi', 8],
    ['diaochan_lijian', 'zhangchunhua_shangshi', 8],
    ['guyong_shenxing', 'zhangchunhua_shangshi', 8],
    ['daqiao_liuli', 'zhangchunhua_shangshi', 6],
    ['xiaoqiao_tianxiang', 'zhangchunhua_shangshi', 6],
    ['gaolan_jungong', 'zhangchunhua_shangshi', 8],
    // 失去体力 → 诈降摸三
    ['weiyan_qimou', 'huanggai_zhaxiang', 12],
    ['wangyi_zhenlie', 'huanggai_zhaxiang', 8],
    ['huanggai_kurou', 'zhangchunhua_shangshi', 10],
    // 自伤 → 卖血收益（遗计/节命不要求伤害来源，无来源自伤也能触发）
    ['dianwei_qiangxi', 'guojia_yiji', 12],
    ['dianwei_qiangxi', 'xunyu_jieming', 12],
    ['dianwei_qiangxi', 'zhangchunhua_shangshi', 10],
    ['dianwei_qiangxi', 'caochong_chengxiang', 10],
    ['dianwei_qiangxi', 'xizhicai_chouce', 8],
    ['dianwei_qiangxi', 'zhaoyun_shan_zhendan', 8],
    ['jiaxu_weimu', 'dianwei_qiangxi', 14],
    // 失去装备 → 枭姬摸牌 / 旋风拆牌
    ['sunshangxiang_xiaoji', 'caifuren_xianzhou', 14],
    ['lingtong_xuanfeng', 'caifuren_xianzhou', 10],
    ['zhanghe_qiaobian', 'sunshangxiang_xiaoji', 8],
    ['caoren_mou_jiewei', 'sunshangxiang_xiaoji', 8],
    ['xiahouyuan_shensu', 'sunshangxiang_xiaoji', 8],
    // 弃置他人牌 → 落英回收
    ['lingtong_xuanfeng', 'caozhi_jie_luoying', 12],
    ['liru_fencheng', 'caozhi_jie_luoying', 12],
    ['zhenghun_qiangzhi', 'caozhi_jie_luoying', 8],
    // 焚城 + 完杀：同角色时重伤害无法被救
    ['liru_fencheng', 'jiaxu_wansha', 10],
    // 拼点：天辩用牌堆顶白嫖点数，再吃拼点收益
    ['qinmi_tianbian', 'taishici_tianyi', 12],
    ['qinmi_tianbian', 'gaoshun_xianzhen', 12],
    ['qinmi_tianbian', 'jianyong_qiaoshuo', 10],
    ['qinmi_tianbian', 'lukang_zu_gucheng', 8],
    // 出杀：咆哮 + 加伤/转化
    ['zhangfei_paoxiao', 'xuchu_jie_luoyi', 14],
    ['zhangfei_paoxiao', 'guanyu_wusheng', 10],
    // 判定牌回收：雷击判定后被天妒拿走
    ['zhangjiao_leiji', 'guojia_tiandu', 8],
    ['zhangjiao_leiji', 'zhaoyun_longdan', 10],
    ['zhangjiao_leiji', 'zhenji_qingguo', 10],
    // 获得牌 → 自书再摸一张
    ['maliang_zishu', 'guojia_yiji', 8],
    ['maliang_zishu', 'xunyu_jieming', 10],
    ['maliang_zishu', 'zhangchunhua_shangshi', 10],
    // 清空手牌 → 连营 / 空城
    ['liubei_rende', 'luxun_lianying', 8],
    ['liubei_rende', 'zhugeliang_kongcheng', 8],
    ['caorui_mingjian', 'luxun_lianying', 8],
    ['caorui_mingjian', 'zhugeliang_kongcheng', 8],
    ['xunyou_qice', 'zhugeliang_kongcheng', 6],
    ['xunyou_qice', 'luxun_lianying', 6],
    // 技能流跳过弃牌阶段
    ['lvmeng_keji', 'zhugeke_duwu', 10],
    ['lvmeng_keji', 'wolong_huoji', 8],
    ['lvmeng_keji', 'guanyinping_xuehen', 8],
    // 属性传导（同角色）
    ['pangtong_lianhuan', 'guanyinping_xuehen', 10],
    ['pangtong_lianhuan', 'cenhun_lianhuo', 8],
    // 回复 → 良助摸牌
    ['huatuo_qingnang', 'sp_sunshangxiang_liangzhu', 10],
    // 手牌最多 → 骄恣加伤
    ['quyi_jiaozi', 'mizhu_jujia', 8],
    // 判定牌 → 筑围：铁骑等判定为【杀】/伤害锦囊时收回并加成
    ['machao_tieqi', 'lukang_zhuwei', 8],
    // 回合内弃【杀】→ 屯田（制衡、苦肉等主动弃牌路径）
    ['sunquan_zhiheng', 'dengai_tuntian', 8],
    ['huanggai_kurou', 'dengai_tuntian', 6],
    // 改判 → 洛神连续判定
    ['zhenji_luoshen', 'zhangjiao_guidao', 10],
    ['zhenji_luoshen', 'simayi_guicai', 8],
    // 失去体力 → 诈降（黄盖苦肉是最直接的发动机）
    ['huanggai_kurou', 'huanggai_zhaxiang', 12],
    // 挑衅逼对方出杀 → 自己出闪触发雷击
    ['jiangwei_tiaoxin', 'zhangjiao_leiji', 8],
    // 完杀 + 直伤：回合内两次/多次伤害，濒死时其他人不能救
    ['jiaxu_wansha', 'dianwei_qiangxi', 8],
    ['jiaxu_wansha', 'zhugeke_duwu', 8],
    // 多摸牌 → 制衡/咆哮的牌源（单人/双将）
    ['sunquan_zhiheng', 'zhouyu_yingzi', 6],
    ['sunquan_zhiheng', 'mizhu_jujia', 6],
    ['sunquan_zhiheng', 'lusu_haoshi', 6],
    ['zhangfei_paoxiao', 'zhouyu_yingzi', 6],
    ['zhangfei_paoxiao', 'mizhu_jujia', 8],
    ['zhangfei_paoxiao', 'lusu_haoshi', 6],
    // 空手牌：志继觉醒的同时被空城保护
    ['jiangwei_zhiji', 'zhugeliang_kongcheng', 8],
    // 判定牌回收：天妒把落神/刚烈/悲歌/筹策的判定牌拿走
    ['zhenji_luoshen', 'guojia_tiandu', 8],
    ['xiahoudun_ganglie', 'guojia_tiandu', 6],
    ['caiwenji_jie_beige', 'guojia_tiandu', 6],
    ['xizhicai_chouce', 'guojia_tiandu', 6],
    // 主动弃置自己装备区的牌 → 枭姬
    ['sunshangxiang_xiaoji', 'sunquan_zhiheng', 6],
    ['sunshangxiang_xiaoji', 'huanggai_kurou', 6],
    // 裸衣 + 多刀/双雄：每一次出杀或决斗都吃伤害+1
    ['xuchu_jie_luoyi', 'yanliang_shuangxiong', 12],
    ['xuchu_jie_luoyi', 'litong_tuifeng', 8],
    ['xuchu_jie_luoyi', 'lingcao_dufeng', 8],
    ['xuchu_jie_luoyi', 'pangde_jie_jianchu', 8],
    // 短兵多目标 → 每个额外目标都吃谋溃 / 裸衣加伤
    ['dingfeng_duanbing', 'fuwan_moukui', 8],
    ['dingfeng_duanbing', 'xuchu_jie_luoyi', 8],
    // 失去体力 → 界黄盖诈降摸三
    ['huanggai_zhaxiang', 'gaolan_jungong', 8],
    ['huanggai_zhaxiang', 'wenyang_zhuifeng', 8],
    ['huanggai_zhaxiang', 'caoren_weikui', 8],
    ['huanggai_zhaxiang', 'sunjian_wulie', 10],
    ['huanggai_zhaxiang', 'jiangwei_mou_kunfen', 6],
    // 自书：回合内非本技能获得牌 → 再摸一张（额外摸牌技能供牌）
    ['maliang_zishu', 'zhouyu_yingzi', 6],
    ['maliang_zishu', 'mizhu_jujia', 8],
    ['maliang_zishu', 'lusu_haoshi', 6],
    // 筹策判定 → 鬼道/鬼才改判
    ['xizhicai_chouce', 'zhangjiao_guidao', 8],
    ['xizhicai_chouce', 'simayi_guicai', 8],
    // 良姻：牌移出游戏 / 游戏外的牌进手牌区
    ['zhoufei_liangyin', 'dengai_tuntian', 6],
    ['zhoufei_liangyin', 'zhonghui_quanji', 6],
    ['zhoufei_liangyin', 'luxun_jie_qianxun', 6],
    // 死谏：把手牌打空 → 摸两张
    ['tianfeng_shi_sijian', 'liubei_rende', 8],
    ['tianfeng_shi_sijian', 'caorui_mingjian', 8],
    ['tianfeng_shi_sijian', 'liuxie_mizhao', 8],
    ['tianfeng_shi_sijian', 'xunyou_qice', 6],
    // 龙吟：红杀不计次数并摸牌，多摸牌技能提供杀源
    ['guanping_longyin', 'zhouyu_yingzi', 6],
    ['guanping_longyin', 'mizhu_jujia', 8],
    ['guanping_longyin', 'lusu_haoshi', 6],
    // 枭姬：兴学额外摸牌找装备
    ['sunshangxiang_xiaoji', 'sunxiu_xingxue', 6],
    // 克己（界/谋）+ 多摸牌技能
    ['lvmeng_keji', 'zhouyu_yingzi', 6],
    ['lvmeng_keji', 'mizhu_jujia', 8],
    ['lvmeng_keji', 'lusu_haoshi', 6],
    ['lvmeng_mou_keji', 'zhouyu_yingzi', 6],
    ['lvmeng_mou_keji', 'mizhu_jujia', 8],
    ['lvmeng_mou_keji', 'lusu_haoshi', 6],
    // 旋风：制衡主动丢装备 / 恪守造成伤害后弃牌再触发
    ['lingtong_xuanfeng', 'sunquan_zhiheng', 8],
    ['lingtong_xuanfeng', 'lukang_keshou', 8],
    // 裸衣 + 决斗来源（桡锋/战绝/势斩/却敌）
    ['xuchu_jie_luoyi', 'wenyang_zhuifeng', 8],
    ['xuchu_jie_luoyi', 'wenyang_quedi', 8],
    ['xuchu_jie_luoyi', 'liuchen_zhanjue', 10],
    ['xuchu_jie_luoyi', 'huaxiong_shizhan', 8],

//界简雍与拼点将（谋蒋干等）有配合（组队） 
//谋于禁与获得护甲的武将有配合（组队）
]

/** 与 generals.skillBaseId 同口径的本地归一，避免 general-meta 反向依赖 generals */
function skillKey(id: string): string {
    return id.replace(/_(jie|jing)_/g, '_')
}

const SKILL_SYNERGY_MAP = new Map<string, number>()
for (const [a, b, w] of SKILL_SYNERGY) {
    SKILL_SYNERGY_MAP.set(`${skillKey(a)}|${skillKey(b)}`, w)
    SKILL_SYNERGY_MAP.set(`${skillKey(b)}|${skillKey(a)}`, w)
}

/** 两个技能之间的配合权重（同一角色同时拥有时成立；无配合返回 0） */
export function skillSynergyWeight(a: string, b: string): number {
    return SKILL_SYNERGY_MAP.get(`${skillKey(a)}|${skillKey(b)}`) ?? 0
}



