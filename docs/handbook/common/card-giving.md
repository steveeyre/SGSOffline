---
schema: 3
id: card-giving
title: 给牌
status: auto-draft
sourceHash: c3f0a68b3e6a72dd76e2b0bd5b6d9c35868a4df1e4e34bc97a76bfafac354eb3
---

# 通用操作逻辑：给牌

> 已内化通用口径：跨武将复用的基础判断直接作为操作逻辑生效，无需逐条确认；具体技能机制仍以对应武将卡与 `generals.ts` 为准，发现例外时再写作者注解覆盖。

## 核心口径

把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。

## 已内化通用口径（无需逐条确认）

- 先保自己基本防御，再给输出/核心队友；不要把唯一的【闪】或【桃】给出去，导致自己进入对手斩杀线。
- 优先给能立即使用的牌（杀、锦囊、装备）或能救命的牌（桃、闪）；不要塞满队友手牌导致溢出。
- 给牌前先看队友技能与当前手牌上限：需要手牌/花色/点数、有回合外技能或即将行动的人优先。
- 一次性大量给牌前先算自己下回合能否行动、是否会被乐/翻面；自己回合结束时也要给下回合留底牌。
- 队友手牌溢出时，优先把牌给已空手/未行动/能立即转化的队友，避免把牌送进弃牌阶段。

## 自动断言建议（开发项）

- 为关键给牌技能补一条“给牌目标手牌溢出时不应继续给”的断言。
- 检查 AI 给牌前是否评估自己的存活与防御牌保留。

## 关联的已生成武将卡

