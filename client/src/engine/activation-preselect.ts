/**
 * 「确认后还要再点一次」的通用前置输入清单。
 *
 * 这两份清单纯属数据：引擎对它们走同一条通用路径——发动询问上先给目标/手牌清单，
 * 玩家点「发动」时把选好的目标或手牌一起提交，结算层拿到就直接用；
 * 提交的东西不在合法集合里时回落成原来的两段式，不会把非法输入塞进结算。
 *
 * 清单来源与判定口径见 docs/reports/skill-activation-audit.md 的生成命令：
 * 静态扫描（确认处理器 / 旧 switch 的 case 段）∪ 运行时合成确认询问后的实际下一跳。
 * 新增技能若在确认后又插选目标/选牌，把 id 加进对应清单即可，不需要改结算代码。
 */

/** 确认后还要选目标的技能 */
export const PRESELECT_TARGET_SKILL_IDS: ReadonlySet<string> = new Set([
    'buzhi_hongde',
    'caifuren_xianzhou',
    'caiwenji_sp_chenqing',
    'caochun_shanjia_slash',
    'caopi_jie_fangzhu',
    'caorui_huituo',
    'chenlin_bifa',
    'cuiyan_yajun',
    'diaochan_sp_sizhi',
    'dingfeng_xing_dangchen',
    'fazheng_jie_xuanhuo',
    'ganning_sp_fenwei',
    'gaoding_manyi',
    'guanyu_sp_wusheng',
    'huangfusong_yanjing',
    'huangquan_mou_qiaodui',
    'kanze_xiashu',
    'kuailiang_jiandjiang',
    'liubei_sp_chengbian',
    'liufeng_xiansi',
    // 问计（刘琦）/ 秘计（王异、界王异）：确认后先选目标（秘计再选手牌），可提前一并提交
    'liuqi_wenji',
    'wangyi_miji',
    'luji_yili',
    'lukai_xuanzhu_name',
    'lusu_jing_tamo',
    'lusu_jing_zhimeng',
    'luxun_shan_yujin',
    'lvbu_mou_liyu',
    'qiaozhou_xingbu',
    'qinlang_xianying_end',
    'shenpei_beizhan',
    'simayi_shan_tuigu',
    'simayi_sp_xumou',
    'simayi_sp_xuying',
    'sundeng_jie_kuangbi',
    'sunqian_qianya',
    'wangyuanji_shuaijian',
    'wenqin_kuangao_join',
    'wenyang_sp_fuzhen',
    'xiahoudun_jing_ganglie',
    'xizhicai_mou_xinchuan',
    'xunyu_zu_funing',
    'yangyi_xiaan',
    'yangzhong_zu_juetu_keep',
    'yuanshao_sp_huimeng_choice',
    'yujin_mou_jieyue',
    'zhangjiao_shan_jinglei',
    'zhangliao_shan_tuwei',
    'zhangliao_xing_weifeng',
    'zhaoyan_tongxie',
    'zhaoyun_zhaduo',
    'zhoubuyi_silun_place',
    'zhouchu_shanduan_draw',
    'zhouchu_shanduan_limit',
    'zhouchu_shanduan_range',
    'zhouchu_shanduan_sha',
    'zhugeliang_sp_bingqu',
    'zhugeliang_sp_fanxin',
    'zhugezhan_zuilun',
    'zhuji_jianlv_death',
])

