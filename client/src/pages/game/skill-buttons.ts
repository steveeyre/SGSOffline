import { SkillTrigger, SkillType, type GeneralClientView } from 'sgsoffline-shared'
import { getGeneralById, getSkillDefById } from '../../engine/generals'
export interface SkillDef {
    id: string
    name: string
    desc: string
    /** 与当前技能共用“本阶段已发动”判定的其它技能 id（例如界国色的两种用法） */
    usedWith?: string[]
    /** 需要“矫诏”修改等级达到该层级才可用（司马懿-竞） */
    jzLevel?: number
    /** 每轮限一次的记录字段（司马懿-竞矫诏修改） */
    roundField?: 'jiaozhaoMod1Round' | 'jiaozhaoMod2Round'
    /** 需要觉醒等方式获得该技能后才可用（界钟会排异） */
    requireAcquired?: boolean
    /** 主帅技：只有主帅位才显示按钮（激将） */
    commanderOnly?: boolean
    /** 势力技：只在该势力下显示按钮（闪张辽的整兵 / 突围） */
    kingdomOnly?: 'wei' | 'shu' | 'wu' | 'qun'
    /** 技能类型：决定面板标签上的角标（锁定 / 觉醒 / 限定 / 被动） */
    type?: SkillType
}

// ── 各武将出牌阶段可主动发动的技能（顺序即按钮顺序；名称与描述统一取 generals.ts）──
export const ACTIVE_SKILL_IDS: Record<string, string[]> = {
    laiyinger: ['laiyinger_xiaowu'],
    heyan: ['heyan_qingtan'],
    wufu: ['wufu_zhonge', 'wufu_juekai'],
    huangchengyan: ['huangchengyan_jiezhen'],
    yanfuren_sp: ['yanfuren_sp_channi'],
    zhangmancheng: ['zhangmancheng_luecheng'],
    weifeng: ['weifeng_huozhong'],
    dongzhao_sp: ['dongzhao_sp_zaowang'],
    yuanshao_jie: ['yuanshao_jie_luanji'],
    taishici_sp: ['taishici_sp_yinzhan'],
    dingfuren: ['dingfuren_fengyan'],
    chendeng_sp: ['chendeng_sp_yingshuo'],
    xuwen: ['xuwen_fuhui'],
    simalang: ['simalang_quji'],
    gongsunzan_mou: ['gongsunzan_mou_baojing'],
    guanping_sp: ['guanping_sp_yiji'],
    sunquan: ['sunquan_zhiheng'],
    sunquan_jing: ['sunquan_jing_zhiheng'],
    // 黄盖：将计开局从 ☆苦肉 / ☆诈降 二选一，两个主动技都需先获得才出按钮
    huanggai: ['huanggai_kurou', 'huanggai_jiangji_zhaxiang'],
    sunshangxiang: ['sunshangxiang_jieyin'],
    huatuo: ['huatuo_qingnang'],
    dongyun: ['dongyun_bingzheng'],
    caoren_sp: ['caoren_weikui'],
    caomao_sp: ['caomao_sp_juetao', 'caozhi_jie_jiushi', 'caomao_sp_juejin'],
    buzhi: ['buzhi_dingpan'],
    xusheng: ['xusheng_pojun'],
    caozhen: ['caozhen_mingfa'],
    luxun_mou: ['luxun_mou_zhanyan'],
    luxun_shan: ['luxun_shan_dailao'],
    zhangyu: ['zhangyu_xiangchen'],
    guanhai: ['guanhai_xiewan', 'guanhai_youque'],
    guanyu_sp: ['guanyu_sp_wusheng'],
    wuban_zu: ['wuban_zu_zhanding'],
    zhuji: ['zhuji_jiezhu', 'zhuji_huanshi'],
    jiangwei: ['jiangwei_tiaoxin'],
    jiangwei_jie: ['jiangwei_jie_tiaoxin'],
    diaochan: ['diaochan_lijian'],
    zhouyu: ['zhouyu_fanjian'],
    liubei: ['liubei_rende'],
    liubei_jie: ['liubei_jie_rende'],
    guanyu: ['guanyu_wusheng', 'guanyu_zhongyi'],
    jiaxu: ['jiaxu_luanwu'],
    jiaxu_sp: ['jiaxu_luanwu'],
    madai_xing: ['madai_xing_juechou'],
    guanyu_jie: ['guanyu_jie_yijue'],
    menghuo_sp: ['menghuo_sp_manwang'],
    caimao: ['caimao_zuolian'],
    chengong: ['chengong_mingce'],
    ganning: ['ganning_qixi'],
    ganning_jie: ['ganning_jie_qixi'],
    xuhuang: ['xuhuang_duanliang'],
    yujin_sp: ['yujin_sp_lixing'],
    liuqi_sp: ['liuqi_sp_wenji'],
    daqiao: ['daqiao_guose'],
    dianwei_jie: ['dianwei_jie_qiangxi'],
    wangping: ['wangping_feijun'],
    huangquan: ['huangquan_jianji'],
    zhouyu_jie: ['zhouyu_jie_fanjian'],
    jushou_jie: ['jushou_jie_jianying'],
    guyong: ['guyong_shenxing'],
    guyong_jie: ['guyong_jie_shenxing'],
    dingfeng: ['dingfeng_fenxun'],
    dingfeng_jie: ['dingfeng_jie_fenxun'],
    zhugeke: ['zhugeke_duwu'],
    zhugeke_jie: ['zhugeke_jie_duwu'],
    caifuren: ['caifuren_xianzhou'],
    xunyou: ['xunyou_qice'],
    xunyou_jie: ['xunyou_qice'],
    // 奇策（族荀攸）：需【百出】授予后才出按钮，统一在 EXTRA_SKILL_ACTIONS 登记
    xunyou_zu: [],
    zumao: ['zumao_yinbing'],
    liuchen: ['liuchen_zhanjue'],
    huaxiong_jie: ['huaxiong_shizhan'],
    weiyan: ['weiyan_qimou'],
    xuyou: ['xuyou_chenglue'],
    handang_jie: ['handang_gongqi', 'handang_jiefan'],
    masu_jie: ['masu_sanyao'],
    cenhun: ['cenhun_jishe'],
    xiahoushi: ['xiahoushi_yanyu'],
    gongsunyuan_jie: ['gongsunyuan_jie_huaiyi'],
    xiahouyuan_jie: [],
    caoren_mou: ['caoren_mou_jushou'],
    guanyinping: ['guanyinping_huxiao', 'guanyinping_wuji'],
    chenqun: ['chenqun_pindi'],
    sunquan_zhi: ['sunquan_zhi_zhenxian'],
    zhangjiao_zhi: ['zhangjiao_zhi_tianqi'],
    chenqun_sp: ['chenqun_sp_dingpin'],
    huatuo_sp: ['huatuo_sp_miehai'],
    yanfuren: ['yanfuren_changzui'],
    chenqun_zu: ['chenqun_zu_mingdian'],
    xunyu_sp: ['xunyu_sp_huice'],
    luxun_sp: ['luxun_sp_chanju'],
    bianyue: ['bianyue_bizu'],
    yangxiu_zu: ['yangxiu_zu_jiewu'],
    wangling_zu: ['wangling_zu_bolong'],
    luyusheng_zu: ['luyusheng_zu_shixi'],
    lujing_zu: ['lujing_zu_tanfeng'],
    lukang_zu: ['lukang_zu_gucheng'],
    chentai_zu: ['chentai_zu_fenjian'],
    xunyu: ['xunyu_quhu'],
    guanlu: ['guanlu_jiyi'],
    liuyao: ['liuyao_yepo', 'liuyao_xiaju'],
    zhurong_jie: ['zhurong_changbiao'],
    jiangwan_jing: ['jiangwan_jing_jincui'],
    liushan_jie: [],
    zhangzhaozhanghong_jie: ['zhangzhao_zhijian'],
    caozhi_jie: ['caozhi_jie_jiushi'],
    dongzhuo: ['dongzhuo_jiuse'],
    pangtong_jie: ['pangtong_jie_lianhuan', 'pangtong_jie_niepan'],
    pangtong_sp: ['pangtong_sp_guolun'],
    yanliangwenchou_jie: ['yanliang_shuangxiong'],
    zhoufei_jie: [],
    bulianshi_jie: ['bulianshi_anxu'],
    kuailiangkuaiyue: ['kuailiang_shenshi'],
    gaoshun_jie: ['gaoshun_xianzhen'],
    zhoufang: ['zhoufang_duanfa'],
    // 界黄盖：苦肉改为出牌阶段开始时的触发技，不再占主动按钮（被动标签展示）
    chengong_jie: ['chengong_jie_mingce'],
    huatuo_jie: ['huatuo_jie_qingnang'],
    jiaxu_jie: ['jiaxu_jie_luanwu'],
    // 离魂在 EXTRA_SKILL_ACTIONS 登记（需巧计获得）；这里再写一遍会出两个「离魂」按钮
    diaochan_jie: ['diaochan_lijian'],
    liufeng_jie: ['liufeng_qinling'],
    xuhuang_jie: ['xuhuang_jie_duanliang'],
    sunshangxiang_jie: ['sunshangxiang_jie_jieyin'],
    jiangqin: ['jiangqin_shangyi'],
    daqiao_jie: ['daqiao_jie_guose', 'daqiao_jie_guose_discard'],
    caifuren_jie: ['caifuren_xianzhou'],
    simayi_jing: ['simayi_jing_jiaozhao', 'simayi_jing_jiaozhao_mod1', 'simayi_jing_jiaozhao_mod2'],
    taishici_jie: ['taishici_tianyi'],
    sunxiu_jie: ['sunxiu_yanzhu'],
    zhuzhi_jie: ['zhuzhi_anguo'],
    zhangxiu: ['zhangxiu_xiongluan'],
    liru: ['liru_mieji', 'liru_fencheng'],
    // 排异：觉醒后获得，只在 EXTRA_SKILL_ACTIONS 登记（requireAcquired）
    zhonghui_jie: [],
    zhangchunhua_jie: ['zhangchunhua_jianmie'],
    zhuran_jie: ['zhuran_danshou'],
    mizhu: ['mizhu_ziyuan'],
    caorui: ['caorui_mingjian'],
    // 清侧：觉醒后获得，只在 EXTRA_SKILL_ACTIONS 登记（requireAcquired）
    guanqiujian: [],
    chenlin: ['chenlin_songci'],
    sunshao: ['sunshao_bizheng'],
    caiwenji_sp: ['caiwenji_sp_linglong'],
    liuyan: ['liuyan_limu', 'liuyan_tongjue'],
    lusu_shen: ['lusu_jing_tamo', 'lusu_jing_dingzhou'],
    sunchen: ['sunchen_zigu'],
    peixiu: ['peixiu_juezhi'],
    baoxin: ['baoxin_taotao'],
    liuxie: ['liuxie_mizhao'],
    zhaoyun_shen: ['zhaoyun_shen_longhun'],
    zhaoyun_shan: ['zhaoyun_shan_zhendan'],
    manchong_jie: ['manchong_junxing'],
    mazhong: ['mazhong_fuman'],
    zhanghua: ['zhanghua_jianhe'],
    sunchen_shi: ['sunchen_shi_nigu'],
    zhenghun: ['zhenghun_qiangzhi'],
    qianzhao: ['qianzhao_weifu'],
    wuxian_zu: ['wuxian_zu_yirong'],
    wenyang: ['wenyang_zhuifeng'],
    tianchou: ['tianchou_shandao'],
    gaolan: ['gaolan_jungong'],
    cuiyan: ['cuiyan_zundi'],
    lukai: ['lukai_xuanzhu'],
    xizheng: ['xizheng_wenkan'],
    // 制衡（极略）：拜印授予后才出按钮，只在 EXTRA_SKILL_ACTIONS 登记（requireAcquired）
    simayi_shen: [],
    // 评荐的三个时机里，「出牌阶段」这一个没有引擎自动询问，只能靠按钮进——少登记就等于永远点不到
    xushao: ['xushao_pingjian'],
    xushao_jie: ['xushao_jie_pingjian'],
    xuhuang_xing: ['xuhuang_xing_zhiyan'],
    zhongyao_zu: ['zhongyao_zu_chengqi'],
    wanghun_zu: ['wanghun_zu_fuxun'],
    wanglun_zu: ['wanglun_zu_qiuxin'],
    wangguang_zu: ['wangguang_zu_lilun'],
    xuncai_zu: ['xuncai_zu_lieshi'],
    jushou_mou: ['jushou_mou_zuojun'],
    xizhicai_mou: ['xizhicai_mou_jinjin'],
    xuyou_sp: ['xuyou_sp_qingxi', 'xuyou_sp_jinmie'],
    zhouchu: ['zhouchu_yilie'],
    yanghu: ['yanghu_chongxin'],
    tianfeng_shi: ['tianfeng_shi_ganggeng'],
    duyu: ['duyu_sanchen'],
    zhaoyan_sp: ['zhaoyan_sp_bingji'],
    jianggan: ['jianggan_daoshu'],
    pengyang: ['pengyang_xiaofan'],
    lvmeng_mou: [],
    chunyuqiong_mou: ['chunyuqiong_mou_lingshu'],
    wuguotai_jie: ['wuguotai_jie_ganlu'],
    zhuran_mou: ['zhuran_mou_jielu'],
    wangyun_zu: ['wangyun_zu_jiexuan', 'wangyun_zu_mingjie'],
    sunjian_shan: ['sunjian_shan_pingtao'],
    shu_zhangliang: ['shu_zhangliang_jijun'],
    wangling: ['wangling_mibei'],
    xinxianying: ['xinxianying_caijian', 'xinxianying_jieji'],
    yanghuiyu: ['yanghuiyu_hongyi'],
    zhurong_mou: ['zhurong_mou_renche'],
    wangguan: ['wangguan_miaoyan'],
    huanjie: ['huanjie_jianli'],
    huanjie_shi: ['huanjie_shi_zhengshuo'],
    yangqiu: ['yangqiu_saojian'],
    chendeng: ['chendeng_zhouxuan'],
    guanyu_mou: ['guanyu_mou_juao'],
    chenlin_mou: ['chenlin_mou_yaozuo'],
    dianwei_mou: ['dianwei_mou_kuangzhan'],
    zhurong_sp: ['zhurong_sp_manhou', 'zhurong_sp_tanluan'],
    liujinliupei: ['liujinliupei_jiusi'],
    zhongyu: ['zhongyu_jiesi'],
    lusu_mou: ['lusu_mou_yinglue'],
    zhanghe_xing: ['zhanghe_xing_zhilue'],
    zhangxingcai: ['zhangxingcai_qiangwu'],
    xujing: [],
    dengzhi: [],
    xiahourong: ['xiahourong_fenjian'],
    zhouyu_mou: ['zhouyu_mou_zuifeng'],
    ganning_sp: ['ganning_sp_qixi'],
    zhugejin_xing: ['zhugejin_xing_zunjian'],
    zhaoyun_shi: ['zhaoyun_shi_zhenyi'],
    yangfeng: ['yangfeng_xuetu'],
    dengai_shan: ['dengai_shan_piqi'],
    wangjun_shan: ['wangjun_shan_chengliu'],
    zhenji_shan: ['zhenji_shan_chengxian'],
    guozhao_shan: ['guozhao_shan_zunwei'],
    zhanghu: ['zhanghu_cuijian'],
    // 闪张辽：两个势力技，按当前势力只显示其中一个（整兵=群，突围=魏）
    zhangliao_shan: ['zhangliao_shan_zhengbing', 'zhangliao_shan_tuwei'],
    // ── 主动技补齐：这些技能在 skill-use.ts 里已有直接入口，但按钮表一直没登记 ──
    lusu_jie: ['lusu_jie_dimeng'],
    ganning_shen: ['ganning_shen_poxi'],
    jianyong: ['jianyong_qiaoshuo'],
    liyan: ['liyan_duliang'],
    yangyan: ['yangyan_xuanbei'],
    feiyi: ['feiyi_yanru'],
    sunquan_sp: ['sunquan_sp_zhiheng'],
    lvmeng_sp: ['lvmeng_sp_jiejiang'],
    dongbai: ['dongbai_lianzhu'],
    liuzhang_mou: ['liuzhang_mou_renshan'],
    xumu: ['xumu_xiaohuang', 'tiaoxin', 'xumu_yanjiao'],
    zhangni: ['zhangni_juanwang'],
    chengji: ['chengji_tousui'],
    xiangchong: ['xiangchong_weilv'],
    huban: ['huban_huiyun'],
    wukuang: ['wukuang_lianzhu'],
    // ── 第二批：受限/选项型主动技，按钮补齐（选项询问不再被前置锁死） ──
    lvbu_shen: ['lvbu_shen_wuqian', 'lvbu_shen_shenfen'],
    zhongyan_zu: ['zhongyan_zu_guangu'],
    // 笔心（张芝）：洗墨③后改为「任意需要使用基本牌的时候」可主动发动（引擎按 stage 校验）
    zhangzhi: ['zhangzhi_bixin'],
    liuzan: ['liuzan_liji'],
    lukang_shan: ['lukang_shan_zhuwei', 'lukang_shan_kuangjian'],
    feishi: ['feishi_anzuo'],
    menghuo_mou: ['menghuo_mou_zaili'],
    menghuo: ['menghuo_manwang'],
    huangzhong_shan: ['huangzhong_shan_cuifeng', 'huangzhong_shan_dennan'],
    // 势力技：群势力形态下由 kingdomOnly 自动隐藏，转成魏势力后才出按钮
    zhanghe_shan: ['zhanghe_shan_xianzhu'],
    // ── 第三批：有过引擎入口、界面却完全没有发起处的 5 条 ──
    changxi: ['changxi_fance'],
    malun: ['malun_bianmei', 'malun_yingying'],
    gaoding: ['gaoding_pantan'],
    caoxing: ['caoxing_liushi'],
    ruanyu: ['ruanyu_miaoxian'],
    zhugeshan: ['zhugeshan_chizhen', 'zhugeshan_junsheng'],
    xufuren: ['xufuren_zhiro'],
    majun: ['majun_qiaosi'],
    huoyi: ['huoyi_jifeng'],
    zhangte: ['zhangte_liangzi', 'zhangte_shanyuan'],
    pangtong_mou: ['pangtong_mou_hongce'],
    // ── 第四批：全量核对乱斗池「出牌阶段主动技」漏登记（玩家只能看到只读标签） ──
    wangchang_zu: ['wangchang_zu_kaiji'],
    zhongyao_sp: ['zhongyao_sp_huomo'],
    liuyong: ['liuyong_zhuning'],
    heqi_shi: ['heqi_shi_shanxi'],
    xunxu: ['xunxu_boqia'],
    xuelingyun_sp: ['xuelingyun_sp_qiaozhi'],
    zhugeguo_zu: ['zhugeguo_zu_fuyao'],
    zhangrang: ['zhangrang_taoluan'],
    linglie: ['linglie_shouhu'],
    zhangfei_sp: ['zhangfei_sp_xushi'],
    wangmingshan_zu: ['wangmingshan_zu_shengmo'],
    yanliang_xing: ['yanliang_xing_xiaojue'],
    zhuzhi_sp: ['zhuzhi_sp_anguo'],
    zhangrang_xing: ['zhangrang_xing_lingse'],
    duyu_sp: ['duyu_sp_jianguo'],
    sunshangxiang_xing: ['sunshangxiang_xing_guiji'],
    simazhao: ['simazhao_qiantun', 'simazhao_weisi'],
    zhugejin_mou: ['zhugejin_mou_taozhou'],
    renwan: ['renwan_juanji'],
    panghong: ['panghong_pingzhi'],
    caofang: ['caofang_zhaotu', 'caofang_jingju'],
    gongsundu: ['gongsundu_anliao'],
    xuncan_zu: ['xuncan_zu_fushen'],
    caojie_jie: ['caojie_jie_huimin'],
    chentai: ['chentai_jiuxian'],
    zhangchangpu: ['zhangchangpu_yanjiao'],
    liulanzhi: ['liulanzhi_xiangfu'],
    huojun: ['huojun_jieyu'],
    wolong_jie: ['wolong_jie_huoji'],
    furong: ['furong_yilie'],
    huanggai_mou: ['huanggai_mou_quzhou'],
    liuhong: ['liuhong_yujue'],
    zhangbao: ['zhangbao_shoufu'],
    xiahouba: ['xiahouba_huijia'],
    zuti: ['zuti_zhubing'],
    xiahouhui: ['xiahouhui_yishi'],
    luxun: ['luxun_lianying'],
    taoqian: ['taoqian_yirang'],
    zhouyu_shan: ['zhouyu_shan_xianger'],
    dongyun_xing: ['dongyun_xing_zhengting'],
    huangzhong_xing: ['huangzhong_xing_qishe'],
    zhangrang_mou: ['zhangrang_mou_lucun'],
}

