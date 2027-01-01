# 技能触发 smoke 表

> 由 `node scripts/run-engine-checks.mjs checks/repo/_skill-smoke-check.ts --write-report` 生成。
> 判定口径：checks/engine 中既有该 `skill_id` 的引号字面量触发，又有含技能名的 `check()` 断言标签。

## 总览

- 技能总数：**1295**
- 已覆盖（有触发 + 有断言）：**1159 / 1295**（89.5%）
- 未覆盖：**136**（missing-id 136 / missing-assert 0 / both 0）

## 已覆盖技能

| 技能 | skill_id | 触发 | 断言 |
| --- | --- | --- | --- |
| 募讨 | baoxin_taotao | ✓ | ✓ |
| 毅谋 | baoxin_yimou | ✓ | ✓ |
| 庇族 | bianyue_bizu | ✓ | ✓ |
| 无胁 | bianyue_wuxie | ✓ | ✓ |
| 安恤 | bulianshi_anxu | ✓ | ✓ |
| 追忆 | bulianshi_zhuiyi | ✓ | ✓ |
| 定叛 | buzhi_dingpan | ✓ | ✓ |
| 弘德 | buzhi_hongde | ✓ | ✓ |
| 窃听 | caifuren_jie_qieting | ✓ | ✓ |
| 窃听 | caifuren_qieting | ✓ | ✓ |
| 献州 | caifuren_xianzhou | ✓ | ✓ |
| 精舟 | caimao_jingzhou | ✓ | ✓ |
| 佐练 | caimao_zuolian | ✓ | ✓ |
| 悲歌 | caiwenji_jie_beige | ✓ | ✓ |
| 断肠 | caiwenji_jie_duanchang | ✓ | ✓ |
| 曲终 | caiwenji_jie_qvzhong | ✓ | ✓ |
| 陈情 | caiwenji_sp_chenqing | ✓ | ✓ |
| 玲珑 | caiwenji_sp_linglong | ✓ | ✓ |
| 默识 | caiwenji_sp_moshi | ✓ | ✓ |
| 清约 | cangci_qingyue | ✓ | ✓ |
| 抑挫 | cangci_yicuo | ✓ | ✓ |
| 慷忾 | caoang_kangkai | ✓ | ✓ |
| 横槊 | caocao_hengshuo | ✓ | ✓ |
| 奸雄 | caocao_jianxiong | ✓ | ✓ |
| 横槊 | caocao_jie_hengshuo | ✓ | ✓ |
| 奸雄 | caocao_jie_jianxiong | ✓ | ✓ |
| 清正 | caocao_jie_qingzheng | ✓ | ✓ |
| 述志 | caocao_jie_shuzhi | ✓ | ✓ |
| 称象 | caochong_chengxiang | ✓ | ✓ |
| 仁心 | caochong_renxin | ✓ | ✓ |
| 称象 | caochong_shu_chengxiang | ✓ | ✓ |
| 仁心 | caochong_shu_renxin | ✓ | ✓ |
| 缮甲 | caochun_shanjia | ✓ | ✓ |
| 惊惧 | caofang_jingju | ✓ | ✓ |
| 危坠 | caofang_weizhui | ✓ | ✓ |
| 诏图 | caofang_zhaotu | ✓ | ✓ |
| 惠民 | caojie_jie_huimin | ✓ | ✓ |
| 守玺 | caojie_jie_shouxi | ✓ | ✓ |
| 忿肆 | caomao_fensi | ✓ | ✓ |
| 决讨 | caomao_juetao | ✓ | ✓ |
| 潜龙 | caomao_qianlong | ✓ | ✓ |
| 决进 | caomao_sp_juejin | ✓ | ✓ |
| 决讨 | caomao_sp_juetao | ✓ | ✓ |
| 潜龙 | caomao_sp_qianlong | ✓ | ✓ |
| 助势 | caomao_sp_zhushi | ✓ | ✓ |
| 助势 | caomao_zhushi | ✓ | ✓ |
| 放逐 | caopi_jie_fangzhu | ✓ | ✓ |
| 举才 | caopi_jie_jucai | ✓ | ✓ |
| 行殇 | caopi_jie_xingshang | ✓ | ✓ |
| 佯北 | caoren_bangbei | ✓ | ✓ |
| 励战 | caoren_lizhan | ✓ | ✓ |
| 解围 | caoren_mou_jiewei | ✓ | ✓ |
| 据守 | caoren_mou_jushou | ✓ | ✓ |
| 伪溃 | caoren_weikui | ✓ | ✓ |
| 阴锋 | caoren_yinfeng | ✓ | ✓ |
| 恢拓 | caorui_huituo | ✓ | ✓ |
| 明鉴 | caorui_mingjian | ✓ | ✓ |
| 兴衰 | caorui_xingshuai | ✓ | ✓ |
| 覆斗 | caoshuang_mou_fudou | ✓ | ✓ |
| 渐专 | caoshuang_mou_jianzhuan | ✓ | ✓ |
| 擅专 | caoshuang_shanzhuan | ✓ | ✓ |
| 托孤 | caoshuang_tuogu | ✓ | ✓ |
| 礼赂 | caosong_lilu | ✓ | ✓ |
| 翊正 | caosong_yizheng | ✓ | ✓ |
| 灵犀 | caoxian_lingxi | ✓ | ✓ |
| 知否 | caoxian_zhifou | ✓ | ✓ |
| 流矢 | caoxing_liushi | ✓ | ✓ |
| 倾袭 | caoxiu_jie_qingxi | ✓ | ✓ |
| 蜜饴 | caoyi_miyi | ✓ | ✓ |
| 寅君 | caoyi_yinjun | ✓ | ✓ |
| 伏间 | caoying_fujian | ✓ | ✓ |
| 行殇 | caoying_xingshang | ✓ | ✓ |
| 明伐 | caozhen_mingfa | ✓ | ✓ |
| 伺锋 | caozhen_shi_sifeng | ✓ | ✓ |
| 司敌 | caozhen_sp_sidi | ✓ | ✓ |
| 镇敌 | caozhen_zhendi | ✓ | ✓ |
| 成章 | caozhi_jie_chengzhang | ✓ | ✓ |
| 酒诗 | caozhi_jie_jiushi | ✓ | ✓ |
| 落英 | caozhi_jie_luoying | ✓ | ✓ |
| 极奢 | cenhun_jishe | ✓ | ✓ |
| 链祸 | cenhun_lianhuo | ✓ | ✓ |
| 反侧 | changxi_fance | ✓ | ✓ |
| 士则 | chen_zu_shize | ✓ | ✓ |
| 扶援 | chendeng_sp_fuyuan | ✓ | ✓ |
| 望族 | chendeng_sp_wangzu | ✓ | ✓ |
| 营说 | chendeng_sp_yingshuo | ✓ | ✓ |
| 周旋 | chendeng_zhouxuan | ✓ | ✓ |
| 透髓 | chengji_tousui | ✓ | ✓ |
| 明策 | chengong_jie_mingce | ✓ | ✓ |
| 智迟 | chengong_jie_zhichi | ✓ | ✓ |
| 明策 | chengong_mingce | ✓ | ✓ |
| 莽伏 | chengong_sp_mangfu | ✓ | ✓ |
| 设伏 | chengong_sp_shefu | ✓ | ✓ |
| 狭策 | chengong_sp_xiace | ✓ | ✓ |
| 智迟 | chengong_zhichi | ✓ | ✓ |
| 醇醪 | chengpu_chunlao | ✓ | ✓ |
| 醇醪 | chengpu_jie_chunlao | ✓ | ✓ |
| 殷鉴 | chengpu_jie_yinjian | ✓ | ✓ |
| 蔽扦 | chengpu_shi_biqian | ✓ | ✓ |
| 督佐 | chengpu_shi_duzuo | ✓ | ✓ |
| 从势 | chengui_congshi | ✓ | ✓ |
| 营图 | chengui_yingtu | ✓ | ✓ |
| 贲育 | chengyu_benyu | ✓ | ✓ |
| 设伏 | chengyu_shefu | ✓ | ✓ |
| 贲育 | chengyu_sp_benyu | ✓ | ✓ |
| 设伏 | chengyu_sp_shefu | ✓ | ✓ |
| 笔伐 | chenlin_bifa | ✓ | ✓ |
| 邀作 | chenlin_mou_yaozuo | ✓ | ✓ |
| 撰文 | chenlin_mou_zhuanwen | ✓ | ✓ |
| 颂词 | chenlin_songci | ✓ | ✓ |
| 法恩 | chenqun_faen | ✓ | ✓ |
| 品第 | chenqun_pindi | ✓ | ✓ |
| 定品 | chenqun_shi_dingpin | ✓ | ✓ |
| 法恩 | chenqun_shi_faen | ✓ | ✓ |
| 定品 | chenqun_sp_dingpin | ✓ | ✓ |
| 法恩 | chenqun_sp_faen | ✓ | ✓ |
| 革制 | chenqun_zu_gezhi | ✓ | ✓ |
| 明典 | chenqun_zu_mingdian | ✓ | ✓ |
| 擎北 | chenshi_qingbei | ✓ | ✓ |
| 沉勇 | chentai_chenyong | ✓ | ✓ |
| 救陷 | chentai_jiuxian | ✓ | ✓ |
| 动虚 | chentai_zu_dongxu | ✓ | ✓ |
| 奋剑 | chentai_zu_fenjian | ✓ | ✓ |
| 毅烈 | chenwu_yilie | ✓ | ✓ |
| 仇隙 | chenzhi_chouxi | ✓ | ✓ |
| 权势 | chenzhi_quanshi | ✓ | ✓ |
| 领戍 | chunyuqiong_mou_lingshu | ✓ | ✓ |
| 顽抗 | chunyuqiong_mou_wankang | ✓ | ✓ |
| 雅俊 | cuiyan_yajun | ✓ | ✓ |
| 尊嫡 | cuiyan_zundi | ✓ | ✓ |
| 国色 | daqiao_guose | ✓ | ✓ |
| 国色 | daqiao_jie_guose | ✓ | ✓ |
| 流离 | daqiao_jie_liuli | ✓ | ✓ |
| 流离 | daqiao_liuli | ✓ | ✓ |
| 急袭 | dengai_jixi | ✓ | ✓ |
| 辟奇 | dengai_shan_piqi | ✓ | ✓ |
| 军屯 | dengai_sp_juntun | ✓ | ✓ |
| 屯田 | dengai_tuntian | ✓ | ✓ |
| 素俭 | dengzhi_sujian | ✓ | ✓ |
| 修好 | dengzhi_xiuhao | ✓ | ✓ |
| 狞恶 | dianwei_jie_ninge | ✓ | ✓ |
| 强袭 | dianwei_jie_qiangxi | ✓ | ✓ |
| 亢勇 | dianwei_mou_kangyong | ✓ | ✓ |
| 狂战 | dianwei_mou_kuangzhan | ✓ | ✓ |
| 闭月 | diaochan_biyue | ✓ | ✓ |
| 闭月 | diaochan_jie_biyue | ✓ | ✓ |
| 离魂 | diaochan_jie_lihun | ✓ | ✓ |
| 巧计 | diaochan_jie_qiaoji | ✓ | ✓ |
| 离间 | diaochan_lijian | ✓ | ✓ |
| 绯祸 | diaochan_shen_feihuo | ✓ | ✓ |
| 迷朦 | diaochan_shen_mimeng | ✓ | ✓ |
| 神魅 | diaochan_shen_shenmei | ✓ | ✓ |
| 秘会 | diaochan_sp_mihui | ✓ | ✓ |
| 死志 | diaochan_sp_sizhi | ✓ | ✓ |
| 短兵 | dingfeng_duanbing | ✓ | ✓ |
| 奋迅 | dingfeng_fenxun | ✓ | ✓ |
| 短兵 | dingfeng_jie_duanbing | ✓ | ✓ |
| 奋迅 | dingfeng_jie_fenxun | ✓ | ✓ |
| 荡尘 | dingfeng_xing_dangchen | ✓ | ✓ |
| 讽言 | dingfuren_fengyan | ✓ | ✓ |
| 抚悼 | dingfuren_fudao | ✓ | ✓ |
| 连诛 | dongbai_lianzhu | ✓ | ✓ |
| 承诏 | dongcheng_chengzhao | ✓ | ✓ |
| 抚恤 | donghe_fuxu | ✓ | ✓ |
| 抑盈 | donghe_yiying | ✓ | ✓ |
| 承恩 | dongyuan_chengen | ✓ | ✓ |
| 和煦 | dongyuan_hexu | ✓ | ✓ |
| 泽光 | dongyuan_zeguang | ✓ | ✓ |
| 秉正 | dongyun_bingzheng | ✓ | ✓ |
| 舍宴 | dongyun_sheyan | ✓ | ✓ |
| 弼士 | dongyun_xing_bishi | ✓ | ✓ |
| 正听 | dongyun_xing_zhengting | ✓ | ✓ |
| 妙略 | dongzhao_miaolue | ✓ | ✓ |
| 顺机 | dongzhao_mou_shunji | ✓ | ✓ |
| 移势 | dongzhao_mou_yishi | ✓ | ✓ |
| 先略 | dongzhao_sp_xianlve | ✓ | ✓ |
| 造王 | dongzhao_sp_zaowang | ✓ | ✓ |
| 迎驾 | dongzhao_yingjia | ✓ | ✓ |
| 崩坏 | dongzhuo_banghuai | ✓ | ✓ |
| 暴虐 | dongzhuo_baonue | ✓ | ✓ |
| 横征 | dongzhuo_hengzheng | ✓ | ✓ |
| 酒色 | dongzhuo_jiuse | ✓ | ✓ |
| 暴袭 | dongzhuo_xing_baoxi | ✓ | ✓ |
| 雄进 | dongzhuo_xing_xiongjin | ✓ | ✓ |
| 镇边 | dongzhuo_xing_zhenbian | ✓ | ✓ |
| 狼灭 | duanwei_langmie | ✓ | ✓ |
| 破竹 | duyu_pozhou | ✓ | ✓ |
| 三陈 | duyu_sanchen | ✓ | ✓ |
| 谏国 | duyu_sp_jianguo | ✓ | ✓ |
| 倾势 | duyu_sp_qingshi | ✓ | ✓ |
| 恩怨 | fazheng_jie_enyuan | ✓ | ✓ |
| 眩惑 | fazheng_jie_xuanhuo | ✓ | ✓ |
| 按祚 | feishi_anzuo | ✓ | ✓ |
| 攒和 | feishi_zanhe | ✓ | ✓ |
| 和衷 | feiyi_hezhong | ✓ | ✓ |
| 晏如 | feiyi_yanru | ✓ | ✓ |
| 密图 | fuhuanghou_sp_mitu | ✓ | ✓ |
| 潜流 | fuhuanghou_sp_qianliu | ✓ | ✓ |
| 求援 | fuhuanghou_xuanqiu | ✓ | ✓ |
| 惴恐 | fuhuanghou_zhuikong | ✓ | ✓ |
| 绝勇 | fuqian_jueyong | ✓ | ✓ |
| 破降 | fuqian_pojiang | ✓ | ✓ |
| 断拒 | furong_duanju | ✓ | ✓ |
| 益烈 | furong_yilie | ✓ | ✓ |
| 谋溃 | fuwan_jie_moukui | ✓ | ✓ |
| 谋溃 | fuwan_moukui | ✓ | ✓ |
| 淑慎 | ganfuren_shushen | ✓ | ✓ |
| 智诫 | ganfuren_zhijie | ✓ | ✓ |
| 奋威 | ganning_jie_fenwei | ✓ | ✓ |
| 奇袭 | ganning_jie_qixi | ✓ | ✓ |
| 奇袭 | ganning_qixi | ✓ | ✓ |
| 魄袭 | ganning_shen_poxi | ✓ | ✓ |
| 奋威 | ganning_sp_fenwei | ✓ | ✓ |
| 奇袭 | ganning_sp_qixi | ✓ | ✓ |
| 蛮异 | gaoding_manyi | ✓ | ✓ |
| 叛探 | gaoding_pantan | ✓ | ✓ |
| 等力 | gaolan_dengli | ✓ | ✓ |
| 峻攻 | gaolan_jungong | ✓ | ✓ |
| 陷阵 | gaoshun_xianzhen | ✓ | ✓ |
| 安辽 | gongsundu_anliao | ✓ | ✓ |
| 震泽 | gongsundu_zhenze | ✓ | ✓ |
| 怀异 | gongsunyuan_jie_huaiyi | ✓ | ✓ |
| 保京 | gongsunzan_mou_baojing | ✓ | ✓ |
| 趫猛 | gongsunzan_sp_qiaomeng | ✓ | ✓ |
| 卸尾 | guanhai_xiewan | ✓ | ✓ |
| 诱阙 | guanhai_youque | ✓ | ✓ |
| 观象 | guanlu_guanxiang | ✓ | ✓ |
| 稽疑 | guanlu_jiyi | ✓ | ✓ |
| 遁世 | guanning_dunshi | ✓ | ✓ |
| 竭勇 | guanping_jie_jieyong | ✓ | ✓ |
| 龙吟 | guanping_jie_longyin | ✓ | ✓ |
| 龙吟 | guanping_sp_longyin | ✓ | ✓ |
| 鸿举 | guanqiujian_hongju | ✓ | ✓ |
| 清侧 | guanqiujian_qingce | ✓ | ✓ |
| 征荣 | guanqiujian_zhengrong | ✓ | ✓ |
| 虎啸 | guanyinping_huxiao | ✓ | ✓ |
| 武继 | guanyinping_wuji | ✓ | ✓ |
| 雪恨 | guanyinping_xuehen | ✓ | ✓ |
| 武圣 | guanyu_jie_wusheng | ✓ | ✓ |
| 义绝 | guanyu_jie_yijue | ✓ | ✓ |
| 倨傲 | guanyu_mou_juao | ✓ | ✓ |
| 威势 | guanyu_mou_weishi | ✓ | ✓ |
| 武圣 | guanyu_sp_wusheng | ✓ | ✓ |
| 武圣 | guanyu_wusheng | ✓ | ✓ |
| 忠义 | guanyu_zhongyi | ✓ | ✓ |
| 精策 | guohuai_jingce | ✓ | ✓ |
| 精策 | guohuai_sp_jingce | ✓ | ✓ |
| 天妒 | guojia_jie_tiandu | ✓ | ✓ |
| 遗计 | guojia_jie_yiji | ✓ | ✓ |
| 天妒 | guojia_mou_tiandu | ✓ | ✓ |
| 论世 | guojia_sp_lunshi | ✓ | ✓ |
| 先谋 | guojia_sp_xianmou | ✓ | ✓ |
| ☆遗计 | guojia_sp_yiji | ✓ | ✓ |
| 天妒 | guojia_tiandu | ✓ | ✓ |
| 遗计 | guojia_yiji | ✓ | ✓ |
| 急攻 | guotu_jie_jigong | ✓ | ✓ |
| 饰非 | guotu_jie_shifei | ✓ | ✓ |
| 趋势 | guotu_qushi | ✓ | ✓ |
| 诿解 | guotu_weijie | ✓ | ✓ |
| 偏宠 | guozhao_shan_pianchong | ✓ | ✓ |
| 尊位 | guozhao_shan_zunwei | ✓ | ✓ |
| 秉壹 | guyong_bingyi | ✓ | ✓ |
| 秉壹 | guyong_jie_bingyi | ✓ | ✓ |
| 慎行 | guyong_jie_shenxing | ✓ | ✓ |
| 慎行 | guyong_shenxing | ✓ | ✓ |
| 弓骑 | handang_gongqi | ✓ | ✓ |
| 解烦 | handang_jiefan | ✓ | ✓ |
| 节应 | hanfu_jieying | ✓ | ✓ |
| 危迫 | hanfu_weipo | ✓ | ✓ |
| 慎断 | hanhaoshihuan_shenduan | ✓ | ✓ |
| 勇略 | hanhaoshihuan_yonglue | ✓ | ✓ |
| 整备 | haozhao_zhengbei | ✓ | ✓ |
| 镇骨 | haozhao_zhengu | ✓ | ✓ |
| 延祸 | hejin_yanhuo | ✓ | ✓ |
| 诏兵 | hejin_zhaobing | ✓ | ✓ |
| 诛宦 | hejin_zhuhuan | ✓ | ✓ |
| 绮胄 | heqi_shi_qizhou | ✓ | ✓ |
| 闪袭 | heqi_shi_shanxi | ✓ | ✓ |
| 戚乱 | hetaihou_qiluan | ✓ | ✓ |
| 鸩毒 | hetaihou_zhendu | ✓ | ✓ |
| 清谈 | heyan_qingtan | ✓ | ✓ |
| 崖柴 | heyan_yaichai | ✓ | ✓ |
| 解阵 | huangchengyan_jiezhen | ✓ | ✓ |
| 隐世 | huangchengyan_yinshi | ✓ | ✓ |
| 择才 | huangchengyan_zecai | ✓ | ✓ |
| 奋钺 | huangfusong_fenyue | ✓ | ✓ |
| 焰靖 | huangfusong_yanjing | ✓ | ✓ |
| 将计 | huanggai_jiangji | ✓ | ✓ |
| 诈降 | huanggai_jiangji_zhaxiang | ✓ | ✓ |
| 苦肉 | huanggai_jie_kurou | ✓ | ✓ |
| 苦肉 | huanggai_kurou | ✓ | ✓ |
| 烈计 | huanggai_mou_lieji | ✓ | ✓ |
| 趋舟 | huanggai_mou_quzhou | ✓ | ✓ |
| 诈降 | huanggai_zhaxiang | ✓ | ✓ |
| 谏计 | huangquan_jianji | ✓ | ✓ |
| 巧对 | huangquan_mou_qiaodui | ✓ | ✓ |
| 推诚 | huangquan_mou_tuicheng | ✓ | ✓ |
| 集智 | huangyueying_jie_jizhi | ✓ | ✓ |
| 奇才 | huangyueying_jie_qicai | ✓ | ✓ |
| 集智 | huangyueying_jizhi | ✓ | ✓ |
| 并才 | huangyueying_mou_bingcai | ✓ | ✓ |
| 理贤 | huangyueying_mou_lixian | ✓ | ✓ |
| 奇才 | huangyueying_qicai | ✓ | ✓ |
| 烈弓 | huangzhong_liegong | ✓ | ✓ |
| 摧锋 | huangzhong_shan_cuifeng | ✓ | ✓ |
| 登难 | huangzhong_shan_dennan | ✓ | ✓ |
| 骑射 | huangzhong_xing_qishe | ✓ | ✓ |
| 势敌 | huangzhong_xing_shidi | ✓ | ✓ |
| 义释 | huangzhong_xing_yishi | ✓ | ✓ |
| 精弓 | huangzu_jinggong | ✓ | ✓ |
| 鸱张 | huangzu_shi_chizhang | ✓ | ✓ |
| 断鞅 | huangzu_shi_duanyang | ✓ | ✓ |
| 骁隽 | huangzu_xiaojun | ✓ | ✓ |
| 谏立 | huanjie_jianli | ✓ | ✓ |
| 清政 | huanjie_qingzheng | ✓ | ✓ |
| 共谋 | huanjie_shi_gongmou | ✓ | ✓ |
| 正朔 | huanjie_shi_zhengshuo | ✓ | ✓ |
| 普济 | huatuo_jie_puji | ✓ | ✓ |
| 青囊 | huatuo_jie_qingnang | ✓ | ✓ |
| 急救 | huatuo_jijiu | ✓ | ✓ |
| 青囊 | huatuo_qingnang | ✓ | ✓ |
| 灭害 | huatuo_sp_miehai | ✓ | ✓ |
| 势斩 | huaxiong_shizhan | ✓ | ✓ |
| 晖云 | huban_huiyun | ✓ | ✓ |
| 传舆 | hulie_chuanyu | ✓ | ✓ |
| 倚投 | hulie_yitou | ✓ | ✓ |
| 竭御 | huojun_jieyu | ✓ | ✓ |
| 伺攻 | huojun_sigong | ✓ | ✓ |
| 继锋 | huoyi_jifeng | ✓ | ✓ |
| 安境 | huzun_anjing | ✓ | ✓ |
| 斩涛 | huzun_zhantao | ✓ | ✓ |
| 盗书 | jianggan_daoshu | ✓ | ✓ |
| 急辩 | jianggan_mou_jibian | ✓ | ✓ |
| 对辩 | jianggan_sp_duibian | ✓ | ✓ |
| 纵横 | jianggan_sp_zongheng | ✓ | ✓ |
| 伪诚 | jianggan_weicheng | ✓ | ✓ |
| 俭衣 | jiangqin_jianyi | ✓ | ✓ |
| 尚义 | jiangqin_shangyi | ✓ | ✓ |
| 尽瘁 | jiangwan_jing_jincui | ✓ | ✓ |
| 生息 | jiangwan_jing_shengxi | ✓ | ✓ |
| 守成 | jiangwan_jing_shoucheng | ✓ | ✓ |
| 挑衅 | jiangwei_jie_tiaoxin | ✓ | ✓ |
| 志继 | jiangwei_jie_zhiji | ✓ | ✓ |
| 困奋 | jiangwei_mou_kunfen | ✓ | ✓ |
| 燃己 | jiangwei_mou_ranji | ✓ | ✓ |
| 逐日 | jiangwei_mou_zhuri | ✓ | ✓ |
| 九伐 | jiangwei_shen_jiufa | ✓ | ✓ |
| 平襄 | jiangwei_shen_pingxiang | ✓ | ✓ |
| 天任 | jiangwei_shen_tianren | ✓ | ✓ |
| 暗计 | jiangwei_sp_anji | ✓ | ✓ |
| 幽复 | jiangwei_sp_youfu | ✓ | ✓ |
| 挑衅 | jiangwei_tiaoxin | ✓ | ✓ |
| 志继 | jiangwei_zhiji | ✓ | ✓ |
| 巧说 | jianyong_qiaoshuo | ✓ | ✓ |
| 乱武 | jiaxu_jie_luanwu | ✓ | ✓ |
| 完杀 | jiaxu_jie_wansha | ✓ | ✓ |
| 帷幕 | jiaxu_jie_weimu | ✓ | ✓ |
| 乱武 | jiaxu_luanwu | ✓ | ✓ |
| 完杀 | jiaxu_sp_wansha | ✓ | ✓ |
| 帷幕 | jiaxu_sp_weimu | ✓ | ✓ |
| 完杀 | jiaxu_wansha | ✓ | ✓ |
| 帷幕 | jiaxu_weimu | ✓ | ✓ |
| 酖毒 | jiping_dandu | ✓ | ✓ |
| 指誓 | jiping_zhishi | ✓ | ✓ |
| 渐营 | jushou_jianying | ✓ | ✓ |
| 渐营 | jushou_jie_jianying | ✓ | ✓ |
| 矢北 | jushou_jie_shibei | ✓ | ✓ |
| 暮往 | jushou_mou_muwang | ✓ | ✓ |
| 佐军 | jushou_mou_zuojun | ✓ | ✓ |
| 矢北 | jushou_shibei | ✓ | ✓ |
| 下书 | kanze_xiashu | ✓ | ✓ |
| 荐降 | kuailiang_jiandjiang | ✓ | ✓ |
| 审时 | kuailiang_shenshi | ✓ | ✓ |
| 化萍 | laiyinger_huaping | ✓ | ✓ |
| ☆沙舞 | laiyinger_shawu | ✓ | ✓ |
| 绡舞 | laiyinger_xiaowu | ✓ | ✓ |
| 共护 | lechen_gonghu | ✓ | ✓ |
| 破锐 | lechen_porui | ✓ | ✓ |
| 催进 | lejiu_cuijin | ✓ | ✓ |
| 当先 | liaohua_dangxian | ✓ | ✓ |
| 伏枥 | liaohua_fuxi | ✓ | ✓ |
| 断津 | lidian_ji_duanjin | ✓ | ✓ |
| 慨公 | lidian_ji_kaigong | ✓ | ✓ |
| 忘隙 | lidian_jie_wangxi | ✓ | ✓ |
| 忘隙 | lidian_wangxi | ✓ | ✓ |
| 恂恂 | lidian_xunxun | ✓ | ✓ |
| 输粮 | lifeng_shuliang | ✓ | ✓ |
| 屯储 | lifeng_tunchu | ✓ | ✓ |
| 凶算 | lijue_guosi_xiongsuan | ✓ | ✓ |
| 焚心 | lingju_fenxin | ✓ | ✓ |
| 竭缘 | lingju_jieyuan | ✓ | ✓ |
| 凝准 | linglie_ningzhun | ✓ | ✓ |
| 狩虎 | linglie_shouhu | ✓ | ✓ |
| 旋风 | lingtong_jie_xuanfeng | ✓ | ✓ |
| 旋风 | lingtong_xuanfeng | ✓ | ✓ |
| 焚城 | liru_fencheng | ✓ | ✓ |
| 绝策 | liru_juece | ✓ | ✓ |
| 灭计 | liru_mieji | ✓ | ✓ |
| 馈珠 | lisu_kuizhu | ✓ | ✓ |
| 推锋 | litong_jie_tuifeng | ✓ | ✓ |
| 推锋 | litong_tuifeng | ✓ | ✓ |
| 流转 | liuba_liuzhuan | ✓ | ✓ |
| 铸币 | liuba_zhubi | ✓ | ✓ |
| 激将 | liubei_jie_jijiang | ✓ | ✓ |
| 仁德 | liubei_jie_rende | ✓ | ✓ |
| 激将 | liubei_jijiang | ✓ | ✓ |
| 仁德 | liubei_rende | ✓ | ✓ |
| 积善 | liubei_shan_jishan | ✓ | ✓ |
| 乘变 | liubei_sp_chengbian | ✓ | ✓ |
| 辖命 | liubian_xiaming | ✓ | ✓ |
| 自守 | liubiao_zishou | ✓ | ✓ |
| 宗室 | liubiao_zongshi | ✓ | ✓ |
| 勤王 | liuchen_qinwang | ✓ | ✓ |
| 战绝 | liuchen_zhanjue | ✓ | ✓ |
| 侵凌 | liufeng_qinling | ✓ | ✓ |
| 怀兵 | liufeng_sp_huaibing | ✓ | ✓ |
| 陷嗣 | liufeng_xiansi | ✓ | ✓ |
| 图兴 | liuhong_tuxing | ✓ | ✓ |
| 鬻爵 | liuhong_yujue | ✓ | ✓ |
| 执笏 | liuhong_zhihu | ✓ | ✓ |
| 纠思 | liujinliupei_jiusi | ✓ | ✓ |
| 契心 | liujinliupei_qixin | ✓ | ✓ |
| 相赴 | liulanzhi_xiangfu | ✓ | ✓ |
| 一心 | liulanzhi_yixin | ✓ | ✓ |
| 酾醉 | liuling_shizui | ✓ | ✓ |
| 啸野 | liuling_xiaoye | ✓ | ✓ |
| 问计 | liuqi_sp_wenji | ✓ | ✓ |
| 屯江 | liuqi_tunjiang | ✓ | ✓ |
| 问计 | liuqi_wenji | ✓ | ✓ |
| 放权 | liushan_jie_fangquan | ✓ | ✓ |
| 若愚 | liushan_jie_ruoyu | ✓ | ✓ |
| 享乐 | liushan_jie_xiangle | ✓ | ✓ |
| 密诏 | liuxie_mizhao | ✓ | ✓ |
| 天命 | liuxie_tianming | ✓ | ✓ |
| 坠庭 | liuxie_zhuiting | ✓ | ✓ |
| 立牧 | liuyan_limu | ✓ | ✓ |
| 通绝 | liuyan_tongjue | ✓ | ✓ |
| 图射 | liuyan_tuyi | ✓ | ✓ |
| 狭局 | liuyao_xiaju | ✓ | ✓ |
| 野破 | liuyao_yepo | ✓ | ✓ |
| 封乡 | liuyong_fengxiang | ✓ | ✓ |
| 诛佞 | liuyong_zhuning | ✓ | ✓ |
| 力激 | liuzan_liji | ✓ | ✓ |
| 据土 | liuzhang_mou_jutu | ✓ | ✓ |
| 仁善 | liuzhang_mou_renshan | ✓ | ✓ |
| 别君 | liwan_biejun | ✓ | ✓ |
| 联对 | liwan_liandui | ✓ | ✓ |
| 督粮 | liyan_duliang | ✓ | ✓ |
| ☆辅汉 | liyan_fuhan | ✓ | ✓ |
| ☆庸肆 | liyan_yongsi | ✓ | ✓ |
| 斗阵 | liyixiejing_douzhen | ✓ | ✓ |
| 泽烈 | lu_zu_zelie | ✓ | ✓ |
| 遗礼 | luji_yili | ✓ | ✓ |
| 整论 | luji_zhenglun | ✓ | ✓ |
| 绝围 | lujing_zu_juewei | ✓ | ✓ |
| 探锋 | lujing_zu_tanfeng | ✓ | ✓ |
| 玄注 | lukai_xuanzhu | ✓ | ✓ |
| 恪守 | lukang_keshou | ✓ | ✓ |
| 筑围 | lukang_shan_zhuwei | ✓ | ✓ |
| 筑围 | lukang_zhuwei | ✓ | ✓ |
| 孤城 | lukang_zu_gucheng | ✓ | ✓ |
| 修备 | lukang_zu_xiubei | ✓ | ✓ |
| 举策 | luotong_mou_juce | ✓ | ✓ |
| 抗明 | luotong_mou_kangming | ✓ | ✓ |
| 带砺 | luoxian_daili | ✓ | ✓ |
| 果毅 | luoxian_sp_guoyi | ✓ | ✓ |
| 缔盟 | lusu_jie_dimeng | ✓ | ✓ |
| 好施 | lusu_jie_haoshi | ✓ | ✓ |
| 定州 | lusu_jing_dingzhou | ✓ | ✓ |
| 榻谟 | lusu_jing_tamo | ✓ | ✓ |
| 智盟 | lusu_jing_zhimeng | ✓ | ✓ |
| 独断 | lusu_mou_duduan | ✓ | ✓ |
| 盟势 | lusu_mou_mengshi | ✓ | ✓ |
| 英略 | lusu_mou_yinglue | ✓ | ✓ |
| 盟谟 | lusu_sp_mengmo | ✓ | ✓ |
| 赈济 | lusu_sp_zhenji | ✓ | ✓ |
| 暗流 | lutan_zu_anliu | ✓ | ✓ |
| 款曲 | lutan_zu_kuqu | ✓ | ✓ |
| 泽烈 | lutan_zu_zelie | ✓ | ✓ |
| 连营 | luxun_jie_lianying | ✓ | ✓ |
| 谦逊 | luxun_jie_qianxun | ✓ | ✓ |
| 连营 | luxun_lianying | ✓ | ✓ |
| 隽谋 | luxun_mou_junmou | ✓ | ✓ |
| 绽炎 | luxun_mou_zhanyan | ✓ | ✓ |
| 待劳 | luxun_shan_dailao | ✓ | ✓ |
| 诱进 | luxun_shan_yujin | ✓ | ✓ |
| 谄谀 | luxun_sp_chanju | ✓ | ✓ |
| 从风 | luxun_sp_congfeng | ✓ | ✓ |
| 藏心 | luyusheng_cangxin | ✓ | ✓ |
| 润微 | luyusheng_runwei | ✓ | ✓ |
| 坚白 | luyusheng_zu_jianbai | ✓ | ✓ |
| 拾昔 | luyusheng_zu_shixi | ✓ | ✓ |
| 克坚 | luzhi_lu_kejian | ✓ | ✓ |
| 溃蟒 | luzhi_lu_kuimang | ✓ | ✓ |
| 清忠 | luzhi_qingzhong | ✓ | ✓ |
| 卫境 | luzhi_weijing | ✓ | ✓ |
| 请君 | lvboshe_qingjun | ✓ | ✓ |
| 设伏 | lvboshe_shefu | ✓ | ✓ |
| 利驭 | lvbu_jie_liyu | ✓ | ✓ |
| 无双 | lvbu_jing_wushuang | ✓ | ✓ |
| 虓雄 | lvbu_jing_xiaoxiong | ✓ | ✓ |
| 战神 | lvbu_jing_zhanshen | ✓ | ✓ |
| 利驭 | lvbu_mou_liyu | ✓ | ✓ |
| 神愤 | lvbu_shen_shenfen | ✓ | ✓ |
| 无谋 | lvbu_shen_wumou | ✓ | ✓ |
| 无前 | lvbu_shen_wuqian | ✓ | ✓ |
| 无双 | lvbu_wushuang | ✓ | ✓ |
| 勤国 | lvdai_qinguo | ✓ | ✓ |
| 典财 | lvfan_diancai | ✓ | ✓ |
| 调度 | lvfan_diaodu | ✓ | ✓ |
| 帼武 | lvlingqi_guowu | ✓ | ✓ |
| ☆神威 | lvlingqi_shenwei | ✓ | ✓ |
| ☆无双 | lvlingqi_wushuang | ✓ | ✓ |
| 妆戎 | lvlingqi_zhuangrong | ✓ | ✓ |
| 博图 | lvmeng_jie_botu | ✓ | ✓ |
| 攻心 | lvmeng_jie_gongxin | ✓ | ✓ |
| 克己 | lvmeng_jie_keji | ✓ | ✓ |
| 勤学 | lvmeng_jie_qinxue | ✓ | ✓ |
| 英博 | lvmeng_mou_yingbo | ✓ | ✓ |
| 博图 | lvmeng_sp_botu | ✓ | ✓ |
| 揭江 | lvmeng_sp_jiejiang | ✓ | ✓ |
| 铁骑 | machao_jie_tieqi | ✓ | ✓ |
| 马术 | machao_mashu | ✓ | ✓ |
| 铁骑 | machao_mou_tieqi | ✓ | ✓ |
| 追命 | machao_shan_zhuiming | ✓ | ✓ |
| 铁骑 | machao_tieqi | ✓ | ✓ |
| 马术 | madai_mashu | ✓ | ✓ |
| 潜袭 | madai_qianxi | ✓ | ✓ |
| 决仇 | madai_xing_juechou | ✓ | ✓ |
| 陇骁 | madai_xing_longxiao | ✓ | ✓ |
| 隐锋 | madai_xing_yinfeng | ✓ | ✓ |
| 巧思 | majun_qiaosi | ✓ | ✓ |
| 应援 | maliang_yingyuan | ✓ | ✓ |
| 辩眉 | malun_bianmei | ✓ | ✓ |
| 营盈 | malun_yingying | ✓ | ✓ |
| 峻刑 | manchong_junxing | ✓ | ✓ |
| 御策 | manchong_yuce | ✓ | ✓ |
| 呈策 | masu_mou_chengce | ✓ | ✓ |
| 心战 | masu_mou_xinzhan | ✓ | ✓ |
| 散谣 | masu_sanyao | ✓ | ✓ |
| 制蛮 | masu_zhiman | ✓ | ✓ |
| 抚蛮 | mazhong_fuman | ✓ | ✓ |
| 苟得 | mengda_goude | ✓ | ✓ |
| 祸首 | menghuo_jie_huoshou | ✓ | ✓ |
| 再起 | menghuo_jie_zaiqi | ✓ | ✓ |
| 击虚 | menghuo_mou_jixu | ✓ | ✓ |
| 再砺 | menghuo_mou_zaili | ✓ | ✓ |
| 叛侵 | menghuo_panqin | ✓ | ✓ |
| 蛮王 | menghuo_sp_manwang | ✓ | ✓ |
| 叛侵 | menghuo_sp_panqin | ✓ | ✓ |
| 火厄 | mifang_huoe | ✓ | ✓ |
| 贪惰 | mifang_tanduo | ✓ | ✓ |
| 资援 | mizhu_ziyuan | ✓ | ✓ |
| 附袭 | mouzhangxiu_fuxi | ✓ | ✓ |
| 豪义 | mouzhangxiu_haoyi | ✓ | ✓ |
| 宵袭 | niufu_xiaoxi | ✓ | ✓ |
| 熊扰 | niufu_xiong_rao | ✓ | ✓ |
| 鞬出 | pangde_jianchu | ✓ | ✓ |
| 鞬出 | pangde_jie_jianchu | ✓ | ✓ |
| 和洽 | pangdegong_heqia | ✓ | ✓ |
| 隐逸 | pangdegong_yinyi | ✓ | ✓ |
| 刚简 | panghong_gangjian | ✓ | ✓ |
| 评骘 | panghong_pingzhi | ✓ | ✓ |
| 愎果 | pangji_biguo | ✓ | ✓ |
| 斗誉 | pangji_douyu | ✓ | ✓ |
| 覆火 | pangtong_jie_fuhuo | ✓ | ✓ |
| 连环 | pangtong_jie_lianhuan | ✓ | ✓ |
| 涅槃 | pangtong_jie_niepan | ✓ | ✓ |
| 连环 | pangtong_lianhuan | ✓ | ✓ |
| 宏策 | pangtong_mou_hongce | ✓ | ✓ |
| 寅谋 | pangtong_mou_yinmou | ✓ | ✓ |
| 凤燎 | pangtong_shen_fengliao | ✓ | ✓ |
| 鹍浴 | pangtong_shen_kunyu | ✓ | ✓ |
| 鸾锁 | pangtong_shen_luansuo | ✓ | ✓ |
| 过论 | pangtong_sp_guolun | ✓ | ✓ |
| 送丧 | pangtong_sp_songsang | ✓ | ✓ |
| 展骥 | pangtong_sp_zhanji | ✓ | ✓ |
| 伏剑 | pangyu_fujian | ✓ | ✓ |
| 感义 | pangyu_ganyi | ✓ | ✓ |
| 公清 | panjun_gongqing | ✓ | ✓ |
| 观微 | panjun_guanwei | ✓ | ✓ |
| 爵制 | peixiu_juezhi | ✓ | ✓ |
| 行图 | peixiu_xingtu | ✓ | ✓ |
| 款塞 | qianzhao_kuansai | ✓ | ✓ |
| 威抚 | qianzhao_weifu | ✓ | ✓ |
| 星卜 | qiaozhou_xingbu | ✓ | ✓ |
| 昊宠 | qinlang_sp_haochong | ✓ | ✓ |
| 矜谨 | qinlang_sp_jinjin | ✓ | ✓ |
| 贤膺 | qinlang_xianying | ✓ | ✓ |
| 谏征 | qinmi_jianzheng | ✓ | ✓ |
| 天辩 | qinmi_tianbian | ✓ | ✓ |
| 邀名 | quancong_yaoming | ✓ | ✓ |
| 泥首 | quhuang_nishou | ✓ | ✓ |
| 切谏 | quhuang_qiejian | ✓ | ✓ |
| 骄恣 | quyi_jiaozi | ✓ | ✓ |
| 狷急 | renwan_juanji | ✓ | ✓ |
| 纫霜 | renwan_renshuang | ✓ | ✓ |
| 同醉 | ruanji_tongzui | ✓ | ✓ |
| 咏怀 | ruanji_yonghuai | ✓ | ✓ |
| 妙弦 | ruanyu_miaoxian | ✓ | ✓ |
| 兴作 | ruanyu_xingzuo | ✓ | ✓ |
| 蒺藜 | shamoke_jili | ✓ | ✓ |
| 狂暴 | shenlvbu_kuangbao | ✓ | ✓ |
| 备战 | shenpei_beizhan | ✓ | ✓ |
| 避乱 | shixie_bili | ✓ | ✓ |
| 礼下 | shixie_lixia | ✓ | ✓ |
| 修文 | shixie_xiuwen | ✓ | ✓ |
| 集军 | shu_zhangliang_jijun | ✓ | ✓ |
| 荐才 | sima_hui_jiancai | ✓ | ✓ |
| 隐士 | sima_hui_yinshi | ✓ | ✓ |
| 去疾 | simalang_quji | ✓ | ✓ |
| 兴化 | simalang_xinghua | ✓ | ✓ |
| 反馈 | simayi_fankui | ✓ | ✓ |
| 鬼才 | simayi_guicai | ✓ | ✓ |
| 藏器 | simayi_jing_cangqi | ✓ | ✓ |
| 鬼才 | simayi_jing_guicai | ✓ | ✓ |
| 矫诏 | simayi_jing_jiaozhao | ✓ | ✓ |
| 放逐 | simayi_shen_fangzhu | ✓ | ✓ |
| 鬼才 | simayi_shen_guicai | ✓ | ✓ |
| 极略 | simayi_shen_jilue | ✓ | ✓ |
| 集智 | simayi_shen_jizhi | ✓ | ✓ |
| 连破 | simayi_shen_lianpo | ✓ | ✓ |
| 完杀 | simayi_shen_wansha | ✓ | ✓ |
| 制衡 | simayi_shen_zhiheng | ✓ | ✓ |
| 伏枭 | simayi_sp_fuxiao | ✓ | ✓ |
| 蓄逆 | simayi_sp_xuying | ✓ | ✓ |
| 荡异 | simazhao_dangyi | ✓ | ✓ |
| 谦吞 | simazhao_qiantun | ✓ | ✓ |
| 威肆 | simazhao_weisi | ✓ | ✓ |
| 挟征 | simazhao_xiezheng | ✓ | ✓ |
| 昭凶 | simazhao_zhaoxiong | ✓ | ✓ |
| 良助 | sp_sunshangxiang_liangzhu | ✓ | ✓ |
| 魂姿 | sunce_hunzi | ✓ | ✓ |
| 激昂 | sunce_jiang | ✓ | ✓ |
| 魂姿 | sunce_jie_hunzi | ✓ | ✓ |
| 激昂 | sunce_jie_jiang | ✓ | ✓ |
| 立军 | sunce_jie_lijun | ✓ | ✓ |
| 立军 | sunce_lijun | ✓ | ✓ |
| 戮连 | sunchen_shi_lulian | ✓ | ✓ |
| 逆固 | sunchen_shi_nigu | ✓ | ✓ |
| 自固 | sunchen_zigu | ✓ | ✓ |
| 作威 | sunchen_zuowei | ✓ | ✓ |
| 匡弼 | sundeng_jie_kuangbi | ✓ | ✓ |
| 破虏 | sunjian_polu | ✓ | ✓ |
| 绝烈 | sunjian_shan_juelie | ✓ | ✓ |
| 平讨 | sunjian_shan_pingtao | ✓ | ✓ |
| 武烈 | sunjian_wulie | ✓ | ✓ |
| 英魂 | sunjian_yinghun | ✓ | ✓ |
| 掣政 | sunliang_jie_chezheng | ✓ | ✓ |
| 溃诛 | sunliang_jie_kuizhu | ✓ | ✓ |
| 骄矜 | sunluban_jie_jiaojin | ✓ | ✓ |
| 谮毁 | sunluban_jie_zengling | ✓ | ✓ |
| 长袖 | sunluban_sp_changxiu | ✓ | ✓ |
| 党伐 | sunluban_sp_dangfa | ✓ | ✓ |
| 魅步 | sunluyu_meibu | ✓ | ✓ |
| 穆穆 | sunluyu_mumu | ✓ | ✓ |
| 魅步 | sunluyu_sp_meibu | ✓ | ✓ |
| 穆穆 | sunluyu_sp_mumu | ✓ | ✓ |
| ☆止息 | sunluyu_sp_zhixi | ✓ | ✓ |
| 谦雅 | sunqian_jie_qianya | ✓ | ✓ |
| 说盟 | sunqian_jie_shuomeng | ✓ | ✓ |
| 谦雅 | sunqian_qianya | ✓ | ✓ |
| 说盟 | sunqian_shuomeng | ✓ | ✓ |
| 任能 | sunquan_jing_renneng | ✓ | ✓ |
| 制衡 | sunquan_jing_zhiheng | ✓ | ✓ |
| 任能 | sunquan_renneng | ✓ | ✓ |
| 持纲 | sunquan_shen_chigang | ✓ | ✓ |
| 帝力 | sunquan_shen_dianli | ✓ | ✓ |
| 权道 | sunquan_shen_quandao | ✓ | ✓ |
| 圣质 | sunquan_shen_shengzhi | ✓ | ✓ |
| 驭衡 | sunquan_shen_yuheng | ✓ | ✓ |
| 任能 | sunquan_sp_renneng | ✓ | ✓ |
| 制衡 | sunquan_sp_zhiheng | ✓ | ✓ |
| 承帆 | sunquan_zhi_chengfan | ✓ | ✓ |
| 镇舷 | sunquan_zhi_zhenxian | ✓ | ✓ |
| 制衡 | sunquan_zhiheng | ✓ | ✓ |
| 结姻 | sunshangxiang_jie_jieyin | ✓ | ✓ |
| 枭姬 | sunshangxiang_jie_xiaoji | ✓ | ✓ |
| 结姻 | sunshangxiang_jieyin | ✓ | ✓ |
| 枭姬 | sunshangxiang_xiaoji | ✓ | ✓ |
| 闺忌 | sunshangxiang_xing_guiji | ✓ | ✓ |
| 骄豪 | sunshangxiang_xing_jiaohao | ✓ | ✓ |
| 弼政 | sunshao_bizheng | ✓ | ✓ |
| 佚典 | sunshao_yidian | ✓ | ✓ |
| 诏缚 | sunxiu_jie_zhaofu | ✓ | ✓ |
| 兴学 | sunxiu_xingxue | ✓ | ✓ |
| 宴诛 | sunxiu_yanzhu | ✓ | ✓ |
| 魂姿 | sunyi_hunzi | ✓ | ✓ |
| 激峭 | sunyi_jiqiao | ✓ | ✓ |
| 凶疑 | sunyi_xiongyi | ✓ | ✓ |
| 勤慎 | sunziliufang_qinshen | ✓ | ✓ |
| 伪谠 | sunziliufang_weidang | ✓ | ✓ |
| 乱战 | tadun_luanzhan | ✓ | ✓ |
| 酣战 | taishici_hanzhan | ✓ | ✓ |
| 饮战 | taishici_sp_yinzhan | ✓ | ✓ |
| 振锋 | taishici_sp_zhenfeng | ✓ | ✓ |
| 天义 | taishici_tianyi | ✓ | ✓ |
| 泄机 | tangzhou_xieji | ✓ | ✓ |
| 揖让 | taoqian_yirang | ✓ | ✓ |
| 义襄 | taoqian_yixiang | ✓ | ✓ |
| 招祸 | taoqian_zhaohe | ✓ | ✓ |
| 善刀 | tianchou_shandao | ✓ | ✓ |
| 刚谏 | tianfeng_gangjian | ✓ | ✓ |
| 效竭 | tianfeng_mou_xiaojie | ✓ | ✓ |
| 执谏 | tianfeng_mou_zhijian | ✓ | ✓ |
| 刚鲠 | tianfeng_shi_ganggeng | ✓ | ✓ |
| 死谏 | tianfeng_shi_sijian | ✓ | ✓ |
| ☆挑衅 | tiaoxin | ✓ | ✓ |
| 炴营 | wangbi_yingying | ✓ | ✓ |
| 指逆 | wangbi_zhini | ✓ | ✓ |
| 登楼 | wangcan_denglou | ✓ | ✓ |
| 七哀 | wangcan_qiai | ✓ | ✓ |
| 散文 | wangcan_sanwen | ✓ | ✓ |
| 开济 | wangchang_zu_kaiji | ✓ | ✓ |
| 中流 | wangchang_zu_zhongliu | ✓ | ✓ |
| 岸然 | wangchen_zu_anran | ✓ | ✓ |
| 告变 | wangchen_zu_gaobian | ✓ | ✓ |
| 谬焰 | wangguan_miaoyan | ✓ | ✓ |
| 见机 | wangguang_zu_jianji | ✓ | ✓ |
| 离论 | wangguang_zu_lilun | ✓ | ✓ |
| 沉雅 | wanghun_zu_chenya | ✓ | ✓ |
| 抚循 | wanghun_zu_fuxun | ✓ | ✓ |
| 进趋 | wangji_jie_jinqu | ✓ | ✓ |
| 奇制 | wangji_jie_qizhi | ✓ | ✓ |
| 进趋 | wangji_jinqu | ✓ | ✓ |
| 奇制 | wangji_qizhi | ✓ | ✓ |
| 乘流 | wangjun_shan_chengliu | ✓ | ✓ |
| 秘备 | wangling_mibei | ✓ | ✓ |
| 驳龙 | wangling_zu_bolong | ✓ | ✓ |
| 简远 | wanglun_zu_jianyuan | ✓ | ✓ |
| 求心 | wanglun_zu_qiuxin | ✓ | ✓ |
| 弹雀 | wangmingshan_zu_dianque | ✓ | ✓ |
| 剩墨 | wangmingshan_zu_shengmo | ✓ | ✓ |
| 中流 | wangmingshan_zu_zhongliu | ✓ | ✓ |
| 兵略 | wangping_binglue | ✓ | ✓ |
| 飞军 | wangping_feijun | ✓ | ✓ |
| 丰姿 | wangrong_fengzi | ✓ | ✓ |
| 赋颂 | wangrong_fusong | ✓ | ✓ |
| 吉占 | wangrong_jizhan | ✓ | ✓ |
| 秘计 | wangyi_jie_miji | ✓ | ✓ |
| 贞烈 | wangyi_jie_zhenlie | ✓ | ✓ |
| 秘计 | wangyi_miji | ✓ | ✓ |
| 贞烈 | wangyi_zhenlie | ✓ | ✓ |
| 率俭 | wangyuanji_shuaijian | ✓ | ✓ |
| 剑道 | wangyue_jiandao | ✓ | ✓ |
| 试锋 | wangyue_shifeng | ✓ | ✓ |
| 解悬 | wangyun_zu_jiexuan | ✓ | ✓ |
| 铭戒 | wangyun_zu_mingjie | ✓ | ✓ |
| 兴汉 | wanniangongzhu_xinghan | ✓ | ✓ |
| 枕戈 | wanniangongzhu_zhenge | ✓ | ✓ |
| 惑众 | weifeng_huozhong | ✓ | ✓ |
| 蛀国 | weifeng_zhuguo | ✓ | ✓ |
| 神品 | weiguan_shenpin | ✓ | ✓ |
| 忠允 | weiguan_zhongyun | ✓ | ✓ |
| 狂骨 | weiyan_kuanggu | ✓ | ✓ |
| 奇谋 | weiyan_qimou | ✓ | ✓ |
| 孤厉 | weiyan_shi_guli | ✓ | ✓ |
| 壮誓 | weiyan_shi_zhuangshi | ✓ | ✓ |
| 烈节 | weizi_liejie | ✓ | ✓ |
| 援资 | weizi_yuanzi | ✓ | ✓ |
| 连战 | wenchou_xing_lianzhan | ✓ | ✓ |
| 威名 | wenchou_xing_weiming | ✓ | ✓ |
| 庇部 | wenpin_sp_bibu | ✓ | ✓ |
| 金汤 | wenpin_sp_jintang | ✓ | ✓ |
| 守御 | wenpin_yushou | ✓ | ✓ |
| 镇卫 | wenpin_zhenwei | ✓ | ✓ |
| 彗企 | wenqin_huiqi | ✓ | ✓ |
| 偕举 | wenqin_xieju | ✓ | ✓ |
| 却敌 | wenyang_quedi | ✓ | ✓ |
| 覆阵 | wenyang_sp_fuzhen | ✓ | ✓ |
| 椎锋 | wenyang_zhuifeng | ✓ | ✓ |
| 火计 | wolong_huoji | ✓ | ✓ |
| 八阵 | wolong_jie_bazhen | ✓ | ✓ |
| 藏拙 | wolong_jie_cangzhuo | ✓ | ✓ |
| 火计 | wolong_jie_huoji | ✓ | ✓ |
| 看破 | wolong_jie_kanpo | ✓ | ✓ |
| 斩钉 | wuban_zu_zhanding | ✓ | ✓ |
| 绝忾 | wufu_juekai | ✓ | ✓ |
| 忠锷 | wufu_zhonge | ✓ | ✓ |
| 补益 | wuguotai_jie_buyi | ✓ | ✓ |
| 甘露 | wuguotai_jie_ganlu | ✓ | ✓ |
| 合击 | wujing_heji | ✓ | ✓ |
| 联诛 | wukuang_lianzhu | ✓ | ✓ |
| 悍勇 | wutugu_hanyong | ✓ | ✓ |
| 燃殇 | wutugu_ranshang | ✓ | ✓ |
| 移荣 | wuxian_zu_yirong | ✓ | ✓ |
| 澜疆 | wuyan_lanjiang | ✓ | ✓ |
| 奔袭 | wuyi_benxi | ✓ | ✓ |
| 识变 | wuyi_shibian | ✓ | ✓ |
| 毁驾 | xiahouba_huijia | ✓ | ✓ |
| 托心 | xiahouba_tuoxin | ✓ | ✓ |
| 刚烈 | xiahoudun_ganglie | ✓ | ✓ |
| 刚烈 | xiahoudun_jing_ganglie | ✓ | ✓ |
| 刚烈 | xiahoudun_mou_ganglie | ✓ | ✓ |
| 清俭 | xiahoudun_mou_qingjian | ✓ | ✓ |
| 清俭 | xiahoudun_qingjian | ✓ | ✓ |
| 识度 | xiahouhui_shidu | ✓ | ✓ |
| 宜室 | xiahouhui_yishi | ✓ | ✓ |
| 追德 | xiahouhui_zhuide | ✓ | ✓ |
| 裂胆 | xiahoujie_liedan | ✓ | ✓ |
| 壮胆 | xiahoujie_zhuangdan | ✓ | ✓ |
| 奋剑 | xiahourong_fenjian | ✓ | ✓ |
| 问锋 | xiahoushang_wenfeng | ✓ | ✓ |
| 樵拾 | xiahoushi_qiaoshi | ✓ | ✓ |
| 燕语 | xiahoushi_yanyu | ✓ | ✓ |
| 神速 | xiahouyuan_jie_shensu | ✓ | ✓ |
| 设变 | xiahouyuan_shebian | ✓ | ✓ |
| 神速 | xiahouyuan_shensu | ✓ | ✓ |
| 整辎 | xiahouyuan_zhengzi | ✓ | ✓ |
| 维律 | xiangchong_weilv | ✓ | ✓ |
| 红颜 | xiaoqiao_hongyan | ✓ | ✓ |
| 红颜 | xiaoqiao_jie_hongyan | ✓ | ✓ |
| 天香 | xiaoqiao_jie_tianxiang | ✓ | ✓ |
| 天香 | xiaoqiao_tianxiang | ✓ | ✓ |
| 锦帆 | xingganning_jinfan | ✓ | ✓ |
| 射却 | xingganning_sheque | ✓ | ✓ |
| 才鉴 | xinxianying_caijian | ✓ | ✓ |
| 诫节 | xinxianying_jieji | ✓ | ✓ |
| 耽意 | xizheng_danyi | ✓ | ✓ |
| 文灿 | xizheng_wenkan | ✓ | ✓ |
| 筹策 | xizhicai_chouce | ✓ | ✓ |
| 金烬 | xizhicai_mou_jinjin | ✓ | ✓ |
| 薪传 | xizhicai_mou_xinchuan | ✓ | ✓ |
| 天妒 | xizhicai_tiandu | ✓ | ✓ |
| 先辅 | xizhicai_xianfu | ✓ | ✓ |
| 裸衣 | xuchu_jie_luoyi | ✓ | ✓ |
| 暗织 | xuelingyun_anzhi | ✓ | ✓ |
| 巧织 | xuelingyun_sp_qiaozhi | ✓ | ✓ |
| 思泣 | xuelingyun_sp_siqi | ✓ | ✓ |
| 霞泪 | xuelingyun_xialei | ✓ | ✓ |
| 诫训 | xuezong_jiexun | ✓ | ✓ |
| 动刚 | xufuren_donggang | ✓ | ✓ |
| 至柔 | xufuren_zhiro | ✓ | ✓ |
| 断粮 | xuhuang_duanliang | ✓ | ✓ |
| 断粮 | xuhuang_jie_duanliang | ✓ | ✓ |
| 长驱 | xuhuang_sp_changqu | ✓ | ✓ |
| 治严 | xuhuang_xing_zhiyan | ✓ | ✓ |
| 博名 | xujing_boming | ✓ | ✓ |
| 恶荐 | xujing_ejian | ✓ | ✓ |
| 才瑕 | xujing_sp_caixia | ✓ | ✓ |
| 赏誉 | xujing_sp_shangyu | ✓ | ✓ |
| 舌耕 | xumu_shegeng | ✓ | ✓ |
| 嚣獚 | xumu_xiaohuang | ✓ | ✓ |
| ☆严教 | xumu_yanjiao | ✓ | ✓ |
| 蹈节 | xuncai_zu_daojie | ✓ | ✓ |
| 烈誓 | xuncai_zu_lieshi | ✓ | ✓ |
| 蹈节 | xuncan_zu_daojie | ✓ | ✓ |
| 分钗 | xuncan_zu_fenchai | ✓ | ✓ |
| 熨身 | xuncan_zu_fushen | ✓ | ✓ |
| 伤神 | xuncan_zu_shangshen | ✓ | ✓ |
| 蹈节 | xunchen_zu_daojie | ✓ | ✓ |
| 蹈节 | xunguan_zu_daojie | ✓ | ✓ |
| 遁迹 | xunguan_zu_dunji | ✓ | ✓ |
| 云影 | xunguan_zu_yunying | ✓ | ✓ |
| 蹈节 | xunshi_zu_daojie | ✓ | ✓ |
| 清绝 | xunshi_zu_qingjue | ✓ | ✓ |
| 萦香 | xunshi_zu_yingxiang | ✓ | ✓ |
| 八龙 | xunshu_zu_balong | ✓ | ✓ |
| 蹈节 | xunshu_zu_daojie | ✓ | ✓ |
| 神君 | xunshu_zu_shenjun | ✓ | ✓ |
| 佯疾 | xunshuang_zu_banji | ✓ | ✓ |
| 耽道 | xunshuang_zu_dandao | ✓ | ✓ |
| 蹈节 | xunshuang_zu_daojie | ✓ | ✓ |
| 清励 | xunshuang_zu_qingli | ✓ | ✓ |
| 博洽 | xunxu_boqia | ✓ | ✓ |
| 笛音 | xunxu_diyin | ✓ | ✓ |
| 智愚 | xunyou_jie_zhiyu | ✓ | ✓ |
| 奇策 | xunyou_qice | ✓ | ✓ |
| 智愚 | xunyou_zhiyu | ✓ | ✓ |
| 百出 | xunyou_zu_baichu | ✓ | ✓ |
| 蹈节 | xunyou_zu_daojie | ✓ | ✓ |
| 奇策 | xunyou_zu_qice | ✓ | ✓ |
| 节命 | xunyu_jieming | ✓ | ✓ |
| 驱虎 | xunyu_quhu | ✓ | ✓ |
| 迴策 | xunyu_sp_huice | ✓ | ✓ |
| 蹈节 | xunyu_zu_daojie | ✓ | ✓ |
| 定安 | xunyu_zu_dingan | ✓ | ✓ |
| 抚宁 | xunyu_zu_funing | ✓ | ✓ |
| 评鉴 | xushao_jie_pingjian | ✓ | ✓ |
| 盈门 | xushao_jie_yingmen | ✓ | ✓ |
| 评荐 | xushao_pingjian | ✓ | ✓ |
| 破军 | xusheng_pojun | ✓ | ✓ |
| 伏诛 | xushi_fuzhu | ✓ | ✓ |
| 问卦 | xushi_wengua | ✓ | ✓ |
| 荐言 | xushu_jianyan | ✓ | ✓ |
| 诛害 | xushu_zhuhai | ✓ | ✓ |
| 赋绘 | xuwen_fuhui | ✓ | ✓ |
| 摹画 | xuwen_mohua | ✓ | ✓ |
| 愍善 | xuxin_minshan | ✓ | ✓ |
| 育贤 | xuxin_yuxian | ✓ | ✓ |
| 成略 | xuyou_chenglue | ✓ | ✓ |
| 谟猷 | xuyou_mou_mouyou | ✓ | ✓ |
| 恃傲 | xuyou_mou_shiao | ✓ | ✓ |
| 恃才 | xuyou_shicai | ✓ | ✓ |
| 烬灭 | xuyou_sp_jinmie | ✓ | ✓ |
| 离叛 | xuyou_sp_lipan | ✓ | ✓ |
| 轻袭 | xuyou_sp_qingxi | ✓ | ✓ |
| 寄篱 | yanbaihu_jili | ✓ | ✓ |
| 雉盗 | yanbaihu_zhidao | ✓ | ✓ |
| 保城 | yanfuren_baocheng | ✓ | ✓ |
| 长醉 | yanfuren_changzui | ✓ | ✓ |
| 谗逆 | yanfuren_sp_channi | ✓ | ✓ |
| 匿伏 | yanfuren_sp_nifu | ✓ | ✓ |
| 去惑 | yang_zu_quhuo | ✓ | ✓ |
| 间难 | yangbiao_zu_jiannan | ✓ | ✓ |
| 去惑 | yangbiao_zu_quhuo | ✓ | ✓ |
| 义叱 | yangbiao_zu_yichi | ✓ | ✓ |
| 谏直 | yangci_zu_jiandzhi | ✓ | ✓ |
| 切议 | yangci_zu_qieyi | ✓ | ✓ |
| 去惑 | yangci_zu_quhuo | ✓ | ✓ |
| 歧抉 | yangfeng_mou_qijue | ✓ | ✓ |
| 挟势 | yangfeng_mou_xieshi | ✓ | ✓ |
| 逐波 | yangfeng_mou_zhuobo | ✓ | ✓ |
| 威命 | yangfeng_weiming | ✓ | ✓ |
| 血途 | yangfeng_xuetu | ✓ | ✓ |
| 崇信 | yanghu_chongxin | ✓ | ✓ |
| 卫戍 | yanghu_weishu | ✓ | ✓ |
| 弘仪 | yanghuiyu_hongyi | ✓ | ✓ |
| 劝封 | yanghuiyu_quanfeng | ✓ | ✓ |
| 扫奸 | yangqiu_saojian | ✓ | ✓ |
| 暝眩 | yangwan_mou_mingxuan | ✓ | ✓ |
| 陷仇 | yangwan_mou_xianchou | ✓ | ✓ |
| 诱言 | yangwan_youyan | ✓ | ✓ |
| 追还 | yangwan_zhuihuan | ✓ | ✓ |
| 啖酪 | yangxiu_danlao | ✓ | ✓ |
| 鸡肋 | yangxiu_jilei | ✓ | ✓ |
| 高视 | yangxiu_zu_gaoshi | ✓ | ✓ |
| 捷悟 | yangxiu_zu_jiewu | ✓ | ✓ |
| 娴婉 | yangyan_xianwan | ✓ | ✓ |
| 选备 | yangyan_xuanbei | ✓ | ✓ |
| 定措 | yangyi_dingcuo | ✓ | ✓ |
| 狷狭 | yangyi_xiaan | ✓ | ✓ |
| 怀霜 | yangzhi_huaishuang | ✓ | ✓ |
| 婉嫕 | yangzhi_wanyi | ✓ | ✓ |
| 苦渡 | yangzhong_zu_kudu | ✓ | ✓ |
| 潮汐 | yanjun_chaoxi | ✓ | ✓ |
| 观潮 | yanjun_guanchao | ✓ | ✓ |
| 双雄 | yanliang_shuangxiong | ✓ | ✓ |
| 促狭 | yanliang_xing_cuxia | ✓ | ✓ |
| 骁决 | yanliang_xing_xiaojue | ✓ | ✓ |
| 仇讨 | yanrou_choutao | ✓ | ✓ |
| 襄戌 | yanrou_xiangxu | ✓ | ✓ |
| 拒战 | yanyan_jie_juzhan | ✓ | ✓ |
| 拒战 | yanyan_juzhan | ✓ | ✓ |
| 厉名 | yuanhuan_liming | ✓ | ✓ |
| 取书 | yuanhuan_qushu | ✓ | ✓ |
| 乱击 | yuanshao_jie_luanji | ✓ | ✓ |
| 血裔 | yuanshao_jie_xueyi | ✓ | ✓ |
| 矜名 | yuanshu_mou_jinming | ✓ | ✓ |
| 伪帝 | yuanshu_mou_weidi | ✓ | ✓ |
| 枭噬 | yuanshu_mou_xiaoshi | ✓ | ✓ |
| 骁果 | yuejin_jie_xiaoguo | ✓ | ✓ |
| 骁果 | yuejin_xiaoguo | ✓ | ✓ |
| 直言 | yufan_jie_zhiyan | ✓ | ✓ |
| 纵玄 | yufan_jie_zongxuan | ✓ | ✓ |
| 直言 | yufan_zhiyan | ✓ | ✓ |
| 纵玄 | yufan_zongxuan | ✓ | ✓ |
| 毅重 | yujin_jie_yizhong | ✓ | ✓ |
| 镇军 | yujin_jie_zhenjun | ✓ | ✓ |
| 节钺 | yujin_mou_jieyue | ✓ | ✓ |
| 狭援 | yujin_mou_xiayuan | ✓ | ✓ |
| 厉行 | yujin_sp_lixing | ✓ | ✓ |
| 贪生 | yujin_sp_tansheng | ✓ | ✓ |
| 积粟 | zaozhi_jisu | ✓ | ✓ |
| 残肆 | zerong_cansi | ✓ | ✓ |
| 佛宗 | zerong_fozong | ✓ | ✓ |
| 授符 | zhangbao_shoufu | ✓ | ✓ |
| 咒缚 | zhangbao_zhoufu | ✓ | ✓ |
| 惩凶 | zhangbu_chengxiong | ✓ | ✓ |
| 妄专 | zhangbu_wangzhuan | ✓ | ✓ |
| 省身 | zhangchangpu_shenshen | ✓ | ✓ |
| 严教 | zhangchangpu_yanjiao | ✓ | ✓ |
| 翦灭 | zhangchunhua_jianmie | ✓ | ✓ |
| 绝情 | zhangchunhua_jueqing | ✓ | ✓ |
| 伤逝 | zhangchunhua_shangshi | ✓ | ✓ |
| 绝情 | zhangchunhua_sp_jueqing | ✓ | ✓ |
| 咆哮 | zhangfei_jie_paoxiao | ✓ | ✓ |
| 咆哮 | zhangfei_mou_paoxiao | ✓ | ✓ |
| 协击 | zhangfei_mou_xieji | ✓ | ✓ |
| 咆哮 | zhangfei_paoxiao | ✓ | ✓ |
| 暴喝 | zhangfei_sp_baohe | ✓ | ✓ |
| 虚势 | zhangfei_sp_xushi | ✓ | ✓ |
| 替身 | zhangfei_tishen | ✓ | ✓ |
| 巧变 | zhanghe_jie_qiaobian | ✓ | ✓ |
| 穷途 | zhanghe_shan_qiongtu | ✓ | ✓ |
| 先著 | zhanghe_shan_xianzhu | ✓ | ✓ |
| 周旋 | zhanghe_sp_zhouxuan | ✓ | ✓ |
| 知略 | zhanghe_xing_zhilue | ✓ | ✓ |
| 摧坚 | zhanghu_cuijian | ✓ | ✓ |
| 同援 | zhanghu_tongyuan | ✓ | ✓ |
| 弼昏 | zhanghua_bihun | ✓ | ✓ |
| 穿屋 | zhanghua_chuanwu | ✓ | ✓ |
| 剑合 | zhanghua_jianhe | ✓ | ✓ |
| 鬼道 | zhangjiao_guidao | ✓ | ✓ |
| 鬼道 | zhangjiao_jie_guidao | ✓ | ✓ |
| 黄天 | zhangjiao_jie_huangtian | ✓ | ✓ |
| 雷击 | zhangjiao_jie_leiji | ✓ | ✓ |
| 雷击 | zhangjiao_leiji | ✓ | ✓ |
| 相濡 | zhangjiao_shan_xiangru | ✓ | ✓ |
| 天启 | zhangjiao_zhi_tianqi | ✓ | ✓ |
| 众信 | zhangjiao_zhi_zhongxin | ✓ | ✓ |
| 方统 | zhangliang_fangtong | ✓ | ✓ |
| 集军 | zhangliang_jijun | ✓ | ✓ |
| 突袭 | zhangliao_jie_tuxi | ✓ | ✓ |
| 登锋 | zhangliao_mou_dengfeng | ✓ | ✓ |
| 突袭 | zhangliao_mou_tuxi | ✓ | ✓ |
| 突围 | zhangliao_shan_tuwei | ✓ | ✓ |
| 整兵 | zhangliao_shan_zhengbing | ✓ | ✓ |
| 猝袭 | zhangliao_shen_cuxi | ✓ | ✓ |
| 夺锐 | zhangliao_shen_duorui | ✓ | ✓ |
| 突袭 | zhangliao_tuxi | ✓ | ✓ |
| 威风 | zhangliao_xing_weifeng | ✓ | ✓ |
| 掠城 | zhangmancheng_luecheng | ✓ | ✓ |
| 螽集 | zhangmancheng_zhongji | ✓ | ✓ |
| 捐往 | zhangni_juanwang | ✓ | ✓ |
| 赂存 | zhangrang_mou_lucun | ✓ | ✓ |
| 蜕生 | zhangrang_mou_tuisheng | ✓ | ✓ |
| 滔乱 | zhangrang_taoluan | ✓ | ✓ |
| 蠹害 | zhangrang_xing_duhai | ✓ | ✓ |
| 令色 | zhangrang_xing_lingse | ✓ | ✓ |
| 穿心 | zhangren_chuanxin | ✓ | ✓ |
| 伏匿 | zhangren_funi | ✓ | ✓ |
| 强识 | zhangsong_qiangshi | ✓ | ✓ |
| 献图 | zhangsong_xiantu | ✓ | ✓ |
| 诳城 | zhangte_kuangcheng | ✓ | ✓ |
| 量资 | zhangte_liangzi | ✓ | ✓ |
| 缮垣 | zhangte_shanyuan | ✓ | ✓ |
| 枪舞 | zhangxingcai_qiangwu | ✓ | ✓ |
| 从谏 | zhangxiu_congjian | ✓ | ✓ |
| 雄乱 | zhangxiu_xiongluan | ✓ | ✓ |
| 奢葬 | zhangxuan_shezang | ✓ | ✓ |
| 同礼 | zhangxuan_tongli | ✓ | ✓ |
| 鏖刃 | zhangyi_aoren | ✓ | ✓ |
| 暮锐 | zhangyi_murui | ✓ | ✓ |
| 亢锐 | zhangyi_sp_kangrui | ✓ | ✓ |
| 命定 | zhangyu_mingding | ✓ | ✓ |
| 相谶 | zhangyu_xiangchen | ✓ | ✓ |
| 固政 | zhangzhao_guzheng | ✓ | ✓ |
| 直谏 | zhangzhao_zhijian | ✓ | ✓ |
| 笔心 | zhangzhi_bixin | ✓ | ✓ |
| 洗墨 | zhangzhi_ximuo | ✓ | ✓ |
| 秉纪 | zhaoyan_sp_bingji | ✓ | ✓ |
| 抚宁 | zhaoyan_sp_funing | ✓ | ✓ |
| 同协 | zhaoyan_tongxie | ✓ | ✓ |
| 竭战 | zhaoyun_jie_jiezhan | ✓ | ✓ |
| 龙烬 | zhaoyun_jie_longjin | ✓ | ✓ |
| 龙胆 | zhaoyun_longdan | ✓ | ✓ |
| 积著 | zhaoyun_mou_jizhu | ✓ | ✓ |
| 龙胆 | zhaoyun_mou_longdan | ✓ | ✓ |
| 龙临 | zhaoyun_shan_longlin | ✓ | ✓ |
| 镇胆 | zhaoyun_shan_zhendan | ✓ | ✓ |
| 龙魂 | zhaoyun_shen_longhun | ✓ | ✓ |
| 振翼 | zhaoyun_shi_zhenyi | ✓ | ✓ |
| 冲阵 | zhaoyun_sp_chongzhen | ✓ | ✓ |
| 诈夺 | zhaoyun_zhaduo | ✓ | ✓ |
| 辟田 | zhenghun_pitian | ✓ | ✓ |
| 强峙 | zhenghun_qiangzhi | ✓ | ✓ |
| 洛神 | zhenji_jie_luoshen | ✓ | ✓ |
| 洛神 | zhenji_luoshen | ✓ | ✓ |
| 倾国 | zhenji_qingguo | ✓ | ✓ |
| 称贤 | zhenji_shan_chengxian | ✓ | ✓ |
| 排异 | zhonghui_paiyi | ✓ | ✓ |
| 权计 | zhonghui_quanji | ✓ | ✓ |
| 自立 | zhonghui_zili | ✓ | ✓ |
| 挟术 | zhonghui_zu_xieshu | ✓ | ✓ |
| 迂志 | zhonghui_zu_yuzhi | ✓ | ✓ |
| 博览 | zhongyan_bolan | ✓ | ✓ |
| 保族 | zhongyan_zu_baozu | ✓ | ✓ |
| 观骨 | zhongyan_zu_guangu | ✓ | ✓ |
| 啸咏 | zhongyan_zu_xiaoyong | ✓ | ✓ |
| 活墨 | zhongyao_sp_huomo | ✓ | ✓ |
| 佐定 | zhongyao_sp_zuoding | ✓ | ✓ |
| 承启 | zhongyao_zu_chengqi | ✓ | ✓ |
| 诫厉 | zhongyao_zu_jieli | ✓ | ✓ |
| 智对 | zhongyu_zhidui | ✓ | ✓ |
| 保族 | zhongyu_zu_baozu | ✓ | ✓ |
| 惶汗 | zhongyu_zu_huanghan | ✓ | ✓ |
| 捷谏 | zhongyu_zu_jiejian | ✓ | ✓ |
| 十计 | zhoubuyi_shiji | ✓ | ✓ |
| 四论 | zhoubuyi_silun | ✓ | ✓ |
| 忠勇 | zhoucang_jie_zhongyong | ✓ | ✓ |
| 忠勇 | zhoucang_zhongyong | ✓ | ✓ |
| 义烈 | zhouchu_yilie | ✓ | ✓ |
| 断发 | zhoufang_duanfa | ✓ | ✓ |
| 诱敌 | zhoufang_youdi | ✓ | ✓ |
| 箜声 | zhoufei_kongsheng | ✓ | ✓ |
| 奋激 | zhoutai_fenji | ✓ | ✓ |
| 反间 | zhouyu_fanjian | ✓ | ✓ |
| 反间 | zhouyu_jie_fanjian | ✓ | ✓ |
| 英姿 | zhouyu_jie_yingzi | ✓ | ✓ |
| 顾曲 | zhouyu_mou_guqu | ✓ | ✓ |
| 醉锋 | zhouyu_mou_zuifeng | ✓ | ✓ |
| 劫火 | zhouyu_shan_jiehuo | ✓ | ✓ |
| 灭虢 | zhouyu_shan_mieguo | ✓ | ✓ |
| 香饵 | zhouyu_shan_xianger | ✓ | ✓ |
| 英姿 | zhouyu_yingzi | ✓ | ✓ |
| 纷势 | zhuge_zu_fenshi | ✓ | ✓ |
| 崩坏 | zhugedan_benghuai | ✓ | ✓ |
| 功獒 | zhugedan_gongao | ✓ | ✓ |
| 举义 | zhugedan_juyi | ✓ | ✓ |
| 威重 | zhugedan_weizhong | ✓ | ✓ |
| 抚驭 | zhugedan_zu_fuyu | ✓ | ✓ |
| 矫节 | zhugedan_zu_jiaojie | ✓ | ✓ |
| 祈禳 | zhugeguo_qirang | ✓ | ✓ |
| 羽化 | zhugeguo_yuhua | ✓ | ✓ |
| 扶摇 | zhugeguo_zu_fuyao | ✓ | ✓ |
| 弘援 | zhugejin_hongyuan | ✓ | ✓ |
| 缓释 | zhugejin_huanshi | ✓ | ✓ |
| 弘援 | zhugejin_jie_hongyuan | ✓ | ✓ |
| 缓释 | zhugejin_jie_huanshi | ✓ | ✓ |
| 明哲 | zhugejin_jie_mingzhe | ✓ | ✓ |
| 明哲 | zhugejin_mingzhe | ✓ | ✓ |
| 厚德 | zhugejin_mou_houde | ✓ | ✓ |
| 讨州 | zhugejin_mou_taozhou | ✓ | ✓ |
| ☆自矜 | zhugejin_mou_ziqing | ✓ | ✓ |
| 弘雅 | zhugejin_xing_hongya | ✓ | ✓ |
| 尊谏 | zhugejin_xing_zunjian | ✓ | ✓ |
| 傲才 | zhugeke_aocai | ✓ | ✓ |
| 黩武 | zhugeke_duwu | ✓ | ✓ |
| 傲才 | zhugeke_jie_aocai | ✓ | ✓ |
| 观星 | zhugeliang_guanxing | ✓ | ✓ |
| 观星 | zhugeliang_jie_guanxing | ✓ | ✓ |
| 空城 | zhugeliang_kongcheng | ✓ | ✓ |
| 空城 | zhugeliang_shi_kongcheng | ✓ | ✓ |
| 并驱 | zhugeliang_sp_bingqu | ✓ | ✓ |
| 燔心 | zhugeliang_sp_fanxin | ✓ | ✓ |
| 驰阵 | zhugeshan_chizhen | ✓ | ✓ |
| 捐生 | zhugeshan_junsheng | ✓ | ✓ |
| 死地 | zhugeshan_sidi | ✓ | ✓ |
| 承望 | zhugezhan_zu_chengwang | ✓ | ✓ |
| 罪论 | zhugezhan_zuilun | ✓ | ✓ |
| 平寇 | zhuhuan_pingkou | ✓ | ✓ |
| 还施 | zhuji_huanshi | ✓ | ✓ |
| 兼虑 | zhuji_jianlv | ✓ | ✓ |
| 竭逐 | zhuji_jiezhu | ✓ | ✓ |
| 承业 | zhuji_sp_chengye | ✓ | ✓ |
| ☆胆卫 | zhuji_sp_danwei | ✓ | ✓ |
| 事尊 | zhuji_sp_shizun | ✓ | ✓ |
| 摧破 | zhujun_cuipo | ✓ | ✓ |
| 分敌 | zhujun_shan_fendi | ✓ | ✓ |
| 拒降 | zhujun_shan_jujiang | ✓ | ✓ |
| 辞虑 | zhupeilan_cilv | ✓ | ✓ |
| 痛悼 | zhupeilan_tongdao | ✓ | ✓ |
| 胆守 | zhuran_danshou | ✓ | ✓ |
| 截路 | zhuran_mou_jielu | ✓ | ✓ |
| 长标 | zhurong_changbiao | ✓ | ✓ |
| 烈刃 | zhurong_lierend | ✓ | ✓ |
| 刃掣 | zhurong_mou_renche | ✓ | ✓ |
| 牙镰 | zhurong_mou_yalian | ✓ | ✓ |
| 蛮后 | zhurong_sp_manhou | ✓ | ✓ |
| 安国 | zhuzhi_anguo | ✓ | ✓ |
| 安国 | zhuzhi_sp_anguo | ✓ | ✓ |
| 奉贽 | zhuzhi_sp_fengzhi | ✓ | ✓ |
| 绝地 | zumao_juedi | ✓ | ✓ |
| 引兵 | zumao_yinbing | ✓ | ✓ |
| 新生 | zuoci_jie_xinsheng | ✓ | ✓ |
| 役魂 | zuoci_jie_yihun | ✓ | ✓ |
| 积谷 | zuti_jigu | ✓ | ✓ |
| 铸兵 | zuti_zhubing | ✓ | ✓ |

