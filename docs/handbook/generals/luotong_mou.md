---
schema: 3
id: luotong_mou
name: 谋骆统
status: auto-draft
sourceHash: adfcfd0cc45863f9b3701eb53bd3aa9ca73828b7c2ff2b6ad5376f011c2bcfb2
guideCovers: ["转化优先级·抗明","补牌分配·抗明"]
---

# 谋骆统（luotong_mou）

## 形态详情

- 技能组：谋骆统（luotong_mou）
- 定位：控制 / 伤害节奏
- 合并形态数：1
- 审校优先级：9（变体（谋））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：11 条操作逻辑
- 本文件源哈希：`adfcfd0cc458`
- 同族其他技能组（技能组不同，不合并）：[骆统（luotong）](../generals/luotong.md)

- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：谋（基武将：骆统（luotong））
- 技能：举策（`luotong_mou_juce`）、抗明（`luotong_mou_kangming`）
- 审校状态：auto-draft

## 技能组与差异

### 举策（luotong_mou_juce）

- 谋骆统（luotong_mou） · `luotong_mou_juce`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你于回合内使用第一张基本牌或普通锦囊牌指定目标时，你可以多选择一名角色为目标。若如此做，该角色于其下个回合内使用第一张基本牌或普通锦囊牌时，额外选择你为目标。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/five-new-generals-skills.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-brawl-offense-78.ts`×3、`checks/engine/_checks-five-new-generals.ts`×2、`checks/engine/_checks-ex-tricks.ts`×1）；登记：否
- 文本一致性：一致

### 抗明（luotong_mou_kangming）

- 谋骆统（luotong_mou） · `luotong_mou_kangming`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当一张目标包含你的牌结算结束后，你摸一张牌并选择一项：1.展示一张本回合未以此法展示过的且可对使用者使用的【杀】或普通锦囊牌，视为对使用者使用之；2.摸两张牌，此技能失效直到你的回合开始或结束。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/five-new-generals-skills.ts`×1）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-brawl-offense-78.ts`×3、`checks/engine/_checks-five-new-generals.ts`×3）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [爆料：谋陆逊、谋黄权、谋骆统技能原画（举策/抗明）（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=2144938)
- [2] [1107正式服上线谋陆逊、谋骆统制图速递（站点：哔哩哔哩）](https://www.bilibili.com/opus/1132508461383286792)
- [3] [武将爆料：一炎焚营一谋安国，谋骆统技能介绍（站点：一将成名官网）](https://x.sanguosha.com/club/2144282.html)

### 举策

- 回合内第一次使用基本牌或普通锦囊牌指定目标时，可多选择一名角色为目标；若如此做，该角色下回合使用第一张基本牌或普通锦囊牌时须额外指定你为目标。（来源：[1]）
- 举策额外目标优先选敌人，把杀或锦囊多打一个敌方；若只能补队友，要接受其下回合首牌会带到你身上。（来源：[1]）
- 举策只作用于回合内第一张牌，先用掉低价值牌就会浪费这次多目标机会；第一张是关键牌时再开举策。（来源：[1]）
- 抗明摸到的牌优先留可反打的杀和锦囊；举策多目标打出的牌是回合内节奏起点，配合抗明反打形成攻守循环。（来源：[2]）

### 抗明

- 以你为目标的牌结算结束后，摸一张牌并二选一：1.展示一张本回合未展示过、且可对使用者使用的杀或普通锦囊，视为对使用者使用；2.摸两张牌，本技能失效直到你的回合开始（回合外）或回合结束（回合内）。（来源：[1]）
- 抗明被打后先摸一张，反打还是摸牌看场面：对方残血、自己有杀/锦囊就选反打；对方强势、手牌缺就选摸两张保命。（来源：[1]）
- 抗明选项1只能用本回合未展示过的杀或普通锦囊反打，同一张牌不能在本回合重复用来反打；提前规划反打素材。（来源：[2]）
- 选项2摸两张后技能失效：回合内失效到回合结束，回合外失效到下回合开始；失效期内不要等抗明反打，靠现有手牌硬防。（来源：[2]）
- 抗明是被指定目标后的响应技：牌结算结束才触发，先挨这一下再决定反打或摸牌；使用者残血时优先反打收人头。（来源：[3]）

### 其他要点

- **转化优先级**：选项1是反打，需要手里有可对使用者用的杀或单体锦囊；选项2是纯摸牌，摸两张后技能暂时失效，留到下轮再打。（来源：[1]）
- 反打选择的锦囊必须可对使用者使用（单体、距离合法）；不满足条件时只能选摸两张，不要硬凑反打。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋骆统）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 举策**（谋骆统）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 抗明**（谋骆统）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **结算 · 抗明**（谋骆统）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=luotong_mou
```
