# 首轮静态发现（自动生成）

生成时间：2026-11-26T07:54:23.139Z

> 这些是“需要人工确认”的线索，不是已判定的 bug。修改武将实现前逐条与作者确认。

## 1. 零实现引用技能

引擎与模式源码中既没有字面 id，也没有基 id 引用。可能是未实现、仅靠通用机制处理，或由动态字符串调用。

未发现。

## 2. 变体实现核对清单

这些变体的字面 id 在引擎中没有出现，只靠基 id 归一命中（或连归一都命中不了）。逐条对照文本，确认基 id 的实现是否真的覆盖变体。

### 诸葛瑾-竞 / 缓释 `zhugejin_jing_huanshi`

- 变体文本：当一名角色的判定牌生效前，你可以令其观看你的手牌和装备区，并选择你的一张牌，然后你打出此牌代替判定牌。
- 基 id `zhugejin_huanshi`（诸葛瑾）：当一名角色的判定牌生效前，你可以令其观看你的手牌和装备区，并选择你的一张牌，然后你用此牌代替判定牌。
- 引用：字面 0 / 基 id 9 / AI 2

### 吕布-竞 / 无双 `lvbu_jing_wushuang`

- 变体文本：锁定技，①当你使用【杀】指定一名角色为目标后，其需连续使用两张【闪】才能抵消；②当你使用【决斗】指定其他角色为目标后，或成为其他角色使用【决斗】的目标后，其每次响应需连续打出两张【杀】。
- 基 id `lvbu_wushuang`（吕布）：锁定技，你使用【杀】时目标需打出两张【闪】才能抵消；你使用/成为【决斗】目标时，对方每次需打出两张【杀】。
- 基 id `lvbu_wushuang`（界吕布）：锁定技，你使用【杀】时目标需打出两张【闪】才能抵消；你使用/成为【决斗】目标时，对方每次需打出两张【杀】。
- 引用：字面 0 / 基 id 27 / AI 5

### 界孙乾 / 谦雅 `sunqian_jie_qianya`

- 变体文本：当你成为锦囊牌的目标后，你可以将任意张手牌交给一名其他角色。每阶段限一次，若你以此法交给了一名角色所有手牌或交给其他角色的手牌数大于等于你的体力值，则你可以摸一张牌。
- 基 id `sunqian_qianya`（孙乾）：当你成为锦囊牌的目标后，你可以将任意张手牌交给一名其他角色。
- 引用：字面 0 / 基 id 10 / AI 2

### 界孙乾 / 说盟 `sunqian_jie_shuomeng`

- 变体文本：出牌阶段结束时，你可以与一名角色拼点，若你赢，视为你使用【无中生有】；若你没赢，视为其对你使用【过河拆桥】。
- 基 id `sunqian_shuomeng`（孙乾）：出牌阶段结束时，你可以与一名角色拼点，若你赢，视为你使用【无中生有】；若你没赢，视为其对你使用【过河拆桥】。
- 引用：字面 0 / 基 id 4 / AI 2

### 界陈宫 / 明策 `chengong_jie_mingce`

- 变体文本：出牌阶段限一次，你可以交给一名其他角色一张装备牌或【杀】，并选择另一名角色，令其选择一项：1.视为对你选择的角色使用一张【杀】，若此【杀】造成过伤害，你与其各摸一张牌；2.令你与其各摸一张牌。
- 基 id `chengong_mingce`（陈宫）：出牌阶段限一次，你可将一张装备牌或【杀】交给一名其他角色，然后其选择：视为对其攻击范围内由你指定的一名角色使用一张【杀】；或摸一张牌。
- 引用：字面 0 / 基 id 12 / AI 5

### 界黄月英 / 奇才 `huangyueying_jie_qicai`

- 变体文本：锁定技，①你使用锦囊牌无距离限制；②当其他角色弃置你装备区里的防具牌时，取消之。
- 基 id `huangyueying_qicai`（黄月英）：锁定技，你使用锦囊牌无距离限制。
- 引用：字面 0 / 基 id 17 / AI 3

### 界郭图逢纪 / 饰非 `guotu_jie_shifei`

