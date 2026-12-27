---
schema: 3
id: liubian
name: 刘辩
status: auto-draft
sourceHash: 9cf23346a5291d70d8454fdcc30be56f6123143e5c9bd9576f007cc4841c648f
---

# 刘辩（liubian）

## 形态详情

- 技能组：刘辩（liubian）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：7（无检查引用：虚尊）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`9cf23346a529`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 刘辩（liubian） | 3 / male / qun | `brawl` | 牌差 / 多摸牌 | 辖命、虚尊 | auto-draft |

### 刘辩（liubian）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：辖命（`liubian_xiaming`）、虚尊（`liubian_xuzun`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 辖命**：「辖命」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **补牌分配 · 虚尊**：「虚尊」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 辖命（liubian_xiaming）

- 刘辩（liubian） · `liubian_xiaming`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：出牌阶段开始和结束时，你可以交给一名其他角色一张手牌。
  - 引用：实现 1 处（`src/engine/game-actions/liubian-skills.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-14.ts`×4）；登记：否
- 文本一致性：一致

### 虚尊（liubian_xuzun）

- 刘辩（liubian） · `liubian_xuzun`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，出牌阶段，当你使用一张牌后，你摸两张牌，然后若你的手牌多于体力上限的两倍，结束此出牌阶段。
  - 引用：实现 1 处（`src/engine/game-actions/liubian-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（刘辩）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 辖命**（刘辩）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **机制 · 虚尊**（刘辩）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liubian
```
