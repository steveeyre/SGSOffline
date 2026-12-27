---
schema: 3
id: machao_shan
name: 闪马超
status: auto-draft
sourceHash: 896f2ddd2caee0dc9662a851f9aa25d67c779fd1b9c2564a3159fdbdc0684130
---

# 闪马超（machao_shan）

## 形态详情

- 技能组：闪马超（machao_shan）
- 定位：菜刀 / 强中
- 合并形态数：1
- 审校优先级：10（变体（闪）；无检查引用：飏驹）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`896f2ddd2cae`
- 同族其他技能组（技能组不同，不合并）：[马超 / 界马超 / 谋马超（machao）](../generals/machao&machao_jie&machao_mou.md)、[SP马超（machao_sp）](../generals/machao_sp.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 闪马超（machao_shan） | 4 / male / shu | `brawl` | 菜刀 / 强中 | 追命、飏驹 | auto-draft |

### 闪马超（machao_shan）

- 定位：菜刀 / 强中
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：闪（基武将：马超（machao））
- 技能：追命（`machao_shan_zhuiming`）、飏驹（`machao_shan_yangju`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 追命**：「追命」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 飏驹**：「飏驹」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 追命（machao_shan_zhuiming）

- 闪马超（machao_shan） · `machao_shan_zhuiming`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用【杀】指定唯一目标后，你可以声明一种颜色并令目标弃置任意张牌，然后你展示目标一张牌，若此牌颜色与你声明的相同，则此【杀】不计入次数限制、不可被响应且伤害+1。
  - 引用：实现 4 处（`src/engine/game-actions/card-play.ts`×2、`src/engine/game-actions/options.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-spec-optional-48.ts`×2、`checks/engine/_checks-skills-2b.ts`×1）；登记：否
- 文本一致性：一致

### 飏驹（machao_shan_yangju）

- 闪马超（machao_shan） · `machao_shan_yangju`（锁定技（locked）；摸牌阶段（on_draw_cards））
  - 权威描述：锁定技，摸牌阶段，你多摸X张牌（X为你与全场角色的最远距离）。本回合你每对其他角色使用一张牌，你计算与其他角色的距离-1。
  - 引用：实现 2 处（`src/engine/game-actions/machao-shan-skills.ts`×1、`src/engine/game-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（闪马超）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 追命**（闪马超）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 追命**（闪马超）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **机制 · 飏驹**（闪马超）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 飏驹**（闪马超）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=machao_shan
```