- 变体文本：当你需要使用或打出【闪】时，你可以令当前回合角色摸一张牌，然后若其手牌不是全场唯一最多，你弃置手牌全场最多的角色一张牌，视为你使用或打出一张【闪】。
- 基 id：未找到同名基技能定义
- 引用：字面 0 / 基 id 3 / AI 1

### 界夏侯渊 / 神速 `xiahouyuan_jie_shensu`

- 变体文本：你可以选择至多三项：1.跳过判定阶段和摸牌阶段；2.跳过出牌阶段并弃置一张装备牌；3.翻面。你每选择一项，便视为你使用一张无距离限制的【杀】。
- 基 id `xiahouyuan_shensu`（夏侯渊）：可选一至两项：①跳过判定和摸牌阶段；②跳过出牌阶段弃一张装备牌。每选一项视为对一名角色使用一张无距离限制的【杀】。
- 引用：字面 0 / 基 id 9 / AI 1

### 界貂蝉 / 闭月 `diaochan_jie_biyue`

- 变体文本：结束阶段，若你有手牌，则你可以摸一张牌，否则你可以摸两张牌。
- 基 id `diaochan_biyue`（貂蝉）：结束阶段，你可以摸一张牌。
- 引用：字面 0 / 基 id 6 / AI 2

### 界大乔 / 流离 `daqiao_jie_liuli`

- 变体文本：当你成为其他角色使用【杀】的目标时，你可以弃置一张牌，将此【杀】转移给你攻击范围内的另一名其他角色。
- 基 id `daqiao_liuli`（大乔）：你成为【杀】的目标时，可弃置一张牌，将此【杀】转移给你攻击范围内的另一名角色。
- 引用：字面 0 / 基 id 9 / AI 2

### 界姜维 / 挑衅 `jiangwei_jie_tiaoxin`

- 变体文本：出牌阶段限一次，你可以令一名其他角色选择一项：1.若你在其攻击范围内，对你使用一张【杀】；2.令你弃置其一张牌。
- 基 id `jiangwei_tiaoxin`（姜维）：出牌阶段限一次，指定一名你在其攻击范围内的角色，该角色须对你使用一张【杀】，否则你弃其一张牌。
- 引用：字面 0 / 基 id 11 / AI 6

### 界姜维 / 志继 `jiangwei_jie_zhiji`

- 变体文本：觉醒技，准备阶段，若你没有手牌，你选择一项：1.回复1点体力；2.摸两张牌。若如此做，你减1点体力上限，获得技能“观星”。
- 基 id `jiangwei_zhiji`（姜维）：觉醒技，准备阶段，若你没有手牌，你须回复1点体力或摸两张牌，然后减1点体力上限，获得技能"观星"。
- 引用：字面 0 / 基 id 4 / AI 2

### 界卧龙诸葛 / 八阵 `wolong_jie_bazhen`

- 变体文本：锁定技，若你的装备区里没有防具牌，视为你装备着【八卦阵】。
- 基 id `wolong_bazhen`（卧龙诸葛）：锁定技，若你的装备区里没有防具牌，视为你装备着【八卦阵】。
- 引用：字面 0 / 基 id 3 / AI 2

### 界卧龙诸葛 / 火计 `wolong_jie_huoji`

- 变体文本：出牌阶段，你可以将一张红色手牌当【火攻】使用。
- 基 id `wolong_huoji`（卧龙诸葛）：出牌阶段，你可以将一张红色手牌当【火攻】使用。
- 引用：字面 0 / 基 id 8 / AI 5

### 界卧龙诸葛 / 看破 `wolong_jie_kanpo`

- 变体文本：你可以将一张黑色手牌当【无懈可击】使用。
- 基 id `wolong_kanpo`（卧龙诸葛）：你可以将一张黑色手牌当【无懈可击】使用。
- 引用：字面 0 / 基 id 5 / AI 1

### 界华佗 / 青囊 `huatuo_jie_qingnang`

