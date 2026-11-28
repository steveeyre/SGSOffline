# 上游逐将 AI 覆盖清单

> 生成命令：`node client/scripts/audit/upstream-ai-inventory.mjs`
> 上游目录：`C:/softwares/games/QSanguosha2026-11/lua/ai`
> 口径：
> - 上游命中：技能 token（完整 id / 去武将前缀 / nos+技能）出现在上游 Lua 文本里，表示有可移植逻辑；
> - 本地吸收：同一 token 出现在本地 AI 决策层（local-ai、general-playbook、ai-*.ts、position-*.ts、lethal）；
>   只在 generals.ts 的技能文本或 game-actions 的结算里出现不算吸收。
> - 状态：所有有上游逻辑的技能都被 AI 决策层引用 = 已吸收；一部分 = 部分吸收；一个都没有 = 未吸收；
>   上游本身没有该技能的逻辑 = 上游无逻辑（不属于待补）。

## 总览

| 池 | 武将 | 已吸收 | 部分吸收 | 未吸收 | 上游无逻辑 |
| --- | ---: | ---: | ---: | ---: | ---: |
| classic2013 | 32 | 31 | 1 | 0 | 0 |
| balance | 40 | 38 | 2 | 0 | 0 |
| balance_ext | 60 | 57 | 2 | 0 | 1 |
| brawl | 248 | 150 | 34 | 11 | 53 |

## 统率三军（classic2013）

| 武将 | 状态 | 上游命中 | 已吸收 | 上游主要文件 | 待补技能 |
| --- | --- | ---: | ---: | --- | --- |
| 郭嘉 `guojia` | 已吸收 | 2/2 | 2 | sp-ai.lua, standard-ai.lua | — |
| 刘备 `liubei` | 已吸收 | 1/1 | 1 | standard-ai.lua | — |
| 小乔 `xiaoqiao` | 已吸收 | 2/2 | 2 | fire-ai.lua, sp-ai.lua | — |
| 诸葛瑾-竞 `zhugejin_jing` | 部分吸收 | 3/3 | 2 | special3v3-ai.lua | zhugejin_jing_huanshi |
| 司马懿 `simayi` | 已吸收 | 2/2 | 2 | standard-ai.lua, smart-ai.lua | — |
| 孙权 `sunquan` | 已吸收 | 1/1 | 1 | smart-ai.lua | — |
| 黄月英 `huangyueying` | 已吸收 | 2/2 | 2 | smart-ai.lua, yjcm2015-ai.lua | — |
| 黄盖 `huanggai` | 已吸收 | 1/1 | 1 | smart-ai.lua | — |
| 甄姬 `zhenji` | 已吸收 | 2/2 | 2 | sp-ai.lua, standard-ai.lua | — |
| 姜维 `jiangwei` | 已吸收 | 2/2 | 2 | mountain-ai.lua, standard-ai.lua | — |
| 周瑜 `zhouyu` | 已吸收 | 2/2 | 2 | imagine-ai.lua, standard-ai.lua | — |
| 张飞 `zhangfei` | 已吸收 | 1/1 | 1 | smart-ai.lua | — |
| 夏侯渊 `xiahouyuan` | 已吸收 | 1/1 | 1 | mountain-ai.lua | — |
| 关羽 `guanyu` | 已吸收 | 2/2 | 2 | standard-ai.lua, special3v3-ai.lua | — |
| 吕布 `lvbu` | 已吸收 | 1/1 | 1 | standard_cards-ai.lua | — |
| 马超 `machao` | 已吸收 | 2/2 | 2 | sp-ai.lua | — |
| 庞德 `pangde` | 已吸收 | 1/2 | 1 | sp-ai.lua | — |
| 贾诩 `jiaxu` | 已吸收 | 3/3 | 3 | hulaoguan-ai.lua, chat-ai.lua, hegemony-ai.lua | — |
| 貂蝉 `diaochan` | 已吸收 | 2/2 | 2 | standard-ai.lua | — |
| 大乔 `daqiao` | 已吸收 | 2/2 | 2 | smart-ai.lua, standard-ai.lua | — |
| 甘宁 `ganning` | 已吸收 | 1/1 | 1 | smart-ai.lua | — |
| 诸葛亮 `zhugeliang` | 已吸收 | 2/2 | 2 | joyequip-ai.lua, standard-ai.lua | — |
| 徐晃-竞 `xuhuang_jing` | 已吸收 | 1/1 | 1 | smart-ai.lua | — |
| 文聘-竞 `wenpin_jing` | 已吸收 | 1/1 | 1 | sp-ai.lua | — |
| 张辽 `zhangliao` | 已吸收 | 1/1 | 1 | mountain-ai.lua | — |
| 曹操 `caocao` | 已吸收 | 1/1 | 1 | standard-ai.lua | — |
| 夏侯惇 `xiahoudun` | 已吸收 | 1/1 | 1 | standard-ai.lua | — |
| 孙策 `sunce` | 已吸收 | 2/2 | 2 | mountain-ai.lua, smart-ai.lua | — |
| 孙坚 `sunjian` | 已吸收 | 1/1 | 1 | thicket-ai.lua | — |
| 华佗 `huatuo` | 已吸收 | 2/2 | 2 | standard-ai.lua | — |
| 赵云-竞 `zhaoyun_jing` | 已吸收 | 2/2 | 2 | standard-ai.lua, smart-ai.lua | — |
| 孙尚香 `sunshangxiang` | 已吸收 | 2/2 | 2 | smart-ai.lua, standard-ai.lua | — |

