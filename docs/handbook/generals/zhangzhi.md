---
schema: 3
id: zhangzhi
name: 张芝
status: auto-draft
sourceHash: b6f44654ad7a01a6233465a34bde5555b4998ad222b5a7b3e44cc94a15705033
---

# 张芝（zhangzhi）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：张芝（zhangzhi）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`b6f44654ad7a`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 笔心**：「笔心」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 张芝（zhangzhi） | 3 / male / qun | `brawl` | 牌差 / 多摸牌 | 笔心、洗墨 | auto-draft |

## 技能组与差异

### 笔心（zhangzhi_bixin）

- 张芝（zhangzhi） · `zhangzhi_bixin`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：一名角色的准备阶段或结束阶段，你可以声明一种牌的类别并摸3张牌，然后将所有此类别的手牌当任意一张基本牌使用（每种类别限声明1次；你本轮使用过的基本牌除外）。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/zhongyan-zu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-zhongyan-zu.ts`×1）；登记：否
- 文本一致性：一致

### 洗墨（zhangzhi_ximuo）

- 张芝（zhangzhi） · `zhangzhi_ximuo`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你发动“笔心”后，你对技能“笔心”依次执行以下一项修改：1.删去“一名角色的”；2.删去“准备阶段或”；3.删去“结束阶段，”并交换描述中的两个数字，然后你失去此技能并获得技能“飞白”。
  - 引用：实现 1 处（`src/engine/game-actions/zhongyan-zu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-zhongyan-zu.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（张芝）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 笔心**（张芝）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **机制 · 洗墨**（张芝）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 张芝（zhangzhi）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：笔心（`zhangzhi_bixin`）、洗墨（`zhangzhi_ximuo`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangzhi
```