- 变体文本：出牌阶段限一次，你可以弃置一张手牌，令一名角色回复1点体力。若你弃置的牌为红色，你本阶段可以再次发动此技能（每名角色每阶段限一次）。
- 基 id `huatuo_qingnang`（华佗）：出牌阶段限一次，你可以弃置一张手牌，令一名已受伤的角色回复1点体力。
- 引用：字面 0 / 基 id 11 / AI 3

**不要只修 `skillBaseId`**：若变体与基 id 的技能描述不同，修完会让它命中基 id 的实现。必须先实现变体专属效果，再决定是否归一。

## 3. 无 AI 引用的技能

AI 源码中没有直接引用。被动/锁定技可能无需 AI 分支；主动技与可选触发技需要重点确认。

- [active] 鲁芝 `luzhi` / 清忠 `luzhi_qingzhong`
- [active] 鲁肃-竞 `lusu_jing` / 定州 `lusu_jing_dingzhou`
- [active] 族陆康 `lukang_zu` / 孤城 `lukang_zu_gucheng`
- [active] 陈琳 `chenlin` / 颂词 `chenlin_songci`
- [active] 界关羽 `guanyu_jie` / 义绝 `guanyu_jie_yijue`
- [active] 裴秀 `peixiu` / 爵制 `peixiu_juezhi`
- [active] 张曼成 `zhangmancheng` / 掠城 `zhangmancheng_luecheng`
- [active] 牵招 `qianzhao` / 威抚 `qianzhao_weifu`
- [active] 族陈泰 `chentai_zu` / 奋剑 `chentai_zu_fenjian`
- [active] 族陆景 `lujing_zu` / 探锋 `lujing_zu_tanfeng`
- [active] 势孙綝 `sunchen_shi` / 逆固 `sunchen_shi_nigu`
- [active] 鲍信 `baoxin` / 募讨 `baoxin_taotao`
- [active] 蔡瑁 `caimao` / 佐练 `caimao_zuolian`
- [limited] 族王允 `wangyun_zu` / 铭戒 `wangyun_zu_mingjie`
- [active] SP曹仁 `caoren_sp` / 伪溃 `caoren_weikui`
- [active] 董允 `dongyun` / 秉正 `dongyun_bingzheng`
- [active] 谋大乔 `daqiao_mou` / 国色 `daqiao_mou_guose`
- [active] 桓阶 `huanjie` / 谏立 `huanjie_jianli`
- [limited] 势桓阶 `huanjie_shi` / 正朔 `huanjie_shi_zhengshuo`
- [active] 阳球 `yangqiu` / 扫奸 `yangqiu_saojian`
- [active] 陈登 `chendeng` / 周旋 `chendeng_zhouxuan`
- [active] 界华佗 `huatuo_jie` / 除疠 `huatuo_chuli`
- [limited] 蒋琬-竞 `jiangwan_jing` / 尽瘁 `jiangwan_jing_jincui`

完整无 AI 引用清单见 `inventory.json`（共 139 条，含被动技）。

## 4. 同 id 重复定义

同一个技能 id 被重复定义。定义完全相同的属于共享（通常无风险）；定义不同的，`getSkillDefById` 只取第一个命中，必须确认是否串味。

