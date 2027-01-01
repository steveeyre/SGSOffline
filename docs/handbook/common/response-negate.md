---
schema: 3
id: response-negate
title: 响应与无懈
status: auto-draft
sourceHash: 7866f2b4f6bcb8c1bad08bfb782abb039553e900a3e323e2cfae3a693b81c16c
---

# 通用操作逻辑：响应与无懈

> 已内化通用口径：跨武将复用的基础判断直接作为操作逻辑生效，无需逐条确认；具体技能机制仍以对应武将卡与 `generals.ts` 为准，发现例外时再写作者注解覆盖。

## 核心口径

响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。

## 已内化通用口径（无需逐条确认）

- 【闪】优先用于保住关键角色/防致命伤害；面对必掉血但可接受的小伤害，可留闪给后续连杀。
- 无懈优先保护核心收益/关键锦囊（乐/兵粮/顺手/群体锦囊），不要为了无关痛痒的牌交无懈。
- 响应前先看谁还有后续牌/无懈链：先手无懈可能被反无懈，关键团战要算双方剩余无懈。
- 桃/救援只在能切实保住核心或避免崩盘时出；敌方濒死一般不出桃（除非有特殊收益）。
- 响应类技能（视为闪/无懈/杀）注意触发条件与每回合限一次。

## 自动断言建议（开发项）

- 检查无懈目标与响应顺序是否按收益价值而非默认首个目标。
- 为“是否救敌人/是否交桃”补反例断言。

## 关联的已生成武将卡