## 未覆盖技能（基线）

| 技能 | skill_id | 原因 |
| --- | --- | --- |
| 返势 | caoshuang_mou_fanshi | missing-id |
| 斩腕 | caoxing_zhanwan | missing-id |
| 千驹 | caoxiu_qianju | missing-id |
| 凌人 | caoying_lingren | missing-id |
| 将驰 | caozhang_jiangchi | missing-id |
| 丰积 | chendeng_fengji | missing-id |
| 畜鸣 | chengji_chuming | missing-id |
| 疠火 | chengpu_lihuo | missing-id |
| 骤临 | dengai_shan_zhoushuo | missing-id |
| 凿险 | dengai_zaoxian | missing-id |
| 翦羽 | dingfeng_xing_jianyu | missing-id |
| 黠慧 | dongbai_xiahui | missing-id |
| 昭讨 | duyu_zhaotao | missing-id |
| 劫营 | ganning_shen_jieying | missing-id |
| 禁酒 | gaoshun_jinjiu | missing-id |
| 剿狄 | gongsunzan_mou_jiaodi | missing-id |
| 义从 | gongsunzan_yicong | missing-id |
| 义继 | guanping_sp_yiji | missing-id |
| 冠武 | guanyu_mou_guanwu | missing-id |
| 义绝 | guanyu_sp_yijue | missing-id |
| 遗计 | guojia_mou_yiji | missing-id |
| 芳踪 | huaman_fangzong | missing-id |
| 象阵 | huaman_xiangzhen | missing-id |
| 嬉战 | huaman_xizhan | missing-id |
| 点虎 | huangquan_dianhu | missing-id |
| 献馘 | huangzhong_shan_xianguo | missing-id |
| 耀武 | huaxiong_yaowu | missing-id |
| 明访 | jianggan_mou_mingfang | missing-id |
| 纵适 | jianyong_zongshi | missing-id |
| 宽释 | kanze_kuanshi | missing-id |
| 独锋 | lingcao_dufeng | missing-id |
| 利熏 | lisu_lixun | missing-id |
| 振鞘 | liubei_shan_zhenqiao | missing-id |
| 结营 | liubei_shen_jieying | missing-id |
| 龙怒 | liubei_shen_longnu | missing-id |
| 虚尊 | liubian_xuzun | missing-id |
| 屯江 | liuqi_sp_tunjiang | missing-id |
| 奋音 | liuzan_fenyin | missing-id |
| 怀橘 | luji_huaiyu | missing-id |
| 謇谔 | lukai_jiane | missing-id |
| 匡谏 | lukang_shan_kuangjian | missing-id |
| 进谏 | luotong_jinjian | missing-id |
| 仁政 | luotong_renzheng | missing-id |
| 逐北 | luxun_shan_zhubei | missing-id |
| 无双 | lvbu_mou_wushuang | missing-id |
| 横野 | lvmeng_mou_hengye | missing-id |
| 克己 | lvmeng_sp_keji | missing-id |
| 飏驹 | machao_shan_yangju | missing-id |
| 誓仇 | machao_sp_shicou | missing-id |
| 追击 | machao_sp_zhuiji | missing-id |
| 自书 | maliang_zishu | missing-id |
| 蛮王 | menghuo_manwang | missing-id |
| 巨贾 | mizhu_jujia | missing-id |
| 马术 | pangde_mashu | missing-id |
| 寸目 | pengyang_cunmu | missing-id |
| 侻失 | pengyang_tuishi | missing-id |
| 嚣翻 | pengyang_xiaofan | missing-id |
| 知命 | qiaozhou_zhiming | missing-id |
| 专对 | qinmi_zhuandui | missing-id |
| 赈赡 | quancong_zhenshan | missing-id |
| 伏骑 | quyi_fuqi | missing-id |
| 刚直 | shenpei_gangzhi | missing-id |
| 背誓 | simayi_shan_beishi | missing-id |
| 蜕骨 | simayi_shan_tuigu | missing-id |
| 鹰视 | simayi_shan_yingshi | missing-id |
| 拜印 | simayi_shen_baiyin | missing-id |
| 忍戒 | simayi_shen_renjie | missing-id |
| 返乡 | sp_sunshangxiang_fanxiang | missing-id |
| 备诛 | sunjun_beizhu | missing-id |
| ☆止息 | sunluyu_zhixi | missing-id |
| 瑰杰 | tianfeng_guijie | missing-id |
| 勤励 | wangai_qinli | missing-id |
| 中流 | wangchen_zu_zhongliu | missing-id |
| 失路 | wangguan_shilu | missing-id |
| 乘流 | wangjun_chengliu | missing-id |
| 舰楼 | wangjun_shan_jianlou | missing-id |
| 踏浪 | wangjun_talang | missing-id |
| 中流 | wangling_zu_zhongliu | missing-id |
| 识预 | wangyuanji_shiyu | missing-id |
| 中流 | wangyun_zu_zhongliu | missing-id |
| 饮战 | weiyan_shi_yinzhan | missing-id |
| 犷骜 | wenqin_kuangao | missing-id |
| 仇决 | wenyang_qiujue | missing-id |
| 穆荫 | wuban_zu_muyin | missing-id |
| 流兵 | wujing_liubing | missing-id |
| 贵相 | wuxian_zu_guixiang | missing-id |
| 穆荫 | wuxian_zu_muyin | missing-id |
| 神速 | xiahouyuan_sp_shensu | missing-id |
| 同裳 | xiangchong_tongshang | missing-id |
| 复难 | xuezong_funan | missing-id |
| 截輜 | xuhuang_jiezi | missing-id |
| 点盏 | xuncai_zu_dianzhan | missing-id |
| 还阴 | xuncai_zu_huanyin | missing-id |
| 卑势 | xunchen_zu_beishi | missing-id |
| 三恇 | xunchen_zu_sankuang | missing-id |
| 赍志 | xunyu_sp_jizhi | missing-id |
| 异合 | xunyu_sp_yihe | missing-id |
| 潜心 | xushu_qianxin | missing-id |
| 寸目 | xuyou_cunmu | missing-id |
| 德彰 | yanghu_dezhang | missing-id |
| 怀远 | yanghu_huaiyuan | missing-id |
| 绝途 | yangzhong_zu_juetu | missing-id |
| 倾鼎 | yuanshu_qingding | missing-id |
| 突袭 | zhanghuyuechen_tuxi | missing-id |
| 骁果 | zhanghuyuechen_xiaoguo | missing-id |
| 袭爵 | zhanghuyuechen_xijue | missing-id |
| 惊雷 | zhangjiao_shan_jinglei | missing-id |
| 悟道 | zhangjiao_shan_wudao | missing-id |
| 止啼 | zhangliao_shen_zhiti | missing-id |
| 矢志 | zhangni_shizhi | missing-id |
| 甚贤 | zhangxingcai_shenxian | missing-id |
| 殿军 | zhangyi_sp_dianjun | missing-id |
| 飞白 | zhangzhi_feibai | missing-id |
| 救主 | zhaoyun_jiuzhu | missing-id |
| 绝境 | zhaoyun_shen_juejing | missing-id |
| 武翊 | zhaoyun_shi_wuyi | missing-id |
| 济乡 | zhenji_shan_jixiang | missing-id |
| 保族 | zhonghui_zu_baozu | missing-id |
| 仪法 | zhongyan_yifa | missing-id |
| 活墨 | zhongyao_huomo | missing-id |
| 挥毫 | zhongyao_sp_huihao | missing-id |
| 保族 | zhongyao_zu_baozu | missing-id |
| 佐定 | zhongyao_zuoding | missing-id |
| 捷思 | zhongyu_jiesi | missing-id |
| 善断 | zhouchu_shanduan | missing-id |
| 良姻 | zhoufei_liangyin | missing-id |
| 不屈 | zhoutai_buqu | missing-id |
| 摧冰 | zhugedan_shan_cuibing | missing-id |
| 阑干 | zhugedan_shan_langan | missing-id |
| 坐瞻 | zhugedan_shan_zuozhan | missing-id |
| 远虑 | zhugeliang_shi_yuanlv | missing-id |
| 父荫 | zhugezhan_fuyin | missing-id |
| 奋励 | zhuhuan_fenli | missing-id |
| 镇御 | zhuran_mou_zhenyu | missing-id |
| 巨象 | zhurong_juxiang | missing-id |
| 探乱 | zhurong_sp_tanluan | missing-id |