- `zhenji_qingguo`：定义相同（共享）；甄姬 `zhenji`、界甄姬 `zhenji_jie`
- `lvbu_wushuang`：定义相同（共享）；吕布 `lvbu`、界吕布 `lvbu_jie`
- `machao_mashu`：定义相同（共享）；马超 `machao`、界马超 `machao_jie`
- `pangde_mashu`：定义相同（共享）；庞德 `pangde`、界庞德 `pangde_jie`
- `ganning_qixi`：定义相同（共享）；甘宁 `ganning`、界甘宁 `ganning_jie`、甘宁-竞 `ganning_jing`
- `zhugeliang_kongcheng`：定义相同（共享）；诸葛亮 `zhugeliang`、界诸葛亮 `zhugeliang_jie`
- `wenpin_zhenwei`：定义相同（共享）；文聘-竞 `wenpin_jing`、文聘 `wenpin`
- `sunjian_yinghun`：定义相同（共享）；孙坚 `sunjian`、界孙坚 `sunjian_jie`
- `huatuo_jijiu`：定义相同（共享）；华佗 `huatuo`、界华佗 `huatuo_jie`
- `zhaoyun_longdan`：定义相同（共享）；赵云-竞 `zhaoyun_jing`、SP赵云 `zhaoyun_sp`
- `caifuren_xianzhou`：定义相同（共享）；蔡夫人 `caifuren`、界蔡夫人 `caifuren_jie`
- `chen_zu_shize`：定义相同（共享）；族陈群 `chenqun_zu`、族陈泰 `chentai_zu`
- `wangling_zu_zhongliu`：定义相同（共享）；族王浑 `wanghun_zu`、族王广 `wangguang_zu`、族王凌 `wangling_zu`、族王沦 `wanglun_zu`
- `yang_zu_quhuo`：定义相同（共享）；族杨众 `yangzhong_zu`、族杨修 `yangxiu_zu`
- `lu_zu_zelie`：定义相同（共享）；族陆康 `lukang_zu`、族陆郁生 `luyusheng_zu`、族陆景 `lujing_zu`

## 5. 同基 id 变体组

去掉 `_jie/_jing` 后相同的多个技能 id。对账时要逐个确认变体特有效果是否真的由同一段代码覆盖。

