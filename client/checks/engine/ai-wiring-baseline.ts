/**
 * 接线基线：乱斗池「主动技零触发」的登记表。
 *
 * 为什么需要这张表：AI 的技能接线靠手写分支，没接好的技能在对局里只有一个表现——一次都不发动。
 * 但「有没有接上」只能靠 `probe:general` 跑对局才知道，它不能进 CI（全池 2 局约 20 分钟）。
 * 所以把探针结论固化成基线，让检查做四件成本为零的事：
 *   ① 池里每名武将都在基线里 —— 新武将进池不跑探针会红；
 *   ② 基线里的武将仍在池里 —— 改名/下架要同步，否则表与代码脱节；
 *   ③ 池内主动技总数与基线一致 —— 给老武将加主动技不重跑也会红；
 *   ④ 零触发分诊与探针输出一一对应、原因合法 —— TODO 与死键都会红。
 *
 * 重新生成（生成器会保留已有分诊原因，只给新出现的零触发写「未接入（未复核）」）：
 *   node scripts/run-engine-checks.mjs checks/engine/_general-probe.ts --limit=500 --games=2 --json=.batch/probe-brawl.json
 *   node scripts/gen-wiring-baseline.mjs .batch/probe-brawl.json
 *
 * 口径提醒（实测踩过）：`--games=2` 会把「低频技能」误报成「未接入」——首轮 8 条零触发里
 * 4 条在 4 局复核时就有触发（三陈 13 / 力激 2 / 刚鲠 2 / 挑衅 14），只有 4 条 4 局仍为 0。
 * 所以分诊先按 `--games=4` 复核，判为 `未接入` 才算缺陷；`低频` 必须写明复核局数与次数。
 */
export const PROBE_GAMES = 4
export const PROBE_SEAT = 'auto'