// ── 未在 generals.ts 中定义、由技能授予或作为附加动作的按钮 ──
export const EXTRA_SKILL_ACTIONS: Record<string, SkillDef[]> = {
    xunyou_zu: [
        { id: 'xunyou_zu_qice', name: '奇策', desc: '限一次：将所有手牌当普通锦囊使用（需【百出】授予，先选目标再选锦囊）', requireAcquired: true },
    ],
    diaochan_jie: [
        { id: 'diaochan_jie_lihun', name: '离魂', desc: '限一次：弃1张牌并翻面，获得一名男性角色的所有手牌；该阶段结束时交还其体力值张牌（需巧计获得）', requireAcquired: true },
    ],
    daqiao_jie: [
        { id: 'daqiao_jie_guose_discard', name: '国色·拆乐', desc: '每项限一次：弃一张♦牌，并弃置场上的一张【乐不思蜀】，然后摸一张（需选择目标）' },
    ],
    simayi_jing: [
        { id: 'simayi_jing_jiaozhao_mod1', name: '矫诏·修改一', desc: '每轮限一次：将一张牌当任意基本牌或普通锦囊牌使用', jzLevel: 1, roundField: 'jiaozhaoMod1Round' },
        { id: 'simayi_jing_jiaozhao_mod2', name: '矫诏·修改二', desc: '每轮限一次：视为使用一张基本牌或普通锦囊牌', jzLevel: 2, roundField: 'jiaozhaoMod2Round' },
    ],
    zhonghui_jie: [
        { id: 'zhonghui_paiyi', name: '排异', desc: '限一次：移去一张“权”，令一名角色摸两张牌或受到1点伤害；若其手牌数大于你，你执行另一项且本阶段改为限两次', requireAcquired: true },
    ],
    guanqiujian: [
        { id: 'guanqiujian_qingce', name: '清侧', desc: '移去一张“荣”，弃置场上的一张牌', requireAcquired: true },
    ],
    simayi_shen: [
        { id: 'simayi_shen_zhiheng', name: '制衡（极略）', desc: '限一次：移去1枚“忍”，弃任意张牌并摸等量的牌；若弃置了所有手牌则多摸一张（需【拜印】授予【极略】）', requireAcquired: true },
    ],
    duyu: [
        { id: 'duyu_pozhou', name: '破竹', desc: '弃一张手牌并展示一名其他角色的一张手牌，花色不同造成1点伤害；未造成伤害则本回合失效（昭讨觉醒后获得）', requireAcquired: true },
    ],
}

