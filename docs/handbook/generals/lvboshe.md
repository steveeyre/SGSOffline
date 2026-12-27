---
schema: 3
id: lvboshe
name: 吕伯奢
status: auto-draft
sourceHash: dc5f8adacd02d0cb6f4638d8ecff9ffe1b8e500d6e4b322ae7afa28e54b99138
---

# 吕伯奢（lvboshe）

## 形态详情

- 技能组：吕伯奢（lvboshe）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：4 条操作逻辑
- 本文件源哈希：`dc5f8adacd02`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 吕伯奢（lvboshe） | 3 / male / qun | `brawl` | 控制 / 影响手牌 | 请君、设伏 | auto-draft |

### 吕伯奢（lvboshe）

- 定位：控制 / 影响手牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：请君（`lvboshe_qingjun`）、设伏（`lvboshe_shefu`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/lvboshe.json`。

## 技能组与差异

### 请君（lvboshe_qingjun）

- 吕伯奢（lvboshe） · `lvboshe_qingjun`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：每轮结束时，你可以令一名其他角色执行一个额外回合，然后你和攻击范围内包含其的角色各摸两张牌并发动“设伏”。此回合结束时：移去所有“伏兵”；未于本回合受到伤害的“设伏”角色各视为对其使用一张【杀】。
  - 引用：实现 5 处（`src/engine/game-actions/lvboshe-skills.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-qingjun.ts`×4、`checks/engine/_checks-spec-optional-23.ts`×2）；登记：否
- 文本一致性：一致

### 设伏（lvboshe_shefu）

- 吕伯奢（lvboshe） · `lvboshe_shefu`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以扣置一张牌为“伏兵”，其他角色于你的回合外使用手牌时，你可以移去一张颜色和类别均与之相同的“伏兵”，令之无效。
  - 引用：实现 11 处（`src/engine/game-actions/shefu.ts`×8、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-shefu.ts`×2、`checks/engine/_checks-qingjun.ts`×1、`checks/engine/_checks-spec-optional.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [蚀心入魔疑简评：吕伯奢 请君/设伏（站点：哔哩哔哩）](https://www.bilibili.com/opus/1071168477214015495)

### 请君

- 每轮结束时令一名其他角色执行一个额外回合，然后你与攻击范围内包含其的角色各摸两张牌并发动“设伏”；该回合结束时移去所有伏兵，未于本回合受到伤害的设伏角色各视为对其使用一张【杀】。（来源：[1]）

### 请君转化优先级

- 额外回合优先给爆发队友冲伤害；给敌人额外回合等于让其先动，非残局压制不要给敌人开。（来源：[1]）

### 请君卖血安全线

- 3血将，额外回合结算后参与设伏的角色可能集火目标；自己攻击范围内的敌人越多，摸到的牌越多，别把自己暴露在多人围殴下。（来源：[1]）

### 设伏

- 结束阶段扣置一张牌为伏兵；其他角色于你的回合外使用手牌时，可移去一张颜色和类别均相同的伏兵令之无效；伏兵要预判敌人回合外最常用的杀、闪、桃类别扣置。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（吕伯奢）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 请君**（吕伯奢）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **结算 · 请君**（吕伯奢）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 请君**（吕伯奢）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 设伏**（吕伯奢）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **边界 · 设伏**（吕伯奢）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lvboshe
```
