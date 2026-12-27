---
schema: 3
id: zuoci_jie
name: 界左慈
status: auto-draft
sourceHash: 8bff4fbfcb9d74ebcaad9195a54f81d49d91234656ef885eb4836746e3df92fe
---

# 界左慈（zuoci_jie）

## 形态详情

- 技能组：界左慈（zuoci_jie）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：11（变体（界））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`8bff4fbfcb9d`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界左慈（zuoci_jie） | 3 / male / qun | `brawl` | 牌差 / 多摸牌 | 役魂、新生 | auto-draft |

### 界左慈（zuoci_jie）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：役魂（`zuoci_jie_yihun`）、新生（`zuoci_jie_xinsheng`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 役魂**：「役魂」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **补牌分配 · 役魂**：「役魂」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **使用时机 · 新生**：「新生」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 技能组与差异

### 役魂（zuoci_yihun）

- 界左慈（zuoci_jie） · `zuoci_jie_yihun`（被动技（passive）；on_game_start）
  - 权威描述：游戏开始时，你选择一种花色，你于游戏开始时、受到伤害后、准备阶段，获得一张该花色的牌。当你使用或打出该花色的牌时，你摸一张牌。
  - 引用：实现 3 处（`src/engine/game-actions/damage-triggers.ts`×1、`src/engine/game-actions/zhugeliang-sp-skills.ts`×1、`src/engine/turn-start-phase.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 新生（zuoci_xinsheng）

- 界左慈（zuoci_jie） · `zuoci_jie_xinsheng`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：当你获得“役魂”指定花色的牌后，你从三个随机未登场的武将牌中选择其中一个武将牌上的一个技能获得之（以此法获得的技能仅能发动一次，发动后你失去此技能），若是本回合首次发动“新生”，你回复1点体力。
  - 引用：实现 4 处（`src/engine/game-actions/zhugeliang-sp-skills.ts`×4）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界左慈）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 役魂**（界左慈）：触发时机 on_game_start：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 役魂**（界左慈）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 新生**（界左慈）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **次数 · 新生**（界左慈）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 新生**（界左慈）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **回复 · 新生**（界左慈）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zuoci_jie
```
