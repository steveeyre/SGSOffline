import { SkillType, type GeneralClientView } from 'sgsoffline-shared'
import { getSkillDefById } from '../../engine/generals'
export interface SkillDef {
    id: string
    name: string
    desc: string
    /** 与当前技能共用“本阶段已发动”判定的其它技能 id（例如界国色的两种用法） */
    usedWith?: string[]
    /** 需要“矫诏”修改等级达到该层级才可用（界郭皇后） */
    jzLevel?: number
    /** 每轮限一次的记录字段（界郭皇后矫诏修改） */
    roundField?: 'jiaozhaoMod1Round' | 'jiaozhaoMod2Round'
    /** 需要觉醒等方式获得该技能后才可用（界钟会排异） */
    requireAcquired?: boolean
    /** 主帅技：只有主帅位才显示按钮（激将） */
    commanderOnly?: boolean
}

// ── 各武将出牌阶段可主动发动的技能（顺序即按钮顺序；名称与描述统一取 generals.ts）──
export const ACTIVE_SKILL_IDS: Record<string, string[]> = {
    sunquan: ['sunquan_zhiheng'],
    sunquan_jing: ['sunquan_jing_zhiheng'],
    huanggai: ['huanggai_kurou'],
    sunshangxiang: ['sunshangxiang_jieyin'],
    huatuo: ['huatuo_qingnang'],
    dongyun: ['dongyun_bingzheng'],
    caoren_sp: ['caoren_weikui'],
    caomao_sp: ['caomao_sp_qianlong', 'caomao_sp_juejin'],
    buzhi: ['buzhi_dingpan'],
    luxun_mou: ['luxun_mou_dailao'],
    zhangyu: ['zhangyu_xiangchen'],
    guanhai: ['guanhai_xiewan', 'guanhai_youque'],
    guanyu_sp: ['guanyu_sp_wusheng'],
    wuban_zu: ['wuban_zu_zhanding'],
    zhuji: ['zhuji_jiezhu', 'zhuji_huanshi'],
    jiangwei: ['jiangwei_tiaoxin'],
    jiangwei_jie: ['jiangwei_tiaoxin'],
    diaochan: ['diaochan_lijian'],
    zhouyu: ['zhouyu_fanjian'],
    liubei: ['liubei_rende'],
    liubei_jie: ['liubei_rende', 'liubei_jie_jijiang'],
    guanyu: ['guanyu_wusheng', 'guanyu_zhongyi'],
    jiaxu: ['jiaxu_luanwu'],
    jiaxu_sp: ['jiaxu_luanwu'],
    madai_xing: ['madai_xing_juechou'],
    guanyu_jie: ['guanyu_jie_yijue'],
    menghuo_sp: ['menghuo_sp_manwang'],
    caimao: ['caimao_zuolian'],
    chengong: ['chengong_mingce'],
    ganning: ['ganning_qixi'],
    ganning_jie: ['ganning_qixi'],
    xuhuang: ['xuhuang_duanliang'],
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
    zhugeke_jie: ['zhugeke_duwu'],
    caifuren: ['caifuren_xianzhou'],
    xunyou: ['xunyou_qice'],
    xunyou_jie: ['xunyou_qice'],
    xunyou_zu: ['xunyou_zu_qice'],
    zumao: ['zumao_yinbing'],
    liuchen: ['liuchen_zhanjue'],
    huaxiong_jie: ['huaxiong_shizhan'],
    weiyan: ['weiyan_qimou'],
    xuyou: ['xuyou_chenglue'],
    handang_jie: ['handang_gongqi', 'handang_jiefan'],
    masu_jie: ['masu_sanyao'],
    cenhun: ['cenhun_jishe'],
    xiahoushi: ['xiahoushi_yanyu'],
    gongsunyuan: ['gongsunyuan_huaiyi'],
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
    zhurong_jie: ['zhurong_changbiao'],
    jiangwan_jing: ['jiangwan_jing_jincui'],
    liushan_jie: [],
    zhangzhaozhanghong_jie: ['zhangzhao_zhijian'],
    dongzhuo: ['dongzhuo_jiuchi'],
    pangtong: ['pangtong_lianhuan', 'pangtong_niepan'],
    yanliangwenchou_jie: ['yanliang_shuangxiong'],
    zhoufei_jie: [],
    bulianshi_jie: ['bulianshi_anxu'],
    kuailiangkuaiyue: ['kuailiang_shenshi'],
    gaoshun_jie: ['gaoshun_xianzhen'],
    zhoufang: ['zhoufang_duanfa'],
    huanggai_jie: ['huanggai_kurou'],
    chengong_jie: ['chengong_mingce'],
    huatuo_jie: ['huatuo_qingnang'],
    jiaxu_jie: ['jiaxu_luanwu'],
    diaochan_jie: ['diaochan_lijian', 'diaochan_jie_lihun'],
    liufeng_jie: ['liufeng_qinling'],
    xuhuang_jie: ['xuhuang_jie_duanliang'],
    sunshangxiang_jie: ['sunshangxiang_jie_jieyin'],
    xuezong: ['xuezong_jiexun'],
    jiangqin: ['jiangqin_shangyi'],
    daqiao_jie: ['daqiao_jie_guose', 'daqiao_jie_guose_discard'],
    caifuren_jie: ['caifuren_xianzhou'],
    simayi_jing: ['simayi_jing_jiaozhao', 'simayi_jing_jiaozhao_mod1', 'simayi_jing_jiaozhao_mod2'],
    taishici_jie: ['taishici_tianyi'],
    chengpu_jie: ['chengpu_jie_lihuo'],
    sunxiu_jie: ['sunxiu_yanzhu'],
    zhuzhi_jie: ['zhuzhi_anguo'],
    zhangxiu: ['zhangxiu_xiongluan'],
    liru: ['liru_mieji', 'liru_fencheng'],
    zhonghui_jie: ['zhonghui_paiyi'],
    zhangchunhua_jie: ['zhangchunhua_jianmie'],
    zhuran_jie: ['zhuran_danshou'],
    mizhu: ['mizhu_ziyuan'],
    caorui: ['caorui_mingjian'],
    guanqiujian: ['guanqiujian_qingce'],
    chenlin: ['chenlin_songci'],
    liuyan: ['liuyan_limu'],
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
    simayi_shen: ['simayi_shen_zhiheng'],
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
    lvmeng_mou: ['lvmeng_mou_keji'],
    chunyuqiong_mou: ['chunyuqiong_mou_lingshu'],
    wuguotai_jie: ['wuguotai_jie_ganlu'],
    zhuran_mou: ['zhuran_mou_jielu'],
    wangyun_zu: ['wangyun_zu_jiexuan', 'wangyun_zu_mingjie'],
    sunjian_shan: ['sunjian_shan_pingtao'],
    yanghuiyu: ['yanghuiyu_hongyi'],
    zhurong_mou: ['zhurong_mou_renche'],
    wangguan: ['wangguan_miaoyan'],
    daqiao_mou: ['daqiao_mou_guose'],
    huanjie: ['huanjie_jianli'],
    huanjie_shi: ['huanjie_shi_zhengshuo'],
    yangqiu: ['yangqiu_saojian'],
    chendeng: ['chendeng_zhouxuan'],
    guanyu_mou: ['guanyu_mou_weilin'],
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
        { id: 'daqiao_jie_guose_discard', name: '国色·拆乐', desc: '限一次：弃一张♦牌，并弃置场上的一张【乐不思蜀】，然后摸一张（需选择目标）', usedWith: ['daqiao_jie_guose'] },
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
    diaochan_jie: ['diaochan_lijian'],
    // 决进（SP曹髦）：攒到 15 个“决”才由潜龙授予
    caomao_sp: ['caomao_sp_juejin'],
}