// ── 需要先获得该技能才显示按钮（觉醒 / 授予）──
export const BUTTON_REQUIRES_ACQUIRED: Record<string, string[]> = {
    huanggai: ['huanggai_kurou', 'huanggai_jiangji_zhaxiang'],
    diaochan_jie: ['diaochan_lijian'],
    // 酒诗 / 决进（SP曹髦）：攒到 5 / 15 个“决”才由潜龙授予
    caomao_sp: ['caozhi_jie_jiushi', 'caomao_sp_juejin'],
}

/**
 * 引擎按基础 id 记「本回合已发动」时的别名表（按钮 id 是变体形态，记录却落在基础 id 上）。
 * 不登记的话，界黄盖用完一次【苦肉】按钮仍亮着，再点只会被引擎回「本回合已使用过此技能」。
 */
const ACTIVE_SKILL_USED_WITH: Record<string, string[]> = {
    jiangwei_jie_tiaoxin: ['jiangwei_tiaoxin'],
    chengong_jie_mingce: ['chengong_mingce'],
    jiaxu_jie_luanwu: ['jiaxu_luanwu'],
}

/** 各武将在出牌阶段可主动发动的技能 */
export function ACTIVE_SKILLS_FOR(generalId: string): SkillDef[] {
    const ids = ACTIVE_SKILL_IDS[generalId] ?? []
    const extras = EXTRA_SKILL_ACTIONS[generalId] ?? []
    // 同一技能 id 只出一枚按钮：EXTRA 里的条目带着「需先获得 / 矫诏层级」等界面语义，
    // ACTIVE_SKILL_IDS 里重复登记的同一 id 让位（否则右下角并排出现两个同名按钮）。
    const seen = new Set(extras.map((s) => s.id))
    const requireAcquired = new Set(BUTTON_REQUIRES_ACQUIRED[generalId] ?? [])
    const fromDefs: SkillDef[] = []
    for (const id of ids) {
        if (seen.has(id)) continue
        const def = getSkillDefById(id)
        if (!def) continue
        seen.add(id)
        fromDefs.push({
            id, name: def.name, desc: def.description,
            usedWith: ACTIVE_SKILL_USED_WITH[id],
            requireAcquired: requireAcquired.has(id) || undefined,
            commanderOnly: def.commanderOnly,
            kingdomOnly: def.kingdomOnly,
            type: def.type,
        })
    }
    return [...fromDefs, ...extras]
}

