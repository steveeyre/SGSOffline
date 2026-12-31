---
schema: 3
id: multi-slash
title: 多刀与连杀
status: auto-draft
sourceHash: 6a170b50d6df8a91ab3e3439c4293326fb1fc41ffa93f1b1f46848a83acb5c50
---

# 通用操作逻辑：多刀与连杀

> 已内化通用口径：跨武将复用的基础判断直接作为操作逻辑生效，无需逐条确认；具体技能机制仍以对应武将卡与 `generals.ts` 为准，发现例外时再写作者注解覆盖。

## 核心口径

多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。

## 已内化通用口径（无需逐条确认）

- 多刀先算总伤害与斩杀线，再分配每一刀；优先打最可能命中的目标，不要第一刀浪费在必闪目标上。
- 先破防（拆闪/防具/压血）再连杀；有强中/必中手段留给关键目标。
- 每刀之间根据响应与手牌变化调整目标；目标濒死先确认桃/救援再决定后续刀。
- 攻击范围/次数有限时先打能反击的核心敌人，不要为了刷牌打队友或空放。
- 连杀前留足回合外防御，避免打完被反杀。

## 自动断言建议（开发项）

- 为“多刀时集中同一目标/先破闪后连杀”补决策断言。
- 检查额外出杀是否计入次数/武器/技能限制。

## 关联的已生成武将卡

- [SP蔡文姬（caiwenji_sp）](../generals/caiwenji_sp.md)
- [曹纯（caochun）](../generals/caochun.md)
- [曹髦（caomao）](../generals/caomao.md)
- [曹性（caoxing）](../generals/caoxing.md)
- [曹轶（caoyi）](../generals/caoyi.md)
- [族陈泰（chentai_zu）](../generals/chentai_zu.md)
- [谋典韦（dianwei_mou）](../generals/dianwei_mou.md)
- [丁奉 / 界丁奉（dingfeng）](../generals/dingfeng&dingfeng_jie.md)
- [董承（dongcheng）](../generals/dongcheng.md)
- [星董卓（dongzhuo_xing）](../generals/dongzhuo_xing.md)
- [傅肜（furong）](../generals/furong.md)
- [高览（gaolan）](../generals/gaolan.md)
- [界高顺（gaoshun_jie）](../generals/gaoshun_jie.md)
- [公孙瓒（gongsunzan）](../generals/gongsunzan.md)
- [管亥（guanhai）](../generals/guanhai.md)
- [SP关平（guanping_sp）](../generals/guanping_sp.md)
- [SP关羽（guanyu_sp）](../generals/guanyu_sp.md)
- [界黄盖（huanggai_jie）](../generals/huanggai_jie.md)
- [谋黄盖（huanggai_mou）](../generals/huanggai_mou.md)
- [SP华佗（huatuo_sp）](../generals/huatuo_sp.md)
- [霍峻（huojun）](../generals/huojun.md)
- [胡遵（huzun）](../generals/huzun.md)
- [谋姜维（jiangwei_mou）](../generals/jiangwei_mou.md)
- [神姜维（jiangwei_shen）](../generals/jiangwei_shen.md)
- [SP姜维（jiangwei_sp）](../generals/jiangwei_sp.md)
- [乐綝（lechen）](../generals/lechen.md)
- [凌操（lingcao）](../generals/lingcao.md)
- [凌烈（linglie）](../generals/linglie.md)
- [李通 / 界李通（litong）](../generals/litong&litong_jie.md)
- [神刘备（liubei_shen）](../generals/liubei_shen.md)
- [刘焉（liuyan）](../generals/liuyan.md)
- [族陆景（lujing_zu）](../generals/lujing_zu.md)
- [族陆康（lukang_zu）](../generals/lukang_zu.md)
- [吕布 / 界吕布 / 吕布-竞（lvbu）](../generals/lvbu&lvbu_jie&lvbu_jing.md)
- [吕玲绮（lvlingqi）](../generals/lvlingqi.md)
- [SP马超（machao_sp）](../generals/machao_sp.md)
- [星马岱（madai_xing）](../generals/madai_xing.md)
- [谋孟获（menghuo_mou）](../generals/menghuo_mou.md)
- [裴秀（peixiu）](../generals/peixiu.md)
- [牵招（qianzhao）](../generals/qianzhao.md)
- [秦朗（qinlang）](../generals/qinlang.md)
- [志孙权（sunquan_zhi）](../generals/sunquan_zhi.md)
- [蹋顿（tadun）](../generals/tadun.md)
- [界太史慈（taishici_jie）](../generals/taishici_jie.md)
- [魏延（weiyan）](../generals/weiyan.md)
- [星文丑（wenchou_xing）](../generals/wenchou_xing.md)
- [文钦（wenqin）](../generals/wenqin.md)
- [SP文鸯（wenyang_sp）](../generals/wenyang_sp.md)
- [族吴班（wuban_zu）](../generals/wuban_zu.md)
- [伍孚（wufu）](../generals/wufu.md)
- [吴景（wujing）](../generals/wujing.md)
- [夏侯霸（xiahouba）](../generals/xiahouba.md)
- [夏侯渊 / 界夏侯渊（xiahouyuan）](../generals/xiahouyuan&xiahouyuan_jie.md)
- [SP夏侯渊（xiahouyuan_sp）](../generals/xiahouyuan_sp.md)
- [族荀灌（xunguan_zu）](../generals/xunguan_zu.md)
- [SP许攸（xuyou_sp）](../generals/xuyou_sp.md)
- [严白虎（yanbaihu）](../generals/yanbaihu.md)
- [严夫人（yanfuren）](../generals/yanfuren.md)
- [阎柔（yanrou）](../generals/yanrou.md)
- [张飞 / 界张飞（zhangfei）](../generals/zhangfei&zhangfei_jie.md)
- [谋张飞（zhangfei_mou）](../generals/zhangfei_mou.md)
- [SP张飞（zhangfei_sp）](../generals/zhangfei_sp.md)
- [星张郃（zhanghe_xing）](../generals/zhanghe_xing.md)
- [张曼成（zhangmancheng）](../generals/zhangmancheng.md)
- [张任（zhangren）](../generals/zhangren.md)
- [谋张绣（zhangxiu_mou）](../generals/zhangxiu_mou.md)
- [张翼（zhangyi）](../generals/zhangyi.md)
- [SP赵俨（zhaoyan_sp）](../generals/zhaoyan_sp.md)
- [赵云（zhaoyun）](../generals/zhaoyun.md)
- [谋赵云（zhaoyun_mou）](../generals/zhaoyun_mou.md)
- [势赵云（zhaoyun_shi）](../generals/zhaoyun_shi.md)
- [周仓 / 界周仓（zhoucang）](../generals/zhoucang&zhoucang_jie.md)
- [诸葛尚（zhugeshan）](../generals/zhugeshan.md)
- [朱绩（zhuji）](../generals/zhuji.md)
- [祖逖（zuti）](../generals/zuti.md)

## 重新生成

```bash
cd client
npm run handbook:gen
```