/** 各武将在出牌阶段可主动发动的技能 */
export function ACTIVE_SKILLS_FOR(generalId: string): SkillDef[] {
    const ids = ACTIVE_SKILL_IDS[generalId] ?? []
    const requireAcquired = new Set(BUTTON_REQUIRES_ACQUIRED[generalId] ?? [])
    const fromDefs: SkillDef[] = []
    for (const id of ids) {
        const def = getSkillDefById(id)
        if (!def) continue
        fromDefs.push({
            id, name: def.name, desc: def.description,
            requireAcquired: requireAcquired.has(id) || undefined,
            commanderOnly: def.commanderOnly,
        })
    }
    return [...fromDefs, ...(EXTRA_SKILL_ACTIONS[generalId] ?? [])]
}

/** 被授予但不进按钮栏的技能：飞扬、跋扈是地主的地主技，由引擎自动询问/结算 */
export const HIDDEN_ACQUIRED_SKILLS = new Set(['doudizhu_feiyang', 'doudizhu_bahu'])


/** 因其他武将（灵鹎焚心等）获得的主动技：只有主动技才占按钮，锁定/被动技由引擎在对应时机结算 */
export function acquiredSkillDefs(general: GeneralClientView): SkillDef[] {
    const own = new Set(ACTIVE_SKILLS_FOR(general.generalId).map((s) => s.id))
    const out: SkillDef[] = []
    for (const id of general.acquiredSkills ?? []) {
        if (own.has(id) || HIDDEN_ACQUIRED_SKILLS.has(id)) continue
        const def = getSkillDefById(id)
        if (!def || def.type !== SkillType.ACTIVE) continue
        out.push({ id: def.id, name: def.name, desc: def.description })
    }
    return out
}
