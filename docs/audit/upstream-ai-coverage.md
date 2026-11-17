# 上游逐将 AI 覆盖清单

> 生成命令：`node client/scripts/audit/upstream-ai-inventory.mjs`
> 上游目录：`C:/softwares/games/QSanguosha2026-11/lua/ai`
> 口径：按技能 token（完整 id / 去武将前缀 / nos+技能）在上游 Lua 文本中的出现判断“有可移植逻辑”，不代表本项目已移植。

## 总览

- classic2013：32 将，32 将有上游命中，31 将全部技能有命中
- balance：40 将，40 将有上游命中，34 将全部技能有命中
- balance_ext：60 将，59 将有上游命中，52 将全部技能有命中
- brawl：223 将，181 将有上游命中，140 将全部技能有命中

## 统率三军（classic2013）

| 武将 | 技能命中 | 上游主要文件 | 待补技能 |
| --- | ---: | --- | --- |
| 郭嘉 `guojia` | 2/2 | sp-ai.lua, standard-ai.lua | — |
| 刘备 `liubei` | 1/1 | standard-ai.lua | — |
| 小乔 `xiaoqiao` | 2/2 | fire-ai.lua, sp-ai.lua | — |
| 诸葛瑾-竞 `zhugejin_jing` | 3/3 | special3v3-ai.lua | — |
| 司马懿 `simayi` | 2/2 | standard-ai.lua, smart-ai.lua | — |
| 孙权 `sunquan` | 1/1 | smart-ai.lua | — |
| 黄月英 `huangyueying` | 2/2 | smart-ai.lua, yjcm2015-ai.lua | — |
| 黄盖 `huanggai` | 1/1 | smart-ai.lua | — |
| 甄姬 `zhenji` | 2/2 | sp-ai.lua, standard-ai.lua | — |
| 姜维 `jiangwei` | 2/2 | mountain-ai.lua, standard-ai.lua | — |
| 周瑜 `zhouyu` | 2/2 | imagine-ai.lua, standard-ai.lua | — |
| 张飞 `zhangfei` | 1/1 | smart-ai.lua | — |
| 夏侯渊 `xiahouyuan` | 1/1 | mountain-ai.lua | — |
| 关羽 `guanyu` | 2/2 | standard-ai.lua, special3v3-ai.lua | — |
| 吕布 `lvbu` | 1/1 | standard_cards-ai.lua | — |
| 马超 `machao` | 2/2 | sp-ai.lua | — |
| 庞德 `pangde` | 1/2 | sp-ai.lua | pangde_jianchu |
| 贾诩 `jiaxu` | 3/3 | hulaoguan-ai.lua, chat-ai.lua, hegemony-ai.lua | — |
| 貂蝉 `diaochan` | 2/2 | standard-ai.lua | — |
| 大乔 `daqiao` | 2/2 | smart-ai.lua, standard-ai.lua | — |
| 甘宁 `ganning` | 1/1 | smart-ai.lua | — |
| 诸葛亮 `zhugeliang` | 2/2 | joyequip-ai.lua, standard-ai.lua | — |
| 徐晃-竞 `xuhuang_jing` | 1/1 | smart-ai.lua | — |
| 文聘-竞 `wenpin_jing` | 1/1 | sp-ai.lua | — |
| 张辽 `zhangliao` | 1/1 | mountain-ai.lua | — |
| 曹操 `caocao` | 1/1 | standard-ai.lua | — |
| 夏侯惇 `xiahoudun` | 1/1 | standard-ai.lua | — |
| 孙策 `sunce` | 2/2 | mountain-ai.lua, smart-ai.lua | — |
| 孙坚 `sunjian` | 1/1 | thicket-ai.lua | — |
| 华佗 `huatuo` | 2/2 | standard-ai.lua | — |
| 赵云-竞 `zhaoyun_jing` | 2/2 | standard-ai.lua, smart-ai.lua | — |
| 孙尚香 `sunshangxiang` | 2/2 | smart-ai.lua, standard-ai.lua | — |

## 全部武将缺口（按缺口数排序）

