---
schema: 3
id: delayed-judge
title: 延时锦囊与判定
status: auto-draft
sourceHash: 672cdbebd44fcef33f9966e60c123e1c5d55e367a29486060859aa720a3bb92b
---

# 通用操作逻辑：延时锦囊与判定

> 已内化通用口径：跨武将复用的基础判断直接作为操作逻辑生效，无需逐条确认；具体技能机制仍以对应武将卡与 `generals.ts` 为准，发现例外时再写作者注解覆盖。

## 核心口径

延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。

## 已内化通用口径（无需逐条确认）

- 乐/兵粮贴给下回合行动最痛/最依赖摸牌出牌的敌人；优先给核心而非残血无牌者。
- 贴之前看判定牌与改判技能：己方有改判时先算能否必中，敌方有改判时先骗/拆。
- 闪电只在高风险/落后搏命或己方能改判/免疫时放；不要给队友埋雷。
- 八卦/判定类防具按最坏结果留后路；关键判定前保留改判牌/花色。
- 判定牌生效后记得触发“获得判定牌”类技能；牌堆顶控制与判定顺序联动。

## 自动断言建议（开发项）

- 为延时锦囊目标排序（核心/行动收益最高）补断言。
- 检查改判/判定牌获得技能的时机与所有权。

## 关联的已生成武将卡

- [界蔡文姬（caiwenji_jie）](../generals/caiwenji_jie.md)
- [曹芳（caofang）](../generals/caofang.md)
- [界曹叡（caorui）](../generals/caorui.md)
- [曹爽（caoshuang）](../generals/caoshuang.md)
- [界曹植（caozhi_jie）](../generals/caozhi_jie.md)
- [SP陈群（chenqun_sp）](../generals/chenqun_sp.md)
- [崔琰（cuiyan）](../generals/cuiyan.md)
- [大乔 / 界大乔（daqiao）](../generals/daqiao&daqiao_jie.md)
- [界邓艾（dengai）](../generals/dengai.md)
- [星丁奉（dingfeng_xing）](../generals/dingfeng_xing.md)
- [界董卓（dongzhuo）](../generals/dongzhuo.md)
- [管辂（guanlu）](../generals/guanlu.md)
- [郭嘉 / 界郭嘉（guojia）](../generals/guojia&guojia_jie.md)
- [谋郭嘉（guojia_mou）](../generals/guojia_mou.md)
- [SP郭嘉（guojia_sp）](../generals/guojia_sp.md)
- [闪郭照（guozhao_shan）](../generals/guozhao_shan.md)
- [界韩浩史涣（hanhaoshihuan）](../generals/hanhaoshihuan.md)
- [势贺齐（heqi_shi）](../generals/heqi_shi.md)
- [黄承彦（huangchengyan）](../generals/huangchengyan.md)
- [势黄祖（huangzu_shi）](../generals/huangzu_shi.md)
- [胡遵（huzun）](../generals/huzun.md)
- [李肃（lisu）](../generals/lisu.md)
- [刘表（liubiao）](../generals/liubiao.md)
- [刘焉（liuyan）](../generals/liuyan.md)
- [陆抗（lukang）](../generals/lukang.md)
- [谋鲁肃（lusu_mou）](../generals/lusu_mou.md)
- [马超 / 界马超 / 谋马超（machao）](../generals/machao&machao_jie&machao_mou.md)
- [彭羕（pengyang）](../generals/pengyang.md)
- [牵招（qianzhao）](../generals/qianzhao.md)
- [屈晃（quhuang）](../generals/quhuang.md)
- [司马懿 / 司马懿-竞（simayi）](../generals/simayi&simayi_jing.md)
- [SP司马懿（simayi_sp）](../generals/simayi_sp.md)
- [卫瓘（weiguan）](../generals/weiguan.md)
- [界卧龙诸葛（wolong_jie）](../generals/wolong_jie.md)
- [夏侯惇 / 夏侯惇-竞（xiahoudun）](../generals/xiahoudun&xiahoudun_jing.md)
- [夏侯徽（xiahouhui）](../generals/xiahouhui.md)
- [夏侯渊 / 界夏侯渊（xiahouyuan）](../generals/xiahouyuan&xiahouyuan_jie.md)
- [戏志才（xizhicai）](../generals/xizhicai.md)
- [薛灵芸（xuelingyun）](../generals/xuelingyun.md)
- [徐晃 / 界徐晃（xuhuang）](../generals/xuhuang&xuhuang_jie.md)
- [族荀采（xuncai_zu）](../generals/xuncai_zu.md)
- [族荀粲（xuncan_zu）](../generals/xuncan_zu.md)
- [族荀爽（xunshuang_zu）](../generals/xunshuang_zu.md)
- [族杨赐（yangci_zu）](../generals/yangci_zu.md)
- [羊徽瑜（yanghuiyu）](../generals/yanghuiyu.md)
- [SP于禁（yujin_sp）](../generals/yujin_sp.md)
- [张角 / 界张角（zhangjiao）](../generals/zhangjiao&zhangjiao_jie.md)
- [张梁（zhangliang）](../generals/zhangliang.md)
- [张绣（zhangxiu）](../generals/zhangxiu.md)
- [甄姬 / 界甄姬（zhenji）](../generals/zhenji&zhenji_jie.md)
- [诸葛瑾 / 界诸葛瑾（zhugejin）](../generals/zhugejin&zhugejin_jie.md)
- [诸葛亮 / 界诸葛亮（zhugeliang）](../generals/zhugeliang&zhugeliang_jie.md)

## 重新生成

```bash
cd client
npm run handbook:gen
```
