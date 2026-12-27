---
schema: 3
id: yuejin
name: 乐进 / 界乐进
status: auto-draft
sourceHash: bd9e45659d9f70eb6e5710d2e70de57798e345aa05d8c9d941b59b5161153515
---

# 乐进 / 界乐进（yuejin）

## 形态详情

- 技能组：乐进（yuejin）、界乐进（yuejin_jie）
- 定位：直伤 / 技能直伤
- 合并形态数：2
- 审校优先级：5（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`bd9e45659d9f`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 乐进（yuejin） | 4 / male / wei | `balance_ext` | 直伤 / 技能直伤 | 骁果 | auto-draft |
| 界乐进（yuejin_jie） | 4 / male / wei | `brawl` | 直伤 / 技能直伤 | 骁果 | auto-draft |

### 乐进（yuejin）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：4 / male / wei
- 将池：`balance_ext`
- 变体关系：无
- 技能：骁果（`yuejin_xiaoguo`）

### 界乐进（yuejin_jie）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：界（基武将：乐进（yuejin））
- 技能：骁果（`yuejin_jie_xiaoguo`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/yuejin.json`。

## 技能组与差异

### 骁果（yuejin_xiaoguo）

- 界乐进（yuejin_jie） · `yuejin_jie_xiaoguo`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：①其他角色的开始阶段，你可以弃置一张牌，令该角色选择一项：1.弃置一张装备牌；2.受到你对其造成的1点伤害。②一名角色的结束阶段，若本回合有装备牌进入弃牌堆，你摸一张牌。
  - 引用：实现 13 处（`src/engine/turn-end-phase.ts`×5、`src/engine/turn-start-phase.ts`×2、`src/engine/activation-preselect.ts`×1 等 8 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-spec-optional-9.ts`×2、`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-core.ts`×1 等 6 个文件）；登记：否
- 乐进（yuejin） · `yuejin_xiaoguo`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：其他角色的结束阶段，你可以弃置一张手牌，令该角色选择一项：1.弃置一张装备牌且你摸一张牌；2.受到1点伤害。
  - 引用：实现 10 处（`src/engine/turn-end-phase.ts`×3、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 8 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-spec-optional-9.ts`×2、`checks/engine/_checks-core.ts`×1、`checks/engine/_checks-engine-rules.ts`×1 等 6 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [五子良将，乐进详解（站点：三国杀移动版官网）](https://www.sanguosha.cn/pc/guide-info-3.html)
- [2] [三国杀乐进 技能介绍（站点：三国杀移动版官网）](https://www.sanguosha.cn/hero-detail-82.html)

### 标准版骁果

- 其他角色结束阶段开始时，你可以弃置一张基本牌，令该角色选择一项：1.弃置一张装备牌，你摸一张牌；2.受到你造成的1点伤害。（来源：[1]）

### 界乐进骁果

- ①其他角色开始阶段，你可以弃置一张牌，令其选择弃置一张装备牌或受到你造成的1点伤害；②一名角色结束阶段，若本回合有装备牌进入弃牌堆，你摸一张牌。（来源：[1]）

### 形态差异

- 标准版在他人结束阶段触发，界版在他人开始阶段触发并多了装备进弃牌堆的摸牌；公开攻略以标准版结束阶段的骁果循环为准。（来源：[1]）

### 代价取舍

- 骁果要先弃一张牌作成本，乐进是摸牌白，基本牌本就紧张，回合内以积攒手牌为主，别把防御牌全交出去；对方有装备时优先逼其弃装备，无装备时只能逼其掉血。（来源：[1]）

### 卖血安全线

- 对方选择受伤害而不弃装备时，乐进自身防御力会随之下降；骁果在回合外发动，乐不思蜀和翻面的控制力会大大减少。（来源：[1]）

### 骁果

- 骁果通过弃基本牌限制和打击敌人；适当保留基本牌，在敌人行动完毕后发动骁果，逼迫其在丢弃装备和被自己伤害之间做出选择。（来源：[2]）
- 骁果不限制距离，以小博大；回合外一般可发动次数有限，手牌少、基本牌稀缺是乐进最大短板，有回合外补牌来源时强度明显提升。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（乐进、界乐进）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 骁果**（乐进）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **代价 · 骁果**（乐进、界乐进）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 骁果**（界乐进）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yuejin
```