/**
 * 视角卡上「不只是按钮」的那部分技能：锁定 / 觉醒 / 限定 / 被动，以及被授予但不是主动技的技能。
 *
 * 作者的要求是「武将只要拥有技能就显示出来，不管能不能主动触发」——
 * 所以主动技由 `ACTIVE_SKILLS_FOR` 变成按钮（点不了就灰），其余类型走这里变成只读标签，
 * 名字前按类型挂角标（🔒 锁定 / ✨ 觉醒 / ⭐ 限定 / ◆ 被动）。失去的技能不列。
 */
export function panelSkillDefsOf(general: GeneralClientView): SkillDef[] {
    // 已经画成按钮的（武将自带 + 被授予的主动技，含地主技「强易」）不再列出，否则同一技能出现两次
    const buttonIds = new Set([
        ...ACTIVE_SKILLS_FOR(general.generalId).map((s) => s.id),
        ...acquiredSkillDefs(general).map((s) => s.id),
    ])
    const lost = new Set(general.lostSkills ?? [])
    const out: SkillDef[] = []
    const push = (id: string) => {
        if (buttonIds.has(id) || lost.has(id) || out.some((s) => s.id === id)) return
        const def = getSkillDefById(id)
        if (!def) return
        out.push({ id: def.id, name: def.name, desc: def.description, type: def.type, kingdomOnly: def.kingdomOnly })
    }
    for (const s of getGeneralById(general.generalId)?.skills ?? []) push(s.id)
    for (const id of general.acquiredSkills ?? []) push(id)
    return out
}