/** 确认后还要选牌的技能 */
export const PRESELECT_CARD_SKILL_IDS: ReadonlySet<string> = new Set([
    'caoxiu_qingxi',
    'chengong_sp_shefu',
    'chengyu_benyu_discard', 'chengyu_sp_benyu_discard',
    'chenqun_zu_mingdian',
    'dongzhuo_xing_baoxi',
    'doudizhu_feiyang',
    'huanle_feiyang',
    'ganning_jie_qixi_recover',
    'guojia_mou_tiandu',
    'haozhao_zhengbei',
    'hetaihou_zhendu',
    'huangfusong_fenyue',
    'huangquan_mou_tuicheng',
    'huatuo_jie_puji_recast',
    'lidian_ji_kaigong',
    'lifeng_tunchu',
    'litong_jie_tuifeng',
    'litong_tuifeng',
    'liujinliupei_qixin_use',
    'liuxie_tianming',
    'liuxie_tianming_other',
    'luyusheng_runwei',
    'lvboshe_shefu',
    'panjun_guanwei',
    'qinlang_xianying',
    'qinmi_jianzheng',
    'ruanyu_xingzuo',
    'ruanyu_miaoxian',
    'sundeng_jie_kuangbi',
    'sunjian_shan_juelie',
    'sunluyu_meibu',
    'sunziliufang_qinshen',
    'xiaoqiao_jie_tianxiang',
    'xingganning_jinfan',
    'xizheng_wenkan',
    'xizhicai_mou_jinjin_name',
    'yangyi_dingcuo',
    'yuanshao_sp_huimeng',
    'yuejin_xiaoguo',
    'zhanghe_qiaobian',
    'zhanghe_sp_zhouxuan',
    'zhangliao_jie_tuxi',
    'zhangliao_mou_tuxi',
    // 猝袭：确认发动后还要弃一张牌（手牌或装备区），确认时一并提交就不再弹第二次选牌
    'zhangliao_shen_cuxi',
    'zhangyi_murui',
    // 秘计：确认前可先选好要交出的手牌（确认后摸牌再交）；烈刃：确认前先选好自己的拼点牌
    'wangyi_miji',
    'zhurong_lierend',
    'zhaoyan_sp_funing',
    'zhaoyun_shan_longlin',
    'zhonghui_quanji',
    'zhongyao_sp_zuoding',
    'zhoubuyi_shiji',
    'zhoubuyi_silun',
    'zhouchu_shanduan_draw',
    'zhouchu_shanduan_limit',
    'zhouchu_shanduan_range',
    'zhouchu_shanduan_sha',
    'zhugejin_xing_hongya',
    'zhujun_shan_fendi',
    'zumao_yinbing',
])

/**
 * 首问即选目标的主动技：点技能后第一条询问就是「选谁」，没有「是否发动」这一步。
 * 界面对这一族不再显示「是否发动【X】」，直接提示选目标；引擎侧由 applySkillUseInputs
 * 消费发动时一起提交的目标，目标不在候选内时照旧追问。
 * 清单来源：askChooseTarget 的 skillId 去掉 `_target` 后正好是一个已注册的主动技。
 */
export const PRESELECT_USE_TARGET_SKILL_IDS: ReadonlySet<string> = new Set([
    'buzhi_dingpan',
    'guanhai_xiewan',
    'guanhai_youque',
    'jushou_mou_zuojun',
    'lujing_zu_tanfeng',
    'lukang_zu_gucheng',
    'luyusheng_zu_shixi',
    'pangtong_sp_guolun',
    'pengyang_xiaofan',
    'wanghun_zu_fuxun',
    'wangling_zu_bolong',
    'wanglun_zu_qiuxin',
    'xuncai_zu_lieshi',
    'xuyou_sp_jinmie',
    'xuyou_sp_qingxi',
    'yangxiu_zu_jiewu',
    'zhangyu_xiangchen',
    'zhuji_jiezhu',
    'caoxing_liushi',
    'xusheng_pojun',
    // 颂词：点技能后直接选目标（手牌，目标手牌多于体力且目标是自己时并选要弃的两张），
    // 与驳龙同属「没有是否发动这一问」——结算层读目标/手牌由 applySkillUseInputs 一并作答
    'chenlin_songci',
    // SP刘琦问计：点技能后直接提示选目标，目标与交牌手牌由 applySkillUseInputs 一并作答
    'liuqi_sp_wenji',
    // 弼政（孙邵）：点技能后直接提示选目标（所选目标由弃牌堆选两张牌的询问随后处理）
    'sunshao_bizheng',
])
