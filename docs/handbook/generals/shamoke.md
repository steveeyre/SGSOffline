---
schema: 3
id: shamoke
name: 沙摩柯
status: auto-draft
sourceHash: 151416f59079c7482d38d7d4008374c87efdd251108b4ffb487d8a69def85fef
---

# 沙摩柯（shamoke）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：沙摩柯（shamoke）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：2
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`151416f59079`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 蒺藜**：「蒺藜」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 沙摩柯（shamoke） | 4 / male / qun | `brawl` | 牌差 / 多摸牌 | 蒺藜 | auto-draft |

## 技能组与差异

### 蒺藜（shamoke_jili）

- 沙摩柯（shamoke） · `shamoke_jili`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你于一回合内使用或打出第X张牌时，你可以摸X张牌（X为你的攻击范围）。
  - 引用：实现 5 处（`src/engine/game-actions/expansion-cards.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/card-advantage.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-1b.ts`×4）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（沙摩柯）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 蒺藜**（沙摩柯）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **目标 · 蒺藜**（沙摩柯）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 沙摩柯（shamoke）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：蒺藜（`shamoke_jili`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=shamoke
```