/** 被授予但不进按钮栏的技能：飞扬、跋扈是地主的地主技，由引擎自动询问/结算 */
export const HIDDEN_ACQUIRED_SKILLS = new Set(['doudizhu_feiyang', 'doudizhu_bahu'])

const RENNENG_SKILL_IDS = ['sunquan_renneng', 'sunquan_jing_renneng', 'sunquan_sp_renneng']

/**
 * 任能（孙权 / 孙权-竞 / SP孙权 主公技）：
 * 拥有该技能的吴势力主公的“其他吴势力角色”，在出牌阶段可以主动点按钮把装备区一张牌交给主公。
 * 该技能定义在主公身上，因此按当前视角角色与场上主公动态补一个按钮。
 */
export function rennengSkillDefsFor(generals: GeneralClientView[], activeIndex: number): SkillDef[] {
    const active = generals[activeIndex]
    if (!active || !active.alive || active.kingdom !== 'wu') return []
    const hasLord = generals.some((g, idx) => {
        if (idx === activeIndex || !g.alive || g.kingdom !== 'wu') return false
        const lost = new Set(g.lostSkills ?? [])
        const ownIds = (getGeneralById(g.generalId)?.skills ?? []).map(s => s.id)
        const ids = [...ownIds, ...(g.acquiredSkills ?? [])]
        return ids.some(id => RENNENG_SKILL_IDS.includes(id) && !lost.has(id))
    })
    if (!hasLord) return []
    const def = getSkillDefById('sunquan_renneng')
    if (!def) return []
    return [{ id: def.id, name: def.name, desc: def.description, type: def.type }]
}

