---
schema: 3
id: liubian
name: 刘辩
status: auto-draft
sourceHash: 5aa8b442f7072e7178762e0dc0d4d9466f50bfe5632985b6fc608ae525642d7b
---

# 刘辩（liubian）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：刘辩（liubian）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：7（无检查引用：虚尊）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`5aa8b442f707`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 辖命**：「辖命」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **补牌分配 · 虚尊**：「虚尊」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 刘辩（liubian） | 3 / male / qun | `brawl` | 牌差 / 多摸牌 | 辖命、虚尊 | auto-draft |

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

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 刘辩（liubian）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：辖命（`liubian_xiaming`）、虚尊（`liubian_xuzun`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liubian
```
