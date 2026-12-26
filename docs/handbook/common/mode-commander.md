---
schema: 3
id: mode-commander
title: 模式与主公技
status: auto-draft
sourceHash: 9ae8a3e8ef47c45f780d721cea6e968333a3575e51ac50fe2c1267e0534514a0
---

# 通用操作逻辑：模式与主公技

> 已内化通用口径：跨武将复用的基础判断直接作为操作逻辑生效，无需逐条确认；具体技能机制仍以对应武将卡与 `generals.ts` 为准，发现例外时再写作者注解覆盖。

## 核心口径

模式与主公技：4v4 有主公位、主公技生效；统率三军 / 2v2 / 斗地主无主公位、主公技不生效。

## 已内化通用口径（无需逐条确认）

- 先确认当前模式：4v4 有主公角色且主公技生效；统率三军、2v2、斗地主按无主公位处理，主公技不生效。
- 无主公位模式不要为“主公技”留牌/选将；按白板技能计算武将强度与操作。
- 身份局仅作者明确要求时才作为评估/操作口径；默认团队模式不玩身份猜测。
- 团队模式关注队友配合与集火，不用身份局的内奸/反贼思维留牌。
- 模式限定的牌堆/规则差异以当前模式配置为准（竞技牌堆/乱斗池等）。

## 自动断言建议（开发项）

- 检查主公技在无主公位模式是否被正确门控为不生效。
- 为“4v4 主公技生效/其他模式白板”补断言。

## 关联的已生成武将卡

- [曹操 / 界曹操（caocao）](../generals/caocao&caocao_jie.md)
- [曹芳（caofang）](../generals/caofang.md)
- [曹髦（caomao）](../generals/caomao.md)
- [SP曹髦（caomao_sp）](../generals/caomao_sp.md)
- [界曹丕（caopi_jie）](../generals/caopi_jie.md)
- [界曹叡（caorui）](../generals/caorui.md)
- [曹爽（caoshuang）](../generals/caoshuang.md)
- [SP董昭（dongzhao_sp）](../generals/dongzhao_sp.md)
- [界董卓（dongzhuo）](../generals/dongzhuo.md)
- [黄承彦（huangchengyan）](../generals/huangchengyan.md)
- [蒋琬-竞（jiangwan_jing）](../generals/jiangwan_jing.md)
- [灵雎（lingju）](../generals/lingju.md)
- [刘备 / 界刘备（liubei）](../generals/liubei&liubei_jie.md)
- [界刘谌（liuchen）](../generals/liuchen.md)
- [界刘禅（liushan_jie）](../generals/liushan_jie.md)
- [刘协（liuxie）](../generals/liuxie.md)
- [刘焉（liuyan）](../generals/liuyan.md)
- [神鲁肃（lusu_shen）](../generals/lusu_shen.md)
- [吕布 / 界吕布 / 吕布-竞（lvbu）](../generals/lvbu&lvbu_jie&lvbu_jing.md)
- [士燮（shixie）](../generals/shixie.md)
- [司马昭（simazhao）](../generals/simazhao.md)
- [孙策 / 界孙策（sunce）](../generals/sunce&sunce_jie.md)
- [孙坚 / 界孙坚（sunjian）](../generals/sunjian&sunjian_jie.md)
- [孙权 / 孙权-竞（sunquan）](../generals/sunquan&sunquan_jing.md)
- [SP孙权（sunquan_sp）](../generals/sunquan_sp.md)
- [界孙休（sunxiu_jie）](../generals/sunxiu_jie.md)
- [界袁绍（yuanshao_jie）](../generals/yuanshao_jie.md)
- [谋袁术（yuanshu_mou）](../generals/yuanshu_mou.md)
- [张角 / 界张角（zhangjiao）](../generals/zhangjiao&zhangjiao_jie.md)
- [张裕（zhangyu）](../generals/zhangyu.md)

## 重新生成

```bash
cd client
npm run handbook:gen
```