/**
 * 黄天（界张角主公技）：其他群势力角色出牌阶段限一次，可交给主公一张【闪】或【闪电】。
 * 技能定义在主公身上，按当前视角是否为群势力且场上存在界张角主公动态补按钮。
 */
export function huangtianSkillDefsFor(generals: GeneralClientView[], activeIndex: number): SkillDef[] {
    const active = generals[activeIndex]
    if (!active || !active.alive || active.kingdom !== 'qun') return []
    const hasLord = generals.some((g, idx) => {
        if (idx === activeIndex || !g.alive) return false
        const lost = new Set(g.lostSkills ?? [])
        const ownIds = (getGeneralById(g.generalId)?.skills ?? []).map(s => s.id)
        const ids = [...ownIds, ...(g.acquiredSkills ?? [])]
        return ids.includes('zhangjiao_jie_huangtian') && !lost.has('zhangjiao_jie_huangtian')
    })
    if (!hasLord) return []
    if (!(active.hand ?? []).some((c: any) => c.name === 'dodge' || c.name === 'lightning')) return []
    const def = getSkillDefById('zhangjiao_jie_huangtian')
    if (!def) return []
    return [{ id: def.id, name: def.name, desc: def.description, type: def.type }]
}


/** 因其他武将（灵鹎焚心等）获得的主动技：只有主动技才占按钮，锁定/被动技由引擎在对应时机结算 */
export function acquiredSkillDefs(general: GeneralClientView): SkillDef[] {
    const own = new Set(ACTIVE_SKILLS_FOR(general.generalId).map((s) => s.id))
    const out: SkillDef[] = []
    for (const id of general.acquiredSkills ?? []) {
        if (own.has(id) || HIDDEN_ACQUIRED_SKILLS.has(id)) continue
        const def = getSkillDefById(id)
        // 「出牌阶段自己点」的技能有两类：type=ACTIVE，以及 type 是限定/被动但 trigger=ACTIVE 的
        // （乱武、陷阵、绝进…）。只认 type 会让评荐授予的这类技能拿到手却没有按钮，
        // 玩家只能看着技能名干等——它们本来正是「该时机能发动」的那一批。
        if (!def || !(def.type === SkillType.ACTIVE || def.trigger === SkillTrigger.ACTIVE)) continue
        out.push({ id: def.id, name: def.name, desc: def.description, type: def.type, kingdomOnly: def.kingdomOnly })
    }
    return out
}

