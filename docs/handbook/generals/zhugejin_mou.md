---
schema: 3
id: zhugejin_mou
name: 谋诸葛瑾
status: auto-draft
sourceHash: cb29a8cb65463d525d0ff41cddf7aed61ba84f9e63512b01358b0f96f24f5b4a
guideCovers: ["定位与运行逻辑","代价取舍·厚德","给牌目标·讨州","卖血安全线·讨州","卖血安全线·☆自矜","代价取舍·☆自矜"]
---

# 谋诸葛瑾（zhugejin_mou）

## 形态详情

- 技能组：谋诸葛瑾（zhugejin_mou）
- 定位：控制 / 特殊控制
- 合并形态数：1
- 审校优先级：11（变体（谋）；长文本技能：讨州）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：13 条操作逻辑
- 本文件源哈希：`cb29a8cb6546`
- 同族其他技能组（技能组不同，不合并）：[诸葛瑾 / 界诸葛瑾（zhugejin）](../generals/zhugejin&zhugejin_jie.md)

- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：谋（基武将：诸葛瑾（zhugejin））
- 技能：厚德（`zhugejin_mou_houde`）、讨州（`zhugejin_mou_taozhou`）、☆自矜（`zhugejin_mou_ziqing`）
- 审校状态：auto-draft

## 技能组与差异

### 厚德（zhugejin_mou_houde）

- 谋诸葛瑾（zhugejin_mou） · `zhugejin_mou_houde`（被动技（passive）；on_used_as_target）
  - 权威描述：当你于其他角色出牌阶段内第一次成为红色【杀】/黑色普通锦囊牌的目标后，你可以弃置你/其的一张牌，令此牌对你无效。
  - 引用：实现 3 处（`src/engine/game-actions/zu-zhuge-misc-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-card.ts`×1、`checks/engine/_checks-brawl-defs.ts`×1、`checks/engine/_checks-brawl-offense-83.ts`×1）；登记：否
- 文本一致性：一致

### 讨州（zhugejin_mou_taozhou）

- 谋诸葛瑾（zhugejin_mou） · `zhugejin_mou_taozhou`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以选择一名有手牌的其他角色并选择一个不大于 3 的正整数（选择的数字其他角色不可见），令其交给你任意张手牌（至多三张），此技能失效直到接下来选择数字轮游戏开始。若其给出的牌数不小于你选择的数字，则你与其各摸一张牌，否则其下 X 次受到的伤害 +1（若 X 不小于 2，其获得技能“自矜”，X 为你选择的数字减去其给出的牌数）。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×2、`src/engine/game-actions/zu-zhuge-misc-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-active.ts`×1、`checks/engine/_checks-brawl-defs.ts`×1、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

### ☆自矜（zhugejin_mou_ziqing）

- 谋诸葛瑾（zhugejin_mou） · `zhugejin_mou_ziqing`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你使用牌后，若此牌未造成过伤害，你弃置一张牌或失去 1 点体力。
  - 引用：实现 1 处（`src/engine/game-actions/zu-zhuge-misc-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-card.ts`×2、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 3 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [谋诸葛瑾讨州猜拳武将评析（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?authorid=88310&mobile=no&mod=viewthread&tid=1568282)
- [2] [谋诸葛瑾讨州讨饭与厚德分析评价（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mobile=no&mod=viewthread&tid=1568292)
- [3] [新武将谋诸葛瑾讨州厚德制图速递（站点：哔哩哔哩专栏）](https://www.bilibili.com/read/cv34618123/?opus_fallback=1)
- [4] [谋诸葛瑾人物介绍与讨州思路（站点：快资讯）](https://www.360kuai.com/pc/detail?cota=3&kuai_so=1&sign=360_e39369d1&url=939b29d150c609b3c)
- [5] [谋诸葛瑾讨州厚德武将展示（站点：三国杀一将成名官网）](https://x.sanguosha.com/hero/1633.html)

### 厚德

- **代价取舍**：红杀或黑锦囊首次指向你时可用一张牌换无效；弃自己牌还是弃对方牌看双方手牌，对方空城时优先弃其牌，自己留防御牌。（来源：[1]）
- 厚德一张牌化解一次红杀或黑锦囊，是典型自保技；回合外注意保留可弃的废牌，避免为了无效关键牌把闪桃垫出去。（来源：[2]）
- 厚德化解红杀与黑锦囊各一次，被多段伤害针对时优先保血线，别把两张防御牌都交在厚德上。（来源：[4]）
- 厚德第一次成为红杀目标后可弃一张牌无效；第一次成为黑色普通锦囊目标后可弃其一张牌无效。（来源：[5]）

### 讨州

- **给牌目标**：讨州可对队友用，传递手牌并互相摸牌；更多是对敌方使用套负面。给出牌数不小于所选数字，则你与其各摸一张牌；否则其下 X 次受到的伤害 +1（X 为你选择的数字减去其给出的牌数），若 X 不小于 2，其获得技能【自矜】。（来源：[1]）
- **卖血安全线**：数字选大、对方不给牌就套上加伤；对手手牌只剩 1 张时必然落入圈套，可放心选大数字；队友牌少或需要过牌时选小数字，避免互相摸不到牌。（来源：[1]）
- 讨州由双方共同选择：对方给出两张牌即可让加伤效果无法执行；只剩 1 张手牌的目标必然被套 X 次受伤 +1。（来源：[2]）
- 讨州秘密选 1-3：给出牌数不小于所选数字则双方各摸一张牌；否则其下 X 次受到伤害 +1，X 不小于 2 时其获得【自矜】。（来源：[3]）
- 自矜是锁定技，无法再成为讨州目标；使用牌未造成伤害后须弃一张牌或失 1 点体力，出牌阶段先规划伤害牌顺序。（来源：[3]）

### ☆自矜

- **卖血安全线**：被套上自矜的角色用牌打不出伤害要弃牌或失体力；己方被控自矜后别硬出无伤害的牌（锦囊、装备），优先打出伤害牌。（来源：[1]）
- **代价取舍**：自矜角色弃牌或失体力二选一；手牌紧张时失体力止损，留牌保下一轮输出。（来源：[1]）

### 其他要点

- 选大点数针对摸牌能力低、不想给牌的强敌；选小点数针对队友，各自小摸牌和传递关键牌；不熟悉技能或摆烂的目标大概率无脑不给牌，选小点数收益有限。（来源：[4]）
- 自矜角色使用未造成伤害的牌后要弃牌或失体力；己方带自矜时，回合外少留废牌，避免被反打技能消耗。（来源：[5]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋诸葛瑾）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 厚德**（谋诸葛瑾）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 厚德**（谋诸葛瑾）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 厚德**（谋诸葛瑾）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **边界 · 厚德**（谋诸葛瑾）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 讨州**（谋诸葛瑾）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **机制 · ☆自矜**（谋诸葛瑾）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · ☆自矜**（谋诸葛瑾）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhugejin_mou
```
