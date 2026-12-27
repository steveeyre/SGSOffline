---
schema: 3
id: sunliang_jie
name: 界孙亮
status: auto-draft
sourceHash: 04f84df9b19273497bc779853653b869cf4a09003e22c2e305fcbb39f232934c
---

# 界孙亮（sunliang_jie）

## 形态详情

- 技能组：界孙亮（sunliang_jie）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：7（变体（界））
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`04f84df9b192`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界孙亮（sunliang_jie） | 3 / male / wu | `brawl` | 控制 / 减少手牌 | 溃诛、掣政 | auto-draft |

### 界孙亮（sunliang_jie）

- 定位：控制 / 减少手牌
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：溃诛（`sunliang_jie_kuizhu`）、掣政（`sunliang_jie_chezheng`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 掣政**：「掣政」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 技能组与差异

### 溃诛（sunliang_kuizhu）

- 界孙亮（sunliang_jie） · `sunliang_jie_kuizhu`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：每阶段结束时，若你本阶段有牌不因使用进入弃牌堆，你可以令一名角色摸等量的牌，或对至多等量名角色各造成 1 点伤害。
  - 引用：实现 1 处（`src/engine/game-actions/sunliang-jie-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 掣政（sunliang_chezheng）

- 界孙亮（sunliang_jie） · `sunliang_jie_chezheng`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你对攻击范围内不包含你的角色使用牌时弃置一张牌；一名角色受到非实体牌造成的伤害后，你弃置其一张牌。
  - 引用：实现 1 处（`src/engine/game-actions/sunliang-jie-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界孙亮）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 溃诛**（界孙亮）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **次数 · 溃诛**（界孙亮）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **机制 · 掣政**（界孙亮）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 掣政**（界孙亮）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **目标 · 掣政**（界孙亮）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunliang_jie
```