## 全部武将（按状态与缺口排序）

- `caimao` 蔡瑁：未吸收（上游 2/2，已吸收 0），缺 caimao_zuolian, caimao_jingzhou
- `dongzhuo` 界董卓：未吸收（上游 2/3，已吸收 0），缺 dongzhuo_jiuchi, dongzhuo_roulin
- `dongzhuo_xing` 星董卓：未吸收（上游 2/3，已吸收 0），缺 dongzhuo_xing_xiongjin, dongzhuo_xing_baoxi
- `lvmeng_jie` 界吕蒙：部分吸收（上游 4/4，已吸收 2），缺 lvmeng_jie_keji, lvmeng_jie_qinxue
- `maliang` 马良：未吸收（上游 2/2，已吸收 0），缺 maliang_zishu, maliang_yingyuan
- `pangtong` 谋庞统：未吸收（上游 2/2，已吸收 0），缺 pangtong_lianhuan, pangtong_niepan
- `qianzhao` 牵招：未吸收（上游 2/2，已吸收 0），缺 qianzhao_weifu, qianzhao_kuansai
- `qinmi` 秦宓：部分吸收（上游 3/3，已吸收 1），缺 qinmi_zhuandui, qinmi_tianbian
- `xizhicai_mou` 谋戏志才：未吸收（上游 2/2，已吸收 0），缺 xizhicai_mou_xinchuan, xizhicai_mou_jinjin
- `xushu` 界徐庶：部分吸收（上游 3/3，已吸收 1），缺 xushu_qianxin, xushu_jianyan
- `caomao` 曹髦：部分吸收（上游 3/3，已吸收 2），缺 caomao_fensi
- `caoren` 曹仁：部分吸收（上游 2/2，已吸收 1），缺 caoren_jiewei
- `caoren_sp` SP曹仁：部分吸收（上游 2/2，已吸收 1），缺 caoren_weikui
- `caozhi_jie` 界曹植：部分吸收（上游 2/3，已吸收 1），缺 caozhi_jie_jiushi
- `cenhun` 岑昏：部分吸收（上游 2/2，已吸收 1），缺 cenhun_lianhuo
- `chengji` 成济：部分吸收（上游 2/2，已吸收 1），缺 chengji_chuming
- `chenlin` 陈琳：部分吸收（上游 2/2，已吸收 1），缺 chenlin_songci
- `dengzhi` 邓芝：部分吸收（上游 2/2，已吸收 1），缺 dengzhi_xiuhao
- `diaochan_jie` 界貂蝉：未吸收（上游 1/2，已吸收 0），缺 diaochan_jie_biyue
- `dongyun` 董允：部分吸收（上游 2/2，已吸收 1），缺 dongyun_bingzheng
- `ganning_shen` 神甘宁：部分吸收（上游 2/2，已吸收 1），缺 ganning_shen_jieying
- `guojia_jie` 界郭嘉：部分吸收（上游 2/2，已吸收 1），缺 guojia_jie_tiandu
- `hetaihou` 何太后：部分吸收（上游 2/2，已吸收 1），缺 hetaihou_zhendu
- `huanggai_jie` 界黄盖：部分吸收（上游 2/2，已吸收 1），缺 huanggai_zhaxiang
- `huangyueying_jie` 界黄月英：部分吸收（上游 2/2，已吸收 1），缺 huangyueying_jie_qicai
- `huatuo_jie` 界华佗：部分吸收（上游 3/3，已吸收 2），缺 huatuo_chuli
- `jianggan_mou` 谋蒋干：部分吸收（上游 2/2，已吸收 1），缺 jianggan_mou_mingfang
- `jiangwei_jie` 界姜维：部分吸收（上游 2/2，已吸收 1），缺 jiangwei_jie_zhiji
- `lifeng` 李丰：部分吸收（上游 2/2，已吸收 1），缺 lifeng_shuliang
- `lingju` 灵雎：部分吸收（上游 2/2，已吸收 1），缺 lingju_fenxin
- `lingtong_jie` 界凌统：未吸收（上游 1/1，已吸收 0），缺 lingtong_jie_xuanfeng
- `liuxie` 刘协：部分吸收（上游 2/2，已吸收 1），缺 liuxie_mizhao
- `luoxian` 罗宪：未吸收（上游 1/1，已吸收 0），缺 luoxian_daili
- `lusu_jie` 界鲁肃：部分吸收（上游 2/2，已吸收 1），缺 lusu_jie_haoshi
- `luzhi` 鲁芝：部分吸收（上游 2/2，已吸收 1），缺 luzhi_qingzhong
- `pangtong_sp` SP庞统：部分吸收（上游 3/3，已吸收 2），缺 pangtong_sp_zhanji
- `panjun` 潘濬：部分吸收（上游 2/2，已吸收 1），缺 panjun_gongqing
- `sunluyu` 孙鲁育：部分吸收（上游 2/3，已吸收 1），缺 sunluyu_meibu
- `sunqian_jie` 界孙乾：部分吸收（上游 2/2，已吸收 1），缺 sunqian_jie_shuomeng
- `weiyan` 魏延：未吸收（上游 1/2，已吸收 0），缺 weiyan_kuanggu
- `xizhicai` 戏志才：部分吸收（上游 3/3，已吸收 2），缺 xizhicai_tiandu
- `zhanghulelin` 张虎乐綝：部分吸收（上游 2/3，已吸收 1），缺 zhanghulelin_xiaoguo
- `zhaoyun_sp` SP赵云：部分吸收（上游 2/2，已吸收 1），缺 zhaoyun_sp_chongzhen
- `zhenghun` 郑浑：部分吸收（上游 2/2，已吸收 1），缺 zhenghun_pitian
- `zhoufei` 周妃：部分吸收（上游 2/2，已吸收 1），缺 zhoufei_liangyin
- `zhugejin_jing` 诸葛瑾-竞：部分吸收（上游 3/3，已吸收 2），缺 zhugejin_jing_huanshi
- `baoxin` 鲍信：上游无逻辑（上游 0/2，已吸收 0）
- `bulianshi_jie` 界步练师：已吸收（上游 2/2，已吸收 2）
- `caifuren` 蔡夫人：已吸收（上游 2/2，已吸收 2）
- `caifuren_jie` 界蔡夫人：已吸收（上游 2/2，已吸收 2）
- `caiwenji_jie` 界蔡文姬：已吸收（上游 2/2，已吸收 2）
- `caiwenji_sp` SP蔡文姬：已吸收（上游 1/2，已吸收 1）
- `caoang` 曹昂：已吸收（上游 1/1，已吸收 1）
- `caocao` 曹操：已吸收（上游 1/1，已吸收 1）
- `caocao_jie` 界曹操：已吸收（上游 2/3，已吸收 2）
- `caochong_jie` 界曹冲：已吸收（上游 2/2，已吸收 2）
- `caochun` 曹纯：已吸收（上游 1/1，已吸收 1）
- `caorui` 曹叡：已吸收（上游 2/2，已吸收 2）
- `caoshuang_mou` 谋曹爽：上游无逻辑（上游 0/2，已吸收 0）
- `caoxing` 曹性：已吸收（上游 1/2，已吸收 1）
- `caoxiu_jie` 界曹休：已吸收（上游 1/2，已吸收 1）
- `caozhang_jie` 界曹彰：已吸收（上游 1/1，已吸收 1）
- `chengong` 陈宫：已吸收（上游 2/2，已吸收 2）
- `chengong_jie` 界陈宫：已吸收（上游 2/2，已吸收 2）
- `chengpu` 程普：已吸收（上游 2/2，已吸收 2）
- `chengpu_jie` 界程普：已吸收（上游 2/2，已吸收 2）
- `chengui` 陈珪：已吸收（上游 1/2，已吸收 1）
- `chengyu` 程昱：已吸收（上游 2/2，已吸收 2）
- `chenqun` 陈群：已吸收（上游 1/2，已吸收 1）
- `chenqun_zu` 族陈群：上游无逻辑（上游 0/3，已吸收 0）
- `chentai_zu` 族陈泰：上游无逻辑（上游 0/3，已吸收 0）
- `cuiyan` 崔琰：上游无逻辑（上游 0/2，已吸收 0）
- `daqiao` 大乔：已吸收（上游 2/2，已吸收 2）
- `daqiao_jie` 界大乔：已吸收（上游 2/2，已吸收 2）
- `dengai` 界邓艾：已吸收（上游 3/3，已吸收 3）
- `dianwei_jie` 界典韦：已吸收（上游 1/2，已吸收 1）
- `diaochan` 貂蝉：已吸收（上游 2/2，已吸收 2）
- `dingfeng` 丁奉：已吸收（上游 2/2，已吸收 2）
- `dongcheng` 董承：已吸收（上游 1/1，已吸收 1）
- `duyu` 杜预：上游无逻辑（上游 0/2，已吸收 0）
- `fazheng` 法正：已吸收（上游 2/2，已吸收 2）
- `feiyi` 费祎：上游无逻辑（上游 0/2，已吸收 0）
- `fuhuanghou_jie` 界伏皇后：已吸收（上游 1/2，已吸收 1）
- `fuwan` 伏完：已吸收（上游 1/1，已吸收 1）
- `fuwan_jing` 伏完-竞：已吸收（上游 1/1，已吸收 1）
- `ganning` 甘宁：已吸收（上游 1/1，已吸收 1）
- `ganning_jie` 界甘宁：已吸收（上游 2/2，已吸收 2）
- `ganning_jing` 甘宁-竞：已吸收（上游 2/2，已吸收 2）
- `gaolan` 高览：上游无逻辑（上游 0/2，已吸收 0）
- `gaoshun_jie` 界高顺：已吸收（上游 2/2，已吸收 2）
- `gongsunyuan` 公孙渊：已吸收（上游 1/1，已吸收 1）
- `guanping` 关平：已吸收（上游 1/1，已吸收 1）
- `guanqiujian` 毌丘俭：已吸收（上游 2/2，已吸收 2）
- `guanyinping` 关银屏：已吸收（上游 2/3，已吸收 2）
- `guanyu` 关羽：已吸收（上游 2/2，已吸收 2）
- `guanyu_jie` 界关羽：已吸收（上游 2/2，已吸收 2）
- `guohuai_jie` 界郭淮：已吸收（上游 1/1，已吸收 1）
- `guojia` 郭嘉：已吸收（上游 2/2，已吸收 2）
- `guotu` 郭图逢纪：已吸收（上游 2/2，已吸收 2）
- `guyong` 顾雍：已吸收（上游 2/2，已吸收 2）
- `guyong_jie` 界顾雍：已吸收（上游 2/2，已吸收 2）
- `handang` 韩当：已吸收（上游 2/2，已吸收 2）
- `hanhaosihuan` 界韩浩史涣：已吸收（上游 1/2，已吸收 1）
- `haozhao` 郝昭：已吸收（上游 1/1，已吸收 1）
- `huanggai` 黄盖：已吸收（上游 1/1，已吸收 1）
- `huangquan_jing` 黄权-竞：已吸收（上游 2/2，已吸收 2）
- `huangyueying` 黄月英：已吸收（上游 2/2，已吸收 2）
- `huangzhong_jie` 界黄忠：已吸收（上游 1/1，已吸收 1）
- `huatuo` 华佗：已吸收（上游 2/2，已吸收 2）
- `huaxiong_jie` 界华雄：已吸收（上游 1/2，已吸收 1）
- `huban` 胡班：已吸收（上游 1/1，已吸收 1）
- `jianggan` 蒋干：已吸收（上游 2/2，已吸收 2）
- `jiangqin` 蒋钦：已吸收（上游 1/2，已吸收 1）
- `jiangwan_jing` 蒋琬-竞：已吸收（上游 2/2，已吸收 2）
- `jiangwei` 姜维：已吸收（上游 2/2，已吸收 2）
- `jiangwei_mou` 谋姜维：上游无逻辑（上游 0/2，已吸收 0）
- `jianyong` 界简雍：上游无逻辑（上游 0/2，已吸收 0）
- `jiaxu` 贾诩：已吸收（上游 3/3，已吸收 3）
- `jiaxu_jie` 界贾诩：已吸收（上游 3/3，已吸收 3）
- `jushou` 沮授：已吸收（上游 2/2，已吸收 2）
- `jushou_jie` 界沮授：已吸收（上游 2/2，已吸收 2）
- `jushou_mou` 谋沮授：上游无逻辑（上游 0/2，已吸收 0）
- `kanze` 阚泽：已吸收（上游 2/2，已吸收 2）
- `kuailiangkuaiyue` 蒯良蒯越：已吸收（上游 1/2，已吸收 1）
- `lidian_ji` 骥李典：上游无逻辑（上游 0/2，已吸收 0）
- `lidian_jie` 界李典：已吸收（上游 2/2，已吸收 2）
- `lingcao` 凌操：上游无逻辑（上游 0/1，已吸收 0）
- `lingtong` 凌统：已吸收（上游 1/1，已吸收 1）
- `liru` 界李儒：已吸收（上游 3/3，已吸收 3）
- `lisu` 李肃：已吸收（上游 2/2，已吸收 2）
- `litong` 李通：已吸收（上游 1/1，已吸收 1）
- `liubei` 刘备：已吸收（上游 1/1，已吸收 1）
- `liubei_jie` 界刘备：已吸收（上游 1/1，已吸收 1）
- `liubei_shen` 神刘备：已吸收（上游 1/2，已吸收 1）
- `liuchen` 界刘谌：已吸收（上游 1/1，已吸收 1）
- `liufeng_jie` 界刘封：已吸收（上游 1/2，已吸收 1）
- `liushan` 刘禅：已吸收（上游 1/2，已吸收 1）
- `liuyan` 刘焉：已吸收（上游 2/2，已吸收 2）
- `liyan` 李严：已吸收（上游 1/2，已吸收 1）
- `luji` 陆绩：已吸收（上游 1/3，已吸收 1）
- `lujing_zu` 族陆景：上游无逻辑（上游 0/3，已吸收 0）
- `lukai` 陆凯：已吸收（上游 1/2，已吸收 1）
- `lukang` 陆抗：上游无逻辑（上游 0/2，已吸收 0）
- `lukang_zu` 族陆康：上游无逻辑（上游 0/3，已吸收 0）
- `luxun_jie` 界陆逊：已吸收（上游 2/2，已吸收 2）
- `luyusheng_zu` 族陆郁生：上游无逻辑（上游 0/3，已吸收 0）
- `lvbu` 吕布：已吸收（上游 1/1，已吸收 1）
- `lvbu_jie` 界吕布：已吸收（上游 2/2，已吸收 2）
- `lvbu_jing` 吕布-竞：已吸收（上游 2/3，已吸收 2）
- `lvfan` 吕范：上游无逻辑（上游 0/2，已吸收 0）
- `machao` 马超：已吸收（上游 2/2，已吸收 2）
- `machao_jie` 界马超：已吸收（上游 2/2，已吸收 2）
- `machao_sp` SP马超：上游无逻辑（上游 0/2，已吸收 0）
- `machao_zhuan` 转马超：已吸收（上游 1/2，已吸收 1）
- `madai` 界马岱：已吸收（上游 2/2，已吸收 2）
- `manchong` 满宠：已吸收（上游 2/2，已吸收 2）
- `masu` 马谡：已吸收（上游 2/2，已吸收 2）
- `mazhong` 马忠：已吸收（上游 1/1，已吸收 1）
- `mengda` 孟达：上游无逻辑（上游 0/1，已吸收 0）
- `menghuo_sp` SP孟获：已吸收（上游 2/2，已吸收 2）
- `mizhu` 糜竺：上游无逻辑（上游 0/2，已吸收 0）
- `pangde` 庞德：已吸收（上游 1/2，已吸收 1）
- `pangde_jie` 界庞德：已吸收（上游 1/2，已吸收 1）
- `peixiu` 裴秀：上游无逻辑（上游 0/2，已吸收 0）
- `pengyang` 彭羕：上游无逻辑（上游 0/3，已吸收 0）
- `qiaozhou` 谯周：已吸收（上游 1/2，已吸收 1）
- `qinlang` 秦朗：已吸收（上游 1/1，已吸收 1）
- `quancong` 界全琮：已吸收（上游 2/2，已吸收 2）
- `quhuang` 屈晃：上游无逻辑（上游 0/2，已吸收 0）
- `quyi` 麹义：已吸收（上游 2/2，已吸收 2）
- `shamoke` 沙摩柯：已吸收（上游 1/1，已吸收 1）
- `shanzhanghe` 闪张郃：已吸收（上游 1/2，已吸收 1）
- `shanzhangliao` 闪张辽：上游无逻辑（上游 0/2，已吸收 0）
- `shanzhaoyun` 闪赵云：上游无逻辑（上游 0/2，已吸收 0）
- `shenlusu` 神鲁肃：上游无逻辑（上游 0/3，已吸收 0）
- `shenzhaoyun` 神赵云：已吸收（上游 2/2，已吸收 2）
- `simayi` 司马懿：已吸收（上游 2/2，已吸收 2）
- `simayi_jing` 司马懿-竞：已吸收（上游 2/3，已吸收 2）
- `simayi_shen` 神司马懿：已吸收（上游 3/3，已吸收 3）
- `sunce` 孙策：已吸收（上游 2/2，已吸收 2）
- `sunce_jie` 界孙策：已吸收（上游 2/2，已吸收 2）
- `sunchen` 孙綝：上游无逻辑（上游 0/2，已吸收 0）
- `sunchen_shi` 势孙綝：上游无逻辑（上游 0/2，已吸收 0）
- `sundeng` 孙登：已吸收（上游 1/1，已吸收 1）
- `sunjian` 孙坚：已吸收（上游 1/1，已吸收 1）
- `sunjian_jie` 界孙坚：已吸收（上游 1/2，已吸收 1）
- `sunqian` 孙乾：已吸收（上游 2/2，已吸收 2）
- `sunquan` 孙权：已吸收（上游 1/1，已吸收 1）
- `sunquan_jing` 孙权-竞：已吸收（上游 1/1，已吸收 1）
- `sunquan_shen` 神孙权：上游无逻辑（上游 0/2，已吸收 0）
- `sunshangxiang` 孙尚香：已吸收（上游 2/2，已吸收 2）
- `sunshangxiang_jie` 界孙尚香：已吸收（上游 2/2，已吸收 2）
- `sunshangxiang_sp` SP孙尚香：已吸收（上游 2/2，已吸收 2）
- `sunshao` 孙邵：已吸收（上游 2/2，已吸收 2）
- `sunxiu` 孙休：已吸收（上游 2/2，已吸收 2）
- `taishici_jie` 界太史慈：已吸收（上游 1/2，已吸收 1）
- `tianchou` 田畴：上游无逻辑（上游 0/1，已吸收 0）
- `tianfeng_shi` 势田丰：已吸收（上游 2/2，已吸收 2）
- `wangguang_zu` 族王广：已吸收（上游 1/3，已吸收 1）
- `wanghun_zu` 族王浑：上游无逻辑（上游 0/3，已吸收 0）
- `wangji` 王基：已吸收（上游 2/2，已吸收 2）
- `wangling_zu` 族王凌：上游无逻辑（上游 0/2，已吸收 0）
- `wanglun_zu` 族王沦：上游无逻辑（上游 0/3，已吸收 0）
- `wangping` 王平：已吸收（上游 1/2，已吸收 1）
- `wangyi` 王异：已吸收（上游 2/2，已吸收 2）
- `wangyi_jie` 界王异：已吸收（上游 2/2，已吸收 2）
- `wenpin` 文聘：已吸收（上游 1/1，已吸收 1）
- `wenpin_jing` 文聘-竞：已吸收（上游 1/1，已吸收 1）
- `wenyang` 文鸯：已吸收（上游 1/3，已吸收 1）
- `wolong` 卧龙诸葛：已吸收（上游 3/3，已吸收 3）
- `wujing` 吴景：上游无逻辑（上游 0/2，已吸收 0）
- `wuxian_zu` 族吴苋：上游无逻辑（上游 0/3，已吸收 0）
- `wuyan` 吾彦：已吸收（上游 1/1，已吸收 1）
- `xiahoudun` 夏侯惇：已吸收（上游 1/1，已吸收 1）
- `xiahoudun_jing` 夏侯惇-竞：已吸收（上游 2/2，已吸收 2）
- `xiahoushi` 夏侯氏：已吸收（上游 2/2，已吸收 2）
- `xiahouyuan` 夏侯渊：已吸收（上游 1/1，已吸收 1）
- `xiahouyuan_jie` 界夏侯渊：已吸收（上游 1/2，已吸收 1）
- `xiaoqiao` 小乔：已吸收（上游 2/2，已吸收 2）
- `xizheng` 郤正：上游无逻辑（上游 0/2，已吸收 0）
- `xuchu_jie` 界许褚：已吸收（上游 1/1，已吸收 1）
- `xuezong` 薛综：已吸收（上游 2/2，已吸收 2）
- `xuhuang_jie` 界徐晃：已吸收（上游 1/2，已吸收 1）
- `xuhuang_jing` 徐晃-竞：已吸收（上游 1/1，已吸收 1）
- `xuhuang_xing` 星徐晃：已吸收（上游 1/1，已吸收 1）
- `xujing` 许靖：已吸收（上游 2/2，已吸收 2）
- `xuncai_zu` 族荀采：上游无逻辑（上游 0/4，已吸收 0）
- `xunchen_zu` 族荀谌：上游无逻辑（上游 0/3，已吸收 0）
- `xunyou` 界荀攸：已吸收（上游 2/2，已吸收 2）
- `xunyou_zu` 族荀攸：上游无逻辑（上游 0/2，已吸收 0）
- `xunyu` 界荀彧：已吸收（上游 2/2，已吸收 2）
- `xushao` 许劭：已吸收（上游 1/1，已吸收 1）
- `xushao_jie` 界许劭：已吸收（上游 1/2，已吸收 1）
- `xuyou` 许攸：上游无逻辑（上游 0/3，已吸收 0）
- `xuyou_cheng` 承许攸：已吸收（上游 1/3，已吸收 1）
- `yanghu` 羊祜：上游无逻辑（上游 0/3，已吸收 0）
- `yangxiu_zu` 族杨修：上游无逻辑（上游 0/3，已吸收 0）
- `yangyan` 杨艳：上游无逻辑（上游 0/2，已吸收 0）
- `yangzhong_zu` 族杨众：上游无逻辑（上游 0/3，已吸收 0）
- `yanliangwenchou_jie` 界颜良文丑：已吸收（上游 1/1，已吸收 1）
- `yanyan` 严颜：已吸收（上游 1/1，已吸收 1）
- `yanyan_jie` 界严颜：已吸收（上游 1/1，已吸收 1）
- `yuejin` 乐进：已吸收（上游 1/1，已吸收 1）
- `yufan` 虞翻：已吸收（上游 2/2，已吸收 2）
- `yufan_jie` 界虞翻：已吸收（上游 2/2，已吸收 2）
- `yujin_mou` 谋于禁：已吸收（上游 1/2，已吸收 1）
- `zhangchunhua_jie` 界张春华：已吸收（上游 2/3，已吸收 2）
- `zhangfei` 张飞：已吸收（上游 1/1，已吸收 1）
- `zhangfei_jie` 界张飞：已吸收（上游 2/2，已吸收 2）
- `zhanghe_jing` 张郃-竞：已吸收（上游 1/1，已吸收 1）
- `zhanghe_sp` SP张郃：已吸收（上游 1/1，已吸收 1）
- `zhanghua` 张华：上游无逻辑（上游 0/3，已吸收 0）
- `zhangjiao` 张角：已吸收（上游 2/2，已吸收 2）
- `zhangjiao_jie` 界张角：已吸收（上游 2/2，已吸收 2）
- `zhangliao` 张辽：已吸收（上游 1/1，已吸收 1）
- `zhangliao_jie` 界张辽：已吸收（上游 1/1，已吸收 1）
- `zhangmancheng` 张曼成：上游无逻辑（上游 0/2，已吸收 0）
- `zhangsong_jie` 界张松：已吸收（上游 1/2，已吸收 1）
- `zhangxiu` 张绣：已吸收（上游 2/2，已吸收 2）
- `zhangyi` 张翼：上游无逻辑（上游 0/1，已吸收 0）
- `zhangyi_jing` 张翼-竞：上游无逻辑（上游 0/2，已吸收 0）
- `zhangzhaozhanghong_jie` 界张昭张纮：已吸收（上游 2/2，已吸收 2）
- `zhaoyan` 赵俨：已吸收（上游 1/1，已吸收 1）
- `zhaoyan_jing` 赵俨-竞：上游无逻辑（上游 0/2，已吸收 0）
- `zhaoyun_jing` 赵云-竞：已吸收（上游 2/2，已吸收 2）
- `zhenji` 甄姬：已吸收（上游 2/2，已吸收 2）
- `zhenji_jie` 界甄姬：已吸收（上游 2/2，已吸收 2）
- `zhonghui_jie` 界钟会：已吸收（上游 2/2，已吸收 2）
- `zhonghui_zu` 族钟会：上游无逻辑（上游 0/3，已吸收 0）
- `zhongyan` 钟琰：上游无逻辑（上游 0/2，已吸收 0）
- `zhongyao` 钟繇：已吸收（上游 2/2，已吸收 2）
- `zhongyao_zu` 族钟繇：已吸收（上游 1/3，已吸收 1）
- `zhongyu_zu` 族钟毓：已吸收（上游 1/3，已吸收 1）
- `zhoubuyi` 周不疑：上游无逻辑（上游 0/2，已吸收 0）
- `zhoucang` 周仓：已吸收（上游 1/1，已吸收 1）
- `zhoucang_jie` 界周仓：已吸收（上游 1/1，已吸收 1）
- `zhouchu` 周处：已吸收（上游 1/2，已吸收 1）
- `zhoufang` 周鲂：已吸收（上游 2/2，已吸收 2）
- `zhoutai` 周泰：已吸收（上游 2/2，已吸收 2）
- `zhouyu` 周瑜：已吸收（上游 2/2，已吸收 2）
- `zhouyu_jie` 界周瑜：已吸收（上游 2/2，已吸收 2）
- `zhugejin` 诸葛瑾：已吸收（上游 3/3，已吸收 3）
- `zhugeke` 诸葛恪：已吸收（上游 2/2，已吸收 2）
- `zhugeliang` 诸葛亮：已吸收（上游 2/2，已吸收 2）
- `zhugeliang_jie` 界诸葛亮：已吸收（上游 2/2，已吸收 2）
- `zhugezhan` 诸葛瞻：已吸收（上游 2/2，已吸收 2）
- `zhuhuan` 界朱桓：已吸收（上游 2/2，已吸收 2）
- `zhuran_jie` 界朱然：已吸收（上游 1/1，已吸收 1）
- `zhurong_jie` 界祝融：已吸收（上游 1/3，已吸收 1）
- `zhuzhi` 朱治：已吸收（上游 1/1，已吸收 1）
- `zumao` 祖茂：已吸收（上游 2/2，已吸收 2）