/** 探针覆盖到的乱斗池武将（顺序无关，检查按集合比对） */
export const PROBED_GENERALS: readonly string[] = [
    'jiping', 'shu_zhangliang', 'zhangliang', 'wangling', 'wangrong', 'xinxianying', 'zhangfei_sp', 'sunshangxiang_xing', 'zhangren', 'caofang', 'simazhao',
    'baoxin', 'bianyue', 'bulianshi_jie', 'buzhi',
    'caifuren_jie', 'caimao', 'caiwenji_jie', 'caiwenji_sp', 'cangci',
    'caoang', 'caocao_jie', 'caochong_jie', 'caochong_shu', 'caochun',
    'caomao', 'caomao_sp', 'caopi_jie', 'caoren',
    'caoren_mou', 'caoren_sp', 'caorui', 'caoshuang',
    'caoshuang_mou', 'caoxing', 'caoxiu_jie', 'caoying',
    'caozhang', 'caozhi_jie', 'cenhun', 'chendeng',
    'chengji', 'chengong_jie', 'chengong_sp', 'chengpu_jie', 'chengpu_shi',
    'chengui', 'chengyu', 'chengyu_sp', 'chenlin', 'chenlin_mou', 'chenzhi', 'chenqun',
    'chenqun_shi', 'chenqun_sp', 'chenqun_zu', 'chentai_zu',
    'chunyuqiong_mou', 'cuiyan', 'daqiao_jie', 'sunluban_jie', 'dengai',
    'dengai_shan', 'dengzhi', 'dianwei_mou', 'dianwei_jie', 'diaochan_jie',
    'diaochan_sp', 'dingfeng_jie', 'dingfeng_xing', 'dongbai',
    'dongcheng', 'donghe', 'dongyun', 'dongzhuo', 'dongzhuo_xing',
    'duyu', 'fazheng_jie', 'feishi', 'feiyi',
    'fuhuanghou_jie', 'fuhuanghou_sp', 'fuwan_jie', 'ganning_jie',
    'ganning_shen', 'ganning_sp', 'gaoding', 'gaolan',
    'gaoshun_jie', 'gongsunyuan_jie', 'gongsunzan', 'gongsunzan_mou',
    'guanhai', 'guanping_jie', 'guanping_sp', 'guanqiujian', 'guanyinping',
    'guanyu_jie', 'guanyu_mou', 'guanyu_sp', 'guohuai_jie',
    'guojia_jie', 'guojia_mou', 'guotu_jie', 'guozhao_shan',
    'guyong_jie', 'handang_jie', 'hanhaoshihuan', 'haozhao', 'heqi_shi',
    'hetaihou', 'huaman', 'huangfusong', 'huanggai_jie',
    'huangquan', 'huangquan_mou', 'huangyueying_jie', 'huangzhong_jie',
    'huangzhong_shan', 'huanjie', 'huanjie_shi', 'huatuo_jie',
    'huatuo_sp', 'huaxiong_jie', 'huban', 'jianggan',
    'jianggan_mou', 'jianggan_sp', 'jiangqin', 'jiangwan_jing',
    'jiangwei_jie', 'jiangwei_mou', 'jianyong', 'jiaxu_jie',
    'jiaxu_sp', 'jushou_jie', 'jushou_mou', 'kanze',
    'kuailiangkuaiyue', 'lidian_ji', 'lidian_jie', 'lifeng',
    'lijue_guosi', 'lingcao', 'lingju', 'lingtong_jie',
    'liru', 'lisu', 'litong_jie', 'liuba',
    'liubei_jie', 'liubei_shan', 'liubei_shen', 'liubei_sp',
    'liubian', 'liubiao', 'liuchen', 'liufeng_jie', 'liufeng_sp',
    'liujinliupei', 'liulanzhi', 'liushan_jie', 'liuxie',
    'liuyan', 'liuzan', 'liuzhang_mou', 'liwan',
    'liyan', 'liyixiejing', 'luji', 'lujing_zu',
    'lukai', 'lukang', 'lukang_shan', 'lukang_zu',
    'luotong', 'luotong_mou', 'luoxian', 'luoxian_sp', 'lusu_jie',
    'lusu_mou', 'lusu_shen', 'lusu_sp', 'luxun_jie',
    'luxun_jie', 'luxun_mou',
    'luxun_shan', 'luxun_sp', 'luyusheng', 'luyusheng_zu',
    'luzhi', 'lvboshe', 'lvbu_jie', 'lvbu_jing',
    'lvbu_mou', 'lvbu_shen', 'lvfan', 'lvmeng_jie',
    'lvmeng_mou', 'lvmeng_sp', 'machao_mou', 'machao_shan',
    'machao_sp', 'madai', 'madai_xing', 'maliang',
    'malun', 'manchong_jie', 'masu_jie', 'mazhong',
    'mengda', 'menghuo', 'menghuo_jie', 'menghuo_mou',
    'menghuo_sp', 'mifang', 'mizhu', 'pangde_jie',
    'pangtong_jie', 'pangtong_sp', 'panjun', 'peixiu',
    'pengyang', 'qianzhao', 'qiaozhou', 'qinlang',
    'qinlang_sp', 'qinmi', 'quancong', 'quhuang',
    'quyi', 'ruanyu', 'shamoke', 'shenpei',
    'simalang', 'simayi_jing', 'simayi_shan', 'simayi_shen',
    'simayi_sp', 'sunce_jie', 'sunchen', 'sunchen_shi',
    'sundeng_jie', 'sunjian_jie', 'sunjian_shan', 'sunjun',
    'sunliang_jie', 'sunluyu', 'sunqian_jie', 'sunquan_jing',
    'sunquan_shen', 'sunquan_sp', 'sunquan_zhi', 'sunshangxiang_jie',
    'sunshangxiang_sp', 'sunshao', 'sunxiu_jie', 'sunziliufang',
    'taishici_jie', 'tianchou', 'tianfeng', 'tianfeng_shi', 'wangai',
    'wangbi', 'wangchen_zu', 'wangguan', 'wangguang_zu',
    'wanghun_zu', 'wangji_jie', 'wangjun', 'wangjun_shan',
    'wangling_zu', 'wanglun_zu', 'wangping', 'wangyi_jie',
    'wangyuanji', 'wangyun_zu', 'weiyan', 'weizi',
    'wenpin_jing', 'wenqin', 'wenyang', 'wenyang_sp',
    'wolong_jie', 'wuban_zu', 'wuguotai_jie', 'wujing',
    'wukuang', 'wutugu', 'wuxian_zu', 'wuyan',
    'xiahoudun_jing', 'xiahoudun_mou', 'xiahourong', 'xiahoushi',
    'xiahouyuan_jie', 'xiahouyuan_sp', 'xiangchong', 'xiaoqiao_jie',
    'xingganning', 'xizheng', 'xizhicai', 'xizhicai_mou',
    'xuchu_jie', 'xuezong', 'xuhuang_jie', 'xuhuang_sp',
    'xuhuang_xing', 'xujing', 'xujing_sp', 'xumu',
    'xuncai_zu', 'changxi', 'xunchen_zu', 'xunguan_zu',
    'xunshi_zu', 'xunshu_zu', 'xunyou_jie', 'xunyou_zu',
    'xunyu', 'xunyu_sp', 'xunyu_zu', 'xushao',
    'xushao_jie', 'xusheng', 'xushu', 'xuyou',
    'xuyou_sp', 'yanfuren', 'yangfeng', 'yangfeng_mou', 'yanghu',
    'yanghuiyu', 'yangqiu', 'yangxiu_zu', 'yangyan',
    'yangyi', 'yangzhong_zu', 'yanliangwenchou_jie', 'yanyan_jie',
    'yuanshao_sp', 'yuanshu', 'yuejin_jie', 'yufan_jie',
    'yujin_jie', 'yujin_mou', 'zhangchunhua_jie', 'zhangfei_jie',
    'zhanghe_jie', 'zhanghe_shan', 'zhanghe_sp', 'zhanghe_xing',
    'zhanghua', 'zhanghuyuechen', 'zhangjiao_jie', 'zhangjiao_shan',
    'zhangjiao_zhi', 'zhangliao_jie', 'zhangliao_mou', 'zhangliao_shan',
    'zhangliao_shen', 'zhangliao_xing', 'zhangni', 'zhangsong_jie',
    'zhangxingcai', 'zhangxiu', 'zhangyi', 'zhangyi_sp',
    'zhangyu', 'zhangzhaozhanghong_jie', 'zhangzhi', 'zhaoyan',
    'zhaoyan_sp', 'zhaoyun', 'zhaoyun_jie', 'zhaoyun_shan',
    'zhaoyun_shen', 'zhaoyun_shi', 'zhaoyun_sp', 'zhenghun',
    'zhenji_jie', 'zhenji_shan', 'zhonghui_jie', 'zhonghui_zu',
    'zhongyan', 'zhongyan_zu', 'zhongyao', 'zhongyao_sp',
    'zhongyao_zu', 'zhongyu', 'zhongyu_zu', 'zhoubuyi',
    'zhoucang_jie', 'zhouchu', 'zhoufang', 'zhoufei_jie',
    'zhoutai', 'zhouyu_jie', 'zhouyu_mou', 'zhugedan_shan',
    'zhugejin_jie', 'zhugejin_xing', 'zhugeke_jie', 'zhugeliang_jie',
    'zhugeliang_shi', 'zhugeliang_sp', 'zhugezhan', 'zhuhuan',
    'zhuji', 'zhujun', 'zhujun_shan', 'zhuran_jie',
    'zhuran_mou', 'zhurong_jie', 'zhurong_mou', 'zhurong_sp',
    'zhuzhi_jie', 'zumao', 'zuoci_jie',
    'zhangfei_mou', 'zhaoyun_mou', 'yangwan', 'yangwan_mou',
    'caozhen', 'yujin_sp', 'liuqi_sp', 'weiyan_shi', 'wuyi', 'dongzhao', 'guanlu', 'dengai_sp', 'liuyao', 'ruanji',
    'wangmingshan_zu', 'wangchang_zu', 'yangci_zu', 'yangbiao_zu', 'xunshuang_zu', 'xuncan_zu', 'lutan_zu',
    'zhugedan_zu', 'zhugezhan_zu', 'zhugeguo_zu', 'weiguan', 'zhugejin_mou', 'huangzu', 'lvdai', 'gongsunzan_sp', 'zhugeshan',
    'zaozhi', 'xufuren', 'majun', 'huoyi', 'huojun', 'liaohua', 'lechen', 'zhanghu', 'ganfuren', 'taishici_sp', 'dingfuren', 'chendeng_sp', 'hulie', 'xuwen', 'wenpin_sp',
    'pangtong_shen', 'yuejiu', 'liuqi', 'xushi', 'zhangbu', 'zhuzhi_sp',
    'chenshi', 'linglie', 'zhangrang', 'zhangrang_xing', 'duyu_sp', 'gongsundu',
    'liuyong', 'xuelingyun', 'zhangxuan', 'xunxu', 'renwan',
    'zhuji_sp', 'xuelingyun_sp',
    'sunyi', 'caoyi', 'xuxin', 'caozhen_shi',
    'lvlingqi', 'taoqian', 'zhangxiu_mou', 'caosong', 'caoxian', 'guanning',
    'panghong', 'xiahoujie',
    'laiyinger', 'yuanshao_jie', 'diaochan_shen', 'hejin', 'yanrou', 'yuanshu_mou',
    'jiangwei_sp', 'heyan', 'wufu', 'huangchengyan', 'yanfuren_sp',
    'pangdegong', 'zhangmancheng', 'huzun', 'weifeng',
    'zhugeguo', 'wenchou_xing', 'yanliang_xing', 'zhupeilan', 'zerong',
    'shixie',
    'guojia_sp',
    'caojie_jie', 'chentai', 'dongyuan', 'huangyueying_mou', 'masu_mou', 'sunluyu_sp', 'zhangchangpu',
    'zhangte', 'pangtong_mou', 'wangyue', 'wangcan',
]

