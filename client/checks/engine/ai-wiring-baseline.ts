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
    'baoxin', 'bianyue', 'bulianshi_jie', 'buzhi',
    'caifuren_jie', 'caimao', 'caiwenji_jie', 'caiwenji_sp',
    'cangci', 'caoang', 'caocao_jie', 'caochong_jie',
    'caochong_shu', 'caochun', 'caofang', 'caojie_jie',
    'caomao', 'caomao_sp', 'caopi_jie', 'caoren',
    'caoren_mou', 'caoren_sp', 'caorui', 'caoshuang',
    'caoshuang_mou', 'caosong', 'caoxian', 'caoxing',
    'caoxiu_jie', 'caoyi', 'caoying', 'caozhang',
    'caozhen', 'caozhen_shi', 'caozhen_sp', 'caozhi_jie',
    'cenhun', 'changxi', 'chendeng', 'chendeng_sp',
    'chengji', 'chengong_jie', 'chengong_sp', 'chengpu_jie',
    'chengpu_shi', 'chengui', 'chengyu', 'chengyu_sp',
    'chenlin', 'chenlin_mou', 'chenqun', 'chenqun_shi',
    'chenqun_sp', 'chenqun_zu', 'chenshi', 'chentai',
    'chentai_zu', 'chenzhi', 'chunyuqiong_mou', 'cuiyan',
    'daqiao_jie', 'dengai', 'dengai_shan', 'dengai_sp',
    'dengzhi', 'dianwei_jie', 'dianwei_mou', 'diaochan_jie',
    'diaochan_shen', 'diaochan_sp', 'dingfeng_jie', 'dingfeng_xing',
    'dingfuren', 'dongbai', 'dongcheng', 'donghe',
    'dongyuan', 'dongyun', 'dongyun_xing', 'dongzhao',
    'dongzhao_mou', 'dongzhuo', 'dongzhuo_xing', 'duanwei',
    'duyu', 'duyu_sp', 'fazheng_jie', 'feishi',
    'feiyi', 'fuhuanghou_jie', 'fuhuanghou_sp', 'fuqian',
    'furong', 'fuwan_jie', 'ganfuren', 'ganning_jie',
    'ganning_shen', 'ganning_sp', 'gaoding', 'gaolan',
    'gaoshun_jie', 'gongsundu', 'gongsunyuan_jie', 'gongsunzan',
    'gongsunzan_mou', 'gongsunzan_sp', 'guanhai', 'guanlu',
    'guanning', 'guanping_jie', 'guanping_sp', 'guanqiujian',
    'guanyinping', 'guanyu_jie', 'guanyu_mou', 'guanyu_sp',
    'guohuai_jie', 'guohuai_sp', 'guojia_jie', 'guojia_mou',
    'guojia_sp', 'guotu', 'guotu_jie', 'guozhao_shan',
    'guyong_jie', 'handang_jie', 'hanfu', 'hanhaoshihuan',
    'haozhao', 'hejin', 'heqi_shi', 'hetaihou',
    'heyan', 'huaman', 'huangchengyan', 'huangfusong',
    'huanggai_jie', 'huanggai_mou', 'huangquan', 'huangquan_mou',
    'huangyueying_jie', 'huangyueying_mou', 'huangzhong_jie', 'huangzhong_shan',
    'huangzhong_xing', 'huangzu', 'huangzu_shi', 'huanjie',
    'huanjie_shi', 'huatuo_jie', 'huatuo_sp', 'huaxiong_jie',
    'huban', 'hulie', 'huojun', 'huoyi',
    'huzun', 'jianggan', 'jianggan_mou', 'jianggan_sp',
    'jiangqin', 'jiangwan_jing', 'jiangwei_jie', 'jiangwei_mou',
    'jiangwei_shen', 'jiangwei_sp', 'jianyong', 'jiaxu_jie',
    'jiaxu_sp', 'jiping', 'jushou_jie', 'jushou_mou',
    'kanze', 'kuailiangkuaiyue', 'laiyinger', 'lechen',
    'liaohua', 'lidian_ji', 'lidian_jie', 'lifeng',
    'lijue_guosi', 'lingcao', 'lingju', 'linglie',
    'lingtong_jie', 'liru', 'lisu', 'litong_jie',
    'liuba', 'liubei_jie', 'liubei_shan', 'liubei_shen',
    'liubei_sp', 'liubian', 'liubiao', 'liuchen',
    'liufeng_jie', 'liufeng_sp', 'liuhong', 'liujinliupei',
    'liulanzhi', 'liuling', 'liuqi', 'liuqi_sp',
    'liushan_jie', 'liuxie', 'liuyan', 'liuyao',
    'liuyong', 'liuzan', 'liuzhang_mou', 'liwan',
    'liyan', 'liyixiejing', 'luji', 'lujing_zu',
    'lukai', 'lukang', 'lukang_shan', 'lukang_zu',
    'luotong', 'luotong_mou', 'luoxian', 'luoxian_sp',
    'lusu_jie', 'lusu_mou', 'lusu_shen', 'lusu_sp',
    'lutan_zu', 'luxun', 'luxun_jie', 'luxun_mou',
    'luxun_shan', 'luxun_sp', 'luyusheng', 'luyusheng_zu',
    'luzhi', 'luzhi_lu', 'lvboshe', 'lvbu_jie',
    'lvbu_jing', 'lvbu_mou', 'lvbu_shen', 'lvdai',
    'lvfan', 'lvlingqi', 'lvmeng_jie', 'lvmeng_mou',
    'lvmeng_sp', 'machao_mou', 'machao_shan', 'machao_sp',
    'madai', 'madai_xing', 'majun', 'maliang',
    'malun', 'manchong_jie', 'masu_jie', 'masu_mou',
    'mazhong', 'mengda', 'menghuo', 'menghuo_jie',
    'menghuo_mou', 'menghuo_sp', 'mifang', 'mizhu',
    'niufu', 'pang_yu', 'pangde_jie', 'pangdegong',
    'panghong', 'pangji', 'pangtong_jie', 'pangtong_mou',
    'pangtong_shen', 'pangtong_sp', 'panjun', 'peixiu',
    'pengyang', 'qianzhao', 'qiaozhou', 'qinlang',
    'qinlang_sp', 'qinmi', 'quancong', 'quhuang',
    'quyi', 'renwan', 'ruanji', 'ruanyu',
    'shamoke', 'shenpei', 'shixie', 'shu_zhangliang',
    'sima_hui', 'simalang', 'simayi_jing', 'simayi_shan',
    'simayi_shen', 'simayi_sp', 'simazhao', 'sunce_jie',
    'sunchen', 'sunchen_shi', 'sundeng_jie', 'sunjian_jie',
    'sunjian_shan', 'sunjun', 'sunliang_jie', 'sunluban_jie',
    'sunluban_sp', 'sunluyu', 'sunluyu_sp', 'sunqian_jie',
    'sunquan_jing', 'sunquan_shen', 'sunquan_sp', 'sunquan_zhi',
    'sunshangxiang_jie', 'sunshangxiang_sp', 'sunshangxiang_xing', 'sunshao',
    'sunxiu_jie', 'sunyi', 'sunziliufang', 'tadun',
    'taishici_jie', 'taishici_sp', 'tang_zhou', 'taoqian',
    'tianchou', 'tianfeng', 'tianfeng_mou', 'tianfeng_shi',
    'wangai', 'wangbi', 'wangcan', 'wangchang_zu',
    'wangchen_zu', 'wangguan', 'wangguang_zu', 'wanghun_zu',
    'wangji_jie', 'wangjun', 'wangjun_shan', 'wangling',
    'wangling_zu', 'wanglun_zu', 'wangmingshan_zu', 'wangping',
    'wangrong', 'wangyi_jie', 'wangyuanji', 'wangyue',
    'wangyun_zu', 'wanniangongzhu', 'weifeng', 'weiguan',
    'weiyan', 'weiyan_shi', 'weizi', 'wenchou_xing',
    'wenpin_jing', 'wenpin_sp', 'wenqin', 'wenyang',
    'wenyang_sp', 'wolong_jie', 'wuban_zu', 'wufu',
    'wuguotai_jie', 'wujing', 'wukuang', 'wutugu',
    'wuxian_zu', 'wuyan', 'wuyi', 'xiahou_shang',
    'xiahouba', 'xiahoudun_jing', 'xiahoudun_mou', 'xiahouhui',
    'xiahoujie', 'xiahourong', 'xiahoushi', 'xiahouyuan_jie',
    'xiahouyuan_sp', 'xiangchong', 'xiaoqiao_jie', 'xingganning',
    'xinxianying', 'xizheng', 'xizhicai', 'xizhicai_mou',
    'xuchu_jie', 'xuelingyun', 'xuelingyun_sp', 'xuezong',
    'xufuren', 'xuhuang_jie', 'xuhuang_sp', 'xuhuang_xing',
    'xujing', 'xujing_sp', 'xumu', 'xuncai_zu',
    'xuncan_zu', 'xunchen_zu', 'xunguan_zu', 'xunshi_zu',
    'xunshu_zu', 'xunshuang_zu', 'xunxu', 'xunyou_jie',
    'xunyou_zu', 'xunyu', 'xunyu_sp', 'xunyu_zu',
    'xushao', 'xushao_jie', 'xusheng', 'xushi',
    'xushu', 'xuwen', 'xuxin', 'xuyou',
    'xuyou_mou', 'xuyou_sp', 'yanbaihu', 'yanfuren',
    'yanfuren_sp', 'yangbiao_zu', 'yangci_zu', 'yangfeng',
    'yangfeng_mou', 'yanghu', 'yanghuiyu', 'yangqiu',
    'yangwan', 'yangwan_mou', 'yangxiu', 'yangxiu_zu',
    'yangyan', 'yangyi', 'yangzhi', 'yangzhong_zu',
    'yanjun', 'yanliang_xing', 'yanliangwenchou_jie', 'yanrou',
    'yanyan_jie', 'yuanhuan', 'yuanshao_jie', 'chenwu',
    'yuanshu', 'yuanshu_mou', 'yuejin_jie', 'yuejiu',
    'yufan_jie', 'yujin_jie', 'yujin_mou', 'yujin_sp',
    'zaozhi', 'zerong', 'zhangbao', 'zhangbu',
    'zhangchangpu', 'zhangchunhua_jie', 'zhangchunhua_sp', 'zhangfei_jie',
    'zhangfei_mou', 'zhangfei_sp', 'zhanghe_jie', 'zhanghe_shan',
    'zhanghe_sp', 'zhanghe_xing', 'zhanghu', 'zhanghua',
    'zhanghuyuechen', 'zhangjiao_jie', 'zhangjiao_shan', 'zhangjiao_zhi',
    'zhangliang', 'zhangliao_jie', 'zhangliao_mou', 'zhangliao_shan',
    'zhangliao_shen', 'zhangliao_xing', 'zhangmancheng', 'zhangni',
    'zhangrang', 'zhangrang_mou', 'zhangrang_xing', 'zhangren',
    'zhangsong_jie', 'zhangte', 'zhangxingcai', 'zhangxiu',
    'zhangxiu_mou', 'zhangxuan', 'zhangyi', 'zhangyi_sp',
    'zhangyu', 'zhangzhaozhanghong_jie', 'zhangzhi', 'zhaoang', 'zhaoyan',
    'zhaoyan_sp', 'zhaoyun', 'zhaoyun_jie', 'zhaoyun_mou',
    'zhaoyun_shan', 'zhaoyun_shen', 'zhaoyun_shi', 'zhaoyun_sp',
    'zhenghun', 'zhenji_jie', 'zhenji_shan', 'zhonghui_jie',
    'zhonghui_zu', 'zhongyan', 'zhongyan_zu', 'zhongyao',
    'zhongyao_sp', 'zhongyao_zu', 'zhongyu', 'zhongyu_zu',
    'zhoubuyi', 'zhoucang_jie', 'zhouchu', 'zhoufang',
    'zhoufei_jie', 'zhoutai', 'zhouyu_jie', 'zhouyu_mou',
    'zhouyu_shan', 'zhugedan', 'zhugedan_shan', 'zhugedan_zu',
    'zhugeguo', 'zhugeguo_zu', 'zhugejin_jie', 'zhugejin_mou',
    'zhugejin_xing', 'zhugeke_jie', 'zhugeliang_jie', 'zhugeliang_shi',
    'zhugeliang_sp', 'zhugeshan', 'zhugezhan', 'zhugezhan_zu',
    'zhuhuan', 'zhuji', 'zhuji_sp', 'zhujun',
    'zhujun_shan', 'zhupeilan', 'zhuran_jie', 'zhuran_mou',
    'zhurong_jie', 'zhurong_mou', 'zhurong_sp', 'zhuzhi_jie',
    'zhuzhi_sp', 'zumao', 'zuoci_jie', 'zuti',
]