- `xuncai_zu` 族荀采：0/4，缺 xuncai_zu_lieshi, xuncai_zu_dianzhan, xuncai_zu_huanyin, xuncai_zu_daojie
- `chenqun_zu` 族陈群：0/3，缺 chenqun_zu_gezhi, chenqun_zu_mingdian, chen_zu_shize
- `chentai_zu` 族陈泰：0/3，缺 chentai_zu_fenjian, chentai_zu_dongxu, chen_zu_shize
- `lujing_zu` 族陆景：0/3，缺 lujing_zu_tanfeng, lujing_zu_juewei, lu_zu_zelie
- `lukang_zu` 族陆康：0/3，缺 lukang_zu_xiubei, lukang_zu_gucheng, lu_zu_zelie
- `luyusheng_zu` 族陆郁生：0/3，缺 luyusheng_zu_shixi, luyusheng_zu_jianbai, lu_zu_zelie
- `shenlusu` 神鲁肃：0/3，缺 shenlusu_tamo, shenlusu_dingzhou, shenlusu_zhimeng
- `wanghun_zu` 族王浑：0/3，缺 wanghun_zu_fuxun, wanghun_zu_chenya, wangling_zu_zhongliu
- `wanglun_zu` 族王沦：0/3，缺 wanglun_zu_qiuxin, wanglun_zu_jianyuan, wangling_zu_zhongliu
- `wuxian_zu` 族吴苋：0/3，缺 wuxian_zu_yirong, wuxian_zu_guixiang, wuxian_zu_muyin
- `xunchen_zu` 族荀谌：0/3，缺 xunchen_zu_sankuang, xunchen_zu_beishi, xunchen_zu_daojie
- `xuyou` 许攸：0/3，缺 xuyou_chenglue, xuyou_shicai, xuyou_cunmu
- `yangxiu_zu` 族杨修：0/3，缺 yangxiu_zu_jiewu, yangxiu_zu_gaoshi, yang_zu_quhuo
- `yangzhong_zu` 族杨众：0/3，缺 yangzhong_zu_juetu, yangzhong_zu_kudu, yang_zu_quhuo
- `zhanghua` 张华：0/3，缺 zhanghua_bihun, zhanghua_jianhe, zhanghua_chuanwu
- `zhonghui_zu` 族钟会：0/3，缺 zhonghui_zu_yuzhi, zhonghui_zu_xieshu, zhonghui_zu_baozu
- `baoxin` 鲍信：0/2，缺 baoxin_taotao, baoxin_yimou
- `caoshuang_mou` 谋曹爽：0/2，缺 caoshuang_mou_jianzhuan, caoshuang_mou_fanshi
- `cuiyan` 崔琰：0/2，缺 cuiyan_yajun, cuiyan_zundi
- `feiyi` 费祎：0/2，缺 feiyi_yanru, feiyi_hezhong
- `gaolan` 高览：0/2，缺 gaolan_jungong, gaolan_dengli
- `jiangwei_mou` 谋姜维：0/2，缺 jiangwei_mou_zhuri, jiangwei_mou_ranji
- `jianyong` 界简雍：0/2，缺 jianyong_qiaoshuo, jianyong_zongshi
- `lidian_ji` 骥李典：0/2，缺 lidian_ji_duanjin, lidian_ji_kaigong
- `luji` 陆绩：1/3，缺 luji_huaiyu, luji_yili
- `lukang` 陆抗：0/2，缺 lukang_keshou, lukang_zhuwei
- `lvfan` 吕范：0/2，缺 lvfan_diaodu, lvfan_diancai
- `machao_sp` SP马超：0/2，缺 machao_sp_zhuiji, machao_sp_shicou
- `mizhu` 糜竺：0/2，缺 mizhu_ziyuan, mizhu_jujia
- `peixiu` 裴秀：0/2，缺 peixiu_xingtu, peixiu_juezhi
- `quhuang` 屈晃：0/2，缺 quhuang_qiejian, quhuang_nishou
- `shanzhaoyun` 闪赵云：0/2，缺 shanzhaoyun_longlin, shanzhaoyun_zhendan
- `sunchen` 孙綝：0/2，缺 sunchen_zigu, sunchen_zuowei
- `sunchen_shi` 势孙綝：0/2，缺 sunchen_shi_nigu, sunchen_shi_lulian
- `sunquan_shen` 神孙权：0/2，缺 sunquan_shen_yuheng, sunquan_shen_dianli
- `wangguang_zu` 族王广：1/3，缺 wangguang_zu_lilun, wangling_zu_zhongliu
- `wangling_zu` 族王凌：0/2，缺 wangling_zu_bolong, wangling_zu_zhongliu
- `wenyang` 文鸯：1/3，缺 wenyang_qiujue, wenyang_zhuifeng
- `wujing` 吴景：0/2，缺 wujing_heji, wujing_liubing
- `xunyou_zu` 族荀攸：0/2，缺 xunyou_zu_baichu, xunyou_zu_daojie
- `zhangmancheng` 张曼成：0/2，缺 zhangmancheng_luecheng, zhangmancheng_zhongji
- `zhongyao_zu` 族钟繇：1/3，缺 zhongyao_zu_chengqi, zhongyao_zu_baozu
- `zhongyu_zu` 族钟毓：1/3，缺 zhongyu_zu_huanghan, zhongyu_zu_baozu
- `zhurong_jie` 界祝融：1/3，缺 zhurong_lierend, zhurong_changbiao
- `caiwenji_sp` SP蔡文姬：1/2，缺 caiwenji_sp_moshi
- `caocao_jie` 界曹操：2/3，缺 caocao_jie_shuzhi
- `caoxing` 曹性：1/2，缺 caoxing_zhanwan
- `caoxiu_jie` 界曹休：1/2，缺 caoxiu_qianju
- `chenqun` 陈群：1/2，缺 chenqun_pindi
- `dianwei_jie` 界典韦：1/2，缺 dianwei_jie_ninge
- `diaochan_jie` 界貂蝉：1/2，缺 diaochan_jie_qiaoji
- `dongzhuo` 界董卓：2/3，缺 dongzhuo_banghuai
- `fuhuanghou_jie` 界伏皇后：1/2，缺 fuhuanghou_xuanqiu
- `guanyinping` 关银屏：2/3，缺 guanyinping_huxiao
- `hanhaosihuan` 界韩浩史涣：1/2，缺 hanhaosihuan_yonglue
- `huaxiong_jie` 界华雄：1/2，缺 huaxiong_shizhan
- `jiangqin` 蒋钦：1/2，缺 jiangqin_jianyi
- `kuailiangkuaiyue` 蒯良蒯越：1/2，缺 kuailiang_jiandjiang
- `lingcao` 凌操：0/1，缺 lingcao_dufeng
- `liubei_shen` 神刘备：1/2，缺 liubei_shen_longnu
- `liufeng_jie` 界刘封：1/2，缺 liufeng_qinling
- `liushan` 刘禅：1/2，缺 liushan_xangle
- `liyan` 李严：1/2，缺 liyan_fulin
- `lvbu_jing` 吕布-竞：2/3，缺 lvbu_jing_xiaoxiong
- `machao_zhuan` 转马超：1/2，缺 machao_zhuan_zhuiming
- `mengda` 孟达：0/1，缺 mengda_goude
- `pangde` 庞德：1/2，缺 pangde_jianchu
- `pangde_jie` 界庞德：1/2，缺 pangde_jie_jianchu
- `qiaozhou` 谯周：1/2，缺 qiaozhou_xingbu
- `simayi_jing` 司马懿-竞：2/3，缺 simayi_jing_cangqi
- `sunjian_jie` 界孙坚：1/2，缺 sunjian_wulie
- `sunluyu` 孙鲁育：2/3，缺 sunluyu_zhixi
- `taishici_jie` 界太史慈：1/2，缺 taishici_hanzhan
- `tianchou` 田畴：0/1，缺 tianchou_shandao
- `wangping` 王平：1/2，缺 wangping_binglue
- `weiyan` 魏延：1/2，缺 weiyan_qimou
- `xiahouyuan_jie` 界夏侯渊：1/2，缺 xiahouyuan_shebian
- `xuhuang_jie` 界徐晃：1/2，缺 xuhuang_jiezi
- `xushao_jie` 界许劭：1/2，缺 xushao_jie_yingmen
- `yujin_mou` 谋于禁：1/2，缺 yujin_mou_xiayuan