- [SP蔡文姬（caiwenji_sp）](../generals/caiwenji_sp.md)
- [谋曹仁（caoren_mou）](../generals/caoren_mou.md)
- [曹真（caozhen）](../generals/caozhen.md)
- [SP曹真（caozhen_sp）](../generals/caozhen_sp.md)
- [昌豨（changxi）](../generals/changxi.md)
- [陈登（chendeng）](../generals/chendeng.md)
- [成济（chengji）](../generals/chengji.md)
- [陈宫 / 界陈宫（chengong）](../generals/chengong&chengong_jie.md)
- [SP陈宫（chengong_sp）](../generals/chengong_sp.md)
- [程普 / 界程普（chengpu）](../generals/chengpu&chengpu_jie.md)
- [程昱（chengyu）](../generals/chengyu.md)
- [SP程昱（chengyu_sp）](../generals/chengyu_sp.md)
- [族陈群（chenqun_zu）](../generals/chenqun_zu.md)
- [族陈泰（chentai_zu）](../generals/chentai_zu.md)
- [陈祗（chenzhi）](../generals/chenzhi.md)
- [谋淳于琼（chunyuqiong_mou）](../generals/chunyuqiong_mou.md)
- [闪邓艾（dengai_shan）](../generals/dengai_shan.md)
- [貂蝉 / 界貂蝉（diaochan）](../generals/diaochan&diaochan_jie.md)
- [丁奉 / 界丁奉（dingfeng）](../generals/dingfeng&dingfeng_jie.md)
- [董白（dongbai）](../generals/dongbai.md)
- [董和（donghe）](../generals/donghe.md)
- [董允（dongyun）](../generals/dongyun.md)
- [星董允（dongyun_xing）](../generals/dongyun_xing.md)
- [董昭（dongzhao）](../generals/dongzhao.md)
- [傅佥（fuqian）](../generals/fuqian.md)
- [傅肜（furong）](../generals/furong.md)
- [伏完 / 界伏完（fuwan）](../generals/fuwan&fuwan_jie.md)
- [界甘宁（ganning_jie）](../generals/ganning_jie.md)
- [管亥（guanhai）](../generals/guanhai.md)
- [管宁（guanning）](../generals/guanning.md)
- [界关平（guanping_jie）](../generals/guanping_jie.md)
- [SP关平（guanping_sp）](../generals/guanping_sp.md)
- [关银屏（guanyinping）](../generals/guanyinping.md)
- [关羽 / 界关羽（guanyu）](../generals/guanyu&guanyu_jie.md)
- [谋关羽（guanyu_mou）](../generals/guanyu_mou.md)
- [SP关羽（guanyu_sp）](../generals/guanyu_sp.md)
- [SP郭嘉（guojia_sp）](../generals/guojia_sp.md)
- [郭图（guotu）](../generals/guotu.md)
- [界郭图逢纪（guotu_jie）](../generals/guotu_jie.md)
- [花鬘（huaman）](../generals/huaman.md)
- [界黄盖（huanggai_jie）](../generals/huanggai_jie.md)
- [谋黄权（huangquan_mou）](../generals/huangquan_mou.md)
- [界黄忠（huangzhong_jie）](../generals/huangzhong_jie.md)
- [星黄忠（huangzhong_xing）](../generals/huangzhong_xing.md)
- [势黄祖（huangzu_shi）](../generals/huangzu_shi.md)
- [华佗 / 界华佗（huatuo）](../generals/huatuo&huatuo_jie.md)
- [神姜维（jiangwei_shen）](../generals/jiangwei_shen.md)
- [贾诩 / 界贾诩 / SP贾诩（jiaxu）](../generals/jiaxu&jiaxu_jie&jiaxu_sp.md)
- [乐綝（lechen）](../generals/lechen.md)
- [廖化（liaohua）](../generals/liaohua.md)
- [SP刘备（liubei_sp）](../generals/liubei_sp.md)
- [界刘谌（liuchen）](../generals/liuchen.md)
- [刘兰芝（liulanzhi）](../generals/liulanzhi.md)
- [刘伶（liuling）](../generals/liuling.md)
- [刘琦（liuqi）](../generals/liuqi.md)
- [界刘禅（liushan_jie）](../generals/liushan_jie.md)
- [刘协（liuxie）](../generals/liuxie.md)
- [刘繇（liuyao）](../generals/liuyao.md)
- [李异谢旌（liyixiejing）](../generals/liyixiejing.md)
- [族陆景（lujing_zu）](../generals/lujing_zu.md)
- [陆凯（lukai）](../generals/lukai.md)
- [SP鲁肃（lusu_sp）](../generals/lusu_sp.md)
- [陆逊 / 界陆逊（luxun）](../generals/luxun&luxun_jie.md)
- [闪陆逊（luxun_shan）](../generals/luxun_shan.md)
- [鲁芝（luzhi）](../generals/luzhi.md)
- [吕伯奢（lvboshe）](../generals/lvboshe.md)
- [吕布 / 界吕布 / 吕布-竞（lvbu）](../generals/lvbu&lvbu_jie&lvbu_jing.md)
- [谋吕布（lvbu_mou）](../generals/lvbu_mou.md)
- [神吕布（lvbu_shen）](../generals/lvbu_shen.md)
- [界吕蒙（lvmeng_jie）](../generals/lvmeng_jie.md)
- [谋吕蒙（lvmeng_mou）](../generals/lvmeng_mou.md)
- [马超 / 界马超 / 谋马超（machao）](../generals/machao&machao_jie&machao_mou.md)
- [闪马超（machao_shan）](../generals/machao_shan.md)
- [界马岱（madai）](../generals/madai.md)
- [马伦（malun）](../generals/malun.md)
- [谋马谡（masu_mou）](../generals/masu_mou.md)
- [界孟获（menghuo_jie）](../generals/menghuo_jie.md)
- [谋孟获（menghuo_mou）](../generals/menghuo_mou.md)
- [庞淯（pang_yu）](../generals/pang_yu.md)
- [庞德 / 界庞德（pangde）](../generals/pangde&pangde_jie.md)
- [逄纪（pangji）](../generals/pangji.md)
- [彭羕（pengyang）](../generals/pengyang.md)
- [秦宓（qinmi）](../generals/qinmi.md)
- [界全琮（quancong）](../generals/quancong.md)
- [麹义（quyi）](../generals/quyi.md)
- [沙摩柯（shamoke）](../generals/shamoke.md)
- [司马懿 / 司马懿-竞（simayi）](../generals/simayi&simayi_jing.md)
- [SP司马懿（simayi_sp）](../generals/simayi_sp.md)
- [孙綝（sunchen）](../generals/sunchen.md)
- [界孙鲁班（sunluban_jie）](../generals/sunluban_jie.md)
- [孙鲁育（sunluyu）](../generals/sunluyu.md)
- [唐周（tang_zhou）](../generals/tang_zhou.md)
- [田丰（tianfeng）](../generals/tianfeng.md)
- [谋田丰（tianfeng_mou）](../generals/tianfeng_mou.md)
- [王必（wangbi）](../generals/wangbi.md)
- [王异 / 界王异（wangyi）](../generals/wangyi&wangyi_jie.md)
- [王越（wangyue）](../generals/wangyue.md)
- [族王允（wangyun_zu）](../generals/wangyun_zu.md)
- [卫瓘（weiguan）](../generals/weiguan.md)
- [势魏延（weiyan_shi）](../generals/weiyan_shi.md)
- [文聘 / 文聘-竞（wenpin）](../generals/wenpin&wenpin_jing.md)
- [文钦（wenqin）](../generals/wenqin.md)
- [界卧龙诸葛（wolong_jie）](../generals/wolong_jie.md)
- [夏侯荣（xiahourong）](../generals/xiahourong.md)
- [星甘宁（xingganning）](../generals/xingganning.md)
- [SP薛灵芸（xuelingyun_sp）](../generals/xuelingyun_sp.md)
- [薛综（xuezong）](../generals/xuezong.md)
- [徐夫人（xufuren）](../generals/xufuren.md)
- [族荀采（xuncai_zu）](../generals/xuncai_zu.md)
- [SP荀彧（xunyu_sp）](../generals/xunyu_sp.md)
- [谋许攸（xuyou_mou）](../generals/xuyou_mou.md)
- [族杨彪（yangbiao_zu）](../generals/yangbiao_zu.md)
- [族杨赐（yangci_zu）](../generals/yangci_zu.md)
- [谋杨奉（yangfeng_mou）](../generals/yangfeng_mou.md)
- [杨婉（yangwan）](../generals/yangwan.md)
- [杨修（yangxiu）](../generals/yangxiu.md)
- [族杨修（yangxiu_zu）](../generals/yangxiu_zu.md)
- [杨艳（yangyan）](../generals/yangyan.md)
- [杨芷（yangzhi）](../generals/yangzhi.md)
- [族杨众（yangzhong_zu）](../generals/yangzhong_zu.md)
- [星颜良（yanliang_xing）](../generals/yanliang_xing.md)
- [阎柔（yanrou）](../generals/yanrou.md)
- [乐就（yuejiu）](../generals/yuejiu.md)
- [界于禁（yujin_jie）](../generals/yujin_jie.md)
- [张宝（zhangbao）](../generals/zhangbao.md)
- [张飞 / 界张飞（zhangfei）](../generals/zhangfei&zhangfei_jie.md)
- [SP张飞（zhangfei_sp）](../generals/zhangfei_sp.md)
- [闪张郃（zhanghe_shan）](../generals/zhanghe_shan.md)
- [张虎（zhanghu）](../generals/zhanghu.md)
- [张角 / 界张角（zhangjiao）](../generals/zhangjiao&zhangjiao_jie.md)
- [闪张辽（zhangliao_shan）](../generals/zhangliao_shan.md)
- [张任（zhangren）](../generals/zhangren.md)
- [张星彩（zhangxingcai）](../generals/zhangxingcai.md)
- [张绣（zhangxiu）](../generals/zhangxiu.md)
- [SP赵俨（zhaoyan_sp）](../generals/zhaoyan_sp.md)
- [赵云-竞 / SP赵云（zhaoyun_jing）](../generals/zhaoyun_jing&zhaoyun_sp.md)
- [谋赵云（zhaoyun_mou）](../generals/zhaoyun_mou.md)
- [闪赵云（zhaoyun_shan）](../generals/zhaoyun_shan.md)
- [神赵云（zhaoyun_shen）](../generals/zhaoyun_shen.md)
- [势赵云（zhaoyun_shi）](../generals/zhaoyun_shi.md)
- [甄姬 / 界甄姬（zhenji）](../generals/zhenji&zhenji_jie.md)
- [闪甄姬（zhenji_shan）](../generals/zhenji_shan.md)
- [周仓 / 界周仓（zhoucang）](../generals/zhoucang&zhoucang_jie.md)
- [诸葛瑾 / 界诸葛瑾（zhugejin）](../generals/zhugejin&zhugejin_jie.md)
- [谋诸葛瑾（zhugejin_mou）](../generals/zhugejin_mou.md)
- [星诸葛瑾（zhugejin_xing）](../generals/zhugejin_xing.md)
- [诸葛恪 / 界诸葛恪（zhugeke）](../generals/zhugeke&zhugeke_jie.md)
- [势诸葛亮（zhugeliang_shi）](../generals/zhugeliang_shi.md)
- [诸葛瞻（zhugezhan）](../generals/zhugezhan.md)
- [闪朱儁（zhujun_shan）](../generals/zhujun_shan.md)
- [朱佩兰（zhupeilan）](../generals/zhupeilan.md)
- [界祝融（zhurong_jie）](../generals/zhurong_jie.md)
- [SP祝融（zhurong_sp）](../generals/zhurong_sp.md)
- [界朱治（zhuzhi_jie）](../generals/zhuzhi_jie.md)
- [界左慈（zuoci_jie）](../generals/zuoci_jie.md)

## 重新生成

```bash
cd client
npm run handbook:gen
```