- [鲍信（baoxin）](../generals/baoxin.md)
- [界步练师（bulianshi_jie）](../generals/bulianshi_jie.md)
- [蔡夫人 / 界蔡夫人（caifuren）](../generals/caifuren&caifuren_jie.md)
- [SP蔡文姬（caiwenji_sp）](../generals/caiwenji_sp.md)
- [曹昂（caoang）](../generals/caoang.md)
- [界曹叡（caorui）](../generals/caorui.md)
- [曹嵩（caosong）](../generals/caosong.md)
- [陈登（chendeng）](../generals/chendeng.md)
- [SP陈登（chendeng_sp）](../generals/chendeng_sp.md)
- [陈宫 / 界陈宫（chengong）](../generals/chengong&chengong_jie.md)
- [陈珪（chengui）](../generals/chengui.md)
- [陈琳（chenlin）](../generals/chenlin.md)
- [谋陈琳（chenlin_mou）](../generals/chenlin_mou.md)
- [邓芝（dengzhi）](../generals/dengzhi.md)
- [星丁奉（dingfeng_xing）](../generals/dingfeng_xing.md)
- [丁夫人（dingfuren）](../generals/dingfuren.md)
- [董白（dongbai）](../generals/dongbai.md)
- [董和（donghe）](../generals/donghe.md)
- [董允（dongyun）](../generals/dongyun.md)
- [星董允（dongyun_xing）](../generals/dongyun_xing.md)
- [谋董昭（dongzhao_mou）](../generals/dongzhao_mou.md)
- [SP董昭（dongzhao_sp）](../generals/dongzhao_sp.md)
- [界法正（fazheng_jie）](../generals/fazheng_jie.md)
- [界伏皇后（fuhuanghou_jie）](../generals/fuhuanghou_jie.md)
- [傅佥（fuqian）](../generals/fuqian.md)
- [神甘宁（ganning_shen）](../generals/ganning_shen.md)
- [SP关羽（guanyu_sp）](../generals/guanyu_sp.md)
- [郭嘉 / 界郭嘉（guojia）](../generals/guojia&guojia_jie.md)
- [谋郭嘉（guojia_mou）](../generals/guojia_mou.md)
- [韩馥（hanfu）](../generals/hanfu.md)
- [何进（hejin）](../generals/hejin.md)
- [何晏（heyan）](../generals/heyan.md)
- [界黄盖（huanggai_jie）](../generals/huanggai_jie.md)
- [谋黄权（huangquan_mou）](../generals/huangquan_mou.md)
- [桓阶（huanjie）](../generals/huanjie.md)
- [胡烈（hulie）](../generals/hulie.md)
- [蒋干（jianggan）](../generals/jianggan.md)
- [阚泽（kanze）](../generals/kanze.md)
- [来莺儿（laiyinger）](../generals/laiyinger.md)
- [乐綝（lechen）](../generals/lechen.md)
- [李典 / 界李典（lidian）](../generals/lidian&lidian_jie.md)
- [界李儒（liru）](../generals/liru.md)
- [李肃（lisu）](../generals/lisu.md)
- [刘备 / 界刘备（liubei）](../generals/liubei&liubei_jie.md)
- [闪刘备（liubei_shan）](../generals/liubei_shan.md)
- [刘辩（liubian）](../generals/liubian.md)
- [刘宏（liuhong）](../generals/liuhong.md)
- [刘琦（liuqi）](../generals/liuqi.md)
- [SP刘琦（liuqi_sp）](../generals/liuqi_sp.md)
- [刘协（liuxie）](../generals/liuxie.md)
- [刘焉（liuyan）](../generals/liuyan.md)
- [刘永（liuyong）](../generals/liuyong.md)
- [谋刘璋（liuzhang_mou）](../generals/liuzhang_mou.md)
- [李婉（liwan）](../generals/liwan.md)
- [界鲁肃（lusu_jie）](../generals/lusu_jie.md)
- [神鲁肃（lusu_shen）](../generals/lusu_shen.md)
- [族陆郁生（luyusheng_zu）](../generals/luyusheng_zu.md)
- [吕范（lvfan）](../generals/lvfan.md)
- [谋吕蒙（lvmeng_mou）](../generals/lvmeng_mou.md)
- [马良（maliang）](../generals/maliang.md)
- [马忠（mazhong）](../generals/mazhong.md)
- [谋孟获（menghuo_mou）](../generals/menghuo_mou.md)
- [糜竺（mizhu）](../generals/mizhu.md)
- [庞德公（pangdegong）](../generals/pangdegong.md)
- [谋庞统（pangtong_mou）](../generals/pangtong_mou.md)
- [牵招（qianzhao）](../generals/qianzhao.md)
- [司马徽（sima_hui）](../generals/sima_hui.md)
- [孙策 / 界孙策（sunce）](../generals/sunce&sunce_jie.md)
- [势孙綝（sunchen_shi）](../generals/sunchen_shi.md)
- [闪孙坚（sunjian_shan）](../generals/sunjian_shan.md)
- [界孙鲁班（sunluban_jie）](../generals/sunluban_jie.md)
- [孙乾 / 界孙乾（sunqian）](../generals/sunqian&sunqian_jie.md)
- [孙权 / 孙权-竞（sunquan）](../generals/sunquan&sunquan_jing.md)
- [SP孙权（sunquan_sp）](../generals/sunquan_sp.md)
- [陶谦（taoqian）](../generals/taoqian.md)
- [谋田丰（tianfeng_mou）](../generals/tianfeng_mou.md)
- [势田丰（tianfeng_shi）](../generals/tianfeng_shi.md)
- [王粲（wangcan）](../generals/wangcan.md)
- [族王浑（wanghun_zu）](../generals/wanghun_zu.md)
- [族王凌（wangling_zu）](../generals/wangling_zu.md)
- [王异 / 界王异（wangyi）](../generals/wangyi&wangyi_jie.md)
- [魏讽（weifeng）](../generals/weifeng.md)
- [卫兹（weizi）](../generals/weizi.md)
- [夏侯霸（xiahouba）](../generals/xiahouba.md)
- [夏侯惇 / 夏侯惇-竞（xiahoudun）](../generals/xiahoudun&xiahoudun_jing.md)
- [星徐晃（xuhuang_xing）](../generals/xuhuang_xing.md)
- [SP许靖（xujing_sp）](../generals/xujing_sp.md)
- [徐母（xumu）](../generals/xumu.md)
- [族荀谌（xunchen_zu）](../generals/xunchen_zu.md)
- [族荀莳（xunshi_zu）](../generals/xunshi_zu.md)
- [族荀彧（xunyu_zu）](../generals/xunyu_zu.md)
- [徐盛（xusheng）](../generals/xusheng.md)
- [徐氏（xushi）](../generals/xushi.md)
- [SP严夫人（yanfuren_sp）](../generals/yanfuren_sp.md)
- [族杨赐（yangci_zu）](../generals/yangci_zu.md)
- [谋杨婉（yangwan_mou）](../generals/yangwan_mou.md)
- [谋于禁（yujin_mou）](../generals/yujin_mou.md)
- [张昌蒲（zhangchangpu）](../generals/zhangchangpu.md)
- [SP张飞（zhangfei_sp）](../generals/zhangfei_sp.md)
- [张虎（zhanghu）](../generals/zhanghu.md)
- [张角 / 界张角（zhangjiao）](../generals/zhangjiao&zhangjiao_jie.md)
- [闪张角（zhangjiao_shan）](../generals/zhangjiao_shan.md)
- [志张角（zhangjiao_zhi）](../generals/zhangjiao_zhi.md)
- [张让（zhangrang）](../generals/zhangrang.md)
- [星张让（zhangrang_xing）](../generals/zhangrang_xing.md)
- [界张松（zhangsong_jie）](../generals/zhangsong_jie.md)
- [张特（zhangte）](../generals/zhangte.md)
- [张绣（zhangxiu）](../generals/zhangxiu.md)
- [谋张绣（zhangxiu_mou）](../generals/zhangxiu_mou.md)
- [界张昭张纮（zhangzhaozhanghong_jie）](../generals/zhangzhaozhanghong_jie.md)
- [周仓 / 界周仓（zhoucang）](../generals/zhoucang&zhoucang_jie.md)
- [周瑜 / 界周瑜（zhouyu）](../generals/zhouyu&zhouyu_jie.md)
- [族诸葛诞（zhugedan_zu）](../generals/zhugedan_zu.md)
- [诸葛瑾 / 界诸葛瑾（zhugejin）](../generals/zhugejin&zhugejin_jie.md)
- [谋诸葛瑾（zhugejin_mou）](../generals/zhugejin_mou.md)
- [星诸葛瑾（zhugejin_xing）](../generals/zhugejin_xing.md)
- [SP朱治（zhuzhi_sp）](../generals/zhuzhi_sp.md)

## 重新生成

```bash
cd client
npm run handbook:gen
```