/** 池内主动技（type === active）总数：给老武将加一个主动技就会变，逼着重跑探针 */
export const POOL_ACTIVE_SKILLS = 279

/**
 * 探针实测报出的「主动技零触发」技能 id（原样记录，分诊表不得多也不得少）。
 *
 * 2026-12-15 清零：S3 收尾时把这 11 条各跑 **12 局**复核，全部有触发 ——
 * 三陈 ×11、义继 ×4、慎行 ×54、纠思 ×3、平讨 ×9、刚鲠 ×32、
 * 乘流 ×55、轻袭 ×52、先著 ×36、断发 ×8、尊谏 ×108（其中乘流 / 尊谏在 S3 第二批补了分支，
 * 其余 9 条本来就是「2 局撞不上」的低频或通用报价路径）。
 * 复核命令：`node scripts/run-engine-checks.mjs checks/engine/_general-probe.ts
 *   --generals=duyu,guanping_sp,guyong_jie,liujinliupei,sunjian_shan,tianfeng_shi,
 *     wangjun_shan,xuyou_sp,zhanghe_shan,zhoufang,zhugejin_xing --games=12`
 * 新增零触发直接写进这个数组，门禁会要求补分诊。
 */
export const ZERO_TRIGGER: readonly string[] = [
    'caojie_jie_huimin', 'chentai_jiuxian', 'zhangte_liangzi',
]

/**
 * 主动技零触发的分诊：键是技能 id，值是「为什么它零触发」。四类答案，都不许写 TODO：
 *   - `未接入`：引擎有实现、AI 没报价 → 这是缺陷，应该尽快消掉；
 *   - `阶段询问型`：不进候选层，走 askSkill；探针几局没到那个阶段；
 *   - `已接线（通用报价）`：候选层没有显式技能 id，但通用报价路径能发；单将复核过计数为正；
 *   - `低频`：条件收敛，两局撞不上；必须写明复核局数与次数。
 *
 * 2026-12-15：上一版 11 条已全部复核有触发，随 `ZERO_TRIGGER` 一起清空（原因见上）。
 */
export const ZERO_TRIGGER_TRIAGE: Readonly<Record<string, string>> = {
    caojie_jie_huimin: '低频（4 局复核 0 次，待复跑）', // 界曹节【惠民】
    chentai_jiuxian: '低频（4 局复核 0 次，待复跑）', // 陈泰【救陷】
    zhangte_liangzi: '低频（2 局复核 0 次，待复跑）', // 张特【量资】
}