- 文本不同；`guojia_tiandu`：`guojia_tiandu`、`guojia_jie_tiandu`
- 文本不同；`guojia_yiji`：`guojia_yiji`、`guojia_jie_yiji`
- 文本不同；`liubei_rende`：`liubei_rende`、`liubei_jie_rende`
- 文本不同；`xiaoqiao_tianxiang`：`xiaoqiao_tianxiang`、`xiaoqiao_jie_tianxiang`
- 文本不同；`xiaoqiao_hongyan`：`xiaoqiao_hongyan`、`xiaoqiao_jie_hongyan`
- 文本不同；`zhugejin_huanshi`：`zhugejin_jing_huanshi`、`zhugejin_huanshi`
- 文本不同；`zhugejin_hongyuan`：`zhugejin_jing_hongyuan`、`zhugejin_hongyuan`
- 文本不同；`zhugejin_mingzhe`：`zhugejin_jing_mingzhe`、`zhugejin_mingzhe`
- 文本不同；`simayi_guicai`：`simayi_guicai`、`simayi_jing_guicai`
- 文本不同；`sunquan_zhiheng`：`sunquan_zhiheng`、`sunquan_jing_zhiheng`
- 文本不同；`huangyueying_jizhi`：`huangyueying_jizhi`、`huangyueying_jie_jizhi`
- 文本不同；`huangyueying_qicai`：`huangyueying_qicai`、`huangyueying_jie_qicai`
- 文本不同；`huanggai_kurou`：`huanggai_kurou`、`huanggai_jie_kurou`
- 文本不同；`zhenji_luoshen`：`zhenji_luoshen`、`zhenji_jie_luoshen`
- 文本不同；`jiangwei_tiaoxin`：`jiangwei_tiaoxin`、`jiangwei_jie_tiaoxin`
- 文本不同；`jiangwei_zhiji`：`jiangwei_zhiji`、`jiangwei_jie_zhiji`
- 文本不同；`zhouyu_yingzi`：`zhouyu_yingzi`、`zhouyu_jie_yingzi`
- 文本不同；`zhouyu_fanjian`：`zhouyu_fanjian`、`zhouyu_jie_fanjian`
- 文本不同；`zhangfei_paoxiao`：`zhangfei_paoxiao`、`zhangfei_jie_paoxiao`
- 文本不同；`xiahouyuan_shensu`：`xiahouyuan_shensu`、`xiahouyuan_jie_shensu`
- 文本不同；`guanyu_wusheng`：`guanyu_wusheng`、`guanyu_jie_wusheng`
- 文本不同；`lvbu_wushuang`：`lvbu_wushuang`、`lvbu_jing_wushuang`
- 文本不同；`machao_tieqi`：`machao_tieqi`、`machao_jie_tieqi`
- 文本不同；`pangde_jianchu`：`pangde_jianchu`、`pangde_jie_jianchu`
- 文本不同；`jiaxu_wansha`：`jiaxu_wansha`、`jiaxu_jie_wansha`
- 文本不同；`jiaxu_luanwu`：`jiaxu_luanwu`、`jiaxu_jie_luanwu`
- 文本不同；`jiaxu_weimu`：`jiaxu_weimu`、`jiaxu_jie_weimu`
- 文本不同；`diaochan_biyue`：`diaochan_biyue`、`diaochan_jie_biyue`
- 文本不同；`daqiao_guose`：`daqiao_guose`、`daqiao_jie_guose`
- 文本不同；`daqiao_liuli`：`daqiao_liuli`、`daqiao_jie_liuli`
- 文本不同；`zhugeliang_guanxing`：`zhugeliang_guanxing`、`zhugeliang_jie_guanxing`
- 文本不同；`xuhuang_duanliang`：`xuhuang_jing_duanliang`、`xuhuang_jie_duanliang`
- 文本不同；`zhangliao_tuxi`：`zhangliao_tuxi`、`zhangliao_jie_tuxi`
- 文本不同；`caocao_jianxiong`：`caocao_jianxiong`、`caocao_jie_jianxiong`
- 文本不同；`xiahoudun_ganglie`：`xiahoudun_ganglie`、`xiahoudun_jing_ganglie`
- 文本不同；`sunce_jiang`：`sunce_jiang`、`sunce_jie_jiang`
- 文本不同；`sunce_hunzi`：`sunce_hunzi`、`sunce_jie_hunzi`
- 文本不同；`huatuo_qingnang`：`huatuo_qingnang`、`huatuo_jie_qingnang`
- 文本不同；`sunshangxiang_jieyin`：`sunshangxiang_jieyin`、`sunshangxiang_jie_jieyin`
- 文本不同；`sunshangxiang_xiaoji`：`sunshangxiang_xiaoji`、`sunshangxiang_jie_xiaoji`
- 文本不同；`chengong_mingce`：`chengong_mingce`、`chengong_jie_mingce`
- 文本不同；`chengong_zhichi`：`chengong_zhichi`、`chengong_jie_zhichi`
- 文本不同；`guyong_shenxing`：`guyong_shenxing`、`guyong_jie_shenxing`
- 文本不同；`guyong_bingyi`：`guyong_bingyi`、`guyong_jie_bingyi`
- 文本不同；`yufan_zongxuan`：`yufan_zongxuan`、`yufan_jie_zongxuan`
- 文本不同；`yufan_zhiyan`：`yufan_zhiyan`、`yufan_jie_zhiyan`
- 文本不同；`zhoucang_zhongyong`：`zhoucang_zhongyong`、`zhoucang_jie_zhongyong`
- 文本不同；`fuwan_moukui`：`fuwan_moukui`、`fuwan_jing_moukui`
- 文本不同；`zhangjiao_leiji`：`zhangjiao_leiji`、`zhangjiao_jie_leiji`
- 文本不同；`zhangjiao_guidao`：`zhangjiao_guidao`、`zhangjiao_jie_guidao`
- 文本不同；`ganning_fenwei`：`ganning_jie_fenwei`、`ganning_jing_fenwei`
- 文本不同；`sunqian_qianya`：`sunqian_qianya`、`sunqian_jie_qianya`
- `sunqian_shuomeng`：`sunqian_shuomeng`、`sunqian_jie_shuomeng`
- 文本不同；`jushou_jianying`：`jushou_jianying`、`jushou_jie_jianying`
- 文本不同；`jushou_shibei`：`jushou_shibei`、`jushou_jie_shibei`
- 文本不同；`caifuren_qieting`：`caifuren_qieting`、`caifuren_jie_qieting`
- 文本不同；`lingtong_xuanfeng`：`lingtong_xuanfeng`、`lingtong_jie_xuanfeng`
- 文本不同；`wangyi_zhenlie`：`wangyi_zhenlie`、`wangyi_jie_zhenlie`
- 文本不同；`wangyi_miji`：`wangyi_miji`、`wangyi_jie_miji`
- 文本不同；`yanyan_juzhan`：`yanyan_juzhan`、`yanyan_jie_juzhan`
- 文本不同；`chengpu_lihuo`：`chengpu_lihuo`、`chengpu_jie_lihuo`
- 文本不同；`chengpu_chunlao`：`chengpu_chunlao`、`chengpu_jie_chunlao`
- 文本不同；`xushao_pingjian`：`xushao_jie_pingjian`、`xushao_pingjian`
- 文本不同；`fazheng_enyuan`：`fazheng_enyuan`、`fazheng_jie_enyuan`
- `wolong_bazhen`：`wolong_bazhen`、`wolong_jie_bazhen`
- `wolong_huoji`：`wolong_huoji`、`wolong_jie_huoji`
- `wolong_kanpo`：`wolong_kanpo`、`wolong_jie_kanpo`