/** 池内主动技（type === active）总数：给老武将加一个主动技就会变，逼着重跑探针 */
export const POOL_ACTIVE_SKILLS = 298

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
    'caojie_jie_huimin', 'chentai_jiuxian', 'dongyun_xing_zhengting', 'fuqian_pojiang',
    'furong_yilie', 'huanggai_mou_quzhou', 'huangzhong_xing_qishe', 'liuhong_yujue',
    'luxun_lianying', 'xiahouba_huijia', 'xiahouhui_yishi', 'zhangbao_shoufu',
    'zhangte_liangzi', 'zhouyu_shan_xianger', 'zuti_zhubing',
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
    dongyun_xing_zhengting: '未接入（未复核）', // 星董允【正听】
    fuqian_pojiang: '未接入（未复核）', // 傅佥【破降】
    furong_yilie: '未接入（未复核）', // 傅肜【益烈】
    huanggai_mou_quzhou: '未接入（未复核）', // 谋黄盖【趋舟】
    huangzhong_xing_qishe: '未接入（未复核）', // 星黄忠【骑射】
    liuhong_yujue: '未接入（未复核）', // 刘宏【鬻爵】
    luxun_lianying: '未接入（未复核）', // 陆逊【连营】
    xiahouba_huijia: '未接入（未复核）', // 夏侯霸【毁驾】
    xiahouhui_yishi: '未接入（未复核）', // 夏侯徽【宜室】
    zhangbao_shoufu: '未接入（未复核）', // 张宝【授符】
    zhangte_liangzi: '低频（2 局复核 0 次，待复跑）', // 张特【量资】
    zhouyu_shan_xianger: '未接入（未复核）', // 闪周瑜【香饵】
    zuti_zhubing: '未接入（未复核）', // 祖逖【铸兵】
}