共 63 组变体文本不同（版本差异，不逐条展开）；高风险项已在上面的“变体实现核对清单”。

## 6. 同名不同 id

同名技能可能对应不同版本。对账时要先定版，不能只按名字对齐。

- 天妒：`guojia_tiandu`、`guojia_jie_tiandu`、`xizhicai_tiandu`
- 遗计：`guojia_yiji`、`guojia_jie_yiji`
- 仁德：`liubei_rende`、`liubei_jie_rende`
- 天香：`xiaoqiao_tianxiang`、`xiaoqiao_jie_tianxiang`
- 红颜：`xiaoqiao_hongyan`、`xiaoqiao_jie_hongyan`
- 缓释：`zhugejin_jing_huanshi`、`zhugejin_huanshi`
- 弘援：`zhugejin_jing_hongyuan`、`zhugejin_hongyuan`
- 明哲：`zhugejin_jing_mingzhe`、`zhugejin_mingzhe`
- 鬼才：`simayi_guicai`、`simayi_jing_guicai`
- 制衡：`sunquan_zhiheng`、`sunquan_jing_zhiheng`
- 集智：`huangyueying_jizhi`、`huangyueying_jie_jizhi`
- 奇才：`huangyueying_qicai`、`huangyueying_jie_qicai`
- 苦肉：`huanggai_kurou`、`huanggai_jie_kurou`
- 洛神：`zhenji_luoshen`、`zhenji_jie_luoshen`
- 挑衅：`jiangwei_tiaoxin`、`jiangwei_jie_tiaoxin`
- 志继：`jiangwei_zhiji`、`jiangwei_jie_zhiji`
- 英姿：`zhouyu_yingzi`、`zhouyu_jie_yingzi`
- 反间：`zhouyu_fanjian`、`zhouyu_jie_fanjian`
- 咆哮：`zhangfei_paoxiao`、`zhangfei_jie_paoxiao`
- 神速：`xiahouyuan_shensu`、`xiahouyuan_jie_shensu`
- 武圣：`guanyu_wusheng`、`guanyu_jie_wusheng`
- 无双：`lvbu_wushuang`、`lvbu_jing_wushuang`、`lvbu_mou_wushuang`
- 马术：`machao_mashu`、`pangde_mashu`、`madai_mashu`、`machao_zhuan_mashu`
- 铁骑：`machao_tieqi`、`machao_jie_tieqi`
- 鞬出：`pangde_jianchu`、`pangde_jie_jianchu`
- 完杀：`jiaxu_wansha`、`jiaxu_jie_wansha`
- 乱武：`jiaxu_luanwu`、`jiaxu_jie_luanwu`
- 帷幕：`jiaxu_weimu`、`jiaxu_jie_weimu`
- 闭月：`diaochan_biyue`、`diaochan_jie_biyue`
- 国色：`daqiao_guose`、`daqiao_jie_guose`、`daqiao_mou_guose`
- 流离：`daqiao_liuli`、`daqiao_jie_liuli`、`daqiao_mou_liuli`
- 观星：`zhugeliang_guanxing`、`zhugeliang_jie_guanxing`
- 断粮：`xuhuang_jing_duanliang`、`xuhuang_jie_duanliang`
- 突袭：`zhangliao_tuxi`、`zhangliao_jie_tuxi`、`zhanghulelin_tuxi`
- 奸雄：`caocao_jianxiong`、`caocao_jie_jianxiong`
- 刚烈：`xiahoudun_ganglie`、`xiahoudun_jing_ganglie`、`xiahoudun_mou_ganglie`
- 激昂：`sunce_jiang`、`sunce_jie_jiang`
- 魂姿：`sunce_hunzi`、`sunce_jie_hunzi`
- 青囊：`huatuo_qingnang`、`huatuo_jie_qingnang`
- 结姻：`sunshangxiang_jieyin`、`sunshangxiang_jie_jieyin`
- 枭姬：`sunshangxiang_xiaoji`、`sunshangxiang_jie_xiaoji`
- 明策：`chengong_mingce`、`chengong_jie_mingce`
- 智迟：`chengong_zhichi`、`chengong_jie_zhichi`
- 慎行：`guyong_shenxing`、`guyong_jie_shenxing`
- 秉壹：`guyong_bingyi`、`guyong_jie_bingyi`
- 纵玄：`yufan_zongxuan`、`yufan_jie_zongxuan`
- 直言：`yufan_zhiyan`、`yufan_jie_zhiyan`
- 忠勇：`zhoucang_zhongyong`、`zhoucang_jie_zhongyong`
- 谋溃：`fuwan_moukui`、`fuwan_jing_moukui`
- 雷击：`zhangjiao_leiji`、`zhangjiao_jie_leiji`
- 鬼道：`zhangjiao_guidao`、`zhangjiao_jie_guidao`
- 奋威：`ganning_jie_fenwei`、`ganning_jing_fenwei`
- 清俭：`xiahoudun_qingjian`、`xiahoudun_mou_qingjian`
- 谦雅：`sunqian_qianya`、`sunqian_jie_qianya`
- 说盟：`sunqian_shuomeng`、`sunqian_jie_shuomeng`
- 渐营：`jushou_jianying`、`jushou_jie_jianying`
- 矢北：`jushou_shibei`、`jushou_jie_shibei`
- 骁果：`yuejin_xiaoguo`、`zhanghulelin_xiaoguo`
- 窃听：`caifuren_qieting`、`caifuren_jie_qieting`
- 旋风：`lingtong_xuanfeng`、`lingtong_jie_xuanfeng`
- 贞烈：`wangyi_zhenlie`、`wangyi_jie_zhenlie`
- 秘计：`wangyi_miji`、`wangyi_jie_miji`
- 拒战：`yanyan_juzhan`、`yanyan_jie_juzhan`
- 疠火：`chengpu_lihuo`、`chengpu_jie_lihuo`
- 醇醪：`chengpu_chunlao`、`chengpu_jie_chunlao`
- 中流：`wangling_zu_zhongliu`、`wangyun_zu_zhongliu`
- 保族：`zhongyu_zu_baozu`、`zhongyao_zu_baozu`、`zhonghui_zu_baozu`
- 恩怨：`fazheng_enyuan`、`fazheng_jie_enyuan`
- 眩惑：`fazheng_xuanhuo`、`fazheng_jie_xuanhuo`
- 匡弼：`sundeng_kuangbi`、`sundeng_jie_kuangbi`
- 蹈节：`xunyou_zu_daojie`、`xuncai_zu_daojie`、`xunchen_zu_daojie`
- 周旋：`zhanghe_sp_zhouxuan`、`chendeng_zhouxuan`
- 寸目：`pengyang_cunmu`、`xuyou_cunmu`
- 克己：`lvmeng_jie_keji`、`lvmeng_mou_keji`
- 利驭：`lvbu_jie_liyu`、`lvbu_mou_liyu`
- 八阵：`wolong_bazhen`、`wolong_jie_bazhen`
- 火计：`wolong_huoji`、`wolong_jie_huoji`
- 看破：`wolong_kanpo`、`wolong_jie_kanpo`

## 7. 零引用且变更日志未覆盖

优先级最高的排查对象：既没有实现引用，也没有在你的变更日志里留下说明。

未发现。
